import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { link, mkdir, open, realpath, stat, unlink } from 'node:fs/promises';
import type { FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { AssetFormatError, requireRange } from './assets/errors.ts';
import { isClosedInputPipe } from './pipe.ts';

export type UsmEntry = { offset: number; storedSize: number };
export type MediaExecutionOptions = { signal?: AbortSignal; timeoutMs?: number };
export type TranscodeOptions = MediaExecutionOptions & { audioTrack: number; sampleSeconds?: number };
export type TranscodeResult = {
  ffmpegVersion: string;
  ffprobe: Record<string, any>;
  profile: 'h264-aac-mp4-v1';
  audioTrack: number;
  sampleSeconds?: number;
  sourceBytesRead: number;
  outputBytes: number;
};

const CAPTURE_LIMIT = 1024 * 1024;
const DIAGNOSTIC_LIMIT = 64 * 1024;

function diagnostic(text: string): string { return text.slice(-DIAGNOSTIC_LIMIT); }
function errorCode(error: unknown): string | undefined {
  return error instanceof Error && 'code' in error ? String(error.code) : undefined;
}
function fail(message: string, code = 'MEDIA_CONVERSION_FAILED'): never {
  throw new AssetFormatError(message, code);
}

/** One deadline covers source checks, tool discovery, conversion and probing. */
export function mediaExecution(options: MediaExecutionOptions) {
  const timeoutMs = options.timeoutMs ?? 3600000;
  if (!Number.isSafeInteger(timeoutMs) || timeoutMs < 1 || timeoutMs > 3600000) fail('timeoutMs must be an integer in 1..3600000', 'INVALID_MEDIA_OPTIONS');
  const controller = new AbortController();
  const abort = () => controller.abort(new AssetFormatError('Media conversion aborted', 'MEDIA_ABORTED'));
  options.signal?.addEventListener('abort', abort, { once: true });
  if (options.signal?.aborted) abort();
  const timer = setTimeout(() => controller.abort(new AssetFormatError('Media conversion timed out', 'MEDIA_TOOL_TIMEOUT')), timeoutMs);
  return {
    signal: controller.signal,
    check() { if (controller.signal.aborted) throw controller.signal.reason; },
    dispose() { clearTimeout(timer); options.signal?.removeEventListener('abort', abort); },
  };
}

/** Fixed arguments only. Track selection is mandatory and never falls back. */
export function usmTranscodeArgs(outputPath: string, options: TranscodeOptions): string[] {
  if (!Number.isSafeInteger(options.audioTrack) || options.audioTrack < 0 || options.audioTrack > 255) {
    fail('audioTrack must be an integer in 0..255', 'INVALID_MEDIA_OPTIONS');
  }
  if (options.sampleSeconds !== undefined && (!Number.isFinite(options.sampleSeconds) || options.sampleSeconds <= 0 || options.sampleSeconds > 3600)) {
    fail('sampleSeconds must be finite and in (0, 3600]', 'INVALID_MEDIA_OPTIONS');
  }
  return [
    '-hide_banner', '-nostdin', '-loglevel', 'error', '-xerror', '-n',
    '-threads', '2', '-f', 'usm', '-i', 'pipe:0',
    '-map', '0:v:0', '-map', `0:a:${options.audioTrack}`,
    ...(options.sampleSeconds === undefined ? [] : ['-t', String(options.sampleSeconds)]),
    '-c:v', 'libx264', '-threads:v', '2', '-filter_threads', '1', '-preset', 'fast', '-crf', '18', '-pix_fmt', 'yuv420p',
    '-c:a', 'aac', '-threads:a', '1', '-b:a', '192k', '-movflags', '+faststart',
    '-map_metadata', '-1', '-f', 'mp4', outputPath,
  ];
}

export async function captureMediaTool(command: string, args: string[], signal?: AbortSignal): Promise<string> {
  if (signal?.aborted) throw signal.reason;
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { shell: false, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
    const output: Buffer[] = [];
    let outputLength = 0;
    let stderr = '';
    let tooLarge = false;
    let timedOut = false;
    let spawnError: Error | undefined;
    const abort = () => child.kill('SIGKILL');
    signal?.addEventListener('abort', abort, { once: true });
    if (signal?.aborted) abort();
    const timer = setTimeout(() => { timedOut = true; child.kill('SIGKILL'); }, 30000);
    child.stdout.on('data', (chunk: Buffer) => {
      outputLength += chunk.length;
      if (outputLength > CAPTURE_LIMIT) { tooLarge = true; child.kill('SIGKILL'); }
      else output.push(chunk);
    });
    child.stderr.on('data', (chunk: Buffer) => { stderr = diagnostic(stderr + chunk.toString()); });
    child.on('error', error => { spawnError = error; });
    child.on('close', (code, exitSignal) => {
      clearTimeout(timer); signal?.removeEventListener('abort', abort);
      if (signal?.aborted) return reject(signal.reason);
      if (timedOut) return reject(new AssetFormatError(`${command}: timed out`, 'MEDIA_TOOL_TIMEOUT'));
      if (spawnError) return reject(new AssetFormatError(`${command}: ${spawnError.message}`, 'MEDIA_TOOL_UNAVAILABLE'));
      if (tooLarge) return reject(new AssetFormatError(`${command}: output exceeded capture limit`, 'MEDIA_TOOL_OUTPUT_LIMIT'));
      if (code !== 0) return reject(new AssetFormatError(`${command} failed (${code ?? exitSignal}): ${stderr}`, 'MEDIA_TOOL_FAILED'));
      resolve(Buffer.concat(output).toString('utf8'));
    });
  });
}

/**
 * Reads only one uncompressed USM member range from the source archive.
 * The original source remains open read-only. Input is backpressured, never
 * extracted or buffered in full. An existing output file is never replaced.
 */
export async function transcodeUsm(
  sourcePath: string,
  entry: UsmEntry,
  outputPath: string,
  options: TranscodeOptions,
): Promise<TranscodeResult> {
  // Validate options before launching any child process or creating output.
  usmTranscodeArgs(outputPath, options);
  const execution = mediaExecution(options);
  let input: FileHandle | undefined;
  let feedInput: FileHandle | undefined;
  let temporary: string | undefined;
  try {
    execution.check();
    input = await open(sourcePath, 'r');
    const initial = await input.stat();
    if (!initial.isFile()) fail('Source must be a regular file', 'INVALID_MEDIA_SOURCE');
    requireRange(entry.offset, entry.storedSize, initial.size, 'USM member');
    if (entry.storedSize < 4) fail('USM member is too short', 'INVALID_MEDIA_SOURCE');
    const signature = Buffer.alloc(4);
    const { bytesRead } = await input.read(signature, 0, 4, entry.offset);
    if (bytesRead !== 4 || signature.toString('ascii') !== 'CRID') {
      fail('Member is not an uncompressed CRID/USM stream', 'INVALID_MEDIA_SOURCE');
    }
    const sourceReal = await realpath(sourcePath);
    const output = path.resolve(outputPath);
    const equalPath = process.platform === 'win32'
      ? sourceReal.toLowerCase() === output.toLowerCase() : sourceReal === output;
    if (equalPath) fail('Output path must differ from source', 'INVALID_MEDIA_OUTPUT');
    try {
      await stat(output);
      fail('Output already exists; use a new cache path', 'MEDIA_OUTPUT_EXISTS');
    } catch (error) {
      if (errorCode(error) !== 'ENOENT') throw error;
    }

    const ffmpegVersion = (await captureMediaTool('ffmpeg', ['-version'], execution.signal)).split(/\r?\n/)[0];
    await mkdir(path.dirname(output), { recursive: true });
    temporary = path.join(path.dirname(output), `.${path.basename(output)}.${randomUUID()}.tmp.mp4`);
    const args = usmTranscodeArgs(temporary, options);
    // The pipeline owns a separate read handle: an expected early EPIPE may
    // destroy its stream and close that handle even with autoClose:false.
    // Keep the original read-only handle for identity/change validation.
    feedInput = await open(sourceReal, 'r');
    const feedStat = await feedInput.stat();
    if (feedStat.dev !== initial.dev || feedStat.ino !== initial.ino
      || feedStat.size !== initial.size || feedStat.mtimeMs !== initial.mtimeMs) {
      fail('Source identity changed before conversion', 'MEDIA_SOURCE_CHANGED');
    }
    const child = spawn('ffmpeg', args, { shell: false, windowsHide: true, stdio: ['pipe', 'ignore', 'pipe'] });
    const abortChild = () => child.kill('SIGKILL');
    execution.signal.addEventListener('abort', abortChild, { once: true });
    if (execution.signal.aborted) abortChild();
    let stderr = '';
    child.stderr.on('data', (chunk: Buffer) => { stderr = diagnostic(stderr + chunk.toString()); });
    // Attach the child error listener before creating the pipeline.
    const completion = new Promise<{ code: number | null; signal: NodeJS.Signals | null }>((resolve, reject) => {
      let spawnError: Error | undefined;
      child.on('error', error => { spawnError = error; });
      child.on('close', (code, signal) => {
        execution.signal.removeEventListener('abort', abortChild);
        if (spawnError) reject(new AssetFormatError(`ffmpeg: ${spawnError.message}`, 'MEDIA_TOOL_UNAVAILABLE'));
        else resolve({ code, signal });
      });
    });
    const source = feedInput.createReadStream({ start: entry.offset, end: entry.offset + entry.storedSize - 1 });
    // Always consume both promises. This avoids an unhandled rejection if spawn
    // fails before the input stream reaches ffmpeg.stdin.
    const feeding = pipeline(source, child.stdin, { signal: execution.signal }).catch(error => {
      if (!isClosedInputPipe(error)) child.kill('SIGKILL');
      throw error;
    });
    const [processResult, inputResult] = await Promise.allSettled([completion, feeding]);
    execution.check();
    if (processResult.status === 'rejected') throw processResult.reason;
    if (processResult.value.code !== 0) {
      fail(`USM transcode failed (${processResult.value.code ?? processResult.value.signal}): ${stderr}`);
    }
    if (inputResult.status === 'rejected') {
      const expectedEarlyClose = options.sampleSeconds !== undefined
        && isClosedInputPipe(inputResult.reason);
      if (!expectedEarlyClose) throw inputResult.reason;
    }
    const after = await input.stat();
    if (after.size !== initial.size || after.mtimeMs !== initial.mtimeMs) {
      fail('Source changed during conversion', 'MEDIA_SOURCE_CHANGED');
    }

    const ffprobe = JSON.parse(await captureMediaTool('ffprobe', [
      '-v', 'error', '-show_entries',
      'format=format_name,duration,size:stream=index,codec_name,codec_type,pix_fmt,width,height,sample_rate,channels',
      '-of', 'json', temporary,
    ], execution.signal)) as Record<string, any>;
    const video = ffprobe.streams?.filter((stream: any) => stream.codec_type === 'video') ?? [];
    const audio = ffprobe.streams?.filter((stream: any) => stream.codec_type === 'audio') ?? [];
    if (video.length !== 1 || video[0].codec_name !== 'h264' || video[0].pix_fmt !== 'yuv420p'
      || audio.length !== 1 || audio[0].codec_name !== 'aac') {
      fail('Output probe does not match H.264 yuv420p + AAC profile', 'MEDIA_PROFILE_MISMATCH');
    }
    const outputStat = await stat(temporary);
    if (!outputStat.size) fail('Transcode produced an empty file');
    // Atomic publication without replacing a file created by another worker.
    // The temporary file and destination are intentionally on one filesystem.
    execution.check();
    await link(temporary, output);
    if (execution.signal.aborted) { await unlink(output); execution.check(); }
    await unlink(temporary);
    temporary = undefined;
    return {
      ffmpegVersion, ffprobe, profile: 'h264-aac-mp4-v1', audioTrack: options.audioTrack,
      ...(options.sampleSeconds === undefined ? {} : { sampleSeconds: options.sampleSeconds }),
      sourceBytesRead: source.bytesRead, outputBytes: outputStat.size,
    };
  } finally {
    execution.dispose();
    await feedInput?.close();
    await input?.close();
    if (temporary) await unlink(temporary).catch(() => undefined);
  }
}
