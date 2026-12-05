/** UDG LIN structural reader. No game state or unproved opcode semantics. */
export type LinText = { offset: number; end: number; value: string };
export type LinFile = {
  /** Prepared files retain the bytecode at its original offsets. Text is in
   * texts/textRanges and need not be present in the bytecode image. */
  data: Uint8Array;
  parts: 1 | 2;
  declaredSize: number;
  bytecodeOffset: number;
  bytecodeEnd: number;
  bytecode: Uint8Array;
  textOffset: number;
  texts: readonly (string | null)[];
  textRanges: readonly (LinText | null)[];
  instructionEnds?: ReadonlyMap<number, number>;
};
export type LinSource = Uint8Array | LinFile;
export type LinInstruction = { offset: number; opcode: number; operands: Uint8Array; nextOffset: number };

// Steam SHA256 e06bf375...7f009. Native scanner 0x1400A2B40 and
// operand table 0x140216600, cross-checked with handler reads by the parent.
// This is framing only; a byte count never establishes command semantics.
const nativeLengthHints = [2,2,1,1,4,3,4,5,3,3,2,3,0,4,6,0,6,0,5,7,5,1,3,3,2,1,4,2,4,4,8,4,3,3,2,2,2,0,6,3,3,3,2,4,6,6,6,1,8,6,0,0,0,0,2,2,1,4,8,8,6,10,8,4,6,8,5,3,12,6,6,6,6,6,6,6,0,5,7,0] as const;
// 7036 reads one BE16 work index (A03A0). Its following 701B/7037
// commands are structured switch control flow, not inline operand bytes.
//7034/7035 have zero payload: A0F70/810698D4 immediately return0 for
// opcodes other than7032/7033. Cross-platform ASM retained in evidence.
const variableOrUnconfirmed = new Set([0x7030, 0x7032, 0x7033]);
export const UDG_FIXED_OPERAND_BYTES: ReadonlyMap<number, number> = new Map(nativeLengthHints.map((length, i) => [0x7000 + i, length] as const).filter(([opcode]) => !variableOrUnconfirmed.has(opcode)));

export class LinFormatError extends Error {
  readonly code: string;
  readonly offset: number;
  constructor(message: string, offset: number, code = 'INVALID_LIN') {
    super(`${message} at LIN offset 0x${offset.toString(16)}`);
    this.name = 'LinFormatError'; this.offset = offset; this.code = code;
  }
}
function range(data: Uint8Array, offset: number, bytes: number, limit = data.length) {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(bytes) || offset < 0 || bytes < 0 || offset + bytes > limit || limit > data.length) throw new LinFormatError('Truncated LIN structure', offset);
}
function u32(data: Uint8Array, offset: number) {
  range(data, offset, 4);
  return new DataView(data.buffer, data.byteOffset + offset, 4).getUint32(0, true);
}

/** Preserve UTF-16 code units and control markers, including unmatched surrogates. */
export function decodeLin(data: Uint8Array): LinFile {
  if (!(data instanceof Uint8Array) || data.length > 64 * 1024 * 1024) throw new LinFormatError('LIN input exceeds supported byte limit', 0, 'LIMIT_EXCEEDED');
  range(data, 0, 12);
  const parts = u32(data, 0), bytecodeOffset = u32(data, 4), textOffset = u32(data, 8);
  if (parts !== 1 && parts !== 2) throw new LinFormatError('Unsupported LIN section count', 0);
  const minimum = parts === 1 ? 12 : 16;
  range(data, 0, minimum);
  const declaredSize = parts === 1 ? textOffset : u32(data, 12);
  if (bytecodeOffset < minimum || textOffset < bytecodeOffset || declaredSize < textOffset || declaredSize > data.length) throw new LinFormatError('Invalid LIN section boundaries', 4);
  const textRanges: (LinText | null)[] = [];
  if (parts === 2) {
    range(data, textOffset, 4, declaredSize);
    const count = u32(data, textOffset);
    if (count > 65536) throw new LinFormatError('LIN text count exceeds limit', textOffset);
    range(data, textOffset + 4, count * 4, declaredSize);
    const firstString = 4 + count * 4;
    const offsets = Array.from({ length: count }, (_, i) => u32(data, textOffset + 4 + i * 4));
    const sorted = [...new Set(offsets.filter(offset => offset > 0))].sort((a, b) => a - b);
    const ends = new Map(sorted.map((offset, i) => [offset, sorted[i + 1] === undefined ? declaredSize : textOffset + sorted[i + 1]]));
    const decoded = new Map<number, LinText>();
    for (const [index, relative] of offsets.entries()) {
      if (!relative) { textRanges.push(null); continue; }
      if (relative < firstString || relative % 2 || textOffset + relative >= declaredSize) throw new LinFormatError('Invalid LIN text offset', textOffset + 4 + index * 4);
      if (decoded.has(relative)) { textRanges.push(decoded.get(relative)!); continue; }
      const start = textOffset + relative;
      // Zero table entries are null pointers, not empty strings. A nonnull
      // entry must terminate before another string or the declared file end.
      const end = ends.get(relative)!;
      let p = start, value = '', terminated = false;
      for (; p + 1 < end; p += 2) {
        const code = data[p] | data[p + 1] << 8;
        if (!code) { terminated = true; break; }
        value += String.fromCharCode(code);
      }
      if (!terminated) throw new LinFormatError('Unterminated LIN UTF-16 string', start);
      const text = { offset: start, end: p + 2, value };
      decoded.set(relative, text); textRanges.push(text);
    }
  }
  return { data, parts, declaredSize, bytecodeOffset, bytecodeEnd: textOffset, bytecode: data.subarray(bytecodeOffset, textOffset), textOffset, texts: textRanges.map(text => text?.value ?? null), textRanges };
}

export function loadedLin(source: LinSource): LinFile {
  return source instanceof Uint8Array ? decodeLin(source) : source;
}

/**
 * Byte counts are native recovery inputs, not a delimiter guess. The runtime
 * must supply only layouts corroborated for this binary. 0x70 inside operands
 * is ordinary data. Conditional/variable commands require their own grammar.
 */
export function decodeLinInstructionAt(file: LinFile, offset: number, operandBytes: ReadonlyMap<number, number> = UDG_FIXED_OPERAND_BYTES): LinInstruction {
  if (offset < file.bytecodeOffset || offset >= file.bytecodeEnd) throw new LinFormatError('Instruction offset outside bytecode', offset);
  range(file.data, offset, 2, file.bytecodeEnd);
  const opcode = file.data[offset] << 8 | file.data[offset + 1];
  if (opcode < 0x7000 || opcode > 0x704f) throw new LinFormatError('Invalid UDG opcode', offset, 'INVALID_OPCODE');
  if (operandBytes === UDG_FIXED_OPERAND_BYTES) {
    const end = file.instructionEnds?.get(offset);
    if (end !== undefined) return { offset, opcode, operands: file.data.subarray(offset + 2, end), nextOffset: end };
  }
  // Steam handler 0x1400A0F70 reads repeated five-byte terms, 06/07
  // connectors and a BE16 704F terminator. Never scan for marker bytes.
  if (opcode === 0x7033) {
    let end = offset + 2;
    for (let terms = 0; terms < 16; terms++) {
      range(file.data, end, 6, file.bytecodeEnd); end += 5;
      if (file.data[end] === 6 || file.data[end] === 7) { end++; continue; }
      range(file.data, end, 2, file.bytecodeEnd);
      if (file.data[end] !== 0x70 || file.data[end + 1] !== 0x4f) throw new LinFormatError('Invalid work-condition terminator', end);
      end += 2;
      return { offset, opcode, operands: file.data.subarray(offset + 2, end), nextOffset: end };
    }
    throw new LinFormatError('Work-condition term limit exceeded', offset, 'LIMIT_EXCEEDED');
  }
  if (opcode === 0x7032) {
    range(file.data, offset + 2, 4, file.bytecodeEnd);
    return { offset, opcode, operands: file.data.subarray(offset + 2, offset + 6), nextOffset: offset + 6 };
  }
  if (opcode === 0x7030) {
    range(file.data, offset + 2, 8, file.bytecodeEnd);
    // AFB60 advances eight bytes for EVERY 7030 selector. Block-taking
    // handlers then interpret the following 701B/7038/7039 instructions.
    // Those remain separate instructions; framing does not execute the block.
    return { offset, opcode, operands: file.data.subarray(offset + 2, offset + 10), nextOffset: offset + 10 };
  }
  const size = operandBytes.get(opcode);
  if (size === undefined) throw new LinFormatError(`Unsupported opcode 0x${opcode.toString(16)}`, offset, 'UNSUPPORTED_OPCODE');
  if (!Number.isSafeInteger(size) || size < 0 || size > 65536) throw new LinFormatError('Invalid recovered operand layout', offset, 'INVALID_LAYOUT');
  range(file.data, offset + 2, size, file.bytecodeEnd);
  return { offset, opcode, operands: file.data.subarray(offset + 2, offset + 2 + size), nextOffset: offset + 2 + size };
}

const PREPARED_LIN_MAGIC = 0x314e4c50; // PLN1, little endian
const LIN_LIMIT = 64 * 1024 * 1024;

/** Importer artifact. Bytecode stays at native PCs and decoded UTF-16 entries
 * are stored separately. Record framing is cached up to the first unsupported
 * or malformed command so that an unexecuted tail cannot change runtime stops. */
export function prepareLinArtifact(source: Uint8Array): Uint8Array {
  const file = decodeLin(source), ends: number[] = [];
  let pc = file.bytecodeOffset;
  while (pc < file.bytecodeEnd && ends.length < 100_000) {
    try {
      pc = decodeLinInstructionAt(file, pc).nextOffset;
      ends.push(pc);
    } catch (error) {
      if (!(error instanceof LinFormatError)) throw error;
      break;
    }
  }
  const header = new TextEncoder().encode(JSON.stringify({
    parts:file.parts, declaredSize:file.declaredSize, bytecodeOffset:file.bytecodeOffset,
    textOffset:file.textOffset, textRanges:file.textRanges, ends
  }));
  if (8 + header.length + file.bytecode.length > LIN_LIMIT * 2)
    throw new LinFormatError('Prepared LIN output exceeds supported byte limit', 0, 'LIMIT_EXCEEDED');
  const result = new Uint8Array(8 + header.length + file.bytecode.length);
  new DataView(result.buffer).setUint32(0, PREPARED_LIN_MAGIC, true);
  new DataView(result.buffer).setUint32(4, header.length, true);
  result.set(header, 8);
  result.set(file.bytecode, 8 + header.length);
  return result;
}

/** Read the portable artifact without interpreting the source LIN header,
 * string table or the frame grammar of its prepared prefix. */
export function readPreparedLin(artifact: Uint8Array): LinFile {
  const invalid = () => new LinFormatError('Invalid prepared LIN artifact', 0, 'INVALID_PREPARED_LIN');
  if (!(artifact instanceof Uint8Array) || artifact.length < 8 || artifact.length > LIN_LIMIT * 2 ||
      u32(artifact, 0) !== PREPARED_LIN_MAGIC) throw invalid();
  const headerEnd = 8 + u32(artifact, 4);
  if (headerEnd > artifact.length) throw invalid();
  let header: unknown;
  try { header = JSON.parse(new TextDecoder('utf-8', {fatal:true}).decode(artifact.subarray(8, headerEnd))); }
  catch { throw invalid(); }
  if (!header || typeof header !== 'object' || Array.isArray(header)) throw invalid();
  const {parts, declaredSize, bytecodeOffset, textOffset, textRanges, ends} = header as Record<string, unknown>;
  const integer = (value: unknown): value is number => typeof value === 'number' && Number.isSafeInteger(value);
  if ((parts !== 1 && parts !== 2) || !integer(declaredSize) || !integer(bytecodeOffset) || !integer(textOffset) ||
      bytecodeOffset < (parts === 1 ? 12 : 16) || textOffset < bytecodeOffset || declaredSize < textOffset ||
      declaredSize > LIN_LIMIT || (parts === 1 && declaredSize !== textOffset) ||
      artifact.length - headerEnd !== textOffset - bytecodeOffset ||
      !Array.isArray(textRanges) || textRanges.length > 65536 || (parts === 1 && textRanges.length !== 0) ||
      (parts === 2 && declaredSize < textOffset + 4 + textRanges.length * 4) ||
      !Array.isArray(ends) || ends.length > 100_000) throw invalid();
  const data = new Uint8Array(textOffset);
  data.set(artifact.subarray(headerEnd), bytecodeOffset);
  const decoded = new Map<number, LinText>();
  const ranges = textRanges.map((text: unknown): LinText | null => {
    if (text === null) return null;
    if (!text || typeof text !== 'object' || Array.isArray(text)) throw invalid();
    const {offset, end, value} = text as Record<string, unknown>;
    if (!integer(offset) || !integer(end) || typeof value !== 'string' ||
        offset < textOffset + 4 + textRanges.length * 4 || (offset - textOffset) % 2 ||
        end > declaredSize || end - offset !== (value.length + 1) * 2 || value.includes('\0')) throw invalid();
    const old = decoded.get(offset);
    if (old) {
      if (old.end !== end || old.value !== value) throw invalid();
      return old;
    }
    const item = {offset,end,value};
    decoded.set(offset,item);
    return item;
  });
  const file: LinFile = {data,parts,declaredSize,bytecodeOffset,bytecodeEnd:textOffset,bytecode:data.subarray(bytecodeOffset),
    textOffset,textRanges:ranges,texts:ranges.map(text=>text?.value??null)};
  const instructionEnds = new Map<number, number>();
  let pc = bytecodeOffset;
  for (const end of ends) {
    if (!integer(end) || end < pc + 2 || end > textOffset || data[pc] !== 0x70 || data[pc + 1] > 0x4f) throw invalid();
    const opcode = 0x7000 + data[pc + 1], size = UDG_FIXED_OPERAND_BYTES.get(opcode);
    const expected = size === undefined ? decodeLinInstructionAt(file, pc).nextOffset : pc + 2 + size;
    if (end !== expected) throw invalid();
    instructionEnds.set(pc, end);
    pc = end;
  }
  file.instructionEnds = instructionEnds;
  return file;
}

/** Share immutable prepared program data. Each context still owns its PC,
 * work, callbacks and lifetime. Store only a bounded session working set. */
export function createPreparedLinLoader(read: (name:string)=>Promise<Uint8Array>, budget = 16*1024*1024) {
  if (!Number.isSafeInteger(budget) || budget < 0) throw new RangeError('Invalid prepared LIN cache budget');
  const cached = new Map<string, {file:LinFile;bytes:number}>();
  const pending = new Map<string, Promise<LinFile>>();
  let size = 0;
  return (name:string): Promise<LinFile> => {
    const hit = cached.get(name);
    if (hit) {
      cached.delete(name);cached.set(name,hit);
      return Promise.resolve(hit.file);
    }
    const existing = pending.get(name);
    if (existing) return existing;
    const task = Promise.resolve().then(()=>read(name)).then(artifact=>{
      const file = readPreparedLin(artifact);
      const bytes = file.data.length + artifact.length * 2 + (file.instructionEnds?.size ?? 0) * 32;
      if (bytes <= budget) {
        while (size + bytes > budget) {
          const oldest = cached.entries().next().value!;
          size -= oldest[1].bytes;
          cached.delete(oldest[0]);
        }
        cached.set(name,{file,bytes});
        size += bytes;
      }
      return file;
    }).finally(()=>pending.delete(name));
    pending.set(name,task);
    return task;
  };
}

export function decodeLinInstructions(file: LinFile, operandBytes: ReadonlyMap<number, number> = UDG_FIXED_OPERAND_BYTES, maxInstructions = 100000): LinInstruction[] {
  if (!Number.isSafeInteger(maxInstructions) || maxInstructions < 1 || maxInstructions > 1000000) throw new LinFormatError('Invalid instruction limit', file.bytecodeOffset);
  const result: LinInstruction[] = [];
  for (let p = file.bytecodeOffset; p < file.bytecodeEnd;) {
    // Native 7025 terminates the stream. Steam LIN writers align the following
    // text section to four bytes with zeroes; these are not opcode 0000.
    if(result.at(-1)?.opcode===0x7025&&file.bytecodeEnd-p<=3&&file.data.subarray(p,file.bytecodeEnd).every(b=>b===0))break;
    if (result.length >= maxInstructions) throw new LinFormatError('Instruction limit exceeded', p, 'LIMIT_EXCEEDED');
    const instruction = decodeLinInstructionAt(file, p, operandBytes);
    result.push(instruction); p = instruction.nextOffset;
  }
  return result;
}

/** 09DDE0 finds the end of an embedded argument block via its following 701B. */
export function readLinArgumentBlock(file:LinFile,command:LinInstruction){
 const word=(p:Uint8Array,i=0)=>p[i]*256+p[i+1];
 const jump=decodeLinInstructionAt(file,command.nextOffset);
 if(jump.opcode!==0x701b)throw new LinFormatError('LIN argument block requires a label jump',jump.offset);
 for(let pc=jump.nextOffset;pc<file.bytecodeEnd;){
  const row=decodeLinInstructionAt(file,pc);
  if(row.opcode===0x7018&&word(row.operands)===word(jump.operands))return {jump,label:row};
  pc=row.nextOffset;
 }
 throw new LinFormatError('LIN argument block end label is missing',jump.offset);
}
/** The preparation planner includes both arms of any conditions in the
 * argument block. B02B0 resolves the active rows with the native scanner. */
export function linPointDropItems(file:LinFile,command:LinInstruction){
 const {jump,label}=readLinArgumentBlock(file,command);
 const items=new Set<number>();
 for(let pc=jump.nextOffset;pc<label.offset;){
  const row=decodeLinInstructionAt(file,pc);
  pc=row.nextOffset;
  if(row.opcode===0x7039&&row.operands[0]===0&&row.operands[1]<8){
   const id=(row.operands[2]<<24>>16)|row.operands[3];
   if(id>0)items.add(id);
  }
 }
 return items;
}
/** B1000 can draw from any of the three weighted 7039 pools. */
export function linGachaItems(file:LinFile,command:LinInstruction){
 const {jump,label}=readLinArgumentBlock(file,command);
 const items=new Set<number>();
 for(let pc=jump.nextOffset;pc<label.offset;){
  const row=decodeLinInstructionAt(file,pc);
  pc=row.nextOffset;
  if(row.opcode===0x7039&&(row.operands[0]*256+row.operands[1])%1000)
   items.add(row.operands[2]*256+row.operands[3]);
 }
 return items;
}
/** B34B0 and B26D0 read their texts inside the following bounded jump block. */
function readLinModalText(file:LinFile,command:LinInstruction,selector:0x2d|0x40){
 const word=(p:Uint8Array,i=0)=>p[i]*256+p[i+1];
 if(command.opcode!==0x7030||word(command.operands)!==selector)throw new LinFormatError('Expected LIN modal command',command.offset);
 const {jump,label}=readLinArgumentBlock(file,command);
 const text:string[]=[];
 let flag:number|null=null;
 for(let pc=jump.nextOffset;pc<label.offset;){
  const row=decodeLinInstructionAt(file,pc);
  pc=row.nextOffset;
  if(row.opcode!==0x7039)continue;
  const kind=word(row.operands);
  if(selector===0x2d&&kind===3){flag=word(row.operands,2);continue;}
  if(kind>(selector===0x2d?2:1))continue;
  const value=decodeLinInstructionAt(file,pc);
  const source=file.texts[word(value.operands)];
  if(value.opcode!==0x7001||value.nextOffset>label.offset||typeof source!=='string')throw new LinFormatError('Invalid choice text reference',pc);
  const normalized=selector===0x40?source.replace(/(?:\r?\n|\u0d0a)$/,''):source;
  const lines=normalized.split(/\r?\n|\u0d0a/);
  text[kind]=lines.slice(0,kind===0?2:1).join('\n');
  pc=value.nextOffset;
 }
 return {text,flag,endLabel:label.offset,resumeOffset:label.nextOffset};
}
export function readLinChoice(file:LinFile,command:LinInstruction){
 const {text,...rest}=readLinModalText(file,command,0x2d);
 if(!text[0]||!text[1]||!text[2])throw new LinFormatError('Choice prompt and two options required',command.offset);
 return {prompt:text[0],options:[text[1],text[2]] as const,...rest};
}
export function readLinConfirmation(file:LinFile,command:LinInstruction){
 const {text,...rest}=readLinModalText(file,command,0x40);
 if(text[0]===undefined||text[1]===undefined)throw new LinFormatError('Confirmation prompt and button text required',command.offset);
 return {prompt:text[0],options:[text[1]] as const,...rest};
}
