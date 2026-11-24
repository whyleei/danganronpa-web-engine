import test from 'node:test';import assert from 'node:assert/strict';
import {MapCollision,PlayerController,readPlayerMovement,nativeWrapAngle,nativeAngleDifference,nativeTurn,nativeAccelerate,nativeDecelerate,nativeLocomotionStep,type PlayerMovement,type NativeMovementState,type NativeMotionVectors,type NativeLocomotionInput} from '../../src/runtime/player-controller.ts';
import {nativeBearing,nativeLength3,nativeAddVector3,nativePushLinkedActor,nativeRedirectCompanion,nativeLocomotionPostStep,type NativeLinkedMotionActor,type NativePostMoveActor,type NativeCompanionSlots} from '../../src/runtime/player-controller.ts';
const f=Math.fround;
const tuning:PlayerMovement={walkSpeed:14,walkAcceleration:1,runSpeed:22,runAcceleration:1,turnSlowdown:1,turnRate:f(.2)};
const state=(overrides:Partial<NativeMovementState>={}):NativeMovementState=>({...tuning,speed:0,targetSpeed:0,heading:0,targetHeading:0,...overrides});
const vectors=(flags=0):NativeMotionVectors=>({physicsFlags:flags,directXY:[10,20],pendingXY:[1,2]});
const nativeInput=(overrides:Partial<NativeLocomotionInput>={}):NativeLocomotionInput=>({worldFlags:0,characterId:1,buttons:0,runButtonMask:32,runTimer:0,suppressMovement:false,stickAngle:0,stickMagnitude:128,cameraHeading:f(Math.PI/2),lockedCameraHeading:0,renderHeading:0,normalizedDelta:1,...overrides});

test('native angle helper preserves inclusive pi endpoints and finite sixteen-wrap limit',()=>{
 assert.equal(nativeWrapAngle(f(Math.PI)),f(Math.PI));assert.equal(nativeWrapAngle(f(-Math.PI)),f(-Math.PI));assert.equal(nativeAngleDifference(0,f(Math.PI)),f(Math.PI));
 const huge=nativeWrapAngle(1000);assert.ok(huge>f(Math.PI),'native loop must not become unlimited atan2 normalization');assert.ok(huge>899&&huge<900);
});
test('024260 turns by native factor and does not invent epsilon snapping',()=>{
 const s=state();const result=nativeTurn(s,{targetHeading:f(Math.PI/2),normalizedDelta:1,multiplier:1,epsilon:f(.06981316953897476)});assert.equal(result.heading,f(f(Math.PI/2)*f(.2)));assert.equal(result.absoluteDifference,f(Math.PI/2));assert.equal(s.targetHeading,f(Math.PI/2));
 const tiny=state();nativeTurn(tiny,{targetHeading:.01,normalizedDelta:1,multiplier:1,epsilon:.07});assert.equal(tiny.heading,f(f(.01)*f(.2)));assert.notEqual(tiny.heading,0);
 const capped=state();nativeTurn(capped,{targetHeading:1,normalizedDelta:100,multiplier:1,epsilon:0});assert.equal(capped.heading,.5);
});
test('023970/0239D0 keep float32 response, distinct facing angle and physics output channel',()=>{
 for(const flags of[0,128]){const s=state({walkSpeed:216,walkAcceleration:.5,turnSlowdown:.25,speed:.5}),v=vectors(flags);const r=nativeAccelerate(s,v,{running:false,movementAngle:0,facingAngle:f(Math.PI),analogScale:1,speedMultiplier:1,normalizedDelta:1});
  assert.equal(r.targetSpeed,.25-2**-26);assert.equal(r.speed,.375);assert.deepEqual(r.delta,[.375,0]);assert.equal(r.channel,flags?'directXY':'pendingXY');assert.deepEqual(v.directXY,flags?[10.375,20]:[10,20]);assert.deepEqual(v.pendingXY,flags?[1,2]:[1.375,2]);}
 const negative=state({walkSpeed:216,walkAcceleration:-.5});const r=nativeAccelerate(negative,vectors(),{running:false,movementAngle:0,facingAngle:0,analogScale:1,speedMultiplier:1,normalizedDelta:1});assert.equal(r.speed,-.5+2**-25,'source only caps acceleration above one, preserving float32 conversion');
});
test('0241A0 writes pending XY even for direct-position flag and stops after storing this sample',()=>{
 const s=state({speed:f(.016),walkAcceleration:.5}),v=vectors(128),r=nativeDecelerate(s,v,{renderHeading:0,normalizedDelta:1});
 assert.equal(r.channel,'pendingXY');assert.equal(r.delta[0],f(.008));assert.equal(s.speed,0);assert.equal(s.targetSpeed,0);assert.equal(r.stopped,true);assert.deepEqual(v.directXY,[10,20]);assert.equal(v.pendingXY[0],f(1+f(.008)));
});
test('05EA20 moves along post-turn render heading, not desired direction, and chooses native camera field',()=>{
 const s=state(),v=vectors(),r=nativeLocomotionStep(s,v,nativeInput({cameraHeading:0}));assert.equal(r.kind,'accelerate');if(r.kind!=='accelerate')return;
 assert.equal(s.targetHeading,f(-Math.PI/2));assert.equal(r.renderHeading,f(f(-Math.PI/2)*f(.2)));assert.ok(r.motion.delta[0]>0&&r.motion.delta[1]<0);assert.ok(Math.abs(Math.atan2(r.motion.delta[1],r.motion.delta[0])-r.renderHeading)<1e-7);assert.equal(r.motion.targetSpeed,f(f(f(f(14/60)/60)/60)*1000));
 const locked=state();nativeLocomotionStep(locked,vectors(),nativeInput({worldFlags:0x800,cameraHeading:99,lockedCameraHeading:f(Math.PI/2)}));assert.equal(locked.targetHeading,0);
});
test('05EA20 run selection resets timer and forces analog scale; suppress path leaves motion fields alone',()=>{
 const walk=state(),run=state();const a=nativeLocomotionStep(walk,vectors(),nativeInput({stickMagnitude:32})),b=nativeLocomotionStep(run,vectors(),nativeInput({buttons:32,stickMagnitude:32}));assert.equal(a.clip,7);assert.equal(b.clip,15);assert.equal(b.runTimer,480);assert.ok(run.targetSpeed>walk.targetSpeed*6);
 const nonhuman=nativeLocomotionStep(state(),vectors(),nativeInput({characterId:4,stickMagnitude:32}));assert.equal(nonhuman.clip,15);
 const suppressed=state({speed:1}),v=vectors(),before={...suppressed};const r=nativeLocomotionStep(suppressed,v,nativeInput({suppressMovement:true,buttons:32}));assert.equal(r.kind,'suppressed');assert.equal(r.clip,15);assert.deepEqual(suppressed,before);assert.deepEqual(v,vectors());
});
test('world input blocking calls native deceleration instead of an invented instantaneous freeze',()=>{
 const s=state({speed:1,walkAcceleration:.25}),v=vectors(),r=nativeLocomotionStep(s,v,nativeInput({worldFlags:0x800000}));assert.equal(r.kind,'decelerate');assert.equal(s.speed,.75);assert.equal(v.pendingXY[0],1.75);
});
test('geometry fallback and legacy browser controller reject use before producing game state',()=>{
 assert.throws(()=>new MapCollision([]),/render-geometry movement fallback is disabled/);assert.throws(()=>new PlayerController({position:[0,0,0],heading:0,movement:tuning,collision:{} as MapCollision}),/not recovered/);
});
test('CHARACTER64 preserves native float fields without adding tuning clamps',()=>{
 const b=Buffer.alloc(72+144);b.writeBigUInt64LE(72n,24);b.writeUInt32LE(2,32);Object.values({...tuning,walkAcceleration:-.5}).forEach((value,i)=>b.writeFloatLE(value,72+72+40+i*4));const m=readPlayerMovement(b,1);assert.equal(m.walkAcceleration,-.5);assert.equal(m.turnRate,f(.2));assert.throws(()=>readPlayerMovement(b,2));assert.throws(()=>readPlayerMovement(b.subarray(0,180),1));
});
const linkedActor=(changes:Partial<NativeLinkedMotionActor>={}):NativeLinkedMotionActor=>({actorFlags:1,stateWord:0,renderPosition:[3,4,2],pendingMovement:[10,20,30],resultPosition:[99,98,97],resultFlags:0x80000090,...changes});
const postActor=(linked:NativeLinkedMotionActor|null,changes:Partial<NativePostMoveActor>={}):NativePostMoveActor=>({contactFlags:0x10,pendingMovement:[3,4,12],renderPosition:[0,0,0],renderHeading:0,linkedActor:linked,...changes});
test('native vector primitives use float32 operands, include Z length and support aliased output',()=>{
 assert.equal(nativeLength3([3,4,12]),13);assert.equal(nativeBearing([16777216,0,0],[16777217,1,0]),f(Math.PI/2));
 const left:[number,number,number]=[16777216,3,1];nativeAddVector3(left,left,[1,4,2]);assert.deepEqual(left,[16777216,7,3]);
});
test('023D00 pushes actual linked pending XY with three-dimensional magnitude and source zero fallback',()=>{
 const target=linkedActor(),self=postActor(target),r=nativePushLinkedActor(self,1,4,.5);assert.equal(r.applied,true);if(!r.applied)return;assert.equal(r.strength,6.5);assert.ok(Math.abs(r.delta[0]-3.9)<1e-6&&Math.abs(r.delta[1]-5.2)<1e-6);assert.equal(target.pendingMovement[2],30);
 const zero=linkedActor({renderPosition:[1,0,0]}),z=nativePushLinkedActor(postActor(zero,{pendingMovement:[0,0,0]}),1,4,.9);assert.equal(z.applied,true);if(z.applied)assert.equal(z.strength,f(.05));assert.equal(zero.pendingMovement[0],f(10+f(.05)));
});
test('023D00 respects contact flags, linked pointer absence and both actor flag masks',()=>{
 const target=linkedActor({actorFlags:5}),before=[...target.pendingMovement];assert.equal(nativePushLinkedActor(postActor(target),1,4,.9).applied,false);assert.deepEqual(target.pendingMovement,before);
 assert.equal(nativePushLinkedActor(postActor(target,{contactFlags:0}),1,0,.9).applied,false);assert.equal(nativePushLinkedActor(postActor(null),1,0,.9).applied,false);assert.deepEqual(target.pendingMovement,before);
});
test('063000 selects lateral side from returned angle difference, not sign of render heading',()=>{
 const target=linkedActor({renderPosition:[2,0,3]}),self=postActor(target,{renderHeading:-.5}),updates=nativeRedirectCompanion(self,[null,target]);assert.equal(updates.length,1);assert.equal(updates[0].slot,1);assert.ok(updates[0].angle>0);assert.ok(target.resultPosition[0]>2&&target.resultPosition[1]>0);assert.equal(target.resultPosition[2],3);assert.equal(target.resultFlags,0x800000a0);
 const other=linkedActor({renderPosition:[2,0,3]});const reversed=nativeRedirectCompanion(postActor(other,{renderHeading:.5}),[other,null]);assert.ok(reversed[0].angle<0);assert.ok(other.resultPosition[1]<0);
});
test('063000 preserves pointer identity, tests actor state mask and processes both slots without deduplication',()=>{
 const target=linkedActor({stateWord:2}),sameValues=linkedActor({stateWord:2});assert.equal(nativeRedirectCompanion(postActor(target),[sameValues,null]).length,0);
 const both=nativeRedirectCompanion(postActor(target),[target,target]);assert.equal(both.length,2);assert.deepEqual(both.map(r=>r.slot),[0,1]);assert.deepEqual(both[0].resultPosition,both[1].resultPosition);
 target.stateWord=4;const before=[...target.resultPosition];assert.equal(nativeRedirectCompanion(postActor(target),[target,null]).length,0);assert.deepEqual(target.resultPosition,before);
});
test('05EA20 post-kernel calls retain native masks/scales and reject missing world slots before mutation',()=>{
 const first=linkedActor(),firstResult=nativeLocomotionPostStep(postActor(first),[first,null]);assert.equal(firstResult.firstPush.applied,true);if(firstResult.firstPush.applied)assert.equal(firstResult.firstPush.strength,f(13*f(.9)));assert.equal(firstResult.companionUpdates.length,1);assert.equal(firstResult.secondPush.applied,false);
 const second=linkedActor({actorFlags:4}),secondResult=nativeLocomotionPostStep(postActor(second),[null,null]);assert.equal(secondResult.firstPush.applied,false);assert.equal(secondResult.secondPush.applied,true);if(secondResult.secondPush.applied)assert.equal(secondResult.secondPush.strength,6.5);
 const untouched=linkedActor(),before=[...untouched.pendingMovement];assert.throws(()=>nativeLocomotionPostStep(postActor(untouched),[undefined,null] as unknown as NativeCompanionSlots),/two explicit/);assert.deepEqual(untouched.pendingMovement,before);
});
