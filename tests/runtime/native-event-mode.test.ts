import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {parseUtf} from '../../src/assets/utf.ts';
import {prepareEventArtifact,readPreparedEvent} from '../../src/runtime/prepared-event.ts';
import {NativeContextCommands} from '../../src/runtime/native-context-commands.ts';
import {decodeLinInstructionAt,prepareLinArtifact,readLinArgumentBlock,readPreparedLin,type LinSource} from '../../src/formats/lin.ts';
import {NativeKotodamaReset,NativeSkillValues} from '../../src/runtime/native-game-state.ts';
import {nativeMaximumBattery,nativeMaximumHealth} from '../../src/runtime/native-health-hud.ts';
import {NativeActorPool} from '../../src/runtime/native-actor-pool.ts';
import {NativeActorPlacement,bindNativeArchiveObject,bindNativeDetectObject,bindNativeFlaggedObject,bindNativeStoryObject,bindNativePressureGate,nativeRectConfirm} from '../../src/runtime/native-actor-placement.ts';
import {applyNativeActorSurface} from '../../src/runtime/native-player-post-motion.ts';
import {writeNativeScriptFlag} from '../../src/runtime/native-script-globals.ts';
import {NativeCharacterPreloader,NativeCharacterResources} from '../../src/runtime/native-character-preload.ts';
import {decodeNativePlacedCharacter,nativeEnemyShockTiming,nativePlacedEnemyCue,NativePlacedEnemies,tagNativePlacedActor,NATIVE_ENEMY_NOTICE_MODEL} from '../../src/runtime/native-character-spawn.ts';
import {NativeBoss2Combat,NATIVE_BOSS2_BOOSTER_MODEL,NATIVE_BOSS2_BOOSTER_EFFECT,NATIVE_BOSS2_BOOSTER_CUES,NATIVE_BOSS2_RESCUE_CUE,NATIVE_BOSS2_RESCUE_EFFECT} from '../../src/runtime/native-boss2-combat.ts';
import {applyNativeBigBangWeakPoint,nativeBigBangTuning,NativeBigBangImpact} from '../../src/runtime/native-big-bang-combat.ts';
import {NativeBigBangEnding,NATIVE_BIG_BANG_END_LIN} from '../../src/runtime/native-big-bang-ending.ts';
import {NativeScreenDistortion} from '../../src/runtime/native-screen-effects.ts';
import {Renderer3D} from '../../src/runtime/renderer3d.ts';
import {CharacterObject,nativeModelDrawBucket,prepareNativeModelMaterial} from '../../src/runtime/character-object.ts';
import {World3D,type ModelInstance3D} from '../../src/runtime/world3d.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';
import {NativeEnemyGenerators} from '../../src/runtime/native-enemy-generators.ts';
import {NativePlayerCreation} from '../../src/runtime/native-player-creation.ts';
import {NativePlayerCommand,NativeSavePositions} from '../../src/runtime/native-player-command.ts';
import {NativeSaveSlots,type NativeSaveRecord} from '../../src/runtime/native-save-slots.ts';
import {NativePlayerChasers} from '../../src/runtime/native-player-chasers.ts';
import {NativePlayerAiming,publishNativeShotRanges} from '../../src/runtime/native-player-aiming.ts';
import {NativeHiddenKids} from '../../src/runtime/native-hidden-kids.ts';
import {NativePlayerShots} from '../../src/runtime/native-player-shots.ts';
import {NATIVE_BOSS_MINE_EFFECT,NATIVE_BOSS_MINE_CUES,NATIVE_BOSS_MISSILE_CUES,NATIVE_BOSS_MISSILE_DROPS,
 NATIVE_BOSS_MISSILE_BLAST_EFFECT,NATIVE_BOSS_MISSILE_LAUNCH_CUE,NATIVE_BOSS_MISSILE_RIGHT_AUX_CUE,NATIVE_BOSS_SHELL_LAUNCH_CUES} from '../../src/runtime/native-enemy-grenades.ts';
import {bindNativePlayerMotionBanks,requestNativeActorMotion,requestNativePlayerMotion} from '../../src/runtime/native-player-motion-request.ts';
import {refreshNativeActorBounds} from '../../src/runtime/native-actor-bounds.ts';
import {NativeModelMotion} from '../../src/runtime/native-model-motion.ts';
import {NativeModelPose} from '../../src/runtime/native-model-pose.ts';
import {NATIVE_PLAYER_HIT_EFFECT,NativePlayerUpdate} from '../../src/runtime/native-player-update.ts';
import {NativePlayerFormChange,NativePlayerAura,NATIVE_FORM_EFFECT,NATIVE_FORM_MOVIES} from '../../src/runtime/native-player-form-change.ts';
import {NativePlayerScissors,NATIVE_CHARGED_SCISSOR_EFFECT,NATIVE_SCISSOR_CHARGE_AURAS,NATIVE_SCISSOR_EFFECT,NATIVE_SCISSOR_MODELS} from '../../src/runtime/native-player-scissors.ts';
import {NativePlayerFinisher} from '../../src/runtime/native-player-finisher.ts';
import type {NativeFinisherPlan} from '../../src/runtime/native-finisher-selection.ts';
import {NativeFinisherCutscene} from '../../src/runtime/native-finisher-cutscene.ts';
import {NativeFinisherModels} from '../../src/runtime/native-finisher-models.ts';
import {NativeFinisherPresentation,NativeFinisherTable,NATIVE_FINISHER_TABLE} from '../../src/runtime/native-finisher-presentation.ts';
import {enterNativeFinisherWorld} from '../../src/runtime/native-finisher-world.ts';
import {NativeWorldLoop,type NativeWorldClock} from '../../src/runtime/native-world-loop.ts';
import {NativeGameUi,initializeNativeUiStaticState} from '../../src/runtime/native-ui-boot.ts';
import {NativeFlashTable} from '../../src/runtime/native-flash-table.ts';
import {NativeActorLifecycle} from '../../src/runtime/native-scene-lifecycle.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativeCameraInput,nativeCameraStick} from '../../src/runtime/native-camera-input.ts';
import {decodeNativeCameraParameters,nativeCameraMatrices,nativeCameraParameterIndex} from '../../src/runtime/native-camera.ts';
import {initializeNativeCameraStaticState,NativePlayerCamera} from '../../src/runtime/native-player-camera.ts';
import {NativeMapPublisher,decodeNativeMapMetadata} from '../../src/runtime/native-map-publish.ts';
import {NativeMapTable,nativeEventMapName} from '../../src/runtime/native-map-table.ts';
import {decodeBnmMap} from '../../src/runtime/bnm-map.ts';
import type {NativeWorldActor,WorldPoint} from '../../src/runtime/native-world-state.ts';
import {NativeBpeRuntime} from '../../src/runtime/native-bpe-runtime.ts';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import {NativeAiSelection} from '../../src/runtime/ai-selection.ts';
import {nativeEnemyMotionClip} from '../../src/runtime/native-ai-sequence.ts';
import {nativeAiTargetVisible,nativeEnemyHitProfile,nativeRampageChargeReachable,type NativeAiQueueState} from '../../src/runtime/native-enemy-ai.ts';
import {NativeWorldPickups,nativeEnemyDropGroups,nativeEnemyDropDependencies,nativePickupAssetsReady,prepareNativePickup,rollNativeEnemyDrops} from '../../src/runtime/native-world-pickups.ts';
import {NativePointDrops} from '../../src/runtime/native-point-drops.ts';
import {NativeBodySolver,nativePhysicsBootConfiguration} from '../../src/runtime/native-body-solver.ts';
import {NativeBodyFloorProbe} from '../../src/runtime/native-body-floor.ts';
import {releaseNativePlayActors,resetNativeParticlePools} from '../../src/runtime/native-scene-lifecycle.ts';
import {decodeBtx,unwrapTexture} from '../../src/formats/btx.ts';
import {mscriptEvent} from '../fixtures/event.ts';
import {NativeEventDataResource} from '../../src/runtime/native-event-resource.ts';
import {NativeEventScriptRegistry} from '../../src/runtime/native-event-tasks.ts';
import {NATIVE_TRANSITION_SOUND,NativeEventSoundTable,endNativeEventSound,nativeEventSoundMix,sampleNativeEventSound,type EventSoundRequest} from '../../src/runtime/native-event-sound.ts';
import {NativeEventFile,NativeItemTable,NativeLocalizedTextTable,NativeSceneTables} from '../../src/runtime/scene-data.ts';
import {NativeBitmapFont,NativeFontRules,NativePickupNotice,NATIVE_PICKUP_NOTICE_FILES,layoutNativeDialogue} from '../../src/runtime/dialogue-window.ts';
import {EventScriptSession} from '../../src/runtime/event-script-session.ts';
import {NativeDialogueHistory} from '../../src/runtime/native-dialogue-history.ts';
import {finishNativeEventScripts} from '../../src/runtime/native-event-exit.ts';
import {NativeEventRuntimeMode} from '../../src/runtime/native-event-runtime-mode.ts';
import {NativeEventPlayback} from '../../src/runtime/native-event-playback.ts';
import {NativeEventTimeline} from '../../src/runtime/event-timeline.ts';
import {endNativeEventModel,sampleNativeEventModel} from '../../src/runtime/native-event-model.ts';
import {NativeInlineEvent} from '../../src/runtime/native-inline-event.ts';
import {NativeTowerChallenge,nativeTowerSweepPath} from '../../src/runtime/native-tower-challenge.ts';
import {attachNativeTargetArms} from '../../src/runtime/native-target-challenge.ts';
import {NativeModeCleanup,executeNativeLinTeardown} from '../../src/runtime/native-mode-cleanup.ts';
import {NativeGameOver} from '../../src/runtime/native-game-over.ts';
import {NativeDeathCinematic} from '../../src/runtime/native-death-cinematic.ts';
import {NativeDeathRescue} from '../../src/runtime/native-death-rescue.ts';
import {NativeShop,type NativeShopInput} from '../../src/runtime/native-shop.ts';
import {bindNativeActorDialogue,bindNativeShopActorUse,NATIVE_ACTOR_USE_INDICATOR} from '../../src/runtime/actor-use.ts';
import {advanceFade,readFadePalette,startFadeFromColor,startFadeToColor} from '../../src/runtime/fade.ts';
import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES,NativePlayerStateEntry} from '../../src/runtime/native-player-state.ts';
import {NativePlayerStateExit} from '../../src/runtime/native-player-state-exit.ts';
import {prepareNativePlayerPrepass} from '../../src/runtime/native-player-prepass.ts';
import {continueNativePlayerState} from '../../src/runtime/native-player-state-continuation.ts';
import {NativeLinPictures} from '../../src/runtime/native-lin-picture.ts';
import {NativePortraits} from '../../src/runtime/native-portrait.ts';
import {NativeUiResources,nativeUiResourcePath} from '../../src/runtime/native-ui-resource.ts';
import {NativeSkillReward,nativeSkillRewardAssets} from '../../src/runtime/native-skill-reward.ts';
import {NativePasswordPanel,NATIVE_PASSWORD_LAYOUT,nativePasswordTexture} from '../../src/runtime/native-password-panel.ts';
import {NativeArchiveReader,nativeArchiveReaderFiles,readNativeArchiveEntry,readNativeArchiveIllustration} from '../../src/runtime/native-archive-reader.ts';
import {NativeLinFlash,NativeLinFlashTable} from '../../src/runtime/native-lin-flash.ts';
import {NativeFadeHost} from '../../src/runtime/native-fade-host.ts';
import {setImmediate as flushIo} from 'node:timers/promises';
import {decodeNativeUiTexture,nativeDialogueSpeakerStyle} from '../../src/runtime/dialogue-window.ts';
import {createNativePlayerFixture} from '../fixtures/native-player.ts';
import {DialogueHost} from '../../src/runtime/dialogue-host.ts';
import {GameplayHost,NativeBgmVolume} from '../../src/runtime/gameplay-host.ts';
import {resolveNativeBgm,resolveNativeVoice} from '../../src/server/sound-cues.ts';
import test from 'node:test';import assert from 'node:assert/strict';
import {NativeModeQueue,type NativeModeBindings} from '../../src/runtime/native-mode-queue.ts';
import {NativeEventModeCommand} from '../../src/runtime/native-event-mode.ts';
import {advanceNativeMovieStop,beginNativeMovie,endNativeMovie,executeNativeMovieStop,nativeMovieBackdrop,nativeMoviePresentation,nativeMovieVolume,steamMovieSource} from '../../src/runtime/native-movie.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES,initializeNativeScriptStorage} from '../../src/runtime/native-runtime-storage.ts';
import {NativeScriptContexts} from '../../src/runtime/native-script-context.ts';import {ScriptTransitionHost,ScriptSession} from '../../src/runtime/script-host.ts';
import {NativePoolActor,NativeActorModel,type NativeActorBody} from '../../src/runtime/native-actor-pool.ts';import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';import {LinMachine} from '../../src/runtime/lin-machine.ts';import {syntheticLin,command as op} from '../fixtures/lin.ts';

/** Queue callback probes below are fixtures, NOT implementations of subsystems. */
function fixture(mode=1,deltaFlags=0x800000,overrides:Partial<NativeModeBindings>={},load?:(name:string)=>Promise<LinSource>){
 const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));initializeNativeScriptStorage(b.scriptGlobals);b.modeState.mode=1;b.modeState.submode=0;b.world.flags=deltaFlags;
 const h=new ScriptTransitionHost({globals:b.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(0),records:new Uint8Array(0)})) as never}),g=h.bindGlobals({...b,gameFlags:b.game.gameFlags});
 const file=decodeLin(syntheticLin([...op(0x7028,0,64,mode),...op(0x7025)]));h.commit([40,7,3],file);const contexts=new NativeScriptContexts(h,g,load??(async()=>file.data));contexts.attachCurrent(file);const calls:(number|string)[]=[],actors:NativePoolActor[]=[],bindings:NativeModeBindings={call:(address,...args)=>{calls.push([address,...args].join(':'));},callback:(mode,sub)=>{calls.push('select:'+mode+','+sub);return phase=>{calls.push('new:'+phase);};},backgroundBusy:()=>false,fadeBusy:()=>false,soundOwnerPresent:()=>false,screenEffectActive:()=>false,retainedPlayerPresent:()=>false,releaseActors:()=>{calls.push('releaseActors');},releaseTemporarySound:()=>{calls.push('releaseSound');},restorePlayer:()=>{calls.push('restorePlayer');},drainMapJobs:()=>true,...overrides};
 const queue=new NativeModeQueue(b.memory,b.modeState,g,phase=>{calls.push('old:'+phase);},true,bindings),palette=new Uint32Array(256);palette[0]=0x123456;const command=new NativeEventModeCommand(contexts,queue,b.memory,()=>actors,b.fade,palette,()=>{calls.push('savedDialogue');}),vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:command});
 return {b,g,h,contexts,queue,command,vm,calls,actors,v:new DataView(b.memory.buffer),at:(a:number)=>a-0x760750};
}

test('Steam EVENT594 advances an empty EVTMDL track alongside an allocated model',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(asset=>asset.path));
  const [raw,preview,maps,events,characters,pchr,ptcl]=await Promise.all([
   'data/_evt/e17_010_000.ev8','data/_evt/prev00.ev8',...['maps','event','character','pchr','ptcl'].map(n=>'data/_dat/'+n+'64.bnd'),
  ].map(read));
  const tables=new NativeSceneTables(maps,events,characters,pchr);
  assert.equal(tables.event(594).file,'e17_010_000.ev8');
  const previewRow=new NativeEventFile(preview).animationTracks().find(rows=>rows[0]?.chunk===4)![0];
  assert.equal(previewRow.type,'OBJTYP_EVTMDL');
  assert.equal(tables.modelIdFromEventRecord(previewRow.data),0);
  const collision=new NativeMapCollision(await read('data/_map/'+tables.map(139).file),1000);
  const {b,contexts}=fixture();
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(pchr,ptcl,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const preloader=new NativeCharacterPreloader(characters,resources,state);
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
  {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
  const common={placement:new NativeActorPlacement(()=>collision,()=>0,()=>0),motion:new NativeModelMotion(),
   owns:(a:NativePoolActor)=>pool.lifecycle.owns(a),release:(a:NativePoolActor)=>pool.lifecycle.release(a)};
  const clock={integerDelta:32,floatingDelta:32};
  const never=()=>assert.fail('The focused model timeline dispatched an unrelated track');
  for(const source of [raw,prepareEventArtifact(raw)]){
   const resource=new NativeEventDataResource(594,1,source,null,new NativeEventScriptRegistry());
   const allocated:NativePoolActor[]=[],loads:number[]=[];
   const eventModels={...common,preload:(id:number)=>{loads.push(id);return resources.ensureEventModel(id);},
    allocate:(id:number)=>{const actor=pool.allocate(id);if(actor)allocated.push(actor);return actor;}};
   const playback=new NativeEventPlayback(b.memory,contexts,tables,b.game,{eventCamera:b.eventCamera,eventModels,eventCharacters:{...common,
    preloadCharacter:id=>preloader.prepare(id),preloadMotionSet:id=>preloader.prepareMotionSet(id),createCharacter:never,bindMotionSet:never}});
   try{
    await resource.prepare();
    await playback.prepare(resource,()=>resource.ready,false);
    const tasks=resource.runtime.tasks,empty=tasks[6],named=tasks[7],emptyMemory=new DataView(empty.memory.buffer);
    const namedId=tables.modelIdFromEventRecord(named.records[0]);
    assert.equal(empty.type,24);assert.equal(named.type,24);assert.ok(namedId>0);
    assert.equal(emptyMemory.getInt32(104,true),-1);
    assert.ok(loads.includes(namedId));assert.ok(loads.every(id=>id>0));
    const ended:number[]=[];
    const timeline=new NativeEventTimeline(resource.file,{staticChunks:new Set(tasks.filter(t=>t!==empty&&t!==named).map(t=>t.chunk)),
     dialogueBusy:()=>false,script:never,
     animation:(row,sample)=>sampleNativeEventModel(tasks[row.chunk],tasks,sample,row.chunk===6?undefined:eventModels,clock),
     animationEnd:row=>{endNativeEventModel(tasks[row.chunk]);ended.push(row.chunk);}});
    timeline.start(32,0);timeline.update(32,1);
    assert.strictEqual(empty.current,empty.records[0]);assert.ok(emptyMemory.getInt32(156,true)>32);
    assert.equal(empty.modelActor,undefined);assert.equal(allocated.length,1);assert.strictEqual(named.modelActor?.actor,allocated[0]);
    for(let frame=2;frame<65;frame++)timeline.update(32,frame);
    assert.deepEqual(ended,[6,7]);assert.equal(timeline.activeCount,0);
    assert.deepEqual(allocated,[named.modelActor?.actor]);
   }finally{await resource.dispose();}
   assert.ok(allocated.every(actor=>!pool.lifecycle.owns(actor)));
  }
 }finally{await reader.close();}
});

test('Steam EVENT649 restores a published POST_PTC handle after cancelling a new placement',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [events,ptcl]=await Promise.all(['event','ptcl'].map(n=>read('data/_dat/'+n+'64.bnd')));
  const tables=new NativeSceneTables(events,events,events,events),authored=tables.event(649);
  const raw=await read('data/_evt/'+authored.file);
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(ptcl,ptcl,state,read,async path=>decodeBtx(await read(path),path),async()=>true,()=>{});
  const {b,g,contexts}=fixture();
  const never=()=>assert.fail('POST_PTC regression entered an unrelated subsystem');
  try{
   for(const source of [raw,prepareEventArtifact(raw)]){
    const resource=new NativeEventDataResource(authored.id,authored.flags,source,null,new NativeEventScriptRegistry());
    const runtime=new NativeBpeRuntime(NativeRandom.seeded(2));
    const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},read,{create:never,tag:never},null);
    commands.bindParticleResources(resources);
    commands.bindParticleWorld({runtime,collision:never});
    try{
     await resource.prepare();
     const task=resource.runtime.tasks.find(t=>t.type===39)!;
     assert.ok(task);
     const placement=resource.placements.find(row=>row.type==='particle'&&row.data===task.records[0]);
     // The display name must not affect PTCL preparation or emission.
     assert.ok(placement);
     placement.name='';
     for(const other of resource.runtime.tasks)if(other!==task)other.active=false;
     const handles=task.particleEmitters!;
     assert.equal(handles.length,1);
     await commands.prepareEventPlacements(resource,task,()=>resource.ready);
     await commands.startEventPlacements(resource);
     const first=handles[0]!;
     runtime.advanceEmitters(32);runtime.advanceParticles(32,1);
     assert.equal(runtime.pools.particleCount,1);
     assert.throws(()=>commands.startEventPlacements(resource,()=>runtime.pools.emitterCount<2),/placement cancelled/);
     assert.strictEqual(handles[0],first);
     assert.equal(runtime.pools.emitterCount,1);

     const authoredName=placement.data.slice(2560,2592);
     placement.data.fill(0,2560,2592);placement.data[2560]=0x81;
     try{
      const undoMissing=await commands.startEventPlacements(resource);
      assert.equal(handles[0],null);
      assert.equal(runtime.pools.emitterCount,1);
      undoMissing();
      assert.strictEqual(handles[0],first);
     }finally{placement.data.set(authoredName,2560);}
     task.active=false;
     try{
      await commands.prepareEventPlacements(resource,task,()=>resource.ready);
      await commands.startEventPlacements(resource);
      assert.strictEqual(handles[0],first);
      assert.equal(runtime.pools.emitterCount,1);
     }finally{task.active=true;}

     const effect=resources.effects.get(45)!;
     const fillers=Array.from({length:255},()=>runtime.start(effect,[0,0,0])!);
     assert.ok(fillers.every(Boolean));
     const undo=await commands.startEventPlacements(resource);
     assert.equal(handles[0],null);
     undo();
     assert.strictEqual(handles[0],first);
     for(const handle of fillers)handle.cancelBeforeUpdate();
     assert.equal(runtime.pools.emitterCount,1);
     assert.equal(first.alive(),true);
     runtime.retire(effect);
     assert.equal(runtime.pools.emitterCount,0);
     assert.equal(runtime.pools.particleCount,0);
    }finally{await resource.dispose();}
   }
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam movie LIN 7005 modes share saved voice, task and phase 5 state',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [early,late,params]=await Promise.all(['data/_scr/ha/e00_001_000.lin','data/_scr/ha/e84_103_005.lin','data/_dat/params64.bnd'].map(path=>reader.bytes(path)));
  const japanese=steamMovieSource(1),english=steamMovieSource(1,'en');
  assert.equal(japanese.path,english.path);
  const movie=await reader.bytes(japanese.path);
  assert.equal(movie.toString('ascii',0,4),'CRID');
  const table=parseUtf(movie.subarray(0,8+movie.readUInt32BE(4)),32,{stringEncoding:'shift_jis'});
  const tracks=table.rows.filter(row=>row.stmid===0x40534641);
  assert.deepEqual(tracks.map(row=>row.chno),[0,1]);
  assert.equal(tracks[japanese.audioTrack]!.filename,'3D_movie_001_0809.wav');
  assert.equal(tracks[english.audioTrack]!.filename,'US3D_movie_001_20150603.wav');
  for(const [source,expected] of [[early,[[33,0,0],[60,1,1]]],[late,[[21,514,11],[36,515,10],[51,0,2]]]] as const){
   for(const file of [decodeLin(source),readPreparedLin(prepareLinArtifact(source))]){
    const {b,g,v,at}=fixture(1,0x800000);
    const startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
    const machine=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:{execute:c=>executeNativeMovieStop(c,startup)}});
    for(const [pc,id,mode] of expected){
     machine.enterBorrowed(pc);
     if(mode===2)g.scriptFlags|=0x200;
     const event=machine.step();
     if(mode===2){
      assert.equal(event.kind,'continue');
      assert.equal(machine.pc,decodeLinInstructionAt(file,pc).nextOffset);
      assert.equal(nativeMovieBackdrop(startup),false);
      for(let remaining=5;remaining>=0;remaining--){
       assert.equal(startup.readByte(0x760754),remaining);
       assert.equal(!!(g.scriptFlags&0x400),remaining>0);
       advanceNativeMovieStop(startup);
      }
      assert.equal(startup.readByte(0x760754),0);
      continue;
     }
     assert.deepEqual(event,{kind:'movie',offset:pc,movieId:id,mode});
     assert.deepEqual(machine.step(),event);
     assert.equal(nativeMovieVolume(params,id),id===515?80:47);
     assert.deepEqual(nativeMoviePresentation(mode,false),{skippable:mode<10,backdrop:mode%10!==0});
     assert.equal(nativeMoviePresentation(mode,true).skippable,false);
     g.scriptFlags=0x20000|0x100000;
     v.setInt32(at(0x767290),1,true);v.setInt8(at(0x767e30+1032),6);
     v.setInt32(at(0x7b975c),9,true);v.setInt32(at(0x767298),10,true);
     startup.byte(0x3173d0,1);startup.byte(0x2e27f0,1);
     let voiceStops=0;
     beginNativeMovie(startup,g,mode,()=>voiceStops++);
     assert.equal(voiceStops,1);assert.equal(v.getInt32(at(0x7b975c),true),0);assert.equal(v.getInt32(at(0x767298),true),0);
     assert.equal(g.scriptFlags,0x100100|(mode>=10?0x80:0)|(mode%10?0x200:0));
     assert.equal(startup.readByte(0x3173d0),0);assert.equal(startup.readByte(0x2e27f0),0);
     assert.equal(startup.readDword(0x76a414),3840);assert.equal(b.world.flags,0x800010);assert.equal(nativeMovieBackdrop(startup),false);
     assert.throws(()=>machine.completeMovie(pc+1),/No matching movie/);
     machine.completeMovie(pc);endNativeMovie(startup,g);
     assert.equal(machine.pc,decodeLinInstructionAt(file,pc).nextOffset);
     assert.equal(startup.readByte(0x3173d0),1);assert.equal(startup.readByte(0x2e27f0),1);
     assert.equal(b.world.flags,0x800000);assert.equal(nativeMovieBackdrop(startup),mode%10!==0);
    }
   }
  }
 }finally{await reader.close();}
});

test('Steam 7028/255 destroys the local EV slot once and resumes the shared world',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=await reader.bytes('data/_dat/event64.bnd');
  const tables=new NativeSceneTables(table,table,table,table);
  for(const [section,ends] of [[0,[2598,3209]],[1,[2070,2701]],[2,[1932,2283]]] as const){
   const source=await reader.bytes(`data/_scr/ha/e77_00${section}_004.lin`);
   for(const [i,pc] of ends.entries()){
    const file=i?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
    const command=decodeLinInstructionAt(file,pc),[hi,lo,mode]=command.operands,id=hi*256+lo;
    assert.equal(command.opcode,0x7028);assert.equal(mode,255);
    const raw=await reader.bytes('data/_evt/'+tables.event(id).file),artifact=i?prepareEventArtifact(raw):raw;
    const {b,g,h,contexts,queue}=fixture(1,0x100000);
    await contexts.pop(0);h.commit([77,section,4],file);contexts.attachCurrent(file);
    const host=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
     async()=>artifact,{create:()=>assert.fail('7028/255 must not spawn actors'),tag:()=>{}},null);
    await host.event(id);
    const event=contexts.events[0].resource as NativeEventDataResource;
    const task=event.runtime.tasks[0];assert.ok(event.ready&&task?.active);
    const vm=new LinMachine(file,{host,stateOwnership:'shared',work:b.game.work,flags:b.game.flags,nativeGlobals:g});
    if(i)contexts.borrow(pc);
    let resume=0,releases=0;
    host.bindInlineEventResume(()=>{
     assert.equal(event.ready,false);assert.equal(task.active,false);
     assert.equal(contexts.events[0].id,0);assert.equal(contexts.eventsAt(7)[0].id,0);
     assert.equal(g.scriptFlags&0x80000,0);assert.ok(b.world.flags&0x10);
     resume++;
    });
    event.attachConsumer(()=>{releases++;});
    g.scriptFlags=0x80000|0x800; b.world.flags=0x210;
    vm.enterBorrowed(pc);
    assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,pc);
    await host.settled();
    assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,command.nextOffset);
    assert.equal(resume,1);assert.equal(releases,1);
    assert.equal(g.scriptFlags,0x800);assert.equal(b.world.flags,0x200);assert.equal(queue.pending,false);
    assert.equal(host.execute(command,vm)?.yield,true);assert.equal(resume,1);
    while(h.depth<8)await contexts.pop(0);
    assert.equal(releases,1);
   }
  }
 }finally{await reader.close();}
});

test('AF910 and LIN pop join an in-flight EV release without disposing twice',async()=>{
 const {contexts}=fixture(1,0x100000);
 let finish!:()=>void,releases=0;
 const hold=new Promise<void>(resolve=>{finish=resolve;});
 await contexts.loadEvent(1,async()=>({flags:0,prepare:async()=>{},dispose:()=>{releases++;return hold;}}));
 const release=contexts.releaseEvent(1);
 assert.ok(release);assert.equal(contexts.releaseEvent(1),release);
 await assert.rejects(contexts.loadEvent(1,async()=>assert.fail('EV is still closing')),/release is still pending/);
 let popped=false;
 const pop=contexts.pop(0).then(()=>{popped=true;});
 await flushIo();assert.equal(releases,1);assert.equal(popped,false);
 finish();await Promise.all([release,pop]);assert.equal(releases,1);
});

test('Steam EV consumer failure finishes concurrent context release and clears the remaining resources',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const raw=await reader.bytes('data/_evt/mp00_fr00_00_r0.ev8');
  const {contexts,h}=fixture(1,0x100000);
  const first=new NativeEventDataResource(1,0,raw),second=new NativeEventDataResource(2,0,prepareEventArtifact(raw));
  await contexts.loadEvent(1,async()=>first);
  await contexts.loadEvent(2,async()=>second);
  const task=first.runtime.tasks.find(task=>task.type===31)!;
  const fail=Error('Injected EV consumer failure'),order:number[]=[];
  let finish!:()=>void;
  const waiting=new Promise<void>(resolve=>{finish=resolve;});
  first.attachConsumer(async()=>{order.push(1);await waiting;throw fail;});
  first.attachConsumer(()=>{assert.ok(task.rectangles);order.push(2);});
  second.attachConsumer(()=>{order.push(3);});
  const release=contexts.releaseEvent(1)!;
  const pop=contexts.pop(0);
  const faults=Promise.all([assert.rejects(release,error=>error===fail),assert.rejects(pop,error=>error===fail)]);
  await flushIo();
  const closing=first.dispose();
  assert.equal(first.dispose(),closing);
  assert.equal(first.ready,false);assert.equal(second.ready,true);
  assert.throws(()=>first.attachConsumer(()=>assert.fail('closed resource accepted owner')),/consumer lifetime/);
  await assert.rejects(first.prepare(),/closing or disposed/);
  assert.deepEqual(order,[1]);
  finish();await faults;
  assert.deepEqual(order,[1,2,3]);assert.equal(task.active,false);assert.equal(task.rectangles,undefined);
  assert.equal(h.depth,8);assert.equal(second.ready,false);assert.throws(()=>first.file,/has been released/);
 }finally{await reader.close();}
});

test('A8180 cancellation releases a borrowed load and makes its owned slot reusable',async()=>{
 const {b,contexts}=fixture(1,0);
 const pc=contexts.pc;
 contexts.borrow(pc);
 let finish!:()=>void,releases=0;
 const preparing=new Promise<void>(resolve=>{finish=resolve;});
 const load=contexts.loadEvent(7,async()=>({flags:0,prepare:()=>preparing,dispose:()=>{releases++;}}),undefined,true);
 await flushIo();assert.equal(contexts.eventsAt(7)[0].id,7);
 await contexts.pop(0);
 finish();await assert.rejects(load,/cancelled by context change/);
 assert.equal(b.world.flags&0x100000,0);assert.equal(contexts.events[0].id,0);assert.equal(releases,1);
 const event=await contexts.loadEvent(7,async()=>({flags:0,prepare:async()=>{},dispose:()=>{releases++;}}),undefined,true);
 assert.equal(event.flags,0);
 await contexts.pop(0);assert.equal(releases,2);
});

test('a borrowed 7022 cancelled before open does not leave a failed slot in the parent',async()=>{
 const {b,contexts}=fixture(1,0);
 contexts.borrow(contexts.pc);
 let reject!: (error:Error)=>void;
 const bytes=new Promise<NativeEventDataResource>((_,fail)=>{reject=fail;});
 const load=contexts.loadEvent(7,()=>bytes,undefined,true);
 const failed=assert.rejects(load,/EV read failed/);
 assert.equal(contexts.eventsAt(7)[0].id,7);
 await contexts.pop(0);
 reject(Error('EV read failed'));
 await failed;
 assert.deepEqual(contexts.events[0],{id:0,flags:0});
 assert.equal(b.world.flags&0x100000,0);
 let releases=0;
 await contexts.loadEvent(7,async()=>({flags:0,prepare:async()=>{},dispose:()=>{releases++;}}),undefined,true);
 assert.equal(contexts.events[0].id,7);
 await contexts.pop(0);assert.equal(releases,1);
});

test('Steam 7022 prepares late EV tasks in owned and borrowed LIN contexts',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [table,source]=await Promise.all([reader.bytes('data/_dat/event64.bnd'),reader.bytes('data/_scr/ha/e77_000_004.lin')]);
  const tables=new NativeSceneTables(table,table,table,table);
  for(const [pc,id,borrowed] of [[2545,379,false],[1353,991,false],[1353,991,true]] as const){
   const file=id===991?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const c=decodeLinInstructionAt(file,pc);
   assert.equal(c.opcode,0x7022);assert.equal(c.operands[0]*256+c.operands[1],id);
   const {b,g,h,contexts}=fixture(1,0);
   await contexts.pop(0);h.commit([77,0,4],file);contexts.attachCurrent(file);
   const path='data/_evt/'+tables.event(id).file,raw=await reader.bytes(path);
   const bytes=id===991?prepareEventArtifact(raw):raw;
   let resolve!: (bytes:Uint8Array)=>void,reads=0;
   const pending=new Promise<Uint8Array>(ready=>{resolve=ready;});
   const host=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async name=>{assert.equal(name,path);reads++;return pending;},
    {create:()=>assert.fail('7022 must not spawn actors'),tag:()=>{}},null);
   const initial={host,stateOwnership:'shared' as const,work:b.game.work,flags:b.game.flags,nativeGlobals:g};
   const vm=borrowed?new ScriptSession(file,{...initial,entryOffset:pc},h,async()=>file).machine:new LinMachine(file,initial);
   const run=()=>{vm.enterBorrowed(pc);return vm.step();};
   assert.equal(run().kind,'yield');assert.equal(vm.pc,pc);assert.equal(contexts.eventsAt(7)[0].flags,1);
   if(borrowed){
    assert.equal(h.depth,6);assert.equal(contexts.events[0].id,0);
    assert.equal(contexts.pcAt(7),pc);assert.equal(b.world.flags&0x100000,0x100000);
   }
   resolve(bytes);await host.settled();assert.equal(host.preparationError,null);
   const event=contexts.events[0].resource as NativeEventDataResource;
   assert.ok(event.ready&&event.runtime.tasks.some(task=>task.active));
   assert.equal(contexts.events[0].flags,0);assert.equal(b.world.flags,0);
   assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,id===991&&!borrowed?file.bytecodeOffset:c.nextOffset);
   if(id===991)assert.ok(contexts.callbacksAt(7).some(entry=>entry.eventId===id));
   if(borrowed){
    assert.equal(contexts.pcAt(7),file.bytecodeOffset);
    assert.deepEqual(contexts.callbacks,[]);
    assert.equal(contexts.events[0].resource,contexts.eventsAt(7)[0].resource);
   }
   assert.equal(run().kind,'yield');await host.settled();
   assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,c.nextOffset);
   assert.equal(contexts.events[0].resource,event);assert.equal(reads,1);
   if(borrowed){await contexts.pop(0);await contexts.pop(0);assert.equal(event.ready,true);}
   await contexts.pop(0);assert.equal(event.ready,false);
  }
 }finally{await reader.close();}
});

test('Steam 7029 resolves the current slot before the installed EV and older LIN frames',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [table,source]=await Promise.all([reader.bytes('data/_dat/event64.bnd'),reader.bytes('data/_scr/ha/e00_001_000.lin')]);
  const file=decodeLin(source),command=decodeLinInstructionAt(file,44);
  assert.equal(command.opcode,0x7029);assert.deepEqual(Array.from(command.operands),[0,65,0]);
  const {contexts,h,b,g}=fixture(1,0x100000,{},async()=>file);
  const tables=new NativeSceneTables(table,table,table,table),read=(path:string)=>reader.bytes(path);
  await contexts.pop(0);h.commit([0,1,0],file);contexts.attachCurrent(file);
  const host=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},read,
   {create:()=>assert.fail('7029 must not spawn actors'),tag:()=>{}},null);
  await host.event(65);
  const older=contexts.events[0].resource as NativeEventDataResource;
  await contexts.pushOwned([0,1,0]);
  const vm=new LinMachine(contexts.file,{host,stateOwnership:'shared',work:b.game.work,flags:b.game.flags,nativeGlobals:g});
  const run=()=>{vm.enterBorrowed(44);assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,command.nextOffset);};
  const active=new NativeEventDataResource(64,1,await read('data/_evt/'+tables.event(64).file),null,contexts.eventScripts);
  await active.prepare();contexts.activeEvent=active;
  try{
   active.timeControl.frozen=true;
   run();assert.deepEqual(active.timeControl,{frozen:false,releaseRequested:true});assert.equal(older.timeControl.releaseRequested,false);
   await host.event(65);
   const local=contexts.events[0].resource as NativeEventDataResource;
   active.timeControl.releaseRequested=false;
   run();assert.equal(local.timeControl.releaseRequested,true);assert.equal(active.timeControl.releaseRequested,false);
   await contexts.releaseEvent(65);contexts.activeEvent=null;
   const storage=new DataView(h.state.globals.buffer,h.state.globals.byteOffset,h.state.globals.byteLength);
   const detached=0x769a70-0x760750;
   storage.setUint8(detached+24,65);
   g.scriptFlags=(g.scriptFlags|0x40000000)>>>0;
   run();assert.equal(older.timeControl.releaseRequested,true);
   storage.setBigUint64(detached,1n,true);
   assert.throws(()=>contexts.eventForTimeControl(65),/populated global EV slot/);
   const ignored={...command,operands:Uint8Array.of(0,65,2)};
   assert.deepEqual(host.execute(ignored,vm),{yield:false});
   storage.setBigUint64(detached,0n,true);
  }finally{contexts.activeEvent=null;await active.dispose();await contexts.pop(0);await contexts.pop(0);}
 }finally{await reader.close();}
});

test('Steam boss LIN branches use the camera-directed controller and release its canonical actor',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const names=['e54_000_001','e62_000_002','e70_000_003','e72_000_004','e78_000_004','e84_002_005','e84_203_005'];
  for(const [i,name] of names.entries()){
   const source=await reader.bytes('data/_scr/ha/'+name+'.lin');
   const file=i%2?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const sites=decodeLinInstructions(file).filter(c=>c.opcode===0x7030&&[0xd,0xe].includes(c.operands[1]));
   assert.equal(sites.length,Number(i===names.length-1)+1);
   const [check,remove]=sites,{b,g,contexts}=fixture(1,0);
   const {pool,players,resources}=createNativePlayerFixture();
   const owner=pool.lifecycle;
   const runner=new NativeContextCommands(contexts,{} as NativeSceneTables,
    {work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},async()=>source,
    {create:()=>{throw Error('Unexpected actor allocation');},tag:()=>{}},null);
   runner.bindDirectedEnemies(owner);
   const {jump,label}=readLinArgumentBlock(file,check);
   let defeated=false,calls=0;
   const machineFor=()=>new LinMachine(file,{flags:b.game.flags,work:b.game.work,host:runner});
   const step=()=>{
    const machine=machineFor();
    machine.enterBorrowed(check.offset);
    assert.equal(machine.step().kind,defeated?'yield':'continue');
    assert.equal(machine.pc,defeated?jump.nextOffset:label.nextOffset);
   };
   step(); // 040190 has no directed controller.
   const sourceActor=pool.allocate(1)!,boss=pool.allocate(2)!;
   sourceActor.flags|=8;
   const order:string[]=[];
   players.controllers[2]={actor:sourceActor,cameraEnabled:true,cameraActor:()=>boss,
    dispose:()=>order.push('source'),releaseActor:actor=>owner.release(actor)};
   players.controllers[8]={actor:boss,
    dispose:()=>{assert.equal(owner.owns(boss),true);order.push('dispose');},
    releaseActor:actor=>{assert.equal(players.controllers[8],null);owner.release(actor);order.push('release');}};
   players.controllerCount=2;players.selectedController=8;
   try{
    assert.throws(()=>runner.execute(check,machineFor()),/virtual544/);
    players.controllers[8]!.scriptDefeated=()=>{calls++;return defeated;};
    step();
    defeated=true;step();
    assert.equal(calls,2);
    if(remove){
     assert.deepEqual(runner.execute(remove),{yield:false});
     assert.deepEqual(order,['dispose','release']);assert.equal(players.controllerCount,1);
     assert.equal(players.selectedController,-1);
     assert.equal(owner.owns(boss),false);assert.equal(owner.owns(sourceActor),true);
     assert.throws(()=>runner.execute(remove),/is stale/);
     players.controllers[2]!.cameraActor=()=>null;
     assert.deepEqual(runner.execute(remove),{yield:false});
    }
   }finally{owner.releaseController(8);owner.releaseController(2);resources.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam 7030/41 tears down the real LIN before the canonical ordinary checkpoint reload',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const selections=[
   ['e50_011_001',4],['e84_002_005',1],['e84_005_005',1],['e84_101_005',1],['e84_102_005',1],['e84_202_005',1],
  ] as const;
  for(const [i,[name,count]] of selections.entries()){
   const source=await reader.bytes('data/_scr/ha/'+name+'.lin'),artifact=prepareLinArtifact(source);
   const file=i%2?readPreparedLin(artifact):decodeLin(source);
   const commands=decodeLinInstructions(file).filter(c=>c.opcode===0x7030&&c.operands[0]===0&&c.operands[1]===0x41);
   assert.equal(commands.length,count);
   const ids=name.slice(1).split('_').map(Number) as [number,number,number];
   const order:string[]=[];
   const f=fixture(1,0,{
    callback:(mode,submode)=>{
     assert.deepEqual([mode,submode],[1,0]);order.push('replace');
     return phase=>{
      if(phase===0){
       assert.equal(f.h.depth,8);
       assert.equal(f.b.world.flags&0x40,0x40);
       f.b.game.restore();order.push('restore');
       return f.contexts.pushOwned(f.b.game.scriptCoordinates).then(()=>{order.push('publish');});
      }
      if(phase===2){f.b.world.flags&=~0x40;order.push('activate');}
     };
    },
   },async path=>{assert.equal(path,name+'.lin');return i%2?file:source;});
   const {b,g,h,contexts,queue}=f;
   await contexts.pop();h.commit(ids,file);contexts.attachCurrent(file);
   b.game.setScriptCoordinates(ids);
   b.game.setPlacementCoordinates([101,2,1]);
   b.game.work[12]=134;b.game.snapshot();
   const saved=b.game.checkpoint.slice();
   b.game.setPlacementCoordinates([102,4,5]);b.game.work[12]=221;
   await assert.rejects(queue.restartScriptCheckpoint(()=>{throw Error('Injected A3130 release failure');}),/release failure/);
   assert.equal(queue.pending,false);assert.equal(b.world.flags&0x40,0);
   let openGate!:()=>void;
   const gate=new Promise<void>(resolve=>{openGate=resolve;});
   const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:{
    execute:c=>executeNativeLinTeardown(c,{closeForScriptTeardown:()=>false},{busy:false}),
    teardown:()=>queue.restartScriptCheckpoint(async()=>{
     await gate;
     await contexts.clearForMode({releaseScriptUi:()=>order.push('release'),texture:()=>{},ui:()=>{},io:()=>{},call:()=>{},mode:1,modeFlags:0});
    })
   }},h,async()=>file);
   const command=commands[0];
   session.machine.enterBorrowed(command.offset);
   assert.deepEqual(session.update(32),{kind:'teardown',offset:command.offset});
   assert.equal(h.depth,6);assert.equal(queue.pending,false);assert.equal(b.game.work[12],221);
   openGate();
   await session.settled();
   assert.equal(session.phase,'returned');assert.equal(h.depth,8);assert.deepEqual(order,['release']);
   assert.equal(queue.flags,165);assert.equal(b.world.flags&0x440,0x40);
   for(let tick=0;tick<20&&queue.pending;tick++){queue.pump(32);await queue.settled();}
   assert.equal(queue.pending,false);assert.equal(h.depth,7);
   assert.deepEqual(contexts.coordinates,ids);assert.equal(contexts.file.bytecodeEnd,file.bytecodeEnd);
   assert.equal(b.world.flags&0x40,0);
   assert.deepEqual(order,['release','replace','restore','publish','activate']);
   assert.deepEqual(b.game.placementCoordinates,[101,2,1]);assert.equal(b.game.work[12],134);
   assert.deepEqual(b.game.checkpoint,saved);
   await contexts.pop();
  }
 }finally{await reader.close();}
});

test('Steam 7030/48 and 703E share the real shop task and actor lifecycle',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [source,params,stock,flashBytes,buttons,maps,events,characters,models,effects,tuning]=await Promise.all([
   'data/_scr/ha/e52_004_001.lin','data/_dat/params64.bnd','data/_dat/kotodama64.bnd',
   'data/_dat/FlashTexUV64.bnd','data/_flash/bt_ico_uv_pc.bnu',
   ...['maps','event','character','pchr','ptcl','enemy'].map(name=>`data/_dat/${name}64.bnd`),
  ].map(path=>reader.bytes(path)));
  const flash=new NativeFlashTable(flashBytes),uv=new DataView(buttons.buffer,buttons.byteOffset,buttons.length);
  const kotodama=new NativeKotodamaReset(stock);
  const cpkPaths=new Set(reader.index.assets.map(entry=>entry.path)),read=(path:string)=>reader.bytes(path);
  const rules=new NativeFontRules(await read('data/_dat/Font_Rule64.bnd')),shopFonts=new Map<number,NativeBitmapFont>();
  for(const [id,name] of [[0,'FontNormal'],[1,'FontDeco'],[2,'FontKids']] as const){
   const prefix='data/_font/ha/'+name;
   const [table,btx]=await Promise.all([read(prefix+'.table'),read(prefix+'.btx')]);
   const {width,height}=decodeBtx(btx);
   shopFonts.set(id,new NativeBitmapFont(table,width,height));
  }
  const tables=new NativeSceneTables(maps,events,characters,models),eventPath='data/_evt/'+tables.event(729).file;
  const [map,ev]=await Promise.all([read('data/_map/'+tables.map(21).file).then(bytes=>new NativeMapCollision(bytes,1000)),read(eventPath)]);
  for(const prepared of [false,true]){
   const file=prepared?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const {b,g,h,contexts}=fixture(1,0,{},async()=>source);
   await contexts.pop();h.commit([52,4,1],file);contexts.attachCurrent(file);
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>cpkPaths.has(path),()=>{});
   const preloader=new NativeCharacterPreloader(characters,resources,state),preparedIds:number[]=[];
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
   const unexpected=()=>assert.fail('Unexpected player callback');
   const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],
    modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:unexpected,
    motionBanks:unexpected,camera:unexpected,update:unexpected});
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const retirements:NativePoolActor[]=[];
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning,
    defeat:{effect:unexpected,drop:unexpected,experience:unexpected,record:(actor,kind)=>{
     assert.equal(kind,15);
     assert.equal(actor.workView.getInt16(190,true),29);
     assert.ok(pool.lifecycle.owns(actor));
     assert.deepEqual(b.game.recordEnemyDefeat(kind,actor.i16(56),actor.bytes[58],actor.bytes[59],actor.flags),[]);
     retirements.push(actor);
    }}});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>path===eventPath?(prepared?prepareEventArtifact(ev):ev):reader.bytes(path),{
    async create(record,chunk,current){
     if(!(b.world.flags&0x100000))return enemies.create(record,chunk,current);
     const name=new TextDecoder('shift_jis').decode(record.subarray(2560,2592)).split('\0')[0];
     const id=tables.characterByName(name).id;
     await preloader.prepare(id);preparedIds.push(id);return null;
    },tag:tagNativePlacedActor,discard:actor=>enemies.discard(actor),
   },null);
   commands.bindObjectResources(resources);
   commands.bindEnemyScriptSection((actor,row,section)=>enemies.selectScriptSection(actor,row,section));
   const provision=decodeLinInstructionAt(file,2053);
   assert.equal(provision.opcode,0x703e);
   b.world.flags=0x100000;
   await commands.event(729);
   await commands.prepassHandlers.get(0x703e)!(provision);
   assert.deepEqual(preparedIds,[86]);assert.ok(resources.models.has(NATIVE_ACTOR_USE_INDICATOR));assert.equal(pool.lifecycle.size,0);
   b.world.flags=0;
   let textureId=0,controlled=false,music=false,failLoad=false,holdScissorsLoad=false;
   let finishScissorsLoad:(()=>void)|undefined;
   const released=new Set<number>(),cues:number[]=[];
   const ui=new NativeUiResources<number>({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
    load:path=>{
     if(failLoad&&path.endsWith('shop_top2.pak'))throw Error('shop load failed');
     if(holdScissorsLoad&&path.endsWith('shop_hasami.pak'))
      return new Promise<void>(resolve=>{finishScissorsLoad=resolve;}).then(()=>reader.bytes(path));
     return reader.bytes(path);
    },
    texture:async bytes=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++textureId};},
    releaseTexture:id=>{assert.ok(!released.has(id));released.add(id);},occupied:()=>false});
   const shopUi=new NativeGameUi(ui,b.game,globals,flash,()=>0);
   initializeNativeUiStaticState(globals);
   shopUi.bindChoice({lock:unexpected,hud:unexpected,interruptCamera:unexpected,captureReady:()=>{},sound:id=>cues.push(id)});
   const textBytes=await read('data/_dat/strings64.bnd'),strings=new NativeLocalizedTextTable(textBytes),trophies:number[]=[];
   const shop=new NativeShop(ui,{enter:()=>{assert.ok(!controlled);controlled=true;return ()=>{controlled=false;};},
    cue:id=>cues.push(id),music:()=>{music=true;return ()=>{music=false;};},device:()=>0,
    buttonUv:index=>[uv.getInt16(index*4,true),uv.getInt16(index*4+2,true)],language:3,
    flash,fade:b.fade,palette:readFadePalette(params),medals:()=>b.game.medalBalance,soldOut:()=>b.game.shopStock(kotodama),
    purchase:{game:b.game,params,kotodama,readStrings:async()=>textBytes,trophy:id=>trophies.push(id),
     prepareChoice:()=>shopUi.prepareChoice(),openChoice:(prompt,options,result,capture)=>shopUi.openShopChoice(prompt,options,result,capture),
     updateChoice:(delta,input)=>{shopUi.updateChoice(delta,input);},cancelChoice:()=>shopUi.resetChoice()}});
   const nativeWorld=new DataView(b.game.bytes.buffer,b.game.bytes.byteOffset,b.game.bytes.length);
   b.game.work[7]=2;nativeWorld.setInt32(0x84,1234,true);
   nativeWorld.setInt32(0x1a8,1,true);nativeWorld.setInt32(0x1ac,0,true);
   b.game.bytes.fill(3,0x7c,0x83);
   assert.deepEqual(b.game.shopStock(kotodama),[false,true]);
   const motion=new NativeModelMotion(),pose=new NativeModelPose(pool),prompts:number[]=[];
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const playerUpdate=new NativePlayerUpdate(globals,b.game,params,NativeRandom.seeded(4),undefined,{actors:pool.lifecycle,motion,collision:()=>map,
    interactionPrompt:id=>prompts.push(id),updateWeaponCounter:(_quantity,id)=>assert.equal(id,0)});
   commands.bindShopActorUse((actor,id)=>bindNativeShopActorUse(actor,id,{pool,placement,player:playerUpdate,
    start:shopId=>shop.start(shopId,true),face:(actor,heading)=>enemies.faceInteractiveActor(actor,heading),cue:id=>cues.push(id)}));
   const seen:number[]=[];
   const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:{
    suspended:()=>shop.running,
    execute:c=>shop.execute(c)??(seen.push(c.offset),{yield:true}),
   }},h,async()=>source);
   const command=decodeLinInstructionAt(file,4658);
   assert.deepEqual([...command.operands],[0,0x48,0,0,0,0,0,0]);
   session.machine.enterBorrowed(command.offset);
   session.update(32);assert.ok(shop.running&&controlled);
   const neutral:NativeShopInput={confirm:false,cancel:false,direction:0};
   const tick=(input=neutral)=>{advanceFade(b.fade,32);shop.advance(32,()=>input);return shop.displayWork().concat(shopUi.shopChoiceWork());};
   for(let i=0;i<36&&shop.state==='opening';i++)tick();
   assert.equal(shop.state,'quiescing');
   for(let i=0;i<3;i++){tick();assert.equal(shop.state,'quiescing');}
   tick();
   assert.equal(shop.state,'preparing');await shop.settled();
   assert.equal(session.update(32)?.kind,'yield');assert.deepEqual(seen,[]);
   let geometry=tick();assert.equal(shop.state,'menu');assert.ok(music);assert.equal(b.fade.rate,30);assert.equal(b.fade.direction,0);
   const top=ui.records.find(record=>record?.names.has('p_shop_menu_tx_hsm'));
   assert.equal(top?.names.get('p_shop_menu_tx_hsm')?.v.getInt16(28,true),0);
   assert.equal(top?.names.get('p_shop_menu_tx_dcdm')?.v.getInt16(28,true),256);
   for(let i=0;i<54;i++)geometry=tick();
   assert.ok(geometry.some(work=>work.texture&&work.bucket===4103));
   const balance=shop.text()[0];assert.equal(balance?.sourceText,'1234');assert.equal(balance?.baseRule,31);
   tick({...neutral,direction:1});assert.equal(shop.selected,1);
   tick({...neutral,confirm:true});assert.equal(shop.state,'menu');assert.equal(cues.at(-1),0);
   b.game.bytes[0x7c]=2;
   tick({...neutral,confirm:true});assert.equal(shop.state,'submenu');
   for(let i=0;i<42;i++)tick();
   await shop.settled();
   for(let i=0;i<42;i++)geometry=tick();
   assert.ok(geometry.some(work=>work.texture&&work.bucket===4103));
   assert.ok(shop.text().some(row=>row.sourceText===strings.read(297,3)));
   const suffix=strings.read(323,3);assert.ok(suffix);
   const price=shop.text().find(row=>row.sourceText===600+suffix);assert.ok(price);
   assert.ok(layoutNativeDialogue(price.sourceText,rules,shopFonts,price).glyphs.every(glyph=>glyph.font===2));
   tick({...neutral,down:true});
   assert.ok(shop.text().some(row=>row.sourceText===strings.read(306,3)));
   tick({...neutral,confirm:true});assert.equal(cues.at(-1),0);
   tick({...neutral,up:true});
   nativeWorld.setInt32(0x84,99,true);
   tick({...neutral,confirm:true});assert.equal(cues.at(-1),0);assert.equal(shopUi.choiceStatus,null);
   assert.equal(b.game.medalBalance,99);
   nativeWorld.setInt32(0x84,1234,true);
   const confirmPurchase=(accept:boolean)=>{
    tick({...neutral,confirm:true});
    for(let i=0;i<100&&shopUi.choiceStatus?.phase!=='waiting';i++)tick();
    assert.equal(shopUi.choiceStatus?.selected,1);
    assert.equal(shopUi.choiceStatus?.phase,'waiting');
    const modalWork=tick();
    assert.ok(modalWork.some(row=>row.bucket===4106));
    const prompt=shopUi.choiceText(rules),balance=prompt.find(row=>row.sourceText.includes('634'));
    assert.ok(balance);
    const glyphs=layoutNativeDialogue(balance.sourceText,rules,shopFonts,balance).glyphs;
    assert.ok(glyphs.some(glyph=>glyph.glyph.codepoint===54));
    assert.ok(glyphs.every(glyph=>glyph.glyph.codepoint!==35&&glyph.rule.color===0));
    if(accept)tick({...neutral,direction:-1});
    tick({...neutral,confirm:true});
    for(let i=0;i<100&&shopUi.choiceStatus;i++)tick();
    assert.equal(shopUi.choiceStatus,null);
   };
   confirmPurchase(false);assert.equal(b.game.medalBalance,1234);assert.equal(b.game.bytes[0x7c],2);
   confirmPurchase(true);assert.equal(b.game.medalBalance,634);assert.equal(b.game.bytes[0x7c],3);
   assert.equal(globals.readByte(0x7b93dc),3);
   assert.equal(b.game.medalsEarned,0);assert.deepEqual(trophies,[19,26]);
   assert.deepEqual(cues.slice(-2),[16,971]);assert.deepEqual(b.game.shopStock(kotodama),[false,true]);
   assert.ok(!shop.text().some(row=>row.sourceText===600+suffix));
   tick({...neutral,cancel:true});
   for(let i=0;i<60&&shop.state==='submenu';i++)tick();
   assert.equal(shop.state,'menu');assert.equal(shop.selected,1);
   assert.equal(ui.records.filter(Boolean).length,6); // Parent records and the shared choice asset.
   tick({...neutral,direction:-1});assert.equal(shop.selected,0);
   tick({...neutral,confirm:true});
   for(let i=0;i<42;i++)tick();
   await shop.settled();
   for(let i=0;i<42;i++)geometry=tick();
   assert.ok(geometry.some(work=>work.texture&&work.bucket===4103));
   const list=ui.records.find(record=>record?.names.has('p_shop_dkdm_cursor_000'));
   assert.ok(list);
   const available=kotodama.availableShopModifiers(2).filter(id=>id!==0).map(id=>kotodama.shopModifier(id,3));
   assert.ok(available.length>8);
   const defaultFirst=available.reduce((a,b)=>a.defaultOrder<=b.defaultOrder?a:b);
   const names=()=>shop.text().filter(row=>available.some(item=>item.name===row.sourceText));
   assert.equal(names()[0]?.sourceText,defaultFirst.name);
   tick({...neutral,up:true,upHeld:true});
   assert.equal(list.names.get('p_shop_dkdm_cursor_007')?.v.getUint8(22),1);
   assert.notEqual(names()[0]?.sourceText,defaultFirst.name);
   tick({...neutral,down:true,downHeld:true});
   assert.equal(list.names.get('p_shop_dkdm_cursor_000')?.v.getUint8(22),1);
   for(const key of ['attack','capacity','rate'] as const){
    tick({...neutral,sort:true});
    const first=available.find(item=>item.name===names()[0]?.sourceText);
    assert.equal(first?.[key],Math.max(...available.map(item=>item[key])));
   }
   tick({...neutral,sort:true});assert.equal(names()[0]?.sourceText,defaultFirst.name);
   tick({...neutral,sort:true});
   const selected=available.find(item=>item.name===names()[0]?.sourceText);
   assert.ok(selected);assert.equal(selected.attack,Math.max(...available.map(item=>item.attack)));
   for(const text of shop.text())assert.ok(layoutNativeDialogue(text.sourceText,rules,shopFonts,text).glyphs.length);
   const textPlay=shop.text().find(row=>row.sourceText.startsWith('#i-2'));
   assert.ok(textPlay);
   const sameLabel=textPlay.sourceText.slice(4);
   assert.ok(layoutNativeDialogue(textPlay.sourceText,rules,shopFonts,textPlay).maxWidth<
    layoutNativeDialogue(sameLabel,rules,shopFonts,textPlay).maxWidth);
   nativeWorld.setInt32(0x84,selected.price-1,true);
   tick({...neutral,confirm:true});assert.equal(cues.at(-1),0);assert.equal(shopUi.choiceStatus,null);
   nativeWorld.setInt32(0x84,1234,true);
   const equipBefore=b.game.bytes.slice(0x28,0x7c);
   const waitForChoice=()=>{
    for(let i=0;i<100&&shopUi.choiceStatus?.phase!=='waiting';i++)tick();
    const choice=shopUi.choiceStatus;
    assert.equal(choice?.phase,'waiting');
    assert.equal(shopUi.choiceCapture,undefined);
    return choice;
   };
   tick({...neutral,confirm:true});assert.equal(waitForChoice().selected,1);
   assert.ok(tick().some(row=>row.bucket===4106));
   const confirmation=shopUi.choiceText(rules);
   assert.ok(confirmation.some(row=>row.sourceText.includes(String(1234-selected.price))));
   assert.ok(confirmation.some(row=>row.sourceText.includes(selected.name)));
   assert.ok(confirmation.every(row=>row.opacity===1));
   tick({...neutral,confirm:true});
   for(let i=0;i<100&&shopUi.choiceStatus;i++)tick();
   assert.equal(b.game.medalBalance,1234);
   tick({...neutral,confirm:true});waitForChoice();
   tick({...neutral,direction:-1});tick({...neutral,confirm:true});
   for(let i=0;i<100&&b.game.medalBalance===1234;i++)tick();
   assert.equal(b.game.medalBalance,1234-selected.price);
   assert.deepEqual(b.game.ownedKotodamaModifiers(),[0,selected.id]);
   assert.equal(globals.readDword(0x7b970c)&(1<<selected.id),1<<selected.id);
   assert.equal(globals.readDword(0x7b971c)&(1<<selected.id),1<<selected.id);
   assert.deepEqual(b.game.bytes.slice(0x28,0x7c),equipBefore);
   assert.equal(cues.at(-1),971);
   assert.equal(waitForChoice().selected,0);
   const acknowledgement=shopUi.choiceText(rules);
   const modal=ui.records.find(record=>record?.names.has('p_sys_pl'));
   const simpleAnchor=modal?.clipPosition(flash.textAnchor(134).name);
   assert.ok(simpleAnchor);
   assert.equal(acknowledgement[0]?.y,Math.trunc(simpleAnchor[1]));
   assert.equal(acknowledgement[0]?.opacity,1);
   assert.ok(acknowledgement.some(row=>row.sourceText.includes(selected.name)));
   assert.ok(acknowledgement.every(row=>row.sourceText!==strings.read(265,3)&&row.sourceText!==strings.read(266,3)));
   tick({...neutral,confirm:true});
   for(let i=0;i<100&&shopUi.choiceStatus;i++)tick();
   assert.equal(cues.at(-1),16);
   assert.equal(list.names.get('p_shop_dkdm_stmp_tx_000')?.v.getUint8(22),1);
   tick({...neutral,confirm:true});assert.equal(cues.at(-1),0);
   assert.equal(b.game.medalBalance,1234-selected.price);
   tick({...neutral,cancel:true});
   for(let i=0;i<60&&shop.state==='submenu';i++)tick();
   assert.equal(shop.state,'menu');assert.equal(ui.records.filter(Boolean).length,6);
   tick({...neutral,cancel:true});assert.equal(shop.state,'closing');
   for(let i=0;i<60&&shop.running;i++)tick();
   assert.ok(!shop.running&&!controlled&&!music);
   shopUi.releaseChoice();assert.equal(ui.textures.size,0);assert.equal(released.size,textureId);
   assert.deepEqual(seen,[]);
   // 7016 in the following authored region owns fade-in. Allow the VM's
   // post-task dispatch check without simulating the unrelated surrounding scene.
   session.update(32);assert.deepEqual(seen,[command.nextOffset]);
   const startBeforeLoad=()=>{
    shop.start(0,false);
    for(let i=0;i<44&&shop.state!=='preparing';i++)tick();
    assert.equal(shop.state,'preparing');
   };
   startBeforeLoad();
   shop.clear();await shop.settled();assert.equal(ui.textures.size,0);assert.ok(!controlled);
   failLoad=true;startBeforeLoad();
   await shop.settled();assert.throws(()=>tick(),/F09D0/);assert.equal(ui.textures.size,0);assert.equal(released.size,textureId);
   failLoad=false;b.game.bytes[0x7c]=2;
   startBeforeLoad();await shop.settled();tick();
   tick({...neutral,direction:1});holdScissorsLoad=true;tick({...neutral,confirm:true});
   for(let i=0;i<60&&!finishScissorsLoad;i++){tick();await Promise.resolve();}
   assert.ok(finishScissorsLoad);shop.clear();finishScissorsLoad();
   await shop.settled();assert.ok(!controlled&&!shop.running);
   assert.equal(ui.textures.size,0);assert.equal(released.size,textureId);
   holdScissorsLoad=false;

   failLoad=false;b.world.flags=0;b.fade.rate=0;
   const actorScript=new LinMachine(file,{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host:commands});
   actorScript.enterBorrowed(provision.offset);
   assert.equal(actorScript.step().kind,'yield');await commands.settled();assert.equal(actorScript.step().kind,'continue');
   assert.equal(actorScript.pc,provision.nextOffset);
   const currentEvent=contexts.events.find(entry=>entry.id===729)!.resource as NativeEventDataResource;
   const seller=currentEvent.runtime.placedEnemy(729,11,1)?.actor;
   assert.ok(seller instanceof NativePoolActor&&seller.model&&seller.physics);
   assert.equal(seller.characterId,86);assert.equal(seller.stateId,3);
   assert.equal(pool.lifecycle.players.controllers[0]?.actor,seller);
   assert.equal(seller.workView.getUint8(130),1);assert.equal(seller.physics.flags&0x8000,0x8000);
   const marker=[...pool.lifecycle.ordered()].find(actor=>actor.id===NATIVE_ACTOR_USE_INDICATOR);
   assert.ok(marker?.model);assert.equal(marker.stageFlags&0x4000,0x4000);
   assert.equal(marker.model.position[2],Math.fround(Math.fround(seller.physics.height+seller.physics.position[2])+Math.fround(.1)));
   for(let i=0;i<3;i++){
    enemies.updateControllers(0,clock,pose,motion);
    motion.update(seller.model,clock);
    enemies.updateControllers(1,clock,pose,motion);enemies.updateControllers(2,clock,pose,motion);
   }
   assert.equal(seller.model.channels[0]?.resolvedClip?.id,0);
   assert.equal(seller.model.motionSet?.banks[0]?.id,94);
   await preloader.prepare(1);
   const player=factory.createResidentCharacter(1)!;
   pool.lifecycle.players.player=player;b.game.nativeBoot.playerModelId=1;b.game.work[22]=2;
   player.workView.setInt32(248,-1,true);
   bindNativePlayerMotionBanks(pool,player,characters,1);
   const [x,y,z]=seller.model.position;
   placement.place(player,[x-3,y,z],0);placement.heading(player,0);
   globals.word(0x7b92d0,1);
   playerUpdate.update(player,clock);seller.update!(seller,clock);
   assert.deepEqual(prompts,[]);
   placement.place(player,[x-1,y,z],0);
   seller.update!(seller,clock);assert.equal(prompts.at(-1),0);
   assert.equal(player.workView.getUint32(100,true)&0x400010,0x400010);
   playerUpdate.update(player,clock);seller.update!(seller,clock);assert.ok(!shop.running);
   globals.byte(0x76727e,1);globals.word(0x80352e,1);
   playerUpdate.update(player,clock);
   assert.equal(player.u16(36),0);assert.equal(globals.readByte(0x76727e),0);
   assert.equal(player.workView.getUint32(100,true)&0x600000,0);
   globals.word(0x80352e,0);seller.update!(seller,clock);
   assert.equal(seller.workView.getUint8(129),4);assert.ok(shop.running);assert.equal(cues.at(-1),2);
   for(let i=0;i<44&&shop.state!=='preparing';i++)tick();
   await shop.settled();tick();assert.equal(shop.state,'menu');
   tick({...neutral,cancel:true});
   for(let i=0;i<100&&shop.running;i++)tick();
   assert.ok(!shop.running);assert.equal(b.fade.rate,0);assert.equal(b.fade.worldFlags&0xc00000,0);
   seller.update!(seller,clock);assert.equal(seller.workView.getUint8(129),5);
   seller.update!(seller,clock);assert.equal(seller.workView.getUint8(129),6);
   seller.update!(seller,clock);assert.equal(seller.workView.getUint8(129),0);
   seller.update!(seller,clock);assert.equal(player.workView.getUint32(100,true)&0x600000,0x400000);
   enemies.discard(seller);
   assert.ok(!pool.lifecycle.owns(marker)&&!pool.lifecycle.owns(seller));
   assert.equal(player.workView.getUint32(100,true)&0x600000,0);

   const secondShop=decodeLinInstructionAt(file,2094);
   actorScript.enterBorrowed(secondShop.offset);
   assert.equal(actorScript.step().kind,'yield');await commands.settled();assert.equal(actorScript.step().kind,'continue');
   const secondSeller=currentEvent.runtime.placedEnemy(729,18,1)?.actor;
   assert.ok(secondSeller instanceof NativePoolActor&&secondSeller.model);
   const [secondX,secondY,secondZ]=secondSeller.model.position;
   placement.place(player,[secondX-1,secondY,secondZ],0);
   secondSeller.update!(secondSeller,clock);
   globals.word(0x80352e,1);playerUpdate.update(player,clock);
   globals.word(0x80352e,0);secondSeller.update!(secondSeller,clock);
   assert.ok(shop.running);assert.equal(secondSeller.workView.getUint8(129),4);
   for(let i=0;i<44&&shop.state!=='preparing';i++)tick();
   assert.equal(shop.state,'preparing');
   enemies.discard(secondSeller);await shop.settled();
   assert.ok(!shop.running&&!controlled);assert.equal(ui.textures.size,0);
   assert.equal([...pool.lifecycle.ordered()].filter(actor=>actor.id===NATIVE_ACTOR_USE_INDICATOR).length,0);
   for(let at=0x634;at<0xe34;at+=4)nativeWorld.setInt16(at,-1,true);
   await preloader.prepare(85);await commands.characters(729,8,1);
   const retiring=currentEvent.runtime.placedEnemy(729,8,1)?.actor;
   assert.ok(retiring instanceof NativePoolActor&&retiring.model&&retiring.physics);
   const retireCommand=decodeLinInstructionAt(file,4295);
   assert.equal(retireCommand.opcode,0x703a);assert.deepEqual(commands.execute(retireCommand),{yield:false});
   const body=retiring.physics,model=retiring.model,start=[...model.position];
   const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
   let movingSamples=0,reachedTerminal=false;
   for(let i=0;i<900&&pool.lifecycle.owns(retiring);i++){
    enemies.updateControllers(0,clock,pose,motion);
    if(retiring.workView.getInt16(190,true)===34){assert.equal(body.flags&0x2010,0x2010);movingSamples++;}
    reachedTerminal=retiring.workView.getInt16(190,true)===29;
    solver.advance(body,[],clock);
    for(let axis=0;axis<3;axis++)model.position[axis]=body.position[axis];
    model.flags&=~0x1000;motion.update(model,clock);
    enemies.updateControllers(1,clock,pose,motion);enemies.updateControllers(2,clock,pose,motion);
    if(reachedTerminal)assert.ok(!pool.lifecycle.owns(retiring));
   }
   assert.ok(movingSamples>0&&reachedTerminal);assert.notDeepEqual([...model.position],start);
   assert.deepEqual(retirements,[retiring]);assert.ok(!pool.lifecycle.owns(retiring));
   assert.ok(b.game.isEnemyDefeated(729,8,1));
   pool.lifecycle.clearPlayers();assert.equal(pool.lifecycle.size,0);
   ui.dispose();while(h.depth<8)await contexts.pop();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam A6840 executes an older NPC and story LIN with the current VM',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [source,callerSource,eventTable]=await Promise.all(['data/_scr/ha/e99_000_001.lin','data/_scr/ha/e00_000_200.lin','data/_dat/event64.bnd'].map(read));
  const file=readPreparedLin(prepareLinArtifact(source)),caller=decodeLin(callerSource);
  const {b,g,h,contexts}=fixture(1,0,{},async()=>caller);
  await contexts.pop();h.commit([99,0,1],file);contexts.attachCurrent(file);
  const tables=new NativeSceneTables(eventTable,eventTable,eventTable,eventTable),scan={work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata};
  const commands=new NativeContextCommands(contexts,tables,scan,read,{create:()=>assert.fail('Borrowing must reuse EV actors'),tag:()=>{}},null);
  b.world.flags=0x100000;await commands.event(4);b.world.flags=0;
  const ev=contexts.events[0].resource as NativeEventDataResource;
  const npc=decodeLinInstructionAt(file,1062),story=decodeLinInstructionAt(file,1095);
  assert.equal(npc.opcode,0x702d);assert.equal(story.opcode,0x7045);
  const npcEntry=contexts.captureActorDialogue(readLinArgumentBlock(file,npc).jump.nextOffset);
  const storyEntry=readLinArgumentBlock(file,story).jump.nextOffset;
  const sourcePc=contexts.pc,callerPc=376;
  assert.equal(decodeLinInstructionAt(caller,callerPc).opcode,0x7025);
  await contexts.pushOwned([0,0,200]);
  const dialogue=new DialogueHost({nativeGlobals:g,windowState:b.dialogueWindow});
  const session=new ScriptSession(caller,{...scan,entryOffset:callerPc,host:{execute:(c,m)=>dialogue.execute(c,m)??commands.execute(c,m)}},h,async()=>caller);
  const vm=session.machine;
  const tick=(advance=false)=>{
   if(!dialogue.updateScript(32,{advance}).hold)session.update(32);
   g.textDelay=Math.max(0,g.textDelay-32);
  };
  assert.equal(session.update(32)?.kind,'boundary');
  for(const [kind,textIndex] of [['npc',12],['story',13]] as const){
   const control:boolean[]=[];
   const active=kind==='npc'?npcEntry.enter()?.active:contexts.callStoryObject(npcEntry.depth,storyEntry,value=>control.push(value));
   assert.ok(active);assert.equal(active(),true);assert.equal(h.depth,5);assert.equal(contexts.execution?.machine,vm);
   assert.equal(vm.file,file);assert.deepEqual(contexts.execution?.script,[99,0,1]);
   assert.equal(contexts.events[0].resource,ev);assert.equal(contexts.eventsAt(6)[0].resource,undefined);
   assert.deepEqual(contexts.callbacks,[]);
   for(let i=0;i<240&&!dialogue.canAdvance;i++)tick();
   assert.ok(dialogue.canAdvance);assert.equal(dialogue.sourceText,file.texts[textIndex]);
   tick(true);for(let i=0;i<16&&active();i++)tick();
   assert.equal(active(),false);assert.equal(h.depth,6);assert.equal(vm.file,caller);assert.equal(vm.pc,callerPc);
   assert.deepEqual(contexts.execution?.script,[0,0,200]);assert.equal(contexts.pcAt(7),sourcePc);
   assert.deepEqual(control,kind==='story'?[true,false]:[]);
   assert.equal(ev.ready,true);assert.equal(session.update(32)?.kind,'boundary');
  }
  await contexts.pop();assert.equal(ev.ready,true);
  await contexts.pop();assert.equal(ev.ready,false);assert.equal(npcEntry.available(),false);
 }finally{await reader.close();}
});

test('Steam 702D borrows the actual NPC dialogue only after player confirmation and returns to its parent',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [source,params,maps,events,characters,models,effects,tuning]=await Promise.all([
   'data/_scr/ha/e99_000_001.lin',...['params','maps','event','character','pchr','ptcl','enemy'].map(name=>`data/_dat/${name}64.bnd`),
  ].map(read));
  const file=readPreparedLin(prepareLinArtifact(source));
  const {b,g,h,contexts}=fixture(1,0,{},async()=>source);
  await contexts.pop();h.commit([99,0,1],file);contexts.attachCurrent(file);
  const tables=new NativeSceneTables(maps,events,characters,models);
  let map=new NativeMapCollision(await read('data/_map/'+tables.map(25).file),1000);
  const cpkPaths=new Set(reader.index.assets.map(entry=>entry.path));
  const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>cpkPaths.has(path),()=>{});
  const preloader=new NativeCharacterPreloader(characters,resources,state);
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
  const unexpected=()=>assert.fail('Unexpected player factory callback');
  const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],
   modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:unexpected,
   motionBanks:unexpected,camera:unexpected,update:unexpected});
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning});
  const prompts:number[]=[],cues:number[]=[],windows:boolean[]=[],speakers:number[]=[];
  const startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const playerUpdate=new NativePlayerUpdate(startup,b.game,params,NativeRandom.seeded(4),undefined,{actors:pool.lifecycle,motion:new NativeModelMotion(),collision:()=>map,
   interactionPrompt:id=>prompts.push(id),updateWeaponCounter:(_quantity,id)=>assert.equal(id,0)});
  const preparedIds:number[]=[];
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   async path=>prepareEventArtifact(await read(path)),{
    async create(record,chunk,current){
     if(!(b.world.flags&0x100000))return enemies.create(record,chunk,current);
     const name=new TextDecoder('shift_jis').decode(record.subarray(2560,2592)).split('\0')[0];
     const id=tables.characterByName(name).id;
     await preloader.prepare(id);preparedIds.push(id);return null;
    },tag:tagNativePlacedActor,discard:actor=>enemies.discard(actor),
   },null);
  commands.bindObjectResources(resources);
  commands.bindActorDialogue((actor,entry)=>bindNativeActorDialogue(actor,entry,{pool,placement,player:playerUpdate,
   face:(a,heading)=>enemies.faceInteractiveActor(a,heading),cue:id=>cues.push(id)}));
  const provision=decodeLinInstructionAt(file,1062),{jump,label}=readLinArgumentBlock(file,provision);
  assert.equal(provision.opcode,0x702d);
  b.world.flags=0x100000;
  await commands.event(4);
  await commands.prepassHandlers.get(0x702d)!(provision);
  assert.deepEqual(preparedIds,[84]);assert.equal(pool.lifecycle.size,0);
  assert.ok(resources.models.has(NATIVE_ACTOR_USE_INDICATOR));
  b.world.flags=0;
  const dialogue=new DialogueHost({nativeGlobals:g,windowState:b.dialogueWindow,onWindow:open=>windows.push(open),onSpeaker:id=>speakers.push(id)});
  const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:{
   execute:(c,m)=>c.offset===label.nextOffset?{yield:true,nextOffset:c.offset}:dialogue.execute(c,m)??commands.execute(c,m),
  }},h,async()=>source);
  session.machine.enterBorrowed(provision.offset); // Isolate the authored block within its real owner.
  session.update(32);await commands.settled();session.update(32);
  assert.equal(session.machine.pc,label.nextOffset);assert.deepEqual(windows,[]);
  const parentDepth=h.depth,ev=contexts.events.find(e=>e.id===4)!.resource as NativeEventDataResource;
  const npc=ev.runtime.placedEnemy(4,24,1)?.actor;
  assert.ok(npc instanceof NativePoolActor&&npc.model);
  const marker=[...pool.lifecycle.ordered()].find(a=>a.id===NATIVE_ACTOR_USE_INDICATOR)!;
  assert.equal(npc.workView.getUint8(130),0);assert.equal(npc.workView.getUint32(120,true),jump.nextOffset);
  await preloader.prepare(1);
  const player=factory.createResidentCharacter(1)!;
  pool.lifecycle.players.player=player;b.game.nativeBoot.playerModelId=1;b.game.work[22]=2;
  player.workView.setInt32(248,-1,true);bindNativePlayerMotionBanks(pool,player,characters,1);
  const [x,y,z]=npc.model.position,clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  placement.place(player,[x-1,y,z],0);placement.heading(player,0);
  startup.word(0x7b92d0,1);playerUpdate.update(player,clock);npc.update!(npc,clock);
  assert.deepEqual(prompts,[0]);assert.equal(h.depth,parentDepth);
  startup.word(0x80352e,1);playerUpdate.update(player,clock);startup.word(0x80352e,0);
  npc.update!(npc,clock);assert.deepEqual(cues,[2]);assert.equal(npc.workView.getUint8(129),2);
  for(let i=0;i<15;i++){npc.update!(npc,clock);session.update(32);assert.equal(h.depth,parentDepth);}
  npc.update!(npc,clock);
  assert.equal(npc.workView.getUint8(129),3);assert.equal(h.depth,parentDepth-1);
  assert.equal(contexts.execution?.machine,session.machine);assert.equal(contexts.events.find(e=>e.id===4)?.resource,ev);
  assert.equal(g.scriptFlags&0x4000,0x4000);
  const tick=(advance=false)=>{
   npc.update!(npc,clock);
   if(!dialogue.updateScript(clock.integerDelta,{advance}).hold)session.update(clock.integerDelta);
   g.textDelay=Math.max(0,g.textDelay-clock.integerDelta);
  };
  for(let i=0;i<240&&!dialogue.canAdvance;i++)tick();
  assert.ok(dialogue.canAdvance&&dialogue.text.length>0);
  assert.equal(dialogue.sourceText,file.texts[12]);assert.deepEqual(windows,[true]);assert.deepEqual(speakers,[0]);
  for(let i=0;i<16;i++)tick();
  assert.equal(h.depth,parentDepth-1);assert.ok(dialogue.canAdvance);
  tick(true);
  for(let i=0;i<4;i++)tick();
  assert.deepEqual(windows,[true,false]);assert.deepEqual(speakers,[0,-1]);
  assert.equal(h.depth,parentDepth);assert.equal(session.machine.pc,label.nextOffset);assert.equal(g.scriptFlags&0x4000,0);
  assert.equal(npc.workView.getUint8(129),0);assert.ok(npc.u16(34)>0);
  const cooldown=npc.u16(34),lastPrompts=prompts.length;
  tick();assert.equal(npc.u16(34),cooldown-32);assert.equal(prompts.length,lastPrompts);
  enemies.discard(npc);assert.ok(!pool.lifecycle.owns(marker));
  pool.lifecycle.clearPlayers();while(h.depth<8)await contexts.pop();

  // Other authored NPC types share the same placement path. In EVENT803
  // group 31 has a second record which must stay unallocated.
  for(const [chapter,scene,mapId,eventId,group,pc,id] of [
   [58,5,52,800,2,464,89],[59,0,54,803,31,2050,125],
  ]){
   const another=decodeLin(await read(`data/_scr/ha/e${chapter}_${String(scene).padStart(3,'0')}_002.lin`));
   h.commit([chapter,scene,2],another);contexts.attachCurrent(another);
   map=new NativeMapCollision(await read('data/_map/'+tables.map(mapId).file),1000);
   const c=decodeLinInstructionAt(another,pc),end=readLinArgumentBlock(another,c).label.nextOffset;
   b.world.flags=0x100000;preparedIds.length=0;
   await commands.event(eventId);await commands.prepassHandlers.get(0x702d)!(c);
   assert.deepEqual(preparedIds,[id]);assert.equal(pool.lifecycle.size,0);
   b.world.flags=0;
   const runner=new ScriptSession(another,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:{
    execute:(command,m)=>command.offset===end?{yield:true,nextOffset:end}:commands.execute(command,m),
   }},h,async()=>another);
   runner.machine.enterBorrowed(pc);runner.update(32);await commands.settled();runner.update(32);
   assert.equal(runner.phase,'running');assert.equal(runner.machine.pc,end);
   const event=contexts.events.find(e=>e.id===eventId)!.resource as NativeEventDataResource;
   const actor=event.runtime.placedEnemy(eventId,group,1)?.actor;
   assert.ok(actor instanceof NativePoolActor&&actor.model);assert.equal(actor.characterId,id);
   assert.ok(!event.runtime.placedEnemy(eventId,group,2)?.actor);
   const motion=new NativeModelMotion(),pose=new NativeModelPose(pool);
   for(let i=0;i<3;i++){
    enemies.updateControllers(0,clock,pose,motion);motion.update(actor.model,clock);
    enemies.updateControllers(1,clock,pose,motion);enemies.updateControllers(2,clock,pose,motion);
   }
   assert.equal(actor.model.channels[0]?.resolvedClip?.id,0);
   assert.equal(Boolean(actor.physics?.flags&&actor.physics.flags&0x40),id===125);
   if(id===125)assert.equal(motion.findClip(actor.model,150),null);
   enemies.discard(actor);assert.equal(pool.lifecycle.size,0);
   while(h.depth<8)await contexts.pop();
  }
  resources.dispose();
 }finally{await reader.close();}
});

test('Steam 7030/30 opens all five original profile scripts and resumes the exact parent dialogue',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [source,ev,params]=await Promise.all([
   'data/_scr/ha/e00_020_000.lin','data/_evt/e00_020_000.ev8','data/_dat/params64.bnd',
  ].map(path=>reader.bytes(path)));
  const event=new NativeEventFile(ev),palette=readFadePalette(params);
  const authored=decodeLinInstructions(decodeLin(source));
  const toggles=authored.filter(c=>c.opcode===0x7030&&c.operands[1]===0x30);
  assert.equal(toggles.length,10);
  const paths=new Set(reader.index.assets.map(asset=>asset.path));
  const profilePath='data/_flash/ha/shoukai_ico.pak';
  for(let index=0;index<5;index++){
   const [open,close]=toggles.slice(2*index,2*index+2),profileId=100+index,prepared=!!(index&1);
   const profileSource=await reader.bytes(`data/_scr/ha/e00_020_${profileId}.lin`);
   const childFile=prepared?readPreparedLin(prepareLinArtifact(profileSource)):decodeLin(profileSource);
   const startFile=prepared?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const table=new NativeLinFlashTable(params),movie=decodeLinInstructions(childFile).find(c=>c.opcode===0x7006)!;
   const filename=table.file(movie.operands[1]*256+movie.operands[2]);
   const localized=nativeUiResourcePath(filename,28,3),fallback=nativeUiResourcePath(filename,27,3);
   const moviePath=paths.has(localized)?localized:fallback;
   const sources=new Map(await Promise.all([profilePath,moviePath].map(async path=>[path,await reader.bytes(path)] as const)));
   const requested:string[]=[];
   const {b,g,h,contexts}=fixture(1,0,{},async name=>{
    requested.push(name);
    if(name==='e00_020_000.lin')return startFile;
    assert.equal(name,`e00_020_${profileId}.lin`);return childFile;
   });
   await contexts.pop();b.modeState.submode=1;
   const startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   startup.dword(0x802c9c,32);
   let decoded=0,loads=0,stops=0,packets=0,frame=0,delayIcon=false;
   let releaseIcon:(()=>void)|undefined;
   const released=new Set<number>(),cues:number[]=[];
   const ui=new NativeUiResources<number>({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
    load:async path=>{
     if(path===profilePath){
      loads++;
      if(delayIcon)await new Promise<void>(resolve=>{releaseIcon=resolve;});
     }
     return sources.get(path)??reader.bytes(path);
    },texture:async bytes=>{
     const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++decoded};
    },releaseTexture:id=>{assert.ok(!released.has(id));released.add(id);},occupied:()=>false});
   ui.protectedHandles[4]=await ui.load('msg_icon.pak',27);
   const indicator=ui.get(ui.protectedHandles[4]);
   const indicatorLabel=()=>new TextDecoder().decode(indicator.bytes.subarray(144,208)).split('\0')[0];
   let manualAdvances=0;
   const speakerTransitions:number[][]=[];
   const dialogue=new DialogueHost({nativeGlobals:g,windowState:b.dialogueWindow,onAdvance:()=>{manualAdvances++;},
    onWait:()=>ui.transitionDialogueIndicator(true),hideManualPrompt:()=>ui.transitionDialogueIndicator(false),
    onSpeaker:(next,previous)=>speakerTransitions.push([next,previous]),
   });
   const flash=new NativeLinFlash(ui,startup,params,async path=>paths.has(path));
   const portraits=new NativePortraits(ui,startup,g,params,()=>reader.bytes('data/_dat/bustupanm64.bnd'),async path=>{
    const {width,height}=decodeBtx(await reader.bytes(path),path);return {width,height,resource:++decoded};
   });
   const gameplay=new GameplayHost({voice:async()=>{},bgm:async()=>{},stopBgm:()=>{}});
   const fade=new NativeFadeHost(b.fade,palette,b.modeState,g,()=>{});
   const staticChunks=new Set(event.chunks.map((c,i)=>c.name==='OBJTYP_MSCRIPT'?-1:i));
   const session=new EventScriptSession(event,{work:b.game.work,flags:b.game.flags,nativeGlobals:g},{
    contexts,staticChunks,animation:()=>{},loadScript:async()=>{throw Error('Unexpected secondary LIN loader');},
    createHost:()=>({execute:(c,m)=>flash.execute(c,m)??portraits.execute(c)??gameplay.execute(c,m)??fade.execute(c,m)}),
    dialogue,dialogueBusy:()=>false,
   });
   flash.bindProfiles({dialogue:()=>dialogue,device:()=>index%3,fade:b.fade,palette,
    openScript:(ids,parent,returned)=>session.openProfile(ids,parent,returned),stopVoice:()=>{stops++;},playCue:id=>cues.push(id)});
   const tick=async(advance=false,profile=false)=>{
    startup.word(0x80352e,profile?0x80:0);portraits.advance(32);flash.advance();
    const e=session.update(32,++frame,{holdScript:flash.blocksDispatch||portraits.pending,holdTimeline:true,dialogueInput:{advance}});
    if(session.preparing)await session.settled();
    if(portraits.pending)await portraits.settled();
    if(session.phase==='faulted'||session.phase==='blocked')throw Error(`${session.machine?.pc}: ${session.error}`);
    fade.advance(32);g.textDelay=Math.max(0,g.textDelay-32);flash.advanceModalEventUi();
    packets+=flash.modalEventWork().filter(quad=>quad.texture).length;
    return e;
   };
   try{
    session.start(32,0);session.update(32,++frame);await session.settled();
    const parent=session.machine!;
    assert.equal(parent.file,startFile);assert.deepEqual(requested,['e00_020_000.lin']);
    parent.enterBorrowed(open.offset); // Focus on the authored profile block after actual MSCRIPT load.
    const depth=h.depth;
    for(let i=0;i<500&&!dialogue.canAdvance;i++){
     await tick();if(flash.blocksDispatch)await flushIo();
    }
    assert.ok(dialogue.canAdvance,`PC ${parent.pc}, loading ${loads}, handle ${startup.readDword(0x76a2fc)}, icon ${startup.readDword(0x76a308)}, target ${startup.readDword(0x76a30c)}, pending UI ${flash.blocksDispatch}`);
    assert.equal(g.scriptFlags&0x10,0x10);
    assert.equal(b.dialogueWindow.waitTicks,480);
    const parentText=dialogue.sourceText,speaker=dialogue.speakerId;
    assert.equal(indicatorLabel(),'fl_in');assert.equal(startup.readByte(0x769af4),Number(speaker>=0));
    const [icon]=flash.profileWork();assert.ok(icon?.texture);
    assert.equal(icon.bucket,4103);assert.equal(icon.positions[0],759);
    const iconLease=ui.get(startup.readDword(0x76a2fc));
    assert.equal(icon.texture,iconLease.textures[index%3===0?1:(index%3)+1]);
    await tick(false,true);
    assert.deepEqual(cues,[2]);assert.equal(stops,1);assert.equal(flash.profileWork().length,0);
    for(let i=0;i<400&&session.machine===parent;i++)await tick();
    assert.equal(h.depth,depth-1);assert.equal(session.machine?.file,childFile);
    assert.equal(indicatorLabel(),'fl_out');assert.equal(startup.readByte(0x769af4),0);
    let childLines=0,returned=false;
    for(let i=0;i<1600&&!returned;i++){
     const advance=dialogue.canAdvance;if(advance)childLines++;
     returned=(await tick(advance))?.kind==='return';
     if(flash.blocksDispatch||i%8===0)await flushIo();
    }
    assert.ok(returned&&packets>0);assert.equal(childLines,index<2?5:6);
    assert.equal(manualAdvances,childLines);
    assert.equal(session.machine,parent);assert.equal(h.depth,depth);
    assert.equal(dialogue.active,false);
    for(let i=0;i<200&&!dialogue.canAdvance;i++)await tick();
    assert.ok(dialogue.canAdvance);assert.equal(dialogue.sourceText,parentText);assert.equal(dialogue.text,dialogue.fullText);assert.equal(dialogue.speakerId,speaker);
    assert.equal(indicatorLabel(),'fl_in');assert.equal(startup.readByte(0x769af4),Number(speaker>=0));
    if(speaker>=0)assert.deepEqual(speakerTransitions.at(-1),[speaker,-1]);
    assert.equal(flash.profileWork().length,0);assert.equal(b.fade.rate,0);assert.equal(g.world.flags&0xc00000,0);
    assert.deepEqual(flash.execute(open),{yield:false});for(let i=0;i<250&&flash.blocksDispatch;i++)await tick();
    assert.ok(flash.profileWork().length);assert.deepEqual(flash.execute(close),{yield:false});
    for(let i=0;i<250&&flash.blocksDispatch;i++)await tick();
    assert.equal(flash.profileWork().length,0);assert.equal(loads,1);assert.equal(ui.get(iconLease.id),iconLease);
    if(index===4){
     flash.clear();delayIcon=true;
     const before=ui.textures.size;
     assert.deepEqual(flash.execute(open),{yield:false});flash.advance();await flushIo();
     assert.ok(releaseIcon);flash.clear();releaseIcon();await flushIo();
     assert.equal(ui.textures.size,before);assert.equal(startup.readDword(0x76a2fc),0);
    }
   }finally{flash.clear();portraits.clear();ui.dispose();session.stop();while(h.depth<8)await contexts.pop();}
   assert.equal(decoded,released.size);
  }
 }finally{await reader.close();}
});

test('Steam enemy defeat runs the real camera and motion through game-over phase 5 before Continue',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(asset=>asset.path));
  const [maps,events,characters,models,effects,params]=await Promise.all(['maps','event','character','pchr','ptcl','params'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),{b,g,h,contexts}=fixture(1,0,{},name=>read('data/_scr/ha/'+name));
  g.platformQuery=()=>2;
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(101).file),1000);
  const row=new NativeEventFile(await read('data/_evt/'+tables.event(634).file)).placements().find(p=>p.type==='character'&&p.group===2)!;
  let deathOutfit=0;
  const config={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>deathOutfit};
  const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:actor=>creation.releaseAttachments(actor as NativePoolActor)});
  const fail=()=>assert.fail('Unused common owner in death scene');
  const preloader=new NativeCharacterPreloader(characters,resources,config),placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
  const creation=new NativePlayerCreation(characters,pool,placement,{...config,worldFlags:()=>b.world.flags,initialPosition:()=>row.position,
   modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:fail,motionBanks:fail,camera:fail,update:fail});
  const actors=pool.lifecycle,motion=new NativeModelMotion(),pose=new NativeModelPose(pool),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(1));
  globals.float(0x802ca0,32);globals.float(0x802ca4,1);
  const cases=[[6,0,82,1134,1135],[6,11,84,1136,1137],[9,0,82,1138,1139],[9,11,84,1140,1141],
   [17,0,82,1144,1145],[17,11,84,1146,1147],[16,0,82,1142,1143],[19,0,82,1148,1149],[20,0,82,1150,1151],
   [76,0,23,1160,1161],[81,0,33,1162,1163]] as const;
  const sourceRuns=new Map<number,unknown>();
  try{
   const attackerId=tables.characterByName(row.name).id;
   await preloader.prepare(1);await preloader.prepare(attackerId);
   const player=creation.createResidentCharacter(1)!,attacker=creation.createResidentCharacter(attackerId)!;
   actors.players.player=player;
   const originals=[...actors.ordered()],originalCount=originals.length;
   const allocations=()=>[pool.bodyBusy,pool.modelBusy,pool.channelBusy].map(slots=>slots.reduce((sum,n)=>sum+n,0));
   const originalAllocations=allocations();
   const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
   const world=new NativeWorldLoop({...b.world,markerByte:0,movementDelta:0,mapAngleSpeed:0,
    get flags(){return b.world.flags;},mapAngles:Array.from({length:4},()=>({firstWord:0,secondWord:0,activeByte:0,angle:0}))},pool.pool,()=>actors.ordered(),{
    preparation:{pending:false,error:null},managerBusy:()=>false,managerPhaseEnabled:()=>false,managerPhase:null,
    body:(body,bodies,sample)=>solver.advance(body as NativeActorBody,bodies as readonly NativeActorBody[],sample),
    modelMotion:(model,sample)=>motion.update(model as NativeActorModel,sample),
    actorBounds:()=>{},particleEmitters:sample=>particles.advanceEmitters(sample.integerDelta),
    particleUpdate:sample=>particles.advanceParticles(sample.integerDelta,sample.normalizedDelta),postEffects:()=>{},
   },globals.cameraCandidates);
   for(const [character,damage,clip,first,second] of cases)for(const prepared of [false,true]){
    attacker.characterId=character===6?attackerId:character;
    deathOutfit=character===81?1:0;
    if(character===81&&prepared){
     attacker.characterId=attackerId;attacker.flags|=8;
     actors.players.controllers[0]={actor:attacker,cameraEnabled:true,cameraActor:()=>attacker,dispose:fail,releaseActor:fail};
     globals.dword(0x7ebbc4,4);
    }
    player.hitSource={actor:attacker,generation:attacker.allocationGeneration};
    const cues:number[]=[],evReads:string[]=[],camera=new Set<string>(),motionFrames=new Set<number>(),emitted:number[]=[];
    let menuPrepared=0,restored=0,maxParticles=0,attachedBossModels=false;
    const scene=new NativeDeathCinematic({eventCamera:b.eventCamera,pool,placement,creation,preload:preloader,motion,characters,tables,
     async readEvent(path){evReads.push(path);const source=await read(path);return prepared?prepareEventArtifact(source):source;},
     work22:config.work22,cue:id=>cues.push(id),effect(id,actor,bone,sample){
      assert.ok(actor.model);pose.evaluate(actor.model,sample);emitted.push(id);
      return particles.start(resources.effects.get(id)!,pose.bonePoint(actor.model,bone,[0,0,0]));
     }});
    const gameOver=new NativeGameOver(globals,actors,characters,b.fade,readFadePalette(params),fail,{
     menu:{prepare:()=>{menuPrepared++;},open:()=>true,advance:()=>undefined,dispose:()=>{}},
     enter:()=>{
      b.world.flags|=0x20004010;for(const actor of originals)actor.stageFlags|=2;
      for(let i=0;i<3;i++)globals.float(0x802cc4+4*i,0);
     },
     leave:()=>{b.world.flags&=~0x20004010;for(const actor of originals)actor.stageFlags&=~2;restored++;},select:fail,
    });
    gameOver.bindCinematic(scene);
    try{
     player.word(1370,damage);
     gameOver.request(player);
     assert.deepEqual(gameOver.presentation?.cues,[first,second]);
     for(let frame=0;frame<2000&&!gameOver.continuing;frame++){
      if(!(globals.readWord(0x802be8)&2)){
       globals.dword(0x802c90,globals.readDword(0x802c90)+1);
       if(gameOver.deathWorld)world.updateWorld(clock);
      }
      gameOver.advance(32);
      if(b.world.flags&0x400000)advanceFade(b.fade,32);
      if(scene.active){
       const enemy=[...actors.ordered()].find(a=>!originals.includes(a)&&(a as NativePoolActor).characterId===character) as NativePoolActor|undefined;
       assert.ok(enemy?.model&&!enemy.physics);
       assert.equal(enemy.model.channels[0]?.clip,clip);
       assert.equal(enemy.model.position[2],500);
       if(character===17)assert.equal(enemy.attachments[2],null);
       if(character===76&&!attachedBossModels){
        const allocated=Array.from(actors.ordered()).filter(a=>!originals.includes(a)) as NativePoolActor[];
        const extra=allocated.find(a=>a.characterId===197)!;
        assert.equal(extra.model?.parent,enemy.attachments[2]?.model);
        assert.equal(extra.model?.i16(224),2);assert.equal(extra.model?.channels[0]?.clip,150);
        for(const [id,bone] of [[90,29],[95,98]]){
         const model:NativeActorModel|null|undefined=allocated.find(a=>a.id===id&&a.model?.parent===enemy.model)?.model;
         assert.ok(model);assert.equal(model.i16(224),bone);assert.equal(model.u32(248)&0x40000,0x40000);
        }
        attachedBossModels=true;
       }
       if(character===81)for(const part of [enemy,...enemy.attachments])if(part?.model)assert.ok(part.model.flags&0x40);
       pose.evaluate(enemy.model,clock);
       if(enemy.model.channels[0])motionFrames.add(enemy.model.channels[0].frame);
       const eye=[0x802cc4,0x802cc8,0x802ccc].map(at=>globals.readFloat(at));
       if(eye.every(Number.isFinite)&&eye[2]>0)camera.add(eye.join(','));
      }
      maxParticles=Math.max(maxParticles,particles.pools.particleCount);
      if(gameOver.deathWorld&&!scene.active)await scene.settled();
     }
     assert.ok(gameOver.continuing&&camera.size>(character>=76?0:4)&&motionFrames.size>4,
      JSON.stringify({character,prepared,continuing:gameOver.continuing,camera:camera.size,motion:motionFrames.size,cues}));
     assert.ok(cues.includes(788)&&cues.includes(789));
     assert.ok(cues.some(id=>id!==788&&id!==789));
     if(character===20)assert.ok(emitted.includes(105)&&maxParticles>0);
     if(character===76)assert.ok(attachedBossModels&&cues.includes(524));
     if(character===81)assert.ok(cues.includes(576));
     const trajectory={camera:[...camera],motion:[...motionFrames],cues,emitted};
     if(prepared)assert.deepEqual(trajectory,sourceRuns.get(first));
     else sourceRuns.set(first,trajectory);
     assert.deepEqual(evReads,[first,second].map(id=>'data/_evt/'+tables.event(id).file));
     assert.equal(menuPrepared,1);assert.equal(actors.size,originalCount);assert.deepEqual(allocations(),originalAllocations);
     assert.equal(actors.players.player,player);assert.ok(originals.every(actor=>actor.stageFlags&2));
    }finally{gameOver.dispose();await gameOver.settled();}
    if(character===81&&prepared){actors.players.controllers[0]=null;attacker.flags&=~8;globals.dword(0x7ebbc4,0);}
    deathOutfit=0;
    assert.equal(restored,1);assert.equal(actors.size,originalCount);assert.equal(globals.readWord(0x802be8)&2,0);
    resetNativeParticlePools(particles.pools);
    b.world.flags=0;b.fade.progress=0;b.fade.rate=0;
   }
   let allowRead!:()=>void,readStarted!:()=>void;
   const held=new Promise<void>(resolve=>{allowRead=resolve;}),entered=new Promise<void>(resolve=>{readStarted=resolve;});
   const cancelled=new NativeDeathCinematic({eventCamera:b.eventCamera,pool,placement,creation,preload:preloader,motion,characters,tables,
    async readEvent(path){readStarted();await held;return read(path);},work22:()=>0,cue:fail,effect:fail});
   cancelled.prepare({variant:0,characterType:6},false);
   await Promise.race([entered,cancelled.settled().then(()=>assert.fail('Cancelled EV read was never requested'))]);
   cancelled.dispose();allowRead();await cancelled.settled();
   assert.equal(cancelled.ready,false);assert.equal(cancelled.active,false);assert.equal(actors.size,originalCount);
   const ui=new NativeUiResources({worldFlags:()=>b.world.flags,resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),load:read,
    texture:async data=>{const decoded=decodeNativeUiTexture(data);return {width:decoded.width,height:decoded.height,resource:decoded};},
    releaseTexture:()=>{},occupied:()=>false});
   const palette=readFadePalette(params),rescueCues:number[]=[],hud:number[]=[],parent=contexts.file;
   const nativeDialogue=new DialogueHost({nativeGlobals:g,windowState:b.dialogueWindow});
   const fadeHost=new NativeFadeHost(b.fade,palette,b.modeState,g,()=>{});
   const audio=new GameplayHost({effects:{play:id=>rescueCues.push(id),stop:()=>{}}});
   initializeNativeUiStaticState(globals);
   const strings=new NativeLocalizedTextTable(await read('data/_dat/strings64.bnd'));
   const [prompt,yes,no]=[267,268,269].map(id=>strings.read(id,3)||strings.read(id,0));
   assert.ok(prompt&&yes&&no);
   const rescueUi=new NativeGameUi(ui,b.game,globals,new NativeFlashTable(await read('data/_dat/FlashTexUV64.bnd')),()=>2);
   const fontRules=new NativeFontRules(await read('data/_dat/Font_Rule64.bnd'));
   rescueUi.bindChoice({lock:fail,hud:fail,interruptCamera:fail,captureReady:()=>{},sound:id=>rescueCues.push(id)});
   const guidePcs=new Set<number>();let guideSession:ScriptSession|undefined,guideSeen=false;
   let guideSkipResult:0|1|undefined,guidePausedPc:number|undefined;
   const guide={needed:()=>!guideSeen,async prepare(){
    await contexts.pushOwned([0,0,101]);
    guideSession=new ScriptSession(contexts.file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,
     host:{execute:(c,m)=>nativeDialogue.execute(c,m)??audio.execute(c,m)??fadeHost.execute(c,m)}},h,async()=>{throw Error('Unexpected guide transition');});
   },advance(delta:number){
    const script=guideSession!;
    if(nativeDialogue.update(delta,{advance:true,forceReveal:true,skipWait:true}).hold)return false;
    script.update(delta);guidePcs.add(script.machine.pc);
    if(script.phase==='blocked'||script.phase==='faulted')throw Error(script.error);
    return script.phase==='returned';
   },async dispose(skipped?:boolean){if(guideSession){guideSeen=!!skipped||guideSession.phase==='returned';await contexts.pop();guideSession=undefined;nativeDialogue.reset();}},
    skip:{async prepare(){
     guidePausedPc=guideSession!.machine.pc;guideSkipResult=undefined;
     await rescueUi.prepareChoice();rescueUi.openRescueSkipChoice(prompt,[yes,no],selected=>{guideSkipResult=selected;});
     assert.equal(rescueUi.choiceStatus?.selected,1);
    },advance(delta:number,input:{confirm?:boolean;left?:boolean}){
     assert.equal(guideSession!.machine.pc,guidePausedPc);
     rescueUi.updateChoice(delta,{advance:input.confirm,choiceDirection:input.left?-1:0});
     if(rescueUi.choiceStatus?.phase==='waiting')
      assert.deepEqual(rescueUi.choiceText(fontRules).map(t=>[t.sourceText,t.bucket]),[prompt,yes,no].map(text=>[text,4108]));
     return guideSkipResult;
    },dispose(){rescueUi.resetChoice();}},
   };
   try{
    b.game.chaserSlots[0]=4;
    globals.float(0x802cbc,1);globals.float(0x802cf0,1);
    attacker.characterId=attackerId;player.word(1370,0);
    for(const outcome of ['perfect','paid','empty','timeout','boss-parts','directed-rescue'] as const){
     const directed=outcome==='directed-rescue',parts=outcome==='boss-parts',exact=outcome==='perfect'||directed||parts;
     if(parts)attacker.characterId=76;
     if(directed){
      deathOutfit=1;attacker.flags|=8;globals.dword(0x7ebbc4,4);
      actors.players.controllers[0]={actor:attacker,cameraEnabled:true,cameraActor:()=>attacker,dispose:fail,releaseActor:fail};
     }
     const initialSpeed=outcome==='timeout'?1.5:1;
     globals.float(0x7b93cc,initialSpeed);globals.word(0x7b936e,0);globals.word(0x7b93d0,outcome==='empty'?0:2);
     let continued=false,revived=false,stops=0,ringPackets=0,rescueMotion=false,coveredRestore=false;
     let askedToSkip=false;
     if(outcome==='paid')guideSeen=false; // a separate first-use save for accepting the prompt.
     const clockControl:number[]=[];
     const readEvents:string[]=[];
     const scene=new NativeDeathCinematic({eventCamera:b.eventCamera,pool,placement,creation,preload:preloader,motion,characters,tables,
      async readEvent(path){readEvents.push(path);return outcome==='paid'||directed?prepareEventArtifact(await read(path)):read(path);},
      work22:config.work22,cue:id=>rescueCues.push(id),effect:()=>undefined});
     const rescue=new NativeDeathRescue(ui,b.game,globals,params,{cue:id=>rescueCues.push(id),
      startClock:()=>({stop(){stops++;},setControl(name,value){assert.equal(name,'deadCircle_speed');clockControl.push(value);}}),
      hud:id=>hud.push(id)});
     const gameOver=new NativeGameOver(globals,actors,characters,b.fade,palette,fail,{
      menu:{prepare:()=>{continued=true;},open:()=>true,advance:()=>undefined,dispose:()=>{}},
      enter:()=>{b.world.flags|=0x20004010;for(const a of originals)a.stageFlags|=2;},
      leave:()=>{b.world.flags&=~0x20004010;for(const a of originals)a.stageFlags&=~2;},select:fail,
     });
     gameOver.bindCinematic(scene);
     gameOver.bindRescue({owner:rescue,guide,spendBattery:()=>{b.game.changePlayerBattery(-1,32767);},
      revive(actual,source){
       assert.equal(actual,player);assert.equal(source,attacker);
       b.game.changePlayerHealth(1,1);revived=true;
       coveredRestore=(b.world.flags&0xc00000)===0x800000&&actors.size===originalCount;
      }});
     try{
      gameOver.request(player);
      for(let frame=0;frame<1600&&!continued&&(!revived||gameOver.deathWorld);frame++){
       if(!(globals.readWord(0x802be8)&2)){
        globals.dword(0x802c90,globals.readDword(0x802c90)+1);
        if(gameOver.deathWorld)world.updateWorld(clock);
       }
       const state=rescue.status,next=state.remaining-32;
       const press=state.stage==='attempt'&&outcome!=='timeout'&&next<=(exact?state.timing!.narrowStart:state.timing!.wideStart);
       const choice=rescueUi.choiceStatus;
       const skipGuide=!askedToSkip&&!!guideSession;
       if(skipGuide)askedToSkip=true;
       const left=outcome==='paid'&&choice?.phase==='waiting'&&choice.selected===1;
       gameOver.advance(32,{rescue:press,skipGuide,left,confirm:choice?.phase==='waiting'&&!left});
       if(rescueUi.choiceStatus){ui.advanceDisplayPass(0);ui.advanceDisplayPass(1);}
       if(gameOver.rescuePresentation){const work=rescue.work();ringPackets=Math.max(ringPackets,work.length);}
       for(const a of actors.ordered())if(!originals.includes(a)&&a.model&&(a.model as NativeActorModel).channels[0]?.clip===(directed?101:parts?91:87))rescueMotion=true;
       if(b.world.flags&0x400000)advanceFade(b.fade,32);
       if(gameOver.deathWorld)await gameOver.settled();
      }
      const success=exact||outcome==='paid';
      assert.equal(revived,success,JSON.stringify({outcome,state:rescue.status,guidePcs:[...guidePcs],cues:rescueCues}));
      assert.equal(continued,!success);
      assert.equal(rescueMotion,success);assert.ok(ringPackets>=361);assert.equal(stops,1);
      assert.ok(clockControl[0]>0.98&&clockControl[0]<1);
      assert.ok(clockControl.slice(1).every((value,i)=>value<clockControl[i]));
      if(outcome==='timeout')assert.equal(clockControl.at(-1),0);
      assert.equal(b.game.playerHealth,success?1:0);assert.equal(b.game.playerBattery,outcome==='paid'?1:outcome==='empty'?0:2);
      if(success){
       assert.equal(coveredRestore,true);assert.equal(gameOver.deathWorld,false);
       assert.equal(player.i16(34),5760);assert.ok(player.stageFlags&1);
       assert.ok(player.physics!.ignoreMask&0x1000000);
       assert.equal(b.world.flags&0xc00000,0);assert.equal(globals.readWord(0x802be8)&2,0);
      }
      assert.equal(globals.readFloat(0x7b93cc),success?initialSpeed+.5:initialSpeed);
      if(outcome==='perfect'||outcome==='paid')assert.equal(guideSkipResult,outcome==='perfect'?1:0);
      assert.deepEqual(readEvents,(directed?[1162,1163]:parts?[1160,1161]:[1134,1135]).map(id=>'data/_evt/'+tables.event(id).file));
      assert.equal(actors.players.player,player);assert.equal(actors.size,originalCount);assert.deepEqual(allocations(),originalAllocations);
     }finally{
      gameOver.dispose();await gameOver.settled();rescueUi.releaseChoice();
      if(directed){actors.players.controllers[0]=null;attacker.flags&=~8;globals.dword(0x7ebbc4,0);deathOutfit=0;}
      if(parts)attacker.characterId=attackerId;
     }
     assert.equal(ui.textures.size,0);b.world.flags=0;b.fade.rate=0;b.fade.progress=0;
    }
    assert.ok(guideSeen&&guidePcs.has(226),JSON.stringify({guideSeen,guidePcs:[...guidePcs]}));assert.equal(contexts.file,parent);
    assert.ok([0,1,2,3,4].every(stage=>hud.includes(stage)));
    assert.ok([1120,1121,1122,1129].every(id=>rescueCues.includes(id)));
   }finally{ui.dispose();}
  }finally{actors.releaseAll();resources.dispose();}
 }finally{await reader.close();}
});

test('Steam 7030/15 clears the old fade and transfers a timer failure from the shared LIN context to Continue',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [source,characters,params,sound]=await Promise.all([
   'data/_scr/ha/e53_001_001.lin','data/_dat/character64.bnd','data/_dat/params64.bnd','data/_dat/sound64.bnd',
  ].map(path=>reader.bytes(path)));
  for(const file of [decodeLin(source),readPreparedLin(prepareLinArtifact(source))])for(const directed of [false,true]){
   const {b,g,h,contexts}=fixture(1,0,{},async()=>source),{pool,players}=createNativePlayerFixture();
   await contexts.pop();h.commit([53,1,1],file);contexts.attachCurrent(file);
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const unexpected=()=>{throw Error('Unexpected asset IO in scripted failure test');};
   const ui=new NativeUiResources<never>({worldFlags:()=>b.world.flags,resolve:unexpected,load:unexpected,texture:unexpected,releaseTexture:unexpected,occupied:()=>false});
   const cleanup=new NativeModeCleanup(b.memory,sound,contexts,ui,pool,new NativeBpeRuntime<never>(NativeRandom.seeded(0)).pools,()=>false);
   let menus=0,clearCount=0,presentationClears=0;
   cleanup.clearScriptUi=()=>{assert.equal(h.depth,8);clearCount++;};
   const gameOver=new NativeGameOver(globals,pool.lifecycle,characters,b.fade,readFadePalette(params),unexpected,
    {menu:{prepare:()=>{menus++;},open:()=>false,advance:()=>undefined,dispose:()=>{}},enter:()=>{},leave:()=>{},select:unexpected});
   gameOver.bindPresentationCleanup(()=>{presentationClears++;});
   const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:{
    execute:c=>gameOver.executeScript(c),teardown:()=>cleanup.call(0xa3130),
   }},h,async()=>source);
   try{
    const failure=decodeLinInstructionAt(file,309);
    assert.deepEqual([...failure.operands],[0,0x15,0,0,0,0,0,0]);
    session.machine.enterBorrowed(failure.offset);
    b.world.flags=0x800008;b.fade.progress=4096;globals.dword(0x7ebbc0,3);
    if(directed)globals.dword(0x7ebbc4,4);
    const health=b.game.playerHealth;
    assert.equal(players.player,null);
    assert.deepEqual(session.update(32),{kind:'teardown',offset:309});
    assert.equal(presentationClears,1);
    assert.equal(b.world.flags,8);assert.equal(b.fade.progress,0);assert.equal(globals.readDword(0x7ebbc0),0);
    assert.deepEqual(gameOver.presentation,directed?{variant:14,characterType:81,cues:[1162,1163]}:{variant:-1,characterType:-1,cues:[-1,-1]});
    await session.settled();assert.equal(h.depth,8);assert.equal(session.phase,'returned');assert.equal(clearCount,1);
    assert.equal(b.game.playerHealth,health);assert.equal(session.update(32),undefined);
    for(let frame=0;frame<33;frame++){
     gameOver.advance(32);
     if(b.world.flags&0x400000)advanceFade(b.fade,32);
    }
    assert.equal(menus,1);assert.equal(gameOver.continuing,true);assert.ok(globals.readWord(0x802be8)&2);
    assert.deepEqual(gameOver.presentation?.cues,[-1,-1]);
   }finally{gameOver.dispose();ui.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam 7030/3A executes the actual rule blocks and clears activation on an owned LIN load',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const cases=[['e50_011_001.lin',2,0,411],['e51_003_001.lin',3,1,412],['e52_003_001.lin',7,1,415]] as const;
  const scripts=await Promise.all(cases.map(([name])=>reader.bytes('data/_scr/ha/'+name)));
  for(const [index,source] of scripts.entries())for(const prepared of [false,true]){
   const {b,g,h,contexts,v,at}=fixture(1,0,{},async()=>source);
   await contexts.pop();
   const file=prepared?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   h.commit([50,11,1],file);contexts.attachCurrent(file);
   const commands=new NativeContextCommands(contexts,{} as NativeSceneTables,
    {work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},async()=>source,
    {create:()=>{throw Error('Unexpected placement');},tag:()=>{}},null);
   const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
   vm.enterBorrowed(30);vm.step();
   assert.equal(vm.pc,108);
   const [,mask,detail,flag]=cases[index];
   assert.equal(v.getInt16(at(0x769df0),true),flag);
   assert.equal(v.getInt16(at(0x769df2),true),detail);
   assert.equal(v.getUint16(at(0x769df4),true),0x100|mask);
   await contexts.pushOwned([51,3,1]);
   assert.equal(v.getUint16(at(0x769df4),true),mask);
   await contexts.pop();await contexts.pop();
   assert.equal(h.depth,8);
  }
 }finally{await reader.close();}
});

test('Steam 7043 awards actual SKILL64 rows and runs the shared skill movie through release',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const path='data/_scr/ha/e00_000_102.lin',pak='data/_flash/ha/skill_get.pak';
  const [bytes,data]=await Promise.all([reader.bytes(path),reader.bytes('data/_dat/skill64.bnd')]);
  for(const prepared of [false,true]){
   const {b,g}=fixture(1,0);
   const file=prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes);
   const commands=decodeLinInstructions(file).filter(c=>c.opcode===0x7043);
   assert.deepEqual(commands.map(c=>c.operands[1]),[15,1,10,7,27]);
   let skills:NativeSkillValues|undefined,pause=false,failedTexture='';
   const cues:number[]=[],trophies:number[]=[],control:{active:boolean;cancelled:boolean}[]=[],paths:string[]=[];
   let packed=0,released=0;
   const ui=new NativeUiResources<string>({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
    load:async name=>{assert.equal(name,pak);return reader.bytes(name);},
    texture:async body=>{const image=decodeNativeUiTexture(body);return {width:image.width,height:image.height,resource:`pak-${++packed}`};},
    releaseTexture:()=>{released++;},occupied:()=>false,textureLifetime:'managed'});
   const reward=new NativeSkillReward(ui,b.game,3,{
    skills:()=>skills,prepareSkills:async()=>{skills=new NativeSkillValues(data);},
    texture:async path=>{
     paths.push(path);
     if(path===failedTexture)throw Error('asset read cancelled');
     const image=decodeBtx(await reader.bytes(path),path);return {width:image.width,height:image.height,resource:path};
    },
    cue:id=>cues.push(id),trophy:id=>trophies.push(id),
    control:(active,cancelled)=>{pause=active;control.push({active,cancelled:!!cancelled});},
   });
   try{
    for(const cmd of commands){
     const id=cmd.operands[1];
     const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:reward});
     vm.enterBorrowed(cmd.offset);
     if(!skills){
      assert.equal(vm.step().kind,'yield');
      assert.equal(vm.pc,cmd.offset);
      assert.equal(b.game.hasAcquiredSkill(id),false);
      await reward.settled();
     }
     assert.equal(vm.step().kind,'continue');
     assert.equal(vm.pc,cmd.nextOffset);
     assert.equal(b.game.hasAcquiredSkill(id),true);assert.equal(b.game.hasSkill(id),false);
     assert.ok(new DataView(b.game.bytes.buffer,b.game.bytes.byteOffset).getUint32(0x9c,true)&(1<<id));
     assert.equal(reward.blocksDispatch,true);assert.equal(pause,false);assert.equal(cues.length%2,0);
     assert.deepEqual(reward.execute(cmd),{yield:false}); // A840 does not restart an acquired skill.
     reward.advance();assert.equal(pause,true);
     reward.advance();await reward.settled();
     reward.advance(); // AE320 phase 1 observes all three leases.
     assert.equal(ui.textures.size,9);
     assert.deepEqual(reward.eventWork(),[]);
     const atlas=nativeSkillRewardAssets(skills!,id,3);
     assert.deepEqual(paths.slice(-2),[atlas.book,atlas.name]);
     const movie=ui.records.find(r=>r?.textures.length===7)!;
     const binding=movie.names.get('p_skill_name_tx')!.v;
     assert.equal(binding.getInt16(30,true),atlas.y);
     assert.equal(ui.textures.get(binding.getInt16(16,true))?.name,atlas.name);
     let drewBook=false,drewName=false,ticks=0;
     while(reward.blocksDispatch&&ticks++<200){
      reward.advance();
      if(prepared)reward.advanceEventUi();
      const work=prepared?reward.eventWork():ui.advanceDisplayPass(0);
      for(const draw of work){
       drewBook||=draw.texture?.resource===atlas.book;drewName||=draw.texture?.resource===atlas.name;
      }
     }
     assert.ok(ticks>110&&ticks<200);assert.equal(reward.blocksDispatch,false);
     assert.ok(drewBook&&drewName);
     assert.equal(pause,false);assert.equal(ui.textures.size,0);
     assert.deepEqual(cues.slice(-2),[22,1026]);
    }
    assert.equal(released,45);assert.deepEqual(trophies,Array(5).fill(0x18));
    assert.deepEqual(control.flatMap(({active,cancelled})=>[active,cancelled]),Array.from({length:5},()=>[true,false,false,false]).flat());
    const cmd=commands[0],id=cmd.operands[1],disable={...cmd,operands:Uint8Array.of(0,id,0)};
    assert.deepEqual(reward.execute(disable),{yield:false});
    assert.equal(b.game.hasAcquiredSkill(id),false);
    assert.equal(reward.blocksDispatch,false);
    reward.execute(cmd);reward.advance();reward.advance();reward.clear();await reward.settled();
    assert.equal(pause,false);assert.deepEqual(control.at(-1),{active:false,cancelled:true});
    assert.equal(ui.records.filter(Boolean).length,0);assert.equal(ui.textures.size,0);
    for(let i=0;i<skills!.count;i++)if(i!==id)b.game.updateAcquiredSkill(i,true,skills!.count);
    reward.execute(disable);
    failedTexture=nativeSkillRewardAssets(skills!,id,3).name;
    reward.execute(cmd);
    assert.deepEqual(trophies.slice(-2),[0x18,0x21]);
    reward.advance();reward.advance();await reward.settled();
    assert.throws(()=>reward.advance(),/F1B30 skill reward preparation failed/);
    assert.equal(pause,false);assert.equal(reward.blocksDispatch,false);
    assert.equal(b.game.hasAcquiredSkill(id),true);
    assert.equal(ui.records.filter(Boolean).length,0);assert.equal(ui.textures.size,0);
   }finally{reward.clear();await reward.settled();ui.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam 700F waits at the original PC for portrait close and both picture stacks before clearing LIN',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [lin,portraitSource,pictureSource,params,sound]=await Promise.all([
   'data/_scr/ha/e40_001_000.lin','data/_scr/ha/e00_005_000.lin','data/_scr/ha/e01_021_000.lin',
   'data/_dat/params64.bnd','data/_dat/sound64.bnd',
  ].map(path=>reader.bytes(path)));
  const portraitCommand=decodeLinInstructionAt(decodeLin(portraitSource),77),picturesFile=decodeLin(pictureSource);
  const [loadFirst,showFirst,loadSecond]=[214,237,243].map(pc=>decodeLinInstructionAt(picturesFile,pc));
  for(const prepare of [false,true]){
   const {b,g,h,contexts}=fixture(1,0,{},async()=>lin);
   await contexts.pop();
   const file=prepare?readPreparedLin(prepareLinArtifact(lin)):decodeLin(lin);
   assert.equal(decodeLinInstructionAt(file,575).opcode,0x700f);
   h.commit([40,1,0],file);contexts.attachCurrent(file);
   const memory=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const released:string[]=[];
   const ui=new NativeUiResources<string>({worldFlags:()=>b.world.flags,resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),
    load:path=>reader.bytes(path),texture:async()=>{throw Error('Unexpected PAK texture');},releaseTexture:path=>released.push(path),occupied:()=>false});
   const texture=async(path:string)=>{const image=decodeBtx(await reader.bytes(path),path);return {width:image.width,height:image.height,resource:path};};
   const portraits=new NativePortraits(ui,memory,g,params,()=>reader.bytes('data/_dat/bustupanm64.bnd'),texture);
   const pictures=new NativeLinPictures(ui,3,()=>2,async path=>reader.index.assets.some(a=>a.path===path),texture);
   const cleanup=new NativeModeCleanup(b.memory,sound,contexts,ui,createNativePlayerFixture().pool,new NativeBpeRuntime<string>(NativeRandom.seeded(0)).pools,()=>false);
   cleanup.clearScriptUi=()=>{assert.equal(h.depth,8);portraits.clear();pictures.clear();};
   const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:{
    execute:c=>executeNativeLinTeardown(c,portraits,pictures),teardown:()=>cleanup.call(0xa3130),
   }},h,async()=>lin);
   session.machine.enterBorrowed(575);
   assert.equal(h.depth,6);
   portraits.execute(portraitCommand);
   await portraits.settled();
   for(let i=0;i<256;i++)portraits.advance(32);
   assert.equal(portraits.work().length,1);
   pictures.execute(loadFirst);pictures.advance(32);await pictures.settled();pictures.advance(32);
   pictures.execute(showFirst);
   assert.equal(pictures.work().length,1);
   pictures.execute(loadSecond);
   const expectYield=()=>assert.deepEqual(session.update(32),{kind:'yield',reason:'host-command',offset:575});
   expectYield();assert.equal(memory.readByte(0x769b14),3);
   for(let i=2;i>=0;i--){portraits.advance(32);expectYield();assert.equal(memory.readByte(0x769b14),i);}
   portraits.advance(32);
   assert.equal(g.scriptFlags>>>31,0);
   assert.equal(pictures.busy,true);
   expectYield();assert.deepEqual(cleanup.trace,[]);
   pictures.advance(32);await pictures.settled();pictures.advance(32);
   assert.equal(pictures.busy,false);
   assert.equal(ui.textures.size,2);
   assert.deepEqual(session.update(32),{kind:'teardown',offset:575});
   assert.equal(session.phase,'loading');
   await session.settled();
   assert.equal(session.phase,'returned');assert.equal(h.depth,8);assert.equal(contexts.execution,undefined);
   assert.equal(ui.textures.size,0);assert.equal(pictures.work().length,0);
   assert.deepEqual(released.sort(),['data/_cg/bustup_00_42.btx','data/_cg/ha/pic_021.btx','data/_cg/ha/pic_022_ky.btx']);
   assert.equal(cleanup.trace.filter(address=>address===0xa3130).length,1);
   ui.dispose();
  }
 }finally{await reader.close();}
});

test('canonical EV continues its timeline after 700F releases the current script',async()=>{
 const {b,g,h,contexts}=fixture(1,0,{},async name=>syntheticLin(name.includes('_200')?op(0x700f):op(0x7025)));
 await contexts.pop();
 let teardownCount=0,pumpCount=0;
 const unexpected=(id:number)=>assert.fail(`Unexpected script resource ${id}`);
 const session=new EventScriptSession(new NativeEventFile(mscriptEvent([
  {start:0,end:4,script:[0,0,200]},{start:8,end:30,script:[0,0,201]},
 ])),{work:b.game.work,flags:b.game.flags,nativeGlobals:g},{contexts,loadScript:async()=>{throw Error('Duplicate event LIN loader');},
  createHost:()=>({execute:c=>executeNativeLinTeardown(c,{closeForScriptTeardown:()=>false},{busy:false}),teardown:async()=>{
   ++teardownCount;await contexts.clearForMode({texture:unexpected,ui:unexpected,io:unexpected,call:()=>{},mode:1,modeFlags:0});
  }}),dialogueBusy:()=>false,afterScriptPump:()=>pumpCount++,
 });
 session.start(32,0);session.update(32,1);await session.settled();
 assert.equal(h.depth,7);
 assert.deepEqual(session.update(32,2),{kind:'teardown',offset:12});
 await session.settled();
 assert.equal(h.depth,8);assert.equal(session.phase,'running');assert.equal(teardownCount,1);assert.equal(pumpCount,0);
 for(let frame=3;frame<18&&!session.machine;frame++){session.update(32,frame);await session.settled();}
 assert.deepEqual(contexts.coordinates,[0,0,201]);
 session.update(32,18);assert.equal(session.machine?.pending?.kind,'boundary');
 session.stop();await contexts.pop();
});

test('Steam EV296 keeps opaque POST_OBJ names and prepares only matching model records',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [events,models,raw]=await Promise.all(['data/_dat/event64.bnd','data/_dat/pchr64.bnd','data/_evt/e03_014_000.ev8'].map(path=>reader.bytes(path)));
  const tables=new NativeSceneTables(events,events,events,models);
  let original:Uint8Array|undefined;
  for(const source of [raw,prepareEventArtifact(raw)]){
   const {b,g,contexts}=fixture(1,0x100000),initialized:number[]=[];
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async()=>source,{create:()=>assert.fail('Unexpected character creation'),tag:()=>{}},null);
   commands.bindObjectResources({models:new Map(),motions:new Map(),model:async id=>{initialized.push(id);},motion:async()=>assert.fail('Unexpected bank')});
   try{
    await commands.event(296);
    const resource=contexts.events.find(event=>event.id===296)!.resource as NativeEventDataResource;
    const row=resource.placements.find(p=>p.type==='object'&&p.group===11)!;
    const name=row.data.slice(2560,2592);
    const end=name.indexOf(0);
    assert.throws(()=>new TextDecoder('shift_jis',{fatal:true}).decode(name.subarray(0,end)));
    if(original)assert.deepEqual(name,original);
    original=name;
    assert.equal(tables.objectModel(row),null);
    await commands.preloadObjects(296,0);
    assert.deepEqual(initialized,[503,504,505,424]);
    for(const task of resource.runtime.tasks.filter(task=>task.type===38))assert.ok(task.actors?.every(actor=>actor===null));
   }finally{await contexts.pop();}
  }
 }finally{await reader.close();}
});

test('Steam class2 runs EVENT732/765 projectile, damage and defeat paths after real 7030/14 generation',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,characters,models,effects,tuning,source,finiteSource,params,aiChoices,aiCharacters,aiActions]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy'].map(name=>`data/_dat/${name}64.bnd`),'data/_scr/ha/e52_000_001.lin',
   'data/_scr/ha/e60_004_002.lin','data/_dat/params64.bnd',...['Choice','Char','Action'].map(name=>`data/_dat/AIData${name}Tbl64.bnd`),
  ].map(read));
  const tables=new NativeSceneTables(maps,events,characters,models);
  const eventPath='data/_evt/'+tables.event(690).file,finitePath='data/_evt/'+tables.event(820).file,
   grenadePath='data/_evt/'+tables.event(732).file,landingPath='data/_evt/'+tables.event(765).file;
  const [ev,finiteEv,grenadeEv,landingEv,mapBytes,finiteMapBytes,landingMapBytes]=await Promise.all([
   eventPath,finitePath,grenadePath,landingPath,'data/_map/'+tables.map(20).file,'data/_map/'+tables.map(68).file,'data/_map/'+tables.map(9).file,
  ].map(read));
  const available=new Set(reader.index.assets.map(a=>a.path));
  for(const prepared of [false,true]){
   const {b,g,h,contexts}=fixture(1,0);
   const decode=(source:Uint8Array)=>prepared?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const file=decode(source);
   await contexts.pop();h.commit([52,0,1],file);contexts.attachCurrent(file);
   let map=new NativeMapCollision(mapBytes,1000);
   const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(characters,resources,state);
   const unexpected=()=>assert.fail('Unexpected player callback');
   const factory=new NativePlayerCreation(characters,pool,placement,{
    ...state,worldFlags:()=>0,initialPosition:()=>[0,0,0],modelVisibility:()=>0,preload:id=>preloader.prepare(id),
    enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected,
   });
   const surfaceGlobals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const combat=new DataView(params.buffer,params.byteOffset,params.byteLength),combatBase=Number(combat.getBigUint64(24,true));
   const attackRandom=NativeRandom.seeded(0),sfx:number[]=[],bursts:WorldPoint[]=[];
   const controlStyles:number[]=[];
   const reactions:number[]=[],enemyEffects:number[]=[],experience:Array<[number,boolean]>=[],defeats:Array<[NativePoolActor,number]>=[];
   const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(1));
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning,surfaceGlobals,
    beginControl:style=>controlStyles.push(style),
    projectileRandom:attackRandom,
    grenadeEffects:{enemyDamage:combat.getInt32(combatBase+1288,true),sound:id=>sfx.push(id),explode:(position,heading)=>{
     bursts.push(position);particles.start(resources.effects.get(150)!,position,heading);
    }},
    enemyEffect:(id,position,heading)=>{enemyEffects.push(id);return particles.start(resources.effects.get(id)!,position,heading);},
    shock:{...nativeEnemyShockTiming(combat,combatBase),cue:id=>sfx.push(id),
     effect:(id,position,heading)=>particles.start(resources.effects.get(id)!,[...position],heading)},
    impact:(_position,selection)=>reactions.push(selection),weakShot:{show:()=>reactions.push(100),charge:()=>reactions.push(101),spark:unexpected},
    scissorCharge:()=>reactions.push(122),
    defeat:{effect:unexpected,drop:(actor,_weak,kind)=>{assert.ok(nativeEnemyDropGroups(actor.eventPlacement!,kind));},
     experience:(amount,weak)=>experience.push([amount,weak]),record:(actor,kind)=>defeats.push([actor,kind])},
    loadAi:async()=>({selection:new NativeAiSelection(aiChoices,aiCharacters,aiActions),random:attackRandom,difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false}),
    playAttackCue:id=>sfx.push(id),
   });
   const owners=pool.lifecycle.players,random=NativeRandom.seeded(19),oracle=NativeRandom.seeded(19);
   const generators=new NativeEnemyGenerators(g,random,pool.lifecycle,b.game.work,actor=>enemies.discard(actor));
   const eventBytes=new Map([[eventPath,ev],[finitePath,finiteEv],[grenadePath,grenadeEv],[landingPath,landingEv]]);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{const source=eventBytes.get(path);assert.ok(source,path);return prepared?prepareEventArtifact(source):source;},
    {create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
   commands.bindEnemyGenerators({owner:generators,prepare:(record,chunk)=>enemies.prepareGenerated(record,chunk,id=>preloader.prepare(id))});
   const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host:commands});
   try{
    b.world.flags=0x100000;
    await commands.event(690);
    b.world.flags=0;
    const resource=contexts.events.find(e=>e.id===690)!.resource as NativeEventDataResource;
    const row=resource.placements.find(p=>p.type==='character'&&p.group===23&&p.id===1)!;
    const start=decodeLinInstructionAt(file,3923),stop=decodeLinInstructionAt(file,3862);
    vm.enterBorrowed(start.offset);
    const waiting=vm.step();assert.equal(waiting.kind,'yield',JSON.stringify(waiting));assert.equal(vm.pc,start.offset);
    await commands.settled();assert.equal(pool.lifecycle.size,0);
    const enabled=vm.step();assert.equal(enabled.kind,'continue',JSON.stringify(enabled));assert.equal(vm.pc,readLinArgumentBlock(file,start).label.nextOffset);
    assert.equal(g.scriptFlags&0x200000,0x200000);

    const model=tables.characterByName(row.name).body,blocker=pool.allocate(model,0)!;
    assert.ok(blocker.physics);blocker.flags=1;
    row.position.forEach((value,index)=>{blocker.physics!.position[index]=value;});
    blocker.physics.groundHeight=-100;
    for(let delay=oracle.inclusive(120*32,180*32);delay>0;delay-=32)generators.advance(32);
    assert.equal(owners.controllerCount,0);
    const before=reader.sources.length;
    generators.advance(32);assert.equal(owners.controllerCount,0);
    assert.equal(b.game.work[29],1);assert.equal(pool.lifecycle.size,1);
    pool.lifecycle.release(blocker);
    generators.advance(32);
    const first=owners.controllers.find(c=>c)!.actor as NativePoolActor,serial=first.serial;
    assert.ok(first.flags&0x200);assert.equal(owners.controllerCount,1);
    assert.equal(resource.runtime.placedEnemy(690,23,1)?.actor,first);
    assert.equal(first.eventPlacement,row.data);

    enemies.discard(first);
    for(let delay=oracle.inclusive(120*32,180*32);delay>0;delay-=32)generators.advance(32);
    assert.equal(owners.controllerCount,0);generators.advance(32);
    const second=owners.controllers.find(c=>c)!.actor as NativePoolActor;
    assert.notEqual(second.serial,serial);assert.equal(owners.controllerCount,1);
    assert.equal(resource.runtime.placedEnemy(690,23,1)?.actor,second);
    assert.equal(reader.sources.length,before);

    // Move the live body out of the spawn radius to exercise the authored cap.
    second.physics!.position[0]+=4;
    for(let delay=oracle.inclusive(120*32,180*32);delay>0;delay-=32)generators.advance(32);
    generators.advance(32);
    const third=resource.runtime.placedEnemy(690,23,1)?.actor as NativePoolActor;
    assert.notEqual(third,second);assert.equal(owners.controllerCount,2);
    const heldIndex=random.index;
    for(let i=0;i<200;i++)generators.advance(32);
    assert.equal(random.index,heldIndex);assert.equal(owners.controllerCount,2);

    vm.enterBorrowed(stop.offset);assert.equal(vm.step().kind,'continue');
    assert.equal(vm.pc,readLinArgumentBlock(file,stop).label.nextOffset);
    generators.advance(32);assert.equal(b.game.work[29],0);assert.equal(g.scriptFlags&0x200000,0);
    assert.equal(pool.lifecycle.owns(second),true);
    enemies.discard(second);enemies.discard(third);
    assert.equal(pool.lifecycle.size,0);assert.equal(owners.controllerCount,0);

    const finiteFile=decode(finiteSource);
    await contexts.pop();h.commit([60,4,2],finiteFile);contexts.attachCurrent(finiteFile);
    map=new NativeMapCollision(finiteMapBytes,1000);
    b.world.flags=0x100000;await commands.event(820);b.world.flags=0;
    const finiteVm=new LinMachine(finiteFile,{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host:commands});
    finiteVm.enterBorrowed(1960);assert.equal(finiteVm.step().kind,'yield');await commands.settled();
    assert.equal(finiteVm.step().kind,'continue');
    oracle.inclusive(120*32,180*32);
    for(let delay=oracle.inclusive(10*32,90*32);delay>0;delay-=32)generators.advance(32);
    assert.equal(owners.controllerCount,0);generators.advance(32);
    const last=owners.controllers.find(c=>c)!.actor;
    assert.equal(last.flags&0x200,0);
    assert.equal(random.index,oracle.index);
    enemies.discard(last);generators.advance(32);generators.advance(32);
    assert.equal(b.game.work[29],0);assert.equal(g.scriptFlags&0x200000,0);assert.equal(pool.lifecycle.size,0);

    map=new NativeMapCollision(mapBytes,1000);
    b.world.flags=0x100000;await commands.event(732);b.world.flags=0;
    const grenadeResource=contexts.events.find(e=>e.id===732)!.resource as NativeEventDataResource;
    const grenadeRow=grenadeResource.placements.find(p=>p.type==='character'&&p.group===2&&p.id===2)!;
    assert.equal(tables.characterByName(grenadeRow.name).id,12);
    const spawnGrenadeEnemy=await enemies.prepareGenerated(grenadeRow.data,grenadeRow.chunk,id=>preloader.prepare(id));
    const readsAfterPrepare=reader.sources.length;
    const grenadeEnemy=spawnGrenadeEnemy() as NativePoolActor;
    assert.ok(grenadeEnemy);
    assert.equal(grenadeEnemy.model!.channels[1],null);
    const motions=new NativeModelMotion(),pose=new NativeModelPose(pool),held=()=>[...pool.lifecycle.ordered()].filter(a=>a.id===43) as NativePoolActor[];
    const markers=new Set<number>();
    for(let i=0;i<480&&held().length<2;i++){
     const tick={integerDelta:32,floatingDelta:32,normalizedDelta:1};
     enemies.updateControllers(0,tick,pose,motions);
     for(const a of pool.lifecycle.ordered())motions.update(a.model as NativeActorModel,tick);
     const channel=grenadeEnemy.model!.channels[0]!;
     if(channel.flags&4&&channel.commands&0x0c000000)markers.add(channel.commands&0x0c000000);
    }
    assert.deepEqual([...markers],[0x0c000000]);
    assert.equal(grenadeEnemy.workView.getInt16(190,true),55);
    assert.deepEqual(held().map(a=>a.model!.i16(224)).sort((a,b)=>a-b),[29,45]);
    for(const grenade of held()){
     assert.equal(grenade.model!.parent,grenadeEnemy.model);
     assert.equal(grenade.model!.motionSet!.banks[0]!.id,48);
     const effect=[...pool.lifecycle.ordered()].find(a=>a.id===258&&a.model?.parent===grenade.model);
     assert.ok(effect);
    }
    assert.equal(reader.sources.length,readsAfterPrepare);
    enemies.discard(grenadeEnemy);
    assert.equal(pool.lifecycle.placedCount,0);assert.equal(pool.lifecycle.size,0);

    const attackRow=grenadeResource.placements.find(p=>p.type==='character'&&p.group===5&&p.id===1)!;
    const thrower=await enemies.create(attackRow.data,attackRow.chunk) as NativePoolActor;
    await preloader.prepare(1);
    const player=(await factory.createCharacter(1))!;
    owners.player=player;b.game.nativeBoot.playerModelId=1;
    bindNativePlayerMotionBanks(pool,player,characters,1);
    player.workView.setInt32(248,-1,true);
    const [gx,gy,gz]=thrower.model!.position;
    placement.place(player,[gx+7,gy,gz],0);placement.heading(player,Math.PI);placement.heading(thrower,0);
    thrower.workView.setFloat32(68,0,true);
    enemies.selectScriptSection(thrower,attackRow.data,1);
    const grenadeSolver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
    const tickProjectile=()=>{
     const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
     for(const a of pool.lifecycle.ordered()){
      if(!(a instanceof NativePoolActor)||!a.model||a===player)continue;
      if(a.physics&&a.model.parent===null){
       grenadeSolver.advance(a.physics,[],clock);
       for(let i=0;i<3;i++)a.model.position[i]=a.physics.position[i];
      }
      a.model.flags&=~0x1000;motions.update(a.model,clock);
     }
     enemies.updateControllers(0,clock,pose,motions);
    };
    const airborne=()=>held().filter(a=>a.model!.parent===null);
    for(let i=0;i<600&&airborne().length===0;i++)tickProjectile();
    assert.equal(thrower.workView.getInt16(190,true),13,'the real authored section selects a paired throw');
    assert.equal(airborne().length,2);
    assert.ok(sfx.includes(179));
    const thrown=airborne()[0]!,origin=[...thrown.model!.position];
    tickProjectile();assert.notDeepEqual([...thrown.model!.position],origin);
    enemies.discard(thrower);
    assert.ok(pool.lifecycle.owns(thrown),'flight remains in the world after the controller is removed');
    let fuseTicks=0,flashed=false;
    for(;fuseTicks<80&&airborne().length;fuseTicks++){
     // Put the player at the current flight position to exercise the native hit test.
     placement.place(player,[...thrown.model!.position],0);
     const capsules=refreshNativeActorBounds(player,{shapes:()=>[],volumes:()=>({count:0,ends:new Float32Array(player.bytes.buffer,256,6),radii:new Float32Array(player.bytes.buffer,72,1)}),evaluatePose:unexpected,bonePosition:unexpected});
     player.bytes[68]=capsules!.count;
     tickProjectile();
     flashed||=[...pool.lifecycle.ordered()].some(a=>a.id===258&&(a as NativePoolActor).model!.channels[0]!.clip===2);
    }
    assert.ok(flashed);
    assert.equal(fuseTicks,74);
    assert.equal(bursts.length,2);assert.ok(sfx.includes(180));
    assert.ok(particles.uses(resources.effects.get(150)!));
    assert.equal(pool.lifecycle.owns(thrown),false);
    assert.equal(player.u16(1370),8);
    assert.equal(player.hitSource,null,'a released thrower must not survive as a damage source');
    assert.ok(player.u16(1368)>0);
    const maximum=nativeMaximumHealth(params,b.game),playerCues:number[]=[],counterUpdates:number[]=[];
    b.game.changePlayerHealth(maximum,maximum);
    const playerUpdate=new NativePlayerUpdate(surfaceGlobals,b.game,params,NativeRandom.seeded(0),undefined,{actors:pool.lifecycle,motion:motions,collision:()=>map,
     playHitVoice:id=>playerCues.push(id),updateWeaponCounter:(_amount,selection)=>counterUpdates.push(selection)});
    playerUpdate.bindPose(pose);playerUpdate.update(player,{integerDelta:32,floatingDelta:32,normalizedDelta:1});
    assert.equal(b.game.playerHealth,Math.max(0,maximum-player.u16(1368)));
    assert.deepEqual(playerCues,[786]);assert.equal(counterUpdates.length,1);
    owners.player=null;factory.releaseAttachments(player);pool.lifecycle.release(player);
    assert.equal(pool.lifecycle.size,0);

    const victim=spawnGrenadeEnemy() as NativePoolActor;
    // The real front weak-point arc and health come from EVENT732's ENEMY64 row.
    placement.heading(victim,0);victim.workView.setFloat32(68,0,true);
    const [vx,vy,vz]=victim.model!.position;
    const hp=()=>victim.workView.getInt16(80,true),action=()=>victim.workView.getInt16(190,true);
    const damageClock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
    assert.ok(enemies.offerStandardHit(victim,[vx+2,vy,vz],[vx+.5,vy,vz],0,20,false));
    enemies.updateControllers(2,damageClock,pose,motions);
    assert.equal(action(),23);assert.ok([54,55].includes(victim.model!.channels[0]!.clip));
    tickProjectile();assert.equal(hp(),280);assert.equal(reactions.at(-1),0);
    assert.ok(enemies.offerStandardHit(victim,[vx+2,vy,vz],[vx+.5,vy,vz],2,20,false));
    enemies.updateControllers(2,damageClock,pose,motions);
    assert.deepEqual(reactions.slice(-2),[100,101]);
    let blastTarget:NativePoolActor|undefined;
    const sawDeathEffects=new Set<number>();
    for(let i=0;i<600&&pool.lifecycle.owns(victim);i++){
     if(!blastTarget&&action()===15){
      const targetRow=grenadeResource.placements.find(p=>p.type==='character'&&p.group===2&&p.id===4)!;
      blastTarget=await enemies.create(targetRow.data,targetRow.chunk) as NativePoolActor;
      placement.place(blastTarget,[vx+1,vy,vz],0);
      placement.heading(blastTarget,Math.fround(Math.PI));
      blastTarget.workView.setFloat32(68,Math.fround(Math.PI),true);
      const targets=refreshNativeActorBounds(blastTarget,{shapes:()=>[],volumes:()=>({count:0,ends:new Float32Array(blastTarget!.bytes.buffer,256,6),radii:new Float32Array(blastTarget!.bytes.buffer,72,1)}),evaluatePose:unexpected,bonePosition:unexpected});
      blastTarget.bytes[68]=targets!.count;
     }
     tickProjectile();enemies.updateControllers(2,damageClock,pose,motions);
     if(blastTarget&&pool.lifecycle.owns(blastTarget)&&blastTarget.workView.getInt16(190,true)===47){
      assert.ok(blastTarget.stageFlags&1);assert.ok(sfx.includes(50025));enemies.discard(blastTarget);
     }
     for(const id of [30,23])if(particles.uses(resources.effects.get(id)!))sawDeathEffects.add(id);
    }
    assert.ok(blastTarget);assert.equal(pool.lifecycle.owns(blastTarget),false);
    assert.deepEqual([...sawDeathEffects],[30,23]);
    assert.ok(sfx.includes(162));assert.deepEqual(experience,[[200,true]]);
    assert.deepEqual(defeats,[[victim,2]]);
    assert.equal(pool.lifecycle.owns(victim),false);
    assert.equal(pool.lifecycle.size,0);

    const stunned=spawnGrenadeEnemy() as NativePoolActor;
    placement.heading(stunned,0);stunned.workView.setFloat32(68,0,true);
    const [sx,sy,sz]=stunned.model!.position;
    const hit=(kind:number)=>enemies.offerStandardHit(stunned,[sx+2,sy,sz],[sx+.5,sy,sz],0,20,false,kind);
    const stunnedTick=()=>{tickProjectile();enemies.updateControllers(2,damageClock,pose,motions);};
    const stunnedAction=()=>stunned.workView.getInt16(190,true),stunnedHp=()=>stunned.workView.getInt16(80,true);
    const damage=(kind:number)=>Math.trunc(20*stunned.workView.getInt16(210+2*kind,true)/100);
    assert.ok(hit(1));enemies.updateControllers(2,damageClock,pose,motions);
    assert.equal(stunnedAction(),23);stunnedTick();assert.equal(stunnedHp(),300-damage(1));assert.equal(reactions.at(-1),1);
    for(let i=0;i<8;i++)stunnedTick();
    const nearby=spawnGrenadeEnemy() as NativePoolActor;
    placement.place(nearby,[sx+1,sy,sz],0);
    const capsules=refreshNativeActorBounds(nearby,{shapes:()=>[],
     volumes:()=>({count:0,ends:new Float32Array(nearby.bytes.buffer,256,6),radii:new Float32Array(nearby.bytes.buffer,72,1)}),
     evaluatePose:unexpected,bonePosition:unexpected});
    nearby.bytes[68]=capsules!.count;
    assert.ok(hit(2));enemies.updateControllers(2,damageClock,pose,motions);
    assert.equal(stunnedAction(),92);assert.equal(stunned.stageFlags&1,1);
    assert.equal(nearby.workView.getInt16(190,true),49);assert.equal(nearby.model!.channels[0]!.clip,51);
    enemies.discard(nearby);
    const antenna=pool.actors.find(a=>a.id===301&&pool.lifecycle.owns(a))!;
    assert.equal(antenna.model!.parent,stunned.model);
    for(let i=0;i<2*nativeEnemyShockTiming(combat,combatBase).duration+5&&stunnedAction()===92;i++)stunnedTick();
    assert.equal(stunnedAction(),67);assert.equal(stunned.stageFlags&1,0);
    assert.equal(stunnedHp(),300-damage(1)-damage(2));assert.equal(pool.lifecycle.owns(antenna),false);
    enemies.discard(stunned);assert.equal(pool.lifecycle.size,0);

    const launched=spawnGrenadeEnemy() as NativePoolActor;
    placement.heading(launched,0);launched.workView.setFloat32(68,0,true);
    const [lx,ly,lz]=launched.model!.position;
    surfaceGlobals.float(0x3173dc,lx+2);surfaceGlobals.float(0x3173e0,ly);
    const effectsBefore=bursts.length;
    assert.ok(enemies.offerStandardHit(launched,[lx+1,ly,lz],[lx+.5,ly,lz],0,20,false,3));
    enemies.updateControllers(2,damageClock,pose,motions);
    assert.equal(launched.workView.getInt16(190,true),47);
    assert.equal(reactions.at(-1),3);
    stunnedTick();assert.equal(launched.workView.getInt16(80,true),0);
    let dropped:NativePoolActor|undefined;
    for(let i=0;i<512&&!dropped;i++){stunnedTick();dropped=airborne()[0];}
    assert.ok(dropped,'the original launch or death sequence emits motion command 5');
    const dropLease=dropped.allocationGeneration,dropOrigin=[...dropped.model!.position];
    stunnedTick();assert.notDeepEqual([...dropped.model!.position],dropOrigin);
    let dropTicks=1;
    while(dropTicks<60&&pool.lifecycle.owns(dropped)&&dropped.allocationGeneration===dropLease){stunnedTick();dropTicks++;}
    assert.equal(dropTicks,54);assert.equal(pool.lifecycle.owns(dropped),false);assert.equal(bursts.length,effectsBefore);
    assert.ok(airborne().length>0,'later keys in the authored clip emit more dropped projectiles');
    enemies.discard(launched);
    for(let i=0;i<55&&airborne().length;i++)stunnedTick();
    assert.equal(pool.lifecycle.size,0);assert.equal(bursts.length,effectsBefore);

    await resources.effect(122);
    const cut=spawnGrenadeEnemy() as NativePoolActor,cutHp=cut.workView.getInt16(80,true);
    const [cx,cy,cz]=cut.model!.position;
    assert.ok(enemies.offerScissorHit(cut,[cx+2,cy,cz],[cx+.25,cy,cz],30,15));
    enemies.updateControllers(2,damageClock,pose,motions);
    assert.equal(cut.workView.getInt16(190,true),23);assert.equal(reactions.at(-1),122);
    assert.ok(particles.uses(resources.effects.get(122)!));
    enemies.updateControllers(0,{...damageClock},pose,motions);
    assert.equal(cut.workView.getInt16(80,true),cutHp-30);
    enemies.discard(cut);

    for(const lethal of [false,true]){
     const finished=spawnGrenadeEnemy() as NativePoolActor;
     const hp=()=>finished.workView.getInt16(80,true),action=()=>finished.workView.getInt16(190,true);
     const generation=finished.allocationGeneration,originalHp=hp();
     const [x,y,z]=finished.model!.position;
     const cuesBefore=sfx.length,effectsBefore=enemyEffects.length;
     assert.ok(enemies.offerFinisherHit(finished,generation,[x+2,y,z],lethal?originalHp:30));
     enemies.updateControllers(2,damageClock,pose,motions);
     assert.equal(action(),39);assert.equal(hp(),originalHp);
     assert.equal(finished.model!.channels[0]!.clip,nativeEnemyMotionClip(2,63));
     for(let n=0;n<8;n++)stunnedTick();
     assert.equal(action(),39);assert.equal(hp(),lethal?0:originalHp-30);
     assert.equal(enemyEffects.length,effectsBefore);
     enemies.releaseFinisherTarget(finished,generation-1);stunnedTick();assert.equal(action(),39);
     enemies.releaseFinisherTarget(finished,generation);stunnedTick();
     assert.equal(action(),lethal?25:26);
     if(!lethal){enemies.discard(finished);continue;}
     const states=new Set([action()]);
     for(let n=0;n<480&&pool.lifecycle.owns(finished);n++){
      stunnedTick();states.add(action());
     }
     assert.deepEqual([...states],[25,15,29]);
     assert.equal(pool.lifecycle.owns(finished),false);
     assert.deepEqual(enemyEffects.slice(effectsBefore),[30,23]);
     assert.ok(sfx.slice(cuesBefore).includes(50025)&&sfx.slice(cuesBefore).includes(162));
     assert.deepEqual(defeats.at(-1),[finished,2]);assert.deepEqual(experience.at(-1),[200,false]);
    }

    const controlled=spawnGrenadeEnemy() as NativePoolActor;
    const controlHero=factory.createResidentCharacter(1)!;
    owners.player=controlHero;
    const point:WorldPoint=[...controlled.model!.position];
    placement.place(controlHero,[point[0]+7,point[1],point[2]],0);
    const controlSlot=owners.controllers.findIndex(c=>c?.actor===controlled);
    assert.ok(enemies.offerStandardHit(controlled,[point[0]+2,point[1],point[2]],point,0,1,false,5));
    enemies.updateControllers(2,{...damageClock},pose,motions);
    assert.equal(owners.selectedController,controlSlot);
    assert.deepEqual(controlStyles,[2]);
    surfaceGlobals.word(0x7b92f0,128);
    const attackEdge=()=>{
     surfaceGlobals.word(0x80352e,128);
     tickProjectile();
     surfaceGlobals.word(0x80352e,0);
    };
    attackEdge();
    assert.equal(controlled.workView.getInt16(190,true),55,'empty hands select the original reload');
    for(let i=0;i<180&&controlled.workView.getInt16(190,true)!==0;i++)tickProjectile();
    assert.equal(held().length,2);
    attackEdge();
    assert.equal(controlled.workView.getInt16(190,true),12);
    for(let i=0;i<180&&airborne().length===0;i++)tickProjectile();
    assert.equal(airborne().length,1,'action 12 releases only the right-hand grenade');
    assert.equal(held().find(a=>a.model!.parent)?.model!.i16(224),29);
    const controlFlight=airborne()[0]!,target=spawnGrenadeEnemy() as NativePoolActor;
    const targetHp=target.workView.getInt16(80,true);
    enemies.releaseControl();
    enemies.discard(controlled);
    assert.equal(owners.selectedController,-1);
    assert.ok(pool.lifecycle.owns(controlFlight));
    const beforeControlBurst=bursts.length;
    for(let i=0;i<80&&bursts.length===beforeControlBurst;i++){
     const center:WorldPoint=[...controlFlight.model!.position];
     placement.place(target,center,0);
     target.bytes[68]=1;target.float(72,.2);
     center.forEach((n,i)=>{target.float(256+4*i,n);target.float(268+4*i,n);});
     stunnedTick();
    }
    assert.equal(bursts.length,beforeControlBurst+1);
    assert.equal(pool.lifecycle.owns(controlFlight),false);
    assert.equal(target.workView.getInt16(190,true),47,'the airborne grenade retains its enemy-facing attack mask after control ends');
    stunnedTick();
    assert.ok(target.workView.getInt16(80,true)<targetHp);
    enemies.discard(target);
    owners.player=null;factory.releaseAttachments(controlHero);pool.lifecycle.release(controlHero);

    map=new NativeMapCollision(landingMapBytes,1000);
    b.world.flags=0x100000;await commands.event(765);b.world.flags=0;
    const landingResource=contexts.events.find(e=>e.id===765)!.resource as NativeEventDataResource;
    const landingRow=landingResource.placements.find(p=>p.type==='character'&&p.group===5&&p.id===1)!;
    const dropping=await enemies.create(landingRow.data,landingRow.chunk) as NativePoolActor;
    const body=dropping.physics!,droppingModel=dropping.model!,channel=droppingModel.channels[0]!;
    const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
    const seen=new Set<number>();
    for(let i=0;i<240&&!seen.has(42);i++){
     const tick={integerDelta:32,floatingDelta:32,normalizedDelta:1};
     solver.advance(body,[],tick);
     droppingModel.position[2]=body.position[2];droppingModel.flags&=~0x1000;
     motions.update(droppingModel,tick);
     enemies.updateControllers(0,tick,pose,motions);
     if(dropping.workView.getInt16(190,true)===77)seen.add(channel.clip);
    }
    assert.ok(seen.has(41));assert.ok(seen.has(42));
    assert.equal(body.flags&1,0);
    assert.equal(droppingModel.position[2],body.groundHeight);
    enemies.discard(dropping);
    assert.equal(pool.lifecycle.size,0);
   }finally{generators.clear();enemies.clearProjectiles();for(const c of owners.controllers)if(c)enemies.discard(c.actor);await contexts.pop();}
  }
 }finally{await reader.close();}
});

test('Steam EVENT1128 places the Big Bang controller and runs the authored first attack',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(asset=>asset.path));
  const [maps,events,characters,models,effects,tuning,kotodama,params]=await Promise.all(
   ['maps','event','character','pchr','ptcl','enemy','kotodama','params'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),{b,g,h,contexts}=fixture(1,0,{},name=>read('data/_scr/ha/'+name));
  const event=new NativeEventFile(await read('data/_evt/'+tables.event(1128).file));
  const mapTrack=event.animationTracks().find(track=>track[0]?.type==='OBJTYP_DSOMAP')!;
  const mapId=new NativeMapTable(maps).eventMapId(nativeEventMapName(mapTrack[0].data));
  assert.equal(mapId,107);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(mapId).file),1000);
  const record=event.placements().find(row=>row.type==='character'&&tables.characterByName(row.name).id===81)!;
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const owners={player:null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
  const stateExit=new Map<number,(actor:NativeWorldActor)=>void>();
  const pool=new NativeActorPool(resources,owners,{worldFlags:()=>0,scale:()=>1,stateExit,releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
  const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
  const unexpected=()=>assert.fail('Unexpected player boot callback');
  const preloader=new NativeCharacterPreloader(characters,resources,state);
  const factory=new NativePlayerCreation(characters,pool,placement,{worldFlags:()=>0,initialPosition:()=>record.position,
   modelVisibility:()=>0,preload:id=>preloader.prepare(id),work22:()=>0,
   update:unexpected,enterState1:unexpected,motionBanks:(actor,bank)=>{bindNativePlayerMotionBanks(pool,actor,characters,bank);},camera:unexpected});
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  globals.byte(0x7eaac4,1);
  const data=new NativeKotodamaReset(kotodama);data.reset(b.game);
  const random=NativeRandom.seeded(9),particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random);
  const pose=new NativeModelPose(pool),motion=new NativeModelMotion(),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const parameters=new DataView(params.buffer,params.byteOffset,params.byteLength),cues:number[]=[],flags:number[]=[];
  const armSurface=new NativeBigBangImpact();
  let bombVolume:(()=>number)|undefined,bombLoopStops=0;
  const distortion=new NativeScreenDistortion();
  const scissorImpacts:WorldPoint[]=[];let scissorRecharges=0;
  const cameraInput=new NativeCameraInput(globals,()=>3,{frame:0,sampledFrame:0,x:0,y:0,width:1,height:1,sensitivity:5,captured:false},null);
  const camera=new NativePlayerCamera(globals,actors.players,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>1,cameraInput);
  let enemyUpdates=true,restoredArenaViews=0;
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning,
   enemyEffect:(id,position,heading)=>{
    assert.equal(id,122);scissorImpacts.push(position);
    return particles.start(resources.effects.get(id)!,position,heading);
   },scissorCharge:()=>{scissorRecharges++;},
   bigBang:{globals,motion,pose:()=>pose,params:parameters,paramBase:Number(parameters.getBigUint64(24,true)),random,
    enableRanges:()=>publishNativeShotRanges(globals,data,1),flag:id=>flags.push(id),cue:id=>cues.push(id),armSurface,
    weakPointSurface:actor=>armSurface.start(actor),bombLoop:volume=>{bombVolume=volume;return {stop:()=>bombLoopStops++};},
    retreatSurface:actor=>armSurface.startRetreat(actor),
    bombEnabled:()=>enemyUpdates,restoreInteractionView:()=>{camera.restorePublishedHistory();restoredArenaViews++;},
    landingDistortion:kind=>distortion.start([.5,.5],[32/960,32/544],2,kind==='defeat'?1:12,kind==='defeat'?90:8,18,235),
    effect:(id,position,size)=>particles.start(resources.effects.get(id)!,position,0,size)}});
  const lin=decodeLin(await read('data/_scr/ha/e84_203_005.lin'));
  const eventPath='data/_evt/'+tables.event(1128).file;
  let usePrepared=false;
  await contexts.pop();h.commit([84,203,5],lin);contexts.attachCurrent(lin);
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   async path=>usePrepared&&path===eventPath?prepareEventArtifact(await read(path)):read(path),
   {create:unexpected,tag:tagNativePlacedActor},null);
  const challenge=new NativeTowerChallenge(pool,g,globals,b.game.flags,()=>map,()=>player,()=>false,()=>false);
  commands.bindTowerChallenge({owner:challenge,clock:()=>clock,bigBang:resource=>enemies.beginBigBangArena(resource)});
  b.world.flags=0x100000;await commands.event(1128);b.world.flags=0;
  await resources.model(1);
  const player=pool.allocate(1)!;
  player.characterId=1;globals.word(0x7b9364,1);
  actors.players.player=player;
  placement.place(player,[0,-29,-45],0);
  try{
   await factory.prepareCharacter(81);
   const boss=await enemies.create(record.data,record.index);
   assert.ok(boss instanceof NativePoolActor);
   const vm=new LinMachine(lin,{host:commands,work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared'});
   vm.enterBorrowed(1219);
   const start=vm.step();
   assert.equal(start.kind,'continue',JSON.stringify(start));
   assert.equal(vm.pc,1229);
   assert.ok(challenge.hasArena);
   const hazards=[...actors.ordered()].filter(actor=>actor.id>=317&&actor.id<=319);
   assert.equal(hazards.length,3);
   assert.ok(hazards.every(a=>a.model!.flags&1));
   const work=boss.workView,head=boss.attachments[0]!.model!,glasses=boss.attachments[1]!.model!;
   const marker=[...actors.ordered()].find(actor=>actor.id===320)!;
   assert.equal(actors.players.controllers[0]?.actor,boss);
   assert.equal(actors.players.controllers[0]?.cameraActor?.(),boss);
   assert.equal(actors.placedCount,1);
   assert.equal(boss.eventPlacement,record.data);
   assert.equal(boss.stateId,0);
   assert.equal(work.getInt16(96,true),30000);assert.equal(work.getInt16(98,true),30000);
   assert.equal(globals.readDword(0x7ebbc4)&5,5);
   for(let i=0;i<8;i++)assert.equal(globals.readFloat(0x317370+4*i),Math.fround(data.value(96+4*i)*Math.fround(.01)));
   assert.equal(marker.model!.parent,head);assert.ok(marker.model!.flags&1);
   assert.equal(glasses.parent,head);assert.equal(glasses.u16(224),1);
   assert.ok(boss.model!.motionSet);assert.ok(boss.model!.channels[1]);
   let defeatBody:NativePoolActor|undefined;
   let bombPhysics=false;
   const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
   const publishBounds=(actor:NativePoolActor)=>{
    const model=actor.model!,body=actor.physics!;
    const shapes=Array.from({length:body.view.getInt32(1584,true)},(_,i)=>({
     boneA:body.i16(112+4*i),boneB:body.i16(114+4*i),radius:body.f32(1400+4*i),
     localA:body.point(296+24*i),localB:body.point(308+24*i),
    }));
    const bounds=refreshNativeActorBounds(actor,{shapes:()=>shapes,volumes:()=>({
     count:0,ends:new Float32Array(actor.bytes.buffer,256,46*6),radii:new Float32Array(actor.bytes.buffer,72,46)}),
     evaluatePose:()=>pose.evaluate(model,clock),bonePosition:(_model,bone,out,at)=>pose.bonePosition(model,bone,out,at)})!;
    actor.bytes[68]=bounds.count;return bounds;
   };
   const tick=()=>{
    for(const actor of pool.actors)if(actor.serial&&!(actor.stageFlags&0x10))actor.update?.(actor,clock);
    challenge.update(clock.integerDelta);
    enemies.updateControllers(0,clock,pose,motion);
    if(defeatBody){
     const body=defeatBody.physics!;
     solver.advance(body,[],clock);
     for(let i=0;i<3;i++)defeatBody.model!.position[i]=body.position[i];
    }
    for(const actor of pool.actors)if(actor.serial&&actor.model){
     if(bombPhysics&&actor.id===84&&actor.physics){
      solver.advance(actor.physics,[],clock);
      for(let i=0;i<3;i++)actor.model.position[i]=actor.physics.position[i];
     }
     actor.model.flags&=~0x1000;
     motion.update(actor.model,clock);
     if(bombPhysics&&actor.physics&&[1,84,118,119,121,122].includes(actor.id))publishBounds(actor);
    }
    challenge.stage(clock.integerDelta);
    armSurface.advance(.5,pose,clock);
    distortion.advance(.5);
   };
   tick();
   assert.equal(work.getUint16(144,true),1);
   assert.equal(boss.model!.channels[0]!.clip,100);
   for(let i=0;i<59;i++)tick();
   assert.equal(work.getInt16(148,true),1888);
   assert.equal(cues.length,0);
   tick();
   assert.equal(work.getUint16(144,true),3);assert.equal(work.getUint8(154),0);
   assert.deepEqual(cues,[565]);
   assert.ok(particles.uses(resources.effects.get(153)!));
   for(let i=0;i<59;i++)tick();
   assert.equal(work.getUint8(118),0);
   tick();
   assert.equal(boss.model!.channels[0]!.clip,108);assert.equal(work.getUint8(118),4);
   const beams=[...actors.ordered()].filter((actor):actor is NativePoolActor=>actor instanceof NativePoolActor&&actor.id===322);
   assert.equal(beams.length,2);
   assert.ok(beams.every(actor=>actor.model!.flags&1));
   assert.deepEqual(cues,[565,575]);
   const glassesResource=glasses.resource!.model;
   assert.ok('uvAnimation' in glassesResource&&glassesResource.uvAnimation);
   const material=glassesResource.uvAnimation;
   const oldU=material.offsets[2];
   for(let i=0;i<7;i++)tick();
   assert.equal(material.offsets[2],oldU);
   assert.equal(work.getInt16(116,true),32);
   tick();
   assert.equal(work.getUint8(119),2);
   assert.equal(glasses.bytes[217],10);
   assert.equal(material.offsets[2],.75);
   const gpuCalls:[string,...unknown[]][]=[],materialGl=new Proxy({},{get(_target,key:string){
    if(key===key.toUpperCase())return key;
    if(key.startsWith('create'))return ()=>({key});
    if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
    if(key==='getUniformLocation')return (_program:unknown,name:string)=>name;
    return (...args:unknown[])=>{gpuCalls.push([key,...args]);};
   }}) as WebGL2RenderingContext;
   const materialRenderer=new Renderer3D(materialGl),world=new World3D(materialRenderer);
   const part=glassesResource.primitives[0],textureResource=glasses.resource!.textures[part.textureSlot].resource;
   const texture=materialRenderer.uploadTexture(textureResource as unknown as TexImageSource);
   const glassesView=new CharacterObject(world,glassesResource,1,new Map([[part.textureSlot,texture]]),true);
   const beamSubmission={...glassesView.instances[0]};
   const matrix=identityMatrix();
   const drawGlasses=(frame:number,alpha:number)=>{
    const instance=glassesView.instances[0];
    prepareNativeModelMaterial(instance,glasses,part);
    assert.ok(instance.style,JSON.stringify([glasses.u32(248).toString(16),part.flags,part.uvGroup,part.materialFlags,part.textureSlots]));
    pose.evaluate(glasses,clock);
    glassesView.prepareWorldPose((palette,output)=>pose.renderPalette(glasses,palette,output));
    glassesView.prepareMaterialUvs(frame,32,!!(glasses.bytes[144]&0x20));
    world.prepare();
    gpuCalls.length=0;
    assert.equal(world.render(matrix).skinnedDraws,1);
    const draw=gpuCalls.findIndex(([name])=>name==='drawElements');
    assert.ok(draw>=0);
    assert.deepEqual(gpuCalls.slice(0,draw).findLast(([name])=>name==='blendFuncSeparate'),
     ['blendFuncSeparate','SRC_ALPHA','ONE','ONE','ZERO']);
    assert.deepEqual(gpuCalls.slice(0,draw).findLast(([name])=>name==='depthMask'),['depthMask',true]);
    assert.deepEqual(gpuCalls.slice(0,draw).findLast(([name,location])=>name==='uniform4f'&&location==='tint'),
     ['uniform4f','tint',1,1,1,alpha]);
    const offsets=gpuCalls.slice(0,draw).findLast(([name])=>name==='uniform2fv')?.[2];
    assert.ok(offsets instanceof Float32Array);
    assert.equal(offsets[2],.75);
    assert.ok(gpuCalls.slice(draw).some(([name,location,value])=>name==='uniform1i'&&location==='preserveZeroAlpha'&&value===0));
   };
   try{
    drawGlasses(0,10/128);
    for(let i=0;i<8;i++){tick();material.advance(i,32);}
    assert.equal(work.getInt16(116,true),0);
    assert.equal(glasses.bytes[217],110);
    assert.equal(material.offsets[2],.75,'native UV animation does not overwrite the held atlas selection');
    drawGlasses(8,110/128);
    glasses.bytes[217]=128;drawGlasses(9,0);glasses.bytes[217]=110;
   }finally{
    glassesView.destroy();
    materialRenderer.releaseTexture(texture);
    world.dispose();materialRenderer.dispose();
   }
   const publishPlayerBounds=()=>{
    player.flags|=1;
    const body=player.physics!;
    const shapes=Array.from({length:body.view.getInt32(1584,true)},(_,i)=>({
     boneA:body.i16(112+4*i),boneB:body.i16(114+4*i),radius:body.f32(1400+4*i),
     localA:body.point(296+24*i),localB:body.point(308+24*i),
    }));
    player.model!.flags&=~0x1000;
    const bounds=refreshNativeActorBounds(player,{shapes:()=>shapes,volumes:()=>({
     count:0,ends:new Float32Array(player.bytes.buffer,256,46*6),radii:new Float32Array(player.bytes.buffer,72,46)}),
     evaluatePose:()=>pose.evaluate(player.model!,clock),
     bonePosition:(_model,bone,out,at)=>pose.bonePosition(player.model!,bone,out,at)})!;
    player.bytes[68]=bounds.count;
   };
   const placeInAttack=()=>{
    const model=boss.model!,arm=boss.attachments[2]!.model!;
    pose.evaluate(model,clock);pose.evaluate(arm,clock);
    const from=pose.bonePoint(model,0,[0,3.6,0]),to=pose.bonePoint(arm,0,[0,-1.75,0]);
    placement.place(player,[(from[0]+to[0])*.5,(from[1]+to[1])*.5,(from[2]+to[2])*.5],0);
    publishPlayerBounds();
   };
   let steps=0;
   while(!cues.includes(576)&&steps++<300){placeInAttack();tick();}
   assert.ok(cues.includes(576),'the real motion bank emits the attack marker');
   assert.ok(particles.uses(resources.effects.get(160)!));
   assert.ok(globals.readDword(0x802d24)>0);
   assert.equal(player.u16(36),1);
   assert.equal(player.u16(1368),1);assert.equal(player.u16(1370),8);
   assert.equal(player.hitSource?.actor,boss);
   work.setUint8(114,1); // Isolate the first damage-smoke cadence with the actual PTCL177.
   tick();
   assert.ok(cues.includes(1174));assert.ok(particles.uses(resources.effects.get(177)!));
   assert.ok(work.getInt16(184,true)>0);assert.ok(work.getInt16(186,true)>0);
   tick();
   assert.equal(cues.filter(id=>id===1174).length,1);
   let laserTicks=0,sawExposure=false,sawBeamFade=false;
   while(work.getUint16(144,true)===3&&laserTicks++<720){
    tick();
    sawExposure||=work.getUint8(120)===4;
    const beam=beams.find(actor=>actors.owns(actor)&&actor.model&&!(actor.model.flags&1))?.model;
    if(beam&&!sawBeamFade&&beam.bytes[217]>1){
     const mesh=beam.resource!.model;
     assert.ok('primitives' in mesh);
     assert.equal(mesh.primitives[0].uvGroup,0);
     prepareNativeModelMaterial(beamSubmission,beam,mesh.primitives[0]);
     assert.equal(beamSubmission.style?.blend,'source-alpha-additive');
     assert.equal(beamSubmission.tint[3],beam.bytes[217]/128);
     sawBeamFade=true;
    }
   }
   assert.ok(sawExposure);
   assert.ok(sawBeamFade);
   assert.equal(work.getUint16(144,true),1,'the authored end clip returns to the idle selector');
   assert.ok(beams.every(actor=>!actors.owns(actor)));
   for(let i=0;i<8;i++)tick();
   assert.equal(material.offsets[2],.625);
   assert.equal(work.getUint8(119),0);
   let sweepTicks=0;
   while(work.getUint16(144,true)!==4&&sweepTicks++<65)tick();
   assert.equal(work.getUint16(144,true),4);
   assert.equal(work.getInt16(148,true),1920);
   assert.ok(particles.uses(resources.effects.get(155)!));
   for(let i=0;i<59;i++)tick();
   assert.equal([...actors.ordered()].some(actor=>actor.id===309),false);
   tick();
   const sweep=[...actors.ordered()].find(actor=>actor.id===309);
   assert.ok(sweep instanceof NativePoolActor);
   assert.equal(sweep.model!.flags&0x41,0x41);
   assert.equal(sweep.model!.scaleZ,100);
   assert.equal(work.getUint8(118),2);
   const sweepModel=sweep.model!.resource!.model;
   assert.ok('uvAnimation' in sweepModel&&sweepModel.uvAnimation);
   assert.equal(sweepModel.uvAnimation.offsets[2],.25);
   assert.equal(sweep.model!.position[2],Math.fround(player.model!.position[2]+1));
   assert.equal(sweep.workView.getInt16(28,true),1440);
   for(let i=0;i<45;i++)tick();
   assert.equal(sweep.workView.getInt16(28,true),0);
   assert.ok(particles.uses(resources.effects.get(157)!));
   const clips=new Set<number>();
   sweepTicks=0;
   let ribbons=challenge.frameRibbons;
   while(!cues.includes(569)&&sweepTicks++<320){
    tick();
    if(challenge.frameRibbons.length>ribbons.length)ribbons=challenge.frameRibbons;
   }
   assert.ok(cues.includes(567)&&cues.includes(568)&&cues.includes(569));
   assert.equal(ribbons.length,63);
   assert.ok(ribbons[0].alpha>ribbons.at(-1)!.endAlpha);
   assert.ok(ribbons.every(work=>work.positions.length===12&&work.positions[2]===Math.fround(-7.45)));
   const calls:string[]=[],gl=new Proxy({},{get(_target,key:string){
    if(key===key.toUpperCase())return key;
    if(key.startsWith('create'))return ()=>({key});
    if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
    if(key==='getUniformLocation')return (_program:unknown,name:string)=>name;
    return ()=>{calls.push(key);};
   }}) as WebGL2RenderingContext;
   const renderer=new Renderer3D(gl);
   try{
    assert.equal(renderer.drawWorldRibbons(ribbons),63);
    assert.equal(calls.filter(call=>call==='drawElements').length,63);
   }finally{renderer.dispose();}
   assert.ok(particles.uses(resources.effects.get(178)!));
   assert.ok(hazards.every(a=>!(a.model!.flags&1)));
   player.word(36,0);
   tick();
   assert.equal(player.u16(1370),9);
   assert.equal(player.hitSource?.actor,boss);
   while(work.getUint16(144,true)===4&&sweepTicks++<660){clips.add(boss.model!.channels[0]!.clip);tick();}
   assert.equal(work.getUint16(144,true),1);
   assert.ok([...clips].some(clip=>clip===136||clip===137));
   assert.ok([...clips].some(clip=>clip===138||clip===139));
   assert.ok(hazards.every(a=>a.model!.flags&1));
   const shots=new NativePlayerShots(pool,globals,data,particles,placement,id=>cues.push(id),id=>cues.push(id),id=>flags.push(id),random,
    nativeBigBangTuning(parameters,Number(parameters.getBigUint64(24,true))));
   await Promise.all([resources.model(4),resources.model(256),shots.prepare()]);
   const weapon=pool.allocate(4,1)!;
   const probe=pool.allocateBody()!;probe.halfX=.2;globals.aimingBody=probe;
   globals.byte(0x317360,1);globals.float(0x317398,4);globals.float(0x31739c,4);globals.float(0x317378,40);globals.float(0x31737c,40);
   const hpBeforeBomb=work.getInt16(96,true);
   try{
    placement.place(player,[0,-21,-7.5],0);
    for(let i=0;i<85&&work.getUint16(144,true)!==10;i++)tick();
    assert.equal(work.getUint16(144,true),10);
    const bomb=[...actors.ordered()].find(a=>a.id===84);
    assert.ok(bomb instanceof NativePoolActor);
    const decoration=[...actors.ordered()].find(a=>a.id===270)!;
    assert.ok(bomb.model!.parent===boss.attachments[2]!.model);
    assert.ok(decoration.model!.parent===bomb.model);assert.equal(bomb.physics!.flags&0x80,0x80);
    for(let i=0;i<900&&bomb.model!.parent;i++)tick();
    assert.equal(bomb.model!.parent===null,true,JSON.stringify({clip:boss.model!.channels[0]!.clip,stage:work.getUint16(152,true)}));
    assert.equal(bomb.flags&0x4400,0x4400);
    assert.ok(flags.includes(1483));assert.ok(cues.includes(570)&&cues.includes(571));
    assert.ok(bombVolume&&bombVolume()>=5&&bombVolume()<=100);
    bombPhysics=true;
    for(let i=0;i<20&&actors.owns(bomb);i++)tick();
    assert.ok(actors.owns(bomb));
    const shellBounds=publishBounds(bomb);
    const target=[shellBounds.ends[0],shellBounds.ends[1],(shellBounds.ends[2]+shellBounds.ends[5])/2];
    for(let i=0;i<3;i++){globals.float(0x317340+4*i,target[i]-(i===0?.15:0));globals.float(0x317350+4*i,target[i]+(i===0?2:0));}
    for(const selection of [2,3]){
     weapon.word(1370,selection);shots.fire(weapon,false,pose,clock);
     for(const projectile of pool.actors)if(projectile.serial&&projectile.id===256)projectile.update!(projectile,clock);
     shots.collide(solver,[],clock,{game:b.game,enemies});
     assert.equal(bomb.u16(1370),selection);assert.equal(bomb.u16(36),1);
     shots.clear();
     if(selection===2)tick();
    }
    for(let i=0;i<300&&actors.owns(bomb);i++)tick();
    assert.equal(actors.owns(bomb),false);assert.equal(actors.owns(decoration),false);
    assert.equal(work.getInt16(96,true),hpBeforeBomb-1000);
    assert.ok(cues.filter(id=>id===574).length>=2&&cues.includes(573));
    assert.equal(bombLoopStops,1);assert.ok(particles.uses(resources.effects.get(159)!));
    const bombClips=new Set<number>();
    for(let i=0;i<460&&work.getUint16(144,true)===10;i++){bombClips.add(boss.model!.channels[0]!.clip);tick();}
    assert.ok(bombClips.has(107));assert.equal(work.getUint16(144,true),1);
    // Select the authored bomb turn again to isolate the unreflected collision path.
    work.setUint16(122,2,true);
    for(let i=0;i<85&&work.getUint16(144,true)!==10;i++)tick();
    const unreflected=[...actors.ordered()].find(a=>a.id===84);
    assert.ok(unreflected instanceof NativePoolActor);
    for(let i=0;i<900&&unreflected.model!.parent;i++)tick();
    assert.equal(unreflected.model?.parent,null);
    player.word(36,0);player.word(1368,0);player.stageFlags&=~9;
    placement.place(player,[...unreflected.model!.position],0);publishPlayerBounds();
    tick();
    assert.equal(player.u16(36),1);assert.equal(player.u16(1368),1);assert.equal(player.u16(1370),8);
    assert.ok(player.hitSource?.actor===unreflected);
    assert.equal(actors.owns(unreflected),false);assert.equal(bombLoopStops,2);

    defeatBody=boss;
    placement.place(player,[0,-21,-7.5],0);
    const retreats=new Set<number>(),retreatClips=new Set<number>();
    const basePosition=[...boss.physics!.position];
    let maximumHeight=basePosition[2],retreatDistortion=0,sawWarning=false;
    for(let i=0;i<1800;i++){
     tick();
     const action=work.getUint16(144,true);
     if(action===5||action===6){
      retreats.add(action);retreatClips.add(boss.model!.channels[0]!.clip);
      maximumHeight=Math.max(maximumHeight,boss.physics!.position[2]);
      retreatDistortion=Math.max(retreatDistortion,distortion.work?.opacity??0);
      sawWarning||=armSurface.forModel(boss.model!)?.bands?.[0]===54;
     }
     if(retreats.has(6)&&action===1)break;
    }
    assert.deepEqual([...retreats],[5,6]);
    assert.deepEqual([...retreatClips],[112,113,114,115,116,117]);
    assert.ok(maximumHeight>basePosition[2]+1&&sawWarning);
    assert.equal(retreatDistortion,235/255);assert.ok(particles.uses(resources.effects.get(156)!));
    assert.deepEqual([...boss.physics!.position].slice(0,2),basePosition.slice(0,2));

    // Select the low-health column of the same authored attack row.
    const parameterBase=Number(parameters.getBigUint64(24,true));
    work.setInt16(96,work.getInt16(98,true)-parameters.getInt32(parameterBase+5484,true)-1,true);
    work.setUint16(122,3,true);
    const sideActions=new Set<number>();
    let sideBombs:NativePoolActor[]=[];
    for(let i=0;i<1800;i++){
     tick();
     const action=work.getUint16(144,true);
     if(action>=7&&action<=9)sideActions.add(action);
     if(action===8){
      sideBombs=[...actors.ordered()].filter((a):a is NativePoolActor=>a instanceof NativePoolActor&&a.id===84);
      sideBombs.sort((a,b)=>a.physics!.position[0]-b.physics!.position[0]);
      break;
     }
    }
    assert.deepEqual([...sideActions],[7,8]);assert.equal(sideBombs.length,2);
    assert.deepEqual(sideBombs.map(shell=>shell.physics!.position[0]),[-.5,.5]);
    assert.ok(sideBombs.every(shell=>shell.model?.parent===boss.attachments[2]!.model));
    // Keep the two free-flight samples clear of the actual arena's lower floor.
    // The boss still releases both actors with its own original clip 119 marker.
    const launchReturnPosition:[number,number,number]=[...boss.physics!.position];
    defeatBody=undefined;
    placement.place(boss,[basePosition[0],basePosition[1],30],0);
    for(let i=0;i<900&&sideBombs.some(shell=>shell.model?.parent);i++)tick();
    assert.ok(sideBombs.every(shell=>shell.model?.parent===null&&(shell.flags&0x4400)===0x4400));
    const launchZ=sideBombs.map(shell=>shell.physics!.position[2]);
    tick();
    assert.ok(sideBombs.every(shell=>actors.owns(shell)));
    assert.notEqual(sideBombs[0].physics!.position[2]-launchZ[0],sideBombs[1].physics!.position[2]-launchZ[1]);
    placement.place(boss,launchReturnPosition,0);
    defeatBody=boss;
    const exposeClips=new Set<number>(),returnTuning=nativeBigBangTuning(parameters,parameterBase);
    let weakPointChanged=false,secondWeakPointHit=false,exposedWait=0;
    for(let i=0;i<1500;i++){
     tick();const action=work.getUint16(144,true);
     if(action===9){
      sideActions.add(action);exposeClips.add(boss.model!.channels[0]!.clip);
      if(!weakPointChanged&&work.getUint8(120)&&work.getUint8(118)===1){
       const needed=parameters.getInt32(parameterBase+5492,true);
       for(let hit=0;hit<needed;hit++)assert.equal(applyNativeBigBangWeakPoint(boss,1,1,returnTuning,id=>flags.push(id)),true);
       weakPointChanged=true;
      }else if(!secondWeakPointHit&&work.getUint8(120)&&work.getUint8(118)===3){
       assert.equal(applyNativeBigBangWeakPoint(boss,3,1,returnTuning,id=>flags.push(id)),true);
       secondWeakPointHit=true;
      }
      if(boss.model!.channels[0]!.clip===133)exposedWait=Math.max(exposedWait,work.getInt16(148,true));
     }
     if(sideActions.has(9)&&action===1)break;
    }
    assert.deepEqual([...sideActions],[7,8,9]);assert.equal(work.getUint16(144,true),1);
    assert.ok(weakPointChanged&&secondWeakPointHit);
    assert.deepEqual([...exposeClips],[116,132,133,134]);assert.equal(exposedWait,3840);
    for(let i=0;i<780&&sideBombs.some(shell=>actors.owns(shell));i++){
     for(const shell of sideBombs)if(actors.owns(shell))shell.update?.(shell,clock);
    }
    assert.ok(sideBombs.every(shell=>!actors.owns(shell)));assert.equal(bombLoopStops,4);
   }finally{bombPhysics=false;shots.clear();pool.releaseBody(probe);globals.aimingBody=null;actors.release(weapon);}
   defeatBody=undefined;
   enemies.discard(boss);
   assert.equal(actors.placedCount,0);assert.equal(actors.players.controllerCount,0);
   assert.ok([boss,marker,sweep,...beams].every(actor=>!actors.owns(actor)));
   assert.ok(hazards.every(actor=>!actors.owns(actor)));
   assert.deepEqual(flags,[1483]);
   usePrepared=true;
   const preparedLin=readPreparedLin(prepareLinArtifact(lin.data));
   await contexts.pop();h.commit([84,203,5],preparedLin);contexts.attachCurrent(preparedLin);
   b.world.flags=0x100000;await commands.event(1128);b.world.flags=0;
   globals.byte(0x7eaac4,0);
   const easy=await enemies.create(record.data,record.index);
   assert.ok(easy instanceof NativePoolActor);
   assert.equal(easy.workView.getInt16(96,true),15000);
   const preparedVm=new LinMachine(preparedLin,{host:commands,work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared'});
   preparedVm.enterBorrowed(1219);
   assert.equal(preparedVm.step().kind,'continue');
   assert.equal(preparedVm.pc,1229);
   assert.equal(challenge.hasArena,true);
   let easyTicks=0;
   while(easy.workView.getUint8(118)!==2&&easyTicks++<900)tick();
   assert.equal(easy.workView.getUint16(144,true),4);
   tick();
   const sweepBeforeStagger=[...actors.ordered()].find(actor=>actor.id===309)!;
   const parametersBase=Number(parameters.getBigUint64(24,true));
   const damage=nativeBigBangTuning(parameters,parametersBase);
   const threshold=damage.reactionThresholds.find(value=>value>0&&value<15000);
   assert.ok(threshold);
   assert.equal(applyNativeBigBangWeakPoint(easy,2,threshold,damage,id=>flags.push(id)),true);
   tick();
   assert.equal(easy.workView.getUint16(144,true),13);
   assert.equal(easy.model!.channels[0]!.clip,126);
   assert.equal(actors.owns(sweepBeforeStagger),false);
   enemies.discard(easy);
   flags.length=0;
   globals.byte(0x7eaac4,1);
   const staggered=await enemies.create(record.data,record.index);
   assert.ok(staggered instanceof NativePoolActor);
   const state=staggered.workView,model=staggered.model!,channel=model.channels[0]!;
   const indicator=[...actors.ordered()].find(actor=>actor.id===320)!.model!;
   let ticks=0;
   while(channel.clip!==110&&ticks++<720)tick();
   assert.equal(channel.clip,110);
   tick();
   assert.equal(applyNativeBigBangWeakPoint(staggered,0,threshold,damage,id=>flags.push(id)),true);
   assert.ok(state.getInt8(113)>0);
   tick();
   assert.equal(state.getUint16(144,true),14);
   assert.equal(state.getUint8(125),1);
   assert.ok(state.getInt8(113)<0);
   assert.equal(flags.filter(id=>id===1482).length,1);
   assert.ok(staggered.stageFlags&1);assert.equal(indicator.flags&1,0);
   const staggerClips=new Set<number>();
   ticks=0;
   while(state.getUint16(144,true)===14&&ticks++<840){staggerClips.add(channel.clip);tick();}
   assert.equal(state.getUint16(144,true),1);
   for(const clip of [127,128,129])assert.ok(staggerClips.has(clip));
   assert.ok(cues.includes(1175));
   assert.equal(staggered.stageFlags&1,0);assert.ok(indicator.flags&1);
   let counterTicks=0;
   while(state.getUint16(144,true)!==11&&counterTicks++<70)tick();
   assert.equal(state.getUint16(144,true),11);
   assert.equal(channel.clip,120);
   const arm=staggered.attachments[2]!.model!;
   assert.ok(arm.u32(248)&0x40000);
   counterTicks=0;
   while(channel.clip===120&&counterTicks++<240)tick();
   assert.equal(channel.clip,121);
   assert.ok(cues.includes(581));assert.ok(particles.uses(resources.effects.get(161)!));
   const pulse=armSurface.forModel(arm);
   assert.deepEqual(pulse?.bands,[.5,5.5]);
   assert.equal(pulse?.color[3],.25);
   assert.equal(armSurface.forModel(staggered.model!),undefined);
   placement.place(player,[0,-20,-6],0);
   player.word(1370,0);
   counterTicks=0;
   const clipsBeforeStrike=new Set<number>();
   while(!cues.includes(583)&&counterTicks++<520){clipsBeforeStrike.add(channel.clip);publishPlayerBounds();tick();}
   assert.ok(clipsBeforeStrike.has(121)&&clipsBeforeStrike.has(122));
   assert.ok(cues.includes(582)&&cues.includes(583));
   assert.ok(particles.uses(resources.effects.get(162)!));
   assert.equal(player.u16(1370),8);
   assert.equal(player.hitSource?.actor,staggered);
   while(state.getUint16(144,true)===11&&counterTicks++<820)tick();
   assert.equal(state.getUint16(144,true),1);
   assert.equal(channel.clip,100);
   assert.equal(arm.u32(248)&0x40000,0);
   assert.equal(globals.readWord(0x802bea),128);
   enemies.discard(staggered);

   const defeated=await enemies.create(record.data,record.index);
   assert.ok(defeated instanceof NativePoolActor);
   const defeatedWork=defeated.workView,defeatedChannel=defeated.model!.channels[0]!;
   for(let i=0;i<720&&defeatedChannel.clip!==110;i++)tick();
   assert.equal(defeatedChannel.clip,110);
   tick();
   assert.equal(applyNativeBigBangWeakPoint(defeated,0,30000,damage,id=>flags.push(id)),true);
   assert.equal(defeatedWork.getInt16(96,true),0);
   for(let i=0;i<960&&defeatedWork.getUint16(144,true)!==15;i++)tick();
   assert.equal(defeatedChannel.clip,112);
   defeatBody=defeated;
   const body=defeated.physics!,clipsOnDefeat=new Set<number>();
   let maxHeight=body.position[2],distortionWork:NativeScreenDistortion['work'];
   for(let i=0;i<1500&&defeatedChannel.clip!==117;i++){
    clipsOnDefeat.add(defeatedChannel.clip);
    tick();
    maxHeight=Math.max(maxHeight,body.position[2]);
    distortionWork??=distortion.work;
   }
   assert.equal(defeatedChannel.clip,117,JSON.stringify({clip:defeatedChannel.clip,position:[...body.position],contacts:body.contactFlags,base:[defeatedWork.getFloat32(48,true),defeatedWork.getFloat32(52,true)]}));
   assert.deepEqual([...clipsOnDefeat],[112,113,114,115,116]);
   assert.ok(maxHeight>0);assert.equal(distortionWork?.opacity,235/255);
   assert.deepEqual(cues.filter(id=>id>=578&&id<=580).slice(-3),[578,579,580]);
   assert.ok(cues.includes(586));
   assert.equal(player.u16(36),24);
   assert.ok(particles.uses(resources.effects.get(152)!));
   const chasers=new NativePlayerChasers(factory,b.game,characters,params,placement,{globals,motion,random,collision:()=>map,cue:unexpected});
   stateExit.set(2,actor=>chasers.exit(actor as NativePoolActor));
   b.game.chaserSlots[0]=4;
   await factory.prepareCharacter(4);
   await chasers.create();
   const companion=actors.players.chasers[0] as NativePoolActor;
   assert.equal(companion.followTarget,player);
   await preloader.prepareMotionSet(1);
   bindNativePlayerMotionBanks(pool,player,characters,1);
   player.workView.setInt32(248,-1,true);
   globals.dword(0x802cf0,1061752795);
   let reportTextureRead!:()=>void,allowTextureRead!:()=>void;
   const enteredTexture=new Promise<void>(resolve=>{reportTextureRead=resolve;});
   const resumeTexture=new Promise<void>(resolve=>{allowTextureRead=resolve;});
   let holdTexture=true;
   const endingUi=new NativeUiResources({textureLifetime:'managed',allocationPolicy:()=>({heapTag:29,forcePool:false}),worldFlags:()=>b.world.flags,
    resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),async load(path){
     if(holdTexture&&path.endsWith('_y.btx')){reportTextureRead();await resumeTexture;}
     return read(path);
    },
    texture:async bytes=>{const texture=decodeNativeUiTexture(bytes);return {...texture,resource:texture};},releaseTexture:()=>{},occupied:()=>false});
   const endingCues:number[]=[],voices:number[]=[],endingEffects:number[]=[],hudStages:number[]=[],clockControls:number[]=[];
   let cover=true,restored=0,finished=0,followUp:ScriptSession|undefined;
   const endingTask=new NativeBigBangEnding({globals,game:b.game,eventCamera:b.eventCamera,params,characters,pool,creation:factory,preload:preloader,motion,
    pose:()=>pose,placement,tables,readEvent:read,ui:endingUi,random,
    fade:()=>{cover=true;},fadeBusy:()=>cover,
    enterWorld(){
     const parked=[...actors.ordered()].map(actor=>({actor,flags:actor.stageFlags}));
     for(const {actor} of parked)actor.stageFlags|=2;
     return ()=>{for(const {actor,flags} of parked)actor.stageFlags=flags;restored++;};
    },overlay:show=>assert.equal(show,false),danger:stage=>hudStages.push(stage),cue:id=>endingCues.push(id),voice:row=>voices.push(row.line),
    startClock:()=>({stop:()=>{},setControl:(name,value)=>{assert.equal(name,'deadCircle_speed');clockControls.push(value);}}),
    effect(id,position,size){endingEffects.push(id);return particles.start(resources.effects.get(id)!,position,0,size);},
    async loadFollowUp(current){
     await contexts.pushOwned([...NATIVE_BIG_BANG_END_LIN],current);
     followUp=new ScriptSession(contexts.file,{...b.scanMetadata,work:b.game.work,flags:b.game.flags,nativeGlobals:g,
      host:{execute:command=>executeNativeMovieStop(command,globals)??([0x7008,0x7030,0x7016,0x701a].includes(command.opcode)?{yield:false}:undefined)}},
      h,async name=>read('data/_scr/ha/'+name));
    },
    finish(actor){assert.equal(actor,defeated);assert.equal(restored,1);enemies.discard(actor);actors.clearPlayers();finished++;}});
   const update=new NativePlayerUpdate(globals,b.game,params,random,undefined,{actors,motion,collision:()=>map,
    prepareBigBangEndingChasers:()=>chasers.beginBigBangEnding(),updateAlternateAura:unexpected,
    updateWeaponCounter:(count,selection)=>assert.equal(count,b.game.stock[selection]),startBigBangEnding:()=>endingTask.start()});
   update.bindPose(pose);
   b.game.nativeBoot.playerModelId=1;
   await factory.prepareCharacter(1);
   const equipped=factory.createResidentCharacter(1)!;
   player.attachments[2]=equipped.attachments[2];equipped.attachments[2]=null;
   factory.releaseAttachments(equipped);actors.release(equipped);
   update.update(player,clock);
   companion.update!(companion,clock);
   const ending=player.model!.channels[0]!;
   assert.equal(ending.clip,170);
   assert.equal(companion.u16(36),11);assert.equal(companion.model!.channels[0]!.clip,170);
   for(let i=0;i<720&&!(ending.flags&1);i++)tick();
   assert.ok(ending.flags&1);
   try{
    endingTask.start();endingTask.advance(clock,0,false);
    await Promise.race([enteredTexture,endingTask.settled().then(()=>{throw Error('Ending atlas load was not reached');})]);
    endingTask.dispose();holdTexture=false;allowTextureRead();await endingTask.settled();
    assert.equal(endingTask.active,false);assert.equal(endingUi.textures.size,0);assert.equal(globals.readWord(0x802be8)&2,0);
    update.update(player,clock);
    assert.equal(endingTask.phase,'cover');
    await endingTask.settled();
    endingTask.advance(clock,0,false);
    assert.equal(endingTask.phase,'cover');assert.equal(globals.readWord(0x802be8)&2,2);
    cover=false;
    endingTask.advance(clock,1,false);
    assert.equal(endingTask.phase,'opening');assert.equal(globals.readWord(0x802be8)&2,0);
    const phases=new Set<string>();let samples=0,cameraChanged=false,ringJobs=0;
    const initialCamera=globals.readFloat(0x802cc4);
    for(let frame=2;frame<3000&&endingTask.active;frame++){
     phases.add(endingTask.phase!);
     for(const actor of pool.actors)if(actor.serial&&actor.model&&!(actor.stageFlags&2)){
      actor.model.flags&=~0x1000;motion.update(actor.model,clock);
     }
     endingTask.advance(clock,frame,endingTask.phase==='circle'&&samples++%3===0);
     if(endingTask.phase==='circle'||endingTask.phase==='feedback')ringJobs=Math.max(ringJobs,endingTask.work().length);
     cameraChanged||=globals.readFloat(0x802cc4)!==initialCamera;
     if(endingTask.phase==='follow-up'){
      phases.add('follow-up');
      await endingTask.settled();
      endingTask.advance(clock,frame,false);
      assert.equal(endingTask.active,true);assert.equal(restored,0);
      const movie=followUp!.update(32);
      assert.equal(movie?.kind,'movie',JSON.stringify(movie));
      if(movie?.kind==='movie'){assert.equal(movie.movieId,514);assert.equal(movie.mode,11);}
      endingTask.advance(clock,frame+1,false,true);
     }
    }
    assert.deepEqual([...phases],['opening','circle','feedback','closing','follow-up']);
    assert.deepEqual(hudStages,[0,1,7,1,4]);assert.deepEqual(voices,[73,25]);
    assert.ok(ringJobs>=361);
    assert.ok(endingCues.includes(1118)&&endingCues.filter(id=>id===1122).length===2);
    assert.equal(endingCues.at(-1),1026);
    assert.deepEqual([...new Set(endingEffects)].sort((a,b)=>a-b),[59,90,91,117,183]);
    assert.ok(clockControls.some(value=>value>0&&value<1));
    assert.ok(cameraChanged);assert.equal(finished,1);assert.equal(endingUi.textures.size,0);
    assert.equal(actors.players.player,null);
    assert.deepEqual(contexts.file.data,await read('data/_scr/ha/e84_103_005.lin'));
    assert.equal(contexts.host.depth,6);
    followUp!.machine.completeMovie(21);
    const secondMovie=followUp!.update(32);
    assert.equal(secondMovie?.kind,'movie');
    if(secondMovie?.kind==='movie')assert.equal(secondMovie.movieId,515);
    followUp!.machine.completeMovie(36);
    const jump=followUp!.update(32);
    assert.equal(jump?.kind,'transition',JSON.stringify(jump));
    await followUp!.settled();
    assert.equal(followUp!.phase,'running',followUp!.error);assert.equal(contexts.host.depth,7);
    assert.deepEqual(contexts.coordinates,[84,4,5]);
   }finally{endingTask.dispose();await endingTask.settled();endingUi.dispose();}
   const glCalls:string[]=[],distortionGl=new Proxy({drawingBufferWidth:1920,drawingBufferHeight:1088},{get(target,key:string){
    if(key in target)return target[key as keyof typeof target];
    if(key===key.toUpperCase())return key;
    if(key.startsWith('create'))return ()=>({key});
    if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
    if(key==='getUniformLocation')return (_program:unknown,name:string)=>name;
    if(key==='getError')return ()=>'NO_ERROR';
    return ()=>{glCalls.push(key);};
   }}) as unknown as WebGL2RenderingContext;
   const distortionRenderer=new Renderer3D(distortionGl);
   try{
    assert.ok(distortionWork);
    assert.equal(distortionRenderer.drawScreenDistortion(distortionWork,960,544),1);
    assert.ok(glCalls.indexOf('copyTexImage2D')<glCalls.indexOf('drawElements'));
    assert.equal(distortionRenderer.textureCount,0);
   }finally{distortionRenderer.dispose();}
   for(let i=0;i<210;i++)distortion.advance(.5);
   assert.equal(distortion.work,undefined);

   {
    defeatBody=undefined;
    while(contexts.host.depth<8)await contexts.pop();
    h.commit([84,203,5],preparedLin);contexts.attachCurrent(preparedLin);
    b.world.flags=0x100000;await commands.event(1128);b.world.flags=0;
    resetNativeParticlePools(particles.pools);
    await preloader.prepare(5);
    const alternate=factory.createResidentCharacter(5)!;
    assert.ok(alternate.model?.channels[0]);
    const bank=characters.readInt16LE(Number(characters.readBigUInt64LE(24))+72*5+26);
    bindNativePlayerMotionBanks(pool,alternate,characters,bank);
    alternate.workView.setInt32(248,-1,true);
    const aura=new NativePlayerAura(resources,particles);
    await aura.prepare();
    const formPath=nativeUiResourcePath(NATIVE_FORM_MOVIES[1],27,3);
    const formPak=await read(formPath);
    const formUi=new NativeUiResources({textureLifetime:'managed',worldFlags:()=>b.world.flags,
     allocationPolicy:()=>({heapTag:29,forcePool:false}),resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
     load:async path=>{assert.equal(path,formPath);return formPak;},occupied:()=>false,releaseTexture:()=>{},
     texture:async bytes=>{const texture=decodeNativeUiTexture(bytes);return {...texture,resource:texture};},timelineAudio:()=>{}});
    const returnMusic:number[]=[];
    const returnForm=new NativePlayerFormChange({globals,ui:formUi,random,prepare:id=>preloader.prepare(id),play:id=>cues.push(id),
     clearAimUi:()=>{},setOverlayVisible:()=>{},updateCamera:()=>{},changeMusic:id=>returnMusic.push(id),
     swap(actor,id){
      factory.replacePlayerForm(actor,id);
      b.game.nativeBoot.playerModelId=id;
     }});
    const command=new NativePlayerUpdate(globals,b.game,params,random,undefined,{
     actors,motion,collision:()=>map,updateWeaponCounter:()=>{},playerForm:returnForm,
     arenaInteraction:(actor,sample)=>challenge.updateArenaInteraction(actor,sample),
     updateAlternateAura:(actor,id,replace)=>aura.update(actor,id,replace),
     playFootstep:id=>cues.push(id),
    });
    command.bindPose(pose);
    const followUp=await enemies.create(record.data,record.index);
    assert.ok(followUp instanceof NativePoolActor);
    const followUpState=followUp.workView,counterClip=()=>followUp.model!.channels[0]!.clip;
    try{
     // Use the same LIN activation with the new boss lease so the actual arena owns the view.
     preparedVm.enterBorrowed(1219);
     assert.equal(preparedVm.step().kind,'continue');
     actors.players.player=alternate;b.game.nativeBoot.playerModelId=5;globals.word(0x7b9364,5);
     globals.word(0x7b93d0,2);
     placement.place(alternate,[0,-29,-6],0);
     const cameraRevision=challenge.cameraRevision;
     for(let i=0;i<720&&counterClip()!==110;i++)tick();
     assert.equal(counterClip(),110);
     tick();
     assert.equal(applyNativeBigBangWeakPoint(followUp,0,threshold,damage,id=>flags.push(id)),true);
     for(let i=0;i<1500&&counterClip()!==125;i++){
      tick();
      challenge.updateChallengeCamera(clock);
      if(alternate.u16(36)===25)command.update(alternate,clock);
     }
     assert.equal(counterClip(),125);
     assert.equal(globals.readWord(0x802bea),32);
     assert.ok(cues.includes(584));assert.ok(particles.uses(resources.effects.get(164)!));
     assert.equal(alternate.model!.channels[0]!.clip,112);
     assert.equal(alternate.u16(1370),0);
     assert.ok(challenge.cameraRevision>cameraRevision);
     const viewed=challenge.cameraRevision;
     // 090740 looks at the canonical player's body with the fixed vertical anchors.
     assert.equal(globals.readFloat(0x802ccc),-7);
     assert.equal(globals.readFloat(0x802cd8),-6);
     assert.equal(globals.readFloat(0x802cd0),alternate.physics!.position[0]);
     assert.equal(globals.readFloat(0x802cd4),alternate.physics!.position[1]);
     for(let i=0;i<600&&(followUpState.getUint16(144,true)===11||alternate.u16(36)===25);i++){
      tick();
      challenge.updateChallengeCamera(clock);
      if(alternate.u16(36)===25)command.update(alternate,clock);
     }
     assert.notEqual(followUpState.getUint16(144,true),11);
     assert.equal(alternate.u16(36),0);
     assert.ok(challenge.cameraRevision>viewed);
     assert.equal(globals.readWord(0x802bea),128);
     await resources.effect(122);
     const hp=followUpState.getInt16(96,true),generation=followUp.allocationGeneration;
     assert.equal(enemies.offerFinisherHit(followUp,generation-1,[0,0,0],25),false);
     assert.equal(enemies.offerScissorHit(followUp,[0,0,0],[10,20,3],25,15),true);
     assert.deepEqual(scissorImpacts,[[7,14,3]]);assert.equal(scissorRecharges,1);
     assert.equal(cues.at(-1),101);
     assert.equal(enemies.offerFinisherHit(followUp,generation,[0,0,0],75),true);
     assert.equal(followUpState.getInt16(96,true),hp-100);
     assert.equal(scissorRecharges,1);assert.ok(particles.uses(resources.effects.get(122)!));

     // Resume the already verified stagger at the end of clip 127. The actual
     // CPK supplies the remaining player clips, collision and EV return point.
     const bossModel=followUp.model!,bossChannel=bossModel.channels[0]!,playerChannel=alternate.model!.channels[0]!;
     const playerBody=alternate.physics!,bone=new Float32Array(3);
     assert.ok(playerBody.gravity>0);
     followUpState.setUint16(144,14,true);followUpState.setUint16(152,0,true);
     followUpState.setInt16(148,0,true);bossChannel.clip=127;bossChannel.flags|=1;
     const beforeHop=cues.length;
     tick();assert.equal(bossChannel.clip,128);
     pose.evaluate(bossModel,clock);pose.bonePosition(bossModel,10,bone,0);
     placement.place(alternate,[bone[0],bone[1]-4,-6],0);
     tick();assert.equal(alternate.u16(36),23,JSON.stringify({bone:Array.from(bone),player:Array.from(playerBody.position),stage:followUpState.getUint16(152,true)}));
     assert.equal(followUpState.getUint16(152,true),10);
     assert.ok(globals.readDword(0x7b9360)&4);
     let lastLanding:WorldPoint|undefined;
     const traverse=()=>{
      if(alternate.u16(36)===23){
       const before=playerChannel.clip;
       command.update(alternate,clock);
       if(before===151&&playerChannel.clip===152)lastLanding=[...playerBody.position];
      }
      solver.advance(playerBody,[],clock);
      for(let i=0;i<3;i++)alternate.model!.position[i]=playerBody.position[i];
      tick();
      challenge.updateChallengeCamera(clock);
     };
     const clips=new Set<number>();
     for(let i=0;i<300&&alternate.u16(36)===23;i++){traverse();clips.add(playerChannel.clip);}
     assert.equal(alternate.u16(36),0);
     assert.deepEqual([...clips],[150,151,152]);
     assert.deepEqual(lastLanding,[-4,-24,-5]);
     assert.ok(playerBody.flags&0x80);
     assert.equal(followUpState.getUint8(72),1);
     playerBody.pendingMovement[0]=-10;challenge.updateChallengeCamera(clock);
     assert.equal(playerBody.position[0],-5.5);assert.equal(playerBody.pendingMovement[0],0);

     followUpState.setUint8(73,1);enemyUpdates=false;
     const held=followUpState.getInt16(148,true);
     traverse();
     assert.equal(followUpState.getInt16(148,true),held);
     assert.equal(followUpState.getUint8(72),0);
     enemyUpdates=true;traverse();
     assert.equal(followUpState.getInt16(148,true),0);
     alternate.word(36,12);traverse();
     assert.equal(followUpState.getInt16(148,true),1);
     alternate.word(36,0);traverse();
     assert.equal(alternate.u16(36),23);
     assert.equal(followUpState.getUint16(152,true),11);
     clips.clear();
     for(let i=0;i<300&&alternate.u16(36)===23;i++){traverse();clips.add(playerChannel.clip);}
     assert.equal(alternate.u16(36),0);
     assert.deepEqual([...clips],[150,151,152]);
     const arenaResource=contexts.events.find(entry=>entry.id===1128)?.resource as NativeEventDataResource;
     const returnPoint=arenaResource.runtime.point(1128,3,2);
     assert.ok(returnPoint);assert.deepEqual(lastLanding,returnPoint.origin);
     assert.equal(playerBody.flags&0x80,0);
     assert.equal(globals.readDword(0x7b9360)&4,0);
     assert.equal(globals.readDword(0x7ebbc4)&2,0);
     assert.equal(restoredArenaViews,1);
     assert.deepEqual(Array.from(camera.state.current),Array.from(camera.state.output));
     assert.deepEqual(cues.slice(beforeHop).filter(id=>id===1176||id===1177),[1176,1177,1176,1177]);

     // Reenter from the perched player and pending finisher state. Damage, the
     // return hop and the resident-character swap use the existing runtime.
     await preloader.prepare(1);
     alternate.stateId=1;
     const playerSerial=alternate.serial,playerGeneration=alternate.allocationGeneration;
     placement.place(alternate,[-4,-24,-5],0);
     followUpState.setUint16(144,14,true);followUpState.setUint16(152,10,true);
     followUpState.setInt16(148,0,true);followUpState.setInt16(96,1,true);
     assert.ok(damage.scriptedDamageScale>0);
     assert.equal(enemies.offerFinisherHit(followUp,generation,[0,0,0],Math.ceil(1000/damage.scriptedDamageScale)),true);
     assert.equal(followUpState.getInt16(96,true),0);
     traverse();assert.equal(alternate.u16(36),23);
     for(let i=0;i<300&&alternate.u16(36)===23;i++)traverse();
     assert.equal(alternate.u16(36),0);
     assert.equal(alternate.u16(38),19);
     assert.equal(globals.readWord(0x317d90),1);
     assert.equal(globals.readWord(0x802be8)&2,2);
     assert.equal(globals.readDword(0x7b9360)&4,4);
     assert.equal(returnForm.background().length,1);
     await new Promise<void>(resolve=>setImmediate(resolve));
     let submitted=0;
     for(let i=0;i<90&&globals.readWord(0x317d90);i++){
      returnForm.advancePresentation(alternate,clock);
      submitted+=formUi.advanceDisplayPass(0).length+formUi.advanceDisplayPass(1).length;
      assert.equal(alternate.u16(36),0);
      if(i>0)assert.equal(returnForm.background().length,0);
     }
     assert.ok(submitted>0);
     assert.deepEqual(returnMusic,[1]);
     assert.equal(alternate.characterId,1);
     assert.equal(actors.players.player,alternate);
     assert.equal(alternate.serial,playerSerial);assert.equal(alternate.allocationGeneration,playerGeneration);
     assert.equal(playerBody.bytes[0],0);
     assert.equal(restoredArenaViews,2);
     assert.equal(globals.readWord(0x317d90),0);
     assert.equal(globals.readWord(0x802be8)&2,0);
     assert.equal(formUi.textures.size,0);
    }finally{
     returnForm.cancel(alternate);formUi.dispose();
     challenge.clear();enemies.discard(followUp);
     aura.update(alternate,0);
     actors.players.player=null;
     factory.releaseAttachments(alternate);actors.release(alternate);
    }
   }
  }finally{challenge.clear();actors.clearPlayers();actors.releaseAll();await contexts.pop();}
 }finally{await reader.close();}
});

test('Steam boss mines and Big Bang armour and weak points receive real weapon rounds',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(asset=>asset.path));
  const [maps,events,characters,models,effects,tuning,kotodama,params,items,level,choices,aiCharacters,aiActions]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy','kotodama','params','item','level'].map(name=>read(`data/_dat/${name}64.bnd`)),
   ...['Choice','Char','Action'].map(name=>read(`data/_dat/AIData${name}Tbl64.bnd`)),
  ]);
  const tables=new NativeSceneTables(maps,events,characters,models),recipes=new NativeItemTable(items),{b,g,h,contexts}=fixture(1,0),game=b.game;
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(108).file),1000);
  const event=new NativeEventFile(await read('data/_evt/'+tables.event(1126).file));
  const boss=event.placements().find(row=>row.type==='character')!;
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const owners={player:null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
  const pool=new NativeActorPool(resources,owners,{worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
  const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
  const unexpected=()=>assert.fail('Unexpected player boot callback');
  const factory=new NativePlayerCreation(characters,pool,placement,{worldFlags:()=>0,initialPosition:()=>boss.position,
   modelVisibility:()=>0,preload:unexpected,work22:()=>0,update:unexpected,enterState1:unexpected,motionBanks:unexpected,camera:unexpected});
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const random=NativeRandom.seeded(9),particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random);
  const data=new NativeKotodamaReset(kotodama);data.reset(game);
  const cues:number[]=[],enemyEffectIds:number[]=[],hitKinds:(number|boolean)[][]=[],publishedFlags:number[]=[];
  const defeatExperience:number[]=[],defeatDrops:number[][]=[];
  const paramView=new DataView(params.buffer,params.byteOffset,params.byteLength);
  const bigBangTuning=nativeBigBangTuning(paramView,Number(paramView.getBigUint64(24,true)));
  const shots=new NativePlayerShots(pool,globals,data,particles,placement,id=>cues.push(id),id=>cues.push(id),id=>publishedFlags.push(id),random,bigBangTuning);
  const pose=new NativeModelPose(pool),motion=new NativeModelMotion(),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning,
   surfaceGlobals:globals,contactProjectileSpread:1,projectileRandom:NativeRandom.seeded(9),
   boss12Flag:(id,value)=>writeNativeScriptFlag(game.flags,id,value,g),
   prepareDrops:async(record,kind)=>{
    const groups=nativeEnemyDropGroups(record,kind);
    if(groups)for(const item of nativeEnemyDropDependencies(recipes,groups))if(item.modelId>0)await prepareNativePickup(resources,particles,item);
   },
   defeat:{effect:unexpected,record:unexpected,drop:(actor,weak,kind)=>{
    assert.equal(kind,12);assert.equal(weak,false);
    const groups=nativeEnemyDropGroups(actor.eventPlacement!,kind)!;
    defeatDrops.push([...groups]);
    assert.deepEqual(rollNativeEnemyDrops(recipes,groups,weak,0,random),[]);
   },experience:(amount,weak)=>{
    assert.equal(weak,false);defeatExperience.push(amount);
    game.awardEnemyExperience(amount,weak,b.world.flags,level);
   }},
   loadAi:async()=>({selection:new NativeAiSelection(choices,aiCharacters,aiActions),random:NativeRandom.seeded(9),
    difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false}),
   grenadeEffects:{enemyDamage:0,explode:unexpected,sound:id=>cues.push(id)},
   enemyEffect:(id,position,heading)=>{enemyEffectIds.push(id);return particles.start(resources.effects.get(id)!,position,heading);},
   projectileDrops:{prepare:async ids=>{for(const id of ids)await prepareNativePickup(resources,particles,recipes.recipe(id));},drop:unexpected},
   projectileImpact:(position,selection,damaging)=>{
    hitKinds.push([selection,damaging]);shots.enemyProjectileImpact(position,selection,damaging);
   }});
  const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
  try{
   const character=tables.characterByName(boss.name),bodyModel=character.body;
   const preloader=new NativeCharacterPreloader(characters,resources,state);
   await preloader.prepare(character.id);
   for(const id of [90,95,106,116,117,143,244,312,321])assert.ok(resources.models.has(id));
   for(const id of [79,89])assert.ok(resources.motions.has(id));
   for(const id of [106,139,NATIVE_BOSS_MINE_EFFECT])assert.ok(resources.effects.has(id));
   assert.equal([...actors.ordered()].length,0);
   for(const id of [1,4,256])await resources.model(id);
   await shots.prepare();
   const player=pool.allocate(1)!;player.flags|=1;player.characterId=1;
   const playerRow=event.placements().find(row=>row.type==='player'&&row.group===1)!;
   placement.place(player,playerRow.position,2);actors.players.player=player;
   const lin=decodeLin(await read('data/_scr/ha/e84_002_005.lin'));
   const spawn=decodeLinInstructions(lin).find(ins=>ins.opcode===0x7027)!;
   await contexts.pop();h.commit([84,2,5],lin);contexts.attachCurrent(lin);
   const commands=new NativeContextCommands(contexts,tables,{work:game.work,flags:game.flags,nativeGlobals:g,metadata:b.scanMetadata},read,
    {create:(record,chunk,current)=>enemies.create(record,chunk,current),discard:actor=>enemies.discard(actor),tag:tagNativePlacedActor},null);
   commands.bindDirectedEnemies(actors);
   b.world.flags|=0x100000;
   try{await commands.event(1126);}finally{b.world.flags&=~0x100000;}
   const vm=new LinMachine(lin,{host:commands,work:game.work,flags:game.flags,nativeGlobals:g,stateOwnership:'shared'});
   vm.enterBorrowed(spawn.offset);
   assert.equal(vm.step().kind,'yield');await commands.settled();
   const result=vm.step();assert.equal(result.kind,'continue',JSON.stringify(result));
   assert.equal(vm.pc,spawn.nextOffset);
   const controller=actors.players.controllers[0];
   assert.ok(controller?.actor instanceof NativePoolActor);
   const placed=controller.actor;
   assert.equal(placed.characterId,76);assert.equal(actors.placedCount,1);
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(placed.workView.getInt16(190,true),31);
   assert.equal(game.flags[1492>>>5]>>>(1492&31)&1,1);
   assert.ok(cues.includes(529));
   const rotors=[...actors.ordered()].filter((actor):actor is NativePoolActor=>actor instanceof NativePoolActor&&actor.id>=106&&actor.id<=116);
   assert.equal(rotors.length,11);
   assert.equal(rotors.filter(actor=>actor.model?.channels?.[0]?.clip===1).length,3);
   assert.ok(rotors.every(actor=>actor.model?.parent===placed.model));
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(placed.workView.getInt16(190,true),46);
   const advancePoseAndSequence=()=>{
    for(const actor of actors.ordered())if(actor instanceof NativePoolActor&&actor.model){
     actor.model.flags&=~0x1000;motion.update(actor.model,clock);
    }
    enemies.updateControllers(1,clock,pose,motion);
    enemies.updateControllers(2,clock,pose,motion,body=>{solver.advance(body,[],clock);});
   };
   for(let tick=0;tick<62;tick++){
    if(tick>0)enemies.updateControllers(0,clock,pose,motion);
    advancePoseAndSequence();
   }
   assert.equal(placed.model!.channels[0]!.clip,0);
   for(const rotor of rotors){
    pose.evaluate(rotor.model!,clock);
    assert.ok(pose.bonePoint(rotor.model!,0,[0,0,0]).every(Number.isFinite));
   }
   const actionHistory:number[]=[],startHeading=placed.model!.heading;
   let missile:NativePoolActor|undefined;
   for(let tick=0;tick<300&&!missile;tick++){
    enemies.updateControllers(0,clock,pose,motion);
    const action=placed.workView.getInt16(190,true);
    if(actionHistory.at(-1)!==action)actionHistory.push(action);
    const missileActor=[...actors.ordered()].find(actor=>actor.id===83);
    if(missileActor instanceof NativePoolActor)missile=missileActor;
    else advancePoseAndSequence();
   }
   assert.deepEqual(actionHistory,[31,54,12]);
   assert.notEqual(placed.model!.heading,startHeading);
   assert.ok(missile);
   assert.deepEqual([...missile.model!.position],pose.bonePoint(placed.model!,35,[0,0,0]));
   const missileMarker=[...actors.ordered()].find(actor=>actor.id===269);
   assert.equal(missileMarker?.model?.parent,missile.model);
   assert.ok(cues.includes(519)&&cues.includes(520)&&cues.includes(535));
   advancePoseAndSequence();
   enemies.updateControllers(0,clock,pose,motion);
   assert.ok(Math.abs(Math.hypot(...missile.physics!.pendingMovement)-.1)<1e-6);
   solver.advance(missile.physics!,[],clock);
   for(let i=0;i<3;i++)missile.model!.position[i]=missile.physics!.position[i];
   enemies.updateControllers(0,clock,pose,motion);
   assert.ok(cues.includes(521));
   await contexts.pop();
   assert.ok(actors.owns(placed)); // The placed controller belongs to the world, beyond the LIN lease.
   assert.ok(actors.owns(missile));
   actors.releaseController(0);
   const survivors=[...actors.ordered()];
   assert.equal(survivors.length,1);assert.equal(survivors[0],player);
   assert.equal(actors.players.controllerCount,0);
   const publishBounds=(actor:NativePoolActor)=>{
    const model=actor.model!,body=actor.physics!;
    const shapes=Array.from({length:body.view.getInt32(1584,true)},(_,i)=>({
     boneA:body.i16(112+4*i),boneB:body.i16(114+4*i),radius:body.f32(1400+4*i),
     localA:body.point(296+24*i),localB:body.point(308+24*i),
    }));
    model.flags&=~0x1000;
    const bounds=refreshNativeActorBounds(actor,{shapes:()=>shapes,volumes:()=>({
     count:0,ends:new Float32Array(actor.bytes.buffer,256,46*6),radii:new Float32Array(actor.bytes.buffer,72,46)}),
     evaluatePose:()=>pose.evaluate(model,clock),bonePosition:(_model,bone,out,at)=>pose.bonePosition(model,bone,out,at)})!;
    actor.bytes[68]=bounds.count;
    return bounds;
   };
   // Supply the native queue's 11/182 entry directly with the real POST_ENM row.
   const charger=await enemies.create(boss.data,boss.chunk);
   assert.ok(charger instanceof NativePoolActor);
   const chargeController=actors.players.controllers[0];
   assert.ok(chargeController&&'queue' in chargeController);
   const chargeQueue=chargeController.queue as NativeAiQueueState;
   chargeQueue.commands.set([11,86]);chargeQueue.arguments.set([182,183]);chargeQueue.count=2;
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(charger.workView.getInt16(190,true),11);
   assert.ok(charger.physics!.flags&0x10);
   for(let tick=0;tick<600&&!cues.includes(513);tick++){
    advancePoseAndSequence();
    enemies.updateControllers(0,clock,pose,motion);
   }
   assert.ok(cues.includes(512)&&cues.includes(513),`charge cues ${cues}, clip ${charger.model!.channels[0]!.clip}`);
   const chargeParts=[...actors.ordered()].filter(actor=>[262,263].includes(actor.id));
   assert.equal(chargeParts.length,2);
   assert.ok(chargeParts.every(actor=>actor.model?.parent===charger.model));
   await preloader.prepare(1);
   const chargePlayer=(await factory.createCharacter(1))!;
   player.flags&=~1;
   actors.players.player=chargePlayer;
   game.nativeBoot.playerModelId=1;
   bindNativePlayerMotionBanks(pool,chargePlayer,characters,1);
   chargePlayer.workView.setInt32(248,-1,true);
   pose.evaluate(charger.model!,clock);
   placement.place(chargePlayer,pose.bonePoint(charger.model!,114,[0,0,0]),0);
   publishBounds(chargePlayer);
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(chargePlayer.i16(1368),1);assert.equal(chargePlayer.i16(1370),8);
   assert.equal(chargePlayer.hitSource?.actor,charger);assert.ok(chargePlayer.stageFlags&8);
   const chargeImpactCount=enemyEffectIds.filter(id=>id===58).length;
   assert.ok(chargeImpactCount>0);
   const maximum=nativeMaximumHealth(params,game);
   game.changePlayerHealth(maximum,maximum);
   const damageUpdate=new NativePlayerUpdate(globals,game,params,NativeRandom.seeded(0),undefined,{
    actors,motion,collision:()=>map,playHitVoice:id=>cues.push(id),updateWeaponCounter:()=>{},
   });
   damageUpdate.bindPose(pose);
   damageUpdate.update(chargePlayer,clock);
   assert.equal(game.playerHealth,maximum-1);
   const before=[...charger.physics!.position];
   solver.advance(charger.physics!,[],clock);
   assert.notDeepEqual([...charger.physics!.position],before);
   for(let i=0;i<3;i++)charger.model!.position[i]=charger.physics!.position[i];
   chargePlayer.stageFlags&=~9;
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(chargePlayer.stageFlags&8,0);
   assert.equal(enemyEffectIds.filter(id=>id===58).length,chargeImpactCount);
   actors.players.player=player;
   player.flags|=1;
   factory.releaseAttachments(chargePlayer);
   actors.release(chargePlayer);
   for(let tick=0;tick<602&&charger.workView.getInt16(190,true)!==86;tick++){
    advancePoseAndSequence();
    enemies.updateControllers(0,clock,pose,motion);
   }
   assert.equal(charger.workView.getInt16(190,true),86);
   assert.equal(charger.physics!.flags&0x10,0);
   assert.ok(chargeParts.every(actor=>actor instanceof NativePoolActor&&!actors.owns(actor)));
   actors.releaseController(0);
   // Supply the body's contact bit to exercise the native wall recovery and retry queue.
   const wallCharger=await enemies.create(boss.data,boss.chunk);
   assert.ok(wallCharger instanceof NativePoolActor);
   const wallController=actors.players.controllers[0];
   assert.ok(wallController&&'queue' in wallController);
   const wallQueue=wallController.queue as NativeAiQueueState;
   wallQueue.commands[0]=11;wallQueue.arguments[0]=182;wallQueue.count=1;
   enemies.updateControllers(0,clock,pose,motion);
   wallCharger.physics!.contactFlags|=4;
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(wallCharger.workView.getInt16(190,true),52);
   assert.equal(enemyEffectIds.filter(id=>id===58).length,chargeImpactCount+2);
   assert.deepEqual([...wallQueue.commands.subarray(0,wallQueue.count)],[52,53,11,86]);
   assert.equal(wallCharger.physics!.flags&0x10,0);
   advancePoseAndSequence();
   enemies.updateControllers(0,clock,pose,motion);
   assert.ok(wallCharger.physics!.verticalVelocity>0&&cues.includes(514));
   for(let tick=0;tick<240&&wallCharger.workView.getInt16(190,true)===52;tick++){
    solver.advance(wallCharger.physics!,[],clock);
    for(let i=0;i<3;i++)wallCharger.model!.position[i]=wallCharger.physics!.position[i];
    advancePoseAndSequence();
    enemies.updateControllers(0,clock,pose,motion);
   }
   assert.ok(cues.includes(527));
   assert.ok(enemyEffectIds.includes(106)&&enemyEffectIds.includes(139));
   assert.equal(wallCharger.workView.getInt16(190,true),53);
   for(let tick=0;tick<300&&wallCharger.workView.getInt16(190,true)===53;tick++){
    advancePoseAndSequence();
    enemies.updateControllers(0,clock,pose,motion);
   }
   assert.equal(wallCharger.workView.getInt16(190,true),11);
   wallCharger.physics!.contactFlags|=4;
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(wallCharger.workView.getInt16(190,true),52);
   assert.deepEqual([...wallQueue.commands.subarray(0,wallQueue.count)],[52]);
   actors.releaseController(0);
   // Supply hit samples for the authored regions. Both vulnerability windows and 31 → 55 come from the controller.
   globals.byte(0x7eaac4,1);
   const layer=await enemies.create(boss.data,boss.chunk);
   assert.ok(layer instanceof NativePoolActor);
   const mineController=actors.players.controllers[0];
   assert.ok(mineController&&'actionPending' in mineController&&'wave' in mineController);
   const mineBody=layer.physics!,mineModel=layer.model!,initialGravity=mineBody.gravity;
   const action=()=>layer.workView.getInt16(190,true),health=()=>layer.workView.getInt16(80,true);
   const tickBoss=()=>{
    enemies.updateControllers(0,clock,pose,motion);
    advancePoseAndSequence();
   };
   const reachAction=(command:number)=>{
    for(let tick=0;tick<500&&action()!==command;tick++)tickBoss();
    assert.equal(action(),command);
   };
   const authoredTuning=new DataView(tuning.buffer,tuning.byteOffset+Number(new DataView(tuning.buffer,tuning.byteOffset,tuning.byteLength).getBigUint64(24,true))+232*(76-5),232);
   const hitRegion=(region:number,damage:number,selection=0)=>{
    const angle=mineModel.heading+nativeEnemyHitProfile(authoredTuning,region).left+.05;
    const origin:WorldPoint=[mineModel.position[0]+4*Math.cos(angle),mineModel.position[1]+4*Math.sin(angle),mineModel.position[2]];
    assert.ok(enemies.offerStandardHit(layer,origin,origin,region,damage,false,selection));
    advancePoseAndSequence();
   };
   enemies.updateControllers(0,clock,pose,motion);
   const originalHp=health();
   assert.equal(originalHp,4000);
   const authoredBounds=publishBounds(layer);
   assert.ok(layer.flags&4);
   assert.equal(authoredBounds.count,42);
   assert.deepEqual(Array.from({length:12},(_,i)=>mineBody.i16(112+4*i)),[148,10,31,53,76,105,106,107,127,133,139,145]);
   hitRegion(0,1000);
   assert.equal(health(),originalHp);assert.equal(action(),31);
   const stillActive=()=>[...actors.ordered()].filter(actor=>actor instanceof NativePoolActor&&actor.id>=106&&actor.id<=116&&
     actor.model?.parent===mineModel&&actor.model.channels[0]?.clip===1);
   for(const wave of [0,1]){
    assert.equal(mineController.wave,wave);
    let enabledParts=stillActive();
    assert.equal(enabledParts.length,wave===0?3:6);
    if(wave===0){
     const body=pool.allocateBody()!,weapon=pool.allocate(4,1)!;
     globals.aimingBody=body;body.halfX=.03;
     const region=enabledParts.find(part=>part.id!==110&&part.id!==111)!.id-105;
     const origin=[...authoredBounds.ends.subarray(region*6,region*6+3)];
     globals.byte(0x317360,1);globals.dword(0x313cf0,100);globals.float(0x317390,1);
     globals.float(0x317370,data.value(96)*.01);
     origin.forEach((n,i)=>{globals.float(0x317340+4*i,n);globals.float(0x317350+4*i,n+(i===0?1:0));});
     weapon.word(1370,0);shots.fire(weapon,false,pose,clock);
     const round=[...actors.ordered()].find(actor=>actor.id===256);
     assert.ok(round instanceof NativePoolActor);
     round.update!(round,clock);
     assert.ok(shots.active);
     shots.collide(solver,[mineBody],clock,{game,enemies});
     advancePoseAndSequence();
     assert.equal(shots.active,false);
     enabledParts=stillActive();
     assert.equal(enabledParts.length,2);
     globals.aimingBody=null;pool.releaseBody(body);actors.release(weapon);
    }
    for(const part of enabledParts)hitRegion(part.id-105,1);
    assert.equal(stillActive().length,0);assert.equal(health(),originalHp-wave*1000);
    reachAction(25);reachAction(39);
    const core=[...actors.ordered()].find(actor=>actor instanceof NativePoolActor&&actor.characterId===150);
    assert.ok(core?.model&&!(core.model.flags&1));
    hitRegion(0,1000);
    reachAction(26);
    assert.equal(health(),originalHp-(wave+1)*1000);
    reachAction(21);
    assert.equal(core.model.flags&1,1);
    assert.equal(mineController.wave,wave+1);
   }
   assert.equal(game.flags[1498>>>5]>>>(1498&31)&1,1);
   assert.equal(game.flags[1499>>>5]>>>(1499&31)&1,1);
   assert.ok(enemyEffectIds.includes(43)&&enemyEffectIds.includes(144)&&enemyEffectIds.includes(145));
   reachAction(55);
   const layerRecord=new DataView(boss.data.buffer,boss.data.byteOffset,boss.data.byteLength);
   const home=[layerRecord.getFloat32(100,true),layerRecord.getFloat32(104,true)];
   const sites=Array.from({length:6},(_,slot)=>[layerRecord.getFloat32(120+20*slot,true),layerRecord.getFloat32(124+20*slot,true)]);
   const spawned=new Map<NativePoolActor,WorldPoint>(),seenSites=new Set<string>(),mineCues=cues.length;
   let airborne=false;
   player.flags&=~1;
   for(let tick=0;tick<550&&mineController.actionPending;tick++){
    for(const item of actors.ordered())if(item instanceof NativePoolActor&&item.physics&&item.model&&(item===layer||item.id===117)){
     solver.advance(item.physics,[],clock);
     for(let i=0;i<3;i++)item.model.position[i]=item.physics.position[i];
    }
    enemies.updateControllers(0,clock,pose,motion);
    for(const item of actors.ordered())if(item instanceof NativePoolActor&&item.id===117){
     if(!spawned.has(item)){
      const origin:WorldPoint=[...item.model!.position];spawned.set(item,origin);
      assert.deepEqual(origin,pose.bonePoint(mineModel,149,[0,0,0]));
     }
     const xy=[item.model!.position[0],item.model!.position[1]];
     if(sites.some(site=>site[0]===xy[0]&&site[1]===xy[1]))seenSites.add(xy.join(','));
    }
    if(mineBody.verticalVelocity>0&&mineBody.position[2]>mineBody.groundHeight)airborne=true;
    advancePoseAndSequence();
   }
   assert.ok(airborne);
   assert.deepEqual([...mineModel.position].slice(0,2),home);
   assert.equal(layer.workView.getInt16(190,true),55);
   assert.equal(mineController.actionPending,false);
   assert.equal(mineBody.gravity,initialGravity);assert.equal(mineBody.flags&0x90,0);assert.equal(layer.stageFlags&1,0);
   assert.equal(spawned.size,6);assert.equal(seenSites.size,6);
   assert.deepEqual(cues.slice(mineCues).filter(id=>[526,527,1041].includes(id)),[526,1041,527]);
   // The final shot's contact sample reduces the remaining HP. The original LIN then observes the same controller.
   assert.equal(stillActive().length,11);
   for(const part of stillActive())hitRegion(part.id-105,1);
   reachAction(25);reachAction(39);
   const check=decodeLinInstructions(lin).find(c=>c.opcode===0x7030&&c.operands[1]===0xd)!;
   assert.equal(check.offset,3424);
   const {jump,label}=readLinArgumentBlock(lin,check);
   const checkDefeat=(defeated:boolean)=>{
    const runner=new LinMachine(lin,{host:commands,work:game.work,flags:game.flags,nativeGlobals:g,stateOwnership:'shared'});
    runner.enterBorrowed(check.offset);
    assert.equal(runner.step().kind,defeated?'yield':'continue');
    assert.equal(runner.pc,defeated?jump.nextOffset:label.nextOffset);
   };
   checkDefeat(false);
   const save=new DataView(game.bytes.buffer,game.bytes.byteOffset,game.bytes.byteLength);
   const experienceBefore=save.getInt32(0x28,true),remainingHp=health();
   hitRegion(0,remainingHp,6);
   tickBoss();
   assert.equal(health(),remainingHp);
   hitRegion(0,health()*2,2); // Class 12's authored resistance halves the shock round.
   reachAction(28);
   assert.equal(health(),0);assert.equal(layer.workView.getInt16(84,true),0);
   assert.deepEqual(defeatExperience,[]);checkDefeat(false);
   const rider=[...actors.ordered()].find(actor=>actor instanceof NativePoolActor&&actor.characterId===150);
   assert.ok(rider instanceof NativePoolActor&&rider.model);
   assert.equal(rider.model.parent,null);assert.equal(rider.model.i16(224),-1);
   assert.equal(rider.model.channels[0]!.clip,181);
   reachAction(29);
   checkDefeat(true);
   assert.ok(enemyEffectIds.includes(29)&&cues.includes(536));
   assert.equal(mineBody.flags&0x80,0x80);
   assert.equal(mineModel.flags&1,0);assert.ok(actors.owns(layer));
   for(let i=0;i<4;i++)tickBoss();
   assert.deepEqual(defeatExperience,[3000]);assert.deepEqual(defeatDrops,[[1,2]]);
   assert.equal(save.getInt32(0x28,true),experienceBefore+3000);
   actors.releaseController(0);
   assert.ok([...spawned.keys()].every(actor=>!actors.owns(actor)));
   assert.equal(actors.owns(rider),false);
   assert.deepEqual(hitKinds[0],[0,false]);
   assert.ok(hitKinds.some(([selection,damaging])=>selection===0&&damaging));
   hitKinds.length=0;
   globals.byte(0x7eaac4,0);
   player.flags|=1;
   actors.players.player=null;
   cues.length=0;
   const source=pool.allocate(bodyModel)!,weapon=pool.allocate(4,1)!;
   placement.place(source,boss.position,2);
   const recipe=new DataView(boss.data.buffer,boss.data.byteOffset,boss.data.byteLength);
   const landing:WorldPoint=[recipe.getFloat32(120,true),recipe.getFloat32(124,true),recipe.getFloat32(128,true)];
   const mine=enemies.launchBossMine(source,landing,40,pose,clock)!;
   const marker=[...actors.ordered()].find(a=>a.id===312)!;
   assert.equal(marker.model!.parent,mine.model);
   assert.equal(mine.flags&0x5000,0x5000);
   assert.equal(enemies.offerProjectileHit(mine,6),true);
   assert.equal(enemies.offerProjectileHit(mine,1),false);
   let tick=0;
   while(!cues.includes(NATIVE_BOSS_MINE_CUES[0])&&tick++<130){
    enemies.updateControllers(0,clock,pose,motion);
    solver.advance(mine.physics!,[],clock);
    for(let i=0;i<3;i++)mine.model!.position[i]=mine.physics!.position[i];
   }
   assert.ok(tick<130);assert.equal(mine.model!.position[0],landing[0]);assert.equal(mine.model!.position[1],landing[1]);
   assert.deepEqual(hitKinds,[[1,true]]);assert.equal(actors.owns(mine),true);
   assert.equal(enemies.offerProjectileHit(mine,6),true);
   enemies.updateControllers(0,clock,pose,motion);
   assert.deepEqual(hitKinds,[[1,true],[6,false]]);
   const bounds=publishBounds(mine),muzzle=[bounds.ends[0]-.2,bounds.ends[1],(bounds.ends[2]+bounds.ends[5])/2];
   // Supply a single vertical capsule just outside the proximity radius but
   // within the former 1.45 probe. The real player radius is left intact.
   placement.place(player,[landing[0]+2,landing[1],0],2);publishBounds(player);
   const edge=landing[0]+player.f32(72)+1.425;
   player.bytes[68]=1;
   for(const [offset,z] of [[256,-1],[268,4]]){
    player.float(offset,edge);player.float(offset+4,landing[1]);player.float(offset+8,z);
   }
   enemies.updateControllers(0,clock,pose,motion);
   assert.ok(actors.owns(mine));
   assert.equal(player.stageFlags&8,0);
   placement.place(player,[mine.model!.position[0]+2.6,mine.model!.position[1],0],2);publishBounds(player);
   globals.aimingBody=pool.allocateBody()!;globals.aimingBody.halfX=.2;
   globals.byte(0x317360,1);globals.float(0x317398,4);globals.float(0x317378,40);
   muzzle.forEach((n,i)=>{globals.float(0x317340+4*i,n);globals.float(0x317350+4*i,n+(i===0?2:0));});
   weapon.word(1370,2);shots.fire(weapon,false,pose,clock);
   const round=[...actors.ordered()].find(actor=>actor.id===256);
   assert.ok(round instanceof NativePoolActor);
   round.update!(round,clock);
   shots.collide(solver,[mine.physics!,player.physics!],clock,{game,enemies});
   assert.equal(shots.active,false);assert.equal(actors.owns(mine),true);
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(actors.owns(mine),false);assert.equal(actors.owns(marker),false);
   assert.equal(enemies.offerProjectileHit(mine,0),false);
   assert.equal(cues.at(-1),NATIVE_BOSS_MINE_CUES[1]);
   assert.ok(particles.uses(resources.effects.get(NATIVE_BOSS_MINE_EFFECT)!));
   assert.equal(player.i16(1368),40);assert.equal(player.u16(1370),8);
   assert.equal(player.hitSource?.actor,source);
   placement.place(player,[landing[0],landing[1]+12,0],2);player.bytes[68]=0;
   const pair=[
    enemies.launchBossMine(source,landing,40,pose,clock)!,
    enemies.launchBossMine(source,[landing[0]+.5,landing[1],0],40,pose,clock)!,
   ];
   for(let t=0;t<120&&cues.filter(id=>id===NATIVE_BOSS_MINE_CUES[0]).length<3;t++){
    enemies.updateControllers(0,clock,pose,motion);
    for(const actor of pair){
     solver.advance(actor.physics!,[],clock);
     for(let i=0;i<3;i++)actor.model!.position[i]=actor.physics!.position[i];
    }
   }
   assert.equal(cues.filter(id=>id===NATIVE_BOSS_MINE_CUES[0]).length,3);
   for(const actor of pair)publishBounds(actor);
   enemies.updateControllers(0,clock,pose,motion);
   assert.ok(pair.every(actor=>!actors.owns(actor)));
   assert.equal(cues.filter(id=>id===NATIVE_BOSS_MINE_CUES[1]).length,3);

   const reserved=[];
   try{
    for(let remaining=pool.actors.length-[...actors.ordered()].length;remaining>1;remaining--){
     const slot=actors.take();assert.ok(slot);reserved.push(slot.actor);
    }
    const unmarked=enemies.launchBossMine(source,landing,40,pose,clock);
    assert.ok(unmarked?.physics);
    assert.ok(![...actors.ordered()].some(actor=>actor.id===312));
    assert.equal(enemies.launchBossMine(source,landing,40,pose,clock),null);
    enemies.updateControllers(0,clock,pose,motion);
    assert.equal(unmarked.physics.pendingMovement[2],Math.fround(1.2));
    enemies.clearProjectiles();
    assert.equal(actors.owns(unmarked),false);
   }finally{for(const actor of reserved)actors.release(actor);}

   // Shoot the real Big Bang Monokuma head model through the same registry.
   await resources.model(119);
   const head=pool.allocate(119)!;
   placement.place(head,[landing[0]+3,landing[1]+3,0],2);
   assert.equal(head.flags&0x100c,0x100c);
   const armour=publishBounds(head),centre=[armour.ends[0],armour.ends[1],(armour.ends[2]+armour.ends[5])/2];
   assert.ok(armour.count>0);
   const aimed=[centre[0]-.15,centre[1],centre[2]],previousHits=globals.readDword(0x3173d4);
   aimed.forEach((n,i)=>{globals.float(0x317340+4*i,n);globals.float(0x317350+4*i,n+(i===0?2:0));});
   shots.fire(weapon,false,pose,clock);
   const blocked=[...actors.ordered()].find(actor=>actor.id===256);
   assert.ok(blocked instanceof NativePoolActor);
   blocked.update!(blocked,clock);
   shots.collide(solver,[head.physics!],clock,{game,enemies});
   assert.equal(shots.active,false);assert.equal(cues.at(-1),104);
   assert.equal(globals.readDword(0x3173d4),previousHits);assert.equal(head.stageFlags&8,0);

   weapon.word(1370,3);globals.float(0x31739c,4);globals.float(0x31737c,40);globals.float(0x317368,0);
   shots.fire(weapon,false,pose,clock);
   const pellets=[...actors.ordered()].filter((actor):actor is NativePoolActor=>actor instanceof NativePoolActor&&actor.id===256);
   assert.equal(pellets.length,4);
   for(const pellet of pellets)pellet.update!(pellet,clock);
   shots.collide(solver,[head.physics!],clock,{game,enemies});
   assert.equal(cues.at(-1),105);
   assert.ok(pellets.every(pellet=>actors.owns(pellet)&&!pellet.physics));
   shots.clear();

   // 040190 returns the live multipart actor through the canonical controller registry.
   const multipart=tables.character(81);
   await new NativeCharacterPreloader(characters,resources,state).prepare(multipart.id);
   const bigBang=(await factory.createCharacter(multipart.id))!;
   const characterRows=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
   const motionSet=characterRows.getInt16(Number(characterRows.getBigUint64(24,true))+72*multipart.id+26,true);
   bindNativePlayerMotionBanks(pool,bigBang,characters,motionSet);motion.update(bigBang.model!,clock);
   const ownedHead=bigBang.attachments[0]!,glasses=bigBang.attachments.find(part=>part?.id===121)!;
   assert.equal(ownedHead.id,119);assert.ok(glasses);
   placement.place(bigBang,[landing[0]+7,landing[1]+3,0],2);
   const rows=new DataView(tuning.buffer,tuning.byteOffset,tuning.byteLength);
   const rowAt=Number(rows.getBigUint64(24,true))+(multipart.id-5)*232;
   const max=rows.getInt16(rowAt+4,true);
   const work=bigBang.workView;
   work.setInt16(96,Math.trunc(max/2),true);work.setInt16(98,max,true);
   const controllers:typeof pool.lifecycle.players.controllers=owners.controllers;
   controllers[0]={actor:bigBang,cameraEnabled:true,cameraActor:()=>bigBang,dispose:()=>{},releaseActor:actor=>{
    assert.equal(actor,bigBang);factory.releaseAttachments(bigBang);actors.release(bigBang);
   }};
   owners.controllerCount=1;assert.ok(bigBang.flags&8);
   const weakBounds=publishBounds(bigBang);
   assert.ok(weakBounds.count>1);
   const weakOrigin=Array.from({length:3},(_,i)=>(weakBounds.ends[6+i]+weakBounds.ends[9+i])/2);
   weakOrigin.forEach((n,i)=>{globals.float(0x317340+4*i,n);globals.float(0x317350+4*i,n+(i===0?2:0));});
   const fireAtWeakPoint=()=>{
    weapon.word(1370,2);shots.fire(weapon,false,pose,clock);
    const bullet=[...actors.ordered()].find((actor):actor is NativePoolActor=>actor instanceof NativePoolActor&&actor.id===256)!;
    bullet.update!(bullet,clock);shots.collide(solver,[],clock,{game,enemies});
   };
   work.setUint8(120,1);work.setUint8(118,1);fireAtWeakPoint();
   assert.equal(work.getInt16(96,true),Math.trunc(max/2));assert.equal(cues.at(-1),104);
   work.setUint8(118,2);fireAtWeakPoint();
   assert.equal(work.getInt16(96,true),Math.trunc(max/2)-data.damage(game,2));assert.equal(cues.at(-1),96);
   assert.equal(work.getUint8(112),1);assert.deepEqual(publishedFlags.slice(),[1484]);
   assert.equal(bigBang.model!.u32(248)&0x40000,0x40000);assert.equal(ownedHead.model!.u32(248)&0x40000,0x40000);
   shots.advanceRadialEffects(.5,pose,clock);
   const surface=shots.radialSurface(bigBang.model!)!;
   assert.equal(shots.radialSurface(ownedHead.model!),surface);
   assert.deepEqual(surface.center,pose.bonePoint(ownedHead.model!,8,[0,0,0]));
   assert.equal(surface.offset,20);assert.equal(surface.color[3],1);
   for(let i=0;i<8;i++)shots.advanceRadialEffects(.5,pose,clock);
   assert.equal(shots.radialSurface(bigBang.model!)?.color[3],1);
   shots.advanceRadialEffects(.5,pose,clock);
   assert.equal(shots.radialSurface(bigBang.model!)?.color[3],.5);
   shots.advanceRadialEffects(.5,pose,clock);
   assert.equal(shots.radialSurface(bigBang.model!),undefined);
   work.setUint16(144,13,true);
   const hpBefore=work.getInt16(96,true);
   fireAtWeakPoint();assert.deepEqual(publishedFlags,[1484]);
   assert.equal(work.getInt16(96,true),hpBefore-Math.trunc(data.damage(game,2)*bigBangTuning.scriptedDamageScale/1000));
   work.setUint16(144,0,true);
   const firstReaction=bigBangTuning.reactionThresholds.find(threshold=>threshold>0&&threshold<max)!;
   assert.ok(firstReaction>0);
   work.setInt16(96,max-firstReaction+1,true);work.setUint8(113,0);work.setUint8(112,127);
   fireAtWeakPoint();
   const damageTotal=max-work.getInt16(96,true);
   const lastReaction=bigBangTuning.reactionThresholds.findLastIndex(threshold=>threshold>=firstReaction&&threshold<=damageTotal);
   assert.ok(lastReaction>=0);
   assert.equal(work.getUint8(113),lastReaction+1);assert.equal(work.getUint8(112),127);
   let smokeTier=0;
   for(const threshold of bigBangTuning.smokeThresholds){if(threshold<=0||threshold>damageTotal)break;smokeTier++;}
   assert.ok(work.getUint8(114)>=smokeTier);
   shots.advanceRadialEffects(.5,pose,clock);
   const retiredModel=bigBang.model!;
   actors.releaseController(0);
   shots.advanceRadialEffects(.5,pose,clock);assert.equal(shots.radialSurface(retiredModel),undefined);
  }finally{enemies.clearProjectiles();shots.clear();actors.releaseAll();resetNativeParticlePools(particles.pools);resources.dispose();}
 }finally{await reader.close();}
});

test('Steam boss2 missiles and shells use posed launchers and the shared projectile registry',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(asset=>asset.path));
  const [maps,events,characters,models,effects,tuning,items,kotodama,params,choices,aiCharacters,aiActions]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy','item','kotodama','params'].map(name=>read(`data/_dat/${name}64.bnd`)),
   ...['Choice','Char','Action'].map(name=>read(`data/_dat/AIData${name}Tbl64.bnd`)),
  ]);
  const tables=new NativeSceneTables(maps,events,characters,models),recipes=new NativeItemTable(items),{b,g,h,contexts}=fixture(1,0);
  const mapSource=await read('data/_map/'+tables.map(58).file),map=new NativeMapCollision(mapSource,1000);
  const mapMetadata=decodeNativeMapMetadata(mapSource);
  const sourceRows=new NativeEventFile(await read('data/_evt/'+tables.event(855).file)).placements();
  const boss=sourceRows.find(row=>row.type==='character'&&tables.characterByName(row.name).body===81)!;
  assert.ok(boss);
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},
   read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const owners={player:null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
  const pool=new NativeActorPool(resources,owners,{worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
  const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0),motion=new NativeModelMotion(),pose=new NativeModelPose(pool);
  const unexpected=()=>assert.fail('Unexpected callback during focused boss projectile update');
  const factory=new NativePlayerCreation(characters,pool,placement,{worldFlags:()=>0,initialPosition:()=>boss.position,
   modelVisibility:()=>0,preload:unexpected,work22:()=>0,update:unexpected,enterState1:unexpected,motionBanks:unexpected,camera:unexpected});
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const seed=Array.from({length:4},(_,id)=>id).find(id=>NativeRandom.seeded(id).inclusive(0,3)!==3)!;
  const selectedDrop=NATIVE_BOSS_MISSILE_DROPS[NativeRandom.seeded(seed).inclusive(0,3)];
  const random=NativeRandom.seeded(seed),particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));
  const cues:number[]=[],effectIds:number[]=[],impacts:number[]=[],drops:number[]=[],guards:number[]=[];
  const meleeImpacts:WorldPoint[]=[],meleeCues:WorldPoint[]=[];
  const defeatDrops:{actor:NativePoolActor;groups:readonly[number,number]}[]=[],experience:number[]=[];
  const dancePositions:WorldPoint[]=[],danceCues:number[]=[];
  const rescuePositions:WorldPoint[]=[],rescueCues:number[]=[];
  let rescueCueStops=0,rescueEffectStops=0;
  let danceEmitterStops=0,danceCueStops=0,scissorCharges=0;
  const data=new NativeKotodamaReset(kotodama);data.reset(b.game);
  const shots=new NativePlayerShots(pool,globals,data,particles,placement,id=>cues.push(id),id=>cues.push(id));
  const boostPositions:WorldPoint[]=[];
  const pickups=new NativeWorldPickups(pool,placement,motion,particles,{difficulty:()=>0,playerForm:unexpected,
   roll:unexpected,ownsAmmo:unexpected,showPrompt:unexpected,grant:unexpected,showReward:unexpected,
   rejection:{active:unexpected,show:unexpected,clear:unexpected},play:unexpected,playPositioned:unexpected,collectFlag:unexpected});
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning,
   surfaceGlobals:globals,contactProjectileSpread:1,projectileRandom:random,
   scissorCharge:()=>{scissorCharges++;},
   boss2:{arenaOrigin:mapMetadata.bossArenaOrigin,dialogueWork:()=>b.game.work[9],flag:(id,value)=>writeNativeScriptFlag(b.game.flags,id,value,g),
    armourSurface:actor=>shots.startBoss2ArmourSurface(actor)},
   defeat:{effect:unexpected,record:unexpected,
    drop:(actor,weak,kind)=>{
     assert.equal(kind,9);assert.equal(weak,false);
     defeatDrops.push({actor,groups:nativeEnemyDropGroups(actor.eventPlacement!,kind)!});
    },
    experience:(amount,weak)=>{assert.equal(weak,false);experience.push(amount);}},
   loadAi:async()=>({selection:new NativeAiSelection(choices,aiCharacters,aiActions),random:NativeRandom.seeded(19),
    difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false}),
   grenadeEffects:{enemyDamage:0,explode:unexpected,sound:(id,position)=>{cues.push(id);if(id===101)meleeCues.push(position);}},
   impact:(position,selection)=>{assert.equal(selection,7);meleeImpacts.push([...position]);shots.enemyImpact(position,selection);},
   retainAttackCue:(id,kind)=>{
    const view=new DataView(params.buffer,params.byteOffset,params.byteLength);
    if(id===NATIVE_BOSS2_RESCUE_CUE){
     rescueCues.push(nativePlacedEnemyCue(view,Number(view.getBigUint64(24,true)),id,kind));
     return {stop:()=>{rescueCueStops++;}};
    }
    danceCues.push(nativePlacedEnemyCue(view,Number(view.getBigUint64(24,true)),id,kind));
    return {stop:()=>{danceCueStops++;}};
   },
   enemyEffect:(id,position,heading)=>{
    effectIds.push(id);
    const emitter=particles.start(resources.effects.get(id)!,position,heading);
    if(id===NATIVE_BOSS2_RESCUE_EFFECT&&emitter){
     rescuePositions.push([...position]);
     return {...emitter,move:next=>{rescuePositions.push([...next]);emitter.move(next);},
      stop:()=>{rescueEffectStops++;emitter.stop();}};
    }
    if(id===54&&emitter){
     dancePositions.push([...position]);
     return {...emitter,move:next=>{dancePositions.push([...next]);emitter.move(next);},
      stop:()=>{danceEmitterStops++;emitter.stop();}};
    }
    if(!emitter||id!==NATIVE_BOSS2_BOOSTER_EFFECT)return emitter;
    boostPositions.push([...position]);
    return {...emitter,move:(next,direction,size)=>{
     boostPositions.push([...next]);emitter.move(next,direction,size);
    }};
   },
   projectileImpact:(_position,selection,damaging,bias)=>{impacts.push(selection);if(!damaging&&bias!==undefined)guards.push(bias);},
   projectileDrops:{prepare:async ids=>{for(const id of ids)await prepareNativePickup(resources,particles,recipes.recipe(id));},
    drop:(actor,id)=>{drops.push(id);assert.ok(pickups.drop(recipes.recipe(id),actor,1,random));}}});
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const update=()=>enemies.updateControllers(0,clock,pose,motion);
  try{
   for(const id of [81,1])await resources.model(id);
   await enemies.prepareBossMissiles();
   const source=pool.allocate(81)!,target=pool.allocate(1)!;
   placement.place(source,boss.position,2);
   placement.place(target,[boss.position[0]+6,boss.position[1]+3,boss.position[2]],2);
   const missile=enemies.launchBossMissile(source,0,target,40,pose,clock)!;
   const child=[...actors.ordered()].find(actor=>actor.id===269)!;
   assert.equal(child.model!.parent,missile.model);
   assert.equal(missile.flags&0x5000,0x5000);
   assert.ok(resources.motions.has(56));assert.ok(missile.physics!.u32(1584)>0);
   assert.equal(missile.model!.motionSet,null);
   assert.deepEqual([...missile.model!.position],pose.bonePoint(source.model!,27,[0,0,0]));
   missile.model!.float(132,.3);
   assert.equal(enemies.offerProjectileHit(missile,6),true);
   assert.equal(enemies.offerProjectileHit(missile,1),false);
   update();
   const before=[...missile.model!.position],delta=[...missile.physics!.pendingMovement];
   assert.ok(Math.abs(Math.hypot(...delta)-.25)<.00001);
   assert.equal(missile.model!.scaleZ,Math.fround(.2));
   const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
   solver.advance(missile.physics!,[],clock);
   for(let i=0;i<3;i++)missile.model!.position[i]=missile.physics!.position[i];
   assert.notDeepEqual([...missile.model!.position],before);
   missile.physics!.contactFlags=4;
   update();
   assert.ok(actors.owns(missile));assert.equal(missile.model!.f32(132),Math.fround(.3));
   missile.physics!.contactFlags=0;
   assert.deepEqual(effectIds,[72,71]);assert.deepEqual(impacts,[1]);
   assert.equal(enemies.offerProjectileHit(missile,0),true);
   update();
   assert.equal(actors.owns(missile),false);assert.equal(actors.owns(child),false);
   assert.deepEqual(cues.slice(),[NATIVE_BOSS_MISSILE_LAUNCH_CUE,...NATIVE_BOSS_MISSILE_CUES]);assert.deepEqual(effectIds,[72,71,150]);
   assert.deepEqual(drops,[selectedDrop]);
   assert.ok([...actors.ordered()].some(actor=>actor.id===recipes.recipe(selectedDrop).modelId));

   const reserved=[];
   for(let remaining=pool.actors.length-[...actors.ordered()].length;remaining>1;remaining--){
    const slot=actors.take();assert.ok(slot);reserved.push(slot.actor);
   }
   let straight:NativePoolActor;
   try{
    const missile=enemies.launchBossMissile(source,1,null,40,pose,clock);
    assert.ok(missile);
    assert.ok(![...actors.ordered()].some(actor=>actor.id===269));
    straight=missile;
   }finally{for(const actor of reserved)actors.release(actor);}
   assert.deepEqual([...straight.model!.position],pose.bonePoint(source.model!,54,[0,0,0]));
   update();
   assert.ok(Math.abs(Math.hypot(...straight.physics!.pendingMovement)-.5)<.00001);
   assert.equal(actors.owns(straight),true);
   straight.physics!.contactFlags=0;
   for(let t=0;t<89;t++)update();
   assert.equal(actors.owns(straight),true);
   update();assert.equal(actors.owns(straight),false);
   assert.equal(effectIds.at(-1),39);
   assert.deepEqual(drops,[selectedDrop]);
   const wallMissile=enemies.launchBossMissile(source,1,null,40,pose,clock)!;
   wallMissile.physics!.contactFlags=4;update();
   assert.equal(actors.owns(wallMissile),false);
   assert.equal(effectIds.at(-1),39);

   await enemies.prepareBossShells();
   const enemyRows=new DataView(tuning.buffer,tuning.byteOffset,tuning.byteLength);
   const rowAt=Number(enemyRows.getBigUint64(24,true))+(tables.characterByName(boss.name).id-5)*232;
   const enemy=new DataView(tuning.buffer,tuning.byteOffset+rowAt,232),work=source.workView;
   for(const [out,input] of [[80,2],[84,6],[200,8],[204,12],[214,40]])work.setInt16(out,enemy.getInt16(input,true),true);
   const actions:number[][]=[],armourImpacts:[number,boolean][]=[],reactions:number[]=[];
   const combat=new NativeBoss2Combat(source,enemy,{clear:()=>{actions.length=0;},push:(command,arg)=>actions.push([command,arg]),
    react:damage=>reactions.push(damage),impact:(damage,send)=>armourImpacts.push([damage,send])});
   assert.throws(()=>combat.reflectionReceiver(target),/actor mismatch/);
   assert.equal(combat.armourHealth,500);assert.equal(combat.guardHealth,1000);
   const queue:NativeAiQueueState={readIndex:0,count:0,commands:new Int32Array(64),arguments:new Int16Array(64),
    extras:new Int16Array(64),history:new Int32Array(8),variables:new Int16Array(8)};
   const enqueue=(id:number,arg:number,secondPhase=false)=>enemies.queueBoss2AiChoice(combat,queue,id,arg,0,secondPhase,unexpected);
   const queued=()=>Array.from(queue.commands.subarray(0,queue.count),(command,index)=>[command,queue.arguments[index]]);
   const selection=new NativeAiSelection(choices,aiCharacters,aiActions).select({characterId:tables.characterByName(boss.name).id,
    targetMode:0,difficulty:0,distanceSquared:10000,near:5,far:20,condition:id=>id===11,criterion:()=>false,roll:()=>1},
    ({id,argument})=>enqueue(id,argument));
   assert.equal(selection?.group,83);
   assert.deepEqual(queued(),[[78,1400],[1,1400],[79,1400],[54,125],[12,1400],[87,135],[78,1400]]);
   const openingQueue={...queue,commands:queue.commands.slice(),arguments:queue.arguments.slice(),extras:queue.extras.slice()};
   assert.equal(queue.history[7],46);
   queue.count=0;enqueue(46,1400);assert.deepEqual(queued(),[[80,0]]);
   queue.count=0;enqueue(47,600,true);assert.deepEqual(queued(),[[79,600],[88,126],[15,600],[90,136],[98,1000]]);
   queue.count=0;enqueue(48,500);assert.deepEqual(queued(),[[79,500],[89,127],[97,500],[91,137],[98,1000]]);
   const shell=enemies.launchBossShell(source,target,4,15,43,combat,pose,clock)!;
   queue.count=0;enqueue(48,500);assert.deepEqual(queued(),[[79,500],[89,127],[14,500],[91,137],[98,1000]]);
   queue.count=62;combat.aiState.ascentActive=true;enqueue(50,700);
   assert.equal(queue.count,64);assert.deepEqual(queued().slice(-2),[[100,700],[58,700]]);
   assert.deepEqual(combat.aiState,{openingStage:2,actionTicks:1,ascentActive:false});
   const shellMarker=[...actors.ordered()].find(actor=>actor.id===270)!;
   assert.equal(shellMarker.model!.parent,shell.model);assert.equal(shellMarker.model!.flags&1,1);
   assert.equal(shell.flags&0x5000,0x5000);
   assert.deepEqual([...shell.model!.position],pose.bonePoint(source.model!,72,[0,0,0]));
   const step=()=>{
    update();
    if(!actors.owns(shell))return;
    solver.advance(shell.physics!,[],clock);
    for(let i=0;i<3;i++)shell.model!.position[i]=shell.physics!.position[i];
   };
   const rising=shell.model!.position[2];step();assert.ok(shell.model!.position[2]>rising);
   for(let tick=1;tick<20;tick++)step();
   step();assert.ok(Math.abs(Math.hypot(shell.model!.position[0]-target.model!.position[0],shell.model!.position[1]-target.model!.position[1])-3*Math.SQRT2)<.0001);
   const grounded=()=>!!(shell.physics!.contactFlags&1);
   for(let tick=0;tick<240&&actors.owns(shell)&&!grounded();tick++)step();
   assert.ok(actors.owns(shell)&&grounded());
   assert.equal(enemies.offerProjectileHit(shell,0),true);
   step();
   for(let tick=0;tick<240&&actors.owns(shell)&&guards.length===0;tick++)step();
   assert.ok(cues.includes(348));assert.deepEqual(guards,[.3]);
   combat.advance(false);assert.equal(combat.exposureTicks,0);
   globals.float(0x802cc4,shell.model!.position[0]-4);globals.float(0x802cc8,shell.model!.position[1]);
   assert.equal(enemies.offerProjectileHit(shell,3),true);
   step();assert.equal(cues.at(-1),352);assert.equal(shell.physics!.flags&0x2000,0x2000);
   const reflectedX=shell.model!.position[0];step();assert.ok(shell.model!.position[0]>reflectedX);
   source.flags|=8;source.bytes[68]=1;source.float(72,.2);
   const contact=[...shell.model!.position];
   for(let i=0;i<3;i++){source.float(256+4*i,contact[i]);source.float(268+4*i,contact[i]);}
   placement.place(source,[contact[0],contact[1],contact[2]],0);
   step();assert.equal(actors.owns(shell),false);assert.equal(actors.owns(shellMarker),false);
   assert.equal(cues.at(-1),353);assert.equal(effectIds.at(-1),151);
   combat.advance(false);
   assert.deepEqual(actions.slice(),[[25,139],[39,140]]);assert.equal(combat.exposureTicks,420);
   work.setInt16(190,39,true);
   const expectedDamage=Math.trunc(work.getInt16(214,true)**2/100);
   combat.reflect(4);combat.advance(false);
   assert.equal(combat.armourHealth,500);assert.equal(combat.exposureTicks,419);
   combat.consumeWeaponHit();combat.advance(false);
   assert.equal(combat.armourHealth,500-expectedDamage);
   assert.deepEqual(armourImpacts,[[expectedDamage,true]]);assert.deepEqual(reactions,[expectedDamage]);
   combat.advance(false);
   work.setInt16(190,83,true);combat.reflect(4);combat.advance(false);combat.consumeWeaponHit();combat.advance(false);
   assert.equal(combat.armourHealth,500-expectedDamage);
   work.setInt16(190,26,true);combat.advance(false);
   assert.equal(combat.armourHealth,300);assert.equal(combat.guardHealth,600);

   const bossId=tables.characterByName(boss.name).id;
   const bank=tables.motions(bossId).body!;
   assert.equal(bank.id,54);
   await resources.motion(bank.id);
   pool.bindMotion(source,bank.id);
   const model=source.model!,channel=model.channels[0]!;
   for(const [action,clip,perSide] of [[13,13,1],[14,16,1],[15,13,2],[97,16,2]]){
    // Supply the selected action, then consume the original bank's key flags.
    work.setInt16(190,action,true);
    requestNativeActorMotion(source,clip);
    const launched:number[]=[],pairs:NativePoolActor[][]=[];
    for(let tick=0;tick<160&&launched.length<2;tick++){
     model.flags&=~0x1000;
     motion.update(model,clock);
     const cueStart=cues.length;
     const shells=enemies.launchBossShellMarkers(source,target,combat,pose,clock);
     if(!shells.length)continue;
     assert.deepEqual(cues.slice(cueStart),shells.flatMap(()=>[...NATIVE_BOSS_SHELL_LAUNCH_CUES]));
     const markerMask=channel.commands>>>24;
     const bones=[...(markerMask&4?[72]:[]),...(markerMask&8?[68]:[])];
     const origins=bones.flatMap(bone=>Array.from({length:perSide},()=>pose.bonePoint(model,bone,[0,0,0])));
     assert.deepEqual(shells.map(projectile=>[actors.owns(projectile),[...projectile.model!.position]]),
      origins.map(origin=>[true,origin]),JSON.stringify({action,clip,markerMask}));
     for(let i=0;i<bones.length;i++){
      const pair=shells.slice(i*perSide,(i+1)*perSide);
      launched.push(pair.length);
      if(perSide===2)pairs.push(pair);
     }
    }
    assert.deepEqual(launched,[perSide,perSide]);
    channel.flags&=~4;
    assert.deepEqual(enemies.launchBossShellMarkers(source,target,combat,pose,clock),[]);
    for(let tick=0;tick<32;tick++)update();
    const radius=(projectile:NativePoolActor)=>Math.hypot(projectile.model!.position[0]-target.model!.position[0],
     projectile.model!.position[1]-target.model!.position[1]);
    for(const [outer,inner] of pairs)assert.ok(radius(outer)>radius(inner));
    enemies.clearProjectiles();
   }
   const [sx,sy,sz]=model.position,near:WorldPoint=[sx+1,sy,sz];
   placement.place(target,near,0);
   target.flags|=1;target.bytes[68]=1;target.float(72,.2);
   for(let i=0;i<3;i++){target.float(256+4*i,near[i]);target.float(268+4*i,near[i]);}
   for(const [action,clip,mask,bones,closeBurst,auxCue] of [
    [12,10,0x03000000,[54,27],true,false],
    [7,7,0x10000000,[54],false,true],
    [58,7,0x10000000,[],false,true],
    [25,18,0x01000000,[],true,false],
   ] as const){
    work.setInt16(190,action,true);
    requestNativeActorMotion(source,clip);
    let markerReached=false;
    for(let tick=0;tick<160;tick++){
     model.flags&=~0x1000;motion.update(model,clock);
     const cueStart=cues.length,effectStart=effectIds.length;
     const missiles=enemies.launchBossMissileMarkers(source,target,combat,pose,clock);
     if(!(channel.flags&4)||(channel.commands&mask)!==mask){
      assert.equal(missiles.length,0);
      continue;
     }
     markerReached=true;
     assert.deepEqual(missiles.map(missile=>[...missile.model!.position]),bones.map(bone=>pose.bonePoint(model,bone,[0,0,0])));
     assert.deepEqual(cues.slice(cueStart),[
      ...bones.map(()=>NATIVE_BOSS_MISSILE_LAUNCH_CUE),
      ...(auxCue?[NATIVE_BOSS_MISSILE_RIGHT_AUX_CUE]:[]),
     ]);
     assert.equal(effectIds.slice(effectStart).filter(id=>id===NATIVE_BOSS_MISSILE_BLAST_EFFECT).length,Number(closeBurst));
     if(closeBurst){
      assert.equal(target.u16(1368),0);
      assert.equal(target.u16(1370),8);
      assert.equal(target.stageFlags&8,8);
     }
     break;
    }
    assert.equal(markerReached,true);
    enemies.clearProjectiles();
   }
   await enemies.prepareBoss2Booster();
   const booster=enemies.attachBoss2Booster(source,combat)!;
   try{
    assert.equal(booster.id,NATIVE_BOSS2_BOOSTER_MODEL);
    assert.equal(booster.model!.parent,model);
    assert.equal(booster.model!.i16(224),74);
    assert.throws(()=>enemies.attachBoss2Booster(source,combat),/already exists/);
    const at=cues.length;
    work.setInt16(190,26,true);
    requestNativeActorMotion(source,20);
    for(let tick=0;tick<160&&!boostPositions.length;tick++){
     model.flags&=~0x1000;motion.update(model,clock);
     assert.deepEqual(enemies.launchBossMissileMarkers(source,target,combat,pose,clock),[]);
    }
    assert.equal(boostPositions.length,1);
    assert.equal(booster.model!.channels[0]!.clip,1);
    assert.deepEqual(cues.slice(at),[NATIVE_BOSS2_BOOSTER_CUES[0]]);
    enemies.launchBossMissileMarkers(source,target,combat,pose,clock);
    assert.equal(boostPositions.length,1);
    source.physics!.groundHeight=Math.fround(source.physics!.groundHeight+.25);
    for(let tick=0;tick<320&&booster.model!.channels[0]!.clip===1;tick++){
     motion.update(booster.model!,clock);
     combat.advance(false);
    }
    assert.deepEqual(boostPositions.at(-1),[model.position[0],model.position[1],source.physics!.groundHeight]);
    assert.equal(booster.model!.channels[0]!.clip,0);
    combat.stopBooster();
    assert.equal(booster.model!.channels[0]!.clip,2);
    assert.deepEqual(cues.slice(at),[...NATIVE_BOSS2_BOOSTER_CUES]);

    // Start with the AI-generated queue and the actual event's POST_ENM data.
    source.eventPlacement=boss.data;
    const table=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
    const characterAt=Number(table.getBigUint64(24,true))+72*bossId;
    work.setFloat32(52,table.getFloat32(characterAt+40,true),true);
    work.setFloat32(76,table.getFloat32(characterAt+60,true),true);
    work.setFloat32(68,Math.PI,true);
    placement.place(source,boss.position,0);placement.heading(source,Math.PI);
    placement.place(target,[15,0,0],0);
    const damageCues=cues.length,advanced:number[]=[],motionClips=new Set<number>();
    let flightSamples=0,inFlightX=0,homingShots=0;
    for(let tick=0;tick<900;tick++){
     model.flags&=~0x1000;motion.update(model,clock);motion.update(booster.model!,clock);
     combat.faceFlightTarget(clock,target);
     homingShots+=enemies.launchBossMissileMarkers(source,target,combat,pose,clock).length;
     if(!combat.actionPending){
      const index=openingQueue.readIndex;
      enemies.queueBoss2Flight(source,combat,openingQueue,false);
      if(openingQueue.readIndex!==index)advanced.push(work.getInt16(190,true));
     }
     combat.advance(false);
     if(combat.actionPending){
      const action=work.getInt16(190,true);
      const done=combat.advanceFlightAction(clock,motion);
      motionClips.add(channel.clip);
      if(action===1){
       flightSamples++;
       assert.deepEqual([...model.position],[...source.physics!.position]);
       assert.ok(model.position[0]>=inFlightX);
       inFlightX=model.position[0];
      }
      if(done&&openingQueue.readIndex===openingQueue.count)break;
     }
    }
    assert.deepEqual(advanced,[78,1,79,54,12,87,78]);
    assert.equal(combat.actionPending,false);
    assert.ok(flightSamples>=60&&inFlightX>7&&inFlightX<14);
    assert.ok(Math.abs(model.heading)<.01);
    assert.deepEqual([...motionClips],[1,2,3,9,10,11]);
    assert.equal(homingShots,2);
    assert.deepEqual(cues.slice(damageCues),[335,336,344,340,341,341,335]);
    const currentBoostClip=booster.model!.channels[0]!.clip;
    assert.ok(enemies.launchBossMissile(source,0,target,40,pose,clock));
    queue.readIndex=0;queue.count=1;queue.commands[0]=12;
    enemies.queueBoss2Flight(source,combat,queue,false);
    assert.equal(queue.readIndex,1);
    assert.equal(combat.actionPending,false);
    assert.equal(booster.model!.channels[0]!.clip,currentBoostClip);
    combat.stopBooster();

    // A near point completes on the original .01 step threshold before the wait.
    placement.place(source,[13.999,0,0],0);
    combat.startFlightAction(1,0,true,queue.variables,{activeMissiles:()=>0});
    assert.equal(combat.advanceFlightAction(clock,motion),true);
    assert.equal(model.position[0],Math.fround(13.999));

    assert.equal(mapMetadata.navigationCount,0);
    assert.deepEqual(mapMetadata.bossArenaOrigin(),[0,0,0]);
    const home:{center:WorldPoint;camera:WorldPoint}={center:mapMetadata.bossArenaOrigin(),camera:[20,0,0]};
    combat.startFlightAction(7,0,true,queue.variables,{activeMissiles:()=>0,arena:home});
    assert.equal(combat.advanceFlightAction(clock,motion),false);
    assert.ok(model.position[0]<13.999);
    combat.clearFlightAction();

    const dialogueSignals:number[]=[];
    const flag=(id:number)=>dialogueSignals.push(id);
    const flagRolls:number[][]=[];
    const roll=(min:number,max:number)=>{flagRolls.push([min,max]);return max;};
    for(const [action,busy] of [[14,1],[14,0],[97,0]] as const){
     combat.startFlightAction(action,0,true,queue.variables,{activeMissiles:()=>0});
     combat.publishDialogue(true,busy,roll,flag);
     combat.publishDialogue(true,0,roll,flag);
     combat.clearFlightAction();
    }
    assert.deepEqual(dialogueSignals,[1486,1489]);assert.deepEqual(flagRolls,[[0,2]]);
    assert.equal(combat.actionPending,false);

    work.setFloat32(196,enemy.getInt16(32,true)*Math.fround(.01),true);
    const arena={...home,target};
    placement.place(source,[4,3,1.25],0);
    placement.place(target,[7,3,0],0);
    combat.startFlightAction(80,0,true,queue.variables,{activeMissiles:()=>0,arena});
    const trackStart=Math.hypot(model.position[0],model.position[1]);
    let trackTicks=0;
    for(;trackTicks<180&&combat.actionPending;trackTicks++){
     motion.update(model,clock);combat.faceFlightTarget(clock,target);combat.advanceFlightAction(clock,motion);
     assert.deepEqual([...model.position],[...source.physics!.position]);
     assert.equal(model.position[2],1.25);
    }
    assert.ok(trackTicks>=60&&trackTicks<180);
    assert.ok(Math.hypot(model.position[0],model.position[1])>trackStart+5);

    for(const decision of [0,1]){
     let rolls=0;
     placement.place(source,[14,0,.75],0);
     combat.startFlightAction(98,1000,true,queue.variables,{activeMissiles:()=>0,arena:{...arena,randomInclusive:(lo,hi)=>{
      assert.deepEqual([lo,hi],[0,1]);rolls++;return decision;
     }}});
     assert.equal(rolls,1);
     assert.ok(source.physics!.flags&1);
     for(let tick=0;tick<180&&combat.actionPending;tick++){
      motion.update(model,clock);combat.faceFlightTarget(clock,target);combat.advanceFlightAction(clock,motion);
      assert.deepEqual([...model.position],[...source.physics!.position]);
      assert.equal(model.position[2],.75);
     }
     assert.equal(combat.actionPending,false);
     assert.ok(model.position[1]*(decision?1:-1)>.1);
     assert.ok(Math.abs(Math.hypot(model.position[0],model.position[1])-14)<1);
    }
    placement.place(source,[3,3,0],0);placement.place(target,[9,3,0],0);
    const ascentCue=cues.length;
    combat.startFlightAction(100,0,true,queue.variables,{activeMissiles:()=>0,arena});
    assert.equal(combat.aiState.ascentActive,true);
    assert.deepEqual(cues.slice(ascentCue),[338]);
    for(let tick=0;tick<240&&combat.actionPending;tick++){
     motion.update(model,clock);combat.faceFlightTarget(clock,target);combat.advanceFlightAction(clock,motion);
     assert.deepEqual([...model.position],[...source.physics!.position]);
    }
    const launchHeight=model.position[2];
    assert.equal(combat.actionPending,false);
    assert.ok(launchHeight>0);
    assert.equal(channel.clip,29);

    combat.startFlightAction(58,0,true,queue.variables,{activeMissiles:()=>0,arena});
    const diveClips=new Set<number>();
    const diveStartX=model.position[0];
    for(let tick=0;tick<380&&combat.actionPending;tick++){
     motion.update(model,clock);combat.faceFlightTarget(clock,target);combat.advanceFlightAction(clock,motion);
     assert.deepEqual([...model.position],[...source.physics!.position]);
     if(tick===0)assert.ok(model.position[0]-diveStartX>.04&&model.position[0]-diveStartX<.051);
     diveClips.add(channel.clip);
    }
    assert.equal(combat.actionPending,false);
    assert.deepEqual([...diveClips],[30,31]);
    assert.ok(model.position[0]>9&&model.position[2]<launchHeight);
    assert.equal(source.physics!.flags&1,0);
    combat.startFlightAction(101,400,true,queue.variables,{activeMissiles:()=>0,arena});
    assert.equal(combat.aiState.ascentActive,false);
    assert.equal(combat.actionPending,false);
    placement.place(source,[13,0,0],0);placement.place(target,[14.5,0,0],0);
    const skippedCue=cues.length;
    combat.startFlightAction(100,0,true,queue.variables,{activeMissiles:()=>0,arena});
    assert.equal(work.getInt16(190,true),101);
    assert.equal(cues.length,skippedCue);
    assert.equal(combat.actionPending,false);
   }finally{combat.disposeBooster();}
   assert.equal(actors.owns(booster),false);
   enemies.clearProjectiles();

   const bossPreloader=new NativeCharacterPreloader(characters,resources,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0});
   await bossPreloader.prepare(bossId);
   // A resident player target is supplied. Enemy placement, first AI selection
   // and action dispatch enter through the same owners as the game's phase 4.
   target.characterId=1;target.flags|=1;target.stageFlags=0;actors.players.player=target;
   const playerPosition=sourceRows.find(row=>row.type==='player'&&row.group===1)!.position;
   placement.place(target,playerPosition,0);
   const lin=decodeLin(await read('data/_scr/ha/e62_000_002.lin'));
   await contexts.pop();h.commit([62,0,2],lin);contexts.attachCurrent(lin);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},read,
    {create:(record,chunk,current)=>enemies.create(record,chunk,current),discard:actor=>enemies.discard(actor),tag:tagNativePlacedActor},null);
   commands.bindDirectedEnemies(actors);
   b.world.flags|=0x100000;
   try{await commands.event(855);}finally{b.world.flags&=~0x100000;}
   const vm=new LinMachine(lin,{host:commands,work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared'});
   const spawn=decodeLinInstructions(lin).find(ins=>ins.opcode===0x7027&&ins.operands[0]===3&&ins.operands[1]===87&&ins.operands[2]===boss.group)!;
   vm.enterBorrowed(spawn.offset);
   assert.equal(vm.step().kind,'yield');await commands.settled();
   const resumed=vm.step();assert.equal(resumed.kind,'continue',JSON.stringify(resumed));
   assert.equal(vm.pc,spawn.nextOffset);
   const event=contexts.events.find(slot=>slot.id===855)!.resource as NativeEventDataResource;
   const entry=event.runtime.placedEnemy(855,boss.group,boss.id)!;
   const registered=entry.actor as NativePoolActor;
   assert.equal(registered.flags&8,8);
   const defeatCheck=decodeLinInstructions(lin).find(ins=>ins.opcode===0x7030&&ins.operands[1]===0x0d)!;
   const defeatTarget=readLinArgumentBlock(lin,defeatCheck);
   const checkVictory=(defeated:boolean)=>{
    vm.enterBorrowed(defeatCheck.offset);
    assert.equal(vm.step().kind,defeated?'yield':'continue');
    assert.equal(vm.pc,defeated?defeatTarget.jump.nextOffset:defeatTarget.label.nextOffset);
   };
   checkVictory(false);
   assert.equal(registered.eventPlacement,entry.record);
   assert.equal(registered.characterId,bossId);
   assert.equal(actors.placedCount,1);
   assert.equal(actors.players.controllerCount,1);
   assert.equal(actors.players.controllers[0]?.actor,registered);
   const arenaFlagIds=Array.from({length:21},(_,index)=>1480+index);
   const liveFlags=()=>arenaFlagIds.filter(id=>b.game.flags[id>>>5]&(1<<(id&31)));
   for(const id of arenaFlagIds)writeNativeScriptFlag(b.game.flags,id,1,g);
   assert.equal(registered.workView.getInt16(190,true),0);
   try{
    const seen:number[]=[],cueStart=cues.length;
    let moved=false,shotChecked=false,orbitTicks=0,dived=false,returned=false;
    const offerShot=()=>enemies.offerStandardHit(registered,playerPosition,[...registered.model!.position],0,100,false);
    for(let frame=0;frame<5200;frame++){
     for(const active of actors.ordered())if(active instanceof NativePoolActor&&active.model){
      active.model.flags&=~0x1000;motion.update(active.model,clock);
     }
     enemies.updateControllers(0,clock,pose,motion);
     enemies.updateControllers(1,clock,pose,motion);
     const action=registered.workView.getInt16(190,true);
     if(seen.at(-1)!==action)seen.push(action);
     let guardedHp:number|undefined;
     if(action===1&&registered.model!.position[0]>0){
      moved=true;assert.deepEqual([...registered.model!.position],[...registered.physics!.position]);
      if(!shotChecked){
       guardedHp=registered.workView.getInt16(80,true);
       assert.equal(offerShot(),true);assert.equal(offerShot(),false);
      }
     }
     enemies.updateControllers(2,clock,pose,motion);
     if(guardedHp!==undefined){
      assert.equal(registered.workView.getInt16(80,true),guardedHp);
      assert.equal(offerShot(),true);shotChecked=true;
     }
     if(action===58&&registered.model!.channels[0]!.clip===31)dived=true;
     if(action===80){orbitTicks++;if(dived){returned=true;break;}}
    }
    assert.ok(moved&&shotChecked);
    assert.deepEqual(seen.slice(0,7),[78,1,79,54,12,87,78]);
    assert.ok(orbitTicks>60&&returned,JSON.stringify(seen));
    assert.ok(seen.includes(98)&&seen.includes(100)&&seen.includes(58),JSON.stringify(seen));
    assert.deepEqual(liveFlags(),[1480,1482,1490]);
    const checkDialogueFlag=(offset:number,id:number)=>{
     const command=decodeLinInstructionAt(lin,offset);
     assert.equal(command.opcode,0x7032);assert.equal(command.operands[0]*256+command.operands[1],id);
     assert.equal(decodeLinInstructionAt(lin,command.nextOffset).opcode,0x704f);
     const vm=new LinMachine(lin,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,entryOffset:offset,stateOwnership:'shared'});
     assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,command.nextOffset+6);
    };
    checkDialogueFlag(410,1480);checkDialogueFlag(510,1482);
    assert.ok(cues.slice(cueStart).filter(id=>id===NATIVE_BOSS_MISSILE_LAUNCH_CUE).length>=2);
    assert.equal(registered.model!.u32(248)&0x40000,0x40000);
    assert.ok([...actors.ordered()].some(part=>part.id===268&&part.model?.parent===registered.model));

    // Deliver at the same receiver exercised by the pooled shell above.
    // The registered controller owns the queue, actor HP and motion here.
    const owner=actors.players.controllers[0];
    assert.ok(owner instanceof NativeBoss2Combat);
    const rescueParams=new DataView(params.buffer,params.byteOffset,params.byteLength);
    const rescueDuration=rescueParams.getInt32(Number(rescueParams.getBigUint64(24,true))+1316,true);
    const runDefeat=async(armoured:boolean,prepared:boolean,rescueInput=false)=>{
     assert.equal(enemies.boss2ArmourPresent(registered),armoured);
     const prior=new Set(actors.ordered()),sourceHit=target.hitSource,sourceDamage=target.u16(1370),sourceHidden=target.bytes[1372];
     const savedFrame=globals.readDword(0x802c90);
     const played:number[]=[],effects:[number,number][]=[],opened:string[]=[];
     const outstanding=new Set<object>();
     const deathParticles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(3));
     const scene=new NativeDeathCinematic({eventCamera:b.eventCamera,pool,placement,creation:factory,preload:bossPreloader,motion,characters,tables,
      async readEvent(path){opened.push(path);const source=await read(path);return prepared?prepareEventArtifact(source):source;},
      work22:()=>0,boss2ArmourPresent:actor=>enemies.boss2ArmourPresent(actor),
      cue:id=>played.push(id),effect(id,actor,bone,sample,heading){
       assert.ok(actor.model&&resources.effects.has(id));
       pose.evaluate(actor.model,sample);
       const handle=deathParticles.start(resources.effects.get(id)!,pose.bonePoint(actor.model,bone,[0,0,0]),heading);
       assert.ok(handle);
       const token={};outstanding.add(token);effects.push([id,bone]);
       return {...handle,stop:()=>{outstanding.delete(token);handle.stop();}};
      }});
     const fade={...b.fade,worldFlags:0},freshActors=()=>Array.from(actors.ordered()).filter(a=>!prior.has(a)) as NativePoolActor[];
     const rescueUi=new NativeUiResources({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:read,
      texture:async data=>{const image=decodeNativeUiTexture(data);return {width:image.width,height:image.height,resource:image};},
      releaseTexture:()=>{},occupied:()=>false});
     const rescue=new NativeDeathRescue(rescueUi,b.game,globals,params,{cue:id=>played.push(id),startClock:()=>undefined,hud:()=>{}});
     const previousChaser=globals.readWord(0x7b9366),previousSpeed=globals.readFloat(0x7b93cc),previousHealth=b.game.playerHealth;
     let parked=false,revived=false;
     const gameOver=new NativeGameOver(globals,actors,characters,fade,readFadePalette(params),unexpected,{
      menu:{prepare:()=>{},open:()=>true,advance:()=>undefined,dispose:()=>{}},
      enter:()=>{parked=true;},leave:()=>{parked=false;},select:unexpected,
     });
     gameOver.bindCinematic(scene);
     if(rescueInput){
      globals.word(0x7b9366,4);globals.float(0x7b93cc,1);
      gameOver.bindRescue({owner:rescue,spendBattery:unexpected,revive(player,attacker){
       assert.equal(player,target);assert.equal(attacker,registered);assert.equal(parked,false);
       b.game.changePlayerHealth(1-b.game.playerHealth,1);
       enemies.offerDeathRescue(attacker!,rescueDuration);revived=true;
      }});
     }
     let checkedArmour=false;
     const clips=new Set<number>();
     try{
      target.word(1370,8);target.bytes[1372]=0;target.hitSource={actor:registered,generation:registered.allocationGeneration};
      gameOver.request(target);
      assert.deepEqual(gameOver.presentation?.cues,[1154,1155]);
      for(let frame=0;frame<1300&&!gameOver.continuing&&(!revived||gameOver.presentation);frame++){
       if(!(globals.readWord(0x802be8)&2)){
        globals.dword(0x802c90,globals.readDword(0x802c90)+1);
        for(const a of freshActors())if(a.model){a.model.flags&=~0x1000;motion.update(a.model,clock);}
        deathParticles.advanceEmitters(32);deathParticles.advanceParticles(32,1);
       }
       const sample=rescue.status,press=sample.stage==='attempt'&&sample.remaining-32<=sample.timing!.narrowStart;
       gameOver.advance(32,{rescue:press});advanceFade(fade,32);
       if(gameOver.deathWorld){if(!scene.active)await scene.settled();await rescue.settled();}
       if(scene.active){
        const copy=freshActors().find(a=>a.characterId===73);
        assert.ok(copy?.model);
        clips.add(copy.model.channels[0]!.clip);
        assert.equal(!!copy.attachments[0],armoured);
        assert.equal(!!registered.attachments[0],armoured);
        checkedArmour=true;
       }
      }
      assert.ok(checkedArmour);
      assert.deepEqual([...clips],rescueInput?[24,25]:[24]);
      if(rescueInput){
       assert.ok(revived&&!parked&&!gameOver.presentation);
       assert.equal(b.game.playerHealth,1);assert.ok(played.includes(1122));
       assert.ok(target.physics!.ignoreMask&0x1000000);
      }else{
       assert.ok(gameOver.continuing&&parked);
       assert.deepEqual(effects.filter(([id])=>id===72||id===39),[[72,27],[72,54],[39,0]]);
       assert.equal(played.filter(id=>id===343).length,1);
      }
      assert.deepEqual(opened,[1154,1155].map(id=>'data/_evt/'+tables.event(id).file));
      assert.deepEqual(freshActors(),[]);
      assert.equal(outstanding.size,0);
     }finally{
      gameOver.dispose();await gameOver.settled();rescueUi.dispose();
      target.word(1370,sourceDamage);target.bytes[1372]=sourceHidden;target.hitSource=sourceHit;
      globals.word(0x7b9366,previousChaser);globals.float(0x7b93cc,previousSpeed);
      if(rescueInput)b.game.changePlayerHealth(previousHealth-b.game.playerHealth,1);
      globals.dword(0x802c90,savedFrame);
     }
     assert.equal(parked,false);
     assert.equal(actors.players.player,target);
     assert.equal(actors.players.controllers[0],owner);
    };
    await runDefeat(true,false);
    assert.equal(owner.playerSeparationRadius,Math.fround(2.9));
    assert.deepEqual(globals.controllerFocus?.point?.slice(0,2),[...registered.model!.position].slice(0,2));
    const state=registered.workView,primary=state.getInt16(80,true);
    const channel=registered.model!.channels[0]!,action=()=>state.getInt16(190,true);
    const phase0=()=>{
     for(const active of actors.ordered())if(active instanceof NativePoolActor&&active.model){
      active.model.flags&=~0x1000;motion.update(active.model,clock);
     }
     enemies.updateControllers(0,clock,pose,motion);
     enemies.updateControllers(1,clock,pose,motion);
    };
    const phase2=()=>{
     enemies.updateControllers(2,clock,pose,motion);
     particles.advanceEmitters(clock.integerDelta);
     particles.advanceParticles(clock.integerDelta,clock.normalizedDelta);
    };
    const until=(ready:()=>boolean,limit=160)=>{
     for(let tick=0;!ready()&&tick<limit;tick++){phase0();phase2();}
     assert.ok(ready(),JSON.stringify({action:action(),clip:channel.clip,armour:owner.armourHealth}));
    };
    const contact=owner.reflectionReceiver(registered),damage=Math.trunc(state.getInt16(214,true)**2/100);
    const scissor=(amount:number,selection:15|16)=>enemies.offerScissorHit(registered,playerPosition,[...registered.model!.position],amount,selection);
    const firstGuard=owner.guardHealth,firstArmour=owner.armourHealth;
    phase0();
    assert.equal(scissor(100,15),true);assert.equal(scissor(100,16),false);
    assert.equal(owner.guardHealth,firstGuard);
    phase2();assert.equal(owner.guardHealth,firstGuard-100);
    assert.equal(effectIds.at(-1),122);assert.equal(scissorCharges,0);
    phase0();assert.equal(scissor(firstGuard-100,16),true);phase2();
    assert.equal(owner.guardHealth,0);assert.equal(owner.armourHealth,firstArmour);
    assert.equal(effectIds.at(-1),122);assert.equal(scissorCharges,0);
    b.game.work[9]=1;
    until(()=>action()===25&&channel.clip===18);
    assert.ok(liveFlags().includes(1493));checkDialogueFlag(1227,1493);
    b.game.work[9]=0;
    assert.equal(registered.attachments[0]!.stageFlags&1,0);
    assert.equal(owner.playerSeparationRadius,Math.fround(3.7));
    const exposureModel=registered.model!,exposureZ=exposureModel.position[2];
    assert.equal(globals.controllerFocus?.point?.[2],Math.fround(exposureZ-.5));
    assert.equal(globals.controllerFocus?.source?.actor,registered);
    exposureModel.position[2]=Math.fround(exposureZ+.25);phase0();phase2();
    assert.equal(globals.controllerFocus?.point?.[2],Math.fround(exposureZ-.5));
    exposureModel.position[2]=exposureZ;
    until(()=>action()===39);
    const beforeScissor=state.getInt16(84,true);
    phase0();assert.equal(scissor(10,15),true);phase2();
    assert.equal(owner.armourHealth,firstArmour-10);
    assert.equal(state.getInt16(84,true),beforeScissor);
    assert.equal(scissorCharges,1);
    until(()=>action()===37);until(()=>action()===39);
    const health=state.getInt16(84,true);
    assert.equal(health,beforeScissor-20);
    const armour=owner.armourHealth;
    const pointAt=(angle:number):WorldPoint=>{
     const model=registered.model!,bearing=model.heading+angle;
     return [model.position[0]+Math.cos(bearing),model.position[1]+Math.sin(bearing),model.position[2]];
    };
    const hit=(angle:number,region:number,damage:number,selection:number)=>{
     const point=pointAt(angle);
     return enemies.offerStandardHit(registered,point,point,region,damage,false,selection);
    };
    phase0();
    assert.equal(hit(Math.PI,4,100,0),true);
    assert.equal(hit(Math.PI,4,100,0),false);
    phase2();
    assert.equal(owner.armourHealth,armour);
    contact(4);phase0();
    assert.equal(owner.armourHealth,armour);assert.equal(state.getInt16(84,true),health);
    phase2();
    assert.equal(owner.armourHealth,armour-damage);
    assert.equal(state.getInt16(84,true),health);
    assert.equal(effectIds.at(-1),74);assert.equal(cues.at(-1),358);
    const bossModel=registered.model!;
    shots.advanceRadialEffects(1,pose,clock);
    assert.deepEqual(shots.radialSurface(bossModel),{
     center:pose.bonePoint(bossModel,64,[0,0,0]),offset:5.75,color:[1,0,0,.5],bands:[540,21.5],
    });
    for(const alpha of [1,1,1,.5,undefined]){
     shots.advanceRadialEffects(1,pose,clock);
     assert.equal(shots.radialSurface(bossModel)?.color[3],alpha);
    }
    phase0();
    assert.equal(state.getInt16(84,true),health-damage);
    phase2();
    until(()=>action()===37&&channel.clip===21);
    assert.equal(state.getInt16(84,true),health-2*damage);
    assert.equal(state.getInt16(80,true),primary);
    until(()=>action()===26&&channel.clip===20,540);
    assert.equal(owner.armourHealth,firstArmour);assert.equal(cues.includes(357),true);
    assert.equal(registered.attachments[0]!.stageFlags&1,1);

    // Supply the HP boundary while preserving the registered mode and actor.
    const face=registered.attachments[0]!;
    const transitionCues=cues.length,transitionEffects=effectIds.length;
    state.setInt16(84,0,true);
    phase0();phase2();
    assert.equal(action(),23);assert.equal(owner.exposureTicks,20);
    assert.ok(liveFlags().includes(1491));checkDialogueFlag(1064,1491);
    assert.equal(registered.attachments[0],null);assert.equal(actors.owns(face),false);
    await runDefeat(false,true);
    assert.ok(effectIds.slice(transitionEffects).includes(55));
    assert.equal(cues.slice(transitionCues).filter(id=>id===355).length,1);
    until(()=>action()===23&&channel.clip===21);
    until(()=>action()===83);
    const guardedArmour=owner.armourHealth,guardedContact=pointAt(0),guardedPosition=[...registered.model!.position];
    await resources.effect(NATIVE_PLAYER_HIT_EFFECT);
    assert.equal(owner.offerArmourHit(7,10,100,guardedContact),true);
    enemies.offerHeavyImpact(registered,guardedContact,100); // Equal priority preserves the first contact.
    phase2();
    assert.equal(owner.armourHealth,guardedArmour);
    assert.deepEqual(meleeImpacts,[guardedContact]);
    assert.deepEqual(meleeCues,[guardedPosition]);
    enemies.offerHeavyImpact(registered,guardedContact,100);phase2();
    assert.equal(owner.armourHealth,guardedArmour);
    assert.equal(meleeImpacts.length,1);assert.equal(meleeCues.length,1);
    const blastEffects=effectIds.length,blastCues=cues.length;
    assert.equal(hit(0,4,9999,8),true);phase2();
    assert.equal(owner.armourHealth,guardedArmour);
    assert.equal(effectIds.length,blastEffects);assert.equal(cues.length,blastCues);
    contact(4);phase0();phase2();
    assert.equal(state.getInt16(80,true),primary);
    until(()=>action()===26&&channel.clip===20);
    assert.equal(owner.armourHealth,300);assert.equal(owner.guardHealth,600);
    assert.equal(actors.players.controllers[0],owner);

    const bossHealth=state.getInt16(80,true),bossGeneration=registered.allocationGeneration;
    await runDefeat(false,true,true);
    const body=registered.physics!;
    body.position[2]=Math.fround(body.groundHeight+5);
    registered.stageFlags|=1;
    phase2();
    assert.equal(action(),49);assert.equal(body.position[2],body.groundHeight);
    assert.equal(registered.stageFlags&1,0);
    assert.deepEqual(rescueCues,[NATIVE_BOSS2_RESCUE_CUE]);
    for(let tick=0;tick<3;tick++){phase0();phase2();}
    assert.equal(channel.clip,21);assert.equal(action(),49);
    assert.equal(rescuePositions.length,1);
    assert.deepEqual(rescuePositions[0],pose.bonePoint(registered.model!,66,[0,0,0]));
    enemies.offerDeathRescue(registered,rescueDuration);
    const stunDelay=Math.trunc(rescueDuration*1.5+90)*2;
    for(let tick=0;tick<stunDelay;tick++){phase0();phase2();}
    assert.equal(action(),49);assert.equal(rescueCueStops,0);
    phase0();phase2();
    assert.equal(rescueCueStops,1);assert.equal(rescueEffectStops,1);
    assert.deepEqual(rescueCues,[NATIVE_BOSS2_RESCUE_CUE]);
    assert.ok(rescuePositions.length>1);
    until(()=>action()===67&&channel.clip===20);
    assert.equal(state.getInt16(80,true),bossHealth);
    assert.equal(registered.allocationGeneration,bossGeneration);
    assert.equal(actors.players.controllers[0],owner);

    until(()=>![23,25,26,37,39,83].includes(action()));
    contact(4);
    until(()=>action()===39);
    phase0();
    const directSelection=0,directDamage=Math.trunc(state.getInt16(210+2*directSelection,true));
    assert.ok(directDamage>0);
    // The frontal priority-3 region replaces the guarded hit and keeps the
    // mailbox's first-offer return value. After phase 2 only armour changes.
    assert.equal(hit(Math.PI,4,100,directSelection),true);
    assert.equal(hit(0,4,100,directSelection),false);
    phase2();
    assert.equal(owner.armourHealth,300-directDamage);
    assert.equal(state.getInt16(80,true),primary);
    phase0();phase2();
    assert.equal(state.getInt16(80,true),primary-directDamage);

    until(()=>action()===23);
    until(()=>action()===39);phase0();
    const beforeDance=state.getInt16(80,true);
    assert.equal(beforeDance,primary-3*directDamage);
    for(const selection of [5,6]){
     assert.equal(hit(0,4,20,selection),true);
     phase2();
     assert.equal(state.getInt16(80,true),beforeDance);
     assert.equal(action(),39);
     phase0();
    }
    assert.equal(hit(0,4,20,4),true);phase2();
    assert.equal(action(),27);
    assert.deepEqual(danceCues,[153]);
    assert.deepEqual(dancePositions[0],pose.bonePoint(registered.model!,0,[0,0,0]));
    until(()=>action()===27&&channel.clip===23);
    const danceTicks=(150+Math.trunc(20*state.getInt16(218,true)/100))*2;
    for(let tick=1;tick<danceTicks;tick++){phase0();phase2();}
    assert.equal(action(),27);assert.equal(danceCueStops,0);
    until(()=>action()===26,8);
    assert.equal(danceCueStops,1);assert.equal(danceEmitterStops,1);
    assert.ok(dancePositions.length>=danceTicks);
    assert.equal(state.getInt16(80,true),beforeDance);
    assert.equal(owner.armourHealth,300);

    const missile=enemies.launchBossMissile(registered,0,target,20,pose,clock)!;
    assert.ok(missile&&actors.owns(missile));
    phase0();
    registered.stageFlags|=1;
    assert.equal(enemies.offerFinisherHit(registered,registered.allocationGeneration-1,playerPosition,20),false);
    assert.equal(enemies.offerFinisherHit(registered,registered.allocationGeneration,playerPosition,20),true);
    phase2();
    assert.equal(registered.stageFlags&1,0);
    assert.equal(action(),39);assert.equal(owner.exposureTicks,60);
    assert.equal(state.getInt16(80,true),beforeDance);
    assert.equal(actors.owns(missile),true);
    phase0();
    assert.equal(state.getInt16(80,true),beforeDance-20);
    assert.ok(missile.physics);const ballisticStep=[...missile.physics.pendingMovement];
    phase2();
    placement.place(target,[playerPosition[0]+6,playerPosition[1]+8,playerPosition[2]],0);
    phase0();
    assert.ok(actors.owns(missile)&&missile.physics);
    assert.deepEqual([...missile.physics.pendingMovement],ballisticStep);
    placement.place(target,playerPosition,0);

    assert.equal(hit(0,4,20,4),true);phase2();
    assert.equal(action(),27);
    assert.deepEqual(danceCues,[153,153]);
    const heavyDamage=Math.trunc(20*state.getInt16(224,true)/100),heavyPoint=pointAt(0);
    const currentArmour=owner.armourHealth,currentHp=state.getInt16(80,true);
    assert.ok(heavyDamage>0);
    enemies.offerHeavyImpact(registered,heavyPoint,20);phase2();
    assert.equal(owner.armourHealth,currentArmour-heavyDamage);
    assert.equal(state.getInt16(80,true),currentHp);
    assert.equal(effectIds.at(-1),74);assert.equal(cues.at(-1),358);
    assert.equal(meleeCues.length,1);
    phase0();phase2();
    assert.equal(state.getInt16(80,true),currentHp-heavyDamage);
    const deathCues=cues.length,deathEffects=effectIds.length;
    state.setInt16(80,0,true);
    until(()=>action()===28&&channel.clip===22);
    assert.equal(enemies.inScriptCombat(registered,entry.record),false);
    checkVictory(false);
    assert.equal(danceCueStops,2);assert.equal(danceEmitterStops,2);
    assert.ok(cues.slice(deathCues).includes(302));
    until(()=>action()===29,350);
    checkVictory(true);
    for(let i=0;i<3;i++)assert.equal(vm.step().kind,'continue');
    assert.equal(b.game.work[8],88);
    assert.equal(vm.pc,1874);
    assert.ok(effectIds.slice(deathEffects).includes(29));
    assert.deepEqual(experience,[3000]);
    assert.equal(defeatDrops.length,1);
    assert.equal(defeatDrops[0].actor,registered);
    assert.deepEqual(defeatDrops[0].groups,[1,2]);
    assert.equal(registered.physics!.flags&0x80,0x80);
    assert.equal(registered.model!.flags&1,0);
    for(let tick=0;tick<32;tick++){phase0();phase2();}
    assert.deepEqual(experience,[3000]);assert.equal(defeatDrops.length,1);
    assert.equal(actors.players.controllers[0],owner);assert.equal(actors.owns(registered),true);
   }finally{enemies.discard(registered);actors.players.player=null;await contexts.pop();}
   assert.equal(actors.players.controllerCount,0);
   assert.equal(actors.placedCount,0);
   assert.equal(actors.owns(registered),false);
   assert.ok(![...actors.ordered()].some(part=>part.id===268));
  }finally{enemies.clearProjectiles();actors.releaseAll();resetNativeParticlePools(particles.pools);resources.dispose();}
 }finally{await reader.close();}
});

test('Steam Komaru chaser and Dance rounds share the projectile registry and hit live actors',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(asset=>asset.path));
  const [maps,events,characters,models,effects,tuning,params,kotodama]=await Promise.all(
   ['maps','event','character','pchr','ptcl','enemy','params','kotodama'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),{b}=fixture(1,0),game=b.game;
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(101).file),1000);
  const row=new NativeEventFile(await read('data/_evt/'+tables.event(634).file)).placements().find(p=>p.type==='character'&&p.group===2)!;
  const origin:WorldPoint=[row.position[0],row.position[1]-1.5,row.position[2]];
  const config={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>0,scale:()=>1,stateExit:new Map([[2,actor=>chasers.exit(actor as NativePoolActor)]]),
    releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
  const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(characters,resources,config);
  const unexpected=()=>assert.fail('Unexpected player initialization');
  const factory=new NativePlayerCreation(characters,pool,placement,{...config,worldFlags:()=>0,initialPosition:()=>origin,
   modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),random=NativeRandom.seeded(0);
  const motion=new NativeModelMotion(),pose=new NativeModelPose(pool),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const reactions:number[]=[],stopped:number[]=[],loopPositions:WorldPoint[]=[],enemyCues:number[]=[],shotCues:number[]=[];
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random),cues:number[]=[];
  const chasers=new NativePlayerChasers(factory,game,characters,params,placement,{globals,motion,random,collision:()=>map,cue:unexpected,
   hitVoice:id=>reactions.push(id),hitLoop:(id,position)=>{reactions.push(id);loopPositions.push(position);return {stop:()=>{stopped.push(id);}};},
   prepareHitEffect:async()=>{await resources.effect(20);particles.prepare(resources.effects.get(20)!);},
   hitEffect:position=>particles.start(resources.effects.get(20)!,position)});
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning,
   surfaceGlobals:globals,beginControl:style=>controlledPlayer.beginEnemyControl(style),
   async loadAi(){
    const inputs=await Promise.all(['Choice','Char','Action'].map(kind=>read(`data/_dat/AIData${kind}Tbl64.bnd`)));
    return {selection:new NativeAiSelection(inputs[0],inputs[1],inputs[2]),random,difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false};
   },
   playAttackCue:id=>enemyCues.push(id),impact:(origin,kind,damaging)=>shots.enemyImpact(origin,kind,damaging)});
  const data=new NativeKotodamaReset(kotodama);data.reset(game);
  const controlStages:(number|string)[]=[];
  const controlledPlayer=new NativePlayerUpdate(globals,game,params,random,undefined,{actors,motion,collision:()=>map,kotodama:data,
   playAimCue:id=>controlStages.push(id),updateWeaponCounter:()=>{},playFootstep:()=>{},
   controlledEnemy:{start:style=>controlStages.push(`portrait:${style}`),update:elapsed=>controlStages.push(elapsed),stop:()=>controlStages.push('HUD restored'),release:enemies.releaseControl}});
  controlledPlayer.bindPose(pose);
  const shots=new NativePlayerShots(pool,globals,data,particles,placement,id=>cues.push(id),id=>shotCues.push(id));
  const aiming=new NativePlayerAiming(pool,globals),solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
  try{
   const author=decodeLin(await read('data/_scr/ha/e56_001_002.lin'));
   const party=new LinMachine(author,{work:game.work,flags:game.flags,chaserSlots:game.chaserSlots,stateOwnership:'shared'});
   party.enterBorrowed(111);assert.equal(party.step().kind,'continue');assert.deepEqual([...game.chaserSlots],[1,0]);
   await preloader.prepare(4);await preloader.prepare(1);await preloader.prepare(tables.characterByName(row.name).id);
   await resources.model(256);await shots.prepare();
   const meleeFx=resources.effects.get(9)!;
   shots.enemyImpact(row.position,7);
   assert.ok(particles.uses(meleeFx));assert.deepEqual(shotCues,[]);
   particles.retire(meleeFx);
   const player=factory.createResidentCharacter(4)!;actors.players.player=player;
   placement.heading(player,Math.PI/2);
   await chasers.create();
   const chaser=actors.players.chasers[0] as NativePoolActor,model=chaser.model!,channel=model.channels[0]!;
   const near=await enemies.create(row.data,row.chunk) as NativePoolActor,far=await enemies.create(row.data,row.chunk) as NativePoolActor;
   placement.place(far,[row.position[0]+.4,row.position[1]+2,row.position[2]],2);
   const nearHP=near.workView.getInt16(80,true),farHP=far.workView.getInt16(80,true);
   const bodyModel=pool.allocate(256)!,probe=globals.aimingBody=pool.allocateBody()!;
   for(const at of [44,48,52,56])probe.dword(at,bodyModel.physics!.u32(at));
   probe.flags|=0x21;probe.contactFlags|=0x8000;
   actors.release(bodyModel);
   globals.dword(0x313cf0,data.value(384));
   globals.float(0x317370,data.value(64)*.01);globals.float(0x317390,data.value(128)*.001);
   const bodies=[player.physics!,chaser.physics!,near.physics!,far.physics!],stock=7;
   game.stock[0]=stock;
   chasers.bindAimWorld(pose,()=>bodies,{
    sample:(weapon,tick)=>aiming.updateCompanionTarget(weapon,pose,solver,bodies,tick),
    fire:(weapon,tick)=>shots.fire(weapon,false,pose,tick,true),
   });
   const frame=()=>{
    chaser.update!(chaser,clock);
    for(const actor of actors.ordered())if(actor.model){motion.update(actor.model as NativeActorModel,clock);actor.model.flags&=~0x1000;}
   };
   chaser.workView.setUint32(112,4,true);
   near.flags|=16;far.workView.setInt16(80,0,true);
   frame();assert.notEqual(chaser.u16(36),6);
   near.flags&=~16;far.workView.setInt16(80,farHP,true);
   frame();assert.equal(chaser.u16(36),6);assert.equal(channel.clip,124);
   for(let i=0;i<180&&chaser.u16(36)===6;i++)frame();
   assert.equal(chaser.u16(36),7);
   frame();assert.equal(channel.clip,125);assert.equal(globals.readByte(0x317360),1);
   const heading=Math.atan2(near.model!.position[1]-model.position[1],near.model!.position[0]-model.position[0]);
   assert.ok(Math.abs(chaser.workView.getFloat32(72,true)-heading)<.001);
   for(let i=0;i<180&&!shots.active;i++)frame();
   assert.equal(chaser.u16(36),9);assert.equal(channel.clip,128);
   const round=[...actors.ordered()].find(actor=>actor.id===256) as NativePoolActor;
   assert.equal(round.physics,null);assert.deepEqual(cues,[84]);
   assert.equal(game.stock[0],stock);
   const shotOrigin=[...round.model!.position];
   round.update!(round,clock);
   assert.notDeepEqual([...round.model!.position],shotOrigin);
   shots.collide(solver,bodies,clock,{game,enemies:{offerStandardHit:()=>assert.fail('Companion round entered damage dispatch')}});
   assert.equal(near.workView.getInt16(80,true),nearHP);assert.equal(far.workView.getInt16(80,true),farHP);
   for(let i=0;i<180&&shots.active;i++)round.update!(round,clock);
   assert.equal(shots.active,false);assert.equal(round.serial,0);
   chaser.workView.setUint32(112,0,true);
   const clips=new Set<number>();
   for(let i=0;i<180&&chaser.u16(36)!==0;i++){frame();clips.add(channel.clip);}
   assert.ok(clips.has(127));assert.equal(chaser.u16(36),0);

   // Use the installed enemy model's collision volumes and Dance parameters.
   await resources.model(4);
   const danceWeapon=pool.allocate(4,1)!;danceWeapon.word(1370,4);
   const nearBody=near.physics!,nearModel=near.model!;
   placement.heading(near,Math.PI);
   const bounds={count:0,ends:new Float32Array(near.bytes.buffer,256,46*6),radii:new Float32Array(near.bytes.buffer,72,46)};
   const shapes=Array.from({length:nearBody.view.getInt32(1584,true)},(_,i)=>({
    boneA:nearBody.i16(112+4*i),boneB:nearBody.i16(114+4*i),radius:nearBody.f32(1400+4*i),
    localA:nearBody.point(296+24*i),localB:nearBody.point(308+24*i),
   }));
   refreshNativeActorBounds(near,{shapes:()=>shapes,volumes:()=>bounds,evaluatePose:()=>pose.evaluate(nearModel,clock),
    bonePosition:(_model,bone,out,at)=>pose.bonePosition(nearModel,bone,out,at)});
   assert.ok(bounds.count>0);near.bytes[68]=bounds.count;
   const muzzle=[bounds.ends[0]-.2,bounds.ends[1],(bounds.ends[2]+bounds.ends[5])/2];
   muzzle.forEach((value,i)=>globals.float(0x317340+4*i,value));
   muzzle.forEach((value,i)=>globals.float(0x317350+4*i,value+(i===0?2:0)));
   globals.byte(0x317360,1);
   globals.float(0x317380,data.value(80)*.01);globals.float(0x3173a0,data.value(144)*.001);
   const recordedBeforeDance=globals.readDword(0x3173d4);
   shots.fire(danceWeapon,false,pose,clock);
   const danceRound=pool.actors.find(a=>actors.owns(a)&&a.id===256)!;
   danceRound.update!(danceRound,clock);
   shots.collide(solver,[nearBody],clock,{game,enemies});
   assert.equal(shots.active,false);
   assert.equal(danceRound.serial,0);
   enemies.updateControllers(2,{...clock},pose,motion);
   const danceAction=()=>near.workView.getInt16(190,true);
   assert.equal(danceAction(),27);
   assert.equal(globals.readDword(0x3173d4),recordedBeforeDance);
   assert.equal(nearModel.channels[0]!.clip,49);assert.ok(motion.findClip(nearModel,49));
   assert.equal(near.workView.getInt16(80,true),nearHP);
   assert.deepEqual(enemyCues,[50030]);assert.deepEqual(shotCues,[89,98]);
   assert.ok(particles.uses(resources.effects.get(18)!));
   const duration=Math.trunc(30*Math.trunc(data.damage(game,4)/10)*near.workView.getInt16(218,true)/100);
   assert.ok(duration>0);
   for(let i=0;i<2*duration;i++){
    const sample={...clock};enemies.updateControllers(0,sample,pose,motion);
    nearModel.flags&=~0x1000;motion.update(nearModel,sample);
    enemies.updateControllers(2,sample,pose,motion);
    assert.equal(danceAction(),27);
   }
   for(let i=0;i<3&&danceAction()===27;i++){
    const sample={...clock};enemies.updateControllers(0,sample,pose,motion);enemies.updateControllers(2,sample,pose,motion);
   }
   assert.equal(danceAction(),32);
   assert.equal(near.workView.getInt16(80,true),nearHP);
   actors.release(danceWeapon);

   // Exercise a zero-resistance contact on the installed actor independently of takeover.
   const resistance=near.workView.getInt16(220,true),contact:WorldPoint=[...nearModel.position];
   near.workView.setInt16(220,0,true);
   assert.ok(enemies.offerStandardHit(near,[contact[0]+1,contact[1],contact[2]],contact,0,1,false,5));
   enemies.updateControllers(2,{...clock},pose,motion);
   assert.equal(danceAction(),32);assert.equal(near.workView.getInt16(80,true),nearHP);
   assert.equal(actors.players.selectedController,-1);assert.equal(shotCues.at(-1),107);
   assert.ok(particles.uses(resources.effects.get(109)!));
   near.workView.setInt16(220,resistance,true);

   // The same installed capsule takes a real control round and publishes its existing controller.
   const hero=factory.createResidentCharacter(1)!;
   for(let i=0;i<4;i++)enemies.updateControllers(2,{...clock},pose,motion);
   bindNativePlayerMotionBanks(pool,hero,characters,1);
   hero.workView.setInt32(248,-1,true);actors.players.player=hero;game.nativeBoot.playerModelId=1;
   placement.place(hero,origin,2);
   globals.word(0x7b92cc,64);globals.word(0x7b92ec,16);globals.word(0x7b92f0,128);
   const controlWeapon=pool.allocate(4,1)!;controlWeapon.word(1370,5);
   globals.float(0x317384,data.value(84)*.01);globals.float(0x3173a4,data.value(148)*.001);
   shots.fire(controlWeapon,false,pose,clock);
   const controlRound=pool.actors.find(a=>actors.owns(a)&&a.id===256)!;
   controlRound.update!(controlRound,clock);
   shots.collide(solver,[nearBody],clock,{game,enemies});
   assert.equal(controlRound.serial,0);
   enemies.updateControllers(2,{...clock},pose,motion);
   assert.equal(hero.u16(36),22);
   assert.equal(actors.players.controllers[actors.players.selectedController]?.actor,near);
   assert.equal(shotCues.at(-1),99);
   assert.deepEqual(controlStages,['portrait:0']);
   controlledPlayer.update(hero,{...clock});
   assert.equal(hero.model!.channels[0]!.clip,150);
   assert.equal(hero.workView.getInt32(96,true),30);
   assert.equal(hero.workView.getInt32(92,true),32);
   assert.deepEqual(controlStages,['portrait:0',33,32]);
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(nearModel.channels[0]!.clip,0);
   globals.float(0x80351c,Math.PI/2);globals.float(0x803520,128);
   nearBody.pendingMovement.fill(0);
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(nearModel.channels[0]!.clip,3);
   assert.ok(Math.hypot(...nearBody.pendingMovement)>0);
   globals.word(0x80352c,64);
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(nearModel.channels[0]!.clip,13);
   globals.word(0x80352c,0);
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(nearModel.channels[0]!.clip,13);
   globals.word(0x80352e,128);
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(danceAction(),12);
   globals.word(0x80352e,0);
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(nearModel.channels[0]!.clip,21);
   const heldTool=pool.actors.find(a=>actors.owns(a)&&a.id===303&&a.model?.parent===nearModel)!;
   assert.ok(heldTool);
   const charRows=new DataView(characters.buffer,characters.byteOffset,characters.length);
   const boneIndex=charRows.getInt16(Number(charRows.getBigUint64(24,true))+72*near.characterId+28,true);
   const bonePoint=new Float32Array(3);
   let struck=false;
   for(let i=0;i<120&&!struck;i++){
    const sample={...clock};
    enemies.updateControllers(0,sample,pose,motion);
    nearModel.flags&=~0x1000;motion.update(nearModel,sample);
    const attackChannel=nearModel.channels[0]!;
    if(!(attackChannel.commands&0xe00000))continue;
    pose.evaluate(nearModel,sample);pose.bonePosition(nearModel,boneIndex,bonePoint,0);
    const point:WorldPoint=[bonePoint[0],bonePoint[1],bonePoint[2]];
    placement.place(far,point,0);
    far.bytes[68]=1;far.float(72,.2);
    for(let axis=0;axis<3;axis++){far.float(256+4*axis,point[axis]);far.float(268+4*axis,point[axis]);}
    enemies.updateControllers(1,sample,pose,motion);
    enemies.updateControllers(2,sample,pose,motion);
    assert.equal(far.workView.getInt16(190,true),23);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.ok(far.workView.getInt16(80,true)<farHP);
    struck=true;
   }
   assert.ok(struck,'The installed controlled attack clip must expose a hit marker');
   globals.word(0x80352e,16);
   controlledPlayer.update(hero,{...clock});
   assert.equal(hero.u16(36),0);assert.equal(heldTool.serial,0);
   assert.equal(actors.players.selectedController,-1);
   assert.deepEqual(controlStages.slice(-2),['HUD restored',34]);
   // Supply the camera flag and virtual target of an authored controller. Use
   // the existing CPK actor and player body for the directed view and spacing.
   const focus=actors.players.controllers.find(c=>c?.actor===near)!;
   near.flags|=8;focus.cameraActor=()=>near;
   const weaponMode=game.work[22];game.work[22]|=2;
   globals.word(0x80352e,0);globals.float(0x803520,0);globals.float(0x803528,0);
   placement.place(hero,origin,2);
   placement.place(near,[origin[0]+1,origin[1],origin[2]],0);
   hero.physics!.pendingMovement.fill(0);
   controlledPlayer.update(hero,{...clock});
   assert.ok(Math.abs(hero.physics!.pendingMovement[0]+2.2)<.00001);
   assert.equal(hero.physics!.pendingMovement[1],0);
   focus.playerSeparationRadius=Math.fround(3.7);
   hero.physics!.pendingMovement.fill(0);
   controlledPlayer.update(hero,{...clock});
   assert.ok(Math.abs(hero.physics!.pendingMovement[0]+2.7)<.00001);
   const focusInput=new NativeCameraInput(globals,()=>3,{frame:0,sampledFrame:0,x:1,y:1,width:2,height:2,sensitivity:5,captured:false},null);
   const focusCamera=new NativePlayerCamera(globals,actors.players,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>1,focusInput);
   focusCamera.initialize(0);
   assert.ok(focusCamera.trace.includes('0583C0-057620'));
   assert.equal(focusCamera.state.goal[6],0);
   placement.place(near,[origin[0],origin[1]+4,origin[2]],0);
   hero.physics!.pendingMovement.fill(0);
   controlledPlayer.update(hero,{...clock});
   assert.deepEqual([...hero.physics!.pendingMovement].slice(0,2),[0,0]);
   focusCamera.update();
   assert.equal(focusCamera.state.goal[6],Math.fround(Math.PI/2));
   game.work[22]=weaponMode;near.flags&=~8;delete focus.cameraActor;delete focus.playerSeparationRadius;
   actors.release(controlWeapon);factory.releaseAttachments(hero);actors.release(hero);
   actors.players.player=player;
   game.nativeBoot.playerModelId=4;
   globals.word(0x80352e,0);globals.float(0x803520,0);

   const health=game.playerHealth,body=chaser.physics!;
   const hit=(type:number,front:boolean)=>{
    model.position.forEach((value,i)=>chaser.float(40+i*4,value));
    chaser.float(40,model.position[0]+(front?1:-1)*Math.cos(model.heading));
    chaser.float(44,model.position[1]+(front?1:-1)*Math.sin(model.heading));
    chaser.word(1370,type);chaser.word(36,1);chaser.stageFlags|=8;
    frame();
    assert.equal(chaser.stageFlags&9,1);
   };
   const waitForPhase=(phase:number)=>{
    for(let i=0;i<180&&chaser.workView.getInt16(140,true)!==phase;i++)frame();
    assert.equal(chaser.workView.getInt16(140,true),phase);
   };
   hit(7,true);
   assert.equal(channel.clip,30);
   for(let i=0;i<180&&chaser.u16(36)!==0;i++)frame();
   assert.equal(chaser.u16(36),0);
   frame();
   hit(20,false);
   assert.equal(channel.clip,49);assert.equal(body.flags&0x4000,0x4000);
   waitForPhase(2);
   assert.equal(channel.clip,43);assert.equal(chaser.i16(34),480);
   for(let i=0;i<14;i++)frame();
   assert.equal(chaser.i16(34),32);assert.equal(chaser.workView.getInt16(140,true),2);
   frame();assert.equal(channel.clip,45);assert.equal(chaser.workView.getInt16(140,true),3);
   for(let i=0;i<180&&chaser.u16(36)!==0;i++)frame();
   assert.equal(chaser.u16(36),0);assert.equal(body.flags&0x4000,0);
   frame();
   hit(9,true);
   assert.equal(channel.clip,180);assert.ok(chaser.i16(34)>0);
   for(let i=0;i<1000&&chaser.u16(36)!==0;i++)frame();
   assert.equal(chaser.u16(36),0);
   assert.equal(chaser.stageFlags&0x20,0x20);
   assert.ok(chaser.workView.getInt16(144,true)>0);
   assert.equal(chaser.workView.getInt32(164,true),-1);
   assert.deepEqual(reactions,[785,785,73,787]);assert.deepEqual(stopped,[73]);
   assert.equal(game.playerHealth,health);assert.equal(chaser.physics,body);assert.equal(chaser.model,model);
   frame();hit(9,true);
   actors.clearPlayers();
   assert.deepEqual(stopped,[73,73]);assert.equal(chaser.followHistory,null);

   game.chaserSlots.set([93,0]);
   await preloader.prepare(93);
   const target=actors.players.player=factory.createResidentCharacter(4)!;
   await chasers.create();
   const gas=actors.players.chasers.find(actor=>actor instanceof NativePoolActor&&actor.characterId===93) as NativePoolActor;
   const gasModel=gas.model!,gasChannel=gasModel.channels[0]!;
   const emitterCount=particles.pools.emitterCount;
   gas.word(1370,4);gas.word(36,1);
   gas.update!(gas,clock);motion.update(gasModel,clock);
   assert.equal(gasChannel.clip,170);assert.equal(gas.workView.getInt32(160,true),1);
   assert.equal(particles.pools.emitterCount,emitterCount+1);assert.equal(reactions.at(-1),153);
   placement.place(gas,[origin[0]+.5,origin[1],origin[2]],2);
   gas.update!(gas,clock);
   assert.deepEqual(loopPositions.at(-1),[...gasModel.position]);
   placement.place(target,[origin[0]+2,origin[1],origin[2]],2);
   gas.workView.setUint32(112,0x20,true);
   gas.update!(gas,clock);
   assert.equal(gas.u16(36),0);assert.equal(stopped.at(-1),153);
   assert.equal(gas.workView.getInt32(160,true),-1);
  }finally{
   shots.clear();
   for(const controller of actors.players.controllers)if(controller)enemies.discard(controller.actor);
   actors.clearPlayers();
   if(globals.aimingBody)pool.releaseBody(globals.aimingBody);
   resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam checkpoint records and restores shared actors and probes the actual map floor',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,characters,models,params]=await Promise.all(
   ['maps','event','character','pchr','params'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const tables=new NativeSceneTables(maps,events,characters,models),record=new NativeMapTable(maps).record(101);
  const [source,ev]=await Promise.all([read('data/_map/'+record.geometry),read('data/_evt/'+tables.event(635).file)]);
  const original=new NativeEventFile(ev).placements().find(p=>p.type==='player'&&p.group===50&&p.id===1);
  assert.ok(original);
  const {b,g:scriptGlobals,h,contexts}=fixture(1,0),game=b.game;
  const file=decodeLin(await read('data/_scr/ha/e40_000_000.lin'));
  await contexts.pop();h.commit([40,0,0],file);contexts.attachCurrent(file);
  const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const publisher=new NativeMapPublisher(b.memory,params,{enabled:false}),collision=new NativeMapCollision(source,1000);
  publisher.publish(record,{id:101,source,geometry:decodeBnmMap(source,true),collision,textures:[]});
  const {pool,players,factory,resources}=createNativePlayerFixture();
  const placement=new NativeActorPlacement(()=>publisher.active!.collision,()=>0,()=>0);
  const player=pool.allocate(1)!,chaser=pool.allocate(2)!,second=pool.allocate(3)!;
  players.player=player;players.chasers=[chaser,second];
  const model=player.model!,body=player.physics!,[x,y,z]=original.position;
  const camera:number[]=[],operations:string[]=[];
  const reset=(heading:number)=>{camera.push(heading);operations.push('camera');};
  const saves=new NativeSavePositions(g,pool.lifecycle,placement,reset,params);
  const command=new NativePlayerCommand(contexts,game,factory,placement,{
   debug:false,chasers:()=>{operations.push('chasers');},camera:reset,
   restorePlayer:actor=>saves.restorePlayer(actor),restoreChasers:()=>saves.restoreChasers(),
   floor:actor=>{operations.push('floor');return publisher.sampleActiveFloor(...actor.model!.position).height;},
   noFloorMode:()=>operations.push('no-floor'),scheduleAC1D0:()=>{operations.push('music');},
   revealSavedWorld:()=>{operations.push('reveal');},
  });
  try{
   placement.place(player,original.position,2);
   model.position[0]=x+0.25;model.heading=0.75;body.heading=0.25;
   g.float(0x802cdc,-1.5);g.byte(0x7eaac6,25);
   game.setPlacementCoordinates([635,50,1]);
   placement.place(chaser,[1000,1000,z],0);chaser.followTarget=player;
   chaser.followHistory=new Float32Array(768);
   chaser.followHistory.set([x,y,z],0);
   chaser.followHistory.set([x+0.5,y,z],253*3);
   chaser.followHistory.set([x,y+0.25,z],254*3);
   chaser.followHistory.set([x+1000,y,z],255*3);
   chaser.workView.setInt16(110,0,true);
   second.followTarget=player;
   saves.capture();
   assert.deepEqual(game.placementCoordinates,[0,0,0]);
   assert.equal(g.readDword(0x7b991c),1);
   assert.equal(g.readFloat(0x7b9920),x);assert.equal(g.readFloat(0x7b992c),0.75);
   assert.equal(g.readFloat(0x7b9930),-1.5);
   assert.equal(g.readFloat(0x7eaac8),x);
   // 062EF0 adds 255 for a negative index. Starting at zero gives slot 253.
   assert.equal(g.readFloat(0x7eaad4),Math.fround(x+0.5));
   assert.equal(g.readDword(0x7eaae8),1);assert.equal(g.readDword(0x7eaaec),1);
   game.snapshot();
   placement.place(player,[9999,9999,7],0);model.heading=0;
   g.dword(0x7b991c,0);g.float(0x7b9920,-400);
   game.restore();
   await command.execute([0,0,0]);
   assert.equal(players.player,player);assert.equal(player.model,model);assert.equal(player.physics,body);
   assert.deepEqual(operations,['camera','floor','chasers']);
   assert.deepEqual(camera,[-1.5]);assert.equal(body.position[0],x);assert.equal(body.position[1],y);
   assert.equal(model.heading,0.75);assert.equal(body.heading,0.25);assert.equal(g.readDword(0x7b991c),0);
   assert.equal(chaser.model!.position[0],x);
   const floor=publisher.sampleActiveFloor(...model.position);
   assert.ok(floor.height<1000);assert.equal(g.readWord(0x803dc0),floor.polygon);
   assert.equal(g.readDword(0x803dc4),floor.mask);

   // Start at the authored command. The factory publication is supplied by
   // the fixture while commands, restore, collision and state use the normal owners.
   const boundary=decodeLinInstructions(file).findLast(c=>c.opcode===0x7025)!;
   const vm=new LinMachine(file,{work:game.work,flags:game.flags,nativeGlobals:scriptGlobals,stateOwnership:'shared'});
   const commands=new NativeContextCommands(contexts,tables,{work:game.work,flags:game.flags,nativeGlobals:scriptGlobals,metadata:b.scanMetadata},read,
    {create:()=>null,tag:()=>{}},null);
   commands.bindPlayer(command);game.restore();operations.length=0;
   b.world.flags=0x800100;scriptGlobals.scriptFlags=0;players.player=null;
   let publish!:()=>void;
   factory.createPlayer=async()=>{await new Promise<void>(resume=>{publish=resume;});players.player=player;return player;};
   await command.execute([635,50,1]);assert.equal(players.player,null);
   vm.enterBorrowed(boundary.offset);assert.equal(vm.step().kind,'boundary');
   assert.ok(commands.resumeSavedBoundary(vm));assert.ok(commands.preparationPending);
   assert.ok(commands.resumeSavedBoundary(vm));assert.deepEqual(operations,[]);assert.equal(vm.pc,boundary.offset);
   publish();await commands.settled();assert.ok(!commands.preparationPending);
   assert.equal(commands.resumeSavedBoundary(vm),false);assert.ok(!commands.hasPendingCommand);
   assert.equal(players.player,player);assert.equal(player.model,model);assert.equal(player.physics,body);
   assert.deepEqual(operations,['camera','floor','chasers','reveal','music']);
   assert.equal(b.world.flags&0x500,0);assert.equal(scriptGlobals.scriptFlags&0x10000000,0x10000000);
   assert.deepEqual(game.bytes,game.checkpoint);assert.equal(vm.pc,boundary.offset);

   players.chasers[1]=null;saves.capture();assert.equal(g.readDword(0x7eaaec),0);
   assert.equal(g.readFloat(0x7eaad4),0);
   g.float(0x7b9920,9999);g.float(0x7b9924,9999);operations.length=0;
   await command.execute([0,0,0]);
   assert.deepEqual(operations,['camera','floor','no-floor']);
   assert.equal(b.world.flags&0x440,0x440);
  }finally{players.player=null;players.chasers=[null,null];pool.lifecycle.releaseAll();resources.dispose();}
 }finally{await reader.close();}
});

test('Steam shock owns its visuals and conducts through ordinary and conductive floors',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,characters,models,effects,tuning,params,kotodama]=await Promise.all(
   ['maps','event','character','pchr','ptcl','enemy','params','kotodama'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),{b,g,contexts}=fixture(1,0),game=b.game;
  const saveView=new DataView(game.bytes.buffer,game.bytes.byteOffset,game.bytes.byteLength);
  for(let at=0x634;at<0xe34;at+=4)saveView.setInt16(at,-1,true);
  let map=new NativeMapCollision(await read('data/_map/'+tables.map(101).file),1000);
  const row=new NativeEventFile(await read('data/_evt/'+tables.event(634).file)).placements().find(p=>p.type==='character'&&p.group===2)!;
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},available=new Set(reader.index.assets.map(a=>a.path));
  const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>0,scale:()=>1,stateExit:new Map([[2,actor=>chasers.exit(actor as NativePoolActor)]]),releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(characters,resources,state);
  const unexpected=()=>assert.fail('Unexpected player callback'),factory=new NativePlayerCreation(characters,pool,placement,{
   ...state,worldFlags:()=>0,initialPosition:()=>[0,0,0],modelVisibility:()=>0,preload:id=>preloader.prepare(id),
   enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected,
  });
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(1));
  const poses=new NativeModelPose(pool),motion=new NativeModelMotion(),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const data=new DataView(params.buffer,params.byteOffset,params.byteLength),timing=nativeEnemyShockTiming(data,Number(data.getBigUint64(24,true)));
  const publisher=new NativeMapPublisher(b.memory,params,{enabled:false});
  const cues:number[]=[],impacts:number[]=[],sparks:WorldPoint[]=[];
  const rampageCues:[number,number][]=[],allyNoticeCues:number[]=[],scissorEffects:number[]=[];
  const rampageControlStyles:number[]=[];
  let scissorCharge=0;
  const rampageDrops:(readonly[number,number]|null)[]=[],rampageExp:number[]=[],rampageDefeatFx:number[]=[];
  const aiData=await Promise.all(['Choice','Char','Action'].map(kind=>read('data/_dat/AIData'+kind+'Tbl64.bnd')));
  const selection=new NativeAiSelection(aiData[0],aiData[1],aiData[2]);
  const controllerRandom=NativeRandom.seeded(2);
  let callbacksEnabled=true,scanDisabled=false;
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const companionCues:number[]=[],companionStops:number[]=[];
  const chasers=new NativePlayerChasers(factory,game,characters,params,placement,{
   globals,motion,random:NativeRandom.seeded(0),collision:()=>map,cue:unexpected,hitVoice:id=>companionCues.push(id),
   hitLoop:id=>{companionCues.push(id);return {stop:()=>companionStops.push(id)};},
  });
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,loadTuning:async()=>tuning,
   callbacksEnabled:()=>callbacksEnabled,surfaceGlobals:globals,beginControl:style=>rampageControlStyles.push(style),
   loadAi:async()=>({selection,random:controllerRandom,difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>scanDisabled}),
   playAttackCue:(id,kind)=>{
    if(kind===6)rampageCues.push([id,kind]);
    if(id===50029)allyNoticeCues.push(kind);
   },
   scissorCharge:()=>{scissorCharge++;},
   enemyEffect:(id,position,heading)=>{
    scissorEffects.push(id);
    return particles.start(resources.effects.get(id)!,[...position],heading);
   },
   defeat:{
    effect:(_position,kind)=>rampageDefeatFx.push(kind),
    drop:(actor,_weak,kind)=>rampageDrops.push(nativeEnemyDropGroups(actor.eventPlacement!,kind)),
    experience:amount=>rampageExp.push(amount),
    record:(actor,kind)=>{game.recordEnemyDefeat(kind,actor.i16(56),actor.bytes[58],actor.bytes[59],actor.flags);},
   },
   impact:(_position,selection)=>impacts.push(selection),shock:{...timing,cue:id=>cues.push(id),
    floorSparks:(surface,delta,emit)=>publisher.advanceConductiveSparks(surface,delta,{inclusive:min=>min},emit),
    effect:(id,position,heading)=>{
     if(id===93)sparks.push([...position]);
     return particles.start(resources.effects.get(id)!,[...position],heading);
    }},
  });
  try{
   await preloader.prepare(tables.characterByName(row.name).id);
   const enemy=await enemies.create(row.data,row.chunk) as NativePoolActor;
   assert.ok(enemy?.model);
   const hp=()=>enemy.workView.getInt16(80,true),action=()=>enemy.workView.getInt16(190,true),initial=hp();
   const data=new NativeKotodamaReset(kotodama);data.reset(game);
   const strength=data.damage(game,2),damage=Math.trunc(strength*enemy.workView.getInt16(214,true)/100);
   assert.ok(damage>=initial&&initial>0);
   // The actual hit is lethal at the original HP. Add health here to test
   // the full living recovery, then restore the authored HP for defeat.
   const before=initial+damage;
   enemy.workView.setInt16(80,before,true);
   const hit=(target=enemy)=>{const p=target.model!.position;return enemies.offerStandardHit(target,p,p,0,strength,false,2);};
   assert.equal(hit(),true);
   enemies.updateControllers(2,clock,poses,motion);
   assert.equal(action(),92);assert.equal(enemy.model.channels[0]!.clip,51);
   assert.equal(enemy.stageFlags&1,1);assert.equal(hp(),before);
   const antenna=pool.actors.find(actor=>pool.lifecycle.owns(actor)&&actor.id===301)!;
   assert.equal(antenna.model!.parent,enemy.model);assert.equal(antenna.model!.i16(224),0);
   assert.equal(antenna.model!.u32(248)&0x40000000,0x40000000);
   for(const id of [48,134])assert.ok(particles.uses(resources.effects.get(id)!));
   assert.deepEqual(cues,[1106]);assert.deepEqual(impacts,[2]);
   const frame=()=>{
    enemies.updateControllers(0,clock,poses,motion);
    for(const actor of pool.actors)if(pool.lifecycle.owns(actor)&&actor.model){motion.update(actor.model,clock);actor.model.flags&=~0x1000;}
    enemies.updateControllers(2,clock,poses,motion);
   };
   for(let i=0;i<2*timing.duration;i++){frame();assert.equal(action(),92);assert.equal(pool.lifecycle.owns(antenna),true);}
   assert.equal(hp(),before-damage);
   frame();assert.equal(pool.lifecycle.owns(antenna),false);
   frame();assert.equal(action(),67);assert.equal(enemy.model.channels[0]!.clip,52);assert.equal(enemy.stageFlags&1,0);
   for(let i=0;i<120&&action()===67;i++)frame();
   assert.notEqual(action(),67);assert.equal(pool.lifecycle.owns(enemy),true);
   assert.equal(hp(),initial);
   enemies.offerDeathRescue(enemy,64);
   frame();
   assert.equal(action(),49);assert.equal(enemy.model.channels[0]!.clip,51);assert.equal(hp(),initial);
   for(let i=0;i<140&&action()===49;i++)frame();
   assert.equal(action(),67);assert.equal(enemy.model.channels[0]!.clip,52);
   for(let i=0;i<120&&action()===67;i++)frame();
   assert.notEqual(action(),67);assert.equal(hp(),initial);

   const near=await enemies.create(row.data,row.chunk) as NativePoolActor,far=await enemies.create(row.data,row.chunk) as NativePoolActor;
   const x=enemy.model.position[0],y=enemy.model.position[1],z=enemy.model.position[2];
   await preloader.prepare(1);
   const player=(await factory.createCharacter(1))!;
   pool.lifecycle.players.player=player;game.nativeBoot.playerModelId=1;
   bindNativePlayerMotionBanks(pool,player,characters,1);
   player.workView.setInt32(248,-1,true);
   game.chaserSlots.set([1,0]);
   await chasers.create();
   const chaser=pool.lifecycle.players.chasers[0] as NativePoolActor;
   for(const [actor,offset] of [[near,2],[far,4],[player,-2],[chaser,-1]] as const){
    placement.place(actor,[x+offset,y,z],0);
    const capsules=refreshNativeActorBounds(actor,{shapes:()=>[],
     volumes:()=>({count:0,ends:new Float32Array(actor.bytes.buffer,256,6),radii:new Float32Array(actor.bytes.buffer,72,1)}),
     evaluatePose:unexpected,bonePosition:unexpected});
    assert.ok(capsules);
    actor.bytes[68]=capsules.count;
   }
   const playerCues:number[]=[],stoppedLoops:number[]=[],gameOvers:boolean[]=[];
   const playerUpdate=new NativePlayerUpdate(globals,game,params,NativeRandom.seeded(0),undefined,{
    actors:pool.lifecycle,motion,collision:()=>map,playHitVoice:id=>playerCues.push(id),
    playShockLoop:id=>{playerCues.push(id);return {stop:()=>stoppedLoops.push(id)};},
    requestGameOver:(_actor,withoutAttacker)=>gameOvers.push(withoutAttacker),updateWeaponCounter:()=>{},
   });
   playerUpdate.bindPose(poses);
   const maximum=nativeMaximumHealth(params,game);
   game.changePlayerHealth(maximum,maximum);
   const nearHp=near.workView.getInt16(80,true),farHp=far.workView.getInt16(80,true);
   assert.equal(hit(),true);enemies.updateControllers(2,clock,poses,motion);
   assert.equal(action(),92);assert.ok(pool.actors.some(actor=>pool.lifecycle.owns(actor)&&actor.id===301));
   assert.equal(near.workView.getInt16(190,true),49);assert.equal(near.model!.channels[0]!.clip,51);
   assert.equal(far.workView.getInt16(190,true),0);
   assert.equal(player.u16(36),1);assert.equal(player.u16(1368),timing.playerDamage);
   assert.equal(player.u16(1370),9);assert.equal(player.hitSource,null);assert.equal(player.bytes[1372],1);
   assert.equal(chaser.u16(36),1);assert.equal(chaser.u16(1370),9);
   assert.equal(chaser.u16(1368),timing.playerDamage);assert.equal(chaser.hitSource,null);
   chaser.update!(chaser,clock);motion.update(chaser.model!,clock);
   assert.equal(chaser.model!.channels[0]!.clip,180);assert.deepEqual(companionCues,[73,787]);
   assert.equal(game.playerHealth,maximum);
   playerUpdate.update(player,clock);
   assert.equal(game.playerHealth,maximum-timing.playerDamage);assert.equal(player.workView.getInt16(112,true),5);
   assert.equal(player.model!.channels[0]!.clip,180);assert.deepEqual(playerCues,[787,73]);
   const duration=player.i16(34);
   assert.equal(duration,1920);
   for(let i=1;i<duration/64;i++){playerUpdate.update(player,clock);assert.equal(player.u16(36),1);}
   assert.deepEqual(stoppedLoops,[]);
   playerUpdate.update(player,clock);
   assert.deepEqual(stoppedLoops,[73]);assert.equal(player.u16(36),0);assert.equal(player.i16(34),960);
   assert.equal(player.workView.getInt16(150,true),3840);assert.equal(player.stageFlags&0x20,0x20);
   assert.deepEqual(gameOvers,[]);
   frame();assert.equal(hp(),0);assert.equal(action(),92);
   assert.equal(near.workView.getInt16(80,true),Math.max(0,nearHp-Math.trunc(timing.enemyDamage*near.workView.getInt16(228,true)/100)));
   assert.equal(far.workView.getInt16(80,true),farHp);
   // The source and the propagated reaction use separate durations.
   for(let i=1;i<2*timing.duration+4&&action()!==25;i++)frame();
   assert.equal(action(),25);
   assert.equal(near.workView.getInt16(190,true),49);
   assert.ok(!pool.actors.some(actor=>pool.lifecycle.owns(actor)&&actor.id===301));
   for(const actor of [enemy,near,far])enemies.discard(actor);
   pool.lifecycle.clearPlayers();
   assert.deepEqual(companionStops,[73]);
   assert.equal(pool.lifecycle.size,0);assert.equal(pool.modelBusy.some(Boolean),false);assert.equal(pool.bodyBusy.some(Boolean),false);

   const record=new NativeMapTable(maps).record(93);
   assert.equal(record.geometry,'mp03_bw00_01.bnm');
   const source=await read('data/_map/'+record.geometry);
   map=new NativeMapCollision(source,1000);
   publisher.publish(record,{id:record.id,source,geometry:decodeBnmMap(source,true),collision:map,textures:[]});
   const {markers}=publisher.activeMetadata!;
   const marker=(index:number):WorldPoint=>[markers.getFloat32(index*28,true),markers.getFloat32(index*28+4,true),markers.getFloat32(index*28+8,true)];
   const a=await enemies.create(row.data,row.chunk) as NativePoolActor;
   const b6=await enemies.create(row.data,row.chunk) as NativePoolActor;
   const b10=await enemies.create(row.data,row.chunk) as NativePoolActor;
   const p10=(await factory.createCharacter(1))!;
   pool.lifecycle.players.player=p10;
   for(const [actor,index,material] of [[a,16,6],[b6,19,6],[b10,48,10],[p10,52,10]] as const){
    const p=marker(index);
    assert.equal(map.sampleFloor(...p,0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0}).mask>>>28,material);
    placement.place(actor,p,0);
    const capsules=refreshNativeActorBounds(actor,{shapes:()=>[],
     volumes:()=>({count:0,ends:new Float32Array(actor.bytes.buffer,256,6),radii:new Float32Array(actor.bytes.buffer,72,1)}),
     evaluatePose:unexpected,bonePosition:unexpected});
    assert.ok(capsules);
    actor.bytes[68]=capsules.count;
   }
   const reaction=(actor:NativePoolActor)=>actor.workView.getInt16(190,true);
   assert.ok(Math.hypot(marker(16)[0]-marker(19)[0],marker(16)[1]-marker(19)[1])>timing.radius);
   assert.ok(Math.hypot(marker(48)[0]-marker(52)[0],marker(48)[1]-marker(52)[1])>timing.radius);
   assert.ok(hit(a));enemies.updateControllers(2,clock,poses,motion);
   assert.equal(reaction(a),92);assert.equal(reaction(b6),0);assert.deepEqual(sparks,[]);
   b6.stageFlags|=0x20;
   enemies.updateControllers(1,clock,poses,motion);enemies.updateControllers(2,clock,poses,motion);
   assert.equal(reaction(b6),0);assert.equal(reaction(b10),0);assert.equal(p10.u16(36),0);
   assert.deepEqual(sparks,Array.from({length:4},()=>marker(16)));
   assert.ok(particles.uses(resources.effects.get(93)!));
   b6.stageFlags&=~0x20;
   enemies.updateControllers(1,clock,poses,motion);enemies.updateControllers(2,clock,poses,motion);
   assert.equal(reaction(b6),49);assert.equal(reaction(b10),0);assert.equal(p10.u16(36),0);
   enemies.discard(a);enemies.discard(b6);
   assert.ok(hit(b10));enemies.updateControllers(2,clock,poses,motion);
   assert.equal(reaction(b10),92);assert.equal(p10.u16(36),0);
   const beforeMaterial10=sparks.length;
   enemies.updateControllers(1,clock,poses,motion);
   assert.deepEqual(sparks.slice(beforeMaterial10),Array.from({length:4},()=>marker(48)));
   assert.equal(p10.u16(36),1);assert.equal(p10.u16(1370),9);assert.equal(p10.u16(1368),timing.playerDamage);
   placement.place(b10,marker(16),0);
   p10.stageFlags|=0x20;
   for(let i=1;i<timing.duration;i++){
    enemies.updateControllers(1,clock,poses,motion);
    particles.advanceEmitters(clock.integerDelta);
    particles.advanceParticles(clock.integerDelta,1);
   }
   assert.equal(sparks.length,beforeMaterial10+4*timing.duration);
   assert.deepEqual(sparks.slice(beforeMaterial10+4),Array.from({length:4*(timing.duration-1)},()=>marker(16)));
   enemies.updateControllers(1,clock,poses,motion);
   assert.equal(sparks.length,beforeMaterial10+4*timing.duration);
   enemies.discard(b10);
   pool.lifecycle.clearPlayers();
   assert.equal(pool.lifecycle.size,0);assert.equal(pool.modelBusy.some(Boolean),false);assert.equal(pool.bodyBusy.some(Boolean),false);

   for(const prepared of [false,true]){
    const commands=new NativeContextCommands(contexts,tables,{work:game.work,flags:game.flags,nativeGlobals:g,metadata:b.scanMetadata},
     async path=>prepared?prepareEventArtifact(await read(path)):read(path),
     {create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
    commands.bindEnemyScriptShock((actor,record)=>enemies.forceScriptShock(actor,record));
    commands.bindEnemySightDelay((actor,record)=>enemies.armScriptSightDelay(actor,record));
    for(const [name,event,count] of [['e65_005_003',881,6],['e71_007_004',956,7],['e82_009_005',1099,4]] as const){
     if(!prepared&&event===956)continue;
     const asset=tables.event(event);
     map=new NativeMapCollision(await read('data/_map/'+asset.file.toLowerCase().replace(/_p0\.ev8$/,'.bnm')),1000);
     const linBytes=await read('data/_scr/ha/'+name+'.lin'),lin=prepared?readPreparedLin(prepareLinArtifact(linBytes)):decodeLin(linBytes);
     const instructions=decodeLinInstructions(lin).filter(o=>o.opcode===0x7030&&o.operands[1]===0x3d);
     assert.equal(instructions.length,count);
     b.world.flags=0x100000;
     await commands.event(event);
     const placementRows=new NativeEventFile(await read('data/_evt/'+asset.file)).placements();
     const row=placementRows.find(p=>p.type==='character'&&p.group===2)!;
     const id=tables.characterByName(row.name).id;
     await preloader.prepare(id);
     b.world.flags=0;
     if(event===1099){
      const body=decodeLinInstructions(lin),index=body.findIndex(c=>c.opcode===0x7030&&c.operands[1]===0x51);
      const start=body[index-1],delay=body[index];
      assert.equal(start.opcode,0x7027);
      assert.deepEqual([...delay.operands],[0,0x51,4,75,0,21,0,1]);
      const vm=new LinMachine(lin,{work:game.work,flags:game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
      vm.enterBorrowed(start.offset);
      vm.step();await commands.settled();vm.step();
      assert.equal(vm.pc,delay.offset);
      const actualEvent=contexts.events.find(e=>e.id===event)?.resource as NativeEventDataResource;
      const entry=actualEvent.runtime.placedEnemy(event,21,1)!;
      const rampage=entry.actor as NativePoolActor,hero=factory.createResidentCharacter(1)!;
      const activeNotice=()=>pool.actors.find(actor=>pool.lifecycle.owns(actor)&&actor.id===NATIVE_ENEMY_NOTICE_MODEL);
      const [x,y,z]=rampage.model!.position;
      const originalSelect=selection.select;
      const cueStart=rampageCues.length;
      let ally:NativePoolActor|null=null;
      pool.lifecycle.players.player=hero;
      rampage.physics!.contactFlags|=1;
      globals.float(0x802cdc,.4);globals.float(0x802ce0,.2);
      try{
       assert.equal(vm.step().kind,'continue');
       assert.equal(vm.pc,delay.nextOffset);
       const clearPoint:WorldPoint=[x,Math.fround(y-.85),z];
       placement.place(hero,clearPoint,0);
       frame(); // 03E790 first-update sight gate.
       scanDisabled=true;
       for(let n=0;n<64;n++)frame();
       assert.equal(enemies.inScriptCombat(rampage,entry.record),false);
       scanDisabled=false;
       for(let n=0;n<30;n++)frame();
       placement.place(hero,[9999,9999,z],0);
       for(let n=0;n<64;n++)frame();
       placement.place(hero,clearPoint,0);
       for(let n=0;n<30;n++)frame();
       assert.equal(enemies.inScriptCombat(rampage,entry.record),false);
       assert.equal(activeNotice(),undefined);
       const allyStart=allyNoticeCues.length;
       let calls=0;
       selection.select=()=>{calls++;return null;};
       frame();
       assert.equal(enemies.inScriptCombat(rampage,entry.record),true);
       assert.equal(calls,1);
       assert.deepEqual(rampageCues.slice(cueStart, cueStart+2),[[50023,6],[156,6]]);
       assert.equal(allyNoticeCues.length,allyStart);
       const marker=activeNotice()!;
       assert.equal(marker.model!.parent,rampage.model);
       assert.equal(marker.model!.i16(224),1);
       assert.equal(marker.model!.channels[0]!.resolvedClip?.id,0);
       poses.evaluate(marker.model!,clock);
       const palette=new Float32Array(16);
       poses.renderPalette(marker.model!,[1],palette);
       assert.ok(palette.every(Number.isFinite));
       assert.ok(Math.abs(Math.hypot(palette[0],palette[1],palette[2])-6)<1e-4);
       if(prepared){
        // A receiver placed after the sender entered combat still gets the live broadcast.
        await commands.characters(event,22,1);
        ally=actualEvent.runtime.placedEnemy(event,22,1)!.actor as NativePoolActor;
        ally.physics!.contactFlags|=1;
        frame();
        assert.equal(allyNoticeCues.length,allyStart+1);
        assert.deepEqual(rampageCues.slice(cueStart+2),[[50029,6]]);
        // Isolate the ally's notice response from its own later visual detection.
        scanDisabled=true;
        let reacted=reaction(ally!)===70;
        for(let n=0;n<30;n++){frame();reacted||=reaction(ally!)===70;}
        assert.ok(reacted);
        assert.equal(marker.model!.channels[0]!.clip,2);
        const origin:WorldPoint=[...ally!.model!.position];
        const channel=ally!.model!.channels[0]!;
        placement.place(ally!,[x+.7,y,z],2);frame();
        assert.equal(reaction(ally!),70);
        assert.equal(channel.clip,nativeEnemyMotionClip(6,0));
        placement.place(ally!,[x+5,y,z],0);frame();
        assert.equal(channel.clip,nativeEnemyMotionClip(6,16));
        placement.place(ally!,origin,2);
        for(let n=0;n<29;n++)frame();
        assert.equal(activeNotice(),undefined);
       }
      }finally{
       selection.select=originalSelect;scanDisabled=false;
       if(ally)enemies.discard(ally);
       enemies.discard(rampage);
       pool.lifecycle.players.player=null;
       factory.releaseAttachments(hero);pool.lifecycle.release(hero);
      }
      assert.equal(activeNotice(),undefined);
      // The same placement has a zero sight delay before the script arms 7030/51.
      await commands.characters(event,21,1);
      const ordinary=actualEvent.runtime.placedEnemy(event,21,1)!;
      const lookout=ordinary.actor as NativePoolActor,newHero=factory.createResidentCharacter(1)!;
      const [ox,oy,oz]=lookout.model!.position;
      const ordinaryCueStart=rampageCues.length;
      pool.lifecycle.players.player=newHero;
      lookout.physics!.contactFlags|=1;
      placement.place(newHero,[ox,Math.fround(oy-.85),oz],0);
      try{
       selection.select=()=>null;
       frame();
       assert.equal(enemies.inScriptCombat(lookout,ordinary.record),false);
       assert.equal(activeNotice(),undefined);
       frame();
       assert.equal(enemies.inScriptCombat(lookout,ordinary.record),true);
       assert.deepEqual(rampageCues.slice(ordinaryCueStart),[[50023,6],[156,6]]);
       assert.equal(activeNotice()?.model?.parent,lookout.model);
       const tuningOffset=Number(tuning.readBigUInt64LE(24))+232*(lookout.characterId-5);
       const retainedTicks=60*tuning.readInt16LE(tuningOffset+28);
       assert.ok(retainedTicks>0&&retainedTicks<1800);
       const visiblePoint:WorldPoint=[ox,Math.fround(oy-.85),oz];
       const hiddenPoint:WorldPoint=[9999,9999,oz];
       placement.place(newHero,hiddenPoint,0);
       for(let n=0;n<retainedTicks;n++)frame();
       placement.place(newHero,visiblePoint,0);
       frame();
       assert.equal(enemies.inScriptCombat(lookout,ordinary.record),true);
       assert.equal(rampageCues.length-ordinaryCueStart,2);

       placement.place(newHero,hiddenPoint,0);
       // A visible sample reloads +1658 while keeping phase 3.
       for(let n=0;n<retainedTicks;n++)frame();
       assert.equal(enemies.inScriptCombat(lookout,ordinary.record),true);
       frame();
       assert.equal(enemies.inScriptCombat(lookout,ordinary.record),false);
       assert.equal(reaction(lookout),3);
       assert.equal(lookout.model!.channels[0]!.clip,nativeEnemyMotionClip(6,1));
       assert.equal(activeNotice(),undefined);
       for(let n=0;n<900&&reaction(lookout)===3;n++)frame();
       assert.equal(reaction(lookout),45);
       frame();
       assert.equal(lookout.model!.channels[0]!.clip,nativeEnemyMotionClip(6,73));
       placement.place(newHero,visiblePoint,0);
       frame();
       assert.equal(enemies.inScriptCombat(lookout,ordinary.record),true);
       assert.deepEqual(rampageCues.slice(ordinaryCueStart),[[50023,6],[156,6],[50023,6],[156,6]]);
       assert.equal(activeNotice()?.model?.parent,lookout.model);

       // Allow the native search to expire. Only the combat displacement
       // is supplied here; return movement is produced by the live controller.
       const rngWords=controllerRandom.words.slice(),rngIndex=controllerRandom.index;
       placement.place(newHero,hiddenPoint,0);
       placement.place(lookout,[ox,oy-(prepared?4:1.8),oz],0);
       for(let n=0;n<retainedTicks+1850&&reaction(lookout)!==48;n++)frame();
       assert.equal(reaction(lookout),48);
       assert.equal(lookout.model!.channels[0]!.clip,nativeEnemyMotionClip(6,16));
       const returnBody=lookout.physics!,returnModel=lookout.model!;
       const distance=()=>Math.hypot(ox-returnModel.position[0],oy-returnModel.position[1]);
       const beforeReturn=distance();
       assert.ok(beforeReturn>1.5);
       if(prepared){
        // Hold the physics position outside the outer radius to reproduce
        // a blocked route until the controller's own timeout expires.
        for(let n=0;n<1800;n++){frame();returnBody.pendingMovement.fill(0);assert.equal(reaction(lookout),48);}
        frame();assert.equal(reaction(lookout),30);
        assert.equal(returnModel.channels[0]!.clip,nativeEnemyMotionClip(6,2));
        returnBody.pendingMovement.fill(0);
        for(let n=0;n<4&&!Math.hypot(...returnBody.pendingMovement);n++)frame();
        assert.ok(Math.hypot(...returnBody.pendingMovement)>0);
       }else{
        const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
        for(let n=0;n<180&&reaction(lookout)===48;n++){
         frame();solver.advance(returnBody,[],clock);
         for(let axis=0;axis<3;axis++)returnModel.position[axis]=returnBody.position[axis];
        }
        assert.ok(distance()<1.5,`Return displaced ${beforeReturn} → ${distance()}`);
        // The actual row's action 33 was dispatched before alerting. Restoring
        // the indexed queue reaches its end without replaying that action.
        assert.equal(reaction(lookout),0);
       }
       assert.equal(pool.lifecycle.players.controllers.some(c=>c?.actor===lookout),true);
       controllerRandom.words.set(rngWords);controllerRandom.index=rngIndex;
      }finally{
       selection.select=originalSelect;
       enemies.discard(lookout);
       pool.lifecycle.players.player=null;
       factory.releaseAttachments(newHero);pool.lifecycle.release(newHero);
      }
      assert.equal(activeNotice(),undefined);
      await commands.characters(event,2,1);
      const patrol=actualEvent.runtime.placedEnemy(event,2,1)!.actor as NativePoolActor;
      const animate=motion.update.bind(motion);
      let clipStarts=0;
      motion.update=(model,clock)=>{
       const channel=model.channels[0];
       if(model===patrol.model&&channel?.clip===37&&channel.previousClip===-1)clipStarts++;
       animate(model,clock);
      };
      try{
       frame();assert.equal(reaction(patrol),64);
       for(let n=0;n<1200&&reaction(patrol)===64;n++)frame();
       assert.equal(clipStarts,3);
       assert.equal(reaction(patrol),72);
       assert.equal(patrol.model!.channels[0]!.resolvedClip?.id,37);
      }finally{motion.update=animate;enemies.discard(patrol);}
      if(prepared){
       const idleRow=placementRows.find(p=>p.type==='character'&&p.group===28&&p.id===1)!;
       await preloader.prepare(tables.characterByName(idleRow.name).id);
       const idle=await enemies.create(idleRow.data,idleRow.chunk) as NativePoolActor;
       try{
        const channel=idle.model!.channels[0]!;
        for(let n=0;n<8&&channel.resolvedClip?.id!==171;n++)frame();
        assert.equal(reaction(idle),64);
        assert.equal(channel.resolvedClip?.id,171);
        assert.equal(channel.flags&0x20,0);
       }finally{enemies.discard(idle);}
      }
      if(!prepared)continue;
     }
     if(event===881){
      await resources.effect(NATIVE_SCISSOR_EFFECT);
      const scissorRow=placementRows.find(p=>p.type==='character'&&p.group===2&&p.id===2)!;
      const scissorTarget=await enemies.create(scissorRow.data,scissorRow.chunk) as NativePoolActor;
      const hitType=prepared?16:15,baseHp=scissorTarget.workView.getInt16(80,true);
      const at:WorldPoint=[...scissorTarget.model!.position],source:WorldPoint=[at[0]+1,at[1],at[2]];
      const beforeCharge=scissorCharge,beforeEffects=scissorEffects.length,beforeCues=rampageCues.length;
      assert.equal(reaction(scissorTarget),0); // No wake or forced combat state.
      assert.ok(enemies.offerScissorHit(scissorTarget,source,at,25,hitType));
      assert.equal(enemies.offerScissorHit(scissorTarget,source,at,25,hitType),false);
      enemies.updateControllers(2,clock,poses,motion);
      assert.equal(reaction(scissorTarget),prepared?47:23);
      assert.equal(scissorTarget.workView.getInt16(80,true),baseHp);
      assert.deepEqual(rampageCues[beforeCues],[50024,6]);
      assert.deepEqual(scissorEffects.slice(beforeEffects),[122]);assert.equal(scissorCharge,beforeCharge+1);
      frame();
      assert.equal(scissorTarget.workView.getInt16(80,true),baseHp-25);
      if(prepared){
       const lift=Math.fround(.05);
       for(let i=0;i<60&&scissorTarget.physics!.verticalVelocity<lift;i++)frame();
       assert.equal(scissorTarget.physics!.verticalVelocity,lift);
      }
      enemies.discard(scissorTarget);
      const finisherTarget=await enemies.create(scissorRow.data,scissorRow.chunk) as NativePoolActor;
      const finisherGeneration=finisherTarget.allocationGeneration;
      const finisherHp=finisherTarget.workView.getInt16(80,true);
      assert.equal(reaction(finisherTarget),0);
      assert.ok(enemies.offerFinisherHit(finisherTarget,finisherGeneration,source,25));
      enemies.updateControllers(2,clock,poses,motion);
      assert.equal(reaction(finisherTarget),39);
      assert.equal(finisherTarget.model!.channels[0]!.clip,74);
      frame();
      assert.equal(finisherTarget.workView.getInt16(80,true),finisherHp-25);
      enemies.releaseFinisherTarget(finisherTarget,finisherGeneration);
      frame();
      assert.equal(reaction(finisherTarget),26);
      enemies.discard(finisherTarget);
      const meleeTarget=await enemies.create(scissorRow.data,scissorRow.chunk) as NativePoolActor;
      const melee=pool.lifecycle.players.controllers.find(c=>c?.actor===meleeTarget)!;
      assert.ok('offerEnemyMelee' in melee&&typeof melee.offerEnemyMelee==='function');
      const meleePoint:WorldPoint=[...meleeTarget.model!.position],meleeSource:WorldPoint=[meleePoint[0]+1,meleePoint[1],meleePoint[2]];
      const meleeHp=meleeTarget.workView.getInt16(80,true),meleeScale=meleeTarget.workView.getInt16(224,true);
      const priorMeleeCues=rampageCues.length,priorMeleeImpacts=impacts.length;
      melee.offerEnemyMelee(meleeSource,meleePoint,30);
      melee.offerEnemyMelee(meleeSource,meleePoint,500);
      enemies.updateControllers(2,clock,poses,motion);
      assert.equal(reaction(meleeTarget),23); // kind 7 skips the wake filter even in ordinary state.
      assert.deepEqual(rampageCues.slice(priorMeleeCues),[[50024,6],[101,6]]);
      assert.deepEqual(impacts.slice(priorMeleeImpacts),[7]);
      frame();
      assert.equal(meleeTarget.workView.getInt16(80,true),meleeHp-Math.trunc(30*meleeScale/100));
      if(prepared){
       const hp=meleeTarget.workView.getInt16(80,true),scale=meleeTarget.workView.getInt16(214,true);
       assert.ok(enemies.offerStandardHit(meleeTarget,meleeSource,meleePoint,0,15,false,2));
       enemies.updateControllers(2,clock,poses,motion);
       assert.equal(reaction(meleeTarget),92);
       assert.ok(particles.uses(resources.effects.get(48)!));
       frame();assert.equal(meleeTarget.workView.getInt16(80,true),hp-Math.trunc(15*scale/100));
       enemies.discard(meleeTarget);
       const chained=await enemies.create(scissorRow.data,scissorRow.chunk) as NativePoolActor;
       const controller=pool.lifecycle.players.controllers.find(c=>c?.actor===chained)!;
       assert.ok('offerChainShock' in controller&&typeof controller.offerChainShock==='function');
       controller.offerChainShock(meleeSource,20);
       enemies.updateControllers(2,clock,poses,motion);
       assert.equal(reaction(chained),49);
       const chainEffect=resources.effects.get(49)!;
       assert.ok(particles.uses(chainEffect));
       assert.ok(enemies.offerStandardHit(chained,meleeSource,meleePoint,0,1,false,5));
       enemies.updateControllers(2,clock,poses,motion);
       assert.equal(reaction(chained),49);
       assert.equal(pool.lifecycle.players.selectedController,-1);
       enemies.discard(chained);
       for(let n=0;n<180&&particles.uses(chainEffect);n++){
        particles.advanceEmitters(32);particles.advanceParticles(32,1);
       }
       assert.equal(particles.uses(chainEffect),false);
      }else enemies.discard(meleeTarget);
      await commands.characters(event,2,2);
      const sleeper=pool.lifecycle.players.controllers.find(c=>c!==null)!.actor as NativePoolActor;
      const hp=sleeper.workView.getInt16(80,true),point:WorldPoint=[...sleeper.model!.position];
      frame();frame();
      assert.equal(reaction(sleeper),94);
      for(let i=0;i<419;i++)frame();
      assert.equal(reaction(sleeper),94);
      frame();assert.equal(reaction(sleeper),94);
      frame();assert.notEqual(reaction(sleeper),94);

      // An ordinary round during the authored route activates the class6 prop.
      const impact=[...impacts];
      assert.ok(enemies.offerStandardHit(sleeper,[point[0]+1,point[1],point[2]],point,0,14,false,0));
      enemies.updateControllers(2,clock,poses,motion);
      assert.equal(reaction(sleeper),55);
      assert.equal(sleeper.workView.getInt16(80,true),hp);
      frame();
      const prop=pool.actors.find(a=>pool.lifecycle.owns(a)&&a.id===276&&a.model?.parent===sleeper.model)!;
      assert.ok(prop);assert.equal(prop.model!.channels[0]!.clip,0);
      assert.equal(sleeper.model!.channels[0]!.clip,8); // Class6 semantic 150.
      assert.deepEqual(rampageCues.at(-1),[258,6]);
      assert.deepEqual(impacts,impact);
      if(prepared){
       const p:WorldPoint=[...sleeper.model!.position];
       const rapidDamage=Math.trunc(14*sleeper.workView.getInt16(212,true)/100);
       assert.ok(rapidDamage>0);
       assert.ok(enemies.offerStandardHit(sleeper,[p[0]+1,p[1],p[2]],p,0,14,false,1));
       enemies.updateControllers(2,clock,poses,motion);
       assert.equal(reaction(sleeper),23);
       assert.deepEqual(rampageCues.at(-1),[50024,6]);
       frame();
       assert.equal(sleeper.workView.getInt16(80,true),hp-rapidDamage);
       assert.ok(enemies.offerStandardHit(sleeper,[p[0]+1,p[1],p[2]],p,0,hp,false,0));
       enemies.updateControllers(2,clock,poses,motion);
       frame();
       assert.equal(sleeper.workView.getInt16(80,true),0);
       assert.equal(reaction(sleeper),25);
       for(let i=0;i<1200&&pool.lifecycle.owns(sleeper);i++)frame();
       assert.equal(pool.lifecycle.owns(sleeper),false);
       assert.deepEqual(rampageDrops,[[8,8]]);
       assert.deepEqual(rampageExp,[300]);
       assert.deepEqual(rampageDefeatFx,[0]);
       assert.equal(game.isEnemyDefeated(881,2,2),true);
       assert.equal(game.bytes[0xe36],0x40);
      }else{
       for(let i=0;i<24&&pool.lifecycle.owns(prop);i++)frame();
       assert.equal(sleeper.workView.getInt16(80,true),hp);
       enemies.discard(sleeper);
      }
      assert.equal(pool.lifecycle.owns(prop),false);

      // Enter combat at the existing action queue boundary, keeping the
      // Steam actor, its motion bank and the attached model assets intact.
      const record=placementRows.find(p=>p.type==='character'&&p.group===2&&p.id===2)!.data.slice();
      new DataView(record.buffer,record.byteOffset,record.byteLength).setInt16(2602,21,true);
      const striker=await enemies.create(record,row.chunk) as NativePoolActor;
      const hero=factory.createResidentCharacter(1)!;
      pool.lifecycle.players.player=hero;
      const [x,y,z]=striker.model!.position,side=prepared?1:-1;
      placement.heading(striker,0);striker.workView.setFloat32(68,0,true);
      placement.place(hero,[x+.75,y+side,z],0);
      const select=selection.select,firstCue=rampageCues.length;
      try{
       selection.select=(_input,emit)=>{emit?.({id:14,argument:0,stage:'choice'});return null;};
       frame();assert.equal(reaction(striker),60);
       frame();assert.equal(reaction(striker),11);
       frame();assert.equal(striker.model!.channels[0]!.clip,prepared?19:18);
       const claw=pool.actors.find(a=>pool.lifecycle.owns(a)&&a.id===299&&a.model?.parent===striker.model)!;
       assert.ok(claw);
       assert.equal(claw.model!.channels[0]!.clip,prepared?1:0);
       const charTable=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
       const bone=charTable.getInt16(Number(charTable.getBigUint64(24,true))+72*striker.characterId+28,true),point=new Float32Array(3);
       for(let i=0;i<240&&pool.lifecycle.owns(claw);i++){
        frame();
        if(!hero.hitSource&&(striker.model!.channels[0]!.commands&0xe00000)){
         const sample={...clock};
         poses.evaluate(striker.model!,sample);poses.bonePosition(striker.model!,bone,point,0);
         placement.place(hero,[point[0],point[1],point[2]],0);
         hero.bytes[68]=1;hero.float(72,.2);
         point.forEach((n,i)=>{hero.float(256+4*i,n);hero.float(268+4*i,n);});
         enemies.updateControllers(1,sample,poses,motion);
        }
       }
       assert.equal(pool.lifecycle.owns(claw),false);
       assert.equal(hero.hitSource?.actor,striker);
       assert.equal(hero.u16(1370),7);assert.equal(hero.u16(1368),0);
       assert.deepEqual(rampageCues.slice(firstCue).map(([id])=>id).sort((a,b)=>a-b),[81,50002,50027]);
      }finally{
       selection.select=select;enemies.discard(striker);
       pool.lifecycle.players.player=null;factory.releaseAttachments(hero);pool.lifecycle.release(hero);
      }

      const controlled=await enemies.create(placementRows.find(p=>p.type==='character'&&p.group===2&&p.id===2)!.data,row.chunk) as NativePoolActor;
      const controlTarget=factory.createResidentCharacter(1)!;
      pool.lifecycle.players.player=controlTarget;
      try{
       const [x,y,z]=controlled.model!.position,channel=controlled.model!.channels[0]!;
       placement.heading(controlled,0);
       placement.place(controlTarget,[x+.75,y+1,z],0);
       const hp=controlled.workView.getInt16(80,true),controls=rampageControlStyles.length;
       const controlContact=()=>{
        assert.ok(enemies.offerStandardHit(controlled,[x+2,y,z],[x+.25,y,z],0,1,false,5));
        enemies.updateControllers(2,clock,poses,motion);
       };
       controlContact();
       assert.equal(reaction(controlled),55);
       assert.equal(rampageControlStyles.length,controls);
       frame();
       controlContact();
       assert.equal(controlled.workView.getInt16(80,true),hp);
       assert.deepEqual(rampageControlStyles.slice(controls),[6]);
       assert.equal(pool.lifecycle.players.controllers[pool.lifecycle.players.selectedController]?.actor,controlled);
       globals.word(0x7b92f0,128);globals.word(0x80352e,128);
       frame();
       globals.word(0x80352e,0);
       assert.equal(reaction(controlled),11);
       const strikes=[17,18].map(id=>nativeEnemyMotionClip(6,id));
       for(let n=0;n<180&&!strikes.includes(channel.clip);n++)frame();
       assert.ok(strikes.includes(channel.clip));
       assert.equal(controlled.model!.channels[0],channel);
       enemies.releaseControl();
       assert.equal(pool.lifecycle.players.selectedController,-1);
       assert.ok(pool.lifecycle.owns(controlled));
       const portrait=await read('data/_cg/ha/act_mnkm_en06_uv.btx');
       assert.equal(decodeNativeUiTexture(portrait).width,1024);
      }finally{
       enemies.discard(controlled);
       pool.lifecycle.players.player=null;factory.releaseAttachments(controlTarget);pool.lifecycle.release(controlTarget);
      }

      const charger=await enemies.create(record,row.chunk) as NativePoolActor;
      const chargeTarget=factory.createResidentCharacter(1)!;
      pool.lifecycle.players.player=chargeTarget;
      try{
       const model=charger.model!,body=charger.physics!,origin:WorldPoint=[...model.position];
       const floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
       let heading:number|undefined,openTarget:WorldPoint|undefined,blockedTarget:WorldPoint|undefined;
       for(let i=-16;i<16;i++){
        const angle=Math.fround(i*Math.PI/16),x=origin[0]+5*Math.cos(angle),y=origin[1]+5*Math.sin(angle);
        const ground=map.sampleFloor(x,y,origin[2],0,false,floor).height;
        if(ground===map.noFloor)continue;
        placement.place(chargeTarget,[x,y,ground],0);
        if(nativeRampageChargeReachable(charger,chargeTarget,map,()=>pool.lifecycle.ordered(),floor)){
         heading??=angle;openTarget??=[...chargeTarget.model!.position];
        }else blockedTarget??=[...chargeTarget.model!.position];
        if(openTarget&&blockedTarget)break;
       }
       assert.notEqual(heading,undefined,JSON.stringify({origin,flags:charger.flags,box:[body.halfX,body.halfY,body.flags,chargeTarget.physics!.flags]}));
       assert.ok(openTarget&&blockedTarget);
       placement.place(chargeTarget,openTarget,0);
       placement.heading(charger,heading!);charger.workView.setFloat32(68,heading!,true);
       selection.select=(_input,emit)=>{emit?.({id:prepared?16:15,argument:8,stage:'choice'});return null;};
       const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
       const tickCombat=()=>{
        solver.advance(body,[],{...clock});
        for(let a=0;a<3;a++)model.position[a]=body.position[a];
        frame();
       };
       const chargeAction=prepared?13:12,target:[number,number,number]=[...chargeTarget.model!.position],cuesFrom=rampageCues.length;
       let charged=false,moved=false;
       for(let i=0;i<360&&reaction(charger)!==41;i++){
        tickCombat();
        if(reaction(charger)!==chargeAction)continue;
        const clip=model.channels[0]!.clip;
        if(clip!==(prepared?22:21))continue;
        assert.equal(charger.stageFlags&1,1);
        if(!charged){
         charged=true;
         if(!prepared)placement.place(chargeTarget,[target[0]+.75,target[1]-.75,target[2]],0);
        }
        moved||=Math.hypot(model.position[0]-origin[0],model.position[1]-origin[1])>.25;
       }
       assert.ok(charged&&moved);
       assert.equal(reaction(charger),41);
       assert.equal(charger.stageFlags&1,0);
       if(!prepared)assert.ok(Math.abs(model.heading-heading!)<.00001,'the straight charge holds its original heading');
       frame();
       assert.equal(model.channels[0]!.clip,prepared?24:23);
       assert.deepEqual(rampageCues.slice(cuesFrom),[[264,6],[50027,6]]);
       placement.place(charger,origin,0);
       placement.place(chargeTarget,prepared?openTarget:blockedTarget,0);
       const nextFrom=rampageCues.length;
       if(prepared){
        selection.select=(_input,emit)=>{emit?.({id:17,argument:0,stage:'choice'});return null;};
        for(let i=0;i<360&&reaction(charger)!==56&&reaction(charger)!==57;i++)tickCombat();
        assert.ok([56,57].includes(reaction(charger)));
        tickCombat();
        assert.equal(charger.stageFlags&1,1);
        assert.equal(model.channels[0]!.clip,reaction(charger)===56?17:16);
        assert.ok(rampageCues.slice(nextFrom).some(([id])=>id===257));
       }else{
        for(let i=0;i<360&&reaction(charger)!==12;i++)tickCombat();
        assert.equal(reaction(charger),12);
        assert.equal(charger.stageFlags&1,0);
        tickCombat();assert.equal(reaction(charger),41);
        assert.deepEqual(rampageCues.slice(nextFrom),[[264,6]]);
       }
      }finally{
       selection.select=select;enemies.discard(charger);
       pool.lifecycle.players.player=null;factory.releaseAttachments(chargeTarget);pool.lifecycle.release(chargeTarget);
      }

      for(const form of prepared?[1,5]:[1]){
       await preloader.prepare(form);
       const grappler=await enemies.create(record,row.chunk) as NativePoolActor;
       const captive=factory.createResidentCharacter(form)!;
       pool.lifecycle.players.player=captive;game.nativeBoot.playerModelId=form;
       const characterRows=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
       const alternateBank=characterRows.getInt16(Number(characterRows.getBigUint64(24,true))+72*form+26,true);
       bindNativePlayerMotionBanks(pool,captive,characters,form===1?1:alternateBank);
       captive.workView.setInt32(248,-1,true);
       const [x0,y0,z0]=grappler.model!.position;
       placement.place(captive,[x0+1.5,y0,z0],0);
       const maxHp=nativeMaximumHealth(params,game),hpStart=prepared?maxHp:1;
       game.changePlayerHealth(hpStart-game.playerHealth,maxHp);
       const hitVoices:number[]=[],gameOvers:boolean[]=[],gauge:number[]=[];
       const initialProgress=55,batteryFlags=globals.readByte(0x7b9360);
       if(form===5){globals.word(0x7b93da,initialProgress);globals.byte(0x7b9360,batteryFlags|4);}
       const captiveUpdate=new NativePlayerUpdate(globals,game,params,NativeRandom.seeded(0),undefined,{
        actors:pool.lifecycle,motion,collision:()=>map,playHitVoice:id=>hitVoices.push(id),playFootstep:()=>{},updateWeaponCounter:()=>{},
        updateAlternateAura:()=>{},alternateGauge:{gain:unexpected,recharge:unexpected,drain:progress=>gauge.push(progress)},
        requestGameOver:(_actor,withoutAttacker)=>{if(!gameOvers.length)gameOvers.push(withoutAttacker);},
       });
       captiveUpdate.bindPose(poses);
       for(const [address,value] of [[0x7ebbd4,2],[0x7ebbec,1],[0x802ca4,1]])globals.float(address,value);
       initializeNativeCameraStaticState(globals);
       const cameraInput=new NativeCameraInput(globals,()=>3,{frame:0,sampledFrame:0,x:0,y:0,width:1,height:1,sensitivity:5,captured:false},null);
       const camera=new NativePlayerCamera(globals,pool.lifecycle.players,()=>b.world.flags,()=>pool.lifecycle.ordered(),()=>map,()=>1,cameraInput);
       camera.initialize(0);
       try{
        let choose=true,cameraMode10=false,reach=false,captured=false,released=false,bites=0;
        let prop:NativePoolActor|undefined;
        const cueStart=rampageCues.length;
        const hitPosition=new Float32Array(3);
        selection.select=(_input,emit)=>{if(choose){emit?.({id:18,argument:0,stage:'choice'});choose=false;}return null;};
        for(let i=0;i<840&&!(released&&captured&&captive.u16(36)===0);i++){
         const sample={...clock};
         if(captive.u16(36)===1){
          const channel=captive.model!.channels[0]!;
          if(channel.clip===181&&(channel.flags&4)&&(channel.commands&0x40000000))bites++;
          captiveUpdate.update(captive,sample);
          if(globals.readDword(0x2e4504)===10){
           poses.evaluate(captive.model!,sample);camera.update(undefined,poses);
           assert.equal(camera.trace.at(-1),'0583C0-05A6C0');
           cameraMode10=true;
          }
         }
         enemies.updateControllers(0,sample,poses,motion);
         for(const a of pool.lifecycle.ordered())if(a instanceof NativePoolActor&&a.model){
          a.model.flags&=~0x1000;motion.update(a.model,sample);
         }
         if(!captured&&reaction(grappler)===15&&(grappler.model!.channels[0]!.commands&0xe00000)){
          reach=true;
          assert.equal(grappler.model!.channels[0]!.clip,25);
          poses.evaluate(grappler.model!,sample);poses.bonePosition(grappler.model!,55,hitPosition,0);
          const gz=grappler.model!.position[2];
          captive.bytes[68]=1;captive.float(72,.2);
          hitPosition.forEach((n,axis)=>{captive.float(256+4*axis,n);captive.float(268+4*axis,n);});
          placement.place(captive,[hitPosition[0],hitPosition[1],gz+.31],0);
          enemies.updateControllers(1,sample,poses,motion);
          assert.equal(captive.u16(36),0,'a vertical miss cannot consume the capture');
          placement.place(captive,[hitPosition[0],hitPosition[1],gz],0);
         }
         enemies.updateControllers(1,sample,poses,motion);
         if(!captured&&reaction(grappler)===22){
          captured=true;
          assert.equal(captive.hitSource?.actor,grappler);assert.equal(captive.u16(1370),11);
          assert.equal(captive.u16(1368),0);assert.equal(game.playerHealth,hpStart);
         }
         prop??=pool.actors.find(a=>pool.lifecycle.owns(a)&&a.id===300&&a.model?.parent===grappler.model);
         if(reaction(grappler)===58){
          released=true;assert.equal(grappler.stageFlags&1,0);
         }
         enemies.updateControllers(2,sample,poses,motion);
        }
        assert.ok(reach&&captured&&prop&&released&&cameraMode10);
        assert.equal(pool.lifecycle.owns(prop),false);
        assert.ok([50027,81,261].every(id=>rampageCues.slice(cueStart).some(([played])=>played===id)));
        assert.ok(bites>0);
        assert.equal(game.playerHealth,form===1?Math.max(0,hpStart-bites):hpStart);
        assert.deepEqual(gameOvers,form===1&&hpStart<=bites?[false]:[]);
        assert.deepEqual(hitVoices,[form===1?785:829]);assert.equal(captive.u16(36),0);
        if(form===5){
         assert.equal(globals.readWord(0x7b93da,true),Math.max(0,initialProgress-10*bites));
         assert.deepEqual(gauge,[initialProgress,...Array.from({length:bites},(_,i)=>Math.max(0,initialProgress-10*(i+1)))]);
        }
        assert.equal(captive.hitSource,null);
       }finally{
        selection.select=select;enemies.discard(grappler);
        globals.byte(0x7b9360,batteryFlags);game.nativeBoot.playerModelId=1;
        pool.lifecycle.players.player=null;factory.releaseAttachments(captive);pool.lifecycle.release(captive);
       }
      }
     }
     await commands.characters(event,2,0);
     const group=pool.lifecycle.players.controllers.filter(c=>c!==null).map(c=>c.actor as NativePoolActor);
     assert.equal(group.length,count);
     for(const actor of group)assert.ok(actor.workView.getInt16(80,true)>1);
     const vm=new LinMachine(lin,{work:game.work,flags:game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
     vm.enterBorrowed(instructions[0].offset);
     for(const op of instructions){
      assert.equal(vm.pc,op.offset);
      assert.equal(vm.step().kind,'continue');
     }
     for(const actor of group){assert.equal(reaction(actor),49);assert.equal(actor.workView.getInt16(80,true),1);}
     callbacksEnabled=false;
     for(const phase of [0,1,2] as const)enemies.updateControllers(phase,clock,poses,motion);
     assert.equal(particles.uses(resources.effects.get(49)!),false);
     callbacksEnabled=true;
     let peakParticles=0;
     for(let tick=0;tick<240;tick++){
      frame();particles.advanceEmitters(clock.integerDelta);particles.advanceParticles(clock.integerDelta,clock.normalizedDelta);
      peakParticles=Math.max(peakParticles,particles.pools.particleCount);
     }
     assert.ok(particles.uses(resources.effects.get(49)!));
     assert.ok(peakParticles>0);
     for(const actor of group){
      assert.equal(reaction(actor),49);assert.equal(actor.model!.channels[0]!.clip,51);
      assert.equal(actor.workView.getInt16(80,true),1);enemies.discard(actor);
     }
     assert.equal(pool.lifecycle.size,0);
     for(let tick=0;tick<240&&particles.uses(resources.effects.get(49)!);tick++){
      particles.advanceEmitters(clock.integerDelta);particles.advanceParticles(clock.integerDelta,clock.normalizedDelta);
     }
     assert.equal(particles.uses(resources.effects.get(49)!),false);
    }
   }
  }finally{pool.lifecycle.clearPlayers();for(const effect of resources.effects.values())particles.retire(effect);resources.dispose();}
  assert.equal(particles.pools.emitterCount,0);
 }finally{await reader.close();}
});

test('Steam type 4 borrows EVENT643 WCM and drives the shared side-view player and camera',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,chars,models,effects,params,lin]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','params'].map(name=>read(`data/_dat/${name}64.bnd`)),read('data/_scr/ha/e42_000_000.lin')]);
  const tables=new NativeSceneTables(maps,events,chars,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const eventPath='data/_evt/'+tables.event(643).file,raw=await read(eventPath);
  const event=new NativeEventFile(raw),spawn=event.placements().find(row=>row.type==='player')!,wcm=event.placements().find(row=>row.type==='wcm')!;
  assert.equal(wcm.group,11);assert.equal(tables.modelIdFromEventRecord(wcm.data),389);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(100).file),1000);
  for(const prepared of [false,true]){
   const file=prepared?readPreparedLin(prepareLinArtifact(lin)):decodeLin(lin);
   const command=decodeLinInstructionAt(file,257),{label}=readLinArgumentBlock(file,command);
   const {b,g,h,contexts}=fixture(1,0);
   await contexts.pop();h.commit([42,0,0],file);contexts.attachCurrent(file);
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,
    async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const preload=new NativeCharacterPreloader(chars,resources,state),unexpected=()=>assert.fail('Unexpected side-view owner');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:unexpected});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),actors=pool.lifecycle;
   const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>spawn.position,modelVisibility:()=>0,
    preload:id=>preload.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const motion=new NativeModelMotion(),random=NativeRandom.seeded(31),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const updater=new NativePlayerUpdate(globals,b.game,params,random,undefined,{actors,motion,collision:()=>map,playFootstep:()=>{}});
   const challenge=new NativeTowerChallenge(pool,g,globals,b.game.flags,()=>map,()=>actors.players.player as NativePoolActor|null,
    ()=>false,()=>false,undefined,(a,c)=>updater.updateSideTraversal(a,c));
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    path=>path===eventPath&&prepared?Promise.resolve(prepareEventArtifact(raw)):read(path),{create:unexpected,tag:unexpected},null);
   let temporary:NativePoolActor|null=null;
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:unexpected,motion:unexpected,release:a=>actors.release(a),createWcm:(row,id)=>{
    temporary=placement.createWcm(pool,row,id,()=>false);
    assert.ok(temporary&&actors.owns(temporary));return temporary;
   },takeWcmWork:a=>pool.releaseInteractionCandidateWork(a)});
   commands.bindTowerChallenge({owner:challenge,clock:()=>clock});
   b.world.flags|=0x100000;
   await commands.event(643);await preload.prepare(1);
   b.world.flags&=~0x100000;
   const player=factory.createResidentCharacter(1)!;
   const model=player.model!,body=player.physics!,channel=model.channels[0]!;
   try{
    actors.players.player=player;
    player.update=unexpected;
    bindNativePlayerMotionBanks(pool,player,chars,1);
    const characterRow=Number(chars.readBigUInt64LE(24))+72;
    for(const [src,dst] of [[40,52],[44,48],[48,60],[52,56],[56,64],[60,76]])
     player.workView.setFloat32(dst,chars.readFloatLE(characterRow+src),true);
    body.flags|=0x1004;globals.float(0x802ca4,1);
    globals.float(0x2e4408,Math.PI);globals.word(0x7b92cc,0x40);
    const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
    vm.enterBorrowed(command.offset);
    const priorSize=actors.size;
    const starting=vm.step();assert.equal(starting.kind,'yield',JSON.stringify(starting));assert.equal(vm.pc,command.offset);
    assert.equal(challenge.active,false);
    await commands.settled();assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,label.nextOffset);
    assert.ok(temporary&&!actors.owns(temporary));
    assert.equal(actors.interactionCandidate().kind,'released');
    assert.equal(actors.size,priorSize);
    assert.equal(body.flags&0x1004,0);
    assert.equal(b.world.flags&0x800,0x800);
    assert.notEqual(player.update,unexpected);
    const getView=()=>Array.from({length:6},(_,i)=>globals.readFloat(0x802cc4+4*i));
    const data=new DataView(wcm.data.buffer,wcm.data.byteOffset,wcm.data.byteLength);
    const initial=[100,104,108,120,124,128].map(at=>data.getFloat32(at,true));
    assert.deepEqual(getView(),initial);
    const project=()=>{
     const [ex,ey,ez,tx,ty,tz]=getView();
     const view={eye:[ex,ey,ez] as WorldPoint,target:[tx,ty,tz] as WorldPoint,yaw:globals.readFloat(0x802cdc),
      pitch:globals.readFloat(0x802ce0),roll:0,zoom:1,near:.1,far:300,fov:Math.PI/3,logicalWidth:960,logicalHeight:544,specialUp:false,shakeTicks:0};
     challenge.projectSidePlayer({...nativeCameraMatrices(view),logicalWidth:960,logicalHeight:544});
    };
    const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
    const tick=()=>{
     player.update!(player,clock);
     motion.update(model,clock);
     solver.advance(body,[body],clock);
     body.position.forEach((value,i)=>{model.position[i]=value;});
     challenge.updateChallengeCamera();
     project();
    };
    globals.float(0x803520,128);globals.float(0x80351c,Math.PI/2);tick();
    assert.equal(channel.clip,1);assert.deepEqual(getView(),initial);
    const [x,y]=body.position;
    globals.float(0x80351c,0);project();
    let walked=false;
    for(let i=0;i<20;i++){tick();walked||=channel.resolvedClip?.id===7;}
    assert.ok(walked);assert.ok(body.position[1]>y);assert.ok(Math.abs(body.position[0]-x)<.001);
    assert.ok(Number.isFinite(model.f32(24))&&model.f32(24)!==0);
    assert.ok(globals.readFloat(0x802cc8)>initial[1]);assert.ok(globals.readFloat(0x802cd4)>initial[4]);
    globals.word(0x80352c,0x40);tick();
    assert.equal(channel.clip,15);assert.equal(player.workView.getInt16(274,true),480);
    globals.word(0x80352c,0);tick();assert.equal(player.workView.getInt16(274,true),448);
    const farSide=body.position[1],sideView=globals.readFloat(0x802cc8);
    globals.float(0x80351c,Math.PI);
    for(let i=0;i<50;i++)tick();
    assert.ok(body.position[1]<farSide);
    assert.ok(globals.readFloat(0x802cc8)<sideView);
    globals.float(0x803520,0);tick();assert.equal(channel.clip,1);
    assert.strictEqual(player.model,model);assert.strictEqual(player.physics,body);assert.strictEqual(model.channels[0],channel);
    await contexts.pop();
    assert.equal(challenge.active,false);assert.equal(b.world.flags&0x800,0);assert.equal(player.update,unexpected);
    if(prepared){
     h.commit([42,0,0],file);contexts.attachCurrent(file);
     b.world.flags|=0x100000;await commands.event(643);b.world.flags&=~0x100000;
     const canceled=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
     canceled.enterBorrowed(command.offset);
     assert.equal(canceled.step().kind,'yield');
     const previous=temporary;
     await contexts.pop();await commands.settled();
     assert.equal(canceled.step().kind,'blocked');
     assert.match(String(commands.preparationError),/disposed during preparation|preparation cancelled/);
     assert.equal(challenge.active,false);assert.equal(temporary,previous);
     assert.equal(actors.size,priorSize);
    }
   }finally{
    challenge.clear();actors.players.player=null;
    factory.releaseAttachments(player);actors.release(player);resources.dispose();
   }
   assert.equal(actors.size,0);
  }
 }finally{await reader.close();}
});

test('Steam EVENT727 target challenges use the authored volumes and pooled target motions',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,enemies,params,kotodama,raw]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy','params','kotodama'].map(name=>read(`data/_dat/${name}64.bnd`)),read('data/_scr/ha/e53_001_001.lin')]);
  const tables=new NativeSceneTables(maps,events,characters,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(83).file),1000),eventData=await read('data/_evt/'+tables.event(727).file);
  const tuning=new DataView(enemies.buffer,enemies.byteOffset,enemies.byteLength);
  const hp=tuning.getInt16(Number(tuning.getBigUint64(24,true))+6*232+4,true);
  assert.equal(hp,300);
  for(const type of [1,2] as const){
   const prepared=type===2,file=prepared?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw);
   const {b,g,h,contexts}=fixture(1,0x100000);await contexts.pop();h.commit([53,1,1],file);contexts.attachCurrent(file);
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const preload=new NativeCharacterPreloader(characters,resources,state),unexpected=()=>assert.fail('Unexpected challenge dependency');
   const owners={player:null as NativePoolActor|null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
   const pool=new NativeActorPool(resources,owners,{worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:unexpected});
   const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
   const startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},random=NativeRandom.seeded(8),motion=new NativeModelMotion();
   const particle=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random),cueIds:number[]=[];
   const floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
   const pose=new NativeModelPose(pool),data=new NativeKotodamaReset(kotodama);
   data.reset(b.game);
   const shots=new NativePlayerShots(pool,startup,data,particle,placement,()=>{},()=>{});
   const input=new NativeCameraInput(startup,()=>2,{frame:0,sampledFrame:0,x:0,y:0,width:2,height:2,sensitivity:5,captured:false},null);
   const camera=new NativePlayerCamera(startup,owners,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>2,input);
   const cp=decodeNativeCameraParameters(params,nativeCameraParameterIndex(1));
   [cp.pitchDegrees,cp.distance,cp.lateralOffset,cp.heightOffset,cp.inputSpeed,cp.minPitchDegrees,cp.maxPitchDegrees,cp.zoom]
    .forEach((value,i)=>startup.float(0x7ebbd0+i*4,value));
   startup.dword(0x2e4504,1);startup.float(0x802ca4,1);startup.word(0x7b92d0,32);
   const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>b.world.flags,modelVisibility:()=>0,
    initialPosition:()=>[192,-230,0],preload:id=>preload.prepare(id),update:unexpected,enterState1:unexpected,motionBanks:unexpected,camera:unexpected});
   const challenge=new NativeTowerChallenge(pool,g,startup,b.game.flags,()=>map,()=>owners.player,()=>false,()=>false);
   const release=(actor:NativePoolActor)=>{factory.releaseAttachments(actor);actors.release(actor);};
   challenge.bindTargetChallenge({globals:startup,actors,random,placement,
    async prepare(current){
     for(const id of [6,11])await factory.prepareCharacter(id,current);
     for(const id of [42,44])if(!resources.motions.has(id))await resources.motion(id);
     for(const id of [43,258])await resources.ensureEventModel(id);
     for(const id of [29,31,150]){await resources.effect(id);particle.prepare(resources.effects.get(id)!);}
     return hp;
    },
    create(kind,position,heading){
     const actor=factory.createResidentCharacter(kind?11:6)!;
     pool.bindMotion(actor,kind?44:42);placement.place(actor,position,0);placement.heading(actor,heading);return actor;
    },
    release,effect:(id,position)=>particle.start(resources.effects.get(id)!,position),cue:id=>cueIds.push(id),
    camera:(actor,point,initial)=>camera.focusTargetChallenge(actor,point,initial),
    arm:actor=>attachNativeTargetArms(actor,pool,a=>factory.releaseAttachments(a)),disarm:a=>factory.releaseAttachments(a),
    bone:(actor,index,clock)=>{pose.evaluate(actor.model!,clock);return pose.bonePoint(actor.model!,index,[0,0,0]);},
    surface:(actor,clock)=>applyNativeActorSurface(actor,actor,startup,map,floor,clock.integerDelta),
   });
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async()=>prepared?prepareEventArtifact(eventData):eventData,{create:unexpected,tag:unexpected},null);
   commands.bindTowerChallenge({owner:challenge,clock:()=>clock});
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(record,model,animation)=>placement.createObject(pool,record,model,animation),release:a=>actors.release(a),motion:unexpected});
   try{
    await commands.event(727);
    const placements=[348,354].map(pc=>decodeLinInstructionAt(file,pc));
    for(const place of placements)await commands.prepassHandlers.get(0x701d)!(place);
    b.world.flags=0;
    for(const place of placements){
     commands.execute(place);await commands.settled();assert.deepEqual(commands.execute(place),{yield:false});
    }
    await preload.prepare(1);
    const player=owners.player=factory.createResidentCharacter(1)!;startup.cameraActor=player;
    const resource=contexts.events[0].resource as NativeEventDataResource;
    const rect=resource.volumes.find(v=>v.group===2&&v.id===type)!;
    const center:WorldPoint=[(rect.cornerA[0]+rect.cornerB[0])/2,(rect.cornerA[1]+rect.cornerB[1])/2,rect.cornerA[2]];
    const count=()=>[...actors.ordered()].filter((a):a is NativePoolActor=>a instanceof NativePoolActor&&[6,11].includes(a.characterId));
    const vm=new LinMachine(file,{host:commands,work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared'});
    vm.enterBorrowed(type===1?688:822);assert.equal(vm.step().kind,'yield');
    await commands.settled();assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,type===1?698:832);
    assert.ok(challenge.active);assert.equal(count().length,0);
    placement.place(player,[Math.min(rect.cornerA[0],rect.cornerB[0])-1,center[1],center[2]],0);
    challenge.updateChallengeCamera(clock);assert.equal(count().length,0);
    placement.place(player,center,0);
    challenge.updateChallengeCamera(clock);
    const targets=count();
    assert.equal(targets.length,12);assert.ok(targets.every(a=>a.model!.flags&1));
    const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
    const tick=()=>{
     for(const actor of [...actors.ordered()])if(actor instanceof NativePoolActor)actor.update?.(actor,clock);
     const live=[...actors.ordered()].filter((actor):actor is NativePoolActor=>actor instanceof NativePoolActor);
     const bodies=live.flatMap(actor=>actor.physics&&!(actor.physics.flags&0x90)?[actor.physics]:[]);
     for(const actor of live){
      if(actor.physics&&actor.model){
       solver.advance(actor.physics,bodies,clock);
       actor.physics.position.forEach((value,index)=>actor.model!.position[index]=value);
      }
      if(actor.model){
       motion.update(actor.model,clock);
       actor.model.flags&=~0x1000;
      }
     }
     if(startup.cameraOverride)camera.update();
     challenge.updateChallengeCamera(clock);
    };
    for(let i=0;i<64&&!targets.some(a=>a.flags&0x400);i++)tick();
    const exposed=targets.filter(a=>a.flags&0x400);
    assert.equal(exposed.length,6);
    assert.equal(exposed.filter(a=>a.characterId===11).length,type===1?1:0);
    assert.ok(camera.updates>0);assert.equal(startup.cameraOverride,null);
    assert.equal(startup.readFloat(0x2e44f4),Math.fround(cp.distance+.5));
    for(const actor of exposed){
     const body=actor.physics!,point=resource.placements.find(p=>p.type==='object'&&p.group===type+2&&
      p.position[0]===body.position[0]&&p.position[1]===body.position[1]);
     assert.ok(point);assert.equal(body.position[2],Math.fround(point.position[2]+.5));
    }
    const struck=exposed.find(a=>a.characterId===(type===1?11:6))!;
    if(type===1){
     assert.deepEqual(struck.attachments.map(a=>a?.id),[43,258,43,258]);
     assert.deepEqual(struck.attachments.map(a=>a?.model?.i16(224)),[29,29,45,45]);
    }
    const targetBody=struck.physics!,targetModel=struck.model!;
    const capsules=Array.from({length:targetBody.view.getInt32(1584,true)},(_,i)=>({
     boneA:targetBody.i16(112+4*i),boneB:targetBody.i16(114+4*i),radius:targetBody.f32(1400+4*i),
     localA:targetBody.point(296+24*i),localB:targetBody.point(308+24*i),
    }));
    const bounds=refreshNativeActorBounds(struck,{shapes:()=>capsules,volumes:()=>({
     count:0,ends:new Float32Array(struck.bytes.buffer,256,46*6),radii:new Float32Array(struck.bytes.buffer,72,46)}),
     evaluatePose:()=>pose.evaluate(targetModel,clock),bonePosition:(_model,bone,out,at)=>pose.bonePosition(targetModel,bone,out,at)})!;
    assert.ok(bounds.count>0);
    struck.bytes[68]=bounds.count;
    await Promise.all([resources.ensureEventModel(4),resources.ensureEventModel(256),shots.prepare()]);
    const weapon=pool.allocate(4,1)!;
    const probe=pool.allocateBody()!;
    startup.aimingBody=probe;probe.halfX=.2;
    startup.byte(0x317360,1);startup.dword(0x313cf0,data.value(384));
    startup.float(0x317370,40);startup.float(0x317390,4);
    const muzzle=[bounds.ends[0]-.2,bounds.ends[1],(bounds.ends[2]+bounds.ends[5])/2];
    muzzle.forEach((value,i)=>{startup.float(0x317340+4*i,value);startup.float(0x317350+4*i,value+(i===0?2:0));});
    shots.fire(weapon,false,pose,clock);
    const round=[...actors.ordered()].find(a=>a.id===256);
    assert.ok(round instanceof NativePoolActor);
    round.update!(round,clock);
    shots.collide(solver,[targetBody],clock,{game:b.game,enemies:{offerStandardHit:unexpected}});
    assert.ok(struck.u16(1368)>0);
    assert.equal(struck.u16(36),1);
    tick();
    actors.release(weapon);startup.aimingBody=null;pool.releaseBody(probe);
    assert.equal(struck.model!.channels[0]!.clip,55);
    assert.deepEqual(cueIds,[]);
    if(type===1){
     const bomb=struck.attachments[0]!,tail=struck.attachments[1]!;
     for(let i=0;i<210&&struck.attachments[0];i++)tick();
     assert.equal(struck.attachments[0],null);assert.equal(struck.attachments[1],null);
     assert.strictEqual(tail.model!.parent,bomb.model);assert.equal(tail.model!.i16(224),1);
     const launch=[...bomb.model!.position];
     for(let i=0;i<260&&!cueIds.length;i++)tick();
     assert.notDeepEqual([...bomb.model!.position],launch);
     assert.deepEqual(cueIds,[180]);
     // Isolate the original blast shape with a known player position.
     placement.place(player,[...bomb.model!.position],0);
     player.flags|=1;
     player.bytes[68]=refreshNativeActorBounds(player,{shapes:()=>[],volumes:()=>({count:0,
      ends:new Float32Array(player.bytes.buffer,256,6),radii:new Float32Array(player.bytes.buffer,72,1)}),
      evaluatePose:unexpected,bonePosition:unexpected})!.count;
     tick();assert.equal(player.u16(36),1);assert.equal(player.u16(1368),1);assert.equal(player.u16(1370),8);
     assert.equal(player.hitSource,null);
     b.game.nativeBoot.playerModelId=1;
     bindNativePlayerMotionBanks(pool,player,characters,1);
     player.workView.setInt32(248,-1,true);
     const maxHP=nativeMaximumHealth(params,b.game),hitVoices:number[]=[];
     b.game.changePlayerHealth(maxHP,maxHP);
     const update=new NativePlayerUpdate(startup,b.game,params,random,undefined,{actors,motion,collision:()=>map,
      playHitVoice:id=>hitVoices.push(id),updateWeaponCounter:()=>{}});
     update.bindPose(pose);update.update(player,clock);
     assert.equal(b.game.playerHealth,maxHP-1);
     assert.ok([82,83].includes(player.model!.channels[0]!.clip));
     assert.deepEqual(hitVoices,[786]);
     player.flags&=~1;player.bytes[68]=0;
     for(let i=0;i<32&&actors.owns(bomb);i++)tick();
     assert.equal(actors.owns(bomb),false);assert.equal(actors.owns(tail),false);
     const placed=(group:number,id:number)=>{
      const task=resource.runtime.tasks.find(t=>t.type===38&&t.group===group)!;
      const index=task.records.findIndex(row=>(row[10]|row[11]<<8)===id);
      const actor=task.actors?.[index];
      assert.ok(actor instanceof NativePoolActor&&actors.owns(actor));
      return actor;
     };
     const anchor=placed(10,1),scenery=[2,1,3].map(id=>placed(5,id));
     const poses=scenery.map(a=>[...a.model!.position]);
     // Supply a lethal mailbox after the real projectile case to isolate recovery.
     struck.word(1368,hp);struck.word(36,1);tick();
     assert.equal(struck.model!.channels[0]!.clip,55);
     assert.deepEqual(cueIds,[180,180]);
     for(let i=1;i<60;i++)tick();
     assert.equal(challenge.active,true);assert.equal(actors.owns(anchor),true);
     tick();
     assert.equal(challenge.active,false);assert.equal(actors.owns(anchor),false);
     assert.equal(startup.cameraOverride,null);
     assert.ok(scenery.every(a=>actors.owns(a)&&a.flags===64&&a.physics!.verticalVelocity>0));
     tick();
     for(const [i,a] of scenery.entries()){
      assert.ok(a.model!.u32(248)&0x10000000);
      assert.ok(a.model!.bytes[217]>=8&&a.model!.bytes[217]<127);
      assert.notDeepEqual([...a.model!.position],poses[i]);
     }
     for(let i=0;i<120&&scenery.some(a=>actors.owns(a));i++)tick();
     assert.ok(scenery.every(a=>!actors.owns(a)));
    }
    await contexts.pop();
    assert.equal(challenge.active,false);assert.equal(count().length,0);assert.equal(startup.cameraOverride,null);
    assert.strictEqual(owners.player,player);
   }finally{
    shots.clear();if(startup.aimingBody)pool.releaseBody(startup.aimingBody as NativeActorBody);
    challenge.clear();while(h.depth<8)await contexts.pop();actors.releaseAll();resetNativeParticlePools(particle.pools);resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam EVENT1117 crossing signals return the same player to normal form and release the fixed camera',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,chars,models,effects,params,flash,raw]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','params','FlashTexUV'].map(name=>read(`data/_dat/${name}64.bnd`)),read('data/_scr/ha/e83_000_005.lin')]);
  const tables=new NativeSceneTables(maps,events,chars,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(175).file),1000);
  for(const prepared of [false,true]){
   const file=prepared?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw);
   const {b,g,h,contexts}=fixture(1,0x100000);await contexts.pop();h.commit([83,0,5],file);contexts.attachCurrent(file);
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>b.game.work[22]};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const preload=new NativeCharacterPreloader(chars,resources,state),unexpected=()=>assert.fail('Unexpected crossing dependency');
   const owner={player:null as NativePoolActor|null,chasers:[null,null] as [NativePoolActor|null,NativePoolActor|null],
    attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
   const pool=new NativeActorPool(resources,owner,{worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),
    releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
   const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},motion=new NativeModelMotion(),pose=new NativeModelPose(pool),random=NativeRandom.seeded(1);
   initializeNativeCameraStaticState(globals);initializeNativeUiStaticState(globals);
   const input=new NativeCameraInput(globals,()=>2,{frame:0,sampledFrame:0,x:1,y:1,width:2,height:2,sensitivity:5,captured:false},null);
   const camera=new NativePlayerCamera(globals,owner,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>2,input);
   const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[-15.75,301.77,87.627],
    modelVisibility:()=>0,preload:id=>preload.prepare(id),enterState1:unexpected,motionBanks:(actor,bank)=>bindNativePlayerMotionBanks(pool,actor,chars,bank),camera:unexpected,update:unexpected});
   const chasers=new NativePlayerChasers(factory,b.game,chars,params,placement,{globals,motion,random,collision:()=>map,cue:()=>{}});
   const ui=new NativeUiResources({textureLifetime:'managed',allocationPolicy:()=>({heapTag:29,forcePool:false}),worldFlags:()=>b.world.flags,
    resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
    texture:async bytes=>{const t=decodeNativeUiTexture(bytes);return {...t,resource:t};},
    releaseTexture:()=>{},occupied:()=>false});
   const hud=new NativeGameUi(ui,b.game,globals,new NativeFlashTable(flash),()=>2),swaps:number[]=[],cues:number[]=[],restores:number[]=[];
   const audio=new GameplayHost({nativeBgm:{memory:b.memory,playing:()=>true,start:async id=>{cues.push(id);},stop:unexpected}});
   let music:Promise<void>|undefined;
   const form=new NativePlayerFormChange({globals,ui,random,prepare:async (id,companion)=>{
    assert.equal(companion,true);await preload.prepare(id);await preload.prepare(4);
   },changeMusic:()=>{music=audio.changePlayerBgm(()=>true);},clearAimUi:unexpected,setOverlayVisible:unexpected,play:unexpected,updateCamera:unexpected,
   swap(actor,id,c){
    swaps.push(id);factory.replacePlayerForm(actor,id,[actor.physics!]);b.game.nativeBoot.playerModelId=id;
    factory.replaceChaserForm(owner.chasers[0]!,4);b.game.chaserSlots[0]=4;
    requestNativePlayerMotion(actor,1,0,false,true,motion);motion.update(actor.model!,c);hud.setSmallHud(false);
   }});
   const challenge=new NativeTowerChallenge(pool,g,globals,b.game.flags,()=>map,()=>owner.player,()=>false,()=>false);
   challenge.bindCrossingForm(form);
   const update=new NativePlayerUpdate(globals,b.game,params,random,undefined,{actors,motion,collision:()=>map,playerForm:form,
    updateAlternateAura:()=>{},updateWeaponCounter:()=>{},playFootstep:()=>{},playWeaponSelectionCue:()=>{},interactionPrompt:()=>{},traversal:{placement,
     moveChasers:unexpected,crossingChasers:{pause:()=>chasers.pauseForCrossing(),follow:(p,d)=>chasers.followCrossing(p,d),finish:over=>chasers.finishCrossing(over)},
     restoreCamera:(actor,heading)=>{restores.push(heading);camera.restoreTraversal(actor,heading);},
     crossingChallenge:(actor,over,c)=>challenge.crossingSignal(over,c,actor)}});
   update.bindPose(pose);camera.bindTraversalTuning(params);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{const bytes=await read(path);return prepared?prepareEventArtifact(bytes):bytes;},{create:unexpected,tag:unexpected},null);
   commands.bindTowerChallenge({owner:challenge,clock:()=>clock});
   commands.bindRectCrossing((heading,variant)=>update.offerRectCrossing(heading,variant));
   try{
    await commands.event(1117);await commands.event(1116);await preload.prepare(5);await preload.prepare(1);await preload.prepareMotionSet(6);
    b.world.flags=0;b.game.work[22]=2;b.game.nativeBoot.playerModelId=5;b.game.gameFlags.flags|=4;
    await hud.prepare();hud.initializeKotodama(0);hud.health.initializePlayerHealth(params,false);hud.setSmallHud(true);
    const player=owner.player=factory.createResidentCharacter(5)!;
    player.stateId=1;player.workView.setInt32(248,-1,true);player.workView.setInt16(120,130,true);
    bindNativePlayerMotionBanks(pool,player,chars,3);
    const row=Number(chars.readBigUInt64LE(24))+72*5;
    for(const [src,dst] of [[40,52],[44,48],[48,60],[52,56],[56,64],[60,76]])player.workView.setFloat32(dst,chars.readFloatLE(row+src),true);
    globals.cameraActor=player;globals.cameraBody=pool.allocateBody()!;
    globals.word(0x7b92d0,32);globals.float(0x802ca4,1);globals.float(0x7ebbd4,4);globals.float(0x7ebbec,1);globals.float(0x2e44f8,1);
    globals.dword(0x7ebcd0,6);
    b.game.chaserSlots[0]=1;await chasers.create();
    const partner=owner.chasers[0]!,serial=player.serial,generation=player.allocationGeneration;
    const oldModel=player.model,oldBody=player.physics,textures=ui.textures.size;
    const triggerRows=contexts.callbacks.filter(t=>t.eventId===1116&&t.group===2);
    const {machine:vm}=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:commands},h,async()=>raw);
    vm.enterBorrowed(69);const begin=vm.step();assert.equal(begin.kind,'yield',JSON.stringify(begin));
    assert.equal(b.world.flags&0x1800,0);
    await commands.settled();assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,111);
    assert.equal(b.world.flags&0x1800,0x1000);
    const terminal=decodeLinInstructions(file).findLast(c=>c.opcode===0x7025)!;
    vm.enterBorrowed(terminal.offset);assert.equal(vm.step().kind,'boundary');
    contexts.installCallbacks(triggerRows);
    b.game.work[7]=5;b.game.work[8]=56; // Prerequisites of the first authored RECT handler.
    const tick=()=>{
     update.update(player,clock);
     for(const a of [player,...player.attachments])if(a?.model){motion.update(a.model,clock);a.model.flags&=~0x1000;}
     partner.update!(partner,clock);motion.update(partner.model!,clock);
     pose.evaluate(player.model!,clock);camera.update(undefined,pose);
     challenge.updateChallengeCamera();
    };
    for(const [id,pc,expected] of [[1,880,9],[2,912,10]] as const){
     const trigger=triggerRows.find(t=>t.id===id);
     assert.ok(trigger);
     placement.place(player,[(trigger.minimum[0]+trigger.maximum[0])/2,(trigger.minimum[1]+trigger.maximum[1])/2,trigger.centerZ],0);
     placement.heading(player,(trigger.action+180)*Math.PI/180);
     player.workView.setUint32(100,0x100,true);
     contexts.callWorldCallback(trigger);
     while(vm.pc<pc)assert.equal(vm.step().kind,'continue');
     assert.equal(vm.pc,pc);assert.equal(vm.step().kind,'continue');
     const completed=vm.run(16).event;
     assert.equal(completed.kind,'yield');assert.equal(completed.reason,'context-return');
     assert.equal(vm.step().kind,'boundary');
     globals.word(0x80352e,32);tick();globals.word(0x80352e,0);
     assert.equal(player.u16(36),expected);tick();
     player.physics!.contactFlags=4;
     for(let i=0;i<480&&player.u16(36)!==0;i++)tick();
     assert.equal(player.u16(36),0);
     assert.equal(b.world.flags&0x1800,id===1?0x1800:0x1000);
     assert.equal(restores.length,id-1);
     if(id===1){
      assert.equal(player.characterId,1);assert.equal(partner.characterId,4);
      assert.notEqual(player.model,oldModel);assert.notEqual(player.physics,oldBody);
      assert.equal(globals.readByte(0x786609),0);assert.equal(globals.readWord(0x317d90),0);
      assert.deepEqual(swaps,[1]);await music;assert.deepEqual(cues,[6]);
      assert.equal(ui.textures.size,textures);
      assert.equal(globals.readFloat(0x802cd8),Math.fround(player.physics!.position[2]+25));
      assert.ok(Math.abs(globals.readFloat(0x802ce4)-.8)<1e-6);
      assert.ok(Math.abs(globals.readFloat(0x802ce0)+Math.PI/18)<1e-6);
     }
    }
    assert.strictEqual(owner.player,player);assert.strictEqual(owner.chasers[0],partner);
    assert.equal(player.serial,serial);assert.equal(player.allocationGeneration,generation);
    while(h.depth<8)await contexts.pop();
    assert.equal(challenge.active,false);assert.equal(b.world.flags&0x1800,0);
   }finally{
    challenge.clear();while(h.depth<8)await contexts.pop();
    for(const actor of [owner.player,owner.chasers[0]])if(actor){factory.releaseAttachments(actor);actors.release(actor);}
    if(globals.cameraBody)pool.releaseBody(globals.cameraBody);
    hud.dispose();ui.dispose();resources.dispose();
   }
   assert.equal(actors.size,0);
  }
 }finally{await reader.close();}
});

test('Steam tower challenges use the installed sweep tables, PLIST beams and shared controllers',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 const read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,chars,models,effects,tuning,params]=await Promise.all(['maps','event','character','pchr','ptcl','enemy','params'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,chars,models),paths=new Set(reader.index.assets.map(a=>a.path));
  for(const [section,id,mapId,beamCount,prepared] of [[0,992,114,42,false],[1,995,115,42,true],[2,998,116,66,true]] as const){
   const bytes=await read(`data/_scr/ha/e77_00${section}_004.lin`);
   const file=prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes);
   const instructions=decodeLinInstructions(file),command=instructions.find(c=>c.opcode===0x7030&&c.operands[1]===0x1a&&c.operands[3]===6&&c.operands[5]===1)!;
   const {label}=readLinArgumentBlock(file,command),eventPath='data/_evt/'+tables.event(id).file;
   const raw=await read(eventPath),data=prepared?prepareEventArtifact(raw):raw;
   const {b,g,h,contexts}=fixture(1,0x100000);
   const random=NativeRandom.seeded(31);g.random=random;
   await contexts.pop(0);h.commit([77,section,4],file);contexts.attachCurrent(file);
   let map=new NativeMapCollision(await read('data/_map/'+tables.map(mapId).file),1000);
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,
    read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const player=new NativePoolActor(-1);player.model=new NativeActorModel(-1);
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected attachment cleanup')});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const unexpected=()=>assert.fail('Unexpected player dependency');
   const preload=new NativeCharacterPreloader(chars,resources,state);
   const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
    preload:id=>preload.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(1));
   const attackCues:Array<[number,number]>=[],explosions:number[]=[],experience:number[]=[],recordedDefeats:number[]=[],deathEffects:number[]=[];
   const projectileCues:number[]=[],projectileEffectStops:number[]=[];
   const ballRollCues:number[]=[],ballRollStops:number[]=[],ballHitEffects:number[]=[],rescueVoices:number[]=[],controlStyles:number[]=[];
   const residueReleased:string[]=[];
   const residueUi=new NativeUiResources<string>({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
    load:read,texture:async bytes=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:'residue'};},
    releaseTexture:id=>residueReleased.push(id),occupied:()=>false});
   const aiming=new NativePlayerAiming(pool,startup,residueUi);
   let aiChoice:number|undefined,aiArgument=0,scoutAlarms=0;
   let ballScissorCharges=0;
   const ballShockCues:number[]=[],ballShockEffects:number[]=[];
   const shockTuning=nativeEnemyShockTiming(new DataView(params.buffer,params.byteOffset,params.byteLength),Number(params.readBigUInt64LE(24)));
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true,
    surfaceGlobals:startup,beginControl:style=>controlStyles.push(style),
    scissorCharge:()=>{ballScissorCharges++;},
    shock:{...shockTuning,cue:id=>ballShockCues.push(id),effect:(id,position,heading)=>{
     ballShockEffects.push(id);
     return particles.start(resources.effects.get(id)!,[...position],heading);
    }},
    projectileRandom:g.random,
    contactProjectileSpread:Math.fround(params.readInt32LE(Number(params.readBigUInt64LE(24))+1296)/100),
    flyingWindupTicks:params.readInt16LE(Number(params.readBigUInt64LE(24))+1308),
    flyingProjectileSpeeds:[1300,1304].map(offset=>Math.fround(params.readInt32LE(Number(params.readBigUInt64LE(24))+offset)/100)) as [number,number],
    flyingApproachSpeed:Math.fround(params.readInt32LE(Number(params.readBigUInt64LE(24))+1320)/100),
    prepareBallResidue:()=>aiming.prepareBallResidue(),
    grenadeEffects:{sound:id=>projectileCues.push(id),explode:unexpected,enemyDamage:0},
    startScoutAlarm:()=>{scoutAlarms++;return {stop(){scoutAlarms--;}};},
    loadAi:async()=>{
     const [choices,characters,actions]=await Promise.all(['Choice','Char','Action'].map(kind=>read(`data/_dat/AIData${kind}Tbl64.bnd`)));
     const selection=new NativeAiSelection(choices,characters,actions);
     // Focus the integrated test on the recovered action branches; normal
     // gameplay continues to use the unmodified table selection.
     selection.select=(_input,emit)=>{if(aiChoice!==undefined)emit?.({id:aiChoice,argument:aiArgument,stage:'choice'});return null;};
     return {selection,random:NativeRandom.seeded(1),difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false};
    },
    playAttackCue:(cue,kind)=>attackCues.push([cue,kind]),
    playRescueVoice:cue=>{rescueVoices.push(cue);return {done:Promise.resolve(),stop:()=>{}};},
    rescueImpact:unexpected,
    retainAttackCue:(cue,kind)=>{assert.equal(kind,5);ballRollCues.push(cue);return {stop(){ballRollStops.push(cue);}};},
    impact:(_point,selection)=>ballHitEffects.push(selection),
    weakShot:{show:()=>ballHitEffects.push(128),charge:()=>ballHitEffects.push(129),spark:()=>ballHitEffects.push(130)},
    enemyEffect:(id,position,heading)=>{
     explosions.push(id);const effect=particles.start(resources.effects.get(id)!,position,heading);
     if(!effect)return effect;
     return {...effect,stop:()=>{projectileEffectStops.push(id);effect.stop();}};
    },
    defeat:{effect:(_position,selection)=>deathEffects.push(selection),drop:(_actor,_weak,kind)=>assert.ok(kind===0||kind===2||kind===5||kind===7),
     experience:amount=>experience.push(amount),record:actor=>recordedDefeats.push(actor.characterId)},
   });
   const rectPath=section<2?'data/_evt/'+tables.event(id-1).file:undefined;
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>path===eventPath?data:prepared&&path===rectPath?prepareEventArtifact(await read(path)):read(path),
    {create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
   const light=[0xa0806040,0xc0907050];startup.dword(0x802d68,light[0]);startup.dword(0x802d78,light[1]);
   const sweepPose=new NativeModelPose(pool);
   const challenge=new NativeTowerChallenge(pool,g,startup,b.game.flags,()=>map,()=>player,()=>false,()=>false,
    {mapId:()=>mapId,bytes:read,pose:()=>sweepPose});
   commands.bindTowerChallenge({owner:challenge,clock:()=>clock});
   commands.bindEnemyGenerators({owner:new NativeEnemyGenerators(g,g.random,pool.lifecycle,b.game.work,a=>enemies.discard(a)),
    prepare:(record,chunk)=>enemies.prepareGenerated(record,chunk,id=>preload.prepare(id)),retire:a=>enemies.retireReinforcement(a)});
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(row,model,motion)=>placement.createObject(pool,row,model,motion),
    release:a=>pool.lifecycle.release(a),motion:()=>assert.fail('Unexpected object clip')});
   try{
    await commands.event(id);
    const marker=section===2?401:901,group=Math.trunc(marker/100),markerId=marker%100;
    const owned=contexts.events[0].resource as NativeEventDataResource;
    const task=owned.runtime.tasks.find(t=>t.type===38&&t.group===group)!;
    const place=instructions.find(c=>c.opcode===0x701d&&c.operands[0]*256+c.operands[1]===id&&c.operands[3]===group);
    assert.ok(place);
    await commands.prepassHandlers.get(0x701d)!(place);
    b.world.flags=0;
    commands.execute(place);await commands.settled();assert.deepEqual(commands.execute(place),{yield:false});
    const actor=task.actors?.[task.records.findIndex(record=>record[10]===markerId)] as NativePoolActor;
    assert.ok(pool.lifecycle.owns(actor));
    actor.model!.channels[0]!.flags|=0x20;
    const before=pool.bodyBusy.reduce((sum,busy)=>sum+busy,0);
    const vm=new LinMachine(file,{host:commands,stateOwnership:'shared',work:b.game.work,flags:b.game.flags,nativeGlobals:g});
    if(section===2){
     const work=instructions[instructions.indexOf(command)-1];
     assert.equal(work.opcode,0x701a);assert.deepEqual([...work.operands],[20,0,0,4]);
     vm.enterBorrowed(work.offset);assert.equal(vm.step().kind,'continue');assert.equal(b.game.work[20],4);
    }else vm.enterBorrowed(command.offset);
    const init=vm.step();assert.equal(init.kind,'continue',JSON.stringify(init));assert.equal(vm.pc,label.nextOffset);
    assert.equal(actor.model!.channels[0]!.flags&0x20,0);
    assert.equal(pool.bodyBusy.reduce((sum,busy)=>sum+busy,0),before);
    challenge.stage(32);
    const beams=challenge.frameBeams;assert.equal(beams.length,beamCount);
    const beam=beams.find(ray=>Math.hypot(ray.to[0],ray.to[1])>5)!;
    assert.ok(beam);assert.equal(beam.from[2],beam.to[2]);
    assert.ok(beams.every(ray=>Math.hypot(ray.to[0],ray.to[1])<=40.06));
    assert.equal(beams[0].alpha,.25);assert.equal(beams[1].alpha,.75);
    if(section<2){
     // The initial scene prepass prepares the matching R0 and registers its RECT00 regions.
     b.world.flags=0x100000;await commands.event(id-1);b.world.flags=0;
     const signal=(mode:number)=>instructions.find(c=>c.opcode===0x7030&&c.operands[1]===0x1a&&c.operands[3]===5&&c.operands[5]===mode)!;
     const start=signal(1),work=instructions[instructions.indexOf(start)-1],sweepTail=readLinArgumentBlock(file,start).label.nextOffset;
     assert.equal(work.opcode,0x701a);assert.equal(work.operands[0],20);
     vm.enterBorrowed(work.offset);assert.equal(vm.step().kind,'continue');
     assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,start.offset);
     await commands.settled();assert.equal(commands.preparationError,null);
     assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,sweepTail);
     const model=actor.model!,motion=new NativeModelMotion();motion.update(model,clock);sweepPose.evaluate(model,clock);
     const lower=sweepPose.bonePoint(model,5,[Math.fround(4.698),0,.5]);
     const heading=Math.fround(Math.atan2(lower[1],lower[0])),f=Math.fround;
     const degree=(Math.trunc(f(f(heading*360)/f(Math.PI*2)))+360)%360;
     const expectedRange=(await read(nativeTowerSweepPath(mapId)!)).readFloatLE(degree*4);
     const [x,y,z]=model.position,flag=section?70:67,flagSet=()=>b.game.flags[flag>>>5]>>>(flag&31)&1;
     const playerOnRay=(distance:number)=>{
      player.model!.position[0]=x+Math.cos(heading)*distance;player.model!.position[1]=y+Math.sin(heading)*distance;
     };
     playerOnRay(expectedRange+.25);challenge.update(32);challenge.stage(32);
     assert.equal(flagSet(),0);assert.equal(challenge.frameBeams.length,20);
     const along=challenge.frameBeams[0];
     assert.ok(Math.abs(Math.hypot(along.to[0]-x,along.to[1]-y)-expectedRange)<.0001);
     assert.equal(along.from[2],f(z+f(.8)));assert.equal(challenge.frameBeams[10].from[2],f(z+8.25));
     playerOnRay(expectedRange*.8);challenge.update(32);assert.equal(flagSet(),1);
     assert.deepEqual(commands.execute(signal(10)),{yield:false});challenge.stage(32);assert.equal(challenge.frameBeams.length,0);
     assert.deepEqual(commands.execute(signal(12)),{yield:false});assert.equal(model.channels[0]!.clip,0);
     assert.deepEqual(commands.execute(signal(13)),{yield:false});
     for(let n=0;n<89;n++)challenge.stage(32);
     assert.equal(challenge.frameBeams.length,0);
     challenge.stage(32);assert.equal(challenge.frameBeams.length,4);
     for(const count of [12,20]){
      for(let n=0;n<90;n++)challenge.stage(32);
      assert.equal(challenge.frameBeams.length,count);
     }
     assert.ok(model.channels[0]!.flags&0x10);
     for(let n=0;n<90;n++)challenge.stage(32);
     assert.equal(model.channels[0]!.flags&0x10,0);

     assert.equal(commands.execute(signal(11))?.yield,true);await commands.settled();
     assert.equal(commands.preparationError,null);assert.deepEqual(commands.execute(signal(11)),{yield:false});
     const defender=owned.runtime.placedEnemy(id,10,section?1:2)?.actor;
     assert.ok(defender instanceof NativePoolActor);assert.equal(defender.characterId,35);
     const region=contexts.callbacks.find(rect=>rect.group===11&&rect.id===6)!;
     assert.ok(region);
     player.model!.position[0]=5000;player.model!.position[1]=5000;
     challenge.update(32);challenge.update(32);
     assert.equal(pool.lifecycle.players.controllerCount,1);
     for(let axis=0;axis<2;axis++)player.model!.position[axis]=(region.minimum[axis]+region.maximum[axis])*.5;
     challenge.update(32);assert.equal(pool.lifecycle.players.controllerCount,1);
     challenge.update(32);assert.equal(pool.lifecycle.players.controllerCount,section?4:3);
     const groups=section?[17,18,19,20,30]:[11,12,13,14];
     const active=pool.lifecycle.players.controllers.filter(c=>c&&c.actor!==defender);
     assert.ok(active.every(c=>c?.actor instanceof NativePoolActor&&groups.includes(c.actor.bytes[58])));
     enemies.discard(defender);
     const clearFlag=section?870:869,cleared=()=>b.game.flags[clearFlag>>>5]>>>(clearFlag&31)&1;
     challenge.update(32);assert.equal(cleared(),0);
     for(let n=0;n<420&&pool.lifecycle.players.controllerCount;n++){
      enemies.updateControllers(0,clock,sweepPose,motion);
      for(const live of pool.lifecycle.ordered())if(live instanceof NativePoolActor&&live.model){
       live.model.flags&=~0x1000;motion.update(live.model,clock);
      }
      enemies.updateControllers(1,clock,sweepPose,motion);enemies.updateControllers(2,clock,sweepPose,motion);
      challenge.update(32);assert.equal(cleared(),0);
     }
     assert.equal(pool.lifecycle.players.controllerCount,0);
     challenge.update(32);assert.equal(cleared(),1);
     for(let n=0;n<60;n++)challenge.update(32);
     assert.deepEqual([startup.readDword(0x802d68),startup.readDword(0x802d78)],light);
     if(section===1){
      const withBallEnemy=contexts.callbacks.find(rect=>rect.group===11&&rect.id===2)!;
      assert.equal(commands.execute(signal(11))?.yield,true);await commands.settled();
      assert.equal(commands.preparationError,null);assert.deepEqual(commands.execute(signal(11)),{yield:false});
      for(let axis=0;axis<2;axis++)player.model!.position[axis]=(withBallEnemy.minimum[axis]+withBallEnemy.maximum[axis])*.5;
      challenge.update(32);
      challenge.update(32);
      const ball=[23,24].map(group=>owned.runtime.placedEnemy(id,group,1)?.actor)
       .find(actor=>actor instanceof NativePoolActor);
      assert.ok(ball instanceof NativePoolActor);assert.equal(ball.characterId,38);
      const slots=pool.lifecycle.players.controllers;
      assert.equal(slots.filter(controller=>controller?.actor===ball).length,1);
      const primary=ball.model!.channels[0];
      assert.ok(primary&&ball.model!.channels[1]&&ball.physics);
      await preload.prepare(1);
      const target=factory.createResidentCharacter(1)!;
      pool.lifecycle.players.player=target;target.flags|=1;
      const [x,y,z]=ball.model!.position;
      const guardian=owned.runtime.placedEnemy(id,10,1)?.actor;
      assert.ok(guardian instanceof NativePoolActor);
      const [gx,gy,gz]=guardian.model!.position,angle=guardian.model!.heading;
      placement.place(target,[gx+8*Math.cos(angle),gy+8*Math.sin(angle),gz],0);
      const tick=(afterMotion?:()=>void)=>{
       enemies.updateControllers(0,clock,sweepPose,motion);
       ball.model!.flags&=~0x1000;motion.update(ball.model!,clock);
       afterMotion?.();
       enemies.updateControllers(1,clock,sweepPose,motion);enemies.updateControllers(2,clock,sweepPose,motion);
      };
      try{
       for(let n=0;n<4&&guardian.workView.getInt16(190,true)!==60;n++)tick();
       assert.equal(guardian.workView.getInt16(190,true),60); // Authored POST_ENM 16/2 then 21.
       assert.equal(scoutAlarms,1);
       aiChoice=8;aiArgument=20;tick();aiChoice=undefined;aiArgument=0;
       assert.equal(guardian.workView.getInt16(190,true),8);
       const savedMovement=[...guardian.physics!.pendingMovement];
       tick();
       assert.notDeepEqual([...guardian.physics!.pendingMovement],savedMovement);
       // Keep the remaining samples focused on the ball's authored program.
       for(const controller of slots)if(controller?.actor instanceof NativePoolActor&&controller.actor!==ball)
        enemies.discard(controller.actor);
       assert.equal(scoutAlarms,0);
       placement.place(target,[x+2,y,z],0);
       aiChoice=16;
       for(let n=0;n<240&&ball.workView.getInt16(190,true)!==15;n++)tick();
       aiChoice=undefined;
       assert.equal(ball.workView.getInt16(190,true),15);
       tick();
       assert.equal(ball.model!.channels[0],primary);
       assert.equal(primary.clip,24); // Class5 resolves semantic 28 to clip 24.
       assert.ok(attackCues.some(([cue,kind])=>cue===50027&&kind===5));
       const classRow=Number(chars.readBigUInt64LE(24))+72*ball.characterId;
       const attackBone=chars.readInt16LE(classRow+28),contact=new Float32Array(3);
       for(let n=0;n<180&&target.u16(36)===0&&ball.workView.getInt16(190,true)===15;n++)tick(()=>{
        if(!(primary.commands&0xe00000))return;
        sweepPose.evaluate(ball.model!,clock);
        sweepPose.bonePosition(ball.model!,attackBone,contact,0);
        placement.place(target,[contact[0],contact[1],contact[2]-(target.physics!.height+target.physics!.below)*.5],0);
        target.bytes[68]=refreshNativeActorBounds(target,{shapes:()=>[],
         volumes:()=>({count:0,ends:new Float32Array(target.bytes.buffer,256,6),radii:new Float32Array(target.bytes.buffer,72,1)}),
         evaluatePose:unexpected,bonePosition:unexpected})!.count;
       });
       assert.equal(target.u16(36),1);
       assert.equal(target.u16(1370),7);
       assert.equal(target.u16(1368),ball.workView.getUint16(204,true));
       assert.equal(target.hitSource?.actor,ball);
       aiChoice=14;
       for(let n=0;n<160&&ball.workView.getInt16(190,true)!==53;n++)tick();
       aiChoice=undefined;
       assert.equal(ball.workView.getInt16(190,true),53);
       const initialHeading=ball.model!.heading;
       placement.place(target,[x+2,y+3,z],0);
       for(let n=0;n<23;n++){
        tick();
        assert.equal(ball.workView.getInt16(190,true),53);
       }
       assert.notEqual(ball.model!.heading,initialHeading);
       tick();
       assert.equal(ball.workView.getInt16(190,true),11);
       tick();
       assert.equal(ball.model!.channels[0],primary);
       assert.equal(primary.clip,19); // The queued follow-up resolves semantic 18.
       assert.ok(motion.findClip(ball.model!,primary.clip)!.keys.some(key=>key.commands&0x2000000));
       const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
       const projectile=()=>[...pool.lifecycle.ordered()].find(a=>a instanceof NativePoolActor&&[55,56,58].includes(a.id)) as NativePoolActor|undefined;
       const testProjectile=(alternate:boolean)=>{
        for(let n=0;n<300&&!projectile();n++)tick();
        const thrown=projectile()!;
        assert.ok(thrown);assert.ok((alternate?[55,56]:[58]).includes(thrown.id));
        assert.equal(thrown.model!.parent,ball.model);assert.equal(thrown.model!.i16(224),32);
        target.word(36,0);target.stageFlags&=~9;target.bytes[68]=0;
        tick();
        assert.equal(thrown.model!.parent,null);assert.equal(projectileCues.at(-1),179);
        // Advance the installed projectile through the shared solver, then
        // expose the target's capsule at the travelled position.
        const first=[...thrown.model!.position];
        let travelled=false;
        for(let n=0;n<10&&pool.lifecycle.owns(thrown);n++){
         solver.advance(thrown.physics!,[],clock);
         const position=thrown.physics!.position;
         travelled||=position.some((value,axis)=>value!==first[axis]);
         for(let k=0;k<3;k++)thrown.model!.position[k]=position[k];
         placement.place(target,[position[0],position[1],position[2]-(target.physics!.height+target.physics!.below)*.5],0);
         target.bytes[68]=refreshNativeActorBounds(target,{shapes:()=>[],
          volumes:()=>({count:0,ends:new Float32Array(target.bytes.buffer,256,6),radii:new Float32Array(target.bytes.buffer,72,1)}),
          evaluatePose:unexpected,bonePosition:unexpected})!.count;
         tick();
         if(n===0)assert.equal(target.u16(36),0,'the detach tick and its next tick do not submit damage');
        }
        assert.ok(travelled);assert.equal(pool.lifecycle.owns(thrown),false);
        assert.equal(target.u16(36),1);assert.equal(target.u16(1370),alternate?8:13);
        assert.equal(target.u16(1368),ball.workView.getUint16(alternate?202:200,true));assert.equal(target.hitSource,null);
        assert.deepEqual(projectileCues.slice(-2),[179,alternate?236:235]);assert.deepEqual(explosions.slice(-2),[180,46]);
       };
       b.game.nativeBoot.playerModelId=1;
       bindNativePlayerMotionBanks(pool,target,chars,1);
       target.workView.setInt32(248,-1,true);
       const maxHP=nativeMaximumHealth(params,b.game),voices:number[]=[];
       b.game.changePlayerHealth(maxHP,maxHP);
       const update=new NativePlayerUpdate(startup,b.game,params,random,undefined,{actors:pool.lifecycle,motion,collision:()=>map,
        playHitVoice:id=>voices.push(id),updateWeaponCounter:()=>{},startBallResidue:a=>aiming.startBallResidue(a,random)});
       update.bindPose(sweepPose);
       testProjectile(false);
       update.update(target,clock);
       assert.equal(b.game.playerHealth,maxHP);
       const stuck=projectile()!;
       assert.ok(stuck);assert.equal(stuck.id,58);assert.equal(stuck.model!.parent,target.model);
       assert.equal(stuck.model!.u16(224),target.workView.getUint16(32,true));
       assert.equal(startup.readByte(0x313d28),1);
       const stepResidue=()=>aiming.advanceBallResidue(clock,0),work=()=>aiming.ballResidueWork(0);
       stepResidue();assert.deepEqual(work(),[]);
       stepResidue();assert.equal(work().length,9);
       assert.ok(work().every(quad=>quad.texture.name==='data/_cg/ef_gomi_000.btx'&&quad.bucket===4104));
       const atlas=work()[0].texture;
       assert.equal(atlas.references,2);
       const top=()=>work()[0].positions[1];
       const firstY=top();stepResidue();const baseSpeed=top()-firstY;
       startup.dword(0x802be8,2);stepResidue();assert.deepEqual(work(),[]);
       startup.dword(0x802be8,0);
       startup.float(0x803520,128);
       for(let n=0;n<40;n++){startup.float(0x80351c,n%2?0:Math.PI);stepResidue();}
       const shakenY=top();stepResidue();assert.equal(top()-shakenY,baseSpeed+2);
       for(let n=0;n<800&&startup.readByte(0x313d28);n++)stepResidue();
       assert.equal(startup.readByte(0x313d28),0);assert.ok(!pool.lifecycle.owns(stuck));assert.deepEqual(work(),[]);
       assert.equal(atlas.references,1);
       startup.float(0x803520,0);
       aiChoice=15;
       for(let n=0;n<200&&ball.workView.getInt16(190,true)!==53;n++)tick();
       aiChoice=undefined;
       testProjectile(true);
       target.workView.setInt16(118,0,true);
       update.update(target,clock);
       assert.equal(b.game.playerHealth,Math.max(0,maxHP-target.u16(1368)));
       assert.deepEqual(voices,[785,786]);
       const hp=()=>ball.workView.getInt16(80,true),action=()=>ball.workView.getInt16(190,true);
       const shoot=(region:number,selection=0)=>{
        const [bx,by,bz]=ball.model!.position,h=ball.model!.heading+Math.PI/6;
        const point=[bx+Math.cos(h),by+Math.sin(h),bz] as [number,number,number];
        assert.ok(enemies.offerStandardHit(ball,[...target.model!.position],point,region,100,false,selection));
        enemies.updateControllers(2,clock,sweepPose,motion);
       };
       const beforeRoll=hp();
       shoot(0);
       assert.equal(action(),23);assert.equal(hp(),beforeRoll);assert.equal(ballHitEffects.at(-1),0);assert.equal(primary.speed,32);
       for(let n=0;n<180&&action()!==55;n++)tick();
       assert.equal(action(),55);assert.equal(hp(),beforeRoll-100);assert.equal(primary.speed,48);
       shoot(0);assert.equal(action(),55);assert.equal(hp(),beforeRoll-100);
       shoot(0,5);
       assert.equal(action(),55);assert.equal(hp(),beforeRoll-100);
       assert.equal(pool.lifecycle.players.selectedController,-1);assert.deepEqual(controlStyles,[]);
       let moved=false;
       const from=[...ball.model!.position];
       for(let n=0;n<360&&action()===55;n++){
        solver.advance(ball.physics!,[],clock);
        for(let axis=0;axis<3;axis++)ball.model!.position[axis]=ball.physics!.position[axis];
        moved||=ball.model!.position.some((p,axis)=>p!==from[axis]);
        tick();
       }
       assert.ok(moved);assert.notEqual(action(),55);assert.equal(primary.speed,32);
       assert.deepEqual(ballRollCues,[228]);assert.deepEqual(ballRollStops,[228]);
       aiChoice=47;
       for(let n=0;n<180&&action()!==55;n++)tick();
       aiChoice=undefined;
       assert.equal(action(),55);assert.equal(hp(),beforeRoll-100);
       for(let n=0;n<360&&action()===55;n++)tick();
       assert.notEqual(action(),55);assert.deepEqual(ballRollStops,[228,228]);
       shoot(2);
       for(let n=0;n<180&&action()!==55;n++)tick();
       assert.equal(action(),55);assert.equal(hp(),beforeRoll-400);
       assert.ok(attackCues.some(([id,kind])=>id===50028&&kind===5));
       assert.deepEqual(ballHitEffects.slice(-2),[128,129]);
       tick();assert.deepEqual(ballRollCues,[228,228,228]);
       enemies.retireReinforcement(ball);
       for(let n=0;n<300&&pool.lifecycle.owns(ball);n++)tick();
       assert.equal(pool.lifecycle.owns(ball),false);
       assert.deepEqual(ballRollStops,[228,228,228]);
       assert.ok(!slots.some(controller=>controller?.actor===ball));
       const fallRow=owned.placements.find(p=>p.type==='character'&&p.id===1&&[23,24].includes(p.group)&&decodeNativePlacedCharacter(p.data,name=>tables.characterByName(name).id).characterId===38)!;
       const spawnFall=await enemies.prepareGenerated(fallRow.data,fallRow.chunk,id=>preload.prepare(id));
       const controlled=spawnFall()!;
       assert.ok(controlled instanceof NativePoolActor);
       try{
        const [x,y,z]=controlled.model!.position;
        const attack=controlled.model!.channels[0]!;
        const hp=controlled.workView.getInt16(80,true);
        placement.heading(controlled,0);
        assert.ok(enemies.offerStandardHit(controlled,[x+2,y,z],[x+.25,y,z],0,1,false,5));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.deepEqual(controlStyles,[27]);
        assert.equal(slots[pool.lifecycle.players.selectedController]?.actor,controlled);
        assert.equal(controlled.workView.getInt16(80,true),hp);
        startup.word(0x7b92f0,128);startup.word(0x80352e,128);
        enemies.updateControllers(0,clock,sweepPose,motion);
        startup.word(0x80352e,0);
        assert.equal(controlled.workView.getInt16(190,true),15);
        let marked=false;
        for(let n=0;n<180&&!marked;n++){
         enemies.updateControllers(0,clock,sweepPose,motion);
         controlled.model!.flags&=~0x1000;
         motion.update(controlled.model!,clock);
         marked=attack.clip===24&&!!(attack.commands&0xe00000);
        }
        assert.ok(marked);
        assert.equal(controlled.model!.channels[0],attack);
        const portrait=await read('data/_cg/ha/act_mnkm_en05_metal_uv.btx');
        assert.equal(decodeNativeUiTexture(portrait).width,1024);
        enemies.releaseControl();
        assert.equal(pool.lifecycle.players.selectedController,-1);
        assert.ok(pool.lifecycle.owns(controlled));
       }finally{enemies.discard(controlled);}
       const falling=spawnFall()!;assert.ok(falling instanceof NativePoolActor);assert.equal(falling.characterId,38);
       const fallAction=()=>falling.workView.getInt16(190,true),fallHp=()=>falling.workView.getInt16(80,true);
       const fallFrame=()=>{
        enemies.updateControllers(0,clock,sweepPose,motion);
        falling.model!.flags&=~0x1000;motion.update(falling.model!,clock);
        enemies.updateControllers(1,clock,sweepPose,motion);enemies.updateControllers(2,clock,sweepPose,motion);
       };
       try{
        for(let n=0;n<240&&fallAction()!==60;n++){
         solver.advance(falling.physics!,[],clock);
         for(let axis=0;axis<3;axis++)falling.model!.position[axis]=falling.physics!.position[axis];
         fallFrame();
        }
        assert.equal(fallAction(),60);
        const [ax,ay,az]=falling.model!.position;
        placement.heading(falling,0);placement.place(target,[ax+8,ay,az],0);
        target.bytes[68]=0;
        const beforeRetreat=fallHp();
        const blastDamage=falling.workView.getInt16(226,true);
        assert.ok(enemies.offerStandardHit(falling,[ax-2,ay,az],[ax+.2,ay,az],0,100,false,8));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.equal(fallAction(),20);
        for(let n=0;n<180&&fallAction()===20;n++)fallFrame();
        assert.equal(fallAction(),55);assert.equal(fallHp(),beforeRetreat-blastDamage);
        for(let n=0;n<360&&fallAction()===55;n++)fallFrame();
        assert.notEqual(fallAction(),55);assert.equal(ballRollStops.length,4);
        const [fx,fy,fz]=falling.model!.position;
        placement.heading(falling,0);
        const hpBeforeFall=fallHp(),halfWidth=falling.physics!.halfX,bodyHeight=falling.physics!.height;
        assert.ok(enemies.offerStandardHit(falling,[fx+2,fy,fz],[fx+.2,fy,fz],0,100,false,8));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.equal(fallAction(),47);assert.equal(fallHp(),hpBeforeFall);
        assert.equal(falling.physics!.halfX,Math.fround(halfWidth*.5));assert.equal(falling.physics!.height,Math.fround(bodyHeight*.5));
        assert.equal(ballRollCues.at(-1),228);assert.equal(explosions.at(-1),141);
        let moved=false,lifted=false,attachment=false,unfiltered=false,reclosed=false;
        for(let n=0;n<400&&fallAction()===47;n++){
         solver.advance(falling.physics!,[],clock);
         for(let axis=0;axis<3;axis++)falling.model!.position[axis]=falling.physics!.position[axis];
         moved||=falling.model!.position[0]!==fx||falling.model!.position[1]!==fy;
         lifted||=falling.model!.position[2]>fz;
         fallFrame();
         attachment||=[...pool.lifecycle.ordered()].some(a=>a instanceof NativePoolActor&&a.id===302&&a.model?.parent===falling.model);
         if(falling.physics!.ignoreMask&0x1000000)reclosed||=unfiltered;
         else unfiltered=true;
        }
        assert.ok(moved&&lifted&&attachment);
        assert.ok(unfiltered&&reclosed);
        assert.equal(fallAction(),28);assert.ok(fallHp()>0&&fallHp()<hpBeforeFall);
        assert.equal(ballRollStops.length,5);
        assert.ok(projectileEffectStops.includes(141));
        assert.ok(![...pool.lifecycle.ordered()].some(a=>a.id===302));
        for(let n=0;n<100&&pool.lifecycle.owns(falling);n++)fallFrame();
        assert.ok(!pool.lifecycle.owns(falling));assert.equal(recordedDefeats.at(-1),38);
       }finally{enemies.discard(falling);}
       await resources.effect(NATIVE_SCISSOR_EFFECT);
       const scissorTarget=spawnFall();
       assert.ok(scissorTarget instanceof NativePoolActor);
       try{
        const action=()=>scissorTarget.workView.getInt16(190,true),hp=()=>scissorTarget.workView.getInt16(80,true);
        const [x,y,z]=scissorTarget.model!.position,halfWidth=scissorTarget.physics!.halfX,initialHp=hp();
        const effectsBefore=explosions.filter(id=>id===NATIVE_SCISSOR_EFFECT).length;
        const cut=(kind:15|16)=>{
         assert.ok(enemies.offerScissorHit(scissorTarget,[x+2,y,z],[x+.2,y,z],40,kind));
         enemies.updateControllers(2,clock,sweepPose,motion);
        };
        cut(15);
        assert.equal(action(),23);assert.equal(ballScissorCharges,1);
        for(let n=0;n<180&&action()!==55;n++)tick(()=>{
         scissorTarget.model!.flags&=~0x1000;motion.update(scissorTarget.model!,clock);
        });
        assert.equal(action(),55);assert.equal(hp(),initialHp-40);
        cut(15);
        assert.equal(action(),55);assert.equal(ballScissorCharges,1);assert.equal(hp(),initialHp-40);
        assert.ok(enemies.offerStandardHit(scissorTarget,[x+2,y,z],[x+.2,y,z],0,320,false,4));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.equal(action(),55);assert.equal(hp(),initialHp-40);
        const effectsBeforeShock=ballShockEffects.length;
        assert.ok(enemies.offerStandardHit(scissorTarget,[x+2,y,z],[x+.2,y,z],0,100,false,2));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.equal(action(),55);assert.equal(hp(),initialHp-40);
        assert.equal(ballShockEffects.length,effectsBeforeShock);
        cut(16);
        assert.equal(action(),47);assert.equal(ballScissorCharges,2);assert.equal(hp(),initialHp-40);
        assert.equal(scissorTarget.physics!.halfX,Math.fround(halfWidth*.5));
        assert.equal(explosions.filter(id=>id===NATIVE_SCISSOR_EFFECT).length,effectsBefore+3);
       }finally{enemies.discard(scissorTarget);}
       const dancer=spawnFall();
       assert.ok(dancer instanceof NativePoolActor);
       try{
        const [x,y,z]=dancer.model!.position,hp=dancer.workView.getInt16(80,true);
        assert.ok(enemies.offerStandardHit(dancer,[x+2,y,z],[x+.2,y,z],0,320,false,4));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.equal(dancer.workView.getInt16(190,true),27);
        for(let n=0;n<4;n++)tick(()=>{
         dancer.model!.flags&=~0x1000;motion.update(dancer.model!,clock);
        });
        assert.equal(dancer.workView.getInt16(80,true),hp);
       }finally{enemies.discard(dancer);}
       for(const type of ['direct','chain'] as const){
        const stunned=spawnFall();
        assert.ok(stunned instanceof NativePoolActor);
        try{
         const [x,y,z]=stunned.model!.position,hp=stunned.workView.getInt16(80,true);
         const beforeCues=ballShockCues.length,beforeEffects=ballShockEffects.length;
         placement.place(target,[x+20,y,z],0);
         if(type==='direct')assert.ok(enemies.offerStandardHit(stunned,[x+2,y,z],[x+.2,y,z],0,100,false,2));
         else{
          const controller=slots.find(c=>c?.actor===stunned)!;
          assert.ok('offerChainShock' in controller&&typeof controller.offerChainShock==='function');
          controller.offerChainShock([x+2,y,z],60);
         }
         enemies.updateControllers(2,clock,sweepPose,motion);
         assert.equal(stunned.workView.getInt16(190,true),type==='direct'?92:49);
         assert.equal(ballShockCues.length,beforeCues+(type==='direct'?1:0));
         assert.equal(ballShockEffects.length,beforeEffects+(type==='direct'?2:1));
         const damage=Math.trunc((type==='direct'?100:60)*stunned.workView.getInt16(type==='direct'?214:228,true)/100);
         for(let n=0;n<2;n++)tick(()=>{
          stunned.model!.flags&=~0x1000;motion.update(stunned.model!,clock);
         });
         assert.equal(stunned.workView.getInt16(80,true),hp-damage);
        }finally{enemies.discard(stunned);}
       }
       const scatterTarget=spawnFall();
       assert.ok(scatterTarget instanceof NativePoolActor);
       try{
        const body=scatterTarget.physics!,model=scatterTarget.model!;
        const action=()=>scatterTarget.workView.getInt16(190,true);
        for(let n=0;n<240&&action()!==60;n++)tick(()=>{
         solver.advance(body,[],clock);
         for(let axis=0;axis<3;axis++)model.position[axis]=body.position[axis];
         model.flags&=~0x1000;motion.update(model,clock);
        });
        assert.equal(action(),60);
        const [x,y,z]=model.position;
        placement.heading(scatterTarget,0);
        startup.float(0x3173dc,x+2);startup.float(0x3173e0,y);
        // The incoming side selects the fall. The separately recorded shooter orients it.
        assert.ok(enemies.offerStandardHit(scatterTarget,[x+1,y,z],[x+.2,y,z],0,100,false,3));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.equal(action(),47);assert.equal(ballHitEffects.at(-1),3);
        assert.ok(Math.cos(model.heading)<-.99);
       }finally{enemies.discard(scatterTarget);}
       const safeMap=map;
       const advanceHazardControllers=(afterMotion?:()=>void)=>{
        enemies.updateControllers(0,clock,sweepPose,motion);
        for(const actor of pool.lifecycle.ordered())if(actor instanceof NativePoolActor&&actor.model){
         motion.update(actor.model,clock);actor.model.flags&=~0x1000;
        }
        afterMotion?.();
        enemies.updateControllers(1,clock,sweepPose,motion);enemies.updateControllers(2,clock,sweepPose,motion);
       };
       const hazardCueCount=()=>projectileCues.filter(cue=>cue===670).length;
       const heldBall=spawnFall();assert.ok(heldBall instanceof NativePoolActor);
       try{
        const generation=heldBall.allocationGeneration,initialHp=heldBall.workView.getInt16(80,true);
        const [x,y,z]=heldBall.model!.position;
        assert.ok(enemies.offerFinisherHit(heldBall,generation,[x+2,y,z],30));
        enemies.updateControllers(2,clock,sweepPose,motion);
        assert.equal(heldBall.workView.getInt16(190,true),39);
        for(let n=0;n<8;n++)advanceHazardControllers();
        assert.equal(heldBall.workView.getInt16(80,true),initialHp-30);
        assert.equal(heldBall.model!.channels[0]!.clip,nativeEnemyMotionClip(5,63));
        enemies.releaseFinisherTarget(heldBall,generation);
        advanceHazardControllers();
        assert.equal(heldBall.workView.getInt16(190,true),26);
       }finally{enemies.discard(heldBall);}
       for(const [id,x,y,splashId] of [[47,299.4,59,679],[65,-82.56181,-25.932062,673]] as const){
        const falling=spawnFall();assert.ok(falling instanceof NativePoolActor);
        const contact=()=>falling.physics!.ignoreMask&0x1000000;
        const body=falling.physics!,model=falling.model!;
        try{
         const [fx,fy,fz]=model.position;
         placement.heading(falling,0);
         assert.ok(enemies.offerStandardHit(falling,[fx+2,fy,fz],[fx+.2,fy,fz],0,100,false,8));
         enemies.updateControllers(2,clock,sweepPose,motion);
         assert.equal(falling.workView.getInt16(190,true),47);
         // Run the actual knockdown clip to the temporarily unfiltered sample.
         for(let n=0;n<200&&(!n||contact());n++)advanceHazardControllers();
         assert.equal(contact(),0);
         map=new NativeMapCollision(await read('data/_map/'+tables.map(id).file),1000);
         const scratch={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
         const water={...map.sampleFloor(x,y,map.noFloor,0,false,scratch)};
         const base={...map.sampleFloor(x,y,map.noFloor,0x1000000,false,scratch)};
         assert.ok(water.mask&0x1000000);assert.equal(base.mask>>>28,splashId===673?11:15);
         // Supply a descending sample at the real map face to isolate the
         // collision and effect path from authored positioning and AI.
         placement.place(falling,[x,y,water.height+.25],0);
         body.groundHeight=water.height;body.verticalVelocity=-.125;
         const before=hazardCueCount();
         advanceHazardControllers();assert.ok(contact());assert.equal(body.groundHeight,Math.fround(water.height-20));
         const splash=[...pool.lifecycle.ordered()].find(a=>a.id===splashId);
         assert.ok(splash instanceof NativePoolActor);
         assert.equal(splash.model!.position[2],base.height);
         assert.equal(splash.model!.heading,model.heading);
         assert.equal(splash.model!.channels[0]!.clip,0);assert.equal(hazardCueCount(),before+1);
         advanceHazardControllers();assert.equal(hazardCueCount(),before+1);
         const generation=splash.allocationGeneration;
         enemies.discard(falling);
         assert.ok(pool.lifecycle.owns(splash));
         for(let n=0;n<100&&pool.lifecycle.owns(splash);n++)advanceHazardControllers();
         assert.equal(splash.allocationGeneration,generation);assert.ok(!pool.lifecycle.owns(splash));
        }finally{enemies.discard(falling);map=safeMap;}
       }
       const recoveryEvent=new NativeEventFile(await read('data/_evt/'+tables.event(634).file));
       const recoveryRow=recoveryEvent.placements().find(p=>p.type==='character'&&p.group===2)!;
       const allocateRecovery=await enemies.prepareGenerated(recoveryRow.data,recoveryRow.chunk,id=>preload.prepare(id));
       const recovering=allocateRecovery();assert.ok(recovering instanceof NativePoolActor);
       try{
        map=new NativeMapCollision(await read('data/_map/'+tables.map(47).file),1000);
        const x=299.4,y=59;
        const landing=map.sampleFloor(x,y,map.noFloor,0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});
        assert.ok(landing.mask&0x1000000);
        placement.place(recovering,[x,y,landing.height],0);placement.heading(recovering,0);
        const body=recovering.physics!,channel=recovering.model!.channels[0]!;
        const action=()=>recovering.workView.getInt16(190,true);
        const airClips=[57,60].map(id=>nativeEnemyMotionClip(0,id));
        const before=hazardCueCount();
        assert.ok(enemies.offerStandardHit(recovering,[x+2,y,0],[x+.2,y,0],0,100,true));
        enemies.updateControllers(2,clock,sweepPose,motion);assert.equal(action(),47);
        for(let n=0;n<160&&action()===47;n++){
         // Supply the measured support result to the controller at landing.
         if(airClips.includes(channel.clip)){
          body.verticalVelocity=0;body.floorMask=landing.mask;body.groundHeight=landing.height;
         }
         advanceHazardControllers();
        }
        assert.equal(action(),26);assert.equal(channel.clip,nativeEnemyMotionClip(0,77));
        assert.equal(hazardCueCount(),before+1);
        assert.ok([...pool.lifecycle.ordered()].some(a=>a.id===679));
        for(let n=0;n<199;n++)advanceHazardControllers();
        assert.equal(action(),26);assert.equal(hazardCueCount(),before+1);
        for(let n=0;n<5&&action()===26;n++)advanceHazardControllers();
        assert.notEqual(action(),26);
       }finally{enemies.discard(recovering);map=safeMap;}
       await resources.ensureEventModel(395);
       if(!resources.effects.has(57))await resources.effect(57);
       const debrisEvent=new NativeEventFile(await read('data/_evt/'+tables.event(690).file));
       const debrisRow=debrisEvent.placements().find(p=>p.type==='object'&&p.group===10&&p.id===1);
       assert.ok(debrisRow);
       const debrisCues:number[]=[],debrisEffects:number[]=[];
       const debrisPlacement=new NativeActorPlacement(()=>map,()=>0,()=>0,{
        cue:id=>debrisCues.push(id),setFlag:unexpected,effect:(id,position)=>{
         debrisEffects.push(id);particles.start(resources.effects.get(id)!,position);
        },
       });
       const rescueEvent=new NativeEventFile(await read('data/_evt/'+tables.event(912).file));
       const rescueRow=rescueEvent.placements().find(p=>p.type==='character'&&p.group===2&&p.id===1);
       assert.ok(rescueRow);
       const spawnRescue=await enemies.prepareGenerated(rescueRow.data,rescueRow.chunk,id=>preload.prepare(id));
       const shieldEvent=new NativeEventFile(await read('data/_evt/'+tables.event(746).file));
       const shieldRow=shieldEvent.placements().find(p=>p.type==='character'&&p.group===2&&p.id===1);
       assert.ok(shieldRow);
       const spawnShield=await enemies.prepareGenerated(shieldRow.data,shieldRow.chunk,id=>preload.prepare(id));
       const scoutRow=debrisEvent.placements().find(p=>p.type==='character'&&p.group===15&&p.id===1);
       assert.ok(scoutRow);
       const idleScoutRecord=scoutRow.data.slice();
       // Stop the placement's scripted combat entry so +480 sees ordinary AI state 1.
       new DataView(idleScoutRecord.buffer,idleScoutRecord.byteOffset).setInt16(2602,19,true);
       const spawnScout=await enemies.prepareGenerated(idleScoutRecord,scoutRow.chunk,id=>preload.prepare(id));
       for(const {allocate,reaction} of [
        {allocate:()=>debrisPlacement.createObject(pool,debrisRow,395,null),reaction:'debris'},
        {allocate:allocateRecovery,reaction:'launch'},
        {allocate:spawnFall,reaction:'forcedFall'},
        {allocate:spawnRescue,reaction:'rescue'},
        {allocate:spawnShield,reaction:'shield'},
        {allocate:spawnScout,reaction:'scout'},
       ]){
        const target=allocate();
        assert.ok(target instanceof NativePoolActor);
        const falling=spawnFall();assert.ok(falling instanceof NativePoolActor);
        try{
         // The enemy-on-enemy fixture grants a recipient the same contact
         // bit that the authored, attackable rescue actor already has.
         if(reaction!=='debris'&&reaction!=='rescue')target.flags|=0x800;
         if(reaction==='rescue')assert.equal(target.flags&0x801,0x800);
         if(reaction==='scout')target.workView.setInt16(80,30000,true); // Keep the knockback nonlethal to observe action 31.
         const body=target.physics!,halfX=body.halfX,model=target.model!;
         const shield=reaction==='shield'?target.attachments[2]!:null;
         if(shield)assert.equal(shield.model!.parent,model);
         const voiceCount=rescueVoices.length,impactCount=ballHitEffects.length;
         const [fx,fy,fz]=falling.model!.position;
         placement.heading(falling,0);target.bytes[68]=0;
         assert.ok(enemies.offerStandardHit(falling,[fx+2,fy,fz],[fx+.2,fy,fz],0,100,false,8));
         enemies.updateControllers(2,clock,sweepPose,motion);
         const cueCount=attackCues.length;
         assert.equal(falling.workView.getInt16(190,true),47);
         const before=target.workView.getInt16(80,true),hitObserved=()=>reaction==='debris'?target.u16(1370)===10:
          target.workView.getInt16(190,true)===(reaction==='rescue'?23:47);
         const row=Number(chars.readBigUInt64LE(24))+72*falling.characterId;
         const bone=chars.readInt16LE(row+28),point=new Float32Array(3);
         const clips=new Set<number>();let contactKeys=0;
         for(let n=0;n<200&&!hitObserved();n++)advanceHazardControllers(()=>{
          clips.add(falling.model!.channels[0]!.clip);
          if(!(falling.model!.channels[0]!.commands&0xe00000))return;
          contactKeys++;
          sweepPose.evaluate(falling.model!,clock);sweepPose.bonePosition(falling.model!,bone,point,0);
          placement.place(target,[point[0],point[1],point[2]-(target.physics!.height+target.physics!.below)*.5],0);
          target.bytes[68]=refreshNativeActorBounds(target,{shapes:()=>[],
           volumes:()=>({count:0,ends:new Float32Array(target.bytes.buffer,256,6),radii:new Float32Array(target.bytes.buffer,72,1)}),
           evaluatePose:unexpected,bonePosition:unexpected})!.count;
         });
         assert.ok(hitObserved(),`target ${target.id}, markers ${contactKeys}, clips ${[...clips]}`);
         if(reaction==='debris'){
          assert.equal(target.flags8&8,8);assert.equal(target.u16(1368),999);assert.equal(target.bytes[1372],1);
          assert.equal(target.u16(36),1);assert.equal(target.hitSource?.actor,falling);
          target.update!(target,clock);
          assert.equal(target.model!.channels[0]!.clip,1);assert.equal(target.physics,null);
          assert.deepEqual(debrisEffects,[57]);assert.deepEqual(debrisCues,[615]);
         }else{
          const damage=Math.trunc(falling.workView.getInt16(208,true)*target.workView.getInt16(224,true)/100);
          advanceHazardControllers();
          assert.equal(target.physics,body);assert.equal(target.model,model);
          assert.equal(target.workView.getInt16(80,true),reaction==='forcedFall'?before:Math.max(0,before-damage));
          if(reaction==='forcedFall'){
           assert.equal(body.halfX,Math.fround(halfX*.5));assert.equal(body.flags&0xa000,0xa000);
           assert.ok(attackCues.slice(cueCount).some(([cue,kind])=>cue===50024&&kind===5));
          }else if(reaction==='rescue'){
           assert.equal(rescueVoices.length,voiceCount+1);
           assert.equal(ballHitEffects.length,impactCount);
          }else if(shield){
           assert.equal(target.attachments[2],shield);assert.equal(shield.model!.parent,null);
           assert.ok(attackCues.slice(cueCount).some(([cue,kind])=>cue===50024&&kind===4));
          }else if(reaction==='scout'){
           enemies.discard(falling);
           const action=()=>target.workView.getInt16(190,true);
           const visited=new Set<number>([action()]);
           for(let n=0;n<240&&action()!==31;n++){
            solver.advance(body,[],clock);
            for(let axis=0;axis<3;axis++)model.position[axis]=body.position[axis];
            advanceHazardControllers();visited.add(action());
           }
           assert.equal(action(),31,`scout recovery visited ${[...visited]}`);
           assert.ok(visited.has(26));
          }
         }
        }finally{enemies.discard(falling);enemies.discard(target);}
       }
      }finally{
       aiChoice=undefined;aiArgument=0;
       enemies.clearProjectiles();
       aiming.disposePrefix();
       assert.deepEqual(residueReleased,['residue']);
       pool.lifecycle.players.player=null;factory.releaseAttachments(target);pool.lifecycle.release(target);
      }
     }
    }
    if(section===2){
     const flags=b.game.flags,flag=74,triggered=()=>flags[flag>>>5]>>>(flag&31)&1;
     const across=beams.slice(0,33).find(ray=>Math.hypot(ray.to[0],ray.to[1])>5)!;
     player.model!.position[0]=across.to[0]*1.1;player.model!.position[1]=across.to[1]*1.1;
     challenge.update(32);assert.equal(triggered(),0);
     const [x,y,z]=across.to;player.model!.position[0]=x*.8;player.model!.position[1]=y*.8;player.model!.position[2]=z;
     const signal=(mode:number)=>instructions.find(c=>c.opcode===0x7030&&c.operands[1]===0x1a&&c.operands[3]===6&&c.operands[5]===mode)!;
     assert.deepEqual(commands.execute(signal(10)),{yield:false});challenge.stage(32);challenge.update(32);
     assert.equal(challenge.frameBeams.length,0);assert.equal(triggered(),0);
     assert.deepEqual(commands.execute(signal(12)),{yield:false});
     for(let i=0;i<120;i++)challenge.stage(32);
     assert.equal(challenge.frameBeams.length,0);
     challenge.stage(32);challenge.update(32);assert.equal(challenge.frameBeams.length,6);
     // The first PLIST angle is enabled at 120 frames in both height layers.
     const at=beams[0];player.model!.position[0]=at.to[0]*.8;player.model!.position[1]=at.to[1]*.8;
     challenge.update(32);assert.equal(triggered(),1);
     assert.equal(commands.execute(signal(11))?.yield,true);await commands.settled();
     assert.equal(commands.preparationError,null);assert.deepEqual(commands.execute(signal(11)),{yield:false});
     const guardian=owned.runtime.placedEnemy(id,30,1)?.actor as NativePoolActor;
     assert.equal(guardian.characterId,35);assert.ok(guardian.flags&0x20000);
     assert.equal(pool.lifecycle.players.controllers[0]?.actor,guardian);
     const clearFlag=871,cleared=()=>b.game.flags[clearFlag>>>5]>>>(clearFlag&31)&1;
     challenge.update(32);assert.equal(pool.lifecycle.players.controllerCount,1);
     // The first four slots with this seed select groups 16, 17, 12 and 13.
     const waveGroups=[16,17,12,13],waveTypes=[34,39,39,36];
     const row=owned.placements.find(p=>p.type==='character'&&p.group===waveGroups[0]&&p.id===1)!;
     const block=pool.allocate(guardian.id,0)!;
     assert.ok(block.physics);block.flags|=1;
     row.position.forEach((value,axis)=>{block.physics!.position[axis]=value;});
     block.physics.groundHeight=-100;
     challenge.update(32);assert.equal(pool.lifecycle.players.controllerCount,4);
     assert.equal(owned.runtime.placedEnemy(id,waveGroups[0],1)?.actor,null);
     const counts=()=>[pool.lifecycle.size,pool.lifecycle.players.controllerCount,pool.bodyBusy.reduce((sum,busy)=>sum+busy,0)];
     const occupied=counts();challenge.update(32);assert.deepEqual(counts(),occupied);
     pool.lifecycle.release(block);
     challenge.update(32);
     const reinforcements=waveGroups.map((group,index)=>{
      const actor=owned.runtime.placedEnemy(id,group,1)?.actor;
      assert.ok(actor instanceof NativePoolActor);assert.equal(actor.characterId,waveTypes[index]);
      assert.equal(actor.flags&0x200,0);
      return actor;
     });
     assert.equal(new Set(reinforcements).size,4);assert.equal(reinforcements[0].eventPlacement,row.data);
     assert.equal(pool.lifecycle.players.controllerCount,5);assert.equal(b.game.work[29],0);
     challenge.update(32);assert.equal(pool.lifecycle.players.controllerCount,5);
     enemies.discard(guardian);
     const pose=new NativeModelPose(pool),motion=new NativeModelMotion();
     const actions=new Map(reinforcements.map(actor=>[actor,new Set<number>()]));
     player.word(36,1);
     challenge.update(32);assert.equal(cleared(),0);
     for(let n=0;n<420&&reinforcements.some(actor=>pool.lifecycle.owns(actor));n++){
      enemies.updateControllers(0,clock,pose,motion);
      for(const actor of reinforcements)if(pool.lifecycle.owns(actor))actions.get(actor)!.add(actor.workView.getInt16(190,true));
      for(const live of pool.lifecycle.ordered())if(live instanceof NativePoolActor&&live.model){
       live.model.flags&=~0x1000;motion.update(live.model,clock);
      }
      enemies.updateControllers(1,clock,pose,motion);enemies.updateControllers(2,clock,pose,motion);
      challenge.update(32);assert.equal(cleared(),0);
     }
     for(const actor of reinforcements){
      assert.deepEqual([...actions.get(actor)!],actor===reinforcements[3]?[25,15,29]:[25,28,29]);
      assert.equal(pool.lifecycle.owns(actor),false);
     }
     assert.deepEqual(deathEffects,[7,7,7]);assert.deepEqual(recordedDefeats.toSorted(),waveTypes.toSorted());
     assert.equal(experience.length,4);assert.equal(pool.lifecycle.players.controllerCount,0);
     challenge.update(32);assert.equal(cleared(),0);
     player.word(36,0);challenge.update(32);assert.equal(cleared(),1);
     for(let i=0;i<60;i++)challenge.update(32);
     assert.deepEqual([startup.readDword(0x802d68),startup.readDword(0x802d78)],light);
     attackCues.length=experience.length=recordedDefeats.length=explosions.length=0;
     for(const [group,id,style,secondary] of [[15,34,23,true],[13,36,25,false]] as const){
      const row=owned.placements.find(p=>p.type==='character'&&p.group===group&&p.id===1)!;
      const generate=await enemies.prepareGenerated(row.data,row.group,id=>preload.prepare(id));
      const metal=generate();assert.ok(metal instanceof NativePoolActor);
      assert.equal(metal.characterId,id);assert.equal(metal.eventPlacement,row.data);
      assert.ok(metal.physics);assert.equal(!!metal.model!.channels[1],secondary);
      const controller=pool.lifecycle.players.controllers.find(entry=>entry?.actor===metal)!;
      assert.equal((controller as {controlStyle?:number}).controlStyle,style);
      const primary=metal.model!.channels[0];
      enemies.updateControllers(0,clock,pose,motion);
      assert.equal(metal.model!.channels[0],primary);
      assert.ok(metal.workView.getInt16(80,true)>0);
      enemies.discard(metal);
      assert.equal(pool.lifecycle.players.controllerCount,0);assert.equal(pool.lifecycle.owns(metal),false);
     }
     const wave=owned.placements.find(p=>p.type==='character'&&p.group===11&&p.id===1)!;
     const create=await enemies.prepareGenerated(wave.data,wave.chunk,id=>preload.prepare(id));
     await preload.prepare(1);
     const defender=factory.createResidentCharacter(1)!,flyer=create();
     assert.ok(flyer instanceof NativePoolActor);assert.equal(flyer.characterId,39);
     try{
      const actorOwners=pool.lifecycle.players,model=flyer.model!,parts=flyer.attachments.slice(2,4);
      actorOwners.player=defender;defender.flags|=1;
      const primary=model.channels[0],action=()=>flyer.workView.getInt16(190,true);
      const frame=(afterMotion?:()=>void)=>{
       enemies.updateControllers(0,clock,pose,motion);
       for(const actor of pool.lifecycle.ordered())if(actor instanceof NativePoolActor&&actor.model&&actor!==defender){
        actor.model.flags&=~0x1000;motion.update(actor.model,clock);
       }
       afterMotion?.();
       enemies.updateControllers(1,clock,pose,motion);enemies.updateControllers(2,clock,pose,motion);
      };
      const projectile=(id:number)=>[...pool.lifecycle.ordered()].find(a=>a instanceof NativePoolActor&&a.id===id) as NativePoolActor|undefined;
      const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
      const collide=(shot:NativePoolActor,source:NativePoolActor,hitKind:number)=>{
       defender.word(36,0);defender.stageFlags&=~9;
       const origin=[...shot.model!.position];
       let moved=false;
       for(let n=0;n<10&&pool.lifecycle.owns(shot);n++){
        solver.advance(shot.physics!,[],clock);
        const position=shot.physics!.position;
        moved||=position.some((value,axis)=>value!==origin[axis]);
        for(let axis=0;axis<3;axis++)shot.model!.position[axis]=position[axis];
        placement.place(defender,[position[0],position[1],position[2]-(defender.physics!.height+defender.physics!.below)*.5],0);
        defender.bytes[68]=refreshNativeActorBounds(defender,{shapes:()=>[],
         volumes:()=>({count:0,ends:new Float32Array(defender.bytes.buffer,256,6),radii:new Float32Array(defender.bytes.buffer,72,1)}),
         evaluatePose:unexpected,bonePosition:unexpected})!.count;
        frame();
        if(n===0)assert.equal(defender.u16(36),0);
       }
       assert.ok(moved);assert.ok(!pool.lifecycle.owns(shot));
       assert.equal(defender.u16(36),1);assert.equal(defender.u16(1370),hitKind);
       assert.equal(defender.u16(1368),source.workView.getUint16(200,true));assert.equal(defender.hitSource,null);
       assert.equal(projectileCues.at(-1),180);assert.equal(explosions.at(-1),46);
      };
      for(let n=0;n<4&&action()!==60;n++)frame();
      assert.equal(action(),60);assert.ok(parts.every(part=>part?.model?.parent===model));
      const [x,y,z]=model.position;
      placement.place(defender,[x+.5,y,z+1],0);
      aiChoice=15;frame();aiChoice=undefined;
      assert.equal(action(),12);assert.deepEqual(attackCues,[[50027,7]]);
      frame();assert.equal(primary!.clip,19);assert.notEqual(model.f32(128),0);
      const cueMarker=motion.findClip(model,19)!.keys.some(key=>!!(key.commands&0x1000));
      for(let n=0;n<120&&!projectile(64);n++)frame();
      const single=projectile(64)!;assert.ok(single);assert.equal(single.model!.parent,null);
      assert.equal(attackCues.some(([cue])=>cue===50003),cueMarker);
      assert.equal(single.model!.i16(224),-1);assert.equal(projectileCues.at(-1),247);
      assert.deepEqual(explosions.slice(-2),[86,89]);collide(single,flyer,7);
      explosions.length=0;defender.word(36,0);defender.stageFlags&=~9;
      placement.place(defender,[x+.5,y,z],0);
      defender.bytes[68]=refreshNativeActorBounds(defender,{shapes:()=>[],
       volumes:()=>({count:0,ends:new Float32Array(defender.bytes.buffer,256,6),radii:new Float32Array(defender.bytes.buffer,72,1)}),
       evaluatePose:unexpected,bonePosition:unexpected})!.count;
      aiChoice=18;for(let n=0;n<180&&action()!==15;n++)frame();aiChoice=undefined;
      assert.equal(action(),15);assert.equal(explosions.at(-1),150);assert.equal(explosions.filter(id=>id===150).length,1);
      assert.equal(defender.u16(36),1);assert.equal(defender.u16(1370),8);
      assert.equal(defender.u16(1368),flyer.workView.getUint16(208,true));
      assert.equal(model.channels[0],primary);
      frame();assert.equal(action(),29);assert.equal(experience.length,1);
      for(let n=0;n<32&&pool.lifecycle.owns(flyer);n++)frame();
      assert.deepEqual(recordedDefeats,[39]);assert.equal(pool.lifecycle.owns(flyer),false);
      assert.ok(parts.every(part=>part&&!pool.lifecycle.owns(part)));
      enemies.clearProjectiles();explosions.length=0;

      const next=create();assert.ok(next instanceof NativePoolActor);
      try{
       const nextAction=()=>next.workView.getInt16(190,true);
       for(let n=0;n<4&&nextAction()!==60;n++)frame();
       assert.equal(nextAction(),60);
       aiChoice=16;frame();aiChoice=undefined;
       assert.equal(nextAction(),53);
       const windup=next.model!.channels[0]!,fromHeading=next.model!.heading,clips=new Set<number>();
       const [tx,ty,tz]=next.model!.position;
       placement.place(defender,[tx+2,ty+2,tz+1],0);
       const windupTicks=params.readInt16LE(Number(params.readBigUInt64LE(24))+1308);
       let held:NativePoolActor|undefined,grown=false;
       for(let n=0;n<windupTicks;n++){
        frame();assert.equal(nextAction(),53);clips.add(windup.clip);
        const shot=projectile(684);
        if(shot){
         if(held)assert.equal(shot,held);else held=shot;
         assert.equal(shot.model!.parent,next.model);assert.equal(shot.model!.i16(224),19);
         grown||=shot.model!.f32(120)>.1;
        }
       }
       assert.ok(held&&grown);assert.equal(projectileCues.at(-1),248);
       assert.deepEqual(explosions.slice(-2),[87,88]);
       assert.ok(clips.has(20)&&clips.has(21));assert.notEqual(next.model!.heading,fromHeading);
       frame();assert.equal(nextAction(),13);
       frame();assert.equal(windup.clip,22);
       assert.equal(next.model!.channels[0],windup);
       for(let n=0;n<100&&held.model!.parent;n++)frame();
       assert.equal(held.model!.parent,null);assert.equal(projectileCues.at(-1),247);
       assert.equal(explosions.at(-1),89);collide(held,next,8);
       assert.deepEqual(projectileEffectStops.slice(-2),[88,87]);
       for(let n=0;n<180&&nextAction()===13;n++)frame();
       assert.notEqual(nextAction(),13);
       const approachOrigin=[...next.model!.position] as [number,number,number];
       placement.place(defender,[approachOrigin[0]+6,approachOrigin[1]+2,approachOrigin[2]],0);
       defender.word(36,0);defender.stageFlags&=~9;defender.bytes[68]=0;
       aiChoice=17;for(let n=0;n<4&&nextAction()!==14;n++)frame();aiChoice=undefined;
       assert.equal(nextAction(),14);
       assert.deepEqual(next.attachments.slice(2,4).map(part=>part!.model!.channels[0]!.clip),[3,3]);
       frame();assert.equal(next.model!.channels[0]!.clip,11);
       for(let n=0;n<180&&nextAction()!==55;n++)frame();
       assert.equal(nextAction(),55);assert.deepEqual(attackCues.at(-1),[249,7]);
       frame();assert.equal(windup.clip,12);
       const approachEffect=projectile(311)!;assert.ok(approachEffect);assert.equal(approachEffect.model!.parent,next.model);
       const before=next.workView.getInt16(80,true),heading=next.model!.heading;
       const [sx,sy,sz]=next.model!.position;
       assert.ok(enemies.offerStandardHit(next,[...defender.model!.position],[sx+Math.cos(heading),sy+Math.sin(heading),sz],0,100,false));
       enemies.updateControllers(2,clock,pose,motion);
       assert.equal(nextAction(),55);assert.equal(next.workView.getInt16(80,true),before);
       frame();assert.equal(nextAction(),55);assert.equal(next.workView.getInt16(80,true),before-100);
       assert.equal(projectile(311),approachEffect);
       const classRow=Number(chars.readBigUInt64LE(24))+72*next.characterId;
       const hitBone=chars.readInt16LE(classRow+28),hitPoint=new Float32Array(3);
       let travelled=false;
       for(let n=0;n<120&&nextAction()===55;n++){
        solver.advance(next.physics!,[],clock);
        for(let axis=0;axis<3;axis++)next.model!.position[axis]=next.physics!.position[axis];
        travelled||=next.model!.position[0]!==approachOrigin[0]||next.model!.position[1]!==approachOrigin[1];
        frame(()=>{
         if(!travelled||!(windup.commands&0xe00000))return;
         pose.evaluate(next.model!,clock);pose.bonePosition(next.model!,hitBone,hitPoint,0);
         placement.place(defender,[hitPoint[0],hitPoint[1],hitPoint[2]-(defender.physics!.height+defender.physics!.below)*.5],0);
         defender.bytes[68]=refreshNativeActorBounds(defender,{shapes:()=>[],
          volumes:()=>({count:0,ends:new Float32Array(defender.bytes.buffer,256,6),radii:new Float32Array(defender.bytes.buffer,72,1)}),
          evaluatePose:unexpected,bonePosition:unexpected})!.count;
        });
       }
       assert.ok(travelled);assert.equal(nextAction(),15);assert.ok(!pool.lifecycle.owns(approachEffect));
       assert.equal(defender.u16(36),1);assert.equal(defender.u16(1370),8);assert.equal(explosions.at(-1),150);
      }finally{enemies.discard(next);}
      const retiring=create()!;
      assert.ok(retiring instanceof NativePoolActor);
      const retiringAction=()=>retiring.workView.getInt16(190,true);
      for(let n=0;n<4&&retiringAction()!==60;n++)frame();
      const [rx,ry,rz]=retiring.model!.position;
      placement.place(defender,[rx+.5,ry,rz],0);
      aiChoice=17;for(let n=0;n<4&&retiringAction()!==14;n++)frame();aiChoice=undefined;
      assert.equal(retiringAction(),14);
      for(let n=0;n<180&&retiringAction()!==55;n++)frame();
      assert.equal(retiringAction(),55);
      frame();assert.equal(retiringAction(),0);assert.equal(projectile(311),undefined);
      placement.place(defender,[rx+3,ry+2,rz],0);
      aiChoice=16;frame();aiChoice=undefined;
      for(let n=0;n<60&&!projectile(684);n++)frame();
      const attached=projectile(684)!;assert.equal(attached?.model?.parent,retiring.model);
      enemies.discard(retiring);
      assert.ok(!pool.lifecycle.owns(attached));assert.deepEqual(projectileEffectStops.slice(-2),[88,87]);
      const struck=create()!;
      assert.ok(struck instanceof NativePoolActor);
      try{
       const action=()=>struck.workView.getInt16(190,true),hp=()=>struck.workView.getInt16(80,true);
       for(let n=0;n<4&&action()!==60;n++)frame();
       assert.equal(action(),60);
       const [px,py,pz]=struck.model!.position;
       placement.place(defender,[px+6,py+2,pz],0);defender.bytes[68]=0;defender.stageFlags&=~9;
       aiChoice=17;for(let n=0;n<4&&action()!==14;n++)frame();aiChoice=undefined;
       for(let n=0;n<180&&action()!==55;n++)frame();
       assert.equal(action(),55);frame();
       const attached=projectile(311)!;assert.equal(attached?.model?.parent,struck.model);
       const [sx,sy,sz]=struck.model!.position,heading=struck.model!.heading,initialHp=hp();
       const tuningRow=Number(tuning.readBigUInt64LE(24))+232*(struck.characterId-5);
       const weakDamage=tuning.readInt16LE(tuningRow+34);
       assert.ok(enemies.offerStandardHit(struck,[...defender.model!.position],[sx+Math.cos(heading),sy+Math.sin(heading),sz],3,100,true));
       enemies.updateControllers(2,clock,pose,motion);
       assert.equal(action(),47);assert.equal(hp(),initialHp);assert.ok(!pool.lifecycle.owns(attached));
       assert.deepEqual(attackCues.slice(-3),[[50024,7],[101,7],[50017,7]]);
       assert.ok(ballHitEffects.includes(128)&&ballHitEffects.includes(129));
       let rose=false;
       for(let n=0;n<240&&action()===47;n++){
        solver.advance(struck.physics!,[],clock);
        for(let axis=0;axis<3;axis++)struck.model!.position[axis]=struck.physics!.position[axis];
        rose||=struck.model!.position[2]>sz;
        frame();
       }
       assert.ok(rose);assert.equal(action(),26);assert.equal(hp(),Math.max(0,initialHp-weakDamage));
      }finally{enemies.discard(struck);}
      enemies.clearProjectiles();
      const controlled=create(),opponent=create();
      assert.ok(controlled instanceof NativePoolActor&&opponent instanceof NativePoolActor);
      try{
       const [x,y,z]=controlled.model!.position;
       placement.heading(controlled,0);placement.place(defender,[x+8,y,z],0);
       defender.bytes[68]=0;
       assert.ok(enemies.offerStandardHit(controlled,[x+2,y,z],[x+.25,y,z],0,1,false,5));
       enemies.updateControllers(2,clock,pose,motion);
       assert.deepEqual(controlStyles,[28]);
       assert.equal(actorOwners.controllers[actorOwners.selectedController]?.actor,controlled);
       startup.word(0x7b92f0,128);startup.word(0x80352e,128);
       frame();
       startup.word(0x80352e,0);
       assert.equal(controlled.workView.getInt16(190,true),12);
       for(let n=0;n<180&&!projectile(64);n++)frame();
       const shot=projectile(64)!;
       assert.ok(shot&&shot.model!.parent===null);
       assert.equal(controlled.model!.channels[0]!.clip,19);
       assert.equal(projectileCues.at(-1),247);
       const portrait=await read('data/_cg/ha/act_mnkm_en07_metal_uv.btx');
       assert.equal(decodeNativeUiTexture(portrait).width,1024);
       // The launched shot retains 2053 even after the controlling slot is released.
       enemies.releaseControl();
       assert.equal(actorOwners.selectedController,-1);
       const [sx,sy,sz]=shot.model!.position;
       for(let n=0;n<10&&pool.lifecycle.owns(shot);n++){
        const position=shot.physics!.position;
        position[0]=sx+.05*n;position[1]=sy;position[2]=sz+2;
        shot.physics!.contactFlags=0;
        for(let axis=0;axis<3;axis++)shot.model!.position[axis]=position[axis];
        placement.place(opponent,[position[0],position[1],position[2]-(opponent.physics!.height+opponent.physics!.below)*.5],0);
        opponent.bytes[68]=refreshNativeActorBounds(opponent,{shapes:()=>[],
         volumes:()=>({count:0,ends:new Float32Array(opponent.bytes.buffer,256,6),radii:new Float32Array(opponent.bytes.buffer,72,1)}),
         evaluatePose:unexpected,bonePosition:unexpected})!.count;
        frame();
       }
       assert.equal(pool.lifecycle.owns(shot),false);
       assert.equal(projectileCues.at(-1),180);
      }finally{enemies.discard(controlled);enemies.discard(opponent);}
      const finished=create();
      assert.ok(finished instanceof NativePoolActor);
      const generation=finished.allocationGeneration,initialHp=finished.workView.getInt16(80,true);
      const [fx,fy,fz]=finished.model!.position;
      const previousBlasts=explosions.filter(id=>id===150).length;
      assert.ok(enemies.offerFinisherHit(finished,generation,[fx+2,fy,fz],initialHp));
      enemies.updateControllers(2,clock,pose,motion);
      assert.equal(finished.workView.getInt16(190,true),39);
      for(let n=0;n<8;n++)frame();
      assert.equal(finished.workView.getInt16(80,true),0);
      assert.equal(finished.model!.channels[0]!.clip,nativeEnemyMotionClip(7,63));
      enemies.releaseFinisherTarget(finished,generation);
      frame();assert.equal(finished.workView.getInt16(190,true),28);
      for(let n=0;n<240&&pool.lifecycle.owns(finished);n++)frame();
      assert.ok(!pool.lifecycle.owns(finished));assert.equal(recordedDefeats.at(-1),39);
      assert.equal(deathEffects.at(-1),17);
      assert.equal(explosions.filter(id=>id===150).length,previousBlasts);
     }finally{
      if(pool.lifecycle.owns(flyer))enemies.discard(flyer);
      pool.lifecycle.players.player=null;factory.releaseAttachments(defender);pool.lifecycle.release(defender);
     }
    }
    await contexts.releaseEvent(id);assert.equal(challenge.active,false);assert.equal(challenge.frameBeams.length,0);
   }finally{pool.lifecycle.releaseAll();while(h.depth<8)await contexts.pop(0);for(const effect of resources.effects.values())particles.retire(effect);resources.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam 703A, 7042 and 704B use the original POST_OBJ and POST_ENM actors',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,events,chars,models,effects,tuning,enemyLin,objectLin]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy'].map(name=>`data/_dat/${name}64.bnd`),
   'data/_scr/ha/e50_010_001.lin','data/_scr/ha/e77_000_004.lin',
  ].map(path=>reader.bytes(path)));
  const tables=new NativeSceneTables(maps,events,chars,models);
  const enemyFile=decodeLin(enemyLin),objectFile=decodeLin(objectLin);
  const health=decodeLinInstructionAt(enemyFile,2136),place=decodeLinInstructionAt(objectFile,780);
  const hide=decodeLinInstructionAt(objectFile,2560),show=decodeLinInstructionAt(objectFile,2613);
  assert.deepEqual([health.opcode,place.opcode,hide.opcode,show.opcode],[0x704b,0x701d,0x7042,0x7042]);
  const {b,g,contexts}=fixture(1,0);
  const paths=new Set(reader.index.assets.map(a=>a.path));
  const read=(name:string)=>reader.bytes(name);
  const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const unexpected=()=>assert.fail('Unexpected player dependency');
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:unexpected});
  let map=new NativeMapCollision(await read('data/_map/'+tables.map(41).file),1000);
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preload=new NativeCharacterPreloader(chars,resources,state);
  const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
   preload:id=>preload.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true,
   loadAi:async()=>{
    const [choices,characters,actions]=await Promise.all(['Choice','Char','Action'].map(kind=>read(`data/_dat/AIData${kind}Tbl64.bnd`)));
    return {selection:new NativeAiSelection(choices,characters,actions),random:NativeRandom.seeded(19),difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false};
   },
  });
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   async path=>/\.ev8$/i.test(path)?prepareEventArtifact(await read(path)):read(path),
   {create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
  commands.bindEnemyCondition((actor,record,alternate)=>enemies.conditionPercent(actor,record,alternate));
  commands.bindEnemyScriptSection((actor,record,section)=>enemies.selectScriptSection(actor,record,section));
  commands.bindObjectResources(resources);
  commands.bindObjectPlacement({create:(record,model,motion)=>placement.createObject(pool,record,model,motion),release:actor=>pool.lifecycle.release(actor),motion:unexpected});
  try{
   b.world.flags=0x100000;
   await commands.event(654);
   assert.throws(()=>commands.execute(health),/POST_ENM actor unavailable/);
   await preload.prepare(6);
   b.world.flags=0;
   await commands.characters(654,2,1);
   const enemy=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
   assert.equal(enemy.characterId,6);
   enemies.publishScriptCounts(b.game.work);
   assert.deepEqual([...b.game.work.subarray(10,13)],[0,0,1]);
   const origin=[...enemy.model!.position] as [number,number,number];
   assert.equal(enemies.offerStandardHit(enemy,origin,origin,0,100,false),true);
   assert.equal(enemies.offerStandardHit(enemy,origin,origin,0,100,false),false);
   const maximum=enemy.workView.getInt16(82,true);
   assert.ok(maximum>1);
   assert.deepEqual(commands.execute(health),{yield:false});
   assert.equal(b.game.work[6],Math.trunc(100*enemy.workView.getInt16(80,true)/maximum));
   enemy.workView.setInt16(80,maximum-1,true);
   assert.deepEqual(commands.execute(health),{yield:false});
   assert.equal(b.game.work[6],Math.trunc(100*(maximum-1)/maximum));
   const oldGeneration=enemy.allocationGeneration,oldModel=enemy.id;
   pool.lifecycle.releaseController(0);
   enemies.publishScriptCounts(b.game.work);
   assert.deepEqual([...b.game.work.subarray(10,13)],[0,0,0]);
   commands.execute(health);assert.equal(b.game.work[6],0);
   const replacements=[pool.allocate(oldModel),pool.allocate(oldModel)];
   try{
    assert.ok(replacements.includes(enemy)&&enemy.serial);
    assert.ok(enemy.allocationGeneration>oldGeneration);
    const event=contexts.events.find(e=>e.id===654)!.resource as NativeEventDataResource;
    const retired=event.runtime.placedEnemy(654,2,1)!;
    assert.equal(retired.actor,null);assert.equal(retired.retired,true);
    commands.execute(health);assert.equal(b.game.work[6],0);
   }finally{for(const replacement of replacements)if(replacement)pool.lifecycle.release(replacement);}

   map=new NativeMapCollision(await read('data/_map/'+tables.map(114).file),1000);
   b.world.flags=0x100000;
   await commands.event(992);
   assert.throws(()=>commands.execute(hide),/missing or stale/);
   await commands.prepassHandlers.get(0x701d)!(place);
   b.world.flags=0;
   commands.execute(place);await commands.settled();assert.deepEqual(commands.execute(place),{yield:false});
   const event=contexts.events.find(e=>e.id===992)!.resource as NativeEventDataResource;
   const tower=event.runtime.tasks.find(t=>t.type===38&&t.group===9)!.actors?.[0] as NativePoolActor;
   assert.ok(pool.lifecycle.owns(tower));
   const model=tower.model!,originalStage=tower.stageFlags&~2,originalFlags=model.flags&~1;
   assert.deepEqual(commands.execute(hide),{yield:false});
   assert.equal(tower.stageFlags,originalStage|2);assert.equal(model.flags,originalFlags|1);
   const layer=tower.flags;
   tower.flags=2;pool.setModelLayersHidden(5,false);
   assert.equal(tower.stageFlags,originalStage|2);assert.equal(model.flags,originalFlags|1);
   tower.flags=4;pool.setModelLayersHidden(5,false);
   assert.equal(tower.stageFlags,originalStage);assert.equal(model.flags,originalFlags);
   tower.flags=layer;
   assert.deepEqual(commands.execute(show),{yield:false});
   assert.equal(tower.stageFlags,originalStage);assert.equal(model.flags,originalFlags);
   pool.lifecycle.release(tower);
   assert.throws(()=>commands.execute(show),/missing or stale/);

   const sectionSource=await read('data/_scr/ha/e56_001_002.lin');
   const section=decodeLinInstructionAt(readPreparedLin(prepareLinArtifact(sectionSource)),888);
   assert.equal(section.opcode,0x703a);
   map=new NativeMapCollision(await read('data/_map/'+tables.map(69).file),1000);
   b.world.flags=0x100000;
   await commands.event(749);
   b.world.flags=0;
   assert.deepEqual(commands.execute(section),{yield:false}); // 06C240 finds the record with no live actor yet.
   await commands.characters(749,2,1);
   const actor=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
   assert.equal(actor.characterId,6);
   const work=actor.workView,healthNow=work.getInt16(80,true),controller=pool.lifecycle.players.controllers[0];
   work.setInt16(80,0,true);
   commands.execute(section);assert.equal(work.getInt32(280,true),0);
   work.setInt16(80,healthNow,true);
   commands.execute(section);
   assert.equal(work.getInt32(280,true),1);assert.equal(work.getInt16(190,true),59);
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   await preload.prepare(1);
   const target=factory.createResidentCharacter(1)!;
   const [x,y,z]=actor.model!.position;
   placement.place(target,[x+3,y,z],0);
   pool.lifecycle.players.player=target;
   // Probe the real PSM9 floor independently of the action-selection ticks below.
   const enemyBody=actor.physics!,contacts=enemyBody.contactFlags,sightSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
   enemyBody.contactFlags|=1;
   const visible=(heading:number)=>nativeAiTargetVisible(actor,heading,target,map,()=>pool.lifecycle.ordered(),sightSample,120,400);
   assert.equal(visible(0),false); // The positive X segment hits this map's terrain.
   placement.place(target,[x-3,y,z],0);
   assert.equal(visible(Math.PI),true);
   assert.equal(nativeAiTargetVisible(actor,Math.PI,target,map,()=>pool.lifecycle.ordered(),sightSample,120,400,true),false);
   assert.equal(visible(0),false); // The same clear terrain falls behind the cone.
   const blocker=factory.createResidentCharacter(1)!;
   placement.place(blocker,[x-1.6,y,z],0);
   blocker.flags|=0x80;blocker.physics!.flags&=~0x90;blocker.model!.height=4;
   assert.equal(visible(Math.PI),false);
   factory.releaseAttachments(blocker);pool.lifecycle.release(blocker);
   assert.equal(visible(Math.PI),true);
   enemyBody.contactFlags&=~1;
   assert.equal(visible(Math.PI),false);
   enemyBody.contactFlags=contacts;
   placement.place(target,[x+3,y,z],0);
   const targetPose=new NativeModelPose(pool),targetMotion=new NativeModelMotion();
   enemies.updateControllers(0,clock,targetPose,targetMotion);
   assert.equal(work.getInt16(190,true),60);
   assert.equal(enemies.inScriptCombat(actor,actor.eventPlacement!),true);
   enemies.publishScriptCounts(b.game.work);
   assert.deepEqual([...b.game.work.subarray(10,13)],[0,1,1]);
   assert.equal(pool.lifecycle.players.controllers[0],controller);
   assert.equal(pool.lifecycle.players.controllers[0]!.actor,actor);
   assert.throws(()=>commands.execute(section),/action transition unavailable/);
   enemies.updateControllers(0,{...clock},targetPose,targetMotion);
   assert.equal(work.getInt16(236,true),1); // The first native group writes AI work without queuing an action.
   assert.equal(work.getInt16(190,true),0);
   enemies.updateControllers(0,{...clock},targetPose,targetMotion);
   assert.equal(actor.model!.channels[0]!.clip,0);
   enemies.updateControllers(0,{...clock},targetPose,targetMotion);
   enemies.updateControllers(0,{...clock},targetPose,targetMotion);
   assert.equal(work.getInt16(190,true),9);
   assert.equal(actor.model!.channels[0]!.clip,12); // 02A1F0 chooses fast approach bank 25, semantic 16.
   pool.lifecycle.players.player=null;
   factory.releaseAttachments(target);pool.lifecycle.release(target);
   pool.lifecycle.releaseController(0);assert.deepEqual(commands.execute(section),{yield:false});

   const puzzle=decodeLin(await read('data/_scr/ha/e50_000_001.lin'));
   const move=decodeLinInstructionAt(puzzle,96);
   assert.equal(move.opcode,0x703a);
   map=new NativeMapCollision(await read('data/_map/'+tables.map(24).file),1000);
   b.world.flags=0x100000;
   await commands.event(671);await preload.prepare(48);await preload.prepare(49);
   b.world.flags=0;
   await commands.characters(671,2,1);
   const placed=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
   const raw=placed.eventPlacement!,source=new DataView(raw.buffer,raw.byteOffset,raw.byteLength);
   const point=[140,144,148].map(offset=>source.getFloat32(offset,true)); // Section 2 selects point index 3.
   const placedModel=placed.model!,body=placed.physics!;
   assert.notDeepEqual([...placedModel.position],point);
   commands.execute(move);
   const pose=new NativeModelPose(pool),motion=new NativeModelMotion();
   enemies.updateControllers(0,clock,pose,motion);
   assert.equal(placed.workView.getInt32(280,true),2);assert.equal(placed.workView.getInt16(190,true),68);
   assert.equal(placed.model,placedModel);assert.equal(placed.physics,body);
   assert.deepEqual([...placedModel.position],point);assert.deepEqual([...body.position],point);
   assert.equal(body.groundHeight,point[2]);
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(placed.workView.getInt32(280,true),3);assert.equal(placed.workView.getInt16(190,true),46);
   const clipBefore=placedModel.channels[0]!.clip;
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.notEqual(placedModel.channels[0]!.clip,clipBefore);
   pool.lifecycle.releaseController(0);

   const timed=decodeLinInstructionAt(puzzle,1401);
   await commands.characters(671,2,2);
   const waiting=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
   commands.execute(timed);
   enemies.updateControllers(0,{...clock},pose,motion);
   for(let tick=0;tick<60;tick++){
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(waiting.workView.getInt16(190,true),35);
   }
   enemies.updateControllers(0,{...clock},pose,motion);
   assert.equal(waiting.workView.getInt16(190,true),34);
   const pathBody=waiting.physics!,pathModel=waiting.model!,initial=[...pathModel.position];
   const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
   function advanceEnemy(enemy:NativePoolActor){
    const sample={...clock},body=enemy.physics!,model=enemy.model!;
    solver.advance(body,[],sample);
    for(let i=0;i<3;i++)model.position[i]=body.position[i];
    motion.update(model,sample);model.flags&=~0x1000;
    enemies.updateControllers(0,sample,pose,motion);
    enemies.updateControllers(2,sample,pose,motion);
   }
   let ticks=0;
   for(;ticks<600&&waiting.workView.getInt16(190,true)===34;ticks++)advanceEnemy(waiting);
   assert.ok(ticks>1&&ticks<600);
   assert.equal(waiting.physics,pathBody);
   assert.notDeepEqual([...pathModel.position],initial);
   assert.equal(pathModel.channels[0]!.clip,12);
   assert.equal(waiting.workView.getInt16(190,true),60);
   pool.lifecycle.releaseController(0);

   const turn=decodeLinInstructionAt(puzzle,133);
   await commands.characters(671,2,4);
   const turning=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
   commands.execute(turn);
   advanceEnemy(turning);assert.equal(turning.workView.getInt16(190,true),68);
   advanceEnemy(turning);assert.equal(turning.workView.getInt16(190,true),72);
   const heading=turning.model!.heading;
   for(ticks=0;ticks<120&&turning.workView.getInt16(190,true)===72;ticks++)advanceEnemy(turning);
   assert.ok(ticks>1&&ticks<120);
   assert.notEqual(turning.model!.heading,heading);
   assert.equal(turning.workView.getInt32(280,true),2);
   assert.equal(turning.workView.getInt16(190,true),46);
  }finally{
   for(const [slot,enemy] of pool.lifecycle.players.controllers.entries())if(enemy)pool.lifecycle.releaseController(slot);
   for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);
   await contexts.pop();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam EVENT938 class3 executes its authored leap and jump strike with the shared body and model pool',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,chars,models,effects,tuning,params,choice,aiChar,action]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy','params'].map(name=>`data/_dat/${name}64.bnd`),
   ...['Choice','Char','Action'].map(name=>`data/_dat/AIData${name}Tbl64.bnd`),
  ].map(read));
  const tables=new NativeSceneTables(maps,events,chars,models);
  const [ev,mapBytes]=await Promise.all([read('data/_evt/'+tables.event(938).file),read('data/_map/'+tables.map(140).file)]);
  const paths=new Set(reader.index.assets.map(a=>a.path)), map=new NativeMapCollision(mapBytes,1000);
  for(const prepared of [false,true]){
   const {b,g,contexts}=fixture(1,0);
   const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const unexpected=()=>assert.fail('Unexpected player callback');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),
    attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(chars,resources,state);
   const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>0,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
    preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const selection=new NativeAiSelection(choice,aiChar,action);
   const select=selection.select.bind(selection);
   // Select the jump strike once, then let the installed tables choose attacks.
   let strike=true;
   selection.select=(input,emit)=>{
    if(!strike)return select(input,emit);
    strike=false;emit?.({id:15,argument:0,stage:'choice'});return null;
   };
   const cues:number[]=[],impacts:number[]=[];
   const combat=new DataView(params.buffer,params.byteOffset,params.byteLength);
   const shock=nativeEnemyShockTiming(combat,Number(combat.getBigUint64(24,true)));
   const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(8));
   let chainSounds=0,chainStops=0,charges=0;
   const surfaceGlobals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const controlStyles:number[]=[];
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true,
    beginControl:style=>controlStyles.push(style),
    surfaceGlobals,impact:(_position,selection)=>impacts.push(selection),playAttackCue:(cue,kind)=>{assert.equal(kind,3);cues.push(cue);},
    scissorCharge:()=>{charges++;},enemyEffect:(id,position,heading)=>particles.start(resources.effects.get(id)!,position,heading),
    shock:{...shock,cue:id=>cues.push(id),startJumpShockCue:()=>{chainSounds++;return {stop:()=>{chainStops++;}};},
     effect:(id,position,heading)=>particles.start(resources.effects.get(id)!,[...position],heading)},
    loadAi:async()=>({selection,random:NativeRandom.seeded(19),difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false})});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async()=>prepared?prepareEventArtifact(ev):ev,{create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
   try{
    b.world.flags=0x100000;
    await commands.event(938);
    await Promise.all([preloader.prepare(1),preloader.prepare(53)]);
    b.world.flags=0;
    await commands.characters(938,14,1);
    const actor=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
    assert.equal(actor.characterId,53);
    const model=actor.model!,body=actor.physics!,origin=[...model.position];
    const player=(await factory.createCharacter(1))!;
    pool.lifecycle.players.player=player;
    b.game.nativeBoot.playerModelId=1;
    bindNativePlayerMotionBanks(pool,player,chars,1);
    player.workView.setInt32(248,-1,true);
    placement.place(player,[origin[0]+5,origin[1],origin[2]],0);
    const pose=new NativeModelPose(pool),motion=new NativeModelMotion(),solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
    const playableBox={shapes:()=>[],volumes:()=>({count:0,ends:new Float32Array(player.bytes.buffer,256,6),radii:new Float32Array(player.bytes.buffer,72,1)}),
     evaluatePose:unexpected,bonePosition:unexpected};
    const bone=new Float32Array(3),characters=new DataView(chars.buffer,chars.byteOffset,chars.byteLength);
    const attackBone=characters.getInt16(Number(characters.getBigUint64(24,true))+72*actor.characterId+28,true);
    const visited=new Set<number>(),clips=new Set<number>();
    let rose=false,child:NativePoolActor|undefined;
    const tick=()=>{
     const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
     if(body){solver.advance(body,[],clock);for(let i=0;i<3;i++)model.position[i]=body.position[i];}
     enemies.updateControllers(0,clock,pose,motion);
     for(const a of pool.lifecycle.ordered())if(a instanceof NativePoolActor&&a.model&&a!==player){
      a.model.flags&=~0x1000;motion.update(a.model,clock);pose.evaluate(a.model,clock);
     }
     const channel=model.channels[0]!;
     if(channel.clip===24&&(channel.commands&0xe00000)){
      // Use the installed attack clip's marker and bone. Control only the defender position.
      pose.bonePosition(model,attackBone,bone,0);
      placement.place(player,[bone[0],bone[1],bone[2]-.5],0);
      player.bytes[68]=refreshNativeActorBounds(player,playableBox)!.count;
     }
     enemies.updateControllers(1,clock,pose,motion);
     enemies.updateControllers(2,clock,pose,motion);
     visited.add(actor.workView.getInt16(190,true));clips.add(model.channels[0]!.clip);
     if(visited.has(12)&&body.verticalVelocity>0)rose=true;
     child??=pool.actors.find(a=>a.id===265&&a.model?.parent===model);
    };
    for(let i=0;i<1600&&(!child||!player.u16(1368));i++)tick();
    assert.ok(visited.has(62),'POST_ENM registers action 62');
    assert.notDeepEqual([...model.position].slice(0,2),origin.slice(0,2));
    assert.ok(visited.has(12),JSON.stringify({actions:[...visited],clips:[...clips],position:[...model.position],cues}));
    assert.ok(rose);
    assert.ok([22,23,24].every(clip=>clips.has(clip)),JSON.stringify([...clips]));
    assert.deepEqual(cues.filter(cue=>[50027,192,193].includes(cue)),[50027,192,193]);
    assert.equal(child?.model?.parent,model);
    assert.equal(child?.model?.i16(224),0);
    assert.equal(child?.model?.channels[0]?.clip,0);
    assert.ok(player.u16(1368)>0);
    assert.equal(player.u16(1370),7);
    assert.equal(player.hitSource?.actor,actor);
    assert.ok(cues.includes(81));
    const maximum=nativeMaximumHealth(params,b.game),damage=player.u16(1368);
    b.game.changePlayerHealth(maximum,maximum);
    const playerUpdate=new NativePlayerUpdate(surfaceGlobals,b.game,params,NativeRandom.seeded(0),undefined,{actors:pool.lifecycle,motion,collision:()=>map,
     playHitVoice:()=>{},updateWeaponCounter:()=>{}});
    playerUpdate.bindPose(pose);
    playerUpdate.update(player,{integerDelta:32,floatingDelta:32,normalizedDelta:1});
    assert.equal(b.game.playerHealth,maximum-damage);
    const [x,y,z]=model.position,health=actor.workView.getInt16(80,true);
    placement.heading(actor,0);
    assert.ok(enemies.offerStandardHit(actor,[x-2,y,z],[x-.25,y,z],0,23,false));
    enemies.updateControllers(2,{integerDelta:32,floatingDelta:32,normalizedDelta:1},pose,motion);
    tick();
    assert.equal(actor.workView.getInt16(80,true),health-Math.trunc(23*actor.workView.getInt16(210,true)/100));
    assert.deepEqual(impacts,[0]);
    for(let i=0;i<520&&!cues.includes(50002);i++){
     const [x,y,z]=model.position,heading=model.heading;
     placement.place(player,[x+Math.cos(heading)*.6,y+Math.sin(heading)*.6,z],0);
     tick();
    }
    assert.ok(visited.has(11),JSON.stringify({actions:[...visited],cues}));
    assert.ok(cues.includes(50002),'the real swipe clip publishes cue slot 4');
    enemies.discard(actor);
    assert.equal(pool.lifecycle.owns(child!),false);

    // Two fresh Steam actors share the normal phase-2 hit and chain queues.
    await commands.characters(938,14,1);
    await commands.characters(938,14,2);
    const source=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
    const target=pool.lifecycle.players.controllers[1]!.actor as NativePoolActor;
    const [tx,ty,tz]=target.model!.position;
    placement.place(source,[tx+.5,ty,tz],0);
    for(const enemy of [source,target]){
     enemy.bytes[68]=1;enemy.float(72,.2);
     enemy.model!.position.forEach((n,i)=>{enemy.float(256+i*4,n);enemy.float(268+i*4,n);});
    }
    const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
    const targetHp=target.workView.getInt16(80,true);
    assert.ok(enemies.offerStandardHit(source,[tx+1,ty,tz],[tx+.5,ty,tz],0,20,false,2));
    enemies.updateControllers(2,clock,pose,motion);
    assert.equal(source.workView.getInt16(190,true),92);
    assert.equal(target.workView.getInt16(190,true),49);
    assert.equal(target.model!.channels[0]!.clip,51);
    assert.ok(particles.uses(resources.effects.get(49)!));
    assert.equal(chainSounds,1);assert.equal(chainStops,0);
    assert.equal(target.workView.getInt16(80,true),targetHp);
    for(let i=0;i<3;i++){
     enemies.updateControllers(0,{...clock},pose,motion);
     enemies.updateControllers(2,{...clock},pose,motion);
    }
    assert.ok(target.workView.getInt16(80,true)<targetHp);
    assert.equal(target.workView.getInt16(190,true),67,'fresh class3 sequence word 0 does not inherit the generic chain timer');
    assert.equal(chainStops,1);
    enemies.discard(target);
    assert.equal(chainStops,1);
    enemies.discard(source);

    await commands.characters(938,14,1);
    const controlled=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor;
    const [ax,ay,az]=controlled.model!.position;
    assert.ok(enemies.offerStandardHit(controlled,[ax+2,ay,az],[ax+.25,ay,az],0,1,false,5));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(pool.lifecycle.players.selectedController,0);
    assert.deepEqual(controlStyles,[3]);
    surfaceGlobals.word(0x7b92f0,128);surfaceGlobals.word(0x80352e,128);
    enemies.updateControllers(0,{...clock},pose,motion);
    surfaceGlobals.word(0x80352e,0);
    assert.equal(controlled.workView.getInt16(190,true),12);
    const jumpChannel=controlled.model!.channels[0]!;
    for(let i=0;i<180&&jumpChannel.clip!==24;i++){
     const sample={...clock};
     const body=controlled.physics!;
     solver.advance(body,[],sample);
     for(let axis=0;axis<3;axis++)controlled.model!.position[axis]=body.position[axis];
     enemies.updateControllers(0,sample,pose,motion);
     for(const a of pool.lifecycle.ordered())if(a instanceof NativePoolActor&&a.model&&a!==player){
      a.model.flags&=~0x1000;motion.update(a.model,sample);pose.evaluate(a.model,sample);
     }
    }
    assert.equal(jumpChannel.clip,24);
    const controlledTool=pool.actors.find(a=>a.id===265&&a.model?.parent===controlled.model)!;
    assert.ok(controlledTool);
    enemies.releaseControl();
    assert.equal(pool.lifecycle.players.selectedController,-1);
    assert.equal(pool.lifecycle.owns(controlledTool),false);
    enemies.discard(controlled);

    await resources.effect(122);
    const row=new NativeEventFile(ev).placements().find(p=>p.type==='character'&&p.group===14&&p.id===2)!;
    const sliced=await enemies.create(row.data,row.chunk) as NativePoolActor,slicedHp=sliced.workView.getInt16(80,true);
    const [sx,sy,sz]=sliced.model!.position,cuesBefore=cues.length;
    assert.ok(enemies.offerScissorHit(sliced,[sx+2,sy,sz],[sx+.25,sy,sz],27,15));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(sliced.workView.getInt16(190,true),23);assert.equal(cues.length,cuesBefore);
    assert.equal(charges,1);assert.ok(particles.uses(resources.effects.get(122)!));
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(sliced.workView.getInt16(80,true),slicedHp-27);
    enemies.discard(sliced);
    const finished=await enemies.create(row.data,row.chunk) as NativePoolActor,finishedHp=finished.workView.getInt16(80,true);
    const generation=finished.allocationGeneration;
    assert.ok(enemies.offerFinisherHit(finished,generation,[sx,sy,sz],27));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(finished.workView.getInt16(190,true),39);
    assert.equal(finished.model!.channels[0]!.clip,74);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(finished.workView.getInt16(80,true),finishedHp-27);
    enemies.releaseFinisherTarget(finished,generation);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(finished.workView.getInt16(190,true),26);
    enemies.discard(finished);

    const group=prepared?26:25;
    await preloader.prepare(6);
    await commands.characters(938,group,1);
    const event=contexts.events.find(entry=>entry.id===938)!.resource as NativeEventDataResource;
    const drop=event.runtime.placedEnemy(938,group,1)!.actor as NativePoolActor;
    const dropMotion=drop.model!.channels[0]!,dropBody=drop.physics!;
    const dropClips=new Set<number>();
    const [dropX,dropY,dropZ]=drop.model!.position;
    let furthest=0;
    for(let i=0;i<600;i++){
     const sample={...clock};
     solver.advance(dropBody,[],sample);
     for(let axis=0;axis<3;axis++)drop.model!.position[axis]=dropBody.position[axis];
     enemies.updateControllers(0,sample,pose,motion);
     drop.model!.flags&=~0x1000;motion.update(drop.model!,sample);
     dropClips.add(dropMotion.clip);
     const [x,y]=drop.model!.position;
     furthest=Math.max(furthest,Math.hypot(x-dropX,y-dropY));
     if(drop.workView.getInt16(190,true)===46)break;
    }
    assert.equal(drop.characterId,6);
    assert.equal(drop.workView.getInt16(190,true),46);
    assert.ok([88,89,90].every(semantic=>dropClips.has(nativeEnemyMotionClip(0,semantic))),JSON.stringify([...dropClips]));
    assert.ok(furthest>.3);
    assert.ok(drop.model!.position[2]<dropZ);
    const [lx,ly,lz]=drop.model!.position,heading=drop.model!.heading;
    placement.place(player,[lx+.8*Math.cos(heading),ly+.8*Math.sin(heading),lz],0);
    assert.equal(dropBody.contactFlags&1,1);
    const dropTuning=Number(tuning.readBigUInt64LE(24))+232*(drop.characterId-5);
    const sample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
    assert.ok(nativeAiTargetVisible(drop,heading,player,map,()=>pool.lifecycle.ordered(),sample,
     tuning.readInt16LE(dropTuning+18),tuning.readInt16LE(dropTuning+22),false,tuning.readInt16LE(dropTuning+24)));
    enemies.observeDecoy(player,.1);
    assert.equal(drop.workView.getInt16(190,true),46);
    enemies.discard(drop);
   }finally{
    for(const [slot,enemy] of pool.lifecycle.players.controllers.entries())if(enemy)pool.lifecycle.releaseController(slot);
    for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);
    for(const effect of resources.effects.values())particles.retire(effect);
    await contexts.pop();resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam EVENT746 shield enemy blocks a shot, attacks and drops its original attachment on knockback',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,chars,models,effects,tuning,params,choice,aiChar,action]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy','params'].map(name=>`data/_dat/${name}64.bnd`),
   ...['Choice','Char','Action'].map(name=>`data/_dat/AIData${name}Tbl64.bnd`),
  ].map(read));
  const tables=new NativeSceneTables(maps,events,chars,models);
  const [ev,mapBytes]=await Promise.all([read('data/_evt/'+tables.event(746).file),read('data/_map/'+tables.map(46).file)]);
  const paths=new Set(reader.index.assets.map(a=>a.path)),map=new NativeMapCollision(mapBytes,1000);
  for(const prepared of [false,true]){
   const {b,g,contexts}=fixture(1,0);
   const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const unexpected=()=>assert.fail('Unexpected player callback');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),
    attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>0,scale:()=>1,stateExit:new Map([[2,a=>chasers.exit(a as NativePoolActor)]]),releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(chars,resources,state);
   const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>0,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
    preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const selection=new NativeAiSelection(choice,aiChar,action);
   let nextAttack=15;
   selection.select=(_input,emit)=>{
    if(nextAttack){const id=nextAttack;nextAttack=0;emit?.({id,argument:0,stage:'choice'});}
    return null;
   };
   const surfaceGlobals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const companionCues:number[]=[],motion=new NativeModelMotion();
   const chasers=new NativePlayerChasers(factory,b.game,chars,params,placement,{
    globals:surfaceGlobals,motion,random:NativeRandom.seeded(0),collision:()=>map,cue:unexpected,
    hitVoice:id=>companionCues.push(id),
   });
   const cues:number[]=[],impacts:[number,boolean|undefined][]=[],dropRows:(readonly [number,number]|null)[]=[];
   const controlStyles:number[]=[];
   const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));let charges=0;
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true,
    beginControl:style=>controlStyles.push(style),
    surfaceGlobals,impact:(_position,kind,damaging)=>impacts.push([kind,damaging]),playAttackCue:(cue,kind)=>{assert.equal(kind,4);cues.push(cue);},
    scissorCharge:()=>{charges++;},enemyEffect:(id,position,heading)=>particles.start(resources.effects.get(id)!,position,heading),
    prepareDrops:async(record,kind)=>{assert.equal(kind,4);dropRows.push(nativeEnemyDropGroups(record,kind));},
    loadAi:async()=>({selection,random:NativeRandom.seeded(19),difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false})});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async()=>prepared?prepareEventArtifact(ev):ev,{create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
   try{
    b.world.flags=0x100000;
    await commands.event(746);
    await Promise.all([preloader.prepare(1),preloader.prepare(17)]);
    b.world.flags=0;
    await commands.characters(746,2,1);
    const actor=pool.lifecycle.players.controllers[0]!.actor as NativePoolActor,model=actor.model!,body=actor.physics!,shield=actor.attachments[2]!;
    const player=(await factory.createCharacter(1))!,owners=pool.lifecycle.players;
    owners.player=player;
    b.game.nativeBoot.playerModelId=1;
    bindNativePlayerMotionBanks(pool,player,chars,1);
    player.workView.setInt32(248,-1,true);
    assert.equal(actor.characterId,17);assert.equal(shield.id,49);
    const [x,y,z]=model.position;
    placement.place(player,[x+1,y,z],0);
    const pose=new NativeModelPose(pool),solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
    const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
    let receiver=player;
    if(prepared){
     b.game.chaserSlots.set([1,0]);
     await chasers.create();
     receiver=owners.chasers[0] as NativePoolActor;
    }
    const bone=new Float32Array(3),hp=()=>actor.workView.getInt16(80,true),command=()=>actor.workView.getInt16(190,true);
    const actions=new Set<number>(),clips=new Set<number>(),markers=new Set<number>();
    const tick=(hitPlayer=false)=>{
     const sample={...clock};
     solver.advance(body,[],sample);for(let i=0;i<3;i++)model.position[i]=body.position[i];
     enemies.updateControllers(0,sample,pose,motion);
     for(const a of pool.lifecycle.ordered())if(a instanceof NativePoolActor&&a.model&&a!==player){
      a.model.flags&=~0x1000;motion.update(a.model,sample);pose.evaluate(a.model,sample);
     }
     if(hitPlayer&&model.channels[0]!.clip===183&&(model.channels[0]!.commands&0xe00000)){
      pose.bonePosition(model,55,bone,0);
      placement.place(receiver,[bone[0],bone[1],bone[2]],0);
      receiver.bytes[68]=1;receiver.float(72,.2);
      bone.forEach((n,i)=>{receiver.float(256+4*i,n);receiver.float(268+4*i,n);});
     }
     enemies.updateControllers(1,sample,pose,motion);
     enemies.updateControllers(2,sample,pose,motion);
     actions.add(command());clips.add(model.channels[0]!.clip);markers.add(model.channels[0]!.commands);
    };
    tick();
    assert.equal(shield.model!.u16(136),2047);
    assert.equal(shield.model!.parent,model);assert.equal(shield.model!.i16(224),45);
    assert.equal(dropRows.length,1);
    for(let i=0;i<180&&!receiver.u16(1368);i++)tick(true);
    assert.equal(command(),12,JSON.stringify({actions:[...actions],clips:[...clips],markers:[...markers],cues,bone:[...bone],targetBits:player.flags,cap:player.bytes[68]}));
    assert.equal(model.channels[0]!.clip,183);
    assert.equal(receiver.u16(1370),8);assert.equal(receiver.u16(1368),actor.workView.getInt16(202,true));
    assert.equal(receiver.hitSource?.actor,actor);
    assert.ok(cues.includes(81));
    const maximum=nativeMaximumHealth(params,b.game),playerDamage=receiver.u16(1368);
    b.game.changePlayerHealth(maximum,maximum);
    if(receiver===player){
     const playerUpdate=new NativePlayerUpdate(surfaceGlobals,b.game,params,NativeRandom.seeded(0),undefined,{actors:pool.lifecycle,motion,collision:()=>map,
      playHitVoice:()=>{},updateWeaponCounter:()=>{}});
     playerUpdate.bindPose(pose);
     playerUpdate.update(player,clock);
     assert.equal(b.game.playerHealth,Math.max(0,maximum-playerDamage));
    }else{
     receiver.update!(receiver,clock);motion.update(receiver.model!,clock);
     assert.ok([49,50].includes(receiver.model!.channels[0]!.clip));
     assert.deepEqual(companionCues,[785]);
     assert.equal(b.game.playerHealth,maximum);
     assert.equal(player.u16(1368),0);
    }
    const origin:WorldPoint=[...model.position],source:WorldPoint=[origin[0]+2,origin[1],origin[2]],health=hp();
    assert.ok(enemies.offerStandardHit(actor,source,origin,3,25,false,0));
    enemies.updateControllers(2,clock,pose,motion);
    assert.equal(command(),20);
    assert.equal(model.channels[0]!.clip,171);
    tick();
    assert.equal(hp(),health);assert.equal(shield.model!.parent,model);
    assert.deepEqual(impacts,[[0,false]]);assert.ok(cues.includes(218));
    for(let i=0;i<4;i++)tick();
    assert.ok(enemies.offerStandardHit(actor,source,origin,4,25,false,2));
    enemies.updateControllers(2,clock,pose,motion);
    assert.equal(command(),20);
    tick();
    assert.equal(hp(),health);
    assert.deepEqual(impacts,[[0,false],[2,false]]);
    assert.equal(actor.workView.getInt16(222,true),0,'the installed ENEMY64 row is immune to detect damage');
    assert.ok(enemies.offerStandardHit(actor,source,origin,3,25,false,6));
    enemies.updateControllers(2,clock,pose,motion);
    tick();
    assert.equal(command(),20);assert.equal(hp(),health);
    assert.deepEqual(impacts,[[0,false],[2,false]]);

    for(let i=0;i<4;i++)tick();
    assert.ok(enemies.offerStandardHit(actor,source,origin,3,25,false,4));
    enemies.updateControllers(2,clock,pose,motion);
    assert.equal(command(),20);assert.equal(hp(),health);
    assert.equal(shield.model!.parent,model);assert.deepEqual(impacts.at(-1),[4,false]);
    for(let i=0;i<4;i++)tick();
    assert.ok(enemies.offerStandardHit(actor,source,origin,3,25,false,5));
    enemies.updateControllers(2,clock,pose,motion);
    assert.equal(command(),20);assert.equal(hp(),health);
    assert.equal(shield.model!.parent,model);assert.deepEqual(impacts.at(-1),[5,false]);
    assert.equal(pool.lifecycle.players.selectedController,-1);

    surfaceGlobals.float(0x3173dc,source[0]);surfaceGlobals.float(0x3173e0,source[1]);
    const attachmentBasis=new Float32Array(16);
    pose.evaluate(model,clock);pose.renderPalette(model,[45],attachmentBasis);
    assert.ok(enemies.offerStandardHit(actor,source,origin,3,20,false,3));
    enemies.updateControllers(2,clock,pose,motion);
    assert.equal(command(),47);assert.equal(shield.model!.parent,null);
    assert.equal(shield.model!.i16(224),-1);assert.ok([1,2].includes(shield.model!.channels[0]!.clip));
    const detachedBasis=new Float32Array(16);
    pose.evaluate(shield.model!,clock);pose.renderPalette(shield.model!,[0],detachedBasis);
    assert.deepEqual(detachedBasis,attachmentBasis);
    const detached=shield.model!,shieldMesh=detached.resource!.model;
    assert.ok('primitives' in shieldMesh);
    const shieldPart=shieldMesh.primitives[0];
    const alphaSamples=new Set<number>();
    let submittedShield=false;
    nextAttack=15;
    for(let i=0;i<520&&command()!==12;i++){
     tick();
     const sample=detached.bytes[217];
     alphaSamples.add(sample);
     if(submittedShield||!sample||sample>=128||!pool.lifecycle.owns(shield))continue;
     const calls:string[][]=[],gl=new Proxy({},{get(_target,key:string){
      if(key===key.toUpperCase())return key;
      if(key.startsWith('create'))return ()=>({key});
      if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
      if(key==='getUniformLocation')return (_program:unknown,name:string)=>name;
      return (...args:unknown[])=>{if(key==='blendFuncSeparate'||key==='uniform4f'||key==='depthMask'||key==='drawElements')calls.push([key,...args.map(String)]);};
     }}) as WebGL2RenderingContext;
     const renderer=new Renderer3D(gl),world=new World3D(renderer);
     const texture=renderer.uploadTexture(detached.resource!.textures[shieldPart.textureSlot].resource as unknown as TexImageSource);
     const view:CharacterObject=new CharacterObject(world,shieldMesh,1,new Map([[shieldPart.textureSlot,texture]]),true);
     const matrix=identityMatrix();
     try{
      const instance:ModelInstance3D=view.instances[0];
      prepareNativeModelMaterial(instance,detached,shieldPart);
      assert.equal(instance.style?.blend,'alpha');
      instance.blendedOrder={bucket:nativeModelDrawBucket(detached,detached,matrix,0,.1,100),sequence:1};
      assert.equal(instance.blendedOrder.bucket,2047);
      view.prepareWorldPose((palette,out)=>pose.renderPalette(detached,palette,out));
      world.prepareReusable();
      assert.equal(world.render(matrix).skinnedDraws,1);
      assert.ok(calls.some(call=>call.join(' ')==='blendFuncSeparate SRC_ALPHA ONE_MINUS_SRC_ALPHA ONE ZERO'));
      assert.ok(calls.some(call=>call.join(' ')===`uniform4f tint 1 1 1 ${sample/128}`));
      assert.equal(calls.filter(([name])=>name==='drawElements').length,1);
      assert.deepEqual(calls.slice(0,calls.findIndex(([name])=>name==='drawElements')).findLast(([name])=>name==='depthMask'),['depthMask','true']);
      submittedShield=true;
     }finally{
      view.destroy();renderer.releaseTexture(texture);world.dispose();renderer.dispose();
     }
    }
    assert.ok(submittedShield,JSON.stringify([...alphaSamples]));
    assert.ok(hp()<health);
    assert.equal(command(),12);
    for(let i=0;i<150&&!pool.actors.some(a=>a.id===303&&a.model?.parent===model);i++)tick();
    const swing=pool.actors.find(a=>a.id===303&&a.model?.parent===model);
    assert.ok(swing);
    assert.equal(model.channels[0]!.clip,21);
    enemies.discard(actor);
    assert.equal(pool.lifecycle.owns(shield),false);
    assert.equal(pool.lifecycle.owns(swing),false);

    await resources.effect(122);
    const row=new NativeEventFile(ev).placements().find(p=>p.type==='character'&&p.group===2&&p.id===1)!;
    const controlled=await enemies.create(row.data,row.chunk) as NativePoolActor,controlShield=controlled.attachments[2]!;
    enemies.updateControllers(0,{...clock},pose,motion);
    const [ax,ay,az]=controlled.model!.position;
    assert.ok(enemies.offerStandardHit(controlled,[ax+2,ay,az],[ax+.25,ay,az],0,1,false,5));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.deepEqual(controlStyles,[4]);
    assert.equal(pool.lifecycle.players.controllers[pool.lifecycle.players.selectedController]?.actor,controlled);
    surfaceGlobals.word(0x7b92f0,128);surfaceGlobals.word(0x80352e,128);
    enemies.updateControllers(0,{...clock},pose,motion);
    surfaceGlobals.word(0x80352e,0);
    assert.equal(controlled.workView.getInt16(190,true),11);
    const shieldChannel=controlled.model!.channels[0]!;
    const controlCueStart=cues.length;
    for(let i=0;i<120&&!cues.slice(controlCueStart).includes(50002);i++){
     const sample={...clock};
     enemies.updateControllers(0,sample,pose,motion);
     controlled.model!.flags&=~0x1000;motion.update(controlled.model!,sample);
    }
    assert.ok(cues.slice(controlCueStart).includes(50002));
    assert.equal(shieldChannel.clip,182);
    enemies.releaseControl();
    assert.equal(controlShield.model!.parent,controlled.model);
    enemies.discard(controlled);
    assert.equal(pool.lifecycle.owns(controlShield),false);

    const cut=await enemies.create(row.data,row.chunk) as NativePoolActor,cutShield=cut.attachments[2]!;
    enemies.updateControllers(0,{...clock},pose,motion);
    const [cx,cy,cz]=cut.model!.position,cutHp=cut.workView.getInt16(80,true);
    const from:WorldPoint=[cx+2,cy,cz],contact:WorldPoint=[cx+.25,cy,cz];
    assert.ok(enemies.offerScissorHit(cut,from,contact,31,15));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(cutShield.model!.parent,cut.model);assert.equal(charges,1);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(cut.workView.getInt16(80,true),cutHp-31);
    assert.ok(enemies.offerScissorHit(cut,from,contact,29,16));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(cut.workView.getInt16(190,true),47);assert.equal(cutShield.model!.parent,null);
    assert.equal(charges,2);assert.ok(particles.uses(resources.effects.get(122)!));
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(cut.workView.getInt16(80,true),cutHp-60);
    assert.equal(cut.physics!.verticalVelocity,Math.fround(.05));
    enemies.discard(cut);
    const finished=await enemies.create(row.data,row.chunk) as NativePoolActor,attachedShield=finished.attachments[2]!;
    enemies.updateControllers(0,{...clock},pose,motion);
    const finishedHp=finished.workView.getInt16(80,true),generation=finished.allocationGeneration;
    assert.ok(enemies.offerFinisherHit(finished,generation,from,27));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(finished.workView.getInt16(190,true),39);
    assert.equal(finished.model!.channels[0]!.clip,179);
    assert.equal(attachedShield.model!.parent,finished.model);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(finished.workView.getInt16(80,true),finishedHp-27);
    enemies.releaseFinisherTarget(finished,generation);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(finished.workView.getInt16(190,true),26);
    assert.equal(attachedShield.model!.parent,finished.model);
   }finally{
    for(const [slot,enemy] of pool.lifecycle.players.controllers.entries())if(enemy)pool.lifecycle.releaseController(slot);
    for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);
    for(const effect of resources.effects.values())particles.retire(effect);
    await contexts.pop();resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam 703D decoys and class1 scout alarms share the canonical POST_ENM controller',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,chars,models,effects,tuning,choice,aiChar,action,lin,combatLin]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy'].map(name=>`data/_dat/${name}64.bnd`),
   ...['Choice','Char','Action'].map(name=>`data/_dat/AIData${name}Tbl64.bnd`),'data/_scr/ha/e60_002_002.lin','data/_scr/ha/e52_000_001.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,chars,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const [decoyMap,combatMap,directMap]=await Promise.all([66,17,144].map(async id=>new NativeMapCollision(await read('data/_map/'+tables.map(id).file),1000)));
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  for(const prepared of [false,true]){
   let map=decoyMap;
   const {b,g,contexts}=fixture(1,0x100000),cues:number[]=[],attackCues:number[]=[];
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const unexpected=()=>assert.fail('Unexpected player callback');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),
    attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(chars,resources,state);
   const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
    preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   let scanDisabled=false;
   let alarms=0,stops=0,charges=0;
   const impacts:Array<[number,boolean|undefined]>=[];
   const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(1));
   let soundPosition:(()=>WorldPoint)|undefined;
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true,
    startScoutAlarm:position=>{alarms++;soundPosition=position;return {stop:()=>{stops++;soundPosition=undefined;}};},
    scissorCharge:()=>{charges++;},enemyEffect:(id,position,heading)=>particles.start(resources.effects.get(id)!,position,heading),
    impact:(_position,selection,damaging)=>impacts.push([selection,damaging]),
    playAttackCue:id=>attackCues.push(id),loadAi:async()=>({selection:new NativeAiSelection(choice,aiChar,action),random:NativeRandom.seeded(19),
     difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>scanDisabled})});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{const source=await read(path);return prepared?prepareEventArtifact(source):source;},
    {create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
   const actors=pool.lifecycle;
   commands.bindEnemyScriptSection((actor,record,section)=>enemies.selectScriptSection(actor,record,section));
   commands.bindEnemyCombatState((actor,record)=>enemies.inScriptCombat(actor,record));
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:a=>actors.release(a),motion:unexpected});
   commands.bindDetectPlacement((actor,radius,flag)=>bindNativeDetectObject(actor,radius,flag,{
    writeFlag:id=>writeNativeScriptFlag(b.game.flags,id,1,g),play:id=>cues.push(id),observe:(decoy,range)=>enemies.observeDecoy(decoy,range),
   }));
   try{
    const file=prepared?readPreparedLin(prepareLinArtifact(lin)):decodeLin(lin);
    const placements=[455,467].map(pc=>decodeLinInstructionAt(file,pc));
    assert.deepEqual(placements.map(c=>c.opcode),[0x703d,0x703d]);
    await commands.event(815);
    for(const c of placements)await commands.prepassHandlers.get(c.opcode)!(c);
    assert.equal(actors.size,0);
    const character=tables.characterByName('シールドモノクマ2(視野狭い)').id;
    await preloader.prepare(character);
    b.world.flags=0;
    const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
    vm.enterBorrowed(455);
    for(const c of placements){vm.step();assert.equal(vm.pc,c.offset);await commands.settled();vm.step();assert.equal(vm.pc,c.nextOffset);}
    const decoys=pool.actors.filter(a=>actors.owns(a)&&a.id===439).sort((a,b)=>a.workView.getInt32(4,true)-b.workView.getInt32(4,true));
    assert.deepEqual(decoys.map(a=>[a.workView.getInt32(4,true),a.workView.getFloat32(0,true),a.flags8]),[[566,0,0x8020],[567,2,0x8020]]);
    const decoy=decoys[1],channel=decoy.model!.channels[0]!;
    assert.ok(decoy.physics!.flags&0x8000);
    await commands.characters(815,2,2);
    const enemy=actors.players.controllers[0]!.actor as NativePoolActor,body=enemy.physics!,model=enemy.model!;
    const motion=new NativeModelMotion(),pose=new NativeModelPose(pool);
    const tick=()=>{
     enemies.updateControllers(0,clock,pose,motion);
     for(const m of [model,decoy.model])if(m){m.flags&=~0x1000;motion.update(m,clock);}
    };
    const command=()=>enemy.workView.getInt16(190,true);
    tick();
    const [x,y,z]=decoy.model!.position;
    // Use the authored map and assets while controlling the contact and sight boundaries.
    placement.place(enemy,[x,y+3,z],0);placement.heading(enemy,-Math.PI/2);body.contactFlags|=1;
    decoy.stateId=1;decoy.word(1370,0);decoy.update!(decoy,clock);
    assert.equal(decoy.stateId,0);assert.deepEqual(cues,[]);assert.notEqual(command(),73);
    scanDisabled=true;
    decoy.word(1370,6);decoy.update!(decoy,clock);
    assert.equal(decoy.flags8,0x8000);assert.equal(decoy.flags&0x1080,0);
    assert.equal((b.game.flags[567>>>5]>>>(567&31))&1,1);assert.deepEqual(cues,[656]);
    assert.notEqual(command(),73);
    scanDisabled=false;
    placement.place(enemy,[x,y+1.75,z],0);body.contactFlags|=1;
    decoy.update!(decoy,clock);assert.notEqual(command(),73);
    placement.place(enemy,[x,y+3,z],0);body.contactFlags|=1;
    decoy.update!(decoy,clock);assert.equal(command(),73);
    tick();assert.notEqual(body.pendingMovement[1],0);
    placement.place(enemy,[x,y+1.25,z],0);body.contactFlags|=1;
    tick();assert.equal(command(),6);
    for(let frame=0;frame<180;frame++){decoy.update!(decoy,clock);tick();}
    assert.equal(command(),6);assert.equal(channel.clip,2);assert.deepEqual(cues,[656]);
    actors.release(decoy);
    for(let frame=0;frame<179;frame++)tick();
    assert.equal(command(),6);
    tick();assert.equal(command(),32);
    enemies.discard(enemy);

    map=directMap;
    b.world.flags=0x100000;
    await commands.event(950);
    b.world.flags=0;
    await commands.characters(950,2,2);
    const shield=actors.players.controllers[0]!.actor as NativePoolActor,shieldModel=shield.model!,shieldBody=shield.physics!;
    assert.equal(shield.characterId,18);
    const hologram=pool.allocate(439)!;
    const [hx,hy,hz]=shieldModel.position;
    const surface={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
    const ground=map.sampleFloor(hx,hy,hz,0,false,surface).height;
    assert.notEqual(ground,map.noFloor);
    placement.place(shield,[hx,hy,ground],0);
    placement.place(hologram,[hx,hy+3,ground],0);
    let bearing=[0,0];
    enemies.updateControllers(0,{...clock},pose,motion);
    for(const [dx,dy] of [[0,3],[0,-3],[3,0],[-3,0]]){
     placement.heading(shield,Math.atan2(dy,dx));
     placement.place(hologram,[hx+dx,hy+dy,ground],0);
     shieldBody.contactFlags|=1;
     enemies.observeDecoy(hologram,2);
     if(shield.workView.getInt16(190,true)===73){bearing=[dx,dy];break;}
    }
    assert.equal(shield.workView.getInt16(190,true),73);
    const floorQuery=map.sampleFloor;
    let pathProbes=0;
    map.sampleFloor=(...args)=>{
     if(args[3]===0x0b800000)pathProbes++;
     return floorQuery.apply(map,args);
    };
    try{
     for(let i=0;i<30;i++){
      enemies.updateControllers(0,{...clock},pose,motion);
      shieldModel.flags&=~0x1000;motion.update(shieldModel,clock);
     }
     assert.equal(shield.workView.getInt16(190,true),73);
     assert.equal(pathProbes,0);
     assert.ok(shieldBody.pendingMovement[0]*bearing[0]+shieldBody.pendingMovement[1]*bearing[1]>0);
    }finally{map.sampleFloor=floorQuery;}
    enemies.discard(shield);
    actors.release(hologram);
    await contexts.releaseEvent(950);

    map=combatMap;
    b.world.flags=0x100000;
    await commands.event(690);
    await Promise.all([1,44,48].map(id=>preloader.prepare(id)));
    b.world.flags=0;
    const combatFile=prepared?readPreparedLin(prepareLinArtifact(combatLin)):decodeLin(combatLin);
    const branch=(pc:number)=>{
     const combat=new LinMachine(combatFile,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
     combat.enterBorrowed(pc);assert.equal(combat.step().kind,'continue');return combat.pc;
    };
    assert.equal(branch(3897),3976); // A valid EV with no live controller follows the jump.
    await commands.characters(690,15,2);
    const guard=actors.players.controllers[0]!.actor as NativePoolActor,guardModel=guard.model!;
    enemies.updateControllers(0,{...clock},pose,motion);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(guard.workView.getInt16(190,true),109);
    const guardChannel=guardModel.channels[0]!;
    assert.equal(guardChannel.clip,154);assert.ok(motion.findClip(guardModel,154));
    // Supply the native slot-5 key to exercise the cue handoff independently of this clip's authored key set.
    guardChannel.flags|=4;guardChannel.commands=0x2000;
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.ok(attackCues.includes(1168));
    guardChannel.flags&=~4;guardChannel.commands=0;
    await commands.characters(690,15,1);
    const scout=actors.players.controllers[1]!.actor as NativePoolActor;
    const event=contexts.events.find(e=>e.id===690)!.resource as NativeEventDataResource;
    const scoutPlacement=event.placements.find(p=>p.type==='character'&&p.group===15&&p.id===1)!;
    const player=(await factory.createCharacter(1))!;actors.players.player=player;
    const siren=scout.attachments[1]!,sirenChannel=siren.model!.channels[0]!;
    assert.equal(scout.characterId,44);assert.equal(siren.id,39);assert.equal(sirenChannel.clip,0);
    assert.equal(branch(3897),3976);
    branch(2827); // Actual 703A selects this scout's attack section 1.
    const [sx,sy,sz]=scout.model!.position;
    placement.place(player,[sx+5,sy,sz],0);
    enemies.updateControllers(0,clock,pose,motion);
    assert.equal(scout.workView.getInt16(190,true),60);
    assert.equal(guard.workView.getInt16(190,true),109);
    assert.equal(branch(3897),3911);
    assert.equal(sirenChannel.clip,1);assert.equal(alarms,1);
    assert.ok(motion.findClip(siren.model!,1));
    assert.deepEqual(soundPosition?.(),[...scout.model!.position]);
    placement.place(guard,[sx-2.75,sy,sz],0);guard.physics!.contactFlags|=1;
    const floor=map.sampleFloor(...guard.model!.position,0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0}).height;
    assert.notEqual(floor,map.noFloor);
    placement.place(guard,[sx-2.75,sy,floor],0);guard.physics!.contactFlags|=1;
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(scout.workView.getInt16(190,true),10);
    assert.equal(guard.workView.getInt16(190,true),73);
    assert.equal(alarms,1);
    await resources.effect(122);
    const effect=resources.effects.get(122)!,hp=()=>scout.workView.getInt16(80,true),initialHp=hp();
    const from:WorldPoint=[sx+2,sy,sz],contact:WorldPoint=[sx+.25,sy,sz];
    assert.ok(enemies.offerScissorHit(scout,from,contact,17,15));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(scout.workView.getInt16(190,true),23);
    assert.equal(hp(),initialHp);
    assert.equal(attackCues.at(-1),50024);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(hp(),initialHp-17);
    assert.ok(enemies.offerScissorHit(scout,from,contact,19,16));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(scout.workView.getInt16(190,true),47);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(hp(),initialHp-36);
    assert.equal(scout.physics!.verticalVelocity,Math.fround(.05));
    assert.equal(charges,2);
    assert.ok(effect&&particles.uses(effect));
    assert.equal(sirenChannel.clip,1);
    assert.equal(alarms,1);assert.equal(stops,0);
    const beforeFinisher=hp();
    assert.ok(enemies.offerFinisherHit(scout,scout.allocationGeneration,from,beforeFinisher));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(scout.workView.getInt16(190,true),39);assert.equal(sirenChannel.clip,1);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(hp(),0);assert.equal(stops,0);
    enemies.releaseFinisherTarget(scout,scout.allocationGeneration);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(scout.workView.getInt16(190,true),28);assert.equal(sirenChannel.clip,0);
    enemies.discard(scout);
    assert.equal(branch(3897),3976);
    assert.equal(actors.owns(siren),false);assert.equal(stops,1);
    assert.equal(soundPosition,undefined);
    const alerted=await enemies.create(scoutPlacement.data,scoutPlacement.chunk) as NativePoolActor;
    const alertedSiren=alerted.attachments[1]!,alertedModel=alerted.model!,alertedChannel=alertedSiren.model!.channels[0]!;
    const alertAction=()=>alerted.workView.getInt16(190,true);
    placement.place(alerted,[sx,sy,sz+3],0);
    alerted.physics!.contactFlags&=~1;
    assert.ok(enemies.offerScissorHit(alerted,from,contact,17,15));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(alertAction(),23);assert.equal(alertedChannel.clip,0);
    for(let i=0;i<160&&alertAction()!==31;i++){
     const sample={...clock};
     enemies.updateControllers(0,sample,pose,motion);
     alertedModel.flags&=~0x1000;motion.update(alertedModel,sample);
     enemies.updateControllers(2,sample,pose,motion);
    }
    assert.equal(alertAction(),31);assert.equal(alertedChannel.clip,1);
    enemies.updateControllers(0,{...clock},pose,motion);
    assert.equal(alertedModel.channels[0]!.clip,150);
    assert.equal(alarms,2);assert.equal(stops,1);
    enemies.discard(alerted);
    assert.equal(stops,2);assert.equal(actors.owns(alertedSiren),false);
    const grounded=await enemies.create(scoutPlacement.data,scoutPlacement.chunk) as NativePoolActor;
    const groundedModel=grounded.model!;
    placement.place(grounded,[sx-2.75,sy,floor],0);
    grounded.physics!.contactFlags|=1;
    const groundedAction=()=>grounded.workView.getInt16(190,true),visited=new Set<number>();
    assert.ok(enemies.offerScissorHit(grounded,[sx-2.75,sy+2,floor],contact,17,15));
    for(let i=0;i<1000&&groundedAction()!==31;i++){
     const sample={...clock};
     enemies.updateControllers(0,sample,pose,motion);
     groundedModel.flags&=~0x1000;motion.update(groundedModel,sample);
     enemies.updateControllers(2,sample,pose,motion);
     visited.add(groundedAction());
    }
    assert.deepEqual([...visited],[23,45,32,31]);
    assert.equal(alarms,3);assert.equal(stops,2);
    const danceSiren=grounded.attachments[1]!.model!,danceChannel=danceSiren.channels[0]!;
    const danceHP=grounded.workView.getInt16(80,true),damage=40;
    const duration=750+Math.trunc(damage*grounded.workView.getInt16(218,true)/100);
    const danceContact:WorldPoint=[...groundedModel.position];
    assert.ok(enemies.offerStandardHit(grounded,from,danceContact,0,damage,false,4));
    enemies.updateControllers(2,{...clock},pose,motion);
    assert.equal(groundedAction(),27);
    assert.equal(danceChannel.clip,3);assert.ok(motion.findClip(danceSiren,3));
    assert.equal(alarms,3);assert.equal(stops,3);assert.equal(soundPosition,undefined);
    assert.equal(attackCues.at(-1),50030);assert.deepEqual(impacts.at(-1),[4,true]);
    for(let i=0;i<2*duration;i++){
     const sample={...clock};
     enemies.updateControllers(0,sample,pose,motion);
     for(const model of [groundedModel,danceSiren]){model.flags&=~0x1000;motion.update(model,sample);}
     enemies.updateControllers(2,sample,pose,motion);
     assert.equal(groundedAction(),27);
    }
    for(let i=0;i<3&&groundedAction()===27;i++){
     const sample={...clock};enemies.updateControllers(0,sample,pose,motion);enemies.updateControllers(2,sample,pose,motion);
    }
    assert.equal(groundedAction(),32);assert.equal(danceChannel.clip,0);
    assert.equal(grounded.workView.getInt16(80,true),danceHP);
    enemies.discard(grounded);
    assert.equal(stops,3);
    actors.players.player=null;factory.releaseAttachments(player);actors.release(player);
   }finally{
    for(const [slot,controller] of actors.players.controllers.entries())if(controller)actors.releaseController(slot);
    for(const actor of actors.ordered())actors.release(actor);
    for(const effect of resources.effects.values())particles.retire(effect);
    await contexts.pop();resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam 7030/08 enters real password result blocks through the shared RECT00 and LIN owners',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [raw,maps,events,characters,models,layout,atlas]=await Promise.all(
   ['data/_scr/ha/e50_009_001.lin',...['maps','event','character','pchr'].map(name=>`data/_dat/${name}64.bnd`),NATIVE_PASSWORD_LAYOUT,nativePasswordTexture(3)].map(read));
  const tables=new NativeSceneTables(maps,events,characters,models);
  const decoded=decodeBtx(atlas);
  for(const prepared of [false,true]){
   const file=prepared?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw),{b,g,h,contexts}=fixture(1,0x100000);
   await contexts.pop();h.commit([50,9,1],file);contexts.attachCurrent(file);
   const all=decodeLinInstructions(file),command=decodeLinInstructionAt(file,1364);
   const {jump,label}=readLinArgumentBlock(file,command);
   const marker=(value:number)=>all.find(row=>row.offset>jump.offset&&row.offset<label.offset&&row.opcode===0x7038&&row.operands[0]===value)!;
   const answerRow=decodeLinInstructionAt(file,marker(1).nextOffset),answer=file.texts[answerRow.operands[0]*256+answerRow.operands[1]]?.trimEnd();
   assert.ok(answer);
   const wrong=String((Number(answer[0])+1)%10)+answer.slice(1);
   const {pool,resources}=createNativePlayerFixture(),player=pool.allocate(1,1)!;
   const startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   startup.word(0x7b92d0,32);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},async path=>{
    const bytes=await read(path);return prepared?prepareEventArtifact(bytes):bytes;
   },{create:()=>null,tag:()=>{}},null);
   const cues:number[]=[],prompts:number[]=[];
   commands.bindRectConfirm((heading,prompt,blocked)=>nativeRectConfirm(player,heading,startup,prompt,blocked,id=>prompts.push(id)));
   let capture=false,locked=false,frozen=false,hud=true,pad=false,stopped=0,releases=0;
   let edges={keys:[] as string[],confirm:false,cancel:false,up:false,down:false,left:false,right:false};
   const neutral={...edges};
   const ui=new NativeUiResources<string>({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:read,
    texture:async()=>assert.fail('Unexpected PAK texture'),releaseTexture:()=>{releases++;},occupied:()=>false});
   const panel=new NativePasswordPanel(ui,3,{read:async path=>{assert.equal(path,NATIVE_PASSWORD_LAYOUT);return layout;},
    texture:async path=>{assert.equal(path,nativePasswordTexture(3));return {width:decoded.width,height:decoded.height,resource:path};},
    current:m=>contexts.execution?.machine===m,lock:()=>{locked=true;return ()=>{locked=false;};},hud:visible=>{hud=visible;},
    freeze:()=>{frozen=true;return ()=>{frozen=false;};},capture:value=>{capture=value;},
    input:()=>{const sample=edges;edges={...neutral};return sample;},keypad:()=>pad,cue:id=>cues.push(id),stopOneShot:()=>{stopped++;}});
   commands.bindPasswordPanel(panel);
   try{
    await commands.event(667);
    const trigger=contexts.callbacks.find(row=>row.group===5&&row.id===2);
    assert.ok(trigger);
    b.world.flags=0;
    const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:commands},h,async()=>raw),vm=session.machine;
    assert.deepEqual(commands.execute(command,vm),{yield:false,nextOffset:label.nextOffset});
    vm.enterBorrowed(all.findLast(row=>row.opcode===0x7025)!.offset);
    assert.equal(vm.step().kind,'boundary');
    contexts.installCallbacks([trigger]);contexts.callWorldCallback(trigger);
    vm.enterBorrowed(command.offset); // The earlier puzzle/world prerequisites are supplied by this fixture.
    player.stateId=1;player.model!.heading=(trigger.action+180)*Math.PI/180;
    player.workView.setUint32(100,0x100,true);
    assert.deepEqual(commands.execute(command,vm),{yield:false,nextOffset:label.nextOffset});
    assert.deepEqual(prompts,[1]);
    const start=async()=>{
     if(vm.pc!==command.offset)vm.enterBorrowed(command.offset);
     startup.word(0x80352e,32);
     assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,label.nextOffset);
     assert.ok(frozen&&locked&&!hud);assert.equal(capture,false);
     await panel.settled();panel.advance(32);
     assert.ok(frozen&&capture&&!hud&&!locked);
     assert.equal(panel.work()[0]?.bucket,4107);
     assert.equal(panel.work()[0]?.texture?.resource,nativePasswordTexture(3));
    };
    await start();
    if(prepared){
     pad=true;edges={...neutral,up:true,right:true};panel.advance(32);
     assert.ok(panel.work().some(quad=>quad.texture===null));
     pad=false;edges={...neutral,keys:[...wrong,'Enter']};panel.advance(32);
     assert.ok(locked&&frozen);assert.equal(stopped,1);assert.equal(cues.at(-1),0);
     assert.equal(panel.work().length,6);assert.equal(vm.pc,label.nextOffset);
     const parentDepth=h.depth;
     edges={...neutral,keys:['Enter']};panel.advance(32);
     assert.equal(vm.pc,marker(2).nextOffset);assert.equal(h.depth,parentDepth-1);
     assert.equal(vm.step().kind,'continue'); // The real branch starts with a LIN flag comparison.
    }else{
     edges={...neutral,keys:['Escape']};panel.advance(32);
     assert.equal(vm.pc,label.nextOffset);assert.equal(ui.textures.size,0);
     await start();
     edges={...neutral,keys:[answer[0],'Backspace',...answer,'Enter']};panel.advance(32);
     assert.equal(vm.pc,answerRow.nextOffset);
     assert.equal(decodeLinInstructionAt(file,vm.pc).opcode,0x7008);
    }
    assert.ok(hud&&!locked&&!capture&&!frozen);assert.equal(ui.textures.size,0);
    assert.equal(releases,prepared?1:2);

    vm.enterBorrowed(command.offset);player.workView.setUint32(100,0x100,true);
    startup.word(0x80352e,32);assert.equal(vm.step().kind,'yield');
    panel.clear();await panel.settled();
    assert.ok(hud&&!locked&&!capture&&!frozen);assert.equal(ui.textures.size,0);
   }finally{panel.clear();await panel.settled();ui.dispose();while(h.depth<8)await contexts.pop();pool.lifecycle.release(player);resources.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam RECT00 confirmation branches use the signed heading and the active borrowed callback',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,chars,models,effects]=await Promise.all(['maps','event','character','pchr','ptcl'].map(n=>read(`data/_dat/${n}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,chars,models);
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},
   read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const playerOwner={player:null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
  const pool=new NativeActorPool(resources,playerOwner,{worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
  try{
   await resources.model(1);
   const player=pool.allocate(1,1)!;
   const cases=[
    {name:'e43_001_000',event:648,group:1,id:2,pc:1586,heading:-90,prompt:3,taken:1600,skipped:1638},
    {name:'e51_000_001',event:698,group:2,id:2,pc:1218,heading:0,prompt:7,taken:1232,skipped:1247},
    {name:'e57_000_002',event:754,group:30,id:1,pc:2262,heading:-180,prompt:8,taken:2276,skipped:2296},
    {name:'e50_009_001',event:667,group:5,id:2,pc:1734,heading:-90,prompt:1,taken:1748,skipped:1773},
   ];
   for(const entry of cases){
    const raw=await read(`data/_scr/ha/${entry.name}.lin`);
    for(const prepared of [false,true]){
     const file=prepared?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw),{b,g,h,contexts}=fixture(1,0x100000);
     await contexts.pop();h.commit(entry.name.slice(1).split('_').map(Number) as [number,number,number],file);contexts.attachCurrent(file);
     const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),prompts:number[]=[];
     globals.word(0x7b92d0,32);globals.word(0x7b92f8,64);
     const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
      async path=>{const source=await read(path);return prepared?prepareEventArtifact(source):source;},{create:()=>null,tag:()=>{}},null);
     commands.bindRectConfirm((heading,prompt,blocked)=>nativeRectConfirm(player,heading,globals,prompt,blocked,id=>prompts.push(id)));
     try{
      await commands.event(entry.event);
      const trigger=contexts.callbacks.find(t=>t.group===entry.group&&t.id===entry.id);
      assert.ok(trigger,entry.name);assert.equal(trigger.action,entry.heading);
      b.world.flags=0;
      const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:commands},h,async()=>raw),vm=session.machine;
      const terminal=decodeLinInstructions(file).findLast(c=>c.opcode===0x7025)!;
      const command=decodeLinInstructionAt(file,entry.pc),skipped={yield:false,nextOffset:entry.skipped};
      globals.word(0x80352e,32);
      assert.deepEqual(commands.execute(command,vm),skipped); // No active RECT00 context.
      vm.enterBorrowed(terminal.offset);
      assert.equal(vm.step().kind,'boundary');
      contexts.installCallbacks([trigger]);contexts.callWorldCallback(trigger);
      assert.equal(contexts.worldCallback,trigger);
      player.stateId=1;player.model!.heading=entry.heading*Math.PI/180;
      player.workView.setUint32(100,0x3100,true);
      assert.deepEqual(commands.execute(command,vm),skipped);assert.equal(player.workView.getUint32(100,true),0x3100);
      player.model!.heading=(entry.heading+180)*Math.PI/180;
      if(entry.prompt===3){
       globals.byte(0x76709c,1);assert.deepEqual(commands.execute(command,vm),skipped);assert.deepEqual(prompts,[]);
       globals.byte(0x76709c,0);
      }
      globals.word(0x80352e,0);globals.word(0x80352c,64);
      assert.deepEqual(commands.execute(command,vm),skipped);assert.equal(prompts.length,0);
      globals.word(0x80352c,0);
      assert.deepEqual(commands.execute(command,vm),skipped);assert.deepEqual(prompts,[entry.prompt]);
      assert.equal(player.workView.getUint32(100,true),0x100);
      globals.word(0x80352e,32);
      if(vm.pc!==command.offset)vm.enterBorrowed(command.offset); // Sample the actual selector after its earlier prerequisites.
      assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,entry.taken);
      assert.deepEqual(prompts,[entry.prompt]);
     }finally{while(h.depth<8)await contexts.pop();}
    }
   }
  }finally{for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);resources.dispose();}
 }finally{await reader.close();}
});

test('Steam RECT00 traversal drives actual player motions, camera and LIN acknowledgements',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,chars,models,effects,params]=await Promise.all(['maps','event','character','pchr','ptcl','params'].map(n=>read(`data/_dat/${n}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,chars,models),partyLin=decodeLin(await read('data/_scr/ha/e50_010_001.lin'));
  const cases:{name:string;occurrence:number;placement:number;event:number;map:number;group:number;id:number;heading?:number;state:number;clip:number;door?:number}[]=[
   {name:'e52_004_001',occurrence:4477,placement:4585,event:728,map:21,group:104,id:1,heading:0,state:5,clip:40},
   {name:'e52_004_001',occurrence:4535,placement:4585,event:728,map:21,group:104,id:2,heading:-180,state:6,clip:43},
   {name:'e67_000_003',occurrence:518,placement:557,event:904,map:51,group:2,id:1,heading:-90,state:7,clip:41},
   {name:'e57_011_002',occurrence:305,placement:344,event:782,map:16,group:2,id:1,heading:90,state:8,clip:44},
   {name:'e44_000_000',occurrence:480,placement:514,event:651,map:103,group:1,id:1,state:3,clip:46,door:0},
   {name:'e43_000_000',occurrence:746,placement:834,event:645,map:105,group:1,id:2,state:3,clip:47,door:1},
   {name:'e80_002_005',occurrence:561,placement:818,event:1110,map:166,group:1,id:2,state:3,clip:47,door:2},
   {name:'e63_001_002',occurrence:228,placement:281,event:852,map:174,group:2,id:1,state:3,clip:56,door:3},
   {name:'e51_000_001',occurrence:1598,placement:0,event:698,map:34,group:10,id:1,state:9,clip:55},
   {name:'e51_000_001',occurrence:1622,placement:0,event:698,map:34,group:10,id:2,state:10,clip:36},
  ];
  for(const prepared of [false,true])for(const entry of cases){
   const raw=await read(`data/_scr/ha/${entry.name}.lin`),file=prepared?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw);
   const map=new NativeMapCollision(await read('data/_map/'+tables.map(entry.map).file),1000),{b,g,h,contexts}=fixture(1,0x100000);
   await contexts.pop();h.commit(entry.name.slice(1).split('_').map(Number) as [number,number,number],file);contexts.attachCurrent(file);
   const workFlags={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const resources=new NativeCharacterResources(models,effects,workFlags,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const stop=()=>assert.fail('Unexpected player creation callback');
   const playerOwner={player:null as NativePoolActor|null,chasers:[null,null] as [NativePoolActor|null,NativePoolActor|null],attachments:Array(80).fill(null),
    attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
   const pool=new NativeActorPool(resources,playerOwner,{worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map([[2,a=>chasers.exit(a as NativePoolActor)]]),releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
   const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0),prepare=new NativeCharacterPreloader(chars,resources,workFlags);
   const factory=new NativePlayerCreation(chars,pool,placement,{...workFlags,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
    preload:id=>prepare.prepare(id),enterState1:stop,motionBanks:stop,camera:stop,update:stop});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{const source=await read(path);return prepared?prepareEventArtifact(source):source;},{create:()=>null,tag:()=>{}},null);
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:a=>actors.release(a),motion:stop});
   const motion=new NativeModelMotion(),pose=new NativeModelPose(pool),sounds:number[]=[],prompts:number[]=[];
   const input=new NativeCameraInput(globals,()=>0,{frame:0,sampledFrame:0,x:1,y:1,width:2,height:2,sensitivity:5,captured:false},null);
   const camera=new NativePlayerCamera(globals,playerOwner,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>2,input);
   camera.bindTraversalTuning(params);
   const chasers=new NativePlayerChasers(factory,b.game,chars,params,placement,{globals,motion,random:NativeRandom.seeded(4),collision:()=>map,cue:id=>sounds.push(id)});
   let releaseCutIn:(source:Uint8Array)=>void;
   const loadCutIn=new Promise<Uint8Array>(resolve=>{releaseCutIn=resolve;});
   let interrupts=0,uploads=0,releases=0;
   const ui=new NativeUiResources<number>({worldFlags:()=>b.world.flags,resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),
    load:path=>{assert.equal(path,'data/_flash/ha/pzl_clr.pak');return loadCutIn;},
    texture:async bytes=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++uploads};},
    releaseTexture:()=>{releases++;},occupied:()=>false});
   const flash=new NativeLinFlash(ui,globals,params,async path=>paths.has(path),{
    interruptWorldCamera:()=>{interrupts++;},pauseOneShot:stop,playCue:id=>sounds.push(id)
   });
   const update=new NativePlayerUpdate(globals,b.game,params,NativeRandom.seeded(0),undefined,{actors,motion,collision:()=>map,
    updateWeaponCounter:()=>{},playWeaponSelectionCue:id=>sounds.push(id),playFootstep:id=>sounds.push(id),playFallCue:id=>sounds.push(id),
    interactionPrompt:id=>prompts.push(id),traversal:{placement,moveChasers:(active,door)=>chasers.moveForTraversal(active,door),
     crossingChasers:{pause:()=>chasers.pauseForCrossing(),follow:(position,heading)=>chasers.followCrossing(position,heading),finish:over=>chasers.finishCrossing(over)},
     restoreCamera:(actor,heading)=>camera.restoreTraversal(actor,heading),chaserDoor:(target,heading)=>chasers.enterDoor(target,heading),doorCutIn:{prepare:()=>flash.prepareDoorCutIn(),pending:()=>flash.doorCutInPending}}});
   update.bindPose(pose);
   commands.bindRectTraversal((selector,heading,variant,target)=>update.offerRectTraversal(selector,heading,variant,target));
   commands.bindRectCrossing((heading,variant)=>update.offerRectCrossing(heading,variant));
   try{
    await commands.event(entry.event);await prepare.prepare(1);
    const crossing=entry.state===9||entry.state===10;
    if(!crossing){
     const spawn=decodeLinInstructionAt(file,entry.placement);
     assert.equal(spawn.opcode,0x701d);
     await commands.prepassHandlers.get(spawn.opcode)!(spawn);
     b.world.flags=0;commands.execute(spawn);await commands.settled();commands.execute(spawn);
    }else b.world.flags=0;
    const command=decodeLinInstructionAt(file,entry.occurrence),block=readLinArgumentBlock(file,command);
    const params=new DataView(command.operands.buffer,command.operands.byteOffset,command.operands.length),
     objectGroup=params.getUint16(2),objectId=params.getUint16(4);
    const resource=contexts.events.find(e=>e.id===entry.event)!.resource as NativeEventDataResource;
    const task=resource.runtime.tasks.find(t=>t.type===38&&t.group===objectGroup);
    const target=task?.actors?.[task.records.findIndex(r=>(r[10]|r[11]<<8)===objectId)] as NativePoolActor|undefined;
    if(!crossing)assert.ok(target?.model,entry.name);
    const player=factory.createResidentCharacter(1)!;playerOwner.player=player;
    b.game.nativeBoot.playerModelId=1;b.game.work[22]=2;
    player.workView.setInt16(120,130,true);player.workView.setInt32(248,-1,true);
    bindNativePlayerMotionBanks(pool,player,chars,1);
    const trigger=contexts.callbacks.find(t=>t.group===entry.group&&t.id===entry.id);
    assert.ok(trigger,entry.name);
    if(entry.heading!==undefined)assert.equal(trigger.action,entry.heading);
    const [x,y,z]=target?.model?.position??[(trigger.minimum[0]+trigger.maximum[0])/2,(trigger.minimum[1]+trigger.maximum[1])/2,trigger.centerZ];
    const heading=(trigger.action+180)*Math.PI/180;
    placement.place(player,[x+(crossing?0:3),y,z],0);placement.heading(player,heading);
    globals.cameraActor=player;
    globals.cameraBody=pool.allocateBody()!;
    globals.word(0x7b92d0,32);globals.byte(0x7eaac4,1);globals.word(0x7b9364,1);globals.float(0x802ca4,1);
    globals.float(0x7ebbd4,4);globals.float(0x7ebbec,1);globals.float(0x2e44f8,1);
    const clock=()=>({integerDelta:32,floatingDelta:32,normalizedDelta:1});
    if(crossing){b.game.chaserSlots[0]=4;await prepare.prepare(4);await chasers.create();}
    if(entry.door===3){
     const party=new LinMachine(partyLin,{work:b.game.work,flags:b.game.flags,chaserSlots:b.game.chaserSlots,stateOwnership:'shared'});
     party.enterBorrowed(330);
     assert.equal(party.step().kind,'continue');
     assert.deepEqual([...b.game.chaserSlots],[4,0]);
     await prepare.prepare(b.game.chaserSlots[0]);
     const source=new NativeEventFile(await read('data/_evt/'+tables.event(853).file));
     const origin=source.placements().find(row=>row.type==='player'&&row.group===1&&row.id===1)!.position;
     placement.place(player,origin,2);
     await chasers.create();
     const follower=playerOwner.chasers[0]!;
     assert.equal(follower.stateId,2);assert.equal(follower.followTarget,player);
     const history=follower.followHistory!,body=follower.physics!,model=follower.model!;
     const start=[...body.position];
     const tick=clock();
     follower.update!(follower,tick);assert.equal(follower.u16(36),0);
     placement.place(player,[origin[0],origin[1]+4,origin[2]],2);
     follower.update!(follower,tick);assert.equal(follower.u16(36),2);
     assert.equal(follower.workView.getUint16(110,true),1);
     assert.deepEqual([...history.subarray(3,6)],[...player.model!.position]);
     follower.update!(follower,tick);assert.equal(model.channels[0]!.clip,5);
     assert.ok(Math.hypot(body.pendingMovement[0],body.pendingMovement[1])>0);
     const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
     solver.advance(body,[],tick);
     assert.ok(Math.hypot(body.position[0]-start[0],body.position[1]-start[1])>0,
      JSON.stringify({start,position:[...body.position],flags:body.flags,contact:body.contactFlags,polygon:body.polygon,groundHeight:body.groundHeight}));

     chasers.bindAimWorld(pose,()=>[player.physics!,body]);
     placement.place(player,origin,2);placement.heading(player,0);
     placement.place(follower,[origin[0]+.75,origin[1],origin[2]],2);
     globals.float(0x802cc4,origin[0]-1);globals.float(0x802cc8,origin[1]);globals.float(0x802ccc,origin[2]+3);
     globals.float(0x802cf4,1);globals.float(0x802cf8,0);globals.float(0x802cfc,0);
     globals.float(0x802ce0,-2);
     follower.workView.setUint32(112,12,true);
     follower.update!(follower,tick);
     assert.equal(follower.u16(36),3);assert.equal(model.channels[0]!.clip,17);
     assert.deepEqual(sounds,[825]);
     const frame=()=>{
      motion.update(model,tick);model.flags&=~0x1000;
      follower.update!(follower,tick);
     };
     const beforeAim=[...body.position],aimPhase=()=>follower.workView.getInt16(136,true);
     for(let i=0;i<240&&aimPhase()!==2;i++)frame();
     assert.equal(aimPhase(),2);assert.equal(model.channels[0]!.clip,18);
     assert.deepEqual([...body.position],beforeAim);
     globals.float(0x802ce0,0);
     frame();
     const offset=Math.cos(Math.PI/4)*(player.physics!.halfX+body.halfX)*1.5;
     assert.ok(Math.abs(body.position[0]-(origin[0]-offset))<.001);
     assert.ok(Math.abs(body.position[1]-(origin[1]-offset))<.001);
     assert.equal(body.flags&0x2000,0);assert.equal(player.physics!.flags&0x2000,0);
     assert.equal(follower.u16(36),3);assert.equal(aimPhase(),2);
     follower.workView.setUint32(112,8,true);
     frame();assert.equal(model.channels[0]!.clip,19);
     for(let i=0;i<240&&follower.u16(36)===3;i++)frame();
     assert.equal(follower.u16(36),0);
     sounds.length=0;
     placement.place(player,[x+3,y,z],0);
     placement.heading(player,heading);
    }
    const vm=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,host:commands},h,async()=>raw).machine;
    vm.enterBorrowed(decodeLinInstructions(file).findLast(c=>c.opcode===0x7025)!.offset);
    assert.equal(vm.step().kind,'boundary');
    contexts.installCallbacks([trigger]);contexts.callWorldCallback(trigger);
    const ask=()=>{
     const result=commands.execute(command,vm);
     assert.ok(result&&'nextOffset' in result);
     return result.nextOffset;
    };
    player.workView.setUint32(100,0x100,true);
    assert.equal(ask(),block.label.nextOffset);assert.deepEqual(prompts,[entry.state===3?3:entry.state%2?5:6]);
    globals.word(0x80352e,32);update.update(player,clock());globals.word(0x80352e,0);
    assert.equal(player.u16(36),entry.state);
    assert.equal(sounds[0],entry.state===3?undefined:2);
    if(crossing){
     const model=player.model!,body=player.physics!,chaser=playerOwner.chasers[0]!;
     const tick=()=>{
      const sample=clock();
      update.update(player,sample);motion.update(model,sample);model.flags&=~0x1000;
      chaser.update!(chaser,sample);motion.update(chaser.model!,sample);
      pose.evaluate(model,sample);camera.update(undefined,pose);
     };
     tick();
     assert.equal(player.stageFlags&0x40,0x40);
     assert.equal(ask(),block.label.nextOffset); // AFE40 always skips the 701B argument block.
     assert.equal(contexts.deferTraversalCallbacks(true,b.game.flags),true);
     assert.equal(model.channels[0]!.clip,7);
     assert.equal(chaser.workView.getUint32(112,true)&1,1);
     // Feed the contact word consumed by the Steam state handlers. This test
     // exercises the crossing on contact independently of approaching the wall.
     body.contactFlags=0;
     tick();assert.equal(player.workView.getInt16(112,true),1);
     body.contactFlags=4;
     tick();
     if(entry.state===9){tick();assert.equal(chaser.u16(36),4);assert.equal(chaser.model!.channels[0]!.clip,55);}
     assert.equal(model.channels[0]!.clip,entry.clip);
     assert.equal(globals.readDword(0x2e4504),entry.state===9?8:9);
     assert.ok(camera.state.output.every(Number.isFinite));
     for(let i=0;i<600&&player.u16(36)!==0;i++)tick();
     const channel=model.channels[0]!;
     assert.equal(player.u16(36),0,JSON.stringify({phase:player.workView.getInt16(112,true),clip:channel.clip,key:channel.keyIndex,remaining:channel.remainingTicks,flags:channel.flags}));
     assert.equal(channel.clip,1);
     assert.equal(player.stageFlags&0x41,0);assert.equal(body.flags&0x2080,0);
     assert.equal(chaser.u16(36),0);assert.equal(chaser.workView.getUint32(112,true)&1,0);
     assert.equal(globals.readDword(0x2e4504),1);
     assert.equal(contexts.deferTraversalCallbacks(false,b.game.flags),false);
     // Installed scripts pass flag 0. Exercise the independently verified
     // nonzero A6A90 route and its one-shot platform side effect as well.
     contexts.setTraversalCompletionFlag(2037);
     assert.equal(contexts.deferTraversalCallbacks(true,b.game.flags),true);
     assert.equal(b.game.flags[2037>>>5]&(1<<(2037&31)),0);
     assert.equal(contexts.deferTraversalCallbacks(false,b.game.flags),false);
     assert.ok(b.game.flags[2037>>>5]&(1<<(2037&31)));
     assert.ok(g.platform787024.flags&0x200000);
     g.platform787024.flags=0;
     contexts.deferTraversalCallbacks(false,b.game.flags);
     assert.equal(g.platform787024.flags,0);
     continue;
    }
    if(entry.state===3){
     assert.ok(target?.model);
     assert.equal(params.getUint16(6),entry.door);
     const body=player.physics!;body.ignoreMask|=0x8000000;globals.cameraBody.ignoreMask|=0x8000000;
     const cutIn=entry.door===0&&prepared;
     if(cutIn){
      b.game.flags[475>>>5]|=1<<(475&31);
      const position=[...player.model!.position];
      for(let i=0;i<3;i++){
       update.update(player,clock());
       assert.equal(player.workView.getInt16(112,true),1);
       assert.equal(ask(),block.label.nextOffset);
       assert.deepEqual(update.doorTransitionWork(),[]);
       assert.deepEqual([...player.model!.position],position);
      }
      assert.equal(interrupts,1);assert.equal(flash.doorCutInPending,true);
      releaseCutIn!(await read('data/_flash/ha/pzl_clr.pak'));
      for(let i=0;i<10&&flash.doorCutInPending;i++){await new Promise<void>(resolve=>setImmediate(resolve));flash.advance();}
      assert.equal(flash.doorCutInPending,false);assert.ok(uploads>0);
     }
     update.update(player,clock());
     const follower=playerOwner.chasers[0];
     if(follower){
      assert.equal(follower.u16(36),5);
      follower.update!(follower,clock());
      assert.equal(follower.workView.getInt16(136,true),2);
      assert.equal(follower.model!.channels[0]!.clip,56);
      assert.ok(follower.model!.flags&0x40);
      assert.equal(follower.model!.heading,player.model!.heading);
      assert.ok(Math.hypot(follower.model!.position[0]-x,follower.model!.position[1]-y)<.001);
     }
     assert.deepEqual(update.doorTransitionWork(),[]);
     if(cutIn){
      b.game.flags[476>>>5]|=1<<(476&31);
      update.update(player,clock());
      b.game.flags[476>>>5]&=~(1<<(476&31));
      assert.deepEqual(update.doorTransitionWork().map(work=>[work.bucket,work.color]),[[4105,[0,0,0,1]]]);
      globals.dword(0x802c90,1);
      assert.deepEqual(update.doorTransitionWork(),[]);
     }
     assert.equal(body.ignoreMask&0x8000000,0);assert.equal(globals.cameraBody.ignoreMask&0x8000000,0);
     assert.equal(player.model!.channels[0]!.clip,entry.clip);
     assert.equal(ask(),block.label.nextOffset);
     camera.update(undefined,pose);assert.equal(globals.readDword(0x2e4504),5);
     const facing=target.model.heading-trigger.action*Math.PI/180;
     const doorClip=entry.door===3?5:entry.door===0&&Math.cos(facing)<=0?3:1;
     if(motion.findClip(target.model,doorClip)){
      assert.equal(target.model.channels[0]!.clip,doorClip,entry.name);
      assert.ok(target.model.channels[0]!.flags&0x20,entry.name);
     }
     assert.equal(globals.readDword(0x7ebba0)&0x8000000,0x8000000);
     let observed=false;
     for(let i=0;i<600;i++){
      const frame=clock();motion.update(player.model!,frame);pose.evaluate(player.model!,frame);
      if(follower){motion.update(follower.model!,frame);follower.update!(follower,frame);}
      const channel=player.model!.channels[0]!,marker=!!(channel.flags&4&&channel.commands&0x1000000);
      update.update(player,frame);
      assert.equal(ask(),marker?block.jump.nextOffset:block.label.nextOffset);
      if(marker){observed=true;break;}
     }
     assert.ok(observed,entry.name);
     assert.equal(player.u16(36),3);
     if(follower){
      const model=follower.model!,channel=model.channels[0]!;
      for(let i=0;i<600&&!(channel.flags&1)&&channel.remainingTicks!==32767;i++){
       const frame=clock();motion.update(model,frame);follower.update!(follower,frame);
      }
      assert.deepEqual(sounds.filter(cue=>cue===824||cue===816),[824,816]);
     }
     if(cutIn){flash.clear();assert.equal(ui.textures.size,0);assert.equal(releases,uploads);}
     continue;
    }
    update.update(player,clock());
    assert.ok(player.physics!.flags&0x80);
    assert.ok(Math.abs(Math.hypot(player.model!.position[0]-x,player.model!.position[1]-y)-.6)<.001);
    assert.equal(ask(),entry.state<7?block.jump.nextOffset:block.label.nextOffset);
    if(entry.state>=7){
     assert.equal(globals.readDword(0x2e4504),6);
     pose.evaluate(player.model!,clock());camera.update(undefined,pose);
    }
    const sample=clock();update.update(player,sample);motion.update(player.model!,sample);pose.evaluate(player.model!,sample);
    assert.equal(player.model!.channels[0]!.clip,entry.clip);
    camera.update(undefined,pose);
    assert.equal(globals.readDword(0x2e4504),entry.state===5?6:entry.state===6?7:0);
    for(let i=0;i<240&&(entry.state<7?player.u16(36)===entry.state:!(player.workView.getUint32(100,true)&0x400));i++){
     const frame=clock();update.update(player,frame);motion.update(player.model!,frame);pose.evaluate(player.model!,frame);camera.update(undefined,pose);
    }
    if(entry.state<7){assert.equal(player.u16(36),0);assert.equal(player.physics!.flags&0x2080,0);assert.equal(globals.readDword(0x2e4504),1);}
    else{assert.equal(player.u16(36),entry.state);assert.equal(ask(),block.jump.nextOffset);}
   }finally{
    flash.clear();ui.dispose();
    while(h.depth<8)await contexts.pop();
    if(playerOwner.player){update.releaseRectTraversal(playerOwner.player);factory.releaseAttachments(playerOwner.player);playerOwner.player=null;}
    const follower=playerOwner.chasers[0];
    if(follower){actors.clearPlayers();assert.equal(follower.followHistory,null);assert.equal(follower.serial,0);}
    if(globals.cameraBody)pool.releaseBody(globals.cameraBody);
    for(const actor of actors.ordered())actors.release(actor);
    resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam 704A gates EVENT881 motion, sound and collision on facing, confirm and the saved flag',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,chars,models,effects,lin]=await Promise.all([
   ...['maps','event','character','pchr','ptcl'].map(n=>`data/_dat/${n}64.bnd`),'data/_scr/ha/e65_005_003.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,chars,models),map=new NativeMapCollision(await read('data/_map/'+tables.map(133).file),1000);
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  for(const prepared of [false,true]){
   const {b,g,contexts}=fixture(1,0x100000),cues:number[]=[];
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
    read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player state exit')});
   const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{const source=await read(path);return prepared?prepareEventArtifact(source):source;},{create:()=>null,tag:()=>{}},null);
   const flagged=(id:number)=>!!(b.game.flags[id>>>5]&(1<<(id&31))),writeFlag=(id:number)=>writeNativeScriptFlag(b.game.flags,id,1,g);
   let prompts=0;
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:a=>actors.release(a),motion:()=>assert.fail('Unexpected motion request')});
   commands.bindFlaggedPlacement((actor,flag)=>bindNativeFlaggedObject(actor,flag,{actors,globals,flagged,writeFlag,play:id=>cues.push(id),prompt:()=>prompts++}));
   try{
    await commands.event(881);
    const file=prepared?readPreparedLin(prepareLinArtifact(lin)):decodeLin(lin);
    const sites=[539,545].map(pc=>decodeLinInstructionAt(file,pc));
    for(const site of sites)await commands.prepassHandlers.get(site.opcode)!(site);
    await resources.model(1);
    b.world.flags=0;
    for(const site of sites){commands.execute(site);await commands.settled();assert.deepEqual(commands.execute(site),{yield:false});}
    const [object,restored]=pool.actors.filter(a=>actors.owns(a)&&a.id===489);
    const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
    vm.enterBorrowed(588);writeFlag(641);
    for(const offset of [588,596]){assert.equal(vm.pc,offset);assert.equal(vm.step().kind,'continue');}
    const motion=new NativeModelMotion(),update=(actor:NativePoolActor)=>{actor.model!.flags&=~0x1000;motion.update(actor.model!,clock);};
    const channel=object.model!.channels[0]!;
    update(restored);assert.equal(restored.model!.channels[0]!.clip,2);assert.equal(restored.update,null);assert.ok(restored.physics!.flags&0x10);
    assert.ok(object.physics!.flags&0x10);assert.equal(channel.clip,0);
    const player=pool.allocate(1,1)!;actors.players.player=player;
    const [x,y,z]=object.model!.position,heading=object.model!.heading;
    globals.word(0x7b92d0,32);
    player.workView.setUint32(100,0x100,true);
    const front:WorldPoint=[x+Math.cos(heading)*2,y+Math.sin(heading)*2,z];
    placement.place(player,front,0);placement.heading(player,heading);
    object.update!(object,clock);assert.equal(prompts,0);assert.equal(flagged(640),false);
    placement.heading(player,heading+Math.PI);
    object.update!(object,clock);assert.equal(prompts,1);assert.equal(flagged(640),false);
    globals.word(0x80352e,32);
    object.update!(object,clock);assert.equal(flagged(640),true);assert.deepEqual(cues,[662]);
    update(object);assert.equal(channel.clip,1);
    for(let frame=0;frame<240&&object.update;frame++){object.update(object,clock);update(object);}
    assert.equal(object.update,null);assert.equal(channel.clip,2);assert.equal(object.physics!.flags&0x10,0);
    assert.deepEqual(cues,[662]);
   }finally{actors.players.player=null;for(const actor of actors.ordered())actors.release(actor);await contexts.pop();resources.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam 03DEA0 scales authored class18 enemies using the shared difficulty before controller initialization',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,chars,models,effects,tuning]=await Promise.all(
   ['maps','event','character','pchr','ptcl','enemy'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,chars,models);
  let map=new NativeMapCollision(await read('data/_map/'+tables.map(147).file),1000);
  const event=await read('data/_evt/'+tables.event(1042).file),paths=new Set(reader.index.assets.map(a=>a.path));
  const {b,g,contexts}=fixture(1,0,{});
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const owners={player:null as NativePoolActor|null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),
   attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
  const unexpected=()=>assert.fail('Unexpected player dependency');
  const pool=new NativeActorPool(resources,owners,{worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),
   releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(chars,resources,state);
  const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
   preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const enemyBindings={placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true};
  const enemies=new NativePlacedEnemies(factory,{...enemyBindings,surfaceGlobals:globals});
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   read,{create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
  b.world.flags=0x100000;
  await commands.event(1042);
  await preloader.prepare(128);
  b.world.flags=0;
  const startingActors=Array.from(pool.lifecycle.ordered()).length;
  const pose=new NativeModelPose(pool),motion=new NativeModelMotion();
  for(const [difficulty,expected] of [[0,[800,800,500,500]],[1,[1600,1600,1000,1000]]] as const){
   globals.byte(0x7eaac4,difficulty);
   await commands.characters(1042,4,1);
   const actor=owners.controllers[0]!.actor as NativePoolActor;
   assert.equal(actor.characterId,128);
   assert.equal(actor.flags&8,0);
   assert.equal(actor.flags&0x10000,0x10000);
   assert.deepEqual([80,82,84,86].map(at=>actor.workView.getInt16(at,true)),expected);
   assert.equal(owners.controllerCount,1);
   for(let tick=0;tick<3;tick++)enemies.updateControllers(0,{integerDelta:32,floatingDelta:32,normalizedDelta:1},pose,motion);
   assert.equal(actor.physics!.flags&0x40,0x40);
   assert.equal(actor.workView.getInt16(190,true),61);
   assert.deepEqual([80,82,84,86].map(at=>actor.workView.getInt16(at,true)),expected);
   assert.ok(actor.eventPlacement);
   enemies.discard(actor);
   assert.equal(owners.controllerCount,0);
   assert.equal(Array.from(pool.lifecycle.ordered()).length,startingActors);
   if(difficulty===0){
    const unbound=new NativePlacedEnemies(factory,enemyBindings);
    const placement=new NativeEventFile(event).placements().find(row=>row.type==='character'&&row.group===4&&row.id===1)!;
    await assert.rejects(unbound.create(placement.data,placement.chunk),/Native099F60 enemy difficulty owner unavailable/);
    assert.equal(owners.controllerCount,0);
    assert.equal(Array.from(pool.lifecycle.ordered()).length,startingActors);
   }
  }
  for(const [mapId,eventId,group,characterId,clip] of [[42,740,8,114,150],[126,959,5,146,0]]){
   map=new NativeMapCollision(await read('data/_map/'+tables.map(mapId).file),1000);
   b.world.flags=0x100000;
   await commands.event(eventId);
   await preloader.prepare(characterId);
   b.world.flags=0;
   await commands.characters(eventId,group,1);
   const controller=owners.controllers[0]!,resident=controller.actor as NativePoolActor;
   assert.equal(resident.characterId,characterId);
   const keepFlags=resident.flags;
   // These placements have the NPC exclusion bit. Exercise 040250's
   // enabled-controller gate independently of the authored actor mask.
   resident.flags&=~0x810;
   enemies.publishScriptCounts(b.game.work);
   assert.equal(b.game.work[12],1);
   resident.flags=keepFlags;
   let sawMotion=false;
   for(let tick=0;tick<2048&&resident.workView.getInt16(190,true)!==61;tick++){
    const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
    enemies.updateControllers(0,clock,pose,motion);
    resident.model!.flags&=~0x1000;
    motion.update(resident.model!,clock);
    sawMotion||=resident.workView.getInt16(190,true)===64&&resident.model!.channels[0]!.clip===clip;
   }
   assert.equal(sawMotion,true);
   assert.equal(resident.workView.getInt16(190,true),61);
   assert.equal(controller.cameraEnabled,false);
   resident.flags&=~0x810;
   enemies.publishScriptCounts(b.game.work);
   assert.equal(b.game.work[12],0);
   resident.flags=keepFlags;
   for(let tick=0;tick<4;tick++){
    enemies.updateControllers(0,{integerDelta:32,floatingDelta:32,normalizedDelta:1},pose,motion);
    assert.equal(resident.workView.getInt16(190,true),61);
   }
   enemies.discard(resident);
   assert.equal(owners.controllerCount,0);
   assert.equal(Array.from(pool.lifecycle.ordered()).length,startingActors);
   if(eventId===740){
    // In the installed sequence, type 16/0 clears the queue before type 34.
    // Requeue that same record alone to exercise its direct channel write.
    const slot=contexts.events.find(item=>item.id===eventId)!.resource as NativeEventDataResource;
    const placed=slot.placements.find(row=>row.type==='character'&&row.group===group&&row.id===1)!;
    const row=placed.data.slice(),fields=new DataView(row.buffer,row.byteOffset,row.byteLength);
    assert.equal(fields.getInt16(2618,true),34);
    row.copyWithin(2602,2618,2626);
    row.fill(0,2610,3114);
    const direct=await enemies.create(row,placed.chunk) as NativePoolActor;
    const channel=direct.model!.channels[0]!;
    channel.clip=150;channel.previousClip=150;
    enemies.updateControllers(0,{integerDelta:32,floatingDelta:32,normalizedDelta:1},pose,motion);
    assert.equal(channel.clip,0);
    assert.equal(channel.previousClip,-1);
    assert.equal(direct.workView.getInt16(190,true),0);
    enemies.discard(direct);
   }
   await contexts.releaseEvent(eventId);
  }
  await contexts.pop();
  resources.dispose();
 }finally{await reader.close();}
});

test('Steam 7040 targets the actual EVENT912 rescue actor and updates its attached health model',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [maps,events,chars,models,effects,tuning,lin,escortLin,npcLin,npc77Lin,retireLin,choice,aiChar,action]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','enemy'].map(name=>read(`data/_dat/${name}64.bnd`)),
   read('data/_scr/ha/e68_002_003.lin'),
   read('data/_scr/ha/e71_000_004.lin'),
   read('data/_scr/ha/e61_000_002.lin'),
   read('data/_scr/ha/e57_004_002.lin'),
   read('data/_scr/ha/e52_000_001.lin'),
   ...['Choice','Char','Action'].map(name=>read(`data/_dat/AIData${name}Tbl64.bnd`)),
  ]);
  const tables=new NativeSceneTables(maps,events,chars,models);
  const [rescueMap,escortMap,npcMap,npc77Map,retireMap]=await Promise.all([84,138,71,9,17].map(async id=>new NativeMapCollision(await read('data/_map/'+tables.map(id).file),1000)));
  const paths=new Set(reader.index.assets.map(a=>a.path));
  for(const prepared of [false,true]){
   let map=rescueMap;
   const {b,g,contexts}=fixture(1,0,{},async name=>{
    assert.equal(name,'e52_000_001.lin');
    return prepared?readPreparedLin(prepareLinArtifact(retireLin)):retireLin;
   });
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const owners={player:null as NativePoolActor|null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),
    attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
   const unexpected=()=>assert.fail('Unexpected player dependency');
   const pool=new NativeActorPool(resources,owners,{worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),
    releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(chars,resources,state);
   const factory=new NativePlayerCreation(chars,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
    preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const selection=new NativeAiSelection(choice,aiChar,action),samples:number[][]=[],random=NativeRandom.seeded(19);
   // Keep the selected actions controlled for this target-priority check.
   // The mode/distance queried by the live controller are measured below.
   let swing=false,useRescueAiTable=false;
   const originalSelect=selection.select.bind(selection),rescueAiActions:Array<[number,number]>=[];
   selection.select=(input,emit)=>{
    samples.push([input.targetMode,input.distanceSquared]);
    if(useRescueAiTable&&input.characterId===93)return originalSelect(input,action=>{
     rescueAiActions.push([action.id,action.argument]);emit?.(action);
    });
    if(swing&&input.targetMode===4){swing=false;emit?.({id:15,argument:0,stage:'choice'});}
    return null;
   };
   const surfaceGlobals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   surfaceGlobals.float(0x802cdc,.75);surfaceGlobals.float(0x802ce0,.25);
   const voices:number[]=[],impacts:WorldPoint[]=[];
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true,surfaceGlobals,
    rescueImpact:position=>impacts.push([...position]),
    impact:position=>impacts.push([...position]),
    playRescueVoice:id=>{voices.push(id);return {done:Promise.resolve(),stop:()=>{}};},
    playAttackCue:()=>{},loadAi:async()=>({selection,random,difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false})});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{const raw=await read(path);return prepared?prepareEventArtifact(raw):raw;},
    {create:(record,chunk,current)=>enemies.create(record,chunk,current),tag:tagNativePlacedActor},null);
   const assignments:[NativeWorldActor,NativeWorldActor|null][]=[];
   commands.bindEnemyScriptTarget((source,target)=>{assignments.push([source,target]);enemies.assignScriptTarget(source,target);});
   commands.bindEnemyScriptSection((actor,record,section)=>enemies.selectScriptSection(actor,record,section));
   commands.bindNpcDefeated(id=>enemies.scriptNpcDefeated(id));
   try{
    b.world.flags=0x100000;
    await commands.event(912);
    await Promise.all([preloader.prepare(1),preloader.prepare(6),preloader.prepare(42),preloader.prepare(96)]);
    b.world.flags=0;
    await commands.characters(912,20,1);
    const source=owners.controllers[0]!.actor as NativePoolActor;
    const file=prepared?readPreparedLin(prepareLinArtifact(lin)):decodeLin(lin);
    const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
    vm.enterBorrowed(741);
    assert.deepEqual(vm.step(),{kind:'continue',offset:741,opcode:0x7040});
    assert.equal(vm.pc,749);
    assert.deepEqual(assignments,[[source,null]]);
    await commands.characters(912,2,1);
    const other=owners.controllers[1]!.actor as NativePoolActor;
    assert.equal(other.characterId,96);
    assert.equal(other.flags&0x800,0x800);
    vm.enterBorrowed(741);
    assert.equal(vm.step().kind,'continue');
    assert.deepEqual(assignments[1],[source,other]);
    const player=(await factory.createCharacter(1))!;owners.player=player;
    const view=new DataView(source.eventPlacement!.buffer,source.eventPlacement!.byteOffset);
    const point:WorldPoint=[100,104,108].map(at=>view.getFloat32(at,true)) as WorldPoint;
    placement.place(player,[point[0]-20,point[1],point[2]],0);
    const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},pose=new NativeModelPose(pool),motion=new NativeModelMotion();
    const rescueRecord=other.eventPlacement!,rescueView=new DataView(rescueRecord.buffer,rescueRecord.byteOffset,rescueRecord.byteLength);
    const rescuePoint:WorldPoint=[100,104,108].map(at=>rescueView.getFloat32(at,true)) as WorldPoint;
    placement.place(other,rescuePoint,0);
    for(let i=0;i<5;i++)enemies.updateControllers(0,clock,pose,motion);
    const marker=pool.actors.find(actor=>actor.id===329&&actor.model?.parent===other.model)!;
    assert.ok(marker?.model);
    assert.equal(other.workView.getInt16(190,true),20);
    assert.equal(other.model!.channels[0]!.clip,18);
    assert.equal(marker.model.i16(224),0);
    assert.equal(marker.model.f32(128),.25);
    assert.equal(marker.model.channels[0]!.clip,0);
    placement.place(source,point,0);placement.heading(source,0);
    placement.place(other,[point[0]+10,point[1],point[2]],0);
    const nextSelection=()=>{
     samples.length=0;
     for(let i=0;i<160&&!samples.length;i++){
      enemies.updateControllers(0,clock,pose,motion);
      for(const actor of [source,other])if(actor.model){
       actor.model.flags&=~0x1000;motion.update(actor.model,clock);
      }
     }
     return samples[0];
    };
    placement.place(player,[point[0]+.25,point[1],point[2]],0);
    assert.deepEqual(nextSelection(),[0,.0625]);
    placement.place(player,[point[0]-20,point[1],point[2]],0);
    await commands.characters(912,20,3);
    const candidate=owners.controllers[2]!.actor as NativePoolActor;
    candidate.flags|=0x800;
    placement.place(candidate,[point[0]+.25,point[1],point[2]],0);
    assert.deepEqual(nextSelection(),[4,.0625]);
    enemies.discard(candidate);
    swing=true;
    assert.deepEqual(nextSelection(),[4,100]);
    assert.equal(source.workView.getInt16(190,true),12);
    const health=Math.ceil(other.workView.getInt16(82,true)*2/3)+1;
    other.workView.setInt16(80,health,true);
    const damage=Math.trunc(source.workView.getInt16(202,true)*other.workView.getInt16(224,true)/100);
    assert.ok(damage>0&&damage<health);
    const targetBody=other.physics!,channel=source.model!.channels[0]!;
    // Exercise the actual hit marker and bone capsule, fixing the target's
    // volume at the current contact position for this focused check.
    const header=new DataView(chars.buffer,chars.byteOffset),row=Number(header.getBigUint64(24,true))+72*source.characterId;
    const bone=header.getInt16(row+28,true),impact=new Float32Array(3);
    enemies.updateControllers(0,clock,pose,motion);
    pose.evaluate(source.model!,clock);pose.bonePosition(source.model!,bone,impact,0);
    for(let i=0;i<3;i++)targetBody.position[i]=other.model!.position[i]=impact[i];
    other.flags|=0x800;
    other.bytes[68]=1;other.float(72,.2);
    for(let i=0;i<3;i++){other.float(256+4*i,impact[i]);other.float(268+4*i,impact[i]);}
    channel.commands=0x400000;
    enemies.updateControllers(1,clock,pose,motion);
    enemies.updateControllers(2,clock,pose,motion);
    assert.equal(other.workView.getInt16(190,true),23);
    assert.equal(other.workView.getInt16(80,true),health);
    enemies.updateControllers(0,clock,pose,motion);
    assert.equal(other.workView.getInt16(80,true),health-damage);
    assert.equal(marker.model.channels[0]!.clip,1);
    assert.deepEqual(voices,[892]);
    assert.equal(impacts.length,1);
    assert.equal(player.u16(36),0);
    source.workView.setInt16(202,1000,true); // Focused lethal contact at the existing marker.
    enemies.updateControllers(1,clock,pose,motion);
    enemies.updateControllers(2,clock,pose,motion);
    for(let i=0;i<240&&other.workView.getInt16(190,true)!==29;i++){
     enemies.updateControllers(0,clock,pose,motion);
     for(const actor of [other,marker])if(actor.model){actor.model.flags&=~0x1000;motion.update(actor.model,clock);}
     enemies.updateControllers(2,clock,pose,motion);
    }
    assert.equal(other.workView.getInt16(80,true),0);
    assert.equal(other.workView.getInt16(190,true),29);
    assert.equal(other.stageFlags&1,1);
    assert.equal(pool.lifecycle.owns(other),true);
    assert.equal(pool.lifecycle.owns(marker),false);
    enemies.discard(other);
    assert.deepEqual(nextSelection(),[0,400]);
    enemies.discard(source);

    for(const [bytes,collision,eventId,group,characterId,entry,skipped,entered] of [
     [npcLin,npcMap,823,10,123,2440,2505,2454], // NPC 15
     [lin,rescueMap,912,11,93,1376,1428,1390], // NPC 12
     [npc77Lin,npc77Map,765,4,94,1103,1163,1117], // NPC 77
    ] as const){
     const npcFile=prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes);
     const checkNpc=()=>{
      const vm=new LinMachine(npcFile,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
      vm.enterBorrowed(entry);
      return {result:vm.step(),pc:vm.pc};
     };
     assert.equal(checkNpc().result.kind,'blocked');
     map=collision;
     b.world.flags=0x100000;
     await commands.event(eventId);
     await preloader.prepare(characterId);
     b.world.flags=0;
     await commands.characters(eventId,group,1);
     const npc=owners.controllers[0]!.actor as NativePoolActor;
     assert.equal(npc.characterId,characterId);
     assert.equal(checkNpc().pc,skipped);
     if(characterId===93){
      const record=npc.eventPlacement!,row=new DataView(record.buffer,record.byteOffset,record.byteLength);
      assert.deepEqual([2602,2604,2606].map(at=>row.getInt16(at,true)),[30,12000,2]);
      const center:WorldPoint=[120,124,128].map(at=>row.getFloat32(at,true)) as WorldPoint;
      const body=npc.physics!,model=npc.model!;
      placement.place(npc,center,0);
      enemies.updateControllers(0,{...clock},pose,motion);
      assert.equal(npc.workView.getInt16(190,true),0);
      enemies.updateControllers(0,{...clock},pose,motion);
      assert.equal(npc.workView.getInt16(190,true),34);
      for(const [offset,expected] of [[11,0],[12,0],[15,-3]]){
       placement.place(npc,[center[0]+offset,center[1],center[2]],0);
       body.pendingMovement.fill(0);
       const sample={...clock};
       enemies.updateControllers(1,sample,pose,motion);
       assert.equal(body.pendingMovement[0],0);
       enemies.updateControllers(2,sample,pose,motion);
       assert.ok(Math.abs(body.pendingMovement[0]-expected)<1e-5);
       assert.ok(Math.abs(body.pendingMovement[1])<1e-5);
       assert.equal(model.position[0],Math.fround(center[0]+offset));
      }
      const destination:WorldPoint=[100,104,108].map(at=>row.getFloat32(at,true)) as WorldPoint;
      placement.place(npc,destination,0);
      const tick=()=>enemies.updateControllers(0,{...clock},pose,motion);
      tick();
      assert.equal(npc.workView.getInt16(190,true),60);
      const replay=new NativeRandom(random.words.slice(),random.index),angle=replay.float(-3.1241393,Math.PI),f=Math.fround;
      const patrolPoint:WorldPoint=[f(center[0]+f(f(Math.cos(angle))*12)),f(center[1]+f(f(Math.sin(angle))*12)),center[2]];
      tick();
      assert.equal(npc.workView.getInt16(190,true),30);
      assert.equal(model.channels[0]!.clip,160); // Native rescue semantic 17.
      assert.equal(random.index,replay.index);
      placement.place(npc,center,0);
      placement.heading(npc,angle);
      npc.workView.setFloat32(68,angle,true);
      body.pendingMovement.fill(0);
      tick();
      assert.ok(body.pendingMovement[0]*Math.cos(angle)+body.pendingMovement[1]*Math.sin(angle)>0);
      await commands.characters(912,20,1);
      const opponent=owners.controllers[1]!.actor as NativePoolActor;
      placement.place(opponent,[center[0]+.5,center[1],center[2]],0);
      placement.place(npc,patrolPoint,0);
      tick();
      assert.equal(npc.workView.getInt16(190,true),30);
      samples.length=0;
      useRescueAiTable=true;
      tick();
      useRescueAiTable=false;
      const dx=f(opponent.model!.position[0]-model.position[0]),dy=f(opponent.model!.position[1]-model.position[1]);
      assert.deepEqual(samples[0],[4,f(f(dx*dx)+f(dy*dy))]);
      assert.deepEqual(rescueAiActions,[[14,0]]);
      assert.equal(npc.workView.getInt16(190,true),11);
      assert.equal(npc.flags&0x10000,0);
      const facing=f(Math.atan2(dy,dx));
      placement.place(npc,patrolPoint,0);
      placement.heading(npc,facing);
      npc.workView.setFloat32(68,facing,true);
      body.pendingMovement.fill(0);
      tick();
      assert.ok(body.pendingMovement[0]*dx+body.pendingMovement[1]*dy>0);
      placement.place(npc,center,0);
      tick();
      useRescueAiTable=true;
      tick();
      useRescueAiTable=false;
      assert.deepEqual(rescueAiActions,[[14,0],[7,-1]]);
      assert.equal(npc.workView.getInt16(190,true),30);
      assert.equal(npc.flags&0x10000,0x10000);
      enemies.discard(opponent);
     }
     const hit:WorldPoint=[...npc.model!.position],origin:WorldPoint=[hit[0]+1,hit[1],hit[2]];
     if(characterId===123)assert.ok(enemies.offerStandardHit(npc,origin,hit,0,10000,false,1));
     else owners.controllers[0].offerEnemyMelee(origin,hit,10000); // NPCs 12/77 reject gun damage in ENEMY64.
     enemies.updateControllers(2,{...clock},pose,motion);
     assert.equal(npc.workView.getInt16(190,true),23,`NPC ${characterId} accepted the focused hit`);
     let sawDeathClip=false;
     for(let i=0;i<240&&npc.workView.getInt16(190,true)!==29;i++){
      const sample={...clock};
      enemies.updateControllers(0,sample,pose,motion);
      npc.model!.flags&=~0x1000;motion.update(npc.model!,sample);
      enemies.updateControllers(2,sample,pose,motion);
      if(!sawDeathClip&&npc.workView.getInt16(190,true)===28){
       assert.equal(checkNpc().pc,skipped);sawDeathClip=true;
      }
     }
     assert.ok(sawDeathClip);
     assert.equal(npc.workView.getInt16(190,true),29);
     assert.equal(checkNpc().pc,entered);
     enemies.discard(npc);
     assert.equal(checkNpc().result.kind,'blocked');
    }

    map=retireMap;
    await contexts.pushOwned([52,0,1]);
    try{
     b.world.flags=0x100000;
     await commands.event(690);
     await preloader.prepare(84);
     b.world.flags=0;
     await commands.characters(690,4,3);
     const retired=owners.controllers[0]!.actor as NativePoolActor;
     const retiredHealth=retired.workView.getInt16(80,true),retiredModel=retired.model;
     assert.ok(retiredHealth>0);
     assert.equal(enemies.scriptNpcDefeated(18),false);
     const retireVm=new LinMachine(contexts.file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
     retireVm.enterBorrowed(2935);
     assert.deepEqual(retireVm.step(),{kind:'continue',offset:2935,opcode:0x703a});
     enemies.updateControllers(0,{...clock},pose,motion);
     assert.equal(retired.workView.getInt16(190,true),29);
     assert.equal(retired.workView.getInt16(80,true),retiredHealth);
     assert.equal(retired.physics!.flags&0x90,0x80);
     assert.equal(enemies.scriptNpcDefeated(18),true);
     assert.equal(retired.model,retiredModel);
     enemies.updateControllers(0,{...clock},pose,motion);
     assert.equal(pool.lifecycle.owns(retired),true);
     enemies.discard(retired);
    }finally{await contexts.pop();}

    map=escortMap;
    b.world.flags=0x100000;
    await commands.event(935);
    await preloader.prepare(119);
    b.world.flags=0;
    await commands.characters(935,2,1);
    await commands.characters(935,4,1);
    const attacker=owners.controllers[0]!.actor as NativePoolActor,escort=owners.controllers[1]!.actor as NativePoolActor;
    assert.equal(escort.characterId,119);
    const escortFile=prepared?readPreparedLin(prepareLinArtifact(escortLin)):decodeLin(escortLin);
    const escortVm=new LinMachine(escortFile,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
    escortVm.enterBorrowed(875);
    assert.deepEqual(escortVm.step(),{kind:'continue',offset:875,opcode:0x7040});
    assert.deepEqual(assignments.at(-1),[attacker,escort]);
    for(let i=0;i<3;i++)enemies.updateControllers(0,clock,pose,motion);
    assert.equal(escort.workView.getInt16(80,true),60);
    assert.equal(escort.workView.getInt16(190,true),20);
    assert.ok(pool.actors.some(actor=>actor.id===329&&actor.model?.parent===escort.model));
    await commands.characters(935,30,1);
    const scripted=owners.controllers[2]!.actor as NativePoolActor;
    escortVm.enterBorrowed(4635);
    assert.deepEqual(escortVm.step(),{kind:'continue',offset:4635,opcode:0x703a});
    assert.equal(scripted.workView.getInt32(280,true),1);
    assert.equal(scripted.stageFlags&1,1);
    assert.equal(scripted.physics!.flags&0x2010,0x2010);
   }finally{enemies.clearRescueVoices();pool.lifecycle.clearPlayers();resources.dispose();await contexts.pop();}
  }
 }finally{await reader.close();}
});

test('Steam archive commands prepare the common marker and honor their independent save gates',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(name:string)=>reader.bytes(name),available=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,models,effects,lin]=await Promise.all([
   ...['maps','event','pchr','ptcl'].map(name=>`data/_dat/${name}64.bnd`),'data/_scr/ha/e99_000_001.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,events,models),file=readPreparedLin(prepareLinArtifact(lin));
  const sites=[1025,1033,1041,1049].map(pc=>decodeLinInstructionAt(file,pc));
  assert.deepEqual(sites.map(c=>c.opcode),[0x7046,0x7047,0x7048,0x7049]);
  const {b,g,contexts}=fixture(1,0x100000),prompts:string[]=[];
  const memory=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},read,
   async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player state exit')});
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(25).file),1000),placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
  const actors=pool.lifecycle,particles=new NativeBpeRuntime(NativeRandom.seeded(0));
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   async path=>prepareEventArtifact(await read(path)),{create:()=>null,tag:()=>{}},null);
  commands.bindObjectResources(resources);commands.bindParticleResources(resources);
  commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:a=>actors.release(a),motion:()=>assert.fail('Unexpected motion request')});
  let readerControl=false,ready=false,pending=false,failImage=false;
  let pictureUpload:((source:Uint8Array)=>Promise<void>)|undefined;
  const cues:number[]=[],closed:number[]=[],atlasReads:string[]=[];
  const ui=new NativeUiResources<string>({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
   load:read,texture:async body=>{const image=decodeNativeUiTexture(body);return {width:image.width,height:image.height,resource:'llfs'};},
   releaseTexture:()=>{},occupied:()=>false,textureLifetime:'managed'});
  const archiveReader=new NativeArchiveReader(ui,b.game,3,{
   read,cue:id=>cues.push(id),closeEntry:opcode=>closed.push(opcode),
   fade:b.fade,palette:readFadePalette(await read('data/_dat/params64.bnd')),device:()=>2,
   packedTexture:async source=>{
    await pictureUpload?.(source);
    const image=decodeNativeUiTexture(source);return {width:image.width,height:image.height,resource:'archive-illustration'};
   },
   enter:()=>{readerControl=true;return ()=>{readerControl=false;};},
   acquire:(opcode,id)=>b.game.acquireReadableArchive(opcode,id,g),
   texture:async path=>{
    if(failImage)throw Error('archive image preparation failed');
    atlasReads.push(path);const image=decodeBtx(await read(path),path);return {width:image.width,height:image.height,resource:path};
   },
  });
  commands.bindArchivePlacement({collected:(opcode,id)=>b.game.hasArchiveEntry(opcode,id),bind:(actor,opcode,id,resource)=>
   bindNativeArchiveObject(actor,opcode,id,{actors,globals:memory,marker:position=>particles.start(resource,[...position],0),prompt:()=>prompts.push('pickup')},
    {
     begin:()=>{pending=true;cues.push(23);return true;},
     ready:()=>ready,endPreparation:()=>{pending=false;},read:()=>archiveReader.start(opcode,id),
    })});
  try{
   await commands.event(4);
   for(const site of sites)await commands.prepassHandlers.get(site.opcode)!(site);
   assert.ok(resources.models.has(511));assert.ok(resources.effects.has(62));
   assert.equal(particles.pools.emitterCount,0);assert.equal(actors.placedCount,0);
   await resources.model(1);
   b.world.flags=0;
   for(const site of sites){commands.execute(site);await commands.settled();assert.deepEqual(commands.execute(site),{yield:false});}
   const archive=[...actors.ordered()].map(a=>a as NativePoolActor).sort((a,b)=>a.workView.getUint8(32)-b.workView.getUint8(32));
   assert.deepEqual(archive.map(a=>[a.id,a.workView.getUint8(32),a.workView.getInt32(12,true)]),[[511,3,1],[511,5,5],[511,7,4],[511,9,2]]);
   assert.equal(particles.pools.emitterCount,4);
   for(let i=0;i<30;i++){particles.advanceEmitters(32);particles.advanceParticles(32,1);}
   assert.ok(particles.pools.particleCount>0);
   const player=pool.allocate(1,1)!;
   actors.players.player=player;b.game.nativeBoot.playerModelId=1;memory.word(0x7b92d0,32);
   const first=archive[0],target=player.model!,source=first.model!,clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const [x,y,z]=source.position;[target.position[0],target.position[1],target.position[2]]=[x-1,y,z];
   player.workView.setUint32(100,0x100,true);
   target.heading=Math.PI;first.update!(first,clock);assert.deepEqual(prompts,[]);
   target.heading=0;first.update!(first,clock);assert.deepEqual(prompts,['pickup']);
   const rules=new NativeFontRules(await read('data/_dat/Font_Rule64.bnd')),fonts=new Map<number,NativeBitmapFont>();
   for(const [id,name] of ['FontNormal','FontDeco'].entries()){
    const prefix='data/_font/ha/'+name,[table,texture]=await Promise.all([read(prefix+'.table'),read(prefix+'.btx')]);
    const {width,height}=decodeBtx(texture);
    fonts.set(id,new NativeBitmapFont(table,width,height));
   }
   for(const [item,opcode,id] of [[first,0x7046,1],[archive[2],0x7048,4]] as const){
    const [ix,iy,iz]=item.model!.position;
    [target.position[0],target.position[1],target.position[2]]=[ix-1,iy,iz];
    ready=false;memory.word(0x80352e,32);
    item.update!(item,clock);
    assert.equal(pending,true);assert.equal(item.workView.getUint8(32),opcode===0x7046?4:8);
    assert.equal(b.game.hasArchiveEntry(opcode,id),false);
    item.update!(item,clock);assert.ok(actors.owns(item));
    ready=true;item.update!(item,clock);
    assert.equal(pending,false);assert.equal(actors.owns(item),false);assert.equal(item.serial,0);
    assert.equal(b.game.hasArchiveEntry(opcode,id),true);assert.equal(readerControl,true);
    const flag=(opcode===0x7046?1170:1140)+id;
    assert.ok(b.game.flags[flag>>>5]&(1<<(flag&31)));
    const unread=opcode===0x7046?0x5a2:0x5b0;
    assert.ok(b.game.bytes[unread+(id>>>3)]&(1<<(id&7)));
    const catalog=await read(nativeArchiveReaderFiles(opcode,3).catalog),entry=readNativeArchiveEntry(catalog,opcode,id,3);
    const allEntries=opcode===0x7046?69:23;
    for(let n=0;n<allEntries;n++)assert.ok(readNativeArchiveEntry(catalog,opcode,n,3).pages.length);
    await archiveReader.settled();
    let imageDraw=false;
    const neutral={confirm:false,cancel:false,direction:0};
    const frame=(edge=neutral)=>{archiveReader.advance(()=>edge);return ui.advanceDisplayPass(0);};
    for(let tick=0;tick<24;tick++)if(frame().some(draw=>draw.texture?.resource===entry.image))imageDraw=true;
    assert.equal(imageDraw,true);assert.ok(atlasReads.includes(entry.image));
    assert.deepEqual(archiveReader.text().map(draw=>draw.sourceText),[entry.title,entry.pages[0].text]);
    for(const line of archiveReader.text()){
     const layout=layoutNativeDialogue('\n'.repeat(line.leadingLines??0)+line.sourceText,rules,fonts,line);
     assert.ok(layout.glyphs.length>0);
     assert.ok(layout.glyphs.every(glyph=>Number.isFinite(glyph.x)&&Number.isFinite(glyph.y)));
    }
    if(entry.pages.length>1){
     frame({...neutral,direction:1});assert.equal(archiveReader.page,0);
     for(let tick=0;tick<14;tick++)frame();
     assert.equal(archiveReader.page,1);
     assert.equal(archiveReader.text().at(-1)?.sourceText,entry.pages[1].text);
     frame({...neutral,direction:-1});
     for(let tick=0;tick<14;tick++)frame();
     assert.equal(archiveReader.page,0);
    }
    frame({...neutral,cancel:true});
    for(let tick=0;tick<24;tick++)frame();
    assert.equal(archiveReader.blocksDispatch,false);assert.equal(readerControl,false);assert.equal(ui.textures.size,0);
   }
   for(const [item,opcode,id,count] of [[archive[1],0x7047,5,14],[archive[3],0x7049,2,10]] as const){
    const [x,y,z]=item.model!.position;
    [target.position[0],target.position[1],target.position[2]]=[x-1,y,z];
    ready=false;memory.word(0x80352e,32);
    item.update!(item,clock);
    assert.equal(item.workView.getUint8(32),opcode===0x7047?6:10);assert.equal(pending,true);
    ready=true;item.update!(item,clock);
    assert.equal(actors.owns(item),false);assert.equal(readerControl,true);assert.equal(pending,false);
    assert.equal(b.game.hasArchiveEntry(opcode,id),true);
    const gate=(opcode===0x7047?1080:1120)+id;
    assert.ok(b.game.flags[gate>>>5]&(1<<(gate&31)));
    if(opcode===0x7047){
     assert.ok(b.game.flags[1070>>>5]&(1<<(1070&31)));
     assert.deepEqual(b.game.killListRewards(),[]);
     b.game.flags[1050>>>5]|=1<<(1050&31);
     assert.deepEqual(b.game.killListRewards(),[0x15]);
    }else assert.equal(b.game.bytes[0x5b7]&4,4);
    const packed=await read(nativeArchiveReaderFiles(opcode,3).catalog),bank=unwrapTexture(packed);
    assert.deepEqual(readNativeArchiveIllustration(packed,opcode,id),new Uint8Array(readNativeArchiveIllustration(bank,opcode,id)));
    for(let member=0;member<count;member++){
     const image=decodeNativeUiTexture(readNativeArchiveIllustration(bank,opcode,member));
     assert.equal(image.width,1024);assert.equal(image.height,512);
    }
    assert.throws(()=>readNativeArchiveIllustration(bank,opcode,count),/member unavailable/);
    await archiveReader.settled();
    const neutral={confirm:false,cancel:false,direction:0};
    const pictureFrame=(edge=neutral)=>{
     archiveReader.advance(()=>edge);advanceFade(b.fade,32);
     return ui.advanceDisplayPass(0);
    };
    const draws=pictureFrame({...neutral,direction:1,confirm:true});
    assert.ok(draws.some(work=>work.texture?.resource==='archive-illustration'));
    assert.ok(draws.some(work=>work.order>=400));
    assert.deepEqual(archiveReader.text(),[]);
    assert.equal(archiveReader.page,0);assert.equal(b.fade.rate,0);
    pictureFrame({...neutral,cancel:true});assert.equal(b.fade.direction,1);
    for(let tick=1;tick<31;tick++){
     const frame=pictureFrame();
     assert.ok(frame.some(work=>work.texture?.resource==='archive-illustration'));
    }
    assert.equal(b.fade.worldFlags&0xc00000,0x800000);
    assert.ok(!pictureFrame().some(work=>work.texture?.resource==='archive-illustration'));
    for(let tick=0;tick<4;tick++){pictureFrame();assert.equal(archiveReader.pending,true);}
    pictureFrame();
    assert.equal(archiveReader.pending,false);assert.equal(archiveReader.blocksDispatch,true);
    assert.equal(readerControl,false);assert.equal(ui.textures.size,0);assert.equal(b.fade.direction,0);
    for(let tick=0;tick<31;tick++)pictureFrame();
    assert.equal(archiveReader.blocksDispatch,false);assert.equal(b.fade.worldFlags&0xc00000,0);
   }
   assert.deepEqual(closed,[0x7046,0x7048,0x7047,0x7049]);
   assert.equal(cues.filter(id=>id===23).length,4);assert.equal(cues.filter(id=>id===4).length,4);
   let markUploading!:()=>void,finishUpload!:()=>void;
   const uploading=new Promise<void>(resolve=>{markUploading=resolve;});
   const blocked=new Promise<void>(resolve=>{finishUpload=resolve;});
   pictureUpload=()=>{markUploading();return blocked;};
   archiveReader.start(0x7049,3);
   await Promise.race([uploading,archiveReader.settled().then(()=>assert.fail('Picture upload did not start'))]);
   archiveReader.clear();finishUpload();await archiveReader.settled();
   assert.equal(readerControl,false);assert.equal(ui.textures.size,0);
   archiveReader.start(0x7046,1);assert.equal(archiveReader.pending,false);
   archiveReader.start(0x7046,2);archiveReader.clear();await archiveReader.settled();
   assert.equal(readerControl,false);assert.equal(ui.textures.size,0);
   failImage=true;archiveReader.start(0x7046,3);await archiveReader.settled();
   assert.throws(()=>archiveReader.advance(()=>assert.fail('read input after load failure')),/archive preparation failed/);
   assert.equal(readerControl,false);assert.equal(ui.textures.size,0);assert.equal(b.game.hasArchiveEntry(0x7046,3),true);
   for(const a of archive)if(actors.owns(a))actors.release(a);
   for(let i=0;i<1000&&particles.pools.emitterCount;i++){particles.advanceEmitters(32);particles.advanceParticles(32,1);}
   assert.equal(particles.pools.emitterCount,0);
   for(const site of sites)assert.deepEqual(commands.execute(site),{yield:false});
   assert.deepEqual([...actors.ordered()],[player]);assert.equal(particles.pools.emitterCount,0);
  }finally{
   archiveReader.clear();await archiveReader.settled();ui.dispose();
   actors.players.player=null;for(const actor of actors.ordered())actors.release(actor);await contexts.pop();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam form movies replace real player and companion parts at the native cut-in boundary',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(asset=>asset.path));
  const [maps,events,characters,models,effects,params,flash]=await Promise.all(
   ['maps','event','character','pchr','ptcl','params','FlashTexUV'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),{b}=fixture(1,0);
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(101).file),1000);
  const point=new NativeEventFile(await read('data/_evt/'+tables.event(634).file)).placements().find(p=>p.type==='character'&&p.group===2)!;
  const config={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
  const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(characters,resources,config);
  const callback=(actor:NativeWorldActor,clock:NativeWorldClock)=>{
   assert.ok(actor instanceof NativePoolActor);playerUpdate.update(actor,clock);
  };
  const factory=new NativePlayerCreation(characters,pool,placement,{...config,worldFlags:()=>0,initialPosition:()=>point.position,
   modelVisibility:()=>0,preload:id=>preloader.prepare(id),
   enterState1:actor=>actor.workView.setInt32(248,-1,true),
   motionBanks:(actor,bank)=>{bindNativePlayerMotionBanks(pool,actor,characters,bank);},camera:()=>{},update:callback});
  const movieSources=new Map(await Promise.all(NATIVE_FORM_MOVIES.map(async file=>{
   const path=nativeUiResourcePath(file,27,3);return [path,await read(path)] as const;
  })));
  const ui=new NativeUiResources({textureLifetime:'managed',worldFlags:()=>b.world.flags,allocationPolicy:()=>({heapTag:29,forcePool:false}),resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
   load:path=>movieSources.has(path)?Promise.resolve(movieSources.get(path)!):reader.bytes(path,{maxBytes:64*1024*1024}),occupied:()=>false,releaseTexture:()=>{},
   texture:async bytes=>{const t=decodeNativeUiTexture(bytes);return {...t,resource:t};},timelineAudio:()=>{}});
  const hud=new NativeGameUi(ui,b.game,globals,new NativeFlashTable(flash),()=>2);
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},cues:number[]=[],music:number[]=[],overlay:boolean[]=[];
  let playingCue=52;
  const musicRequests:Promise<void>[]=[];
  const audio=new GameplayHost({nativeBgm:{memory:b.memory,playing:()=>true,currentCue:()=>playingCue,
   start:async id=>{music.push(id);playingCue=id;},stop:()=>assert.fail('Unexpected form transition stop')}});
  const motion=new NativeModelMotion(),pose=new NativeModelPose(pool),attackCues:number[]=[];
  const hitKinds:number[]=[],effectsPlayed:number[]=[];
  const chargedStopsWithLiveTrail:boolean[]=[];
  const finisherDefeats:NativePoolActor[]=[];
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));
  const scissors=new NativePlayerScissors(pool,globals,params,characters,motion,NativeRandom.seeded(0),{
   cue:id=>attackCues.push(id),positioned:id=>attackCues.push(id),collision:()=>map,
   retainLock:a=>enemies.scissorLockLive(a),
   hit:(...args)=>{hitKinds.push(args[4]);return enemies.offerScissorHit(...args);},
   effect:(id,position,heading)=>{
    effectsPlayed.push(id);
    const handle=particles.start(resources.effects.get(id)!,position,heading);
    if(!handle||id!==NATIVE_CHARGED_SCISSOR_EFFECT)return handle;
    return {...handle,stop:()=>{
     chargedStopsWithLiveTrail.push([...actors.ordered()].some(actor=>actor.id===285));
     handle.stop();
    }};
   },
  });
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>map,
   loadTuning:()=>read('data/_dat/enemy64.bnd'),playAttackCue:id=>attackCues.push(id),
   async loadAi(){
    const [choice,character,action]=await Promise.all(['Choice','Char','Action'].map(name=>read(`data/_dat/AIData${name}Tbl64.bnd`)));
    return {selection:new NativeAiSelection(choice,character,action),random:NativeRandom.seeded(0),difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false};
   },
   scissorCharge:()=>playerUpdate.rechargeAlternateGauge(),
   enemyEffect:(id,position,heading)=>{effectsPlayed.push(id);return particles.start(resources.effects.get(id)!,position,heading);},
   defeat:{effect:()=>{},drop:()=>{},experience:()=>{},record:enemy=>finisherDefeats.push(enemy)},
  });
  const auraChanges:number[]=[];
  const switchAt:number[]=[];
  const change=new NativePlayerFormChange({globals,ui,random:NativeRandom.seeded(0),prepare:async()=>{},clearAimUi:()=>{},
   setOverlayVisible:visible=>overlay.push(visible),play:id=>cues.push(id),
   changeMusic:()=>musicRequests.push(audio.changePlayerBgm(()=>true)),updateCamera:()=>{},
   swap(actor,id){
    switchAt.push(actor.workView.getInt32(92,true));
    const surface=actor.model!.u32(140),marker=actor.u32(1376);
    factory.replacePlayerForm(actor,id,[actor.physics!]);b.game.nativeBoot.playerModelId=id;
    assert.equal(actor.model!.u32(140),surface);assert.equal(actor.u32(1376),marker);
    const chaser=actors.players.chasers[0] as NativePoolActor;
    factory.replaceChaserForm(chaser,id===5?1:4);b.game.chaserSlots[0]=chaser.characterId;
    hud.setSmallHud(id===5);
   }});
  let finisherPlan:NativeFinisherPlan|undefined;
  let finisherKeyboardEdges=0;
  const spent:number[][]=[],finisherCues:number[]=[],released:NativePoolActor[]=[];
  const finisherRandom=NativeRandom.seeded(0),finisherTable=new NativeFinisherTable(await read(NATIVE_FINISHER_TABLE));
  const finisherModels=new NativeFinisherModels(pool,factory,motion,pose,finisherRandom,()=>0);
  const palette=readFadePalette(params),fadeBusy=()=>!!(b.world.flags&0x400000);
  const fade=(out:boolean,ticks:number,color:number)=>(out?startFadeToColor:startFadeFromColor)(b.fade,ticks,color,palette);
  const paramsView=new DataView(params.buffer,params.byteOffset,params.byteLength),paramsBase=Number(paramsView.getBigUint64(24,true));
  const finisherPresentation=new NativeFinisherPresentation({ui,language:3,exists:async path=>paths.has(path),device:()=>2,random:finisherRandom,
   cue:id=>finisherCues.push(id),fadeBusy,fade,
   prepareEffect:async id=>{if(!resources.effects.has(id))await resources.effect(id);particles.prepare(resources.effects.get(id)!);},
   startEffect:(id,point)=>particles.start(resources.effects.get(id)!,point),
  });
  let clearedShots=0;
  const cutscene=new NativeFinisherCutscene({table:finisherTable,models:finisherModels,presentation:finisherPresentation,fadeBusy,fade,
   enterScene:plan=>enterNativeFinisherWorld(plan,{globals,actors,parameters:paramsView,parameterBase:paramsBase,
    showOverlay:visible=>hud.showGameplayOverlay(visible),clearShots:()=>{clearedShots++;}}),
   offerDamage:(plan,damage)=>{
    for(const {actor,generation} of plan.targets)assert.ok(enemies.offerFinisherHit(actor,generation,plan.source,damage));
   },restored:plan=>playerFinisher.restored(plan),revealed:plan=>playerFinisher.revealed(plan),
  });
  const playerFinisher:NativePlayerFinisher=new NativePlayerFinisher(params,{globals,motion,scissors,random:finisherRandom,
   cutscene:{start:plan=>{assert.equal(finisherPlan,undefined);finisherPlan=plan;cutscene.start(plan);},cancel:()=>{finisherPlan=undefined;cutscene.cancel();}},
   spend:(stock,cost)=>{spent.push([stock,cost]);hud.spendAlternateGauge(stock,cost);},
   play:id=>finisherCues.push(id),playAt:(id,point)=>{
    assert.deepEqual(point,[...actors.players.player!.model!.position]);finisherCues.push(id);
   },releaseTarget:({actor,generation})=>{enemies.releaseFinisherTarget(actor,generation);released.push(actor);},
   keyboardEdges:()=>finisherKeyboardEdges,
  });
  const playerUpdate=new NativePlayerUpdate(globals,b.game,params,NativeRandom.seeded(0),undefined,{
   actors,motion,collision:()=>map,playerForm:change,scissors,finisher:playerFinisher,
   alternateGauge:{gain:charge=>hud.gainAlternateGauge(charge),recharge:(progress,threshold,rng)=>hud.rechargeAlternateGauge(progress,threshold,rng)},
   updateWeaponCounter:(count,selection)=>hud.updateCounter(count,selection),interactionPrompt:()=>{},readWeaponSelection:()=>({shortcut:0,takeWheel:()=>0}),
   updateAlternateAura:(_,effect)=>auraChanges.push(effect),playIdleVoice:id=>cues.push(id),
  });
  playerUpdate.bindPose(pose);
  try{
   await preloader.prepare(1);
   b.game.nativeBoot.playerModelId=1;
   initializeNativeUiStaticState(globals);await hud.prepare();hud.initializeKotodama(0);
   hud.health.initializePlayerHealth(params,false);hud.health.v.setInt32(60,2,true);
   const actor:NativePoolActor=(await factory.createPlayer(b.game))!;
   const oldModel=actor.model!,oldBody=actor.physics!,serial=actor.serial,generation=actor.allocationGeneration;
   placement.heading(actor,.75);oldModel.dword(140,0x123456);
   actor.dword(1376,0x345678);actor.workView.setUint32(100,0x40,true);
   assert.throws(()=>factory.replacePlayerForm(actor,5),/not resident/);
   assert.equal(actor.model,oldModel);assert.equal(actor.physics,oldBody);
   await preloader.prepare(5);await preloader.prepare(4);
   for(const id of NATIVE_SCISSOR_MODELS)await resources.ensureEventModel(id);
   for(const id of [NATIVE_SCISSOR_EFFECT,NATIVE_CHARGED_SCISSOR_EFFECT,...NATIVE_SCISSOR_CHARGE_AURAS]){
    if(!resources.effects.has(id))await resources.effect(id);
    particles.prepare(resources.effects.get(id)!);
   }
   const partner=factory.createResidentCharacter(4)!;actors.players.chasers[0]=partner;partner.stateId=2;
   const follow=partner.followHistory=new Float32Array(18);
   const busy=pool.bodyBusy.slice(),modelsBefore=pool.modelBusy.filter(Boolean).length;
   pool.bodyBusy.fill(1);
   assert.throws(()=>factory.replacePlayerForm(actor,5),/body allocation failed/);
   assert.equal(pool.modelBusy.filter(Boolean).length,modelsBefore);assert.equal(actor.model,oldModel);
   pool.bodyBusy.set(busy);
   globals.word(0x7b93d0,3);globals.word(0x7b93d8,2);globals.word(0x7b93da,40);
   globals.word(0x7b92d4,0x10);b.game.chaserSlots[0]=4;
   const baseTextures=ui.textures.size;
   for(const id of [5,1]){
    const retiredModel:NativeActorModel=actor.model!,retiredBody:NativeActorBody=actor.physics!;
    const retiredKids=actor.attachments.filter(a=>a!==null).map(a=>[a,a.allocationGeneration] as const);
    const oldCharacter=actor.characterId;
    if(id===5)globals.word(0x80352e,0x10);
    else{globals.word(0x7b93d0,0);globals.float(0x7b93d4,.01);}
    callback(actor,clock);globals.word(0x80352e,0);
    assert.equal(actor.u16(36),19);callback(actor,clock);
    assert.equal(change.background()[0].bucket,4102);
    assert.equal(globals.readWord(0x802be8),2);assert.equal(b.world.flags&0x4000,0x4000);
    await new Promise<void>(resolve=>setImmediate(resolve));
    let frames=0,submitted=0,played=false;
    while(actor.u16(36)===19&&frames++<90){
     change.advancePresentation(actor,clock);
     const resource=ui.trace.filter(entry=>NATIVE_FORM_MOVIES.some(file=>file===entry.file)).at(-1);
     const record=resource&&ui.records[resource.id];
     if(actor.workView.getInt16(112,true)===3&&actor.characterId===oldCharacter)assert.ok(actor.workView.getInt32(92,true)<640);
     hud.advancePlayerHud(params,false);
     const geometry=ui.advanceDisplayPass(0).concat(ui.advanceDisplayPass(1));
     if(record){played ||= !!record.bytes[4];submitted+=geometry.filter(work=>record.textures.includes(work.texture!)).length;}
    }
    assert.ok(played&&submitted>0);assert.ok(frames<90);assert.equal(change.background().length,0);
    assert.equal(ui.textures.size,baseTextures);assert.equal(actor.u16(36),0);
    assert.equal(globals.readWord(0x802be8),0);assert.equal(b.world.flags&0x4000,0);
    assert.equal(actors.players.chasers[0],partner);assert.equal(partner.followHistory,follow);
    assert.equal(partner.characterId,id===5?1:4);assert.equal(globals.readByte(0x786609),Number(id===5));
    assert.equal(actors.players.player,actor);assert.equal(actor.characterId,id);assert.equal(actor.stateId,1);
    assert.equal(actor.serial,serial);assert.equal(actor.allocationGeneration,generation);assert.equal(actor.update,callback);
    assert.notEqual(actor.model,retiredModel);assert.notEqual(actor.physics,retiredBody);
    assert.equal(retiredModel.bytes[0],0);assert.equal(retiredBody.bytes[0],0);
    assert.ok(retiredKids.every(([a,gen])=>!actors.owns(a)||a.allocationGeneration!==gen));
    assert.equal(actor.model!.actor,actor);assert.equal(actor.physics!.actor,actor);
    assert.deepEqual([...actor.model!.position],[...actor.physics!.position]);assert.ok(actor.model!.position.every(Number.isFinite));
    assert.equal(actor.model!.heading,.75);assert.equal(actor.physics!.maxDrop,2);
    assert.equal(actor.physics!.ignoreMask,0x0d000000);assert.ok(actor.physics!.flags&0x8000);
    assert.ok(actor.workView.getUint32(100,true)&0x40);
    assert.ok(actor.model!.motionSet?.banks[0]);assert.equal(actor.model!.channels[1]?.clip,id===1?1:undefined);
    for(const child of actor.attachments)if(child)assert.equal(child.model!.parent,actor.model);
    pose.evaluate(actor.model!,clock);
    assert.ok(pose.bonePoint(actor.model!,0,[0,0,0]).every(Number.isFinite));
    callback(actor,clock);assert.equal(actor.u16(36),0);
    if(id===5){
     globals.float(0x803520,128);globals.float(0x80351c,0);
     callback(actor,clock);assert.equal(actor.u16(36),2);
     callback(actor,clock);assert.ok(actor.physics!.pendingMovement.some(n=>n!==0));
     globals.float(0x803520,0);placement.heading(actor,.75);
     await preloader.prepare(tables.characterByName(point.name).id);
     const enemy=await enemies.create(point.data,point.chunk) as NativePoolActor;
     const enemyHp=enemy.workView.getInt16(80,true);
     const other=await enemies.create(point.data,point.chunk) as NativePoolActor;
     const cameraInput=new NativeCameraInput(globals,()=>1,{frame:0,sampledFrame:0,x:1,y:1,width:2,height:2,sensitivity:5,captured:false},null);
     const camera=new NativePlayerCamera(globals,actors.players,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>1,cameraInput);
     const tuning=decodeNativeCameraParameters(params,nativeCameraParameterIndex(5));
     [tuning.pitchDegrees,tuning.distance,tuning.lateralOffset,tuning.heightOffset,tuning.inputSpeed,tuning.minPitchDegrees,tuning.maxPitchDegrees,tuning.zoom]
      .forEach((value,i)=>globals.float(0x7ebbd0+4*i,value));
     globals.cameraActor=actor;globals.float(0x802ca4,1);
     initializeNativeCameraStaticState(globals);
     camera.bindScissorCamera(scissors,params);
     camera.initialize(0);
     const [x,y,z]=actor.model!.position;
     placement.place(enemy,[x+.3,y,z],0);placement.place(other,[x+.25,y+.4,z],0);
     globals.word(0x7b92f8,1);globals.word(0x80352c,1);globals.word(0x80352e,1);
     callback(actor,clock);globals.word(0x80352e,0);
     assert.equal(scissors.lockTarget(actor),enemy);assert.equal(globals.readDword(0x2e4504),14);
     const single=scissors.planFinisher(actor,false)!;
     assert.deepEqual(single.source,[...actor.model!.position]);assert.equal(single.directed,false);
     assert.deepEqual(single.targets.map(({actor:target})=>target),[enemy]);
     const crowd:NativePoolActor[]=[];
     for(let i=0;i<5;i++){
      const side=await enemies.create(point.data,point.chunk) as NativePoolActor;
      placement.place(side,[x+.32+i*.03,y+i*.016,z],0);crowd.push(side);
     }
     const excluded=await enemies.create(point.data,point.chunk) as NativePoolActor;
     placement.place(excluded,[x+.35,y,z],0);excluded.flags|=16;
     const multiple=scissors.planFinisher(actor,true)!;
     assert.deepEqual(multiple.targets.map(({actor:target})=>target),[enemy,...crowd,other]);
     assert.equal(multiple.previewTypes.length,5);
     assert.ok(multiple.targets.every(target=>target.generation===target.actor.allocationGeneration));
     for(const side of [...crowd,excluded])enemies.discard(side);
     const beforeLook=[globals.readFloat(0x802cd0),globals.readFloat(0x802cd4)];
     camera.update();
     assert.equal(camera.trace.at(-1),'0583C0-05B9C0');
     assert.ok(Math.abs(camera.state.goal[6]-Math.atan2(enemy.model!.position[1]-beforeLook[1],enemy.model!.position[0]-beforeLook[0]))<1e-5);
     // Give the leftward selection probe an explicit view origin near the CPK actors.
     camera.state.current.set([x,y,z]);
     assert.equal(nativeCameraStick(59/128,0).magnitude,0);
     const look=nativeCameraStick(1,0);
     globals.float(0x803524,look.angle);globals.float(0x803528,look.magnitude);
     camera.update();assert.equal(scissors.lockTarget(actor),other);
     assert.equal(actor.workView.getUint8(148)&1,1);
     camera.update();assert.equal(scissors.lockTarget(actor),other);
     globals.float(0x803528,0);camera.update();assert.equal(actor.workView.getUint8(148)&1,0);
     enemies.discard(other);callback(actor,clock);assert.equal(scissors.lockTarget(actor),enemy);
     globals.word(0x80352c,0);callback(actor,clock);
     assert.equal(scissors.lockTarget(actor),null);assert.equal(globals.readDword(0x2e4504),1);
     assert.equal(scissors.planFinisher(actor,true),null);
     const checkPlayerFinisher=async(enemy:NativePoolActor)=>{
     globals.word(0x7b92fc,16);globals.word(0x7b9300,32);
     const pv=new DataView(params.buffer,params.byteOffset,params.byteLength),pb=Number(pv.getBigUint64(24,true));
     const savedStock=globals.readWord(0x7b93d8),savedFlags=actor.workView.getUint32(100,true),savedPitch=globals.readFloat(0x2e44f0);
     const motionTick=()=>{
      callback(actor,clock);motion.update(actor.model!,clock);actor.model!.flags&=~0x1000;
     };
     for(const [multiple,mask] of [[false,16],[true,32]] as const){
      const cost=pv.getInt32(pb+(multiple?116:120),true);
      enemy.workView.setInt16(80,1015,true);
      globals.word(0x80352c,1);globals.word(0x80352e,1);callback(actor,clock);
      assert.equal(scissors.lockTarget(actor),enemy);
      finisherKeyboardEdges=multiple?0:32;
      globals.word(0x7b93d8,cost-1);globals.word(0x80352e,multiple?mask:0);callback(actor,clock);
      assert.equal(actor.u16(36),0);assert.equal(finisherPlan,undefined);
      globals.word(0x7b93d8,cost);callback(actor,clock);
      assert.equal(actor.u16(36),17);assert.equal(actor.workView.getUint8(149),multiple?64:0);
      finisherKeyboardEdges=0;globals.word(0x80352e,0);globals.word(0x80352c,0);
      actor.workView.setUint32(100,savedFlags&~0x40,true);
      motionTick();assert.equal(actor.model!.channels[0]!.clip,25);assert.equal(finisherPlan,undefined);
      assert.equal(globals.readWord(0x7b93d8),0);
      assert.deepEqual(spent.at(-1),[cost,cost]);assert.deepEqual(finisherCues.slice(-3),[143,144,840]);
      for(let j=0;j<180&&!finisherPlan;j++)motionTick();
      assert.equal(scissors.lockTarget(actor),enemy,'action 17 must retain the lock after input release');
      const plan=finisherPlan as NativeFinisherPlan|undefined;
      assert.ok(plan);assert.equal(plan.targets[0].actor,enemy);
      assert.equal(actor.model!.channels[0]!.flags&1,1);
      assert.throws(()=>playerFinisher.restored({...plan}),/stale/);
      const beforeRelease=released.length;
      const oldEye=globals.readDword(0x802cc4),oldMapFlags=globals.readDword(0x7ebbc0);
      await cutscene.settled;
      let displayed=false,returnClip=false;
      for(let j=0;j<900&&(actor.u16(36)===17||cutscene.active);j++){
       if(!cutscene.sceneActive)callback(actor,clock);
       for(const part of actors.ordered())if(part.model&&!(part.stageFlags&2)){
        motion.update(part.model as NativeActorModel,clock);part.model.flags&=~0x1000;
       }
       if(!cutscene.sceneActive)for(const phase of [0,1,2] as const)enemies.updateControllers(phase,clock,pose,motion);
       cutscene.advance(clock,pose,[5,0,500]);
       advanceFade(b.fade,32);ui.advanceDisplayPass(0);ui.advanceDisplayPass(1);
       if(cutscene.sceneActive){
        assert.equal(actor.stageFlags&2,2);assert.equal(globals.readFloat(0x802cc4),5);
        assert.equal(enemy.workView.getInt16(80,true),1015);
        displayed ||= finisherPresentation.backgroundWork().length>0;
       }else if(Number(actor.model!.channels[0]!.clip)===(multiple?26:1))returnClip=true;
      }
      assert.equal(cutscene.active,false);assert.ok(displayed&&returnClip);
      assert.equal(globals.readDword(0x802cc4),oldEye);assert.equal(globals.readDword(0x7ebbc0),oldMapFlags);
      assert.equal(actor.u16(36),0);assert.equal(actor.u16(38),17);
      assert.deepEqual(released.slice(beforeRelease),[enemy]);
      assert.equal(scissors.lockTarget(actor),null);
      assert.ok(finisherCues.some(id=>id===862||id===866));
      finisherPlan=undefined;
     }
     globals.word(0x7b93d8,savedStock);globals.float(0x2e44f0,savedPitch);actor.workView.setUint32(100,savedFlags,true);
     };
     placement.place(enemy,[actor.model!.position[0]+15,actor.model!.position[1],actor.model!.position[2]],0);
     const characterTable=new DataView(characters.buffer,characters.byteOffset,characters.byteLength),row=Number(characterTable.getBigUint64(24,true))+72*actor.characterId;
     const boneA=characterTable.getInt16(row+28,true),boneB=characterTable.getInt16(row+30,true);
     const commitContact=(target:NativePoolActor,sample:NativeWorldClock)=>{
      const model=actor.model!;
      placement.place(target,[...model.position],0);
      pose.evaluate(model,sample);
      const a=pose.bonePoint(model,boneA,[0,0,0]),b=pose.bonePoint(model,boneB,[0,0,0]);
      // Place the committed enemy capsule on the weapon path for the focused Node checks.
      target.bytes[68]=1;target.float(72,.15);
      for(let i=0;i<3;i++){target.float(256+4*i,a[i]);target.float(268+4*i,b[i]);}
     };
     const parameter=new DataView(params.buffer,params.byteOffset,params.byteLength),base=Number(parameter.getBigUint64(24,true));
     const threshold=parameter.getInt32(base+100,true),gain=parameter.getInt16(base+380,true);
     globals.word(0x7b93da,threshold-gain);
     globals.word(0x7b92c8,2);globals.word(0x80352e,2);
     const baseline=actors.size;
     callback(actor,clock);assert.equal(actor.u16(36),15);
     globals.word(0x80352e,0);
     const clips=new Set<number>();let queued=false;
     for(let tick=0;tick<180&&actor.u16(36)===15;tick++){
      const sample={...clock};
      const model=actor.model!,channel=model.channels[0]!;
      if(channel.clip===110&&(channel.commands&0xe00000)&&!effectsPlayed.length){
       commitContact(enemy,sample);
      }
      callback(actor,sample);
      globals.word(0x80352e,0);
      clips.add(channel.clip);
      if(tick===0){
       const trail=[...actors.ordered()].find(a=>a.id===279) as NativePoolActor;
       assert.equal(trail.model!.parent,actor.model);assert.equal(trail.model!.i16(224),0);assert.equal(trail.physics,null);
      }
      for(const part of actors.ordered())if(part.model){motion.update(part.model as NativeActorModel,sample);part.model.flags&=~0x1000;}
      if(hitKinds.length===1&&effectsPlayed.length===0){
       enemies.updateControllers(2,sample,pose,motion);
       placement.place(enemy,[model.position[0]+15,model.position[1],model.position[2]],0);
      }
      if(!queued&&channel.commands&0x1000){queued=true;globals.word(0x80352e,2);}
     }
     assert.deepEqual([...clips],[110,111]);assert.equal(actor.u16(36),0);
     assert.equal(actors.size,baseline);assert.ok(attackCues.includes(118)&&attackCues.includes(119));
     assert.deepEqual(hitKinds,[15]);assert.deepEqual(effectsPlayed,[122]);assert.ok(particles.uses(resources.effects.get(NATIVE_SCISSOR_EFFECT)!));
     assert.ok(enemy.workView.getInt16(190,true)===23&&attackCues.includes(111));
     enemies.updateControllers(0,{...clock},pose,motion);
     assert.equal(enemy.workView.getInt16(80,true),enemyHp-parameter.getInt32(base+64,true));
     assert.equal(globals.readWord(0x7b93d8,true),3);assert.equal(globals.readWord(0x7b93da,true),threshold);
     assert.equal(new DataView(hud.jeno.buffer).getInt32(40,true),3);assert.equal(hud.jeno[52],1);
     const hudLabel=(at:number)=>new TextDecoder().decode(ui.get(new DataView(hud.jeno.buffer).getInt32(at,true)).bytes.subarray(144,208)).split('\0')[0];
     assert.equal(hudLabel(16),'fl_add_odd');assert.equal(hudLabel(20),'fl_max');assert.match(hudLabel(24),/^fl_in_[1-5]$/);
     playerUpdate.rechargeAlternateGauge();assert.equal(globals.readWord(0x7b93da,true),threshold);
     assert.ok(enemies.offerScissorHit(enemy,[...actor.model!.position],[...enemy.model!.position],10,16));
     enemies.updateControllers(2,{...clock},pose,motion);
     assert.equal(enemy.workView.getInt16(190,true),47);assert.equal(effectsPlayed.at(-1),122);
     enemies.updateControllers(0,{...clock},pose,motion);
     assert.equal(enemy.workView.getInt16(80,true),enemyHp-parameter.getInt32(base+64,true)-10);
     enemies.discard(enemy);
     const onlyPlayerParts=actors.size;
     globals.word(0x7b92f4,0x40);globals.word(0x80352e,0x40);
     callback(actor,{...clock});assert.equal(actor.u16(36),18);
     globals.word(0x80352e,0);
     let displacement=0;
     for(let tick=0;tick<90&&actor.u16(36)===18;tick++){
      const sample={...clock};actor.physics!.pendingMovement.fill(0);
      callback(actor,sample);
      if(tick===0){
       const trail=[...actors.ordered()].find(a=>a.id===298) as NativePoolActor;
       assert.equal(trail.model!.parent,actor.model);assert.equal(trail.model!.channels[0]!.clip,0);
       assert.equal(actor.model!.channels[0]!.clip,20);assert.equal(actor.stageFlags&1,1);
      }
      displacement+=Math.hypot(...actor.physics!.pendingMovement);
      for(const part of actors.ordered())if(part.model){motion.update(part.model as NativeActorModel,sample);part.model.flags&=~0x1000;}
     }
     assert.equal(actors.size,onlyPlayerParts);assert.equal(actor.u16(36),0);assert.ok(displacement>0);
     assert.ok(attackCues.includes(130)&&attackCues.includes(832));
     globals.byte(0x7b9360,4); // Hold the authored unlimited-battery rule during the three-stage focus test.
     const chargeFrames=(held:boolean,pressed=false,before?:(clock:NativeWorldClock)=>void)=>{
      globals.word(0x80352c,held?2:0);globals.word(0x80352e,pressed?2:0);
      const sample={...clock};before?.(sample);callback(actor,sample);
      for(const part of actors.ordered())if(part.model){motion.update(part.model as NativeActorModel,sample);part.model.flags&=~0x1000;}
     };
     const stages=new Set<number>();chargeFrames(true,true);
     for(let tick=0;tick<480&&actor.workView.getInt16(154,true)<3;tick++){
      chargeFrames(true);stages.add(actor.workView.getInt16(154,true));
     }
     assert.deepEqual([...stages],[0,1,2,3]);
     const visual=[...actors.ordered()].find(a=>a.id===286) as NativePoolActor;
     assert.equal(visual.model!.parent,actor.model);assert.equal(visual.model!.u32(140),0xff185060);
     assert.ok([131,132,133].every(id=>attackCues.includes(id)));
     assert.equal(actor.u16(36),0);
     assert.ok(NATIVE_SCISSOR_CHARGE_AURAS.every(effect=>auraChanges.includes(effect)));
     chargeFrames(false);assert.equal(actor.u16(36),16);assert.equal(actors.owns(visual),false);
     chargeFrames(false);assert.equal(actor.model!.channels[0]!.clip,122);
     assert.ok([...actors.ordered()].some(a=>a.id===285));
     const chargedTarget=await enemies.create(point.data,point.chunk) as NativePoolActor;
     const chargedHp=chargedTarget.workView.getInt16(80,true);
     let chargedHit=false;
     for(let tick=0;tick<180&&actor.u16(36)===16;tick++){
      chargeFrames(false,false,sample=>{
       if(!chargedHit&&actor.model!.channels[0]!.commands&0xe00000)commitContact(chargedTarget,sample);
      });
      if(!chargedHit&&hitKinds.at(-1)===16){
       chargedHit=true;enemies.updateControllers(2,{...clock},pose,motion);
       assert.equal(chargedTarget.workView.getInt16(190,true),47);
       enemies.updateControllers(0,{...clock},pose,motion);
       assert.equal(chargedTarget.workView.getInt16(80,true),Math.max(0,chargedHp-parameter.getInt32(base+240,true)));
       enemies.discard(chargedTarget);
      }
     }
     assert.deepEqual(hitKinds,[15,16]);assert.ok(chargedHit&&attackCues.includes(117));
     assert.equal(actor.u16(36),0);assert.equal(actor.workView.getInt16(154,true),0);
     assert.equal(actors.size,onlyPlayerParts);assert.ok(attackCues.includes(136));
     assert.ok(effectsPlayed.includes(NATIVE_CHARGED_SCISSOR_EFFECT));

     const controlFile=decodeLin(await read('data/_scr/ha/e61_008_002.lin'));
     const freeze=decodeLinInstructionAt(controlFile,505);
     assert.equal(freeze.opcode,0x7030);assert.deepEqual([...freeze.operands],[0,19,0,1,0,0,0,0]);
     const controlVm=new LinMachine(controlFile,{work:b.game.work,flags:b.game.flags});
     const control=new GameplayHost({scriptControl:paused=>playerUpdate.setScriptControl(paused)});
     // 058C70's entry requires two live channels. Supply the second pooled
     // channel for this focused interruption of the alternate form.
     actor.model!.channels[1]??=pool.allocateChannel();
     globals.word(0x80352c,2);actor.workView.setInt16(152,0,true);
     scissors.advanceCharge(actor,clock);
     const liveCharge=[...actors.ordered()].find(a=>a.id===286)!;
     assert.ok(liveCharge&&actors.owns(liveCharge));
     assert.deepEqual(control.execute(freeze,controlVm),{yield:false});
     assert.equal(actor.u16(36),12);assert.equal(actors.owns(liveCharge),false);
     playerUpdate.setScriptControl(false);actor.word(36,0);
     globals.word(0x80352c,0);actor.workView.setInt16(154,3,true);
     const earlierEffects=effectsPlayed.length;
     for(let tick=0;tick<180&&effectsPlayed.length===earlierEffects;tick++)chargeFrames(false);
     assert.equal(effectsPlayed.at(-1),NATIVE_CHARGED_SCISSOR_EFFECT);
     assert.ok(effectsPlayed.length>earlierEffects);
     const trail=[...actors.ordered()].find(a=>a.id===285)!;
     assert.ok(trail&&actors.owns(trail));
     const priorStops=chargedStopsWithLiveTrail.length;
     assert.deepEqual(control.execute(freeze,controlVm),{yield:false});
     assert.equal(actor.u16(36),12);assert.equal(actors.owns(trail),false);
     assert.deepEqual(chargedStopsWithLiveTrail.slice(priorStops),[false]);
     assert.equal(actors.size,onlyPlayerParts);
     playerUpdate.setScriptControl(false);actor.word(36,0);
     actor.workView.setInt16(154,0,true);

     const finisher=await read('data/_dat/chokkin64.bnd'),table=new DataView(finisher.buffer,finisher.byteOffset,finisher.byteLength);
     const styleDamage=table.getInt32(Number(table.getBigUint64(24,true)),true);
     for(const lethal of [false,true]){
      const target=await enemies.create(point.data,point.chunk) as NativePoolActor;
      const gen=target.allocationGeneration,work=target.workView;
      const hp=lethal?styleDamage:styleDamage+20;
      work.setInt16(80,hp,true);
      target.stageFlags|=1; // 0371A0 explicitly clears protection for attack 17.
      const position:WorldPoint=[...target.model!.position];
      assert.equal(enemies.offerFinisherHit(target,gen-1,position,styleDamage),false);
      assert.equal(enemies.offerFinisherHit(target,gen,position,styleDamage),true);
      assert.equal(enemies.offerFinisherHit(target,gen,position,styleDamage),false);
      enemies.updateControllers(2,{...clock},pose,motion);
      assert.equal(target.stageFlags&1,0);
      assert.equal(work.getInt16(190,true),39);
      assert.equal(target.model!.channels[0]!.clip,74);
      assert.equal(work.getInt16(80,true),hp);
      for(let tick=0;tick<5;tick++){
       const sample={...clock};
       enemies.updateControllers(0,sample,pose,motion);
       target.model!.flags&=~0x1000;motion.update(target.model!,sample);
       enemies.updateControllers(2,sample,pose,motion);
       assert.equal(work.getInt16(190,true),39);
       assert.equal(work.getInt16(80,true),lethal?0:20);
       assert.ok(actors.owns(target));
      }
      enemies.releaseFinisherTarget(target,gen-1);
      enemies.updateControllers(0,{...clock},pose,motion);
      assert.equal(work.getInt16(190,true),39);
      enemies.releaseFinisherTarget(target,gen);
      enemies.updateControllers(0,{...clock},pose,motion);
      assert.equal(work.getInt16(190,true),lethal?28:26);
      if(!lethal)enemies.discard(target);
      else {
       for(let tick=0;tick<180&&actors.owns(target);tick++){
        const sample={...clock};
        enemies.updateControllers(0,sample,pose,motion);
        target.model!.flags&=~0x1000;motion.update(target.model!,sample);
        enemies.updateControllers(2,sample,pose,motion);
       }
       assert.equal(actors.owns(target),false);
       assert.deepEqual(finisherDefeats,[target]);
      }
     }
     const bloodLabel=hudLabel(24);
     hud.drainAlternateGauge(74);
     assert.equal(hudLabel(20),'fl_down_004');assert.equal(hudLabel(24),bloodLabel);
     const hudState=new DataView(hud.jeno.buffer);
     const scissorsMovie=ui.get(hudState.getInt32(16,true));
     const visible=(name:string)=>scissorsMovie.names.get(name)?.v.getUint8(22);
     assert.equal(hudState.getInt32(48,true),3);
     hud.spendAlternateGauge(3,2);
     assert.equal(hudLabel(16),'fl_use_odd');assert.equal(hudLabel(20),'fl_max_down');
     assert.equal(hudState.getInt32(40,true),1);assert.equal(hud.jeno[52],1);
     assert.deepEqual([visible('p_hasami_0_000'),visible('p_hasami_1_000'),visible('p_hasami_2_001'),visible('p_hasami_3_000_sdw')],[0,1,1,0]);
     scissorsMovie.bytes[6]=1; // Completion of the existing Flash movie.
     hud.advancePlayerHud(params,false);
     assert.equal(hud.jeno[52],0);
     assert.deepEqual([visible('p_hasami_0_000'),visible('p_hasami_1_000'),visible('p_hasami_2_001')],[1,0,0]);
     assert.equal(globals.readWord(0x7b93d8,true),3); // 056300, not CE150, owns gameplay stock.
     globals.byte(0x7b9360,0);
     const [fx,fy,fz]=actor.model!.position;
     const finisherTarget=await enemies.create(point.data,point.chunk) as NativePoolActor;
     placement.place(finisherTarget,[fx+.3,fy,fz],0);
     await checkPlayerFinisher(finisherTarget);
     assert.equal(clearedShots,2);
     assert.equal(finisherTarget.workView.getInt16(80,true),15);
     enemies.discard(finisherTarget);
    }
   }
   await Promise.all(musicRequests);
   assert.deepEqual(switchAt,[640,640]);assert.deepEqual(music,[9,52]);assert.deepEqual(overlay,[false,true,false,true]);
   assert.ok(cues[0]>=868&&cues[0]<=872);assert.deepEqual(cues.slice(1),[41,831,42]);
   assert.ok(auraChanges.includes(64));
   // CE520 also tears down a published handle before phase 2 starts its movie.
   b.world.flags=0x100;globals.word(0x802be8,0x20);
   globals.word(0x7b93d0,1);
   assert.equal(change.request(actor),true);change.begin(actor);
   await new Promise<void>(resolve=>setImmediate(resolve));
   assert.ok(ui.textures.size>baseTextures);
   change.cancel(actor);
   assert.equal(ui.textures.size,baseTextures);assert.equal(globals.readWord(0x802be8),0x20);
   assert.equal(b.world.flags,0x100);assert.equal(globals.readWord(0x317d90),0);
   assert.equal(actor.characterId,1);assert.deepEqual(switchAt,[640,640]);
  }finally{
   change.cancel();hud.dispose();ui.dispose();
   for(const c of actors.players.controllers)if(c)enemies.discard(c.actor);
   for(const chaser of actors.players.chasers)if(chaser)factory.releaseAttachments(chaser as NativePoolActor);
   actors.players.chasers.fill(null);
   const player=actors.players.player as NativePoolActor|null;
   if(player){scissors.release(player);factory.releaseAttachments(player);actors.players.player=null;}
   actors.releaseAll();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam alternate battery drains on the common clock and observes refill, pause and shape-change gates',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd');
  const pv=new DataView(params.buffer,params.byteOffset,params.length),base=Number(pv.getBigUint64(24,true));
  const threshold=pv.getInt32(base+104,true),capacity=pv.getInt16(base+780,true),rate=Math.fround(Math.fround(pv.getInt32(base+408+4,true))/60);
  assert.ok(rate>0&&capacity>1&&threshold>rate);
  const {b}=fixture(1,0),g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const update=new NativePlayerUpdate(g,b.game,params,NativeRandom.seeded(0)),actor=new NativePoolActor(0);
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  b.game.nativeBoot.playerModelId=5;g.byte(0x7b93e2,1);g.word(0x7b93d0,2);g.float(0x7b93d4,rate/2);
  g.dword(0x7b93d8,0x23456);actor.workView.setInt16(128,4,true);actor.workView.setInt16(130,64,true);
  update.advanceBattery(actor,clock);
  assert.equal(g.readWord(0x7b93d0),1);assert.equal(g.readFloat(0x7b93d4),threshold);
  assert.equal(actor.workView.getInt16(130,true),32);
  b.world.flags=0x10000000;
  update.advanceBattery(actor,clock);
  assert.equal(g.readFloat(0x7b93d4),threshold);
  assert.equal(actor.workView.getUint32(128,true),0);
  b.world.flags=0;
  actor.word(36,19);
  update.advanceBattery(actor,clock);
  assert.equal(g.readFloat(0x7b93d4),threshold);
  actor.word(36,0);
  g.byte(0x7b9360,4);b.world.flags=0x800000;
  update.advanceBattery(actor,clock);
  assert.equal(g.readWord(0x7b93d0),1);assert.equal(g.readFloat(0x7b93d4),threshold);
  b.world.flags=0;
  update.advanceBattery(actor,clock);
  assert.equal(g.readWord(0x7b93d0),capacity-1);assert.equal(g.readFloat(0x7b93d4),threshold);
  g.byte(0x7b9360,0);g.word(0x7b93d0,0);g.float(0x7b93d4,0);
  update.advanceBattery(actor,clock);
  assert.equal(g.readDword(0x7b93d0),0);assert.equal(g.readFloat(0x7b93d4),0);
  assert.equal(g.readDword(0x7b93d8),0x23456);
 }finally{await reader.close();}
});

test('Steam selector3F refills and locks alternate charge only on entry',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [source,params,maps,events,characters,models]=await Promise.all([
   read('data/_scr/ha/e50_010_001.lin'),read('data/_dat/params64.bnd'),
   ...['maps','event','character','pchr'].map(name=>read(`data/_dat/${name}64.bnd`)),
  ]);
  const tables=new NativeSceneTables(maps,events,characters,models);
  const p=new DataView(params.buffer,params.byteOffset,params.length),base=Number(p.getBigUint64(24,true));
  for(const [grade,file] of [decodeLin(source),readPreparedLin(prepareLinArtifact(source))].entries()){
   const f=fixture(1,0),{b,g,contexts}=f;
   const mem=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const player=new NativePoolActor(0),owners={player:null as NativePoolActor|null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
   const actors=new NativeActorLifecycle(Uint8Array.of(1),[{actor:player,poolIndex:0,stateId:1,work:null}],owners,{stateExit:new Map()});
   const update=new NativePlayerUpdate(mem,b.game,params,NativeRandom.seeded(0),undefined,{actors,motion:new NativeModelMotion(),collision:()=>null});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},read,{create:()=>null,tag:()=>{}},null);
   commands.bindAlternateChargeLock(enabled=>update.setAlternateChargeLock(enabled));
   const [enable,disable]=[261,350].map(pc=>decodeLinInstructionAt(file,pc));
   const apply=(instruction:typeof enable)=>assert.deepEqual(commands.execute(instruction),{yield:false});
   mem.word(0x7b93d8,3);mem.word(0x7b93da,5);mem.byte(0x7b93e0,grade);
   apply(enable);assert.equal(mem.readDword(0x7b93d8),0x50003);
   owners.player=player;player.workView.setUint32(100,0x807,true);
   apply(enable);
   assert.equal(player.workView.getUint32(100,true),0x847);
   assert.equal(mem.readWord(0x7b93d8),p.getUint16(base+352+4*grade,true));
   assert.equal(mem.readWord(0x7b93da),p.getUint16(base+100,true));
   mem.word(0x7b93d8,1);mem.word(0x7b93da,2);
   apply(enable);apply(disable);apply(disable);
   assert.equal(mem.readDword(0x7b93d8),0x20001);
   assert.equal(player.workView.getUint32(100,true),0x807);
   apply(enable);assert.equal(mem.readWord(0x7b93d8),p.getUint16(base+352+4*grade,true));
  }
 }finally{await reader.close();}
});

test('Steam alternate aim publishes a real bone-derived area and checks range, facing and all four corners',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(row=>row.path));
  const [maps,models,effects]=await Promise.all(['maps','pchr','ptcl'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const {b}=fixture(1,0),g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},
   read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player exit')});
  const pose=new NativeModelPose(pool),aiming=new NativePlayerAiming(pool,g),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const map=new NativeMapCollision(await read('data/_map/'+new NativeMapTable(maps).record(17).geometry),1000);
  const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
  try{
   await Promise.all([4,267,274,277].map(id=>resources.model(id)));
   const player=pool.allocate(4,1)!,weapon=pool.allocate(4,1)!;
   player.attachments[2]=weapon;pool.lifecycle.players.player=player;
   g.setAimingWeapon(weapon);g.dword(0x317d74,weapon.serial);g.word(0x7b9372,7);
   g.float(0x802cc4,-4);g.float(0x802ccc,1);g.float(0x802cf4,1);
   const camera=nativeCameraMatrices({eye:[-4,0,1],target:[0,0,1],yaw:0,pitch:0,roll:0,zoom:1,near:.05,far:100,fov:1,
    logicalWidth:960,logicalHeight:544,specialUp:false,shakeTicks:0});
   aiming.initializeTargets();
   assert.deepEqual(aiming.preparePresentation(player,pose,solver,[],clock,{...camera,logicalWidth:960,logicalHeight:544}).packets,[]);
   assert.equal(g.readDword(0x313cf4),2);
   const [marker,background,outline]=g.aimingActors;
   assert.equal(marker!.model!.parent,weapon.model);assert.equal(outline!.model!.parent,weapon.model);
   assert.equal(background!.model!.flags&1,0);
   assert.ok(marker!.f32(72)>0&&marker!.f32(76)>0);
   const [x,y,z]=pose.bonePoint(marker!.model!,2,[0,0,0]),d=.002;
   const origin:WorldPoint=[x,y,z],corners:[WorldPoint,WorldPoint,WorldPoint,WorldPoint]=[
    [x,y,z],[x,y+d,z],[x,y+d,z+d],[x,y,z+d]
   ];
   assert.equal(aiming.intersectsAlternateArea(origin,corners),true);
   assert.equal(aiming.intersectsAlternateArea([x+100,y,z],corners),false);
   assert.equal(aiming.intersectsAlternateArea(origin,[corners[0],corners[3],corners[2],corners[1]]),false);
   assert.equal(aiming.intersectsAlternateArea(origin,[corners[0],corners[1],corners[2],[x,y,z+100]]),false);
   g.dword(0x313cf4,0);assert.equal(aiming.intersectsAlternateArea(origin,corners),false);
  }finally{
   aiming.releaseTargetsNative();pool.lifecycle.players.player=null;
   for(const a of pool.lifecycle.ordered())pool.lifecycle.release(a);
   resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam selector2B places and inspects a real hidden kid through pose, particles and the reward movie',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(row=>row.path));
  const [maps,events,characters,models,effects]=await Promise.all(
   ['maps','event','character','pchr','ptcl'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const tables=new NativeSceneTables(maps,events,characters,models),name='e52_000_001';
  const source=await read('data/_scr/ha/'+name+'.lin');
  for(const [prepared,cancel] of [[false,false],[true,true]] as const){
   const file=prepared?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const command=decodeLinInstructionAt(file,1648),event=690,group=19,flag=1024;
   assert.deepEqual([...command.operands],[0,0x2b,2,178,0,group,4,0]);
   const {b,g,contexts}=fixture(1,0x100000),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   globals.dword(0x802c9c,32);globals.float(0x802ca0,32);globals.float(0x802ca4,1);
   const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
    read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player exit')});
   const map=new NativeMapCollision(await read('data/_map/'+tables.map(17).file),1000);
   const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0),pose=new NativeModelPose(pool);
   const random=NativeRandom.seeded(8),particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random);
   const requests:string[]=[],cues:number[]=[],trophies:number[]=[],released:number[]=[];
   let textures=0,inspection=0,pointChecks=0,rank=0;
   const ui=new NativeUiResources<number>({worldFlags:()=>b.world.flags,resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),
    load:path=>{requests.push(path);return read(path);},
    texture:async bytes=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++textures};},
    releaseTexture:id=>released.push(id),occupied:()=>false});
   const flagged=(id:number)=>!!(b.game.flags[id>>>5]&(1<<(id&31)));
   const kids=new NativeHiddenKids({pool,ui,globals,effects:particles,pose:()=>pose,random,flagged,
    setFlag:id=>writeNativeScriptFlag(b.game.flags,id,1,g),trophy:id=>trophies.push(id),
    pauseDialogue:()=>{inspection++;return ()=>{inspection--;};},
    targeted:(origin,bones)=>{
     pointChecks++;assert.ok(bones.some(p=>p.some((n,i)=>n!==origin[i])));
     return rank===4;
    },
    play:id=>cues.push(id),playAt:(id,p)=>{assert.ok(p.every(Number.isFinite));cues.push(id);}
   });
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>prepared?prepareEventArtifact(await read(path)):read(path),{create:()=>null,tag:()=>{}},null);
   commands.bindObjectResources(resources);commands.bindParticleResources(resources);commands.bindHiddenKids(kids);
   commands.bindObjectPlacement({create:(row,id,bank)=>placement.createObject(pool,row,id,bank),release:a=>actors.release(a),
    motion:()=>assert.fail('Unexpected hidden kid motion dispatch')});
   try{
    await commands.event(event);await commands.placeHiddenKids(command);
    assert.equal(actors.size,0);assert.deepEqual(requests,[]);
    assert.ok(resources.effects.has(121)&&resources.effects.has(170));
    b.world.flags=0;
    assert.deepEqual(commands.execute(command),{yield:true,nextOffset:command.offset});
    await commands.settled();
    assert.deepEqual(commands.execute(command),{yield:false});
    const resource=contexts.events.find(entry=>entry.id===event)!.resource as NativeEventDataResource;
    const task=resource.runtime.tasks.find(t=>t.type===38&&t.group===group)!;
    const actor=task.actors![0] as NativePoolActor;
    assert.ok(actor.stageFlags&2);assert.equal(actor.u16(64),flag);assert.equal(particles.pools.emitterCount,1);
    assert.ok(actor.workView.getFloat32(56,true)>0);
    const player=pool.allocate(actor.id,1)!;actors.players.player=player;
    actor.model!.position.forEach((value,i)=>player.model!.position[i]=value);
    globals.dword(0x313cf4,2);
    globals.float(0x802cc4,23);globals.float(0x802cc8,25);globals.float(0x802ccc,3);
    globals.float(0x802cd0,24);globals.float(0x802cd4,26);globals.float(0x802cd8,2);
    globals.float(0x802ce4,3);globals.byte(0x3173d0,1);globals.byte(0x2e27f0,1);
    const tick=()=>{
     globals.dword(0x802c90,globals.readDword(0x802c90)+1);
     if(actors.owns(actor))actor.update!(actor,clock);
     particles.advanceEmitters(32);particles.advanceParticles(32,1);
     return ui.advanceDisplayPass(0).length+ui.advanceDisplayPass(1).length;
    };
    rank=4;for(let i=0;i<25;i++)tick();
    assert.equal(actor.workView.getFloat32(8,true),25);assert.equal(actor.workView.getUint16(12,true),1);
    assert.ok(cues.includes(27));
    rank=3;tick();assert.equal(actor.workView.getFloat32(8,true),0);
    rank=4;for(let i=0;i<=224;i++)tick();
    assert.equal(inspection,0);assert.equal(b.world.flags&0x10000000,0);assert.equal(actor.stageFlags&2,0);
    tick();
    assert.equal(inspection,1);assert.ok(b.world.flags&0x10000000);assert.equal(actor.stageFlags&2,0);
    assert.ok(pointChecks>224);assert.equal(flagged(flag),false);
    let submissions=0;
    for(let i=0;i<650&&actors.owns(actor);i++){
     submissions+=tick();if(i%4===0)await new Promise<void>(resolve=>setImmediate(resolve));
     if(cancel&&requests.length===2&&ui.textures.size){
      actors.release(actor);break;
     }
    }
    assert.equal(actors.owns(actor),false);
    assert.equal(flagged(flag),!cancel);assert.equal(inspection,0);assert.equal(b.world.flags&0x10000000,0);
    assert.equal(globals.readFloat(0x802cc4),23);assert.equal(globals.readFloat(0x802cd0),24);
    assert.deepEqual(requests,['data/_flash/ha/kids_get.pak','data/_cg/kids_ico_000.btx']);
    if(!cancel){
     assert.ok(submissions>0);assert.deepEqual(trophies,[23]);assert.deepEqual(cues.filter(c=>c!==27),[25,26,1026,1026]);
     assert.deepEqual(commands.execute(command),{yield:true,nextOffset:command.offset});
     await commands.settled();assert.deepEqual(commands.execute(command),{yield:false});
     assert.equal(actors.size,1);
    }
    // Cancellation can finish while the last texture upload is still in flight.
    for(let i=0;i<12&&ui.textures.size;i++)await new Promise<void>(resolve=>setImmediate(resolve));
    assert.equal(ui.textures.size,0);assert.equal(released.length,textures);
   }finally{
    kids.cancel();actors.players.player=null;for(const a of actors.ordered())actors.release(a);ui.dispose();resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam selector25 draws weighted gacha rewards and launches pickups from live Detect hits',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,characters,models,effects]=await Promise.all(
   ['maps','event','character','pchr','ptcl'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const tables=new NativeSceneTables(maps,events,characters,models);
  for(const [name,offset,mapId,difficulty,allowed,persisted] of [
   ['e50_001_001',876,25,0,[50],false],['e50_001_001',876,25,1,[50],false],
   ['e50_001_001',876,25,2,[10],false],['e50_001_001',876,25,2,[10],true],
   ['e99_003_001',174,41,2,[2,6,10],false],['e99_003_001',210,41,2,[28],false],
  ] as const){
   const source=await read('data/_scr/ha/'+name+'.lin');
   const file=difficulty===1?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const command=decodeLinInstructionAt(file,offset),block=readLinArgumentBlock(file,command);
   const p=command.operands,event=p[2]*256+p[3],group=p[4]*256+p[5],flag=p[6]*256+p[7];
   assert.deepEqual([command.opcode,p[1]],[0x7030,0x25]);
   const {b,g,contexts}=fixture(1,0x100000);
   g.random=NativeRandom.seeded(8);
   const random=g.random,initialRandom=random.index;
   const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
    read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player exit')});
   const map=new NativeMapCollision(await read('data/_map/'+tables.map(mapId).file),1000),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const actors=pool.lifecycle,placement=new NativeActorPlacement(()=>map,()=>0,()=>0),motion=new NativeModelMotion();
   const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random),cues:number[]=[],launched:NativePoolActor[]=[];
   const pickups=new NativeWorldPickups(pool,placement,motion,particles,{
    difficulty:()=>difficulty,playerForm:()=>1,roll:random.inclusive,ownsAmmo:()=>true,showPrompt:()=>{},
    grant:()=>assert.fail('Unexpected reward grant'),showReward:()=>assert.fail('Unexpected reward HUD'),
    rejection:{active:()=>false,show:()=>assert.fail('Unexpected refusal'),clear:()=>{}},play:id=>cues.push(id),playPositioned:()=>assert.fail('Unexpected spatial cue'),collectFlag:()=>{}
   });
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>path.endsWith('.ev8')&&difficulty===1?prepareEventArtifact(await read(path)):read(path),{create:()=>null,tag:()=>{}},null);
   commands.bindObjectResources(resources);commands.bindParticleResources(resources);
   commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:a=>actors.release(a),
    motion:()=>assert.fail('Unexpected object motion dispatch')});
   commands.bindPickups({prepare:item=>prepareNativePickup(resources,particles,item),ready:item=>nativePickupAssetsReady(resources,item),
    create:(row,item,flag)=>pickups.create(row,item,flag)});
   commands.bindGacha({difficulty:()=>difficulty,play:id=>cues.push(id),drop:(box,item)=>{
    const actor=pickups.dropFromGacha(item,box,random);
    if(actor)launched.push(actor);
    return actor;
   }});
   const flagged=()=>!!(b.game.flags[flag>>>5]&(1<<(flag&31)));
   try{
    await commands.event(event);
    await commands.placeGacha(command,file);
    assert.equal(actors.size,0);
    assert.equal(random.index,initialRandom);
    b.world.flags=0;
    if(persisted)writeNativeScriptFlag(b.game.flags,flag,1,g);
    const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
    vm.enterBorrowed(command.offset);
    assert.equal(vm.step().kind,'yield');
    await commands.settled();
    assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,block.label.nextOffset);
    assert.equal(random.index,(initialRandom+(difficulty?12002:4001))%521);
    const resource=contexts.events.find(entry=>entry.id===event)!.resource as NativeEventDataResource;
    const actor=resource.runtime.tasks.find(t=>t.type===38&&t.group===group)!.actors![0] as NativePoolActor;
    assert.ok(actor.model?.channels[0]);
    if(persisted){
     assert.equal(actor.update,null);assert.equal(actor.model.channels[0]!.clip,2);assert.deepEqual(cues,[]);
     continue;
    }
    assert.ok((allowed as readonly number[]).includes(actor.workView.getInt32(0,true)));
    actor.word(36,1);actor.word(1370,0);actor.update!(actor,clock);
    assert.equal(actor.u16(36),0);assert.equal(launched.length,0);assert.equal(flagged(),false);
    actor.word(36,1);actor.word(1370,6);actor.update!(actor,clock);
    assert.equal(flagged(),flag!==0);assert.deepEqual(cues,[643]);assert.equal(launched.length,0);
    for(let tick=0;tick<360&&actor.model.channels[0]!.clip!==2;tick++){
     motion.update(actor.model,clock);actor.update!(actor,clock);
    }
    assert.equal(launched.length,1);assert.deepEqual(cues,[643,644]);
    assert.equal(actor.model.channels[0]!.clip,2);
    const item=launched[0];
    assert.equal(item.u16(64),actor.workView.getInt32(0,true));
    assert.deepEqual(item.physics!.position,actor.physics!.position);assert.equal(item.model!.heading,actor.model.heading);
    item.update!(item,clock);item.update!(item,clock);
    assert.equal(item.physics!.verticalVelocity,Math.fround(Math.sqrt(Math.fround(3*item.physics!.gravity))));
    if(item.u16(64)===28){
     const player=pool.allocate(item.id,1)!;actors.players.player=player;
     item.model!.position.forEach((value,i)=>player.model!.position[i]=value);
     player.workView.setUint32(100,0x100,true);
     item.update!(item,clock);pickups.activate(player);
     assert.deepEqual(cues,[643,644,894]);assert.ok(item.stageFlags&0x10);
     actors.players.player=null;
    }
   }finally{
    pickups.finish();for(const actor of actors.ordered())actors.release(actor);resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam aiming uses the SKILL64 modifiers, sprint input and a live EVENT634 target', {skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,characters,models,effects,params,skillFile]=await Promise.all(
   ['maps','event','character','pchr','ptcl','params','skill'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const {b}=fixture(1,0),game=b.game,skills=new NativeSkillValues(skillFile);
  const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const tables=new NativeSceneTables(maps,events,characters,models);
  const collision=new NativeMapCollision(await read('data/_map/'+tables.map(101).file),1000);
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const prepare=new NativeCharacterPreloader(characters,resources,state);
  const placement=new NativeActorPlacement(()=>collision,()=>0,()=>0);
  const owners={player:null as NativePoolActor|null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
  const pool=new NativeActorPool(resources,owners,{worldFlags:()=>0,scale:()=>1,stateExit:new Map(),
   releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
  const stop=()=>assert.fail('Unexpected player creation callback');
  const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>0,initialPosition:()=>[0,0,0],
   modelVisibility:()=>0,preload:id=>prepare.prepare(id),enterState1:stop,motionBanks:stop,camera:stop,update:stop});
  const random=NativeRandom.seeded(7),cues:number[]=[];
  const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,current:()=>true,collision:()=>collision,
   loadTuning:()=>read('data/_dat/enemy64.bnd'),async loadAi(){
    const inputs=await Promise.all(['Choice','Char','Action'].map(k=>read('data/_dat/AIData'+k+'Tbl64.bnd')));
    return {selection:new NativeAiSelection(inputs[0],inputs[1],inputs[2]),random,difficulty:()=>0,levelSetting:()=>0,maximumHealth:()=>3,scanDisabled:()=>false};
   }});
  try{
   await prepare.prepare(1);
   const actor=factory.createResidentCharacter(1)!,model=actor.model!,body=actor.physics!;
   bindNativePlayerMotionBanks(pool,actor,characters,1);
   const tick={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   let sprint=false;
   const update=new NativePlayerUpdate(g,game,params,random,undefined,{
    actors:pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
    updateWeaponCounter:()=>{},aimInput:{poll:()=>{},rawType:()=>0},skillValues:()=>skills,
    aimSprintHeld:()=>sprint,playAimCue:id=>cues.push(id),
   });
   update.bindPose(new NativeModelPose(pool));
   owners.player=actor;game.nativeBoot.playerModelId=1;game.work[22]=6;
   actor.word(36,12);model.channels[1]=pool.allocateChannel()!;model.channels[1].clip=25;
   actor.workView.setInt32(248,-1,true);
   actor.workView.setFloat32(80,-80,true);actor.workView.setFloat32(84,80,true);
   actor.workView.setFloat32(88,10,true);
   g.word(0x7b92c4,1);g.word(0x80352c,0x41);
   g.float(0x7ebc00,1);g.float(0x7b9304,1);g.float(0x7b9308,1);
   g.float(0x803524,Math.PI/4);g.float(0x803528,128);
   for(const [mask,factor] of [[0,1],[3<<18,1.75],[3<<20,.25],[15<<18,1]]){
    model.heading=body.heading=0;g.float(0x2e4500,0);g.dword(0x7b93f4,mask);
    update.update(actor,tick);
    assert.ok(Math.abs(g.readFloat(0x2e4500)+Math.sqrt(50)*factor)<.00001);
    assert.ok(Math.abs(model.heading+Math.sqrt(50)*factor*Math.PI/180)<.00001);
    assert.equal(body.heading,model.heading);
   }
   g.dword(0x7b93f4,1<<22);
   g.float(0x803528,0);g.float(0x803520,64);
   update.update(actor,tick);
   assert.equal(model.channels[0]?.speed,32);
   sprint=true;g.word(0x80352c,1);
   update.update(actor,tick);
   assert.equal(model.channels[0]?.speed,48);
   g.dword(0x7b93f4,0);
   update.update(actor,tick);
   assert.equal(model.channels[0]?.speed,32);

   const row=new NativeEventFile(await read('data/_evt/'+tables.event(634).file)).placements().find(p=>p.type==='character'&&p.group===2)!;
   await prepare.prepare(tables.characterByName(row.name).id);
   const target=await enemies.create(row.data,row.chunk) as NativePoolActor;
   const to=target.model!.position,from:WorldPoint=[to[0],to[1]-1.5,to[2]-.25];
   placement.place(actor,from,0);
   from.forEach((value,axis)=>g.float(0x2e4418+4*axis,value));
   g.float(0x2e4430,Math.PI/2);g.float(0x2e44ec,0);g.float(0x2e440c,0);
   g.dword(0x2e43e4,500);g.dword(0x7b93f4,1<<23);g.float(0x803520,0);
   const upper=model.channels[1],ready=()=>{actor.word(36,11);upper.clip=0;upper.flags=0;update.update(actor,tick);};
   ready();
   assert.equal(actor.workView.getUint32(100,true)&0x40000000,0x40000000);
   assert.equal(model.heading,Math.fround(Math.PI/2));assert.equal(body.heading,model.heading);
   assert.ok(Math.abs(g.readFloat(0x2e4500)+Math.atan2(to[2]-model.position[2],1.5)*180/Math.PI)<.0001);
   upper.flags|=1;update.update(actor,tick);
   assert.equal(actor.u16(36),12);assert.equal(model.heading,Math.fround(Math.PI/2));
   g.word(0x7b9372,6);ready();
   assert.equal(actor.workView.getUint32(100,true)&0x40000000,0);
   assert.equal(g.readFloat(0x2e4500),-10);
   g.float(0x2e44ec,.5);upper.flags|=1;update.update(actor,tick);
   assert.equal(model.heading,.5);assert.equal(body.heading,.5);
   g.word(0x7b9372,0);g.dword(0x2e43e4,100);ready();
   assert.equal(actor.workView.getUint32(100,true)&0x40000000,0);
   g.dword(0x2e43e4,500);g.dword(0x7ebbc4,4);ready();
   assert.equal(actor.workView.getUint32(100,true)&0x40000000,0);
   g.dword(0x7ebbc4,0);
   g.word(0x7b9372,0);target.workView.setInt16(80,0,true);ready();
   assert.equal(actor.workView.getUint32(100,true)&0x40000000,0);
   assert.equal(g.readFloat(0x2e4500),-10);
   assert.deepEqual(cues,[109,109,109,109,109]);
  }finally{
   for(const controller of owners.controllers)if(controller)enemies.discard(controller.actor);
   pool.lifecycle.clearPlayers();pool.lifecycle.releaseAll();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam 704D puzzle clears run real object motion and Flash through the common modal owner',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),paths=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,characters,models,effects,params]=await Promise.all(
   ['maps','event','character','pchr','ptcl','params'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const tables=new NativeSceneTables(maps,events,characters,models);
  for(const [name,group,mapId,offset,persisted,prepared,cancel] of [
   ['e52_005_001',6,59,1397,false,false,false],['e51_003_001',4,34,773,false,true,false],
   ['e51_003_001',4,34,773,true,false,false],['e52_005_001',6,59,1397,false,true,true],
  ] as const){
   const source=await read('data/_scr/ha/'+name+'.lin');
   const file=prepared?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const instructions=decodeLinInstructions(file),command=instructions.find(c=>c.offset===offset)!;
   const event=command.operands[0]*256+command.operands[1],mode=command.operands[4];
   assert.equal(command.opcode,0x704d);
   const spawn=instructions.find(c=>c.opcode===0x701d&&c.operands[3]===group)!;
   const map=new NativeMapCollision(await read('data/_map/'+tables.map(mapId).file),1000);
   const {b,g,contexts}=fixture(1,0x100000),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
    read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const players={player:null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
   const pool=new NativeActorPool(resources,players,{worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),
    releasePlayerAttachments:()=>assert.fail('Unexpected player exit')});
   const actors=pool.lifecycle,motion=new NativeModelMotion(),placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{const source=await read(path);return prepared?prepareEventArtifact(source):source;},{create:()=>null,tag:()=>{}},null);
   commands.bindObjectResources(resources);commands.bindParticleResources(resources);
   commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:a=>actors.release(a),
    motion:()=>assert.fail('Unexpected object motion dispatch')});
   const input=new NativeCameraInput(globals,()=>0,{frame:0,sampledFrame:0,x:1,y:1,width:2,height:2,sensitivity:5,captured:false},null);
   const camera=new NativePlayerCamera(globals,players,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>2,input);
   let textures=0,released=0,resets=0,interruptions=0;
   const cues:number[]=[],hud:boolean[]=[],modal:string[]=[];
   const ui=new NativeUiResources<number>({worldFlags:()=>b.world.flags,resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),
    load:read,texture:async bytes=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++textures};},
    releaseTexture:()=>{released++;},occupied:()=>false});
   const flash=new NativeLinFlash(ui,globals,params,async path=>paths.has(path),{
    interruptWorldCamera:()=>{interruptions++;},pauseOneShot:()=>assert.fail('Flash duplicated the dialogue lease'),
    playCue:id=>cues.push(id)
   });
   flash.bindPuzzle({
    owns:a=>actors.owns(a),release:a=>actors.release(a),focus:a=>camera.focusPuzzleObject(a),resetView:()=>{resets++;},
    lock:()=>{
     b.world.flags|=0x8008010;modal.push('lock');
     return cancelled=>{b.world.flags&=~0x8008010;modal.push(cancelled?'cancel':'unlock');};
    },
    pauseDialogue:()=>{
     globals.byte(0x76709a,1);globals.dword(0x76075c,0x60000);modal.push('pause');
     return ()=>{globals.byte(0x76709a,0);globals.dword(0x76075c,0x20000);modal.push('resume');};
    },
    hud:visible=>hud.push(visible),
   });
   commands.bindPuzzleClear((actor,mode)=>flash.beginPuzzleClear(actor,mode));
   try{
    globals.dword(0x802c9c,32);
    await commands.event(event);await commands.prepassHandlers.get(0x701d)!(spawn);
    b.world.flags=0;commands.execute(spawn);await commands.settled();commands.execute(spawn);
    const resource=contexts.events.find(entry=>entry.id===event)!.resource as NativeEventDataResource;
    const task=resource.runtime.tasks.find(t=>t.type===38&&t.group===group)!;
    const actor=task.actors![task.records.findIndex(r=>(r[10]|r[11]<<8)===command.operands[3])] as NativePoolActor;
    assert.ok(actor.model?.channels[0]);
    const [x,y,z]=actor.model.position;
    if(persisted)globals.dword(0x7b9360,0x20);
    globals.float(0x802cc4,123);
    b.world.flags|=0x10000000;
    assert.deepEqual(commands.execute(command),{yield:true,nextOffset:command.offset});
    assert.equal(flash.blocksDispatch,false);assert.deepEqual(modal,[]);
    b.world.flags&=~0x10000000;
    assert.deepEqual(commands.execute(command),{yield:true});
    assert.equal(!!(globals.readDword(0x7b9360)&0x20),mode===1);
    const opacities:number[]=[];
    let stopTick=-1,geometry=0,hitMotion=false;
    for(let tick=0;tick<1500&&flash.blocksDispatch;tick++){
     flash.advance();
     if(flash.puzzleCapture){
      const opacity=flash.puzzleCapture.opacity;
      opacities.push(opacity);
      if(opacity===1){
       assert.deepEqual([0x802cd0,0x802cd4,0x802cd8].map(at=>globals.readFloat(at)),[x,y,Math.fround(z+.25)]);
       assert.equal(globals.readFloat(0x802cbc),1);
       if(cancel){flash.clear();break;}
      }
     }
     if(actors.owns(actor)){
      const model=actor.model!;
      if(model.channels[0]!.clip===1&&model.flags&0x10)hitMotion=true;
      motion.update(model,clock);
      if(hitMotion&&model.channels[0]!.flags&1)stopTick=tick;
     }
     ui.advanceDisplayPass(0);ui.advanceDisplayPass(1);
     geometry+=flash.modalEventWork().length;
     if(mode&&tick%8===0)await new Promise<void>(resolve=>setImmediate(resolve));
    }
    assert.equal(flash.blocksDispatch,false);
    if(cancel){
     assert.equal(globals.readFloat(0x802cc4),123);
     assert.equal(flash.puzzleCapture,undefined);
     assert.equal(actors.owns(actor),true);
     assert.equal(globals.readDword(0x769ddc),0);
     assert.deepEqual(modal,['lock','pause','resume','cancel']);
     assert.deepEqual(hud,[false,true]);
     assert.deepEqual(cues,[]);
     continue;
    }
    assert.ok(hitMotion&&stopTick>=0);
    assert.equal(actors.owns(actor),false);
    assert.deepEqual(opacities,persisted?[]:[0,...Array.from({length:64},(_,i)=>(64-i)/64)]);
    assert.equal(flash.puzzleCapture,undefined);
    assert.deepEqual(cues,mode===0?[1031]:persisted?[30,1031]:[1031,30]);
    assert.deepEqual(hud,[false,true]);
    assert.deepEqual(modal,['lock','pause','resume','unlock']);
    assert.equal(b.world.flags&0x8008010,0);
    assert.equal(resets,persisted?0:1);assert.equal(interruptions,mode);
    assert.equal(globals.readByte(0x76709a),0);
    assert.equal(geometry>0,mode===1);
    for(let i=0;i<6;i++)flash.advance();
    assert.equal(ui.textures.size,0);assert.equal(released,textures);
    assert.throws(()=>commands.execute(command),/A2080 puzzle object/);
   }finally{
    flash.clear();ui.dispose();for(const actor of actors.ordered())actors.release(actor);resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam 702E runs every authored power switch through the common actors, lighting and particles',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path),available=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,characters,models,effects,params,kotodama]=await Promise.all(
   ['maps','event','character','pchr','ptcl','params','kotodama'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const tables=new NativeSceneTables(maps,events,characters,models),mapTable=new NativeMapTable(maps);
  const {b,g,contexts}=fixture(1,0);
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
   read,async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player exit')});
  const publisher=new NativeMapPublisher(b.memory,params,{enabled:false}),pose=new NativeModelPose(pool),motion=new NativeModelMotion();
  const memory=new DataView(b.memory.buffer,b.memory.byteOffset,b.memory.length),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const cues:number[]=[],emitters:{id:number;point:WorldPoint;handle:ReturnType<NativeBpeRuntime<unknown>['start']>}[]=[];
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));
  const scale=():[number,number,number]=>[0,2,4].map(i=>memory.getUint16(0x7ec252-0x760750+i,true)) as [number,number,number];
  const placement=new NativeActorPlacement(()=>publisher.active?.collision??null,()=>0,()=>0,undefined,{
   readScales:scale,setScales:(a,d,f)=>publisher.setLightingScales(a,d,f),
   setFlag:id=>writeNativeScriptFlag(b.game.flags,id,1,g),cue:id=>cues.push(id),
   bonePoint:(model,bone)=>pose.bonePoint(model,bone,[0,0,0]),
   effect:(id,point,heading)=>{
    const handle=particles.start(resources.effects.get(id)!,point,heading);
    emitters.push({id,point,handle});return handle;
   },
  });
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   async path=>prepareEventArtifact(await read(path)),{create:()=>null,tag:()=>{}},null);
  commands.bindObjectResources(resources);commands.bindParticleResources(resources);
  commands.bindObjectPlacement({create:(row,id,bank)=>placement.createObject(pool,row,id,bank),release:a=>pool.lifecycle.release(a),
   motion:()=>assert.fail('Unexpected motion command')});
  try{
   for(const [name,expected,persisted] of [['e43_000_000',571,false],['e43_001_000',571,true],['e50_007_001',408,false],['e65_002_003',408,false]] as const){
    const file=readPreparedLin(prepareLinArtifact(await read('data/_scr/ha/'+name+'.lin')));
    const instructions=decodeLinInstructions(file),command=instructions.find(c=>c.opcode===0x702e)!;
    const id=instructions.find(c=>c.opcode===0x7021)!.operands[1],record=mapTable.record(id);
    const source=await read('data/_map/'+record.geometry),collision=new NativeMapCollision(source,1000);
    publisher.publish(record,{id,source,collision,geometry:decodeBnmMap(source,true),textures:[]});
    const p=command.operands,event=p[0]*256+p[1],flag=p[4]*256+p[5],mask=1<<(flag&31),flagged=()=>!!(b.game.flags[flag>>>5]&mask);
    if(persisted)writeNativeScriptFlag(b.game.flags,flag,1,g);
    b.world.flags=0x100000;
    await commands.event(event);await commands.prepassHandlers.get(command.opcode)!(command);
    assert.equal(pool.lifecycle.size,0);
    for(const id of [expected,260,261])assert.ok(resources.models.has(id));
    for(const id of [44,45])assert.ok(resources.effects.has(id));
    b.world.flags=0;
    assert.deepEqual(commands.execute(command),{yield:true,nextOffset:command.offset});
    await commands.settled();
    assert.deepEqual(commands.execute(command),{yield:false});
    const actors=[...pool.lifecycle.ordered()] as NativePoolActor[];
    assert.deepEqual(actors.map(a=>a.id).sort((a,b)=>a-b),[260,261,expected]);
    const [red,green]=[260,261].map(id=>actors.find(a=>a.id===id)!);
    const panel=actors.find(a=>a.id===expected)!;
    assert.equal(panel.workView.getInt32(12,true),flag);
    assert.equal(panel.physics!.flags&0x8000,0x8000);
    const simulate=()=>{
     panel.update!(panel,clock);
     for(const actor of [red,green])if(!(actor.model!.flags&1)){
      motion.update(actor.model!,clock);actor.model!.flags&=~0x1000;pose.evaluate(actor.model!,clock);
     }
     particles.advanceEmitters(32);particles.advanceParticles(32,1);
    };
    simulate();simulate();
    assert.equal(red.model!.flags&1,Number(persisted));assert.equal(green.model!.flags&1,Number(!persisted));
    assert.equal(emitters.at(-1)?.id,persisted?45:44);
    assert.deepEqual(emitters.at(-1)?.point,pose.bonePoint((persisted?green:red).model!,2,[0,0,0]));
    if(persisted){
     assert.equal(cues.length,1);assert.equal(panel.flags&0x1000,0);assert.equal(panel.workView.getUint8(44),3);
    }else{
     const flash=name==='e50_007_001'||name==='e65_002_003';
     if(flash)publisher.setLightingScales(35,55,75);
     const before=cues.length;
     panel.word(1368,1);panel.word(1370,0);simulate(); // Ordinary impact does not activate.
     assert.equal(flagged(),false);assert.equal(panel.u16(1368),0);assert.equal(cues.length,before);
     if(name==='e50_007_001'){
      const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
      const data=new NativeKotodamaReset(kotodama);data.reset(b.game);
      const impactCues:number[]=[];
      const shots=new NativePlayerShots(pool,globals,data,particles,placement,id=>impactCues.push(id),id=>impactCues.push(id));
      await Promise.all([resources.model(4),resources.model(256),shots.prepare()]);
      const weapon=pool.allocate(4,1)!,probe=globals.aimingBody=pool.allocateBody()!,target=panel.physics!;
      try{
       weapon.word(1370,6);probe.halfX=.1;
       const volumes={count:0,ends:new Float32Array(panel.bytes.buffer,256,46*6),radii:new Float32Array(panel.bytes.buffer,72,46)};
       const shapes=Array.from({length:target.u32(1584)},(_,i)=>({
        boneA:target.i16(112+4*i),boneB:target.i16(114+4*i),radius:target.f32(1400+4*i),
        localA:target.point(296+24*i),localB:target.point(308+24*i),
       }));
       refreshNativeActorBounds(panel,{shapes:()=>shapes,volumes:()=>volumes,
        evaluatePose:()=>pose.evaluate(panel.model!,clock),bonePosition:(_model,bone,out,offset)=>pose.bonePosition(panel.model!,bone,out,offset)});
       panel.bytes[68]=volumes.count;
       const muzzle:WorldPoint=[volumes.ends[0]-.2,volumes.ends[1],(volumes.ends[2]+volumes.ends[5])/2];
       muzzle.forEach((value,axis)=>{
        globals.float(0x317340+4*axis,value);
        globals.float(0x317350+4*axis,value+(axis===0?2:0));
       });
       globals.byte(0x317360,1);
       globals.float(0x317388,data.value(88)*.01);globals.float(0x3173a8,data.value(152)*.001);
       shots.fire(weapon,false,pose,clock);
       const projectile=pool.actors.find(a=>a.serial&&a.id===256)!;
       projectile.update!(projectile,clock);
       const solver=new NativeBodySolver(new NativeBodyFloorProbe(collision,0),nativePhysicsBootConfiguration());
       shots.collide(solver,[target],clock,{game:b.game,enemies:{offerStandardHit:()=>assert.fail('Power switch was treated as an enemy')}});
       assert.equal(shots.active,false);assert.equal(panel.u16(1370),6);assert.ok(panel.i16(1368)>0);
       assert.deepEqual(impactCues,[91,100]);
      }finally{shots.clear();pool.releaseBody(probe);pool.lifecycle.release(weapon);}
     }else{panel.word(1368,1);panel.word(1370,6);}
     simulate();
     assert.equal(flagged(),true);assert.equal(panel.flags&0x1080,0);assert.equal(cues.length,before+1);
     assert.equal(cues.at(-1),620);
     if(flash){
      assert.deepEqual(scale(),[90,90,90]);
      for(let tick=0;tick<5;tick++)simulate();
      assert.deepEqual(scale(),[35,55,75]);
      const sawRamp:number[]=[];
      for(let tick=0;tick<100&&panel.workView.getUint8(44)!==3;tick++){
       simulate();
       if(panel.workView.getUint8(44)===2)sawRamp.push(scale()[0]);
      }
      assert.ok(sawRamp.includes(8)&&sawRamp.includes(96));
     }
     simulate();
     assert.deepEqual(scale(),[100,100,100]);
     assert.equal(panel.workView.getUint8(44),3);
     assert.equal(red.model!.flags&1,1);assert.equal(green.model!.flags&1,0);
     assert.equal(emitters.at(-1)?.id,45);
    }
    assert.ok(emitters.at(-1)?.handle?.alive());
    pool.lifecycle.releaseAll();
    assert.equal(pool.lifecycle.size,0);assert.equal(pool.modelBusy.some(Boolean),false);assert.equal(pool.bodyBusy.some(Boolean),false);
    for(let tick=0;tick<120&&particles.pools.emitterCount;tick++){particles.advanceEmitters(32);particles.advanceParticles(32,1);}
    assert.equal(particles.pools.emitterCount,0);
   }
  }finally{pool.lifecycle.releaseAll();await contexts.pop();resources.dispose();}
 }finally{await reader.close();}
});

test('Steam 7045 registers real POST_OBJ interaction blocks and decorative markers',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(name:string)=>reader.bytes(name),available=new Set(reader.index.assets.map(a=>a.path));
  const [maps,events,models,effects,lin,unfreezeLin,params]=await Promise.all([
   ...['maps','event','pchr','ptcl'].map(name=>`data/_dat/${name}64.bnd`),'data/_scr/ha/e61_008_002.lin','data/_scr/ha/e41_000_000.lin','data/_dat/params64.bnd',
  ].map(read));
  const file=readPreparedLin(prepareLinArtifact(lin)),tables=new NativeSceneTables(maps,events,events,models);
  const sites=decodeLinInstructions(file).filter(c=>c.opcode===0x7045);
  const interaction=sites[0],decor=sites.find(c=>c.operands[4]===0x27&&c.operands[5]===0x10)!;
  assert.equal(interaction.offset,475);assert.ok(decor);
  const {b,g,h,contexts}=fixture(1,0x100000,{},async()=>lin);await contexts.pop();
  h.commit([61,8,2],file);contexts.attachCurrent(file);
  const memory=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},read,
   async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player state exit')});
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(79).file),1000),placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
  const actors=pool.lifecycle,particles=new NativeBpeRuntime(NativeRandom.seeded(0)),hud:boolean[]=[];
  let prompts=0,ready=false,coordinates:readonly[number,number,number]=[61,8,2];
  const motion=new NativeModelMotion(),update=new NativePlayerUpdate(memory,b.game,params,NativeRandom.seeded(0),undefined,{actors,motion,collision:()=>map});
  update.bindPose(new NativeModelPose(pool));
  const scriptControl=(paused:boolean,changeHud:boolean)=>{update.setScriptControl(paused);if(changeHud)hud.push(!paused);};
  const gameplay=new GameplayHost({scriptControl});
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   async path=>prepareEventArtifact(await read(path)),{create:()=>null,tag:()=>{}},null);
  commands.bindObjectResources(resources);commands.bindParticleResources(resources);
  commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:a=>actors.release(a),motion:()=>assert.fail('Unexpected motion request')});
  commands.bindStoryPlacement((actor,entry,asset)=>bindNativeStoryObject(actor,entry,{
   actors,globals:memory,marker:position=>particles.start(asset,[...position],0),prompt:()=>{prompts++;},
   currentCoordinates:()=>coordinates,begin:()=>update.setScriptActorCallbacks(3,true),ready:()=>ready,
   endPreparation:()=>update.setScriptActorCallbacks(3,false),
   activate:entry=>contexts.callStoryObject(entry.depth,entry.offset,paused=>scriptControl(paused,true)),
   writeFlag:id=>writeNativeScriptFlag(b.game.flags,id,1,g),
  }));
  try{
   await commands.event(847);
   for(const site of [interaction,decor])await commands.prepassHandlers.get(0x7045)!(site);
   assert.equal(actors.placedCount,0);assert.equal(particles.pools.emitterCount,0);
   await resources.model(1);b.world.flags=0;
   const flag=639;b.game.flags[flag>>>5]|=1<<(flag&31);
   assert.deepEqual(commands.execute(interaction),{yield:false});assert.equal(actors.placedCount,0);
   b.game.flags[flag>>>5]&=~(1<<(flag&31));
   assert.deepEqual(commands.execute(interaction),{yield:true,nextOffset:475});await commands.settled();
   assert.deepEqual(commands.execute(interaction),{yield:false,nextOffset:521});
   const interactive=([...actors.ordered()] as NativePoolActor[]).find(a=>a.workView.getInt32(12,true)===639)!;
   assert.ok(interactive.update);assert.equal(interactive.workView.getUint32(8,true),487);
   assert.ok(particles.pools.emitterCount>0);
   const player=pool.allocate(1,1)!;actors.players.player=player;b.game.nativeBoot.playerModelId=1;memory.word(0x7b92d0,32);
   player.model!.channels[1]=pool.allocateChannel();
   const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,
    host:{execute:(c,m)=>commands.execute(c,m)??gameplay.execute(c,m)}},h,async()=>lin);
   const parentPc=session.machine.pc;
   player.workView.setUint32(100,0x100,true);
   const target=player.model!,[x,y,z]=interactive.model!.position;
   [target.position[0],target.position[1],target.position[2]]=[x-1,y,z];target.heading=0;
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   interactive.update!(interactive,clock);assert.equal(prompts,1);
   memory.word(0x80352e,32);coordinates=[61,8,3];
   interactive.update!(interactive,clock);assert.equal(interactive.workView.getUint8(32),1);
   coordinates=[61,8,2];interactive.update!(interactive,clock);assert.equal(interactive.workView.getUint8(32),2);
   interactive.update!(interactive,clock);assert.equal(h.depth,7);
   assert.equal(b.game.flags[flag>>>5]>>>(flag&31)&1,0);
   const remove=decodeLinInstructionAt(file,497);assert.equal(remove.opcode,0x7031);
   assert.ok(interactive.disposePlacement);
   ready=true;interactive.update!(interactive,clock);assert.equal(h.depth,6);
   assert.equal(session.machine.pc,487);assert.equal(b.game.flags[flag>>>5]>>>(flag&31)&1,1);
   assert.equal(session.update(32)?.kind,'yield');assert.deepEqual(hud,[false]);
   assert.equal(b.world.flags&0x8000000,0x8000000);assert.equal(player.u16(36),12);
   assert.equal(player.stageFlags&0x10,0x10);assert.deepEqual(player.model!.channels.map(c=>c?.clip),[25,25]);
   assert.equal(session.update(32)?.offset,497);
   assert.equal(actors.owns(interactive),false);assert.equal(interactive.disposePlacement,null);
   assert.equal(session.update(32)?.offset,515);
   assert.equal(session.update(32)?.kind,'yield');assert.deepEqual(hud,[false,true]);
   assert.equal(h.depth,7);assert.equal(session.machine.pc,parentPc);assert.equal(contexts.execution?.machine,session.machine);
   assert.deepEqual(commands.execute(decor),{yield:true,nextOffset:decor.offset});await commands.settled();
   assert.deepEqual(commands.execute(decor),{yield:false});
   const decorative=([...actors.ordered()] as NativePoolActor[]).find(a=>a.workView.getInt32(12,true)===10000)!;
   assert.equal(decorative.update,null);assert.ok(decorative.flags8&0x400);
   for(let i=0;i<300;i++){particles.advanceEmitters(32);particles.advanceParticles(32,1);}
   assert.equal(particles.pools.emitterCount,1);assert.equal(actors.owns(decorative),true);
   const freeze=decodeLinInstructionAt(file,505),unfreezeFile=decodeLin(unfreezeLin),unfreeze=decodeLinInstructionAt(unfreezeFile,214);
   assert.deepEqual([...freeze.operands],[0,19,0,1,0,0,0,0]);
   assert.deepEqual([...unfreeze.operands],[0,19,0,0,0,0,0,0]);
   assert.deepEqual(gameplay.execute(unfreeze,new LinMachine(unfreezeFile,{work:b.game.work,flags:b.game.flags})),{yield:false});
   assert.equal(b.world.flags&0x8000000,0);assert.equal(player.stageFlags&0x10,0);
   assert.equal(memory.readByte(0x3173d0),1);assert.equal(memory.readByte(0x2e27f0),1);
  }finally{actors.players.player=null;for(const actor of actors.ordered())actors.release(actor);await contexts.pop();resources.dispose();}
 }finally{await reader.close();}
});

test('Steam 7041 plate opens its linked POST_OBJ gate and holds it for hallway occupants',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,events,models,effects,script]=await Promise.all([
   ...['maps','event','pchr','ptcl'].map(name=>`data/_dat/${name}64.bnd`),'data/_scr/ha/e77_005_004.lin',
  ].map(path=>reader.bytes(path)));
  const tables=new NativeSceneTables(maps,events,events,models),file=readPreparedLin(prepareLinArtifact(script));
  const placementCommand=decodeLinInstructionAt(file,311),link=decodeLinInstructionAt(file,317);
  assert.deepEqual([placementCommand.opcode,link.opcode],[0x701d,0x7041]);
  const {b,g,contexts}=fixture(1,0x100000);
  const read=(path:string)=>reader.bytes(path),available=new Set(reader.index.assets.map(a=>a.path));
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},read,
   async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('Unexpected player state exit')});
  const collision=new NativeMapCollision(await read('data/_map/'+tables.map(119).file),1000);
  const placement=new NativeActorPlacement(()=>collision,()=>0,()=>0),actors=pool.lifecycle,cues:number[]=[];
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   async path=>/\.ev8$/i.test(path)?prepareEventArtifact(await read(path)):read(path),{create:()=>null,tag:()=>{}},null);
  commands.bindObjectResources(resources);
  commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),release:actor=>actors.release(actor),motion:()=>assert.fail('Unrelated motion command'),
   pressureGate:(plate,gate,flag)=>bindNativePressureGate(plate,gate,flag,actors,(id,down)=>writeNativeScriptFlag(b.game.flags,id,Number(down),g),cue=>cues.push(cue))});
  try{
   await commands.event(1007);
   assert.throws(()=>commands.execute(link),/pressure plate\/gate owner unavailable/);
   await commands.prepassHandlers.get(0x701d)!(placementCommand);
   await resources.model(1);
   b.world.flags=0;
   assert.equal(commands.execute(placementCommand)?.yield,true);await commands.settled();
   assert.deepEqual(commands.execute(placementCommand),{yield:false});
   assert.deepEqual(commands.execute(link),{yield:false});
   const plate=pool.actors.find(a=>a.id===472)!,gate=pool.actors.find(a=>a.id===471)!;
   const player=pool.allocate(1,1)!,chaser=pool.allocate(1,1)!;
   const move=(actor:NativePoolActor,point:readonly number[])=>point.forEach((value,axis)=>{actor.model!.position[axis]=value;});
   actors.players.player=player;actors.players.chasers[0]=chaser;
   const [x,y]=plate.physics!.position;move(player,[x,y,30]);
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},motion=new NativeModelMotion();
   const tick=()=>{plate.update!(plate,clock);motion.update(plate.model!,clock);motion.update(gate.model!,clock);};
   const isOpen=()=>!!(gate.physics!.flags&0x10),flagSet=()=>!!(b.game.flags[592>>>5]&(1<<(592&31)));
   assert.equal(plate.physics!.flags&0x8000,0x8000);
   tick();
   assert.equal(plate.model!.channels[0]!.clip,1);assert.equal(gate.model!.channels[0]!.clip,1);
   assert.ok(isOpen());assert.ok(flagSet());assert.deepEqual(cues,[659,660]);
   assert.ok(gate.model!.channels[0]!.resolvedClip,'the authored opening clip resolves');
   for(let n=0;n<180&&!cues.includes(661);n++)tick();
   assert.deepEqual(cues,[659,660,661]);
   move(player,gate.physics!.position);
   tick();assert.ok(isOpen());assert.ok(flagSet());assert.equal(plate.model!.channels[0]!.clip,0);
   move(chaser,gate.physics!.position);
   move(player,[100,100,0]);
   tick();assert.ok(isOpen());assert.deepEqual(cues,[659,660,661,659]);
   move(chaser,[100,100,0]);
   tick();assert.equal(isOpen(),false);assert.equal(flagSet(),false);assert.equal(gate.model!.channels[0]!.clip,2);
   assert.deepEqual(cues,[659,660,661,659,1241,1242]);
   const enemy=pool.allocate(1,1)!;actors.registerPlacedActor(enemy);move(enemy,plate.physics!.position);
   tick();assert.ok(isOpen());assert.ok(flagSet());assert.deepEqual(cues.slice(-2),[659,660]);
   actors.release(gate);
   plate.update!(plate,clock);assert.equal(plate.update,null);
  }finally{
   actors.players.player=null;actors.players.chasers[0]=null;
   for(const actor of actors.ordered())actors.release(actor);
   await contexts.pop();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam chapter sheet gates real LIN voices and cancels only the retired sheet',{skip:!existsSync('dataset.local.json')},async t=>{
 const cpk=await localCpkReader();
 t.after(()=>cpk.close());
 const [sound,first,second]=await Promise.all(['data/_dat/sound64.bnd','data/_scr/ha/e54_000_001.lin','data/_scr/ha/e62_000_002.lin'].map(path=>cpk.bytes(path)));
 const table=new NativeEventSoundTable(sound);
 const line=(bytes:Buffer,pc:number)=>{
  const {opcode,operands:p}=decodeLinInstructionAt(readPreparedLin(prepareLinArtifact(bytes)),pc);
  assert.equal(opcode,0x7007);
  return {speaker:p[0],bank:p[1],line:256*p[2]+p[3],volume:p[4]};
 };
 const firstVoice=line(first,1397),secondVoice=line(second,1320);
 assert.equal(resolveNativeVoice(sound,firstVoice).sheetId,1);
 assert.equal(resolveNativeVoice(sound,secondVoice).sheetId,2);
 const {b,contexts,v,at}=fixture();
 const unexpected=()=>assert.fail('No UI or short wave bytes should be loaded');
 const ui=new NativeUiResources<never>({worldFlags:()=>b.world.flags,resolve:unexpected,load:unexpected,texture:unexpected,releaseTexture:unexpected,occupied:()=>false});
 const cleanup=new NativeModeCleanup(b.memory,sound,contexts,ui,createNativePlayerFixture().pool,new NativeBpeRuntime<never>(NativeRandom.seeded(0)).pools,()=>false);
 cleanup.initializeSoundMetadata();
 const resident=()=>[0x7862ac,0x7862b0].map(address=>v.getInt32(at(address),true));
 assert.deepEqual(resident(),[0,-1]);
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:class {state='running';close(){return Promise.resolve();}},configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 const pending=new Map<string,AbortSignal>();
 t.mock.method(globalThis,'fetch',(url:string,init:RequestInit)=>new Promise<Response>((_resolve,reject)=>{
  const query=new URL(url,'http://localhost').searchParams,signal=init.signal!;
  pending.set(query.get('id')??'voice'+query.get('speaker'),signal);
  signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 }));
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:unexpected},new AbortController(),unexpected,(gain:number)=>new NativeBgmVolume(gain),
  (id:number)=>table.priority(id),{effectSheet:(id:number)=>table.effectSheet(id),voiceSheet:(voice:typeof firstVoice)=>table.voiceSheet(voice),active:(sheet:number)=>cleanup.hasSoundSheet(sheet)});
 const releases:number[]=[],playback:Promise<void>[]=[];
 cleanup.releaseSoundSheet=sheet=>{releases.push(sheet);audio.releaseSheet(sheet);};
 cleanup.playTransitionCue=id=>{assert.equal(id,NATIVE_TRANSITION_SOUND);playback.push(audio.effect(id));};
 try{
  assert.equal(audio.startEffect(288).accepted,false);
  await audio.voice(firstVoice);
  assert.equal(pending.size,0);
  cleanup.activateChapterSound(1,0,0,false);
  assert.deepEqual(resident(),[0,1]);
  playback.push(audio.effect(2),audio.effect(288),audio.voice(firstVoice));
  await flushIo();
  assert.deepEqual([...pending.keys()].sort(),['2','288','voice3']);
  cleanup.activateChapterSound(1,0,0,false);
  cleanup.activateChapterSound(2,0x400,0,false);
  cleanup.activateChapterSound(2,0,0x1000,false);
  cleanup.activateChapterSound(2,0,0,true);
  assert.deepEqual(resident(),[0,1]);assert.deepEqual(releases,[]);
  cleanup.activateChapterSound(2,0,0,false);
  assert.deepEqual(resident(),[0,2]);assert.deepEqual(releases,[1]);
  assert.equal(pending.get('288')!.aborted,true);assert.equal(pending.get('voice3')!.aborted,true);
  assert.equal(pending.get('2')!.aborted,false);
  assert.equal(audio.startEffect(288).accepted,false);
  playback.push(audio.effect(335),audio.voice(secondVoice));
  cleanup.call(0xbd650);await flushIo();
  cleanup.call(0xbd7c0);cleanup.call(0xbd7c0);
  assert.deepEqual(resident(),[0,-1]);assert.deepEqual(releases,[1,2]);
  assert.equal(pending.get('335')!.aborted,true);assert.equal(pending.get('voice4')!.aborted,true);
  assert.equal(pending.get('2')!.aborted,false);assert.equal(pending.get('1026')!.aborted,false);
 }finally{audio.dispose();await Promise.allSettled(playback);ui.dispose();}
});

test('EVTSE resolves both name columns, starts once and stops the marked cue at the row boundary',()=>{
 const sound=Buffer.alloc(176),row=new Uint8Array(2736);
 sound.writeBigUInt64LE(88n,72);sound.writeUInt32LE(2,80);
 sound.writeBigUInt64LE(136n,120);sound.writeBigUInt64LE(152n,128);
 sound.write('name',136);sound.write('SYMBOL',152);
 row.set(Buffer.from('name'),2692);
 const record={chunk:0,index:0,startFrame:0,endFrame:2,group:1,id:1,type:'OBJTYP_EVTSE' as const,name:'',data:row};
 const task={type:26,chunk:0,eventId:1,group:1,active:true,memory:new Uint8Array(272),records:[row],actors:null,manager:null,phase:'initialized' as const,current:null};
 const state=new DataView(task.memory.buffer);
 state.setInt32(120,-1,true);state.setInt32(148,-2,true);
 const table=new NativeEventSoundTable(sound),listener=[0,0,0] as const,plays:EventSoundRequest[]=[];
 assert.equal(table.id(row),1);
 row.set(Buffer.from('SYMBOL'),2564);
 assert.equal(table.id(row),1);
 const data=new DataView(row.buffer);
 data.setFloat32(80,6,true);row[2734]=2;row[2724]=1;
 let stops=0;
 const owner={table,position:()=>listener,mix:(p:readonly[number,number,number])=>nativeEventSoundMix(p,listener,[0,1,0],3),play:(request:EventSoundRequest)=>{
  plays.push(request);
  return {stop:()=>stops++};
 }};
 const sample={flags:0x22,index:0,durationTicks:64,elapsedTicks:0,frozen:false,initial:true,setup:true};
 sampleNativeEventSound(task,record,sample,owner);
 sampleNativeEventSound(task,record,{...sample,flags:0x42,elapsedTicks:33,setup:false},owner);
 assert.deepEqual(plays,[{id:1,volume:25,pan:100,position:[6,0,0]}]);
 assert.equal(state.getInt32(128,true),41);
 endNativeEventSound(task);endNativeEventSound(task);
 assert.equal(stops,1);
 assert.equal(state.getInt32(148,true),-2);
});

test('Steam EVTSE long authored names use native byte matching in both EV representations',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [raw,sound]=await Promise.all([reader.bytes('data/_evt/e04_149_001.ev8'),reader.bytes('data/_dat/sound64.bnd')]);
  const table=new NativeEventSoundTable(sound);
  for(const source of [raw,readPreparedEvent(prepareEventArtifact(raw))]){
   const row=new NativeEventFile(source).animationTracks().flat().find(r=>r.type==='OBJTYP_EVTSE'&&r.chunk===9&&r.index===0);
   assert.ok(row);
   assert.equal(row.data.indexOf(0,2692)-2692,34);
   assert.equal(table.id(row.data),720);
   const task:Parameters<typeof sampleNativeEventSound>[0]={type:26,chunk:9,eventId:382,group:row.group,active:true,memory:new Uint8Array(272),records:[row.data],actors:null,manager:null,phase:'initialized',current:null};
   const state=new DataView(task.memory.buffer);state.setInt32(120,-1,true);state.setInt32(148,-2,true);
   const requests:EventSoundRequest[]=[];
   const sample={flags:0x22,index:0,durationTicks:64,elapsedTicks:0,frozen:false,initial:true,setup:true};
   const owner:Parameters<typeof sampleNativeEventSound>[3]={
    table,position:()=>[0,0,0],mix:()=>({volume:100,pan:0}),play:request=>{
     assert.equal(state.getInt32(128,true),sample.elapsedTicks);
     requests.push(request);return {accepted:false,stop:()=>assert.fail('EVTSE tried to stop an unallocated cue')};
    },
   };
   state.setUint8(144,255);
   sampleNativeEventSound(task,row,sample,owner);
   assert.equal(task.eventSound,undefined);
   assert.equal(state.getUint8(144),0);
   sampleNativeEventSound(task,row,{...sample,flags:0x46,elapsedTicks:32,frozen:true},owner);
   assert.equal(state.getInt32(128,true),8);
   sampleNativeEventSound(task,row,{...sample,flags:0x46,elapsedTicks:48},owner);
   assert.equal(state.getUint32(40,true),0x42);
   assert.equal(state.getInt32(128,true),56);
   assert.deepEqual(requests.map(request=>request.id),[720]);
   endNativeEventSound(task);
  }
 }finally{await reader.close();}
});

test('Steam POST_OBJ 703B commits the flag only after the shared breakable clip ends',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [mapTable,eventTable,models,effects,script]=await Promise.all([
   'data/_dat/maps64.bnd','data/_dat/event64.bnd','data/_dat/pchr64.bnd','data/_dat/ptcl64.bnd','data/_scr/ha/e52_000_001.lin',
  ].map(path=>reader.bytes(path)));
  const tables=new NativeSceneTables(mapTable,eventTable,eventTable,models);
  const map=new NativeMapCollision(await reader.bytes('data/_map/'+tables.map(17).file),1000);
  const path='data/_evt/'+tables.event(690).file,raw=await reader.bytes(path);
  const {b,g,contexts}=fixture(1,0x100000),file=decodeLin(script);
  const create=decodeLinInstructionAt(file,1567),tag=decodeLinInstructionAt(file,1573);
  assert.equal(create.opcode,0x701d);assert.equal(tag.opcode,0x703b);
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
   name=>reader.bytes(name),async name=>decodeBtx(await reader.bytes(name),name),async name=>reader.index.assets.some(a=>a.path===name),()=>{});
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{throw Error('Unexpected player release');}});
  const motion=new NativeModelMotion(),cues:number[]=[],flags:number[]=[];
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0,{
   effect:(id,position)=>{assert.equal(id,57);particles.start(resources.effects.get(id)!,position);},
   cue:id=>{cues.push(id);},setFlag:flag=>{flags.push(flag);writeNativeScriptFlag(b.game.flags,flag,1,g);},
  });
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   name=>name===path?Promise.resolve(prepareEventArtifact(raw)):reader.bytes(name),{create:()=>{throw Error('Unexpected character');},tag:()=>{}},null);
  commands.bindObjectResources(resources);commands.bindParticleResources(resources);
  commands.bindObjectPlacement({create:(row,model,bank)=>placement.createObject(pool,row,model,bank),
   release:actor=>pool.lifecycle.release(actor),motion:()=>{throw Error('Unexpected external object motion');}});
  try{
   await commands.event(690);
   await commands.prepassHandlers.get(0x701d)!(create);
   assert.equal(pool.lifecycle.size,0);assert.ok(resources.effects.has(57));
   b.world.flags=0;
   assert.equal(commands.execute(create)?.yield,true);await commands.settled();
   assert.deepEqual(commands.execute(create),{yield:false});
   assert.deepEqual(commands.execute(tag),{yield:false});
   const actor=pool.actors.find(a=>a.serial)!;
   assert.equal(actor.id,395);assert.equal(actor.u32(60),528);
   const body=actor.physics!,model=actor.model!,channel=model.channels[0]!;
   assert.ok(body);assert.ok(motion.findClip(model,1));
   assert.deepEqual(flags,[]);assert.equal(channel.clip,0);
   // Supply BC730's known damage state. Projectile collision is a separate path.
   actor.word(36,1);actor.word(1370,6);actor.update!(actor,{integerDelta:32,floatingDelta:32,normalizedDelta:1});
   assert.equal(pool.bodyBusy[body.poolIndex],0);assert.equal(actor.physics,null);
   assert.equal(channel.clip,1);assert.deepEqual(cues,[615]);
   assert.equal(particles.pools.emitterCount,1);assert.deepEqual(flags,[]);
   let sprites=particles.sprites();
   for(let i=0;i<60&&!sprites.length;i++){
    particles.advanceEmitters(32);particles.advanceParticles(32,1);sprites=particles.sprites();
   }
   assert.ok(sprites.length);assert.ok(sprites.some(sprite=>sprite.color.slice(0,3).some(component=>component>0)));
   const tinted=particles.sprites(undefined,[0,0,0]);
   let changed=0;
   for(const [index,{color}] of tinted.entries()){
    const original=sprites[index].color;
    assert.equal(color[3],original[3]);
    if(color.slice(0,3).some((value,i)=>value!==original[i])){
     assert.deepEqual(color.slice(0,3),[0,0,0]);changed++;
    }
   }
   assert.ok(changed>0&&changed<sprites.length);
   for(let i=0;i<180&&actor.serial;i++){
    const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
    motion.update(model,clock);actor.update!(actor,clock);
   }
   assert.equal(actor.serial,0);assert.deepEqual(flags,[528]);
   assert.equal((b.game.flags[528>>>5]>>>(528&31))&1,1);
   assert.equal(pool.modelBusy[model.poolIndex],0);assert.equal(pool.channelBusy[channel.poolIndex],0);
   assert.throws(()=>commands.execute(tag),/missing or stale/);
  }finally{
   for(const resource of resources.effects.values())particles.retire(resource);
   for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);
   await contexts.pop(0);resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam POST_OBJ cart uses a Detect shot, attack markers and the collision model swap',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,kotodama,raw,script]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','kotodama'].map(name=>'data/_dat/'+name+'64.bnd'),
   'data/_evt/MP01_ST00_00_P0.ev8','data/_scr/ha/e52_000_001.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,characters,models),file=decodeLin(script);
  const spawn=decodeLinInstructionAt(file,1484),tag=decodeLinInstructionAt(file,1490);
  assert.equal(spawn.opcode,0x701d);assert.equal(tag.opcode,0x703b);
  const {b,g,contexts}=fixture(1,0x100000),globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(17).file),1000);
  const config={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
  const available=new Set(reader.index.assets.map(a=>a.path));
  const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
  const fail=()=>assert.fail('Unexpected cart callback');
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:fail});
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));
  const pose=new NativeModelPose(pool),motion=new NativeModelMotion(),solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
  const cues:number[]=[],effectIds:number[]=[],hits:NativePoolActor[]=[];
  let soundsStopped=0;
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0,{
   effect(id,p){effectIds.push(id);particles.start(resources.effects.get(id)!,p);},
   cue:id=>cues.push(id),setFlag:id=>writeNativeScriptFlag(b.game.flags,id,1,g),
  });
  placement.bindRollingObjects({characters,
   bone(actor,index,clock){pose.evaluate(actor.model!,clock);return pose.bonePoint(actor.model!,index,[0,0,0]);},
   startRollingSound(){cues.push(622);return {playing:()=>true,stop:()=>{soundsStopped++;}};},
   enemyImpact:target=>hits.push(target),
  });
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   path=>path==='data/_evt/MP01_ST00_00_P0.ev8'?Promise.resolve(prepareEventArtifact(raw)):read(path),{create:fail,tag:fail},null);
  commands.bindObjectResources(resources);commands.bindParticleResources(resources);
  commands.bindObjectPlacement({create:(row,id,bank)=>placement.createObject(pool,row,id,bank),release:actor=>pool.lifecycle.release(actor),motion:fail});
  const data=new NativeKotodamaReset(kotodama);data.reset(b.game);
  const shots=new NativePlayerShots(pool,globals,data,particles,placement,id=>cues.push(id),id=>cues.push(id));
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const refresh=(actor:NativePoolActor)=>{
   const body=actor.physics!;
   const volumes={count:0,ends:new Float32Array(actor.bytes.buffer,256,46*6),radii:new Float32Array(actor.bytes.buffer,72,46)};
   const shapes=Array.from({length:body.u32(1584)},(_,i)=>({
    boneA:body.i16(112+4*i),boneB:body.i16(114+4*i),radius:body.f32(1400+4*i),
    localA:body.point(296+24*i),localB:body.point(308+24*i),
   }));
   refreshNativeActorBounds(actor,{shapes:()=>shapes,volumes:()=>volumes,evaluatePose:()=>pose.evaluate(actor.model!,clock),
    bonePosition:(_model,bone,out,offset)=>pose.bonePosition(actor.model!,bone,out,offset)});
   actor.bytes[68]=volumes.count;return volumes;
  };
  try{
   await commands.event(690);
   await commands.prepassHandlers.get(0x701d)!(spawn);
   assert.ok(resources.models.has(419)&&resources.effects.has(47));
   await Promise.all([resources.model(1),resources.model(4),resources.model(256),shots.prepare()]);
   b.world.flags=0;
   assert.equal(commands.execute(spawn)?.yield,true);await commands.settled();commands.execute(spawn);commands.execute(tag);
   const cart=pool.actors.find(a=>a.serial&&a.id===391)!;
   assert.ok(cart?.model&&cart.physics);assert.equal(cart.characterId,200);
   const original=cart.physics,oldModel=cart.model,serial=cart.serial,channel=oldModel.channels[0]!;
   const weapon=pool.allocate(4,1)!,probe=globals.aimingBody=pool.allocateBody()!;
   try{
    const v=refresh(cart);assert.ok(v.count);
    const from:WorldPoint=[v.ends[0]-.2,v.ends[1],(v.ends[2]+v.ends[5])*.5];
    from.forEach((value,i)=>{globals.float(0x317340+4*i,value);globals.float(0x317350+4*i,value+(i===0?2:0));});
    probe.halfX=.1;globals.byte(0x317360,1);globals.float(0x317388,data.value(88)*.01);
    for(const selection of [0,6]){
     weapon.word(1370,selection);
     globals.float(0x317390+4*selection,data.value(152)*.001);
     shots.fire(weapon,false,pose,clock);
     const projectile=pool.actors.find(a=>a.serial&&a.id===256)!;
     assert.ok(projectile);projectile.update!(projectile,clock);
     // The native sweep starts at the stored shot coordinate, even when the
     // physics body has a different position at the moment of contact.
     if(selection===6)projectile.physics!.position[2]+=8;
     shots.collide(solver,[original],clock,{game:b.game,enemies:{offerStandardHit:fail}});
     assert.equal(shots.active,false);assert.equal(cart.u16(1370),selection);
     if(selection===6)assert.equal(cues.at(-1),100);
     cart.update!(cart,clock);
     assert.equal(cart.u16(36),selection===6?2:0);
    }
   }finally{shots.clear();pool.releaseBody(probe);pool.lifecycle.release(weapon);}
   assert.equal(b.game.flags[512>>>5]&1,1);assert.equal(channel.clip,1);
   const player=pool.allocate(1)!;pool.lifecycle.players.player=player;
   let markerSeen=false;
   const initial=cart.model.position.slice();
   for(let tick=0;tick<400&&cart.id===391;tick++){
    if(cart.u16(36)===3&&channel.commands&0xe00000&&!markerSeen){
     pose.evaluate(cart.model,clock);
     const point=pose.bonePoint(cart.model,6,[0,0,0]);
     placement.place(player,point,0);
     player.bytes[68]=1;player.float(72,.1);
     point.forEach((value,i)=>{player.float(256+4*i,value);player.float(268+4*i,value);});
     markerSeen=true;
    }
    cart.update!(cart,clock);
    if(cart.id!==391)break;
    solver.advance(original,[original],clock);
    for(let i=0;i<3;i++)oldModel.position[i]=original.position[i];
    motion.update(oldModel,clock);oldModel.flags&=~0x1000;
   }
   assert.ok(markerSeen&&hits.includes(player),JSON.stringify({markerSeen,flags:player.flags,stage:player.stageFlags,targets:hits.length}));
   assert.equal(player.u16(1368),10000);assert.equal(player.u16(1370),10);
   assert.equal(cart.id,419,JSON.stringify({phase:cart.u16(36),position:[...cart.model.position],contact:cart.physics!.contactFlags}));
   assert.equal(cart.serial,serial);assert.notDeepEqual(cart.model.position.slice(),initial);
   assert.equal(pool.bodyBusy[original.poolIndex],0);assert.equal(pool.modelBusy[oldModel.poolIndex],0);
   assert.deepEqual(effectIds,[47]);assert.equal(soundsStopped,1);assert.deepEqual(cues.slice(-3),[621,622,623]);
   placement.place(player,[...cart.physics!.position],0);cart.update!(cart,clock);
   assert.ok(player.physics!.flags&0x2000);assert.ok(cart.physics!.flags&0x2000);
  }finally{
   shots.clear();pool.lifecycle.players.player=null;pool.lifecycle.releaseAll();await contexts.pop(0);resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam POST_OBJ save point opens the existing slot writer on the real player confirmation edge',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,params,flash,script]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','params','FlashTexUV'].map(name=>'data/_dat/'+name+'64.bnd'),
   'data/_scr/ha/e52_000_001.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,characters,models),{b,g,contexts}=fixture(1,0x100000);
  const spawn=decodeLinInstructionAt(decodeLin(script),1536),startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(17).file),1000),config={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
  const texture=async(bytes:Uint8Array)=>{const decoded=decodeNativeUiTexture(bytes);return {...decoded,resource:decoded};};
  const available=new Set(reader.index.assets.map(a=>a.path));
  const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>available.has(path),()=>{});
  const fail=()=>assert.fail('Unexpected save-point callback');
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:fail});
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),preloader=new NativeCharacterPreloader(characters,resources,config);
  const factory=new NativePlayerCreation(characters,pool,placement,{...config,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],
   modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:fail,motionBanks:fail,camera:fail,update:fail});
  const ui=new NativeUiResources({textureLifetime:'managed',allocationPolicy:()=>({heapTag:29,forcePool:false}),
   worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
   texture,releaseTexture:()=>{},occupied:()=>false});
  const hud=new NativeGameUi(ui,b.game,startup,new NativeFlashTable(flash),()=>2);
  const motion=new NativeModelMotion(),particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));
  const savePositions=new NativeSavePositions(startup,pool.lifecycle,placement,fail,params),records:NativeSaveRecord[]=[],prompts:number[]=[];
  let paused=false,visible=false;
  const slots=new NativeSaveSlots(ui,b.game,3,{store:{list:async()=>records,async write(record){records.push(record);}},
   readStrings:()=>read('data/_dat/strings64.bnd'),texture:async path=>{
    const {width,height,rgba}=decodeBtx(await read(path),path);
    return {width,height,resource:{width,height,rgba:new Uint8ClampedArray(rgba)}};
   },
   fields:()=>({chapter:1,difficulty:1,storyVariant:0,playedHours:0,playedTicks:0,isSpecial:false}),
   pause(){paused=true;return ()=>{paused=false;};},visible:value=>{visible=value;},cue:()=>{},
  });
  const update=new NativePlayerUpdate(startup,b.game,params,NativeRandom.seeded(0),undefined,{actors:pool.lifecycle,motion,collision:()=>map,
   interactionPrompt:id=>{prompts.push(id);hud.showInteractionPrompt(id);},updateWeaponCounter:()=>{}});
  placement.bindSavePoints({
   prompt:()=>hud.showInteractionPrompt(9),promptFinished:()=>hud.actionAnimationFinished(),
   offer:(actor,activate)=>update.offerActorUse(actor,activate,true),release:actor=>update.releaseActorUse(actor),
   begin(){hud.closeSavePointPrompt();savePositions.capture();slots.open(false);},
   effect:(id,point)=>particles.start(resources.effects.get(id)!,point),
  });
  const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},read,{create:fail,tag:fail},null);
  commands.bindObjectResources(resources);commands.bindParticleResources(resources);
  commands.bindObjectPlacement({create:(row,id,bank)=>placement.createObject(pool,row,id,bank),release:actor=>pool.lifecycle.release(actor),motion:fail});
  let player:NativePoolActor|undefined;
  try{
   assert.equal(spawn.opcode,0x701d);
   await commands.event(690);await commands.prepassHandlers.get(0x701d)!(spawn);await preloader.prepare(1);
   assert.ok(resources.models.has(296)&&resources.effects.has(133));assert.equal(pool.lifecycle.size,0);
   b.world.flags=0;
   initializeNativeUiStaticState(startup);await hud.prepare();
   assert.equal(commands.execute(spawn)?.yield,true);await commands.settled();commands.execute(spawn);
   const point=pool.actors.find(actor=>actor.serial&&actor.id===495)!,marker=pool.actors.find(actor=>actor.serial&&actor.id===296)!;
   assert.ok(point?.model&&marker?.model);assert.ok(particles.uses(resources.effects.get(133)!));
   player=factory.createResidentCharacter(1)!;
   pool.lifecycle.players.player=player;b.game.nativeBoot.playerModelId=1;b.game.work[22]=2;b.game.setScriptCoordinates([52,0,1]);
   player.workView.setInt32(248,-1,true);bindNativePlayerMotionBanks(pool,player,characters,1);
   const [x,y,z]=point.model.position,clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   placement.place(player,[x-1,y,z],0);placement.heading(player,Math.PI);
   startup.word(0x7b92d0,1);
   const tick=(confirm=false)=>{
    startup.word(0x80352e,Number(confirm));
    update.update(player!,clock);point.update!(point,clock);
    ui.advanceDisplayPass(0);ui.advanceDisplayPass(1);
   };
   for(let i=0;i<5;i++)tick(true);
   assert.equal(slots.active,false);assert.equal(prompts.length,0);
   placement.heading(player,0);tick(true);assert.equal(slots.active,false);
   for(let i=0;i<75&&!(player.workView.getUint32(100,true)&0x800000);i++)tick();
   assert.ok(prompts.includes(9));assert.equal(slots.active,false);assert.equal(startup.readDword(0x30198c,true),9);
   tick(true);assert.ok(paused&&slots.active);
   assert.equal(startup.readFloat(0x7b9920),player.physics!.position[0]);
   await slots.settled();slots.tick({});
   assert.ok(visible&&slots.status?.phase==='selecting'&&slots.work().length>0);
   slots.tick({confirm:true});await slots.settled();
   for(let i=0;i<6;i++)slots.tick({});
   assert.equal(records[0]?.slot,0);assert.ok(!paused&&!visible);
   assert.deepEqual(records[0].state,b.game.checkpoint);
   pool.lifecycle.release(point);assert.equal(pool.lifecycle.owns(marker),false);
  }finally{
   slots.dispose();if(player)factory.releaseAttachments(player);pool.lifecycle.players.player=null;
   pool.lifecycle.releaseAll();await contexts.pop(0);hud.dispose();ui.dispose();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam direct alternate-player entry publishes and releases the shared form emitter',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,params,flash,stock,lin]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','params','FlashTexUV','kotodama'].map(name=>'data/_dat/'+name+'64.bnd'),
   'data/_scr/ha/e69_000_003.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,characters,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const {b,g,contexts}=fixture(1,0x100000),game=b.game,file=decodeLin(lin);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(81).file),1000);
  const config={settingsByte:3,get worldFlags(){return b.world.flags;},flag:(id:number)=>game.flags[id>>>5]>>>(id&31)&1,work22:()=>game.work[22]};
  const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
  const fail=()=>assert.fail('Unexpected regular-form owner');
  const exit=new Map<number,(a:NativeWorldActor)=>void>();
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:exit,releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
  const actors=pool.lifecycle,memory=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  initializeNativeCameraStaticState(memory);initializeNativeUiStaticState(memory);
  const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),motion=new NativeModelMotion(),random=NativeRandom.seeded(0);
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random),aura=new NativePlayerAura(resources,particles);
  const input=new NativeCameraInput(memory,()=>2,{frame:0,sampledFrame:0,x:0,y:0,width:1,height:1,sensitivity:5,captured:false},null);
  const camera=new NativePlayerCamera(memory,actors.players,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>2,input);
  const ui=new NativeUiResources({textureLifetime:'managed',allocationPolicy:()=>({heapTag:29,forcePool:false}),
   worldFlags:()=>b.world.flags,resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
   texture:async bytes=>{const t=decodeNativeUiTexture(bytes);return {...t,resource:t};},releaseTexture:()=>{},occupied:()=>false});
  const hud=new NativeGameUi(ui,game,memory,new NativeFlashTable(flash),()=>2),kotodama=new NativeKotodamaReset(stock);
  hud.kotodamaData=kotodama;kotodama.reset(game);memory.word(0x7b936e,2);memory.word(0x7b93d0,3);
  const aiming=new NativePlayerAiming(pool,memory,ui),preloader=new NativeCharacterPreloader(characters,resources,config);
  let cancel=false,musicStarts=0;
  const state=new NativePlayerStateEntry(pool,placement,game,characters,params,memory,{
   alternate500:fail,spawnEffect64:a=>aura.update(a,NATIVE_FORM_EFFECT),
   healthRoot:()=>hud.health.requireRoot(),discardContinuation:a=>{aura.cancelEntry(a);aiming.disposePrefix();},
   continueAfterD0BE0(actor){
    assert.ok(particles.uses(resources.effects.get(NATIVE_FORM_EFFECT)!));
    if(cancel)throw Error('Cancelled after allocating the initial emitter');
    return continueNativePlayerState(actor,game,memory,hud,aiming,kotodama,params,()=>actors.players.player as NativePoolActor|null,()=>{musicStarts++;});
   }});
  const factory=new NativePlayerCreation(characters,pool,placement,{worldFlags:()=>b.world.flags,work22:config.work22,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
   preload:id=>preloader.prepare(id),update:fail,enterState1:a=>state.enter(a),discardStateEntry:a=>state.discardPrefix(a),
   motionBanks:(a,bank)=>bindNativePlayerMotionBanks(pool,a,characters,bank),camera:heading=>camera.initialize(heading??0)});
  const chasers=new NativePlayerChasers(factory,game,characters,params,placement,{globals:memory,motion,random,collision:()=>map,cue:fail});
  const stateExit=new NativePlayerStateExit(pool,game,memory,state,aiming);
  exit.set(1,a=>{aura.update(a as NativePoolActor,0);stateExit.exit(a as NativePoolActor);});
  exit.set(2,a=>chasers.exit(a as NativePoolActor));
  const commands=new NativeContextCommands(contexts,tables,{work:game.work,flags:game.flags,nativeGlobals:g,metadata:b.scanMetadata},
   read,{create:fail,tag:fail},null);
  const playerCommand=new NativePlayerCommand(contexts,game,factory,placement,{debug:false,chasers:current=>chasers.create(current),
   camera:heading=>camera.initialize(heading),floor:fail,restorePlayer:fail,restoreChasers:fail,noFloorMode:fail,scheduleAC1D0:fail,prepareAlternate:()=>aura.prepare()});
  commands.bindPlayer(playerCommand);
  const vm=new LinMachine(file,{work:game.work,flags:game.flags,nativeGlobals:g,nativeBoot:game.nativeBoot,chaserSlots:game.chaserSlots,stateOwnership:'shared',host:commands});
  const run=(pc:number)=>{vm.enterBorrowed(pc);return vm.step();};
  const drain=(frames:number)=>{for(let i=0;i<frames;i++){particles.advanceEmitters(32);particles.advanceParticles(32,1);}};
  try{
   for(const pc of [30,77,87])assert.equal(run(pc).kind,'continue');
   assert.equal(game.nativeBoot.playerModelId,5);
   const start=decodeLinInstructionAt(file,107),ids=Array.from({length:3},(_,i)=>start.operands[i*2]*256+start.operands[i*2+1]) as [number,number,number];
   await commands.event(ids[0]);
   await prepareNativePlayerPrepass(contexts,game,ids,id=>preloader.prepare(id),false,()=>aura.prepare());
   for(const id of [256,267,273,274,277])await resources.model(id);
   assert.ok(resources.effects.has(NATIVE_FORM_EFFECT));assert.equal(particles.pools.emitterCount,0);
   b.world.flags=0;await hud.prepare();game.work[22]=4;
   cancel=true;
   await assert.rejects(factory.createPlayer(game,()=>true,true),/Cancelled after allocating/);
   assert.equal(particles.pools.emitterCount,0);assert.equal(actors.size,0);assert.equal(memory.cameraBody,null);
   cancel=false;
   assert.equal(run(107).kind,'yield');await commands.settled();const ack=vm.step();assert.equal(ack.kind,'continue',JSON.stringify(ack));
   const player=actors.players.player as NativePoolActor,model=player.model!,resource=resources.effects.get(NATIVE_FORM_EFFECT)!;
   assert.equal(player.characterId,5);assert.equal(player.stateId,1);assert.equal(memory.readByte(0x786609),1);assert.equal(musicStarts,1);
   assert.equal(player.workView.getUint32(220,true),NATIVE_FORM_EFFECT);assert.equal(player.workView.getUint32(232,true),3);
   assert.equal(particles.pools.emitterCount,1);assert.ok(aura.follow(player));drain(18);
   const view=camera.state.output,logicalWidth=960,logicalHeight=544;
   const projection=nativeCameraMatrices({eye:[view[0],view[1],view[2]],target:[view[3],view[4],view[5]],yaw:view[6],pitch:view[7],roll:0,
    zoom:view[8],near:.05,far:100,fov:1,logicalWidth,logicalHeight,specialUp:false,shakeTicks:0});
   const sprites=()=>particles.sprites({...projection,logicalWidth,logicalHeight});
   const first=sprites();assert.ok(first.length>0);assert.ok(first.some(p=>Math.abs(p.position[0]-model.position[0])<3));
   placement.place(player,[model.position[0]+12,model.position[1],model.position[2]],0);assert.ok(aura.follow(player));drain(24);
   assert.ok(sprites().some(p=>Math.abs(p.position[0]-model.position[0])<3));
   actors.clearPlayers();
   assert.equal(player.workView.getUint32(220,true),0);assert.equal(actors.owns(player),false);
   drain(240);assert.equal(particles.uses(resource),false);assert.equal(particles.pools.particleCount,0);
  }finally{
   actors.clearPlayers();actors.releaseAll();if(memory.cameraBody)pool.releaseBody(memory.cameraBody);
   await contexts.pop(0);hud.dispose();ui.dispose();resources.dispose();
  }
 }finally{await reader.close();}
});

test('Steam chapter 5 scripted pursuit advances the shared player and chaser through the authored work 34 phases',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,params,flash,lin]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','params','FlashTexUV'].map(name=>'data/_dat/'+name+'64.bnd'),
   'data/_scr/ha/e84_005_005.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,characters,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(187).file),1000);
  const eventPath='data/_evt/'+tables.event(1126).file,source=await read(eventPath);
  const marker=new NativeEventFile(source).placements().find(p=>p.type==='object'&&p.group===4&&tables.objectModel(p)?.id===620)!;
  assert.ok(marker);
  for(const prepared of [false,true]){
   const {b,g,contexts}=fixture(1,0x100000),game=b.game;
   const file=prepared?readPreparedLin(prepareLinArtifact(lin)):decodeLin(lin);
   const config={settingsByte:3,get worldFlags(){return b.world.flags;},flag:(id:number)=>game.flags[id>>>5]>>>(id&31)&1,work22:()=>game.work[22]};
   const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const fail=()=>assert.fail('Unexpected ordinary-player or sound callback');
   const exit=new Map<number,(actor:NativeWorldActor)=>void>();
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:exit,releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
   const actors=pool.lifecycle,gmem=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   initializeNativeCameraStaticState(gmem);initializeNativeUiStaticState(gmem);
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),motion=new NativeModelMotion(),pose=new NativeModelPose(pool),random=NativeRandom.seeded(0);
   const input=new NativeCameraInput(gmem,()=>2,{frame:0,sampledFrame:0,x:0,y:0,width:1,height:1,sensitivity:5,captured:false},null);
   const camera=new NativePlayerCamera(gmem,actors.players,()=>b.world.flags,()=>actors.ordered(),()=>map,()=>2,input);
   placement.bindChaserStart(()=>!!config.flag(500),(point,heading)=>camera.placeChaserStart(placement,point,heading));
   const ui=new NativeUiResources({textureLifetime:'managed',allocationPolicy:()=>({heapTag:29,forcePool:false}),
    worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
    texture:async bytes=>{const tex=decodeNativeUiTexture(bytes);return {...tex,resource:tex};},releaseTexture:()=>{},occupied:()=>false});
   const hud=new NativeGameUi(ui,game,gmem,new NativeFlashTable(flash),()=>2),footsteps:number[]=[];
   const update=new NativePlayerUpdate(gmem,game,params,random,undefined,{actors,motion,collision:()=>map,
    updateWeaponCounter:(count,selection)=>hud.updateCounter(count,selection),playFootstep:id=>footsteps.push(id)});
   const entry=new NativePlayerStateEntry(pool,placement,game,characters,params,gmem,{
    alternate500:actor=>{hud.initializeScriptedPursuit(params);actor.update=(a,clock)=>update.updateScriptedPursuit(a as NativePoolActor,clock);},
    spawnEffect64:fail,healthRoot:fail,continueAfterD0BE0:fail,discardContinuation:fail});
   const preloader=new NativeCharacterPreloader(characters,resources,config);
   const factory=new NativePlayerCreation(characters,pool,placement,{...config,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
    preload:id=>preloader.prepare(id),update:fail,enterState1:actor=>entry.enter(actor),discardStateEntry:actor=>entry.discardPrefix(actor),
    motionBanks:(actor,bank)=>bindNativePlayerMotionBanks(pool,actor,characters,bank),camera:heading=>camera.initialize(heading??0)});
   const chasers=new NativePlayerChasers(factory,game,characters,params,placement,{globals:gmem,motion,random,collision:()=>map,cue:fail,
    resetCamera:heading=>camera.initialize(heading)});
   const stateExit=new NativePlayerStateExit(pool,game,gmem,entry,new NativePlayerAiming(pool,gmem));
   exit.set(1,actor=>stateExit.exit(actor as NativePoolActor));exit.set(2,actor=>chasers.exit(actor as NativePoolActor));
   const commands=new NativeContextCommands(contexts,tables,{work:game.work,flags:game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    path=>path===eventPath?Promise.resolve(prepared?prepareEventArtifact(source):source):read(path),{create:fail,tag:fail},null);
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(p,id,bank)=>placement.createObject(pool,p,id,bank),release:a=>actors.release(a),motion:fail});
   commands.bindPlayer(new NativePlayerCommand(contexts,game,factory,placement,{debug:false,chasers:current=>chasers.create(current),
    camera:heading=>camera.initialize(heading),floor:fail,restorePlayer:fail,restoreChasers:fail,noFloorMode:fail,scheduleAC1D0:fail}));
   const vm=new LinMachine(file,{work:game.work,flags:game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
   const run=(pc:number)=>{vm.enterBorrowed(pc);return vm.step();};
   try{
    assert.equal(run(39).kind,'continue');assert.equal(config.flag(500),1);
    await commands.event(1126);
    await commands.prepassHandlers.get(0x701d)!(decodeLinInstructionAt(file,181));
    await prepareNativePlayerPrepass(contexts,game,[1126,9,1],id=>preloader.prepare(id),false);
    b.world.flags=0;game.work[22]=4;
    await hud.prepare();
    assert.equal(run(120).kind,'yield');await commands.settled();const spawned=vm.step();assert.equal(spawned.kind,'continue',JSON.stringify(spawned));
    const player=actors.players.player as NativePoolActor,chaser=actors.players.chasers[0] as NativePoolActor,child=chaser.attachments[3]!;
    assert.equal(player.characterId,4);assert.equal(chaser.characterId,1);assert.ok(entry.ownsAlternate(player));
    assert.equal(chaser.followHistory,null);assert.equal(child.id,250);assert.equal(child.model?.parent,chaser.model);
    assert.equal(child.model?.i16(224),56);assert.equal(chaser.attachments[2]?.model?.i16(224),130);
    assert.ok(resources.motions.has(237));assert.equal(gmem.actionTasks,null);assert.equal(gmem.inventory,null);
    assert.equal(gmem.readByte(0x786614),0);
    assert.equal(hud.health.v.getInt32(60,true),1);
    assert.equal(run(181).kind,'yield');await commands.settled();assert.equal(vm.step().kind,'continue');
    assert.deepEqual([...chaser.model!.position].slice(0,2),marker.position.slice(0,2));assert.equal(gmem.cameraActor,chaser);
    const bodySolver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration()),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
    const tick=()=>{for(const slot of pool.pool)if(slot.actor.serial)slot.update?.(slot.actor,clock);const bodies=[...actors.ordered()].flatMap(a=>a.physics?[a.physics as NativeActorBody]:[]);
     for(const a of actors.ordered()){
      if(a.physics&&a.model){bodySolver.advance(a.physics as NativeActorBody,bodies,clock);for(let i=0;i<3;i++)a.model.position[i]=a.physics.position[i];}
      if(a.model){motion.update(a.model as NativeActorModel,clock);pose.evaluate(a.model as NativeActorModel,clock);a.model.flags&=~0x1000;}
     }hud.advancePlayerHud(params,false);};
    tick();assert.equal(game.work[34],0);assert.equal(player.model!.channels[0]!.clip,0);
    assert.equal(run(254).kind,'continue');assert.equal(game.work[34],1);
    tick();assert.equal(game.work[34],2);assert.equal(gmem.cameraActor,player);
    assert.equal(player.workView.getInt32(92,true),960);
    for(let i=0;i<30;i++)tick();
    assert.equal(game.work[34],3);
    const start=[...player.physics!.position];
    gmem.float(0x803520,96);gmem.float(0x80351c,1.2);gmem.word(0x7b92cc,1);
    tick();assert.equal(player.model!.channels[0]!.clip,2);
    gmem.word(0x80352c,1);tick();assert.equal(player.model!.channels[0]!.clip,5);
    gmem.word(0x80352c,0);for(let i=0;i<12;i++)tick();
    assert.notDeepEqual([...player.physics!.position],start);assert.equal(player.workView.getInt16(274,true),96);
    assert.ok(footsteps.length>0);
    if(prepared){
     chaser.workView.setInt32(116,0,true);
     for(let i=0;i<600&&game.work[34]===3;i++)tick();
     assert.equal(game.work[34],5);assert.equal(chaser.model!.channels[0]!.clip,1);
    }else{
     const [x,y,z]=player.model!.position;placement.place(chaser,[x+1,y,z],2);
     tick();assert.equal(game.work[34],4);
    }
    actors.clearPlayers();assert.equal(actors.owns(child),false);assert.equal(entry.ownsPrefix(player),false);assert.equal(gmem.cameraActor,null);
   }finally{
    actors.clearPlayers();actors.releaseAll();if(gmem.cameraBody){pool.releaseBody(gmem.cameraBody);gmem.cameraBody=null;}
    await contexts.pop(0);hud.dispose();ui.dispose();resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam POST_OBJ coordinate marker updates the canonical chaser camera and returns its temporary parts',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,params,lin]=await Promise.all([
   ...['maps','event','character','pchr','ptcl','params'].map(name=>'data/_dat/'+name+'64.bnd'),
   'data/_scr/ha/e99_001_001.lin',
  ].map(read));
  const tables=new NativeSceneTables(maps,events,characters,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(1).file),1000);
  const eventPath='data/_evt/'+tables.event(5).file,raw=await read(eventPath);
  const authored=new NativeEventFile(raw).placements().find(p=>p.type==='object'&&p.group===7&&tables.objectModel(p)?.id===620)!;
  assert.ok(authored);
  const heading=Math.fround(Math.fround(new DataView(authored.data.buffer,authored.data.byteOffset).getInt16(2632,true)*Math.fround(2*Math.PI))/360);
  const markerMask=1<<(500&31);
  for(const kind of ['disabled','pending','live']){
   const prepared=kind==='live',{b,g,contexts}=fixture(1,0x100000);
   const post=decodeLinInstructionAt(prepared?readPreparedLin(prepareLinArtifact(lin)):decodeLin(lin),267);
   assert.equal(post.opcode,0x701d);
   const config={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,config,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const fail=()=>assert.fail('Unexpected camera marker callback');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:fail});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0,{effect:fail,cue:fail,setFlag:fail}),
    memory=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   initializeNativeCameraStaticState(memory);
   const tuning=decodeNativeCameraParameters(params,nativeCameraParameterIndex(1));
   [tuning.pitchDegrees,tuning.distance,tuning.lateralOffset,tuning.heightOffset,tuning.inputSpeed,tuning.minPitchDegrees,tuning.maxPitchDegrees,tuning.zoom]
    .forEach((value,i)=>memory.float(0x7ebbd0+4*i,value));
   const input=new NativeCameraInput(memory,()=>2,{frame:0,sampledFrame:0,x:0,y:0,width:1,height:1,sensitivity:5,captured:false},null);
   const camera=new NativePlayerCamera(memory,pool.lifecycle.players,()=>b.world.flags,()=>pool.lifecycle.ordered(),()=>map,()=>2,input);
   placement.bindChaserStart(()=>!!(b.game.flags[500>>>5]&markerMask),(point,angle)=>camera.placeChaserStart(placement,point,angle));
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    path=>path===eventPath?Promise.resolve(prepared?prepareEventArtifact(raw):raw):read(path),{create:fail,tag:fail},null);
   commands.bindObjectResources(resources);commands.bindParticleResources(resources);
   commands.bindObjectPlacement({create:(p,id,bank)=>placement.createObject(pool,p,id,bank),release:a=>pool.lifecycle.release(a),motion:fail});
   try{
    await commands.event(5);await commands.prepassHandlers.get(0x701d)!(post);
    b.world.flags=0;
    let current:NativePoolActor|null=null;
    if(kind!=='disabled'){
     const playerModel=tables.character(4).body;await resources.model(playerModel);
     const player=pool.allocate(playerModel)!;placement.place(player,[44,-17,authored.position[2]],2);pool.lifecycle.players.player=player;
     b.game.flags[500>>>5]|=markerMask;
     if(kind==='live'){
      const chaserModel=tables.character(1).body;await resources.model(chaserModel);
      current=pool.allocate(chaserModel)!;placement.heading(current,1.25);pool.lifecycle.players.chasers[0]=current;
     }
    }
    assert.equal(commands.execute(post)?.yield,true);await commands.settled();assert.deepEqual(commands.execute(post),{yield:false});
    const resource=contexts.events.find(entry=>entry.id===5)!.resource as NativeEventDataResource;
    const task=resource.runtime.tasks.find(t=>t.type===38&&t.group===7&&t.actors?.some(a=>a instanceof NativePoolActor&&a.id===620))!;
    const slot=task.actors!.findIndex(a=>a instanceof NativePoolActor&&a.id===620),marker=task.actors![slot] as NativePoolActor;
    assert.ok(pool.lifecycle.owns(marker));assert.equal(task.objectSerials![slot],marker.serial);assert.equal(marker.model,null);assert.equal(marker.physics,null);
    assert.equal(pool.models.some(model=>model.actor===marker),false);assert.equal(pool.bodies.some(body=>body.actor===marker),false);
    assert.equal(camera.initializations,kind==='disabled'?0:1);
    const start=[0x317e20,0x317e24,0x317e28,0x317e2c].map(a=>memory.readFloat(a));
    if(kind==='pending'){
     assert.deepEqual(start.slice(0,2),authored.position.slice(0,2));assert.equal(start[3],heading);
     assert.equal(memory.cameraActor,pool.lifecycle.players.player);
    }else assert.deepEqual(start,[0,0,0,0]);
    if(current){
     assert.equal(memory.cameraActor,current);
     assert.deepEqual([...current.physics!.position].slice(0,2),authored.position.slice(0,2));
     assert.equal(current.model!.heading,heading);assert.equal(current.physics!.heading,1.25);
    }
   }finally{
    pool.lifecycle.players.player=null;pool.lifecycle.players.chasers[0]=null;pool.lifecycle.releaseAll();await contexts.pop(0);resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam 7030/38 assigns posted Detect object flags and runs its actual motion markers',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects]=await Promise.all(['maps','event','character','pchr','ptcl'].map(n=>read(`data/_dat/${n}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),paths=new Set(reader.index.assets.map(a=>a.path));
  const cases=[
   {name:'e52_000_001',map:17,event:690,place:1079,command:1085,flag:668},
   {name:'e99_000_001',map:25,event:4,place:613,command:647,flag:511},
  ];
  for(const spec of cases)for(const prepared of [false,true]){
   const {b,g,contexts}=fixture(1,0x100000),cues:number[]=[];
   const raw=await read(`data/_scr/ha/${spec.name}.lin`),file=prepared?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw);
   const post=decodeLinInstructionAt(file,spec.place),select=decodeLinInstructionAt(file,spec.command);
   assert.equal(post.opcode,0x701d);assert.equal(select.opcode,0x7030);assert.equal(select.operands[1],0x38);
   const map=new NativeMapCollision(await read('data/_map/'+tables.map(spec.map).file),1000);
   const resources=new NativeCharacterResources(models,effects,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
    read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const stop=()=>assert.fail('Unexpected Detect object side effect');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:stop});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0,{
    effect:stop,cue:stop,play:id=>cues.push(id),setFlag:id=>writeNativeScriptFlag(b.game.flags,id,1,g),
   });
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>prepared&&path.endsWith('.ev8')?prepareEventArtifact(await read(path)):read(path),{create:stop,tag:stop},null);
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(row,id,bank)=>placement.createObject(pool,row,id,bank),release:a=>pool.lifecycle.release(a),motion:stop});
   try{
    await commands.event(spec.event);
    await commands.prepassHandlers.get(0x701d)!(post);
    assert.equal(pool.lifecycle.size,0);
    b.world.flags=0;
    assert.equal(commands.execute(post)?.yield,true);await commands.settled();
    assert.deepEqual(commands.execute(post),{yield:false});
    const actor=pool.actors.find(a=>a.id===502&&pool.lifecycle.owns(a));
    assert.ok(actor&&actor.physics!.flags&0x8000);
    const channel=actor.model!.channels[0]!,clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},motion=new NativeModelMotion();
    const flag=()=>b.game.flags[spec.flag>>>5]>>>(spec.flag&31)&1;
    assert.equal(actor.workView.getInt32(0,true),0);
    const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host:commands});
    vm.enterBorrowed(select.offset);
    assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,select.nextOffset);
    assert.equal(actor.workView.getInt32(0,true),spec.flag);assert.equal(flag(),0);
    actor.word(36,1);actor.word(1370,0);actor.update!(actor,clock);
    assert.equal(actor.u16(36),0);assert.equal(channel.clip,0);assert.equal(flag(),0);
    actor.word(36,1);actor.word(1370,6);actor.update!(actor,clock);
    assert.equal(channel.clip,1);assert.equal(actor.flags8&0x100,0);assert.equal(flag(),1);
    for(let i=0;i<480&&channel.clip!==2;i++){
     motion.update(actor.model!,clock);actor.update!(actor,clock);
    }
    assert.equal(channel.clip,2);assert.deepEqual(cues,[652]);
    pool.lifecycle.release(actor);
    assert.deepEqual(commands.execute(select),{yield:false});
    assert.equal(pool.lifecycle.size,0);
   }finally{
    for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);
    await contexts.pop(0);resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam 7028/4 runs original inline EVTMDL, DSOCHR and child MSCRIPT before 7028/255',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,sound]=await Promise.all(['maps','event','character','pchr','ptcl','sound'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const tables=new NativeSceneTables(maps,events,characters,models),mapTable=new NativeMapTable(maps),soundTable=new NativeEventSoundTable(sound);
  const paths=new Set(reader.index.assets.map(a=>a.path));
  for(const [id,mapId,childCount] of [[379,114,2],[380,114,2],[385,115,2],[386,115,2],[390,116,2],[391,116,0]] as const){
   const prepared=id%2===0||id===391,section=mapId-114;
   const bytes=await read(`data/_scr/ha/e77_00${section}_004.lin`);
   const loadLin=async(name:string)=>{const raw=await read('data/_scr/ha/'+name);return prepared?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw);};
   const file=prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes);
   const path='data/_evt/'+tables.event(id).file,raw=await read(path),artifact=prepared?prepareEventArtifact(raw):raw;
   const authoredMap=new NativeEventFile(raw).animationTracks().flat().find(row=>row.type==='OBJTYP_DSOMAP')!;
   assert.equal(mapTable.eventMapId(nativeEventMapName(authoredMap.data)),mapId);
   const {b,g,h,contexts,v,at,queue}=fixture(1,0,{},loadLin);
   await contexts.pop(0);h.commit([77,section,4],file);contexts.attachCurrent(file);
   v.setFloat32(at(0x802ca0),32,true);
   // Supply a different ordinary map for one real EV. The inline task
   // controls visibility without replacing the caller's collision map.
   const collisionMapId=id===379?115:mapId;
   const map=new NativeMapCollision(await read('data/_map/'+tables.map(collisionMapId).file),1000);
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async file=>decodeBtx(await read(file),file),async file=>paths.has(file),()=>{});
   const preloader=new NativeCharacterPreloader(characters,resources,state);
   const unexpected=()=>assert.fail('Unexpected player callback');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),motion=new NativeModelMotion(),pose=new NativeModelPose(pool);
   const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],
    modelVisibility:()=>0,preload:character=>preloader.prepare(character),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async file=>file===path?artifact:read(file),{create:unexpected,tag:unexpected},null);
   const common={placement,motion,owns:(a:NativePoolActor)=>pool.lifecycle.owns(a),release:(a:NativePoolActor)=>pool.lifecycle.release(a)};
   const cues:EventSoundRequest[]=[],clock={delta:32,frame:1},samples={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const playback=new NativeEventPlayback(b.memory,contexts,tables,b.game,{eventCamera:b.eventCamera,
    prepareEventMap:async()=>assert.fail('Inline DSOMAP called the installed mode map loader'),
    eventModels:{...common,preload:model=>resources.ensureEventModel(model),allocate:model=>pool.allocate(model)},
    eventCharacters:{...common,pose:()=>pose,preloadCharacter:character=>preloader.prepare(character),preloadMotionSet:bank=>preloader.prepareMotionSet(bank),
     createCharacter:character=>factory.createResidentCharacter(character),bindMotionSet:(a,bank)=>bindNativePlayerMotionBanks(pool,a,characters,bank),
     release:a=>{factory.releaseAttachments(a);common.release(a);}},
    eventSound:{table:soundTable,position:()=>[0,0,0],mix:()=>({volume:100,pan:0}),play:cue=>{cues.push(cue);return {stop(){}};}},
   });
   const bgm:number[]=[],gameplay=new GameplayHost({bgm:async cue=>{bgm.push(cue);}}),fade=new NativeFadeHost(b.fade,new Uint32Array(256),b.modeState,g,()=>{});
   const host={execute:(...args:Parameters<NativeContextCommands['execute']>)=>commands.execute(...args)??
    (args[1]?fade.execute(args[0],args[1]):undefined)??gameplay.execute(args[0],args[1]!) };
   const gates:boolean[]=[];
   const inline=new NativeInlineEvent(contexts,playback,{
    clock:()=>clock,createHost:()=>host,loadScript:loadLin,dialogueBusy:()=>false,holdScript:()=>false,
    enter:()=>gates.push(true),leave:()=>gates.push(false),clearVoice:()=>{},
   });
   commands.bindInlineEvent(inline);commands.bindInlineEventResume(()=>gates.push(false));
   const parent=new ScriptSession(contexts.file,{...b.game,nativeGlobals:g,host},h,loadLin);
   try{
    const declared=decodeLinInstructions(file).filter(c=>c.operands[0]*256+c.operands[1]===id);
    const load=declared.find(c=>c.opcode===0x7022)!;
    const begin=declared.find(c=>c.opcode===0x7028&&c.operands[2]===4)!;
    const end=declared.find(c=>c.opcode===0x7028&&c.operands[2]===255)!;
    assert.ok(load&&begin&&end);
    parent.machine.enterBorrowed(load.offset);
    assert.equal(parent.update(clock.delta)?.kind,'yield',parent.error);await commands.settled();
    assert.equal(parent.update(clock.delta)?.kind,'yield',parent.error);
    const start=begin.offset;
    parent.machine.enterBorrowed(start);
    const parentDepth=h.depth;
    assert.equal(parent.update(clock.delta)?.kind,'yield',parent.error);await commands.settled();
    assert.equal(commands.preparationError,null);assert.equal(parent.update(clock.delta)?.kind,'yield',parent.error);
    const scope=inline.session!;
    assert.ok(scope);assert.equal(parent.machine.pc,start);assert.equal(contexts.execution?.machine,parent.machine);
    assert.equal(b.world.flags&0x10,0x10);assert.equal(g.scriptFlags&0x80000,0x80000);
    assert.equal(contexts.activeEvent,null);assert.equal(queue.pending,false);
    const resource=contexts.events.find(event=>event.id===id)!.resource as NativeEventDataResource;
    // The program's camera must move off its initial all-zero state.
    assert.ok(v.getFloat32(at(0x802ce4),true)>0);
    let maxActors=0,retained=false;
    for(let i=0;i<700&&parent.machine.pc!==end.nextOffset;i++){
     clock.frame++;
     const child=inline.childActive;
     const ticks=scope.timeline.tracks.map(track=>track.ticks);
     const event=child?inline.advanceChild():parent.update(clock.delta);
     assert.notEqual(event?.kind,'blocked',parent.error);
     await inline.settled();
     if(child){assert.equal(parent.machine.pc,start);assert.deepEqual(scope.timeline.tracks.map(track=>track.ticks),ticks);}
     if(commands.hasPendingCommand){
      await commands.settled();assert.equal(commands.preparationError,null);
      if(inline.childActive)inline.advanceChild(true);else parent.update(clock.delta);
     }
     retained||=contexts.events.some(event=>event.resource===resource&&event.flags===0x100);
     advanceFade(b.fade,clock.delta);
     maxActors=Math.max(maxActors,pool.lifecycle.size);
     for(const a of pool.lifecycle.ordered())if(a.model)motion.update(a.model as NativeActorModel,samples);
    }
    assert.equal(parent.machine.pc,end.nextOffset,`EVENT${id}`);assert.ok(retained);
    assert.equal(contexts.execution?.machine,parent.machine);assert.equal(h.depth,parentDepth);
    assert.equal(scope.trace.filter(step=>step.effect==='load-script').length,childCount);
    assert.ok(maxActors>=1);assert.ok(cues.length>=1);assert.equal(pool.lifecycle.size,0);
    assert.equal(b.world.flags&0x10,0);assert.equal(g.scriptFlags&0x80000,0);
    assert.equal(resource.ready,false);assert.deepEqual(gates,[true,false]);assert.equal(queue.pending,false);
   }finally{while(h.depth<8)await contexts.pop(0);pool.lifecycle.releaseAll();resources.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam EVENT343 starts its posted objects before the first animation in 086C40',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,sound]=await Promise.all(['maps','event','character','pchr','ptcl','sound'].map(name=>read('data/_dat/'+name+'64.bnd')));
  const tables=new NativeSceneTables(maps,events,characters,models),mapTable=new NativeMapTable(maps);
  const path='data/_evt/'+tables.event(343).file,raw=await read(path),source=new NativeEventFile(raw);
  const caller=decodeLin(await read('data/_scr/ha/e71_000_004.lin'));
  const switchMode=decodeLinInstructionAt(caller,3905);
  assert.equal(switchMode.opcode,0x7028);assert.deepEqual([...switchMode.operands],[1,87,1]);
  const mapName=nativeEventMapName(source.animationTracks().find(t=>t[0]?.type==='OBJTYP_DSOMAP')![0].data);
  const mapId=mapTable.eventMapId(mapName)!;
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(mapId).file),1000);
  const soundTable=new NativeEventSoundTable(sound),paths=new Set(reader.index.assets.map(a=>a.path));
  for(const asset of [raw,prepareEventArtifact(raw)]){
   const {b,g,contexts,v,at}=fixture(1,0);
   await contexts.pop(0);v.setUint16(at(0x7ecad0),343,true);
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async file=>decodeBtx(await read(file),file),async file=>paths.has(file),()=>{});
   const preloader=new NativeCharacterPreloader(characters,resources,state);
   const unexpected=()=>assert.fail('Unexpected player callback');
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),motion=new NativeModelMotion(),pose=new NativeModelPose(pool);
   const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],
    modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const load=(file:string)=>file===path?Promise.resolve(asset):read(file);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},load,{create:unexpected,tag:unexpected},null);
   const order:number[]=[];
   let failSecond=false;
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(row,modelId,bank)=>{
    if(failSecond&&modelId===614)throw Error('Injected second prop placement failure');
    const actor=placement.createObject(pool,row,modelId,bank);
    if(actor)order.push(modelId);
    return actor;
   },release:actor=>pool.lifecycle.release(actor),motion:unexpected});
   const common={placement,motion,owns:(a:NativePoolActor)=>pool.lifecycle.owns(a),release:(a:NativePoolActor)=>pool.lifecycle.release(a)};
   const mode=new NativeEventRuntimeMode(b.memory,contexts,tables,b.game,load,{eventCamera:b.eventCamera,
    host:()=>commands,dialogueBusy:()=>false,eventPlacements:commands,
    prepareEventMap:async name=>{assert.equal(name,mapName);},
    eventModels:{...common,preload:id=>resources.ensureEventModel(id),allocate:id=>pool.allocate(id)},
    eventCharacters:{...common,pose:()=>pose,preloadCharacter:id=>preloader.prepare(id),preloadMotionSet:id=>preloader.prepareMotionSet(id),
     createCharacter:id=>factory.createResidentCharacter(id),bindMotionSet:(a,id)=>bindNativePlayerMotionBanks(pool,a,characters,id),
     release:a=>{factory.releaseAttachments(a);common.release(a);}},
    eventSound:{table:soundTable,position:()=>[0,0,0],mix:()=>({volume:100,pan:0}),play:()=>({stop(){}})},
    call:()=>{},requestMode:unexpected,previous:()=>({mode:1,submode:0})
   });
   try{
    await mode.phase(0);
    const resource=mode.resource!,task=resource.runtime.tasks.find(task=>task.type===38)!;
    assert.equal(task.group,34);assert.equal(new DataView(task.memory.buffer).getInt32(112,true),20);
    assert.equal(task.actors?.length,2);assert.equal(task.actors.filter(Boolean).length,0);assert.equal(pool.lifecycle.size,0);
    assert.ok(resources.models.has(615)&&resources.models.has(614));
    if(asset!==raw){
     failSecond=true;
     assert.throws(()=>mode.phase(2),/Injected second prop placement failure/);
     assert.equal(task.actors.filter(Boolean).length,0);assert.equal(pool.lifecycle.size,0);
     order.length=0;failSecond=false;
    }
    mode.setClock(32,0);mode.phase(2);
    const props=task.actors.map(actor=>{assert.ok(actor instanceof NativePoolActor);return actor;});
    assert.deepEqual(order,[615,614]);assert.deepEqual(props.map(actor=>actor.id),order);
    assert.deepEqual([...task.objectSerials!],props.map(actor=>actor.serial));
    for(const [index,actor] of props.entries()){
     assert.ok(pool.lifecycle.owns(actor));
     const row=resource.placements.find(p=>p.chunk===task.chunk&&p.index===index)!;
     const model=actor.model!;
     assert.deepEqual([...model.position].slice(0,2),row.position.slice(0,2));
     assert.equal(actor.physics!.ignoreMask&0x800000,0x800000);
     assert.equal(model.u32(248)&3,3);
    }
    await mode.phase(6);
    assert.equal(task.actors,null);assert.ok(props.every(actor=>pool.lifecycle.owns(actor)));
    for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);
    assert.equal(pool.lifecycle.size,0);
   }finally{
    await mode.dispose();
    for(const actor of pool.lifecycle.ordered())pool.lifecycle.release(actor);
    resources.dispose();
   }
  }
 }finally{await reader.close();}
});

test('Steam 086670 starts authored POST_ENM after preparation and leaves actor lifetime with the world',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,tuning]=await Promise.all(['maps','event','character','pchr','ptcl','enemy'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),mapTable=new NativeMapTable(maps);
  const eventPath='data/_evt/'+tables.event(749).file,raw=await read(eventPath);
  const rectPath='data/_evt/mp00_fr00_00_r0.ev8',rect=await read(rectPath);
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(69).file),1000);
  const paths=new Set(reader.index.assets.map(a=>a.path));
  for(const prepared of [false,true]){
   const {b,g,contexts}=fixture(1,0);
   const unexpected=()=>assert.fail('Unexpected EV work owner');
   const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async path=>decodeBtx(await read(path),path),async path=>paths.has(path),()=>{});
   const preloader=new NativeCharacterPreloader(characters,resources,state);
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:unexpected});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),factory=new NativePlayerCreation(characters,pool,placement,{
    ...state,worldFlags:()=>state.worldFlags,initialPosition:()=>[0,0,0],modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:unexpected,motionBanks:unexpected,camera:unexpected,update:unexpected});
   const enemies=new NativePlacedEnemies(factory,{placement,tables,characters,loadTuning:async()=>tuning,collision:()=>map,current:()=>true});
   let permit=false,failSecond=false,preparations=0;
   const pack=(source:Uint8Array)=>prepared?prepareEventArtifact(source):source;
   const manager={eligible:(group:number,id:number)=>permit&&group===2&&(id===1||id===2)};
   const resource=new NativeEventDataResource(749,0,pack(raw),manager,contexts.eventScripts);
   const rectangles=new NativeEventDataResource(0,0,pack(rect),null,contexts.eventScripts);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},read,{
    create:unexpected,tag:unexpected,discard:actor=>enemies.discard(actor),
    async prepare(record,chunk){
     preparations++;
     const allocate=await enemies.prepareGenerated(record,chunk,id=>preloader.prepare(id));
     return ()=>{
      if(failSecond&&record[10]===2&&record[8]===2)throw Error('Injected formation failure');
      return allocate();
     };
    },
   },manager);
   commands.bindObjectResources(resources);
   commands.bindObjectPlacement({create:(row,id,bank)=>placement.createObject(pool,row,id,bank),
    release:actor=>pool.lifecycle.release(actor),motion:unexpected});
   const playback=new NativeEventPlayback(b.memory,contexts,tables,b.game,{eventCamera:b.eventCamera,eventPlacements:commands});
   const adapters={createHost:()=>({execute:unexpected}),loadScript:async()=>unexpected(),dialogueBusy:()=>false};
   try{
    await rectangles.prepare();
    const rectTask=rectangles.runtime.tasks.find(task=>task.type===31)!;
    await playback.prepare(rectangles,()=>true,async()=>{});
    const rectSession=playback.createSession(rectangles,adapters,()=>32);
    playback.start(rectangles,rectSession,32,1);
    assert.ok(rectTask.rectangles?.length);assert.equal(rectSession.timeline.tracks.length,1);
    await rectangles.dispose();
    await resource.prepare();
    await playback.prepare(resource,()=>true,async name=>assert.equal(mapTable.eventMapId(name),69));
    const session=playback.createSession(resource,adapters,()=>32),task=resource.runtime.tasks.find(task=>task.type===33&&task.group===2)!;
    assert.equal(preparations,32);assert.equal(pool.lifecycle.size,0);assert.ok(task.actors?.every(actor=>actor===null));
    permit=failSecond=true;
    assert.throws(()=>playback.start(resource,session,32,1),/Injected formation failure/);
    assert.equal(pool.lifecycle.size,0);assert.ok(task.actors?.every(actor=>actor===null));
    failSecond=false;
    playback.start(resource,session,32,1);
    assert.equal(pool.lifecycle.players.controllerCount,2);
    assert.equal(resource.runtime.tasks.find(task=>task.type===38)?.actors?.filter(Boolean).length,8);
    assert.throws(()=>playback.start(resource,session,32,1),/already started/);
    assert.equal(pool.lifecycle.players.controllerCount,2);
    const first=resource.runtime.placedEnemy(749,2,1)!;
    const actor=first.actor;
    assert.ok(actor instanceof NativePoolActor&&actor.model&&actor.physics);
    assert.equal(actor.eventPlacement,first.record);
    assert.equal(pool.lifecycle.players.controllers[0]?.actor,actor);
    assert.equal(resource.runtime.placedEnemy(749,2,3)?.actor,null);
    assert.equal(resource.runtime.placedEnemy(749,3,1)?.actor,null);
    await resource.dispose();
    assert.equal(task.actors,null);assert.equal(pool.lifecycle.owns(actor),true);
   }finally{await rectangles.dispose();await resource.dispose();pool.lifecycle.releaseAll();resources.dispose();}
  }
 }finally{await reader.close();}
});

test('Steam EVENT635 automatically places the shared player before the EV clock starts',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [maps,events,characters,models,effects,params]=await Promise.all(['maps','event','character','pchr','ptcl','params'].map(name=>read(`data/_dat/${name}64.bnd`)));
  const tables=new NativeSceneTables(maps,events,characters,models),mapTable=new NativeMapTable(maps);
  const path='data/_evt/'+tables.event(635).file,source=await read(path);
  const row=new NativeEventFile(source).placements().find(record=>record.type==='player')!;
  const map=new NativeMapCollision(await read('data/_map/'+tables.map(101).file),1000);
  const paths=new Set(reader.index.assets.map(asset=>asset.path));
  for(const [prepared,cancel] of [[false,false],[true,false],[true,true]]){
   const {b,g,contexts,v,at}=fixture(1,0);
   await contexts.pop(0);v.setUint16(at(0x7ecad0),635,true);
   b.game.nativeBoot.playerModelId=1;
   const state={settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0};
   const resources=new NativeCharacterResources(models,effects,state,read,async file=>decodeBtx(await read(file)),async file=>paths.has(file),()=>{});
   const preloader=new NativeCharacterPreloader(characters,resources,state);
   const unexpected=()=>assert.fail('Unexpected ordinary-mode player side effect');
   const actors={player:null as NativePoolActor|null,chasers:[null,null] as [null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};
   const pool=new NativeActorPool(resources,actors,{worldFlags:()=>b.world.flags,scale:()=>1,
    stateExit:new Map([[1,a=>entry.discardPrefix(a as NativePoolActor)]]),releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),startup=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   let notifyEntry!:()=>void,finishEntry!:()=>void;
   const entryStarted=new Promise<void>(resolve=>{notifyEntry=resolve;});
   const entryGate=new Promise<void>(resolve=>{finishEntry=resolve;});
   const entry=new NativePlayerStateEntry(pool,placement,b.game,characters,params,startup,{alternate500:unexpected,spawnEffect64:unexpected,
    healthRoot:()=>({scaleX:1,scaleY:1}),continueAfterD0BE0:()=>{notifyEntry();return entryGate;}});
   const reset:number[]=[];
   const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>b.world.flags,initialPosition:()=>[0,0,0],
    modelVisibility:()=>0,preload:id=>preloader.prepare(id),update:unexpected,enterState1:a=>entry.enter(a),discardStateEntry:a=>entry.discardPrefix(a),
    motionBanks:(a,bank)=>bindNativePlayerMotionBanks(pool,a,characters,bank),camera:angle=>reset.push(angle!)});
   const load=(file:string)=>file===path?Promise.resolve(prepared?prepareEventArtifact(source):source):read(file);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},load,{create:unexpected,tag:unexpected},null);
   commands.bindPlayer(new NativePlayerCommand(contexts,b.game,factory,placement,{debug:false,chasers:unexpected,camera:unexpected,
    restorePlayer:unexpected,restoreChasers:unexpected,floor:unexpected,noFloorMode:unexpected,scheduleAC1D0:unexpected}));
   const calls:number[]=[];
   const mode=new NativeEventRuntimeMode(b.memory,contexts,tables,b.game,load,{eventCamera:b.eventCamera,host:()=>commands,dialogueBusy:()=>false,eventPlacements:commands,
    prepareEventMap:async name=>assert.equal(mapTable.eventMapId(name),101),call:address=>calls.push(address),requestMode:unexpected,previous:()=>({mode:1,submode:0})});
   try{
    b.world.flags|=0x100000;
    await mode.phase(0);
    assert.ok(preloader.trace.some(step=>step.character===1&&step.stage==='ready'));assert.equal(pool.lifecycle.size,0);
    assert.equal(mode.session?.phase,'ready');
    const task=mode.resource!.runtime.tasks.find(task=>task.type===32)!;
    assert.equal(task.actors,null);assert.equal(task.records.length,1);
    b.world.flags&=~0x100000;
    mode.setClock(32,1);
    const started=mode.phase(2)!;
    await entryStarted;
    assert.ok(mode.preparing);assert.equal(mode.session?.phase,'ready');assert.equal(actors.player,null);assert.equal(calls.length,0);
    assert.throws(()=>mode.phase(2),/already started/);
    if(cancel){
     const stopped=mode.dispose(),cancelled=assert.rejects(started,/cancelled/);
     finishEntry();await cancelled;await stopped;
     assert.equal(pool.lifecycle.size,0);assert.equal(startup.cameraBody,null);assert.equal(actors.player,null);assert.deepEqual(calls,[]);
    }else{
     finishEntry();await started;
     const actor=actors.player as NativePoolActor|null;
     assert.ok(actor?.model&&actor.physics);assert.equal(actor.stateId,1);assert.ok(entry.ownsPrefix(actor));
     assert.equal(actor.update,null);assert.ok(actor.model.motionSet);
     assert.deepEqual([...actor.model.position].slice(0,2),row.position.slice(0,2));
     assert.ok(Math.abs(actor.model.position[2]-row.position[2])<.00001);
     assert.ok(Math.abs(actor.model.heading-row.rotationDegrees*Math.PI/180)<.00001);
     assert.deepEqual(reset,[0]);assert.ok(calls.includes(0x25d0));assert.equal(mode.session?.phase,'running');
     const queue=new NativeModeQueue(b.memory,b.modeState,g,phase=>mode.phase(phase),true,{
      call:()=>{},callback:()=>()=>{},backgroundBusy:()=>false,fadeBusy:()=>false,soundOwnerPresent:()=>false,
      screenEffectActive:()=>false,retainedPlayerPresent:()=>!!actors.player,
      releaseActors:()=>{
       assert.equal(task.active,false);assert.ok(pool.lifecycle.owns(actor));
       pool.lifecycle.clearPlayers();pool.lifecycle.releaseAll();
      },releaseTemporarySound:unexpected,restorePlayer:unexpected,drainMapJobs:()=>true,
     });
     queue.request(1,0,1024);
     for(let i=0;i<30&&queue.pending;i++){queue.pump(32);await queue.settled();}
     assert.equal(queue.pending,false);assert.equal(actors.player,null);
     assert.equal(pool.lifecycle.size,0);assert.equal(startup.cameraBody,null);
    }
   }finally{finishEntry();await mode.dispose();pool.lifecycle.clearPlayers();pool.lifecycle.releaseAll();resources.dispose();}
  }
 }finally{await reader.close();}
});

test('086C40 prepares posted WCM before phase 2 and accepts it through the existing mode owner',async()=>{
 const {b,contexts,v,at}=fixture();
 await contexts.pop(0);
 const table=Buffer.alloc(104);
 table.writeBigUInt64LE(40n,24);table.writeUInt32LE(2,32);
 table.writeBigUInt64LE(88n,64);table.write('fixture.ev8',88);
 v.setUint16(at(0x7ecad0),1,true);
 const stride=56+2636,source=Buffer.alloc(324+stride);
 source.write('EvtMake ver 0.1');source.writeUInt32LE(1,264);source.write('OBJTYP_POST_WCM',268);
 source.writeUInt32LE(308,300);source.writeUInt32LE(16+stride,304);
 source.writeUInt32LE(stride,308);source.writeUInt32LE(1,312);source.writeUInt32LE(16,316);
 source.writeUInt32LE(0xc0010000,324);source.writeUInt32LE(4,344);
 for(const [i,[offset,size]] of [[0,80],[80,2480],[2560,32],[2592,4]].entries()){
  source.writeUInt32LE(offset,348+i*8);source.writeUInt32LE(size,352+i*8);
 }
 const empty=new Uint8Array(0),calls:string[]=[];
 const mode=new NativeEventRuntimeMode(b.memory,contexts,new NativeSceneTables(empty,table,empty,empty),b.game,async()=>source,{eventCamera:b.eventCamera,
  host:()=>({execute:()=>undefined}),dialogueBusy:()=>false,
  eventPlacements:{
   async prepareEventPlacements(resource,task,current){
    assert.equal(task.type,34);assert.equal(resource.id,1);assert.ok(current());calls.push('prepare');
   },
   startEventPlacements(resource){assert.equal(resource.runtime.tasks[0].active,true);calls.push('start');}
  },
  call:()=>{},requestMode:()=>{},previous:()=>({mode:1,submode:0})
 });
 await mode.phase(0);assert.deepEqual(calls,['prepare']);
 mode.phase(2);assert.deepEqual(calls,['prepare','start']);
 assert.throws(()=>mode.phase(2),/already started/);assert.deepEqual(calls,['prepare','start']);
 const task=mode.resource!.runtime.tasks[0];
 await mode.phase(6);assert.equal(task.active,false);
});

test('Steam event skip uses the CPK choice for mode return and movie-only skip', {skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),load=(path:string)=>reader.bytes(path);
 let mode:NativeEventRuntimeMode|undefined;
 try{
  const [events,strings,flash,fonts,params,sound]=await Promise.all(['event','strings','FlashTexUV','Font_Rule','params','sound'].map(name=>load(`data/_dat/${name}64.bnd`)));
  const localized=new NativeLocalizedTextTable(strings);
  const [prompt,yes,no]=[267,268,269].map(id=>localized.read(id,3));
  assert.ok(prompt&&yes&&no);
  for(const eventId of [64,65]){
  const {b,g,contexts,v,at}=fixture(1,0,{},name=>load('data/_scr/ha/'+name));
  g.platformQuery=()=>2;
  await contexts.pop(0);
  v.setUint16(at(0x7ecad0),eventId,true);
  [40,7,3].forEach((id,index)=>v.setUint16(at(0x7ecad2)+2*index,id,true));
  const globals=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  initializeNativeUiStaticState(globals);
  globals.byte(0x2fcf68,1);
  const unused=new Uint8Array(),tables=new NativeSceneTables(unused,events,unused,unused),palette=readFadePalette(params);
  const ui=new NativeUiResources({worldFlags:()=>b.world.flags,resolve:(name,kind)=>nativeUiResourcePath(name,kind,3),load,
   texture:async data=>{const decoded=decodeNativeUiTexture(data);return {width:decoded.width,height:decoded.height,resource:decoded};},
   releaseTexture:()=>{},occupied:()=>false});
  const gameUi=new NativeGameUi(ui,b.game,globals,new NativeFlashTable(flash),()=>2),rules=new NativeFontRules(fonts);
  const style=nativeDialogueSpeakerStyle(params),history=new NativeDialogueHistory(b.memory,id=>!style(id).speakerAlternate);
  const cleanup=new NativeModeCleanup(b.memory,sound,contexts,ui,createNativePlayerFixture().pool,new NativeBpeRuntime<never>(NativeRandom.seeded(0)).pools,()=>false);
  cleanup.finishEventScripts=(clearLin,current)=>finishNativeEventScripts(contexts,b.game,history,{
   clearLin,current,hideWindow:alternate=>ui.setGlobalVisible(alternate?2:0,false),stopEffects:()=>assert.fail('Unexpected skipped sound stop'),
  });
  const fail=()=>assert.fail('Unrelated choice or LIN dispatch');
  const cues:number[]=[],leaves:number[]=[],released:boolean[]=[],requests:number[][]=[];
  let input:{advance?:boolean;choiceDirection?:number}={},finishes=0,opens=0;
  let holdScript=true,pauses=0,resumes=0,movieStops=0,paused=false;
  let glyphs:ReturnType<typeof gameUi.choiceText>=[];
  gameUi.bindChoice({lock:fail,hud:fail,interruptCamera:fail,captureReady:()=>{},sound:id=>cues.push(id)});
  mode=new NativeEventRuntimeMode(b.memory,contexts,tables,b.game,load,{eventCamera:b.eventCamera,
   host:()=>({execute:command=>eventId===65&&[0x7005,0x701a,0x7029,0x7011].includes(command.opcode)?undefined:fail()}),
   dialogueBusy:()=>false,scriptUiPending:()=>holdScript,takeDialogueInput:()=>input,
   advanceUiPlayback:()=>{ui.advanceDisplayPass(0);ui.advanceDisplayPass(1);},
   loadUiSubmission:async()=>{
    await gameUi.prepareChoice();
    return {prepare:()=>{glyphs=gameUi.choiceText(rules);return {deferred:true,submit:()=>({prepared:glyphs.length,gpuDraws:0})};},dispose:()=>gameUi.releaseChoice()};
   },
   openEventSkip(){
    opens++;
    let result:0|1|undefined;
    gameUi.openEventSkipChoice(prompt,[yes,no],selected=>{result=selected;});
    return {ready:Promise.resolve(),advance(delta,sample){gameUi.updateChoice(delta,sample);return result;},close(skipped){
     released.push(skipped);
     if(!skipped)gameUi.resetChoice();
    }};
   },
   pauseEventMovie(){assert.equal(eventId,65);assert.equal(paused,false);paused=true;pauses++;
    return ()=>{assert.equal(paused,true);paused=false;resumes++;};
   },
   stopEventMovie(){assert.equal(paused,true);movieStops++;},
   call(address,rate,index){
    leaves.push(address);
    if(address===0x25d0)startFadeFromColor(b.fade,rate,index,palette);
    if(address===0x2630)startFadeToColor(b.fade,rate,index,palette);
    if(address===0xf2470)gameUi.startAcceptedEventChoiceOutro();
    if(address===0xf2410)gameUi.advanceAcceptedEventChoiceOutro(rate);
    if(address===0xf24a0)gameUi.resetChoiceForEventExit();
   },
   async finishScripts(current){finishes++;await cleanup.finishEventExit(current);},
   requestMode:(...args)=>requests.push(args),previous:()=>({mode:1,submode:0})
  });
  const ev=mode;
  await ev.phase(0);ev.phase(2);
  let frame=0;
  const tick=async(start=false,sample:typeof input={})=>{
   input=sample;
   v.setUint32(at(0x80352c),start?0x2000000:0,true);
   if(b.world.flags&0x400000)advanceFade(b.fade,32);
   ev.setClock(32,++frame);ev.phase(3);await ev.settled();
   if(movieStops===1&&(g.scriptFlags&0x100)){
    assert.equal(paused,false);
    ev.session!.completeMovie(33);contexts.pc=ev.session!.machine!.pc;
    endNativeMovie(globals,g);holdScript=true;
   }
   ev.phase(5);
  };
  const until=async(done:()=>boolean)=>{
   for(let n=0;n<170&&!done();n++)await tick();
   assert.ok(done());
  };
  await tick(true);await tick();
  assert.equal(opens,0);
  assert.equal(contexts.host.depth,7);
  assert.ok(reader.sources.some(source=>source.path.endsWith(eventId===64?'/e00_000_200.lin':'/e00_001_000.lin')));
  // The actual MSCRIPT and LIN are installed. Hold LIN dispatch to exercise
  // the mode's countdown and prompt without replaying the event dialogue.
  const wait=new DataView(ev.memory.buffer);
  await until(()=>ev.task.count===4&&wait.getInt32(32,true)===32);
  if(eventId===65){
   ev.session!.machine!.enterBorrowed(33);
   holdScript=false;await tick();
   assert.deepEqual(ev.lastEvent,{kind:'movie',offset:33,movieId:0,mode:0});
   beginNativeMovie(globals,g,0,()=>{});
   await until(()=>wait.getInt32(32,true)===0&&v.getInt32(at(0x76a414),true)<=0);
  }else{
   await tick(true);
   assert.equal(opens,0);
   assert.equal(wait.getInt32(32,true),0);
  }
  const eventDepth=contexts.host.depth;
  const open=async()=>{
   await tick(true);
   assert.equal(opens,released.length);
   await tick();
   assert.equal(g.scriptFlags&0x40,0x40);
   assert.equal(b.world.flags&0x8000,0x8000);
   const time=ev.session!.timeline.tracks[0]!.ticks,pc=contexts.pc;
   await until(()=>gameUi.choiceStatus?.phase==='waiting');
   assert.equal(ev.session!.timeline.tracks[0]!.ticks,time);
   assert.equal(contexts.pc,pc);
   assert.equal(gameUi.choiceStatus?.selected,1);
   assert.equal(gameUi.choiceCaptureBucket,4106);
   assert.deepEqual(glyphs.map(text=>[text.sourceText,text.bucket]),[prompt,yes,no].map(text=>[text,4108]));
  };
  await open();
  await tick(false,{advance:true});
  await until(()=>released.length===1);
  assert.deepEqual(released,[false]);
  assert.equal(wait.getInt32(32,true),1920);
  assert.equal(b.world.flags&0x8000,0);
  assert.equal(g.scriptFlags&0x60,0x20);
  if(eventId===65){
   assert.equal(g.scriptFlags&0x100,0x100);assert.equal(contexts.pc,33);
   assert.deepEqual([pauses,resumes,movieStops],[1,1,0]);
  }
  assert.equal(contexts.host.depth,eventDepth);
  assert.deepEqual(requests,[]);
  await until(()=>wait.getInt32(32,true)===0);
  await open();
  await tick(false,{choiceDirection:-1});
  await tick(false,{advance:true});
  assert.deepEqual(released,[false,true]);
  assert.equal(gameUi.choiceStatus?.phase,'accepted');
  assert.equal(b.fade.rate,15);
  if(eventId===65){
   assert.equal(ev.task.count,6);
   assert.equal(ev.memory[37],0);assert.equal(contexts.pc,33);
   await until(()=>movieStops===1);
   assert.equal(ev.task.count,5);assert.equal(contexts.pc,38);
   assert.equal(gameUi.choiceStatus,null);
   const cursor=ev.session!.timeline.tracks[0]!.ticks;
   await tick();await tick();
   assert.equal(ev.task.count,5);assert.equal(ev.session!.timeline.tracks[0]!.ticks,cursor);
   await tick();
   assert.equal(ev.task.count,4);
   assert.deepEqual([pauses,resumes,movieStops,finishes],[2,2,1,0]);
   assert.ok(!leaves.includes(0xbdc80));assert.deepEqual(requests,[]);
   assert.equal(contexts.host.depth,eventDepth);assert.equal(ev.session!.machine!.pc,38);
   assert.equal(b.game.work[6],0);
   holdScript=false;await until(()=>b.game.work[6]===1);
   assert.ok(ev.session!.timeline.releaseRequested);
  }else{
   assert.deepEqual(leaves.slice(-2),[0xbdc80,0x2630]);
   await until(()=>requests.length===1);
   assert.equal(finishes,1);
   assert.equal(contexts.host.depth,8);
   assert.equal(gameUi.choiceStatus,null);
   assert.deepEqual(requests,[[1,0,1024]]);
   assert.deepEqual([0,2,4].map(offset=>v.getUint16(at(0x7b972c)+offset,true)),[40,7,3]);
   assert.equal(v.getUint16(at(0x7ba296),true),4); // Keyboard-only line and three unconditional lines.
   for(let i=0;i<4;i++)assert.equal(v.getInt16(at(0x7ba298)+776*i,true),72);
   assert.equal(cleanup.trace.filter(address=>address===0xa3130).length,2);
  }
  assert.deepEqual(cues,[2,5,2]);
  await ev.dispose();mode=undefined;
  }
 }finally{await mode?.dispose();await reader.close();}
});

test('Steam A2B40 scans pending MSCRIPT cases on canonical original and prepared LIN contexts',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd'),style=nativeDialogueSpeakerStyle(params);
  const assets=await Promise.all(['e04_175_000','e05_090_000'].map(async name=>({name,
   ev:await reader.bytes(`data/_evt/${name}.ev8`),lin:await reader.bytes(`data/_scr/ha/${name}.lin`),
  })));
  for(const {name,ev,lin} of assets)for(const prepared of [false,true]){
   let loads=0;
   const {b,h,contexts,v,at}=fixture(1,0,{},async filename=>{
    assert.equal(filename,name+'.lin');loads++;
    return prepared?readPreparedLin(prepareLinArtifact(lin)):lin;
   });
   await contexts.pop();
   const resource=new NativeEventDataResource(1,0,prepared?prepareEventArtifact(ev):ev,null,contexts.eventScripts);
   await resource.prepare();contexts.activeEvent=resource;
   const history=new NativeDialogueHistory(b.memory,id=>!style(id).speakerAlternate);
   const steps:{work:number;depth:number;alternate:boolean;voice:number}[]=[];
   let clears=0;
   try{
    await finishNativeEventScripts(contexts,b.game,history,{
     clearLin:()=>contexts.clearForMode({mode:1,modeFlags:0,releaseScriptUi:()=>{clears++;},
      texture:()=>assert.fail('Unexpected skipped texture'),ui:()=>assert.fail('Unexpected skipped UI'),
      io:()=>assert.fail('Unexpected skipped I/O'),call:()=>{},
     }),
     hideWindow:alternate=>steps.push({alternate,work:b.game.work[6],depth:h.depth,voice:v.getInt32(at(0x769b00),true)}),
     stopEffects:()=>assert.fail('Unexpected skipped sound stop'),
    });
    assert.equal(clears,2);assert.equal(loads,1);assert.equal(h.depth,8);
    assert.strictEqual(contexts.activeEvent,resource);assert.ok(resource.ready);
    assert.equal(b.game.work[6],0);
    const cases=steps.filter(step=>step.depth===6&&step.alternate);
    assert.deepEqual(cases.map(step=>step.work),name==='e04_175_000'?[1,0]:[1,2,0]);
    assert.equal(v.getUint16(at(0x7ba296),true),name==='e04_175_000'?3:0);
    if(name==='e05_090_000'){
     assert.equal(b.game.work[0],960);assert.equal(cases[1].voice,35);
    }
   }finally{await resource.dispose();}
   assert.equal(contexts.eventScripts.rows.length,0);
  }
  const {ev,lin}=assets[0];
  let started!:()=>void,resume!:(bytes:Uint8Array)=>void;
  const loading=new Promise<void>(resolve=>{started=resolve;});
  const pending=new Promise<Uint8Array>(resolve=>{resume=resolve;});
  const {b,h,contexts,v,at}=fixture(1,0,{},()=>{started();return pending;});
  await contexts.pop();
  const resource=new NativeEventDataResource(1,0,ev,null,contexts.eventScripts);
  await resource.prepare();
  try{
   let current=true;
   const finish=finishNativeEventScripts(contexts,b.game,new NativeDialogueHistory(b.memory,id=>!style(id).speakerAlternate),{
    current:()=>current,
    clearLin:async()=>{while(h.depth<8)await contexts.pop();},
    hideWindow:()=>assert.fail('Cancelled LIN already executed'),stopEffects:()=>assert.fail('Unexpected skipped sound stop'),
   });
   await loading;current=false;resume(lin);
   await assert.rejects(finish,/cancelled by context change/);
   assert.equal(h.depth,8);assert.equal(b.game.work[6],0);assert.equal(v.getUint16(at(0x7ba296),true),0);
  }finally{await resource.dispose();}
 }finally{await reader.close();}
});

test('Steam dialogue history pairs actual voice coordinates and preserves the saved ring boundary',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [raw,params,narratorRaw]=await Promise.all(['data/_scr/ha/e00_005_000.lin','data/_dat/params64.bnd','data/_scr/ha/e00_000_200.lin'].map(path=>reader.bytes(path)));
  const file=readPreparedLin(prepareLinArtifact(raw)),style=nativeDialogueSpeakerStyle(params);
  const {b,g,v,at}=fixture();
  const history=new NativeDialogueHistory(b.memory,id=>!style(id).speakerAlternate);
  const dialogue=new DialogueHost({nativeGlobals:g,windowState:b.dialogueWindow,history});
  const gameplay=new GameplayHost({nativeVoice:{memory:b.memory,busy:()=>false},voice:async()=>{}});
  const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared'});
  const row=at(0x7ba298)+776*255;
  v.setUint16(at(0x7ba294),255,true);v.setUint16(at(0x7ba296),255,true);
  dialogue.execute(decodeLinInstructionAt(file,227),vm);
  gameplay.execute(decodeLinInstructionAt(file,230),vm);
  dialogue.execute(decodeLinInstructionAt(file,244),vm);
  assert.deepEqual([0,2,4,6].map(offset=>v.getInt16(row+offset,true)),[17,17,0,2]);
  const text=new TextDecoder('utf-16le').decode(b.memory.subarray(row+8,row+776)).split('\0')[0];
  assert.equal(text.split('\n').length,3);
  assert.ok(text.includes(style(17).speakerAlternate?'#R06#.':'#R02#.'));
  assert.ok(!text.includes('<CLT'));
  assert.equal(v.getInt32(at(0x769b00),true),-1);
  assert.equal(v.getUint16(at(0x7ba294),true),0);
  assert.equal(v.getUint16(at(0x7ba296),true),256);
  assert.ok(dialogue.active&&dialogue.revealing);
  for(const narration of [decodeLin(narratorRaw),readPreparedLin(prepareLinArtifact(narratorRaw))]){
   const narratorVm=new LinMachine(narration,{host:dialogue,work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared'});
   const speaker=decodeLinInstructionAt(narration,43),line=decodeLinInstructionAt(narration,49);
   assert.deepEqual([speaker.opcode,speaker.operands[0],line.opcode],[0x7015,72,0x7001]);
   dialogue.execute(speaker,narratorVm);
   assert.equal(dialogue.speakerId,-1);assert.equal(v.getInt32(at(0x769af0),true),-1);
   dialogue.execute(line,narratorVm);
   const last=history.read(255);
   assert.equal(last.speaker,72);assert.equal(last.voice,null);assert.ok(last.sourceText.includes('#R09#.'));
  }
 }finally{await reader.close();}
});

test('Steam assisted skip stops only the live movie or advances the existing exit task without opening a choice',async()=>{
 const {b,g,contexts,v,at}=fixture(1,0);
 await contexts.pop(0);
 const events=Buffer.alloc(80),unused=new Uint8Array(),calls:number[]=[];
 events.writeBigUInt64LE(40n,24);events.writeUInt32LE(1,32);
 events.writeBigUInt64LE(64n,40);events.write('fixture.ev8',64);
 let movieStops=0;
 const mode=new NativeEventRuntimeMode(b.memory,contexts,new NativeSceneTables(unused,events,unused,unused),b.game,async()=>mscriptEvent([{start:600,end:610,script:[1,2,3]}]),{eventCamera:b.eventCamera,
  host:()=>({execute:()=>assert.fail('Unexpected LIN dispatch')}),dialogueBusy:()=>false,
  openEventSkip:()=>assert.fail('Assisted skip must not acquire the modal owner'),
  stopEventMovie:()=>{movieStops++;},
  call:address=>{
   calls.push(address);
   if(address===0x2630)b.world.flags|=0x400000;
  },requestMode:()=>{},previous:()=>({mode:1,submode:0})
 });
 try{
  await mode.phase(0);mode.phase(2);
  v.setUint32(at(0x7b9360),0x100,true);
  for(let i=1;i<=126;i++){mode.setClock(32,i);mode.phase(3);}
  g.scriptFlags|=0x100;
  v.setUint32(at(0x80352c),0x2000000,true);
  mode.setClock(32,127);mode.phase(3);
  assert.equal(movieStops,1);
  assert.equal(mode.task.count,4);
  assert.equal(mode.memory[37],0);
  assert.deepEqual(calls,[0x25d0]);
  g.scriptFlags&=~0x100;
  v.setUint32(at(0x80352c),0x2000000,true);
  mode.setClock(32,128);mode.phase(3);
  assert.equal(mode.task.count,3);
  assert.equal(mode.memory[37],1);
  assert.equal(mode.memory[39],0);
  assert.equal(b.world.flags&0x8000,0);
  assert.deepEqual(calls,[0x25d0,0xbdc80]);
  mode.setClock(32,129);mode.phase(3);
  assert.equal(v.getUint32(at(0x80352c),true),0);
  assert.deepEqual(calls,[0x25d0,0xbdc80,0x2630]);
 }finally{await mode.dispose();}
});

test('event UI phase owns the signed opening timer and preserves the suspended phase 3 clock',async()=>{
 const lin=syntheticLin([...op(0x7019,1),...op(0x7001,0,0),...op(0x7025)],['Fixture dialogue']);
 let release!:(bytes:Uint8Array)=>void;
 const load=new Promise<Uint8Array>(resolve=>{release=resolve;});
 const {b,g,contexts,v,at}=fixture(1,0x800000,{},()=>load);
 await contexts.pop(0);
 const eventTable=Buffer.alloc(80);
 eventTable.writeBigUInt64LE(40n,24);eventTable.writeUInt32LE(1,32);
 eventTable.writeBigUInt64LE(64n,40);eventTable.write('fixture.ev8',64);
 const unused=new Uint8Array(0);
 const tables=new NativeSceneTables(unused,eventTable,unused,unused);
 const dialogue=new DialogueHost({windowState:b.dialogueWindow});
 const presentation:string[]=[];let verifySubmission=false;
 const mode=new NativeEventRuntimeMode(b.memory,contexts,tables,b.game,async()=>mscriptEvent([{start:0,end:100,script:[1,2,3]}]),{eventCamera:b.eventCamera,
  host:()=>({execute:()=>undefined}),dialogueBusy:()=>false,dialogue,
  advanceUiPlayback:()=>{
   if(!verifySubmission)return;
   presentation.push('playback');
   assert.equal(v.getInt32(at(0x766bf8),true),6);
   assert.equal(v.getInt32(at(0x766bfc),true),-2);
   assert.equal(v.getInt32(at(0x76708c),true),0);
  },
  prepareUiSubmission:(clock,host)=>{
   if(!verifySubmission)return {submit:()=>{throw Error('UI submission fixture disabled');}};
   presentation.push('glyphs');
   assert.deepEqual(clock,{frame:6,delta:32});assert.equal(host,dialogue);
   assert.equal(host?.text,'F');
   assert.equal(v.getInt32(at(0x76708c),true),31);
   return {glyphCursor:[100,-32],submit:()=>{
    presentation.push('submit');
    return {prepared:1,gpuDraws:1};
   }};
  },
  call:()=>{},requestMode:()=>assert.fail('Unexpected mode request'),previous:()=>({mode:1,submode:0})
 });
 try{
  await mode.phase(0);mode.phase(2);
  g.textDelay=33;
  mode.setClock(32,1);mode.phase(3);
  assert.equal(mode.preparing,true);
  mode.advanceDialogueUiPhase();
  assert.equal(g.textDelay,33);
  mode.setClock(192,2);release(lin);await mode.settled();
  mode.phase(3);
  assert.equal(g.textDelay,640);
  mode.advanceDialogueUiPhase();
  assert.equal(g.textDelay,608,'UI uses the delta of the suspended LIN sample');
  mode.phase(3);mode.advanceDialogueUiPhase();
  assert.equal(g.textDelay,608,'Repeated callback must not debit the same frame');

  g.textDelay=31;
  mode.setClock(32,3);mode.phase(3);
  const waitPc=contexts.pc;
  mode.memory[38]=2;mode.phase(5);
  assert.equal(g.textDelay,31,'Native predicate requires +38 equal to one');
  mode.memory[38]=1;
  mode.advanceDialogueUiPhase();
  assert.equal(g.textDelay,31);
  mode.setClock(32,4);mode.phase(3);
  assert.equal(mode.lastEvent?.kind,'yield');assert.equal(contexts.pc,waitPc);
  assert.equal(dialogue.revealing,false);
  assert.equal(g.textDelay,31);
  assert.throws(()=>mode.phase(5),/UI submission/);
  assert.equal(mode.lastUiSubmission,undefined);
  assert.equal(g.textDelay,0);
  assert.equal(contexts.pc,waitPc,'UI tick must not dispatch LIN');
  mode.setClock(32,5);mode.phase(3);
  assert.equal(dialogue.revealing,true);
  assert.ok(contexts.pc>waitPc);
  g.textDelay=-1;mode.advanceDialogueUiPhase();
  assert.equal(b.dialogueWindow.openingTicks,-1);
  g.textDelay=0;verifySubmission=true;
  v.setInt32(at(0x76708c),31,true);
  mode.setClock(32,6);mode.phase(3);mode.phase(5);mode.phase(5);
  assert.deepEqual(presentation,['glyphs','playback','submit']);
  assert.deepEqual(mode.lastUiSubmission,{frame:6,delta:32,prepared:1,gpuDraws:1});
 }finally{
  await mode.dispose();
  while(contexts.host.depth<8)await contexts.pop(0);
 }
});
test('late event UI submission lease is released after mode cancellation',async()=>{
 const {b,g,contexts}=fixture();
 await contexts.pop(0);
 const eventTable=Buffer.alloc(80),unused=new Uint8Array(0);
 eventTable.writeBigUInt64LE(40n,24);eventTable.writeUInt32LE(1,32);
 eventTable.writeBigUInt64LE(64n,40);eventTable.write('fixture.ev8',64);
 const tables=new NativeSceneTables(unused,eventTable,unused,unused);
 let begin!:()=>void,finish!:()=>void,releases=0;
 const entered=new Promise<void>(r=>{begin=r;}),pending=new Promise<void>(r=>{finish=r;});
 const mode=new NativeEventRuntimeMode(b.memory,contexts,tables,b.game,async()=>mscriptEvent([{start:0,end:100,script:[1,2,3]}]),{eventCamera:b.eventCamera,
  host:()=>({execute:()=>undefined}),dialogueBusy:()=>false,
  call:()=>{},requestMode:()=>assert.fail('Unexpected mode request'),previous:()=>({mode:1,submode:0}),
  loadUiSubmission:async()=>{
   begin();await pending;
   return {prepare:()=>assert.fail('Cancelled UI owner cannot submit'),dispose:()=>{releases++;}};
  }
 });
 const creating=Promise.resolve(mode.phase(0));
 const cancelled=assert.rejects(creating,/event UI preparation cancelled/);
 await entered;
 assert.equal(contexts.activeEvent,null);
 await mode.dispose();
 finish();
 await cancelled;
 await mode.dispose();
 assert.equal(releases,1);assert.equal(mode.session,null);assert.equal(mode.resource,null);
 assert.equal(contexts.activeEvent,null);assert.equal(contexts.host.depth,8);
 assert.equal(g.textDelay,0);
});
test('7028 fades and rewinds before queueing, preserves original game flag4',()=>{const f=fixture(1,0);f.b.game.gameFlags.flags=4;assert.equal(f.vm.step().kind,'yield');assert.equal(f.vm.pc,f.vm.file.bytecodeOffset);assert.equal(f.queue.pending,false);assert.equal(f.b.fade.rate,15);assert.equal(f.b.world.flags&0x400000,0x400000);assert.equal(f.g.scriptFlags&1,1);assert.equal(f.contexts.pc,f.vm.pc);});
test('7028 mode1 saves shared coordinates/PC and A2F80 eligible actor bits without duplicating resources',async()=>{const f=fixture(),a=new NativePoolActor(0);a.id=65534;a.characterId=65533;a.flags=256;a.model=new NativeActorModel(0);[1.25,-2.5,7].forEach((n,i)=>a.model!.float(8+4*i,n));const excluded=new NativePoolActor(1);excluded.flags=256;excluded.flags8=4096;f.actors.push(a,excluded);let disposed=0;await f.contexts.loadEvent(7,async()=>({flags:0,prepare:async()=>{},dispose:()=>{disposed++;}}));const ev=f.contexts.events[0].resource;
 assert.equal(f.vm.step().kind,'yield');assert.equal(f.vm.pc,f.vm.file.bytecodeOffset+5);assert.equal(f.contexts.pc,f.vm.pc);assert.deepEqual(f.command.returnScript,[40,7,3]);assert.equal(f.command.eventId,64);assert.deepEqual(f.queue.previous,{mode:1,submode:0});assert.deepEqual(f.b.modeState,{mode:1,submode:1});assert.equal(f.queue.flags,513);assert.equal(f.v.getInt32(f.at(0x76a198),true),1);assert.equal(f.v.getInt32(f.at(0x76a1a8),true),-2);assert.equal(f.v.getInt32(f.at(0x76a1ac),true),-3);assert.deepEqual([0,1,2].map(i=>f.v.getFloat32(f.at(0x76a1b0)+4*i,true)),[1.25,-2.5,7]);assert.equal(f.contexts.events[0].resource,ev);assert.equal(disposed,0);assert.equal(f.h.depth,7);
});
test('A2F80 saves at most16 matching actors in canonical list order',()=>{const f=fixture();for(let i=0;i<20;i++){const a=new NativePoolActor(i);a.flags=256;a.id=100+i;a.model=new NativeActorModel(i);f.actors.push(a);}f.vm.step();assert.equal(f.v.getInt32(f.at(0x76a198),true),16);assert.equal(f.v.getInt32(f.at(0x76a1a8+15*20),true),115);});
test('mode11 adds800 and clears only actual saved-dialogue branch',()=>{const f=fixture(11);f.g.scriptFlags=0x20000;f.v.setInt8(f.at(0x767e30),1);f.v.setInt32(f.at(0x7b975c),123,true);f.vm.step();assert.equal(f.queue.flags,2561);assert.deepEqual(f.calls,['savedDialogue']);assert.equal(f.g.scriptFlags&0x20000,0);assert.equal(f.v.getInt32(f.at(0x7b975c),true),0);});
test('7028 unsupported modes fail without a successful PC advance',()=>{const f=fixture(3);assert.equal(f.vm.step().kind,'blocked');assert.equal(f.vm.pc,f.vm.file.bytecodeOffset);assert.equal(f.queue.pending,false);});
test('BBC70 executes LIFO, preserves old phase6 before selecting new callback, and finalizes once',()=>{const f=fixture();f.vm.step();for(let n=0;n<6;n++)f.queue.pump(32);assert.equal(f.queue.pending,false);assert.equal(f.queue.flags,0);assert.deepEqual(f.queue.trace.filter(t=>t.phase===1).map(t=>t.address),[0xbc280,0xbc230,0xbc220,0xbc1c0,0xbc210,0xbc290]);assert.ok(f.calls.indexOf('old:6')<f.calls.indexOf('select:1,1'));assert.deepEqual(f.calls.filter(c=>String(c).startsWith('new:')),['new:0','new:1','new:2']);assert.equal(f.b.world.flags&0x100000,0);assert.equal(f.b.world.flags&32,32);});
test('mode replacement suspends an active screen effect and respects the restore suppression flag',()=>{
 const screenEffect=0x12a200;
 for(const flags of [0,0x1000]){
  const f=fixture(0,0,{screenEffectActive:()=>true});
  f.queue.request(1,0,flags);
  for(let n=0;f.queue.pending&&n<16;n++)f.queue.pump(32);
  assert.equal(f.queue.pending,false);
  const stop=screenEffect+':1:0',start=screenEffect+':1:1';
  assert.ok(f.calls.indexOf(stop)>=0&&f.calls.indexOf(stop)<f.calls.indexOf('old:6'));
  if(flags)assert.ok(!f.calls.includes(start));
  else assert.ok(f.calls.indexOf('new:1')<f.calls.indexOf(start)&&f.calls.indexOf(start)<f.calls.indexOf('new:2'));
 }
});
test('mode map barrier stalls before teardown and resumes without repeating old callbacks',()=>{let ready=false;const f=fixture(1,0x800000,{drainMapJobs:()=>ready});f.vm.step();f.queue.pump(32);f.queue.pump(32);f.queue.pump(32);f.queue.pump(32);assert.equal(f.calls.includes('old:6'),false);assert.equal(f.queue.task.count,4);ready=true;f.queue.pump(32);assert.equal(f.calls.filter(x=>x==='old:6').length,1);assert.equal(f.queue.task.count,3);});
test('failed teardown latches without replaying previously released owners or dropping LIN/EV',()=>{const failure=Error('real dependency missing'),f=fixture(1,0x800000,{call:a=>{if(a===0xbd1b0)throw failure;}});f.vm.step();f.queue.pump(32);f.queue.pump(32);assert.throws(()=>f.queue.pump(32),e=>e===failure);assert.equal(f.queue.error,failure);assert.equal(f.queue.task.count,4);assert.throws(()=>f.queue.pump(32),e=>e===failure);assert.equal(f.calls.filter(x=>x==='old:6').length,1);assert.equal(f.h.depth,7);assert.throws(()=>f.queue.request(1,0,0),e=>e===failure);});
test('fade wait16 holds queue and phase2 clears it only after completion',()=>{let busy=true;const f=fixture(1,0x800000|0x400000,{fadeBusy:()=>busy});f.vm.step();f.queue.pump(32);assert.equal(f.queue.flags&16,16);f.queue.pump(32);assert.equal(f.queue.task.count,5);busy=false;f.queue.pump(32);assert.equal(f.queue.task.count,4);assert.equal(f.queue.flags&16,0);});
test('queue rejects another transition before changing shared current/previous state',()=>{const f=fixture();f.vm.step();const before=f.b.memory.slice();assert.throws(()=>f.queue.request(1,3,0),/already queued/);assert.deepEqual(f.b.memory,before);});
test('ScriptSession automatically gates old LIN and countdown while the canonical mode stack is pending',()=>{const f=fixture(),session=new ScriptSession(f.contexts.file,{work:f.b.game.work,flags:f.b.game.flags,nativeGlobals:f.g,host:f.command},f.h,async()=>f.contexts.file.data);assert.equal(session.update(32)?.kind,'yield');const pc=session.machine.pc;f.b.game.work[0]=77;const held=session.update(32);assert.equal(held?.kind,'yield');if(held?.kind==='yield')assert.equal(held.reason,'mode-transition');assert.equal(session.machine.pc,pc);assert.equal(f.b.game.work[0],77);assert.equal(f.h.depth,7);});
test('BBA50 still holds the tick in which its final transition task completes',()=>{const f=fixture();f.vm.step();for(let n=0;n<5;n++)assert.equal(f.queue.advanceBeforeWorld(32),true);assert.equal(f.queue.advanceBeforeWorld(32),true);assert.equal(f.queue.pending,false);assert.equal(f.queue.advanceBeforeWorld(32),false);});
test('mode device fallback changes LOBYTE only and B86C0 receives the original shared WORD',()=>{const f=fixture();f.v.setUint16(f.at(0x7b931d),0x1200,true);f.queue.request(1,1,0x10200);for(let i=0;i<6;i++)f.queue.pump(32);assert.equal(f.v.getUint16(f.at(0x7b931d),true),0x1203);assert.ok(f.calls.includes([0xb86c0,0x1203].join(':')));});
test('async A3130 holds mode time and never replays preceding phase6 teardown',async()=>{let release!:()=>void;const wait=new Promise<void>(r=>release=r),f=fixture(1,0x800000,{call:a=>a===0xa3130?wait:undefined});f.vm.step();f.queue.pump(32);f.queue.pump(32);f.queue.pump(32);assert.equal(f.queue.preparationPending,true);f.queue.pump(192);assert.equal(f.calls.filter(x=>x==='old:6').length,1);assert.equal(f.queue.task.count,4);release();await f.queue.settled();f.queue.pump(192);assert.equal(f.queue.task.count,3);assert.equal(f.calls.filter(x=>x==='old:6').length,1);});
test('async cleanup rejection is latched instead of selecting a new mode or repeating resource release',async()=>{const failure=Error('EV destructor failed'),f=fixture(1,0x800000,{call:a=>a===0xa3130?Promise.reject(failure):undefined});f.vm.step();f.queue.pump(32);f.queue.pump(32);f.queue.pump(32);await f.queue.settled();assert.throws(()=>f.queue.pump(32),e=>e===failure);assert.throws(()=>f.queue.pump(32),e=>e===failure);assert.equal(f.calls.includes('select:1,1'),false);assert.equal(f.calls.filter(x=>x==='old:6').length,1);});
test('async temporary-name creation finishes phase2 before new event runtime phase2 can start',async()=>{let release!:()=>void;const wait=new Promise<void>(r=>release=r),f=fixture(1,0x800000,{call:a=>a===0x7e8c0?wait:undefined});f.vm.step();for(let i=0;i<5;i++)f.queue.pump(32);assert.equal(f.queue.task.count,1);assert.equal(f.queue.preparationPending,true);assert.equal(f.calls.includes('new:2'),false);f.queue.pump(192);assert.equal(f.calls.includes('new:2'),false);release();await f.queue.settled();f.queue.pump(192);assert.equal(f.b.world.flags&0x100000,0);f.queue.pump(32);assert.equal(f.queue.pending,false);assert.equal(f.calls.filter(x=>x==='new:2').length,1);});
test('MSCRIPT factory initializes shared registry and suppresses dispatch during native setup',async()=>{const registry=new NativeEventScriptRegistry(),r=new NativeEventDataResource(64,1,mscriptEvent([{start:10,end:20,script:[0,0,200]},{start:0,end:10,script:[0,0,201]},{start:10,end:30,script:[0,0,202]}]),null,registry);await r.prepare();const task=r.runtime.tasks[0];assert.equal(task.type,29);assert.equal(new DataView(task.memory.buffer).getInt32(104,true),-1);assert.deepEqual(registry.rows.map(row=>row.index),[1,2,0]);assert.ok(registry.rows.every(row=>row.state===1));registry.started(7,[0,0,200]);assert.equal(registry.rows[2].state,2);await r.dispose();assert.equal(task.phase,'disposed');assert.equal(task.group,-1);assert.equal(r.runtime.tasks.length,0);});
test('canonical EventScriptSession resumes the original EV sample after LIN IO and clocks script tasks at dispatch',async()=>{
 let release!:(b:Uint8Array)=>void,entered!:()=>void;
 const loading=new Promise<Uint8Array>(r=>release=r),started=new Promise<void>(r=>entered=r);
 const f=fixture(1,0x800000,{},()=>{entered();return loading;});
 await f.contexts.pop(0);
 const event=new NativeEventFile(mscriptEvent([{start:0,end:59,script:[0,0,200],gate:true}]));
 const samples:number[]=[];
 const session=new EventScriptSession(event,{work:f.b.game.work,flags:f.b.game.flags,nativeGlobals:f.g},{
  contexts:f.contexts,loadScript:async()=>{throw Error('Duplicate loader called');},createHost:()=>({execute:()=>undefined}),dialogueBusy:()=>false,
  beforeScriptDispatch:(delta,machine)=>{assert.equal(machine,f.contexts.execution?.machine);samples.push(delta);},
 });
 session.start(32,0);session.update(32,1);await started;
 const ticks=session.timeline.tracks[0].ticks;
 assert.equal(f.h.depth,8);
 session.update(192,90);assert.equal(session.timeline.tracks[0].ticks,ticks);assert.deepEqual(samples,[]);
 release(syntheticLin([...op(0x7017,0,3,1),...op(0x7025)]));await session.settled();
 assert.equal(f.h.depth,7);assert.equal(f.contexts.execution?.machine,session.machine);
 session.update(192,91);
 assert.deepEqual(samples,[32]);
 assert.equal(session.timeline.tracks[0].ticks,ticks);assert.equal(session.trace.at(-1)?.frame,1);
 assert.equal(f.b.game.flags[0]&8,8);assert.equal(f.contexts.pc,session.machine!.pc);
 session.update(32,2,{holdScript:true});assert.deepEqual(samples,[32]);
 f.b.game.work[0]=32;assert.equal(session.update(32,3)?.kind,'yield');assert.deepEqual(samples,[32]);
 session.stop();await f.contexts.pop(0);
});
test('cancelled event LIN load cannot resurrect an empty canonical root context',async()=>{let release!:(b:Uint8Array)=>void,entered!:()=>void;const loading=new Promise<Uint8Array>(r=>release=r),started=new Promise<void>(r=>entered=r),f=fixture(1,0x800000,{},()=>{entered();return loading;});await f.contexts.pop();const session=new EventScriptSession(new NativeEventFile(mscriptEvent([{start:0,end:59,script:[0,0,200]}])),{work:f.b.game.work,flags:f.b.game.flags,nativeGlobals:f.g},{contexts:f.contexts,loadScript:async()=>{throw Error('Duplicate loader');},createHost:()=>({execute:()=>undefined}),dialogueBusy:()=>false});session.start(32,0);session.update(32,1);await started;session.stop();release(syntheticLin(op(0x7025)));await session.settled();assert.equal(session.phase,'stopped');assert.equal(f.h.depth,8);assert.equal(f.contexts.execution,undefined);assert.throws(()=>f.contexts.file,/owner missing|depth outside/);});
test('native BGM stop obeys world/prepass gates and updates shared script state without playback-only fallback',()=>{const f=fixture();let queries=0,stops=0;const host=new GameplayHost({nativeBgm:{memory:f.b.memory,playing:()=>{queries++;return false;},stop:()=>{stops++;}}}),code=decodeLinInstructions(decodeLin(syntheticLin(op(0x7008,255,60,0))))[0];f.b.world.flags|=0x100;host.execute(code,f.vm);assert.equal(queries,0);f.b.world.flags&=~0x100;f.v.setUint8(f.at(0x760752),3);f.v.setInt32(f.at(0x7ebcd0),-1,true);host.execute(code,f.vm);assert.equal(stops,1);assert.equal(f.v.getUint8(f.at(0x760752)),255);f.g.scriptFlags|=0x10000;f.v.setUint8(f.at(0x760752),3);host.execute(code,f.vm);assert.equal(stops,1);assert.equal(f.v.getUint8(f.at(0x760752)),255);});

test('Steam 7008 restores deferred BGM and 7030/24 changes only the live cue gain',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [script,sound]=await Promise.all([reader.bytes('data/_scr/ha/e65_005_003.lin'),reader.bytes('data/_dat/sound64.bnd')]);
  for(const file of [decodeLin(script),readPreparedLin(prepareLinArtifact(script))]){
   const start=decodeLinInstructionAt(file,1841),quieter=decodeLinInstructionAt(file,1852);
   const fade=decodeLinInstructionAt(file,1784),gain=new NativeBgmVolume(50),volumes:number[][]=[];
   assert.deepEqual([...fade.operands],[0,0x24,0,25,0,45,0,0]);
   const {b,v,at,g,vm}=fixture();
   const starts:number[][]=[],stops:number[]=[];
   let playing=false,allows=false,current=true,cue=-1,finishStart:(()=>void)|undefined;
   const host=new GameplayHost({nativeBgm:{memory:b.memory,playing:()=>playing,currentCue:()=>cue,playerAllows:()=>allows,
    start:(id,volume,rate,_current,fadeIn)=>{starts.push(fadeIn===undefined?[id,volume,rate]:[id,volume,rate,fadeIn]);return new Promise<void>(resolve=>{finishStart=()=>{playing=true;cue=id;resolve();};});},
    volume:(volume,rate)=>{volumes.push([volume,rate]);gain.request(volume,rate);},stop:rate=>{stops.push(rate);playing=false;},
   }});
   g.scriptFlags=0;v.setUint8(at(0x760752),255);v.setInt32(at(0x7ebcd0),-1,true);
   assert.deepEqual(host.execute(start,vm),{yield:false});
   assert.equal(starts.length,0);
   assert.deepEqual(host.execute(fade,vm),{yield:false});
   assert.deepEqual(volumes,[]);
   assert.equal(gain.advance(32),undefined);
   assert.equal(v.getInt32(at(0x7ebcd0),true),52);
   assert.equal(v.getInt32(at(0x7b97bc),true),52);
   assert.equal(v.getUint8(at(0x7eaac7)),52);
   assert.equal(v.getUint16(at(0x76075a),true),100);
   assert.ok(reader.index.assets.some(asset=>asset.path===resolveNativeBgm(sound,v.getUint8(at(0x7eaac7))).awbPath));
   host.execute(quieter,vm);
   assert.equal(v.getUint16(at(0x76075a),true),50);
   v.setUint8(at(0x760752),63);v.setInt32(at(0x7ebcd0),-1,true);
   await host.restorePlayBgm(()=>current);
   assert.equal(starts.length,0);
   assert.equal(v.getInt32(at(0x7ebcd0),true),52);
   allows=true;v.setUint8(at(0x760752),63);
   const cancelled=host.restorePlayBgm(()=>current);
   assert.deepEqual(starts,[[52,50,0]]);
   current=false;finishStart!();
   await assert.rejects(cancelled,/context changed/);
   assert.equal(v.getUint8(at(0x760752)),63);
   current=true;const resumed=host.restorePlayBgm(()=>current);
   finishStart!();await resumed;
   assert.equal(v.getUint8(at(0x760752)),52);
   assert.equal(v.getInt32(at(0x7ebcd0),true),52);
   assert.deepEqual(host.execute(fade,vm),{yield:false});
   assert.deepEqual(volumes,[[25,45]]);
   for(let i=1;i<45;i++)assert.equal(gain.advance(32),50-Math.trunc(25*i/45));
   assert.equal(gain.advance(32),25);
   assert.equal(gain.advance(32),undefined);
   assert.deepEqual(starts,[[52,50,0],[52,50,0]]);
   assert.equal(v.getUint16(at(0x76075a),true),50);
   v.setUint8(at(0x7eaac7),255);
   await host.restorePlayBgm(()=>current);
   assert.deepEqual(stops,[30]);
   assert.equal(v.getInt32(at(0x7b97bc),true),255);

   // 056AD0 changes the cue while the current form is still published.
   starts.length=0;
   b.game.nativeBoot.playerModelId=3;
   b.game.flags[477>>>5]|=1<<(477&31);
   await host.changePlayerBgm(()=>true);
   assert.deepEqual(starts,[]);
   b.game.flags[477>>>5]&=~(1<<(477&31));
   cue=63;
   assert.ok(reader.index.assets.some(asset=>asset.path===resolveNativeBgm(sound,9).awbPath));
   const entering=host.changePlayerBgm(()=>true);
   assert.equal(v.getInt32(at(0x7ebcd0),true),63);
   assert.deepEqual(starts,[[9,100,0,45]]);
   finishStart!();await entering;
   b.game.nativeBoot.playerModelId=5;allows=false;
   assert.deepEqual(host.execute(start,vm),{yield:false});
   assert.equal(v.getInt32(at(0x7ebcd0),true),52);
   assert.deepEqual(starts,[[9,100,0,45]]);
   const returning=host.changePlayerBgm(()=>true);
   assert.equal(v.getInt32(at(0x7ebcd0),true),-1);
   assert.deepEqual(starts,[[9,100,0,45],[52,100,0,45]]);
   finishStart!();await returning;
   await host.changePlayerBgm(()=>true);
   await host.changePlayerBgm(()=>false);
   assert.equal(starts.length,2);
   v.setInt32(at(0x7ebcd0),52,true);cue=9;
   const alreadyPlaying=host.changePlayerBgm(()=>true,true);
   assert.equal(v.getInt32(at(0x7ebcd0),true),52);
   finishStart!();await alreadyPlaying;
   cue=63;
   const startingAlternate=host.changePlayerBgm(()=>true,true);
   assert.equal(v.getInt32(at(0x7ebcd0),true),63);
   finishStart!();await startingAlternate;
   b.game.nativeBoot.playerModelId=1;
   await host.changePlayerBgm(()=>true,true);
   assert.equal(v.getInt32(at(0x7ebcd0),true),-1);
   assert.deepEqual(starts.slice(2),[[9,100,0,45],[9,100,0,45]]);
  }
 }finally{await reader.close();}
});

test('Steam 7008 changes the resident cue gain without restarting the stream',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [script,sound]=await Promise.all([reader.bytes('data/_scr/ha/e65_005_003.lin'),reader.bytes('data/_dat/sound64.bnd')]);
  const file=decodeLin(script),start=decodeLinInstructionAt(file,1841),quieter=decodeLinInstructionAt(file,1852);
  assert.deepEqual([start.opcode,quieter.opcode],[0x7008,0x7008]);
  const cue=resolveNativeBgm(sound,start.operands[0]);
  assert.ok(reader.index.assets.some(asset=>asset.path===cue.acbPath));
  assert.ok(reader.index.assets.some(asset=>asset.path===cue.awbPath));
  for(const scriptOnly of [false,true]){
   const f=fixture(),updates:number[][]=[],starts:number[][]=[];
   f.g.scriptFlags=scriptOnly?0x10000:0;
   f.v.setUint8(f.at(0x760752),255);f.v.setUint16(f.at(0x76075a),80,true);f.v.setInt32(f.at(0x7ebcd0),-1,true);
   f.v.setInt32(f.at(0x7eaac7),0,true);f.v.setInt32(f.at(0x7b97bc),-1,true);
   let playing=false,allows=true;
   const fade=new NativeBgmVolume(100);
   const host=new GameplayHost({nativeBgm:{memory:f.b.memory,playing:()=>playing,playerAllows:()=>allows,
    start:async(id,volume,rate)=>{starts.push([id,volume,rate]);playing=true;},volume:(...args)=>{updates.push(args);fade.request(...args);},stop:()=>assert.fail('Cue restart'),
   }});
   assert.deepEqual(host.execute(start,f.vm),{yield:true,nextOffset:start.offset});
   assert.equal(f.v.getUint8(f.at(0x760752)),255);
   await Promise.resolve();
   assert.deepEqual(host.execute(start,f.vm),{yield:false});
   assert.deepEqual(starts,[[52,100,45]]);
   assert.deepEqual(host.execute(quieter,f.vm),{yield:false});
   assert.equal(f.v.getUint8(f.at(0x760752)),52);
   if(scriptOnly){
    assert.deepEqual(updates,[]);assert.equal(f.v.getInt32(f.at(0x7eaaac),true),52);
    assert.equal(f.v.getUint16(f.at(0x76075a),true),80);assert.equal(f.v.getInt32(f.at(0x7b97bc),true),-1);
   }else{
    assert.deepEqual(updates,[[50,45]]);
    assert.equal(f.v.getUint16(f.at(0x76075a),true),50);
    assert.equal(f.v.getInt32(f.at(0x7b97bc),true),52);
    assert.equal(fade.advance(32),99);
    assert.equal(fade.advance(32*43),52);
    assert.equal(fade.advance(32),50);
    assert.equal(fade.advance(32),undefined);
    allows=false;
    assert.deepEqual(host.execute(start,f.vm),{yield:false});
    assert.equal(f.v.getUint16(f.at(0x76075a),true),100);
    assert.deepEqual(updates,[[50,45]]);
   }
   assert.equal(starts.length,1);
  }
 }finally{await reader.close();}
});

test('Steam 702C skill pickups use the shared reward task and return their actor on commit',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 const read=(path:string)=>reader.bytes(path);
 try{
  const [maps,evTable,models,ptcl,itemTable,skillTable]=await Promise.all(
   ['maps','event','pchr','ptcl','item','skill'].map(table=>read(`data/_dat/${table}64.bnd`)));
  const tables=new NativeSceneTables(maps,evTable,evTable,models),skills=new NativeSkillValues(skillTable);
  for(const [id,mapId,name,pc,modelId,skill,flag] of [
   [696,19,'e52_002_001',416,543,0,340],
   [826,72,'e61_001_002',624,388,26,1266],
  ] as const){
   const path='data/_evt/'+tables.event(id).file;
   const [raw,lin,section]=await Promise.all([read(path),read(`data/_scr/ha/${name}.lin`),read('data/_map/'+tables.map(mapId).file)]);
   const command=decodeLinInstructionAt(decodeLin(lin),pc);
   assert.equal(command.opcode,0x702c);
   const {b,g,contexts}=fixture(1,0x100000),map=new NativeMapCollision(section,1000);
   const assets=new Set(reader.index.assets.map(a=>a.path));
   const resources=new NativeCharacterResources(models,ptcl,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>0},
    read,async file=>decodeBtx(await read(file)),async file=>assets.has(file),()=>{});
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),effects=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(1));
   const ui=new NativeUiResources<string>({worldFlags:()=>b.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:read,
    texture:async source=>{const {width,height}=decodeNativeUiTexture(source);return {width,height,resource:'pak'};},releaseTexture:()=>{},occupied:()=>false});
   const sequence:(string|number)[]=[];
   const reward=new NativeSkillReward(ui,b.game,3,{skills:()=>skills,prepareSkills:async()=>{},
    texture:async file=>({...decodeBtx(await read(file)),resource:file}),
    control:active=>sequence.push(active?'lock':'unlock'),cue:cue=>sequence.push(cue),trophy:id=>sequence.push(`trophy:${id}`),
    pauseDialogue:()=>{sequence.push('pause');return ()=>sequence.push('resume');}});
   const pickups=new NativeWorldPickups(pool,placement,new NativeModelMotion(),effects,{
    difficulty:()=>0,playerForm:()=>assert.fail('Unexpected recovery'),roll:()=>assert.fail('Unexpected RNG'),ownsAmmo:()=>false,
    showPrompt:()=>sequence.push('prompt'),showReward:()=>assert.fail('Unexpected stock reward'),grant:()=>assert.fail('Unexpected stock grant'),
    acquireSkill:index=>reward.collect(index),play:()=>assert.fail('Unexpected pickup cue'),playPositioned:()=>assert.fail('Unexpected spatial cue'),
    rejection:{active:()=>false,show:()=>assert.fail('Unexpected rejection'),clear:()=>{}},
    collectFlag:id=>{b.game.flags[id>>>5]|=1<<(id&31);},
   });
   const host=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    file=>file===path?Promise.resolve(modelId===543?prepareEventArtifact(raw):raw):read(file),
    {create:()=>assert.fail('Unexpected NPC'),tag:()=>{}},null);
   host.bindPickups({prepare:item=>prepareNativePickup(resources,effects,item),ready:item=>nativePickupAssetsReady(resources,item),
    create:(row,item,flag)=>pickups.create(row,item,flag)});
   try{
    await host.event(id);
    await host.prepassHandlers.get(0x702c)!(command);
    b.world.flags=0;
    assert.deepEqual(host.execute(command),{yield:false});
    const actor=pool.actors.find(a=>pool.lifecycle.owns(a)&&a.id===modelId)!;
    assert.equal(actor.physics,null);
    assert.equal(actor.stageFlags&2,modelId===543?2:0);
    assert.equal(effects.pools.emitterCount,modelId===543?1:0);
    const player=pool.allocate(modelId,1)!;
    pool.lifecycle.players.player=player;
    placement.place(player,[...actor.model!.position],0);
    player.workView.setUint32(100,0x100,true);
    actor.update!(actor,{integerDelta:32,floatingDelta:32,normalizedDelta:1});
    pickups.activate(player);
    assert.equal(b.game.hasAcquiredSkill(skill),true);assert.equal(b.game.hasSkill(skill),false);
    assert.equal(actor.stageFlags&0x10,0x10);
    assert.equal(b.game.flags[flag>>>5]&(1<<(flag&31)),0);
    pickups.finish();
    assert.equal(pool.lifecycle.owns(actor),false);
    assert.ok(b.game.flags[flag>>>5]&(1<<(flag&31)));
    assert.deepEqual(host.execute(command),{yield:false});
    assert.equal(pool.lifecycle.size,1);
    reward.advance();reward.advance();reward.advance();await reward.settled();
    let count=0;
    for(let tick=0;tick<240&&reward.blocksDispatch;tick++){
     reward.advance();reward.advanceEventUi();count+=reward.eventWork().length;
    }
    assert.ok(count>0);assert.equal(reward.blocksDispatch,false);
    assert.deepEqual(sequence,['prompt','trophy:24','pause','lock',22,1026,'unlock','resume']);
    assert.equal(ui.textures.size,0);
    reward.collect(skill);
    reward.advance();reward.advance();reward.advance();
    reward.clear();await reward.settled();
    assert.deepEqual(sequence.slice(-5),['trophy:24','pause','lock','unlock','resume']);
    assert.equal(ui.textures.size,0);assert.equal(reward.blocksDispatch,false);
    for(let tick=0;tick<240&&effects.pools.emitterCount;tick++){effects.advanceEmitters(32);effects.advanceParticles(32,1);}
    assert.equal(effects.pools.emitterCount,0);
    assert.equal(effects.pools.particleCount,0);
    pool.lifecycle.players.player=null;pool.lifecycle.release(player);
   }finally{reward.clear();await reward.settled();ui.dispose();resources.dispose();}
  }
 }finally{await reader.close();}
});

test('actual 702C resolves the POST_TBX item name, collects ammo and honors the saved flag',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [source,eventTable,itemTable,modelTable,effectTable,maps,kotodama]=await Promise.all([
   'data/_scr/ha/e50_002_001.lin','data/_dat/event64.bnd','data/_dat/item64.bnd','data/_dat/pchr64.bnd',
   'data/_dat/ptcl64.bnd','data/_dat/maps64.bnd','data/_dat/kotodama64.bnd'
  ].map(path=>reader.bytes(path)));
  const lin=decodeLin(source),command=decodeLinInstructionAt(lin,292);
  assert.equal(command.opcode,0x702c);assert.deepEqual([...command.operands],[2,162,0,4,1,55]);
  const tables=new NativeSceneTables(maps,eventTable,eventTable,modelTable),id=674;
  const path='data/_evt/'+tables.event(id).file;
  const raw=await reader.bytes(path);
  const [section,extra,layout,strings,shadow,ruleBytes,fontBytes,fontTexture,skills]=await Promise.all([
   'data/_map/'+tables.map(26).file,'data/_evt/'+tables.event(7).file,
   NATIVE_PICKUP_NOTICE_FILES.layout,NATIVE_PICKUP_NOTICE_FILES.strings,NATIVE_PICKUP_NOTICE_FILES.texture,
   'data/_dat/Font_Rule64.bnd','data/_font/ha/FontNormal.table','data/_font/ha/FontNormal.btx','data/_dat/skill64.bnd'
  ].map(path=>reader.bytes(path)));
  const itemNames=new NativeLocalizedTextTable(itemTable),systemText=new NativeLocalizedTextTable(strings);
  const {width,height}=decodeBtx(fontTexture),bitmapFont=new NativeBitmapFont(fontBytes,width,height);
  const fonts=new Map([[0,bitmapFont]]),rules=new NativeFontRules(ruleBytes);
  const skillValues=new NativeSkillValues(skills);
  const region=decodeBtx(shadow),atlas={width:region.width,height:region.height,slot:3,addressU:3,addressV:3,
   references:1,resource:region,name:NATIVE_PICKUP_NOTICE_FILES.texture};
  const map=new NativeMapCollision(section,1000);
  const stockTable=new NativeKotodamaReset(kotodama);
  for(const ev of [raw,prepareEventArtifact(raw)]){
   const {b,g,contexts}=fixture(1,0x100000);
   const resources=new NativeCharacterResources(modelTable,effectTable,{settingsByte:3,get worldFlags(){return b.world.flags;},flag:()=>0,work22:()=>b.game.work[22]},
    path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path)),async path=>reader.index.assets.some(a=>a.path===path),()=>{});
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>b.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{throw Error('Unexpected player attachment cleanup');}});
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),motion=new NativeModelMotion(),effects=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(0));
   const notice=new NativePickupNotice(layout,itemNames,systemText,3);
   const cues:number[]=[],rewards:number[][]=[],trophies:number[]=[],recoverySounds:WorldPoint[]=[];let prompts=0,rolled=0,rolls=0;
   const random=NativeRandom.seeded(0);
   b.game.nativeBoot.playerModelId=1;
   const pickups=new NativeWorldPickups(pool,placement,motion,effects,{difficulty:()=>0,playerForm:()=>b.game.nativeBoot.playerModelId,
    roll:(low,high)=>{rolls++;return rolled=random.inclusive(low,high);},
    ownsAmmo:slot=>b.game.stock[slot]!==-1||!!(b.game.work[22]&4),
    showPrompt:()=>{prompts++;},showReward:(kind,amount)=>rewards.push([kind,amount]),play:id=>cues.push(id),
    playPositioned:(id,position)=>{assert.equal(id,807);cues.push(id);recoverySounds.push([...position]);},
    rejection:{active:()=>notice.active,show:kind=>notice.show(kind),clear:()=>notice.clear()},
    grant(kind,amount){
     if(kind>=16&&kind<=18){const result=b.game.awardPickupMedals(amount,skillValues);trophies.push(...result.trophies);return result.applied;}
     return b.game.grantItem(kind,amount,{kotodama:stockTable,maximumHealth:()=>3,maximumBattery:()=>3,healthChanged:()=>{},inventoryChanged:()=>{}});
    },
    collectFlag:id=>{b.game.flags[id>>>5]|=1<<(id&31);}});
   let requests=0;
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async file=>{if(file===path)return ev;if(file==='data/_dat/item64.bnd'){requests++;return itemTable;}throw Error('Unexpected asset '+file);},
    {create:()=>{throw Error('Unexpected character');},tag:()=>{}},null);
   commands.bindPickups({prepare:item=>prepareNativePickup(resources,effects,item),create:(row,item,flag)=>pickups.create(row,item,flag)});
   await commands.event(id);
   const resource=contexts.events.find(e=>e.id===id)?.resource;
   assert.ok(resource instanceof NativeEventDataResource);
   const task=resource.runtime.tasks.find(row=>row.type===35&&row.group===4)!;
   assert.equal(task.records[0].length,2632);
   b.game.flags[311>>>5]|=1<<(311&31);
   await commands.prepassHandlers.get(0x702c)!(command);assert.equal(requests,0);
   b.game.flags[311>>>5]&=~(1<<(311&31));
   await commands.prepassHandlers.get(0x702c)!(command);assert.equal(requests,1);
   await commands.prepareEventPlacements(resource,task,()=>true);assert.equal(requests,1);
   b.world.flags&=~0x100000;
   assert.deepEqual(commands.execute(command),{yield:false});
   const actor=task.actors![0];assert.ok(actor instanceof NativePoolActor);
   assert.equal(actor.id,413);assert.equal(actor.characterId,100);assert.equal(actor.u32(60),311);assert.equal(actor.physics,null);
   assert.equal(pool.lifecycle.size,1);assert.equal(pool.bodyBusy.some(Boolean),false);
   const player=pool.allocate(413,1)!; // Feed a nearby live model to the real interaction callback.
   pool.lifecycle.players.player=player;
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   player.model!.position[0]=actor.model!.position[0]+2.01;
   player.model!.position[1]=actor.model!.position[1];player.model!.position[2]=actor.model!.position[2];
   player.workView.setUint32(100,0x100,true);actor.update!(actor,clock);assert.equal(prompts,0);
   player.model!.position[0]=actor.model!.position[0]+.1;
   actor.update!(actor,clock);assert.equal(prompts,1);assert.equal(player.workView.getUint32(100,true)&0x100000,0x100000);
   const capacity=stockTable.maximum(b.game,0);
   assert.ok(capacity>0);b.game.stock[0]=capacity;
   pickups.activate(player);pickups.finish();
   assert.equal(b.game.stock[0],capacity);assert.deepEqual(cues,[0]);assert.equal(b.game.flags[311>>>5],0);
   assert.equal(actor.stageFlags&0x10,0);assert.equal(pool.lifecycle.owns(actor),true);
   const banner=notice.sample(fonts,rules,atlas)!;
   assert.ok(banner.text.sourceText.includes(itemNames.read(3,3)!));assert.equal(banner.text.nativeShadow,true);
   assert.equal(banner.geometry.length,3);assert.ok(banner.geometry.every(quad=>quad.texture===atlas&&quad.bucket===4105));
   assert.ok(Math.abs(banner.geometry[0].positions[0]+banner.geometry[2].positions[2]-960)<=1);
   player.workView.setUint32(100,0x100,true);actor.update!(actor,clock);assert.equal(prompts,1);
   for(let i=0;i<120;i++)notice.advance(32);
   assert.equal(notice.active,true);notice.advance(32);assert.equal(notice.active,false);
   actor.update!(actor,clock);assert.equal(prompts,2);
   b.game.stock[0]=capacity-2;
   pickups.activate(player);assert.equal(b.game.stock[0],capacity);
   assert.deepEqual(rewards,[[3,2]]);assert.deepEqual(cues,[0,19]);assert.equal(b.game.flags[311>>>5],0);
   pickups.finish();assert.ok(b.game.flags[311>>>5]&(1<<(311&31)));
   assert.equal(actor.model!.channels[0]!.clip,2);
   for(let n=0;n<180&&pool.lifecycle.owns(actor);n++){
    motion.update(actor.model!,clock);actor.update!(actor,clock);
   }
   assert.equal(pool.lifecycle.owns(actor),false);
   assert.deepEqual(commands.execute(command),{yield:false});assert.equal(pool.lifecycle.size,1);
   if(ev===raw){
    const healthRow=new NativeEventFile(extra).placements().find(row=>row.type==='tbx'&&row.group===3&&row.id===1)!;
    const health=new NativeItemTable(itemTable).forPlacement(healthRow)!;
    assert.equal(health.kind,1);assert.equal(health.modelId,497);
    await prepareNativePickup(resources,effects,health);
    const recoveryStarts:number[][]=[],recoveryMoves:number[][]=[];
    const startEffect=effects.start.bind(effects);
    effects.start=(resource,position,heading,size)=>{
     const handle=startEffect(resource,position,heading,size);
     if(!handle||resource!==resources.effects.get(60))return handle;
     recoveryStarts.push([...position]);
     return {...handle,move:(point,yaw,scale)=>{recoveryMoves.push([...point]);handle.move(point,yaw,scale);}};
    };
    const {actor:heart}=pickups.create(healthRow,health,0)!;
    const marker=[...pool.lifecycle.ordered()].find(a=>a!==player&&a!==heart);
    assert.ok(heart instanceof NativePoolActor&&marker instanceof NativePoolActor);
    assert.equal(marker.id,292);assert.equal(effects.pools.emitterCount,1);
    b.game.changePlayerHealth(1,3);
    for(let i=0;i<3;i++)player.model!.position[i]=heart.model!.position[i];
    player.workView.setUint32(100,0x100,true);heart.update!(heart,clock);
    pickups.activate(player);pickups.finish();
    assert.equal(b.game.playerHealth,2);assert.deepEqual(rewards.at(-1),[1,1]);assert.deepEqual(cues.slice(-2),[20,807]);
    assert.deepEqual(recoverySounds,[[...player.model!.position]]);assert.deepEqual(recoveryStarts,recoverySounds);
    assert.equal(effects.pools.emitterCount,2);
    let peak=0;
    for(let n=0;n<300;n++){
     for(const a of [heart,marker])if(pool.lifecycle.owns(a)){motion.update(a.model!,clock);a.update!(a,clock);}
     effects.advanceEmitters(32);effects.advanceParticles(32,1);peak=Math.max(peak,effects.pools.particleCount);
    }
    assert.ok(peak>0);assert.equal(effects.pools.emitterCount,0);assert.equal(pool.lifecycle.size,1);

    const takeHeart=()=>{
     const pickup=pickups.create(healthRow,health,0)!;
     b.game.changePlayerHealth(-1,3);
     for(let i=0;i<3;i++)player.model!.position[i]=pickup.actor.model!.position[i];
     player.workView.setUint32(100,0x100,true);pickup.actor.update!(pickup.actor,clock);
     pickups.activate(player);pickups.finish();assert.equal(b.game.playerHealth,2);
     return pickup;
    };
    b.game.nativeBoot.playerModelId=5;
    const alone=takeHeart();
    assert.equal(cues.at(-1),20);assert.equal(recoveryStarts.length,1);assert.equal(recoverySounds.length,1);
    alone.discard();

    if(!resources.models.has(1))await resources.model(1);
    const companion=pool.allocate(1)!;
    pool.lifecycle.players.chasers[0]=companion;
    [5,7,11].forEach((value,i)=>{companion.model!.position[i]=value;});
    const alternate=takeHeart();
    assert.deepEqual(recoverySounds.at(-1),[5,7,11]);assert.deepEqual(recoveryStarts.at(-1),[5,7,11]);
    companion.model!.position[0]=13;pickups.finish();assert.deepEqual(recoveryMoves.at(-1),[13,7,11]);
    const moveCount=recoveryMoves.length;
    pool.lifecycle.release(companion);
    pickups.finish();assert.equal(recoveryMoves.length,moveCount);
    b.game.nativeBoot.playerModelId=1;
    pickups.finish();assert.deepEqual(recoveryMoves.at(-1),[...player.model!.position]);
    alternate.discard();
    for(let i=0;i<300&&effects.pools.emitterCount;i++){effects.advanceEmitters(32);effects.advanceParticles(32,1);}
    assert.equal(effects.pools.emitterCount,0);assert.equal(pool.lifecycle.size,1);

    const fileBoxRecipe=new NativeItemTable(itemTable).recipe(35);
    assert.equal(fileBoxRecipe.kind,15);assert.equal(fileBoxRecipe.modelId,388);
    await prepareNativePickup(resources,effects,fileBoxRecipe);
    const fileBox=pickups.create(healthRow,fileBoxRecipe,310)!;
    const rewardCount=rewards.length;
    for(let i=0;i<3;i++)player.model!.position[i]=fileBox.actor.model!.position[i];
    player.workView.setUint32(100,0x100,true);fileBox.actor.update!(fileBox.actor,clock);
    pickups.activate(player);pickups.finish();
    assert.equal(cues.at(-1),23);assert.equal(rewards.length,rewardCount);
    assert.equal(fileBox.actor.stageFlags&0x10,0);assert.equal(b.game.flags[310>>>5]&(1<<(310&31)),0);
    assert.equal(pool.lifecycle.owns(fileBox.actor),true);assert.notEqual(fileBox.actor.model!.channels[0]!.clip,2);
    const cueCount=cues.length;pickups.activate(player);pickups.finish();assert.equal(cues.length,cueCount);
    fileBox.discard();assert.equal(pool.lifecycle.size,1);

    const medalRow=new NativeEventFile(extra).placements().find(row=>row.type==='tbx'&&row.group===3&&row.id===4)!;
    const medal=new NativeItemTable(itemTable).forPlacement(medalRow)!;
    assert.equal(medal.kind,16);assert.deepEqual(medal.medalRange,[30,50]);
    await prepareNativePickup(resources,effects,medal);
    const {actor:coin,discard}=pickups.create(medalRow,medal,0)!;
    b.game.awardMedals(99998);
    const saved=new DataView(b.game.bytes.buffer,b.game.bytes.byteOffset,b.game.bytes.byteLength);
    saved.setInt32(0x31790,0,true);saved.setUint32(0x94,1<<9,true);
    for(let i=0;i<3;i++)player.model!.position[i]=coin.model!.position[i];
    player.workView.setUint32(100,0x100,true);coin.update!(coin,clock);
    pickups.activate(player);pickups.finish();
    assert.ok(rolled>=30&&rolled<=50);assert.equal(b.game.medalsEarned,Math.trunc(rolled*1.2));
    assert.equal(b.game.medalBalance,99999);assert.deepEqual(trophies,[19,20]);
    assert.deepEqual(rewards.at(-1),[16,1]);assert.equal(cues.at(-1),21);
    discard();assert.equal(pool.lifecycle.size,1);assert.equal(effects.pools.emitterCount,0);
    // This placement uses an actual ITEM64 recipe on a supplied EV position.
    // It checks the pickup routine without claiming an authored random box site.
    const source=new DataView(itemTable.buffer,itemTable.byteOffset,itemTable.byteLength);
    const base=Number(source.getBigUint64(40,true)),name=Number(source.getBigUint64(base+32*32+24,true));
    const row={...medalRow,data:medalRow.data.slice()};
    row.data.fill(0,2592,2624);row.data.set(itemTable.subarray(name,itemTable.indexOf(0,name)),2592);
    const supply=new NativeItemTable(itemTable).forPlacement(row)!;
    assert.equal(supply.kind,12);assert.deepEqual(supply.randomAmmo?.[0],[3,3,3,3,3]);
    await prepareNativePickup(resources,effects,supply);
    const {actor:box,discard:releaseBox}=pickups.create(row,supply,0)!;
    const cap=stockTable.maximum(b.game,4);
    b.game.stock.fill(-1);b.game.stock[4]=cap;
    player.workView.setUint32(100,0x100,true);box.update!(box,clock);
    const previousRolls=rolls;
    pickups.activate(player);assert.equal(rolls-previousRolls,1000);assert.equal(cues.at(-1),0);
    assert.equal(box.workView.getInt32(88,true),4);assert.equal(box.workView.getInt32(92,true),3);
    assert.equal(pool.lifecycle.owns(box),true);
    notice.advance(3840);notice.advance(32);b.game.stock[4]=cap-5;
    player.workView.setUint32(100,0x100,true);box.update!(box,clock);
    pickups.activate(player);pickups.finish();
    assert.equal(rolls-previousRolls,1000);assert.equal(b.game.stock[4],cap-2);
    assert.deepEqual(rewards.at(-1),[4,3]);assert.equal(cues.at(-1),19);
    releaseBox();assert.equal(pool.lifecycle.size,1);
    const empty=pickups.create(row,supply,0)!;
    b.game.stock.fill(-1);
    player.workView.setUint32(100,0x100,true);empty.actor.update!(empty.actor,clock);
    pickups.activate(player);pickups.finish();
    assert.equal(cues.at(-1),894);assert.equal(rolls-previousRolls,1000);
    assert.deepEqual(rewards.at(-1),[4,3]);assert.ok(b.game.stock.every(value=>value===-1));
    assert.equal(empty.actor.model!.channels[0]!.clip,2);empty.discard();

    const dropItems=await commands.prepareItems();
    const enemyRow=new NativeEventFile(extra).placements().find(p=>p.type==='character'&&p.name)!;
    const groups=nativeEnemyDropGroups(enemyRow.data,0)!;
    assert.deepEqual(groups,[2,2]);
    assert.deepEqual(nativeEnemyDropDependencies(dropItems,groups).map(item=>item.id),[1,88,90]);
    const dropRandom=NativeRandom.seeded(0),drops=rollNativeEnemyDrops(dropItems,groups,false,0,dropRandom);
    assert.deepEqual(drops.map(i=>i.id),[88]);
    assert.equal(dropRandom.index,2); // The first zero slot and the empty second pool take no draws.
    assert.deepEqual(rollNativeEnemyDrops(dropItems,groups,false,0,NativeRandom.seeded(2)),[]);
    assert.deepEqual(rollNativeEnemyDrops(dropItems,groups,true,0,NativeRandom.seeded(0)).map(i=>i.id),[90]);
    // A supplied second group covers a double drop using the real ITEM64 pool.
    assert.deepEqual(rollNativeEnemyDrops(dropItems,[2,10],false,0,NativeRandom.seeded(0)).map(i=>i.id),[88,16]);
    const sourceActor=pool.allocate(413)!;
    const localEnemy=new NativeEventFile(raw).placements().find(p=>p.type==='character'&&p.name)!;
    assert.equal(nativeEnemyDropGroups(localEnemy.data,0),null);
    placement.place(sourceActor,localEnemy.position,2);
    pool.lifecycle.players.player=null;
    const drop=pickups.drop(drops[0],sourceActor,1,dropRandom)!;
    const dropBody=drop.physics!,ground=dropBody.groundHeight,dropIndex=dropBody.poolIndex;
    const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
    const origin=[...dropBody.position],airVelocities:number[]=[];
    assert.equal(drop.u16(64),88);assert.equal(pool.bodyBusy[dropIndex],1);
    assert.ok(origin[2]>ground);assert.equal(effects.pools.emitterCount,0);
    let peakHeight=origin[2],cycles=0;
    for(;drop.physics&&cycles<600;cycles++){
     drop.update!(drop,clock);
     if(drop.physics){
      airVelocities.push(dropBody.verticalVelocity);
      solver.advance(dropBody,[],clock);
      for(let axis=0;axis<3;axis++)drop.model!.position[axis]=dropBody.position[axis];
      peakHeight=Math.max(peakHeight,dropBody.position[2]);
     }
     motion.update(drop.model!,clock);
    }
    assert.ok(peakHeight>origin[2]&&cycles>32);
    assert.ok(airVelocities.filter((v,i)=>i&&airVelocities[i-1]<=0&&v>0).length>=3);
    assert.equal(drop.physics,null);assert.equal(pool.bodyBusy[dropIndex],0);assert.equal(dropBody.actor,null);
    assert.equal(drop.model!.position[0],origin[0]);assert.equal(drop.model!.position[1],origin[1]);
    assert.equal(drop.model!.position[2],ground);assert.equal(effects.pools.emitterCount,1);
    const dropMarker=[...pool.lifecycle.ordered()].find(a=>a!==player&&a!==sourceActor&&a!==drop) as NativePoolActor;
    assert.equal(dropMarker.id,293);
    drop.update!(drop,{...clock,integerDelta:57600});assert.equal(drop.model!.channels[0]!.clip,1);
    drop.update!(drop,clock);assert.equal(drop.model!.channels[0]!.clip,3);
    for(let n=0;n<2400&&(pool.lifecycle.size>2||effects.pools.emitterCount>0);n++){
     for(const a of [drop,dropMarker])if(pool.lifecycle.owns(a)){motion.update(a.model!,clock);a.update!(a,clock);}
     effects.advanceEmitters(32);effects.advanceParticles(32,1);
    }
    assert.equal(pool.lifecycle.size,2);
    assert.equal(effects.pools.emitterCount,0);
    pool.lifecycle.release(sourceActor);pool.lifecycle.players.player=player;
   }
   pool.lifecycle.release(player);assert.equal(pool.modelBusy.some(Boolean),false);
   await contexts.pop(0);assert.equal(task.active,false);assert.equal(task.actors,null);resources.dispose();
  }
 }finally{await reader.close();}
});

test('actual 7030/10 and 0F execute EVENT765 PLIST pickup, cooldown and rebound in source and prepared EV',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [source,section,items,models,effects,script,maps,events,stockSource]=await Promise.all([
   'data/_evt/MP02_UN02_04_P0.ev8','data/_map/mp02_un02_04.bnm','data/_dat/item64.bnd','data/_dat/pchr64.bnd','data/_dat/ptcl64.bnd',
   'data/_scr/ha/e57_004_002.lin','data/_dat/maps64.bnd','data/_dat/event64.bnd','data/_dat/kotodama64.bnd'
  ].map(path=>reader.bytes(path)));
  const map=new NativeMapCollision(section,1000),motion=new NativeModelMotion(),placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const tables=new NativeSceneTables(maps,events,events,models),stock=new NativeKotodamaReset(stockSource);
  const results=[];
  for(const data of [source,prepareEventArtifact(source)]){
   const {b,g,h,v,at,contexts}=fixture(1,0);
   await contexts.pop(0);
   const decoded=decodeLin(script),file=data===source?decoded:readPreparedLin(prepareLinArtifact(script));
   h.commit([57,4,2],file);contexts.attachCurrent(file);
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{
     if(path==='data/_dat/item64.bnd')return items;
     if(path==='data/_evt/'+tables.event(765).file)return data;
     throw Error('Unexpected PLIST dependency '+path);
    },{create:()=>{throw Error('Unexpected actor creation');},tag:()=>{}},null);
   b.world.flags|=0x100000;
   await commands.event(765);
   b.world.flags&=~0x100000;
   const event=contexts.events.find(e=>e.id===765)!.resource;
   assert.ok(event instanceof NativeEventDataResource);
   const point=event.runtime.point(765,11,1)!;
   assert.deepEqual(point.origin,[-88,110,7]);assert.deepEqual(point.destination,[-88,80,0]);
   assert.equal(point.listFlag,2);
   assert.equal(event.runtime.point(764,11,1),null);
   assert.equal(event.runtime.point(765,11,99),null);
   const random=NativeRandom.seeded(1),particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random);
   const resources=new NativeCharacterResources(models,effects,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},
    path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path)),async path=>reader.index.assets.some(a=>a.path===path),()=>{});
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{throw Error('Unexpected player attachment cleanup');}});
   const pickups=new NativeWorldPickups(pool,placement,motion,particles,{difficulty:()=>0,playerForm:()=>1,
    roll:random.inclusive,ownsAmmo:()=>false,showPrompt:()=>{},grant:()=>0,showReward:()=>{},play:()=>{},playPositioned:()=>assert.fail('Unexpected spatial cue'),
    rejection:{active:()=>false,show:()=>{},clear:()=>{}},collectFlag:()=>{}});
   const controller=new NativePointDrops(h.state.globals,random),game=b.game;
   commands.bindPickups({prepare:item=>prepareNativePickup(resources,particles,item),create:(placement,item,flag)=>pickups.create(placement,item,flag)});
   commands.bindPointDrops({owner:controller,delta:()=>32,stock:kind=>game.pickupStock(kind,
    {kotodama:stock,maximumHealth:()=>3,maximumBattery:()=>3}),
    throwItem:(item,point)=>pickups.throwFromPoint(item,point,random,map,0)});
   const vmAt=(offset:number)=>{
    const vm=new LinMachine(file,{host:commands,work:game.work,flags:game.flags,nativeGlobals:g,stateOwnership:'shared'});
    vm.enterBorrowed(offset);return vm;
   };
   assert.equal(vmAt(806).step().kind,'continue');
   assert.equal(v.getInt32(at(0x76a000),true),3840);
   const vm=vmAt(1366);
   assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,1366);assert.equal(random.index,520);
   await commands.settled();
   assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,1396);
   assert.equal(pool.lifecycle.size,0);
   assert.equal(random.index,478); // One eight-slot shuffle consumes 1000 native draws.
   for(let i=0;i<120;i++)controller.advance(32);
   assert.equal(v.getInt32(at(0x76a000),true),0);
   game.stock[0]=4;
   assert.equal(vmAt(1366).step().kind,'continue');assert.equal(pool.lifecycle.size,0);
   game.stock[0]=3;
   assert.equal(vmAt(1366).step().kind,'continue');assert.equal(pool.lifecycle.size,1);
   const actor=[...pool.lifecycle.ordered()][0] as NativePoolActor;
   assert.equal(actor.u16(64),11);assert.equal(v.getUint8(at(0x76a008)),1);
   assert.equal(v.getInt32(at(0x76a000),true),3840);
   const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
   assert.deepEqual([...actor.physics!.position],point.origin);
   const bodyIndex=actor.physics!.poolIndex;
   let cycles=0,rebounding=false;
   for(;actor.physics&&cycles<1000;cycles++){
    actor.update!(actor,clock);
    if(actor.physics){
     if(actor.physics.verticalVelocity>0)rebounding=true;
     solver.advance(actor.physics,[],clock);
     for(let axis=0;axis<3;axis++)actor.model!.position[axis]=actor.physics.position[axis];
    }
    motion.update(actor.model!,clock);
   }
   assert.ok(rebounding,JSON.stringify({cycles,position:[...actor.model!.position],ground:actor.physics?.groundHeight}));
   assert.equal(actor.physics,null);assert.equal(pool.bodyBusy[bodyIndex],0);
   assert.ok(Math.abs(actor.model!.position[1]-point.destination[1])<15);
   assert.equal(particles.pools.emitterCount,1);
   results.push([cycles,[...actor.model!.position],random.index]);
   for(let i=0;i<120;i++)controller.advance(32);
   assert.equal(vmAt(1366).step().kind,'continue');assert.equal(v.getUint8(at(0x76a008)),1);
   pool.lifecycle.release(actor);
   assert.equal(vmAt(1366).step().kind,'continue');
   assert.equal(v.getUint8(at(0x76a008)),0);
   assert.equal(v.getInt32(at(0x76a000),true),3840);
   for(let i=0;i<120;i++)controller.advance(32);
   for(let i=0;i<8;i++)assert.equal(vmAt(1366).step().kind,'continue');
   assert.equal(v.getUint8(at(0x76a008)),0);
   assert.equal(vmAt(1366).step().kind,'continue');
   assert.equal(v.getUint8(at(0x76a008)),1);
   const replacement=[...pool.lifecycle.ordered()].find(a=>(a as NativePoolActor).u16(64)===11)!;
   assert.notEqual(replacement,actor);
   await contexts.pop(0);assert.equal(event.runtime.point(765,11,1),null);
   assert.equal(pool.lifecycle.owns(replacement),true);
   releaseNativePlayActors(pool.lifecycle,particles.pools);
   assert.equal(pool.lifecycle.size,0);
   assert.equal(particles.pools.emitterCount,0);
   resources.dispose();
  }
  assert.deepEqual(results[0],results[1]);
 }finally{await reader.close();}
});

test('actual 700B grants finite and special ammunition from shared ITEM64 in original and prepared LIN',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [finite,special,events,items,kotodama,params]=await Promise.all([
   'data/_scr/ha/e52_005_001.lin','data/_scr/ha/e99_003_001.lin','data/_dat/event64.bnd',
   'data/_dat/item64.bnd','data/_dat/kotodama64.bnd','data/_dat/params64.bnd'
  ].map(path=>reader.bytes(path)));
  const tables=new NativeSceneTables(events,events,events,events),stockTable=new NativeKotodamaReset(kotodama);
  for(const read of [decodeLin,(bytes:Uint8Array)=>readPreparedLin(prepareLinArtifact(bytes))]){
   const first=decodeLinInstructionAt(read(finite),817),last=decodeLinInstructionAt(read(special),139);
   assert.equal(first.opcode,0x700b);assert.deepEqual([...first.operands],[12,0,10]);
   assert.equal(last.opcode,0x700b);assert.deepEqual([...last.operands],[40,1,1]);
   const {b,g,contexts}=fixture();
   let requests=0,refresh=0;
   const commands=new NativeContextCommands(contexts,tables,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata},
    async path=>{assert.equal(path,'data/_dat/item64.bnd');requests++;return items;},
    {create:()=>{throw Error('Unexpected character');},tag:()=>{}},null);
   commands.bindItemGrant((kind,amount)=>b.game.grantItem(kind,amount,{kotodama:stockTable,
    maximumHealth:()=>{throw Error('Unexpected health item');},maximumBattery:()=>{throw Error('Unexpected battery item');},
    healthChanged:()=>{throw Error('Unexpected health refresh');},inventoryChanged:()=>{refresh++;}}));
   const capacity=stockTable.maximum(b.game,4);
   assert.ok(capacity>0);
   b.game.stock[4]=-1;b.game.stock[7]=-1;
   assert.deepEqual(commands.execute(first),{yield:true,nextOffset:817});
   assert.deepEqual(commands.execute(first),{yield:true,nextOffset:817});
   assert.equal(b.game.stock[4],-1);assert.equal(refresh,0);
   await commands.settled();
   assert.deepEqual(commands.execute(first),{yield:false});
   assert.equal(b.game.stock[4],Math.min(10,capacity));assert.equal(refresh,1);
   b.game.stock[4]=capacity-1;
   assert.deepEqual(commands.execute(first),{yield:false});
   assert.equal(b.game.stock[4],capacity);assert.equal(refresh,2);
   b.game.work[22]=4;
   assert.deepEqual(commands.execute(last),{yield:false});assert.equal(b.game.stock[7],-1);
   b.game.work[22]=0;
   assert.deepEqual(commands.execute(last),{yield:false});assert.equal(b.game.stock[7],-2);
   assert.deepEqual(commands.execute(last),{yield:false});assert.equal(b.game.stock[7],-2);
   assert.equal(refresh,2);assert.equal(requests,1);
  }
  const {b}=fixture(),batteryKind=new NativeItemTable(items).kind(6);
  const unexpected=()=>{throw Error('Unexpected battery item side effect');};
  assert.equal(batteryKind,2);
  assert.equal(b.game.grantItem(batteryKind,5,{kotodama:stockTable,maximumHealth:unexpected,
   maximumBattery:()=>nativeMaximumBattery(params,b.game),healthChanged:unexpected,inventoryChanged:unexpected}),3);
  assert.equal(b.game.playerBattery,3);
 }finally{await reader.close();}
});
