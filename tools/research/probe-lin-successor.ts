/** Offline structural check for the native boot-script successor candidate. */
import path from 'node:path';
import { loadConfig, loadIndex, selectAsset, withAsset, atomicJson, sha256 } from '../../src/dataset.ts';
import { decodeLin, decodeLinInstructionAt, type LinInstruction } from '../../src/formats/lin.ts';

const config = await loadConfig(path.resolve('dataset.local.json'));
const member = 'data/_scr/ha/e40_000_000.lin';
const records = [];
for (const datasetId of ['udg-steam-ko', 'udg-vita-ko']) {
  const index = await loadIndex(config, datasetId), asset = selectAsset(index, member);
  const data = await withAsset(config, index, asset, (archive, entry) => archive.readMember(entry, { maxBytes: 8 * 1024 * 1024 }));
  const file = decodeLin(data), commands: LinInstruction[] = [];
  let pc = file.bytecodeOffset, error: string | null = null;
  for (let i = 0; i < 4096 && pc < file.bytecodeEnd; i++) {
    try { const instruction = decodeLinInstructionAt(file, pc); commands.push(instruction); pc = instruction.nextOffset; }
    catch (e) { error = (e as Error).message; break; }
  }
  const lastBoundary = commands.filter(command => command.opcode === 0x7025).at(-1);
  records.push({ datasetId, member, assetId: asset.assetId, bytes: data.length, sha256: sha256(data), bytecodeBytes: file.bytecode.length, bytecodeSha256: sha256(Buffer.from(file.bytecode)), textCount: file.texts.length, first16StrictCommands: commands.slice(0, 16).map(c => ({ offset: c.offset, opcode: c.opcode, operandsHex: Buffer.from(c.operands).toString('hex'), nextOffset: c.nextOffset })), strictPrefixInstructions: commands.length, stoppedAt: pc, error, next16BytesHex: Buffer.from(file.data.subarray(pc, Math.min(file.bytecodeEnd, pc + 16))).toString('hex'), lastStrictBoundary: lastBoundary ? { offset: lastBoundary.offset, nextOffset: lastBoundary.nextOffset, bytesRemaining: file.bytecodeEnd - lastBoundary.nextOffset, remainderAllZero: file.data.subarray(lastBoundary.nextOffset, file.bytecodeEnd).every(byte => byte === 0) } : null });
}
const output = path.resolve('docs/evidence/p3-boot-successor.json');
await atomicJson(output, { generatedAt: new Date().toISOString(), basis: 'Parent native evidence: 700E invokes script loader with BE16 fields; boot fields decimal40,0,0 select e40_000_000.lin. This probe checks that member only and makes no resource-effect claims.', decodedFileEqual: new Set(records.map(r => r.sha256)).size === 1, records });
console.log(JSON.stringify({ output, records }, null, 2));
