import type {NativeActorPlacement} from './native-actor-placement.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import {nativeDegreesToRadians} from './native-camera.ts';
import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {NativePoolActor,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeRandom} from './native-random.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeWorldActor,WorldPoint} from './native-world-state.ts';

type ActorLease={actor:NativePoolActor;generation:number};
type Phase='lowered'|'rising'|'exposed'|'armed'|'struck'|'sinking'|'defeated'|'lethal'|'retiring';
type TargetEffect={stop():void;update?(clock:NativeWorldClock):void};
type Target=ActorLease&{lane:number;column:number;baseZ:number;phase:Phase;timer:number;brief:boolean;effect?:TargetEffect};
type TargetBomb={body:ActorLease;tail:ActorLease};
export type NativeTargetChallengeBindings={
 globals:NativePlayerStartupGlobals;actors:NativeActorLifecycle;random:NativeRandom;
 placement:Pick<NativeActorPlacement,'place'>;
 prepare:(current:()=>boolean)=>Promise<number>;
 create:(kind:0|1,position:WorldPoint,heading:number)=>NativePoolActor;
 release:(actor:NativePoolActor)=>void;
 effect:(id:29|31|150,position:WorldPoint,clock:NativeWorldClock,model?:NativePoolActor,heading?:number)=>TargetEffect|undefined;
 cue:(id:number,position:WorldPoint)=>void;
 camera:(actor:NativeWorldActor,point:WorldPoint,initial:boolean)=>number;
 arm:(actor:NativePoolActor)=>void;
 disarm:(actor:NativePoolActor)=>void;
 bone:(actor:NativePoolActor,index:number,clock:NativeWorldClock)=>WorldPoint;
 surface:(actor:NativePoolActor,clock:NativeWorldClock)=>void;
};
const f=Math.fround;
const verticalSpeed=(height:number,gravity:number)=>f(Math.sqrt(f(f(height*2)*gravity)));
const flightSeconds=(velocity:number,gravity:number)=>f(f(f(velocity*2)/gravity)*f(1/240));
const options={
 1:{base:1,volume:2,targets:3,props:[2,1,3],extraProps:300},
 2:{base:2,volume:2,targets:4,props:[5,4,6],extraProps:301},
} as const; // 08D070/08D0A0 use the two rows at 2FDB58/2FDB6C.
const clips=[0,1,46,0,1,49] as const;

/** 093220 attaches two pairs to the ordinary actor model's bones 29 and 45. */
export function attachNativeTargetArms(actor:NativePoolActor,pool:Pick<NativeActorPool<unknown>,'allocate'>,
 releaseParts:(actor:NativePoolActor)=>void){
 try{
  for(const [lane,bone] of [29,45].entries())for(const [piece,id] of [43,258].entries()){
   const child=pool.allocate(id,piece?8:0);
   if(!child?.model)throw Error('Native 093220 target attachment pool exhausted');
   actor.attachments[2*lane+piece]=child;
   child.model.parent=actor.model;child.model.word(224,bone);
   child.model.position.fill(0);
   child.physics?.position.fill(0);
  }
 }catch(error){releaseParts(actor);throw error;}
}

/** Shared 091FD0/0927F0 challenge. Its leases point into the ordinary
 * actor pool. The mode does not allocate a second physics or motion owner. */
export class NativeTargetChallenge{
 private readonly config:typeof options[1]|typeof options[2];
 private readonly bounds:readonly[number,number,number,number];
 private readonly owned:Target[]=[];
 private readonly bombs=new Set<TargetBomb>();
 private readonly bindings:NativeTargetChallengeBindings;
 private readonly resource:NativeEventDataResource;
 private readonly object:(group:number,id:number)=>NativePoolActor|undefined;
 private readonly type:1|2;
 private base?:ActorLease;
 private props:ActorLease[]=[];
 private previousBaseUpdate?:NativePoolActor['update'];
 private baseUpdate?:NativePoolActor['update'];
 private lastPosition?:WorldPoint;
 private masks=[0,0];
 private wave=0;
 private remaining=0;
 private delay=0;
 private selected=-1;
 private health=0;
 private finish=0;
 private stage:'outside'|'waiting'|'delay'|'round'|'finished'|'closed'='outside';
 private override?:NativePlayerStartupGlobals['cameraOverride'];
 private cameraStarted=false;

 static async prepare(type:1|2,resource:NativeEventDataResource,bindings:NativeTargetChallengeBindings,
  object:NativeTargetChallenge['object'],current:()=>boolean){
  const health=await bindings.prepare(current);
  if(!resource.ready||!current())throw Error('Native 0928F0 target preparation cancelled');
  if(!Number.isInteger(health)||health<=0)throw Error('Native 091BC0 ENEMY health unavailable');
  return new NativeTargetChallenge(type,resource,bindings,object,health);
 }
 private constructor(type:1|2,resource:NativeEventDataResource,bindings:NativeTargetChallengeBindings,
  object:NativeTargetChallenge['object'],health:number){
  this.type=type;this.config=options[type];this.resource=resource;this.bindings=bindings;this.object=object;
  this.health=health;
  const volume=resource.volumes.find(v=>v.group===this.config.volume&&v.id===type);
  if(!volume)throw Error('Native 091DC0 target bounds unavailable');
  const {cornerA:a,cornerB:b}=volume;
  this.bounds=[Math.min(a[0],b[0]),Math.min(a[1],b[1]),Math.max(a[0],b[0]),Math.max(a[1],b[1])];
 }
 get active(){return this.stage!=='closed'&&this.stage!=='finished';}
 private live({actor,generation}:ActorLease){
  return this.bindings.actors.owns(actor)&&actor.allocationGeneration===generation;
 }
 private inside(x:number,y:number,margin=0){
  const [left,top,right,bottom]=this.bounds;
  return x>=f(left+margin)&&x<=f(right-margin)&&y>=f(top+margin)&&y<=f(bottom-margin);
 }
 update(player:NativePoolActor|null,clock:NativeWorldClock){
  if(!this.active||!player)return;
  if(!this.resource.ready||!player.physics||!player.model)throw Error('Native 091FD0 live target challenge lost its owner');
  const body=player.physics,[x,y,z]=body.position,[dx,dy]=body.pendingMovement;
  if(this.stage==='outside'){
   if(!this.inside(f(x+dx),f(y+dy),f(.05)))return;
   this.enter();
   this.lastPosition=[x,y,z];
  }
  const [left,top,right,bottom]=this.bounds;
  const nextX=f(x+dx),nextY=f(y+dy);
  if(nextX<left||nextX>right)body.pendingMovement[0]=0;
  if(nextY<top||nextY>bottom)body.pendingMovement[1]=0;
  if(x>left&&x<right&&y>top&&y<bottom)this.lastPosition=[x,y,z];
  else if(this.lastPosition){
   const previous=this.lastPosition;
   for(let i=0;i<3;i++)body.position[i]=player.model!.position[i]=previous[i];
  }
  if(this.stage==='delay'){
   this.delay-=clock.integerDelta;
   if(this.delay<=0){
    this.wave++;
    this.selected=this.type===2&&(this.wave-1)%4===0?-1:this.bindings.random.inclusive(0,5);
    this.remaining=6;this.stage='round';
   }
  }
  if(this.health<=0){
   this.finish+=clock.integerDelta;
   if(this.finish>1920)this.finishChallenge();
  }
 }
 private enter(){
  const base=this.object(10,this.config.base);
  if(!base?.model)throw Error('Native 092D80 target base unavailable');
  const points=Array.from({length:6},(_,i)=>this.resource.placements.find(p=>
   p.type==='object'&&p.group===this.config.targets&&p.id===i+1));
  if(points.some(p=>!p))throw Error('Native 091BC0 target positions unavailable');
  this.base={actor:base,generation:base.allocationGeneration};
  const scenery=[...this.config.props.map(id=>this.object(5,id)),
   ...Array.from({length:32},(_,i)=>this.object(this.config.extraProps,i+1))];
  this.props=scenery.flatMap(actor=>actor?[{actor,generation:actor.allocationGeneration}]:[]);
  this.previousBaseUpdate=base.update;
  this.baseUpdate=()=>{
   if(!this.base||!this.live(this.base)||!this.active)return;
   this.override=actor=>{
    if(!this.active)return 0;
    const used=this.bindings.camera(actor,[...base.model!.position],!this.cameraStarted);
    if(used)this.cameraStarted=true;
    return used;
   };
   this.bindings.globals.cameraOverride=this.override;
  };
  base.update=this.baseUpdate;
  try{
   for(const [column,point] of points.entries())for(const lane of [0,1] as const){
    const [x,y,z]=point!.position,baseZ=f(z-.5);
    const actor=this.bindings.create(lane,[x,y,baseZ],base.model.heading);
    const target:Target={actor,generation:actor.allocationGeneration,lane,column,baseZ,phase:'lowered',timer:0,brief:false};
    this.owned.push(target);
    if(!actor.model||!actor.physics||!actor.model.channels[0])throw Error('Native 091BC0 target body or channel unavailable');
    actor.physics.flags|=0x8000;
    actor.flags=0;actor.model.flags|=1;actor.model.flags&=~2;
    actor.update=(_actor,clock)=>this.advance(target,clock);
   }
   this.stage='waiting';
  }catch(error){this.dispose();throw error;}
 }
 private stopEffect(target:Target){target.effect?.stop();target.effect=undefined;}
 private height(target:Target,z:number){target.actor.physics!.position[2]=target.actor.model!.position[2]=z;}
 private lower(target:Target){
  this.stopEffect(target);
  this.bindings.disarm(target.actor);
  target.phase='lowered';target.actor.model!.flags|=1;
 }
 private sink(target:Target){
  this.stopEffect(target);
  target.phase='sinking';target.timer=0;
  requestNativeActorMotion(target.actor,62);
  target.actor.model!.channels[0]!.flags|=0x20;
 }
 private arm(target:Target){
  if(!target.lane){this.expose(target);return;}
  target.phase='armed';requestNativeActorMotion(target.actor,18);
 }
 private expose(target:Target){
  target.phase='exposed';
  requestNativeActorMotion(target.actor,clips[this.bindings.random.inclusive(0,5)]);
 }
 private advance(target:Target,clock:NativeWorldClock){
  if(!this.live(target))return;
  const actor=target.actor,model=actor.model!,body=actor.physics!,channel=model.channels[0]!,delta=clock.integerDelta;
  target.effect?.update?.(clock);
  const hittable=()=>{actor.flags=0x400;actor.stageFlags&=~1;};
  actor.flags=0;actor.stageFlags|=1;
  if(this.health<=0&&target.phase!=='defeated'&&target.phase!=='lethal'&&target.phase!=='retiring'){
   if(model.flags&1){this.releaseTarget(target);return;}
   this.stopEffect(target);target.phase='defeated';target.timer=this.bindings.random.inclusive(30,60)*32;
  }
  if(actor.u16(36)===1&&this.health>0){
   actor.word(36,0);this.stopEffect(target);
   if(target.lane){
    this.health-=actor.i16(1368);
    if(this.health<=0){
     requestNativeActorMotion(actor,61);
     const point:WorldPoint=[...model.position];
     this.bindings.effect(29,point,clock);this.bindings.cue(180,point);
     requestNativeActorMotion(actor,55); // 09185F replaces the preceding clip 61 request.
     target.phase='lethal';
     return;
    }
   }
   requestNativeActorMotion(actor,55);target.phase='struck';
  }
  switch(target.phase){
   case 'lowered':{
    if(this.stage==='waiting'){
     this.masks[target.lane]|=1<<target.column;
     if(this.masks[0]===63&&this.masks[1]===63){this.stage='delay';this.delay=960;}
    }else if(this.stage==='round'&&(target.lane===0?target.column!==this.selected:target.column===this.selected)){
     if(!--this.remaining){this.stage='waiting';this.masks.fill(0);}
     target.brief=this.type===2&&(this.wave-1)%4===1;
     model.flags&=~1;this.height(target,target.baseZ);
     requestNativeActorMotion(actor,clips[this.bindings.random.inclusive(0,5)]);
     target.phase='rising';target.timer=0;
     target.effect=this.bindings.effect(31,[...model.position],clock,actor);
     if(target.lane)this.bindings.arm(actor);
    }
    break;
   }
   case 'rising':{
    body.halfX=body.halfY=body.height=f(.01);body.flags|=1;
    target.timer+=delta;
    const t=Math.min(1,f(target.timer/960)),rest=f(1-t);
    this.height(target,f(target.baseZ+f(1-f(rest*rest))));
    if(target.timer>960){
     target.timer=9600;channel.flags&=~0x20;
     if(target.brief)this.sink(target);else this.arm(target);
    }
    break;
   }
   case 'exposed':
    hittable();target.timer-=delta;
    if(target.timer<=0)this.sink(target);
    else if(channel.flags&1)this.expose(target);
    break;
   case 'armed':
    hittable();target.timer-=delta;
    if((channel.flags&4)&&(channel.commands&0x1000000))this.detachBombs(actor,channel.clip,clock);
    if(channel.flags&1)this.expose(target);
    break;
   case 'struck':
    if(channel.flags&1){this.arm(target);break;}
    hittable();target.timer-=delta;if(target.timer<=0)this.sink(target);
    break;
   case 'sinking':
    target.timer+=delta;
    this.height(target,f(target.baseZ+1-Math.min(1,f(target.timer/960))));
    if(target.timer>960){channel.flags&=~0x20;this.lower(target);}
    break;
   case 'defeated':
    target.timer-=delta;
    if(target.timer<=0){
     this.scatter(model.position,model.heading,clock);
     target.phase='retiring';target.timer=0;
    }
    break;
   case 'lethal':
    target.phase='retiring';target.timer=0;
    break;
   case 'retiring':
    target.timer+=delta;
    if(target.timer>=256)this.releaseTarget(target);
    break;
  }
 }
 /** 08E860 positions two retiring-target bursts with the shared RNG. */
 private scatter(origin:WorldPoint,heading:number,clock:NativeWorldClock){
  const random=this.bindings.random,lateral=f(heading+f(Math.PI/2));
  for(const second of [false,true]){
   const z=f(origin[2]+random.float(-1.5,.5));
   const side=random.float(-1,1),front=random.float(1,1.5);
   let x=f(f(origin[0]+f(f(Math.cos(lateral))*side))+f(f(Math.cos(heading))*front));
   let y=f(f(origin[1]+f(f(Math.sin(lateral))*side))+f(f(Math.sin(heading))*front));
   let height=z;
   if(second){
    const offset=random.float(-1,1);
    x=f(x+f(f(Math.cos(lateral))*offset));y=f(y+f(f(Math.sin(lateral))*offset));
    height=f(height+random.float(-1.5,0));
   }
   const point:WorldPoint=[x,y,height];
   this.bindings.effect(29,point,clock);this.bindings.cue(180,point);
  }
 }
 private releaseTarget(target:Target){
  this.stopEffect(target);
  if(this.live(target))this.bindings.release(target.actor);
 }
 /** 0940B0 transfers the motion-marked pair from its launcher to the
  * regular actor list. 08C880 preserves the launch pose before reparenting. */
 private detachBombs(actor:NativePoolActor,clip:number,clock:NativeWorldClock){
  const mask=clip===18?1:clip===21?2:clip===26?3:0;
  if(!mask)return;
  const player=this.bindings.actors.players.player;
  if(!player?.physics)throw Error('Native 0940B0 target player body unavailable');
  for(const i of [0,2]){
   const body=actor.attachments[i],tail=actor.attachments[i+1];
   if(!(mask&(1<<(i/2)))||!body)continue;
   if(!tail?.model||!tail.physics||!body.model||!body.physics||!this.bindings.actors.owns(body)||!this.bindings.actors.owns(tail))
    throw Error('Native 0940B0 bomb attachment pair unavailable');
   const origin=this.bindings.bone(actor,body.model.i16(224),clock);
   const point:WorldPoint=[...player.physics.position];
   const b=body.physics,m=body.model,gravity=f(b.gravity*.5);
   if(gravity<=0)throw Error('Native 08C880 bomb gravity unavailable');
   const rise=this.bindings.random.float(2,4);
   const toPeak=f(rise+f(origin[2]-point[2]));
   if(toPeak<0)throw Error('Native 08C880 bomb flight height out of range');
   const lift=verticalSpeed(rise,gravity),drop=verticalSpeed(toPeak,gravity);
   const time=f(f(f(flightSeconds(lift,gravity)*.5)+f(flightSeconds(drop,gravity)*.5))*60);
   const x=f(point[0]-origin[0]),y=f(point[1]-origin[1]);
   let distance=f(f(f(Math.sqrt(f(f(x*x)+f(y*y))))-f(1.6))-1);
   let speed=f(f(distance*f(.899))/time),bounce=f(lift*f(.4));
   actor.attachments[i]=actor.attachments[i+1]=null;
   body.update=tail.update=null;
   m.parent=null;m.word(224,0);
   tail.model.parent=m;tail.model.word(224,1);
   tail.physics.position.fill(0);tail.model.position.fill(0);
   this.bindings.placement.place(body,origin,0);b.groundHeight=-100;
   m.heading=f(Math.atan2(y,x));m.float(120,f(m.f32(120)*2));m.float(124,f(m.f32(124)*2));
   b.flags=18;b.contactFlags=0;b.gravity=gravity;b.verticalVelocity=lift;
   const bomb:TargetBomb={body:{actor:body,generation:body.allocationGeneration},tail:{actor:tail,generation:tail.allocationGeneration}};
   this.bombs.add(bomb);
   let fuse=0,timer=256,phase=0;
   const advance=(_actor:NativeWorldActor,sample:NativeWorldClock)=>{
    if(!this.live(bomb.body)||!this.live(bomb.tail)){this.releaseBomb(bomb);return;}
    this.bindings.surface(body,sample);
    const delta=sample.integerDelta;
    if(phase===0){
     b.below=f(-.2);
     if(b.contactFlags&2){
      timer-=delta;speed=f(speed*f(.4));bounce=f(bounce*f(.4));
      b.verticalVelocity=bounce;
      if(distance>.5&&speed<f(.02))speed=f(.02);
     }
     const step=f(speed*sample.normalizedDelta);
     b.pendingMovement[0]=f(f(Math.cos(m.heading))*step);
     b.pendingMovement[1]=f(f(Math.sin(m.heading))*step);
     m.float(128,f(m.f32(128)+f(sample.normalizedDelta*f(.3490658700466156))));
     distance=f(distance-step);
     if(distance<=f(.3)){
      timer=1920;fuse=3840;phase=1;
      requestNativeActorMotion(tail,2);
     }else if(timer<=0)timer=96;
    }else if(phase===1){
     if(timer>0)timer-=delta;
     fuse-=delta;
     if(fuse<=0){
      const position:WorldPoint=[...m.position];
      this.bindings.effect(150,position,sample,undefined,m.heading);this.bindings.cue(180,position);
      phase=2;timer=0;
     }
    }else{
     timer+=delta;
     if(timer>960)this.releaseBomb(bomb);
     else this.bombContact(body,f(timer/960));
    }
   };
   body.update=advance;advance(body,clock);
  }
 }
 /** 08C470 queries the common posed capsule list and publishes the normal
  * attack mailbox with the original null attacker. */
 private bombContact(actor:NativePoolActor,progress:number){
  const from:WorldPoint=[...actor.model!.position],radius=f(f(progress*2)+.5);
  const to:WorldPoint=[from[0],from[1],f(f(from[2]+.5)+f(progress*2))];
  const candidates=[...this.bindings.actors.ordered()].filter((a):a is NativePoolActor=>a instanceof NativePoolActor);
  for(const {actor:target,impact} of nativeCapsuleContacts(candidates,actor,from,to,radius,1,0,0)){
   if(target.stageFlags&1)continue;
   target.word(1368,1);target.word(1370,8);target.bytes[1372]=1;target.hitSource=null;
   target.stageFlags|=8;impact.forEach((n,i)=>target.float(40+4*i,n));
   target.word(38,target.u16(36));target.word(36,1);
  }
 }
 private releaseBomb(bomb:TargetBomb){
  this.bombs.delete(bomb);
  if(this.live(bomb.tail))this.bindings.release(bomb.tail.actor);
  if(this.live(bomb.body))this.bindings.release(bomb.body.actor);
 }
 releaseDetachedBombs(){
  for(const bomb of this.bombs)this.releaseBomb(bomb);
 }
 /** 091FD0 releases the camera anchor before 0931A0 hands the POST_OBJ
  * actors to 08C370. Their motion continues in the regular world list. */
 private finishChallenge(){
  const props=this.props.filter(lease=>this.live(lease));
  if(props.some(({actor})=>!actor.model||!actor.physics||actor.physics.gravity<=0))
   throw Error('Native 08C690 target scenery body or model unavailable');
  if(this.base&&this.live(this.base))this.bindings.release(this.base.actor);
  this.base=undefined;
  const {globals,random,placement,release}=this.bindings;
  for(const lease of props){
   const actor=lease.actor,body=actor.physics!,model=actor.model!;
   actor.flags=64;
   body.flags=18;body.contactFlags=0;body.ignoreMask=0;body.supportMask=0;
   body.below=body.height=f(.01);
   const height=f(random.float(1,4)*4);
   body.verticalVelocity=verticalSpeed(height,body.gravity);
   model.float(132,nativeDegreesToRadians(random.inclusive(-60,60)));
   model.float(128,nativeDegreesToRadians(random.inclusive(-60,60)));
   model.heading=nativeDegreesToRadians(random.float(-60,60));
   placement.place(actor,[...model.position],1);
   const heading=nativeDegreesToRadians(random.inclusive(-180,180));
   const spin=f(nativeDegreesToRadians(random.inclusive(-18,18))*.5);
   const speed=f(random.float(180,240)/1000);
   const flight=flightSeconds(body.verticalVelocity,body.gravity);
   const duration=f(f(flight*f(.9))*1920);
   let remaining=duration;
   actor.update=(_actor,clock)=>{
    if(!this.live(lease))return;
    remaining=f(remaining-clock.integerDelta);
    const ratio=f(remaining/duration),alpha=f(f(ratio*127)*ratio);
    if(alpha<8){release(actor);return;}
    model.dword(248,model.u32(248)|0x10000000);
    model.bytes[217]=Math.trunc(alpha);
    const dt=clock.normalizedDelta;
    body.pendingMovement[0]=f(f(f(Math.cos(heading))*speed)*dt);
    body.pendingMovement[1]=f(f(f(Math.sin(heading))*speed)*dt);
    model.heading=f(model.heading+f(f(f(dt*spin)*ratio)*ratio));
   };
  }
  this.props=[];
  if(globals.cameraOverride===this.override)globals.cameraOverride=null;
  this.stage='finished';
 }
 dispose(){
  if(this.stage==='closed')return;
  this.stage='closed';
  const g=this.bindings.globals;
  if(g.cameraOverride===this.override)g.cameraOverride=null;
  if(this.base&&this.live(this.base)&&this.base.actor.update===this.baseUpdate){
   this.base.actor.update=this.previousBaseUpdate??null;
  }
  for(const target of this.owned)this.releaseTarget(target);
  this.owned.length=0;this.base=undefined;this.props=[];
 }
}
