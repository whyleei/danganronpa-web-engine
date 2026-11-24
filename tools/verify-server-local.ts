/** Opt-in real-installation HTTP check; reports stay in ignored local cache. */
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import { setTimeout } from 'node:timers/promises';
import path from 'node:path';
import { atomicJson, sha256 } from '../src/dataset.ts';

const { values } = parseArgs({ options: { url: { type: 'string', default: 'http://127.0.0.1:4173' }, output: { type: 'string', default: 'cache/verification/p2-http.json' } } });
const origin = new URL(values.url!);
if (!['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname) || origin.protocol !== 'http:') throw new Error('Only a local HTTP test server is supported');
async function json(route: string, options?: RequestInit) {
  const response = await fetch(new URL(route, origin), { ...options, signal: AbortSignal.timeout(15000) });
  const result = await response.json(); assert.ok(response.ok, `${response.status}: ${JSON.stringify(result)}`); return result;
}
const records = [];
for (const sample of [
  { path: 'data/_font/ha/FontDeco.btx', options: { format: 'png' } },
  { path: 'data/ha/000/movie_000.usm', options: { format: 'mp4', audioTrack: 0, sampleSeconds: 12 } },
  { path: 'data/_snd_pc/en/CueSheet_0.awb', options: { format: 'm4a', waveId: 0, sampleSeconds: 2 } },
]) {
  const page = await json(`/api/assets?filter=${encodeURIComponent(sample.path)}&limit=10`);
  const asset = page.assets.find((a: any) => a.path === sample.path); assert.ok(asset, sample.path);
  const start = performance.now();
  const request = { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(sample.options) };
  let job = await json(`/api/assets/${asset.assetId}/prepare`, request);
  const duplicate = await json(`/api/assets/${asset.assetId}/prepare`, request); assert.equal(job.id, duplicate.id);
  for (let n = 0; ['queued', 'running'].includes(job.state) && n < 240; n++) { await setTimeout(500); job = await json(`/api/jobs/${job.id}`); }
  assert.equal(job.state, 'ready', JSON.stringify(job));
  const file = new URL(job.url, origin);
  const head = await fetch(file, { method: 'HEAD' }); assert.equal(head.status, 200);
  const etag = head.headers.get('etag')!, length = Number(head.headers.get('content-length')); assert.ok(length > 0);
  const headers: Record<string, string>[] = [
    { Range: 'bytes=0-15' }, { Range: 'bytes=-4' }, { Range: `bytes=${length}-` },
    { 'If-None-Match': etag }, { Range: 'bytes=0-3', 'If-Range': '"stale"' },
  ];
  const results = await Promise.all(headers.map(async headers => {
    const r = await fetch(file, { headers, signal: AbortSignal.timeout(15000) });
    const data = Buffer.from(await r.arrayBuffer()); return { status: r.status, bytes: data.length, range: r.headers.get('content-range'), prefix: data.subarray(0, 16).toString('hex') };
  }));
  assert.deepEqual(results.map(r => r.status), [206, 206, 416, 304, 200]);
  assert.equal(results[0].bytes, 16); assert.equal(results[1].bytes, 4); assert.equal(results[4].bytes, length);
  const full = Buffer.from(await (await fetch(file)).arrayBuffer()); assert.equal(`"${sha256(full)}"`, etag);
  const record = { path: sample.path, assetId: asset.assetId, options: sample.options, url: job.url, bytes: length, type: head.headers.get('content-type'), sha256: sha256(full), elapsedMs: Math.round(performance.now() - start), sharedJob: true, responses: results };
  records.push(record); console.log(JSON.stringify({ path: sample.path, bytes: length, elapsedMs: record.elapsedMs, statuses: results.map(r => r.status) }));
}
await atomicJson(path.resolve(values.output!), { at: new Date().toISOString(), status: await json('/api/status'), records, browserPlaybackVerified: false });
console.log(`Report: ${path.resolve(values.output!)}`);
