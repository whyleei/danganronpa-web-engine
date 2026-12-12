import {loadedLin,type LinSource} from '../formats/lin.ts';
import {LinMachine,type LinHost,type LinEvent,type LinInitialState} from './lin-machine.ts';
import {consumeNativeScriptDelay,initializeNativeLinLoad,nativeScriptFadeBlocked} from './native-script-globals.ts';
import {NativeEventFile,type MScriptRecord} from './scene-data.ts';
import {controlNativeEventTime,NativeEventTimeline,type EventDispatchClock,type EventTimelineCallbacks,type NativeEventTimeControl} from './event-timeline.ts';
import {NativeEventDataResource} from './native-event-resource.ts';
import {scriptName} from './script-host.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {DialogueHost,DialogueInput} from './dialogue-host.ts';

export type EventScriptAdapters={
 contexts?:NativeScriptContexts;
 scriptRequested?:(record:MScriptRecord)=>void;
 scriptStarted?:(record:MScriptRecord)=>void;
 loadScript(name:string):Promise<LinSource>;
 createHost():LinHost;
 dialogueBusy():boolean;
 /** Optional shared dialogue owner. The simulation supplies consumed input edges. */
 dialogue?:DialogueHost;
 takeDialogueInput?:()=>DialogueInput;
 updateModal?:(delta:number,input:DialogueInput)=>boolean;
 afterScriptPump?:(delta:number)=>void;
 beforeScriptDispatch?:(delta:number,machine:LinMachine)=>void;
 animation?:EventTimelineCallbacks['animation'];
 animationEnd?:EventTimelineCallbacks['animationEnd'];
 staticChunks?:EventTimelineCallbacks['staticChunks'];
 timeControl?:NativeEventTimeControl;
 /** An inline EV starts below a live parent LIN and can only run its children. */
 parentDepth?:number;
};
/** Shared event-owned LIN stack, recovered from 086BC0/074DA0/A5DC0.
 * Caller must establish the event owner/mode and its resources first. This
 * does NOT substitute for 7028 mode1's fade/mode lifecycle or native boot.
 * Animation tracks require an explicit recovered backend; unknown effects
 * remain stops. A recording callback alone does not implement an EV scene. */
export class EventScriptSession {
 readonly timeline:NativeEventTimeline;
 readonly work:Int32Array;readonly flags:Uint32Array;
 readonly trace:{frame:number;effect:string;script?:[number,number,number];pc?:number;event?:LinEvent}[]=[];
 phase:'ready'|'running'|'loading'|'blocked'|'faulted'|'complete'|'stopped'='ready';
 error?:string;
 private stack:{machine:LinMachine;host:LinHost;script:[number,number,number]}[]=[];
 private adapters:EventScriptAdapters;private task?:Promise<void>;private generation=0;private frame=0;
 private suspendedSample?:{delta:number;frame:number};
 private profile?:{parent:LinMachine;child?:LinMachine;returned:()=>void};
 private scriptState:Pick<LinInitialState,'work'|'flags'|'nativeGlobals'|'nativeBoot'|'chaserSlots'>;
 constructor(file:NativeEventFile,state:Pick<LinInitialState,'work'|'flags'|'nativeGlobals'|'nativeBoot'|'chaserSlots'>,adapters:EventScriptAdapters,dispatchClock?:EventDispatchClock){
  if(state.nativeGlobals?.contextOwner&&state.nativeGlobals.contextOwner!==adapters.contexts)throw Error('Legacy EventScriptSession cannot own canonical native contexts');
  if(adapters.contexts&&adapters.contexts.globals!==state.nativeGlobals)throw Error('Event session native globals/context mismatch');
  if(!(state.work instanceof Int32Array)||state.work.length!==48||!(state.flags instanceof Uint32Array)||state.flags.length!==64)throw new Error('Explicit event script state required');
  this.work=state.work;this.flags=state.flags;this.scriptState=state;this.adapters=adapters;
  this.timeline=new NativeEventTimeline(file,{dialogueBusy:()=>adapters.dialogueBusy()||!!adapters.dialogue?.busy,script:r=>this.request(r),animation:adapters.animation,animationEnd:adapters.animationEnd,staticChunks:adapters.staticChunks},dispatchClock,adapters.timeControl);
 }
 get machine(){return this.adapters.contexts?this.activeContext?.machine:this.stack.at(-1)?.machine;}
 private get activeContext(){return this.contextDepth>0?this.adapters.contexts?.execution:undefined;}
 private get loading(){return this.phase==='loading';}
 get preparing(){return this.loading;}
 private record(entry:(typeof this.trace)[number]){this.trace.push(entry);if(this.trace.length>2048)this.trace.shift();}
 get contextDepth(){return this.adapters.contexts?(this.adapters.parentDepth??8)-this.adapters.contexts.host.depth:this.stack.reduce((n,c)=>n+c.machine.contextDepth,0);}
 private get stackFull(){return this.adapters.contexts?this.adapters.contexts.host.depth<=0:this.contextDepth>=8;}
 start(delta:number,frame:number){if(this.phase!=='ready')throw new Error('Event session already started');this.timeline.start(delta,frame);this.phase='running';}
 private request(record:MScriptRecord){
  if(this.phase!=='running'||this.stackFull)throw new Error('Native event script context stack overflow/busy');
  this.adapters.scriptRequested?.(record);
  this.loadOwnedScript([...record.script],()=>this.adapters.scriptStarted?.(record));
 }
 /** ADFE0 uses the same A5DC0 owned stack as an MSCRIPT, without advancing
  * the EV track's script-start marker. */
 openProfile(ids:[number,number,number],parent:LinMachine,returned:()=>void){
  if(this.activeContext?.machine!==parent||this.profile||this.phase!=='running'||this.stackFull)
   throw Error('Native ADFE0 cannot open an owned LIN profile');
  const profile:NonNullable<EventScriptSession['profile']>={parent,returned};
  this.profile=profile;
  this.loadOwnedScript(ids,machine=>{profile.child=machine;});
 }
 private loadOwnedScript(ids:[number,number,number],started:(machine:LinMachine)=>void){
  const token=++this.generation;this.phase='loading';
  this.record({frame:this.frame,effect:'load-script',script:ids});
  const contexts=this.adapters.contexts;
  this.task=Promise.resolve().then(async()=>{if(contexts){await contexts.pushOwned(ids);return contexts.file;}return loadedLin(await this.adapters.loadScript(scriptName(ids)));}).then(file=>{
   if(token!==this.generation)return;
   const host=this.adapters.createHost();
   const routed:LinHost={
    execute:(c,m)=>{const effect=this.adapters.dialogue?.execute(c,m)??host.execute(c,m);if(effect)return effect;if(c.opcode===0x7029){
     const id=c.operands[0]*256+c.operands[1],mode=c.operands[2];
     if(mode>1)return {yield:false};
     if(contexts&&this.adapters.timeControl){
      const resource=contexts.eventForTimeControl(id);
      if(!(resource instanceof NativeEventDataResource))throw Error('Native 09EDB0 event clock owner unavailable');
      controlNativeEventTime(resource.timeControl,mode);
     }else this.timeline.control(mode);
     this.record({frame:this.frame,effect:'event-control:'+id+','+mode,pc:c.offset});return {yield:false};
    }return undefined;},
    readFlag:id=>host.readFlag?.(id),
    pushBorrowedContext:(resume,entry,sourceDepth)=>{if(this.stackFull)throw new Error('Native event script context stack overflow');if(contexts)contexts.borrowExecution(resume,entry,sourceDepth);else host.pushBorrowedContext?.(resume,entry,sourceDepth);},
    popBorrowedContext:()=>contexts?contexts.popBorrowedExecution():host.popBorrowedContext?.(),resetContexts:()=>host.resetContexts?.(),teardown:host.teardown
   };
   const machine=new LinMachine(file,{...this.scriptState,stateOwnership:'shared',host:routed,scriptHost:true});if(contexts)contexts.bindExecution(machine,host);else{if(machine.nativeGlobals)initializeNativeLinLoad(machine.nativeGlobals);this.stack.push({machine,host,script:ids});}started(machine);this.phase='running';
  }).catch(e=>{if(token===this.generation){this.phase='faulted';this.error=(e as Error).message;}});
 }
 /** 09E860 pumps only the parent's EV tasks. Normal A3DB0 executes an opened
  * child on a following sample, after the original parent command yields. */
 updateInlineTimeline(delta:number,frame:number){
  if(this.adapters.parentDepth===undefined||this.contextDepth!==0||this.phase!=='running')
   throw Error('Native 086E70 inline timeline requires its parent LIN');
  this.frame=frame;
  return this.timeline.update(delta,frame);
 }
 /** One simulation update; loading holds event time. Native event pump runs
  * before the LIN dispatch. Render cadence is deliberately not involved. */
 update(delta:number,frame:number,options:{holdScript?:boolean;holdTimeline?:boolean;dialogueInput?:DialogueInput;acknowledging?:boolean}={}):LinEvent|undefined{
  if(this.phase!=='running')return;const resume=this.suspendedSample;if(resume){delta=resume.delta;frame=resume.frame;this.suspendedSample=undefined;}this.frame=frame;
  let pumped=false;
  try{
   if(!resume&&!options.holdTimeline)this.timeline.update(delta,frame);if(this.loading){this.suspendedSample={delta,frame};return;}if(options.holdScript)return;
   const context=this.adapters.contexts?this.activeContext:this.stack.at(-1);
   pumped=!!context;
   if(this.adapters.parentDepth===undefined){
    const input=options.dialogueInput??this.adapters.takeDialogueInput?.()??{};
    if(this.adapters.updateModal?.(delta,input)||this.adapters.dialogue?.updateScript(delta,input).hold)return;
   }
   if(context){const vm=context.machine;if(vm.nativeGlobals&&nativeScriptFadeBlocked(vm.nativeGlobals))return {kind:'yield',offset:vm.pc,reason:'script-fade'};if(consumeNativeScriptDelay(this.work,delta))return {kind:'yield',offset:vm.pc,reason:'script-delay'};
    if(!options.acknowledging)this.adapters.beforeScriptDispatch?.(delta,vm);
    const event=vm.run(2048).event;
    if(this.adapters.contexts)this.adapters.contexts.pc=vm.pc;this.record({frame,effect:'script-update',script:context.script,pc:vm.pc,event});
    if(event.kind==='teardown'){
     if(this.adapters.parentDepth!==undefined)throw Error('Native inline MSCRIPT must return to its parent LIN');
     pumped=false;
     this.phase='loading';const token=this.generation;
     this.task=Promise.resolve().then(async()=>{
      if(token!==this.generation)return;
      await context.host.teardown!();
      if(token!==this.generation)return;
      if(this.adapters.contexts&&this.contextDepth)throw Error('Native A3130 left live EV LIN contexts');
      this.stack=[];this.phase=this.timeline.activeCount?'running':'complete';
     }).catch(error=>{if(token===this.generation){this.phase='faulted';this.error=error instanceof Error?error.message:String(error);}});
    }else if(event.kind==='return'){
     const contexts=this.adapters.contexts;
     if(contexts){
      this.phase='loading';const token=this.generation;
      this.task=contexts.pop(0).then(()=>{
       if(token!==this.generation)return;
       const profile=this.profile;
       if(profile?.child===vm){
        if(contexts.execution?.machine!==profile.parent)throw Error('Native AEEB0 profile parent LIN no longer owns the active context');
        this.profile=undefined;profile.returned();
       }
       this.phase='running';
      }).catch(e=>{if(token===this.generation){this.phase='faulted';this.error=(e as Error).message;}});
     }else{context.host.resetContexts?.();this.stack.pop();}
    }
    else if(event.kind==='blocked'){this.phase='blocked';this.error=event.reason;}
    else if(event.kind==='transition'||event.kind==='call'){this.phase='blocked';this.error='Event-owned script call/replacement not recovered';}
    if(!this.loading&&!this.timeline.activeCount&&!this.contextDepth)this.phase='complete';
    return event;
   }
   if(!this.timeline.activeCount)this.phase='complete';
  }catch(e){this.phase='faulted';this.error=(e as Error).message;}
  finally{if(pumped&&this.phase!=='blocked'&&this.phase!=='faulted')this.adapters.afterScriptPump?.(delta);}
 }
 completeMovie(offset:number){if(this.phase!=='running'||!this.machine)throw new Error('Event session has no active movie');this.machine.completeMovie(offset);}
 async settled(){await this.task;}
 stop(){if(this.phase==='stopped')return;++this.generation;this.phase='stopped';this.profile=undefined;
  if(this.adapters.parentDepth===undefined||this.contextDepth>0)this.adapters.contexts?.cancelLoads();
  if(this.adapters.parentDepth===undefined)this.adapters.dialogue?.reset();
  for(const c of this.stack)c.host.resetContexts?.();this.stack=[];}
}
