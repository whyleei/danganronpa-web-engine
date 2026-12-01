import type {NativeEventManager} from './native-event-tasks.ts';
import type {LinHost,LinMachine} from './lin-machine.ts';import type {NativeScriptContexts} from './native-script-context.ts';import {nativeScanLin,type NativeLinScanState} from './native-lin-scan.ts';import type {NativeSceneTables,Placement} from './scene-data.ts';
import {readLinArgumentBlock,type LinInstruction} from '../formats/lin.ts';
import {loadNativeEventResource,NativeEventDataResource} from './native-event-resource.ts';import {registerNativeEventCallbacks} from './native-event-callbacks.ts';import {spawnNativeEventCharactersAsync,type NativeCharacterSpawn,type NativeAsyncCharacterSpawn} from './native-event-tasks.ts';
import type {NativeCharacterResources} from './native-character-preload.ts';
import type {NativeWorldActor} from './native-world-state.ts';
import {NativePoolActor} from './native-actor-pool.ts';
type ObjectPlacementOwner={create:(placement:Placement,modelId:number,motionId:number|null)=>NativeWorldActor|null;release:(actor:NativeWorldActor)=>void;motion:(actor:NativeWorldActor,clip:number)=>void;sequence?:(actor:NativeWorldActor,clips:Int32Array)=>void};
const word=(p:Uint8Array,i=0)=>(p[i]<<8)|p[i+1];
/** One resource owner for dispatcher and A5590. No independent EV Map.
 * Async dispatch scheduling remains the caller's barrier; prepass awaits it. */
export class NativeContextCommands {
 private pending?:{offset:number;ready:boolean;failed:boolean;error?:unknown};private task?:Promise<void>;
 private playerOwner?:{execute:(ids:readonly[number,number,number])=>Promise<void>};
 private objectResources?:Pick<NativeCharacterResources<unknown>,'models'|'motions'|'model'|'motion'>;
 private objectPlacement?:ObjectPlacementOwner;
 private particleResources?:Pick<NativeCharacterResources<unknown>,'effects'|'effect'|'effectId'>;
 bindPlayer(owner:{execute:(ids:readonly[number,number,number])=>Promise<void>}){if(this.playerOwner)throw Error('Native player command owner already bound');this.playerOwner=owner;}
 bindObjectResources(owner:NonNullable<NativeContextCommands['objectResources']>){if(this.objectResources)throw Error('Native object resources already bound');this.objectResources=owner;}
 bindObjectPlacement(owner:ObjectPlacementOwner){if(this.objectPlacement)throw Error('Native object placement already bound');this.objectPlacement=owner;}
 bindParticleResources(owner:NonNullable<NativeContextCommands['particleResources']>){if(this.particleResources)throw Error('Native particle resources already bound');this.particleResources=owner;}
 readonly contexts:NativeScriptContexts;private tables:NativeSceneTables;private scan:NativeLinScanState;private load:(path:string)=>Promise<Uint8Array>;private actors:NativeCharacterSpawn|NativeAsyncCharacterSpawn;private manager:NativeEventManager;
 constructor(contexts:NativeScriptContexts,tables:NativeSceneTables,scan:NativeLinScanState,load:(path:string)=>Promise<Uint8Array>,actors:NativeCharacterSpawn|NativeAsyncCharacterSpawn,manager:NativeEventManager){if(manager===undefined)throw Error('Native event manager owner required');this.manager=manager;this.contexts=contexts;this.tables=tables;this.scan=scan;this.load=load;this.actors=actors;}
 async event(id:number){await this.contexts.loadEvent(id,n=>loadNativeEventResource(this.tables,n,this.load,this.manager,this.contexts.eventScripts),e=>{registerNativeEventCallbacks(this.contexts,e,e.resource as NativeEventDataResource,this.scan);});}
 async characters(id:number,group:number,recordId=0){const slot=this.contexts.events.find(e=>e.id===id);if(!slot||!(slot.resource instanceof NativeEventDataResource)||slot.flags&255)throw Error('Native character EV runtime task owner unavailable');await spawnNativeEventCharactersAsync(slot.resource.runtime,id,group,recordId,this.actors);}
 /** A5590 → A0750 → 06C850 → 06AFE0. Resource prepass selects the shared
  * PTCL64 rows and returns before publishing an emitter into the world. */
 private async preloadParticles(c:LinInstruction){
  const owner=this.particleResources,p=c.operands;
  if(!owner||!(this.contexts.globals.world.flags&0x100000))throw Error('Native 06AFE0 particle prepass owner unavailable');
  if(word(p,4)>0)throw Error('Native 06BE90 placed particle stop unavailable');
  const eventId=word(p),group=word(p,2),resource=this.contexts.events.find(e=>e.id===eventId)?.resource;
  if(!(resource instanceof NativeEventDataResource))throw Error('Native 06C850 particle event owner unavailable');
  for(const row of resource.placements){
   if(row.type!=='particle'||!row.name)continue;
   const task=resource.runtime.tasks[row.chunk];
   if(!task?.active||task.type!==39)throw Error('Native POST_PTC task unavailable');
   if(group>0&&task.group!==group)continue;
   const id=owner.effectId(row.name);
   if(id===null||owner.effects.has(id))continue;
   await owner.effect(id);
   if(!task.active)throw Error('Native particle task disposed during preparation');
  }
 }
 private *objectRecords(id:number,group:number){
  const resource=this.contexts.events.find(e=>e.id===id)?.resource;
  if(!(resource instanceof NativeEventDataResource))throw Error('Native06C720 object event owner unavailable');
  for(const task of resource.runtime.tasks){
   if(!task.active||task.type!==38||(id>0&&id!==task.eventId)||(group>0&&group!==task.group))continue;
   const count=task.records.length<<24>>24;
   const placements=resource.placements.filter(p=>p.chunk===task.chunk);
   if(placements.length!==task.records.length)throw Error('Native POST_OBJ placement table mismatch');
   for(let i=0;i<count;i++){
    const placement=placements[i];
    if(placement.data!==task.records[i]||placement.type!=='object')throw Error('Native POST_OBJ placement record mismatch');
    if(!placement.data[2560])continue;
    if(!task.active)throw Error('Native object task disposed during preparation');
    const model=this.tables.modelByName(placement.name),motion=this.tables.objectMotion(placement);
    yield {task,index:i,placement,model,motion};
   }
  }
 }
 /** A5590 → 09E120 → 06C720/06EA50. In world 0x100000, BA520
  * loads PCHR data without allocating an actor or publishing a task handle. */
 async preloadObjects(id:number,group:number){
  const owner=this.objectResources;
  if(!owner||!(this.contexts.globals.world.flags&0x100000))throw Error('Native06EA50 object prepass owner unavailable');
  for(const {task,model,motion} of this.objectRecords(id,group)){
    if(!owner.models.has(model.id)){
     await owner.model(model.id);
     if(!task.active)throw Error('Native object task disposed during preparation');
     if(model.id===391&&!owner.models.has(419))await owner.model(419);
    }
    if(!task.active)throw Error('Native object task disposed during preparation');
    if(motion&&!owner.motions.has(motion.id))await owner.motion(motion.id);
    if(!task.active)throw Error('Native object task disposed during preparation');
  }
 }
 private async placeObjects(id:number,group:number){
  if(this.contexts.globals.world.flags&0x100000)return this.preloadObjects(id,group);
  const owner=this.objectPlacement;
  if(!owner)throw Error('Native06EA50 object placement owner unavailable');
  const created:{actor:NativeWorldActor;handles:(NativeWorldActor|null)[];serials:Uint16Array;index:number;previous:NativeWorldActor|null;previousSerial:number}[]=[];
  try{
   for(const {task,index,placement,model,motion} of this.objectRecords(id,group)){
    const handles=task.actors,serials=task.objectSerials;
    if(!handles||!serials)throw Error('Native06C7F0 object task handles unavailable');
    const actor=owner.create(placement,model.id,motion?.id??null);
    if(!actor)continue;
    created.push({actor,handles,serials,index,previous:handles[index],previousSerial:serials[index]});
    handles[index]=actor;
    serials[index]=actor.serial??0;
   }
  }catch(error){
   for(const {actor,handles,index,previous,serials,previousSerial} of created.reverse()){
    handles[index]=previous;serials[index]=previousSerial;owner.release(actor);
   }
   throw error;
  }
 }
 /** 701E/09E1F0 selects the first matching task and asks BC740 to replace
  * channel 0's clip. A missing native actor handle has no effect. */
 private objectActor(eventId:number,group:number,id:number){
  const resource=this.contexts.events.find(e=>e.id===eventId)?.resource;
  if(!(resource instanceof NativeEventDataResource))throw Error('Native06C330 object motion event unavailable');
  const task=resource.runtime.tasks.find(t=>t.active&&t.type===38&&(eventId<=0||t.eventId===eventId)&&(group<=0||t.group===group));
  if(!task||id<=0)return;
  const count=task.records.length<<24>>24;
  for(let i=0;i<count;i++){
   const record=task.records[i];
   if((record[10]|record[11]<<8)!==id)continue;
   const actor=task.actors?.[i],serial=task.objectSerials?.[i];
   return actor&&serial&&actor.serial===serial?actor:undefined;
  }
 }
 /** B2A80 borrows the same POST_OBJ task handle as 701E. A6C90 starts
  * each clip on the actor callback and advances after channel bit 0. */
 private objectMotionSequence(c:LinInstruction,m:LinMachine){
  const actor=this.objectActor(word(c.operands,2),word(c.operands,4),word(c.operands,6));
  const start=this.objectPlacement?.sequence;
  if(!actor||!start)throw Error('Native B2A80/A6C90 live object motion sequence owner unavailable');
  const {jump,label}=readLinArgumentBlock(m.file,c);
  const clips=new Int32Array(8).fill(-1);
  for(let pc=jump.nextOffset;pc<label.offset;){
   const row=nativeScanLin(m.file,0x7039,pc,this.scan,label.offset);
   if(!row)break;
   const index=word(row.operands);
   if(index<clips.length)clips[index]=word(row.operands,2);
   pc=row.nextOffset;
  }
  start(actor,clips);
  return {yield:false,nextOffset:label.nextOffset};
 }
 get hasPendingCommand(){return !!this.pending;}
 get preparationPending(){return !!this.pending&&!this.pending.ready&&!this.pending.failed;}
 get preparationError(){return this.pending?.failed?(this.pending.error??Error('Native context preparation failed')):null;}
 async settled(){await this.task;}
 execute(c:Parameters<LinHost['execute']>[0],m?:LinMachine){
  if(this.pending){const p=this.pending;if(c.offset!==p.offset)throw Error('Native context command changed while pending');if(p.failed)throw p.error??Error('Native context resource preparation failed');if(!p.ready)return {yield:true,nextOffset:c.offset};this.pending=undefined;return {yield:c.opcode===0x7022};}
  if(c.opcode===0x701e){
   const owner=this.objectPlacement;
   if(!owner)throw Error('Native09E1F0 object motion owner unavailable');
   const p=c.operands,actor=this.objectActor(word(p),word(p,2),word(p,4));
   if(actor)owner.motion(actor,word(p,6));
   return {yield:false};
  }
  if(c.opcode===0x7031){
   const owner=this.objectPlacement,p=c.operands;
   if(!owner)throw Error('Native A0250 object lifecycle owner unavailable');
   const actor=this.objectActor(word(p),word(p,2),word(p,4));
   if(!actor)throw Error('Native A0250 object missing or stale');
   if(actor.flags8&0x400){
    if(!(actor instanceof NativePoolActor)||actor.workView.getBigUint64(0,true))
     throw Error('Native A0250 object emitter release owner unavailable');
   }
   owner.release(actor);
   return {yield:true};
  }
  if(c.opcode===0x7030&&word(c.operands)===0x2c){
   if(!m)throw Error('Native B2A80 LIN owner unavailable');
   return this.objectMotionSequence(c,m);
  }
  if(c.opcode===0x7026&&!this.playerOwner)throw Error('Native A7AF0 normal player allocation/placement owner unavailable');if(![0x701d,0x7022,0x7026,0x7027].includes(c.opcode))return undefined;
  const p={offset:c.offset,ready:false,failed:false,error:undefined as unknown};this.pending=p;
  const eventId=c.operands[0]*256+c.operands[1];
  const execution=c.opcode===0x701d?this.placeObjects(eventId,c.operands[2]*256+c.operands[3]):c.opcode===0x7022?this.event(eventId):c.opcode===0x7026?this.playerOwner!.execute([eventId,c.operands[2]*256+c.operands[3],c.operands[4]*256+c.operands[5]]):this.characters(eventId,c.operands[2]);
  this.task=execution.then(()=>{p.ready=true;},error=>{p.failed=true;p.error=error;});return {yield:true,nextOffset:c.offset};
 }
 readonly prepassHandlers=new Map<number,(c:Parameters<LinHost['execute']>[0])=>Promise<void>|void>([[0x7022,c=>this.event(c.operands[0]*256+c.operands[1])],[0x7027,c=>this.characters(c.operands[0]*256+c.operands[1],c.operands[2])],[0x701d,c=>this.placeObjects(c.operands[0]*256+c.operands[1],c.operands[2]*256+c.operands[3])],[0x703c,c=>this.preloadParticles(c)]]);
}


