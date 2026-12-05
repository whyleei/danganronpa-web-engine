import test from 'node:test';import assert from 'node:assert/strict';import {pak} from '../fixtures/native-ui.ts';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeNativeUiTexture} from '../../src/runtime/dialogue-window.ts';
import {NativeUiResources,nativeUiResourcePath} from '../../src/runtime/native-ui-resource.ts';import {NativeGameUi,nativeUiDeviceMode,initializeNativeUiStaticState} from '../../src/runtime/native-ui-boot.ts';import {NativeFlashTable} from '../../src/runtime/native-flash-table.ts';import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES} from '../../src/runtime/native-player-state.ts';
function setup(load:(p:string)=>Promise<Uint8Array>){const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)),g=new NativePlayerStartupGlobals(b.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),freed:number[]=[];let serial=0;const ui=new NativeUiResources({worldFlags:()=>0,allocationPolicy:()=>({heapTag:29,forcePool:false}),resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load,texture:async()=>({width:1,height:1,resource:++serial}),releaseTexture:r=>freed.push(r),occupied:()=>false}),table=new Uint8Array(72),v=new DataView(table.buffer);v.setUint32(0,3,true);for(const o of [24,40,56])v.setBigUint64(o,72n,true);return {ui,freed,g,boot:new NativeGameUi(ui,b.game,g,new NativeFlashTable(table),()=>nativeUiDeviceMode(0))};}
test('116F90 device modes preserve the native zero/default branch',()=>{assert.deepEqual(Array.from({length:11},(_,i)=>nativeUiDeviceMode(i)),[2,1,1,0,2,0,1,0,0,1,2]);});
test('static enable is distinct from prepared roots and full079A90 readiness',()=>{const {g,boot}=setup(async()=>pak());assert.equal(g.readByte(0x2fcf68),0);initializeNativeUiStaticState(g);assert.equal(g.readByte(0x2fcf68),1);assert.equal(boot.health.prepared,false);assert.equal(boot.ready,false);assert.throws(()=>boot.initializeKotodama(0),/not ready/);boot.dispose();});
test('failure after common health/Jeno load rolls back only the boot handles',async()=>{const paths:string[]=[],x=setup(async p=>{paths.push(p);if(p.endsWith('.bct'))throw Error('BCT IO failure');return pak();}),unrelated=await x.ui.load('unrelated',27);const pending=x.boot.prepare();assert.equal(x.boot.prepare(),pending);await assert.rejects(pending,/BCT IO/);assert.deepEqual(x.boot.trace,['079AC2-CFA80-CFED0','CDBE0']);assert.equal(paths.at(-1),'data/_ui/ha/act_jeno_01fever.bct');assert.equal(x.boot.ready,false);assert.equal(x.boot.health.prepared,false);assert.equal(x.ui.records.filter(Boolean).length,1);assert.equal(x.ui.get(unrelated).textures[0].references,1);assert.equal(x.freed.length,8);x.ui.dispose();assert.equal(new Set(x.freed).size,9);});
test('cancellation while BCT is pending cannot resume into later root registration',async()=>{let finish!:(b:Uint8Array)=>void,started!:()=>void;const gate=new Promise<Uint8Array>(r=>finish=r),entered=new Promise<void>(r=>started=r),x=setup(async p=>{if(p.endsWith('.bct')){started();return gate;}return pak();}),pending=x.boot.prepare();await entered;assert.equal(x.boot.health.prepared,true);assert.equal(x.boot.ready,false);x.boot.dispose();finish(new Uint8Array(16*32));await assert.rejects(pending,/cancelled/);assert.equal(x.boot.jenoUv,null);assert.equal(x.ui.records.some(Boolean),false);assert.equal(x.ui.textures.size,0);assert.equal(x.boot.trace.includes('D1B90'),false);assert.equal(new Set(x.freed).size,8);x.ui.dispose();});

test('Steam weapon HUD changes selection data in place and releases the rapid fire label',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),state=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const g=new NativePlayerStartupGlobals(state.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 const ui=new NativeUiResources({textureLifetime:'managed',worldFlags:()=>0,allocationPolicy:()=>({heapTag:29,forcePool:false}),
  resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
  texture:async bytes=>{const texture=decodeNativeUiTexture(bytes);return {...texture,resource:texture};},
  releaseTexture:()=>{},occupied:()=>false});
 try{
  const flash=new NativeFlashTable(await reader.bytes('data/_dat/FlashTexUV64.bnd'));
  const hud=new NativeGameUi(ui,state.game,g,flash,()=>nativeUiDeviceMode(0));
  initializeNativeUiStaticState(g);state.game.nativeBoot.playerModelId=1;g.byte(0x7b931d,3);
  await hud.prepare();
  state.game.stock.fill(-1);state.game.stock[0]=-2;state.game.stock[1]=17;
  hud.initializeKotodama(0);
  const root=ui.get(hud.handles[0]),number=ui.get(hud.handles[4]);
  const label=()=>new TextDecoder().decode(root.bytes.subarray(144,208)).split('\0')[0];
  assert.equal(label(),'fl_in');
  hud.updateCounter(17,1);
  assert.equal(g.readWord(0x786658),1);assert.equal(g.readWord(0x786654,true),-10);
  assert.equal(label(),'fl_in');
  assert.equal(root.names.get('p_ktdm_fullname_5_000')!.v.getUint8(22),1);
  assert.equal(root.names.get('p_ktdm_kanji_0_001')!.v.getUint8(22),1);
  assert.equal(number.names.get('p_num_fuchi_1_000')!.v.getUint8(22),1);
  hud.showShot(1);assert.equal(label(),'fl_shoot_1');
  hud.endRapidShot();assert.equal(label(),'fl_shoot_1_loop_end');
  const prompt=ui.get(hud.handles[2]),coordinates=()=>{
   const v=prompt.names.get('p_act_cmnd_tx_000')!.v;
   return [v.getUint16(28,true),v.getUint16(30,true)];
  };
  g.word(0x7ec250,1);
  for(const [map,variant,y] of [[34,7,32],[40,7,64],[25,7,96],[114,7,32],[25,8,96]] as const){
   g.word(0x7ec260,map);hud.showInteractionPrompt(1);hud.showInteractionPrompt(variant);
   assert.equal(g.readDword(0x301988),variant);assert.deepEqual(coordinates(),[84,y]);
  }
  const initialTextures=ui.textures.size,mono=new DataView(hud.monokuma.buffer);
  const timer=ui.get(mono.getInt32(28,true)),portrait=ui.get(mono.getInt32(32,true));
  const portraitSlot=()=>portrait.names.get('p_act_mnkm_name_en00')!.v.getInt16(16,true);
  const original=portraitSlot();
  await hud.startControlledEnemy(24);
  assert.equal(hud.monokuma[85],1);
  assert.equal(root.bytes[3],0);
  assert.equal(ui.textures.get(portraitSlot())?.name,'data/_cg/ha/act_mnkm_en01_metal_uv.btx');
  hud.updateControlledEnemy(28800,30,32);
  assert.equal(timer.v.getUint32(128,true),101);
  hud.stopControlledEnemy();
  assert.equal(portraitSlot(),original);
  assert.equal(ui.textures.size,initialTextures);
  const cancelled=hud.startControlledEnemy(0);
  hud.stopControlledEnemy();await cancelled;
  assert.equal(hud.monokuma[85],0);
  assert.equal(ui.textures.size,initialTextures);
  hud.dispose();assert.equal(ui.textures.size,0);
 }finally{ui.dispose();await reader.close();}
});
