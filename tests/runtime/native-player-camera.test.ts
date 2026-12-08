import test from 'node:test';import assert from 'node:assert/strict';import {createNativePlayerFixture} from '../fixtures/native-player.ts';import {collisionFixture,square} from '../fixtures/native-collision.ts';import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES,initializeNativePlayerDirections} from '../../src/runtime/native-player-state.ts';import {NativePlayerCamera,initializeNativeCameraStaticState} from '../../src/runtime/native-player-camera.ts';import {NativeCameraInput,type NativeCameraMouse} from '../../src/runtime/native-camera-input.ts';
import {NativePlayerAiming} from '../../src/runtime/native-player-aiming.ts';
import {NativeBodyFloorProbe} from '../../src/runtime/native-body-floor.ts';
import {NativeBodySolver,nativePhysicsBootConfiguration} from '../../src/runtime/native-body-solver.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';
import {prepareNativeCameraFacing} from '../../src/runtime/native-model-pose.ts';
import {nativeDegreesToRadians} from '../../src/runtime/native-camera.ts';
async function setup(){const x=createNativePlayerFixture(),actor=(await x.factory.createCharacter(1))!,g=new NativePlayerStartupGlobals(new Uint8Array(x.game.bytes.buffer),new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),map=new NativeMapCollision(collisionFixture([square(0,-100,-100,100,100)]),1000),mouse:NativeCameraMouse={frame:0,sampledFrame:0,x:0,y:0,width:0,height:0,sensitivity:0,captured:false},input=new NativeCameraInput(g,()=>3,mouse,null);x.players.player=actor;actor.physics!.flags|=0x8000;for(const [a,n]of [[0x7ebbd0,-10],[0x7ebbd4,1.4],[0x7ebbd8,.4],[0x7ebbdc,1.35],[0x7ebbe0,1],[0x7ebbe4,-50],[0x7ebbe8,70],[0x7ebbec,.85]])g.float(a,n);initializeNativePlayerDirections(g,0);initializeNativeCameraStaticState(g);g.byte(0x2e5528,1);const camera=new NativePlayerCamera(g,x.players,()=>g.readDword(0x7ebba0),()=>x.pool.lifecycle.ordered(),()=>map,()=>0,input);return {...x,g,map,actor,input,mouse,camera};}
test('060F80 borrows all four byte histories, preserves staging-eye values and consumes real collision',async()=>{const x=await setup();[1,2,3,4,5,6].forEach((n,i)=>x.g.float(0x802cc4+4*i,n));[7,8,9].forEach((n,i)=>x.g.float(0x2e44c8+4*i,n));const count=x.pool.lifecycle.size;x.camera.initialize(.75);assert.equal(x.g.cameraActor,x.actor);assert.equal(x.camera.initializations,1);assert.equal(x.camera.updates,1);assert.equal(x.camera.state.resetCount,2);assert.deepEqual([...x.camera.state.current.slice(0,3)],[7,8,9]);assert.equal(x.camera.state.current[6],.75);assert.equal(x.g.readFloat(0x802cb0),Math.fround(.05));assert.ok([...x.camera.state.output].every(Number.isFinite));assert.equal(x.g.readFloat(0x802cc4),x.camera.state.output[0]);x.camera.state.goal[3]=99;assert.equal(x.g.external.getFloat32(0x2e4424-0x2e43d8,true),99);assert.equal(x.pool.lifecycle.size,count);});
test('05BF00 nonzero right-stick rotation uses shared sensitivity, work modifier and normalized clock',async()=>{const x=await setup();x.camera.initialize(.75);x.g.float(0x803524,0);x.g.float(0x803528,32);x.g.float(0x7b9304,1);x.g.float(0x7b9308,1);x.g.float(0x802ca4,1);x.actor.workView.setFloat32(88,1,true);const before=x.g.readFloat(0x2e44ec);x.camera.update();assert.ok(x.g.readFloat(0x2e44ec)<before);assert.equal(x.camera.updates,2);assert.equal(x.g.readFloat(0x2e4490),Math.fround(.4));});
test('040190 missing live controller virtual is a failure, while040230 reuses a selected common actor',async()=>{const x=await setup();const other=x.pool.allocate(9)!;[8,7,0].forEach((n,i)=>other.model!.position[i]=n);other.flags|=8;x.players.controllers[0]={actor:other,dispose:()=>{throw Error('not called');},releaseActor:()=>{throw Error('not called');},cameraEnabled:true};assert.throws(()=>x.camera.initialize(.5),/virtual80/);assert.equal(x.camera.initializations,0);x.players.controllers[0]!.cameraEnabled=false;x.players.selectedController=0;x.camera.initialize(.5);assert.equal(x.camera.initializations,1);assert.ok(x.camera.trace.includes('0583C0-selected-controller'));assert.equal(x.g.cameraActor,x.actor);assert.equal(x.camera.state.goal[5],Math.fround(1.35));});
test('flag500 uses the actual chaser model heading and preserves canonical actor identity',async()=>{const x=await setup(),chaser=x.pool.allocate(9)!;chaser.model!.heading=-1.25;[6,6,0].forEach((n,i)=>chaser.model!.position[i]=n);x.players.chasers[0]=chaser;x.game.flags[500>>>5]|=1<<(500&31);x.camera.initialize(.5);assert.equal(x.g.cameraActor,chaser);assert.equal(x.g.readFloat(0x2e44ec),-1.25);assert.equal(x.g.readFloat(0x2e4490),Math.fround(.1));});
test('a missing collision owner never produces a completed camera initialization',async()=>{const x=await setup(),camera=new NativePlayerCamera(x.g,x.players,()=>0,()=>x.pool.lifecycle.ordered(),()=>null,()=>0,x.input);assert.throws(()=>camera.initialize(0),/collision unavailable/);assert.equal(camera.initializations,0);assert.equal(camera.updates,0);});

test('knockdown camera reads canonical part 3 for mode 11 and restores tracking linearly in mode 12',async()=>{
 const {camera,actor,g}=await setup();
 camera.initialize(.5);
 const model=actor.model!,z=model.position[2],boneZ=z+.2;
 g.dword(0x2e4504,11);g.dword(0x2e4510,32);g.dword(0x2e4514,64);
 assert.throws(()=>camera.update(),/canonical pose unavailable/);
 camera.update(undefined,{bonePosition(source,part,out,at){
  assert.equal(source,model);assert.equal(part,3);out[at+2]=boneZ;
 }});
 assert.ok(Math.abs(camera.state.goal[5]-(z+1.35+(.5-1.35)*.75))<1e-6);
 assert.equal(camera.state.goal[7],nativeDegreesToRadians(-25));
 assert.equal(camera.state.skipFirstCollision,false);
 assert.equal(camera.state.skipSecondCollision,false);
 g.dword(0x2e4504,12);
 camera.update();
 assert.ok(Math.abs(camera.state.goal[5]-(z+.825))<1e-6);
 assert.ok(Math.abs(camera.state.goal[7]-nativeDegreesToRadians(-17.5))<1e-6);
 assert.equal(g.cameraActor,actor);
});
test('115C20 unchanged mouse serial and controller modes preserve existing analog values',async()=>{const x=await setup();x.g.float(0x803528,41);const input=new NativeCameraInput(x.g,()=>0,x.mouse,null);input.poll();assert.equal(x.g.readFloat(0x803528),41);x.mouse.frame=1;x.input.poll();assert.equal(x.mouse.sampledFrame,0);assert.equal(x.g.readFloat(0x803528),41);assert.throws(()=>input.poll(),/recenter/);assert.equal(x.mouse.sampledFrame,0);});
test('115C20 new mouse serial computes native center-relative values and capture zeroes magnitude after recenter',async()=>{const x=await setup(),calls:number[][]=[];Object.assign(x.mouse,{frame:1,sampledFrame:0,x:110,y:50,width:200,height:100,sensitivity:5,captured:false});const input=new NativeCameraInput(x.g,()=>0,x.mouse,(a,b)=>calls.push([a,b]));input.poll();assert.equal(x.g.readFloat(0x803528),128);assert.deepEqual(calls,[[100,50]]);input.poll();assert.equal(calls.length,1);x.mouse.frame=2;x.mouse.captured=true;input.poll();assert.equal(x.g.readFloat(0x803528),0);assert.equal(calls.length,2);});

test('05A870 resumes the directed view when the native mouse override expires',async()=>{
 const x=await setup(),f=Math.fround;
 x.actor.flags|=8;
 x.players.controllers[0]={actor:x.actor,dispose:()=>{throw Error('not called');},releaseActor:()=>{throw Error('not called');},
  cameraEnabled:true,cameraActor:()=>x.actor};
 x.g.byte(0x7b931a,1);x.g.float(0x803528,1);
 const camera=new NativePlayerCamera(x.g,x.players,()=>0,()=>x.pool.lifecycle.ordered(),()=>x.map,()=>2,x.input);
 camera.initialize(.5);
 assert.equal(x.g.readWord(0x317e10),60);
 x.g.float(0x803528,0);camera.update();
 assert.equal(x.g.readWord(0x317e10),59);
 const p=x.actor.model!.position;
 x.g.controllerFocus={point:[p[0]+2,p[1]-2,p[2]+3],offset:[-2,4,0],
  source:{actor:x.actor,generation:x.actor.allocationGeneration}};
 x.g.word(0x317e10,1);camera.update();
 assert.equal(x.g.readWord(0x317e10),0);
 assert.equal(camera.updates,3);
 assert.equal(camera.trace.at(-1),'0583C0-057620');
 assert.equal(camera.state.goal[6],f(Math.PI/2));
 assert.equal(camera.state.goal[7],f(.35));
 assert.equal(camera.state.goal[9],f(1.4+.5));
 assert.equal(x.g.readByte(0x78661f),0);
 assert.equal(x.g.controllerFocus,null);
 camera.update();
 assert.equal(camera.state.goal[6],0,'the authored target offset is consumed once');
 x.g.controllerFocus={point:[p[0],p[1]+8,p[2]+3],source:{actor:x.actor,generation:x.actor.allocationGeneration-1}};
 camera.update();
 assert.equal(camera.state.goal[6],0);
 assert.equal(x.g.controllerFocus,null);
});

test('0583C0 publishes shared aim camera history with signed pitch-dependent distance',async()=>{
 const {camera,actor,g}=await setup(),f=Math.fround;
 const model=actor.model!;[4,5,3].forEach((value,i)=>model.position[i]=value);model.heading=0;
 camera.initialize(0);
 g.float(0x802ca4,1);
 for(const [at,value] of [[0x7ebbf0,-3],[0x7ebbf4,2],[0x7ebbf8,.5],[0x7ebbfc,1.25],[0x7ebc04,1.2]])g.float(at,value);
 actor.workView.setFloat32(80,-20,true);actor.workView.setFloat32(84,40,true);
 g.dword(0x2e4504,3);g.float(0x2e4500,-10);
 camera.update();assert.deepEqual([...camera.state.goal.slice(3,6)],[4,4.5,4.25]);
 assert.equal(camera.state.goal[9],2.25);assert.equal(camera.state.goal[8],f(1.2));
 assert.equal(camera.state.skipFirstCollision,true);assert.equal(camera.state.skipSecondCollision,false);
 assert.equal(camera.state.smoothingScale,f(.9));
 g.float(0x2e4500,20);camera.update();assert.equal(camera.state.goal[9],f(2*f(1.05)));
 const before=camera.updates;
 g.dword(0x2e4504,2);g.dword(0x2e4514,0);
 assert.throws(()=>camera.update(),/032B70 weapon target query/);
 assert.equal(camera.state.goal[9],f(1.4));assert.equal(camera.state.goal[8],f(.85));
 g.dword(0x2e4514,288);
 assert.throws(()=>camera.update(),/032B70 weapon target query/);
 assert.equal(camera.state.goal[9],2);assert.equal(camera.state.goal[8],f(1.2));
 assert.equal(camera.updates,before);
 camera.update(source=>assert.equal(source,actor));
 assert.equal(camera.updates,before+1);
});

test('032B70 reuses weapon pose and probe while stopping at eligible committed actor capsules',async()=>{
 const {actor,pool,g,map}=await setup(),aiming=new NativePlayerAiming(pool,g);
 const weapon=pool.allocate(9,1)!,target=pool.allocate(9,1)!;
 actor.attachments[2]=weapon;
 weapon.word(1370,0);
 const probe=pool.allocateBody()!;
 Object.assign(probe,{flags:0x21,halfX:.25,halfY:.25,height:.5,below:.125});
 probe.word(4,0x8000);g.aimingBody=probe;
 const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
 const pose={evaluate(model:typeof weapon.model){assert.equal(model,weapon.model);},bonePosition(model:typeof weapon.model,part:number,out:Float32Array,at:number){assert.equal(model,weapon.model);assert.equal(part,2);out.set([.5,0,2],at);}};
 for(const [at,value]of [[0x313cf0,50]])g.dword(at,value);
 for(const [at,value]of [[0x802cc4,.5],[0x802ccc,2],[0x802cf8,1],[0x317370,8],[0x317390,2]])g.float(at,value);
 const update=()=>aiming.updateReadyTarget(actor,pose,solver,[],{integerDelta:32,floatingDelta:32,normalizedDelta:1});
 update();
 const clearY=g.readFloat(0x317354);
 assert.equal(g.readByte(0x317360),1);assert.ok(clearY>6);
 assert.equal(probe.halfX,.25);assert.equal(probe.below,.5);
 target.flags=0x400;target.bytes[68]=1;target.float(72,.25);
 for(const [at,value]of [[256,.5],[260,3],[264,1.7],[268,.5],[272,3],[276,2.3]])target.float(at,value);
 update();assert.equal(g.readFloat(0x317354),3);
 target.flags|=0x10;
 update();assert.equal(g.readFloat(0x317354),clearY);
 g.aimingPointer=pool.allocate(9,1);
 g.setAimingWeapon(weapon);
 const present=()=>aiming.preparePresentation(actor,pose,solver,[],{integerDelta:32,floatingDelta:32,normalizedDelta:1},
  {nativeViewProjection:identityMatrix(),logicalWidth:960,logicalHeight:544});
 const prepared=present();
 assert.equal(prepared.beam?.model,g.aimingPointer!.model);
 assert.equal(prepared.beam?.model.scaleZ,clearY);
 assert.deepEqual(prepared.beam?.uvOffset,[0,0]);
 assert.deepEqual(prepared.packets,[]);
 g.dword(0x317d74,weapon.serial+1);
 assert.deepEqual(present(),{packets:[]});
 pool.lifecycle.release(weapon);
 assert.throws(update,/canonical aim actor, weapon or probe/);
 assert.equal(g.readByte(0x317360),0);
});

test('002D86 faces only the marked actor, preserves pitch axis and uses the canonical parent root',async()=>{
 const {actor,pool}=await setup(),model=actor.model!,body=actor.physics!;
 model.flags|=0x1000;
 prepareNativeCameraFacing(actor,-.25,.125);
 assert.ok(model.flags&0x1000);
 const parent=pool.allocate(9,1)!.model!;
 model.parent=parent;model.word(224,0);model.float(132,-.5);
 actor.stageFlags|=0x4000;
 prepareNativeCameraFacing(actor,-.25,.125);
 assert.equal(model.heading,Math.fround(Math.fround(Math.PI)-.25));
 assert.equal(body.heading,model.heading);
 assert.equal(model.f32(128),.125);assert.equal(model.f32(132),-.5);
 assert.equal(model.i16(224),0x7fff);assert.equal(model.flags&0x1000,0);
 model.flags|=0x1000;model.word(224,9);
 prepareNativeCameraFacing(actor,-.25,.125);
 assert.equal(model.i16(224),9);assert.ok(model.flags&0x1000);
});
