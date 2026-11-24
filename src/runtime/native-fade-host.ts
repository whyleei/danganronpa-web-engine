import type {LinHost,LinMachine} from './lin-machine.ts';import type {LinInstruction} from '../formats/lin.ts';
import {advanceFade,startFadeToColor,startFadeFromColor,type FadeState} from './fade.ts';
import type {NativeScriptGlobals} from './native-script-globals.ts';
export type NativeGameMode={mode:number;submode:number};
/** 09D8B0 ->2630/25D0;24D0 update and renderer submission. Palette, mode,
 * world flags and compositor are explicit owners. Never completes missing I/O. */
export class NativeFadeHost implements LinHost {
 readonly state:FadeState;private palette:Uint32Array;private mode:NativeGameMode;private globals:NativeScriptGlobals;private composite:(color:number)=>void;
 constructor(state:FadeState,palette:Uint32Array,mode:NativeGameMode,globals:NativeScriptGlobals,composite:(color:number)=>void){if(!(palette instanceof Uint32Array)||palette.length!==256||typeof composite!=='function')throw Error('Native palette and fade compositor required');this.state=state;this.palette=palette;this.mode=mode;this.globals=globals;this.composite=composite;}
 execute(c:LinInstruction,_machine:LinMachine){if(c.opcode!==0x7016)return undefined;const [mode,color,rate]=c.operands;if(mode>3)throw Error('Unsupported native fade mode');
  if(mode===0||mode===2){if(this.mode.mode===1&&this.mode.submode===0&&(this.state.worldFlags&0x500)&&!(this.globals.scriptFlags&0x10000000))return {yield:true};startFadeFromColor(this.state,rate,color,this.palette);}
  else startFadeToColor(this.state,rate,color,this.palette);
  if(mode>=2)this.globals.scriptFlags=(this.globals.scriptFlags|0x100000)>>>0;return {yield:true};
 }
 /** Rendering phase24D0. Schedule in the recovered outer loop, independently
  * of LIN dispatch. The script gate only reads world bit400000. */
 advance(nativeDelta:number){advanceFade(this.state,nativeDelta);if(this.state.worldFlags&0xc00000)this.composite(this.state.color);}
}
