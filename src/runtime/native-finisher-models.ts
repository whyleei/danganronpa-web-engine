import type {NativeActorPool,NativePoolActor} from './native-actor-pool.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import {requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';

export const NATIVE_FINISHER_MOTIONS=[39,40,41] as const;
const tableauModels=[123,125,127,124,126,128] as const; // 048DD0 chooses the PCHR model by style.
const doorModels=[129,130,131] as const;
export const NATIVE_FINISHER_MODELS=[...tableauModels,...doorModels];
type Lease={actor:NativePoolActor;generation:number};

/** 04A5C0 allocates separate, non-physical cutscene models in the shared actor
 * pool. The existing world advances their motion and pose exactly once. */
export class NativeFinisherModels<T> {
 private readonly pool:NativeActorPool<T>;
 private readonly factory:Pick<NativePlayerCreation<T>,'createResidentCharacter'|'releaseAttachments'>;
 private readonly preparePlayer:()=>Promise<void>;
 private readonly motion:NativeModelMotion;
 private body?:Lease;
 private tableau?:Lease;
 private doors:Lease[]=[];
 constructor(pool:NativeActorPool<T>,factory:NativeFinisherModels<T>['factory'],preparePlayer:()=>Promise<void>,motion:NativeModelMotion){
  this.pool=pool;this.factory=factory;this.preparePlayer=preparePlayer;this.motion=motion;
 }
 async prepare(style:number){
  const id=this.modelId(style),resources=this.pool.resources;
  await this.preparePlayer();
  for(const id of NATIVE_FINISHER_MOTIONS)if(!resources.motions.has(id))await resources.motion(id);
  await resources.ensureEventModel(id);
  if(style===5)for(const id of doorModels)await resources.ensureEventModel(id);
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
 open(style:number){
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
   this.tableau.actor.model!.flags&=~2;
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
