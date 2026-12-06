import {NATIVE_CHAPTER_COMMENTARY,NativeChapterJudgment} from './native-chapter-judgment.ts';
import type {LinEvent} from './lin-machine.ts';
import type {NativeLinFlash} from './native-lin-flash.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import {NativeTaskStack} from './native-task-stack.ts';
import type {ScriptSession} from './script-host.ts';

type ResultModeBindings={
 delta:()=>number;createSession:()=>ScriptSession;advanceScriptUi:(delta:number)=>void;
 advanceScriptTimers:(delta:number,session:ScriptSession)=>void;stage:(delta:number,glyphs:boolean)=>void;
 startFade:(duration:number,palette:number)=>void;reveal:(duration:number,palette:number)=>void;fadeBusy:()=>boolean;
 prepareSaveUi:()=>Promise<void>;openSaveUi:(complete:(selection:0|1)=>void)=>void;releaseSaveUi:()=>void;
 publishCompletion:()=>void;beginSave:()=>void;requestPlay:()=>void;
};

/** 087230 runs EC500/EC770 before the 087340 fade and 0870E0 save flow. */
export class NativeChapterResultMode<T>{
 private readonly task=new NativeTaskStack<NativeChapterResultMode<T>>(16,this);
 private readonly judgment:NativeChapterJudgment<T>;
 private readonly contexts:NativeScriptContexts;
 private readonly flash:Pick<NativeLinFlash<T>,'borrowChapterResult'>;
 private readonly globals:NativePlayerStartupGlobals;
 private readonly bindings:ResultModeBindings;
 private releaseCommentaryUi?:()=>void;
 private commentaryDepth=8;
 private ownsGate=false;
 private ready=false;
 private pending?:Promise<void>;
 private failure?:{cause:unknown};
 private disposed=false;
 private releasingContext=false;
 private ownsSaveUi=false;
 session?:ScriptSession;
 lastEvent?:LinEvent;
 constructor(judgment:NativeChapterJudgment<T>,contexts:NativeScriptContexts,flash:Pick<NativeLinFlash<T>,'borrowChapterResult'>,
             globals:NativePlayerStartupGlobals,bindings:ResultModeBindings){
  this.judgment=judgment;this.contexts=contexts;this.flash=flash;this.globals=globals;this.bindings=bindings;
 }
 settled(){return this.pending;}
 phase(phase:number){
  if(phase===0)return this.prepare();
  if(phase===2)this.start();
  if(phase===3)this.update();
  if(phase===5)this.stage();
  if(phase===6)this.dispose();
 }
 private async prepare(){
  if(this.contexts.host.depth!==8)throw Error('Native 087230 chapter results needs released LIN contexts');
  try{
   await this.judgment.prepare();
   if(this.disposed)throw Error('Native 087230 chapter result preparation cancelled');
   this.releaseCommentaryUi=this.flash.borrowChapterResult(this.judgment.commentaryResources());
   this.ownsSaveUi=true;
   await this.bindings.prepareSaveUi();
   if(this.disposed)throw Error('Native 087230 chapter save preparation cancelled');
  }catch(error){this.dispose();throw error;}
 }
 private start(){
  const b=this.bindings;
  this.task.push(phase=>{
   if(phase===0)b.requestPlay();
   else if(phase===1)this.task.pop();
   return 0;
  });
  let selection:0|1|undefined;
  this.task.push(phase=>{
   if(phase===0){
    b.publishCompletion();
    b.openSaveUi(selected=>{if(!this.disposed)selection=selected;});
    b.reveal(30,0);
   }else if(phase===1&&selection!==undefined){
    if(selection===0)b.beginSave();
    this.task.pop();
   }
   return 0;
  });
  this.task.push(phase=>{
   if(phase===0)b.startFade(30,0);
   else if(phase===1&&!b.fadeBusy())this.task.pop();
   return 0;
  });
  this.judgment.queue(this.task,phase=>{
   if(phase===0){
    this.globals.byte(0x76a195,this.globals.readByte(0x76a195)+1);
    this.ownsGate=true;
    this.waitFor(this.contexts.pushOwned([...NATIVE_CHAPTER_COMMENTARY]).then(()=>{
     if(!this.disposed){this.commentaryDepth=this.contexts.host.depth;this.session=b.createSession();}
    }));
   }else if(phase===1&&!this.pending&&this.session&&this.contexts.host.depth>this.commentaryDepth){
    this.session=undefined;
    this.lastEvent=undefined;
    this.releaseGate();
    this.task.pop();
   }
   return 0;
  });
  this.ready=true;
 }
 private waitFor(job:Promise<void>){
  this.pending=job.catch(cause=>{if(!this.disposed)this.failure={cause};}).finally(()=>{this.pending=undefined;});
 }
 private update(){
  if(!this.ready)return;
  if(this.failure)throw Error('Native EC770 chapter commentary failed',{cause:this.failure.cause});
  if(this.pending)return;
  const s=this.session,b=this.bindings,delta=b.delta();
  b.advanceScriptUi(delta);
  if(s&&!this.releasingContext){
   this.lastEvent=s.update(delta,undefined,()=>b.advanceScriptTimers(delta,s));
   if(s.phase==='blocked'||s.phase==='faulted')throw Error(s.error??'Native EC770 chapter commentary stopped');
   if(this.lastEvent?.kind==='return'){
    if(this.contexts.host.depth!==this.commentaryDepth||this.contexts.execution?.machine!==s.machine)
     throw Error('Native EC770 chapter commentary return owner changed');
    this.releasingContext=true;
    this.waitFor(this.contexts.pop(0));
   }
  }
  this.task.pump();
 }
 private stage(){
  if(!this.ready)return;
  const g=this.contexts.globals,delta=this.bindings.delta();
  const glyphs=!!this.session&&g.textDelay===0;
  if(this.session&&g.textDelay>0)g.textDelay=Math.max(0,g.textDelay-delta);
  this.bindings.stage(delta,glyphs);
 }
 private releaseGate(){
  if(!this.ownsGate)return;
  this.ownsGate=false;
  const depth=this.globals.readByte(0x76a195);
  if(depth)this.globals.byte(0x76a195,depth-1);
 }
 dispose(){
  if(this.disposed)return;
  this.disposed=true;
  this.ready=false;
  if(this.ownsGate)this.contexts.cancelLoads();
  this.session?.stop();
  this.releaseGate();
  this.task.dispose();
  try{if(this.ownsSaveUi)this.bindings.releaseSaveUi();}
  finally{try{this.releaseCommentaryUi?.();}finally{this.judgment.dispose();}}
 }
}
