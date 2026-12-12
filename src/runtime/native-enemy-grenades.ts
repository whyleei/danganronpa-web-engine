import {NativeActorPool,NativePoolActor,initializeNativeActorBounds} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {applyNativeActorSurface} from './native-player-post-motion.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import {nativeBearing,nativeWrapAngle} from './player-controller.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import {NATIVE_BOSS_MINE_MODELS,NATIVE_BOSS_MINE_EFFECT,NATIVE_BOSS_MINE_CUES,NATIVE_BOSS12_MISSILE_DROPS} from './native-boss12-assets.ts';

export const NATIVE_ENEMY_GRENADE_MODELS=[43,258] as const;
export const NATIVE_ENEMY_GRENADE_MOTION=48;
export const NATIVE_ENEMY_GRENADE_EXPLOSION=150;
export const NATIVE_ENEMY_GRENADE_CUES=[179,180] as const;
export const NATIVE_GRENADE_DEATH_EFFECTS=[30,23] as const;
export const NATIVE_BALL_PROJECTILE_MODELS=[55,56,58] as const;
export const NATIVE_BALL_PROJECTILE_EFFECTS=[180,46] as const;
export const NATIVE_BALL_PROJECTILE_CUES=[179,235,236] as const;
export const NATIVE_FLYING_PROJECTILE_MODELS=[64,684] as const;
export const NATIVE_FLYING_PROJECTILE_EFFECTS=[46,86,87,88,89] as const;
export const NATIVE_FLYING_PROJECTILE_CUES=[180,247,248] as const;
export const NATIVE_HAZARD_SPLASH_MODELS=[673,679] as const;
export const NATIVE_HAZARD_SPLASH_CUE=670;
export {NATIVE_BOSS_MINE_MODELS,NATIVE_BOSS_MINE_EFFECT,NATIVE_BOSS_MINE_CUES} from './native-boss12-assets.ts';
export const NATIVE_BOSS_MISSILE_MODELS=[83,269] as const;
export const NATIVE_BOSS_MISSILE_BOUNDS=56;
export const NATIVE_BOSS_MISSILE_BLAST_EFFECT=106;
export const NATIVE_BOSS_MISSILE_EFFECTS=[39,71,72,150,NATIVE_BOSS_MISSILE_BLAST_EFFECT] as const;
export const NATIVE_BOSS_MISSILE_CUES=[342,343] as const;
export const NATIVE_BOSS_MISSILE_LAUNCH_CUE=341;
export const NATIVE_BOSS_MISSILE_RIGHT_AUX_CUE=339;
export const NATIVE_BOSS_MISSILE_DROPS=[1,10,17,0] as const;
export const NATIVE_BOSS_SHELL_MODELS=[84,270] as const;
export const NATIVE_BOSS_SHELL_EFFECTS=[71,72,151] as const;
export const NATIVE_BOSS_SHELL_CUES=[348,350,352,353] as const;
export const NATIVE_BOSS_SHELL_LAUNCH_CUES=[349,346] as const;
export type NativeBossShellPattern=0|1|2|3|4|5;
const mineShotDamage=[50,25,100,50,0,0,0,0,0,0,0,0,0,0,0,100,100,0,0,0,0];
const missileShotDamage=[100,25,100,50,0,0,0,0,0,0,0,0,0,0,0,1000,1000,0,0,0,0];
const f=Math.fround,mul=(a:number,b:number)=>f(f(a)*f(b)),add=(a:number,b:number)=>f(f(a)+f(b)),sub=(a:number,b:number)=>f(f(a)-f(b)),div=(a:number,b:number)=>f(f(a)/f(b));
type ActorRef={actor:NativePoolActor;generation:number};
type ProjectileMomentum={lateral:number;forward:number;spinX:number;spinY:number};
type GrenadeFlight=ProjectileMomentum&{lift:number;damage:number;mask:number;ticks:number;dropped:boolean};
type EnemyGrenade={kind:'grenade';body:ActorRef;effect:ActorRef|null;thrower:ActorRef;holder:ActorRef|null;flight:GrenadeFlight|null};
type FlyingCharge={ticks:number;duration:number;effect:NativeEmitterHandle|undefined};
type EnemyContactProjectile=ProjectileMomentum&{kind:'contact';body:ActorRef;holder:ActorRef|null;trail:NativeEmitterHandle|undefined;
 lift:number;delay:number;left:number;radius:number;hitKind:number;hitCue:number;damage:number;mask:number;previous:WorldPoint;charge?:FlyingCharge};
type EnemyHazardSplash={kind:'splash';body:ActorRef;holder:null};
type EnemyMine={kind:'mine';body:ActorRef;holder:null;marker:ActorRef|null;source:ActorRef;landing:WorldPoint;
 damage:number;health:number;pendingHit:number|null;delay:number;phase:'rise'|'fall'|'settling'|'armed';
 phaseAngle:number;restZ:number;travel:number;scaleTicks:number};
type ProjectileTrails={updates:number;trails:Array<{emitter:NativeEmitterHandle;left:number}|null>;nextTrail:number};
type MissileFlight={speed:number;turnRate:number;proximity:number;blastRadius:number;duration:number;scaleDuration:number;
 cues:readonly[number,number];drops:readonly number[]};
/** 017270 writes these fields before the regular 031350/031610 launch. */
export const NATIVE_BOSS12_MISSILE:MissileFlight={speed:f(.1),turnRate:f(.06),proximity:f(.5),blastRadius:2,
 duration:160,scaleDuration:60,cues:[521,522],drops:NATIVE_BOSS12_MISSILE_DROPS};
type EnemyMissile=ProjectileTrails&{kind:'missile';body:ActorRef;holder:null;marker:ActorRef|null;source:ActorRef;target:ActorRef|null;
 damage:number;health:number;pendingHit:number|null;pitch:number;axisY:number;flight:MissileFlight;
 left:number;scaleTicks:number;targetScale:number;stopAtWall:boolean};
type EnemyShell=ProjectileTrails&{kind:'shell';body:ActorRef;holder:null;marker:ActorRef;source:ActorRef;
 damage:number;pendingHit:number|null;riseTicks:number;landing:WorldPoint;left:number;scaleTicks:number;
 phase:'rise'|'fall'|'ground'|'reflected';bounce:number;hasBounced:boolean;beeps:number;direction:WorldPoint;
 reflected:(contactMask:number)=>void};
type EnemyProjectile=EnemyGrenade|EnemyContactProjectile|EnemyHazardSplash|EnemyMine|EnemyMissile|EnemyShell;
export type NativeGrenadeEffects={sound:(id:number,position:WorldPoint)=>void;explode:(position:WorldPoint,heading:number)=>void;enemyDamage:number};
export type NativeContactProjectileEffects={spread:number;start:(id:number,position:WorldPoint,heading:number)=>NativeEmitterHandle|undefined};
type NativeProjectileImpact=(position:WorldPoint,selection:number,damaging:boolean,cameraBias?:number)=>void;
type NativeProjectileDrop=(actor:NativePoolActor,itemId:number)=>void;
type EnemyProjectileContact=(actor:NativePoolActor,origin:WorldPoint,region:number,forced:boolean,hitKind?:number)=>void;

const actorRef=(actor:NativePoolActor):ActorRef=>({actor,generation:actor.allocationGeneration});
const difference=(to:WorldPoint,from:WorldPoint):WorldPoint=>[sub(to[0],from[0]),sub(to[1],from[1]),sub(to[2],from[2])];
function projectileUnit(vector:WorldPoint):WorldPoint|null{
 const [x,y,z]=vector,length=f(Math.sqrt(add(add(mul(x,x),mul(y,y)),mul(z,z))));
 return length>0?[div(x,length),div(y,length),div(z,length)]:null;
}
function missileAngles([x,y,z]:WorldPoint){
 return {pitch:nativeWrapAngle(f(Math.atan2(x,Math.sqrt(add(mul(y,y),mul(z,z)))))),axisY:nativeWrapAngle(f(Math.atan2(y,z)))};
}

/** 030F30 and 031610 own the same projectile before and after 031120 detaches it. */
export class NativeEnemyProjectilePool<T>{
 private readonly entries:Array<EnemyProjectile|null>=Array(80).fill(null);
 private next=0;
 private readonly floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly pool:NativeActorPool<T>;
 private readonly placement:NativeActorPlacement;
 private readonly globals:NativePlayerStartupGlobals;
 private readonly effects?:NativeGrenadeEffects;
 private readonly random?:NativeRandom;
 private readonly contactEffects?:NativeContactProjectileEffects;
 private readonly projectileImpact?:NativeProjectileImpact;
 private readonly projectileDrop?:NativeProjectileDrop;
 private readonly enemyContact:EnemyProjectileContact;
 constructor(pool:NativeActorPool<T>,placement:NativeActorPlacement,globals:NativePlayerStartupGlobals,enemyContact:EnemyProjectileContact,effects?:NativeGrenadeEffects,random?:NativeRandom,contactEffects?:NativeContactProjectileEffects,projectileImpact?:NativeProjectileImpact,projectileDrop?:NativeProjectileDrop){
  this.pool=pool;
  this.placement=placement;
  this.globals=globals;
  this.effects=effects;
  this.random=random;
  this.contactEffects=contactEffects;
  this.enemyContact=enemyContact;
  this.projectileImpact=projectileImpact;
  this.projectileDrop=projectileDrop;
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
 /** 016FA0 → 012EB0/031260. The boss supplies its posed origin and the
  * selected landing position; both actors belong to the shared pool. */
 launchBossMine(owner:NativePoolActor,origin:WorldPoint,landing:WorldPoint,damage:number){
  if(!this.effects||!this.contactEffects||!this.projectileImpact)throw Error('Native boss mine effect owners unavailable');
  if(!owner.model||!this.pool.lifecycle.owns(owner))throw Error('Native boss mine launcher unavailable');
  const slot=this.freeSlot();
  if(slot<0)return null;
  const actor=this.pool.allocate(NATIVE_BOSS_MINE_MODELS[0]);
  if(!actor)return null;
  let marker:NativePoolActor|null=null;
  try{
   marker=this.pool.allocate(NATIVE_BOSS_MINE_MODELS[1],8);
   const {model,physics:body}=actor;
   if(!model||!body)throw Error('Native 012EB0 mine model/body unavailable');
   this.placement.place(actor,origin,0);
   this.placement.heading(actor,owner.model.heading);
   model.flags|=0x42;
   actor.word(1370,0);
   body.flags=0x11;
   body.gravity=mul(body.gravity,.4);
   if(owner.physics){body.groundHeight=owner.physics.groundHeight;body.smoothedZ=body.groundHeight;model.groundHeight=body.groundHeight;}
   // 012EB0 registers the mine even if BA520 cannot allocate its marker.
   if(marker){
    const shading=marker.model;
    if(!shading)throw Error('Native 012EB0 mine marker model unavailable');
    shading.parent=model;shading.word(224,1);shading.flags|=1;
   }
   this.entries[slot]={kind:'mine',body:{actor,generation:actor.allocationGeneration},holder:null,
    marker:marker?actorRef(marker):null,source:actorRef(owner),
    landing:[...landing],damage,health:100,pendingHit:null,delay:10,phase:'rise',phaseAngle:0,restZ:0,travel:0,scaleTicks:0};
   this.next=(slot+1)%this.entries.length;
   return actor;
  }catch(error){
   if(marker&&this.pool.lifecycle.owns(marker))this.pool.lifecycle.release(marker);
   this.pool.lifecycle.release(actor);
   throw error;
  }
 }
 /** 00B620 → 007240 → 031350 publishes a detached missile and its child. */
 launchBossMissile(owner:NativePoolActor,target:NativePoolActor|null,origin:WorldPoint,base:WorldPoint,tip:WorldPoint,damage:number,
  flight:MissileFlight={speed:f(target ? .25 : .5),turnRate:f(.05),proximity:1,blastRadius:target?1:3,
   duration:90,scaleDuration:target?60:15,cues:NATIVE_BOSS_MISSILE_CUES,drops:NATIVE_BOSS_MISSILE_DROPS}){
  if(!this.effects||!this.contactEffects||!this.projectileImpact||!this.projectileDrop||!this.random)
   throw Error('Native boss missile effect or item owners unavailable');
  if(!owner.model||!this.pool.lifecycle.owns(owner)||target&&(!target.model||!this.pool.lifecycle.owns(target)))
   throw Error('Native 00B620 boss missile actor unavailable');
  const direction=projectileUnit(difference(tip,base));
  if(!direction)throw Error('Native 030EF0 missile launcher axis is degenerate');
  const slot=this.freeSlot();
  if(slot<0)return null;
  const actor=this.pool.allocate(NATIVE_BOSS_MISSILE_MODELS[0]);
  if(!actor)return null;
  let marker:NativePoolActor|null=null,launchEffect:NativeEmitterHandle|undefined;
  try{
   marker=this.pool.allocate(NATIVE_BOSS_MISSILE_MODELS[1],8);
   const model=actor.model!,body=actor.physics!;
   this.placement.place(actor,origin,0);
   this.placement.heading(actor,owner.model.heading);
   body.flags=0x13;body.groundHeight=0;body.contactFlags=0;body.verticalVelocity=0;
   actor.stageFlags&=~8;actor.word(1370,0);model.dword(248,model.u32(248)|0x80000000);
   if(marker){
    const shading=marker.model!;
    shading.parent=model;shading.word(224,0);shading.flags|=1;
   }
   this.pool.applyMotionBounds(actor,NATIVE_BOSS_MISSILE_BOUNDS);
   launchEffect=this.contactEffects.start(72,origin,owner.model.heading);
   this.entries[slot]={kind:'missile',body:actorRef(actor),holder:null,marker:marker?actorRef(marker):null,source:actorRef(owner),target:target?actorRef(target):null,
    damage,health:100,pendingHit:null,...missileAngles(direction),flight,
    left:flight.duration,scaleTicks:0,targetScale:owner.model.scaleZ,stopAtWall:false,updates:0,trails:Array(32).fill(null),nextTrail:0};
   this.next=(slot+1)%this.entries.length;
   return actor;
  }catch(error){
   launchEffect?.cancelBeforeUpdate();
   if(marker&&this.pool.lifecycle.owns(marker))this.pool.lifecycle.release(marker);
   this.pool.lifecycle.release(actor);
   throw error;
  }
 }
 /** 00B8D0 → 006F50/031040. The receiver is the firing controller's
  * mailbox, which is borrowed for as long as that actor lease survives. */
 launchBossShell(owner:NativePoolActor,origin:WorldPoint,landing:WorldPoint,pattern:NativeBossShellPattern,attackType:number,damage:number,reflected:EnemyShell['reflected']){
  if(!this.effects||!this.contactEffects||!this.projectileImpact||!this.random)throw Error('Native boss shell effect owners unavailable');
  if(!owner.model||!this.pool.lifecycle.owns(owner))throw Error('Native 00B8D0 shell launcher unavailable');
  const slot=this.freeSlot();
  if(slot<0)return null;
  const riseTicks=20+(pattern<4?this.random.inclusive(2,10):0);
  const actor=this.pool.allocate(NATIVE_BOSS_SHELL_MODELS[0]);
  if(!actor)return null;
  let marker:NativePoolActor|null=null,launchEffect:NativeEmitterHandle|undefined;
  try{
   marker=this.pool.allocate(NATIVE_BOSS_SHELL_MODELS[1],8);
   if(!marker){this.pool.lifecycle.release(actor);return null;}
   const model=actor.model!,body=actor.physics!,child=marker.model!;
   this.placement.place(actor,origin,0);
   this.placement.heading(actor,owner.model.heading);
   model.flags|=2;body.flags=0x2071;body.groundHeight=landing[2];
   body.contactFlags=0;body.verticalVelocity=0;body.gravity=mul(body.gravity,.8);
   child.parent=model;child.word(224,0);child.flags|=1;
   child.float(120,mul(child.f32(120),1.01));child.scaleZ=mul(child.scaleZ,1.01);
   launchEffect=this.contactEffects.start(72,origin,owner.model.heading);
   this.entries[slot]={kind:'shell',body:actorRef(actor),holder:null,marker:actorRef(marker),source:actorRef(owner),damage,
    pendingHit:null,riseTicks,landing:[...landing],left:attackType===14?360:280,scaleTicks:0,phase:'rise',bounce:mul(.2,14),
    hasBounced:false,beeps:0,direction:[0,0,0],reflected,updates:0,trails:Array(32).fill(null),nextTrail:0};
   this.next=(slot+1)%this.entries.length;
   return actor;
  }catch(error){
   launchEffect?.cancelBeforeUpdate();
   if(marker&&this.pool.lifecycle.owns(marker))this.pool.lifecycle.release(marker);
   this.pool.lifecycle.release(actor);
   throw error;
  }
 }
 /** 02DE00(2) counts allocated shell slots throughout the common registry. */
 get activeBossShells(){
  return this.entries.filter(entry=>entry?.kind==='shell').length;
 }
 /** 00B4D0 counts the controller's surviving missile tasks. */
 activeBossMissiles(owner:NativePoolActor){
  return this.entries.filter(entry=>entry?.kind==='missile'&&entry.source.actor===owner&&
   entry.source.generation===owner.allocationGeneration&&entry.body.generation===entry.body.actor.allocationGeneration&&
   this.pool.lifecycle.owns(entry.body.actor)).length;
 }
 /** 0155C0 counts only the existing mine tasks belonging to this boss lease. */
 activeBossMines(owner:NativePoolActor){
  return this.entries.filter(entry=>entry?.kind==='mine'&&entry.source.actor===owner&&
   this.live(entry.source)&&this.live(entry.body)).length;
 }
 /** 0086F0 clears targeting on surviving missiles fired by this controller. */
 clearBossMissileTargets(owner:NativePoolActor){
  for(const entry of this.entries)if(entry?.kind==='missile'&&entry.source.actor===owner&&
   entry.source.generation===owner.allocationGeneration&&this.live(entry.body))
   entry.target=null;
 }
 /** 02DEA0 retains the latest kind even if a hit is already pending. */
 offerProjectileHit(actor:NativePoolActor,selection:number){
  const entry=this.entries.find((item):item is EnemyMine|EnemyMissile|EnemyShell=>
   (item?.kind==='mine'||item?.kind==='missile'||item?.kind==='shell')&&item.body.actor===actor&&this.live(item.body));
  if(!entry)return false;
  if(!Number.isInteger(selection)||selection<0||selection>=mineShotDamage.length)
   throw Error('Native 02DEA0 projectile impact kind outside table');
  const first=entry.pendingHit===null;
  entry.pendingHit=selection;
  return first;
 }
 /** 02AA70/039AC0 -> 030FA0/030F30. Splash animation lives in the
  * same native registry as projectiles and outlives the falling actor. */
 startHazardSplash(surface:11|15,position:WorldPoint,heading:number,cueOrigin:WorldPoint){
  const {pool,effects}=this;
  if(!effects)throw Error('Native 041380 hazard splash sound owner unavailable');
  const slot=this.freeSlot();
  const actor=slot>=0?pool.allocate(NATIVE_HAZARD_SPLASH_MODELS[surface===11?0:1],8):null;
  if(actor){
   try{
    const {model,physics:body}=actor,channel=model?.channels[0];
    if(!model||!body||!channel)throw Error('Native 030FA0 hazard splash parts unavailable');
    this.placement.place(actor,position,0);
    this.placement.heading(actor,heading);
    body.flags|=0x8000;
    model.flags=0;
    requestNativeActorMotion(actor,0);
    this.entries[slot]={kind:'splash',body:{actor,generation:actor.allocationGeneration},holder:null};
    this.next=(slot+1)%this.entries.length;
   }catch(error){pool.lifecycle.release(actor);throw error;}
  }
  effects.sound(NATIVE_HAZARD_SPLASH_CUE,cueOrigin);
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
   const entry:EnemyGrenade={kind:'grenade',body:{actor:body,generation:body.allocationGeneration},effect:effect?{actor:effect,generation:effect.allocationGeneration}:null,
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
 /** 065EE0 uses the same 030F30 slots as grenades. The two bone positions are
  * sampled when the original motion key is consumed, before the next tick detaches. */
 attachBall(owner:NativePoolActor,alternate:boolean,damage:number,origin:WorldPoint,base:WorldPoint){
  const {random,contactEffects,effects,pool}=this;
  if(!random||!contactEffects||!effects||!owner.model?.psca)throw Error('Native065EE0 ball projectile owners unavailable');
  const index=this.freeSlot();
  if(index<0)throw Error('Native030F30 projectile registry exhausted');
  const id=alternate?NATIVE_BALL_PROJECTILE_MODELS[random.inclusive(0,2)%2]:58;
  const actor=pool.allocate(id,0);
  if(!actor)throw Error('Native065EE0 ball projectile actor unavailable');
  let trail:NativeEmitterHandle|undefined;
  try{
   const heading=nativeBearing(base,origin),parent=owner.model,body=actor.physics!,model=actor.model!;
   trail=contactEffects.start(180,origin,parent.heading);
   const lateral=mul(random.float(-.005,.005),contactEffects.spread);
   const dx=sub(origin[0],base[0]),dy=sub(origin[1],base[1]);
   const forward=add(mul(random.float(-.01,.04),contactEffects.spread),mul(Math.sqrt(add(mul(dx,dx),mul(dy,dy))),.4));
   const lift=add(add(mul(sub(origin[2],base[2]),3),.005),mul(random.float(-0,.015),contactEffects.spread));
   const spinX=random.float(-.6,.6),spinY=random.float(-.4,.4);
   random.float(-.1,.1); // 065EE0 samples all three rotation components. 02DF80 consumes the first two.
   this.placement.place(actor,origin,0);
   this.placement.heading(actor,heading);
   model.parent=parent;model.word(224,32);model.position.fill(0);
   body.flags|=0x8000;
   if(!alternate)body.gravity=0;
   initializeNativeActorBounds(actor,parent.psca!,1);
   const holder={actor:owner,generation:owner.allocationGeneration};
   this.entries[index]={kind:'contact',body:{actor,generation:actor.allocationGeneration},holder,trail,
    lateral,forward,lift,spinX,spinY,damage,radius:alternate?.8:.4,hitKind:alternate?8:13,hitCue:alternate?236:235,
    delay:2,left:150,mask:1,previous:[...owner.model.position]};
   this.next=(index+1)%this.entries.length;
   return forward;
  }catch(error){
   trail?.cancelBeforeUpdate();
   pool.lifecycle.release(actor);
   throw error;
  }
 }
 /** 066870/0313F0 detaches before this actor's next controller action. */
 detachBall(owner:NativePoolActor){
  const entry=this.heldContact(owner);
  if(!entry)return;
  const actor=entry.body.actor;
  const parent=owner.model!;
  this.launchContact(entry,[...actor.physics!.position]);
  this.effects!.sound(179,[...parent.position]);
  // 0669D1 applies the first size step and retires the scale slot.
  const scale=add(mul(div(1,8),.9),.1);
  initializeNativeActorBounds(actor,parent.psca!,entry.hitKind===8?scale:mul(scale,3));
 }
 private heldContact(owner:NativePoolActor){
  return this.entries.find((item):item is EnemyContactProjectile=>item?.kind==='contact'&&item.holder?.actor===owner&&item.holder.generation===owner.allocationGeneration&&this.live(item.body));
 }
 private launchContact(entry:EnemyContactProjectile,position:WorldPoint,heading?:number){
  const actor=entry.body.actor,body=actor.physics!,model=actor.model!;
  this.placement.place(actor,position,0);
  if(heading!==undefined)this.placement.heading(actor,heading);
  model.parent=null;model.word(224,-1);
  body.verticalVelocity=mul(Math.sign(entry.lift),Math.sqrt(mul(mul(Math.abs(entry.lift),2),body.gravity)));
  body.contactFlags=0;body.flags=(body.flags|0x6010)&~1;
  entry.holder=null;
 }
 /** 0685C0 constructs the same 01FBF0 projectile as the ball, with a different body and radius. */
 attachFlying(owner:NativePoolActor,charged:boolean,damage:number,origin:WorldPoint,duration:number){
  const existing=this.heldContact(owner);
  if(existing){
   if(charged)existing.trail?.move(origin,undefined,.1);
   return false;
  }
  const {pool,contactEffects,effects}=this,parent=owner.model!;
  if(!contactEffects||!effects)throw Error('Native0685C0 flying projectile owners unavailable');
  const index=this.freeSlot();
  if(index<0)throw Error('Native030F30 projectile registry exhausted');
  const actor=pool.allocate(NATIVE_FLYING_PROJECTILE_MODELS[Number(charged)],0);
  if(!actor)throw Error('Native0685C0 flying projectile actor unavailable');
  let trail:NativeEmitterHandle|undefined,chargeEffect:NativeEmitterHandle|undefined;
  try{
   this.placement.place(actor,origin,0);
   this.placement.heading(actor,parent.heading);
   const body=actor.physics!,model=actor.model!;
   model.parent=parent;model.word(224,19);model.position.fill(0);
   body.flags|=0x8000;body.gravity=mul(body.gravity,.025);
   trail=contactEffects.start(charged?87:86,origin,parent.heading);
   if(charged){
    if(duration<=0)throw Error('Native068FE0 flying charge duration unavailable');
    effects.sound(248,[...parent.position]);
    trail?.move(origin,undefined,.1); // 06B3E0 → FD910
    chargeEffect=contactEffects.start(88,origin,parent.heading);
    initializeNativeActorBounds(actor,model.psca!,0);
    body.flags|=0x81;
   }
   this.entries[index]={kind:'contact',body:{actor,generation:actor.allocationGeneration},holder:{actor:owner,generation:owner.allocationGeneration},
    trail,lateral:0,forward:0,lift:0,spinX:0,spinY:0,damage,radius:charged?.85:.38,hitKind:charged?8:7,hitCue:180,
    delay:2,left:150,mask:1,previous:[...parent.position],charge:charged?{ticks:0,duration,effect:chargeEffect}:undefined};
   this.next=(index+1)%this.entries.length;
   return true;
  }catch(error){chargeEffect?.cancelBeforeUpdate();trail?.cancelBeforeUpdate();pool.lifecycle.release(actor);throw error;}
 }
 hasFlyingCharge(owner:NativePoolActor){return !!this.heldContact(owner)?.charge;}
 /** 068FE0 updates the held model and its two emitters before the 02AA70 motion keys. */
 advanceFlyingCharge(owner:NativePoolActor,origin:WorldPoint){
  const entry=this.heldContact(owner),charge=entry?.charge;
  if(!entry||!charge)return false;
  const actor=entry.body.actor;
  const size=add(.1,mul(2.9,Math.min(div(++charge.ticks,charge.duration),1)));
  initializeNativeActorBounds(actor,actor.model!.psca!,size);
  entry.trail?.move(origin);
  charge.effect?.move(origin);
  return charge.ticks>charge.duration;
 }
 /** 0688A0 detaches from bone 19, using the vector from bone 20 and the shared RNG. */
 detachFlying(owner:NativePoolActor,origin:WorldPoint,base:WorldPoint,speed:number,mask:number){
  const entry=this.heldContact(owner);
  if(!entry)return;
  const {random,contactEffects,effects}=this;
  if(!random||!contactEffects||!effects)throw Error('Native0688A0 flying launch owners unavailable');
  const jitter=contactEffects.spread,charged=!!entry.charge,heading=nativeBearing(base,origin);
  entry.lateral=mul(random.float(-.01,.01),jitter);
  entry.lift=add(speed,mul(random.float(-.1,.1),jitter));
  entry.forward=add(add(mul(sub(origin[2],base[2]),6.25),.15),mul(random.float(-.02,.1),jitter));
  if(charged){entry.lift=add(entry.lift,.75);entry.forward=mul(entry.forward,.85);}
  entry.mask=mask;
  this.launchContact(entry,origin,heading);
  entry.body.actor.physics!.flags&=~0x80;
  effects.sound(247,[...owner.model!.position]);
  contactEffects.start(89,origin,owner.model!.heading);
  entry.charge?.effect?.stop();entry.charge=undefined;
 }
 releaseFlyingCharge(owner:NativePoolActor){
  const entry=this.heldContact(owner);
  if(entry?.charge)this.release(entry);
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
 advance(map:NativeMapCollision|null,clock:NativeWorldClock,pose:NativeModelPose){
  for(const entry of this.entries){
   if(!entry)continue;
   if(!this.live(entry.body)||(entry.holder&&!this.live(entry.holder))){this.release(entry);continue;}
   if(!map)throw Error('Native031610 projectile collision owner unavailable');
   if(entry.kind==='missile'){
    // 02E630 skips the marker update when 007240 did not allocate one.
    if(entry.marker&&this.live(entry.marker)){
     const marker=entry.marker.actor;
     applyNativeActorSurface(marker,marker,this.globals,map,this.floor,clock.integerDelta);
    }
    this.advanceBossMissile(entry,clock,pose);
    continue;
   }
   const actor=entry.body.actor,source=entry.holder?.actor??actor;
   applyNativeActorSurface(actor,source,this.globals,map,this.floor,clock.integerDelta);
   if(entry.kind==='splash'){
    const model=actor.model!,channel=model.channels[0]!;
    if(channel.flags&1)this.release(entry); // 02EBB0 ends on the resolved motion's completion bit.
    else if(model.parent)model.flags=0x2000;
    continue;
   }
   if(entry.kind==='contact'){this.advanceContactProjectile(entry,clock);continue;}
   if(entry.kind==='mine'){this.advanceBossMine(entry,clock);continue;}
   if(entry.kind==='shell'){
    if(!this.live(entry.marker)){this.release(entry);continue;}
    this.advanceBossShell(entry,clock);
    continue;
   }
   const flight=entry.flight;
   if(flight)this.advanceMomentum(actor,flight,clock.normalizedDelta);
   if(entry.effect&&this.live(entry.effect))applyNativeActorSurface(entry.effect.actor,entry.holder?.actor??entry.effect.actor,this.globals,map,this.floor,clock.integerDelta);
   if(!flight)continue;
   if(flight.ticks===0){if(flight.dropped)this.release(entry);else this.explode(entry);}
   else{flight.ticks--;this.bounce(entry,map,clock);}
  }
 }
 /** 02E630 resolves movement before 030150 processes contacts and retirement. */
 private advanceBossMissile(entry:EnemyMissile,clock:NativeWorldClock,pose:NativeModelPose){
  const actor=entry.body.actor,model=actor.model!,body=actor.physics!,origin:WorldPoint=[...model.position];
  const {speed,turnRate,proximity,blastRadius,scaleDuration,cues,drops}=entry.flight;
  const cos=f(Math.cos(entry.pitch));
  let direction:WorldPoint=[f(Math.sin(entry.pitch)),mul(cos,Math.sin(entry.axisY)),mul(cos,Math.cos(entry.axisY))];
  const target=entry.target&&this.live(entry.target)?entry.target.actor.model:null;
  if(target){
   pose.evaluate(target,clock);
   const goal=projectileUnit(difference(pose.bonePoint(target,8,[0,0,0]),origin));
   if(goal){
    const turn:WorldPoint=[0,0,0];
    for(let i=0;i<3;i++)turn[i]=add(direction[i],mul(sub(goal[i],direction[i]),turnRate));
    const next=projectileUnit(turn);
    if(next){
     const step:WorldPoint=[0,0,0];
     for(let i=0;i<3;i++)step[i]=sub(add(origin[i],mul(next[i],speed)),origin[i]);
     const steered=projectileUnit(step);
     if(steered){
      direction=steered;
      const {pitch,axisY}=missileAngles(direction);
      entry.pitch=pitch;entry.axisY=axisY;
     }
    }
   }
   model.float(128,nativeWrapAngle(add(Math.atan(-direction[2]),Math.PI/2)));
   model.heading=nativeWrapAngle(f(Math.atan2(direction[1],direction[0])));
  }else{
   model.float(128,entry.pitch);model.float(132,entry.axisY);
   entry.stopAtWall=true; // 02EAF7 sets +424 only on the targetless branch.
  }
  for(let i=0;i<3;i++)body.pendingMovement[i]=mul(direction[i],speed);

  const delta=clock.normalizedDelta;
  this.advanceTrails(entry,delta,2,4,!(body.contactFlags&2),model.heading,()=>{
   pose.evaluate(model,clock);
   return pose.bonePoint(model,2,[0,0,0]);
  });
  if(entry.scaleTicks<scaleDuration){
   const p=div(entry.scaleTicks,scaleDuration),scale=add(mul(sub(1,p),.2),mul(p,entry.targetScale));
   entry.scaleTicks=add(entry.scaleTicks,delta);model.float(120,scale);model.scaleZ=scale;
  }
  if(entry.updates===1)this.effects!.sound(cues[0],origin);
  let blast=entry.left===0,retire=blast,effect=39;
  if((actor.stageFlags&8)&&actor.i16(1368)<0){retire=true;effect=150;}
  actor.stageFlags&=~8;
  if(entry.pendingHit!==null){
   const selection=entry.pendingHit,damage=missileShotDamage[selection];entry.pendingHit=null;
   entry.health=Math.max(0,entry.health-damage);
   if(!entry.health){
    retire=true;effect=150;
    const item=drops[this.random!.inclusive(0,drops.length-1)];
    if(item)this.projectileDrop!(actor,item);
   }else if(!retire)this.projectileImpact!(origin,selection,damage>0);
  }
  const mask=0x4001;
  for(const {actor:hit,impact} of nativeCapsuleContacts(this.pool.actors,actor,origin,origin,proximity,mask,0,0)){
   effect=150;
   if(hit.flags&2||hit.stageFlags&1)continue;
   if(hit.flags&0x4000){this.postBossProjectileHit(hit,impact,-32768,entry.body,false);break;}
   retire=blast=true;
  }
  if(body.contactFlags&(entry.stopAtWall?15:11))retire=blast=true;
  if(!retire){entry.left--;return;}
  if(blast){
   for(const {actor:hit,impact} of nativeCapsuleContacts(this.pool.actors,actor,origin,origin,blastRadius,mask,0,0)){
    if((hit.flags&3)!==1||hit.stageFlags&1)continue;
    this.postBossProjectileHit(hit,impact,entry.damage,entry.source,true);
    break;
   }
  }
  this.contactEffects!.start(effect,origin,model.heading);
  this.effects!.sound(cues[1],origin);
  this.release(entry);
 }
 private advanceTrails(entry:ProjectileTrails,delta:number,cadence:number,life:number,enabled:boolean,heading:number,position:()=>WorldPoint){
  for(let i=0;i<entry.trails.length;i++){
   const trail=entry.trails[i];
   if(!trail)continue;
   trail.left=sub(trail.left,delta);
   if(trail.left<=0){trail.emitter.stop();entry.trails[i]=null;}
  }
  if(++entry.updates%cadence||!enabled||entry.trails[entry.nextTrail])return;
  const emitter=this.contactEffects!.start(71,position(),heading);
  if(emitter){
   entry.trails[entry.nextTrail]={emitter,left:life};
   entry.nextTrail=(entry.nextTrail+1)%entry.trails.length;
  }
 }
 private postBossProjectileHit(hit:NativePoolActor,impact:WorldPoint,damage:number,source:ActorRef,command:boolean){
  for(let i=0;i<3;i++)hit.float(40+4*i,impact[i]);
  hit.stageFlags|=8;hit.word(1368,damage);hit.word(1370,8);hit.bytes[1372]=0;
  hit.hitSource=this.live(source)?source:null;
  if(command){hit.word(38,hit.u16(36));hit.word(36,1);}
 }
 /** 02E160 → 02F160 uses the body result from the previous physics pass. */
 private advanceBossShell(entry:EnemyShell,clock:NativeWorldClock){
  const actor=entry.body.actor,model=actor.model!,body=actor.physics!,child=entry.marker.actor;
  const sound=this.effects!.sound,start=this.contactEffects!.start,[bounceCue,warningCue,reflectCue,blastCue]=NATIVE_BOSS_SHELL_CUES;
  if(entry.phase==='rise'){
   if(entry.riseTicks>0){entry.riseTicks--;body.pendingMovement[2]=mul(14,.1);}
   else{
    body.flags&=~0x2011;body.contactFlags=0;body.pendingMovement[2]=0;
    model.position[0]=entry.landing[0];model.position[1]=entry.landing[1];
    model.position[2]=body.position[2]=10;
    entry.phase='fall';
   }
  }
  if(entry.phase!=='reflected'&&(body.contactFlags&2)&&entry.bounce>f(.01)){
   entry.bounce=mul(entry.bounce,.2);
   const height=mul(entry.bounce,model.scaleZ);
   body.verticalVelocity=f(Math.sqrt(mul(mul(height,2),body.gravity)));
   body.contactFlags&=~3;
   if(!entry.hasBounced)sound(bounceCue,[...model.position]);
   entry.hasBounced=true;
  }
  if(entry.phase!=='reflected'&&body.contactFlags&3)entry.phase='ground';
  body.pendingMovement[0]=mul(entry.direction[0],.7);body.pendingMovement[1]=mul(entry.direction[1],.7);
  model.float(128,mul(div(mul(entry.direction[0],-Math.PI),180),20));
  model.float(132,mul(div(mul(entry.direction[1],-Math.PI),180),20));
  const origin:WorldPoint=[...model.position];
  let retire=false,blastMask=1;
  if(entry.phase==='fall')retire=!!(body.contactFlags&0x40);
  else if(entry.phase==='ground'){
   retire=entry.left===0||!!(body.contactFlags&0x40);
   if(entry.left===90){child.model!.flags&=~1;requestNativeActorMotion(child,0);}
   if(!(child.model!.flags&1)&&entry.beeps++%20===0)sound(warningCue,origin);
   if(entry.pendingHit!==null){
    const selection=entry.pendingHit;entry.pendingHit=null;
    if(selection===3){
     const horizontal:WorldPoint=[sub(origin[0],this.globals.readFloat(0x802cc4)),sub(origin[1],this.globals.readFloat(0x802cc8)),0];
     entry.direction=projectileUnit(horizontal)??[0,0,0];
     requestNativeActorMotion(actor,0);
     body.pendingMovement[0]=0;body.pendingMovement[1]=0;model.float(128,0);model.float(132,0);
     body.verticalVelocity=f(Math.sqrt(mul(mul(mul(model.scaleZ,2),2),body.gravity)));
     body.flags|=0x2000;entry.phase='reflected';sound(reflectCue,origin);
    }else this.projectileImpact!(origin,selection,false,.3);
   }
  }else if(entry.phase==='reflected'){
   retire=!!(body.contactFlags&0xc);
   for(const {actor:target,impact} of nativeCapsuleContacts(this.pool.actors,actor,origin,origin,f(1.2),8,0,0)){
    retire=true;
    if(target.stageFlags&1)continue;
    for(let i=0;i<3;i++)target.float(40+i*4,impact[i]);
    if(this.live(entry.source))entry.reflected(body.contactFlags&0xc?6:4);
    blastMask=8;
    break;
   }
  }
  this.advanceTrails(entry,clock.normalizedDelta,1,3,!!(body.contactFlags&0x1800)&&!entry.hasBounced,model.heading,()=>origin);
  if(entry.scaleTicks<30){
   const p=div(entry.scaleTicks,30),scale=add(mul(sub(1,p),.5),mul(p,2));
   entry.scaleTicks=add(entry.scaleTicks,clock.normalizedDelta);model.float(120,scale);model.scaleZ=scale;
  }
  if(retire){
   for(const {actor:target,impact} of nativeCapsuleContacts(this.pool.actors,actor,origin,origin,4,blastMask,0,0)){
    if(target.stageFlags&1)continue;
    if(target.flags&1)this.postBossProjectileHit(target,impact,entry.damage,entry.source,true);
    else for(let i=0;i<3;i++)target.float(40+i*4,impact[i]);
   }
   start(151,origin,model.heading);sound(blastCue,origin);this.release(entry);
   return;
  }
  if(body.contactFlags&1)entry.left--;
  for(let i=0;i<3;i++)body.position[i]=model.position[i];
  body.smoothedZ=model.groundHeight;
 }
 /** 02E3A0/02FE60 in registry order, before the player-shot pass. */
 private advanceBossMine(entry:EnemyMine,clock:NativeWorldClock){
  const actor=entry.body.actor,model=actor.model!,body=actor.physics!;
  const {effects,contactEffects,projectileImpact}=this;
  if(entry.phase==='rise'){
   if(entry.delay){entry.delay--;body.pendingMovement[2]=f(1.2);}
   else{
    this.placement.place(actor,[entry.landing[0],entry.landing[1],22],0);
    body.groundHeight=model.groundHeight=1.5;
    body.verticalVelocity=0;body.pendingMovement[2]=0;body.contactFlags=0;body.flags&=~1;
    actor.stageFlags=0;actor.flags|=0x2000;entry.phase='fall';
   }
  }else if(entry.phase==='fall'){
   if(body.contactFlags&2){
    entry.phase='settling';body.flags|=1;entry.restZ=model.position[2];entry.travel=mul(entry.restZ,.3);
    effects!.sound(NATIVE_BOSS_MINE_CUES[0],[...model.position]);
   }
  }else{
   entry.phaseAngle=add(entry.phaseAngle,8);
   if(entry.phaseAngle>360)entry.phaseAngle=sub(entry.phaseAngle,360);
   let wave=f(Math.sin(mul(entry.phaseAngle,f(Math.PI/180))));
   if(entry.phase==='settling'&&entry.phaseAngle>=180){
    entry.phase='armed';body.flags&=~0x10;entry.travel=mul(entry.travel,.4);wave=0;
   }
   model.position[2]=sub(entry.restZ,mul(wave,entry.travel));
  }
  for(let i=0;i<3;i++)body.position[i]=model.position[i];
  body.smoothedZ=model.groundHeight;
  if(entry.scaleTicks<30){
   const phase=div(entry.scaleTicks,30),scale=add(mul(sub(1,phase),.5),mul(phase,2));
   entry.scaleTicks=add(entry.scaleTicks,clock.normalizedDelta);model.float(120,scale);model.scaleZ=scale;
  }
  if(entry.phase==='rise'||entry.phase==='fall')return;
  model.heading=nativeWrapAngle(add(model.heading,.1));
  let detonate=!!(actor.stageFlags&8)&&actor.i16(1368)<0;
  actor.stageFlags&=~8;
  const origin:WorldPoint=[...model.position];
  if(entry.pendingHit!==null){
   const selection=entry.pendingHit;entry.pendingHit=null;
   const damage=mineShotDamage[selection];
   entry.health=Math.max(0,entry.health-damage);
   if(!entry.health)detonate=true;
   else if(!detonate)projectileImpact!(origin,selection,damage>0);
  }
  const mask=9,chainMask=0x4000;
  // 016FA0 writes 1.4 to +108 for 02FE60's proximity query.
  // 02D7D0 uses the separate +112 radius below after detonation.
  for(const {actor:target,impact} of nativeCapsuleContacts(this.pool.actors,actor,origin,origin,f(1.4),mask|chainMask,0,0)){
   if(target.flags&2||target.stageFlags&1)continue;
   detonate=true;
   if(!(target.flags&chainMask))continue;
   for(let i=0;i<3;i++)target.float(40+4*i,impact[i]);
   target.stageFlags|=8;target.word(1368,-32768);target.word(1370,8);target.bytes[1372]=0;
   target.hitSource=this.live(entry.body)?entry.body:null;
   break;
  }
  if(!detonate)return;
  for(const {actor:target,impact} of nativeCapsuleContacts(this.pool.actors,actor,origin,origin,3,mask,0,0)){
   if((target.flags&0xb)!==1||target.stageFlags&1)continue;
   for(let i=0;i<3;i++)target.float(40+4*i,impact[i]);
   target.stageFlags|=8;target.word(1368,entry.damage);target.word(1370,8);target.bytes[1372]=0;
   target.hitSource=this.live(entry.source)?entry.source:null;
   target.word(38,target.u16(36));target.word(36,1);
   break;
  }
  contactEffects!.start(NATIVE_BOSS_MINE_EFFECT,[origin[0],origin[1],sub(origin[2],1)],model.heading);
  effects!.sound(NATIVE_BOSS_MINE_CUES[1],origin);
  this.release(entry);
 }
 /** 02DF80 runs before the kind-specific contact or fuse callback. */
 private advanceMomentum(actor:NativePoolActor,motion:ProjectileMomentum,delta:number){
  const model=actor.model!,body=actor.physics!;
  motion.forward=mul(motion.forward,.9999);motion.lateral=mul(motion.lateral,.9999);
  const forward=mul(motion.forward,delta),lateral=mul(motion.lateral,delta),cos=f(Math.cos(model.heading)),sin=f(Math.sin(model.heading));
  body.pendingMovement[0]=add(body.pendingMovement[0],sub(mul(cos,forward),mul(sin,lateral)));
  body.pendingMovement[1]=add(body.pendingMovement[1],add(mul(sin,forward),mul(cos,lateral)));
  motion.spinX=mul(motion.spinX,.9999);motion.spinY=mul(motion.spinY,.9999);
  model.float(128,nativeWrapAngle(add(model.f32(128),mul(motion.spinX,delta))));
  model.float(132,nativeWrapAngle(add(model.f32(132),mul(motion.spinY,delta))));
 }
 private advanceContactProjectile(entry:EnemyContactProjectile,clock:NativeWorldClock){
  const actor=entry.body.actor,model=actor.model!,body=actor.physics!;
  if(entry.holder)return;
  if(!entry.left){this.release(entry);return;}
  this.advanceMomentum(actor,entry,clock.normalizedDelta);
  const current:WorldPoint=[...model.position];
  if(entry.delay)entry.delay--;
  else{
   entry.left--;
   // 306C0 tests the travelled segment using the radius from 01FBF0 and the detach mask.
   for(const {actor:target,impact,region} of nativeCapsuleContacts(this.pool.actors,actor,current,entry.previous,entry.radius,entry.mask,0,0)){
    if(target.stageFlags&1)continue;
    if(target.flags&1){
     entry.previous.forEach((value,index)=>target.float(40+4*index,value));
     target.stageFlags|=8;target.word(1368,entry.damage);target.word(1370,entry.hitKind);target.bytes[1372]=1;
     target.hitSource=null;target.word(38,target.u16(36));target.word(36,1);
    }else{
     impact.forEach((value,index)=>target.float(40+4*index,value));
     if((target.flags&4)&&!(target.flags&0x20))this.enemyContact(target,current,region,true,entry.hitKind);
    }
    this.contactEffects!.start(46,current,model.heading);
    this.effects!.sound(entry.hitCue,current);
    this.release(entry);
    return;
   }
  }
  entry.previous=current;entry.trail?.move(current);
  if(body.contactFlags&7)this.release(entry);
 }
 release(entry:EnemyProjectile){
  const slot=this.entries.indexOf(entry);
  if(slot<0)return;
  if(entry.kind==='contact'){entry.charge?.effect?.stop();entry.trail?.stop();}
  else if(entry.kind==='grenade'&&entry.effect&&this.live(entry.effect))this.pool.lifecycle.release(entry.effect.actor);
  else if(entry.kind==='mine'||entry.kind==='missile'||entry.kind==='shell'){
   if(entry.kind!=='mine')for(const trail of entry.trails)trail?.emitter.stop();
   if(entry.marker&&this.live(entry.marker))this.pool.lifecycle.release(entry.marker.actor);
  }
  if(this.live(entry.body))this.pool.lifecycle.release(entry.body.actor);
  this.entries[slot]=null;
 }
 clear(){for(const entry of this.entries)if(entry)this.release(entry);this.next=0;}
 clearBossRegistry(){
  for(const entry of this.entries)if(entry?.kind==='mine'||entry?.kind==='missile'||entry?.kind==='shell')this.release(entry);
 }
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
