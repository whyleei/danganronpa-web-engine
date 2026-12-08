import type {NativeWorldActor,NativeWorldModel,NativeWorldPhysics} from './native-world-state.ts';
export type NativeActorAllocation={actor:NativeWorldActor;poolIndex:number;stateId:number;work:{pooled:boolean;dispose?:()=>void}|null};
export type NativeActorLifecycleBindings={releaseModel?:(model:NativeWorldModel)=>void;releasePhysics?:(physics:NativeWorldPhysics)=>void;releasePlayerAttachments?:(actor:NativeWorldActor)=>void;onReleased?:(actor:NativeWorldActor,wasInteractionCandidate:boolean)=>void;stateExit:ReadonlyMap<number,((actor:NativeWorldActor)=>void)|null>};
type Node={allocation:NativeActorAllocation;previous:Node;next:Node};
type InteractionSlot={actor:NativeWorldActor;serial:number};
export type NativeInteractionCandidate={kind:'empty'}|{kind:'released'|'stale';serial:number}|({kind:'live'}&InteractionSlot);
type NativeActorController={
 actor:NativeWorldActor;dispose:()=>void;releaseActor:(actor:NativeWorldActor)=>void;
 cameraEnabled?:boolean;cameraActor?:()=>NativeWorldActor|null;playerSeparationRadius?:number;scriptDefeated?:()=>boolean;
};
export type NativePlayerOwners={player:NativeWorldActor|null;chasers:[NativeWorldActor|null,NativeWorldActor|null];attachments:({dispose:()=>void}|null)[];attachmentCount:number;controllers:(NativeActorController|null)[];controllerCount:number;selectedController:number;markerByte:number};
/** 040190 scans slots in index order, then returns the first camera actor. */
export function nativeDirectedCameraController(players:NativePlayerOwners){
 for(const controller of players.controllers){
  if(!controller||!(controller.actor.flags&8))continue;
  if(controller.cameraEnabled===undefined)throw Error('Native040190 controller camera flag3233 unavailable');
  if(controller.cameraEnabled){
   if(!controller.cameraActor)throw Error('Native040190 controller virtual80 unavailable');
   return controller;
  }
 }
 return null;
}
export function nativeControllerCameraActor(players:NativePlayerOwners){
 return nativeDirectedCameraController(players)?.cameraActor?.()??null;
}
/** B9D00 unlink and BA850 actor release;0227E0 player/controller cleanup.
 * Existing allocations supply their original index, state and world list order;
 * NativeActorPool uses0013F0/B9C20 free allocation on this same list. References stay
 * intact. Missing destructors stop rather than dropping live resources. */
export class NativeActorLifecycle {
 readonly active:Uint8Array;readonly players:NativePlayerOwners;private nodes=new Map<NativeWorldActor,Node>();private head:Node|null=null;private free:Node|null=null;private bindings:NativeActorLifecycleBindings;
 /** 7EBC20 is the capped placement index over the same pooled actors. */
 private placedActors:NativeWorldActor[]=[];
 get placedCount(){return this.placedActors.length;}
 placed():Iterable<NativeWorldActor>{return this.placedActors;}
 registerPlacedActor(actor:NativeWorldActor){
  if(!this.owns(actor)||this.placedActors.includes(actor)||this.placedCount>=17)throw Error('Native0247F0 invalid placed actor registration');
  this.placedActors.push(actor);
 }
 /** 7EBCB0/7EBCB8 occupy the PE's zero-filled data tail. Keep the saved
  * serial after release, but disallow reacquiring a recycled pool identity. */
 private interaction:InteractionSlot|null=null;
 private interactionReleased=false;
 constructor(active:Uint8Array,ordered:readonly NativeActorAllocation[],players:NativePlayerOwners,bindings:NativeActorLifecycleBindings){if(players.attachments.length!==80||players.controllers.length!==17)throw Error('Native player attachment/controller capacities required');this.active=active;this.players=players;this.bindings=bindings;for(const allocation of ordered){if(!Number.isInteger(allocation.poolIndex)||allocation.poolIndex<0||allocation.poolIndex>=active.length||this.nodes.has(allocation.actor))throw Error('Native actor allocation identity invalid');const node={} as Node;node.allocation=allocation;if(!this.head){node.next=node.previous=node;this.head=node;}else{node.previous=this.head.previous;node.next=this.head;this.head.previous.next=node;this.head.previous=node;}this.nodes.set(allocation.actor,node);}}
 *ordered(){if(!this.head)return;const last=this.head.previous;let node:Node|null=this.head;while(node){const current:Node=node;node=current===last?null:current.next;yield current.allocation.actor;}}
 get size(){return this.nodes.size;}
 /** B9C20 inserts after the current head, rather than appending at the tail.
  * The allocator supplies the actual pool slot; this remains the sole live list. */
 private register(allocation:NativeActorAllocation){if(this.nodes.has(allocation.actor)||!Number.isInteger(allocation.poolIndex)||allocation.poolIndex<0||allocation.poolIndex>=this.active.length||[...this.nodes.values()].some(n=>n.allocation.poolIndex===allocation.poolIndex))throw Error('Native actor allocation identity invalid');const node={} as Node;node.allocation=allocation;if(!this.head){node.next=node.previous=node;this.head=node;}else{node.previous=this.head;node.next=this.head.next;this.head.next.previous=node;this.head.next=node;}this.nodes.set(allocation.actor,node);this.active[allocation.poolIndex]=1;}
 owns(actor:NativeWorldActor){return this.nodes.has(actor);}
 /** The actor returned by 040190 is resolved again through 040340/040370. */
 private directedControllerIndex(){
  const actor=nativeControllerCameraActor(this.players);
  if(!actor)return -1;
  const index=this.players.controllers.findIndex(controller=>controller?.actor===actor);
  if(index<0||!this.owns(actor))throw Error('Native 040340 directed actor controller is stale');
  return index;
 }
 directedControllerDefeated(){
  const index=this.directedControllerIndex();
  if(index<0)return false;
  const controller=this.players.controllers[index]!;
  if(!controller.scriptDefeated)throw Error('Native 040340 controller virtual544 unavailable');
  return controller.scriptDefeated();
 }
 releaseDirectedController(){
  const index=this.directedControllerIndex();
  if(index>=0)this.releaseController(index);
 }
 publishInteractionCandidate(actor:NativeWorldActor){
  const serial=actor.serial;
  if(!this.owns(actor)||!actor.id||serial===undefined||!Number.isInteger(serial)||serial<1||serial>0xffff)
   throw Error('Native046E70 candidate must be a live pooled actor');
  this.interaction={actor,serial};
  this.interactionReleased=false;
 }
 interactionCandidate():NativeInteractionCandidate{
  const slot=this.interaction;
  if(!slot)return {kind:'empty'};
  const {actor,serial}=slot;
  if(!this.owns(actor))return {kind:'released',serial};
  if(this.interactionReleased||actor.serial!==serial)return {kind:'stale',serial};
  return {kind:'live',actor,serial};
 }
 /** 0013F0 seeds ascending slots by inserting after free head: 0,N-1,...,1. */
 initializeFreePool(allocations:readonly NativeActorAllocation[]){if(this.free||this.nodes.size||allocations.length!==this.active.length||new Set(allocations.map(a=>a.actor)).size!==allocations.length||new Set(allocations.map(a=>a.poolIndex)).size!==allocations.length||allocations.some(a=>a.poolIndex<0||a.poolIndex>=this.active.length||!Number.isInteger(a.poolIndex)))throw Error('Native free actor pool identity invalid');for(const allocation of allocations){const node={} as Node;node.allocation=allocation;if(!this.free){node.next=node.previous=node;this.free=node;}else{node.previous=this.free;node.next=this.free.next;this.free.next.previous=node;this.free.next=node;}}}
 take(){const node=this.free;if(!node)return null;this.free=node.next===node?null:node.next;node.previous.next=node.next;node.next.previous=node.previous;this.register(node.allocation);return node.allocation;}
 release(actor:NativeWorldActor|null){if(!actor)return;const node=this.nodes.get(actor);if(!node)throw Error('Native actor not owned by world list');const allocation=node.allocation,b=this.bindings;if(actor.id){if(actor.model&&!b.releaseModel)throw Error('Native BA2D0 model release owner missing');if(actor.physics&&!b.releasePhysics)throw Error('Native physics pool release owner missing');if(allocation.work&&!allocation.work.pooled&&!allocation.work.dispose)throw Error('Native actor dynamic work release owner missing');
   if(actor.model)b.releaseModel!(actor.model);if(actor.physics)b.releasePhysics!(actor.physics);if(allocation.work&&!allocation.work.pooled){allocation.work.dispose!();allocation.work=null;}
  }
  const wasCandidate=this.interaction?.actor===actor;
  if(wasCandidate)this.interactionReleased=true;
  const placement=this.placedActors.indexOf(actor);
  if(placement!==-1)this.placedActors.splice(placement,1);
  this.active[allocation.poolIndex]=0;actor.id=0;actor.flags=0;if(actor.serial!==undefined)actor.serial=0;else actor.stageFlags=0;
  if(node===this.head)this.head=node.next===node?null:node.next;node.previous.next=node.next;node.next.previous=node.previous;node.next=node.previous=node;
  if(!this.free)this.free=node;else{node.previous=this.free;node.next=this.free.next;this.free.next.previous=node;this.free.next=node;}this.nodes.delete(actor);
  b.onReleased?.(actor,wasCandidate);
 }
 /** Read the live head again because a placement destructor can release children. */
 releaseAll(){while(this.head)this.release(this.head.allocation.actor);}
 private releasePlayer(actor:NativeWorldActor){const allocation=this.nodes.get(actor)?.allocation;if(!allocation)throw Error('Native player allocation missing');const state=allocation.stateId;if(state>0){if(!this.bindings.stateExit.has(state))throw Error('Native player state exit owner missing');this.bindings.stateExit.get(state)?.(actor);}if(!this.bindings.releasePlayerAttachments)throw Error('Native025280 player attachment owner missing');this.bindings.releasePlayerAttachments(actor);this.release(actor);}
 discardPlayer(actor:NativeWorldActor){
  if(this.players.player!==actor)throw Error('Native player cleanup identity changed');
  this.releasePlayer(actor);
  this.players.player=null;
 }
 releaseController(index:number){const p=this.players,c=p.controllers[index];if(!c)return;
  c.dispose();p.controllers[index]=null;p.controllerCount--;c.releaseActor(c.actor);if(p.selectedController===index)p.selectedController=-1;
 }
 clearPlayers(){const p=this.players;if(p.player&&p.player.id)this.releasePlayer(p.player);p.player=null;for(let i=0;i<2;i++){const actor=p.chasers[i];if(actor&&actor.id)this.releasePlayer(actor);p.chasers[i]=null;}for(let i=0;i<80;i++)if(p.attachments[i]){p.attachments[i]!.dispose();p.attachments[i]=null;}p.attachmentCount=0;for(let i=0;i<17;i++)this.releaseController(i);p.markerByte=0;}
}
export type NativeParticleResetState={emitterCapacity:number;emitterFlags:Uint8Array;emitters:Uint8Array;emitterCount:number;particleCapacity:number;particleBits:Uint32Array;particleWords:Uint16Array;particleCount:number;configuration0:number;configuration1:number;resetWork?:()=>void};
/**06AF70 -> FD3E0/FE640. Existing buffers survive, matching native reset. */
export function resetNativeParticlePools(s:NativeParticleResetState){const e=s.emitterCapacity,p=s.particleCapacity;if(!Number.isInteger(e)||e<0||!Number.isInteger(p)||p<0||s.emitterFlags.length<e||s.emitters.length<640*e||s.particleBits.length<Math.trunc(p/32)||s.particleWords.length<p)throw Error('Native particle reset storage incomplete');s.emitterFlags.fill(0,0,e);s.emitters.fill(0,0,e*640);s.emitterCount=0;s.particleBits.fill(0,0,Math.trunc(p/32));s.particleWords.fill(0,0,p);s.particleCount=0;s.configuration0=8388736;s.configuration1=128;s.resetWork?.();}
/** BAF00 called by086230 phase6 BEFORE07F540. This is the existing world
 * list/player owner; BA850 alone does not perform05DB70 player state exit. */
export function releaseNativePlayActors(actors:NativeActorLifecycle,particles:NativeParticleResetState){actors.clearPlayers();resetNativeParticlePools(particles);actors.releaseAll();}
