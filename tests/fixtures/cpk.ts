/** Minimal declarative test-only writer; contains no installed game data. */
export function syntheticCpk(members: { path: string; bytes: Buffer }[]): Buffer {
  type Column = { name: string; kind: 'u32' | 'u64' | 'text' };
  function table(columns: Column[], rows: Record<string, number | string>[]): Buffer {
    const strings: Buffer[] = []; const offsets = new Map<string, number>(); let stringSize = 0;
    const intern = (value: string) => {
      if (!offsets.has(value)) { offsets.set(value, stringSize); const b = Buffer.from(value + '\0'); strings.push(b); stringSize += b.length; }
      return offsets.get(value)!;
    };
    intern('Synthetic delivery fixture');
    for (const column of columns) intern(column.name);
    for (const row of rows) for (const column of columns) if (column.kind === 'text') intern(String(row[column.name]));
    const stride = columns.reduce((n, c) => n + (c.kind === 'u64' ? 8 : 4), 0);
    const rowsAt = 32 + columns.length * 5, stringsAt = rowsAt + stride * rows.length;
    const result = Buffer.alloc(stringsAt + stringSize);
    result.write('@UTF'); result.writeUInt32BE(result.length - 8, 4);
    result.writeUInt16BE(0, 8); result.writeUInt16BE(rowsAt - 8, 10);
    result.writeUInt32BE(stringsAt - 8, 12); result.writeUInt32BE(result.length - 8, 16);
    result.writeUInt32BE(0, 20); result.writeUInt16BE(columns.length, 24);
    result.writeUInt16BE(stride, 26); result.writeUInt32BE(rows.length, 28);
    for (const [i, column] of columns.entries()) {
      result[32 + i * 5] = column.kind === 'u32' ? 0x54 : column.kind === 'u64' ? 0x56 : 0x5a;
      result.writeUInt32BE(intern(column.name), 33 + i * 5);
    }
    let at = rowsAt;
    for (const row of rows) for (const column of columns) {
      if (column.kind === 'u64') { result.writeBigUInt64BE(BigInt(row[column.name]), at); at += 8; }
      else { result.writeUInt32BE(column.kind === 'text' ? intern(String(row[column.name])) : Number(row[column.name]), at); at += 4; }
    }
    Buffer.concat(strings).copy(result, stringsAt); return result;
  }
  function packet(magic: string, payload: Buffer) {
    const header = Buffer.alloc(16); header.write(magic); header.writeBigUInt64LE(BigInt(payload.length), 8);
    return Buffer.concat([header, payload]);
  }
  const head = packet('CPK ', table([{ name: 'TocOffset', kind: 'u64' }, { name: 'ContentOffset', kind: 'u64' }, { name: 'Files', kind: 'u32' }], [{ TocOffset: 512, ContentOffset: 4096, Files: members.length }]));
  let memberOffset = 4096;
  const rows = members.map((member, id) => {
    const row = { DirName: '', FileName: member.path, FileSize: member.bytes.length, ExtractSize: member.bytes.length, FileOffset: memberOffset - 512, ID: id };
    memberOffset += member.bytes.length; return row;
  });
  const toc = packet('TOC ', table([{ name: 'DirName', kind: 'text' }, { name: 'FileName', kind: 'text' }, { name: 'FileSize', kind: 'u32' }, { name: 'ExtractSize', kind: 'u32' }, { name: 'FileOffset', kind: 'u64' }, { name: 'ID', kind: 'u32' }], rows));
  if (head.length > 512 || toc.length > 3584) throw new Error('Synthetic fixture metadata too large');
  const result = Buffer.alloc(memberOffset); head.copy(result); toc.copy(result, 512); memberOffset = 4096;
  for (const member of members) { member.bytes.copy(result, memberOffset); memberOffset += member.bytes.length; }
  return result;
}

export function syntheticBtx(): Buffer {
  const result = Buffer.alloc(81); result.write('SHTX'); result.writeUInt16LE(2, 4); result.writeUInt16LE(1, 6); result.writeUInt16LE(4, 8);
  result.set([255, 0, 0, 255], 20); result.set([0, 255, 0, 128], 24); result[80] = 0x21; return result;
}
