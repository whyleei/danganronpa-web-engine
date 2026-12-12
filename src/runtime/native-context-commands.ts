import type {NativeEventManager,NativeEventTask} from './native-event-tasks.ts';
import type {LinHost,LinMachine} from './lin-machine.ts';import type {NativeScriptContexts} from './native-script-context.ts';import {nativeScanLin,type NativeLinScanState} from './native-lin-scan.ts';import {NativeItemTable,type NativeItemRecipe,type NativeSceneTables,type Placement} from './scene-data.ts';
import {decodeLinInstructionAt,linGachaItems,linPointDropItems,readLinArgumentBlock,type LinFile,type LinInstruction} from '../formats/lin.ts';
import {loadNativeEventResource,NativeEventDataResource} from './native-event-resource.ts';import {registerNativeEventCallbacks} from './native-event-callbacks.ts';import {publishNativeEventEnemy,spawnNativeEventCharactersAsync,type NativeCharacterSpawn,type NativeAsyncCharacterSpawn} from './native-event-tasks.ts';
import {controlNativeEventTime} from './event-timeline.ts';
import {finishNativeInlineEvent,type NativeInlineEvent} from './native-inline-event.ts';
import type {NativeTowerChallenge,NativeTowerConfig} from './native-tower-challenge.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeCharacterPreloader,NativeCharacterResources,PreparedNativeEffect} from './native-character-preload.ts';
import type {NativeBpeRuntime,NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import {nativeEventEffectNameBytes} from './native-event-particle.ts';
import type {NativeWorldActor} from './native-world-state.ts';
import {NativePoolActor} from './native-actor-pool.ts';
import type {NativePointDrops} from './native-point-drops.ts';
import type {NativeEnemyGeneratorBinding,NativeEnemyGenerators,NativeGeneratorOptions} from './native-enemy-generators.ts';
import type {NativeEventPoint} from './scene-data.ts';
import {bindNativeGachaBox,configureNativePowerSwitch,nativeBreakableImpact,NATIVE_POWER_SWITCH_MODELS,NATIVE_POWER_SWITCH_EFFECTS,NATIVE_ROLLING_OBJECT,NATIVE_SAVE_POINT,type NativeStoryObjectEntry} from './native-actor-placement.ts';
import {writeNativeScriptFlag} from './native-script-globals.ts';
import {NATIVE_HIDDEN_KID_EFFECTS,type NativeHiddenKids} from './native-hidden-kids.ts';
import {isNativeArchivePlacement,NATIVE_ARCHIVE_EFFECT,type NativeArchivePlacementOpcode} from './native-game-state.ts';
import {NATIVE_ACTOR_USE_INDICATOR} from './actor-use.ts';
import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
import type {NativePasswordPanel} from './native-password-panel.ts';
type ObjectPlacementOwner={create:(placement:Placement,modelId:number,motionId:number|null)=>NativeWorldActor|null;createWcm?:(placement:Placement,modelId:number)=>NativeWorldActor|null;takeWcmWork?:(actor:NativeWorldActor)=>Uint8Array;release:(actor:NativeWorldActor)=>void;motion:(actor:NativeWorldActor,clip:number)=>void;sequence?:(actor:NativeWorldActor,clips:Int32Array)=>void;pressureGate?:(plate:NativeWorldActor,gate:NativeWorldActor,flag:number)=>void};
type ObjectPlacementRecord={task:NativeEventTask;index:number;placement:Placement;modelId:number;motionId:number|null};
type ParticlePlacement={row:Placement;task:NativeEventTask;emitters:(NativeEmitterHandle|null)[]};
type WcmPlacement={row:Placement;task:NativeEventTask;modelId:number};
type TbxPlacementOwner={prepare:(item:NativeItemRecipe)=>Promise<void>;ready?:(item:NativeItemRecipe)=>boolean;create:(row:Placement,item:NativeItemRecipe,flag:number)=>{actor:NativeWorldActor;discard:()=>void}|null};
type CharacterPlacementOwner=(NativeCharacterSpawn|NativeAsyncCharacterSpawn)&{
 prepare?:(record:Uint8Array,chunk:number)=>Promise<()=>NativeWorldActor|null>;
};
const word=(p:Uint8Array,i=0)=>(p[i]<<8)|p[i+1];
/** One resource owner for dispatcher and A5590. No independent EV Map.
 * Async dispatch scheduling remains the caller's barrier; prepass awaits it. */
export class NativeContextCommands {
 private pending?:{offset:number;opcode:number;ready:boolean;failed:boolean;error?:unknown;nextOffset?:number};private task?:Promise<void>;
 private itemTable?:NativeItemTable;
 private itemTableJob?:Promise<NativeItemTable>;
 private itemGrant?:(kind:number,amount:number)=>void;
 private enemyCondition?:(actor:NativeWorldActor,record:Uint8Array,secondary:boolean)=>number;
 private enemyScriptSection?:(actor:NativeWorldActor,record:Uint8Array,section:number)=>void;
 private enemyScriptTarget?:(source:NativeWorldActor,target:NativeWorldActor|null)=>void;
 private enemyCombatState?:(actor:NativeWorldActor,record:Uint8Array)=>boolean;
 private npcDefeated?:(npcId:number)=>boolean;
 private enemyScriptShock?:(actor:NativeWorldActor,record:Uint8Array)=>void;
 private enemySightDelay?:(actor:NativeWorldActor,record:Uint8Array)=>void;
 private directedEnemies?:Pick<NativeActorLifecycle,'directedControllerDefeated'|'releaseDirectedController'>;
 private pickupOwner?:TbxPlacementOwner;
 private pointDrops?:{owner:NativePointDrops;delta:()=>number;stock:(kind:number)=>readonly [number,number];throwItem:(item:NativeItemRecipe,point:NativeEventPoint)=>NativePoolActor|null};
 private pointResources=new WeakMap<LinFile,Map<number,NativeItemRecipe[]>>();
 private enemyGenerators?:NativeEnemyGeneratorBinding;
 private generatorGroups=new WeakMap<NativeEventDataResource,Map<number,Awaited<ReturnType<NativeEnemyGenerators['prepare']>>>>();
 private automaticCharacters=new WeakMap<NativeEventTask,Map<number,()=>NativeWorldActor|null>>();
 private playerOwner?:{execute:(ids:readonly[number,number,number])=>Promise<void>;restoreFromBoundary?:()=>Promise<void>;
  prepareAutomaticPlacement?:(current:()=>boolean)=>Promise<void>;
  startAutomaticPlacement?:(record:Uint8Array,current:()=>boolean)=>Promise<{actor:NativeWorldActor;rollback:()=>void}|undefined>};
 private resumeInlineEvent?:()=>void;
 private inlineEvent?:Pick<NativeInlineEvent,'begin'|'advanceParent'>;
 private tower?:{owner:Pick<NativeTowerChallenge,'active'|'hasEmptySignals'|'hasCrossingCamera'|'begin'|'beginSweep'|'beginBigBang'|'beginSideTraversal'|'beginCrossingCamera'|'beginTargets'|'crossingSignal'|'signal'|'startGuardian'>;
  clock:()=>NativeWorldClock;bigBang?:(resource:NativeEventDataResource)=>Parameters<NativeTowerChallenge['beginBigBang']>[1]};
 private alternateChargeLock?:(enabled:boolean)=>void;
 private objectResources?:Pick<NativeCharacterResources<unknown>,'models'|'motions'|'model'|'motion'>;
 private objectPlacement?:ObjectPlacementOwner;
 private puzzleClear?:(actor:NativePoolActor,mode:0|1)=>void;
 private hiddenKids?:Pick<NativeHiddenKids<unknown,unknown>,'prepare'|'bind'>;
 private gacha?:{difficulty:()=>number;play:(id:number)=>void;drop:(actor:NativePoolActor,item:NativeItemRecipe)=>NativePoolActor|null};
 private detectPlacement?:(actor:NativeWorldActor,radius:number,flag:number)=>void;
 private flaggedPlacement?:(actor:NativeWorldActor,flag:number)=>void;
 private rectConfirm?:(heading:number,prompt:1|3|6|7|8,blockedByDialogue:boolean)=>boolean;
 private passwordPanel?:Pick<NativePasswordPanel<unknown>,'open'>;
 private rectTraversal?:(selector:0|1|2,heading:number,variant:number,target:NativeWorldActor|undefined)=>boolean;
 private rectCrossing?:(heading:number,variant:0|1)=>void;
 private shopActorUse?:(actor:NativePoolActor,shopId:number)=>void;
 private actorDialogue?:(actor:NativePoolActor,dialogue:ReturnType<NativeScriptContexts['captureActorDialogue']>)=>void;
 private archivePlacement?:{collected:(opcode:NativeArchivePlacementOpcode,id:number)=>boolean;bind:(actor:NativeWorldActor,opcode:NativeArchivePlacementOpcode,id:number,asset:PreparedNativeEffect<unknown>)=>void};
 private storyPlacement?:(actor:NativeWorldActor,entry:NativeStoryObjectEntry,asset:PreparedNativeEffect<unknown>)=>void;
 private particleResources?:Pick<NativeCharacterResources<unknown>,'effects'|'effect'|'effectId'>;
 private particleWorld?:{runtime:Pick<NativeBpeRuntime<unknown>,'prepare'|'start'>;collision:()=>NativeMapCollision|null};
 private preloader?:Pick<NativeCharacterPreloader,'prepareDependency'>;
 bindCharacterPreloader(owner:NonNullable<NativeContextCommands['preloader']>){
  if(this.preloader)throw Error('Native B5790 resource owner already bound');
  this.preloader=owner;
 }
 bindPlayer(owner:NonNullable<NativeContextCommands['playerOwner']>){if(this.playerOwner)throw Error('Native player command owner already bound');this.playerOwner=owner;}
 bindInlineEventResume(resume:()=>void){
  if(this.resumeInlineEvent)throw Error('Native 7028 inline event resume already bound');
  this.resumeInlineEvent=resume;
 }
 bindInlineEvent(owner:NonNullable<NativeContextCommands['inlineEvent']>){
  if(this.inlineEvent)throw Error('Native 7028 inline event playback already bound');
  this.inlineEvent=owner;
 }
 bindTowerChallenge(owner:NonNullable<NativeContextCommands['tower']>){
  if(this.tower)throw Error('Native 093CE0 tower challenge already bound');
  this.tower=owner;
 }
 bindAlternateChargeLock(apply:NonNullable<NativeContextCommands['alternateChargeLock']>){
  if(this.alternateChargeLock)throw Error('Native 058B00 player charge lock already bound');
  this.alternateChargeLock=apply;
 }
 bindItemGrant(grant:(kind:number,amount:number)=>void){if(this.itemGrant)throw Error('Native item grant owner already bound');this.itemGrant=grant;}
 bindEnemyCondition(read:NonNullable<NativeContextCommands['enemyCondition']>){if(this.enemyCondition)throw Error('Native enemy condition owner already bound');this.enemyCondition=read;}
 bindEnemyScriptSection(select:NonNullable<NativeContextCommands['enemyScriptSection']>){if(this.enemyScriptSection)throw Error('Native enemy script section owner already bound');this.enemyScriptSection=select;}
 bindEnemyScriptTarget(assign:NonNullable<NativeContextCommands['enemyScriptTarget']>){if(this.enemyScriptTarget)throw Error('Native enemy script target owner already bound');this.enemyScriptTarget=assign;}
 bindEnemyCombatState(read:NonNullable<NativeContextCommands['enemyCombatState']>){if(this.enemyCombatState)throw Error('Native enemy combat state owner already bound');this.enemyCombatState=read;}
 bindNpcDefeated(read:NonNullable<NativeContextCommands['npcDefeated']>){if(this.npcDefeated)throw Error('Native NPC death owner already bound');this.npcDefeated=read;}
 bindEnemyScriptShock(apply:NonNullable<NativeContextCommands['enemyScriptShock']>){if(this.enemyScriptShock)throw Error('Native enemy script shock owner already bound');this.enemyScriptShock=apply;}
 bindEnemySightDelay(apply:NonNullable<NativeContextCommands['enemySightDelay']>){
  if(this.enemySightDelay)throw Error('Native B0B00 sight delay owner already bound');
  this.enemySightDelay=apply;
 }
 bindDirectedEnemies(actors:NonNullable<NativeContextCommands['directedEnemies']>){
  if(this.directedEnemies)throw Error('Native 040190 directed controller owner already bound');
  this.directedEnemies=actors;
 }
 bindPickups(owner:TbxPlacementOwner){if(this.pickupOwner)throw Error('Native POST_TBX pickup owner already bound');this.pickupOwner=owner;}
 bindPointDrops(owner:NonNullable<NativeContextCommands['pointDrops']>){if(this.pointDrops)throw Error('Native B02B0 point drop owner already bound');this.pointDrops=owner;}
 bindEnemyGenerators(binding:NonNullable<NativeContextCommands['enemyGenerators']>){if(this.enemyGenerators)throw Error('Native B14F0 generator owner already bound');this.enemyGenerators=binding;}
 bindObjectResources(owner:NonNullable<NativeContextCommands['objectResources']>){if(this.objectResources)throw Error('Native object resources already bound');this.objectResources=owner;}
 bindObjectPlacement(owner:ObjectPlacementOwner){if(this.objectPlacement)throw Error('Native object placement already bound');this.objectPlacement=owner;}
 bindPuzzleClear(start:NonNullable<NativeContextCommands['puzzleClear']>){
  if(this.puzzleClear)throw Error('Native A2080 puzzle owner already bound');
  this.puzzleClear=start;
 }
 bindHiddenKids(owner:NonNullable<NativeContextCommands['hiddenKids']>){
  if(this.hiddenKids)throw Error('Native B1A40 hidden kid owner already bound');
  this.hiddenKids=owner;
 }
 bindGacha(bindings:NonNullable<NativeContextCommands['gacha']>){
  if(this.gacha)throw Error('Native B1000 gacha owner already bound');
  this.gacha=bindings;
 }
 bindDetectPlacement(bind:NonNullable<NativeContextCommands['detectPlacement']>){if(this.detectPlacement)throw Error('Native detect placement already bound');this.detectPlacement=bind;}
 bindFlaggedPlacement(bind:NonNullable<NativeContextCommands['flaggedPlacement']>){if(this.flaggedPlacement)throw Error('Native flagged placement already bound');this.flaggedPlacement=bind;}
 bindRectConfirm(confirm:NonNullable<NativeContextCommands['rectConfirm']>){if(this.rectConfirm)throw Error('Native RECT00 confirm owner already bound');this.rectConfirm=confirm;}
 bindPasswordPanel(panel:NonNullable<NativeContextCommands['passwordPanel']>){if(this.passwordPanel)throw Error('Native B17D0 password owner already bound');this.passwordPanel=panel;}
 bindRectTraversal(traverse:NonNullable<NativeContextCommands['rectTraversal']>){if(this.rectTraversal)throw Error('Native RECT00 traversal owner already bound');this.rectTraversal=traverse;}
 bindRectCrossing(offer:NonNullable<NativeContextCommands['rectCrossing']>){if(this.rectCrossing)throw Error('Native RECT00 crossing owner already bound');this.rectCrossing=offer;}
 bindShopActorUse(bind:NonNullable<NativeContextCommands['shopActorUse']>){if(this.shopActorUse)throw Error('Native045E00 shop actor use already bound');this.shopActorUse=bind;}
 bindActorDialogue(bind:NonNullable<NativeContextCommands['actorDialogue']>){if(this.actorDialogue)throw Error('Native045D00 actor dialogue already bound');this.actorDialogue=bind;}
 bindArchivePlacement(owner:NonNullable<NativeContextCommands['archivePlacement']>){if(this.archivePlacement)throw Error('Native archive placement already bound');this.archivePlacement=owner;}
 bindStoryPlacement(owner:NonNullable<NativeContextCommands['storyPlacement']>){if(this.storyPlacement)throw Error('Native story placement already bound');this.storyPlacement=owner;}
 bindParticleResources(owner:NonNullable<NativeContextCommands['particleResources']>){if(this.particleResources)throw Error('Native particle resources already bound');this.particleResources=owner;}
 bindParticleWorld(owner:NonNullable<NativeContextCommands['particleWorld']>){if(this.particleWorld)throw Error('Native particle world already bound');this.particleWorld=owner;}
 readonly contexts:NativeScriptContexts;private tables:NativeSceneTables;private scan:NativeLinScanState;private load:(path:string)=>Promise<Uint8Array>;private actors:CharacterPlacementOwner;private manager:NativeEventManager;
 constructor(contexts:NativeScriptContexts,tables:NativeSceneTables,scan:NativeLinScanState,load:(path:string)=>Promise<Uint8Array>,actors:CharacterPlacementOwner,manager:NativeEventManager){if(manager===undefined)throw Error('Native event manager owner required');this.manager=manager;this.contexts=contexts;this.tables=tables;this.scan=scan;this.load=load;this.actors=actors;}
 private async loadEvent(id:number,prepareBeforeDispatch:boolean){
  const caller=this.contexts.host.depth;let rewind:number|undefined;
  await this.contexts.loadEvent(id,n=>loadNativeEventResource(this.tables,n,this.load,this.manager,this.contexts.eventScripts),(e,depth)=>{
   registerNativeEventCallbacks(this.contexts,e,e.resource as NativeEventDataResource,this.scan,depth);
   if(depth===caller)rewind=this.contexts.pcAt(depth);
  },prepareBeforeDispatch);
  return rewind;
 }
 async event(id:number){await this.loadEvent(id,false);}
 async characters(id:number,group:number,recordId=0){const slot=this.contexts.events.find(e=>e.id===id);if(!slot||!(slot.resource instanceof NativeEventDataResource)||slot.flags&255)throw Error('Native character EV runtime task owner unavailable');await spawnNativeEventCharactersAsync(slot.resource.runtime,id,group,recordId,this.actors);}
 /** 09F1E0/A0A30 run POST_ENM prepass before B5390 requests the use indicator. */
 private async preloadActorUse(c:LinInstruction){
  const resources=this.objectResources,p=c.operands;
  if(!(this.contexts.globals.world.flags&0x100000)||!resources)throw Error('Native A0A30 actor use preparation owner unavailable');
  await this.characters(word(p),word(p,2),c.opcode===0x702d?word(p,4):0);
  if(!resources.models.has(NATIVE_ACTOR_USE_INDICATOR))await resources.model(NATIVE_ACTOR_USE_INDICATOR);
 }
 private async placeActorUse(c:LinInstruction,bind:(actor:NativePoolActor)=>void){
  const p=c.operands,id=word(p),group=word(p,2),recordId=word(p,4);
  const resource=this.contexts.events.find(e=>e.id===id)?.resource;
  if(!(resource instanceof NativeEventDataResource))throw Error('Native actor use EV owner unavailable');
  await this.characters(id,group,c.opcode===0x702d?recordId:0);
  const entry=resource.runtime.placedEnemy(id,group,recordId);
  if(!(entry?.actor instanceof NativePoolActor)||entry.actor.eventPlacement!==entry.record)
   throw Error('Native06C240 live actor use placement unavailable');
  try{bind(entry.actor);}
  catch(error){this.actors.discard?.(entry.actor);throw error;}
 }
 private particleResource(p:Uint8Array){
  const eventId=word(p),group=word(p,2),resource=this.contexts.events.find(e=>e.id===eventId)?.resource;
  if(!(resource instanceof NativeEventDataResource))throw Error('Native 06C850 particle event owner unavailable');
  return this.particleRecords(resource,group);
 }
 private *particleRecords(resource:NativeEventDataResource,group=0,chunk?:number):Generator<ParticlePlacement>{
  for(const row of resource.placements){
   if(row.type!=='particle'||!row.data[2560]||(chunk!==undefined&&row.chunk!==chunk))continue;
   const task=resource.runtime.tasks[row.chunk];
   if(task?.type!==39)throw Error('Native POST_PTC task unavailable');
   if(!task.active||(group>0&&task.group!==group))continue;
   if(task.records[row.index]!==row.data||!task.particleEmitters)throw Error('Native POST_PTC placement record mismatch');
   yield {row,task,emitters:task.particleEmitters};
  }
 }
 /** A5590 → A0750 → 06C850 → 06AFE0. Resource prepass selects the shared
  * PTCL64 rows and returns before publishing an emitter into the world. */
 private async preloadParticles(c:LinInstruction){
  const owner=this.particleResources,p=c.operands;
  if(!owner||!(this.contexts.globals.world.flags&0x100000))throw Error('Native 06AFE0 particle prepass owner unavailable');
  if(word(p,4)>0){this.stopParticle(p);return;}
  await this.prepareParticleRecords(this.particleResource(p));
 }
 private async prepareParticleRecords(records:Iterable<ParticlePlacement>,current=()=>true,validateForEvent=false){
  const owner=this.particleResources;
  if(!owner)throw Error('Native 06AFE0 particle resource owner unavailable');
  const runtime=this.particleWorld?.runtime;
  if(validateForEvent&&!runtime)throw Error('Native 0709B0 particle world unavailable');
  for(const {row,task} of records){
   const id=owner.effectId(nativeEventEffectNameBytes(row.data));
   if(id===null)continue;
   if(!owner.effects.has(id))await owner.effect(id);
   if(!task.active||!current())throw Error('Native particle task disposed during preparation');
   if(validateForEvent)runtime!.prepare(owner.effects.get(id)!);
  }
 }
 /** 06BE90 finds the first authored ID, clears its lookup entry, and stops
  * emission. Existing particles and slot reuse remain the world owner's job. */
 private stopParticle(p:Uint8Array){
  const id=word(p,4);
  for(const {row,emitters} of this.particleResource(p))if(row.id===id){
   emitters[row.index]?.stop();
   emitters[row.index]=null;
   break;
  }
 }
 private placeParticles(p:Uint8Array){
  this.startParticleRecords(this.particleResource(p));
 }
 private startParticleRecords(records:Iterable<ParticlePlacement>,undo?:(stop:()=>void)=>void){
  const owner=this.particleResources,world=this.particleWorld;
  if(!owner||!world)throw Error('Native 06ECB0 particle runtime owner unavailable');
  const rows:{emitters:(NativeEmitterHandle|null)[];index:number;effect?:{asset:PreparedNativeEffect<unknown>;position:Placement['position'];heading:number;size:number}}[]=[];
  for(const {row,emitters} of records){
   const id=owner.effectId(nativeEventEffectNameBytes(row.data));
   if(id===null){
    // 06ECB0 returns zero and its callers still publish that handle.
    rows.push({emitters,index:row.index});
    continue;
   }
   const asset=owner.effects.get(id);
   if(!asset)throw Error('Native 06AFE0 particle effect is not resident: '+id);
   const position=[...row.position] as Placement['position'];
   if(!(row.data[2596]&1)){
    const map=world.collision();
    if(!map)throw Error('Native FB610 particle floor collision owner unavailable');
    const floor=map.sampleFloor(...position,0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});
    if(floor.height!==map.noFloor)position[2]=floor.height;
   }
   const v=new DataView(row.data.buffer,row.data.byteOffset,row.data.byteLength),heading=v.getFloat32(92,true),size=v.getFloat32(96,true);
   if(!Number.isFinite(heading)||!Number.isFinite(size))throw Error('Native 06ECB0 invalid particle transform');
   world.runtime.prepare(asset);
   rows.push({emitters,index:row.index,effect:{asset,position,heading,size}});
  }
  for(const row of rows){
   const previous=row.emitters[row.index];
   const effect=row.effect;
   const emitter=effect?world.runtime.start(effect.asset,effect.position,effect.heading,effect.size)??null:null;
   row.emitters[row.index]=emitter;
   undo?.(()=>{
    emitter?.cancelBeforeUpdate();
    if(row.emitters[row.index]===emitter)row.emitters[row.index]=previous;
   });
  }
 }
 /** 09EF60 → 06CCA0 visits type 34 records in the selected group.
  * 0751D0 resolves the PCHR name. BA520 only prepares assets in prepass. */
 private wcmResource(p:Uint8Array){
  const eventId=word(p),group=word(p,2),slot=this.contexts.events.find(e=>e.id===eventId);
  if(!slot||slot.flags&255||!(slot.resource instanceof NativeEventDataResource))
   throw Error('Native 06CCA0 WCM event owner unavailable');
  return this.wcmRecords(slot.resource,group);
 }
 private *wcmRecords(resource:NativeEventDataResource,group=0,chunk?:number):Generator<WcmPlacement>{
  for(const row of resource.placements){
   if(row.type!=='wcm'||!row.data[2560]||(chunk!==undefined&&row.chunk!==chunk))continue;
   const task=resource.runtime.tasks[row.chunk];
   if(!task?.active||task.type!==34||task.records[row.index]!==row.data)
    throw Error('Native POST_WCM task/record mismatch');
   if(group>0&&task.group!==group)continue;
   const modelId=this.tables.modelIdFromEventRecord(row.data);
   if(modelId>0)yield {row,task,modelId};
  }
 }
 private async preloadWcm(c:LinInstruction){
  if(!(this.contexts.globals.world.flags&0x100000))throw Error('Native 09EF60 WCM prepass owner unavailable');
  await this.prepareWcmRecords(this.wcmResource(c.operands));
 }
 private async prepareWcmRecords(records:Iterable<WcmPlacement>,current=()=>true){
  const owner=this.objectResources;
  if(!owner)throw Error('Native 073B00 WCM resource owner unavailable');
  for(const {task,modelId} of records){
   if(!owner.models.has(modelId)){
    await owner.model(modelId);
    if(!task.active||!current())throw Error('Native POST_WCM task disposed during preparation');
    if(modelId===391&&!owner.models.has(419))await owner.model(419);
   }
   if(!task.active||!current())throw Error('Native POST_WCM task disposed during preparation');
  }
  // Native 09F028 loads the marker model after the record loop in prepass.
  if(!owner.models.has(259))await owner.model(259);
  if(!current())throw Error('Native POST_WCM marker preparation cancelled');
 }
 private placeWcm(p:Uint8Array){
  this.startWcmRecords(this.wcmResource(p));
 }
 private startWcmRecords(placements:Iterable<WcmPlacement>,undo?:(release:()=>void)=>void){
  const owner=this.objectPlacement,resources=this.objectResources;
  if(!owner?.createWcm||!resources)throw Error('Native 06F1B0 WCM placement owner unavailable');
  const records=[...placements];
  for(const {modelId} of records){
   if(!resources.models.has(modelId))throw Error('Native 06F1B0 WCM model is not resident: '+modelId);
  }
  // 06CCA0 and 070AF0's ordinary zero +128 branch leave actors in the world pool.
  let candidate:NativeWorldActor|null=null;
  for(const {row,modelId} of records){
   const actor=owner.createWcm(row,modelId);
   candidate=actor??candidate;
   if(actor&&undo)undo(()=>owner.release(actor));
  }
  return candidate;
 }
 /** 06CB50 and 070A40 check name, group and native manager eligibility
  * before 0752D0 selects an ITEM64 recipe. An unmatched name returns null. */
 private *tbxRecords(resource:NativeEventDataResource,group=0,chunk?:number,flagBase=0){
  let flag=flagBase;
  for(const row of resource.placements){
   if(row.type!=='tbx'||!row.data[2592]||(chunk!==undefined&&row.chunk!==chunk))continue;
   const task=resource.runtime.tasks[row.chunk];
   if(!task?.active||task.type!==35||task.records[row.index]!==row.data)throw Error('Native POST_TBX task/record mismatch');
   if(group>0&&task.group!==group)continue;
   if((task.records.length<<24>>24)<=0)continue;
   const id=flag?flag++:0;
   if(id){
    if(id>=this.scan.flags.length*32)throw Error('Native A27B0 TBX flag outside the shared save view');
    if(this.scan.flags[id>>>5]>>>(id&31)&1)continue;
   }
   if(task.manager&&!task.manager.eligible(task.group,row.id))continue;
   yield {row,task,flag:id};
  }
 }
 private tbxSelection(p:Uint8Array){
  const eventId=word(p),slot=this.contexts.events.find(e=>e.id===eventId);
  if(!slot||slot.flags&255||!(slot.resource instanceof NativeEventDataResource))
   throw Error('Native 06CB50 TBX event owner unavailable');
  return this.tbxRecords(slot.resource,word(p,2),undefined,word(p,4));
 }
 async prepareItems(){
  if(this.itemTable)return this.itemTable;
  this.itemTableJob??=this.load('data/_dat/item64.bnd').then(bytes=>this.itemTable=new NativeItemTable(bytes));
  try{return await this.itemTableJob;}finally{this.itemTableJob=undefined;}
 }
 private async prepareTbxRecords(records:ReturnType<NativeContextCommands['tbxRecords']>,current=()=>true){
  for(const {row,task} of records){
   const items=await this.prepareItems();
   if(!task.active||!current())throw Error('Native POST_TBX preparation cancelled');
   const item=items.forPlacement(row);
   if(item&&item.modelId>0){
    if(!this.pickupOwner)throw Error('Native 073A50 TBX preparation owner unavailable');
    await this.pickupOwner.prepare(item);
    if(!task.active||!current())throw Error('Native POST_TBX preparation cancelled');
   }
  }
 }
 private startTbxRecords(records:ReturnType<NativeContextCommands['tbxRecords']>,undo?:(release:()=>void)=>void){
  const rollback:(()=>void)[]=[];
  try{
   for(const {row,task,flag} of records){
    if(!this.itemTable||!task.actors)throw Error('Native 0752D0 TBX item table or task owner unavailable');
    const handles=task.actors,previous=handles[row.index],item=this.itemTable.forPlacement(row);
    if(item&&!this.pickupOwner)throw Error(`Native 06EFF0 TBX pickup owner unavailable for ITEM64 row ${item.id}`);
    const created=item?this.pickupOwner!.create(row,item,flag):null;
    handles[row.index]=created?.actor??null;
    rollback.push(()=>{handles[row.index]=previous;created?.discard();});
   }
  }catch(error){for(const discard of rollback.reverse())discard();throw error;}
  if(undo)for(const discard of rollback)undo(discard);
 }
 /** 086B50 selects virtual +56 after the event loader has built the task. */
 prepareEventPlacements(resource:NativeEventDataResource,task:NativeEventTask,current:()=>boolean){
  if(task.type===32){
   if(!this.playerOwner?.prepareAutomaticPlacement)throw Error('Native 0738E0 automatic player owner unavailable');
   return this.playerOwner.prepareAutomaticPlacement(()=>task.active&&current());
  }
  if(task.type===33)return this.prepareAutomaticCharacters(task,current);
  if(task.type===34)return this.prepareWcmRecords(this.wcmRecords(resource,0,task.chunk),current);
  if(task.type===35)return this.prepareTbxRecords(this.tbxRecords(resource,0,task.chunk),current);
  if(task.type===38)return this.prepareObjectRecords(this.objectRecords(resource,0,task.chunk),current);
  if(task.type===39)return this.prepareParticleRecords(this.particleRecords(resource,0,task.chunk),current,true);
  throw Error('Native 086B50 expected a posted placement task');
 }
 private async startAutomaticPlayers(task:NativeEventTask,current:()=>boolean,rollback:(()=>void)[]){
  const owner=this.playerOwner;
  if(!owner?.startAutomaticPlacement)throw Error('Native 070870 automatic player owner unavailable');
  const count=task.records.length<<24>>24;
  for(let index=0;index<count;index++){
   const created=await owner.startAutomaticPlacement(task.records[index],()=>task.active&&current());
   if(created){
    const handles=task.actors,previous=handles?.[index]??null;
    if(handles)handles[index]=created.actor;
    rollback.push(()=>{if(handles)handles[index]=previous;created.rollback();});
   }
   if(!task.active||!current())throw Error('Native 070870 automatic player placement cancelled');
  }
 }
 /** 073780 walks the signed record count; eligibility is sampled by 070380 at start. */
 private async prepareAutomaticCharacters(task:NativeEventTask,current:()=>boolean){
  const check=()=>{if(!task.active||!current())throw Error('Native POST_ENM preparation cancelled');};
  check();
  const prepared=new Map<number,()=>NativeWorldActor|null>(),count=task.records.length<<24>>24;
  for(let index=0;index<count;index++){
   const record=task.records[index];
   if(!record[2560])continue;
   if(!this.actors.prepare||!this.actors.discard)throw Error('Native 073780 automatic character owner unavailable');
   prepared.set(index,await this.actors.prepare(record,task.chunk));
   check();
  }
  this.automaticCharacters.set(task,prepared);
 }
 /** 070380 publishes into the EV lookup table; the world keeps the actor lease. */
 private startAutomaticCharacters(task:NativeEventTask,rollback:(()=>void)[]){
  const prepared=this.automaticCharacters.get(task),handles=task.actors;
  if(!prepared||!handles)throw Error('Native 070380 automatic character preparation unavailable');
  for(const [index,create] of prepared){
   const recordId=task.records[index][10]|task.records[index][11]<<8;
   if(task.manager&&!task.manager.eligible(task.group,recordId))continue;
   const actor=create();
   if(!actor)continue;
   const undo=publishNativeEventEnemy(task,index,actor);
   rollback.push(()=>{undo();this.actors.discard!(actor);});
  }
 }
 /** 086670 selects virtual +64 in EV chunk order before the first sample. */
 startEventPlacements(resource:NativeEventDataResource,current=()=>resource.ready){
  const rollback:(()=>void)[]=[];
  const tasks=resource.runtime.tasks;
  const start=(from:number):void|Promise<void>=>{
   for(let index=from;index<tasks.length;index++){
    if(!current())throw Error('Native 086670 event placement cancelled');
    const task=tasks[index];
    if(!task.active||task.eventId!==resource.id)continue;
    if(task.type===32)return this.startAutomaticPlayers(task,current,rollback).then(()=>start(index+1));
    if(task.type===33)this.startAutomaticCharacters(task,rollback);
    if(task.type===34)this.startWcmRecords(this.wcmRecords(resource,0,task.chunk),work=>rollback.push(work));
    if(task.type===35)this.startTbxRecords(this.tbxRecords(resource,0,task.chunk),work=>rollback.push(work));
    if(task.type===38){
     const owner=this.objectPlacement;
     if(!owner)throw Error('Native 070560 POST_OBJ placement owner unavailable');
     for(const record of this.objectRecords(resource,0,task.chunk)){
      const undo=this.createObjectRecord(owner,record);
      if(undo)rollback.push(undo);
     }
    }
    if(task.type===39)this.startParticleRecords(this.particleRecords(resource,0,task.chunk),work=>rollback.push(work));
   }
  };
  const undo=()=>{while(rollback.length)rollback.pop()!();};
  const failed=(error:unknown):never=>{undo();throw error;};
  try{const pending=start(0);return pending?pending.then(()=>undo,failed):undo;}
  catch(error){return failed(error);}
 }
 private objectResource(id:number){
  const resource=this.contexts.events.find(e=>e.id===id)?.resource;
  if(!(resource instanceof NativeEventDataResource))throw Error('Native06C720 object event owner unavailable');
  return resource;
 }
 private *objectRecords(resource:NativeEventDataResource,group:number,chunk?:number):Iterable<ObjectPlacementRecord>{
  for(const task of resource.runtime.tasks){
   if(!task.active||task.type!==38||(chunk!==undefined&&task.chunk!==chunk)||(group>0&&group!==task.group))continue;
   const count=task.records.length<<24>>24;
   const placements=resource.placements.filter(p=>p.chunk===task.chunk);
   if(placements.length!==task.records.length)throw Error('Native POST_OBJ placement table mismatch');
   for(let i=0;i<count;i++){
    const placement=placements[i];
    if(placement.data!==task.records[i]||placement.type!=='object')throw Error('Native POST_OBJ placement record mismatch');
    if(!placement.data[2560])continue;
    if(!task.active)throw Error('Native object task disposed during preparation');
    const model=this.tables.objectModel(placement);
    if(!model)continue;
    const motion=this.tables.objectMotion(placement);
    yield {task,index:i,placement,modelId:model.id,motionId:motion?.id??null};
   }
  }
 }
 private prepareObjectImpact(modelId:number){
  const effect=modelId===NATIVE_ROLLING_OBJECT.model?NATIVE_ROLLING_OBJECT.effect:
   modelId===NATIVE_SAVE_POINT.model?NATIVE_SAVE_POINT.effect:nativeBreakableImpact(modelId)?.effect;
  if(effect==null)return;
  const owner=this.particleResources;
  if(!owner)throw Error('Native 043480 breakable effect owner unavailable');
  if(!owner.effects.has(effect))return owner.effect(effect);
 }
 /** A5590 → 09E120 → 06C720/06EA50. In world 0x100000, BA520
  * loads PCHR data without allocating an actor or publishing a task handle. */
 async preloadObjects(id:number,group:number){
  if(!(this.contexts.globals.world.flags&0x100000))throw Error('Native06EA50 object prepass owner unavailable');
  await this.prepareObjectRecords(this.objectRecords(this.objectResource(id),group));
 }
 /** 073820 prepares automatic event props before 070560 can allocate them. */
 private async prepareObjectRecords(records:Iterable<ObjectPlacementRecord>,current=()=>true){
  const owner=this.objectResources;
  if(!owner)throw Error('Native POST_OBJ resource owner unavailable');
  for(const {task,modelId,motionId} of records){
    const check=()=>{if(!task.active||!current())throw Error('Native POST_OBJ preparation cancelled');};
    check();
    if(!owner.models.has(modelId))await owner.model(modelId);
    check();
    if(modelId===NATIVE_ROLLING_OBJECT.model&&!owner.models.has(NATIVE_ROLLING_OBJECT.stoppedModel))
     await owner.model(NATIVE_ROLLING_OBJECT.stoppedModel);
    if(modelId===NATIVE_SAVE_POINT.model&&!owner.models.has(NATIVE_SAVE_POINT.marker))
     await owner.model(NATIVE_SAVE_POINT.marker);
    check();
    if(motionId!==null&&!owner.motions.has(motionId))await owner.motion(motionId);
    check();
    const impact=this.prepareObjectImpact(modelId);
    if(impact)await impact;
    check();
  }
 }
 /** The world owns the actor after presentation. The task keeps the lookup slot. */
 private createObjectRecord(owner:ObjectPlacementOwner,{task,index,placement,modelId,motionId}:ObjectPlacementRecord){
  const handles=task.actors,serials=task.objectSerials;
  if(!handles||!serials||!task.active)throw Error('Native POST_OBJ task handles unavailable');
  const actor=owner.create(placement,modelId,motionId);
  if(!actor)return;
  const previous=handles[index],previousSerial=serials[index],serial=actor.serial??0;
  const generation=actor instanceof NativePoolActor?actor.allocationGeneration:undefined;
  handles[index]=actor;serials[index]=serial;
  return ()=>{
   if(handles[index]===actor&&serials[index]===serial&&(actor.serial??0)===serial&&
      (!(actor instanceof NativePoolActor)||actor.allocationGeneration===generation))owner.release(actor);
   handles[index]=previous;serials[index]=previousSerial;
  };
 }
 private async placeObjects(id:number,group:number,afterPlace?:()=>void){
  if(this.contexts.globals.world.flags&0x100000)return this.preloadObjects(id,group);
  const owner=this.objectPlacement;
  if(!owner)throw Error('Native06EA50 object placement owner unavailable');
  const rollback:(()=>void)[]=[];
  try{
   for(const record of this.objectRecords(this.objectResource(id),group)){
    const impact=this.prepareObjectImpact(record.modelId);
    if(impact)await impact;
    const undo=this.createObjectRecord(owner,record);
    if(undo)rollback.push(undo);
   }
   afterPlace?.();
  }catch(error){
   for(const undo of rollback.reverse())undo();
   throw error;
  }
 }
 /** B1A40 associates consecutive saved flags only with live POST_OBJ handles. */
 async placeHiddenKids(c:LinInstruction){
  const p=c.operands,event=word(p,2),group=word(p,4),events=this.contexts.events;
  let flag=word(p,6);
  if(this.contexts.globals.world.flags&0x100000){
   const resources=this.particleResources;
   if(!resources)throw Error('Native B54F0 hidden kid effect owner unavailable');
   await this.preloadObjects(event,group);
   for(const id of NATIVE_HIDDEN_KID_EFFECTS)if(!resources.effects.has(id))await resources.effect(id);
   if(this.contexts.events!==events)throw Error('Native B1A40 hidden kid preparation cancelled');
   return;
  }
  const objects=this.objectPlacement,kids=this.hiddenKids,flags=this.scan.flags;
  if(!objects||!kids)throw Error('Native B1A40 hidden kid object owner unavailable');
  await kids.prepare();
  if(this.contexts.events!==events)throw Error('Native B1A40 hidden kid placement cancelled');
  await this.placeObjects(event,group,()=>{
   for(let id=1;id<100;id++){
    const actor=this.objectActor(event,group,id);
    if(!actor)continue;
    if(!(actor instanceof NativePoolActor)||flag<1024||flag>1048)throw Error('Native 046650 hidden kid flag or actor unavailable');
    if(flags[flag>>>5]&(1<<(flag&31)))objects.release(actor);
    else kids.bind(actor,flag);
    flag++;
   }
  });
 }
 /** B1000 draws a shared reward for all live objects in the selected group.
  * The preparation pass loads the boxes and all potentially selected items. */
 async placeGacha(c:LinInstruction,file:LinFile){
  const {operands:p}=c,event=word(p,2),group=word(p,4),flag=word(p,6);
  const g=this.contexts.globals,events=this.contexts.events,bindings=this.gacha,pickup=this.pickupOwner;
  const prepass=!!(g.world.flags&0x100000),random=g.random,flags=this.scan.flags;
  if(!pickup||!random||(!prepass&&!bindings)||flag>=flags.length*32)throw Error('Native B1000 gacha state or pickup owner unavailable');
  const {jump,label}=readLinArgumentBlock(file,c);
  const table=await this.prepareItems();
  for(const id of linGachaItems(file,c)){
   const item=table.recipe(id);
   if(item.modelId<=0)throw Error('Native B1000 gacha item model unavailable: '+id);
   if(!pickup.ready?.(item))await pickup.prepare(item);
  }
  if(this.contexts.events!==events)throw Error('Native B1000 gacha preparation cancelled');
  if(prepass){await this.preloadObjects(event,group);return;}
  const current=bindings!;
  const rows=function*(scan:NativeLinScanState){
   for(let pc=jump.nextOffset;pc<label.offset;){
    const row=nativeScanLin(file,0x7039,pc,scan,label.offset);
    if(!row)break;
    pc=row.nextOffset;
    yield [word(row.operands),word(row.operands,2)] as const;
   }
  };
  const add=(items:number[],weight:number,id:number)=>{
   const count=Math.min(weight%1000,100-items.length);
   for(let i=0;i<count;i++)items.push(id);
  };
  const shuffle=(items:number[])=>{
   const a=random.inclusive(0,items.length-1),b=random.inclusive(0,items.length-1);
   [items[a],items[b]]=[items[b],items[a]];
  };
  await this.placeObjects(event,group,()=>{
   const normal:number[]=[],difficulty=current.difficulty();
   for(const [weight,id] of rows(this.scan)){
    if(normal.length===100)break;
    if(weight<1000)add(normal,weight,id);
   }
   if(!normal.length||![0,1,2].includes(difficulty))throw Error('Native B1000 weighted gacha pool unavailable');
   const pools=[normal.slice(),normal.slice()];
   for(let i=0;i<2000;i++)shuffle(normal);
   let winner=normal[random.inclusive(0,normal.length-1)];
   if(difficulty){
    // Native makes a single second scan to build the two difficulty pools.
    let medium:number[]=[],hard:number[]=[];
    for(const [weight,id] of rows(this.scan))if(weight>=1000)add(weight<2000?medium:hard,weight,id);
    if(!medium.length)medium=pools[0];
    if(!hard.length)hard=pools[1];
    for(let i=0;i<2000;i++){shuffle(medium);shuffle(hard);}
    const selected=difficulty===1?medium:hard;
    winner=selected[random.inclusive(0,selected.length-1)];
   }
   const item=table.recipe(winner);
   for(let id=1;id<100;id++){
    const actor=this.objectActor(event,group,id);
    if(!actor)continue;
    if(!(actor instanceof NativePoolActor))throw Error('Native 044810 gacha object owner unavailable');
    bindNativeGachaBox(actor,item.id,flag,{
     flagged:id=>!!(flags[id>>>5]&(1<<(id&31))),setFlag:id=>writeNativeScriptFlag(flags,id,1,g),
     play:current.play,drop:()=>current.drop(actor,item),
    });
   }
  });
  return label.nextOffset;
 }
 /** 09F380/06C330 assign consecutive flags only to live POST_OBJ IDs 1–99. */
 private async placePowerSwitches(c:LinInstruction){
  const p=c.operands,id=word(p),group=word(p,2),firstFlag=word(p,4);
  if(this.contexts.globals.world.flags&0x100000){
   const objects=this.objectResources,effects=this.particleResources;
   if(!objects||!effects)throw Error('Native 09F380 switch resource owner unavailable');
   await this.preloadObjects(id,group);
   for(const model of NATIVE_POWER_SWITCH_MODELS)if(!objects.models.has(model))await objects.model(model);
   for(const effect of NATIVE_POWER_SWITCH_EFFECTS)if(!effects.effects.has(effect))await effects.effect(effect);
   return;
  }
  return this.placeObjects(id,group,()=>{
   let flag=firstFlag;
   for(let record=1;record<100;record++){
    const actor=this.objectActor(id,group,record);
    if(!actor)continue;
    if(flag>=this.scan.flags.length*32)throw Error('Native 0488F0 switch flag outside the save bitmap');
    configureNativePowerSwitch(actor,flag,!!(this.scan.flags[flag>>>5]&(1<<(flag&31))));
    flag++;
   }
  });
 }
 /** A0850 allocates the POST_OBJ group and selects one live alternative. */
 private placeDetectObject(c:LinInstruction){
  const p=c.operands,event=word(p),group=word(p,2),selected=word(p,4),flag=word(p,8);
  if(this.contexts.globals.world.flags&0x100000)return this.preloadObjects(event,group);
  const owner=this.objectPlacement,bind=this.detectPlacement;
  if(!owner||!bind)throw Error('Native A0850 detect placement owner unavailable');
  if(flag>=this.scan.flags.length*32)throw Error('Native 0448C0 detect flag outside the save bitmap');
  return this.placeObjects(event,group,()=>{
   const actor=this.objectActor(event,group,selected);
   if(actor)bind(actor,Math.fround(word(p,6)/100),flag);
   for(let id=1;id<99;id++){
    if(id===selected)continue;
    const alternate=this.objectActor(event,group,id);
    if(alternate)owner.release(alternate);
   }
  });
 }
 /** 7046–49 share 06C720, then prune the other live alternatives in ID order. */
 private placeArchive(c:LinInstruction,opcode:NativeArchivePlacementOpcode){
  const owner=this.archivePlacement,id=word(c.operands,4);
  if(!owner)throw Error('Native archive object owner unavailable');
  if(owner.collected(opcode,id))return;
  return this.placeObjectAlternatives(c,(actor,asset)=>{owner.bind(actor,opcode,id,asset);});
 }
 /** A1530 registers an embedded LIN block only if the selected object exists.
  * A flag of 10000 or greater leaves subsequent commands in the normal flow. */
 private placeStoryObject(c:LinInstruction,file:LinFile){
  const flag=word(c.operands,4),flags=this.scan.flags;
  if(flag<10000&&flag>=flags.length*32)throw Error('Native A1530 story flag outside the supported save bitmap');
  if(flag>0&&flag<10000&&(flags[flag>>>5]&(1<<(flag&31))))return;
  const [event,group,id]=[word(c.operands),c.operands[2],c.operands[3]],coordinates=this.contexts.coordinates,depth=this.contexts.host.depth;
  return this.placeObjectAlternatives(c,(actor,asset)=>{
   if(!this.storyPlacement)throw Error('Native 043F60 story object placement owner unavailable');
   const block=flag<10000?readLinArgumentBlock(file,c):undefined;
   this.storyPlacement(actor,{coordinates,depth,offset:block?.jump.nextOffset??c.nextOffset+2,flag,group,id},asset);
   return block?.label.nextOffset;
  });
 }
 private async placeObjectAlternatives(c:LinInstruction,bind:(actor:NativeWorldActor,asset:PreparedNativeEffect<unknown>)=>number|void){
  const {operands:p}=c,event=word(p),group=p[2],selected=p[3],resources=this.particleResources;
  if(!resources)throw Error('Native 06AFE0 object marker resource owner unavailable');
  if(this.contexts.globals.world.flags&0x100000){
   if(!resources.effects.has(NATIVE_ARCHIVE_EFFECT))await resources.effect(NATIVE_ARCHIVE_EFFECT);
   await this.preloadObjects(event,group);
   return;
  }
  const placement=this.objectPlacement,asset=resources.effects.get(NATIVE_ARCHIVE_EFFECT);
  if(!placement||!asset)throw Error('Native 06C720 marker object placement or effect unavailable');
  let nextOffset:number|undefined;
  await this.placeObjects(event,group,()=>{
   for(let id=1;id<100;id++){
    const actor=this.objectActor(event,group,id);
    if(!actor)continue;
    if(id===selected){const target=bind(actor,asset);if(typeof target==='number')nextOffset=target;}
    else placement.release(actor);
   }
  });
  return nextOffset;
 }
 /** 701E/09E1F0 selects the first matching task and asks BC740 to replace
  * channel 0's clip. A missing native actor handle has no effect. */
 private objectActor(eventId:number,group:number,id:number){
  const resource=this.contexts.events.find(e=>e.id===eventId)?.resource;
  if(!(resource instanceof NativeEventDataResource))throw Error('Native06C330 object motion event unavailable');
  return this.resourceObjectActor(resource,eventId,group,id);
 }
 private resourceObjectActor(resource:NativeEventDataResource,eventId:number,group:number,id:number){
  const task=resource.runtime.tasks.find(t=>t.active&&t.type===38&&(eventId<=0||t.eventId===eventId)&&(group<=0||t.group===group));
  if(!task||id<=0)return;
  const count=task.records.length<<24>>24;
  for(let i=0;i<count;i++){
   const record=task.records[i];
   if((record[10]|record[11]<<8)!==id)continue;
   const actor=task.actors?.[i],serial=task.objectSerials?.[i];
   return actor&&serial&&actor.serial===serial?actor:undefined;
  }
 }
 /** B2A80 borrows the same POST_OBJ task handle as 701E. A6C90 starts
  * each clip on the actor callback and advances after channel bit 0. */
 private objectMotionSequence(c:LinInstruction,m:LinMachine){
  const actor=this.objectActor(word(c.operands,2),word(c.operands,4),word(c.operands,6));
  const start=this.objectPlacement?.sequence;
  if(!actor||!start)throw Error('Native B2A80/A6C90 live object motion sequence owner unavailable');
  const {jump,label}=readLinArgumentBlock(m.file,c);
  const clips=new Int32Array(8).fill(-1);
  for(let pc=jump.nextOffset;pc<label.offset;){
   const row=nativeScanLin(m.file,0x7039,pc,this.scan,label.offset);
   if(!row)break;
   const index=word(row.operands);
   if(index<clips.length)clips[index]=word(row.operands,2);
   pc=row.nextOffset;
  }
  start(actor,clips);
  return {yield:false,nextOffset:label.nextOffset};
 }
 /** B3360 scans active 7039 rows with the same conditions as other LIN blocks. */
 private shotRules(c:LinInstruction,m:LinMachine){
  const {jump,label}=readLinArgumentBlock(m.file,c);
  let mask=0,detail=-1,flag=0;
  for(let pc=jump.nextOffset;pc<label.offset;){
   const row=nativeScanLin(m.file,0x7039,pc,this.scan,label.offset);
   if(!row)break;
   const field=word(row.operands),value=word(row.operands,2);
   if(field<8&&value)mask|=1<<field;
   if(field===10&&value<8)detail=value;
   if(field===11)flag=value;
   pc=row.nextOffset;
  }
  this.contexts.installShotRules(mask,detail,flag);
  return {yield:false,nextOffset:label.nextOffset};
 }
 get hasPendingCommand(){return !!this.pending;}
 get preparationPending(){return !!this.pending&&!this.pending.ready&&!this.pending.failed;}
 get preparationError(){return this.pending?.failed?(this.pending.error??Error('Native context preparation failed')):null;}
 async settled(){await this.task;}
 /** A7DD0 runs once the 7025 wait has been installed by the ordinary LIN. */
 resumeSavedBoundary(machine:LinMachine){
  if(machine.pending?.kind!=='boundary')return false;
  const {offset}=machine.pending,pending=this.pending;
  if(pending?.opcode===0x7025){
   if(pending.offset!==offset)throw Error('Native A7DD0 resume boundary changed');
   if(pending.failed)throw pending.error??Error('Native A7DD0 restore failed');
   if(!pending.ready)return true;
   this.pending=undefined;
   return false;
  }
  const g=this.contexts.globals;
  if(!(g.world.flags&0x500)||g.scriptFlags&0x10000000||!(g.scriptFlags&0x2000))return false;
  if(pending||!this.playerOwner?.restoreFromBoundary)throw Error('Native A7DD0 saved placement owner unavailable');
  this.waitForCommand(decodeLinInstructionAt(machine.file,offset),this.playerOwner.restoreFromBoundary());
  return true;
 }
 private waitForCommand(c:LinInstruction,execution:Promise<unknown>){
  const p:NonNullable<NativeContextCommands['pending']>={offset:c.offset,opcode:c.opcode,ready:false,failed:false};this.pending=p;
  const selector=c.opcode===0x7030?word(c.operands):-1;
  const returnsOffset=c.opcode===0x7022||c.opcode===0x7028||c.opcode===0x702d||c.opcode===0x7045||selector===0x25||selector===0x1a;
  this.task=execution.then(result=>{if(returnsOffset&&typeof result==='number')p.nextOffset=result;p.ready=true;},error=>{p.failed=true;p.error=error;});
  return {yield:true,nextOffset:c.offset};
 }
 /** A0B80 advances the normal VM without allocating. A5590 calls the
  * same handler under world flag 0x100000 and waits for its resources. */
 private prepareTypedResource(c:LinInstruction){
  if(!(this.contexts.globals.world.flags&0x100000))return;
  if(!this.preloader)throw Error('Native A0B80/B5790 resource owner unavailable');
  return this.preloader.prepareDependency(word(c.operands),word(c.operands,2));
 }
 private pointDrop(c:LinInstruction,m:LinMachine|undefined){
  const bindings=this.pointDrops,p=c.operands;
  if(!bindings||!this.pickupOwner||!m)throw Error('Native B02B0 point drop owner unavailable');
  const {owner,delta,stock,throwItem}=bindings,file=m.file;
  let resources=this.pointResources.get(file);
  if(!resources){resources=new Map();this.pointResources.set(file,resources);}
  const ready=resources.get(c.offset),pickup=this.pickupOwner;
  if(!ready||pickup.ready&&ready.some(item=>!pickup.ready!(item))){
   const prepared=resources;
   return this.waitForCommand(c,(async()=>{
    const table=await this.prepareItems();
    const items=ready??Array.from(linPointDropItems(file,c),id=>table.recipe(id)).filter(item=>item.modelId>0);
    for(const item of items)if(!pickup.ready?.(item))await pickup.prepare(item);
    prepared.set(c.offset,items);
   })());
  }
  const {jump,label}=readLinArgumentBlock(file,c);
  const event=word(p,2),group=word(p,4),id=word(p,6);
  owner.offer(group,id,write=>{
   for(let pc=jump.nextOffset;pc<label.offset;){
    const row=nativeScanLin(file,0x7039,pc,this.scan,label.offset);
    if(!row)break;
    write(word(row.operands),word(row.operands,2));
    pc=row.nextOffset;
   }
  },delta(),this.itemTable!,stock,item=>{
   const slot=this.contexts.events.find(e=>e.id===event);
   if(!slot||(slot.flags&255)||!(slot.resource instanceof NativeEventDataResource))throw Error('Native B02B0 point event unavailable');
   const point=slot.resource.runtime.point(event,group,id);
   if(!point)throw Error(`Native 06C180 point ${event}/${group}/${id} unavailable`);
   return throwItem(item,point);
  });
  return {yield:false,nextOffset:label.nextOffset};
 }
 private enemyGenerator(c:LinInstruction,m:LinMachine|undefined){
  const binding=this.enemyGenerators,p=c.operands;
  if(!binding||!m)throw Error('Native B14F0 generator execution owner unavailable');
  const {owner,prepare}=binding,{file}=m,event=word(p,4),group=word(p,6);
  const {jump,label}=readLinArgumentBlock(file,c),effect={yield:false,nextOffset:label.nextOffset};
  if(!word(p,2)){owner.disable(event,group);return effect;}
  const slot=this.contexts.events.find(e=>e.id===event);
  if(!slot||(slot.flags&255)||!(slot.resource instanceof NativeEventDataResource))throw Error('Native B14F0 generator event unavailable');
  const resource=slot.resource;
  let groups=this.generatorGroups.get(resource);
  if(!groups){groups=new Map();this.generatorGroups.set(resource,groups);}
  const prepared=groups.get(group);
  if(!prepared)return this.waitForCommand(c,owner.prepare(resource,group,prepare).then(result=>{groups.set(group,result);}));
  const options:NativeGeneratorOptions={limit:1,minimum:0,maximum:0,remaining:-1};
  for(let pc=jump.nextOffset;pc<label.offset;){
   const row=nativeScanLin(file,0x7039,pc,this.scan,label.offset);
   if(!row)break;
   const field=word(row.operands),value=word(row.operands,2);
   if(field===0)options.limit=value<<24>>24;
   else if(field===1)options.minimum=value*32;
   else if(field===2)options.maximum=value*32;
   else if(field===3)options.remaining=value<<16>>16;
   pc=row.nextOffset;
  }
  owner.enable(prepared,options);
  return effect;
 }
 /** B1CA0 chooses a factory only for operation 1. Operations 10 through 18
  * go to the virtual signal on the challenge already installed by 0933A0. */
 private towerChallenge(c:LinInstruction,m:LinMachine|undefined){
  const p=c.operands,type=word(p,2),operation=word(p,4),eventId=word(p,6);
  const tower=this.tower;
  if(!tower)return;
  // Classes 1, 2, 4 and 7 point their +72/+80/+88 slots to 09B7B0.
  if(tower.owner.hasEmptySignals&&(operation===2||operation===3||operation>=10&&operation<=18))return {yield:false};
  if(tower.owner.hasCrossingCamera&&(operation===2||operation===3)){
   tower.owner.crossingSignal(operation===3,tower.clock());return {yield:false};
  }
  if(tower.owner.hasCrossingCamera&&operation>=10&&operation<=18)return {yield:false}; // +88 → 09B7B0.
  if(operation>=10&&operation<=18&&!tower.owner.active)return {yield:false};
  if(operation===11){
   const binding=this.enemyGenerators,events=this.contexts.events;
   if(!binding)throw Error('Native 0915F0 tower POST_ENM owner unavailable');
   return this.waitForCommand(c,tower.owner.startGuardian(binding,()=>this.contexts.host.depth<8&&this.contexts.events===events));
  }
  if(operation>=10&&operation<=18){tower.owner.signal(operation-9);return {yield:false};}
  if(operation!==1||![1,2,4,5,6,7,8].includes(type))return;
  if(!m||m.file!==this.contexts.file)throw Error('Native B1CA0 tower LIN owner unavailable');
  const slot=this.contexts.events.find(event=>event.id===eventId);
  if(!(slot?.resource instanceof NativeEventDataResource)||slot.flags&255)throw Error('Native 093CE0 tower EV unavailable');
  if(type===1||type===2){
   const {resource}=slot,events=this.contexts.events,file=m.file;
   const current=()=>resource.ready&&this.contexts.host.depth<8&&this.contexts.file===file&&this.contexts.events===events;
   const object=(group:number,id:number)=>{
    const actor=this.resourceObjectActor(resource,resource.id,group,id);
    return actor instanceof NativePoolActor?actor:undefined;
   };
   return this.waitForCommand(c,tower.owner.beginTargets(type,resource,object,current));
  }
  if(type===7){
   if(!tower.bigBang)throw Error('Native 08CD30 Big Bang arena factory unavailable');
   tower.owner.beginBigBang(slot.resource,tower.bigBang(slot.resource));
   return {yield:false};
  }
  const {jump,label}=readLinArgumentBlock(m.file,c);
  if(type===4||type===8){
   const resource=slot.resource,events=this.contexts.events,file=m.file;
   const current=()=>resource.ready&&this.contexts.host.depth<8&&this.contexts.file===file&&this.contexts.events===events;
   const begin=type===4?this.startSideTraversal(resource,file,jump.nextOffset,label.offset,current):
    tower.owner.beginCrossingCamera(resource,this.crossingArguments(file,jump.nextOffset,label.offset),current);
   return this.waitForCommand(c,begin.then(()=>label.nextOffset));
  }
  const fields=new Uint16Array(type===5?60:30);
  for(let pc=jump.nextOffset;pc<label.offset;){
   const row=nativeScanLin(m.file,0x7039,pc,this.scan,label.offset);
   if(!row)break;
   const field=word(row.operands);
   if(field>=1&&field<fields.length)fields[field]=word(row.operands,2);
   pc=row.nextOffset;
  }
  const waveSlots=Math.max(0,Math.min(this.scan.work[20]||1,4)); // 093CE0 → A26D0(20).
  const marker=fields[1],actor=this.objectActor(eventId,Math.trunc(marker/100),marker%100);
  if(!(actor instanceof NativePoolActor))throw Error('Native 093CE0 tower POST_OBJ unavailable');
  const groupsAt=(start:number)=>{
   const groups:number[]=[];
   for(let i=start;i<start+10&&fields[i];i++)groups.push(fields[i]);
   return groups;
  };
  if(type===5){
   const events=this.contexts.events;
   const rectangles=this.contexts.callbacks.filter(rect=>rect.group===fields[4]);
   const config={breachFlag:fields[2],clearFlag:fields[3],guardianGroup:fields[10],waveSlots,rectangles,waveSets:[20,30,40,50].map(groupsAt)};
   return this.waitForCommand(c,tower.owner.beginSweep(slot.resource,config,actor,()=>this.contexts.host.depth<8&&this.contexts.events===events).then(()=>label.nextOffset));
  }
  const config:NativeTowerConfig={groups:[fields[2],fields[3]],clearFlag:fields[4],breachFlag:fields[5],guardianGroup:fields[10],waveGroups:groupsAt(20),waveSlots};
  tower.owner.begin(slot.resource,config,actor,tower.clock());
  return {yield:false,nextOffset:label.nextOffset};
 }
 private crossingArguments(file:LinFile,start:number,end:number){
  const args=new Uint16Array(4);
  for(let pc=start;pc<end;){
   const row=nativeScanLin(file,0x7039,pc,this.scan,end);
   if(!row)break;
   const key=word(row.operands);
   if(key<args.length)args[key]=word(row.operands,2);
   pc=row.nextOffset;
  }
  return args;
 }
 /** B1CA0/4 prepares the WCM, borrows its camera work, then disposes its actor. */
 private async startSideTraversal(resource:NativeEventDataResource,file:LinFile,start:number,end:number,current:()=>boolean){
  const owner=this.objectPlacement,tower=this.tower,groups:number[]=[];
  if(!owner?.takeWcmWork||!tower)throw Error('Native B1CA0 side-view WCM owner unavailable');
  for(let pc=start;pc<end;){
   const row=nativeScanLin(file,0x7039,pc,this.scan,end);
   if(!row)break;
   if(word(row.operands)===0)groups.push(word(row.operands,2));
   pc=row.nextOffset;
  }
  if(groups.length!==1)throw Error('Native B1CA0 expected one side-view WCM group');
  const placements=[...this.wcmRecords(resource,groups[0])];
  if(placements.length!==1)throw Error('Native B1CA0 expected one side-view WCM placement');
  await this.prepareWcmRecords(placements,current);
  if(!current())throw Error('Native B1CA0 side-view preparation cancelled');
  const actor=this.startWcmRecords(placements);
  if(!actor)throw Error('Native B1CA0 side-view WCM actor unavailable');
  const work=owner.takeWcmWork(actor);
  tower.owner.beginSideTraversal(resource,work);
 }
 execute(c:Parameters<LinHost['execute']>[0],m?:LinMachine){
  const selector=c.opcode===0x7030?word(c.operands):-1;
  if(this.pending){const p=this.pending;if(c.offset!==p.offset||c.opcode!==p.opcode)throw Error('Native context command changed while pending');if(p.failed)throw p.error??Error('Native context resource preparation failed');if(!p.ready)return {yield:true,nextOffset:c.offset};this.pending=undefined;if(c.opcode!==0x700b&&selector!==0xf&&selector!==0x14){const yieldAfter=c.opcode===0x7022||c.opcode===0x7028;return p.nextOffset===undefined?{yield:yieldAfter}:{yield:yieldAfter,nextOffset:p.nextOffset};}}
  if(c.opcode===0x7028&&c.operands[2]===4){
   if(!m||m.file!==this.contexts.file||!this.inlineEvent)throw Error('Native 09E860 inline EV owner unavailable');
   const resource=this.contexts.events.find(e=>e.id===word(c.operands))?.resource;
   if(!(resource instanceof NativeEventDataResource)||!resource.ready)throw Error('Native 09E860 inline EV slot is not ready');
   const start=this.inlineEvent.begin(resource,m);
   if(start)return this.waitForCommand(c,start.then(()=>c.offset));
   return this.inlineEvent.advanceParent()?{yield:true}:{yield:true,nextOffset:c.offset};
  }
  if(c.opcode===0x7028&&c.operands[2]===255){
   if(!m||m.file!==this.contexts.file)throw Error('Native AF910 LIN/context owner mismatch');
   const g=this.contexts.globals,events=this.contexts.events,inline=!!(g.scriptFlags&0x80000);
   if(inline&&!this.resumeInlineEvent)throw Error('Native 7028 inline event resume unavailable');
   const finish=()=>{
    if(this.contexts.host.depth>=8||this.contexts.events!==events)throw Error('Native AF910 event release cancelled by context change');
    if(inline)finishNativeInlineEvent(g,this.resumeInlineEvent!);
   };
   const release=this.contexts.releaseEvent(word(c.operands));
   if(release)return this.waitForCommand(c,release.then(finish));
   finish();
   return {yield:true};
  }
  if(c.opcode===0x7029){
   if(!m||m.file!==this.contexts.file)throw Error('Native 09EDB0 LIN/context owner mismatch');
   const mode=c.operands[2];
   // 09EF12–09EF33 only dereferences the resolved event for modes 0 and 1.
   if(mode>1)return {yield:false};
   const resource=this.contexts.eventForTimeControl(word(c.operands));
   if(!(resource instanceof NativeEventDataResource))throw Error('Native 09EDB0 event clock owner unavailable');
   controlNativeEventTime(resource.timeControl,mode);
   return {yield:false};
  }
  if(selector===0xf)return this.pointDrop(c,m);
  if(selector===0x14)return this.enemyGenerator(c,m);
  if(selector===0x1a)return this.towerChallenge(c,m);
  if(selector===0x25){
   if(!m)throw Error('Native B1000 gacha LIN owner unavailable');
   return this.waitForCommand(c,this.placeGacha(c,m.file));
  }
  if(selector===0x2b)return this.waitForCommand(c,this.placeHiddenKids(c));
  if(selector===0x1b){
   if(!m||!this.npcDefeated)throw Error('Native B2990 LIN or NPC controller owner unavailable');
   const {jump,label}=readLinArgumentBlock(m.file,c);
   return {yield:false,nextOffset:this.npcDefeated(word(c.operands,2))?jump.nextOffset:label.nextOffset};
  }
  if(selector===0x3f){
   if(!this.alternateChargeLock)throw Error('Native 058B00 player charge lock unavailable');
   this.alternateChargeLock(word(c.operands,2)!==0);
   return {yield:false};
  }
  if(selector===0xd||selector===0xe){
   const actors=this.directedEnemies;
   if(!actors)throw Error('Native 040190 directed controller owner unavailable');
   if(selector===0xe){
    actors.releaseDirectedController();
    return {yield:false};
   }
   if(!m)throw Error('Native 09F570/0D LIN owner unavailable');
   const jump=decodeLinInstructionAt(m.file,c.nextOffset);
   if(jump.opcode!==0x701b)throw Error('Native 09F570/0D requires a 701B label');
   const skip=m.labelOffset(word(jump.operands)),defeated=actors.directedControllerDefeated();
   return {yield:defeated,nextOffset:defeated?jump.nextOffset:skip};
  }
  if(c.opcode===0x702e)return this.waitForCommand(c,this.placePowerSwitches(c));
  if(c.opcode===0x702d||c.opcode===0x703e){
   if(this.contexts.globals.world.flags&0x100000)return this.waitForCommand(c,this.preloadActorUse(c));
   if(c.opcode===0x703e){
    const bind=this.shopActorUse;
    if(!bind)throw Error('Native045E00 shop actor use owner unavailable');
    return this.waitForCommand(c,this.placeActorUse(c,actor=>bind(actor,word(c.operands,6))));
   }
   const bind=this.actorDialogue;
   if(!bind||!m||m.file!==this.contexts.file)throw Error('Native045D00 actor dialogue owner unavailable');
   const {jump,label}=readLinArgumentBlock(m.file,c);
   const dialogue=this.contexts.captureActorDialogue(jump.nextOffset);
   return this.waitForCommand(c,this.placeActorUse(c,actor=>bind(actor,{
    ...dialogue,enter:()=>this.pending?null:dialogue.enter(),
   })).then(()=>label.nextOffset));
  }
  if(c.opcode===0x703d)return this.waitForCommand(c,this.placeDetectObject(c));
  if(selector===0x3a){if(!m)throw Error('Native B3360 LIN execution owner unavailable');return this.shotRules(c,m);}
  if(selector===0x38){
   // B3A10 visits record IDs 1–99 in order and advances the flag only
   // when 06C330 returns an actor from the live POST_OBJ task.
   const p=c.operands,event=word(p,2),group=word(p,4);
   let flag=word(p,6);
   for(let id=1;id<100;id++){
    const actor=this.objectActor(event,group,id);
    if(!actor)continue;
    if(!(actor instanceof NativePoolActor))throw Error('Native 048A40 POST_OBJ work unavailable');
    actor.workView.setInt32(0,flag++,true);
   }
   return {yield:false};
  }
  if((selector>=0&&selector<=3)||selector===8||selector===0xb||selector===0xc||selector===0x1c||selector===0x1d){
   if(!m)throw Error('Native AFE40 RECT00 script owner unavailable');
   const {jump,label}=readLinArgumentBlock(m.file,c),trigger=this.contexts.worldCallback;
   const event=trigger&&this.contexts.events.find(e=>e.id===trigger.eventId);
   if(!trigger||!event?.resource)return {yield:false,nextOffset:label.nextOffset};
   if(selector===3){
    const variant=word(c.operands,2);
    if(variant===0||variant===1){
     if(!this.rectCrossing)throw Error('Native AFE40 RECT00 crossing owner unavailable');
     this.rectCrossing(trigger.action,variant);
    }
    this.contexts.setTraversalCompletionFlag(word(c.operands,4));
    return {yield:false,nextOffset:label.nextOffset};
   }
   if(selector===0||selector===1||selector===2){
    if(!this.rectTraversal)throw Error('Native AFE40 RECT00 traversal owner unavailable');
    const p=c.operands,actor=this.objectActor(trigger.eventId,word(p,2),word(p,4));
    const entered=this.rectTraversal(selector,trigger.action,word(p,6),actor);
    return {yield:false,nextOffset:entered?jump.nextOffset:label.nextOffset};
   }
   if(!this.rectConfirm)throw Error('Native AFE40 RECT00 confirm owner unavailable');
   if(selector===8){
    if(!this.rectConfirm(trigger.action,1,false))return {yield:false,nextOffset:label.nextOffset};
    if(!this.passwordPanel)throw Error('Native B17D0 password UI owner unavailable');
    return this.passwordPanel.open(m,c,this.scan);
   }
   const prompt=selector===0xb?3:selector===0xc?7:selector===0x1c?8:word(c.operands,2)===1?6:1;
   return {yield:false,nextOffset:this.rectConfirm(trigger.action,prompt,selector===0xb)?jump.nextOffset:label.nextOffset};
  }
  if(selector===0x3d){
   if(!this.enemyScriptShock)throw Error('Native B01E0 enemy script shock owner unavailable');
   const p=c.operands,eventId=word(p,2),event=this.contexts.events.find(e=>e.id===eventId);
   if(!(event?.resource instanceof NativeEventDataResource)||(event.flags&255))throw Error('Native B01E0 POST_ENM resource unavailable');
   const placed=event.resource.runtime.placedEnemy(eventId,word(p,4),word(p,6));
   if(placed?.actor)this.enemyScriptShock(placed.actor,placed.record);
   return {yield:false};
  }
  if(selector===0x51){
   if(!this.enemySightDelay)throw Error('Native B0B00 sight delay owner unavailable');
   const p=c.operands,id=word(p,2),event=this.contexts.events.find(e=>e.id===id);
   if(!(event?.resource instanceof NativeEventDataResource)||(event.flags&255))throw Error('Native B0B00 POST_ENM resource unavailable');
   const placed=event.resource.runtime.placedEnemy(id,word(p,4),word(p,6));
   if(!placed?.actor)throw Error('Native B0B00 POST_ENM actor unavailable');
   this.enemySightDelay(placed.actor,placed.record);
   return {yield:false};
  }
  if(selector===0x3e){
   if(!m||!this.enemyCombatState)throw Error('Native B0030 LIN or enemy combat owner unavailable');
   const p=c.operands,eventId=word(p,2),event=this.contexts.events.find(e=>e.id===eventId);
   if(!(event?.resource instanceof NativeEventDataResource)||(event.flags&255))throw Error('Native B0030 POST_ENM resource unavailable');
   const {jump,label}=readLinArgumentBlock(m.file,c);
   const placed=event.resource.runtime.placedEnemy(eventId,word(p,4),word(p,6));
   const inCombat=placed?.actor&&this.enemyCombatState(placed.actor,placed.record);
   return {yield:false,nextOffset:inCombat?jump.nextOffset:label.nextOffset};
  }
  if(selector===0x10){
   if(!this.pointDrops)throw Error('Native 09F7BD point drop capacity owner unavailable');
   this.pointDrops.owner.configure(word(c.operands,2),word(c.operands,4));
   return {yield:false};
  }
  if(c.opcode===0x700b){
   if(!this.itemGrant)throw Error('Native 058DE0 item grant owner unavailable');
   if(!this.itemTable)return this.waitForCommand(c,this.prepareItems());
   this.itemGrant(this.itemTable.kind(c.operands[0]),c.operands[2]);
   return {yield:false};
  }
  if(c.opcode===0x702b){
   this.placeWcm(c.operands);
   return {yield:false};
  }
  if(c.opcode===0x702c){
   this.startTbxRecords(this.tbxSelection(c.operands));
   return {yield:false};
  }
  if(c.opcode===0x703c){
   if(word(c.operands,4)>0)this.stopParticle(c.operands);
   else this.placeParticles(c.operands);
   return {yield:false};
  }
  if(c.opcode===0x703f){
   const preparation=this.prepareTypedResource(c);
   return preparation?this.waitForCommand(c,preparation):{yield:false};
  }
  if(isNativeArchivePlacement(c.opcode)){
   const execution=this.placeArchive(c,c.opcode);
   return execution?this.waitForCommand(c,execution):{yield:false};
  }
  if(c.opcode===0x7045){
   const execution=this.placeStoryObject(c,m?.file??this.contexts.file);
   return execution?this.waitForCommand(c,execution):{yield:false};
  }
  if(c.opcode===0x701e){
   const owner=this.objectPlacement;
   if(!owner)throw Error('Native09E1F0 object motion owner unavailable');
   const p=c.operands,actor=this.objectActor(word(p),word(p,2),word(p,4));
   if(actor)owner.motion(actor,word(p,6));
   return {yield:false};
  }
  if(c.opcode===0x703b){
   const p=c.operands,actor=this.objectActor(word(p),word(p,2),word(p,4));
   if(!(actor instanceof NativePoolActor))throw Error('Native A0610 POST_OBJ actor missing or stale');
   actor.dword(60,word(p,6));
   return {yield:false};
  }
  if(c.opcode===0x703a){
   const p=c.operands,eventId=word(p);
   const event=this.contexts.events.find(e=>e.id===eventId);
   if(!(event?.resource instanceof NativeEventDataResource)||(event.flags&255))throw Error('Native A04D0 POST_ENM resource unavailable');
   const placed=event.resource.runtime.placedEnemy(eventId,word(p,2),word(p,4));
   if(placed?.actor){
    if(!this.enemyScriptSection)throw Error('Native 0410B0 enemy script section owner unavailable');
    this.enemyScriptSection(placed.actor,placed.record,word(p,6));
   }
   return {yield:false};
  }
  if(c.opcode===0x7040){
   const p=c.operands,eventId=word(p),event=this.contexts.events.find(e=>e.id===eventId);
   if(!(event?.resource instanceof NativeEventDataResource)||(event.flags&255))throw Error('Native A0C10 POST_ENM resource unavailable');
   const runtime=event.resource.runtime,source=runtime.placedEnemy(eventId,p[2],p[3]);
   if(source?.actor&&(!(source.actor instanceof NativePoolActor)||source.actor.eventPlacement===source.record)){
    if(!this.enemyScriptTarget)throw Error('Native0417B0 enemy target owner unavailable');
    const target=runtime.placedEnemy(eventId,p[4],p[5]);
    const actor=target?.actor;
    this.enemyScriptTarget(source.actor,actor&&(!(actor instanceof NativePoolActor)||actor.eventPlacement===target.record)?actor:null);
   }
   return {yield:false};
  }
  if(c.opcode===0x7042){
   const p=c.operands,actor=this.objectActor(word(p),p[2],p[3]);
   if(!(actor instanceof NativePoolActor)||!actor.model)throw Error('Native BC6D0 POST_OBJ model missing or stale');
   actor.setModelHidden(p[4]===0);
   return {yield:false};
  }
  if(c.opcode===0x7041){
   const p=c.operands,event=word(p),flag=word(p,6);
   const plate=this.objectActor(event,p[2],p[3]),gate=this.objectActor(event,p[4],p[5]),owner=this.objectPlacement;
   if(!plate||!gate||!owner?.pressureGate||flag>=this.scan.flags.length*32)throw Error('Native 0445E0 pressure plate/gate owner unavailable');
   owner.pressureGate(plate,gate,flag);
   return {yield:false};
  }
  if(c.opcode===0x704a){
   const p=c.operands,actor=this.objectActor(word(p),p[2],p[3]),flag=word(p,4);
   if(!actor||!this.flaggedPlacement||flag>=this.scan.flags.length*32)throw Error('Native A1D90 flagged object or save owner unavailable');
   this.flaggedPlacement(actor,flag);
   return {yield:false};
  }
  if(c.opcode===0x704b){
   const p=c.operands,eventId=word(p),index=p[4];
   if(!this.enemyCondition||index>=this.scan.work.length)throw Error('Native 0A1EE0 enemy condition or work owner unavailable');
   const resource=this.contexts.events.find(e=>e.id===eventId)?.resource;
   const placed=resource instanceof NativeEventDataResource?resource.runtime.placedEnemy(eventId,p[2],p[3]):undefined;
   if(!placed||(!placed.actor&&!placed.retired))throw Error('Native 0A1EE0 POST_ENM actor unavailable');
   this.scan.work[index]=placed.actor?this.enemyCondition(placed.actor,placed.record,p[5]!==0):0;
   return {yield:false};
  }
  if(c.opcode===0x704d){
   const p=c.operands,mode=p[4],actor=this.objectActor(word(p),p[2],p[3]);
   if(this.contexts.globals.world.flags&0x10000000)return {yield:true,nextOffset:c.offset};
   if(!(actor instanceof NativePoolActor)||!this.puzzleClear||(mode!==0&&mode!==1))
    throw Error('Native A2080 puzzle object, mode or task owner unavailable');
   this.puzzleClear(actor,mode);
   return {yield:true};
  }
  if(c.opcode===0x7031){
   const owner=this.objectPlacement,p=c.operands;
   if(!owner)throw Error('Native A0250 object lifecycle owner unavailable');
   const actor=this.objectActor(word(p),word(p,2),word(p,4));
   if(!actor)throw Error('Native A0250 object missing or stale');
   if(actor.flags8&0x400){
    if(!(actor instanceof NativePoolActor))throw Error('Native A0250 object emitter release owner unavailable');
    actor.stopPlacementEffect();
   }
   owner.release(actor);
   return {yield:true};
  }
  if(c.opcode===0x7030&&word(c.operands)===0x2c){
   if(!m)throw Error('Native B2A80 LIN owner unavailable');
   return this.objectMotionSequence(c,m);
  }
  if(c.opcode===0x7026&&!this.playerOwner)throw Error('Native A7AF0 normal player allocation/placement owner unavailable');if(![0x701d,0x7022,0x7026,0x7027].includes(c.opcode))return undefined;
  const eventId=c.operands[0]*256+c.operands[1];
  const execution=c.opcode===0x701d?this.placeObjects(eventId,c.operands[2]*256+c.operands[3]):c.opcode===0x7022?this.loadEvent(eventId,true):c.opcode===0x7026?this.playerOwner!.execute([eventId,c.operands[2]*256+c.operands[3],c.operands[4]*256+c.operands[5]]):this.characters(eventId,c.operands[2]);
  return this.waitForCommand(c,execution);
 }
 readonly prepassHandlers=new Map<number,(c:LinInstruction)=>Promise<void>|void>([[0x7022,c=>this.event(c.operands[0]*256+c.operands[1])],[0x7027,c=>this.characters(c.operands[0]*256+c.operands[1],c.operands[2])],[0x701d,c=>this.placeObjects(c.operands[0]*256+c.operands[1],c.operands[2]*256+c.operands[3])],[0x702b,c=>this.preloadWcm(c)],[0x702c,c=>this.prepareTbxRecords(this.tbxSelection(c.operands))],[0x702e,c=>this.placePowerSwitches(c)],[0x703c,c=>this.preloadParticles(c)],[0x703d,c=>this.placeDetectObject(c)],[0x702d,c=>this.preloadActorUse(c)],[0x703e,c=>this.preloadActorUse(c)],[0x703f,c=>this.prepareTypedResource(c)],[0x7045,async c=>{await this.placeStoryObject(c,this.contexts.file);}],...[0x7046,0x7047,0x7048,0x7049].map((opcode):[number,(c:LinInstruction)=>Promise<void>|void]=>[opcode,async c=>{
  if(!isNativeArchivePlacement(c.opcode))throw Error('Native archive prepass command mismatch');
  await this.placeArchive(c,c.opcode);
 }])]);
}


