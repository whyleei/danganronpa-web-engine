import {decodeLinInstructionAt} from '../formats/lin.ts';
import {nativeScanLin,type NativeLinScanState} from './native-lin-scan.ts';
import type {NativeScriptContexts,NativeContextEvent} from './native-script-context.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import type {WorldTrigger} from './world-interaction.ts';
const word=(p:Uint8Array)=>p[0]*256+p[1],f=Math.fround;
/** A8450: condition-aware scans, native end-label and current PC effects.
 * Bounds reuse the recovered RECT00 converter. Missing volumes remain a gate
 * rather than using uninitialized native registry bytes as playable bounds. */
export function registerNativeEventCallbacks(ctx:NativeScriptContexts,event:NativeContextEvent,resource:NativeEventDataResource,scan:NativeLinScanState,depth=ctx.host.depth){
 const file=ctx.fileAt(depth),next:WorldTrigger[]=[];
 let pc=file.bytecodeOffset;
 const advance=(offset:number)=>{ctx.setPcAt(depth,offset);pc=offset;};
 ctx.installCallbacks([],depth);advance(pc);let found=false;
 while(pc<file.bytecodeEnd){const c=nativeScanLin(file,0x7023,pc,scan);if(!c)break;advance(c.nextOffset);if(word(c.operands)===event.id){found=true;break;}}
 if(found){const jump=decodeLinInstructionAt(file,pc);if(jump.opcode!==0x701b)throw Error('Native ERROR BOX COMMAND');const label=word(jump.operands);let end:number|undefined;
  for(let pc=file.bytecodeOffset;pc<file.bytecodeEnd;){const c=decodeLinInstructionAt(file,pc);if(c.opcode===0x7018&&word(c.operands)===label){end=c.nextOffset;break;}pc=c.nextOffset;}
  if(end===undefined||end<=jump.nextOffset)throw Error('Native callback end-label unavailable');advance(jump.nextOffset);
  while(pc<end){const c=nativeScanLin(file,0x7024,pc,scan,end);if(!c)break;advance(c.nextOffset);if(next.length>=64)break;const [group,id]=c.operands,volume=resource.volumes.find(v=>v.group===group&&v.id===id);if(!volume)throw Error('Native callback RECT00 owner missing');const a=volume.cornerA,b=volume.cornerB;next.push({eventId:event.id,group,id,action:volume.action,entryOffset:c.nextOffset,minimum:[Math.min(a[0],b[0]),Math.min(a[1],b[1])],maximum:[Math.max(a[0],b[0]),Math.max(a[1],b[1])],centerZ:f(f(a[2]+b[2])*.5),zTolerance:volume.flags&1?1000:f(.2),volume});ctx.installCallbacks(next,depth);}
 }
 advance(file.bytecodeOffset);return ctx.callbacksAt(depth);
}
