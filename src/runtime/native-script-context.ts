import {decodeLinInstructionAt,loadedLin,type LinFile,type LinSource} from '../formats/lin.ts';
import {ScriptTransitionHost,scriptName} from './script-host.ts';
import {initializeNativeLinLoad,writeNativeScriptFlag,type NativeScriptGlobals} from './native-script-globals.ts';
import type {WorldTrigger} from './world-interaction.ts';
import {NativeEventScriptRegistry} from './native-event-tasks.ts';
import type {LinMachine,LinHost} from './lin-machine.ts';
export type NativeContextResource={flags:number;prepare:()=>Promise<void>;dispose:()=>Promise<void>|void};
export type NativeContextEvent={id:number;flags:number;resource?:NativeContextResource};
type Frame={file:LinFile;events:NativeContextEvent[];externalFile?:boolean;io?:Promise<void>;callbacks?:readonly WorldTrigger[];worldCallback?:WorldTrigger;eventPending?:Set<number>;eventFailures?:Map<number,unknown>;eventReleases?:Map<number,Promise<void>>;closing?:boolean;execution?:{machine:LinMachine;host:LinHost;script:[number,number,number];released?:()=>void}};
const BASE=0x760750,CONTEXT=0x760760,STRIDE=0xc90;
/** AFA80/A5B30(mode0)/A5DC0 logical ownership over the SAME script storage.
 * Native pointers use sidecars. A borrowed copy copies slot records but shares
 * their resources. Newly loaded EVs resolve to the matching owned ancestor.
 * Mode1's global graphics cleanup remains an explicit unsupported dependency. */
export class NativeScriptContexts {
 readonly eventScripts=new NativeEventScriptRegistry();
 /** Borrowed qword7ECAD8 reference. The installed mode owns its lifetime. */
 activeEvent:NativeContextResource|null=null;
 private loadGeneration=0;
 cancelLoads(){this.loadGeneration++;}
 get execution(){return this.host.depth>=8?undefined:this.frame().execution;}
 bindExecution(machine:LinMachine,host:LinHost,released?:()=>void){if(machine.file!==this.file)throw Error('Native LIN execution/file mismatch');const f=this.frame();if(f.execution)throw Error('Native LIN context already has an execution owner');f.execution={machine,host,script:this.coordinates,released};this.pc=machine.pc;}
 readonly host:ScriptTransitionHost;readonly globals:NativeScriptGlobals;
 private frames:(Frame|undefined)[]=Array(8);private view:DataView;private load:(name:string)=>Promise<LinSource>;
 constructor(host:ScriptTransitionHost,globals:NativeScriptGlobals,load:(name:string)=>Promise<LinSource>){if(globals.contextOwner)throw Error('Native script context owner already bound to globals');this.host=host;this.globals=globals;this.load=load;this.view=new DataView(host.state.globals.buffer,host.state.globals.byteOffset,host.state.globals.length);host.bindContextOwner(this,()=>{if(this.frames.some(Boolean))throw Error('Native owned context requires explicit pop before empty-resource replacement');});Object.defineProperty(globals,'contextOwner',{value:this,enumerable:false});}
 private at(depth=this.host.depth){if(depth<0||depth>=8)throw Error('Native script context depth outside active stack');return CONTEXT-BASE+depth*STRIDE;}
 private frame(depth=this.host.depth){const f=this.frames[depth];if(!f)throw Error('Native script context resource owner missing');return f;}
 private setDepth(n:number){this.view.setUint8(1,n);}
 fileAt(depth:number){return this.frame(depth).file;}
 pcAt(depth:number){return this.view.getUint32(this.at(depth)+16,true);}
 setPcAt(depth:number,n:number){const file=this.fileAt(depth);if(!Number.isInteger(n)||n<file.bytecodeOffset||n>file.bytecodeEnd)throw Error('Native context PC outside code');this.view.setUint32(this.at(depth)+16,n,true);}
 get file(){return this.fileAt(this.host.depth);}get pc(){return this.pcAt(this.host.depth);}set pc(n:number){this.setPcAt(this.host.depth,n);}
 get borrowed(){return this.isBorrowedAt(this.host.depth);}
 get coordinates(){return this.host.coordinates;}
 get events():readonly NativeContextEvent[]{return this.frame().events;}
 /** 09EDB0 checks the current LIN, the installed event or global slots,
  * and then older LIN frames. An empty global slot does not stop the search. */
 eventForTimeControl(id:number):NativeContextResource|undefined{
  const local=this.events.find(event=>event.id===id)?.resource;
  if(local)return local;
  if(this.activeEvent)return this.activeEvent;
  for(let slot=0x769a70-BASE;slot<0x769af0-BASE;slot+=32){
   if(this.view.getUint8(slot+24)!==(id&255))continue;
   if(this.view.getBigUint64(slot,true))throw Error('Native 09EDB0 populated global EV slot owner unavailable');
   break;
  }
  for(let depth=this.host.depth+1;depth<8;depth++){
   const resource=this.frames[depth]?.events.find(event=>event.id===id)?.resource;
   if(resource)return resource;
  }
 }
 get callbacks():readonly WorldTrigger[]{return this.frame().callbacks??[];}
 get worldCallback(){return this.host.depth<8?this.frame().worldCallback:undefined;}
 /** AFE40 case 3 writes the completion flag and clears the shared A7DD0 latch. */
 setTraversalCompletionFlag(flag:number){
  this.view.setInt32(0x76a32c-BASE,flag,true);
  this.view.setUint8(0x76a330-BASE,0);
 }
 /** Called after the A7DD0 eligibility gates, before scanning RECT00. */
 deferTraversalCallbacks(active:boolean,flags:Uint32Array){
  const latch=0x76a330-BASE;
  if(active){this.view.setUint8(latch,1);return true;}
  if(this.view.getUint8(latch)){
   this.view.setUint8(latch,0);
   const flag=this.view.getInt32(0x76a32c-BASE,true);
   if(flag>0)writeNativeScriptFlag(flags,flag,1,this.globals);
  }
  return false;
 }
 /** B3360 publishes the puzzle rule and the A54F0 firing flag in shared memory. */
 installShotRules(mask:number,detail:number,flag:number){
  this.view.setUint16(0x769df0-BASE,flag,true);
  this.view.setUint16(0x769df2-BASE,detail,true);
  this.view.setUint16(0x769df4-BASE,0x100|mask,true);
 }
 /** A7DD0 at the parked 7025. Store the callback resource on the same
  * borrowed slot as the current VM, without extending its EV ownership. */
 callWorldCallback(trigger:WorldTrigger,continuingScan=false){
  const depth=this.host.depth,frame=this.frame(),execution=frame.execution;
  const pending=execution?.machine.pending;
  if(!execution||(continuingScan?pending!==undefined:pending?.kind!=='boundary')||!this.callbacks.includes(trigger))
   throw Error('Native A7DD0 requires the active terminal LIN callback registry');
  execution.machine.enterBorrowed(trigger.entryOffset);
  if(this.host.depth!==depth-1||this.execution?.machine!==execution.machine)
   throw Error('Native A7DD0 borrowed execution owner unavailable');
  this.frame().worldCallback=trigger;
  this.view.setInt32(this.at()+128,trigger.action,true);
 }
 /** A6840 follows the saved depth past borrowed frames to its LIN owner. */
 private actorSourceDepth(depth:number){
  this.at(depth);
  for(let d=depth;d<8;d++)if(this.frames[d]&&!this.view.getUint8(this.at(d)+28))return d;
  throw Error('Native A6840 source LIN context unavailable');
 }
 /** A6840 with a3=0. The NPC records its source LIN and borrows it while
  * that owner is alive and the current VM can be interrupted. */
 captureActorDialogue(offset:number){
  const depth=this.host.depth,ownedDepth=this.actorSourceDepth(depth),owner=this.frame(ownedDepth);
  if(this.file!==owner.file)throw Error('Native A6840 NPC source LIN does not own its entry');
  const available=()=>this.frames[ownedDepth]===owner&&!owner.closing;
  return {depth,offset,available,enter:()=>{
   const execution=this.execution;
   if(!available()||!execution)return null;
   if(execution.machine.pending&&execution.machine.pending.kind!=='boundary'||execution.host.suspended?.())return null;
   const active=execution.machine.enterBorrowed(offset,undefined,{depth:ownedDepth,file:owner.file}),slotDepth=this.host.depth,slot=this.frame();
   this.globals.scriptFlags=(this.globals.scriptFlags|0x4000)>>>0;
   return {depth:slotDepth,active:()=>this.frames[slotDepth]===slot&&active()};
  }};
 }
 /** A6840 borrows LIN and surrounds it with 2FE3A8/2FE3B8 control commands.
  * The wrappers use the same update path without extra file or EV owners. */
 callStoryObject(depth:number,offset:number,setControl:(paused:boolean)=>void){
  const current=this.host.depth,execution=this.execution;
  if(!execution||current<3)
   throw Error('Native A6840 story LIN context unavailable');
  const source=this.actorSourceDepth(depth),file=this.fileAt(source);
  const active=execution.machine.enterBorrowed(offset,{
   enter:()=>{setControl(true);this.globals.scriptFlags=(this.globals.scriptFlags&~0x4000)>>>0;},
   leave:()=>setControl(false),
  },{depth:source,file});
  this.globals.scriptFlags=(this.globals.scriptFlags|0x4000)>>>0;
  const borrowed=this.frame();
  return ()=>this.frames[current-1]===borrowed&&active();
 }
 /** A3130. Canonical pop owns LIN/EV destruction; native scalar resource
  * handles route to the existing UI/IO owners. No second resource registry. */
 async clearForMode(bindings:{releaseScriptUi?:()=>void;texture:(id:number)=>void;ui:(id:number)=>void;io:(id:number)=>void;call:(address:number)=>void;mode:number;modeFlags:number}){
  const v=this.view,at=(a:number)=>a-BASE,u=(a:number)=>v.getUint32(at(a),true),i=(a:number)=>v.getInt32(at(a),true),d=(a:number,n:number)=>v.setInt32(at(a),n,true),w=(a:number,n:number)=>v.setUint16(at(a),n,true),b=(a:number,n:number)=>v.setUint8(at(a),n),zero=(a:number,n:number)=>this.host.state.globals.fill(0,at(a),at(a)+n);
  if(!v.getUint8(0))return;while(this.host.depth<8)await this.pop(0);
  bindings.releaseScriptUi?.();
  for(let p=0x769b0c;p<0x769d04;p+=84)if(!(u(p-8)&0x80000000)){if(i(p+4)>0){bindings.texture(i(p+4));d(p+4,-1);}if(i(p)>0){bindings.io(i(p));d(p,0);}if(i(p+68)>0){bindings.ui(i(p+68));d(p+68,0);b(p+72,0);}d(p-8,-1);b(p+8,0);}
  for(let p=0x769a78;p<0x769af8;p+=32)if(v.getUint8(at(p+16))){if(v.getBigUint64(at(p-8),true)||v.getBigUint64(at(p),true))throw Error('Native A3130 global EV allocation owner unavailable');b(p+16,0);}
  for(let p=0x769d18;p<0x769d68;p+=40){if(i(p-8)>0){bindings.io(i(p-8));d(p-8,0);}if(i(p)>0){bindings.texture(i(p));d(p,0);}d(p-4,-1);d(p+24,0);b(p+28,0);}
  if(i(0x769e9c)>0){bindings.texture(i(0x769e9c));d(0x769e9c,-1);}for(let n=0;n<8;n++){w(0x76a610+0x150*n,0);zero(0x76a618+0x150*n,8);}
  if(i(0x76a020)>0){bindings.ui(i(0x76a020));d(0x76a020,0);}d(0x76a024,-1);
  for(let p=0x76a0b8;p<0x76a108;p+=16){if(i(p)>0){bindings.io(i(p));d(p,0);}if(i(p+4)>0){bindings.ui(i(p+4));d(p+4,0);}}
  if(i(0x76a2f8)>0){bindings.io(i(0x76a2f8));d(0x76a2f8,0);}if(i(0x76a2fc)>0){bindings.ui(i(0x76a2fc));d(0x76a2fc,0);}w(0x76a2e8,0);b(0x76a315,0);
  if(v.getUint8(at(0x76a171))===1){bindings.texture(i(0x76a160));d(0x76a160,0);if(v.getBigUint64(at(0x76a168),true))throw Error('Native A3130 texture source allocation owner unavailable');}w(0x76a171,0);b(0x76a174,0);
  if(this.globals.scriptFlags&0x2000000){this.globals.scriptFlags=(this.globals.scriptFlags&~0x2000000)>>>0;bindings.call(0xbb950);}if(this.globals.scriptFlags&0x800000){this.globals.scriptFlags=(this.globals.scriptFlags&~0x800000)>>>0;bindings.call(0xf2020);}
  if(i(0x7670a8)>0){bindings.ui(i(0x7670a8));d(0x7670a8,0);}b(0x760755,0);b(0x769af4,0);w(0x76709b,0);w(0x7670a0,0);this.globals.scriptFlags=(this.globals.scriptFlags&0x101000)>>>0;b(0x769dbc,0);b(0x769dd4,0);
  for(const a of [0xe3390,0xe3210,0xe3260,0xe34f0])bindings.call(a);zero(0x769ebc,3);zero(0x766c00,0x3c0);
  if(bindings.modeFlags&&bindings.mode!==1)b(0x760752,255);b(0x769df5,0);d(0x769af8,-1);d(0x769b00,-1);b(0x76a193,0);
 }
 callbacksAt(depth:number):readonly WorldTrigger[]{this.at(depth);return this.frame(depth).callbacks??[];}
 /** A8450 registry layout. Native EV pointers stay in resource sidecars. */
 installCallbacks(callbacks:readonly WorldTrigger[],depth=this.host.depth){
  if(callbacks.length>64)throw Error('Native callback capacity exceeded');
  const at=this.at(depth);this.frame(depth).callbacks=callbacks.slice();this.view.setUint32(at+3208,callbacks.length,true);
  for(let i=0;i<callbacks.length;i++){
   const c=callbacks[i],p=at+136+48*i;
   this.view.setUint8(p,c.group);this.view.setUint8(p+1,c.id);this.view.setInt16(p+2,c.action,true);this.view.setUint32(p+16,c.entryOffset,true);
   [c.minimum[0],c.minimum[1],c.maximum[0],c.maximum[1],c.centerZ,c.zTolerance].forEach((v,j)=>this.view.setFloat32(p+20+4*j,v,true));
  }
  if(callbacks.length&&this.isBorrowedAt(depth)){
   const owner=this.ownerDepth(depth),target=this.at(owner);
   this.host.state.globals.copyWithin(target+136,at+136,at+136+48*callbacks.length);
   this.view.setUint32(target+3208,callbacks.length,true);this.frame(owner).callbacks=callbacks.slice();
  }
 }
 eventsAt(depth:number):readonly NativeContextEvent[]{this.at(depth);return this.frame(depth).events;}
 /** 09EC26 records mode 4's retained EV slot after 086E70 finishes. */
 retainPlayedEvent(resource:NativeContextResource){
  const current=this.host.depth,owned=this.ownerDepth();
  const index=this.events.findIndex(e=>e.resource===resource);
  if(index<0||this.frame(owned).events[index].resource!==resource)throw Error('Native 09EC26 EV slot unavailable');
  const write=(depth:number)=>{const event=this.frame(depth).events[index];this.writeEvent(depth,index,{...event,flags:(event.flags&255)|0x100});};
  write(current);
  if(current!==owned)write(owned);
 }
 attachCurrent(file:LinFile){const at=this.at();if(this.view.getUint32(at+12,true)!==file.bytecodeOffset)throw Error('Native context file/start mismatch');if(this.frames[this.host.depth])throw Error('Native context already has a resource owner');this.frames[this.host.depth]={file,events:Array.from({length:4},()=>({id:0,flags:0}))};}
 /** A5110 borrows bytes from the chapter PAK. The root VM still belongs to
  * this frame and must be stopped when the frame is popped. */
 installNovelMember(file:LinFile,entryOffset=file.bytecodeOffset){
  if(this.host.depth!==8||this.frames.some(Boolean))throw Error('Native A5110 requires an empty LIN stack');
  decodeLinInstructionAt(file,entryOffset);
  const at=this.at(7);
  this.host.state.globals.fill(0,at,at+STRIDE);
  this.view.setUint32(at+12,file.bytecodeOffset,true);
  this.view.setUint32(at+16,entryOffset,true);
  this.view.setUint32(at+24,file.textOffset,true);
  this.view.setUint8(at+28,1);
  this.view.setUint32(0x76a400-BASE,0,true);
  this.view.setUint8(0x7670a0-BASE,1);
  this.globals.scanLimit=8;
  this.frames[7]={file,externalFile:true,events:Array.from({length:4},()=>({id:0,flags:0}))};
  this.setDepth(7);
 }
 private writeEvent(depth:number,index:number,event:NativeContextEvent){const at=this.at(depth)+56+index*16;this.view.setUint16(at+8,event.id,true);this.view.setUint16(at+10,event.flags,true);this.frame(depth).events[index]={...event};}
 borrow(entryOffset:number,sourceDepth=this.host.depth){const parent=this.host.depth;if(parent<=0||parent>=8)throw Error('Native script context stack overflow');const frame=this.frame(sourceDepth),source=this.at(sourceDepth);if(frame.closing||sourceDepth<parent||entryOffset<frame.file.bytecodeOffset||entryOffset>frame.file.bytecodeEnd)throw Error('Invalid native borrowed entry');const depth=parent-1,target=this.at(depth);this.setDepth(depth);this.host.state.globals.copyWithin(target,source,source+STRIDE);this.frames[depth]={file:frame.file,events:frame.events.map(e=>({...e})),io:frame.io};this.view.setUint32(target+16,entryOffset,true);this.view.setUint32(target+3208,0,true);this.view.setUint8(target+28,1);}
 /** A03A0 borrows the parent file and VM execution with a distinct PC slot.
  * A5B30 drops only this slot; the parent retains its release callback. */
 borrowExecution(resume:number,entry:number,sourceDepth=this.host.depth){
  const depth=this.host.depth,{file,execution}=this.frame();
  if(!execution||!Number.isInteger(resume)||resume<file.bytecodeOffset||resume>file.bytecodeEnd)throw Error('Native switch parent execution invalid');
  this.borrow(entry,sourceDepth);
  this.view.setUint32(this.at(depth)+16,resume,true);
  this.frame().execution={...execution,script:this.coordinates,released:undefined};
  this.frame().worldCallback=this.frame(sourceDepth).worldCallback;
 }
 popBorrowedExecution(){
  const depth=this.host.depth,at=this.at(),f=this.frame();
  if(!this.borrowed||!f.execution)throw Error('Native switch borrowed execution missing');
  this.removeBorrowed(depth,at,f);
  return this.pc;
 }
 private removeBorrowed(depth:number,at:number,f:Frame){
  this.cancelLoads();f.closing=true;this.setDepth(depth+1);
  this.globals.scriptFlags=(this.globals.scriptFlags&~0x4000)>>>0;
  this.view.setBigUint64(at+32,0n,true);this.frames[depth]=undefined;
 }
 setPendingIo(io:Promise<void>){this.frame().io=io;}
 async pop(mode:0|1=0){if(mode!==0)throw Error('Native global mode1 context graphics cleanup not restored');const depth=this.host.depth,at=this.at(),f=this.frame();if(this.borrowed){this.removeBorrowed(depth,at,f);return;}if(this.view.getInt32(at+8,true)>0&&!f.io)throw Error('Native pending script IO owner missing');this.cancelLoads();f.closing=true;this.setDepth(depth+1);
  const errors:unknown[]=[];
  try{f.execution?.released?.();}catch(error){errors.push(error);}
  if(f.io){try{await f.io;}catch(error){errors.push(error);}finally{this.view.setUint32(at+8,0,true);}}
  for(const [index,event] of f.events.entries()){
   const releasing=f.eventReleases?.get(event.id);
   if(releasing){try{await releasing;}catch(error){errors.push(error);}continue;}
   if(!event.id||!event.resource||f.eventPending?.has(event.id))continue;
   try{await event.resource.dispose();}catch(error){errors.push(error);}
   finally{event.resource=undefined;this.view.setBigUint64(at+56+index*16,0n,true);}
  }
   if(depth+1<8&&this.view.getUint16(at,true)===0&&this.view.getUint16(at+2,true)===0&&[101,104].includes(this.view.getUint16(at+4,true))){const parent=this.at(depth+1);this.view.setUint16(0x7b972c-BASE,this.view.getUint16(parent,true),true);this.view.setUint32(0x7b972e-BASE,this.view.getUint32(parent+2,true),true);}
  this.globals.scriptFlags=(this.globals.scriptFlags&~0x4000)>>>0;this.view.setBigUint64(at+32,0n,true);this.frames[depth]=undefined;
  if(errors.length===1)throw errors[0];
  if(errors.length)throw new AggregateError(errors,'Native LIN context cleanup failed');
 }
 async pushOwned(ids:[number,number,number],current:()=>boolean=()=>true){const generation=this.loadGeneration,previousDepth=this.host.depth,previous=this.frames[previousDepth],file=loadedLin(await this.load(scriptName(ids)));if(!current()||generation!==this.loadGeneration||this.host.depth!==previousDepth||this.frames[previousDepth]!==previous||previous?.closing)throw Error('Native script load cancelled by context change');if(this.host.depth===8){this.host.commit(ids,file,'load');this.attachCurrent(file);return;}
  const depth=this.host.depth-1;if(depth<0)throw Error('Native script context stack overflow');const at=this.at(depth);this.setDepth(depth);this.host.state.globals.fill(0,at,at+STRIDE);ids.forEach((id,i)=>{this.view.setUint16(at+2*i,id,true);this.view.setUint16(0x7b972c-BASE+2*i,id,true);});this.view.setUint32(at+12,file.bytecodeOffset,true);this.view.setUint32(at+16,file.bytecodeOffset,true);this.view.setUint32(at+24,file.textOffset,true);this.view.setUint32(0x76a400-BASE,0,true);this.frames[depth]={file,events:Array.from({length:4},()=>({id:0,flags:0}))};initializeNativeLinLoad(this.globals);
  this.view.setUint8(0x769df5-BASE,0); // A5DC0@A5E53, only on a new owned load.
 }
 /** 09CD20 replaces the whole LIN stack, including active borrowed callbacks.
  * The ScriptSession survives its own replacement, but other pops stop it. */
 async replaceRoot(machine:LinMachine,ids:[number,number,number],file:LinFile,signal:AbortSignal){
  signal.throwIfAborted();
  const first=this.host.depth;
  if(first<0||first>=8||this.view.getUint8(this.at(7)+28))
   throw Error('Native 09CD20 requires an owned root LIN');
  let executingOwner:Frame|undefined;
  for(let depth=first;depth<=7;depth++){
   const frame=this.frame(depth);
   if(frame.closing||(!executingOwner&&frame.execution?.machine!==machine))
    throw Error('Native 09CD20 requires the active LIN and its borrowed contexts');
   if(!executingOwner&&!this.view.getUint8(this.at(depth)+28))executingOwner=frame;
  }
  // A5B30 unwinds parent owners too, including cutscenes loaded by A5DC0.
  executingOwner!.execution!.released=undefined;
  for(let depth=first;depth<=7;depth++){
   const generation=this.loadGeneration+1;
   await this.pop(0);
   signal.throwIfAborted();
   if(this.loadGeneration!==generation||this.host.depth!==depth+1)
    throw Error('Native LIN replacement cancelled by context change');
  }
  this.host.commit(ids,file);
  this.attachCurrent(file);
 }
 private isBorrowedAt(depth:number){return this.view.getUint8(this.at(depth)+28)===1&&!this.frame(depth).externalFile;}
 private ownerDepth(depth=this.host.depth){
  if(!this.isBorrowedAt(depth))return depth;
  const source=this.at(depth),ids=[0,2,4];
  for(let d=depth+1;d<8;d++){
   const at=this.at(d);
   if((!this.view.getUint8(at+28)||this.frames[d]?.externalFile)&&ids.every(i=>this.view.getUint16(at+i,true)===this.view.getUint16(source+i,true))){this.frame(d);return d;}
  }
  throw Error('Native borrowed EV has no matching owned ancestor');
 }
 /** AF910 releases the EV of the matching owned LIN, including borrowed aliases. */
 releaseEvent(id:number):Promise<void>|undefined{
  if(id===0)return;
  const owner=this.ownerDepth(),frame=this.frame(owner),index=frame.events.findIndex(event=>event.id===id);
  if(index<0)return;
  if(frame.eventPending?.has(id))throw Error('Native AF910 EV load still pending');
  const existing=frame.eventReleases?.get(id);
  if(existing)return existing;
  const resource=frame.events[index].resource;
  const clear=()=>{
   for(let depth=0;depth<=owner;depth++){
    const candidate=this.frames[depth],alias=candidate?.events[index];
    if(!alias||alias.id!==id||alias.resource!==resource)continue;
    if(depth===owner?candidate!==frame:this.view.getUint8(this.at(depth)+28)!==1)continue;
    const handle=this.at(depth)+56+index*16;
    this.view.setBigUint64(handle,0n,true);
    this.writeEvent(depth,index,{id:0,flags:alias.flags});
   }
   frame.eventFailures?.delete(id);
  };
  if(!resource){clear();return;}
  const releases=frame.eventReleases??=new Map();
  const release=Promise.resolve().then(()=>resource.dispose()).finally(()=>{
   try{clear();}finally{releases.delete(id);}
  });
  releases.set(id,release);
  return release;
 }
 /** A8220/09E540 followed by A8180 when dispatch must wait for a normal
  * load. The same async command barrier includes A8180 before LIN resumes. */
 async loadEvent(id:number,create:(id:number)=>Promise<NativeContextResource>,registerCallbacks?:(event:NativeContextEvent,depth:number)=>Promise<void>|void,prepareBeforeDispatch=false){
  const current=this.host.depth,owned=this.ownerDepth(),frame=this.frame(owned),caller=this.frame(current);
  const events=frame.events,prepass=!!(this.globals.world.flags&0x100000),temporary=this.borrowed&&!prepass;
  const prepare=prepass||temporary||prepareBeforeDispatch;
  if(frame.eventFailures?.has(id))throw frame.eventFailures.get(id);
  if(frame.eventPending?.has(id)||frame.eventReleases?.has(id))throw Error('Native EV resource preparation or release is still pending');
  let slot=events.findIndex(e=>e.id===id);
  let event:NativeContextEvent;
  if(slot>=0){
   event=events[slot];
   if(id&&!event.resource)throw Error('Native EV resource still pending or failed');
   if(!prepare||!(event.flags&1)){
    if(temporary)for(let i=0;i<4;i++)this.writeEvent(current,i,events[i]);
    return event;
   }
   event={...event};
  }else{
   slot=events.findIndex(e=>e.id===0);
   if(slot<0)throw Error('Native EV slot capacity4 exceeded');
   if(!Number.isInteger(id)||id<=0||id>65535)throw Error('Invalid native EV ID');
   event={id,flags:1};
   this.writeEvent(owned,slot,event);
  }
  const pending=frame.eventPending??=new Set();pending.add(id);
  const valid=()=>!frame.closing&&this.frames[owned]===frame&&!caller.closing&&this.frames[current]===caller;
  try{
   if(temporary)this.globals.world.flags=(this.globals.world.flags|0x100000)>>>0;
   const resource=event.resource??await create(id);
   if(!resource||typeof resource.prepare!=='function'||typeof resource.dispose!=='function')throw Error('Native EV resource lifecycle required');
   event.resource=resource;
   if(!valid())throw Error('Native EV load cancelled by context change');
   this.writeEvent(owned,slot,event);
   if(prepare){
    await resource.prepare();
    if(!valid())throw Error('Native EV preparation cancelled by context change');
    event.flags&=0xff00;this.writeEvent(owned,slot,event);
    if(current!==owned&&!temporary)this.writeEvent(current,slot,event);
    if(resource.flags&4){
     if(!registerCallbacks)throw Error('Native A8450 event callback registry owner missing');
     // 09E540 calls A8220 on the owned ancestor in this branch. A8450
     // resets that frame's PC and does not copy its callback table to the caller.
     await registerCallbacks(event,temporary?owned:current);
     if(!valid())throw Error('Native EV callback registration cancelled by context change');
    }
   }
  }catch(error){
   if(!valid()){
    try{await event.resource?.dispose();}
    finally{if(this.frames[owned]===frame&&frame.events[slot].id===id)this.writeEvent(owned,slot,{id:0,flags:0});}
   }else (frame.eventFailures??=new Map()).set(id,error);
   throw error;
  }finally{
   pending.delete(id);
   if(temporary)this.globals.world.flags=(this.globals.world.flags&~0x100000)>>>0;
  }
  if(temporary)for(let i=0;i<4;i++)this.writeEvent(current,i,events[i]);
  return event;
 }
}


