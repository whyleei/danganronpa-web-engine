import {NativePoolActor,type NativeActorModel,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import {requestNativeActorMotion,requestNativePlayerMotion} from './native-player-motion-request.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeRadialSurface} from './renderer3d.ts';
import {nativeAngleDifference,nativeWrapAngle} from './player-controller.ts';
import {publishNativeCameraLook} from './native-camera.ts';

export type NativeBigBangTuning={
 readonly reactionThresholds:readonly number[];
 readonly smokeThresholds:readonly number[];
 readonly scriptedDamageScale:number;
};

/** 01E2C0 reads both ordered damage thresholds from PARAMS64. */
export function nativeBigBangTuning(parameters:DataView,base:number):NativeBigBangTuning{
 const four=(offset:number)=>Array.from({length:4},(_,i)=>parameters.getInt32(base+offset+4*i,true));
 return {reactionThresholds:four(5432),smokeThresholds:four(5452),scriptedDamageScale:parameters.getInt32(base+5552,true)};
}

/** Big Bang's actor work owns the active weak point, separate HP and both
 * damage milestones. A matching round reaches 01E2C0 via 017C10. */
export function applyNativeBigBangWeakPoint(boss:NativePoolActor,selection:number,damage:number,tuning:NativeBigBangTuning,
 setFlag:((flag:number)=>void)|undefined){
 const work=boss.workView,max=work.getInt16(98,true);
 if(boss.id!==118||max<=0)throw Error('Native 017C10 Big Bang work unavailable');
 const weakPoint=work.getUint8(118);
 if(!work.getUint8(120)||selection<0||selection>3||weakPoint!==(selection===0?4:selection))return false;
 return applyNativeBigBangDamage(boss,damage,tuning,setFlag);
}

/** 01E2C0 is shared by weak-point rounds and the directed melee receiver. */
function applyNativeBigBangDamage(boss:NativePoolActor,damage:number,tuning:NativeBigBangTuning,
 setFlag:((flag:number)=>void)|undefined){
 const work=boss.workView,max=work.getInt16(98,true);
 if(boss.id!==118||max<=0)throw Error('Native 01E2C0 Big Bang work unavailable');
 const body=boss.model,head=boss.attachments[0]?.model;
 if(!body||!head||head.parent!==body)throw Error('Native 018060 Big Bang head model unavailable');
 const action=work.getUint16(144,true),before=work.getInt16(96,true);
 const amount=action===13||action===14?Math.trunc(Math.imul(damage,tuning.scriptedDamageScale)/1000):damage;
 const hp=Math.max(0,((before-amount)<<16)>>16);
 const flags=work.getUint8(176),firstHalf=hp<Math.trunc(max/2)&&!(flags&8);
 if(firstHalf&&!setFlag)throw Error('Native 01E351 Big Bang script flag owner unavailable');
 work.setInt16(96,hp,true);
 if(firstHalf){work.setUint8(176,flags|8);setFlag!(1484);}
 const oldDamage=max-before,totalDamage=max-hp;
 work.setUint8(112,Math.min(127,work.getUint8(112)+1));
 for(const [i,threshold] of tuning.reactionThresholds.entries())if(oldDamage<threshold&&threshold<=totalDamage)work.setUint8(113,i+1);
 for(const [i,threshold] of tuning.smokeThresholds.entries()){
  if(threshold<=0||threshold>totalDamage)break;
  work.setUint8(114,i+1);
 }
 body.dword(248,body.u32(248)|0x40000);
 head.dword(248,head.u32(248)|0x40000);
 return true;
}

// 2DE7B0, the authored RGB table passed to 11BE60.
const impactColors=[[0,0,0],[1,0,21/255],[1,1,2/255],[2/255,254/255,1],[1/255,128/255,254/255]] as const;
type Lease={actor:NativePoolActor;generation:number;model:NativeActorModel;modelGeneration:number};
const borrow=(actor:NativePoolActor,model:NativeActorModel):Lease=>
 ({actor,generation:actor.allocationGeneration,model,modelGeneration:model.allocationGeneration});
const radialProfiles={
 impact:{bone:8,attack:1,hold:4,release:2,peak:1,shift:20,bands:[540,160]},
 arm:{bone:0,attack:2,hold:120,release:2,peak:.5,shift:-.3,bands:[.5,5.5]},
 retreat:{bone:8,attack:10,hold:30,release:10,peak:1,shift:.575,bands:[54,21.5]},
 boss2:{bone:64,attack:2,hold:2,release:2,peak:1,shift:5.75,bands:[540,21.5]},
} as const;

/** 12A990's shared boss render slot. Its centre is sampled from the live
 * model's canonical pose after phase 4. */
export class NativeBigBangImpact {
 private head?:Lease;
 private body?:Lease;
 private rgb:readonly [number,number,number]=impactColors[0];
 private alpha=0;
 private offset=0;
 private elapsed=0;
 private phase:0|1|2|3=0;
 private profile:keyof typeof radialProfiles='impact';
 private attackStep=0;
 private surface?:NativeRadialSurface;
 private live(lease:Lease){
  const {actor,model}=lease;
  return actor.serial&&lease.generation===actor.allocationGeneration&&actor.model===model&&lease.modelGeneration===model.allocationGeneration?model:null;
 }
 start(body:NativePoolActor){
  const head=body.attachments[0];
  const color=impactColors[body.workView.getUint8(118)];
  if(!head?.model||!body.model||!color)throw Error('Native 018060 Big Bang radial surface unavailable');
  this.begin('impact',borrow(head,head.model),borrow(body,body.model),color);
 }
 /** 019A23 uses the same native slot, a white ring and two alpha steps. */
 startArm(actor:NativePoolActor){
  if(!actor.model)throw Error('Native 019A26 Big Bang arm model unavailable');
  const arm=borrow(actor,actor.model);
  this.begin('arm',arm,arm,[1,1,1]);
 }
 /** 01E5F0 uses the boss's bone 8 as the origin for both meshes. */
 startRetreat(body:NativePoolActor){
  const head=body.attachments[0];
  if(!body.model||!head?.model)throw Error('Native 01E5F0 Big Bang retreat surface unavailable');
  this.begin('retreat',borrow(head,head.model),borrow(body,body.model),[1,0,0]);
 }
 /** 0099C0 → 037B90: class 9 uses render slot zero and bone 64. */
 startBoss2Armour(actor:NativePoolActor){
  const model=actor.model;
  if(!model||!(model.u32(248)&0x40000))throw Error('Native 037B90 class 9 radial model unavailable');
  const body=borrow(actor,model);
  this.begin('boss2',body,body,[1,0,0]);
 }
 private begin(profile:keyof typeof radialProfiles,head:Lease,body:Lease,color:typeof this.rgb){
  this.head=head;this.body=body;this.profile=profile;this.rgb=color;
  const {peak,attack}=radialProfiles[profile];
  this.attackStep=f(f(peak-this.alpha)/attack);
  this.offset=0;this.elapsed=0;this.phase=1;
 }
 clearArm(actor:NativePoolActor){if(this.profile==='arm'&&this.head?.actor===actor)this.clear();}
 advance(amount:number,pose:NativeModelPose,clock:NativeWorldClock){
  if(!this.head||!this.body)return;
  const head=this.live(this.head),body=this.live(this.body);
  if(!head||!body){this.clear();return;}
  const {peak,hold,release,shift,bands,bone}=radialProfiles[this.profile];
  if(this.phase===1){
   this.alpha=Math.min(peak,f(this.alpha+this.attackStep));
   if(this.alpha===peak)this.phase=2;
  }else if(this.phase===2){this.elapsed=f(this.elapsed+amount);if(this.elapsed>=hold)this.phase=3;}
  else this.alpha=Math.max(0,f(this.alpha-f(peak/release)));
  if(!this.alpha){this.clear();return;}
  const origin=this.profile==='retreat'?body:head;
  pose.evaluate(origin,clock);
  const center=pose.bonePoint(origin,bone,[0,0,0]);
  // 12AB85 wraps only when the next shift strictly exceeds the period.
  const period=f(bands[0]+bands[1]);
  this.offset=f(this.offset+f(shift));
  if(this.offset>period)this.offset=f(this.offset-period);
  else if(this.offset< -period)this.offset=f(this.offset+period);
  this.surface={center,offset:this.offset,color:[...this.rgb,this.alpha],...(this.profile==='impact'?{}:{bands})};
 }
 forModel(model:NativeActorModel){
  if((this.head&&this.live(this.head)===model)||(this.body&&this.live(this.body)===model))return this.surface;
 }
 clear(){this.head=undefined;this.body=undefined;this.surface=undefined;this.alpha=0;this.phase=0;}
}

export const NATIVE_BIG_BANG_MODELS=[84,270,309,317,318,319,320,322] as const;
export const NATIVE_BIG_BANG_EFFECTS=[152,153,154,155,156,157,158,159,160,161,162,164,177,178] as const;
export const NATIVE_BIG_BANG_CUES=[565,567,568,569,570,571,572,573,574,575,576,578,579,580,581,582,583,584,586,1174,1175,1176,1177] as const;

export type NativeBigBangBindings={
 globals:NativePlayerStartupGlobals; motion:NativeModelMotion; pose:()=>NativeModelPose|undefined;
 params:DataView; paramBase:number; random:NativeRandom;
 enableRanges:()=>void; flag:(id:number)=>void; cue:(id:number,volume?:number)=>void;
 effect:(id:number,position:WorldPoint,size:number)=>NativeEmitterHandle|undefined;
 armSurface?:{startArm:(actor:NativePoolActor)=>void;clearArm:(actor:NativePoolActor)=>void};
 weakPointSurface?:(actor:NativePoolActor)=>void;
 retreatSurface?:(actor:NativePoolActor)=>void;
 bombLoop?:(volume:()=>number)=>{stop:()=>void};
 bombEnabled?:()=>boolean;
 restoreInteractionView?:()=>void;
 landingDistortion:(kind:'retreat'|'defeat'|'counter')=>void;
};

// 2DE7F0 / 2DE840. The two columns select the damage phase.
const earlyActions=[[3,3],[4,4],[10,10],[5,7],[4,4],[10,10],[3,3],[5,7]];
const laterActions=[[4,4],[3,3],[10,10],[11,11],[5,7],[4,4],[11,11],[10,10],[5,7],[3,3]];
const laserClips=[[109,110,111],[140,141,142],[144,145,146]] as const;
const sweepClips=[[101,103,136,138],[102,104,137,139]] as const; // 0189B0 phases
const smokeIntervals=[[30,90],[15,90],[5,30],[0,30]] as const; // 2DE760, both endpoints halved
const weakPointTextureOffsets=[160,0,64,128,192] as const; // 01DD70, units of 64 / 16384
// 2DE8B0. Headings and positions are authored absolute world coordinates.
const laserBeams=[
 [[5.183628082275391,-5.4,-14.3,61],[-1.5184365510940552,9,-11.8,200]],
 [[-1.5184365510940552,12.1,-10,61],[-1.378810167312622,2,-13.2,200],[-1.0646508932113647,-7.5,-14.7,260]],
 [[-1.2740904092788696,-.2,-14.3,61],[-1.4486232995986938,11,-9.1,200],[-1.1519173383712769,-7.6,-13.4,260]],
] as const;
const f=Math.fround;
type BigBangBomb={
 actor:NativePoolActor;generation:number;marker:NativePoolActor;markerGeneration:number;
 side:0|1|2;wavePhase:number;waveAmplitude:number;
 phase:'carried'|'homing'|'returned';charge:number;ticks:number;speed:number;hits:number;cooldown:number;
 cloud?:NativeEmitterHandle;loop?:{stop:()=>void};
};

function bombVector(to:WorldPoint,from:WorldPoint):WorldPoint{return [f(to[0]-from[0]),f(to[1]-from[1]),f(to[2]-from[2])];}
function bombDistance([x,y,z]:WorldPoint){return f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));}
function planarDistance(a:WorldPoint,b:WorldPoint){
 const x=f(a[0]-b[0]),y=f(a[1]-b[1]);
 return f(Math.sqrt(f(f(x*x)+f(y*y))));
}
function bombFacing(angle:number,target:number,limit:number){
 const delta=nativeAngleDifference(angle,target);
 return f(angle+(Math.abs(delta)<=f(Math.PI/1800)?0:Math.max(-limit,Math.min(limit,delta))));
}

export type NativeSweepRibbon={positions:readonly number[];alpha:number;endAlpha:number};
type ArenaInteraction={
 actor:NativePoolActor;generation:number;mode:0|1|2;started:boolean;landed:boolean;
 flight:number;speed:number;returnViewTime:number;
};
/** 08CD30/093400 installs this arena for the live boss selected by 040190. */
export class NativeBigBangArena {
 private readonly actors:NativeActorPool<unknown>['lifecycle'];
 private readonly placement:NativeActorPlacement;
 private readonly bindings:NativeBigBangBindings;
 private readonly boss:NativePoolActor;
 private readonly returnPoint?:WorldPoint;
 private readonly hazard:readonly [NativePoolActor,NativePoolActor,NativePoolActor];
 private readonly bounds:readonly [number,number,number,number];
 private previous:WorldPoint=[0,0,0];
 private effect?:NativeEmitterHandle;
 private readonly points:WorldPoint[]=Array(64);
 private writes=0;
 private remaining=0;
 private counterView=false;
 private landing?:{position:WorldPoint;bounds:readonly [number,number,number,number]};
 private interaction?:ArenaInteraction;
 private hopView?:{elapsed:number;duration:number};
 private closed=false;
 constructor(pool:Pick<NativeActorPool<unknown>,'lifecycle'|'allocate'>,placement:NativeActorPlacement,bindings:NativeBigBangBindings,boss:NativePoolActor,resource:NativeEventDataResource){
  this.actors=pool.lifecycle;this.placement=placement;this.bindings=bindings;this.boss=boss;
  const rect=resource.volumes.find(volume=>volume.group===5&&volume.id===1);
  if(!resource.ready||!rect)throw Error('Native 093400 Big Bang arena RECT00 unavailable');
  this.returnPoint=resource.runtime.point(resource.id,3,2)?.origin;
  const {cornerA:a,cornerB:b}=rect;
  this.bounds=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
  const models:NativePoolActor[]=[];
  try{
   for(const id of [317,318,319]){
    const actor=pool.allocate(id,1);
    if(!actor?.model)throw Error('Native 02D0F0 Big Bang sweep floor model unavailable');
    models.push(actor);
    placement.place(actor,[0,0,-7.5],0);
    placement.heading(actor,f(-Math.PI/2));
    actor.model.flags|=1;actor.stageFlags|=0x10;
   }
   if(!models[0].model!.channels[0])throw Error('Native 02D0F0 Big Bang sweep floor motion unavailable');
   this.hazard=[models[0],models[1],models[2]];
   this.hazard[1].update=()=>this.updateHazard();
  }catch(error){
   for(const actor of models)this.actors.release(actor);
   throw error;
  }
 }
 get live(){return !this.closed;}
 /** 0182F0(5) publishes the 090740 view through the existing camera registers. */
 setCounterView(active:boolean){this.counterView=active;}
 private ownsInteraction(interaction:ArenaInteraction){
  const {actor,generation}=interaction;
  return this.actors.players.player===actor&&this.actors.owns(actor)&&actor.allocationGeneration===generation;
 }
 prepareUpperLanding(){
  this.landing={position:[-4,-24,-5],bounds:[-5.5,-24.75,-3.25,-23.25]};
 }
 /** 058900 validates the published player before lending the arena callback. */
 beginInteraction(actor:NativePoolActor,mode:1|2){
  if(this.closed||this.actors.players.player!==actor||!this.actors.owns(actor))throw Error('Native 058900 arena player owner unavailable');
  const action=actor.u16(36);
  if((actor.id>=1&&actor.id<=3)||(![0,2,15,18].includes(action)&&(mode!==2||action!==17)))return false;
  const {model,physics:body}=actor;
  if(!model?.channels[0]||!body)throw Error('Native 08DD00 arena player parts unavailable');
  for(const clip of [150,151,152])if(!this.bindings.motion.findClip(model,clip))throw Error('Native 08DD00 missing traversal clip '+clip);
  if(mode===2){
   const point=this.returnPoint;
   if(!point)throw Error('Native 093400 missing Big Bang return point');
   if(!this.bindings.restoreInteractionView)throw Error('Native 08DA90 missing camera and chaser return owner');
   const [x,y]=point;
   this.landing={position:point,bounds:[f(x-.5),f(y-.5),f(x+.5),f(y+.5)]};
  }
  if(!this.landing)throw Error('Native 08DD00 missing arena landing');
  const g=this.bindings.globals;
  this.interaction={actor,generation:actor.allocationGeneration,mode,started:false,landed:false,flight:0,speed:0,returnViewTime:0};
  actor.stageFlags|=1;actor.word(34,actor.i16(34)+1920);
  g.dword(0x7b9360,g.readDword(0x7b9360)|4);
  actor.word(38,action);actor.word(36,23);
  return true;
 }
 /** 08F850 dispatches the loaned action. Body motion stays in the common pool. */
 updateInteraction(actor:NativePoolActor,clock:NativeWorldClock):'active'|'done'|'return-form'{
  const interaction=this.interaction;
  if(!interaction)return 'done';
  if(!this.ownsInteraction(interaction)||interaction.actor!==actor)throw Error('Native 08F850 stale arena player');
  const {mode}=interaction;
  if(!mode)return 'done';
  const g=this.bindings.globals;
  if(mode===1)g.dword(0x2e4504,1);
  const active=this.advanceHop(interaction,mode,clock);
  if(mode===2){
   interaction.landed=false;
   this.hopView=undefined; // 08DBA0 switches off view 4 before the phase-4 publisher.
   interaction.returnViewTime=f(interaction.returnViewTime+clock.floatingDelta);
   this.blendView([.0319038,-13.681314,-6.547843,.022593521,-16.481298,-5.9000001],Math.min(1,f(interaction.returnViewTime/1920)));
   if(!active){
    this.bindings.restoreInteractionView!();
    actor.physics!.flags&=~0x80;
    g.dword(0x7b9360,g.readDword(0x7b9360)&~4);
    g.dword(0x7ebbc4,g.readDword(0x7ebbc4)&~2);
    this.interaction=undefined;
    if(this.boss.workView.getInt16(96,true)<=0)return 'return-form';
   }
  }
  return active?'active':'done';
 }
 private advanceHop(interaction:ArenaInteraction,mode:1|2,clock:NativeWorldClock){
  const {actor}=interaction,{model,physics:body}=actor;
  const channel=model?.channels[0],boss=this.boss.model,landing=this.landing;
  if(!model||!channel||!body||!boss||!landing)throw Error('Native 08DD00 lost arena traversal parts');
  const angleTo=(target:WorldPoint)=>f(Math.atan2(f(target[1]-model.position[1]),f(target[0]-model.position[0])));
  model.heading=bombFacing(model.heading,angleTo(boss.position),f(f(.13962634)*clock.normalizedDelta));
  const request=(clip:number,stop=false)=>requestNativePlayerMotion(actor,clip,0,stop,false,this.bindings.motion);
  const g=this.bindings.globals,target=landing.position;
  if(!interaction.started){
   if(mode===1)g.dword(0x7ebbc4,g.readDword(0x7ebbc4)|2);
   request(150);interaction.started=true;
  }else if(channel.clip===150&&(channel.flags&1)){
   const gravity=body.gravity,height=mode===1?3.5:1;
   const velocity=(rise:number)=>f(Math.sqrt(f(f(2*rise)*gravity)));
   const halfTicks=(v:number)=>f(f(f(f(2*v)/gravity)*f(1/240))*.5);
   const launch=velocity(height),ascent=f(halfTicks(launch)*1920);
   const descent=f(halfTicks(velocity(f(f(height+body.position[2])-target[2])))*1920);
   const flight=f(ascent+descent);
   if(!(flight>0)||!Number.isFinite(flight))throw Error('Native 08DEB1 invalid arena flight inputs');
   request(151);this.bindings.cue(1176);
   body.verticalVelocity=launch;body.flags|=0x80;
   interaction.flight=flight;interaction.speed=f(planarDistance(body.position,target)/flight);
   this.hopView={elapsed:0,duration:f(f(flight/32)+30)};
  }else if(channel.clip===151){
   interaction.flight=f(interaction.flight-clock.integerDelta);
   const step=f(clock.integerDelta*.125),gravity=body.gravity,position=body.position;
   const fall=f(f(f(step*gravity)*step)*.5);
   const nextHeight=()=>f(f(f(step*body.verticalVelocity)-fall)+position[2]);
   position[2]=nextHeight();body.verticalVelocity=f(body.verticalVelocity-f(step*gravity));
   if(body.verticalVelocity<0){
    const next=nextHeight();
    if(target[2]>next){position[2]=next;body.verticalVelocity=0;}
   }
   const angle=angleTo(target);
   position[0]=f(position[0]+f(f(f(Math.cos(angle))*interaction.speed)*clock.floatingDelta));
   position[1]=f(position[1]+f(f(f(Math.sin(angle))*interaction.speed)*clock.floatingDelta));
   if(planarDistance(position,target)<f(.015))target.forEach((n,i)=>position[i]=n);
   if(interaction.flight<=0){
    request(152,true);this.bindings.cue(1177);
    target.forEach((n,i)=>position[i]=n);
   }
   const [left,top,right,bottom]=landing.bounds;
   if(position[0]>=left&&position[0]<=right&&position[1]>=top&&position[1]<=bottom&&position[2]<target[2])position[2]=target[2];
  }else if(channel.clip===152&&(channel.flags&1)){
   interaction.mode=0;interaction.landed=true;
   return false;
  }
  return true;
 }
 private blendView(target:readonly number[],t:number){
  const g=this.bindings.globals,weight=f(f(3-f(2*t))*f(t*t));
  target.forEach((n,i)=>{
   const address=0x802cc4+4*i,previous=g.readFloat(address);
   g.float(address,f(previous+f(f(f(n)-previous)*weight)));
  });
  publishNativeCameraLook(g);
 }
 /** 092650 applies landed movement after the world solve, then runs the camera task. */
 publishArenaView(clock?:NativeWorldClock){
  if(this.closed)return false;
  const interaction=this.interaction;
  if(interaction&&this.ownsInteraction(interaction)&&interaction.landed){
   const body=interaction.actor.physics!;
   const [left,top,right,bottom]=this.landing!.bounds;
   const {position,pendingMovement}=body;
   position[0]=Math.max(left,Math.min(right,f(position[0]+pendingMovement[0])));
   position[1]=Math.max(top,Math.min(bottom,f(position[1]+pendingMovement[1])));
   pendingMovement[0]=pendingMovement[1]=0;
  }
  if(this.hopView){
   if(!clock)throw Error('Native 090850 arena camera sample unavailable');
   const view=this.hopView;
   view.elapsed=Math.min(view.duration,f(view.elapsed+clock.normalizedDelta));
   this.bindings.globals.float(0x802cbc,1);
   this.blendView([-9.684639,-20.452747,-3.3307343,-8.2836685,-22.861969,-3.6007886],f(view.elapsed/view.duration));
   return true;
  }
  if(!this.counterView)return false;
  const player=this.actors.players.player,heading=this.boss.model?.heading;
  if(!(player instanceof NativePoolActor)||!player.physics||heading===undefined)
   throw Error('Native 090740 counter camera actor unavailable');
  const [x,y]=player.physics.position,g=this.bindings.globals;
  const angle=f(f(f(heading+f(Math.PI))+f(Math.PI/6))+(heading>f(1.8325958)?-f(Math.PI/3):f(Math.PI/6)));
  const camera=[f(x-f(f(Math.cos(angle))*4)),f(y-f(f(Math.sin(angle))*4)),-7,x,y,-6];
  camera.forEach((value,index)=>g.float(0x802cc4+4*index,value));
  publishNativeCameraLook(g);
  return true;
 }
 private cameraPoint():WorldPoint{
  const {globals}=this.bindings;
  return [0,1,2].map(i=>f(globals.readFloat(0x802cc4+4*i)+globals.readFloat(0x802cf4+4*i))) as WorldPoint;
 }
 /** 02D220 positions the local pair. PCHR317 is the fixed arena layer. */
 showHazard(side:number){
  for(const [i,actor] of this.hazard.entries()){
   if(i)this.placement.place(actor,[f(side?-5.954:6.046),f(-17.342),f(-7.5)],0);
   requestNativeActorMotion(actor,0);
   actor.model!.flags&=~1;
  }
 }
 startHazard(){
  this.effect=this.bindings.effect(178,this.cameraPoint(),1);
  this.hazard[0].model!.channels[0]!.speed=64;
  this.hazard[1].stageFlags&=~0x10;
 }
 stopHazard(){
  this.hazard[0].model!.channels[0]!.speed=32;
  for(const actor of this.hazard)actor.model!.flags|=1;
  this.hazard[1].stageFlags|=0x10;
  this.effect?.stop();this.effect=undefined;
 }
 private updateHazard(){
  if(this.effect?.alive())this.effect.move(this.cameraPoint());
  const player=this.actors.players.player,center=this.hazard[1].model!.position;
  if(!(player instanceof NativePoolActor)||!player.model||player.stageFlags&0x21)return;
  const dx=f(player.model.position[0]-center[0]),dy=f(player.model.position[1]-center[1]);
  if(f(f(dx*dx)+f(dy*dy))<=9)return;
  player.stageFlags|=8;player.word(1368,1);player.word(1370,9);player.bytes[1372]=0;
  player.hitSource={actor:this.boss,generation:this.boss.allocationGeneration};
  center.forEach((n,i)=>player.float(40+4*i,n));
  player.word(38,player.u16(36));player.word(36,1);
 }
 resetTrack(){this.writes=0;}
 append(point:WorldPoint){this.points[this.writes++%64]=point;this.remaining=1920;}
 /** 091F60 clips the pending planar displacement and ages 0903E0's ribbon. */
 stage(delta:number){
  if(this.closed)return;
  this.remaining=Math.max(0,this.remaining-delta);
  const player=this.actors.players.player,body=player instanceof NativePoolActor?player.physics:null;
  if(!body)return;
  const [left,top,right,bottom]=this.bounds;
  const [x,y,z]=body.position,pending=body.pendingMovement;
  const px=f(x+pending[0]),py=f(y+pending[1]);
  if(px>=f(left+.05)||py>=f(top+.05)||px<=f(right-.05)||py<=f(bottom-.05)){
   if(px<left||px>right)pending[0]=0;
   if(py<top||py>bottom)pending[1]=0;
   if(x<=left||x>=right||y<=top||y>=bottom){this.previous.forEach((n,i)=>body.position[i]=n);return;}
  }
  this.previous=[x,y,z];
 }
 /** 0903E0 samples the newest 64 points, newest first, with 11F200 alpha. */
 get ribbons():readonly NativeSweepRibbon[]{
  if(this.closed||!this.remaining)return [];
  const count=Math.min(64,this.writes),out:NativeSweepRibbon[]=[];
  const age=f(this.remaining/1920);
  const alpha=(index:number)=>{const value=Math.trunc(f(f(age-f(index/count))*127));return value<4?0:2*value/255;};
  for(let i=0;i<count-1;i++){
   const a=this.points[(this.writes-1-i)%64],b=this.points[(this.writes-2-i)%64];
   const dx=f(a[0]-b[0]),dy=f(a[1]-b[1]),length=f(Math.hypot(dx,dy));
   if(!length)continue;
   const x=f(dx/length),y=f(dy/length),bx=f(b[0]-f(x*.002)),by=f(b[1]-f(y*.002));
   out.push({positions:[a[0],a[1],a[2],bx,by,a[2],f(a[0]-f(y*.1)),f(a[1]+f(x*.1)),a[2],
    f(bx-f(y*.1)),f(by+f(x*.1)),a[2]],alpha:alpha(i),endAlpha:alpha(i+1)});
  }
  return out;
 }
 dispose(){
  if(this.closed)return;
  const interaction=this.interaction;
  if(interaction&&this.ownsInteraction(interaction)){
   if(interaction.actor.physics)interaction.actor.physics.flags&=~0x80;
   if(interaction.mode&&interaction.actor.u16(36)===23){interaction.actor.word(38,23);interaction.actor.word(36,0);}
   const g=this.bindings.globals;
   g.dword(0x7b9360,g.readDword(0x7b9360)&~4);
   g.dword(0x7ebbc4,g.readDword(0x7ebbc4)&~2);
  }
  this.interaction=undefined;this.hopView=undefined;
  this.stopHazard();this.closed=true;
  for(const actor of this.hazard)this.actors.release(actor);
 }
}

/** Class 13 installs an actor callback; its phase-4 virtuals are empty in 2105C8. */
export class NativeBigBangController<T=unknown>{
 readonly cameraEnabled=true;
 private readonly model:NativeActorModel;
 private readonly head:NativeActorModel;
 private readonly glasses:NativeActorModel;
 private readonly marker:NativePoolActor;
 private readonly originalRadius:number;
 private readonly beams:NativePoolActor[]=[];
 private windup?:NativeEmitterHandle;
 private armCharge?:NativeEmitterHandle;
 private sweep?:{actor:NativePoolActor;emitter?:NativeEmitterHandle;elapsed?:number;direction?:number};
 private readonly bombs=new Set<BigBangBomb>();
 private arena?:NativeBigBangArena;
 readonly actor:NativePoolActor;
 private readonly pool:NativeActorPool<T>;
 private readonly placement:NativeActorPlacement;
 private readonly bindings:NativeBigBangBindings;
 private readonly releaseBody:()=>void;
 constructor(actor:NativePoolActor,pool:NativeActorPool<T>,placement:NativeActorPlacement,
  bindings:NativeBigBangBindings,maxHp:number,releaseBody:()=>void){
  this.actor=actor;this.pool=pool;this.placement=placement;this.bindings=bindings;this.releaseBody=releaseBody;
  const {model,physics}=actor,head=actor.attachments[0],glasses=actor.attachments[1];
  if(!model?.channels[0]||!physics||!head?.model?.channels[0]||!head.physics||!glasses?.model?.channels[0]||maxHp<=0)
   throw Error('Native 01BFB0 Big Bang body, parts or health unavailable');
  this.model=model;this.head=head.model;this.glasses=glasses.model;
  model.channels[1]=pool.allocateChannel();
  if(!model.channels[1])throw Error('Native 039A90 Big Bang secondary channel unavailable');
  const marker=pool.allocate(320,1);
  if(!marker?.model)throw Error('Native 01BFB0 Big Bang weak-point marker allocation failed');
  this.marker=marker;
  marker.model.parent=this.head;marker.model.word(224,5);marker.model.flags|=1;
  this.glasses.parent=this.head;this.glasses.word(224,1);
  for(const part of [actor,...actor.attachments]){
   if(part?.physics)part.physics.flags|=0x8000;
   if(part?.model)part.model.dword(248,part.model.u32(248)|0x100000);
  }
  physics.ignoreMask|=0x0b000000;
  physics.flags&=0xeffb;
  physics.gravity=.00225;
  for(const body of [physics,head.physics]){
   for(let i=0;i<body.view.getInt32(1584,true);i++){
    const at=1400+4*i;
    body.float(at,f(body.f32(at)*model.f32(120)));
   }
  }
  this.originalRadius=physics.f32(1404);
  const work=actor.workView;
  work.setInt16(96,maxHp,true);work.setInt16(98,maxHp,true);
  work.setInt32(180,115200,true);work.setInt32(188,-1,true);work.setInt32(216,-1,true);
  head.work.fill(0);
  head.update=(_actor,clock)=>{
   if(head.work[0])return;
   this.head.flags|=0x10;
   this.bone(this.head,5,[0,0,0],clock);
  };
  actor.update=(_actor,clock)=>this.advance(clock);
 }
 cameraActor=()=>this.actor;
 scriptDefeated=()=>false; // 041D00
 /** 03FF60 → vtable +176/017EF0. Melee does not use the projectile weak-point selector. */
 receiveMelee(damage:number,scissors?:{source:WorldPoint;impact:WorldPoint;emit:(position:WorldPoint)=>void;recharge:()=>void}){
  const b=this.bindings;
  if(scissors){
   const {source,impact,emit,recharge}=scissors;
   emit([f(impact[0]-f(f(impact[0]-source[0])*f(.3))),f(impact[1]-f(f(impact[1]-source[1])*f(.3))),impact[2]]);
   b.cue(101);recharge();
  }
  applyNativeBigBangDamage(this.actor,damage,nativeBigBangTuning(b.params,b.paramBase),b.flag);
  b.weakPointSurface?.(this.actor);
  return true;
 }
 publishFight(){
  const {globals,enableRanges}=this.bindings;
  globals.dword(0x7ebbc4,globals.readDword(0x7ebbc4)|4);
  enableRanges();
  globals.dword(0x7ebbc4,globals.readDword(0x7ebbc4)|1);
 }
 createArena(resource:NativeEventDataResource){
  const arena=new NativeBigBangArena(this.pool,this.placement,this.bindings,this.actor,resource);
  this.arena=arena;
  return arena;
 }
 private parameter(offset:number){return this.bindings.params.getInt32(this.bindings.paramBase+offset,true);}
 private bone(model:NativeActorModel,index:number,local:WorldPoint,clock:NativeWorldClock){
  const pose=this.bindings.pose();
  if(!pose)throw Error('Native 108180 Big Bang pose owner unavailable');
  pose.evaluate(model,clock);
  return pose.bonePoint(model,index,local);
 }
 private request(clip:number,stopAfterCycle=false){
  requestNativePlayerMotion(this.actor,clip,0,stopAfterCycle,false,this.bindings.motion);
  for(const m of [this.model,this.head,this.glasses]){
   const channel=m.channels[0]!;
   channel.mergeThreshold=channel.mergeLimit=12;
  }
  this.model.channels[0]!.flags&=~0x10;
  this.head.channels[0]!.flags&=~0x10;
 }
 private setWeakPoint(point:number){
  const work=this.actor.workView;
  if(work.getUint8(118)===point)return;
  work.setUint16(118,0x100|point,true);
  if(!work.getUint16(116,true))work.setUint16(116,256,true);
 }
 private advanceWeakPointDisplay(clock:NativeWorldClock){
  const work=this.actor.workView,model=this.glasses;
  model.dword(248,model.u32(248)|0x200000);
  const timer=work.getInt16(116,true),phase=work.getUint8(119);
  if(!timer||!phase)return;
  const remaining=Math.max(0,timer-clock.integerDelta),fraction=f(remaining/256);
  work.setInt16(116,remaining,true);
  if(phase===1){
   if(!remaining){
    const point=work.getUint8(118),u=weakPointTextureOffsets[point];
    const resource=model.resource?.model;
    if(u===undefined||!resource||!('uvAnimation' in resource)||!resource.uvAnimation?.setTrackOffset(1,u*64,0))
     throw Error('Native 01DD70 Big Bang weak-point material track unavailable');
    work.setUint8(119,point?2:0);
    work.setInt16(116,point?256:0,true);
   }
   model.bytes[217]=Math.trunc(f(f(fraction*100)+10));
  }else if(phase===2){
   if(!remaining){work.setUint8(119,0);model.bytes[217]=110;}
   else model.bytes[217]=Math.trunc(f(f(f(1-fraction)*100)+10));
  }
 }
 private idle(){
  const {workView:work,physics}=this.actor;
  this.releaseBeams();
  this.releaseSweep();
  const previous=work.getUint16(144,true);
  if(previous===13||previous===14){
   this.actor.stageFlags&=~1;
   this.marker.model!.flags|=1;
  }
  if(previous===11)this.releaseArmCounter();
  work.setUint16(144,1,true);
  physics!.position.forEach((n,i)=>work.setFloat32(48+4*i,n,true));
  work.setInt16(148,0,true);
  this.setWeakPoint(0);
  if(this.model.channels[0]!.clip!==100)this.request(100);
 }
 private selectAttack(clock:NativeWorldClock){
  const work=this.actor.workView;
  const hp=work.getInt16(96,true);
  if(hp<=0){
   this.request(112,true);
   this.windup?.stop();this.windup=undefined;
   work.setUint16(144,15,true);work.setUint16(152,0,true);
   return;
  }
  const hits=Math.min(work.getUint8(125),100);
  const plan=hits?laterActions:earlyActions;
  const slot=work.getUint16(122,true)%plan.length;
  const reacted=work.getInt8(113)<0;
  const damaged=work.getInt16(98,true)-hp>this.parameter(5484);
  const action=reacted&&hits===1?11:plan[slot][Number(damaged)];
  work.setUint8(125,hits);
  if(reacted)work.setUint8(113,0);
  if(action===11&&reacted&&hits===1){
   work.setUint16(122,0,true);
   this.startArmCounter();
   return;
  }
  work.setUint16(122,slot+1,true);
  if(action===11){this.startArmCounter();return;}
  if(action===10){this.startBombAttack(clock);return;}
  if(action===5||action===7){this.startRetreat(action,clock);return;}
  if(action!==3&&action!==4)throw Error('Native 01DE10 Big Bang action '+action+' unavailable');
  work.setUint16(144,action,true);work.setInt16(148,1920,true);work.setUint16(152,1,true);
  if(this.model.channels[0]!.clip!==100)this.request(100);
  const position=this.bone(this.model,8,[0,-.25,0],clock);
  this.bindings.cue(565);
  this.windup=this.bindings.effect(action===3?153:155,position,1);
  if(action===3){
   const previous=work.getUint8(154);
   work.setUint8(154,previous===255?0:this.bindings.random.inclusive(0,2));
  }else{
   this.arena?.resetTrack();
   work.setUint8(146,0);
   work.setInt16(150,0,true);
  }
 }
 private makeBeams(pattern:number){
  for(const [heading,x,y,delay] of laserBeams[pattern]){
   const actor=this.pool.allocate(322);
   if(!actor)continue;
   this.beams.push(actor);
   this.placement.place(actor,[f(x),f(y),f(-7.4)],0);
   const model=actor.model!;
   model.heading=heading;model.flags|=1;model.bytes[217]=1;
   for(const offset of [120,124])model.float(offset,f(model.f32(offset)*1.5));
   model.dword(248,model.u32(248)|0x200000);
   let start:number=delay,duration=60;
   actor.update=(_actor,clock)=>{
    if(start>0){
     start=Math.max(0,f(start-clock.normalizedDelta));
     if(!start)model.flags&=~1;
     return;
    }
    if(model.flags&1)return;
    duration=f(duration-clock.normalizedDelta);
    const fraction=f(duration/60),t=f(f(f(1-fraction)*fraction)*4);
    model.bytes[217]=1-Math.trunc(f(f(f(3-f(t*2))*f(t*t))*-125));
    if(duration<=0)model.flags|=1;
   };
  }
 }
 private strike(pattern:number,clock:NativeWorldClock){
  const arm=this.actor.attachments[2]?.model;
  if(!arm)throw Error('Native 01A863 Big Bang attack bone owner unavailable');
  const from=this.bone(this.model,0,[0,f(3.6),0],clock),to=this.bone(arm,0,[0,-1.75,0],clock);
  this.hitCapsules(to,from,5);
  this.bindings.cue(576,100+pattern);
  this.shake(.05,45+pattern);
  const position:WorldPoint=[f(from[0]+f(f(to[0]-from[0])*f(.8))),f(from[1]+f(f(to[1]-from[1])*f(.8))),-5.5];
  this.bindings.effect(160,position,3);
 }
 private hitCapsules(from:WorldPoint,to:WorldPoint,radius:number,source=this.actor){
  const hit=new Set<NativePoolActor>();
  for(const {actor:target,impact} of nativeCapsuleContacts(this.pool.actors,source,from,to,radius,1,0,0)){
   if(target.stageFlags&1||!(target.flags&1)||hit.has(target))continue;
   hit.add(target);
   target.word(1368,1);target.word(1370,8);target.bytes[1372]=1;
   target.hitSource={actor:source,generation:source.allocationGeneration};
   target.stageFlags|=8;
   impact.forEach((n,i)=>target.float(40+4*i,n));
   target.word(38,target.u16(36));target.word(36,1);
  }
  const player=this.pool.lifecycle.players.player;
  return player instanceof NativePoolActor&&hit.has(player);
 }
 private shake(strength:number,ticks:number,frequency=.7){
  const {globals}=this.bindings,amplitude=f(strength);
  if(globals.readDword(0x802d24,true)<=128||globals.readFloat(0x802d1c)<=amplitude){
   globals.float(0x802d1c,amplitude);globals.float(0x802d20,frequency);
   globals.dword(0x802d24,32*ticks);globals.dword(0x802d28,32*ticks);
  }
 }
 private advanceLaser(clock:NativeWorldClock){
  const work=this.actor.workView,pattern=work.getUint8(154),channel=this.model.channels[0]!;
  const [start,loop,end]=laserClips[pattern];
  if(work.getUint16(152,true)===1){
   const timer=Math.max(0,work.getInt16(148,true)-clock.integerDelta);
   work.setInt16(148,timer,true);
   if(timer)return;
   work.setUint16(152,0,true);this.setWeakPoint(4);
   this.windup?.stop();this.windup=undefined;
   this.request(108,true);
   this.makeBeams(pattern);
   this.bindings.cue(575);
   return;
  }
  if((channel.flags&4)&&(channel.commands&0x200000))this.strike(pattern,clock);
  if(channel.clip===108&&(channel.flags&1))this.request(start,true);
  const reaction=work.getInt8(113);
  if(reaction>0){this.enterStagger(14,reaction);return;}
  if(channel.clip===start&&(channel.flags&1)){
   this.request(loop);
   work.setInt16(148,0,true);
  }else if(channel.clip===loop){
   work.setUint8(120,4);
   const elapsed=work.getInt16(148,true)+clock.integerDelta;
   work.setInt16(148,elapsed,true);
   if(elapsed>=32*this.parameter(5472)){this.request(end,true);work.setInt16(148,3840,true);}
  }else if(channel.clip===end){
   work.setUint8(120,4);
   work.setInt16(148,Math.max(0,work.getInt16(148,true)-clock.integerDelta),true);
   if(channel.flags&1)this.idle();
  }
 }
 /** 01B870 posts the first stagger flag and retains the weak-point marker
  * until the common 01E7A0 exit. The variant comes from channel history. */
 private enterStagger(action:13|14,reaction:number){
  const {actor}=this,work=actor.workView;
  this.releaseBeams();
  this.releaseSweep();
  this.releaseHeldBombs();
  work.setInt8(113,-reaction);
  work.setUint16(144,action,true);work.setUint8(125,work.getUint8(125)+1);
  const flags=work.getUint8(176);
  if(!(flags&2)){work.setUint8(176,flags|2);this.bindings.flag(1482);}
  actor.stageFlags|=1;
  const previous=this.model.channels[0]!.previousClip;
  this.request(action===13?126:previous===110?135:previous===141?143:previous===145?147:126);
  this.marker.model!.flags&=~1;
  work.setUint16(152,100,true);work.setInt16(148,0,true);
 }
 /** 01D490 creates the marker only after the authored 60-tick warning.
  * Its own 01CE50 callback moves PTCL157 and never advances the boss clip. */
 private makeSweep(player:NativePoolActor){
  const playerModel=player.model,actors=this.pool.lifecycle;
  if(!playerModel)throw Error('Native 01D490 Big Bang player model unavailable');
  const actor=this.pool.allocate(309,1);
  if(!actor?.model)throw Error('Native 01D490 Big Bang sweep model unavailable');
  const model=actor.model,resource=model.resource?.model;
  if(!resource||!('uvAnimation' in resource)||!resource.uvAnimation?.setTrackOffset(1,4096,0)){
   actors.release(actor);
   throw Error('Native 01D490 Big Bang sweep UV track unavailable');
  }
  const [x,y,z]=playerModel.position;
  this.placement.place(actor,[x,y,f(z+1)],0);
  model.scaleZ=100;model.flags|=0x41;
  const sweep:NonNullable<NativeBigBangController<T>['sweep']>={actor};
  this.sweep=sweep;
  actor.workView.setInt16(28,1440,true);
  actor.update=(_actor,clock)=>{
   const work=actor.workView,timer=work.getInt16(28,true);
   if(timer){
    const remaining=Math.max(0,timer-clock.integerDelta);
    work.setInt16(28,remaining,true);
    if(!remaining)sweep.emitter=this.bindings.effect(157,this.bone(this.model,8,[0,-.0625,0],clock),1);
   }
   if(sweep.emitter?.alive())sweep.emitter.move(this.bone(this.model,8,[0,-.0625,0],clock));
   if(sweep.elapsed!==undefined)this.projectSweep(sweep,model,clock);
  };
 }
 /** 01AD70 samples four points across the fixed tick. 01E5A0 advances the
  * RNG but stores pattern 1 regardless of the draw. */
 private projectSweep(sweep:NonNullable<NativeBigBangController<T>['sweep']>,model:NativeActorModel,clock:NativeWorldClock){
  const arena=this.arena;
  if(!arena?.live)throw Error('Native 01AD70 Big Bang arena owner released');
  const elapsed=sweep.elapsed!,quarter=f(clock.floatingDelta*.25);
  let time=elapsed,point:WorldPoint=[0,0,0];
  for(let i=0;i<4;i++){
   const ratio=f(time/2880),t=sweep.direction===1?f(1-ratio):ratio;
   const angle=f(f(f(f(t*300)*f(2*Math.PI))/360)+f(2.0943951023931953));
   point=[f(f(Math.cos(angle))*14),f(f(f(f(Math.sin(angle))*7)-10)-3),f(-7.45)];
   arena.append(point);
   time=f(time+quarter);
  }
  const next=f(elapsed+clock.floatingDelta);
  if(next>2880){sweep.elapsed=undefined;model.flags|=1;return;}
  sweep.elapsed=next;
  const position=this.bone(this.model,8,[0,0,0],clock);
  for(let i=0;i<3;i++)model.position[i]=position[i];
  const x=f(position[0]-point[0]),y=f(position[1]-point[1]),z=f(position[2]-point[2]);
  const horizontal=f(Math.hypot(x,y));
  model.heading=f(Math.atan2(-y,-x));
  model.float(128,f(f(Math.atan2(z,horizontal))+f(Math.PI/2)));
  model.float(120,4);model.scaleZ=f(Math.hypot(horizontal,z));model.flags&=~1;
 }
 private advanceSweep(clock:NativeWorldClock,player:NativePoolActor){
  const work=this.actor.workView,channel=this.model.channels[0]!;
  if(work.getUint16(152,true)===1){
   const timer=Math.max(0,work.getInt16(148,true)-clock.integerDelta);
   work.setInt16(148,timer,true);
   if(timer)return;
   work.setUint16(152,2,true);
   const direction=this.bindings.random.inclusive(0,1);
   work.setUint8(146,direction);
   this.windup?.stop();this.windup=undefined;
   this.setWeakPoint(2);
   this.request(sweepClips[direction][0],true);
   this.makeSweep(player);
   return;
  }
  const reaction=work.getInt8(113);
  if(reaction>0){this.enterStagger(13,reaction);return;}
  const direction=work.getUint8(146),[start,project,hold,end]=sweepClips[direction];
  if(channel.clip===start){
   work.setUint8(120,4);
   if(channel.flags&1){
    this.request(project,true);
    work.setInt16(148,1920,true);work.setInt16(150,7680,true);
   }
  }else if(channel.clip===project){
   work.setUint8(120,4);
   const timer=work.getInt16(148,true);
   if(timer){
    const remaining=Math.max(0,timer-clock.integerDelta);
    if(!remaining){
     const arena=this.arena,sweep=this.sweep;
     if(!arena?.live||!sweep)throw Error('Native 01E5A0 Big Bang sweep projection owner unavailable');
     this.bindings.random.inclusive(1,4);
     sweep.elapsed=0;sweep.direction=direction;
     this.bindings.cue(567);
     arena.showHazard(this.bindings.random.inclusive(0,1));
     this.bindings.cue(568);
    }
    work.setInt16(148,remaining,true);
   }
   if(channel.flags&1){
    if(!this.arena?.live)throw Error('Native 02D2C0 Big Bang floor owner unavailable');
    this.arena.startHazard();this.bindings.cue(569);
    work.setInt16(150,5760,true);this.request(hold,true);
   }
  }else if(channel.clip===hold){
   work.setUint8(120,4);
   const remaining=Math.max(0,work.getInt16(150,true)-clock.integerDelta);
   work.setInt16(150,remaining,true);
   if(!remaining){this.arena?.stopHazard();this.request(end,true);}
  }else if(channel.clip===end&&(channel.flags&1)){
   this.idle();
  }
 }
 /** 01B9F0/01D990. The bomb uses the ordinary shootable-object mailbox
  * when released. PCHR84's other launcher does not own this lease. */
 private startBombAttack(clock:NativeWorldClock){
  const b=this.bindings,work=this.actor.workView;
  work.setUint16(144,10,true);work.setUint16(152,1,true);
  work.setInt16(148,1920,true);work.setUint8(172,0);
  if(this.model.channels[0]!.clip!==100)this.request(100);
  const warning=this.bone(this.model,8,[0,-.25,0],clock);
  b.cue(565);
  const before=b.effect(153,warning,1);
  this.releaseHeldBombs();
  try{this.createBomb(clock,0);}
  finally{before?.cancelBeforeUpdate();}
  b.cue(565);this.windup=b.effect(154,warning,1);
 }
 private createBomb(clock:NativeWorldClock,side:0|1|2){
  const {pool,bindings:b}=this;
  b.cue(570,side?20:100);
  const actor=pool.allocate(84,0);
  if(!actor?.model||!actor.physics)throw Error('Native 01D990 Big Bang bomb allocation failed');
  let marker:NativePoolActor|null=null,bomb:BigBangBomb|undefined;
  try{
   marker=pool.allocate(270,1);
   if(!marker?.model)throw Error('Native 01D9EF Big Bang bomb marker allocation failed');
   const {model,physics:body}=actor;
   body.flags|=0x93;
   this.placement.place(actor,[side===1?-.5:side===2?.5:0,side?-3.5:-2.75,0],0);
   model.parent=this.actor.attachments[2]?.model??null;
   if(!model.parent)throw Error('Native 01DA5D Big Bang bomb arm unavailable');
   model.word(224,side?0:-1);model.heading=f(Math.PI);model.float(128,f(-Math.PI/2));
   if(side)model.float(132,f((side===1?-1:1)*Math.PI*5/9));
   marker.model.parent=model;
   for(let i=0;i<body.view.getInt32(1584,true);i++)body.float(1400+4*i,f(body.f32(1400+4*i)*f(7.5)));
   const speed=f(this.parameter(side?5548:5540)/1000);
   bomb={actor,generation:actor.allocationGeneration,marker,markerGeneration:marker.allocationGeneration,side,wavePhase:0,waveAmplitude:1,
    phase:'carried',speed:speed>0?speed:1,charge:0,ticks:0,hits:0,cooldown:0};
   this.bombs.add(bomb);
   actor.update=(_actor,sample)=>this.advanceBomb(bomb!,sample);
   this.growBomb(bomb,clock);
   bomb.cloud=b.effect(158,this.bombEffectPoint(actor,clock),7.5);
   return bomb;
  }catch(error){
   if(bomb)this.releaseBomb(bomb);
   else{if(marker)pool.lifecycle.release(marker);pool.lifecycle.release(actor);}
   throw error;
  }
 }
 private growBomb(bomb:BigBangBomb,clock:NativeWorldClock){
  if(bomb.charge>=60)return;
  const model=bomb.actor.model!,part=f((bomb.charge=Math.min(60,f(bomb.charge+clock.normalizedDelta)))/60);
  const scale=f(f(part*part)*f(model.i16(224)<0?7.5:1));
  model.float(120,scale);model.scaleZ=scale;model.flags&=~0x1000;
 }
 private bombEffectPoint(actor:NativePoolActor,clock:NativeWorldClock):WorldPoint{
  const p=this.bone(actor.model!,0,[0,0,0],clock);
  p[2]=f(p[2]-3);
  return p;
 }
 private advanceBombAttack(clock:NativeWorldClock,player:NativePoolActor){
  const work=this.actor.workView,channel=this.model.channels[0]!,b=this.bindings;
  let bomb:BigBangBomb|undefined;
  for(const candidate of this.bombs)if(candidate.phase==='carried'&&!candidate.side){bomb=candidate;break;}
  if(bomb){
   const carried=bomb.actor.model!,target=player.physics?.position;
   if(!carried.parent||!target)throw Error('Native 01A167 Big Bang bomb aiming owner unavailable');
   const position=this.bone(carried.parent,-1,[...bomb.actor.physics!.position],clock);
   carried.heading=f(Math.atan2(f(target[1]-position[1]),f(target[0]-position[0])));
   carried.float(128,0);carried.float(132,0);carried.flags&=~0x1000;
  }
  const stage=work.getUint16(152,true);
  if(stage===1){
   const remaining=Math.max(0,work.getInt16(148,true)-clock.integerDelta);
   work.setInt16(148,remaining,true);
   if(!remaining){work.setUint16(152,0,true);this.setWeakPoint(3);this.windup?.stop();this.windup=undefined;this.request(105,true);}
   return;
  }
  if(stage===10){
   work.setUint8(120,4);
   const reaction=work.getInt8(113);
   if(reaction>0){this.enterStagger(13,reaction);return;}
  }
  if(channel.clip===105){
   work.setUint16(152,10,true);
   if(channel.flags&1)this.request(106,true);
  }else if(channel.clip===106){
   work.setUint16(152,10,true);
   if(channel.flags&4){
    if(channel.commands&0x1000000)b.cue(571);
    if(channel.commands&0x200000){
     this.publishBombLaunch();
     if(!bomb)throw Error('Native 01A38E Big Bang bomb no longer held');
     this.launchBomb(bomb,clock);
    }
   }
   if(channel.flags&1){this.request(0);work.setInt16(148,1920,true);}
  }else if(channel.clip===0){
   work.setUint8(120,4);
   if(!work.getUint8(172)){
    const remaining=Math.max(0,work.getInt16(148,true)-clock.integerDelta);
    work.setInt16(148,remaining,true);
    if(!remaining)this.request(107,true);
   }
   work.setUint8(172,0);
  }else if(channel.clip===107){
   work.setUint16(152,0,true);
   if(channel.flags&1)this.idle();
  }
 }
 private publishBombLaunch(){
  const work=this.actor.workView,flags=work.getUint8(176);
  if(!(flags&4)){work.setUint8(176,flags|4);this.bindings.flag(1483);}
 }
 private launchBomb(bomb:BigBangBomb,clock:NativeWorldClock){
  const {actor}=bomb,model=actor.model!,body=actor.physics!;
  const position=this.bone(model.parent!,Math.abs(model.i16(224)),[...body.position],clock);
  actor.flags|=0x4400;model.parent=null;model.word(224,Math.abs(model.i16(224)));
  // 01BDAC–01BDC2 updates body XYZ. The world step publishes the model
  // position and samples ground from the existing body state.
  for(let axis=0;axis<3;axis++)body.position[axis]=position[axis];
  body.flags&=~0x80;model.flags=(model.flags|0x40)&~0x1000;
  model.float(120,7.5);model.scaleZ=7.5;model.float(128,bomb.side?f(-Math.PI/3):0);
  if(bomb.side){model.heading=this.model.heading;model.float(132,0);}
  bomb.phase='homing';
  const actors=this.pool.lifecycle;
  bomb.loop=this.bindings.bombLoop?.(()=>{
   const player=actors.players.player;
   if(!(player instanceof NativePoolActor)||!player.physics||!actors.owns(actor)||actor.allocationGeneration!==bomb.generation||!actor.physics)return 5;
   const distance=bombDistance(bombVector(player.physics.position,actor.physics.position));
   const fraction=distance<20?1:distance>200?0:f(1-f(f(distance-20)/180));
   return Math.trunc(f(fraction*fraction)*95+5);
  });
 }
 private releaseHeldBombs(){
  for(const bomb of this.bombs)if(bomb.phase==='carried')this.releaseBomb(bomb);
 }
 private releaseBomb(bomb:BigBangBomb){
  this.bombs.delete(bomb);bomb.cloud?.stop();bomb.loop?.stop();
  const {actor,marker}=bomb,actors=this.pool.lifecycle;
  if(actors.owns(marker)&&marker.allocationGeneration===bomb.markerGeneration)actors.release(marker);
  if(actors.owns(actor)&&actor.allocationGeneration===bomb.generation)actors.release(actor);
 }
 private bombVolume(from:WorldPoint,to:WorldPoint){
  const dx=f(to[0]-from[0]),dy=f(to[1]-from[1]);
  const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
  const fraction=distance<10?1:f(1-Math.max(f(.05),Math.min(f(.95),f(f(distance-10)/200))));
  return Math.trunc(f(f(fraction*fraction)*100));
 }
 private advanceBomb(bomb:BigBangBomb,clock:NativeWorldClock){
  const b=this.bindings,{actor}=bomb,body=actor.physics!,model=actor.model!,actors=this.pool.lifecycle;
  if((b.bombEnabled&&!b.bombEnabled())||!actors.owns(bomb.marker)||bomb.marker.allocationGeneration!==bomb.markerGeneration){this.releaseBomb(bomb);return;}
  const player=actors.players.player;
  if(!(player instanceof NativePoolActor)||!player.physics)throw Error('Native 01CEF0 Big Bang bomb player unavailable');
  bomb.cooldown=Math.max(0,bomb.cooldown-clock.integerDelta);
  if(bomb.cloud?.alive())bomb.cloud.move(this.bombEffectPoint(actor,clock));
  if(bomb.phase==='carried'){this.growBomb(bomb,clock);return;}
  const work=this.actor.workView;
  work.setUint8(172,work.getUint8(172)+1);
  if(actor.u16(36)===1){
   const selection=actor.u16(1370);
   actor.stageFlags&=~8;actor.word(38,1);actor.word(36,0);
   if(!bomb.cooldown&&bomb.phase!=='returned'){
    b.cue(574,this.bombVolume(body.position,player.physics.position));
    if(selection===3){
     bomb.hits++;bomb.cooldown=1920;
     if(bomb.hits>=this.parameter(5488)){bomb.phase='returned';bomb.ticks=28800;}
    }
   }
  }
  if(bomb.phase==='returned'){this.returnBomb(bomb,clock,player.physics.position);return;}
  bomb.ticks+=clock.integerDelta;
  const [x,y,z]=model.position;
  if(bomb.ticks>=(bomb.side?24960:19200)){
   b.effect(159,[x,y,f(z+1.5)],.5);this.releaseBomb(bomb);return;
  }
  if(bomb.side&&body.contactFlags&12){
   b.effect(159,[x,y,f(z+1.5)],.5);this.releaseBomb(bomb);return;
  }
  const hit=this.hitCapsules([x,y,z],[x,y,z],2.5,actor);
  if(hit||body.contactFlags&4){
   if(hit)b.cue(573,this.bombVolume(body.position,player.physics.position));
   b.effect(159,[x,y,f(z-2.5)],1);this.releaseBomb(bomb);return;
  }
  if(bomb.side){this.moveSideBomb(bomb,player.physics.position,clock);return;}
  const [px,py,pz]=player.physics.position,delta=bombVector([px,py,f(f(pz+2.5)+1)],body.position);
  if(bombDistance(bombVector(player.physics.position,body.position))<1){b.effect(159,[x,y,f(z+1.5)],.5);this.releaseBomb(bomb);return;}
  model.heading=f(Math.atan2(delta[1],delta[0]));
  const step=f(f(bomb.speed*f(.12))*clock.normalizedDelta);
  body.pendingMovement[0]=f(f(Math.cos(model.heading))*step);
  body.pendingMovement[1]=f(f(Math.sin(model.heading))*step);
  if(body.position[2]>-6){
   const length=bombDistance(delta),pitch=bombFacing(model.f32(128),length?f(-delta[2]/length):0,f(f(clock.normalizedDelta*f(Math.PI/180))*f(.6)));
   model.float(128,pitch);
   body.pendingMovement[2]=f(f(step*pitch)*f(-4.2));
  }
 }
 /** 01C9E0 uses the shorter horizontal bearing distance for its authored
  * spread and an independent cycle for the vertical offset. */
 private moveSideBomb(bomb:BigBangBomb,player:WorldPoint,clock:NativeWorldClock){
  const body=bomb.actor.physics!,model=bomb.actor.model!;
  const target:WorldPoint=[player[0],player[1],f(player[2]+1.5)];
  const delta=bombVector(target,body.position),dx=delta[0],dy=delta[1];
  const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
  if(distance<1.5){
   const [x,y,z]=model.position;
   this.bindings.effect(159,[x,y,f(z+1.5)],.5);this.releaseBomb(bomb);return;
  }
  const bias=f(Math.min(1,Math.max(0,f(f(distance-30)/200)))),direction=bomb.side===1?-1:1;
  model.heading=f(f(Math.atan2(dy,dx))+f(direction*f(bias*f(Math.PI/15))));
  const vertical=f(delta[2]/bombDistance(delta));
  model.float(128,-vertical);
  const step=f(f(bomb.speed*f(bomb.side===1?.45:.5))*clock.normalizedDelta);
  body.pendingMovement[0]=f(f(Math.cos(model.heading))*step);
  body.pendingMovement[1]=f(f(Math.sin(model.heading))*step);
  const oldPhase=bomb.wavePhase,interval=f(1-bias);
  bomb.wavePhase=f(oldPhase+f(clock.normalizedDelta+f(f(interval*clock.normalizedDelta)*interval)));
  if(bomb.wavePhase>120){bomb.wavePhase=0;bomb.waveAmplitude=f(f(bias*f(.9))+f(.1));}
  const wave=(phase:number)=>f(Math.sin(f(f(phase/120)*f(2*Math.PI))));
  const shift=f(f(wave(bomb.wavePhase)-wave(oldPhase))*f(bomb.waveAmplitude*-10));
  body.pendingMovement[2]=f(f(vertical*step)+f(direction*shift));
 }
 /** 01C530 borrows the same weak-point test that handles player rounds. */
 private returnBomb(bomb:BigBangBomb,clock:NativeWorldClock,player:WorldPoint){
  const {actor}=bomb,b=this.bindings,body=actor.physics!,model=actor.model!;
  const point:WorldPoint=[...model.position];
  const contacts=nativeCapsuleContacts(this.pool.actors,actor,point,point,2.5,12,0,0);
  for(const contact of contacts){
   if(contact.actor.id!==121&&(contact.actor.id!==118||contact.region!==1))continue;
   const damage=this.parameter(5480),tuning=nativeBigBangTuning(b.params,b.paramBase);
   const damaged=applyNativeBigBangWeakPoint(this.actor,3,damage,tuning,b.flag);
   if(damaged)b.weakPointSurface?.(this.actor);
   // The PCHR84 receiver emits its own burst before the returning shell's impact.
   b.effect(159,point,damaged?4:.5);
   b.cue(573,this.bombVolume(body.position,player));b.effect(159,point,2);
   this.releaseBomb(bomb);return;
  }
  const delta=bombVector(this.bone(this.model,8,[0,0,0],clock),body.position),length=bombDistance(delta);
  if(!length)return;
  model.float(128,f(-delta[2]/length));
  const step=f(f(.4)*clock.normalizedDelta);
  for(let i=0;i<3;i++)body.pendingMovement[i]=f(f(delta[i]/length)*step);
 }
 private advanceStagger(clock:NativeWorldClock,player:NativePoolActor){
  const work=this.actor.workView,channel=this.model.channels[0]!,stage=work.getUint16(152,true);
  if(stage===100){
   if(channel.flags&1){this.bindings.cue(1175);this.request(127,true);work.setUint16(152,0,true);}
   return;
  }
  if(channel.clip===127&&(channel.flags&1)){
   this.request(128,true);
   work.setUint16(152,1,true);
   this.arena?.prepareUpperLanding();
   return;
  }
  if(stage===1){
   work.setUint8(120,4);
   const elapsed=work.getInt16(148,true)+clock.integerDelta;
   work.setInt16(148,elapsed,true);
   if(elapsed>=9600){work.setUint16(152,2,true);this.request(129);}
   const position=player.physics?.position;
   if(!position)throw Error('Native 019751 Big Bang player body unavailable');
   const distance=planarDistance(position,this.bone(this.model,10,[0,0,0],clock));
   if(distance<14){
    if(!this.arena?.live)throw Error('Native 01979A Big Bang arena unavailable');
    if(this.arena.beginInteraction(player,1)){
     work.setUint16(152,10,true);work.setInt16(148,19200,true);
     this.actor.stageFlags&=~1;
    }
   }
  }else if(stage===2){
   work.setUint8(120,4);
   if(channel.flags&1)this.idle();
  }else if(stage===10){
   work.setUint8(120,4);
   if(work.getUint8(73)){
    if(!this.bindings.bombEnabled)throw Error('Native 01981F Big Bang enemy manager unavailable');
    if(this.bindings.bombEnabled()){work.setInt16(148,0,true);work.setUint8(73,0);}
    return;
   }
   const remaining=work.getInt16(148,true)-clock.integerDelta;
   work.setInt16(148,remaining,true);
   if(remaining>=512)work.setUint8(72,1);
   if(remaining<=0){
    if(!this.arena?.live)throw Error('Native 019889 Big Bang arena unavailable');
    if(this.arena.beginInteraction(player,2)){
     work.setUint16(152,11,true);work.setInt16(148,640,true);
    }else work.setInt16(148,1,true);
   }
  }else if(stage===11){
   const remaining=work.getInt16(148,true)-clock.integerDelta;
   work.setInt16(148,remaining,true);
   if(remaining<=0){this.request(129);work.setUint16(152,2,true);}
  }
 }
 private counterArm(){
  const arm=this.actor.attachments[2];
  if(!arm?.model)throw Error('Native 01B940 Big Bang counter arm unavailable');
  return arm;
 }
 private startArmCounter(){
  const {actor}=this,work=actor.workView,arm=this.counterArm();
  this.request(120,true);
  work.setUint16(144,11,true);work.setUint16(152,0,true);work.setUint8(173,0);
  work.setInt16(148,0,true);work.setInt16(150,0,true);
  this.model.dword(248,this.model.u32(248)&~0x40000);
  this.head.dword(248,this.head.u32(248)&~0x40000);
  arm.model!.dword(248,arm.model!.u32(248)|0x40000);
 }
 /** 019990 follows the actual 120/121/122 motion markers and publishes the
  * posed collision segment to the same player hit mailbox as the laser. */
 private advanceArmCounter(clock:NativeWorldClock,player:NativePoolActor){
  const work=this.actor.workView,channel=this.model.channels[0]!,arm=this.counterArm(),armModel=arm.model!;
  const {globals,cue,effect,armSurface,random}=this.bindings;
  if(channel.clip===120){
   if(channel.flags&1){
    cue(581);this.shake(.04,420);armSurface?.startArm(arm);
    this.armCharge=effect(161,this.bone(armModel,0,[0,-2.45,.5],clock),1);
    this.request(121);
   }
   return;
  }
  if(this.armCharge?.alive())this.armCharge.move(this.bone(armModel,0,[0,-2.45,.5],clock));
  if(channel.clip===121){
   const elapsed=work.getInt16(148,true)+clock.integerDelta;
   work.setInt16(148,elapsed,true);
   if(elapsed>=9600){this.request(122);cue(582);work.setUint8(173,1);work.setInt16(148,0,true);}
   return;
  }
  // 019B73 ages both timers after the early windup branches.
  for(const at of [148,150]){
   const timer=work.getInt16(at,true);
   if(timer<=0)continue;
   const remaining=Math.max(0,timer-clock.integerDelta);
   work.setInt16(at,remaining,true);
   if(!remaining){
    if(at===148)this.arena?.setCounterView(false);
    globals.word(0x802bea,128);
   }
  }
  if(!player.model||!player.physics)throw Error('Native 019C68 Big Bang counter target unavailable');
  if(channel.clip===122&&(channel.flags&4)){
   const commands=channel.commands,form=globals.readWord(0x7b9364),hero=form>=1&&form<=3;
   const isPrimaryPlayer=player.characterId===1&&hero; // 058070 reads actor+64 and the saved form.
   if(commands&0x1000000){
    work.setUint8(173,0);
    globals.dword(0x7ebba0,globals.readDword(0x7ebba0)|0x8000000);
    if(!hero||player.u16(36)===19){
     player.word(38,player.u16(36));player.word(36,0);
     if(!hero)player.workView.setUint32(100,player.workView.getUint32(100,true)|0x80000000,true);
    }
    if(!isPrimaryPlayer){
     if(!this.arena?.live)throw Error('Native 019C96 Big Bang counter arena unavailable');
     this.arena.setCounterView(true);work.setInt16(148,2400,true);
    }
   }
   if(commands&0x2000000){
    const heading=f(f(this.model.heading+f(Math.PI))+f(Math.PI/6));
    this.model.heading=nativeWrapAngle(heading);
    const turn=this.model.heading>=f(1.3962634)&&
     (this.model.heading>f(1.8325958)||(random.nextUint32()&1))?1:-1;
    player.model.heading=f(heading+f(turn*f(Math.PI/2)));
    globals.dword(0x7ebba0,globals.readDword(0x7ebba0)&~0x8000000);
    if(!hero){player.word(38,player.u16(36));player.word(36,25);}
    if(!isPrimaryPlayer)this.bindings.landingDistortion('counter');
   }
   if(commands&0x200000){
    cue(583);work.setUint16(152,1,true);this.shake(.05,45);
    if(!isPrimaryPlayer){
     work.setInt16(150,160,true);
     globals.word(0x802bea,32);
     this.armCharge?.stop();this.armCharge=undefined;
     cue(584);this.request(125,true);
     const [x,y,z]=player.model.position;
     effect(164,[x,y,f(z+1.5)],5);
     return;
    }
    const to=this.bone(armModel,0,[0,-1.75,0],clock);
    to[2]=-6;
    this.hitCapsules([...player.model.position],to,3);
    effect(162,[...player.model.position],2);
   }
  }
  if((channel.clip===122||channel.clip===125)&&(channel.flags&1)){
   work.setUint8(173,0);
   this.request(100);
  }
  if(work.getUint8(173)){
   const p=player.physics.position,b=this.actor.physics!.position,dx=f(p[0]-b[0]),dy=f(p[1]-b[1]);
   const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   const lead=f(f(Math.PI/18)*f(1-Math.min(1,Math.max(0,f(f(distance-37)/11)))));
   this.turnArmCounter(f(f(Math.atan2(dy,dx))+lead),clock);
  }else if(channel.clip===100&&!this.turnArmCounter(f(Math.PI/2),clock))this.idle();
 }
 private turnArmCounter(target:number,clock:NativeWorldClock){
  const distance=nativeAngleDifference(this.model.heading,target),limit=f(clock.normalizedDelta*f(Math.PI/180));
  const step=Math.abs(distance)<=f(Math.PI/1800)?0:Math.max(-limit,Math.min(limit,distance));
  this.model.heading=f(this.model.heading+step);
  return step;
 }
 private releaseArmCounter(){
  const arm=this.counterArm();
  this.armCharge?.stop();this.armCharge=undefined;
  arm.model!.dword(248,arm.model!.u32(248)&~0x40000);
  this.bindings.armSurface?.clearArm(arm);
  this.arena?.setCounterView(false);
  this.bindings.globals.word(0x802bea,128);
 }
 /** 01B670 and 0184D0 branch only after the shared landing clip. */
 private startRetreat(action:5|7,clock:NativeWorldClock){
  const {actor,model,head,bindings}=this;
  actor.workView.setUint16(144,action,true);
  model.dword(248,model.u32(248)|0x40000);
  head.dword(248,head.u32(248)|0x1040000);
  actor.physics!.maxDrop=100;
  this.request(112,true);
  this.windup?.stop();
  bindings.cue(565);
  this.windup=bindings.effect(156,this.bone(model,8,[0,-.25,0],clock),4);
  bindings.retreatSurface?.(actor);
 }
 private advanceRetreat(clock:NativeWorldClock){
  const {actor}=this,work=actor.workView,channel=this.model.channels[0]!;
  if(channel.clip===112&&(channel.flags&1)){
   this.request(113,true);
   this.windup?.stop();this.windup=undefined;
   this.setWeakPoint(1);
  }else if(channel.clip===113&&(channel.flags&1)){
   this.bindings.cue(578);
   this.beginRetreatJump(200);
  }else if(channel.clip===114){
   this.setHorizontalMovement(-work.getFloat32(168,true),clock);
   if(actor.physics!.contactFlags&3){
    this.bindings.cue(579);this.shake(.01,45,.8);
    this.request(115,true);
    this.bindings.landingDistortion('retreat');
   }
  }else if(channel.clip===115&&(channel.flags&1)){
   if(work.getUint16(144,true)===5)this.startReturn(6);
   else this.startSideBombAttack(clock);
  }
 }
 private beginRetreatJump(distance:number){
  const body=this.actor.physics!;
  this.request(114);
  const velocity=body.verticalVelocity=f(Math.sqrt(f(f(60*2)*body.gravity)));
  const airTime=f(f(f(2*velocity)/body.gravity)*f(.004166667));
  this.actor.workView.setFloat32(168,f(distance/f(airTime*60)),true);
 }
 /** 01BAC0 creates both 01D990 variants. 01A470 releases them on the same
  * motion marker and leaves the in-flight actor leases intact. */
 private startSideBombAttack(clock:NativeWorldClock){
  const work=this.actor.workView;
  work.setUint16(144,8,true);work.setUint16(152,0,true);work.setUint8(112,0);
  this.request(118,true);
  this.releaseHeldBombs();
  try{this.createBomb(clock,1);this.createBomb(clock,2);}
  catch(error){this.releaseHeldBombs();throw error;}
 }
 private advanceSideBombAttack(clock:NativeWorldClock){
  const work=this.actor.workView,channel=this.model.channels[0]!;
  work.setUint8(120,4);
  if(!work.getUint16(152,true)&&work.getUint8(112)){
   work.setUint16(152,1,true);this.setWeakPoint(3);work.setUint8(112,0);
  }
  if(channel.clip===118&&(channel.flags&1)){
   this.request(119,true);work.setUint16(148,1920,true);this.bindings.cue(571,20);
  }else if(channel.clip===119){
   if((channel.flags&4)&&(channel.commands&0x200000)){
    this.publishBombLaunch();
    for(const bomb of this.bombs)if(bomb.phase==='carried'&&bomb.side)this.launchBomb(bomb,clock);
   }
   if(channel.flags&1)this.startReturn(9);
  }else if(channel.clip===107&&(channel.flags&1))this.startReturn(9);
 }
 private startReturn(action:6|9){
  const work=this.actor.workView;
  work.setUint16(144,action,true);work.setInt16(148,0,true);work.setUint8(112,0);
  if(action===9)work.setUint16(152,Number(work.getUint8(118)===3),true);
  this.request(116);
 }
 /** 0190E0 and 018D40 share the return and the exposed 132–134 sequence.
  * Their speed, hit thresholds and stagger conditions are authored separately. */
 private advanceReturn(clock:NativeWorldClock,player:NativePoolActor){
  const {actor,model}=this,body=actor.physics!,work=actor.workView,channel=model.channels[0]!;
  const sideAttack=work.getUint16(144,true)===9;
  if(sideAttack&&!work.getUint16(152,true)&&work.getUint8(112)>=this.parameter(5492)){
   work.setUint16(152,1,true);this.setWeakPoint(3);work.setUint8(112,0);
  }
  if(channel.clip===116){
   work.setUint8(120,4);
   const x=work.getFloat32(48,true),y=work.getFloat32(52,true);
   const dx=f(body.position[0]-x),dy=f(body.position[1]-y),distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   const fraction=f(distance/200),hits=work.getUint8(112);
   body.float(1404,f(this.originalRadius+f(f(this.originalRadius*2)*fraction)));
   this.emitReturnFootstep(distance);
   if(distance>=f(clock.normalizedDelta*f(sideAttack?.57:.6))&&!(body.contactFlags&0x404)){
    const speed=sideAttack?f(f(.38)*f(this.parameter(5544)/1000)):
     f(f(.4)+f(f(f(fraction*f(.4))/(hits+1))*f(this.parameter(5536)/1000)));
    this.setHorizontalMovement(speed,clock);return;
   }
   body.position[0]=x;body.position[1]=y;
   const reaction=work.getInt8(113);
   if(reaction>0){this.enterStagger(13,reaction);return;}
   const expose=sideAttack?work.getUint16(152,true)===1&&!!hits:hits>=this.parameter(5476);
   if(expose){this.request(132,true);return;}
   this.bindings.effect(152,[f(2.62),f(-27.606),-5.5],5);
   this.bindings.cue(580);this.request(117,true);this.shake(.08,120);
   const center=player.model?.position;
   if(!center)throw Error('Native 0192CA Big Bang return player model unavailable');
   this.hitCapsules(center,center,3);
   return;
  }
  if(channel.clip===117&&(channel.flags&1))this.idle();
  const reaction=work.getInt8(113);
  if(reaction>0){this.enterStagger(13,reaction);return;}
  if(channel.clip===132){
   work.setUint8(120,4);
   if(channel.flags&1){this.request(133);work.setInt16(148,3840,true);}
  }else if(channel.clip===133){
   work.setUint8(120,4);
   const remaining=Math.max(0,work.getInt16(148,true)-clock.integerDelta);
   work.setInt16(148,remaining,true);
   if(!remaining)this.request(134,true);
  }else if(channel.clip===134&&(channel.flags&1))this.idle();
 }
 private emitReturnFootstep(distance:number){
  const channel=this.model.channels[0]!;
  if(!(channel.flags&4)||!(channel.commands&0x100))return;
  const v=f(1-Math.min(1,f(distance/400))),bias=f(v*f(v*v));
  this.bindings.cue(586,Math.trunc(f(Math.min(1,f(f(f(bias*f(.95))+f(.05))*f(1.2)))*100)));
  this.shake(f(f(bias*f(.04))+f(.002)),3-Math.trunc(f(bias*-21)));
 }
 /** 018770 holds the landing clip until the common body solver reports
  * contact; the end animation then starts the scripted return movement. */
 private advanceDefeat(clock:NativeWorldClock,player:NativePoolActor){
  const {actor}=this,body=actor.physics!,work=actor.workView,channel=this.model.channels[0]!;
  const {cue,effect,landingDistortion}=this.bindings;
  if(channel.clip===112&&(channel.flags&1))this.request(113,true);
  else if(channel.clip===113&&(channel.flags&1)){
   this.beginRetreatJump(100);cue(578);
  }else if(channel.clip===114){
   this.setHorizontalMovement(-work.getFloat32(168,true),clock);
   if(body.contactFlags&3){cue(579);this.shake(.01,45,.8);this.request(115,true);}
  }else if(channel.clip===115&&(channel.flags&1)){
   work.setUint16(144,16,true);
   this.request(116);this.head.channels[0]!.clip=35;
   landingDistortion('defeat');
  }else if(channel.clip===116){
   const x=work.getFloat32(48,true),y=work.getFloat32(52,true);
   const dx=f(body.position[0]-x),dy=f(body.position[1]-y),distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   this.emitReturnFootstep(distance);
   if(distance>=f(clock.normalizedDelta*f(.6))&&!(body.contactFlags&0x404)){
    this.setHorizontalMovement(f(.4),clock);return;
   }
   body.position[0]=x;body.position[1]=y;
   effect(152,[f(2.62),f(-27.606),-5.5],5);
   cue(580);this.request(117,true);this.shake(.08,120);
   player.word(38,player.u16(36));player.word(36,24);
   const chaser=this.pool.lifecycle.players.chasers[0];
   if(chaser instanceof NativePoolActor){chaser.word(38,chaser.u16(36));chaser.word(36,11);}
  }
 }
 private setHorizontalMovement(speed:number,clock:NativeWorldClock){
  const {heading}=this.model,move=this.actor.physics!.pendingMovement;
  move[0]=f(f(f(Math.cos(heading))*speed)*clock.normalizedDelta);
  move[1]=f(f(f(Math.sin(heading))*speed)*clock.normalizedDelta);
 }
 /** 01D890 calls 01D6E0 on the emission timer. Its separate sound timer
  * ages on every tick, and distance attenuation uses only the two floor axes. */
 private advanceSmoke(level:number,clock:NativeWorldClock,player:NativePoolActor){
  const {workView:work,physics}=this.actor;
  const {cue,effect,random}=this.bindings;
  const range=smokeIntervals[level-1];
  if(!range||!player.physics)throw Error('Native 01D890 Big Bang smoke state unavailable');
  const sound=Math.max(0,work.getInt16(184,true)-clock.integerDelta);
  const emission=work.getInt16(186,true)-clock.integerDelta;
  work.setInt16(184,sound,true);work.setInt16(186,emission,true);
  if(emission>0)return;
  if(!sound){
   const p=player.physics.position,b=physics!.position,dx=f(b[0]-p[0]),dy=f(b[1]-p[1]);
   const distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
   const t=distance<10?0:f(Math.max(.05,Math.min(.95,f(f(distance-10)/200))));
   const a=f(1-t),attenuation=f(f(a*a)*.5);
   cue(1174,Math.trunc(f(f(random.float(.1,.5)*attenuation)*100)));
   work.setInt16(184,32*(60+random.inclusive(1,60)),true);
  }
  const angle=f(f(f(random.inclusive(-60,60)*f(2*Math.PI))/360)+f(Math.PI/2));
  const local:WorldPoint=[f(f(Math.cos(angle))*-2),f(f(Math.sin(angle))*-2),f(random.float(0,1)*f(1.9))];
  const position=this.bone(this.model,5,local,clock),scale=this.model.f32(120);
  const size=f(f(f(random.float(0,1+level*.5)+.5)*scale)/7.5);
  position[2]=f(position[2]+f(f(scale*1.5)/7.5));
  effect(177,position,size);
  work.setInt16(186,32*(8+random.inclusive(range[0],range[1])),true);
 }
 private advance(clock:NativeWorldClock){
  const player=this.pool.lifecycle.players.player;
  if(!player)return;
  const {workView:work,physics}=this.actor,warning=work.getInt32(180,true);
  if(warning){
   const remaining=Math.max(0,warning-clock.integerDelta);
   work.setInt32(180,remaining,true);
   if(!remaining&&work.getInt16(96,true)===work.getInt16(98,true)&&!(work.getUint8(176)&1)){
    work.setUint8(176,work.getUint8(176)|1);this.bindings.flag(1481);
   }
  }
  this.advanceWeakPointDisplay(clock);
  if(this.windup?.alive())this.windup.move(this.bone(this.model,8,[0,-.25,0],clock));
  physics!.float(1404,this.originalRadius);
  const smoke=work.getUint8(114);
  if(smoke){
   if(!(player instanceof NativePoolActor))throw Error('Native 01D890 Big Bang player owner unavailable');
   this.advanceSmoke(smoke,clock,player);
  }
  const exposure=work.getUint8(120);
  if(exposure)work.setUint8(120,exposure-1);
  work.setUint8(72,0);
  const action=work.getUint16(144,true);
  if(action===0){
   work.setUint8(154,255);
   physics!.halfX=physics!.halfY=6;
   this.idle();
  }else if(action===1){
   const elapsed=work.getInt16(148,true)+clock.integerDelta;
   work.setInt16(148,elapsed,true);
   if(elapsed>=1920)this.selectAttack(clock);
  }else if(action===3)this.advanceLaser(clock);
  else if(action===5||action===7)this.advanceRetreat(clock);
  else if(action===8)this.advanceSideBombAttack(clock);
  else if(action===4||action===6||action===9||action===10||action===11||action===13||action===14||action===15||action===16){
   if(!(player instanceof NativePoolActor))throw Error('Native 0195A0 Big Bang player owner unavailable');
   if(action===4)this.advanceSweep(clock,player);
   else if(action===6||action===9)this.advanceReturn(clock,player);
   else if(action===10)this.advanceBombAttack(clock,player);
   else if(action===11)this.advanceArmCounter(clock,player);
   else if(action===15||action===16)this.advanceDefeat(clock,player);
   else this.advanceStagger(clock,player);
  }
  else throw Error('Native 01D080 Big Bang action '+action+' unavailable');
 }
 private releaseBeams(){
  for(const actor of this.beams)this.pool.lifecycle.release(actor);
  this.beams.length=0;
 }
 private releaseSweep(){
  const sweep=this.sweep;
  if(!sweep)return;
  if(this.arena?.live)this.arena.stopHazard();
  sweep.emitter?.stop();
  this.pool.lifecycle.release(sweep.actor);
  this.sweep=undefined;
 }
 dispose(){
  this.windup?.stop();this.windup=undefined;
  this.releaseBeams();
  this.releaseSweep();
  for(const bomb of this.bombs)this.releaseBomb(bomb);
  if(this.actor.workView.getUint16(144,true)===11)this.releaseArmCounter();
  this.arena?.dispose();
  this.pool.lifecycle.release(this.marker);
 }
 releaseActor=()=>this.releaseBody();
}
