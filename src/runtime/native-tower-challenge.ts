import {NativePoolActor,type NativeActorBody,type NativeActorPool} from './native-actor-pool.ts';
import {NativeBodySolver,nativePhysicsBootConfiguration} from './native-body-solver.ts';
import {NativeBodyFloorProbe} from './native-body-floor.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {writeNativeScriptFlag,type NativeScriptGlobals} from './native-script-globals.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';
import {nativeAngleDifference,nativeWrapAngle} from './player-controller.ts';
import type {NativeEnemyGeneratorBinding,NativeEnemyGenerators,NativePreparedEnemyGroup} from './native-enemy-generators.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import {NativeUnsupportedEnemyController} from './native-character-spawn.ts';
import type {WorldTrigger} from './world-interaction.ts';
import type {NativeBigBangArena,NativeSweepRibbon} from './native-big-bang-combat.ts';
import {nativeDegreesToRadians,projectNativeScreenPoint,publishNativeCameraLook,publishNativeCameraOrbit,type NativeScreenProjection} from './native-camera.ts';
import type {NativePlayerFormChange} from './native-player-form-change.ts';
import {NativeTargetChallenge,type NativeTargetChallengeBindings} from './native-target-challenge.ts';

type TowerConfig={breachFlag:number;clearFlag:number;guardianGroup:number;waveSlots:number};
export type NativeTowerConfig=TowerConfig&{groups:readonly [number,number];waveGroups:readonly number[]};
export type NativeSweepingTowerConfig=TowerConfig&{waveSets:readonly (readonly number[])[];rectangles:readonly WorldTrigger[]};
type SweepDependencies={mapId:()=>number|undefined;bytes:(path:string)=>Promise<Uint8Array>;pose:()=>Pick<NativeModelPose,'bonePoint'>|undefined};
export function nativeTowerSweepPath(map:number|undefined){
 if(map===114)return 'data/_scr/MP04_SF00_00_H0.dat';
 if(map===115)return 'data/_scr/MP04_SF00_01_H0.dat';
}
export type NativeTowerBeam={from:WorldPoint;to:WorldPoint;alpha:number;endAlpha:number};
type Ray={angle:number;height:number;range:number;delay:number};
type ActorRef={actor:NativePoolActor;serial:number;generation:number};
type Wave={group:NativePreparedEnemyGroup;guardian:ActorRef;actor?:ActorRef;retiring?:boolean};
type WaveDeck={groups:NativePreparedEnemyGroup[];index:number};
type WaveState={owner:NativeEnemyGenerators;retire:(actor:NativePoolActor)=>void;decks:WaveDeck[];slots:(Wave|undefined)[]};
type SweepRect={minimum:readonly [number,number];maximum:readonly [number,number]};
type Sweep={marker:ActorRef;ranges:Float32Array;rectangles:(SweepRect|undefined)[][];angles:[number,number];contact:number;mode:number;delay:number};
type SideTraversal={view:number[];previous?:readonly[number,number];player?:ActorRef&{update:NativePoolActor['update']}};
type CrossingCamera={height:number;distance:number;yaw:number;pitch:number};
const actorRef=(actor:NativePoolActor):ActorRef=>({actor,serial:actor.serial,generation:actor.allocationGeneration});
const f=Math.fround;
const tau=f(Math.PI*2),step=f(.05),period=5760,halfSector=f(.02617994);
const rotation=(ticks:number)=>f(Math.sin(f(f(Math.trunc(ticks/32)*tau)/360)));
const degrees=(angle:number)=>{const index=Math.trunc(f(f(angle*360)/tau));return index<0?index+360:index;};
const sweepLayers=[[],[0,1,2,3,4],[2,3,4],[4]] as const;
const sweepJointX=f(4.698);

type TowerState={resource:NativeEventDataResource;map:NativeMapCollision;config:TowerConfig;waveSets:readonly (readonly number[])[];sweep?:Sweep;
 groups:Ray[][][];visible:boolean;phase:number;lightPhase:number;lightMode:0|1|2;
 baseLight:readonly [number,number];guardian?:ActorRef;waves?:WaveState;
};

/** 093CE0 / 091E70 / 0901F0. Type 6's radial barriers borrow the ordinary
 * map and actor bodies. Only the temporary probe belongs to this operation. */
export class NativeTowerChallenge {
 private state?:TowerState;
 private arena?:NativeBigBangArena;
 private arenaViewActive=false;
 private side?:SideTraversal;
 private crossing?:CrossingCamera;
 private targets?:NativeTargetChallenge;
 private targetBindings?:NativeTargetChallengeBindings;
 private crossingForm?:Pick<NativePlayerFormChange<unknown>,'prepareDirectReturn'|'returnToPrimary'>;
 private revision=0;
 private readonly sideCallback:NativePoolActor['update'];
 private readonly pool:Pick<NativeActorPool<unknown>,'lifecycle'|'allocateBody'|'releaseBody'>;
 private readonly globals:NativeScriptGlobals;
 private readonly startup:NativePlayerStartupGlobals;
 private readonly flags:Uint32Array;
 private readonly collision:()=>NativeMapCollision|null;
 private readonly player:()=>NativePoolActor|null;
 private readonly hide:()=>boolean;
 private readonly playerTaskBusy:()=>boolean;
 private readonly sweepDependencies?:SweepDependencies;
 private beams:NativeTowerBeam[]=[];
 private ribbons:readonly NativeSweepRibbon[]=[];
 constructor(pool:NativeTowerChallenge['pool'],globals:NativeScriptGlobals,startup:NativePlayerStartupGlobals,flags:Uint32Array,
  collision:()=>NativeMapCollision|null,player:()=>NativePoolActor|null,hide:()=>boolean,playerTaskBusy:()=>boolean,sweepDependencies?:SweepDependencies,
  sideUpdate?:(actor:NativePoolActor,clock:NativeWorldClock)=>void){
  this.pool=pool;this.globals=globals;this.startup=startup;this.flags=flags;this.collision=collision;
  this.player=player;this.hide=hide;this.playerTaskBusy=playerTaskBusy;
  this.sweepDependencies=sweepDependencies;
  this.sideCallback=sideUpdate?(actor,clock)=>{
   if(!(actor instanceof NativePoolActor))throw Error('Native 059E70 expected a pooled player');
   sideUpdate(actor,clock);
  }:null;
 }
 get active(){return !!this.state||this.hasArena||!!this.side||this.hasCrossingCamera||!!this.targets?.active;}
 get hasArena(){return !!this.arena?.live;}
 get hasEmptySignals(){return this.hasArena||!!this.side||!!this.targets?.active;}
 get hasCrossingCamera(){return !!this.crossing;}
 get cameraRevision(){return this.revision;}
 get frameBeams():readonly NativeTowerBeam[]{return this.beams;}
 get frameRibbons():readonly NativeSweepRibbon[]{return this.ribbons;}
 beginBigBang(resource:NativeEventDataResource,arena:NativeBigBangArena){
  this.clear();
  this.arena=arena;
  resource.attachConsumer(()=>{if(this.arena===arena)this.clear();});
 }
 bindCrossingForm(owner:NonNullable<NativeTowerChallenge['crossingForm']>){
  if(this.crossingForm)throw Error('Native 058690 crossing form owner already bound');
  this.crossingForm=owner;
 }
 bindTargetChallenge(bindings:NativeTargetChallengeBindings){this.targetBindings=bindings;}
 async beginTargets(type:1|2,resource:NativeEventDataResource,object:(group:number,id:number)=>NativePoolActor|undefined,current:()=>boolean){
  if(!this.targetBindings)throw Error('Native 0928F0 target bindings unavailable');
  const targets=await NativeTargetChallenge.prepare(type,resource,this.targetBindings,object,current);
  if(!current())throw Error('Native 0928F0 target installation cancelled');
  this.clear();
  this.targets=targets;
  resource.attachConsumer(()=>{
   if(this.targets===targets)this.clear();
   targets.releaseDetachedBombs();
  });
 }
 /** 08CDE0 publishes the traversal callback after LIN's 7039 parameters. */
 async beginCrossingCamera(resource:NativeEventDataResource,args:Uint16Array,current:()=>boolean){
  if(!resource.ready||args.length!==4||!this.crossingForm)
   throw Error('Native 08CDE0 crossing owner unavailable');
  const [height,distance,yaw,pitch]=args;
  const camera={height:f(height/1000),distance:f(distance/1000),
   yaw:nativeDegreesToRadians(f(yaw/100)),pitch:-nativeDegreesToRadians(f(pitch/100))};
  await this.crossingForm.prepareDirectReturn();
  if(!resource.ready||!current())throw Error('Native 08CDE0 crossing preparation cancelled');
  this.clear();
  this.crossing=camera;
  this.globals.world.flags|=0x1000;
  resource.attachConsumer(()=>{if(this.crossing===camera)this.clear();});
 }
 /** 092EF0 and 092D00 correspond to the two crossing-completion signals. */
 crossingSignal(over:boolean,clock:NativeWorldClock,source?:NativePoolActor){
  const actor=this.player(),world=this.globals.world;
  if(!this.crossing||!this.crossingForm||!(world.flags&0x1000)||!actor||!this.pool.lifecycle.owns(actor)||(source&&actor!==source))
   throw Error('Native 08F890 crossing player or owner unavailable');
  if(over){
   const locked=world.flags&0x800;
   world.flags|=0x800;
   try{this.crossingForm.returnToPrimary(actor,clock);}
   catch(error){world.flags=(world.flags&~0x800)|locked;throw error;}
  }else world.flags&=~0x800;
  this.revision++;
  return !over;
 }
 updateArenaInteraction(actor:NativePoolActor,clock:NativeWorldClock){
  return this.arena?.updateInteraction(actor,clock)??'done';
 }
 updateChallengeCamera(clock?:NativeWorldClock){
  const arenaView=this.arena?.publishArenaView(clock)??false;
  if(arenaView!==this.arenaViewActive){
   this.arenaViewActive=arenaView;
   this.revision++;
  }
  if(arenaView)return;
  if(this.targets){
   if(!clock)throw Error('Native 091FD0 target world sample unavailable');
   this.targets.update(this.player(),clock);
  }
  if(!this.crossing){this.updateSideCamera();return;}
  const {height,distance,yaw,pitch}=this.crossing,body=this.player()?.physics;
  if(body&&(this.globals.world.flags&0x800)){
   const [x,y,z]=body.position;
   publishNativeCameraOrbit(this.startup,[x,y,f(z+height)],yaw,pitch,distance);
  }
 }
 /** 08E420 and 093540 take the camera from the disposed WCM work block. */
 beginSideTraversal(resource:NativeEventDataResource,work:Uint8Array){
  if(!resource.ready||work.length!==24||!this.sideCallback)throw Error('Native 08E420 side-view owner unavailable');
  const data=new DataView(work.buffer,work.byteOffset,work.byteLength);
  const view=Array.from({length:6},(_,i)=>data.getFloat32(4*i,true));
  if(!view.every(Number.isFinite))throw Error('Native 08E420 invalid side-view camera');
  this.clear();
  const side:SideTraversal={view};
  this.bindSidePlayer(side,this.player());
  this.side=side;
  this.revision++;
  this.setSideView(view);
  this.globals.world.flags|=0x800;
  resource.attachConsumer(()=>{if(this.side===side)this.clear();});
 }
 private setSideView(view:readonly number[]){
  view.forEach((value,i)=>this.startup.float(0x802cc4+4*i,value));
  publishNativeCameraLook(this.startup);
 }
 private bindSidePlayer(side:SideTraversal,actor:NativePoolActor|null){
  if(side.player&&this.live(side.player)&&side.player.actor.update===this.sideCallback)
   side.player.actor.update=side.player.update;
  side.player=undefined;side.previous=undefined;
  if(!actor)return;
  if(!actor.model||!actor.physics||!this.pool.lifecycle.owns(actor))
   throw Error('Native 060BA0 live side-view player unavailable');
  side.player={...actorRef(actor),update:actor.update};
  side.previous=[actor.model.position[0],actor.model.position[1]];
  actor.physics.flags&=~0x1004;
  actor.update=this.sideCallback;
 }
 /** 086230 calls virtual +40 after ordinary phase 4. */
 private updateSideCamera(){
  const side=this.side;
  if(!side)return;
  const actor=this.player();
  if(actor!==side.player?.actor||side.player&&!this.live(side.player)){
   if(!actor)return;
   this.setSideView(side.view);
   this.bindSidePlayer(side,actor);
   return;
  }
  const model=actor?.model,previous=side.previous;
  if(!model||!previous)return;
  const g=this.startup,[x,y]=model.position,raw=g.readFloat(0x80351c);
  const angle=raw<0?f(raw+tau):raw,screenX=model.f32(24);
  if(g.readFloat(0x803520)>0){
   const right=(angle<f(Math.PI/3)||angle>=f(5.2359881))&&screenX>=445;
   const left=angle>=f(2*Math.PI/3)&&angle<f(4*Math.PI/3)&&screenX<415;
   if(right||left){
    const dx=f(x-previous[0]),dy=f(y-previous[1]),distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
    if(distance>0){
     const heading=nativeWrapAngle(f(g.readFloat(0x802cdc)+(left?f(Math.PI/2):-f(Math.PI/2))));
     const step=distance<f(.05)?f(g.readFloat(0x802ca4)*f(.05)):distance;
     const offset=f(f(Math.sin(heading))*step);
     for(const address of [0x802cc8,0x802cd4])g.float(address,f(g.readFloat(address)+offset));
     publishNativeCameraLook(g);
    }
   }
  }
  side.previous=[x,y];
 }
 /** 119900 writes screen X into the same model consumed by the next tick. */
 projectSidePlayer(camera:NativeScreenProjection){
  const model=this.side&&this.player()?.model;
  if(!model)return;
  const g=this.startup,[x,y,z]=model.position,yaw=g.readFloat(0x802cdc);
  const point:WorldPoint=[f(x+f(f(Math.cos(yaw))*model.f32(108))),f(y+f(f(Math.sin(yaw))*model.f32(108))),
   f(z+f(f(model.f32(112)+model.f32(116))*.5))];
  const [screenX,screenY]=projectNativeScreenPoint(point,camera);
  model.float(24,screenX);model.float(28,screenY);
 }
 begin(resource:NativeEventDataResource,config:NativeTowerConfig,marker:NativePoolActor,clock:NativeWorldClock){
  const map=this.collision(),channel=marker.model?.channels[0];
  if(!resource.ready||!map||!channel||!this.pool.lifecycle.owns(marker))throw Error('Native 093CE0 tower map or marker owner unavailable');
  this.validateFlags(config);
  const paths=config.groups.map(group=>resource.runtime.challengePointLayers(resource.id,group));
  if(paths.some(group=>!group.length))throw Error('Native 093CE0 tower PLIST group unavailable');
  const bodies:NativeActorBody[]=[];
  for(const actor of this.pool.lifecycle.ordered()){
   if(actor.physics&&!(actor.physics.flags&0x90)&&!(actor.stageFlags&2)&&!(actor.flags&0x17))bodies.push(actor.physics as NativeActorBody);
  }
  const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
  const body=this.pool.allocateBody();
  if(!body)throw Error('Native 093CE0 temporary body pool exhausted');
  let groups:Ray[][][];
  try{
   body.flags=33;body.halfX=body.halfY=body.height=step;
   groups=paths.map(group=>group.map(points=>points.map(point=>this.ray(point,body,bodies,solver,clock))));
  }finally{this.pool.releaseBody(body);}
  channel.flags&=~0x20;
  this.install(resource,map,config,groups,[config.waveGroups]);
 }
 /** 093850 reads a 5 × 360 float collision table computed for the active map. */
 async beginSweep(resource:NativeEventDataResource,config:NativeSweepingTowerConfig,marker:NativePoolActor,current:()=>boolean){
  const map=this.collision(),dependencies=this.sweepDependencies,mapId=dependencies?.mapId(),path=nativeTowerSweepPath(mapId);
  const channel=marker.model?.channels[0],ref=actorRef(marker);
  if(!resource.ready||!map||!path||!dependencies||!channel||!this.live(ref))throw Error('Native 093850 sweeping tower resource or marker unavailable');
  this.validateFlags(config);
  const bytes=await dependencies.bytes(path);
  if(!current()||!resource.ready||dependencies.mapId()!==mapId||this.collision()!==map||!this.live(ref))throw Error('Native 093850 sweeping tower preparation cancelled');
  if(bytes.byteLength!==7200)throw Error('Native 093850 sweeping tower range table size');
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),ranges=new Float32Array(1800);
  for(let i=0;i<ranges.length;i++){
   const range=view.getFloat32(i*4,true);
   if(!Number.isFinite(range)||range<0)throw Error('Native 093850 invalid sweeping tower range');
   ranges[i]=range;
  }
  const rectangles:(SweepRect|undefined)[][]=Array.from({length:4},()=>Array(2));
  for(const rect of config.rectangles){
   const index=rect.id>=2&&rect.id<=6?rect.id:0;
   rectangles[index>>1][index&1]={minimum:[...rect.minimum],maximum:[...rect.maximum]};
  }
  channel.flags&=~0x20;
  this.install(resource,map,config,[],config.waveSets,{marker:ref,ranges,rectangles,angles:[0,0],contact:2,mode:1,delay:0});
 }
 private validateFlags(config:TowerConfig){
  if([config.breachFlag,config.clearFlag].some(flag=>flag<0||flag>=this.flags.length*32))throw Error('Native tower flag outside the save bitset');
 }
 private install(resource:NativeEventDataResource,map:NativeMapCollision,config:TowerConfig,groups:Ray[][][],waveSets:TowerState['waveSets'],sweep?:Sweep){
  this.clear();
  const state:TowerState={resource,map,config,groups,waveSets,sweep,visible:true,phase:0,lightPhase:0,lightMode:0,
   baseLight:[this.startup.readDword(0x802d68),this.startup.readDword(0x802d78)]};
  resource.attachConsumer(()=>{if(this.state===state)this.clear();});
  this.state=state;
  this.beams=[];
 }
 private ray([x,y,z]:WorldPoint,body:NativeActorBody,bodies:readonly NativeActorBody[],solver:NativeBodySolver,clock:NativeWorldClock):Ray{
  const angle=f(Math.atan2(y,x)),dx=f(Math.cos(angle)),dy=f(Math.sin(angle));
  body.position[0]=f(x+f(dx*5));body.position[1]=f(y+f(dy*5));body.position[2]=z;
  body.groundHeight=z;
  let range=0;
  for(let i=0;range<40;i++){
   if(i>=1024)throw Error('Native 093CE0 radial probe did not reach its map or range boundary');
   body.pendingMovement[0]=f(dx*step);body.pendingMovement[1]=f(dy*step);
   if(solver.advance(body,bodies,clock)&0x34)break;
   const [px,py]=body.position;range=f(Math.sqrt(f(f(px*px)+f(py*py))));
  }
  return {angle,height:z,range,delay:0};
 }
 /** 08DA70 calls the installed object's virtual +88, regardless of the
  * command's factory operand. The mode itself is optional in native code. */
 signal(code:number){
  const state=this.state;
  if(!state)return;
  if(code===2)throw Error('Native 0915F0 tower guardian loader unavailable');
  if(state.sweep){
   const sweep=state.sweep;
   if(code===1){sweep.mode=0;sweep.contact=0;}
   else if(code===3||code===4){
    if(!this.live(sweep.marker))throw Error('Native 0929B0 sweeping tower marker unavailable');
    const actor=sweep.marker.actor,model=actor.model!;
    if(code===3){model.flags|=0x10;requestNativeActorMotion(actor,0);}
    else{model.channels[0]!.flags|=0x10;sweep.mode=4;sweep.delay=2880;}
   }
   return;
  }
  if(code!==1&&code!==3)return;
  state.visible=code===3;
  for(const group of state.groups)for(const [index,rays] of group.entries())
   for(const ray of rays)ray.delay=code===3?3840+1920*index:0;
 }
 /** 0915F0 initially places the guardian through the normal POST_ENM owner. */
 async startGuardian({owner,prepare,retire}:NativeEnemyGeneratorBinding,current:()=>boolean){
  const state=this.state;
  if(!state)return;
  const {resource,config}=state;
  if(!config.guardianGroup)throw Error('Native 0915F0 tower wildcard guardian group unavailable');
  const guardian=await owner.prepare(resource,config.guardianGroup,prepare);
  const decks:WaveDeck[]=[];
  if(!state.waves&&config.waveSlots&&state.waveSets.some(set=>set.length)){
   if(!retire||!this.globals.random)throw Error('Native 0912E0 reinforcement retirement or RNG owner unavailable');
   const prepareWave:NativeEnemyGeneratorBinding['prepare']=async(record,chunk)=>{
    try{return await prepare(record,chunk);}
    catch(error){
     // A region may never be visited. The selected spawn still requires
     // its controller, and actual CPK I/O failures fail the preparation.
     if(!(error instanceof NativeUnsupportedEnemyController))throw error;
     return ()=>{throw error;};
    }
   };
   const prepared=new Map<number,NativePreparedEnemyGroup>();
   for(const set of state.waveSets){
    const groups:NativePreparedEnemyGroup[]=[];
    for(const group of set){
     let recipe=prepared.get(group);
     if(!recipe){recipe=await owner.prepare(resource,group,prepareWave);prepared.set(group,recipe);}
     groups.push(recipe);
    }
    decks.push({groups,index:groups.length});
   }
  }
  if(this.state!==state||!resource.ready||!current())throw Error('Native 0915F0 tower guardian placement cancelled');
  const spawned=owner.spawnPrepared(guardian);
  for(let id=1;id<100;id++){
   const actor=resource.runtime.placedEnemy(resource.id,config.guardianGroup,id)?.actor;
   if(!(actor instanceof NativePoolActor)||!spawned.has(actor))continue;
   actor.flags|=0x20000;
   state.guardian=actorRef(actor);
   break;
  }
  if(decks.length&&retire)state.waves={owner,retire,decks,slots:Array(config.waveSlots).fill(undefined)};
  state.lightMode=1;state.lightPhase=2880;
 }
 private live(ref:ActorRef){
  return ref.actor.id>0&&this.pool.lifecycle.owns(ref.actor)&&ref.actor.serial===ref.serial&&ref.actor.allocationGeneration===ref.generation;
 }
 /** 0912E0 drives the assigned slots separately from LIN's generator table.
  * A newly assigned group starts on the next simulation sample. */
 private updateWaves(waves:WaveState,guardian:ActorRef|undefined,deck:WaveDeck|undefined){
  let occupied=false;
  for(const [index,wave] of waves.slots.entries()){
   if(wave){
    occupied=true;
    if(wave.actor){
     if(!this.live(wave.actor))waves.slots[index]=undefined;
     else if(!this.live(wave.guardian)&&!wave.retiring){waves.retire(wave.actor.actor);wave.retiring=true;}
    }else{
     const actor=waves.owner.spawnReinforcement(wave.group);
     if(actor)wave.actor=actorRef(actor);
    }
   }else if(guardian&&deck?.groups.length){
    const groups=deck.groups;
    if(deck.index>=groups.length){
     const random=this.globals.random!;
     for(let n=0;n<200;n++){
      const left=random.inclusive(0,groups.length-1),right=random.inclusive(0,groups.length-1);
      [groups[left],groups[right]]=[groups[right],groups[left]];
     }
     deck.index=0;
    }
    waves.slots[index]={group:groups[deck.index++],guardian};
   }
  }
  return occupied;
 }
 /** 090F90 selects the first of four area decks, with two XY rectangles per area. */
 private sweepZone(sweep:Sweep,[x,y]:WorldPoint){
  return sweep.rectangles.findIndex(rectangles=>{
   for(const rect of rectangles){
    if(!rect||rect.minimum[0]===rect.maximum[0])break;
    if(x>=rect.minimum[0]&&x<=rect.maximum[0]&&y>=rect.minimum[1]&&y<=rect.maximum[1])return true;
   }
   return false;
  });
 }
 private updateLight(state:TowerState,delta:number){
  const bright=this.globals.world.flags&0x40000000?1:rotation(state.lightPhase),dim=f(1-bright);
  const nextTick=state.lightPhase+4*delta;
  const addresses=[0x802d68,0x802d78];
  for(const [index,address] of addresses.entries()){
   const base=state.baseLight[index];
   if(state.lightMode===2&&state.lightPhase<2880&&nextTick>=2880){this.startup.dword(address,base);continue;}
   let packed=this.startup.readDword(address)&0xff000000;
   for(let shift=0;shift<24;shift+=8){
    const color=Math.trunc(f((base>>>shift&255)*bright))+Math.trunc(f((0xf02d2d>>>shift&255)*dim));
    packed|=Math.min(255,color)<<shift;
   }
   this.startup.dword(address,packed);
  }
  if(state.lightMode===2&&state.lightPhase<2880&&nextTick>=2880)state.lightMode=0;
  else state.lightPhase=nextTick%period;
 }
 update(delta:number){
  if(this.arena?.live){this.arena.stage(delta);return;}
  const state=this.state;
  if(!state)return;
  this.checkMap(state);
  if(state.lightMode&&!this.playerTaskBusy())this.updateLight(state,delta);
  const player=this.player(),point=player?.model?.position;
  if(state.lightMode===1){
   const ref=state.guardian,guardian=ref&&this.live(ref)?ref:undefined;
   const zone=state.sweep&&point?this.sweepZone(state.sweep,point):0;
   const waves=state.waves&&this.updateWaves(state.waves,guardian,player?state.waves.decks[zone]:undefined);
   if(!guardian&&!waves&&player?.u16(36)!==1){
    writeNativeScriptFlag(this.flags,state.config.clearFlag,1,this.globals);
    state.lightMode=2;state.guardian=undefined;state.waves=undefined;
   }
   if(state.sweep)return; // 092240 gives the armed encounter its own update branch.
  }
  if(state.sweep){this.updateSweep(state.sweep,point,state.config.breachFlag);return;}
  if(!state.visible)return;
  if(!point)return;
  const [x,y]=point,heading=f(Math.atan2(y,x)),radius=f(Math.sqrt(f(f(x*x)+f(y*y))));
  for(const rays of state.groups[0]){
   const ray=rays[0];
   if(ray&&ray.delay<=0&&radius<ray.range&&Math.abs(nativeAngleDifference(heading,ray.angle))<halfSector){
    writeNativeScriptFlag(this.flags,state.config.breachFlag,1,this.globals);
    break;
   }
  }
 }
 /** 0922AE–092339 samples the committed marker pose and tests only the lower pair. */
 private updateSweep(sweep:Sweep,player:WorldPoint|undefined,flag:number){
  if(!this.live(sweep.marker))throw Error('Native 092240 sweeping tower lost its marker');
  const model=sweep.marker.actor.model!;
  if(model.flags&0x1000){
   const pose=this.sweepDependencies!.pose();
   if(!pose)throw Error('Native 108180 sweeping tower pose unavailable');
   const lower=pose.bonePoint(model,5,[sweepJointX,0,.5]),upper=pose.bonePoint(model,4,[sweepJointX,0,8]);
   sweep.angles[0]=f(Math.atan2(lower[1],lower[0]));
   sweep.angles[1]=f(Math.atan2(upper[1],upper[0]));
  }
  if(!sweep.contact||!player)return;
  if(sweep.contact>1)sweep.contact--;
  const [x,y]=model.position,dx=f(player[0]-x),dy=f(player[1]-y);
  const heading=f(Math.atan2(dy,dx)),distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
  let angle=sweep.angles[0];
  for(let side=0;side<2;side++){
   if(Math.abs(nativeAngleDifference(heading,angle))<halfSector&&distance<sweep.ranges[degrees(angle)]){
    writeNativeScriptFlag(this.flags,flag,1,this.globals);
    return;
   }
   angle=nativeWrapAngle(f(angle+f(Math.PI)));
  }
 }
 /** 092720 → 08FEE0 submits up to five bands in each direction. */
 private stageSweep(sweep:Sweep,delta:number,phase:number){
  if(!sweep.mode)return phase;
  if(!this.live(sweep.marker))throw Error('Native 092720 sweeping tower render marker unavailable');
  const model=sweep.marker.actor.model!,[x,y,z]=model.position;
  if(sweep.delay>0){
   sweep.delay-=delta;
   if(sweep.delay<=0){
    if(sweep.mode<=1){model.channels[0]!.flags&=~0x10;sweep.contact=2;}
    else{sweep.mode--;sweep.delay=2880;}
   }
  }
  if(sweep.mode>=4)return phase;
  let alpha=Math.trunc(f(f(rotation(phase)*96)+32));
  for(const [bank,heading] of sweep.angles.entries()){
   let angle=heading;
   for(let side=0;side<2;side++){
    const cos=f(Math.cos(angle)),sin=f(Math.sin(angle)),base=degrees(angle);
    for(const layer of sweepLayers[sweep.mode]){
     const range=bank?60:sweep.ranges[layer*360+base];
     const height=f(f(z+f(bank?8.25:.8))+f(layer*f(.35)));
     this.beams.push({from:[x,y,height],to:[f(x+f(cos*range)),f(y+f(sin*range)),height],alpha:alpha/128,endAlpha:(128-alpha)/128});
     alpha=128-alpha;
    }
    angle=nativeWrapAngle(f(angle+f(Math.PI)));
   }
  }
  return (phase+4*delta)%period;
 }
 stage(delta:number){
  this.beams=[];
  this.ribbons=this.arena?.ribbons??[];
  const state=this.state;
  if(!state?.visible||this.hide())return;
  this.checkMap(state);
  if(state.sweep){state.phase=this.stageSweep(state.sweep,delta,state.phase);return;}
  let alpha=Math.trunc(f(f(rotation(state.phase)*96)+32));
  for(const group of state.groups)for(const rays of group)for(const ray of rays){
   if(ray.delay>0){ray.delay-=delta;continue;}
   const {angle,height,range}=ray;
   this.beams.push({from:[0,0,height],to:[f(Math.cos(angle)*range),f(Math.sin(angle)*range),height],alpha:alpha/128,endAlpha:(128-alpha)/128});
   alpha=128-alpha;
  }
  state.phase=(state.phase+2*delta)%period;
 }
 clear(){
  this.targets?.dispose();this.targets=undefined;
  if(this.side){
   this.bindSidePlayer(this.side,null);
   this.side=undefined;this.revision++;
   this.globals.world.flags&=~0x800;
   this.startup.dword(0x7ebcc8,0);
  }
  if(this.crossing){
   this.crossing=undefined;this.revision++;
   this.globals.world.flags&=~0x1800;
  }
  if(this.arenaViewActive){this.arenaViewActive=false;this.revision++;}
  this.arena?.dispose();this.arena=undefined;this.state=undefined;this.beams=[];this.ribbons=[];
 }
 private checkMap(state:TowerState){
  if(!state.resource.ready||this.collision()!==state.map)throw Error('Native tower lost its EV or collision owner');
 }
}
