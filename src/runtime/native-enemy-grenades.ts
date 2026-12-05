import {NativeActorPool,NativePoolActor} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {applyNativeActorSurface} from './native-player-post-motion.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import {nativeWrapAngle} from './player-controller.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';

export const NATIVE_ENEMY_GRENADE_MODELS=[43,258] as const;
export const NATIVE_ENEMY_GRENADE_MOTION=48;
export const NATIVE_ENEMY_GRENADE_EXPLOSION=150;
export const NATIVE_ENEMY_GRENADE_CUES=[179,180] as const;
export const NATIVE_GRENADE_DEATH_EFFECTS=[30,23] as const;
const f=Math.fround,mul=(a:number,b:number)=>f(f(a)*f(b)),add=(a:number,b:number)=>f(f(a)+f(b)),sub=(a:number,b:number)=>f(f(a)-f(b)),div=(a:number,b:number)=>f(f(a)/f(b));
type ActorRef={actor:NativePoolActor;generation:number};
type GrenadeFlight={lateral:number;forward:number;lift:number;spinX:number;spinY:number;damage:number;mask:number;ticks:number;dropped:boolean};
type EnemyGrenade={body:ActorRef;effect:ActorRef|null;thrower:ActorRef;holder:ActorRef|null;flight:GrenadeFlight|null};
export type NativeGrenadeEffects={sound:(id:number,position:WorldPoint)=>void;explode:(position:WorldPoint,heading:number)=>void;enemyDamage:number};
type GrenadeContact=(actor:NativePoolActor,origin:WorldPoint,region:number,forced:boolean)=>void;

/** 030F30 and 031610 own the same projectile before and after 031120 detaches it. */
export class NativeEnemyProjectilePool<T>{
 private readonly entries:Array<EnemyGrenade|null>=Array(80).fill(null);
 private next=0;
 private readonly floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly pool:NativeActorPool<T>;
 private readonly placement:NativeActorPlacement;
 private readonly globals:NativePlayerStartupGlobals;
 private readonly effects?:NativeGrenadeEffects;
 private readonly random?:NativeRandom;
 private readonly enemyContact: GrenadeContact;
 constructor(pool:NativeActorPool<T>,placement:NativeActorPlacement,globals:NativePlayerStartupGlobals,enemyContact:GrenadeContact,effects?:NativeGrenadeEffects,random?:NativeRandom){
  this.pool=pool;
  this.placement=placement;
  this.globals=globals;
  this.effects=effects;
  this.random=random;
  this.enemyContact=enemyContact;
 }
 live(ref:ActorRef){return ref.actor.allocationGeneration===ref.generation&&this.pool.lifecycle.owns(ref.actor);}
 private initialize(actor:NativePoolActor,parent:NativePoolActor|null,bone:number,heading:number){
  this.placement.place(actor,[0,0,0],0);
  this.placement.heading(actor,heading);
  actor.physics!.flags|=0xa000;
  actor.physics!.contactFlags|=0x8000;
  if(parent){actor.model!.parent=parent.model;actor.model!.word(224,bone);}
 }
 private freeSlot(){
  const slot=this.entries.findIndex((entry,index)=>entry===null&&index>=this.next);
  return slot>=0?slot:this.entries.indexOf(null);
 }
 reserveNext(){
  const index=this.freeSlot();
  if(index>=0)this.next=(index+1)%this.entries.length;
 }
 attach(owner:NativePoolActor,hand:0|1|null){
  const index=this.freeSlot();
  if(index<0)throw Error('Native030F30 projectile registry exhausted');
  const {pool}=this,heading=owner.model!.heading;
  const body=pool.allocate(NATIVE_ENEMY_GRENADE_MODELS[0],0);
  if(!body)throw Error('Native064A50 grenade actor allocation exhausted');
  let effect:NativePoolActor|null=null;
  try{
   this.initialize(body,hand===null?null:owner,hand===0?29:45,heading);
   if(hand!==null)pool.bindMotion(body,NATIVE_ENEMY_GRENADE_MOTION);
   body.physics!.ignoreMask&=~0x1000000;
   effect=pool.allocate(NATIVE_ENEMY_GRENADE_MODELS[1],8);
   if(effect)this.initialize(effect,body,0,heading);
   const thrower={actor:owner,generation:owner.allocationGeneration};
   const entry={body:{actor:body,generation:body.allocationGeneration},effect:effect?{actor:effect,generation:effect.allocationGeneration}:null,
    thrower,holder:thrower,flight:null};
   this.entries[index]=entry;
   this.next=(index+1)%this.entries.length;
   return entry;
  }catch(error){
   if(effect)pool.lifecycle.release(effect);
   pool.lifecycle.release(body);
   throw error;
  }
 }
 /** 064A50(5)/02FB90 creates a short-lived projectile with no blast dispatch. */
 drop(owner:NativePoolActor,position:WorldPoint,heading:number,damage:number){
  if(!this.random)throw Error('Native064A50 dropped grenade RNG unavailable');
  const spinY=add(this.random.float(-.03,.03),.03),lift=add(this.random.float(-.03,.03),.1);
  const entry=this.attach(owner,null);
  try{this.launch(entry,position,heading,{lateral:.01,forward:.05,lift,spinX:-0,spinY,damage,mask:2049,ticks:54,dropped:true});}
  catch(error){this.release(entry);throw error;}
 }
 launch(entry:EnemyGrenade,position:WorldPoint,heading:number,speed:GrenadeFlight){
  if(!this.random||!speed.dropped&&!this.effects)throw Error('Native031120 grenade flight owner unavailable');
  const {model,physics:body}=entry.body.actor;
  if(!model||!body||!entry.holder||entry.flight)throw Error('Native031120 grenade is not held');
  model.parent=null;model.word(224,-1);
  // 031120 computes lift with the scale before doubling the detached model.
  body.verticalVelocity=f(Math.sqrt(mul(mul(mul(model.f32(124),speed.lift),2),body.gravity)));
  body.flags|=0x10;
  model.float(120,mul(model.f32(120),2));model.float(124,mul(model.f32(124),2));
  body.halfX=mul(body.halfX,model.f32(120));body.halfY=mul(body.halfY,model.f32(120));
  body.height=mul(body.height,model.f32(124));body.below=mul(body.below,model.f32(124));
  this.placement.place(entry.body.actor,position,0);
  this.placement.heading(entry.body.actor,heading);
  const holderPosition:WorldPoint=[...entry.holder.actor.model!.position];
  entry.holder=null;
  entry.flight=speed;
  if(!speed.dropped)this.effects!.sound(179,holderPosition);
 }
 private bounce(entry:EnemyGrenade,map:NativeMapCollision,clock:NativeWorldClock){
  const motion=entry.flight!,{model,physics:body}=entry.body.actor;
  if(!body||!model)throw Error('Native02F5F0 grenade actor detached');
  if(motion.ticks===60&&entry.effect&&this.live(entry.effect))requestNativeActorMotion(entry.effect.actor,2);
  if(body.verticalVelocity<0&&sub(model.position[2],body.groundHeight)<f(.8)){
   const [x,y]=model.position,n=clock.normalizedDelta;
   if(map.sampleFloor(add(x,mul(n,motion.lateral)),add(y,mul(n,motion.forward)),body.groundHeight,0,false,this.floor).mask&0x1000000){
    body.ignoreMask|=0x1000000;body.groundHeight=sub(body.groundHeight,20);
   }
  }
  body.flags=body.verticalVelocity>0?body.flags|0x10:body.flags&~0x10;
  const contact=body.contactFlags;
  if(contact&0x30)body.verticalVelocity=0;
  const damp=(horizontal:number,spin:number)=>{
   motion.lateral=mul(motion.lateral,horizontal);motion.forward=mul(motion.forward,horizontal);
   motion.spinX=mul(motion.spinX,spin);motion.spinY=mul(motion.spinY,spin);
  };
  if(contact&0x42){
   damp(.55,.4);motion.lift=mul(motion.lift,motion.dropped?.55:.5);
   body.verticalVelocity=f(Math.sqrt(mul(mul(mul(model.f32(124),motion.lift),2),body.gravity)));
  }else if(contact&1){damp(.2,.4);motion.lift=mul(motion.lift,.3);}
  if(contact&0x34){
   const turn=div(mul(this.random!.inclusive(120,239),2*Math.PI),360);
   this.placement.heading(entry.body.actor,nativeWrapAngle(add(model.heading,turn)));
   damp(.35,.6);
  }
 }
 private explode(entry:EnemyGrenade){
  const grenade=entry.body.actor,model=grenade.model!,origin:WorldPoint=[...model.position];
  this.applyBlast(grenade,3,entry.flight!.mask,entry.flight!.damage,true,entry.thrower);
  this.effects!.explode(origin,model.heading);
  this.effects!.sound(180,origin);
  this.release(entry);
 }
 /** 064A50(4) uses 03FC20, while 02F5F0 offers a forced-priority hit. */
 applyBlast(source:NativePoolActor,radius:number,mask:number,damage:number,forced:boolean,thrower?:ActorRef){
  const origin:WorldPoint=[...source.model!.position];
  for(const {actor,impact,region} of nativeCapsuleContacts(this.pool.actors,source,origin,origin,radius,mask,forced?0:8,0)){
   if(actor.stageFlags&1)continue;
   if(!forced&&(actor.flags&0x804)&&!(actor.flags&0x20)){
    this.enemyContact(actor,origin,region,false);
    continue;
   }
   if(actor.flags&1||!forced&&actor.flags8&8){
    origin.forEach((value,index)=>actor.float(40+4*index,value));
    actor.stageFlags|=8;actor.word(1368,damage);actor.word(1370,8);actor.bytes[1372]=1;
    actor.hitSource=thrower&&actor.flags&1&&this.live(thrower)?thrower:null;
    actor.word(38,actor.u16(36));actor.word(36,1);
   }else if(forced){
    impact.forEach((value,index)=>actor.float(40+4*index,value));
    if((actor.flags&0x804)&&!(actor.flags&0x20))this.enemyContact(actor,origin,region,true);
   }
  }
 }
 advance(map:NativeMapCollision|null,clock:NativeWorldClock){
  for(const entry of this.entries){
   if(!entry)continue;
   if(!this.live(entry.body)||(entry.holder&&!this.live(entry.holder))){this.release(entry);continue;}
   if(!map)throw Error('Native031610 grenade collision owner unavailable');
   const actor=entry.body.actor,source=entry.holder?.actor??actor;
   applyNativeActorSurface(actor,source,this.globals,map,this.floor,clock.integerDelta);
   const flight=entry.flight;
   if(flight){
    // 02DF80 is the first virtual call in 031610; 02F5F0 handles the fuse afterwards.
    const {physics:body,model}=actor,n=clock.normalizedDelta;
    flight.forward=mul(flight.forward,.9999);flight.lateral=mul(flight.lateral,.9999);
    const forward=mul(flight.forward,n),lateral=mul(flight.lateral,n),cos=f(Math.cos(model!.heading)),sin=f(Math.sin(model!.heading));
    body!.pendingMovement[0]=add(body!.pendingMovement[0],sub(mul(cos,forward),mul(sin,lateral)));
    body!.pendingMovement[1]=add(body!.pendingMovement[1],add(mul(sin,forward),mul(cos,lateral)));
    flight.spinX=mul(flight.spinX,.9999);flight.spinY=mul(flight.spinY,.9999);
    model!.float(128,nativeWrapAngle(add(model!.f32(128),mul(flight.spinX,n))));
    model!.float(132,nativeWrapAngle(add(model!.f32(132),mul(flight.spinY,n))));
   }
   if(entry.effect&&this.live(entry.effect))applyNativeActorSurface(entry.effect.actor,entry.holder?.actor??entry.effect.actor,this.globals,map,this.floor,clock.integerDelta);
   if(!flight)continue;
   if(flight.ticks===0){if(flight.dropped)this.release(entry);else this.explode(entry);}
   else{flight.ticks--;this.bounce(entry,map,clock);}
  }
 }
 release(entry:EnemyGrenade){
  const slot=this.entries.indexOf(entry);
  if(slot<0)return;
  if(entry.effect&&this.live(entry.effect))this.pool.lifecycle.release(entry.effect.actor);
  if(this.live(entry.body))this.pool.lifecycle.release(entry.body.actor);
  this.entries[slot]=null;
 }
 clear(){for(const entry of this.entries)if(entry)this.release(entry);this.next=0;}
}

/** 064A50 holds two references. Flight and retirement stay with 031610. */
export class NativeEnemyGrenades<T>{
 private readonly held:[EnemyGrenade|null,EnemyGrenade|null]=[null,null];
 private readonly owner:NativePoolActor;
 private readonly pool:NativeEnemyProjectilePool<T>;
 constructor(owner:NativePoolActor,pool:NativeEnemyProjectilePool<T>){this.owner=owner;this.pool=pool;}
 private current(hand:0|1){
  const entry=this.held[hand];
  if(entry&&!this.pool.live(entry.body)){this.pool.release(entry);this.held[hand]=null;return null;}
  return entry;
 }
 has(hand:0|1){return this.current(hand)!==null;}
 selfBlast(damage:number){this.pool.applyBlast(this.owner,5,2181,damage,false);this.release();}
 drop(position:WorldPoint,heading:number,damage:number){this.pool.drop(this.owner,position,heading,damage);}
 reserveNext(){this.pool.reserveNext();}
 attach(hand:0|1){if(!this.current(hand))this.held[hand]=this.pool.attach(this.owner,hand);}
 launch(hand:0|1,origin:WorldPoint,target:WorldPoint,heading:number,paired:boolean,damage:number,random:NativeRandom,mask:number){
  const entry=this.current(hand);if(!entry)return;
  const dx=sub(target[0],this.owner.model!.position[0]),dy=sub(target[1],this.owner.model!.position[1]);
  const distance=Math.min(f(35.5),f(Math.sqrt(add(mul(dx,dx),mul(dy,dy))))),right=hand===1;
  const spinX=right?-random.float(0,.03):random.float(0,.02);
  const spinY=add(random.float(0,right?.05:.002),.27);
  const offset=add(random.float(0,.005),.05);
  const lateral=paired?f(right?.07:-.07):right?-offset:offset;
  let forward=add(random.float(-.15,.15),.15),lift=add(random.float(0,.3),right?1.9:1.65);
  if(distance<=f(8.5)){
   forward=add(forward,div(sub(distance,right?2.4:2.5),right?14.7:14.8));
   lift=sub(lift,random.float(right?.01:.02,right?.08:.083));
  }else if(distance<=15){
   forward=add(forward,div(sub(distance,right?7.1:7),right?13.9:14));
   lift=add(lift,random.float(0,right?.02:.03));
  }else{
   forward=add(forward,div(sub(distance,right?8:8.5),right?14.6:14.7));
   lift=add(lift,random.float(.5,.13));
  }
  lift=add(lift,mul(sub(target[2],this.owner.model!.position[2]),.25));
  if(lift<f(.2)){forward=add(forward,mul(random.float(.6,1.1),div(sub(lift,.2),18)));lift=f(.2);}
  // 064A50 copies the attack mask to the projectile, which can outlive control.
  this.pool.launch(entry,origin,heading,{lateral,forward:mul(forward,1.2),lift,spinX,spinY,damage,mask,ticks:75,dropped:false});
  this.held[hand]=null;
 }
 release(){for(const hand of [0,1] as const){const entry=this.current(hand);if(entry)this.pool.release(entry);this.held[hand]=null;}}
}
