import {NativePoolActor,type NativeActorBody,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeBpeRuntime,NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeCharacterResources} from './native-character-preload.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import type {NativeEventPoint,NativeItemRecipe,NativeItemTable,Placement} from './scene-data.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativeRandom} from './native-random.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {nativeBearing} from './player-controller.ts';

export function nativePickupMarker(item:NativeItemRecipe){
 if([388,412,413].includes(item.modelId))return null;
 if(item.kind===1)return [292,126] as const;
 if(item.kind===2)return [291,125] as const;
 if((item.kind>=3&&item.kind<=10)||(item.kind>=12&&item.kind<=14))return [290,124] as const;
 if(item.kind>=16&&item.kind<=18)return [293,145-item.kind] as const;
 return null;
}

export function nativePickupSupported(kind:number){return (kind>=1&&kind<=10)||(kind>=12&&kind<=14)||(kind>=16&&kind<=18);}
export const NATIVE_PICKUP_FILE_BOX_CUE=23;
export function nativePickupSkillEffect(item:NativeItemRecipe){return item.kind===19&&item.modelId===543?62:null;}
export function nativePickupAssetsReady<T>(resources:NativeCharacterResources<T>,item:NativeItemRecipe){
 const marker=nativePickupMarker(item),skillEffect=nativePickupSkillEffect(item);
 return resources.models.has(item.modelId)&&(!marker||resources.models.has(marker[0])&&resources.effects.has(marker[1]))
  &&(item.kind!==1||resources.effects.has(60))&&(skillEffect===null||resources.effects.has(skillEffect));
}

const randomAmmoSlots=[0,4,3,2,1] as const;
const ammoKindBySlot=[3,7,6,5,4] as const;

export async function prepareNativePickup<T>(resources:NativeCharacterResources<T>,effects:NativeBpeRuntime<T>,item:NativeItemRecipe){
 const marker=nativePickupMarker(item);
 for(const id of marker?[item.modelId,marker[0]]:[item.modelId])if(!resources.models.has(id))await resources.model(id);
 const ids=marker?[marker[1]]:[];
 if(item.kind===1)ids.push(60);
 const skillEffect=nativePickupSkillEffect(item);
 if(skillEffect!==null)ids.push(skillEffect);
 for(const id of ids){
  if(!resources.effects.has(id))await resources.effect(id);
  const resource=resources.effects.get(id);
  if(!resource)throw Error(`Native 06AFE0 pickup effect ${id} unavailable`);
  effects.prepare(resource);
 }
}

type Lease={actor:NativePoolActor;generation:number;item:NativeItemRecipe};
const f=Math.fround;
const rareDropGroups=[13,14,15] as const;
/** Default rows from 2E2E20/2E2E60, with POST_ENM overrides. */
export function nativeEnemyDropGroups(record:Uint8Array,kind:0|1|2|3|4|5|6|7|9|12){
 if(record.length<3152)throw Error('Native 038B30 POST_ENM3152 required');
 const data=new DataView(record.buffer,record.byteOffset,record.byteLength),first=data.getInt16(2596,true);
 const second=data.getInt16(2598,true);
 return first===1?null:[first||(kind>=8?1:2+kind),second||(kind>=8?2:2+kind)] as const;
}
export function nativeEnemyDropDependencies(table:NativeItemTable,groups:readonly [number,number]){
 const ids=new Set([...table.dropRow(0,groups[0]),...rareDropGroups.flatMap(id=>table.dropRow(0,id)),...table.dropRow(1,groups[1])]);
 ids.delete(0);
 return Array.from(ids,id=>table.recipe(id));
}
/** 038B30 rolls both pools before 038DC0 allocates either result. */
export function rollNativeEnemyDrops(table:NativeItemTable,groups:readonly [number,number],rare:boolean,skillBonus:number,random:NativeRandom){
 const chances=table.dropChances(),first=rare?rareDropGroups[random.inclusive(0,2)]:groups[0],bonus=f(f(skillBonus)/100);
 const roll=(pool:0|1,group:number,extra:number)=>table.dropRow(pool,group)
  .find((id,slot)=>id!==0&&f(chances[slot]+extra)>=random.float(0,1));
 return [roll(0,first,bonus),roll(1,groups[1],0)].flatMap(id=>id===undefined?[]:[table.recipe(id)]);
}
const pickupLaunchSpeed=(height:number,gravity:number)=>f(Math.sqrt(f(f(height*2)*gravity)));
const planarDistance=(x:number,y:number)=>f(Math.sqrt(f(f(x*x)+f(y*y))));
type PickupPoint=readonly [number,number,number];
type PickupFlight={verticalSpeed?:number;spread:number;heading?:number}|{destination:PickupPoint;spread:number;collision:NativeMapCollision;visibility:number};
function distanceSquared(a:NativePoolActor,b:NativePoolActor,vertical:boolean){
 const p=a.model!.position,q=b.model!.position,x=f(p[0]-q[0]),y=f(p[1]-q[1]),z=vertical?f(p[2]-q[2]):0;
 return f(f(f(x*x)+f(y*y))+f(z*z));
}

type PickupBindings={
 difficulty:()=>number;
 playerForm:()=>number;
 roll:(low:number,high:number)=>number;
 ownsAmmo:(slot:number)=>boolean;
 showPrompt:()=>void;
 grant:(kind:number,amount:number)=>number;
 acquireSkill?:(id:number)=>void;
 showReward:(kind:number,amount:number)=>void;
 rejection:{active:()=>boolean;show:(kind:number)=>void;clear:()=>void};
 play:(cue:number)=>void;
 playPositioned:(cue:number,position:PickupPoint)=>void;
 collectFlag:(flag:number)=>void;
};

/** POST_TBX actors live in BA520's pool. The selection and commit leases are
 * the borrowed +256 and 317DB8 references from 05CE90/05DCD0. */
export class NativeWorldPickups<T>{
 private candidate?:Lease;
 private collected?:Lease;
 private rejected?:Lease;
 private healthAura?:{player:NativePoolActor;generation:number;emitter:NativeEmitterHandle};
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
   if(!model||!(actor.flags&0x100)||actor.flags8&0x101)
    throw Error('Native 045420 special pickup initialization unavailable');
   model.dword(248,model.u32(248)|3);
   this.placement.place(actor,row.position,row.data[2628]&1?0:2);
   this.placement.heading(actor,f(f(row.rotationDegrees*f(6.2831855))/360));
   actor.word(64,item.id);
   if(flag){actor.dword(60,flag);actor.flags8|=0x1000;}
   if(actor.physics)this.detachBody(actor,actor.physics);
   const skillEffect=nativePickupSkillEffect(item);
   if(skillEffect!==null){
    const emitter=this.effects.start(this.effect(skillEffect),[...model.position]);
    actor.disposePlacement=emitter?()=>emitter.stop():null;
    actor.stageFlags|=2;
   }else{
    if(this.motion.findClip(model,1))requestNativeActorMotion(actor,1);
    cleanupMarker=this.createMarker(lease);
   }
   actor.update=()=>this.offer(lease);
   return {actor,discard};
  }catch(error){discard();throw error;}
 }

 /** 038DC0 / 045610 enter the body-driven branch of 044D40 at phase 1. */
 drop(item:NativeItemRecipe,source:NativePoolActor,count:number,random:NativeRandom){
  if(!source.model||!source.physics)throw Error('Native 038DC0 drop source unavailable');
  const [x,y,z]=source.model.position;
  return this.launch(item,[x,y,f(z+f(.1))],{verticalSpeed:pickupLaunchSpeed(1.5,source.physics.gravity),spread:count>1?f(.4):0},random);
 }
 /** 044630 uses the box body's position and its model heading with 045610. */
 dropFromGacha(item:NativeItemRecipe,source:NativePoolActor,random:NativeRandom){
  if(!source.model||!source.physics)throw Error('Native 044630 gacha drop source unavailable');
  return this.launch(item,[...source.physics.position],{spread:.5,heading:source.model.heading},random);
 }

 /** B06B2 uses the selected PLIST origin and destination through 0454D0. */
 throwFromPoint(item:NativeItemRecipe,point:NativeEventPoint,random:NativeRandom,collision:NativeMapCollision,visibility:number){
  if(![...point.origin,...point.destination,point.spread,visibility].every(Number.isFinite))throw Error('Native 0454D0 invalid pickup path');
  return this.launch(item,point.origin,{destination:point.destination,spread:point.spread,collision,visibility},random);
 }

 private launch(item:NativeItemRecipe,origin:PickupPoint,flight:PickupFlight,random:NativeRandom){
  if(item.modelId<=0)return null;
  const actor=this.pool.allocate(item.modelId);
  if(!actor)return null;
  const lease={actor,generation:actor.allocationGeneration,item},model=actor.model!,body=actor.physics!;
  try{
   if(!model.channels[0])throw Error('Native 0454D0 pickup motion channel unavailable');
   const scripted='destination' in flight,[x,y,z]=scripted?flight.destination:origin;
   actor.word(64,item.id);
   this.placement.place(actor,origin,!scripted&&flight.heading!==undefined?0:1);
   body.flags|=scripted?0x8000:0x8010;
   body.ignoreMask|=0x01000000;
   const radius=random.float(0,flight.spread),angle=f(f(random.inclusive(-180,180)*f(2*Math.PI))/360);
   const destination:PickupPoint=[f(x+f(f(Math.cos(angle))*radius)),f(y+f(f(Math.sin(angle))*radius)),z];
   model.heading=(scripted?undefined:flight.heading)??nativeBearing([...body.position],[...destination]);
   requestNativeActorMotion(actor,scripted?1:0);
   let phase=scripted?0:1,scaleTicks=0,speed=0,reboundHeight=0,bounces=0,remaining=0;
   let elapsed=0,curveSpeed=0,curveHalfGravity=0,curveCenter=0,curveHeight=0;
   const floorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
   const move=(clock:NativeWorldClock)=>{
    const distance=f(clock.normalizedDelta*speed);
    body.pendingMovement[0]=f(body.pendingMovement[0]+f(f(Math.cos(model.heading))*distance));
    body.pendingMovement[1]=f(body.pendingMovement[1]+f(f(Math.sin(model.heading))*distance));
   };
   const grow=()=>{
    model.float(120,1-scaleTicks/32);model.scaleZ=1-scaleTicks/32;
    if(scaleTicks>0)scaleTicks--;
   };
   const rebound=()=>{
    phase=6;reboundHeight=f(random.inclusive(500,1000)/1000);bounces=random.inclusive(2,3);
    body.verticalVelocity=pickupLaunchSpeed(reboundHeight,body.gravity);
   };
   actor.update=(_,clock)=>{
    if(phase===0){
     phase=2;
     for(let axis=0;axis<3;axis++)body.position[axis]=origin[axis];
     body.groundHeight=origin[2];body.flags|=0x11;
    }else if(phase===1){phase=3;model.float(120,.5);model.scaleZ=.5;scaleTicks=16;}
    else if(phase===2&&scripted){
     phase=4;body.flags&=~1;
     if(flight.visibility<0)model.flags|=2;
     curveSpeed=f(f(random.inclusive(100,120)/1000)*.03125);
     const gravity=f(f(random.inclusive(15,25)/100000)*.03125);
     const duration=f(planarDistance(f(destination[0]-origin[0]),f(destination[1]-origin[1]))/curveSpeed);
     curveHalfGravity=f(gravity*.5);
     curveCenter=f(f(f(origin[2]-destination[2])-f(f(curveHalfGravity*duration)*duration))/f(duration*gravity));
     curveHeight=f(-origin[2]-f(f(curveHalfGravity*curveCenter)*curveCenter));
     if(!Number.isFinite(curveHeight))throw Error('Native 103FF0 degenerate PLIST trajectory');
    }
    else if(phase===3){
     if(scripted)throw Error('Native 045610 ballistic phase on a scripted pickup');
     phase=5;body.verticalVelocity=flight.verticalSpeed??pickupLaunchSpeed(1.5,body.gravity);
     speed=f(f(random.inclusive(50,100)/1000)*flight.spread);
    }else if(phase===4&&scripted){
     const distance=f(f(elapsed)*curveSpeed),t=f(f(elapsed)+curveCenter);
     body.position[0]=f(origin[0]+f(f(Math.cos(model.heading))*distance));
     body.position[1]=f(origin[1]+f(f(Math.sin(model.heading))*distance));
     body.position[2]=-f(f(f(t*t)*curveHalfGravity)+curveHeight);
     const floor=flight.collision.sampleFloor(...body.position,0,false,floorSample).height;
     body.groundHeight=floor<flight.collision.noFloor?floor:body.position[2];
     if(floor<flight.collision.noFloor&&body.position[2]<=destination[2]&&
      planarDistance(f(destination[0]-body.position[0]),f(destination[1]-body.position[1]))<1){
      body.position[2]=floor;speed=f(random.inclusive(50,100)/1000);rebound();
     }
     elapsed+=clock.integerDelta;
    }else if(phase===5){
     if(body.contactFlags&1)rebound();
     move(clock);grow();this.offer(lease);
    }else if(phase===6){
     if(!(body.contactFlags&1))move(clock);
     else{
      reboundHeight=f(reboundHeight*f(.35));
      if(--bounces>0)body.verticalVelocity=pickupLaunchSpeed(reboundHeight,body.gravity);
      if(bounces<=0||body.verticalVelocity<f(.001)){
       phase=7;remaining=random.inclusive(48000,57600);
       model.flags&=~2;body.flags&=~0x10;
       this.detachBody(actor,body);this.createMarker(lease);
      }
     }
     grow();this.offer(lease);
    }else if(remaining>0){remaining-=clock.integerDelta;this.offer(lease);}
    else{
     requestNativeActorMotion(actor,3);
     actor.update=()=>{
      if(model.channels[0]!.flags&1)this.pool.lifecycle.release(actor);
      else this.offer(lease);
     };
    }
    const channel=model.channels[0]!;
    if(channel.clip===0&&channel.flags&1)requestNativeActorMotion(actor,1);
   };
   return actor;
  }catch(error){this.pool.lifecycle.release(actor);throw error;}
 }

 private detachBody(actor:NativePoolActor,body:NativeActorBody){
  this.pool.releaseBody(body);body.actor=null;actor.physics=null;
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
  let kind=item.kind;
  if(kind===15){
   // 05E11F acknowledges the file box without scheduling 058100 collection.
   this.candidate=undefined;
   this.bindings.play(NATIVE_PICKUP_FILE_BOX_CUE);
   return;
  }
  const difficulty=this.bindings.difficulty();
  let amount=item.amounts[difficulty];
  if(kind===19){
   if(amount===undefined||!this.bindings.acquireSkill)throw Error('Native 05DCD0 skill reward owner unavailable');
   this.bindings.acquireSkill(amount);
   this.collected=candidate;
   this.candidate=undefined;
   actor.stageFlags|=0x10;
   return;
  }
  if(amount===undefined||kind!==11&&!nativePickupSupported(kind))throw Error(`Native 05DCD0 pickup type ${kind} unavailable`);
  // 05DCD0 assigns the collected actor and plays 894 without a stock or HUD award.
  if(kind===11)kind=0;
  if(kind>=12&&kind<=14)[kind,amount]=this.resolveRandomAmmo(actor,item,difficulty);
  if(kind>=16&&!amount){
   if(!item.medalRange)throw Error('Native 044B60 medal range unavailable');
   amount=this.bindings.roll(...item.medalRange);
  }
  this.candidate=undefined;
  const applied=kind?this.bindings.grant(kind,amount):0;
  if(kind&&!applied){
   this.bindings.rejection.show(kind);
   this.rejected=candidate;
   this.bindings.play(0);
   return;
  }
  this.collected=candidate;
  actor.stageFlags|=0x10;
  if(kind)this.bindings.showReward(kind,applied);
  this.bindings.play(kind===0?894:kind===1?20:kind===2?24:kind>=16?21:19);
  if(kind===1){
   const position=this.recoveryPosition(player);
   if(position){
    const emitter=this.effects.start(this.effect(60),position);
    this.healthAura=emitter&&{player,generation:player.allocationGeneration,emitter};
    this.bindings.playPositioned(807,position);
   }
  }
 }

 /** 05DCD0/058100 select 7EBC08 for forms 1–3 and 7EBC10 otherwise. */
 private recoveryPosition(player:NativePoolActor):[number,number,number]|undefined{
  const primary=((this.bindings.playerForm()-1)&0xffff)<=2;
  const source=primary?player:this.pool.lifecycle.players.chasers[0];
  if(!source?.model||!this.pool.lifecycle.owns(source))return;
  const [x,y,z]=source.model.position;
  return [x,y,z];
 }

 /** 0449C0 filters owned slots, then performs the original 500 swaps.
  * 05DCD0 keeps the choice in actor work +88/+92 across a failed grant. */
 private resolveRandomAmmo(actor:NativePoolActor,item:NativeItemRecipe,difficulty:number):[number,number]{
  const work=actor.workView,previous=work.getInt32(88,true);
  if(previous)return [previous,work.getInt32(92,true)];
  const amounts=item.randomAmmo?.[difficulty];
  if(!amounts)return [0,0];
  const candidates=randomAmmoSlots.flatMap((slot,col)=>amounts[col]&&this.bindings.ownsAmmo(slot)?[col]:[]);
  if(!candidates.length)return [0,0];
  for(let i=0;i<500;i++){
   const a=this.bindings.roll(0,candidates.length-1),b=this.bindings.roll(0,candidates.length-1);
   [candidates[a],candidates[b]]=[candidates[b],candidates[a]];
  }
  const column=candidates[0],kind=ammoKindBySlot[randomAmmoSlots[column]],amount=amounts[column];
  work.setInt32(88,kind,true);work.setInt32(92,amount,true);
  return [kind,amount];
 }

 /** 086100 → 058100 → 044B90. Save the flag and start the exit clip once. */
 finish(){
  const player=this.pool.lifecycle.players.player,aura=this.healthAura;
  if(aura){
   if(player!==aura.player||aura.player.allocationGeneration!==aura.generation||!aura.emitter.alive())this.healthAura=undefined;
   else{
    const position=this.recoveryPosition(aura.player);
    if(position)aura.emitter.move(position);
   }
  }
  const collected=this.collected;
  this.collected=undefined;
  if(!this.live(collected))return;
  const actor=collected.actor,flag=actor.u32(60);
  if(flag)this.bindings.collectFlag(flag);
  actor.stageFlags&=~0x10;
  if(collected.item.kind===19){this.pool.lifecycle.release(actor);return;}
  actor.flags8|=0x1000;
  requestNativeActorMotion(actor,2);
  actor.update=()=>{if((actor.model?.channels[0]?.flags??0)&1)this.pool.lifecycle.release(actor);};
 }
}
