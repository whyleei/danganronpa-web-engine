import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativeGameState} from './native-game-state.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import {NativeEventDataResource} from './native-event-resource.ts';
import {NativePoolActor} from './native-actor-pool.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
import {nativeBearing,type Point3} from './player-controller.ts';
type Coordinates=readonly[number,number,number];
export type NativePlayerCommandDependencies={debug:boolean;chasers:(current:()=>boolean)=>void|Promise<void>;camera:(angle:number)=>void;restorePlayer:(actor:NativePoolActor)=>void;restoreChasers:()=>void;floor:(actor:NativePoolActor)=>number;noFloorMode:()=>void;scheduleAC1D0:(current:()=>boolean)=>void|Promise<void>;revealSavedWorld?:()=>void;restoreSavedTimers?:(current:()=>boolean)=>void|Promise<void>;prepareAlternate?:()=>Promise<void>;};

const f=Math.fround;
function distanceSquared(a:Point3,b:Point3){
 const x=f(a[0]-b[0]),y=f(a[1]-b[1]);
 return f(f(x*x)+f(y*y));
}

/** 09AB00 / 09AAB0 / 09AA20 use the existing checkpoint and chaser
 * globals. Actor and model leases remain with the world. */
export class NativeSavePositions {
 private readonly memory:NativePlayerStartupGlobals;
 private readonly actors:NativeActorLifecycle;
 private readonly placement:Pick<NativeActorPlacement,'place'>;
 private readonly camera:(angle:number)=>void;
 private readonly maxDistanceSquared:number;
 constructor(memory:NativePlayerStartupGlobals,actors:NativeActorLifecycle,placement:Pick<NativeActorPlacement,'place'>,
  camera:(angle:number)=>void,params:Uint8Array){
  this.memory=memory;this.actors=actors;this.placement=placement;this.camera=camera;
  const table=new DataView(params.buffer,params.byteOffset,params.byteLength),base=Number(table.getBigUint64(24,true));
  if(!Number.isSafeInteger(base)||base<32||base+32>params.length)throw Error('Native 09AB00 PARAMS64 unavailable');
  const distance=f(f(table.getInt32(base+28,true))*f(.01));this.maxDistanceSquared=f(distance*distance);
 }
 private model(actor:NativePoolActor){
  if(!this.actors.owns(actor)||!actor.model||!actor.physics)throw Error('Native checkpoint actor lease unavailable');
  return actor.model;
 }
 private historyPoint(history:Float32Array,index:number):Point3{
  return [history[index*3],history[index*3+1],history[index*3+2]];
 }
 private writePoint(at:number,p:Point3){p.forEach((value,i)=>this.memory.float(at+i*4,value));}
 private readPoint(at:number):Point3{return [this.memory.readFloat(at),this.memory.readFloat(at+4),this.memory.readFloat(at+8)];}
 capture(){
  const {memory:g,actors}=this,{player,chasers}=actors.players;
  if(!(player instanceof NativePoolActor))throw Error('Native 09AB00 player owner unavailable');
  const model=this.model(player);
  const saved:({position:Point3;heading:number}|null)[]=[];
  let displaced:{position:Point3;history:Float32Array;index:number}|undefined;
  for(const actor of chasers.slice(0,2)){
   if(!actor){saved.push(null);continue;}
   if(!(actor instanceof NativePoolActor))throw Error('Native 09AB00 chaser owner unavailable');
   const chaser=this.model(actor);
   if(displaced){
    const next=displaced.index-2,index=next<0?next+255:next;
    const position=this.historyPoint(displaced.history,index);
    saved.push({position,heading:nativeBearing(position,displaced.position)});continue;
   }
   const target=actor.followTarget;
   if(!target)throw Error('Native 09AB00 chaser follow target unavailable');
   const targetPosition:Point3=[...this.model(target).position];
   if(distanceSquared(chaser.position,targetPosition)<this.maxDistanceSquared){
    saved.push({position:[...chaser.position],heading:chaser.heading});continue;
   }
   const history=actor.followHistory,start=actor.workView.getUint16(110,true);
   if(!history||history.length!==768||start>255)throw Error('Native 062F10 chaser history unavailable');
   let index=start;
   do{
    if(distanceSquared(targetPosition,this.historyPoint(history,index))>=this.maxDistanceSquared){
     index=(index+1)&255;break;
    }
    index=(index-1)&255;
   }while(index!==start);
   const position=this.historyPoint(history,index);
   saved.push({position,heading:nativeBearing(position,targetPosition)});
   displaced={position,history,index};
  }
  this.writePoint(0x7b9920,player.physics!.position);
  g.float(0x7b992c,model.heading);g.float(0x7b9930,g.readFloat(0x802cdc));
  g.word(0x7b9732,0);g.dword(0x7b9734,0);g.dword(0x7b991c,1);
  for(const [i,entry] of saved.entries()){
   this.writePoint(0x7eaac8+12*i,entry?.position??[0,0,0]);
   g.float(0x7eaae0+4*i,entry?.heading??0);g.dword(0x7eaae8+4*i,Number(entry!==null));
  }
 }
 restorePlayer(actor:NativePoolActor){
  const model=this.model(actor),g=this.memory;
  this.placement.place(actor,this.readPoint(0x7b9920),2);
  model.heading=g.readFloat(0x7b992c);model.placementRevision++;
  this.camera(g.readFloat(0x7b9930));g.dword(0x7b991c,0);
 }
 restoreChasers(){
  const g=this.memory;
  if(g.readByte(0x7eaac6)<25)return;
  this.actors.players.chasers.slice(0,2).forEach((actor,i)=>{
   if(!actor||!g.readDword(0x7eaae8+4*i))return;
   if(!(actor instanceof NativePoolActor))throw Error('Native 09AA20 chaser owner unavailable');
   const model=this.model(actor);
   this.placement.place(actor,this.readPoint(0x7eaac8+12*i),2);
   model.heading=g.readFloat(0x7eaae0+4*i);model.placementRevision++;
  });
 }
}
/** 09E6D0 ->A7AF0 ->06C980. Uses canonical EV tasks and world player.
 * All downstream effects are required; missing dependencies never mean success. */
export class NativePlayerCommand<T>{
 private ctx:NativeScriptContexts;private game:NativeGameState;private factory:NativePlayerCreation<T>;private placement:NativeActorPlacement;private deps:NativePlayerCommandDependencies;
 constructor(ctx:NativeScriptContexts,game:NativeGameState,factory:NativePlayerCreation<T>,placement:NativeActorPlacement,deps:NativePlayerCommandDependencies){this.ctx=ctx;this.game=game;this.factory=factory;this.placement=placement;this.deps=deps;}
 /** 0738E0 prepares character 1. Also stage the selected bank/model when the
  * browser's state-1 owner will need a different resident player. */
 async prepareAutomaticPlacement(current:()=>boolean){
  await this.factory.prepareCharacter(1,current);
  const scripted=!!(this.game.flags[500>>>5]>>>(500&31)&1),model=scripted?4:this.game.nativeBoot.playerModelId;
  if(!this.deps.debug&&model!==1)await this.factory.prepareCharacter(model,current);
  if(!this.deps.debug&&!scripted&&(model<1||model>3))await this.deps.prepareAlternate?.();
  if(!current())throw Error('Native 0738E0 player preparation cancelled');
 }
 /** 070870 uses 024A10, BCB40/BCAA0 and 024120(0), without the regular
  * LIN command's chaser, save-position or camera-heading side effects. */
 async startAutomaticPlacement(record:Uint8Array,current:()=>boolean){
  const world=this.factory.pool.lifecycle;
  if(this.ctx.globals.world.flags&0x100000)throw Error('Native 070870 player activation during EV preparation');
  if(!this.deps.debug&&world.players.player)throw Error('Native 070870 previous player state still owned');
  const actor=this.deps.debug?await this.factory.createCharacter(1,current,true):await this.factory.createPlayer(this.game,current,true);
  if(!actor)return;
  const generation=actor.allocationGeneration;
  const rollback=()=>{
   if(!world.owns(actor)||actor.allocationGeneration!==generation)return;
   if(!this.deps.debug)world.discardPlayer(actor);
   else{this.factory.releaseAttachments(actor);world.release(actor);}
  };
  try{
   if(!current())throw Error('Native 070870 player placement cancelled');
   this.placement.playerRecord(actor,record);
   if(!this.deps.debug)actor.update=null;
   return {actor,rollback};
  }catch(error){rollback();throw error;}
 }
 async execute(ids:Coordinates){
  const world=this.ctx.globals.world;
  if(!(world.flags&0x100000)&&world.flags&0x100)return;
  if(!(world.flags&0x100000))this.game.setPlacementCoordinates(ids);
  return this.place(ids);
 }
 /** A7DD0 calls A7AF0 only for a missing player. The rest of the restore
  * runs even when the ordinary world already retained its player. */
 async restoreFromBoundary(){
  const current=this.currentContext(),world=this.ctx.globals.world;
  if(!this.factory.pool.lifecycle.players.player)await this.place(this.game.placementCoordinates,false);
  if(!current())throw Error('Native A7DD0 saved placement context changed');
  if(world.flags&0x800000){
   if(!this.deps.revealSavedWorld)throw Error('Native A7DD0/0025D0 fade owner unavailable');
   this.deps.revealSavedWorld();
  }
  if(this.game.gameFlags.flags&0x18){
   if(!this.deps.restoreSavedTimers)throw Error('Native A7DD0 saved timer owner unavailable');
   await this.deps.restoreSavedTimers(current);
   if(!current())throw Error('Native A7DD0 saved timer context changed');
  }
  await this.deps.scheduleAC1D0(current);
  if(!current())throw Error('Native A7DD0 saved BGM context changed');
  this.game.snapshot();world.flags&=~0x500;
 }
 private currentContext(){
  const events=this.ctx.events;
  return ()=>{try{return this.ctx.events===events;}catch{return false;}};
 }
 private async place(ids:Coordinates,scheduleMusic=true){const world=this.ctx.globals.world;if(world.flags&0x100000)throw Error('Native player command prepass must use existing023500 owner');
  const events=this.ctx.events,current=this.currentContext(),[eventId,group,id]=ids;let resource:NativeEventDataResource|undefined;
  if(eventId&&group&&id){const ev=events.find(e=>e.id===eventId);if(!(ev?.resource instanceof NativeEventDataResource)||ev.flags&255)throw Error('Native player EV runtime task owner unavailable');resource=ev.resource;
   for(const task of resource.runtime.tasks){if(!task.active||task.phase!=='initialized'||task.type!==32||task.eventId!==eventId||task.group!==group)continue;const count=(task.records.length<<24)>>24;for(let i=0;i<count;i++){const r=task.records[i],v=new DataView(r.buffer,r.byteOffset,r.length);if(v.getUint16(10,true)!==id)continue;const actor=this.deps.debug?await this.factory.createCharacter(1,current):await this.factory.createPlayer(this.game,current,true);if(!current())throw Error('Native player command context changed during creation');if(actor){this.placement.playerRecord(actor,r);}}}
  }
  const owners=this.factory.pool.lifecycle.players;if(!owners.player)await this.factory.createPlayer(this.game,current,true);if(!current())throw Error('Native player command context changed during creation');const player=owners.player as NativePoolActor|null;
  if(player){if(world.flags&0x100||!resource){this.deps.restorePlayer(player);if(this.deps.floor(player)>=1000){world.flags=(world.flags&0xfffffabf)|0x440;this.deps.noFloorMode();return;}}
   else{let found=false;for(const task of resource.runtime.tasks){if(found)break;if(!task.active||task.phase!=='initialized'||task.type!==32||task.eventId!==eventId||task.group!==group)continue;const count=(task.records.length<<24)>>24;for(let i=0;i<count;i++){const r=task.records[i],v=new DataView(r.buffer,r.byteOffset,r.length);if(v.getUint16(10,true)!==id)continue;this.deps.camera(Math.fround(Math.fround(v.getInt16(r[2602]&2?2600:2592,true)*Math.fround(6.2831855))/360));found=true;break;}}}
   await this.deps.chasers(current);if(!current())throw Error('Native player command context changed during chaser creation');if(world.flags&0x100||!resource)this.deps.restoreChasers();}
  const restoreMusic=scheduleMusic&&world.flags&0x400?this.deps.scheduleAC1D0(current):undefined;
  this.ctx.globals.scriptFlags|=0x10000000;world.flags&=0xfffffaff;
  if(restoreMusic){await restoreMusic;if(!current())throw Error('Native player command context changed during BGM restoration');}
 }
}
