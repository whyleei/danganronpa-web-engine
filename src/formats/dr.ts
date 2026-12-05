const MAX_BYTES = 128 * 1024 * 1024;

function hasMagic(data: Uint8Array, magic: number): boolean {
  return data.length >= 4 && new DataView(data.buffer, data.byteOffset, 4).getUint32(0, true) === magic;
}

/** Remove at most four GX3/DR compression layers, with explicit expansion bounds. */
export function unwrapDr(data: Uint8Array, maxBytes = MAX_BYTES): Uint8Array {
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1 || maxBytes > MAX_BYTES) throw new Error('Invalid texture expansion limit');
  for (let depth = 0; ; depth++) {
    if (hasMagic(data, 0x00335847)) data = data.subarray(4);
    if (!hasMagic(data, 0xa755aafc)) return data;
    if (depth === 4) throw new Error('Too many texture compression layers');
    if (data.length < 12) throw new Error('Truncated texture data');
    const header = new DataView(data.buffer, data.byteOffset, data.byteLength);
    const expected = header.getUint32(4, true), end = header.getUint32(8, true);
    if (expected > maxBytes || end < 12 || end > data.length) throw new Error('Invalid DR compression size');
    const out = new Uint8Array(expected);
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
        room(n); out.set(data.subarray(p, p + n), q); p += n; q += n;
      }
    }
    if (q !== expected) throw new Error('DR output size mismatch');
    data = out;
  }
}
