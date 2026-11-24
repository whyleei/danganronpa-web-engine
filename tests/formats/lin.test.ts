import test from 'node:test';
import assert from 'node:assert/strict';
import { createPreparedLinLoader, decodeLin, decodeLinInstructions, decodeLinInstructionAt, prepareLinArtifact, readPreparedLin } from '../../src/formats/lin.ts';
import { syntheticLin, command as op } from '../fixtures/lin.ts';

test('LIN preserves nullable text, Korean, control markers and raw surrogate code units', () => {
  const file = decodeLin(syntheticLin([...op(0x7000, 3, 0), ...op(0x7025)], ['한글<CLT 3>', null, '\ud800']));
  assert.deepEqual(file.texts, ['한글<CLT 3>', null, '\ud800']);
  assert.equal(file.textRanges[1], null); assert.equal(file.bytecode.length, 6);
  const commands = decodeLinInstructions(file);
  assert.deepEqual(commands.map(c => c.opcode), [0x7000, 0x7025]);
});
test('LIN validates declared size, text tables, termination and command boundaries', () => {
  const bytes = syntheticLin([...op(0x7000, 1, 0)], ['text']);
  const badSize = Buffer.from(bytes); badSize.writeUInt32LE(bytes.length + 1, 12); assert.throws(() => decodeLin(badSize), /boundaries/);
  const badOffset = Buffer.from(bytes); badOffset.writeUInt32LE(2, bytes.readUInt32LE(8) + 4); assert.throws(() => decodeLin(badOffset), /text offset/);
  const noTerminator = Buffer.from(bytes); noTerminator.writeUInt16LE(65, bytes.length - 2); assert.throws(() => decodeLin(noTerminator), /Unterminated/);
  assert.throws(() => decodeLinInstructions(decodeLin(syntheticLin(op(0x7005, 0, 1)))), /Truncated/);
  assert.throws(() => decodeLinInstructions(decodeLin(syntheticLin([0, 0, 0x70, 0x25]))), /Invalid UDG opcode/);
});
test('LIN uses lengths and explicit conditional grammar, retaining 0x70 operand bytes', () => {
  const file = decodeLin(syntheticLin([...op(0x7005, 0x70, 2, 0), ...op(0x7033, 0, 7, 0, 0x70, 0, 6, 0, 8, 1, 0, 0, 0x70, 0x4f), ...op(0x701b, 0, 1), ...op(0x7025)]));
  const commands = decodeLinInstructions(file);
  assert.deepEqual(commands.map(c => c.opcode), [0x7005, 0x7033, 0x701b, 0x7025]);
  assert.equal(commands[1].operands.length, 13); assert.equal(commands[1].nextOffset, 32);
  const bad = decodeLin(syntheticLin(op(0x7033, 0, 7, 0, 0, 1, 0x70, 0x25)));
  assert.throws(() => decodeLinInstructions(bad), /terminator/);
});
test('LIN frames extension headers separately from block commands and switch cases', () => {
  const good = decodeLin(syntheticLin([...op(0x7030, 0, 0x19, 0, 1, 0, 0, 0, 1), ...op(0x7025)]));
  assert.equal(decodeLinInstructions(good).length, 2);
  for (const selector of [0x2d, 0x2e, 0x2f, 0x46, 0x49]) assert.equal(decodeLinInstructions(decodeLin(syntheticLin(op(0x7030, 0, selector, 0, 0, 0, 0, 0, 0))))[0].operands.length, 8);
  const bad = decodeLin(syntheticLin([...op(0x7030, 0, 0x2c, 0, 1, 0, 0, 0, 1), ...op(0x7025)]));
  assert.equal(decodeLinInstructionAt(bad, 12).nextOffset,22);
  assert.equal(decodeLinInstructions(decodeLin(syntheticLin(op(0x7036, 0, 0))))[0].operands.length,2);
});
test('prepared LIN preserves native PCs and text data while leaving unsupported tails as runtime errors', () => {
  const source = syntheticLin([
    ...op(0x7015, 72), ...op(0x7033, 0, 7, 0, 0, 1, 0x70, 0x4f), 0, 0
  ], ['테스트', null, '\ud800']);
  const raw = decodeLin(source), artifact = prepareLinArtifact(source), file = readPreparedLin(artifact);
  assert.throws(() => decodeLin(artifact), /section count/);
  assert.deepEqual(file.textRanges, raw.textRanges);
  assert.deepEqual([...file.bytecode], [...raw.bytecode]);
  assert.equal(file.data.length, raw.bytecodeEnd);
  assert.equal(file.instructionEnds?.size, 2);
  for (const pc of file.instructionEnds!.keys()) {
    const a=decodeLinInstructionAt(file,pc), b=decodeLinInstructionAt(raw,pc);
    assert.deepEqual({...a,operands:[...a.operands]},{...b,operands:[...b.operands]});
  }
  assert.throws(() => decodeLinInstructionAt(file,file.bytecodeEnd-2), /Invalid UDG opcode/);
  assert.throws(() => readPreparedLin(artifact.subarray(0,-1)), /Invalid prepared LIN/);
});
test('prepared LIN provider deduplicates active reads and retries failed imports', async () => {
  let reads = 0;
  const load = createPreparedLinLoader(async () => {
    if (++reads === 1) throw Error('Import failed');
    return prepareLinArtifact(syntheticLin(op(0x7025)));
  });
  await assert.rejects(load('a.lin'), /Import failed/);
  const [first,second]=await Promise.all([load('a.lin'),load('a.lin')]);
  assert.equal(first,second);
  assert.equal(await load('a.lin'),first);
  assert.equal(reads,2);
});
