import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm, stat, utimes,rename } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { request } from 'node:http';
import type { IncomingHttpHeaders } from 'node:http';
import { setTimeout } from 'node:timers/promises';
import { atomicJson, buildIndex, indexFile } from '../../src/dataset.ts';
import type { Config, DatasetIndex, Profile } from '../../src/dataset.ts';
import { createAssetServer } from '../../src/server.ts';
import { syntheticBtx, syntheticCpk } from '../fixtures/cpk.ts';
import { syntheticBnc } from '../fixtures/bnc.ts';
import { command,syntheticLin } from '../fixtures/lin.ts';
import { readPreparedLin } from '../../src/formats/lin.ts';
import {importPreparedAssets,verifyPreparedAssets} from '../../src/server/prepared-store.ts';
import {mscriptEvent} from '../fixtures/event.ts';
import {readPreparedEvent} from '../../src/runtime/prepared-event.ts';

const bin = Buffer.from('native-range-test-payload');
type Response = { status: number; headers: IncomingHttpHeaders; bytes: Buffer; json: any };
async function call(base: string, route: string, options: { method?: string; value?: unknown; headers?: Record<string, string> } = {}): Promise<Response> {
  return new Promise((resolve, reject) => {
    const payload = options.value === undefined ? undefined : Buffer.from(JSON.stringify(options.value));
    const req = request(base + route, { method: options.method ?? 'GET', headers: { ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': String(payload.length) } : {}), ...options.headers } }, res => {
      const chunks: Buffer[] = []; res.on('data', c => chunks.push(c));
      res.on('error', reject); res.on('end', () => {
        const bytes = Buffer.concat(chunks); let json: unknown;
        if (res.headers['content-type']?.startsWith('application/json') && bytes.length) json = JSON.parse(bytes.toString());
        resolve({ status: res.statusCode!, headers: res.headers, bytes, json });
      });
    }); req.on('error', reject); req.end(payload);
  });
}
async function fixture(fn: (state: { config: Config; index: DatasetIndex; source: string; dir: string }) => Promise<void>,
  additions: {path:string;bytes:Buffer}[] = []) {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'udg-app-')); const source = path.join(dir, 'fixture.cpk');
  const profile: Profile = { id: 'synthetic', game: 'udg', platform: 'steam', textLocale: 'ko-KR', voiceLocale: 'und', sourceRoot: dir, archives: ['fixture.cpk'], archiveEncoding: 'utf-8', duplicatePolicy: 'error' };
  const config: Config = { schemaVersion: 1, cacheRoot: path.join(dir, 'cache'), datasets: [profile] };
  try {
    await writeFile(source, syntheticCpk([{ path: 'data/pixel.btx', bytes: syntheticBtx() }, { path: 'data/value.bin', bytes: bin }, { path: 'data/bad.btx', bytes: Buffer.from('unsupported-payload') }, ...additions]));
    const index = await buildIndex(profile); await atomicJson(indexFile(config, profile.id), index);
    await fn({ config, index, source, dir });
  } finally { await rm(dir, { recursive: true, force: true }); }
}
async function running(config: Config, fn: (base: string) => Promise<void>) {
  const app = await createAssetServer(config, 'synthetic', { loadingMode: 'compact' });
  try {
    await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
    const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
    await fn(base);
  } finally { await app.close(); }
}
async function prepared(base: string, assetId: string, options: unknown) {
  const start = await call(base, `/api/assets/${assetId}/prepare`, { method: 'POST', value: options });
  assert.ok(start.status === 200 || start.status === 202, JSON.stringify(start.json));
  assert.match(start.headers.location!, /^\/api\/jobs\/[a-f0-9-]{36}$/);
  let job = start.json;
  for (let i = 0; i < 200 && ['queued', 'running'].includes(job.state); i++) {
    await setTimeout(20); const next = await call(base, `/api/jobs/${job.id}`); assert.equal(next.status, 200); job = next.json;
  }
  assert.equal(job.state, 'ready', JSON.stringify(job)); assert.match(job.url, /^\/api\/files\/[a-f0-9]{64}$/); return job;
}

test('the Steam entry points can load their complete built module graph',{
  skip: existsSync('dist/web/runtime/lin-machine.js') ? false : 'Run build:web to verify HTTP module delivery'
}, async () => {
  await fixture(({config})=>running(config,async base=>{
    const queue=['/game.js','/steam-game.js','/session-check.js'];
    const visited=new Set<string>();
    const imports=/(?:\bfrom\s*|\bimport\s*\(?\s*)['"](\.\.?\/[^'"]+\.js)['"]/g;
    for(const route of queue){
      if(visited.has(route))continue;
      visited.add(route);
      const response=await call(base,route);
      assert.equal(response.status,200,route);
      assert.match(response.headers['content-type']??'',/^text\/javascript/,route);
      for(const [,specifier] of response.bytes.toString().matchAll(imports))
        queue.push(path.posix.resolve(path.posix.dirname(route),specifier));
    }
  }));
});

test('app imports a LIN derivative and reuses its file after reopening the server', async () => {
  await fixture(async ({config,index}) => {
    const asset = index.assets.find(a=>a.path==='data/z_program.lin')!;
    let url = '', filename = '', mtime = 0;
    await running(config,async base => {
      const job = await prepared(base,asset.assetId,{format:'lin'});
      url = job.url;
      const response = await call(base,url);
      assert.equal(response.status,200);
      assert.deepEqual(readPreparedLin(response.bytes).texts,['import fixture']);
      filename = path.join(config.cacheRoot,'served-v1',url.split('/').at(-1)+'.lin');
      mtime = (await stat(filename)).mtimeMs;
    });
    await running(config,async base => {
      assert.equal((await prepared(base,asset.assetId,{format:'lin'})).url,url);
      assert.equal((await stat(filename)).mtimeMs,mtime);
    });
  }, [{path:'data/z_program.lin',bytes:syntheticLin(command(0x7025),['import fixture'])}]);
});

test('prepared mode resumes an incomplete import and serves the same artifacts without the CPK',async()=>{
  const lin='data/z_program.lin',ev='data/z_event.ev8';
  await fixture(async ({config,index,source,dir})=>{
    await assert.rejects(createAssetServer(config,'synthetic'),/Prepared manifest missing/);
    const requests=[{path:lin,options:{format:'lin'}},{path:ev,options:{format:'ev8'},references:[lin]}];
    await assert.rejects(importPreparedAssets(config,'synthetic',{
      scope:'fixture',requests:[requests[0],{path:'data/bad.btx',options:{format:'png'}}]
    }),/Conversion failed/);
    const partial=await verifyPreparedAssets(config,'synthetic');
    assert.equal(partial.complete,false);
    assert.deepEqual(partial.missing.map(item=>item.path),['data/bad.btx']);
    const resumed=await importPreparedAssets(config,'synthetic',{scope:'fixture',requests});
    assert.equal(resumed.reused,1);assert.equal(resumed.imported,1);assert.equal(resumed.complete,true);

    let compact:Buffer[]=[];
    await running(config,async base=>{
      for(const {path:member,options} of requests){
        const id=index.assets.find(a=>a.path===member)!.assetId;
        const job=await prepared(base,id,options);
        compact.push((await call(base,job.url)).bytes);
      }
    });
    await rename(source,path.join(dir,'unmounted.cpk'));
    assert.equal((await verifyPreparedAssets(config,'synthetic')).complete,true);
    const app=await createAssetServer(config,'synthetic');
    try{
      await new Promise<void>(resolve=>app.server.listen(0,'127.0.0.1',resolve));
      const base='http://127.0.0.1:'+(app.server.address() as {port:number}).port;
      const status=(await call(base,'/api/status')).json;
      assert.equal(status.loadingMode,'prepared');assert.equal(status.prepared.complete,true);
      const lookup=await call(base,'/api/assets?filter='+encodeURIComponent(requests[0].path.toUpperCase())+'&exact=1');
      assert.equal(lookup.json.assets[0].path,requests[0].path);
      let linUrl='';
      for(const [i,{path:member,options}] of requests.entries()){
        const id=index.assets.find(a=>a.path===member)!.assetId;
        const job=await prepared(base,id,options);
        const bytes=(await call(base,job.url)).bytes;
        assert.deepEqual(bytes,compact[i]);
        if(i===1)assert.deepEqual(readPreparedEvent(bytes).scripts[0][0].script,[1,2,3]);
        else linUrl=job.url;
      }
      const other=index.assets.find(a=>a.path==='data/value.bin')!;
      assert.equal((await call(base,`/api/assets/${other.assetId}/prepare`,{method:'POST',value:{format:'bin'}})).status,404);
      const file=path.join(config.cacheRoot,'prepared-v1','synthetic','objects',linUrl.split('/').at(-1)+'.lin');
      const altered=Buffer.from(compact[0]);altered[0]^=255;
      const previous=await stat(file);
      await writeFile(file,altered);await utimes(file,previous.atime,new Date(previous.mtimeMs+2000));
      assert.equal((await call(base,linUrl)).status,409);
      assert.deepEqual((await verifyPreparedAssets(config,'synthetic')).missing.map(item=>item.path),[lin]);
    }finally{await app.close();}
  },[{path:lin,bytes:syntheticLin(command(0x7025),['import fixture'])},
    {path:ev,bytes:Buffer.from(mscriptEvent([{start:0,end:100,script:[1,2,3]}]))}]);
});

test('app exposes bounded asset pages and relative metadata without source paths', async () => {
  await fixture(async ({ config, index, dir }) => running(config, async base => {
    const status = await call(base, '/api/status'); assert.equal(status.status, 200);
    assert.equal(status.json.datasetId, 'synthetic'); assert.equal(status.json.assetCount, 3);
    assert.equal(status.json.fingerprint, index.fingerprint); assert.ok(!status.bytes.toString().includes(dir));
    assert.equal((await call(base, '/api/status', { method: 'HEAD' })).bytes.length, 0);
    const page = await call(base, '/api/assets?offset=1&limit=1'); assert.equal(page.status, 200);
    assert.equal(page.json.total, 3); assert.equal(page.json.assets.length, 1); assert.equal(page.json.assets[0].assetId, index.assets[1].assetId);
    assert.ok(!page.bytes.toString().includes(dir)); assert.ok(!Object.hasOwn(page.json.assets[0], 'offset'));
    const filtered = await call(base, '/api/assets?filter=pixel'); assert.equal(filtered.json.total, 1);
    assert.equal(filtered.json.assets[0].path, 'data/pixel.btx');
    const exact=await call(base,'/api/assets?filter=data%2FPIXEL.btx&exact=1');
    assert.equal(exact.json.assets[0].assetId,filtered.json.assets[0].assetId);
    assert.equal((await call(base,'/api/assets?filter=pixel&exact=1')).json.total,0);
    for (const query of ['limit=101', 'limit=0', 'offset=-1', 'offset=nope']) assert.equal((await call(base, `/api/assets?${query}`)).status, 400);
    assert.equal((await call(base, '/api/files/' + 'a'.repeat(64))).status, 404);
    for (const route of ['/dataset.local.json', '/src/server.ts', '/%2e%2e/dataset.local.json', '/api/assets/data/value.bin/prepare']) assert.equal((await call(base, route)).status, 404);
    assert.equal((await call(base, '/api/status', { headers: { Origin: 'https://different.example' } })).status, 403);
  }));
});

test('app accepts only the configured proxy origin without trusting forwarded headers', async () => {
  await fixture(async ({ config }) => {
    const app = await createAssetServer(config, 'synthetic', { publicOrigin: 'https://udg.example', loadingMode: 'compact' });
    try {
      await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
      const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
      assert.equal((await call(base, '/api/status', { headers: { Host: 'udg.example', Origin: 'https://udg.example' } })).status, 200);
      assert.equal((await call(base, '/api/status')).status, 403);
      assert.equal((await call(base, '/api/status', { headers: { Host: 'udg.example', Origin: 'https://other.example' } })).status, 403);
      assert.equal((await call(base, '/api/status', { headers: { 'X-Forwarded-Host': 'udg.example', 'X-Forwarded-Proto': 'https' } })).status, 403);
    } finally { await app.close(); }
  });
});

test('app converts native TS worker PNG/bin jobs, deduplicates and streams completed files', async () => {
  await fixture(async ({ config, index }) => running(config, async base => {
    const id = index.assets[0].assetId;
    const starts = await Promise.all([call(base, `/api/assets/${id}/prepare`, { method: 'POST', value: { format: 'png' } }), call(base, `/api/assets/${id}/prepare`, { method: 'POST', value: { format: 'png' } })]);
    assert.equal(starts[0].json.id, starts[1].json.id);
    const imageJob = await prepared(base, id, { format: 'png' }); assert.equal(imageJob.id, starts[0].json.id);
    const png = await call(base, imageJob.url); assert.equal(png.status, 200); assert.equal(png.headers['content-type'], 'image/png');
    assert.equal(png.bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a'); assert.equal(png.bytes.readUInt32BE(16), 2); assert.equal(png.bytes.readUInt32BE(20), 1);
    const range = await call(base, imageJob.url, { headers: { Range: 'bytes=2-5' } }); assert.equal(range.status, 206); assert.deepEqual(range.bytes, png.bytes.subarray(2, 6));
    assert.equal((await call(base, imageJob.url, { headers: { 'If-None-Match': png.headers.etag! } })).status, 304);
    const binaryJob = await prepared(base, index.assets[1].assetId, { format: 'bin' });
    assert.deepEqual((await call(base, binaryJob.url)).bytes, bin);
    const head = await call(base, binaryJob.url, { method: 'HEAD', headers: { Range: 'bytes=0-2' } }); assert.equal(head.status, 200); assert.equal(head.bytes.length, 0); assert.equal(head.headers['content-length'], String(bin.length));
  }));
});

test('app rejects unsupported preparation inputs and reports failed worker jobs', async () => {
  await fixture(async ({ config, index, dir }) => running(config, async base => {
    for (const [options, status] of [[{ format: 'png', waveId: 0 }, 400], [{ format: 'png', sampleSeconds: 1 }, 400], [{ format: 'png', arbitraryPath: '../x' }, 400], [{ format: 'mp4' }, 422], [{ format: 'jpg' }, 422], [{ format: ['png'] }, 422], [{ format: {} }, 422], [{ format: null }, 422], [{ format: 1 }, 422], [[], 400]] as const) {
      const r = await call(base, `/api/assets/${index.assets[0].assetId}/prepare`, { method: 'POST', value: options }); assert.equal(r.status, status, JSON.stringify(options)); assert.ok(!r.bytes.toString().includes(dir));
    }
    assert.equal((await call(base, '/api/assets/' + '0'.repeat(32) + '/prepare', { method: 'POST', value: { format: 'bin' } })).status, 404);
    const bad = await call(base, `/api/assets/${index.assets[2].assetId}/prepare`, { method: 'POST', value: { format: 'png' } }); assert.equal(bad.status, 202);
    let job = bad.json;
    for (let i = 0; i < 200 && ['queued', 'running'].includes(job.state); i++) { await setTimeout(20); job = (await call(base, `/api/jobs/${job.id}`)).json; }
    assert.equal(job.state, 'failed'); assert.equal(job.url, undefined); assert.ok(!JSON.stringify(job).includes(dir));
  }));
});

test('app startup compares indexed offsets to the actual CPK TOC', async () => {
  await fixture(async ({ config, index }) => {
    const corrupt = structuredClone(index); corrupt.assets[1] = { ...corrupt.assets[1], offset: corrupt.assets[1].offset - 1 };
    await atomicJson(indexFile(config, 'synthetic'), corrupt);
    await assert.rejects(createAssetServer(config, 'synthetic', { loadingMode: 'compact' }), /Index does not match archive/);
  });
});

test('app invalidates the entire source session after a source change', async () => {
  await fixture(async ({ config, index, source }) => running(config, async base => {
    const job = await prepared(base, index.assets[1].assetId, { format: 'bin' });
    const stamp = await stat(source); await utimes(source, stamp.atime, new Date(stamp.mtimeMs + 2000));
    for (const route of ['/api/status', '/api/assets', `/api/jobs/${job.id}`, job.url]) assert.equal((await call(base, route)).status, 409, route);
    assert.equal((await call(base, `/api/assets/${index.assets[1].assetId}/prepare`, { method: 'POST', value: { format: 'bin' } })).status, 409);
    // Restoring the stamp must not revive a poisoned session.
    await utimes(source, stamp.atime, stamp.mtime);
    assert.equal((await call(base, '/api/assets')).status, 409);
  }));
});

test('app cache writer lock rejects a second owner and releases for verified reuse', async () => {
  await fixture(async ({ config, index }) => {
    let original: Buffer | undefined; let artifactPath = ''; let originalMtime = 0;
    await running(config, async base => {
      const job = await prepared(base, index.assets[0].assetId, { format: 'png' });
      original = (await call(base, job.url)).bytes;
      artifactPath = path.join(config.cacheRoot, 'served-v1', `${job.url.split('/').at(-1)}.png`);
      originalMtime = (await stat(artifactPath)).mtimeMs;
      await assert.rejects(createAssetServer(config, 'synthetic', { loadingMode: 'compact' }), /Another asset server owns this cache/);
      // Failed ownership acquisition must leave the first server and lock intact.
      assert.equal((await call(base, '/api/status')).status, 200);
      assert.deepEqual((await call(base, job.url)).bytes, original);
      await assert.rejects(createAssetServer(config, 'synthetic', { loadingMode: 'compact' }), /Another asset server owns this cache/);
    });
    await running(config, async base => {
      const job = await prepared(base, index.assets[0].assetId, { format: 'png' });
      assert.deepEqual((await call(base, job.url)).bytes, original);
      assert.equal((await stat(artifactPath)).mtimeMs, originalMtime, 'verified cache should be reused without rewriting PNG');
    });
  });
});

test('app refuses a changed cached artifact and repairs it after restarting', async () => {
  await fixture(async ({ config, index }) => {
    let original: Buffer | undefined;
    await running(config, async base => {
      const job = await prepared(base, index.assets[0].assetId, { format: 'png' });
      original = (await call(base, job.url)).bytes;
      const filename = path.join(config.cacheRoot, 'served-v1', `${job.url.split('/').at(-1)}.png`);
      const stamp = await stat(filename);
      await writeFile(filename, Buffer.alloc(original.length));
      await utimes(filename, stamp.atime, new Date(stamp.mtimeMs + 2000));
      const refused = await call(base, job.url);
      assert.equal(refused.status, 409); assert.match(refused.json.error, /Cached file changed/);
      assert.notEqual(refused.headers['content-type'], 'image/png');
      assert.equal((await call(base, job.url)).status, 404);
    });
    await running(config, async base => {
      const job = await prepared(base, index.assets[0].assetId, { format: 'png' });
      const repaired = await call(base, job.url); assert.equal(repaired.status, 200);
      assert.deepEqual(repaired.bytes, original);
    });
  });
});

test('app prepares a bounded BNC geometry subset as JSON and rejects media options on meshes', async () => {
  await fixture(async ({ config, source }) => {
    await writeFile(source, syntheticCpk([{ path: 'data/mesh.bnc', bytes: syntheticBnc() }]));
    const index = await buildIndex(config.datasets[0]); await atomicJson(indexFile(config, 'synthetic'), index);
    await running(config, async base => {
      assert.equal((await call(base, `/api/assets/${index.assets[0].assetId}/prepare`, { method: 'POST', value: { format: 'mesh', sampleSeconds: 1 } })).status, 400);
      const job = await prepared(base, index.assets[0].assetId, { format: 'mesh' });
      const mesh = await call(base, job.url);
      assert.equal(mesh.headers['content-type'], 'application/json');
      assert.deepEqual(mesh.json.positions, [0, 0, 0, 2, 0, 0, 0, 3, -1]); assert.deepEqual(mesh.json.indices, [0, 1, 2]);
      assert.equal(mesh.json.coordinateSpace, 'file-local'); assert.equal(mesh.json.uvStatus, 'record-candidate-unverified');
      assert.equal((await call(base, '/model.js')).status, 200);
    });
  });
});
