import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeMapCollision,NativeFloorSample} from './native-map-collision.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeBody} from './native-body-solver.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {bindNativePlayerMotionBanks,requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';
import {nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiMotionActor,type NativeAiSequenceState} from './native-ai-sequence.ts';
import {applyNativeActorMotion} from './native-player-post-motion.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import {nativeBearing,nativeAngleDifference,nativeTurn} from './player-controller.ts';
import {nativeEnemyHitArc,nativeEnemyHitProfile} from './native-enemy-ai.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {NATIVE_BOSS12_PARTS} from './native-boss12-assets.ts';

// 015A50(46) → 02A300 installs program 196: request the opening pose, wait, finish.
const openingProgram=Int32Array.of(29,0,0,0,8,30,75);
const idleProgram=Int32Array.of(29,0,0,0,11,0,75); // 171
const turnLeftProgram=Int32Array.of(34,0,0,29,73,0,1,18,11,0,75); // 180
const turnRightProgram=Int32Array.of(34,0,0,29,74,0,1,18,11,0,75); // 181
const chargeProgram=Int32Array.of(45,24,512,28,119,0,0,61,263,0,0,114,61,262,1,0,121,11,0,
 44,0,68,24,513,28,17,0,1,8,120,75); // 182
const chargeExitProgram=Int32Array.of(45,28,134,0,0,11,0,75); // 183
const chargeRecoveryProgram=Int32Array.of(24,514,44,0,28,17,0,0,8,2,49,24,527,45,28,134,0,0,
 59,106,0,0,59,139,1,128,59,139,2,146,59,139,3,134,59,139,4,140,11,0,75); // 184
const missileProgram=Int32Array.of(34,0,0,45,24,519,28,120,0,0,11,0,28,23,0,0,11,0,75); // 185
const mineProgram=Int32Array.of(45,28,132,0,0,11,0,24,526,44,0,28,32,0,0,8,2,49,24,527,45,28,137,0,0,
 59,106,0,0,59,139,1,128,59,139,2,146,59,139,3,134,59,139,4,140,11,0,75); // 190
const exposeCoreProgram=Int32Array.of(24,532,28,161,0,0,11,0,75); // 191
const openCoreProgram=Int32Array.of(28,162,0,0,11,0,28,162,0,0,11,0,28,162,0,0,11,0,28,162,0,0,11,0,75); // 192
const closeCoreProgram=Int32Array.of(24,533,24,534,28,163,0,0,11,0,75); // 194
const deathProgram=Int32Array.of(28,125,0,0,11,0,75); // 143
const rotorCounts=[3,6,11,11] as const;
const f=Math.fround;
const turnPerSample=Math.fround(Math.fround(3*Math.fround(2*Math.PI))/360);
type PartLease={actor:NativePoolActor;generation:number};
type BossRotor=PartLease&{bone:number;active:boolean;health:number};
type BossHit={priority:number;origin:WorldPoint;selection:number;damage:number};
type BossImpulse={velocity:WorldPoint;active:boolean;preserve:boolean};
type BossCharge={hit:boolean;ticks:number};
type BossMinePass={destination:WorldPoint;usedSites:Set<number>;gravity:number;flightTicks:number};
type BossAction={target:PartLease;tracking:boolean;locomotion:boolean;turnTicks:number;charge:BossCharge|null;minePass:BossMinePass|null;
 impulse:BossImpulse|null;quietLandingTicks:number;deathBurstTicks:number|null};
type BossCue=(id:number,point:WorldPoint)=>void;
type BossEffect=(id:number,position:WorldPoint,heading:number)=>NativeEmitterHandle|undefined;
type BossCoreFrame={motion:NativeModelMotion;clock:NativeWorldClock;pose:NativeModelPose;effect:BossEffect;flag:(id:number,value:0|1)=>void};
export type NativeBossBodySolve=(body:NativeBody)=>void;

function planarDistance(x:number,y:number){return f(Math.sqrt(f(f(x*x)+f(y*y))));}

function aiMotionActor(actor:NativePoolActor|null,motion:NativeModelMotion,linked:NativeAiMotionActor['linked']=[null,null]){
 const model=actor?.model;
 if(!model)return null;
 return {get modelFlags(){return model.flags;},set modelFlags(flags:number){model.flags=flags;},
  channels:model.channels.filter(c=>c!==null),hasClip:(clip:number)=>!!motion.findClip(model,clip),linked};
}

export class NativeBoss12Combat<T>{
 readonly playerSeparationRadius=Math.fround(4.8); // 014F0F → player separation work.
 readonly actor:NativePoolActor;
 private readonly parts:PartLease[]=[];
 private readonly rotors:BossRotor[]=[];
 private readonly sequenceModels=new Map<number,PartLease>();
 private readonly sequenceEffects=new Map<number,{bone:number;handle:NativeEmitterHandle}>();
 private readonly floor:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly sequence:NativeAiSequenceState;
 private readonly factory:NativePlayerCreation<T>;
 private readonly placement:NativeActorPlacement;
 private readonly characters:Uint8Array;
 private ready=false;
 private action:BossAction|null=null;
 private waveIndex=0;
 private readonly rotorHealth:number;
 private readonly maximumCoreHealth:number;
 private healthDelta=0;
 private coreHealth=0;
 private coreExposed=false;
 private coreHit=false;
 private coreGlow:NativeEmitterHandle|null=null;
 private pendingHit:BossHit|null=null;
 private pendingRotor:BossRotor|null=null;
 private pendingCore=false;
 private hitEffectTicks=0;
 private rider:PartLease|null=null;
 private riderProp:PartLease|null=null;
 private coreAnchor:WorldPoint|null=null;
 constructor(actor:NativePoolActor,factory:NativePlayerCreation<T>,placement:NativeActorPlacement,characters:Uint8Array,timers:Float32Array,tuning:DataView){
  this.actor=actor;this.factory=factory;this.placement=placement;this.characters=characters;
  this.rotorHealth=tuning.getInt16(210,true);this.maximumCoreHealth=tuning.getInt16(216,true);
  this.sequence={words:null,pc:0,lastOpcode:0,delay:0,initialDelay:0,timers,timerIndex:0,
   variables:new Int16Array(actor.work.buffer,actor.work.byteOffset+236,8),propagateMotion:true};
 }
 get initialized(){return this.ready;}
 get targetingPlayer(){return this.initialized&&![28,29].includes(this.actor.workView.getInt16(190,true));}
 get actionPending(){return this.action!==null;}
 get wave(){return this.waveIndex;}
 get cameraEnabled(){return this.initialized;}
 cameraActor=()=>this.actor;
 scriptDefeated=()=>this.actor.workView.getInt16(190,true)===29;
 releaseActor=()=>{this.factory.releaseAttachments(this.actor);this.factory.pool.lifecycle.release(this.actor);};
 dispose(){
  this.finishAction();
  this.coreGlow?.stop();this.coreGlow=null;
  this.coreExposed=this.pendingCore=false;
  this.pendingHit=this.pendingRotor=null;
  this.rotors.length=0;this.rider=this.riderProp=null;
  this.ready=false;
  const actors=this.factory.pool.lifecycle;
  for(const {actor,generation} of this.parts.splice(0).reverse()){
   if(actor.allocationGeneration!==generation||!actors.owns(actor))continue;
   this.factory.releaseAttachments(actor);
   actors.release(actor);
  }
 }
 /** 014790/0130B0 create the attachments on the ordinary world actor list. */
 initialize(motion:NativeModelMotion,random:NativeRandom,flag:(id:number,value:0|1)=>void,cue:BossCue){
  const {actor,factory,placement}=this,{model,physics:body,eventPlacement}=actor;
  if(!model||!body||!eventPlacement)throw Error('Native 014790 class 12 placement unavailable');
  const view=new DataView(eventPlacement.buffer,eventPlacement.byteOffset,eventPlacement.byteLength);
  const start:WorldPoint=[view.getFloat32(80,true),view.getFloat32(84,true),view.getFloat32(88,true)];
  if(!start.every(Number.isFinite))throw Error('Native 014790 class 12 invalid start position');
  const {pool}=factory;
  const attach=(part:NativePoolActor|null,parent:NativePoolActor,bone:number)=>{
   if(!part)throw Error('Native 014790 class 12 attachment pool exhausted');
   this.parts.push({actor:part,generation:part.allocationGeneration});
   const child=part.model;
   if(!child||!parent.model)throw Error('Native 0BCAC0 class 12 attachment model unavailable');
   placement.place(part,[0,0,0],0);placement.heading(part,0);
   child.parent=parent.model;child.word(224,bone);
   return part;
  };
  const attachCharacter=(id:number,parent:NativePoolActor,bone:number,bank:number)=>{
   const child=attach(factory.createResidentCharacter(id),parent,bone);
   bindNativePlayerMotionBanks(pool,child,this.characters,bank);
   if(child.physics)child.physics.flags|=0x80;
   return child;
  };
  try{
   for(const [id,bone] of [[90,29],[95,98]]){
    const part=attach(pool.allocate(id),actor,bone);
    part.physics!.contactFlags=0;part.physics!.flags|=0x8000;
   }
   for(const [id,motionId,bone] of NATIVE_BOSS12_PARTS){
    const part=attach(pool.allocate(id),actor,bone);
    pool.bindMotion(part,motionId);
    part.physics!.flags=0x8001;part.physics!.groundHeight=start[2];
    this.rotors.push({actor:part,generation:part.allocationGeneration,bone,active:false,health:this.rotorHealth});
   }
   this.beginRotorWave(random,cue,start);
   const arm=actor.attachments[2];
   if(!arm?.model)throw Error('Native 014790 class 12 character arm unavailable');
   const carried=attachCharacter(197,arm,2,49);
   if(carried.attachments[0])carried.attachments[0].stageFlags|=2;
   requestNativePlayerMotion(carried,150,0,true,true,motion);
   const rider=attachCharacter(150,actor,148,53);
   rider.model!.dword(248,rider.model!.u32(248)|0x40000);rider.model!.flags|=1;
   this.rider={actor:rider,generation:rider.allocationGeneration};
   const riderProp=attach(pool.allocate(321,1),actor,2);
   riderProp.model!.flags|=1;
   this.riderProp={actor:riderProp,generation:riderProp.allocationGeneration};
   for(const part of [actor.attachments[1],actor.attachments[0]]){
    const channel=part?.model?.channels[0];
    if(part&&channel&&channel.clip!==0){requestNativeActorMotion(part,0);channel.flags|=0x20;}
   }
   placement.place(actor,start,0);body.flags=0x8060;body.maxDrop=100;model.flags|=0x42;
   for(let id=1480;id<=1500;id++)flag(id,id===1492?1:0);
   actor.workView.setInt16(190,60,true);
   this.ready=true;
  }catch(error){this.dispose();throw error;}
 }
 /** 016D30 resets the same eleven actor leases before selecting the next set. */
 beginRotorWave(random:NativeRandom,cue:BossCue,position:WorldPoint=[...this.actor.model!.position]){
  this.hideCorePresentation();
  if(this.rotors.some(rotor=>rotor.active))return;
  if(this.coreHit){this.waveIndex=Math.min(this.waveIndex+1,3);this.coreHit=false;}
  const chosen=new Set<number>();
  while(chosen.size<rotorCounts[this.waveIndex])chosen.add(random.inclusive(0,this.rotors.length-1));
  this.rotors.forEach((rotor,index)=>{
   const part=rotor.actor,model=part.model!,channel=model.channels[0]!;
   rotor.active=chosen.has(index);rotor.health=this.rotorHealth;
   part.physics!.contactFlags=0;
   model.flags=0x2000;model.word(144,0x4040);model.float(120,1.2);model.scaleZ=1.2;
   if(channel.clip!==Number(rotor.active))requestNativeActorMotion(part,Number(rotor.active));
   channel.flags|=0x20;
  });
  cue(529,position);
 }
 /** 013F20 latches regions before validating the ENEMY64 arc and resistance. */
 offerHit(origin:WorldPoint,region:number,damage:number,selection:number,tuning:DataView){
  if(!this.ready||region<0)return false;
  if(selection>6)throw Error('Native class 12 hit selector unavailable: '+selection);
  const rotor=this.rotors[region-1];
  if(rotor?.active)this.pendingRotor=rotor;
  if(region===0&&this.coreExposed)this.pendingCore=true;
  const resistance=this.actor.workView.getInt16(210+2*selection,true),model=this.actor.model!;
  const profile=nativeEnemyHitProfile(tuning,region);
  const bearing=nativeBearing([...model.position],origin);
  const priority=region<=this.rotors.length&&resistance&&nativeEnemyHitArc(profile,model.heading,bearing)?profile.action:0;
  if(this.pendingHit&&this.pendingHit.priority>=priority)return false;
  const accepted=this.pendingHit===null;
  this.pendingHit={priority,origin:[...origin],selection,damage:Math.trunc(Math.imul(damage,resistance)/100)};
  return accepted;
 }
 private towardEye(point:WorldPoint,distance:number,globals:NativePlayerStartupGlobals){
  const delta=point.map((n,i)=>f(globals.readFloat(0x802cc4+4*i)-n));
  const length=f(Math.sqrt(f(f(delta[0]*delta[0])+f(f(delta[1]*delta[1])+f(delta[2]*delta[2])))));
  return point.map((n,i)=>f(n+(length?f(f(delta[i]/length)*distance):0))) as WorldPoint;
 }
 /** 0371A0 → 014F70. The existing mode queue consumes the resulting native actions. */
 consumeHit(frame:BossCoreFrame,globals:NativePlayerStartupGlobals,impact:(origin:WorldPoint,selection:number,damaging:boolean,bias?:number)=>void){
  if(this.hitEffectTicks>0)this.hitEffectTicks--;
  const hit=this.pendingHit;
  this.pendingHit=null;
  if(!hit)return null;
  const actor=this.actor,command=actor.workView.getInt16(190,true);
  if(actor.workView.getInt16(80,true)<=0||actor.stageFlags&1)return null;
  // Virtual +288/+296/+304 forward the other damage rounds to +272.
  // +312/+320/+328 resolve to 041D00 and leave the damage state unchanged.
  if(hit.selection>3||!hit.priority){this.presentHit(hit,false,impact);return null;}
  const {pose,clock,effect}=frame,model=actor.model!,rotor=this.pendingRotor,core=this.pendingCore&&this.coreExposed;
  this.pendingRotor=null;this.pendingCore=false;
  let damage=hit.damage,transition:'expose'|'close'|null=null;
  if(rotor?.active){
   damage=1000; // 014F70 overwrites the ordinary damage when a rotor is latched.
   rotor.health=Math.max(0,rotor.health-damage);
   if(rotor.health===0){
    rotor.active=false;
    requestNativeActorMotion(rotor.actor,0);
    rotor.actor.model!.channels[0]!.flags|=0x20;
    if(![25,26,28,29,39].includes(command)&&!this.rotors.some(part=>part.active))transition='expose';
   }
   pose.evaluate(model,clock);
   const point=pose.bonePoint(model,rotor.bone,[0,0,0]);
   effect(144,this.towardEye(point,1,globals),model.heading);
  }
  if(core){
   const rider=this.rider?.actor.model;
   if(!rider)throw Error('Native 015356 class 12 core model unavailable');
   pose.evaluate(rider,clock);
   effect(145,this.towardEye(pose.bonePoint(rider,5,[0,0,0]),1.5,globals),rider.heading);
   this.coreHit=true;
   this.coreHealth-=damage;
   this.healthDelta=Math.min(999999,this.healthDelta+damage);
   if(this.coreHealth<=0&&command===39)transition='close';
  }
  this.presentHit(hit,core||!!rotor,impact);
  if(transition)this.finishAction();
  return transition;
 }
 /** 0379A0 / 03D880 limit repeated impact cues on the same controller. */
 private presentHit(hit:BossHit,damaging:boolean,impact:(origin:WorldPoint,selection:number,damaging:boolean,bias?:number)=>void){
  if(this.hitEffectTicks)return;
  impact(hit.origin,hit.selection,damaging,0);
  this.hitEffectTicks=4;
 }
 private setProgram(words:Int32Array){
  Object.assign(this.sequence,{words,pc:0,lastOpcode:0,delay:0,initialDelay:0});
 }
 private attachSequenceModel(id:number,slot:number,bank:number,bone:number){
  if(bank!==0||slot<0||slot>=4||bone<0)throw Error('Native 02BCE0 class 12 sequence model variant unavailable');
  if(this.sequenceModels.has(slot))return;
  const actor=this.factory.pool.allocate(id,8);
  if(!actor)return; // BA520 permits an exhausted actor pool.
  const model=actor.model!;
  model.parent=this.actor.model;model.word(224,bone);model.position.fill(0);
  model.dword(248,model.u32(248)|0x40000000);
  this.sequenceModels.set(slot,{actor,generation:actor.allocationGeneration});
 }
 private finishAction(){
  for(const {handle} of this.sequenceEffects.values())handle.stop();
  this.sequenceEffects.clear();
  const actors=this.factory.pool.lifecycle;
  for(const {actor,generation} of this.sequenceModels.values())if(actor.allocationGeneration===generation&&actors.owns(actor))actors.release(actor);
  this.sequenceModels.clear();
  const body=this.actor.physics;
  if(this.action?.charge&&body)body.flags&=~0x10;
  const minePass=this.action?.minePass;
  if(minePass&&body){
   body.gravity=minePass.gravity;
   body.flags&=~0x90;
   this.actor.stageFlags&=~1;
  }
  this.action=null;
 }
 private authoredPoint(offset:number):WorldPoint{
  const data=this.actor.eventPlacement;
  if(!data)throw Error('Native class 12 movement record unavailable');
  const view=new DataView(data.buffer,data.byteOffset,data.byteLength);
  const point:WorldPoint=[view.getFloat32(offset,true),view.getFloat32(offset+4,true),view.getFloat32(offset+8,true)];
  if(!point.every(Number.isFinite))throw Error('Native class 12 invalid authored movement point');
  return point;
 }
 private animateHeads(clip:number,once:boolean){
  for(const child of this.actor.attachments.slice(0,2)){
   const channel=child?.model?.channels[0];
   if(!child||!channel||channel.clip===clip)continue;
   requestNativeActorMotion(child,clip);
   if(once)channel.flags|=0x20;
  }
 }
 /** 013A30 → 014030 cancels an open core action before dispatching 28 and 29. */
 beginDefeat(){
  const work=this.actor.workView;
  if(work.getInt16(80,true)>0||work.getInt16(190,true)!==39)return false;
  work.setInt16(84,0,true);
  this.finishAction();
  return true;
 }
 private detachDefeatedRider(frame:BossCoreFrame){
  const rider=this.rider?.actor,model=this.actor.model!;
  if(!rider?.model)throw Error('Native 01689D class 12 defeat rider unavailable');
  frame.pose.evaluate(model,frame.clock);
  const position=frame.pose.bonePoint(model,148,[0,0,0]);
  const previous=this.coreAnchor??position;
  rider.model.parent=null;rider.model.word(224,-1);
  this.placement.place(rider,position,0);
  this.placement.heading(rider,nativeBearing(previous,position));
 }
 /** 039AC0(29) leaves the canonical corpse installed for the LIN owner. */
 publishDefeat(motion:NativeModelMotion){
  this.actor.physics!.flags|=0x80;
  const rider=this.rider?.actor;
  if(!rider?.model)throw Error('Native 016A68 class 12 defeated rider unavailable');
  rider.model.flags&=~1;
  if(rider.model.channels[0]!.clip!==181)requestNativePlayerMotion(rider,181,0,true,false,motion);
  if(this.riderProp?.actor.model)this.riderProp.actor.model.flags|=1;
  this.actor.workView.setInt16(190,29,true);
 }
 startAction(command:number,argument:number,target:NativePoolActor,cue:BossCue,frame:BossCoreFrame){
  if(this.actionPending)throw Error('Native 015A50 class 12 action still active');
  const actor=this.actor;
  let program:Int32Array,turnTicks=0,charge:BossCharge|null=null,impulse:BossImpulse|null=null,minePass:BossMinePass|null=null;
  let deathBurstTicks:number|null=null;
  if(command===46&&(argument===196||argument===171))program=argument===196?openingProgram:idleProgram;
  else if(command===12&&argument===185)program=missileProgram;
  else if(command===25&&argument===191){
   program=exposeCoreProgram;
   this.coreHealth=this.maximumCoreHealth;
   this.animateHeads(2,true);
   frame.flag(1499,1);
   const model=actor.model!;
   frame.pose.evaluate(model,frame.clock);
   this.coreGlow=frame.effect(43,frame.pose.bonePoint(model,104,[0,0,0]),model.heading)??null;
  }else if(command===39&&argument===192){
   program=openCoreProgram;
   this.presentCore(frame.motion,173,1);
  }else if(command===26&&argument===194){
   program=closeCoreProgram;
   this.presentCore(frame.motion,174,2);
   frame.flag(1498,1);
   this.coreGlow?.stop();this.coreGlow=null;
  }else if(command===28&&argument===1){
   program=deathProgram;
   deathBurstTicks=48;
   this.detachDefeatedRider(frame);
   this.presentCore(frame.motion,181,3);
   cue(536,[...actor.model!.position]);
  }
  else if(command===11&&argument===182){
   program=chargeProgram;
   const heading=actor.model!.heading,speed=f(actor.workView.getFloat32(60,true)*f(.01));
   impulse={velocity:[f(f(Math.cos(heading))*speed),f(f(Math.sin(heading))*speed),0],active:false,preserve:false};
   charge={hit:false,ticks:600};
   actor.physics!.flags|=0x10;
  }else if(command===52&&argument===184){
   program=chargeRecoveryProgram;
   const destination=this.authoredPoint(100);
   const heading=nativeBearing([...actor.model!.position],destination),speed=f(f(actor.workView.getFloat32(60,true)*f(.01))*.5);
   const jump=f(Math.sqrt(f(3*actor.physics!.gravity)));
   impulse={velocity:[f(f(Math.cos(heading))*speed),f(f(Math.sin(heading))*speed),jump],active:false,preserve:false};
   this.animateHeads(2,true);
  }else if(command===55&&argument===190){
   program=mineProgram;
   const destination=this.authoredPoint(100),body=actor.physics!,origin=actor.model!.position;
   const speed=f(planarDistance(f(destination[0]-origin[0]),f(destination[1]-origin[1]))/110);
   const heading=speed?nativeBearing([...origin],destination):0,jump=f(Math.sqrt(f(6*body.gravity)));
   impulse={velocity:[f(f(Math.cos(heading))*speed),f(f(Math.sin(heading))*speed),jump],active:false,preserve:false};
   minePass={destination,usedSites:new Set(),gravity:body.gravity,flightTicks:220};
   body.contactFlags=0;
   body.gravity=f(body.gravity*f(.4));
   body.flags|=0x10;
   actor.stageFlags|=1;
  }else if(command===86&&argument===183){
   program=chargeExitProgram;
   this.animateHeads(2,true);
  }
  else if(command===53||command===54){
   program=turnLeftProgram;turnTicks=argument>0?2*argument:0;
   if(command===53)this.animateHeads(1,false);
   cue(535,[...actor.model!.position]);
  }else throw Error('Native 015A50 class 12 action unavailable: '+command+'/'+argument);
  if(command!==39&&command!==26&&command!==28)this.hideCorePresentation();
  this.coreExposed=command===25||command===39;
  actor.workView.setInt16(190,command,true);
  this.setProgram(program);
  this.action={target:{actor:target,generation:target.allocationGeneration},tracking:false,locomotion:true,turnTicks,charge,minePass,impulse,
   quietLandingTicks:0,deathBurstTicks};
 }
 private hideCorePresentation(){
  for(const lease of [this.rider,this.riderProp])if(lease?.actor.model)lease.actor.model.flags|=1;
 }
 private presentCore(motion:NativeModelMotion,clip:number,propClip:number){
  const rider=this.rider?.actor,prop=this.riderProp?.actor;
  if(!rider?.model||!prop?.model)throw Error('Native 016A68 class 12 core presentation unavailable');
  rider.model.flags&=~1;prop.model.flags&=~1;
  if(rider.model.channels[0]!.clip!==clip)requestNativePlayerMotion(rider,clip,0,true,false,motion);
  if(prop.model.channels[0]!.clip!==propClip)requestNativeActorMotion(prop,propClip);
 }
 private actionTarget(action:BossAction){
  const {actor,generation}=action.target;
  if(actor.allocationGeneration!==generation||!this.factory.pool.lifecycle.owns(actor)||!actor.model)
   throw Error('Native class 12 action target expired');
  return [...actor.model.position] as WorldPoint;
 }
 /** 02AA70 applies the target and motion settings left by the action program. */
 advanceActor(clock:NativeWorldClock,pose:NativeModelPose,collision:NativeMapCollision){
  const {action,actor}=this;
  const model=actor.model!,body=actor.physics!,work=actor.workView;
  if(this.healthDelta>0){
   work.setInt16(80,Math.max(0,work.getInt16(80,true)-this.healthDelta),true);
   this.healthDelta=0;
  }
  if(this.coreExposed&&work.getInt16(80,true)>0){
   pose.evaluate(model,clock);
   this.coreAnchor=pose.bonePoint(model,148,[0,0,0]);
  }
  if(this.coreGlow?.alive()){
   pose.evaluate(model,clock);
   this.coreGlow.move(pose.bonePoint(model,104,[0,0,0]),model.heading);
  }
  if(!action)return;
  if(action.tracking&&!action.turnTicks){
   const target=this.actionTarget(action);
   if(model.position[0]!==target[0]||model.position[1]!==target[1]){
    const heading=nativeBearing([...model.position],target);
    const facing={heading:model.heading,targetHeading:heading,turnRate:work.getFloat32(76,true)};
    model.heading=body.heading=nativeTurn(facing,{targetHeading:heading,normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:Math.fround(.06981317)}).heading;
   }
  }
  if(action.locomotion)applyNativeActorMotion(actor,clock.floatingDelta);
  const impulse=action.impulse;
  if(impulse?.active){
   const [x,y]=model.position,ground=collision.sampleFloor(x,y,body.groundHeight,0,false,this.floor).height;
   const direct=ground===collision.noFloor||!!(body.flags&0x80);
   if(ground!==collision.noFloor)body.groundHeight=ground;
   for(let i=0;i<2;i++){
    const move=f(impulse.velocity[i]*clock.normalizedDelta);
    if(direct){model.position[i]=f(model.position[i]+move);body.position[i]=f(body.position[i]+move);model.flags&=~0x1000;}
    else body.pendingMovement[i]=f(body.pendingMovement[i]+move);
   }
   if(impulse.velocity[2]){body.verticalVelocity=impulse.velocity[2];impulse.velocity[2]=0;}
   else if(!impulse.preserve&&ground!==collision.noFloor){
    for(const [mask,factor] of [[1,.6],[0x30,1.0700001]])if(body.contactFlags&mask){
     for(let i=0;i<2;i++)impulse.velocity[i]=f(impulse.velocity[i]*f(factor));
    }
   }
  }
  if(this.sequenceEffects.size){
   pose.evaluate(model,clock);
   for(const [slot,{bone,handle}] of this.sequenceEffects){
    if(handle.alive())handle.move(pose.bonePoint(model,bone,[0,0,0]),model.heading);
    else this.sequenceEffects.delete(slot);
   }
  }
 }
 /** 0156CD–0158E9 tests the charge capsule after the actor update. */
 advanceChargeContact(clock:NativeWorldClock,pose:NativeModelPose,effect:BossEffect){
  const action=this.action,charge=action?.charge,{actor}=this;
  if(!action||!charge)return null;
  const wall=!!(actor.physics!.contactFlags&0x4304),attack=!!action.impulse?.preserve&&!charge.hit;
  if(wall||attack){
   const model=actor.model!;
   pose.evaluate(model,clock);
   const a=pose.bonePoint(model,114,[0,0,0]),b=pose.bonePoint(model,121,[0,0,0]);
   if(attack)for(const {actor:target,impact} of nativeCapsuleContacts(this.factory.pool.actors,actor,a,b,2,1,0,0)){
    if((target.flags&3)!==1||target.stageFlags&1)continue;
    impact.forEach((value,index)=>target.float(40+4*index,value));
    target.stageFlags|=8;target.word(1368,1);target.word(1370,8);target.bytes[1372]=0;
    target.hitSource={actor,generation:actor.allocationGeneration};
    target.word(38,target.u16(36));target.word(36,1);
    effect(58,impact,model.heading);
    charge.hit=true;
   }
   if(wall){
    effect(58,a,model.heading);effect(58,b,model.heading);
    this.finishAction();
    return {hit:charge.hit};
   }
  }
  return null;
 }
 /** 014350(3) → 016FA0. Consume the authored launch key on the shared channel. */
 launchMarkedMine(random:NativeRandom,activeCount:number,cue:BossCue,launch:(site:WorldPoint,damage:number)=>NativePoolActor|null){
  const minePass=this.action?.minePass,model=this.actor.model!;
  const channel=model.channels[0]!;
  if(!minePass||!(channel.flags&4)||!(channel.commands&0x08000000)||activeCount>=6||minePass.usedSites.size>=6)return;
  if(activeCount===0)cue(1041,[...model.position]);
  let slot:number;
  do{slot=random.inclusive(0,5);}while(minePass.usedSites.has(slot));
  if(launch(this.authoredPoint(120+20*slot),this.actor.workView.getInt16(204,true)))minePass.usedSites.add(slot);
 }
 /** 0272E0 borrows the normal body solver for the ascent of PCHR16. */
 private advanceMineFlight(pass:BossMinePass,impulse:BossImpulse,clock:NativeWorldClock,solveBody?:NativeBossBodySolve){
  const {actor}=this,body=actor.physics!,model=actor.model!,[x,y]=model.position,[dx,dy]=body.pendingMovement;
  const airborne=body.verticalVelocity!==0||body.position[2]>body.groundHeight;
  if(airborne){
   const distance=planarDistance(f(pass.destination[0]-x),f(pass.destination[1]-y));
   if(planarDistance(dx,dy)>distance||Math.abs(nativeAngleDifference(nativeBearing([x,y,0],pass.destination),f(Math.atan2(dy,dx))))>=f(Math.PI/2))
    pass.flightTicks=0;
  }
  if(actor.id===16){
   body.flags&=~0x80;
   if(body.verticalVelocity>0){
    if(!solveBody)throw Error('Native 02745C mine pass body solver unavailable');
    for(let i=0;i<2;i++){
     body.position[i]=f(body.position[i]+body.pendingMovement[i]);
     body.pendingMovement[i]=0;
    }
    const lift=body.verticalVelocity;
    solveBody(body);
    for(let i=0;i<3;i++)model.position[i]=body.position[i];
    model.groundHeight=body.groundHeight;
    model.flags&=~0x1000;
    body.flags|=0x80;
    if(body.contactFlags&8){body.contactFlags&=~8;body.verticalVelocity=lift;}
   }
  }
  if(pass.flightTicks<=0){
   for(let i=0;i<2;i++){
    if(model.position[i]!==pass.destination[i])model.flags&=~0x1000;
    model.position[i]=body.position[i]=pass.destination[i];
    body.pendingMovement[i]=impulse.velocity[i]=0;
   }
  }else if(impulse.active)pass.flightTicks=f(pass.flightTicks-clock.normalizedDelta);
 }
 /** 026AE0 runs the turn update even when the sampled program has ended. */
 advanceAction(frame:BossCoreFrame,collision:NativeMapCollision,cue:BossCue,random:NativeRandom,solveBody?:NativeBossBodySolve){
  const {action,actor}=this;
  if(!action)return;
  const {motion,clock,pose,effect}=frame;
  const view=aiMotionActor(actor,motion,[aiMotionActor(actor.attachments[0],motion),aiMotionActor(actor.attachments[1],motion)]);
  const model=actor.model!;
  if(!view)throw Error('Native class 12 action model unavailable');
  if(action.deathBurstTicks!==null){
   if(action.deathBurstTicks>0)action.deathBurstTicks--;
   else{
    action.deathBurstTicks=32;
    const [x,y,z]=actor.physics!.position;
    effect(29,[f(x+random.float(-1.5,1.5)),f(y+random.float(-1.5,1.5)),f(z+random.float(.5,2.5))],model.heading);
   }
  }
  const finished=updateNativeAiSequence(this.sequence,{
   trackTarget:(source,mode)=>{
    if(source!==0||mode!==0)throw Error('Native class 12 tracking mode unavailable');
    action.tracking=true;
   },
   stopLocomotion:()=>{action.locomotion=false;},
   clearImpulse:()=>{if(action.impulse)action.impulse.active=false;},
   setImpulse:index=>{
    if(index!==0||!action.impulse)throw Error('Native 02A9D0 class 12 impulse vector unavailable');
    action.impulse.active=true;
   },
   preserveImpulse:()=>{
    if(!action.impulse)throw Error('Native 02CB90 class 12 charge unavailable');
    action.impulse.preserve=true;
   },
   landed:()=>{
    const body=actor.physics!,[x,y,z]=model.position;
    if(body.verticalVelocity===0&&z===body.groundHeight){
     const ground=collision.sampleFloor(x,y,z,0,false,this.floor).height;
     return ground!==collision.noFloor||action.quietLandingTicks++>=3;
    }
    action.quietLandingTicks=body.verticalVelocity===0?action.quietLandingTicks+1:0;
    return action.quietLandingTicks>=3;
   },
   startEffect:(id,slot,bone)=>{
    if(this.sequenceEffects.has(slot))return;
    pose.evaluate(model,clock);
    const handle=effect(id,pose.bonePoint(model,bone,[0,0,0]),model.heading);
    if(handle)this.sequenceEffects.set(slot,{bone,handle});
   },
   attachModel:(id,slot,bank,bone)=>this.attachSequenceModel(id,slot,bank,bone),
   playCue:id=>cue(id,[...model.position]),
   motion:request=>{if(!requestNativeAiMotion(view,request,semantic=>nativeEnemyMotionClip(12,semantic)))throw Error('Native class 12 action motion unavailable');},
   motionFlags:index=>view.channels[index].flags,
  },clock.normalizedDelta);
  if(action.minePass&&action.impulse)this.advanceMineFlight(action.minePass,action.impulse,clock,solveBody);
  if(action.charge){
   // 026890 samples the program but tests its independent timer to retire the action.
   if(action.charge.ticks>0)action.charge.ticks--;
   else this.finishAction();
  }else if(action.turnTicks>0){
   const angle=nativeAngleDifference(model.heading,nativeBearing([...model.position],this.actionTarget(action)));
   if(angle<Math.fround(-.000026179941)||angle>Math.fround(.0002617994)){
    model.heading=Math.fround(model.heading+Math.max(-turnPerSample,Math.min(angle,turnPerSample)));
    if(finished)this.setProgram(angle<0?turnLeftProgram:turnRightProgram);
   }
   action.turnTicks--;
  }else if(finished)this.finishAction();
 }
}
