import test from'node:test';import assert from'node:assert/strict';import{BncAnimation,MotionPlayer,nativePoseMatrix}from'../../src/runtime/bnc-animation.ts';import{decodeBnmMap}from'../../src/runtime/bnm-map.ts';
import {NativeActorChannel,NativeActorModel} from '../../src/runtime/native-actor-pool.ts';
import {NativeModelPose} from '../../src/runtime/native-model-pose.ts';
export function motionFixture(){const b=Buffer.alloc(1024),q=(o:number,n:number)=>b.writeBigUInt64LE(BigInt(n),o);b.write('PSCa');b[4]=2;b[6]=1;b.writeUInt16LE(2,10);q(128,128);q(152,48);q(48,512);q(56,576);q(32,640);q(640,672);
 for(let i=0;i<2;i++){q(176+48*i+40,384+i*32);for(let frame=0;frame<2;frame++){b.writeInt32LE(i*2+frame,384+i*32+frame*8);b.writeInt32LE(-1,388+i*32+frame*8);b.writeFloatLE(i*2+frame,512+(i*2+frame)*16);b.writeFloatLE(1,524+(i*2+frame)*16);}}
 q(176+32,144);b.writeInt16LE(1,144);b.writeInt16LE(-1,146);b.writeInt16LE(0,672);b.writeUInt16LE(1,674);b.writeInt16LE(1,696);b.writeUInt16LE(0x8001,698);return b;}
test('motion follows native key references and parent pose, advances by stored durations',()=>{const a=new BncAnimation(motionFixture());assert.equal(a.pose(0)[1][12],2);assert.equal(a.pose(1)[1][12],4);const p=new MotionPlayer(a,0);p.advance(31);assert.equal(p.frame,0);p.advance(1);assert.equal(p.frame,1);p.paused=true;p.advance(100);assert.equal(p.frame,1);p.paused=false;p.advance(32);assert.equal(p.frame,0);assert.equal(p.loops,1);assert.throws(()=>a.pose(2));assert.throws(()=>a.clip(1));});
test('reusable pose output preserves hierarchy values and never shares actor-owned matrices',()=>{
 const animation=new BncAnimation(motionFixture()),a=animation.createPoseBuffer(),b=animation.createPoseBuffer(),refs=a.slice();
 assert.equal(animation.poseInto(0,a),a);assert.equal(a[0][12],0);assert.equal(a[1][12],2);animation.poseInto(1,b);assert.equal(b[0][12],1);assert.equal(b[1][12],4);assert.equal(a[1][12],2);
 animation.poseInto(1,a);for(let i=0;i<a.length;i++)assert.equal(a[i],refs[i]);assert.equal(a[1][12],4);
 const first=animation.pose(0),second=animation.pose(1);assert.notEqual(first,second);assert.notEqual(first[0],second[0]);assert.equal(first[1][12],2);
 const overlap=[new Float32Array(16),new Float32Array(16)];overlap[1]=overlap[0];assert.throws(()=>animation.poseInto(0,overlap),/Overlapping/);
 const changed=animation.createPoseBuffer();animation.poseInto(0,changed);changed[1]=changed[0];assert.throws(()=>animation.poseInto(1,changed),/Overlapping/);
});
test('native quaternion path preserves translation and expected quarter rotation',()=>{const m=nativePoseMatrix(2,3,4,1,0,0,Math.PI/2);assert.ok(Math.abs(m[0])<1e-6);assert.ok(Math.abs(m[1]-1)<1e-6);assert.equal(m[12],2);assert.equal(m[13],3);assert.equal(m[14],4);});
test('canonical frame selection writes one joint pool pose shared by bounds, attachment and skin',()=>{
 const source=motionFixture();
 source[4]=3;
 source.writeBigUInt64LE(432n,40);
 source.writeInt16LE(0,432);source.writeInt16LE(2,434);source.writeInt16LE(-1,436);
 const jointLinks=Int16Array.of(1,2,0x7fff,4,5,0x7fff,-1);
 const joints=new Uint8Array(jointLinks.length*208);
 const pose=new NativeModelPose({joints,jointLinks,modelBusy:Uint8Array.of(1,1)});
 const parent=new NativeActorModel(0),child=new NativeActorModel(1);
 for(const model of [parent,child]){
  model.psca=source;model.flags=0x10;model.word(212,model.poolIndex*3);
  model.float(120,1);model.float(124,1);
 }
 parent.heading=-Math.fround(Math.PI/2);
 parent.position[0]=10;
 child.parent=parent;child.word(224,1);child.position[0]=1;
 const channel=new NativeActorChannel(0);channel.initialize();channel.frame=1;parent.channels[0]=channel;
 const tick={integerDelta:32,floatingDelta:32,normalizedDelta:1};
 pose.evaluate(parent,tick);pose.evaluate(parent,tick);
 const endpoint=new Float32Array(3),palette=new Float32Array(16);
 pose.bonePosition(parent,1,endpoint,0);pose.renderPalette(parent,[1],palette);
 assert.deepEqual([...endpoint],[14,0,0]);assert.equal(palette[12],endpoint[0]);
 assert.equal(new DataView(joints.buffer).getFloat32(208+144+48,true),14);
 pose.evaluate(child,tick);pose.renderPalette(child,[0],palette);
 assert.equal(palette[12],15);
 assert.deepEqual(pose.counts,{evaluations:2,bounds:1,attachments:1,renderModels:0,palettes:2});
 parent.flags&=~0x1000;channel.frame=0;channel.interpolation=.5;
 pose.evaluate(parent,tick);pose.bonePosition(parent,1,endpoint,0);
 assert.deepEqual([...endpoint],[13,0,0]);
 assert.equal(channel.interpolation,0);
 const upper=new NativeActorChannel(1);upper.initialize();upper.frame=1;parent.channels[1]=upper;
 pose.setMotionChannel(parent,0,1);
 assert.equal(joints[2],1);
 assert.equal(joints[208+2],1);
 assert.equal(joints[416+2],0,'model root keeps its channel');
 assert.equal(joints[624+2],0,'other actor keeps its channel');
 pose.bonePosition(parent,1,endpoint,0);
 assert.deepEqual([...endpoint],[13,0,0],'a published matrix survives a channel assignment');
 parent.flags=(parent.flags&~0x1000)|0x10;
 pose.evaluate(parent,tick);pose.renderPalette(parent,[1],palette);
 assert.equal(palette[12],14);
});
function mapFixture(){const b=Buffer.alloc(1024),q=(o:number,n:number)=>b.writeBigUInt64LE(BigInt(n),o);b.write('PSM9');q(16,144);q(24,224);q(32,288);q(40,320);q(96,752);q(128,400);b.writeUInt32LE(1,752);b.writeFloatLE(1,764);b.writeUInt32LE(4,144);for(let i=0;i<4;i++){b.writeFloatLE(i%2,148+i*16);b.writeFloatLE(i>>1,152+i*16);}b.writeUInt32LE(1,224);for(let i=0;i<4;i++)b.writeUInt32LE(i,228+i*4);b.writeUInt16LE(4,244);b.writeUInt16LE(4,288);b.fill(128,290,302);b.writeUInt32LE(1,320);for(let i=0;i<8;i++)b.writeFloatLE(i%2,324+i*4);b.write('Lwall.tga',400);return b;}
test('PSM9 preserves source positions, primary texture binding and quad topology',()=>{const m=decodeBnmMap(mapFixture()),[slot,g]=m.primitives[0];assert.equal(slot,0);assert.deepEqual(m.names,['wall.btx']);assert.deepEqual([...g.indices],[0,1,2,2,3,0]);assert.equal(g.positions.length,12);assert.equal(g.colors![0],1);assert.equal(g.uvs!.length,8);});
test('PSM9 rejects foreign versions and out-of-range topology',()=>{const b=mapFixture();b.write('PSM8');assert.throws(()=>decodeBnmMap(b));const c=mapFixture();c.writeUInt32LE(100,228);assert.throws(()=>decodeBnmMap(c),/face index/);});
test('PSM9 native packets classify depth, blend and sidedness with repeated layers',()=>{
 const b=mapFixture();
 b.writeInt16LE(-1,250);
 b.writeInt16LE(-1,252);
 b.writeUInt16LE(5,244);
 assert.deepEqual(decodeBnmMap(b,true).packets.map(({pass,twoSided})=>[pass,twoSided]),[[0,true]]);
 b[359]=0x20;
 assert.deepEqual(decodeBnmMap(b,true).packets.map(({pass,twoSided})=>[pass,twoSided]),[[2,true]]);
 b.writeInt16LE(0,250);
 const layered=decodeBnmMap(b,true);
 assert.equal(layered.unsupported,undefined);
 assert.equal(layered.packets.length,1);
 assert.equal(layered.packets[0].geometry.indices.length,12);
});
test('PSM9 faces sharing a texture retain distinct fog states from the native descriptor bits',()=>{
 const b=mapFixture();
 b.writeBigUInt64LE(640n,24);b.writeUInt32LE(2,640);
 b.copy(b,644,228,272);b.copy(b,688,228,272);
 for(const at of [644,688]){b.writeInt16LE(-1,at+22);b.writeInt16LE(-1,at+24);}
 b.writeUInt16LE(0xa004,688+16);
 const map=decodeBnmMap(b,true);
 assert.equal(map.unsupported,undefined);
 assert.deepEqual(map.packets.map(p=>[p.slot,p.fogged,p.geometry.indices.length]),[[0,true,6],[0,false,6]]);
});
