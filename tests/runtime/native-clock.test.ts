import test from 'node:test';
import assert from 'node:assert/strict';
import { NativeClock, RenderIndependentClock, REFERENCE_STEP_US } from '../../src/runtime/native-clock.ts';

test('native clock preserves the four-sample history and explicit bootstrap', () => {
  const clock = new NativeClock();
  assert.deepEqual(Array.from({ length: 6 }, () => clock.advanceElapsedUs(16667)), [32, 32, 32, 32, 32, 32]);
  clock.reset();
  assert.deepEqual(Array.from({ length: 5 }, () => clock.advanceElapsedUs(0)), [25, 18, 10, 3, 3]);
  clock.reset();
  assert.equal(clock.advanceElapsedUs(16667), 32);
});

test('native clock converges to elapsed-derived units and applies speed before cap', () => {
  for (const [elapsedUs, expected] of [[8333, 16], [4167, 8], [33334, 64]]) {
    const clock = new NativeClock(); let value = 0;
    for (let i = 0; i < 4; i++) value = clock.advanceElapsedUs(elapsedUs);
    assert.equal(value, expected);
  }
  const normal = new NativeClock(), extended = new NativeClock();
  assert.deepEqual(Array.from({ length: 4 }, () => normal.advanceElapsedUs(0x7fffffff)), [56, 80, 96, 96]);
  assert.deepEqual(Array.from({ length: 4 }, () => extended.advanceElapsedUs(0x7fffffff, { extendedCap: true })), [56, 80, 104, 128]);
  assert.equal(new NativeClock().advanceElapsedUs(16667, { speed: 64 }), 16);
  assert.equal(new NativeClock().advanceElapsedUs(16667, { speed: 0 }), 0);
  assert.equal(new NativeClock().advanceElapsedUs(16667, { speed: 32767 }), 96);
  assert.equal(new NativeClock().advanceElapsedUs(16667, { speed: 32767, extendedCap: true }), 192);
});

test('invalid clock inputs reject before changing the sample history', () => {
  const actual = new NativeClock(), reference = new NativeClock();
  for (const elapsed of [-1, 1.5, NaN, Infinity, 0x80000000]) assert.throws(() => actual.advanceElapsedUs(elapsed));
  for (const speed of [-1, 1.5, NaN, 32768]) assert.throws(() => actual.advanceElapsedUs(0, { speed }));
  assert.throws(() => actual.advanceElapsedUs(0, { extendedCap: 1 as unknown as boolean }));
  for (const elapsed of [0, 10000, 30000, 66668]) assert.equal(actual.advanceElapsedUs(elapsed), reference.advanceElapsedUs(elapsed));
});

test('60/120/144/240Hz presentation timelines yield identical simulation progress', () => {
  for (const hz of [60, 120, 144, 240]) {
    const clock = new RenderIndependentClock(); let previous = 0, steps = 0, units = 0, result;
    for (let frame = 1; frame <= hz; frame++) {
      const now = Math.round(frame * 1000000 / hz);
      result = clock.advanceElapsedUs(now - previous, {}, delta => { units += delta; });
      steps += result.steps; assert.equal(result.droppedUs, 0); previous = now;
    }
    assert.equal(steps, 59); assert.equal(units, 59 * 32);
    assert.equal(result!.alpha, (1000000 - 59 * REFERENCE_STEP_US) / REFERENCE_STEP_US);
  }
});

test('catch-up bounds simulation work, preserves fractional time, and reset discards suspended time', () => {
  const clock = new RenderIndependentClock({ maxSteps: 2 }), deltas: number[] = [];
  assert.deepEqual(clock.advanceElapsedUs(REFERENCE_STEP_US * 5 + 1234, {}, delta => deltas.push(delta)), { steps: 2, alpha: 1234 / REFERENCE_STEP_US, droppedUs: REFERENCE_STEP_US * 3 });
  assert.deepEqual(deltas, [32, 32]);
  assert.deepEqual(clock.advanceElapsedUs(REFERENCE_STEP_US - 1234), { steps: 1, alpha: 0, droppedUs: 0 });
  clock.advanceElapsedUs(4321); clock.reset();
  assert.deepEqual(clock.advanceElapsedUs(REFERENCE_STEP_US - 1), { steps: 0, alpha: (REFERENCE_STEP_US - 1) / REFERENCE_STEP_US, droppedUs: 0 });
  assert.deepEqual(clock.advanceElapsedUs(1, {}, delta => deltas.push(delta)), { steps: 1, alpha: 0, droppedUs: 0 });
  assert.equal(deltas.at(-1), 32);
});

test('invalid scheduler arguments leave the accumulator unchanged', () => {
  for (const maxSteps of [0, -1, 1.5, Infinity]) assert.throws(() => new RenderIndependentClock({ maxSteps }));
  const clock = new RenderIndependentClock(); clock.advanceElapsedUs(4000);
  assert.throws(() => clock.advanceElapsedUs(-1));
  assert.throws(() => clock.advanceElapsedUs(10000, { speed: -1 }));
  assert.throws(() => clock.advanceElapsedUs(10000, {}, 1 as unknown as (delta: number) => void));
  assert.deepEqual(clock.advanceElapsedUs(REFERENCE_STEP_US - 4000), { steps: 1, alpha: 0, droppedUs: 0 });
});

test('step exceptions consume that step, retain pending time, and reject reentrant changes', () => {
  const clock = new RenderIndependentClock({ maxSteps: 2 });
  const failure = new Error('simulation failed');
  assert.throws(() => clock.advanceElapsedUs(REFERENCE_STEP_US * 2 + 7, {}, () => { throw failure; }), error => error === failure);
  assert.deepEqual(clock.advanceElapsedUs(0), { steps: 1, alpha: 7 / REFERENCE_STEP_US, droppedUs: 0 });
  clock.reset();
  let callbacks = 0;
  assert.deepEqual(clock.advanceElapsedUs(REFERENCE_STEP_US * 2, {}, () => {
    callbacks++;
    assert.throws(() => clock.reset(), /active simulation step/);
    assert.throws(() => clock.advanceElapsedUs(0), /active simulation step/);
  }), { steps: 2, alpha: 0, droppedUs: 0 });
  assert.equal(callbacks, 2);
  clock.reset();
  assert.deepEqual(clock.advanceElapsedUs(0), { steps: 0, alpha: 0, droppedUs: 0 });
});
