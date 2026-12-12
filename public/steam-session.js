import {NativeModeCleanup,executeNativeLinTeardown,isNativeScriptCheckpointRestart} from './runtime/native-mode-cleanup.js';
import {NativeLinFlash,readNativeChapterSavePrompt,readNativeSavePrompt} from './runtime/native-lin-flash.js';
import {NativeLinCutIn} from './runtime/native-lin-cutin.js';
import {NativeSkillReward} from './runtime/native-skill-reward.js';
import {NativeArchiveReader} from './runtime/native-archive-reader.js';
import {NativePortraits} from './runtime/native-portrait.js';
import {NativeLinPictures} from './runtime/native-lin-picture.js';
import {NativeInlineEvent} from './runtime/native-inline-event.js';
import {NativeEventPlayback} from './runtime/native-event-playback.js';
import {NativeEventRuntimeMode} from './runtime/native-event-runtime-mode.js';
import {NativeChapterJudgment,isNativeChapterJudgment} from './runtime/native-chapter-judgment.js';
import {NativeChapterResultMode} from './runtime/native-chapter-result-mode.js';
import {NativeTentacleMode,requestNativeTentacleMode} from './runtime/native-tentacle-mode.js';
import {openNativeTentacleFailureLin} from './runtime/native-tentacle-result.js';
import {NATIVE_NOVEL_ENTRY_VOICE,NativeNovelMode} from './runtime/native-novel-mode.js';
import {NativeSaveSlots,indexedNativeSaveStore,restoreNativeSave} from './runtime/native-save-slots.js';
import {advanceNativeMovieStop,executeNativeMovieStop} from './runtime/native-movie.js';
import {commitNativeDialogueCursor,DialogueHost,decodeDialogueTiming,NATIVE_DIALOGUE_ADVANCE_CUE,NATIVE_DIALOGUE_AUTO_CUE} from './runtime/dialogue-host.js';
import {NativeDialogueHistory} from './runtime/native-dialogue-history.js';
import {NativeDialogueLog} from './runtime/native-dialogue-log.js';
import {finishNativeEventScripts} from './runtime/native-event-exit.js';
import {Renderer3D} from './runtime/renderer3d.js';
import {NativeDialoguePresentation} from './native-dialogue-view.js';
import {GameplayHost,NativeBgmVolume} from './runtime/gameplay-host.js';
import {NativeScriptCountdown,NATIVE_COUNTDOWN_ATLAS,NATIVE_COUNTDOWN_LAYOUT} from './runtime/native-script-countdown.js';
import {NativeBpeRuntime} from './runtime/native-bpe-runtime.js';
import {applyNativeActorSurface} from './runtime/native-player-post-motion.js';
import {NativeScreenEffects,advanceNativeScriptShake,executeNativeScriptShake} from './runtime/native-screen-effects.js';
import {startFadeFromColor,startFadeToColor} from './runtime/fade.js';
import {NativeModeQueue} from './runtime/native-mode-queue.js';
import {NativeEventModeCommand} from './runtime/native-event-mode.js';
import {releaseNativePlayActors} from './runtime/native-scene-lifecycle.js';
import {NativePlayerCamera,initializeNativeCameraStaticState} from './runtime/native-player-camera.js';
import {NativeCameraInput} from './runtime/native-camera-input.js';
import {NativePlayerChasers,NATIVE_CHASER_GAS_EFFECT} from './runtime/native-player-chasers.js';
import {NativePlayerStateExit} from './runtime/native-player-state-exit.js';
import {NativePlayerUpdate,NATIVE_PLAYER_HIT_EFFECT} from './runtime/native-player-update.js';
import {NativePlayerFormChange,NativePlayerAura,NATIVE_FORM_EFFECT} from './runtime/native-player-form-change.js';
import {NativePlayerScissors,NATIVE_SCISSOR_EFFECT,NATIVE_CHARGED_SCISSOR_EFFECT,NATIVE_SCISSOR_CHARGE_AURAS,NATIVE_SCISSOR_MODELS} from './runtime/native-player-scissors.js';
import {NativePlayerFinisher} from './runtime/native-player-finisher.js';
import {NativeFinisherCutscene} from './runtime/native-finisher-cutscene.js';
import {NativeFinisherModels} from './runtime/native-finisher-models.js';
import {NativeFinisherPresentation,NativeFinisherTable,NATIVE_FINISHER_TABLE} from './runtime/native-finisher-presentation.js';
import {enterNativeFinisherWorld} from './runtime/native-finisher-world.js';
import {nativeControllerCameraActor} from './runtime/native-scene-lifecycle.js';
import {decodeNativeCameraParameters,nativeCameraParameterIndex,nativeDegreesToRadians} from './runtime/native-camera.js';
import {NativeGameOver} from './runtime/native-game-over.js';
import {NativeDeathCinematic} from './runtime/native-death-cinematic.js';
import {NativeDeathRescue} from './runtime/native-death-rescue.js';
import {NativeBigBangEnding,NATIVE_BIG_BANG_END_LIN} from './runtime/native-big-bang-ending.js';
import {NativeContinueMenu,NATIVE_CONTINUE_FILES,selectNativeContinueAdvice} from './runtime/native-continue-menu.js';
import {NativeShop} from './runtime/native-shop.js';
import {bindNativeActorDialogue,bindNativeShopActorUse} from './runtime/actor-use.js';
import {createGameInput} from './game-input.js';
import {createGameSound} from './game-sound.js';
import {NATIVE_STEAM_VOICE_LANGUAGE,NativeEventSoundTable,nativeEventSoundMix} from './runtime/native-event-sound.js';
import {NativeModelMotion} from './runtime/native-model-motion.js';
import {NativeAiSelection} from './runtime/ai-selection.js';
import {bindNativePlayerMotionBanks,requestNativeActorMotion,requestNativePlayerMotion} from './runtime/native-player-motion-request.js';
import {continueNativePlayerState} from './runtime/native-player-state-continuation.js';
import {NativePlayerAiming,publishNativeShotRanges} from './runtime/native-player-aiming.js';
import {NativePlayerShots} from './runtime/native-player-shots.js';
import {nativeBigBangTuning} from './runtime/native-big-bang-combat.js';
import {NativeWorldPickups,nativeEnemyDropGroups,nativeEnemyDropDependencies,nativePickupAssetsReady,nativePickupSupported,prepareNativePickup,rollNativeEnemyDrops} from './runtime/native-world-pickups.js';
import {NativePointDrops} from './runtime/native-point-drops.js';
import {NativeWorldCamera} from './runtime/native-world-camera.js';
import {NativeHiddenKids} from './runtime/native-hidden-kids.js';
import {releaseNativeSavedDialogue,writeNativeScriptFlag} from './runtime/native-script-globals.js';
import {NativeGameUi,initializeNativeUiStaticState,nativeUiDeviceMode} from './runtime/native-ui-boot.js';import {NativeFlashTable} from './runtime/native-flash-table.js';
import {NativePasswordPanel} from './runtime/native-password-panel.js';
import {NativeUiResources,nativeUiResourcePath} from './runtime/native-ui-resource.js';import {decodeNativeUiTexture,nativeDialogueSpeakerStyle,NATIVE_DIALOGUE_FILES,NativeOneShotGroups,NativeOneShotLayout,NativePickupNotice,NATIVE_PICKUP_NOTICE_FILES} from './runtime/dialogue-window.js';
import {NativeCharacterResources,NativeCharacterPreloader} from './runtime/native-character-preload.js';
import {NativeActorPool} from './runtime/native-actor-pool.js';import {NativeActorPlacement,bindNativeArchiveObject,bindNativeDetectObject,bindNativeFlaggedObject,bindNativeStoryObject,bindNativePressureGate,nativeRectConfirm,sequenceNativeObjectMotion,NATIVE_ROLLING_OBJECT,NATIVE_SAVE_POINT} from './runtime/native-actor-placement.js';import {NativePlayerCreation} from './runtime/native-player-creation.js';import {NativePlayerCommand,NativeSavePositions} from './runtime/native-player-command.js';
import {NativePlayerStartupGlobals,NativePlayerStateEntry,NATIVE_PLAYER_STARTUP_BYTES} from './runtime/native-player-state.js';
import {NativeContextCommands} from './runtime/native-context-commands.js';
import {decodeNativePlacedCharacter,nativePlacedEnemyCue,nativeEnemyShockTiming,NativePlacedEnemies,tagNativePlacedActor,NATIVE_JUMP_CHAIN_CUE,NATIVE_SCOUT_ALARM_CUE} from './runtime/native-character-spawn.js';
import {NATIVE_ENEMY_GRENADE_EXPLOSION} from './runtime/native-enemy-grenades.js';
import {NativeEnemyGenerators} from './runtime/native-enemy-generators.js';
import {NativeTowerChallenge} from './runtime/native-tower-challenge.js';
import {attachNativeTargetArms} from './runtime/native-target-challenge.js';
import {prepareNativePlayerPrepass} from './runtime/native-player-prepass.js';
import {createPreparedLinLoader,decodeLinInstructionAt} from './formats/lin.js';
import {LinMachine} from './runtime/lin-machine.js';
import {ScriptSession,ScriptTransitionHost,scriptName} from './runtime/script-host.js';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES,initializeNativeScriptStorage} from './runtime/native-runtime-storage.js';
import {resetNativeGameStorage,NativeKotodamaReset,NativeSkillValues,nativeGameEntryScript} from './runtime/native-game-state.js';
import {nativeMaximumBattery,nativeMaximumHealth} from './runtime/native-health-hud.js';
import {NativeFadeHost} from './runtime/native-fade-host.js';import {readFadePalette} from './runtime/fade.js';
import {NativeRandom} from './runtime/native-random.js';import {createAssetClient} from './asset-client.js';
import {NativeMapTable,nativeInitialMapId} from './runtime/native-map-table.js';import {NativeMapCache,initializeNativeMapCache,initializeNativeMapWorker} from './runtime/native-map-cache.js';import {NativeMapResources} from './runtime/native-map-resources.js';import {NativeMapHost} from './runtime/native-map-host.js';import {NativeMapTransition} from './runtime/native-map-transition.js';
import {NativeScriptContexts} from './runtime/native-script-context.js';import {NativeScenePrepass} from './runtime/native-scene-prepass.js';import {NativeSceneTables,NativeLocalizedTextTable} from './runtime/scene-data.js';
import {NativeMapPublisher} from './runtime/native-map-publish.js';import {NativeMapActivation} from './runtime/native-map-activation.js';import {nativeSceneMapBindings} from './runtime/native-scene-bindings.js';

/** Common asset-backed owners for the Steam entry point and the historical probe. */
export async function createSteamSession({canvas,controller,input=false,diagnostic=false,onProgress=()=>{},stageDraw,takeDialogueInput,takeArchiveInput,takeControllerChoiceInput,takeFinisherInput,takePasswordInput,pauseEventMovie,stopEventMovie}){
 const requests=new Map(),sources=[],externalCalls=[],composites=[],bitmaps=new Set();
 const client=createAssetClient(controller,diagnostic?{onArtifactRequest:request=>requests.set(JSON.stringify(request),request)}:undefined);
 const bytes=async (path,options)=>{
  const format=options?.format??(path.endsWith('.ev8')?'ev8':'bin');
  const b=await client.bytes(path,{...options,format});
  if(diagnostic)sources.push({path,format,sha256:[...new Uint8Array(await crypto.subtle.digest('SHA-256',b))].map(n=>n.toString(16).padStart(2,'0')).join('')});
  return b;
 };
 const loadLin=createPreparedLinLoader(name=>bytes('data/_scr/ha/'+name,{format:'lin'}));
 const assetExists=client.exists;
 let session,healthHud,uiResources,gameUi,linFlash,linCutIn,skillReward,archiveReader,shop,portraits,pictures,countdown,stateEntry,aiming,actorPool,playerCreation,placedEnemies,installedMode,renderer,gameInput,sound;

 let dispatchPlayPhase,disposeContexts,disposeActors,settle,disposal,playerStartup,gameOver,bigBangEnding,enemyGenerators,playerForm,password,chapterResult,novelMode,tentacleMode,saveSlots,dialogueLog;
 let endingLinFile,releaseEndingOverlay;
 function dispose(){
  return disposal??=(async()=>{
   controller.abort();
   shop?.clear();
   dialogueLog?.clear();
   password?.clear();
   saveSlots?.dispose();
   tentacleMode?.dispose();
   gameInput?.dispose();
   bigBangEnding?.dispose();
   await bigBangEnding?.settled();
   releaseEndingOverlay?.();releaseEndingOverlay=undefined;endingLinFile=undefined;
   sound?.dispose();
   session?.stop();
   await settle?.();
   try{
    try{gameOver?.dispose();await gameOver?.settled();finisherCutscene?.cancel();await finisherCutscene?.settled;}
    finally{chapterResult?.dispose();await novelMode?.dispose();await installedMode?.dispose();}
   }
   finally{
    try{await disposeContexts?.();}
    finally{
     try{
      // An unfinished entry has no published player. A live state-1
      // player must still own its entry when BAF00 invokes 05DB70.
      if(stateEntry&&actorPool&&!actorPool.lifecycle.players.player&&stateEntry.ownsPrefix(actorPool.actors[0]))
       stateEntry.discardPrefix(actorPool.actors[0]);
      disposeActors?.();
     }finally{
      playerForm?.cancel();
      if(playerStartup?.cameraBody){actorPool.releaseBody(playerStartup.cameraBody);playerStartup.cameraBody=null;}
      linFlash?.clear();
      linFlash?.releaseSongGauge();
      linCutIn?.clear();
      skillReward?.clear();
      archiveReader?.clear();
      portraits?.clear();
      pictures?.clear();
      countdown?.clear();
      enemyGenerators?.clear();
      gameUi?.dispose();
      uiResources?.dispose();
      renderer?.dispose();
      for(const bitmap of bitmaps)bitmap.close();
     }
    }
   }
  })();
 }
 try{
  const response=await fetch('/api/status',{signal:controller.signal});
  if(!response.ok)throw Error('Steam 자원 서버 응답 오류 (HTTP '+response.status+')');
  const {loadingMode,datasetId,fingerprint}=await response.json();
  onProgress(loadingMode==='prepared'?'사전 변환 Steam 자료를 여는 중입니다.':'Steam CPK에서 필요한 자료를 읽는 중입니다.');
  const gl=canvas.getContext('webgl2',{alpha:false,antialias:false});
  if(!gl)throw Error('UI renderer WebGL2 unavailable');
  renderer=new Renderer3D(gl);
  if(input)gameInput=createGameInput(canvas);
  const uploadBitmap=(bitmap,addressing)=>{
   try{
    controller.signal.throwIfAborted();
    const resource=renderer.uploadTexture(bitmap,addressing);
    if(gl.getError()!==gl.NO_ERROR){
     renderer.releaseTexture(resource);
     throw Error('UI texture upload failed');
    }
    return {width:bitmap.width,height:bitmap.height,resource};
   }finally{bitmap.close();}
  };
  const [params,level,kotodama,maps,events,characters,models]=await Promise.all(['params64','level64','kotodama64','maps64','event64','character64','pchr64'].map(n=>bytes('data/_dat/'+n+'.bnd'))),binding=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));initializeNativeScriptStorage(binding.scriptGlobals);binding.modeState.mode=1;binding.modeState.submode=0;
  // The desktop session is configured with Steam input type 0. LIN queries
  // the same configured profile as HUD preparation and the player camera.
  const deviceMode=()=>nativeUiDeviceMode(0);
  const host=new ScriptTransitionHost({globals:binding.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,afterReplacement:()=>{playerStartup?.dword(0x3173d4,0);enemyGenerators?.clear();},containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(),records:new Uint8Array()}))}),globals=host.bindGlobals({...binding,gameFlags:binding.game.gameFlags,platformQuery:deviceMode,random:NativeRandom.seeded(0)});
  const kotodamaData=new NativeKotodamaReset(kotodama);resetNativeGameStorage(binding.game,binding.aux,{params,level,kotodama:kotodamaData,settings:{word:0}},{unlockTrophy:id=>externalCalls.push('trophy:'+id),hideHealthHud:()=>externalCalls.push('hide-health-hud')});
  const defaultFlags=Array.from({length:2048},(_,i)=>i).filter(i=>binding.game.flags[i>>>5]>>>(i&31)&1),ids=nativeGameEntryScript(binding.game.scriptCoordinates,binding.aux.modeByte,0),file=await loadLin(scriptName(ids));
  const releaseBitmap=bitmap=>{bitmaps.delete(bitmap);bitmap.close();};
  const texture=async path=>{const r=await fetch(await client.assetUrl(path,'png'),{signal:controller.signal});if(!r.ok)throw Error('Character texture delivery failed');const bitmap=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});bitmaps.add(bitmap);return bitmap;},preloadState={get settingsByte(){return binding.scanMetadata.settingsByte;},get worldFlags(){return binding.world.flags;},flag:id=>binding.game.flags[id>>>5]>>>(id&31)&1,work22:()=>binding.game.work[22]},characterResources=new NativeCharacterResources(models,await bytes('data/_dat/ptcl64.bnd'),preloadState,bytes,texture,assetExists,releaseBitmap),characterPreloader=new NativeCharacterPreloader(characters,characterResources,preloadState);
  async function uploadUiTexture(source,addressing){
   const t=decodeNativeUiTexture(source,addressing?.sepia);
   return uploadBitmap(await createImageBitmap(new ImageData(t.rgba,t.width,t.height),{premultiplyAlpha:'none',colorSpaceConversion:'none'}),addressing);
  }
  uiResources=new NativeUiResources({textureLifetime:'managed',allocationPolicy:()=>({heapTag:29,forcePool:false}),worldFlags:()=>binding.world.flags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>bytes(path,{maxBytes:64*1024*1024}),texture:uploadUiTexture,releaseTexture:id=>renderer.releaseTexture(id),occupied:slot=>[...characterResources.textures.values()].some(t=>t.slot===slot),timelineAudio:playUiActionAudio});await uiResources.prepareGlobals();host.bindRootUiEffects(()=>uiResources.initializeRootLinUi());
  host.commit(ids,file);const contexts=new NativeScriptContexts(host,globals,loadLin);contexts.attachCurrent(file);
  disposeContexts=async()=>{while(host.depth<8)await contexts.pop(0);};
  const scan={work:binding.game.work,flags:binding.game.flags,nativeGlobals:globals,metadata:binding.scanMetadata};
  const tables=new NativeSceneTables(maps,events,characters,models);
  const noticeFiles=NATIVE_PICKUP_NOTICE_FILES;
  let itemBytes,layoutBytes,pickupNoticeJob,pickupNotice,pickupNoticeTexture;
  let skills,skillRows,skillJob,dropTable;
  const loadItems=()=>itemBytes??=bytes(noticeFiles.items).catch(error=>{itemBytes=undefined;throw error;});
  const loadOneShotLayout=()=>layoutBytes??=bytes(noticeFiles.layout).catch(error=>{layoutBytes=undefined;throw error;});
  const preparePickupNotice=()=>pickupNoticeJob??=(async()=>{
   const [layout,items,strings]=await Promise.all([loadOneShotLayout(),loadItems(),bytes(noticeFiles.strings)]);
   const notice=new NativePickupNotice(layout,new NativeLocalizedTextTable(items),new NativeLocalizedTextTable(strings),3);
   const slot=await uiResources.loadResolvedTexture(noticeFiles.texture,()=>loadUiAtlas(noticeFiles.texture),true);
   pickupNoticeTexture=uiResources.textures.get(slot);
   pickupNotice=notice;
  })().catch(error=>{pickupNoticeJob=undefined;throw error;});
  const preparePlacedCharacter=(record,chunk)=>{
   if(!placedEnemies)throw Error('Native0247F0 common character placement owner unavailable');
   return placedEnemies.prepareGenerated(record,chunk,id=>characterPreloader.prepare(id));
  };
  const commands=new NativeContextCommands(contexts,tables,scan,path=>path===noticeFiles.items?loadItems():bytes(path),{
   async create(record,chunk,current){
    if(binding.world.flags&0x100000){
     if((actorPool?.lifecycle.placedCount??0)>=17)return null;
     const {characterId}=decodeNativePlacedCharacter(record,name=>tables.characterByName(name).id);
     if(characterId>0)await characterPreloader.prepare(characterId);
     return null;
    }
    if(!placedEnemies)throw Error('Native0247F0 common character placement owner unavailable');
    return placedEnemies.create(record,chunk,current);
   },
   prepare:preparePlacedCharacter,discard:actor=>placedEnemies.discard(actor),
   tag:tagNativePlacedActor
  },null);
  commands.bindCharacterPreloader(characterPreloader);
  commands.bindObjectResources(characterResources);
  commands.bindParticleResources(characterResources);
  const particleRuntime=new NativeBpeRuntime(globals.random);
  const formAura=new NativePlayerAura(characterResources,particleRuntime);
  let finisherTableJob,finisherTable,finisherCutscene,finisherPresentation,eventPose;
  async function prepareAlternatePlayer(){
   await formAura.prepare();
   await Promise.all(NATIVE_SCISSOR_MODELS.map(id=>characterResources.ensureEventModel(id)));
   for(const id of [NATIVE_SCISSOR_EFFECT,NATIVE_CHARGED_SCISSOR_EFFECT,...NATIVE_SCISSOR_CHARGE_AURAS]){
    if(!characterResources.effects.has(id))await characterResources.effect(id);
    particleRuntime.prepare(characterResources.effects.get(id));
   }
   if(input)await (finisherTableJob??=bytes(NATIVE_FINISHER_TABLE).then(source=>{
    finisherTable=new NativeFinisherTable(source);
   }).catch(error=>{finisherTableJob=undefined;throw error;}));
  }
  let pickups;
  const pickupUsesSkills=kind=>kind===1||kind===2||kind>=16&&kind<=19;
  const prepareSkills=()=>skillJob??=bytes('data/_dat/skill64.bnd').then(source=>{
   skills=new NativeSkillValues(source);
   skillRows=source.subarray(Number(new DataView(source.buffer,source.byteOffset,source.byteLength).getBigUint64(24,true)));
  }).catch(error=>{skillJob=undefined;throw error;});
  const preparePickup=async item=>{
   await prepareNativePickup(characterResources,particleRuntime,item);
   if(input&&nativePickupSupported(item.kind))await preparePickupNotice();
   if(pickupUsesSkills(item.kind))await prepareSkills();
  };
  const prepareDrops=async (record,kind)=>{
   await prepareSkills();
   const groups=nativeEnemyDropGroups(record,kind);
   if(!groups)return;
   dropTable=await commands.prepareItems();
   for(const item of nativeEnemyDropDependencies(dropTable,groups))if(item.modelId>0)await preparePickup(item);
  };
  commands.bindPickups({prepare:preparePickup,ready:item=>nativePickupAssetsReady(characterResources,item)&&
   (!input||!nativePickupSupported(item.kind)||!!pickupNotice)&&(!pickupUsesSkills(item.kind)||!!skills),create:(row,item,flag)=>{
   if(!pickups)throw Error('Native 06EFF0 world pickup owner unavailable');
   return pickups.create(row,item,flag);
  }});
  playerStartup=new NativePlayerStartupGlobals(binding.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  playerStartup.byte(0x3173d0,255);playerStartup.byte(0x2e27f0,1); // Steam image data before the first script control change.
  let previousControllerControl=0;
  linFlash=new NativeLinFlash(uiResources,playerStartup,params,assetExists,{
   interruptWorldCamera:()=>worldCamera.requestEnd(),pauseOneShot:paused=>sound?.pauseOneShots(paused),playCue:playEffect,deviceMode,
   helpButtonUv:()=>gameUi?.buttonUv,
   takeFinisherInput,resultBonus:takeDialogueInput?{
    confirm:()=>takeDialogueInput().advance,clearActiveLine:()=>dialogue.clearActiveLine(),
   }:undefined,
   controllerChoice:takeControllerChoiceInput?{
    input:takeControllerChoiceInput,
    hud:visible=>gameUi.showWorldCameraHud(visible),
    control(locked,cancelled){
     if(locked)previousControllerControl=binding.world.flags&0x8008010;
     setScriptModalControl(locked,cancelled?previousControllerControl:0);
    },
    setFlag(id,enabled){
     if(enabled)writeNativeScriptFlag(binding.game.flags,id,1,globals);
     else binding.game.flags[id>>>5]&=~(1<<(id&31));
    },
   }:undefined,
  });
  const prepass=new NativeScenePrepass(contexts,binding.game,scan,{handlers:commands.prepassHandlers,
   player:ids=>prepareNativePlayerPrepass(contexts,binding.game,ids,id=>characterPreloader.prepare(id),false,prepareAlternatePlayer),
   prepareSongGauge:()=>linFlash.prepareSongGauge(),extended25:c=>commands.placeGacha(c,contexts.file),
   extended2b:c=>commands.placeHiddenKids(c)
  });
  onProgress('초기 LIN과 캐릭터 자원을 준비하는 중입니다.');
  const initial=new LinMachine(file,{...scan,nativeBoot:binding.game.nativeBoot,chaserSlots:binding.game.chaserSlots,stateOwnership:'shared'}),reset=initial.run(2048).event,initialMapId=nativeInitialMapId(file,scan);contexts.pc=initial.pc;await prepass.run();const rootPrepass=prepass.trace.slice();
  let mapTexturesLoaded=0;
  const loadMapBitmap=async file=>{
   onProgress('맵 텍스처 준비 '+(++mapTexturesLoaded));
   const response=await fetch(await client.assetUrl('data/_tex_pc/'+file,'png'),{signal:controller.signal});
   if(!response.ok)throw Error('맵 텍스처 응답 오류 (HTTP '+response.status+') · '+file);
   const bitmap=await createImageBitmap(await response.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});
   bitmaps.add(bitmap);
   return bitmap;
  };
  const mapResources=new NativeMapResources(bytes,name=>loadMapBitmap(name.file),1000,releaseBitmap,loadMapBitmap);
  const mapTable=new NativeMapTable(maps),mapCache=new NativeMapCache(binding.mapCache,mapTable,{prepare:r=>mapResources.prepare(r)});
  initializeNativeMapCache(binding.mapCache);initializeNativeMapWorker(binding.mapCache);await mapCache.bootstrap(initialMapId);const prepared=diagnostic?mapCache.buffers[binding.mapCache.activeSlot].value:null;
  // Explicit startup orchestration in a regression harness. Native UI/mode boot is still gated.
  let next;
  if(diagnostic){
   const rootAgain=new LinMachine(contexts.file,{...scan,nativeBoot:binding.game.nativeBoot,chaserSlots:binding.game.chaserSlots,stateOwnership:'shared',scriptHost:true});rootAgain.run(2048);next=rootAgain.run(2048).event;if(next.kind!=='transition')throw Error('Original transition missing');await contexts.pop(0);await contexts.pushOwned(next.ids);
  }
  const memory=new DataView(binding.memory.buffer,binding.memory.byteOffset,binding.memory.length),readFloat=address=>memory.getFloat32(address-0x760750,true),missing=address=>()=>{throw Error('Native'+address+' owner unavailable');};
  let queuedGroupMap;
  const stateExits=new Map();const players={player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};actorPool=new NativeActorPool(characterResources,players,{worldFlags:()=>binding.world.flags,scale:()=>1,stateExit:stateExits,releasePlayerAttachments:a=>playerCreation.releaseAttachments(a)});const actors=actorPool.lifecycle,particles=particleRuntime.pools,screenEffects=new NativeScreenEffects(characterResources,particleRuntime),publisher=new NativeMapPublisher(binding.memory,params,{enabled:false}),activation=new NativeMapActivation(mapCache,publisher,actors,particles),mapTransition=new NativeMapTransition(mapCache,globals,binding.modeState,{...nativeSceneMapBindings(binding.memory,contexts,prepass,activation,binding.game),requestMode(mode,submode,flags,id){
   if(mode!==1||submode!==0||queuedGroupMap!==undefined)throw Error('Native 09E3D0 ordinary map queue owner unavailable');
   modeQueue.request(mode,submode,flags);queuedGroupMap=id;
  }}),mapHost=new NativeMapHost(mapCache,mapTransition),fadeHost=new NativeFadeHost(binding.fade,readFadePalette(params),binding.modeState,globals,color=>composites.push(color));
  commands.bindParticleWorld({runtime:particleRuntime,collision:()=>publisher.active?.collision??null});
  disposeActors=()=>{publisher.stopMapSounds();placedEnemies?.clearProjectiles();placedEnemies?.clearFloorShocks();placedEnemies?.clearRescueVoices();releaseNativePlayActors(actors,particles);characterResources.dispose();};
  onProgress('공통 HUD와 플레이어 상태를 준비하는 중입니다.');
  const flashTable=new NativeFlashTable(await bytes('data/_dat/FlashTexUV64.bnd'));
  initializeNativeUiStaticState(playerStartup);initializeNativeCameraStaticState(playerStartup);playerStartup.dword(0x2e43e4,-1);gameUi=new NativeGameUi(uiResources,binding.game,playerStartup,flashTable,deviceMode);gameUi.bindHelpOverlay(id=>linFlash.openHelpOverlay(id));gameUi.kotodamaData=kotodamaData;healthHud=gameUi.health;await gameUi.prepare();
  const recordTrophy=id=>playerStartup.recordTrophy(id);
  const itemGrantBindings={kotodama:kotodamaData,maximumHealth:()=>nativeMaximumHealth(params,binding.game,skillRows)<<16>>16,
   maximumBattery:()=>nativeMaximumBattery(params,binding.game,skillRows)<<16>>16,
   healthChanged:()=>{if(healthHud.prepared)healthHud.refreshPlayerHealth(!!playerStartup.readByte(0x786609));},
   inventoryChanged:()=>{if(gameUi.ready)gameUi.updateInventory();}};
  commands.bindItemGrant((kind,amount)=>binding.game.grantItem(kind,amount,itemGrantBindings));
  // 09AE50 -> 09B2F0, default Steam keyboard/mouse combat bindings.
  playerStartup.dword(0x7b92c4,1);
  playerStartup.dword(0x7b92c8,2);
  playerStartup.dword(0x7b92cc,0x40);
  playerStartup.dword(0x7b92d0,32);
  playerStartup.dword(0x7b92d4,0x10);
  playerStartup.dword(0x7b92e0,0x80); // Steam 09AEC8 / 09B336.
  playerStartup.dword(0x7b92e8,4);
  playerStartup.dword(0x7b92ec,0x10);
  playerStartup.dword(0x7b92f0,0x80);
  playerStartup.dword(0x7b92f4,0x40);
  playerStartup.dword(0x7b92f8,1);
  playerStartup.dword(0x7b92fc,0x10);
  playerStartup.dword(0x7b9300,0x20);
  playerStartup.float(0x7b9304,1);
  playerStartup.float(0x7b9308,1);
  const motionOwner=new NativeModelMotion();
  // 113990 CAMERA_SPEED defaults to 5. Feed browser motion to 115C20 as
  // displacement from a virtual center, then clear it instead of warping.
  function clearRelativePointer(){cameraInput.mouse.x=cameraInput.mouse.y=1;}
  function playEffect(id,volume=100){
   if(!sound)throw Error('Native BD420 sound owner unavailable');
   void sound.effect(id,volume).catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
  }
  function playUiActionAudio(action){
   if(!sound)throw Error('Native 07D250 LLFS audio owner unavailable');
   if(action.kind==='se')playEffect(action.id);
   else if(action.kind==='stop-se')sound.stopEffects();
   else if(action.kind==='stop-voice')sound.stopVoices();
   else void sound.voice({...action,volume:playerStartup.readByte(0x7b9316)}).catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
  }
  function playPositionedEffect(id,position){
   if(!eventSound)throw Error('Native BD420 positional sound owner unavailable');
   eventSound.play({id,position,...mix(position)});
  }
  const combatParams=new DataView(params.buffer,params.byteOffset,params.byteLength);
  const combatParamBase=Number(combatParams.getBigUint64(24,true));
  const placement=new NativeActorPlacement(()=>publisher.active?.collision??null,()=>readFloat(0x802b4c),()=>readFloat(0x802b44),{
   effect:(id,position)=>{
    const effect=characterResources.effects.get(id);
    if(!effect)throw Error('Native 043290 breakable effect is not prepared');
    particleRuntime.start(effect,position);
   },
   cue:playPositionedEffect,play:playEffect,setFlag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals),
  },{
   readScales:()=>[0x7ec252,0x7ec254,0x7ec256].map(address=>memory.getUint16(address-0x760750,true)),
   setScales:(ambient,diffuse,fog)=>publisher.setLightingScales(ambient,diffuse,fog),
   setFlag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals),
   cue:playEffect,
   bonePoint:(model,bone)=>{
    if(!eventPose)throw Error('Native 0484A0 indicator pose owner unavailable');
    return eventPose.bonePoint(model,bone,[0,0,0]);
   },
   effect:(id,point,heading)=>{
    const effect=characterResources.effects.get(id);
    if(!effect)throw Error('Native 0484A0 indicator effect is not prepared');
    return particleRuntime.start(effect,point,heading);
   },
  });
  const worldCamera=new NativeWorldCamera({pool:actorPool,placement,ui:uiResources,globals:playerStartup,game:binding.game,
   fade:binding.fade,palette:readFadePalette(params),device:deviceMode,promptFinished:()=>gameUi.actionAnimationFinished(),
   hidePrompt:()=>gameUi.showInteractionPrompt(-1),hud:visible=>{gameUi.showWorldCameraHud(visible);linFlash.setSongGaugeVisible(visible);},playCue:playEffect});
  actorPool.bindWorldCamera(worldCamera);
  const pointDrops=new NativePointDrops(host.state.globals,globals.random);
  const advanceScriptWorld=delta=>{
   if(commands.hasPendingCommand||mapTransition.hasPendingCommand)return;
   enemyGenerators.advance(delta);
   pointDrops.advance(delta);
  };
  commands.bindPointDrops({owner:pointDrops,delta:()=>playerStartup.readDword(0x802c9c),
   stock:kind=>binding.game.pickupStock(kind,itemGrantBindings),
   throwItem(item,point){
    const collision=publisher.active?.collision;
    if(!collision)throw Error('Native B02B0 pickup collision owner unavailable');
    return pickups.throwFromPoint(item,point,globals.random,collision,readFloat(0x802d60));
   }});
  commands.bindGacha({difficulty:()=>playerStartup.readByte(0x7eaac4),play:playEffect,
   drop:(actor,item)=>pickups.dropFromGacha(item,actor,globals.random)});
  pickups=new NativeWorldPickups(actorPool,placement,motionOwner,particleRuntime,{
   difficulty:()=>playerStartup.readByte(0x7eaac4),playerForm:()=>binding.game.nativeBoot.playerModelId,
   roll:globals.random.inclusive,
   ownsAmmo:slot=>gameUi.hasKotodama(slot),
   showPrompt:()=>gameUi.showPickupPrompt(),showReward:(kind,amount)=>gameUi.showPickupReward(kind,amount),
   acquireSkill:id=>skillReward.collect(id),
   grant(kind,amount){
    if(kind>=16&&kind<=18){
     if(!skills)throw Error('Native 09A750 pickup skill table unavailable');
     const result=binding.game.awardPickupMedals(amount,skills);
     for(const id of result.trophies)recordTrophy(id);
     return result.applied;
    }
    if(kind===1){
     if(!skills)throw Error('Native 09A750 pickup skill table unavailable');
     amount+=[3,4,5].reduce((sum,id)=>sum+skills.get(binding.game,id),0);
    }
    return binding.game.grantItem(kind,amount,itemGrantBindings);
   },play:playEffect,playPositioned:playPositionedEffect,
   rejection:{active:()=>!!pickupNotice?.active,show:kind=>{
    if(!pickupNotice)throw Error('Native 05D7C0 pickup notice owner unavailable');
    pickupNotice.show(kind);
   },clear:()=>pickupNotice?.clear()},
   collectFlag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals)
  });
  const shots=input?new NativePlayerShots(actorPool,playerStartup,kotodamaData,particleRuntime,placement,playEffect,playPositionedEffect,
   flag=>writeNativeScriptFlag(binding.game.flags,flag,1,globals),globals.random,nativeBigBangTuning(combatParams,combatParamBase)):null;
  const activateWorldCamera=(actor,shortcut)=>{
   if(shortcut)shots?.clearWorldCameraShots();
   actorPool.requestWorldCamera(actor);
   if(!shortcut)playEffect(2);
   gameUi.showInteractionPrompt(-1);
   if(shortcut)playEffect(2);
  };
  // 104C00 / 1054C0 initialize the shared world shake oscillator.
  playerStartup.float(0x802d20,1);
  let restoreDeathWorld;
  function borrowCinematicWorld(ending=false){
   const flagMask=0x20004010,added=flagMask&~binding.world.flags;
   const overlay=!!playerStartup.readByte(0x76a105),hud=!!playerStartup.readByte(0x786614);
   const cameraWords=Array.from({length:17},(_,i)=>0x802cbc+4*i).filter(at=>at!==0x802cf0);
   const renderState=[0x7ebbc0,0x802d44,0x802d50,0x802d4c,0x802d78,0x802d7c,0x802d58,0x802d5c,0x802d60,
    ...cameraWords].map(at=>[at,playerStartup.readDword(at)]);
   const drawByte=playerStartup.readByte(0x802db8),showPrompt=playerStartup.readByte(0x76727e),hudForce=playerStartup.readByte(0x78661e);
   const parked=Array.from(actors.ordered(),actor=>({actor,generation:actor.allocationGeneration,flags:actor.stageFlags}));
   const effectWasActive=ending&&screenEffects.active;
   binding.world.flags=(binding.world.flags|flagMask)>>>0;
   playerStartup.byte(0x76727e,0);playerStartup.dword(0x7ebbc0,0);playerStartup.byte(0x802db8,0);
   playerStartup.dword(0x802d44,combatParams.getUint32(combatParamBase+812,true));
   playerStartup.dword(0x802d4c,1167847424);playerStartup.dword(0x802d50,1167867904);
   playerStartup.dword(0x802d78,combatParams.getUint32(combatParamBase+788,true));
   playerStartup.dword(0x802d7c,combatParams.getUint32(combatParamBase+792,true));
   for(let i=0;i<3;i++)playerStartup.float(0x802d58+4*i,combatParams.getInt32(combatParamBase+796+4*i,true)/100);
   if(effectWasActive)screenEffects.transition(1,false);
   for(const {actor} of parked)actor.stageFlags|=2;
   shots.clear();publisher.pauseMapSounds(true);sound.pauseExistingEffects();
   return (completed=false)=>{
    const unpark=()=>{
     for(const {actor,generation,flags} of parked)if(actors.owns(actor)&&actor.allocationGeneration===generation)actor.stageFlags=flags;
     binding.world.flags=(binding.world.flags&~added)>>>0;
     publisher.pauseMapSounds(false);
    };
    if(completed){
     releaseEndingOverlay=unpark;
     binding.world.flags=(binding.world.flags&~0x4000)>>>0;
     sound.stopEffects();
    }else unpark();
    for(const [at,value] of renderState)if(!completed||(at!==0x7ebbc0&&!cameraWords.includes(at)))playerStartup.dword(at,value);
    playerStartup.byte(0x802db8,drawByte);
    if(effectWasActive)screenEffects.transition(1,true);
    sound.pauseExistingEffects(false);
    if(ending&&!completed){
     playerStartup.byte(0x76727e,showPrompt);playerStartup.byte(0x78661e,hudForce);
     gameUi.showWorldCameraHud(hud);gameUi.showGameplayOverlay(overlay);
    }
   };
  }
  const checkpoint=new DataView(binding.game.checkpoint.buffer,binding.game.checkpoint.byteOffset,binding.game.checkpoint.length);
  const hasCheckpoint=()=>[0x3cc,0x3ce,0x3d0].some(at=>checkpoint.getInt16(at,true));
  const continueMenu=input?new NativeContinueMenu(uiResources,{
   async advice(){
    const file=await loadLin(NATIVE_CONTINUE_FILES.script);
    const selected=selectNativeContinueAdvice(file,scan);
    if(checkpoint.getUint32(0x94,true)&7)await prepareSkills();
    if(selected)return selected;
    const fallback=new NativeLocalizedTextTable(await bytes(noticeFiles.strings)).read(371,3);
    if(!fallback)throw Error('Native C45F0 fallback continue advice unavailable');
    return fallback;
   },
   device:deviceMode,buttonUv:()=>{
    const uv=new DataView(gameUi.buttonUv.buffer,gameUi.buttonUv.byteOffset,gameUi.buttonUv.length);
    return [uv.getUint16(96,true),uv.getUint16(98,true)];
   },
   hasChapterSave:()=>!!playerStartup.readByte(0x7eaac4),
   cue:playEffect,cursorCue:confirm=>playEffect(confirm?2:5),
   music:()=>{void sound.playBgm(63,100,45).catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});},
  }):null;
  gameOver=new NativeGameOver(playerStartup,actors,characters,binding.fade,readFadePalette(params),()=>dialogue.clearOneShots(),continueMenu?{
   menu:continueMenu,
   enter(){
    restoreDeathWorld=borrowCinematicWorld();
    for(let i=0;i<6;i++)playerStartup.float(0x802cc4+i*4,Math.fround(combatParams.getInt32(combatParamBase+700+4*i,true)*Math.fround(.01))+(i===2||i===5?500:0));
    playEffect(1118);
   },
   leave(){
    restoreDeathWorld?.();restoreDeathWorld=undefined;
   },
   select(choice){
    if(choice!==0)throw Error('Native C4700 continue menu option '+choice+' owner unavailable');
    if(modeQueue.pending||mapTransition.isWaiting||!hasCheckpoint())
     throw Error('Native C4700 checkpoint restart entry unavailable');
    const hp=nativeMaximumHealth(params,{bytes:binding.game.checkpoint},skillRows)<<16>>16;
    binding.game.recordContinue(hp);
    playEffect(1126);
    binding.world.flags=(binding.world.flags|0x440)>>>0;
    modeQueue.request(1,0,164);
   },
  }:undefined);
  const playerHitEffect=()=>{
   const resource=characterResources.effects.get(NATIVE_PLAYER_HIT_EFFECT);
   if(!resource)throw Error('Native06AFE0 player hit effect is not prepared');
   return resource;
  };
  const weaponMenu={
   open:()=>gameUi.openWeaponMenu(playEffect),animationFinished:()=>gameUi.weaponMenuAnimationFinished(),
   preview:id=>gameUi.previewWeaponMenu(id),close:id=>gameUi.closeWeaponMenu(id,playEffect),
   pauseOneShot(){
    const flags=globals.scriptFlags;
    const ownsPause=(flags&0x60000)===0x20000;
    if(ownsPause){globals.scriptFlags=flags|0x40000;sound?.pauseOneShots(true);}
    return ()=>{
     if(ownsPause){globals.scriptFlags&=~0x40000;sound?.pauseOneShots(false);}
    };
   }
  };
  const cameraInput=new NativeCameraInput(playerStartup,()=>0,{frame:0,sampledFrame:0,x:1,y:1,width:2,height:2,sensitivity:5,captured:false},gameInput?clearRelativePointer:null);
  const camera=new NativePlayerCamera(playerStartup,players,()=>binding.world.flags,()=>actors.ordered(),()=>publisher.active?.collision??null,deviceMode,cameraInput);
  placement.bindChaserStart(()=>!!(binding.game.flags[500>>>5]&(1<<(500&31))),
   (position,heading)=>camera.placeChaserStart(placement,position,heading));
  const updateAlternateAura=(actor,effect,replace)=>formAura.update(actor,effect,replace);
  const moveAlternateAura=actor=>formAura.follow(actor);
  const requestPlayerMusic=initializing=>{void gameplay.changePlayerBgm(()=>!controller.signal.aborted,initializing).catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});};
  playerForm=new NativePlayerFormChange({
   globals:playerStartup,ui:uiResources,random:globals.random,clearAimUi:()=>aiming.releaseBoneLinkNative(),
   setOverlayVisible:visible=>gameUi.showGameplayOverlay(visible),play:playEffect,
   changeMusic:()=>requestPlayerMusic(false),
   updateCamera:()=>camera.update(),
   async prepare(form,includeCompanion=false){
    await characterPreloader.prepare(form);
    if(includeCompanion||players.chasers[0]){
     await characterPreloader.prepare(form===5?1:4);
     if(form===5)await characterPreloader.prepareMotionSet(binding.game.work[22]&1?7:6);
    }
    if(form===5)await prepareAlternatePlayer();
   },
   swap(actor,form,clock){
    // The active list may still contain bodies from the last unpaused phase 4.
    const bodies=actors.ordered();
    playerCreation.replacePlayerForm(actor,form,[...bodies].flatMap(a=>a.physics?[a.physics]:[]));
    binding.game.nativeBoot.playerModelId=form;
    const companion=players.chasers[0];
    if(companion){
     const id=form===5?1:4;
     playerCreation.replaceChaserForm(companion,id,[...actors.ordered()].flatMap(a=>a.physics?[a.physics]:[]));
     binding.game.chaserSlots[0]=id;
     requestNativePlayerMotion(companion,0,0,false,true,motionOwner);
     for(const a of [companion,...companion.attachments.slice(0,2)])if(a)motionOwner.update(a.model,clock);
    }
    const tuning=decodeNativeCameraParameters(params,nativeCameraParameterIndex(form));
    [tuning.pitchDegrees,tuning.distance,tuning.lateralOffset,tuning.heightOffset,tuning.inputSpeed,tuning.minPitchDegrees,tuning.maxPitchDegrees,tuning.zoom].forEach((n,i)=>playerStartup.float(0x7ebbd0+4*i,n));
    playerStartup.float(0x2e44f0,nativeDegreesToRadians(tuning.pitchDegrees));
    requestNativePlayerMotion(actor,1,0,false,true,motionOwner);
    for(const a of [actor,...actor.attachments.slice(0,2)])if(a)motionOwner.update(a.model,clock);
    gameUi.setSmallHud(form===5);updateAlternateAura(actor,form===5?NATIVE_FORM_EFFECT:0,false);
   }
  });
  const scissors=new NativePlayerScissors(actorPool,playerStartup,params,characters,motionOwner,globals.random,{
   cue:playEffect,positioned:playPositionedEffect,hit:(...args)=>placedEnemies.offerScissorHit(...args),collision:()=>publisher.active?.collision??null,
   retainLock:target=>placedEnemies.scissorLockLive(target),
   effect:(id,position,heading)=>{
    const effect=characterResources.effects.get(id);
    if(!effect)throw Error('Native 05618D charged scissor effect unavailable: '+id);
    return particleRuntime.start(effect,position,heading);
   },
  });
  camera.bindScissorCamera(scissors,params);
  function startFinisher(plan){
   if(!finisherTable||!eventPose||!shots)throw Error('Native 048DD0 root finisher owners unavailable');
   if(!finisherCutscene){
    const fadeBusy=()=>!!(binding.world.flags&0x400000);
    const fade=(out,ticks,color)=>(out?startFadeToColor:startFadeFromColor)(binding.fade,ticks,color,savePalette);
    finisherPresentation=new NativeFinisherPresentation({ui:uiResources,language:binding.scanMetadata.settingsByte,
     exists:assetExists,device:deviceMode,random:globals.random,cue:playEffect,fadeBusy,fade,
     prepareEffect:async id=>{
      if(!characterResources.effects.has(id))await characterResources.effect(id);
      particleRuntime.prepare(characterResources.effects.get(id));
     },
     startEffect:(id,point)=>particleRuntime.start(characterResources.effects.get(id),point),
    });
    const models=new NativeFinisherModels(actorPool,playerCreation,motionOwner,eventPose,globals.random,()=>{
     const boss=nativeControllerCameraActor(players);
     return boss?.id===118?boss.workView.getUint8(118):0;
    });
    finisherCutscene=new NativeFinisherCutscene({table:finisherTable,models,presentation:finisherPresentation,fadeBusy,fade,
     beginLoad:()=>{
      const previous=playerStartup.readWord(0x802be8)&2;
      playerStartup.word(0x802be8,playerStartup.readWord(0x802be8)|2);
      return ()=>playerStartup.word(0x802be8,(playerStartup.readWord(0x802be8)&~2)|previous);
     },
     enterScene:selected=>enterNativeFinisherWorld(selected,{globals:playerStartup,actors,
      parameters:combatParams,parameterBase:combatParamBase,
      showOverlay:visible=>gameUi.showGameplayOverlay(visible),clearShots:()=>shots.clear()}),
     offerDamage:(selected,damage)=>{
      for(const {actor,generation} of selected.targets)placedEnemies.offerFinisherHit(actor,generation,selected.source,damage);
     },
     restored:selected=>playerFinisher.restored(selected),revealed:selected=>playerFinisher.revealed(selected),
    });
   }
   finisherCutscene.start(plan);
  }
  const playerFinisher=input?new NativePlayerFinisher(params,{globals:playerStartup,motion:motionOwner,random:globals.random,scissors,
   cutscene:{start:startFinisher,cancel:()=>finisherCutscene?.cancel()},
   spend:(stock,cost)=>gameUi.spendAlternateGauge(stock,cost),play:playEffect,
   playAt:(id,point)=>playPositionedEffect(id,point),
   keyboardEdges:()=>gameInput.finisherKeyboardEdges,
   releaseTarget:({actor,generation})=>placedEnemies.releaseFinisherTarget(actor,generation),
  }):undefined;
  const alternateGauge={gain:charge=>gameUi.gainAlternateGauge(charge),recharge:(progress,threshold,rng)=>gameUi.rechargeAlternateGauge(progress,threshold,rng),drain:progress=>gameUi.drainAlternateGauge(progress)};
  const playerUpdate=new NativePlayerUpdate(playerStartup,binding.game,params,globals.random,undefined,{actors:actorPool.lifecycle,motion:motionOwner,collision:()=>publisher.active?.collision??null,batterySkillRows:()=>skillRows,playerForm,updateAlternateAura,scissors,finisher:playerFinisher,alternateGauge,updateWeaponCounter:(count,selection)=>gameUi.updateCounter(count,selection),readWeaponSelection:gameInput?()=>gameInput.readWeaponSelection():undefined,previewWeaponSelection:id=>gameUi.shortcut(id),playWeaponSelectionCue:playEffect,weaponMenu,playFootstep:playEffect,playIdleVoice:playEffect,playHitVoice:playEffect,playAlternateAim:input?()=>{const handle=sound.startEffect(92,100);void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});return handle;}:undefined,playShockLoop:input?(id,position)=>eventSound.play({id,position,...mix(position)}):undefined,showHitImpact:input?position=>particleRuntime.start(playerHitEffect(),position):undefined,startBallResidue:a=>aiming.startBallResidue(a,globals.random),interruptWorldCamera:()=>worldCamera.requestEnd(),playFallCue:input?(id,position)=>eventSound.play({id,position,...mix(position)}):undefined,requestGameOver:(actor,noAttacker)=>gameOver.request(actor,noAttacker),arenaInteraction:(actor,clock)=>towerChallenge.updateArenaInteraction(actor,clock),prepareBigBangEndingChasers:()=>chasers.beginBigBangEnding(),startBigBangEnding:()=>{if(!bigBangEnding)throw Error('Native 04B7D0 ending owner unavailable');bigBangEnding.start();},playAimCue:playEffect,aimInput:cameraInput,aimSprintHeld:gameInput?()=>gameInput.aimSprintHeld:undefined,skillValues:()=>skills,shots,kotodama:kotodamaData,controlledEnemy:input?{start:style=>{void gameUi.startControlledEnemy(style).catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});},update:(elapsed,seconds,delta)=>gameUi.updateControlledEnemy(elapsed,seconds,delta),stop:()=>gameUi.stopControlledEnemy(),release:()=>placedEnemies.releaseControl()}:undefined,showShot:selection=>gameUi.showShot(selection),endRapidShot:()=>gameUi.endRapidShot(),activatePickup:a=>pickups.activate(a),interactionPrompt:id=>gameUi.showInteractionPrompt(id),activateWorldCamera,secondaryInteractionPressed:()=>!!gameInput?.worldCameraFallback});
  aiming=new NativePlayerAiming(actorPool,playerStartup,uiResources,()=>shots?.clear());
  gameOver.bindPresentationCleanup(()=>{if(playerStartup.readByte(0x313d28))aiming.releaseBoneLinkNative();});
  stateEntry=new NativePlayerStateEntry(actorPool,placement,binding.game,characters,params,playerStartup,{alternate500:actor=>{gameUi.initializeScriptedPursuit(params);actor.update=(a,clock)=>playerUpdate.updateScriptedPursuit(a,clock);},spawnEffect64:a=>updateAlternateAura(a,NATIVE_FORM_EFFECT,false),healthRoot:()=>healthHud.requireRoot(),discardContinuation:a=>{formAura.cancelEntry(a);aiming.disposePrefix();},continueAfterD0BE0:a=>continueNativePlayerState(a,binding.game,playerStartup,gameUi,aiming,kotodamaData,params,()=>players.player,()=>requestPlayerMusic(true))});const stateExit=new NativePlayerStateExit(actorPool,binding.game,playerStartup,stateEntry,aiming);stateExits.set(1,a=>{playerFinisher?.cancel(a);playerForm.cancel(a);scissors.release(a);updateAlternateAura(a,0,false);playerUpdate.releaseWeaponMenu(a);playerUpdate.releaseShockSound(a);playerUpdate.releaseAlternateAimSound(a);playerUpdate.releaseRectTraversal(a);playerUpdate.releaseActorUse(a);placedEnemies?.releaseControl();gameUi.stopControlledEnemy(false);stateExit.exit(a);});playerCreation=new NativePlayerCreation(characters,actorPool,placement,{worldFlags:()=>binding.world.flags,initialPosition:()=>[readFloat(0x786a78),readFloat(0x786a7c),readFloat(0x786a80)],modelVisibility:()=>readFloat(0x802d60),preload:id=>characterPreloader.prepare(id),work22:()=>binding.game.work[22],update:(a,c)=>playerUpdate.update(a,c),enterState1:a=>stateEntry.enter(a),discardStateEntry:a=>{if(stateEntry.ownsPrefix(a))stateEntry.discardPrefix(a);},motionBanks:(a,bank)=>bindNativePlayerMotionBanks(actorPool,a,characters,bank),camera:angle=>camera.initialize(angle)});const chasers=new NativePlayerChasers(playerCreation,binding.game,characters,params,placement,{globals:playerStartup,motion:motionOwner,random:globals.random,collision:()=>publisher.active?.collision??null,cue:playEffect,
   resetCamera:heading=>camera.initialize(heading),hitVoice:playPositionedEffect,hitLoop:(id,position)=>{
    if(!eventSound)throw Error('Native061610 positional sound owner unavailable');
    return eventSound.play({id,position,...mix(position)});
   },
   prepareHitEffect:async()=>{
    if(!characterResources.effects.has(NATIVE_CHASER_GAS_EFFECT))await characterResources.effect(NATIVE_CHASER_GAS_EFFECT);
    particleRuntime.prepare(characterResources.effects.get(NATIVE_CHASER_GAS_EFFECT));
   },
   hitEffect:position=>particleRuntime.start(characterResources.effects.get(NATIVE_CHASER_GAS_EFFECT),position)
  });stateExits.set(2,a=>chasers.exit(a));
  const savePalette=readFadePalette(params),savePositions=new NativeSavePositions(playerStartup,actors,placement,angle=>camera.initialize(angle),params);
  commands.bindPlayer(new NativePlayerCommand(contexts,binding.game,playerCreation,placement,{
   debug:false,chasers:current=>chasers.create(current),camera:angle=>camera.initialize(angle),
   prepareAlternate:prepareAlternatePlayer,
   restorePlayer:actor=>savePositions.restorePlayer(actor),restoreChasers:()=>savePositions.restoreChasers(),
   floor:actor=>publisher.sampleActiveFloor(...actor.model.position).height,
   noFloorMode(){modeQueue.request(1,0,160);startFadeToColor(binding.fade,1,0,savePalette,true);},
   scheduleAC1D0:current=>gameplay.restorePlayBgm(()=>current()&&!controller.signal.aborted),
   revealSavedWorld:()=>startFadeFromColor(binding.fade,30,0,savePalette),
   async restoreSavedTimers(current){
    const save=binding.game.gameFlags,work=binding.game.work;
    if(save.flags&8){
     if(Math.trunc(work[13]/32)>0)await countdown.restore(()=>current()&&!controller.signal.aborted);
     else save.flags&=~8;
    }else if(work[24]>0)playerStartup.byte(0x76a173,1);
    else save.flags&=~0x10;
   },
  }));
  playerUpdate.bindTraversal({placement,moveChasers:(active,door)=>chasers.moveForTraversal(active,door),restoreCamera:(actor,heading)=>camera.restoreTraversal(actor,heading),
   crossingChallenge:(actor,over,clock)=>towerChallenge.crossingSignal(over,clock,actor),
   crossingChasers:{pause:()=>chasers.pauseForCrossing(),follow:(position,heading)=>chasers.followCrossing(position,heading),finish:over=>chasers.finishCrossing(over)},
   chaserDoor:(target,heading)=>chasers.enterDoor(target,heading),doorCutIn:{prepare:()=>linFlash.prepareDoorCutIn(),pending:()=>linFlash.doorCutInPending}});
  camera.bindTraversalTuning(params);
  commands.bindRectTraversal((selector,heading,variant,target)=>playerUpdate.offerRectTraversal(selector,heading,variant,target));
  commands.bindRectCrossing((heading,variant)=>playerUpdate.offerRectCrossing(heading,variant));
  commands.bindAlternateChargeLock(enabled=>playerUpdate.setAlternateChargeLock(enabled));
  commands.bindObjectPlacement({create:(object,model,motion)=>placement.createObject(actorPool,object,model,motion),release:actor=>actors.release(actor),
   createWcm:(record,model)=>placement.createWcm(actorPool,record,model,()=>!!(binding.game.flags[17]&0x20000)),
   takeWcmWork:actor=>actorPool.releaseInteractionCandidateWork(actor),
   motion:(actor,clip)=>{if(actors.owns(actor))requestNativeActorMotion(actor,clip);},
   pressureGate:(plate,gate,flag)=>bindNativePressureGate(plate,gate,flag,actors,(id,set)=>writeNativeScriptFlag(binding.game.flags,id,Number(set),globals),playEffect),
   sequence:(actor,clips)=>{
    if(!actors.owns(actor))throw Error('Native A6C90 stale object actor');
    sequenceNativeObjectMotion(actor,clips);
   }});
  let archivePickupPending=false;
  commands.bindArchivePlacement({collected:(opcode,id)=>binding.game.hasArchiveEntry(opcode,id),bind:(actor,opcode,id,effect)=>
   bindNativeArchiveObject(actor,opcode,id,{actors,globals:playerStartup,marker:position=>particleRuntime.start(effect,position,0),prompt:()=>gameUi.showPickupPrompt()},
    {
     begin:()=>{
      if(archivePickupPending||archiveReader.pending||skillReward.blocksDispatch)return false;
      playEffect(23);playerUpdate.setScriptActorCallbacks(3,true);gameUi.showInteractionPrompt(-1);
      archivePickupPending=true;
      return true;
     },
     ready:()=>gameUi.actionAnimationFinished()&&!commands.hasPendingCommand&&!skillReward.blocksDispatch,
     endPreparation:()=>{archivePickupPending=false;playerUpdate.setScriptActorCallbacks(3,false);},
     read:()=>archiveReader.start(opcode,id),
    })});
  commands.bindStoryPlacement((actor,entry,effect)=>bindNativeStoryObject(actor,entry,{
   actors,globals:playerStartup,marker:position=>particleRuntime.start(effect,position,0),prompt:()=>gameUi.showInteractionPrompt(1),
   currentCoordinates:()=>contexts.host.depth<8?contexts.coordinates:undefined,
   begin:()=>{playEffect(1);playerUpdate.setScriptActorCallbacks(3,true);gameUi.showInteractionPrompt(-1);},
   ready:()=>gameUi.actionAnimationFinished()&&!commands.hasPendingCommand,
   endPreparation:()=>playerUpdate.setScriptActorCallbacks(3,false),
   activate:entry=>contexts.callStoryObject(entry.depth,entry.offset,paused=>scriptPlayerControl(paused,true)),
   writeFlag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals),
  }));
  placedEnemies=new NativePlacedEnemies(playerCreation,{
   callbacksEnabled:()=>!!playerStartup.readByte(0x3173d0),
   placement,tables,characters,loadTuning:()=>bytes('data/_dat/enemy64.bnd'),surfaceGlobals:playerStartup,
   boss12Flag:(id,value)=>writeNativeScriptFlag(binding.game.flags,id,value,globals),
   boss2:{arenaOrigin:()=>publisher.activeMetadata?.bossArenaOrigin()??null,
    dialogueWork:()=>binding.game.work[9],
    flag:(id,value)=>writeNativeScriptFlag(binding.game.flags,id,value,globals),
    armourSurface:shots?actor=>shots.startBoss2ArmourSurface(actor):undefined},
   bigBang:{globals:playerStartup,motion:motionOwner,pose:()=>eventPose,params:combatParams,paramBase:combatParamBase,
    random:globals.random,enableRanges:()=>publishNativeShotRanges(playerStartup,kotodamaData,1),
    flag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals),cue:playEffect,
    landingDistortion:kind=>screenEffects.distortion.start([.5,.5],[32/960,32/544],2,kind==='defeat'?1:12,kind==='defeat'?90:8,18,235),
    armSurface:shots?{startArm:actor=>shots.startBigBangArmSurface(actor),clearArm:actor=>shots.clearBigBangArmSurface(actor)}:undefined,
    weakPointSurface:shots?actor=>shots.startBigBangWeakPointSurface(actor):undefined,
    retreatSurface:shots?actor=>shots.startBigBangRetreatSurface(actor):undefined,
    bombEnabled:()=>!!playerStartup.readByte(0x3173d0),
    restoreInteractionView:()=>{camera.restorePublishedHistory();chasers.resetTraversalHistory();},
    bombLoop:input?volume=>{
     const handle=sound.startEffect(572,1,{mix:()=>({volume:volume(),pan:0})});
     void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
     return handle;
    }:undefined,
    effect:(id,position,size)=>{
     const effect=characterResources.effects.get(id);
     if(!effect)throw Error('Native Big Bang effect resource unavailable: '+id);
     return particleRuntime.start(effect,position,0,size);
    }},
   beginControl:input?style=>playerUpdate.beginEnemyControl(style):undefined,
   scissorCharge:()=>playerUpdate.rechargeAlternateGauge(),
   projectileRandom:globals.random,
   contactProjectileSpread:Math.fround(combatParams.getInt32(combatParamBase+1296,true)/100), // 040D26 → 066211
   flyingWindupTicks:combatParams.getInt16(combatParamBase+1308,true), // 06955F
   flyingProjectileSpeeds:[1300,1304].map(offset=>Math.fround(combatParams.getInt32(combatParamBase+offset,true)/100)),
   flyingApproachSpeed:Math.fround(combatParams.getInt32(combatParamBase+1320,true)/100), // 0696DD
   prepareBallResidue:()=>aiming.prepareBallResidue(),
   grenadeEffects:{
    enemyDamage:combatParams.getInt32(combatParamBase+1288,true),
    sound:playPositionedEffect,
    explode:(position,heading)=>{
     const effect=characterResources.effects.get(NATIVE_ENEMY_GRENADE_EXPLOSION);
     if(!effect)throw Error('Native02FB2A grenade explosion resource unavailable');
     particleRuntime.start(effect,position,heading);
    },
   },
   enemyEffect:(id,position,heading)=>{
    const effect=characterResources.effects.get(id);
    if(!effect)throw Error('Native0297C0 enemy effect resource unavailable: '+id);
    return particleRuntime.start(effect,position,heading);
   },
   prepareDrops:shots?prepareDrops:undefined,
   projectileDrops:shots?{
    async prepare(ids){
     dropTable=await commands.prepareItems();
     for(const id of ids)await preparePickup(dropTable.recipe(id));
    },
    drop(actor,id){
     if(!dropTable||!pickups)throw Error('Native 038E90 projectile pickup owner unavailable');
     pickups.drop(dropTable.recipe(id),actor,1,globals.random);
    },
   }:undefined,
   impact:shots?(position,selection,damaging)=>shots.enemyImpact(position,selection,damaging):undefined,
   projectileImpact:shots?(position,selection,damaging,bias)=>shots.enemyProjectileImpact(position,selection,damaging,bias):undefined,
   rescueImpact:shots?position=>shots.rescueImpact(position):undefined,
   startScoutAlarm(position){
    if(!sound)throw Error('Native06A900 positional sound owner unavailable');
    const initial=mix(position()),handle=sound.startEffect(NATIVE_SCOUT_ALARM_CUE,initial.volume,{pan:initial.pan,mix:()=>mix(position())});
    void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
    return handle;
   },
   playRescueVoice(id,position){
    if(!sound)throw Error('Native042A90 sound owner unavailable');
    const initial=mix(position),handle=sound.startEffect(id,initial.volume,{pan:initial.pan,mix:()=>mix(position)});
    void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
    return handle;
   },
   shock:shots?{...nativeEnemyShockTiming(combatParams,combatParamBase),cue:playPositionedEffect,
    startJumpShockCue:position=>{
     const id=nativePlacedEnemyCue(combatParams,combatParamBase,NATIVE_JUMP_CHAIN_CUE,3);
     if(id>=0)return eventSound.play({id,position,...mix(position)});
    },
    floorSparks:(surface,delta,emit)=>publisher.advanceConductiveSparks(surface,delta,globals.random,emit),
    effect:(id,position,heading)=>{
     const effect=characterResources.effects.get(id);
     if(!effect)throw Error('Native 03CD50 shock effect unavailable: '+id);
     return particleRuntime.start(effect,[...position],heading);
    },
   }:undefined,
   weakShot:shots?{show:()=>gameUi.showWeakShot(),charge:()=>{binding.game.bytes[13]=Number(!(binding.game.work[22]&4));},spark:position=>shots.weakImpact(position)}:undefined,
   defeat:shots?{
    effect:(position,selection)=>shots.defeatImpact(position,selection),
    drop(actor,weak,kind){
     if(!dropTable||!skills)throw Error('Native 038B30 item or skill table unavailable');
     const groups=nativeEnemyDropGroups(actor.eventPlacement,kind);
     if(!groups)throw Error('Native 038B30 drop dispatcher received an excluded placement');
     const bonus=[15,16,17].reduce((sum,id)=>sum+skills.get(binding.game,id),0);
     const items=rollNativeEnemyDrops(dropTable,groups,weak,bonus,globals.random);
     for(const item of items)pickups.drop(item,actor,items.length,globals.random);
    },
    experience(amount,weak){
     const result=binding.game.awardEnemyExperience(amount,weak,binding.world.flags,level,skills);
     for(const id of result.trophies)recordTrophy(id);
     if(result.advanced){gameUi.showLevelUp();playEffect(35);playEffect(790);}
    },
    record(actor,kind){
     for(const id of binding.game.recordEnemyDefeat(kind,actor.i16(56),actor.bytes[58],actor.bytes[59],actor.flags))recordTrophy(id);
    },
   }:undefined,
   playAttackCue(id,kind,position){
    const resolved=nativePlacedEnemyCue(combatParams,combatParamBase,id,kind);
    if(resolved>=0){if(kind)playPositionedEffect(resolved,position);else playEffect(resolved);}
   },
   retainAttackCue:input?(id,kind,position)=>{
    const resolved=nativePlacedEnemyCue(combatParams,combatParamBase,id,kind);
    if(resolved<0)return undefined;
    const current=mix(position()),handle=sound.startEffect(resolved,current.volume,{pan:current.pan,mix:()=>mix(position())});
    void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
    return handle;
   }:undefined,
   loadAi:async()=>{
    const tables=await Promise.all(['Choice','Char','Action'].map(kind=>bytes('data/_dat/AIData'+kind+'Tbl64.bnd')));
    return {selection:new NativeAiSelection(...tables),random:globals.random,
     difficulty:()=>playerStartup.readByte(0x7eaac4),levelSetting:()=>playerStartup.readWord(0x7b936e),maximumHealth:itemGrantBindings.maximumHealth,
     scanDisabled:()=>!!(playerStartup.readDword(0x7ebba4)&0x800000)};
   },
   collision:()=>publisher.active?.collision??null,current:()=>!controller.signal.aborted
  });
  if(input)placement.bindRollingObjects({
   characters,bone(actor,index,clock){
    eventPose.evaluate(actor.model,clock);
    return eventPose.bonePoint(actor.model,index,[0,0,0]);
   },
   startRollingSound(position){
    const initial=mix(position()),handle=sound.startEffect(NATIVE_ROLLING_OBJECT.cues[1],initial.volume,{pan:initial.pan,mix:()=>mix(position())});
    let playing=handle.accepted;
    void handle.done.then(()=>{playing=false;},error=>{playing=false;if(!controller.signal.aborted)onProgress(error.message);});
    return {playing:()=>playing,stop:()=>handle.stop()};
   },
   enemyImpact:(actor,position,damage)=>placedEnemies.offerHeavyImpact(actor,position,damage),
  });
  commands.bindEnemyCondition((actor,record,secondary)=>placedEnemies.conditionPercent(actor,record,secondary));
  commands.bindEnemyScriptSection((actor,record,section)=>placedEnemies.selectScriptSection(actor,record,section));
  commands.bindEnemyScriptTarget((source,target)=>placedEnemies.assignScriptTarget(source,target));
  commands.bindEnemyCombatState((actor,record)=>placedEnemies.inScriptCombat(actor,record));
  commands.bindNpcDefeated(npcId=>placedEnemies.scriptNpcDefeated(npcId));
  commands.bindEnemyScriptShock((actor,record)=>placedEnemies.forceScriptShock(actor,record));
  commands.bindEnemySightDelay((actor,record)=>placedEnemies.armScriptSightDelay(actor,record));
  commands.bindDirectedEnemies(actors);
  commands.bindDetectPlacement((actor,radius,flag)=>bindNativeDetectObject(actor,radius,flag,{
   writeFlag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals),play:playEffect,
   observe:(decoy,minimumRadius)=>placedEnemies.observeDecoy(decoy,minimumRadius),
  }));
  commands.bindFlaggedPlacement((actor,flag)=>bindNativeFlaggedObject(actor,flag,{
   actors,globals:playerStartup,flagged:id=>!!(binding.game.flags[id>>>5]&(1<<(id&31))),
   writeFlag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals),play:playEffect,prompt:()=>gameUi.showInteractionPrompt(3),
  }));
  commands.bindRectConfirm((heading,prompt,blocked)=>nativeRectConfirm(players.player,heading,playerStartup,prompt,blocked,id=>gameUi.showInteractionPrompt(id)));
  enemyGenerators=new NativeEnemyGenerators(globals,globals.random,actors,binding.game.work,actor=>placedEnemies.discard(actor));
  commands.bindEnemyGenerators({owner:enemyGenerators,prepare:preparePlacedCharacter,
   retire:actor=>placedEnemies.retireReinforcement(actor)});
  const towerChallenge=new NativeTowerChallenge(actorPool,globals,playerStartup,binding.game.flags,()=>publisher.active?.collision??null,
   ()=>players.player,()=>{
    if(playerStartup.readByte(0x786608))throw Error('Native D3570 tower presentation pause owner unavailable');
    return false;
   },()=>{
    if(playerStartup.readDword(0x317950)||playerStartup.readDword(0x317954))throw Error('Native 05E950 tower player task owner unavailable');
    return false;
   },{mapId:()=>publisher.active?.id,bytes,pose:()=>eventPose},(actor,clock)=>playerUpdate.updateSideTraversal(actor,clock));
  commands.bindTowerChallenge({owner:towerChallenge,bigBang:resource=>placedEnemies.beginBigBangArena(resource),clock:()=>{
   const floatingDelta=playerStartup.readFloat(0x802ca0);
   return {integerDelta:playerStartup.readDword(0x802c9c),floatingDelta,normalizedDelta:Math.fround(floatingDelta/32)};
  }});
  towerChallenge.bindCrossingForm(playerForm);
  const releaseChallengeActor=actor=>{playerCreation.releaseAttachments(actor);actors.release(actor);};
  const challengeFloor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
  towerChallenge.bindTargetChallenge({
   globals:playerStartup,actors,random:globals.random,placement,
   async prepare(current){
    for(const id of [6,11])await playerCreation.prepareCharacter(id,current);
    for(const id of [42,44])if(!characterResources.motions.has(id))await characterResources.motion(id);
    for(const id of [43,258])await characterResources.ensureEventModel(id);
    for(const id of [29,31,150]){
     if(!characterResources.effects.has(id))await characterResources.effect(id);
     particleRuntime.prepare(characterResources.effects.get(id));
    }
    const tuning=await bytes('data/_dat/enemy64.bnd'),header=new DataView(tuning.buffer,tuning.byteOffset,tuning.byteLength);
    return header.getInt16(Number(header.getBigUint64(24,true))+6*232+4,true);
   },
   create(kind,position,heading){
    const actor=playerCreation.createResidentCharacter(kind?11:6);
    if(!actor)throw Error('Native 091BC0 target allocation failed');
    try{
     actorPool.bindMotion(actor,kind?44:42);
     placement.place(actor,position,0);placement.heading(actor,heading);
     return actor;
    }catch(error){releaseChallengeActor(actor);throw error;}
   },
   release:releaseChallengeActor,cue:playPositionedEffect,
   camera:(actor,point,initial)=>camera.focusTargetChallenge(actor,point,initial),
   effect(id,position,clock,actor,heading){
    const effect=characterResources.effects.get(id);
    if(!effect)throw Error('Native 091BC0 target effect unavailable');
    if(!actor)return particleRuntime.start(effect,position,heading);
    if(!eventPose)throw Error('Native 08E7E0 target effect pose owner unavailable');
    const model=actor.model,point=sample=>{
     eventPose.evaluate(model,sample);
     return eventPose.bonePoint(model,13,[0,0,0]);
    };
    const emitter=particleRuntime.start(effect,point(clock));
    return emitter?{stop:emitter.stop,update:sample=>emitter.move(point(sample))}:undefined;
   },
   arm:actor=>attachNativeTargetArms(actor,actorPool,a=>playerCreation.releaseAttachments(a)),
   disarm:actor=>playerCreation.releaseAttachments(actor),
   bone(actor,index,clock){
    if(!eventPose)throw Error('Native 0940B0 target bomb pose owner unavailable');
    eventPose.evaluate(actor.model,clock);return eventPose.bonePoint(actor.model,index,[0,0,0]);
   },
   surface:(actor,clock)=>applyNativeActorSurface(actor,actor,playerStartup,publisher.active?.collision??null,challengeFloor,clock.integerDelta),
  });
  const oldModePhase6=[],modeStages=[];
  if(!diagnostic){
   // Steam .data initializers for the BE790 HUD label selection.
   playerStartup.dword(0x301988,-1);
   playerStartup.dword(0x30198c,-1);
  }
  const dialoguePlayback=gameUi.eventDialoguePlayback();
  let geometryStage,speakerNames;
  async function loadUiAtlas(path,sepia=false){
   if(sepia)return uploadUiTexture(await bytes(path),{clampU:true,clampV:true,sepia:true});
   const response=await fetch(await client.assetUrl(path,'png'),{signal:controller.signal});
   if(!response.ok)throw Error('Native UI atlas unavailable: '+path);
   return uploadBitmap(await createImageBitmap(await response.blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'}),{clampU:true,clampV:true});
  }
  portraits=new NativePortraits(uiResources,playerStartup,globals,params,()=>bytes('data/_dat/bustupanm64.bnd'),loadUiAtlas);
  pictures=new NativeLinPictures(uiResources,3,deviceMode,assetExists,loadUiAtlas,globals);
  linCutIn=new NativeLinCutIn(uiResources,playerStartup,3,loadUiAtlas,playEffect);
  countdown=new NativeScriptCountdown(uiResources,playerStartup,()=>bytes(NATIVE_COUNTDOWN_LAYOUT),()=>loadUiAtlas(NATIVE_COUNTDOWN_ATLAS),playEffect);
  function setScriptModalControl(paused,restore=0){
   scriptPlayerControl(paused||!!(restore&0x8000000),false);
   binding.world.flags=((binding.world.flags&~0x8010)|(paused?0x8010:restore&0x8010))>>>0;
  }
  function pauseScriptDialogue(){
   playerStartup.byte(0x76709a,playerStartup.readByte(0x76709a)+1);
   const resume=weaponMenu.pauseOneShot();
   return ()=>{
    playerStartup.byte(0x76709a,Math.max(0,playerStartup.readByte(0x76709a)-1));
    resume();
   };
  }
  async function readSkipChoice(){
   const [strings]=await Promise.all([bytes(noticeFiles.strings),gameUi.prepareChoice()]);
   const text=new NativeLocalizedTextTable(strings);
   const [prompt,yes,no]=[267,268,269].map(id=>text.read(id,3)||text.read(id,0));
   if(!prompt||!yes||!no)throw Error('Native localized skip prompt unavailable');
   return [prompt,[yes,no]];
  }
  function openEventSkip(){
   let closed=false,opened=false,selected;
   const restoreEffect=screenEffects.active;
   const resumeSpeech=sound?.holdVoices(),resumeBgm=sound?.holdBgm(),resumeDialogue=pauseScriptDialogue();
   sound?.pauseExistingEffects();
   const indicator=()=>playerStartup.readByte(0x7670a4)||!(globals.gameFlags.flags&1)?4:3;
   if(playerStartup.readByte(0x76709c))uiResources.setGlobalVisible(indicator(),false);
   const ready=readSkipChoice().then(([prompt,options])=>{
    if(closed)return;
    gameUi.openEventSkipChoice(prompt,options,value=>{selected=value;});
    opened=true;
   });
   return {ready,advance(delta,input){
    gameUi.updateChoice(delta,input);
    return selected;
   },close(skipped){
    if(closed)return;
    closed=true;
    try{if(opened&&!skipped)gameUi.resetChoice();}
    finally{
     if(!skipped&&opened&&restoreEffect)screenEffects.transition(1,true);
     if(playerStartup.readByte(0x76709c))uiResources.setGlobalVisible(indicator(),true);
     resumeDialogue();resumeSpeech?.();resumeBgm?.();sound?.pauseExistingEffects(false);
    }
   }};
  }
  shop=new NativeShop(uiResources,{
   enter(){
    const original=binding.world.flags&0x8008010;
    const held=lockScriptPresentation(),resume=pauseScriptDialogue();
    gameUi.showWorldCameraHud(false);
    return ()=>{
     resume();held(true);
     gameUi.showWorldCameraHud(!(original&0x10));
    };
   },cue:playEffect,
   music(){
    const previous=sound.currentBgm();
    const volume=playerStartup.readByte(0x760752)===previous?playerStartup.readWord(0x76075a):100;
    const report=error=>{if(!controller.signal.aborted)onProgress(error.message);};
    void sound.playBgm(43,100,0,()=>shop.running).catch(report);
    return ()=>{
     if(controller.signal.aborted)return;
     if(previous>=0)void sound.playBgm(previous,volume,0).catch(report);
     else void sound.stopBgm().catch(report);
    };
   },
   device:deviceMode,language:3,buttonUv:index=>{
    const uv=new DataView(gameUi.buttonUv.buffer,gameUi.buttonUv.byteOffset,gameUi.buttonUv.length);
    return [uv.getInt16(4*index,true),uv.getInt16(4*index+2,true)];
   },medals:()=>binding.game.medalBalance,soldOut:()=>binding.game.shopStock(kotodamaData),flash:flashTable,
   purchase:{
    game:binding.game,params,kotodama:kotodamaData,readStrings:()=>bytes(noticeFiles.strings),trophy:recordTrophy,
    prepareChoice:()=>gameUi.prepareChoice(),openChoice:(prompt,options,result,capture)=>gameUi.openShopChoice(prompt,options,result,capture),
    updateChoice:(delta,input)=>gameUi.updateChoice(delta,input),cancelChoice:()=>gameUi.resetChoice(),
   },
   fade:binding.fade,palette:readFadePalette(params),
  });
  const actorUseBindings={
   pool:actorPool,placement,player:playerUpdate,
   face:(actor,heading)=>placedEnemies.faceInteractiveActor(actor,heading),cue:playEffect,
  };
  commands.bindShopActorUse((actor,id)=>bindNativeShopActorUse(actor,id,{...actorUseBindings,start:shopId=>shop.start(shopId,true)}));
  commands.bindActorDialogue((actor,entry)=>bindNativeActorDialogue(actor,entry,actorUseBindings));
  function lockScriptPresentation(){
    const mask=0x8008010,original=binding.world.flags&mask;
    const controllerState=[0x3173d0,0x2e27f0].map(at=>playerStartup.readByte(at));
    if(players.player)playerUpdate.setScriptControl(true,false);
    binding.world.flags=(binding.world.flags|0x8010)>>>0;
    playerStartup.byte(0x3173d0,0);playerStartup.byte(0x2e27f0,0);
    return cancelled=>{
     if(players.player&&!(cancelled&&original&0x8000000))playerUpdate.setScriptControl(false,false);
     binding.world.flags=((binding.world.flags&~mask)|(cancelled?original:0))>>>0;
     playerStartup.byte(0x3173d0,cancelled?controllerState[0]:1);
     playerStartup.byte(0x2e27f0,cancelled?controllerState[1]:1);
    };
  }
  if(takePasswordInput){
   password=new NativePasswordPanel(uiResources,3,{
    read:bytes,texture:loadUiAtlas,current:machine=>contexts.execution?.machine===machine,
    lock:lockScriptPresentation,hud:visible=>gameUi.showWorldCameraHud(visible),
    capture:active=>gameInput.capturePassword(active),keypad:()=>gameInput.device!=='keyboard',
    input:()=>takePasswordInput(gameInput.takePasswordKeys()),cue:playEffect,
    freeze(){
     const at=0x802be8,bit=playerStartup.readWord(at)&1;
     playerStartup.word(at,playerStartup.readWord(at)|1);
     return ()=>playerStartup.word(at,(playerStartup.readWord(at)&~1)|bit);
    },
    stopOneShot(){if((globals.scriptFlags&0x60000)===0x20000)dialogue.clearOneShots();},
   });
   commands.bindPasswordPanel(password);
  }
  linFlash.bindPuzzle({
   focus:actor=>camera.focusPuzzleObject(actor),
   resetView:()=>{if(players.player)camera.initialize(players.player.model.heading);},
   owns:actor=>actors.owns(actor),release:actor=>actors.release(actor),
   hud:visible=>gameUi.showWorldCameraHud(visible),pauseDialogue:pauseScriptDialogue,lock:lockScriptPresentation
  });
  linFlash.bindProfiles({
   dialogue:()=>dialogue,device:deviceMode,fade:binding.fade,palette:readFadePalette(params),
   stopVoice:()=>modeCall(0xbdc80),playCue:playEffect,
   openScript(ids,parent,returned){
    if(!installedMode?.session)throw Error('Native ADFE0 profile needs the active Steam EV LIN owner');
    installedMode.session.openProfile(ids,parent,returned);
   },
  });
  gameUi.bindChoice({
   lock:lockScriptPresentation,hud:visible=>gameUi.showWorldCameraHud(visible),interruptCamera:()=>worldCamera.requestEnd(),
   captureReady:()=>screenEffects.transition(1,false),sound:playEffect,
  });
  if(input)saveSlots=new NativeSaveSlots(uiResources,binding.game,3,{
   store:indexedNativeSaveStore(globalThis.indexedDB,`${datasetId}/${fingerprint}`),readStrings:()=>bytes(noticeFiles.strings),texture:loadUiAtlas,
   fields:()=>({chapter:binding.aux.modeByte,difficulty:playerStartup.readByte(0x7eaac4),storyVariant:binding.aux.auxiliaryByte,
    playedHours:playerStartup.readDword(0x7b92b8),playedTicks:playerStartup.readDword(0x7b92bc),loadCount:playerStartup.readDword(0x7b92c0),
    isSpecial:!!(playerStartup.readDword(0x7b98f4)&0x10000000)}),
   pause(){
    const before=playerStartup.readWord(0x802be8)&0x20;
    playerStartup.word(0x802be8,playerStartup.readWord(0x802be8)|0x20);
    return ()=>playerStartup.word(0x802be8,(playerStartup.readWord(0x802be8)&~0x20)|before);
   },
   visible(active){binding.world.flags=((binding.world.flags&~0x80000)|(active?0x80000:0))>>>0;},cue:playEffect,
  });
  function beginSlotSave(mapAlreadyHidden){
   if(!saveSlots)throw Error('Native 098480 save slot owner unavailable');
   if(players.player)savePositions.capture();
   playerStartup.byte(0x7b931c,1);playerStartup.byte(0x7eaac6,1);
   saveSlots.open(mapAlreadyHidden);
  }
  if(saveSlots)placement.bindSavePoints({
   offer:(actor,activate)=>playerUpdate.offerActorUse(actor,activate,true),
   release:actor=>playerUpdate.releaseActorUse(actor),
   prompt:()=>gameUi.showInteractionPrompt(9),promptFinished:()=>gameUi.actionAnimationFinished(),
   begin(){playEffect(NATIVE_SAVE_POINT.cue);gameUi.closeSavePointPrompt();beginSlotSave(false);},
   effect(id,position){
    const recipe=characterResources.effects.get(id);
    if(!recipe)throw Error('Native 046060 save point effect is not prepared');
    return particleRuntime.start(recipe,position);
   },
  });
  linFlash.bindSave({
   async prepare(){
    const [source]=await Promise.all([bytes(noticeFiles.strings),gameUi.prepareChoice()]);
    return readNativeSavePrompt(source,3);
   },
   open:({prompt,options},result)=>gameUi.openSystemChoice(prompt,options,result),
   cancel:()=>gameUi.resetChoice(),lock:lockScriptPresentation,fade:binding.fade,palette:savePalette,
   save:beginSlotSave,chapterHud:visible=>gameUi.showWorldCameraHud(visible),
  });
  const hiddenKids=new NativeHiddenKids({
   pool:actorPool,ui:uiResources,globals:playerStartup,effects:particleRuntime,pose:()=>eventPose,random:globals.random,
   targeted:(origin,bones)=>aiming.intersectsAlternateArea(origin,bones),pauseDialogue:()=>weaponMenu.pauseOneShot(),
   play:playEffect,playAt:playPositionedEffect,trophy:recordTrophy,
   flagged:id=>!!(binding.game.flags[id>>>5]&(1<<(id&31))),setFlag:id=>writeNativeScriptFlag(binding.game.flags,id,1,globals),
  });
  commands.bindHiddenKids(hiddenKids);
  commands.bindPuzzleClear((actor,mode)=>linFlash.beginPuzzleClear(actor,mode));
  let previousSkillControl=0;
  skillReward=new NativeSkillReward(uiResources,binding.game,3,{
   skills:()=>skills,prepareSkills,texture:loadUiAtlas,cue:playEffect,trophy:recordTrophy,pauseDialogue:pauseScriptDialogue,
   control(paused,cancelled){
    if(paused)previousSkillControl=binding.world.flags&0x8008010;
    setScriptModalControl(paused,cancelled?previousSkillControl:0);
   }
  });
  let previousArchivePhase;
  archiveReader=new NativeArchiveReader(uiResources,binding.game,3,{
   read:path=>bytes(path),texture:loadUiAtlas,packedTexture:source=>uploadUiTexture(source,{clampU:true,clampV:true}),cue:playEffect,
   fade:binding.fade,palette:readFadePalette(params),device:deviceMode,
   acquire:(opcode,id)=>binding.game.acquireReadableArchive(opcode,id,globals),
   selectionPhase:phase=>{
    if(phase===2){previousArchivePhase=playerStartup.readByte(0x76a41d);playerStartup.byte(0x76a41d,phase);}
    else if(phase===5){playerStartup.byte(0x76a41d,phase);previousArchivePhase=undefined;}
    else if(previousArchivePhase!==undefined){playerStartup.byte(0x76a41d,previousArchivePhase);previousArchivePhase=undefined;}
   },
   closeEntry:opcode=>{
    if(opcode===0x7048)recordTrophy(0x19);
    if(opcode===0x7047)for(const id of binding.game.killListRewards())recordTrophy(id);
    if(opcode===0x7046&&Array.from({length:69},(_,id)=>binding.game.hasArchiveEntry(opcode,id)).every(Boolean))recordTrophy(0x20);
    if(opcode===0x7049&&Array.from({length:10},(_,id)=>binding.game.hasArchiveEntry(opcode,id)).every(Boolean))recordTrophy(0x1c);
   },
   enter:()=>{
    setScriptModalControl(true);
    gameUi.showWorldCameraHud(false);
    const resume=pauseScriptDialogue();
    return ()=>{
     resume();gameUi.showWorldCameraHud(true);setScriptModalControl(false);
    };
   }
  });
  let playDialoguePumped=false;
  const advanceScriptUi=delta=>{
   playDialoguePumped=false;
   if(dialogueLog?.active){playDialoguePumped=dialogueLog.advance(delta,takeArchiveInput());return;}
   if((binding.modeState.submode===0||binding.modeState.submode===2||binding.modeState.submode===3)&&!shop.running){
    if(gameUi.choiceStatus)playDialoguePumped=gameUi.updateChoice(delta,takeDialogueInput?.()??{});
    else if(dialogue.revealing||dialogue.waiting)
     playDialoguePumped=dialogue.updateScript(delta,takeDialogueInput?.()??{},false).hold;
   }
   advanceNativeScriptShake(playerStartup,delta,globals.random);portraits.advance(delta);linFlash.advance();pictures.advance(delta);
   linCutIn.advance();countdown.advanceTasks();skillReward.advance();
   archiveReader.advance(takeArchiveInput??(()=>({confirm:false,cancel:false,direction:0})),delta);
  };
  const scriptUiPending=()=>dialogueLog?.active||shop.running||playDialoguePumped||portraits.pending||linFlash.blocksDispatch||linCutIn.blocksDispatch||countdown.blocksDispatch||skillReward.blocksDispatch||archiveReader.blocksDispatch||password?.blocksDispatch;
  const advanceEventUi=()=>{
   advanceNativeMovieStop(playerStartup);
   dialoguePlayback.advanceUiPlayback();
   archiveReader.advanceEventUi();
   const eventFlash=!!playerStartup.readByte(0x2fcf68);
   if(eventFlash)linCutIn.advanceEventUi();
   linFlash.advanceModalEventUi(eventFlash);
  };
  let oneShotLayout,oneShotGroups,oneShotTexture,submitOneShot;
  let oneShotMedia,oneShotFailure,oneShotPresentations=0;
  function oneShotGeometry(){
   const entry=dialogue.currentOneShot;
   if(!entry||globals.scriptFlags&0x40000||playerStartup.readDword(0x7ebba4)&0x8000)return null;
   const row=oneShotLayout.row(entry.speakerId,entry.lineCount);
   return {row,entry,slide:Math.trunc(entry.slide/16),opacity:Math.trunc(entry.opacity/32)/128};
  }
  function oneShotWork(){
   const layout=oneShotGeometry();
   if(!layout)return [];
   const {row,slide,opacity}=layout,{x,y,u,v,width:w,height:h}=row,t=oneShotTexture;
   const top=y+slide;
   if(u+w>t.width||v+h>t.height)throw Error('Native ONESHOT portrait UV outside atlas');
   return [{texture:t,bucket:4105,order:11,positions:[x,top,x+w,top,x,top+h,x+w,top+h],
    uvs:[u/t.width,v/t.height,(u+w)/t.width,v/t.height,u/t.width,(v+h)/t.height,(u+w)/t.width,(v+h)/t.height],color:[1,1,1,opacity]}];
  }
  function oneShotText(){
   const layout=oneShotGeometry();
   if(!layout)return [];
   const {row,entry,slide,opacity}=layout;
   return [{sourceText:entry.sourceText,x:row.textX,y:row.textY+slide,bucket:4105,baseRule:row.baseRule,opacity,lineSpacing:row.lineSpacing}];
  }
  const dialogueSpeakerStyle=nativeDialogueSpeakerStyle(params);
  const dialogueHistory=new NativeDialogueHistory(binding.memory,id=>!dialogueSpeakerStyle(id).speakerAlternate);
  if(takeArchiveInput)dialogueLog=new NativeDialogueLog(uiResources,dialogueHistory,flashTable,{
   read:path=>path===NATIVE_DIALOGUE_FILES.names&&speakerNames?Promise.resolve(speakerNames):bytes(path),
   device:deviceMode,chapter:()=>binding.game.nativeBoot.modeByte,buttonUv:()=>gameUi.buttonUv,
   fade:binding.fade,palette:readFadePalette(params),cue:playEffect,
   voice:(entry,signal)=>sound.voice(entry,{signal}),stopVoices:()=>modeCall(0xbdc80),
   skipCloseFade:()=>!!(playerStartup.readWord(0x802be8)&0x80),
   enter(){
    const previous=binding.world.flags&0x8008010,resume=pauseScriptDialogue();
    setScriptModalControl(true);playerStartup.byte(0x76a41c,1);
    return ()=>{resume();setScriptModalControl(false,previous);playerStartup.byte(0x76a41c,0);};
   },
   hideDialogue(){
    const ids=[...uiResources.protectedHandles,playerStartup.readDword(0x76a020)];
    for(let slot=0;slot<5;slot++)ids.push(playerStartup.readDword(0x76a0bc+16*slot));
    const records=[...new Set(ids)].map(id=>uiResources.records[id]).filter(record=>record?.bytes[3]);
    for(const record of records)record.visible(false);
    return ()=>{for(const record of records)if(uiResources.records[record.id]===record)record.visible(true);};
   },
   setVisible(visible){playerStartup.byte(0x76a193,Number(visible));if(visible)playerStartup.byte(0x76a41c,0);},
  });
  const dialogueOrigin=host=>({...dialogueSpeakerStyle(host.speakerId),...linFlash.resultTalkTextOrigin()});
  const preparePresentation=async()=>{
   await gameUi.prepareChoice();
   let fontOwner;
   try{
    speakerNames??=await bytes(NATIVE_DIALOGUE_FILES.names);
    fontOwner=await NativeDialoguePresentation.loadResourceFonts(uiResources,{read:bytes,prepareAtlas:loadUiAtlas,extraRules:input?[11,12,29,60,61]:[60,61],extraFonts:input?[2]:[]});
   }catch(error){gameUi.releaseChoice();throw error;}
   const prepare=NativeDialoguePresentation.bindResourceSubmission(renderer,{
    width:960,height:544,collectGeometry:consume=>{
     const showSkill=!(playerStartup.readDword(0x7ebba4)&0x8000)&&!(binding.world.flags&0x40000);
     if(showSkill)skillReward.advanceEventUi();
     dialoguePlayback.stageUiGeometry(work=>consume(work.concat(pictures.work(),portraits.work(),portraits.eventFlashWork(),
      playerStartup.readByte(0x2fcf68)?linCutIn.eventWork():[],linFlash.modalEventWork(!!playerStartup.readByte(0x2fcf68)),linFlash.profileWork(),showSkill?skillReward.eventWork():[],archiveReader.eventWork(),oneShotWork(),portraits.colorFlash(),countdown.work(binding.game.work[13]))));
    },
    origin:dialogueOrigin,
    additionalText:()=>dialogueLog?.active?dialogueLog.text():gameUi.choiceText(fontOwner.fontRules).concat(oneShotText(),archiveReader.text(),linFlash.resultBonusText(flashTable)),resolveTexture:id=>id,...fontOwner,stageDraw,
    inspectPreparedWork:diagnostic?(clock,{geometry,glyphBatches,prepared})=>{
     const glyphs=glyphBatches.flat();
     const realWork=[...geometry,...glyphs].filter(({texture})=>texture!==null);
     if(realWork.some(({texture})=>uiResources.textures.get(texture.slot)!==texture||texture.references!==1))throw Error('UI work lost its resource lease');
     const quad=geometry[0];
     if(!quad?.texture||geometry.length!==1||glyphs.length!==1||prepared!==2||renderer.drawCount!==0||gl.getError()!==gl.NO_ERROR)throw Error('Unexpected resource-backed UI work');
     geometryStage={...clock,quads:geometry.length,glyphs:glyphs.length,prepared,slot:quad.texture.slot,bucket:quad.bucket,
      order:quad.order,glyphSlot:glyphs[0].texture.slot,glyphBucket:glyphs[0].bucket,submissionOwnerBound:true,gpuDraws:renderer.drawCount};
    }
   :undefined});
   return {prepare,dispose(){try{gameUi.releaseChoice();}finally{fontOwner.dispose();}}};
  };
  const autoDialogueEnabled=()=>!!(playerStartup.readDword(0x7b9360)&1);
  const autoDialogueAllowed=()=>!playerStartup.readByte(0x7670a4)&&!(globals.scriptFlags&0x10000);
  const dialogue=new DialogueHost({
   nativeGlobals:globals,windowState:binding.dialogueWindow,scriptText:binding.scanMetadata,
   history:dialogueHistory,
   onHistory:()=>!(binding.world.flags&0x20000000)&&!playerStartup.readByte(0x76a195)&&(dialogueLog?.open()??false),
   scriptIndicator:{show:(page,right,bottom)=>gameUi.showScriptDialogueIcon(page,right,bottom),hide:()=>gameUi.hideScriptDialogueIcon()},
   windowReady:dialoguePlayback.windowReady,
   suppressNormalWindow:dialoguePlayback.suppressNormalWindow,
   resultWindow:{open:ready=>linFlash.openResultTalk(ready),close:()=>linFlash.closeResultTalk()},
   hideManualPrompt:()=>uiResources.transitionDialogueIndicator(false),
   onWindow:open=>{
    dialoguePlayback.onWindow(open);
    if(autoDialogueAllowed()&&autoDialogueEnabled()&&(!open||!(playerStartup.readDword(0x7ebba4)&0x40000000)))
     uiResources.transitionDialogueIndicator(open,true);
   },
   onWait:()=>{
    playerStartup.byte(0x760756,0);
    if(!playerStartup.readByte(0x76a194)&&(playerStartup.readByte(0x7670a4)||!(playerStartup.readDword(0x7b9360)&1)||!playerStartup.readByte(0x76709c)))
     uiResources.transitionDialogueIndicator(true);
   },
   onAdvance:wasActive=>{
    if(!dialogue.scriptOnly&&(!wasActive||!autoDialogueAllowed()||!autoDialogueEnabled())&&uiResources.get(uiResources.protectedHandles[4]).bytes[3])
     uiResources.transitionDialogueIndicator(false);
    modeCall(0xbdc80);
    if(sound)playEffect(NATIVE_DIALOGUE_ADVANCE_CUE);
   },
   autoAdvance:{enabled:autoDialogueEnabled,allowed:autoDialogueAllowed,voiceBusy:()=>sound?.voiceBusy()??false,
    toggle:()=>{
     const enabled=!autoDialogueEnabled();
     playerStartup.dword(0x7b9360,playerStartup.readDword(0x7b9360)^1);
     uiResources.transitionDialogueIndicator(enabled,true);
     uiResources.transitionDialogueIndicator(!enabled);
     if(sound)playEffect(NATIVE_DIALOGUE_AUTO_CUE);
    }},
   oneShotTicks:decodeDialogueTiming(params),
   oneShotReady:()=>{
    if(!oneShotLayout||!sound)throw Error('Native B2C30 ONESHOT presentation/audio owner unavailable');
    if(!(binding.world.flags&0x10000000))return true;
    const c=actors.interactionCandidate();
    return !!players.player&&c.kind==='live'&&!!c.actor.work[162];
   },
   oneShotPaused:()=>!!(globals.scriptFlags&0x40000),
   oneShotRandom:group=>oneShotGroups.select(group,binding.scanMetadata.settingsByte,globals.random.inclusive),
   oneShotLayout:(speaker,lines)=>oneShotLayout.row(speaker,lines),
   onOneShotCount(count){
    globals.scriptFlags=((globals.scriptFlags&~0x20000)|(count?0x20000:0))>>>0;
    playerStartup.dword(0x7b975c,count);
   },
   onOneShotVoice(entry){
    const media=oneShotMedia??=new AbortController(),signal=AbortSignal.any([media.signal,controller.signal]);
    void sound.voice({...entry.voice,volume:100},{signal,oneShot:true,onPlaying:()=>dialogue.completeOneShotVoice(entry.serial,'playing')}).then(
     ()=>dialogue.completeOneShotVoice(entry.serial,'ended'),
     error=>{if(!signal.aborted){oneShotFailure=error;dialogue.completeOneShotVoice(entry.serial,'failed');onProgress(error.message);}}
    );
   },
   onOneShotSound(entry){
    const media=oneShotMedia??=new AbortController(),signal=AbortSignal.any([media.signal,controller.signal]);
    void sound.effect(entry.sound.id,100,{signal,oneShot:true}).catch(error=>{if(!signal.aborted){oneShotFailure=error;onProgress(error.message);}});
   },
   onOneShotRelease(entry){if(entry.started){oneShotMedia?.abort();oneShotMedia=undefined;}},
   onSpeaker(next,previous){
    if(!speakerNames)throw Error('Native E33F0 speaker UV table unavailable');
    gameUi.changeDialogueSpeaker(speakerNames,next,previous);
   }
  });
  const soundTable=await bytes('data/_dat/sound64.bnd');
  const cleanup=new NativeModeCleanup(binding.memory,soundTable,contexts,uiResources,actorPool,particles,()=>false);
  cleanup.finishEventScripts=(clearLin,current)=>finishNativeEventScripts(contexts,binding.game,dialogueHistory,{
   clearLin,current,hideWindow:alternate=>uiResources.setGlobalVisible(alternate?2:0,false),stopEffects:()=>sound?.stopEffects(),
  });
  const listener=()=>[0x802cc4,0x802cc8,0x802ccc].map(readFloat);
  const mix=point=>nativeEventSoundMix(point,listener(),[0x802cf4,0x802cf8,0x802cfc].map(readFloat),
   Math.fround(combatParams.getInt32(combatParamBase+1268,true)/100));
  const eventSound=input?{
   table:new NativeEventSoundTable(soundTable),position:listener,mix,
   play(request){
    const handle=sound.startEffect(request.id,request.volume,{pan:request.pan,mix:request.position?()=>mix(request.position):undefined});
    void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
    return handle;
   }
  }:undefined;
  cleanup.releaseSongGauge=()=>linFlash.releaseSongGauge();
  cleanup.releaseMapSounds=()=>publisher.stopMapSounds();
  cleanup.clearScriptUi=()=>{dialogueLog?.clear();shop.clear();linFlash.clear();linCutIn.clear();skillReward.clear();archiveReader.clear();portraits.clear();pictures.clear();countdown.clear();enemyGenerators.clear();password?.clear();gameUi.releaseHelp();gameUi.resetChoice();playDialoguePumped=false;dialogue.reset();pickupNotice?.clear();};
  cleanup.platform=playerStartup;cleanup.initializeSoundMetadata();
  if(input){
   sound=createGameSound(client,controller,message=>onProgress(message),volume=>new NativeBgmVolume(volume),id=>eventSound.table.priority(id),{
    effectSheet:id=>eventSound.table.effectSheet(id),voiceSheet:voice=>eventSound.table.voiceSheet(voice),active:sheet=>cleanup.hasSoundSheet(sheet),
   },NATIVE_STEAM_VOICE_LANGUAGE);
   cleanup.releaseSoundSheet=sound.releaseSheet;
   cleanup.playTransitionCue=playEffect;
   await shots.prepare();
   if(!characterResources.effects.has(NATIVE_PLAYER_HIT_EFFECT))await characterResources.effect(NATIVE_PLAYER_HIT_EFFECT);
   particleRuntime.prepare(playerHitEffect());
   const [layout,portraits,groups]=await Promise.all([loadOneShotLayout(),bytes('data/_scr/cicon_uv.bnu'),bytes(NATIVE_DIALOGUE_FILES.oneShotGroups)]);
   oneShotLayout=new NativeOneShotLayout(layout,portraits,params);
   oneShotGroups=new NativeOneShotGroups(groups);
   const path='data/_cg/cicon_uv.btx',slot=await uiResources.loadResolvedTexture(path,()=>loadUiAtlas(path),true);
   oneShotTexture=uiResources.textures.get(slot);
   const fontOwner=await NativeDialoguePresentation.loadResourceFonts(uiResources,{read:bytes,prepareAtlas:loadUiAtlas,extraRules:[11,12,17,29,31,34,35,36,37,38,39,55,60,61],extraFonts:[2]});
   speakerNames=await bytes(NATIVE_DIALOGUE_FILES.names);
   const preparePlayUi=NativeDialoguePresentation.bindResourceSubmission(renderer,{
    origin:dialogueOrigin,
    width:960,height:544,collectGeometry:(consume,sample)=>consume(sample.continueScreen||sample.shopScreen||sample.saveScreen?sample.geometry:sample.geometry.concat(pictures.work(),sample.portraitWork,linFlash.profileWork(),oneShotWork(),sample.notice?.geometry??[],portraits.colorFlash(),countdown.work(binding.game.work[13]),playerUpdate.doorTransitionWork(),password?.work()??[])),
    additionalText:sample=>dialogueLog?.active?dialogueLog.text():sample.saveScreen?saveSlots.text():sample.shopScreen?shop.text().concat(gameUi.choiceText(fontOwner.fontRules)):sample.continueScreen?continueMenu.text:oneShotText().concat(gameUi.choiceText(fontOwner.fontRules),archiveReader.text(),linFlash.resultBonusText(flashTable),sample.notice?[sample.notice.text]:[]),resolveTexture:id=>id,...fontOwner,stageDraw
   });
   submitOneShot=sample=>{
    const visible=!playerStartup.readWord(0x767098)&&!playerStartup.readByte(0x76a193)&&
     !playerStartup.readByte(0x76709a)&&!playerStartup.readByte(0x76709c);
    const notice=visible&&pickupNotice?.active?pickupNotice.sample(fontOwner.fonts,fontOwner.fontRules,pickupNoticeTexture):null;
    return preparePlayUi({...sample,notice},sample.glyphs?dialogue:null);
   };
  }
  function scriptPlayerControl(paused,changeHud){playerUpdate.setScriptControl(paused);if(changeHud)gameUi.showWorldCameraHud(!paused);}
  const gameplay=new GameplayHost({
   scriptControl:scriptPlayerControl,
   voice:sound?.voice,
   nativeVoice:{memory:binding.memory,busy:()=>sound?.voiceBusy()??false},
   timer:{get enabled(){return playerStartup.readByte(0x76a173)===1;},set enabled(value){playerStartup.byte(0x76a173,Number(value));}},
   effects:sound?{play:playEffect,stop:sound.stopEffects}:undefined,
   nativeBgm:{memory:binding.memory,playing:()=>sound?.playing()||cleanup.bgmPlaying(),currentCue:sound?.currentBgm,
    playerAllows:()=>((binding.game.nativeBoot.playerModelId-1)&65535)<=2&&playerStartup.readWord(0x317d90)!==5,
    stop:rate=>{if(sound?.playing())void sound.stopBgm(rate);else cleanup.stopBgm(rate);},start:sound?.playBgm,
    volume:(volume,rate)=>sound?.changeBgmVolume(volume,rate)}});
  const advanceScriptTimers=(delta,machine)=>{countdown.advance(delta,machine);gameplay.update(delta,machine);};
  function modeCall(address,...args){
   if(address===0xbd1b0&&sound){sound.stopPriorityEffects();return;}
   if(address===0xbdc80){sound?.stopVoices();gameplay.clearVoiceWait();return;}
   if(address===0xbcf40){
    if(sound)void sound.stopBgm(args[0]);
    else cleanup.stopBgm(args[0]);
    return;
   }
   if(address===0x12a200){
    if(!args[1]){screenEffects.transition(args[0],false);return;}
    const preparing=screenEffects.ensurePrepared();
    if(preparing)return preparing.then(()=>screenEffects.transition(args[0],true));
    screenEffects.transition(args[0],true);
    return;
   }
   if(address===0x1054c0){publisher.clearForGroup();return;}
   if(address===0xb64d0){
    mapCache.clearForGroup();mapResources.clearForGroup();characterResources.clearForGroup();
    return;
   }
   // 003170 replaces native heap-29 render scratch. Long-lived browser UI
   // leases stay resident while the transient command buffers are cleared.
   if(address===0x3170){uiResources.resetTransientWork();return;}
   if(address===0x2820){
    const loading=uiResources.get(uiResources.overlayHandle);
    loading.seekLabel('fl_in');loading.visible(true);
    binding.world.flags=(binding.world.flags|0x200000)>>>0;
    playerStartup.dword(0x313be8,-1);
    return;
   }
   if(address===0xb67a0){characterResources.checkEventExit(effect=>particleRuntime.uses(effect),effect=>particleRuntime.retire(effect));return;}
   if(address===0xf2470){gameUi.startAcceptedEventChoiceOutro();return;}
   if(address===0xf2410){gameUi.advanceAcceptedEventChoiceOutro(args[0]);return;}
   if(address===0xf24a0){gameUi.resetChoiceForEventExit();return;}
   if(address===0xe31d0){uiResources.transitionDialogueIndicator(!!args[0],true);return;}
   if(address===0xb4f60){mapCache.pauseForMode(args[0]);return;}
   if(address===0x25d0){startFadeFromColor(binding.fade,args[0],args[1],readFadePalette(params));return;}
   if(address===0x2630){startFadeToColor(binding.fade,args[0],args[1],readFadePalette(params));return;}
   if(address===0xa3130){
    modeStages.push({stage:'A3130-before',depth:host.depth,events:host.depth<8?contexts.events.filter(e=>e.resource).map(e=>e.id):[]});
    return Promise.resolve(cleanup.call(address,...args)).then(()=>{modeStages.push({stage:'A3130-after',depth:host.depth,oldPhase:session.phase});});
   }
   return cleanup.call(address,...args);
  }
  const teardownLin=()=>{
   const machine=contexts.execution?.machine,pending=machine?.pending;
   const command=pending?.kind==='teardown'?decodeLinInstructionAt(machine.file,pending.offset):null;
   if(command&&isNativeChapterJudgment(command)){
    if(binding.modeState.mode!==1||binding.modeState.submode!==0||modeQueue.pending)throw Error('Native 09FAB4 chapter judgment mode unavailable');
    return Promise.resolve(modeCall(0xa3130)).then(()=>{
     controller.signal.throwIfAborted();
     modeQueue.request(1,3,0x86);
    });
   }
   if(!command||!isNativeScriptCheckpointRestart(command))
    return modeCall(0xa3130);
   if(binding.modeState.mode!==1||binding.modeState.submode!==0||!hasCheckpoint()||mapTransition.isWaiting)
    throw Error('Native 09F570/41 ordinary checkpoint owner unavailable');
   return modeQueue.restartScriptCheckpoint(()=>modeCall(0xa3130));
  };
  const executeChapterReset=c=>binding.game.executeChapterReset(c,playerStartup.readByte(0x7eaac4),()=>linFlash.beginChapterResetSave());
  const executeGameplay=(c,m)=>executeNativeMovieStop(c,playerStartup)??executeNativeLinTeardown(c,portraits,pictures)??gameOver.executeScript(c)??linFlash.execute(c,m)??linCutIn.execute(c)??skillReward.execute(c)??portraits.execute(c)??pictures.execute(c)??mapHost.execute(c,m)??publisher.executeFog(c)??publisher.executeLighting(c)??publisher.executeBackground(c)??commands.execute(c,m)??eventMode.execute(c,m)??camera.executeSetting(c)??
   archiveReader.execute(c)??executeChapterReset(c)??binding.game.executeScriptSave(c,binding.world.flags,playerStartup.readDword(0x7ebba4),m,globals,recordTrophy)??dialogue.executeOneShot(c,m)??countdown.execute(c,m)??gameplay.execute(c,m)??executeNativeScriptShake(c,playerStartup)??screenEffects.execute(c)??fadeHost.execute(c,m);
  const executePlayCommand=(c,m)=>{
    if(isNativeChapterJudgment(c))return {yield:true,teardown:true};
    if(c.opcode===0x7030&&c.operands[0]===0&&c.operands[1]===0x31){
     if(binding.modeState.mode!==1||binding.modeState.submode!==0||!gameInput||!submitOneShot||!sound)
      throw Error('Native 09FC2F tentacle mode owner unavailable');
     return requestNativeTentacleMode(c,contexts,binding.game,modeQueue);
    }
    if(c.opcode===0x7030&&c.operands[0]===0&&c.operands[1]===0x42&&linFlash.owns(4)&&!gameUi.helpStatus)
     throw Error('Native ADF80 help slot already owned by 7006');
    return shop.execute(c)??gameUi.executeChoice(c,m)??gameUi.executeHelp(c)??dialogue.execute(c,m)??executeGameplay(c,m);
  };
  function makePlaySession(entryOffset){
   return new ScriptSession(contexts.file,{...scan,chaserSlots:binding.game.chaserSlots,nativeBoot:binding.game.nativeBoot,
    entryOffset,host:{suspended:()=>eventMode.suspended()||scriptUiPending(),execute:executePlayCommand,teardown:teardownLin}},host,loadLin);
  }
  function createChapterResultMode(){
   if(!submitOneShot||!takeDialogueInput)throw Error('Native 087230 chapter result presentation owner unavailable');
   const delta=()=>playerStartup.readDword(0x802c9c);
   const startFade=(duration,palette)=>startFadeToColor(binding.fade,duration,palette,savePalette,true);
   const fadeBusy=()=>!!(binding.world.flags&0x400000);
   let savePrompt;
   const judgment=new NativeChapterJudgment(uiResources,binding.game,params,{difficulty:()=>playerStartup.readByte(0x7eaac4),
    device:()=>playerStartup.readByte(0x7b931d),recordTrophy,cue:playEffect,delta,confirm:()=>takeDialogueInput().advance,startFade,fadeBusy});
   return new NativeChapterResultMode(judgment,contexts,linFlash,playerStartup,{delta,createSession:makePlaySession,advanceScriptUi,advanceScriptTimers:(delta,s)=>advanceScriptTimers(delta,s.machine),
    startFade,fadeBusy,reveal:(duration,palette)=>startFadeFromColor(binding.fade,duration,palette,savePalette),
    async prepareSaveUi(){
     savePrompt=readNativeChapterSavePrompt(await bytes(noticeFiles.strings),3);
     controller.signal.throwIfAborted();
     await gameUi.prepareChoice();
    },
    openSaveUi:complete=>gameUi.openChapterSaveChoice(savePrompt.prompt,savePrompt.options,complete),
    releaseSaveUi:()=>gameUi.releaseChoice(),
    publishCompletion(){recordTrophy(binding.game.work[7]);binding.game.prepareChapterCompletion();},
    beginSave:()=>beginSlotSave(false),
    requestPlay:()=>modeQueue.request(1,0,5),
    stage(delta,enabled){
     const glyphs=enabled&&dialogue.active&&!playerStartup.readByte(0x76a193)&&!playerStartup.readByte(0x76709a);
     const geometry=uiResources.advanceDisplayPass(0).concat(uiResources.advanceDisplayPass(1));
     const prepared=submitOneShot({delta,geometry,glyphs,portraitWork:[]});
     if(glyphs)commitNativeDialogueCursor(memory,prepared.glyphCursor,delta);
     prepared.submit();
    }});
  }
  let entryBootMap,selectedSave;
  async function prepareReturnedPlay(){
   const preserving=!!(modeQueue.flags&0x400),retryCheckpoint=!!(binding.world.flags&0x40);
   const previous=modeQueue.previous,chapterEntry=previous.mode===1&&previous.submode===3;
   const tentacleEntry=previous.mode===1&&previous.submode===2;
   const loaded=selectedSave;
   entryBootMap=undefined;
   if(loaded){
    const {difficulty,playedHours,playedTicks}=restoreNativeSave(binding.game,loaded);
    playerStartup.byte(0x7eaac4,difficulty);
    playerStartup.dword(0x7b92b8,playedHours);playerStartup.dword(0x7b92bc,playedTicks);
    playerStartup.dword(0x7b92c0,((loaded.loadCount??0)+1)>>>0);
    binding.game.gameFlags.flags&=~0x40;
    binding.world.flags|=0x100;
   }else if(retryCheckpoint){
    if(preserving||!hasCheckpoint())throw Error('Native 085C10 checkpoint queue invalid');
    binding.game.restore();
    playerStartup.byte(0x3173d0,1);playerStartup.byte(0x2e27f0,1);
    playerStartup.dword(0x76a198,0);
   }else if(!preserving&&!chapterEntry&&!tentacleEntry&&!mapTransition.isWaiting)throw Error('Native 085C10 alternate play initialization unavailable');
   if((loaded||retryCheckpoint)&&(playerStartup.readDword(0x7b93f4)&0x3c0007))await prepareSkills();
   const entryFlags=playerStartup.readDword(0x7ebba4);
   const savedIds=nativeGameEntryScript(binding.game.scriptCoordinates,binding.aux.modeByte,entryFlags);
   const savedCoordinates=binding.game.scriptCoordinates.some(Boolean);
   if(!loaded&&(chapterEntry?savedCoordinates:!savedCoordinates))throw Error('Native 085C70 unexpected chapter entry coordinates');
   playerStartup.dword(0x802d44,0);
   controller.signal.throwIfAborted();
   await contexts.pushOwned(savedIds);
   if(chapterEntry||loaded&&!savedCoordinates){
    const prelude=new ScriptSession(contexts.file,{...scan,chaserSlots:binding.game.chaserSlots,nativeBoot:binding.game.nativeBoot,
     host:{execute:executeChapterReset}},host,loadLin);
    const event=prelude.update(playerStartup.readDword(0x802c9c));
    if(event?.kind!=='yield'||!['host-command','boot-reset'].includes(event.reason))throw Error(prelude.error??'Native 085C70 chapter prelude stopped before B0880');
   }
   const mapId=nativeInitialMapId(contexts.file,scan);
   if(chapterEntry||tentacleEntry||loaded)entryBootMap=mapId;
   else if(!preserving&&!retryCheckpoint&&mapId!==queuedGroupMap)throw Error('Native A4300 queued map differs from startup LIN map');
   await prepass.run();
   if(!preserving){
    await mapCache.bootstrap(mapId);
    await uiResources.prepareLoading();
    playerStartup.dword(0x313d20,0);
   }
   cleanup.activateChapterSound(binding.game.scriptCoordinates[2],modeQueue.flags,entryFlags,!!playerStartup.readByte(0x7eaac5));
   await gameUi.prepare();
   controller.signal.throwIfAborted();
   session=makePlaySession();
   selectedSave=undefined;
   modeStages.push({stage:loaded?'085C70-BB080-save-prepared':chapterEntry?'085C70-BB080-chapter-prepared':tentacleEntry?'085C70-BB080-tentacle-return-prepared':preserving?'085C10-085C70-return-prepared':'085C70-BB080-group-prepared',depth:host.depth,map:mapId});
  }
  function playPhase(phase){
   if(phase===0)return prepareReturnedPlay();
   if(phase===1){playerStartup.dword(0x7ebbc4,0);return;}
   if(phase===2){
    screenEffects.clearAmbientShake();
    const group=!(modeQueue.flags&0x400),retryCheckpoint=!!(binding.world.flags&0x40);
    if(group){
     const slot=mapCache.state.activeSlot,entry=mapCache.buffers[slot];
     if(!entry||!retryCheckpoint&&(entry.id!==(entryBootMap??queuedGroupMap)||entryBootMap===undefined&&!mapTransition.isWaiting))
      throw Error('Native 0863E0 queued map is not prepared');
     activation.activate(entry.id,entry.value,slot);
     binding.world.flags=(binding.world.flags&~0x40)>>>0;
    }
    gameUi.resetForPlayEntry();
    if(players.controllerCount||players.controllers.some(Boolean))throw Error('Native 040CB0 live controller reset unavailable');
    players.selectedController=-1;
    playerStartup.float(0x803524,0);playerStartup.float(0x803528,0);
    if(group&&!retryCheckpoint&&entryBootMap===undefined){mapTransition.modeCommitted();queuedGroupMap=undefined;}
    entryBootMap=undefined;
    modeStages.push({stage:group?'0863E0-BB310-group-active':'0863E0-return-initialized',depth:host.depth,map:publisher.active?.id});
    return;
   }
   if(phase!==6){
    if(!dispatchPlayPhase)throw Error('Native086230 phase '+phase+' owner unavailable');
    const result=dispatchPlayPhase(phase);
    if(phase===5){
     if(!finisherCutscene?.sceneActive)screenEffects.advanceAmbientShake(playerStartup,globals.random);
     towerChallenge.stage(playerStartup.readDword(0x802c9c));
    }
    return result;
   }
   screenEffects.clearAmbientShake();
   oldModePhase6.push(phase);
   if(players.player)playerFinisher?.cancel(players.player);
   inlineEvent.finish();
   towerChallenge.clear();
   shop.clear();
   gameOver.dispose();
   bigBangEnding?.dispose();
   releaseEndingOverlay?.();releaseEndingOverlay=undefined;endingLinFile=undefined;
   dialogue.clearOneShots();
   placedEnemies.clearFloorShocks();placedEnemies.clearProjectiles();placedEnemies.clearRescueVoices();
   releaseNativePlayActors(actors,particles);
   gameUi.releaseForModeExit();
   modeStages.push({stage:'old-phase6-after',depth:host.depth});
  }

  const deathRescue=input?new NativeDeathRescue(uiResources,binding.game,playerStartup,params,{
   cue:playEffect,hud:stage=>gameUi.gameOverDanger(stage),
   startClock(){
    const handle=sound.startEffect(1119,100);
    void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
    return handle;
   },
  }):undefined;
  if(input)bigBangEnding=new NativeBigBangEnding({
   globals:playerStartup,game:binding.game,eventCamera:binding.eventCamera,params,characters,pool:actorPool,creation:playerCreation,
   preload:characterPreloader,motion:motionOwner,pose:()=>eventPose,placement,tables,readEvent:bytes,ui:uiResources,random:globals.random,
   fade:(out,ticks,palette)=>modeCall(out?0x2630:0x25d0,ticks,palette),fadeBusy:()=>!!(binding.world.flags&0x400000),
   enterWorld:()=>borrowCinematicWorld(true),
   overlay(visible){playerStartup.byte(0x78661e,Number(!visible));gameUi.showGameplayOverlay(visible);},
   danger:stage=>gameUi.gameOverDanger(stage),cue:playEffect,
   voice:voice=>{void sound.voice({...voice,volume:100}).catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});},
   startClock(){
    const handle=sound.startEffect(1119,100);
    void handle.done.catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});
    return handle;
   },
   effect(id,position,size){
    const effect=characterResources.effects.get(id);
    if(!effect)throw Error('Native 04CCE0 ending effect unavailable '+id);
    return particleRuntime.start(effect,position,0,size);
   },
   async loadFollowUp(current){
    await contexts.pushOwned([...NATIVE_BIG_BANG_END_LIN],current);
    if(!current())return;
    endingLinFile=contexts.file;
    session=makePlaySession();
   },
   finish(boss){
    placedEnemies.discard(boss);
    actors.clearPlayers();
   },
  });
  if(input)gameOver.bindCinematic(new NativeDeathCinematic({
   eventCamera:binding.eventCamera,pool:actorPool,placement,creation:playerCreation,preload:characterPreloader,
   motion:motionOwner,characters,tables,readEvent:bytes,work22:()=>binding.game.work[22],cue:playEffect,
   boss2ArmourPresent:attacker=>placedEnemies.boss2ArmourPresent(attacker),
   rescueVoice:()=>playEffect(binding.game.flags[474>>>5]&(1<<(474&31))?globals.random.inclusive(822,823):globals.random.inclusive(819,821)),
   effect(id,actor,bone,clock,heading){
    const resource=characterResources.effects.get(id);
    if(!eventPose||!actor.model||!resource)throw Error('Native 04BC30 death effect owner unavailable');
    eventPose.evaluate(actor.model,clock);
    return particleRuntime.start(resource,eventPose.bonePoint(actor.model,bone,[0,0,0]),heading);
   },
  }));
  if(deathRescue){
   let tutorial,skipDialog;
   gameOver.bindRescue({owner:deathRescue,guide:{
    needed:()=>!(binding.game.flags[2037>>>5]&(1<<(2037&31))),
    prepare(){
     const entry={depth:host.depth-1,closed:false,complete:false,file:null,script:null};
     tutorial=entry;
     entry.job=(async()=>{
      await contexts.pushOwned([0,0,101]);
      entry.file=contexts.file;
      if(!entry.closed)entry.script=makePlaySession();
     })();
     return entry.job;
    },
    advance(delta){
     if(!tutorial?.script)throw Error('Native 04E890 rescue script context not ready');
     const s=tutorial.script;
     advanceScriptUi(delta);
     s.update(delta,undefined,()=>advanceScriptTimers(delta,s.machine));
     if(s.phase==='blocked'||s.phase==='faulted')throw Error(s.error);
     return tutorial.complete=s.phase==='returned';
    },
    async dispose(skipped){
     const entry=tutorial;
     if(!entry)return;
     tutorial=undefined;entry.closed=true;
     try{await entry.job;}
     finally{
      if(entry.file&&host.depth===entry.depth&&contexts.file===entry.file)await contexts.pop(0);
      if(entry.complete||skipped)writeNativeScriptFlag(binding.game.flags,2037,1,globals);
      if(skipped){sound.stopVoices();dialogue.clearOneShots();globals.textDelay=0;}
      dialogue.reset();
     }
    },
    skip:{
     async prepare(){
      const entry={selected:undefined,resume:undefined};
      skipDialog=entry;
      const [prompt,options]=await readSkipChoice();
      if(skipDialog!==entry)return;
      gameUi.openRescueSkipChoice(prompt,options,selected=>{entry.selected=selected;});
      const before=binding.world.flags&0x8000;
      binding.world.flags|=0x8000;
      globals.scriptFlags|=0x40;
      const resumeSpeech=sound.holdVoices(),resumeDialogue=pauseScriptDialogue();
      entry.resume=()=>{
       binding.world.flags=(binding.world.flags&~0x8000)|before;
       globals.scriptFlags=(globals.scriptFlags&~0x60)|0x20;
       resumeDialogue();resumeSpeech();
      };
     },
     advance(delta,input){
      const entry=skipDialog;
      if(!entry?.resume)throw Error('Native 04CBA0 rescue skip choice is not prepared');
      gameUi.updateChoice(delta,{advance:input.confirm,choiceDirection:Number(!!input.right)-Number(!!input.left)});
      return entry.selected;
     },
     dispose(){
      const entry=skipDialog;
      skipDialog=undefined;
      if(entry?.resume){try{gameUi.resetChoice();}finally{entry.resume();}}
     },
    },
   },
    spendBattery:()=>binding.game.changePlayerBattery(-1,32767),
    revive(_player,attacker){
     binding.game.changePlayerHealth(1-binding.game.playerHealth,1);
     gameUi.showWorldCameraHud(true);
     gameUi.initializeKotodama(playerStartup.readWord(0x7b9372));
     const bonus=(skills?.get(binding.game,24)??0)+(skills?.get(binding.game,25)??0);
     if(attacker)placedEnemies.offerDeathRescue(attacker,combatParams.getInt32(combatParamBase+1316,true)+30*bonus);
    },
   });
  }
  const prepareEventMap=(name,current)=>publisher.prepareEventMap(mapCache,name,()=>current()&&!controller.signal.aborted);
  const playback=new NativeEventPlayback(binding.memory,contexts,tables,binding.game,{eventCamera:binding.eventCamera,prepareEventMap,eventModels:{preload:id=>characterResources.ensureEventModel(id),allocate:id=>actorPool.allocate(id,0),owns:a=>actors.owns(a),release:a=>actors.release(a),placement,motion:motionOwner},eventCharacters:{pose:()=>eventPose,motionSound:input?{collision:()=>publisher.active?.collision??null,play:id=>playEffect(id,combatParams.getInt32(combatParamBase+5428,true))}:undefined,preloadCharacter:id=>characterPreloader.prepare(id),preloadMotionSet:id=>characterPreloader.prepareMotionSet(id),createCharacter:id=>playerCreation.createResidentCharacter(id),bindMotionSet:(a,id)=>bindNativePlayerMotionBanks(actorPool,a,characters,id),owns:a=>actors.owns(a),release:a=>{playerCreation.releaseAttachments(a);actors.release(a);},placement,motion:motionOwner},eventSound,eventPlacements:commands,eventParticles:{resources:characterResources,runtime:particleRuntime,collision:()=>publisher.active?.collision??null}});
  function selectMode(mode,submode){
   installedMode=undefined;chapterResult=undefined;novelMode=undefined;tentacleMode=undefined;
   if(mode===0&&submode===2){
    if(!submitOneShot||!takeArchiveInput||!takeDialogueInput)throw Error('Native 096930 novel presentation owner unavailable');
    const readBookmark=()=>{
     const chapter=playerStartup.readDword(0x7eaa98,true);
     if(chapter<1||chapter>5)return undefined;
     return {chapter,member:playerStartup.readDword(0x7eaa9c,true),page:playerStartup.readDword(0x7eaaa0,true),
      line:playerStartup.readDword(0x7eaaa4,true),picture:playerStartup.readDword(0x7eaaa8,true),bgm:playerStartup.readDword(0x7eaaac,true)};
    };
    const mode=new NativeNovelMode(uiResources,gameUi,contexts,dialogue,scan,{
     read:bytes,delta:()=>playerStartup.readDword(0x802c9c),gameFlags:binding.game.gameFlags,readMenu:takeArchiveInput,readDialogue:takeDialogueInput,
     makeSession:makePlaySession,clearLin:()=>Promise.resolve(modeCall(0xa3130)),advanceScriptUi,
     advanceScriptTimers:(delta,s)=>advanceScriptTimers(delta,s.machine),
     startFade:()=>modeCall(0x2630,30,0),reveal:()=>modeCall(0x25d0,30,0),fadeBusy:()=>!!(binding.world.flags&0x400000),
     fadedOut:()=>!!(binding.world.flags&0x800000),
     cue:playEffect,menuMusic:()=>{if(!sound.playing())void sound.playBgm(0,100,0).catch(error=>{if(!controller.signal.aborted)onProgress(error.message);});},
     stopMenuMusic:()=>sound.stopBgm(24),entryVoice:signal=>sound.voice({...NATIVE_NOVEL_ENTRY_VOICE,volume:100},{signal}),
     bookmark:readBookmark,async restoreMedia(bookmark){
      if(bookmark.picture>=0)await pictures.restoreNovelBackdrop(bookmark.picture);
      if(bookmark.bgm===255)await sound.stopBgm(0);
      else await sound.playBgm(bookmark.bgm,100,0);
      playerStartup.byte(0x760752,bookmark.bgm);
     },
     requestTitle:()=>modeQueue.request(0,1,6),
     stage(delta,glyphs){
      const geometry=uiResources.advanceDisplayPass(0).concat(uiResources.advanceDisplayPass(1));
      const prepared=submitOneShot({delta,geometry,glyphs,portraitWork:[]});
      if(glyphs)commitNativeDialogueCursor(memory,prepared.glyphCursor,delta);
      prepared.submit();
     }
    });
    novelMode=mode;
    return phase=>mode.phase(phase);
   }
   if(mode===1&&submode===0)return playPhase;
   if(mode===1&&submode===2){
    if(!gameInput||!submitOneShot||!sound)throw Error('Native 075390 tentacle presentation owner unavailable');
    const previous=modeQueue.previous,report=error=>{if(!controller.signal.aborted)onProgress(error.message);};
    const tentacle=new NativeTentacleMode(uiResources,params,{
     clock:()=>({integerDelta:playerStartup.readDword(0x802c9c),floatingDelta:playerStartup.readFloat(0x802ca0),normalizedDelta:playerStartup.readFloat(0x802ca4)}),
     input:()=>gameInput.takeTentacleInput(),device:()=>gameInput.tentacleDevice,heartAtlas:()=>Number(!!playerStartup.readByte(0x7b931d)),random:globals.random,
     setSavedFlag:(id,set)=>writeNativeScriptFlag(binding.game.flags,id,Number(set),globals),
     startBgm:id=>{void sound.playBgm(id,100,0).catch(report);},stopBgm:frames=>{void sound.stopBgm(frames).catch(report);},
     cue:playEffect,startCue:id=>{
      const handle=sound.startEffect(id,100);let playing=handle.accepted;
      void handle.done.then(()=>{playing=false;},error=>{playing=false;report(error);});
      return {playing:()=>playing,stop:()=>handle.stop()};
     },voiceBusy:()=>sound.voiceBusy(),
     fade:(toBlack,frames)=>modeCall(toBlack?0x2630:0x25d0,frames,0),
     fadeBusy:()=>!!(binding.world.flags&0x400000),transitionBusy:()=>modeQueue.pending,
     openFailureLin:(ids,signal)=>openNativeTentacleFailureLin(contexts,playerStartup,ids,signal,makePlaySession,
      (delta,script)=>advanceScriptTimers(delta,script.machine),advanceScriptUi),
     returnToPrevious(retry){
      if(retry)binding.world.flags|=0x40;
      modeQueue.request(previous.mode,previous.submode,1);
     },
     submit(work,clock,script){
      const delta=clock.integerDelta,geometry=work.concat(uiResources.advanceDisplayPass(0),uiResources.advanceDisplayPass(1));
      const glyphs=script&&dialogue.active&&!playerStartup.readByte(0x76a193)&&!playerStartup.readByte(0x76709a)&&globals.textDelay===0;
      if(script&&globals.textDelay>0)globals.textDelay=Math.max(0,globals.textDelay-delta);
      const prepared=submitOneShot({delta,geometry,glyphs,portraitWork:script?portraits.work():[]});
      if(glyphs)commitNativeDialogueCursor(memory,prepared.glyphCursor,delta);
      prepared.submit();
     }
    });
    tentacleMode=tentacle;
    return phase=>{
     if(phase===2)gameInput.captureTentacle(true);
     else if(phase===6)gameInput.captureTentacle(false);
     return tentacle.phase(phase);
    };
   }
   if(mode===1&&submode===3){
    const result=createChapterResultMode();chapterResult=result;
    modeStages.push({stage:'087230-owner-created',depth:host.depth});
    return phase=>result.phase(phase);
   }
   if(mode!==1||submode!==1)throw Error('Native selected mode unsupported');
   const ev=new NativeEventRuntimeMode(binding.memory,contexts,tables,binding.game,path=>bytes(path),{eventCamera:binding.eventCamera,host:()=>({execute:(c,m)=>gameUi.executeChoice(c,m)??executeGameplay(c,m),teardown:teardownLin}),updateModal:(delta,input)=>gameUi.updateChoice(delta,input),dialogueBusy:()=>!!memory.getUint16(0x76709b-0x760750,true),dialogue,takeDialogueInput,advanceUiPlayback:advanceEventUi,loadUiSubmission:preparePresentation,advanceScriptUi,afterScriptPump:advanceScriptWorld,beforeScriptDispatch:advanceScriptTimers,scriptUiPending,openEventSkip,pauseEventMovie,stopEventMovie,finishScripts:current=>cleanup.finishEventExit(current),call:(address,...args)=>{if(modeCall(address,...args))throw Error('Native EV synchronous leaf has async dependency');},requestMode:(m,s,f)=>modeQueue.request(m,s,f),previous:()=>modeQueue.previous},playback);
   installedMode=ev;
   modeStages.push({stage:'086C40-owner-created',depth:host.depth});
   return phase=>ev.phase(phase);
  }
  const modeQueue=new NativeModeQueue(binding.memory,binding.modeState,globals,playPhase,true,{call:modeCall,callback:selectMode,backgroundBusy:()=>false,fadeBusy:()=>!!(binding.world.flags&0x400000),soundOwnerPresent:()=>false,screenEffectActive:()=>screenEffects.active,retainedPlayerPresent:()=>!!players.player,releaseActors:()=>{actors.clearPlayers();actors.releaseAll();},releaseTemporarySound:missing('BBDA1 sound teardown'),restorePlayer:missing('024A10/BCB10'),drainMapJobs:()=>mapCache.drainForMode()});
  settle=()=>Promise.allSettled([finisherCutscene?.settled,inlineEvent.settled(),modeQueue.settled(),chapterResult?.settled(),novelMode?.settled(),tentacleMode?.settled(),saveSlots?.settled(),mapCache.settled(),mapTransition.settled(),commands.settled(),screenEffects.settled(),session?.settled(),portraits.settled(),pictures.settled(),linCutIn.settled(),skillReward.settled(),archiveReader.settled(),countdown.settled(),continueMenu?.settled(),shop.settled(),password?.settled()]);
  const eventMode=new NativeEventModeCommand(contexts,modeQueue,binding.memory,()=>actors.ordered(),binding.fade,readFadePalette(params),()=>modeCall(0xbdc80));
  const setInlinePresentation=paused=>{
   actorPool.setModelLayersHidden(5,paused);
   particleRuntime.pauseExistingEmitters(paused);
   playerStartup.byte(0x3173d0,Number(!paused));
   playerStartup.byte(0x2e27f0,Number(!paused));
  };
  const inlineEvent=new NativeInlineEvent(contexts,playback,{
   clock:()=>({delta:playerStartup.readDword(0x802c9c),frame:playerStartup.readDword(0x802c90)}),
   createHost:()=>({execute:executePlayCommand}),loadScript:loadLin,
   dialogueBusy:()=>!!memory.getUint16(0x76709b-0x760750,true),holdScript:scriptUiPending,
   beforeScriptDispatch:advanceScriptTimers,
   enter(){setInlinePresentation(true);playerStartup.dword(0x7b9750,0);},
   leave(){setInlinePresentation(false);},
   clearVoice:()=>releaseNativeSavedDialogue(memory,()=>modeCall(0xbdc80)),
  });
  commands.bindInlineEvent(inlineEvent);
  commands.bindInlineEventResume(()=>setInlinePresentation(false));
  session=makePlaySession();

  return {
   gl,renderer,gameInput,motionOwner,pickups,gameOver,bigBangEnding,continueMenu,bindEventPose:pose=>{eventPose=pose;},assetClient:client,loadingMode,binding,memory,host,globals,contexts,get session(){return session;},modeQueue,
   get installedMode(){return installedMode;},get chapterResult(){return chapterResult;},get novelMode(){return novelMode;},inlineEvent,eventMode,dialogue,dialoguePlayback,gameUi,uiResources,
   stopMovieVoice:()=>modeCall(0xbdc80),
   advanceOneShot:delta=>{dialogue.advanceOneShot(delta);pickupNotice?.advance(delta);},updateSoundMix:delta=>{sound?.updateEffectMix();sound?.advanceBgmVolume(delta);},
   advanceScriptUi,advanceScriptWorld,advancePassword(delta){const active=password?.active;password?.advance(delta);return !!active;},startMapSounds:()=>publisher.startMapSounds(eventSound),get finisherVisible(){return linFlash.finisherVisible;},
   get puzzleCapture(){return linFlash.puzzleCapture;},get puzzleCameraRevision(){return linFlash.puzzleCameraRevision;},
   get hiddenKidCameraRevision(){return hiddenKids.cameraRevision;},
   advancePlayTimer:delta=>advanceScriptTimers(delta,session.machine),
   get saveSlotStatus(){return saveSlots?.status??null;},
   openSavedGame(cancelled){
    if(!saveSlots)throw Error('Native 0981F0 load slot owner unavailable');
    saveSlots.openLoad({selected:record=>{
     if(modeQueue.pending||selectedSave)throw Error('Native 0986F0 load transition already pending');
     selectedSave=record;modeQueue.request(1,0,164);
    },cancelled});
   },
   advanceSaveSlots(delta){
    if(saveSlots?.active){
     saveSlots.tick(takeArchiveInput?.()??{});
     submitOneShot({delta,geometry:saveSlots.work(),saveScreen:true}).submit();
    }
    if(playerStartup.readWord(0x802be8)&4||modeQueue.flags||binding.world.flags&0x20000)return;
    let carry=playerStartup.readDword(0x7b92b8),ticks=playerStartup.readDword(0x7b92bc)+delta;
    if(ticks>=0x67b600){
     if(carry<999){carry++;ticks-=0x67b600;}
     else ticks=0x67b600;
    }
    playerStartup.dword(0x7b92b8,carry);playerStartup.dword(0x7b92bc,ticks);
   },
   stageLoadingUi(delta){
    const ticks=playerStartup.readDword(0x313be8,true),loading=uiResources.get(uiResources.overlayHandle);
    if(ticks>=4096){
     loading.visible(false);binding.world.flags=(binding.world.flags&~0x200000)>>>0;
    }else if(ticks>=0)playerStartup.dword(0x313be8,Math.min(4096,ticks+8*delta));
    stageDraw(renderer.prepareUiWork([],uiResources.advanceDisplayPass(0).concat(uiResources.advanceDisplayPass(1)),id=>id));
   },
   stagePlayUi(delta,geometry,continueScreen=false,glyphs=false){
    const portraitWork=continueScreen?[]:portraits.work();
    const uiGeometry=typeof geometry==='function'?geometry():geometry;
    if(!continueScreen)advanceNativeMovieStop(playerStartup);
    const prepared=submitOneShot({delta,geometry:uiGeometry,continueScreen,glyphs,portraitWork});
    if(glyphs)commitNativeDialogueCursor(memory,prepared.glyphCursor,delta);
    const receipt=prepared.submit();
    if(dialogue.currentOneShot&&oneShotGeometry()&&receipt.prepared)oneShotPresentations++;
   },
   stageDeathRescueUi(delta){
    const geometry=uiResources.advanceDisplayPass(0).concat(uiResources.advanceDisplayPass(1),deathRescue.work());
    const glyphs=gameOver.rescueGuide&&dialogue.active&&globals.textDelay===0;
    if(globals.textDelay>0)globals.textDelay=Math.max(0,globals.textDelay-delta);
    const prepared=submitOneShot({delta,geometry,glyphs,portraitWork:portraits.work()});
    if(glyphs)commitNativeDialogueCursor(memory,prepared.glyphCursor,delta);
    prepared.submit();
   },
   stageBigBangEndingUi(delta){
    const geometry=uiResources.advanceDisplayPass(0).concat(uiResources.advanceDisplayPass(1),bigBangEnding.work());
    advanceNativeMovieStop(playerStartup);
    submitOneShot({delta,geometry}).submit();
   },
   get playingBigBangFollowUp(){return !!endingLinFile&&session.machine.file===endingLinFile;},
   finishBigBangFollowUp(){
    if(!endingLinFile||session.machine.file===endingLinFile)return;
    endingLinFile=undefined;
    releaseEndingOverlay?.();releaseEndingOverlay=undefined;
   },
   advanceShop(delta){
    if(!shop.running)return false;
    shop.advance(delta,takeArchiveInput??(()=>({confirm:false,cancel:false,direction:0})));
    submitOneShot({delta,geometry:shop.displayWork().concat(gameUi.shopChoiceWork()),shopScreen:true}).submit();
    return true;
   },
   oneShotStatus(){
    const entry=dialogue.currentOneShot;
    return {entry:entry?{speaker:entry.speakerId,line:entry.textIndex,voice:entry.voiceState,ticks:entry.remainingTicks,opacity:entry.opacity}:null,
     presentations:oneShotPresentations,error:oneShotFailure?.message??null};
   },
   advancePlayerHud:selected=>gameUi.advancePlayerHud(params,selected,skillRows),playerForm,moveAlternateAura,
   get playerFinisherScene(){return !!finisherCutscene?.sceneActive;},
   advancePlayerFinisher(clock){
    finisherCutscene?.advance(clock,eventPose,listener());
    return finisherPresentation?.backgroundWork()??[];
   },
   healthHud,aiming,camera,cameraInput,worldCamera,chasers,placedEnemies,playerUpdate,players,actorPool,actors,stateEntry,stateExit,playerStartup,towerChallenge,
   playerCreation,particles,particleRuntime,shots,screenEffects,characterResources,characterPreloader,publisher,prepared,mapCache,mapTransition,
   commands,fadeHost,prepass,params,cleanup,get geometryStage(){return geometryStage;},modeStages,oldModePhase6,
   defaultFlags,ids,reset,next,rootPrepass,initialMapId,requests,sources,externalCalls,composites,
   bindPlayPhase(callback){
    if(dispatchPlayPhase)throw Error('Steam play mode already bound');
    dispatchPlayPhase=callback;
   },
   dispose
  };
 }catch(error){
  try{await dispose();}catch(cleanupError){throw new AggregateError([error,cleanupError],error.message);}
  throw error;
 }
}
