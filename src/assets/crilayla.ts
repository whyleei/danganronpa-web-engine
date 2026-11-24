import { AssetFormatError, requireRange, safeInteger } from './errors.ts';

// Format field/bit layout cross-check (independent implementation):
// https://github.com/the4chancup/pes-file-tools/blob/master/lib/pes_file_tools/crilayla.py
export function decompressCrilayla(input: Buffer, options: { maxBytes?: number; expectedSize?: number } = {}): Buffer {
  requireRange(0, 16, input.length, 'CRILAYLA header');
  if (input.subarray(0, 8).toString('ascii') !== 'CRILAYLA') throw new AssetFormatError('Expected CRILAYLA magic');
  const bodySize = input.readUInt32LE(8), streamSize = input.readUInt32LE(12), totalSize = bodySize + 256;
  const maxBytes = safeInteger(options.maxBytes ?? 256 * 1024 * 1024, 'CRILAYLA maxBytes');
  if (totalSize > maxBytes) throw new AssetFormatError(`CRILAYLA output ${totalSize} exceeds limit ${maxBytes}`, 'LIMIT_EXCEEDED');
  if (options.expectedSize !== undefined && options.expectedSize !== totalSize) throw new AssetFormatError('CRILAYLA output size disagrees with CPK metadata');
  requireRange(16, streamSize + 256, input.length, 'CRILAYLA stream and prefix');
  const out = Buffer.allocUnsafe(totalSize);
  input.copy(out, 0, 16 + streamSize, 16 + streamSize + 256);
  let nextByte = 15 + streamSize, byte = 0, remaining = 0;
  function bits(count: number): number {
    let value = 0;
    for (let i = 0; i < count; i++) {
      if (remaining === 0) {
        if (nextByte < 16) throw new AssetFormatError('Truncated CRILAYLA bitstream');
        byte = input[nextByte--]; remaining = 8;
      }
      value = value * 2 + ((byte >> --remaining) & 1);
    }
    return value;
  }
  let cursor = totalSize - 1;
  while (cursor >= 256) {
    if (bits(1) === 0) { out[cursor--] = bits(8); continue; }
    const distance = bits(13) + 3;
    if (distance > totalSize - 1 - cursor) throw new AssetFormatError('CRILAYLA backreference points outside decoded output');
    let length = 3;
    const chunks = [2, 3, 5, 8];
    for (let chunk = 0; ; chunk++) {
      const width = chunks[Math.min(chunk, 3)], n = bits(width);
      length += n;
      if (length > cursor - 255) throw new AssetFormatError('CRILAYLA backreference overruns output');
      if (n !== 2 ** width - 1) break;
    }
    for (let i = 0; i < length; i++, cursor--) out[cursor] = out[cursor + distance];
  }
  return out;
}
