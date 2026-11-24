import test from 'node:test';
import assert from 'node:assert/strict';
import { decodeBncSimpleMesh } from '../../src/formats/bnc.ts';

// Independently assembled declarative fixture; no game bytes or parser reuse.
import { syntheticBnc as fixture } from '../fixtures/bnc.ts';

test('BNC direct section pointers preserve zero vertices, file axes and UV edges', () => {
  const mesh = decodeBncSimpleMesh(fixture());
  assert.equal(mesh.name, 'triangle'); assert.equal(mesh.coordinateSpace, 'file-local');
  assert.equal(mesh.uvStatus, 'record-candidate-unverified');
  assert.deepEqual([...mesh.positions], [0, 0, 0, 2, 0, 0, 0, 3, -1]);
  assert.deepEqual([...mesh.indices], [0, 1, 2]); assert.deepEqual([...mesh.cornerUvs], [0, 0, 1, 0, 0, 1]);
  assert.equal(mesh.sourceRanges.uvRecordCount, 1);
});

test('BNC rejects truncated wrappers, out-of-section pointers and mismatched extents', () => {
  assert.throws(() => decodeBncSimpleMesh(fixture().subarray(0, -1)), /wrapper section/);
  const pointer = fixture(); pointer.writeBigUInt64LE(0xffffffffffffffffn, 16 + 0x80);
  assert.throws(() => decodeBncSimpleMesh(pointer), /pointer outside/);
  const size = fixture(); size.writeBigUInt64LE(65n, 16 + 0x100 + 0x30);
  assert.throws(() => decodeBncSimpleMesh(size), /noncontiguous/);
  const uv = fixture(); uv.writeUInt16LE(1, 16 + 0x180 + 64 + 22);
  assert.throws(() => decodeBncSimpleMesh(uv), /UV record index/);
});

test('BNC rejects unsupported poses/face layouts rather than inventing output', () => {
  for (const [offset, value, pattern] of [
    [16 + 4, 0x010102, /version/],
    [16 + 0x10, 3, /two-node/],
    [16 + 0x180 + 16, 0x200, /influences/],
    [16 + 0x180 + 64 + 12, 0, /quad/],
    [16 + 0x180 + 64 + 16, 8, /quad/],
    [16 + 0x180 + 64, 3, /triangle vertex/],
  ] as const) {
    const bytes = fixture(); bytes.writeUInt32LE(value, offset); assert.throws(() => decodeBncSimpleMesh(bytes), pattern);
  }
  const nonfinite = fixture(); nonfinite.writeFloatLE(NaN, 16 + 0x180 + 20);
  assert.throws(() => decodeBncSimpleMesh(nonfinite), /non-finite/);
});

