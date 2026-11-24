import { parentPort, workerData } from 'node:worker_threads';
import { open, writeFile, unlink, stat } from 'node:fs/promises';
import { decompressCrilayla } from '../assets/crilayla.ts';
import { parseUtf } from '../assets/utf.ts';
import { decodeBtxToPng } from '../formats/btx.ts';
import { decodeBncSimpleMesh } from '../formats/bnc.ts';
import { prepareLinArtifact } from '../formats/lin.ts';
import {prepareEventArtifact} from '../runtime/prepared-event.ts';
import { transcodeUsm } from '../media.ts';
import { transcodeAwbWave } from '../audio.ts';
import { fileHash } from '../dataset.ts';

const controller = new AbortController();
parentPort!.on('message', () => controller.abort());
const { sourcePath, entry, destination, options, maxBytes } = workerData;
try {
  let conversion;
  let wroteDerivative=false;
  if (options.format === 'mp4') conversion = await transcodeUsm(sourcePath, entry, destination, { audioTrack: options.audioTrack, sampleSeconds: options.sampleSeconds, signal: controller.signal, timeoutMs: 600000 });
  else if (options.format === 'm4a' && !/\.acb$/i.test(entry.path)) conversion = await transcodeAwbWave(sourcePath, entry, destination, { waveId: options.waveId, sampleSeconds: options.sampleSeconds, signal: controller.signal, timeoutMs: 600000 });
  else {
    if (entry.storedSize > maxBytes || entry.extractedSize > maxBytes) throw new Error('Decoded member exceeds server limit');
    if (entry.compression === 'unknown') throw new Error('Unsupported compression');
    const file = await open(sourcePath, 'r');
    let data: Buffer = Buffer.alloc(entry.storedSize);
    try {
      for (let p = 0; p < data.length;) {
        const r = await file.read(data, p, data.length - p, entry.offset + p);
        if (!r.bytesRead) throw new Error('Truncated source');
        p += r.bytesRead;
      }
    } finally { await file.close(); }
    if (entry.compression === 'crilayla') data = decompressCrilayla(data, { maxBytes, expectedSize: entry.extractedSize });
    if (data.length !== entry.extractedSize) throw new Error('Decoded member size mismatch');
    if (options.format === 'm4a') {
      const header=parseUtf(data),awb=header.rows.length===1?header.rows[0].AwbFile:null;
      if(!Buffer.isBuffer(awb)||!awb.length)throw new Error('ACB embedded AWB missing');
      conversion=await transcodeAwbWave(awb,{offset:0,storedSize:awb.length},destination,{waveId:options.waveId,sampleSeconds:options.sampleSeconds,signal:controller.signal,timeoutMs:600000});
      wroteDerivative=true;
    }
    if (options.format === 'png') data = decodeBtxToPng(data, entry.path);
    if (options.format === 'lin') data = Buffer.from(prepareLinArtifact(data));
    if (options.format === 'ev8') data = Buffer.from(prepareEventArtifact(data));
    if (options.format === 'mesh') {
      const mesh = decodeBncSimpleMesh(data);
      data = Buffer.from(JSON.stringify({ format: mesh.format, name: mesh.name, coordinateSpace: mesh.coordinateSpace,
        positions: [...mesh.positions], indices: [...mesh.indices], uvStatus: mesh.uvStatus,
        limitations: ['file-local geometry only', 'skeleton/animation/material/UV mapping unresolved'] }));
    }
    if(!wroteDerivative)await writeFile(destination, data, { flag: 'wx' });
  }
  controller.signal.throwIfAborted();
  parentPort!.postMessage({ bytes: (await stat(destination)).size, outputSha256: await fileHash(destination), ...(conversion ? { conversion } : {}) });
} catch (error) {
  await unlink(destination).catch(() => {});
  // The worker is a trusted local tool; detailed diagnostics stay server-side.
  parentPort!.postMessage({ error: (error as Error).message });
} finally { parentPort!.close(); }
