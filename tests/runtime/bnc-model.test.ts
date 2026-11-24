import test from 'node:test';import assert from 'node:assert/strict';
import {decodeNativeBnc,findModelBinding}from'../../src/runtime/bnc-model.ts';
function fixture(){
 const p=16,a=0x400,b=Buffer.alloc(a+0x1200);b.writeUInt32LE(0xfe1265ac);b.writeUInt32LE(a-p,4);b.writeUInt32LE(0x1200,8);b.write('PSCa',p);b[p+4]=2;b[p+5]=1;
 const ptr=(o:number,n:number)=>b.writeBigUInt64LE(BigInt(n),o);
 ptr(p+128,0x80);ptr(p+0x80+24,0x30);ptr(p+48,0x180);ptr(p+56,0x1a0);ptr(p+120,0x1e0);b.write('fixture',p+0x1e0);
 for(let i=0;i<2;i++){ptr(p+0xb0+48*i+40,0x1c0+i*8);b.writeInt32LE(i,p+0x1c0+i*8);b.writeInt32LE(-1,p+0x1c4+i*8);b.writeFloatLE(i*2,p+0x180+i*16);b.writeFloatLE(1,p+0x18c+i*16);}
 b.writeUInt32LE(0xf7a2c5e7,a);b.writeUInt32LE(0x798,a+8);b.writeUInt32LE(0x800,a+16);ptr(a+24,16);
 const packet=a+0x7a8,m=a+0x7d8;b.writeUInt32LE(1,packet);ptr(packet+8,64);ptr(m,0x700);b[m+10]=2;b[m+11]=0;b[m+12]=1;b.writeUInt16LE(3,m+40);b.writeUInt16LE(0x200,m+44);
 ptr(a+0x98,0x1000);ptr(a+0xa8,0x1100);b.writeUInt32LE(3,a+0xc4);b.writeUInt32LE(3,a+0xc8);b.writeFloatLE(2,a+0x798+0x700+12);
 for(let i=0;i<3;i++){const o=a+0x1000+i*72;b.writeFloatLE(i,o);b.writeFloatLE(i===2?1:0,o+4);b.writeFloatLE(1,o+40);b.writeFloatLE(.5,o+52);b.writeFloatLE(.5,o+56);b.fill(255,o+32,o+36);b.writeUInt16LE(i,a+0x1100+i*2);}
 return b;
}
test('native weighted skin preserves influence0 local origin using per-palette bind offsets',()=>{
 const model=decodeNativeBnc(fixture()),p=model.primitives[0];assert.equal(model.name,'fixture');assert.deepEqual([...p.positions],[0,0,0,1,0,0,2,1,0]);assert.deepEqual([...p.indices],[0,1,2]);assert.deepEqual(p.palette,[0,1]);
});
test('native model rejects bad packet pointers, skin indices and draw ranges',()=>{
 const b=fixture();b.writeBigUInt64LE(9999999n,0x400+0x98);assert.throws(()=>decodeNativeBnc(b));
 const c=fixture();c.writeFloatLE(17,0x1400+36);assert.throws(()=>decodeNativeBnc(c),/skin/);
 const d=fixture();d.writeUInt16LE(6,0x400+0x7d8+40);assert.throws(()=>decodeNativeBnc(d),/buffer counts/);
});
test('PCHR binding selects model record and ordered native texture slots',()=>{
 const b=Buffer.alloc(512);b.writeBigUInt64LE(56n,24);b.writeUInt32LE(1,32);b.writeBigUInt64LE(300n,56);b.writeBigUInt64LE(320n,64);b.write('en00.bnc',300);b.write('en00_body.btx',320);
 assert.deepEqual(findModelBinding(b,'en00.bnc'),{record:0,textures:['en00_body.btx']});assert.throws(()=>findModelBinding(b,'missing.bnc'));
});
