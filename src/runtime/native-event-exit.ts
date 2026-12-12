import {decodeLinInstructionAt} from '../formats/lin.ts';
import type {NativeDialogueHistory} from './native-dialogue-history.ts';
import type {NativeGameState} from './native-game-state.ts';
import {nativeConditionalNext,nativeLinCase,nativeLinLabel} from './native-lin-scan.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import {writeNativeScriptWork} from './native-script-globals.ts';

type EventExitBindings={clearLin:()=>Promise<void>;hideWindow:(alternate:boolean)=>void;stopEffects:()=>void;current?:()=>boolean};
const word=(data:Uint8Array,offset=0)=>(data[offset]<<8)|data[offset+1];

/** A2B40 scans the active LIN, clears it, then scans the registry from the
 * first pending MSCRIPT. Only the native exit handlers run in this pass. */
export async function finishNativeEventScripts(contexts:NativeScriptContexts,game:NativeGameState,history:NativeDialogueHistory,bindings:EventExitBindings){
 const {work,flags}=game,globals=contexts.globals;
 const requireCurrent=()=>{if(bindings.current&&!bindings.current())throw Error('Native A2B40 exit scan cancelled');};
 const hideWindows=()=>{
  const window=game.gameFlags;
  window.flags|=2;
  try{bindings.hideWindow(true);}finally{window.flags&=~2;}
  bindings.hideWindow(false);
 };
 async function scan(followSwitch:boolean,budget:{left:number},readFlag?:(id:number)=>number|undefined){
  const file=contexts.file;
  while(budget.left>0){
   requireCurrent();
   budget.left--;
   const c=decodeLinInstructionAt(file,contexts.pc),p=c.operands;
   contexts.pc=c.nextOffset;
   switch(c.opcode){
    case 0x700f:case 0x7011:case 0x7025:
     hideWindows();return;
    case 0x7001:{
     const source=file.texts[word(p)];
     if(typeof source!=='string')throw Error('Native A2B40 dialogue text outside source');
     history.record(source);break;
    }
    case 0x7015:history.setSpeaker(p[0]);break;
    case 0x7007:history.setVoice(p[0],p[1],word(p,2));break;
    case 0x7009:if(word(p)===255)bindings.stopEffects();break;
    case 0x701a:writeNativeScriptWork(work,p[0],p[1],word(p,2),globals);break;
    case 0x701b:contexts.pc=nativeLinLabel(file,word(p));break;
    case 0x7030:{
     const selector=word(p);
     if(selector===0x2f){
      const saved=game.gameFlags;
      saved.flags=word(p,2)?saved.flags|2:saved.flags&~2;
     }else if(selector===0x2d){
      const jump=decodeLinInstructionAt(file,c.nextOffset);
      if(jump.opcode!==0x701b)throw Error('Native A2B40 choice requires a 701B exit');
      contexts.pc=nativeLinLabel(file,word(jump.operands));
     }
     break;
    }
    case 0x7032:case 0x7033:
     contexts.pc=nativeConditionalNext(file,c,{work,flags,nativeGlobals:globals,readFlag});break;
    case 0x7036:if(followSwitch){
     const index=word(p);
     if(index>=work.length)throw Error('Native A2B40 switch work outside storage');
     const {entry,end}=nativeLinCase(file,c.nextOffset,work[index]);
     contexts.pc=end;
     if(entry!==end){
      contexts.borrow(entry);
      try{await scan(true,budget,readFlag);}finally{await contexts.pop(0);}
     }
     break;
    }
   }
  }
  throw Error('Native A2B40 exit scan did not reach a terminal');
 }
 try{
  if(contexts.host.depth<8){
   const host=contexts.execution?.host;
   await scan(false,{left:100000},host?.readFlag?.bind(host));
  }
 }finally{await bindings.clearLin();}

 const rows=contexts.eventScripts.rows;
 let loaded:readonly number[]|undefined;
 try{
  requireCurrent();
  const first=rows.findIndex(row=>row.state===1);
  for(let i=first;i>=0&&i<rows.length;i++){
   requireCurrent();
   const {state,script}=rows[i];
   if(!state)continue;
   if(!loaded||script.some((n,j)=>n!==loaded?.[j])){
    if(loaded)await contexts.pop(0);
    await contexts.pushOwned(script,bindings.current);
    loaded=script;
   }
   contexts.pc=contexts.file.bytecodeOffset;
   await scan(true,{left:100000});
  }
 }finally{await bindings.clearLin();}
}
