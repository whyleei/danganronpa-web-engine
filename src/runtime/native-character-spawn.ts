import type {NativeWorldActor,WorldPoint} from './native-world-state.ts';
import {NativePoolActor,type NativeActorPool} from './native-actor-pool.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativeSceneTables} from './scene-data.ts';
import {bindNativePlayerMotionBanks,requestNativeActorMotion} from './native-player-motion-request.ts';
import type {NativeActorModel} from './native-actor-pool.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {nativeAccelerate,nativeAngleDifference,nativeBearing,nativeWrapAngle,type NativeMovementState,type NativeMotionVectors} from './player-controller.ts';
import {NATIVE_DANCE_ACTION_SEQUENCE,nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiMotionActor,type NativeAiSequenceBackend,type NativeAiSequenceState} from './native-ai-sequence.ts';
import {applyNativeActorMotion} from './native-player-post-motion.ts';
import type {AiAction,NativeAiSelection} from './ai-selection.ts';
import {consumeNativeAiCommand,dispatchNativeAiAction,dispatchNativeRampageAction,nativeAiActionCriterion,nativeAiAngleWithin,nativeAiTargetVisible,nativeAiWorkCondition,nativeClassZeroHitPriority,nativeEnemyHitArc,nativeEnemyHitProfile,nativeEnemyTargetReachable,nativeRampageChargeReachable,nativeWaitSequence,type NativeAiCommand,type NativeAiQueueState} from './native-enemy-ai.ts';
import type {NativeRandom} from './native-random.ts';
import {nativePlanEnemyPursuit} from './native-enemy-pursuit.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import {findNativeCameraWorldActor} from './native-camera-collision.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativePlayerOwners} from './native-scene-lifecycle.ts';
import {NATIVE_BOSS2_BOOSTER_MODEL,NATIVE_BOSS2_BOOSTER_EFFECT,NATIVE_BOSS2_ARMOUR_IMPACT_EFFECT,NATIVE_BOSS2_ARMOUR_TRANSITION_EFFECT,NATIVE_BOSS2_DEFEAT_EFFECT,NATIVE_BOSS2_DANCE_EFFECT,NATIVE_BOSS2_DANCE_CUE,NATIVE_BOSS2_SCISSOR_EFFECT,NATIVE_BOSS2_RESCUE_EFFECT,NativeBoss2Combat,type NativeBossDanceEffect,type NativeBossFlightArena} from './native-boss2-combat.ts';
import {NATIVE_BOSS12_MISSILE_DROPS,NATIVE_BOSS12_TYPE} from './native-boss12-assets.ts';
import {NativeBoss12Combat,type NativeBossBodySolve} from './native-boss12-combat.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import {nativeControllerCameraActor} from './native-scene-lifecycle.ts';
import {NativeBigBangController,NATIVE_BIG_BANG_MODELS,NATIVE_BIG_BANG_EFFECTS,type NativeBigBangBindings} from './native-big-bang-combat.ts';
import {NativeEnemyGrenades,NativeEnemyProjectilePool,NATIVE_BOSS_MINE_MODELS,NATIVE_BOSS_MINE_EFFECT,NATIVE_ENEMY_GRENADE_MODELS,NATIVE_ENEMY_GRENADE_MOTION,NATIVE_ENEMY_GRENADE_EXPLOSION,NATIVE_GRENADE_DEATH_EFFECTS,NATIVE_BALL_PROJECTILE_MODELS,NATIVE_BALL_PROJECTILE_EFFECTS,NATIVE_FLYING_PROJECTILE_MODELS,NATIVE_FLYING_PROJECTILE_EFFECTS,NATIVE_HAZARD_SPLASH_MODELS,type NativeGrenadeEffects} from './native-enemy-grenades.ts';
import {NATIVE_BOSS12_MISSILE,NATIVE_BOSS_MISSILE_MODELS,NATIVE_BOSS_MISSILE_BOUNDS,NATIVE_BOSS_MISSILE_EFFECTS,NATIVE_BOSS_MISSILE_DROPS,
 NATIVE_BOSS_MISSILE_BLAST_EFFECT,NATIVE_BOSS_MISSILE_LAUNCH_CUE,NATIVE_BOSS_MISSILE_RIGHT_AUX_CUE,
 NATIVE_BOSS_SHELL_MODELS,NATIVE_BOSS_SHELL_EFFECTS,NATIVE_BOSS_SHELL_LAUNCH_CUES,type NativeBossShellPattern} from './native-enemy-grenades.ts';
/** 0247F0 cap check precedes022920 world100000 resource-only branch.
 * The null return after a REAL preload is native behavior, not missing actors. */
export function createNativeCharacterWithPreload<T>(worldFlags:number,count:number,characterId:number,placement:T,owners:{preload:(id:number)=>void;allocate:(id:number,placement:T)=>NativeWorldActor|null}){if(count>=17)return null;if(worldFlags&0x100000){owners.preload(characterId);return null;}return owners.allocate(characterId,placement);}
export async function createNativeCharacterWithPreloadAsync<T>(worldFlags:number,count:number,characterId:number,placement:T,owners:{preload:(id:number)=>Promise<void>;allocate:(id:number,placement:T)=>NativeWorldActor|null}){if(count>=17)return null;if(worldFlags&0x100000){await owners.preload(characterId);return null;}return owners.allocate(characterId,placement);}
/** 06BCF0 downstream owners. Required functions may not be empty success
 * stubs:0247F0 allocates class/state/model/body;022920 is the debug branch;
 * BCB40/BCAA0/0482D0 mutate the SAME actor returned by that allocator. */
export type NativeCharacterFactory={debug:boolean;resolveName:(name:string)=>number;create:(p:{kind:3;characterId:number;position:[number,number,number];heading:number})=>NativeWorldActor|null;debugFind:(id:number)=>NativeWorldActor|null;configure:(actor:NativeWorldActor,mode:0|2,position:Position)=>void;modelReady:(actor:NativeWorldActor,heading:number)=>void;bindPlacement:(actor:NativeWorldActor,record:Uint8Array)=>void;enter:(actor:NativeWorldActor,record:Uint8Array)=>void};
export function decodeNativePlacedCharacter(record:Uint8Array,resolveName:NativeCharacterFactory['resolveName']){
 if(record.length<3152)throw Error('Native POST_ENM3152 required');
 const view=new DataView(record.buffer,record.byteOffset,record.length),text=record.subarray(2560,2592),end=text.indexOf(0);
 if(end<0)throw Error('Native character name unterminated');
 const characterId=resolveName(new TextDecoder('shift_jis',{fatal:true}).decode(text.subarray(0,end)));
 const position:[number,number,number]=[view.getFloat32(80,true),view.getFloat32(84,true),view.getFloat32(88,true)];
 const f=Math.fround,heading=f(f(view.getInt16(2592,true)*f(6.2831855))/360);
 return {kind:3 as const,characterId,position,heading};
}
export async function createNativePlacedCharacterAsync(record:Uint8Array,chunk:number,owner:Omit<NativeCharacterFactory,'create'|'debugFind'>&{create:(p:Parameters<NativeCharacterFactory['create']>[0])=>Promise<NativeWorldActor|null>;debugFind:(id:number)=>Promise<NativeWorldActor|null>}){
 const request=decodeNativePlacedCharacter(record,owner.resolveName);
 if(request.characterId<=0)return null;
 const actor=owner.debug?await owner.debugFind(request.characterId):await owner.create(request);if(!actor)return null;
 const v=new DataView(record.buffer,record.byteOffset,record.length);
 owner.configure(actor,record[2600]&1?0:2,request.position);if(actor.model)owner.modelReady(actor,request.heading);v.setInt32(3124,v.getInt8(752),true);v.setInt16(3120,chunk,true);v.setInt16(3144,v.getInt16(2596,true),true);v.setInt16(3146,v.getInt16(2598,true),true);owner.bindPlacement(actor,record);owner.enter(actor,record);return actor;
}
export function createNativePlacedCharacter(record:Uint8Array,chunk:number,owner:NativeCharacterFactory){
 const request=decodeNativePlacedCharacter(record,owner.resolveName);
 if(request.characterId<=0)return null;
 const actor=owner.debug?owner.debugFind(request.characterId):owner.create(request);if(!actor)return null;
 const v=new DataView(record.buffer,record.byteOffset,record.length);
 owner.configure(actor,record[2600]&1?0:2,request.position);if(actor.model)owner.modelReady(actor,request.heading);
 v.setInt32(3124,v.getInt8(752),true);v.setInt16(3120,chunk,true);v.setInt16(3144,v.getInt16(2596,true),true);v.setInt16(3146,v.getInt16(2598,true),true);
 // Native record pointers3128/3136 become the retained record sidecar.
 owner.bindPlacement(actor,record);owner.enter(actor,record);return actor;
}

type Position=readonly [number,number,number];
type ControllerProfile={left:number;right:number;action:number};
type StandardHit={priority:number;damage:number;bearing:number;origin:Position;powered:boolean;selection:number;deathRescueTicks?:number};
type ClassZeroFrame={clock:NativeWorldClock;pose:NativeModelPose;motion:NativeModelMotion;collision:NativeMapCollision;player:NativePoolActor|null;chasers:Readonly<NativePlayerOwners['chasers']>;actors:()=>Iterable<NativeWorldActor>;pool:readonly NativePoolActor[];controllers:Readonly<NativePlayerOwners['controllers']>;scissorCharge?:()=>void;shotOrigin?:Position;propagateShock:(actor:NativePoolActor,direct:boolean)=>void;notifyHit:(actor:NativePoolActor,bearing:number,radius:number)=>void;claimControl:(controller:PlacedEnemyController)=>void;releaseControl:()=>void;controlInput?:NativePlayerStartupGlobals;impact?:(position:Position,selection:number,damaging?:boolean)=>void;weakShot?:{show:()=>void;charge:()=>void;spark:(position:Position)=>void};enemyEffect?:(id:number,position:WorldPoint,heading:number)=>NativeEmitterHandle|undefined;contactProjectiles?:Pick<NativeEnemyProjectilePool<unknown>,'attachBall'|'detachBall'|'attachFlying'|'detachFlying'|'hasFlyingCharge'|'advanceFlyingCharge'|'startHazardSplash'>;flyingWindupTicks?:number;flyingProjectileSpeeds?:readonly[number,number];flyingApproachSpeed?:number;blast?:(actor:NativePoolActor,radius:number,mask:number,damage:number)=>void;defeat?:{effect:(position:Position,selection:number)=>void;drop?:(actor:NativePoolActor,weak:boolean,kind:PlacedEnemyKind|9|12)=>void;experience:(amount:number,weak:boolean)=>void;record:(actor:NativePoolActor,kind:PlacedEnemyKind|15)=>void}};
type ClassZeroAi={selection:NativeAiSelection;random:NativeRandom;difficulty:()=>0|1|2;levelSetting:()=>number;maximumHealth:()=>number;scanDisabled:()=>boolean};
function enemyActionQueue(actor:NativePoolActor):NativeAiQueueState{
 return {readIndex:0,count:0,commands:new Int32Array(64),arguments:new Int16Array(64),extras:new Int16Array(64),history:new Int32Array(8),
  variables:new Int16Array(actor.work.buffer,actor.work.byteOffset+236,8)};
}
/** 03D810 decrements the eight shared controller timers before the hit callback. */
function advanceEnemyTimers(timers:Float32Array,clock:NativeWorldClock){
 for(let i=0;i<timers.length;i++)if(timers[i]>0)timers[i]=Math.max(0,f(timers[i]-f(clock.normalizedDelta*f(.5))));
}
/** 003C90 shares target classification and row predicates across classes. */
function chooseEnemyActions(actor:NativePoolActor,target:NativePoolActor,ai:ClassZeroAi,queue:NativeAiQueueState,
 squared:number,firstSelection:boolean,obscured:()=>boolean,emit:(action:AiAction)=>void){
 const model=actor.model!,other=target.model!,work=actor.workView;
 const from:WorldPoint=[...model.position],to:WorldPoint=[...other.position];
 const back=nativeAngleDifference(other.heading,nativeBearing(to,from));
 const front=nativeAngleDifference(model.heading,nativeBearing(from,to));
 const weak=work.getInt16(80,true)<Math.trunc(work.getInt16(82,true)/2),state=target.u16(36),action=work.getUint16(190,true);
 const targetMode=target.characterId>=1&&target.characterId<=3?(weak?1:0):target.characterId===5?(weak?3:2):4;
 queue.readIndex=queue.count=0;
 ai.selection.select({characterId:actor.characterId,targetMode,difficulty:ai.difficulty(),distanceSquared:squared,
  near:work.getFloat32(192,true),far:work.getFloat32(196,true),roll:()=>ai.random.inclusive(1,100),
  condition:(id,operand)=>{
   switch(id){
    case 0:case 5:return false;
    case 1:return ai.levelSetting()===1&&ai.maximumHealth()>1;
    case 2:return state!==1&&!!(target.stageFlags&1)&&target.characterId===5;
    case 3:return ai.levelSetting()===ai.maximumHealth();
    case 4:return state>=9&&state<=11;
    case 6:return state===1&&ai.levelSetting()===0;
    case 7:return obscured();
    case 9:return front>f(.61086529)&&front<f(2.0943952);
    case 10:return front<f(-.61086529)&&front>f(-2.0943952);
    case 11:return firstSelection;
    case 12:return nativeAiAngleWithin(back,1.2217306,-1.2217306);
    case 13:return nativeAiAngleWithin(back,Math.PI,-1.2217306);
    case 14:return nativeAiAngleWithin(back,1.2217306,Math.PI);
    default:return nativeAiWorkCondition(queue.variables,id,operand);
   }
  },criterion:id=>nativeAiActionCriterion(id,action),
 },emit);
}
type EnemyAttack={boneA:number;boneB:number;radii:readonly [number,number,number];playCue:(id:number)=>void;
 retainCue?:(id:number,position:()=>WorldPoint)=>{stop():void}|undefined};
type GrenadeOwner=Pick<NativeEnemyGrenades<unknown>,'has'|'attach'|'launch'|'drop'|'release'|'reserveNext'|'selfBlast'>;
export const NATIVE_GRENADE_ENEMY_TYPE=11;
// 0285C0 keeps the two metal portraits distinct. 03F350 normalizes their
// controller constructors to the same classes as the ordinary variants.
export function nativeOrdinaryEnemy(type:number){return type===6||type===34;}
export function nativeGrenadeEnemy(type:number){return type===NATIVE_GRENADE_ENEMY_TYPE||type===36;}
export const NATIVE_SCOUT_ALARM_CUE=168;
export const NATIVE_AUTHORED_WAIT_CUE=1168;
export function nativeScoutEnemy(type:number){return type===9||type===35;}
export const NATIVE_JUMP_ENEMY_TYPE=16;
/** 0285C0's portrait/style IDs for classes with a live controller. */
export function nativeControlEnemyStyle(type:number){
 switch(type){
  case 6:return 0;
  case 9:return 1;
  case NATIVE_GRENADE_ENEMY_TYPE:return 2;
  case NATIVE_JUMP_ENEMY_TYPE:return 3;
  case 17:return 4;
  case 19:return 5;
  case 20:return 6;
  case 21:return 7;
  case 34:return 23;
  case 35:return 24;
  case 36:return 25;
  case 37:return 26;
  case 38:return 27;
  case 39:return 28;
  case 70:return 34;
  case 71:return 35;
  default:return -1;
 }
}
export const NATIVE_RAMPAGE_ENEMY_TYPE=20;
export function nativeBallEnemy(type:number){return type===19||type===38||type===71;}
export const NATIVE_BALL_CUES=[81,101,228,50004,50017,50018,50022,50024,50025,50027,50028] as const;
export const NATIVE_BALL_FALL_MODEL=302;
export const NATIVE_BALL_FALL_EFFECT=141;
export function nativeFlyingEnemy(type:number){return type===21||type===39;}
export const NATIVE_FLYING_CUES=[81,101,249,50003,50004,50017,50018,50019,50022,50024,50027,50028] as const;
export const NATIVE_FLYING_APPROACH_MODEL=311;
export const NATIVE_RAMPAGE_WAKE_MODEL=276;
export const NATIVE_RAMPAGE_SWING_MODEL=299;
export const NATIVE_RAMPAGE_CAPTURE_MODEL=300;
export const NATIVE_ENEMY_NOTICE_MODEL=324;
export const NATIVE_RAMPAGE_CUES=[81,101,156,257,258,261,264,829,50002,50006,50017,50018,50022,50023,50024,50025,50027,50028,50029] as const;
export const NATIVE_JUMP_ATTACK_MODEL=265;
export const NATIVE_JUMP_ATTACK_CUES=[81,101,192,193,50002,50017,50018,50019,50022,50024,50027] as const;
export const NATIVE_JUMP_CHAIN_EFFECT=49;
export const NATIVE_JUMP_CHAIN_CUE=50010;
export const NATIVE_GUARD_ATTACK_MODELS=[303,304] as const;
export const NATIVE_GUARD_ATTACK_CUES=[81,101,218,50002,50003,50004,50017,50018,50019,50022,50024,50027,50028] as const;
export function nativeShieldEnemy(type:number){return type===17||type===37||type===70;}
type PlacedEnemyKind=0|1|2|3|4|5|6|7;
export class NativeUnsupportedEnemyController extends Error {
 constructor(character:number){super('Native03DEA0 unverified enemy class for character '+character);}
}
type ScoutAlarm=(position:()=>WorldPoint)=>{stop():void};
type SequenceActorPool=Pick<NativeActorPool<unknown>,'allocate'|'lifecycle'>;
export const NATIVE_RESCUE_HEALTH_MODEL=329;
export const NATIVE_RESCUE_HIT_EFFECT=105;
export const NATIVE_RESCUE_HIT_CUES=[101,892] as const;
export function nativeRescueKind(type:number){return type===0x5d?17:type===0x70?18:type===0x60?20:type===0x68?21:null;}
// 0285C0 class 16 is remapped to 15 by 03DEA0 before construction.
const nativePassiveNpc=(type:number)=>type===0x54||type===0x59;
export const NATIVE_CLASS_ZERO_SHOCK_MODEL=301;
export const NATIVE_CLASS_ZERO_SHOCK_EFFECTS=[48,134] as const;
export const NATIVE_SHOCK_CONDUCTION_CUE=1106;
export const NATIVE_SHOCK_FLOOR_EFFECT=93;
type ConductiveSurface=6|10;
type FloorShock={source:NativePoolActor;generation:number;collision:NativeMapCollision;surface:ConductiveSurface;remaining:number};
type EnemyShock=ReturnType<typeof nativeEnemyShockTiming>&{effect:(id:number,position:Position,heading:number)=>NativeEmitterHandle|undefined;
 cue:(id:number,position:Position)=>void;startJumpShockCue?:(position:Position)=>{stop():void}|undefined;
 floorSparks?:(surface:ConductiveSurface,delta:number,emit:(position:WorldPoint)=>void)=>void};
type ShockAssets=EnemyShock&{allocate:()=>NativePoolActor|null;release:(actor:NativePoolActor)=>void};
type RescueVoice={stop:()=>void;done:Promise<unknown>};
type RescueAssets={kind:17|18|20|21;camera:()=>readonly[number,number];allocate:()=>NativePoolActor|null;release:(actor:NativePoolActor)=>void;
 voice:(position:WorldPoint)=>void;impact?:(position:Position)=>void};
/** 040CB0 publishes the PARAMS64 block used by 03CD50 and 040910. */
export function nativeEnemyShockTiming(params:DataView,base:number){
 const radius=Math.fround(params.getInt32(base+1272,true)/100),duration=params.getInt32(base+1276,true);
 const chainDuration=params.getInt32(base+1312,true),playerDamage=params.getUint16(base+1280,true),enemyDamage=params.getInt32(base+1284,true);
 if(radius<=0||duration<=0||duration>32767||chainDuration<=0||chainDuration>32767)throw Error('Native 040CB0 shock timing unavailable');
 return {radius,duration,chainDuration,playerDamage,enemyDamage};
}
const wait3Cycles=new Int32Array([30,0,0,0,11,0,75,0]);
const wait3Loop=new Int32Array([31,0,0,1,11,0,75,0]);
const classZeroFallback=new Int32Array([29,0,0,1,8,0,75]); // 02A300 sequence 1
const classZeroWaitVariants=new Map([[1,nativeWaitSequence(0)],[2,nativeWaitSequence(0)],
 [3,nativeWaitSequence(1)],[4,nativeWaitSequence(2)],[5,nativeWaitSequence(3)]]);
const grenadeReload=[100,101,102].map(semantic=>Int32Array.of(29,semantic,0,0,11,0,75));
const grenadeThrows=[17,23,28].map((semantic,index)=>Int32Array.of(25,4,50002+index,28,semantic,0,0,11,0,75));
const grenadeDeath=[63,66].map(semantic=>Int32Array.of(28,semantic,0,0,11,0,64,59,23,0,0,24,162,8,25,75));
const authoredLanding=Int32Array.of(52,29,77,0,1,8,1,49,29,78,0,0,11,0,75);
const authoredCueWait=Int32Array.of(25,5,NATIVE_AUTHORED_WAIT_CUE,29,84,0,1,11,0,75); // 039AC0(109) → 02A300(21)
const classZeroTimedIdle=new Int32Array([29,0,0,1,11,0,75]); // 02A450 sequence 9
const authoredTimerWait=Int32Array.of(29,0,0,1,10,75); // 039AC0(94) → 02A300(8)
const rampageWake=Int32Array.of(24,258,28,150,0,1,61,NATIVE_RAMPAGE_WAKE_MODEL,0,0,0,62,0,0,0,8,8,75);
const rampageSideStrikes=[17,18].map((semantic,side)=>Int32Array.of(
 25,4,50002,61,NATIVE_RAMPAGE_SWING_MODEL,0,0,0,62,side,0,1,29,semantic,0,0,11,0,63,0,75));
const rampageChargeReady=Int32Array.of(24,264,29,23,0,1,34,0,0,18,9,0,75);
const rampageStraightCharge=Int32Array.of(69,300,34,0,0,29,24,0,1,21,1,46,9,0,75);
const rampageRecover=Int32Array.of(26,0,0,0,11,0,75);
const rampageEvade=[152,151].map(semantic=>Int32Array.of(24,257,29,semantic,0,1,34,0,0,18,11,0,75));
const rampageReach=Int32Array.of(25,4,50006,28,37,0,0,11,0,75);
const rampageCapture=Int32Array.of(24,261,28,38,0,0,61,NATIVE_RAMPAGE_CAPTURE_MODEL,0,0,0,62,0,0,0,11,0,75);
const rampageRelease=Int32Array.of(27,0,0,2,11,0,75);
const rampageReactionActions=new Set([55,23,25,39,28,29,27,43,44,47,84,54,11,12,15,49]); // 211FA0
const classZeroSwing=new Int32Array([25,4,50003,28,23,0,0,11,0,75]); // sequence 40, 2DF750
const classThreeSwipe=Int32Array.of(25,4,50002,28,17,0,0,11,0,75); // 039AC0(11) -> 02A300(39)
const classThreeSwing=Int32Array.of(24,192,34,0,0,28,110,0,0,8,21,44,0,11,0,28,111,0,1,8,4,47,28,23,0,0,
 24,193,61,NATIVE_JUMP_ATTACK_MODEL,0,0,0,62,0,0,0,11,0,45,75); // 069990 -> 029200(8)
const classThreeWait=Int32Array.of(29,40,0,1,11,0,75); // 069990 -> 02A400(2)
const classThreeGuard=Int32Array.of(28,109,0,0,11,0,75); // 039AC0(53) -> 02A400(20)
// 0691D0 uses the common 02A300 sequence banks 40, 41 and 102.
const flyingAttacks=[Int32Array.of(25,4,50003,28,23,0,0,11,0,75),
 Int32Array.of(25,4,50004,28,28,0,0,11,0,75),Int32Array.of(28,148,0,0,11,0,75)];
const flyingAccessoryClips=new Map([[14,3],[55,3],[26,2],[27,2],[47,2],[49,2],[25,1],[28,1],[39,1]]); // 068DC0.
const flyingWindup=Int32Array.of(28,118,0,0,34,1,0,18,11,0,28,33,0,1,9,0,75); // 02A300 bank 101
const flyingApproach=Int32Array.of(61,NATIVE_FLYING_APPROACH_MODEL,0,0,0,62,0,0,1,34,0,0,29,149,0,1,21,1,75); // bank 103
// 066A40 selects sequence banks 88, 89, 41 and 86 from 2E19C0.
const ballAttacks=[Int32Array.of(28,18,0,0,11,0,75),Int32Array.of(28,24,0,0,11,0,75),
 Int32Array.of(25,4,50004,28,28,0,0,11,0,75)];
const ballRetreat=Int32Array.of(28,117,0,0,11,0,75);
const ballTrack=Int32Array.of(34,1,0,29,73,0,1,18,11,0,75); // 02A300 bank 31
const ballWindup=Int32Array.of(28,17,0,0,34,1,0,18,11,0,75); // bank 87
const ballRoll=Int32Array.of(73,228,29,59,0,1,11,0,69,500,34,0,0,29,60,0,1,21,1,46,9,0,74,75); // bank 90
const ballForcedFall=[
 Int32Array.of(73,228,68,28,56,0,0,59,NATIVE_BALL_FALL_EFFECT,0,0,61,NATIVE_BALL_FALL_MODEL,0,0,0,62,1,0,1,11,0,44,0,55,28,57,0,1,8,1,62,0,0,1,48,74,75),
 Int32Array.of(73,228,68,28,59,0,0,59,NATIVE_BALL_FALL_EFFECT,0,0,62,1,0,1,11,0,44,0,55,28,60,0,1,8,1,61,NATIVE_BALL_FALL_MODEL,0,0,0,62,0,0,1,48,74,75),
]; // 029380 uses 2E16D0/2E1630.
const ballForcedFallActions=new Set([0,2,27,43,44]); // 066600's 0x180008000005 mask.
const shieldGuard=Int32Array.of(28,113,0,0,11,0,75); // 06A120(20) -> 02A300(83)
const shieldlessIdle=Int32Array.of(27,0,0,0,11,0,75); // 06A120(2) -> 02A300(3)
const shieldlessStrikes=[17,23,28].map((motion,i)=>Int32Array.of(
 25,4,50002+i,28,motion,0,0,61,NATIVE_GUARD_ATTACK_MODELS[i===0?1:0],0,0,0,62,i===2?1:0,0,0,11,0,75)); // 02A300(42–44)
const trackingSteps=[7,6].map(clip=>Int32Array.of(19,28,clip,0,0,11,0,75)); // 029420(0/1)
const authoredLeap=Int32Array.of(54,34,0,0,56,28,85,0,0,53,44,0,8,0,11,0,28,86,0,1,50,52,8,1,49,57,
 28,87,0,0,45,11,0,75); // 039AC0(62,2) -> 02A400(16)
const authoredDropLeap=Int32Array.of(54,34,0,0,56,28,88,0,0,53,44,0,11,0,28,89,0,1,50,52,8,1,49,57,
 28,90,0,0,45,11,0,75); // 039AC0(62,0) -> 02A400(17)
const classZeroFlinch=[new Int32Array([28,52,0,0,11,0,75]),new Int32Array([28,53,0,0,11,0,75])];
const classZeroFalls=[new Int32Array([28,62,0,0,11,0,75]),new Int32Array([28,65,0,0,11,0,75])];
const classZeroDeath=new Int32Array([28,63,0,0,11,0,75]);
const classZeroFinisherHold=Int32Array.of(65,28,63,0,0,8,-1,75); // 039AC0(39) → 02A300(61)
// 2E15C0/2E1550 launch and landing clips; 02A400 maps recovery 13/14.
const classZeroLaunch=[[56,57,58],[59,60,61]].map(([launch,air,land])=>new Int32Array([
 24,50017,44,0,51,28,launch,0,0,11,0,28,air,0,1,8,1,49,24,50018,28,land,0,0,11,0,75]));
const classZeroRecover=[64,67].map(clip=>new Int32Array([29,clip,0,0,11,0,75]));
const hazardRecovery=Int32Array.of(52,55,70,1,29,77,0,1,8,100,75); // 02A300 bank 74
const classZeroShock=new Int32Array([29,49,0,1,9,0,75]);
const classZeroShockRecovery=new Int32Array([29,51,0,0,11,0,75]);
const rescueIdle=Int32Array.of(27,0,0,0,11,0,75); // 02A300(3)
const rescueDeath=Int32Array.of(28,145,0,0,11,0,28,146,0,0,11,0,28,147,0,0,11,0,75); // 02A300(60)
const scoutAlert=Int32Array.of(29,92,0,1,11,0,75); // 06AA40(31) → 0294A0(0) → sequence 18.
const npcCharacters=new Map([[0,1],[1,4],[2,5],[18,84],[19,85],[12,93],[77,94],[6,119],[15,123],[10,122]]); // B2990 table at 2344D0.
const rescueTargetDeferredActions=new Set([25,26,27,28,29,39,43,44,47,49]); // 042B40's 0x298803E000000 mask.
const sightDeferredActions=new Set([23,24,25,26,27,37,43,44,47,49,92]); // 0398F0.
const noticeDeferredActions=new Set([25,26,27,37,38,47]); // 035F30's 0x80600E000000 mask.
const waitMotionIds=new Map([[5,1],[6,40],[7,45],[8,46],[9,68],[11,47],[12,48],[13,80],[14,81],[15,82]]);
const f=Math.fround;
const classThreeRecoilActions=[2,4,7,8,9,10,18,19,23,53]; // 0698DB mask 0x200000008C0794.
/** 041380 resolves logical voice/cue IDs through the controller's PARAMS block. */
export function nativePlacedEnemyCue(params:DataView,base:number,id:number,kind:PlacedEnemyKind|9){return id>=50000?params.getInt32(base+1344+124*kind+4*(id-50000),true):id;}
export function nativeClassZeroCue(params:DataView,base:number,id:number){return nativePlacedEnemyCue(params,base,id,0);}

/** Supported placed controllers use the same actor work, body and motion channels. */
class PlacedEnemyController {
 readonly actor:NativePoolActor;
 get cameraEnabled(){return this.automaticAiEnabled;}
 readonly profile:ControllerProfile[];
 heading:number;
 updates=0;
 private readonly turn=f(Math.PI/4);
 private smoothedHeading:number;
 private readonly basis=Float32Array.of(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1);
 private readonly bone=new Float32Array(3);
 private readonly timers=new Float32Array(8);
 private authoredTimerPresets?:Float32Array;
 private readonly floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly sequence:NativeAiSequenceState={words:null,pc:0,lastOpcode:0,delay:0,initialDelay:0,timers:new Float32Array(8),timerIndex:0,variables:new Int16Array(8),propagateMotion:false};
 private commands:Array<{command:number;argument:number;extra:number}>|null=null;
 private cursor=0;
 private repeats=0;
 private waitTicks:number|null=null;
 private scriptPoint:{position:Position;action:33|34|72}|null=null;
 private patrolBoundary:{center:Position;radius:number}|null=null;
 private patrolOrigin:Position=[0,0,0];
 private patrolDestination:Position|null=null;
 private state=1;
 private target:NativePoolActor|null=null;
 private targetGeneration=0;
 // undefined means mode 0, null means mode 3 with a null +32 pointer.
 private assignedTarget?:{actor:NativePoolActor;generation:number}|null;
 private readonly aiOwner?:ClassZeroAi;
 private readonly attack?:EnemyAttack;
 private readonly grenades?:GrenadeOwner;
 private readonly kind:PlacedEnemyKind|15;
 private readonly rampage:boolean;
 private capture?:{victim:NativePoolActor;generation:number;pose:NativeModelPose;basis:Float32Array};
 private shieldAttached=false;
 private shieldInitialized=false;
 private readonly sequencePool?:SequenceActorPool;
 private readonly sequenceModels=new Map<number,{actor:NativePoolActor;generation:number}>();
 private actionImpulse:{x:number;y:number;lift:number;active:boolean;direct:boolean}|null=null;
 private trackingPoint:Position|null=null;
 private moveFacing:0|1|null=null;
 private facingLocked=false;
 private sequenceSpeed=1;
 private passThrough=false;
 private readonly rescue?:RescueAssets;
 private rescueStarted=false;
 private scriptRetired=false;
 private rescueHealthVisible=false;
 private rescueHealthTier=3;
 private rescueHealthActor?:{actor:NativePoolActor;generation:number};
 private grenadeAim:0|1|2|null=null;
 private grenadeWindup=false;
 private grenadeReserveTicks=-1;
 private grenadeBlastArmed=true;
 private grenadeDropArmed=false;
 private deathSmoke?:NativeEmitterHandle;
 private deathSequenceEffect?:NativeEmitterHandle;
 private damageNotice:{heading:number;idle:boolean;remaining:number}|null=null;
 private throwingGrenade=false;
 private readonly shockAssets?:ShockAssets;
 private shockVisuals?:{pendingEmitter?:number;primary?:NativeEmitterHandle;attached?:NativeEmitterHandle;voice?:{stop():void};child?:{actor:NativePoolActor;generation:number};};
 private readonly approachRadius:number;
 private readonly rescueApproachRadius:number;
 private readonly targetRadius:number;
 private readonly weakPointDamage:number;
 private readonly defeatExperience:number;
 private readonly noticeRadius:number;
 private readonly queue:NativeAiQueueState;
 private firstAiSelection=true; // 03E790 writes 0x0100 at controller +4752.
 private sightWarmup=true; // 03E790 sets +1689 and 038F60 clears it after updating.
 private cautiousSight=false;
 private landingQuietTicks=0;
 private readonly sightCone:number;
 private readonly sightRange:number;
 private readonly sightNear:number;
 private readonly alertSightRange:number;
 private readonly sightRetentionTicks:number;
 private sightLossEnabled=true;
 private acceptsCombatNotice=true; // 03E790 initializes +4754, consumed by 035F30.
 private automaticAiEnabled=true; // +3233 gates the autonomous action queue.
 private ambientAlerts=true; // +3234 gates 035F30 and 037E60.
 private sightDelay:number|undefined;
 private sight?:{phase:2|3|5;ticks:number;point?:Position};
 private sightReturn?:{point:Position;section:number;cursor:number};
 private notice?:{actor:NativePoolActor;generation:number;ticks:number;closing:boolean};
 private allyNotice?:{actor:NativePoolActor;generation:number;position:Position;waiting:boolean};
 private readonly noticeBasis=Float32Array.of(6,0,0,0,0,6,0,0,0,0,6,0,0,0,0,1);
 private alertedByAlly=false;
 private readonly startScoutAlarm?:ScoutAlarm;
 private scoutAlarm?:{stop():void};
 private scoutAlarmMode:0|1|3=0;
 private scoutAlertQueued=false;
 private enteredPlayerCombat=false;
 private resumeAction:0|2|32|60=0;
 private controlRunTicks=0;
 private readonly controlAttack:number;
 readonly controlStyle:number;
 private decoy:{actor:NativePoolActor;generation:number;position:Position;remaining:number;started:boolean}|null=null;
 private decoyProbesPath=true; // 03E790 initializes controller +1657.
 private approach:{left:number;repath:number;nearLeft:number;nearSquared:number;outerSquared:number;goal:Position;gain:number;fast:boolean;probePath:boolean;lastX:number;lastY:number}|null=null;
 private approachStartsWaiting=true; // 03E790 initializes +1656 to 1.
 private targetPursuit?:{waiting:boolean;gait:number;nearBudget:number};
 private facingTarget:{left:number}|null=null;
 private predictiveAim?:{actor:NativePoolActor;generation:number;left:number;minimum:number;lead:number;speed:number;
  last:WorldPoint;point:WorldPoint;history:Float32Array;fixedDuration:boolean};
 private ballAimSpeed=1; // 03EA90, updated by the projectile launch at 0662F2.
 private flyingAimSpeed=1; // 03EB40; 0685C0 publishes the attached projectile's launch speed.
 private flyingProjectileMask=2049; // 03E790; 0691D0(53) narrows this to player targets.
 private ballWeakTicks=0;
 private ballRollQueued=false;
 private ballRollTicks=0;
 private swinging=false;
 private attackDamage=0;
 private attackKind=7;
 private readonly cueSlots=new Int32Array(8).fill(-1);
 private retainedSequenceCue?:{stop():void};
 private readonly attackEnds=new Float32Array(6);
 private removalDelay=30;
 private effectPending=false;
 private pendingHit:StandardHit|null=null;
 private pendingDamage=0;
 private reinforcementDefeat=false;
 private finisherRelease=false;
 private suppressAutomaticActions=false;
 private hitEffectCooldown=0;
 private hitReaction=false;
 private layeredReaction=false;
 private hitFromBehind=false;
 private hitSelection=0;
 private weakDefeat=false;
 private deathTimeout=0;
 private launch:{x:number;y:number;lift:number;lastVertical:number;zeroTicks:number;active:boolean;bounce:boolean;ball?:{holdMomentum:boolean}}|null=null;
 private sampleLandingFloor=false;
 private hazardFall=false;
 readonly releaseActor:()=>void;
 constructor(actor:NativePoolActor,tuning:DataView,releaseActor:()=>void,aiOwner?:ClassZeroAi,attack?:EnemyAttack,shockAssets?:ShockAssets,grenades?:GrenadeOwner,rescue?:RescueAssets,
  sequencePool?:SequenceActorPool,kind:PlacedEnemyKind|15=0,startScoutAlarm?:ScoutAlarm,rampage=false,controlStyle=-1){
  this.actor=actor;
  this.grenades=grenades;
  this.rescue=rescue;
  this.sequencePool=sequencePool;
  this.kind=kind;
  if(kind===15)this.removalDelay=0; // 03E640 replaces 03E790's 30-sample delay.
  this.controlStyle=controlStyle;
  this.controlAttack=11+Math.max(0,Math.min(4,tuning.getInt16(220,true)-1));
  this.rampage=rampage;
  this.startScoutAlarm=startScoutAlarm;
  this.queue=enemyActionQueue(actor);
  this.releaseActor=releaseActor;
  this.aiOwner=aiOwner;
  this.attack=attack;
  this.shockAssets=shockAssets;
  this.sightCone=tuning.getInt16(18,true);
  this.sightRange=tuning.getInt16(22,true);
  this.sightNear=tuning.getInt16(24,true);
  this.alertSightRange=tuning.getInt16(26,true);
  this.sightRetentionTicks=(60*tuning.getInt16(28,true)<<16)>>16;
  this.approachRadius=f(tuning.getInt16(30,true)/105);
  this.rescueApproachRadius=f(tuning.getInt16(30,true)/125);
  this.targetRadius=f(tuning.getInt16(30,true)/100);
  this.weakPointDamage=tuning.getInt16(34,true);
  this.noticeRadius=f(tuning.getInt16(20,true)/100);
  this.defeatExperience=tuning.getInt16(56,true);
  this.heading=actor.model!.heading;
  this.smoothedHeading=this.heading;
  this.profile=Array.from({length:46},(_,index)=>nativeEnemyHitProfile(tuning,index));
 }
 placeHeading(heading:number){this.heading=this.smoothedHeading=heading;}
 setPatrolOrigin(x:number,y:number){this.patrolOrigin=[x,y,0];}
 get targetingPlayer(){return this.state===3;}
 scriptDefeated(){return this.actor.workView.getInt16(190,true)===29;}
 armScriptSightDelay(){
  if(!this.rampage)throw Error('Native B0B00 sight delay controller variant unavailable');
  this.sightDelay=1920;
 }
 get targetDisabled(){return this.scriptRetired||!!this.rescue&&this.actor.workView.getInt16(190,true)===29;}
 private get nativeKind(){return this.rampage?6:this.kind;}
 private motionClip(semantic:number){return nativeEnemyMotionClip(this.rescue?.kind??this.nativeKind,semantic,!this.shieldAttached);}
 assignTarget(actor:NativePoolActor|null){
  this.assignedTarget=actor?{actor,generation:actor.allocationGeneration}:null;
 }
 private useTarget(actor:NativePoolActor|null){
  this.target=actor;
  this.targetGeneration=actor?.allocationGeneration??0;
 }
 private get liveTarget(){
  const target=this.target;
  return target?.serial&&target.allocationGeneration===this.targetGeneration?target:null;
 }
 /** 037900/0385E0/0376A0. A priority-zero offer may be recorded, but
  * cannot become a reaction. A stronger contact can replace it that tick. */
 offerStandardHit(source:Position|null,origin:Position,region:number,damage:number,powered:boolean,selection=0){
  const model=this.actor.model,profile=this.profile[region];
  if(!model||!profile)throw Error('Native 037900 hit region unavailable');
  if(![0,1,2,3,4,5,6,8].includes(selection))throw Error('Native 037900 attack kind unavailable: '+selection);
  const resistance=this.actor.workView.getInt16(210+2*selection,true);
  const priority=this.shieldAttached&&(region===3||region===4)?resistance?profile.action:0:
   nativeClassZeroHitPriority(profile,model.heading,nativeBearing([...model.position],[...origin]),resistance);
  if((this.pendingHit?.priority??-1)>=priority)return false;
  const first=this.pendingHit===null;
  const from=source??model.position;
  const bearing=from[0]===origin[0]&&from[1]===origin[1]?0:nativeBearing([...from],[...origin]);
  this.pendingHit={priority,damage,bearing,origin:[...origin],powered,selection};
  return first;
 }
 /** 0377E0 overrides any pending lower-priority contact with kind 9. */
 offerChainShock(source:Position,damage:number){
  const model=this.actor.model!,action=this.actor.workView.getInt16(190,true);
  if(action===49||action===92||(this.pendingHit?.priority??-1)>=10)return;
  const origin:Position=[...model.position];
  const bearing=origin[0]===source[0]&&origin[1]===source[1]?0:nativeBearing([...origin],[...source]);
  this.pendingHit={priority:10,damage,bearing,origin,powered:false,selection:9};
 }
 offerBlast(source:Position,damage:number,selection=8){
  if((this.pendingHit?.priority??-1)>=10)return;
  const origin:Position=[...this.actor.model!.position];
  const bearing=nativeBearing([...origin],[...source]);
  this.pendingHit={priority:10,damage,bearing,origin,powered:false,selection};
 }
 /** 03FF60 → +176/0377E0 places melee contact in the shared priority queue. */
 offerEnemyMelee(source:Position,origin:Position,damage:number){
  if((this.pendingHit?.priority??-1)>=10)return;
  const bearing=source[0]===origin[0]&&source[1]===origin[1]?0:nativeBearing([...source],[...origin]);
  this.pendingHit={priority:10,damage,bearing,origin:[...origin],powered:false,selection:7};
 }
 /** 03FF60 passes the contact point for both incoming positional arguments. */
 offerHeavyImpact(impact:Position,damage:number){
  if((this.pendingHit?.priority??-1)>=10)return;
  const origin=this.actor.model!.position;
  const bearing=origin[0]===impact[0]&&origin[1]===impact[1]?0:nativeBearing([...origin],[...impact]);
  this.pendingHit={priority:10,damage,bearing,origin:[...impact],powered:false,selection:10};
 }
 /** 03FF60 resolves the target controller and selects its fixed-priority
  * melee slot. Kinds 15 and 16 bypass the gun's susceptibility table. */
 offerScissorHit(source:Position,origin:Position,damage:number,selection:15|16){
  if(this.rescue)throw Error('Native0371A0 scissor response unavailable for rescue controller');
  if((this.pendingHit?.priority??-1)>=10)return false;
  const from=this.actor.model!.position;
  const bearing=from[0]===source[0]&&from[1]===source[1]?0:nativeBearing([...from],[...source]);
  const first=this.pendingHit===null;
  this.pendingHit={priority:10,damage,bearing,origin:[...origin],powered:selection===16,selection};
  return first;
 }
 /** 04A170 → 03FF60(17) enters the same fixed-priority hit slot. */
 offerFinisherHit(source:Position,damage:number){
  this.requireFinisherReaction();
  if((this.pendingHit?.priority??-1)>=10)return false;
  const origin:Position=[...this.actor.model!.position];
  const bearing=origin[0]===source[0]&&origin[1]===source[1]?0:nativeBearing([...origin],[...source]);
  const first=this.pendingHit===null;
  this.pendingHit={priority:10,damage,bearing,origin,powered:false,selection:17};
  return first;
 }
 /** 03FB90 → 036AB0 runs on a separate player marker from the damage. */
 releaseFinisherTarget(){
  this.requireFinisherReaction();
  this.finisherRelease=true;
 }
 private requireFinisherReaction(){
  // Steam class 0–7 share virtual +0x178 (036A60) and +0xc0 (036AB0).
  if(this.rescue||this.nativeKind<0||this.nativeKind>7||this.nativeKind===2&&!this.grenades)
   throw Error('Native036A60/036AB0 finisher reaction unavailable for enemy class '+this.nativeKind);
 }
 /** 04DAF0 → 03FF60(12) queues a zero-damage interruption on the attacker. */
 offerDeathRescue(ticks:number){
  if((this.pendingHit?.priority??-1)>=10)return;
  if(!Number.isInteger(ticks)||ticks<=0)throw Error('Native03CC40 rescue stun duration unavailable');
  this.pendingHit={priority:10,damage:0,bearing:0,origin:[0,0,0],powered:false,selection:12,deathRescueTicks:ticks};
 }
 /** 038A60 subtracts queued damage before judging a held lock. The shared
  * virtual 608 rejects the two retired actions. */
 scissorLockLive(){
  const work=this.actor.workView,action=work.getInt16(190,true);
  return work.getInt16(80,true)>this.pendingDamage&&action!==28&&action!==29;
 }
 private restoreDefaultTarget(player:NativePoolActor|null){
  if(this.assignedTarget===undefined)return;
  this.assignedTarget=undefined;
  this.useTarget(player);
 }
 private consumeStandardHit(frame:ClassZeroFrame){
  const hit=this.pendingHit;
  if(!hit)return;
  const {actor}=this,work=actor.workView;
  if(work.getInt16(80,true)<=0||this.scriptRetired)return;
  if(hit.selection===17){ // 067A60 mask 0x39780 also passes kind 17 to 0371A0.
   // 0371A0 clears protection for kind 17 before dispatch.
   actor.stageFlags&=~1;
   if(this.state===8)frame.releaseControl();
   this.clearPrimaryActions();
   // Class 1/2/5/7's action dispatchers clear these movement bits
   // before 039AC0 installs the shared hold sequence.
   if(this.kind===1||this.kind===2||this.kind===5||this.kind===7)actor.physics!.flags&=0xdfef;
   this.hitFromBehind=Math.abs(nativeAngleDifference(actor.model!.heading,hit.bearing))>=f(Math.PI/2);
   this.hitSelection=17;
   this.weakDefeat=false;
   work.setInt16(190,39,true);
   this.hitReaction=true;
   this.startSequence(classZeroFinisherHold);
   this.pendingHit=null;
   this.pendingDamage=Math.min(999999,this.pendingDamage+hit.damage);
   return;
  }
  if(actor.stageFlags&1)return;
  if(hit.selection===12){
   this.pendingHit=null;
   if([49,92].includes(work.getInt16(190,true)))return;
   if(!this.shockAssets)throw Error('Native03CC40 rescue stun effect owner unavailable');
   this.clearPrimaryActions();
   this.hitReaction=true;
   this.startSequence(classZeroShock);
   this.sequence.variables[0]=hit.deathRescueTicks!;
   work.setInt16(190,49,true);
   if(this.state===3){this.state=1;this.useTarget(frame.player);}
   this.shockVisuals={pendingEmitter:this.rampage||this.kind===3?NATIVE_JUMP_CHAIN_EFFECT:NATIVE_CLASS_ZERO_SHOCK_EFFECTS[0]};
   return;
  }
  if(hit.selection===10){this.applyBallFallImpact(frame,hit);return;}
  if(this.kind===5&&[0,1,7].includes(hit.selection)){this.applyBallHit(frame,hit);return;}
  if(this.kind===5&&hit.priority&&![2,3,4,5,6,8,9,15,16].includes(hit.selection))
   throw Error('Native0371A0 class5 hit reaction unavailable: '+hit.selection);
  if(this.rampage){
   // 067A60 turns an ordinary contact into the wake action outside these
   // protected attacks/reactions. The triggering projectile does not deal HP damage.
   const action=work.getInt16(190,true);
   const ordinaryContact=hit.selection>17||!(235392&(1<<hit.selection));
   if(ordinaryContact&&!rampageReactionActions.has(action)){
    this.startRampageWake();
    this.pendingHit=null;
    return;
   }
   // Virtual +288 and +336 both tail-call +272 (038870) for this class.
   if(![0,1,2,5,6,7,9,15,16].includes(hit.selection))throw Error('Native067A60 class6 hit kind unavailable: '+hit.selection);
  }
  if(this.state===8)frame.releaseControl(); // 0371A0 calls virtual 576 before dispatching the hit.
  if(hit.selection===3&&this.grenades)this.grenadeDropArmed=true; // 040B50 arms before 038780 tests priority.
  if(this.kind===5&&(hit.selection===3||hit.selection===8)){
   const reacted=this.applyBallHeavyHit(frame,hit);
   if(hit.selection===3&&!this.hitEffectCooldown){
    if(!frame.impact)throw Error('Native0379A0 ball Scatter impact owner unavailable');
    frame.impact(hit.origin,3,reacted);this.hitEffectCooldown=4;
   }
   return;
  }
  if(!hit.priority&&hit.selection!==5){this.pendingHit=null;return;}
  if(hit.selection===5||hit.selection===6){
   let controlContact=false;
   if(hit.selection===5){
    if(this.kind===1)this.setScoutAlarm(false); // 03F9C0 calls 06ACA0 before dispatching 035D40.
    const action=work.getInt16(190,true);
    // 03F910 blocks a rolling ball; 03F930 blocks the rampage shock actions.
    if(hit.priority&&!(this.kind===5&&action===55)&&!(this.rampage&&(action===49||action===92))){
     if(this.kind===4&&hit.priority===3){
      if(work.getInt16(190,true)!==27)this.beginShieldGuard(); // 03F960
     }else{
      frame.claimControl(this);
      controlContact=true;
     }
    }
   }
   // 035D40 rejects priority zero and 041D00 rejects Detect as damage.
   // 0379A0 still emits a non-damaging contact.
   if(!this.hitEffectCooldown&&!(this.rampage&&work.getInt16(190,true)===55)){
    if(!frame.impact)throw Error('Native0379A0 non-damaging impact owner unavailable');
    frame.impact(hit.origin,hit.selection,controlContact);
    this.hitEffectCooldown=4;
   }
   this.pendingHit=null;
   return;
  }
  if(hit.selection===15||hit.selection===16){
   if(this.kind===5)this.applyBallScissorHit(frame,hit);
   else this.applyScissorHit(frame,hit);
   return;
  }
  if(hit.selection===4){
   this.applyDanceHit(frame,hit);
   return;
  }
  if(this.kind===5&&hit.selection===2&&work.getInt16(190,true)===55){
   // 041800 rejects direct shock during a roll. 0379A0 still emits the contact.
   if(!this.hitEffectCooldown){
    if(!frame.impact)throw Error('Native0379A0 ball shock impact owner unavailable');
    frame.impact(hit.origin,2,false);this.hitEffectCooldown=4;
   }
   this.pendingHit=null;
   return;
  }
  if(this.kind===4&&!hit.powered&&hit.priority===3&&
   (hit.selection===2||this.shieldAttached&&hit.selection<=1&&work.getInt16(190,true)!==23)){
   if(hit.selection!==2){
    if(!this.aiOwner)throw Error('Native069F20 shield hit RNG unavailable');
    this.aiOwner.random.inclusive(0,100);
   }
   this.beginShieldGuard();
   if(!this.hitEffectCooldown){
    if(!frame.impact)throw Error('Native0379A0 shield deflection effect owner unavailable');
    frame.impact(hit.origin,hit.selection,false);
    this.hitEffectCooldown=4;
   }
   this.pendingHit=null;
   return;
  }
  // 069D10 uses the bearing recorded by 0371A0 to block frontal blast contacts.
  if(this.kind===4&&hit.selection===8&&Math.abs(nativeAngleDifference(actor.model!.heading,hit.bearing))<f(Math.PI/2)){
   this.beginShieldGuard();
   this.pendingHit=null;
   return;
  }
  if(hit.priority>2&&!(this.shieldAttached&&hit.priority===3&&work.getInt16(190,true)===23&&hit.selection<=1)&&!(this.kind===5&&hit.selection===2)&&
   hit.selection!==3&&hit.selection!==7&&hit.selection!==8&&hit.selection!==9)throw Error('Native 0371A0 specialized enemy reaction unavailable');
  // 0371A0@37277 reduces a nonzero attack kind's priority 2 before dispatch.
  const weak=!this.rescue&&hit.selection===0&&hit.priority===2;
  const damage=weak?this.weakPointDamage:Math.trunc(Math.imul(hit.damage,work.getInt16(210+2*hit.selection,true))/100);
  if(this.kind===7&&work.getInt16(190,true)===55&&hit.selection===0&&!hit.powered){
   // 068F20 → 02BA00 applies HP damage without replacing the active approach or its model.
   this.weakDefeat=weak;
   if(weak){
    if(!this.attack||!frame.weakShot)throw Error('Native068F20 flying weak-shot owners unavailable');
    frame.weakShot.show();this.attack.playCue(50028);this.attack.playCue(101);frame.weakShot.charge();
   }else if(!this.hitEffectCooldown){
    if(!frame.impact)throw Error('Native0379A0 flying impact owner unavailable');
    frame.impact(hit.origin,0);this.hitEffectCooldown=4;
   }
   this.pendingHit=null;this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
   return;
  }
  if(this.rescue){
   if(hit.selection>3&&hit.selection!==7)throw Error('Native0371A0 rescue hit kind unavailable: '+hit.selection);
   this.hitFromBehind=Math.abs(nativeAngleDifference(actor.model!.heading,hit.bearing))>=f(Math.PI/2);
   this.rescue.voice([...actor.model!.position]);
   this.startFlinch();
   if(hit.selection===7){
    if(!this.rescue.impact)throw Error('Native041E40 rescue melee impact unavailable');
    this.rescue.impact(hit.origin);
   }else{
    if(!frame.impact)throw Error('Native041E40 rescue shot impact unavailable');
    frame.impact(hit.origin,hit.selection);
   }
   this.pendingHit=null;
   this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
   return;
  }
  const command=work.getInt16(190,true),ai=this.aiOwner;
  if(hit.selection===2||hit.selection===9){
   this.startShock(frame,hit,damage);
   return;
  }
  if(this.kind===3&&hit.selection===0&&!hit.powered){
   this.applyClassThreeBullet(frame,hit,damage,weak);
   return;
  }
  if(this.shieldAttached&&hit.selection===0&&!hit.powered&&command!==23){
   this.applyShieldBullet(frame,hit,damage,weak);
   return;
  }
  // The class2 slot +288 tail calls +272 (0656F0), while +296
  // is the shared 03CD50 direct shock path.
  if(hit.selection===3||hit.selection===8||this.grenades){
   if(!this.attack)throw Error('Native038780/0656F0 enemy hit cue unavailable');
   const direction=nativeAngleDifference(actor.model!.heading,hit.bearing);
   this.hitFromBehind=direction<=f(-Math.PI/2)||direction>=f(Math.PI/2);
   this.hitSelection=hit.selection;this.weakDefeat=weak;
   if(weak){
    if(!frame.weakShot)throw Error('NativeC18F0 class2 weak-shot owner unavailable');
    frame.weakShot.show();
   }
   this.attack.playCue(weak?50028:50024);
   let bearing=hit.bearing;
   if(hit.selection===3){
    if(!frame.shotOrigin)throw Error('Native0371A0 player shot origin unavailable');
    bearing=nativeBearing([...actor.model!.position],[...frame.shotOrigin]);
   }
   if(hit.selection===3)this.startLaunch(bearing,.29,.04,frame);
   else if(hit.selection===8)this.startLaunch(bearing,.12,.035,frame);
   else this.startFlinch();
   frame.notifyHit(actor,bearing,this.noticeRadius);
   if(weak){this.attack.playCue(101);frame.weakShot!.charge();}
   else if(hit.selection===7)this.emitMeleeImpact(frame,hit);
   else if(hit.selection!==8&&!this.hitEffectCooldown){
    if(!frame.impact)throw Error('Native0321E0 class2 impact owner unavailable');
    frame.impact(hit.origin,hit.selection);this.hitEffectCooldown=4;
   }
   this.pendingHit=null;
   this.pendingDamage=Math.min(999999,this.pendingDamage+(hit.selection===3&&this.grenades?9999:damage));
   if(hit.selection!==3&&hit.selection!==8)this.restoreDefaultTarget(frame.player);
   return;
  }
  if((!hit.powered&&!ai)||!this.attack||(weak?!frame.weakShot:hit.selection!==7&&!frame.impact))throw Error('Native 038870 class0 hit reaction owner unavailable');
  const direction=nativeAngleDifference(actor.model!.heading,hit.bearing);
  this.hitFromBehind=direction<=f(-Math.PI/2)||direction>=f(Math.PI/2);
  this.hitSelection=hit.selection;
  this.weakDefeat=weak; // 0371A0 clears +698h before the weapon handler sets it.
  if(weak)frame.weakShot!.show();
  this.attack.playCue(weak&&!hit.powered?50028:50024);
  if(hit.powered)this.startLaunch(hit.bearing,.12,.035,frame);
  else {
   const roll=ai!.random.inclusive(0,100);
   if((command===23&&hit.selection===0)||roll<70&&((command>=7&&command<=9)||command===19))this.startLayeredFlinch(frame);
   else this.startFlinch();
  }
  this.pendingHit=null;
  this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
  if(weak){
   this.attack.playCue(101);frame.weakShot!.charge();
   if(this.effectBone>0)frame.weakShot!.spark(hit.origin);
  }
  else if(hit.selection===7)this.emitMeleeImpact(frame,hit);
  else if(!this.hitEffectCooldown&&!(this.rampage&&work.getInt16(190,true)===55)){
   frame.impact!(hit.origin,hit.selection);this.hitEffectCooldown=4;
  }
  if(!hit.powered){
   if(this.kind===1){frame.notifyHit(actor,hit.bearing,this.noticeRadius);this.queueScoutAlert();}
   if(this.rampage)frame.notifyHit(actor,hit.bearing,this.noticeRadius);
   this.restoreDefaultTarget(frame.player);
  }
 }
 /** 066710 and the +288/+336/+392 thunks queue a 029500 flinch before the roll. */
 private applyBallHit(frame:ClassZeroFrame,hit:StandardHit){
  const {actor,attack,aiOwner}=this,work=actor.workView,command=work.getInt16(190,true);
  if(!hit.priority||command===47||command===55||command===56){this.pendingHit=null;return false;}
  const weak=hit.selection===0&&hit.priority===2;
  if(!attack||!aiOwner||weak&&!frame.weakShot)throw Error('Native066710 ball hit owner unavailable');
  const direction=nativeAngleDifference(actor.model!.heading,hit.bearing);
  this.hitFromBehind=direction<=f(-Math.PI/2)||direction>=f(Math.PI/2);
  this.hitSelection=hit.selection;this.weakDefeat=weak;
  aiOwner.random.inclusive(0,100);
  if(weak){
   frame.weakShot!.show();
   this.ballWeakTicks=241; // 066870 keeps the boost on the tick that decrements +4988 to zero.
  }
  attack.playCue(weak?50028:50024);
  this.cautiousSight=false; // 0371A0 clears awareness mode 1 before virtual dispatch.
  this.startFlinch();
  this.ballRollQueued=true;
  this.pendingHit=null;
  let damage=hit.damage;
  if(weak)damage=this.weakPointDamage;
  else if(hit.selection<=10)damage=Math.trunc(Math.imul(damage,work.getInt16(210+2*hit.selection,true))/100);
  this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
  // 03F870 notifies the nearby controllers before 036230 on the hit actor.
  frame.notifyHit(actor,hit.bearing,this.noticeRadius);
  if(weak){attack.playCue(101);frame.weakShot!.charge();}
  else if(hit.selection===7)this.emitMeleeImpact(frame,hit);
  else if(hit.selection!==15&&!this.hitEffectCooldown){
   if(!frame.impact)throw Error('Native0321E0 ball shot impact owner unavailable');
   frame.impact(hit.origin,hit.selection);this.hitEffectCooldown=4;
  }
  return true;
 }
 /** +392 → 066710 for normal scissors, +384 → 038720 → 0664F0 for the charged hit. */
 private applyBallScissorHit(frame:ClassZeroFrame,hit:StandardHit){
  if(hit.selection===15){
   this.emitScissorImpact(frame,hit,this.applyBallHit(frame,hit));
   return;
  }
  if(!this.attack)throw Error('Native038720 ball hit cue owner unavailable');
  this.pendingHit=null;
  this.hitFromBehind=Math.abs(nativeAngleDifference(this.actor.model!.heading,hit.bearing))>=f(Math.PI/2);
  this.hitSelection=16;this.weakDefeat=false;this.cautiousSight=false;
  this.attack.playCue(50024);
  this.startBallForcedFall(hit.bearing);
  this.emitScissorImpact(frame,hit,true);
 }
 /** Virtuals +304 and +344 share 066600 for Scatter and Blast. */
 private applyBallHeavyHit(frame:ClassZeroFrame,hit:StandardHit){
  const {actor,attack}=this,work=actor.workView,command=work.getInt16(190,true);
  this.pendingHit=null;
  if(!hit.priority||command===55)return false;
  if(!attack)throw Error('Native066600 ball hit cue owner unavailable');
  // 0371A0 snapshots the incoming side before case 3 substitutes the shooter bearing.
  const direction=nativeAngleDifference(actor.model!.heading,hit.bearing);
  let bearing=hit.bearing;
  if(hit.selection===3){
   if(!frame.shotOrigin)throw Error('Native0371A0 player shot origin unavailable');
   bearing=nativeBearing([...actor.model!.position],[...frame.shotOrigin]);
  }
  this.hitFromBehind=direction<=f(-Math.PI/2)||direction>=f(Math.PI/2);
  this.hitSelection=hit.selection;this.weakDefeat=false;this.cautiousSight=false;
  attack.playCue(50024);
  const susceptibility=210+2*hit.selection;
  const damage=Math.trunc(Math.imul(hit.damage,work.getInt16(susceptibility,true))/100);
  this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
  if(this.hitFromBehind||ballForcedFallActions.has(command))this.startBallForcedFall(bearing);
  else{
   this.clearPrimaryActions();
   this.ballRollQueued=true;
   work.setInt16(190,20,true);this.startSequence(ballRetreat);
  }
  return true;
 }
 /** 0371A0(10) scales with resistance 7 before calling the recipient's +352.
  * The shared 038780 calls virtual +264, which differs for a rolling ball. */
 private applyBallFallImpact(frame:ClassZeroFrame,hit:StandardHit){
  const {actor,attack}=this,work=actor.workView;
  if(this.kind===15)throw Error('Native 0371A0(10) passive recipient reaction unavailable: '+this.nativeKind);
  if(this.state===8)frame.releaseControl();
  this.hitFromBehind=Math.abs(nativeAngleDifference(actor.model!.heading,hit.bearing))>=f(Math.PI/2);
  this.hitSelection=10;this.weakDefeat=false;this.cautiousSight=false;
  const damage=Math.trunc(Math.imul(hit.damage,work.getInt16(224,true))/100);
  this.pendingHit=null;
  if(this.rescue){
   // 042280 -> 0422B0 -> 037630 queues the voiced action 23 without a generic impact.
   this.rescue.voice([...actor.model!.position]);
   this.startFlinch();
  }else{
   if(!attack)throw Error('Native 038780 ball fall impact cue unavailable');
   const shieldAttached=this.shieldAttached;
   const scoutAlert=this.kind===1&&this.state<=9&&!!(610&(1<<this.state));
   attack.playCue(50024);
   // With a shield, 069E90 skips the 03F870 broadcast and keeps its target.
   if(!shieldAttached)frame.notifyHit(actor,hit.bearing,this.noticeRadius);
   if(this.kind===5)this.startBallForcedFall(hit.bearing);
   else this.startLaunch(hit.bearing,.12,.035,frame);
   if(shieldAttached)this.noticeDamage(hit.bearing,frame.collision);
   else this.restoreDefaultTarget(frame.player);
   this.scoutAlertQueued=scoutAlert; // 06A760 appends action 31 after +264 installed the reaction.
   // 0664F0 schedules a terminal fall without subtracting damage through 02BA00.
   if(this.kind===5)return;
  }
  this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
 }
 /** 0379A0 kind 7 emits a contact and the target actor's cue without the four-tick gun cooldown. */
 private emitMeleeImpact(frame:ClassZeroFrame,hit:StandardHit){
  if(!frame.impact||!this.attack)throw Error('Native0379A0 melee effect or cue owner unavailable');
  frame.impact(hit.origin,7);
  this.attack.playCue(101);
 }
 /** 037C30 uses resistance-scaled power as the duration of action 27. */
 private applyDanceHit(frame:ClassZeroFrame,hit:StandardHit){
  const {actor,attack}=this,model=actor.model!,work=actor.workView;
  if(this.rescue)throw Error('Native0371A0 rescue dance reaction unavailable');
  const guarded=this.kind===4&&hit.priority===3;
  const rolling=this.kind===5&&work.getInt16(190,true)===55; // 040020 → 037C30 only when not rolling.
  if(!this.hitEffectCooldown&&!frame.impact)throw Error('Native0379A0 dance impact owner unavailable');
  if(guarded){
   if(work.getInt16(190,true)!==27)this.beginShieldGuard(); // 040070
  }else if(!rolling){
   const player=frame.player?.model;
   if(!player||!attack)throw Error('Native039AC0 dance player or cue owner unavailable');
   const scout=this.kind===1;
   const power=Math.trunc(Math.imul(hit.damage,work.getInt16(218,true))/100);
   const duration=((power+(scout?750:0))<<16)>>16; // 037C30 / 06A7D0 enqueue a signed word.
   if(scout)this.setScoutAlarmMode(3);
   this.clearPrimaryActions();
   this.damageNotice=null;
   this.waitTicks=null;this.scriptPoint=null;
   const heading=nativeBearing([...model.position],[...player.position]);
   this.placeHeading(heading);
   model.heading=heading;actor.physics!.heading=heading;
   work.setFloat32(68,heading,true);work.setFloat32(72,heading,true);
   work.setInt16(190,27,true);
   this.state=9;
   this.resumeAction=!scout&&this.enteredPlayerCombat?60:32;
   this.hitReaction=true;
   this.hitSelection=4;this.weakDefeat=false;
   this.sequence.variables[0]=duration;
   this.startSequence(NATIVE_DANCE_ACTION_SEQUENCE);
   attack.playCue(50030);
  }
  if(!this.hitEffectCooldown){frame.impact!(hit.origin,4,!guarded&&!rolling);this.hitEffectCooldown=4;}
  this.pendingHit=null;
 }
 /** 0371A0 dispatches 15 via virtual 392 → 272, and 16 via 384. */
 private applyScissorHit(frame:ClassZeroFrame,hit:StandardHit){
  const {actor,attack,aiOwner,kind}=this,action=actor.workView.getInt16(190,true);
  if(!attack||!aiOwner||!frame.enemyEffect||!frame.scissorCharge)throw Error('Native 0379A0 scissor reaction owners unavailable');
  this.hitFromBehind=Math.abs(nativeAngleDifference(actor.model!.heading,hit.bearing))>=f(Math.PI/2);
  this.hitSelection=hit.selection;this.weakDefeat=false;
  if(hit.selection===16){
   attack.playCue(50024);
   this.startLaunch(hit.bearing,.1,.05,frame); // 037570 case 16 queues action 47 with arguments 100 and 50.
  }else{
   const guarded=kind===4&&this.shieldAttached&&action!==23;
   let layered=false;
   if(kind===3){
    const roll=aiOwner.random.inclusive(0,100);
    layered=classThreeRecoilActions.includes(action)?roll>=10:action===12&&roll>=30;
   }else if(guarded){
    aiOwner.random.inclusive(0,100);
    layered=[2,7,12].includes(action);
   }else{
    attack.playCue(50024);
    if(kind!==2){
     const roll=aiOwner.random.inclusive(0,100);
     layered=roll<70&&((action>=7&&action<=9)||action===19);
    }
   }
   if(layered)this.startLayeredFlinch(frame);
   else this.startFlinch();
   frame.notifyHit(actor,hit.bearing,this.noticeRadius);
   this.queueScoutAlert();
   if(kind!==3&&!guarded)this.restoreDefaultTarget(frame.player);
  }
  this.pendingHit=null;
  this.pendingDamage=Math.min(999999,this.pendingDamage+hit.damage);
  this.emitScissorImpact(frame,hit,true);
 }
 /** 0379A0 emits the contact on a rejected hit as well, but only a live reaction recharges. */
 private emitScissorImpact(frame:ClassZeroFrame,hit:StandardHit,reacted:boolean){
  if(!frame.enemyEffect||(reacted&&!frame.scissorCharge))throw Error('Native0379A0 scissor impact owner unavailable');
  frame.enemyEffect(122,[...hit.origin],0);
  if(reacted)frame.scissorCharge!();
 }
 /** 069830 uses +40(2) for layered recoil and +256/037630 for a full flinch. */
 private applyClassThreeBullet(frame:ClassZeroFrame,hit:StandardHit,damage:number,weak:boolean){
  const {actor,attack,aiOwner}=this,model=actor.model!,action=actor.workView.getUint16(190,true);
  if(!aiOwner||!attack||!(weak?frame.weakShot:frame.impact))throw Error('Native069830 class3 bullet reaction owner unavailable');
  this.hitFromBehind=Math.abs(nativeAngleDifference(model.heading,hit.bearing))>=f(Math.PI/2);
  this.hitSelection=hit.selection;this.weakDefeat=weak;
  if(weak)frame.weakShot!.show();
  const roll=aiOwner.random.inclusive(0,100);
  const layered=!weak&&(action===23||(classThreeRecoilActions.includes(action)?roll>=10:action===12&&roll>=30));
  if(layered)this.startLayeredFlinch(frame);
  else this.startFlinch();
  this.pendingHit=null;
  this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
  frame.notifyHit(actor,hit.bearing,this.noticeRadius);
  if(weak){attack.playCue(101);frame.weakShot!.charge();}
  else if(!this.hitEffectCooldown){frame.impact!(hit.origin,0);this.hitEffectCooldown=4;}
 }
 private applyShieldBullet(frame:ClassZeroFrame,hit:StandardHit,damage:number,weak:boolean){
  const {actor,attack,aiOwner}=this,action=actor.workView.getUint16(190,true);
  if(!aiOwner||!attack||!(weak?frame.weakShot:frame.impact))throw Error('Native069F20 shield bullet owner unavailable');
  aiOwner.random.inclusive(0,100);
  this.hitFromBehind=Math.abs(nativeAngleDifference(actor.model!.heading,hit.bearing))>=f(Math.PI/2);
  this.hitSelection=0;this.weakDefeat=weak;
  if(weak)frame.weakShot!.show();
  if(!weak&&[2,7,12].includes(action))this.startLayeredFlinch(frame);
  else this.startFlinch();
  this.pendingHit=null;
  this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
  frame.notifyHit(actor,hit.bearing,this.noticeRadius);
  if(weak){attack.playCue(101);frame.weakShot!.charge();}
  else if(!this.hitEffectCooldown){frame.impact!(hit.origin,0);this.hitEffectCooldown=4;}
 }
 private beginShieldGuard(){
  if(this.shieldAttached&&!this.attack)throw Error('Native06A120 shield guard audio owner unavailable');
  this.clearPrimaryActions();
  this.actor.workView.setInt16(190,20,true);
  this.startSequence(shieldGuard);
  this.hitReaction=true;
  if(this.shieldAttached)this.attack!.playCue(218);
 }
 /** 03CD50 queues action 92 followed by 67. 0295F0 and 2DEF00
  * attach both emitters and the temporary model to the shared pose. */
 private startShock(frame:ClassZeroFrame,hit:StandardHit,damage:number){
  const {actor,shockAssets:assets}=this,model=actor.model!;
  const direct=hit.selection===2,jumpChain=!direct&&this.kind===3;
  if(!assets||(direct&&!frame.impact)||!actor.physics)throw Error('Native 03CD50 class0 shock owner unavailable');
  if(jumpChain&&!assets.startJumpShockCue)throw Error('Native069990 class3 chain shock sound owner unavailable');
  this.clearPrimaryActions();
  if(this.state===3){this.state=1;this.useTarget(frame.player);}
  this.hitSelection=hit.selection;
  this.hitFromBehind=Math.abs(nativeAngleDifference(model.heading,hit.bearing))>=f(Math.PI/2);
  this.weakDefeat=false;
  this.hitReaction=true;
  this.startSequence(classZeroShock);
  // 069A5A selects the same bytecode but leaves the sequence's word +632 intact.
  if(!jumpChain)this.sequence.variables[0]=direct?assets.duration:assets.chainDuration;
  actor.workView.setInt16(190,direct?92:49,true);
  if(direct)actor.stageFlags|=1;
  this.shockVisuals={};
  const visuals=this.shockVisuals;
  try{
   const attachPosition=this.shockPosition(frame);
   if(jumpChain)visuals.voice=assets.startJumpShockCue!([...model.position]);
   const variantEffect=!direct&&(jumpChain||this.rampage); // 067B60 overrides the action 49 emitter, not 92.
   visuals.primary=assets.effect(variantEffect?NATIVE_JUMP_CHAIN_EFFECT:NATIVE_CLASS_ZERO_SHOCK_EFFECTS[0],attachPosition,model.heading);
   if(direct){
    visuals.attached=assets.effect(NATIVE_CLASS_ZERO_SHOCK_EFFECTS[1],attachPosition,model.heading);
    const child=assets.allocate(),childModel=child?.model;
    if(child)visuals.child={actor:child,generation:child.allocationGeneration};
    if(child&&childModel&&frame.motion.findClip(childModel,0)){
     requestNativeActorMotion(child,0);
     childModel.channels[0]!.flags|=0x20;
    }
   }
   if(direct||damage>0)frame.propagateShock(actor,direct);
   if(direct&&!this.hitEffectCooldown){frame.impact!(hit.origin,2);this.hitEffectCooldown=4;}
  }catch(error){this.releaseShock();throw error;}
  this.pendingHit=null;
  this.pendingDamage=Math.min(999999,this.pendingDamage+damage);
 }
 private shockPosition(frame:ClassZeroFrame):WorldPoint{
  const model=this.actor.model!;
  frame.pose.evaluate(model,frame.clock);
  frame.pose.bonePosition(model,0,this.bone,0);
  return [this.bone[0],this.bone[1],this.bone[2]];
 }
 /** B01E0/0410B0 starts action 49 with argument -1 on the existing controller. */
 forceScriptShock(){
  const work=this.actor.workView;
  if(work.getInt16(80,true)<=0)return;
  if(this.kind!==0||this.rescue||!this.shockAssets)throw Error('Native B01E0 scripted shock controller unavailable');
  this.clearPrimaryActions();
  this.hitReaction=true;
  this.startSequence(classZeroShock);
  this.sequence.variables[0]=-1;
  this.actor.stageFlags&=~1;
  work.setInt16(80,1,true);
  work.setInt16(190,49,true);
  // 067B60(49) overrides 039AC0's BPE 48 with BPE 49 for class 6.
  this.shockVisuals={pendingEmitter:this.rampage?NATIVE_JUMP_CHAIN_EFFECT:NATIVE_CLASS_ZERO_SHOCK_EFFECTS[0]};
 }
 private releaseShock(){
  const visuals=this.shockVisuals;
  if(!visuals)return;
  this.shockVisuals=undefined;
  visuals.primary?.stop();visuals.attached?.stop();visuals.voice?.stop();
  const child=visuals.child;
  if(child&&child.actor.allocationGeneration===child.generation)this.shockAssets!.release(child.actor);
 }
 private startFlinch(){
  const work=this.actor.workView;
  this.clearPrimaryActions();
  this.hitReaction=true;
  this.startSequence(classZeroFlinch[Number(this.hitFromBehind)]);
  work.setInt16(190,23,true);
 }
 private startRampageWake(){
  this.clearPrimaryActions();
  this.commands=null;
  this.cursor=0;
  this.startSequence(rampageWake);
  this.actor.stageFlags&=~1;
  this.actor.physics!.flags&=0xdfef;
  this.actor.workView.setInt16(190,55,true);
 }
 private clearPrimaryActions(){
  if(this.decoy){this.decoy=null;this.state=1;this.useTarget(null);}
  this.releaseShock();
  this.clearSequenceAction();
  this.ballRollQueued=false;this.ballRollTicks=0;
  if(this.kind===5)this.setBallMotionRate(false);
  this.swinging=false;this.approach=null;this.patrolDestination=null;this.facingTarget=null;this.repeats=0;
  this.allyNotice=undefined;
  this.grenadeAim=null;this.grenadeWindup=false;this.throwingGrenade=false;this.grenadeReserveTicks=-1;
  this.queue.readIndex=this.queue.count=0;
  this.scoutAlertQueued=false;
  if(this.state===9)this.resumeAction=this.enteredPlayerCombat?60:2;
  this.hitReaction=false;
  this.launch=null;
 }
 private clearSequenceAction(){
  this.stopSequenceCue();
  this.suppressAutomaticActions=false;
  this.predictiveAim=undefined;
  this.targetPursuit=undefined;
  this.sampleLandingFloor=false;
  this.hazardFall=false;
  this.actionImpulse=null;this.trackingPoint=null;this.moveFacing=null;this.facingLocked=false;this.sequenceSpeed=1;this.passThrough=false;
  const capture=this.capture;
  if(capture){
   if(this.actor.model)capture.pose.releaseJointBasis(this.actor.model,1,capture.basis);
   this.capture=undefined;
  }
  for(const slot of this.sequenceModels.keys())this.releaseSequenceModel(slot);
 }
 private stopSequenceCue(){
  const cue=this.retainedSequenceCue;
  this.retainedSequenceCue=undefined;
  cue?.stop();
 }
 private setBallMotionRate(rolling:boolean){
  const primary=this.actor.model!.channels[0]!;
  // 040D40 initializes controller +4992 to 32. 066A40 copies it or multiplies it by 1.5.
  primary.speed=rolling||this.ballWeakTicks?48:32;
 }
 /** 066A40(55) -> bank 90, with a 066870 watchdog and action 56 as the successor. */
 private startBallRoll(){
  const {actor,aiOwner}=this;
  if(!aiOwner||!this.attack?.retainCue)throw Error('Native066A40 ball roll owners unavailable');
  this.clearPrimaryActions();
  actor.stageFlags&=~1;actor.physics!.flags&=0xdfef;
  actor.model!.heading=nativeWrapAngle(f(aiOwner.random.float(-90,90)+f(Math.PI)));
  actor.workView.setInt16(190,55,true);
  this.startSequence(ballRoll);
  this.sequence.variables[0]=20+aiOwner.random.inclusive(0,20);
  this.ballRollTicks=360;
  this.setBallMotionRate(true);
 }
 private advanceBallRoll(frame:ClassZeroFrame){
  if(this.ballRollQueued&&!this.hitReaction){
   if(!this.advanceTargetSequence(frame))this.startBallRoll();
   return true;
  }
  if(!this.ballRollTicks)return false;
  if(--this.ballRollTicks>0&&this.advanceTargetSequence(frame))return true;
  const {actor}=this,target=this.liveTarget?.model;
  if(this.ballRollTicks&&target){
   const heading=nativeBearing([...actor.model!.position],[...target.position]);
   this.placeHeading(heading);
   actor.model!.heading=actor.physics!.heading=heading;
   actor.workView.setFloat32(68,heading,true);actor.workView.setFloat32(72,heading,true);
  }else if(this.ballRollTicks)actor.workView.setInt16(190,56,true);
  this.ballRollTicks=0;
  this.clearSequenceAction();
  this.sequence.words=null;
  this.setBallMotionRate(false);
  return false;
 }
 private releaseSequenceModel(slot:number){
  const lease=this.sequenceModels.get(slot);
  if(!lease)return;
  this.sequenceModels.delete(slot);
  const {actor,generation}=lease,lifecycle=this.sequencePool!.lifecycle;
  if(!lifecycle.owns(actor)||actor.allocationGeneration!==generation)return;
  actor.model!.parent=null;actor.model!.word(224,-1);
  lifecycle.release(actor);
 }
 private startActionImpulse(horizontal:number,lift:number){
  const heading=this.actor.model!.heading;
  this.actionImpulse={x:f(f(Math.cos(heading))*horizontal),y:f(f(Math.sin(heading))*horizontal),lift,active:false,direct:false};
 }
 private advanceSequenceAction(frame:ClassZeroFrame){
  const {model,physics:body,workView:work}=this.actor;
  const impulse=this.actionImpulse;
  if(this.passThrough)body!.flags|=0x80;
  if(this.trackingPoint){
   const flyingGoal=this.kind===7&&work.getInt16(190,true)===55?this.approach?.goal:undefined;
   const point=this.predictiveAim?.point??flyingGoal??this.liveTarget?.model?.position??this.trackingPoint;
   const heading=point[0]===model!.position[0]&&point[1]===model!.position[1]?work.getFloat32(72,true):nativeBearing([...model!.position],[...point]);
   if(this.moveFacing===1)this.stepSequenceRun(frame,heading,this.sequenceSpeed,this.facingLocked);
   else if(this.moveFacing===0)this.stepApproach({goal:[...point]},frame,false,heading);
   else if(!this.facingLocked)this.turnToward(heading,frame.clock.normalizedDelta);
  }
  if(!impulse?.active)return;
  const [x,y]=model!.position,ground=frame.collision.sampleFloor(x,y,body!.groundHeight,0,false,this.floor).height;
  const dx=f(impulse.x*frame.clock.normalizedDelta),dy=f(impulse.y*frame.clock.normalizedDelta);
  const direct=ground===frame.collision.noFloor||impulse.direct||!!(body!.flags&0x80);
  const destination=direct?body!.position:body!.pendingMovement;
  if(direct){model!.position[0]=f(x+dx);model!.position[1]=f(y+dy);}
  destination[0]=f(destination[0]+dx);destination[1]=f(destination[1]+dy);
  if(ground!==frame.collision.noFloor)body!.groundHeight=ground;
  if(impulse.lift){body!.verticalVelocity=impulse.lift;impulse.lift=0;}
  else if(ground!==frame.collision.noFloor){
   if(body!.contactFlags&1){impulse.x=f(impulse.x*f(.6));impulse.y=f(impulse.y*f(.6));}
   if(body!.contactFlags&0x30){impulse.x=f(impulse.x*f(1.07));impulse.y=f(impulse.y*f(1.07));}
  }
 }
 private sequenceActionBackend(frame:ClassZeroFrame):Partial<NativeAiSequenceBackend>{
  return {
   faceTarget:()=>{
    const target=this.liveTarget??frame.player;
    if(target?.model)this.trackingPoint=[...target.model.position];
    this.moveFacing=null;
   },
   stopLocomotion:()=>{this.moveFacing=null;this.facingLocked=false;},
   moveFacing:mode=>{
    if(mode!==0&&mode!==1)throw Error('Native02BCA0 unrecovered sequence locomotion mode '+mode);
    this.moveFacing=mode;this.facingLocked=false;
   },
   lockFacing:()=>{this.facingLocked=true;},
   locomotionScale:ratio=>{this.sequenceSpeed=f(ratio);},
   trackTarget:(source,mode)=>{
    if(source===1&&this.predictiveAim){
     this.trackingPoint=this.predictiveAim.point; // 02BFE0(34/1) uses the action's predicted point.
     return;
    }
    if(source!==0||mode!==0)throw Error('Native02BAB0 unrecovered sequence target variant');
    const target=this.liveTarget??frame.player;
    if(target?.model)this.trackingPoint=[...target.model.position];
   },
   playCue:id=>{
    if(!this.attack)throw Error('Native041380 AI cue owner unavailable');
    this.attack.playCue(id);
   },
   retainCue:id=>{
    const retain=this.attack?.retainCue;
    if(!retain)throw Error('Native041380 retained cue owner unavailable');
    this.stopSequenceCue();
    this.retainedSequenceCue=retain(id,()=>[...this.actor.model!.position]);
   },
   stopRetainedCue:()=>this.stopSequenceCue(),
   setImpulse:index=>{
    if(index!==0||!this.actionImpulse)throw Error('Native02A9D0 production impulse vector unavailable');
    this.actionImpulse.active=true;
   },
   clearImpulse:()=>{if(this.actionImpulse){this.actionImpulse.active=false;this.actionImpulse.lift=0;}},
   ascending:()=>this.actor.physics!.verticalVelocity>0,
   noFloor:()=>{const [x,y]=this.actor.model!.position;return frame.collision.sampleFloor(x,y,this.actor.physics!.groundHeight,0,false,this.floor).height===frame.collision.noFloor;},
   setBodyPassThrough:value=>{this.passThrough=value;},
   setDirectImpulse:value=>{
    if(!this.actionImpulse)throw Error('Native02BF80 AI impulse owner unavailable');
    this.actionImpulse.direct=value;
   },
   attachModel:(id,slot,bank,bone)=>{
    const pool=this.sequencePool;
    if(!pool||slot<0||slot>=4||bank!==0||bone<0)throw Error('Native02BCE0 unrecovered sequence model variant');
    if(this.sequenceModels.has(slot))return;
    const actor=pool.allocate(id,8);
    if(!actor)return; // BA520 can exhaust the actor pool.
    const model=actor.model!;
    model.parent=this.actor.model;model.word(224,bone);model.position.fill(0);
    model.dword(248,model.u32(248)|0x40000000);
    this.sequenceModels.set(slot,{actor,generation:actor.allocationGeneration});
   },
   animateModel:(clip,slot,reuse)=>{
    const lease=this.sequenceModels.get(slot),actor=lease?.actor;
    if(!actor||actor.allocationGeneration!==lease.generation||!actor.serial)return;
    const model=actor.model;
    if(!model||clip<0||!frame.motion.findClip(model,clip))return;
    const channel=model.channels[0]!;
    if(!reuse||channel.clip!==clip)requestNativeActorMotion(actor,clip);
    if(!reuse)channel.flags|=0x20;
   },
   releaseModel:slot=>this.releaseSequenceModel(slot),
  };
 }
 private startSequence(words:Int32Array){
  this.sequence.words=words;
  this.sequence.pc=this.sequence.lastOpcode=this.sequence.delay=this.sequence.initialDelay=0;
  this.landingQuietTicks=0;
 }
 private commitDamage(){
  const work=this.actor.workView;
  if(this.pendingDamage<=0)return false;
  const hp=Math.max(0,((work.getInt16(80,true)-this.pendingDamage)<<16)>>16);
  work.setInt16(80,hp,true);
  this.pendingDamage=0;
  return hp===0;
 }
 /** 0369E0 -> 037D40(0), 039AC0 case 25 and case 28. */
 private startFall(frame:ClassZeroFrame){
  if(this.kind===7){this.startFlyingDetonation(frame);return;}
  this.startFallSequence();
 }
 private startFallSequence(){
  if(this.kind===5&&this.actor.workView.getInt16(80,true)===0)this.ballWeakTicks=0;
  this.clearPrimaryActions();
  this.setScoutAlarm(false);
  this.damageNotice=null;
  this.actor.stageFlags&=~1;
  this.actor.workView.setInt16(190,25,true);
  this.startSequence(classZeroFalls[Number(this.hitFromBehind)]);
 }
 /** 040DD0 requests the class's ordinary defeat queue, including for a flyer. */
 retireReinforcement(){
  const action=this.actor.workView.getInt16(190,true);
  if(action===29||action===28||action===15&&(this.kind===2||this.kind===7))return;
  this.reinforcementDefeat=true;
 }
 private startReinforcementDefeat(frame:ClassZeroFrame){
  const action=this.actor.workView.getInt16(190,true);
  this.reinforcementDefeat=false;
  this.pendingHit=null;this.pendingDamage=0;
  this.hitSelection=7;this.weakDefeat=false;
  if(action===26||action===47||action===39&&this.kind!==2){
   this.clearPrimaryActions();this.sequence.words=null;
   this.startDeathClip(frame);
  }else this.startFallSequence();
  this.state=0;
 }
 /** 037570 selects horizontal/vertical impulses. 039AC0(47) pushes away from the stored bearing. */
 private startLaunch(bearing:number,horizontal:number,lift:number,frame:ClassZeroFrame){
  this.clearPrimaryActions();
  const {actor}=this,travel=nativeWrapAngle(f(bearing+f(Math.PI)));
  if(this.shieldAttached)this.dropShield(frame);
  actor.stageFlags|=1;
  actor.model!.heading=this.hitFromBehind?travel:bearing;
  actor.workView.setInt16(190,47,true);
  this.launch={x:f(f(Math.cos(travel))*f(horizontal)),y:f(f(Math.sin(travel))*f(horizontal)),lift:f(lift),lastVertical:0,zeroTicks:0,active:false,bounce:false};
  this.startSequence(classZeroLaunch[Number(this.hitFromBehind)]);
 }
 /** 0664F0 schedules a terminal fall even when the queued damage leaves HP above zero. */
 private startBallForcedFall(bearing:number){
  this.clearPrimaryActions();
  const {actor}=this,body=actor.physics!,step=f(Math.PI/8),angle=nativeWrapAngle(bearing);
  const adjusted=f(angle+(angle<0?-1:1)*f(step*.5));
  const snapped=nativeWrapAngle(f(Math.trunc(f(adjusted/step))*step));
  const travel=nativeWrapAngle(f(snapped+f(Math.PI)));
  actor.model!.heading=this.hitFromBehind?travel:snapped;
  actor.stageFlags|=1;body.flags|=0xa000;body.contactFlags|=0x8000;
  body.halfX=f(body.halfX*.5);body.halfY=f(body.halfY*.5);body.height=f(body.height*.5);
  actor.workView.setInt16(190,47,true);
  this.launch={x:f(f(Math.cos(travel))*f(.28)),y:f(f(Math.sin(travel))*f(.28)),lift:f(.04),lastVertical:0,zeroTicks:0,active:false,bounce:false,
   ball:{holdMomentum:false}};
  this.attackKind=19;this.attackDamage=actor.workView.getInt16(208,true);this.swinging=true;
  this.startSequence(ballForcedFall[Number(this.hitFromBehind)]!);
 }
 private dropShield(frame:ClassZeroFrame){
  const shield=this.actor.attachments[2],model=shield?.model,source=this.actor.model!;
  if(!shield||!model||model.parent!==source||!model.channels[0])throw Error('Native06A47F shield lease unavailable');
  frame.pose.evaluate(source,frame.clock);
  const bone=model.i16(224);
  frame.pose.freezeJointFrom(model,0,source,bone);
  const position=frame.pose.bonePoint(source,bone,[0,0,0]);
  for(let i=0;i<3;i++)model.position[i]=position[i];
  model.placementRevision++;
  model.heading=0;model.parent=null;model.word(224,-1);
  model.word(144,model.u16(144)|0x100);model.dword(248,model.u32(248)|0x10000000);
  requestNativeActorMotion(shield,this.hitFromBehind?2:1);
  model.channels[0].flags|=0x20;
  this.shieldAttached=false;
 }
 private advanceLaunch(frame:ClassZeroFrame){
  const launch=this.launch!,model=this.actor.model!,body=this.actor.physics!;
  const [x,y]=model.position,ground=frame.collision.sampleFloor(x,y,body.groundHeight,0,false,this.floor).height;
  const dx=f(launch.x*frame.clock.normalizedDelta),dy=f(launch.y*frame.clock.normalizedDelta);
  if(ground!==frame.collision.noFloor&&!this.hazardFall)body.groundHeight=ground;
  const ball=launch.ball;
  if(ball&&this.advanceLandingFloor(frame,dx,dy))launch.bounce=false;
  const destination=ground===frame.collision.noFloor||body.flags&0x80?body.position:body.pendingMovement;
  if(destination===body.position){
   model.position[0]=f(x+dx);model.position[1]=f(y+dy);
  }
  destination[0]=f(destination[0]+dx);destination[1]=f(destination[1]+dy);
  if(launch.lift){body.verticalVelocity=launch.lift;launch.lift=0;}
  else if(ground!==frame.collision.noFloor){
   if(launch.bounce&&body.contactFlags&2){
    launch.x=f(launch.x*f(.55));launch.y=f(launch.y*f(.55));
    body.verticalVelocity=f(launch.lastVertical*f(-.44));
   }
   if(!ball?.holdMomentum){
    if(body.contactFlags&1){launch.x=f(launch.x*f(.6));launch.y=f(launch.y*f(.6));}
    if(body.contactFlags&0x30){launch.x=f(launch.x*f(1.07));launch.y=f(launch.y*f(1.07));}
   }
  }
  launch.lastVertical=body.verticalVelocity;
 }
 /** 02AA70 temporarily admits the hazard faces to the descending probe.
  * A confirmed hazard restores the filter and drops the support by 20. */
 private advanceLandingFloor(frame:ClassZeroFrame,dx:number,dy:number){
  const body=this.actor.physics!,{collision}=frame,[x,y,z]=this.actor.model!.position;
  if(this.sampleLandingFloor){
   body.ignoreMask&=~0x1000000;
   if(body.verticalVelocity>=0||f(z-body.groundHeight)>=.5)return false;
   const floor=collision.sampleFloor(f(x+dx),f(y+dy),body.groundHeight,0,false,this.floor);
   if(floor.height!==collision.noFloor)body.groundHeight=floor.height;
   if(floor.polygon>=0&&(floor.mask&0x1000000)){
    if(!this.hazardFall)this.spawnHazardSplash(frame);
    body.ignoreMask|=0x1000000;
    body.groundHeight=f(body.groundHeight-20);
    this.hazardFall=true;
    return true;
   }
   this.sampleLandingFloor=false;
  }
  body.ignoreMask|=0x1000000;
  return false;
 }
 /** FBE90 uses an exclusion mask to find the material and height below the hazard. */
 private spawnHazardSplash(frame:ClassZeroFrame,checkRecoveryHeight=false){
  const {position:[x,y,z],heading}=this.actor.model!;
  const floor=frame.collision.sampleFloor(x,y,frame.collision.noFloor,0x1000000,false,this.floor);
  const type=floor.mask>>>28;
  if(floor.polygon<0||(type!==11&&type!==15)||checkRecoveryHeight&&z<f(floor.height-1))return;
  const projectiles=frame.contactProjectiles;
  if(!projectiles)throw Error('Native 030F30 hazard splash registry unavailable');
  projectiles.startHazardSplash(type,[x,y,floor.height],heading,[x,y,z]);
 }
 private launchLanded(frame:ClassZeroFrame){
  const launch=this.launch!,model=this.actor.model!,body=this.actor.physics!;
  if(body.verticalVelocity!==0){launch.zeroTicks=0;return false;}
  const [x,y,z]=model.position;
  if(z===body.groundHeight){
   if(frame.collision.sampleFloor(x,y,body.groundHeight,0,false,this.floor).height!==frame.collision.noFloor)return true;
   return launch.zeroTicks++>=3;
  }
  return ++launch.zeroTicks>=3;
 }
 private startRecovery(frame:ClassZeroFrame){
  const {actor}=this;
  this.launch=null;
  this.sampleLandingFloor=false;
  this.hazardFall=false;
  actor.stageFlags&=~1;
  actor.physics!.flags&=0xdfef;
  actor.workView.setInt16(190,26,true);
  if(actor.physics!.floorMask&0x1000000){
   this.startSequence(hazardRecovery);
   this.spawnHazardSplash(frame,true);
  }else this.startSequence(classZeroRecover[Number(this.hitFromBehind)]);
 }
 private advanceDeath(command:number,frame:ClassZeroFrame){
  if(this.sequence.words)return;
  if(this.rescue&&command===28){
   // 0423E0(29) retains the downed rescue target in its EV controller slot.
   this.actor.workView.setInt16(190,29,true);
   this.actor.stageFlags|=1;
   this.actor.physics!.flags|=0x90;
   this.rescueHealthVisible=false;
   this.releaseRescueHealth();
   return;
  }
  if(command===28||command===15){
   const body=this.actor.physics!;
   const placement=this.actor.eventPlacement;
   if(!placement||!frame.defeat)throw Error('Native 039AC0(29) defeat owner unavailable');
   const recipe=new DataView(placement.buffer,placement.byteOffset,placement.byteLength);
   const weak=this.weakDefeat&&!(this.actor.flags&8);
   // 38B30 returns before drop selection for excluded floor masks or recipe mode 1.
   if(!(body.floorMask&0x0d000000)&&recipe.getInt16(3144,true)!==1){
    if(!frame.defeat.drop)throw Error('Native 038B30 enemy drop owner unavailable');
    const kind=this.nativeKind;
    if(kind===15)throw Error('Native038B30 shop NPC defeat owner unavailable');
    frame.defeat.drop(this.actor,this.weakDefeat,kind);
   }
   frame.defeat.experience(this.defeatExperience,weak);
   if(command===15){
    body.flags|=0x80;
    this.actor.model!.flags|=1;
    this.deathSmoke?.stop();this.deathSequenceEffect?.stop();
    this.deathSmoke=this.deathSequenceEffect=undefined;
   }
   this.actor.workView.setInt16(190,29,true);
   return;
  }
  this.startDeathClip(frame);
 }
 /** 068560 queues the 0691D0 blast before the ordinary defeat action. */
 private startFlyingDetonation(frame:ClassZeroFrame){
  const {actor}=this,target=this.liveTarget??frame.player;
  if(!target)throw Error('Native0691D0 flying explosion target unavailable');
  if(target.stageFlags&1)throw Error('Native0691D0 protected flying explosion target unavailable');
  if(!frame.blast||!frame.enemyEffect)throw Error('Native0691D0 flying explosion owners unavailable');
  this.clearPrimaryActions();this.sequence.words=null;
  const model=actor.model!,work=actor.workView;
  frame.blast(actor,3,2181,work.getInt16(208,true));
  frame.enemyEffect(NATIVE_ENEMY_GRENADE_EXPLOSION,[...actor.physics!.position],model.heading);
  work.setInt16(190,15,true);
 }
 private startDeathClip(frame:ClassZeroFrame){
  const body=this.actor.physics!;
  this.actor.stageFlags&=~1;
  if(this.rescue){
   this.actor.flags|=0x10000;
   this.actor.workView.setInt16(190,28,true);
   if(this.actor.flags&0x10)this.startSequence(rescueDeath);
   else{
    this.startSequence(rescueIdle);
    this.sequence.variables[0]=127;
   }
   return;
  }
  if(this.grenades){
   if(!frame.enemyEffect)throw Error('Native0297C0 class2 death effect owner unavailable');
   const model=this.actor.model!;
   this.deathSmoke=frame.enemyEffect(30,this.reactionBone(frame,5),model.heading);
   this.actor.workView.setInt16(190,15,true);
   this.removalDelay=0;
   this.startSequence(grenadeDeath[Number(this.hitFromBehind)]!);
   return;
  }
  this.actor.workView.setInt16(190,28,true);
  body.flags|=0x80;
  body.halfX=f(body.halfX/3);body.halfY=f(body.halfY/3);
  if(!this.attack)throw Error('Native 039AC0(28) death cue owner unavailable');
  this.attack.playCue(50025);
  this.deathTimeout=600;
  this.startSequence(classZeroDeath);
 }
 private reactionBone(frame:ClassZeroFrame,bone:number):WorldPoint{
  const model=this.actor.model!;
  frame.pose.evaluate(model,frame.clock);
  frame.pose.bonePosition(model,bone,this.bone,0);
  return [this.bone[0],this.bone[1],this.bone[2]];
 }
 /** 03C790(1) runs 2E14E8: redirect part 6 to channel 1, play
  * semantic 9, wait on that channel, then restore the subtree. */
 private startLayeredFlinch(frame:ClassZeroFrame){
  const model=this.actor.model!;
  frame.pose.setMotionChannel(model,6,1);
  this.hitMotion(frame,{semantic:9,channel:1,loop:false,reuse:false,mergeAllowed:true,propagate:false});
  this.layeredReaction=true;
 }
 private loadCommands(){
  const source=this.actor.eventPlacement;
  if(!source)throw Error('Native038050 POST_ENM work owner unavailable');
  const work=this.actor.workView,section=work.getInt32(280,true);
  const view=new DataView(source.buffer,source.byteOffset,source.byteLength);
  let first=0;
  if(section>0){
   for(;first<64;first++){
    const at=2602+8*first;
    if(view.getInt16(at,true)===18&&view.getInt16(at+2,true)===section)break;
   }
  }
  const commands=[];
  let next=section;
  for(let i=first;i<64;i++){
   const at=2602+8*i,type=view.getInt16(at,true),arg=view.getInt16(at+2,true);
   if(type===19)break;
   const motion=waitMotionIds.get(type);
   if(motion!==undefined)commands.push({command:46,argument:motion,extra:arg});
   else if(type===1)commands.push({command:35,argument:arg,extra:0});
   else if(type===10){
    // 03818B adds one task for zero, or one per positive repetition, up to queue capacity.
    for(let remaining=arg===0?1:arg;remaining>0&&commands.length<64;remaining--)
     commands.push({command:109,argument:arg,extra:0});
   }
   else if(type===2||type===3)commands.push({command:type+31,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===4)commands.push({command:72,argument:arg,extra:0});
   else if(type===16)commands.push({command:61,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===17)commands.push({command:64,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===20&&(this.rescue||this.kind===15))commands.push({command:29,argument:arg,extra:0});
   else if(type===21)commands.push({command:60,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===22&&(arg===0&&this.kind===0&&!this.rampage||arg===2&&(this.kind===3||this.kind===5)))
    commands.push({command:62,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===23)commands.push({command:59,argument:arg,extra:0});
   else if(type===24)commands.push({command:68,argument:arg,extra:0});
   else if(type===25||type===28)commands.push({command:type===25?74:77,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===27&&this.rescue)commands.push({command:20,argument:arg,extra:0});
   else if(type===29)next=arg; // 03840B updates the selector while loading the current section.
   else if(type===30)commands.push({command:82,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===31||type===32)commands.push({command:type+62,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type===33||type===34)commands.push({command:type===33?99:106,argument:arg,extra:0});
   else if(type===35)commands.push({command:107,argument:arg,extra:0});
   else if(type!==0&&type!==18)commands.push({command:-1,argument:type,extra:0});
  }
  work.setInt32(280,next,true);
  this.cursor=0;
  this.commands=commands;
 }
 selectScriptSection(section:number){
  const {actor}=this,work=actor.workView;
  if(work.getInt16(80,true)===0)return;
  if(this.state!==1||(!this.rescue&&this.hitReaction)||this.layeredReaction||this.launch)
   throw Error('Native 0410B0 class0 action transition unavailable');
  // 00E3A0 clears the action queue and destroys the current action; 039AC0(59) sets work+280.
  this.commands=null;
  this.cursor=this.repeats=0;
  this.waitTicks=null;
  this.scriptPoint=null;
  this.sequence.words=null;
  this.clearSequenceAction();
  this.hitReaction=false;
  this.cueSlots.fill(-1);
  actor.stageFlags&=~1;
  actor.physics!.flags&=0xdfef;
  work.setInt32(280,section,true);
  work.setInt16(190,59,true);
  if(this.rescue)this.leaveRescueDefense();
 }
 /** 0423E0(59) protects an actor that is being moved by the script. */
 private leaveRescueDefense(){
  this.rescueHealthVisible=false;
  this.releaseRescueHealth();
  this.scriptRetired=true;
  this.actor.stageFlags|=1;
  this.actor.physics!.flags|=0x2010;
 }
 private ai(frame:ClassZeroFrame){
  if(!this.automaticAiEnabled)return;
  const state=this.sequence;
  if(this.state===2&&this.sight?.phase===5){this.advanceSightSearch(frame);return;}
  if(this.state===5&&this.sight?.phase===5){this.advanceSightReturn(frame);return;}
  if(this.state===6&&this.sight?.phase===5){this.advanceSightWander(frame);return;}
  if(this.state===9){
   const action=this.resumeAction;
   if(!action)throw Error('Native03CF60 recovery action unavailable');
   this.resumeAction=0;
   if(action===60){this.startScriptAction(frame,{command:60,argument:0,extra:0});return;}
   this.actor.workView.setInt16(190,action,true);
   if(action===32){
    if(this.scoutAlarmMode===3)this.setScoutAlarm(false); // 06A980 retires mode 3 on ordinary recovery.
    this.state=2;
    this.damageNotice={heading:this.actor.model!.heading,idle:true,remaining:1800};
    this.targetMotion(frame,1,false);
   }else{
    this.state=1;
    this.startSequence(classZeroWaitVariants.get(2)!);
   }
   return;
  }
  if(this.decoy){this.updateDecoy(frame);return;}
  if(this.state===3){this.updateTargetAction(frame);return;}
  if(this.allyNotice&&this.approach&&this.advanceAllyNotice(frame))return;
  if(this.damageNotice&&state.words!==scoutAlert){this.updateDamageNotice(frame);return;}
  if(this.scoutAlertQueued&&!state.words&&!this.scriptPoint&&this.waitTicks===null){this.startScoutAlertAction();return;}
  if(this.state!==1&&state.words!==scoutAlert)throw Error('Native03CF60 class0 state unavailable: '+this.state);
  if(this.waitTicks!==null){
   if(this.waitTicks>0)this.waitTicks--;
   else if(this.waitTicks!==-1){this.waitTicks=null;state.words=null;}
  }
  if(state.words){
   if(state.words===scoutAlert)this.broadcastScoutAlert(frame);
   const model=this.actor.model!;
   const cueWait=state.words===authoredCueWait;
   const bind=(m:NativeActorModel):NativeAiMotionActor=>({
    get modelFlags(){return m.flags;},set modelFlags(value){m.flags=value;},
    channels:m.channels.filter(c=>c!==null),hasClip:id=>!!frame.motion.findClip(m,id),linked:[null,null]
   });
   const ready=updateNativeAiSequence(state,{
    ...this.sequenceActionBackend(frame),
    motion:request=>requestNativeAiMotion(bind(model),request,semantic=>this.motionClip(semantic)),
    motionFlags:channel=>{
     const c=model.channels[channel];
     if(!c)throw Error('Native02BFE0 class0 motion channel absent');
     return c.flags;
    },
    refreshGround:()=>this.refreshScriptGround(frame),
    landed:()=>this.scriptLanded(frame),
    setCue:(slot,cue)=>{this.cueSlots[slot]=cue;},
   },frame.clock.normalizedDelta);
   if(cueWait){
    const channel=model.channels[0]!;
    if(this.cueSlots[5]>=0&&(channel.flags&4)&&(channel.commands&0x2000)){
     if(!this.attack)throw Error('Native 02BEC0 authored SE owner unavailable');
     this.attack.playCue(this.cueSlots[5]);
    }
   }
   if(ready){
    if(this.repeats>0){this.repeats--;state.pc=state.lastOpcode=0;}
    else{
     if(state.words===rampageWake)this.clearSequenceAction(); // 03D880 → 00E360/02CE90
     state.words=null;
    }
   }
   return;
  }
  if(this.waitTicks!==null)return;
  if(this.scriptPoint){
   if(this.stepScriptPoint(frame,this.scriptPoint))return;
   this.scriptPoint=null;
  }
  // 035990 handles at most three queued commands, stopping at a live action.
  for(let i=0;i<3;i++){
   if(!this.commands||this.cursor>=this.commands.length){
    // 0648C0 inserts action 55 after the authored queue is exhausted.
    if(this.commands&&this.grenades&&(!this.grenades.has(0)||!this.grenades.has(1))){this.startGrenadeReload();return;}
    // 03CF60 rebuilds the section queue and dispatches its first command once.
    this.loadCommands();
    this.startScriptAction(frame,this.commands![this.cursor++]);
    return;
   }
   if(this.startScriptAction(frame,this.commands[this.cursor++]))return;
  }
 }
 /** 036230 schedules 45/1 then 32 when a grounded, unaware actor is alerted. */
 noticeDamage(heading:number,collision:NativeMapCollision){
  const {actor}=this,model=actor.model,body=actor.physics;
  if(this.state!==1||this.cautiousSight||!model||!body||!(body.contactFlags&1)||actor.workView.getInt16(80,true)<=0)return;
  const ground=collision.sampleFloor(...model.position,0,false,this.floor).height;
  if(ground===collision.noFloor||model.position[2]>f(ground+f(.1)))return;
  this.damageNotice={heading,idle:false,remaining:1800};
 }
 /** 03FA10 optionally requires sight. Scout calls still require 035F30's floor check. */
 observeDecoy(decoy:NativePoolActor,radius:number,collision:NativeMapCollision,actors:()=>Iterable<NativeWorldActor>,requireSight=true,force=false){
  const {actor}=this,work=actor.workView;
  if(!this.aiOwner||this.targetDisabled||work.getInt16(80,true)<=0)return;
  const alerted=this.state===2||this.state===4,cautious=this.cautiousSight&&!alerted;
  if(requireSight&&(this.sightWarmup||this.aiOwner.scanDisabled()||!nativeAiTargetVisible(actor,actor.model!.heading,decoy,collision,actors,this.floor,this.sightCone,
   alerted?this.alertSightRange:this.sightRange,cautious,this.sightNear*(alerted?2:1))))return;
  if(this.decoy){this.decoy.remaining=180;return;}
  if(!this.acceptsCombatNotice)return;
  const command=work.getUint16(190,true);
  if((!force&&(this.state===2||this.state===3))||[25,26,27,37,38,47,73].includes(command))return;
  if(!requireSight){
   const position=actor.model!.position,ground=collision.sampleFloor(...position,0,false,this.floor).height;
   if(!(actor.physics!.contactFlags&1)||ground===collision.noFloor||position[2]>f(ground+f(.1)))return;
  }
  const position:Position=[...decoy.model!.position],[x,y]=actor.model!.position;
  const dx=f(position[0]-x),dy=f(position[1]-y);
  if(f(f(dx*dx)+f(dy*dy))<=f(radius*radius))return;
  this.clearPrimaryActions();
  this.sequence.words=null;
  this.waitTicks=null;
  this.scriptPoint=null;
  this.damageNotice=null;
  this.state=4;
  this.useTarget(decoy);
  this.decoy={actor:decoy,generation:decoy.allocationGeneration,position,remaining:180,started:false};
  this.beginApproach(position,1.5,-1,5400,true,this.decoyProbesPath);
  work.setInt16(190,73,true);
 }
 /** 038F60 services actions 73 and 6 until a visible decoy stops refreshing +4852. */
 private updateDecoy(frame:ClassZeroFrame){
  const decoy=this.decoy!,{actor}=this,work=actor.workView;
  if(decoy.remaining<=0){
   this.clearPrimaryActions();
   this.state=2;
   this.useTarget(frame.player);
   this.damageNotice={heading:actor.model!.heading,idle:true,remaining:1800};
   work.setInt16(190,32,true);
   this.targetMotion(frame,1,false);
   return;
  }
  decoy.remaining--;
  if(this.approach){
   if(!decoy.started){this.targetMotion(frame,16);decoy.started=true;}
   if(this.liveTarget===decoy.actor&&decoy.actor.allocationGeneration===decoy.generation&&decoy.actor.model)
    decoy.position=[...decoy.actor.model.position];
   this.advanceApproach(frame,decoy.position);
   if(!this.approach){work.setInt16(190,6,true);this.targetMotion(frame,46);}
  }
 }
 private updateDamageNotice(frame:ClassZeroFrame){
  const notice=this.damageNotice!,actor=this.actor,model=actor.model!,work=actor.workView;
  if(!notice.idle){
   const angle=nativeAngleDifference(model.heading,notice.heading);
   if(Math.abs(angle)>f(Math.PI/180)){
    work.setInt16(190,45,true);this.targetMotion(frame,73);this.turnToward(notice.heading,frame.clock.normalizedDelta);
    return;
   }
   this.targetMotion(frame,0,false);work.setInt16(190,32,true);
   this.state=2;notice.idle=true;
   return;
  }
  const flags=model.channels[0]!.flags;
  if(this.scoutAlertQueued){
   if(flags&0x801||(!(flags&0x20)&&(flags&2)))this.startScoutAlertAction();
   return;
  }
  if(frame.player&&(flags&0x801||(!(flags&0x20)&&(flags&2)))){
   if(!this.aiOwner)throw Error('Native0045E0 enemy notice RNG unavailable');
   notice.heading=nativeWrapAngle(f(model.heading+this.aiOwner.random.inclusive(-30,30)));
   notice.idle=false;
   return;
  }
  if(notice.remaining>0)notice.remaining--;
  else throw Error('Native03D740 alert timeout transition unavailable');
 }
 private readScriptPoint(index:number):Position{
  const source=this.actor.eventPlacement;
  if(!source||index<0||index>=124)throw Error('Native 039AC0 POST_ENM position unavailable');
  const view=new DataView(source.buffer,source.byteOffset,source.byteLength),at=80+20*index;
  const point:Position=[view.getFloat32(at,true),view.getFloat32(at+4,true),view.getFloat32(at+8,true)];
  if(!point.every(Number.isFinite))throw Error('Native 039AC0 invalid POST_ENM position');
  return point;
 }
 private refreshScriptGround(frame:ClassZeroFrame){
  const {model,physics:body}=this.actor,[x,y]=model!.position;
  body!.groundHeight=frame.collision.sampleFloor(x,y,body!.groundHeight,0,false,this.floor).height;
  body!.flags&=~1;
 }
 private scriptLanded(frame:ClassZeroFrame){
  const {model,physics:body}=this.actor,[x,y,z]=model!.position;
  if(body!.verticalVelocity!==0){this.landingQuietTicks=0;return false;}
  if(z===body!.groundHeight){
   if(frame.collision.sampleFloor(x,y,z,0,false,this.floor).height!==frame.collision.noFloor)return true;
   return this.landingQuietTicks++>=3;
  }
  return ++this.landingQuietTicks>=3;
 }
 private placeOnScriptPoint(index:number){
  const {actor}=this,{model,physics:body}=actor;
  if(!model||!body)throw Error('Native 039AC0 action 68 actor detached');
  const point=this.readScriptPoint(index);
  for(let i=0;i<3;i++)model.position[i]=body.position[i]=point[i];
  body.groundHeight=point[2];
  model.placementRevision++;
  model.flags&=~0x1000;
  actor.workView.setInt16(190,68,true);
 }
 private stepScriptPoint(frame:ClassZeroFrame,point:NonNullable<PlacedEnemyController['scriptPoint']>){
  const {model,physics:body,workView:work}=this.actor;
  if(!model||!body)throw Error('Native 026750 actor detached');
  const dx=f(point.position[0]-model.position[0]),dy=f(point.position[1]-model.position[1]);
  const angle=nativeBearing([...model.position],[...point.position]);
  if(point.action===72){
   if(Math.abs(nativeAngleDifference(model.heading,angle))<=f(Math.PI/180))return false;
   this.targetMotion(frame,73);
   this.turnToward(angle,frame.clock.normalizedDelta);
   return true;
  }
  // 026750 / 028B90: the direct action has no time limit and completes strictly inside 0.5m in XY.
  if(f(f(dx*dx)+f(dy*dy))<.25)return false;
  const running=point.action===34;
  this.targetMotion(frame,running?16:2);
  const difference=this.turnToward(angle,frame.clock.normalizedDelta),heading=model.heading;
  const state:NativeMovementState={speed:work.getFloat32(40,true),targetSpeed:work.getFloat32(44,true),
   walkAcceleration:work.getFloat32(48,true),walkSpeed:work.getFloat32(52,true),runAcceleration:work.getFloat32(56,true),runSpeed:work.getFloat32(60,true),
   turnSlowdown:work.getFloat32(64,true),heading,targetHeading:angle,turnRate:work.getFloat32(76,true)};
  const vectors:NativeMotionVectors={physicsFlags:body.flags,directXY:[body.position[0],body.position[1]],pendingXY:[body.pendingMovement[0],body.pendingMovement[1]]};
  const scale=f(f(f(Math.PI)-Math.abs(difference))/f(Math.PI));
  const result=nativeAccelerate(state,vectors,{running,movementAngle:heading,facingAngle:heading,analogScale:1,speedMultiplier:scale,normalizedDelta:frame.clock.normalizedDelta});
  const destination=result.channel==='directXY'?body.position:body.pendingMovement;
  [destination[0],destination[1]]=vectors[result.channel];
  work.setFloat32(40,state.speed,true);work.setFloat32(44,state.targetSpeed,true);
  return true;
 }
 private startScriptAction(frame:ClassZeroFrame,cmd:{command:number;argument:number;extra:number}|undefined){
  const state=this.sequence,work=this.actor.workView;
  if(cmd?.command===-1)throw Error('Native038050 POST_ENM action unavailable: '+cmd.argument);
  if(cmd?.command===29&&(this.rescue||this.kind===15)){
   // 043140/0423E0 mark the resident NPC defeated. Their terminal action completes immediately.
   this.clearPrimaryActions();
   state.words=null;
   this.scriptRetired=true;
   this.rescueHealthVisible=false;
   this.releaseRescueHealth();
   this.actor.physics!.flags|=this.rescue?0x90:0x80;
   work.setInt16(190,29,true);
   return true;
  }
  this.actor.stageFlags&=~1;
  this.actor.physics!.flags&=0xdfef;
  if(this.rescue){
   this.actor.flags|=0x10000;
   if(cmd?.command===20){
    this.rescueHealthVisible=true;
    this.startSequence(rescueIdle);
    state.variables[0]=126;
    work.setInt16(190,20,true);
    return true;
   }
  }
  // 043140 and 0423E0 both protect scripted NPC routes during actions 33/34.
  if((this.kind===15||this.rescue)&&(cmd?.command===33||cmd?.command===34))this.actor.physics!.flags|=0x2010;
  if(cmd?.command===59){
   work.setInt32(280,cmd.argument,true);
   work.setInt16(190,59,true);
   if(this.rescue)this.leaveRescueDefense();
   return false;
  }
  if(cmd?.command===68){this.placeOnScriptPoint(cmd.argument);return false;}
  if(cmd?.command===61){
   if(cmd.argument===0){
    // 03B92B → virtual +16/00E3A0 resets the current task and both queue indices.
    this.state=0;
    this.cautiousSight=false;
    this.automaticAiEnabled=false;
    this.queue.readIndex=this.queue.count=0;
    this.commands=null;
    this.cursor=0;
    this.sequence.words=null;
    this.clearSequenceAction();
   }
   if(cmd.argument===2)this.approachStartsWaiting=false;
   this.ambientAlerts=false;
   work.setInt16(190,61,true);
   return cmd.argument===0;
  }
  if(cmd?.command===82){
   // 039AC0(82) sets the authored center and radius without changing action +190.
   this.clearSequenceAction();
   this.patrolBoundary={center:this.readScriptPoint(cmd.extra),radius:f(cmd.argument/1000)};
   return false;
  }
  if(cmd?.command===93){
   const {extra,argument}=cmd;
   if(extra<0||extra>=state.timers.length)throw Error('Native039AC0 authored timer assignment outside bank');
   const presets=this.authoredTimerPresets??=new Float32Array(state.timers.length);
   presets[extra]=state.timers[extra]=argument;
   return false;
  }
  if(cmd?.command===94){
   const index=cmd.argument;
   if(index<0||index>=state.timers.length)throw Error('Native039AC0 authored timer wait outside bank');
   this.clearSequenceAction();
   this.startSequence(authoredTimerWait);
   state.timerIndex=index;
   state.timers[index]=this.authoredTimerPresets?.[index]??0; // Unassigned preset is zero in 03E790.
   work.setInt16(190,94,true);
   return true;
  }
  if(cmd?.command===74){this.cautiousSight=true;return false;}
  if(cmd?.command===99){this.decoyProbesPath=cmd.argument!==0;return false;}
  if(cmd?.command===106){requestNativeActorMotion(this.actor,cmd.argument);return false;}
  if(cmd?.command===107){this.acceptsCombatNotice=false;return false;}
  if(cmd?.command===77){
   this.startSequence(authoredLanding);
   work.setInt16(190,77,true);
   return true;
  }
  this.clearSequenceAction();
  if(cmd?.command===70){
   work.setInt16(190,70,true);
   if(!frame.player){
    if(!this.aiOwner)throw Error('Native029420 ally turn RNG owner unavailable');
    this.startSequence(trackingSteps[this.aiOwner.random.inclusive(0,1)]);
    return true;
   }
   const source=this.liveTarget??frame.player;
   if(!source.model)throw Error('Native02A1F0 ally model unavailable');
   const position:Position=[...source.model.position];
   this.allyNotice={actor:source,generation:source.allocationGeneration,position,waiting:false};
   this.beginApproach(position,this.rescueApproachRadius,cmd.argument>0?2*cmd.argument:cmd.argument,300,true);
   this.targetMotion(frame,16);
   return true;
  }
  if(cmd?.command===32){
   this.startSequence(rescueIdle);
   work.setInt16(190,32,true);
   return true;
  }
  if(cmd?.command===62){
   if(cmd.argument!==0&&cmd.argument!==2)throw Error('Native039AC0 leap variant unavailable');
   this.cautiousSight=false; // 039AC0(62) clears +4760 before starting the leap.
   this.startActionImpulse(f(cmd.extra/1000),0);
   this.startSequence(cmd.argument===0?authoredDropLeap:authoredLeap);
   work.setInt16(190,62,true);
   return true;
  }
  if(!cmd){
   state.words=classZeroFallback;
   state.pc=state.lastOpcode=state.delay=state.initialDelay=0;
   this.repeats=0;
   work.setInt16(190,0,true);
  }else if(cmd.command===33||cmd.command===34||cmd.command===72){
   if(cmd.extra!==0)throw Error('Native 039AC0 authored route variant unavailable: '+cmd.extra);
   const position=this.readScriptPoint(cmd.argument),model=this.actor.model!;
   if(cmd.command===72&&position[0]===model.position[0]&&position[1]===model.position[1])
    throw Error('Native 039AC0 action 72 coincident point fallback unavailable');
   this.scriptPoint={position,action:cmd.command};
   work.setInt16(190,cmd.command,true);
  }else if(cmd.command===35){
   this.waitTicks=cmd.argument>0?2*cmd.argument:cmd.argument;
   state.words=classZeroTimedIdle;
   state.pc=state.lastOpcode=state.delay=state.initialDelay=0;
   this.repeats=0;
   work.setInt16(190,35,true);
  }else if(cmd.command===109){
   this.cueSlots.fill(-1);
   this.startSequence(authoredCueWait);
   work.setInt16(190,109,true);
  }else if(cmd.command===46||cmd.command===64){
   // 039AC0(64) adds 166 so 042CF0 selects an authored clip directly.
   // Both actions share 02A4B0 and 027C20's restart counter.
   state.variables[0]=cmd.argument+(cmd.command===64?166:0);
   state.words=cmd.extra?wait3Cycles:wait3Loop;
   state.pc=state.lastOpcode=state.delay=state.initialDelay=0;
   this.repeats=Math.max(0,cmd.extra-1);
   work.setInt16(190,cmd.command,true);
  }else{
   // 039AC0(60) -> 037F80(0) / 03DE50(0,1): publish the target and
   // defer attached effects until the later controller phase.
   this.sightLossEnabled=false; // Action 60 clears the +1660 sight-loss enable byte.
   this.acceptsCombatNotice=true; // 037F80 writes +4754 on combat entry.
   this.state=3;
   this.enteredPlayerCombat=!this.rescue;
   this.useTarget(frame.player);
  if(!this.rescue){this.setScoutAlarm(true);this.effectPending=true;}
   this.actor.workView.setInt16(190,60,true);
  }
  return true;
 }
 /** 03CF60 mode 3 first checks the nearby player, then the live +0x800
  * controller list, then the actor named by A0C10. */
 private selectCombatTarget(frame:ClassZeroFrame){
  const player=frame.player,assigned=this.assignedTarget;
  if(!assigned||!player?.model)return player;
  const model=this.actor.model!,from=model.position,radius=this.targetRadius,limit=f(radius*radius);
  const origin:WorldPoint=[...from];
  const measure=(p:WorldPoint)=>{
   const dx=f(p[0]-from[0]),dy=f(p[1]-from[1]);
   return f(f(dx*dx)+f(dy*dy));
  };
  const bearing=nativeBearing(origin,[...player.model.position]);
  if(f(Math.sqrt(measure(player.model.position)))<radius
   &&nativeAiAngleWithin(model.heading,nativeWrapAngle(f(bearing-f(1.308997))),nativeWrapAngle(f(bearing+f(1.308997)))))return player;
  let nearest:NativePoolActor|null=null,nearestSquared=limit;
  for(const controller of frame.controllers){
   const candidate=controller?.actor;
   if(!(candidate instanceof NativePoolActor)||!candidate.model||!(candidate.flags&0x800)||!candidate.workView.getInt16(80,true))continue;
   const squared=measure(candidate.model.position);
   const angle=nativeBearing(origin,[...candidate.model.position]);
   if(squared<nearestSquared&&nativeAiAngleWithin(model.heading,nativeWrapAngle(f(angle-f(1.308997))),nativeWrapAngle(f(angle+f(1.22173059))))
    &&nativeEnemyTargetReachable(this.actor,candidate,frame.collision,frame.actors,this.floor,f(Math.sqrt(squared)))){
    nearest=candidate;nearestSquared=squared;
   }
  }
  if(nearest)return nearest;
  const target=assigned.actor;
  if(target.allocationGeneration===assigned.generation&&target.serial&&target.model&&target.workView.getInt16(80,true)
   &&frame.controllers.some(c=>c?.actor===target&&!(c instanceof PlacedEnemyController&&c.targetDisabled)))return target;
  this.restoreDefaultTarget(player);
  return player;
 }
 /** 042B40 → 040460 ranks reachable, live enemies by distance from the authored center. */
 private selectRescueTarget(frame:ClassZeroFrame){
  const center=this.patrolBoundary?.center??this.patrolOrigin,radius=this.patrolBoundary?.radius??10;
  // The native probe uses +3196, the default zero-height AI parameter, after the center's XY.
  const origin:[number,number,number]=[center[0],center[1],0],limit=f(radius*radius);
  let fallback:NativePoolActor|null=null,target:NativePoolActor|null=null,closest=limit,best=limit;
  for(const controller of frame.controllers){
   if(!(controller instanceof PlacedEnemyController))continue;
   const candidate=controller.actor;
   if(!candidate.serial||!candidate.model||!(candidate.flags&4)||!candidate.workView.getInt16(80,true))continue;
   const dx=f(candidate.model.position[0]-origin[0]),dy=f(candidate.model.position[1]-origin[1]);
   const squared=f(f(dx*dx)+f(dy*dy));
   if(squared>=limit||!nativeEnemyTargetReachable(this.actor,candidate,frame.collision,frame.actors,this.floor,f(Math.sqrt(squared)),origin))continue;
   if(squared<closest){closest=squared;fallback=candidate;}
   const action=candidate.workView.getUint16(190,true);
   if(squared<best&&!rescueTargetDeferredActions.has(action)){
    best=squared;target=candidate;
   }
  }
  return target??fallback;
 }
 /** 0423E0(30) uses one shared RNG draw and movement program 104. */
 private startRescuePatrol(frame:ClassZeroFrame){
  const center=this.patrolBoundary?.center??this.patrolOrigin,radius=this.patrolBoundary?.radius??10;
  const angle=this.aiOwner!.random.float(-3.1241393,Math.PI);
  const goal:Position=[f(center[0]+f(f(Math.cos(angle))*radius)),f(center[1]+f(f(Math.sin(angle))*radius)),this.actor.model!.position[2]];
  this.clearSequenceAction();
  this.patrolDestination=goal;
  this.beginApproach(goal,1.5,60,300,false);
  this.actor.flags|=0x10000;
  this.actor.stageFlags&=~1;
  this.actor.physics!.flags&=0xdfef;
  this.actor.workView.setInt16(190,30,true);
  this.targetMotion(frame,17);
 }
 private advanceTargetSequence(frame:ClassZeroFrame){
  if(this.grenadeAim!==null||!this.sequence.words)return false;
  if(this.capture){
   const {victim,generation,pose,basis}=this.capture;
   if(victim.allocationGeneration!==generation||!victim.serial||!victim.model){
    this.clearSequenceAction();this.sequence.words=null;
    return true;
   }
   const model=this.actor.model!,from=model.position,to=victim.model.position;
   const dx=f(to[0]-from[0]),dy=f(to[1]-from[1]);
   basis[13]=f(1.5-f(Math.sqrt(f(f(dx*dx)+f(dy*dy)))));
   basis[14]=f(to[2]-from[2]);
   pose.setJointBasis(model,1,basis); // 26690/107A30
  }
  const channel=this.actor.model!.channels[0],attack=this.attack;
  if(!channel||this.swinging&&!attack)throw Error('Native02A300 class0 sequence owner unavailable');
  const complete=updateNativeAiSequence(this.sequence,{
   ...this.sequenceActionBackend(frame),
   motion:request=>this.targetMotion(frame,request.semantic,request.loop,request.reuse),
   motionFlags:()=>channel.flags,
   setCue:(slot,cue)=>{if(slot<0||slot>=this.cueSlots.length)throw Error('Native02BEC0 cue slot outside controller');this.cueSlots[slot]=cue;}
  },frame.clock.normalizedDelta);
  if((this.swinging||this.throwingGrenade)&&attack&&(channel.flags&4)){for(let i=0;i<this.cueSlots.length;i++)if(this.cueSlots[i]>=0&&(channel.commands&(0x100<<i)))attack.playCue(this.cueSlots[i]);}
  // 030F10 calls the slot search without registering a projectile.
  if(this.throwingGrenade&&this.grenadeReserveTicks>=0&&this.grenadeReserveTicks--===0)this.grenades!.reserveNext();
  if(complete){
   if(this.rampage)this.clearSequenceAction();
   if(!(this.kind===7&&this.actor.workView.getInt16(190,true)===55&&this.approach))this.swinging=false;
   this.throwingGrenade=false;this.sequence.words=null;
  }
  return true;
 }
 /** 035D40 switches the existing controller to phase 8 after player entry. */
 startControl(){
  const {actor}=this,heading=actor.model!.heading;
  this.clearPrimaryActions();this.sequence.words=null;
  this.scriptPoint=null;this.waitTicks=null;this.damageNotice=null;
  this.state=8;this.controlRunTicks=0;
  if(this.kind===7)this.flyingProjectileMask=2053;
  this.placeHeading(heading);
  actor.workView.setFloat32(68,heading,true);actor.workView.setFloat32(72,heading,true);
  actor.workView.setInt16(190,0,true);
 }
 /** 03DBC0 queues the ordinary phase-9 resume without replacing the actor. */
 stopControl(){
  if(this.state!==8)return;
  this.clearPrimaryActions();this.sequence.words=null;
  this.sightWarmup=true;this.resumeAction=this.enteredPlayerCombat?60:2;
  this.ambientAlerts=true;
  this.state=9;
  if(this.kind===7)this.flyingProjectileMask=2049;
  this.actor.workView.setInt16(190,0,true);
 }
 private updateControlled(frame:ClassZeroFrame){
  const g=frame.controlInput;
  if(!g)throw Error('Native03D940 control input unavailable');
  if(this.advanceGrenadeAim(frame))return;
  if(this.advanceTargetSequence(frame))return;
  const clock=frame.clock,work=this.actor.workView;
  const running=!!(g.readWord(0x80352c)&g.readWord(0x7b92cc));
  const run=running||this.controlRunTicks>0;
  this.controlRunTicks=running?480:Math.max(0,this.controlRunTicks-clock.integerDelta);
  const edge=g.readWord(0x80352e);
  if(edge&g.readWord(0x7b92d0))return;
  if(edge&g.readWord(0x7b92f0)){
   if(this.kind===5||(this.kind===7&&this.controlAttack>=12)||(this.rampage&&this.controlAttack===11)){
    this.startTargetAction({command:this.controlAttack,argument:0,extra:0},frame);
    return;
   }
   if(this.controlAttack<11||this.controlAttack>(this.kind===4&&this.shieldAttached?14:13)||
    this.kind===3&&this.controlAttack>12||!this.attack)throw Error('Native03DB10 control attack unavailable: '+this.controlAttack);
   this.clearSequenceAction();this.cueSlots.fill(-1);
   work.setInt16(190,this.controlAttack,true);
   if(this.grenades){this.startGrenadeAttack(this.controlAttack);return;}
   if(this.kind===3){this.startMeleeAttack(this.controlAttack===11);return;}
   if(this.kind===4){this.startShieldAttack(this.controlAttack);return;}
   if(!this.sequencePool)throw Error('Native03DB10 control attachment owner unavailable');
   this.attackDamage=work.getInt16(200+2*(this.controlAttack-11),true);
   this.attackKind=7;this.swinging=true;
   this.startSequence(shieldlessStrikes[this.controlAttack-11]);
   this.attack.playCue(50027);
   return;
  }
  if(!g.readFloat(0x803520)){
   this.controlRunTicks=0;work.setInt16(190,0,true);this.targetMotion(frame,0);return;
  }
  const heading=nativeWrapAngle(f(g.readFloat(0x80351c)+nativeWrapAngle(f(g.readFloat(0x802cdc)-f(Math.PI/2)))));
  work.setFloat32(176,heading,true);
  work.setInt16(190,0,true);
  this.stepApproach({goal:this.actor.model!.position},frame,run,heading);
  this.targetMotion(frame,run?13:2);
 }
 private updateTargetAction(frame:ClassZeroFrame){
  const {model,workView:work}=this.actor,ai=this.aiOwner;
  if(!model||!ai)throw Error('Native03CF60 class0 target selection owner unavailable');
  if(this.patrolDestination){
   this.advanceApproach(frame,this.patrolDestination);
   if(!this.approach)this.patrolDestination=null;
   return;
  }
  if(this.kind===7&&work.getInt16(190,true)===55&&this.approach){
   const target=this.liveTarget?.model??frame.player?.model;
   if(target)this.advanceApproach(frame,target.position,false);
   else this.approach=null;
   if(this.approach)this.advanceTargetSequence(frame);
   else{this.clearSequenceAction();this.sequence.words=null;this.swinging=false;work.setInt16(190,0,true);}
   return;
  }
  if(this.rescue&&this.approach&&!this.liveTarget)this.approach=null;
  if(this.advanceTargetSequence(frame)||this.predictiveAim)return;
  if(this.grenadeAim===null&&!this.facingTarget&&!this.approach&&this.queue.readIndex>=this.queue.count){
   if(this.rescue){
    const target=this.selectRescueTarget(frame);
    this.useTarget(target);
    if(!target){this.startRescuePatrol(frame);return;}
   }else this.useTarget(this.selectCombatTarget(frame));
  }
  const targetActor=this.liveTarget;
  if(!targetActor?.model&&this.rampage&&this.approach){
   this.approach=null;this.swinging=false;
   return;
  }
  if(!targetActor?.model)throw Error('Native03CF60 class0 target selection owner unavailable');
  const target=targetActor.model,dx=f(target.position[0]-model.position[0]),dy=f(target.position[1]-model.position[1]);
  const squared=f(f(dx*dx)+f(dy*dy));
  if(this.advanceGrenadeAim(frame))return;
  if(this.facingTarget){
   const goal=nativeBearing([...model.position],[...target.position]),difference=nativeAngleDifference(model.heading,goal);
   // 025AC0 completes on its asymmetric angular tolerance or the frame limit.
   if(this.facingTarget.left<=0||(difference>=f(-.000026179941)&&difference<=f(.0002617994))){this.facingTarget=null;return;}
   if(this.facingTarget.left>0)this.facingTarget.left--;
   this.targetMotion(frame,73);
   // Sequence 29's 34/0/0 and 18 select target-facing with no translation.
   if(squared!==0)this.turnToward(goal,frame.clock.normalizedDelta);
   return;
  }
  if(this.approach){this.advanceApproach(frame,[...target.position]);return;}
  if(this.queue.readIndex>=this.queue.count){
   chooseEnemyActions(this.actor,targetActor,ai,this.queue,squared,this.firstAiSelection,
    ()=>this.sightWarmup||ai.scanDisabled()||!nativeAiTargetVisible(this.actor,model.heading,targetActor,frame.collision,frame.actors,this.floor,this.sightCone,this.sightRange,this.cautiousSight),action=>{
    if(this.rampage)dispatchNativeRampageAction(this.queue,action.id,action.argument,0,f(Math.sqrt(squared)),ai.random.inclusive);
    else if(this.kind===7&&action.id>=16&&action.id<=18){
     // 068BD0 expands these choices without the common history write.
     // 0691D0(13) has no consumer for the second command's PARAMS word.
     const actions=[[53,13],[14,55],[15,29]][action.id-16];
     for(const command of actions)if(this.queue.count<64){
      const index=this.queue.count++;
      this.queue.commands[index]=command;this.queue.arguments[index]=action.argument;this.queue.extras[index]=0;
     }
    }
    else if(this.kind===5&&(action.id===14||action.id===15)){
     // 066400 schedules a fixed-duration aim before either attack.
     if(this.queue.count<64){
      const index=this.queue.count++;
      this.queue.commands[index]=53;this.queue.arguments[index]=23;this.queue.extras[index]=0;
     }
     if(this.queue.count<64){
      const index=this.queue.count++;
      this.queue.commands[index]=action.id===14?11:12;this.queue.arguments[index]=this.queue.extras[index]=0;
     }
    }else if(this.kind===5&&action.id===47){
     if(this.queue.count<64){
      const index=this.queue.count++;
      this.queue.commands[index]=55;this.queue.arguments[index]=this.queue.extras[index]=0;
     }
    }
    else dispatchNativeAiAction(this.queue,action.id,action.argument,0,ai.random.inclusive);
   });
   this.firstAiSelection=false; // 03CF60 clears controller +4753 after 003C90.
  }
  consumeNativeAiCommand(this.queue,command=>this.startTargetAction(command,frame));
 }
 private startTargetAction(command:NativeAiCommand,frame:ClassZeroFrame){
  if(this.rescue&&command.command===30){this.startRescuePatrol(frame);return;}
  if(this.kind===5){
   const action=command.command;
   this.setBallMotionRate(false);
   if(action===55){this.startBallRoll();return;}
   if(action===18||action===53){
    const target=this.liveTarget??frame.player;
    if(!target?.model)throw Error('Native029020 class5 aim target unavailable');
    const fixedDuration=action===53;
    this.startPredictiveAim(target,action,fixedDuration?command.argument:3*command.argument||1,
     fixedDuration?8:50,f(2*this.ballAimSpeed),fixedDuration, fixedDuration?ballWindup:ballTrack);
    return;
   }
   if(action===47||action===56)
    throw Error('Native066A40 class5 rolling action unavailable: '+action);
   if(action>=11&&action<=15||action===20){
    const {actor,attack}=this;
    if(action!==20&&!attack)throw Error('Native066A40 class5 attack cue owner unavailable');
    this.clearSequenceAction();
    actor.stageFlags&=~1;actor.physics!.flags&=0xdfef;
    actor.workView.setInt16(190,action===13||action===14?15:action,true);
    this.cueSlots.fill(-1);
    this.swinging=action!==20;
    if(action===20){this.startSequence(ballRetreat);return;}
    const variant=Math.min(2,action-11);
    this.attackKind=variant===0?13:7;
    this.attackDamage=actor.workView.getInt16(200+2*variant,true);
    this.startSequence(ballAttacks[variant]);
    attack!.playCue(50027);
    return;
   }
  }
  if(this.kind===7){
   if(command.command===53){
    const duration=frame.flyingWindupTicks,target=frame.player;
    if(!target?.model||duration===undefined)throw Error('Native0691D0 flying windup player or PARAMS64 unavailable');
    this.startPredictiveAim(target,53,duration,8,f(this.flyingAimSpeed*2),true,flyingWindup);
    this.flyingProjectileMask=1;
    this.sequence.variables[0]=duration;
    return;
   }
   if(command.command===55){
    const target=this.liveTarget?.model??frame.player?.model,multiplier=frame.flyingApproachSpeed;
    if(!target||!this.attack||multiplier===undefined)throw Error('Native0691D0 flying approach owners unavailable');
    this.clearSequenceAction();
    this.actor.stageFlags&=~1;this.actor.physics!.flags&=0xdfef;
    this.actor.workView.setInt16(190,55,true);
    this.beginApproach([...target.position],f((command.extra||1000)/1000),-1,300,true);
    this.attackKind=19;this.attackDamage=this.actor.workView.getInt16(208,true);this.swinging=true;
    this.cueSlots.fill(-1);this.startSequence(flyingApproach);this.sequenceSpeed=multiplier;
    this.attack.playCue(249);
    return;
   }
   if(command.command===15){this.startFlyingDetonation(frame);return;}
   const attack=flyingAttacks[command.command-12];
   if(attack){
    if(!this.attack)throw Error('Native0691D0 flying attack cue owner unavailable');
    this.clearSequenceAction();
    this.actor.stageFlags&=~1;this.actor.physics!.flags&=0xdfef;
    this.actor.workView.setInt16(190,command.command,true);
    if(command.command===14)this.attackKind=19;
    this.startSequence(attack);this.cueSlots.fill(-1);this.swinging=true;
    this.attack.playCue(50027);
    return;
   }
  }
  if(this.grenades){
   if(command.command===55||(command.command===2&&(!this.grenades.has(0)||!this.grenades.has(1)))){this.startGrenadeReload();return;}
   if(command.command>=11&&command.command<=13){
    this.startGrenadeAttack(command.command);
    return;
   }
  }
  const wait=classZeroWaitVariants.get(command.command);
  const classThreeIdle=(this.kind===3||this.rampage)&&[4,5,102,104,105].includes(command.command);
  if(this.rampage&&[22,55].includes(command.command))
   throw Error('Native067B60 class6 attack unavailable: '+command.command);
  const classThreeAction=this.kind===3&&(command.command===11||command.command===53);
  const rampageAttack=this.rampage&&[11,12,13,15,41,54,56,57,58].includes(command.command);
  if(this.kind===4&&command.command===14&&!this.shieldAttached)throw Error('Native039AC0 unshielded bind attack unavailable');
  const trackingStep=(this.kind===1||this.kind===4)&&[10,65,66].includes(command.command);
  const shieldAction=this.kind===4&&[11,13,14].includes(command.command);
  const rescueApproach=this.rescue&&command.command===11;
  if(!wait&&!classThreeIdle&&!classThreeAction&&!rampageAttack&&!shieldAction&&!trackingStep&&!rescueApproach&&command.command!==0&&command.command!==8&&command.command!==9&&command.command!==12&&command.command!==18)throw Error('Native039AC0 target action unavailable: '+command.command);
  const work=this.actor.workView;
  this.clearSequenceAction();
  this.actor.stageFlags&=~1;
  this.actor.physics!.flags&=0xdfef;
  work.setInt16(190,command.command,true);
  if(rampageAttack){this.startRampageAttack(command,frame);return;}
  const target=this.liveTarget?.model;
  if(rescueApproach){
   this.actor.flags&=~0x10000;
   if(frame.player){
    if(!target)throw Error('Native042B40 rescue approach target unavailable');
    this.beginApproach([...target.position],this.rescueApproachRadius,180,300,false);
    this.targetMotion(frame,17);
   }
   return;
  }
  if(this.rescue)this.actor.flags|=0x10000;
  if(command.command===0){
   // 03CF00 still dispatches action 0 when selection only writes AI work.
   // 039AC0's default task runs 02A300(1) before the next selection.
   this.startSequence(classZeroFallback);
   return;
  }
  if(classThreeIdle){
   if(!this.attack)throw Error('Native069990 class3 cue owner unavailable');
   this.startSequence(classThreeWait);
   this.attack.playCue(50027);
   return;
  }
  if(this.kind===4&&command.command===2&&!this.shieldAttached){
   this.sequence.variables[0]=112;
   this.startSequence(shieldlessIdle);
   return;
  }
  if(wait){
   // 039AC0(1–5) selects 02A400 variants 0–3 and waits on the same motion channel.
   this.startSequence(wait);
   return;
  }
  if(trackingStep){
   const variant=command.command===10?this.aiOwner!.random.inclusive(0,1):command.command-65;
   this.startSequence(trackingSteps[variant]);
   return;
  }
  if(this.kind===4&&[11,12,13,14].includes(command.command)){
   this.startShieldAttack(command.command);
   return;
  }
  if(command.command===12||command.command===11){
   this.startMeleeAttack(command.command===11);
   return;
  }
  if(command.command===53){
   this.startSequence(classThreeGuard);
   this.sequence.variables[0]=command.argument;
   return;
  }
  if(command.command===18){
   const duration=command.argument||1;
   this.facingTarget={left:duration>0?duration*2:duration};
   return;
  }
  // 039AC0(8/9) → 02A1F0 begins with bank 23, 25 or 27 and copies the option to +208.
  if(!target)throw Error('Native039AC0 approach target unavailable');
  const fast=command.command===9,gait=this.cautiousSight?13:fast?16:2,nearBudget=300;
  this.beginApproach([...target.position],this.approachRadius,command.argument>0?command.argument*2:command.argument,nearBudget,fast);
  this.targetPursuit={waiting:this.approachStartsWaiting,gait,nearBudget};
  this.targetMotion(frame,gait);
 }
 private startPredictiveAim(target:NativePoolActor,action:number,ticks:number,lead:number,speed:number,fixedDuration:boolean,program:Int32Array){
  this.clearSequenceAction();
  this.actor.stageFlags&=~1;this.actor.physics!.flags&=0xdfef;
  this.actor.workView.setInt16(190,action,true);
  this.swinging=false;
  const point:WorldPoint=[...target.model!.position];
  this.predictiveAim={actor:target,generation:target.allocationGeneration,left:ticks,
   minimum:8,lead,speed,last:point,point,history:new Float32Array(12),fixedDuration};
  this.predictAim(point);
  this.startSequence(program);
 }
 /** 029020 / 02A520 use four position deltas, with a bounded correction from the direct heading. */
 private predictAim(point:WorldPoint){
  const aim=this.predictiveAim!,history=aim.history,from:WorldPoint=[...this.actor.model!.position];
  const dx=f(point[0]-from[0]),dy=f(point[1]-from[1]);
  const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
  const vx=f(f(f(f(history[0]+history[3])+history[6])+history[9])*.25);
  const vy=f(f(f(f(history[1]+history[4])+history[7])+history[10])*.25);
  const closing=f(f(f(f(f(history[2]-history[5])+f(history[5]-history[8]))+f(history[8]-history[11]))+
   f(history[11]-distance))*.25);
  const lead=Math.min(60,Math.max(f(.001),f(f(distance/Math.max(f(.0002),f(aim.speed+closing)))+aim.lead)));
  const direct=nativeBearing(from,point);
  const predicted=nativeBearing(from,[f(point[0]+f(lead*vx)),f(point[1]+f(lead*vy)),point[2]]);
  const correction=Math.min(f(Math.PI/4),Math.max(f(-Math.PI/4),nativeAngleDifference(direct,predicted)));
  const heading=nativeWrapAngle(f(direct+correction));
  aim.point=[f(from[0]+f(distance*f(Math.cos(heading)))),f(from[1]+f(distance*f(Math.sin(heading)))),point[2]];
  history.copyWithin(0,3);
  history.set([f(point[0]-aim.last[0]),f(point[1]-aim.last[1]),distance],9);
  aim.last=point;
 }
 /** 065D40 retains action 53 for its full counter; 025990 allows action 18 to finish on facing. */
 private updatePredictiveAim(){
  const aim=this.predictiveAim;
  if(!aim)return;
  const {actor,generation}=aim;
  const remaining=aim.left;
  const point=actor.serial&&actor.allocationGeneration===generation&&actor.model?.position;
  if(!point||remaining<=0){
   this.clearSequenceAction();
   this.sequence.words=null;
   return;
  }
  aim.left--;
  const heading=nativeBearing([...this.actor.model!.position],aim.point);
  if(aim.minimum===0&&Math.abs(nativeAngleDifference(this.actor.model!.heading,heading))<=f(.00087266468)){
   if(!aim.fixedDuration){this.clearSequenceAction();this.sequence.words=null;}
   return;
  }
  if(aim.minimum>0)aim.minimum--;
  this.predictAim([...point]);
 }
 private startRampageAttack({command,argument}:NativeAiCommand,frame:ClassZeroFrame){
  const {actor,attack}=this;
  const liveTarget=this.liveTarget??(command===11?frame.player:null);
  if(!attack||!actor.model||!liveTarget?.model)throw Error('Native067B60 class6 attack owner unavailable');
  this.cueSlots.fill(-1);
  if(command===11){
   const bearing=nativeBearing([...actor.model.position],[...liveTarget.model.position]);
   const side=Number(nativeAngleDifference(actor.model.heading,bearing)>=0);
   this.startSequence(rampageSideStrikes[side]);
   this.sequence.variables[0]=17+side;
   this.attackKind=7;this.swinging=true;
   attack.playCue(50027);
  }else if(command===54){
   this.startSequence(rampageChargeReady);
   this.sequence.variables[0]=argument;
   this.attackKind=8;this.swinging=true;
  }else if(command===15){
   this.startSequence(rampageReach);
   this.attackKind=11;
   this.attackDamage=actor.workView.getInt16(208,true);this.swinging=true;
   attack.playCue(50027);
  }else if(command===58){
   this.startSequence(rampageRelease);
   this.sequence.variables[0]=39;
  }else if(command===41){
   this.startSequence(rampageRecover);
   this.sequence.variables[0]=30+argument;
  }else if(command===56||command===57){
   this.startSequence(rampageEvade[command-56]);
   actor.stageFlags|=1;
  }else if(nativeRampageChargeReachable(actor,liveTarget,frame.collision,frame.actors,this.floor)){
   if(command===12){
    this.startSequence(rampageStraightCharge);
    this.sequence.variables[0]=argument;
    this.attackKind=8;
   }else{
    this.beginApproach([...liveTarget.model.position],this.approachRadius,argument>0?argument*2:argument,300,true);
    this.targetMotion(frame,29);
   }
   actor.stageFlags|=1;this.swinging=true;
   attack.playCue(50027);
  }
 }
 private startMeleeAttack(swipe:boolean){
  if(!this.attack)throw Error('Native039AC0 attack tuning owner unavailable');
  this.startSequence(swipe?classThreeSwipe:this.kind===3?classThreeSwing:classZeroSwing);
  if(this.kind===3)this.attackDamage=this.actor.workView.getInt16(swipe?200:202,true);
  if(this.kind===3&&!swipe){
   this.sequence.variables[0]=30;
   this.startActionImpulse(f(.165),f(.047));
  }
  this.cueSlots.fill(-1);
  this.swinging=true;
  this.attack.playCue(50027);
 }
 private startShieldAttack(command:number){
  if(!this.attack)throw Error('Native06A120 shield attack owner unavailable');
  const work=this.actor.workView;
  const variant=this.shieldAttached?(command===11||command===14?0:1):command-11;
  work.setInt16(190,11+variant,true);
  this.startSequence(this.shieldAttached?(variant===0?classThreeSwipe:classZeroSwing):shieldlessStrikes[variant]);
  this.attackDamage=work.getInt16(200+variant*2,true);
  // The attached shield's heavier strike uses player reaction type 8.
  this.attackKind=this.shieldAttached&&variant===1?8:7;
  this.cueSlots.fill(-1);
  this.swinging=true;
  this.attack.playCue(50027);
 }
 private startGrenadeReload(){
  const grenades=this.grenades!;
  const variant=grenades.has(1)?0:grenades.has(0)?1:2;
  this.actor.physics!.flags&=0xdfef;
  this.actor.workView.setInt16(190,55,true);
  this.startSequence(grenadeReload[variant]!);
 }
 private startGrenadeAttack(command:number){
  const {grenades,attack,actor}=this;
  if(!grenades||!attack)throw Error('Native065820 grenade attack owner unavailable');
  attack.playCue(50027);
  if((command!==12&&!grenades.has(0))||(command!==11&&!grenades.has(1))){this.startGrenadeReload();return;}
  if(this.state!==8&&!this.liveTarget?.model)throw Error('Native029250 grenade throw target unavailable');
  actor.physics!.flags&=0xdfef;
  actor.workView.setInt16(190,command,true);
  this.cueSlots.fill(-1);
  this.grenadeAim=(command-11) as 0|1|2;
  if(command===13)attack.playCue(50027);
 }
 private advanceGrenadeAim(frame:ClassZeroFrame){
  if(this.grenadeAim===null)return false;
  if(!this.grenadeWindup){this.grenadeWindup=true;return true;}
  // 0287D0 requests semantic 73 and stops movement before 025FA0 starts the throw.
  const {model,workView:work}=this.actor,target=this.liveTarget?.model;
  this.targetMotion(frame,73);
  if(target&&model&&(target.position[0]!==model.position[0]||target.position[1]!==model.position[1]))
   this.turnToward(nativeBearing([...model.position],[...target.position]),frame.clock.normalizedDelta);
  work.setFloat32(40,0,true);work.setFloat32(44,0,true);
  this.startSequence(grenadeThrows[this.grenadeAim]!);
  this.grenadeAim=null;this.grenadeWindup=false;this.throwingGrenade=true;this.grenadeReserveTicks=100;
  return true;
 }
 private get attackMask(){return this.state===8?2053:this.kind===7?this.flyingProjectileMask:2049;}
 private releaseGrenade(hand:0|1,frame:ClassZeroFrame){
  const {model,workView:work}=this.actor,target=this.liveTarget??frame.player,ai=this.aiOwner;
  if(!model||!target?.model||!ai||!this.grenades)throw Error('Native064A50 grenade release target unavailable');
  frame.pose.evaluate(model,frame.clock);
  frame.pose.bonePosition(model,hand===0?29:45,this.bone,0);
  this.grenades.launch(hand,[this.bone[0],this.bone[1],this.bone[2]],[...target.model.position],model.heading,
   work.getInt16(190,true)===13,work.getInt16(200+2*hand,true),ai.random,this.attackMask);
 }
 private targetMotion(frame:ClassZeroFrame,semantic:number,loop=true,reuse=true){
  // 042EE0 reads controller +4772. This controller handles class 0;
  // CHARACTER64 row IDs select AI data, whose IDs can overlap other classes.
  const model=this.actor.model!,clip=this.motionClip(semantic),channel=model.channels[0];
  if(!channel||!frame.motion.findClip(model,clip))throw Error('Native02BBB0 target motion unavailable: '+semantic);
  requestNativeAiMotion({get modelFlags(){return model.flags;},set modelFlags(n){model.flags=n;},channels:[channel],hasClip:id=>!!frame.motion.findClip(model,id),linked:[null,null]},
   {semantic,channel:0,loop,reuse,mergeAllowed:true,propagate:false},()=>clip);
 }
 private turnToward(goal:number,delta:number){
  const {model,physics:body,workView:work}=this.actor;
  if(!model||!body)throw Error('Native024260 detached target actor');
  const heading=work.getFloat32(68,true),rate=Math.min(.5,f(delta*work.getFloat32(76,true)));
  const turn=nativeAngleDifference(heading,goal),next=nativeWrapAngle(f(heading+f(turn*rate)));
  work.setFloat32(68,next,true);
  work.setFloat32(72,goal,true);
  model.heading=body.heading=next;
  return turn;
 }
 private beginApproach(goal:Position,near:number,left:number,nearLeft:number,fast:boolean,probePath=true){
  const [lastX,lastY]=this.actor.model!.position,outer=f(near*f(2.2));
  this.targetPursuit=undefined;
  this.approach={left,repath:24,nearLeft,nearSquared:f(near*near),outerSquared:f(outer*outer),goal,gain:1,fast,probePath,lastX,lastY};
 }
 private advanceApproach(frame:ClassZeroFrame,target:Position,move=true){
  const a=this.approach!,[x,y]=this.actor.model!.position,dx=f(target[0]-x),dy=f(target[1]-y);
  const squared=f(f(dx*dx)+f(dy*dy));
  const rampageChase=this.rampage&&this.actor.workView.getInt16(190,true)===13;
  const pursuit=this.targetPursuit;
  // 027620 holds bank 9 until the target leaves the outer range, then
  // re-arms the shorter in-range countdown before resuming the same task.
  if(pursuit&&a.left<=0&&a.left!==-1){
   this.approach=null;this.targetPursuit=undefined;
   return;
  }
  if(pursuit?.waiting){
   if(squared>a.outerSquared){
    pursuit.waiting=false;a.nearLeft=pursuit.nearBudget;
    this.targetMotion(frame,pursuit.gait);
   }
   return;
  }
  if(pursuit&&(squared<a.nearSquared||squared<a.outerSquared&&a.nearLeft===0)){
   pursuit.waiting=true;
   this.targetMotion(frame,0);
   this.actor.workView.setFloat32(40,0,true);
   this.actor.workView.setFloat32(44,0,true);
   return;
  }
  if(squared<a.nearSquared||(a.left<=0&&a.left!==-1)||squared<a.outerSquared&&a.nearLeft===0){
   this.approach=null;
   if(rampageChase)this.swinging=false;
   return;
  }
  if(a.left>0)a.left--;
  if(squared<a.outerSquared)a.nearLeft--;
  // 0277E0 adjusts the planner gain using displacement of the same model.
  const mx=f(x-a.lastX),my=f(y-a.lastY),moved=f(f(mx*mx)+f(my*my)),scale=this.actor.characterId===48?.5:1;
  const threshold=(n:number)=>{const step=f(scale*f(n));return f(step*step);};
  if(moved<threshold(.022))a.gain=Math.min(f(3.8),f(a.gain+f(.075)));
  else if(moved<threshold(.05))a.gain=Math.min(f(3.5),f(a.gain+f(.025)));
  else a.gain=Math.max(1,f(a.gain*(moved<threshold(.1)?f(.95):.5)));
  a.lastX=x;a.lastY=y;
  if(a.repath<=0){
   const planned=nativePlanEnemyPursuit(this.actor,[...target],a.gain,frame.collision,frame.actors,this.floor,a.probePath);
   a.repath=Math.abs(planned.period)*(a.fast?1:2)*(this.actor.characterId===48?1:2);
   a.goal=planned.goal;
  }else a.repath--;
  if(!move)return;
  if(rampageChase)this.stepSequenceRun(frame,nativeBearing([...this.actor.model!.position],[...a.goal]),4,false);
  else this.stepApproach(a,frame,pursuit?pursuit.gait!==2:true);
 }
 private stepApproach(action:{goal:Position},frame:ClassZeroFrame,running=true,goal=nativeBearing([...this.actor.model!.position],[...action.goal])){
  const {model,physics:body,workView:work}=this.actor;
  if(!model||!body)throw Error('Native02AA70 detached approach actor');
  const turn=this.turnToward(goal,frame.clock.normalizedDelta),next=model.heading;
  // 02AE01 → 023970 → 0239D0 consumes this actor's CHARACTER tuning
  // and accumulates input displacement before the common body solve.
  // Both actions select sequence 23 while alert. Opcode 21/1 selects
  // the running acceleration and speed through 02BCA0/02BEB0.
  const acceleration=Math.min(1,work.getFloat32(running?56:48,true)),gaitSpeed=work.getFloat32(running?60:52,true);
  const angularScale=f(f(Math.PI-Math.abs(turn))/f(Math.PI));
  const goalSpeed=f(f(f(f(f(gaitSpeed/60)/60)/60)*1000)*acceleration);
  const previous=work.getFloat32(40,true),speed=f(previous+f(f(goalSpeed-previous)*angularScale));
  work.setFloat32(40,speed,true);
  work.setFloat32(44,goalSpeed,true);
  this.applyLocomotion(body,next,speed,frame.clock.normalizedDelta);
 }
 /** 02AE01 → 023970/0239D0 separates gait speed, acceleration and yaw response. */
 private stepSequenceRun(frame:ClassZeroFrame,goal:number,gain:number,locked:boolean){
  const {model,physics:body,workView:work}=this.actor,delta=frame.clock.normalizedDelta;
  const previousHeading=model!.heading,turn=locked?0:this.turnToward(goal,delta);
  const heading=model!.heading,pi=f(Math.PI),gait=f(work.getFloat32(60,true)*f(f(f(pi-Math.abs(turn))*gain)/pi));
  const desired=f(f(f(f(gait/60)/60)/60)*1000);
  const yawPenalty=f(f(Math.abs(nativeAngleDifference(heading,locked?heading:goal))/pi)*f(1-work.getFloat32(64,true)));
  const wanted=f(desired*f(1-yawPenalty));
  const previous=work.getFloat32(40,true),speed=f(previous+f(f(wanted-previous)*Math.min(1,work.getFloat32(56,true))));
  work.setFloat32(40,speed,true);work.setFloat32(44,wanted,true);
  this.applyLocomotion(body!,locked?previousHeading:heading,speed,delta);
 }
 private applyLocomotion(body:NonNullable<NativePoolActor['physics']>,heading:number,speed:number,delta:number){
  const travel=f(speed*delta),destination=body.flags&0x80?body.position:body.pendingMovement;
  destination[0]=f(destination[0]+f(f(Math.cos(heading))*travel));
  destination[1]=f(destination[1]+f(f(Math.sin(heading))*travel));
 }
 /** 040F80 / 038F60, supported class0 scripted wait and target acquisition. */
 /** 041FB0 attaches the health model to bone 0 and updates it on the game clock. */
 private updateRescueHealth(){
  const rescue=this.rescue!;
  if(!this.rescueHealthVisible)return;
  const owner=this.actor.model!,work=this.actor.workView;
  if(!this.rescueHealthActor){
   const marker=rescue.allocate();
   if(!marker)return;
   const model=marker.model!;
   this.rescueHealthActor={actor:marker,generation:marker.allocationGeneration};
   model.parent=owner;model.word(224,0);model.position.fill(0);
   model.word(136,2047);
   this.rescueHealthTier=3;
   requestNativeActorMotion(marker,0);
  }
  const marker=this.rescueHealthActor.actor;
  if(!marker.serial||marker.allocationGeneration!==this.rescueHealthActor.generation)throw Error('Native041FB0 rescue health lease expired');
  const [yaw,pitch]=rescue.camera();
  marker.model!.heading=nativeWrapAngle(f(f(yaw+f(Math.PI))-owner.heading));
  marker.model!.float(128,pitch);
  const maximum=work.getInt16(82,true);
  if(maximum<=0)throw Error('Native041FB0 rescue health divisor unavailable');
  const tier=Math.trunc((3*work.getInt16(80,true)+maximum-1)/maximum);
  if(tier<this.rescueHealthTier){
   this.rescueHealthTier=tier;
   requestNativeActorMotion(marker,3-tier);
  }
 }
 private releaseRescueHealth(){
  const marker=this.rescueHealthActor;
  this.rescueHealthActor=undefined;
  if(marker&&marker.actor.allocationGeneration===marker.generation)this.rescue!.release(marker.actor);
 }
 /** 06A900 and 06ACA0 use work +8's attachment and one positional cue handle. */
 private setScoutAlarm(active:boolean){
  this.setScoutAlarmMode(active?1:0);
 }
 private setScoutAlarmMode(mode:0|1|3){
  if(this.kind!==1)return;
  const attachment=this.actor.attachments[1],channel=attachment?.model?.channels[0];
  if(!attachment||!channel)throw Error('Native 06A900 scout alarm channel unavailable');
  if(channel.clip===mode)return;
  if(mode&&!this.scoutAlarm){
   if(!this.startScoutAlarm)throw Error('Native 06A900 scout alarm owner unavailable');
   this.scoutAlarm=this.startScoutAlarm(()=>[...this.actor.model!.position]);
  }
  requestNativeActorMotion(attachment,mode);
  this.scoutAlarmMode=mode;
  if(mode!==1){this.scoutAlarm?.stop();this.scoutAlarm=undefined;}
 }
 /** 06A760 appends action 31 after the hit and optional 036230 turn.
  * Player targeting, alert idle and decoy pursuit are phases 3, 2 and 4. */
 queueScoutAlert(){
  if(this.kind===1&&this.state===1&&!this.decoy)this.scoutAlertQueued=true;
 }
 private startScoutAlertAction(){
  this.setScoutAlarm(true);
  this.scoutAlertQueued=false;
  this.waitTicks=null;this.scriptPoint=null;
  this.startSequence(scoutAlert);
  this.actor.workView.setInt16(190,31,true);
 }
 /** 026130 limits the action 31 broadcast to 2 < distance < 30. */
 private broadcastScoutAlert(frame:ClassZeroFrame){
  const actor=this.actor,[x,y]=actor.model!.position;
  for(const target of frame.controllers){
   if(!(target instanceof PlacedEnemyController)||target===this||!target.actor.id||(target.actor.flags&0x804)!==4)continue;
   const [tx,ty]=target.actor.model!.position,dx=f(tx-x),dy=f(ty-y);
   if(f(f(dx*dx)+f(dy*dy))<900)target.observeDecoy(actor,2,frame.collision,frame.actors,false);
  }
 }
 /** 035E30 calls virtual 472 on grounded controllers in the ENEMY64 radius. */
 private receiveCombatNotice(source:NativePoolActor,frame:ClassZeroFrame){
  if(this.decoy)this.decoy.remaining=180;
  if(this.sight)this.sight.ticks=180;
  if(this.damageNotice)this.damageNotice.remaining=180;
  const {actor}=this,{model,physics}=actor;
  if(!this.ambientAlerts||!this.acceptsCombatNotice||!model||!physics||!(physics.contactFlags&1)||this.kind===15||this.rescue||this.state===3||this.state===8||
   this.alertedByAlly||this.passThrough||noticeDeferredActions.has(actor.workView.getInt16(190,true)))return;
  const ground=frame.collision.sampleFloor(...model.position,0,false,this.floor).height;
  if(ground===frame.collision.noFloor||model.position[2]>f(ground+f(.1)))return;
  if(!this.attack)throw Error('Native035F30 ally alert sound owner unavailable');
  this.alertedByAlly=true;
  this.useTarget(source);
  if(!this.commands)this.loadCommands();
  const commands=this.commands!;
  if(commands.length<64)commands.push({command:70,argument:900,extra:0});
  if(commands.length<64)commands.push({command:32,argument:0,extra:0});
  this.attack.playCue(50029);
 }
 /** 027620 holds the search pose inside the outer radius and resumes the
  * movement program if the target leaves before the travel budget expires. */
 private advanceAllyNotice(frame:ClassZeroFrame){
  const notice=this.allyNotice!,approach=this.approach!;
  if(approach.left===0){
   this.allyNotice=undefined;this.approach=null;
   return false;
  }
  if(notice.actor.serial&&notice.actor.allocationGeneration===notice.generation&&notice.actor.model)
   notice.position=[...notice.actor.model.position];
  if(notice.waiting){
   const [x,y]=this.actor.model!.position,dx=f(x-notice.position[0]),dy=f(y-notice.position[1]);
   if(f(f(dx*dx)+f(dy*dy))>approach.outerSquared){
    notice.waiting=false;approach.nearLeft=300;
    this.targetMotion(frame,16);
   }
   return true;
  }
  this.advanceApproach(frame,notice.position);
  if(!this.approach){
   this.approach=approach;notice.waiting=true;
   this.targetMotion(frame,0);
   this.actor.workView.setFloat32(40,0,true);this.actor.workView.setFloat32(44,0,true);
  }
  return true;
 }
 /** 03E790 initializes the class 6 sight timer to zero. B0B00 can delay
  * 037E60, which consumes the timer only after 0398F0/039480 sees the player. */
 private advanceSightCombat(frame:ClassZeroFrame){
  const {actor,aiOwner,attack,sequencePool,sightDelay}=this;
  const player=frame.player,model=actor.model!;
  const searching=this.state===2||this.state===5||this.state===6;
  const sight=(this.sight?.phase===5?searching:this.state===3)?this.sight:undefined;
  if(!this.rampage||!this.ambientAlerts||this.state!==1&&!sight||this.sightWarmup||this.passThrough||
   sightDeferredActions.has(actor.workView.getInt16(190,true)))return;
  if(!aiOwner)throw Error('Native039480 combat sight owner unavailable');
  // 039480 reads ENEMY64 +26 and twice +24 in awareness phases 2, 3 and 5.
  const visible=player?.model&&!aiOwner.scanDisabled()&&nativeAiTargetVisible(actor,model.heading,player,frame.collision,
   frame.actors,this.floor,this.sightCone,sight?this.alertSightRange:this.sightRange,!sight&&this.cautiousSight,
   this.sightNear*(sight?2:1));
  if(!visible){
   if(this.state!==3||!sight||!this.sightLossEnabled)return;
   // 0398F0 enters phase 3 on the first miss. It tests for zero before decrementing.
   if(sight.phase===2){sight.phase=3;sight.ticks=this.sightRetentionTicks;return;}
   if(sight.ticks){sight.ticks=(sight.ticks-1<<16)>>16;return;}
   this.clearPrimaryActions();
   this.damageNotice=null;
   this.state=2;
   this.sight={phase:5,ticks:1800};
   this.startSequence(classZeroWaitVariants.get(3)!);
   actor.workView.setInt16(190,3,true);
   return;
  }
  if(sightDelay!==undefined&&sightDelay>0){this.sightDelay=sightDelay-frame.clock.integerDelta;return;}
  // 037E60 continues to call virtual 504 even while the source is in combat.
  if(this.state===3&&sight){
   sight.ticks=this.sightRetentionTicks;
   this.broadcastCombatNotice(frame);
   return;
  }
  if(!attack||!sequencePool||!frame.controlInput)throw Error('Native037E60 combat notice owners unavailable');
  attack.playCue(50023);
  const existing=this.notice,actors=sequencePool.lifecycle;
  const marker=existing&&actors.owns(existing.actor)&&existing.actor.allocationGeneration===existing.generation?
   existing.actor:sequencePool.allocate(NATIVE_ENEMY_NOTICE_MODEL,0);
  if(marker){
   const noticeModel=marker.model!;
   noticeModel.parent=model;noticeModel.word(224,1);noticeModel.position.fill(0);
   requestNativeActorMotion(marker,0);
   this.notice={actor:marker,generation:marker.allocationGeneration,ticks:30,closing:false};
  }
  attack.playCue(156);
  // 03CF60(1) → virtual 104 (038AE0) keeps the last ordinary XY, work+280
  // and the queue's read index. Reacquiring a target during search keeps them.
  if(this.state===1)this.sightReturn={point:[...model.position],section:actor.workView.getInt32(280,true),cursor:this.cursor};
  this.sightDelay=undefined;
  this.clearPrimaryActions();
  this.commands=null;this.waitTicks=null;this.sequence.words=null;this.scriptPoint=null;this.damageNotice=null;
  this.sight={phase:2,ticks:this.sightRetentionTicks};
  this.acceptsCombatNotice=true;
  this.state=3;this.enteredPlayerCombat=true;this.useTarget(player);
  this.broadcastCombatNotice(frame);
 }
 private broadcastCombatNotice(frame:ClassZeroFrame){
  const actor=this.actor,model=actor.model!;
  const [x,y]=model.position,radiusSquared=f(this.noticeRadius*this.noticeRadius);
  for(const target of frame.actors()){
   if(!(target instanceof NativePoolActor)||target===actor||!target.serial||!target.u16(64)||!(target.flags&4)||!target.model)continue;
   const dx=f(target.model.position[0]-x),dy=f(target.model.position[1]-y);
   if(f(f(dx*dx)+f(dy*dy))>=radiusSquared)continue;
   const receiver=frame.controllers.find(c=>c?.actor===target);
   if(!(receiver instanceof PlacedEnemyController))throw Error('Native035E30 ally notice controller unavailable');
   receiver.receiveCombatNotice(actor,frame);
  }
 }
 /** 03D740 runs a search turn and idle while no target passes 039480. */
 private advanceSightSearch(frame:ClassZeroFrame){
  const sight=this.sight!,{actor}=this,model=actor.model!,work=actor.workView;
  if(sight.point){
   const goal=nativeBearing([...model.position],[...sight.point]);
   if(Math.abs(nativeAngleDifference(model.heading,goal))<=f(Math.PI/180)){
    sight.point=undefined;
    work.setInt16(190,32,true);
    this.startSequence(rescueIdle);
   }else{
    this.targetMotion(frame,73);
    this.turnToward(goal,frame.clock.normalizedDelta);
   }
  }
  this.advanceTargetSequence(frame);
  if(sight.point||this.sequence.words){
   if(sight.ticks>0){sight.ticks--;return;}
   const route=this.sightReturn;
   if(!route)throw Error('Native038AE0 class6 authored return point unavailable');
   // 03D740 → 039AC0(48) → 02A1F0 uses approach sequence 25 and no
   // general duration limit. The tighter limit runs only inside the outer ring.
   this.clearPrimaryActions();this.sequence.words=null;sight.point=undefined;
   this.state=5;sight.ticks=1800;
   work.setInt16(190,48,true);
   this.beginApproach(route.point,1.5,-1,300,true);
   this.targetMotion(frame,16);
   return;
  }
  if(!frame.player?.model)return;
  // 0045E0 adds the RNG integer directly to the heading, then stores a world point.
  const heading=nativeWrapAngle(f(model.heading+this.aiOwner!.random.inclusive(-30,30)));
  const [x,y,z]=model.position;
  sight.point=[f(x+f(Math.cos(heading))),f(y+f(Math.sin(heading))),z];
  work.setInt16(190,45,true);
 }
 /** 03CF60(5) restores the POST_ENM section and read index after action 48. */
 private advanceSightReturn(frame:ClassZeroFrame){
  const sight=this.sight!,route=this.sightReturn;
  if(!route||!this.approach)throw Error('Native03CF60 class6 return action unavailable');
  this.advanceApproach(frame,route.point);
  if(this.approach){
   if(sight.ticks>0)sight.ticks--;
   else this.startSightWander(frame);
   return;
  }
  this.clearPrimaryActions();this.sequence.words=null;
  this.state=1;this.sight=undefined;this.sightReturn=undefined;this.enteredPlayerCombat=false;
  this.useTarget(null);
  const work=this.actor.workView;
  work.setFloat32(40,0,true);work.setFloat32(44,0,true);
  work.setInt32(280,route.section,true);
  this.loadCommands();
  this.cursor=route.cursor;
  this.startScriptAction(frame,this.commands![this.cursor++]);
 }
 /** 03D4D6 / 03D4F3 → 039AC0(30) → 02A0C0 / 027590. */
 private startSightWander(frame:ClassZeroFrame){
  const sight=this.sight!,rng=this.aiOwner!.random,[x,y,z]=this.actor.model!.position;
  this.clearPrimaryActions();this.sequence.words=null;
  this.state=6;sight.ticks=300;
  sight.point=[f(x+rng.float(-5,5)),f(y+rng.float(-5,5)),z];
  this.actor.workView.setInt16(190,30,true);
  this.targetMotion(frame,2);
 }
 private advanceSightWander(frame:ClassZeroFrame){
  const sight=this.sight!,goal=sight.point;
  if(!goal)throw Error('Native02A0C0 class6 wander point unavailable');
  const [x,y]=this.actor.model!.position,dx=f(goal[0]-x),dy=f(goal[1]-y);
  if(!sight.ticks||f(f(dx*dx)+f(dy*dy))<f(1.69)){this.startSightWander(frame);return;}
  sight.ticks--;
  this.stepApproach({goal},frame,false);
 }
 /** 039250 switches the native sign to clip 2 and retires its actor. */
 private updateNotice(frame:ClassZeroFrame){
  const notice=this.notice;
  if(!notice)return;
  const {actor,generation}=notice,pool=this.sequencePool!;
  if(!pool.lifecycle.owns(actor)||actor.allocationGeneration!==generation){this.notice=undefined;return;}
  if(notice.ticks>0)notice.ticks--;
  else if(notice.closing){this.releaseNotice();return;}
  else{
   notice.ticks=30;notice.closing=true;
   requestNativeActorMotion(actor,2);
   actor.model!.channels[0]!.flags|=0x20;
  }
  const g=frame.controlInput!,model=actor.model!;
  model.heading=nativeWrapAngle(f(f(g.readFloat(0x802cdc)+f(Math.PI))-this.actor.model!.heading));
  model.float(128,g.readFloat(0x802ce0));model.word(136,2047);
  frame.pose.setJointBasis(model,1,this.noticeBasis);
 }
 private releaseNotice(){
  const notice=this.notice;
  if(!notice)return;
  this.notice=undefined;
  const {actor,generation}=notice,actors=this.sequencePool!.lifecycle;
  if(actors.owns(actor)&&actor.allocationGeneration===generation)actors.release(actor);
 }
 /** 068FE0 computes the facing pitch before 038F60 consumes the selected action. */
 private updateFlyingPitch(){
  const action=this.actor.workView.getInt16(190,true),model=this.actor.model!;
  if((action<11||action>13)&&action!==53){model.float(128,0);return;}
  const target=this.liveTarget?.model;
  if(!target)return;
  const [x,y,z]=model.position,dx=f(target.position[0]-x),dy=f(target.position[1]-y);
  model.float(128,f(-Math.atan2(f(target.position[2]-z),f(Math.sqrt(f(f(dx*dx)+f(dy*dy)))))));
 }
 /** 068FE0 grows the attached payload. 02AA70 → 068D50 consumes bits 24–26. */
 private updateFlyingProjectile(frame:ClassZeroFrame){
  const {actor}=this,model=actor.model!,projectiles=frame.contactProjectiles;
  const bone=(index:number)=>{
   frame.pose.evaluate(model,frame.clock);
   return frame.pose.bonePoint(model,index,[0,0,0]);
  };
  if(projectiles?.hasFlyingCharge(actor)){
   const origin=bone(19);
   if(projectiles.advanceFlyingCharge(actor,origin))projectiles.detachFlying(actor,origin,bone(20),this.flyingAimSpeed,this.flyingProjectileMask);
  }
  this.updateFlyingPitch();
  const primary=model.channels[0],markers=primary&&(primary.flags&4)?primary.commands&0x7000000:0;
  if(!markers)return;
  if(!projectiles)throw Error('Native068D50 flying attack pool unavailable');
  const origin=bone(19),speeds=frame.flyingProjectileSpeeds,duration=frame.flyingWindupTicks;
  if(markers&0x3000000){
   if(!speeds||duration===undefined)throw Error('Native0685C0 flying projectile PARAMS64 unavailable');
   const damage=actor.workView.getInt16(200,true);
   if(markers&0x1000000){
    if(projectiles.attachFlying(actor,false,damage,origin,duration))this.flyingAimSpeed=speeds[0];
    projectiles.detachFlying(actor,origin,bone(20),this.flyingAimSpeed,this.flyingProjectileMask);
   }
   if(markers&0x2000000&&projectiles.attachFlying(actor,true,damage,origin,duration))this.flyingAimSpeed=speeds[1];
  }
  if(markers&0x4000000)projectiles.detachFlying(actor,origin,bone(20),this.flyingAimSpeed,this.flyingProjectileMask);
 }
 /** 068DC0 updates the two accessory channels after the primary action. */
 refreshFlyingAttachments(){
  if(this.kind!==7)return;
  const action=this.actor.workView.getInt16(190,true);
  const clip=flyingAccessoryClips.get(action)??0;
  const left=this.actor.attachments[2],right=this.actor.attachments[3];
  if(!left?.model?.channels[0]||!right?.model?.channels[0])throw Error('Native068DC0 flying accessories unavailable');
  if(left.model.channels[0].clip===clip)return;
  for(const part of [left,right]){
   requestNativeActorMotion(part,clip);
   if(clip===1)part.model!.channels[0]!.flags|=0x20;
  }
 }
 update(frame:ClassZeroFrame){
  const {actor}=this,{model,physics:body,workView:work}=actor;
  if(!model||!body)throw Error('Native038F60 controller detached from actor');
  if(this.kind===7)this.updateFlyingProjectile(frame);
  if(this.reinforcementDefeat){this.startReinforcementDefeat(frame);this.updates++;return;}
  if(this.finisherRelease){
   const defeated=work.getInt16(80,true)<=0;
   this.finisherRelease=false;
   if(defeated&&this.grenades)this.startFallSequence(); // 064990 queues 25, 15, 29 from action 39.
   else{
    this.clearPrimaryActions();
    if(!defeated)this.startRecovery(frame);
    else{
     if(this.kind===1)this.setScoutAlarm(false); // 06A850 releases SE 168 and restores the alarm clip.
     this.startDeathClip(frame); // 037D40 skips action 25 from the hold.
    }
   }
   this.updates++;
   return;
  }
  const shock=this.shockVisuals;
  if(shock?.pendingEmitter!==undefined){
   shock.primary=this.shockAssets!.effect(shock.pendingEmitter,this.shockPosition(frame),model.heading);
   delete shock.pendingEmitter;
  }
  // 06AD90 broadcasts before the base controller update without requiring sight.
  if(this.scoutAlarmMode===3&&work.getInt16(190,true)!==27)this.setScoutAlarm(false);
  if(this.scoutAlarmMode)for(const target of frame.controllers){
   if(target instanceof PlacedEnemyController&&target!==this)
    target.observeDecoy(actor,2,frame.collision,frame.actors,false,this.scoutAlarmMode===3); // 03FA8A carries the force bit.
  }
  if(this.kind===4&&!this.shieldInitialized){
   const shield=actor.attachments[2]?.model;
   if(!shield||shield.parent!==model)throw Error('Native040D70 shield attachment unavailable');
   shield.word(136,2047);
   this.shieldAttached=this.shieldInitialized=true;
  }
  if(this.kind===5){
   if(this.ballWeakTicks>0)this.ballWeakTicks--;
   const projectiles=frame.contactProjectiles,primary=model.channels[0];
   projectiles?.detachBall(actor);
   // 02AA70 → virtual +520 dispatches the attack key by bit index.
   const markers=primary&&(primary.flags&4)?primary.commands&0x6000000:0;
   if(markers&&work.getInt16(190,true)!==55){
    if(!projectiles)throw Error('Native066560 class5 attached attack owner unavailable');
    frame.pose.evaluate(model,frame.clock);
    const origin=frame.pose.bonePoint(model,32,[0,0,0]),base=frame.pose.bonePoint(model,33,[0,0,0]);
    if(markers&0x2000000)this.ballAimSpeed=projectiles.attachBall(actor,false,work.getInt16(200,true),origin,base);
    if(markers&0x4000000)this.ballAimSpeed=projectiles.attachBall(actor,true,work.getInt16(202,true),origin,base);
   }
  }
  if(this.rescue&&!this.rescueStarted){body.flags|=0x40;this.rescueStarted=true;} // 040DB0
  if(this.grenades){
   const channel=model.channels[0];
   if(channel&&(channel.flags&4)){
    const markers=channel.commands;
    if((markers&0x1000000)&&this.grenades.has(0))this.releaseGrenade(0,frame);
    if((markers&0x2000000)&&this.grenades.has(1))this.releaseGrenade(1,frame);
    if(markers&0x4000000)this.grenades.attach(0);
    if(markers&0x8000000)this.grenades.attach(1);
    if((markers&0x10000000)&&this.grenadeBlastArmed){
     this.grenadeBlastArmed=false;
     this.grenades.selfBlast(work.getInt16(208,true));
     if(!this.attack)throw Error('Native064A50 class2 explosion cue unavailable');
     this.attack.playCue(50025);
    }
    if((markers&0x20000000)&&this.grenadeDropArmed){
     const end=this.reactionBone(frame,59),start=this.reactionBone(frame,60);
     const heading=end[0]===model.position[0]&&end[1]===model.position[1]?0:nativeBearing([...start],[...end]);
     this.grenades.drop(end,heading,work.getInt16(202,true));
    }
   }
  }
  let command=work.getInt16(190,true);
  if(command===29)return;
  if(command===15&&(this.grenades||this.kind===7)||command===25||command===28){
   if(this.rescue)this.updateRescueHealth();
   this.advanceDeath(command,frame);this.updates++;return;
  }
  if(command===26){
   if(this.commitDamage()||work.getInt16(80,true)===0){this.startDeathClip(frame);return;}
   if(this.sequence.words){
    if(this.sequence.words===hazardRecovery)this.advanceLandingFloor(frame,0,0);
    this.updates++;return;
   }
   this.sampleLandingFloor=false;
   this.hazardFall=false;
   command=0;work.setInt16(190,0,true);
  }
  if((command===49||command===92)&&!this.sequence.words){
   actor.stageFlags&=~1;
   command=67;work.setInt16(190,command,true);
   this.hitReaction=true;this.startSequence(classZeroShockRecovery);
  }else if(command===67&&work.getInt16(80,true)<=0){this.startFall(frame);return;}
  else if(command===67&&!this.sequence.words){command=0;work.setInt16(190,0,true);}
  const grenadeAction=this.grenades&&(command===55||command===11||command===13);
  const classThreeAction=this.kind===3&&[11,53,102,104,105].includes(command);
  const rampageAction=this.rampage&&[11,12,13,15,22,41,54,55,56,57,58,102,104,105].includes(command);
  const shieldAction=this.kind===4&&[11,13,20].includes(command);
  const trackingStep=(this.kind===1||this.kind===4)&&[10,65,66].includes(command);
  const flyingAttack=this.kind===7&&(command>=12&&command<=14||command===53||command===55);
  const ballAttack=this.kind===5&&[11,15,20,53,55,56].includes(command);
  const decoyAction=this.decoy&&(command===6||command===73);
  const rescueAction=this.rescue&&(command===11||command===20||command===30);
  const sightRecovery=this.sight?.phase===5&&(command===48&&this.state===5||command===30&&this.state===6);
  if(command!==0&&!classZeroWaitVariants.has(command)&&command!==8&&command!==9&&command!==12&&command!==18&&!rescueAction&&command!==23&&!(command===27&&this.state===9)&&!(this.kind===1&&command===31)&&command!==32&&command!==33&&command!==34&&command!==35&&command!==39&&command!==45&&command!==46&&command!==47&&!sightRecovery&&command!==49&&!grenadeAction&&!classThreeAction&&!rampageAction&&!shieldAction&&!trackingStep&&!flyingAttack&&!ballAttack&&!decoyAction&&command!==59&&command!==60&&command!==61&&command!==62&&command!==64&&command!==67&&command!==68&&command!==70&&command!==72&&command!==77&&command!==92&&command!==94&&command!==109)throw Error('Native038F60 external enemy action unavailable: '+command);
  if(!this.rescue){
   let wanted=model.heading;
   const activeTarget=this.liveTarget;
   if(command===9&&activeTarget?.model)wanted=nativeBearing([...model.position],[...activeTarget.model.position]);
   this.heading=nativeWrapAngle(f(this.heading+f(nativeAngleDifference(this.heading,wanted)*f(.15))));
   const facing=model.heading,goal=nativeAngleDifference(facing,this.heading),smooth=nativeAngleDifference(facing,this.smoothedHeading);
   this.smoothedHeading=nativeWrapAngle(f(facing+f(smooth+f(nativeAngleDifference(smooth,goal)*f(.1)))));
   frame.pose.evaluate(model,frame.clock);
   frame.pose.bonePosition(model,0,this.bone,0);
   const angle=Math.max(-this.turn,Math.min(this.turn,nativeAngleDifference(facing,this.smoothedHeading)));
   const cos=f(Math.cos(angle)),sin=f(Math.sin(angle));
   this.basis[0]=this.basis[5]=cos;
   this.basis[1]=sin;this.basis[4]=-sin;
   frame.pose.setJointBasis(model,0,this.basis);
  }

  // 02AA70 ordinary grounded state. Motion displacement is consumed through
  // 024DA0 in phase 4c and applied by the next canonical body solve.
  model.flags&=~1;body.flags&=~0x80;
  body.maxDrop=body.contactFlags&1?2:25;
  if(!(body.contactFlags&1)&&!this.hazardFall){
   const [x,y]=model.position;
   const floor=frame.collision.sampleFloor(x,y,body.groundHeight,0,false,this.floor);
   if(floor.height!==frame.collision.noFloor)body.groundHeight=floor.height;
  }
  body.ignoreMask|=0x1000000;
  this.updatePredictiveAim();
  this.advanceSequenceAction(frame);
  if(command===47&&this.launch?.active)this.advanceLaunch(frame);
  // 02AA70 consumes the damage queued by phase 4c on the preceding sample.
  if(this.commitDamage()&&command!==39&&command!==47&&command!==49&&command!==92){
   this.startFall(frame);
   if(this.kind===7){this.updates++;return;}
  }
  if(this.rescue)this.updateRescueHealth();
  if(command===47){
   if(!this.sequence.words){
    if(this.launch?.ball){
     this.clearPrimaryActions();this.deathSequenceEffect?.stop();this.deathSequenceEffect=undefined;
     this.startDeathClip(frame);
    }else this.startRecovery(frame);
   }
  }
  else if(work.getInt16(80,true)>0&&!this.hitReaction&&!this.suppressAutomaticActions){
   if(this.state===8)this.updateControlled(frame);
   else if(!this.advanceBallRoll(frame)){this.advanceSightCombat(frame);this.ai(frame);}
  }
  this.sightWarmup=false;
  this.updates++;
 }
 private tickReaction(frame:ClassZeroFrame){
  const model=this.actor.model!,channel=model.channels[0];
  if(!channel)throw Error('Native02BFE0 hit reaction channel unavailable');
  if(updateNativeAiSequence(this.sequence,{
   ...this.sequenceActionBackend(frame),
   motion:request=>this.hitMotion(frame,request),
   motionFlags:()=>channel.flags,
   playCue:id=>{
    if(!this.attack)throw Error('Native 041380 class0 audio owner unavailable');
    const [x,y,z]=model.position;
    const mask=id===50018?frame.collision.sampleFloor(x,y,z,0,false,this.floor).mask>>>28:0;
    this.attack.playCue(id+(mask===6||mask===10?1:0));
   },
   suppressAutomaticActions:()=>{this.suppressAutomaticActions=true;},
   setImpulse:index=>{if(index!==0||!this.launch)throw Error('Native 02A9D0 class0 impulse vector unavailable');this.launch.active=true;},
   enableBounce:()=>{if(!this.launch)throw Error('Native 02BF30 class0 launch owner unavailable');this.launch.bounce=true;},
   landed:()=>this.launchLanded(frame),
   refreshGround:()=>this.refreshScriptGround(frame),
   impactReached:()=>!!(this.actor.physics!.contactFlags&0x374)||
    findNativeCameraWorldActor(frame.actors(),this.actor,model.position,0x80,-1,1,true)!==null,
   prepareLandingFloor:()=>{
    if(!this.launch?.ball&&this.sequence.words!==hazardRecovery)throw Error('Native02BF70 enemy floor action unavailable');
    this.sampleLandingFloor=true;
   },
   setActionFlag:bit=>{
    if(bit!==1||this.sequence.words!==hazardRecovery)throw Error('Native02CC06 enemy action flag unavailable: '+bit);
    this.hazardFall=true;
   },
   preserveImpulse:()=>{if(!this.launch?.ball)throw Error('Native02CB90 ball momentum state unavailable');this.launch.ball.holdMomentum=true;},
   startEffect:(id,slot,bone)=>{
    if(!frame.enemyEffect||slot!==0)throw Error('Native02BAD0 class2 effect owner unavailable');
    this.deathSequenceEffect??=frame.enemyEffect(id,this.reactionBone(frame,bone),model.heading);
   },
   hideModel:()=>{model.flags|=1;},
  },frame.clock.normalizedDelta)){
   this.hitReaction=false;
   this.sequence.words=null;
  }
 }
 private hitMotion(frame:ClassZeroFrame,request:Parameters<NativeAiSequenceBackend['motion']>[0]){
  const model=this.actor.model!,clip=this.motionClip(request.semantic);
  const view={get modelFlags(){return model.flags;},set modelFlags(n:number){model.flags=n;},channels:model.channels.filter(c=>c!==null),hasClip:(id:number)=>!!frame.motion.findClip(model,id),linked:[null,null] as const};
  // 02BBB0 exits without changing the channel when 101B90 cannot find
  // the mapped clip. The class6 bank omits the shared layered flinch.
  const absentLayer=this.rampage&&request.channel===1&&request.semantic===9;
  if(!requestNativeAiMotion(view,request,()=>clip)&&!this.rescue&&!absentLayer&&!(this.grenades&&(request.semantic===64||request.semantic===67)))throw Error('Native029500 enemy reaction clip unavailable');
 }
 advanceTimers(frame:ClassZeroFrame){
  const {clock}=frame;
  advanceEnemyTimers(this.timers,clock);
  // 03D810 invokes virtual +424 after timers; the model and BC380 bounds
  // have already advanced on this sample. Only 022E70's key bits open contact.
  const model=this.actor.model!,attack=this.attack,markers=model.channels[0]?.commands??0;
  if(!this.swinging||!attack||!(markers&0xe00000)||!attack.boneA||!attack.boneB)return;
  frame.pose.evaluate(model,clock);
  frame.pose.bonePosition(model,attack.boneA,this.attackEnds,0);
  frame.pose.bonePosition(model,attack.boneB,this.attackEnds,3);
  const p=this.attackEnds,a:[number,number,number]=[p[0],p[1],p[2]],b:[number,number,number]=[p[3],p[4],p[5]];
  const radius=attack.radii[markers&0x200000?0:markers&0x400000?1:2];
  const damage=this.state===8||this.kind>=3||this.rampage?this.attackDamage:this.actor.workView.getInt16(202,true);
  const ballFall=this.kind===5&&!!this.launch?.ball;
  for(const {actor:target,impact} of nativeCapsuleContacts(frame.pool,this.actor,a,b,radius,this.attackMask,ballFall?8:0,32)){
   impact.forEach((value,i)=>target.float(40+4*i,value));
   if(this.kind===7&&this.attackKind===19){this.startFlyingDetonation(frame);break;}
   if(ballFall){if(this.applyBallFallContact(frame,target,impact,damage))break;continue;}
   if(target.stageFlags&1)continue;
   if(!(target.flags&1)){
    const controller=frame.controllers.find(c=>c?.actor===target);
    if(controller instanceof NativeBoss2Controller){
     const mask=target.flags&this.attackMask;
     if(mask&0x804)controller.offerArmourHit(this.attackKind,10,mask&0x800?damage:Math.imul(damage,this.kind===3?200:20),impact);
    }
    else if(controller instanceof PlacedEnemyController)controller.offerEnemyMelee([...model.position],impact,damage);
    else if(controller)throw Error('Native03FF60 enemy melee reaction owner unavailable');
    break;
   }
   if(target!==frame.player&&!frame.chasers.includes(target))throw Error('Native035A00 player-side reaction owner unavailable');
   if(this.attackKind===11&&(target.flags&2))continue;
   if(target.stageFlags&8)continue;
   const capture=this.rampage&&this.attackKind===11;
   if(capture){
    const dz=f(target.model!.position[2]-model.position[2]);
    if(dz<=f(-.3)||dz>=f(.3))continue; // 035A00 requires strictly within 0.3 m.
    this.clearPrimaryActions();
    this.capture={victim:target,generation:target.allocationGeneration,pose:frame.pose,
     basis:Float32Array.of(1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1)};
    const heading=nativeBearing([...model.position],[...target.model!.position]);
    this.placeHeading(heading);
    model.heading=this.actor.physics!.heading=heading;
    this.actor.workView.setFloat32(68,heading,true);this.actor.workView.setFloat32(72,heading,true);
    this.actor.workView.setInt16(190,22,true);
    this.actor.stageFlags|=1;
    this.startSequence(rampageCapture);
    this.queue.count=1;this.queue.commands[0]=58;this.queue.arguments[0]=this.queue.extras[0]=0;
   }
   target.stageFlags|=8;
   target.word(1368,capture?0:damage);
   target.word(1370,this.attackKind);
   target.bytes[1372]=0;
   target.hitSource={actor:this.actor,generation:this.actor.allocationGeneration};
   target.word(38,target.u16(36));target.word(36,1);
   attack.playCue(81);
   break;
  }
 }
 /** 035A00 tail-calls 065D70 on the first kind-19 capsule contact.
  * Later contacts of the same fall use the ordinary kind-10 path. */
 private applyBallFallContact(frame:ClassZeroFrame,target:NativePoolActor,impact:Position,damage:number){
  const forced=this.attackKind===19;
  this.attackKind=10;
  if(target.stageFlags&1)return forced;
  const mask=target.flags&this.attackMask;
  if(mask&1||target.flags8&8){
   if((mask&1)&&(target.stageFlags&8))return forced;
   target.stageFlags|=8;
   target.word(1368,mask&1?damage:999);
   target.word(1370,10);target.bytes[1372]=Number(forced);
   target.hitSource={actor:this.actor,generation:this.actor.allocationGeneration};
   target.word(38,target.u16(36));target.word(36,1);
   if(mask&1)this.attack!.playCue(81);
  }else if(mask&0x804){
   const controller=frame.controllers.find(c=>c?.actor===target);
   const power=mask&0x800?damage:Math.imul(damage,20);
   if(controller instanceof NativeBoss2Controller)controller.offerArmourHit(10,10,power,impact);
   else if(controller instanceof PlacedEnemyController)controller.offerHeavyImpact(impact,power);
  }
  return true;
 }
 finish(frame:ClassZeroFrame){
  if(this.hitEffectCooldown>0)this.hitEffectCooldown--;
  this.consumeStandardHit(frame);
  const model=this.actor.model!;
  const command=this.actor.workView.getInt16(190,true);
  if(this.sequence.words&&(this.hitReaction||command===15&&this.grenades||command===25||command===26||command===28||command===47)){
   if(command===15&&this.deathSmoke)this.deathSmoke.move(this.reactionBone(frame,5));
   if(command===28&&this.deathTimeout>0)this.deathTimeout--;
   this.tickReaction(frame);
   // 026320 spawns the class-0 death effect only after the clip finishes
   // without flag 0x10, or when the timer reaches zero.
   if(!this.rescue&&command===28&&((!this.sequence.words&&!(this.actor.flags&0x10))||!this.deathTimeout)){
    if(!this.attack||!frame.defeat)throw Error('Native 026320 death effect owner unavailable');
    frame.defeat.effect([...this.actor.physics!.position],this.hitSelection);
    this.attack.playCue(50022);
   }
  }
  if((command===49||command===92)&&this.shockVisuals){
   if(!this.sequence.words)this.releaseShock();
   else{
    const position=this.shockPosition(frame);
    this.shockVisuals.primary?.move(position);
    this.shockVisuals.attached?.move(position);
   }
  }
  if(this.layeredReaction){
   const flags=model.channels[1]!.flags;
   if(flags&0x801||(!(flags&0x20)&&flags&2)){
    frame.pose.setMotionChannel(model,6,0);
    this.layeredReaction=false;
   }
  }
  this.updateNotice(frame);
  if(this.effectPending&&this.effectBone&&(model.flags&0x2000)){
   frame.pose.evaluate(model,frame.clock);
   frame.pose.bonePosition(model,this.effectBone,this.bone,0);
  }
  if(this.actor.workView.getInt16(80,true)<=0&&command!==15&&command!==25&&command!==26&&command!==28&&command!==29&&command!==39&&command!==47&&command!==49&&command!==67&&command!==92)throw Error('Native0369E0 external enemy death source unavailable');
  // 03D880 → virtual 616 / 039360 contributes XY correction to the next body solve.
  const boundary=this.patrolBoundary;
  if(boundary){
   const dx=f(boundary.center[0]-model.position[0]),dy=f(boundary.center[1]-model.position[1]);
   const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   if(distance>boundary.radius){
    const direction=f(Math.atan2(dy,dx)),excess=f(boundary.radius-distance),pending=this.actor.physics!.pendingMovement;
    pending[0]=f(pending[0]-f(f(Math.cos(direction))*excess));
    pending[1]=f(pending[1]-f(f(Math.sin(direction))*excess));
   }
  }
  applyNativeActorMotion(this.actor,frame.clock.floatingDelta);
  if(!this.rescue&&this.actor.workView.getInt16(190,true)===29){
   if(this.removalDelay>0)this.removalDelay--;
   else {
    if(!frame.defeat)throw Error('Native 041C40 defeat tracking owner unavailable');
    const kind=this.nativeKind;
    frame.defeat.record(this.actor,kind);
    return true;
   }
  }
  return false;
 }
 private effectBone=0;
 setEffectBone(value:number){this.effectBone=value;}
 dispose(){this.scoutAlarm?.stop();this.scoutAlarm=undefined;this.grenades?.release();this.releaseShock();this.releaseRescueHealth();this.releaseNotice();this.clearSequenceAction();this.deathSmoke?.stop();this.deathSequenceEffect?.stop();this.profile.length=0;this.target=null;this.assignedTarget=undefined;this.commands=null;this.sequence.words=null;this.approach=null;this.facingTarget=null;this.allyNotice=undefined;}
}

class NativeBoss2Controller extends NativeBoss2Combat{
 readonly actions:NativeAiQueueState;
 readonly timers=new Float32Array(8);
 readonly ai:ClassZeroAi;
 readonly tuning:DataView;
 readonly cameraEnabled=true;
 readonly releaseActor:()=>void;
 alternateArmour=true; // 03E320 initializes +5488 to 1.
 initialized=false;
 firstSelection=true;
 private pendingHealth=0;
 private pendingHealthOffset=84;
 private pendingArmourImpact:boolean|undefined;
 constructor(actor:NativePoolActor,tuning:DataView,ai:ClassZeroAi,releaseActor:()=>void,finishDefeat:()=>void,
  clearMissileTargets:()=>void){
  const actions=enemyActionQueue(actor);
  const clear=()=>{this.clearFlightAction();actions.readIndex=actions.count=0;};
  const push=(command:number,argument:number)=>{
    if(actions.count>=64)return;
    const at=actions.count++;
    actions.commands[at]=command;actions.arguments[at]=argument;actions.extras[at]=0;
  };
  super(actor,tuning,{
   clear,push,
   react:damage=>{
    clear();push(this.alternateArmour?37:23,damage);this.postHealth(damage);
   },
   impact:(damage,sendDamage)=>{
    this.pendingArmourImpact=sendDamage;
    if(sendDamage)this.postHealth(damage);
   },
   postPrimaryDamage:damage=>this.postHealth(damage,80),
   finishScissorAttack:damage=>{this.postHealth(damage);clearMissileTargets();},
   finishDefeat,
  });
  this.actions=actions;this.ai=ai;this.tuning=tuning;this.releaseActor=releaseActor;
 }
 cameraActor=()=>this.actor;
 scriptDefeated(){return this.actor.workView.getInt16(190,true)===29;} // 0369C0 / virtual +544.
 get targetingPlayer(){
  const action=this.actor.workView.getInt16(190,true);
  return this.initialized&&action!==28&&action!==29; // 0089B0 clears +4764 before dispatching 28.
 }
 /** 008860 checks the class 9 action gate before the shared angular test. */
 offerStandardHit(origin:Position,region:number,damage:number,selection:number){
  if(!Number.isInteger(selection)||selection<0||(selection>6&&selection!==8))throw Error('Native 0371A0 class 9 weapon branch unavailable: '+selection);
  const {model,workView:work}=this.actor,action=work.getInt16(190,true);
  if(!model||!Number.isInteger(region)||region<0||region>=46)throw Error('Native 008860 class 9 hit region unavailable');
  let priority=0;
  if([5,25,27,39,49,83].includes(action)&&work.getInt16(210+2*selection,true)){
   const profile=nativeEnemyHitProfile(this.tuning,region);
   if(nativeEnemyHitArc(profile,model.heading,nativeBearing([...model.position],[...origin])))priority=profile.action;
  }
  return this.offerArmourHit(selection,priority,damage,origin);
 }
 private postHealth(damage:number,offset=this.alternateArmour?84:80){
  this.pendingHealth=Math.min(999999,this.pendingHealth+damage);this.pendingHealthOffset=offset;
 }
 /** 02AA70 consumes the 02BA50/02BA00 request on the next phase 0. */
 applyPendingHealth(){
  if(!this.pendingHealth)return;
  const work=this.actor.workView,offset=this.pendingHealthOffset;
  work.setInt16(offset,Math.max(0,work.getInt16(offset,true)-this.pendingHealth),true);
  this.pendingHealth=0;
 }
 takeArmourImpact(){
  const surviving=this.pendingArmourImpact;
  this.pendingArmourImpact=undefined;
  return surviving;
 }
 dispose(){this.disposeBooster();}
}

class NativeBoss12Controller<T> extends NativeBoss12Combat<T>{
 readonly queue:NativeAiQueueState;
 readonly timers:Float32Array;
 readonly tuning:DataView;
 readonly ai:ClassZeroAi;
 private readonly projectiles:NativeEnemyProjectilePool<T>;
 firstSelection=true;
 chargeRetried=false;
 constructor(actor:NativePoolActor,factory:NativePlayerCreation<T>,placement:NativeActorPlacement,characters:Uint8Array,
  tuning:DataView,ai:ClassZeroAi,projectiles:NativeEnemyProjectilePool<T>){
  const timers=new Float32Array(8);
  super(actor,factory,placement,characters,timers,tuning);
  this.timers=timers;this.queue=enemyActionQueue(actor);this.tuning=tuning;this.ai=ai;this.projectiles=projectiles;
 }
 override dispose(){
  const initialized=this.initialized;
  super.dispose();
  if(initialized)this.projectiles.clearBossRegistry(); // 013250 clears off_1402E27E0 after releasing the parts.
 }
}

type PlacedEnemyBindings={
 scissorCharge?:()=>void;
 beginControl?:(style:number)=>void;
 placement:NativeActorPlacement; tables:NativeSceneTables; characters:Uint8Array;
 loadTuning:()=>Promise<Uint8Array>; collision:()=>NativeMapCollision|null; current:()=>boolean;
 callbacksEnabled?:()=>boolean;
 surfaceGlobals?:NativePlayerStartupGlobals;
 bigBang?:NativeBigBangBindings;
 boss2?:{arenaOrigin:()=>WorldPoint|null;dialogueWork:()=>number;flag:(id:number,value:0|1)=>void;armourSurface?:(actor:NativePoolActor)=>void};
 boss12Flag?:(id:number,value:0|1)=>void;
 grenadeEffects?:NativeGrenadeEffects;
 contactProjectileSpread?:number;
 projectileImpact?:(position:WorldPoint,selection:number,damaging:boolean,cameraBias?:number)=>void;
 flyingWindupTicks?:number;
 flyingProjectileSpeeds?:readonly[number,number];
 flyingApproachSpeed?:number;
 prepareBallResidue?:()=>Promise<void>;
 enemyEffect?:ClassZeroFrame['enemyEffect'];
 projectileRandom?:NativeRandom;
 loadAi?:()=>Promise<ClassZeroAi>;
 playAttackCue?:(id:number,kind:PlacedEnemyKind,position:WorldPoint)=>void;
 retainAttackCue?:(id:number,kind:PlacedEnemyKind|9,position:()=>WorldPoint)=>{stop():void}|undefined;
 startScoutAlarm?:ScoutAlarm;
 rescueImpact?:(position:Position)=>void;
 playRescueVoice?:(id:number,position:WorldPoint)=>RescueVoice;
 shock?:EnemyShock;
 impact?:ClassZeroFrame['impact'];
 weakShot?:ClassZeroFrame['weakShot'];
 prepareDrops?:(record:Uint8Array,kind:PlacedEnemyKind|9|12)=>Promise<void>;
 projectileDrops?:{prepare:(ids:readonly number[])=>Promise<void>;drop:(source:NativePoolActor,id:number)=>void};
 defeat?:ClassZeroFrame['defeat'];
};
/** Normal 0247F0 / 03E160 placement over the same pool used by 7026. */
export class NativePlacedEnemies<T> {
 private readonly chars:DataView;
 private readonly factory:NativePlayerCreation<T>;
 private readonly bindings:PlacedEnemyBindings;
 private tuning?:Promise<Uint8Array>;
 private ai?:Promise<ClassZeroAi>;
 private grenadePreparation?:Promise<void>;
 private boss2Preparation?:Promise<void>;
 private readonly projectiles?:NativeEnemyProjectilePool<T>;
 private readonly floorShocks:Array<FloorShock|null>=Array(10).fill(null);
 private readonly rescueVoices=new Set<RescueVoice>();
 private rescueVoiceCooldown=0;
 private readonly shockFloor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 constructor(factory:NativePlayerCreation<T>,bindings:PlacedEnemyBindings){
  this.factory=factory;
  this.bindings=bindings;
  if(bindings.surfaceGlobals)this.projectiles=new NativeEnemyProjectilePool(factory.pool,bindings.placement,bindings.surfaceGlobals,(actor,origin,region,forced,hitKind)=>{
   const target=factory.pool.lifecycle.players.controllers.find(c=>c?.actor===actor);
   if(target instanceof NativeBoss2Controller&&!forced){
    // 064A50 → 03FC20 uses the regular hit slot and power 9999 for a null attacker.
    target.offerStandardHit(origin,region,9999,8);
    return;
   }
   if(!(target instanceof PlacedEnemyController))return; // 02F5F0 skips an absent work+264 controller.
   if(forced){
    if(!bindings.grenadeEffects)throw Error('Native02FA5D grenade enemy damage table unavailable');
    target.offerBlast(origin,bindings.grenadeEffects.enemyDamage,hitKind);
   }else target.offerStandardHit(null,origin,region,9999,false,8);
  },bindings.grenadeEffects,bindings.projectileRandom,
   bindings.enemyEffect&&bindings.contactProjectileSpread!==undefined?{start:bindings.enemyEffect,spread:bindings.contactProjectileSpread}:undefined,
   bindings.projectileImpact,bindings.projectileDrops?.drop);
  const {characters}=bindings;
  this.chars=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
 }
 /** 041340 and 0419C0 use the same slots as camera targeting and controller cleanup. */
 private claimControl=(controller:PlacedEnemyController)=>{
  const players=this.factory.pool.lifecycle.players;
  if(players.selectedController!==-1)return;
  const index=players.controllers.indexOf(controller);
  if(index<0||controller.controlStyle<0||!this.bindings.beginControl||!this.bindings.surfaceGlobals)
   throw Error('Native035D40 control transfer owner unavailable');
  this.bindings.beginControl(controller.controlStyle);
  controller.startControl();
  players.selectedController=index;
 };
 releaseControl=()=>{
  const players=this.factory.pool.lifecycle.players,index=players.selectedController;
  if(index===-1)return;
  const controller=players.controllers[index];
  if(!(controller instanceof PlacedEnemyController))throw Error('Native0419C0 selected controller unavailable');
  controller.stopControl();
  players.selectedController=-1;
 };
 private async enemyRow(id:number){
  const source=await (this.tuning??=this.bindings.loadTuning());
  const table=new DataView(source.buffer,source.byteOffset,source.byteLength);
  const index=id-5,base=Number(table.getBigUint64(24,true)),at=base+232*index;
  if(index<0||index>=table.getUint32(32,true)||!Number.isSafeInteger(at)||at+232>source.length)
   throw Error('Native03DEA0 ENEMY64 row unavailable');
  return new DataView(source.buffer,source.byteOffset+at,232);
 }
 private release(actor:NativePoolActor){
  this.projectiles?.releaseFlyingCharge(actor);
  this.factory.releaseAttachments(actor);
  this.factory.pool.lifecycle.release(actor);
 }
 /** 045B75/040340 synchronizes the placed NPC and its controller after a use turn. */
 faceInteractiveActor(actor:NativePoolActor,heading:number){
  const controller=this.factory.pool.lifecycle.players.controllers.find(entry=>entry?.actor===actor);
  if(!(controller instanceof PlacedEnemyController)||!actor.model||!actor.physics)throw Error('Native045B75 actor controller unavailable');
  this.bindings.placement.heading(actor,heading);
  controller.placeHeading(heading);
  actor.workView.setFloat32(68,heading,true);actor.workView.setFloat32(72,heading,true);
 }
 discard(actor:NativeWorldActor){
  const actors=this.factory.pool.lifecycle;
  if(!(actor instanceof NativePoolActor)||!actors.owns(actor))return;
  const slot=actors.players.controllers.findIndex(c=>c?.actor===actor);
  if(slot!==-1)actors.releaseController(slot);
  else this.release(actor);
 }
 beginBigBangArena(resource:NativeEventDataResource){
  const {players}=this.factory.pool.lifecycle,actor=nativeControllerCameraActor(players);
  const controller=players.controllers.find(entry=>entry?.actor===actor);
  if(!(controller instanceof NativeBigBangController))throw Error('Native 08CD30 directed Big Bang controller unavailable');
  return controller.createArena(resource);
 }
 /** 03FC20 targets the controller attached to the live actor lease. */
 offerStandardHit(actor:NativePoolActor,source:Position,origin:Position,region:number,damage:number,powered:boolean,selection=0){
  const actors=this.factory.pool.lifecycle;
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  if(controller instanceof NativeBoss2Controller&&actors.owns(actor))return controller.offerStandardHit(origin,region,damage,selection);
  if(controller instanceof NativeBoss12Controller&&actors.owns(actor))return controller.offerHit([...origin],region,damage,selection,controller.tuning);
  if(!(controller instanceof PlacedEnemyController)||!actors.owns(actor))throw Error('Native 03FC20 enemy controller unavailable');
  return controller.offerStandardHit(source,origin,region,damage,powered,selection);
 }
 offerProjectileHit(actor:NativePoolActor,selection:number){
  if(!this.projectiles)throw Error('Native 02DEA0 enemy projectile owner unavailable');
  return this.projectiles.offerProjectileHit(actor,selection);
 }
 async prepareBossMines(){
  const resources=this.factory.pool.resources;
  for(const id of NATIVE_BOSS_MINE_MODELS)await resources.ensureEventModel(id);
  if(!resources.effects.has(NATIVE_BOSS_MINE_EFFECT))await resources.effect(NATIVE_BOSS_MINE_EFFECT);
 }
 launchBossMine(actor:NativePoolActor,landing:WorldPoint,damage:number,pose:NativeModelPose,clock:NativeWorldClock){
  if(!this.projectiles||!actor.model)throw Error('Native 016FA0 boss mine owner unavailable');
  pose.evaluate(actor.model,clock);
  return this.projectiles.launchBossMine(actor,pose.bonePoint(actor.model,149,[0,0,0]),landing,damage);
 }
 async prepareBossMissiles(){
  const {resources}=this.factory.pool,{projectileDrops}=this.bindings;
  if(!projectileDrops)throw Error('Native 02DF30 boss missile pickup owner unavailable');
  for(const id of NATIVE_BOSS_MISSILE_MODELS)await resources.ensureEventModel(id);
  if(!resources.motions.has(NATIVE_BOSS_MISSILE_BOUNDS))await resources.motion(NATIVE_BOSS_MISSILE_BOUNDS);
  for(const id of NATIVE_BOSS_MISSILE_EFFECTS)if(!resources.effects.has(id))await resources.effect(id);
  await projectileDrops.prepare(NATIVE_BOSS_MISSILE_DROPS.filter(id=>id!==0));
 }
 async prepareBoss2Booster(){
  const {resources}=this.factory.pool;
  await resources.ensureEventModel(NATIVE_BOSS2_BOOSTER_MODEL);
  if(!resources.effects.has(NATIVE_BOSS2_BOOSTER_EFFECT))await resources.effect(NATIVE_BOSS2_BOOSTER_EFFECT);
 }
 queueBoss2AiChoice(combat:NativeBoss2Combat,queue:NativeAiQueueState,choice:number,argument:number,extra:number,
  secondPhase:boolean,randomInclusive:(min:number,max:number)=>number){
  if(!this.projectiles)throw Error('Native 007ED0 boss shell registry unavailable');
  combat.queueAiChoice(queue,choice,argument,extra,secondPhase,this.projectiles.activeBossShells,randomInclusive);
 }
 /** 035990 advances the same queue until an action task is created. */
 queueBoss2Flight(actor:NativePoolActor,combat:NativeBoss2Combat,queue:NativeAiQueueState,secondPhase:boolean,
  arena?:NativeBossFlightArena,startDance?:()=>NativeBossDanceEffect){
  const pool=this.projectiles;
  if(!pool||!this.factory.pool.lifecycle.owns(actor))throw Error('Native 035990 boss controller or projectile registry unavailable');
  combat.reflectionReceiver(actor);
  for(let n=0;n<3&&!combat.actionPending&&queue.readIndex<queue.count;n++){
   consumeNativeAiCommand(queue,({command,argument})=>combat.startFlightAction(command,argument,secondPhase,queue.variables,
    {activeMissiles:()=>pool.activeBossMissiles(actor),arena,startDance}));
  }
 }
 /** 009320 uses BA520(268,9) and BCAC0 on the same actor and pose pools. */
 attachBoss2Booster(actor:NativePoolActor,combat:NativeBoss2Combat){
  const {pool}=this.factory,model=actor.model,{enemyEffect,grenadeEffects}=this.bindings;
  if(!pool.lifecycle.owns(actor)||!model||!enemyEffect||!grenadeEffects)throw Error('Native 009812 boss boost owner unavailable');
  const child=pool.allocate(NATIVE_BOSS2_BOOSTER_MODEL,9);
  const generation=child?.allocationGeneration,ownerGeneration=actor.allocationGeneration;
  const current=()=>pool.lifecycle.owns(actor)&&actor.allocationGeneration===ownerGeneration&&
   (!child||pool.lifecycle.owns(child)&&child.allocationGeneration===generation);
  const release=()=>{if(child&&pool.lifecycle.owns(child)&&child.allocationGeneration===generation)pool.lifecycle.release(child);};
  try{
   if(child){const attachment=child.model!;attachment.parent=model;attachment.word(224,74);attachment.position.fill(0);}
   combat.attachBooster(actor,{actor:child,current,release,
    emit:(position,heading)=>enemyEffect(NATIVE_BOSS2_BOOSTER_EFFECT,position,heading),sound:grenadeEffects.sound});
   return child;
  }catch(error){release();throw error;}
 }
 /** 008D30 uses three posed sockets on each of the two boss launchers. */
 launchBossMissile(actor:NativePoolActor,side:0|1,target:NativePoolActor|null,damage:number,pose:NativeModelPose,clock:NativeWorldClock){
  const effects=this.bindings.grenadeEffects;
  if(!this.projectiles||!actor.model||!effects)throw Error('Native 00B620 boss missile owner unavailable');
  const model=actor.model,[muzzle,base,tip]=side===0?[27,8,9]:[54,35,36];
  pose.evaluate(model,clock);
  const missile=this.projectiles.launchBossMissile(actor,target,pose.bonePoint(model,muzzle,[0,0,0]),
   pose.bonePoint(model,base,[0,0,0]),pose.bonePoint(model,tip,[0,0,0]),damage);
  if(missile)effects.sound(NATIVE_BOSS_MISSILE_LAUNCH_CUE,[...model.position]);
  return missile;
 }
 /** 008D30 indices 0/1/4 use the same live motion sample as shell indices 2/3. */
 launchBossMissileMarkers(actor:NativePoolActor,target:NativePoolActor,combat:NativeBoss2Combat,pose:NativeModelPose,clock:NativeWorldClock,
  mask=0x13000000){
  const model=actor.model,channel=model?.channels[0];
  if(!model||!channel)throw Error('Native 02AA70 boss missile motion channel unavailable');
  const markers=channel.flags&4?channel.commands&mask&0x13000000:0;
  if(!markers)return [];
  const effects=this.bindings.grenadeEffects;
  if(!effects)throw Error('Native 008D30 boss missile sound owner unavailable');
  const work=actor.workView,action=work.getInt16(190,true),damage=work.getInt16(200,true),missiles:NativePoolActor[]=[];
  if(markers&0x01000000){
   if(action===26)combat.startBooster(actor);
   else{
    const play=this.bindings.enemyEffect;
    if(!this.projectiles||!play)throw Error('Native 008D30 boss close-range blast owner unavailable');
    if(action!==25){
     const missile=this.launchBossMissile(actor,1,target,damage,pose,clock);
     if(missile)missiles.push(missile);
    }
    play(NATIVE_BOSS_MISSILE_BLAST_EFFECT,[...model.position],model.heading);
    // 00921E–009281 delivers kind 8 to player-side targets, with zero HP damage.
    this.projectiles.applyBlast(actor,3,1,0,false);
   }
  }
  if(markers&0x02000000){
   const missile=this.launchBossMissile(actor,0,target,damage,pose,clock);
   if(missile)missiles.push(missile);
  }
  if(markers&0x10000000){
   if(action!==58){
    const missile=this.launchBossMissile(actor,1,null,damage,pose,clock);
    if(missile)missiles.push(missile);
   }
   effects.sound(NATIVE_BOSS_MISSILE_RIGHT_AUX_CUE,[...model.position]);
  }
  return missiles;
 }
 async prepareBossShells(){
  const {resources}=this.factory.pool;
  for(const id of NATIVE_BOSS_SHELL_MODELS)await resources.ensureEventModel(id);
  for(const id of NATIVE_BOSS_SHELL_EFFECTS)if(!resources.effects.has(id))await resources.effect(id);
 }
 /** 008D30 selects the pattern; 008A30 resolves its landing around the target. */
 launchBossShell(actor:NativePoolActor,target:NativePoolActor,pattern:NativeBossShellPattern,attackType:number,damage:number,
  combat:NativeBoss2Combat,pose:NativeModelPose,clock:NativeWorldClock){
  const {model}=actor,to=target.model,effects=this.bindings.grenadeEffects;
  if(!this.projectiles||!model||!to||!effects||!this.factory.pool.lifecycle.owns(target))throw Error('Native 008A30 boss shell target unavailable');
  const angle=f((pattern%2?-1:1)*f((pattern<4?30:60)*Math.PI/180)),radius=pattern<4?2:3;
  const heading=nativeWrapAngle(f(f(nativeBearing([...to.position],[...model.position])+angle)-f(Math.PI/4)));
  const x=f(f(Math.cos(heading))*radius),y=f(f(Math.sin(heading))*radius);
  const landing:WorldPoint=[f(to.position[0]+f(x-y)),f(to.position[1]+f(x+y)),to.position[2]];
  pose.evaluate(model,clock);
  const muzzle=[72,68,72,68,72,68][pattern];
  const reflected=combat.reflectionReceiver(actor);
  const shell=this.projectiles.launchBossShell(actor,pose.bonePoint(model,muzzle,[0,0,0]),landing,pattern,attackType,damage,reflected);
  if(shell)for(const id of NATIVE_BOSS_SHELL_LAUNCH_CUES)effects.sound(id,[...model.position]);
  return shell;
 }
 /** 02AA70 → 008D30 indices 2/3. The current PSCa sample gates the
  * two launchers, and the enhanced attack adds its outer projectile first. */
 launchBossShellMarkers(actor:NativePoolActor,target:NativePoolActor,combat:NativeBoss2Combat,pose:NativeModelPose,clock:NativeWorldClock){
  const channel=actor.model?.channels[0];
  if(!channel)throw Error('Native 02AA70 boss shell motion channel unavailable');
  if(!(channel.flags&4))return [];
  const markers=channel.commands&0x0c000000;
  if(!markers)return [];
  const work=actor.workView,action=work.getInt16(190,true),damage=work.getInt16(204,true);
  const enhanced=action===15||action===97;
  const patterns:NativeBossShellPattern[]=[];
  if(markers&0x04000000){
   if(enhanced)patterns.push(4);
   patterns.push(0);
  }
  if(markers&0x08000000){
   if(enhanced)patterns.push(5);
   patterns.push(1);
  }
  return patterns.flatMap(pattern=>{
   const shell=this.launchBossShell(actor,target,pattern,action,damage,combat,pose,clock);
   return shell?[shell]:[];
  });
 }
 offerDeathRescue(actor:NativePoolActor,ticks:number){
  const actors=this.factory.pool.lifecycle;
  if(!actors.owns(actor))return;
  const controller=actors.players.controllers.find(entry=>entry?.actor===actor);
  if(!controller)return;
  if(controller instanceof NativeBoss2Controller){controller.offerDeathRescue(ticks);return;}
  if(!(controller instanceof PlacedEnemyController))throw Error('Native 03FF60 rescue hit controller unavailable');
  controller.offerDeathRescue(ticks);
 }
 boss2ArmourPresent(actor:NativePoolActor){
  const actors=this.factory.pool.lifecycle,controller=actors.players.controllers.find(entry=>entry?.actor===actor);
  if(!actors.owns(actor)||!(controller instanceof NativeBoss2Controller))throw Error('Native 04F5B0 class 9 attacker controller unavailable');
  return controller.alternateArmour;
 }
 offerHeavyImpact(actor:NativePoolActor,origin:Position,damage:number){
  const actors=this.factory.pool.lifecycle,controller=actors.players.controllers.find(entry=>entry?.actor===actor);
  if(!controller)return;
  if(controller instanceof NativeBoss2Controller&&actors.owns(actor)){controller.offerArmourHit(10,10,damage,origin);return;}
  if(!(controller instanceof PlacedEnemyController)||!actors.owns(actor))throw Error('Native 03FF60 heavy impact controller unavailable');
  controller.offerHeavyImpact(origin,damage);
 }
 offerScissorHit(actor:NativePoolActor,source:Position,origin:Position,damage:number,selection:15|16){
  const actors=this.factory.pool.lifecycle;
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  if(!controller)return false;
  if(controller instanceof NativeBoss2Controller&&actors.owns(actor))return controller.offerArmourHit(selection,10,damage,origin);
  if(controller instanceof NativeBigBangController&&actors.owns(actor)){
   const {enemyEffect,scissorCharge}=this.bindings;
   if(!enemyEffect||!scissorCharge)throw Error('Native 017EF0 Big Bang scissor presentation unavailable');
   return controller.receiveMelee(damage,{source:[...source],impact:[...origin],emit:position=>{enemyEffect(122,position,0);},recharge:scissorCharge});
  }
  if(!(controller instanceof PlacedEnemyController)||!actors.owns(actor))throw Error('Native 03FF60 enemy controller unavailable');
  return controller.offerScissorHit(source,origin,damage,selection);
 }
 private finisherRecipient(actor:NativePoolActor,generation:number){
  const actors=this.factory.pool.lifecycle;
  if(actor.allocationGeneration!==generation||!actors.owns(actor))return;
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  if(controller&&!(controller instanceof PlacedEnemyController)&&!(controller instanceof NativeBigBangController)&&
   !(controller instanceof NativeBoss2Controller))
   throw Error('Native 03FF60 finisher controller unavailable');
  return controller;
 }
 offerFinisherHit(actor:NativePoolActor,generation:number,source:Position,damage:number){
  const target=this.finisherRecipient(actor,generation);
  if(target instanceof NativeBigBangController)return target.receiveMelee(damage);
  if(target instanceof NativeBoss2Controller){
   if(!actor.model)throw Error('Native 03FF60 class 9 finisher model unavailable');
   return target.offerArmourHit(17,10,damage,actor.model.position);
  }
  return target?.offerFinisherHit(source,damage)??false;
 }
 releaseFinisherTarget(actor:NativePoolActor,generation:number){
  const target=this.finisherRecipient(actor,generation);
  if(target instanceof PlacedEnemyController)target.releaseFinisherTarget();
 }
 scissorLockLive(actor:NativePoolActor){
  const actors=this.factory.pool.lifecycle;
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  return controller instanceof PlacedEnemyController&&actors.owns(actor)&&controller.scissorLockLive();
 }
 /** 0401E0/040160/040250 publish counts from the canonical controller slots. */
 publishScriptCounts(work:Int32Array){
  const actors=this.factory.pool.lifecycle;
  let turning=0,targeting=0,active=0;
  for(const controller of actors.players.controllers){
   if(!controller)continue;
   if(!actors.owns(controller.actor))
    throw Error('Native A3DB0 controller count owner unavailable');
   if(controller instanceof NativeBigBangController||controller instanceof NativeBoss2Controller||controller instanceof NativeBoss12Controller){
    if(!(controller instanceof NativeBigBangController)&&controller.targetingPlayer)targeting++;
    if((controller.actor.flags&4)&&(!(controller.actor.flags&0x810)||(controller.actor.flags&8)))active++;
    continue;
   }
   if(!(controller instanceof PlacedEnemyController))throw Error('Native A3DB0 controller count type unavailable');
   const {actor}=controller,action=actor.workView.getInt16(190,true);
   if(action===73||action===6)turning++;
   if(controller.targetingPlayer)targeting++;
   if(controller.cameraEnabled&&(actor.flags&4)&&(!(actor.flags&0x810)||(actor.flags&8)))active++;
  }
  work[10]=turning;
  work[11]=targeting;
  work[12]=active;
 }
 /** 040340/0A1EE0 reads the same signed work words the controller updates. */
 conditionPercent(actor:NativeWorldActor,record:Uint8Array,secondary:boolean){
  const actors=this.factory.pool.lifecycle;
  if(!(actor instanceof NativePoolActor))throw Error('Native 0A1EE0 requires a pooled enemy actor');
  if(actor.i16(0)<=0||!actors.owns(actor))return 0;
  if(actor.eventPlacement!==record)throw Error('Native 0A1EE0 stale POST_ENM actor');
  if(!actors.players.controllers.some(c=>c?.actor===actor))return 0;
  const field=secondary?84:80;
  const current=actor.workView.getInt16(field,true),maximum=actor.workView.getInt16(field+2,true);
  if(!maximum)throw Error('Native 0A1EE0 enemy condition divisor is zero');
  return Math.trunc(100*current/maximum);
 }
 /** 040370/0410B0 route a live POST_ENM actor to its existing controller. */
 selectScriptSection(actor:NativeWorldActor,record:Uint8Array,section:number){
  const actors=this.factory.pool.lifecycle;
  if(!(actor instanceof NativePoolActor))throw Error('Native 0410B0 requires a pooled enemy actor');
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  if(!controller)return; // 040370 returns capacity 17; 0410B0 skips that sentinel.
  if(!actors.owns(actor)||actor.eventPlacement!==record)throw Error('Native 0410B0 stale POST_ENM actor');
  if(!(controller instanceof PlacedEnemyController))throw Error('Native 0410B0 enemy controller type unavailable');
  controller.selectScriptSection(section);
 }
 /** B0030 reads the phase at controller +4764. A released placement is false. */
 inScriptCombat(actor:NativeWorldActor,record:Uint8Array){
  const actors=this.factory.pool.lifecycle;
  if(!(actor instanceof NativePoolActor)||!actors.owns(actor)||actor.eventPlacement!==record)return false;
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  return (controller instanceof PlacedEnemyController||controller instanceof NativeBoss2Controller||controller instanceof NativeBoss12Controller)&&controller.targetingPlayer;
 }
 /** B2990 → 040430 → virtual 544 / 0369C0 uses the first matching live controller. */
 scriptNpcDefeated(npcId:number){
  const actors=this.factory.pool.lifecycle,character=npcCharacters.get(npcId);
  if(character===undefined)throw Error('Native B2990 unknown NPC '+npcId);
  const controller=actors.players.controllers.find(c=>c?.actor instanceof NativePoolActor&&c.actor.characterId===character);
  if(!(controller instanceof PlacedEnemyController)||!actors.owns(controller.actor))
   throw Error('Native B2990 NPC controller unavailable: '+character);
  return controller.scriptDefeated();
 }
 /** B01E0 looks up the live POST_ENM controller, never a second actor. */
 forceScriptShock(actor:NativeWorldActor,record:Uint8Array){
  const actors=this.factory.pool.lifecycle;
  if(!(actor instanceof NativePoolActor)||!actors.owns(actor)||actor.eventPlacement!==record)
   throw Error('Native B01E0 stale POST_ENM actor');
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  if(!controller)return;
  if(!(controller instanceof PlacedEnemyController))throw Error('Native B01E0 enemy controller type unavailable');
  controller.forceScriptShock();
 }
 /** B0B00 changes the timer in the controller already bound to the EV record. */
 armScriptSightDelay(actor:NativeWorldActor,record:Uint8Array){
  const actors=this.factory.pool.lifecycle;
  if(!(actor instanceof NativePoolActor)||!actors.owns(actor)||actor.eventPlacement!==record)
   throw Error('Native B0B00 stale POST_ENM actor');
  const controller=actors.players.controllers.find(c=>c?.actor===actor);
  if(!(controller instanceof PlacedEnemyController))throw Error('Native B0B00 enemy controller unavailable');
  controller.armScriptSightDelay();
 }
 /** 0417B0 searches the canonical controller registry by source actor. */
 assignScriptTarget(source:NativeWorldActor,target:NativeWorldActor|null){
  const actors=this.factory.pool.lifecycle;
  const controller=actors.players.controllers.find(c=>c?.actor===source);
  if(!controller)return; // Native lookup returns the 17-slot sentinel.
  if(!(controller instanceof PlacedEnemyController)||!actors.owns(source))throw Error('Native0417B0 assigned source controller unavailable');
  if(target&&(!(target instanceof NativePoolActor)||!actors.owns(target)))throw Error('Native0417B0 assigned target unavailable');
  controller.assignTarget(target);
 }
 private initialize(actor:NativePoolActor,row:number,tuning:DataView,position:Position,heading:number,ai?:ClassZeroAi){
  const {pool}=this.factory,actors=pool.lifecycle,owners=actors.players,body=actor.physics,model=actor.model;
  if(!body||!model)throw Error('Native03E160 actor body/model unavailable');
  if(actor.characterId===81){this.initializeBigBang(actor,row,tuning);return;}
  let halveTuning=false;
  if(actor.flags&8){
   const globals=this.bindings.surfaceGlobals;
   if(!globals)throw Error('Native099F60 enemy difficulty owner unavailable');
   halveTuning=globals.readByte(0x7eaac4)===0;
  }
  const {placement,characters}=this.bindings,collision=this.bindings.collision();
  if(!collision)throw Error('Native03E160 placement collision unavailable');
  const type=this.chars.getInt16(row+2,true),kind=nativeScoutEnemy(type)?1:nativeGrenadeEnemy(type)?2:type===NATIVE_JUMP_ENEMY_TYPE?3:nativeShieldEnemy(type)?4:nativeBallEnemy(type)?5:nativeFlyingEnemy(type)?7:nativePassiveNpc(type)?15:0,rescueKind=nativeRescueKind(type);
  const rampage=type===NATIVE_RAMPAGE_ENEMY_TYPE;
  const grenades=kind===2?new NativeEnemyGrenades(actor,this.projectiles!):undefined;
  const slot=owners.controllers.indexOf(null);
  if(slot===-1)throw Error('Native03E160 null controller after 03F350 capacity limit');

  // 02482D / 023480: body collision mask and physics flag on the actor/attachments.
  body.ignoreMask|=0x0b000000;
  for(const item of [actor,...actor.attachments])if(item?.physics)item.physics.flags|=0x8000;

  // 03DEA0 keeps attachment pointers/indices and initializes the enemy work from BND.
  actor.work.fill(0,40,296);
  const work=actor.workView;
  for(const [out,input] of [[52,40],[48,44],[60,48],[56,52],[64,56],[76,60]])
   work.setUint32(out,this.chars.getUint32(row+input,true),true);
  // 03DFBE–03E025 samples difficulty before the controller can clear actor bit 8.
  for(const [out,input] of [[80,2],[82,4],[84,6],[86,6]]){
   const value=tuning.getInt16(input,true);
   work.setInt16(out,halveTuning?Math.trunc((value+1)/2):value,true);
  }
  for(let i=0;i<15;i++)work.setInt16(200+2*i,tuning.getInt16(2*(i<5?4+i:13+i),true),true);
  work.setUint32(230,6553700,true);
  for(let i=0;i<2;i++)work.setFloat32(192+i*4,Math.fround(tuning.getInt16(30+i*2,true)*Math.fround(.01)),true);

  if(type===NATIVE_BOSS12_TYPE){
   if(!ai||!this.projectiles)throw Error('Native 03F350 class 12 AI or projectile owner unavailable');
   body.flags&=~4;
   bindNativePlayerMotionBanks(pool,actor,characters,this.chars.getInt16(row+26,true));
   actor.stateId=3;
   owners.controllers[slot]=new NativeBoss12Controller(actor,this.factory,placement,characters,tuning,ai,this.projectiles);
   owners.controllerCount++;
   actors.registerPlacedActor(actor);
   return;
  }
  if(type===73){
   if(!ai)throw Error('Native 03F350 class 9 AI owner unavailable');
   body.flags&=~4;
   model.channels[1]=pool.allocateChannel();
   placement.place(actor,position,2);
   placement.heading(actor,heading);
   work.setFloat32(68,heading,true);work.setFloat32(72,heading,true);
   const floor=collision.sampleFloor(...model.position,0,false,this.shockFloor);
   if(floor.height===collision.noFloor)body.flags|=0x80;
   actor.stateId=3;
   bindNativePlayerMotionBanks(pool,actor,characters,this.chars.getInt16(row+26,true));
   const controller=new NativeBoss2Controller(actor,tuning,ai,()=>this.release(actor),()=>this.finishFlyingBossDefeat(actor,tuning,9),()=>{
    if(!this.projectiles)throw Error('Native 0086F0 class 9 missile owner unavailable');
    this.projectiles.clearBossMissileTargets(actor);
   });
   owners.controllers[slot]=controller;owners.controllerCount++;
   actors.registerPlacedActor(actor);
   return;
  }

  // Class 0 virtual +88 clears body bit 4 at 03C786. 039A90 adds the
  // secondary channel from the same pool (BA2D0 releases both channels).
  const {playAttackCue:playCue,retainAttackCue}=this.bindings;
  const attack:EnemyAttack|undefined=playCue&&kind!==15?{boneA:this.chars.getInt16(row+28,true),boneB:this.chars.getInt16(row+30,true),
   radii:[32,34,36].map(at=>f(this.chars.getInt16(row+at,true)/100)) as [number,number,number],playCue:id=>playCue(id,rampage?6:kind,[...model.position]),
   retainCue:retainAttackCue?(id,position)=>retainAttackCue(id,rampage?6:kind,position):undefined}:undefined;
  const shock=this.bindings.shock;
  const shockAssets=shock&&kind!==15?{...shock,
   allocate:()=>{
    const child=pool.allocate(NATIVE_CLASS_ZERO_SHOCK_MODEL,8);
    if(child){
     const attachment=child.model!;
     attachment.parent=model;attachment.word(224,0);attachment.position.fill(0);
     attachment.dword(248,attachment.u32(248)|0x40000000);
    }
    return child;
   },
   release:(child:NativePoolActor)=>{if(actors.owns(child)){child.model!.parent=null;child.model!.word(224,-1);actors.release(child);}},
  }:undefined;
  const rescue:RescueAssets|undefined=rescueKind===null?undefined:{
   kind:rescueKind,
   allocate:()=>pool.allocate(NATIVE_RESCUE_HEALTH_MODEL,0),
   release:marker=>{if(actors.owns(marker)){marker.model!.parent=null;marker.model!.word(224,-1);actors.release(marker);}},
   camera:()=>{
    const globals=this.bindings.surfaceGlobals;
    if(!globals)throw Error('Native041FB0 camera registers unavailable');
    return [globals.readFloat(0x802cdc),globals.readFloat(0x802ce0)];
   },
   voice:position=>this.playRescueVoice(position),
   impact:this.bindings.rescueImpact,
  };
  if(rescue){
   actor.flags&=~8;
   if(actor.flags&1)actor.flags|=0x810;
   if(actor.characterId>=126&&actor.characterId<=129)actor.flags|=0x10000;
  }
  const controlStyle=this.bindings.beginControl?nativeControlEnemyStyle(type):-1;
  const controller=new PlacedEnemyController(actor,tuning,()=>this.release(actor),ai,attack,shockAssets,grenades,rescue,
   rampage||kind===3||kind===4||kind===5||kind===7||kind<2&&controlStyle>=0?pool:undefined,kind,this.bindings.startScoutAlarm,rampage,controlStyle);
  body.flags&=~4;
  if(kind!==2&&!rescue)model.channels[1]=pool.allocateChannel();
  owners.controllers[slot]=controller;
  owners.controllerCount++;

  placement.place(actor,position,2);
  placement.heading(actor,heading);
  controller.placeHeading(heading);
  controller.setPatrolOrigin(model.position[0],model.position[1]);
  controller.setEffectBone(tuning.getInt16(58,true));
  work.setFloat32(68,heading,true);
  work.setFloat32(72,heading,true);
  const floor=collision.sampleFloor(...model.position,0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});
  if(floor.height===collision.noFloor)body.flags|=0x80;
  actor.stateId=3;
  // State-3 actor callback is the observed 09B7B0. The controller's live
  // update belongs to phase 4, independently of this actor callback.
  bindNativePlayerMotionBanks(pool,actor,characters,this.chars.getInt16(row+26,true));
  actors.registerPlacedActor(actor);
 }
 private initializeBigBang(actor:NativePoolActor,row:number,tuning:DataView){
  const {pool}=this.factory,{placement,characters,bigBang}=this.bindings;
  const actors=pool.lifecycle,owners=actors.players,slot=owners.controllers.indexOf(null);
  if(!bigBang||slot===-1)throw Error('Native 03F350 Big Bang controller owner unavailable');
  const stock=tuning.getInt16(4,true),difficulty=bigBang.globals.readByte(0x7eaac4);
  const maxHp=difficulty===0?(stock+1)>>1:stock;
  bindNativePlayerMotionBanks(pool,actor,characters,this.chars.getInt16(row+26,true));
  const controller=new NativeBigBangController(actor,pool,placement,bigBang,maxHp,()=>this.release(actor));
  owners.controllers[slot]=controller;
  owners.controllerCount++;
  actors.registerPlacedActor(actor);
 }
 /** 040F80's first virtual +24 binds the record written by 0482D0. */
 private initializeBoss2(controller:NativeBoss2Controller){
  const {actor}=controller,{model,physics:body,eventPlacement}=actor,{boss2,enemyEffect,grenadeEffects}=this.bindings;
  if(!boss2||!model||!body||!eventPlacement||!boss2.arenaOrigin()||!enemyEffect||!grenadeEffects)
   throw Error('Native 009320 class 9 map, placement or booster owner unavailable');
  const record=new DataView(eventPlacement.buffer,eventPlacement.byteOffset,eventPlacement.byteLength);
  const point=[80,84,88].map(offset=>record.getFloat32(offset,true));
  if(!point.every(Number.isFinite))throw Error('Native 009320 invalid class 9 position');
  for(let id=1480;id<=1500;id++)boss2.flag(id,0);
  boss2.flag(1490,1);
  body.maxDrop=100;body.flags|=0x2000;
  model.flags|=2;model.dword(248,model.u32(248)|0x40000);
  const face=actor.attachments[0];
  if(face?.model){face.model.dword(248,face.model.u32(248)|0x40000);face.stageFlags|=1;}
  for(let axis=0;axis<3;axis++)model.position[axis]=body.position[axis]=point[axis];
  model.groundHeight=body.groundHeight=body.smoothedZ=point[2];
  this.attachBoss2Booster(actor,controller);
  actor.workView.setInt16(190,60,true);
  controller.initialized=true;
 }
 private selectBoss2Actions(controller:NativeBoss2Controller,target:NativePoolActor,collision:NativeMapCollision){
  const {actor,ai,tuning,actions}=controller,model=actor.model!,other=target.model!;
  const dx=f(other.position[0]-model.position[0]),dy=f(other.position[1]-model.position[1]);
  chooseEnemyActions(actor,target,ai,actions,f(f(dx*dx)+f(dy*dy)),controller.firstSelection,
   ()=>ai.scanDisabled()||!nativeAiTargetVisible(actor,model.heading,target,collision,()=>this.factory.pool.lifecycle.ordered(),
    this.shockFloor,tuning.getInt16(18,true),tuning.getInt16(26,true),false),
   ({id,argument})=>this.queueBoss2AiChoice(controller,actions,id,argument,0,controller.alternateArmour,ai.random.inclusive));
  controller.firstSelection=false;
 }
 private updateBoss2(controller:NativeBoss2Controller,phase:0|1|2,clock:NativeWorldClock,pose:NativeModelPose,motion:NativeModelMotion,
  collision:NativeMapCollision|null,player:NativeWorldActor|null){
  const {actor,actions}=controller,{boss2,surfaceGlobals}=this.bindings;
  if(!this.factory.pool.lifecycle.owns(actor)||!collision||!boss2||!surfaceGlobals)throw Error('Native 086100 class 9 owner unavailable');
  if(phase===1){advanceEnemyTimers(controller.timers,clock);return;}
  const publishDialogue=()=>controller.publishDialogue(controller.alternateArmour,boss2.dialogueWork(),controller.ai.random.inclusive,boss2.flag);
  if(phase===2){
   const contact=controller.consumeWeaponHit(()=>this.queueBoss2Flight(actor,controller,actions,controller.alternateArmour,
    undefined,()=>this.startBoss2Dance(actor,pose,clock)));
   const surviving=controller.takeArmourImpact();
   if(surviving!==undefined){
    this.emitBoss2BoneEffect(actor,pose,clock,surfaceGlobals,NATIVE_BOSS2_ARMOUR_IMPACT_EFFECT);
    boss2.armourSurface?.(actor);
    if(surviving)this.bindings.grenadeEffects!.sound(358,[...actor.model!.position]);
   }
   if(contact){
    if(contact.selection===15||contact.selection===16){
     this.emitBoss2BiasedEffect(surfaceGlobals,NATIVE_BOSS2_SCISSOR_EFFECT,contact.origin,0,f(.5));
     if(contact.damaging){
      if(!this.bindings.scissorCharge)throw Error('Native 057400 class 9 scissor gauge owner unavailable');
      this.bindings.scissorCharge();
     }
    }else if(contact.selection===7){
     const {impact,grenadeEffects}=this.bindings,model=actor.model;
     if(!impact||!grenadeEffects||!model)throw Error('Native 0379A0 class 9 melee presentation unavailable');
     impact(contact.origin,7);
     grenadeEffects.sound(101,[...model.position]);
    }else this.bindings.projectileImpact?.(contact.origin,contact.selection,contact.damaging,0);
   }
   publishDialogue();
   const {enemyEffect,retainAttackCue}=this.bindings;
   controller.advanceFlightAction(clock,motion,()=>{
    const body=actor.physics;
    if(!enemyEffect||!body)throw Error('Native 026530 class 9 death effect owner unavailable');
    const [x,y,z]=body.position,{random}=controller.ai;
    enemyEffect(NATIVE_BOSS2_DEFEAT_EFFECT,[f(x+random.float(-1.5,1.5)),f(y+random.float(-1.5,1.5)),f(z+random.float(.5,2.5))],body.heading);
   },actor.workView.getInt16(190,true)===49&&enemyEffect&&retainAttackCue?{
    retainCue:(id,position)=>retainAttackCue(id,9,position),
    point:bone=>{
     const model=actor.model;
     if(!model)throw Error('Native 02AA70 class 9 rescue model unavailable');
     pose.evaluate(model,clock);
     return pose.bonePoint(model,bone,[0,0,0]);
    },
    emit:enemyEffect,
   }:undefined);
   const point=controller.cameraFocus();
   if(point)surfaceGlobals.controllerFocus={point,source:{actor,generation:actor.allocationGeneration}};
   return;
  }
  if(!controller.initialized)this.initializeBoss2(controller);
  controller.applyPendingHealth();
  const work=actor.workView,action=work.getInt16(190,true);
  if(controller.alternateArmour){
   if(work.getInt16(84,true)<=0&&![25,28,29,39,47,83].includes(action)){
    boss2.armourSurface?.(actor);
    controller.queuePrimaryArmour();
    this.emitBoss2BoneEffect(actor,pose,clock,surfaceGlobals,NATIVE_BOSS2_ARMOUR_TRANSITION_EFFECT);
    this.factory.releaseAttachment(actor,0);
    this.bindings.grenadeEffects!.sound(355,[...actor.model!.position]);
    controller.alternateArmour=false;
   }
  }else if(work.getInt16(80,true)<=0&&action!==47){
   if(action===29)return; // 041C40 retains the class 9 controller (+4752).
   if(action!==28)controller.queueDefeat();
   if(!controller.actionPending)this.queueBoss2Flight(actor,controller,actions,false);
   publishDialogue();
   return;
  }
  if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native 03CF60 class 9 absent-target transition unavailable');
  controller.faceFlightTarget(clock,player);
  this.launchBossMissileMarkers(actor,player,controller,pose,clock,0x03000000);
  this.launchBossShellMarkers(actor,player,controller,pose,clock);
  this.launchBossMissileMarkers(actor,player,controller,pose,clock,0x10000000);
  if(!controller.actionPending){
   if(actions.readIndex>=actions.count)this.selectBoss2Actions(controller,player,collision);
   const center=boss2.arenaOrigin();
   if(!center)throw Error('Native 0094BF live class 9 map origin unavailable');
   const camera:WorldPoint=[surfaceGlobals.readFloat(0x802cc4),surfaceGlobals.readFloat(0x802cc8),surfaceGlobals.readFloat(0x802ccc)];
   this.queueBoss2Flight(actor,controller,actions,controller.alternateArmour,{center,camera,target:player,randomInclusive:controller.ai.random.inclusive});
  }
  publishDialogue();
  controller.advance(controller.alternateArmour);
 }
 /** 0295F0/026250 own the effect and sound until action 27 returns. */
 private startBoss2Dance(actor:NativePoolActor,pose:NativeModelPose,clock:NativeWorldClock):NativeBossDanceEffect{
  const {enemyEffect,retainAttackCue}=this.bindings,model=actor.model;
  if(!enemyEffect||!retainAttackCue||!model)throw Error('Native 0295F0 class 9 Dance presentation unavailable');
  const point=(sample:NativeWorldClock)=>{
   pose.evaluate(model,sample);
   return pose.bonePoint(model,0,[0,0,0]);
  };
  const initial=point(clock),cue=retainAttackCue(NATIVE_BOSS2_DANCE_CUE,9,()=>[...model.position]);
  let emitter:NativeEmitterHandle|undefined;
  try{emitter=enemyEffect(NATIVE_BOSS2_DANCE_EFFECT,initial,model.heading);}
  catch(error){cue?.stop();throw error;}
  return {move:sample=>emitter?.move(point(sample)),stop:()=>{emitter?.stop();cue?.stop();}};
 }
 /** 039AC0(29) awards the common drops and experience, then freezes the body. */
 private finishFlyingBossDefeat(actor:NativePoolActor,tuning:DataView,kind:9|12){
  const {defeat}=this.bindings,body=actor.physics,placement=actor.eventPlacement;
  if(!defeat||!body||!placement)throw Error(`Native 039AC0 class ${kind} defeat owner unavailable`);
  const recipe=new DataView(placement.buffer,placement.byteOffset,placement.byteLength);
  if(!(body.floorMask&0x0d000000)&&recipe.getInt16(3144,true)!==1){
   if(!defeat.drop)throw Error(`Native 038B30 class ${kind} drop owner unavailable`);
   defeat.drop(actor,false,kind);
  }
  defeat.experience(tuning.getInt16(56,true),false);
  body.flags|=0x80;
 }
 /** 0099C0 and 008120 bias a sample of posed bone 64 toward the camera. */
 private emitBoss2BoneEffect(actor:NativePoolActor,pose:NativeModelPose,clock:NativeWorldClock,
  globals:NativePlayerStartupGlobals,effect:number){
  const model=actor.model;
  if(!model)throw Error('Native 108180 class 9 impact model unavailable');
  pose.evaluate(model,clock);
  this.emitBoss2BiasedEffect(globals,effect,pose.bonePoint(model,64,[0,0,0]),model.heading,f(.3));
 }
 private emitBoss2BiasedEffect(globals:NativePlayerStartupGlobals,effect:number,point:WorldPoint,heading:number,bias:number){
  const {enemyEffect}=this.bindings;
  if(!enemyEffect)throw Error('Native 06AFE0 class 9 impact owner unavailable');
  const dx=f(globals.readFloat(0x802cc4)-point[0]),dy=f(globals.readFloat(0x802cc8)-point[1]),dz=f(globals.readFloat(0x802ccc)-point[2]);
  const length=f(Math.sqrt(f(f(f(dx*dx)+f(dy*dy))+f(dz*dz))));
  const inverse=length>=f(.000001)?f(1/length):0;
  const position:WorldPoint=[f(point[0]+f(f(dx*inverse)*bias)),f(point[1]+f(f(dy*inverse)*bias)),
   f(point[2]+f((inverse?f(dz*inverse):1)*bias))];
  enemyEffect(effect,position,heading);
 }
 observeDecoy(decoy:NativePoolActor,radius:number){
  const actors=this.factory.pool.lifecycle,collision=this.bindings.collision();
  if(!collision||!actors.owns(decoy))throw Error('Native 03FA10 decoy world owner unavailable');
  const ordered=()=>actors.ordered();
  for(const controller of actors.players.controllers)
   if(controller instanceof PlacedEnemyController)controller.observeDecoy(decoy,radius,collision,ordered);
 }
 /** 040DD0 addresses the existing controller by the live actor. */
 retireReinforcement(actor:NativePoolActor){
  const actors=this.factory.pool.lifecycle;
  const controller=actors.players.controllers.find(candidate=>candidate?.actor===actor);
  if(!(controller instanceof PlacedEnemyController)||!actors.owns(actor))throw Error('Native 040DD0 reinforcement controller unavailable');
  controller.retireReinforcement();
 }
 private updateBoss12(controller:NativeBoss12Controller<T>,phase:0|1|2,clock:NativeWorldClock,pose:NativeModelPose,motion:NativeModelMotion,
  collision:NativeMapCollision|null,player:NativeWorldActor|null,solveBody?:NativeBossBodySolve){
  const {actor,ai,timers,tuning,queue}=controller,actors=this.factory.pool.lifecycle;
  const {grenadeEffects,enemyEffect,boss12Flag,surfaceGlobals,projectileImpact}=this.bindings;
  if(!actors.owns(actor)||!collision||!grenadeEffects||!enemyEffect||!boss12Flag||!surfaceGlobals||!projectileImpact)
   throw Error('Native 086100 class 12 owner unavailable');
  const coreFrame={motion,clock,pose,effect:enemyEffect,flag:boss12Flag};
  if(phase===1){advanceEnemyTimers(timers,clock);return;}
  if(phase===2){
   const transition=controller.consumeHit(coreFrame,surfaceGlobals,projectileImpact);
   if(transition){
    queue.readIndex=0;queue.count=transition==='expose'?5:3;
    queue.commands.set(transition==='expose'?[25,39,26,21,31]:[26,21,31]);
    queue.arguments.set(transition==='expose'?[191,192,194,0,0]:[194,0,0]);
    queue.extras.fill(0,0,queue.count);
   }else controller.advanceAction(coreFrame,collision,grenadeEffects.sound,ai.random,solveBody);
   return;
  }
  if(!controller.initialized){
   controller.initialize(motion,ai.random,boss12Flag,grenadeEffects.sound);
  }
  if(controller.scriptDefeated())return;
  if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native 03CF60 class 12 absent-target action unavailable');
  controller.advanceActor(clock,pose,collision);
  if(controller.beginDefeat()){
   queue.readIndex=0;queue.count=2;
   queue.commands.set([28,29]);queue.arguments.set([1,0]);queue.extras.fill(0,0,2);
  }
  const model=actor.model!,channel=model.channels[0]!;
  const chargeWall=controller.advanceChargeContact(clock,pose,enemyEffect);
  if(chargeWall){
   // 0158F9 clears the old action queue. 015939–01596E permits a single retry if the charge missed.
   const retry=!chargeWall.hit&&!controller.chargeRetried;
   queue.readIndex=0;queue.count=retry?4:1;
   queue.commands.set(retry?[52,53,11,86]:[52]);
   queue.arguments.set(retry?[184,100,182,183]:[184]);
   queue.extras.fill(0,0,queue.count);
   controller.chargeRetried||=retry;
  }
  if(actor.workView.getInt16(190,true)===12&&(channel.flags&4)&&(channel.commands&0x02000000)){
   if(!this.projectiles)throw Error('Native 017270 missile registry unavailable');
   pose.evaluate(model,clock);
   const muzzle=pose.bonePoint(model,35,[0,0,0]),base=pose.bonePoint(model,34,[0,0,0]),tip=pose.bonePoint(model,36,[0,0,0]);
   tip[2]=base[2]; // 01732E–017333 uses bone 34's height for the firing axis.
   const missile=this.projectiles.launchBossMissile(actor,player,muzzle,base,tip,actor.workView.getInt16(200,true),NATIVE_BOSS12_MISSILE);
   if(missile)grenadeEffects.sound(520,[...model.position]);
  }
  if(actor.workView.getInt16(190,true)===55){
   if(!this.projectiles)throw Error('Native 016FA0 mine registry unavailable');
   controller.launchMarkedMine(ai.random,this.projectiles.activeBossMines(actor),grenadeEffects.sound,
    (site,damage)=>this.launchBossMine(actor,site,damage,pose,clock));
  }
  if(controller.actionPending)return;
  if(queue.readIndex>=queue.count){
   const dx=f(player.model.position[0]-model.position[0]),dy=f(player.model.position[1]-model.position[1]);
   const choices:AiAction[]=[];
   chooseEnemyActions(actor,player,ai,queue,f(f(dx*dx)+f(dy*dy)),controller.firstSelection,
    ()=>ai.scanDisabled()||!nativeAiTargetVisible(actor,model.heading,player,collision,()=>actors.ordered(),this.shockFloor,
     tuning.getInt16(18,true),tuning.getInt16(26,true)),action=>choices.push(action));
   if(!choices.length)throw Error('Native 13610 class 12 empty action selection unavailable');
   const append=(command:number,argument:number)=>{
    if(queue.count>=64)return;
    const index=queue.count++;
    queue.commands[index]=command;queue.arguments[index]=argument;queue.extras[index]=0;
   };
   for(const {id} of choices){
    append(31,0);
    if(id===1||id===22)append(46,196);
    else if(id===14){append(53,100);append(11,182);append(86,183);append(31,0);append(46,171);}
    else if(id===15){append(54,60);append(12,185);append(31,0);append(46,171);}
    else throw Error('Native 13610 class 12 action selection unavailable: '+id);
    queue.history.copyWithin(0,1);queue.history[7]=id;
   }
   controller.firstSelection=false;
  }
  consumeNativeAiCommand(queue,({command,argument})=>{
   if(command===29){
    this.finishFlyingBossDefeat(actor,tuning,12);
    controller.publishDefeat(motion);
    return;
   }
   if(command===21){
    controller.beginRotorWave(ai.random,grenadeEffects.sound);
    actor.workView.setInt16(190,21,true);
    return;
   }
   if(command===31){
    actor.workView.setInt16(190,31,true);
    if(controller.wave>=2&&this.projectiles?.activeBossMines(actor)===0){
     queue.readIndex=0;queue.count=1;queue.commands[0]=55;queue.arguments[0]=190;queue.extras[0]=0;
    }
    return;
   }
   controller.startAction(command,argument,player,grenadeEffects.sound,coreFrame);
  });
 }
 updateControllers(phase:0|1|2,clock:NativeWorldClock,pose:NativeModelPose,motion:NativeModelMotion,solveBody?:NativeBossBodySolve){
  if(this.bindings.callbacksEnabled?.()===false)return;
  if(phase===0&&this.rescueVoiceCooldown)this.rescueVoiceCooldown--;
  const actors=this.factory.pool.lifecycle,{controllers,player,chasers}=actors.players;
  const collision=this.bindings.collision();
  const globals=this.bindings.surfaceGlobals;
  const shotOrigin:Position|undefined=phase===2&&globals?[globals.readFloat(0x3173dc),globals.readFloat(0x3173e0),0]:undefined;
  const projectiles=this.projectiles;
  const blast=projectiles&&((actor:NativePoolActor,radius:number,mask:number,damage:number)=>projectiles.applyBlast(actor,radius,mask,damage,false));
  const propagateShock=(actor:NativePoolActor,direct:boolean)=>this.beginFloorShock(actor,direct,collision!);
  const notifyHit=(source:NativePoolActor,bearing:number,radius:number)=>{
   const [x,y]=source.model!.position;
   for(const target of controllers){
    if(!(target instanceof PlacedEnemyController))continue;
    if(target.actor===source){target.noticeDamage(bearing,collision!);continue;}
    const position=target.actor.model!.position,dx=f(x-position[0]),dy=f(y-position[1]);
    if(f(Math.sqrt(f(f(dx*dx)+f(dy*dy))))<radius){target.noticeDamage(f(Math.atan2(dy,dx)),collision!);target.queueScoutAlert();}
   }
  };
  for(const [slot,controller] of controllers.entries()){
   if(!controller)continue;
   if(controller instanceof NativeBoss2Controller){this.updateBoss2(controller,phase,clock,pose,motion,collision,player);continue;}
   if(controller instanceof NativeBoss12Controller){this.updateBoss12(controller,phase,clock,pose,motion,collision,player,solveBody);continue;}
   if(controller instanceof NativeBigBangController){
    if(!actors.owns(controller.actor))throw Error('Native 041150 Big Bang controller actor released');
    continue;
   }
   if(!(controller instanceof PlacedEnemyController)||!actors.owns(controller.actor)||!collision)
    throw Error('Native086100 class0 controller owner unavailable');
   const frame={clock,pose,motion,collision,player:player instanceof NativePoolActor?player:null,chasers,actors:()=>actors.ordered(),pool:this.factory.pool.actors,
    controllers,shotOrigin,propagateShock,notifyHit,claimControl:this.claimControl,releaseControl:this.releaseControl,controlInput:globals,scissorCharge:this.bindings.scissorCharge,impact:this.bindings.impact,weakShot:this.bindings.weakShot,enemyEffect:this.bindings.enemyEffect,contactProjectiles:projectiles,flyingWindupTicks:this.bindings.flyingWindupTicks,flyingProjectileSpeeds:this.bindings.flyingProjectileSpeeds,flyingApproachSpeed:this.bindings.flyingApproachSpeed,blast,defeat:this.bindings.defeat};
   if(phase===0){controller.update(frame);controller.refreshFlyingAttachments();}
   else if(phase===1)controller.advanceTimers(frame);
   else if(controller.finish(frame))actors.releaseController(slot);
  }
  if(phase===0)this.projectiles?.advance(collision,clock,pose);
  if(phase===1)this.advanceFloorShocks(collision,clock.integerDelta);
 }
 clearProjectiles(){this.projectiles?.clear();}
 clearFloorShocks(){this.floorShocks.fill(null);}
 clearRescueVoices(){for(const voice of this.rescueVoices)voice.stop();this.rescueVoices.clear();this.rescueVoiceCooldown=0;}
 /** 042A90 uses the common positional cue slots and a six-update cooldown. */
 private playRescueVoice(position:WorldPoint){
  if(this.rescueVoiceCooldown||this.rescueVoices.size>=3)return;
  const play=this.bindings.playRescueVoice;
  if(!play)throw Error('Native042A90 rescue voice owner unavailable');
  const voice=play(NATIVE_RESCUE_HIT_CUES[1],position);
  this.rescueVoices.add(voice);
  this.rescueVoiceCooldown=6;
  const done=()=>{this.rescueVoices.delete(voice);};
  void voice.done.then(done,done);
 }
 private shockSurface(collision:NativeMapCollision,position:WorldPoint){
  const floor=collision.sampleFloor(...position,0,false,this.shockFloor);
  return floor.height===collision.noFloor?-1:floor.mask>>>28;
 }
 /** 0416B0 reserves one of ten slots. 040910's immediate spread can run
  * even on ordinary floors, which leave the slot inactive. */
 private beginFloorShock(source:NativePoolActor,direct:boolean,collision:NativeMapCollision){
  const slot=this.floorShocks.indexOf(null);
  if(slot<0)return;
  const shock=this.bindings.shock!,position=source.model!.position;
  if(direct){
   const radiusSquared=f(shock.radius*shock.radius);
   this.spreadShock(source,position,target=>{
    const [x,y]=target.model!.position,dx=f(x-position[0]),dy=f(y-position[1]);
    return f(f(dx*dx)+f(dy*dy))<radiusSquared;
   });
   shock.cue(NATIVE_SHOCK_CONDUCTION_CUE,position);
  }
  const surface=this.shockSurface(collision,position);
  if(surface===6||surface===10){
   this.floorShocks[slot]={source,generation:source.allocationGeneration,collision,surface,remaining:shock.duration};
  }
 }
 /** 041A10 updates after the controller timers and before phase-2 hit
  * consumption. 0407C0 uses the broad-phase contacts and original material. */
 private advanceFloorShocks(collision:NativeMapCollision|null,delta:number){
  const actors=this.factory.pool.lifecycle,shock=this.bindings.shock;
  if(!shock)return;
  for(const [i,slot] of this.floorShocks.entries()){
   if(!slot)continue;
   const {source,surface}=slot;
   if(!collision||slot.collision!==collision||!actors.owns(source)||slot.generation!==source.allocationGeneration||!source.model||slot.remaining<=0){
    this.floorShocks[i]=null;
    continue;
   }
   slot.remaining--;
   const position=source.model.position,current=this.shockSurface(collision,position);
   if(current===6||current===10){
    if(!shock.floorSparks)throw Error('Native BB260 conductive map marker owner unavailable');
    shock.floorSparks(current,delta,marker=>{shock.effect(NATIVE_SHOCK_FLOOR_EFFECT,marker,0);});
   }
   this.spreadShock(source,position,target=>
    !(target.stageFlags&0x21)&&!!target.physics&&this.shockSurface(collision,target.physics.position)===surface);
  }
 }
 private spreadShock(source:NativePoolActor,position:WorldPoint,eligible:(actor:NativePoolActor)=>boolean){
  const {pool}=this.factory,{controllers,player,chasers}=pool.lifecycle.players,shock=this.bindings.shock!;
  const seen=new Set<NativePoolActor>();
  for(const {actor:target} of nativeCapsuleContacts(pool.actors,source,position,position,100,133,0,0)){
   if(seen.has(target)||!target.model)continue;
   seen.add(target);
   if(!eligible(target))continue;
   if((target.flags&0x24)===4){
    const enemy=controllers.find(c=>c instanceof PlacedEnemyController&&c.actor===target);
    if(enemy instanceof PlacedEnemyController)enemy.offerChainShock(position,shock.enemyDamage);
   }else if(target.flags&1){
    if(target!==player&&!chasers.includes(target))throw Error('Native 0407C0 player-side shock owner unavailable');
    target.stageFlags|=8;
    target.hitSource=null;
    target.word(1368,shock.playerDamage);target.word(1370,9);target.bytes[1372]=1;
    target.model.position.forEach((value,index)=>target.float(40+4*index,value));
    target.word(38,target.u16(36));target.word(36,1);
   }
  }
 }
 async create(record:Uint8Array,chunk:number,taskCurrent:()=>boolean=()=>true){
  const actors=this.factory.pool.lifecycle;
  const {placement,tables}=this.bindings,current=()=>taskCurrent()&&this.bindings.current();
  let allocated:NativePoolActor|null=null;
  try{
   return await createNativePlacedCharacterAsync(record,chunk,{
    debug:false,
    resolveName:name=>tables.characterByName(name).id,
    debugFind:async()=>{throw Error('Native06BCF0 debug character unavailable');},
    create:async p=>{
     if(actors.placedCount>=17)return null;
     const {row,tuning,ai}=await this.prepareController(record,p.characterId);
     if(!current())throw Error('Native06BCF0 character creation cancelled');
     const actor=await this.factory.createCharacter(p.characterId,current,true);
     if(!actor)return null;
     allocated=actor;
     if(!current())throw Error('Native06BCF0 character creation cancelled');
     this.initialize(actor,row,tuning,p.position,p.heading,ai);
     return actor;
    },
    ...this.finalizePlacement(placement),
   });
  }catch(error){
   const actor=allocated as NativePoolActor|null;
   if(actor)this.discard(actor);
   throw error;
  }
 }
 /** AB030 can run during a live script sample. Prepare I/O before installing
  * a generator so its repeated allocations use the actual simulation clock. */
 async prepareGenerated(record:Uint8Array,chunk:number,preload:(id:number)=>Promise<void>){
  const {pool}=this.factory,{placement,tables}=this.bindings;
  const resolveName=(name:string)=>tables.characterByName(name).id;
  const request=decodeNativePlacedCharacter(record,resolveName);
  if(request.characterId<=0)return ()=>null;
  const controller=await this.prepareController(record,request.characterId);
  await preload(request.characterId);
  return ()=>{
   if(!this.bindings.current())throw Error('Native 08D5E0 character creation cancelled');
   if(pool.lifecycle.placedCount>=17)return null;
   let allocated:NativePoolActor|null=null;
   try{
    return createNativePlacedCharacter(record,chunk,{
     debug:false,resolveName,debugFind:()=>{throw Error('Native 08D5E0 debug character unavailable');},
     create:p=>{
      const actor=this.factory.createResidentCharacter(p.characterId);
      if(!actor)return null;
      allocated=actor;
      this.initialize(actor,controller.row,controller.tuning,p.position,p.heading,controller.ai);
      return actor;
     },...this.finalizePlacement(placement),
    });
   }catch(error){if(allocated)this.discard(allocated);throw error;}
  };
 }
 private async prepareController(record:Uint8Array,id:number){
  const row=Number(this.chars.getBigUint64(24,true))+72*id;
  if(id===81){
   if(!this.bindings.bigBang)throw Error('Native 01DBF0 Big Bang owner unavailable');
   const {resources}=this.factory.pool;
   const [tuning]=await Promise.all([this.enemyRow(id),
    ...NATIVE_BIG_BANG_MODELS.map(model=>resources.ensureEventModel(model)),
    ...NATIVE_BIG_BANG_EFFECTS.map(effect=>resources.effects.has(effect)?undefined:resources.effect(effect))]);
   return {row,tuning,ai:undefined};
  }
  const type=this.chars.getInt16(row+2,true),ordinary=nativeOrdinaryEnemy(type),scout=nativeScoutEnemy(type),grenade=nativeGrenadeEnemy(type),jump=type===NATIVE_JUMP_ENEMY_TYPE,shield=nativeShieldEnemy(type),rescue=nativeRescueKind(type)!==null;
  if(type===NATIVE_BOSS12_TYPE){
   const {boss12Flag,loadAi,grenadeEffects,projectileDrops}=this.bindings;
   if(!boss12Flag||!loadAi||!grenadeEffects||!projectileDrops)throw Error('Native 03F350 class 12 owners unavailable');
   const [tuning,ai]=await Promise.all([this.enemyRow(id),this.ai??=loadAi(),
    projectileDrops.prepare(NATIVE_BOSS12_MISSILE_DROPS.filter(drop=>drop>0)),this.bindings.prepareDrops?.(record,12)]);
   return {row,tuning,ai};
  }
  if(type===73){
   const {boss2,loadAi}=this.bindings;
   if(!boss2||!loadAi||!this.projectiles)throw Error('Native 03F350 class 9 owners unavailable');
   const [tuning,ai]=await Promise.all([this.enemyRow(id),this.ai??=loadAi(),this.prepareBoss2Assets(),this.bindings.prepareDrops?.(record,9)]);
   return {row,tuning,ai};
  }
  const rampage=type===NATIVE_RAMPAGE_ENEMY_TYPE,ball=nativeBallEnemy(type),flying=nativeFlyingEnemy(type),passiveNpc=nativePassiveNpc(type);
  if(!ordinary&&!scout&&!grenade&&!jump&&!shield&&!rescue&&!rampage&&!ball&&!flying&&!passiveNpc)throw new NativeUnsupportedEnemyController(id);
  if(grenade&&!this.bindings.surfaceGlobals)throw Error('Native00DB50 grenade surface owner unavailable');
  const [tuning,ai]=await Promise.all([this.enemyRow(id),this.bindings.loadAi&&(this.ai??=this.bindings.loadAi()),
   !rescue&&!passiveNpc&&this.bindings.prepareDrops?.(record,rampage?6:flying?7:ball?5:scout?1:grenade?2:jump?3:shield?4:0),
   ...(this.projectiles&&!passiveNpc?NATIVE_HAZARD_SPLASH_MODELS.map(model=>this.factory.pool.resources.ensureEventModel(model)):[]),
   grenade&&this.prepareGrenadeAssets(),!rescue&&!passiveNpc&&this.bindings.shock&&this.prepareShockAssets(jump||rampage),
   flying&&this.bindings.enemyEffect&&!this.factory.pool.resources.effects.has(NATIVE_ENEMY_GRENADE_EXPLOSION)&&this.factory.pool.resources.effect(NATIVE_ENEMY_GRENADE_EXPLOSION),
   ...(flying?NATIVE_FLYING_PROJECTILE_MODELS.map(model=>this.factory.pool.resources.ensureEventModel(model)):[]),
   flying&&this.factory.pool.resources.ensureEventModel(NATIVE_FLYING_APPROACH_MODEL),
   ...(flying&&this.bindings.enemyEffect?NATIVE_FLYING_PROJECTILE_EFFECTS.map(effect=>this.factory.pool.resources.effects.has(effect)?undefined:this.factory.pool.resources.effect(effect)):[]),
   ...(ball?NATIVE_BALL_PROJECTILE_MODELS.map(model=>this.factory.pool.resources.ensureEventModel(model)):[]),
   ball&&this.factory.pool.resources.ensureEventModel(NATIVE_BALL_FALL_MODEL),
   ball&&this.bindings.enemyEffect&&!this.factory.pool.resources.effects.has(NATIVE_BALL_FALL_EFFECT)&&this.factory.pool.resources.effect(NATIVE_BALL_FALL_EFFECT),
   ...(ball&&this.bindings.enemyEffect?NATIVE_BALL_PROJECTILE_EFFECTS.map(effect=>this.factory.pool.resources.effects.has(effect)?undefined:this.factory.pool.resources.effect(effect)):[]),
   ball&&this.bindings.prepareBallResidue?.(),
   jump&&this.factory.pool.resources.ensureEventModel(NATIVE_JUMP_ATTACK_MODEL),
   rampage&&this.factory.pool.resources.ensureEventModel(NATIVE_RAMPAGE_WAKE_MODEL),
   rampage&&this.factory.pool.resources.ensureEventModel(NATIVE_RAMPAGE_SWING_MODEL),
   rampage&&this.factory.pool.resources.ensureEventModel(NATIVE_RAMPAGE_CAPTURE_MODEL),
   rampage&&this.factory.pool.resources.ensureEventModel(NATIVE_ENEMY_NOTICE_MODEL),
   ...(shield||this.bindings.beginControl&&(ordinary||scout)?NATIVE_GUARD_ATTACK_MODELS.map(model=>this.factory.pool.resources.ensureEventModel(model)):[]),
   rescue&&this.factory.pool.resources.ensureEventModel(NATIVE_RESCUE_HEALTH_MODEL),
   rescue&&this.bindings.rescueImpact&&!this.factory.pool.resources.effects.has(NATIVE_RESCUE_HIT_EFFECT)&&this.factory.pool.resources.effect(NATIVE_RESCUE_HIT_EFFECT)]);
  return {row,tuning,ai};
 }
 private async prepareBoss2Assets(){
  const preparation=this.boss2Preparation??=(async()=>{
   await this.prepareBoss2Booster();
   const {resources}=this.factory.pool;
   for(const id of [NATIVE_BOSS2_ARMOUR_IMPACT_EFFECT,NATIVE_BOSS2_ARMOUR_TRANSITION_EFFECT,NATIVE_BOSS2_DEFEAT_EFFECT,
    NATIVE_BOSS2_DANCE_EFFECT,NATIVE_BOSS2_SCISSOR_EFFECT,NATIVE_BOSS2_RESCUE_EFFECT])
    if(!resources.effects.has(id))await resources.effect(id);
   await this.prepareBossMissiles();
   await this.prepareBossShells();
  })();
  try{await preparation;}finally{if(this.boss2Preparation===preparation)this.boss2Preparation=undefined;}
 }
 private async prepareGrenadeAssets(){
  const {resources}=this.factory.pool;
  const preparation=this.grenadePreparation??=Promise.all([
   ...NATIVE_ENEMY_GRENADE_MODELS.map(id=>resources.ensureEventModel(id)),
   resources.motions.has(NATIVE_ENEMY_GRENADE_MOTION)?undefined:resources.motion(NATIVE_ENEMY_GRENADE_MOTION),
   this.bindings.grenadeEffects&&!resources.effects.has(NATIVE_ENEMY_GRENADE_EXPLOSION)?resources.effect(NATIVE_ENEMY_GRENADE_EXPLOSION):undefined,
   ...NATIVE_GRENADE_DEATH_EFFECTS.map(id=>this.bindings.enemyEffect&&!resources.effects.has(id)?resources.effect(id):undefined),
  ]).then(()=>{});
  try{await preparation;}finally{if(this.grenadePreparation===preparation)this.grenadePreparation=undefined;}
 }
 private finalizePlacement(placement:NativeActorPlacement):Omit<NativeCharacterFactory,'debug'|'resolveName'|'debugFind'|'create'>{
  return {
   configure:(actor,mode,position)=>placement.place(actor as NativePoolActor,position,mode),
   modelReady:(actor,heading)=>placement.heading(actor as NativePoolActor,heading),
   bindPlacement:(actor,source)=>{(actor as NativePoolActor).eventPlacement=source;},
   enter:actor=>{
    // 048461-048476 retains the POST_ENM work pointer and clears work+272.
    if(actor.flags8&0x211f||actor.flags&0x100||!(actor.flags&0x804))
     throw Error('Native0482D0 enemy placement flags unavailable');
    (actor as NativePoolActor).workView.setBigUint64(272,0n,true);
    const controller=this.factory.pool.lifecycle.players.controllers.find(candidate=>candidate?.actor===actor);
    if(controller instanceof NativeBigBangController)controller.publishFight();
   },
  };
 }
 private async prepareShockAssets(variantEffect:boolean){
  const {resources}=this.factory.pool;
  await resources.ensureEventModel(NATIVE_CLASS_ZERO_SHOCK_MODEL);
  const effects=[...NATIVE_CLASS_ZERO_SHOCK_EFFECTS,NATIVE_SHOCK_FLOOR_EFFECT];
  if(variantEffect)effects.push(NATIVE_JUMP_CHAIN_EFFECT);
  for(const id of effects)if(!resources.effects.has(id))await resources.effect(id);
 }
}

/** 06C6BE tag is stored on the actor returned by the native EV factory. */
export function tagNativePlacedActor(actor:NativeWorldActor,eventId:number,group:number,id:number){
 if(!(actor instanceof NativePoolActor))throw Error('Native06C6BE pooled actor required');
 actor.word(56,eventId);
 actor.bytes[58]=group;
 actor.bytes[59]=id;
}
