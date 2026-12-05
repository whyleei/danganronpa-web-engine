import {nativeActorUseEligible,type ActorUseBinding} from './world-interaction.ts';

export const NATIVE_ACTOR_USE_INDICATOR=330;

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
