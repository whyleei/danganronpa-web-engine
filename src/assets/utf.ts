import { AssetFormatError, requireRange } from './errors.ts';

// Independently implemented from observed UTF tables; field layout cross-check:
// https://github.com/the4chancup/pes-file-tools/blob/master/lib/pes_file_tools/cpk.py
export type UtfValue = number | bigint | string | Buffer | null;
export type UtfRow = Record<string, UtfValue>;
export interface UtfTable { name: string; rows: UtfRow[]; columns: string[]; byteLength: number; version: number }
const sizes = [1, 1, 2, 2, 4, 4, 8, 8, 4, 8, 4, 8];

export function decodeUtfPacket(content: Buffer): Buffer {
  if (content.subarray(0, 4).toString('ascii') === '@UTF') return content;
  // CRI's table obfuscation, not member-content encryption.
  const decoded = Buffer.allocUnsafe(content.length);
  let key = 0x5f;
  for (let i = 0; i < content.length; i++) { decoded[i] = content[i] ^ key; key = (key * 0x15) & 255; }
  if (decoded.subarray(0, 4).toString('ascii') !== '@UTF') throw new AssetFormatError('UTF magic missing after table decoding');
  return decoded;
}

export function parseUtf(buffer: Buffer, offset = 0, options: { stringEncoding?: string } = {}): UtfTable {
  requireRange(offset, 32, buffer.length, 'UTF header');
  const b = buffer.subarray(offset);
  if (b.subarray(0, 4).toString('ascii') !== '@UTF') throw new AssetFormatError('Expected @UTF magic');
  const end = b.readUInt32BE(4) + 8;
  requireRange(0, end, b.length, 'UTF declared length');
  // v0/v1 share the u16 rows offset; high 16 bits are the format version.
  // Cross-check: https://github.com/vgmstream/vgmstream/blob/master/src/util/cri_utf.c
  const version = b.readUInt16BE(8);
  if (version !== 0 && version !== 1) throw new AssetFormatError(`Unsupported UTF version ${version}`, 'UNSUPPORTED_FORMAT');
  const rowsAt = b.readUInt16BE(10) + 8, stringsAt = b.readUInt32BE(12) + 8, dataAt = b.readUInt32BE(16) + 8;
  const encoding = options.stringEncoding ?? 'utf-8';
  const decoder = new TextDecoder(encoding, { fatal: true });
  const tableNameAt = b.readUInt32BE(20), columnCount = b.readUInt16BE(24), stride = b.readUInt16BE(26), rowCount = b.readUInt32BE(28);
  if (!(32 <= rowsAt && rowsAt <= stringsAt && stringsAt <= dataAt && dataAt <= end)) throw new AssetFormatError('UTF sections are not ordered');
  if (rowCount > 1_000_000 || columnCount > 4096 || rowCount * Math.max(columnCount, 1) > 8_000_000) throw new AssetFormatError('UTF row/column limit exceeded', 'LIMIT_EXCEEDED');
  requireRange(rowsAt, stride * rowCount, stringsAt, 'UTF row section');

  function readString(relative: number): string {
    const start = stringsAt + relative;
    requireRange(start, 1, dataAt, 'UTF string');
    if (start < stringsAt) throw new AssetFormatError('UTF string points before string section');
    const nul = b.indexOf(0, start);
    if (nul < 0 || nul >= dataAt) throw new AssetFormatError('Unterminated UTF string');
    try { return decoder.decode(b.subarray(start, nul)); }
    catch { throw new AssetFormatError(`UTF string at ${start} cannot be decoded as ${encoding}; select the dataset's explicit stringEncoding`, 'INVALID_ENCODING'); }
  }
  function readValue(kind: number, at: number, limit: number): [UtfValue, number] {
    const size = sizes[kind];
    if (size === undefined) throw new AssetFormatError(`Unsupported UTF type ${kind}`, 'UNSUPPORTED_FORMAT');
    requireRange(at, size, limit, 'UTF value');
    let value: UtfValue;
    switch (kind) {
      case 0: value = b.readUInt8(at); break;
      case 1: value = b.readInt8(at); break;
      case 2: value = b.readUInt16BE(at); break;
      case 3: value = b.readInt16BE(at); break;
      case 4: value = b.readUInt32BE(at); break;
      case 5: value = b.readInt32BE(at); break;
      case 6: case 7: {
        const n = kind === 6 ? b.readBigUInt64BE(at) : b.readBigInt64BE(at);
        value = n >= BigInt(Number.MIN_SAFE_INTEGER) && n <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(n) : n;
        break;
      }
      case 8: value = b.readFloatBE(at); break;
      case 9: value = b.readDoubleBE(at); break;
      case 10: value = readString(b.readUInt32BE(at)); break;
      case 11: {
        const start = dataAt + b.readUInt32BE(at), len = b.readUInt32BE(at + 4);
        requireRange(start, len, end, 'UTF binary');
        value = b.subarray(start, start + len); break;
      }
      default: throw new AssetFormatError('Unreachable UTF type');
    }
    return [value, at + size];
  }
  const schema: { name: string; storage: number; kind: number; constant: UtfValue }[] = [];
  const names = new Set<string>();
  let cursor = 32, rowBytes = 0;
  for (let i = 0; i < columnCount; i++) {
    requireRange(cursor, 5, rowsAt, 'UTF column');
    const flags = b[cursor], name = readString(b.readUInt32BE(cursor + 1));
    cursor += 5;
    const storage = flags >> 4, kind = flags & 15;
    if (sizes[kind] === undefined || ![1, 3, 5].includes(storage)) throw new AssetFormatError(`Unsupported UTF column flags 0x${flags.toString(16)}`, 'UNSUPPORTED_FORMAT');
    if (names.has(name)) throw new AssetFormatError(`Duplicate UTF column ${name}`);
    names.add(name);
    let constant: UtfValue = null;
    if (storage === 3) [constant, cursor] = readValue(kind, cursor, rowsAt);
    if (storage === 5) rowBytes += sizes[kind];
    schema.push({ name, storage, kind, constant });
  }
  if (rowBytes !== stride) throw new AssetFormatError(`UTF row stride mismatch: ${rowBytes} != ${stride}`);
  const rows: UtfRow[] = [];
  for (let i = 0; i < rowCount; i++) {
    const row: UtfRow = Object.create(null);
    let pos = rowsAt + i * stride;
    for (const column of schema) {
      if (column.storage === 5) [row[column.name], pos] = readValue(column.kind, pos, rowsAt + (i + 1) * stride);
      else row[column.name] = column.constant;
    }
    rows.push(row);
  }
  return { name: readString(tableNameAt), rows, columns: [...names], byteLength: end, version };
}
