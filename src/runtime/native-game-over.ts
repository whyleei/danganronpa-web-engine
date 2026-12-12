import {nativeControllerCameraActor,type NativeActorLifecycle} from './native-scene-lifecycle.ts';
import type {LinInstruction} from '../formats/lin.ts';
import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import {NativeTaskStack} from './native-task-stack.ts';
import type {NativeContinueInput,NativeContinueMenu} from './native-continue-menu.ts';
import {NATIVE_DEATH_EVENT_PAIRS,type NativeDeathCinematic} from './native-death-cinematic.ts';
import type {NativeDeathRescue} from './native-death-rescue.ts';
import type {NativeWorldClock} from './native-world-loop.ts';

const variantByType=new Map([[16,6],[19,7],[38,7],[20,8],[72,9],[73,10],[74,11],[75,12],[76,13],[81,14]]);
type Presentation={variant:number;characterType:number;cues:readonly [number,number]};
const directedDefeat:Presentation={variant:14,characterType:81,cues:NATIVE_DEATH_EVENT_PAIRS[14]};
type ContinueBindings={
 menu:Pick<NativeContinueMenu<unknown>,'prepare'|'open'|'advance'|'dispose'>;
 enter():void;
 leave():void;
 select(choice:number):void;
};
type RescueGuide={
 needed():boolean;prepare():Promise<void>;advance(delta:number):boolean;dispose(skipped?:boolean):void|Promise<void>;
 skip?:{prepare():Promise<void>;advance(delta:number,input:NativeGameOverInput):0|1|undefined;dispose():void};
};
type RescueBindings={
 owner:Pick<NativeDeathRescue<unknown>,'prepare'|'ready'|'showDanger'|'intro'|'start'|'advance'|'dispose'|'settled'>;
 guide?:RescueGuide;
 spendBattery():void;
 revive(player:NativePoolActor,attacker:NativePoolActor|null):void;
};
export type NativeGameOverInput=NativeContinueInput&{left?:boolean;right?:boolean;rescue?:boolean;skipGuide?:boolean};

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
 return {variant,characterType,cues:NATIVE_DEATH_EVENT_PAIRS[variant]??[-1,-1]};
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
 private cinematic?:Pick<NativeDeathCinematic<unknown>,'prepare'|'ready'|'start'|'advance'|'resolveRescue'|'endPlayback'|'finishFade'|'dispose'|'settled'>;
 private rescue?:RescueBindings;
 private showingRescue=false;
 private showingGuide=false;
 private choosingGuideSkip=false;
 private worldParked=false;
 private guideJob?:Promise<void>;
 private playerLease?:{actor:NativePoolActor;generation:number};
 private attackerLease?:{actor:NativePoolActor;generation:number};
 private clock=0;
 private input:NativeGameOverInput={};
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
 get rescuePresentation(){return this.showingRescue;}
 get rescueGuide(){return this.showingGuide;}
 bindPresentationCleanup(cleanup:()=>void){this.presentationCleanup=cleanup;}
 bindCinematic(cinematic:NonNullable<NativeGameOver['cinematic']>){
  if(this.cinematic||this.stack)throw Error('Native 04DC90 death presentation owner is already bound');
  this.cinematic=cinematic;
 }
 bindRescue(rescue:RescueBindings){
  if(this.rescue||this.stack)throw Error('Native 04C490 rescue owner is already bound');
  this.rescue=rescue;
 }
 async settled(){await this.cinematic?.settled();await this.rescue?.owner.settled();await this.guideJob;}
 request(player:NativePoolActor,withoutAttacker=false){
  const g=this.globals;
  if(this.stack||(g.readDword(0x7ebba0)&0xc00000))return;
  if(!this.actors.owns(player)||this.actors.players.player!==player)throw Error('Native04B410 player lease unavailable');
  const directed=!!(g.readDword(0x7ebbc4)&4);
  const ref=withoutAttacker||player.view.getUint8(1372)?null:player.hitSource;
  const attacker=directed?this.directedAttacker():ref&&ref.generation===ref.actor.allocationGeneration&&this.actors.owns(ref.actor)?ref.actor:null;
  this.playerLease={actor:player,generation:player.allocationGeneration};
  this.attackerLease=attacker?{actor:attacker,generation:attacker.allocationGeneration}:undefined;
  this.schedule(directed?directedDefeat:nativeGameOverPresentation(this.characters,attacker?.characterId??null,player.u16(1370)));
 }
 private directedAttacker(){
  const attacker=nativeControllerCameraActor(this.actors.players) as NativePoolActor|null;
  if(attacker&&!this.actors.owns(attacker))throw Error('Native04B410 directed attacker lease is stale');
  return attacker;
 }
 /** 09F8CC: a scripted failure has no damage source or player argument.
  * It clears the current fade and map status before scheduling 04B410 and A3130. */
 executeScript(command:LinInstruction){
  if(command.opcode!==0x7030||command.operands[0]!==0||command.operands[1]!==0x15)return;
  const g=this.globals;
  if(this.fade.worldFlags&0xc00000)startFadeFromColor(this.fade,0,0,this.palette);
  g.dword(0x7ebbc0,0);
  if(!this.stack){
   const directed=!!(g.readDword(0x7ebbc4)&4),attacker=directed?this.directedAttacker():null;
   const player=directed?this.actors.players.player as NativePoolActor|null:null;
   if(player&&this.actors.owns(player))this.playerLease={actor:player,generation:player.allocationGeneration};
   this.attackerLease=attacker?{actor:attacker,generation:attacker.allocationGeneration}:undefined;
   this.schedule(directed?directedDefeat:nativeGameOverPresentation(this.characters,null,0));
  }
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
    if(this.captured!.variant<0||!this.attackerLease){
     // 04DC90 skips camera loads when 040190 found no directed attacker.
     this.captured={...this.captured!,cues:[-1,-1]};
     if(!this.continueMode)throw Error('Native04DC90/04E370 continue screen unavailable');
     this.openContinue(queue);
    }else this.openCinematic(queue,this.captured!);
   }
   return 0;
  });
  this.stack=queue;
 }
 private enterWorld(){
  if(this.inDeathWorld)return;
  this.inDeathWorld=true;
  this.worldParked=true;
  this.continueMode!.enter();
 }
 private restoreWorld(){
  if(!this.worldParked)return;
  this.worldParked=false;
  this.continueMode!.leave();
 }
 private openCinematic(queue:NativeTaskStack<NativeGameOver>,source:Presentation){
  const scene=this.cinematic,g=this.globals;
  if(!scene)throw Error('Native04DC90 death scene actor setup unavailable (variant '+source.variant+')');
  if(!this.continueMode)throw Error('Native04DC90/04E370 continue screen unavailable');
  const party=g.readWord(0x7b9366)!==0;
  if(party&&!this.rescue)throw Error('Native04C490 rescue owner unavailable');
  this.enterWorld();
  scene.prepare(source,party);
  if(party)this.rescue!.owner.prepare();
  const sample=():NativeWorldClock=>({integerDelta:this.clock,floatingDelta:g.readFloat(0x802ca0),normalizedDelta:g.readFloat(0x802ca4)});
  let lastFrame=-1;
  queue.push(phase=>{
   if(phase===0){
    if(!scene.ready)return 1;
    lastFrame=g.readDword(0x802c90);
    scene.start(source,sample(),lastFrame,this.liveActor(this.attackerLease));
    g.word(0x802be8,g.readWord(0x802be8)&~2);
    startFadeFromColor(this.fade,0,0,this.palette);
    if(party){this.showingRescue=true;this.rescue!.owner.showDanger();}
   }else if(phase===1){
    const frame=g.readDword(0x802c90);
    if(frame!==lastFrame){lastFrame=frame;if(scene.advance(sample(),frame))queue.pop();}
   }else if(phase===2){
    if(party)this.openRescue(queue,sample);
    else this.finishDefeat(queue);
   }
   return 0;
  });
 }
 private openRescue(queue:NativeTaskStack<NativeGameOver>,sample:()=>NativeWorldClock){
  const {owner,guide}=this.rescue!,g=this.globals,scene=this.cinematic!;
  let phase:'prepare'|'guide'|'guide-skip'|'guide-exit'|'attempt'='prepare';
  let busy=false,failure:{cause:unknown}|undefined,grade:0|1|2|undefined;
  const launch=(work:void|Promise<void>)=>{
   busy=true;
   this.guideJob=Promise.resolve(work).catch(cause=>{failure={cause};}).finally(()=>{busy=false;});
  };
  const closeGuide=(skipped:boolean)=>{
   phase='guide-exit';this.showingGuide=false;launch(guide!.dispose(skipped));
  };
  g.word(0x802be8,g.readWord(0x802be8)|2);
  owner.intro();
  queue.push(taskPhase=>{
   if(taskPhase===1){
    if(failure)throw Error('Native 04E890 rescue tutorial failed',{cause:failure.cause});
    if(busy||!owner.ready&&phase!=='attempt')return 0;
    if(phase==='prepare'&&guide?.needed()){
     phase='guide';this.showingGuide=true;launch(guide.prepare());return 0;
    }
    if(phase==='guide'){
     if(guide!.advance(this.clock))closeGuide(false);
     else if(this.input.skipGuide&&guide?.skip){
      phase='guide-skip';this.choosingGuideSkip=true;launch(guide.skip.prepare());
     }
     return 0;
    }
    if(phase==='guide-skip'){
     const selected=guide!.skip!.advance(this.clock,this.input);
     if(selected===undefined)return 0;
     this.choosingGuideSkip=false;guide!.skip!.dispose();
     if(selected===0)closeGuide(true);else phase='guide';
     return 0;
    }
    if(phase!=='attempt'){owner.start();phase='attempt';return 0;}
    grade=owner.advance(this.clock,!!this.input.rescue);
    if(grade!==undefined)queue.pop();
   }else if(taskPhase===2&&grade!==undefined){
    if(grade===1)this.rescue!.spendBattery();
    let lastFrame=g.readDword(0x802c90);
    scene.resolveRescue(grade,lastFrame);
    g.word(0x802be8,g.readWord(0x802be8)&~2);
    queue.push(outcomePhase=>{
     if(outcomePhase===1){
      const frame=g.readDword(0x802c90);
      if(frame!==lastFrame){lastFrame=frame;if(scene.advance(sample(),frame))queue.pop();}
     }else if(outcomePhase===2){
      if(grade)this.finishRescue(queue);
      else this.finishDefeat(queue);
     }
     return 0;
    });
   }
   return 0;
  });
 }
 private finishDefeat(queue:NativeTaskStack<NativeGameOver>){
  const scene=this.cinematic!,g=this.globals;
  scene.endPlayback();
  queue.push(phase=>{
   if(phase===0)startFadeToColor(this.fade,60,11,this.palette);
   else if(phase===1&&!(this.fade.worldFlags&0x400000))queue.pop();
   else if(phase===2){
    g.word(0x802be8,g.readWord(0x802be8)|2);
    scene.finishFade();scene.dispose();this.openContinue(queue);
   }
   return 0;
  });
 }
 private finishRescue(queue:NativeTaskStack<NativeGameOver>){
  const scene=this.cinematic!;
  scene.endPlayback();
  const g=this.globals;
  // 04E4E0 stacks 04DA70, 04F450 and 04DAF0 in that order.
  let delay=120,stage:'cover'|'hold'|'reveal'='cover';
  queue.push(phase=>{
   if(phase===0)startFadeToColor(this.fade,60,0,this.palette);
   else if(phase===1){
    if(stage==='cover'){
     if(this.fade.worldFlags&0x400000)return 0;
     const player=this.liveActor(this.playerLease);
     if(!player||this.actors.players.player!==player)throw Error('Native 04DAF0 original player unavailable');
     const attacker=this.liveActor(this.attackerLease);
     g.word(0x802be8,g.readWord(0x802be8)|2);
     scene.dispose();
     this.restoreWorld();
     this.showingRescue=false;
     player.stageFlags|=1;player.word(34,5760);
     player.word(38,player.u16(36));player.word(36,0);
     player.workView.setUint32(100,player.workView.getUint32(100,true)|0x80000000,true);
     this.rescue!.revive(player,attacker);
     stage='hold';
    }else if(stage==='hold'){
     if(delay>0){delay-=this.clock;return 0;}
     stage='reveal';startFadeFromColor(this.fade,30,0,this.palette);
    }else if(!(this.fade.worldFlags&0x400000))queue.pop();
   }else if(phase===2){
    const player=this.liveActor(this.playerLease);
    if(!player?.physics)throw Error('Native 04DA70 original player body unavailable');
    this.dispose();
    player.stageFlags|=1;player.word(34,5760);
    player.physics.ignoreMask|=0x1000000;
    g.word(0x802be8,g.readWord(0x802be8)&~2);
   }
   return 0;
  });
 }
 private liveActor(lease?:{actor:NativePoolActor;generation:number}){
  return lease&&this.actors.owns(lease.actor)&&lease.actor.allocationGeneration===lease.generation?lease.actor:null;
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
 advance(delta=32,input:NativeGameOverInput={}){
  if(this.blocked)throw this.blocked;
  this.clock=delta;this.input=input;
  try{this.stack?.pump();}catch(error){this.blocked=error instanceof Error?error:Error(String(error));throw this.blocked;}
 }
 dispose(){
  this.stack?.dispose();this.stack=undefined;this.captured=undefined;this.blocked=undefined;
  this.showingRescue=false;this.playerLease=undefined;this.attackerLease=undefined;
  if(this.choosingGuideSkip){this.choosingGuideSkip=false;this.rescue!.guide!.skip!.dispose();}
  if(this.showingGuide){this.showingGuide=false;this.guideJob=Promise.resolve(this.rescue!.guide!.dispose());}
  this.rescue?.owner.dispose();
  if(this.enteredContinue){
   this.enteredContinue=false;
   this.continueMode!.menu.dispose();
  }
  this.cinematic?.dispose();
  this.inDeathWorld=false;
  this.restoreWorld();
  if(this.previousPause!==undefined){
   this.globals.word(0x802be8,(this.globals.readWord(0x802be8)&~2)|(this.previousPause?2:0));
   this.previousPause=undefined;
  }
 }
}
