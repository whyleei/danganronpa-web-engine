import { randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, stat, unlink, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import { atomicJson, fileHash, sha256 } from '../dataset.ts';
import { ffmpegVersion } from '../tooling.ts';
import { AssetRepository, RepositoryError } from './repository.ts';

export type PrepareOptions = { format: 'png' | 'mp4' | 'm4a' | 'bin' | 'mesh' | 'lin' | 'ev8'; audioTrack?: number; waveId?: number; sampleSeconds?: number };
export type JobView = { id: string; state: 'queued' | 'running' | 'ready' | 'failed'; url?: string; error?: string };
type Job = { view: JobView; key: string; assetId: string; options: PrepareOptions; destination: string };
export const LIMITS = Object.freeze({ decodedBytes: 64 * 1024 * 1024, outputBytes: 128 * 1024 * 1024, cacheBytes: 512 * 1024 * 1024, cacheFiles: 256, queue: 8, jobs: 64, conversionMs: 600000, requests: 32, fileLeaseMs: 30000 });
// Separate from P1 CLI cache: worker/thread settings and delivery contract are versioned.
const CONVERTER = 'udg-server-derivative-v4-btx2-bnc1-hcaextent1';
export const converterFor = (format:PrepareOptions['format']) => format === 'lin' ? 'udg-prepared-lin-v1' : format==='ev8'?'udg-prepared-ev8-v8':CONVERTER;
export const mediaTypes = { png: 'image/png', mp4: 'video/mp4', m4a: 'audio/mp4', bin: 'application/octet-stream', mesh: 'application/json', lin: 'application/octet-stream',ev8:'application/octet-stream' };

export function prepareOptions(input: unknown, memberPath: string, compression: string): PrepareOptions {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new RepositoryError('Expected conversion options', 400);
  const p = input as Record<string, unknown>;
  if (Object.keys(p).some(k => !['format', 'audioTrack', 'waveId', 'sampleSeconds'].includes(k))) throw new RepositoryError('Unknown conversion option', 400);
  const format = p.format as PrepareOptions['format'];
  const extension=path.extname(memberPath).toLowerCase();
  const embeddedAudio=format==='m4a'&&extension==='.acb';
  if (typeof format !== 'string' || !Object.hasOwn(mediaTypes, format) || (!embeddedAudio && format !== 'bin' && extension !== ({ png: '.btx', mp4: '.usm', m4a: '.awb', mesh: '.bnc', lin: '.lin',ev8:'.ev8' }[format]))) throw new RepositoryError('Unsupported conversion for this asset', 422);
  const number = (value: unknown, max: number) => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 && value <= max;
  if (format === 'mp4' ? !number(p.audioTrack, 255) || p.waveId !== undefined : p.audioTrack !== undefined) throw new RepositoryError('MP4 requires an explicit audioTrack in 0..255', 400);
  if (format === 'm4a' ? !number(p.waveId, 0xffffffff) || p.audioTrack !== undefined : p.waveId !== undefined) throw new RepositoryError('M4A requires an explicit waveId', 400);
  if (p.sampleSeconds !== undefined && (!['mp4', 'm4a'].includes(format) || typeof p.sampleSeconds !== 'number' || !Number.isFinite(p.sampleSeconds) || p.sampleSeconds <= 0 || p.sampleSeconds > 3600)) throw new RepositoryError('sampleSeconds must be in (0,3600] for media', 400);
  if (['mp4', 'm4a'].includes(format) && !embeddedAudio && compression !== 'none') throw new RepositoryError('Media streaming requires uncompressed CPK member', 422);
  return { format, ...(format === 'mp4' ? { audioTrack: p.audioTrack as number } : {}), ...(format === 'm4a' ? { waveId: p.waveId as number } : {}), ...(p.sampleSeconds === undefined ? {} : { sampleSeconds: p.sampleSeconds as number }) };
}

/** Single bounded conversion worker, shared jobs, verified completed artifacts only. */
export class JobManager {
  #repository: AssetRepository;
  #directory: string;
  #jobs = new Map<string, Job>();
  #keys = new Map<string, Job>();
  #queue: Job[] = [];
  #running?: Promise<void>;
  #worker?: Worker;
  #cancelWorker?: () => void;
  #stopped = false;
  #locked = false;
  #pins = new Map<string, number>();
  #access = new Map<string, number>();
  #toolVersion?: Promise<string>;
  #files = new Map<string, { filename: string; bytes: number; digest: string; contentType: string; mtimeMs: number }>();
  constructor(repository: AssetRepository, cacheRoot: string) { this.#repository = repository; this.#directory = path.join(cacheRoot, 'served-v1'); }
  async init() {
    await mkdir(this.#directory, { recursive: true });
    const lock = path.join(this.#directory, '.lock');
    try { await writeFile(lock, JSON.stringify({ pid: process.pid }), { flag: 'wx' }); }
    catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      let stale = false;
      try {
        const { pid } = JSON.parse(await readFile(lock, 'utf8'));
        if (Number.isSafeInteger(pid) && pid > 0) {
          try { process.kill(pid, 0); } catch (e) { stale = (e as NodeJS.ErrnoException).code === 'ESRCH'; }
        }
      } catch { /* Unknown lock ownership must not be stolen. */ }
      if (!stale) throw new Error('Another asset server owns this cache; stop it before restarting');
      await unlink(lock);
      await writeFile(lock, JSON.stringify({ pid: process.pid }), { flag: 'wx' });
    }
    this.#locked = true;
    try {
    // Only remove this service's orphan temporaries, never CLI cache or sources.
    for (const name of await readdir(this.#directory)) if (name.includes('.tmp') && /^\.?[a-f0-9]{64}\./.test(name)) await unlink(path.join(this.#directory, name)).catch(() => {});
    await this.#evict(0);
    } catch (error) { this.#locked = false; await unlink(lock).catch(() => {}); throw error; }
  }
  get(id: string): JobView {
    const job = this.#jobs.get(id); if (!job) throw new RepositoryError('Unknown job', 404);
    return { ...job.view };
  }
  async prepare(assetId: string, input: unknown): Promise<JobView> {
    if (this.#stopped) throw new RepositoryError('Server shutting down', 503);
    await this.#repository.validate();
    const { asset } = this.#repository.get(assetId);
    const options = prepareOptions(input, asset.path, asset.compression);
    if (!['mp4', 'm4a'].includes(options.format) && Math.max(asset.storedSize, asset.extractedSize) > LIMITS.decodedBytes) throw new RepositoryError('Member exceeds decoded byte limit', 413);
    const toolVersion = ['mp4', 'm4a'].includes(options.format) ? await (this.#toolVersion ??= ffmpegVersion().catch(e => { this.#toolVersion = undefined; throw e; })) : null;
    if (this.#stopped) throw new RepositoryError('Server shutting down', 503);
    const key = sha256(JSON.stringify({ dataset: this.#repository.index.fingerprint, assetId, converter: converterFor(options.format), toolVersion, ...options }));
    const existing = this.#keys.get(key);
    if (existing && existing.view.state !== 'failed') return { ...existing.view };
    if (this.#queue.length >= LIMITS.queue) throw new RepositoryError('Conversion queue is full; retry later', 429);
    if (this.#jobs.size >= LIMITS.jobs) {
      const old = [...this.#jobs.values()].find(j => ['ready', 'failed'].includes(j.view.state));
      if (!old) throw new RepositoryError('Job limit reached', 429);
      this.#jobs.delete(old.view.id); if (this.#keys.get(old.key) === old) this.#keys.delete(old.key);
    }
    const job: Job = { key, assetId, options, destination: path.join(this.#directory, `${key}.${options.format}`), view: { id: randomUUID(), state: 'queued' } };
    this.#jobs.set(job.view.id, job); this.#keys.set(key, job); this.#queue.push(job); this.#pump();
    return { ...job.view };
  }
  #pump() {
    if (this.#running || this.#stopped) return;
    const job = this.#queue.shift(); if (!job) return;
    this.#running = this.#run(job).finally(() => { this.#running = undefined; this.#pump(); });
  }
  async #evict(reserve: number) {
    const files = [];
    for (const name of await readdir(this.#directory)) if (/^[a-f0-9]{64}\.(png|mp4|m4a|bin|mesh|lin|ev8)$/.test(name)) {
      const filename = path.join(this.#directory, name), s = await stat(filename);
      files.push({ filename, size: s.size, time: s.mtimeMs, key: name.split('.')[0] });
    }
    let total = files.reduce((sum, f) => sum + f.size, 0);
    let count = files.length;
    for (const f of files.sort((a, b) => (this.#access.get(a.key) ?? a.time) - (this.#access.get(b.key) ?? b.time))) {
      if (total + reserve <= LIMITS.cacheBytes && count < LIMITS.cacheFiles) break;
      if (this.#pins.has(f.key) || Date.now() - (this.#access.get(f.key) ?? 0) < LIMITS.fileLeaseMs) continue;
      await unlink(f.filename); await unlink(f.filename + '.json').catch(() => {});
      total -= f.size; count--; this.#files.delete(f.key); this.#access.delete(f.key);
      const job = this.#keys.get(f.key);
      if (job?.view.state === 'ready') { job.view = { id: job.view.id, state: 'failed', error: 'Cached file evicted; prepare again' }; }
    }
    if (total + reserve > LIMITS.cacheBytes || count >= LIMITS.cacheFiles) throw new Error('Cache is busy with active files; retry preparation later');
  }
  async #run(job: Job) {
    job.view.state = 'running';
    let temporary: string | undefined;
    try {
      const converter = converterFor(job.options.format);
      await this.#repository.validate();
      let metadata: any;
      try { metadata = JSON.parse(await readFile(job.destination + '.json', 'utf8')); } catch { /* cold miss */ }
      if (metadata?.key === job.key && metadata.converter === converter && /^[a-f0-9]{64}$/.test(metadata.outputSha256)) {
        const s = await stat(job.destination).catch(() => undefined);
        if (s?.isFile() && s.size === metadata.bytes && s.size <= LIMITS.outputBytes && await fileHash(job.destination) === metadata.outputSha256) {
          await this.#repository.validate();
          if (this.#stopped) throw new Error('Server shutting down');
          this.#ready(job, metadata, s.mtimeMs); return;
        }
      }
      await unlink(job.destination).catch(e => { if (e.code !== 'ENOENT') throw e; });
      await this.#evict(LIMITS.outputBytes);
      const { entry, sourcePath } = this.#repository.get(job.assetId);
      temporary = path.join(this.#directory, `${job.key}.${randomUUID()}.tmp.${job.options.format}`);
      const result = await this.#convert({ sourcePath, entry, destination: temporary, options: job.options, maxBytes: LIMITS.decodedBytes }, temporary);
      if (result.bytes > LIMITS.outputBytes) throw new Error('Output exceeds byte limit');
      if (this.#stopped) throw new Error('Server shutting down');
      await this.#repository.validate();
      await rename(temporary, job.destination); temporary = undefined;
      metadata = { key: job.key, converter, assetId: job.assetId, datasetFingerprint: this.#repository.index.fingerprint, options: job.options, ...result };
      await atomicJson(job.destination + '.json', metadata);
      this.#ready(job, metadata, (await stat(job.destination)).mtimeMs);
    } catch (error) {
      console.error('Conversion failed:', (error as Error).message);
      job.view = { id: job.view.id, state: 'failed', error: 'Conversion failed or unsupported input; see server log' };
    } finally { if (temporary) await unlink(temporary).catch(() => {}); }
  }
  #ready(job: Job, result: { bytes: number; outputSha256: string }, mtimeMs: number) {
    this.#files.set(job.key, { filename: job.destination, bytes: result.bytes, digest: result.outputSha256, contentType: mediaTypes[job.options.format], mtimeMs });
    job.view = { id: job.view.id, state: 'ready', url: `/api/files/${job.key}` };
  }
  #convert(workerData: unknown, temporary: string): Promise<{ bytes: number; outputSha256: string }> {
    return new Promise((resolve, reject) => {
      const worker = this.#worker = new Worker(new URL('./convert-worker.ts', import.meta.url), { workerData, resourceLimits: { maxOldGenerationSizeMb: 256 } });
      let result: any, failure: Error | undefined, stopping = false;
      const stop = (message: string) => { if (stopping) return; stopping = true; failure = new Error(message); worker.postMessage('abort'); if (!['mp4', 'm4a'].includes((workerData as any).options.format)) void worker.terminate(); };
      this.#cancelWorker = () => stop('Server shutting down');
      const deadline = setTimeout(() => stop('Conversion timed out'), LIMITS.conversionMs);
      const monitor = setInterval(() => {
        void readdir(this.#directory).then(async names => {
          const related = names.filter(n => n.includes(path.basename(temporary)));
          for (const name of related) {
            const size = (await stat(path.join(this.#directory, name)).catch(() => undefined))?.size ?? 0;
            if (size > LIMITS.outputBytes) stop('Output exceeds byte limit');
          }
        }).catch(() => stop('Cannot monitor output limit'));
      }, 500);
      worker.on('message', message => { result = message; });
      worker.on('error', error => { failure = error; });
      worker.on('exit', code => {
        clearTimeout(deadline); clearInterval(monitor); this.#worker = undefined; this.#cancelWorker = undefined;
        if (failure || result?.error || code !== 0 || !result) reject(failure ?? new Error(result?.error ?? `Worker exited ${code}`));
        else resolve(result);
      });
    });
  }
  async file(key: string) {
    await this.#repository.validate();
    const record = this.#files.get(key); if (!record) throw new RepositoryError('File not prepared or evicted', 404);
    this.#pins.set(key, (this.#pins.get(key) ?? 0) + 1); this.#access.set(key, Date.now());
    let released = false;
    const release = () => { if (released) return; released = true; const pins = (this.#pins.get(key) ?? 1) - 1; if (pins) this.#pins.set(key, pins); else this.#pins.delete(key); };
    const s = await stat(record.filename).catch(() => undefined);
    if (!s?.isFile() || s.size !== record.bytes || s.mtimeMs !== record.mtimeMs) { release(); this.#files.delete(key); throw new RepositoryError('Cached file changed; restart and prepare again'); }
    return { ...record, release };
  }
  async close() {
    this.#stopped = true;
    for (const job of this.#queue.splice(0)) job.view = { id: job.view.id, state: 'failed', error: 'Server stopped' };
    this.#cancelWorker?.();
    await this.#running;
    if (this.#locked) { this.#locked = false; await unlink(path.join(this.#directory, '.lock')).catch(() => {}); }
  }
}
