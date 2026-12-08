import type {NativeTentaclePresentation,NativeTentacleView} from './native-tentacle.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {ScriptSession} from './script-host.ts';

export const NATIVE_TENTACLE_FAILURE_LIN=[0,0,105] as const;
export type NativeTentacleFailureLin={active():boolean;update(delta:number):void;release():void};

/** A2F60/A5DC0 borrow the ordinary LIN owner while the result movie is hidden. */
export async function openNativeTentacleFailureLin(contexts:NativeScriptContexts,globals:NativePlayerStartupGlobals,
 ids:typeof NATIVE_TENTACLE_FAILURE_LIN,signal:AbortSignal,createSession:()=>ScriptSession,
 beforeDispatch:(delta:number,session:ScriptSession)=>void,advanceUi?:(delta:number)=>void):Promise<NativeTentacleFailureLin>{
 signal.throwIfAborted();
 if(contexts.host.depth!==8)throw Error('Steam tentacle failure LIN needs an empty context stack');
 globals.byte(0x76a195,globals.readByte(0x76a195)+1);
 const releaseGate=()=>{const depth=globals.readByte(0x76a195);if(depth)globals.byte(0x76a195,depth-1);};
 let session:ScriptSession,installed=false;
 try{
  await contexts.pushOwned([...ids],()=>!signal.aborted);
  installed=true;
  signal.throwIfAborted();
  session=createSession();
 }catch(error){
  try{if(installed)await contexts.pop(0);}finally{releaseGate();}
  throw error;
 }
 let released=false,popping=false,returned=false,fault:{cause:unknown}|undefined;
 const depth=contexts.host.depth;
 const ownsContext=()=>contexts.host.depth<=depth&&contexts.execution?.machine===session.machine;
 return {
  active(){
   if(released||returned)return false;
   if(!popping&&!fault&&!ownsContext())throw Error('Steam tentacle LIN execution owner changed');
   return true;
  },
  update(delta){
   if(fault)throw Error('Steam tentacle LIN return failed',{cause:fault.cause});
   if(released)return;
   // After the LIN frame is popped, A3DB0 still pumps A86D0 on the empty stack.
   if(popping||returned){advanceUi?.(delta);return;}
   if(!ownsContext())throw Error('Steam tentacle LIN execution owner changed');
   advanceUi?.(delta);
   const event=session.update(delta,undefined,()=>beforeDispatch(delta,session));
   if(session.phase==='blocked'||session.phase==='faulted')throw Error(session.error??'Steam tentacle failure LIN stopped');
   if(event?.kind==='return'){
    if(contexts.host.depth!==depth)throw Error('Steam tentacle LIN returned from another stack depth');
    popping=true;
    void contexts.pop(0).then(()=>{returned=true;},cause=>{fault={cause};}).finally(()=>{popping=false;});
   }
  },
  release(){
   if(released)return;
   released=true;
   session.stop();
   releaseGate();
  }
 };
}
export type NativeTentacleResultBindings={
 setSavedFlag(id:number,set:boolean):void;
 stopBgm(frames:number):void;
 cue(id:number):void;
 voiceBusy():boolean;
 fade(toBlack:boolean,frames:number):void;
 fadeBusy():boolean;
 transitionBusy():boolean;
 openFailureLin(ids:typeof NATIVE_TENTACLE_FAILURE_LIN,signal:AbortSignal):Promise<NativeTentacleFailureLin>;
 returnToPrevious(retry:boolean):void;
};

/** 0892B0's result timeline, using the common mode, fade and script owners. */
export class NativeTentacleResult<T> {
 private readonly ui:NativeTentaclePresentation<T>;
 private readonly bindings:NativeTentacleResultBindings;
 private readonly abort=new AbortController();
 private outcome:0|1|2=0;
 private step=0;
 private wait=0;
 private failureHold=0;
 private failureLayer=false;
 private failure?:NativeTentacleFailureLin;
 private pending?:Promise<void>;
 private fault?:{cause:unknown};

 constructor(ui:NativeTentaclePresentation<T>,bindings:NativeTentacleResultBindings){
  this.ui=ui;
  this.bindings=bindings;
 }

 get running(){return this.outcome===0;}
 get stage(){return this.step;}
 get failureDialogue(){return this.failureLayer;}
 settled(){return this.pending;}

 advance(outcome:0|1|2,delta:number,confirm:boolean,view:NativeTentacleView){
  if(this.abort.signal.aborted)throw Error('Steam tentacle result unavailable');
  if(this.fault)throw Error('Steam 0892B0 failure LIN could not load',{cause:this.fault.cause});
  if(!this.outcome){
   if(!outcome)return;
   this.outcome=outcome;
   this.bindings.stopBgm(24);
  }
  const b=this.bindings,ui=this.ui;
  switch(this.step){
   case 0:
    b.setSavedFlag(478,false);
    if(this.outcome===2)b.setSavedFlag(478,true);
    ui.hideMovies('target','up','down');
    view.panToStart();
    this.step=this.outcome===2?1:10;
    break;
   case 1:
    ui.startResult(2);
    ui.applyPressure(0,2);
    b.cue(455);
    this.step=2;
    break;
   case 2:
    if(ui.movieReady('clear')){
     ui.resultLabel('clear',1);
     b.cue(1026);
     this.wait=0;
     this.step=3;
    }
    break;
   case 3:
    if(confirm||this.wait>=5760){ui.resultLabel('clear',2);this.step=4;}
    else this.wait+=delta;
    break;
   case 4:
    if(ui.movieReady('clear')){ui.hideMovies('clear');this.step=20;}
    break;
   case 10:
    ui.startResult(1);
    this.step=11;
    break;
   case 11:
    if(ui.movieReady('gameover')){ui.resultLabel('gameover',1);this.step=50;}
    break;
   case 12:
    if(confirm||this.wait>=5760){ui.resultLabel('gameover',2);this.step=13;}
    else this.wait+=delta;
    break;
   case 13:
    if(ui.movieReady('gameover')){
     ui.resultLabel('gameover',3);
     b.cue(1026);
     this.wait=0;
     this.step=14;
    }
    break;
   case 14:
    if(confirm||this.wait>=5760){ui.closeFailure();this.step=15;}
    else this.wait+=delta;
    break;
   case 15:
    if(ui.movieReady('gameover')){b.fade(true,30);this.step=16;}
    break;
   case 16:
    if(!b.fadeBusy()){ui.hideMovies('gameover');this.step=21;}
    break;
   case 20:
    b.fade(true,30);
    this.step=21;
    break;
   case 21:
    if(!b.fadeBusy()){ui.hideMovies('event','heart');this.step=22;}
    break;
   case 50:
    b.fade(true,30);
    this.step=51;
    break;
   case 51:
    if(!b.fadeBusy()&&!b.voiceBusy()){ui.hideMovies('gameover','event');this.step=52;}
    break;
   case 52:
    this.step=53;
    this.pending=b.openFailureLin(NATIVE_TENTACLE_FAILURE_LIN,this.abort.signal).then(lin=>{
     if(this.abort.signal.aborted)lin.release();
     else this.failure=lin;
    }).catch(cause=>{if(!this.abort.signal.aborted)this.fault={cause};}).finally(()=>{this.pending=undefined;});
    break;
   case 53:
    if(!this.failure)return;
    if(this.failure.active()){this.failureLayer=true;this.failureHold=8;}
    if(this.failureHold>0){
     this.failure.update(delta);
     this.failureHold--;
    }else{
     this.releaseFailure();
     this.step=54;
    }
    break;
   case 54:
    b.fade(false,30);
    ui.showGameOver();
    this.step=55;
    break;
   case 55:
    if(!b.fadeBusy()){b.cue(456);this.wait=0;this.step=12;}
    break;
   case -1:
    break;
   default:
    if(this.step<=27)this.step++;
    else if(!b.transitionBusy()){
     ui.releaseMovies();
     b.returnToPrevious(this.outcome===1);
     this.step=-1;
    }
  }
 }

 private releaseFailure(){
  const failure=this.failure;
  this.failure=undefined;
  failure?.release();
 }

 dispose(){this.abort.abort();this.releaseFailure();}
}
