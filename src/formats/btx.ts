import { deflateSync } from 'node:zlib';

// Original implementation from the documented SHTX/DR compression layouts.
// Layout references and provenance are in docs/formats/P1_FORMATS.ko.md.
const CMP = Buffer.from('fcaa55a7', 'hex');
const MAX_BYTES = 128 * 1024 * 1024;

function need(data: Buffer, offset: number, size: number): void {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(size) || offset < 0 || size < 0 || offset + size > data.length) throw new Error('Truncated texture data');
}

/** Remove at most four GX3/DR compression layers, with explicit expansion bounds. */
export function unwrapTexture(data: Buffer, maxBytes = MAX_BYTES): Buffer {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_BYTES) throw new Error('Invalid texture expansion limit');
  for (let depth = 0; ; depth++) {
    if (data.subarray(0, 4).equals(Buffer.from('GX3\0'))) data = data.subarray(4);
    if (!data.subarray(0, 4).equals(CMP)) return data;
    if (depth === 4) throw new Error('Too many texture compression layers');
    need(data, 0, 12);
    const expected = data.readUInt32LE(4), end = data.readUInt32LE(8);
    if (expected > maxBytes || end < 12 || end > data.length) throw new Error('Invalid DR compression size');
    const out = Buffer.alloc(expected);
    let p = 12, q = 0, previous = 1;
    const byte = () => { if (p >= end) throw new Error('Truncated DR compression command'); return data[p++]; };
    const room = (n: number) => { if (q + n > expected) throw new Error('DR output exceeds declared size'); };
    const copy = (offset: number, n: number) => {
      if (offset < 1 || offset > q) throw new Error('Invalid DR back-reference');
      room(n); for (let i = 0; i < n; i++) { out[q] = out[q - offset]; q++; }
    };
    while (p < end) {
      const command = byte();
      if (command & 0x80) {
        previous = ((command & 31) << 8) | byte(); copy(previous, ((command >> 5) & 3) + 4);
      } else if ((command & 0x60) === 0x60) copy(previous, command & 31);
      else if (command & 0x40) {
        let n = command & 15; if (command & 16) n = n * 256 + byte(); n += 4;
        const value = byte(); room(n); out.fill(value, q, q + n); q += n;
      } else {
        let n = command & 31; if (command & 32) n = n * 256 + byte();
        if (p + n > end) throw new Error('Truncated DR literal');
        room(n); data.copy(out, q, p, p + n); p += n; q += n;
      }
    }
    if (q !== expected) throw new Error('DR output size mismatch');
    data = out;
  }
}

export type RgbaImage = { width: number; height: number; rgba: Buffer; format: string };

function dimensions(width: number, height: number): void {
  if (!width || !height || width > 16384 || height > 16384 || width * height * 4 > MAX_BYTES) throw new Error('Texture dimensions exceed limit');
}

/** Decode linear SHTX paletted/RGBA layouts. Unknown variants fail explicitly. */
export function decodeBtx(data: Buffer, memberPath?: string): RgbaImage {
  data = unwrapTexture(data);
  if (data.subarray(0, 4).toString('ascii') === 'DDS1') data = data.subarray(4);
  if (data.subarray(0, 4).toString('ascii') === 'DDS ') return decodeDds(data);
  if (data.subarray(0, 4).toString('ascii') !== 'SHTX') throw new Error('Unsupported BTX payload (expected SHTX or DDS)');
  need(data, 0, 16);
  const variant = data.subarray(4, 6).toString('ascii');
  const tagged = variant === 'Fs' || variant === 'Ff';
  const width = data.readUInt16LE(tagged ? 6 : 4);
  const height = data.readUInt16LE(tagged ? 8 : 6);
  if (variant === 'Ff') {
    dimensions(width, height);
    // Steam 0974C0 only submits [0,960) × [0,544) from this startup member.
    // The Korean member lacks the final three texels of its 2048² backing
    // image. Extract the complete submitted rows without inventing those texels.
    if (memberPath === 'data/_cg/startup_illegal_ha.btx' && width === 2048 && height === 2048 &&
        data[10] === 11 && data[11] === 11 && data.length === width * height * 4) {
      const viewWidth = 960, viewHeight = 544;
      const rgba = Buffer.alloc(viewWidth * viewHeight * 4);
      for (let y = 0; y < viewHeight; y++) {
        const start = 12 + width * y * 4;
        data.copy(rgba, viewWidth * y * 4, start, start + viewWidth * 4);
      }
      return { width:viewWidth, height:viewHeight, rgba, format:'SHTXFf-RGBA-startup-region' };
    }
    if (data.length - 12 !== width * height * 4) throw new Error('SHTXFf payload size does not match declared dimensions');
    return { width, height, rgba: Buffer.from(data.subarray(12)), format: 'SHTXFf-RGBA' };
  }
  if (!tagged && data.readUInt16LE(8) !== 4) throw new Error('Unsupported untagged SHTX layout');
  dimensions(width, height);
  const count = width * height, paletteOffset = tagged ? 12 : 16, colors = tagged ? 256 : 16;
  const pixels = paletteOffset + colors * 4;
  need(data, paletteOffset, colors * 4);
  const palette = data.subarray(paletteOffset, pixels);
  if (tagged && palette.every(x => x === 0)) throw new Error('Blank-palette SHTX variant needs separate format validation');
  need(data, pixels, tagged ? count : Math.ceil(count / 2));
  const rgba = Buffer.alloc(count * 4);
  for (let i = 0; i < count; i++) {
    const index = tagged ? data[pixels + i] : ((data[pixels + Math.floor(i / 2)] >> ((i % 2) * 4)) & 15);
    palette.copy(rgba, i * 4, index * 4, index * 4 + 4);
  }
  return { width, height, rgba, format: tagged ? 'SHTXFs-index8' : 'SHTX-index4' };
}

function rgb565(value: number): number[] {
  const r = (value >> 11) & 31, g = (value >> 5) & 63, b = value & 31;
  return [(r << 3) | (r >> 2), (g << 2) | (g >> 4), (b << 3) | (b >> 2), 255];
}

/** Top mip, 2D DDS BC1/BC3 only. Cubes/volumes/DX10 are intentionally rejected. */
export function decodeDds(data: Buffer): RgbaImage {
  need(data, 0, 128);
  if (data.subarray(0, 4).toString('ascii') !== 'DDS ' || data.readUInt32LE(4) !== 124 || data.readUInt32LE(76) !== 32) throw new Error('Invalid DDS header');
  const height = data.readUInt32LE(12), width = data.readUInt32LE(16), fourcc = data.subarray(84, 88).toString('ascii');
  dimensions(width, height);
  if (data.readUInt32LE(112) !== 0 || data.readUInt32LE(24) > 1) throw new Error('DDS cube/volume not supported');
  if (fourcc !== 'DXT1' && fourcc !== 'DXT5') throw new Error(`Unsupported DDS format: ${fourcc}`);
  const blockSize = fourcc === 'DXT1' ? 8 : 16, bx = Math.ceil(width / 4), by = Math.ceil(height / 4);
  need(data, 128, bx * by * blockSize);
  const rgba = Buffer.alloc(width * height * 4);
  for (let yb = 0; yb < by; yb++) for (let xb = 0; xb < bx; xb++) {
    const start = 128 + (yb * bx + xb) * blockSize, color = start + (fourcc === 'DXT5' ? 8 : 0);
    const a = data.readUInt16LE(color), b = data.readUInt16LE(color + 2), colors = [rgb565(a), rgb565(b)];
    if (a > b || fourcc === 'DXT5') {
      colors.push(colors[0].map((c, i) => i === 3 ? 255 : Math.floor((2 * c + colors[1][i]) / 3)));
      colors.push(colors[0].map((c, i) => i === 3 ? 255 : Math.floor((c + 2 * colors[1][i]) / 3)));
    } else { colors.push(colors[0].map((c, i) => i === 3 ? 255 : Math.floor((c + colors[1][i]) / 2))); colors.push([0, 0, 0, 0]); }
    const bits = data.readUInt32LE(color + 4), alphas = [data[start], data[start + 1]];
    let alphaBits = 0n;
    if (fourcc === 'DXT5') {
      for (let j = 0; j < 6; j++) alphaBits |= BigInt(data[start + 2 + j]) << BigInt(8 * j);
      if (alphas[0] > alphas[1]) for (let j = 1; j <= 6; j++) alphas.push(Math.floor(((7 - j) * alphas[0] + j * alphas[1]) / 7));
      else { for (let j = 1; j <= 4; j++) alphas.push(Math.floor(((5 - j) * alphas[0] + j * alphas[1]) / 5)); alphas.push(0, 255); }
    }
    for (let i = 0; i < 16; i++) {
      const x = xb * 4 + i % 4, y = yb * 4 + Math.floor(i / 4); if (x >= width || y >= height) continue;
      const pixel = colors[(bits >>> (i * 2)) & 3], out = (y * width + x) * 4;
      for (let c = 0; c < 4; c++) rgba[out + c] = pixel[c];
      if (fourcc === 'DXT5') rgba[out + 3] = alphas[Number((alphaBits >> BigInt(i * 3)) & 7n)];
    }
  }
  return { width, height, rgba, format: `DDS-${fourcc}` };
}

function chunk(type: string, data: Buffer): Buffer {
  const result = Buffer.alloc(data.length + 12); result.writeUInt32BE(data.length); result.write(type, 4, 4, 'ascii'); data.copy(result, 8);
  let crc = 0xffffffff;
  for (const byte of result.subarray(4, result.length - 4)) { crc ^= byte; for (let i = 0; i < 8; i++) crc = (crc >>> 1) ^ ((crc & 1) ? 0xedb88320 : 0); }
  result.writeUInt32BE((crc ^ 0xffffffff) >>> 0, result.length - 4); return result;
}

export function encodePng(image: RgbaImage): Buffer {
  const { width, height, rgba } = image; dimensions(width, height);
  if (rgba.length !== width * height * 4) throw new Error('RGBA size mismatch');
  const header = Buffer.alloc(13); header.writeUInt32BE(width); header.writeUInt32BE(height, 4); header[8] = 8; header[9] = 6;
  const rows = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) rgba.copy(rows, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from('89504e470d0a1a0a', 'hex'), chunk('IHDR', header), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}

export function decodeBtxToPng(data: Buffer, memberPath?: string): Buffer { return encodePng(decodeBtx(data, memberPath)); }
