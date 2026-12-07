import type {LinInstruction} from '../formats/lin.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {releaseNativeSavedDialogue,type NativeScriptGlobals} from './native-script-globals.ts';
import {NATIVE_STEAM_VOICE_LANGUAGE} from './native-event-sound.ts';

const ACTIVE=0x100, BACKDROP=0x200, STOP_TIMER=0x400;
const movieAudioGroups=[[0,16],[32,49],[66,88],[110,124],[138,153],[168,186],[204,209]] as const;

/** B6C20 resolves numbered Steam movies by their group of one hundred. */
export function steamMoviePath(id:number,folder:string){
 if(!Number.isSafeInteger(id)||id<0||id>65535)throw Error('Invalid Steam movie ID');
 const caption=String(id).padStart(3,'0');
 const group=String(Math.floor(id/100)*100).padStart(3,'0');
 return 'data/'+folder+'/'+group+'/movie_'+caption+'.usm';
}

/** B6C20 uses the shared voice setting, with Japanese on USM channel 1. */
export function steamMovieSource(id:number,voice:'jp'|'en'=NATIVE_STEAM_VOICE_LANGUAGE){
 return {path:steamMoviePath(id,'ha'),audioTrack:voice==='jp'?1:0};
}

/** 002690 reads the PARAMS64 movie numbers and gains as parallel terminated lists. */
export function nativeMovieVolume(params:Uint8Array,id:number){
 const group=movieAudioGroups[Math.floor(id/100)];
 if(!group)return 0;
 const view=new DataView(params.buffer,params.byteOffset,params.byteLength);
 const base=Number(view.getBigUint64(56,true)),count=view.getUint32(64,true);
 if(!base||base+4*count>params.length)throw Error('Native 002690 movie parameter table unavailable');
 const [numbers,gains]=group;
 for(let i=0;numbers+i<gains&&gains+i<count;i++){
  const number=view.getInt32(base+4*(numbers+i),true);
  if(number<0)return 0;
  if(number===id)return view.getInt32(base+4*(gains+i),true);
 }
 throw Error('Native 002690 movie group lacks its sentinel');
}

export function nativeMoviePresentation(mode:number,eventMode:boolean){
 return {skippable:mode<10&&!eventMode,backdrop:mode%10!==0};
}

/** 09C160 and 03F850/860 use the canonical LIN and task flags. */
export function beginNativeMovie(g:NativePlayerStartupGlobals,script:NativeScriptGlobals,mode:number,stopVoice:()=>void){
 releaseNativeSavedDialogue(g.runtime,stopVoice);
 const option=mode>=10?0x80:0;
 script.scriptFlags=((script.scriptFlags&~0x380)|ACTIVE|option|(mode%10?BACKDROP:0))>>>0;
 g.byte(0x3173d0,0);g.byte(0x2e27f0,0);
 script.world.flags=(script.world.flags|0x10)>>>0;
 g.dword(0x76a414,3840);
}
export function endNativeMovie(g:NativePlayerStartupGlobals,script:NativeScriptGlobals){
 script.scriptFlags=(script.scriptFlags&~ACTIVE)>>>0;
 g.byte(0x3173d0,1);g.byte(0x2e27f0,1);
 script.world.flags=(script.world.flags&~0x10)>>>0;
}
export function nativeMovieBackdrop(g:NativePlayerStartupGlobals){return (g.readDword(0x76075c)&(ACTIVE|BACKDROP))===BACKDROP;}

/** 09C3CB consumes mode 2 without opening media. A3A80 retires its marker after five presentation samples. */
export function executeNativeMovieStop(c:LinInstruction,g:NativePlayerStartupGlobals){
 if(c.opcode!==0x7005||c.operands[2]!==2)return;
 const flags=g.readDword(0x76075c);
 if(flags&ACTIVE)throw Error('Native 09C160 mode 2 reached during active playback');
 g.byte(0x760754,5);
 g.dword(0x76075c,(flags&~BACKDROP)|STOP_TIMER);
 return {yield:false};
}
export function advanceNativeMovieStop(g:NativePlayerStartupGlobals){
 const flags=g.readDword(0x76075c);
 if(!(flags&STOP_TIMER))return;
 const ticks=g.readByte(0x760754)-1;
 g.byte(0x760754,ticks);
 if(ticks<=0)g.dword(0x76075c,flags&~STOP_TIMER);
}
