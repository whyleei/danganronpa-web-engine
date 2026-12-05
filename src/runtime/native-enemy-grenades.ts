import {NativeActorPool,NativePoolActor} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {applyNativeActorSurface} from './native-player-post-motion.ts';

export const NATIVE_ENEMY_GRENADE_MODELS=[43,258] as const;
export const NATIVE_ENEMY_GRENADE_MOTION=48;
type ActorRef={actor:NativePoolActor;generation:number};
type HeldGrenade={body:ActorRef;effect:ActorRef|null};

/** 00DB50 and 064A50(2/3) use resident PCHR actors and the same world list. */
export class NativeEnemyGrenades<T>{
 private readonly held:[HeldGrenade|null,HeldGrenade|null]=[null,null];
 private readonly floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly owner:NativePoolActor;
 private readonly pool:NativeActorPool<T>;
 private readonly placement:NativeActorPlacement;
 private readonly globals:NativePlayerStartupGlobals;
 constructor(owner:NativePoolActor,pool:NativeActorPool<T>,placement:NativeActorPlacement,globals:NativePlayerStartupGlobals){
  this.owner=owner;
  this.pool=pool;
  this.placement=placement;
  this.globals=globals;
 }
 private live(ref:ActorRef){return ref.actor.allocationGeneration===ref.generation&&this.pool.lifecycle.owns(ref.actor);}
 private current(hand:0|1){
  const held=this.held[hand];
  if(!held||this.live(held.body))return held;
  if(held.effect&&this.live(held.effect))this.pool.lifecycle.release(held.effect.actor);
  this.held[hand]=null;
  return null;
 }
 has(hand:0|1){return this.current(hand)!==null;}
 private initialize(actor:NativePoolActor,parent:NativePoolActor,bone:number){
  this.placement.place(actor,[0,0,0],0);
  this.placement.heading(actor,this.owner.model!.heading);
  actor.physics!.flags|=0xa000;
  actor.physics!.contactFlags|=0x8000;
  actor.model!.parent=parent.model;
  actor.model!.word(224,bone);
 }
 attach(hand:0|1){
  if(this.current(hand))return;
  const {pool,owner}=this;
  const body=pool.allocate(NATIVE_ENEMY_GRENADE_MODELS[0],0);
  if(!body)throw Error('Native064A50 grenade actor allocation exhausted');
  let effect:NativePoolActor|null=null;
  try{
   this.initialize(body,owner,hand===0?29:45);
   pool.bindMotion(body,NATIVE_ENEMY_GRENADE_MOTION);
   body.physics!.ignoreMask&=~0x1000000;
   effect=pool.allocate(NATIVE_ENEMY_GRENADE_MODELS[1],8);
   if(effect)this.initialize(effect,body,0);
   this.held[hand]={body:{actor:body,generation:body.allocationGeneration},effect:effect?{actor:effect,generation:effect.allocationGeneration}:null};
  }catch(error){
   if(effect)pool.lifecycle.release(effect);
   pool.lifecycle.release(body);
   throw error;
  }
 }
 updateHeld(map:NativeMapCollision,delta:number){
  // 02DF80/02F5F0 color the attached actors from the holder's floor.
  for(const hand of [0,1] as const){
   const held=this.current(hand);if(!held)continue;
   applyNativeActorSurface(held.body.actor,this.owner,this.globals,map,this.floor,delta);
   if(held.effect&&this.live(held.effect))applyNativeActorSurface(held.effect.actor,this.owner,this.globals,map,this.floor,delta);
  }
 }
 release(){
  for(const hand of [0,1] as const){
   const held=this.current(hand);if(!held)continue;
   if(held.effect&&this.live(held.effect))this.pool.lifecycle.release(held.effect.actor);
   this.pool.lifecycle.release(held.body.actor);
   this.held[hand]=null;
  }
 }
}
