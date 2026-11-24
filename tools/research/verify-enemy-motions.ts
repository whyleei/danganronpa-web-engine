/** Independent read-only PE audit of042CF0's recovered motion tables. */
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';
import {atomicJson,sha256} from '../../src/dataset.ts';
import {NATIVE_ENEMY_MOTION_TABLES} from '../../src/runtime/native-enemy-motion-tables.ts';
const bytes=await readFile('game.exe'),hash=sha256(bytes);
assert.equal(hash,'e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009');
const pe=bytes.readUInt32LE(0x3c),optional=pe+24,count=bytes.readUInt16LE(pe+6),optionalSize=bytes.readUInt16LE(pe+20);
assert.equal(bytes.readUInt32LE(pe),0x4550);assert.equal(bytes.readUInt16LE(optional),0x20b);
const sections=Array.from({length:count},(_,i)=>{const at=optional+optionalSize+40*i;return {rva:bytes.readUInt32LE(at+12),size:bytes.readUInt32LE(at+16),offset:bytes.readUInt32LE(at+20)};});
const word=(rva:number)=>{const s=sections.find(s=>rva>=s.rva&&rva+2<=s.rva+s.size);assert.ok(s);return bytes.readUInt16LE(s.offset+rva-s.rva);};
const addresses:Record<number,number>={[-1]:0x2e3ac0,0:0x2e3a88,2:0x2e3b00,3:0x2e3ac8,4:0x2e3b60,5:0x2e3c00,6:0x2e3c40,7:0x2e3ca0,8:0x2e3dc0,9:0x2e3e90,10:0x2e3f30,11:0x2e3fe0,12:0x2e4070,14:0x2e4110,15:0x2e3cd0,17:0x2e3d60,18:0x2e3d00,19:0x2e4150,22:0x2e41c0,99:0x2e3960};
let rows=0;const tables=[];
for(const [key,address] of Object.entries(addresses)){
 const kind=Number(key),data=NATIVE_ENEMY_MOTION_TABLES[kind];assert.ok(data);
 data.forEach((row,i)=>{assert.deepEqual([word(address+4*i),word(address+4*i+2)],[...row]);rows++;});
 const next=address+4*data.length;if(kind===22){assert.equal(next,0x2e424c);assert.equal(word(next),0);assert.notEqual(word(0x2e4250),65535);}else assert.equal(word(next),65535);
 tables.push({kind,address:'0x140'+address.toString(16).padStart(6,'0'),rows:data.length,terminated:kind!==22});
}
await atomicJson('cache/verification/enemy-motion-pe.json',{sha256:hash,rows,tables,class22Limit:'No native sentinel before adjacent RTTI; unknown semantic IDs stop instead of copying memory overread.'});
console.log(JSON.stringify({tables:tables.length,rows,sha256:hash}));
