import type {LinHost,LinMachine} from './lin-machine.ts';import type {LinInstruction} from '../formats/lin.ts';
import type {NativeMapCache} from './native-map-cache.ts';
/** 09E3D0 mode0 is a non-blocking preload. Mode2's switch/actor/context owner
 * is separate from byte readiness; without it the original command stays put. */
export type NativeMapTransitionOwner<T>={executeMode2:(id:number,instruction:LinInstruction,machine:LinMachine,cache:NativeMapCache<T>)=>{yield:boolean;nextOffset?:number};hold?:(instruction:LinInstruction)=>{yield:boolean;nextOffset?:number}|undefined};
export class NativeMapHost<T> implements LinHost {
 private cache:NativeMapCache<T>;private transition?:NativeMapTransitionOwner<T>;
 constructor(cache:NativeMapCache<T>,transition?:NativeMapTransitionOwner<T>){this.cache=cache;this.transition=transition;}
 execute(c:LinInstruction,m:LinMachine){const held=this.transition?.hold?.(c);if(held)return held;if(c.opcode!==0x7021)return undefined;const id=c.operands[0]*256+c.operands[1],mode=c.operands[2];if(mode===0){this.cache.preload(id);return {yield:false};}if(mode!==2)return {yield:false};if(!this.transition)throw Error('Native map mode2 activation/context owner unavailable');return this.transition.executeMode2(id,c,m,this.cache);}
}
