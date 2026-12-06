import type{LinHost,LinMachine}from'./lin-machine.ts';import {readLinArgumentBlock,type LinInstruction}from'../formats/lin.ts';
const word=(p:Uint8Array,o=0)=>p[o]*256+p[o+1];
/** 12C200/12BA70 use the native audio sample's 32-unit clock and truncate
 * the change from the last committed gain to whole percentage points. */
export class NativeBgmVolume {
 private committed:number;
 private fade?:{target:number;duration:number;elapsed:number};
 constructor(volume:number){this.committed=volume;}
 request(volume:number,rate:number){
  if(rate){this.fade={target:volume,duration:32*rate,elapsed:0};return;}
  return this.committed=volume;
 }
 advance(delta:number){
  const fade=this.fade;
  if(!fade)return;
  fade.elapsed+=delta;
  if(fade.elapsed>=fade.duration){this.fade=undefined;return this.committed=fade.target;}
  const change=Math.fround(Math.fround(fade.elapsed/fade.duration)*(fade.target-this.committed));
  return this.committed+Math.trunc(change);
 }
}
/** Narrow native game globals used by exploration scripts. Source09F570,
 * 03F850/860 and B37B0; actor/camera and sound backends are supplied by the port. */
export class GameplayHost implements LinHost {
 playerFrozen=false;actorsFrozen=false;
 private localTimer={enabled:false};
 voicePending=false;voiceError?:string;private voiceGeneration=0;
 private adapters:{freeze?(frozen:boolean):void;scriptControl?(frozen:boolean,changeHud:boolean):void;voice?(v:{speaker:number;bank:number;line:number;volume:number}):Promise<void>;bgm?(id:number,volume:number,rate:number):Promise<void>;stopBgm?(rate:number):void;timer?:{enabled:boolean};
  nativeVoice?:{memory:Uint8Array;busy:()=>boolean};
  effects?:{play:(id:number,volume:number)=>void;stop:()=>void};
  nativeBgm?:{memory:Uint8Array;playing:()=>boolean;currentCue?:()=>number;stop:(rate:number)=>void;start?:(id:number,volume:number,rate:number,current?:()=>boolean,fadeIn?:number)=>Promise<void>;volume?:(volume:number,rate:number)=>void;playerAllows?:()=>boolean}};
 private pending?:{offset:number;ready:boolean;error?:string;commit?:()=>void};
 constructor(adapters:GameplayHost['adapters']={}){this.adapters=adapters;}
 get timerVisible(){return (this.adapters.timer??this.localTimer).enabled;}
 execute(c:LinInstruction,m:LinMachine){const p=c.operands;
  if(this.pending){if(c.offset!==this.pending.offset)throw new Error('Concurrent game resource preparation');if(this.pending.error)throw new Error(this.pending.error);if(!this.pending.ready)return {yield:true,nextOffset:c.offset};this.pending.commit?.();this.pending=undefined;return {yield:false};}
  if(c.opcode===0x7030){const selector=word(p),mode=word(p,2),value=word(p,4);
   if(selector===0x13){
    if(this.adapters.scriptControl)this.adapters.scriptControl(!!mode,!!value);
    else{
     if(mode>1||value)throw Error('Extended player freeze mode not recovered');
     if(!this.adapters.freeze)throw Error('Native player/actor freeze owner unavailable');
     this.adapters.freeze(!!mode);
    }
    this.playerFrozen=!!mode;this.actorsFrozen=!!mode;return {yield:false};
   }
   if(selector===0x21)return this.timer(c,m,mode<<16>>16,value<<16>>16);
   if(selector===0x24){
    const bgm=this.adapters.nativeBgm;
    if(!bgm)throw Error('Native BD020 BGM owner unavailable');
    // 12C200 ignores volume requests until a BGM handle is active.
    if(bgm.playing()){
     if(!bgm.volume)throw Error('Native 12C200 live BGM volume owner unavailable');
     bgm.volume(mode<<16>>16,value);
    }
    return {yield:false};
   }
  }
  if(c.opcode===0x7007)return this.executeVoice(c);
  if(c.opcode===0x7008){if(this.adapters.nativeBgm)return this.nativeBgm(c,m);if(p[0]===255){if(!this.adapters.stopBgm)throw new Error('BGM adapter unavailable');this.adapters.stopBgm(p[1]);return {yield:false};}
   if(!this.adapters.bgm)throw new Error('BGM adapter unavailable');const pending={offset:c.offset,ready:false,error:undefined as string|undefined};this.pending=pending;
   void this.adapters.bgm(p[0],p[1],p[2]).then(()=>{pending.ready=true;},e=>{pending.error=(e as Error).message;});return {yield:true,nextOffset:c.offset};
  }
  if(c.opcode===0x7009){
   const effects=this.adapters.effects;
   if(!effects)throw Error('Native 09CA90 sound effects owner unavailable');
   const id=word(p);
   if(id===255)effects.stop();else effects.play(id,p[2]);
   return {yield:false};
  }
  return undefined;
 }
 /** 09C780 publishes voice coordinates even when the mode or fast-forward
  * input suppresses playback. 12CD00 waits for every shared voice slot. */
 private executeVoice(c:LinInstruction){
  const p=c.operands,native=this.adapters.nativeVoice;
  if(p[0]===99){
   if(this.voiceError)throw new Error(this.voiceError);
   const busy=native?native.busy():this.voicePending;
   return {yield:busy,nextOffset:busy?c.offset:undefined};
  }
  const voice={speaker:p[0],bank:p[1],line:word(p,2),volume:p[4]};
  const v=native&&new DataView(native.memory.buffer,native.memory.byteOffset,native.memory.byteLength),at=(address:number)=>address-0x760750;
  const skipped=v&&(v.getUint32(at(0x7ebbb4),true)!==0||((v.getUint16(at(0x80352c),true)|v.getUint16(at(0x803536),true))&0x4040)===0x4040);
  if(!skipped){
   if(!this.adapters.voice)throw Error('Native 09C780 voice playback adapter unavailable');
   const playback=this.adapters.voice(voice),generation=++this.voiceGeneration;
   this.voicePending=true;this.voiceError=undefined;
   void playback.then(()=>{if(this.voiceGeneration===generation)this.voicePending=false;},error=>{
    if(this.voiceGeneration===generation)this.voiceError=error instanceof Error?error.message:String(error);
   });
  }
  if(v){
   v.setInt32(at(0x769af8),voice.speaker,true);
   v.setInt32(at(0x769afc),voice.bank,true);
   v.setInt32(at(0x769b00),voice.line,true);
  }
  return {yield:false};
 }
 clearVoiceWait(){this.voiceGeneration++;this.voicePending=false;this.voiceError=undefined;}
 /** B37B0 selector 0x21. Work24 drives script conditions. The separate
  * selector 0x18 uses work13, its HUD and its own sounds. */
 private timer(c:LinInstruction,m:LinMachine,mode:number,value:number){
  const state=this.adapters.timer??this.localTimer,save=m.nativeGlobals?.gameFlags;
  if(mode===4){
   const {jump,label}=readLinArgumentBlock(m.file,c);
   const limit=value>0?60*(value-40*Math.trunc(value/100)):value;
   return {yield:false,nextOffset:Math.trunc(m.work[24]/32)<=limit?jump.nextOffset:label.nextOffset};
  }
  if(mode===1||mode===3){
   if(mode===1)m.work[24]=1920*(value-40*Math.trunc(value/100));
   state.enabled=true;
   if(save)save.flags|=0x10;
  }
  if(mode===2||mode===5){
   if(mode===2)state.enabled=false;
   if(save)save.flags&=~0x10;
  }
  return {yield:mode===5};
 }
 update(nativeDelta:number,m:LinMachine){
  if(!Number.isInteger(nativeDelta)||nativeDelta<0||nativeDelta>192)throw new Error('Invalid game delta');
  if(!((m.nativeGlobals?.world.flags??0)&0x4000)&&this.timerVisible&&m.work[24]>0)
   m.work[24]=Math.max(0,m.work[24]-nativeDelta);
 }
 /** 060AC0 initializes the music for the selected form. 056AD0
  * calls 057B00(1) before 057880 replaces the player form instead.
  * 7008 and AC1D0 can replace the saved cue while the alternate form is active. */
 async changePlayerBgm(current:()=>boolean,initializing=false){
  if(!current())return;
  const b=this.adapters.nativeBgm;
  if(!b)throw Error('Native 057B00 BGM owner unavailable');
  const v=new DataView(b.memory.buffer,b.memory.byteOffset,b.memory.byteLength),at=(a:number)=>a-0x760750;
  const normal=((v.getUint16(at(0x7b9364),true)-1)&65535)<=2;
  const saved=at(0x7ebcd0);
  let cue:number;
  if(normal!==initializing){
   const flag=v.getUint32(at(0x7b97f8+(477>>>5)*4),true);
   if(flag&(1<<(477&31))){
    if(initializing)v.setInt32(saved,-1,true);
    return;
   }
   if(!b.currentCue||!b.start)throw Error('Native 057B00 BGM owner unavailable');
   const previous=b.currentCue();
   if(!initializing||(previous!==-1&&previous!==9))v.setInt32(saved,previous,true);
   cue=9;
  }else{
   cue=v.getInt32(saved,true);
   if(initializing){v.setInt32(saved,-1,true);return;}
   if(cue===-1)return;
   if(!b.start)throw Error('Native 057B00 BGM owner unavailable');
   v.setInt32(saved,-1,true);
  }
  await b.start(cue,100,0,current,45);
 }
 /** AC1D0 phase 0 restores the ordinary mode's saved cue. The browser
  * waits for the existing audio preparation before resuming LIN. */
 async restorePlayBgm(current:()=>boolean){
  const b=this.adapters.nativeBgm;
  if(!b)throw Error('Native AC1D0 BGM owner unavailable');
  const v=new DataView(b.memory.buffer,b.memory.byteOffset,b.memory.byteLength),at=(a:number)=>a-0x760750;
  const id=v.getUint8(at(0x7eaac7));
  if(id===255){
   if(b.playing())b.stop(30);
  }else if(b.playerAllows?.()||(v.getUint32(at(0x7b9830),true)&0x20000000)){
   if(!b.start)throw Error('Native AC1D0 BGM playback owner unavailable');
   await b.start(id,v.getUint16(at(0x76075a),true),0,current);
   if(!current())throw Error('Native AC1D0 BGM context changed during preparation');
  }else v.setInt32(at(0x7ebcd0),id,true);
  v.setUint8(at(0x760752),id);
  v.setInt32(at(0x7b97bc),id,true);
 }
 /** 09C890 publishes a different BGM record for script-only and normal modes. */
 private nativeBgm(c:LinInstruction,m:LinMachine){
  const b=this.adapters.nativeBgm!,g=m.nativeGlobals;
  if(!g)throw Error('Native BGM script globals missing');
  const [id,volume,fade]=c.operands,scriptOnly=!!(g.scriptFlags&0x10000);
  if(!scriptOnly&&(g.world.flags&0x100))return {yield:false};
  const v=new DataView(b.memory.buffer,b.memory.byteOffset,b.memory.length),at=(a:number)=>a-0x760750;
  let current=v.getUint8(at(0x760752));
  if(scriptOnly){
   current=b.playing()?current:255;
   if(current===id){v.setUint8(at(0x760752),current);return {yield:false};}
   const commit=()=>{v.setUint8(at(0x760752),id);v.setInt32(at(0x7eaaac),id,true);};
   if(id!==255)return this.beginNativeBgm(c,b.start,commit);
   b.stop(volume);commit();return {yield:false};
  }
  const ordinaryMode=v.getInt32(at(0x7ebbac),true)===1&&!v.getInt32(at(0x7ebbb0),true);
  const publishPlayCue=()=>{if(ordinaryMode){v.setUint8(at(0x7eaac7),id);v.setInt32(at(0x7b97bc),id,true);}};
  const deferred=v.getInt32(at(0x7ebcd0),true);
  if(id!==255){
   if(current===id&&v.getInt16(at(0x76075a),true)!==volume){
    if(b.playerAllows?.()){if(!b.volume)throw Error('Native BD020 BGM volume owner unavailable');b.volume(volume,fade);}
    v.setUint16(at(0x76075a),volume,true);
    return {yield:false};
   }
   if(current===id&&deferred===-1){
    publishPlayCue();
    return {yield:false};
   }
   const eventMode=v.getInt32(at(0x7ebbac),true)===1&&v.getInt32(at(0x7ebbb0),true)===1;
   const immediate=eventMode||b.playerAllows?.()||!!(v.getUint32(at(0x7b9830),true)&0x20000000);
   const commit=()=>{
    v.setUint8(at(0x760752),id);
    v.setUint16(at(0x76075a),volume,true);
    publishPlayCue();
   };
   if(immediate)return this.beginNativeBgm(c,b.start,commit);
   v.setInt32(at(0x7ebcd0),id,true);
   commit();
   return {yield:false};
  }
  if(b.playing())current=0;
  v.setUint8(at(0x760752),current);
  if(current!==255||deferred!==-1){b.stop(volume);v.setUint8(at(0x760752),255);}
  publishPlayCue();
  return {yield:false};
 }
 private beginNativeBgm(c:LinInstruction,start:NonNullable<GameplayHost['adapters']['nativeBgm']>['start'],commit:()=>void){
  if(!start)throw Error('Native BCFD0 BGM playback owner unavailable');
  const pending={offset:c.offset,ready:false,error:undefined as string|undefined,commit};this.pending=pending;
  const [id,volume,fade]=c.operands;
  void start(id,volume,fade).then(()=>{pending.ready=true;},error=>{pending.error=error instanceof Error?error.message:String(error);});
  return {yield:true,nextOffset:c.offset};
 }
}
