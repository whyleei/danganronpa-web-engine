import test from 'node:test';
import assert from 'node:assert/strict';
import { startFadeToColor, advanceFadeToColor,startFadeFromColor,advanceFade,readFadePalette, type FadeState } from '../../src/runtime/fade.ts';
const empty = (): FadeState => ({worldFlags: 0x100, color: 0, rate: 0, progress: 0, direction: 1});
test('recovered fade advances in native units and preserves palette RGB and unrelated flags', () => {
  const s = empty(); startFadeToColor(s, 30, 1, new Uint32Array([0, 0x00123456]));
  advanceFadeToColor(s, 32); assert.equal(s.progress, 136); assert.equal(s.color, 0x04123456);
  for (let i = 0; i < 30; i++) advanceFadeToColor(s, 32);
  assert.equal(s.progress, 4096); assert.equal(s.rate, 0); assert.equal(s.color, 0x80123456); assert.equal(s.worldFlags, 0x800100);
});
test('fade back clears only native fade bits and palette is relocated from PARAMS header',()=>{
 const bytes=Buffer.alloc(72+476*4);bytes.writeBigUInt64LE(72n,24);bytes.writeUInt32LE(476,32);bytes.writeUInt32LE(0x123456,72+880);const palette=readFadePalette(bytes),s=empty();startFadeToColor(s,0,0,palette);startFadeFromColor(s,30,0,palette);assert.equal(s.color,0x80123456);assert.equal(s.direction,0);for(let i=0;i<31;i++)advanceFade(s,32);assert.equal(s.progress,-120);assert.equal(s.worldFlags,0x100);assert.equal(s.rate,0);advanceFade(s,32);assert.equal(s.progress,-120);assert.throws(()=>readFadePalette(bytes.subarray(0,bytes.length-1)),/palette/);
});
test('zero-rate fade completes immediately, bit23 skips helper, invalid input is atomic', () => {
  const s = empty(); startFadeToColor(s, 0, 0, new Uint32Array([0xabcdef])); assert.equal(s.color, 0x80abcdef);
  const before = {...s}; startFadeToColor(s, 30, 0, new Uint32Array([0])); assert.deepEqual(s, before);
  for (const delta of [-1, 193, 1.5]) { assert.throws(() => advanceFadeToColor(s, delta)); assert.deepEqual(s, before); }
  assert.throws(() => startFadeToColor(s, 1, 1, new Uint32Array(1))); assert.deepEqual(s, before);
});
