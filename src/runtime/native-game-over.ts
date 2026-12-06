import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
import type {LinInstruction} from '../formats/lin.ts';
import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import {NativeTaskStack} from './native-task-stack.ts';
import type {NativeContinueInput,NativeContinueMenu} from './native-continue-menu.ts';
import {NATIVE_DEATH_EVENT_PAIRS,type NativeDeathCinematic} from './native-death-cinematic.ts';
import type {NativeWorldClock} from './native-world-loop.ts';

const cuePairs=[
 ...NATIVE_DEATH_EVENT_PAIRS,[1152,1153],[1154,1155],[1156,1157],
 [1158,1159],[1160,1161],[1162,1163],
] as const;
const variantByType=new Map([[16,6],[19,7],[38,7],[20,8],[72,9],[73,10],[74,11],[75,12],[76,13],[81,14]]);
type Presentation={variant:number;characterType:number;cues:readonly [number,number]};
type ContinueBindings={
 menu:Pick<NativeContinueMenu<unknown>,'prepare'|'open'|'advance'|'dispose'>;
 enter():void;
 leave():void;
 select(choice:number):void;
};

/** 04B410 selects the presentation from the attacker's CHARACTER64 row. */
export function nativeGameOverPresentation(characters:Uint8Array,characterId:number|null,damageType:number):Presentation{
 if(characterId===null)return {variant:-1,characterType:-1,cues:[-1,-1]};
 const v=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
 const base=Number(v.getBigUint64(24,true)),row=base+characterId*72;
 if(!Number.isInteger(characterId)||characterId<0||characterId>=v.getUint32(32,true)||
    base<56||row+72>v.byteLength)throw Error('Native04B410 CHARACTER64 row unavailable');
 let characterType=v.getInt16(row+2,true);
 const caught=Number(damageType===11);
 let variant=variantByType.get(characterType)??-1;
 if([6,30,31,32,34].includes(characterType)){
  variant=caught;
  if(characterType===6){
   const id=v.getInt16(row,true);
   if(id===36||id===37)characterType=id+12;
  }
 }else if(characterType===9||characterType===35)variant=2+caught;
 else if(characterType===17||characterType===37){
  variant=4+caught;
  if(characterType===17&&v.getInt16(row+18,true)===688)characterType=71;
 }else if(characterType===19&&v.getInt16(row,true)===687)characterType=70;
 return {variant,characterType,cues:cuePairs[variant]??[-1,-1]};
}

/** 04B410/04B250/04DC90 keep the death transition on the play phase-5
 * stack. The shared compositor supplies the frame-by-frame fade. */
export class NativeGameOver {
 private presentationCleanup?:()=>void;
 private stack?:NativeTaskStack<NativeGameOver>;
 private captured?:Presentation;
 private blocked?:Error;
 private previousPause?:boolean;
 private enteredContinue=false;
 private inDeathWorld=false;
 private cinematic?:Pick<NativeDeathCinematic<unknown>,'prepare'|'ready'|'start'|'advance'|'endPlayback'|'finishFade'|'dispose'|'settled'>;
 private clock=0;
 private input:NativeContinueInput={};
 private readonly globals:NativePlayerStartupGlobals;
 private readonly actors:NativeActorLifecycle;
 private readonly characters:Uint8Array;
 private readonly fade:FadeState;
 private readonly palette:Uint32Array;
 private readonly clearOneShots:()=>void;
 private readonly continueMode?:ContinueBindings;
 constructor(globals:NativePlayerStartupGlobals,actors:NativeActorLifecycle,characters:Uint8Array,
  fade:FadeState,palette:Uint32Array,clearOneShots:()=>void,continueMode?:ContinueBindings){
  this.globals=globals;this.actors=actors;this.characters=characters;
  this.fade=fade;this.palette=palette;this.clearOneShots=clearOneShots;
  this.continueMode=continueMode;
 }
 get presentation(){return this.captured;}
 get continuing(){return this.enteredContinue;}
 get deathWorld(){return this.inDeathWorld;}
 bindPresentationCleanup(cleanup:()=>void){this.presentationCleanup=cleanup;}
 bindCinematic(cinematic:NonNullable<NativeGameOver['cinematic']>){
  if(this.cinematic||this.stack)throw Error('Native 04DC90 death presentation owner is already bound');
  this.cinematic=cinematic;
 }
 settled(){return this.cinematic?.settled();}
 request(player:NativePoolActor,withoutAttacker=false){
  const g=this.globals;
  if(this.stack||(g.readDword(0x7ebba0)&0xc00000))return;
  if(!this.actors.owns(player)||this.actors.players.player!==player)throw Error('Native04B410 player lease unavailable');
  if(g.readDword(0x7ebbc4)&4)throw Error('Native04B410 special controller presentation unavailable');
  const ref=withoutAttacker||player.view.getUint8(1372)?null:player.hitSource;
  const attacker=ref&&ref.generation===ref.actor.allocationGeneration&&this.actors.owns(ref.actor)?ref.actor:null;
  this.schedule(nativeGameOverPresentation(this.characters,attacker?.characterId??null,player.u16(1370)));
 }
 /** 09F8CC: a scripted failure has no damage source or player argument.
  * It clears the current fade and map status before scheduling 04B410 and A3130. */
 executeScript(command:LinInstruction){
  if(command.opcode!==0x7030||command.operands[0]!==0||command.operands[1]!==0x15)return;
  const g=this.globals;
  if(!this.stack&&(g.readDword(0x7ebbc4)&4))throw Error('Native04B410 special controller presentation unavailable');
  if(this.fade.worldFlags&0xc00000)startFadeFromColor(this.fade,0,0,this.palette);
  g.dword(0x7ebbc0,0);
  if(!this.stack)this.schedule(nativeGameOverPresentation(this.characters,null,0));
  return {yield:true,teardown:true as const};
 }
 private schedule(presentation:Presentation){
  const g=this.globals;
  this.presentationCleanup?.(); // 04B233 -> 0330C0 retires the active aim overlay.
  this.captured=presentation;
  if((g.readDword(0x76075c)&0x60000)===0x20000){
   this.clearOneShots();g.dword(0x76075c,g.readDword(0x76075c)&~0x20000);
   g.dword(0x7b975c,0);g.dword(0x767298,0);
  }
  const queue=new NativeTaskStack<NativeGameOver>(22,this);
  queue.push(phase=>{
   if(phase===0){
    this.previousPause=!!(g.readWord(0x802be8)&2);
    g.word(0x802be8,g.readWord(0x802be8)|2);
    startFadeToColor(this.fade,30,11,this.palette);
   }else if(phase===1&&!(this.fade.worldFlags&0x400000)){
    queue.pop();
   }else if(phase===2){
    if(this.captured!.variant<0){
     if(!this.continueMode)throw Error('Native04DC90/04E370 continue screen unavailable');
     this.openContinue(queue);
    }
    else this.openCinematic(queue,this.captured!);
   }
   return 0;
  });
  this.stack=queue;
 }
 private enterWorld(){
  if(this.inDeathWorld)return;
  this.inDeathWorld=true;
  this.continueMode!.enter();
 }
 private openCinematic(queue:NativeTaskStack<NativeGameOver>,source:Presentation){
  const scene=this.cinematic,g=this.globals;
  if(!scene)throw Error('Native04DC90 death scene actor setup unavailable (variant '+source.variant+')');
  if(!this.continueMode)throw Error('Native04DC90/04E370 continue screen unavailable');
  this.enterWorld();
  scene.prepare(source,g.readWord(0x7b9366)!==0);
  const sample=():NativeWorldClock=>({integerDelta:this.clock,floatingDelta:g.readFloat(0x802ca0),normalizedDelta:g.readFloat(0x802ca4)});
  let lastFrame=-1;
  queue.push(phase=>{
   if(phase===0){
    if(!scene.ready)return 1;
    lastFrame=g.readDword(0x802c90);
    scene.start(source,sample(),lastFrame);
    g.word(0x802be8,g.readWord(0x802be8)&~2);
    startFadeFromColor(this.fade,0,0,this.palette);
   }else if(phase===1){
    const frame=g.readDword(0x802c90);
    if(frame!==lastFrame){lastFrame=frame;if(scene.advance(sample(),frame))queue.pop();}
   }else if(phase===2){
    scene.endPlayback();
    queue.push(fadePhase=>{
     if(fadePhase===0)startFadeToColor(this.fade,60,11,this.palette);
     else if(fadePhase===1&&!(this.fade.worldFlags&0x400000))queue.pop();
     else if(fadePhase===2){g.word(0x802be8,g.readWord(0x802be8)|2);scene.finishFade();scene.dispose();this.openContinue(queue);}
     return 0;
    });
   }
   return 0;
  });
 }
 private openContinue(queue:NativeTaskStack<NativeGameOver>){
  const {menu}=this.continueMode!;
  this.enterWorld();
  this.enteredContinue=true;
  menu.prepare();
  queue.push(phase=>{
   if(phase===0){
    if(!menu.open())return 1;
    startFadeFromColor(this.fade,0,0,this.palette);
   }else if(phase===1){
    const choice=menu.advance(this.clock,this.input);
    if(choice!==undefined){
     this.continueMode!.select(choice);
     queue.push(fadePhase=>{
      if(fadePhase===0)startFadeToColor(this.fade,10,0,this.palette);
      else if(fadePhase===1&&!(this.fade.worldFlags&0x400000))queue.pop();
      else if(fadePhase===2)this.dispose();
      return 0;
     });
    }
   }
   return 0;
  });
 }
 advance(delta=32,input:NativeContinueInput={}){
  if(this.blocked)throw this.blocked;
  this.clock=delta;this.input=input;
  try{this.stack?.pump();}catch(error){this.blocked=error instanceof Error?error:Error(String(error));throw this.blocked;}
 }
 dispose(){
  this.stack?.dispose();this.stack=undefined;this.captured=undefined;this.blocked=undefined;
  if(this.enteredContinue){
   this.enteredContinue=false;
   this.continueMode!.menu.dispose();
  }
  this.cinematic?.dispose();
  if(this.inDeathWorld){this.inDeathWorld=false;this.continueMode!.leave();}
  if(this.previousPause!==undefined){
   this.globals.word(0x802be8,(this.globals.readWord(0x802be8)&~2)|(this.previousPause?2:0));
   this.previousPause=undefined;
  }
 }
}
