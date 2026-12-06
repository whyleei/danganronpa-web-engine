import {NativePoolActor,type NativeActorBody,type NativeActorPool} from './native-actor-pool.ts';
import {NativeBodySolver,nativePhysicsBootConfiguration} from './native-body-solver.ts';
import {NativeBodyFloorProbe} from './native-body-floor.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {writeNativeScriptFlag,type NativeScriptGlobals} from './native-script-globals.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';
import {nativeAngleDifference} from './player-controller.ts';

export type NativeTowerConfig={marker:number;groups:readonly [number,number];breachFlag:number;clearFlag:number;guardianGroup:number;waveGroups:readonly number[]};
export type NativeTowerBeam={from:WorldPoint;to:WorldPoint;alpha:number;endAlpha:number};
type Ray={angle:number;height:number;range:number;delay:number};
const f=Math.fround;
const tau=f(Math.PI*2),step=f(.05),period=5760,halfSector=f(.02617994);
const rotation=(ticks:number)=>f(Math.sin(f(f(Math.trunc(ticks/32)*tau)/360)));

type TowerState={resource:NativeEventDataResource;map:NativeMapCollision;config:NativeTowerConfig;
 groups:Ray[][][];visible:boolean;phase:number;lightPhase:number;lightMode:0|1|2;
 baseLight:readonly [number,number];guardian?:{actor:NativePoolActor;serial:number;generation:number};
};

/** 093CE0 / 091E70 / 0901F0. Type 6's radial barriers borrow the ordinary
 * map and actor bodies. Only the temporary probe belongs to this operation. */
export class NativeTowerChallenge {
 private state?:TowerState;
 private readonly pool:Pick<NativeActorPool<unknown>,'lifecycle'|'allocateBody'|'releaseBody'>;
 private readonly globals:NativeScriptGlobals;
 private readonly startup:NativePlayerStartupGlobals;
 private readonly flags:Uint32Array;
 private readonly collision:()=>NativeMapCollision|null;
 private readonly player:()=>NativePoolActor|null;
 private readonly hide:()=>boolean;
 private readonly playerTaskBusy:()=>boolean;
 private beams:NativeTowerBeam[]=[];
 constructor(pool:NativeTowerChallenge['pool'],globals:NativeScriptGlobals,startup:NativePlayerStartupGlobals,flags:Uint32Array,
  collision:()=>NativeMapCollision|null,player:()=>NativePoolActor|null,hide:()=>boolean,playerTaskBusy:()=>boolean){
  this.pool=pool;this.globals=globals;this.startup=startup;this.flags=flags;this.collision=collision;
  this.player=player;this.hide=hide;this.playerTaskBusy=playerTaskBusy;
 }
 get active(){return !!this.state;}
 get frameBeams():readonly NativeTowerBeam[]{return this.beams;}
 begin(resource:NativeEventDataResource,config:NativeTowerConfig,marker:NativePoolActor,clock:NativeWorldClock){
  const map=this.collision(),channel=marker.model?.channels[0];
  if(!resource.ready||!map||!channel||!this.pool.lifecycle.owns(marker))throw Error('Native 093CE0 tower map or marker owner unavailable');
  if([config.breachFlag,config.clearFlag].some(flag=>flag<0||flag>=this.flags.length*32))throw Error('Native tower flag outside the save bitset');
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
  const state:TowerState={resource,map,config,groups,visible:true,phase:0,lightPhase:0,lightMode:0,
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
  if(code!==1&&code!==3)return;
  state.visible=code===3;
  for(const group of state.groups)for(const [index,rays] of group.entries())
   for(const ray of rays)ray.delay=code===3?3840+1920*index:0;
 }
 /** 0915F0 initially places the guardian through the normal POST_ENM owner. */
 async startGuardian(place:(eventId:number,group:number)=>Promise<void>){
  const state=this.state;
  if(!state)return;
  const {resource,config}=state;
  if(!config.guardianGroup)throw Error('Native 0915F0 tower wildcard guardian group unavailable');
  await place(resource.id,config.guardianGroup);
  if(this.state!==state||!resource.ready)throw Error('Native 0915F0 tower guardian placement cancelled');
  for(let id=1;id<100;id++){
   const actor=resource.runtime.placedEnemy(resource.id,config.guardianGroup,id)?.actor;
   if(!(actor instanceof NativePoolActor)||!this.pool.lifecycle.owns(actor))continue;
   actor.flags|=0x20000;
   state.guardian={actor,serial:actor.serial,generation:actor.allocationGeneration};
   break;
  }
  state.lightMode=1;state.lightPhase=2880;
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
  const state=this.state;
  if(!state)return;
  this.checkMap(state);
  if(state.lightMode&&!this.playerTaskBusy())this.updateLight(state,delta);
  if(state.lightMode===1){
   const ref=state.guardian;
   const alive=ref&&ref.actor.id>0&&this.pool.lifecycle.owns(ref.actor)&&ref.actor.serial===ref.serial&&ref.actor.allocationGeneration===ref.generation;
   if(alive){
    if(this.player()&&state.config.waveGroups.length)throw Error('Native 0912E0 tower reinforcement wave unavailable');
   }else if(this.player()?.u16(36)!==1){
    writeNativeScriptFlag(this.flags,state.config.clearFlag,1,this.globals);
    state.lightMode=2;state.guardian=undefined;
   }
  }
  if(!state.visible)return;
  const point=this.player()?.model?.position;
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
 stage(delta:number){
  this.beams=[];
  const state=this.state;
  if(!state?.visible||this.hide())return;
  this.checkMap(state);
  let alpha=Math.trunc(f(f(rotation(state.phase)*96)+32));
  for(const group of state.groups)for(const rays of group)for(const ray of rays){
   if(ray.delay>0){ray.delay-=delta;continue;}
   const {angle,height,range}=ray;
   this.beams.push({from:[0,0,height],to:[f(Math.cos(angle)*range),f(Math.sin(angle)*range),height],alpha:alpha/128,endAlpha:(128-alpha)/128});
   alpha=128-alpha;
  }
  state.phase=(state.phase+2*delta)%period;
 }
 clear(){this.state=undefined;this.beams=[];}
 private checkMap(state:TowerState){
  if(!state.resource.ready||this.collision()!==state.map)throw Error('Native tower lost its EV or collision owner');
 }
}
