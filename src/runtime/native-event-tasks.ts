import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativeWorldActor} from './native-world-state.ts';
export type NativeEventManager={eligible:(group:number,id:number)=>boolean}|null;
export type NativeEventTask={type:number;chunk:number;eventId:number;group:number;active:boolean;memory:Uint8Array;records:Uint8Array[];rectangles?:Uint8Array;actors:(NativeWorldActor|null)[]|null;objectSerials?:Uint16Array;manager:NativeEventManager;phase:'initialized'|'disposed';current:Uint8Array|null};
const types=new Map([['OBJTYP_DSOMAP',21],['OBJTYP_MSCRIPT',29],['OBJTYP_RECT00',31],['OBJTYP_POST_PLY',32],['OBJTYP_POST_ENM',33],['OBJTYP_POST_OBJ',38]]);
/** Shared318670/070DF0 registry. Metadata only; no LIN or resource ownership. */
export class NativeEventScriptRegistry {
 readonly rows:{state:number;group:number;index:number;start:number;script:[number,number,number]}[]=[];readonly dispatchClock={lastScriptFrame:0};overflow=0;
 clear(){this.rows.length=0;this.overflow=0;}
 register(records:readonly Uint8Array[]){for(const [index,data]of records.entries()){if(this.rows.length>=160){this.overflow++;continue;}const v=new DataView(data.buffer,data.byteOffset,data.length),start=v.getInt16(0,true),row={state:1,group:v.getInt16(8,true),index,start,script:[v.getInt16(80,true),v.getInt16(82,true),v.getInt16(84,true)] as [number,number,number]};let p=this.rows.length;while(p>0&&start<=this.rows[p-1].start)p--;this.rows.splice(p,0,row);}}
 started(group:number,script:readonly number[]){const row=this.rows.find(r=>r.state===1&&r.group===(group<<16>>16)&&r.script.every((n,i)=>n===(script[i]<<16>>16)));if(row)row.state=2;}
}
/** 04B870/04F010, factories073CA0/073F40/073FB0/074100/074340.
 * Five concrete vtables traced; MSCRIPT executes through the shared timeline.
 * Pool blocks stay272 bytes.
 * Confirmed 09B7B0 virtual leaves are native no-effect returns, not substitutes. */
export class NativeEventTasks {
 readonly tasks:NativeEventTask[]=[];readonly manager:NativeEventManager;readonly scripts?:NativeEventScriptRegistry;
 constructor(manager:NativeEventManager,scripts?:NativeEventScriptRegistry){this.manager=manager;this.scripts=scripts;}
 initialize(resource:NativeEventDataResource){
  if(this.tasks.length)throw Error('Native EV tasks already initialized');
  this.scripts?.clear();
  for(const [chunk,c]of resource.file.chunks.entries()){
   const type=types.get(c.name);if(type===undefined)throw Error('Native EV task factory unavailable: '+c.name);
   const records=type===29?resource.scripts.flat().filter(r=>r.chunk===chunk).map(r=>r.data):type===21?resource.animations.flat().filter(r=>r.chunk===chunk).map(r=>r.data):type===31?resource.volumes.filter(r=>r.chunk===chunk).map(r=>r.data):resource.placements.filter(r=>r.chunk===chunk).map(r=>r.data);
   if(!records.length)throw Error('Native EV empty task first-record semantics unresolved');
   const memory=new Uint8Array(272),v=new DataView(memory.buffer),r=new DataView(records[0].buffer,records[0].byteOffset,records[0].length),group=r.getUint16(8,true);
   v.setInt32(56,-1,true);v.setUint16(8,type,true);v.setUint16(10,chunk,true);v.setInt32(12,resource.id,true);v.setInt32(16,group,true);
   const task:NativeEventTask={type,chunk,eventId:resource.id,group,active:true,memory,records,actors:type===33||type===38?Array(records.length).fill(null):null,manager:this.manager,phase:'initialized',current:null};this.tasks.push(task);
   if(type===29){if(!this.scripts)throw Error('Native MSCRIPT shared registry owner unavailable');v.setInt32(104,-1,true);v.setInt32(108,0,true);this.scripts.register(records);}
   // 04F010 -> virtual48. POST counts are signed char at144.
   if(type===32||type===33||type===38){v.setUint8(144,records.length);v.setInt32(148,records[0].length,true);if(type===33)v.setInt32(112,8*records.length+4,true);if(type===33||type===38)v.setInt32(120,records.length,true);}
   if(type===38)task.objectSerials=new Uint16Array(records.length);
   if(type===31){v.setInt32(112,36*records.length+36,true);task.rectangles=new Uint8Array(36*records.length);const out=new DataView(task.rectangles.buffer);records.forEach((data,i)=>{const src=new DataView(data.buffer,data.byteOffset,data.length),at=36*i;for(const [from,to]of [[8,0],[10,2],[2560,4]])out.setUint16(at+to,src.getUint16(from,true),true);[80,84,88,100,104,108,2568].forEach((from,j)=>out.setUint32(at+8+4*j,src.getUint32(from,true),true));});}
   const duration=Math.imul(32,r.getInt32(4,true)-r.getInt32(0,true)),state=r.getInt32(0,true)>0?42:34;
   // 04F010 -> virtual104. For POST/RECT this is confirmed09B7B0.
   if(type===21){task.current=records[0];v.setInt32(40,state,true);v.setUint8(144,0);if(!(state&9)){v.setInt32(40,state&~4,true);v.setInt32(120,0,true);v.setInt32(136,duration,true);v.setInt32(140,Math.min(8,duration),true);}}
  }
  // 04BBDD virtual8 is confirmed09B7B0 for these four vtables.
 }
 /** 04F9D0 virtual32 ->0701D0 virtual72 ->071710 frees task storage,
  * not actors themselves. The world actor owner retains those identities. */
 dispose(){for(const task of this.tasks){const v=new DataView(task.memory.buffer);if(task.type!==21&&task.type!==29)v.setInt32(112,0,true);if(task.type===29){v.setInt32(16,-1,true);task.group=-1;}task.rectangles=undefined;task.actors=null;task.objectSerials=undefined;task.phase='disposed';task.active=false;task.current=null;}this.tasks.length=0;}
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
   if(actor){if(t.actors)t.actors[i]=actor;if(group<100&&recordId<100)owner.tag(actor,eventId,group,recordId);}
  }
 }
}
export function spawnNativeEventCharacters(tasks:NativeEventTasks,eventId:number,group:number,id:number,owner:NativeCharacterSpawn){
 for(const t of tasks.tasks){if(!t.active||t.phase!=='initialized'||t.type!==33||(eventId>0&&t.eventId!==eventId)||(group>0&&t.group!==group))continue;
  const count=(t.records.length<<24)>>24;for(let i=0;i<count;i++){const r=t.records[i],v=new DataView(r.buffer,r.byteOffset,r.length),recordId=v.getUint16(10,true);if(!r[2560]||(id>0&&recordId!==id))continue;
   if(t.manager&&!t.manager.eligible(t.group,recordId))continue;
   const actor=owner.create(r,t.chunk);if(actor){if(t.actors)t.actors[i]=actor;if(group<100&&recordId<100)owner.tag(actor,eventId,group,recordId);}
  }
 }
}

