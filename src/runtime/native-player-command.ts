import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativeGameState} from './native-game-state.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import {NativeEventDataResource} from './native-event-resource.ts';
import {NativePoolActor} from './native-actor-pool.ts';
type Coordinates=readonly[number,number,number];
export type NativePlayerCommandDependencies={debug:boolean;chasers:(current:()=>boolean)=>void|Promise<void>;camera:(angle:number)=>void;restorePlayer:(actor:NativePoolActor)=>void;restoreChasers:()=>void;floor:(actor:NativePoolActor)=>number;noFloorMode:()=>void;scheduleAC1D0:(current:()=>boolean)=>void|Promise<void>;};
/** 09E6D0 ->A7AF0 ->06C980. Uses canonical EV tasks and world player.
 * All downstream effects are required; missing dependencies never mean success. */
export class NativePlayerCommand<T>{
 private ctx:NativeScriptContexts;private game:NativeGameState;private factory:NativePlayerCreation<T>;private placement:NativeActorPlacement;private deps:NativePlayerCommandDependencies;
 constructor(ctx:NativeScriptContexts,game:NativeGameState,factory:NativePlayerCreation<T>,placement:NativeActorPlacement,deps:NativePlayerCommandDependencies){this.ctx=ctx;this.game=game;this.factory=factory;this.placement=placement;this.deps=deps;}
 async execute(ids:Coordinates){const world=this.ctx.globals.world;if(!(world.flags&0x100000)&&world.flags&0x100)return;if(!(world.flags&0x100000))this.game.setPlacementCoordinates(ids);if(world.flags&0x100000)throw Error('Native player command prepass must use existing023500 owner');
  const events=this.ctx.events,current=()=>{try{return this.ctx.events===events;}catch{return false;}},[eventId,group,id]=ids;let resource:NativeEventDataResource|undefined;
  if(eventId&&group&&id){const ev=events.find(e=>e.id===eventId);if(!(ev?.resource instanceof NativeEventDataResource)||ev.flags&255)throw Error('Native player EV runtime task owner unavailable');resource=ev.resource;
   for(const task of resource.runtime.tasks){if(!task.active||task.phase!=='initialized'||task.type!==32||task.eventId!==eventId||task.group!==group)continue;const count=(task.records.length<<24)>>24;for(let i=0;i<count;i++){const r=task.records[i],v=new DataView(r.buffer,r.byteOffset,r.length);if(v.getUint16(10,true)!==id)continue;const actor=this.deps.debug?await this.factory.createCharacter(1,current):await this.factory.createPlayer(this.game,current,true);if(!current())throw Error('Native player command context changed during creation');if(actor){this.placement.playerRecord(actor,r);}}}
  }
  const owners=this.factory.pool.lifecycle.players;if(!owners.player)await this.factory.createPlayer(this.game,current,true);if(!current())throw Error('Native player command context changed during creation');const player=owners.player as NativePoolActor|null;
  if(player){if(world.flags&0x100||!resource){this.deps.restorePlayer(player);if(this.deps.floor(player)>=1000){world.flags=(world.flags&0xfffffabf)|0x440;this.deps.noFloorMode();return;}}
   else{let found=false;for(const task of resource.runtime.tasks){if(found)break;if(!task.active||task.phase!=='initialized'||task.type!==32||task.eventId!==eventId||task.group!==group)continue;const count=(task.records.length<<24)>>24;for(let i=0;i<count;i++){const r=task.records[i],v=new DataView(r.buffer,r.byteOffset,r.length);if(v.getUint16(10,true)!==id)continue;this.deps.camera(Math.fround(Math.fround(v.getInt16(r[2602]&2?2600:2592,true)*Math.fround(6.2831855))/360));found=true;break;}}}
   await this.deps.chasers(current);if(!current())throw Error('Native player command context changed during chaser creation');if(world.flags&0x100||!resource)this.deps.restoreChasers();}
  const restoreMusic=world.flags&0x400?this.deps.scheduleAC1D0(current):undefined;
  this.ctx.globals.scriptFlags|=0x10000000;world.flags&=0xfffffaff;
  if(restoreMusic){await restoreMusic;if(!current())throw Error('Native player command context changed during BGM restoration');}
 }
}
