/** Native-backed framing priorities, not a game-state or execution oracle. */
import path from 'node:path';
import { loadConfig, loadIndex, selectAsset, withAsset, atomicJson, sha256 } from '../../src/dataset.ts';
import { decodeLin, decodeLinInstructionAt, type LinInstruction } from '../../src/formats/lin.ts';

const config = await loadConfig(path.resolve('dataset.local.json'));
const records = [];
const be16 = (p: Uint8Array, at = 0) => p[at] * 256 + p[at + 1];
const hex = (p: Uint8Array) => Buffer.from(p).toString('hex');
for (const datasetId of ['udg-steam-ko', 'udg-vita-ko']) {
  const index = await loadIndex(config, datasetId);
  for (const path of ['data/_scr/ha/e00_000_000.lin', 'data/_scr/ha/e00_000_100.lin', 'data/_scr/ha/e00_000_105.lin']) {
    const asset = selectAsset(index, path);
    const bytes = await withAsset(config, index, asset, (archive, entry) => archive.readMember(entry, { maxBytes: 8 * 1024 * 1024 }));
    const file = decodeLin(bytes), commands: LinInstruction[] = [];
    let pc = file.bytecodeOffset, error: string | null = null;
    for (let n = 0; pc < file.bytecodeEnd && n < 100000; n++) {
      try { const instruction = decodeLinInstructionAt(file, pc); commands.push(instruction); pc = instruction.nextOffset; }
      catch (e) { error = (e as Error).message; break; }
    }
    const frequency: Record<string, number> = {};
    for (const command of commands) frequency[command.opcode.toString(16)] = (frequency[command.opcode.toString(16)] ?? 0) + 1;
    const flags = commands.filter(c => c.opcode === 0x7017).map(c => ({ offset: c.offset, id: be16(c.operands), value: c.operands[2] }));
    const work = commands.filter(c => c.opcode === 0x701a).map(c => ({ offset: c.offset, slot: c.operands[0], operation: c.operands[1], operand: be16(c.operands, 2) }));
    const extensions = commands.filter(c => c.opcode === 0x7030).map(c => ({ offset: c.offset, selector: be16(c.operands), baseWords: Array.from({ length: 4 }, (_, i) => be16(c.operands, i * 2)) }));
    const boundary = commands.find(c => c.opcode === 0x7025);
    const tail = file.data.subarray(boundary?.nextOffset ?? file.bytecodeEnd, file.bytecodeEnd);
    records.push({ datasetId, path, assetId: asset.assetId, sourceSha256: sha256(bytes), codeBytes: file.bytecode.length, decodedPrefixInstructions: commands.length, opcodeFrequency: frequency, prefixLast32: commands.slice(-32).map(c => ({ offset: c.offset, opcode: c.opcode, operandsHex: hex(c.operands) })), extensions, flags: { total: flags.length, minId: flags.length ? Math.min(...flags.map(f => f.id)) : null, maxId: flags.length ? Math.max(...flags.map(f => f.id)) : null, nonzero: flags.filter(f => f.value), special: flags.filter(f => [0x7ef, 0x7f5, 0x518].includes(f.id)), last16: flags.slice(-16) }, work, stop: { offset: pc, error, opcode: pc + 1 < file.bytecodeEnd ? be16(file.data, pc) : null, next16BytesHex: hex(file.data.subarray(pc, Math.min(pc + 16, file.bytecodeEnd))), selectorCandidate: file.data[pc] === 0x70 && file.data[pc + 1] === 0x30 ? be16(file.data, pc + 2) : null }, firstDecodedBoundary: boundary ? { offset: boundary.offset, nextOffset: boundary.nextOffset, remainingBytes: tail.length, remainingAllZero: tail.every(byte => byte === 0) } : null, rawLast96CodeBytesHex: hex(file.bytecode.subarray(-96)), scope: 'Only commands before the first structurally unsupported instruction are framed; tail windows are raw data. No code is executed and no initial persistent state is assumed.' });
  }
}
const output = path.resolve('docs/evidence/p3-boot-priorities.json');
await atomicJson(output, { generatedAt: new Date().toISOString(), records });
console.log(JSON.stringify({ output, summaries: records.map(r => ({ datasetId: r.datasetId, path: r.path, decodedPrefixInstructions: r.decodedPrefixInstructions, stop: r.stop, flags: r.flags, work: r.work, firstDecodedBoundary: r.firstDecodedBoundary })) }, null, 2));
