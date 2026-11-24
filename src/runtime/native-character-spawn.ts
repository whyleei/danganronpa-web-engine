import type {NativeWorldActor} from './native-world-state.ts';
import {NativePoolActor} from './native-actor-pool.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import type {NativeSceneTables} from './scene-data.ts';
import {bindNativePlayerMotionBanks} from './native-player-motion-request.ts';
import type {NativeActorModel} from './native-actor-pool.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {nativeAngleDifference,nativeBearing,nativeWrapAngle} from './player-controller.ts';
import {nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiMotionActor,type NativeAiSequenceState} from './native-ai-sequence.ts';
import {applyNativeActorMotion} from './native-player-post-motion.ts';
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
type ClassZeroFrame={clock:NativeWorldClock;pose:NativeModelPose;motion:NativeModelMotion;collision:NativeMapCollision;player:NativePoolActor|null};
const wait3Cycles=new Int32Array([30,0,0,0,11,0,75,0]);
const wait3Loop=new Int32Array([31,0,0,1,11,0,75,0]);
const waitMotionIds=new Map([[5,1],[6,40],[7,45],[8,46],[9,68],[11,47],[12,48],[13,80],[14,81],[15,82]]);
const f=Math.fround;

/** The class-0 controller references existing work, body, model and channels. */
class PlacedEnemyController {
 readonly actor:NativePoolActor;
 readonly cameraEnabled=true;
 readonly profile:ControllerProfile[];
 readonly origin:Position;
 heading:number;
 updates=0;
 private readonly turn=f(Math.PI/4);
 private smoothedHeading:number;
 private readonly basis=Float32Array.of(1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1);
 private readonly bone=new Float32Array(3);
 private readonly timers=new Float32Array(8);
 private readonly floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private readonly sequence:NativeAiSequenceState={words:null,pc:0,lastOpcode:0,delay:0,initialDelay:0,timers:new Float32Array(8),timerIndex:0,variables:new Int16Array(8),propagateMotion:false};
 private commands:Array<{command:number;argument:number;extra:number}>|null=null;
 private cursor=0;
 private repeats=0;
 private state=1;
 private target:NativePoolActor|null=null;
 private removalDelay=30;
 private effectPending=false;
 readonly releaseActor:()=>void;
 constructor(actor:NativePoolActor,tuning:DataView,releaseActor:()=>void){
  this.actor=actor;
  this.releaseActor=releaseActor;
  this.origin=[...actor.model!.position];
  this.heading=actor.model!.heading;
  this.smoothedHeading=this.heading;
  this.profile=Array.from({length:46},(_,index)=>{
   const at=82+Math.min(index,15)*8;
   const radians=(degrees:number)=>Math.fround(Math.fround(degrees*Math.fround(6.2831855))/360);
   return {left:radians(tuning.getInt16(at+2,true)),right:radians(tuning.getInt16(at+4,true)),action:tuning.getInt16(at,true)};
  });
 }
 placeHeading(heading:number){this.heading=this.smoothedHeading=heading;}
 private loadCommands(){
  const source=this.actor.eventPlacement;
  if(!source)throw Error('Native038050 POST_ENM work owner unavailable');
  const view=new DataView(source.buffer,source.byteOffset,source.byteLength);
  const commands=[];
  for(let i=0;i<64;i++){
   const at=2602+8*i,type=view.getInt16(at,true),arg=view.getInt16(at+2,true);
   const motion=waitMotionIds.get(type);
   if(motion!==undefined)commands.push({command:46,argument:motion,extra:arg});
   else if(type===21)commands.push({command:60,argument:arg,extra:view.getInt16(at+4,true)});
   else if(type!==0)throw Error('Native038050 POST_ENM action unavailable: '+type);
  }
  if(!commands.length)throw Error('Native03CF00 default controller sequence unavailable');
  this.commands=commands;
 }
 private ai(frame:ClassZeroFrame){
  const state=this.sequence;
  if(this.state===3){this.target=frame.player;return;}
  if(this.state!==1)throw Error('Native03CF60 class0 state unavailable: '+this.state);
  if(!this.commands)this.loadCommands();
  if(state.words){
   const model=this.actor.model!;
   const bind=(m:NativeActorModel):NativeAiMotionActor=>({
    get modelFlags(){return m.flags;},set modelFlags(value){m.flags=value;},
    channels:m.channels.filter(c=>c!==null),hasClip:id=>!!frame.motion.findClip(m,id),linked:[null,null]
   });
   const ready=updateNativeAiSequence(state,{
    motion:request=>requestNativeAiMotion(bind(model),request,semantic=>nativeEnemyMotionClip(0,semantic)),
    motionFlags:channel=>{
     const c=model.channels[channel];
     if(!c)throw Error('Native02BFE0 class0 motion channel absent');
     return c.flags;
    }
   },frame.clock.normalizedDelta);
   if(ready){
    if(this.repeats>0){this.repeats--;state.pc=state.lastOpcode=0;}
    else state.words=null;
   }
   return;
  }
  if(this.cursor===this.commands!.length)this.cursor=0;
  const cmd=this.commands![this.cursor++];
  this.actor.stageFlags&=~1;
  this.actor.physics!.flags&=0xdfef;
  if(cmd.command===46){
   if(cmd.extra<0)throw Error('Native02A4B0 negative cycle count unavailable');
   state.variables[0]=cmd.argument;
   state.words=cmd.extra?wait3Cycles:wait3Loop;
   state.pc=state.lastOpcode=state.delay=state.initialDelay=0;
   this.repeats=Math.max(0,cmd.extra-1);
  }else{
   // 039AC0(60) -> 037F80(0) / 03DE50(0,1): publish the target and
   // defer attached effects until the later controller phase.
   this.state=3;
   this.target=frame.player;
   this.effectPending=true;
  }
 }
 /** 040F80 / 038F60, supported class0 scripted wait and target acquisition. */
 update(frame:ClassZeroFrame){
  const {actor}=this,{model,physics:body}=actor;
  if(!model||!body)throw Error('Native038F60 controller detached from actor');
  const command=actor.workView.getInt16(190,true);
  if(command!==0&&command!==9)throw Error('Native038F60 external enemy action unavailable: '+command);
  let wanted=model.heading;
  if(command===9&&this.target?.model)wanted=nativeBearing([...model.position],[...this.target.model.position]);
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

  // 02AA70 ordinary grounded state. Motion displacement is consumed through
  // 024DA0 in phase 4c and applied by the next canonical body solve.
  model.flags&=~1;body.flags&=~0x80;
  body.maxDrop=body.contactFlags&1?2:25;
  if(!(body.contactFlags&1)){
   const [x,y]=model.position;
   const floor=frame.collision.sampleFloor(x,y,body.groundHeight,0,false,this.floor);
   if(floor.height!==frame.collision.noFloor)body.groundHeight=floor.height;
  }
  body.ignoreMask|=0x1000000;
  this.ai(frame);
  this.updates++;
 }
 advanceTimers(clock:NativeWorldClock){
  for(let i=0;i<this.timers.length;i++)if(this.timers[i]>0)this.timers[i]=Math.max(0,f(this.timers[i]-f(clock.normalizedDelta*f(.5))));
 }
 finish(frame:ClassZeroFrame){
  const model=this.actor.model!;
  if(this.effectPending&&this.effectBone&&(model.flags&0x2000)){
   frame.pose.evaluate(model,frame.clock);
   frame.pose.bonePosition(model,this.effectBone,this.bone,0);
  }
  if(this.actor.workView.getInt16(80,true)<=0)throw Error('Native0369E0 class0 hit reaction unavailable');
  applyNativeActorMotion(this.actor,frame.clock.floatingDelta);
  if(this.actor.workView.getInt16(190,true)===29){
   if(this.removalDelay>0)this.removalDelay--;
   else throw Error('Native041C40 defeated controller removal unavailable');
  }
 }
 private effectBone=0;
 setEffectBone(value:number){this.effectBone=value;}
 dispose(){this.profile.length=0;this.target=null;this.commands=null;this.sequence.words=null;}
}

type PlacedEnemyBindings={
 placement:NativeActorPlacement; tables:NativeSceneTables; characters:Uint8Array;
 loadTuning:()=>Promise<Uint8Array>; collision:()=>NativeMapCollision|null; current:()=>boolean;
};
/** Normal 0247F0 / 03E160 placement over the same pool used by 7026. */
export class NativePlacedEnemies<T> {
 private readonly chars:DataView;
 private readonly factory:NativePlayerCreation<T>;
 private readonly bindings:PlacedEnemyBindings;
 private tuning?:Promise<Uint8Array>;
 constructor(factory:NativePlayerCreation<T>,bindings:PlacedEnemyBindings){
  this.factory=factory;
  this.bindings=bindings;
  const {characters}=bindings;
  this.chars=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
 }
 private async enemyRow(id:number){
  const source=await (this.tuning??=this.bindings.loadTuning());
  const table=new DataView(source.buffer,source.byteOffset,source.byteLength);
  const index=id-5,base=Number(table.getBigUint64(24,true)),at=base+232*index;
  if(index<0||index>=table.getUint32(32,true)||!Number.isSafeInteger(at)||at+232>source.length)
   throw Error('Native03DEA0 ENEMY64 row unavailable');
  return new DataView(source.buffer,source.byteOffset+at,232);
 }
 private release(actor:NativePoolActor){
  this.factory.releaseAttachments(actor);
  this.factory.pool.lifecycle.release(actor);
 }
 discard(actor:NativeWorldActor){
  const actors=this.factory.pool.lifecycle;
  if(!(actor instanceof NativePoolActor)||!actors.owns(actor))return;
  const slot=actors.players.controllers.findIndex(c=>c?.actor===actor);
  if(slot!==-1)actors.releaseController(slot);
  else this.release(actor);
 }
 private initialize(actor:NativePoolActor,row:number,tuning:DataView,position:Position,heading:number){
  const {pool}=this.factory,actors=pool.lifecycle,owners=actors.players,body=actor.physics,model=actor.model;
  if(!body||!model)throw Error('Native03E160 actor body/model unavailable');
  if(actor.flags&8)throw Error('Native03DEA0 difficulty-sensitive actor unavailable');
  const {placement,characters}=this.bindings,collision=this.bindings.collision();
  if(!collision)throw Error('Native03E160 placement collision unavailable');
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
  for(const [out,input] of [[80,2],[82,4],[84,6],[86,6]])work.setInt16(out,tuning.getInt16(input,true),true);
  for(let i=0;i<15;i++)work.setInt16(200+2*i,tuning.getInt16(2*(i<5?4+i:13+i),true),true);
  work.setUint32(230,6553700,true);
  for(let i=0;i<2;i++)work.setFloat32(192+i*4,Math.fround(tuning.getInt16(30+i*2,true)*Math.fround(.01)),true);

  // Class 0 virtual +88 clears body bit 4 at 03C786. 039A90 adds the
  // secondary channel from the same pool (BA2D0 releases both channels).
  const controller=new PlacedEnemyController(actor,tuning,()=>this.release(actor));
  body.flags&=~4;
  model.channels[1]=pool.allocateChannel();
  owners.controllers[slot]=controller;
  owners.controllerCount++;

  placement.place(actor,position,2);
  placement.heading(actor,heading);
  controller.placeHeading(heading);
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
 updateControllers(phase:0|1|2,clock:NativeWorldClock,pose:NativeModelPose,motion:NativeModelMotion){
  const actors=this.factory.pool.lifecycle,{controllers,player}=actors.players;
  const collision=this.bindings.collision();
  for(const controller of controllers){
   if(!controller)continue;
   if(!(controller instanceof PlacedEnemyController)||!actors.owns(controller.actor)||!collision)
    throw Error('Native086100 class0 controller owner unavailable');
   const frame={clock,pose,motion,collision,player:player instanceof NativePoolActor?player:null};
   if(phase===0)controller.update(frame);
   else if(phase===1)controller.advanceTimers(clock);
   else controller.finish(frame);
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
     const base=Number(this.chars.getBigUint64(24,true)),row=base+72*p.characterId;
     if(this.chars.getInt16(row+2,true)!==6)throw Error('Native03DEA0 unverified enemy class for character '+p.characterId);
     const tuning=await this.enemyRow(p.characterId);
     const actor=await this.factory.createCharacter(p.characterId,current,true);
     if(!actor)return null;
     allocated=actor;
     if(!current())throw Error('Native06BCF0 character creation cancelled');
     this.initialize(actor,row,tuning,p.position,p.heading);
     return actor;
    },
    configure:(actor,mode,position)=>placement.place(actor as NativePoolActor,position,mode),
    modelReady:(actor,heading)=>placement.heading(actor as NativePoolActor,heading),
    bindPlacement:(actor,source)=>{(actor as NativePoolActor).eventPlacement=source;},
    enter:actor=>{
     // 048461-048476 retains the POST_ENM work pointer and clears work+272.
     if(actor.flags8&0x211f||actor.flags&0x100||!(actor.flags&0x804))
      throw Error('Native0482D0 enemy placement flags unavailable');
     (actor as NativePoolActor).workView.setBigUint64(272,0n,true);
    }
   });
  }catch(error){
   const actor=allocated as NativePoolActor|null;
   if(actor)this.discard(actor);
   throw error;
  }
 }
}

/** 06C6BE tag is stored on the actor returned by the native EV factory. */
export function tagNativePlacedActor(actor:NativeWorldActor,eventId:number,group:number,id:number){
 if(!(actor instanceof NativePoolActor))throw Error('Native06C6BE pooled actor required');
 actor.word(56,eventId);
 actor.bytes[58]=group;
 actor.bytes[59]=id;
}
