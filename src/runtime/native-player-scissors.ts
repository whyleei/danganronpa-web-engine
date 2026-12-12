import {NativePoolActor,type NativeActorPool} from './native-actor-pool.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import {nativeActorContactMovement,readNativeActorMovement,writeNativeActorMovement} from './native-body-movement.ts';
import {nativeBearing,nativeLocomotionPostStep,nativeTurn,nativeWrapAngle} from './player-controller.ts';
import {nativeAiAngleWithin,nativeEnemyTargetReachable} from './native-enemy-ai.ts';
import type {NativeMapCollision,NativeFloorSample} from './native-map-collision.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import {requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';
import {nativeControllerCameraActor} from './native-player-camera.ts';
import {nativeHorizontalMotion} from './native-player-post-motion.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import {NativeFinisherStylePicker,type NativeFinisherPlan} from './native-finisher-selection.ts';

const clips=[[110,111,112,112,112,112],[110,111,113,112,112,112],[110,111,113,114,115,112]];
const kinds=[[15,15,16,16,16,16],[15,15,15,16,16,16],[15,15,15,15,15,16]] as const;
const trails=[[279],[280,281],[282],[294],[283],[287,288,289]];
const voices=[[881,882],[834],[838,842,843],[837],[836],[0]];
const swings=[[118,-1,-1],[119,120,-1],[121,-1,-1],[126,-1,-1],[122,-1,-1],[123,124,125]];
const impacts=[111,111,113,114,112,112];
const f=Math.fround;
const dodgeModel=298;
const chargeModel=286,chargedTrails=[297,284,285],chargeColors=[0xff502050,0xff402060,0xff202080,0xff185060];
export const NATIVE_SCISSOR_MODELS=[...trails.flat(),dodgeModel,chargeModel,...chargedTrails];
export const NATIVE_SCISSOR_EFFECT=122;
export const NATIVE_CHARGED_SCISSOR_EFFECT=123;
export const NATIVE_SCISSOR_CHARGE_AURAS=[130,131,132] as const;
export const NATIVE_SCISSOR_CUES=[...new Set([...voices.flat(),...swings.flat(),...impacts,
 115,116,117,130,131,132,133,134,135,136,832,844,845,846])].filter(id=>id>=0);

type ActorLease={actor:NativePoolActor;generation:number};
type ScissorBindings={
 cue:(id:number)=>void;positioned:(id:number,position:WorldPoint)=>void;
 hit:(target:NativePoolActor,source:WorldPoint,impact:WorldPoint,damage:number,kind:15|16)=>boolean;
 collision:()=>NativeMapCollision|null;
 effect:(id:number,position:WorldPoint,heading:number)=>NativeEmitterHandle|undefined;
 retainLock:(target:NativePoolActor)=>boolean;
};

/** 054C90 borrows the canonical player and motion channel. Only its temporary
 * model actors and the generation-checked facing target live here. */
export class NativePlayerScissors<T>{
 private readonly params:DataView;
 private readonly paramsBase:number;
 private readonly characters:DataView;
 private readonly characterBase:number;
 private readonly pool:NativeActorPool<T>;
 private readonly g:NativePlayerStartupGlobals;
 private readonly motion:NativeModelMotion;
 private readonly random:NativeRandom;
 private readonly bindings:ScissorBindings;
 private readonly finisherStyles=new NativeFinisherStylePicker();
 private readonly floor:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private active?:{player:NativePoolActor;generation:number;state:15|16|18;trails:ActorLease[];target?:ActorLease;emitter?:NativeEmitterHandle};
 private chargeVisual?:{player:NativePoolActor;lease:ActorLease};
 private locked?:{player:NativePoolActor;generation:number;target:ActorLease};
 constructor(pool:NativeActorPool<T>,g:NativePlayerStartupGlobals,params:Uint8Array,characters:Uint8Array,motion:NativeModelMotion,
  random:NativeRandom,bindings:ScissorBindings){
  this.pool=pool;this.g=g;this.motion=motion;this.random=random;this.bindings=bindings;
  this.params=new DataView(params.buffer,params.byteOffset,params.byteLength);
  this.paramsBase=Number(this.params.getBigUint64(24,true));
  this.characters=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
  this.characterBase=Number(this.characters.getBigUint64(24,true));
 }
 private param(offset:number){return this.params.getInt32(this.paramsBase+offset,true);}
 private tier(address:number){return (this.g.readByte(address)<<24)>>24;}
 pressed(){
  const g=this.g;
  if(g.readDword(0x7ebba0)&0x18800000)return false;
  // Browser input has already normalized the mouse and gamepad fire edge.
  return !!(g.readWord(0x80352e)&g.readWord(0x7b92c8));
 }
 dodgePressed(){return !(this.g.readDword(0x7ebba0)&0x18800000)&&!!(this.g.readWord(0x80352e)&this.g.readWord(0x7b92f4));}
 held(){return !(this.g.readDword(0x7ebba0)&0x18800000)&&!!(this.g.readWord(0x80352c)&this.g.readWord(0x7b92c8));}
 private owns(lease:ActorLease){return lease.actor.allocationGeneration===lease.generation&&this.pool.lifecycle.owns(lease.actor);}
 private releaseTrail(lease:ActorLease){
  if(!this.owns(lease))return;
  lease.actor.model!.parent=null;lease.actor.model!.word(224,-1);
  this.pool.lifecycle.release(lease.actor);
 }
 private releaseTrails(trailActors:ActorLease[]){
  for(const lease of trailActors)this.releaseTrail(lease);
  trailActors.length=0;
 }
 releaseAction(player:NativePoolActor){
  if(this.active?.player!==player)return;
  this.active.emitter?.stop();
  this.releaseTrails(this.active.trails);
  this.active=undefined;
 }
 /** 058C70 frees the attack/dodge trails and charge model before stopping +224. */
 releaseScriptEffects(player:NativePoolActor){
  const action=this.active?.player===player?this.active:undefined;
  if(action)this.releaseTrails(action.trails);
  this.releaseCharge(player);
  if(action){
   action.emitter?.stop();
   this.active=undefined;
  }
 }
 private releaseCharge(player:NativePoolActor){
  if(this.chargeVisual?.player!==player)return;
  this.releaseTrail(this.chargeVisual.lease);this.chargeVisual=undefined;
 }
 release(player:NativePoolActor){this.releaseAction(player);this.releaseCharge(player);this.setLock(player,undefined);}
 private clearContacts(){for(const controller of this.pool.lifecycle.players.controllers)if(controller)controller.actor.stageFlags&=~8;}

 private setLock(player:NativePoolActor,target:ActorLease|undefined){
  this.locked=target?{player,generation:player.allocationGeneration,target}:undefined;
  player.workView.setUint8(148,0);
 }
 lockTarget(player:NativePoolActor){
  const lock=this.locked;
  if(lock&&lock.player===player&&lock.generation===player.allocationGeneration&&this.owns(lock.target))return lock.target.actor;
  return null;
 }
 private lockHeld(offset:number){
  return !(this.g.readDword(0x7ebba0)&0x18800000)&&!!(this.g.readWord(offset)&this.g.readWord(0x7b92f8));
 }
 /** 0591A4 holds the current lease, reacquires an invalid controller, and
  * releases a target outside the retention radius or on input release. */
 maintainLock(player:NativePoolActor){
  if(!this.locked)return;
  if(!this.lockHeld(0x80352c)){this.setLock(player,undefined);return;}
  const target=this.lockTarget(player);
  if(!target||!this.bindings.retainLock(target)){
   this.acquireLock(player);return;
  }
  if(target.characterId!==81){
   const a=player.model!.position,b=target.model!.position;
   const dx=f(a[0]-b[0]),dy=f(a[1]-b[1]),range=f(f(this.param(60))/100);
   if(f(f(dx*dx)+f(dy*dy))>f(range*range))this.setLock(player,undefined);
  }
 }
 /** 05650F revalidates after the cutscene without the 0591A4 range check. */
 refreshLockAfterFinisher(player:NativePoolActor){
  if(!this.locked)return;
  if(!this.lockHeld(0x80352c)){this.setLock(player,undefined);return;}
  const target=this.lockTarget(player);
  if(!target||!this.bindings.retainLock(target))this.acquireLock(player);
 }
 requestLock(player:NativePoolActor){
  if(!this.lockHeld(0x80352e))return false;
  this.acquireLock(player);return true;
 }
 /** 048DD0 combines two 040460 searches, then 041870 reorders them around
  * the held target. Its five-model limit applies to the preview only. */
 planFinisher(player:NativePoolActor,multiple:boolean):NativeFinisherPlan|null{
  const target=this.lockTarget(player);
  if(!target?.model||!player.model||!this.pool.lifecycle.owns(player))return null;
  const source:WorldPoint=[...player.model.position],directed=!!(this.g.readDword(0x7ebbc4)&4);
  let actors:NativePoolActor[];
  if(directed){
   const actor=nativeControllerCameraActor(this.pool.lifecycle.players);
   if(!(actor instanceof NativePoolActor)||!this.pool.lifecycle.owns(actor))return null;
   actors=[actor];
  }else{
   const center:WorldPoint=[...target.model.position];
   // Native starts with the target-centered results, then adds unique player-centered ones.
   const aroundTarget=this.finisherCandidates(target,center);
   const aroundPlayer=this.finisherCandidates(target,source);
   actors=[...new Set([...aroundTarget,...aroundPlayer,target])];
   actors.sort((a,b)=>this.finisherDistance(a,center)-this.finisherDistance(b,center));
  }
  if(!multiple)actors.length=1;
  const types=actors.map(actor=>{
   const type=this.characters.getInt16(this.characterBase+72*actor.characterId+2,true);
   return type===77?actor.characterId:type;
  });
  const {style,previewTypes}=this.finisherStyles.pick(types,multiple,this.random);
  return {style,source,previewTypes,directed,targets:actors.map(actor=>({actor,generation:actor.allocationGeneration}))};
 }
 private finisherDistance(actor:NativePoolActor,from:WorldPoint){
  const dx=f(actor.model!.position[0]-from[0]),dy=f(actor.model!.position[1]-from[1]);
  return f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
 }
 private finisherCandidates(locked:NativePoolActor,origin:WorldPoint){
  const actors=this.pool.lifecycle,range=f(this.param(56)*f(.01));
  const matches:{actor:NativePoolActor;distance:number}[]=[];
  for(const controller of actors.players.controllers){
   const actor=controller?.actor;
   if(!(actor instanceof NativePoolActor)||actor===locked||!actor.model||!actors.owns(actor)||
      !actor.workView.getInt16(80,true)||!(actor.flags&4)||(actor.flags&16))continue;
   const dx=f(actor.model.position[0]-origin[0]),dy=f(actor.model.position[1]-origin[1]);
   const squared=f(f(dx*dx)+f(dy*dy));
   if(squared>=f(range*range))continue;
   const bearing=nativeBearing(origin,[...actor.model.position]);
   if(!nativeAiAngleWithin(0,nativeWrapAngle(f(bearing+f(-3.1241393))),nativeWrapAngle(f(bearing+f(Math.PI)))))continue;
   const collision=this.bindings.collision();
   if(!collision)throw Error('Native 048DD0 finisher target collision owner unavailable');
   const distance=f(Math.sqrt(squared));
   if(nativeEnemyTargetReachable(locked,actor,collision,()=>actors.ordered(),this.floor,distance,origin,{ignored:locked,below:3,above:2}))
    matches.push({actor,distance});
  }
  return matches.sort((a,b)=>a.distance-b.distance).map(entry=>entry.actor);
 }
 private acquireLock(player:NativePoolActor){
  if(this.g.readDword(0x7ebbc4)&4){
   const directed=nativeControllerCameraActor(this.pool.lifecycle.players);
   this.setLock(player,directed instanceof NativePoolActor&&directed.id===118&&directed.workView.getUint8(72)===1?
    {actor:directed,generation:directed.allocationGeneration}:undefined);
   return;
  }
  this.setLock(player,this.findTarget(player,player.model!.position,this.g.readFloat(0x2e4408),52));
 }
 /** 05BA77–05BC3F consumes one directional deflection until look returns
  * to neutral. The view and weapon share the same updated actor lease. */
 cycleLock(player:NativePoolActor,origin:WorldPoint,right:boolean){
  const active=this.lockTarget(player);
  if(!active)return;
  const target=this.findTarget(player,origin,this.g.readFloat(0x2e4408),52,-3.1241393,f(Math.PI),active,right?-1:1);
  if(target)this.setLock(player,target);
 }
 private findTarget(player:NativePoolActor,origin:WorldPoint,heading:number,rangeField:number,lower=f(-3.1241393),upper=f(Math.PI),
  excluded?:NativePoolActor,direction?:-1|1){
  const actors=this.pool.lifecycle,radius=f(this.param(rangeField)*f(.01));
  let best=Infinity,result:ActorLease|undefined;
  for(const controller of actors.players.controllers){
   const target=controller?.actor;
   if(!(target instanceof NativePoolActor)||target===excluded||!target.model||!target.workView.getInt16(80,true)||!(target.flags&4)||(target.flags&16))continue;
   const dx=f(target.model.position[0]-origin[0]),dy=f(target.model.position[1]-origin[1]),squared=f(f(dx*dx)+f(dy*dy));
   if(squared>=f(radius*radius))continue;
   const bearing=nativeBearing([...origin],[...target.model.position]);
   if(!nativeAiAngleWithin(heading,nativeWrapAngle(f(bearing+lower)),nativeWrapAngle(f(bearing+upper))))continue;
   const distance=f(Math.sqrt(squared));
   let rank=distance;
   if(direction){
    const angle=nativeWrapAngle(f(bearing-heading)),directed=f(angle*direction);
    rank=directed<0?f(directed+f(2*Math.PI)):directed;
   }
   if(rank>=best)continue;
   const collision=this.bindings.collision();
   if(!collision)throw Error('Native 027C90 scissor target collision owner unavailable');
   if(!nativeEnemyTargetReachable(player,target,collision,()=>actors.ordered(),this.floor,distance,origin))continue;
   best=rank;result={actor:target,generation:target.allocationGeneration};
  }
  return result;
 }
 private facingTarget(player:NativePoolActor){
  const g=this.g,players=this.pool.lifecycle.players,model=player.model!;
  const locked=this.lockTarget(player);
  if(locked)return {actor:locked,generation:locked.allocationGeneration};
  if(g.readDword(0x7ebbc4)&4){
   const aim=nativeControllerCameraActor(players);
   return aim instanceof NativePoolActor?{actor:aim,generation:aim.allocationGeneration}:undefined;
  }
  const movement=g.readFloat(0x803520)!==0&&!(g.readDword(0x7ebba0)&0x18800000);
  const radians=(degrees:number)=>f(f(f(degrees)*f(2*Math.PI))/360);
  const lower=movement?radians(this.param(44)):radians(-179),upper=movement?radians(this.param(48)):f(Math.PI);
  if(movement){
   const heading=nativeWrapAngle(f(g.readFloat(0x80351c)+nativeWrapAngle(f(g.readFloat(0x2e4430)-f(Math.PI/2)))));
   player.physics!.heading=model.heading=heading;
   const work=player.workView;work.setFloat32(68,heading,true);work.setFloat32(72,heading,true);
  }
  return this.findTarget(player,model.position,model.heading,40,lower,upper);
 }
 private allocateTrail(player:NativePoolActor,id:number,stop:boolean,speed?:number){
  const actor=this.pool.allocate(id,9);
  if(!actor)throw Error('Native scissor trail actor pool exhausted');
  const lease={actor,generation:actor.allocationGeneration},model=actor.model!,channel=model.channels[0];
  if(!channel){this.releaseTrail(lease);throw Error('Native scissor trail motion unavailable');}
  model.parent=player.model;model.word(224,0);model.position.fill(0);
  requestNativeActorMotion(actor,0);
  if(stop)channel.flags|=0x20;
  if(speed!==undefined)channel.speed=speed;
  return lease;
 }
 private attachTrails(player:NativePoolActor,modelIds:readonly number[],trailActors:ActorLease[],speed?:number){
  this.releaseTrails(trailActors);
  try{
   for(const id of modelIds)trailActors.push(this.allocateTrail(player,id,true,speed));
  }catch(error){this.releaseTrails(trailActors);throw error;}
 }
 private beginClip(player:NativePoolActor,clip:number,trailActors:ActorLease[]){
  const speed=this.params.getUint8(this.paramsBase+156+4*this.tier(0x7b93dd));
  requestNativePlayerMotion(player,clip,0,true,false,this.motion);
  for(const actor of [player,...player.attachments.slice(0,2)])if(actor?.model?.channels[0])actor.model.channels[0].speed=speed;
  this.attachTrails(player,trails[clip-110],trailActors,speed);
 }
 private beginState(player:NativePoolActor,state:15|16|18){
  if(this.active?.player!==player||this.active.generation!==player.allocationGeneration||this.active.state!==state){
   if(this.active)this.releaseAction(this.active.player);
   this.active={player,generation:player.allocationGeneration,state,trails:[]};
  }
  return this.active;
 }
 /** 0597D1–059A84 stores the warm-up, three charge stages and remainder
  * in the original player work, with one temporary canonical model. */
 advanceCharge(player:NativePoolActor,clock:NativeWorldClock){
  const work=player.workView,state=player.u16(36);
  if(!this.held()||![0,2,15,18].includes(state)){
   work.setInt16(152,32*Math.trunc(f(f(f(this.param(112))/1000)*60)),true);
   if(state!==16){work.setInt16(154,0,true);work.setFloat32(156,0,true);}
   this.releaseCharge(player);return state!==16;
  }
  let replaceAura=false;
  const warmup=work.getInt16(152,true)-clock.integerDelta;
  work.setInt16(152,Math.max(0,warmup),true);
  if(warmup<0){
   let stage=work.getInt16(154,true);
   if(stage<3){
    const offset=[268,296,324][stage]+4*this.tier(0x7b93df);
    const threshold=this.param(108),gain=f(f(this.param(offset)/60)*clock.normalizedDelta);
    let progress=f(work.getFloat32(156,true)+gain);
    if(progress>=threshold){
     this.bindings.positioned(131+stage,[...player.model!.position]);
     work.setInt16(154,++stage,true);progress=f(progress-threshold);replaceAura=true;
    }
    work.setFloat32(156,progress,true);
   }
   if(!this.chargeVisual||!this.owns(this.chargeVisual.lease))this.chargeVisual={player,lease:this.allocateTrail(player,chargeModel,false)};
  }
  if(this.chargeVisual?.player===player){
   const model=this.chargeVisual.lease.actor.model!;
   model.dword(140,chargeColors[work.getInt16(154,true)]);model.dword(248,model.u32(248)|0x400000);
  }
  return replaceAura;
 }
 update(player:NativePoolActor,pose:NativeModelPose,clock:NativeWorldClock){
  this.requestLock(player);
  const {g,pool}=this,model=player.model!,work=player.workView,channel=model.channels[0]!;
  const grade=this.tier(0x7b93dc),combo=work.getInt16(124,true),clip=clips[grade]?.[combo];
  if(clip===undefined)throw Error('Native 054C90 scissor combo tier unavailable');
  const active=this.beginState(player,15);
  for(const chaser of pool.lifecycle.players.chasers)if(chaser instanceof NativePoolActor)
   chaser.workView.setUint32(112,chaser.workView.getUint32(112,true)|4,true);
  if(channel.clip!==clip){
   active.target=this.facingTarget(player);
   this.beginClip(player,clip,active.trails);
   work.setUint16(126,0,true);this.clearContacts();
   const cues=voices[clip-110];this.bindings.cue(cues[this.random.inclusive(0,cues.length-1)]);
  }
  const commands=channel.commands;
  let flags=work.getUint16(126,true);
  if(combo<5&&this.pressed())flags|=1;
  if(commands&0x10000000)flags|=0x10;
  if(commands&0xe00000)flags|=2;
  else if(flags&2)this.clearContacts();
  const battery=!!(g.readByte(0x7b9360)&4)||g.readWord(0x7b93d0,true)>0||g.readFloat(0x7b93d4)>0;
  const chaining=(flags&0x11)===0x11&&combo<this.param(128+4*grade)-1&&battery;
  if(chaining)work.setInt16(124,combo+1,true);
  if(channel.flags&4)swings[channel.clip-110]?.forEach((id,index)=>{
   if(id>=0&&(commands&(0x1000<<index)))this.bindings.positioned(id,[...model.position]);
  });
  if(this.dodgePressed())flags|=0x40;
  if(commands&0x1000000)flags|=4;
  if(commands&0x2000000)flags&=~4;
  work.setUint16(126,flags,true);
  if(!chaining&&(flags&0x44)===0x44){player.word(38,15);player.word(36,18);}
  this.turnToTarget(player,active.target,clock);
  if(commands&0xe00000){
   const index=work.getInt16(124,true);
   this.applyHits(player,pose,clock,commands,this.param(64+4*index),kinds[grade][index],impacts[channel.clip-110]);
  }
  if(channel.flags&1){
   this.releaseAction(player);
   if(player.u16(36)===15){
    player.word(38,15);player.word(36,this.attackExit());
   }
  }
  g.dword(0x2e4504,1);
  this.postContact(player);
 }

 private attackExit(){
  const g=this.g;
  return !(g.readByte(0x7b9360)&4)&&!(g.readDword(0x7ebba0)&0xc00000)&&!g.readWord(0x7b93d0)&&g.readFloat(0x7b93d4)<0?19:0;
 }
 private turnToTarget(player:NativePoolActor,target:ActorLease|undefined,clock:NativeWorldClock){
  if(!target||!this.owns(target)||!target.actor.model)return;
  const work=player.workView,model=player.model!,movement=readNativeActorMovement(work);
  nativeTurn(movement,{targetHeading:nativeBearing([...model.position],[...target.actor.model.position]),normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:.06981317});
  writeNativeActorMovement(work,movement);player.physics!.heading=model.heading=movement.heading;
 }
 private applyHits(player:NativePoolActor,pose:NativeModelPose,clock:NativeWorldClock,commands:number,damage:number,kind:15|16,cue:number){
  const model=player.model!,row=this.characterBase+72*player.characterId;
  const a=this.characters.getInt16(row+28,true),b=this.characters.getInt16(row+30,true);
  if(!a||!b)return;
  const radius=f(this.characters.getInt16(row+(commands&0x200000?32:commands&0x400000?34:36),true)/1000);
  pose.evaluate(model,clock);
  const from=pose.bonePoint(model,a,[0,0,0]),to=pose.bonePoint(model,b,[0,0,0]);
  for(const {actor,impact} of nativeCapsuleContacts(this.pool.actors,player,from,to,radius,4,0,16)){
   if(actor.stageFlags&9)continue;
   actor.hitSource={actor:player,generation:player.allocationGeneration};actor.stageFlags|=8;
   if(this.bindings.hit(actor,model.position,impact,damage,kind))this.bindings.positioned(cue,[...actor.model!.position]);
  }
 }

 /** 055850 executes the completed charge stage on the same motion channel. */
 chargedAttack(player:NativePoolActor,pose:NativeModelPose,clock:NativeWorldClock){
  this.requestLock(player);
  const work=player.workView,model=player.model!,channel=model.channels[0]!;
  const stage=work.getInt16(154,true),clip=119+stage,trailId=chargedTrails[stage-1];
  if(trailId===undefined)throw Error('Native 055850 invalid completed charge stage');
  const active=this.beginState(player,16);
  player.stageFlags|=1;
  if(channel.clip!==clip){
   active.target=this.facingTarget(player);
   requestNativePlayerMotion(player,clip,0,true,false,this.motion);
   this.attachTrails(player,[trailId],active.trails);
   work.setUint16(126,0,true);
   this.bindings.cue(847-stage);this.clearContacts();this.turnToTarget(player,active.target,clock);
  }
  const commands=channel.commands;
  let flags=work.getUint16(126,true);
  if(commands&0xe00000)flags|=2;
  else if(flags&2)this.clearContacts();
  if(channel.flags&4&&commands&0x1000)this.bindings.positioned(133+stage,[...model.position]);
  if(commands&0xe00000){
   const damage=this.param([184,212,240][stage-1]+4*this.tier(0x7b93de));
   this.applyHits(player,pose,clock,commands,damage,16,114+stage);
  }
  if(this.dodgePressed())flags|=0x40;
  if(commands&0x1000000)flags|=4;
  if(commands&0x2000000)flags&=~4;
  work.setUint16(126,flags,true);
  const dodge=(flags&0x44)===0x44;
  if(dodge||channel.flags&1){
   this.releaseAction(player);work.setInt16(154,0,true);work.setFloat32(156,0,true);
   player.word(38,16);player.word(36,dodge?18:this.attackExit());
  }else if(stage===3){
   const trail=active.trails[0].actor.model!,trailChannel=trail.channels[0]!;
   const marker=trailChannel.flags&4?trailChannel.commands:0;
   if(active.emitter&&marker&0x2000000){active.emitter.stop();active.emitter=undefined;}
   else if(active.emitter||marker&0x1000000){
    pose.evaluate(trail,clock);
    const position=pose.bonePoint(trail,3,[0,0,0]);
    if(active.emitter)active.emitter.move(position);
    else active.emitter=this.bindings.effect(NATIVE_CHARGED_SCISSOR_EFFECT,position,trail.heading);
   }
  }
  this.g.dword(0x2e4504,1);this.postContact(player);
 }

 /** 056630 uses normal root motion once and lends its horizontal sample
  * to the companion displacement clauses before the common motion pass. */
 dodge(player:NativePoolActor,clock:NativeWorldClock){
  const g=this.g,work=player.workView,model=player.model!,body=player.physics!,channel=model.channels[0]!;
  const active=this.beginState(player,18),moving=!(g.readDword(0x7ebba0)&0x18800000)&&g.readFloat(0x803520)!==0;
  player.stageFlags|=1;
  let flags=work.getUint16(126,true);
  if(channel.clip<20||channel.clip>23||flags&8){
   if(moving){
    const movement=readNativeActorMovement(work);
    movement.turnRate=1;
    const target=nativeWrapAngle(f(g.readFloat(0x80351c)+nativeWrapAngle(f(g.readFloat(0x2e4430)-f(Math.PI/2)))));
    nativeTurn(movement,{targetHeading:target,normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:.06981317});
    writeNativeActorMovement(work,movement);body.heading=model.heading=movement.heading;
   }
   requestNativePlayerMotion(player,20,0,true,false,this.motion);
   this.attachTrails(player,[dodgeModel],active.trails);
   flags=0;
   this.bindings.positioned(130,[...model.position]);this.bindings.cue(832);
  }
  if(channel.commands&0x1000000)flags|=4;
  if(channel.commands&0x2000000)flags&=~4;
  if(channel.commands&0x10000000)flags|=0x10;
  work.setUint16(126,flags,true);
  if(flags&4&&this.pressed()){
   work.setInt16(124,0,true);work.setUint16(126,0,true);
   player.word(38,18);player.word(36,15);
  }else if(flags&4&&work.getInt16(154,true)>0&&!this.held()){
   player.word(38,18);player.word(36,16);
  }else if(channel.flags&1){
   this.releaseAction(player);player.word(38,18);player.word(36,moving?2:0);
  }
  g.dword(0x2e4504,1);
  const key=channel.resolvedClip?.keys[channel.keyIndex];
  if(key&&Math.abs(key.movement[0])>2){
   const step=f(f(channel.speed*clock.floatingDelta)*.0009765625);
   const [dx,dy]=nativeHorizontalMotion(model,key.movement[0],key.movement[1],step),pending=body.pendingMovement;
   if(dx||dy){
    pending[0]=f(pending[0]+dx);pending[1]=f(pending[1]+dy);
    try{this.postContact(player);}finally{pending[0]=f(pending[0]-dx);pending[1]=f(pending[1]-dy);}
   }
  }
 }
 private postContact(player:NativePoolActor){
  const actors=this.pool.lifecycle,contact=nativeActorContactMovement(player,actors);
  if(contact){
   const {input,motion,linked}=contact,chasers=actors.players.chasers;
   const result=nativeLocomotionPostStep(input,[chasers[0]===linked?motion:null,chasers[1]===linked?motion:null]);
   contact.commit(result.companionUpdates.length>0);
  }
 }
}
