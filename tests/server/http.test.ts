import test from 'node:test';
import assert from 'node:assert/strict';
import { createServer, request } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import { Readable } from 'node:stream';
import { setTimeout } from 'node:timers/promises';
import { sendRepresentation } from '../../src/server/http.ts';
import type { Representation } from '../../src/server/http.ts';

const body = Buffer.from('0123456789');
const etag = '"test,with-comma"';
const modified = new Date('2026-01-02T03:04:05.700Z');
function representation(data = body): Representation {
  return { size: data.length, etag, lastModified: modified, contentType: 'video/mp4', open: (start, end) => Readable.from([data.subarray(start, end + 1)]) };
}
async function serving(rep: Representation, fn: (base: string) => Promise<void>) {
  const server = createServer((req, res) => { void sendRepresentation(req, res, rep).catch(error => { res.destroy(error); }); });
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = (server.address() as { port: number }).port;
  try { await fn(`http://127.0.0.1:${port}`); }
  finally { server.closeAllConnections(); await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); }
}
async function get(base: string, headers: Record<string, string> = {}, method = 'GET') {
  return new Promise<{ status: number; headers: IncomingHttpHeaders; body: Buffer }>((resolve, reject) => {
    const req = request(base, { headers, method }, res => {
      const chunks: Buffer[] = []; res.on('data', c => chunks.push(c));
      res.on('end', () => resolve({ status: res.statusCode!, headers: res.headers, body: Buffer.concat(chunks) }));
      res.on('error', reject);
    }); req.on('error', reject); req.end();
  });
}

test('HTTP full GET and HEAD expose validators and HEAD never opens a stream', async () => {
  let opened = 0; const rep = representation(); const original = rep.open;
  rep.open = (start, end) => { opened++; return original(start, end); };
  await serving(rep, async base => {
    const full = await get(base); assert.equal(full.status, 200); assert.deepEqual(full.body, body);
    assert.equal(full.headers.etag, etag); assert.equal(full.headers['accept-ranges'], 'bytes');
    assert.equal(full.headers['content-length'], '10'); assert.equal(full.headers['x-content-type-options'], 'nosniff');
    const head = await get(base, { Range: 'bytes=2-4' }, 'HEAD');
    assert.equal(head.status, 200); assert.equal(head.headers['content-length'], '10'); assert.equal(head.body.length, 0);
    assert.equal(opened, 1);
  });
});

test('HTTP single ranges support suffix, clipping, open end and unsatisfiable requests', async () => {
  await serving(representation(), async base => {
    for (const [range, expected, header] of [
      ['bytes=2-4', '234', 'bytes 2-4/10'], ['bytes=7-', '789', 'bytes 7-9/10'],
      ['bytes=-3', '789', 'bytes 7-9/10'], ['bytes=-9999999999999999999999', '0123456789', 'bytes 0-9/10'],
      ['bytes=8-9999999999999999999999', '89', 'bytes 8-9/10'],
    ]) {
      const r = await get(base, { Range: range }); assert.equal(r.status, 206); assert.equal(r.body.toString(), expected);
      assert.equal(r.headers['content-range'], header); assert.equal(r.headers['content-length'], String(expected.length));
    }
    for (const range of ['bytes=10-', 'bytes=9999999999999999999999-', 'bytes=-0']) {
      const r = await get(base, { Range: range }); assert.equal(r.status, 416); assert.equal(r.headers['content-range'], 'bytes */10'); assert.equal(r.body.length, 0);
    }
    for (const range of ['items=0-1', 'bytes=0-1,4-5', 'bytes=foo', 'bytes=5-3', 'bytes=-']) {
      const r = await get(base, { Range: range }); assert.equal(r.status, 200); assert.deepEqual(r.body, body);
    }
  });
});

test('HTTP conditionals precede Range and If-None-Match overrides date validation', async () => {
  await serving(representation(), async base => {
    for (const tag of [etag, `W/${etag}`, `"other", W/${etag}`, '*']) {
      const r = await get(base, { 'If-None-Match': tag, Range: 'bytes=20-' });
      assert.equal(r.status, 304); assert.equal(r.body.length, 0); assert.equal(r.headers['content-length'], undefined);
    }
    assert.equal((await get(base, { 'If-Modified-Since': modified.toUTCString() })).status, 304);
    assert.equal((await get(base, { 'If-Modified-Since': 'invalid' })).status, 200);
    assert.equal((await get(base, { 'If-None-Match': '"different"', 'If-Modified-Since': 'Fri, 01 Jan 2100 00:00:00 GMT' })).status, 200);
    assert.equal((await get(base, { 'If-None-Match': `W/${etag}` }, 'HEAD')).status, 304);
  });
});

test('HTTP If-Range accepts a matching strong tag/date and otherwise sends full content', async () => {
  await serving(representation(), async base => {
    for (const validator of [etag, modified.toUTCString()]) {
      const r = await get(base, { Range: 'bytes=1-2', 'If-Range': validator }); assert.equal(r.status, 206); assert.equal(r.body.toString(), '12');
    }
    for (const validator of [`W/${etag}`, '"different"', 'Thu, 01 Jan 2026 00:00:00 GMT', 'invalid']) {
      const r = await get(base, { Range: 'bytes=1-2', 'If-Range': validator }); assert.equal(r.status, 200); assert.deepEqual(r.body, body);
    }
  });
});

test('HTTP empty content and concurrent ranges do not open invalid intervals', async () => {
  await serving({ ...representation(Buffer.alloc(0)), open: () => { throw new Error('must not open empty stream'); } }, async base => {
    assert.equal((await get(base)).status, 200);
    assert.equal((await get(base, { Range: 'bytes=0-' })).status, 416);
    assert.equal((await get(base, { Range: 'bytes=-3' })).status, 416);
    assert.equal((await get(base, {}, 'HEAD')).headers['content-length'], '0');
  });
  await serving(representation(), async base => {
    const results = await Promise.all([get(base, { Range: 'bytes=0-2' }), get(base, { Range: 'bytes=5-' }), get(base)]);
    assert.deepEqual(results.map(r => r.body.toString()), ['012', '56789', '0123456789']);
  });
});

test('HTTP client cancellation destroys the source and later requests still succeed', async () => {
  let sourceClosed = false;
  const rep = representation(); rep.size = 32 * 1024 * 1024;
  rep.open = () => {
    const stream = Readable.from((async function* () {
      for (let i = 0; i < 512; i++) { yield Buffer.alloc(64 * 1024); await setTimeout(1); }
    })());
    stream.once('close', () => { sourceClosed = true; }); return stream;
  };
  await serving(rep, async base => {
    await new Promise<void>((resolve, reject) => {
      const req = request(base, res => { res.once('data', () => { res.destroy(); resolve(); }); res.on('error', () => {}); });
      req.on('error', reject); req.end();
    });
    for (let i = 0; i < 50 && !sourceClosed; i++) await setTimeout(10);
    assert.equal(sourceClosed, true);
    assert.equal((await get(base, {}, 'HEAD')).status, 200);
  });
});
