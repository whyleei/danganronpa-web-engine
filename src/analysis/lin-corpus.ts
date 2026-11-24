/** Structural census only. Never executes code or supplies guessed game state. */
import {decodeLinInstructionAt,type LinFile,type LinInstruction} from '../formats/lin.ts';
import {LIN_OPCODE_COVERAGE} from '../runtime/lin-opcodes.ts';
export function inspectLinCode(file:LinFile){
 const instructions:LinInstruction[]=[];let at=file.bytecodeOffset,paddingBytes=0,error:string|null=null;
 try{while(at<file.bytecodeEnd){
  if(instructions.at(-1)?.opcode===0x7025&&file.bytecodeEnd-at<=3&&file.data.subarray(at,file.bytecodeEnd).every(n=>n===0)){paddingBytes=file.bytecodeEnd-at;at=file.bytecodeEnd;break;}
  if(instructions.length>=1000000)throw Error('LIN census instruction limit');
  const opcode=file.data[at]*256+file.data[at+1];if(LIN_OPCODE_COVERAGE[opcode-0x7000]?.framing==='unconfirmed')throw Error('Unconfirmed native variable framing '+opcode.toString(16));
  const c=decodeLinInstructionAt(file,at);instructions.push(c);at=c.nextOffset;
 }}catch(e){error=(e as Error).message;}
 return {instructions,complete:error===null&&at===file.bytecodeEnd,stoppedAt:at,error,paddingBytes};
}
export const opcodeKey=(opcode:number)=>opcode.toString(16).padStart(4,'0');
export function linCommandVariant(c:LinInstruction){
 const p=c.operands,w=(at:number)=>p[at]*256+p[at+1],op=opcodeKey(c.opcode);
 if(c.opcode===0x7030)return op+':selector='+w(0).toString(16)+':args='+[w(2),w(4),w(6)].join(',');
 if(c.opcode===0x701a)return op+':work='+p[0]+':op='+p[1]+':operand='+w(2);
 if(c.opcode===0x7032)return op+':flag='+w(0)+':op='+p[2]+':operand='+p[3];
 if(c.opcode===0x7033){const terms=[];for(let i=0;i<p.length-2;){terms.push(w(i)+','+p[i+2]+','+w(i+3));i+=5;if(i<p.length-2)terms.push('join'+p[i++]);}return op+':terms='+terms.join('/');}
 if(c.opcode===0x7016)return op+':mode='+p[0];
 if([0x7005,0x7021,0x7028,0x7029].includes(c.opcode))return op+':mode='+p[2];
 if(c.opcode===0x7017)return op+':flag='+w(0)+':value='+p[2];
 return op+':bytes='+Array.from(p,n=>n.toString(16).padStart(2,'0')).join('');
}
