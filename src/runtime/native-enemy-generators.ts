import type {NativeEventDataResource} from './native-event-resource.ts';
import {spawnNativeEventCharacters} from './native-event-tasks.ts';
import {NativePoolActor} from './native-actor-pool.ts';
import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
import type {NativeWorldActor} from './native-world-state.ts';
import type {NativeRandom} from './native-random.ts';
import type {NativeScriptGlobals} from './native-script-globals.ts';
import {tagNativePlacedActor} from './native-character-spawn.ts';

type Create=()=>NativeWorldActor|null;
export type NativePreparedEnemyGroup={resource:NativeEventDataResource;group:number;creates:Map<Uint8Array,Create>};
export type NativeEnemyGeneratorBinding={owner:NativeEnemyGenerators;prepare:(record:Uint8Array,chunk:number)=>Promise<Create>;retire?:(actor:NativePoolActor)=>void};
export type NativeGeneratorOptions={limit:number;minimum:number;maximum:number;remaining:number};
type Lease={actor:NativePoolActor;serial:number;generation:number};
type Generator=NativePreparedEnemyGroup&NativeGeneratorOptions&{actors:(Lease|undefined)[];delay:number};
const scriptFlag=0x200000,slotCount=8,actorCount=16,f=Math.fround;

/** B14F0 / AB030 / 08D5E0 for LIN-owned generation, whose row cursor is zero.
 * The generators keep references only. POST_ENM and the common actor list are
 * still responsible for allocation, controller teardown, and world updates. */
export class NativeEnemyGenerators {
 private readonly slots:(Generator|undefined)[]=Array(slotCount).fill(undefined);
 private readonly globals:NativeScriptGlobals;
 private readonly random:NativeRandom;
 private readonly actors:NativeActorLifecycle;
 private readonly work:Int32Array;
 private readonly discard:(actor:NativeWorldActor)=>void;
 constructor(globals:NativeScriptGlobals,random:NativeRandom,actors:NativeActorLifecycle,work:Int32Array,discard:(actor:NativeWorldActor)=>void){
  this.globals=globals;this.random=random;this.actors=actors;this.work=work;this.discard=discard;
 }
 async prepare(resource:NativeEventDataResource,group:number,prepare:(record:Uint8Array,chunk:number)=>Promise<Create>):Promise<NativePreparedEnemyGroup>{
  const creates=new Map<Uint8Array,Create>();
  for(const task of resource.runtime.tasks){
   if(!task.active||task.type!==33||(group>0&&task.group!==group))continue;
   for(const record of task.records)if(record[2560])creates.set(record,await prepare(record,task.chunk));
  }
  if(!resource.ready)throw Error('Native B14F0 POST_ENM resource disposed during preparation');
  return {resource,group,creates};
 }
 /** The scripted guardian and repeated generators use the same resident
  * POST_ENM group allocation and controller rollback. */
 spawnPrepared(prepared:NativePreparedEnemyGroup){
  const {resource,group,creates}=prepared;
  if(!resource.ready)throw Error('Native POST_ENM prepared group lost its EV owner');
  const spawned=new Set<NativePoolActor>();
  try{
   spawnNativeEventCharacters(resource.runtime,resource.id,group,0,{
    create:record=>{
     const create=creates.get(record);
     if(!create)throw Error('Native 08D5E0 POST_ENM row preparation unavailable');
     const actor=create();
     if(!actor)return null;
     if(!(actor instanceof NativePoolActor)||!this.actors.owns(actor))throw Error('Native 08D5E0 requires a live pooled actor');
     spawned.add(actor);
     return actor;
    },tag:tagNativePlacedActor,
   });
   return spawned;
  }catch(error){
   for(const actor of spawned)this.discardPreparedActor(prepared,actor);
   throw error;
  }
 }
 /** 08D7FA–08D876 accepts one unoccupied candidate in record-ID order.
  * The last allocation skips the repeat flag and delay draw. */
 spawnReinforcement(prepared:NativePreparedEnemyGroup){
  const {resource,group}=prepared,spawned=this.spawnPrepared(prepared);
  let accepted:NativePoolActor|undefined;
  try{
   for(let id=1;id<100;id++){
    const actor=resource.runtime.placedEnemy(resource.id,group,id)?.actor;
    if(!(actor instanceof NativePoolActor)||!spawned.has(actor))continue;
    if(!this.occupied(actor)){accepted=actor;break;}
    this.discardPreparedActor(prepared,actor);spawned.delete(actor);
   }
   return accepted;
  }finally{
   for(const actor of spawned)if(actor!==accepted)this.discardPreparedActor(prepared,actor);
  }
 }
 private discardPreparedActor({resource,group}:NativePreparedEnemyGroup,actor:NativePoolActor){
  for(const task of resource.runtime.tasks){
   if(task.type!==33||group>0&&task.group!==group||!task.actors)continue;
   const index=task.actors.indexOf(actor);
   if(index>=0)task.actors[index]=null;
  }
  if(this.actors.owns(actor))this.discard(actor);
 }
 enable(prepared:NativePreparedEnemyGroup,options:NativeGeneratorOptions){
  const {resource,group}=prepared;
  if(!resource.ready)throw Error('Native B14F0 prepared event owner unavailable');
  const index=this.slots.findIndex(s=>!s||(s.resource.id===resource.id&&s.group===group));
  this.globals.scriptFlags=(this.globals.scriptFlags|scriptFlag)>>>0;
  if(index<0)return; // Native table overflow is logged and leaves the live slots intact.
  const delay=this.random.inclusive(options.minimum,options.maximum);
  this.slots[index]={...prepared,...options,delay,actors:Array(actorCount).fill(undefined)};
 }
 disable(eventId:number,group:number){
  for(let i=0;i<slotCount;i++){
   const slot=this.slots[i];
   if(slot?.resource.id===eventId&&slot.group===group)this.slots[i]=undefined;
  }
 }
 clear(){this.slots.fill(undefined);this.globals.scriptFlags=(this.globals.scriptFlags&~scriptFlag)>>>0;}
 advance(delta:number){
  if(!(this.globals.scriptFlags&scriptFlag))return;
  let count=0;
  for(const [i,slot] of this.slots.entries()){
   if(!slot)continue;
   if(!slot.resource.ready){this.slots[i]=undefined;continue;}
   count++;
   const live=this.countLive(slot);
   if(live>=slot.limit)continue;
   if(!slot.remaining){if(!live)this.slots[i]=undefined;continue;}
   if(slot.delay>0){slot.delay=Math.max(0,slot.delay-delta);continue;}
   this.spawn(slot);
  }
  this.work[29]=count;
  if(!count)this.globals.scriptFlags=(this.globals.scriptFlags&~scriptFlag)>>>0;
 }
 private countLive(slot:Generator){
  let live=0;
  for(const [i,ref] of slot.actors.entries()){
   if(ref&&this.actors.owns(ref.actor)&&ref.actor.i16(0)>0&&ref.actor.serial===ref.serial&&ref.actor.allocationGeneration===ref.generation)live++;
   else slot.actors[i]=undefined;
  }
  return live;
 }
 private spawn(slot:Generator){
  const {resource,group}=slot,spawned=this.spawnPrepared(slot);
  try{
   for(let id=1;id<100;id++){
    const at=slot.actors.indexOf(undefined);
    if(at<0)break;
    const found=resource.runtime.placedEnemy(resource.id,group,id)?.actor;
    if(!(found instanceof NativePoolActor)||!spawned.has(found))continue;
    spawned.delete(found);
    if(this.occupied(found)){this.discard(found);continue;}
    slot.actors[at]={actor:found,serial:found.serial,generation:found.allocationGeneration};
    if(slot.remaining>0&&!--slot.remaining)break;
    found.flags|=0x200;
    slot.delay=this.random.inclusive(slot.minimum,slot.maximum);
   }
  }catch(error){
   for(const actor of spawned)if(this.actors.owns(actor))this.discard(actor);
   throw error;
  }
 }
 /** BC960 measures XY distance but rejects bodies above the candidate's top.
  * The generator passes candidate halfX + .15 and player/enemy mask 5. */
 private occupied(actor:NativePoolActor){
  const body=actor.physics;
  if(!body)throw Error('Native BC960 spawn body unavailable');
  const distance=Math.min(256,f(body.halfX+f(.15))),top=f(body.groundHeight+body.height);
  for(const other of this.actors.ordered()){
   if(other===actor||!(other.flags&5)||!(other instanceof NativePoolActor)||!other.physics||other.physics.groundHeight>top)continue;
   const dx=f(body.position[0]-other.physics.position[0]),dy=f(body.position[1]-other.physics.position[1]);
   if(f(Math.sqrt(f(f(dx*dx)+f(dy*dy))))<distance)return true;
  }
  return false;
 }
}
