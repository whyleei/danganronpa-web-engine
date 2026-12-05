import {existsSync} from 'node:fs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {NativeWorldCamera} from '../../src/runtime/native-world-camera.ts';
import {NativeEventFile,NativeSceneTables} from '../../src/runtime/scene-data.ts';
import {NativeCharacterResources} from '../../src/runtime/native-character-preload.ts';
import {NativeActorPool} from '../../src/runtime/native-actor-pool.ts';
import {NativeActorPlacement} from '../../src/runtime/native-actor-placement.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES} from '../../src/runtime/native-player-state.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {advanceFade,readFadePalette} from '../../src/runtime/fade.ts';
import {NativeUiResources,nativeUiResourcePath} from '../../src/runtime/native-ui-resource.ts';
import {NativeGameUi,initializeNativeUiStaticState} from '../../src/runtime/native-ui-boot.ts';
import {NativeFlashTable} from '../../src/runtime/native-flash-table.ts';
import {decodeNativeUiTexture} from '../../src/runtime/dialogue-window.ts';

test('actual EVENT209 opens the world camera, pans, releases its UI and restores the camera',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 const state=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const g=new NativePlayerStartupGlobals(state.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 const ui=new NativeUiResources({worldFlags:()=>state.world.flags,allocationPolicy:()=>({heapTag:29,forcePool:false}),
  resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
  texture:async source=>{const texture=decodeNativeUiTexture(source);return {...texture,resource:texture};},
  releaseTexture:()=>{},occupied:()=>false});
 try{
  const [maps,events,chars,models,effects,params,flash]=await Promise.all(
   ['maps64','event64','character64','pchr64','ptcl64','params64','FlashTexUV64'].map(name=>reader.bytes('data/_dat/'+name+'.bnd')));
  const tables=new NativeSceneTables(maps,events,chars,models);
  const collision=new NativeMapCollision(await reader.bytes('data/_map/mp02_un03_03.bnm'),1000);
  const source=await reader.bytes('data/_evt/'+tables.event(209).file);
  const row=new NativeEventFile(source).placements().find(p=>p.type==='wcm'&&p.name)!;
  const modelId=tables.modelIdByName(row.name)!;
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},
   path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path)),async path=>reader.index.assets.some(asset=>asset.path===path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>state.world.flags,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
  await resources.ensureEventModel(modelId);await resources.ensureEventModel(259);
  const placement=new NativeActorPlacement(()=>collision,()=>0,()=>0);
  initializeNativeUiStaticState(g);state.game.nativeBoot.playerModelId=1;g.byte(0x7b931d,3);
  const hud=new NativeGameUi(ui,state.game,g,new NativeFlashTable(flash),()=>2);
  await hud.prepare();
  const baseTextures=ui.textures.size,baseUi=ui.records.filter(Boolean).length,cues:number[]=[];
  const camera=new NativeWorldCamera({pool,placement,ui,globals:g,game:state.game,fade:state.fade,palette:readFadePalette(params),
   device:()=>2,promptFinished:()=>hud.actionAnimationFinished(),hidePrompt:()=>hud.showInteractionPrompt(-1),
   hud:visible=>hud.showWorldCameraHud(visible),playCue:id=>cues.push(id)});
  pool.bindWorldCamera(camera);
  const actor=placement.createWcm(pool,row,modelId,()=>true)!;
  const tick={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  let peakUi=0;
  const frameTextures=new Set<number>();
  const step=()=>{
   actor.update!(actor,tick);advanceFade(state.fade,32);
   const submitted=ui.advanceDisplayPass(0).concat(ui.advanceDisplayPass(1));
   peakUi=Math.max(peakUi,submitted.filter(quad=>quad.texture&&frameTextures.has(quad.texture.slot)).length);
  };
  step();g.float(0x802cc4,10);g.float(0x802cd4,25);g.float(0x802cbc,1.5);
  pool.requestWorldCamera(actor);step();
  assert.ok(state.world.flags&0x10000000);
  await camera.settled();
  const records=ui.records.filter(r=>r&&r.textureBindings.length/10===21);
  assert.equal(ui.records.filter(Boolean).length,baseUi+3);
  assert.equal(ui.textures.size,baseTextures+44);
  assert.equal(records.length,1);
  const frame=records[0]!;
  for(const texture of frame.textures)frameTextures.add(texture.slot);
  assert.equal(frame.bytes[3],0);
  assert.equal(actor.stageFlags&2,0);
  step();step();
  assert.ok(state.world.flags&0x400000);
  for(let i=0;i<220&&!(actor.stageFlags&2);i++)step();
  assert.equal(actor.stageFlags&2,2);
  assert.equal(g.readFloat(0x802cc4),actor.workView.getFloat32(0,true));
  assert.equal(g.readFloat(0x802cd4),actor.workView.getFloat32(16,true));
  assert.equal(g.readByte(0x767a2c),1);assert.equal(hud.health.bytes[79],0);
  const x=g.readFloat(0x802cc4);
  g.float(0x803520,128);g.float(0x80351c,Math.PI);g.float(0x802ca4,1);
  // Pan to the authored left edge. Continued input must preserve both bounds.
  for(let i=0;i<90;i++)step();
  assert.ok(g.readFloat(0x802cc4)<x);
  const edge=Math.min(actor.workView.getFloat32(32,true),actor.workView.getFloat32(44,true));
  assert.ok(g.readFloat(0x802cc4)>=edge&&g.readFloat(0x802cd0)>=edge);
  assert.ok(peakUi>0);assert.equal(pool.lifecycle.size,3);
  g.float(0x803520,0);g.word(0x80352e,0x40);
  for(let i=0;i<240&&actor.stageFlags&2;i++)step();
  g.word(0x80352e,0);
  assert.equal(actor.stageFlags&2,0);assert.equal(pool.lifecycle.size,1);
  assert.equal(g.readFloat(0x802cc4),10);assert.equal(g.readFloat(0x802cd4),25);assert.equal(g.readFloat(0x802cbc),1.5);
  for(let i=0;i<8;i++)step();
  assert.deepEqual(cues,[4]);assert.equal(g.readByte(0x767a2c),0);assert.equal(hud.health.bytes[79],1);
  assert.equal(state.world.flags&0x10000000,0);assert.equal(ui.textures.size,baseTextures);
  assert.equal(ui.records.filter(Boolean).length,baseUi);

  pool.requestWorldCamera(actor);step();await camera.settled();
  for(let i=0;i<220&&!(actor.stageFlags&2);i++)step();
  assert.equal(actor.stageFlags&2,2);
  camera.requestEnd();
  for(let i=0;i<90&&actor.stageFlags&2;i++)step();
  assert.equal(actor.stageFlags&2,0);
  for(let i=0;i<8;i++)step();
  assert.deepEqual(cues,[4]); // A forced close does not play the user cancel cue.
  assert.equal(ui.textures.size,baseTextures);

  pool.requestWorldCamera(actor);step();
  const loading=camera.settled();
  pool.lifecycle.release(actor);await loading;
  assert.equal(state.world.flags&0x10000000,0);
  assert.equal(ui.records.filter(Boolean).length,baseUi);
  assert.equal(ui.textures.size,baseTextures);
  hud.dispose();resources.dispose();
 }finally{ui.dispose();await reader.close();}
});
