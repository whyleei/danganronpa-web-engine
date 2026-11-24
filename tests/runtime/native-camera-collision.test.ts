import test from 'node:test';import assert from 'node:assert/strict';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativeCameraWorldCollision,nativeCameraActorContains,nativeCameraDirections,findNativeCameraWorldActor} from '../../src/runtime/native-camera-collision.ts';
import {advanceNativeCamera,type NativeCameraState} from '../../src/runtime/native-camera.ts';
import {collisionFixture,square,worldActor} from '../fixtures/native-collision.ts';
const empty=()=>({slots:[null],count:0});
const input={height:1,step:.05,ignoreMask:0x08400000,required:-1,excluded:-32769,start:.1,below:100,above:-.125};
const close=(a:number,b:number,t=1e-5)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('camera actor box uses native exact headings, model height and strict boundaries',()=>{
 const a=worldActor(1);a.physics!.halfX=2;a.physics!.halfY=1;a.model!.height=2;a.model!.scaleZ=2;
 assert.equal(nativeCameraActorContains(a,[6.5,5,.5],0,true),false);a.physics!.heading=.01;assert.equal(nativeCameraActorContains(a,[6.5,5,.5],0,true),true);
 assert.equal(nativeCameraActorContains(a,[7,5,.5],0,true),false);assert.equal(nativeCameraActorContains(a,[5,5,4],0,true),false);assert.equal(nativeCameraActorContains(a,[5,5,4],0,false),true);
});
test('radial correction keeps clear floor target and displaces a target next to a ledge',()=>{
 const c=new NativeCameraWorldCollision(new NativeMapCollision(collisionFixture([square(0)]),1000),empty(),nativeCameraDirections(0)),p=new Float32Array([1,5,2,5,5,1,0,0,1,4]);
 c.first(p);assert.equal(p[3],5);assert.equal(p[4],5);p[3]=.1;const effect=c.first(p);assert.ok(effect>0);assert.ok(p[3]>.1);assert.ok(p[3]<.66);
});
test('segment stops at native actor clearance and at missing map floor',()=>{
 const a=worldActor(1);a.model!.position=[3,5,0];a.physics!.position=[3,5,0];a.model!.height=2;
 const c=new NativeCameraWorldCollision(new NativeMapCollision(collisionFixture([square(0)]),1000),{slots:[a,null],count:1},nativeCameraDirections(0));
 const hit=c.segment([5,5,1],[1,5,1],input);assert.ok(hit>1&&hit<1.3);
 c.candidates.slots[0]=null;c.candidates.slots[1]=null;close(c.segment([5,5,1],[1,5,1],input),4);assert.ok(c.segment([5,5,1],[15,5,1],input)<5.1);
});
test('special slot1 branch requires the recovered020F60 adapter and propagates its arguments',()=>{
 const a=worldActor(1),map=new NativeMapCollision(collisionFixture([square(0)]),1000),c=new NativeCameraWorldCollision(map,{slots:[null,a],count:0},nativeCameraDirections(0));
 assert.throws(()=>c.segment([5,5,1],[1,5,1],input),/020F60/);
 let called=false;c.queries.pointCollision=(actor,p,required,excluded,pad,height)=>{called=true;assert.equal(actor,a);assert.equal(required,-1);assert.equal(excluded,-32769);assert.equal(pad,Math.fround(.4));assert.equal(height,true);assert.equal(p[2],1);return true;};close(c.segment([5,5,1],[1,5,1],input),.1);assert.ok(called);
});
test('both world collision passes connect to0224B0 without a zero-effect adapter',()=>{
 const c=new NativeCameraWorldCollision(new NativeMapCollision(collisionFixture([square(0)]),1000),empty(),nativeCameraDirections(0)),p=()=>new Float32Array([1,5,1,5,5,1,0,0,1,4]),state:NativeCameraState={current:p(),goal:p(),resolved:p(),output:p(),smoothingScale:1,inertia:0,skipFirstCollision:false,skipSecondCollision:false,resetCount:1,forceReset:false,previousCorrection:0};
 advanceNativeCamera(state,1,c);close(state.output[9],4);assert.equal(state.output[3],5);
 state.goal[3]=10;advanceNativeCamera(state,1,c);assert.ok(state.output.every(Number.isFinite));assert.ok(state.output[9]<=state.goal[9]);
});
test('segment base/follow-up queries use actual Z rather than world no-floor sentinel',()=>{
 const ceiling={...square(2),points:[...square(2).points].reverse(),flags:0x500,mask:8},map=new NativeMapCollision(collisionFixture([{...square(3),mask:8},ceiling,square(0)]),1000),a=worldActor(1),heights:number[]=[],c=new NativeCameraWorldCollision(map,{slots:[null,a],count:0},nativeCameraDirections(0),{pointCollision:(_a,p)=>{heights.push(p[2]);return false;}});
 c.segment([1,5,1],[5,5,101],{...input,step:1,ignoreMask:8,above:10});assert.deepEqual(heights,[26,4,4,4]);
});
test('native second collision pass retains correction factor and shortens occluded distance',()=>{
 const a=worldActor(1);a.model!.position=[3,5,0];a.model!.height=2;const c=new NativeCameraWorldCollision(new NativeMapCollision(collisionFixture([square(0)]),1000),{slots:[a,null],count:1},nativeCameraDirections(0)),p=new Float32Array([1,5,1,5,5,1,0,0,1,4]);
 const effect=c.second(p);assert.ok(effect>0&&effect<1);assert.ok(p[9]>=.4&&p[9]<4);
});
test('020F60 uses the world list, ignores self, preserves filter order and its centered Z box',()=>{
 const own=worldActor(1),a=worldActor(2),b=worldActor(3);own.flags=1;a.flags=1;b.flags=1;a.model!.height=2;b.model!.height=2;
 assert.equal(findNativeCameraWorldActor([own,a,b],own,[5,5,-.5],-1,-32769,0,true),a);assert.equal(nativeCameraActorContains(a,[5,5,-.5],0,true),false);
 a.flags8=0x8000;assert.equal(findNativeCameraWorldActor([own,a,b],own,[5,5,0],-1,-32769,0,true),b);a.flags8=1;a.physics!.flags=0x2000;own.physics!.flags=0x2000;assert.equal(findNativeCameraWorldActor([own,a,b],own,[5,5,0],-1,-32769,0,true),b);
});
