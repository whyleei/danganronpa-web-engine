import type {LinInstruction} from '../formats/lin.ts';import {nativeScanLin,type NativeLinScanState} from './native-lin-scan.ts';
import type {NativeScriptContexts,NativeContextEvent} from './native-script-context.ts';import type {NativeGameState} from './native-game-state.ts';import {selectNativePlayerModel,writeNativeChaser} from './boot-state.ts';
/** Native16-entry table2FE7F0, order is execution order, not file order. */
export const NATIVE_PREPASS_OPCODES=[0x7022,0x7027,0x701d,0x7045,0x703d,0x702b,0x702c,0x702d,0x702e,0x703c,0x703e,0x703f,0x7046,0x7047,0x7048,0x7049] as const;
export type NativePrepassBindings={
 handlers:ReadonlyMap<number,(command:LinInstruction,context:NativeScriptContexts)=>Promise<void>|void>;
 player?:(coordinates:[number,number,number])=>Promise<void>|void;
 characters?:(event:NativeContextEvent,group:number)=>Promise<void>|void;
 prepareSongGauge?:()=>Promise<void>|void;extended25?:(command:LinInstruction)=>Promise<void>|void;extended2b?:(command:LinInstruction)=>Promise<void>|void;
};
/** A5590 ordered native resource/placement prepass. Unsupported handlers stop
 * where called; they are not skipped just because a decoder recognizes them.
 * Uses actual AFB60 effects, current context PC and shared game state. */
export class NativeScenePrepass {
 readonly trace:{stage:string;opcode?:number;offset?:number}[]=[];private contexts:NativeScriptContexts;private state:NativeGameState;private scan:NativeLinScanState;private bindings:NativePrepassBindings;private running=false;
 constructor(contexts:NativeScriptContexts,state:NativeGameState,scan:NativeLinScanState,bindings:NativePrepassBindings){this.contexts=contexts;this.state=state;this.scan=scan;this.bindings=bindings;}
 private async each(opcode:number,stage:string,apply:(c:LinInstruction)=>Promise<void>|void){const ctx=this.contexts,file=ctx.file;let start=file.bytecodeOffset;for(let n=0;n<100000;n++){if(start>=file.bytecodeEnd)return;const c=nativeScanLin(file,opcode,start,this.scan);if(!c)return;ctx.pc=c.nextOffset;this.trace.push({stage,opcode,offset:c.offset});await apply(c);if(ctx.file!==file)throw Error('Native prepass handler changed script ownership');start=ctx.pc;}throw Error('Native prepass instruction budget exhausted');}
 async run(){if(this.running)throw Error('Native scene prepass cannot reenter');this.running=true;const ctx=this.contexts,game=this.state,g=ctx.globals,slots=game.chaserSlots,saved=[slots[0],slots[1],game.nativeBoot.playerModelId],ids=ctx.coordinates,word=(p:Uint8Array,i=0)=>p[i]*256+p[i+1];
  try{
   await this.each(0x7030,'initial-selectors',c=>{if(g.world.flags&0x100)return;const p=c.operands,selector=word(p),value=word(p,2);if(selector===0x19)writeNativeChaser(slots,value,word(p,4),word(p,6));else if(selector===0x1f)selectNativePlayerModel(game.nativeBoot,value);});
   for(const opcode of NATIVE_PREPASS_OPCODES)await this.each(opcode,'handler-table',async c=>{const handler=this.bindings.handlers.get(opcode);if(!handler)throw Error('Native A5590 handler '+opcode.toString(16)+' owner unavailable');await handler(c,ctx);});
   const location=game.placementCoordinates;
   if((g.world.flags&0x500)&&location.every(Boolean)){if(!this.bindings.player)throw Error('Native A7AF0 player owner unavailable');this.trace.push({stage:'saved-player'});await this.bindings.player(location);}
   else await this.each(0x7026,'player',async c=>{if(!(g.world.flags&0x100000)&&(g.world.flags&0x100))return;const coordinates:[number,number,number]=[word(c.operands),word(c.operands,2),word(c.operands,4)];if(!this.bindings.player)throw Error('Native A7AF0 player owner unavailable');if(!(g.world.flags&0x100000))game.setPlacementCoordinates(coordinates);await this.bindings.player(coordinates);});
   await this.each(0x7030,'final-selectors',async c=>{const p=c.operands,selector=word(p);if(selector===0x14){const event=ctx.events.find(e=>e.id===word(p,4));if(event?.resource){if(!this.bindings.characters)throw Error('Native prepass B06C5D0 character owner unavailable');await this.bindings.characters(event,word(p,6));}}
    else if(selector===0x39&&!(g.scriptFlags&0x800000)){
     if(!this.bindings.prepareSongGauge)throw Error('Native F1E50/F1E90 song gauge owner unavailable');
     g.scriptFlags=(g.scriptFlags|0x800000)>>>0;
     try{await this.bindings.prepareSongGauge();}
     catch(error){g.scriptFlags=(g.scriptFlags&~0x800000)>>>0;throw error;}
    }
    else if(selector===0x25){if(!this.bindings.extended25)throw Error('Native B1000 prepass owner unavailable');await this.bindings.extended25(c);}else if(selector===0x2b){if(!this.bindings.extended2b)throw Error('Native B1A40 prepass owner unavailable');await this.bindings.extended2b(c);}
   });
   slots[0]=saved[0];slots[1]=saved[1];game.nativeBoot.playerModelId=saved[2];this.trace.push({stage:'restore-party'});await ctx.pop(0);await ctx.pushOwned(ids);this.trace.push({stage:'reload-script'});
  }finally{this.running=false;}
 }
}
