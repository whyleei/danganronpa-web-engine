import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import {dispatchNativeAiAction,type NativeAiQueueState} from './native-enemy-ai.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import type {WorldPoint} from './native-world-state.ts';

export const NATIVE_BOSS2_BOOSTER_MODEL=268;
export const NATIVE_BOSS2_BOOSTER_EFFECT=75;
export const NATIVE_BOSS2_BOOSTER_CUES=[335,336] as const;

type BossBooster={
 actor:NativePoolActor;
 current:()=>boolean;
 release:()=>void;
 emit:(position:WorldPoint,heading:number)=>NativeEmitterHandle|undefined;
 sound:(id:number,position:WorldPoint)=>void;
};

type BossActionQueue={
 clear:()=>void;
 push:(command:number,argument:number)=>void;
 /** 0087D0 owns the knockback program selected by 0099C0/009D92. */
 react:(damage:number)=>void;
 /** 0099C0 applies the bone-64 impact and asks the common HP owner to post damage. */
 impact:(damage:number,sendDamage:boolean)=>void;
};
const exposed=(action:number)=>action===39||action===83;
const blocksExposure=(action:number)=>action===23||action===25||action===26||action===37||exposed(action);

/** Class 9's distinct armour pools and pending-hit ordering. 00B430 seeds
 * them from ENEMY64; the actor work still owns the current action and HP. */
export class NativeBoss2Combat{
 readonly aiState={openingStage:0,actionTicks:0,ascentActive:false};
 private readonly actor:NativePoolActor;
 private readonly generation:number;
 private readonly queue:BossActionQueue;
 private readonly firstArmour:number;
 private readonly secondArmour:number;
 private reflected=0;
 private reactionTicks=0;
 private recoveryAction=0;
 private hitLock=false;
 private pendingReaction=0;
 private pendingReflectedDamage:number|null=null;
 private armour:number;
 private guard:number;
 private booster?:BossBooster;
 private boostEmitter?:NativeEmitterHandle;
 constructor(actor:NativePoolActor,tuning:DataView,queue:BossActionQueue){
  this.actor=actor;this.queue=queue;this.generation=actor.allocationGeneration;
  this.firstArmour=tuning.getInt16(0xd2,true);this.secondArmour=tuning.getInt16(0xd4,true);
  this.armour=this.firstArmour;this.guard=2*this.firstArmour;
 }
 get armourHealth(){return this.armour;}
 get guardHealth(){return this.guard;}
 get exposureTicks(){return this.reactionTicks;}

 /** 003C90 → class 9 virtual +512 / 007910. Add commands to the caller's
  * ordinary AI queue so it keeps native ordering and capacity. */
 queueAiChoice(queue:NativeAiQueueState,choice:number,argument:number,extra:number,secondPhase:boolean,
  activeShells:number,randomInclusive:(min:number,max:number)=>number){
  const append=(command:number,arg=argument,tail=extra)=>{
   if(queue.count>=64)return;
   const index=queue.count++;
   queue.commands[index]=command;queue.arguments[index]=arg;queue.extras[index]=tail;
  };
  switch(choice){
   case 14:
    append(79);append(53,124,0);append(11);append(86,134,0);append(78);
    break;
   case 15:
    append(79);append(54,125,0);append(12);append(87,135,0);append(78);
    break;
   case 16:case 17:case 47:case 48:
    append(79);
    if(secondPhase&&(choice===16||choice===47)){
     append(88,126,0);append(choice===47?15:13);append(90,136,0);
    }else{
     append(89,127,0);append(choice===48&&activeShells===0?97:14);append(91,137,0);
    }
    append(98,1000);
    break;
   case 46:
    if(queue.history[7]!==46)append(78);
    if(this.aiState.openingStage===0){
     append(1);append(79);append(54,125,0);append(12);append(87,135,0);append(78);
     this.aiState.openingStage=2;
    }else if(this.aiState.openingStage===1){append(7);this.aiState.openingStage=2;}
    else append(80,0);
    break;
   case 50:
    this.aiState.actionTicks=1;
    append(100);append(58);append(101,400);append(80,200);
    this.aiState.ascentActive=false;
    break;
   default:
    dispatchNativeAiAction(queue,choice,argument,extra,randomInclusive);
    return;
  }
  queue.history.copyWithin(0,1);
  queue.history[7]=choice;
 }

 /** 009812–009858 posts the pooled launcher child on the boss model's bone 74. */
 attachBooster(actor:NativePoolActor,booster:BossBooster){
  this.reflectionReceiver(actor);
  if(this.booster)throw Error('Native 009812 boss boost attachment already exists');
  this.booster=booster;
 }
 startBooster(actor:NativePoolActor){
  this.reflectionReceiver(actor);
  const booster=this.booster,model=actor.model,body=actor.physics;
  if(!booster?.current()||!model||!body)throw Error('Native 00B230 boss boost attachment owner unavailable');
  if(this.boostEmitter)return;
  this.boostEmitter=booster.emit([model.position[0],model.position[1],body.groundHeight],model.heading);
  booster.sound(NATIVE_BOSS2_BOOSTER_CUES[0],[...model.position]);
  this.boosterClip(booster.actor,1);
 }
 stopBooster(){
  const booster=this.booster,model=this.actor.model;
  if(!this.boostEmitter)return;
  this.boostEmitter.stop();this.boostEmitter=undefined;
  if(!booster?.current()||!model)return;
  booster.sound(NATIVE_BOSS2_BOOSTER_CUES[1],[...model.position]);
  this.boosterClip(booster.actor,2);
 }
 private boosterClip(actor:NativePoolActor,clip:number){
  const channel=actor.model!.channels[0]!;
  if(channel.clip===clip)return;
  requestNativeActorMotion(actor,clip);
  channel.flags|=0x20;
 }
 private advanceBooster(){
  const booster=this.booster,model=this.actor.model,body=this.actor.physics;
  if(!this.boostEmitter||!booster?.current()||!model||!body)return;
  this.boostEmitter.move([model.position[0],model.position[1],body.groundHeight]);
  const channel=booster.actor.model!.channels[0]!;
  if(channel.clip===1&&(channel.flags&1))requestNativeActorMotion(booster.actor,0);
 }
 disposeBooster(){
  this.boostEmitter?.stop();this.boostEmitter=undefined;
  this.booster?.release();this.booster=undefined;
 }

 /** 02F520/0099A5 are producers. The phase-0 owner reads the mailbox after
  * the ordinary hit pass, so a newly reflected hit applies on the next update. */
 reflect=(mask:number)=>{this.reflected|=mask;};
 reflectionReceiver(actor:NativePoolActor){
  if(actor!==this.actor||actor.allocationGeneration!==this.generation)throw Error('Native 00BAF1 shell receiver actor mismatch');
  return this.reflect;
 }
 /** 009920 owns the direct guard-hit virtual. Its caller has already
  * passed 0371A0's resistance calculation. */
 hitGuard(priority:number,damage:number){
  const action=this.actor.workView.getInt16(190,true);
  if(!priority||this.hitLock||action===25||action===26||action===83)return;
  this.guard=Math.max(0,this.guard-damage);
  if(!this.guard){
   if(action===39)this.hitArmour(priority,damage);
   else this.reflected=1;
  }
 }
 advance(alternateArmour:boolean){
  this.consumeHit();
  this.advanceBooster();
  const work=this.actor.workView,action=work.getInt16(190,true);
  const reflected=this.reflected&15;
  if(reflected){
   const canExpose=!blocksExposure(action)&&((action!==4&&action!==98)||!!(reflected&4));
   if(canExpose){
    this.queue.clear();this.queue.push(25,139);this.queue.push(39,140);
    this.recoveryAction=39;
    this.reactionTicks=work.getInt16(84,true)>0?420:540;
   }
   if(exposed(action)&&(reflected&4)&&this.pendingReflectedDamage===null)this.pendingReflectedDamage=work.getInt16(214,true);
   this.reflected=0;
  }
  if(exposed(action)){
   this.reflected=0x1000;
   if(!this.pendingReaction){
    this.queue.clear();this.queue.push(this.recoveryAction,140);this.hitLock=false;
   }else if(!this.hitLock){
    this.queue.react(this.pendingReaction);this.queue.push(this.recoveryAction,140);
    this.pendingReaction=0;this.hitLock=true;
   }
   if(this.reactionTicks<=0){
    this.queue.clear();this.queue.push(26,141);this.hitLock=false;
   }
   this.reactionTicks--;
  }
  if(action===26){
   this.armour=alternateArmour?this.firstArmour:this.secondArmour;
   this.guard=2*this.armour;
  }
 }
 private consumeHit(){
  const raw=this.pendingReflectedDamage,work=this.actor.workView;
  if(raw===null||work.getInt16(80,true)<=0||this.actor.stageFlags&1)return;
  this.pendingReflectedDamage=null;
  // 009CCB sends work+214 as the input damage as well as using weapon 2.
  const damage=Math.trunc(Math.imul(raw,work.getInt16(214,true))/100);
  this.hitArmour(10,damage);
 }
 private hitArmour(priority:number,damage:number){
  if(!priority||this.hitLock||this.actor.workView.getInt16(190,true)===83)return;
  this.armour-=damage;
  const broke=this.armour<=0;
  this.queue.impact(damage,!broke);
  if(broke){this.queue.react(damage);this.queue.push(26,141);}
  else this.pendingReaction=damage;
 }
}
