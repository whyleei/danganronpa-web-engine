export function syntheticBnc(): Buffer {
  const psca = Buffer.alloc(0x240), descriptor = 0x100, geometry = 0x180;
  const ptr = (offset: number, value: number) => psca.writeBigUInt64LE(BigInt(value), offset);
  psca.write('PSCa'); psca.set([3, 1, 1, 0], 4); psca.writeUInt32LE(2, 0x10);
  ptr(0x70, geometry); ptr(0x78, 0xf0); ptr(0x80, descriptor); psca.write('triangle\0', 0xf0);
  psca.writeUInt16LE(3, descriptor); psca.writeUInt16LE(1, descriptor + 2); psca.writeUInt32LE(0xffffff00, descriptor + 4);
  ptr(descriptor + 0x18, 0x70); ptr(descriptor + 0x20, 16); ptr(descriptor + 0x30, 64); ptr(descriptor + 0x38, 112); ptr(descriptor + 0x40, 128); ptr(descriptor + 0x48, 168);
  for (const [i, position] of [[0, [0, 0, 0]], [1, [2, 0, 0]], [2, [0, 3, -1]]] as const) {
    const start = geometry + 16 + i * 16; psca.writeUInt32LE(0x100, start);
    position.forEach((v, k) => psca.writeFloatLE(v, start + 4 + k * 4));
  }
  const face = geometry + 64;
  [0, 1, 2, 2, 9].forEach((v, k) => psca.writeUInt32LE(v, face + k * 4));
  [0, 0, 1, 2, 65535, 0, 1, 2, 2].forEach((v, k) => psca.writeUInt16LE(v, face + 20 + k * 2));
  [0, 0, 1, 0, 0, 1].forEach((v, k) => psca.writeFloatLE(v, geometry + 128 + k * 4));
  const wrapper = Buffer.alloc(16); wrapper.writeUInt32LE(0xfe1265ac); wrapper.writeUInt32LE(psca.length, 4); wrapper.writeUInt32LE(4, 8);
  return Buffer.concat([wrapper, psca, Buffer.alloc(4, 0xab)]);
}
