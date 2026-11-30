import type {LinInstruction} from '../formats/lin.ts';import type {LinMachine} from './lin-machine.ts';import type {NativeMapCache} from './native-map-cache.ts';
import type {NativeScriptGlobals} from './native-script-globals.ts';import type {NativeGameMode} from './native-fade-host.ts';
export type NativeMapTransitionBindings<T>={
 marker:()=>number;contextCoordinates:()=>[number,number,number];rememberScript:(ids:[number,number,number])=>void;
 requestMode?:(mode:number,submode:number,flags:number,mapId:number)=>void;
 /** BB310 includes actor/EV teardown,B4B90 publication and BB3C0 globals. */
 activate?:(id:number,prepared:T,slot:number)=>void|Promise<void>;
 /** AFA80 borrows a COPY at code start; A5B30 pops the owned prepass reload. */
 borrowContext?:(entryOffset:number,resumeOffset:number)=>void|Promise<void>;prepareScene?:()=>void|Promise<void>;popContext?:()=>void|Promise<void>;publishScene?:()=>void|Promise<void>;
};
/** 09E3D0 mode2. Async host work holds original command and runs once.
 * Missing lifecycle owners fail before activation; errors never become ready.
 * A queued mode request holds subsequent dispatch until its owner commits. */
export class NativeMapTransition<T> {
 private cache:NativeMapCache<T>;private globals:NativeScriptGlobals;private mode:NativeGameMode;private bindings:NativeMapTransitionBindings<T>;
 private pending?:{offset:number;ready:boolean;failed:boolean;error?:unknown};private task?:Promise<void>;private waitingMode=false;
 constructor(cache:NativeMapCache<T>,globals:NativeScriptGlobals,mode:NativeGameMode,bindings:NativeMapTransitionBindings<T>){this.cache=cache;this.globals=globals;this.mode=mode;this.bindings=bindings;}
 get isWaiting(){return this.waitingMode;}
 get hasPendingCommand(){return !!this.pending;}
 get preparationPending(){return !!this.pending&&!this.pending.ready&&!this.pending.failed;}
 get preparationError(){return this.pending?.failed?(this.pending.error??Error('Native map transition failed')):null;}
 modeCommitted(){if(!this.waitingMode)throw Error('No native queued map mode transition');this.waitingMode=false;}
 async settled(){await this.task;}
 executeMode2(id:number,c:LinInstruction,m:LinMachine,cache:NativeMapCache<T>){if(cache!==this.cache)throw Error('Native map transition state owner mismatch');return this.execute(c,id,m);}
 hold(c:LinInstruction){return this.waitingMode?{yield:true,nextOffset:c.offset}:undefined;}
 private execute(c:LinInstruction,id:number,m:LinMachine):{yield:boolean;nextOffset?:number}{
  if(this.waitingMode)return {yield:true,nextOffset:c.offset};
  if(this.pending){const p=this.pending;if(p.offset!==c.offset)throw Error('Native map transition command changed while pending');if(p.failed)throw p.error??Error('Native map transition failed');if(!p.ready)return {yield:true,nextOffset:c.offset};this.pending=undefined;return {yield:true};}
  const requested=this.cache.table.record(id),current=this.cache.table.record(this.cache.currentId()),b=this.bindings;
  if(current.group!==requested.group||(b.marker()|0)<0){
   if(!b.requestMode)throw Error('Native queued map mode owner unavailable');
   const ids=b.contextCoordinates();b.rememberScript(ids);
   b.requestMode(this.mode.mode,this.mode.submode,this.globals.world.flags&0x800000?128:132,id);
   this.waitingMode=true;
   return {yield:true};
  }
  const status=this.cache.query(id);if(status!==0){if(status!==-2)this.cache.preload(id);return {yield:true,nextOffset:c.offset};}
  if(!b.activate||!b.borrowContext||!b.prepareScene||!b.popContext||!b.publishScene)throw Error('Native map mode2 activation/context owner unavailable');
  const slot=this.cache.state.slots.findIndex(s=>s.id===id&&s.status===1),prepared=this.cache.buffers[slot];if(!prepared||prepared.id!==id)throw Error('Native map ready slot has no matching prepared resource');
  const p={offset:c.offset,ready:false,failed:false,error:undefined as unknown};this.pending=p;
  this.task=Promise.resolve().then(async()=>{this.cache.state.activeSlot=slot;await b.activate!(id,prepared.value,slot);this.globals.world.flags=(this.globals.world.flags|0x100000)>>>0;await b.borrowContext!(m.file.bytecodeOffset,c.nextOffset);await b.prepareScene!();await b.popContext!();this.globals.world.flags=(this.globals.world.flags&~0x100000)>>>0;await b.publishScene!();p.ready=true;}).catch(e=>{p.failed=true;p.error=e;});
  return {yield:true,nextOffset:c.offset};
 }
}
