/** Steam 1014B0 / BC740. This is the ordinary PSCa channel evaluator.
 * Bank fallback, the signed model-header branch (101A80), bone blending and
 * command consumers belong to their native owners; none is silently replaced. */
const f=Math.fround;
const i16=(n:number)=>(n<<16)>>16;
function integer(n:number,min:number,max:number,name:string){if(!Number.isInteger(n)||n<min||n>max)throw new Error('Invalid native motion '+name);}
export type NativeMotionKey={frame:number;durationWord:number;commands:number;movement:readonly[number,number,number];parameter20:number};
export type NativeMotionClip={id:number;directoryFlags:number;keys:readonly NativeMotionKey[]};

/** Resource offsets are relative to the PSCa base, as in 1014B0. The final
 * record's duration high bit is retained; 9999 means indefinite, not 9999fps. */
export class NativeMotionBank {
 readonly clipCount:number;readonly frameCount:number;
 private bytes:Uint8Array;private view:DataView;private directory:number;private clips=new Map<number,NativeMotionClip|null>();
 constructor(bytes:Uint8Array){
  this.bytes=bytes;this.view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  this.need(0,40);if(this.view.getUint32(0,true)!==0x61435350)throw new Error('Native motion requires PSCa');
  this.clipCount=this.view.getInt16(6,true);this.frameCount=this.view.getUint16(10,true);
  if(this.clipCount<0)throw new Error('Invalid native motion directory count');
  this.directory=this.pointer(32);if(this.directory)this.need(this.directory,16*this.clipCount);
 }
 private need(at:number,size:number){if(!Number.isSafeInteger(at)||at<0||size<0||at+size>this.bytes.length)throw new Error('Native motion record outside source');}
 private pointer(at:number){this.need(at,8);const n=this.view.getBigUint64(at,true);if(n>BigInt(this.bytes.length))throw new Error('Native motion pointer outside source');return Number(n);}
 /**101631 reads metadata before the clip-count test, including backed bytes
  * beyond the directory. Unknown adjacent allocations are not fabricated. */
 nativeDirectoryFlags(id:number){integer(id,0,32767,'clip ID');if(!this.directory)throw Error('Native motion directory absent');const at=this.directory+16*id+8;this.need(at,1);return this.bytes[at];}
 getClip(id:number):NativeMotionClip|null{
  integer(id,0,32767,'clip ID');if(id>=this.clipCount||!this.directory)return null;
  if(this.clips.has(id))return this.clips.get(id)!;
  const entry=this.directory+id*16,offset=this.pointer(entry);if(!offset){this.clips.set(id,null);return null;}
  const keys:NativeMotionKey[]=[];
  for(let n=0;n<4096;n++){
   const at=offset+24*n;this.need(at,24);const durationWord=this.view.getUint16(at+2,true);
   const movement=[8,12,16].map(o=>this.view.getFloat32(at+o,true)) as [number,number,number],parameter20=this.view.getFloat32(at+20,true);
   if(![...movement,parameter20].every(Number.isFinite))throw new Error('Nonfinite native motion key');
   keys.push({frame:this.view.getInt16(at,true),durationWord,commands:this.view.getUint32(at+4,true),movement,parameter20});
   if(durationWord&0x8000){const clip={id,directoryFlags:this.bytes[entry+8],keys};this.clips.set(id,clip);return clip;}
  }
  throw new Error('Native motion key list has no bounded terminator');
 }
}

/** Offsets refer to the native 40-byte channel pointed to by model+48/+56. */
export type NativeMotionChannel={
 speed:number; // +1, unsigned, 32 is normal speed
 flags:number; // +2
 clip:number;previousClip:number; // +4/+6
 remainingTicks:number;durationTicks:number;keyIndex:number; // +8/+10/+12
 commands:number; // +16, OR of crossed key commands
 frame:number;previousFrame:number; // +20/+22
 interpolation:number;directoryFlags:number; // +24/+28
 mergeThreshold:number;mergeLimit:number; // +29/+30
};
export type NativeMotionTick={
 integerDelta:number; // global802C9C
 floatingDelta:number; // global802CA0 (not seconds or normalized802CA4)
 modelFlags:number; // model+2, bit10 disables key merging / interpolation
 bankFlags:0|0x200|0x400|0x600; // actual bank-resolution result in1014B0
};
function validate(s:NativeMotionChannel){
 for(const key of ['speed','flags','clip','previousClip','remainingTicks','durationTicks','keyIndex','commands','frame','previousFrame','interpolation','directoryFlags','mergeThreshold','mergeLimit'] as const)if(!Number.isFinite(s[key]))throw new Error('Invalid native motion state '+key);
 integer(s.speed,0,255,'speed');integer(s.flags,0,65535,'flags');
 for(const key of ['clip','previousClip','remainingTicks','durationTicks','keyIndex','frame','previousFrame'] as const)integer(s[key],-32768,32767,key);
 integer(s.commands,0,0xffffffff,'commands');for(const key of ['directoryFlags','mergeThreshold','mergeLimit'] as const)integer(s[key],0,255,key);
}
/** BC740 only. 022B80's stop-after-cycle bit20 and model bit10 are separate
 * caller assignments, and must be supplied from the actual actor request. */
export function requestNativeMotion(s:NativeMotionChannel,clip:number){validate(s);integer(clip,0,32767,'requested clip');s.clip=clip;s.previousClip=-1;s.flags&=0xffdc;s.keyIndex=0;s.remainingTicks=0;}
/** 101D50, used by EV0744E0. It differs from actor BC740: clears bit8 and
 * writes999. Native key pointer+32 is rebound by the subsequent evaluator;
 * this value-only projection resolves that pointer through NativeMotionBank. */
export function restartNativeMotion(s:NativeMotionChannel,clip:number){validate(s);integer(clip,0,32767,'restart clip');s.clip=clip;s.previousClip=-1;s.keyIndex=0;s.flags&=0xffd4;s.remainingTicks=999;}
/** 101CE0 after101DB0 has resolved a bank: sum duration words through the
 * terminal entry, with the native1024-entry prefix limit. Units are frames. */
export function nativeMotionDurationFrames(bank:NativeMotionBank,clipId:number){
 const clip=bank.getClip(clipId);return clip?nativeMotionClipDurationFrames(clip):0;
}
export function nativeMotionClipDurationFrames(clip:NativeMotionClip){
 let total=0;
 for(let i=0;i<clip.keys.length&&i<1024;i++){const word=clip.keys[i].durationWord;if(word&0x8000)return (total+(word&0x7fff))>>>0;total=(total+word)>>>0;}
 return total;
}
function keyAt(clip:NativeMotionClip,index:number){const key=clip.keys[index];if(!key)throw new Error('Native motion key index outside resolved clip');return key;}
function duration(word:number){const n=word&0x7fff;return n===9999?32767:Math.min(32766,n*32);}

/** Evaluate one RESOLVED ordinary channel. The owner resolves primary/alternate
 * banks first. No absent bank/actor is fabricated. Returns the native stop flag
 * used to suppress model+217 evaluation in the two-channel owner. */
export function advanceNativeMotionChannel(s:NativeMotionChannel,bank:NativeMotionBank,tick:NativeMotionTick){
 validate(s);integer(tick.integerDelta,0,192,'integer delta');integer(tick.modelFlags,0,65535,'model flags');
 if(!Number.isFinite(tick.floatingDelta)||tick.floatingDelta<0||!Number.isFinite(f(tick.floatingDelta))||![0,0x200,0x400,0x600].includes(tick.bankFlags))throw new Error('Explicit native motion clock/bank state required');
 s.interpolation=0;let flags=(s.flags&0xf1fb)|tick.bankFlags;
 if(flags&0x10)return {kind:'paused' as const,stopAfterCycle:false};
 const clip=bank.getClip(s.clip);
 if(!clip){s.flags=(s.flags&0xf9ff)|0x80f;s.remainingTicks=0;return {kind:'missing-clip' as const,stopAfterCycle:false};}
 s.directoryFlags=clip.directoryFlags;
 const delta=s.speed===32?tick.integerDelta:Math.trunc(tick.integerDelta*s.speed/32);
 const floating=s.speed===32?f(tick.floatingDelta):f(f(f(s.speed)*f(tick.floatingDelta))*f(.03125));
 let remaining=s.remainingTicks;
 if(s.clip===s.previousClip){
  if(remaining!==32767){remaining=i16(remaining-delta);if(remaining<=0&&(flags&2)&&!(flags&1)){remaining=1;flags|=1;}}
  let commands=0;
  while(remaining<=0){
   let carry=remaining;
   if(flags&2){
    flags&=0xfff4;
    // Original jumps past the state stores. Keep the old channel flags and
    // timer; setting an invented 'completed' state here changes native behavior.
    if(flags&0x20)return {kind:'held' as const,stopAfterCycle:true};
    s.keyIndex=0;carry=0;
   }else s.keyIndex=i16(s.keyIndex+1);
   const key=keyAt(clip,s.keyIndex);s.previousFrame=s.frame;s.frame=key.frame;commands=(commands|key.commands)>>>0;s.commands=commands;
   if(key.durationWord&0x8000)flags|=2;
   const ticks=duration(key.durationWord);s.durationTicks=ticks;flags|=4;
   remaining=ticks===32767?ticks:i16(carry+ticks);
   if((flags&2)||key.parameter20>0){if(remaining<1)remaining=1;break;}
   if(remaining>0)break;
  }
 }else{
  s.previousClip=s.clip;flags&=0xfff4;s.flags&=~0x20;s.keyIndex=0;
  let key=keyAt(clip,0),word=key.durationWord,frame=key.frame,commands=key.commands;
  if(!(tick.modelFlags&0x10)){
   let threshold=8,limit=4,merge=false;
   if(s.mergeThreshold||s.mergeLimit){threshold=s.mergeThreshold;limit=s.mergeLimit;merge=i16(word)>1&&i16(word)<threshold;}
   else merge=((word-2)&65535)<=1;
   s.mergeThreshold=0;s.mergeLimit=0;
   if(merge){word=0;commands=0;for(let j=0;j<limit;j++){
    if(keyAt(clip,s.keyIndex).durationWord&0x8000)break;
    if(keyAt(clip,s.keyIndex+1).durationWord&0x8000)break;
    s.keyIndex=j;key=keyAt(clip,j);word=i16(word+i16(key.durationWord));commands=(commands|key.commands)>>>0;if(i16(word)>=threshold)break;
   }frame=keyAt(clip,s.keyIndex).frame;}
  }
  if(word&0x8000)flags|=2;
  remaining=duration(word);flags|=4;s.previousFrame=s.frame;s.frame=frame;s.commands=commands;s.durationTicks=remaining;
 }
 if(remaining<=delta&&(flags&2))flags|=1;if(remaining===32767)flags|=8;
 s.interpolation=tick.modelFlags&0x10?1:remaining>delta?f(floating/f(remaining)):1;
 s.flags=flags&65535;s.remainingTicks=i16(remaining);
 return {kind:'updated' as const,stopAfterCycle:false};
}

/** 1013D0's model byte+217 expression. This does not assume what downstream
 * material passes do with that byte. The owner calls it only for flag100 and
 * when neither native channel returned the stop-after-cycle branch. */
export function nativeMotionByte217(s:NativeMotionChannel,bank:NativeMotionBank,currentByte:number){
 validate(s);integer(currentByte,0,255,'model byte217');const clip=bank.getClip(s.clip);if(!clip)throw new Error('Native model byte217 requires resolved clip');
 const key=keyAt(clip,s.keyIndex);if(key.parameter20===0)return 0;
 const previous=keyAt(clip,s.keyIndex>0?s.keyIndex-1:s.keyIndex);
 const a=Math.trunc(f(128-f(f(key.parameter20*128)/100))),b=Math.trunc(f(f(f(previous.parameter20*-128)/100)+128));
 if(!s.durationTicks)throw new Error('Native model byte217 division by zero');
 const value=(a-Math.trunc(Math.imul(s.remainingTicks,a-b)/s.durationTicks))&255;return value||1;
}
