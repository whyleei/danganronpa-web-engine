import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {resolveNativeVoice} from '../../src/server/sound-cues.ts';
import {decodeLin,decodeLinInstructionAt,decodeLinInstructions,prepareLinArtifact,readLinArgumentBlock,readLinChoice,readLinConfirmation,readPreparedLin} from '../../src/formats/lin.ts';
import {NativeUiResource,NativeUiResources,nativeFlashResourcePath,nativeUiResourcePath,nativeUiChildShapeCount,type NativeUiResourceBackend} from '../../src/runtime/native-ui-resource.ts';
import {NativeHealthHud,nativeMaximumHealth,nativeMaximumBattery} from '../../src/runtime/native-health-hud.ts';
import {bindNativeRuntimeStorage,initializeNativeScriptStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {NativeFlashTable,bindNativeMainHudTextures} from '../../src/runtime/native-flash-table.ts';
import {decodeNativeUiTexture,layoutNativeDialogue,nativeDialogueSpeakerStyle,nativeScriptDialogueOrigin,nativeUiPak,NATIVE_DIALOGUE_FILES,NativeBitmapFont,NativeFontRules,type NativeUiAudioAction} from '../../src/runtime/dialogue-window.ts';
import {commitNativeDialogueCursor,DialogueHost} from '../../src/runtime/dialogue-host.ts';
import {NativeDialogueHistory} from '../../src/runtime/native-dialogue-history.ts';
import {NativeDialogueLog} from '../../src/runtime/native-dialogue-log.ts';
import {NativeGameUi,initializeNativeUiStaticState} from '../../src/runtime/native-ui-boot.ts';
import {llfs,pak} from '../fixtures/native-ui.ts';
import {NATIVE_RESULT_TALK_FILE,NativeLinFlash,NativeLinFlashTable,readNativeChapterSavePrompt,readNativeSavePrompt} from '../../src/runtime/native-lin-flash.ts';
import {advanceFade,readFadePalette,startFadeFromColor,startFadeToColor} from '../../src/runtime/fade.ts';
import {NativeArchiveReader} from '../../src/runtime/native-archive-reader.ts';
import {NativeLinCutIn,NATIVE_LIN_CUTIN_PAK,nativeLinCutInTexture} from '../../src/runtime/native-lin-cutin.ts';
import {NativeLinPictures,nativeLinPicturePaths} from '../../src/runtime/native-lin-picture.ts';
import {NativePortraits} from '../../src/runtime/native-portrait.ts';
import {NativeScriptCountdown,NATIVE_COUNTDOWN_LAYOUT,NATIVE_COUNTDOWN_ATLAS} from '../../src/runtime/native-script-countdown.ts';
import {isNativeChapterJudgment,NativeChapterJudgment,NATIVE_CHAPTER_RESULT_RESOURCES,readNativeChapterJudgment} from '../../src/runtime/native-chapter-judgment.ts';
import {NativeChapterResultMode} from '../../src/runtime/native-chapter-result-mode.ts';
import {NativeTentaclePresentation,NativeTentacleView,type NativeTentacleInput} from '../../src/runtime/native-tentacle.ts';
import {nativeTentacleContact} from '../../src/runtime/native-tentacle-attacks.ts';
import {NativeTentacleResult,openNativeTentacleFailureLin} from '../../src/runtime/native-tentacle-result.ts';
import {NativeTentacleMode,requestNativeTentacleMode} from '../../src/runtime/native-tentacle-mode.ts';
import {NativeNovelMode,type NativeNovelBookmark} from '../../src/runtime/native-novel-mode.ts';
import {executeNativeLinTeardown} from '../../src/runtime/native-mode-cleanup.ts';
import {NativeSaveSlots,NATIVE_SAVE_BACKGROUNDS,restoreNativeSave,type NativeSaveRecord} from '../../src/runtime/native-save-slots.ts';
import {SteamGameRoot} from '../../src/runtime/steam-game-root.ts';
import type {NativeWorldLoop} from '../../src/runtime/native-world-loop.ts';
import {NativeModeQueue} from '../../src/runtime/native-mode-queue.ts';
import {NativeFadeHost} from '../../src/runtime/native-fade-host.ts';
import {GameplayHost} from '../../src/runtime/gameplay-host.ts';
import {NativeScriptContexts} from '../../src/runtime/native-script-context.ts';
import {scriptName,ScriptSession,ScriptTransitionHost} from '../../src/runtime/script-host.ts';
import {nativeGameEntryScript} from '../../src/runtime/native-game-state.ts';
import {NativeMapTable,nativeInitialMapId} from '../../src/runtime/native-map-table.ts';
import {NativeMapCache,initializeNativeMapCache,initializeNativeMapWorker} from '../../src/runtime/native-map-cache.ts';
import {NativeMapResources} from '../../src/runtime/native-map-resources.ts';
import {NativeMapPublisher} from '../../src/runtime/native-map-publish.ts';
import {NativeTaskStack} from '../../src/runtime/native-task-stack.ts';
import {LinMachine} from '../../src/runtime/lin-machine.ts';
import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES} from '../../src/runtime/native-player-state.ts';
import {Renderer3D} from '../../src/runtime/renderer3d.ts';
import {setImmediate as settleIo,setTimeout as delay} from 'node:timers/promises';
// @ts-expect-error Buildless input module uses the port's browser entry point.
import {createGameInput} from '../../public/game-input.js';
function backend(overrides:Partial<NativeUiResourceBackend<number>>={}){let serial=0;const freed:number[]=[];const owner=new NativeUiResources<number>({worldFlags:()=>0,resolve:(file,kind)=>nativeFlashResourcePath(file,kind,3),load:async()=>pak(),texture:async()=>({width:1024,height:64,resource:++serial}),releaseTexture:r=>freed.push(r),occupied:()=>false,...overrides});return {owner,freed};}
test('Steam tentacle input distinguishes the two taps, first swipe and long-hold boundary',()=>{
 const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},view=new NativeTentacleView(),cues:number[]=[];
 const input:NativeTentacleInput={device:1,held:0,effective:0,keyboard:0,pointers:[]};
 const tick=(sample:Partial<NativeTentacleInput>={},running=true,delta=clock)=>view.update({...input,...sample},delta,running,id=>cues.push(id));
 const pointer=(x:number,y:number,pressed:boolean)=>({x,y,held:true,pressed});
 tick({pointers:[pointer(100,200,true),pointer(500,200,true)]});
 tick({pointers:[pointer(100,155,false),pointer(500,196,false)]});
 assert.deepEqual(tick().taps,[[100,200],[500,200]]); // distance exactly 45 remains a tap
 tick({pointers:[pointer(100,200,true),pointer(500,200,true)]});
 tick({pointers:[pointer(100,150,false),pointer(500,250,false)]});
 assert.deepEqual(tick().swipe,{kind:'swipe',start:[100,200],end:[100,150]});
 assert.equal(view.target,368);assert.equal(view.scroll,12);
 for(let i=0;i<20;i++)tick();
 assert.equal(view.scroll,368);
 tick({pointers:[pointer(100,200,true)]});
 tick({pointers:[pointer(100,150,false)]},true,{...clock,integerDelta:511});
 assert.equal(tick().swipe,undefined);assert.equal(view.target,368);
 tick({device:2,effective:0x40000000},false);
 assert.equal(view.target,736);assert.equal(view.scroll,380);
 tick({device:2,effective:0x10000000},false);
 assert.equal(view.target,368);assert.equal(view.scroll,368);
 assert.deepEqual(cues,[5,5,5]);
});
test('Steam tentacle uses one root input sample and cancels interrupted pointer gestures',t=>{
 const doc=Object.assign(new EventTarget(),{querySelector:()=>null});
 const pad={connected:false,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
 for(const [key,value] of Object.entries({document:doc,window:new EventTarget(),
  HTMLButtonElement:class {},HTMLElement:class {},navigator:{getGamepads:()=>[pad]}})){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else Reflect.deleteProperty(globalThis,key);});
 }
 const canvas=Object.assign(new EventTarget(),{getBoundingClientRect:()=>({left:20,top:50,width:480,height:272})});
 const input=createGameInput(canvas);
 t.after(()=>input.dispose());
 input.captureTentacle(true);
 const view=new NativeTentacleView(),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
 const pointer=(name:string,id:number,x:number,y:number)=>canvas.dispatchEvent(Object.assign(new Event(name),{
  button:0,pointerId:id,pointerType:'touch',clientX:x,clientY:y
 }));
 const tick=()=>{input.sample(0,false);return view.update(input.takeTentacleInput(),clock,true,()=>{});};
 pointer('pointerdown',1,120,150);pointer('pointerdown',2,220,250);pointer('pointerup',1,120,150);
 assert.deepEqual(tick().taps,[]);
 pointer('pointercancel',2,220,250);
 assert.deepEqual(tick().taps,[[200,200]]);
 assert.deepEqual(view.update(input.takeTentacleInput(),clock,true,()=>{}).taps,[]);
 pad.connected=true;pad.buttons[12].pressed=true;pad.buttons[14].pressed=true;
 input.sample(0,false);
 const sample=input.takeTentacleInput();assert.equal(sample.device,1);assert.equal(sample.held&0xf000,0x9000);
 input.captureTentacle(false);assert.deepEqual(input.takeTentacleInput().pointers,[]);
});
test('Steam tentacle presentation starts and pans the shared LLFS and BTX work from CPK',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const {owner,freed}=backend({
   resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
   load:path=>reader.bytes(path),
   texture:async bytes=>{const t=decodeNativeUiTexture(bytes);return {width:t.width,height:t.height,resource:t.rgba.length};}
  });
  const params=await reader.bytes('data/_dat/params64.bnd');
  const mode=await NativeTentaclePresentation.prepare(owner,params,0),view=new NativeTentacleView(),cues:number[]=[];
  const [event,clear,gameover,target,dangerA,dangerB,heart]=owner.trace.map(({id})=>owner.get(id));
  assert.equal(owner.trace.length,7);assert.notEqual(dangerA.id,dangerB.id);
  assert.equal(dangerA.v.getUint32(288,true),4112);assert.equal(heart.v.getUint32(288,true),4114);
  assert.equal(heart.names.get('i_wing_left')?.v.getInt16(30,true),128);
  assert.equal(clear.bytes[4],0);assert.equal(gameover.bytes[4],0);
  mode.enter(1,id=>cues.push(id));
  assert.deepEqual(cues,[42]);assert.equal(event.bytes[292],1);
  assert.equal(target.v.getUint32(288,true),4111);
  assert.equal(target.names.get('i_circle_nomal')?.v.getInt16(16,true),target.textureSlot(7));
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const input:NativeTentacleInput={device:1,held:0,effective:0,keyboard:0,pointers:[]};
  const tick=(sample:Partial<NativeTentacleInput>={})=>view.update({...input,...sample},clock,true,id=>cues.push(id));
  const attacks=mode.createAttacks({inclusive:min=>min});
  const attackEvents:(number|readonly [number,number])[]=[];
  const attackTick=(taps:readonly (readonly [number,number])[]=[])=>attacks.advance(clock,view.page,view.scroll,taps,
   (page,delta,outcome)=>{attackEvents.push([page,delta]);return mode.applyPressure(delta,outcome);},()=>attackEvents.push(-1));
  for(let i=0;i<9;i++)attackTick();
  assert.equal(attacks.sample().length,0);
  attackTick();assert.equal(attacks.sample()[0].extent,32);
  for(let i=0;i<179;i++)attackTick();
  assert.equal(attacks.sample()[0].extent,5760);assert.equal(attacks.sample()[0].stage,1);
  const loaded=attackTick();
  assert.deepEqual(loaded.pressure,[1,0,0]);assert.equal(attacks.sample()[0].stage,2);
  const atLabel=(bytes:Uint8Array)=>new TextDecoder().decode(bytes.subarray(144,208)).split('\x00')[0];
  tick({held:0x80000});
  mode.updateWarnings(view,loaded.pressure,clock);
  assert.equal(atLabel(dangerA.bytes),'fl_up');assert.equal(atLabel(event.bytes),'fl_abnormal');
  const {start:[sx,sy],end:[ex,ey]}=attacks.sample()[0];
  assert.equal(nativeTentacleContact([500,25],[300,0],[900,0],25),true);
  assert.equal(nativeTentacleContact([500,-26],[300,0],[900,0],25),false);
  assert.equal(nativeTentacleContact([901,0],[300,0],[900,0],25),false);
  assert.equal(attackTick([[(sx+ex)/2,(sy+ey)/2-view.scroll]]).contactCue,454);
  assert.equal(attacks.sample()[0].stage,4);assert.deepEqual(attackEvents,[-1,[0,32]]);
  const retracting=attackTick();assert.deepEqual(retracting.pressure,[0,0,0]);
  mode.updateWarnings(view,retracting.pressure,clock);
  assert.equal(atLabel(dangerA.bytes),'fl_stop');assert.equal(atLabel(event.bytes),'fl_nomal');
  const [arm,background]=mode.phase5(view,attacks,clock,false);
  assert.equal(arm.bucket,4106);assert.match(arm.texture.name,/tentacle_hand_000\.btx$/);
  assert.ok(arm.positions.every(Number.isInteger));
  assert.equal(event.v.getFloat32(64,true),-12);
  assert.deepEqual(background.positions,[0,-12,960,-12,0,1268,960,1268]);
  assert.deepEqual(background.uvs,[0,0,959/1024,0,0,1279/2048,959/1024,1279/2048]);
  assert.ok(owner.advanceDisplayPass(0).length>0);
  assert.deepEqual(mode.phase5(view,attacks,clock,true),[]);
  for(let i=0;i<7;i++)mode.phase5(view,attacks,clock,false);
  const [nextArm]=mode.phase5(view,attacks,clock,false);
  assert.match(nextArm.texture.name,/tentacle_hand_001\.btx$/);
  assert.deepEqual(nextArm.positions,arm.positions);
  tick({pointers:[{x:300,y:260,held:true,pressed:true}]});
  const oldScroll=view.scroll;
  tick();
  const [marker]=mode.phase5(view,attacks,clock,true);
  const top=260+oldScroll-view.scroll-256;
  assert.equal(marker.bucket,4108);
  assert.deepEqual(marker.positions,[44,top,556,top,44,top+512,556,top+512]);
  for(let i=0;i<10;i++)assert.equal(mode.phase5(view,attacks,clock,true).length,1);
  assert.deepEqual(mode.phase5(view,attacks,clock,true),[]);
  // The actual LLFS stops each transition before the next heart label can publish.
  const settleHeart=(label:string)=>{
   for(let i=0;i<200&&atLabel(heart.bytes)!==label;i++){
    mode.phase5(view,attacks,clock,true);
    owner.advanceDisplayPass(0);
   }
   assert.equal(atLabel(heart.bytes),label);
  };
  settleHeart('fl_wait_0');
  const boundary=1400*32;
  assert.equal(mode.applyPressure(boundary-64),false); // one 32-unit attack was already consumed
  assert.equal(atLabel(heart.bytes),'fl_wait_0');
  assert.equal(mode.applyPressure(32),false);
  assert.equal(atLabel(heart.bytes),'fl_0_1');
  settleHeart('fl_wait_1');
  assert.equal(mode.applyPressure(0,2),false);
  assert.equal(atLabel(heart.bytes),'fl_out_1');
  // The countdown boundary is isolated from damage loss and from LLFS progress.
  const timeout=mode.createAttacks({inclusive:min=>min});
  const timeTick=()=>timeout.advance(clock,0,0,[],()=>false,()=>{});
  for(let i=0;i<190;i++)assert.equal(timeTick().outcome,0);
  const padView=new NativeTentacleView(),padCues:number[]=[];
  const aim={...input,held:0x209000};
  mode.updatePadAim(padView,timeout,aim,id=>padCues.push(id));
  assert.equal(atLabel(target.bytes),'fl_nomal_lockon');
  assert.equal(timeout.sample()[0].stage,2);
  mode.updatePadAim(padView,timeout,aim,id=>padCues.push(id));
  assert.equal(atLabel(target.bytes),'fl_gekitai');
  assert.equal(timeout.sample()[0].stage,4);
  assert.equal(timeout.contactCue(),454);assert.deepEqual(padCues,[5]);
  for(let i=190;i<3599;i++)assert.equal(timeTick().outcome,0);
  const timedOut=timeTick();
  assert.equal(timedOut.elapsed,115200);assert.equal(timedOut.outcome,2);
  assert.ok(timeout.sample().every(arm=>arm.stage===4));
  const textureCount=owner.textures.size;
  mode.dispose();mode.dispose();
  assert.equal(owner.records.filter(Boolean).length,0);assert.equal(owner.textures.size,0);assert.equal(freed.length,textureCount);
  const abort=new AbortController(),reason=new Error('cancel tentacle entry');
  const cancelled=backend({
   resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
   load:async path=>{if(path.endsWith('/tentacle_bg.btx'))abort.abort(reason);return reader.bytes(path);},
   texture:async bytes=>{const t=decodeNativeUiTexture(bytes);return {width:t.width,height:t.height,resource:t.rgba.length};}
  });
  await assert.rejects(NativeTentaclePresentation.prepare(cancelled.owner,params,0,abort.signal),reason);
  assert.equal(cancelled.owner.records.filter(Boolean).length,0);assert.equal(cancelled.owner.textures.size,0);
 }finally{await reader.close();}
});
test('Steam tentacle result waits for authored Flash and runs the failure LIN in the common context',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd');
  const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  initializeNativeScriptStorage(b.scriptGlobals);
  b.modeState.mode=1;b.modeState.submode=2;
  const host=new ScriptTransitionHost({globals:b.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,
   containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(0),records:new Uint8Array(0)})) as never});
  const load=(name:string)=>reader.bytes('data/_scr/ha/'+name),globals=host.bindGlobals({...b,gameFlags:b.game.gameFlags});
  const contexts=new NativeScriptContexts(host,globals,load);
  const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  initializeNativeUiStaticState(g);
  g.byte(0x7b931d,3);
  const palette=readFadePalette(params),fade=new NativeFadeHost(b.fade,palette,b.modeState,globals,()=>{});
  const uiSound:NativeUiAudioAction[]=[];
  const {owner}=backend({resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path),timelineAudio:action=>uiSound.push(action),texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:width};
  }});
  await owner.prepareGlobals();await owner.prepareTemporaryName();
  host.bindRootUiEffects(()=>owner.initializeRootLinUi());
  const sharedRecords=owner.records.filter(Boolean).length,sharedTextures=owner.textures.size;
  const names=await reader.bytes(NATIVE_DIALOGUE_FILES.names),soundTable=await reader.bytes('data/_dat/sound64.bnd');
  const assetPaths=new Set(reader.index.assets.map(asset=>asset.path));
  const gameUi=new NativeGameUi(owner,b.game,g,new NativeFlashTable(await reader.bytes('data/_dat/FlashTexUV64.bnd')),()=>2);
  const window=gameUi.eventDialoguePlayback();
  const dialogue=new DialogueHost({nativeGlobals:globals,windowState:b.dialogueWindow,scriptText:b.scanMetadata,
   windowReady:window.windowReady,suppressNormalWindow:window.suppressNormalWindow,onWindow:window.onWindow,onSpeaker:(next,previous)=>gameUi.changeDialogueSpeaker(names,next,previous)
  });
  const voices:number[]=[],waits:number[]=[];
  const gameplay=new GameplayHost({stopBgm:()=>{},voice:async voice=>{
   const cue=resolveNativeVoice(Buffer.from(soundTable),voice);
   assert.ok(assetPaths.has(cue.acbPath)&&assetPaths.has(cue.awbPath));
   voices.push(voice.line);
  }});
  const flash=new NativeLinFlash(owner,g,params,async path=>assetPaths.has(path));
  const portraits=new NativePortraits(owner,g,globals,params,()=>reader.bytes('data/_dat/bustupanm64.bnd'),async path=>{
   const {width,height}=decodeNativeUiTexture(await reader.bytes(path));return {width,height,resource:width};
  });
  const clearScriptUi=()=>contexts.clearForMode({mode:1,modeFlags:1,
   releaseScriptUi:()=>{flash.clear();portraits.clear();dialogue.reset();},texture:id=>owner.releaseNativeTexture(id),ui:id=>owner.releaseWithProtection(id),
   io:()=>assert.fail('Unexpected tentacle return I/O'),call:()=>{}
  });
  let pumpingUi=false;
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const sounds:number[]=[],flags:boolean[]=[],returns:boolean[]=[];
  const mapTable=new NativeMapTable(await reader.bytes('data/_dat/maps64.bnd'));
  const mapTexture=async(file:string)=>{
   const path='data/_tex_pc/'+file,{width,height}=decodeBtx(await reader.bytes(path),path);
   return {width,height};
  };
  const mapResources=new NativeMapResources(path=>reader.bytes(path),row=>mapTexture(row.file),1000,undefined,mapTexture);
  initializeNativeMapCache(b.mapCache);initializeNativeMapWorker(b.mapCache);
  const mapCache=new NativeMapCache<Awaited<ReturnType<typeof mapResources.prepare>>>(b.mapCache,mapTable,{prepare:request=>mapResources.prepare(request)});
  const publisher=new NativeMapPublisher(b.memory,params,{enabled:false});
  let returnQueue:NativeModeQueue;
  let transitionBusy=true,voiceBusy=true,failureSession:ScriptSession|undefined;
  const hooks={
   setSavedFlag:(id:number,set:boolean)=>{assert.equal(id,478);flags.push(set);},stopBgm:(frames:number)=>sounds.push(-frames),cue:(id:number)=>sounds.push(id),
   voiceBusy:()=>voiceBusy,fade:(toBlack:boolean,frames:number)=>{
    if(toBlack)startFadeToColor(b.fade,frames,0,palette);
    else startFadeFromColor(b.fade,frames,0,palette);
   },fadeBusy:()=>!!(b.world.flags&0x400000),transitionBusy:()=>transitionBusy,
   openFailureLin:(ids:readonly [0,0,105],signal:AbortSignal)=>openNativeTentacleFailureLin(contexts,g,ids,signal,()=>{
    failureSession=new ScriptSession(contexts.file,{work:b.game.work,flags:b.game.flags,nativeGlobals:globals,
     host:{suspended:()=>pumpingUi||portraits.pending||flash.blocksDispatch,
      execute:(c,m)=>dialogue.execute(c,m)??flash.execute(c,m)??portraits.execute(c)??fade.execute(c,m)??gameplay.execute(c,m)}},host,load);
    return failureSession;
   },()=>{},delta=>{
    if(dialogue.waiting)waits.push(dialogue.textIndex);
    pumpingUi=(dialogue.waiting||dialogue.revealing)&&dialogue.updateScript(delta,{advance:dialogue.waiting,forceReveal:dialogue.revealing}).hold;
    flash.advance();portraits.advance(delta);
   }),returnToPrevious:(retry:boolean)=>{
    returns.push(retry);
    if(retry)b.world.flags|=0x40;
    returnQueue.request(1,0,1);
   }
  };
  for(const outcome of [2,1] as const){
   b.modeState.submode=2;
   b.game.setScriptCoordinates([69,6,3]);b.game.snapshot();
   b.game.setScriptCoordinates([69,7,3]);
   const mode=await NativeTentaclePresentation.prepare(owner,params,0);mode.enter(2,id=>sounds.push(id));
   const view=new NativeTentacleView(),attacks=mode.createAttacks({inclusive:min=>min});
   const result=new NativeTentacleResult(mode,hooks);
   returnQueue=new NativeModeQueue(b.memory,b.modeState,globals,phase=>{if(phase===6){result.dispose();mode.dispose();}},true,{
    call(address){
     if(address===0x1054c0)publisher.clearForGroup();
     if(address===0xb64d0){mapCache.clearForGroup();mapResources.clearForGroup();}
     if(address===0xa3130)return clearScriptUi();
    },callback(m,s){
     assert.deepEqual([m,s],[1,0]);
     return phase=>{
      if(phase===0)return (async()=>{
       if(b.world.flags&0x40)b.game.restore();
       await contexts.pushOwned(nativeGameEntryScript(b.game.scriptCoordinates,b.aux.modeByte,0));
       const id=nativeInitialMapId(contexts.file,{work:b.game.work,flags:b.game.flags,nativeGlobals:globals,metadata:b.scanMetadata});
       await mapCache.bootstrap(id);
      })();
      if(phase===2){
       const entry=mapCache.buffers[b.mapCache.activeSlot];assert.ok(entry);
       publisher.publish(mapTable.record(entry.id),entry.value);
       b.world.flags&=~0x40;
      }
     };
    },backgroundBusy:()=>false,fadeBusy:()=>!!(b.world.flags&0x400000),soundOwnerPresent:()=>false,screenEffectActive:()=>false,
    retainedPlayerPresent:()=>false,releaseActors:()=>{},releaseTemporarySound:()=>assert.fail(),restorePlayer:()=>assert.fail(),drainMapJobs:()=>true
   });
   const stage=()=>result.stage;
   const tick=(confirm=false)=>{
    result.advance(outcome,32,confirm,view);
    if(result.stage!==-1){
     mode.phase5(view,attacks,clock,result.failureDialogue);owner.advanceDisplayPass(0);owner.advanceDisplayPass(1);
     if(result.failureDialogue&&globals.textDelay>0)globals.textDelay=Math.max(0,globals.textDelay-32);
    }
    fade.advance(32);
   };
   if(outcome===2){
    for(let i=0;i<480&&stage()!==3;i++)tick();
    assert.equal(stage(),3);assert.deepEqual(flags,[false,true]);
    assert.deepEqual(sounds,[42,-24,455,1026]);
    tick(true);
    for(let i=0;i<480&&stage()!==28;i++)tick();
    assert.equal(stage(),28);assert.equal(owner.records.filter(Boolean).length,sharedRecords+7);
    tick();assert.deepEqual(returns,[]);
    transitionBusy=false;tick();
    assert.deepEqual(returns,[false]);assert.equal(owner.records.filter(Boolean).length,sharedRecords);
   }else{
    for(let i=0;i<480&&stage()!==51;i++)tick();
    assert.equal(stage(),51);
    for(let i=0;i<120;i++)tick();
    assert.equal(stage(),51);assert.equal(host.depth,8);
    voiceBusy=false;tick();tick();await result.settled();
    assert.equal(stage(),53);assert.equal(g.readByte(0x76a195),1);
    assert.deepEqual(contexts.coordinates,[0,0,105]);assert.equal(contexts.execution?.machine,failureSession?.machine);
    tick();assert.equal(failureSession?.machine.pc,25);assert.equal(result.failureDialogue,true);
    assert.equal(b.world.flags&0x400000,0x400000);
    for(let i=0;i<1800&&stage()!==12;i++){
     tick();
     if(i%16===0)await delay(1);else await settleIo();
    }
    assert.equal(stage(),12,`Failure LIN PC ${failureSession?.machine.pc}, phase ${failureSession?.phase}`);
    assert.deepEqual(voices,[202,203,111]);assert.deepEqual(waits,[0,1,2]);
    assert.equal(g.readByte(0x76a195),0);assert.equal(host.depth,8);
    assert.equal(flash.owns(0),false);
    tick(true);
    for(let i=0;i<480&&stage()!==14;i++)tick();
    assert.equal(stage(),14);tick(true);
    for(let i=0;i<480&&stage()!==-1;i++)tick();
    assert.equal(stage(),-1);assert.deepEqual(returns,[false,true]);
   }
   for(let i=0;i<24&&returnQueue.pending;i++){returnQueue.pump(32);await returnQueue.settled();}
   assert.equal(returnQueue.pending,false);
   assert.deepEqual(contexts.coordinates,outcome===2?[69,7,3]:[69,6,3]);
   assert.equal(publisher.active?.id,outcome===2?130:134);
   assert.equal(b.world.flags&0x40,0);
   await clearScriptUi();
   assert.equal(owner.textures.size,sharedTextures);
  }
  // Route the authored selector through the existing mode queue and its phase callbacks.
  const cues:number[]=[],stopped:number[]=[],positions:(number|undefined)[]=[];
  b.modeState.submode=0;b.world.flags=0;
  const input:NativeTentacleInput={device:2,held:0,effective:0,keyboard:0,pointers:[]};
  const mode=new NativeTentacleMode(owner,params,{
   ...hooks,clock:()=>clock,input:()=>input,device:()=>input.device,heartAtlas:()=>0,random:{inclusive:min=>min},
   startBgm:id=>cues.push(id),startCue:id=>{
    cues.push(id);return {playing:()=>cues.length<=2,stop:()=>stopped.push(id)};
   },
   submit:work=>{
    positions.push(work.find(packet=>packet.texture.name.endsWith('/tentacle_cutin.btx'))?.positions[0]);
    owner.advanceDisplayPass(0);
   }
  });
  const queue=new NativeModeQueue(b.memory,b.modeState,globals,()=>{},true,{
   call:address=>address===0xa3130?contexts.pop(0):undefined,
   callback:(m,s)=>{assert.deepEqual([m,s],[1,2]);return phase=>mode.phase(phase);},
   backgroundBusy:()=>false,fadeBusy:()=>false,soundOwnerPresent:()=>false,screenEffectActive:()=>false,retainedPlayerPresent:()=>false,
   releaseActors:()=>{},releaseTemporarySound:()=>assert.fail(),restorePlayer:()=>assert.fail(),drainMapJobs:()=>true
  });
  await contexts.pushOwned([69,7,3]);
  const entry=new ScriptSession(contexts.file,{work:b.game.work,flags:b.game.flags,nativeGlobals:globals,entryOffset:341,
   host:{execute:command=>requestNativeTentacleMode(command,contexts,b.game,queue)}},host,load);
  assert.deepEqual(entry.update(32),{kind:'yield',offset:341,reason:'host-command'});
  assert.deepEqual(b.game.scriptCoordinates,[69,7,3]);
  for(let i=0;i<20&&queue.pending;i++){queue.pump(32);await queue.settled();}
  assert.equal(queue.pending,false);assert.deepEqual(queue.previous,{mode:1,submode:0});assert.equal(host.depth,8);
  for(let i=0;i<165;i++){queue.dispatchPhase(3);queue.dispatchPhase(5);}
  assert.deepEqual(cues,[42,438,439]);assert.deepEqual(stopped,[438]);
  assert.equal(positions[0],894);assert.equal(positions[15],448);assert.equal(positions[164],undefined);
  queue.dispatchPhase(6);assert.deepEqual(stopped,[438,439]);assert.equal(owner.textures.size,sharedTextures);
  publisher.clearForGroup();mapCache.clearForGroup();mapResources.clearForGroup();
  owner.dispose();
 }finally{await reader.close();}
});
test('Steam novel LIN keeps successive lines on the original page and animates the real wait icon',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [chapter,params,flash,ruleBytes,atlas,metrics]=await Promise.all([
   'data/_scr/ha/novel_ch01.pak','data/_dat/params64.bnd','data/_dat/FlashTexUV64.bnd','data/_dat/Font_Rule64.bnd',
   'data/_font/ha/FontNormal.btx','data/_font/ha/FontNormal.table',
  ].map(read));
  const source=nativeUiPak(chapter)[0],raw=decodeLin(source),program=decodeLinInstructions(raw);
  const turn=program.find(c=>c.opcode===0x704c)!;
  const before=program.find(c=>c.nextOffset===turn.offset)!;
  assert.equal(before.opcode,0x700c);
  const fontAtlas=decodeBtx(atlas,'data/_font/ha/FontNormal.btx'),rules=new NativeFontRules(ruleBytes);
  const fonts=new Map([[0,new NativeBitmapFont(metrics,fontAtlas.width,fontAtlas.height)]]);
  const snapshots=[];
  for(const file of [raw,readPreparedLin(prepareLinArtifact(source))]){
   const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   b.modeState.submode=2;
   initializeNativeScriptStorage(b.scriptGlobals);
   const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   g.byte(0x7b931d,3);
   const host=new ScriptTransitionHost({globals:b.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,
    containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(0),records:new Uint8Array(0)})) as never});
   const globals=host.bindGlobals({...b,gameFlags:b.game.gameFlags}),contexts=new NativeScriptContexts(host,globals,read);
   host.commit([0,0,0],file,'load');contexts.attachCurrent(file);
   let uploads=0;
   const {owner,freed}=backend({load:read,texture:async data=>{
    const {width,height}=decodeNativeUiTexture(data);return {width,height,resource:++uploads};
   }});
   const gameUi=new NativeGameUi(owner,b.game,g,new NativeFlashTable(flash),()=>2);
   const fade=new NativeFadeHost(b.fade,readFadePalette(params),b.modeState,globals,()=>{});
   const bgm:number[]=[];
   const gameplay=new GameplayHost({nativeBgm:{memory:b.memory,playing:()=>false,stop:()=>assert.fail('Unexpected novel BGM stop'),
    start:async id=>{bgm.push(id);}
   }});
   const pictures=new NativeLinPictures(owner,3,()=>2,async()=>true,async path=>{
    const {width,height}=decodeBtx(await read(path),path);return {width,height,resource:++uploads};
   },globals);
   const iconId=await owner.load('novel_icon.pak',27),icon=owner.get(iconId),unbind=gameUi.bindScriptDialogueIcon(iconId);
   const waits:Parameters<NativeGameUi<number>['showScriptDialogueIcon']>[]=[];
   let ordinary=0,advances=0;
   const dialogue=new DialogueHost({nativeGlobals:globals,windowState:b.dialogueWindow,scriptText:b.scanMetadata,
    onWindow:()=>ordinary++,onWait:()=>ordinary++,onAdvance:()=>advances++,
    scriptIndicator:{show:(...args)=>{waits.push(args);gameUi.showScriptDialogueIcon(...args);},hide:()=>gameUi.hideScriptDialogueIcon()}
   });
   const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:globals,host:{
    execute:(c,m)=>dialogue.execute(c,m)??pictures.execute(c)??fade.execute(c,m)??gameplay.execute(c,m)
   }},host,read);
   const memory=new DataView(b.memory.buffer);
   const frame=(input={})=>{
    pictures.advance(32);
    if(!dialogue.updateScript(32,input).hold)session.update(32);
    assert.equal(session.phase,'running',session.error);
    const page=dialogue.scriptPresentation;
    if(globals.textDelay>0)globals.textDelay=Math.max(0,globals.textDelay-32);
    else if(dialogue.active&&page){
     const layout=layoutNativeDialogue(page.sourceText,rules,fonts,nativeScriptDialogueOrigin(page,rules,fonts,960));
     commitNativeDialogueCursor(memory,[layout.endX*16,layout.endY*16],32);
    }
    const work=owner.advanceDisplayPass(0).concat(owner.advanceDisplayPass(1));
    fade.advance(32);
    return work;
   };
   try{
    frame();
    await pictures.settled();
    let centered=false,iconWork=0,previousLines=0;
    for(let tick=0;tick<400&&session.machine.pc!==turn.offset;tick++){
     const page=dialogue.scriptPresentation;
     if(page?.centerSource){
      const {x}=nativeScriptDialogueOrigin(page,rules,fonts,960);
      assert.ok(x>87);centered=true;
     }
     previousLines=Math.max(previousLines,page?.sourceText.split('\n').length??0);
     if(dialogue.waiting)frame({advance:true});
     else frame();
    }
    assert.equal(session.machine.pc,turn.offset);
    assert.equal(contexts.pc,turn.offset);
    assert.equal(dialogue.waitTicks,32);
    assert.equal(dialogue.waiting,true);
    assert.equal(globals.scriptFlags&0x30,0x30);
    assert.ok(centered&&previousLines>1);
    assert.deepEqual(waits.at(-1),[true,true,true]);
    assert.equal(icon.bytes[3],1);
    assert.equal(icon.v.getFloat32(60,true),896);
    assert.equal(icon.v.getFloat32(64,true),480);
    for(let tick=0;tick<5;tick++)iconWork+=frame({advanceHeld:true,advance:true}).filter(q=>icon.textures.includes(q.texture!)).length;
    assert.ok(iconWork>0);
    assert.equal(dialogue.waiting,true);
    assert.equal(dialogue.waitTicks,0);
    assert.equal(session.machine.pc,turn.offset);
    frame();
    assert.equal(globals.scriptFlags&0x30,0x10);
    frame({advance:true});
    assert.equal(icon.bytes[3],0);
    assert.equal(dialogue.waiting,false);
    assert.equal(session.machine.pc,turn.offset);
    assert.equal(dialogue.active,true);
    assert.ok(dialogue.text.length>0);
    frame();
    assert.equal(session.machine.pc,turn.nextOffset);
    assert.equal(b.scanMetadata.page,1);
    assert.equal(dialogue.scriptPresentation?.sourceText,'');
    assert.equal(ordinary,0);
    assert.ok(advances>0);
    const second=program.find(c=>c.offset===368)!;
    for(let tick=0;tick<300&&session.machine.pc!==second.nextOffset;tick++){
     frame(dialogue.waiting?{advance:true}:{forceReveal:true});
     await Promise.resolve();
    }
    assert.equal(session.machine.pc,second.nextOffset);
    assert.equal(b.scanMetadata.page,3);
    assert.equal(dialogue.revealing,true);
    assert.ok(dialogue.scriptPresentation?.sourceText===file.texts[3]);
    frame({forceReveal:true});
    assert.ok(dialogue.scriptPresentation?.sourceText===(file.texts[3]!+file.texts[4]!));
    assert.deepEqual(bgm,[24]);
    snapshots.push({pc:session.machine.pc,advances,iconWork,previousLines,waits});
    owner.release(iconId);
    assert.equal(await owner.load('novel_icon.pak',27),iconId);
    const replacement=owner.get(iconId);
    replacement.visible(true);
    const previousX=replacement.v.getFloat32(60,true);
    gameUi.showScriptDialogueIcon(true,true,true);
    unbind();
    assert.equal(replacement.bytes[3],1);
    assert.equal(replacement.v.getFloat32(60,true),previousX);
   }finally{
    dialogue.reset();pictures.clear();await pictures.settled();
    unbind();owner.release(iconId);await contexts.pop();gameUi.dispose();owner.dispose();
   }
   assert.equal(owner.textures.size,0);
   assert.equal(freed.length,uploads);
  }
  assert.deepEqual(snapshots[0],snapshots[1]);
 }finally{await reader.close();}
});
test('Steam novel mode uses the shared mode queue, advances the actual PAK and resumes an authored wait',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const read=(path:string)=>reader.bytes(path);
  const [params,flash,chapter]=await Promise.all([
   'data/_dat/params64.bnd','data/_dat/FlashTexUV64.bnd','data/_scr/ha/novel_ch01.pak',
  ].map(read));
  const [first,second]=nativeUiPak(chapter).map(decodeLin);
  const bookmark:NativeNovelBookmark={chapter:1,member:0,page:3,line:2,picture:0,bgm:24};
  for(const saved of [undefined,bookmark]){
   const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   b.modeState.submode=1;initializeNativeScriptStorage(b.scriptGlobals);
   const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   g.byte(0x7b931d,3);
   [40,1,0].forEach((id,i)=>g.word(0x7b972c+2*i,id));
   const transition=new ScriptTransitionHost({globals:b.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,
    containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(0),records:new Uint8Array(0)})) as never});
   const globals=transition.bindGlobals({...b,gameFlags:b.game.gameFlags}),contexts=new NativeScriptContexts(transition,globals,read);
   let uploads=0,geometry=0,chapterReads=0;
   const uiAudio:NativeUiAudioAction[]=[];
   const {owner,freed}=backend({load:read,timelineAudio:action=>uiAudio.push(action),texture:async bytes=>{
    const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++uploads};
   }});
   const gameUi=new NativeGameUi(owner,b.game,g,new NativeFlashTable(flash),()=>2);
   const pictures=new NativeLinPictures(owner,3,()=>2,async()=>true,async path=>{
    const {width,height}=decodeBtx(await read(path),path);return {width,height,resource:++uploads};
   },globals);
   const dialogue=new DialogueHost({nativeGlobals:globals,windowState:b.dialogueWindow,scriptText:b.scanMetadata,
    scriptIndicator:{show:(...args)=>gameUi.showScriptDialogueIcon(...args),hide:()=>gameUi.hideScriptDialogueIcon()}
   });
   const palette=readFadePalette(params),fade=new NativeFadeHost(b.fade,palette,b.modeState,globals,()=>{});
   const effects:number[]=[],voices:number[]=[];
   const portraits=new NativePortraits(owner,g,globals,params,()=>read('data/_dat/bustupanm64.bnd'),async()=>assert.fail('Unexpected portrait load in novel'));
   const gameplay=new GameplayHost({nativeBgm:{memory:b.memory,playing:()=>true,stop:()=>{},start:async()=>{}},
    effects:{play:id=>effects.push(id),stop:()=>effects.push(255)},voice:async voice=>{voices.push(voice.line);}
   });
   const clearLin=()=>contexts.clearForMode({mode:b.modeState.mode,modeFlags:0,
    releaseScriptUi:()=>{dialogue.reset();pictures.clear();portraits.clear();},texture:id=>owner.releaseNativeTexture(id),ui:id=>owner.releaseWithProtection(id),
    io:()=>assert.fail('Unexpected native script I/O'),call:()=>{},
   });
   let menu:{up?:boolean;down?:boolean;confirm?:boolean}={};
   const restored:NativeNovelBookmark[]=[],titlePhases:number[]=[],members:string[]=[];
   const title=(phase:number)=>{titlePhases.push(phase);};
   const mode=new NativeNovelMode(owner,gameUi,contexts,dialogue,{work:b.game.work,flags:b.game.flags,nativeGlobals:globals,metadata:b.scanMetadata},{
    read:path=>{chapterReads++;return read(path);},delta:()=>32,gameFlags:b.game.gameFlags,readMenu:()=>{const input=menu;menu={};return input;},
    readDialogue:()=>({forceReveal:true,skipWait:true}),
    makeSession:entryOffset=>{
     const position=mode.status!;
     members.push(position.chapter+'/'+position.member);
     return new ScriptSession(contexts.file,{entryOffset,work:b.game.work,flags:b.game.flags,nativeGlobals:globals,
      host:{execute:(c,m)=>dialogue.execute(c,m)??pictures.execute(c)??portraits.execute(c)??fade.execute(c,m)??gameplay.execute(c,m)??
       executeNativeLinTeardown(c,portraits,pictures),teardown:clearLin},
     },transition,read);
    },
    clearLin,advanceScriptUi:delta=>{pictures.advance(delta);portraits.advance(delta);},advanceScriptTimers:()=>{},
    stage:(delta,glyphs)=>{
     if(glyphs)commitNativeDialogueCursor(new DataView(b.memory.buffer),[16,32],delta);
     geometry+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length+pictures.work().length;
    },
    startFade:()=>startFadeToColor(b.fade,30,0,palette,true),reveal:()=>startFadeFromColor(b.fade,30,0,palette),
    fadeBusy:()=>!!(b.world.flags&0x400000),fadedOut:()=>!!(b.world.flags&0x800000),cue:()=>{},menuMusic:()=>{},
    stopMenuMusic:async()=>{},entryVoice:async()=>{},
    requestTitle:()=>queue.request(0,1,6),bookmark:()=>saved,async restoreMedia(mark){
     restored.push(mark);
     await pictures.restoreNovelBackdrop(mark.picture);
    },
   });
   const queue=new NativeModeQueue(b.memory,b.modeState,globals,title,true,{
    call:address=>{if(address===0xa3130)return clearLin();},
    callback:(modeId,submode)=>modeId===0&&submode===2?phase=>mode.phase(phase):title,
    backgroundBusy:()=>false,fadeBusy:()=>false,soundOwnerPresent:()=>false,screenEffectActive:()=>false,retainedPlayerPresent:()=>false,
    releaseActors:()=>{},releaseTemporarySound:()=>assert.fail('Unexpected sound teardown'),restorePlayer:()=>assert.fail('Unexpected player restore'),
    drainMapJobs:()=>true,
   });
   const settleQueue=async()=>{
    for(let tick=0;queue.pending&&tick<40;tick++){queue.pump(32);await queue.settled();}
    assert.equal(queue.pending,false);
   };
   const frame=async()=>{
    queue.dispatchPhase(3);queue.dispatchPhase(5);fade.advance(32);
    await mode.settled();await pictures.settled();await mode.session?.settled();
   };
   try{
    queue.request(0,2,0);await settleQueue();
    assert.equal(b.game.gameFlags.flags&0x41,0x40);
    for(let i=0;i<160&&mode.status?.stage==='menu';i++){menu={confirm:true};await frame();}
    assert.equal(mode.status?.stage,'opening');
    for(let i=0;i<160&&!mode.session;i++)await frame();
    assert.equal(mode.status?.stage,'reading');
    const initial=mode.session!;
    assert.equal(contexts.execution?.machine,initial.machine);
    assert.equal(initial.machine.file.bytecodeEnd,first.bytecodeEnd);
    assert.deepEqual(b.game.scriptCoordinates,[40,1,0]);
    assert.equal(chapterReads,1);
    if(saved){
     assert.equal(contexts.pc,372);
     assert.equal(b.scanMetadata.page,3);
     assert.ok(dialogue.sourceText===first.texts[3]!+first.texts[4]!);
     assert.deepEqual(restored,[saved]);
     await frame();
     assert.equal(contexts.pc,372);
     for(let i=0;i<36&&!dialogue.waiting;i++)await frame();
     assert.equal(dialogue.waiting,true);
     assert.equal(contexts.pc,374);
    }else{
     assert.equal(contexts.pc,first.bytecodeOffset);
     for(let i=0;i<3000&&mode.status?.member===0;i++)await frame();
     assert.equal(mode.status?.member,1);
     assert.equal(initial.phase,'returned');
     assert.equal(contexts.execution?.machine,mode.session?.machine);
     assert.equal(mode.session?.machine.file.bytecodeEnd,second.bytecodeEnd);
     assert.equal(contexts.pc,second.bytecodeOffset);
     assert.equal(chapterReads,1);
     assert.deepEqual(restored,[]);
     assert.ok(effects.length>0);
     for(let i=0;i<24000&&mode.status?.stage!=='menu';i++)await frame();
     assert.equal(mode.status?.stage,'menu');
     assert.deepEqual(members,['1/0','1/1','1/2','2/0','2/1','3/0','3/1','3/2','4/0','4/1','5/0','5/1','5/2']);
     assert.equal(chapterReads,5);
     assert.ok(voices.length>0);
    }
    assert.ok(geometry>0);
    assert.ok(uiAudio.length>0);
    queue.request(0,1,6);await settleQueue();
    assert.deepEqual(titlePhases,[6,0,1,2]);
    assert.equal(transition.depth,8);
    assert.equal(b.game.gameFlags.flags&0x40,0);
    assert.equal(owner.records.filter(Boolean).length,0);
    assert.equal(owner.textures.size,0);
    assert.equal(uploads,freed.length);
   }finally{await mode.dispose();pictures.clear();gameUi.dispose();owner.dispose();}
  }
 }finally{await reader.close();}
});
test('Steam chapter judgment uses PARAMS64, the saved grade and the actual LLFS task lifetime',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [params,script]=await Promise.all(['data/_dat/params64.bnd','data/_scr/ha/e52_004_001.lin'].map(path=>reader.bytes(path)));
  const command=decodeLinInstructionAt(decodeLin(script),1110);
  assert.equal(command.opcode,0x7030);assert.deepEqual([...command.operands.slice(0,2)],[0,0x27]);
  const {game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  for(let chapter=1;chapter<5;chapter++)game.publishChapterGrade(chapter,chapter%3,0);
  game.work[7]=1;game.work[26]=12;game.work[27]=5;
  game.flags[32]=0x15;
  assert.deepEqual(readNativeChapterJudgment(params,game,0),{chapter:0,difficulty:0,missions:12,missionScore:5,retries:0,hiddenKids:3,total:260,grade:0});
  game.nativeBoot.counter0=15;
  assert.equal(readNativeChapterJudgment(params,game,0).grade,1);
  assert.equal(readNativeChapterJudgment(params,game,0).retries,15);
  game.nativeBoot.counter0=4;
  const cues:number[]=[],trophies:number[]=[],decoded:number[]=[],fades:number[][]=[];
  let confirm=false,busy=true,continued=false;
  const {owner,freed}=backend({load:path=>reader.bytes(path),texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);decoded.push(decoded.length+1);return {width,height,resource:decoded.length};
  }});
  const setup={difficulty:()=>0,device:()=>3,recordTrophy:(id:number)=>trophies.push(id),cue:(id:number)=>cues.push(id),
   delta:()=>32,confirm:()=>confirm,startFade:(duration:number,palette:number)=>fades.push([duration,palette]),fadeBusy:()=>busy};
  const judgment=new NativeChapterJudgment(owner,game,params,setup),stack=new NativeTaskStack(16,game);
  await judgment.prepare();
  assert.equal(game.work[31],0);assert.equal(game.chapterBest(0,0),4);assert.deepEqual(trophies,[0x1d,0x1e]);
  assert.equal(decoded.length,11);
  assert.deepEqual(reader.sources.slice(-3).map(source=>source.path),NATIVE_CHAPTER_RESULT_RESOURCES.map(([name,kind])=>nativeFlashResourcePath(name,kind,3)));
  const resources=judgment.commentaryResources();
  assert.deepEqual([resources.talk.v.getInt16(56,true),resources.bonus.v.getInt16(56,true)],[40,80]);
  judgment.queue(stack,phase=>{if(phase===1){continued=true;stack.pop();}return 0;});
  let quads=0;
  const tick=()=>{stack.pump();quads+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;};
  for(let i=0;i<45;i++)tick();assert.deepEqual(cues,[37]);tick();assert.deepEqual(cues,[37,38]);
  for(let i=46;i<=158;i++)tick();assert.deepEqual(cues,[37,38,38,38,39]);assert.ok(quads>0);
  confirm=true;tick();assert.deepEqual(cues,[37,38,38,38,39,7]);assert.equal(continued,false);
  confirm=false;tick();assert.deepEqual(fades,[[30,10]]);
  for(let i=0;i<180;i++)tick();assert.equal(continued,false);
  busy=false;tick();assert.equal(continued,false);tick();assert.equal(continued,true);
  judgment.dispose();assert.deepEqual(freed,decoded);assert.equal(owner.textures.size,0);
  game.nativeBoot.counter0=15;
  const cancelled=new NativeChapterJudgment(owner,game,params,setup),loading=cancelled.prepare();
  cancelled.dispose();await assert.rejects(loading,/cancelled/);
  assert.equal(game.work[31],0);assert.equal(game.chapterBest(0,0),4);assert.equal(owner.textures.size,0);
  const failed=backend({load:path=>path.endsWith('result_bonus_window.pak')?Promise.reject(Error('missing result bonus')):reader.bytes(path)});
  await assert.rejects(new NativeChapterJudgment(failed.owner,game,params,setup).prepare(),/missing result bonus/);
  assert.equal(failed.freed.length,9);assert.equal(failed.owner.textures.size,0);assert.equal(game.work[31],0);
 }finally{await reader.close();}
});
test('Steam result mode runs actual commentary entry and returns through the chapter save prompt',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  initializeNativeScriptStorage(b.scriptGlobals);b.modeState.mode=1;b.game.work[7]=1;
  const [params,strings,flashTable,fontRules,maps]=await Promise.all(['params64','strings64','FlashTexUV64','Font_Rule64','maps64'].map(file=>reader.bytes('data/_dat/'+file+'.bnd')));
  const host=new ScriptTransitionHost({globals:b.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,
   containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(0),records:new Uint8Array(0)})) as never});
  const load=(name:string)=>reader.bytes('data/_scr/ha/'+name),globals=host.bindGlobals({...b,gameFlags:b.game.gameFlags});
  const contexts=new NativeScriptContexts(host,globals,load);
  const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const assets=new Set(reader.index.assets.map(a=>a.path));
  const {owner}=backend({load:path=>reader.bytes(path),texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:width};
  }});
  const flash=new NativeLinFlash(owner,g,params,async path=>assets.has(path));
  const gameUi=new NativeGameUi(owner,b.game,g,new NativeFlashTable(flashTable),()=>2);
  initializeNativeUiStaticState(g);
  gameUi.bindChoice({lock:()=>assert.fail('Chapter save must not pause play mode'),hud:()=>assert.fail(),interruptCamera:()=>assert.fail(),captureReady:()=>assert.fail(),sound:()=>{}});
  const rules=new NativeFontRules(fontRules),savePrompt=readNativeChapterSavePrompt(strings,3);
  const mapTable=new NativeMapTable(maps),mapTexture=async(file:string)=>{
   const path='data/_tex_pc/'+file,t=decodeBtx(await reader.bytes(path),path);
   return {width:t.width,height:t.height};
  };
  const resources=new NativeMapResources(path=>reader.bytes(path),row=>mapTexture(row.file),1000,undefined,mapTexture);
  initializeNativeMapCache(b.mapCache);initializeNativeMapWorker(b.mapCache);
  const mapCache=new NativeMapCache<Awaited<ReturnType<typeof resources.prepare>>>(b.mapCache,mapTable,{prepare:request=>resources.prepare(request)});
  const publisher=new NativeMapPublisher(b.memory,params,{enabled:false});
  let confirm=false,oldModeReleased=false,staged=0;
  let move=0,nextMap:number|undefined;
  const judgment=new NativeChapterJudgment(owner,b.game,params,{
   difficulty:()=>0,device:()=>3,recordTrophy:id=>g.recordTrophy(id),cue:()=>{},delta:()=>32,confirm:()=>confirm,startFade:()=>{},fadeBusy:()=>false,
  });
  const result=new NativeChapterResultMode(judgment,contexts,flash,g,{
   delta:()=>32,createSession:()=>new ScriptSession(contexts.file,{work:b.game.work,flags:b.game.flags,nativeGlobals:globals,
    host:{execute:(c,m)=>flash.execute(c,m),suspended:()=>flash.blocksDispatch}},host,load),
   advanceScriptUi:()=>{flash.advance();gameUi.updateChoice(32,{advance:confirm,choiceDirection:move});},
   advanceScriptTimers:()=>{},stage:()=>{staged+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;},
   startFade:()=>{},fadeBusy:()=>false,reveal:()=>{},
   prepareSaveUi:()=>gameUi.prepareChoice(),openSaveUi:complete=>gameUi.openChapterSaveChoice(savePrompt.prompt,savePrompt.options,complete),
   releaseSaveUi:()=>gameUi.releaseChoice(),publishCompletion:()=>b.game.prepareChapterCompletion(),
   beginSave:()=>assert.fail('Declining saves must not enter 098300'),requestPlay:()=>queue.request(1,0,5),
  });
  const queue:NativeModeQueue=new NativeModeQueue(b.memory,b.modeState,globals,phase=>{if(phase===6)oldModeReleased=true;},true,{
   call(address){if(address===0xa3130)assert.equal(host.depth,8);},callback(mode,submode){
    assert.equal(mode,1);
    if(submode===3)return phase=>result.phase(phase);
    assert.equal(submode,0);
    return async phase=>{
     if(phase===2){
      const entry=mapCache.buffers[b.mapCache.activeSlot];assert.ok(entry);
      publisher.publish(mapTable.record(entry.id),entry.value);
     }
     if(phase!==0)return;
     assert.deepEqual(queue.previous,{mode:1,submode:3});
     await contexts.pushOwned(nativeGameEntryScript(b.game.scriptCoordinates,b.aux.modeByte,0));
     const init={work:b.game.work,flags:b.game.flags,nativeBoot:b.game.nativeBoot,chaserSlots:b.game.chaserSlots,nativeGlobals:globals};
     const prelude=new ScriptSession(contexts.file,{...init,host:{execute:c=>b.game.executeChapterReset(c,0)}},host,load);
     assert.equal(prelude.update(32)?.offset,5260);
     nextMap=nativeInitialMapId(contexts.file,{...init,metadata:b.scanMetadata});
     await mapCache.bootstrap(nextMap);
    };
   },
   backgroundBusy:()=>false,fadeBusy:()=>false,soundOwnerPresent:()=>false,screenEffectActive:()=>false,retainedPlayerPresent:()=>false,
   releaseActors:()=>{},releaseTemporarySound:()=>assert.fail(),restorePlayer:()=>assert.fail(),drainMapJobs:()=>true,
  });
  await contexts.pushOwned([52,4,1]);
  assert.ok(isNativeChapterJudgment(decodeLinInstructionAt(contexts.file,1110)));
  await contexts.pop(0);queue.request(1,3,0x86);
  for(let i=0;i<20&&queue.pending;i++){queue.pump(32);await queue.settled();}
  assert.ok(!queue.pending&&oldModeReleased);
  for(let i=0;i<48;i++){queue.dispatchPhase(3);queue.dispatchPhase(5);}
  assert.ok(staged>0);assert.equal(host.depth,8);
  confirm=true;queue.dispatchPhase(3);confirm=false;
  for(let i=0;i<180&&!result.session;i++){queue.dispatchPhase(3);queue.dispatchPhase(5);await result.settled();}
  assert.deepEqual(contexts.coordinates,[0,0,102]);assert.equal(g.readByte(0x76a195),1);
  assert.equal(contexts.execution?.machine,result.session?.machine);assert.equal(contexts.pc,16);
  queue.dispatchPhase(3);assert.equal(result.lastEvent?.kind,'yield');assert.equal(result.lastEvent?.offset,20);
  assert.equal(contexts.borrowed,true);
  queue.dispatchPhase(3);assert.equal(result.lastEvent?.offset,32);assert.equal(g.readDword(0x76a0f0),1014);
  // Supply the completed commentary boundary for this focused result-mode continuation check.
  flash.clear();while(host.depth<8)await contexts.pop(0);
  const tick=()=>{queue.dispatchPhase(3);queue.dispatchPhase(5);};
  for(let i=0;i<180&&gameUi.choiceStatus?.phase!=='waiting';i++)tick();
  assert.equal(gameUi.choiceStatus?.phase,'waiting');assert.equal(gameUi.choiceCapture,undefined);
  assert.deepEqual(gameUi.choiceText(rules).map(row=>[row.sourceText,row.bucket]),[savePrompt.prompt,...savePrompt.options].map(source=>[source,4097]));
  assert.equal(g.readByte(0x76a195),0);assert.deepEqual(b.game.scriptCoordinates,[0,0,0]);assert.equal(b.aux.modeByte,2);
  move=1;tick();move=0;assert.equal(gameUi.choiceStatus?.selected,1);
  confirm=true;tick();confirm=false;
  for(let i=0;i<180&&!queue.pending;i++)tick();
  assert.ok(queue.pending);
  for(let i=0;i<20&&queue.pending;i++){queue.pump(32);await queue.settled();}
  assert.ok(!queue.pending);assert.equal(owner.textures.size,0);
  assert.equal(scriptName(contexts.coordinates),'e00_000_002.lin');assert.equal(nextMap,157);
  assert.equal(publisher.active?.id,157);assert.ok(publisher.active.geometry.primitives.length>0);
  assert.equal(b.game.work[7],2);assert.equal(b.game.nativeBoot.playerModelId,1);assert.deepEqual([...b.game.chaserSlots],[4,0]);
  assert.equal(b.game.flags[63]>>>22&3,3);assert.equal(new DataView(b.game.bytes.buffer,b.game.bytes.byteOffset).getInt16(0x634,true),-1);
  while(host.depth<8)await contexts.pop(0);
 }finally{await reader.close();}
});
test('Steam 7030/26 opens the authored kill list, scrolls, and commits its selection through the archive owner',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),read=(name:string)=>reader.bytes(name);
 const [lin,params,fontRules,metrics,atlas]=await Promise.all([
  'data/_scr/ha/e59_000_002.lin','data/_dat/params64.bnd','data/_dat/Font_Rule64.bnd','data/_font/ha/FontNormal.table','data/_font/ha/FontNormal.btx',
 ].map(read));
 const fontTexture=decodeBtx(atlas,'data/_font/ha/FontNormal.btx');
 const fonts=new Map([[0,new NativeBitmapFont(metrics,fontTexture.width,fontTexture.height)]]),rules=new NativeFontRules(fontRules);
 try{
  for(const [i,file] of [decodeLin(lin),readPreparedLin(prepareLinArtifact(lin))].entries()){
   const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const {owner,freed}=backend({load:read,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),texture:upload,textureLifetime:'managed'});
   let serial=0,entered=false,pendingImage:Promise<void>|undefined;
   async function upload(payload:Uint8Array){const {width,height}=decodeNativeUiTexture(payload);return {width,height,resource:++serial};}
   const cue:number[]=[],phases:(number|null)[]=[],rewards:number[]=[];
   const archive=new NativeArchiveReader(owner,b.game,3,{
    read,texture:()=>Promise.reject(Error('Unexpected loose kill-list illustration')),
    packedTexture:async source=>{await pendingImage;return upload(source);},
    fade:b.fade,palette:readFadePalette(params),device:()=>2,cue:id=>cue.push(id),
    enter:()=>{entered=true;return ()=>{entered=false;};},acquire:()=>assert.fail('Selection must not award an archive item'),
    closeEntry:()=>rewards.push(...b.game.killListRewards()),selectionPhase:value=>phases.push(value),
   });
   const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host:{execute:c=>archive.execute(c)}});
   const pc=3928,command=decodeLinInstructionAt(file,pc);
   const tick=(input={confirm:false,cancel:false,direction:0,up:false,down:false,downHeld:false})=>{
    archive.advance(()=>input,32);advanceFade(b.fade,32);
    if(i===1){archive.advanceEventUi();return archive.eventWork();}
    return owner.advanceDisplayPass(0).concat(owner.advanceDisplayPass(1));
   };
   const flag=(id:number)=>{b.game.flags[id>>>5]|=1<<(id&31);};
   for(let id=0;id<11;id++){flag(1080+id);flag(1065+id);}
   flag(1050);b.game.work[6]=77;
   const open=async()=>{
    vm.enterBorrowed(pc);assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,command.nextOffset);
    assert.equal(archive.blocksDispatch,true);assert.equal(b.game.work[6],77);
    await archive.settled();
    for(let n=0;n<90&&!owner.records.some(r=>r?.phase==='ready'&&r.bytes[3]&&r.names.has('p_file_img_kill'));n++){
     tick();await archive.settled();
    }
    const window=archive.text();assert.equal(window.length,8);
    assert.ok(window.every(row=>row.baseRule===61&&row.opacity===1&&layoutNativeDialogue(row.sourceText,rules,fonts,row).glyphs.length>0));
    const geometry=tick();
    assert.ok(geometry.some(q=>q.texture?.name?.endsWith('#0')));
    assert.ok(entered);
    return window;
   };
   try{
    const original=await open();
    if(i===0){
     tick({confirm:true,cancel:false,direction:0,up:false,down:false,downHeld:false});
     assert.equal(cue.at(-1),0);assert.equal(b.game.work[6],77);assert.equal(archive.pending,true);
     for(let id=1;id<=9;id++){
      tick({confirm:false,cancel:false,direction:0,up:false,down:true,downHeld:true});await archive.settled();
      const work=tick();assert.ok(work.some(q=>q.texture?.name?.endsWith('#'+id)));
     }
     assert.notEqual(archive.text()[0].sourceText,original[0].sourceText);
     tick({confirm:true,cancel:false,direction:0,up:false,down:false,downHeld:false});
     assert.equal(b.game.work[6],9);assert.deepEqual(b.game.killListStatus(9),{acquired:true,selected:true,unread:false});
    }else{
     tick({confirm:false,cancel:true,direction:0,up:false,down:false,downHeld:false});
     assert.equal(b.game.work[6],-1);assert.deepEqual(b.game.killListStatus(9),{acquired:true,selected:false,unread:true});
    }
    for(let n=0;n<60&&archive.blocksDispatch;n++)tick();
    assert.equal(archive.blocksDispatch,false);assert.equal(owner.textures.size,0);assert.equal(entered,false);
    assert.deepEqual(phases,[2,5]);assert.deepEqual(rewards,[0x15]);assert.equal(b.fade.direction,0);
    b.game.work[6]=77;
    b.fade.worldFlags=0;b.fade.rate=0;
    await open();
    let finishImage!:()=>void;
    pendingImage=new Promise(resolve=>{finishImage=resolve;});
    tick({confirm:false,cancel:false,direction:0,up:false,down:true,downHeld:true});
    archive.clear();finishImage();await archive.settled();
    assert.equal(owner.textures.size,0);assert.equal(entered,false);assert.equal(phases.at(-1),null);
    assert.equal(b.game.work[6],77);assert.equal(freed.length,serial);
   }finally{archive.clear();owner.dispose();}
  }
 }finally{await reader.close();}
});
test('Steam 7019 advances under the suppression flag without publishing an open protected window',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 let uploaded=0;
 const {owner}=backend({resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path),
  texture:async source=>{const {width,height}=decodeNativeUiTexture(source);return {width,height,resource:++uploaded};}});
 try{
  const flash=new NativeFlashTable(await reader.bytes('data/_dat/FlashTexUV64.bnd'));
  const playback=new NativeGameUi(owner,b.game,g,flash,()=>2).eventDialoguePlayback();
  const source=await reader.bytes('data/_scr/ha/e00_000_200.lin');
  await owner.prepareGlobals();
  owner.initializeRootLinUi();
  const record=owner.get(owner.protectedHandles[0]);
  for(const file of [decodeLin(source),readPreparedLin(prepareLinArtifact(source))]){
   const command=decodeLinInstructions(file).find(c=>c.opcode===0x7019&&c.operands[0]===1);
   assert.ok(command);
   const checks:boolean[]=[],opens:boolean[]=[];
   const dialogue=new DialogueHost({windowState:b.dialogueWindow,
    suppressNormalWindow:playback.suppressNormalWindow,
    windowReady:()=>{checks.push(true);return playback.windowReady();},
    onWindow:open=>{opens.push(open);playback.onWindow(open);}});
   const enter=()=>new LinMachine(file,{entryOffset:command.offset,work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host:dialogue});
   g.dword(0x7ebba4,0x40000000);
   const before=record.v.getUint32(128,true),suppressed=enter();
   assert.equal(suppressed.step().kind,'yield');assert.equal(suppressed.pc,command.nextOffset);
   assert.equal(b.dialogueWindow.open,false);assert.equal(b.dialogueWindow.openingTicks,640);
   assert.equal(record.v.getUint32(128,true),before);
   assert.deepEqual(checks,[]);assert.deepEqual(opens,[]);
   g.dword(0x7ebba4,0);
   const normal=enter();
   assert.equal(normal.step().kind,'yield');assert.equal(normal.pc,command.nextOffset);
   assert.equal(b.dialogueWindow.open,true);
   assert.deepEqual(checks,[true]);assert.deepEqual(opens,[true]);
   assert.equal(record.movie.frames[record.v.getUint32(128,true)].label,'fl_in');
   playback.onWindow(false);
   dialogue.reset();
  }
 }finally{owner.dispose();await reader.close();}
});
test('Steam 700C submits both protected indicators and observes native auto timing and voice completion',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 let uploaded=0;
 const {owner,freed}=backend({resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path),
  texture:async source=>{const {width,height}=decodeNativeUiTexture(source);return {width,height,resource:++uploaded};}});
 try{
  const flash=new NativeFlashTable(await reader.bytes('data/_dat/FlashTexUV64.bnd'));
  const gameUi=new NativeGameUi(owner,b.game,g,flash,()=>2),playback=gameUi.eventDialoguePlayback();
  await owner.prepareGlobals();owner.initializeRootLinUi();
  const record=owner.get(owner.protectedHandles[4]),texture=record.textures[0];
  const file=decodeLin(await reader.bytes('data/_scr/ha/e00_020_100.lin'));
  const commands=decodeLinInstructions(file),command=commands.find(c=>c.opcode===0x700c)!;
  let voiced=true,automatic=false,advances=0;
  const auto=owner.get(owner.protectedHandles[3]);
  const label=(resource:NativeUiResource<number>)=>resource.movie.frames[resource.v.getUint32(128,true)].label;
  const host=new DialogueHost({windowState:b.dialogueWindow,onWait:()=>owner.transitionDialogueIndicator(true),
   onAdvance:()=>{advances++;if(!automatic)owner.transitionDialogueIndicator(false);},
   autoAdvance:{enabled:()=>automatic,allowed:()=>true,voiceBusy:()=>voiced,toggle:()=>{
    automatic=!automatic;
    owner.transitionDialogueIndicator(automatic,true);owner.transitionDialogueIndicator(!automatic);
   }}});
  const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host});
  assert.deepEqual(host.execute(command,vm),{yield:true});
  assert.equal(record.movie.frames[record.v.getUint32(128,true)].label,'fl_in');
  let submitted=0;
  for(let i=0;i<16;i++){
   playback.advanceUiPlayback();playback.stageUiGeometry(work=>{
    submitted+=work.filter(quad=>quad.bucket===4105&&quad.texture===texture).length;
   });
  }
  assert.ok(submitted>0);
  assert.equal(host.updateScript(32,{advance:true}).hold,true);
  assert.equal(record.movie.frames[record.v.getUint32(128,true)].label,'fl_out');
  assert.equal(owner.get(record.id).textures[0],texture);
  assert.equal(advances,1);
  const text=commands.find(c=>c.opcode===0x7001)!;
  const sourceText=file.texts[text.operands[0]*256+text.operands[1]]!;
  const revealTicks=32*sourceText.replace(/<CLT[^>]*>/g,'\u0001').length;
  const line=b.dialogueWindow.line!;
  host.execute(text,vm);host.updateScript(32,{forceReveal:true});host.execute(command,vm);
  assert.equal(line.revealTicks,revealTicks);
  assert.equal(host.updateScript(32,{toggleAuto:true}).hold,true);
  assert.equal(label(record),'fl_out');assert.equal(label(auto),'fl_in');assert.equal(line.dwellTicks,0);
  let autoWork=0;
  for(let i=0;i<16;i++){
   playback.advanceUiPlayback();playback.stageUiGeometry(work=>{
    autoWork+=work.filter(quad=>quad.bucket===4105&&quad.texture===auto.textures[0]).length;
   });
  }
  assert.ok(autoWork>0);
  for(let i=0;i<(revealTicks+960)/32;i++)assert.equal(host.updateScript(32).hold,true);
  assert.equal(line.dwellTicks,revealTicks+960);
  assert.equal(host.updateScript(32).hold,true);assert.equal(host.canAdvance,true);
  voiced=false;
  assert.equal(host.updateScript(32).hold,true);assert.equal(host.canAdvance,false);assert.equal(advances,2);
  assert.equal(host.updateScript(32).hold,false);
  host.execute(text,vm);host.updateScript(32,{forceReveal:true});host.execute(command,vm);
  assert.equal(host.updateScript(32,{forceReveal:true}).hold,true);
  assert.equal(host.waitTicks,480);assert.equal(host.waiting,true);
  const runtime=new DataView(b.memory.buffer);
  for(let i=0;i<15;i++)commitNativeDialogueCursor(runtime,[0,0],32);
  assert.equal(host.updateScript(32,{forceReveal:true}).hold,true);
  assert.equal(host.waitTicks,480);assert.equal(host.waiting,false);
  assert.equal(host.updateScript(32).hold,false);
  host.execute(text,vm);host.updateScript(32,{forceReveal:true});host.execute(command,vm);
  assert.equal(host.updateScript(32,{forceReveal:true,skipWait:true}).hold,true);
  assert.equal(host.waitTicks,0);assert.equal(host.waiting,false);assert.equal(advances,4);
  assert.equal(host.updateScript(32).hold,false);
  assert.deepEqual(freed,[]);
 }finally{owner.dispose();await reader.close();}
 assert.equal(freed.length,uploaded);
});
test('Steam 7019(2) runs actual result dialogue LIN, LLFS and glyph layout on the common owners',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 const path=nativeFlashResourcePath(NATIVE_RESULT_TALK_FILE,27,3);
 let read:Promise<Uint8Array>|undefined;
 const {owner,freed}=backend({load:name=>read=reader.bytes(name),
  texture:async source=>{const {width,height}=decodeNativeUiTexture(source);return {width,height,resource:1};}});
 try{
  const [source,params,rules,metrics,atlas,kidsMetrics,kidsAtlas]=await Promise.all([
   'data/_scr/ha/e00_000_102.lin','data/_dat/params64.bnd','data/_dat/Font_Rule64.bnd','data/_font/ha/FontNormal.table','data/_font/ha/FontNormal.btx',
   'data/_font/ha/FontKids.table','data/_font/ha/FontKids.btx'
  ].map(name=>reader.bytes(name)));
  const flash=new NativeLinFlash(owner,g,params,async name=>name===path);
  const host=new DialogueHost({windowState:b.dialogueWindow,
   resultWindow:{open:ready=>flash.openResultTalk(ready),close:()=>flash.closeResultTalk()}});
  const file=decodeLin(source),vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host});
  const open=decodeLinInstructionAt(file,5744);
  assert.deepEqual([...open.operands],[2]);
  vm.enterBorrowed(open.offset);
  vm.step();
  assert.equal(vm.pc,open.offset);
  assert.equal(g.readByte(0x7670a4),1);
  assert.equal(host.visible,false);
  // The I/O task owns publication. The VM cannot dispatch while the common task is pending.
  flash.advance();await settleIo();
  assert.ok(read);await read;await settleIo();
  flash.advance();flash.advance();
  assert.equal(flash.blocksDispatch,false);
  const id=g.readDword(0x7670a8),record=owner.get(id),texture=record.textures[0];
  assert.equal(owner.trace.at(-1)?.file,NATIVE_RESULT_TALK_FILE);
  vm.step();
  assert.equal(vm.pc,open.nextOffset);
  assert.equal(host.visible,false);
  assert.equal(flash.blocksDispatch,true);
  let quads=0;
  const tick=()=>{
   flash.advance();host.update(32);
   flash.advanceModalEventUi(false);
   quads+=flash.modalEventWork(false).filter(quad=>quad.bucket===4104&&quad.texture===texture).length;
  };
  for(let i=0;i<30&&flash.blocksDispatch;i++)tick();
  assert.equal(flash.blocksDispatch,false);
  assert.equal(host.visible,true);
  assert.ok(quads>0);
  const origin=flash.resultTalkTextOrigin()!;
  const anchor=record.clipPosition('tx_l_cl60_000')!;
  assert.deepEqual([origin.x,origin.y],anchor.map(Math.trunc));
  while(host.openingTicks)tick();
  const line=decodeLinInstructionAt(file,vm.pc);
  assert.equal(line.opcode,0x7001);
  vm.step();host.updateScript(32,{forceReveal:true});
  const {width,height}=decodeBtx(atlas,'data/_font/ha/FontNormal.btx');
  const kids=decodeBtx(kidsAtlas,'data/_font/ha/FontKids.btx');
  const fontRules=new NativeFontRules(rules),fonts=new Map([
   [0,new NativeBitmapFont(metrics,width,height)],[2,new NativeBitmapFont(kidsMetrics,kids.width,kids.height)]
  ]);
  const style=nativeDialogueSpeakerStyle(params);
  for(const [speaker,id,font] of [[0,1,0],[3,5,2]]){
   const {glyphs}=layoutNativeDialogue(host.sourceText,fontRules,fonts,style(speaker));
   assert.ok(glyphs.length>0&&glyphs.every(glyph=>glyph.rule.id===id&&glyph.font===font));
  }
  const {glyphs}=layoutNativeDialogue(host.sourceText,fontRules,fonts,origin);
  assert.ok(glyphs.length>0);
  assert.ok(glyphs.every(glyph=>glyph.rule.id===60&&glyph.rule.color===fontRules.rule(60,1).color));
  vm.step();
  assert.equal(host.waiting,true);
  host.updateScript(32,{advance:true});host.updateScript(32);
  assert.equal(host.waiting,false);
  host.execute(decodeLinInstructionAt(file,5760),vm);
  host.updateScript(32,{forceReveal:true});
  const multiLine=layoutNativeDialogue(host.sourceText,fontRules,fonts,origin);
  const lineY=[...new Set(multiLine.glyphs.map(glyph=>glyph.y))];
  assert.ok(lineY.length>1);
  assert.ok(lineY.slice(1).every((y,i)=>y-lineY[i]===37.3125));
  const close=decodeLinInstructionAt(file,5779);
  assert.deepEqual(host.execute(close,vm),{yield:true});
  assert.equal(host.visible,false);assert.equal(g.readByte(0x7670a4),0);
  assert.equal(owner.get(id).textures[0],texture);
  for(let i=0;i<40&&flash.blocksDispatch;i++)tick();
  assert.equal(flash.blocksDispatch,false);
  assert.equal(g.readDword(0x7670a8),0);
  assert.equal(g.readByte(0x7670a5),6);
  assert.equal(owner.records[id],null);
  assert.deepEqual(freed,[1]);

  // A cancellation during the same I/O path releases a late result without publishing a handle.
  read=undefined;
  flash.openResultTalk(()=>assert.fail('cancelled result dialogue opened'));
  flash.advance();await settleIo();
  assert.ok(read);flash.clear();await read;await settleIo();
  assert.deepEqual(freed,[1,1]);
  assert.equal(g.readDword(0x7670a8),0);
  assert.equal(owner.textures.size,0);
 }finally{owner.dispose();await reader.close();}
});
test('Steam save slots use authored backgrounds and hold the write and cleanup boundaries',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const {game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)),{owner,freed}=backend();
  const strings=await reader.bytes('data/_dat/strings64.bnd');
  const layers=await Promise.all(NATIVE_SAVE_BACKGROUNDS.map(async path=>decodeBtx(await reader.bytes(path),path)));
  for(const layer of layers)assert.deepEqual([layer.width,layer.height,layer.rgba.length],[960,544,960*544*4]);
  let paused=false,visible=false,uploaded=0,finish:(()=>void)|undefined,rejectWrite=false;
  const calls:number[]=[],records=new Map<number,NativeSaveRecord>();
  game.nativeBoot.modeByte=2;game.work[7]=1;game.setScriptCoordinates([0,0,0]);game.awardMedals(18);
  const slots=new NativeSaveSlots(owner,game,3,{
   store:{list:async()=>[...records.values()],async write(record){
    if(rejectWrite)throw Error('storage quota');
    await new Promise<void>(resolve=>{finish=resolve;});records.set(record.slot,structuredClone(record));
   }},readStrings:async()=>strings,texture:async path=>{
    assert.equal(path,NATIVE_SAVE_BACKGROUNDS[1]);const {width,height}=layers[1];return {width,height,resource:++uploaded};
   },fields:()=>({chapter:2,difficulty:1,storyVariant:0,playedHours:2,playedTicks:120960,loadCount:2,isSpecial:false}),
   pause(){assert.equal(paused,false);paused=true;return ()=>{paused=false;};},visible:active=>{visible=active;},cue:id=>calls.push(id),now:()=>1234567,
  });
  slots.open(false);assert.ok(paused&&!visible);await slots.settled();assert.ok(visible);
  for(let i=0;i<29;i++)slots.tick({down:true});
  assert.deepEqual(slots.status,{phase:'selecting',selected:29,first:23});
  const renderer=Object.assign(Object.create(Renderer3D.prototype),{gl:{isContextLost:()=>false},textures:new Map([[1,{}]])}) as Renderer3D;
  assert.equal(renderer.prepareUiWork([],slots.work(),id=>id).length,8);
  assert.equal(slots.text().length,15);
  let actorUpdates=0,input:{confirm?:boolean;cancel?:boolean}={confirm:true};
  const world={state:{flags:0},updateActors(){actorUpdates++;return true;},updateWorld(){}} as unknown as NativeWorldLoop;
  const mode={dispatchPhase(){}} as unknown as NativeModeQueue;
  const root=new SteamGameRoot(world,mode,{sample(){},canSimulate:()=>!paused,beginSimulation(){},completePhase3:()=>true,
   completeIo(){},prepareView(){},preparePresentation(){slots.tick(input);input={};},present:()=>({gpuDraws:0})});
  root.tick();input={cancel:true};root.tick();assert.equal(actorUpdates,0);
  assert.equal(slots.status?.phase,'writing');assert.ok(paused&&visible);assert.equal(records.size,0);
  finish?.();await slots.settled();assert.equal(slots.status?.phase,'retiring');assert.ok(paused&&!visible);
  for(let i=0;i<4;i++)root.tick();assert.ok(paused);root.tick();assert.ok(!paused);assert.equal(actorUpdates,0);
  root.tick();assert.equal(actorUpdates,1);
  assert.deepEqual(freed,[1]);assert.deepEqual(calls,[...new Array(29).fill(5),2]);
  const saved=records.get(29);assert.ok(saved);assert.match(saved.detail,/18/);assert.match(saved.detail,/2：01：03/);
  const restored=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)).game;
  assert.deepEqual(restoreNativeSave(restored,saved),{difficulty:1,playedHours:2,playedTicks:120960});
  assert.equal(restored.nativeBoot.modeByte,2);assert.equal(restored.medalBalance,18);assert.deepEqual(restored.bytes,restored.checkpoint);
  assert.equal(saved.loadCount,2);
  const loads:number[]=[];
  const loader={selected(record:NativeSaveRecord){assert.ok(!paused&&!visible);loads.push(record.slot);},cancelled(){assert.ok(!paused&&!visible);loads.push(-1);}};
  slots.openLoad(loader);await slots.settled();
  assert.deepEqual(slots.status,{phase:'selecting',selected:29,first:23,loading:true});
  assert.equal(slots.text()[0].sourceText,'LOAD');assert.equal(slots.work().length,7);
  slots.tick({up:true});slots.tick({confirm:true});assert.equal(calls.at(-1),0);assert.deepEqual(loads,[]);
  slots.tick({down:true});slots.tick({confirm:true});
  for(let i=0;i<4;i++)slots.tick({});assert.ok(paused);assert.deepEqual(loads,[]);
  slots.tick({});assert.deepEqual(loads,[29]);assert.equal(records.size,1);
  slots.openLoad(loader);await slots.settled();slots.tick({cancel:true});
  for(let i=0;i<5;i++)slots.tick({});assert.deepEqual(loads,[29,-1]);
  slots.open(true);await slots.settled();assert.equal(slots.status?.selected,29);assert.match(slots.text().map(t=>t.sourceText).join('\n'),/CHAPTER 2/);
  slots.tick({cancel:true});for(let i=0;i<5;i++)slots.tick({});assert.ok(!paused);assert.equal(records.size,1);
  rejectWrite=true;slots.open(false);await slots.settled();slots.tick({confirm:true});await slots.settled();
  assert.throws(()=>slots.tick({}),{message:'Native 09B810 save slot operation failed',cause:Error('storage quota')});
  assert.ok(!paused&&!visible);assert.deepEqual(freed,[1,2]);assert.equal(records.size,1);
 }finally{await reader.close();}
});
test('Steam 702F and B0880 use the actual system UI through decline, cancellation and save handoff',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [pak,params,strings,uv,font]=await Promise.all([
   'data/_flash/ha/sys_pl.pak','data/_dat/params64.bnd','data/_dat/strings64.bnd',
   'data/_dat/FlashTexUV64.bnd','data/_dat/Font_Rule64.bnd',
  ].map(path=>reader.bytes(path)));
  const text=readNativeSavePrompt(strings,3),palette=readFadePalette(params),rules=new NativeFontRules(font);
  for(const [name,action,hidden] of [
   ['e00_021_000','decline',false],['e50_010_001','accept',false],
   ['e84_101_005','decline',true],['e84_101_005','cancel',true],
   ['e00_000_001','decline',false],['e00_000_001','accept',false],['e00_000_001','cancel',false],
  ] as const){
   const source=await reader.bytes('data/_scr/ha/'+name+'.lin');
   const file=hidden?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const chapterReset=name==='e00_000_001';
   const commands=decodeLinInstructions(file).filter(c=>chapterReset
    ?c.opcode===0x7030&&c.operands[1]===0x2e&&c.operands[5]===1:c.opcode===0x702f);
   assert.equal(commands.length,1);
   const command=commands[0];
   assert.equal(command.operands[0],Number(hidden));
   const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   initializeNativeUiStaticState(g);
   g.dword(0x7ebbc0,7);
   g.dword(0x802c9c,32);
   if(hidden)b.world.flags=0x800000;
   let uploaded=0,captures=0;
   const {owner,freed}=backend({load:async path=>{assert.equal(path,'data/_flash/ha/sys_pl.pak');return pak;},
    texture:async source=>{const {width,height}=decodeNativeUiTexture(source);return {width,height,resource:++uploaded};}});
   const ui=new NativeGameUi(owner,b.game,g,new NativeFlashTable(uv),()=>2);
   const flash=new NativeLinFlash(owner,g,params,async()=>true);
   const lockResults:boolean[]=[],saveResults:boolean[]=[],cues:number[]=[],hud:boolean[]=[];
   const unavailable=()=>{throw Error('AF040 must use its parent task for controls');};
   ui.bindChoice({lock:unavailable,hud:unavailable,interruptCamera:unavailable,captureReady:()=>{captures++;},sound:id=>cues.push(id)});
   flash.bindSave({
    async prepare(){await ui.prepareChoice();return text;},
    open:({prompt,options},result)=>ui.openSystemChoice(prompt,options,result),
    cancel:()=>ui.resetChoice(),fade:b.fade,palette,
    lock(){b.world.flags|=0x8010;return cancelled=>{b.world.flags&=~0x8010;lockResults.push(cancelled);};},
    chapterHud:visible=>hud.push(visible),
    save(hideBackground){saveResults.push(hideBackground);if(!chapterReset)throw Error('Save slot task unavailable in this test');},
   });
   const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',
    host:{execute:c=>flash.execute(c)??b.game.executeChapterReset(c,0,()=>flash.beginChapterResetSave()),suspended:()=>flash.blocksDispatch}});
   vm.enterBorrowed(command.offset);
   assert.equal(vm.step().kind,'yield');
   assert.equal(vm.pc,command.nextOffset);
   if(chapterReset){
    assert.equal(b.game.nativeBoot.modeByte,1);
    assert.equal(g.readDword(0x76a410),960);
    assert.equal(g.readDword(0x7ebbc0),0);
    g.dword(0x7ebbc0,3); // The initial map publication before play phase 3.
   }
   let quads=0;
   const tick=(input={})=>{
    ui.updateChoice(32,input);
    flash.advance();
    if(b.world.flags&0x400000)advanceFade(b.fade,32);
    quads+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
   };
   try{
    tick();
    assert.equal(b.world.flags&0x8010,chapterReset?0:0x8010);
    if(chapterReset){assert.deepEqual(hud,[false]);assert.equal(g.readDword(0x7ebbc0),0);}
    await settleIo();
    for(let i=0;i<200&&ui.choiceStatus?.phase!=='waiting';i++)tick();
    assert.equal(ui.choiceStatus?.phase,'waiting');
    assert.equal(flash.blocksDispatch,true);assert.equal(captures,1);assert.ok(quads>0);
    assert.equal(g.readDword(0x76075c)&0x8400000,0x400000);
    assert.deepEqual(ui.choiceText(rules).map(t=>[t.sourceText,t.bucket]),[...text.prompt.split('\n'),...text.options].map(text=>[text,4107]));
    assert.equal(ui.choiceCaptureBucket,4105);
    assert.equal(b.world.flags&0x10000,hidden?0x10000:0);
    assert.equal(g.readDword(0x7ebbc0),hidden||chapterReset?0:7);
    if(action==='cancel')flash.clear();
    else{
     if(action==='decline')tick({choiceDirection:1});
     tick({advance:true});
     if(action==='accept'&&!chapterReset){
      assert.throws(()=>{for(let i=0;i<200;i++)tick();},/Save slot task unavailable/);
      assert.deepEqual(saveResults,[false]);
     }else{
      for(let i=0;i<200&&flash.blocksDispatch;i++)tick();
      assert.equal(flash.blocksDispatch,false);assert.equal(b.world.flags&0xc00000,hidden||chapterReset?0x800000:0);
      assert.deepEqual(cues,action==='decline'?[5,2]:[2]);
      if(chapterReset)assert.deepEqual(saveResults,action==='accept'?[true]:[]);
     }
    }
    assert.equal(ui.choiceStatus,null);assert.equal(g.readDword(0x76075c)&0x400000,0);
    assert.equal(b.world.flags&0x18010,0);assert.equal(g.readDword(0x7ebbc0),chapterReset?(action==='cancel'?3:0):7);
    assert.deepEqual(lockResults,chapterReset?[]:[action!=='decline']);
    if(chapterReset)assert.equal(g.readDword(0x76a410),0);
    if(chapterReset&&action==='cancel')assert.deepEqual(hud,[false,true]);
    if(action!=='accept')assert.deepEqual(saveResults,[]);
   }finally{
    flash.clear();ui.dispose();assert.equal(owner.textures.size,0);assert.equal(freed.length,uploaded);owner.dispose();
   }
  }
 }finally{await reader.close();}
});
test('Steam 7030/40 and 2D share the authored system prompt, capture and input lifetime',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const pakPath='data/_flash/ha/sys_pl.pak';
  const [pakSource,flashSource,fontRules,fontTable]=await Promise.all([pakPath,'data/_dat/FlashTexUV64.bnd',
   'data/_dat/Font_Rule64.bnd','data/_font/ha/FontNormal.table'].map(path=>reader.bytes(path)));
  const flash=new NativeFlashTable(flashSource),rules=new NativeFontRules(fontRules);
  const fonts=new Map([[0,new NativeBitmapFont(fontTable,3072,1536)]]);
  const cases:{file:ReturnType<typeof decodeLin>;command:ReturnType<typeof decodeLinInstructionAt>;choice:boolean;cancel:boolean}[]=[];
  let sites=0;
  for(const name of ['e50_011_001','e59_000_002','e76_000_004','e76_500_004','e79_000_005','e99_000_001']){
   const source=await reader.bytes('data/_scr/ha/'+name+'.lin');
   const file=name==='e59_000_002'?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   const commands=decodeLinInstructions(file).filter(c=>c.opcode===0x7030&&c.operands[1]===0x40&&c.operands[0]===0);
   sites+=commands.length;
   for(const command of commands){
    const prompt=readLinConfirmation(file,command);
    assert.equal(prompt.options.length,1);
    assert.equal(prompt.resumeOffset,readLinArgumentBlock(file,command).label.nextOffset);
   }
   cases.push({file,command:commands[0],choice:false,cancel:name==='e99_000_001'});
  }
  assert.equal(sites,65);
  const file=decodeLin(await reader.bytes('data/_scr/ha/e00_000_200.lin'));
  cases.push({file,command:decodeLinInstructionAt(file,261),choice:true,cancel:false});
  for(const {file,command,choice,cancel} of cases){
   const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   initializeNativeUiStaticState(g);
   let loaded=0,uploaded=0,interrupted=0,captured=0;
   const hud:boolean[]=[],unlock:boolean[]=[],cues:number[]=[];
   const {owner,freed}=backend({load:async path=>{assert.equal(path,pakPath);loaded++;return pakSource;},
    texture:async source=>{const {width,height}=decodeNativeUiTexture(source);return {width,height,resource:++uploaded};}});
   const ui=new NativeGameUi(owner,b.game,g,flash,()=>2);
   ui.bindChoice({
    hud:visible=>hud.push(visible),sound:id=>cues.push(id),
    lock:()=>{b.world.flags|=0x8008010;return cancelled=>{b.world.flags&=~0x8008010;unlock.push(cancelled);};},
    interruptCamera:()=>{interrupted++;b.world.flags&=~0x10000000;},captureReady:()=>{captured++;},
   });
   const vm=new LinMachine(file,{flags:b.game.flags,work:b.game.work,stateOwnership:'shared',
    host:{execute:(c,m)=>ui.executeChoice(c,m)}});
   const parsed=choice?readLinChoice(file,command):readLinConfirmation(file,command);
   try{
    b.world.flags=choice?0:0x10000000;
    vm.enterBorrowed(command.offset);
    assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,command.offset);
    await ui.prepareChoice();
    assert.equal(loaded,1);
    assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,parsed.resumeOffset);
    assert.equal(interrupted,Number(!choice));
    let draws=0;
    for(let tick=1;tick<=67;tick++){
     assert.equal(ui.updateChoice(32,{advance:true}),true);
     draws+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
     assert.equal(ui.choiceCapture,undefined);
    }
    assert.equal(draws,0);
    assert.equal(ui.updateChoice(32,{}),true);
    assert.equal(ui.choiceCapture?.opacity,0);
    assert.equal(captured,1);
    for(let i=0;i<160&&ui.choiceStatus?.phase!=='waiting';i++){
     ui.updateChoice(32,{advance:true});
     draws+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
    }
    assert.equal(ui.choiceStatus?.phase,'waiting');
    assert.equal(ui.choiceCapture?.opacity,1);
    assert.ok(draws>0);
    assert.deepEqual(hud,[false]);
    const texts=ui.choiceText(rules);
    assert.deepEqual(texts.map(t=>t.sourceText),[...parsed.prompt.split('\n'),...parsed.options]);
    assert.ok(texts.every(t=>t.bucket===4106&&t.opacity===1));
    assert.ok(texts.filter(t=>layoutNativeDialogue(t.sourceText,rules,fonts,{baseRule:t.baseRule}).glyphs.length).length>=2);
    if(cancel){
     ui.releaseChoice();
     assert.equal(ui.choiceCapture,undefined);
     assert.deepEqual(unlock,[true]);assert.deepEqual(hud,[false,true]);assert.deepEqual(cues,[]);
    }else{
     ui.updateChoice(32,{choiceDirection:-1});
     ui.updateChoice(32,{advance:true});
     assert.equal(ui.lastChoice?.selected,0);
     if(parsed.flag!==null)assert.ok(b.game.flags[parsed.flag>>>5]&(1<<(parsed.flag&31)));
     ui.updateChoice(32,{});
     assert.equal(ui.choiceText(rules)[0]?.opacity,15/16);
     for(let i=0;i<160&&ui.choiceStatus;i++){
      owner.advanceDisplayPass(0);owner.advanceDisplayPass(1);
      ui.updateChoice(32,{});
     }
     assert.equal(ui.choiceCapture,undefined);
     assert.deepEqual(hud,[false,true]);assert.deepEqual(unlock,[false]);assert.deepEqual(cues,choice?[5,2]:[2]);
     assert.equal(vm.pc,parsed.resumeOffset);
     assert.equal(ui.updateChoice(32,{}),false);
    }
    assert.equal(g.readDword(0x76075c)&0x8000000,0);
    assert.equal(b.world.flags&0x8008010,0);
   }finally{ui.dispose();assert.equal(owner.textures.size,0);assert.equal(freed.length,uploaded);owner.dispose();}
  }
 }finally{await reader.close();}
});
test('B6C20 separates relative language kind28 from fixed resource kinds',()=>{assert.equal(nativeFlashResourcePath('a.pak',28,3),'data/_flash/ha/a.pak');assert.equal(nativeFlashResourcePath('a.pak',28,0),'data/_flash/jp/a.pak');assert.equal(nativeFlashResourcePath('a.pak',27,3),'data/_flash/a.pak');assert.equal(nativeFlashResourcePath('a.pak',29,3),'data/_flash/en/a.pak');assert.throws(()=>nativeFlashResourcePath('a',26,0));assert.throws(()=>nativeFlashResourcePath('a',28,4));});
test('Steam 7030/12 runs its real LLFS cut-in with the indexed atlas, cues and shared resource lifetime',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const atlas0=nativeLinCutInTexture(0,3),atlas1=nativeLinCutInTexture(1,3),pakPath=nativeFlashResourcePath(NATIVE_LIN_CUTIN_PAK,27,3);
  const [first,second,movie,firstAtlas,secondAtlas]=await Promise.all([
   'data/_scr/ha/e00_014_000.lin','data/_scr/ha/e01_065_000.lin',pakPath,atlas0,atlas1,
  ].map(path=>reader.bytes(path)));
  for(const prepared of [false,true]){
   const decode=(bytes:Uint8Array)=>prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes);
   const file=decode(first),[open,close]=[1291,1303].map(at=>decodeLinInstructionAt(file,at));
   const replaced=decodeLinInstructionAt(decode(second),970);
   const {memory,game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),cues:number[]=[];
   let serial=0,movieLoads=0,cancelledUpload:number|undefined;
   let finishAtlas:(()=>void)|undefined,pauseAtlas=false;
   const upload=(bytes:Uint8Array)=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++serial};};
   const {owner,freed}=backend({load:async path=>{assert.equal(path,pakPath);movieLoads++;return movie;},texture:async bytes=>upload(bytes)});
   const cutIn=new NativeLinCutIn(owner,g,3,async path=>{
    if(path===atlas0)return upload(firstAtlas);
    assert.equal(path,atlas1);
    if(pauseAtlas)await new Promise<void>(resolve=>{finishAtlas=resolve;});
    const texture=upload(secondAtlas);
    if(pauseAtlas)cancelledUpload=texture.resource;
    return texture;
   },id=>cues.push(id));
   const pump=async()=>{cutIn.advance();await cutIn.settled();};
   const initialTexture=await owner.loadResolvedTexture(atlas0,async()=>upload(firstAtlas),true);
   const vm=new LinMachine(file,{work:game.work,flags:game.flags,stateOwnership:'shared',host:{execute:c=>cutIn.execute(c)}});
   try{
    g.byte(0x760755,2);
    vm.enterBorrowed(open.offset);assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,open.nextOffset);
    await pump();assert.equal(cutIn.blocksDispatch,true);assert.equal(g.readByte(0x760755),3);
    for(let i=0;i<5;i++)await pump();
    assert.equal(cutIn.blocksDispatch,false);assert.equal(g.readByte(0x760755),2);assert.equal(movieLoads,1);
    const handle=g.readDword(0x76a020),resource=owner.get(handle);
    assert.equal(resource.textureSlot(0),initialTexture);
    assert.equal(owner.textures.get(initialTexture)?.references,2);
    assert.deepEqual(freed,[2]);
    assert.equal(resource.v.getUint32(288,true),4103);
    assert.deepEqual(cutIn.eventWork(),[]);
    cutIn.advance();assert.deepEqual(cues,[17]);
    const actualWork=[];
    for(let i=0;i<16;i++){
     cutIn.advanceEventUi();actualWork.push(...cutIn.eventWork());cutIn.advance();
    }
    assert.equal(g.readDword(0x76a028),3);
    assert.ok(actualWork.some(q=>q.texture?.slot===initialTexture&&q.bucket===4103));
    assert.deepEqual(cutIn.execute(open),{yield:true});cutIn.advance();
    assert.equal(movieLoads,1);assert.equal(owner.get(handle),resource);assert.deepEqual(cues,[17,17]);
    vm.enterBorrowed(close.offset);assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,close.nextOffset);
    cutIn.advance();assert.deepEqual(cues,[17,17,18]);
    assert.deepEqual(cutIn.execute(open),{yield:true,nextOffset:open.offset});
    for(let i=0;i<24&&g.readDword(0x76a028);i++){
     owner.advanceDisplayPass(0);cutIn.advance();
    }
    assert.equal(g.readDword(0x76075c)&0x20000000,0);
    assert.equal(g.readDword(0x76a020),0);assert.equal(owner.records[handle],null);
    assert.equal(owner.textures.get(initialTexture)?.references,1);

    cutIn.execute(open);
    for(let i=0;i<7;i++)await pump();
    const reloaded=owner.get(g.readDword(0x76a020));
    assert.equal(reloaded.textureSlot(0),initialTexture);
    cutIn.execute(replaced);
    cutIn.advance();assert.equal(cutIn.blocksDispatch,true);
    assert.equal(reloaded.phase,'ready');
    for(let i=0;i<10;i++)await pump();
    const newMovie=owner.get(g.readDword(0x76a020));
    assert.equal(reloaded.phase,'disposed');assert.notEqual(newMovie,reloaded);
    assert.equal(owner.textures.get(newMovie.textureSlot(0))?.name,atlas1);
    assert.equal(owner.textures.get(initialTexture)?.references,1);
    assert.equal(movieLoads,3);
    cutIn.clear();

    pauseAtlas=true;
    cutIn.execute(replaced);cutIn.advance();cutIn.advance();
    await settleIo();assert.ok(finishAtlas);
    cutIn.clear();finishAtlas();await cutIn.settled();
    assert.equal(g.readByte(0x760755),2);assert.equal(movieLoads,3);
    assert.ok(cancelledUpload!==undefined&&freed.includes(cancelledUpload));
    owner.releaseTexture(initialTexture);
    assert.equal(owner.textures.size,0);
   }finally{cutIn.clear();owner.dispose();}
  }
 }finally{await reader.close();}
});
test('Steam 7030/18 uses real timer rectangles, the script clock and the shared atlas lease',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [original,visibility,layout,atlas]=await Promise.all([
   'data/_scr/ha/e53_001_001.lin','data/_scr/ha/e56_001_002.lin',NATIVE_COUNTDOWN_LAYOUT,NATIVE_COUNTDOWN_ATLAS,
  ].map(path=>reader.bytes(path)));
  const {width,height}=decodeNativeUiTexture(atlas);
  for(const prepared of [false,true]){
   const decode=(bytes:Uint8Array)=>prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes);
   const file=decode(original),showFile=decode(visibility);
   const {owner,freed}=backend(),b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),cues:number[]=[];
   let count=0;
   const timer=new NativeScriptCountdown(owner,g,async()=>layout,async()=>({width,height,resource:++count}),id=>cues.push(id));
   const nativeGlobals={...b,gameFlags:b.game.gameFlags,scriptFlags:0,textDelay:0,textSpeed:1,resourceLoaded:1,scanLimit:8};
   const vm=new LinMachine(file,{work:b.game.work,flags:b.game.flags,nativeGlobals,stateOwnership:'shared',host:{execute:(c,m)=>timer.execute(c,m)}});
   const command=(at:number)=>decodeLinInstructionAt(file,at);
   try{
    vm.enterBorrowed(261);
    assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,261);assert.equal(b.game.work[13],0);
    await timer.settled();
    assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,271);
    assert.equal(b.game.work[13],150*1920);assert.deepEqual(cues,[51]);assert.equal(b.game.gameFlags.flags&8,8);
    const white=timer.work(b.game.work[13]);
    assert.equal(white.length,8);
    assert.deepEqual(white[0].positions,[680,9,726,9,680,59,726,59]);
    assert.deepEqual(white[0].color,[1,1,1,1]);
    assert.equal(white[0].bucket,4106);assert.equal(white[2].color[3],0);
    assert.ok(white[2].uvs[0]>.89);
    assert.ok(white.every(q=>q.texture===white[0].texture));

    b.game.work[13]=30*1920;
    b.world.flags|=0x4000;timer.advance(32,vm);assert.equal(b.game.work[13],30*1920);
    assert.deepEqual(timer.work(b.game.work[13]),[]);
    b.world.flags&=~0x4000;timer.advance(32,vm);
    assert.deepEqual(cues,[51,52]);assert.deepEqual(timer.work(b.game.work[13])[0].color,[1,0,0,1]);
    g.byte(0x76a41d,1);assert.deepEqual(timer.work(b.game.work[13]),[]);
    g.byte(0x76a41d,0);
    g.dword(0x76075c,0x400000);assert.deepEqual(timer.work(b.game.work[13]),[]);
    g.dword(0x76075c,0);
    timer.advance(32,vm);assert.deepEqual(cues,[51,52]);
    const compare=command(1350),{jump,label}=readLinArgumentBlock(file,compare);
    assert.deepEqual(timer.execute(compare,vm),{yield:false,nextOffset:label.nextOffset});
    timer.execute(command(559),vm);
    const paused=b.game.work[13];timer.advance(192,vm);assert.equal(b.game.work[13],paused);assert.deepEqual(timer.work(paused),[]);
    const show=decodeLinInstructionAt(showFile,342);
    assert.deepEqual([...show.operands],[0,0x18,0,3,0,0,0,1]);
    timer.execute(show,vm);timer.advance(32,vm);assert.equal(b.game.work[13],paused-32);
    b.game.work[13]=32;timer.advance(32,vm);timer.advance(32,vm);assert.deepEqual(cues,[51,52,53]);
    assert.deepEqual(timer.execute(compare,vm),{yield:false,nextOffset:jump.nextOffset});
    assert.deepEqual(timer.execute(command(299),vm),{yield:true});
    assert.equal(timer.blocksDispatch,true);assert.deepEqual(timer.work(0),[]);
    for(let i=0;i<4;i++){timer.advanceTasks();assert.equal(freed.length,0);}
    timer.advanceTasks();assert.equal(timer.blocksDispatch,false);assert.deepEqual(freed,[1]);assert.equal(owner.textures.size,0);
    const oldCues=cues.slice();b.game.work[13]=12000;
    await timer.restore(()=>true);
    assert.equal(b.game.work[13],12000);assert.deepEqual(cues,oldCues);assert.equal(timer.work(12000).length,8);
    timer.advance(32,vm);assert.equal(b.game.work[13],11968);
    timer.clear();assert.deepEqual(freed,[1,2]);
   }finally{timer.clear();owner.dispose();}
  }
 }finally{await reader.close();}
});
test('Steam 7030/39 reuses one song gauge timeline and releases its actual atlas',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [params,script,pakBytes]=await Promise.all(['data/_dat/params64.bnd','data/_scr/ha/e65_005_003.lin','data/_flash/act_song_gauge.pak'].map(path=>reader.bytes(path)));
  for(const file of [decodeLin(script),readPreparedLin(prepareLinArtifact(script))]){
   const commands=new Map(decodeLinInstructions(file).filter(c=>c.opcode===0x7030&&c.operands[1]===0x39).map(c=>[c.operands[3],c]));
   const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   let decoded=0;
   const {owner,freed}=backend({load:async path=>{assert.equal(path,'data/_flash/act_song_gauge.pak');return pakBytes;},
    texture:async bytes=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++decoded};}});
   const flash=new NativeLinFlash(owner,g,params,async()=>false);
   try{
    g.dword(0x76075c,0x800000);
    assert.throws(()=>flash.execute(commands.get(1)!),/owner unavailable/);
    const pending=flash.prepareSongGauge();
    assert.equal(flash.prepareSongGauge(),pending);
    await pending;
    const resource=owner.get(owner.trace[0].id);
    assert.equal(owner.trace.length,1);assert.equal(resource.v.getInt16(56,true),-4);
    for(let i=0;i<3;i++){
     const {v}=resource.names.get('p_act_song_note_'+i)!;
     assert.equal(v.getInt16(16,true),resource.textureSlot(0));
     assert.deepEqual([v.getUint16(28,true),v.getUint16(30,true)],[92*i,420]);
    }
    for(const [mode,command] of [...commands].filter(([mode])=>mode>0)){
     assert.deepEqual(flash.execute(command),{yield:false});
     const at=resource.movie.frames.findIndex(frame=>frame.label==='fl_in_'+(mode-1));
     assert.equal(resource.v.getUint32(128,true),at);
     let packets=0;
     for(let i=0;i<40;i++)packets+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
     assert.ok(packets>0);
     const current=resource.v.getUint32(128,true);
     flash.execute(command);
     assert.equal(resource.v.getUint32(128,true),current);
     flash.setSongGaugeVisible(false);
     assert.equal(owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length,0);
     flash.setSongGaugeVisible(true);
     flash.execute(commands.get(0)!);
     assert.equal(resource.movie.frames[resource.v.getUint32(128,true)].label,'fl_out_'+(mode-1));
    }
    g.dword(0x76075c,0);
    flash.releaseSongGauge();
    assert.equal(owner.textures.size,0);assert.equal(owner.records[resource.id],null);
    const cancelled=flash.prepareSongGauge()!;
    flash.releaseSongGauge();
    await assert.rejects(cancelled,/cancelled/);
    assert.equal(owner.textures.size,0);assert.equal(freed.length,decoded);
   }finally{flash.releaseSongGauge();owner.dispose();}
  }
 }finally{await reader.close();}
});
test('07E420 retains physical row count and uses LLFS count only without images',()=>{const one=new NativeUiResource(1,llfs(),100,1),none=new NativeUiResource(2,llfs(),100,0);assert.equal(one.movie.textureSizes.length,4);assert.equal(one.textureBindings.length,10);assert.equal(none.textureBindings.length,40);assert.equal(one.v.getUint16(40,true),1);assert.equal(none.v.getUint16(40,true),4);assert.deepEqual([...one.textureBindings],[255,255,16,0,32,0,0,0,0,0]);});
test('CF460 adjacent read requires allocation evidence and never creates texture rows',()=>{const r=new NativeUiResource(1,llfs(),100,1);r.phase='ready';assert.throws(()=>r.readTextureWord(10),/memory unavailable/);r.allocationPolicy={heapTag:32,forcePool:false};assert.throws(()=>r.readTextureWord(10),/memory unavailable/);r.allocationPolicy={heapTag:-1,forcePool:false};assert.throws(()=>r.readTextureWord(10),/memory unavailable/);r.allocationPolicy={heapTag:29,forcePool:false};assert.equal(r.readTextureWord(10),0x656d);assert.equal(r.textureBindings.length,10);assert.throws(()=>r.textureSlot(1),/outside source/);assert.throws(()=>r.readTextureWord(18),/memory unavailable/);r.allocationPolicy={heapTag:32,forcePool:true};assert.equal(r.readTextureWord(10),0x656d);});
test('UI preparation owns four actual images, skips occupied slots and releases in member order',async()=>{const {owner,freed}=backend({load:async()=>pak(4),occupied:n=>n===12});const id=await owner.load('a.pak',27),r=owner.get(id);assert.deepEqual(r.textures.map(t=>t.slot),[13,14,15,16]);assert.ok(r.textures.every(t=>t.references===1&&t.addressU===3&&t.addressV===3));assert.equal(r.textures[0].name,'flash_tex1_001_013');owner.release(id);owner.dispose();assert.deepEqual(freed,[1,2,3,4]);assert.equal(owner.textures.size,0);assert.throws(()=>owner.get(id));});
test('UI failure after first texture rolls back owned references and queue can recover',async()=>{let count=0;const {owner,freed}=backend({load:async()=>pak(2),texture:async()=>{if(++count===2)throw Error('decode failed');return {width:1,height:1,resource:count};}});await assert.rejects(owner.load('a',27),/decode failed/);assert.deepEqual(freed,[1]);assert.equal(owner.records.filter(Boolean).length,0);const id=await owner.load('b',27);assert.equal(id,1);assert.equal(owner.serial,2);owner.dispose();assert.deepEqual(freed,[1,3,4]);});
test('late UI texture after shutdown closes exactly once without publishing a handle',async()=>{let ready!:(v:{width:number;height:number;resource:number})=>void,started!:()=>void;const entered=new Promise<void>(r=>started=r),gate=new Promise<{width:number;height:number;resource:number}>(r=>ready=r),{owner,freed}=backend({texture:()=>{started();return gate;}});const pending=owner.load('a',27);await entered;owner.dispose();ready({width:1,height:1,resource:9});await assert.rejects(pending,/cancelled/);assert.deepEqual(freed,[9]);assert.equal(owner.records.filter(Boolean).length,0);assert.equal(owner.textures.size,0);await assert.rejects(owner.load('b',27),/disposed/);});
test('UI release during decode invalidates the old lease before a queued handle is reused',async()=>{let ready!:()=>void,started!:()=>void,calls=0;const entered=new Promise<void>(r=>started=r),gate=new Promise<void>(r=>ready=r),{owner,freed}=backend({texture:async()=>{if(++calls===1){started();await gate;}return {width:1,height:1,resource:calls};}});const first=owner.load('a',27);await entered;owner.release(1);const second=owner.load('b',27);ready();await assert.rejects(first,/cancelled/);const id=await second;assert.equal(id,1);assert.equal(owner.get(id).textures[0].resource,2);assert.deepEqual(freed,[1]);owner.dispose();assert.deepEqual(freed,[1,2]);});
test('7006 publishes async flash once, delays close five ticks and releases a cancelled load',async()=>{
 const params=Buffer.alloc(192),loaded:string[]=[];
 params.writeBigUInt64LE(64n,40);params.writeUInt32LE(2,48);
 params.writeBigUInt64LE(128n,72);params.write('IVC0_000',128);
 const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 let enter!:()=>void,resume!:()=>void;
 const entered=new Promise<void>(r=>enter=r),pending=new Promise<void>(r=>resume=r);
 const {owner,freed}=backend({load:async path=>{loaded.push(path);if(loaded.length===2){enter();await pending;}return pak();}});
 const flash=new NativeLinFlash(owner,g,params,async()=>false),at=0x76a0b8;
 const command=(mode:number)=>({opcode:0x7006,offset:16,nextOffset:22,operands:Uint8Array.of(0,0,0,mode)});
 assert.deepEqual(flash.execute(command(100)),{yield:true});
 assert.deepEqual(flash.execute(command(102)),{yield:true,nextOffset:16});
 await settleIo();assert.equal(g.readDword(at+4),0);
 flash.advance();assert.equal(g.readDword(at+4),1);
 g.word(0x80352c,0x40);flash.advance();assert.equal(owner.get(1).v.getFloat32(140,true),1);
 g.word(0x803536,0x4000);flash.advance();assert.equal(owner.get(1).v.getFloat32(140,true),8);
 g.word(0x80352c,0);flash.advance();assert.equal(owner.get(1).v.getFloat32(140,true),1);
 assert.deepEqual(flash.execute(command(102)),{yield:true});
 assert.deepEqual(flash.execute(command(103)),{yield:false});
 for(let tick=0;tick<4;tick++)flash.advance();
 assert.equal(owner.get(1).bytes[3],0);
 flash.advance();assert.equal(g.readDword(at+4),0);assert.deepEqual(freed,[1]);
 flash.execute(command(100));await entered;
 flash.clear();resume();await settleIo();flash.advance();
 assert.equal(g.readDword(at),0);assert.equal(g.readDword(at+4),0);
 assert.deepEqual(freed,[1,2]);assert.deepEqual(loaded,Array(2).fill('data/_flash/IVC0_000.pak'));
});
test('Steam 7030/47 runs result groups from real LIN and PAK with independent timelines and release',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd');
  const lin=decodeLin(await reader.bytes('data/_scr/ha/e00_000_102.lin'));
  const commands=decodeLinInstructions(lin).filter(c=>c.opcode===0x7030&&c.operands[0]===0&&c.operands[1]===0x47);
  const [beginBody,waitBody,,playBody,finishBody,waitPortrait,,closeBody]=commands;
  assert.deepEqual([beginBody,waitBody,playBody,finishBody,closeBody].map(c=>c.operands[7]),[100,101,1,102,103]);
  const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  g.byte(0x7b931d,3);
  const audio:NativeUiAudioAction[]=[];
  let textureIndex=0,blockNextLoad=false,unblock!:()=>void,entered!:()=>void;
  const blockedLoad=new Promise<void>(resolve=>unblock=resolve),loadEntered=new Promise<void>(resolve=>entered=resolve);
  const {owner,freed}=backend({timelineAudio:action=>audio.push(action),load:async path=>{
   if(blockNextLoad){blockNextLoad=false;entered();await blockedLoad;}
   return reader.bytes(path);
  },texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++textureIndex};
  }});
  const flash=new NativeLinFlash(owner,g,params,async()=>false);
  const wait=async(command:typeof waitBody)=>{
   for(let i=0;i<1000;i++){
    flash.advance();
    if(flash.execute(command)?.nextOffset===undefined)return;
    await delay(2);
   }
   assert.fail('Steam result Flash resource did not publish');
  };
  try{
   assert.deepEqual(flash.execute(beginBody),{yield:true});
   assert.deepEqual(flash.execute(waitBody),{yield:true,nextOffset:waitBody.offset});
   await wait(waitBody);
   const group=owner.records.filter(r=>r!==null);
   assert.deepEqual(group.map(r=>r.v.getInt16(56,true)),[150,50,0,500]);
   assert.equal(group[0].names.get('i_togami_parts_body')?.v.getInt16(16,true),group[0].textureSlot(0));
   assert.equal(group[3].names.get('i_fog_000')?.v.getInt16(16,true),group[3].textureSlot(1));
   assert.deepEqual(flash.execute(commands[2]),{yield:true});await wait(waitPortrait);
   assert.equal(owner.records.filter(Boolean).length,8);
   const portrait=owner.records.filter(r=>r!==null)[4];
   assert.equal(portrait.names.get('i_voice_000')?.v.getInt16(16,true),portrait.textureSlot(23));
   assert.deepEqual(flash.execute(playBody),{yield:true});
   assert.deepEqual(flash.execute(finishBody),{yield:true,nextOffset:finishBody.offset});
   g.word(0x80352c,0x4040);flash.advance();
   assert.equal(group[0].v.getFloat32(140,true),8);
   let textured=0,solids=0;
   for(let i=0;i<300&&flash.execute(finishBody)?.nextOffset!==undefined;i++){
    flash.advance();
    for(const packet of owner.advanceDisplayPass(0).concat(owner.advanceDisplayPass(1))){
     if(packet.texture)textured++;
     else{solids++;assert.deepEqual(packet.uvs,Array(8).fill(0));}
    }
   }
   assert.ok(textured>0&&solids>0);assert.deepEqual(flash.execute(finishBody),{yield:true});
   assert.deepEqual(flash.execute(closeBody),{yield:false});
   for(let i=0;i<7;i++)flash.advance();
   assert.ok(group.every(r=>owner.records[r.id]===r&&r.bytes[3]===0));
   flash.advance();assert.ok(group.every(r=>!owner.records[r.id]));
   assert.equal(owner.records.filter(Boolean).length,4);
   flash.clear();assert.equal(owner.records.filter(Boolean).length,0);assert.equal(owner.textures.size,0);
   assert.equal(freed.length,textureIndex);
   const flashId=(c:typeof beginBody)=>c.operands[4]*256+c.operands[5],mode=(c:typeof beginBody)=>c.operands[7];
   const ids=new Set(commands.filter(c=>mode(c)===100).map(flashId));
   assert.equal(ids.size,12);
   for(const id of ids){
    const script=commands.filter(c=>flashId(c)===id),begin=script.find(c=>mode(c)===100)!,ready=script.find(c=>mode(c)===101)!;
    assert.equal(flash.execute(begin)?.yield,true);await wait(ready);
    assert.equal(owner.records.filter(Boolean).length,(id-1002)%3===1?3:4);
    for(const play of script.filter((c,i)=>mode(c)<100&&script.findIndex(other=>mode(other)===mode(c))===i)){
     assert.deepEqual(flash.execute(play),{yield:true});
     for(let tick=0;tick<300&&owner.records.some(r=>r?.bytes[4]&&!r.bytes[6]);tick++){
      flash.advance();owner.advanceDisplayPass(0);owner.advanceDisplayPass(1);
     }
     assert.ok(owner.records.every(r=>!r?.bytes[4]||r.bytes[6]),'Result Flash label did not finish');
    }
    flash.clear();assert.equal(owner.textures.size,0);
   }
   assert.ok(audio.some(action=>action.kind==='se'&&action.id===717));
   blockNextLoad=true;flash.execute(beginBody);await loadEntered;
   flash.clear();unblock();
   // Wait behind the captured PAK request on the same UI bank queue.
   const sentinel=await owner.load('result_togami_bg.pak',27);
   assert.deepEqual(owner.records.filter(Boolean).map(r=>r?.id),[sentinel]);
   owner.release(sentinel);assert.equal(freed.length,textureIndex);
  }finally{flash.clear();owner.dispose();}
 }finally{await reader.close();}
});
test('Steam 7030/3C runs all authored controller prompts through the shared Flash slot and save flag',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd');
  const names=['e05_095_000','e05_098_000','e05_100_000','e05_102_000','e05_104_000','e05_106_000','e05_108_000',
   'e05_110_000','e84_002_005','e84_101_005','e99_000_001'];
  const sites=(await Promise.all(names.map(async (name,index)=>{
   const source=await reader.bytes('data/_scr/ha/'+name+'.lin');
   const file=index%2?readPreparedLin(prepareLinArtifact(source)):decodeLin(source);
   return decodeLinInstructions(file).filter(c=>c.opcode===0x7030&&c.operands[1]===0x3c);
  }))).flat();
  assert.equal(sites.length,14);
  const {memory,game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  g.byte(0x7b931d,3);
  const paths=new Set(reader.index.assets.map(asset=>asset.path)),cues:number[]=[],control:string[]=[];
  const neutral={confirm:false,up:false,down:false,left:false,right:false};
  let input=neutral,uploads=0,waitForMovie:(()=>Promise<void>)|undefined;
  const {owner,freed}=backend({resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:async path=>{
   if(path.endsWith('.pak'))await waitForMovie?.();
   return reader.bytes(path);
  },texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++uploads};
  }});
  const flash=new NativeLinFlash(owner,g,params,async path=>paths.has(path),{
   interruptWorldCamera:()=>assert.fail('Unexpected camera interruption'),pauseOneShot:()=>assert.fail('Unexpected dialogue interruption'),
   playCue:id=>cues.push(id),controllerChoice:{
    input:()=>{const sample=input;input=neutral;return sample;},
    setFlag:(id,set)=>{if(set)game.flags[id>>>5]|=1<<(id&31);else game.flags[id>>>5]&=~(1<<(id&31));},
    control:(locked,cancelled)=>control.push(locked?'lock':cancelled?'cancel-lock':'unlock'),
    hud:visible=>control.push(visible?'show':'hide'),
   },
  });
  const render=(event:boolean)=>{
   flash.advance();
   if(event){const work=flash.modalEventWork();flash.advanceModalEventUi();return work;}
   return owner.advanceDisplayPass(0);
  };
  const pump=(ready:()=>boolean,event:boolean)=>{
   for(let i=0;i<240&&!ready();i++)render(event);
   assert.ok(ready(),'Steam controller-choice animation did not finish');
  };
  const waitForInput=async(event:boolean)=>{
   const deadline=performance.now()+10_000;
   do{
    render(event);
    if(owner.records.some(record=>record?.bytes[3]))break;
    await delay(2);
   }while(performance.now()<deadline);
   assert.ok(owner.records.some(record=>record?.bytes[3]));
   pump(()=>g.readByte(0x76a328)===0,event);
  };
  try{
   for(const [index,site] of sites.entries()){
    const kind=site.operands[3],flag=site.operands[4]*256+site.operands[5],mask=1<<(flag&31),event=index%2===0;
    const decline=index%3===0;
    if(decline)game.flags[flag>>>5]|=mask;else game.flags[flag>>>5]&=~mask;
    assert.deepEqual(flash.execute(site),{yield:true});
    assert.equal(flash.blocksDispatch,true);
    await waitForInput(event);
    assert.ok(flash.owns(4));assert.deepEqual(control.slice(-2),['hide','lock']);
    const movie=owner.get(g.readDword(0x76a0fc));
    assert.ok(render(event).some(work=>work.texture));
    assert.equal(movie.names.get('i_beta')?.v.getInt16(16,true),movie.textureSlot(kind<=2?1:2));
    input={...neutral,[kind===4?'down':'right']:true};
    if(kind!==3){render(event);assert.equal(g.readDword(0x76a318),0);}
    else input=neutral;
    input={...neutral,[kind>=3?'right':'down']:true};render(event);
    assert.equal(g.readDword(0x76a318),1);pump(()=>g.readByte(0x76a328)===0,event);
    if(!decline){
     input={...neutral,[kind>=3?'left':'up']:true};render(event);
     assert.equal(g.readDword(0x76a318),0);pump(()=>g.readByte(0x76a328)===0,event);
    }
    input={...neutral,confirm:true};render(event);
    assert.equal(!!(game.flags[flag>>>5]&mask),!decline);
    assert.equal(cues.at(-1),1204);
    pump(()=>g.readByte(0x76a329)===4,event);
    assert.equal(movie.bytes[3],0);
    assert.equal(flash.blocksDispatch,true);
    for(let i=0;i<3;i++)render(event);
    assert.ok(flash.owns(4));
    render(event);assert.equal(flash.owns(4),false);
    pump(()=>!flash.blocksDispatch,event);
    assert.deepEqual(control.slice(-2),['unlock','show']);assert.equal(owner.textures.size,0);
   }
   let enter!:()=>void,resume!:()=>void;
   const started=new Promise<void>(done=>enter=done),blocked=new Promise<void>(done=>resume=done);
   waitForMovie=()=>{enter();return blocked;};
   assert.deepEqual(flash.execute(sites[0]),{yield:true});
   for(let i=0;i<3;i++)flash.advance();
   await started;
   flash.clear();resume();
   waitForMovie=undefined;
   const sentinel=await owner.load('controller_break_1_2_7.pak',28);
   assert.deepEqual(control.slice(-2),['cancel-lock','show']);
   assert.deepEqual(owner.records.filter(Boolean).map(record=>record!.id),[sentinel]);
   owner.release(sentinel);
   assert.equal(uploads,freed.length);assert.equal(flash.blocksDispatch,false);
  }finally{flash.clear();owner.dispose();}
 }finally{await reader.close();}
});
test('Steam 7030/43 holds the LIN for the original finisher Flash and a fire edge',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd');
  const names=['e84_103_005','e84_203_005','e99_000_001'];
  const files=await Promise.all(names.map(async (name,index)=>{
   const raw=await reader.bytes('data/_scr/ha/'+name+'.lin');
   return index%2?readPreparedLin(prepareLinArtifact(raw)):decodeLin(raw);
  }));
  const {memory,game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const path='data/_flash/ha/act_bb_todome.pak',movie=await reader.bytes(path);
  let fired=false,uploads=0,loadFails=false,loads=0;
  const audio:NativeUiAudioAction[]=[];
  const {owner,freed}=backend({timelineAudio:action=>audio.push(action),load:async name=>{
   assert.equal(name,path);loads++;if(loadFails)throw Error('Asset unavailable');return movie;
  },texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++uploads};
  }});
  const flash=new NativeLinFlash(owner,g,params,async()=>true,{
   interruptWorldCamera:()=>assert.fail('Unexpected camera interruption'),pauseOneShot:()=>assert.fail('Unexpected dialogue interruption'),
   playCue:()=>assert.fail('Finisher input uses the original Flash audio track'),
   takeFinisherInput:()=>{const pressed=fired;fired=false;return pressed;},
  });
  const advance=(event:boolean)=>{
   flash.advance();
   if(!event)return owner.advanceDisplayPass(0);
   const work=flash.modalEventWork();
   flash.advanceModalEventUi();return work;
  };
  const command=(file:typeof files[number])=>decodeLinInstructions(file).find(c=>c.opcode===0x7030&&c.operands[1]===0x43)!;
  try{
   for(const [index,file] of files.entries()){
    const site=command(file),event=index!==1,vm=new LinMachine(file,{
     work:game.work,flags:game.flags,host:{execute:c=>flash.execute(c)},stateOwnership:'shared',
    });
    vm.enterBorrowed(site.offset);
    assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,site.nextOffset);
    for(let tries=0;!flash.finisherVisible&&tries<150;tries++){advance(event);await delay(2);}
    assert.ok(flash.finisherVisible);assert.equal(g.readDword(0x76075c)&0x800,0x800);
    const record=owner.records.find(r=>r?.bytes[3])!;
    assert.equal(record.v.getUint32(288,true),4108);
    let draws=0;
    for(let i=0;i<150;i++)draws+=advance(event).filter(work=>work.texture).length;
    assert.ok(draws>0);
    assert.ok(flash.blocksDispatch);assert.equal(vm.pc,site.nextOffset);
    fired=true;advance(event);
    for(let i=0;flash.finisherVisible&&i<record.movie.frames.length;i++)advance(event);
    assert.equal(flash.finisherVisible,false);assert.equal(g.readDword(0x76075c)&0x800,0);
    for(let i=0;i<4;i++){advance(event);assert.equal(flash.blocksDispatch,true);}
    advance(event);
    assert.equal(flash.blocksDispatch,false);assert.equal(owner.textures.size,0);
    assert.equal(vm.step().offset,site.nextOffset);
   }
   assert.equal(loads,3);assert.equal(uploads,freed.length);
   assert.ok(audio.some(action=>action.kind==='se'&&action.id===1173));
   assert.ok(audio.some(action=>action.kind==='voice'&&action.line===69));
   loadFails=true;flash.execute(command(files[0]));flash.advance();await settleIo();
   assert.throws(()=>flash.advance(),/finisher Flash preparation failed/);
   assert.equal(flash.blocksDispatch,false);assert.equal(g.readDword(0x76075c)&0x800,0);
  }finally{flash.clear();owner.dispose();}
 }finally{await reader.close();}
});

test('Steam 7006 result cut-ins bind the original atlases and release failed slot initialization',{skip:!existsSync('dataset.local.json')},async t=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd'),lin=decodeLin(await reader.bytes('data/_scr/ha/e00_000_102.lin'));
  const commands=decodeLinInstructions(lin).filter(c=>c.opcode===0x7006);
  const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const paths=new Set(reader.index.assets.map(asset=>asset.path));
  let decoded=0;
  const {owner,freed}=backend({load:path=>reader.bytes(path),texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++decoded};
  }});
  const flash=new NativeLinFlash(owner,g,params,async path=>paths.has(path));
  try{
   for(const id of [1014,1015,1016,1017]){
    const actual=commands.filter(c=>c.operands[1]*256+c.operands[2]===id),[start,show,wait,followUp,waitFollowUp,close]=actual;
    assert.deepEqual([start,show,wait,followUp,waitFollowUp,close].map(c=>c.operands[3]),[100,1,102,6,102,103]);
    const at=0x76a0b8+16*start.operands[0];
    assert.deepEqual(flash.execute(start),{yield:true});
    for(let i=0;i<1000&&!g.readDword(at+4);i++){await delay(2);flash.advance();}
    const resource=owner.get(g.readDword(at+4));
    assert.equal(resource.v.getInt16(56,true),1000);assert.equal(resource.names.size,108);
    const petal=resource.names.get('i_hanabira_s_020')!;
    assert.equal(petal.v.getInt16(16,true),resource.textureSlot(1));
    assert.deepEqual([petal.v.getUint16(28,true),petal.v.getUint16(30,true)],id===1017?[368,88]:[337,87]);
    g.word(0x80352c,0x4040);flash.advance();assert.equal(resource.v.getFloat32(140,true),8);
    let packets=0;
    for(const [play,finished] of [[show,wait],[followUp,waitFollowUp]]){
     assert.deepEqual(flash.execute(play),{yield:false});
     for(let i=0;i<500&&flash.execute(finished)?.nextOffset!==undefined;i++){
      flash.advance();packets+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
     }
     assert.deepEqual(flash.execute(finished),{yield:true});
    }
    assert.ok(packets>0);
    assert.deepEqual(flash.execute(close),{yield:false});
    for(let i=0;i<4;i++)flash.advance();
    assert.equal(owner.records[resource.id],resource);
    flash.advance();assert.equal(owner.records[resource.id],null);assert.equal(owner.textures.size,0);
   }
   const result=commands.filter(c=>c.operands[1]*256+c.operands[2]===1018);
   const [load,wait,...play]=result,close=play.pop()!;
   const at=0x76a0b8+16*load.operands[0];
   const table=new NativeLinFlashTable(params);
   assert.equal(result.length,43);
   assert.deepEqual(flash.execute(load),{yield:true});
   assert.deepEqual(flash.execute(wait),{yield:true,nextOffset:wait.offset});
   for(let i=0;i<1000&&!g.readDword(at+4);i++){await delay(2);flash.advance();}
   assert.deepEqual(flash.execute(wait),{yield:true});
   const resultRecord=owner.get(g.readDword(at+4));
   assert.ok(owner.trace.some(row=>row.file==='result_mousou.pak'&&row.kind===28));
   let packets=0;
   for(const command of play){
    assert.deepEqual(flash.execute(command),{yield:false});
    assert.equal(resultRecord.v.getInt16(56,true),800);
    assert.equal(resultRecord.v.getUint32(288,true),4103);
    assert.equal(resultRecord.movie.frames[resultRecord.v.getUint32(128,true)].label,table.label(command.operands[3]));
    packets+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
   }
   assert.ok(packets>0);

   const rose=commands.find(c=>c.operands[2]===246&&c.operands[3]===100)!;
   const roseAt=0x76a0b8+16*rose.operands[0];
   flash.execute(rose);
   for(let i=0;i<1000&&!owner.records.some(r=>r&&r!==resultRecord&&r.phase==='ready');i++)await delay(2);
   const unpublished=owner.records.find(r=>r&&r!==resultRecord&&r.phase==='ready')!;
   const malformed=new Error('Invalid cut-in atlas override');
   t.mock.method(unpublished,'textureSlot',()=>{throw malformed;});
   assert.throws(()=>flash.advance(),{message:'Native A86D0 flash initialization failed',cause:malformed});
   assert.equal(g.readDword(roseAt),0);assert.equal(g.readDword(roseAt+4),0);
   assert.equal(owner.records[unpublished.id],null);
   assert.equal(owner.records[resultRecord.id],resultRecord);
   assert.equal(owner.textures.size,resultRecord.textures.length);
   assert.deepEqual(flash.execute(close),{yield:false});
   for(let tick=0;tick<5;tick++)flash.advance();
   assert.equal(owner.records[resultRecord.id],null);
   assert.equal(owner.textures.size,0);
   assert.equal(freed.length,decoded);
  }finally{flash.clear();owner.dispose();}
 }finally{await reader.close();}
});
test('Steam 7030/35 runs the authored bonus messages, input wait and Flash slot release',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const path='data/_flash/ha/result_bonus_window.pak';
  const [lin,params,flashTable,rules,normalFont,movie]=await Promise.all([
   'data/_scr/ha/e00_000_102.lin','data/_dat/params64.bnd','data/_dat/FlashTexUV64.bnd','data/_dat/Font_Rule64.bnd',
   'data/_font/ha/FontNormal.table',path,
  ].map(p=>reader.bytes(p)));
  const tables=new NativeFlashTable(flashTable),fonts=new Map([[0,new NativeBitmapFont(normalFont,3072,1536)]]);
  const fontRules=new NativeFontRules(rules);
  const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  let decoded=0,advance=false,delayLoad=false,cleared=0,unblock:(()=>void)|undefined;
  const cues:number[]=[];
  const {owner,freed}=backend({load:async file=>{
   assert.equal(file,path);
   if(delayLoad)await new Promise<void>(resolve=>{unblock=resolve;});
   return movie;
  },texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++decoded};
  }});
  const flash=new NativeLinFlash(owner,g,params,async file=>file===path,{
   interruptWorldCamera:()=>assert.fail('Unexpected camera change'),pauseOneShot:()=>assert.fail('Unexpected voice pause'),
   playCue:id=>cues.push(id),resultBonus:{confirm:()=>advance,clearActiveLine:()=>{cleared++;}},
  });
  const prepared=readPreparedLin(prepareLinArtifact(lin));
  const tick=(event=false)=>{
   flash.advance();
   if(event){flash.advanceModalEventUi();return flash.modalEventWork();}
   return owner.advanceDisplayPass(0).concat(owner.advanceDisplayPass(1));
  };
  const commands=decodeLinInstructions(prepared).filter(c=>c.opcode===0x7030&&c.operands[1]===0x35);
  assert.equal(commands.length,25);
  try{
   for(const [index,c] of commands.entries()){
    const file=index===0?decodeLin(lin):prepared,{jump,label}=readLinArgumentBlock(file,c);
    const text=decodeLinInstructionAt(file,jump.nextOffset).operands;
    const machine=new LinMachine(file,{work:new Int32Array(48),flags:new Uint32Array(64),host:{execute:(c,m)=>flash.execute(c,m)}});
    machine.enterBorrowed(c.offset);
    g.word(0x767098,64);
    assert.equal(machine.step().kind,'yield');assert.equal(machine.pc,label.nextOffset);
    assert.equal(g.readWord(0x767098),0);assert.equal(cleared,index+1);assert.ok(flash.blocksDispatch);
    advance=true;tick(index!==0);advance=false;await settleIo();
    let work:ReturnType<NativeLinFlash<number>['resultBonusText']>[number]|undefined;
    let quads=0;
    for(let i=0;i<180&&!work;i++){
     quads+=tick(index!==0).filter(q=>q.bucket===4105&&q.texture).length;
     [work]=flash.resultBonusText(tables);
    }
    assert.ok(quads>0&&work&&flash.blocksDispatch);
    assert.equal(work.sourceText,file.texts[text[0]*256+text[1]]);assert.equal(work.baseRule,60);
    const layout=layoutNativeDialogue(work.sourceText,fontRules,fonts,work);
    assert.ok(layout.glyphs.length>0&&layout.glyphs[0].y>=work.y);
    const record=owner.get(g.readDword(0x76a0fc));
    assert.equal(record.names.get('i_bonus')?.v.getInt16(16,true),record.textureSlot(1));
    const effect=record.names.get('alpha_add_kirari_ef_s_000');
    assert.equal(effect?.v.getInt16(16,true),record.textureSlot(0));
    assert.equal(effect?.v.getUint16(28,true),128);
    for(let i=0;i<8;i++)tick(index!==0);
    assert.equal(cues.length,index);assert.ok(flash.blocksDispatch);
    advance=true;tick(index!==0);advance=false;
    assert.equal(cues.at(-1),2);assert.equal(cues.length,index+1);
    assert.ok(flash.blocksDispatch);
    for(let i=0;i<180&&flash.blocksDispatch;i++)tick(index!==0);
    assert.ok(!flash.blocksDispatch);assert.equal(g.readDword(0x76075c)&8,0);
    assert.equal(g.readDword(0x76a0fc),0);assert.equal(owner.textures.size,0);
   }
   delayLoad=true;
   assert.ok(flash.execute(commands[0],{file:prepared})?.yield);
   tick();await settleIo();assert.ok(unblock);
   flash.clear();unblock();await settleIo();
   assert.ok(!flash.blocksDispatch);assert.equal(owner.textures.size,0);
   assert.equal(freed.length,decoded);
  }finally{flash.clear();owner.dispose();}
 }finally{await reader.close();}
});
test('Steam dialogue wait opens the CPK history UI, scrolls, replays its voice and releases the panel',{skip:!existsSync('dataset.local.json')},async t=>{
 const doc=Object.assign(new EventTarget(),{querySelector:()=>null}),canvas=new EventTarget();
 const pad={connected:false,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
 for(const [key,value] of Object.entries({document:doc,window:new EventTarget(),
  HTMLButtonElement:class {},HTMLElement:class {},navigator:{getGamepads:()=>[pad]}})){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else Reflect.deleteProperty(globalThis,key);});
 }
 const input=createGameInput(canvas);
 const reader=await localCpkReader(),read=(path:string)=>reader.bytes(path);
 try{
  const [params,flash,uv,raw,fontRules]=await Promise.all(['data/_dat/params64.bnd','data/_dat/FlashTexUV64.bnd',
   'data/_flash/bt_ico_uv_pc.bnu','data/_scr/ha/e00_005_000.lin',NATIVE_DIALOGUE_FILES.fontRules].map(read));
  const file=readPreparedLin(prepareLinArtifact(raw)),style=nativeDialogueSpeakerStyle(params);
  const {memory,fade,dialogueWindow}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const history=new NativeDialogueHistory(memory,id=>!style(id).speakerAlternate);
  for(const index of [0,1,2,3,4,4]){
   const text=file.texts[index];assert.ok(text!==null);
   history.setSpeaker(index===0?72:17);history.setVoice(17,0,index===4?2:-1);history.record(text);
  }
  let decoded=0,locked=false,hidden=false,visible=false,geometry=0,stopVoices=0,delayLoad=false,skipCloseFade=false,resumeLoad:(()=>void)|undefined;
  const voice:{speaker:number;bank:number;line:number;signal:AbortSignal}[]=[],cues:number[]=[];
  const {owner,freed}=backend({worldFlags:()=>fade.worldFlags,load:async path=>{
   if(delayLoad)await new Promise<void>(resolve=>{resumeLoad=resolve;});
   return read(path);
  },texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++decoded};
  }});
  const log=new NativeDialogueLog(owner,history,new NativeFlashTable(flash),{
   read,buttonUv:()=>uv,device:()=>2,chapter:()=>1,fade,palette:readFadePalette(params),
   enter(){assert.equal(locked,false);locked=true;return ()=>{locked=false;};},
   hideDialogue(){hidden=true;return ()=>{hidden=false;};},setVisible:state=>{visible=state;},cue:id=>cues.push(id),
   voice:(entry,signal)=>{voice.push({...entry,signal});return new Promise(resolve=>signal.addEventListener('abort',()=>resolve(),{once:true}));},
   stopVoices:()=>{stopVoices++;},skipCloseFade:()=>skipCloseFade,
  });
  const dialogue=new DialogueHost({windowState:dialogueWindow,onHistory:()=>log.open()});
  const wait=decodeLinInstructions(file).find(command=>command.opcode===0x700c&&command.offset>244);assert.ok(wait);
  const vm=new LinMachine(file,{work:new Int32Array(48),flags:new Uint32Array(64),entryOffset:wait.offset,host:dialogue});
  const tick=(input:Parameters<typeof log.advance>[1]={})=>{
   if(fade.worldFlags&0x400000)advanceFade(fade,32);
   log.advance(32,input);geometry+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
  };
  try{
   canvas.dispatchEvent(Object.assign(new Event('mousedown'),{button:1}));
   assert.equal(input.sample(0,false).dialogueLog,true);assert.equal(input.sample(0,false).dialogueLog,false);
   pad.connected=true;pad.buttons[3].pressed=true;
   assert.equal(input.sample(0,false).dialogueLog,true);assert.equal(input.device,'gamepad');
   assert.equal(input.sample(0,false).dialogueLog,false);
   pad.connected=false;
   doc.dispatchEvent(Object.assign(new Event('keydown'),{code:'KeyS',repeat:false}));
   dialogue.active=true;
   assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,wait.nextOffset);
   assert.ok(dialogue.updateScript(32,{history:input.sample(0,false).dialogueLog}).hold);
   assert.ok(log.active&&locked&&dialogue.waiting);
   for(let i=0;i<450&&log.selection?.phase!=='browse';i++){tick();await delay(2);}
   assert.deepEqual(log.selection,{phase:'browse',top:2,selected:5});
   assert.ok(visible&&hidden&&geometry>0);
   assert.ok(log.text().length>=4&&log.text().every(item=>item.opacity===1&&item.baseRule===29));
   const fonts=new Map<number,NativeBitmapFont>();
   for(const [i,name] of NATIVE_DIALOGUE_FILES.fontNames.entries()){
    const prefix='data/_font/ha/'+name,atlas=decodeBtx(await read(prefix+'.btx'),prefix+'.btx');
    fonts.set(i,new NativeBitmapFont(await read(prefix+'.table'),atlas.width,atlas.height));
   }
   const rules=new NativeFontRules(fontRules);
   const rendered=log.text().flatMap(item=>layoutNativeDialogue(item.sourceText,rules,fonts,item).glyphs);
   assert.ok(rendered.length>0&&rendered.every(glyph=>Number.isFinite(glyph.x)&&Number.isFinite(glyph.y)));
   const fontChange=layoutNativeDialogue('#I2#.a#R01#.b',rules,fonts,{baseRule:29});
   assert.deepEqual(fontChange.glyphs.map(glyph=>glyph.font),[2,rules.rule(1).font]);
   tick({confirm:true});tick({confirm:true});assert.equal(voice.length,1);
   assert.deepEqual([voice[0].speaker,voice[0].bank,voice[0].line],[17,0,2]);
   tick({direction:-1});assert.deepEqual(log.selection,{phase:'browse',top:2,selected:2});
   tick({direction:-1});assert.deepEqual(log.selection,{phase:'boundary',top:0,selected:0});
   assert.equal(cues.at(-1),0);
   tick({held:true,confirm:true});assert.equal(log.selection?.phase,'boundary');assert.equal(voice.length,1);
   tick();assert.equal(log.selection?.phase,'browse');
   tick({down:true});tick({down:true});
   tick({direction:1});assert.deepEqual(log.selection,{phase:'boundary',top:0,selected:2});
   tick();tick({direction:-1});
   tick({direction:1});assert.deepEqual(log.selection,{phase:'browse',top:0,selected:3});
   tick({down:true});assert.deepEqual(log.selection,{phase:'browse',top:1,selected:4});
   tick({direction:1});assert.deepEqual(log.selection,{phase:'boundary',top:2,selected:5});
   tick();tick({direction:-1});tick({direction:-1});tick();
   assert.deepEqual(log.selection,{phase:'browse',top:0,selected:0});
   tick({confirm:true});assert.equal(cues.at(-1),0);
   tick({cancel:true});assert.equal(log.selection?.phase,'fade-close');assert.equal(fade.direction,1);
   assert.equal(voice[0].signal.aborted,false);
   for(let i=0;i<80&&log.selection?.phase==='fade-close';i++)tick();
   assert.equal(log.selection?.phase,'closing');assert.ok(voice[0].signal.aborted);
   for(let i=0;i<300&&log.active;i++)tick();
   assert.ok(!log.active&&!visible&&!hidden&&!locked&&dialogue.waiting);
   assert.equal(vm.pc,wait.nextOffset);
   assert.equal(stopVoices,2);assert.equal(owner.textures.size,0);assert.equal(freed.length,decoded);
   delayLoad=true;assert.ok(log.open());
   for(let i=0;i<180&&!resumeLoad;i++){tick();await delay(2);}
   assert.ok(resumeLoad&&hidden&&locked);
   log.clear();const beforeCancel=decoded;resumeLoad();
   for(let i=0;i<180&&(decoded===beforeCancel||decoded!==freed.length);i++)await delay(2);
   assert.ok(decoded>beforeCancel&&!hidden&&!locked&&!visible&&!log.active);
   assert.equal(owner.textures.size,0);assert.equal(freed.length,decoded);
   delayLoad=false;skipCloseFade=true;assert.ok(log.open());
   for(let i=0;i<450&&log.selection?.phase!=='browse';i++){tick();await delay(2);}
   assert.equal(log.selection?.phase,'browse');
   tick({cancel:true});assert.equal(log.selection?.phase,'closing');assert.equal(fade.direction,0);
   for(let i=0;i<300&&log.active;i++)tick();
   assert.ok(!log.active&&!visible&&!hidden&&!locked);
   assert.equal(owner.textures.size,0);assert.equal(freed.length,decoded);
  }finally{log.clear();owner.dispose();}
 }finally{input.dispose();await reader.close();}
});

test('Steam 7006 runs the five original help movies and the device-specific instruction sheet',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd'),lin=decodeLin(await reader.bytes('data/_scr/ha/e00_000_104.lin'));
  const commands=decodeLinInstructions(lin).filter(c=>c.opcode===0x7006);
  const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const paths=new Set(reader.index.assets.map(asset=>asset.path));
  let decoded=0,device=0;
  const audio:NativeUiAudioAction[]=[];
  const {owner,freed}=backend({timelineAudio:action=>audio.push(action),load:path=>reader.bytes(path),texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++decoded};
  }});
  const flash=new NativeLinFlash(owner,g,params,async path=>paths.has(path),{
   interruptWorldCamera:()=>assert.fail('Unexpected camera interruption'),pauseOneShot:()=>assert.fail('Unexpected one shot pause'),
   playCue:()=>assert.fail('Unexpected help cut-in cue'),deviceMode:()=>device,
  });
  try{
   for(const [id,name,index] of [[1035,'i_lr_l1',0],[1039,'i_01',1],[1042,'i_yazirusi',1],[1049,'i_yazirusi',3],[1065,'i_01',1]] as const){
    const group=commands.filter(c=>c.operands[1]*256+c.operands[2]===id),show=group.find(c=>c.operands[3]===2)!,wait=group.find(c=>c.operands[3]===102)!,close=group.find(c=>c.operands[3]===103)!;
    const at=0x76a0b8+16*show.operands[0];
    assert.deepEqual(flash.execute(show),{yield:true,nextOffset:show.offset});
    for(let i=0;i<1000&&!g.readDword(at+4);i++){await delay(2);flash.advance();}
    const record=owner.get(g.readDword(at+4));
    assert.equal(record.names.get(name)?.v.getInt16(16,true),record.textureSlot(index));
    assert.deepEqual(flash.execute(show),{yield:false});
    assert.equal(record.names.get('i_vita_000')?.bytes[22],0);
    if(id===1065)for(const sample of [1,2]){
     device=sample;assert.deepEqual(flash.execute(show),{yield:false});
     assert.equal(record.names.get('i_01')?.v.getInt16(16,true),record.textureSlot(sample+2));
    }
    assert.deepEqual(flash.execute(wait),{yield:true,nextOffset:wait.offset});
    let packets=0;
    for(let i=0;i<300&&flash.execute(wait)?.nextOffset!==undefined;i++){
     flash.advance();packets+=owner.advanceDisplayPass(0).length+owner.advanceDisplayPass(1).length;
    }
    assert.ok(packets>0);assert.deepEqual(flash.execute(wait),{yield:true});
    const labels=new Set([2]);
    for(const command of group)if(command.operands[3]<100&&!labels.has(command.operands[3])){
     labels.add(command.operands[3]);assert.deepEqual(flash.execute(command),{yield:false});
     for(let tick=0;tick<16&&record.bytes[4]&&!record.bytes[6];tick++){
      flash.advance();owner.advanceDisplayPass(0);owner.advanceDisplayPass(1);
     }
    }
    assert.deepEqual(flash.execute(close),{yield:false});
    for(let i=0;i<5;i++)flash.advance();
    assert.equal(owner.textures.size,0);
   }
   assert.equal(freed.length,decoded);
  }finally{flash.clear();owner.dispose();}
 }finally{await reader.close();}
});
test('Steam help overlays borrow the shared Flash slot and bind the original device atlases',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [params,buttonUv,rawHelp]=await Promise.all(['data/_dat/params64.bnd','data/_flash/bt_ico_uv_pc.bnu',
   'data/_scr/ha/e41_000_000.lin'].map(path=>reader.bytes(path)));
  const paths=new Set(reader.index.assets.map(asset=>asset.path)),loaded:string[]=[];
  const {memory,game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  let decoded=0,device=0,resumeLoad:(()=>void)|undefined,delayLoad=false;
  const {owner,freed}=backend({load:async path=>{
   loaded.push(path);
   if(delayLoad)await new Promise<void>(resolve=>{resumeLoad=resolve;});
   return reader.bytes(path);
  },texture:async bytes=>{
   const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++decoded};
  }});
  const flash=new NativeLinFlash(owner,g,params,async path=>paths.has(path),{
   interruptWorldCamera:()=>assert.fail('Unexpected help camera interruption'),pauseOneShot:()=>assert.fail('Unexpected help voice pause'),
   playCue:()=>assert.fail('Unexpected help cue'),deviceMode:()=>device,helpButtonUv:()=>buttonUv,
  });
  const ui=new NativeGameUi(owner,game,g,new NativeFlashTable(params),()=>device);
  ui.bindHelpOverlay(id=>flash.openHelpOverlay(id));
  const waitForRecord=async()=>{
   for(let i=0;i<1000&&!g.readDword(0x76a0fc);i++){await delay(2);flash.advance();}
   return owner.get(g.readDword(0x76a0fc));
  };
  try{
   for(const sample of [
    {id:1033,device:0,file:'000',name:'i_bt_circle',uv:[200,0]},
    {id:1034,device:1,file:'001',name:'i_bt_circle',slot:3},
    {id:1036,device:2,file:'003',name:'i_bt_udlr',slot:4,uv:[150,100]},
    {id:1038,device:1,file:'005',name:'i_bt_udlr',slot:4,uv:[128,182]},
    {id:1040,device:0,file:'007',name:'i_bt_circle',slot:2,uv:[50,0]},
    {id:1041,device:1,file:'008',name:'i_bt_circle_003',slot:3,uv:[50,0]},
    {id:1041,device:2,file:'008_ky',name:'i_bt_circle_003',slot:2,uv:[144,104]},
   ]){
    device=sample.device;
    const lease=flash.openHelpOverlay(sample.id);
    assert.equal(g.readDword(0x76a0f8),1);
    assert.throws(()=>flash.openHelpOverlay(sample.id),/already owned/);
    const record=await waitForRecord();
    assert.equal(loaded.at(-1),'data/_flash/ha/help_'+sample.file+'.pak');
    assert.strictEqual(record,lease.resource());
    const clip=record.names.get(sample.name);
    assert.ok(clip,sample.name);
    if(sample.slot!==undefined)assert.equal(clip.v.getInt16(16,true),record.textureSlot(sample.slot));
    if(sample.uv)assert.deepEqual([clip.v.getUint16(28,true),clip.v.getUint16(30,true)],sample.uv);
    lease.release();
    assert.equal(owner.textures.size,0);
   }
   for(const file of [decodeLin(rawHelp),readPreparedLin(prepareLinArtifact(rawHelp))]){
    device=2;
    const run=(entryOffset:number)=>{
     const vm=new LinMachine(file,{work:game.work,flags:game.flags,stateOwnership:'shared',entryOffset,host:{execute:c=>ui.executeHelp(c)}});
     assert.equal(vm.run().event.kind,'yield');
     assert.equal(vm.pc,entryOffset+10);
    };
    run(681);
    const record=await waitForRecord();
    for(let i=0;i<300&&ui.helpStatus?.phase!=='waiting';i++){
     flash.advance();ui.advanceHelp();owner.advanceDisplayPass(0);owner.advanceDisplayPass(1);
    }
    assert.equal(ui.helpStatus?.phase,'waiting');
    assert.equal(ui.helpStatus?.handle,record.id);
    assert.equal(record.v.getUint32(288,true),4105);
    assert.equal(g.readByte(0x76a41c),0);
    run(1309);
    const countdown=[];
    for(let i=0;i<300&&ui.helpStatus;i++){
     flash.advance();ui.advanceHelp();owner.advanceDisplayPass(0);owner.advanceDisplayPass(1);
     const remaining=g.readByte(0x76a104);
     if(remaining)countdown.push(remaining);
    }
    assert.deepEqual(countdown,[5,4,3,2,1]);
    assert.equal(ui.helpStatus,null);
    assert.ok(!flash.owns(4));assert.equal(owner.textures.size,0);
   }
   delayLoad=true;
   assert.ok(ui.executeHelp(decodeLinInstructionAt(decodeLin(rawHelp),681))?.yield);
   await delay(5);assert.ok(resumeLoad);
   const beforeCancel=decoded;
   ui.releaseHelp();resumeLoad();
   for(let i=0;i<100&&(decoded===beforeCancel||freed.length!==decoded);i++)await delay(2);
   assert.ok(decoded>beforeCancel);
   assert.ok(!flash.owns(4));assert.equal(g.readDword(0x76a0f8),0);
   assert.equal(owner.textures.size,0);assert.equal(freed.length,decoded);
  }finally{ui.dispose();flash.clear();owner.dispose();}
 }finally{await reader.close();}
});
test('actual Steam LIN 7006 puzzle and kids cut-ins use their native timing, tracks and cleanup',{skip:!existsSync('dataset.local.json')},async t=>{
 const doc=Object.assign(new EventTarget(),{querySelector:()=>null});
 const pad={connected:false,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false}))};
 for(const [key,value] of Object.entries({document:doc,window:new EventTarget(),
  HTMLButtonElement:class {},HTMLElement:class {},navigator:{getGamepads:()=>[pad]}})){
  const previous=Object.getOwnPropertyDescriptor(globalThis,key);
  Object.defineProperty(globalThis,key,{value,configurable:true});
  t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else Reflect.deleteProperty(globalThis,key);});
 }
 const input=createGameInput(new EventTarget());
 const key=(type:string,code:string)=>doc.dispatchEvent(Object.assign(new Event(type),{code,repeat:false}));
 const publish=(g:NativePlayerStartupGlobals)=>{
  const sample=input.sample(0,false);
  g.word(0x80352c,sample.dpad|(sample.scriptAccelerate?0x40:0));
  return sample;
 };
 const reader=await localCpkReader();
 try{
  const params=await reader.bytes('data/_dat/params64.bnd');
  for(const [name,id,pak] of [['e50_011_001',1000,'pzl_clr.pak'],['e50_009_001',1001,'kids_cutin.pak']] as const){
   const lin=decodeLin(await reader.bytes('data/_scr/ha/'+name+'.lin'));
   const commands=decodeLinInstructions(lin).filter(c=>c.opcode===0x7006&&(c.operands[1]*256+c.operands[2])===id);
   const source=await reader.bytes('data/_flash/ha/'+pak);
   const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),effects:(number|string)[]=[];
   const {owner,freed}=backend({load:async path=>{assert.equal(path,'data/_flash/ha/'+pak);return source;},
    texture:async bytes=>{const t=decodeNativeUiTexture(bytes);return {width:t.width,height:t.height,resource:t.rgba.length};}});
   const flash=new NativeLinFlash(owner,g,params,async()=>true,{
    interruptWorldCamera:()=>effects.push('camera'),
    pauseOneShot:paused=>effects.push(paused?'pause':'resume'),playCue:cue=>effects.push(cue)
   });
   g.dword(0x76075c,0x20000);
   const [start]=commands;assert.equal(start.operands[3],1);
   assert.deepEqual(flash.execute(start),{yield:true,nextOffset:start.offset});
   assert.ok(g.readDword(0x7ebba0)&0x8000000);assert.ok(g.readDword(0x76075c)&0x40000);
   await settleIo();flash.advance();assert.deepEqual(flash.execute(start),{yield:false});
   const rec=owner.get(g.readDword(0x76a0bc)),textureCount=owner.textures.size;
   key('keydown','KeyZ');key('keydown','End');
   assert.equal(publish(g).runPressed,true);assert.equal(publish(g).runPressed,false);
   assert.equal(input.takeAction(),false);
   flash.advance();
   assert.equal(rec.v.getFloat32(140,true),id===1000?1:8);
   key('keyup','KeyZ');key('keyup','End');
   pad.connected=true;pad.buttons[13].pressed=true;pad.buttons[1].pressed=true;
   assert.equal(publish(g).scriptAccelerate,false);flash.advance();assert.equal(rec.v.getFloat32(140,true),1);
   pad.buttons[1].pressed=false;pad.buttons[0].pressed=true;
   assert.equal(publish(g).scriptAccelerate,true);flash.advance();assert.equal(rec.v.getFloat32(140,true),id===1000?1:8);
   assert.equal(input.takeAction(),true);
   pad.buttons[0].pressed=false;pad.buttons[13].pressed=false;pad.connected=false;
   assert.equal(publish(g).scriptAccelerate,false);flash.advance();assert.equal(rec.v.getFloat32(140,true),1);
   if(id===1000){assert.equal(rec.v.getInt16(56,true),640);assert.equal(rec.v.getUint32(288,true),4106);}
   const firstWait=commands[1];
   assert.deepEqual(flash.execute(firstWait),{yield:true,nextOffset:firstWait.offset});
   for(let i=0;i<240&&rec.bytes[4]&&!rec.bytes[6];i++)rec.advanceMainTimeline();
   assert.deepEqual(flash.execute(firstWait),{yield:true});
   for(const command of commands.slice(2)){
    if(command.operands[3]===102){
     for(let i=0;i<240&&rec.bytes[4]&&!rec.bytes[6];i++)rec.advanceMainTimeline();
     assert.deepEqual(flash.execute(command),{yield:true});
    }else assert.deepEqual(flash.execute(command),{yield:false});
   }
   for(let i=0;i<4;i++)flash.advance();
   assert.equal(owner.textures.size,textureCount);
   flash.advance();assert.equal(owner.textures.size,0);assert.equal(freed.length,textureCount);
   assert.equal(g.readDword(0x7ebba0)&0x8000000,0);assert.equal(g.readDword(0x76075c),0x20000);
   assert.deepEqual(effects,id===1000?['camera','pause',1026,'resume']:['pause',1032,1026,'resume']);
   owner.dispose();
  }
 }finally{input.dispose();await reader.close();}
});
test('Steam 7006 kotodama acquisition binds all eight original atlas rows and releases the shared flash slot',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const paths=['e00_014_000','e01_084_001','e02_011_000','e03_024_000','e04_061_001','e50_009_001','e43_000_000','e73_000_004'];
  const pakPath='data/_flash/ha/ktdm_get.pak',source=await reader.bytes(pakPath);
  const tableNames=['ktdm_kanji_uv','ktdm_fullname_uv','ktdm_pl_uv_000','ktdm_ef_uv_000'];
  const atlas=new Map(await Promise.all(tableNames.map(async name=>{
   const path='data/_ui/ha/'+name+'.bct';return [path,await reader.bytes(path)] as const;
  })));
  const params=await reader.bytes('data/_dat/params64.bnd'),reads:string[]=[],cues:number[]=[];
  const {memory}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
  const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
  const {owner,freed}=backend({
   resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
   load:async path=>{reads.push(path);const contents=path===pakPath?source:atlas.get(path);assert.ok(contents);return contents;},
   texture:async bytes=>{const t=decodeNativeUiTexture(bytes);return {width:t.width,height:t.height,resource:t.rgba.length};}
  });
  const unexpected=()=>assert.fail('Weapon acquisition must not pause ONESHOT or interrupt WCM');
  const flash=new NativeLinFlash(owner,g,params,async path=>path===pakPath,{
   interruptWorldCamera:unexpected,pauseOneShot:unexpected,playCue:id=>cues.push(id)
  });
  let submitted=0,textures=0;
  for(const [row,name] of paths.entries()){
   const id=1021+row,lin=decodeLin(await reader.bytes('data/_scr/ha/'+name+'.lin'));
   const [start,wait,close]=decodeLinInstructions(lin).filter(c=>c.opcode===0x7006&&c.operands[1]*256+c.operands[2]===id);
   assert.deepEqual([start.operands[3],wait.operands[3],close.operands[3]],[1,102,103]);
   assert.deepEqual(flash.execute(start),{yield:true,nextOffset:start.offset});
   await settleIo();flash.advance();assert.deepEqual(flash.execute(start),{yield:false});
   const handle=g.readDword(0x76a0bc),record=owner.get(handle);
   assert.equal(record.v.getUint32(288,true),4106);
   const labels=[['p_ktdm_kanji','alpha_add_ktdm_kanji'],['alpha_add_ktdm_fullname'],['alpha_add_ktdm_pl'],['alpha_add_ktdm_ef']];
   for(const [index,uv] of [...atlas.values()].entries()){
    const offset=row*16;
    for(const label of labels[index]){
     const work=record.names.get(label)!.bytes,view=new DataView(work.buffer,work.byteOffset,work.byteLength);
     assert.deepEqual([view.getUint16(28,true),view.getUint16(30,true)],[uv.readUint16LE(offset),uv.readUint16LE(offset+2)]);
    }
   }
   assert.deepEqual(flash.execute(wait),{yield:true,nextOffset:wait.offset});
   for(let i=0;i<400&&record.bytes[4]&&!record.bytes[6];i++)submitted+=owner.advanceDisplayPass(0).length;
   assert.deepEqual(flash.execute(wait),{yield:true});
   textures+=owner.textures.size;
   assert.deepEqual(flash.execute(close),{yield:false});
   for(let i=0;i<5;i++)flash.advance();
   assert.equal(owner.textures.size,0);assert.equal(g.readDword(0x76a0bc),0);
  }
  assert.ok(submitted>0);
  assert.equal(freed.length,textures);
  assert.deepEqual(reads.filter(path=>path!==pakPath),[...atlas.keys()]);
  assert.deepEqual(cues,paths.flatMap(()=>[72,1026]));
  owner.dispose();
 }finally{await reader.close();}
});
test('7012 publishes on phase 3, crossfades in the shared bank and cancels late preparation',async()=>{
 const params=Buffer.alloc(1200);
 params.writeBigUInt64LE(16n,24);params.writeInt32LE(-304,16+864);
 params.writeBigUInt64LE(64n,40);params.writeUInt32LE(136,48);
 params.writeBigUInt64LE(1160n,64+135*8);params.write('fl_in',1160);
 const memory=new NativePlayerStartupGlobals(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 const globals={world:{flags:0},platform787024:{flags:0},platform786FC8:{flags:0},scriptFlags:0,textSpeed:1,textDelay:0,resourceLoaded:0,scanLimit:8};
 const {owner,freed}=backend();
 let resume!:()=>void,enter!:()=>void;
 const entered=new Promise<void>(r=>enter=r),gate=new Promise<void>(r=>resume=r);
 let handle=0;
 const portraits=new NativePortraits(owner,memory,globals,params,async()=>{throw Error('unexpected animation load');},async()=>{
  const resource=++handle;
  if(resource===3){enter();await gate;}
  return {width:2048,height:2048,resource};
 });
 const command=(character:number,side=0)=>({opcode:0x7012,offset:12,nextOffset:19,operands:Uint8Array.of(0,character,0,side,1)});
 portraits.execute(command(1));
 await portraits.settled();assert.equal(portraits.pending,true);
 assert.equal(portraits.work().length,0);
 portraits.advance(32);assert.equal(portraits.pending,false);
 assert.equal(portraits.work()[0].positions[0],-312);
 assert.equal(portraits.work()[0].color[3],16/255);
 for(let i=0;i<16;i++)portraits.advance(32);
 portraits.execute(command(2));
 await portraits.settled();portraits.advance(32);
 assert.deepEqual(portraits.work().map(w=>[w.order,w.color[3]]),[[0,16/255],[3,240/255]]);
 assert.equal(owner.textures.size,2);
 for(let i=0;i<17;i++)portraits.advance(32);
 assert.equal(memory.readByte(0x769b04+84*3+16),1);
 portraits.advance(32);assert.deepEqual(freed,[1]);
 portraits.execute(command(0,3));
 memory.word(0x80352c,0x4040);
 portraits.advance(32);assert.equal(memory.readByte(0x769b04+16),3);
 assert.deepEqual(freed,[1]);
 for(let i=0;i<3;i++)portraits.advance(32);
 assert.deepEqual(freed,[1,2]);
 portraits.execute(command(3));await entered;
 portraits.clear();resume();await portraits.settled();
 assert.deepEqual(freed,[1,2,3]);assert.equal(owner.textures.size,0);
 assert.equal(globals.scriptFlags,0);assert.equal(portraits.work().length,0);
});
test('7013 times the shared color quad, rewinds while busy and clears the mode-owned state',()=>{
 const params=Buffer.alloc(1200);
 params.writeBigUInt64LE(16n,24);params.writeBigUInt64LE(64n,40);params.writeUInt32LE(136,48);
 params.writeBigUInt64LE(1160n,64+135*8);params.write('fl_in',1160);
 const {memory,world,platform787024,platform786FC8}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const globals={world,platform787024,platform786FC8,scriptFlags:0,textSpeed:1,textDelay:0,resourceLoaded:0,scanLimit:8};
 const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 const unused=async()=>{throw Error('Untextured color flash attempted to load a resource');};
 const {owner}=backend(),portraits=new NativePortraits(owner,g,globals,params,unused,unused);
 const c={opcode:0x7013,offset:20,nextOffset:29,operands:Uint8Array.of(32,64,128,2,1,4,100)};
 g.dword(0x7b9740,1);
 assert.deepEqual(portraits.execute(c),{yield:false});
 assert.deepEqual(portraits.execute(c),{yield:true,nextOffset:c.offset});
 g.dword(0x769b04,1);g.dword(0x769b0c,1);
 portraits.advance(32);assert.equal(g.readDword(0x769db4),0);
 g.dword(0x769b04,-1);g.dword(0x769b0c,0);
 portraits.advance(32);assert.equal(g.readDword(0x769db4),1600);
 const work=portraits.colorFlash();
 assert.equal(work[0].bucket,4108);assert.equal(work[0].texture,null);
 assert.deepEqual(work[0].color,[64/255,128/255,1,100/255]);
 const renderer=Object.assign(Object.create(Renderer3D.prototype) as Renderer3D,{gl:{isContextLost:()=>false}});
 assert.deepEqual(renderer.prepareUiWork([],work,()=>{throw Error('No texture lease is expected');}),
  [{positions:[0,0,960,0,0,544,960,544],uvs:[0,0,0,0,0,0,0,0],color:work[0].color,bucket:4108}]);
 portraits.advance(32);assert.equal(g.readDword(0x769db8),1);
 portraits.advance(32);assert.equal(g.readDword(0x769db8),2);
 for(let tick=0;tick<3;tick++)portraits.advance(32);
 assert.equal(portraits.colorFlash()[0].color[3],50/255);
 portraits.advance(32);assert.deepEqual(portraits.colorFlash(),[]);
 assert.deepEqual(portraits.execute(c),{yield:false});
 portraits.clear();assert.deepEqual(portraits.colorFlash(),[]);
 assert.equal(owner.textures.size,0);
});
test('Steam 7012 aligns the authored portrait LLFS in ordinary and event UI passes',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [lin,params,table]=await Promise.all(['data/_scr/ha/e00_020_000.lin','data/_dat/params64.bnd','data/_dat/bustupanm64.bnd'].map(path=>reader.bytes(path)));
  for(const [eventMode,file] of [[false,decodeLin(lin)],[true,readPreparedLin(prepareLinArtifact(lin))]] as const){
   const {memory,world,platform787024,platform786FC8}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   // Enable the existing BUSTUPANM64 lookup for this focused sample.
   const globals={world,platform787024,platform786FC8,scriptFlags:0,textSpeed:1,textDelay:0,resourceLoaded:1,scanLimit:8};
   const loaded:string[]=[];
   let beforeFlash:(()=>Promise<void>)|undefined;
   const pauseFlash=()=>{
    let entered!:()=>void,open!:()=>void,fail!:(error:Error)=>void;
    const started=new Promise<void>(resolve=>entered=resolve);
    const gate=new Promise<void>((resolve,reject)=>{open=resolve;fail=reject;});
    beforeFlash=()=>{entered();return gate;};
    return {started,open,fail};
   };
   let serial=0;
   const {owner,freed}=backend({resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:async path=>{
    loaded.push(path);
    await beforeFlash?.();
    return reader.bytes(path);
   },
    texture:async bytes=>{const {width,height}=decodeNativeUiTexture(bytes);return {width,height,resource:++serial};}});
   const portraits=new NativePortraits(owner,g,globals,params,async()=>table,async path=>{
    const {width,height}=decodeBtx(await reader.bytes(path),path);return {width,height,resource:++serial};
   });
   try{
    const portrait=decodeLinInstructionAt(file,246);assert.equal(portrait.opcode,0x7012);
    const slot=0x769b04+84*portrait.operands[0];
    const flashGate=pauseFlash();
    portraits.execute(portrait);
    await flashGate.started;
    assert.equal(portraits.pending,true);
    portraits.advance(32);
    assert.ok(g.readDword(slot+12,true)>0);
    assert.equal(g.readDword(slot+76),0);
    flashGate.open();
    await portraits.settled();
    assert.equal(loaded.length,1);assert.match(loaded[0],/fla_ef_001\.pak$/i);
    for(let tick=0;tick<19;tick++)portraits.advance(32);
    const flash=owner.get(g.readDword(slot+76));
    g.byte(0x769dd4,1);g.dword(0x769dcc,22);g.dword(0x769dd0,-11);
    const packet=portraits.work()[0];assert.ok(packet?.texture);
    const [x,y]=packet.positions;assert.equal(y,-11);assert.notEqual(x,0);
    const submit=()=>eventMode?portraits.eventFlashWork():owner.advanceDisplayPass(0);
    let work=submit();
    for(let frame=1;frame<60&&!work.length;frame++)work=submit();
    assert.ok(work.length>0);assert.ok(work.every(quad=>quad.bucket===4102));
    assert.equal(flash.v.getFloat32(60,true),x);assert.equal(flash.v.getFloat32(64,true),y);
    flash.v.setFloat32(60,0,true);flash.v.setFloat32(64,0,true);
    const original:Parameters<typeof flash.appendQuadWork>[0]=[];
    flash.appendQuadWork(original,owner.textures);
    assert.equal(work.length,original.length);
    for(const [index,quad] of original.entries()){
     assert.equal(work[index].texture,quad.texture);
     assert.deepEqual(work[index].positions,quad.positions.map((value,i):number=>value+(i%2?y:x)));
    }
    g.dword(0x769dd0,2050);
    assert.equal(portraits.work()[0].positions[1],-2046);
    assert.equal(flash.v.getFloat32(64,true),-2046);

    portraits.clear();
    const closeGate=pauseFlash();
    const staticEntry=portrait.operands.slice();staticEntry[4]=0;
    portraits.execute({...portrait,operands:staticEntry});
    await closeGate.started;
    portraits.advance(32);
    assert.equal(portraits.pending,true);
    assert.ok(portraits.work()[0]?.texture);
    portraits.clear();
    assert.equal(owner.textures.size,0);
    closeGate.open();
    await portraits.settled();
    assert.equal(owner.records.filter(Boolean).length,0);
    assert.equal(owner.textures.size,0);

    const failGate=pauseFlash();
    portraits.execute(portrait);
    await failGate.started;
    portraits.advance(32);
    assert.equal(owner.textures.size,1);
    failGate.fail(Error('Injected portrait LLFS read failure'));
    await portraits.settled();
    assert.equal(owner.textures.size,0);
    assert.throws(()=>portraits.advance(32),/Native A73F0 portrait preparation failed/);
   }finally{portraits.clear();owner.dispose();}
   assert.equal(freed.length,serial);assert.equal(new Set(freed).size,serial);
  }
 }finally{await reader.close();}
});
test('exhausted UI bank blocks character fallback instead of overlapping its owner',async()=>{const {owner}=backend({worldFlags:()=>0x2000,occupied:()=>true});await assert.rejects(owner.load('a',27),/shared character texture fallback/);assert.equal(owner.records.filter(Boolean).length,0);assert.equal(owner.textures.size,0);});
test('unsupported animated wrapper does not publish a fake UI resource',async()=>{const source=Buffer.alloc(4);source.writeInt32LE(-1872744208);const {owner}=backend({load:async()=>source});await assert.rejects(owner.load('a',27),/animated UI wrapper/);assert.equal(owner.records.filter(Boolean).length,0);});
test('UI owns copied LLFS storage and preserves cached scalar overrides without owning extra images',()=>{const source=llfs(),r=new NativeUiResource(1,source,100,1);r.phase='ready';source.fill(0);r.texture('p_tx',0x656d);r.uv('p_tx',123,456);r.visibleName('p_tx',false);assert.equal(r.names.get('p_tx')!.v.getInt16(16,true),0x656d);assert.equal(r.names.get('p_tx')!.v.getUint16(30,true),456);assert.equal(r.names.get('p_tx')!.bytes[22],0);assert.equal(r.source[0],76);assert.equal(r.textures.length,0);});
test('09A280 and09A2E0 preserve distinct skill bits and signed16 intermediate overflow',()=>{const {game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)),params=Buffer.alloc(900),skills=Buffer.alloc(648);params.writeBigUInt64LE(64n,24);params.writeInt16LE(6,80);params.writeInt16LE(4,844);assert.equal(nativeMaximumHealth(params,game),6);assert.equal(nativeMaximumBattery(params,game),4);const sv=new DataView(game.bytes.buffer,game.bytes.byteOffset,game.bytes.length);sv.setUint32(0x94,65,true);assert.throws(()=>nativeMaximumHealth(params,game),/skill table/);assert.throws(()=>nativeMaximumBattery(params,game),/skill table/);skills.writeInt32LE(32765,4);skills.writeInt32LE(32765,484);assert.equal(nativeMaximumHealth(params,game,skills),(-32765)>>>0);assert.equal(nativeMaximumBattery(params,game,skills),(-32767)>>>0);});
test('084DE0 caches first tag ID/stride, including its native mixed-tag behavior',()=>{const source=Buffer.alloc(32),rects=Buffer.alloc(296);rects[1]=rects[149]=3;source.writeUInt32LE(20);source.writeUInt16LE(9,4);source.writeUInt16LE(2,6);for(const p of [9,19]){source.writeUInt16LE(26,p);source.writeUInt16LE(6,p+2);source[p+4]=2;source[p+7]=3;source.writeUInt16LE(3,p+8);}assert.equal(nativeUiChildShapeCount(source,0,1,rects),4);source.writeUInt16LE(28,9);assert.equal(nativeUiChildShapeCount(source,0,1,rects),0);});
function flashTable(){const b=Buffer.alloc(72+154*24+16);b.writeUInt32LE(3);b.writeBigUInt64LE(72n,24);b.writeBigUInt64LE(72n,40);b.writeUInt32LE(154,48);b.writeBigUInt64LE(BigInt(b.length),56);const end=72+154*24;b.write('p_ui',end);for(const n of [0,153])b.writeBigUInt64LE(BigInt(end),72+n*24);return b;}
test('079A90 applies exactly153 table rows, keeps source views, and borrows the existing resource',async()=>{const {owner}=backend(),id=await owner.load('a',27),source=flashTable(),table=new NativeFlashTable(source);assert.equal(table.source,source);assert.equal(bindNativeMainHudTextures(table,owner,[id]),1);assert.equal(owner.get(id).names.get('p_ui')!.v.getInt16(16,true),12);assert.equal(owner.records.filter(Boolean).length,1);assert.equal(bindNativeMainHudTextures(table,owner,[-1]),0);source.writeInt16LE(1,80);assert.throws(()=>bindNativeMainHudTextures(table,owner,[id]),/array unavailable/);owner.dispose();});
test('flash table rejects truncated records and invalid source-relative names',()=>{const source=flashTable();source.writeBigUInt64LE(0x100000000n,72);assert.throws(()=>new NativeFlashTable(source).binding(0),/pointer outside source/);source.writeBigUInt64LE(0n,72);source.writeUInt32LE(1000,48);assert.throws(()=>new NativeFlashTable(source),/outside source/);});
test('127ED0 preserves FF/Ff and FS/Fs channel order including alpha',()=>{for(const variant of ['FF','Ff','FS','Fs']){const indexed=variant==='FS'||variant==='Fs',b=Buffer.alloc(indexed?1037:16);b.write('SHTX'+variant);b.writeUInt16LE(1,6);b.writeUInt16LE(1,8);b.set([10,20,30,40],12);assert.deepEqual([...decodeNativeUiTexture(b).rgba],variant===variant.toUpperCase()?[30,20,10,40]:[10,20,30,40]);}});
test('127ED0 dimension exponents and PAK alignment are checked without resizing images',()=>{const b=Buffer.alloc(32);b.write('SHTXFF');b.writeUInt16LE(2,6);b.writeUInt16LE(2,8);b[10]=b[11]=1;assert.equal(decodeNativeUiTexture(b).rgba.length,16);b[31]=1;assert.throws(()=>decodeNativeUiTexture(b),/size/);b[31]=0;b[10]=2;assert.throws(()=>decodeNativeUiTexture(b),/size/);});
test('native UI compilation accepts an empty LLFS and rejects an absent seek target',()=>{const b=Buffer.alloc(16);b.writeUInt32LE(0x53464c4c);b.writeUInt32LE(3,4);const r=new NativeUiResource(1,b,16);r.phase='ready';assert.equal(r.textureBindings.length,0);assert.equal(r.v.getInt16(40,true),-1);assert.throws(()=>r.seekLabel('missing'),/label missing/);});
test('HUD cancellation releases its earlier and late resources while preserving unrelated UI ownership',async()=>{let calls=0,ready!:()=>void,started!:()=>void;const entered=new Promise<void>(r=>started=r),gate=new Promise<void>(r=>ready=r),{owner,freed}=backend({allocationPolicy:()=>({heapTag:29,forcePool:false}),load:async()=>{if(++calls===4){started();await gate;}return pak();}}),unrelated=await owner.load('unrelated',27),{game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)),hud=new NativeHealthHud(owner,game),pending=hud.prepareHealthPrefix();assert.equal(hud.prepareHealthPrefix(),pending);await entered;hud.dispose();ready();await assert.rejects(pending,/HUD preparation cancelled/);assert.equal(hud.prepared,false);assert.equal(owner.records.filter(Boolean).length,1);assert.equal(owner.get(unrelated).textures[0].references,1);assert.equal(owner.textures.size,1);assert.equal(freed.length,3);owner.dispose();assert.equal(freed.length,4);assert.equal(new Set(freed).size,4);});
test('HUD initialization failure cleans only its borrowed handles and retains an existing UI owner',async()=>{const {owner,freed}=backend({allocationPolicy:()=>({heapTag:32,forcePool:false})}),unrelated=await owner.load('unrelated',27),{game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)),hud=new NativeHealthHud(owner,game);await assert.rejects(hud.prepareHealthPrefix(),/adjacent texture-table memory unavailable/);assert.equal(hud.bytes[72],0);assert.equal(owner.records.filter(Boolean).length,1);assert.equal(owner.get(unrelated).textures[0].references,1);assert.equal(freed.length,5);hud.dispose();owner.dispose();assert.equal(freed.length,6);});

test('B6C20 resolves localized BCT and shared gameplay CG independently of Flash kinds',()=>{assert.equal(nativeUiResourcePath('a.bct',18,3),'data/_ui/ha/a.bct');assert.equal(nativeUiResourcePath('a.btx',22,3),'data/_cg/a.btx');});
test('named textures share the PAK bank, deduplicate references and retain native address mode',async()=>{const {owner,freed}=backend(),pakId=await owner.load('a',27),[a,b]=await Promise.all([owner.loadTexture('pointer',27),owner.loadTexture('pointer',27)]);assert.equal(a,13);assert.equal(b,a);assert.equal(owner.textures.get(a)!.references,2);assert.equal(owner.textures.get(a)!.addressU,1);assert.throws(()=>owner.releaseTexture(12),/foreign/);owner.releaseTexture(a);assert.equal(freed.length,0);owner.release(pakId);assert.deepEqual(freed,[1]);owner.releaseTexture(a);assert.deepEqual(freed,[1,2]);assert.equal(owner.textures.size,0);owner.dispose();assert.deepEqual(freed,[1,2]);});
test('late named decode closes once and cannot publish after shared owner shutdown',async()=>{let ready!:(v:{width:number;height:number;resource:number})=>void,started!:()=>void;const entered=new Promise<void>(r=>started=r),gate=new Promise<{width:number;height:number;resource:number}>(r=>ready=r),{owner,freed}=backend({texture:()=>{started();return gate;}}),pending=owner.loadTexture('a',27);await entered;owner.dispose();ready({width:1,height:1,resource:99});await assert.rejects(pending,/cancelled/);assert.deepEqual(freed,[99]);assert.equal(owner.textures.size,0);await assert.rejects(owner.loadTexture('b',27),/disposed/);});
test('named decode failure leaves queue and bank usable without fabricated texture IDs',async()=>{let calls=0;const {owner,freed}=backend({texture:async()=>{if(++calls===1)throw Error('bad named texture');return {width:1,height:1,resource:calls};}});await assert.rejects(owner.loadTexture('a',27),/bad named/);assert.equal(owner.textures.size,0);assert.equal(await owner.loadTexture('b',27),12);owner.dispose();assert.deepEqual(freed,[2]);});

test('125F30 lifetime contract permits managed handles and requires an actual external GPU completion owner',()=>{const unknown=backend();assert.throws(()=>unknown.owner.synchronizeTextureDestruction(),/completion owner/);const managed=backend({textureLifetime:'managed'});managed.owner.synchronizeTextureDestruction();let completed=0;const gpu=backend({textureLifetime:'external-gpu',synchronizeTextureUse:()=>{completed++;}});gpu.owner.synchronizeTextureDestruction();assert.equal(completed,1);assert.throws(()=>backend({textureLifetime:'external-gpu'}).owner.synchronizeTextureDestruction(),/completion owner/);});
test('0783A0 consumes shared texture references, keeps second-table words and respects B5820 protected type',async()=>{const {owner,freed}=backend(),a=await owner.load('a',27),b=await owner.load('b',27),ta=owner.get(a).textures[0],tb=owner.get(b).textures[0];ta.references++;tb.nativeType=255;new DataView(owner.textureWork.buffer).setInt16(8,ta.slot,true);new DataView(owner.textWork.buffer).setInt16(2,tb.slot,true);owner.clearTextureWork();assert.equal(ta.references,1);assert.equal(tb.references,1);assert.equal(new DataView(owner.textureWork.buffer).getInt16(8,true),-1);assert.equal(new DataView(owner.textWork.buffer).getInt16(2,true),tb.slot);owner.release(a);owner.release(b);assert.deepEqual(freed,[1]);assert.equal(owner.textures.size,1);owner.dispose();assert.deepEqual(freed,[1,2]);});
test('07F540 retains ordinary protected globals, movie/overlay and removes only the temporary global slot',async()=>{const {owner,freed}=backend(),ids:number[]=[];for(let i=0;i<8;i++)ids.push(await owner.load('r'+i,27));owner.protectedHandles.set(ids.slice(0,5));owner.movieHandle=ids[5];owner.overlayHandle=ids[6];owner.sweepForModeExit();assert.equal(owner.protectedHandles[1],-1);assert.deepEqual(freed,[2,8]);assert.deepEqual(owner.records.flatMap((r,i)=>r?[i]:[]),[ids[0],...ids.slice(2,7)]);assert.ok(owner.workHandles.every(n=>n===-1));owner.dispose();assert.equal(new Set(freed).size,8);});
test('failed global UI preload releases staged records and can retry without protecting stale handles',async()=>{
 let attempt=0;
 const {owner,freed}=backend({load:async()=>{if(++attempt===2)throw Error('missing resource');return pak();}});
 const pending=owner.prepareGlobals();
 assert.equal(pending,owner.prepareGlobals());
 await assert.rejects(pending,/missing resource/);
 assert.equal(owner.records.filter(Boolean).length,0);
 assert.ok(owner.protectedHandles.every(id=>id<=0));
 assert.deepEqual(freed,[1]);
 await owner.prepareGlobals();
 assert.equal(owner.records.filter(Boolean).length,4);
 owner.sweepForModeExit();
 assert.equal(owner.records.filter(Boolean).length,4);
 owner.dispose();
 assert.deepEqual(freed,[1,2,3,4,5]);
});

test('701C owns two picture leases, fades in stack order, and releases a cancelled texture',async()=>{
 const {owner,freed}=backend();
 const [keyboard,base]=nativeLinPicturePaths(22,3,2);
 assert.equal(keyboard,'data/_cg/ha/pic_022_ky.btx');assert.equal(base,'data/_cg/ha/pic_022.btx');
 let resume!:()=>void,enter!:()=>void,handle=0;
 const gate=new Promise<void>(r=>resume=r),entered=new Promise<void>(r=>enter=r),loaded:string[]=[];
 const pics=new NativeLinPictures(owner,3,()=>2,async()=>false,async path=>{
  loaded.push(path);
  const resource=++handle;
  if(resource===3){enter();await gate;}
  return {width:1024,height:1024,resource};
 });
 const command=(slot:number,id:number,mode:number)=>({opcode:0x701c,offset:24,nextOffset:30,operands:Uint8Array.of(slot,0,id,mode)});
 const tick=()=>pics.advance(32);
 pics.execute(command(0,22,1));tick();
 assert.deepEqual(pics.execute(command(0,22,0)),{yield:true,nextOffset:24});
 await pics.settled();assert.equal(pics.work().length,0);tick();
 assert.deepEqual(pics.execute(command(0,22,0)),{yield:false});assert.deepEqual(loaded,[base]);
 pics.execute(command(0,22,2));assert.equal(pics.work()[0].color[3],1);
 pics.execute(command(1,21,3));tick();await pics.settled();tick();tick();
 assert.deepEqual(pics.work().map(w=>[w.order,w.color[3]]),[[1,1],[0,50/255]]);
 pics.execute(command(0,22,4));tick();assert.equal(pics.work()[0].color[3],204/255);
 for(let n=0;n<64;n++)tick();
 assert.deepEqual(freed,[1]);assert.equal(pics.work().length,1);
 pics.execute(command(0,23,1));tick();await entered;pics.clear();resume();await pics.settled();
 assert.deepEqual(freed,[1,2,3]);assert.equal(owner.textures.size,0);assert.equal(pics.work().length,0);
 owner.dispose();
});

test('Steam 7030/37 colors a real picture and portrait on upload and keeps resident leases unchanged',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const paths=['data/_scr/ha/e00_020_001.lin','data/_dat/params64.bnd','data/_cg/ha/pic_200.btx','data/_cg/bustup_08_01.btx'];
  const [script,params,picture,portrait]=await Promise.all(paths.map(path=>reader.bytes(path)));
  const rgba=decodeNativeUiTexture(picture),tinted=decodeNativeUiTexture(picture,true);
  const pixel=4*119415;
  assert.deepEqual([...rgba.rgba.subarray(pixel,pixel+4)],[133,96,38,255]);
  assert.deepEqual([...tinted.rgba.subarray(pixel,pixel+4)],[133,99,61,255]);
  const bgra=Buffer.from(picture);bgra[5]=0x53;
  for(let i=12;i<1036;i+=4)[bgra[i],bgra[i+2]]=[bgra[i+2],bgra[i]];
  assert.deepEqual([...decodeNativeUiTexture(bgra,true).rgba.subarray(pixel,pixel+4)],[109,99,85,255]);
  for(const lin of [decodeLin(script),readPreparedLin(prepareLinArtifact(script))]){
   const commands=new Map(decodeLinInstructions(lin).map(c=>[c.offset,c]));
   const {memory,world,platform787024,platform786FC8}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const globals={world,platform787024,platform786FC8,scriptFlags:0x1000,textSpeed:1,textDelay:0,resourceLoaded:0,scanLimit:8};
   const g=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const {owner,freed}=backend(),requests:[string,boolean][]=[];
   const prepare=async(path:string,sepia=false)=>{
    requests.push([path,sepia]);
    assert.ok(path===paths[2]||path===paths[3]);
    const {width,height}=decodeNativeUiTexture(path===paths[2]?picture:portrait,sepia);
    return {width,height,resource:requests.length};
   };
   const portraits=new NativePortraits(owner,g,globals,params,async()=>assert.fail('Unexpected animation load'),prepare);
   const pictures=new NativeLinPictures(owner,3,()=>0,async()=>true,prepare,globals);
   const tick=()=>pictures.advance(32);
   try{
    assert.deepEqual(portraits.execute(commands.get(529)!),{yield:false});assert.equal(globals.scriptFlags,0x1004);
    pictures.execute(commands.get(539)!);tick();await pictures.settled();tick();
    pictures.execute(commands.get(561)!);
    assert.equal(pictures.work()[0].texture.resource,1);
    portraits.execute(commands.get(585)!);await portraits.settled();portraits.advance(32);
    assert.equal(portraits.work()[0].texture.resource,2);
    assert.deepEqual(portraits.execute(commands.get(666)!),{yield:false});
    assert.equal(globals.scriptFlags&0x1004,0x1000);
    assert.equal(pictures.work()[0].texture.resource,1);
    assert.equal(portraits.work()[0].texture.resource,2);
    pictures.execute(commands.get(539)!);tick();await pictures.settled();tick();
    pictures.execute(commands.get(561)!);
    assert.equal(pictures.work()[0].texture.resource,3);
    assert.deepEqual(requests,[[paths[2],true],[paths[3],true],[paths[2],false]]);
    assert.deepEqual(freed,[1]);
   }finally{pictures.clear();portraits.clear();owner.dispose();}
   assert.equal(owner.textures.size,0);assert.deepEqual([...freed].sort(),[1,2,3]);
  }
 }finally{await reader.close();}
});
