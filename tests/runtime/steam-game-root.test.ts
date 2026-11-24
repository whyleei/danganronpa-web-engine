import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeLin} from '../../src/formats/lin.ts';
import {LinMachine} from '../../src/runtime/lin-machine.ts';
import {consumeNativeScriptDelay} from '../../src/runtime/native-script-globals.ts';
import {NativeWorldLoop} from '../../src/runtime/native-world-loop.ts';
import {SteamGameRoot} from '../../src/runtime/steam-game-root.ts';
import type {NativeModeQueue} from '../../src/runtime/native-mode-queue.ts';
import {RenderIndependentClock} from '../../src/runtime/native-clock.ts';
import {NativeBodySolver,nativePhysicsBootConfiguration,type NativeBody} from '../../src/runtime/native-body-solver.ts';
import {NativeBodyFloorProbe} from '../../src/runtime/native-body-floor.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativeMotionBank,advanceNativeMotionChannel,type NativeMotionChannel} from '../../src/runtime/native-motion.ts';
import {createDisplayTransformWriter} from '../../src/runtime/presentation-interpolation.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';
import {collisionFixture,square,worldActor} from '../fixtures/native-collision.ts';
import {syntheticLin,command} from '../fixtures/lin.ts';

function simulate(hz:number){
 const actor=worldActor(1),body=Object.assign(actor.physics!,{
  pendingMovement:[0,0,0],contact:null,polygon:-1,smoothedZ:0,verticalVelocity:0,gravity:.01,slopeLimit:60,maxDrop:10,
  floorMask:0,andFloorMask:0,floorSurface:0,andFloorSurface:0,support:null
 }) as NativeBody;
 const solver=new NativeBodySolver(new NativeBodyFloorProbe(new NativeMapCollision(collisionFixture([square(0)]),1000),0),nativePhysicsBootConfiguration());
 const source=Buffer.alloc(208);source.write('PSCa');source.writeInt16LE(1,6);source.writeUInt16LE(100,10);
 source.writeBigUInt64LE(128n,32);source.writeBigUInt64LE(160n,128);
 source.writeInt16LE(2,160);source.writeUInt16LE(10,162);source.writeInt16LE(7,184);source.writeUInt16LE(0x800a,186);
 const bank=new NativeMotionBank(source),channel:NativeMotionChannel={speed:32,flags:0,clip:0,previousClip:-1,remainingTicks:0,durationTicks:0,
  keyIndex:0,commands:0,frame:-1,previousFrame:-1,interpolation:0,directoryFlags:0,mergeThreshold:0,mergeLimit:0};
 const vm=new LinMachine(decodeLin(syntheticLin([...command(0x702a),...command(0x7025)])),{work:new Int32Array(48),flags:new Uint32Array(64)});
 vm.work[0]=640;
 let sampled=0,edges=0,ui=1920,prepared=0,edge=false,firstLinTick=0;
 const phases={dispatchPhase(phase:number){assert.equal(phase,5);ui=Math.max(0,ui-32);}} as unknown as NativeModeQueue;
 const world=new NativeWorldLoop({flags:0,markerByte:0,movementDelta:0,mapAngleSpeed:0,mapAngles:Array.from({length:4},()=>({firstWord:0,secondWord:0,activeByte:0,angle:0}))},
  [{actor,active:1,update(){if(edge){edges++;edge=false;body.pendingMovement[0]=1;}}}],()=>[actor],{
   preparation:{pending:false,error:null},managerBusy:()=>false,managerPhaseEnabled:()=>true,
   managerPhase(phase){if(phase===3&&!consumeNativeScriptDelay(vm.work,32)){if(!firstLinTick)firstLinTick=sampled;vm.run();}},
   body:(p,list,clock)=>solver.advance(p as NativeBody,list as NativeBody[],clock),
   modelMotion:(_,clock)=>advanceNativeMotionChannel(channel,bank,{...clock,modelFlags:0,bankFlags:0}),
   actorBounds:()=>{},particleEmitters:()=>{},particleUpdate:()=>{},postEffects:()=>{}
  },{slots:[null],count:0});
 const root=new SteamGameRoot(world,phases,{sample(clock,tick){assert.equal(clock.integerDelta,32);sampled++;edge=tick===2||tick===8;},
  canSimulate:()=>true,beginSimulation:()=>{},completePhase3:()=>true,completeIo:()=>{},prepareView:()=>{},preparePresentation:()=>{prepared++;},
  present(){assert.equal(prepared,sampled);return {gpuDraws:0};}});
 const clock=new RenderIndependentClock();let previous=0;
 for(let frame=1;frame<=hz;frame++){
  const now=Math.round(frame*1000000/hz);
  const {alpha,droppedUs}=clock.advanceElapsedUs(now-previous,{},()=>root.tick());
  assert.equal(droppedUs,0);
  root.render(alpha);previous=now;
 }
 return {renders:root.presentations,state:{ticks:root.tickCount,frames:root.frames,edges,pc:vm.pc,firstLinTick,wait:vm.work[0],ui,
  position:body.position,velocity:body.verticalVelocity,motion:{frame:channel.frame,remaining:channel.remainingTicks,flags:channel.flags}}};
}

test('Steam root simulation agrees at 60, 120, 144 and 240 Hz while presentations follow rAF',()=>{
 const baseline=simulate(60);
 assert.equal(baseline.state.ticks,59);
 assert.equal(baseline.state.edges,2);
 assert.deepEqual(baseline.state.position,[7,5,0]);
 assert.equal(baseline.state.firstLinTick,21);
 assert.equal(baseline.state.motion.frame,7);
 for(const hz of [120,144,240]){
  const result=simulate(hz);
  assert.deepEqual(result.state,baseline.state);
  assert.ok(result.renders>=hz-Math.ceil(hz/60)-1);
 }
});

test('rigid presentation correction preserves the collision pose and interpolates across the angle seam',()=>{
 const previous={position:[0,0,0],rotation:[0,0,179*Math.PI/180]} as const;
 const current={position:[4,0,0],rotation:[0,0,-179*Math.PI/180]} as const;
 const out=identityMatrix(),write=createDisplayTransformWriter();
 write(out,previous,current,.5);
 assert.ok(Math.abs(out[0]*4+out[12]-2)<1e-6);
 assert.ok(Math.abs(out[1]*4+out[13])<1e-6);
 assert.ok(out[0]>.99);
 assert.deepEqual(current.position,[4,0,0]);
 write(out,previous,current,1);
 assert.deepEqual(out,identityMatrix());
});
