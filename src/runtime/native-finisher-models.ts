import type {NativeActorPool,NativePoolActor} from './native-actor-pool.ts';
import type {NativeFinisherPlan} from './native-finisher-selection.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeRandom} from './native-random.ts';
import {requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';

export const NATIVE_FINISHER_MOTIONS=[39,40,41] as const;
const tableauModels=[123,125,127,124,126,128] as const; // 048DD0 chooses the PCHR model by style.
const doorModels=[129,130,131] as const;
export const NATIVE_FINISHER_MODELS=[...tableauModels,...doorModels];
const targetSkins=new Map<number,readonly [string,number]>([
 [6,['ck_en00.btx',0]],[9,['ck_en01.btx',0]],[11,['ck_en02.btx',0]],[16,['ck_en03.btx',0]],
 [17,['ck_en04.btx',0]],[19,['ck_en05.btx',1]],[20,['ck_en06.btx',0]],[21,['ck_en07.btx',0]],
 [34,['ck_en00_metal.btx',0]],[35,['ck_en01_metal.btx',0]],[36,['ck_en02_metal.btx',0]],
 [37,['ck_en04_metal.btx',0]],[38,['ck_en05_metal.btx',1]],[39,['ck_en07_metal.btx',0]],
 [72,['ck_ENB00.btx',2]],[73,['ck_ENB01.btx',2]],[74,['ck_ENB02.btx',2]],
 [75,['ck_ENB03.btx',2]],[76,['ck_ENB04.btx',2]],
 [77,['ck_kks002.btx',0]],[78,['ck_kks002_d1.btx',0]],[79,['ck_kks002_d2.btx',0]],
]);
const bossSkins=['ck_ENB05.btx','ck_ENB05_02.btx','ck_ENB05_03.btx','ck_ENB05_04.btx','ck_ENB05_01.btx'];
const wigSkins=Array.from({length:5},(_,i)=>'ck_wig0'+(i+1)+'.btx');
export const NATIVE_FINISHER_MODEL_TEXTURES=[...[...targetSkins.values()].map(([file])=>file),...bossSkins,...wigSkins];
type Lease={actor:NativePoolActor;generation:number};
type TextureLease={slot:number;release:()=>void};
type TableauPart={texture:TextureLease;variant:number};
type PreparedTableau={plan:NativeFinisherPlan;parts:(TableauPart|null)[];wigs:TextureLease[];release:()=>void};

/** 04A5C0 allocates separate, non-physical cutscene models in the shared actor
 * pool. The existing world advances their motion and pose exactly once. */
export class NativeFinisherModels<T> {
 private readonly pool:NativeActorPool<T>;
 private readonly factory:Pick<NativePlayerCreation<T>,'createResidentCharacter'|'releaseAttachments'>;
 private readonly motion:NativeModelMotion;
 private readonly pose:NativeModelPose;
 private readonly random:NativeRandom;
 private readonly bossPhase:()=>number;
 private body?:Lease;
 private tableau?:Lease;
 private doors:Lease[]=[];
 constructor(pool:NativeActorPool<T>,factory:NativeFinisherModels<T>['factory'],motion:NativeModelMotion,
  pose:NativeModelPose,random:NativeRandom,bossPhase:()=>number){
  this.pool=pool;this.factory=factory;this.motion=motion;this.pose=pose;this.random=random;this.bossPhase=bossPhase;
 }
 async prepare(plan:NativeFinisherPlan,live:()=>boolean){
  const {style,previewTypes}=plan;
  const id=this.modelId(style),resources=this.pool.resources;
  const retire:(()=>void)[]=[];
  const release=()=>{for(const dispose of retire.splice(0).reverse())dispose();};
  const load=async(file:string)=>{
   const texture=await resources.leaseTexture(file);
   retire.push(texture.release);
   return texture;
  };
  try{
   for(const motionId of NATIVE_FINISHER_MOTIONS){
    if(!live()){release();return;}
    retire.push(await resources.leaseMotion(motionId));
   }
   for(const modelId of style===5?[id,...doorModels]:[id]){
    if(!live()){release();return;}
    retire.push(await resources.leaseModel(modelId));
   }
   const parts:(TableauPart|null)[]=[],wigs:TextureLease[]=[];
   for(const [slot,type] of previewTypes.entries()){
    if(!live()){release();return;}
    const [file,variant]=type===81?[bossSkins[this.bossPhase()]??bossSkins[0],2] as const:
     targetSkins.get(type)??targetSkins.get(6)!;
    parts.push(!type||slot>0&&variant===2?null:{texture:await load(file),variant});
   }
   if(style===4)for(const file of wigSkins){if(!live()){release();return;}wigs.push(await load(file));}
   if(!live()){release();return;}
   return {plan,parts,wigs,release};
  }catch(error){release();throw error;}
 }
 private modelId(style:number){
  const id=tableauModels[style];
  if(id===undefined)throw Error('Native 04A5C0 invalid finisher style');
  return id;
 }
 private lease(actor:NativePoolActor|null){
  if(!actor)throw Error('Native 04A5C0 finisher actor pool exhausted');
  return {actor,generation:actor.allocationGeneration};
 }
 private current(lease:Lease){
  const {actor,generation}=lease;
  return actor.allocationGeneration===generation&&this.pool.lifecycle.owns(actor);
 }
 private addProp(id:number){
  const lease=this.lease(this.pool.allocate(id,1)),actor=lease.actor,model=actor.model!,channel=model.channels[0];
  model.position[0]=0;model.position[1]=0;model.position[2]=500;
  model.flags|=0x50;
  if(!channel||!this.motion.findClip(model,0)){
   this.pool.lifecycle.release(actor);
   throw Error('Native 04A5C0 authored prop clip unavailable');
  }
  requestNativeActorMotion(actor,0);channel.flags|=0x20;
  return lease;
 }
 open(prepared:PreparedTableau){
  const {plan:{style},parts,wigs}=prepared;
  const id=this.modelId(style);
  if(this.body||this.tableau)throw Error('Native 04A5C0 finisher models already owned');
  try{
   this.body=this.lease(this.factory.createResidentCharacter(5));
   const {actor}=this.body,model=actor.model!,body=actor.physics!;
   this.pool.releaseBody(body);actor.physics=null;
   model.position[0]=0;model.position[1]=0;model.position[2]=500;
   model.flags=(model.flags|0x40)&~2;
   this.pool.bindMotion(actor,NATIVE_FINISHER_MOTIONS[0]);
   for(const [i,child] of actor.attachments.slice(0,2).entries())if(child)this.pool.bindMotion(child,NATIVE_FINISHER_MOTIONS[i+1]);
   if(!this.motion.findClip(model,style))throw Error('Native 04A5C0 authored finisher clip unavailable');
   requestNativePlayerMotion(actor,style,0,true,true,this.motion);
   this.tableau=this.addProp(id);
   const tableau=this.tableau.actor.model!;
   tableau.flags&=~2;
   for(let slot=0;slot<5;slot++){
    const entry=parts[slot];
    if(entry)tableau.word(146+2*slot,entry.texture.slot);
    // A zero recipe or an oversized enemy in a secondary slot keeps the
    // authored setup. Unused slots take the explicit 04ABE8 branch.
    if(entry===null)continue;
    for(let variant=0;variant<(slot===0?3:2);variant++)
     this.pose.setPartMotionEnabled(tableau,5000+10*slot+variant,entry?.variant===variant,this.motion);
    this.pose.setPartMotionEnabled(tableau,6000+slot,!!entry,this.motion);
   }
   if(wigs.length){
    const selected=this.random.inclusive(0,wigs.length-1);
    tableau.word(156,wigs[selected].slot);
    for(const [i,texture] of wigs.entries())if(i!==selected)texture.release();
   }
   if(style===5)for(const id of doorModels)this.doors.push(this.addProp(id));
  }catch(error){this.close();throw error;}
 }
 /** 04A080 tests the tableau channel's completion after marker playback. */
 sample(){
  if(!this.body||!this.tableau||!this.current(this.body)||!this.current(this.tableau))
   throw Error('Native 04A080 finisher model lease unavailable');
  const model=this.body.actor.model!,player=model.channels[0]!,target=this.tableau.actor.model!.channels[0]!;
  return {model,player,target,finished:!!(target.flags&1)};
 }
 close(){
  const body=this.body,tableau=this.tableau,doors=this.doors;
  this.body=this.tableau=undefined;this.doors=[];
  if(body&&this.current(body)){
   this.factory.releaseAttachments(body.actor);
   this.pool.lifecycle.release(body.actor);
  }
  for(const lease of [tableau,...doors])if(lease&&this.current(lease))this.pool.lifecycle.release(lease.actor);
 }
}
