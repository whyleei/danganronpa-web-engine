import {NativePoolActor,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeBpeRuntime,NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeCharacterResources} from './native-character-preload.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import type {NativeItemRecipe,Placement} from './scene-data.ts';

export function nativePickupMarker(item:NativeItemRecipe){
 if([388,412,413].includes(item.modelId))return null;
 if(item.kind===1)return [292,126] as const;
 if(item.kind===2)return [291,125] as const;
 if((item.kind>=3&&item.kind<=10)||(item.kind>=12&&item.kind<=14))return [290,124] as const;
 if(item.kind>=16&&item.kind<=18)return [293,145-item.kind] as const;
 return null;
}

export function nativePickupSupported(kind:number){return (kind>=1&&kind<=10)||(kind>=16&&kind<=18);}

export async function prepareNativePickup<T>(resources:NativeCharacterResources<T>,effects:NativeBpeRuntime<T>,item:NativeItemRecipe){
 const marker=nativePickupMarker(item);
 for(const id of marker?[item.modelId,marker[0]]:[item.modelId])if(!resources.models.has(id))await resources.model(id);
 const ids=marker?[marker[1]]:[];
 if(item.kind===1)ids.push(60);
 for(const id of ids){
  if(!resources.effects.has(id))await resources.effect(id);
  const resource=resources.effects.get(id);
  if(!resource)throw Error(`Native 06AFE0 pickup effect ${id} unavailable`);
  effects.prepare(resource);
 }
}

type Lease={actor:NativePoolActor;generation:number;item:NativeItemRecipe};
const f=Math.fround;
function distanceSquared(a:NativePoolActor,b:NativePoolActor,vertical:boolean){
 const p=a.model!.position,q=b.model!.position,x=f(p[0]-q[0]),y=f(p[1]-q[1]),z=vertical?f(p[2]-q[2]):0;
 return f(f(f(x*x)+f(y*y))+f(z*z));
}

type PickupBindings={
 difficulty:()=>number;
 validateRecovery:()=>void;
 roll:(low:number,high:number)=>number;
 showPrompt:()=>void;
 grant:(kind:number,amount:number)=>number;
 showReward:(kind:number,amount:number)=>void;
 rejection:{active:()=>boolean;show:(kind:number)=>void;clear:()=>void};
 play:(cue:number)=>void;
 collectFlag:(flag:number)=>void;
};

/** POST_TBX actors live in BA520's pool. The selection and commit leases are
 * the borrowed +256 and 317DB8 references from 05CE90/05DCD0. */
export class NativeWorldPickups<T>{
 private candidate?:Lease;
 private collected?:Lease;
 private rejected?:Lease;
 private healthAura?:NativeEmitterHandle;
 private pool:NativeActorPool<T>;
 private placement:NativeActorPlacement;
 private motion:NativeModelMotion;
 private effects:NativeBpeRuntime<T>;
 private bindings:PickupBindings;
 constructor(pool:NativeActorPool<T>,placement:NativeActorPlacement,motion:NativeModelMotion,effects:NativeBpeRuntime<T>,bindings:PickupBindings){
  this.pool=pool;this.placement=placement;this.motion=motion;this.effects=effects;this.bindings=bindings;
 }

 create(row:Placement,item:NativeItemRecipe,flag:number){
  if(row.type!=='tbx'||row.data.length!==2632)throw Error('Native 06EFF0 POST_TBX2632 required');
  if(item.modelId<=0)return null;
  const actor=this.pool.allocate(item.modelId);
  if(!actor)return null;
  let cleanupMarker:(()=>void)|undefined;
  const lease={actor,generation:actor.allocationGeneration,item};
  const discard=()=>{cleanupMarker?.();if(this.live(lease))this.pool.lifecycle.release(actor);};
  try{
   const model=actor.model;
   if(!model||!(actor.flags&0x100)||actor.flags8&0x101||item.kind===19&&item.modelId===543)
    throw Error('Native 045420 special pickup initialization unavailable');
   model.dword(248,model.u32(248)|3);
   this.placement.place(actor,row.position,row.data[2628]&1?0:2);
   this.placement.heading(actor,f(f(row.rotationDegrees*f(6.2831855))/360));
   actor.word(64,item.id);
   if(flag){actor.dword(60,flag);actor.flags8|=0x1000;}
   if(actor.physics){const body=actor.physics;this.pool.releaseBody(body);body.actor=null;actor.physics=null;}
   if(this.motion.findClip(model,1))requestNativeActorMotion(actor,1);
   cleanupMarker=this.createMarker(lease);
   actor.update=()=>this.offer(lease);
   return {actor,discard};
  }catch(error){discard();throw error;}
 }

 private live(lease:Lease|undefined):lease is Lease{
  return !!lease&&lease.actor.allocationGeneration===lease.generation&&this.pool.lifecycle.owns(lease.actor);
 }

 private effect(id:number){
  const effect=this.pool.resources.effects.get(id);
  if(!effect)throw Error(`Native 06AFE0 pickup effect ${id} unavailable`);
  return effect;
 }

 private createMarker(lease:Lease){
  const recipe=nativePickupMarker(lease.item);
  if(!recipe)return;
  const marker=this.pool.allocate(recipe[0],9);
  if(!marker)return;
  const generation=marker.allocationGeneration;
  const live=()=>marker.allocationGeneration===generation&&this.pool.lifecycle.owns(marker);
  let emitter:NativeEmitterHandle|undefined;
  const discard=()=>{emitter?.cancelBeforeUpdate();if(live())this.pool.lifecycle.release(marker);};
  try{
   const origin=lease.actor.model!.position;
   this.placement.place(marker,origin,2);
   emitter=this.effects.start(this.effect(recipe[1]),[...origin]);
   marker.update=()=>{
    const channel=marker.model!.channels[0];
    if(!channel)throw Error('Native 045370 pickup marker channel unavailable');
    if(channel.clip===2){if(channel.flags&1){this.pool.lifecycle.release(marker);emitter?.stop();}return;}
    if(!channel.clip){if(channel.flags&1)requestNativeActorMotion(marker,1);return;}
    const target=lease.actor.model?.channels[0];
    if(!this.live(lease)||target?.clip===2)requestNativeActorMotion(marker,2);
   };
   return discard;
  }catch(error){discard();throw error;}
 }

 private offer(lease:Lease){
  const player=this.pool.lifecycle.players.player;
  if(!(player instanceof NativePoolActor)||!player.model||distanceSquared(player,lease.actor,true)>4)return;
  const flags=player.workView.getUint32(100,true),state=player.u16(36);
  if((flags&0x400)||!(flags&0x100)||state===15||state===16)return;
  if(flags&0xe1f800){this.bindings.rejection.clear();this.rejected=undefined;return;}
  if(this.bindings.rejection.active()&&this.live(this.rejected)){
   const previous=this.rejected.actor;
   if(previous===lease.actor||distanceSquared(player,lease.actor,false)>distanceSquared(player,previous,false))return;
   this.bindings.rejection.clear();
  }
  this.rejected=undefined;
  if(flags&0x100000)return;
  if(this.live(this.candidate)&&this.candidate.actor!==lease.actor&&distanceSquared(player,this.candidate.actor,false)<=distanceSquared(player,lease.actor,false))return;
  this.candidate=lease;
  player.workView.setUint32(100,(flags&0xff0e07ff)|0x100000,true);
  this.bindings.showPrompt();
 }

 /** 05ECE0's pickup branch consumes the current input edge in the player callback. */
 activate(player:NativePoolActor){
  if(!this.live(this.candidate)||player!==this.pool.lifecycle.players.player){this.candidate=undefined;return;}
  const candidate=this.candidate,{actor,item}=candidate;
  if(this.live(this.collected))throw Error('Native 058100 previous pickup still pending');
  let amount=item.amounts[this.bindings.difficulty()];
  if(amount===undefined||!nativePickupSupported(item.kind))throw Error(`Native 05DCD0 pickup type ${item.kind} unavailable`);
  if(item.kind===1)this.bindings.validateRecovery();
  if(item.kind>=16&&!amount){
   if(!item.medalRange)throw Error('Native 044B60 medal range unavailable');
   amount=this.bindings.roll(...item.medalRange);
  }
  this.candidate=undefined;
  const applied=this.bindings.grant(item.kind,amount);
  if(!applied){
   this.bindings.rejection.show(item.kind);
   this.rejected=candidate;
   this.bindings.play(0);
   return;
  }
  this.collected=candidate;
  actor.stageFlags|=0x10;
  this.bindings.showReward(item.kind,applied);
  this.bindings.play(item.kind===1?20:item.kind===2?24:item.kind>=16?21:19);
  if(item.kind===1){
   this.healthAura=this.effects.start(this.effect(60),[...player.model!.position]);
   this.bindings.play(807);
  }
 }

 /** 086100 → 058100 → 044B90. Save the flag and start the exit clip once. */
 finish(){
  const player=this.pool.lifecycle.players.player,aura=this.healthAura;
  if(aura){if(!aura.alive())this.healthAura=undefined;else if(player?.model)aura.move([...player.model.position]);}
  const collected=this.collected;
  this.collected=undefined;
  if(!this.live(collected))return;
  const actor=collected.actor,flag=actor.u32(60);
  if(flag)this.bindings.collectFlag(flag);
  actor.stageFlags&=~0x10;
  actor.flags8|=0x1000;
  requestNativeActorMotion(actor,2);
  actor.update=()=>{if((actor.model?.channels[0]?.flags??0)&1)this.pool.lifecycle.release(actor);};
 }
}
