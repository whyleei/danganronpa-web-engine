/** Shared002850/0028A0 world phases. Native pointers become stable shared
 * objects; clock, actor-list order and externally visible writes stay native.
 * Platform IO/rendering may be asynchronous outside these synchronous phases.
 * This is an integration owner, not a replacement for unfinished game boot. */
import {nativeWrapAngle} from './player-controller.ts';
import type {NativeWorldActor,NativeWorldModel,NativeWorldPhysics,NativeCameraCandidates} from './native-world-state.ts';
import {collectNativeCameraCandidates} from './native-world-state.ts';
const f=Math.fround;
export type NativeWorldClock={integerDelta:number;floatingDelta:number;normalizedDelta:number};
export type NativeActorPoolSlot={active:number;actor:NativeWorldActor;update:((actor:NativeWorldActor,clock:NativeWorldClock)=>void)|null};
export type NativeMapAngle={firstWord:number;secondWord:number;activeByte:number;angle:number};
export type NativeWorldLoopState={flags:number;markerByte:number;movementDelta:number;mapAngleSpeed:number;mapAngles:readonly NativeMapAngle[]};
export type NativeWorldPreparation={readonly pending:boolean;readonly error:unknown|null};
export type NativeWorldSystems={
 /** Browser adaptation: view over the existing resource/script owners. */
 preparation:NativeWorldPreparation;
 /** Required only if phase3 suspends: resume the existing LIN phase, including
  * acknowledgement of ready commands, without repeating actor updates. */
 resumePhase3?:((clock:NativeWorldClock)=>void)|null;
 /** BBA50 resource-manager check/pump, including its actual side effects. */
 managerBusy:()=>boolean;
 /** BBA90 callback+144, gated by byte152; phases3/4 share that callback. */
 managerPhaseEnabled:()=>boolean;managerPhase:((phase:3|4)=>void)|null;
 /** FB350 ->F9AF0. Must process the shared body, not a copied player state. */
 body:(body:NativeWorldPhysics,bodies:readonly NativeWorldPhysics[],clock:NativeWorldClock)=>void;
 /** 1014B0 model/channel owner, including actual resolved banks. */
 modelMotion:(model:NativeWorldModel,clock:NativeWorldClock)=>void;
 /** BC380 collision capsules after pose update. */
 actorBounds:(actor:NativeWorldActor)=>void;
 /** FD470 emitter state and FD920 particle update, in source order. */
 particleEmitters:(clock:NativeWorldClock)=>void;particleUpdate:(clock:NativeWorldClock)=>void;
 /** 12A900; ASM002ACA passes literal .5, not a lost floating delta. */
 postEffects:(amount:number,clock:NativeWorldClock)=>void;
};
export class NativeWorldLoop {
 readonly state:NativeWorldLoopState;readonly systems:NativeWorldSystems;
 readonly pool:readonly (NativeActorPoolSlot|null)[];
 readonly cameraCandidates:NativeCameraCandidates;
 private orderedActors:()=>Iterable<NativeWorldActor>;
 private bodies:NativeWorldPhysics[]=[];
 /** Borrow the current FB350 body list during phase 4. The next tick reuses it. */
 get collisionBodies():readonly NativeWorldPhysics[]{return this.bodies;}
 private running=false;private suspendedClock:NativeWorldClock|null=null;private fault:unknown=null;lastFrameComplete=false;
 constructor(state:NativeWorldLoopState,pool:readonly (NativeActorPoolSlot|null)[],orderedActors:()=>Iterable<NativeWorldActor>,systems:NativeWorldSystems,cameraCandidates:NativeCameraCandidates){
  if(pool.length>256||state.mapAngles.length!==4)throw new Error('Native actor-pool/map-angle capacity mismatch');
  this.state=state;this.pool=pool;this.orderedActors=orderedActors;this.systems=systems;this.cameraCandidates=cameraCandidates;
 }
 /** 002850/BC2D0 use pool order;0028A0 uses world linked-list order.
  * Supplying two views over the SAME actors preserves that distinction. */
 updateActors(clock:NativeWorldClock){
  const s=this.state;s.markerByte=0;s.movementDelta=f(f(clock.floatingDelta)*f(.03125));
  if(this.systems.managerBusy())return false;
  if(!(s.flags&0x10))for(let i=0;i<this.pool.length;i++){const entry=this.pool[i];if(entry&&(entry.actor.serial??entry.active)&&entry.update&&!(entry.actor.stageFlags&0x10))entry.update(entry.actor,clock);}
  this.phase(3);
  return true;
 }
 private phase(phase:3|4){if(this.systems.managerPhase&&this.systems.managerPhaseEnabled())this.systems.managerPhase(phase);}
 /** Returns the current shared body list. Caller must not retain a snapshot
  * expectation: its storage is reused next update to avoid frame allocations. */
 updateWorld(clock:NativeWorldClock):readonly NativeWorldPhysics[]{
  const s=this.state;if(s.flags&0x200000)return this.bodies;
  this.bodies.length=0;s.movementDelta=f(f(clock.floatingDelta)*f(.03125));
  for(const actor of this.orderedActors()){const p=actor.physics;if(p&&!(p.flags&0x90)&&!(actor.stageFlags&2))this.bodies.push(p);}
  const paused=!!(s.flags&1)&&!(s.flags&2);
  if(!(s.flags&0x8000))for(const actor of this.orderedActors()){
   // Native signed16(stageFlags)<0, rather than signed32 of all actor flags.
   if(actor.stageFlags&2||paused&&!(actor.stageFlags&0x8000))continue;
   if(actor.physics){this.systems.body(actor.physics,this.bodies,clock);
    if(actor.model){const p=actor.physics,m=actor.model;for(let i=0;i<3;i++)m.position[i]=p.position[i];m.groundHeight=p.support?p.support.groundHeight:p.groundHeight;}}
   if(actor.model){const model=actor.model;this.systems.modelMotion(model,clock);model.flags&=0xefff;
    // The parent check really follows the unconditional clear in native code.
    if(model.parent&&!(model.parent.flags&0x1000))model.flags&=0xefff;}
   this.systems.actorBounds(actor);
  }
  this.phase(4);if(this.systems.preparation.pending||this.systems.preparation.error!==null)throw this.systems.preparation.error??Error('Native phase4 asynchronous continuation owner unavailable');this.systems.particleEmitters(clock);this.systems.particleUpdate(clock);this.systems.postEffects(.5,clock);
  if(!(s.flags&0x8800))for(const angle of s.mapAngles)if(angle.firstWord&&angle.secondWord&&angle.activeByte)angle.angle=nativeWrapAngle(f(f(f(clock.normalizedDelta)*f(s.mapAngleSpeed))+f(angle.angle)));
  return this.bodies;
 }
 /** Explicit camera-owner stage:0583C0 collects after its native caller has
  * reached it. No invented camera mode/input or unconditional frame dispatch. */
 collectCameraCandidates(){return collectNativeCameraCandidates(this.orderedActors(),this.state.flags,this.cameraCandidates);}
 /** Root owner may call these together when its recovered main dispatch does.
  * No fixed timestep, FPS cap or browser input guesses are introduced here. */
 advance(clock:NativeWorldClock){
  if(this.running)throw new Error('Native world frame cannot reenter');if(this.fault!==null)throw this.fault;this.lastFrameComplete=false;if(this.systems.preparation.error!==null){this.fault=this.systems.preparation.error;throw this.fault;}if(this.systems.preparation.pending)return this.bodies;
  if(!Number.isFinite(clock.floatingDelta)||!Number.isFinite(clock.normalizedDelta)||!Number.isInteger(clock.integerDelta)||clock.integerDelta<0)throw new Error('Explicit native world clock required');
  this.running=true;try{const frameClock=this.suspendedClock??{...clock};if(!this.suspendedClock){this.updateActors(frameClock);if(this.systems.preparation.error!==null)throw this.systems.preparation.error;if(this.systems.preparation.pending){if(!this.systems.resumePhase3)throw Error('Native suspended phase3 LIN continuation owner unavailable');this.suspendedClock=frameClock;return this.bodies;}}else{this.systems.resumePhase3!(frameClock);if(this.systems.preparation.error!==null)throw this.systems.preparation.error;if(this.systems.preparation.pending)return this.bodies;}this.suspendedClock=null;const result=this.updateWorld(frameClock);this.lastFrameComplete=true;return result;}catch(error){this.fault=error;throw error;}finally{this.running=false;}
 }
}
