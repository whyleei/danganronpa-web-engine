import {decodeLinInstructionAt,type LinFile,type LinInstruction} from '../formats/lin.ts';
import type {LinHost,LinMachine} from './lin-machine.ts';
import {NATIVE_SCRIPT_DIALOGUE_FLAG,type NativeScriptGlobals} from './native-script-globals.ts';
import {recordNativeLinTextMetadata} from './native-lin-scan.ts';
import type {NativeDialogueHistory} from './native-dialogue-history.ts';

export type DialogueColor='normal'|'yellow'|'blue'|'accent';
export type DialogueRun={text:string;color:DialogueColor;sourceColor:number|null};
type Glyph={value:string;color:number|null;revealUnits:number;endOffset:number};
type DialogueLineState={active:boolean;revealing:boolean;revealTicks:number;dwellTicks:number};
export type DialogueInput={forceReveal?:boolean;skipWait?:boolean;advance?:boolean;advanceHeld?:boolean;toggleAuto?:boolean;history?:boolean;choiceDirection?:number};
export type DialogueWindowState={open:boolean;openingTicks:number;waiting?:boolean;waitTicks?:number;speakerActive?:boolean;resultMode?:boolean;line?:DialogueLineState};
export const NATIVE_DIALOGUE_ADVANCE_CUE=3;
export const NATIVE_DIALOGUE_AUTO_CUE=2;
/** AB9A0 stores B88B0's 1/16-pixel cursor and decrements the active hold. */
export function commitNativeDialogueCursor(runtime:DataView,cursor:readonly [number,number]|undefined,delta:number){
 if(!cursor||cursor.length!==2||!cursor.every(Number.isSafeInteger))throw Error('Native B88B0 glyph cursor unavailable');
 runtime.setInt32(0x766bf8-0x760750,Math.trunc(cursor[0]/16),true);
 runtime.setInt32(0x766bfc-0x760750,Math.trunc(cursor[1]/16),true);
 const offset=0x76708c-0x760750,ticks=runtime.getInt32(offset,true);
 if(ticks>0)runtime.setInt32(offset,Math.max(0,ticks-delta),true);
}
export type DialogueOneShot={serial:number;speakerId:number;textIndex:number;sourceText:string;text:string;lineCount:number;runs:DialogueRun[];voice:{speaker:number;bank:number;line:number;volume:number}|null;sound:{id:number;volume:number}|null;remainingTicks:number;opacity:number;voiceState:'none'|'pending'|'playing'|'ended'|'failed';started:boolean;slide:number;};
export type DialogueOptions={
 /** Same scalar changed by701A/work3 and A5DC0. */
 nativeGlobals?:Pick<NativeScriptGlobals,'textSpeed'>&Partial<Pick<NativeScriptGlobals,'scriptFlags'>>;
 /** A3530 initializes 767094=1. Values >=32 wait in native delta units. */
 textSpeed?:number;
 /** A port UI can prepare its window asynchronously. Native 7019 retries its
  * original PC until E3190 says the normal window can open. */
 windowReady?:()=>boolean;
 suppressNormalWindow?:()=>boolean;
 resultWindow?:{open:(ready:()=>void)=>boolean;close:()=>boolean};
 /** Optional view over the shared script storage. */
 windowState?:DialogueWindowState;
 scriptText?:{counters:Uint8Array;settingsByte:number;page:number};
 /** 094560/094540 borrow the installed mode's icon when present. */
 scriptIndicator?:{show:(pageTurn:boolean,alignRight:boolean,alignBottom:boolean)=>void;hide:()=>void};
 /** Native09DA90→E33A0 /09D810→E32F0/E3270/E3340 presentation calls. */
 onWindow?:(visible:boolean)=>void;
 onSpeaker?:(speaker:number,previous:number)=>void;
 hideManualPrompt?:()=>void;
 history?:Pick<NativeDialogueHistory,'setSpeaker'|'recordDisplayed'>;
 onWait?:()=>void;
 onHistory?:()=>boolean;
 onAdvance?:(wasActive:boolean)=>void;
 autoAdvance?:{enabled:()=>boolean;allowed:()=>boolean;voiceBusy:()=>boolean;toggle:()=>void};
 oneShotTicks?:readonly [number,number,number];
 onOneShotVoice?:(entry:DialogueOneShot)=>void;
 onOneShotSound?:(entry:DialogueOneShot)=>void;
 oneShotReady?:()=>boolean;
 oneShotRandom?:(group:number)=>{speakerId:number;sourceText:string;voice:DialogueOneShot['voice']};
 oneShotPaused?:()=>boolean;
 oneShotLayout?:(speaker:number,lineCount:number)=>{slideIn:number};
 onOneShotRelease?:(entry:DialogueOneShot)=>void;
 onOneShotCount?:(count:number)=>void;
};
const word=(p:Uint8Array)=>p[0]*256+p[1];
const color=(n:number|null):DialogueColor=>n===3?'yellow':n===6?'blue':n===4?'accent':'normal';

/** Decode only the CLT language understood by AB620. The editor markup never
 * reaches innerHTML. Native font/palette IDs remain attached to the runs;
 * the browser's font, CSS colors and panel geometry are port presentation. */
export function decodeDialogue(text:string):{glyphs:Glyph[];runs:DialogueRun[];trailingRevealUnits:number}{
 const glyphs:Glyph[]=[],stack:(number|null)[]=[null];
 let controls=0;
 for(let i=0;i<text.length;){
  if(text[i]==='<'){
   const match=/^<CLT\s*(\d*)>/.exec(text.slice(i));if(!match)throw new Error('Unsupported dialogue control at UTF16 '+i);
   if(match[1]){const id=Number(match[1]);if(!Number.isSafeInteger(id)||id>32767||stack.length>=9)throw new Error('Invalid dialogue color stack');stack.push(id);}
   else if(stack.length>1)stack.pop();else throw new Error('Unmatched dialogue color close');
   controls++;i+=match[0].length;continue;
  }
  // Original reveal reads UTF16 units. Keep surrogate pairs together for DOM
  // presentation so a modern localization never displays a broken surrogate.
  const cp=text.codePointAt(i)!,value=String.fromCodePoint(cp);
  i+=value.length;glyphs.push({value,color:stack.at(-1)!,revealUnits:controls+value.length,endOffset:i});controls=0;
 }
 if(stack.length!==1)throw new Error('Unclosed dialogue color control');
 return {glyphs,runs:runsFor(glyphs),trailingRevealUnits:controls};
}
function runsFor(glyphs:readonly Glyph[]):DialogueRun[]{const out:DialogueRun[]=[];for(const glyph of glyphs){const last=out.at(-1);if(last?.sourceColor===glyph.color)last.text+=glyph.value;else out.push({text:glyph.value,color:color(glyph.color),sourceColor:glyph.color});}return out;}
/** A3530 reads the first PARAMS64 BND array through header+24. The array
 * happens to start at file72 in this build; 72 itself is not a header pointer. */
export function decodeDialogueTiming(data:Uint8Array):readonly [number,number,number]{
 if(data.length<40)throw new Error('Truncated dialogue parameter table');const v=new DataView(data.buffer,data.byteOffset,data.byteLength),base=v.getBigUint64(24,true);
 if(base>BigInt(data.length)||v.getUint32(32,true)*4<936)throw new Error('Invalid dialogue parameter array');const at=Number(base);if(at+936>data.length)throw new Error('Truncated dialogue parameter values');
 return [v.getUint32(at+872,true),32*v.getUint32(at+928,true),32*v.getUint32(at+932,true)];
}

/** Normal-mode dialogue state shared by every LIN context, not a scene runner.
 * 09BE30 starts reveal and yields at next PC. A3DB0/AB620 hold VM dispatch
 * while revealing. 09CC00 creates a separate input barrier; A7050 accepts an
 * advance edge and still holds that same update. 7011 stays with LinMachine.
 * Auto shares the native line clocks and waits on the normal voice owner.
 */
export class DialogueHost implements LinHost {
 speakerId=-1;sourceText='';fullText='';text='';runs:DialogueRun[]=[];
 textIndex=-1;revision=0;
 private glyphs:Glyph[]=[];private cursor=0;private accumulated=0;private localSpeakerActive=false;
 private trailingRevealUnits=0;private lastDelta=0;
 private pageSource='';private currentSource='';private previousRuns:DialogueRun[]=[];
 private centered=false;
 private lineOrigin?:{machine:LinMachine;file:LinFile;offset:number};
 private options:DialogueOptions;private localTextSpeed=1;
 private localWindow={open:false,openingTicks:0,waiting:false,waitTicks:0};
 private readonly localLine:DialogueLineState={active:false,revealing:false,revealTicks:0,dwellTicks:0};
 private get windowState():DialogueWindowState{return this.options.windowState??this.localWindow;}
 private get line(){return this.options.windowState?.line??this.localLine;}
 private get speakerActive(){return this.windowState.speakerActive??this.localSpeakerActive;}
 private set speakerActive(value:boolean){
  if(this.windowState.speakerActive===undefined)this.localSpeakerActive=value;
  else this.windowState.speakerActive=value;
 }
 get active(){return this.line.active;}
 set active(value:boolean){this.line.active=value;}
 get revealing(){return this.line.revealing;}
 set revealing(value:boolean){this.line.revealing=value;}
 get visible(){return this.windowState.open;}
 set visible(value:boolean){this.windowState.open=value;}
 get openingTicks(){return this.windowState.openingTicks;}
 set openingTicks(value:number){this.windowState.openingTicks=value;}
 get waiting(){return this.windowState.waiting??this.localWindow.waiting;}
 set waiting(value:boolean){
  if(this.windowState.waiting===undefined)this.localWindow.waiting=value;
  else this.windowState.waiting=value;
 }
 get waitTicks(){return this.windowState.waitTicks??this.localWindow.waitTicks;}
 set waitTicks(value:number){
  if(this.windowState.waitTicks===undefined)this.localWindow.waitTicks=value;
  else this.windowState.waitTicks=value;
 }
 get textSpeed(){return this.options?.nativeGlobals?.textSpeed??this.localTextSpeed;}
 set textSpeed(n:number){if(this.options?.nativeGlobals)this.options.nativeGlobals.textSpeed=n;else this.localTextSpeed=n;}
 readonly oneShots:DialogueOneShot[]=[];private nextSerial=1;
 constructor(options:DialogueOptions={}){const speed=options.nativeGlobals?.textSpeed??options.textSpeed??1;if(!Number.isInteger(speed)||speed<0||speed>0x7fffffff)throw new Error('Invalid dialogue text speed');if(options.oneShotTicks&&(options.oneShotTicks.length!==3||options.oneShotTicks.some(n=>!Number.isSafeInteger(n)||n<0||n>0x7fffffff)))throw new Error('Invalid oneshot timing');this.options=options;this.textSpeed=speed;}
 get busy(){return this.revealing||this.active;}
 get visibleSpeakerId(){return this.visible&&this.speakerActive?this.speakerId:-1;}
 get currentOneShot(){return this.oneShots[0];}
 get oneShotBusy(){return this.oneShots.length>0;}
 get canAdvance(){return this.waiting&&!this.revealing;}
 get scriptOnly(){return !!((this.options.nativeGlobals?.scriptFlags??0)&NATIVE_SCRIPT_DIALOGUE_FLAG);}
 private get pageWait(){return !!((this.options.nativeGlobals?.scriptFlags??0)&0x20);}
 private set pageWait(value:boolean){
  const globals=this.options.nativeGlobals;
  if(globals?.scriptFlags!==undefined)globals.scriptFlags=((globals.scriptFlags&~0x20)|(value?0x20:0))>>>0;
 }
 get scriptPresentation(){
  if(!this.scriptOnly)return undefined;
  const end=!this.revealing?this.currentSource.length:this.glyphs[this.cursor-1]?.endOffset??0;
  return {sourceText:this.pageSource+this.currentSource.slice(0,end),x:87,y:53,
   nativeLineScale:this.options.scriptText?.settingsByte===0?61:55,centerSource:this.centered?this.currentSource:undefined};
 }
 get profileLineOwner(){const line=this.lineOrigin;return this.active&&line&&line.file===line.machine.file?line.machine:undefined;}
 setTextSpeed(speed:number){if(!Number.isInteger(speed)||speed<0||speed>0x7fffffff)throw new Error('Invalid dialogue text speed');this.textSpeed=speed;}
 /** External 2706/2707/2709 are input-device queries (A0F70/116F90),
  * so this host deliberately supplies no fabricated flag values. */
 readFlag(_id:number):number|undefined{return undefined;}
 execute(c:LinInstruction,vm:LinMachine){const p=c.operands;
  switch(c.opcode){
   case 0x7019:{
    if(p[0]>2)throw new Error('Special dialogue window mode not recovered');
    if(p[0]){
     this.openingTicks=640;
     if(this.scriptOnly)this.visible=true;
     else if(!this.visible&&p[0]===2){
      const result=this.options.resultWindow;
      if(!result)throw Error('Native 7019 result dialogue task owner unavailable');
      if(!result.open(()=>{this.visible=true;this.revision++;}))return {yield:true,nextOffset:c.offset};
     }else if(!this.visible&&!this.options.suppressNormalWindow?.()){
      if(this.options.windowReady&&!this.options.windowReady())return {yield:true,nextOffset:c.offset};
      this.options.onWindow?.(true);this.visible=true;
     }
    }else{
     if(this.scriptOnly){
      this.pageWait=false;
      this.options.scriptIndicator?.hide();
     }
     else if(this.visible&&!this.options.resultWindow?.close())this.options.onWindow?.(false);
     if(this.speakerActive)this.options.onSpeaker?.(-1,this.speakerId);
     if(this.windowState.resultMode||!this.options.autoAdvance?.enabled())this.options.hideManualPrompt?.();
     this.speakerActive=false;this.visible=false;this.active=false;this.waiting=false;this.revealing=false;
     this.openingTicks=0;this.waitTicks=0;this.clearLine();
    }
    this.revision++;return {yield:true};
   }
   case 0x7015:{const next=p[0]===72?-1:p[0];if(this.speakerActive?next!==this.speakerId:next>=0)this.options.onSpeaker?.(next,this.speakerActive?this.speakerId:-1);this.options.history?.setSpeaker(next);this.speakerActive=next>=0;this.speakerId=next;this.revision++;return {yield:true};}
   case 0x7001:{if(this.openingTicks>0)return {yield:true,nextOffset:c.offset};
    const index=word(p),source=vm.file.texts[index];if(typeof source!=='string')throw new Error('Missing LIN dialogue text '+index);
    const parsed=decodeDialogue(source); // validate before publishing or advancing PC
    this.options.history?.recordDisplayed(source);
    let prefix='';
    this.centered=false;
    if(this.scriptOnly){
     const state=this.scriptText();
     const lines=Math.max(0,state.counters[0]<<24>>24);
     if(lines)state.counters[0]=0;
     const breaks='\n'.repeat(lines);
     this.pageSource=this.sourceText+breaks;
     prefix=this.text+breaks;
     this.previousRuns=breaks?this.runs.concat({text:breaks,color:'normal',sourceColor:null}):this.runs;
     this.centered=state.counters[1]!==0;
     state.counters[1]=0;
    }else{this.pageSource='';this.previousRuns=[];}
    this.lineOrigin={machine:vm,file:vm.file,offset:c.offset};this.textIndex=index;this.currentSource=source;this.sourceText=this.pageSource+source;
    this.glyphs=parsed.glyphs;this.trailingRevealUnits=parsed.trailingRevealUnits;this.fullText=prefix+parsed.glyphs.map(g=>g.value).join('');
    this.cursor=0;this.text=prefix;this.runs=this.previousRuns;this.accumulated=0;this.waitTicks=0;this.line.revealTicks=this.line.dwellTicks=0;this.revealing=true;this.active=true;this.revision++;return {yield:true};
   }
   case 0x700c:{
    this.waiting=true;
    if(this.scriptOnly){
     const {counters}=this.scriptText();
     this.waitTicks=64;
     this.pageWait=c.nextOffset+2<=vm.file.bytecodeEnd&&vm.file.data[c.nextOffset]===0x70&&vm.file.data[c.nextOffset+1]===0x4c;
     const alignRight=counters[2]!==0,alignBottom=counters[0]!==0;
     if(alignRight)counters[2]=0;
     if(alignBottom)counters[0]=0;
     this.options.scriptIndicator?.show(this.pageWait,alignRight,alignBottom);
    }else{this.waitTicks=480;this.options.onWait?.();}
    this.revision++;
    return {yield:true};
   }
   case 0x704c:{
    const state=this.scriptText();
    state.page=(state.page+1)>>>0;state.counters[1]=0;
    this.clearLine();this.revision++;return {yield:true};
   }
   case 0x7030:{
    const selector=word(p);
    if(selector===0x0a)return this.executeOneShot(c,vm);
    if(selector>=0x4d&&selector<=0x4f){
     recordNativeLinTextMetadata(this.scriptText(),selector,word(p.subarray(2)));
     return {yield:false};
    }
    return undefined;
   }
  }return undefined;
 }
 private scriptText(){
  const state=this.options.scriptText;
  if(!state)throw Error('Native script dialogue metadata owner unavailable');
  return state;
 }
 executeOneShot(c:LinInstruction,vm:LinMachine){
  if(c.opcode!==0x7030||word(c.operands)!==0x0a)return undefined;
  if(this.options.oneShotReady&&!this.options.oneShotReady())return {yield:true,nextOffset:c.offset};
  const p=c.operands,replace=word(p.subarray(4));
  let speaker=word(p.subarray(2));
  const randomGroup=speaker===76;
  if(replace>1)throw new Error('Oneshot queue mode not recovered');
  const jump=decodeLinInstructionAt(vm.file,c.nextOffset);if(jump.opcode!==0x701b)throw new Error('Oneshot requires end-label jump');const label=word(jump.operands);let end=-1;
  for(let at=vm.file.bytecodeOffset,n=0;at<vm.file.bytecodeEnd&&n<100000;n++){const i=decodeLinInstructionAt(vm.file,at);if(i.opcode===0x7018&&word(i.operands)===label){end=i.nextOffset;break;}at=i.nextOffset;}
  if(end<=jump.nextOffset)throw new Error('Invalid oneshot block end');
  let voice:DialogueOneShot['voice']=null,sound:DialogueOneShot['sound']=null,textIndex=-1;
  let source:string|null|undefined;
  if(randomGroup){
   if(!this.options.oneShotRandom)throw new Error('Native B2C30 ONESHOT group owner unavailable');
   const row=this.options.oneShotRandom(word(p.subarray(6)));
   speaker=row.speakerId;
   voice=row.voice;
   source=row.sourceText;
  }else{
   for(let at=jump.nextOffset,n=0;at<end&&n<64;n++){const i=decodeLinInstructionAt(vm.file,at),q=i.operands;at=i.nextOffset;if(i.opcode===0x7001){textIndex=word(q);break;}if(i.opcode===0x7007)voice={speaker:q[0],bank:q[1],line:word(q.subarray(2)),volume:q[4]};else if(i.opcode===0x7009)sound={id:word(q),volume:q[2]};else throw new Error('Unsupported command in oneshot block');}
   source=vm.file.texts[textIndex];
  }
  if(typeof source!=='string')throw new Error('Oneshot has no source text');
  const parsed=decodeDialogue(source),text=parsed.glyphs.map(g=>g.value).join(''),lines=(text.match(/\n/g)??[]).length;
  if(lines>2||!this.options.oneShotTicks)throw new Error('Oneshot native timing not supplied for line count '+lines);
  // B2C30 mode1 replaces the ring, except a repeated currently voiced request.
  const previous=this.currentOneShot;
  if(!randomGroup&&replace&&previous?.voiceState==='playing'&&voice&&previous.voice&&voice.speaker===previous.voice.speaker&&voice.bank===previous.voice.bank&&voice.line===previous.voice.line){
   while(this.oneShots.length>1){const queued=this.oneShots.pop()!;this.options.onOneShotRelease?.(queued);}
   this.options.onOneShotCount?.(1);
   return {yield:false,nextOffset:end};
  }
  if(!replace&&this.oneShots.length>=8)throw new Error('Oneshot ring capacity exceeded');
  const layout=this.options.oneShotLayout?.(speaker,lines);
  if(replace)this.clearOneShots();
  const entry:DialogueOneShot={serial:this.nextSerial++,speakerId:speaker,textIndex,sourceText:source,text,lineCount:lines,
   runs:parsed.runs,voice,sound,remainingTicks:this.options.oneShotTicks[lines],opacity:4096,voiceState:voice?'pending':'none',
   started:false,slide:this.oneShots.length?layout?.slideIn??0:0};
  this.oneShots.push(entry);this.options.onOneShotCount?.(this.oneShots.length);this.revision++;return {yield:false,nextOffset:end};
 }
 /** Feed the media element's real ended/error event, never elapsed-time guesses. */
 completeOneShotVoice(serial:number,outcome:'playing'|'ended'|'failed'){const entry=this.currentOneShot;if(!entry||entry.serial!==serial||!entry.voice||!['pending','playing'].includes(entry.voiceState))return;entry.voiceState=outcome;this.revision++;}
 advanceOneShot(delta:number){
  if(!Number.isInteger(delta)||delta<0||delta>192)throw Error('Invalid oneshot delta');
  if(this.options.oneShotPaused?.())return;
  const entry=this.currentOneShot;if(!entry)return;
  if(entry.remainingTicks>0){
   if(!entry.started){entry.started=true;if(entry.voice)this.options.onOneShotVoice?.(entry);if(entry.sound)this.options.onOneShotSound?.(entry);}
   entry.remainingTicks-=delta;return;
  }
  if(entry.voiceState==='pending'||entry.voiceState==='playing'||entry.voiceState==='failed')return;
  const next=this.oneShots[1];
  if(next||entry.opacity===0){
   if(next)next.slide=Math.max(0,next.slide-2*delta);
   if(!next||!next.slide){
    const released=this.oneShots.shift()!;
    this.options.onOneShotRelease?.(released);
    this.options.onOneShotCount?.(this.oneShots.length);
   }else entry.slide-=Math.trunc(delta/2);
  }
  if(entry.opacity>0)entry.opacity=Math.max(0,entry.opacity-4*delta);
  this.revision++;
 }
 clearOneShots(){
  if(!this.oneShots.length)return;
  for(const entry of this.oneShots.splice(0))this.options.onOneShotRelease?.(entry);
  this.options.onOneShotCount?.(0);
 }
 /** Combined update for standalone consumers without native mode phases. */
 update(nativeDelta:number,input:DialogueInput={}):{hold:boolean}{
  return this.updateDialogue(nativeDelta,input,true);
 }
 /** LIN update (A3DB0). The native mode advances the opening timer in UI phase 5. */
 updateScript(nativeDelta:number,input:DialogueInput={},advanceOneShot=true):{hold:boolean}{
  return this.updateDialogue(nativeDelta,input,false,advanceOneShot);
 }
 private updateDialogue(nativeDelta:number,input:DialogueInput,advanceWindow:boolean,advanceOneShot=true):{hold:boolean}{
  if(!Number.isInteger(nativeDelta)||nativeDelta<0||nativeDelta>192)throw new Error('Invalid dialogue delta');
  this.lastDelta=nativeDelta;
  if(advanceOneShot&&!this.revealing)this.advanceOneShot(nativeDelta);
  if(advanceWindow&&this.openingTicks>0)this.openingTicks=Math.max(0,this.openingTicks-nativeDelta);
  if(this.revealing){
   if(!input.forceReveal){
    if(this.openingTicks>0)return {hold:true};
    if(this.textSpeed>=32&&this.accumulated<this.textSpeed){this.accumulated+=nativeDelta;return {hold:true};}
   }
   let emitted=false;
   while(this.cursor<this.glyphs.length){const g=this.glyphs[this.cursor++];this.text+=g.value;this.line.revealTicks+=g.revealUnits*nativeDelta;
    if(g.value!=='\n'&&g.value!=='\u3000'&&this.textSpeed!==0){emitted=true;if(!input.forceReveal)break;}
   }
   // Native AB620 observes the source NUL on its next iteration after a normal
   // final glyph; force/zero-speed/newline-only paths can finish immediately.
   if(this.cursor>=this.glyphs.length&&(!emitted||input.forceReveal||this.textSpeed===0)){
    this.line.revealTicks+=this.trailingRevealUnits*nativeDelta;this.revealing=false;
   }
   const runs=runsFor(this.glyphs.slice(0,this.cursor));
   this.runs=this.previousRuns.length?this.previousRuns.concat(runs):runs;this.accumulated=0;this.revision++;return {hold:true};
  }
  if(this.waiting){
   if(this.scriptOnly)return this.advanceScriptWait(nativeDelta,input,advanceWindow);
   const wasActive=this.active,auto=this.options.autoAdvance;
   const automatic=auto?.allowed()&&auto.enabled()?auto:undefined;
   let confirm=!!input.advance;
   if(!confirm&&input.skipWait){
    // A7050 clears the 76708C dwell when the 0x4040 chord is held.
    this.waitTicks=0;confirm=true;
   }else if(!confirm&&input.forceReveal&&this.waitTicks===0){
    // Reveal alone can advance only once the current visible wait has elapsed.
    this.waitTicks=480;confirm=true;
   }
   if(!confirm&&wasActive&&(automatic||input.advanceHeld)){
    // A7050 compares before adding this tick, then queries BDC90 for auto.
    if(this.line.dwellTicks<this.line.revealTicks+960)this.line.dwellTicks+=nativeDelta;
    else confirm=!automatic||!automatic.voiceBusy();
   }
   if(confirm){
    this.waiting=false;this.active=false;this.revision++;
    this.options.onAdvance?.(wasActive);
   }else if(wasActive&&input.history&&this.options.onHistory?.())return {hold:true};
   else if(wasActive&&input.toggleAuto&&auto?.allowed())auto.toggle();
   else if(!wasActive)this.waitTicks=Math.max(0,this.waitTicks-nativeDelta);
   return {hold:true};
  }
  this.line.dwellTicks=0;
  return {hold:false};
 }
 private advanceScriptWait(delta:number,input:DialogueInput,advanceWindow:boolean){
  const pageTurn=this.pageWait;
  const held=!!(input.advanceHeld||input.forceReveal);
  if(input.skipWait||!held)this.pageWait=false;
  if(input.skipWait||!pageTurn||!held){
   const repeat=input.forceReveal&&this.waitTicks===0;
   let confirm=!!(input.advance||input.skipWait||repeat);
   if(input.skipWait&&pageTurn)this.waitTicks=64;
   else if(!input.advance&&(input.skipWait||repeat))this.waitTicks=repeat&&!input.skipWait?64:0;
   if(!confirm&&this.active&&input.advanceHeld){
    if(this.line.dwellTicks<this.line.revealTicks+960)this.line.dwellTicks+=delta;
    else confirm=true;
   }
   if(confirm){
    this.waiting=false;
    this.options.scriptIndicator?.hide();
    this.options.onAdvance?.(this.active);
    this.revision++;
   }
  }
  // AB9A0 consumes active waits in the submission phase. A7050 owns the
  // countdown when there is no line to submit, including a stand-alone wait.
  if(advanceWindow||this.waiting&&!this.active)this.waitTicks=Math.max(0,this.waitTicks-delta);
  return {hold:true};
 }
 private clearLine(){this.lineOrigin=undefined;this.sourceText='';this.pageSource='';this.currentSource='';this.previousRuns=[];this.centered=false;this.fullText='';this.text='';this.runs=[];this.textIndex=-1;this.glyphs=[];this.trailingRevealUnits=0;this.cursor=0;this.accumulated=0;this.line.revealTicks=this.line.dwellTicks=0;}
 /** B3230 replaces the active text buffer while keeping the message window lease. */
 clearActiveLine(){this.active=false;this.waiting=false;this.revealing=false;this.waitTicks=0;this.clearLine();this.revision++;}
 /** A5110 reveals only the lines before the resumed wait on this page. */
 restoreScriptPage(machine:LinMachine,lines:readonly {command:LinInstruction;counters:Uint8Array}[],delta:number){
  if(!this.scriptOnly||this.waiting||this.revealing)throw Error('Native A5110 script page restore owner unavailable');
  const state=this.scriptText();
  this.clearActiveLine();
  this.openingTicks=0;
  for(const {command,counters} of lines){
   if(command.opcode!==0x7001)throw Error('Native A5110 restore expected a text command');
   state.counters.set(counters);
   this.execute(command,machine);
   this.updateScript(delta,{forceReveal:true},false);
  }
  state.counters.fill(0);
 }
 /** ADFE0 closes the window before the child LIN takes it. AEEB0 force
  * reveals the previous line and re-arms its authored 700C after return. */
 takeProfileLine(owner:LinMachine){
  const origin=this.lineOrigin;
  if(this.profileLineOwner!==owner||!origin)throw Error('Native ADFE0 profile source dialogue unavailable');
  const {sourceText,fullText,textIndex,speakerId,speakerActive,glyphs,trailingRevealUnits}=this;
  this.options.onWindow?.(false);
  if(speakerActive)this.options.onSpeaker?.(-1,speakerId);
  this.options.hideManualPrompt?.();
  this.visible=false;this.speakerActive=false;this.openingTicks=0;this.clearActiveLine();
  return ()=>{
   if(owner.file!==origin.file)throw Error('Native AEEB0 profile source LIN changed during return');
   origin.machine.resumeProfileLine(origin.offset);
   if(speakerActive)this.options.onSpeaker?.(speakerId,-1);
   this.options.onWindow?.(true);
   this.visible=true;this.speakerActive=speakerActive;this.speakerId=speakerId;
   this.lineOrigin=origin;this.sourceText=sourceText;this.fullText=this.text=fullText;this.textIndex=textIndex;
   this.glyphs=glyphs;this.trailingRevealUnits=trailingRevealUnits;this.cursor=glyphs.length;this.runs=runsFor(glyphs);
   this.line.revealTicks=glyphs.reduce((units,glyph)=>units+glyph.revealUnits,trailingRevealUnits)*this.lastDelta;
   this.line.dwellTicks=0;
   this.active=true;this.revealing=this.waiting=false;this.openingTicks=this.waitTicks=this.accumulated=0;this.revision++;
  };
 }
 reset(){if(this.scriptOnly){if(this.waiting)this.options.scriptIndicator?.hide();this.pageWait=false;}this.visible=false;this.speakerId=-1;this.speakerActive=false;this.clearLine();this.revealing=false;this.active=false;this.waiting=false;this.openingTicks=0;this.waitTicks=0;this.clearOneShots();this.revision++;}
}
