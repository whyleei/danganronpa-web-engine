import type {LinHost,LinMachine} from './lin-machine.ts';
import type {LinInstruction} from '../formats/lin.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeModeQueue} from './native-mode-queue.ts';
import {startFadeToColor,type FadeState} from './fade.ts';

/** 09E860 mode1/11 and A2F80. This owner holds no LIN or EV allocation.
 * The saved IDs/actor snapshot occupy the original common script storage.
 * qword7ECAD8 is an object reference supplied by the eventual EV mode owner. */
export class NativeEventModeCommand implements LinHost {
 readonly contexts:NativeScriptContexts;readonly queue:NativeModeQueue;
 private view:DataView;private actors:()=>Iterable<NativePoolActor>;private fade:FadeState;private palette:Uint32Array;
 private clearSavedDialogue:()=>void;
 constructor(contexts:NativeScriptContexts,queue:NativeModeQueue,memory:Uint8Array,actors:()=>Iterable<NativePoolActor>,fade:FadeState,palette:Uint32Array,clearSavedDialogue:()=>void){this.contexts=contexts;this.queue=queue;this.view=new DataView(memory.buffer,memory.byteOffset,memory.length);this.actors=actors;this.fade=fade;this.palette=palette;this.clearSavedDialogue=clearSavedDialogue;}
 private at(a:number){return a-0x760750;}
 get eventId(){return this.view.getUint16(this.at(0x7ecad0),true);}
 suspended(){if(this.queue.error)throw this.queue.error;return this.queue.pending||this.contexts.activeEvent!==null;}
 get returnScript():[number,number,number]{return [0,1,2].map(i=>this.view.getUint16(this.at(0x7ecad2+2*i),true)) as [number,number,number];}
 private snapshot(){
  const v=this.view,at=(a:number)=>this.at(a),ids=this.contexts.coordinates;v.setInt32(at(0x76a198),0,true);ids.forEach((id,i)=>v.setInt32(at(0x76a19c+4*i),(id<<16)>>16,true));let count=0;
  for(const actor of this.actors()){if(count>=16)break;if(!(actor.flags&256)||(actor.flags8&4096))continue;if(!actor.model)throw Error('Native A2F80 eligible actor model missing');const p=at(0x76a1a8+20*count);v.setInt32(p,actor.i16(0),true);v.setInt32(p+4,actor.i16(64),true);for(let i=0;i<3;i++)v.setUint32(p+8+4*i,actor.model.u32(8+4*i),true);v.setInt32(at(0x76a198),++count,true);}
 }
 execute(c:LinInstruction,machine:LinMachine){
  if(c.opcode!==0x7028)return undefined;if(machine.file!==this.contexts.file)throw Error('Native7028 LIN/context owner mismatch');const mode=c.operands[2];if(mode!==1&&mode!==11)throw Error('Native7028 mode '+mode+' lifecycle unavailable');const g=this.contexts.globals,v=this.view,at=(a:number)=>this.at(a);
  if(!g.gameFlags)throw Error('Native7028 game flags owner missing');
  if(!(g.world.flags&0x800000)){startFadeToColor(this.fade,15,0,this.palette);g.scriptFlags=(g.gameFlags.flags&4?g.scriptFlags|1:g.scriptFlags&~1)>>>0;g.gameFlags.flags=(g.gameFlags.flags|4)>>>0;this.contexts.pc=c.offset;return {yield:true,nextOffset:c.offset};}
  if(this.queue.pending)throw Error('Native7028 entered while mode queue active');
  v.setUint16(at(0x7ecad0),c.operands[0]*256+c.operands[1],true);this.contexts.coordinates.forEach((id,i)=>v.setUint16(at(0x7ecad2+2*i),id,true));v.setBigUint64(at(0x7ecad8),0n,true);this.snapshot();v.setUint8(at(0x76727e),0);
  let flags=g.scriptFlags;if(!(flags&0x40000)&&(flags&0x20000)){const index=v.getInt32(at(0x767290),true),saved=at(0x767e30+1032*index);if(saved<0||saved>=v.byteLength)throw Error('Native7028 saved dialogue storage unavailable');if(v.getInt8(saved)>0){this.clearSavedDialogue();flags=g.scriptFlags;}v.setInt32(at(0x7b975c),0,true);v.setInt32(at(0x767298),0,true);flags&=~0x20000;}
  if(!g.gameFlags)throw Error('Native7028 game flags owner missing');if(!(flags&1))g.gameFlags.flags=(g.gameFlags.flags&~4)>>>0;g.scriptFlags=(flags|0x100000)>>>0;v.setUint8(at(0x76a41c),0);this.contexts.pc=c.nextOffset;this.queue.request(1,1,mode===11?2560:512);return {yield:true};
 }
}
