import type {NativeCameraInput} from './native-camera-input.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativePlayerScissors} from './native-player-scissors.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {LinInstruction} from '../formats/lin.ts';
import {NativePoolActor} from './native-actor-pool.ts';import {nativeControllerCameraActor,type NativePlayerOwners} from './native-scene-lifecycle.ts';import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BASE} from './native-player-state.ts';import {collectNativeCameraCandidates,type NativeWorldActor} from './native-world-state.ts';import type {NativeMapCollision} from './native-map-collision.ts';import {NativeCameraWorldCollision} from './native-camera-collision.ts';import {advanceNativeCamera,nativeCameraResetInputs,nativeDegreesToRadians,normalizeNativeCameraAngle,nativeFreeCameraTarget,publishNativeCameraFrame,publishNativeCameraLook,setNativeCameraGoal,type NativeCameraState,type NativeCameraParameters} from './native-camera.ts';
export {nativeControllerCameraActor} from './native-scene-lifecycle.ts';
const f=Math.fround;
/** 057C00 applied to the goal angles before resolving camera collisions. */
function approachCameraAngle(from:number,to:number,scale:number,minimum:number,maximum:number){
 const difference=normalizeNativeCameraAngle(f(to-from)),distance=Math.abs(difference);
 const step=Math.min(maximum,distance,Math.max(minimum,f(distance*scale)));
 return normalizeNativeCameraAngle(f(from+Math.sign(difference)*step));
}
/** Actual file-backed .data initializer. Does not reset existing histories. */
export function initializeNativeCameraStaticState(g:NativePlayerStartupGlobals){g.dword(0x2e4490,1053609165);}
/** 060F80/0583C0/05A870 owner over the SAME startup/runtime bytes, pool
 * actors and controller slots. Kernels and PSM9 collision are reused. */
export class NativePlayerCamera{
 readonly globals:NativePlayerStartupGlobals;readonly players:NativePlayerOwners;readonly state:NativeCameraState;readonly trace:string[]=[];initializations=0;updates=0;
 /** 057F20 seeds each history with the current view when a task returns the camera. */
 restorePublishedHistory(){
  const g=this.globals;
  const snapshot=[0x802cc4,0x802cc8,0x802ccc,0x802cd0,0x802cd4,0x802cd8,0x802cdc,0x802ce0,0x802cbc,0x802ce4].map(at=>g.readFloat(at));
  for(const frame of [this.state.current,this.state.goal,this.state.resolved,this.state.output])frame.set(snapshot);
  this.state.resetCount=0;
  g.float(0x802cb0,.05);g.dword(0x2e4504,1);
 }
 private readonly hitJoint=new Float32Array(3);
 private traversalTuning?:DataView;
 private scissorCamera?:{lock:Pick<NativePlayerScissors<unknown>,'lockTarget'|'cycleLock'>;height:number;targetHeight:number};
 private dampForMovement(actor:NativePoolActor){
  const g=this.globals,sine=f(Math.sin(normalizeNativeCameraAngle(f(g.readFloat(0x80351c)-f(Math.PI/2)))));
  const yawScale=sine<0?f(f(sine*sine)*f(.06)):f(sine*f(.115));
  g.float(0x2e44ec,approachCameraAngle(g.readFloat(0x2e44ec),actor.model!.heading,yawScale,f(.00261799409),f(.1483529955)));
  g.float(0x2e44f0,approachCameraAngle(g.readFloat(0x2e44f0),nativeDegreesToRadians(g.readFloat(0x7ebbd0)),f(sine*f(.055)),f(.00174532935),f(.06108652428)));
  g.float(0x2e4490,.4);
 }
 private world:()=>number;private actors:()=>Iterable<NativeWorldActor>;private map:()=>NativeMapCollision|null;private collision:NativeCameraWorldCollision|null=null;private device:()=>number;private input:NativeCameraInput;
 constructor(g:NativePlayerStartupGlobals,players:NativePlayerOwners,world:()=>number,actors:()=>Iterable<NativeWorldActor>,map:()=>NativeMapCollision|null,device:()=>number,input:NativeCameraInput){this.input=input;this.globals=g;this.players=players;this.world=world;this.actors=actors;this.map=map;this.device=device;const frame=(offset:number)=>new Float32Array(g.external.buffer,g.external.byteOffset+0x2e43f0-NATIVE_PLAYER_STARTUP_BASE+offset,10);this.state={current:frame(0),goal:frame(40),resolved:frame(80),output:frame(120),get smoothingScale(){return g.readFloat(0x2e4490);},set smoothingScale(n:number){g.float(0x2e4490,n);},get inertia(){return g.readFloat(0x2e4494);},set inertia(n:number){g.float(0x2e4494,n);},get skipFirstCollision(){return !!g.readByte(0x2e4498);},set skipFirstCollision(n:boolean){g.byte(0x2e4498,Number(n));},get resetCount(){return g.readWord(0x2e449a);},set resetCount(n:number){g.word(0x2e449a,n);},get skipSecondCollision(){return !!g.readByte(0x2e449c);},set skipSecondCollision(n:boolean){g.byte(0x2e449c,Number(n));},get forceReset(){return !!g.readByte(0x2e5528);},set forceReset(n:boolean){g.byte(0x2e5528,Number(n));},get previousCorrection(){return g.readFloat(0x2e44a0);},set previousCorrection(n:number){g.float(0x2e44a0,n);}};}
 private parameters():NativeCameraParameters{const g=this.globals;return {pitchDegrees:g.readFloat(0x7ebbd0),distance:g.readFloat(0x7ebbd4),lateralOffset:g.readFloat(0x7ebbd8),heightOffset:g.readFloat(0x7ebbdc),inputSpeed:g.readFloat(0x7ebbe0),minPitchDegrees:g.readFloat(0x7ebbe4),maxPitchDegrees:g.readFloat(0x7ebbe8),zoom:g.readFloat(0x7ebbec)};}
 bindTraversalTuning(params:Uint8Array){
  const view=new DataView(params.buffer,params.byteOffset,params.length),base=Number(view.getBigUint64(24,true));
  this.traversalTuning=new DataView(params.buffer,params.byteOffset+base+572,64);
 }
 bindScissorCamera(lock:Pick<NativePlayerScissors<unknown>,'lockTarget'|'cycleLock'>,params:Uint8Array){
  const view=new DataView(params.buffer,params.byteOffset,params.length),base=Number(view.getBigUint64(24,true));
  this.scissorCamera={lock,height:f(f(view.getInt32(base+568,true))/100),targetHeight:f(f(view.getInt32(base+464,true))/100)};
 }
 /** 09F570 case 70. Both camera updates read this same settings byte. */
 executeSetting(command:LinInstruction){
  const p=command.operands;
  if(command.opcode!==0x7030||p[0]!==0||p[1]!==0x46)return undefined;
  this.globals.byte(0x7b931a,Number((p[2]*256+p[3])>0));
  return {yield:false};
 }
 /** 040190/040230 inspect the canonical17 controller slots. Unknown live
  * controller virtual80 is gated; an empty table really returns null. */
 private controllerCamera(){return nativeControllerCameraActor(this.players);}
 private selectedActor(){const i=this.players.selectedController;if(i===-1)return null;if(!Number.isInteger(i)||i<0||i>=17)throw Error('Native040230 invalid controller index');return this.players.controllers[i]?.actor??null;}
 private copyDesiredToCurrent(){const g=this.globals;for(const [from,to]of [[0x2e44c8,0],[0x2e44cc,1],[0x2e44d0,2],[0x2e44e0,3],[0x2e44e4,4],[0x2e44e8,5],[0x2e44ec,6],[0x2e44f0,7],[0x2e44f8,8],[0x2e44f4,9]])this.state.current[to]=g.readFloat(from);}
 private goal(){const g=this.globals;setNativeCameraGoal(this.state,[g.readFloat(0x2e44e0),g.readFloat(0x2e44e4),g.readFloat(0x2e44e8)],g.readFloat(0x2e44ec),g.readFloat(0x2e44f0),g.readFloat(0x2e44f4),g.readFloat(0x2e44f8));}
 /** 0644E0 borrows the placed marker coordinates before POST_OBJ returns its parts. */
 placeChaserStart(placement:Pick<NativeActorPlacement,'place'>,position:WorldPoint,heading:number){
  const chaser=this.players.chasers[0],g=this.globals;
  if(chaser){
   if(!(chaser instanceof NativePoolActor)||!chaser.model)throw Error('Native0644E0 chaser model unavailable');
   placement.place(chaser,position,2);
   chaser.model.heading=heading;
   chaser.model.placementRevision++;
  }else{
   position.forEach((n,i)=>g.float(0x317e20+4*i,n));
   g.float(0x317e2c,heading);
  }
  this.initialize(heading);
 }
 initialize(heading:number){if(!Number.isFinite(heading))throw Error('Native060F80 heading required');const g=this.globals,p=this.parameters(),reset=nativeCameraResetInputs(p,heading);g.dword(0x2e4504,reset.mode);g.float(0x2e44f8,p.zoom);g.float(0x802cbc,p.zoom);g.float(0x2e44f0,reset.pitch);g.float(0x802ce0,reset.pitch);g.float(0x2e44f4,p.distance);g.float(0x802ce4,p.distance);const flag500=g.readDword(0x7b97f8+4*(500>>>5))&(1<<(500&31));if(flag500&&this.players.chasers[0]){const actor=this.players.chasers[0];if(!(actor instanceof NativePoolActor)||!actor.model)throw Error('Native060F80 chaser model unavailable');g.cameraActor=actor;g.float(0x2e44ec,actor.model.heading);g.float(0x802cdc,actor.model.heading);g.dword(0x2e4490,1036831949);}else{g.float(0x2e44ec,heading);g.float(0x802cdc,heading);g.cameraActor=this.players.player;}this.state.resetCount=1;const published=[0x802cc4,0x802cc8,0x802ccc,0x802cd0,0x802cd4,0x802cd8].map(a=>g.readFloat(a));for(const frame of [this.state.current,this.state.goal,this.state.resolved,this.state.output]){frame.set(published);frame[6]=f(heading);frame[7]=reset.pitch;frame[8]=p.zoom;frame[9]=p.distance;}g.float(0x802cb0,reset.near);this.update();this.goal();this.state.resetCount=2;this.copyDesiredToCurrent();this.initializations++;this.trace.push('060F80-history-reset');}
 update(prepareAim?:(actor:NativePoolActor)=>void,pose?:Pick<NativeModelPose,'bonePosition'>){const g=this.globals;if(this.world()&0x10000800)return;collectNativeCameraCandidates(this.actors(),this.world(),g.cameraCandidates);g.dword(0x2e4524,g.cameraCandidates.count);g.qwordZero(0x2e4d28);g.qwordZero(0x2e4d30);const mode=g.readDword(0x2e4504);
  if(mode===2||mode===3){this.aimCamera(mode,prepareAim);return;}
  if(mode>=5&&mode<=9){this.traversalCamera(mode,pose);return;}
  if(mode===0)return; // 0583C0 default retains the published frame during a held traversal.
  if(mode===10||mode===11||mode===12){this.knockdownCamera(mode,pose);return;}
  if(mode===13){
   g.dword(0x2e44f0,0xbfc6d3f2);g.float(0x2e44f4,2);g.float(0x2e44f8,this.parameters().zoom);
   this.state.skipFirstCollision=true;this.state.skipSecondCollision=true;
   this.resolveCamera();this.updates++;this.trace.push('0583C0-fall');return;
  }
  if(mode===14&&!(g.readDword(0x7ebbc4)&4)){this.lockedScissorCamera();return;}
  if(mode!==1&&mode!==14&&mode!==15)throw Error('Native0583C0 camera mode owner unavailable: '+mode);
  const actor=g.cameraActor;
  if(!actor)throw Error('Native05A870 camera actor unavailable');
  g.byte(0x317d93,0);
  const active=this.controllerCamera();
  if(active&&this.wantsControllerView()){this.directedCamera(actor,active);return;}
  const selected=this.selectedActor();
  if(selected){
   g.byte(0x78661f,1);this.freeCamera(selected);this.updates++;this.trace.push('0583C0-selected-controller');
   return;
  }
  const override=g.cameraOverride;g.cameraOverride=null;
  if(override&&override(actor))return;
  g.byte(0x78661f,1);g.byte(0x2e4498,1);g.byte(0x2e449c,0);
  this.freeCamera(actor);this.updates++;this.trace.push('0583C0-05A870-05BF00');
 }
 private wantsControllerView(){
  const g=this.globals,blocked=!!(this.world()&0x18800000);
  if(this.device()!==2){
   if(blocked)return true;
   this.input.poll();
   return g.readFloat(0x803528)===0;
  }
  if(!g.readByte(0x7b931a))return false;
  if(!blocked){
   this.input.poll();
   if(g.readFloat(0x803528)!==0){
    g.word(0x317e10,60);g.byte(0x317d93,1);
    return false;
   }
  }
  const timer=g.readWord(0x317e10,true);
  if(timer>0)g.word(0x317e10,timer-1);
  if(timer===0||timer===1)return true;
  g.byte(0x317d93,1);
  return false;
 }
 /** 057620 computes the lock angles, then publishes through 0227A0/0224B0. */
 private directedCamera(actor:NativeWorldActor,target:NativeWorldActor){
  if(!(actor instanceof NativePoolActor)||!actor.model||!(target instanceof NativePoolActor)||!target.model)
   throw Error('Native057620 directed camera model unavailable');
  const g=this.globals,p=this.parameters(),position=actor.model.position;
  g.byte(0x78661f,0);
  const sample=g.controllerFocus;
  g.controllerFocus=null;
  const source=sample?.source,override=!source||source.actor===target&&source.generation===target.allocationGeneration?sample:null;
  const point=override?.point??target.model.position,offset=override?.offset;
  const dx=f(f(point[0]+(offset?.[0]??0))-position[0]),dy=f(f(point[1]+(offset?.[1]??0))-position[1]);
  const dz=f(f(f(point[2]+(offset?.[2]??0))-position[2])+.5);
  const yaw=normalizeNativeCameraAngle(f(Math.atan2(dy,dx))),horizontal=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
  const pitch=Math.min(f(.35),normalizeNativeCameraAngle(f(Math.atan2(dz,horizontal))));
  nativeFreeCameraTarget(position,this.state.goal[6],p).forEach((n,i)=>g.float(0x2e44e0+4*i,n));
  g.float(0x2e44ec,yaw);g.float(0x2e44f0,pitch);g.float(0x2e44f4,p.distance+.5);g.float(0x2e44f8,p.zoom);
  g.float(0x2e4490,.1);this.state.skipFirstCollision=true;this.state.skipSecondCollision=false;
  this.resolveCamera();this.updates++;this.trace.push('0583C0-057620');
 }
 /** 05B9C0 projects the live target from the previous published look point.
  * The usual collision and smoothing pass still builds the new frame. */
 private lockedScissorCamera(){
  const g=this.globals,actor=g.cameraActor,owner=this.scissorCamera;
  if(!(actor instanceof NativePoolActor)||!actor.model||!owner)throw Error('Native05B9C0 scissor camera owner unavailable');
  let target=owner.lock.lockTarget(actor);
  if(!target){this.freeCamera(actor);this.updates++;return;}
  const work=actor.workView;
  const blocked=!!(this.world()&0x18800000);
  if(!blocked)this.input.poll();
  if(blocked||g.readFloat(0x803528)===0)work.setUint8(148,work.getUint8(148)&~1);
  else if(!(work.getUint8(148)&1)){
   const look=g.readFloat(0x803524),halfPi=f(Math.PI/2),right=look< -halfPi||look>=halfPi;
   const origin:WorldPoint=right?[g.readFloat(0x802cd0),g.readFloat(0x802cd4),g.readFloat(0x802cd8)]:
    [this.state.current[0],this.state.current[1],this.state.current[2]];
   owner.lock.cycleLock(actor,origin,right);
   target=owner.lock.lockTarget(actor)!;work.setUint8(148,work.getUint8(148)|1);
  }
  const p=this.parameters(),position=actor.model.position,point=target.model!.position;
  const offset=f(this.state.current[6]-f(Math.PI/2));
  // The Steam 041D00 query at 05BD80 returns zero.
  g.float(0x2e44e0,f(position[0]+f(f(Math.cos(offset))*p.lateralOffset)));
  g.float(0x2e44e4,f(position[1]+f(f(Math.sin(offset))*p.lateralOffset)));
  g.float(0x2e44e8,f(position[2]+f(owner.height+p.heightOffset)));
  const dx=f(point[0]-g.readFloat(0x802cd0)),dy=f(point[1]-g.readFloat(0x802cd4)),dz=f(f(point[2]+owner.targetHeight)-g.readFloat(0x802cd8));
  g.float(0x2e44ec,f(Math.atan2(dy,dx)));g.float(0x2e44f0,f(Math.atan2(dz,f(Math.sqrt(f(f(dx*dx)+f(dy*dy)))))));
  g.float(0x2e44f4,p.distance);g.float(0x2e44f8,p.zoom);
  this.state.skipFirstCollision=false;this.state.skipSecondCollision=false;
  this.resolveCamera();this.updates++;this.trace.push('0583C0-05B9C0');
 }
 private freeCamera(actor:NativeWorldActor){if(!(actor instanceof NativePoolActor)||!actor.model)throw Error('Native05BF00 common actor/model required');const g=this.globals,flags=this.world(),p=this.parameters(),blocked=!!(flags&0x18800000);if(!(g.readDword(0x802be8)&2)){if(actor.u16(36)===26){g.dword(0x2e44ec,g.readDword(0x317d94));g.float(0x2e4490,1);this.goal();this.state.resetCount=2;this.copyDesiredToCurrent();}else{if(!blocked)this.input.poll();if(!blocked&&g.readFloat(0x803528)!==0){const angle=g.readFloat(0x803524),speed=f(f(g.readFloat(0x803528)*f(.0078125))*p.inputSpeed),modifier=actor.flags&1?actor.workView.getFloat32(88,true):1,dt=g.readFloat(0x802ca4),yawDelta=nativeDegreesToRadians(f(f(f(f(f(Math.cos(angle))*speed)*modifier)*g.readFloat(0x7b9304))*dt)),pitchDelta=nativeDegreesToRadians(f(f(f(f(f(Math.sin(angle))*speed)*modifier)*g.readFloat(0x7b9308))*dt));g.float(0x2e44ec,normalizeNativeCameraAngle(f(g.readFloat(0x2e44ec)-yawDelta)));const pitch=normalizeNativeCameraAngle(f(pitchDelta+g.readFloat(0x2e44f0)));g.float(0x2e44f0,Math.min(nativeDegreesToRadians(p.maxPitchDegrees),Math.max(nativeDegreesToRadians(p.minPitchDegrees),pitch)));g.dword(0x2e4490,1053609165);}else if(!blocked&&(g.readWord(0x80352e)&g.readWord(0x7b92dc))){g.float(0x2e44ec,actor.model.heading);g.float(0x2e4490,1);g.float(0x2e44f0,nativeDegreesToRadians(p.pitchDegrees));this.goal();this.state.resetCount=2;this.copyDesiredToCurrent();}else if(g.readByte(0x317d93))g.byte(0x317d93,0);else if(g.readByte(0x7b931a)&&!blocked&&g.readFloat(0x803520)!==0&&!(g.readWord(0x7b92dc)&g.readWord(0x80352c)))this.dampForMovement(actor);}}
  const target=nativeFreeCameraTarget(actor.model.position,this.state.goal[6],p);target.forEach((n,i)=>g.float(0x2e44e0+4*i,n));g.byte(0x2e4498,0);g.byte(0x2e449c,0);g.float(0x2e44f4,p.distance);g.float(0x2e44f8,p.zoom);this.resolveCamera();}
 /** 08F430/060EE0's stationary target branch uses the existing view history. */
 focusTargetChallenge(actor:NativeWorldActor,point:WorldPoint,initial:boolean){
  if(!(actor instanceof NativePoolActor)||!actor.model)throw Error('Native 08F430 camera actor unavailable');
  const g=this.globals,p=this.parameters(),[x,y,z]=actor.model.position;
  const bearing=normalizeNativeCameraAngle(f(Math.atan2(f(point[1]-y),f(point[0]-x))));
  const lateral=f(bearing-f(Math.PI/2));
  const tx=f(x+f(f(Math.cos(lateral))*p.lateralOffset)),ty=f(y+f(f(Math.sin(lateral))*p.lateralOffset)),tz=f(z+p.heightOffset);
  const dx=f(point[0]-tx),dy=f(point[1]-ty),dz=f(point[2]-tz);
  const length=f(Math.sqrt(f(f(f(dx*dx)+f(dy*dy))+f(dz*dz))));
  g.byte(0x78661f,0);
  g.float(0x2e44e0,tx);g.float(0x2e44e4,ty);g.float(0x2e44e8,tz);
  g.float(0x2e44ec,f(Math.atan2(dy,dx)));g.float(0x2e44f0,length?f(dz/length):0);
  g.float(0x2e44f4,f(p.distance+.5));g.float(0x2e44f8,p.zoom);
  this.state.smoothingScale=initial?1:f(.1);this.state.skipFirstCollision=true;this.state.skipSecondCollision=false;
  this.resolveCamera();this.updates++;return 1;
 }
 /** ACC00 switches to a view offset from the puzzle object's heading. */
 focusPuzzleObject(actor:NativePoolActor){
  const model=actor.model;
  if(!model)throw Error('Native ACC00 puzzle object model unavailable');
  const g=this.globals,[x,y,z]=model.position,heading=model.heading;
  const words=[0x802cbc,0x802cc4,0x802cc8,0x802ccc,0x802cd0,0x802cd4,0x802cd8,0x802cdc,0x802ce0,
   0x802ce4,0x802ce8,0x802cec,0x802cf4,0x802cf8,0x802cfc];
  const previous=words.map(at=>g.readDword(at));
  g.float(0x802cc4,f(x+f(3*f(Math.cos(heading)))));g.float(0x802cc8,f(y+f(3*f(Math.sin(heading)))));g.float(0x802ccc,f(z+.75));
  g.float(0x802cd0,x);g.float(0x802cd4,y);g.float(0x802cd8,f(z+.25));g.float(0x802cbc,1);
  publishNativeCameraLook(g);
  return ()=>words.forEach((at,i)=>g.dword(at,previous[i]));
 }
 /** 05AF10 follows the doorway. 05B730/05B490/05AC70/05A9D0 follow part 3. */
 private traversalCamera(mode:number,pose?:Pick<NativeModelPose,'bonePosition'>){
  const g=this.globals,actor=g.cameraActor,tuning=this.traversalTuning;
  if(!(actor instanceof NativePoolActor)||!actor.model||!tuning||(mode!==5&&!pose))throw Error('Native RECT00 traversal camera owner unavailable');
  const at=mode===5?0:16+12*(mode-6),degrees=actor.workView.getInt16(116,true)+(mode===9?180:0);
  const angle=nativeDegreesToRadians(degrees);
  const position=this.hitJoint;
  if(mode===5)position.set(actor.model.position);
  else pose!.bonePosition(actor.model,3,position,0);
  const offset=mode===5?0:mode===9?.5:.25;
  g.float(0x2e44e0,f(position[0]+f(f(Math.cos(angle))*offset)));
  g.float(0x2e44e4,f(position[1]+f(f(Math.sin(angle))*offset)));
  g.float(0x2e44e8,mode===5?f(position[2]+f(tuning.getInt32(at+12,true)*f(.01))):position[2]);
  g.float(0x2e44ec,normalizeNativeCameraAngle(nativeDegreesToRadians(degrees+tuning.getInt32(at+8,true))));
  g.float(0x2e44f0,nativeDegreesToRadians(tuning.getInt32(at,true)));
  g.float(0x2e44f4,f(tuning.getInt32(at+4,true)*f(.01)));
  this.state.skipFirstCollision=this.state.skipSecondCollision=true;
  this.copyDesiredToCurrent();this.state.resetCount=2;
  this.resolveCamera();this.updates++;
 }
 /** 05F200 anchors both histories at the new player position after the motion. */
 restoreTraversal(actor:NativePoolActor,heading:number){
  if(!actor.model)throw Error('Native 05F200 player model unavailable');
  const g=this.globals,p=this.parameters(),target=nativeFreeCameraTarget(actor.model.position,heading,p);
  g.dword(0x2e4504,1);g.float(0x2e44ec,heading);
  target.forEach((value,i)=>g.float(0x2e44e0+4*i,value));
  g.float(0x2e44f0,nativeDegreesToRadians(p.pitchDegrees));g.float(0x2e44f4,p.distance);g.float(0x2e44f8,p.zoom);
  this.goal();this.copyDesiredToCurrent();this.state.resetCount=2;
 }
 /** 05B0D0 / 05B290 use the same histories as 05BF00. Only the goal
  * and smoothing/collision policy change while the weapon is aimed. */
 private aimCamera(mode:2|3,prepareAim?: (actor:NativePoolActor)=>void){
  const g=this.globals,actor=g.cameraActor;
  if(!(actor instanceof NativePoolActor)||!actor.model)throw Error('Native aim camera requires the common actor/model');
  const model=actor.model,heading=f(model.heading-f(Math.PI/2)),offset=g.readFloat(0x7ebbf8);
  g.float(0x2e44e0,f(model.position[0]+f(f(Math.cos(heading))*offset)));
  g.float(0x2e44e4,f(model.position[1]+f(f(Math.sin(heading))*offset)));
  g.float(0x2e44e8,f(model.position[2]+g.readFloat(0x7ebbfc)));
  let distance=g.readFloat(0x7ebbf4),zoom=g.readFloat(0x7ebc04);
  if(mode===2){
   const selected=g.readWord(0x7b9372);
   if(selected!==6&&selected!==7&&(g.readDword(0x7b93f4)&0x800000)&&(actor.workView.getUint32(100,true)&0x40000000))
    g.float(0x2e44ec,model.heading);
   // 05B1C0 and 05B1CF pass the same total to both arguments of 10CE80.
   // Zero takes the start value via its unordered compare; a nonzero total selects the endpoint.
   if(!g.readDword(0x2e4514)){distance=g.readFloat(0x7ebbd4);zoom=g.readFloat(0x7ebbec);}
  }else{
   const pitch=g.readFloat(0x2e4500);
   g.float(0x2e44ec,model.heading);
   g.float(0x2e44f0,nativeDegreesToRadians(f(g.readFloat(0x7ebbf0)-pitch)));
   if(pitch){
    const downward=pitch<0,limit=actor.workView.getFloat32(downward?80:84,true);
    if(!limit)throw Error('Native05B290 aim pitch limit unavailable');
    distance=f(distance*f(1+f(f(pitch/limit)*f(downward?.25:.1))));
   }
  }
  g.float(0x2e44f4,distance);g.float(0x2e44f8,zoom);
  g.byte(0x2e4498,1);g.byte(0x2e449c,0);g.float(0x2e4490,mode===2?.2:.9);
  this.resolveCamera();
  if(mode===2){
   if(!prepareAim)throw Error('Native05B0D0 camera published; 032B70 weapon target query unavailable');
   prepareAim(actor);
  }
  this.updates++;this.trace.push(mode===2?'0583C0-05B0D0-032B70':'0583C0-05B290');
 }
 /** 05A6C0/05A3C0/05C610 consume the published world pose and shared collision. */
 private knockdownCamera(mode:10|11|12,pose?:Pick<NativeModelPose,'bonePosition'>){
  const g=this.globals,actor=g.cameraActor;
  if(!(actor instanceof NativePoolActor)||!actor.model)throw Error('Native05A3C0 common camera model unavailable');
  const model=actor.model,params=this.parameters(),target=[...nativeFreeCameraTarget(model.position,this.state.current[6],params)] as [number,number,number];
  const elapsed=g.readDword(0x2e4510,true),total=g.readDword(0x2e4514,true);
  const ratio=total===0?Number(elapsed>0):Math.max(0,Math.min(1,f(elapsed/total)));
  const blend=(start:number,end:number,weight:number)=>f(start+f(f(end-start)*weight));
  let pitch=f(params.pitchDegrees-15);
  if(mode===10||mode===11){
   if(!pose)throw Error('Native05A3C0 canonical pose unavailable');
   pose.bonePosition(model,3,this.hitJoint,0);
   if(mode===10){
    target[0]=this.hitJoint[0];target[1]=this.hitJoint[1];target[2]=f(this.hitJoint[2]+.5);
   }else{
    const delta=f(f(f(this.hitJoint[2]+f(.3))-target[2])*ratio);
    target[2]=f(target[2]-f(delta*f(ratio-2)));
   }
  }else{
   target[2]=blend(f(model.position[2]+f(.3)),target[2],ratio);
   pitch=blend(pitch,params.pitchDegrees,ratio);
  }
  target.forEach((n,i)=>g.float(0x2e44e0+4*i,n));
  if(mode===10)g.dword(0x2e44f0,0xbfa78d37); // 20EAC0, stored radians.
  else g.float(0x2e44f0,nativeDegreesToRadians(pitch));
  g.float(0x2e44f4,params.distance);g.float(0x2e44f8,params.zoom);
  this.state.skipFirstCollision=false;this.state.skipSecondCollision=false;
  this.goal();this.copyDesiredToCurrent();this.state.resetCount=2;
  this.resolveCamera();this.updates++;this.trace.push(mode===10?'0583C0-05A6C0':mode===11?'0583C0-05A3C0':'0583C0-05C610');
 }
 private resolveCamera(){const g=this.globals;this.goal();const map=this.map();if(!map)throw Error('Native0224B0 active map collision unavailable');if(!this.collision||this.collision.map!==map){const directions=Array.from({length:8},(_,i)=>g.directions.subarray(2*i,2*i+2) as unknown as readonly[number,number]);this.collision=new NativeCameraWorldCollision(map,g.cameraCandidates,directions,{actorsInWorldOrder:this.actors});}if(g.readDword(0x7ebba8)&0x100)throw Error('Native021C40 debug draw owner unavailable');advanceNativeCamera(this.state,g.readFloat(0x802ca4),this.collision);const frame=publishNativeCameraFrame(this.state.output);[0x802cc4,0x802cc8,0x802ccc].forEach((a,i)=>g.float(a,frame.eye[i]));[0x802cd0,0x802cd4,0x802cd8].forEach((a,i)=>g.float(a,frame.target[i]));g.float(0x802cdc,frame.yaw);g.float(0x802ce0,frame.pitch);g.float(0x802cbc,frame.zoom);g.float(0x802ce4,frame.distance);g.float(0x802ce8,frame.horizontalDistance);g.float(0x802cec,frame.verticalDistance);[0x802cf4,0x802cf8,0x802cfc].forEach((a,i)=>g.float(a,frame.direction[i]));}
}
