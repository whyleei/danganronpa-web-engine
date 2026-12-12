import {NativePoolActor} from './native-actor-pool.ts';import type {NativeGameState,NativeKotodamaReset,NativeSkillValues} from './native-game-state.ts';import type {NativePlayerStartupGlobals} from './native-player-state.ts';import type {NativeWorldClock} from './native-world-loop.ts';import type {NativeRandom} from './native-random.ts';import {nativeMaximumBattery,nativeMaximumHealth} from './native-health-hud.ts';
import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import {nativeMotionClipDurationFrames} from './native-motion.ts';
import {applyNativeCameraParameters,nativeDegreesToRadians} from './native-camera.ts';
import type {NativeMapCollision,NativeFloorSample} from './native-map-collision.ts';
import {requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';
import {applyNativeActorMotion,applyNativePlayerSurface} from './native-player-post-motion.ts';
import {nativeAccelerate,nativeAngleDifference,nativeBearing,nativeDecelerate,nativeLocomotionPostStep,nativeLocomotionStep,nativeTurn,nativeWrapAngle} from './player-controller.ts';
import {nativeActorContactMovement,nativeBodyMovementView,readNativeActorMovement,writeNativeActorMovement} from './native-body-movement.ts';
import type {NativeActorBody} from './native-actor-pool.ts';
import type {NativeCameraInput} from './native-camera-input.ts';
import {nativeAiAngleWithin,nativeEnemyTargetReachable} from './native-enemy-ai.ts';
import {nativeDirectedCameraController} from './native-scene-lifecycle.ts';
import type {NativePlayerShots} from './native-player-shots.ts';
import {nativeRectFacing,type NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeWorldActor,WorldPoint} from './native-world-state.ts';
import type {NativeUiSolidWork} from './native-ui-resource.ts';
import {NATIVE_SCISSOR_CHARGE_AURAS,type NativePlayerScissors} from './native-player-scissors.ts';
import {NATIVE_FORM_EFFECT,type NativePlayerFormChange} from './native-player-form-change.ts';
import type {NativePlayerFinisher} from './native-player-finisher.ts';
const f=Math.fround;
const weaponShortcutSlots=[0,3,4,2,6,1,7,5] as const;
const weaponShortcutMasks=[0x1000,0x3000,0x2000,0x6000,0x4000,0xc000,0x8000,0x9000] as const;
const weaponDirectionPriority=[7,1,5,3,0,4,6,2] as const;
export const NATIVE_PLAYER_HIT_EFFECT=9;
export const NATIVE_PLAYER_SHOCK_CUES=[787,73] as const;
export const NATIVE_TRAVERSAL_CUES=[2,743,879] as const;
export const NATIVE_RECT_CROSSING_CUES=[[2,794,795,879,881],[2,812,879]] as const;
// 05225F dispatches by the door's PCHR model ID.
const rectDoorCueRows:readonly (readonly [number,readonly number[]])[]=[
 [607,[396,397,416,429,436,559]], [608,[398,406,407,409,452,478,522,537]],
 [606,[399,421,435,456,558,573,574,575]], [1215,[425]], [662,[437,448,489,500,506,581]],
 [1222,[461]], [1219,[462,467,607,629,630,631]], [1037,[476,509,646]], [1212,[480]],
 [1228,[570]], [665,[628]], [1223,[647]], [1226,[648]], [1227,[655]], [1225,[664]], [1224,[686]],
];
const rectDoorCues=new Map(rectDoorCueRows.flatMap(([cue,models])=>models.map(id=>[id,cue] as const)));
export const NATIVE_RECT_DOOR_CUES=[...rectDoorCueRows.map(([cue])=>cue),796,1093];
export type NativePlayerUpdateOwners={
 actors:NativeActorLifecycle;
 motion:NativeModelMotion;
 collision:()=>NativeMapCollision|null;
 batterySkillRows?:()=>Uint8Array|undefined;
 skillValues?:()=>NativeSkillValues|undefined;
 playerForm?:Pick<NativePlayerFormChange<unknown>,'request'|'begin'|'beginArenaReturn'>;
 updateAlternateAura?:(actor:NativePoolActor,effect:number,replace:boolean)=>void;
 alternateGauge?:{gain:(charge:number)=>void;recharge:(progress:number,threshold:number,random:NativeRandom)=>void;drain?:(progress:number)=>void};
 scissors?:Pick<NativePlayerScissors<unknown>,'pressed'|'held'|'update'|'dodgePressed'|'dodge'|'advanceCharge'|'chargedAttack'|'releaseAction'|'releaseScriptEffects'|'maintainLock'|'requestLock'|'lockTarget'>;
 finisher?:Pick<NativePlayerFinisher,'request'|'update'|'cancel'>;
 playIdleVoice?:(id:number)=>void;
 playFootstep?:(id:number)=>void;
 playHitVoice?:(id:number)=>void;
 playShockLoop?:(id:number,position:[number,number,number])=>{stop:()=>void};
 playAlternateAim?:()=>{stop:()=>void};
 showHitImpact?:(position:[number,number,number])=>void;
 startBallResidue?:(actor:NativePoolActor)=>void;
 interruptWorldCamera?:()=>void;
 playFallCue?:(id:number,position:[number,number,number])=>void;
 requestGameOver?:(actor:NativePoolActor,withoutAttacker:boolean)=>void;
 prepareBigBangEndingChasers?:()=>void;
 startBigBangEnding?:()=>void;
 arenaInteraction?:(actor:NativePoolActor,clock:NativeWorldClock)=>'active'|'done'|'return-form';
 playAimCue?:(id:number)=>void;
 shots?:Pick<NativePlayerShots<unknown>,'validateEntry'|'fire'>;
 kotodama?:Pick<NativeKotodamaReset,'shotMotionRate'> & Partial<Pick<NativeKotodamaReset,'controlDuration'>>;
 controlledEnemy?:{start:(style:number)=>void;update:(elapsed:number,seconds:number,delta:number)=>void;stop:()=>void;release:()=>void};
 showShot?:(selection:number)=>void;
 endRapidShot?:()=>void;
 aimInput?:Pick<NativeCameraInput,'poll'|'rawType'>;
 aimSprintHeld?:()=>boolean;
 updateWeaponCounter?:(count:number,selection:number)=>void;
 readWeaponSelection?:()=>{shortcut:number;takeWheel:()=>number};
 previewWeaponSelection?:(selection:number)=>void;
 playWeaponSelectionCue?:(cue:number)=>void;
 weaponMenu?:{
  open:()=>void;animationFinished:()=>boolean;preview:(selection:number)=>void;
  close:(selection:number|null)=>void;pauseOneShot:()=>()=>void;
 };
 interactionPrompt?:(id:-1|0|1|3|5|6|9)=>void;
 traversal?:{
  placement:Pick<NativeActorPlacement,'place'|'heading'>;
  moveChasers:(active:boolean,door?:boolean)=>void;
  chaserDoor?:(target:NativePoolActor,heading:number)=>void;
  crossingChasers?:{
   pause:()=>void;
   follow:(position:[number,number,number],heading:number)=>void;
   finish:(firstChaserCrossed:boolean)=>void;
  };
  restoreCamera:(actor:NativePoolActor,heading:number)=>void;
  crossingChallenge?:(actor:NativePoolActor,over:boolean,clock:NativeWorldClock)=>boolean;
  doorCutIn?:{prepare:()=>void;pending:()=>boolean};
 };
 activateWorldCamera?:(actor:NativePoolActor,shortcut:boolean)=>void;
 activatePickup?:(player:NativePoolActor)=>void;
 secondaryInteractionPressed?:()=>boolean;
};
/** 0590C0 uses the player installed in the world and its existing channel/body.
 * Unsupported interactions and the remaining post-state tail stay explicit. */
export class NativePlayerUpdate{
 readonly trace:string[]=[];private g:NativePlayerStartupGlobals;private game:NativeGameState;private params:Uint8Array;private rng:NativeRandom;private states:ReadonlyMap<number,(actor:NativePoolActor)=>void>;
 private owners?:NativePlayerUpdateOwners;
 private pose?:NativeModelPose;
 private refreshRapidAim?:(player:NativePoolActor,clock:NativeWorldClock)=>void;
 private weaponMenu?:{actor:NativePoolActor;generation:number;paused:boolean;resumeOneShot?:()=>void};
 private shockSound?:{actor:NativePoolActor;generation:number;stop:()=>void};
 private alternateAimSound?:{actor:NativePoolActor;generation:number;stop:()=>void};
 private traversalTarget?:{player:NativePoolActor;playerGeneration:number;object:NativePoolActor;objectGeneration:number};
 private actorUse?:{player:NativePoolActor;playerGeneration:number;target:NativePoolActor;targetGeneration:number;activate:(player:NativePoolActor)=>void;save:boolean};
 private doorBackdropFrame:number|undefined;
 private readonly surfaceSample:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly knockdownFloor:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly movementViews=new WeakMap<NativeActorBody,ReturnType<typeof nativeBodyMovementView>>();
 constructor(g:NativePlayerStartupGlobals,game:NativeGameState,params:Uint8Array,rng:NativeRandom,states:ReadonlyMap<number,(actor:NativePoolActor)=>void>=new Map(),owners?:NativePlayerUpdateOwners){this.g=g;this.game=game;this.params=params;this.rng=rng;this.states=states;this.owners=owners;}
 /** 058B00 reloads the alternate attack meter only on the rising edge. */
 setAlternateChargeLock(enabled:boolean){
  if(!this.owners)throw Error('Native 058B00 player owner unavailable');
  const actor=this.owners.actors.players.player;
  if(!actor)return;
  if(!(actor instanceof NativePoolActor)||!this.owners.actors.owns(actor))throw Error('Native 058B00 stale player');
  const work=actor.workView,flags=work.getUint32(100,true),locked=!!(flags&0x40);
  if(enabled===locked)return;
  if(enabled){
   const g=this.g,params=new DataView(this.params.buffer,this.params.byteOffset,this.params.byteLength);
   const base=Number(params.getBigUint64(24,true)),grade=(g.readByte(0x7b93e0)<<24)>>24;
   const capacity=base+352+4*grade;
   if(grade<0||!Number.isSafeInteger(base)||base+102>params.byteLength||capacity+2>params.byteLength)
    throw Error('Native 058B00 alternate charge PARAMS unavailable');
   g.word(0x7b93da,params.getUint16(base+100,true));
   g.word(0x7b93d8,params.getUint16(capacity,true));
  }
  work.setUint32(100,enabled?flags|0x40:flags&~0x40,true);
 }
 /** 057400 runs on a confirmed alternate-form hit, including at full charge. */
 rechargeAlternateGauge(){
  const form=this.game.nativeBoot.playerModelId;
  if(form>=1&&form<=3)return;
  const g=this.g,hud=this.owners?.alternateGauge;
  if(!hud)throw Error('Native 057400 alternate gauge UI owner unavailable');
  const params=new DataView(this.params.buffer,this.params.byteOffset,this.params.byteLength);
  const base=Number(params.getBigUint64(24,true));
  const tier=(address:number)=>(g.readByte(address)<<24)>>24;
  const threshold=params.getInt32(base+100,true),maximum=params.getInt32(base+352+4*tier(0x7b93e0),true);
  let progress=(g.readWord(0x7b93da,true)+params.getInt16(base+380+4*tier(0x7b93e1),true))<<16>>16;
  g.word(0x7b93da,progress);
  if(progress>=threshold){
   let charge=g.readWord(0x7b93d8,true);
   if(charge<maximum){g.word(0x7b93d8,++charge);hud.gain(charge);progress=progress-threshold;}
   if(charge>=maximum)progress=threshold;
   g.word(0x7b93da,progress);
  }
  hud.recharge(g.readWord(0x7b93da,true),threshold,this.rng);
 }
 /** 059283–059482. The alternate form consumes the shared battery, not
  * the separate attack gauge at 7B93D8. State 19 freezes both battery paths. */
 advanceBattery(actor:NativePoolActor,clock:NativeWorldClock){
  if(actor.u16(36)===19)return;
  const g=this.g,form=this.game.nativeBoot.playerModelId;
  const hero=form>=1&&form<=3;
  if(hero&&g.readByte(0x7eaac4))return;
  const pv=new DataView(this.params.buffer,this.params.byteOffset,this.params.length),base=Number(pv.getBigUint64(24,true));
  const threshold=f(pv.getInt32(base+104,true));
  const capacity=()=>nativeMaximumBattery(this.params,this.game,this.owners?.batterySkillRows?.())<<16>>16;
  const amount=(offset:number)=>f(f(f(pv.getInt32(base+offset,true))/60)*f(clock.normalizedDelta));
  let charge=g.readWord(0x7b93d0,true),progress=g.readFloat(0x7b93d4);
  if(hero){
   const maximum=capacity();
   if(charge>=maximum){g.dword(0x7b93d4,0);return;}
   progress=f(progress+amount(124));
   if(progress>=threshold){g.word(0x7b93d0,++charge);progress=charge===maximum?0:f(progress-threshold);}
   g.float(0x7b93d4,progress);
   return;
  }
  const flags=g.readDword(0x7ebba0),refill=!!(g.readByte(0x7b9360)&4);
  if(!(flags&0x10000000)){
   if(refill&&!(flags&0xc00000)){
    charge=capacity();g.word(0x7b93d0,charge);progress=0;
   }else if(!refill&&!(flags&0x800000)){
    const level=(g.readByte(0x7b93e2)<<24)>>24;
    const offset=408+level*4;
    if(level<0||base+offset+4>pv.byteLength)throw Error('Native 059376 alternate battery tier unavailable');
    progress=f(progress-amount(offset));
   }
  }
  if(progress<=0){
   if(charge>0){g.word(0x7b93d0,--charge);progress=threshold;}
   else progress=0;
  }
  g.float(0x7b93d4,progress);
  const work=actor.workView,grace=work.getInt16(130,true);
  if(grace>0){
   work.setInt16(130,grace-clock.integerDelta,true);
   if(work.getInt16(130,true)<=0){work.setInt16(128,0,true);work.setInt16(130,0,true);}
  }
 }
 bindPose(pose:NativeModelPose){if(this.pose)throw Error('Native player pose already bound');this.pose=pose;}
 bindTraversal(owner:NonNullable<NativePlayerUpdateOwners['traversal']>){
  if(!this.owners||this.owners.traversal)throw Error('Native RECT00 traversal owner already bound or unavailable');
  this.owners.traversal=owner;
 }
 /** 05CD30/05D1D0/05D070 publish a candidate. AFE40 consumes bit 0x400 from the player update. */
 offerRectTraversal(selector:0|1|2,heading:number,variant:number,target:NativeWorldActor|undefined){
  const owners=this.owners,player=owners?.actors.players.player;
  if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native RECT00 traversal player unavailable');
  const work=player.workView,flags=work.getUint32(100,true);
  if(flags&0x400)return true;
  if(!nativeRectFacing(player,heading,this.g,selector!==0))return false;
  if(target&&(!(target instanceof NativePoolActor)||!owners!.actors.owns(target)))throw Error('Native RECT00 traversal object unavailable');
  this.traversalTarget=target instanceof NativePoolActor?{player,playerGeneration:player.allocationGeneration,
   object:target,objectGeneration:target.allocationGeneration}:undefined;
  const state=selector===0?3:selector===1?5:6;
  if(player.u16(36)!==state){
   if(!owners?.interactionPrompt)throw Error('Native 05D1D0/05D070 HUD owner unavailable');
   owners.interactionPrompt(state);
  }
  work.setUint32(100,(flags&0xff0e07ff)|(selector===0?0x800:selector===1?0x2000:0x4000),true);
  work.setUint16(114,variant,true);work.setInt16(116,heading,true);
  return false;
 }
 /** 05CBE0/05CA90 offer a crossing using the RECT heading, without a POST_OBJ. */
 offerRectCrossing(heading:number,variant:0|1){
  const owners=this.owners,player=owners?.actors.players.player;
  if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native RECT00 crossing player unavailable');
  const work=player.workView,flags=work.getUint32(100,true);
  if(flags&0x400||!nativeRectFacing(player,heading,this.g,false))return;
  if(player.u16(36)!==9){
   if(!owners?.interactionPrompt)throw Error('Native 05CBE0/05CA90 HUD owner unavailable');
   owners.interactionPrompt(variant===0?5:6);
  }
  this.traversalTarget=undefined;
  work.setUint32(100,(flags&0xff0e07ff)|(variant===0?0x8000:0x10000),true);
  work.setBigUint64(104,0n,true);
  work.setInt16(116,heading,true);
 }
 releaseRectTraversal(player:NativePoolActor){
  if(this.traversalTarget?.player===player)this.traversalTarget=undefined;
  this.doorBackdropFrame=undefined;
 }
 /** 05D470 offers a type-1 action. 05ECE0 consumes the same work bits on confirm. */
 offerActorUse(target:NativePoolActor,activate:(player:NativePoolActor)=>void,save=false){
  const owners=this.owners,player=owners?.actors.players.player,g=this.g;
  if(!owners||!(player instanceof NativePoolActor)||!player.model||!owners.actors.owns(target))return false;
  const work=player.workView,flags=work.getUint32(100,true),world=g.readDword(0x7ebba0);
  if(flags&0x400)return true;
  if(!(flags&0x100)||player.u16(36)===15||player.u16(36)===16)return false;
  if(((g.readWord(0x7b9364)-1)&0xffff)>2&&!(world&0x18800000)&&(g.readWord(0x80352c)&g.readWord(0x7b92f8)))return false;
  if(!owners.interactionPrompt)throw Error('Native05D470 interaction HUD owner unavailable');
  work.setUint32(100,save?(flags&~0xf1f800)|0x800000:(flags&0xff0e07ef)|0x400010,true);
  this.actorUse={player,playerGeneration:player.allocationGeneration,target,targetGeneration:target.allocationGeneration,activate,save};
  owners.interactionPrompt(save?9:0);
  return true;
 }
 releaseActorUse(actor:NativePoolActor){
  const use=this.actorUse;
  if(!use||use.target!==actor&&use.player!==actor)return;
  this.actorUse=undefined;
  if(use.player.allocationGeneration===use.playerGeneration)
   use.player.workView.setUint32(100,use.player.workView.getUint32(100,true)&(use.save?~0x800000:0xff9fffff),true);
 }
 releaseShockSound(actor:NativePoolActor){
  const sound=this.shockSound;
  if(sound?.actor!==actor||sound.generation!==actor.allocationGeneration)return;
  this.shockSound=undefined;
  sound.stop();
 }
 releaseAlternateAimSound(actor:NativePoolActor){
  const sound=this.alternateAimSound;
  if(sound?.actor!==actor||sound.generation!==actor.allocationGeneration)return;
  this.alternateAimSound=undefined;
  sound.stop();actor.workView.setInt32(248,-1,true);
 }
 bindRapidAim(refresh:(player:NativePoolActor,clock:NativeWorldClock)=>void){
  if(this.refreshRapidAim)throw Error('Native rapid aim already bound');
  this.refreshRapidAim=refresh;
 }
 get weaponMenuActive(){return this.weaponMenu!==undefined;}
 /** 058770 pumps 317DB0 on phase 5 even when the world simulation is paused. */
 advanceWeaponMenu(actor:NativePoolActor){
  const task=this.g.actionTasks?.task;
  if(!task?.count)return false;
  const menu=this.weaponMenu;
  if(!menu||menu.actor!==actor||menu.generation!==actor.allocationGeneration)
   throw Error('Native058770 stale or unbound player menu task');
  task.pump();
  return !!task.count;
 }
 releaseWeaponMenu(actor:NativePoolActor){
  const menu=this.weaponMenu;
  if(!menu||menu.actor!==actor||menu.generation!==actor.allocationGeneration)return;
  this.weaponMenu=undefined;
  if(menu.paused)this.g.word(0x802be8,this.g.readWord(0x802be8)&~2);
  menu.resumeOneShot?.();
 }
 /** 0589F0 installs the three 10C7E0 callbacks in reverse execution order. */
 private requestWeaponMenu(actor:NativePoolActor,owners:NativePlayerUpdateOwners){
  const g=this.g,flags=g.readDword(0x7ebba0),task=g.actionTasks?.task;
  if(flags&0xc00000||task?.count)return;
  const ui=owners.weaponMenu,play=owners.playWeaponSelectionCue;
  if(!task||!ui||!play)throw Error('Native0589F0 player menu task or UI owner unavailable');
  const menu={actor,generation:actor.allocationGeneration,paused:false,resumeOneShot:undefined as (()=>void)|undefined};
  this.weaponMenu=menu;
  task.push(phase=>{
   // 05DB00 waits for the label to finish, then publishes the weapon again.
   if(phase===1&&ui.animationFinished()){
    const weapon=actor.attachments[2];
    if(!weapon||!owners.actors.owns(weapon))throw Error('Native05DB00 weapon lease unavailable');
    weapon.word(1370,g.readWord(0x7b9372));
    task.pop();
   }else if(phase===2)this.releaseWeaponMenu(actor);
   return 0;
  });
  task.push(phase=>{
   if(phase!==1)return 0;
   const world=g.readDword(0x7ebba0),locked=!!(world&0x18800000);
   const selection=this.updateIdleWeaponSelection(actor,world,g.readDword(0x802c9c),owners,ui.preview);
   if(selection!==-1){
    g.word(0x7b9372,selection);
    actor.workView.setUint32(100,actor.workView.getUint32(100,true)&~0x20000000,true);
    ui.close(selection);play(2);task.pop();
   }else if((locked||!(g.readWord(0x80352c)&0xf000))&&
      (g.readWord(0x80352e)&(0x40|(locked?0:g.readWord(0x7b92e0))))){
    ui.close(null);play(4);task.pop();
   }
   actor.workView.setUint16(160,locked?0:g.readWord(0x80352c)&0xf000,true);
   return 0;
  });
  task.push(phase=>{
   if(phase===0){
    const paused=g.readWord(0x802be8);
    menu.paused=!(paused&2);
    g.word(0x802be8,paused|2);
    ui.open();
    actor.workView.setUint16(160,0,true);actor.workView.setUint16(162,0,true);
    menu.resumeOneShot=ui.pauseOneShot();
    g.byte(0x76727e,0);
   }else if(phase===1&&ui.animationFinished())task.pop();
   return 0;
  });
 }
 /** 03F850/03F860 and BC320 use the canonical actor list and native control bytes. */
 setScriptActorCallbacks(mask:number,paused:boolean){
  const actors=this.owners?.actors;
  if(!actors)throw Error('Native BC320 actor callback owner unavailable');
  this.g.byte(0x3173d0,Number(!paused));this.g.byte(0x2e27f0,Number(!paused));
  for(const actor of actors.ordered())if(actor.flags&mask)
   actor.stageFlags=paused?actor.stageFlags|0x10:actor.stageFlags&~0x10;
 }
 /** 09F570/13 uses 058C70 to enter state 12 and 0589D0 to release the lock. */
 setScriptControl(paused:boolean,updateActorStages=true){
  const {g,owners,pose}=this;
  if(!owners)throw Error('Native 7030/13 player owner unavailable');
  const {player,chasers}=owners.actors.players;
  if(paused&&player){
   if(!(player instanceof NativePoolActor)||!player.model?.channels[0]||!player.model.channels[1])
    throw Error('Native 058C70 player motion owner unavailable');
   const work=player.workView;
   if([184,192,200,208].some(at=>work.getBigUint64(at,true))||work.getUint32(224,true))
    throw Error('Native 058C70 live temporary actor or effect owner unavailable');
   const state=player.u16(36);
   if(state<11||state>14){
    if(!pose)throw Error('Native 107EF0 player pose owner unavailable');
    pose.setMotionChannel(player.model,4,0);
   }
  }
  if(updateActorStages)this.setScriptActorCallbacks(0x8015,paused);
  if(paused){
   if(!(player instanceof NativePoolActor))return;
   for(const channel of [0,1])if(player.model!.channels[channel]!.clip!==25)
    requestNativePlayerMotion(player,25,channel,false,false,owners.motion);
   player.word(38,player.u16(36));player.word(36,12);
   owners.scissors?.releaseScriptEffects(player);
  }
  for(const chaser of chasers)if(chaser instanceof NativePoolActor){
   const work=chaser.workView,flags=work.getUint32(112,true);
   work.setUint32(112,paused?flags|2:flags&~2,true);
   if(paused&&chaser.u16(36)===2){
    requestNativePlayerMotion(chaser,0,0,false,false,owners.motion);
    chaser.word(38,2);chaser.word(36,0);
   }
  }
  const flags=g.readDword(0x7ebba0);
  g.dword(0x7ebba0,paused?flags|0x8000000:flags&~0x8000000);
 }
 update(actor:NativePoolActor,clock:NativeWorldClock){const g=this.g,w=actor.workView;if(!actor.physics||!actor.model)throw Error('Native0590C0 common player body/model unavailable');if(g.readDword(0x7ebbc4)&1)actor.physics.flags=(actor.physics.flags&~4)|0x1000;else actor.physics.flags=(actor.physics.flags&~0x1000)|4;g.dword(0x2e4504,0);g.setAimingWeapon(null);if(g.aimingPointer?.model)g.aimingPointer.model.flags|=1;if(g.aimingActors[0]){for(const i of [0,2]){const m=g.aimingActors[i]?.model;if(!m)throw Error('Native035270 target model unavailable');m.parent=null;m.word(224,-1);m.flags|=1;}if(g.aimingActors[1]?.model)g.aimingActors[1].model.flags|=1;if(g.readDword(0x313cf4,true)>0)g.dword(0x313cf4,g.readDword(0x313cf4,true)-1);}const hero=this.game.nativeBoot.playerModelId>=1&&this.game.nativeBoot.playerModelId<=3;if(hero){const weapon=actor.attachments[2];if(!weapon)throw Error('Native059180 weapon actor unavailable');weapon.word(1370,g.readWord(0x7b9372));}w.setUint32(100,w.getUint32(100,true)&0xfffffaff,true);if(w.getBigUint64(136,true)&&actor.u16(36)!==17)throw Error('Native0590C0 interaction target owner unavailable');
  if(actor.u16(36)!==17){
   this.owners?.finisher?.cancel(actor);
   if(!hero)this.owners?.scissors?.maintainLock(actor);
  }
  this.advanceBattery(actor,clock);
  if(actor.stageFlags&1){actor.word(34,actor.i16(34)-clock.integerDelta);if(actor.i16(34)<=0)actor.stageFlags&=~1;}if(actor.stageFlags&0x20){w.setInt16(150,w.getInt16(150,true)-clock.integerDelta,true);if(w.getInt16(150,true)<=0)actor.stageFlags&=~0x20;}if(actor.u16(36)===2){w.setInt16(274,w.getInt16(274,true)-clock.integerDelta,true);if(w.getInt16(274,true)<=0)w.setInt16(274,0,true);}else w.setInt16(274,0,true);
  const stick=g.readFloat(0x80351c);if(g.readFloat(0x803520)<=100||stick<=f(-2.3561945)||stick>=f(-.78539819))g.word(0x317d9c,0);else if(g.readWord(0x317d9c,true)<100)g.word(0x317d9c,g.readWord(0x317d9c,true)+1);const blocked=!!(g.readDword(0x7ebba0)&0x18800000),held=g.readWord(0x317da0,true);if(held){if(blocked||!(g.readWord(0x80352c)&g.readWord(0x7b92cc)))g.word(0x317da0,0);else if(held<100)g.word(0x317da0,held+1);}else if(!blocked)g.word(0x317da0,Number(!!(g.readWord(0x7b92cc)&g.readWord(0x80352e))));
  const state=actor.i16(36);if(w.getInt16(118,true)!==state){w.setInt16(112,0,true);w.setInt32(96,0,true);w.setInt32(92,0,true);for(const a of [actor,...actor.attachments.slice(0,2)])if(a){const c=a.model?.channels[0];if(!c)throw Error('Native022E20 primary channel unavailable');c.speed=32;}for(const at of [184,192,200])if(w.getBigUint64(at,true))throw Error('Native059640 transition actor owner unavailable');if(w.getInt16(118,true)===14&&state===1&&g.readWord(0x7b9372)===1){if(!this.owners?.endRapidShot)throw Error('NativeC18B0 transition HUD unavailable');this.owners.endRapidShot();}w.setInt16(272,this.rng.inclusive(0,2),true);}w.setInt16(118,state,true);this.trace.push('0596AD-movement-dispatch');this.dispatch(actor,state,hero,clock);
 }
 private dispatch(actor:NativePoolActor,state:number,hero:boolean,clock:NativeWorldClock){
  if(state!==15&&state!==16&&state!==18)this.owners?.scissors?.releaseAction(actor);
  const handler=this.states.get(state);
  if(handler)handler(actor);
  else if(state===0)this.idle(actor,hero,clock.integerDelta);
  else if(state===1){
   if(this.owners&&this.owners.actors.players.selectedController!==-1)this.releaseEnemyControl(actor);
   this.damageReaction(actor,hero,clock.integerDelta);
  }
  else if(state===2)this.walk(actor,hero,clock);
  else if(state===3)this.rectDoor(actor,hero);
  else if(state>=5&&state<=8)this.rectTraversal(actor,state,hero,clock);
  else if(state===9||state===10)this.rectCrossing(actor,state,clock);
  else if(state===11)this.readyAim(actor,clock);
  else if(state===12)this.holdAim(actor,clock);
  else if(state===13)this.lowerAim(actor,clock);
  else if(state===14)this.fireAim(actor,clock);
  else if(state===15&&!hero&&this.owners?.scissors&&this.pose)this.owners.scissors.update(actor,this.pose,clock);
  else if(state===16&&!hero&&this.owners?.scissors&&this.pose)this.owners.scissors.chargedAttack(actor,this.pose,clock);
  else if(state===17&&!hero&&this.owners?.finisher)this.owners.finisher.update(actor);
  else if(state===18&&!hero&&this.owners?.scissors)this.owners.scissors.dodge(actor,clock);
  else if(state===19&&this.owners?.playerForm)this.owners.playerForm.begin(actor);
  else if(state===22)this.updateEnemyControl(actor,clock);
  else if(state===23)this.updateArenaInteraction(actor,clock);
  else if(state===24)this.updateBigBangEnding(actor);
  else if(state===25)this.updateBigBangCounterRecovery(actor);
  else throw Error('Native0596B9 player movement state unavailable: '+state);
  const owners=this.owners;
  if(!owners)throw Error('Native024DA0 common motion/surface owner unavailable');
  if(!hero&&[0,2,15,16,18].includes(state)&&this.g.readDword(0x2e4504)===1&&owners.scissors?.lockTarget(actor))this.g.dword(0x2e4504,14);
  this.postMotion(actor,clock,owners);
  const movementState=actor.u16(36);
  const layer=((movementState-3)&65535)<=11;
  for(const part of [actor,...actor.attachments]){
   if(!part)continue;
   if(!part.model)throw Error('Native023B10 attachment model unavailable');
   part.model.flags=layer?part.model.flags|0x40:part.model.flags&~0x40;
  }
  this.trace.push('0590C0/023B10-model-flags');
  const form=this.game.nativeBoot.playerModelId;
  this.finishUpdate(actor,movementState,form>=1&&form<=3,owners,clock);
 }
 /** 060BA0 installs 059E70 on the same actor for the side-view traversal. */
 updateSideTraversal(actor:NativePoolActor,clock:NativeWorldClock){
  const g=this.g,owners=this.owners,{model,physics:body,workView:work}=actor,channel=model?.channels[0];
  if(!owners||!model||!body||!channel||owners.actors.players.player!==actor||!owners.actors.owns(actor))
   throw Error('Native 059E70 common side-view player unavailable');
  const rawAngle=g.readFloat(0x80351c),angle=rawAngle<0?f(rawAngle+f(2*Math.PI)):rawAngle;
  const right=angle<=f(Math.PI/4)||angle>=f(7*Math.PI/4);
  const left=angle>=f(3*Math.PI/4)&&angle<=f(5*Math.PI/4);
  if(g.readDword(0x7ebba0)&0x18800000||g.readFloat(0x803520)<=0||(!right&&!left)){
   if(channel.clip!==1){
    const flags=work.getUint32(100,true),immediate=!!(flags&0x80000000);
    requestNativePlayerMotion(actor,1,0,false,immediate,owners.motion);
    if(immediate)work.setUint32(100,flags&0x7fffffff,true);
   }
  }else{
   const direction=nativeWrapAngle(f(f(g.readFloat(0x2e4408)+(left?f(Math.PI):0))-f(Math.PI/2)));
   const difference=nativeAngleDifference(model.heading,f(Math.atan2(f(Math.sin(direction))*10,0)));
   if(Math.abs(difference)>f(Math.PI/1800)){
    const maximum=f(g.readFloat(0x802ca4)*f(.34906587));
    model.heading=nativeWrapAngle(f(model.heading+Math.max(-maximum,Math.min(maximum,difference))));
    return;
   }
   const held=!!(g.readWord(0x80352c)&g.readWord(0x7b92cc)),timer=work.getInt16(274,true);
   const running=held||timer!==0,clip=running?15:7;
   work.setInt16(274,held?480:Math.max(0,(timer-clock.integerDelta)<<16>>16),true);
   if(channel.clip!==clip)requestNativePlayerMotion(actor,clip,0,false,true,owners.motion);
   const movement=readNativeActorMovement(work);
   let vectors=this.movementViews.get(body);
   if(!vectors){vectors=nativeBodyMovementView(body);this.movementViews.set(body,vectors);}
   nativeAccelerate(movement,vectors,{running,movementAngle:model.heading,facingAngle:model.heading,
    analogScale:1,speedMultiplier:1,normalizedDelta:clock.normalizedDelta});
   writeNativeActorMovement(work,movement);
   body.pendingMovement[0]=0;
  }
  this.postMotion(actor,clock,owners);
  this.playMotionFootsteps(actor,owners);
 }
 /** 05A120 is installed by 060BD0 on the existing state-1 player. */
 updateScriptedPursuit(actor:NativePoolActor,clock:NativeWorldClock){
  const owners=this.owners,{model,physics:body,workView:work}=actor,channel=model?.channels[0],g=this.g;
  if(!owners||!model||!body||!channel||owners.actors.players.player!==actor||!owners.actors.owns(actor))
   throw Error('Native05A120 common scripted player unavailable');
  g.dword(0x2e4504,1);
  if(this.game.work[34]===2){
   const remaining=(work.getInt32(92,true)-clock.integerDelta)|0;
   work.setInt32(92,remaining,true);
   if(remaining<=0){g.dword(0x2e4490,1053609165);this.game.work[34]=3;}
  }
  const controls=this.game.work[34]>=3,magnitude=g.readFloat(0x803520);
  let clip=0;
  if(controls){
   let timer=Math.max(0,(work.getInt16(274,true)-clock.integerDelta)<<16>>16);
   if(!(g.readDword(0x7ebba0)&0x18800000)&&magnitude!==0){
    if(g.readWord(0x80352c)&g.readWord(0x7b92cc))timer=480;
    clip=timer?5:2;
   }
   work.setInt16(274,timer,true);
  }
  if(channel.clip!==clip)requestNativePlayerMotion(actor,clip,0,false,false,owners.motion);
  if(clip){
   const movement=readNativeActorMovement(work);
   let vectors=this.movementViews.get(body);
   if(!vectors){vectors=nativeBodyMovementView(body);this.movementViews.set(body,vectors);}
   const target=nativeWrapAngle(f(nativeWrapAngle(f(g.readFloat(0x2e4408)-f(Math.PI/2)))+g.readFloat(0x80351c)));
   const {heading}=nativeTurn(movement,{targetHeading:target,normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:f(.06981316953897476)});
   body.heading=model.heading=heading;
   nativeAccelerate(movement,vectors,{running:clip===5,movementAngle:heading,facingAngle:heading,analogScale:f(magnitude/128),
    speedMultiplier:1,normalizedDelta:clock.normalizedDelta});
   writeNativeActorMovement(work,movement);
  }
  this.postMotion(actor,clock,owners);
  this.updateHudCounter(g.readWord(0x7b9372),owners);
  this.playMotionFootsteps(actor,owners);
 }
 private postMotion(actor:NativePoolActor,clock:NativeWorldClock,owners:NativePlayerUpdateOwners){
  this.trace.push('024DA0/BC7A0-motion');
  applyNativeActorMotion(actor,clock.floatingDelta);
  applyNativePlayerSurface(actor,this.g,owners.collision(),this.surfaceSample,clock.integerDelta);
  this.trace.push('024DA0/023060-surface');
 }
 private updateHudCounter(selection:number,owners:NativePlayerUpdateOwners){
  if(!owners.updateWeaponCounter)throw Error('NativeBF5C0 weapon counter owner unavailable');
  if(selection>=this.game.stock.length)throw Error('NativeBF5C0 weapon selection outside stock');
  owners.updateWeaponCounter(this.game.work[22]&4?-2:this.game.stock[selection],selection);
 }
 private playMotionFootsteps(actor:NativePoolActor,owners:NativePlayerUpdateOwners){
  const channel=actor.model?.channels[0];
  if(!channel)throw Error('Native05EEB0 primary channel unavailable');
  if(!(channel.flags&4)||!(channel.commands&0x500))return;
  const collision=owners.collision();
  if(!collision||!owners.playFootstep)throw Error('Native05EEB0 surface or footstep audio owner unavailable');
  const sample=this.surfaceSample,surface=sample.height<collision.noFloor?sample.mask>>>28:-1;
  const variant=surface===6||surface===10?2:[3,5,8].includes(surface)?1:0;
  if(channel.commands&0x100)owners.playFootstep(75+variant);
  if(channel.commands&0x400)owners.playFootstep(78+variant);
 }
 /** 058B90 hands camera and UI to the player and publishes state 22. */
 beginEnemyControl(style:number){
  const actor=this.owners?.actors.players.player,control=this.owners?.controlledEnemy;
  if(!(actor instanceof NativePoolActor)||!control||!this.owners?.kotodama?.controlDuration||!this.owners.playAimCue)
   throw Error('Native058B90 player control owner unavailable');
  if(actor.u16(36)===1)throw Error('Native058B90 control entry during a player hit unavailable');
  const tasks=this.g.actionTasks?.task,menu=this.weaponMenu;
  if(tasks?.count&&(!menu||menu.actor!==actor||menu.generation!==actor.allocationGeneration||!this.owners.weaponMenu))
   throw Error('Native058B90 player action task owner unavailable');
  applyNativeCameraParameters(this.g,this.params,167); // Supported enemy styles use the ordinary control camera.
  actor.word(38,actor.u16(36));actor.word(36,22);
  if(tasks?.count){
   tasks.reset();
   if(this.g.readWord(0x802be8)&2){
    this.owners.weaponMenu!.close(null);
    this.g.word(0x802be8,this.g.readWord(0x802be8)&~2);
   }
   this.releaseWeaponMenu(actor);
  }
  control.start(style);
 }
 releaseEnemyControl(actor:NativePoolActor){
  const control=this.owners?.controlledEnemy;
  if(!control||!this.owners?.playAimCue)throw Error('Native0419C0 player control owner unavailable');
  control.release();
  applyNativeCameraParameters(this.g,this.params,actor.characterId===1?120:134);
  control.stop();
  this.owners.playAimCue(34);
 }
 /** 056EE0 initializes the timer in the clip-150 branch missing from Hex-Rays. */
 private updateEnemyControl(actor:NativePoolActor,clock:NativeWorldClock){
  const owners=this.owners,control=owners?.controlledEnemy,model=actor.model!,work=actor.workView,g=this.g;
  if(!owners||!control||!this.pose||!owners.playAimCue||!owners.kotodama?.controlDuration)
   throw Error('Native056EE0 player control update unavailable');
  if(model.channels[0]?.clip!==150){
   if(!owners.motion.findClip(model,150))throw Error('Native056F39 control clip unavailable');
   this.pose.clearJointTimer(model,3);this.pose.setMotionChannel(model,4,0);
   requestNativeActorMotion(actor,1,1);
   requestNativePlayerMotion(actor,150,0,false,false,owners.motion);
   work.setInt32(92,0,true);work.setInt32(96,owners.kotodama.controlDuration(this.game),true);
   owners.playAimCue(33);
  }
  const elapsed=work.getInt32(92,true),seconds=work.getInt32(96,true);
  const cancel=!(g.readDword(0x7ebba0)&0x18800000)&&!!(g.readWord(0x80352e)&g.readWord(0x7b92ec));
  if(!cancel&&owners.actors.players.selectedController!==-1&&elapsed<1920*seconds){
   const next=elapsed+clock.integerDelta;
   work.setInt32(92,next,true);control.update(next,seconds,clock.integerDelta);
  }else{
   this.releaseEnemyControl(actor);
   actor.word(38,actor.u16(36));actor.word(36,0);
  }
  g.dword(0x2e4504,1);
 }

 /** 057060 polls the arena callback until it returns ownership to the player. */
 private updateArenaInteraction(actor:NativePoolActor,clock:NativeWorldClock){
  const owners=this.owners;
  if(!owners?.arenaInteraction)throw Error('Native 057060 arena callback owner unavailable');
  const result=owners.arenaInteraction(actor,clock);
  if(result==='active')return;
  if(result==='return-form'){
   if(!owners.playerForm)throw Error('Native 057CA0 form owner unavailable');
   owners.playerForm.beginArenaReturn(actor);
  }else {actor.word(38,23);actor.word(36,0);}
 }

 /** 0570A0 enters the shared defeated-boss motion before requesting task 22. */
 private updateBigBangEnding(actor:NativePoolActor){
  const model=actor.model!,owners=this.owners,pose=this.pose;
  this.g.dword(0x2e4504,1);
  actor.stageFlags=(actor.stageFlags&~8)|1;
  if(model.channels[0]?.clip!==170){
   if(!owners||!pose||!owners.prepareBigBangEndingChasers)throw Error('Native 0570A0 ending motion owner unavailable');
   pose.clearJointTimer(model,3);pose.setMotionChannel(model,4,0);
   requestNativeActorMotion(actor,1,1);
   requestNativePlayerMotion(actor,170,0,true,true,owners.motion);
   actor.workView.setInt32(128,0,true);
   owners.prepareBigBangEndingChasers();
  }
  if((model.channels[0]!.flags&1)&&(this.g.readDword(0x7ebbc4)&4)){
   if(!owners?.startBigBangEnding)throw Error('Native 04B7D0 EVENT1164 ending task unavailable');
   owners.startBigBangEnding();
  }
 }

 /** 057170 holds the player through the counter's one-cycle recovery clip. */
 private updateBigBangCounterRecovery(actor:NativePoolActor){
  const channel=actor.model!.channels[0],owners=this.owners;
  if(!channel||!owners)throw Error('Native 057170 counter recovery motion owner unavailable');
  actor.stageFlags=(actor.stageFlags&0xfff6)|1;
  this.g.dword(0x2e4504,14);
  if(channel.clip!==112){
   if(!owners.motion.findClip(actor.model!,112))throw Error('Native 057170 counter recovery clip unavailable');
   requestNativePlayerMotion(actor,112,0,true,false,owners.motion);
   actor.workView.setInt32(128,0,true);
  }
  if(channel.flags&1){actor.word(38,25);actor.word(36,0);}
 }

 /** 0526C0 / 052AD0 and 052EE0 / 053180 use the existing pose and body. */
 private rectTraversal(actor:NativePoolActor,state:number,hero:boolean,clock:NativeWorldClock){
  const owners=this.owners,traversal=owners?.traversal,g=this.g,model=actor.model!,body=actor.physics!,work=actor.workView;
  const pose=this.pose,channel=model.channels[0];
  if(!hero||!owners||!traversal||!pose||!channel)throw Error('Native RECT00 movement owner unavailable');
  const held=state>=7,left=state===5||state===7,clip=left?(held?41:40):(held?44:43),phase=work.getInt16(112,true);
  actor.stageFlags|=1;body.flags|=0x2000;
  g.dword(0x2e4504,held?0:1);
  const angle=nativeDegreesToRadians(work.getInt16(116,true)),heading=nativeWrapAngle(nativeDegreesToRadians(work.getInt16(116,true)+180));
  if(phase===0){
   const object=this.requireTraversalObject(actor),[x,y]=object.model!.position;
   body.flags|=0x80;
   traversal.placement.heading(actor,heading);
   traversal.placement.place(actor,[f(x+f(f(Math.cos(angle))*f(.6))),f(y+f(f(Math.sin(angle))*f(.6))),model.position[2]],0);
   traversal.moveChasers(true);
   work.setInt16(112,1,true);
   if(held)g.dword(0x2e4504,6);
  }else if(phase===1){
   if(channel.clip!==clip){
    if(!owners.motion.findClip(model,clip))throw Error('Native RECT00 traversal motion unavailable: '+clip);
    requestNativePlayerMotion(actor,clip,0,true,false,owners.motion);
    if(held)actor.word(34,1920);
   }else if(held&&actor.i16(34)<=0)work.setUint32(100,work.getUint32(100,true)|0x400,true);
   this.applyTraversalWeaponMarker(actor);
   if(!held){
    if(channel.flags&1){
     body.flags&=~0x2080;
     const exit=new Float32Array(3);
     pose.evaluate(model,clock);pose.bonePosition(model,0,exit,0);
     traversal.placement.place(actor,[exit[0],exit[1],exit[2]],2);
     traversal.placement.heading(actor,heading);
     actor.stageFlags&=~1;actor.word(38,state);actor.word(36,0);
     requestNativePlayerMotion(actor,1,0,true,false,owners.motion);
     traversal.restoreCamera(actor,heading);traversal.moveChasers(false);this.releaseRectTraversal(actor);
    }else g.dword(0x2e4504,left?6:7);
   }
  }else throw Error('Native RECT00 traversal phase unavailable: '+phase);
  if(!held)work.setUint32(100,work.getUint32(100,true)|0x400,true);
  if((channel.flags&4)&&(channel.commands&0x800)){
   if(!owners.playFallCue)throw Error('Native BD420 traversal cue owner unavailable');
   owners.playFallCue(743,[...model.position]);
  }
 }

 private applyTraversalWeaponMarker(actor:NativePoolActor){
  const model=actor.model!,channel=model.channels[0]!;
  if(!(channel.flags&4)||!(channel.commands&0x6000000))return;
  const weapon=actor.attachments[2]?.model;
  if(!weapon)throw Error('Native BCAC0 traversal weapon unavailable');
  weapon.parent=model;weapon.word(224,actor.workView.getInt16(channel.commands&0x2000000?36:120,true));weapon.position.fill(0);
 }

 /** 053420 / 053AF0 approach a collision boundary before playing the crossing clip. */
 private rectCrossing(actor:NativePoolActor,state:9|10,clock:NativeWorldClock){
  const {owners,pose,g}=this,model=actor.model!,body=actor.physics!,work=actor.workView;
  const traversal=owners?.traversal,chasers=traversal?.crossingChasers,channel=model.channels[0];
  if(!owners||!traversal||!chasers||!pose||!channel)throw Error('Native 053420/053AF0 crossing owner unavailable');
  const hero=((g.readWord(0x7b9364)-1)&65535)<=2;
  const over=state===9,phase=work.getInt16(112,true),degrees=work.getInt16(116,true);
  const angle=nativeDegreesToRadians(degrees),heading=nativeWrapAngle(nativeDegreesToRadians(degrees+180));
  const offset=(distance:number):[number,number,number]=>[f(model.position[0]+f(f(Math.cos(angle))*f(distance))),
   f(model.position[1]+f(f(Math.sin(angle))*f(distance))),model.position[2]];
  if(phase<0||phase>(over?3:2))throw Error('Native RECT00 crossing phase unavailable: '+phase);
  const crossingClip=over?55:36;
  if(phase===0&&!owners.motion.findClip(model,crossingClip))throw Error('Native RECT00 crossing clip unavailable: '+crossingClip);
  const finish=phase===(over?3:2)&&channel.clip===crossingClip&&!!(channel.flags&1);
  const challenge=!!(g.readDword(0x7ebba0)&0x1000);
  if(finish&&challenge&&!traversal.crossingChallenge)throw Error('Native 08F890 challenge crossing callback unavailable');
  actor.stageFlags|=1;body.flags|=0x2000;
  for(const chaser of owners.actors.players.chasers)if(chaser instanceof NativePoolActor&&chaser.physics)chaser.physics.flags|=0x2000;
  g.dword(0x2e4504,1);
  if(phase===0||(phase===1&&!(body.contactFlags&0x204))){
   traversal.placement.heading(actor,heading);
   const movement=readNativeActorMovement(work);
   let vectors=this.movementViews.get(body);
   if(!vectors){vectors=nativeBodyMovementView(body);this.movementViews.set(body,vectors);}
   nativeAccelerate(movement,vectors,{running:false,movementAngle:heading,facingAngle:heading,
    analogScale:1,speedMultiplier:1,normalizedDelta:clock.normalizedDelta});
   writeNativeActorMovement(work,movement);
   if(channel.clip!==7)requestNativePlayerMotion(actor,7,0,false,false,owners.motion);
   if(phase===0){chasers.pause();actor.stageFlags|=0x40;work.setInt16(112,1,true);}
  }else if(phase===1){
   if(!over){
    body.flags|=0x80;
    traversal.placement.heading(actor,heading);
    requestNativePlayerMotion(actor,crossingClip,0,true,false,owners.motion);
   }
   work.setInt16(112,2,true);
  }else if(over&&phase===2){
   body.flags|=0x80;
   chasers.follow(offset(.05),degrees);
   traversal.placement.place(actor,offset(hero?1.05:.05),2);
   traversal.placement.heading(actor,heading);
   work.setInt16(112,3,true);
  }
  if(over&&work.getInt16(112,true)===3){
   if(channel.clip!==crossingClip)requestNativePlayerMotion(actor,crossingClip,0,true,false,owners.motion);
   if(hero)this.applyTraversalWeaponMarker(actor);
  }
  if(finish){
   const exit=new Float32Array(3);
   pose.evaluate(model,clock);pose.bonePosition(model,0,exit,0);
   if(!over&&hero){
    exit[0]=f(exit[0]+f(f(Math.cos(model.heading))*f(1.2)));
    exit[1]=f(exit[1]+f(f(Math.sin(model.heading))*f(1.2)));
   }
   traversal.placement.place(actor,[exit[0],exit[1],exit[2]],2);
   body.flags&=~0x2080;
   for(const chaser of owners.actors.players.chasers)if(chaser instanceof NativePoolActor&&chaser.physics)chaser.physics.flags&=~0x2000;
   actor.stageFlags&=~0x41;actor.word(38,state);actor.word(36,0);
   requestNativePlayerMotion(actor,1,0,false,true,owners.motion);
   if(!challenge||traversal.crossingChallenge!(actor,over,clock))traversal.restoreCamera(actor,actor.model!.heading);
   chasers.finish(over);
  }else if(over?work.getInt16(112,true)===3:work.getInt16(112,true)===2)g.dword(0x2e4504,over?8:9);
  work.setUint32(100,work.getUint32(100,true)|0x400,true);
  this.postWalk(actor,owners);
  const markers=actor.model?.channels[0];
  if(markers&&(markers.flags&4)){
   const primary=((g.readWord(0x7b9364)-1)&65535)<=2;
   const first=over?(primary?794:881):(primary?812:879);
   if(markers.commands&0x1000)owners.playWeaponSelectionCue?.(first);
   if(over&&(markers.commands&0x2000))owners.playWeaponSelectionCue?.(primary?795:879);
  }
 }

 /** 051DF0 owns the action until the motion marker authorizes the LIN block. */
 private rectDoor(actor:NativePoolActor,hero:boolean){
  const {owners,g}=this,work=actor.workView,cameraBody=g.cameraBody,model=actor.model!,channel=model.channels[0];
  const traversal=owners?.traversal,variant=work.getUint16(114,true);
  if(!hero||!owners?.playWeaponSelectionCue||!traversal||!cameraBody||!channel)throw Error('Native 051DF0 door owner unavailable');
  const phase=work.getInt16(112,true),cutIn=this.doorFlag(475);
  if(phase<0||phase>2)throw Error('Native 051DF0 door phase unavailable: '+phase);
  const door=this.requireTraversalObject(actor),doorModel=door.model!;
  const heading=work.getInt16(116,true),angle=nativeDegreesToRadians(heading);
  const difference=nativeAngleDifference(doorModel.heading,angle),quarter=nativeDegreesToRadians(90);
  const flip=Math.abs(difference)>=quarter;
  const clip=variant===0?46:variant===3?56:47,doorClip=variant===3?5:variant===0&&flip?3:1;
  actor.stageFlags|=1;actor.physics!.ignoreMask&=~0x8000000;cameraBody.ignoreMask&=~0x8000000;
  if(phase===0){
   if(cutIn){
    if(!traversal.doorCutIn)throw Error('Native A5580 door cut-in owner unavailable');
    traversal.doorCutIn.prepare();
   }
   work.setInt16(112,1,true);
  }
  if(phase<2){
   if(cutIn&&traversal.doorCutIn?.pending())return;
   traversal.moveChasers(true,true);
   if(variant===3&&owners.actors.players.chasers[0]){
    if(!traversal.chaserDoor)throw Error('Native 064800 chaser door action unavailable');
    traversal.chaserDoor(door,heading);
   }
   const [x,y,z]=doorModel.position,cos=f(Math.cos(doorModel.heading)),sin=f(Math.sin(doorModel.heading));
   const bias=variant===0?f(.4):f(.5),distance=flip?-bias:bias;
   const lateral=variant===0?f(-.5):0;
   const position:[number,number,number]=variant===3?[x,y,z]:[f(f(x+f(-sin*lateral))+f(cos*distance)),f(f(y+f(cos*lateral))+f(sin*distance)),z];
   traversal.placement.heading(actor,nativeWrapAngle(nativeDegreesToRadians(heading+180)));
   traversal.placement.place(actor,position,2);
   work.setInt16(112,2,true);
   g.dword(0x7ebba0,(g.readDword(0x7ebba0)&~0x1800)|0x8000000);
  }
  if(channel.clip!==46&&channel.clip!==47&&channel.clip!==56){
   if(!owners.motion.findClip(model,clip))throw Error('Native 051DF0 player door motion unavailable: '+clip);
   requestNativePlayerMotion(actor,clip,0,true,false,owners.motion);
   if(owners.motion.findClip(doorModel,doorClip)){
    requestNativeActorMotion(door,doorClip);
    if(!doorModel.channels[0])throw Error('Native 052256 door motion channel unavailable');
    doorModel.channels[0].flags|=0x20;
    const cue=rectDoorCues.get(door.id);
    if(cue)owners.playWeaponSelectionCue(cue);
   }
  }
  if(channel.flags&4){
   if(channel.commands&0x1000000)work.setUint32(100,work.getUint32(100,true)|0x400,true);
   if(channel.clip===56&&channel.commands&0x1000)owners.playWeaponSelectionCue(796);
   if(channel.clip===56&&channel.commands&0x2000)owners.playWeaponSelectionCue(1093);
  }
  this.applyTraversalWeaponMarker(actor);
  this.doorBackdropFrame=cutIn&&this.doorFlag(476)?g.readDword(0x802c90):undefined;
  g.dword(0x2e4504,5);
 }

 private doorFlag(flag:number){return !!(this.game.flags[flag>>>5]&(1<<(flag&31)));}
 /** 052442 → 11FA90 submits a black full-screen quad after the I/O wait. */
 doorTransitionWork():NativeUiSolidWork[]{
  if(this.doorBackdropFrame!==this.g.readDword(0x802c90))return [];
  // This command is queued by the actor before the later display pass.
  return [{texture:null,bucket:4105,order:0xffff,positions:[0,0,960,0,0,544,960,544],
   uvs:[0,0,0,0,0,0,0,0],color:[0,0,0,1]}];
 }

 private requireTraversalObject(player:NativePoolActor){
  const target=this.traversalTarget;
  if(!target||target.player!==player||target.playerGeneration!==player.allocationGeneration||
   target.objectGeneration!==target.object.allocationGeneration||!this.owners?.actors.owns(target.object)||!target.object.model)
   throw Error('Native RECT00 traversal target missing or stale');
  return target.object;
 }

 /** 050220 ordinary hit and grounded knockdown. Phase 5 reads the same
  * save-backed HP throughout the reaction. */
 private damageReaction(actor:NativePoolActor,hero:boolean,delta:number){
  const owners=this.owners,model=actor.model,pose=this.pose,work=actor.workView,body=actor.physics,g=this.g;
  const channel=model?.channels[0],type=actor.u16(1370);
  const capture=type===11;
  if((!hero&&!capture)||![7,8,9,11,13,18].includes(type)||!owners?.playHitVoice||!model||!pose||!channel||!body)
   throw Error('Native050220 player damage reaction owner unavailable');
  g.dword(0x2e4504,1);
  actor.stageFlags=(actor.stageFlags&0xfff6)|1;
  const phase=work.getInt16(112,true);
  if(type===9){this.shockReaction(actor,phase,delta,owners,pose);return;}
  const publishCamera=(mode:11|12,elapsed:number,total:number)=>{
   g.dword(0x2e4504,mode);g.dword(0x2e4510,elapsed);g.dword(0x2e4514,total);
  };
  const recover=()=>{
   actor.word(34,960);actor.word(38,1);actor.word(36,0);actor.hitSource=null;
  };
  if(phase===1){
   if(capture&&channel.clip===181&&(channel.flags&4)&&(channel.commands&0x40000000))
    this.applyCaptureDamage(hero,1,work,owners);
   if(channel.commands&0x02000000)work.setUint32(100,work.getUint32(100,true)|0x80,true);
   if(work.getUint32(100,true)&0x80){
    const map=owners.collision(),[x,y,z]=model.position;
    if(!map)throw Error('Native050220/0FB610 active map collision unavailable');
    let mask=0;
    for(const [sideX,sideY] of [[1,1],[-1,-1],[1,-1],[-1,1]])
     mask|=map.sampleFloor(f(x+sideX*body.halfX),f(y+sideY*body.halfY),f(z+.5),0,true,this.knockdownFloor).mask;
    if(mask&0x1000000){
     if(!owners.playFallCue||!owners.motion.findClip(model,38))
      throw Error('Native050220 falling knockdown motion or sound unavailable');
     const hitClip=channel.clip;
     requestNativePlayerMotion(actor,38,0,false,false,owners.motion);
     body.flags|=0x80;
     body.groundHeight=f(body.groundHeight-20);
     work.setInt16(112,4,true);
     owners.playFallCue(74,[...model.position]);owners.playFallCue(809,[...model.position]);
     if(hitClip===82||hitClip===83){
      const elapsed=work.getInt32(92,true),total=work.getInt32(96,true);
      publishCamera(11,elapsed,total);
      work.setInt32(92,Math.min(elapsed+delta,total),true);
     }
     return;
    }
   }
   const ended=!!(channel.flags&1);
   if(ended){
    work.setUint32(100,work.getUint32(100,true)&~0x80,true);
    body.ignoreMask|=0x1000000;
   }
   if(!this.game.playerHealth&&(ended||((channel.flags&4)&&(channel.commands&0x1000000)))
     &&!(g.readDword(0x7ebba0)&0xc00000)&&!(g.readDword(0x317950)||g.readDword(0x317954))){
    work.setUint32(100,work.getUint32(100,true)&~0x80,true);
    if(!owners.requestGameOver)throw Error('Native050220/04B410 game-over task unavailable');
    owners.requestGameOver(actor,false);
   }
   if(channel.clip===181&&capture){
    const elapsed=work.getInt32(92,true),total=work.getInt32(96,true);
    if(elapsed===0){
     g.dword(0x2e4518,g.readDword(0x802cd0));
     g.dword(0x2e451c,g.readDword(0x802cd4));
     g.dword(0x2e4520,g.readDword(0x802cd8));
    }
    g.dword(0x2e4504,10);g.dword(0x2e4510,elapsed);g.dword(0x2e4514,total);
    work.setInt32(92,Math.min(elapsed+delta,total),true);
    if(ended)recover();
   }else if(channel.clip===82||channel.clip===83){
    const elapsed=work.getInt32(92,true),total=work.getInt32(96,true);
    publishCamera(11,elapsed,total);
    work.setInt32(92,Math.min(elapsed+delta,total),true);
    if(ended){
     const down=channel.clip===82?77:76;
     if(!owners.motion.findClip(model,down))throw Error('Native050220 down motion unavailable');
     requestNativePlayerMotion(actor,down,0,false,false,owners.motion);
     actor.word(34,480);
     work.setInt16(112,2,true);
    }
   }else if(ended)recover();
   return;
  }
  if(phase===2){
   g.dword(0x2e4504,11);
   if(actor.i16(34)<=0){
    const up=channel.clip===77?79:channel.clip===76?78:channel.clip;
    const clip=owners.motion.findClip(model,up);
    if(!clip)throw Error('Native050220 recovery motion unavailable');
    requestNativePlayerMotion(actor,up,0,true,false,owners.motion);
    const total=32*nativeMotionClipDurationFrames(clip);
    work.setInt32(92,0,true);work.setInt32(96,total,true);work.setInt16(112,3,true);
    publishCamera(12,0,total);
   }
   return;
  }
  if(phase===3){
   const total=work.getInt32(96,true),elapsed=Math.min(work.getInt32(92,true)+delta,total);
   work.setInt32(92,elapsed,true);
   publishCamera(12,Math.max(0,elapsed-1792),elapsed>=1792?total-1792:total);
   if(channel.flags&1){
    work.setUint32(100,work.getUint32(100,true)&~0x200,true);
    recover();
   }
   return;
  }
  if(phase===4){
   body.ignoreMask&=~0x1000000;
   body.flags&=~0x80;
   g.dword(0x2e4504,13);
   if(body.contactFlags&2){
    if(!owners.requestGameOver)throw Error('Native050220/04B410 fall game-over task unavailable');
    owners.requestGameOver(actor,true);
   }
   return;
  }
  if(phase!==0||g.readWord(0x7b9370,true)>0)throw Error('Native050220 alternate damage phase unavailable');
  const amount=actor.u16(1368),fatal=amount>=this.game.playerHealth,knockdown=!capture&&(fatal||type!==7&&type!==13);
  const ref=actor.hitSource;
  const attacker=ref&&ref.generation===ref.actor.allocationGeneration&&owners.actors.owns(ref.actor)?ref.actor.model:null;
  const origin:[number,number,number]=attacker?[...attacker.position]:[actor.f32(40),actor.f32(44),actor.f32(48)];
  const heading=nativeBearing([...model.position],origin);
  const bearing=nativeAngleDifference(model.heading,heading);
  const rear=bearing<f(-Math.PI/2)||bearing>=f(Math.PI/2);
  const clipId=capture?181:knockdown?(rear?82:83):(rear?64:65),clip=owners.motion.findClip(model,clipId);
  if(!clip)throw Error('Native050220 hit reaction clip unavailable');
  if(type===13&&!fatal){
   if(!owners.startBallResidue)throw Error('Native0341D0 ball projectile player attachment unavailable');
   owners.startBallResidue(actor);
  }
  if(capture){
   this.applyCaptureDamage(hero,amount,work,owners);
   actor.word(1368,1);
   model.heading=body.heading=heading;
   work.setInt32(92,0,true);work.setInt32(96,16*nativeMotionClipDurationFrames(clip),true);
  }else this.game.changePlayerHealth(-amount,nativeMaximumHealth(this.params,this.game));
  if(knockdown){
   model.heading=body.heading=rear?nativeWrapAngle(f(heading+f(Math.PI))):heading;
   work.setInt32(92,0,true);work.setInt32(96,16*nativeMotionClipDurationFrames(clip),true);
   work.setUint32(100,work.getUint32(100,true)|0x200,true);
   if(!fatal)body.ignoreMask&=~0x1000000;
  }
  owners.playHitVoice(!hero?829:knockdown?786:785);
  pose.clearJointTimer(model,3);
  pose.setMotionChannel(model,4,0);
  requestNativeActorMotion(actor,1,1);
  requestNativePlayerMotion(actor,clipId,0,true,true,owners.motion);
  owners.showHitImpact?.([actor.f32(40),actor.f32(44),actor.f32(48)]);
  owners.interruptWorldCamera?.();
  work.setInt16(128,0,true);work.setInt16(130,0,true);work.setInt16(112,1,true);
  this.trace.push(capture?'050220-class6-capture':knockdown?'050220-knockdown-health':'050220-type7-health');
 }
 /** 050220/BED00 or CD8E0 applies the damage for this capture sample. */
 private applyCaptureDamage(hero:boolean,amount:number,work:DataView,owners:NativePlayerUpdateOwners){
  if(hero){
   this.game.changePlayerHealth(-amount,nativeMaximumHealth(this.params,this.game));
  }else if(!(work.getUint32(100,true)&0x40)){
   const progress=Math.max(0,this.g.readWord(0x7b93da,true)-10*amount);
   this.g.word(0x7b93da,progress);
   owners.alternateGauge?.drain?.(progress);
  }
 }
 /** 050992 enters clip 180 and phase 5. 051180 consumes the second
  * timer decrement after 0590C0 and stops the positioned cue on exit. */
 private shockReaction(actor:NativePoolActor,phase:number,delta:number,owners:NativePlayerUpdateOwners,pose:NativeModelPose){
  const model=actor.model!,work=actor.workView,g=this.g;
  const params=new DataView(this.params.buffer,this.params.byteOffset,this.params.byteLength),base=Number(params.getBigUint64(24,true));
  if(phase===0){
   if(g.readWord(0x7b9370,true)>0||!owners.playShockLoop||!owners.motion.findClip(model,180))
    throw Error('Native050992 player shock reaction owner unavailable');
   const duration=params.getInt16(base+468,true)*1920;
   if(duration<=0||duration>32767)throw Error('Native0509C0 invalid player shock duration');
   this.releaseShockSound(actor);
   this.game.changePlayerHealth(-actor.u16(1368),nativeMaximumHealth(this.params,this.game));
   actor.hitSource=null;
   actor.word(34,duration);
   work.setInt16(112,5,true);
   owners.playHitVoice!(NATIVE_PLAYER_SHOCK_CUES[0]);
   const sound=owners.playShockLoop(NATIVE_PLAYER_SHOCK_CUES[1],[...model.position]);
   this.shockSound={actor,generation:actor.allocationGeneration,stop:()=>sound.stop()};
   pose.clearJointTimer(model,3);
   pose.setMotionChannel(model,4,0);
   requestNativeActorMotion(actor,1,1);
   requestNativePlayerMotion(actor,180,0,false,true,owners.motion);
   owners.interruptWorldCamera?.();
   work.setInt16(128,0,true);work.setInt16(130,0,true);
   this.trace.push('050220-type9-health');
   return;
  }
  if(phase!==5)throw Error('Native051180 unexpected player shock phase');
  actor.word(34,actor.i16(34)-delta);
  if(actor.i16(34)>0)return;
  this.releaseShockSound(actor);
  if(!this.game.playerHealth){
   if(!owners.requestGameOver)throw Error('Native0511DE shock game-over owner unavailable');
   if(!(g.readDword(0x317950)||g.readDword(0x317954)))owners.requestGameOver(actor,(g.readDword(0x7ebbc4)&4)===0);
   return;
  }
  actor.word(34,960);
  work.setInt16(150,params.getInt16(base+476,true)*1920,true);
  actor.stageFlags|=0x20;
  actor.word(38,1);actor.word(36,0);
 }
 /** 04FE33 and 0517EF enter the same BC730 state with different work bits. */
 private enterAim(actor:NativePoolActor,walking:boolean){
  const work=actor.workView,flags=work.getUint32(100,true);
  work.setUint32(100,walking?flags|1:flags&~1,true);
  actor.word(38,actor.u16(36));
  actor.word(36,11);
  this.g.dword(0x2e4504,1);
 }
 /** 053FC0 regular aim preparation. The same channels and joints are
  * subsequently consumed by the world, camera, and renderer. */
 private readyAim(actor:NativePoolActor,clock:NativeWorldClock){
  const model=actor.model,body=actor.physics,owners=this.owners,pose=this.pose,g=this.g,w=actor.workView;
  const channel=model?.channels[1];
  if(!model||!body||!owners||!pose||!channel)throw Error('Native053FC0 aim motion/pose owner unavailable');
  const selection=g.readWord(0x7b9372);
  const assist=this.game.hasSkill(23)&&selection!==6&&selection!==7;
  if(channel.clip!==24){
   const target=assist&&!(g.readDword(0x7ebbc4)&4)?this.aimAssistTarget(actor,owners):null;
   if(!owners.playAimCue)throw Error('Native053FC0 aim sound owner unavailable');
   const clip=owners.motion.findClip(model,24);
   if(!clip)throw Error('Native053FC0 aim ready clip 24 unavailable');
   const chasers=owners.actors.players.chasers.filter(a=>a!==null);
   if(chasers.some(a=>!(a instanceof NativePoolActor)||!owners.actors.owns(a)))throw Error('Native063E70 aim chaser owner unavailable');
   pose.setMotionChannel(model,4,1);
   requestNativePlayerMotion(actor,24,1,true,false,owners.motion);
   requestNativePlayerMotion(actor,24,0,true,false,owners.motion);
   const pitch=g.readFloat(0x2e440c),pi=f(Math.PI);
   let desired=f(f(f(-pitch*180)/pi)-10);
   if(target?.model){
    const from=model.position,to=target.model.position;
    const dx=f(to[0]-from[0]),dy=f(to[1]-from[1]),dz=f(to[2]-from[2]);
    const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
    body.heading=model.heading=f(Math.atan2(dy,dx));
    desired=f(f(-f(Math.atan2(dz,distance))*180)/pi);
   }
   const clamped=Math.min(w.getFloat32(84,true),Math.max(w.getFloat32(80,true),desired));
   g.float(0x2e44fc,Math.trunc(f(f(pitch*360)/f(2*pi))));
   g.float(0x2e4500,clamped);
   w.setInt32(92,0,true);w.setInt32(96,32*nativeMotionClipDurationFrames(clip),true);
   w.setUint32(100,(w.getUint32(100,true)&~0x40000000)|(target?0x40000000:0),true);
   for(const chaser of chasers){
    if(!(chaser instanceof NativePoolActor))throw Error('Native063E70 invalid chaser');
    const bits=4|(((chaser.characterId-1)&65535)>2?8:0);
    chaser.workView.setUint32(112,chaser.workView.getUint32(112,true)|bits,true);
   }
   pose.setJointRotation(model,3,[nativeDegreesToRadians(clamped),0,0],1);
   g.float(0x2e44f0,nativeDegreesToRadians(f(g.readFloat(0x7ebbf0)-clamped)));
   owners.playAimCue(109);
  }
  const snapped=assist&&!!(w.getUint32(100,true)&0x40000000);
  if(!snapped){
   const heading={heading:w.getFloat32(68,true),targetHeading:w.getFloat32(72,true),turnRate:w.getFloat32(76,true)};
   nativeTurn(heading,{targetHeading:g.readFloat(0x2e44ec),normalizedDelta:clock.normalizedDelta,multiplier:1,epsilon:.06981316953897476});
   w.setFloat32(68,heading.heading,true);w.setFloat32(72,heading.targetHeading,true);
   body.heading=model.heading=heading.heading;
  }
  const total=w.getInt32(96,true),elapsed=w.getInt32(92,true),ended=!!(channel.flags&1);
  g.dword(0x2e4510,ended?total:elapsed);g.dword(0x2e4514,total);
  if(ended){
   if(!snapped)body.heading=model.heading=g.readFloat(0x2e44ec);
   const v=new DataView(this.params.buffer,this.params.byteOffset,this.params.length),base=Number(v.getBigUint64(24,true));
   w.setInt32(92,32*v.getInt32(base+12,true),true);
   const weapon=actor.attachments[2];
   g.setAimingWeapon(weapon);
   const pointer=g.aimingPointer?.model;
   if(pointer)pointer.flags=weapon&&selection!==7?pointer.flags&~1:pointer.flags|1;
   actor.word(38,11);actor.word(36,12);
  }else{
   w.setInt32(92,elapsed+clock.integerDelta,true);
  }
  g.dword(0x2e4504,2);
  this.trace.push('053FC0-ready-aim');
 }
 /** 05418D searches from the existing goal camera position, then the ready
  * state turns the player's model/body toward that target just once. */
 private aimAssistTarget(player:NativePoolActor,owners:NativePlayerUpdateOwners){
  const g=this.g,actors=owners.actors;
  const origin:WorldPoint=[g.readFloat(0x2e4418),g.readFloat(0x2e441c),g.readFloat(0x2e4420)];
  const yaw=g.readFloat(0x2e4430),radius=f(f(g.readDword(0x2e43e4,true))*f(.01));
  let best=f(radius*radius),result:NativePoolActor|null=null;
  for(const controller of actors.players.controllers){
   if(!controller)continue;
   const target=controller.actor;
   if(!(target instanceof NativePoolActor)||!target.model||!actors.owns(target))throw Error('Native040460 invalid aim target actor');
   if(!target.workView.getInt16(80,true)||!(target.flags&4)||target.flags&16)continue;
   const to=target.model.position,dx=f(to[0]-origin[0]),dy=f(to[1]-origin[1]),squared=f(f(dx*dx)+f(dy*dy));
   if(squared>=best)continue;
   const bearing=f(Math.atan2(dy,dx));
   if(!nativeAiAngleWithin(yaw,nativeWrapAngle(f(bearing+f(-3.1241393))),nativeWrapAngle(f(bearing+f(Math.PI)))))continue;
   const map=owners.collision();
   if(!map)throw Error('Native027C90 aim collision owner unavailable');
   if(!nativeEnemyTargetReachable(player,target,map,()=>actors.ordered(),this.surfaceSample,f(Math.sqrt(squared)),origin,{ignored:player,below:10,above:10}))continue;
   result=target;best=squared;
  }
  return result;
 }
 /** 054480 keeps the existing weapon lease and drives the upper channel.
  * Fire and reload edges remain explicit until their state owners are bound. */
 private holdAim(actor:NativePoolActor,clock:NativeWorldClock){
  const {g,owners}=this,model=actor.model!,weapon=actor.attachments[2],work=actor.workView;
  if(!owners||!model.channels[1])throw Error('Native054480 aim motion owner unavailable');
  const publishWeapon=()=>{
   if(weapon&&!owners.actors.owns(weapon))throw Error('Native054480 stale weapon lease');
   g.setAimingWeapon(weapon);
   const pointer=g.aimingPointer?.model;
   if(pointer)pointer.flags=weapon&&g.readWord(0x7b9372)!==7?pointer.flags&~1:pointer.flags|1;
  };
  publishWeapon();
  const flags=g.readDword(0x7ebba0);
  if(model.channels[1].clip!==25){
   requestNativePlayerMotion(actor,25,1,false,false,owners.motion);
  }else{
   if(((g.readDword(0x7b9364)-1)&65535)<=2&&!(this.game.work[22]&2)){
    const selected=this.updateIdleWeaponSelection(actor,flags,clock.integerDelta,owners);
    if(selected!==-1){
     if(!weapon)throw Error('Native054480 selected weapon actor unavailable');
     g.word(0x7b9372,selected);
     work.setUint32(100,work.getUint32(100,true)&~0x20000000,true);
     weapon.word(1370,selected);
     publishWeapon();
    }
   }
   const selection=g.readWord(0x7b9372),edge=g.readWord(0x80352e);
   if((flags&0x18800000)||!(g.readWord(0x80352c)&g.readWord(0x7b92c4))){
    for(const chaser of owners.actors.players.chasers)if(chaser instanceof NativePoolActor)
     chaser.workView.setUint32(112,chaser.workView.getUint32(112,true)&~4,true);
    actor.word(38,12);actor.word(36,13);
   }else if(selection!==7&&(edge&g.readWord(0x7b92c8))){
    if(selection>=this.game.stock.length)throw Error('Native054480 weapon slot outside stock');
    const count=this.game.stock[selection];
    if((this.game.work[22]&4)||count===-2||count>=1){
     if(!owners.shots||!owners.showShot||!owners.playAimCue)throw Error('Native054480/0345C0 shot-entry effect/weapon owner unavailable');
     owners.shots.validateEntry(selection);
     if(!(work.getUint32(100,true)&0x20000000)){
      if(!(this.game.work[22]&4))owners.playAimCue(800);
      work.setUint32(100,work.getUint32(100,true)|0x20000000,true);
     }
     actor.word(38,12);actor.word(36,14);
     owners.showShot(selection);
    }else{
     // BD630 tail-calls BD290(0,100,0); the held-aim update still runs.
     if(!owners.playAimCue)throw Error('Native054480/BD630 empty-weapon sound owner unavailable');
     owners.playAimCue(0);
    }
   }else if((edge&g.readWord(0x7b92e0))&&!(this.game.work[22]&2)){
    this.requestWeaponMenu(actor,owners);
   }
  }
  this.aimLocomotion(actor,clock,owners,!!(flags&0x18800000));
  g.dword(0x2e4504,3);
  this.trace.push('054480/05E3D0-aim');
 }
 /** 0549A0: clip 28 is single-shot, clip 29 repeats while fire is held. */
 private fireAim(actor:NativePoolActor,clock:NativeWorldClock){
  const {g,owners,pose}=this,weapon=actor.attachments[2],channel=actor.model?.channels[1];
  const selection=g.readWord(0x7b9372);
  if(selection>6||!owners?.shots||!pose||!weapon||!channel)throw Error('Native0549A0 fire state owner unavailable');
  const rapid=selection===1,blocked=!!(g.readDword(0x7ebba0)&0x18800000),status=this.game.work[22];
  if(rapid&&(!this.refreshRapidAim||!owners.endRapidShot))throw Error('Native0549A0 rapid aim/HUD owner unavailable');
  const spend=()=>{
   const count=this.game.stock[selection];
   if(!(status&4)&&count!==-2&&count!==-1)this.game.stock[selection]=Math.max(0,count-1);
  };
  const speed=(value:number)=>{
   channel.speed=value;
   for(const child of actor.attachments.slice(0,2))if(child){
    const other=child.model?.channels[0];
    if(!other)throw Error('Native022E20 shot attachment motion unavailable');
    other.speed=value;
   }
  };
  if(channel.clip<28||channel.clip>30){
   if(!owners.kotodama)throw Error('Native099360 equipment fire-rate owner unavailable');
   const rate=owners.kotodama.shotMotionRate(this.game,selection);
   const powered=selection===0&&(!!(status&4)||!!g.readByte(0x7b936d));
   owners.shots.fire(weapon,powered,pose,clock);
   if(selection===0)g.byte(0x7b936d,0);
   requestNativePlayerMotion(actor,rapid?29:28,1,!rapid,false,owners.motion);
   speed(rate);
   spend();
   // 054AED/054AFA publish the player position consumed by 0371A0(3).
   g.float(0x3173dc,actor.model!.position[0]);g.float(0x3173e0,actor.model!.position[1]);
   actor.word(34,0);
  }else if(!rapid&&channel.flags&1){
   speed(32);
   actor.word(38,14);actor.word(36,12);
  }
  if(rapid){
   const stock=this.game.stock[1];
   if(blocked||!(g.readWord(0x80352c)&g.readWord(0x7b92c8))||(!(status&4)&&stock!==-2&&stock<1)){
    speed(32);
    actor.word(38,14);actor.word(36,12);
    owners.endRapidShot!();
   }else{
    actor.word(34,actor.i16(34)+clock.integerDelta);
    const divisor=channel.speed>>>5;
    if(!divisor)throw Error('Native0549A0 rapid shot has invalid channel speed');
    if(actor.i16(34)>=32*Math.trunc(8/divisor)){
     this.refreshRapidAim!(actor,clock);
     owners.shots.fire(weapon,false,pose,clock);
     actor.word(34,0);
     spend();
    }
   }
  }
  this.aimLocomotion(actor,clock,owners,blocked);
  g.dword(0x2e4504,3);
  this.trace.push('0549A0/033510-shot');
 }
 /** 05E3D0 steers the torso and facing from the shared right-stick/mouse
  * sample. The left-stick direction controls strafe clips and translation. */
 private aimLocomotion(actor:NativePoolActor,clock:NativeWorldClock,owners:NativePlayerUpdateOwners,blocked:boolean){
  const g=this.g,model=actor.model!,body=actor.physics!,work=actor.workView,primary=model.channels[0];
  if(!primary||!this.pose||!owners.aimInput)throw Error('Native05E3D0 shared aim pose/input unavailable');
  if(!blocked)owners.aimInput.poll();
  const magnitude=blocked?0:g.readFloat(0x803528);
  if(magnitude){
   let percent=100;
   if(g.readDword(0x7b93f4)&0x3c0000){
    const skills=owners.skillValues?.();
    if(!skills)throw Error('Native05E3D0/09A750 equipped aim-speed Skill64 table unavailable');
    percent=(100+skills.get(this.game,18)+skills.get(this.game,19)-skills.get(this.game,20)-skills.get(this.game,21))|0;
   }
   const angle=g.readFloat(0x803524),amount=f(f(f(percent)*f(.01))*f(f(magnitude/128)*g.readFloat(0x7ebc00)));
   const modifier=work.getFloat32(88,true),dt=clock.normalizedDelta;
   const turn=(axis:number,multiplier:number)=>f(f(f(f(axis*amount)*modifier)*multiplier)*dt);
   const pitch=Math.min(work.getFloat32(84,true),Math.max(work.getFloat32(80,true),f(g.readFloat(0x2e4500)-turn(f(Math.sin(angle)),g.readFloat(0x7b9308)))));
   g.float(0x2e4500,pitch);
   this.pose.setJointRotation(model,3,[nativeDegreesToRadians(pitch),0,0],1);
   body.heading=model.heading=nativeWrapAngle(f(model.heading-nativeDegreesToRadians(turn(f(Math.cos(angle)),g.readFloat(0x7b9304)))));
  }
  const stick=blocked?0:g.readFloat(0x803520);
  if(work.getUint32(100,true)&1){
   const timer=work.getInt32(92,true);
   if(stick&&timer>0)work.setInt32(92,timer-clock.integerDelta,true);
   else work.setUint32(100,work.getUint32(100,true)&~1,true);
   if(primary.clip!==25)requestNativePlayerMotion(actor,25,0,false,false,owners.motion);
  }else{
   const movement={
    speed:work.getFloat32(40,true),targetSpeed:work.getFloat32(44,true),walkAcceleration:work.getFloat32(48,true),
    walkSpeed:work.getFloat32(52,true),runAcceleration:work.getFloat32(56,true),runSpeed:work.getFloat32(60,true),
    turnSlowdown:work.getFloat32(64,true),heading:work.getFloat32(68,true),targetHeading:work.getFloat32(72,true),turnRate:work.getFloat32(76,true)
   };
   let vectors=this.movementViews.get(body);
   if(!vectors){vectors=nativeBodyMovementView(body);this.movementViews.set(body,vectors);}
   let speed=32;
   if(stick){
    const direction=nativeWrapAngle(f(g.readFloat(0x80351c)+nativeWrapAngle(f(g.readFloat(0x2e4430)-f(Math.PI/2)))));
    const quarter=f(Math.PI/4),threeQuarters=f(3*Math.PI/4);
    const clip=direction>quarter&&direction<=threeQuarters?22:direction> -threeQuarters&&direction<= -quarter?23:direction> -quarter&&direction<=quarter?20:21;
    const running=this.game.hasSkill(22)&&(owners.aimSprintHeld?.()??!!(g.readWord(0x80352c)&0x40));
    if(primary.clip!==clip)requestNativePlayerMotion(actor,clip,0,false,false,owners.motion);
    if(running)speed=48;
    nativeAccelerate(movement,vectors,{running,movementAngle:direction,facingAngle:model.heading,analogScale:running?1:f(stick/128),speedMultiplier:1,normalizedDelta:clock.normalizedDelta});
   }else{
    if(primary.clip!==25)requestNativePlayerMotion(actor,25,0,false,false,owners.motion);
    nativeDecelerate(movement,vectors,{renderHeading:model.heading,normalizedDelta:clock.normalizedDelta});
   }
   primary.speed=speed;
   for(const child of actor.attachments.slice(0,2))if(child){
    const channel=child.model?.channels[0];
    if(!channel)throw Error('Native022E20 aim attachment channel unavailable');
    channel.speed=speed;
   }
   work.setFloat32(40,movement.speed,true);work.setFloat32(44,movement.targetSpeed,true);
  }
  this.postWalk(actor,owners);
 }
 /** 054760 returns the shared torso to channel 0 once clip 27 ends. */
 private lowerAim(actor:NativePoolActor,clock:NativeWorldClock){
  const {g,pose,owners}=this,model=actor.model!,channel=model.channels[1],work=actor.workView;
  if(!channel||!pose||!owners?.playAimCue)throw Error('Native054760 aim release owner unavailable');
  if(channel.clip!==27){
   const clip=owners.motion.findClip(model,27);
   if(!clip)throw Error('Native054760 aim release clip 27 unavailable');
   requestNativePlayerMotion(actor,27,1,true,false,owners.motion);
   requestNativePlayerMotion(actor,27,0,true,false,owners.motion);
   const cameraPitch=g.readFloat(0x2e4434);
   const initial=f(f(f(f(-cameraPitch*180)/f(Math.PI)))+6);
   const pitch=Math.min(work.getFloat32(84,true),Math.max(work.getFloat32(80,true),initial));
   g.float(0x2e4500,pitch);
   pose.setJointRotation(model,3,[nativeDegreesToRadians(pitch),0,0],1);
   g.float(0x2e44fc,Math.trunc(f(f(cameraPitch*360)/f(2*Math.PI))));
   g.float(0x2e44f0,nativeDegreesToRadians(f(g.readFloat(0x7ebbf0)-pitch)));
   work.setInt32(92,0,true);work.setInt32(96,32*nativeMotionClipDurationFrames(clip),true);
   pose.clearJointTimer(model,3);
   owners.playAimCue(110);
  }
  const duration=work.getInt32(96,true);
  g.dword(0x2e4514,duration);
  if(channel.flags&1){
   g.dword(0x2e4510,0);
   pose.setMotionChannel(model,4,0);
   requestNativeActorMotion(actor,1,1);
   actor.word(38,13);actor.word(36,0);
  }else{
   const elapsed=work.getInt32(92,true);
   g.dword(0x2e4510,duration-elapsed);
   work.setInt32(92,elapsed+clock.integerDelta,true);
  }
  g.dword(0x2e4504,2);
  this.trace.push('054760-lower-aim');
 }
 /** 0516D0 -> 05EA20 ordinary playable movement. Native button branches
  * outside walking are checked before dispatch to their eventual owners. */
 private walk(actor:NativePoolActor,hero:boolean,clock:NativeWorldClock){
  const owners=this.owners,model=actor.model,body=actor.physics,g=this.g,w=actor.workView;
  if(!owners||!model||!body)throw Error('Native0516D0 ordinary player movement owner required');
  const worldFlags=g.readDword(0x7ebba0),buttons=g.readWord(0x80352c),pressed=g.readWord(0x80352e);
  if(!hero&&this.leaveDepletedForm(actor,worldFlags,owners))return;
  if(!(worldFlags&0x800)){
   if(hero&&!(this.game.work[22]&2)){
    const selected=this.updateIdleWeaponSelection(actor,worldFlags,clock.integerDelta,owners);
    if(selected!==-1){g.word(0x7b9372,selected);w.setUint32(100,w.getUint32(100,true)&~0x20000000,true);}
   }
   if(this.checkInteraction(actor,worldFlags,owners)){
    actor.word(38,actor.u16(36));actor.word(36,0);
    g.dword(0x2e4504,1);return;
   }
   if(!(worldFlags&0x18800000)){
    if(hero&&!(this.game.work[22]&2)){
     if(buttons&g.readWord(0x7b92c4)){this.enterAim(actor,true);return;}
     if(pressed&g.readWord(0x7b92e0)){this.requestWeaponMenu(actor,owners);return;}
    }
    if(!hero&&this.tryAlternateMelee(actor,owners))return;
    if(!hero&&owners.scissors?.requestLock(actor)){g.dword(0x2e4504,1);return;}
    if(this.tryPlayerForm(actor,worldFlags,pressed,owners))return;
    if(!hero&&this.tryFinisher(actor,owners))return;
    if(hero&&([g.readWord(0x317da0,true),g.readWord(0x317d9c,true)]).every(value=>value>=1&&value<=5))
     throw Error('Native0518D2 evasive movement owner unavailable');
   }
  }
  const movement=readNativeActorMovement(w);
  let vectors=this.movementViews.get(body);
  if(!vectors){vectors=nativeBodyMovementView(body);this.movementViews.set(body,vectors);}
  const result=nativeLocomotionStep(movement,vectors,{
   worldFlags,characterId:actor.characterId,buttons,runButtonMask:g.readWord(0x7b92cc),runTimer:w.getInt16(274,true),
   suppressMovement:false,stickAngle:g.readFloat(0x80351c),stickMagnitude:g.readFloat(0x803520),
   cameraHeading:g.readFloat(0x2e4430),lockedCameraHeading:g.readFloat(0x802cdc),renderHeading:model.heading,normalizedDelta:clock.normalizedDelta
  });
  if(model.channels[0]?.clip!==result.clip)requestNativePlayerMotion(actor,result.clip,0,false,false,owners.motion);
  w.setInt16(274,result.runTimer,true);
  writeNativeActorMovement(w,movement);
  if(result.kind==='accelerate')body.heading=model.heading=result.renderHeading;
  this.postWalk(actor,owners);
  w.setUint32(100,w.getUint32(100,true)|0x100,true);
  const activated=!(worldFlags&0x18800000)&&!!(pressed&g.readWord(0x7b92d0))&&this.activateInteraction(actor,owners);
  if(!activated&&result.kind==='decelerate'&&result.motion.stopped){actor.word(38,2);actor.word(36,0);}
  g.dword(0x2e4504,1);
  for(const chaser of owners.actors.players.chasers)if(chaser instanceof NativePoolActor)
   chaser.workView.setUint32(112,chaser.workView.getUint32(112,true)&~4,true);
  this.trace.push('0516D0/05EA20-return');
 }
 private postWalk(actor:NativePoolActor,owners:NativePlayerUpdateOwners){
  const contact=nativeActorContactMovement(actor,owners.actors);
  if(!contact)return;
  const {motion,linked,input}=contact;
  const chasers=owners.actors.players.chasers;
  const outcome=nativeLocomotionPostStep(input,[chasers[0]===linked?motion:null,chasers[1]===linked?motion:null]);
  contact.commit(outcome.companionUpdates.length>0);
 }
 private idle(actor:NativePoolActor,hero:boolean,delta:number){
  const g=this.g,w=actor.workView,owners=this.owners,model=actor.model;
  if(!owners||!model||owners.actors.players.player!==actor||!owners.actors.owns(actor))
   throw Error('Native04FAA0 common player owner unavailable');
  const chasers=owners.actors.players.chasers;
  for(const chaser of chasers){
   if(!chaser)continue;
   if(!(chaser instanceof NativePoolActor)||!owners.actors.owns(chaser))throw Error('Native063D20 common chaser unavailable');
   if(((chaser.characterId-1)&65535)>2)chaser.workView.setUint32(112,chaser.workView.getUint32(112,true)&~8,true);
  }
  w.setUint32(72,model.u32(4),true);
  w.setUint32(68,model.u32(4),true);
  w.setUint32(44,0,true);
  w.setUint32(40,0,true);
  this.trace.push('04FAA0-idle-motion');
  const channel=model.channels[0];
  if(!channel)throw Error('Native04FAA0 primary channel unavailable');
  const flags=g.readDword(0x7ebba0);
  const request=(id:number,stop=false,immediate=false)=>requestNativePlayerMotion(actor,id,0,stop,immediate,owners.motion);
  if(channel.clip===200){
   if(channel.flags&1){
    request(1);
    w.setInt32(92,0,true);
    w.setInt32(96,0,true);
   }
  }else if(channel.clip===1){
   if(!w.getInt32(96,true))w.setInt32(96,1920*(this.rng.inclusive(0,5)+3),true);
   if(w.getInt32(92,true)>w.getInt32(96,true)){
    if(owners.motion.findClip(model,200)){
     request(200,true);
     if(!(flags&0x10c00500)&&!this.game.work[9]){
      if(hero){
       const delay=w.getInt16(272,true);
       if(delay>0)w.setInt16(272,delay-1,true);
       else{
        if(!owners.playIdleVoice)throw Error('Native04FC05 idle voice owner unavailable');
        owners.playIdleVoice(793);
        w.setInt16(272,this.rng.inclusive(1,3),true);
       }
      }else{
       if(!owners.playIdleVoice)throw Error('Native04FC5D idle voice owner unavailable');
       owners.playIdleVoice(859+this.rng.inclusive(0,1));
      }
     }
    }
    for(const chaser of chasers)if(chaser instanceof NativePoolActor)chaser.workView.setUint32(112,chaser.workView.getUint32(112,true)&~4,true);
   }
   w.setInt32(92,w.getInt32(92,true)+delta,true);
  }else{
   const immediate=w.getInt32(100,true)<0;
   request(1,false,immediate);
   if(immediate)w.setUint32(100,w.getUint32(100,true)&0x7fffffff,true);
  }

  const depleted=!hero&&this.leaveDepletedForm(actor,flags,owners);
  if(this.checkInteraction(actor,flags,owners)||depleted){g.dword(0x2e4504,1);return;}
  const actionLock=!hero||!!(this.game.work[22]&2);
  if(!actionLock){
   const selected=this.updateIdleWeaponSelection(actor,flags,delta,owners);
   if(selected!==-1){
    g.word(0x7b9372,selected);
    w.setUint32(100,w.getUint32(100,true)&~0x20000000,true);
   }
  }
  const transition=(next:number)=>{actor.word(38,actor.u16(36));actor.word(36,next);};
  const pressed=g.readWord(0x80352e);
  const controlsEnabled=!(flags&0x18800000);
  if(!hero&&!(flags&0x800)&&this.tryChargedScissors(actor,owners))return;
  if(controlsEnabled&&!(flags&0x800)&&g.readFloat(0x803520)!==0){
   transition(2);
   w.setUint32(100,w.getUint32(100,true)|0x100,true);
  }else{
   if(!actionLock&&controlsEnabled){
    if(!(flags&0x800)&&(g.readWord(0x80352c)&g.readWord(0x7b92c4))){this.enterAim(actor,false);return;}
    if(pressed&g.readWord(0x7b92e0)){this.requestWeaponMenu(actor,owners);return;}
   }
   if(!hero&&controlsEnabled&&!(flags&0x800)&&this.tryAlternateMelee(actor,owners))return;
   if(!hero&&!(flags&0x800)&&owners.scissors?.requestLock(actor)){g.dword(0x2e4504,1);return;}
   if(controlsEnabled&&this.tryPlayerForm(actor,flags,pressed,owners))return;
   if(!hero&&this.tryFinisher(actor,owners))return;
   w.setUint32(100,w.getUint32(100,true)|0x100,true);
   if(controlsEnabled&&(pressed&g.readWord(0x7b92d0)))this.activateInteraction(actor,owners);
  }
  g.dword(0x2e4504,1);
  this.trace.push('04FAA0-idle-return');
 }
 private tryPlayerForm(actor:NativePoolActor,flags:number,pressed:number,owners:NativePlayerUpdateOwners){
  const g=this.g;
  if(flags&0x18800000||g.readDword(0x7b9360)&4||!g.readWord(0x7b9366)||!(pressed&g.readWord(0x7b92d4)))return false;
  if(owners.finisher&&((g.readWord(0x7b9364)-1)&0xffff)>2&&(g.readWord(0x80352c)&g.readWord(0x7b92f8)))return false;
  if(!owners.playerForm)throw Error('Native 050003 player form owner unavailable');
  owners.playerForm.request(actor);
  g.dword(0x2e4504,1);
  return true;
 }
 private tryFinisher(actor:NativePoolActor,owners:NativePlayerUpdateOwners){
  if(!owners.finisher?.request(actor))return false;
  this.g.dword(0x2e4504,1);
  return true;
 }
 private tryAlternateMelee(actor:NativePoolActor,owners:NativePlayerUpdateOwners){
  const melee=owners.scissors;
  const attack=melee?.pressed();
  if(!attack&&this.tryChargedScissors(actor,owners))return true;
  if(!attack&&!melee?.dodgePressed())return false;
  if(attack){const work=actor.workView;work.setInt16(124,0,true);work.setInt16(126,0,true);}
  actor.word(38,actor.u16(36));actor.word(36,attack?15:18);
  this.g.dword(0x2e4504,1);
  return true;
 }
 private tryChargedScissors(actor:NativePoolActor,owners:NativePlayerUpdateOwners){
  if(!owners.scissors||owners.scissors.held()||actor.workView.getInt16(154,true)<=0)return false;
  actor.word(38,actor.u16(36));actor.word(36,16);this.g.dword(0x2e4504,1);
  return true;
 }
 /** 04FCF9 and 051733 enter the same cut-in when the battery is exhausted. */
 private leaveDepletedForm(actor:NativePoolActor,flags:number,owners:NativePlayerUpdateOwners){
  const g=this.g;
  if(this.game.nativeBoot.playerModelId<=3||g.readByte(0x7b9360)&4||flags&0xc00000||g.readWord(0x7b93d0)||g.readFloat(0x7b93d4)>0)return false;
  if(!owners.playerForm)throw Error('Native 04FCF9 depleted form transition owner unavailable');
  actor.word(38,actor.u16(36));actor.word(36,19);g.dword(0x2e4504,1);
  return true;
 }
 private activateInteraction(player:NativePoolActor,owners:NativePlayerUpdateOwners){
  const flags=player.workView.getUint32(100,true);
  if(flags&0x800000)return this.activateActorUse(player,owners,true);
  if(flags&0x00201000)throw Error('Native 05ECE0 other interaction activation unavailable');
  if(flags&0x6800){
   this.requireTraversalObject(player);
   if(!owners.traversal||!owners.playWeaponSelectionCue)throw Error('Native 05ECE0 traversal activation owners unavailable');
   const state=flags&0x800?3:(flags&0x2000?5:6)+(player.workView.getUint16(114,true)?2:0);
   player.word(38,player.u16(36));player.word(36,state);
   if(state!==3)owners.playWeaponSelectionCue(2);
   return true;
  }
  if(flags&0x18000){
   if(!owners.traversal?.crossingChasers||!owners.playWeaponSelectionCue)throw Error('Native 05ECE0 crossing activation owner unavailable');
   player.word(38,player.u16(36));player.word(36,flags&0x8000?9:10);
   owners.playWeaponSelectionCue(2);
   return true;
  }
  if(flags&0x400000)return this.activateActorUse(player,owners,false);
  if(flags&0x100000){
   if(!owners.activatePickup)throw Error('Native 05DCD0 pickup owner unavailable');
   owners.activatePickup(player);
  }
  return false;
 }
 private activateActorUse(player:NativePoolActor,owners:NativePlayerUpdateOwners,save:boolean){
  const use=this.actorUse;
  if(!use||use.save!==save||use.player!==player||use.playerGeneration!==player.allocationGeneration)
   throw Error('Native05ECE0 offered actor use owner unavailable');
  this.releaseActorUse(player);
  if(!owners.actors.owns(use.target)||use.targetGeneration!==use.target.allocationGeneration)return false;
  use.activate(player);
  if(!save)this.g.byte(0x76727e,0); // A45D0
  return true;
 }
 /** 05EFA0 has a guarded facing scan and a second input route. The latter
  * tests a raw pointer in Steam, so a stale lease must never be activated. */
 private checkInteraction(player:NativePoolActor,flags:number,owners:NativePlayerUpdateOwners){
  if(flags&0x400000){this.trace.push('05EFA0-locked');return false;}
  const candidate=owners.actors.interactionCandidate();
  this.trace.push('05EFA0-'+candidate.kind);
  if(candidate.kind==='empty'||!(this.g.readDword(0x7b983c)&0x20000))return false;
  const g=this.g,controlsEnabled=!(flags&0x18800000),pressed=g.readWord(0x80352e);
  if(candidate.kind==='live'&&!(flags&0x10000000)){
   const target=candidate.actor;
   if(!(target instanceof NativePoolActor)||!target.model||!player.model)throw Error('Native05EFA0 candidate model unavailable');
   const dx=f(player.model.position[0]-target.model.position[0]),dy=f(player.model.position[1]-target.model.position[1]);
   const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   const facing=nativeWrapAngle(f(target.model.heading-f(Math.atan2(dy,dx))));
   const opposite=nativeWrapAngle(f(player.model.heading+f(Math.PI)));
   if(distance<=2&&Math.abs(facing)<f(.69813174)&&Math.abs(nativeWrapAngle(f(target.model.heading-opposite)))<f(.78539819)){
    if(controlsEnabled&&(pressed&g.readWord(0x7b92d0))){
     if(!owners.activateWorldCamera)throw Error('Native05F0EB candidate activation owner unavailable');
     owners.activateWorldCamera(target,false);
     return true;
    }
    if(!owners.interactionPrompt)throw Error('Native05F12B/BE8E0 interaction prompt owner unavailable');
    owners.interactionPrompt(1);
   }
  }
  const direct=controlsEnabled&&!!(pressed&g.readWord(0x7b92e8));
  if(!direct){
   if(!owners.secondaryInteractionPressed)throw Error('Native05EFA0/1161E0 interaction input owner unavailable');
   if(!owners.secondaryInteractionPressed())return false;
  }
  if(candidate.kind!=='live'||!(candidate.actor instanceof NativePoolActor))throw Error('Native05EFA0 cannot activate '+candidate.kind+' candidate');
  if(!owners.activateWorldCamera)throw Error('Native05F174/0345C0 candidate activation owner unavailable');
  owners.activateWorldCamera(candidate.actor,true);
  return true;
 }
 /** 05F400(1) handles direct shortcuts and signed wheel deltas on the
  * current player. The modal variant has its own task callbacks. */
 private updateIdleWeaponSelection(actor:NativePoolActor,flags:number,delta:number,owners:NativePlayerUpdateOwners,menuPreview?:(selection:number)=>void){
  const w=actor.workView,g=this.g;
  this.trace.push('05F400');
  if(actor.work[169]>=10)throw Error('Native05F400/116240 touch selection owner unavailable');
  const locked=!!(flags&0x18800000);
  let held=g.readWord(0x80352c),selection=-1;
  const available=(slot:number)=>!!(this.game.work[22]&4)||this.game.stock[slot]!==-1;
  const play=(cue:number)=>{
   if(!owners.playWeaponSelectionCue)throw Error('Native05F400/BD290 weapon selection cue unavailable');
   owners.playWeaponSelectionCue(cue);
  };
  const pressed=g.readWord(0x80352e)&0xf000;
  for(const mask of [0x1000,0x4000,0x8000,0x2000])if((w.getUint16(160,true)&mask)&&(locked||!(held&mask))){
   const slot=actor.work[168];
   if(slot>1)throw Error('Native05F400 d-pad history slot unavailable');
   w.setUint16(164+2*slot,mask,true);
   actor.work[168]^=1;
   w.setUint16(162,delta,true);
  }
  if(!locked){
   if(!owners.readWeaponSelection)throw Error('Native05F400/115FF0 active weapon selection input owner unavailable');
   const input=owners.readWeaponSelection();
   let shortcut=input.shortcut;
   if(!Number.isInteger(shortcut)||shortcut<0||shortcut>8)throw Error('Native115FF0 shortcut outside input range');
   if(!shortcut){
    const wheel=input.takeWheel();
    if(wheel){
     // 1132C0 consumes the signed sample. 05D770 reverses the shortcut table
     // from the last selected slot+1 before moving one available slot.
     held&=0x2fff;
     const previous=g.readDword(0x2e5530);
     let index=Math.max(0,weaponShortcutSlots.findIndex(slot=>slot+1===previous));
     for(let i=0;i<weaponShortcutSlots.length;i++){
      index=(index+(wheel<0?1:weaponShortcutSlots.length-1))%weaponShortcutSlots.length;
      if(available(weaponShortcutSlots[index])){
       shortcut=index+1;
       break;
      }
     }
    }
   }
   if(shortcut){
    g.word(0x317e14,0);g.word(0x317e18,0);
    held|=weaponShortcutMasks[shortcut-1];
    g.word(0x80352c,held);
   }
  }
  const directions=held&0xf000;
  const history=g.readWord(0x317e14)|g.readWord(0x317e18);
  if(pressed){g.word(0x317e14,0);g.word(0x317e18,0);}
  if(locked||!directions){
   const a=w.getUint16(164,true),b=w.getUint16(166,true),mask=a|b;
   const released=weaponShortcutMasks.findIndex(item=>item===mask);
   if(released>=0&&available(weaponShortcutSlots[released])){
    selection=weaponShortcutSlots[released];
    if(!menuPreview)play(62+selection);
   }else if(menuPreview&&actor.work[169])selection=actor.work[169]-1;
   actor.work[169]=0;actor.work[168]=0;
   w.setUint16(162,0,true);w.setUint16(164,0,true);w.setUint16(166,0,true);
  }else{
   const last=164+2*(actor.work[168]^1);
   if(w.getUint16(last,true)){
    w.setUint16(162,w.getUint16(162,true)+delta,true);
    if(w.getUint16(162,true)>480){w.setUint16(last,0,true);w.setUint16(162,0,true);}
   }
   const effective=!(directions&(directions-1))&&(history&(history-1))&&!(pressed&directions)?history:directions;
   const shortcut=weaponDirectionPriority.find(i=>(effective&weaponShortcutMasks[i])===weaponShortcutMasks[i]);
   if(shortcut!==undefined){
    const slot=weaponShortcutSlots[shortcut],previous=actor.work[169];
    if(available(slot)){
     if(previous!==slot+1)play(61);
     const preview=menuPreview??owners.previewWeaponSelection;
     if(!preview)throw Error('Native05F400/C07B0 weapon selection presentation unavailable');
     preview(slot);
     actor.work[169]=slot+1;g.dword(0x2e5530,slot+1);
     if(!menuPreview)selection=slot;
    }else if(!menuPreview){
     if(previous&&previous!==slot+1)play(62+g.readWord(0x7b9372));
     actor.work[169]=0;
    }
   }
  }
  g.word(0x80352c,held);
  if(pressed){g.word(0x317e14,0);g.word(0x317e18,0);}
  else{g.word(0x317e18,g.readWord(0x317e14));g.word(0x317e14,directions);}
  this.trace.push(locked?'05F400-input-locked-return':'05F400-input-return');
  return selection;
 }
 private finishUpdate(actor:NativePoolActor,movementState:number,hero:boolean,owners:NativePlayerUpdateOwners,clock:NativeWorldClock){
  const g=this.g,w=actor.workView,selection=g.readWord(0x7b9372);
  const effect=w.getInt32(248,true);
  if(movementState===12&&selection===7){
   if(effect===-1){
    if(!owners.playAlternateAim)throw Error('Native0590C0/BD290 weapon loop audio owner unavailable');
    const handle=owners.playAlternateAim();
    this.alternateAimSound={actor,generation:actor.allocationGeneration,stop:()=>handle.stop()};
    w.setInt32(248,92,true);
   }
  }else if(effect!==-1){
   if(this.alternateAimSound?.actor!==actor||this.alternateAimSound.generation!==actor.allocationGeneration||!owners.playAimCue)
    throw Error('Native0590C0/BD5A0 weapon loop audio stop owner unavailable');
   owners.playAimCue(93);this.releaseAlternateAimSound(actor);
  }
  let replaceAura=movementState!==16;
  if(!hero&&owners.scissors)replaceAura=owners.scissors.advanceCharge(actor,clock);
  else{
   if(!hero&&[0,2,15,18].includes(movementState)&&(g.readWord(0x80352c)&g.readWord(0x7b92c8))&&!(g.readDword(0x7ebba0)&0x18800000))
    throw Error('Native 0597D1 alternate charge owner unavailable');
   const v=new DataView(this.params.buffer,this.params.byteOffset,this.params.length),base=Number(v.getBigUint64(24,true));
   w.setInt16(152,32*Math.trunc(f(f(f(v.getInt32(base+112,true))/1000)*60)),true);
   if(movementState!==16){w.setInt16(154,0,true);w.setUint32(156,0,true);}
  }
  if(w.getBigUint64(208,true))throw Error('Native0590C0 charge effect actor release owner unavailable');
  if(w.getUint32(224,true))throw Error('Native0590C0/06AF10 secondary particle release owner unavailable');
  if(!hero){
   if(!owners.updateAlternateAura)throw Error('Native 059B93 alternate aura owner unavailable');
   let flags=w.getUint32(232,true);
   if([3,4,5,6,9,10,20,21].includes(movementState))flags&=~1;
   else{
    flags|=1;
    const commands=actor.model?.channels[0]?.commands??0;
    if((flags&2)&&commands&0x4000000)flags&=~2;
    else if(!(flags&2)&&commands&0x8000000)flags|=2;
   }
   w.setUint32(232,flags,true);
   const aura=NATIVE_SCISSOR_CHARGE_AURAS[w.getInt16(154,true)-1]??NATIVE_FORM_EFFECT;
   owners.updateAlternateAura(actor,flags===3?aura:0,replaceAura);
  }else if(w.getUint32(220,true)){
   if(!owners.updateAlternateAura)throw Error('Native0590C0/06AF10 particle release owner unavailable');
   owners.updateAlternateAura(actor,0,false);
  }
  this.updateHudCounter(selection,owners);
  this.playMotionFootsteps(actor,owners);
  w.setUint32(100,w.getUint32(100,true)&0xff0e07ff,true);
  w.setUint16(160,g.readDword(0x7ebba0)&0x18800000?0:g.readWord(0x80352c)&0xf000,true);
  // 059D7D–059E24 correct the next body solve using the active radius.
  const directed=nativeDirectedCameraController(owners.actors.players),focus=directed?.cameraActor?.();
  if(focus){
   const player=owners.actors.players.player,body=actor.physics;
   if(!(player instanceof NativePoolActor)||!player.model||!(focus instanceof NativePoolActor)||!focus.model||!body)
    throw Error('Native0590C0/040190 directed controller body unavailable');
   const dx=f(focus.model.position[0]-player.model.position[0]),dy=f(focus.model.position[1]-player.model.position[1]);
   const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy)))),radius=directed?.playerSeparationRadius??f(3.2);
   if(distance<radius){
    const angle=f(Math.atan2(dy,dx)),overlap=f(radius-distance);
    body.pendingMovement[0]=f(body.pendingMovement[0]-f(f(Math.cos(angle))*overlap));
    body.pendingMovement[1]=f(body.pendingMovement[1]-f(f(Math.sin(angle))*overlap));
   }
  }
  this.trace.push('0590C0-return');
 }
}
