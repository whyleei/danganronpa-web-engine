import {NativePoolActor} from './native-actor-pool.ts';
import {publishNativeCameraLook} from './native-camera.ts';
import type {NativeFinisherPlan} from './native-finisher-selection.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {nativeControllerCameraActor,type NativeActorLifecycle} from './native-scene-lifecycle.ts';

const sceneFlags=0x40004010;
const cameraWords=Array.from({length:17},(_,i)=>0x802cbc+4*i).filter(at=>at!==0x802cf0);
const renderWords=[0x7ebbc0,0x802d44,0x802d50,0x802d4c,0x802d78,0x802d7c,0x802d58,0x802d5c,0x802d60];
type Bindings={
 globals:NativePlayerStartupGlobals;actors:NativeActorLifecycle;
 parameters:DataView;parameterBase:number;showOverlay:(visible:boolean)=>void;
 clearShots:()=>void;
};

/** 04A5C0 borrows the live camera and presentation until 04A170 restores
 * it. Cutscene actors are allocated after this snapshot, in the same pool. */
export function enterNativeFinisherWorld(plan:NativeFinisherPlan,b:Bindings){
 const {globals:g,actors,parameters,parameterBase}=b;
 const originalFlags=g.readDword(0x7ebba0)&sceneFlags;
 const words=[...cameraWords,...renderWords].map(at=>[at,g.readDword(at)] as const);
 const byteAddresses=[0x802db8,0x78661e,0x3173d0,0x2e27f0];
 const bytes=byteAddresses.map(at=>[at,g.readByte(at)] as const);
 const overlay=!!g.readByte(0x76a105);
 const leases=Array.from(actors.ordered(),actor=>{
  if(!(actor instanceof NativePoolActor))throw Error('Native 04A5C0 actor lease unavailable');
  return {actor,generation:actor.allocationGeneration,flags:actor.stageFlags};
 });
 const restore=()=>{
  for(const {actor,generation,flags} of leases)
   if(actors.owns(actor)&&actor.allocationGeneration===generation)actor.stageFlags=flags;
  for(const [at,value] of words)g.dword(at,value);
  for(const [at,value] of bytes)g.byte(at,value);
  g.dword(0x7ebba0,(g.readDword(0x7ebba0)&~sceneFlags)|originalFlags);
  b.showOverlay(overlay);
 };
 try{
  g.dword(0x7ebba0,g.readDword(0x7ebba0)|sceneFlags);
  g.byte(0x76727e,0);g.byte(0x78661e,1);b.showOverlay(false);
  g.dword(0x7ebbc0,0);g.dword(0x802d44,0);g.byte(0x802db8,0);
  g.dword(0x802d50,1167867904);g.dword(0x802d4c,1167847424);
  g.dword(0x802d78,parameters.getUint32(parameterBase+788,true));
  g.dword(0x802d7c,parameters.getUint32(parameterBase+792,true));
  for(let i=0;i<3;i++)g.float(0x802d58+4*i,parameters.getInt32(parameterBase+796+4*i,true)/100);
  for(const {actor} of leases)actor.stageFlags|=2;
  if(plan.directed){
   const actor=nativeControllerCameraActor(actors.players);
   if(actor instanceof NativePoolActor&&actor.id===118&&actor.workView.getUint8(72))actor.workView.setUint8(73,1);
  }
  g.byte(0x3173d0,0);g.byte(0x2e27f0,0);b.clearShots();
  [5,0,500,0,0,500].forEach((value,i)=>g.float(0x802cc4+4*i,value));
  publishNativeCameraLook(g);
  return restore;
 }catch(error){restore();throw error;}
}
