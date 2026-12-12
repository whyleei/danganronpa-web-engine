import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';
import {bindNativePlayerMotionBanks,requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';
import {nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiMotionActor,type NativeAiSequenceState} from './native-ai-sequence.ts';
import {NATIVE_BOSS12_PARTS} from './native-boss12-assets.ts';

// 015A50(46) → 02A300 installs program 196: request the opening pose, wait, finish.
const openingProgram=Int32Array.of(29,0,0,0,8,30,75);
type PartLease={actor:NativePoolActor;generation:number};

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
 private readonly sequence:NativeAiSequenceState;
 private readonly factory:NativePlayerCreation<T>;
 private readonly placement:NativeActorPlacement;
 private readonly characters:Uint8Array;
 private stage:'created'|'ready'|'opening'|'completed'='created';
 constructor(actor:NativePoolActor,factory:NativePlayerCreation<T>,placement:NativeActorPlacement,characters:Uint8Array,timers:Float32Array){
  this.actor=actor;this.factory=factory;this.placement=placement;this.characters=characters;
  this.sequence={words:null,pc:0,lastOpcode:0,delay:0,initialDelay:0,timers,timerIndex:0,
   variables:new Int16Array(actor.work.buffer,actor.work.byteOffset+236,8),propagateMotion:true};
 }
 get initialized(){return this.stage!=='created';}
 get targetingPlayer(){return this.initialized;}
 get actionPending(){return this.stage==='opening';}
 get cameraEnabled(){return this.initialized;}
 cameraActor=()=>this.actor;
 scriptDefeated=()=>this.actor.workView.getInt16(190,true)===29;
 releaseActor=()=>{this.factory.releaseAttachments(this.actor);this.factory.pool.lifecycle.release(this.actor);};
 dispose(){
  const actors=this.factory.pool.lifecycle;
  for(const {actor,generation} of this.parts.splice(0).reverse()){
   if(actor.allocationGeneration!==generation||!actors.owns(actor))continue;
   this.factory.releaseAttachments(actor);
   actors.release(actor);
  }
 }
 /** 014790/0130B0 create the attachments on the ordinary world actor list. */
 initialize(motion:NativeModelMotion,random:NativeRandom,flag:(id:number,value:0|1)=>void,cue:(id:number,point:WorldPoint)=>void){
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
   const selected=new Set<number>();
   while(selected.size<3)selected.add(random.inclusive(0,NATIVE_BOSS12_PARTS.length-1)); // 016D30: wave zero picks three distinct parts.
   for(const [index,[id,motionId,bone]] of NATIVE_BOSS12_PARTS.entries()){
    const part=attach(pool.allocate(id),actor,bone);
    pool.bindMotion(part,motionId);
    part.physics!.flags=0x8001;part.physics!.groundHeight=start[2];
    part.model!.flags=0x2000;part.model!.word(144,0x4040);
    part.model!.float(120,1.2);part.model!.scaleZ=1.2;
    requestNativeActorMotion(part,selected.has(index)?1:0);
    part.model!.channels[0]!.flags|=0x20;
   }
   const arm=actor.attachments[2];
   if(!arm?.model)throw Error('Native 014790 class 12 character arm unavailable');
   const carried=attachCharacter(197,arm,2,49);
   if(carried.attachments[0])carried.attachments[0].stageFlags|=2;
   requestNativePlayerMotion(carried,150,0,true,true,motion);
   const rider=attachCharacter(150,actor,148,53);
   rider.model!.dword(248,rider.model!.u32(248)|0x40000);rider.model!.flags|=1;
   attach(pool.allocate(321,1),actor,2).model!.flags|=1;
   for(const part of [actor.attachments[1],actor.attachments[0]]){
    const channel=part?.model?.channels[0];
    if(part&&channel&&channel.clip!==0){requestNativeActorMotion(part,0);channel.flags|=0x20;}
   }
   placement.place(actor,start,0);body.flags=0x8060;body.maxDrop=100;model.flags|=0x42;
   for(let id=1480;id<=1500;id++)flag(id,id===1492?1:0);
   cue(529,start);
   actor.workView.setInt16(190,60,true);
   this.stage='ready';
  }catch(error){this.dispose();throw error;}
 }
 startOpening(){
  if(this.stage!=='ready')throw Error('Native 015A50 class 12 opening action already consumed');
  this.actor.workView.setInt16(190,46,true);
  this.sequence.words=openingProgram;this.stage='opening';
 }
 advanceOpening(motion:NativeModelMotion,delta:number){
  if(!this.actionPending)return;
  const {actor}=this;
  const view=aiMotionActor(actor,motion,[aiMotionActor(actor.attachments[0],motion),aiMotionActor(actor.attachments[1],motion)]);
  if(!view)throw Error('Native class 12 opening model unavailable');
  if(updateNativeAiSequence(this.sequence,{
   motion:request=>{if(!requestNativeAiMotion(view,request,semantic=>nativeEnemyMotionClip(12,semantic)))throw Error('Native class 12 opening motion unavailable');},
   motionFlags:index=>view.channels[index].flags,
  },delta))this.stage='completed';
 }
}
