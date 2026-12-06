import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativeWorldActor,WorldPoint} from './native-world-state.ts';
import type {NativeEventPoint,SceneAnimationRecord} from './scene-data.ts';
import type {NativeEventSample} from './event-timeline.ts';
import {evaluateNativeEventCamera} from './native-event-animation.ts';
import {NativePoolActor,type NativeActorModel} from './native-actor-pool.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {EventSoundHandle} from './native-event-sound.ts';
export type NativeEventManager={eligible:(group:number,id:number)=>boolean}|null;
export type NativeEventTask={type:number;chunk:number;eventId:number;group:number;active:boolean;memory:Uint8Array;records:Uint8Array[];rectangles?:Uint8Array;actors:(NativeWorldActor|null)[]|null;objectSerials?:Uint16Array;enemyGenerations?:number[];particleEmitters?:(NativeEmitterHandle|null)[];eventParticle?:NativeEmitterHandle|null;particleAttachment?:{task:NativeEventTask;model:NativeActorModel;generation:number;part:number};eventSound?:EventSoundHandle;manager:NativeEventManager;phase:'initialized'|'disposed';current:Uint8Array|null;modelActor?:{actor:NativePoolActor;generation:number};parentGeneration?:number;boneOverride?:{index:number;part:number;record:Uint8Array;rotation:[number,number,number]}};
/** A timeline can reach its terminal sample after the actor pool reused a slot. */
export function liveNativeEventActor(task:NativeEventTask){
 const slot=task.modelActor;
 return slot?.actor.serial&&slot.generation===slot.actor.allocationGeneration?slot.actor:undefined;
}
/** 06E350/070380 publish a borrowed actor. Keep the allocation epoch so a
 * subsequently recycled JavaScript pool object cannot answer for that row. */
export function publishNativeEventEnemy(task:NativeEventTask,index:number,actor:NativeWorldActor){
 const handles=task.actors,generations=task.enemyGenerations;
 if(!handles||!generations)throw Error('Native POST_ENM actor table unavailable');
 const previous=handles[index],generation=generations[index];
 handles[index]=actor;
 generations[index]=actor instanceof NativePoolActor?actor.allocationGeneration:0;
 return ()=>{handles[index]=previous;generations[index]=generation;};
}
const types=new Map([['OBJTYP_DSOMAP',21],['OBJTYP_EVTCOLOR',22],['OBJTYP_DSOCHR',23],['OBJTYP_EVTMDL',24],['OBJTYP_EVTPTC',25],['OBJTYP_EVTSE',26],['OBJTYP_EVCAMPOS',27],['OBJTYP_EVCAMTRG',28],['OBJTYP_MSCRIPT',29],['OBJTYP_PLIST',30],['OBJTYP_RECT00',31],['OBJTYP_POST_PLY',32],['OBJTYP_POST_ENM',33],['OBJTYP_POST_WCM',34],['OBJTYP_POST_TBX',35],['OBJTYP_POST_OBJ',38],['OBJTYP_POST_PTC',39]]);
const eventColorAddresses=[0x802d68,0x802d64,0x802d78,0x802d7c,0x802d48,0x802d44];
type CameraSample=NonNullable<ReturnType<typeof evaluateNativeEventCamera>>;
/** Shared318670/070DF0 registry. Metadata only; no LIN or resource ownership. */
export class NativeEventScriptRegistry {
 readonly rows:{state:number;group:number;index:number;start:number;script:[number,number,number]}[]=[];readonly dispatchClock={lastScriptFrame:0};overflow=0;
 clear(){this.rows.length=0;this.overflow=0;}
 register(records:readonly Uint8Array[]){for(const [index,data]of records.entries()){if(this.rows.length>=160){this.overflow++;continue;}const v=new DataView(data.buffer,data.byteOffset,data.length),start=v.getInt16(0,true),row={state:1,group:v.getInt16(8,true),index,start,script:[v.getInt16(80,true),v.getInt16(82,true),v.getInt16(84,true)] as [number,number,number]};let p=this.rows.length;while(p>0&&start<=this.rows[p-1].start)p--;this.rows.splice(p,0,row);}}
 started(group:number,script:readonly number[]){const row=this.rows.find(r=>r.state===1&&r.group===(group<<16>>16)&&r.script.every((n,i)=>n===(script[i]<<16>>16)));if(row)row.state=2;}
}
/** 04B870/04F010, factories073CA0/073F40/073FB0/074100/074340.
 * MSCRIPT and sampled scene tasks execute through the shared timeline.
 * Pool blocks stay272 bytes.
 * Confirmed 09B7B0 virtual leaves are native no-effect returns, not substitutes. */
export class NativeEventTasks {
 readonly tasks:NativeEventTask[]=[];readonly manager:NativeEventManager;readonly scripts?:NativeEventScriptRegistry;
 private cameraPosition?:CameraSample;
 private cameraTarget?:CameraSample;
 private cameraPending=false;
 constructor(manager:NativeEventManager,scripts?:NativeEventScriptRegistry){this.manager=manager;this.scripts=scripts;}
 initialize(resource:NativeEventDataResource){
  if(this.tasks.length)throw Error('Native EV tasks already initialized');
  this.scripts?.clear();
  const points=resource.file.pointLists();
  for(const [chunk,c]of resource.file.chunks.entries()){
   const type=types.get(c.name);if(type===undefined)throw Error('Native EV task factory unavailable: '+c.name);
   const records=type===29?resource.scripts.flat().filter(r=>r.chunk===chunk).map(r=>r.data):type>=21&&type<=28?resource.animations.flat().filter(r=>r.chunk===chunk).map(r=>r.data):type===30?points.filter(r=>r.chunk===chunk).map(r=>r.data):type===31?resource.volumes.filter(r=>r.chunk===chunk).map(r=>r.data):resource.placements.filter(r=>r.chunk===chunk).map(r=>r.data);
   if(!records.length)throw Error('Native EV empty task first-record semantics unresolved');
   const memory=new Uint8Array(272),v=new DataView(memory.buffer),r=new DataView(records[0].buffer,records[0].byteOffset,records[0].length),group=r.getUint16(8,true);
   v.setInt32(56,resource.id,true);v.setUint16(8,type,true);v.setUint16(10,chunk,true);v.setInt32(12,resource.id,true);v.setInt32(16,group,true);
   const task:NativeEventTask={type,chunk,eventId:resource.id,group,active:true,memory,records,actors:type===33||type===35||type===38?Array(records.length).fill(null):null,manager:this.manager,phase:'initialized',current:null};this.tasks.push(task);
   if(type===29){if(!this.scripts)throw Error('Native MSCRIPT shared registry owner unavailable');v.setInt32(104,-1,true);v.setInt32(108,0,true);this.scripts.register(records);}
   if(type===30)v.setInt32(112,24*records.length+36,true);
   if(type===22)v.setInt32(120,-1,true);
   if(type===27||type===28)v.setInt32(104,-1,true);
   if(type===23){v.setInt32(120,-1,true);v.setInt32(136,-1,true);v.setInt32(212,-2,true);v.setInt16(220,-1,true);}
   if(type===24){v.setInt32(104,-1,true);v.setInt32(136,-1,true);v.setInt32(164,-2,true);}
   if(type===25){v.setUint8(120,records.length);v.setInt32(124,2668,true);v.setInt32(128,-1,true);}
   if(type===26){v.setInt32(120,-1,true);v.setInt32(148,-2,true);v.setInt32(152,-1,true);}
   // 04F010 -> virtual48. POST counts are signed char at144.
   if(type===32||type===33||type===38){v.setUint8(144,records.length);v.setInt32(148,records[0].length,true);if(type===33||type===38){v.setInt32(112,8*records.length+4,true);v.setInt32(120,records.length,true);}}
   if(type===35){v.setUint8(144,records.length);v.setInt32(148,2632,true);v.setInt32(112,8*records.length+4,true);v.setInt32(120,records.length,true);}
   if(type===38)task.objectSerials=new Uint16Array(records.length);
   if(type===33)task.enemyGenerations=Array(records.length).fill(0);
   // CEvtActPOSTWCM virtual48 (073B00) keeps records at +232/240/244.
   if(type===34){v.setUint8(240,records.length);v.setInt32(244,2636,true);}
   if(type===39){v.setUint8(168,records.length);v.setInt32(172,2600,true);v.setInt32(136,8*records.length+4,true);v.setInt32(144,records.length,true);task.particleEmitters=Array(records.length).fill(null);}
   if(type===31){v.setInt32(112,36*records.length+36,true);task.rectangles=new Uint8Array(36*records.length);const out=new DataView(task.rectangles.buffer);records.forEach((data,i)=>{const src=new DataView(data.buffer,data.byteOffset,data.length),at=36*i;for(const [from,to]of [[8,0],[10,2],[2560,4]])out.setUint16(at+to,src.getUint16(from,true),true);[80,84,88,100,104,108,2568].forEach((from,j)=>out.setUint32(at+8+4*j,src.getUint32(from,true),true));});}
   const duration=Math.imul(32,r.getInt32(4,true)-r.getInt32(0,true)),state=r.getInt32(0,true)>0?42:34;
   // 04F010 -> virtual104. For POST/RECT this is confirmed09B7B0.
   if(type===21){task.current=records[0];v.setInt32(40,state,true);v.setUint8(144,0);if(!(state&9)){v.setInt32(40,state&~4,true);v.setInt32(120,0,true);v.setInt32(136,duration,true);v.setInt32(140,Math.min(8,duration),true);}}
  }
  // 04BBDD virtual8 is confirmed09B7B0 for these four vtables.
 }
 /** 06C240 selects the first matching POST_ENM task and one record within it. */
 placedEnemy(eventId:number,group:number,id:number){
  const task=this.tasks.find(t=>t.active&&t.type===33&&(eventId<=0||t.eventId===eventId)&&(group<=0||t.group===group));
  if(!task||id<=0)return;
  const count=task.records.length<<24>>24;
  for(let i=0;i<count;i++){
   const record=task.records[i];
   if((record[10]|record[11]<<8)!==id)continue;
   const actor=task.actors?.[i]??null;
   const retired=actor instanceof NativePoolActor&&(!actor.serial||actor.allocationGeneration!==task.enemyGenerations?.[i]);
   return {record,actor:retired?null:actor,retired};
  }
 }
 /** 06C180 searches the first active type 30 owner for the requested group. */
 private pointRecord(eventId:number,group:number,id:number){
  const task=this.tasks.find(t=>t.active&&t.type===30&&t.eventId===eventId&&t.group===group);
  return task?.records.find(data=>(data[10]|data[11]<<8)===id);
 }
 point(eventId:number,group:number,id:number):NativeEventPoint|null{
  const data=this.pointRecord(eventId,group,id);
  if(!data)return null;
  const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
  return {group:v.getUint16(8,true),id,kind:v.getInt16(2560,true),listFlag:v.getInt8(752),
   origin:[80,84,88].map(at=>v.getFloat32(at,true)) as [number,number,number],
   destination:[100,104,108].map(at=>v.getFloat32(at,true)) as [number,number,number],
   spread:v.getFloat32(116,true)};
 }
 /** 093CE0 consumes up to three 20-byte points via the same CEvtIFEvtPlist. */
 challengePointLayers(eventId:number,group:number){
  const task=this.tasks.find(t=>t.active&&t.type===30&&t.eventId===eventId&&t.group===group);
  const result:WorldPoint[][]=[];
  if(!task)return result;
  for(let id=1;id<100;id++){
   const data=task.records.find(row=>(row[10]|row[11]<<8)===id);
   if(!data)continue;
   const v=new DataView(data.buffer,data.byteOffset,data.byteLength);
   const points:WorldPoint[]=[];
   for(let i=0;i<Math.min(v.getInt8(752),3);i++){
    const offset=80+20*i;
    const position:WorldPoint=[v.getFloat32(offset,true),v.getFloat32(offset+4,true),v.getFloat32(offset+8,true)];
    if(!position.every(Number.isFinite))throw Error('Native 093CE0 nonfinite PLIST position');
    points.push(position);
   }
   result.push(points);
  }
  return result;
 }
 /** 074E70 → 070110 → 06EE30 publishes RGB to the map's existing render globals. */
 sampleColor(record:SceneAnimationRecord,sample:NativeEventSample,runtime:DataView){
  const task=this.tasks[record.chunk];
  if(record.type!=='OBJTYP_EVTCOLOR'||!task?.active||task.type!==22||task.records[sample.index]!==record.data)
   throw Error('Native 074E70 color task/record mismatch');
  const memory=new DataView(task.memory.buffer);
  task.current=record.data;
  memory.setUint32(40,sample.flags,true);
  if(sample.flags&9||sample.frozen)return;
  memory.setUint32(40,(sample.flags&~4)|(memory.getInt32(120,true)!==sample.index?4:0),true);
  memory.setInt32(120,sample.index,true);
  memory.setInt32(136,sample.durationTicks,true);
  const elapsed=Math.min(sample.durationTicks,sample.elapsedTicks+8);
  memory.setInt32(140,elapsed,true);
  if(sample.setup)return;
  const f=Math.fround,factor=sample.durationTicks>0&&elapsed>0?f(elapsed/sample.durationTicks):f(.00002);
  const row=record.data,enabled=row[80];
  for(const [i,address] of eventColorAddresses.entries())if(enabled&(1<<i)){
   const from=84+8*i;
   let rgb=0;
   for(let c=0;c<3;c++)rgb=(rgb<<8)|((row[from+c]+Math.trunc(f((row[from+4+c]-row[from+c])*factor)))&255);
   runtime.setUint32(address-0x760750,rgb,true);
  }
 }
 /** 074980 records the clock for the camera callback at virtual+24.
  * 04F010's setup callback updates the task fields before the first pump. */
 sampleCamera(record:SceneAnimationRecord,sample:NativeEventSample){
  const kind=record.type==='OBJTYP_EVCAMPOS'?'position':record.type==='OBJTYP_EVCAMTRG'?'target':null;
  const task=this.tasks[record.chunk];
  if(!kind||!task?.active||task.type!==(kind==='position'?27:28)||task.records[sample.index]!==record.data)
   throw Error('Native 074980 camera task/record mismatch');
  task.current=record.data;
  const v=new DataView(task.memory.buffer);
  v.setUint32(40,sample.flags,true);
  if(sample.flags&9)return;
  v.setInt32(104,sample.index,true);
  v.setInt32(108,sample.durationTicks,true);
  v.setInt32(112,Math.min(sample.durationTicks,sample.elapsedTicks+8),true);
  if(sample.setup)return;
  const camera=evaluateNativeEventCamera({...record,kind},sample)!;
  if(kind==='position')this.cameraPosition=camera;
  else this.cameraTarget=camera;
  this.cameraPending=true;
 }
 /** 086E70/086F00 commit the camera after visiting all EV tasks in order. */
 publishCamera(runtime:DataView,elevation=0){
  if(!this.cameraPending)return;
  const position=this.cameraPosition,target=this.cameraTarget;
  if(!position||!target)throw Error('Native EV camera requires initial position and target samples');
  const f=Math.fround,eye=position.position,aim=target.position;
  const [x,y,z]=aim.map((n,i)=>f(n-eye[i]));
  const planar=f(f(x*x)+f(y*y)),horizontal=f(Math.sqrt(planar)),distance=f(Math.sqrt(f(planar+f(z*z))));
  const direction=distance<f(.000001)?[0,0,1]:[x,y,z].map(n=>f(n*f(1/distance)));
  const put=(address:number,value:number)=>runtime.setFloat32(address-0x760750,value,true);
  eye.forEach((n,i)=>put(0x802cc4+4*i,i===2?f(n+elevation):n));
  aim.forEach((n,i)=>put(0x802cd0+4*i,i===2?f(n+elevation):n));
  direction.forEach((n,i)=>put(0x802cf4+4*i,n));
  put(0x802cbc,position.auxiliary[1]);
  put(0x802cc0,0);
  put(0x802cdc,f(Math.atan2(y,x)));
  put(0x802ce0,f(Math.atan2(z,horizontal)));
  put(0x802ce4,distance);
  put(0x802ce8,horizontal);
  put(0x802cec,z);
  this.cameraPending=false;
 }
 /** 04F9D0 virtual32 ->0701D0 virtual72 ->071710 frees task storage,
  * not actors themselves. The world actor owner retains those identities. */
 dispose(){for(const task of this.tasks){const v=new DataView(task.memory.buffer);if(task.type===39){v.setInt32(136,0,true);task.particleEmitters=undefined;}else if(task.type!==21&&task.type!==29)v.setInt32(112,0,true);if(task.type===29){v.setInt32(16,-1,true);task.group=-1;}task.rectangles=undefined;task.actors=null;task.objectSerials=undefined;task.enemyGenerations=undefined;task.phase='disposed';task.active=false;task.current=null;}this.tasks.length=0;this.cameraPosition=this.cameraTarget=undefined;this.cameraPending=false;}
}
/** 09E790 ->06C5D0 ->06E350. The06BCF0 actor factory is a REQUIRED owner.
 * Its returned actor is the same common actor/model/body object used by world.
 * Missing factory never becomes a successful empty character group. */
export type NativeCharacterSpawn={create:(record:Uint8Array,chunk:number,current?:()=>boolean)=>NativeWorldActor|null;tag:(actor:NativeWorldActor,eventId:number,group:number,id:number)=>void;discard?:(actor:NativeWorldActor)=>void};
export type NativeAsyncCharacterSpawn=Omit<NativeCharacterSpawn,'create'>&{create:(record:Uint8Array,chunk:number,current?:()=>boolean)=>Promise<NativeWorldActor|null>};
export async function spawnNativeEventCharactersAsync(tasks:NativeEventTasks,eventId:number,group:number,id:number,owner:NativeCharacterSpawn|NativeAsyncCharacterSpawn){
 for(const t of tasks.tasks){if(!t.active||t.phase!=='initialized'||t.type!==33||(eventId>0&&t.eventId!==eventId)||(group>0&&t.group!==group))continue;
  const count=(t.records.length<<24)>>24;for(let i=0;i<count;i++){const r=t.records[i],v=new DataView(r.buffer,r.byteOffset,r.length),recordId=v.getUint16(10,true);if(!r[2560]||(id>0&&recordId!==id))continue;if(t.manager&&!t.manager.eligible(t.group,recordId))continue;
   const current=()=>t.phase==='initialized'&&t.active;
   const actor=await owner.create(r,t.chunk,current);
   if(!current()){
    if(actor)owner.discard?.(actor);
    throw Error('Native character task disposed during preparation');
   }
   if(actor){publishNativeEventEnemy(t,i,actor);if(group<100&&recordId<100)owner.tag(actor,eventId,group,recordId);}
  }
 }
}
export function spawnNativeEventCharacters(tasks:NativeEventTasks,eventId:number,group:number,id:number,owner:NativeCharacterSpawn){
 for(const t of tasks.tasks){if(!t.active||t.phase!=='initialized'||t.type!==33||(eventId>0&&t.eventId!==eventId)||(group>0&&t.group!==group))continue;
  const count=(t.records.length<<24)>>24;for(let i=0;i<count;i++){const r=t.records[i],v=new DataView(r.buffer,r.byteOffset,r.length),recordId=v.getUint16(10,true);if(!r[2560]||(id>0&&recordId!==id))continue;
   if(t.manager&&!t.manager.eligible(t.group,recordId))continue;
   const actor=owner.create(r,t.chunk);if(actor){publishNativeEventEnemy(t,i,actor);if(group<100&&recordId<100)owner.tag(actor,eventId,group,recordId);}
  }
 }
}

