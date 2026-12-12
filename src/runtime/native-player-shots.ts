import {NativePoolActor,type NativeActorModel,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import type {NativeBody,NativeBodySolver} from './native-body-solver.ts';
import type {NativeBpeRuntime,NativeEmitterHandle} from './native-bpe-runtime.ts';
import {NATIVE_PLAYER_STARTUP_BASE,type NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeGameState,NativeKotodamaReset} from './native-game-state.ts';
import {NATIVE_RESCUE_HIT_CUES,NATIVE_RESCUE_HIT_EFFECT,type NativePlacedEnemies} from './native-character-spawn.ts';
import {NATIVE_PLAYER_HIT_EFFECT} from './native-player-update.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';
import {nativeLength3} from './player-controller.ts';
import {nativeDegreesToRadians} from './native-camera.ts';
import type {NativeRandom} from './native-random.ts';
import {nativeControllerCameraActor} from './native-scene-lifecycle.ts';
import {applyNativeBigBangWeakPoint,NativeBigBangImpact,type NativeBigBangTuning} from './native-big-bang-combat.ts';

export const NATIVE_STANDARD_SHOT_EFFECTS=[10,11,12,85,21,13] as const;
const [flashId,trailId,impactId,weakId,defeatId,objectImpactId]=NATIVE_STANDARD_SHOT_EFFECTS;
export const NATIVE_STANDARD_OBJECT_HIT_CUE=102;
export const NATIVE_RAPID_SHOT_EFFECTS=[113,78,79,80,81,82,83,98] as const;
export const NATIVE_RAPID_SHOT_CUES=[86,95,103] as const;
const [rapidFlash,firstRapidTrail,,,,rapidEnemyImpact,rapidObjectImpact,rapidDefeat]=NATIVE_RAPID_SHOT_EFFECTS;
const [rapidFireCue,rapidEnemyCue,rapidObjectCue]=NATIVE_RAPID_SHOT_CUES;
/** 033510 / 0321E0 select these for the single weapon-2 round. */
export const NATIVE_SHOCK_SHOT_EFFECTS=[117,90,91,92,100] as const;
export const NATIVE_SHOCK_SHOT_CUES=[87,96,104] as const;
const [shockFlash,shockTrail,shockEnemyImpact,shockObjectImpact,shockDefeat]=NATIVE_SHOCK_SHOT_EFFECTS;
const [shockFireCue,shockEnemyCue,shockObjectCue]=NATIVE_SHOCK_SHOT_CUES;
const spreadTrails=[65,66,67,68] as const,alternateSpreadTrails=[166,167,168,169] as const;
const [spreadEnemyImpact,spreadObjectImpact,spreadDefeat]=[69,70,103] as const;
const [spreadFireCue,spreadEnemyCue,spreadObjectCue]=[88,97,105] as const;
export const NATIVE_SPREAD_SHOT_EFFECTS=[...spreadTrails,...alternateSpreadTrails,spreadEnemyImpact,spreadObjectImpact,spreadDefeat] as const;
export const NATIVE_SPREAD_SHOT_CUES=[spreadFireCue,spreadEnemyCue,spreadObjectCue] as const;
export const NATIVE_DANCE_SHOT_EFFECTS=[17,18,19] as const;
export const NATIVE_DANCE_SHOT_CUES=[89,98,106] as const;
const [danceTrail,danceEnemyImpact,danceObjectImpact]=NATIVE_DANCE_SHOT_EFFECTS;
const [danceFireCue,danceEnemyCue,danceObjectCue]=NATIVE_DANCE_SHOT_CUES;
export const NATIVE_CONTROL_SHOT_EFFECTS=[107,108,109,182] as const;
export const NATIVE_CONTROL_SHOT_CUES=[90,99,107] as const;
export const NATIVE_CONTROL_SHOT_MODEL=278;
const [controlTrail,controlEnemyImpact,controlObjectImpact,controlErase]=NATIVE_CONTROL_SHOT_EFFECTS;
const [controlFireCue,controlEnemyCue,controlObjectCue]=NATIVE_CONTROL_SHOT_CUES;
export const NATIVE_DETECT_SHOT_EFFECTS=[14,15,16] as const;
export const NATIVE_DETECT_SHOT_CUES=[91,100,108] as const;
const [detectTrail,detectRevealImpact,detectObjectImpact]=NATIVE_DETECT_SHOT_EFFECTS;
const [detectFireCue,detectRevealCue,detectObjectCue]=NATIVE_DETECT_SHOT_CUES;
const contactEffects=[
 [impactId,94,objectImpactId,NATIVE_STANDARD_OBJECT_HIT_CUE],
 [rapidEnemyImpact,rapidEnemyCue,rapidObjectImpact,rapidObjectCue],
 [shockEnemyImpact,shockEnemyCue,shockObjectImpact,shockObjectCue],
 [spreadEnemyImpact,spreadEnemyCue,spreadObjectImpact,spreadObjectCue],
 [danceEnemyImpact,danceEnemyCue,danceObjectImpact,danceObjectCue],
 [controlEnemyImpact,controlEnemyCue,controlObjectImpact,controlObjectCue],
 [detectRevealImpact,detectRevealCue,detectObjectImpact,detectObjectCue],
] as const;
const f=Math.fround;
const difference=(a:WorldPoint,b:WorldPoint)=>a.map((n,i)=>f(n-b[i])) as WorldPoint;
const cross=(a:WorldPoint,b:WorldPoint):WorldPoint=>[
 f(f(a[1]*b[2])-f(a[2]*b[1])),f(f(a[2]*b[0])-f(a[0]*b[2])),f(f(a[0]*b[1])-f(a[1]*b[0]))];
function normalized(direction:WorldPoint):WorldPoint{
 const distance=nativeLength3(direction);
 return distance<f(.000001)?[0,0,1]:direction.map(n=>f(n*f(1/distance))) as WorldPoint;
}
const registryBase=0x313d40;
const registryStride=144;
type ShotPose=Pick<NativeModelPose,'evaluate'|'bonePosition'>;
type Flight={actor:NativePoolActor;generation:number;trail?:NativeEmitterHandle;
 visual?:{actor:NativePoolActor;generation:number;pose:ShotPose}};
type HitOwners={game:NativeGameState;enemies:Pick<NativePlacedEnemies<unknown>,'offerStandardHit'>&
 Partial<Pick<NativePlacedEnemies<unknown>,'offerProjectileHit'>>};
type ShotContact={actor:NativePoolActor;impact:WorldPoint;region:number};

/** 033510/034690/0323E0. The registry borrows a BA520 actor and a BPE
 * emitter from their common pools. Stage bit 2 keeps the projectile body
 * out of the generic physics pass, as it advances in 0323E0's own substeps. */
export class NativePlayerShots<T>{
 private readonly slots:(Flight|undefined)[]=Array(96).fill(undefined);
 private liveCount=0;
 private readonly pool:NativeActorPool<T>;
 private readonly g:NativePlayerStartupGlobals;
 private readonly data:NativeKotodamaReset;
 private readonly effects:NativeBpeRuntime<T>;
 private readonly placement:NativeActorPlacement;
 private readonly playCue:(id:number)=>void;
 private readonly playPositionedCue?: (id:number,position:WorldPoint)=>void;
 private readonly setScriptFlag?: (flag:number)=>void;
 private readonly random?:NativeRandom;
 private readonly bigBangTuning?:NativeBigBangTuning;
 private readonly bigBangImpact=new NativeBigBangImpact();
 private readonly trailBone=new Float32Array(3);
 private trailChoices=[0,1,2];
 constructor(pool:NativeActorPool<T>,globals:NativePlayerStartupGlobals,data:NativeKotodamaReset,
  effects:NativeBpeRuntime<T>,placement:NativeActorPlacement,playCue:(id:number)=>void,playPositionedCue?: (id:number,position:WorldPoint)=>void,setScriptFlag?: (flag:number)=>void,random?:NativeRandom,bigBangTuning?:NativeBigBangTuning){
  this.pool=pool;this.g=globals;this.data=data;this.effects=effects;this.placement=placement;this.playCue=playCue;this.playPositionedCue=playPositionedCue;this.setScriptFlag=setScriptFlag;this.random=random;
  this.bigBangTuning=bigBangTuning;
 }
 get active(){return this.liveCount>0;}
 async prepare(){
  if(!this.pool.resources.models.has(NATIVE_CONTROL_SHOT_MODEL))await this.pool.resources.model(NATIVE_CONTROL_SHOT_MODEL);
  for(const id of [...NATIVE_STANDARD_SHOT_EFFECTS,...NATIVE_RAPID_SHOT_EFFECTS,...NATIVE_SHOCK_SHOT_EFFECTS,...NATIVE_SPREAD_SHOT_EFFECTS,...NATIVE_DANCE_SHOT_EFFECTS,...NATIVE_CONTROL_SHOT_EFFECTS,...NATIVE_DETECT_SHOT_EFFECTS,NATIVE_PLAYER_HIT_EFFECT]){
   if(!this.pool.resources.effects.has(id))await this.pool.resources.effect(id);
   this.effects.prepare(this.resource(id));
  }
 }
 private resource(id:number){
  const effect=this.pool.resources.effects.get(id);
  if(!effect)throw Error('Native 033510 missing prepared shot effect '+id);
  return effect;
 }
 validateEntry(selection:number){
  if(!Number.isInteger(selection)||selection<0||selection>6)throw Error('Native 033510 weapon branch unavailable: '+selection);
  for(let i=0;i<this.slots.length;i++){
   const address=registryBase+i*registryStride,flight=this.slots[i];
   if(this.g.readDword(address+4)||this.g.readDword(address)!==(flight?flight.actor.poolIndex+1:0))
    throw Error('Native 0345C0 untracked projectile registry entry');
  }
  if(selection===2){
   if(!this.playPositionedCue)throw Error('Native 033510 positioned sound owner unavailable');
   for(const id of NATIVE_SHOCK_SHOT_EFFECTS)this.resource(id);
  }else if(selection===1){
   if(!this.random||!this.playPositionedCue)throw Error('Native 0349D0 rapid-shot RNG or positioned sound unavailable');
   for(const id of NATIVE_RAPID_SHOT_EFFECTS)this.resource(id);
  }else if(selection===3){
   if(!this.playPositionedCue)throw Error('Native 033510 positioned sound owner unavailable');
   this.resource(flashId);
   for(const id of NATIVE_SPREAD_SHOT_EFFECTS)this.resource(id);
  }else if(selection===4){
   if(!this.playPositionedCue)throw Error('Native 033510 positioned dance sound owner unavailable');
   this.resource(flashId);
   for(const id of NATIVE_DANCE_SHOT_EFFECTS)this.resource(id);
  }else if(selection===5){
   if(!this.playPositionedCue||!this.pool.resources.models.has(NATIVE_CONTROL_SHOT_MODEL))
    throw Error('Native 033971 control-round visual or audio owner unavailable');
   this.resource(flashId);
   for(const id of NATIVE_CONTROL_SHOT_EFFECTS)this.resource(id);
  }else if(selection===6){
   if(!this.playPositionedCue)throw Error('Native 033510 positioned detect sound owner unavailable');
   this.resource(flashId);
   for(const id of NATIVE_DETECT_SHOT_EFFECTS)this.resource(id);
  }else{this.resource(flashId);this.resource(trailId);}
 }
 /** 0349D0 kind 5 shifts the origin around the aim axis while retaining its direction. */
 private rapidTrajectory(bone:WorldPoint){
  const g=this.g,range=g.readFloat(0x317374);
  const target=bone.map((_,i)=>f(g.readFloat(0x802cc4+4*i)+f(range*g.readFloat(0x802cf4+4*i)))) as WorldPoint;
  const direction=normalized(difference(target,bone));
  const perpendicular=cross(direction,[0,0,1]),radial=cross(direction,perpendicular);
  const angle=nativeDegreesToRadians(this.random!.float(-180,180));
  const cos=f(Math.cos(angle)),sin=f(Math.sin(angle));
  const muzzle=bone.map((n,i)=>f(f(n+f(f(radial[i]*f(.1))*cos))+f(f(perpendicular[i]*f(.1))*sin))) as WorldPoint;
  muzzle.forEach((n,i)=>g.float(0x317340+4*i,n));
  return {muzzle,direction};
 }
 /** 0349D0 variants 1–4 use signed world Z and two offsets from the same aim axis. */
 private spreadDirections(direction:WorldPoint){
  const half=f(this.g.readFloat(0x317368)*.5);
  return [-1,-1,1,1].map((sign,i)=>{
   const lateral=cross(direction,[0,0,sign]);
   const weight=f((i===0||i===3?half:f(half*f(1/3)))/90);
   return normalized(direction.map((component,axis)=>f(f(component*f(1-weight))+f(lateral[axis]*weight))) as WorldPoint);
  });
 }
 /** 0345C0 removes only weapon-5 rounds before a WCM shortcut. */
 clearWorldCameraShots(){
  for(const [index,shot] of this.slots.entries())if(shot&&this.owns(shot)&&shot.actor.u16(1370)===5){
   this.effects.start(this.resource(controlErase),[...shot.actor.model!.position]);
   this.release(index,shot);
  }
 }
 fire(weapon:NativePoolActor,powered:boolean,poses:ShotPose,clock:NativeWorldClock,visualOnly=false){
  const g=this.g,model=weapon.model,selection=weapon.i16(1370),rapid=selection===1,shock=selection===2;
  this.validateEntry(selection);
  if(selection!==0&&powered)throw Error('Native 0549A0 only weapon 0 carries standard power');
  if(visualOnly&&selection!==0)throw Error('Native 062D81 companion weapon branch unavailable: '+selection);
  if(!model||!this.pool.lifecycle.owns(weapon))throw Error('Native 033510 invalid weapon lease');
  if(g.readDword(0x7ebba0)&0x100000)throw Error('Native 06AFE0 preload-only effect invocation');
  const flash=this.resource(shock?shockFlash:rapid?rapidFlash:flashId);
  poses.evaluate(model,clock);
  const coordinates=new Float32Array(3);
  poses.bonePosition(model,2,coordinates,0);
  const flashPosition:WorldPoint=[coordinates[0],coordinates[1],coordinates[2]];
  if(!g.readByte(0x317360)){
   this.effects.start(flash,flashPosition,0);
   this.playCue(shock?shockFireCue:rapid?rapidFireCue:selection===3?spreadFireCue:selection===4?danceFireCue:selection===5?controlFireCue:selection===6?detectFireCue:84);
   return;
  }
  const flag=g.readWord(0x769df0,true);
  if(g.readByte(0x769df5)&&flag>0&&!(g.readByte(0x769df4)&(1<<weapon.i16(1370)))){
   if(!this.setScriptFlag)throw Error('Native A54F0 shot-triggered flag owner unavailable');
   this.setScriptFlag(flag);
  }
  const probe=g.aimingBody;
  if(!probe)throw Error('Native 033510 shared aim probe unavailable');
  const aimOrigin:WorldPoint=[g.readFloat(0x317340),g.readFloat(0x317344),g.readFloat(0x317348)];
  const aimTarget:WorldPoint=[g.readFloat(0x317350),g.readFloat(0x317354),g.readFloat(0x317358)];
  const speed=g.readFloat(0x317390+4*selection);
  const muzzleFlash=this.effects.start(flash,flashPosition,0);
  const rounds:number[]=[];
  try{
   const {muzzle,direction}=rapid?this.rapidTrajectory(flashPosition):{muzzle:aimOrigin,direction:normalized(difference(aimTarget,aimOrigin))};
   if(selection===3){
    const trails=g.readDword(0x7ebbc4)&4?alternateSpreadTrails:spreadTrails;
    for(const [i,spread] of this.spreadDirections(direction).entries())rounds.push(this.createRound(selection,false,muzzle,spread,speed,probe.halfX,poses,trails[i]));
    this.playPositionedCue!(spreadFireCue,aimOrigin);
   }else this.createRound(selection,powered,muzzle,direction,speed,probe.halfX,poses,undefined,visualOnly);
  }catch(error){
   for(const index of rounds){const shot=this.slots[index]!;shot.trail?.cancelBeforeUpdate();this.release(index,shot);}
   muzzleFlash?.cancelBeforeUpdate();throw error;
  }
 }
 private createRound(selection:number,powered:boolean,muzzle:WorldPoint,direction:WorldPoint,speed:number,probeRadius:number,pose:ShotPose,spreadTrail?:number,visualOnly=false){
  const g=this.g,shock=selection===2,rapid=selection===1;
  const index=this.slots.indexOf(undefined);
  if(index<0)throw Error('Native 033510 projectile registry exhausted');
  const actor=this.pool.allocate(256);
  if(!actor)throw Error('Native 033510 projectile actor unavailable');
  const {physics:body,model:round}=actor;
  if(!body||!round){this.pool.lifecycle.release(actor);throw Error('Native 033510 projectile body or model unavailable');}
  let trailEmitter:NativeEmitterHandle|undefined;
  let visual:NativePoolActor|null=null;
  try{
   const velocity=direction.map(n=>f(n*speed)) as WorldPoint;
   this.placement.place(actor,muzzle,1);
   body.flags|=0x8000;
   body.contactFlags|=0x8000;
   actor.stageFlags|=2;
   const scale=rapid?f(.8):selection!==0?1:f((powered?this.data.value(392):g.readDword(0x313cf0,true))*f(.01)),work=actor.workView;
   if(selection===0)[44,48,52,56].forEach(at=>body.float(at,f(body.f32(at)*scale)));
   velocity.forEach((n,i)=>work.setFloat32(8+4*i,n,true));
   // 0337D5–0337F1 initializes the sweep origin from the fired model.
   for(let i=0;i<3;i++)work.setFloat32(32+4*i,round.position[i],true);
   work.setFloat32(48,f(probeRadius*scale),true);
   work.setFloat32(52,1,true);work.setInt32(56,index,true);work.setUint8(60,Number(powered));
   actor.word(1370,selection);
   if(spreadTrail!==undefined)trailEmitter=this.effects.start(this.resource(spreadTrail),[...body.position],round.heading);
   else if(shock){
    trailEmitter=this.effects.start(this.resource(shockTrail),[...body.position],round.heading);
    this.playPositionedCue!(shockFireCue,[...round.position]);
   }else if(rapid){
    const variant=this.trailChoices[this.random!.inclusive(0,2)];
    trailEmitter=this.effects.start(this.resource(firstRapidTrail+variant),[...body.position],round.heading);
    this.playPositionedCue!(rapidFireCue,[...round.position]);
    this.trailChoices=[0,1,2,3].filter(value=>value!==variant);
   }else if(selection===4){
    // 03395A starts PTCL 17 with the body's size and the round's heading.
    trailEmitter=this.effects.start(this.resource(danceTrail),[...body.position],round.heading,body.f32(8));
    this.playPositionedCue!(danceFireCue,[...round.position]);
   }else if(selection===5){
    visual=this.pool.allocate(NATIVE_CONTROL_SHOT_MODEL,1);
    trailEmitter=this.effects.start(this.resource(controlTrail),[...body.position],round.heading,body.f32(8));
    this.playPositionedCue!(controlFireCue,[...round.position]);
   }else if(selection===6){
    trailEmitter=this.effects.start(this.resource(detectTrail),[...body.position],0);
    this.playPositionedCue!(detectFireCue,[...round.position]);
   }else{
    const size=f((powered?this.data.value(388):g.readDword(0x313cf0,true))*f(.01));
    trailEmitter=this.effects.start(this.resource(trailId),[...body.position],round.heading,size);
    this.playCue(powered?85:84);
   }
   // 033B66 releases the body for the chaser's third argument to 033510.
   if(visualOnly){this.pool.releaseBody(body);body.actor=null;actor.physics=null;}
   const shot:Flight={actor,generation:actor.allocationGeneration,trail:trailEmitter,
    visual:visual?{actor:visual,generation:visual.allocationGeneration,pose}:undefined};
   this.slots[index]=shot;this.liveCount++;
   g.dword(registryBase+index*registryStride,actor.poolIndex+1);
   actor.update=(_,sample)=>this.advance(index,shot,sample);
   return index;
  }catch(error){
   trailEmitter?.cancelBeforeUpdate();
   if(visual)this.pool.lifecycle.release(visual);
   this.pool.lifecycle.release(actor);
   throw error;
  }
 }
 private owns(shot:Flight){return shot.generation===shot.actor.allocationGeneration&&this.pool.lifecycle.owns(shot.actor);}
 private release(index:number,shot:Flight){
  const visual=shot.visual;
  if(visual&&visual.actor.allocationGeneration===visual.generation&&this.pool.lifecycle.owns(visual.actor))
   this.pool.lifecycle.release(visual.actor);
  if(this.owns(shot))this.pool.lifecycle.release(shot.actor);
  shot.trail?.stop();this.slots[index]=undefined;this.liveCount--;
  const address=registryBase+index*registryStride;
  const start=address+8-NATIVE_PLAYER_STARTUP_BASE;
  new Uint8Array(this.g.external.buffer,this.g.external.byteOffset+start,128).fill(0);
  this.g.dword(address,0);this.g.dword(address+136,-1);
 }
 clear(){for(const [index,shot]of this.slots.entries())if(shot)this.release(index,shot);this.bigBangImpact.clear();}
 advanceRadialEffects(amount:number,pose:NativeModelPose,clock:NativeWorldClock){this.bigBangImpact.advance(amount,pose,clock);}
 radialSurface(model:NativeActorModel){return this.bigBangImpact.forModel(model);}
 startBigBangWeakPointSurface(actor:NativePoolActor){this.bigBangImpact.start(actor);}
 startBigBangRetreatSurface(actor:NativePoolActor){this.bigBangImpact.startRetreat(actor);}
 startBoss2ArmourSurface(actor:NativePoolActor){this.bigBangImpact.startBoss2Armour(actor);}
 startBigBangArmSurface(actor:NativePoolActor){this.bigBangImpact.startArm(actor);}
 clearBigBangArmSurface(actor:NativePoolActor){this.bigBangImpact.clearArm(actor);}
 /** 0321E0/032140: bias the impact particle .3 toward the camera. */
 private spawnImpact(effect:number,origin:readonly [number,number,number],bias=.3){
  const toward:WorldPoint=origin.map((n,i)=>f(this.g.readFloat(0x802cc4+4*i)-n)) as WorldPoint;
  const distance=nativeLength3(toward);
  const position=origin.map((n,i)=>f(n+(distance?f(f(toward[i]/distance)*f(bias)):0))) as WorldPoint;
  this.effects.start(this.resource(effect),position,0);
 }
 rescueImpact(origin:readonly [number,number,number]){
  if(!this.playPositionedCue)throw Error('Native041E40 rescue hit sound unavailable');
  this.spawnImpact(NATIVE_RESCUE_HIT_EFFECT,origin,.5);
  this.playPositionedCue(NATIVE_RESCUE_HIT_CUES[0],[...origin]);
 }
 private contactImpact(origin:readonly [number,number,number],selection:number,damaging:boolean,bias=.3){
  if(!this.playPositionedCue)throw Error('Native 0321E0 positional sound owner unavailable');
  const [hitEffect,hitCue,guardEffect,guardCue]=contactEffects[selection];
  this.spawnImpact(damaging?hitEffect:guardEffect,origin,bias);
  this.playPositionedCue(damaging?hitCue:guardCue,[...origin]);
 }
 /** 017C10 examines the full contact sample before the generic enemy pass.
  * The head and weapon guard. Body region 1 and the glasses can expose a
  * weapon-specific weak point owned by the multipart boss. */
 private armouredBossContact(contacts:readonly ShotContact[],selection:number,game:NativeGameState){
  let last:ShotContact|undefined,weakPoint=false;
  for(const contact of contacts){
   const id=contact.actor.id;
   if(id!==118&&id!==119&&id!==121&&id!==122)continue;
   last=contact;
   if(id===121||(id===118&&contact.region===1))weakPoint=true;
  }
  if(!last)return false;
  if(!this.playPositionedCue)throw Error('Native 017C10 boss impact sound owner unavailable');
  let damaged=false;
  if(weakPoint&&selection<=3){
   const actors=this.pool.lifecycle,boss=nativeControllerCameraActor(actors.players);
   if(!(boss instanceof NativePoolActor)||boss.id!==118||!actors.owns(boss)||!this.bigBangTuning)
    throw Error('Native 017C10 multipart boss weak point owner unavailable');
   damaged=applyNativeBigBangWeakPoint(boss,selection,this.data.damage(game,selection),this.bigBangTuning,this.setScriptFlag);
   if(damaged)this.bigBangImpact.start(boss);
  }
  this.contactImpact(last.impact,selection,damaged,.5);
  return true;
 }
 /** 02FE60 first positions both the particle and sound one unit toward the
  * camera. 0321E0 then applies the ordinary particle-only bias. */
 enemyProjectileImpact(origin:WorldPoint,selection:number,damaging:boolean,bias=1){
  const toward:WorldPoint=origin.map((n,i)=>f(this.g.readFloat(0x802cc4+4*i)-n)) as WorldPoint;
  const direction=normalized(toward);
  const position=origin.map((n,i)=>f(n+f(direction[i]*f(bias)))) as WorldPoint;
  this.contactImpact(position,contactEffects[selection]?selection:0,damaging);
 }
 enemyImpact(origin:readonly [number,number,number],selection=0,damaging=true){
  if(selection===7){this.spawnImpact(NATIVE_PLAYER_HIT_EFFECT,origin,.5);return;}
  // The enemy reaction path owns its standard non-positional cue.
  if(damaging&&(selection===0||selection>=6||selection<0)){
   this.spawnImpact(impactId,origin);
   this.playCue(94);
   return;
  }
  this.contactImpact(origin,contactEffects[selection]?selection:0,damaging);
 }
 private publishObjectHit(target:NativePoolActor,selection:number,damage:number,sourcePosition?:WorldPoint){
  target.stageFlags|=8;
  target.word(1368,damage);
  target.word(1370,selection);
  target.hitSource=null;
  if(sourcePosition)for(let i=0;i<3;i++)target.float(40+4*i,sourcePosition[i]);
  target.word(38,target.u16(36));
  target.word(36,1);
 }
 /** 03DC30 uses the contact origin directly for the weak-point particle. */
 weakImpact(origin:readonly [number,number,number]){this.effects.start(this.resource(weakId),[...origin],0);}
 /** 026320 selects the death effect by enemy class and attack kind. */
 defeatImpact(origin:readonly [number,number,number],selection=0){this.effects.start(this.resource(selection===3?spreadDefeat:selection===2?shockDefeat:selection===1?rapidDefeat:defeatId),[...origin],0);}
 private advance(index:number,shot:Flight,clock:NativeWorldClock){
  if(!this.owns(shot))throw Error('Native 034690 stale projectile callback');
  const {actor}=shot,work=actor.workView,distance=work.getFloat32(44,true);
  if(distance>=this.g.readFloat(0x317370+4*actor.u16(1370))){this.release(index,shot);return;}
  if(distance>=100&&shot.trail){shot.trail.stop();shot.trail=undefined;}
  const delta:WorldPoint=[0,1,2].map(i=>f(work.getFloat32(8+4*i,true)*clock.normalizedDelta)) as WorldPoint;
  const pending=actor.physics?.pendingMovement??actor.model!.position;
  for(let i=0;i<3;i++)pending[i]=f(pending[i]+delta[i]);
  work.setFloat32(44,f(distance+nativeLength3(actor.physics?[...pending]:delta)),true);
 }
 collide(solver:NativeBodySolver,bodies:readonly NativeBody[],clock:NativeWorldClock,owners?:HitOwners){
  const profile=this.g.readDword(0x313d20);
  if(profile>1)throw Error('Native 0323E0 projectile sample profile unavailable');
  const substeps=profile===0?4:8;
  for(const [index,shot] of this.slots.entries()){
   if(!shot)continue;
   if(!this.owns(shot))throw Error('Native 0323E0 stale projectile registry entry');
   const {actor}=shot,{physics:body,model}=actor;
   if(!model)throw Error('Native 0323E0 projectile model unavailable');
   if(body){
    const delta=body.pendingMovement.map(n=>f(n/substeps));
    const work=actor.workView,radius=work.getFloat32(48,true);
    for(let i=0;i<substeps;i++){
     // 032523/032585 sweep the work coordinates even when FB350 adjusts the body.
     const from:WorldPoint=[work.getFloat32(32,true),work.getFloat32(36,true),work.getFloat32(40,true)];
     const to=from.map((n,j)=>f(n+delta[j])) as WorldPoint;
     for(let j=0;j<3;j++)body.pendingMovement[j]=delta[j];
     solver.advance(body,bodies,clock);
     for(let j=0;j<3;j++)model.position[j]=body.position[j];
     const contacts=[...nativeCapsuleContacts(this.pool.actors,actor,from,to,radius,0x1400,0,0x31)];
     if(contacts.length){
      if(!owners)throw Error('Native 0323E0 projectile hit owner unavailable');
      const selection=actor.u16(1370),powered=selection===0&&!!work.getUint8(60);
      let damage=powered?this.data.value(396):this.data.damage(owners.game,selection);
      if(selection===4)damage=30*Math.trunc(damage/10); // 032605–032624 converts Dance to its native duration units.
      const bossContact=this.armouredBossContact(contacts,selection,owners.game);
      if(bossContact&&selection===3&&actor.id===256)body.contactFlags|=4;
      for(const {actor:target} of contacts){
       if(!(target.flags&0x400)&&(target.flags&0x4000)){
        if(!owners.enemies.offerProjectileHit)throw Error('Native 02DEA0 enemy projectile owner unavailable');
        continue;
       }
       const audible=!!(target.flags&0x400)||(target.flags&0x800?!(target.stageFlags&1):!(target.flags&4));
       if(audible&&!this.playPositionedCue)
        throw Error('Native 0321E0 positional sound owner unavailable');
      }
      let accepted=false;
      if(!bossContact)for(const {actor:target,region} of contacts){
       if(target.flags&4&&!(target.stageFlags&1)&&owners.enemies.offerStandardHit(target,[...model.position],from,region,damage,powered,selection))accepted=true;
      }
      // 03FC20 records one accepted contact list for weapon kinds 0–3 only.
      if(accepted&&selection<=3)this.g.dword(0x3173d4,this.g.readDword(0x3173d4)+1);
      const visited=new Set<NativePoolActor>();
      for(const {actor:target,impact} of contacts){
       if(visited.has(target))continue;
       if(visited.size<16)visited.add(target);
       // 032722 handles these targets before the ordinary enemy flag check.
       if(target.flags&0x400){
        const damaging=selection<=3;
        this.contactImpact(impact,selection,damaging);
        if(damaging)this.publishObjectHit(target,selection,damage);
        continue;
       }
       if(target.flags&0x4000){
        owners.enemies.offerProjectileHit!(target,selection);
        continue;
       }
       if(target.flags&0x800){
        if(target.stageFlags&1)continue;
        const damaging=selection<5;
        this.contactImpact(impact,selection,damaging);
        if(damaging)this.publishObjectHit(target,selection,0,from);
        continue;
       }
       if(target.flags&4)continue;
       // 032865–032904: non-enemy impacts still draw on an immune target.
       const receptive=!(target.stageFlags&1),reveal=receptive&&selection===6;
       this.contactImpact(impact,selection,reveal,reveal&&(target.flags8&2) ? .5 : .3);
       if(receptive)this.publishObjectHit(target,selection,damage);
      }
      if(selection!==3){this.release(index,shot);break;}
     }
     if(body.contactFlags&0x7c){
      this.pool.releaseBody(body);body.actor=null;actor.physics=null;
      for(let j=0;j<3;j++)model.position[j]=from[j];
      break;
     }
     for(let j=0;j<3;j++)work.setFloat32(32+4*j,to[j],true);
    }
   }
   if(this.slots[index]===shot)this.moveVisual(shot,clock);
  }
 }
 /** 0329E9 aligns the bodyless visual to the camera and anchors the trail at its bone 1. */
 private moveVisual(shot:Flight,clock:NativeWorldClock){
  const position:WorldPoint=[...shot.actor.model!.position],visual=shot.visual;
  if(visual&&visual.actor.allocationGeneration===visual.generation&&this.pool.lifecycle.owns(visual.actor)){
   const model=visual.actor.model!;
   for(let i=0;i<3;i++)model.position[i]=position[i];
   model.heading=this.g.readFloat(0x802cdc);
   model.float(128,this.g.readFloat(0x802ce0));
   model.placementRevision++;
   if(!shot.trail)return;
   visual.pose.evaluate(model,clock);
   visual.pose.bonePosition(model,1,this.trailBone,0);
   for(let i=0;i<3;i++)position[i]=this.trailBone[i];
  }
  shot.trail?.move(position);
 }
}
