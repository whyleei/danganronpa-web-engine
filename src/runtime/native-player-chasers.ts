import {NativePoolActor,NativeActorBody} from './native-actor-pool.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeGameState} from './native-game-state.ts';
import {bindNativePlayerMotionBanks,initializeNativePlayerChannels,requestNativePlayerMotion} from './native-player-motion-request.ts';
import {nativeDegreesToRadians,normalizeNativeCameraAngle} from './native-camera.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeWorldPhysics} from './native-world-state.ts';
import type {NativeMapCollision,NativeFloorSample} from './native-map-collision.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';
import {applyNativeActorMotion,applyNativePlayerSurface} from './native-player-post-motion.ts';
import {nativeActorContactMovement,nativeBodyMovementView,readNativeActorMovement,writeNativeActorMovement} from './native-body-movement.ts';
import {nativeAccelerate,nativeAngleDifference,nativeBearing,nativeDecelerate,nativeLength3,nativePushLinkedActor,nativeTurn,nativeWrapAngle,type Point3} from './player-controller.ts';
import {nativeAiAngleWithin,nativeEnemyTargetReachable} from './native-enemy-ai.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
const f=Math.fround;
const nextWaypoint=(index:number)=>(index+1)&255;
const aimSideAngles=[45,-45,75,-75] as const;
const aimClearancePitch=new Float32Array(new Uint32Array([0xbe567750]).buffer)[0]; // Steam 20DF64.
function distanceXY(a:ArrayLike<number>,b:ArrayLike<number>){
 const dx=f(a[0]-b[0]),dy=f(a[1]-b[1]);
 return f(f(dx*dx)+f(dy*dy));
}
export const NATIVE_CHASER_DOOR_CUES=[824,816] as const;
export const NATIVE_CHASER_CROSSING_CUES=[1093,1098,816,824] as const;
export const NATIVE_CHASER_AIM_CUE=825;
export const NATIVE_CHASER_HIT_CUES=[785,816,787,817,73,153] as const;
export const NATIVE_CHASER_GAS_EFFECT=20;
type ChaserSound={stop:()=>void};
type ChaserRuntime={
 globals:NativePlayerStartupGlobals;motion:NativeModelMotion;random:NativeRandom;
 collision:()=>NativeMapCollision|null;cue:(id:number)=>void;
 hitVoice?:(id:number,position:Point3)=>void;
 hitLoop?:(id:number,position:Point3)=>ChaserSound;
 prepareHitEffect?:()=>Promise<void>;
 hitEffect?:(position:Point3)=>NativeEmitterHandle|undefined;
 resetCamera?:(heading:number)=>void;
};
type ChaserHitResources={shock?:ChaserSound;gas?:ChaserSound;gasPosition?:Point3;emitter?:NativeEmitterHandle};
type ChaserDefense={
 sample:(weapon:NativePoolActor,clock:NativeWorldClock)=>void;
 fire:(weapon:NativePoolActor,clock:NativeWorldClock)=>void;
};
/** 024340,063EB0,064710/063840. All actors, banks and list membership
 * belong to the existing factory/pool. No separate follower/player engine. */
export class NativePlayerChasers<T>{
 readonly trace:string[]=[];
 private chars:DataView;private params:DataView;private paramBase:number;
 private factory:NativePlayerCreation<T>;private game:NativeGameState;private characters:Uint8Array;
 private placement:NativeActorPlacement;private runtime:ChaserRuntime;
 private readonly movementViews=new WeakMap<NativeActorBody,ReturnType<typeof nativeBodyMovementView>>();
 private readonly targetGenerations=new WeakMap<NativePoolActor,number>();
 private readonly hits=new WeakMap<NativePoolActor,ChaserHitResources>();
 private readonly floor:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private aimWorld?:{pose:NativeModelPose;bodies:()=>readonly NativeWorldPhysics[];defense?:ChaserDefense};
 private readonly aimJoint=new Float32Array(3);
 private door?:{actor:NativePoolActor;generation:number;target:NativePoolActor;targetGeneration:number};
 constructor(factory:NativePlayerCreation<T>,game:NativeGameState,characters:Uint8Array,params:Uint8Array,
  placement:NativeActorPlacement,runtime:ChaserRuntime){
  this.factory=factory;this.game=game;this.characters=characters;this.placement=placement;this.runtime=runtime;
  this.chars=new DataView(characters.buffer,characters.byteOffset,characters.length);
  this.params=new DataView(params.buffer,params.byteOffset,params.length);
  this.paramBase=Number(this.params.getBigUint64(24,true));
 }
 bindAimWorld(pose:NativeModelPose,bodies:()=>readonly NativeWorldPhysics[],defense?:ChaserDefense){
  if(this.aimWorld)throw Error('Native chaser aim world already bound');
  this.aimWorld={pose,bodies,defense};
 }
 private row(id:number){const base=Number(this.chars.getBigUint64(24,true)),count=this.chars.getUint32(32,true);if(id<0||id>=count||base+72*(id+1)>this.chars.byteLength)throw Error('Native063EB0 CHARACTER row unavailable');return base+72*id;}
 private flag500(){return !!(this.game.flags[500>>>5]>>>(500&31)&1);}
 enter(actor:NativePoolActor,target:NativePoolActor|null){const w=actor.workView,bones=actor.work.slice(32,40);actor.work.fill(0,0,176);actor.work.set(bones,32);actor.followTarget=null;actor.followHistory=null;if(this.flag500()){this.enterScriptedPursuit(actor);return;}if(actor.characterId>=1&&actor.characterId<=3){for(const [bit,slot]of [[2,2],[8,3]])if(this.game.work[22]&bit){const m=actor.attachments[slot]?.model;if(!m)throw Error('Native063EB0 attachment model unavailable');m.float(120,0);m.float(124,0);}}const row=this.row(actor.characterId);for(const [from,to]of [[40,52],[44,48],[48,60],[52,56],[56,64],[60,76]])w.setUint32(to,this.chars.getUint32(row+from,true),true);if(!actor.model)throw Error('Native063EB0 model unavailable');w.setUint32(72,actor.model.u32(4),true);w.setUint32(68,actor.model.u32(4),true);actor.followTarget=target;actor.followHistory=new Float32Array(768);w.setUint16(108,0,true);w.setUint16(110,0,true);if(target){if(!target.model)throw Error('Native063EB0 follow target model unavailable');actor.followHistory.set(target.model.position,0);this.targetGenerations.set(actor,target.allocationGeneration);}for(const o of [160,156,164])w.setInt32(o,-1,true);actor.flags&=~0x10;requestNativePlayerMotion(actor,0,0,false,true);initializeNativePlayerChannels(actor);this.trace.push('063EB0-follow-history');}
 /** 064570 replaces attachments on the same chaser and installs 0636A0. */
 private enterScriptedPursuit(actor:NativePoolActor){
  const pool=this.factory.pool,g=this.runtime.globals,model=actor.model;
  if(!model||!this.runtime.resetCamera||this.paramBase+948>this.params.byteLength)
   throw Error('Native064570 scripted chaser setup unavailable');
  const equip=(child:NativePoolActor,bone:number)=>{
   if(!child.model)throw Error('NativeBCAC0 chaser attachment model unavailable');
   child.model.parent=model;child.model.word(224,bone);child.model.position.fill(0);
  };
  const weapon=actor.attachments[2],previous=actor.attachments[3];
  if(weapon)equip(weapon,130);
  if(previous){
   if(previous.model){previous.model.parent=null;previous.model.word(224,-1);}
   pool.lifecycle.release(previous);actor.attachments[3]=null;
   const child=pool.allocate(250,1);actor.attachments[3]=child;
   if(child)equip(child,56);
  }
  this.placement.place(actor,[g.readFloat(0x317e20),g.readFloat(0x317e24),g.readFloat(0x317e28)],2);
  const heading=g.readFloat(0x317e2c);
  model.heading=heading;model.placementRevision++;
  this.runtime.resetCamera(heading);
  actor.update=(a,clock)=>this.updateScriptedPursuit(a as NativePoolActor,clock);
  actor.workView.setInt32(116,Math.imul(1920,this.params.getInt32(this.paramBase+940,true)),true);
  this.game.work[34]=0;
  this.trace.push('064570-scripted-pursuit');
 }
 private updateScriptedPursuit(actor:NativePoolActor,clock:NativeWorldClock){
  const actors=this.factory.pool.lifecycle,g=this.runtime.globals,model=actor.model,channel=model?.channels[0];
  if(!model||!channel||!actors.owns(actor)||actors.players.chasers[0]!==actor)
   throw Error('Native0636A0 scripted chaser unavailable');
  const phase=this.game.work[34],player=actors.players.player,work=actor.workView;
  if(phase===0){if(channel.clip!==0)this.request(actor,0);return;}
  if(phase===1&&this.flag500()){
   if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native0612F0 scripted player unavailable');
   g.cameraActor=player;g.float(0x2e44ec,player.model.heading);
   player.workView.setInt32(92,this.params.getInt32(this.paramBase+936,true)<<6,true);
   this.game.work[34]=2;
  }else if(phase===3){
   const remaining=work.getInt32(116,true);
   if(remaining>0){
    if(channel.clip!==0)this.request(actor,0);
    work.setInt32(116,remaining-clock.integerDelta,true);
    if(player instanceof NativePoolActor&&player.model&&distanceXY(player.model.position,model.position)<=this.distanceTuning(944))
     this.game.work[34]=4;
   }else if(channel.clip!==1)this.request(actor,1,true);
   else if(channel.flags&4&&channel.commands&0x1000000)this.game.work[34]=5;
  }
  applyNativeActorMotion(actor,clock.floatingDelta);
  applyNativePlayerSurface(actor,g,this.runtime.collision(),this.floor,clock.integerDelta);
 }
 async create(current:()=>boolean=()=>true){
  const pool=this.factory.pool,actors=pool.lifecycle,owners=actors.players;
  if(this.flag500())this.game.chaserSlots.set([1,0]);
  for(let slot=0;slot<2;slot++){
   const id=this.game.chaserSlots[slot];
   if(!id)continue;
   if(owners.chasers[slot])throw Error('Native024340 chaser slot still owned');
   if(id===93&&this.runtime.prepareHitEffect)await this.runtime.prepareHitEffect();
   if(!current())throw Error('Native024340 chaser context cancelled');
   const actor=await this.factory.createCharacter(id,current,true);
   if(!actor)continue;
   const generation=actor.allocationGeneration;
   try{
    if(!current())throw Error('Native024340 chaser context cancelled');
    if(!actor.physics)throw Error('Native024340 body unavailable');
    if(owners.chasers[slot])throw Error('Native024340 chaser slot changed during allocation');
    owners.chasers[slot]=actor;
    actor.flags|=2;actor.physics.ignoreMask|=0x0d000000;
    for(const part of [actor,...actor.attachments])if(part?.physics)part.physics.flags|=0x8000;
    actor.update=(a,c)=>this.update(a as NativePoolActor,c);
    this.enter(actor,(slot===0?owners.player:owners.chasers[0]) as NativePoolActor|null);
    actor.stateId=2;
    const bank=id>=1&&id<=3?(this.flag500()?55:this.game.work[22]&1?7:6):this.chars.getInt16(this.row(id)+26,true);
    bindNativePlayerMotionBanks(pool,actor,this.characters,bank);
    if(owners.player){
     const distance=f(f(this.params.getInt32(this.paramBase+32,true)*f(.01))*f(.5));
     this.reposition(distance,slot===0?-60:60);
    }
    for(const child of actor.attachments)if(child?.model)child.model.dword(248,child.model.u32(248)|0x1000000);
    this.trace.push('024340-created-'+slot);
   }catch(error){
    if(actors.owns(actor)&&actor.allocationGeneration===generation){
     if(owners.chasers[slot]===actor)owners.chasers[slot]=null;
     this.exit(actor);
     this.factory.releaseAttachments(actor);actors.release(actor);
    }
    throw error;
   }
  }
  this.trace.push('024340-return');
 }
 reposition(distance:number,angleDegrees:number){const owners=this.factory.pool.lifecycle.players,player=owners.player as NativePoolActor|null;if(!player?.model)throw Error('Native064710 player model unavailable');for(let slot=0;slot<2;slot++){const actor=owners.chasers[slot] as NativePoolActor|null;if(!actor)continue;this.setMotionState(actor,0);const angle=normalizeNativeCameraAngle(f(nativeDegreesToRadians(slot?-angleDegrees:angleDegrees)+player.model.heading)),position=player.model.position;this.placement.place(actor,[f(position[0]-f(f(Math.cos(angle))*f(distance))),f(position[1]-f(f(Math.sin(angle))*f(distance))),position[2]],2);this.placement.heading(actor,player.model.heading);}}
 /** 064860/064710 on entry, then 064710/063C20 on landing. */
 moveForTraversal(active:boolean,door=false){
  this.reposition(.8,active&&!door?70:-30);
  if(active)this.pauseForCrossing();
  else this.resetTraversalHistory();
 }
 /** 064860 stops recording follow points during the player's crossing. */
 pauseForCrossing(){
  for(const chaser of this.factory.pool.lifecycle.players.chasers){
   if(!(chaser instanceof NativePoolActor))continue;
   const work=chaser.workView;
   work.setUint32(112,work.getUint32(112,true)|1,true);
  }
 }
 /** 063D90 starts the first companion's crossing from the player's entry edge. */
 followCrossing(position:Point3,heading:number){
  const actor=this.factory.pool.lifecycle.players.chasers[0];
  if(!actor)return;
  if(!(actor instanceof NativePoolActor)||!actor.followHistory)throw Error('Native 063D90 chaser history unavailable');
  const work=actor.workView;
  actor.followHistory.set(position,0);
  work.setUint16(108,0,true);work.setUint16(110,0,true);
  work.setInt16(136,0,true);work.setInt16(138,heading,true);
  work.setUint32(112,work.getUint32(112,true)&~0x34,true);
  this.setMotionState(actor,4);
 }
 /** 063A80 (state 9 only), 064710, then 063C20. */
 finishCrossing(firstChaserCrossed:boolean){
  const actor=this.factory.pool.lifecycle.players.chasers[0];
  if(firstChaserCrossed&&actor instanceof NativePoolActor){
   for(const part of [actor,...actor.attachments])if(part?.model)part.model.flags&=~0x40;
   this.setMotionState(actor,0);
   this.request(actor,0,false,true);
  }
  this.reposition(.8,-30);
  this.resetTraversalHistory();
 }
 /** 064660 clears following and combat history before the first chaser joins the ending. */
 beginBigBangEnding(){
  const {chasers}=this.factory.pool.lifecycle.players,first=chasers[0];
  if(!first)return;
  if(!(first instanceof NativePoolActor))throw Error('Native 064660 ending chaser unavailable');
  this.resetTraversalHistory();
  for(const chaser of chasers)if(chaser instanceof NativePoolActor){
   const mask=chaser.characterId>=1&&chaser.characterId<=3?4:12;
   chaser.workView.setUint32(112,chaser.workView.getUint32(112,true)&~mask,true);
  }
  this.setMotionState(first,11);
 }
 private resetTraversalHistory(){
  for(const chaser of this.factory.pool.lifecycle.players.chasers){
   if(!chaser)continue;
   if(!(chaser instanceof NativePoolActor))throw Error('Native RECT00 chaser owner unavailable');
   const work=chaser.workView,flags=work.getUint32(112,true);
   const history=chaser.followHistory,target=chaser.followTarget?.model;
   if(!history||!target)throw Error('Native 063C20 chaser history unavailable');
   history.fill(0);history.set(target.position,0);
   work.setUint16(108,0,true);work.setUint16(110,0,true);work.setUint32(112,flags&~0x31,true);
  }
 }
 /** 064800 assigns the door action to the first chaser only. */
 enterDoor(target:NativePoolActor,heading:number){
  const actors=this.factory.pool.lifecycle,actor=actors.players.chasers[0];
  if(!actor)return;
  if(!(actor instanceof NativePoolActor)||!actors.owns(actor)||!actors.owns(target)||!target.model)
   throw Error('Native 064800 chaser/door owner unavailable');
  this.door={actor,generation:actor.allocationGeneration,target,targetGeneration:target.allocationGeneration};
  const work=actor.workView;
  work.setInt16(136,0,true);work.setInt16(138,heading,true);
  work.setUint32(112,work.getUint32(112,true)&~4,true);
  this.setMotionState(actor,5);
 }

 /** 063230 samples the target and dispatches before the common physics step. */
 update(actor:NativePoolActor,clock:NativeWorldClock){
  const actors=this.factory.pool.lifecycle,body=actor.physics,model=actor.model,work=actor.workView,history=actor.followHistory;
  if(!body||!model||!history||!actors.owns(actor)||!actors.players.chasers.includes(actor))
   throw Error('Native063230 published chaser owner unavailable');
  const g=this.runtime.globals,control=g.readDword(0x7ebbc4);
  body.flags=(control&1)?(body.flags&~4)|0x1000:(body.flags&~0x1000)|4;
  const flags=work.getUint32(112,true);
  if(!(flags&1)){
   const target=actor.followTarget;
   if(!target?.model||!actors.owns(target)||target.allocationGeneration!==this.targetGenerations.get(actor))
    throw Error('Native063230 follow target missing or stale');
   const last=work.getUint16(110,true);
   if(distanceXY(target.model.position,this.waypoint(history,last))>=.25){
    const next=nextWaypoint(last);
    history.set(target.model.position,next*3);
    work.setUint16(110,next,true);
   }
  }
  if(actor.characterId>=1&&actor.characterId<=3){
   if(actor.i16(36)<6&&flags&4&&this.defenseTargets(this.activePlayer()).length)this.setMotionState(actor,6);
  }else if(((actor.u16(36)-1)&0xfffd)!==0&&(flags&12)===12){
   const player=actors.players.player;
   if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native063492 player owner unavailable');
   const bearing=nativeBearing([...player.model.position],[...model.position]);
   const limit=Math.abs(nativeAngleDifference(player.model.heading,bearing))>f(Math.PI/2)?4:20.25;
   if(distanceXY(model.position,player.model.position)<=limit){work.setInt16(136,0,true);this.setMotionState(actor,3);}
  }
  if(control&2){work.setUint32(112,work.getUint32(112,true)&~0x2c,true);this.setMotionState(actor,0);}
  if(actor.stageFlags&1){
   actor.word(34,actor.i16(34)-clock.integerDelta);
   if(actor.i16(34)<=0){actor.word(34,0);actor.stageFlags&=~1;}
  }
  if(actor.stageFlags&0x20)work.setInt16(144,Math.max(0,(work.getInt16(144,true)-clock.integerDelta)<<16>>16),true);
  const state=actor.i16(36);
  if(work.getInt16(142,true)!==state){
   work.setInt16(140,0,true);work.setInt32(116,0,true);work.setInt32(120,0,true);
  }
  work.setInt16(142,state,true);
  if(state===0)this.idle(actor,history,clock,!!(control&2));
  else if(state===1)this.reactToHit(actor,history);
  else if(state===2)this.follow(actor,history,clock);
  else if(state===3)this.reactToAim(actor,clock);
  else if(state===4)this.crossWithPlayer(actor,history);
  else if(state===5)this.openDoor(actor);
  else if(state>=6&&state<=9)this.defend(actor,state,clock);
  else if(state===11){
   actor.stageFlags=(actor.stageFlags&~9)|1;
   if(model.channels[0]?.clip!==170)this.request(actor,170,true,true);
  }
  else throw Error('Native063665 chaser movement state unavailable: '+state);
  applyNativeActorMotion(actor,clock.floatingDelta);
  applyNativePlayerSurface(actor,g,this.runtime.collision(),this.floor,clock.integerDelta);
 }

 private waypoint(history:Float32Array,index:number):Point3{
  const at=index*3;
  if(index>255)throw Error('Native chaser history index outside ring');
  return [history[at],history[at+1],history[at+2]];
 }
 private setMotionState(actor:NativePoolActor,state:number){
  actor.word(38,actor.u16(36));actor.word(36,state);
 }
 private distanceTuning(offset:number){
  const metres=f(this.params.getInt32(this.paramBase+offset,true)*f(.01));
  return f(metres*metres);
 }
 private request(actor:NativePoolActor,clip:number,stop=false,noMerge=false){
  requestNativePlayerMotion(actor,clip,0,stop,noMerge,this.runtime.motion);
 }
 /** 0622A0 holds the crossing clip until the player resets the follow route. */
 private crossWithPlayer(actor:NativePoolActor,history:Float32Array){
  const work=actor.workView,model=actor.model!,channel=model.channels[0]!;
  const phase=work.getInt16(136,true);
  actor.stageFlags|=1;
  if(phase===0){
   if(!this.runtime.motion.findClip(model,55))throw Error('Native 0622A0 chaser crossing clip unavailable');
   actor.physics!.flags|=0x2080;
   this.placement.place(actor,this.waypoint(history,work.getUint16(108,true)),2);
   this.placement.heading(actor,nativeWrapAngle(nativeDegreesToRadians(work.getInt16(138,true)+180)));
   work.setInt16(136,3,true);
  }else if(phase!==3)throw Error('Native 0622A0 crossing phase unavailable: '+phase);
  if(channel.clip!==55){
   this.request(actor,55,true);
   for(const part of [actor,...actor.attachments])if(part?.model)part.model.flags|=0x40;
  }
  if(channel.flags&4){
   const hero=actor.characterId>=1&&actor.characterId<=3;
   if(hero||actor.characterId===4){
    if(channel.commands&0x1000)this.runtime.cue(hero?1093:816);
    if(channel.commands&0x2000)this.runtime.cue(hero?1098:824);
   }
  }
 }
 /** 061610 consumes the hit already published through the actor words. */
 private reactToHit(actor:NativePoolActor,history:Float32Array){
  const work=actor.workView,model=actor.model!,body=actor.physics!,channel=model.channels[0]!;
  const position:Point3=[...model.position],phase=work.getInt16(140,true);
  actor.stageFlags=(actor.stageFlags&0xfff6)|1;
  const finish=()=>{body.flags&=~0x4000;this.setMotionState(actor,0);};
  if(phase===0){
   const type=actor.i16(1370),hero=actor.characterId>=1&&actor.characterId<=3,ally=actor.characterId===4;
   const voice=(id:number)=>{
    if(!this.runtime.hitVoice)throw Error('Native061610 positional voice owner unavailable');
    this.runtime.hitVoice(id,[position[0],position[1],f(position[2]+f(1.2))]);
   };
   if(type===9){
    const start=this.runtime.hitLoop;
    if(!start)throw Error('Native061610 shock audio owner unavailable');
    this.request(actor,180,false,true);
    const resources=this.hitResources(actor);
    this.stopHitResources(actor,'shock');
    resources.shock=start(73,position);
    work.setInt32(164,1,true);
    actor.word(34,1920*this.params.getUint16(this.paramBase+472,true));
    work.setInt16(140,5,true);
    if(hero||ally)voice(hero?787:817);
    return;
   }
   const angle=nativeAngleDifference(model.heading,nativeBearing(position,[actor.f32(40),actor.f32(44),actor.f32(48)]));
   const front=angle>=-f(Math.PI/2)&&angle<f(Math.PI/2);
   if(actor.characterId===93){
    if(type===4){
     const {hitEffect,hitLoop}=this.runtime;
     if(!hitEffect||!hitLoop)throw Error('Native061610 gas effect/audio owner unavailable');
     const resources=this.hitResources(actor);
     this.stopHitResources(actor,'gas');
     const emitter=hitEffect(position);
     try{resources.gas=hitLoop(153,position);}
     catch(error){emitter?.cancelBeforeUpdate();throw error;}
     resources.gasPosition=position;resources.emitter=emitter;
     work.setInt32(156,1,true);work.setInt32(160,emitter?1:-1,true);
     work.setInt32(116,work.getInt16(110,true),true);
     this.request(actor,170,false,true);
    }else this.request(actor,type===5||type===6?0:channel.clip===18?29:front?32:31,true,true);
   }else{
    const strong=type===8||type===18||type===20;
    if(type===20)body.flags|=0x4000;
    this.request(actor,strong?(front?50:49):(front?30:29),true,true);
    if(hero||ally)voice(hero?785:816);
   }
   work.setInt16(140,1,true);
  }else if(phase===1){
   if(actor.characterId===93){
    if(channel.clip===170){
     const last=work.getInt16(110,true),flags=work.getUint32(112,true);
     if(last!==work.getInt32(116,true)&&!(flags&3)&&
      (flags&0x20||distanceXY(position,this.waypoint(history,last))>=this.distanceTuning(28))){
      this.stopHitResources(actor,'gas');
      this.setMotionState(actor,0);
     }else{
      const resources=this.hits.get(actor);
      resources?.emitter?.move(position);
      const soundPosition=resources?.gasPosition;
      if(soundPosition)soundPosition.splice(0,3,...position);
     }
    }else if(channel.flags&1){
     if(channel.clip===29){this.request(actor,18);this.setMotionState(actor,3);}
     else this.setMotionState(actor,0);
    }
   }else if(channel.flags&1){
    if(channel.clip===49||channel.clip===50){
     this.request(actor,channel.clip===50?44:43);
     actor.word(34,480);work.setInt16(140,2,true);
    }else finish();
   }
  }else if(phase===2){
   if(actor.i16(34)<=0){this.request(actor,channel.clip===44?46:45,true);work.setInt16(140,3,true);}
  }else if(phase===3){
   if(channel.flags&1)finish();
  }else if(phase===5){
   if(actor.i16(34)<=0){
    this.stopHitResources(actor,'shock');
    work.setInt16(144,1920*this.params.getUint16(this.paramBase+476,true),true);
    actor.stageFlags|=0x20;
    finish();
   }
  }else throw Error('Native061610 chaser hit phase unavailable: '+phase);
 }
 private hitResources(actor:NativePoolActor){
  const existing=this.hits.get(actor);
  if(existing)return existing;
  const resources:ChaserHitResources={};
  this.hits.set(actor,resources);
  return resources;
 }
 private stopHitResources(actor:NativePoolActor,kind:'shock'|'gas'){
  const resources=this.hits.get(actor),work=actor.workView;
  resources?.[kind]?.stop();
  if(resources)delete resources[kind];
  work.setInt32(kind==='shock'?164:156,-1,true);
  if(kind==='gas'){
   resources?.emitter?.stop();
   if(resources){delete resources.emitter;delete resources.gasPosition;}
   work.setInt32(160,-1,true);
  }
 }
 private activePlayer(){
  const player=this.factory.pool.lifecycle.players.player;
  if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native chaser player owner unavailable');
  return player;
 }

 /** 040460/041870, the chaser query with mask 4/16 and nearest-first order. */
 private defenseTargets(player:NativePoolActor){
  const actors=this.factory.pool.lifecycle,position:Point3=[...player.model!.position],collision=this.runtime.collision();
  const limit=this.distanceTuning(40);
  const targets:{actor:NativePoolActor;distance:number}[]=[];
  for(const controller of actors.players.controllers){
   if(!controller)continue;
   const target=controller.actor;
   if(!(target instanceof NativePoolActor)||!target.model||!actors.owns(target))throw Error('Native040460 invalid enemy controller actor');
   if(!target.workView.getInt16(80,true)||!(target.flags&4)||target.flags&16)continue;
   const squared=distanceXY(position,target.model.position);
   if(squared>=limit)continue;
   const angle=nativeBearing(position,[...target.model.position]),start=nativeWrapAngle(f(angle+f(-3.1241393)));
   const end=nativeWrapAngle(f(angle+f(Math.PI)));
   if(!nativeAiAngleWithin(0,start,end))continue;
   if(!collision)throw Error('Native027C90 chaser collision owner unavailable');
   if(nativeEnemyTargetReachable(player,target,collision,()=>actors.ordered(),this.floor,f(Math.sqrt(squared))))
    targets.push({actor:target,distance:squared});
  }
  return targets.sort((a,b)=>a.distance-b.distance);
 }

 private faceDefenseTarget(actor:NativePoolActor,target:Point3,clock:NativeWorldClock,multiplier:number){
  const work=actor.workView,model=actor.model!,movement=readNativeActorMovement(work);
  movement.turnRate=f(movement.turnRate*multiplier);
  const {heading}=nativeTurn(movement,{targetHeading:nativeBearing([...model.position],target),normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:.06981316953897476});
  model.heading=actor.physics!.heading=heading;
  writeNativeActorMovement(work,movement);
 }
 private defenseFocus(player:NativePoolActor):Point3{
  const {position,heading}=player.model!,distance=f(.3);
  return [f(position[0]+f(f(Math.cos(heading))*distance)),f(position[1]+f(f(Math.sin(heading))*distance)),position[2]];
 }
 /** 625B0/62710/62D00/62D50 share the canonical channel and weapon. */
 private defend(actor:NativePoolActor,state:number,clock:NativeWorldClock){
  const work=actor.workView,model=actor.model!,channel=model.channels[0]!;
  const player=this.activePlayer();
  if(state===6){
   if(channel.clip!==124)this.request(actor,124,true);
   this.faceDefenseTarget(actor,this.defenseFocus(player),clock,1);
   if(channel.flags&1){
    work.setInt16(146,0,true);work.setBigUint64(148,0n,true);
    this.setMotionState(actor,7);
   }
   return;
  }
  if(state===8){
   if(channel.clip!==127)this.request(actor,127,true);
   if(channel.flags&1)this.setMotionState(actor,0);
   return;
  }
  const world=this.aimWorld,weapon=actor.attachments[2];
  if(!world?.defense||!weapon?.model)throw Error('Native062710 chaser defense weapon owner unavailable');
  if(state===9){
   if(channel.clip!==128){world.defense.fire(weapon,clock);this.request(actor,128,true);}
   if(channel.flags&1)this.setMotionState(actor,7);
   return;
  }
  weapon.word(1370,0);
  world.defense.sample(weapon,clock);
  if(channel.clip===125)work.setInt32(116,work.getInt32(116,true)+clock.integerDelta,true);
  else{this.request(actor,125);this.resetDefenseTimer(work);}
  const targets=this.defenseTargets(player);
  const focus:Point3=targets.length>=2?[...targets[0].actor.model!.position]:this.defenseFocus(player);
  this.faceDefenseTarget(actor,focus,clock,.5);
  if(!(model.flags&0x1000))world.pose.evaluate(model,clock);
  if(work.getInt16(146,true)>0){
   this.advanceDefenseSway(work);
   world.pose.setJointRotation(model,3,[0,0,nativeDegreesToRadians(work.getFloat32(148,true))],1);
  }else{
   world.pose.clearJointTimer(model,3);
   if(!(work.getUint32(112,true)&4)){this.setMotionState(actor,8);return;}
   if(work.getInt32(116,true)<work.getInt32(120,true))return;
   const sway=this.runtime.random.inclusive(0,99)<20;
   if(targets.length>=2)this.setMotionState(actor,9);
   else if(sway){
    work.setFloat32(148,0,true);work.setFloat32(152,1.2,true);work.setInt16(146,1,true);
   }
   this.resetDefenseTimer(work);
  }
 }

 private resetDefenseTimer(work:DataView){
  work.setInt32(116,0,true);
  work.setInt32(120,1920+this.runtime.random.inclusive(0,60),true);
 }
 private advanceDefenseSway(work:DataView){
  const phase=work.getInt16(146,true);
  if(phase===2||phase===4){
   if(work.getInt32(116,true)>=work.getInt32(120,true)){
    work.setInt32(116,0,true);work.setInt16(146,phase+1,true);
   }
   return;
  }
  const speed=work.getFloat32(152,true),yaw=f(work.getFloat32(148,true)+speed);
  work.setFloat32(148,yaw,true);
  if(phase===5&&yaw>=0){work.setBigUint64(148,0n,true);work.setInt16(146,0,true);this.resetDefenseTimer(work);}
  else if((phase===1&&yaw>=10)||(phase===3&&yaw<=-10)){
   work.setFloat32(148,phase===1?10:-10,true);work.setFloat32(152,phase===1?-2:1.5,true);
   work.setInt32(116,0,true);work.setInt32(120,this.runtime.random.inclusive(960,1920),true);
   work.setInt16(146,phase+1,true);
  }else if(phase===3?speed<-.25:speed>.25)work.setFloat32(152,f(speed*f(.9)),true);
 }

 /** 061360 and 063B30 share the same ring, including the off-camera catch-up. */
 private idle(actor:NativePoolActor,history:Float32Array,clock:NativeWorldClock,locked:boolean){
  const model=actor.model!,work=actor.workView,channel=model.channels[0]!;
  if(channel.clip===200){
   if(channel.flags&1){this.request(actor,0);work.setInt32(116,0,true);work.setInt32(120,0,true);}
  }else if(channel.clip===0){
   let delay=work.getInt32(120,true);
   const time=work.getInt32(116,true);
   if(!delay){delay=1920*(this.runtime.random.inclusive(0,5)+3);work.setInt32(120,delay,true);}
   if(time>delay&&this.runtime.motion.findClip(model,200))this.request(actor,200,true);
   work.setInt32(116,time+clock.integerDelta,true);
  }else{
   this.request(actor,0,false,work.getInt32(112,true)<0);
   work.setUint32(112,work.getUint32(112,true)&0x7fffffff,true);
  }
  if(locked)return;
  let flags=work.getUint32(112,true);
  const last=work.getUint16(110,true);
  if(flags&0x10){
   const first=work.getUint16(108,true),advanced=first+5,index=advanced<256?advanced:Math.min(advanced-256,last);
   if(!this.offCamera([...model.position])||!this.offCamera(this.waypoint(history,index)))return;
   this.placement.place(actor,this.waypoint(history,first),2);
   work.setUint16(108,index,true);
   flags&=~0x30;work.setUint32(112,flags,true);
  }
  if(!(flags&3)&&((flags&0x20)||distanceXY(model.position,this.waypoint(history,last))>=this.distanceTuning(28))){
   actor.word(34,0);this.setMotionState(actor,2);
  }
 }

 private offCamera(position:Point3){
  const g=this.runtime.globals,relative:Point3=[f(position[0]-g.readFloat(0x802cc4)),f(position[1]-g.readFloat(0x802cc8)),f(position[2]-g.readFloat(0x802ccc))];
  const length=nativeLength3(relative),inverse=length>=f(.000001)?f(1/length):0;
  const forward=[g.readFloat(0x802cf4),g.readFloat(0x802cf8),g.readFloat(0x802cfc)];
  if(!inverse)return forward[2]<.5;
  const [x,y,z]=relative.map(value=>f(value*inverse));
  const dot=f(f(f(x*forward[0])+f(y*forward[1]))+f(z*forward[2]));
  return dot<.5;
 }

 /** 620F0 plays entry/hold/exit clips in the existing primary channel. */
 private reactToAim(actor:NativePoolActor,clock:NativeWorldClock){
  const work=actor.workView,model=actor.model!,channel=model.channels[0]!,phase=work.getInt16(136,true);
  const actors=this.factory.pool.lifecycle,player=actors.players.player,first=actors.players.chasers[0]===actor;
  if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native620F0 player owner unavailable');
  switch(phase){
   case 0: {
    if(channel.clip===18){work.setInt16(136,2,true);return;}
    this.request(actor,17,true);
    if(actor.characterId===4&&this.runtime.random.inclusive(0,99)<30){
     const bearing=nativeBearing([...player.model.position],[...model.position]);
     if(Math.abs(nativeAngleDifference(bearing,player.model.heading))<=f(Math.PI/2))this.runtime.cue(NATIVE_CHASER_AIM_CUE);
    }
    break;
   }
   case 1:
    if(!(channel.flags&1))return;
    if(first)this.clearAimLine(actor,player,clock);
    this.request(actor,18);
    break;
   case 2:
    if(work.getUint32(112,true)&4){if(first)this.clearAimLine(actor,player,clock);return;}
    this.request(actor,19,true);
    break;
   case 3:
    if(channel.flags&1)this.setMotionState(actor,0);
    return;
   default:throw Error('Native620F0 chaser aim phase unavailable: '+phase);
  }
  work.setInt16(136,phase+1,true);
 }

 /** 0641D0 tests the chaser's head against the published aim line, then
  * tries four placements with the same footprint probe as the world. */
 private clearAimLine(actor:NativePoolActor,player:NativePoolActor,clock:NativeWorldClock){
  if(!(actor.workView.getUint32(112,true)&8))return;
  const g=this.runtime.globals,model=actor.model!,playerModel=player.model!;
  const relative:Point3=[f(model.position[0]-playerModel.position[0]),f(model.position[1]-playerModel.position[1]),f(model.position[2]-playerModel.position[2])];
  const length=nativeLength3(relative);
  if(length>=2.5)return;
  const inverse=length>=f(.000001)?f(1/length):0;
  const dot=inverse?f(f(f(f(relative[0]*inverse)*g.readFloat(0x802cf4))+f(f(relative[1]*inverse)*g.readFloat(0x802cf8)))+
   f(f(relative[2]*inverse)*g.readFloat(0x802cfc))):g.readFloat(0x802cfc);
  if(dot<0)return;
  const world=this.aimWorld,body=actor.physics!,playerBody=player.physics;
  if(!world||!playerBody)throw Error('Native0641D0 chaser aim world unavailable');
  if(!(model.flags&0x1000))world.pose.evaluate(model,clock);
  world.pose.bonePosition(model,7,this.aimJoint,0);
  const dx=f(this.aimJoint[0]-g.readFloat(0x802cc4)),dy=f(this.aimJoint[1]-g.readFloat(0x802cc8)),dz=f(this.aimJoint[2]-g.readFloat(0x802ccc));
  const horizontal=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
  const pitch=f(Math.atan2(dz,horizontal));
  if(nativeAngleDifference(g.readFloat(0x802ce0),pitch)>aimClearancePitch)return;
  const bodies=world.bodies();
  if(!bodies.every(candidate=>candidate instanceof NativeActorBody))throw Error('Native064416 collision body owner unavailable');
  const oldZ=body.position[2],distance=f(f(playerBody.halfX+body.halfX)*1.5),[x,y,z]=playerModel.position;
  body.flags|=0x2000;playerBody.flags|=0x2000;
  body.position[2]=f(oldZ+f(.01));
  let placed=false;
  try{
   for(const degrees of aimSideAngles){
    const angle=normalizeNativeCameraAngle(f(nativeDegreesToRadians(degrees)+playerModel.heading));
    const xx=f(x-f(f(Math.cos(angle))*distance)),yy=f(y-f(f(Math.sin(angle))*distance));
    const floor=this.placement.probePlacementFloor(body,xx,yy,bodies).height;
    if(floor>=1000||Math.abs(f(model.position[2]-floor))>=f(.1))continue;
    this.placement.place(actor,[xx,yy,z],2,bodies);
    placed=true;break;
   }
  }finally{
   if(!placed)body.position[2]=oldZ;
   body.flags&=~0x2000;playerBody.flags&=~0x2000;
  }
 }

 /** 061BD0 follows older headings when the newest target sample turns back. */
 private follow(actor:NativePoolActor,history:Float32Array,clock:NativeWorldClock){
  const model=actor.model!,body=actor.physics!,work=actor.workView;
  actor.word(34,(body.contactFlags&0x34)?actor.i16(34)+clock.integerDelta:0);
  if(actor.i16(34)>1920){
   this.setMotionState(actor,0);work.setUint32(112,(work.getUint32(112,true)&~0x20)|0x10,true);return;
  }
  const last=work.getUint16(110,true),goal=this.waypoint(history,last),position:Point3=[...model.position];
  const dist=distanceXY(position,goal),current=model.channels[0]!.clip;
  const running=dist>=this.distanceTuning(36)||current===5&&dist>=this.distanceTuning(28),clip=running?5:2;
  if(current!==clip)this.request(actor,clip);
  const flags=work.getUint32(112,true),movement=readNativeActorMovement(work);
  let vectors=this.movementViews.get(body);
  if(!vectors){vectors=nativeBodyMovementView(body);this.movementViews.set(body,vectors);}
  let next:Point3|undefined;
  if(flags&0x20){
   const side:Point3=[work.getFloat32(96,true),work.getFloat32(100,true),work.getFloat32(104,true)];
   if(body.contactFlags&0x234||distanceXY(position,side)<.0625)work.setUint32(112,flags&~0x20,true);
   else next=side;
  }else if(dist<this.distanceTuning(32)){
   work.setUint16(108,last,true);work.setUint32(112,flags&~0x10,true);
   if(nativeDecelerate(movement,vectors,{renderHeading:model.heading,normalizedDelta:clock.normalizedDelta}).stopped)this.setMotionState(actor,0);
  }else{
   let cursor=work.getUint16(108,true);
   const bearing=nativeBearing(position,goal);
   next=this.waypoint(history,cursor);
   while(cursor!==last&&Math.abs(nativeAngleDifference(nativeBearing(position,next),bearing))>=f(Math.PI/2)){
    cursor=nextWaypoint(cursor);next=this.waypoint(history,cursor);
   }
   if(distanceXY(position,next)<.25){cursor=nextWaypoint(cursor);next=this.waypoint(history,cursor);}
   work.setUint16(108,cursor,true);
  }
  if(next){
   const turn=nativeTurn(movement,{targetHeading:nativeBearing(position,next),normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:.06981316953897476});
   model.heading=body.heading=turn.heading;
   nativeAccelerate(movement,vectors,{running,movementAngle:turn.heading,facingAngle:turn.heading,analogScale:1,speedMultiplier:1,normalizedDelta:clock.normalizedDelta});
  }
  writeNativeActorMovement(work,movement);
  const contact=nativeActorContactMovement(actor,this.factory.pool.lifecycle);
  if(contact){nativePushLinkedActor(contact.input,0x804,0x10018,.75);contact.commit();}
 }

 /** 062480 opens from the same live POST_OBJ as the player. */
 private openDoor(actor:NativePoolActor){
  const work=actor.workView,phase=work.getInt16(136,true),model=actor.model!;
  actor.stageFlags|=1;
  if(phase===0){
   const lease=this.door;
   if(!lease||lease.actor!==actor||lease.generation!==actor.allocationGeneration||
    lease.targetGeneration!==lease.target.allocationGeneration||!this.factory.pool.lifecycle.owns(lease.target)||!lease.target.model)
    throw Error('Native062480 door owner missing or stale');
   const heading=normalizeNativeCameraAngle(nativeDegreesToRadians(work.getInt16(138,true)+180));
   this.placement.heading(actor,heading);
   this.placement.place(actor,[...lease.target.model.position],2);
   work.setInt16(136,2,true);
  }else if(phase!==2)throw Error('Native062480 door phase unavailable: '+phase);
  const channel=model.channels[0]!;
  if(channel.clip!==56)this.request(actor,56,true);
  if(actor.characterId===4&&(channel.flags&4)){
   if(channel.commands&0x1000)this.runtime.cue(NATIVE_CHASER_DOOR_CUES[0]);
   if(channel.commands&0x2000)this.runtime.cue(NATIVE_CHASER_DOOR_CUES[1]);
  }
  for(const part of [actor,...actor.attachments])if(part?.model)part.model.flags|=0x40;
 }

 /** 063AD0 returns the history and any door lease with the canonical chaser. */
 exit(actor:NativePoolActor){
  this.stopHitResources(actor,'gas');this.stopHitResources(actor,'shock');
  this.hits.delete(actor);
  if(this.door?.actor===actor)this.door=undefined;
  this.targetGenerations.delete(actor);
  actor.followHistory=null;
  const globals=this.runtime.globals,actors=this.factory.pool.lifecycle,player=actors.players.player;
  if(globals.cameraActor===actor)globals.cameraActor=player&&actors.owns(player)?player:null;
 }
}
