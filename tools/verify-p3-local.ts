/** Read-only native-backed LIN/model checks on user-provided data. */
import assert from 'node:assert/strict';
import { parseArgs } from 'node:util';
import path from 'node:path';
import { atomicJson, loadConfig, loadIndex, selectAsset, withAsset, sha256 } from '../src/dataset.ts';
import { decodeLin, decodeLinInstructionAt } from '../src/formats/lin.ts';
import { LinMachine } from '../src/runtime/lin-machine.ts';
import { decodeBncSimpleMesh } from '../src/formats/bnc.ts';

const { values } = parseArgs({ options: { config: { type: 'string', default: 'dataset.local.json' }, output: { type: 'string', default: 'cache/verification/p3-local.json' } } });
const config = await loadConfig(path.resolve(values.config!)), scripts = [];
for (const datasetId of ['udg-steam-ko', 'udg-vita-ko']) {
  if (!config.datasets.some(p => p.id === datasetId)) continue;
  const index = await loadIndex(config, datasetId);
  for (const name of ['e00_000_000', 'e00_000_100', 'e00_000_105']) {
    const asset = selectAsset(index, `data/_scr/ha/${name}.lin`);
    const data = await withAsset(config, index, asset, (archive, entry) => archive.readMember(entry, { maxBytes: 8 * 1024 * 1024 }));
    const file = decodeLin(data), commands = []; let pc = file.bytecodeOffset, stop;
    while (pc < file.bytecodeEnd && commands.length < 100000) {
      try { const ins = decodeLinInstructionAt(file, pc); commands.push({ offset: pc, opcode: ins.opcode, operandBytes: ins.operands.length }); pc = ins.nextOffset; }
      catch (error) { stop = (error as Error).message; break; }
    }
    assert.equal(commands[0].opcode, 0x7000);
    const vm = new LinMachine(file, { work: new Int32Array(48), flags: new Uint32Array(64), chaserSlots: new Uint16Array(2), nativeBoot: { mainFlags: 0, playerModelId: 0, sentinelByte: 0, modeByte: 0, auxiliaryByte: 0, counter0: 0, counter1: 0 } });
    const diagnostic = vm.run(2048);
    let followingUpdate;
    if (name === 'e00_000_000') {
      assert.equal(commands[1].opcode, 0x7030);
      assert.deepEqual(diagnostic.event, { kind: 'yield', offset: 5223, reason: 'boot-reset' });
      assert.equal(vm.pc, 5233);
      assert.equal(vm.flags[0x4ef >>> 5] >>> (0x4ef & 31) & 1, 1);
      assert.equal(vm.nativeBoot!.playerModelId, 1); assert.equal(vm.nativeBoot!.sentinelByte, 255);
      followingUpdate = vm.run(2048);
      assert.equal(followingUpdate.event.kind, 'blocked'); assert.equal(followingUpdate.event.offset, 5250);
      assert.equal(followingUpdate.event.kind === 'blocked' && followingUpdate.event.opcode, 0x700e);
      assert.equal(vm.pc, 5250); assert.equal(vm.work[4], 101); assert.equal(vm.work[5], 0);
    }
    scripts.push({ datasetId, fingerprint: index.fingerprint, path: asset.path, sha256: sha256(data), bytecodeSha256: sha256(Buffer.from(file.bytecode)), textCount: file.texts.length, hangulEntries: file.texts.filter(s => s && /[가-힣]/.test(s)).length, declaredSize: file.declaredSize, decodedPrefixInstructions: commands.length, prefix: commands.slice(0, 12), stop: stop ?? 'bytecode end', diagnosticWithExplicitZeroState: diagnostic, followingUpdate, finalPc: vm.pc });
  }
}
const index = await loadIndex(config, 'udg-steam-ko'), asset = selectAsset(index, 'data/_chr/en00_helmet.bnc');
const data = await withAsset(config, index, asset, (archive, entry) => archive.readMember(entry, { maxBytes: 32 * 1024 * 1024 }));
const mesh = decodeBncSimpleMesh(data); assert.equal(mesh.positions.length / 3, 68); assert.equal(mesh.indices.length / 3, 132);
const model = { assetId: asset.assetId, path: asset.path, sourceSha256: sha256(data), name: mesh.name, vertices: mesh.positions.length / 3, triangles: mesh.indices.length / 3, uvStatus: mesh.uvStatus };
await atomicJson(path.resolve(values.output!), { at: new Date().toISOString(), model, scripts, originalExecutionObserved: false, webglRenderingVerified: false });
console.log(JSON.stringify({ report: path.resolve(values.output!), model, scripts: scripts.map(s => ({ datasetId: s.datasetId, path: s.path, textCount: s.textCount, decodedPrefixInstructions: s.decodedPrefixInstructions, stop: s.stop, execution: s.diagnosticWithExplicitZeroState.event, followingUpdate: s.followingUpdate?.event, finalPc: s.finalPc })) }, null, 2));
