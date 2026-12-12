import type {NativeUiResources} from './native-ui-resource.ts';import type {NativeScriptContexts} from './native-script-context.ts';import type {NativeActorPool} from './native-actor-pool.ts';import {resetNativeParticlePools,type NativeParticleResetState} from './native-scene-lifecycle.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {LinInstruction} from '../formats/lin.ts';
import type {NativePortraits} from './native-portrait.ts';
import type {NativeLinPictures} from './native-lin-picture.ts';
import {NATIVE_TRANSITION_SOUND} from './native-event-sound.ts';
const BASE=0x760750,PERMANENT_SHEET=0x7862ac-BASE,STAGE_SHEET=0x7862b0-BASE;

export function isNativeScriptCheckpointRestart(command:LinInstruction){
 return command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x41;
}
/** 09CF50 retries the same command while either existing UI owner is busy. */
export function executeNativeLinTeardown(command:LinInstruction,portraits:Pick<NativePortraits<unknown>,'closeForScriptTeardown'>,pictures:Pick<NativeLinPictures<unknown>,'busy'>){
 if(isNativeScriptCheckpointRestart(command))return {yield:true,teardown:true as const};
 if(command.opcode!==0x700f)return;
 if(portraits.closeForScriptTeardown()||pictures.busy)return {yield:true,nextOffset:command.offset};
 return {yield:true,teardown:true as const};
}
/** BBE10 leaves borrowing the canonical UI/context/pool/cache. Platform BSS
 * views below are the state future haptic/audio adapters must also consume.
 * Live audio and unknown resource branches stop at the actual dependency. */
export class NativeModeCleanup<T,C=T>{
 readonly trace:number[]=[];readonly haptics=new Uint8Array(64);readonly rumble=new Float32Array(8);readonly soundWork=new Uint8Array(2920);
 private v:DataView;private sound:DataView;private seBase:number;private seCount:number;private contexts:NativeScriptContexts;private ui:NativeUiResources<T>;private pool:NativeActorPool<C>;private particles:NativeParticleResetState;private audioEnabled:()=>boolean;
 constructor(memory:Uint8Array,sound:Uint8Array,contexts:NativeScriptContexts,ui:NativeUiResources<T>,pool:NativeActorPool<C>,particles:NativeParticleResetState,audioEnabled:()=>boolean){this.v=new DataView(memory.buffer,memory.byteOffset,memory.length);this.sound=new DataView(sound.buffer,sound.byteOffset,sound.length);this.contexts=contexts;this.ui=ui;this.pool=pool;this.particles=particles;this.audioEnabled=audioEnabled;this.seBase=this.ptr(72);this.seCount=this.sound.getUint32(80,true);if(this.seBase+24*this.seCount>sound.length)throw Error('Native SOUND effect table outside source');}
 private ptr(p:number){const n=this.sound.getBigUint64(p,true);if(n>BigInt(this.sound.byteLength))throw Error('Native SOUND pointer outside source');return Number(n);}
 platform:NativePlayerStartupGlobals|null=null;
 clearScriptUi?:()=>void;
 finishEventScripts?:(clearLin:()=>Promise<void>,current:()=>boolean)=>Promise<void>;
 releaseSongGauge?:()=>void;
 releaseMapSounds?:()=>void;
 releaseSoundSheet?:(sheet:number)=>void;
 playTransitionCue?:(id:number)=>void;
 bgmPlaying(){return this.audioEnabled()&&new DataView(this.soundWork.buffer).getUint16(472,true)!==0;}
 stopBgm(_rate:number){if(this.bgmPlaying())throw Error('Native12C190 live audio fade/stop backend unavailable');}
 /** BD820 metadata prefix, including BDA10 bank ID publication even when
  *12BD30 follows its confirmed audio-disabled branch. Not full audio boot. */
 initializeSoundMetadata(){if(this.audioEnabled())throw Error('Native BD820 live audio backend unavailable');this.v.setInt32(PERMANENT_SHEET,-1,true);this.v.setInt32(STAGE_SHEET,-1,true);for(let p=0x7862dc;p<0x7863dc;p+=8)this.v.setInt32(p-BASE,-1,true);const base=this.ptr(40),count=this.sound.getUint32(48,true);for(let i=0;i<count;i++){if(base+24*i+18>this.sound.byteLength)throw Error('Native sound bank table outside source');if(this.sound.getInt16(base+24*i+16,true)===1){this.v.setInt32(PERMANENT_SHEET,i,true);break;}}}
 hasSoundSheet(sheet:number|undefined){return sheet!==undefined&&sheet>=0&&(this.v.getInt32(PERMANENT_SHEET,true)===sheet||this.v.getInt32(STAGE_SHEET,true)===sheet);}
 /** 085C70: only normal chapter entries replace the optional stage bank. */
 activateChapterSound(chapter:number,modeFlags:number,entryFlags:number,auxiliary:boolean){
  if(modeFlags&0x400||entryFlags&0x1000||auxiliary||chapter<1||chapter>5||this.v.getInt32(STAGE_SHEET,true)===chapter)return;
  if(chapter>=this.sound.getUint32(48,true))throw Error('Native BDA10 chapter sound sheet outside source');
  this.unloadStageSound();
  this.v.setInt32(STAGE_SHEET,chapter,true);
 }
 /** BD7C0/12BC50 unload the transient bank and protect the BD820 permanent bank. */
 private unloadStageSound(){
  const previous=this.v.getInt32(STAGE_SHEET,true);
  if(previous<0)return;
  this.releaseSoundSheet?.(previous);
  this.v.setInt32(STAGE_SHEET,-1,true);
 }
 finishEventExit(current=()=>true){
  this.trace.push(0xa2b40);
  const clearLin=()=>Promise.resolve(this.call(0xa3130));
  if(this.finishEventScripts)return this.finishEventScripts(clearLin,current);
  if(this.contexts.host.depth<8||this.contexts.eventScripts.rows.some(row=>row.state===1))
   throw Error('Native A2B40 exit scan owner unavailable');
  return clearLin().then(clearLin);
 }
 call(address:number,..._args:number[]):void|Promise<void>{
  if(address===0xa2b40)return this.finishEventExit();
  this.trace.push(address);const v=this.v,at=(p:number)=>p-0x760750;
  if(address===0x125f30){this.ui.synchronizeTextureDestruction();return;}
  if(address===0x2800){if(!this.platform)throw Error('Native002800 platform time owner unavailable');this.platform.dword(0x313be8,Math.max(this.platform.readDword(0x313be8,true),0));return;}
  if(address===0x7e8c0)return this.ui.prepareTemporaryName();
  if(address===0x12a150){this.haptics.fill(0);const h=new DataView(this.haptics.buffer);h.setFloat32(48,Math.fround(.03),true);h.setFloat32(52,Math.fround(.03),true);this.rumble[0]=this.rumble[4]=0;return;}
  if(address===0xbd1b0){const work=new DataView(this.soundWork.buffer);for(let i=0;i<32;i++)if(work.getUint16(930+2*i,true)===255)throw Error('Native BD1B0 live sound-handle release unavailable');return;}
  if(address===0xbdc80){if(this.audioEnabled())throw Error('Native12CC30 live audio stop unavailable');return;}
  if(address===0xbd7c0){this.unloadStageSound();return;}
  if(address===0xbd650){
   if(this.seCount<=NATIVE_TRANSITION_SOUND)throw Error('Native BD650 transition cue missing');
   const sheet=this.sound.getInt16(this.seBase+24*NATIVE_TRANSITION_SOUND,true);
   if(!this.hasSoundSheet(sheet))return;
   if(this.playTransitionCue){this.playTransitionCue(NATIVE_TRANSITION_SOUND);return;}
   if(this.audioEnabled())throw Error('Native12C610 live sound start unavailable');
   return; // With audio disabled, 12C610 returns no handle.
  }
  if(address===0xe3210){this.ui.setGlobalVisible(3,false);return;}if(address===0xe3260){this.ui.setGlobalVisible(4,false);return;}if(address===0xe3390){this.ui.setGlobalVisible(1,false);return;}if(address===0xe34f0){this.ui.setGlobalVisible(this.contexts.globals.gameFlags!.flags&2?2:0,false);return;}
  if(address===0x7e890){this.ui.releaseTemporaryName();return;}
  if(address===0xf2020){
   if(!this.releaseSongGauge)throw Error('Native F2020 song gauge owner unavailable');
   this.releaseSongGauge();return;
  }
  if(address===0xbb950){
   if(this.releaseMapSounds){this.releaseMapSounds();return;}
   const count=v.getInt32(at(0x78623c),true);
   if(count<0||count>2)throw Error('Native BB950 map sound marker count unavailable');
   for(let i=0;i<count;i++)if(v.getInt32(at(0x786248+4*i),true)!==-1)throw Error('Native BB950 live map sound handle unavailable');
   return;
  }
  if(address===0xa3130){
   return this.contexts.clearForMode({releaseScriptUi:this.clearScriptUi,mode:v.getInt32(at(0x7ebbac),true),modeFlags:v.getUint32(at(0x7ebbb4),true),texture:id=>{this.ui.releaseNativeTexture(id);},ui:id=>this.ui.releaseWithProtection(id),io:()=>{throw Error('Native10D800 live script IO release unavailable');},call:a=>{const r=this.call(a);if(r)throw Error('Native script cleanup async leaf unavailable');}});
  }
  if([0x85bb0,0x85b80,0x85b20,0x85b50,0x85af0].includes(address)){
   this.pool.resetModeStorage(address);
   // The native pointer is overwritten by 06072F after the next allocation.
   // Drop the JS reference when 085B80 invalidates that pool generation.
   if(address===0x85b80&&this.platform)this.platform.cameraBody=null;
   return;
  }
  if(address===0x6af70){resetNativeParticlePools(this.particles);return;}
  throw Error('Native'+address.toString(16)+' mode cleanup unavailable');
 }
}
