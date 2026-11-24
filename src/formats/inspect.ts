import { extname } from 'node:path';
import { parseUtf } from '../assets/utf.ts';
import { decodeBtx, unwrapTexture } from './btx.ts';
import { decodeLin } from './lin.ts';

const need = (b: Buffer, offset: number, count: number) => {
  if (offset < 0 || count < 0 || !Number.isSafeInteger(offset + count) || offset + count > b.length) throw new Error('Truncated format structure');
};
const ascii = (b: Buffer, p: number, n: number) => b.subarray(p, p + n).toString('ascii').replace(/\0.*$/s, '');
const summary = (v: any): any => Buffer.isBuffer(v) ? { bytes: v.length, magic: v.subarray(0, 8).toString('hex') } : typeof v === 'bigint' ? v.toString() : v;

export function readPak(data: Buffer): { index: number; offset: number; size: number; data: Buffer }[] {
  data = unwrapTexture(data);
  need(data, 0, 4);
  const count = data.readUInt32LE(0);
  if (count < 1 || count > 65536) throw new Error('Unsupported PAK count');
  need(data, 4, count * 4);
  const offsets = Array.from({ length: count }, (_, i) => data.readUInt32LE(4 + i * 4));
  if (offsets[0] < 4 + count * 4) throw new Error('PAK content overlaps offset table');
  offsets.push(data.length);
  return offsets.slice(0, -1).map((offset, index) => {
    const size = offsets[index + 1] - offset;
    if (size < 0) throw new Error('Unordered PAK offsets');
    need(data, offset, size);
    return { index, offset, size, data: data.subarray(offset, offset + size) };
  });
}

/** Follow explicitly selected nested PAK indices; never guess that a child is a PAK. */
export function readPakPath(data: Buffer, indices: number[]): Buffer {
  if (!Array.isArray(indices) || indices.length > 8) throw new Error('Nested PAK depth exceeds eight');
  for (const index of indices) {
    if (!Number.isSafeInteger(index) || index < 0) throw new Error('Invalid PAK child index');
    const children = readPak(data);
    if (index >= children.length) throw new Error('PAK child index out of bounds');
    data = children[index].data;
  }
  return data;
}

export function inspectLin(data: Buffer): any {
  const file = decodeLin(data);
  const text = file.parts === 2 ? { count: file.texts.length, encoding: 'UTF-16LE (control markers preserved)', strings: file.texts } : null;
  return { format: 'LIN', parts: file.parts, bytecodeOffset: file.bytecodeOffset, bytecodeBytes: file.bytecode.length, textOffset: file.textOffset, text, opcodeSemantics: 'partial native-backed core; host effects unresolved' };
}

export function readAwb(data: Buffer): any {
  need(data, 0, 16);
  if (ascii(data, 0, 4) !== 'AFS2') throw new Error('Expected AFS2 AWB');
  const version = data[4], offsetBytes = data[5], idBytes = data.readUInt16LE(6), count = data.readUInt32LE(8), alignment = data.readUInt16LE(12), subkey = data.readUInt16LE(14);
  if (![2, 4].includes(offsetBytes) || ![2, 4].includes(idBytes) || !alignment || count > 1000000) throw new Error('Unsupported AWB layout');
  need(data, 16, count * idBytes + (count + 1) * offsetBytes);
  const offsetsAt = 16 + count * idBytes;
  const end = data.readUIntLE(offsetsAt + count * offsetBytes, offsetBytes);
  const waves = Array.from({ length: count }, (_, i) => {
    const id = data.readUIntLE(16 + i * idBytes, idBytes);
    const raw = data.readUIntLE(offsetsAt + i * offsetBytes, offsetBytes), next = data.readUIntLE(offsetsAt + (i + 1) * offsetBytes, offsetBytes);
    const offset = Math.ceil(raw / alignment) * alignment;
    const until = next < end ? Math.ceil(next / alignment) * alignment : next;
    if (raw < offsetsAt + (count + 1) * offsetBytes || until < offset || until > end) throw new Error('Invalid AWB wave range');
    const magic = offset + 4 <= data.length ? data.subarray(offset, offset + 4) : Buffer.alloc(0);
    const codec = magic.equals(Buffer.from('HCA\0')) ? 'HCA' : magic.length && magic[0] === 0x80 ? 'ADX-candidate' : 'unresolved';
    const wave: any = { id, offset, size: until - offset, rawOffset: raw, rawNextOffset: next, codec };
    if (codec === 'HCA' && offset + 16 <= data.length && ascii(data, offset + 8, 4) === 'fmt') {
      wave.channels = data[offset + 12]; wave.sampleRate = data.readUIntBE(offset + 13, 3);
    }
    return wave;
  });
  return { format: 'AFS2', version, offsetBytes, idBytes, alignment, subkey, count, declaredBytes: end, prefixOnly: end > data.length, waves };
}

export function inspectAcb(data: Buffer): any {
  const outer = parseUtf(data), row = outer.rows[0];
  if (!row) throw new Error('Empty ACB table');
  const tables: Record<string, any> = {};
  for (const [key, value] of Object.entries(row)) {
    if (!Buffer.isBuffer(value) || value.subarray(0, 4).toString('ascii') !== '@UTF') continue;
    const table = parseUtf(value);
    tables[key] = { name: table.name, rows: table.rows.length, columns: table.rows[0] ? Object.keys(table.rows[0]) : [] };
    // Cue and waveform link information is small enough to retain; other binary data stays summarized.
    if (['CueTable', 'CueNameTable', 'WaveformTable', 'SynthTable'].includes(key)) tables[key].sampleRows = table.rows.slice(0, 8).map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, summary(v)])));
  }
  return { format: 'ACB', table: outer.name, fields: Object.keys(row), tables, cueResolution: 'table references exposed; scheduling/loop semantics unresolved' };
}

export function inspectUsm(data: Buffer): any {
  need(data, 0, 32);
  if (ascii(data, 0, 4) !== 'CRID') throw new Error('Expected CRID USM');
  const packets: any[] = [];
  let p = 0;
  while (p + 32 <= data.length && packets.length < 256) {
    const type = ascii(data, p, 4), packetBytes = data.readUInt32BE(p + 4) + 8;
    if (packetBytes < 32) throw new Error('Invalid USM packet size');
    const payloadOffset = p + 8 + data[p + 9];
    if (payloadOffset > p + packetBytes) throw new Error('Invalid USM payload offset');
    const complete = p + packetBytes <= data.length;
    const packet: any = { type, offset: p, packetBytes, channel: data[p + 12], complete };
    if (payloadOffset + 8 <= data.length && ascii(data, payloadOffset, 4) === '@UTF') {
      const size = data.readUInt32BE(payloadOffset + 4) + 8;
      if (payloadOffset + size <= data.length) {
        const table = parseUtf(data, payloadOffset);
        packet.table = { name: table.name, rows: table.rows.map(r => Object.fromEntries(Object.entries(r).map(([k, v]) => [k, summary(v)]))) };
      }
    }
    packets.push(packet); if (!complete) break; p += packetBytes;
  }
  return { format: 'USM', packets, inspectedBytes: data.length, codecInference: 'Use ffprobe on bounded prefix or stream; container tag alone does not identify codecs' };
}

/** Format identification plus validated structures. Unsupported fields remain explicit. */
export function inspectAsset(input: Buffer, assetPath: string): any {
  const extension = extname(assetPath).toLowerCase(), magic = ascii(input, 0, 4);
  let result: any;
  if (extension === '.btx' || magic === 'SHTX' || magic === 'DDS ') {
    const image = decodeBtx(input, assetPath); result = { format: image.format, width: image.width, height: image.height, rgbaBytes: image.rgba.length, pngSupported: true };
  } else if (extension === '.lin') result = inspectLin(input);
  else if (magic === '@UTF') result = inspectAcb(input);
  else if (magic === 'AFS2') result = readAwb(input);
  else if (magic === 'CRID') result = inspectUsm(input);
  else if (extension === '.pak') {
    result = { format: 'PAK-offset-table', members: readPak(input).map(({ index, offset, size, data }) => ({ index, offset, size, headHex: data.subarray(0, 16).toString('hex') })) };
  } else if (extension === '.ev8') {
    if (ascii(input, 0, 15) !== 'EvtMake ver 0.1') throw new Error('Unsupported EV8 signature');
    result = { format: 'EV8', signature: 'EvtMake ver 0.1', semantics: 'unresolved' };
  } else if (extension === '.bnc') result = { format: 'BNC', headHex: input.subarray(0, 32).toString('hex'), semantics: 'geometry/skeleton/animation unresolved' };
  else throw new Error(`Unsupported asset format: ${assetPath}`);
  return { bytes: input.length, ...result };
}
