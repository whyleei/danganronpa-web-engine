import {NativeTaskStack} from './native-task-stack.ts';
import type {NativeGameMode} from './native-fade-host.ts';
import type {NativeScriptGlobals} from './native-script-globals.ts';

export type NativeModeCallback=(phase:number)=>void|Promise<void>;
export type NativeModeBindings={
 /** Actual native subsystem calls. Unknown/live dependencies must throw. */
 call(address:number,...args:number[]):void|Promise<void>;
 callback(mode:number,submode:number):NativeModeCallback;
 backgroundBusy():boolean;
 fadeBusy():boolean;
 soundOwnerPresent():boolean;
 screenEffectActive():boolean;
 retainedPlayerPresent():boolean;
 releaseActors():void;
 releaseTemporarySound():void;
 restorePlayer():void;
 /** B5170 drains the shared worker; false suspends WITHOUT game time. */
 drainMapJobs():boolean;
};
/** BBBF0/BBC70 and BC010/BC230/BBE10/BC1C0/BBCE0/BC090.
 * This is the common mode owner's existing10C700 stack, not an EV executor.
 * Flags/previous mode alias native storage; callbacks retain their real owner.
 * A failed dependency latches before another pump can repeat partial teardown. */
export class NativeModeQueue {
 readonly task:NativeTaskStack<NativeModeQueue>;
 readonly trace:{address:number;phase:number}[]=[];
 private view:DataView;private mode:NativeGameMode;private globals:NativeScriptGlobals;private bindings:NativeModeBindings;
 private current:NativeModeCallback|null;private currentInitialized:boolean;private screenEffectWasActive=false;private waitTicks=0;
 private fault:unknown=null;private work?:Generator<()=>void|Promise<void>,void,void>;private preparing?:{ready:boolean;error:unknown};private preparationTask?:Promise<void>;private detached=false;
 constructor(memory:Uint8Array,mode:NativeGameMode,globals:NativeScriptGlobals,current:NativeModeCallback|null,initialized:boolean,bindings:NativeModeBindings){
  this.view=new DataView(memory.buffer,memory.byteOffset,memory.length);this.mode=mode;this.globals=globals;this.current=current;this.currentInitialized=initialized;this.bindings=bindings;this.task=new NativeTaskStack<NativeModeQueue>(6,this);
 }
 private read(at:number){return this.view.getInt32(at-0x760750,true);}
 private write(at:number,value:number){this.view.setInt32(at-0x760750,value,true);}
 private deviceWord(){return this.view.getUint16(0x7b931d-0x760750,true);}
 get flags(){return this.read(0x7ebbb4)>>>0;}private set flags(n:number){this.write(0x7ebbb4,n);}
 get previous(){return {mode:this.read(0x7ebbb8),submode:this.read(0x7ebbbc)};}
 get pending(){return this.task.count>0;}get error(){return this.fault;}
 /** 09F570/41 awaits A3130 before requesting the current mode with flags 164. */
 async restartScriptCheckpoint(clearLin:()=>void|Promise<void>){
  const {mode,submode}=this.mode;
  if(this.pending||this.fault)throw Error('Native checkpoint mode transition unavailable');
  await clearLin();
  if(this.pending||this.fault||this.mode.mode!==mode||this.mode.submode!==submode)
   throw Error('Native checkpoint restart mode changed during A3130');
  this.globals.world.flags=(this.globals.world.flags|0x40)>>>0;
  this.request(mode,submode,164);
 }
 request(mode:number,submode:number,flags:number){
  if(this.fault)throw this.fault;
  if(this.pending)throw Error('Native mode transition already queued');
  this.write(0x7ebbb8,this.mode.mode);this.write(0x7ebbbc,this.mode.submode);this.mode.mode=mode;this.mode.submode=submode;this.flags=flags|1;
  // BBC70 pushes in this order. NativeTaskStack pumps the LAST entry first.
  for(const [address,callback]of [[0xbc290,this.finish],[0xbc210,this.background],[0xbc1c0,this.initialize],[0xbc220,this.replace],[0xbc230,this.waitFade],[0xbc280,this.begin]] as const){
   this.task.push((phase,owner)=>{owner.trace.push({address,phase});return callback.call(owner,phase);});
  }
 }
 pump(delta:number){if(this.fault)throw this.fault;if(!Number.isInteger(delta)||delta<0||delta>192)throw Error('Native mode clock invalid');this.delta=delta;try{if(this.detached){if(this.run(()=>{throw Error('Native detached mode continuation lost');}))this.detached=false;return;}this.task.pump();}catch(error){this.fault=error;throw error;}}
 /** BBA50 holds this outer tick even when the final task was just popped. */
 advanceBeforeWorld(delta:number){if(this.fault)throw this.fault;if(!this.pending)return false;this.pump(delta);return true;}
 /** BBA90 dispatches through the installed callback, not a parallel mode map. */
 dispatchPhase(phase:number){if(this.fault)throw this.fault;if(this.current&&(this.currentInitialized||phase<=2))return this.current(phase);}
 private delta=0;
 private call(address:number,...args:number[]){return this.bindings.call(address,...args);}
 get preparationPending(){return !!this.preparing&&!this.preparing.ready&&!this.preparing.error;}
 async settled(){await this.preparationTask;}
 private run(create:()=>Generator<()=>void|Promise<void>,void,void>){
  if(this.preparing){if(this.preparing.error)throw this.preparing.error;if(!this.preparing.ready)return false;this.preparing=undefined;}
  this.work??=create();for(;;){const step=this.work.next();if(step.done){this.work=undefined;return true;}const value=step.value();if(value&&typeof value.then==='function'){const p={ready:false,error:null as unknown};this.preparing=p;this.preparationTask=Promise.resolve(value).then(()=>{p.ready=true;},error=>{p.error=error??Error('Native mode preparation failed');});return false;}}
 }
 private begin(phase:number){if(phase===1){let f=this.flags;if(f&0x20){this.call(0xbcf40,16);this.flags=f=(f&~0x60)|0x40;}if((f&12)&&!(this.globals.world.flags&0x800000)){this.call(0x2630,30,0);this.flags=f&~12;}if(this.globals.world.flags&0x400000)this.flags=this.flags|16;this.task.pop();}return 0;}
 private waitFade(phase:number){if(phase===1){if(this.flags&16){if(this.bindings.fadeBusy())return 0;this.flags=this.flags&~16;}if(this.flags&64)this.flags=this.flags&~64;this.task.pop();}return 0;}
 private replace(phase:number){
  if(phase===0){this.screenEffectWasActive=this.bindings.screenEffectActive();if(this.screenEffectWasActive)this.call(0x12a200,1,0);}
  if(phase===1){if(!this.work&&!this.bindings.drainMapJobs())return 0;if(this.run(()=>this.replaceSequence()))this.task.pop();}return 0;
 }
 private *replaceSequence():Generator<()=>void|Promise<void>,void,void>{
   yield ()=>this.call(0x125f30);this.globals.world.flags=(this.globals.world.flags&~32)>>>0;if(this.flags&512)this.globals.world.flags=(this.globals.world.flags|32)>>>0;
   if(this.current&&this.currentInitialized)yield ()=>this.current!(6);this.currentInitialized=false;
   yield ()=>this.bindings.releaseActors(); // BBEAF..BBEE0 walks the existing BA850 list.
   for(const a of [0x12a150,0xbd1b0,0xbdc80,0xbd650])yield ()=>this.call(a);
   if(this.flags&0x600){if(this.flags&0x400)yield ()=>this.call(0xb67a0);}else{yield ()=>this.call(0x1054c0);yield ()=>this.call(0xb64d0);this.write(0x7ebbc0,0);yield ()=>this.call(0xbd7c0);}
   yield ()=>this.call(0xe3210,0);yield ()=>this.call(0xe3260,0);yield ()=>this.call(0x7e890);yield ()=>this.call(0xa3130);
   if((this.mode.mode||this.mode.submode)&&!(this.flags&0x600))yield ()=>this.call(0x3170);
   for(const a of [0x85bb0,0x85b80,0x85b20,0x85b50,0x85af0,0x6af70])yield ()=>this.call(a);
   this.current=this.bindings.callback(this.mode.mode,this.mode.submode);this.globals.world.flags=(this.globals.world.flags&0xdfffe7ef)>>>0;
   if((this.flags&0x10000)&&!(this.deviceWord()&255)){this.view.setUint8(0x7b931d-0x760750,3);this.flags=this.flags|0x4000;}
 }
 private initialize(phase:number){if(phase===0){this.call(0xb4f60,1);this.globals.world.flags=(this.globals.world.flags|0x100000)>>>0;}if(phase===1){if(this.run(()=>this.initializeSequence()))this.task.pop();}return 0;}
 private *initializeSequence():Generator<()=>void|Promise<void>,void,void>{if(this.current)yield ()=>this.current!(0);}
 private background(phase:number){
  if(phase===0){if(this.flags&128)this.call(0x2820);this.waitTicks=0;}
  if(phase===1){if(this.bindings.backgroundBusy()){if(!(this.flags&128)&&!(this.globals.world.flags&0x200000)){this.waitTicks+=this.delta;if(this.waitTicks>=3840)this.call(0x2820);}}else if(this.globals.world.flags&0x200000)this.call(0x2800);else this.task.pop();}
  if(phase===2){this.detached=true;if(this.run(()=>this.backgroundExit()))this.detached=false;}return 0;
 }
 private *backgroundExit():Generator<()=>void|Promise<void>,void,void>{if(this.flags&0x8000)yield ()=>this.call(0xbd670);if(this.flags&0x4000)yield ()=>this.call(0xb86c0,this.deviceWord());if(this.bindings.soundOwnerPresent())yield ()=>this.bindings.releaseTemporarySound();yield ()=>this.call(0xb4f60,0);if(this.mode.mode||this.mode.submode)yield ()=>this.call(0x7e8c0);this.globals.world.flags=(this.globals.world.flags&~0x100000)>>>0;}
 private finish(phase:number){if(phase===0)this.call(0x2800);if(phase===1&&this.run(()=>this.finishSequence()))this.task.pop();return 0;}
 private *finishSequence():Generator<()=>void|Promise<void>,void,void>{if(this.current)yield ()=>this.current!(1);if(this.screenEffectWasActive&&!(this.flags&0x1000))yield ()=>this.call(0x12a200,1,1);if(this.current)yield ()=>this.current!(2);if((this.flags&256)&&!this.bindings.retainedPlayerPresent())yield ()=>this.bindings.restorePlayer();if(this.flags&2)yield ()=>this.call(0x25d0,30,0);this.flags=0;this.currentInitialized=true;}
}
