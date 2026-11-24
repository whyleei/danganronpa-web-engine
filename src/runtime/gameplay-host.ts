import type{LinHost,LinMachine}from'./lin-machine.ts';import type{LinInstruction}from'../formats/lin.ts';
const word=(p:Uint8Array,o=0)=>p[o]*256+p[o+1];
/** Narrow native game globals used by exploration scripts. Source09F570,
 * 03F850/860 and B37B0; actor/camera and sound backends are supplied by the port. */
export class GameplayHost implements LinHost {
 playerFrozen=false;actorsFrozen=false;timerVisible=false;
 voicePending=false;voiceError?:string;private voiceGeneration=0;
 private adapters:{freeze?(frozen:boolean):void;voice?(v:{speaker:number;bank:number;line:number;volume:number}):Promise<void>;bgm?(id:number,volume:number,rate:number):Promise<void>;stopBgm?(rate:number):void;nativeBgm?:{memory:Uint8Array;playing:()=>boolean;stop:(rate:number)=>void;start?:(id:number,volume:number,rate:number)=>Promise<void>}};
 private pending?:{offset:number;ready:boolean;error?:string;commit?:()=>void};
 constructor(adapters:GameplayHost['adapters']={}){this.adapters=adapters;}
 execute(c:LinInstruction,m:LinMachine){const p=c.operands;
  if(this.pending){if(c.offset!==this.pending.offset)throw new Error('Concurrent game resource preparation');if(this.pending.error)throw new Error(this.pending.error);if(!this.pending.ready)return {yield:true,nextOffset:c.offset};this.pending.commit?.();this.pending=undefined;return {yield:false};}
  if(c.opcode===0x7030){const selector=word(p),mode=word(p,2),value=word(p,4);
   if(selector===0x13){if(mode>1||value)throw new Error('Extended player freeze mode not recovered');if(!this.adapters.freeze)throw new Error('Native player/actor freeze owner unavailable');this.adapters.freeze(!!mode);this.playerFrozen=!!mode;this.actorsFrozen=!!mode;return {yield:false};}
   if(selector===0x21){switch(mode){case 1:m.work[24]=1920*(value-40*Math.trunc(value/100));this.timerVisible=true;return {yield:false};case 2:case 5:this.timerVisible=false;return {yield:mode===5};case 3:this.timerVisible=true;return {yield:false};default:throw new Error('Timer condition mode not recovered');}}
  }
  if(c.opcode===0x7007){if(p[0]===99){if(this.voiceError)throw new Error(this.voiceError);return {yield:this.voicePending,nextOffset:this.voicePending?c.offset:undefined};}
   if(!this.adapters.voice)throw new Error('Voice playback adapter unavailable');const generation=++this.voiceGeneration;this.voicePending=true;this.voiceError=undefined;
   void this.adapters.voice({speaker:p[0],bank:p[1],line:word(p,2),volume:p[4]}).then(()=>{if(this.voiceGeneration===generation)this.voicePending=false;},e=>{if(this.voiceGeneration===generation)this.voiceError=(e as Error).message;});return {yield:false};
  }
  if(c.opcode===0x7008){if(this.adapters.nativeBgm)return this.nativeBgm(c,m);if(p[0]===255){if(!this.adapters.stopBgm)throw new Error('BGM adapter unavailable');this.adapters.stopBgm(p[1]);return {yield:false};}
   if(!this.adapters.bgm)throw new Error('BGM adapter unavailable');const pending={offset:c.offset,ready:false,error:undefined as string|undefined};this.pending=pending;
   void this.adapters.bgm(p[0],p[1],p[2]).then(()=>{pending.ready=true;},e=>{pending.error=(e as Error).message;});return {yield:true,nextOffset:c.offset};
  }return undefined;
 }
 update(nativeDelta:number,m:LinMachine){if(!Number.isInteger(nativeDelta)||nativeDelta<0||nativeDelta>192)throw new Error('Invalid game delta');if(this.timerVisible&&m.work[24]>0)m.work[24]=Math.max(0,m.work[24]-nativeDelta);}
 /** 09C890's actual stop branch and BCFA0/BCF40 state publication. Other
  * native branches cannot fall through to the older playback-only adapter. */
 private nativeBgm(c:LinInstruction,m:LinMachine){
  const b=this.adapters.nativeBgm!,g=m.nativeGlobals;
  if(!g)throw Error('Native BGM script globals missing');
  const [id,volume,fade]=c.operands,scriptOnly=!!(g.scriptFlags&0x10000);
  if(!scriptOnly&&(g.world.flags&0x100))return {yield:false};
  const v=new DataView(b.memory.buffer,b.memory.byteOffset,b.memory.length),at=(a:number)=>a-0x760750;
  let current=v.getUint8(at(0x760752));
  const ordinaryMode=v.getInt32(at(0x7ebbac),true)===1&&!v.getInt32(at(0x7ebbb0),true);
  const deferred=v.getInt32(at(0x7ebcd0),true);
  if(id!==255){
   if(!scriptOnly&&current===id&&deferred===-1&&v.getUint16(at(0x76075a),true)===volume){
    if(ordinaryMode){v.setUint8(at(0x7eaac7),id);v.setInt32(at(0x7b97bc),id,true);}
    return {yield:false};
   }
   const eventMode=v.getInt32(at(0x7ebbac),true)===1&&v.getInt32(at(0x7ebbb0),true)===1;
   if(!eventMode||scriptOnly||!b.start||current===id||deferred!==-1)
    throw Error('Native09C890 BGM start/volume path unavailable');
   const pending={offset:c.offset,ready:false,error:undefined as string|undefined,commit(){
    v.setUint8(at(0x760752),id);
    v.setUint16(at(0x76075a),volume,true);
   }};this.pending=pending;
   void b.start(id,volume,fade).then(()=>{pending.ready=true;},error=>{pending.error=error instanceof Error?error.message:String(error);});
   return {yield:true,nextOffset:c.offset};
  }
  if(scriptOnly){
   if(!b.playing())current=255;
   v.setUint8(at(0x760752),current);
   if(current!==255){b.stop(volume);v.setUint8(at(0x760752),255);v.setInt32(at(0x7eaaac),255,true);}
  }else{
   if(b.playing())current=0;
   v.setUint8(at(0x760752),current);
   if(current!==255||deferred!==-1){b.stop(volume);v.setUint8(at(0x760752),255);}
   if(ordinaryMode){v.setUint8(at(0x7eaac7),255);v.setInt32(at(0x7b97bc),255,true);}
  }
  return {yield:false};
 }
}
