import type {NativeEventTimeline} from './event-timeline.ts';
import {loadNativeEventResource,nativeCinematicCameraTimeline,type NativeEventDataResource} from './native-event-resource.ts';
import {nativeEnemyMotionClip} from './native-ai-sequence.ts';
import {bindNativePlayerMotionBanks,requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';
import type {NativePoolActor,NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeCharacterPreloader} from './native-character-preload.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeSceneTables} from './scene-data.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeEventCamera} from './native-event-animation.ts';

export const NATIVE_DEATH_EVENT_PAIRS=[[1134,1135],[1136,1137],[1138,1139],[1140,1141],[1144,1145],[1146,1147],[1142,1143],[1148,1149],[1150,1151],
 [1152,1153],[1154,1155],[1156,1157],[1158,1159],[1160,1161],[1162,1163]] as const;
export const NATIVE_DEATH_RUNTIME_VARIANTS=[0,1,2,3,4,5,6,7,8,10,13,14] as const;
export const NATIVE_DEATH_CHARACTERS=[6,30,31,32,34,48,49,9,35,17,37,71,16,19,38,70,20,73,76,81] as const;
export const NATIVE_DEATH_ATTACHMENT=19;
export const NATIVE_DEATH_EFFECTS={attachment:59,rampage:105,boss2Launch:72,boss2Impact:39} as const;
export const NATIVE_DEATH_VARIANT_13={character:197,attachments:[[90,29],[95,98]]} as const;
const basicAttackerCues=[151,1135,1137,1140,1141,1142,894];
const shieldAttackerCues=[216,1135,1137,1140,1141,1142,894];
// 04DC90's player clips and 04BC30's first nine sound marker rows.
const playerClips=[86,88,86,88,86,88,86,104,106,90,90,90,90,90,100];
const rescuedPlayerClips=[87,89,87,89,87,89,87,105,107,91,91,91,91,91,101];
const attackerCues=[basicAttackerCues,basicAttackerCues,basicAttackerCues,basicAttackerCues,shieldAttackerCues,shieldAttackerCues,
 [188,1150,1152,1153,1155,1156],[-1,1143,1144,1145],[264,1146,1147,1149]];
const bigBangCues=[-1,576];
const boss2Cues=[-1,341,343];
const variant13Cues=[-1,524];
const heroCues=[-1,1136,78,1148],companionCues=[75,1124];
export const NATIVE_DEATH_CUES=[...new Set([1118,788,789,...heroCues,...companionCues,...attackerCues.flat(),...boss2Cues,...variant13Cues,...bigBangCues])].filter(id=>id>=0);
const classByCharacter=new Map([[9,1],[35,24],[17,4],[37,26],[71,35],[16,3],[19,5],[38,27],[70,34],[20,6],[73,9],[76,12]]);
type Source={variant:number;characterType:number};
type ActorLease={actor:NativePoolActor;generation:number};
type CameraEvent={resource:NativeEventDataResource;timeline:NativeEventTimeline};
type Bindings<T>={
 eventCamera:NativeEventCamera;pool:NativeActorPool<T>;placement:NativeActorPlacement;
 creation:NativePlayerCreation<T>;preload:NativeCharacterPreloader;motion:NativeModelMotion;
 characters:Uint8Array;tables:NativeSceneTables;readEvent:(path:string)=>Promise<Uint8Array>;
 work22:()=>number;cue:(id:number)=>void;effect:(id:number,actor:NativePoolActor,bone:number,clock:NativeWorldClock,heading:number)=>NativeEmitterHandle|undefined;
 boss2ArmourPresent?:(attacker:NativePoolActor)=>boolean;
 rescueVoice?:()=>void;
};

/** 04DC90/04C340 keep their own actor leases on the common pool. 04F930
 * and 04F4B0 visit only the camera tasks of the selected authored EV. */
export class NativeDeathCinematic<T>{
 private leases:ActorLease[]=[];
 private cameraEvents:CameraEvent[]=[];
 private preparing?:Promise<void>;
 private retiring?:Promise<void>;
 private ending?:Promise<void>;
 private failure?:{cause:unknown};
 private staged=false;
 private playing=false;
 private closed=false;
 private player?:NativePoolActor;
 private variant=-1;
 private waitingForRescue=false;
 private rescueOutcome=false;
 private actors:NativePoolActor[]=[];
 private attachment?:NativePoolActor;
 private emitters:NativeEmitterHandle[]=[];
 private readonly bytes:DataView;
 private readonly bindings:Bindings<T>;
 constructor(bindings:Bindings<T>){
  this.bindings=bindings;
  const {characters}=bindings;
  this.bytes=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
 }
 get ready(){
  if(this.failure)throw Error('Native 04DC90 death scene preparation failed',{cause:this.failure.cause});
  return this.staged&&!this.closed;
 }
 get active(){return this.playing;}
 async settled(){await this.preparing;await this.ending;await this.retiring;}
 private save(actor:NativePoolActor){this.leases.push({actor,generation:actor.allocationGeneration});return actor;}
 private banks(id:number){return this.bytes.getInt16(Number(this.bytes.getBigUint64(24,true))+id*72+26,true);}
 prepare(source:Source,companionOnAlternatePath:boolean){
  const events=NATIVE_DEATH_EVENT_PAIRS[source.variant];
  if(!NATIVE_DEATH_RUNTIME_VARIANTS.some(variant=>variant===source.variant))throw Error('Native 04DC90 death scene variant unavailable');
  if(this.preparing||this.staged||this.retiring)throw Error('Native 04DC90 death scene already owns resources');
  if(!NATIVE_DEATH_CHARACTERS.some(id=>id===source.characterType))throw Error('Native 04DC90 death character unsupported');
  this.closed=false;this.failure=undefined;
  this.waitingForRescue=companionOnAlternatePath;this.rescueOutcome=false;
  const b=this.bindings,bits=b.work22(),playerBank=bits&1?5:bits&2?8:1;
  const ids=[1,4,source.characterType],banks=[playerBank,this.banks(4),this.banks(source.characterType)];
  this.preparing=(async()=>{
   try{
    for(let i=0;i<ids.length;i++){
     await b.preload.prepare(ids[i]);
     if(this.closed)return;
     await b.preload.prepareMotionSet(banks[i]);
     if(this.closed)return;
    }
    await b.pool.resources.ensureEventModel(NATIVE_DEATH_ATTACHMENT);
    if(this.closed)return;
    if(source.variant===13){
     await b.preload.prepare(NATIVE_DEATH_VARIANT_13.character);
     if(this.closed)return;
     for(const [id] of NATIVE_DEATH_VARIANT_13.attachments){
      await b.pool.resources.ensureEventModel(id);
      if(this.closed)return;
     }
    }
    const {attachment,rampage,boss2Launch,boss2Impact}=NATIVE_DEATH_EFFECTS;
    const effects=source.variant===8?[attachment,rampage]:source.variant===10?[attachment,boss2Launch,boss2Impact]:[attachment];
    for(const effect of effects){
     if(!b.pool.resources.effects.has(effect))await b.pool.resources.effect(effect);
     if(this.closed)return;
    }
    if(this.closed)return;
    for(const event of events){
     const resource=await loadNativeEventResource(b.tables,event,b.readEvent,null);
     try{
      if(this.closed)return;
      await resource.prepare();
      if(this.closed)return;
      const timeline=nativeCinematicCameraTimeline(resource);
      this.cameraEvents.push({resource,timeline});
     }finally{if(!this.cameraEvents.some(event=>event.resource===resource))await resource.dispose();}
    }
    this.staged=true;
   }catch(cause){
    if(!this.closed)this.failure={cause};
    await this.releaseEvents();
   }
  })().finally(()=>{this.preparing=undefined;});
 }
 start(source:Source,clock:NativeWorldClock,frame:number,attacker:NativePoolActor|null=null){
  if(!this.ready||this.playing||!this.cameraEvents.length)throw Error('Native 04DC90 departure before death resources prepared');
  const b=this.bindings,bits=b.work22(),playerBank=bits&1?5:bits&2?8:1;
  const ids=[1,4,source.characterType],banks=[playerBank,this.banks(4),this.banks(source.characterType)];
  const bigBang=source.variant===14;
  const clip=bigBang?33:nativeEnemyMotionClip(classByCharacter.get(source.characterType)??0,source.variant<6&&(source.variant&1)?71:69,false);
  this.variant=source.variant;
  try{
   this.actors=ids.map((id,i)=>{
    const actor=b.creation.createResidentCharacter(id);
    if(actor)this.save(actor);
    if(!actor?.model||!actor.physics)throw Error('Native 04DC90 death actor allocation failed for '+id);
    b.pool.releaseBody(actor.physics);actor.physics=null;
    b.placement.place(actor,[0,0,i===1?800:500],0);
    actor.model.flags=(actor.model.flags|0x40)&~2;
    for(const child of actor.attachments)if(child?.model)child.model.flags|=0x40;
    bindNativePlayerMotionBanks(b.pool,actor,b.characters,banks[i]);
    const idClip=i===2?clip:i===0?playerClips[source.variant]:86;
    const channel=actor.model.channels[0];
    if(!channel||!b.motion.findClip(actor.model,idClip))throw Error('Native 04DC90 death motion missing '+id+'/'+idClip);
    requestNativePlayerMotion(actor,idClip,0,false,true,b.motion);
    for(const part of [actor,...actor.attachments.slice(0,2)])if(part?.model)b.motion.update(part.model,clock);
    channel.flags|=0x20;
    if(i===1)channel.speed=0;
    if(i===0&&bits&2){const m=actor.attachments[2]?.model;if(m){m.float(120,0);m.float(124,0);}}
    if(i===0&&bits&8){const m=actor.attachments[3]?.model;if(m){m.float(120,0);m.float(124,0);}}
    if(i===2){
     if(source.characterType===9||source.characterType===35){const part=actor.attachments[1];if(part)requestNativeActorMotion(part,0);}
     if([17,37,71].includes(source.characterType)){
      const part=actor.attachments[2];
      if(part){b.pool.lifecycle.release(part);actor.attachments[2]=null;}
     }
    }
    return actor;
   });
   // 04F5B0 reads the live controller before removing the duplicate's armour.
   if(source.variant===10){
    if(!attacker||!b.boss2ArmourPresent)throw Error('Native 04F5B0 class 9 attacker controller unavailable');
    if(!b.boss2ArmourPresent(attacker))b.creation.releaseAttachment(this.actors[2],0);
   }
   if(source.variant===13)this.attachVariant13(this.actors[2]);
   this.player=this.actors[0];
   const companion=this.actors[1].model!;
   this.attachment=b.pool.allocate(NATIVE_DEATH_ATTACHMENT,1)??undefined;
   if(this.attachment)this.save(this.attachment);
   if(!this.attachment?.model)throw Error('Native 04DC90 companion attachment unavailable');
   this.attachment.model.parent=companion;
   this.attachment.model.word(224,34);
   this.attachment.model.position.fill(0);
   this.cameraEvents[0].timeline.start(0,frame,false);
   this.playing=true;
   if(!this.waitingForRescue)b.cue(788);
   this.motionCues(clock);
  }catch(error){this.dispose();throw error;}
 }
 /** 04F736–04F91A attaches the extra character to the attacker's accessory,
  * then binds the other two model actors to the attacker's own bones. */
 private attachVariant13(attacker:NativePoolActor){
  const b=this.bindings,{character,attachments}=NATIVE_DEATH_VARIANT_13;
  const extra=b.creation.createResidentCharacter(character);
  if(extra){
   this.save(extra);
   const model=extra.model!;
   if(extra.physics){b.pool.releaseBody(extra.physics);extra.physics=null;}
   for(const part of [extra,...extra.attachments])if(part?.model)part.model.flags|=0x40;
   if(extra.attachments[2])extra.attachments[2].stageFlags|=2;
   bindNativePlayerMotionBanks(b.pool,extra,b.characters,this.banks(character));
   if(!b.motion.findClip(model,150))throw Error('Native 04F5B0 attachment motion missing 197/150');
   requestNativePlayerMotion(extra,150,0,true,true,b.motion);
   const parent=attacker.attachments[2]?.model;
   model.position.fill(0);
   if(parent){model.parent=parent;model.word(224,2);}
  }
  for(const [id,bone] of attachments){
   const part=b.pool.allocate(id,1);
   if(!part)continue;
   this.save(part);
   const model=part.model!;
   model.parent=attacker.model;model.word(224,bone);model.position.fill(0);
   model.flags|=0x40;model.dword(248,model.u32(248)|0x80040000);
  }
 }
 advance(clock:NativeWorldClock,frame:number){
  if(!this.playing)throw Error('Native 04C340 death scene is not running');
  const camera=this.cameraEvents[Number(this.rescueOutcome)];
  camera.timeline.update(clock.integerDelta,frame);
  camera.resource.runtime.publishCamera(this.bindings.eventCamera,500);
  const b=this.bindings,player=this.player,channel=player?.model?.channels[0];
  if(player&&channel&&(channel.flags&1)&&!this.waitingForRescue&&!this.rescueOutcome){
   b.creation.releaseAttachments(player);b.pool.lifecycle.release(player);
   this.leases=this.leases.filter(lease=>lease.actor!==player);
   this.player=undefined;
  }
  const enemy=this.actors[2],attacker=enemy.model?.channels[0];
  if(!attacker)throw Error('Native 04C340 death actor lost its primary channel');
  if(this.variant===8&&(attacker.flags&4)&&(attacker.commands&0x80000000))
   this.startEffect(NATIVE_DEATH_EFFECTS.rampage,enemy,25,clock);
  if(this.variant===10&&(attacker.flags&4)){
   if(attacker.commands&0x40000000){
    this.startEffect(NATIVE_DEATH_EFFECTS.boss2Launch,enemy,27,clock);
    this.startEffect(NATIVE_DEATH_EFFECTS.boss2Launch,enemy,54,clock);
   }
   if(attacker.commands&0x80000000)this.startEffect(NATIVE_DEATH_EFFECTS.boss2Impact,enemy,0,clock);
  }
  this.motionCues(clock);
  if(this.waitingForRescue){
   if(!channel)throw Error('Native 04C490 rescue player channel missing');
   if(!(channel.flags&4)||!(channel.commands&0x2000000))return false;
   for(const a of this.actors)a.model!.channels[0]!.speed=0;
   return true;
  }
  if(this.rescueOutcome){
   const companion=this.actors[1].model!.channels[0]!;
   if((companion.flags&4)&&(companion.commands&0x1000))b.rescueVoice?.();
   if(!channel)throw Error('Native 04C6A0 rescue player channel missing');
   return !!((channel.flags&1)||((channel.flags&4)&&(channel.commands&0x1000000)));
  }
  return !!((attacker.flags&1)||((attacker.flags&4)&&(attacker.commands&0x1000000)));
 }
 /** 04E4E0 resumes the original death finish on failure and selects EV #2
  * with the authored follow-up clips on a successful rescue. */
 resolveRescue(grade:0|1|2,frame:number){
  if(!this.playing||!this.waitingForRescue)throw Error('Native 04E4E0 has no active rescue scene');
  this.waitingForRescue=false;
  this.rescueOutcome=!!grade;
  const b=this.bindings,[player,companion,enemy]=this.actors;
  if(this.rescueOutcome){
   const kind=classByCharacter.get(enemy.characterId)??0;
   const bigBang=this.variant===14;
   const clip=bigBang?34:nativeEnemyMotionClip(kind,this.variant<6&&(this.variant&1)?72:70,false);
   const motions=[rescuedPlayerClips[this.variant],86,clip];
   for(const [i,actor] of this.actors.entries()){
    if(!b.motion.findClip(actor.model!,motions[i]))throw Error('Native 04C6A0 missing rescue motion '+motions[i]);
    requestNativePlayerMotion(actor,motions[i],0,true,false,b.motion);
    actor.model!.channels[0]!.speed=32;
   }
   companion.model!.flags|=0x10;
   b.placement.place(companion,[0,0,500],0);
  }else{
   player.model!.channels[0]!.speed=32;enemy.model!.channels[0]!.speed=32;
   b.cue(788);
  }
  const camera=this.cameraEvents[Number(this.rescueOutcome)];
  camera.timeline=nativeCinematicCameraTimeline(camera.resource);
  camera.timeline.start(0,frame,false);
 }
 endPlayback(){
  this.playing=false;
  this.ending=this.releaseEvents();
 }
 finishFade(){this.bindings.cue(789);}
 private motionCues(clock:NativeWorldClock){
  const b=this.bindings;
  const attacker=this.variant===14?bigBangCues:this.variant===13?variant13Cues:this.variant===10?boss2Cues:attackerCues[this.variant];
  const markerCues=[heroCues,companionCues,attacker];
  for(let i=0;i<markerCues.length;i++){
   const actor=i===0?this.player:this.actors[i],channel=actor?.model?.channels[0];
   if(!channel||!(channel.flags&4))continue;
   markerCues[i].forEach((id,index)=>{
    if(id<0||!(channel.commands&(256<<index)))return;
    b.cue(id);
    if(id===1124&&this.attachment)this.startEffect(NATIVE_DEATH_EFFECTS.attachment,this.attachment,2,clock,0);
   });
  }
 }
 private startEffect(id:number,actor:NativePoolActor,bone:number,clock:NativeWorldClock,heading=actor.model?.heading??0){
  const emitter=this.bindings.effect(id,actor,bone,clock,heading);
  if(emitter)this.emitters.push(emitter);
 }
 private async releaseEvents(){
  const events=this.cameraEvents.splice(0);
  await Promise.all(events.map(event=>event.resource.dispose()));
 }
 dispose(){
  if(this.retiring)return;
  this.closed=true;this.playing=false;this.staged=false;this.failure=undefined;this.actors=[];this.player=undefined;this.attachment=undefined;
  for(const emitter of this.emitters.splice(0))emitter.stop();
  const b=this.bindings;
  for(const {actor,generation} of this.leases.splice(0).reverse()){
   if(!b.pool.lifecycle.owns(actor)||actor.allocationGeneration!==generation)continue;
   b.creation.releaseAttachments(actor);b.pool.lifecycle.release(actor);
  }
  this.retiring=(async()=>{try{await this.preparing;await this.ending;await this.releaseEvents();}finally{this.ending=undefined;this.retiring=undefined;}})();
 }
}
