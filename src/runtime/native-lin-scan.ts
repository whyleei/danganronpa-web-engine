import {decodeLinInstructionAt,type LinFile,type LinInstruction} from '../formats/lin.ts';
import {nativeExternalScriptFlag,type NativeScriptGlobals} from './native-script-globals.ts';
export type NativeLinScanState={work:Int32Array;flags:Uint32Array;nativeGlobals?:NativeScriptGlobals;readFlag?:(id:number)=>number|undefined;metadata:{counters:Uint8Array;settingsByte:number}};
/** 09F570 and AFB60 apply the same wrapping byte increments. */
export function recordNativeLinTextMetadata(metadata:NativeLinScanState['metadata'],selector:number,argument:number){
 const counts=metadata.counters;
 if(selector===0x4d)counts[1]++;
 else if(selector===0x4e&&(metadata.settingsByte!==1||argument===0))counts[0]++;
 else if(selector===0x4f)counts[2]++;
}
const word=(p:Uint8Array,i=0)=>p[i]*256+p[i+1];
/** 09DDE0 and A03A0 use the same framed labels during dispatch and event exit. */
export function nativeLinLabel(file:LinFile,id:number){
 let pc=file.bytecodeOffset;
 for(let n=0;pc<file.bytecodeEnd&&n<100000;n++){
  const c=decodeLinInstructionAt(file,pc);
  if(c.opcode===0x7018&&word(c.operands)===id)return c.nextOffset;
  pc=c.nextOffset;
 }
 throw Error('Label missing or scan limit reached');
}
export function nativeLinCase(file:LinFile,pc:number,value:number){
 const jump=decodeLinInstructionAt(file,pc);
 if(jump.opcode!==0x701b)throw Error('Switch requires end-label jump');
 const end=nativeLinLabel(file,word(jump.operands));
 if(end<=jump.nextOffset)throw Error('Invalid switch end label');
 let entry=end;
 for(let at=jump.nextOffset,n=0;at<end&&n<100000;n++){
  const c=decodeLinInstructionAt(file,at);
  if(c.opcode===0x7037){
   const id=word(c.operands);
   if(id===value)return {end,entry:c.nextOffset};
   if(id===65535)entry=c.nextOffset;
  }
  at=c.nextOffset;
 }
 return {end,entry};
}
function skip(file:LinFile,pc:number){if(pc+2>file.bytecodeEnd)throw Error('Truncated native conditional skip');const next=pc+(file.data[pc]===0x70&&file.data[pc+1]===0x4f?6:4);if(next>file.bytecodeEnd)throw Error('Truncated native conditional target');return next;}
/** A0F70 is shared by execution AND AFB60 scanning. The scanner must consume
 * native work1 RNG draws and external queries, even when it only seeks an opcode. */
export function nativeConditionalNext(file:LinFile,c:LinInstruction,state:Pick<NativeLinScanState,'work'|'flags'|'nativeGlobals'|'readFlag'>){
 const p=c.operands;let value=false;
 if(c.opcode===0x7032){const id=word(p),external=state.readFlag?.(id)??nativeExternalScriptFlag(id,state.nativeGlobals);if(external===undefined&&(id>=state.flags.length*32||id>=0x2700))throw Error('Flag ID outside supported state');if(external!==undefined&&external!==0&&external!==1)throw Error('Invalid host flag value');if(p[2]>1)throw Error('Unsupported flag comparison');const bit=external??(state.flags[id>>>5]>>>(id&31)&1);value=p[2]===0?bit===p[3]:bit!==p[3];}
 else if(c.opcode===0x7033){let connector=7;for(let i=0;i<p.length-2;){const index=word(p,i),operation=p[i+2],operand=word(p,i+3);if(index>=state.work.length)throw Error('Work index outside supported state');if(operation>5)throw Error('Unsupported work comparison');if(index===1&&!state.nativeGlobals?.random)throw Error('Shared native RNG required for work condition1');const actual=index===1?state.nativeGlobals!.random!.inclusive(0,99):state.work[index],result=[actual===operand,actual!==operand,actual>operand,actual<operand,actual>=operand,actual<=operand][operation];value=connector===6?value&&result:value||result;i+=5;if(i<p.length-2)connector=p[i++];}}
 else throw Error('Native conditional handler requires7032/7033');
 return value?skip(file,c.nextOffset):c.nextOffset;
}
/** AFB60: metadata counters are shared bytes76709D/9E/9F. Normal opcodes
 * are skipped structurally; conditions really execute. Terminal7025 ends the
 * scan, including code that is structurally present after a terminal. */
export function nativeScanLin(file:LinFile,targetOpcode:number,start:number,state:NativeLinScanState,end=file.bytecodeEnd):LinInstruction|undefined{
 if(!Number.isInteger(targetOpcode)||targetOpcode<0x7000||targetOpcode>0x704f||!Number.isInteger(start)||start<file.bytecodeOffset||start>=end||end>file.bytecodeEnd||state.work.length!==48||state.flags.length!==64||state.metadata.counters.length!==3||!Number.isInteger(state.metadata.settingsByte)||state.metadata.settingsByte<0||state.metadata.settingsByte>255)throw Error('Explicit native LIN scan state/range required');
 state.metadata.counters.fill(0);
 for(let at=start,n=0;at<end&&n<1000000;n++){
  const c=decodeLinInstructionAt(file,at);if(c.opcode===targetOpcode)return c;if(c.opcode===0x7025)return undefined;
  if(c.opcode===0x7032||c.opcode===0x7033){at=nativeConditionalNext(file,c,state);continue;}
  if(c.opcode===0x7030)recordNativeLinTextMetadata(state.metadata,word(c.operands),word(c.operands,2));
  at=c.nextOffset;
 }
 return undefined;
}
