import test from 'node:test';import assert from 'node:assert/strict';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativeBodyFloorProbe} from '../../src/runtime/native-body-floor.ts';
import {NativeBodySolver,nativePhysicsBootConfiguration,type NativeBody} from '../../src/runtime/native-body-solver.ts';
import {nativeBodyMovementView} from '../../src/runtime/native-body-movement.ts';
import {nativeAccelerate} from '../../src/runtime/player-controller.ts';
import {collisionFixture,square,floorBody} from '../fixtures/native-collision.ts';
const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
const body=(overrides:Partial<NativeBody>={}):NativeBody=>({...floorBody(),pendingMovement:[0,0,0],contact:null,polygon:-1,smoothedZ:0,verticalVelocity:0,gravity:.01,slopeLimit:60,maxDrop:10,floorMask:0,andFloorMask:0,floorSurface:0,andFloorSurface:0,support:null,...overrides});
const solver=(faces=[square(0)])=>new NativeBodySolver(new NativeBodyFloorProbe(new NativeMapCollision(collisionFixture(faces),1000),0),nativePhysicsBootConfiguration());
const close=(a:number,b:number,t=1e-5)=>assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);
test('native owner commits pending motion after floor query, lands, and consumes all movement',()=>{
 const b=body({pendingMovement:[1,0,0]}),engine=solver();assert.equal(engine.advance(b,[b],clock),0x200b);assert.deepEqual(b.position,[6,5,0]);assert.equal(b.polygon,0);assert.deepEqual(b.pendingMovement,[0,0,0]);
 assert.equal(engine.advance(b,[b],clock),9);
});
test('native airborne gravity integrates float delta and lands using retained native ground',()=>{
 const b=body({flags:0,position:[5,5,1],verticalVelocity:0,gravity:.01}),engine=solver();engine.advance(b,[b],clock);close(b.position[2],.92);close(b.verticalVelocity,-.04);assert.equal(b.contactFlags,0x1000);
 for(let i=0;i<10&&!(b.contactFlags&1);i++)engine.advance(b,[b],clock);assert.equal(b.position[2],0);assert.equal(b.verticalVelocity,0);assert.ok(b.contactFlags&2);
});
test('native body exclusion flag80 leaves position and pending motion untouched',()=>{
 const b=body({flags:0x80,pendingMovement:[1,2,3],contactFlags:0x1234});assert.equal(solver().advance(b,[b],clock),0x1234);assert.deepEqual(b.pendingMovement,[1,2,3]);assert.deepEqual(b.position,[5,5,0]);
});
test('native directional contact reaches shared body and uses original push strength',()=>{
 const b=body({pendingMovement:[1,0,0]}),o=body({position:[6,5,0]}),engine=solver();engine.advance(b,[b,o],clock);assert.equal(b.contact,o);assert.equal(b.position[0],5);assert.ok(b.contactFlags&0x10);assert.equal(o.pendingMovement[0],Math.fround(.03));
});
test('max-drop failure blocks XY and does not replace missing floor by an artificial plane',()=>{
 const b=body({pendingMovement:[1,0,0],groundHeight:20,maxDrop:1});solver().advance(b,[b],clock);assert.equal(b.position[0],5);assert.ok(b.contactFlags&0x404);assert.equal(b.groundHeight,20);
});
test('native step ascent follows grounded gate and writes floor metadata',()=>{
 const engine=solver([square(.2,5.4,0,10,10),square(0)]),b=body({pendingMovement:[1,0,0],contactFlags:1});engine.advance(b,[b],clock);close(b.position[0],6);close(b.groundHeight,.2);assert.equal(b.polygon,0);assert.ok(!(b.contactFlags&4));
});
test('large move subdivisions retain native per-step floor commits',()=>{
 const bytes=collisionFixture([square(0,0,0,100,100)]),dv=new DataView(bytes.buffer);dv.setFloat32(Number(dv.getBigUint64(48,true)),100,true);
 const engine=new NativeBodySolver(new NativeBodyFloorProbe(new NativeMapCollision(bytes,1000),0),nativePhysicsBootConfiguration()),b=body({flags:0x201,pendingMovement:[30,0,0]});engine.advance(b,[b],clock);assert.equal(b.position[0],35);assert.deepEqual(b.pendingMovement,[0,0,0]);
});
test('moving vertices rebind the body floor and polygon edges constrain blocked movement',()=>{
 const engine=solver([{...square(0),vertexFlag:1}]),b=body({polygon:0});for(let i=0;i<4;i++){const p=engine.probe.map.vertices[i];engine.probe.map.vertices[i]=[p[0],p[1],2];}
 engine.advance(b,[b],clock);assert.equal(b.groundHeight,2);assert.equal(b.position[2],2);
 const e=solver([square(2,5.4,0,10,10),square(0)]),c=body({flags:5,contactFlags:1,pendingMovement:[1,0,0]});e.advance(c,[c],clock);assert.equal(c.position[0],5);assert.ok(c.contactFlags&4);assert.deepEqual(c.pendingMovement,[0,0,0]);
});
test('native smoothing preserves physical Z in the history field and publishes the smoothed Z',()=>{
 const b=body({flags:0x401,position:[5,5,0],smoothedZ:Math.fround(.2),groundHeight:Math.fround(.2),contactFlags:1}),e=solver();e.advance(b,[b],clock);assert.equal(b.smoothedZ,Math.fround(.2));close(b.position[2],.06);assert.ok(b.contactFlags&0x4000);
});
test('locomotion and body solver share displacement through a persistent movement view',()=>{
 const b=body(),view=nativeBodyMovementView(b),movement={walkSpeed:180,walkAcceleration:1,runSpeed:300,runAcceleration:1,turnSlowdown:1,turnRate:1,speed:0,targetSpeed:0,heading:0,targetHeading:0};
 nativeAccelerate(movement,view,{running:false,movementAngle:0,facingAngle:0,analogScale:1,speedMultiplier:1,normalizedDelta:1});assert.equal(b.position[0],5);assert.ok(b.pendingMovement[0]>0);const displacement=b.pendingMovement[0];solver().advance(b,[b],clock);assert.equal(b.position[0],Math.fround(5+displacement));assert.equal(view.pendingXY[0],0);
 b.flags|=0x80;view.directXY[0]=7;assert.equal(b.position[0],7);assert.equal(view.physicsFlags,b.flags);
});
test('upward movement validates clearance, rejecting a ceiling before changing physical Z',()=>{
 const ceiling={...square(2),points:[...square(2).points].reverse(),flags:0x500},e=solver([square(3),ceiling,square(0)]),b=body({pendingMovement:[0,0,2],verticalVelocity:1});e.advance(b,[b],clock);assert.equal(b.position[2],0);assert.equal(b.verticalVelocity,0);assert.ok(b.contactFlags&0x800);assert.ok(b.contactFlags&8);
});
test('clear ledge recovery clears flag100 without translating or snapping a grounded body',()=>{
 const b=body({flags:0x101});solver().advance(b,[b],clock);assert.equal(b.flags,1);assert.deepEqual(b.position,[5,5,0]);
});
