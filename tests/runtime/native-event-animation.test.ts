import test from 'node:test';import assert from 'node:assert/strict';
import {sampleNativeEventCurve,sampleNativeEventTransform,evaluateNativeEventCamera,applyNativeEventMotionSelection} from '../../src/runtime/native-event-animation.ts';
import {NativeMotionBank,type NativeMotionChannel} from '../../src/runtime/native-motion.ts';
import type {EventCameraRecord,SceneAnimationRecord} from '../../src/runtime/scene-data.ts';
test('native curve distinguishes constant, normalized two-point and stored cubic coefficients',()=>{
 const b=new Uint8Array(1028),v=new DataView(b.buffer);v.setInt16(128,1,true);[3,4,5].forEach((n,i)=>v.setFloat32(132+128*i,n,true));assert.deepEqual(sampleNativeEventCurve(b,0,3,.7),[3,4,5]);
 v.setInt16(128,2,true);v.setFloat32(0,.25,true);v.setFloat32(4,.75,true);v.setFloat32(136,7,true);assert.equal(sampleNativeEventCurve(b,0,3,.5)[0],5,'native two-point path uses normalized time directly');
 v.setInt16(128,3,true);v.setFloat32(0,0,true);v.setFloat32(4,.5,true);v.setFloat32(8,1,true);v.setFloat32(132,0,true);v.setFloat32(136,10,true);v.setFloat32(140,20,true);assert.equal(sampleNativeEventCurve(b,0,3,.25)[0],5);
 v.setFloat32(132+384,1,true);assert.notEqual(sampleNativeEventCurve(b,0,3,.25)[0],5,'stored coefficient must affect the cubic result');
});
test('event camera preserves native+8 time, easing and five curve outputs',()=>{
 const data=new Uint8Array(2564),v=new DataView(data.buffer);data[752]=1;[8,15.2,1.7,0,.85].forEach((n,i)=>v.setFloat32(80+4*i,n,true));
 const row:EventCameraRecord={chunk:0,index:0,kind:'position',startFrame:0,endFrame:29,group:0,id:0,data};
 assert.deepEqual(sampleNativeEventTransform(data,0),[8,Math.fround(15.2),Math.fround(1.7),0,Math.fround(.85)]);
 let sample=evaluateNativeEventCamera(row,{flags:2,durationTicks:100,elapsedTicks:42})!;assert.equal(sample.time,.5);assert.equal(sample.position[0],8);
 data[2561]=1;sample=evaluateNativeEventCamera(row,{flags:2,durationTicks:100,elapsedTicks:42})!;assert.equal(sample.time,.25);assert.equal(evaluateNativeEventCamera(row,{flags:10,durationTicks:100,elapsedTicks:42}),null);
});
test('0744E0 applies five-part native motion masks, immediate restart and explicit bone adapter requirement',()=>{
 const b=Buffer.alloc(184);b.write('PSCa');b.writeInt16LE(1,6);b.writeUInt16LE(1,10);b.writeBigUInt64LE(128n,32);b.writeBigUInt64LE(160n,128);b.writeUInt16LE(0x8004,162);const bank=new NativeMotionBank(b);
 const channel:NativeMotionChannel={speed:32,flags:0,clip:0,previousClip:-1,remainingTicks:0,durationTicks:0,keyIndex:0,commands:0,frame:-1,previousFrame:-1,interpolation:0,directoryFlags:0,mergeThreshold:0,mergeLimit:0};
 const data=new Uint8Array(2704),v=new DataView(data.buffer);v.setUint32(2624,1,true);const row:SceneAnimationRecord={type:'OBJTYP_DSOCHR',chunk:0,index:0,startFrame:0,endFrame:5,group:0,id:0,name:'',data},model={flags:0,channel,bank,bankFlags:0 as const};
 const result=applyNativeEventMotionSelection(row,[model,null,null,null,null],{restart:true,boneOverrideEnabled:false,clock:{integerDelta:32,floatingDelta:32}});assert.equal(result[0].clip,0);assert.equal(channel.previousClip,0);assert.equal(channel.interpolation,1);assert.equal(channel.flags&0x20,0);assert.equal(model.flags,0x30);
 data[2672]=1;assert.throws(()=>applyNativeEventMotionSelection(row,[model,null,null,null,null],{restart:true,boneOverrideEnabled:true,clock:{integerDelta:32,floatingDelta:32}}),/bone override/);
});
