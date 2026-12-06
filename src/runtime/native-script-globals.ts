import type {NativeRandom} from './native-random.ts';
export const NATIVE_UI_SEPIA_FLAG=4;
export const NATIVE_SCRIPT_DIALOGUE_FLAG=0x10000;
/** Shared flag containers may be accessors over world/save/backend state. */
export type NativeFlagWord={flags:number};
export type NativeScriptGlobals={
 contextOwner?:object;
 scriptFlags:number;textSpeed:number;textDelay:number;resourceLoaded:number;scanLimit:number;
 world:NativeFlagWord;platform787024:NativeFlagWord;platform786FC8:NativeFlagWord;
 random?:NativeRandom;platformQuery?:()=>number;gameFlags?:NativeFlagWord;
};
/** A5DC0 assignments after a LIN has been installed (root or owned call). */
export function initializeNativeLinLoad(globals:NativeScriptGlobals){globals.textSpeed=1;globals.textDelay=0;globals.resourceLoaded=1;globals.scanLimit=8;}
/** A3DB0: normal fades hold dispatch; modes2/3 allow execution during fade.
 * The allow bit is cleared only after the active fade bit is absent. */
export function nativeScriptFadeBlocked(globals:NativeScriptGlobals){if(globals.world.flags&0x400000)return !(globals.scriptFlags&0x100000);globals.scriptFlags=(globals.scriptFlags&~0x100000)>>>0;return false;}
/** 09C32D/09E860 retire an ungated saved voice before transferring control. */
export function releaseNativeSavedDialogue(memory:DataView,stopVoice:()=>void){
 const at=(address:number)=>address-0x760750,flags=at(0x76075c);
 if((memory.getUint32(flags,true)&0x60000)!==0x20000)return;
 const saved=at(0x767e30+1032*memory.getInt32(at(0x767290),true));
 if(saved<0||saved>=memory.byteLength)throw Error('Native saved dialogue storage unavailable');
 if(memory.getInt8(saved)>0)stopVoice();
 memory.setUint32(flags,memory.getUint32(flags,true)&~0x20000,true);
 memory.setInt32(at(0x7b975c),0,true);memory.setInt32(at(0x767298),0,true);
}
function flagWord(w:NativeFlagWord|undefined){if(!w||!Number.isInteger(w.flags)||w.flags<0||w.flags>0xffffffff)throw Error('Required shared native flag owner missing');return w;}
/** 09D970. Validate required side-effect owner before any bit is written. */
export function writeNativeScriptFlag(flags:Uint32Array,id:number,value:number,globals?:NativeScriptGlobals){
 if(!Number.isInteger(id)||id<0||id>=flags.length*32)throw Error('Flag ID outside supported state');const set=value!==0;
 const owner=id===0x7ef&&!set?flagWord(globals?.world):id===0x7f5&&set?flagWord(globals?.platform787024):id===0x518&&set?flagWord(globals?.platform786FC8):null;
 const at=id>>>5,mask=1<<(id&31);flags[at]=set?flags[at]|mask:flags[at]&~mask;
 if(owner)owner.flags=(id===0x7ef?owner.flags&~0x100:owner.flags|(id===0x7f5?0x200000:0x1000000))>>>0;
}
/** A0F70 special reads query116F90;9994 is constant0 in this Steam handler. */
export function nativeExternalScriptFlag(id:number,globals?:NativeScriptGlobals):number|undefined{
 if(id===9994)return 0;if(![9990,9991,9993].includes(id))return undefined;
 if(!globals?.platformQuery)throw Error('Native116F90 platform/input query required');const value=globals.platformQuery();if(!Number.isInteger(value))throw Error('Invalid native platform query');return Number(value===({9990:0,9991:1,9993:2}[id]));
}
/** 09DCA0 arithmetic. Out-of-range work3 changes the WORK value but retains
 * prior text speed, as the native switch has no default store. */
export function writeNativeScriptWork(work:Int32Array,index:number,operation:number,operand:number,globals?:Pick<NativeScriptGlobals,'textSpeed'>):boolean{
 if(!Number.isInteger(index)||index<0||index>=work.length||!Number.isInteger(operation)||operation<0||operation>4||!Number.isInteger(operand)||operand<0||operand>65535)throw Error('Invalid native work operation');
 if(index===3&&!globals)throw Error('Shared native text speed owner required');const old=work[index],value=(operation===0?operand:operation===1?old+operand:operation===2?old-operand:operation===3?Math.imul(old,operand):operand?Math.trunc(old/operand):old)|0;
 work[index]=index===0?Math.imul(value,32):value;if(index===3&&value>=0&&value<4)globals!.textSpeed=[128,64,0,256][value];return index===0;
}
/** A3DB0 consumes the countdown update even when it reaches zero. This is
 * only the countdown gate, not a replacement for UI/resource/input barriers. */
export function consumeNativeScriptDelay(work:Int32Array,nativeDelta:number){if(!Number.isInteger(nativeDelta)||nativeDelta<0||nativeDelta>192)throw Error('Invalid script countdown delta');if(work[0]<=0)return false;work[0]=Math.max(0,work[0]-nativeDelta);return true;}
