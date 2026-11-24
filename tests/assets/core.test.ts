import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile, truncate } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { CpkArchive, normalizeMemberPath } from '../../src/assets/cpk.ts';
import { parseUtf, decodeUtfPacket } from '../../src/assets/utf.ts';
import { decompressCrilayla } from '../../src/assets/crilayla.ts';

// Synthetic fixtures contain no game bytes; builder is deliberately limited to
// types used here, with declarative schema rather than production parser reuse.
type Col = { name: string; type: number; storage?: number; constant?: any };
function utf(columns: Col[], rows: any[], version = 0): Buffer {
  const strings: Buffer[] = [], stringOffsets = new Map<string, number>();
  let stringSize = 0;
  function s(text: string) {
    if (!stringOffsets.has(text)) { stringOffsets.set(text, stringSize); const b = Buffer.from(text + '\0'); strings.push(b); stringSize += b.length; }
    return stringOffsets.get(text)!;
  }
  s('Synthetic');
  const schema: Buffer[] = [], rowParts: Buffer[] = [], blobs: Buffer[] = [];
  let blobSize = 0;
  function value(type: number, v: any) {
    const b = Buffer.alloc(({ 0:1, 4:4, 6:8, 10:4, 11:8 } as Record<number, number>)[type]);
    if (type === 0) b.writeUInt8(v);
    else if (type === 4) b.writeUInt32BE(v);
    else if (type === 6) b.writeBigUInt64BE(BigInt(v));
    else if (type === 10) b.writeUInt32BE(s(v));
    else if (type === 11) { b.writeUInt32BE(blobSize); b.writeUInt32BE(v.length, 4); blobs.push(v); blobSize += v.length; }
    return b;
  }
  for (const col of columns) {
    const b = Buffer.alloc(5); b[0] = (col.storage ?? 5) * 16 + col.type; b.writeUInt32BE(s(col.name),1); schema.push(b);
    if (col.storage === 3) schema.push(value(col.type, col.constant));
  }
  let stride = 0;
  for (const row of rows) {
    let size = 0;
    for (const col of columns) if ((col.storage ?? 5) === 5) { const b = value(col.type, row[col.name]); rowParts.push(b); size += b.length; }
    stride = size;
  }
  const schemaBytes = Buffer.concat(schema), rowBytes = Buffer.concat(rowParts), stringBytes = Buffer.concat(strings), blobBytes = Buffer.concat(blobs);
  const h = Buffer.alloc(32), rowsAt = 32 + schemaBytes.length, stringsAt = rowsAt + rowBytes.length, dataAt = stringsAt + stringBytes.length;
  h.write('@UTF'); h.writeUInt32BE(dataAt + blobBytes.length - 8, 4); h.writeUInt16BE(version,8); h.writeUInt16BE(rowsAt - 8,10);
  h.writeUInt32BE(stringsAt - 8,12); h.writeUInt32BE(dataAt - 8,16); h.writeUInt16BE(columns.length,24); h.writeUInt16BE(stride,26); h.writeUInt32BE(rows.length,28);
  return Buffer.concat([h,schemaBytes,rowBytes,stringBytes,blobBytes]);
}
function packet(magic: string, data: Buffer) { const b=Buffer.alloc(16); b.write(magic); b.writeBigUInt64LE(BigInt(data.length),8); return Buffer.concat([b,data]); }
function cpk(names = ['folder/test.bin'], offsetOverride?: number): Buffer {
  const header = packet('CPK ',utf([{name:'TocOffset',type:6},{name:'ContentOffset',type:6},{name:'Files',type:4}], [{TocOffset:512,ContentOffset:2048,Files:names.length}]));
  const toc = packet('TOC ',utf([{name:'DirName',type:10},{name:'FileName',type:10},{name:'FileSize',type:4},{name:'ExtractSize',type:4},{name:'FileOffset',type:6},{name:'ID',type:4}], names.map((name,i)=>({DirName:'',FileName:name,FileSize:3,ExtractSize:3,FileOffset:offsetOverride ?? 1536+i*3,ID:i}))));
  const out=Buffer.alloc(2048+names.length*3); header.copy(out);toc.copy(out,512); for(let i=0;i<names.length;i++)out.write('abc',2048+i*3); return out;
}
const bit = (v: number, n: number) => v.toString(2).padStart(n,'0');
const literal = (v: number) => '0'+bit(v,8);
function cri(bits: string, bodySize: number): Buffer {
  const bytes: number[]=[];
  for(let i=0;i<bits.length;i+=8) bytes.push(parseInt(bits.slice(i,i+8).padEnd(8,'0'),2));
  bytes.reverse();
  const h=Buffer.alloc(16);h.write('CRILAYLA');h.writeUInt32LE(bodySize,8);h.writeUInt32LE(bytes.length,12);
  return Buffer.concat([h,Buffer.from(bytes),Buffer.alloc(256,0xa7)]);
}

test('UTF v0/v1 constant, absent, binary, strings and lossless u64',()=>{
  for (const version of [0,1]) {
    const bytes=utf([{name:'Count',type:4,storage:3,constant:123},{name:'Absent',type:4,storage:1},{name:'Wide',type:6},{name:'Label',type:10},{name:'Data',type:11}], [{Wide:2n**63n,Label:'한국어',Data:Buffer.from([1,2,3])}],version);
    const result=parseUtf(bytes);assert.equal(result.version,version);assert.equal(result.name,'Synthetic');
    assert.equal(result.rows[0].Count,123);assert.equal(result.rows[0].Absent,null);assert.equal(result.rows[0].Wide,2n**63n);
    assert.equal(result.rows[0].Label,'한국어');assert.deepEqual(result.rows[0].Data,Buffer.from([1,2,3]));
    let key=0x5f;const encoded=Buffer.from(bytes.map(v=>{const n=v^key;key=(key*0x15)&255;return n;}));
    assert.deepEqual(decodeUtfPacket(encoded),bytes);
  }
});
test('UTF rejects truncated values, invalid offsets, duplicate columns and unknown versions',()=>{
  const b=utf([{name:'A',type:4}], [{A:1}]);
  assert.throws(()=>parseUtf(b.subarray(0,b.length-1)),/range/);
  const bad=Buffer.from(b);bad.writeUInt32BE(0xfffffff0,12);assert.throws(()=>parseUtf(bad),/ordered/);
  assert.throws(()=>parseUtf(utf([{name:'A',type:4},{name:'A',type:4}], [{A:1}])),/Duplicate/);
  const version=Buffer.from(b);version.writeUInt16BE(2,8);assert.throws(()=>parseUtf(version),/version/);
});
test('UTF requires explicit legacy filename encoding; never replaces invalid bytes',()=>{
  const b=utf([{name:'Label',type:10}], [{Label:'xx'}]);const i=b.indexOf(Buffer.from('xx\0'));b[i]=0x82;b[i+1]=0x61;
  assert.throws(()=>parseUtf(b),/stringEncoding/);
  assert.equal(parseUtf(b,0,{stringEncoding:'shift_jis'}).rows[0].Label,'Ｂ');
});
test('CRILAYLA reverse literals and overlapping backreferences restore exact bytes',()=>{
  const input=cri(literal(67)+literal(66)+literal(65)+'1'+bit(0,13)+bit(3,2)+bit(0,3),9);
  const out=decompressCrilayla(input,{expectedSize:265});assert.deepEqual(out.subarray(0,256),Buffer.alloc(256,0xa7));assert.equal(out.subarray(256).toString(),'ABCABCABC');
  const literals=decompressCrilayla(cri(literal(7)+literal(0)+literal(255),3));assert.deepEqual(literals.subarray(256),Buffer.from([255,0,7]));
  const long=cri(literal(67)+literal(66)+literal(65)+'1'+bit(0,13)+bit(3,2)+bit(7,3)+bit(31,5)+bit(255,8)+bit(1,8),303);
  assert.equal(decompressCrilayla(long).subarray(256).toString(),'ABC'.repeat(101));
});
test('CRILAYLA rejects source/output overruns, truncation, and output bombs',()=>{
  assert.throws(()=>decompressCrilayla(cri('1'+bit(0,13)+bit(0,2),3)),/backreference/);
  assert.throws(()=>decompressCrilayla(cri(literal(65),2)),/Truncated/);
  assert.throws(()=>decompressCrilayla(cri('',1)),/Truncated/);
  const good=cri(literal(65),1);assert.throws(()=>decompressCrilayla(good,{maxBytes:256}),/limit/);
  assert.throws(()=>decompressCrilayla(good,{expectedSize:300}),/size/);
  assert.throws(()=>decompressCrilayla(good.subarray(0,good.length-1)),/range/);
  const over=cri(literal(67)+literal(66)+literal(65)+'1'+bit(0,13)+bit(1,2),6);assert.throws(()=>decompressCrilayla(over),/overruns/);
});
test('member paths normalize separators and block traversal/absolute paths',()=>{
  assert.equal(normalizeMemberPath('data\\chr//test.bin'),'data/chr/test.bin');
  for(const p of ['/etc/x','C:\\x','../x','a/../x','a/./x','', 'x\0y'])assert.throws(()=>normalizeMemberPath(p));
});
test('CPK reads bounded members; rejects foreign entries, bad paths and stale handles',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'udg-cpk-'));const path=join(dir,'fixture.cpk');
  try {
    await writeFile(path,cpk());const a=await CpkArchive.open(path);
    assert.equal(a.entries.length,1);assert.equal(a.entries[0].offset,2048);assert.equal((await a.readMember(a.entries[0])).toString(),'abc');
    await assert.rejects(a.readMember(a.entries[0],{maxBytes:2}),/limit/);
    await assert.rejects(a.readStored({...a.entries[0]}),/belong/);
    await a.close();await a.close();await assert.rejects(a.readStored(a.entries[0]),/closed/);
    await writeFile(path,cpk(['../bad']));await assert.rejects(CpkArchive.open(path),/traversal/);
    await writeFile(path,cpk(['same','same']));await assert.rejects(CpkArchive.open(path),/Duplicate/);
    await writeFile(path,cpk(['test'],2**32));await assert.rejects(CpkArchive.open(path),/range/);
    await writeFile(path,cpk());const changed=await CpkArchive.open(path);try {await truncate(path,2048);await assert.rejects(changed.readStored(changed.entries[0]),/truncated/);}finally{await changed.close();}
  } finally {await rm(dir,{recursive:true,force:true});}
});
