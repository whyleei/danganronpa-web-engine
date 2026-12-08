import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import {dispatchNativeAiAction,type NativeAiQueueState} from './native-enemy-ai.ts';
import {nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiSequenceState} from './native-ai-sequence.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {nativeBearing,nativeTurn} from './player-controller.ts';

export const NATIVE_BOSS2_BOOSTER_MODEL=268;
export const NATIVE_BOSS2_BOOSTER_EFFECT=75;
export const NATIVE_BOSS2_BOOSTER_CUES=[335,336] as const;
export const NATIVE_BOSS2_ACTION_CUES=[340,344,345,347] as const;

const f=Math.fround;
const clipProgram=(semantic:number)=>Int32Array.of(28,semantic,0,0,11,0,75);
// Steam 2E19C0: the programs shared by the normal flight / launcher actions.
const flightPrograms=new Map<number,Int32Array>([
 [119,clipProgram(128)],[120,Int32Array.of(28,130,0,0,11,0,24,344,75)],
 [121,Int32Array.of(19,28,129,0,1,11,0,8,30,75)],
 [124,clipProgram(119)],[125,clipProgram(120)],[126,clipProgram(131)],[127,clipProgram(132)],
 [129,clipProgram(17)],[130,clipProgram(23)],[131,Int32Array.of(8,8,28,28,0,0,11,0,75)],[132,clipProgram(32)],
 [134,clipProgram(134)],[135,clipProgram(135)],[136,clipProgram(136)],[137,clipProgram(137)],
]);
const launcherCommands=new Map<number,number>([[53,-1],[54,340],[86,-1],[87,-1],[88,345],[89,-1],[90,347],[91,-1]]);
type FlightMove={point:WorldPoint;speed:number;blend:number};
type FlightAction={sequence:NativeAiSequenceState;move?:FlightMove;faceTarget:boolean;heading:number};

function flightDistance(x:number,y:number,z:number){return f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));}

type BossBooster={
 actor:NativePoolActor|null;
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
 readonly actor:NativePoolActor;
 private readonly generation:number;
 private readonly gravity:number|undefined;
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
 private flight?:FlightAction;
 constructor(actor:NativePoolActor,tuning:DataView,queue:BossActionQueue){
  this.actor=actor;this.queue=queue;this.generation=actor.allocationGeneration;this.gravity=actor.physics?.gravity;
  this.firstArmour=tuning.getInt16(0xd2,true);this.secondArmour=tuning.getInt16(0xd4,true);
  this.armour=this.firstArmour;this.guard=2*this.firstArmour;
 }
 get armourHealth(){return this.armour;}
 get guardHealth(){return this.guard;}
 get exposureTicks(){return this.reactionTicks;}
 get actionPending(){return this.flight!==undefined;}

 /** 009F10 starts the action selected by the existing queue. Motion and
  * movement keep their native completion conditions on the same actor. */
 startFlightAction(command:number,argument:number,secondPhase:boolean,variables:Int16Array,
  options:{activeMissiles:()=>number;arena?:{center:WorldPoint;camera:WorldPoint}}){
  const {actor}=this,model=actor.model,body=actor.physics,work=actor.workView;
  this.reflectionReceiver(actor);
  if(!model||!body||!model.channels[0]||this.gravity===undefined||!this.booster?.current())throw Error('Native 009F10 flight actor owner unavailable');
  if(this.flight)throw Error('Native 009F10 flight action still running');
  let program:number|undefined,move:FlightMove|undefined,sound=-1,boost=0;
  switch(command){
   case 1:case 7:{
    const placement=actor.eventPlacement;
    if(!placement||placement.byteLength<112)throw Error('Native 029E00 POST_ENM flight point unavailable');
    const authored=new DataView(placement.buffer,placement.byteOffset,placement.byteLength);
    const point:WorldPoint=[authored.getFloat32(100,true),authored.getFloat32(104,true),authored.getFloat32(108,true)];
    if(command===7){
     const {arena}=options;
     if(!arena)throw Error('Native 009F10 camera and arena origin unavailable');
     const dx=f(model.position[0]-arena.camera[0]),dy=f(model.position[1]-arena.camera[1]),distance=flightDistance(dx,dy,0);
     const [x,y,z]=arena.center;
     const radius=flightDistance(f(point[0]-x),f(point[1]-y),0);
     const scale=distance>=f(.000001)?f(1/distance):0;
     point[0]=f(x+f(radius*f(dx*scale)));point[1]=f(y+f(radius*f(dy*scale)));point[2]=z;
    }
    const speed=f(Math.trunc(f(work.getFloat32(52,true)*(secondPhase?1:1.5)))*f(.01));
    if(!point.every(Number.isFinite)||!Number.isFinite(speed)||speed<0)throw Error('Native 029E00 invalid flight point or speed');
    move={point,speed,blend:0};program=121;boost=1;
    break;
   }
   case 78:if(!this.boostEmitter){program=119;boost=1;}break;
   case 79:if(this.boostEmitter){program=120;boost=-1;}break;
   case 11:program=129;break;
   case 12:if(options.activeMissiles()<3){program=130;boost=-1;}break;
   case 13:case 15:program=131;boost=-1;break;
   case 14:case 97:program=132;boost=-1;break;
   default:{
    const cue=launcherCommands.get(command);
    if(cue===undefined||!(argument>=124&&argument<=127||argument>=134&&argument<=137))
     throw Error(`Native 009F10 boss flight command ${command}/${argument} unavailable`);
    sound=cue;program=argument;
   }
  }
  const words=program===undefined?null:flightPrograms.get(program);
  if(words===undefined)throw Error('Native 02A300 class 9 action program unavailable');
  actor.stageFlags&=~1;body.flags&=~1;body.gravity=this.gravity;work.setInt16(190,command,true);
  if(words)this.flight={sequence:{words,pc:0,lastOpcode:0,delay:0,initialDelay:0,timers:new Float32Array(8),timerIndex:0,
   variables,propagateMotion:false},move,faceTarget:false,heading:work.getFloat32(176,true)};
  if(sound>=0)this.booster.sound(sound,[...model.position]);
  if(boost===1)this.startBooster(actor);
  if(boost===-1)this.stopBooster();
 }

 /** 038F60 → 02AA70 consumes the facing flag left by the previous action tick. */
 faceFlightTarget(clock:NativeWorldClock,target:NativePoolActor|null){
  const task=this.flight;
  if(!task?.faceTarget)return;
  const {actor}=this,model=actor.model,body=actor.physics,work=actor.workView;
  this.reflectionReceiver(actor);
  if(!model||!body)throw Error('Native 02AA70 flight actor released');
  const focus=target?.model?.position;
  if(!focus)throw Error('Native 02AA70 boss flight without a live facing target is unavailable');
  if(focus[0]!==model.position[0]||focus[1]!==model.position[1]){
   task.heading=nativeBearing([...model.position],[...focus]);work.setFloat32(176,task.heading,true);
  }
  const facing={heading:work.getFloat32(68,true),targetHeading:task.heading,turnRate:work.getFloat32(76,true)};
  const {heading}=nativeTurn(facing,{targetHeading:task.heading,normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:f(.06981317)});
  work.setFloat32(68,heading,true);model.heading=body.heading=heading;
 }

 /** 041C40 → 041C00 → 03D880 runs 02BFE0 before displacement and finishes
  * on either the sequence terminator or the authored move's step threshold. */
 advanceFlightAction(clock:NativeWorldClock,motion:NativeModelMotion){
  const task=this.flight;
  if(!task)return true;
  const {actor}=this,model=actor.model,body=actor.physics,channel=model?.channels[0];
  this.reflectionReceiver(actor);
  if(!model||!body||!channel)throw Error('Native 0270D0 flight actor released');
  const delta=clock.normalizedDelta;
  const finished=updateNativeAiSequence(task.sequence,{
   faceTarget:()=>{task.faceTarget=true;},
   motion:request=>{
    const accepted=requestNativeAiMotion({get modelFlags(){return model.flags;},set modelFlags(flags){model.flags=flags;},
     channels:[channel],hasClip:id=>motion.findClip(model,id)!==null,linked:[null,null]},request,semantic=>nativeEnemyMotionClip(9,semantic));
    if(!accepted)throw Error('Native 02BBB0 boss flight motion unavailable: '+request.semantic);
   },
   motionFlags:index=>{
    if(index!==0)throw Error('Native 02BFE0 class 9 channel unavailable');
    return channel.flags;
   },
   playCue:id=>this.booster!.sound(id,[...model.position]),
  },delta);
  if(!finished&&(!task.move||this.advanceFlightMove(task.move,delta)))return false;
  this.flight=undefined;
  return true;
 }

 private advanceFlightMove(move:FlightMove,delta:number){
  const {model,physics:body}=this.actor;
  const [x,y,z]=model!.position,[tx,ty,tz]=move.point;
  const dx=f(tx-x),dy=f(ty-y),dz=f(tz-z),distance=flightDistance(dx,dy,dz);
  const maximum=f(move.speed*delta),step=Math.min(maximum,f(f(move.speed*distance)*delta));
  if(step<f(.01))return false;
  const decay=f(move.blend*f(.9));
  move.blend=decay>=1?1:f(decay+f(.1));
  const distanceStep=f(step*move.blend),inv=distance>=f(.000001)?f(1/distance):0;
  model!.position[0]=body!.position[0]=f(x+f(f(dx*inv)*distanceStep));
  model!.position[1]=body!.position[1]=f(y+f(f(dy*inv)*distanceStep));
  model!.position[2]=body!.position[2]=f(z+f((inv?f(dz*inv):1)*distanceStep));
  return true;
 }

 /** 00E360/00E3A0 retire the current task before replacing or releasing it. */
 clearFlightAction(){this.flight=undefined;}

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
  if(booster.actor)this.boosterClip(booster.actor,1);
 }
 stopBooster(){
  const booster=this.booster,model=this.actor.model;
  if(!this.boostEmitter)return;
  this.boostEmitter.stop();this.boostEmitter=undefined;
  if(!booster?.current()||!model)return;
  booster.sound(NATIVE_BOSS2_BOOSTER_CUES[1],[...model.position]);
  if(booster.actor)this.boosterClip(booster.actor,2);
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
  if(!booster.actor)return;
  const channel=booster.actor.model!.channels[0]!;
  if(channel.clip===1&&(channel.flags&1))requestNativeActorMotion(booster.actor,0);
 }
 disposeBooster(){
  this.clearFlightAction();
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
