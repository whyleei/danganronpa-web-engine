import {nativeActorUseEligible,type ActorUseBinding} from './world-interaction.ts';
import {NativePoolActor,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativePlayerUpdate} from './native-player-update.ts';
import type {NativeShop} from './native-shop.ts';
import {nativeAngleDifference,nativeWrapAngle} from './player-controller.ts';

export const NATIVE_ACTOR_USE_INDICATOR=330;

type ActorUseBindings<T>={
 pool:NativeActorPool<T>;
 placement:Pick<NativeActorPlacement,'place'>;
 player:Pick<NativePlayerUpdate,'offerActorUse'|'releaseActorUse'|'setScriptControl'>;
 face:(actor:NativePoolActor,heading:number)=>void;
 cue:(id:number)=>void;
};
type ActorUseAction=
 | {type:0;depth:number;offset:number;available:()=>boolean;enter:()=>{depth:number;active:()=>boolean}|null}
 | {type:1;shopId:number;start:(id:number)=>ReturnType<NativeShop<unknown>['start']>};

/** 045E00 uses the common callback's type 1 phases 0/4/5/6. The indicator
 * and +1384 lease follow the actual placed actor's lifetime. */
export function bindNativeShopActorUse<T>(actor:NativePoolActor,shopId:number,b:ActorUseBindings<T>&{start:(id:number)=>ReturnType<NativeShop<unknown>['start']>}){
 bindNativeActorUse(actor,{type:1,shopId,start:b.start},b);
}

export function bindNativeActorDialogue<T>(actor:NativePoolActor,dialogue:Omit<Extract<ActorUseAction,{type:0}>,'type'>,b:ActorUseBindings<T>){
 bindNativeActorUse(actor,{type:0,...dialogue},b);
}

function bindNativeActorUse<T>(actor:NativePoolActor,action:ActorUseAction,b:ActorUseBindings<T>){
 const {pool,player}=b,actors=pool.lifecycle,{model,physics:body,workView:work}=actor;
 if(!model||!body||!actors.owns(actor)||actor.update||actor.disposePlacement)
  throw Error('Native045870 placed actor callback owner unavailable');
 const marker=pool.allocate(NATIVE_ACTOR_USE_INDICATOR,1),markerGeneration=marker?.allocationGeneration;
 const height=()=>Math.fround(Math.fround(body.height+body.position[2])+Math.fround(.1));
 if(marker){
  b.placement.place(marker,[body.position[0],body.position[1],height()],0);
  marker.stageFlags|=0x4000;
 }
 body.flags|=0x8000;
 work.setFloat32(108,model.heading,true);
 work.setInt32(116,action.type===0?action.depth:0,true);
 work.setInt32(120,action.type===0?action.offset:0,true);
 work.setInt32(124,action.type===1?action.shopId:0,true);
 work.setUint8(129,0);work.setUint8(130,action.type);
 let activated:{player:NativePoolActor;generation:number}|undefined;
 const latch=(owner:NativePoolActor)=>{activated={player:owner,generation:owner.allocationGeneration};};
 let menu:ReturnType<NativeShop<unknown>['start']>|undefined;
 let borrowed:(()=>boolean)|undefined;
 const finishDialogue=()=>{
  borrowed=undefined;activated=undefined;
  actor.word(34,3840);work.setUint8(129,0);
  player.setScriptControl(false,false);
 };
 actor.disposePlacement=()=>{
  player.releaseActorUse(actor);
  menu?.cancel();
  if(marker&&actors.owns(marker)&&marker.allocationGeneration===markerGeneration)actors.release(marker);
 };
 actor.update=(_,clock)=>{
  switch(work.getUint8(129)){
   case 0:{
    if(marker&&actors.owns(marker)&&marker.allocationGeneration===markerGeneration&&marker.model){
     const clip=model.channels[0]?.clip;
     if(actor.id===198||actor.id===199){
      const offset=clip===222||clip===225||clip===234?1:clip===18?0.8:clip===228?0.5:0;
      marker.model.position[2]=Math.fround(height()-Math.fround(offset));
     }else if((actor.id===65||actor.id===66)&&clip===258)marker.model.position[2]=Math.fround(height()-Math.fround(.6));
    }
    if(activated){
     const source=activated.player;
     if(actors.players.player===source&&source.allocationGeneration===activated.generation&&actors.owns(source)){
      if(action.type===0){work.setUint8(129,2);work.setInt8(131,15);}
      else{menu=action.start(work.getInt32(124,true));work.setUint8(129,4);}
      b.cue(2);
      return;
     }
     activated=undefined;
    }
    const cooldown=actor.u16(34)<<16>>16;
    if(cooldown>0){actor.word(34,cooldown-clock.integerDelta);return;}
    const source=actors.players.player;
    if(source instanceof NativePoolActor&&source.model&&nativeActorUseEligible([...source.model.position],source.model.heading,[...model.position])){
     if(player.offerActorUse(actor,latch))actor.stageFlags|=0x80;
    }else if(actor.stageFlags&0x80){
     actor.stageFlags&=~0x80;
     player.releaseActorUse(actor);
    }
    return;
   }
   case 2:{
    if(action.type!==0)throw Error('Native045870 NPC dialogue owner unavailable');
    const before=work.getInt8(131);
    if(before>=0)work.setInt8(131,before-1);
    if(before>0)return;
    if(!action.available()){finishDialogue();return;}
    const slot=action.enter();
    if(!slot)return;
    borrowed=slot.active;work.setUint8(128,slot.depth);work.setUint8(129,3);
    return;
   }
   case 3:
    if(!borrowed)throw Error('Native045870 NPC dialogue lost its borrowed slot');
    if(!borrowed())finishDialogue();
    return;
   case 4:
    if(!menu)throw Error('Native086390 shop actor lost its task');
    if(!menu.running()){menu=undefined;work.setUint8(129,5);}
    return;
   case 5:
    player.setScriptControl(false,false);
    work.setUint32(104,work.getUint32(108,true),true);work.setUint8(129,6);
    return;
   case 6:{
    const delta=nativeAngleDifference(model.heading,work.getFloat32(104,true));
    const rate=Math.fround(work.getFloat32(112,true)*clock.normalizedDelta);
    const step=Math.abs(delta)<=Math.fround(.0017453294)?0:Math.max(-rate,Math.min(rate,delta));
    if(step)b.face(actor,nativeWrapAngle(Math.fround(model.heading+step)));
    else{activated=undefined;work.setUint8(129,0);}
    return;
   }
   default:throw Error('Native045870 shop actor phase unavailable');
  }
 };
}

export type ActorUseInput={
 playerPosition:readonly [number,number,number];heading:number;confirm:boolean;allowed:boolean;busy:boolean;
 /** Completion of the player action/turn requested by05D470. Until this is
  * true the native actor+1384 activation has not happened. */
 activationReady:boolean;
 /** Port token for the current native script context (A42F0). A returned
  * borrowed script has a different token from enterBorrowed's result. */
 contextToken:number;
};
export type ActorUseHooks={
 /** The player controller owns movement/action flags and camera/turn effects.
  * No invented turn rate or camera interpolation is supplied by this module. */
 requestPlayerAction(binding:ActorUseBinding,desiredHeading:number):void;
 /** Native045A64 invokes BD640 when actor+1384 becomes nonzero. The game
  * backend must provide that audio/task side effect rather than a LIN skip. */
 activated(binding:ActorUseBinding):void;
 /** A6840 normal borrowed call. Return its context token after the push. */
 enterBorrowed(binding:ActorUseBinding):number;
 /** 0589D0 and player action cleanup belong to the controller backend. */
 completed(binding:ActorUseBinding):void;
};
export type ActorUseUpdate={phase:ActorUseMachine['phase'];prompt:boolean;freezePlayer:boolean;desiredHeading?:number;entry?:ActorUseBinding;completed:boolean};

/** Ordinary mode0 callback installed by045D00 for702D. Implements045870
 * idle→player activation→phase2 delay→phase3 LIN→cooldown. The other
 * event-owner use modes installed by045E00 and its related setters are NOT
 * ordinary702D and are intentionally outside this controller.
 *
 * Call once per native actor update, not once per rendered frame. The delay
 * uses callback samples; cooldown uses nativeDelta. Suppended world updates
 * must not call this method. */
export class ActorUseMachine {
 readonly binding:ActorUseBinding;
 phase:'idle'|'player-action'|'delay'|'script'|'cooldown'='idle';
 delaySamples=0;cooldownTicks=0;
 private hooks:ActorUseHooks;private borrowedToken?:number;private desiredHeading?:number;
 constructor(binding:ActorUseBinding,hooks:ActorUseHooks){
  if(!binding.position.every(Number.isFinite)||!Number.isSafeInteger(binding.entryOffset)||binding.entryOffset<0)throw new Error('Invalid actor use binding');
  for(const key of['requestPlayerAction','activated','enterBorrowed','completed'] as const)if(typeof hooks[key]!=='function')throw new Error('Required native use adapter missing: '+key);
  this.binding=binding;this.hooks=hooks;
 }
 update(nativeDelta:number,input:ActorUseInput):ActorUseUpdate{
  if(!Number.isInteger(nativeDelta)||nativeDelta<0||nativeDelta>192||!input.playerPosition.every(Number.isFinite)||!Number.isFinite(input.heading)||!Number.isSafeInteger(input.contextToken)||input.contextToken<0)throw new Error('Invalid actor use sample');
  for(const key of['confirm','allowed','busy','activationReady'] as const)if(typeof input[key]!=='boolean')throw new Error('Explicit native use input required: '+key);
  const result:ActorUseUpdate={phase:this.phase,prompt:false,freezePlayer:['player-action','delay','script'].includes(this.phase),completed:false};
  switch(this.phase){
   case 'cooldown':
    // Native phase0 tests the OLD signed short before subtracting delta and
    // returns for that update, even if subtraction reaches zero this sample.
    if(this.cooldownTicks>0){this.cooldownTicks-=nativeDelta;break;}
    this.phase='idle';
    // falls through only on the next callback after cooldown expired
   case 'idle':{
    const eligible=input.allowed&&!input.busy&&nativeActorUseEligible(input.playerPosition,input.heading,this.binding.position);result.prompt=eligible;
    if(eligible&&input.confirm){
     const desired=Math.fround(Math.atan2(Math.fround(this.binding.position[1]-input.playerPosition[1]),Math.fround(this.binding.position[0]-input.playerPosition[0])));
     this.hooks.requestPlayerAction(this.binding,desired);this.desiredHeading=desired;this.phase='player-action';result.prompt=false;result.freezePlayer=true;
    }break;
   }
   case 'player-action':
    if(input.activationReady){this.hooks.activated(this.binding);this.phase='delay';this.delaySamples=15;}
    break;
   case 'delay':{
    const previous=this.delaySamples;this.delaySamples--;
    // 045BCC/045BDE checks the previous signed byte. Initialized15 means
    // entry on the sixteenth subsequent callback, not the fifteenth.
    if(previous<=0){
     const token=this.hooks.enterBorrowed(this.binding);if(!Number.isSafeInteger(token)||token<0)throw new Error('Invalid borrowed use context token');
     this.borrowedToken=token;this.phase='script';result.entry=this.binding;
    }break;
   }
   case 'script':
    if(input.contextToken!==this.borrowedToken){
     this.hooks.completed(this.binding);this.borrowedToken=undefined;this.cooldownTicks=3840;this.phase='cooldown';this.desiredHeading=undefined;result.freezePlayer=false;result.completed=true;
    }break;
  }
  result.phase=this.phase;result.desiredHeading=this.desiredHeading;return result;
 }
}
