/** Static source/table identity check. No execution and no IDA replacement. */
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { atomicJson, sha256 } from '../../src/dataset.ts';
import { UDG_FIXED_OPERAND_BYTES } from '../../src/formats/lin.ts';
import {LIN_OPCODE_COVERAGE} from '../../src/runtime/lin-opcodes.ts';

const filename = path.resolve('game.exe');
assert.ok((await stat(filename)).size <= 64 * 1024 * 1024);
const bytes = await readFile(filename), digest = sha256(bytes);
assert.equal(digest, 'e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009', 'Previously analysed Steam input required');
const pe = bytes.readUInt32LE(0x3c); assert.equal(bytes.subarray(pe, pe + 4).toString('hex'), '50450000');
const count = bytes.readUInt16LE(pe + 6), optionalSize = bytes.readUInt16LE(pe + 20), optional = pe + 24;
assert.equal(bytes.readUInt16LE(optional), 0x20b); assert.ok(count > 0 && count <= 96);
const base = Number(bytes.readBigUInt64LE(optional + 24)), sections = Array.from({ length: count }, (_, i) => {
  const p = optional + optionalSize + i * 40;
  return { rva: bytes.readUInt32LE(p + 12), size: bytes.readUInt32LE(p + 16), offset: bytes.readUInt32LE(p + 20) };
});
function at(va: number, size: number) {
  const rva = va - base, section = sections.find(s => rva >= s.rva && rva + size <= s.rva + s.size); assert.ok(section);
  const p = section.offset + rva - section.rva; assert.ok(p + size <= bytes.length); return bytes.subarray(p, p + size);
}
const raw = at(0x140216600, 320), lengths = Array.from({ length: 80 }, (_, i) => raw.readUInt32LE(i * 4));
for (const [opcode, length] of UDG_FIXED_OPERAND_BYTES) assert.equal(length, lengths[opcode - 0x7000]);
const table = at(0x1402fe4d0, 640), handlers = Array.from({ length: 80 }, (_, i) => `0x${table.readBigUInt64LE(i * 8).toString(16)}`);
for(const [i,row] of LIN_OPCODE_COVERAGE.entries())assert.equal(row.handlerRva,handlers[i]==='0x0'?null:Number(BigInt(handlers[i])-BigInt(base)),'Coverage manifest must match original dispatcher entry'+i);
const vita=JSON.parse(await readFile('docs/evidence/lin-audit-20261116/vita-dispatch-tables.json','utf8'));assert.equal(vita.sha256,'cacabb7a5a8a83cc24d2425a73fc1536488ab7123fe28e1d7f9e4985a315a0cb');assert.deepEqual(vita.lengths,lengths,'Steam/Vita native framing lengths');
assert.equal(handlers[0x18], '0x14009da60');
const nullHandlers = handlers.flatMap((p, i) => p === '0x0' ? [0x7000 + i] : []);
assert.deepEqual(nullHandlers, [0x7024, 0x7038, 0x7039, 0x704f]);
// Human-decoded x64 tail: read length[opcode-7000], add to context PC, return0.
assert.equal(at(0x14009da60 + 25, 23).toString('hex'), '4863c1488d0d7d8b17008b84810040feff01421032c0c3');
const output = path.resolve('docs/evidence/p3-steam-pe-tables.json');
await atomicJson(output, { date: '2026-11-13', sha256: digest, lengthTable: '0x140216600', handlerTable: '0x1402FE4D0', lengths, handlers, nullHandlers, labelHandler: '0x14009DA60', semanticEvidence: 'Earlier IDA observations plus read-only PE addressing check; no runtime execution' });
console.log(JSON.stringify({ output, sha256: digest, fixedLayoutsChecked: UDG_FIXED_OPERAND_BYTES.size, nullHandlers: nullHandlers.map(n => n.toString(16)) }));
