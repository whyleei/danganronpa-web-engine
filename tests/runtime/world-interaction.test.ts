import test from 'node:test';import assert from 'node:assert/strict';
import {decodeRectVolumes,WorldInteractions,nativeActorUseEligible} from '../../src/runtime/world-interaction.ts';
import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';
import {syntheticLin,command as op} from '../fixtures/lin.ts';
function fixture({group=50,id=1,flags=0,action=3}={}){
 const stride=2620,c=308,b=Buffer.alloc(c+16+stride),at=c+16,data=at+48;
 b.write('EvtMake ver 0.1');b.writeUInt32LE(1,264);b.write('OBJTYP_RECT00',268);b.writeUInt32LE(c,300);b.writeUInt32LE(b.length-c,304);b.writeUInt32LE(stride,c);b.writeUInt32LE(1,c+4);b.writeUInt32LE(16,c+8);
 b.writeUInt32LE(0xc0010000,at);b.writeUInt32LE(3,at+20);
 [80,2480,12].forEach((size,j)=>{b.writeUInt32LE([0,80,2560][j],at+24+8*j);b.writeUInt32LE(size,at+28+8*j);});
 b.writeUInt16LE(group,data+8);b.writeUInt16LE(id,data+10);[3,5,2].forEach((v,j)=>b.writeFloatLE(v,data+80+j*4));[-2,-4,4].forEach((v,j)=>b.writeFloatLE(v,data+100+j*4));b.writeInt16LE(action,data+2560);b.writeUInt32LE(flags,data+2568);return b;
}
function script(group=50,id=1){return decodeLin(syntheticLin([...op(0x7023,2,127),...op(0x701b,0,8),...op(0x7024,group,id),...op(0x701a,7,1,0,1),...op(0x7011),...op(0x7018,0,8),...op(0x7025)]));}
const gates={allowed:true,busy:false};
test('RECT00 joins original LIN group/ID and uses absolute corners with inclusive XY/strict Z',()=>{
 const s=script(),w=new WorldInteractions(s),v=decodeRectVolumes(fixture())[0];assert.equal(v.action,3);assert.equal(v.data.length,2572);
 w.registerEvent(639,fixture(),4);const t=w.poll([-2,-4,3],gates)!;assert.equal(t.group,50);assert.equal(t.id,1);assert.equal(t.action,3);assert.equal(t.entryOffset,s.bytecodeOffset+12);assert.deepEqual(t.minimum,[-2,-4]);assert.deepEqual(t.maximum,[3,5]);assert.equal(t.centerZ,3);
 assert.ok(w.poll([3,5,3],gates));assert.equal(w.poll([3.01,5,3],gates),undefined);assert.equal(w.poll([0,0,3.21],gates),undefined);
 assert.equal(w.poll([0,0,3],{allowed:false,busy:false}),undefined);assert.equal(w.poll([0,0,3],{allowed:true,busy:true}),undefined);
 // No invented one-shot policy: source LIN state decides future activation.
 assert.equal(w.poll([0,0,3],gates),t);
});
test('native tall-volume flag extends Z while group99 remains suppressed',()=>{
 const w=new WorldInteractions(script());w.registerEvent(639,fixture({flags:1}),4);assert.ok(w.poll([0,0,999],gates));assert.equal(w.poll([0,0,1003],gates),undefined);
 const suppressed=new WorldInteractions(script(99));suppressed.registerEvent(639,fixture({group:99,flags:1}),4);assert.equal(suppressed.poll([0,0,3],gates),undefined);
});
test('nonregistering events preserve registry; invalid replacement is atomic and unrelated volumes do not invent bindings',()=>{
 const w=new WorldInteractions(script());w.registerEvent(639,fixture(),4);const old=w.bindings[0];w.registerEvent(640,fixture(),0);assert.equal(w.bindings[0],old);
 assert.throws(()=>w.registerEvent(639,fixture({id:2}),4),/Missing RECT00/);assert.equal(w.bindings[0],old);
 assert.deepEqual(new WorldInteractions(script()).registerEvent(640,fixture(),4),[]);
 const bad=fixture();bad.writeUInt32LE(0xffffffff,324+40);assert.throws(()=>decodeRectVolumes(bad),/outside record/);assert.throws(()=>decodeRectVolumes(fixture().subarray(0,100)),/outside|header/i);
});
test('702D binds the actual callback block and skips its body during scene setup',()=>{
 const file=decodeLin(syntheticLin([...op(0x702d,2,217,0,25,0,1),...op(0x701b,1,2),...op(0x7015,0),...op(0x7019,1),...op(0x7001,0,12),...op(0x700c),...op(0x7011),...op(0x7018,1,2),...op(0x7025)])),c=decodeLinInstructions(file)[0],w=new WorldInteractions(file),position:[number,number,number]=[1,0,0];
 const target=w.registerActorUse(c,position);assert.deepEqual([target.eventId,target.group,target.id],[729,25,1]);assert.equal(target.entryOffset,c.nextOffset+4);assert.equal(file.data[target.nextOffset+1],0x25);assert.equal(w.pollForUse([0,0,0],0,gates),target);
 position[0]=10;assert.equal(w.pollForUse([0,0,0],0,gates),undefined);position[0]=1;assert.equal(w.pollForUse([0,0,0],0,{allowed:true,busy:true}),undefined);
 assert.throws(()=>w.registerActorUse({...c,opcode:0x701d},position),/registration/);
});
test('native use geometry preserves front/rear and the recovered squared-distance threshold',()=>{
 assert.equal(nativeActorUseEligible([0,0,0],0,[1,0,0]),true);assert.equal(nativeActorUseEligible([0,0,0],0,[-1,0,0]),false);
 assert.equal(nativeActorUseEligible([0,0,0],0,[1.4,0,0]),true);assert.equal(nativeActorUseEligible([0,0,0],0,[1.5,0,0]),false);
 assert.equal(nativeActorUseEligible([0,0,0],Math.PI/2,[0,1,0]),true);assert.equal(nativeActorUseEligible([0,0,0],0,[1,0,2]),false);
 assert.throws(()=>nativeActorUseEligible([NaN,0,0],0,[1,0,0]),/Nonfinite/);
});
