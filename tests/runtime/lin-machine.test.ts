import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeLin } from '../../src/formats/lin.ts';
import { LinMachine } from '../../src/runtime/lin-machine.ts';
import { syntheticLin, command as op } from '../fixtures/lin.ts';
const machine = (code: number[], work = new Int32Array(48)) => new LinMachine(decodeLin(syntheticLin(code)), { work, flags: new Uint32Array(64) });

test('LIN work arithmetic matches signed int32 overflow, multiplication and truncating division', () => {
  const work = new Int32Array(48); work[7] = 0x7fffffff;
  const vm = machine([...op(0x701a, 7, 1, 0, 1), ...op(0x701a, 7, 3, 0, 3), ...op(0x701a, 7, 4, 0, 3), ...op(0x701a, 7, 4, 0, 0), ...op(0x7025)], work);
  assert.equal(vm.step().kind, 'continue'); assert.equal(vm.work[7], -2147483648);
  vm.step(); assert.equal(vm.work[7], -2147483648);
  vm.step(); assert.equal(vm.work[7], -715827882); vm.step(); assert.equal(vm.work[7], -715827882);
  assert.equal(vm.step().kind, 'boundary'); assert.equal(work[7], 0x7fffffff);
});
test('LIN flags preserve bit31, accept nonzero set and clear independently', () => {
  const vm = machine([...op(0x7017, 0, 31, 2), ...op(0x7017, 0, 32, 1), ...op(0x7017, 0, 31, 0), ...op(0x7025)]);
  vm.step(); assert.equal(vm.flags[0], 0x80000000); vm.step(); assert.equal(vm.flags[1], 1);
  vm.step(); assert.equal(vm.flags[0], 0); assert.equal(vm.flags[1], 1);
});
test('LIN unknown effects and special state slots block without advancing or mutating', () => {
  for (const bytes of [op(0x701a, 3, 0, 0, 5), op(0x7017, 7, 0xef, 0), op(0x7017, 7, 0xf5, 1), op(0x7017, 5, 0x18, 1), op(0x7001, 0, 0), op(0x7030, 0, 0x19, 0, 1, 0, 0, 0, 1)]) {
    const vm = machine(bytes); const result = vm.step();
    assert.equal(result.kind, 'blocked'); assert.equal(vm.pc, 12); assert.equal(vm.step(), result);
    assert.equal(vm.work.some(Boolean), false); assert.equal(vm.flags.some(Boolean), false);
  }
});
test('LIN work condition uses left associative native operators and supported jump skipping', () => {
  const code = [...op(0x7033, 0, 7, 0, 0, 1, 7, 0, 8, 0, 0, 1, 6, 0, 9, 0, 0, 1, 0x70, 0x4f), ...op(0x701b, 0, 5), ...op(0x701a, 10, 0, 0, 42), ...op(0x7025), ...op(0x7018, 0, 5), ...op(0x7025)];
  const work = new Int32Array(48); work[7] = 1; // (true OR false) AND false => false
  const vm = machine(code, work); assert.equal(vm.run().event.kind, 'boundary'); assert.equal(vm.work[10], 0);
  work[9] = 1;
  const second = machine(code, work); assert.equal(second.run().event.kind, 'boundary'); assert.equal(second.work[10], 42);
});
test('LIN movie waits at original PC and resumes only after matching host completion', () => {
  const vm = machine([...op(0x7005, 1, 2, 0), ...op(0x7025)]);
  const event = vm.run().event; assert.deepEqual(event, { kind: 'movie', offset: 12, movieId: 258, mode: 0 });
  assert.equal(vm.pc, 12); assert.equal(vm.step(), event); assert.throws(() => vm.completeMovie(13), /matching/);
  vm.completeMovie(12); assert.equal(vm.pc, 17); assert.equal(vm.step().kind, 'boundary');
});

test('LIN chaser selector maps both slots and clears only the selected native word', () => {
  for (const [character, native] of [[0, 1], [1, 4], [10, 0x7a], [15, 0x7b], [12, 0x5d], [13, 0x70]]) {
    for (const side of [0, 1]) {
      const slots = new Uint16Array([77, 88]);
      const file = decodeLin(syntheticLin([...op(0x7030, 0, 0x19, 0, character, 0, 2, 0, side), ...op(0x7030, 0, 0x19, 0xff, 0xff, 0, 0, 0, side), ...op(0x7025)]));
      const vm = new LinMachine(file, { work: new Int32Array(48), flags: new Uint32Array(64), chaserSlots: slots });
      assert.equal(vm.step().kind, 'continue'); assert.equal(vm.chaserSlots![side === 1 ? 0 : 1], native);
      assert.equal(vm.step().kind, 'continue'); assert.equal(vm.chaserSlots![side === 1 ? 0 : 1], 0);
      assert.equal(vm.chaserSlots![side === 1 ? 1 : 0], side === 1 ? 88 : 77); assert.deepEqual([...slots], [77, 88]);
    }
  }
});

test('LIN chaser invalid inputs and unimplemented extended effects do not change state', () => {
  for (const bytes of [op(0x7030, 0, 0x19, 0, 2, 0, 1, 0, 1), op(0x7030, 0, 0x19, 0, 1, 0, 0, 0, 2), op(0x7030, 0, 0x2e, 0, 0, 0, 0, 0, 0), op(0x7030, 0, 0x2f, 0, 1, 0, 0, 0, 0)]) {
    const vm = new LinMachine(decodeLin(syntheticLin(bytes)), { work: new Int32Array(48), flags: new Uint32Array(64), chaserSlots: new Uint16Array([77, 88]) });
    assert.equal(vm.step().kind, 'blocked'); assert.equal(vm.pc, 12); assert.deepEqual([...vm.chaserSlots!], [77, 88]);
  }
});
test('LIN jump loops obey instruction budget and malformed labels never use marker resynchronization', () => {
  const marker = machine([...op(0x7018, 0, 1), ...op(0x7025)]);
  assert.equal(marker.step().kind, 'continue'); assert.equal(marker.pc, 16);
  const vm = machine([...op(0x701b, 0, 1), ...op(0x7018, 0, 1), ...op(0x701b, 0, 1)]);
  assert.equal(vm.run(20).steps, 20); assert.equal(vm.pending, undefined);
  const invalid = machine([...op(0x701b, 0, 1), 0, 0, ...op(0x7018, 0, 1)]);
  assert.equal(invalid.step().kind, 'blocked'); assert.equal(invalid.pc, 12);
});

test('LIN mode0 reset commits only exact native fields, aliases and one-update yield', () => {
  const work = new Int32Array(48).fill(99), flags = new Uint32Array(64).fill(0xa5a5a5a5), slots = new Uint16Array([122, 112]);
  const boot = { mainFlags: 0xffffffff, playerModelId: 12, sentinelByte: 3, modeByte: 7, auxiliaryByte: 9, counter0: 123, counter1: 456 };
  const code = [...op(0x7030, 0, 0x2e, 0, 0, 0xff, 0xff, 0xaa, 0xaa), ...op(0x701a, 4, 0, 0, 101), ...op(0x7021, 0, 101, 1), ...op(0x7025)];
  const vm = new LinMachine(decodeLin(syntheticLin(code)), { work, flags, chaserSlots: slots, nativeBoot: boot });
  const first = vm.run(); assert.deepEqual(first, { steps: 1, event: { kind: 'yield', offset: 12, reason: 'boot-reset' } });
  assert.equal(vm.pc, 22); assert.equal(vm.pending, undefined);
  assert.equal(vm.work[5], 0); assert.equal(vm.work[9], 0); assert.equal(vm.work[4], 99); assert.equal(vm.work[10], 99);
  assert.deepEqual([...vm.flags], [...flags]); assert.deepEqual([...vm.chaserSlots!], [0, 0]);
  assert.deepEqual(vm.nativeBoot, { mainFlags: 0xfffffeff, playerModelId: 1, sentinelByte: 255, modeByte: 0, auxiliaryByte: 0, counter0: 0, counter1: 0 });
  assert.equal(boot.mainFlags, 0xffffffff); assert.deepEqual([...slots], [122, 112]); assert.equal(work[5], 99);
  assert.equal(vm.run().event.kind, 'boundary'); assert.equal(vm.work[4], 101);
});

test('LIN reset modes and context transition modes fail atomically outside recovered subset', () => {
  for (const bytes of [op(0x7030, 0, 0x2e, 0, 1, 0, 0, 0, 0), op(0x7021, 0, 101, 0), op(0x7021, 0, 101, 2)]) {
    const vm = machine(bytes); assert.equal(vm.step().kind, 'blocked'); assert.equal(vm.pc, 12); assert.equal(vm.work.some(Boolean), false);
  }
});
