import test from 'node:test';import assert from 'node:assert/strict';
import {refreshNativeActorBounds,type NativeActorBoundsBindings,type NativeHitShape} from '../../src/runtime/native-actor-bounds.ts';
import {worldActor,floorBody} from '../fixtures/native-collision.ts';
test('default collision capsule uses shared model position and native unrotated radius',()=>{
 const actor=worldActor(1,floorBody({height:2,below:-.2,halfX:.7,halfY:.3})),out={count:0,ends:new Float32Array(6),radii:new Float32Array(1)};actor.model!.position=[1,2,3];
 refreshNativeActorBounds(actor,{shapes:()=>[],volumes:()=>out,evaluatePose:()=>{throw Error('unused');},bonePosition:()=>{throw Error('unused');}});
 assert.equal(out.count,1);assert.equal(out.radii[0],Math.fround(.7));assert.deepEqual([...out.ends],[1,2,Math.fround(2.8),1,2,5]);
});
test('shape endpoints distinguish body-local translation from world bone position',()=>{
 const actor=worldActor(1),out={count:0,ends:new Float32Array(6),radii:new Float32Array(1)},shapes:NativeHitShape[]=[{boneA:-1,boneB:31,localA:[1,2,3],localB:[9,9,9],radius:.2}];let poses=0;
 const bindings:NativeActorBoundsBindings={shapes:()=>shapes,volumes:()=>out,evaluatePose:m=>{poses++;m.flags|=0x1000;},bonePosition:(m,b,to,at)=>{assert.equal(m,actor.model);assert.equal(b,31);to.set([7,8,9],at);}};
 refreshNativeActorBounds(actor,bindings);assert.equal(poses,1);assert.deepEqual([...out.ends],[6,7,3,7,8,9]);refreshNativeActorBounds(actor,bindings);assert.equal(poses,1);
});
