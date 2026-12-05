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

const clips=[[110,111,112,112,112,112],[110,111,113,112,112,112],[110,111,113,114,115,112]];
const kinds=[[15,15,16,16,16,16],[15,15,15,16,16,16],[15,15,15,15,15,16]] as const;
const trails=[[279],[280,281],[282],[294],[283],[287,288,289]];
const voices=[[881,882],[834],[838,842,843],[837],[836],[0]];
const swings=[[118,-1,-1],[119,120,-1],[121,-1,-1],[126,-1,-1],[122,-1,-1],[123,124,125]];
const impacts=[111,111,113,114,112,112];
const f=Math.fround;
const dodgeModel=298;
export const NATIVE_SCISSOR_MODELS=[...trails.flat(),dodgeModel];
export const NATIVE_SCISSOR_EFFECT=122;
export const NATIVE_SCISSOR_CUES=[...new Set([...voices.flat(),...swings.flat(),...impacts,130,832])].filter(id=>id>=0);

type ActorLease={actor:NativePoolActor;generation:number};
type ScissorBindings={
 cue:(id:number)=>void;positioned:(id:number,position:WorldPoint)=>void;
 hit:(target:NativePoolActor,source:WorldPoint,impact:WorldPoint,damage:number,kind:15|16)=>boolean;
 collision:()=>NativeMapCollision|null;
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
 private readonly floor:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private active?:{player:NativePoolActor;generation:number;state:15|18;trails:ActorLease[];target?:ActorLease};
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
 private owns(lease:ActorLease){return lease.actor.allocationGeneration===lease.generation&&this.pool.lifecycle.owns(lease.actor);}
 private releaseTrails(trailActors:ActorLease[]){
  for(const lease of trailActors)if(this.owns(lease)){
   lease.actor.model!.parent=null;
   lease.actor.model!.word(224,-1);
   this.pool.lifecycle.release(lease.actor);
  }
  trailActors.length=0;
 }
 release(player:NativePoolActor){
  if(this.active?.player!==player)return;
  this.releaseTrails(this.active.trails);
  this.active=undefined;
 }
 private clearContacts(){for(const controller of this.pool.lifecycle.players.controllers)if(controller)controller.actor.stageFlags&=~8;}
 private facingTarget(player:NativePoolActor){
  const g=this.g,actors=this.pool.lifecycle,players=actors.players,model=player.model!;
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
  const radius=f(this.param(40)*f(.01));
  let nearest=f(radius*radius),result:ActorLease|undefined;
  for(const controller of players.controllers){
   const target=controller?.actor;
   if(!(target instanceof NativePoolActor)||!target.model||!target.workView.getInt16(80,true)||!(target.flags&4)||(target.flags&16))continue;
   const dx=f(target.model.position[0]-model.position[0]),dy=f(target.model.position[1]-model.position[1]);
   const distance=f(f(dx*dx)+f(dy*dy));
   if(distance>=nearest)continue;
   const angle=nativeBearing([...model.position],[...target.model.position]);
   if(!nativeAiAngleWithin(model.heading,nativeWrapAngle(f(angle+lower)),nativeWrapAngle(f(angle+upper))))continue;
   const collision=this.bindings.collision();
   if(!collision)throw Error('Native 027C90 scissor target collision owner unavailable');
   if(!nativeEnemyTargetReachable(player,target,collision,()=>actors.ordered(),this.floor,f(Math.sqrt(distance))))continue;
   nearest=distance;result={actor:target,generation:target.allocationGeneration};
  }
  return result;
 }
 private attachTrails(player:NativePoolActor,modelIds:readonly number[],trailActors:ActorLease[],speed?:number){
  this.releaseTrails(trailActors);
  try{
   for(const id of modelIds){
    const actor=this.pool.allocate(id,9);
    if(!actor)throw Error('Native 054C90 scissor trail actor pool exhausted');
    trailActors.push({actor,generation:actor.allocationGeneration});
    const model=actor.model!,channel=model.channels[0];
    if(!channel)throw Error('Native 054C90 scissor trail motion unavailable');
    model.parent=player.model;model.word(224,0);model.position.fill(0);
    requestNativeActorMotion(actor,0);channel.flags|=0x20;
    if(speed!==undefined)channel.speed=speed;
   }
  }catch(error){this.releaseTrails(trailActors);throw error;}
 }
 private beginClip(player:NativePoolActor,clip:number,trailActors:ActorLease[]){
  const speed=this.params.getUint8(this.paramsBase+156+4*this.tier(0x7b93dd));
  requestNativePlayerMotion(player,clip,0,true,false,this.motion);
  for(const actor of [player,...player.attachments.slice(0,2)])if(actor?.model?.channels[0])actor.model.channels[0].speed=speed;
  this.attachTrails(player,trails[clip-110],trailActors,speed);
 }
 private beginState(player:NativePoolActor,state:15|18){
  if(this.active?.player!==player||this.active.generation!==player.allocationGeneration||this.active.state!==state){
   if(this.active)this.release(this.active.player);
   this.active={player,generation:player.allocationGeneration,state,trails:[]};
  }
  return this.active;
 }
 update(player:NativePoolActor,pose:NativeModelPose,clock:NativeWorldClock){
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
  if(active.target&&this.owns(active.target)&&active.target.actor.model){
   const movement=readNativeActorMovement(work);
   nativeTurn(movement,{targetHeading:nativeBearing([...model.position],[...active.target.actor.model.position]),normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:.06981317});
   writeNativeActorMovement(work,movement);player.physics!.heading=model.heading=movement.heading;
  }
  if(commands&0xe00000){
   const index=work.getInt16(124,true),row=this.characterBase+72*player.characterId;
   const a=this.characters.getInt16(row+28,true),b=this.characters.getInt16(row+30,true);
   if(a&&b){
    const radius=f(this.characters.getInt16(row+(commands&0x200000?32:commands&0x400000?34:36),true)/1000);
    pose.evaluate(model,clock);
    const from=pose.bonePoint(model,a,[0,0,0]),to=pose.bonePoint(model,b,[0,0,0]);
    for(const {actor,impact} of nativeCapsuleContacts(pool.actors,player,from,to,radius,4,0,16)){
     if(actor.stageFlags&9)continue;
     actor.hitSource={actor:player,generation:player.allocationGeneration};actor.stageFlags|=8;
     if(this.bindings.hit(actor,model.position,impact,this.param(64+4*index),kinds[grade][index]))
      this.bindings.positioned(impacts[channel.clip-110],[...actor.model!.position]);
    }
   }
  }
  if(channel.flags&1){
   this.release(player);
   if(player.u16(36)===15){
    const stop=!(g.readByte(0x7b9360)&4)&&!(g.readDword(0x7ebba0)&0xc00000)&&!g.readWord(0x7b93d0)&&g.readFloat(0x7b93d4)<0;
    player.word(38,15);player.word(36,stop?19:0);
   }
  }
  g.dword(0x2e4504,1);
  this.postContact(player);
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
  }else if(flags&4&&work.getInt16(154,true)>0&&!(g.readWord(0x80352c)&g.readWord(0x7b92c8))){
   player.word(38,18);player.word(36,16);
  }else if(channel.flags&1){
   this.release(player);player.word(38,18);player.word(36,moving?2:0);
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
