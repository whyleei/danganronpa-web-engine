import {loadedLin,type LinFile,type LinInstruction,type LinSource} from '../formats/lin.ts';
import {LinMachine,type LinHost,type LinInitialState,type LinEvent} from './lin-machine.ts';
import {scriptName} from './script-host.ts';
import {consumeNativeScriptDelay,writeNativeScriptWork,initializeNativeLinLoad,nativeScriptFadeBlocked} from './native-script-globals.ts';
export type ScriptFrame={machine:LinMachine;host:LinHost;ids:[number,number,number]};
export type ScriptRunnerAdapters={loadScript(name:string):Promise<LinSource>;createHost():LinHost};
/** Owned 7010/A5DC0 frames plus each LinMachine's borrowed EV/switch frames.
 * Rendering and input stay outside. This class never silently skips effects. */
export class WorldScriptRunner {
 readonly frames:ScriptFrame[]=[];
 phase:'running'|'loading'|'boundary'|'returned'|'blocked'|'stopped'='running';
 error?:string;lastEvent?:LinEvent;
 private adapters:ScriptRunnerAdapters;private task?:Promise<void>;private generation=0;
 constructor(file:LinFile,ids:[number,number,number],initial:Omit<LinInitialState,'host'>,adapters:ScriptRunnerAdapters){if(initial.nativeGlobals?.contextOwner)throw Error('Legacy WorldScriptRunner cannot own canonical native contexts');this.adapters=adapters;this.frames.push(this.frame(file,ids,initial));}
 private frame(file:LinFile,ids:[number,number,number],initial:Omit<LinInitialState,'host'>):ScriptFrame{
  const host=this.adapters.createHost(),routed:LinHost={execute:(c,m)=>host.execute(c,m),readFlag:id=>host.readFlag?.(id),pushBorrowedContext:(resume,entry,sourceDepth)=>{if(this.depth>=8)throw new Error('Native script context stack overflow');host.pushBorrowedContext?.(resume,entry,sourceDepth);},popBorrowedContext:()=>host.popBorrowedContext?.(),resetContexts:()=>host.resetContexts?.()};
  const machine=new LinMachine(file,{...initial,stateOwnership:'shared',host:routed,scriptHost:true});if(machine.nativeGlobals)initializeNativeLinLoad(machine.nativeGlobals);return {machine,host,ids};
 }
 get machine(){return this.frames.at(-1)!.machine;}
 get depth(){return this.frames.reduce((n,f)=>n+f.machine.contextDepth,0);}
 update(nativeDelta?:number):LinEvent|undefined {
  if(this.phase!=='running')return;const current=this.frames.at(-1)!;
  if(current.machine.nativeGlobals&&nativeScriptFadeBlocked(current.machine.nativeGlobals))return this.lastEvent={kind:'yield',offset:current.machine.pc,reason:'script-fade'};
  if(current.machine.work[0]>0){if(nativeDelta===undefined)throw Error('Native countdown clock required');if(consumeNativeScriptDelay(current.machine.work,nativeDelta))return this.lastEvent={kind:'yield',offset:current.machine.pc,reason:'script-delay'};}
  const event=current.machine.run(2048).event;this.lastEvent=event;
  if(event.kind==='blocked'){this.phase='blocked';this.error=event.reason;}
  else if(event.kind==='boundary')this.phase='boundary';
  else if(event.kind==='call')this.prepareCall(event);
  else if(event.kind==='return'){
   if(this.frames.length===1){this.phase='returned';return event;}
   current.host.resetContexts?.();this.frames.pop();this.phase=this.machine.pending?.kind==='boundary'?'boundary':'running';
  }else if(event.kind==='transition'){this.phase='blocked';this.error='Live world script replacement is not recovered';}
  return event;
 }
 private prepareCall(event:Extract<LinEvent,{kind:'call'}>){
  if(this.depth>=8){this.phase='blocked';this.error='Native script context stack overflow';return;}
  const parent=this.machine,token=++this.generation;this.phase='loading';
  this.task=Promise.resolve().then(()=>this.adapters.loadScript(scriptName(event.ids))).then(source=>{
   if(this.generation!==token)return;
   const next=this.frame(loadedLin(source),event.ids,{work:parent.work,flags:parent.flags,chaserSlots:parent.chaserSlots,nativeBoot:parent.nativeBoot,nativeGlobals:parent.nativeGlobals});
   parent.completeCall(event.offset);this.frames.push(next);this.phase='running';
  }).catch(e=>{if(this.generation===token){this.phase='blocked';this.error=(e as Error).message;}});
 }
 enterBorrowed(offset:number){if(!['running','boundary'].includes(this.phase))throw new Error('World script not interruptible');if(this.depth>=8)throw new Error('Native script context stack overflow');this.machine.enterBorrowed(offset);this.phase='running';}
 completeMovie(offset:number){if(this.phase!=='running')throw new Error('Script is not running');this.machine.completeMovie(offset);}
 async settled(){await this.task;}
 stop(){++this.generation;this.phase='stopped';}
}
/** Steam09DCA0 work0 is a countdown in32-unit frames; A3DB0 consumes it
 * before dispatch, including the update that reaches zero. */
export class ScriptDelayHost implements LinHost {
 textSpeed=1;
 private onTextSpeed?: (speed:number)=>void;
 constructor(onTextSpeed?:(speed:number)=>void){this.onTextSpeed=onTextSpeed;}
 execute(c:LinInstruction,machine:LinMachine){if(c.opcode!==0x701a||![0,3].includes(c.operands[0]))return undefined;const p=c.operands,index=p[0],owner=machine.nativeGlobals??this,yielded=writeNativeScriptWork(machine.work,index,p[1],p[2]*256+p[3],owner);
  if(index===3){this.textSpeed=owner.textSpeed;const value=machine.work[3];if(value>=0&&value<4)this.onTextSpeed?.(owner.textSpeed);}return {yield:yielded};
 }
 update(nativeDelta:number,machine:LinMachine){return consumeNativeScriptDelay(machine.work,nativeDelta);}
}
