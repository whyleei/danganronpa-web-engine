import type {DialogueHost,DialogueInput} from './dialogue-host.ts';
import type {EventScriptAdapters} from './event-script-session.ts';
import {EventScriptSession} from './event-script-session.ts';import {NativeTaskStack} from './native-task-stack.ts';import {loadNativeEventResource,type NativeEventDataResource} from './native-event-resource.ts';import type {NativeScriptContexts} from './native-script-context.ts';import type {NativeSceneTables,SceneAnimationRecord} from './scene-data.ts';import type {NativeGameState} from './native-game-state.ts';import type {LinHost,LinEvent} from './lin-machine.ts';
import type {NativeEventSample} from './event-timeline.ts';
import {endNativeEventModel,eventModelName,releaseNativeEventModel,sampleNativeEventModel,type NativeEventModelBindings} from './native-event-model.ts';
import {endNativeEventCharacter,eventCharacterName,sampleNativeEventCharacter,type NativeEventCharacterBindings} from './native-event-character.ts';
import {endNativeEventSound,sampleNativeEventSound,type EventSoundBindings} from './native-event-sound.ts';
import {endNativeEventParticle,nativeEventParticleName,sampleNativeEventParticle,type NativeEventParticleBindings} from './native-event-particle.ts';
import type {NativeContextCommands} from './native-context-commands.ts';
import {nativeEventMapName} from './native-map-table.ts';
type EventPlacements=Pick<NativeContextCommands,'prepareEventPlacements'|'startEventPlacements'>;
type EventUiClock=Readonly<{delta:number;frame:number}>;
type UiSubmission={prepared:number;gpuDraws:number};
type PreparedUiSubmission={submit:()=>UiSubmission;glyphCursor?:readonly [number,number];deferred?:boolean};
type PrepareUiSubmission=(clock:EventUiClock,glyphs:DialogueHost|null)=>PreparedUiSubmission;
type UiSubmissionLease={prepare:PrepareUiSubmission;dispose:()=>void};
/** 086C40's48-byte installed mode owner. LIN execution and EV timing remain
 * in EventScriptSession/NativeScriptContexts/NativeEventTimeline; this class
 * only restores the original mode callbacks and their6-entry native stack. */
export class NativeEventRuntimeMode {
 readonly memory=new Uint8Array(48);readonly task=new NativeTaskStack<NativeEventRuntimeMode>(6,this);readonly trace:string[]=[];readonly contexts:NativeScriptContexts;
 session:EventScriptSession|null=null;resource:NativeEventDataResource|null=null;lastEvent?:LinEvent;
 lastUiSubmission?:UiSubmission&EventUiClock;
 private runtime:DataView;private view=new DataView(this.memory.buffer);private tables:NativeSceneTables;private game:NativeGameState;private load:(path:string)=>Promise<Uint8Array>;private host:()=>LinHost;private dialogueBusy:()=>boolean;private dialogue?:DialogueHost;private takeDialogueInput?:()=>DialogueInput;private call:(address:number,...args:number[])=>void;private requestMode:(mode:number,submode:number,flags:number)=>void;private previous:()=>{mode:number;submode:number};private generation=0;private clock={delta:32,frame:0};private suspended=false;private closing?:Promise<void>;
 private updateModal?:(delta:number,input:DialogueInput)=>boolean;
 private advanceUiPlayback?:()=>void;
 private advanceScriptUi?:(delta:number)=>void;
 private afterScriptPump?:(delta:number)=>void;
 private beforeScriptDispatch?:EventScriptAdapters['beforeScriptDispatch'];
 private scriptUiPending?:()=>boolean;
 private stageUiGeometry?:(clock:EventUiClock,glyphs:DialogueHost|null)=>void;
 private prepareUiSubmission?:PrepareUiSubmission;
 private loadUiSubmission?:()=>Promise<UiSubmissionLease>;
 private uiSubmission?:UiSubmissionLease;
 private finishScripts?:()=>void|Promise<void>;
 private finishing?:Promise<void>;
 private finishReady=false;
 private finishError?:Error;
 private eventMapReady?:(file:string)=>boolean;
 private prepareEventMap?:(name:string,current:()=>boolean)=>Promise<void>;
 private eventModels?:NativeEventModelBindings;
 private eventCharacters?:NativeEventCharacterBindings;
 private eventSound?:EventSoundBindings;
 private eventParticles?:NativeEventParticleBindings;
 private eventPlacements?:EventPlacements;
 constructor(memory:Uint8Array,contexts:NativeScriptContexts,tables:NativeSceneTables,game:NativeGameState,load:(path:string)=>Promise<Uint8Array>,bindings:{
  host:()=>LinHost;
  dialogueBusy:()=>boolean;
  dialogue?:DialogueHost;
  takeDialogueInput?:()=>DialogueInput;
  updateModal?:(delta:number,input:DialogueInput)=>boolean;
  advanceUiPlayback?:()=>void;
  advanceScriptUi?:(delta:number)=>void;
  afterScriptPump?:(delta:number)=>void;
  beforeScriptDispatch?:EventScriptAdapters['beforeScriptDispatch'];
  scriptUiPending?:()=>boolean;
  stageUiGeometry?:(clock:EventUiClock,glyphs:DialogueHost|null)=>void;
  prepareUiSubmission?:PrepareUiSubmission;
  loadUiSubmission?:()=>Promise<UiSubmissionLease>;
  eventMapReady?:(file:string)=>boolean;
  prepareEventMap?:(name:string,current:()=>boolean)=>Promise<void>;
  eventModels?:NativeEventModelBindings;
  eventCharacters?:NativeEventCharacterBindings;
  eventSound?:EventSoundBindings;
  eventParticles?:NativeEventParticleBindings;
  eventPlacements?:EventPlacements;
  call:(address:number,...args:number[])=>void;
  finishScripts?:()=>void|Promise<void>;
  requestMode:(mode:number,submode:number,flags:number)=>void;
  previous:()=>{mode:number;submode:number};
 }){
  if(bindings.prepareUiSubmission&&bindings.loadUiSubmission)throw Error('Native event UI submission owner already supplied');
  this.runtime=new DataView(memory.buffer,memory.byteOffset,memory.length);
  this.contexts=contexts;this.tables=tables;this.game=game;this.load=load;
  this.host=bindings.host;this.dialogueBusy=bindings.dialogueBusy;this.dialogue=bindings.dialogue;
  this.takeDialogueInput=bindings.takeDialogueInput;this.updateModal=bindings.updateModal;this.advanceUiPlayback=bindings.advanceUiPlayback;
  this.advanceScriptUi=bindings.advanceScriptUi;
  this.afterScriptPump=bindings.afterScriptPump;
  this.beforeScriptDispatch=bindings.beforeScriptDispatch;
  this.scriptUiPending=bindings.scriptUiPending;
  this.stageUiGeometry=bindings.stageUiGeometry;
  this.prepareUiSubmission=bindings.prepareUiSubmission;
  this.loadUiSubmission=bindings.loadUiSubmission;
  this.call=bindings.call;this.requestMode=bindings.requestMode;this.previous=bindings.previous;
  this.finishScripts=bindings.finishScripts;
  this.eventMapReady=bindings.eventMapReady;
  this.prepareEventMap=bindings.prepareEventMap;
  this.eventModels=bindings.eventModels;
  this.eventCharacters=bindings.eventCharacters;
  this.eventSound=bindings.eventSound;
  this.eventParticles=bindings.eventParticles&&{...bindings.eventParticles,pose:bindings.eventParticles.pose??bindings.eventCharacters?.pose};
  this.eventPlacements=bindings.eventPlacements;
 }
 setClock(delta:number,frame:number){if(!Number.isInteger(delta)||delta<0||delta>192||!Number.isSafeInteger(frame)||frame<0)throw Error('Native EV mode clock invalid');if(!this.suspended)this.clock={delta,frame};}
 get preparing(){return this.session?.phase==='loading';}
 async settled(){await this.session?.settled();await this.finishing;}
 private returnToPreviousMode(phase:number){
  if(phase===0){
   this.memory[39]=0;
   const finish=this.finishScripts?this.finishScripts():this.call(0xa2b40,0);
   if(finish)this.finishing=finish.then(()=>{this.finishReady=true;},error=>{this.finishError=new Error(error instanceof Error?error.message:String(error),{cause:error});});
   else this.finishReady=true;
  }else if(phase===1){
   if(this.finishError)throw this.finishError;
   if(!this.finishReady)return 0;
   for(let i=0;i<3;i++)this.runtime.setUint16(0x7b972c-0x760750+2*i,this.runtime.getUint16(0x7ecad2-0x760750+2*i,true),true);
   const p=this.previous();this.requestMode(p.mode,p.submode,1024);this.task.pop();
  }
  return 0;
 }
 private dialogueUiClock?:{delta:number;frame:number};
 private lastDialogueUiFrame=-1;
 /** A47A0 reads outstanding work in the canonical LIN storage before
  * allowing 0869F0 to count down or accept a skip. */
 private mayCheckEventSkip(){
  const r=this.runtime,at=(a:number)=>a-0x760750;
  const d=(a:number)=>r.getInt32(at(a),true),b=(a:number)=>r.getUint8(at(a));
  const f=d(0x76075a);
  if((f&0x1800000)===0x1800000||b(0x76a193)===1||(d(0x76075c)&0x8000000)||(f&0x10000000)||b(0x76a41c))return false;
  const remaining=d(0x76a414);
  if(remaining>0){r.setInt32(at(0x76a414),remaining-this.clock.delta,true);return false;}
  for(let i=b(0x760751);i<8;i++){
   const context=0x760760+i*3216;
   if(d(context+8)>0)return false;
   for(let j=0;j<4;j++){
    const callback=context+j*16;
    if(r.getUint16(at(callback+64),true)&&b(callback+66)===1)return false;
   }
  }
  for(let p=0x769d10;p<0x769d60;p+=40)if(d(p)>0)return false;
  for(let p=0x76a0b8;p<0x76a108;p+=16)if(d(p)>0||r.getInt8(at(p+12))>0)return false;
  for(const p of [0x769ea0,0x769ea4,0x76a014,0x76a010])if(d(p)>0)return false;
  for(let p=0x769b0c;p<0x769c08;p+=84)if(d(p)>0)return false;
  return b(0x76a2e9)!==1;
 }
 private advanceEventSkipGate(){
  if(!this.mayCheckEventSkip())return;
  const r=this.runtime,d=(a:number)=>r.getUint32(a-0x760750,true);
  const delay=this.view.getInt32(32,true);
  if((d(0x80352c)&0x2000000)&&!this.memory[41]&&delay<=0){
   if(d(0x7b9360)&0x100)throw Error('Native0869F0 assisted event skip owner unavailable');
   const flags=this.contexts.globals.world.flags;
   if(!(flags&0xc00000))throw Error('Native086D60 requested event skip owner unavailable');
  }else if(!this.memory[36]){this.task.pop();return;}
  if(delay>0)this.view.setInt32(32,delay-this.clock.delta,true);
 }
 phase(phase:number):void|Promise<void>{
  this.trace.push('086C40:'+phase);
  switch(phase){
   case 0:return this.create();
   case 1:return;
   case 2:return this.start();
   case 3:
    this.lastUiSubmission=undefined;
    this.dialogueUiClock=undefined;
    if(!this.suspended)this.advanceScriptUi?.(this.clock.delta);
    this.update();
    if(!this.suspended)this.dialogueUiClock=this.clock;
    return;
   case 4:return;
   case 5:{
    const sample=this.takeDialogueUiClock();
    if(!sample)return;
    if(this.memory[39])throw Error('Native F2500 event UI branch unavailable');
    // A3A80 captures the current visible glyphs before 07F2D0 animates its records.
    const glyphs=this.contexts.globals.textDelay===0&&this.dialogue?.active&&
      !this.runtime.getUint8(0x76a193-0x760750)&&!this.runtime.getUint8(0x76709a-0x760750)
      ?this.dialogue:null;
    const prepared=this.uiSubmission?this.uiSubmission.prepare(sample,glyphs):this.prepareUiSubmission?.(sample,glyphs);
    if(glyphs&&prepared)this.commitGlyphCursor(prepared.glyphCursor,sample.delta);
    this.advanceUiPlaybackForSample(sample);
    if(prepared){
     const receipt=prepared.submit();
     if(!Number.isSafeInteger(receipt.prepared)||!Number.isSafeInteger(receipt.gpuDraws)||
        receipt.gpuDraws<0||receipt.gpuDraws>receipt.prepared||
        (prepared.deferred?receipt.gpuDraws!==0:receipt.prepared>0&&receipt.gpuDraws===0))
      throw Error('Native UI submission receipt invalid');
     if(!prepared.deferred)this.lastUiSubmission={...sample,...receipt};
     return;
    }
    this.stageUiGeometry?.(sample,glyphs);
    throw Error('Native A3A80 UI submission and final 07F2D0 presentation unavailable');
   }
   case 6:return this.dispose();
   default:throw Error('Native event mode phase unavailable');
  }
 }
 /** AB9A0 copies B88B0's 1/16-pixel cursor and decrements the active hold. */
 private commitGlyphCursor(cursor:PreparedUiSubmission['glyphCursor'],delta:number){
  if(!cursor||cursor.length!==2||!cursor.every(Number.isSafeInteger))throw Error('Native B88B0 glyph cursor unavailable');
  this.runtime.setInt32(0x766bf8-0x760750,Math.trunc(cursor[0]/16),true);
  this.runtime.setInt32(0x766bfc-0x760750,Math.trunc(cursor[1]/16),true);
  const offset=0x76708c-0x760750,ticks=this.runtime.getInt32(offset,true);
  if(ticks>0)this.runtime.setInt32(offset,Math.max(0,ticks-delta),true);
 }
 /** Recovered A3C37–A3C42 and selected 07D0F0/0847F0 playback. Diagnostics
  * can exercise these before presentation is available. One phase 3
  * sample is consumed at most once, including after LIN load suspension. */
 advanceDialogueUiPhase(){
  const sample=this.takeDialogueUiClock();
  if(sample)this.advanceUiPlaybackForSample(sample);
  return sample;
 }
 private takeDialogueUiClock(){
  const sample=this.dialogueUiClock;
  this.dialogueUiClock=undefined;
  if(!sample||sample.frame<=this.lastDialogueUiFrame)return;
  this.lastDialogueUiFrame=sample.frame;
  if(this.memory[38]!==1)return;
  return sample;
 }
 private advanceUiPlaybackForSample(sample:EventUiClock){
  const globals=this.contexts.globals;
  const ticks=globals.textDelay;
  if(ticks>0)globals.textDelay=Math.max(0,ticks-sample.delta);
  this.advanceUiPlayback?.();
 }
 private async prepareEventTasks(resource:NativeEventDataResource,token:number){
  for(const task of resource.runtime.tasks){
   if(task.type===21){
    const name=nativeEventMapName(task.records[0]);
    if(this.prepareEventMap)await this.prepareEventMap(name,()=>token===this.generation);
    else if(!name||!this.eventMapReady?.(name))throw Error('Native 073690 EV map preparation unavailable: '+name);
   }else if(task.type===23){
    const owner=this.eventCharacters;
    if(!owner)throw Error('Native 0735D0 DSOCHR character owner unavailable');
    const name=eventCharacterName(task.records[0]);
    resource.attachConsumer(()=>releaseNativeEventModel(task,owner));
    if(name){
     const id=this.tables.characterByName(name).id;
     new DataView(task.memory.buffer).setInt32(120,id,true);
     await owner.preloadCharacter(id);
     if(token!==this.generation)throw Error('Native DSOCHR character preparation cancelled');
    }
    const banks=new Set(task.records.map(r=>this.tables.characterMotionSetId(eventCharacterName(r,2592))));
    for(const id of banks)if(id>0){
     await owner.preloadMotionSet(id);
     if(token!==this.generation)throw Error('Native DSOCHR motion preparation cancelled');
    }
   }else if(task.type===24){
    const owner=this.eventModels;
    if(!owner)throw Error('Native 0736D0 EVTMDL model owner unavailable');
    const id=this.tables.modelByName(eventModelName(task.records[0])).id;
    new DataView(task.memory.buffer).setInt32(104,id,true);
    resource.attachConsumer(()=>releaseNativeEventModel(task,owner));
    await owner.preload(id);
    if(token!==this.generation)throw Error('Native EVTMDL resource preparation cancelled');
   }else if(task.type===25){
    const owner=this.eventParticles;
    if(!owner)throw Error('Native 073710 EVTPTC shared particle owner unavailable');
    resource.attachConsumer(()=>endNativeEventParticle(task));
    for(const row of task.records){
     const name=nativeEventParticleName(row),id=name?owner.resources.effectId(name):null;
     if(id!==null&&!owner.resources.effects.has(id))await owner.resources.effect(id);
     if(token!==this.generation)throw Error('Native EVTPTC resource preparation cancelled');
    }
   }else if(task.type===26){
    if(!this.eventSound)throw Error('Native 06ED80 EVTSE audio owner unavailable');
    resource.attachConsumer(()=>endNativeEventSound(task));
   }else if(task.type===34||task.type===35||task.type===39){
    if(!this.eventPlacements)throw Error('Native 086B50 posted placement owner unavailable');
    await this.eventPlacements.prepareEventPlacements(resource,task,()=>token===this.generation);
   }else if(task.type!==22&&task.type!==27&&task.type!==28&&task.type!==29){
    throw Error('Native086B50 event task setup unavailable: '+task.type);
   }
  }
 }
 private motionClock(){return {integerDelta:this.clock.delta,floatingDelta:this.runtime.getFloat32(0x802ca0-0x760750,true)};}
 private sampleAnimation(resource:NativeEventDataResource,record:SceneAnimationRecord,sample:NativeEventSample){
  if(record.type==='OBJTYP_EVTCOLOR'){resource.runtime.sampleColor(record,sample,this.runtime);return;}
  if(record.type==='OBJTYP_EVTPTC'){
   const task=resource.runtime.tasks[record.chunk];
   if(!this.eventParticles||!task?.active||task.type!==25||task.records[sample.index]!==record.data)
    throw Error('Native 074C10 EVTPTC task/record mismatch');
   const clock=this.motionClock();
   sampleNativeEventParticle(task,resource.runtime.tasks,sample,this.eventParticles,{...clock,normalizedDelta:Math.fround(clock.floatingDelta/32)});
   return;
  }
  if(record.type==='OBJTYP_EVTSE'){
   const task=resource.runtime.tasks[record.chunk];
   if(!this.eventSound||!task?.active||task.type!==26||task.records[sample.index]!==record.data)
    throw Error('Native 074CC0 EVTSE task/record mismatch');
   sampleNativeEventSound(task,record,sample,this.eventSound);
   return;
  }
  const clock=this.motionClock();
  if(record.type==='OBJTYP_DSOCHR'){
   const task=resource.runtime.tasks[record.chunk];
   if(!this.eventCharacters||!task?.active||task.type!==23||task.records[sample.index]!==record.data)
    throw Error('Native 0749D0 DSOCHR task/record mismatch');
   sampleNativeEventCharacter(task,sample,this.eventCharacters,this.tables,clock,this.contexts.globals.world.flags);
   return;
  }
  if(record.type==='OBJTYP_EVTMDL'){
   const task=resource.runtime.tasks[record.chunk];
   if(!this.eventModels||!task?.active||task.type!==24||task.records[sample.index]!==record.data)
    throw Error('Native 074B30 EVTMDL task/record mismatch');
   sampleNativeEventModel(task,resource.runtime.tasks,sample,this.eventModels,clock);
   return;
  }
  if(record.type!=='OBJTYP_DSOMAP'){resource.runtime.sampleCamera(record,sample);return;}
  const task=resource.runtime.tasks[record.chunk];
  if(!task?.active||task.type!==21||task.records[sample.index]!==record.data)
   throw Error('Native 074E70 map task/record mismatch');
  task.current=record.data;
  new DataView(task.memory.buffer).setUint32(40,sample.flags,true);
  if(sample.setup)return;
  const visible=!(record.data[112]&8)||!(sample.flags&0x19);
  this.runtime.setInt32(0x7ebbc0-0x760750,visible?3:0,true);
 }
 private async create(){if(this.closing)throw Error('Native event mode already disposed');if(this.resource||this.session)throw Error('Native event mode already initialized');if(this.contexts.host.depth!==8)throw Error('Native event mode created before A3130 released old LIN');const token=++this.generation,id=this.runtime.getUint16(0x7ecad0-0x760750,true),resource=await loadNativeEventResource(this.tables,id,this.load,null,this.contexts.eventScripts);if(token!==this.generation){await resource.dispose();throw Error('Native event mode load cancelled');}this.resource=resource;try{await resource.prepare();if(token!==this.generation)throw Error('Native event mode preparation cancelled');await this.prepareEventTasks(resource,token);
   if(token!==this.generation)throw Error('Native event mode preparation cancelled');
   if(this.loadUiSubmission){
    const ui=await this.loadUiSubmission();
    if(token!==this.generation){ui.dispose();throw Error('Native event UI preparation cancelled');}
    this.uiSubmission=ui;
   }
   const staticChunks=new Set(resource.runtime.tasks.filter(task=>task.type===34||task.type===35||task.type===39).map(task=>task.chunk));
   const session=new EventScriptSession(resource.file,{work:this.game.work,flags:this.game.flags,nativeGlobals:this.contexts.globals,nativeBoot:this.game.nativeBoot,chaserSlots:this.game.chaserSlots},{contexts:this.contexts,staticChunks,loadScript:n=>this.load('data/_scr/ha/'+n),createHost:this.host,dialogueBusy:this.dialogueBusy,dialogue:this.dialogue,takeDialogueInput:this.takeDialogueInput,updateModal:this.updateModal,afterScriptPump:this.afterScriptPump,beforeScriptDispatch:this.beforeScriptDispatch,scriptRequested:r=>{const task=resource.runtime.tasks.find(t=>t.chunk===r.chunk&&t.type===29);if(!task)throw Error('Native MSCRIPT runtime task missing');new DataView(task.memory.buffer).setInt32(104,r.index,true);},animation:(r,sample)=>this.sampleAnimation(resource,r,sample),animationEnd:r=>{const task=resource.runtime.tasks[r.chunk];if(r.type==='OBJTYP_EVTMDL')endNativeEventModel(task);if(r.type==='OBJTYP_DSOCHR')endNativeEventCharacter(task,this.eventCharacters!,this.motionClock());if(r.type==='OBJTYP_EVTSE')endNativeEventSound(task);if(r.type==='OBJTYP_EVTPTC')endNativeEventParticle(task);},scriptStarted:r=>this.contexts.eventScripts.started(r.group,r.script)},this.contexts.eventScripts.dispatchClock);this.session=session;resource.attachConsumer(()=>session.stop());this.contexts.activeEvent=resource;this.trace.push('086430-BBB50-0865F0-04B870-086B50');
  }catch(error){try{this.releaseUiSubmission();}finally{await resource.dispose();if(this.resource===resource)this.resource=null;}throw error;}}
 private start(){if(!this.session||!this.resource)throw Error('Native086FA0 event mode not prepared');if(this.session.phase!=='ready')throw Error('Native086FA0 event mode already started');this.eventPlacements?.startEventPlacements(this.resource);this.session.start(this.clock.delta,this.clock.frame);this.resource.runtime.publishCamera(this.runtime);this.game.work[6]=0;this.call(0x25d0,60,0);this.memory[41]=Number(!!(this.runtime.getUint32(0x7ebbb4-0x760750,true)&0x800));this.runtime.setInt32(0x7ebbc0-0x760750,0,true);this.runtime.setInt32(0x802d44-0x760750,0,true);this.view.setUint32(36,65537,true);this.view.setInt32(24,1920,true);
  for(const address of [0x86d90,0x86e20,0x86d80,0x86da0,0x86e20])this.task.push(phase=>{if(address===0x86e20){if(phase===0)this.view.setInt32(28,this.view.getInt32(24,true),true);if(phase===1){const t=this.view.getInt32(28,true);if(t<=0)this.task.pop();else this.view.setInt32(28,Math.max(0,t-this.clock.delta),true);}return 0;}if(address===0x86da0){if(phase===0)this.view.setInt32(32,1920,true);if(phase===2)this.memory[37]=1;else if(phase===1)this.advanceEventSkipGate();return 0;}if(address===0x86d80){if(phase===0&&!(this.contexts.globals.world.flags&0xc00000))this.call(0x2630,15,0);if(phase===1&&!(this.contexts.globals.world.flags&0x400000))this.task.pop();if(phase===2){if(this.contexts.globals.gameFlags!.flags&1)this.call(0xe31d0,0);if(this.memory[40])this.call(0x12a380,1);for(const a of [0xe34f0,0xe3390,0xe3260])this.call(a,0);this.memory[38]=0;this.view.setInt32(24,320,true);this.call(0xf24a0);}return 0;}return this.returnToPreviousMode(phase);});this.trace.push('086FA0-086670-086F00-five-tasks');}
 private update(){const session=this.session;if(!session)throw Error('Native086BC0 session missing');if(session.preparing){this.suspended=true;return;}if(!this.suspended&&this.memory[37])new Uint8Array(this.runtime.buffer,this.runtime.byteOffset+0x803518-0x760750,0x214).fill(0);if(this.memory[36]===1&&this.memory[39]){this.task.pump();return;}this.lastEvent=session.update(this.clock.delta,this.clock.frame,{holdTimeline:this.memory[36]!==1,holdScript:this.scriptUiPending?.()});if(session.phase!=='faulted')this.resource?.runtime.publishCamera(this.runtime);if(session.preparing){this.suspended=true;return;}this.suspended=false;if(session.phase==='blocked'||session.phase==='faulted')throw Error(session.error??'Native event LIN stopped');if(session.phase==='complete')this.memory[36]=0;this.task.pump();}
 dispose(){this.dialogueUiClock=undefined;this.lastUiSubmission=undefined;return this.closing??=this.destroy();}
 private releaseUiSubmission(){
  const owner=this.uiSubmission;this.uiSubmission=undefined;
  owner?.dispose();
 }
 private async destroy(){
  ++this.generation;this.session?.stop();
  await this.finishing;
  if(this.contexts.activeEvent===this.resource)this.contexts.activeEvent=null;
  this.contexts.globals.world.flags=(this.contexts.globals.world.flags|128)>>>0;
  try{await this.resource?.dispose();}
  finally{this.resource=null;this.session=null;this.task.dispose();this.releaseUiSubmission();}
  this.trace.push('086C40:6-086520');
 }
}
