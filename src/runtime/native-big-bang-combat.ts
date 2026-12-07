import {NativePoolActor,type NativeActorModel,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import {requestNativePlayerMotion} from './native-player-motion-request.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeRadialSurface} from './renderer3d.ts';

export type NativeBigBangTuning={
 readonly reactionThresholds:readonly number[];
 readonly smokeThresholds:readonly number[];
 readonly scriptedDamageScale:number;
};

/** 01E2C0 reads both ordered damage thresholds from PARAMS64. */
export function nativeBigBangTuning(parameters:DataView,base:number):NativeBigBangTuning{
 const four=(offset:number)=>Array.from({length:4},(_,i)=>parameters.getInt32(base+offset+4*i,true));
 return {reactionThresholds:four(5432),smokeThresholds:four(5452),scriptedDamageScale:parameters.getInt32(base+5552,true)};
}

/** Big Bang's actor work owns the active weak point, separate HP and both
 * damage milestones. A matching round reaches 01E2C0 via 017C10. */
export function applyNativeBigBangWeakPoint(boss:NativePoolActor,selection:number,damage:number,tuning:NativeBigBangTuning,
 setFlag:((flag:number)=>void)|undefined){
 const work=boss.workView,max=work.getInt16(98,true);
 if(boss.id!==118||max<=0)throw Error('Native 017C10 Big Bang work unavailable');
 const weakPoint=work.getUint8(118);
 if(!work.getUint8(120)||selection<0||selection>3||weakPoint!==(selection===0?4:selection))return false;
 const body=boss.model,head=boss.attachments[0]?.model;
 if(!body||!head||head.parent!==body)throw Error('Native 018060 Big Bang head model unavailable');
 const action=work.getUint16(144,true),before=work.getInt16(96,true);
 const amount=action===13||action===14?Math.trunc(Math.imul(damage,tuning.scriptedDamageScale)/1000):damage;
 const hp=Math.max(0,((before-amount)<<16)>>16);
 const flags=work.getUint8(176),firstHalf=hp<Math.trunc(max/2)&&!(flags&8);
 if(firstHalf&&!setFlag)throw Error('Native 01E351 Big Bang script flag owner unavailable');
 work.setInt16(96,hp,true);
 if(firstHalf){work.setUint8(176,flags|8);setFlag!(1484);}
 const oldDamage=max-before,totalDamage=max-hp;
 work.setUint8(112,Math.min(127,work.getUint8(112)+1));
 for(const [i,threshold] of tuning.reactionThresholds.entries())if(oldDamage<threshold&&threshold<=totalDamage)work.setUint8(113,i+1);
 for(const [i,threshold] of tuning.smokeThresholds.entries()){
  if(threshold<=0||threshold>totalDamage)break;
  work.setUint8(114,i+1);
 }
 body.dword(248,body.u32(248)|0x40000);
 head.dword(248,head.u32(248)|0x40000);
 return true;
}

// 2DE7B0, the authored RGB table passed to 11BE60.
const impactColors=[[0,0,0],[1,0,21/255],[1,1,2/255],[2/255,254/255,1],[1/255,128/255,254/255]] as const;
type Lease={actor:NativePoolActor;generation:number;model:NativeActorModel;modelGeneration:number};
const borrow=(actor:NativePoolActor,model:NativeActorModel):Lease=>
 ({actor,generation:actor.allocationGeneration,model,modelGeneration:model.allocationGeneration});

/** 018060 -> 12A990. One render slot is shared by the head and body, with
 * its centre sampled once from the head's canonical bone 8 after phase 4. */
export class NativeBigBangImpact {
 private head?:Lease;
 private body?:Lease;
 private rgb:readonly [number,number,number]=impactColors[0];
 private alpha=0;
 private offset=0;
 private elapsed=0;
 private phase:0|1|2|3=0;
 private surface?:NativeRadialSurface;
 private live(lease:Lease){
  const {actor,model}=lease;
  return actor.serial&&lease.generation===actor.allocationGeneration&&actor.model===model&&lease.modelGeneration===model.allocationGeneration?model:null;
 }
 start(body:NativePoolActor){
  const head=body.attachments[0];
  const color=impactColors[body.workView.getUint8(118)];
  if(!head?.model||!body.model||!color)throw Error('Native 018060 Big Bang radial surface unavailable');
  this.head=borrow(head,head.model);this.body=borrow(body,body.model);
  this.rgb=color;this.offset=0;this.elapsed=0;this.phase=1;
 }
 advance(amount:number,pose:NativeModelPose,clock:NativeWorldClock){
  if(!this.head||!this.body)return;
  const head=this.live(this.head);
  if(!head||!this.live(this.body)){this.clear();return;}
  if(this.phase===1){this.alpha=1;this.phase=2;}
  else if(this.phase===2){this.elapsed+=amount;if(this.elapsed>=4)this.phase=3;}
  else this.alpha=Math.max(0,this.alpha-.5);
  if(!this.alpha){this.clear();return;}
  pose.evaluate(head,clock);
  const center=pose.bonePoint(head,8,[0,0,0]);
  // 12AB85 wraps only when the next shift strictly exceeds the period.
  this.offset+=20;if(this.offset>700)this.offset-=700;
  this.surface={center,offset:this.offset,color:[...this.rgb,this.alpha]};
 }
 forModel(model:NativeActorModel){
  if((this.head&&this.live(this.head)===model)||(this.body&&this.live(this.body)===model))return this.surface;
 }
 clear(){this.head=undefined;this.body=undefined;this.surface=undefined;this.alpha=0;this.phase=0;}
}

export const NATIVE_BIG_BANG_MODELS=[309,320,322] as const;
export const NATIVE_BIG_BANG_EFFECTS=[153,155,157,160,177] as const;
export const NATIVE_BIG_BANG_CUES=[565,575,576,1174,1175] as const;

export type NativeBigBangBindings={
 globals:NativePlayerStartupGlobals; motion:NativeModelMotion; pose:()=>NativeModelPose|undefined;
 params:DataView; paramBase:number; random:NativeRandom;
 enableRanges:()=>void; flag:(id:number)=>void; cue:(id:number,volume?:number)=>void;
 effect:(id:number,position:WorldPoint,size:number)=>NativeEmitterHandle|undefined;
};

// 2DE7F0 / 2DE840. The two columns select the damage phase.
const earlyActions=[[3,3],[4,4],[10,10],[5,7],[4,4],[10,10],[3,3],[5,7]];
const laterActions=[[4,4],[3,3],[10,10],[11,11],[5,7],[4,4],[11,11],[10,10],[5,7],[3,3]];
const laserClips=[[109,110,111],[140,141,142],[144,145,146]] as const;
const sweepClips=[[101,103],[102,104]] as const; // 0189B0 initial and projected phases
const smokeIntervals=[[30,90],[15,90],[5,30],[0,30]] as const; // 2DE760, both endpoints halved
const weakPointTextureOffsets=[160,0,64,128,192] as const; // 01DD70, units of 64 / 16384
// 2DE8B0. Headings and positions are authored absolute world coordinates.
const laserBeams=[
 [[5.183628082275391,-5.4,-14.3,61],[-1.5184365510940552,9,-11.8,200]],
 [[-1.5184365510940552,12.1,-10,61],[-1.378810167312622,2,-13.2,200],[-1.0646508932113647,-7.5,-14.7,260]],
 [[-1.2740904092788696,-.2,-14.3,61],[-1.4486232995986938,11,-9.1,200],[-1.1519173383712769,-7.6,-13.4,260]],
] as const;
const f=Math.fround;

/** Class 13 installs an actor callback; its phase-4 virtuals are empty in 2105C8. */
export class NativeBigBangController<T=unknown>{
 readonly cameraEnabled=true;
 private readonly model:NativeActorModel;
 private readonly head:NativeActorModel;
 private readonly glasses:NativeActorModel;
 private readonly marker:NativePoolActor;
 private readonly originalRadius:number;
 private readonly beams:NativePoolActor[]=[];
 private windup?:NativeEmitterHandle;
 private sweep?:{actor:NativePoolActor;emitter?:NativeEmitterHandle};
 readonly actor:NativePoolActor;
 private readonly pool:NativeActorPool<T>;
 private readonly placement:NativeActorPlacement;
 private readonly bindings:NativeBigBangBindings;
 private readonly releaseBody:()=>void;
 constructor(actor:NativePoolActor,pool:NativeActorPool<T>,placement:NativeActorPlacement,
  bindings:NativeBigBangBindings,maxHp:number,releaseBody:()=>void){
  this.actor=actor;this.pool=pool;this.placement=placement;this.bindings=bindings;this.releaseBody=releaseBody;
  const {model,physics}=actor,head=actor.attachments[0],glasses=actor.attachments[1];
  if(!model?.channels[0]||!physics||!head?.model?.channels[0]||!head.physics||!glasses?.model?.channels[0]||maxHp<=0)
   throw Error('Native 01BFB0 Big Bang body, parts or health unavailable');
  this.model=model;this.head=head.model;this.glasses=glasses.model;
  model.channels[1]=pool.allocateChannel();
  if(!model.channels[1])throw Error('Native 039A90 Big Bang secondary channel unavailable');
  const marker=pool.allocate(320,1);
  if(!marker?.model)throw Error('Native 01BFB0 Big Bang weak-point marker allocation failed');
  this.marker=marker;
  marker.model.parent=this.head;marker.model.word(224,5);marker.model.flags|=1;
  this.glasses.parent=this.head;this.glasses.word(224,1);
  for(const part of [actor,...actor.attachments]){
   if(part?.physics)part.physics.flags|=0x8000;
   if(part?.model)part.model.dword(248,part.model.u32(248)|0x100000);
  }
  physics.ignoreMask|=0x0b000000;
  physics.flags&=0xeffb;
  physics.gravity=.00225;
  for(const body of [physics,head.physics]){
   for(let i=0;i<body.view.getInt32(1584,true);i++){
    const at=1400+4*i;
    body.float(at,f(body.f32(at)*model.f32(120)));
   }
  }
  this.originalRadius=physics.f32(1404);
  const work=actor.workView;
  work.setInt16(96,maxHp,true);work.setInt16(98,maxHp,true);
  work.setInt32(180,115200,true);work.setInt32(188,-1,true);work.setInt32(216,-1,true);
  head.work.fill(0);
  head.update=(_actor,clock)=>{
   if(head.work[0])return;
   this.head.flags|=0x10;
   this.bone(this.head,5,[0,0,0],clock);
  };
  actor.update=(_actor,clock)=>this.advance(clock);
 }
 cameraActor=()=>this.actor;
 scriptDefeated=()=>false; // 041D00
 publishFight(){
  const {globals,enableRanges}=this.bindings;
  globals.dword(0x7ebbc4,globals.readDword(0x7ebbc4)|4);
  enableRanges();
  globals.dword(0x7ebbc4,globals.readDword(0x7ebbc4)|1);
 }
 private parameter(offset:number){return this.bindings.params.getInt32(this.bindings.paramBase+offset,true);}
 private bone(model:NativeActorModel,index:number,local:WorldPoint,clock:NativeWorldClock){
  const pose=this.bindings.pose();
  if(!pose)throw Error('Native 108180 Big Bang pose owner unavailable');
  pose.evaluate(model,clock);
  return pose.bonePoint(model,index,local);
 }
 private request(clip:number,stopAfterCycle=false){
  requestNativePlayerMotion(this.actor,clip,0,stopAfterCycle,false,this.bindings.motion);
  for(const m of [this.model,this.head,this.glasses]){
   const channel=m.channels[0]!;
   channel.mergeThreshold=channel.mergeLimit=12;
  }
  this.model.channels[0]!.flags&=~0x10;
  this.head.channels[0]!.flags&=~0x10;
 }
 private setWeakPoint(point:number){
  const work=this.actor.workView;
  if(work.getUint8(118)===point)return;
  work.setUint16(118,0x100|point,true);
  if(!work.getUint16(116,true))work.setUint16(116,256,true);
 }
 private advanceWeakPointDisplay(clock:NativeWorldClock){
  const work=this.actor.workView,model=this.glasses;
  model.dword(248,model.u32(248)|0x200000);
  const timer=work.getInt16(116,true),phase=work.getUint8(119);
  if(!timer||!phase)return;
  const remaining=Math.max(0,timer-clock.integerDelta),fraction=f(remaining/256);
  work.setInt16(116,remaining,true);
  if(phase===1){
   if(!remaining){
    const point=work.getUint8(118),u=weakPointTextureOffsets[point];
    const resource=model.resource?.model;
    if(u===undefined||!resource||!('uvAnimation' in resource)||!resource.uvAnimation?.setTrackOffset(1,u*64,0))
     throw Error('Native 01DD70 Big Bang weak-point material track unavailable');
    work.setUint8(119,point?2:0);
    work.setInt16(116,point?256:0,true);
   }
   model.bytes[217]=Math.trunc(f(f(fraction*100)+10));
  }else if(phase===2){
   if(!remaining){work.setUint8(119,0);model.bytes[217]=110;}
   else model.bytes[217]=Math.trunc(f(f(f(1-fraction)*100)+10));
  }
 }
 private idle(){
  const {workView:work,physics}=this.actor;
  this.releaseBeams();
  this.releaseSweep();
  const previous=work.getUint16(144,true);
  if(previous===13||previous===14){
   this.actor.stageFlags&=~1;
   this.marker.model!.flags|=1;
  }
  work.setUint16(144,1,true);
  physics!.position.forEach((n,i)=>work.setFloat32(48+4*i,n,true));
  work.setInt16(148,0,true);
  this.setWeakPoint(0);
  if(this.model.channels[0]!.clip!==100)this.request(100);
 }
 private selectAttack(clock:NativeWorldClock){
  const work=this.actor.workView;
  const hp=work.getInt16(96,true),hits=Math.min(work.getUint8(125),100);
  const plan=hits?laterActions:earlyActions;
  const slot=work.getUint16(122,true)%plan.length;
  const reacted=work.getInt8(113)<0;
  const damaged=work.getInt16(98,true)-hp>this.parameter(5484);
  const action=hp<=0?15:reacted&&hits===1?11:plan[slot][Number(damaged)];
  if(action!==3&&action!==4)throw Error('Native 01DE10 Big Bang action '+action+' unavailable');
  work.setUint8(125,hits);
  if(reacted)work.setUint8(113,0);
  work.setUint16(122,slot+1,true);
  work.setUint16(144,action,true);work.setInt16(148,1920,true);work.setUint16(152,1,true);
  if(this.model.channels[0]!.clip!==100)this.request(100);
  const position=this.bone(this.model,8,[0,-.25,0],clock);
  this.bindings.cue(565);
  this.windup=this.bindings.effect(action===3?153:155,position,1);
  if(action===3){
   const previous=work.getUint8(154);
   work.setUint8(154,previous===255?0:this.bindings.random.inclusive(0,2));
  }else{
   work.setUint8(146,0);
   work.setInt16(150,0,true);
  }
 }
 private makeBeams(pattern:number){
  for(const [heading,x,y,delay] of laserBeams[pattern]){
   const actor=this.pool.allocate(322);
   if(!actor)continue;
   this.beams.push(actor);
   this.placement.place(actor,[f(x),f(y),f(-7.4)],0);
   const model=actor.model!;
   model.heading=heading;model.flags|=1;model.bytes[217]=1;
   for(const offset of [120,124])model.float(offset,f(model.f32(offset)*1.5));
   model.dword(248,model.u32(248)|0x200000);
   let start:number=delay,duration=60;
   actor.update=(_actor,clock)=>{
    if(start>0){
     start=Math.max(0,f(start-clock.normalizedDelta));
     if(!start)model.flags&=~1;
     return;
    }
    if(model.flags&1)return;
    duration=f(duration-clock.normalizedDelta);
    const fraction=f(duration/60),t=f(f(f(1-fraction)*fraction)*4);
    model.bytes[217]=1-Math.trunc(f(f(f(3-f(t*2))*f(t*t))*-125));
    if(duration<=0)model.flags|=1;
   };
  }
 }
 private strike(pattern:number,clock:NativeWorldClock){
  const arm=this.actor.attachments[2]?.model;
  if(!arm)throw Error('Native 01A863 Big Bang attack bone owner unavailable');
  const actor=this.actor,from=this.bone(this.model,0,[0,f(3.6),0],clock),to=this.bone(arm,0,[0,-1.75,0],clock);
  const hit=new Set<NativePoolActor>();
  for(const {actor:target,impact} of nativeCapsuleContacts(this.pool.actors,actor,to,from,5,1,0,0)){
   if(target.stageFlags&1||!(target.flags&1)||hit.has(target))continue;
   hit.add(target);
   target.word(1368,1);target.word(1370,8);target.bytes[1372]=1;
   target.hitSource={actor,generation:actor.allocationGeneration};
   target.stageFlags|=8;
   impact.forEach((n,i)=>target.float(40+4*i,n));
   target.word(38,target.u16(36));target.word(36,1);
  }
  this.bindings.cue(576,100+pattern);
  const {globals}=this.bindings,amplitude=f(.05);
  if(globals.readDword(0x802d24,true)<=128||globals.readFloat(0x802d1c)<=amplitude){
   globals.float(0x802d1c,amplitude);globals.float(0x802d20,.7);
   globals.dword(0x802d24,32*(45+pattern));globals.dword(0x802d28,32*(45+pattern));
  }
  const position:WorldPoint=[f(from[0]+f(f(to[0]-from[0])*f(.8))),f(from[1]+f(f(to[1]-from[1])*f(.8))),-5.5];
  this.bindings.effect(160,position,3);
 }
 private advanceLaser(clock:NativeWorldClock){
  const work=this.actor.workView,pattern=work.getUint8(154),channel=this.model.channels[0]!;
  const [start,loop,end]=laserClips[pattern];
  if(work.getUint16(152,true)===1){
   const timer=Math.max(0,work.getInt16(148,true)-clock.integerDelta);
   work.setInt16(148,timer,true);
   if(timer)return;
   work.setUint16(152,0,true);this.setWeakPoint(4);
   this.windup?.stop();this.windup=undefined;
   this.request(108,true);
   this.makeBeams(pattern);
   this.bindings.cue(575);
   return;
  }
  if((channel.flags&4)&&(channel.commands&0x200000))this.strike(pattern,clock);
  if(channel.clip===108&&(channel.flags&1))this.request(start,true);
  const reaction=work.getInt8(113);
  if(reaction>0){this.enterStagger(14,reaction);return;}
  if(channel.clip===start&&(channel.flags&1)){
   this.request(loop);
   work.setInt16(148,0,true);
  }else if(channel.clip===loop){
   work.setUint8(120,4);
   const elapsed=work.getInt16(148,true)+clock.integerDelta;
   work.setInt16(148,elapsed,true);
   if(elapsed>=32*this.parameter(5472)){this.request(end,true);work.setInt16(148,3840,true);}
  }else if(channel.clip===end){
   work.setUint8(120,4);
   work.setInt16(148,Math.max(0,work.getInt16(148,true)-clock.integerDelta),true);
   if(channel.flags&1)this.idle();
  }
 }
 /** 01B870 posts the first stagger flag and retains the weak-point marker
  * until the common 01E7A0 exit. The variant comes from channel history. */
 private enterStagger(action:13|14,reaction:number){
  const {actor}=this,work=actor.workView;
  this.releaseBeams();
  this.releaseSweep();
  work.setInt8(113,-reaction);
  work.setUint16(144,action,true);work.setUint8(125,work.getUint8(125)+1);
  const flags=work.getUint8(176);
  if(!(flags&2)){work.setUint8(176,flags|2);this.bindings.flag(1482);}
  actor.stageFlags|=1;
  const previous=this.model.channels[0]!.previousClip;
  this.request(action===13?126:previous===110?135:previous===141?143:previous===145?147:126);
  this.marker.model!.flags&=~1;
  work.setUint16(152,100,true);work.setInt16(148,0,true);
 }
 /** 01D490 creates the marker only after the authored 60-tick warning.
  * Its own 01CE50 callback moves PTCL157 and never advances the boss clip. */
 private makeSweep(player:NativePoolActor){
  const playerModel=player.model,actors=this.pool.lifecycle;
  if(!playerModel)throw Error('Native 01D490 Big Bang player model unavailable');
  const actor=this.pool.allocate(309,1);
  if(!actor?.model)throw Error('Native 01D490 Big Bang sweep model unavailable');
  const model=actor.model,resource=model.resource?.model;
  if(!resource||!('uvAnimation' in resource)||!resource.uvAnimation?.setTrackOffset(1,4096,0)){
   actors.release(actor);
   throw Error('Native 01D490 Big Bang sweep UV track unavailable');
  }
  const [x,y,z]=playerModel.position;
  this.placement.place(actor,[x,y,f(z+1)],0);
  model.scaleZ=100;model.flags|=0x41;
  const sweep:{actor:NativePoolActor;emitter?:NativeEmitterHandle}={actor};
  this.sweep=sweep;
  actor.workView.setInt16(28,1440,true);
  actor.update=(_actor,clock)=>{
   const work=actor.workView,timer=work.getInt16(28,true);
   if(timer){
    const remaining=Math.max(0,timer-clock.integerDelta);
    work.setInt16(28,remaining,true);
    if(!remaining)sweep.emitter=this.bindings.effect(157,this.bone(this.model,8,[0,-.0625,0],clock),1);
   }
   if(sweep.emitter?.alive())sweep.emitter.move(this.bone(this.model,8,[0,-.0625,0],clock));
  };
 }
 private advanceSweep(clock:NativeWorldClock,player:NativePoolActor){
  const work=this.actor.workView,channel=this.model.channels[0]!;
  if(work.getUint16(152,true)===1){
   const timer=Math.max(0,work.getInt16(148,true)-clock.integerDelta);
   work.setInt16(148,timer,true);
   if(timer)return;
   work.setUint16(152,2,true);
   const direction=this.bindings.random.inclusive(0,1);
   work.setUint8(146,direction);
   this.windup?.stop();this.windup=undefined;
   this.setWeakPoint(2);
   this.request(sweepClips[direction][0],true);
   this.makeSweep(player);
   return;
  }
  const reaction=work.getInt8(113);
  if(reaction>0){this.enterStagger(13,reaction);return;}
  const [start,project]=sweepClips[work.getUint8(146)];
  if(channel.clip===start){
   work.setUint8(120,4);
   if(channel.flags&1){
    this.request(project,true);
    work.setInt16(148,1920,true);work.setInt16(150,7680,true);
   }
  }else if(channel.clip===project){
   work.setUint8(120,4);
   const remaining=work.getInt16(148,true)-clock.integerDelta;
   if(remaining<=0)throw Error('Native 01E5A0 Big Bang sweep projection owner unavailable');
   work.setInt16(148,remaining,true);
  }
 }
 private advanceStagger(clock:NativeWorldClock,player:NativePoolActor){
  const work=this.actor.workView,channel=this.model.channels[0]!,stage=work.getUint16(152,true);
  if(stage===100){
   if(channel.flags&1){this.bindings.cue(1175);this.request(127,true);work.setUint16(152,0,true);}
   return;
  }
  if(channel.clip===127&&(channel.flags&1)){
   this.request(128,true);
   work.setUint16(152,1,true);
   return;
  }
  if(stage===1){
   const position=player.physics?.position;
   if(!position)throw Error('Native 019751 Big Bang player body unavailable');
   const [x,y]=this.bone(this.model,10,[0,0,0],clock);
   const dx=f(position[0]-x),dy=f(position[1]-y);
   const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   // 058900 rejects Komaru (PCHR 1–3) and these busy player actions.
   if(distance<14&&(player.id<1||player.id>3)&&[0,2,15,18].includes(player.u16(36)))
    throw Error('Native 01979A Big Bang close-range finisher target unavailable');
   work.setUint8(120,4);
   const elapsed=work.getInt16(148,true)+clock.integerDelta;
   work.setInt16(148,elapsed,true);
   if(elapsed>=9600){work.setUint16(152,2,true);this.request(129);}
  }else if(stage===2){
   work.setUint8(120,4);
   if(channel.flags&1)this.idle();
  }
 }
 /** 01D890 calls 01D6E0 on the emission timer. Its separate sound timer
  * ages on every tick, and distance attenuation uses only the two floor axes. */
 private advanceSmoke(level:number,clock:NativeWorldClock,player:NativePoolActor){
  const {workView:work,physics}=this.actor;
  const {cue,effect,random}=this.bindings;
  const range=smokeIntervals[level-1];
  if(!range||!player.physics)throw Error('Native 01D890 Big Bang smoke state unavailable');
  const sound=Math.max(0,work.getInt16(184,true)-clock.integerDelta);
  const emission=work.getInt16(186,true)-clock.integerDelta;
  work.setInt16(184,sound,true);work.setInt16(186,emission,true);
  if(emission>0)return;
  if(!sound){
   const p=player.physics.position,b=physics!.position,dx=f(b[0]-p[0]),dy=f(b[1]-p[1]);
   const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   const t=distance<10?0:f(Math.max(.05,Math.min(.95,f(f(distance-10)/200))));
   const a=f(1-t),attenuation=f(f(a*a)*.5);
   cue(1174,Math.trunc(f(f(random.float(.1,.5)*attenuation)*100)));
   work.setInt16(184,32*(60+random.inclusive(1,60)),true);
  }
  const angle=f(f(f(random.inclusive(-60,60)*f(2*Math.PI))/360)+f(Math.PI/2));
  const local:WorldPoint=[f(f(Math.cos(angle))*-2),f(f(Math.sin(angle))*-2),f(random.float(0,1)*f(1.9))];
  const position=this.bone(this.model,5,local,clock),scale=this.model.f32(120);
  const size=f(f(f(random.float(0,1+level*.5)+.5)*scale)/7.5);
  position[2]=f(position[2]+f(f(scale*1.5)/7.5));
  effect(177,position,size);
  work.setInt16(186,32*(8+random.inclusive(range[0],range[1])),true);
 }
 private advance(clock:NativeWorldClock){
  const player=this.pool.lifecycle.players.player;
  if(!player)return;
  const {workView:work,physics}=this.actor,warning=work.getInt32(180,true);
  if(warning){
   const remaining=Math.max(0,warning-clock.integerDelta);
   work.setInt32(180,remaining,true);
   if(!remaining&&work.getInt16(96,true)===work.getInt16(98,true)&&!(work.getUint8(176)&1)){
    work.setUint8(176,work.getUint8(176)|1);this.bindings.flag(1481);
   }
  }
  this.advanceWeakPointDisplay(clock);
  if(this.windup?.alive())this.windup.move(this.bone(this.model,8,[0,-.25,0],clock));
  physics!.float(1404,this.originalRadius);
  const smoke=work.getUint8(114);
  if(smoke){
   if(!(player instanceof NativePoolActor))throw Error('Native 01D890 Big Bang player owner unavailable');
   this.advanceSmoke(smoke,clock,player);
  }
  const exposure=work.getUint8(120);
  if(exposure)work.setUint8(120,exposure-1);
  work.setUint8(72,0);
  const action=work.getUint16(144,true);
  if(action===0){
   work.setUint8(154,255);
   physics!.halfX=physics!.halfY=6;
   this.idle();
  }else if(action===1){
   const elapsed=work.getInt16(148,true)+clock.integerDelta;
   work.setInt16(148,elapsed,true);
   if(elapsed>=1920)this.selectAttack(clock);
  }else if(action===3)this.advanceLaser(clock);
  else if(action===4||action===13||action===14){
   if(!(player instanceof NativePoolActor))throw Error('Native 0195A0 Big Bang player owner unavailable');
   if(action===4)this.advanceSweep(clock,player);
   else this.advanceStagger(clock,player);
  }
  else throw Error('Native 01D080 Big Bang action '+action+' unavailable');
 }
 private releaseBeams(){
  for(const actor of this.beams)this.pool.lifecycle.release(actor);
  this.beams.length=0;
 }
 private releaseSweep(){
  const sweep=this.sweep;
  if(!sweep)return;
  sweep.emitter?.stop();
  this.pool.lifecycle.release(sweep.actor);
  this.sweep=undefined;
 }
 dispose(){
  this.windup?.stop();this.windup=undefined;
  this.releaseBeams();
  this.releaseSweep();
  this.pool.lifecycle.release(this.marker);
 }
 releaseActor=()=>this.releaseBody();
}
