import type {NativeFlagWord} from './native-script-globals.ts';
import {NativeMapTable,type NativeMapRecord} from './native-map-table.ts';
export type NativeMapSlot={id:number;status:number};
export type NativeMapJob={id:number;option:number;busy:number};
export type NativeMapCacheState={activeSlot:number;slots:[NativeMapSlot,NativeMapSlot];jobs:[NativeMapJob,NativeMapJob];deferred:{id:number;slot:number;option:number};pause:number;acknowledged:number;world:NativeFlagWord};
export type NativeMapRequest<T=unknown>={record:NativeMapRecord;slot:number;initial:boolean;event?:boolean;otherBuffer?:T;preparedPrimary?:T;current?:()=>boolean};
export type NativeMapBackend<T>={prepare(request:NativeMapRequest<T>):Promise<T>;installCached?:(record:NativeMapRecord,prepared:T,slot:number)=>void};
type PreparedMapSlot<T>={id:number;value:T;ownOverlay:boolean};
export function initializeNativeMapCache(state:NativeMapCacheState){state.activeSlot=0;for(const slot of state.slots){slot.id=-1;slot.status=-1;}}
/** B6B40 storage part only; allocation and texture/render owners are separate. */
export function initializeNativeMapWorker(state:NativeMapCacheState){for(const job of state.jobs){job.id=0;job.option=0;job.busy=0;}Object.assign(state.deferred,{id:0,slot:0,option:0});state.pause=0;state.acknowledged=0;}
/** BAF90/BACE0/BAE70/B4E30/B7AB0 and BB080. One serial worker preserves
 * shared128-texture-bank order. Native's single deferred request is last-write
 * wins, not an invented unbounded FIFO. I/O/computation may be moved to a real
 * Worker by the backend; no frame limit or500-unit polling sleep is needed. */
export class NativeMapCache<T> {
 readonly state:NativeMapCacheState;readonly table:NativeMapTable;readonly buffers:[PreparedMapSlot<T>|undefined,PreparedMapSlot<T>|undefined]=[undefined,undefined];
 readonly errors:[unknown,unknown]=[undefined,undefined];private backend:NativeMapBackend<T>;private task?:Promise<void>;private cursor=0;private booting=false;
 constructor(state:NativeMapCacheState,table:NativeMapTable,backend:NativeMapBackend<T>){if(typeof backend.prepare!=='function')throw Error('Native map preparation backend required');this.state=state;this.table=table;this.backend=backend;}
 private assertSlot(slot:number){if(!Number.isInteger(slot)||slot<0||slot>=2)throw Error('Native map slot outside two-buffer owner');}
 currentId(){this.assertSlot(this.state.activeSlot);return this.state.slots[this.state.activeSlot].id;}
 /** B4E30, called before BAF90 publishes slot id/status. */
 private enqueue(id:number,slot:number,option:number){const job=this.state.jobs[slot];if(job.busy===1)Object.assign(this.state.deferred,{id,slot,option});else Object.assign(job,{id,option,busy:1});this.startWorker();}
 preload(id:number):0|-2|1{
  this.table.record(id);if(this.booting)throw Error('Native initial map preparation still active');let chosen=-1;
  for(let i=0;i<2;i++){const slot=this.state.slots[i];if(slot.id===id){if(this.errors[i]!==undefined)throw this.errors[i];if(slot.status===1)return 0;if(slot.status===0)return -2;chosen=i;slot.id=-1;}else if(chosen<0&&slot.status===-1)chosen=i;}
  if(chosen<0){this.assertSlot(this.state.activeSlot);chosen=(this.state.activeSlot+1)%2;}
  this.state.world.flags=((this.state.world.flags&0xfcffffff)|0x2000000)>>>0;this.enqueue(id,chosen,0);Object.assign(this.state.slots[chosen],{id,status:0});return 1;
 }
 /** BACE0:0 ready,-2 loading requested,-1 other request loading,1 absent. */
 query(id:number):0|-2|-1|1{this.table.record(id);for(let i=0;i<2;i++){const slot=this.state.slots[i];if(slot.id!==id)continue;if(this.errors[i]!==undefined)throw this.errors[i];if(slot.status===1)return 0;if(slot.status===0)return -2;slot.id=-1;}return this.state.world.flags&0x2000000?-1:1;}
 /** BAE70 runs in main update. Worker completion alone never publishes ready. */
 update(){if(!(this.state.world.flags&0x2000000))return;let pending=0;for(let i=0;i<2;i++)if(this.state.slots[i].status===0){if(this.errors[i]!==undefined)throw this.errors[i];if(this.state.jobs[i].busy!==1)this.state.slots[i].status=1;else pending++;}if(!pending)this.state.world.flags=((this.state.world.flags&0xfcffffff)|0x1000000)>>>0;}
 private startWorker(){if(this.task)return;this.task=Promise.resolve().then(async()=>{
  while(this.state.jobs.some(j=>j.busy===1)){
   if(this.state.pause===1){this.state.acknowledged=1;throw Error('Native paused map worker lifecycle requires explicit owner');}
   let slot=this.cursor;if(this.state.jobs[slot].busy!==1)slot=1-slot;this.cursor=1-slot;const job=this.state.jobs[slot],id=job.id,option=job.option;
   try{const value=await this.backend.prepare({record:this.table.record(id),slot,initial:option!==0,otherBuffer:this.buffers[1-slot]?.value});if(value===undefined||value===null)throw Error('Native map backend returned no prepared resource');this.buffers[slot]={id,value,ownOverlay:option!==0};}
   catch(e){this.errors[slot]=e??Error('Native map preparation failed');return;}
   job.busy=0;const d=this.state.deferred;if(this.state.pause===1){job.busy=1;throw Error('Native paused completion lifecycle requires explicit owner');}if(d.id!==0&&d.slot===slot){Object.assign(job,{id:d.id,option:d.option,busy:1});Object.assign(d,{id:0,slot:0,option:0});}
  }
 }).catch(e=>{const slot=this.state.jobs.findIndex(j=>j.busy===1);if(slot>=0)this.errors[slot]=e;}).finally(()=>{this.task=undefined;});}
 async settled(){await this.task;}
 /** 073690 uses a synchronous B4CA0 load while the ordinary worker is paused.
  * Keep the previous web buffer live until the replacement has been prepared. */
 async prepareForEvent(id:number,current:()=>boolean){
  const record=this.table.record(id);
  if(!current())throw Error('Native event map preparation cancelled');
  if(this.booting||this.task||this.state.jobs.some(j=>j.busy===1))throw Error('Native B4CA0 event map requires a drained worker');
  const matching=this.buffers.findIndex((entry,slot)=>entry?.id===id&&this.state.slots[slot].status===1);
  const cached=this.buffers[matching];
  if(cached?.ownOverlay)return {slot:matching,record,value:cached.value};
  // An ordinary worker load may carry the other buffer's overlay. DSOMAP
  // requests this map's own descriptor even when its primary map is cached.
  const slot=matching>=0?matching:this.buffers[this.state.activeSlot]?1-this.state.activeSlot:this.state.activeSlot;
  this.assertSlot(slot);
  this.booting=true;
  try{
   const value=await this.backend.prepare({record,slot,initial:false,event:true,preparedPrimary:cached?.value,current});
   if(!current())throw Error('Native event map preparation cancelled');
   if(value===null||value===undefined)throw Error('Native B4CA0 returned no event map');
   this.buffers[slot]={id,value,ownOverlay:true};
   Object.assign(this.state.slots[slot],{id,status:1});
   return {slot,record,value};
  }finally{this.booting=false;}
 }
 /** B5170: discard only the deferred request, then drain both existing jobs.
  * Polling a browser promise replaces native sleeping, not worker completion.
  * The caller must hold simulation while this returns false. */
 drainForMode(){Object.assign(this.state.deferred,{id:0,slot:0,option:0});for(const error of this.errors)if(error!==undefined)throw error;if(this.booting||this.task||this.state.jobs.some(j=>j.busy===1))return false;return true;}
 pauseForMode(value:number){if(value===1&&!this.drainForMode())throw Error('Native mode pause before map jobs drained');this.state.pause=value===1?1:0;this.state.acknowledged=0;}
 /** B64D0/085AC0 reset both map slots on a non-preserving mode change. */
 clearForGroup(){
  if(!this.drainForMode())throw Error('Native map group reset before the worker drained');
  this.buffers.fill(undefined);this.errors.fill(undefined);this.cursor=0;
  initializeNativeMapCache(this.state);initializeNativeMapWorker(this.state);
  this.state.world.flags=(this.state.world.flags&~0x3000000)>>>0;
 }
 /** BB080 synchronous native load becomes an explicit async preparation gate.
  * Fresh path does not call B4B90; a cached path requires its install owner. */
 async bootstrap(id:number){this.table.record(id);if(this.booting||this.task||this.state.jobs.some(j=>j.busy===1))throw Error('Native bootstrap cannot overlap map worker');let chosen=-1;
  for(let i=0;i<2;i++){const s=this.state.slots[i];if(s.id===id){if(s.status===1){const prepared=this.buffers[i];if(!prepared||prepared.id!==id||!this.backend.installCached)throw Error('Native B4B90 cached map install owner required');this.state.activeSlot=i;this.backend.installCached(this.table.record(id),prepared.value,i);return;}chosen=i;}else if(chosen<0&&s.status===-1)chosen=i;}
  if(chosen<0){this.assertSlot(this.state.activeSlot);chosen=(this.state.activeSlot+1)%2;}this.booting=true;try{const value=await this.backend.prepare({record:this.table.record(id),slot:chosen,initial:true});if(value===undefined||value===null)throw Error('Native bootstrap backend returned no resource');this.buffers[chosen]={id,value,ownOverlay:true};this.state.activeSlot=chosen;Object.assign(this.state.slots[chosen],{id,status:1});}finally{this.booting=false;}
 }
}
