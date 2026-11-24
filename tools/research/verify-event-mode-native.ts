/** Static original PE checks. Does not establish runtime or EV equivalence. */
import assert from 'node:assert/strict';import {readFile} from 'node:fs/promises';import {sha256,atomicJson} from '../../src/dataset.ts';
const b=await readFile('game.exe'),hash=sha256(b);assert.equal(hash,'e06bf375ebb8275d5b7427e86c3e29c06eafc6610c6a5c2d57885f7f0007f009');const pe=b.readUInt32LE(0x3c),o=pe+24,size=b.readUInt16LE(pe+20),base=Number(b.readBigUInt64LE(o+24)),sections=Array.from({length:b.readUInt16LE(pe+6)},(_,i)=>{const a=o+size+40*i;return {rva:b.readUInt32LE(a+12),size:b.readUInt32LE(a+16),raw:b.readUInt32LE(a+20)};});
function at(rva:number,n:number){const s=sections.find(s=>rva>=s.rva&&rva+n<=s.rva+s.size);assert.ok(s);return b.subarray(s.raw+rva-s.rva,s.raw+rva-s.rva+n);}
function call(rva:number,target:number){const bytes=at(rva,5);assert.equal(bytes[0],0xe8);assert.equal(rva+5+bytes.readInt32LE(1),target);}
for(const [from,to]of [[0x9ecc3,0xa2f80],[0x9ed51,0xbbbf0],[0xbbc83,0x10c7e0],[0xbbc92,0x10c7e0],[0xbbca1,0x10c7e0],[0xbbcb0,0x10c7e0],[0xbbcbf,0x10c7e0],[0x7f55c,0xd1b70],[0x7f561,0x125f30],[0x7f566,0x783a0],[0xbaf0a,0x227e0],[0xbaf0f,0x6af70],[0x86649,0x4b870],[0x86652,0x86b50]])call(from,to);
const pointer=(p:number)=>Number(at(p,8).readBigUInt64LE())-base;assert.equal(pointer(pointer(0x3018f0)),0x86230);assert.equal(pointer(pointer(0x3018f0)+8),0x86c40);
// IDA inferred a DWORD atCAD4; actual stores are three WORD coordinates.
assert.equal(at(0x9ecb1,3).toString('hex'),'668905');assert.equal(at(0x9ecbc,3).toString('hex'),'668905');
assert.equal(at(0xa2fa9,3).toString('hex'),'0fbf01');assert.equal(at(0xa3034,4).toString('hex'),'0fbf4140');
const result={pass:true,sha256:hash,scope:'Exact original call sites, mode callback table and selected store/sign-extension instruction encodings; not all downstream implementations',directCalls:13,modeCallbacks:{common:0x86230,event:0x86c40},returnCoordinateStoreBits:16,snapshotCoordinateSignExtension:true};await atomicJson('cache/verification/event-mode-native.json',result);console.log(JSON.stringify(result));
