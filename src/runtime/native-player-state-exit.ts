import type {NativeActorPool,NativePoolActor} from './native-actor-pool.ts';import type {NativePlayerStateEntry,NativePlayerStartupGlobals} from './native-player-state.ts';import type {NativeGameState} from './native-game-state.ts';import type {NativePlayerAiming} from './native-player-aiming.ts';import {writeNativeScriptFlag} from './native-script-globals.ts';
/** 05DB70, actual state1 exit. No cancellation helper or synthetic phase2.
 * Active sound/companion/weapon/effect branches remain explicit dependencies. */
export class NativePlayerStateExit<T,U>{
 readonly trace:string[]=[];private pool:NativeActorPool<T>;private game:NativeGameState;private g:NativePlayerStartupGlobals;private entry:NativePlayerStateEntry<T>;private aiming:NativePlayerAiming<T,U>;private failed:{actor:NativePoolActor;generation:number;error:unknown}|null=null;
 constructor(pool:NativeActorPool<T>,game:NativeGameState,g:NativePlayerStartupGlobals,entry:NativePlayerStateEntry<T>,aiming:NativePlayerAiming<T,U>){this.pool=pool;this.game=game;this.g=g;this.entry=entry;this.aiming=aiming;}
 exit(actor:NativePoolActor){if(this.failed?.actor===actor&&this.failed.generation===actor.allocationGeneration)throw this.failed.error;try{return this.exitNative(actor);}catch(error){if(this.entry.ownsPrefix(actor))this.failed={actor,generation:actor.allocationGeneration,error};throw error;}}
 private exitNative(actor:NativePoolActor){
  if(actor.stateId!==1||!this.entry.ownsPrefix(actor))throw Error('Native05DB70 state/owner mismatch');
  const g=this.g;
  if(actor.playerTool){const tool=actor.playerTool;if(tool.model){tool.model.parent=null;tool.model.word(224,-1);}this.pool.lifecycle.release(tool);actor.playerTool=null;}
  this.trace.push('05DBB0-tool');
  g.actionTasks?.task.dispose();g.actionTasks=null;this.trace.push('05DBEE-action-stack');
  g.inventory?.task.dispose();g.inventory=null;this.trace.push('048A50-inventory');
  if(this.entry.ownsAlternate(actor)){
   // 060BD0 never installs the regular aiming registry or its sound leases.
   if(g.cameraActor===actor)g.cameraActor=null;
  }else{
   this.aiming.releaseTargetsNative();this.aiming.releaseTargetTextureNative(actor);
   for(const at of [248,252])if(actor.workView.getInt32(at,true)!==-1)throw Error('Native05DB70/BD5A0 active sound owner unavailable');
   g.setAimingWeapon(null);this.aiming.releasePointerNative();this.aiming.releaseBoneLinkNative();
  }
  if(g.readByte(0x317dc8)===1)throw Error('NativeCD3F0 companion HUD exit owner unavailable');
  writeNativeScriptFlag(this.game.flags,475,0);writeNativeScriptFlag(this.game.flags,476,0);
  g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x8000000);
  this.entry.finishNativeExit(actor);this.trace.push('05DCB8-state1-exit');
 }
}
