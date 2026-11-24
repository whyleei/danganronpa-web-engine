/** Declarative byte fixtures, no installed game content. */
export function syntheticLin(code: number[], texts?: (string | null)[]): Buffer {
  const header = Buffer.alloc(texts ? 16 : 12), bytes = Buffer.from(code);
  header.writeUInt32LE(texts ? 2 : 1); header.writeUInt32LE(header.length, 4); header.writeUInt32LE(header.length + bytes.length, 8);
  if (!texts) return Buffer.concat([header, bytes]);
  const table = Buffer.alloc(4 + texts.length * 4), strings: Buffer[] = [];
  table.writeUInt32LE(texts.length); let cursor = table.length;
  for (const [i, text] of texts.entries()) if (text !== null) {
    const string = Buffer.from(text + '\0', 'utf16le'); table.writeUInt32LE(cursor, 4 + i * 4); strings.push(string); cursor += string.length;
  }
  header.writeUInt32LE(header.length + bytes.length + cursor, 12);
  return Buffer.concat([header, bytes, table, ...strings]);
}
export const command = (opcode: number, ...payload: number[]) => [opcode >>> 8, opcode & 255, ...payload];
