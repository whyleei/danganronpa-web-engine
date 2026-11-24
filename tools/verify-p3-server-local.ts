/** Isolated cache and ephemeral port; never stops the user's running server. */
import assert from 'node:assert/strict';
import { mkdir, copyFile } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { loadConfig, indexFile, atomicJson } from '../src/dataset.ts';
import { createAssetServer } from '../src/server.ts';

const original = await loadConfig(path.resolve('dataset.local.json'));
const config = { ...original, cacheRoot: path.join(original.cacheRoot, 'verification', 'p3-http-cache') };
await mkdir(path.dirname(indexFile(config, 'udg-steam-ko')), { recursive: true });
await copyFile(indexFile(original, 'udg-steam-ko'), indexFile(config, 'udg-steam-ko'));
const app = await createAssetServer(config, 'udg-steam-ko', {loadingMode:'compact'});
try {
  await new Promise<void>(resolve => app.server.listen(0, '127.0.0.1', resolve));
  const base = `http://127.0.0.1:${(app.server.address() as { port: number }).port}`;
  const json = async (route: string, options?: RequestInit) => {
    const response = await fetch(base + route, { ...options, signal: AbortSignal.timeout(15000) });
    assert.ok(response.ok, `HTTP ${response.status}`); return response.json();
  };
  const records = [];
  for (const [member, format] of [['data/_chr/en00_helmet.bnc', 'mesh'], ['data/_scr/ha/e00_000_000.lin', 'bin']]) {
    const page = await json(`/api/assets?filter=${encodeURIComponent(member)}`);
    const asset = page.assets.find((a: any) => a.path === member); assert.ok(asset);
    let job = await json(`/api/assets/${asset.assetId}/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ format }) });
    for (let n = 0; ['queued', 'running'].includes(job.state) && n < 100; n++) { await setTimeout(50); job = await json(`/api/jobs/${job.id}`); }
    assert.equal(job.state, 'ready', JSON.stringify(job));
    const response = await fetch(base + job.url), bytes = new Uint8Array(await response.arrayBuffer()); assert.equal(response.status, 200);
    if (format === 'mesh') {
      const mesh = JSON.parse(new TextDecoder().decode(bytes)); assert.equal(mesh.positions.length / 3, 68); assert.equal(mesh.indices.length / 3, 132);
      records.push({ member, format, outputBytes: bytes.length, vertices: 68, triangles: 132 });
    } else {
      const parserPath = '../dist/web/formats/lin.js', runtimePath = '../dist/web/runtime/lin-machine.js';
      const { decodeLin } = await import(parserPath) as typeof import('../src/formats/lin.ts');
      const { LinMachine } = await import(runtimePath) as typeof import('../src/runtime/lin-machine.ts');
      const machine = new LinMachine(decodeLin(bytes), { work: new Int32Array(48), flags: new Uint32Array(64), chaserSlots: new Uint16Array(2), nativeBoot: { mainFlags: 0, playerModelId: 0, sentinelByte: 0, modeByte: 0, auxiliaryByte: 0, counter0: 0, counter1: 0 } });
      const result = machine.run(2048);
      assert.deepEqual(result.event, { kind: 'yield', offset: 5223, reason: 'boot-reset' }); assert.equal(machine.pc, 5233);
      assert.equal(machine.nativeBoot!.playerModelId, 1); assert.equal(machine.nativeBoot!.sentinelByte, 255);
      const followingUpdate = machine.run(2048);
      assert.equal(followingUpdate.event.kind, 'blocked'); assert.equal(followingUpdate.event.offset, 5250);
      assert.equal(followingUpdate.event.kind === 'blocked' && followingUpdate.event.opcode, 0x700e);
      assert.equal(machine.pc, 5250); assert.equal(machine.work[4], 101); assert.equal(machine.work[5], 0);
      records.push({ member, format, outputBytes: bytes.length, compiledExecution: result, followingUpdate, finalPc: machine.pc });
    }
    const range = await fetch(base + job.url, { headers: { Range: 'bytes=0-15' } }); assert.equal(range.status, 206); assert.equal((await range.arrayBuffer()).byteLength, 16);
  }
  for (const route of ['/model.js', '/performance.js', '/script.js', '/formats/lin.js', '/runtime/lin-machine.js', '/runtime/boot-state.js', '/runtime/native-clock.js']) {
    const response = await fetch(base + route); assert.equal(response.status, 200); assert.match(response.headers.get('content-type')!, /javascript/); await response.text();
  }
  await atomicJson(path.join(original.cacheRoot, 'verification/p3-http.json'), { at: new Date().toISOString(), records, compiledModulesDelivered: true, actualBrowserExecutionVerified: false });
  console.log(JSON.stringify(records));
} finally { await app.close(); }
