import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import {dispatchNativeAiAction,type NativeAiQueueState} from './native-enemy-ai.ts';
import {NATIVE_DANCE_ACTION_SEQUENCE,nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiSequenceState} from './native-ai-sequence.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {nativeBearing,nativeTurn} from './player-controller.ts';

export const NATIVE_BOSS2_BOOSTER_MODEL=268;
export const NATIVE_BOSS2_BOOSTER_EFFECT=75;
export const NATIVE_BOSS2_ARMOUR_IMPACT_EFFECT=74;
export const NATIVE_BOSS2_ARMOUR_TRANSITION_EFFECT=55;
export const NATIVE_BOSS2_DEFEAT_EFFECT=29;
export const NATIVE_BOSS2_DANCE_EFFECT=54;
export const NATIVE_BOSS2_DANCE_CUE=50010;
export const NATIVE_BOSS2_SCISSOR_EFFECT=122;
export const NATIVE_BOSS2_RESCUE_EFFECT=43;
export const NATIVE_BOSS2_RESCUE_CUE=289;
export const NATIVE_BOSS2_BOOSTER_CUES=[335,336] as const;
export const NATIVE_BOSS2_ACTION_CUES=[302,338,340,344,345,347,355,356,357,358] as const;

const f=Math.fround;
const clipProgram=(semantic:number)=>Int32Array.of(28,semantic,0,0,11,0,75);
// Steam 2E19C0: programs for flight, launchers and armour reactions.
const flightPrograms=new Map<number,Int32Array>([
 [119,clipProgram(128)],[120,Int32Array.of(28,130,0,0,11,0,24,344,75)],
 [121,Int32Array.of(19,28,129,0,1,11,0,8,30,75)],
 [122,Int32Array.of(19,28,129,0,0,11,0,28,129,0,0,11,0,75)],
 [124,clipProgram(119)],[125,clipProgram(120)],[126,clipProgram(131)],[127,clipProgram(132)],
 [128,Int32Array.of(19,29,164,0,0,11,0,75)],
 [129,clipProgram(17)],[130,clipProgram(23)],[131,Int32Array.of(8,8,28,28,0,0,11,0,75)],[132,clipProgram(32)],
 [133,Int32Array.of(28,156,0,1,8,120,75)],
 [134,clipProgram(134)],[135,clipProgram(135)],[136,clipProgram(136)],[137,clipProgram(137)],[138,clipProgram(165)],
 [20,NATIVE_DANCE_ACTION_SEQUENCE],[32,clipProgram(52)],[64,Int32Array.of(29,51,0,0,11,0,75)],
 [176,Int32Array.of(73,NATIVE_BOSS2_RESCUE_CUE,29,49,0,1,8,1,59,NATIVE_BOSS2_RESCUE_EFFECT,0,66,9,0,74,75)],
 [139,clipProgram(138)],[140,clipProgram(139)],[141,clipProgram(140)],
 [143,clipProgram(125)],
]);
const launcherCommands=new Map<number,number>([[53,-1],[54,340],[86,-1],[87,-1],[88,345],[89,-1],[90,347],[91,-1]]);
const shellDialogue=[1480,1481,1498],sweepDialogue=[1486,1487,1489];
const actionDialogue=new Map([
 [13,shellDialogue],[15,shellDialogue],[14,sweepDialogue],[97,sweepDialogue],[58,[1482,1500]]
]);
type FlightMove={point:WorldPoint;speed:number;blend:number};
type OrbitBase={center:WorldPoint;radius:number;speed:number;correction:number};
type FlightOrbit=OrbitBase&({kind:'target';target:NativePoolActor;generation:number;avoidance:number}
 |{kind:'sweep';angle:number;turn:number;blend:number});
type FlightManeuver={kind:'rise';point:WorldPoint;velocity:number}
 |{kind:'dive';direction:WorldPoint;start:WorldPoint;span:number;height:number;endZ:number;speed:number;blend:number;braking:boolean};
export type NativeBossDanceEffect={move:(clock:NativeWorldClock)=>void;stop:()=>void};
type RetainedCue={stop():void};
type RescuePresentation={
 retainCue(id:number,position:()=>WorldPoint):RetainedCue|undefined;
 point(bone:number):WorldPoint;
 emit(id:number,point:WorldPoint,heading:number):NativeEmitterHandle|undefined;
};
type FlightAction={sequence:NativeAiSequenceState;move?:FlightMove;orbit?:FlightOrbit;maneuver?:FlightManeuver;dance?:NativeBossDanceEffect;cue?:RetainedCue;effect?:{handle:NativeEmitterHandle;bone:number};deathBurstTicks?:number;faceTarget:boolean;heading:number};
export type NativeBossFlightArena={center:WorldPoint;camera:WorldPoint;target?:NativePoolActor;
 randomInclusive?:(minimum:number,maximum:number)=>number};

function flightDistance(x:number,y:number,z:number){return f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));}
function flightUnit(x:number,y:number,z:number,length:number):WorldPoint{
 if(length<f(.000001))return [0,0,1];
 const inv=f(1/length);
 return [f(x*inv),f(y*inv),f(z*inv)];
}
function arenaRadius(actor:NativePoolActor,center:WorldPoint){
 const placement=actor.eventPlacement;
 if(!placement||placement.byteLength<108)throw Error('Native 0094BF boss arena record unavailable');
 const record=new DataView(placement.buffer,placement.byteOffset,placement.byteLength);
 const radius=flightDistance(f(record.getFloat32(100,true)-center[0]),f(record.getFloat32(104,true)-center[1]),0);
 if(!Number.isFinite(radius))throw Error('Native 0094BF boss arena radius invalid');
 return radius;
}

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
 postPrimaryDamage?:(damage:number)=>void;
 finishScissorAttack?:(damage:number)=>void;
 finishDefeat?:()=>void;
};
const exposed=(action:number)=>action===39||action===83;
const blocksExposure=(action:number)=>action===23||action===25||action===26||action===37||exposed(action);
type BossHit={priority:number;selection:number;damage:number;origin:WorldPoint;rescueDuration?:number};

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
 private pendingHit:BossHit|null=null;
 private hitEffectCooldown=0;
 private armour:number;
 private guard:number;
 private separationRadius=f(3.3); // 009909.
 private cameraZ?:number;
 private booster?:BossBooster;
 private boostEmitter?:NativeEmitterHandle;
 private flight?:FlightAction;
 private orbitBlend=0;
 private dialoguePending=false;
 private readonly dialogueConsumed=new Set<number>();
 private shellVolleys=0;
 constructor(actor:NativePoolActor,tuning:DataView,queue:BossActionQueue){
  this.actor=actor;this.queue=queue;this.generation=actor.allocationGeneration;this.gravity=actor.physics?.gravity;
  this.firstArmour=tuning.getInt16(0xd2,true);this.secondArmour=tuning.getInt16(0xd4,true);
  this.armour=this.firstArmour;this.guard=2*this.firstArmour;
 }
 get armourHealth(){return this.armour;}
 get guardHealth(){return this.guard;}
 get exposureTicks(){return this.reactionTicks;}
 get actionPending(){return this.flight!==undefined;}
 get playerSeparationRadius(){return this.separationRadius;}
 /** 041C00 publishes a sampled XY with the height from the current action's entry. */
 cameraFocus():WorldPoint|undefined{
  const model=this.actor.model;
  if(model&&this.cameraZ!==undefined)return [model.position[0],model.position[1],this.cameraZ];
 }

 /** 009F10 starts the action selected by the existing queue. Motion and
  * movement keep their native completion conditions on the same actor. */
 startFlightAction(command:number,argument:number,secondPhase:boolean,variables:Int16Array,
  options:{activeMissiles:()=>number;arena?:NativeBossFlightArena;startDance?:()=>NativeBossDanceEffect}){
  const {actor}=this,model=actor.model,body=actor.physics,work=actor.workView;
  this.reflectionReceiver(actor);
  if(!model||!body||!model.channels[0]||this.gravity===undefined||!this.booster?.current())throw Error('Native 009F10 flight actor owner unavailable');
  if(this.flight)throw Error('Native 009F10 flight action still running');
  let program:number|undefined,move:FlightMove|undefined,orbit:FlightOrbit|undefined,maneuver:FlightManeuver|undefined,sound=-1,boost=0;
  let dance:NativeBossDanceEffect|undefined;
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
   case 80:case 98:{
    const {arena}=options;
    if(!arena||!Number.isFinite(argument))throw Error('Native 029160 boss orbit origin or argument unavailable');
    const {center}=arena,radius=arenaRadius(actor,center);
    const correction=f(argument/f(1000));
    if(command===80){
     const {target}=arena,avoidance=work.getFloat32(196,true);
     const speed=f(Math.trunc(f(work.getFloat32(52,true)*(secondPhase?1:1.5)))*f(.01));
     if(!target?.model||!Number.isFinite(speed)||speed<0||!(avoidance>0&&Number.isFinite(avoidance)))
      throw Error('Native 029160 boss tracking orbit input unavailable');
     orbit={kind:'target',center,radius,speed,correction:correction||1,target,generation:target.allocationGeneration,avoidance};
     program=121;
    }else{
     if(!arena.randomInclusive)throw Error('Native 028F20 boss orbit random owner unavailable');
     const speed=f(secondPhase?.25:.45),direction=arena.randomInclusive(0,1)?1:-1;
     orbit={kind:'sweep',center,radius,speed,correction,angle:nativeBearing(center,[...model.position]),
      turn:f(f(speed*f(.08))*direction),blend:0};
     program=122;
    }
    boost=1;
    break;
   }
   case 58:case 100:{
    if(command===58&&!this.aiState.ascentActive)break;
    const {arena}=options,focus=arena?.target?.model?.position;
    if(!arena||!focus)throw Error('Native 009F10 boss flank and target unavailable');
    const [x,y,z]=model.position,[tx,ty,tz]=focus,[cx,cy]=arena.center;
    const dx=f(tx-x),dy=f(ty-y),distance=flightDistance(dx,dy,0);
    const remaining=f(arenaRadius(actor,arena.center)-flightDistance(f(tx-cx),f(ty-cy),0));
    if(command===100){
     if(distance<4&&remaining<1){
      this.setActionCamera(command,z);
      actor.stageFlags&=~1;body.flags&=~1;body.gravity=this.gravity;return;
     }
     maneuver={kind:'rise',point:[x,y,f(z+f(5.5))],velocity:f(.04)};
     program=128;sound=338;
    }else{
     const [ux,uy]=flightUnit(dx,dy,0,distance);
     const vx=f(f(tx+f(ux*remaining))-x),vy=f(f(ty+f(uy*remaining))-y),vz=f(tz-z);
     const height=f(Math.abs(vz));
     if(!(height>0))throw Error('Native 029C90 boss dive height unavailable');
     maneuver={kind:'dive',direction:flightUnit(vx,vy,vz,flightDistance(vx,vy,vz)),start:[x,y,z],
      span:flightDistance(vx,vy,0),height,endZ:tz,speed:f(.25),blend:0,braking:false};
     program=133;
    }
    boost=1;
    break;
   }
   case 101:if(this.aiState.ascentActive){this.aiState.ascentActive=false;boost=1;}break;
   case 11:program=129;break;
   case 12:if(options.activeMissiles()<3){program=130;boost=-1;}break;
   case 13:case 15:program=131;boost=-1;break;
   case 14:case 97:program=132;boost=-1;break;
   case 23:{
    // 039AC0 → 029500 uses recoil selector zero for the reflected-hit path.
    if(argument){
     if(!this.queue.postPrimaryDamage)throw Error('Native 029500 primary HP owner unavailable');
     this.queue.postPrimaryDamage(argument);
    }
    program=32;
    break;
   }
   case 25:case 26:case 39:case 83:{
    const expected=command===25?139:command===26?141:140;
    if(argument!==expected)throw Error('Native 009F10 invalid armour action program '+argument);
    const face=actor.attachments[0];
    if(face)face.stageFlags=command===26?face.stageFlags|1:face.stageFlags&~1;
    program=argument;boost=-1;
    if(command===25)sound=356;
    if(command===26)sound=357;
    break;
   }
   case 37:program=32;boost=-1;break;
   case 49:
    variables[0]=Math.trunc(f(f(argument*1.5)+90));
    program=176;boost=-1;
    break;
   case 67:program=64;break;
   case 27:
    if(!options.startDance)throw Error('Native 0295F0 class 9 Dance effect owner unavailable');
    dance=options.startDance();
    variables[0]=argument+150;
    this.armour=work.getInt16(190,true)===27?0:500;
    program=20;boost=-1;
    break;
   case 28:
    if(argument!==1)throw Error('Native 0298C0 unsupported class 9 death program '+argument);
    program=143;boost=-1;sound=302;
    break;
   case 29:
    if(!this.queue.finishDefeat)throw Error('Native 039AC0 class 9 defeat owner unavailable');
    this.queue.finishDefeat();
    break;
   default:{
    const cue=launcherCommands.get(command);
    if(cue===undefined||!(argument>=124&&argument<=127||argument>=134&&argument<=137))
     throw Error(`Native 009F10 boss flight command ${command}/${argument} unavailable`);
    sound=cue;program=argument;
   }
  }
  const words=program===undefined?null:flightPrograms.get(program);
  if(words===undefined)throw Error('Native 02A300 class 9 action program unavailable');
  this.setActionCamera(command,model.position[2]);
  actor.stageFlags&=~1;body.flags&=~1;body.gravity=this.gravity;work.setInt16(190,command,true);
  this.dialoguePending=true;
  if(command===13||command===15)this.shellVolleys++;
  if(orbit?.kind==='sweep'||maneuver){body.flags|=1;}
  if(maneuver?.kind==='rise'){
   body.contactFlags=0;this.aiState.ascentActive=true;
  }else if(maneuver?.kind==='dive'){
   body.gravity=f(body.gravity*f(.5));this.aiState.actionTicks=1;
  }
  if(words)this.flight={sequence:{words,pc:0,lastOpcode:0,delay:0,initialDelay:0,timers:new Float32Array(8),timerIndex:0,
   variables,propagateMotion:false},move,orbit,maneuver,dance,deathBurstTicks:command===28?48:undefined,
   faceTarget:false,heading:work.getFloat32(176,true)};
  if(sound>=0)this.booster.sound(sound,[...model.position]);
  if(boost===1)this.startBooster(actor);
  if(boost===-1)this.stopBooster();
 }

 /** 008360 consumes the 009FBB signal once, after the common action update. */
 publishDialogue(alternateArmour:boolean,dialogueWork:number,randomInclusive:(minimum:number,maximum:number)=>number,
  flag:(id:number,value:1)=>void){
  if(!this.dialoguePending)return;
  this.dialoguePending=false;
  const action=this.actor.workView.getUint16(190,true);
  const once=(id:number)=>{
   if(this.dialogueConsumed.has(id))return false;
   flag(id,1);this.dialogueConsumed.add(id);return true;
  };
  if(!alternateArmour&&once(1491))return;
  if(action===25){
   if(!alternateArmour&&once(1488))return;
   if(once(1493))return;
  }
  if(this.shellVolleys>=2&&once(1492))return;
  if(dialogueWork)return;
  if(action===11)flag(1483,1);
  else if(action===25)flag(1494+randomInclusive(0,3),1);
  else{
   const group=actionDialogue.get(action);
   if(group&&!once(group[0]))flag(group[randomInclusive(0,group.length-1)],1);
   // Action 12 reads +154C. The Steam constructor and 009320 leave it untouched.
  }
 }
 /** 009FC2/009FE0 establish the defaults. Actions 25–27/39/83 use the low view. */
 private setActionCamera(command:number,z:number){
  const low=command===25||command===26||command===27||command===39||command===83;
  this.separationRadius=low?f(3.7):f(2.9);
  this.cameraZ=f(z+(low?-.5:1));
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
 advanceFlightAction(clock:NativeWorldClock,motion:NativeModelMotion,deathBurst?:()=>void,rescue?:RescuePresentation){
  const task=this.flight;
  if(!task)return true;
  const {actor}=this,model=actor.model,body=actor.physics,channel=model?.channels[0];
  this.reflectionReceiver(actor);
  if(!model||!body||!channel)throw Error('Native 0270D0 flight actor released');
  if(task.effect){
   if(!rescue)throw Error('Native 02AA70 class 9 effect pose owner unavailable');
   task.effect.handle.move(rescue.point(task.effect.bone));
  }
  if(task.deathBurstTicks!==undefined){
   if(task.deathBurstTicks<=0){
    if(!deathBurst)throw Error('Native 026530 class 9 death effect owner unavailable');
    task.deathBurstTicks=32;deathBurst();
   }else task.deathBurstTicks--;
  }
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
   retainCue:id=>{
    if(!rescue)throw Error('Native 02BFE0 class 9 retained cue owner unavailable');
    task.cue?.stop();task.cue=rescue.retainCue(id,()=>[...model.position]);
   },
   stopRetainedCue:()=>{task.cue?.stop();task.cue=undefined;},
   startEffect:(id,slot,bone)=>{
    if(!rescue||slot!==0)throw Error('Native 02BAD0 class 9 effect owner unavailable');
    const handle=rescue.emit(id,rescue.point(bone),model.heading);
    if(handle)task.effect={handle,bone};
   },
  },delta);
  if(task.dance&&!finished)task.dance.move(clock);
  if(task.maneuver){
   if(!this.advanceManeuver(task,delta,finished))return false;
   this.flight=undefined;
   return true;
  }
  if(task.orbit&&(!finished||task.orbit.kind==='target'))this.advanceOrbit(task.orbit,delta,model.position,body.position);
  if(!finished&&(!task.move||this.advanceFlightMove(task.move,delta)))return false;
  this.clearFlightAction();
  return true;
 }

 /** 026EB0 samples the vertical impulse; 027060 runs the dive then brakes
  * while the landing program completes. Both update the canonical body. */
 private advanceManeuver(task:FlightAction,delta:number,finished:boolean){
  const {model,physics:body}=this.actor;
  const position=model!.position,flight=task.maneuver!;
  if(flight.kind==='rise'){
   const [x,y,z]=position,[gx,gy,gz]=flight.point;
   const remaining=flightDistance(f(x-gx),f(y-gy),f(z-gz));
   if(remaining<f(10*f(.1)))flight.velocity=f(flight.velocity*f(.95));
   if(remaining<f(.1))body!.flags&=~1;
   if(body!.flags&1)position[2]=f(z+f(delta*flight.velocity));
  }else{
   if(flight.braking){
    flight.speed=f(flight.speed*f(.9));
   }else{
    flight.blend=Math.min(1,f(flight.blend+f(.2)));
   }
   const distance=f(f(delta*flight.speed)*(flight.braking?1:flight.blend));
   for(let axis=0;axis<3;axis++)position[axis]=f(position[axis]+f(distance*flight.direction[axis]));
   if(!flight.braking){
    const span=flightDistance(f(position[0]-flight.start[0]),f(position[1]-flight.start[1]),0);
    if(span>=flight.span){
     flight.braking=true;body!.flags&=~1;
     task.sequence.words=flightPrograms.get(138)!;
     task.sequence.pc=task.sequence.lastOpcode=task.sequence.delay=task.sequence.initialDelay=0;
    }
    position[2]=f(position[2]-f(f(f(Math.abs(f(flight.endZ-position[2])))/flight.height)*f(.6)));
    finished=false;
   }
  }
  for(let axis=0;axis<3;axis++)body!.position[axis]=position[axis];
  return finished;
 }

 /** 025B90/025590 share the radial correction and publish XY to model and body. */
 private advanceOrbit(orbit:FlightOrbit,delta:number,position:WorldPoint,body:WorldPoint){
  const [x,y,z]=position,[cx,cy,cz]=orbit.center;
  let angle:number,aimZ=0;
  if(orbit.kind==='target'){
   const {target}=orbit;
   if(target.allocationGeneration!==orbit.generation||!target.model)throw Error('Native 025B90 boss orbit target released');
   const [tx,ty,tz]=target.model.position,dx=f(x-tx),dy=f(y-ty),dz=f(z-tz);
   const range=flightDistance(dx,dy,dz),away=flightUnit(dx,dy,dz,range);
   const towardCenter=flightUnit(f(cx-tx),f(cy-ty),f(cz-tz),flightDistance(f(cx-tx),f(cy-ty),f(cz-tz)));
   let adjustment=f(f(Math.max(0,f(1-f(range/orbit.avoidance)))*10)*f(Math.PI/180));
   if(f(f(towardCenter[0]*away[1])-f(towardCenter[1]*away[0]))<0)adjustment=-adjustment;
   const radial=flightUnit(f(x-cx),f(y-cy),f(z-cz),flightDistance(f(x-cx),f(y-cy),f(z-cz)));
   const bearing=f(Math.atan2(radial[1],radial[0]));
   angle=f((bearing<0?f(bearing+f(2*Math.PI)):bearing)-adjustment);
   aimZ=f(-z);
  }else{
   angle=orbit.angle=f(orbit.angle+orbit.turn);
  }
  const targetX=f(cx+f(f(Math.cos(angle))*orbit.radius)),targetY=f(cy+f(f(Math.sin(angle))*orbit.radius));
  this.projectOrbit(orbit,delta,position,body,targetX,targetY,aimZ);
 }

 private projectOrbit(orbit:FlightOrbit,delta:number,position:WorldPoint,body:WorldPoint,goalX:number,goalY:number,az:number){
  const [x,y,z]=position,[cx,cy,cz]=orbit.center;
  const ax=f(goalX-x),ay=f(goalY-y),distance=flightDistance(ax,ay,az);
  const step=Math.min(f(orbit.speed*delta),f(f(orbit.speed*distance)*delta));
  const old=orbit.kind==='target'?this.orbitBlend:orbit.blend,decay=f(old*f(.8));
  const blend=step<f(.01)?0:decay>=1?1:f(decay+f(.1));
  if(orbit.kind==='target')this.orbitBlend=blend;else orbit.blend=blend;
  const [ux,uy,uz]=flightUnit(ax,ay,az,distance),travel=f(step*blend);
  const dx=f(f(x+f(ux*travel))-cx),dy=f(f(y+f(uy*travel))-cy),dz=f(f(z+f(uz*travel))-cz);
  const length=flightDistance(dx,dy,dz),direction=flightUnit(dx,dy,dz,length);
  const radius=f(length+f(f(f(orbit.radius-length)*f(.2))*orbit.correction));
  position[0]=body[0]=f(cx+f(direction[0]*radius));
  position[1]=body[1]=f(cy+f(direction[1]*radius));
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
 clearFlightAction(){const task=this.flight;this.flight=undefined;task?.dance?.stop();task?.cue?.stop();task?.effect?.handle.stop();}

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
  this.orbitBlend=0;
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

 /** 02F520 produces the contact mask. Phase 0 offers a weapon-2 hit and
  * 03D880 consumes the offer before advancing the phase-2 action task. */
 reflect=(mask:number)=>{this.reflected|=mask;};
 reflectionReceiver(actor:NativePoolActor){
  if(actor!==this.actor||actor.allocationGeneration!==this.generation)throw Error('Native 00BAF1 shell receiver actor mismatch');
  return this.reflect;
 }
 /** 0376A0/0377E0 keep the highest priority and report the first offer. */
 offerArmourHit(selection:number,priority:number,damage:number,origin:Readonly<WorldPoint>){
  return this.offerHit({selection,priority,damage,origin:[...origin]});
 }
 /** 04DAF0 calls the same priority-10 hit mailbox as other scripted impacts. */
 offerDeathRescue(duration:number){
  if(!Number.isInteger(duration)||duration<=0)throw Error('Native 038A90 class 9 rescue duration unavailable');
  return this.offerHit({selection:12,priority:10,damage:0,origin:[0,0,0],rescueDuration:duration});
 }
 private offerHit(hit:BossHit){
  if((this.pendingHit?.priority??-1)>=hit.priority)return false;
  const first=this.pendingHit===null;
  this.pendingHit=hit;
  return first;
 }
 /** 009920 reduces the guard before attempting a damaging armour hit. */
 hitGuard(priority:number,damage:number){
  const action=this.actor.workView.getInt16(190,true);
  if(!priority||this.hitLock||action===25||action===26||action===83)return false;
  this.guard=Math.max(0,this.guard-damage);
  if(!this.guard){
   if(action===39)return this.hitArmour(priority,damage);
   this.reflected=1;
  }
  return false;
 }
 /** 008120 replaces the previous task before the next 035990 dispatch. */
 queuePrimaryArmour(){
  this.queue.clear();this.queue.push(23,0);this.queue.push(83,140);
  this.recoveryAction=83;this.reactionTicks=20;
 }
 /** 0089B0 replaces the active action when the primary HP pool reaches zero. */
 queueDefeat(){this.queue.clear();this.queue.push(28,1);this.queue.push(29,0);}
 advance(alternateArmour:boolean){
  this.advanceBooster();
  const work=this.actor.workView,action=work.getInt16(190,true);
  const reflected=this.reflected&15;
  if(reflected){
   const canExpose=!blocksExposure(action)&&((action!==4&&action!==98)||!!(reflected&4));
   if(canExpose){
    this.queue.clear();this.queue.push(25,139);this.queue.push(39,140);
    this.recoveryAction=39;
    this.reactionTicks=work.getInt16(84,true)>0?420:540;
    this.dialogueConsumed.add(1492); // 009C75 retires the pending repeat-volley flag.
   }
   if(exposed(action)&&(reflected&4)){
    const model=this.actor.model;
    if(!model)throw Error('Native 009CCB reflected hit actor unavailable');
    this.offerArmourHit(2,10,work.getInt16(214,true),model.position);
   }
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
 consumeWeaponHit(startAction?:()=>void){
  if(this.hitEffectCooldown)this.hitEffectCooldown--;
  const hit=this.pendingHit,work=this.actor.workView;
  if(!hit||work.getInt16(80,true)<=0)return;
  if(hit.selection===12||hit.selection===17)this.actor.stageFlags&=~1;
  if(this.actor.stageFlags&1)return;
  const priority=hit.selection&&hit.priority===2?1:hit.priority;
  if(priority===2)throw Error('Native 0379A0 class 9 weak-point cue unavailable');
  this.pendingHit=null;
  if(hit.selection===12){
   const body=this.actor.physics;
   if(!body||hit.rescueDuration===undefined||!startAction)throw Error('Native 00B4B0 class 9 rescue owner unavailable');
   body.position[2]=body.groundHeight;
   const action=work.getInt16(190,true);
   if(action!==49&&action!==92){
    this.queue.clear();this.queue.push(49,hit.rescueDuration);this.queue.push(67,0);
    startAction();
   }
   return;
  }
  if(hit.selection===15||hit.selection===16)
   return {origin:hit.origin,selection:hit.selection,damaging:this.hitGuard(priority,hit.damage)};
  if(hit.selection===17){this.hitFinisher(hit.damage,startAction);return;}
  // 0371A0: the class 9 slots for 7, 8 and 10 all reach 0099C0.
  // Kind 10 reuses kind 7's susceptibility and 0379A0 only presents kind 7.
  if(hit.selection===7||hit.selection===8||hit.selection===10){
   const resistance=work.getInt16(hit.selection===8?226:224,true);
   const damage=Math.trunc(Math.imul(hit.damage,resistance)/100);
   const damaging=this.hitArmour(priority,damage);
   if(hit.selection===7)return {origin:hit.origin,selection:7,damaging};
   return;
  }
  if(hit.selection<0||hit.selection>6)throw Error('Native 0371A0 class 9 unsupported hit kind '+hit.selection);
  const damage=Math.trunc(Math.imul(hit.damage,work.getInt16(210+2*hit.selection,true))/100);
  const applied=hit.selection<=3?this.hitArmour(priority,damage):hit.selection===4&&this.hitDance(priority,damage,startAction);
  if(!this.hitEffectCooldown){
   this.hitEffectCooldown=4;
   return {origin:hit.origin,selection:hit.selection,damaging:applied};
  }
 }
 /** 0086F0 starts the exposure before publishing its HP request. */
 private hitFinisher(damage:number,startAction:(()=>void)|undefined){
  if(!startAction||!this.queue.finishScissorAttack)throw Error('Native 0086F0 class 9 finisher owner unavailable');
  this.queue.clear();this.queue.push(39,140);this.queue.push(26,141);
  startAction();this.recoveryAction=39;this.reactionTicks=60;this.hitLock=false;
  this.queue.finishScissorAttack(damage);
 }
 /** 0088F0 dispatches action 27 immediately and leaves action 26 queued. */
 private hitDance(priority:number,damage:number,startDance:(()=>void)|undefined){
  const action=this.actor.workView.getInt16(190,true);
  if(!priority||(action!==25&&action!==39&&action!==83))return false;
  if(!startDance)throw Error('Native 0088F0 class 9 Dance action owner unavailable');
  this.queue.clear();this.queue.push(27,damage);this.queue.push(26,141);
  startDance();this.hitLock=false;
  return true;
 }
 private hitArmour(priority:number,damage:number){
  if(!priority||this.hitLock||this.actor.workView.getInt16(190,true)===83)return false;
  this.armour-=damage;
  const broke=this.armour<=0;
  this.queue.impact(damage,!broke);
  if(broke){this.queue.react(damage);this.queue.push(26,141);}
  else this.pendingReaction=damage;
  return true;
 }
}
