import test from 'node:test';import assert from 'node:assert/strict';
import {nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiSequenceState,type NativeAiMotionActor} from '../../src/runtime/native-ai-sequence.ts';
import {nativeAiAngleWithin,nativeWaitSequence} from '../../src/runtime/native-enemy-ai.ts';
import type {NativeMotionChannel} from '../../src/runtime/native-motion.ts';
const channel=():NativeMotionChannel=>({speed:32,flags:0,clip:0,previousClip:0,remainingTicks:5,durationTicks:32,keyIndex:1,commands:0,frame:2,previousFrame:1,interpolation:1,directoryFlags:0,mergeThreshold:0,mergeLimit:0});
const actor=():NativeAiMotionActor=>({modelFlags:0,channels:[channel()],hasClip:clip=>clip<200,linked:[null,null]});
const state=(words:Int32Array):NativeAiSequenceState=>({words,pc:0,lastOpcode:0,delay:0,initialDelay:0,timers:new Float32Array(8),timerIndex:0,variables:new Int16Array(8),propagateMotion:true});
test('Steam AI sequence retains a cue until the authored stop after a wait',()=>{
 const program=state(Int32Array.of(73,228,8,1,74,75));
 const requests:number[]=[],releases:number[]=[];
 let active:number|undefined;
 const owner={motion:()=>assert.fail('Unexpected motion request'),motionFlags:()=>0,
  retainCue(cue:number){assert.equal(active,undefined);active=cue;requests.push(cue);},
  stopRetainedCue(){assert.notEqual(active,undefined);releases.push(active!);active=undefined;}};
 assert.equal(updateNativeAiSequence(program,owner,1),false);
 assert.deepEqual(requests,[228]);assert.equal(active,228);
 for(let i=0;i<2;i++)assert.equal(updateNativeAiSequence(program,owner,1),false);
 assert.deepEqual(releases,[]);
 assert.equal(updateNativeAiSequence(program,owner,1),true);
 assert.equal(updateNativeAiSequence(program,owner,1),true);
 assert.deepEqual(releases,[228]);assert.equal(active,undefined);
 const unbound=state(Int32Array.of(73,228,75));
 assert.throws(()=>updateNativeAiSequence(unbound,{motion:owner.motion,motionFlags:owner.motionFlags},1),/retained cue owner unavailable/);
 assert.equal(unbound.pc,0);
});
test('Steam target-relative arcs cross the rear seam with native float boundaries',()=>{
 const rear=1.2217306;
 for(const heading of [rear,-rear,Math.PI,-Math.PI])assert.equal(nativeAiAngleWithin(heading,rear,-rear),true);
 assert.equal(nativeAiAngleWithin(0,rear,-rear),false);
 assert.equal(nativeAiAngleWithin(Math.PI,Math.PI,-rear),true);
 assert.equal(nativeAiAngleWithin(Math.PI,rear,Math.PI),true);
 assert.equal(nativeAiAngleWithin(-Math.PI,rear,Math.PI),false); // Native rounded subtraction crosses the end by one ULP.
 assert.equal(nativeAiAngleWithin(-2,Math.PI,-rear),true);
 assert.equal(nativeAiAngleWithin(2,Math.PI,-rear),false);
});
test('semantic motion uses class aliases, first duplicate and common fallback; explicit missing clips stay missing',()=>{
 assert.equal(nativeEnemyMotionClip(0,40),36);assert.equal(nativeEnemyMotionClip(23,41),37);assert.equal(nativeEnemyMotionClip(3,40),21);
 assert.equal(nativeEnemyMotionClip(14,17),160);assert.equal(nativeEnemyMotionClip(19,17),17);
 assert.equal(nativeEnemyMotionClip(4,2,false),153);assert.equal(nativeEnemyMotionClip(4,2,true),3);assert.throws(()=>nativeEnemyMotionClip(4,2),/query/);
 assert.equal(nativeEnemyMotionClip(2,69),65535);assert.equal(nativeEnemyMotionClip(0,999),833);assert.equal(nativeEnemyMotionClip(0,160),-1);
 assert.equal(nativeEnemyMotionClip(22,40),26);assert.throws(()=>nativeEnemyMotionClip(22,160),/tail/);
 assert.equal(nativeEnemyMotionClip(99,92),150,'reserved storage key99 does not change native default-class lookup');
});
test('02BBB0 reuse preserves live clips, restarts finished clips, propagates only native linked slots',()=>{
 const a=actor(),face=actor(),hair=actor();a.linked=[face,hair];const r={semantic:40,channel:0,loop:false,reuse:true,mergeAllowed:false,propagate:true};
 assert.equal(requestNativeAiMotion(a,r,()=>36),true);assert.equal(a.channels[0].clip,36);assert.ok(a.channels[0].flags&0x20);assert.ok(a.modelFlags&0x10);
 assert.equal(face.channels[0].clip,36);assert.equal(face.channels[0].flags&0x20,0);assert.ok(face.modelFlags&0x10);
 a.channels[0].previousClip=36;a.channels[0].keyIndex=7;face.channels[0].keyIndex=9;
 requestNativeAiMotion(a,{...r,mergeAllowed:true,loop:true},()=>36);assert.equal(a.channels[0].keyIndex,7);assert.equal(face.channels[0].keyIndex,9);assert.equal(a.modelFlags&0x10,0);assert.ok(face.modelFlags&0x10,'outer body clear is not propagated');
 a.channels[0].flags|=2;requestNativeAiMotion(a,r,()=>36);assert.equal(a.channels[0].keyIndex,0);assert.equal(face.channels[0].keyIndex,0);
 const before={...a.channels[0]};assert.equal(requestNativeAiMotion(a,r,()=>65535),false);assert.deepEqual(a.channels[0],before);
});
test('native Wait1 requests semantic motion then holds its command PC until native channel flags release it',()=>{
 const s=state(nativeWaitSequence(2)),requests:unknown[]=[],flags={value:0};const backend={motion:(r:unknown)=>requests.push(r),motionFlags:(part:number)=>{assert.equal(part,0);return flags.value;}};
 assert.equal(updateNativeAiSequence(s,backend,1),false);assert.equal(s.pc,4);assert.equal(s.lastOpcode,11);assert.deepEqual(requests,[{semantic:40,channel:0,loop:true,reuse:true,mergeAllowed:true,propagate:true}]);
 flags.value=0x22;assert.equal(updateNativeAiSequence(s,backend,1),false);assert.equal(s.pc,4,'stop-after-cycle waits for final bit1');
 flags.value=0x23;assert.equal(updateNativeAiSequence(s,backend,1),true);assert.equal(s.pc,7);assert.equal(s.lastOpcode,75);
 assert.equal(updateNativeAiSequence(s,backend,1),true);assert.equal(requests.length,1);
});
test('native sequence delay counts owner updates while float timers use normalized global time; unknown ops preserve PC',()=>{
 const s=state(new Int32Array([8,1,10,75])),backend={motion:()=>assert.fail(),motionFlags:()=>0};s.timers[0]=3;
 assert.equal(updateNativeAiSequence(s,backend,1),false);assert.equal(s.delay,2);assert.equal(s.timers[0],2.5);
 updateNativeAiSequence(s,backend,100);updateNativeAiSequence(s,backend,100);assert.equal(s.timers[0],2.5);assert.equal(s.delay,0);
 assert.equal(updateNativeAiSequence(s,backend,2),false);assert.equal(s.pc,2);assert.equal(s.timers[0],1.5);
 assert.equal(updateNativeAiSequence(s,backend,3),true);assert.equal(s.timers[0],0);
 const bad=state(new Int32Array([41,100,0]));assert.throws(()=>updateNativeAiSequence(bad,backend,1),/not recovered/);assert.equal(bad.pc,0);
});
test('class0 knockback commands consume impulse and cues once and keep the PC at landing while airborne',()=>{
 const s=state(Int32Array.of(24,50017,44,0,51,49,24,50018,75));
 const calls:(string|number)[]=[];let grounded=false;
 const owner={motion:()=>assert.fail(),motionFlags:()=>0,playCue:(id:number)=>calls.push(id),setImpulse:(arg:number)=>calls.push(arg),enableBounce:()=>calls.push('bounce'),landed:()=>grounded};
 assert.equal(updateNativeAiSequence(s,owner,1),false);assert.equal(s.pc,5);assert.equal(s.lastOpcode,49);
 assert.equal(updateNativeAiSequence(s,owner,1),false);assert.deepEqual(calls,[50017,0,'bounce']);
 grounded=true;assert.equal(updateNativeAiSequence(s,owner,1),true);assert.deepEqual(calls,[50017,0,'bounce',50018]);
 assert.equal(updateNativeAiSequence(s,owner,1),true);assert.equal(calls.length,4);
});
