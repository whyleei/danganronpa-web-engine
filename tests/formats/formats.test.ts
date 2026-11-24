import test from 'node:test';
import assert from 'node:assert/strict';
import { inflateSync } from 'node:zlib';
import { decodeBtx, decodeBtxToPng, decodeDds, unwrapTexture } from '../../src/formats/btx.ts';
import { inspectLin, inspectUsm, readAwb, readPak, readPakPath } from '../../src/formats/inspect.ts';

function shtx4(): Buffer {
  const b = Buffer.alloc(81); b.write('SHTX'); b.writeUInt16LE(2, 4); b.writeUInt16LE(1, 6); b.writeUInt16LE(4, 8);
  b.set([255, 0, 0, 255], 20); b.set([0, 255, 0, 128], 24); b[80] = 0x21; return b;
}

test('4-bit SHTX uses low nibble first and preserves RGBA alpha', () => {
  const image = decodeBtx(shtx4()); assert.equal(image.width, 2); assert.equal(image.height, 1);
  assert.deepEqual([...image.rgba], [255, 0, 0, 255, 0, 255, 0, 128]);
  assert.throws(() => decodeBtx(shtx4().subarray(0, 80)), /Truncated/);
});

test('PNG contains independent unfiltered scanline and RGBA IHDR', () => {
  const png = decodeBtxToPng(shtx4()); assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.equal(png.readUInt32BE(16), 2); assert.equal(png.readUInt32BE(20), 1); assert.equal(png[25], 6);
  const size = png.readUInt32BE(33); assert.equal(png.subarray(37, 41).toString(), 'IDAT');
  assert.deepEqual([...inflateSync(png.subarray(41, 41 + size))], [0, 255, 0, 0, 255, 0, 255, 0, 128]);
});

function dds(fourcc: string): Buffer {
  const b = Buffer.alloc(fourcc === 'DXT1' ? 136 : 144); b.write('DDS '); b.writeUInt32LE(124, 4); b.writeUInt32LE(4, 12); b.writeUInt32LE(4, 16); b.writeUInt32LE(32, 76); b.write(fourcc, 84); return b;
}

test('BC1 decodes endpoint red and the transparent fourth color', () => {
  const b = dds('DXT1'); b.writeUInt16LE(0xf800, 128); assert.deepEqual([...decodeDds(b).rgba.subarray(0, 4)], [255, 0, 0, 255]);
  b.writeUInt16LE(0, 128); b.writeUInt16LE(0xffff, 130); b.writeUInt32LE(0xffffffff, 132); assert.deepEqual([...decodeDds(b).rgba.subarray(0, 4)], [0, 0, 0, 0]);
});

test('BC3 alpha index seven selects 255 for alpha0 <= alpha1', () => {
  const b = dds('DXT5'); b[128] = 10; b[129] = 20; b[130] = 7; b.writeUInt16LE(0xf800, 136);
  assert.deepEqual([...decodeDds(b).rgba.subarray(0, 4)], [255, 0, 0, 255]);
  b.writeUInt32LE(0x200, 112); assert.throws(() => decodeDds(b), /cube/);
});

test('DR compression supports overlapping references and size limits', () => {
  const b = Buffer.alloc(18); b.set(Buffer.from('fcaa55a7', 'hex')); b.writeUInt32LE(8, 4); b.writeUInt32LE(18, 8);
  b.set([1, 65, 0x80, 1, 0x63, 0], 12); // A, four copies at distance 1, three repeats, then zero literal.
  assert.equal(unwrapTexture(b).toString(), 'AAAAAAAA');
  assert.throws(() => unwrapTexture(b, 4), /size/);
  b[15] = 0; assert.throws(() => unwrapTexture(b), /back-reference/);
});

test('DR accepts exactly four layers and rejects a fifth', () => {
  const wrap = (payload: Buffer): Buffer => {
    const header = Buffer.alloc(12); header.set(Buffer.from('fcaa55a7', 'hex'));
    header.writeUInt32LE(payload.length, 4); header.writeUInt32LE(14 + payload.length, 8);
    return Buffer.concat([Buffer.from('GX3\0'), header, Buffer.from([0x20, payload.length]), payload]);
  };
  const original = shtx4(); let packed = original;
  for (let i = 0; i < 4; i++) packed = wrap(packed);
  assert.deepEqual(unwrapTexture(packed), original);
  assert.deepEqual(decodeBtx(packed).rgba, decodeBtx(original).rgba);
  assert.throws(() => unwrapTexture(wrap(packed)), /Too many/);
});

test('SHTXFf preserves declared dimensions and rejects missing or extra rows', () => {
  const b = Buffer.alloc(28); b.write('SHTXFf'); b.writeUInt16LE(2, 6); b.writeUInt16LE(2, 8);
  b.set([255, 0, 0, 255, 0, 255, 0, 128, 0, 0, 255, 64, 1, 2, 3, 4], 12);
  const image = decodeBtx(b);
  assert.equal(image.width, 2); assert.equal(image.height, 2);
  assert.deepEqual(image.rgba, b.subarray(12));
  assert.throws(() => decodeBtx(b.subarray(0, 20)), /declared dimensions/);
  assert.throws(() => decodeBtx(Buffer.concat([b, Buffer.alloc(8)])), /declared dimensions/);
  b.writeUInt16LE(0, 8); assert.throws(() => decodeBtx(b), /dimensions/);
});

test('Steam startup SHTXFf extracts only the submitted rectangle from verified short storage', () => {
  const data = Buffer.alloc(2048 * 2048 * 4);
  data.write('SHTXFf');
  data.writeUInt16LE(2048, 6); data.writeUInt16LE(2048, 8);
  data[10] = data[11] = 11;
  const first = 0x11223344, last = 0x55667788;
  data.writeUInt32LE(first, 12);
  data.writeUInt32LE(last, 12 + (543 * 2048 + 959) * 4);
  const path = 'data/_cg/startup_illegal_ha.btx';
  const image = decodeBtx(data, path);
  assert.deepEqual([image.width, image.height], [960, 544]);
  assert.equal(image.rgba.readUInt32LE(), first);
  assert.equal(image.rgba.readUInt32LE(image.rgba.length - 4), last);
  assert.throws(() => decodeBtx(data), /declared dimensions/);
  assert.throws(() => decodeBtx(data.subarray(0, -4), path), /declared dimensions/);
});

test('PAK rejects content overlap and unordered member offsets', () => {
  const b = Buffer.alloc(24); b.writeUInt32LE(2); b.writeUInt32LE(12, 4); b.writeUInt32LE(20, 8);
  assert.deepEqual(readPak(b).map(x => x.size), [8, 4]); b.writeUInt32LE(8, 4); assert.throws(() => readPak(b), /overlaps/);
  b.writeUInt32LE(20, 4); b.writeUInt32LE(16, 8); assert.throws(() => readPak(b), /Unordered/);
});

test('Explicit nested PAK paths preserve child bytes and limit recursion', () => {
  const inner = Buffer.alloc(12); inner.writeUInt32LE(1); inner.writeUInt32LE(8, 4); inner.write('DATA', 8);
  const outer = Buffer.alloc(20); outer.writeUInt32LE(1); outer.writeUInt32LE(8, 4); inner.copy(outer, 8);
  assert.equal(readPakPath(outer, [0, 0]).toString(), 'DATA');
  assert.throws(() => readPakPath(outer, [2]), /bounds/);
  assert.throws(() => readPakPath(outer, Array(9).fill(0)), /depth/);
});

test('LIN decodes Korean UTF-16 while preserving control text and rejects invalid offsets', () => {
  const text = Buffer.from('한글\n\0', 'utf16le'), b = Buffer.alloc(32 + text.length);
  b.writeUInt32LE(2); b.writeUInt32LE(16, 4); b.writeUInt32LE(24, 8); b.writeUInt32LE(b.length, 12); b.writeUInt32LE(1, 24); b.writeUInt32LE(8, 28); text.copy(b, 32);
  const lin = inspectLin(b); assert.equal(lin.text.strings[0], '한글\n'); assert.equal(lin.bytecodeBytes, 8);
  b.writeUInt32LE(7, 28); assert.throws(() => inspectLin(b), /overlaps|offset/);
});

test('AWB reports truncated prefix without claiming payload validation', () => {
  const b = Buffer.alloc(64); b.write('AFS2'); b[4] = 1; b[5] = 4; b.writeUInt16LE(2, 6); b.writeUInt32LE(1, 8); b.writeUInt16LE(32, 12);
  b.writeUInt32LE(26, 18); b.writeUInt32LE(1000, 22); b.write('HCA\0', 32); b.write('fmt\0', 40); b[44] = 2; b.writeUIntBE(48000, 45, 3);
  const awb = readAwb(b); assert.equal(awb.prefixOnly, true); assert.equal(awb.waves[0].offset, 32); assert.equal(awb.waves[0].sampleRate, 48000);
  b[5] = 0; assert.throws(() => readAwb(b), /Unsupported/);
});

test('USM bounded prefix identifies incomplete final packet', () => {
  const b = Buffer.alloc(64); b.write('CRID'); b.writeUInt32BE(120, 4); b[9] = 24;
  const usm = inspectUsm(b); assert.equal(usm.packets[0].complete, false); assert.equal(usm.packets[0].packetBytes, 128);
  b.writeUInt32BE(0, 4); assert.throws(() => inspectUsm(b), /size/);
});
