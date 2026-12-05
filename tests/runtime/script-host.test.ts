import test from 'node:test';
import assert from 'node:assert/strict';
import { ScriptSession, ScriptTransitionHost, SCRIPT_GLOBAL_BYTES, scriptName, type ScriptHostState } from '../../src/runtime/script-host.ts';
import { decodeLin } from '../../src/formats/lin.ts';
import { command as op, syntheticLin } from '../fixtures/lin.ts';
function state(): ScriptHostState {
  const globals = new Uint8Array(SCRIPT_GLOBAL_BYTES); globals[1] = 7;
  return { globals, pool: new Uint32Array(6).fill(0xffffffff), poolIndices: [0, 1, 2, 3, 4], ownerFlags: new Uint8Array(17).fill(1), ownerWord: 123, singleton: null, worldConfig: 0x40,
    containers: [0, 1].map(() => ({capacity: 2, count: 2, cursor: 9n, slots: new Uint8Array(24).fill(3), records: new Uint8Array(40).fill(4)})) as ScriptHostState['containers'] };
}
const initial = () => ({ work: new Int32Array(48), flags: new Uint32Array(64) });
const first = () => decodeLin(syntheticLin([...op(0x701a, 4, 0, 0, 101), ...op(0x700e, 0, 40, 0, 0, 0, 0), ...op(0x701a, 4, 0, 0, 99)]));
test('700E preparation holds the VM, preserves work and replaces the context once', async () => {
  const s = state();let replacements=0;s.afterReplacement=()=>{replacements++;};
  const host = new ScriptTransitionHost(s); let calls = 0, finish!: (b: Uint8Array) => void;
  const session = new ScriptSession(first(), initial(), host, async (name) => { calls++; assert.equal(name, 'e40_000_000.lin'); return new Promise(resolve => {finish = resolve;}); });
  const old = session.machine; assert.equal(session.update()?.kind, 'transition');
  const before = s.globals.slice(); for (let i = 0; i < 5; i++) assert.equal(session.update(), undefined);
  assert.equal(replacements,0);
  assert.deepEqual(s.globals, before); assert.equal(calls, 1); assert.equal(old.work[4], 101);
  finish(syntheticLin([...op(0x701a, 5, 0, 0, 7), ...op(0x7025)], [null, '한글'])); await session.settled();
  assert.equal(replacements,1);
  assert.notEqual(session.machine, old); assert.equal(host.depth, 7); assert.equal(session.machine.pc, 16); assert.deepEqual(session.machine.file.texts, [null, '한글']); assert.equal(session.machine.work[4], 101);
  assert.equal(session.machine.work[5], 0); assert.equal(session.update()?.kind, 'boundary'); assert.equal(session.machine.work[5], 7);
  assert.equal(old.work[4], 101); assert.deepEqual([...s.pool], [0x1008, 0x1008, 0x1009, 0x1009, 0x100a, 0xffffffff]);
  assert.equal(s.ownerWord, 0); assert.equal(s.ownerFlags.some(Boolean), false);
  assert.deepEqual([...s.containers[0].slots], [...new Uint8Array(16), ...new Uint8Array(8).fill(3)]);
  assert.deepEqual([...s.containers[0].records], [...new Uint8Array(32), ...new Uint8Array(8).fill(4)]);
  assert.equal(s.containers[0].cursor, 0n); assert.equal(s.globals[2], 255);
});
test('failed/malformed script preparation preserves old context and state', async () => {
  for (const fail of [true, false]) {
    const s = state(), host = new ScriptTransitionHost(s), before = structuredClone(s);
    const session = new ScriptSession(first(), initial(), host, async () => { if (fail) throw new Error('offline'); return new Uint8Array(3); });
    const old = session.machine; session.update(); await session.settled();
    assert.equal(session.phase, 'faulted'); assert.equal(session.machine, old); assert.deepEqual(s, before); assert.equal(session.update(), undefined);
  }
});
test('stop aborts preparation and ignores a late response', async () => {
  const s = state(), before = structuredClone(s); let finish!: (b: Uint8Array) => void, signal!: AbortSignal;
  const session = new ScriptSession(first(), initial(), new ScriptTransitionHost(s), async (_, sig) => { signal = sig; return new Promise(resolve => {finish = resolve;}); });
  session.update(); const old = session.machine; session.stop(); assert.equal(signal.aborted, true);
  finish(syntheticLin(op(0x7025))); await session.settled(); assert.equal(session.phase, 'stopped'); assert.equal(session.machine, old); assert.deepEqual(s, before);
});
test('unsupported native resources and mutated state fail before commit', async () => {
  const s = state(), host = new ScriptTransitionHost(s); let finish!: (b: Uint8Array) => void;
  const session = new ScriptSession(first(), initial(), host, async () => new Promise(resolve => {finish = resolve;}));
  session.update(); new DataView(s.globals.buffer).setUint32(12, 1 << 17, true); const before = structuredClone(s);
  finish(syntheticLin(op(0x7025))); await session.settled(); assert.equal(session.phase, 'faulted'); assert.deepEqual(s, before);
  for (const mutate of [(v: ScriptHostState) => {v.globals[1] = 255;}, (v: ScriptHostState) => {v.poolIndices[0] = 90;}, (v: ScriptHostState) => {v.globals[16 + 7 * 0xc90 + 0x1c] = 1;}]) {
    const invalid = state(); mutate(invalid); assert.throws(() => new ScriptTransitionHost(invalid));
  }
  assert.equal(scriptName([40, 0, 0]), 'e40_000_000.lin'); assert.throws(() => scriptName([-1, 0, 0]));
});
