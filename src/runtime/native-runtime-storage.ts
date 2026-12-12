/** Shared storage binding only. Callers supply initialized memory and real
 * transition adapters; no UI, resource or mode owner is manufactured. */
import {NativeGameState,NATIVE_GAME_STATE_BYTES,type NativeGameAux} from './native-game-state.ts';
import {SCRIPT_GLOBAL_BYTES} from './script-host.ts';
import type {NativeFlagWord} from './native-script-globals.ts';
import type {FadeState} from './fade.ts';
import type {NativeGameMode} from './native-fade-host.ts';
import type {NativeMapCacheState,NativeMapSlot,NativeMapJob} from './native-map-cache.ts';
import type {DialogueWindowState} from './dialogue-host.ts';
import {NativeEventCamera} from './native-event-animation.ts';
export const NATIVE_RUNTIME_STORAGE_BASE=0x760750;
export const NATIVE_RUNTIME_STORAGE_BYTES=0x803dd0-NATIVE_RUNTIME_STORAGE_BASE;
export function bindNativeRuntimeStorage(memory:Uint8Array){
 if(memory.length!==NATIVE_RUNTIME_STORAGE_BYTES||memory.byteOffset%4)throw Error('Explicit aligned native runtime storage required');
 const base=NATIVE_RUNTIME_STORAGE_BASE,v=new DataView(memory.buffer,memory.byteOffset,memory.length);
 const byte=(at:number)=>({get value(){return v.getUint8(at-base);},set value(n:number){v.setUint8(at-base,n);}});
 const flag=(at:number):NativeFlagWord=>({get flags(){return v.getUint32(at-base,true);},set flags(n:number){v.setUint32(at-base,n,true);}});
 const sentinel=byte(0x7eaac7),mode=byte(0x7eaac3),auxiliary=byte(0x7eaac5),options=byte(0x7eaab0);
 const aux:NativeGameAux={get sentinelByte(){return sentinel.value;},set sentinelByte(n:number){sentinel.value=n;},get modeByte(){return mode.value;},set modeByte(n:number){mode.value=n;},get auxiliaryByte(){return auxiliary.value;},set auxiliaryByte(n:number){auxiliary.value=n;},get optionsTag(){return options.value;},set optionsTag(n:number){options.value=n;}};
 const world=flag(0x7ebba0),platform787024=flag(0x787024),platform786FC8=flag(0x786fc8);
 const scriptText={
  counters:memory.subarray(0x76709d-base,0x7670a0-base),
  get settingsByte(){return v.getUint8(0x7b931d-base);},
  get page(){return v.getUint32(0x76a400-base,true);},
  set page(value){v.setUint32(0x76a400-base,value,true);}
 };
 const dialogueWindow:DialogueWindowState={
  get open(){return v.getUint8(0x7670a0-base)!==0;},set open(value){v.setUint8(0x7670a0-base,Number(value));},
  get speakerActive(){return v.getUint8(0x769af4-base)!==0;},set speakerActive(value){v.setUint8(0x769af4-base,Number(value));},
  get resultMode(){return v.getUint8(0x7670a4-base)!==0;},
  get openingTicks(){return v.getInt16(0x767098-base,true);},set openingTicks(value){v.setInt16(0x767098-base,value,true);},
  get waiting(){return !!(v.getUint8(0x76075c-base)&0x10);},
  set waiting(value){const at=0x76075c-base;v.setUint8(at,(v.getUint8(at)&~0x10)|(value?0x10:0));},
  get waitTicks(){return v.getInt32(0x76708c-base,true);},set waitTicks(value){v.setInt32(0x76708c-base,value,true);},
  line:{
   get active(){return v.getUint8(0x76709c-base)!==0;},set active(value){v.setUint8(0x76709c-base,Number(value));},
   get revealing(){return v.getUint8(0x76709b-base)!==0;},set revealing(value){v.setUint8(0x76709b-base,Number(value));},
   get revealTicks(){return v.getInt32(0x767084-base,true);},set revealTicks(value){v.setInt32(0x767084-base,value,true);},
   get dwellTicks(){return v.getInt32(0x767088-base,true);},set dwellTicks(value){v.setInt32(0x767088-base,value,true);}
  }
 };
 const mapSlot=(at:number):NativeMapSlot=>({get id(){return v.getInt16(at-base,true);},set id(n:number){v.setInt16(at-base,n,true);},get status(){return v.getInt16(at+2-base,true);},set status(n:number){v.setInt16(at+2-base,n,true);}});
 const mapJob=(at:number):NativeMapJob=>({get id(){return v.getInt32(at-base,true);},set id(n:number){v.setInt32(at-base,n,true);},get option(){return v.getUint8(at+4-base);},set option(n:number){v.setUint8(at+4-base,n);},get busy(){return v.getUint8(at+5-base);},set busy(n:number){v.setUint8(at+5-base,n);}});
 const mapCache:NativeMapCacheState={world,slots:[mapSlot(0x7ec25c),mapSlot(0x7ec260)],jobs:[mapJob(0x76b700),mapJob(0x76b708)],get activeSlot(){return v.getInt16(0x7ec250-base,true);},set activeSlot(n:number){v.setInt16(0x7ec250-base,n,true);},get pause(){return v.getUint8(0x76af7a-base);},set pause(n:number){v.setUint8(0x76af7a-base,n);},get acknowledged(){return v.getUint8(0x76af7b-base);},set acknowledged(n:number){v.setUint8(0x76af7b-base,n);},deferred:{get id(){return v.getInt32(0x76b710-base,true);},set id(n:number){v.setInt32(0x76b710-base,n,true);},get slot(){return v.getInt32(0x76b714-base,true);},set slot(n:number){v.setInt32(0x76b714-base,n,true);},get option(){return v.getUint8(0x76b718-base);},set option(n:number){v.setUint8(0x76b718-base,n);}}};
 const modeState:NativeGameMode={get mode(){return v.getInt32(0x7ebbac-base,true);},set mode(n:number){v.setInt32(0x7ebbac-base,n,true);},get submode(){return v.getInt32(0x7ebbb0-base,true);},set submode(n:number){v.setInt32(0x7ebbb0-base,n,true);}};
 const fade:FadeState={get worldFlags(){return world.flags;},set worldFlags(n:number){world.flags=n;},get color(){return v.getUint32(0x7eca80-base,true);},set color(n:number){v.setUint32(0x7eca80-base,n,true);},get rate(){return v.getInt32(0x7ecac0-base,true);},set rate(n:number){v.setInt32(0x7ecac0-base,n,true);},get progress(){return v.getInt32(0x7ecac4-base,true);},set progress(n:number){v.setInt32(0x7ecac4-base,n,true);},get direction(){return v.getInt32(0x7ecac8-base,true) as 0|1;},set direction(n:0|1){v.setInt32(0x7ecac8-base,n,true);}};
 const game=new NativeGameState(memory.subarray(0x7b9360-base,0x7b9360-base+NATIVE_GAME_STATE_BYTES),memory.subarray(0x786a90-base,0x786a90-base+NATIVE_GAME_STATE_BYTES),world,aux);
 return {memory,game,eventCamera:new NativeEventCamera(memory),aux,world,platform787024,platform786FC8,modeState,fade,mapCache,dialogueWindow,scanMetadata:scriptText,get scriptTransitionMarker(){return v.getInt32(0x76075a-base,true);},scriptGlobals:memory.subarray(0,SCRIPT_GLOBAL_BYTES)};
}
/** A3530 storage prefix only. Subsequent UI/font/pool resource creation
 * remains an explicit dependency of the native owner. */
export function initializeNativeScriptStorage(globals:Uint8Array){
 if(globals.length!==SCRIPT_GLOBAL_BYTES)throw Error('Native script storage required');globals.fill(0,0,0x9cd0);const v=new DataView(globals.buffer,globals.byteOffset,globals.byteLength);v.setUint16(0,0x0801,true);v.setUint8(2,0xff);v.setUint32(0x767094-NATIVE_RUNTIME_STORAGE_BASE,1,true);
 v.setInt32(0x769af0-NATIVE_RUNTIME_STORAGE_BASE,-1,true);
}
