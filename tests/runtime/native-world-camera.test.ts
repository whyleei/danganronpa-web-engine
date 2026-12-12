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
import {refreshNativeActorBounds} from '../../src/runtime/native-actor-bounds.ts';
import {NativeBodyFloorProbe} from '../../src/runtime/native-body-floor.ts';
import {NativeBodySolver,nativePhysicsBootConfiguration} from '../../src/runtime/native-body-solver.ts';
import {NativeBpeRuntime} from '../../src/runtime/native-bpe-runtime.ts';
import {NativeKotodamaReset} from '../../src/runtime/native-game-state.ts';
import {NativeModelPose} from '../../src/runtime/native-model-pose.ts';
import {NativeModelMotion} from '../../src/runtime/native-model-motion.ts';
import {NativePlayerShots} from '../../src/runtime/native-player-shots.ts';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import type {WorldPoint} from '../../src/runtime/native-world-state.ts';
import {writeNativeScriptFlag} from '../../src/runtime/native-script-globals.ts';

test('actual EVENT209 opens the world camera, pans, releases its UI and restores the camera',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 const state=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const g=new NativePlayerStartupGlobals(state.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 const textureEvents:string[]=[];
 const ui=new NativeUiResources({textureLifetime:'external-gpu',synchronizeTextureUse:()=>textureEvents.push('sync'),
  worldFlags:()=>state.world.flags,allocationPolicy:()=>({heapTag:29,forcePool:false}),
  resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
  texture:async source=>{const texture=decodeNativeUiTexture(source);return {...texture,resource:texture};},
  releaseTexture:()=>textureEvents.push('release'),occupied:()=>false});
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
  let actor=placement.createWcm(pool,row,modelId,()=>true)!;
  const tick={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  let peakUi=0;
  const frameTextures=new Set<number>();
  const step=()=>{
   actor.update!(actor,tick);advanceFade(state.fade,32);
   const submitted=ui.advanceDisplayPass(0).concat(ui.advanceDisplayPass(1));
   peakUi=Math.max(peakUi,submitted.filter(quad=>quad.texture&&frameTextures.has(quad.texture.slot)).length);
   return submitted;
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
  const afterClose=step();
  assert.equal(frame.bytes[3],0);
  assert.equal(afterClose.some(quad=>quad.texture&&frameTextures.has(quad.texture.slot)),false);
  assert.equal(ui.textures.size,baseTextures+44);
  assert.equal(textureEvents.length,0);
  for(let i=0;i<8;i++)step();
  assert.deepEqual(cues,[4]);assert.equal(g.readByte(0x767a2c),0);assert.equal(hud.health.bytes[79],1);
  assert.equal(state.world.flags&0x10000000,0);assert.equal(ui.textures.size,baseTextures);
  assert.equal(ui.records.filter(Boolean).length,baseUi);
  assert.deepEqual(textureEvents,['sync',...Array(44).fill('release')]);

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

  // Start from the ordinary console, with the same flag read as A4930.
  actor=placement.createWcm(pool,row,modelId,()=>!!(state.game.flags[17]&0x20000))!;
  const model=actor.model!,channel=model.channels[0]!,motion=new NativeModelMotion();
  const stepConsole=()=>{g.dword(0x802c9c,32);step();motion.update(model,tick);};
  g.float(0x802cc4,10);g.float(0x802cd4,25);
  stepConsole();assert.equal(channel.clip,0);
  pool.requestWorldCamera(actor);stepConsole();await camera.settled();stepConsole();
  assert.equal(channel.clip,2);assert.equal(camera.capture,undefined);
  assert.ok(state.game.flags[17]&0x20000);
  for(let i=0;i<120&&!camera.capture;i++)stepConsole();
  const capture=camera.capture!;
  assert.ok(capture);assert.equal(capture.opacity,1);assert.equal(channel.clip,3);
  assert.equal(g.readFloat(0x802ccc),Math.fround(model.position[2]+2.75));
  assert.equal(g.readFloat(0x802cd8),Math.fround(model.position[2]+1.25));
  assert.equal(cues.at(-1),619);
  stepConsole();assert.equal(camera.capture,capture);assert.equal(capture.opacity,63/64);
  let startVisible=false;
  for(let i=0;i<400&&!(actor.stageFlags&2);i++){
   stepConsole();startVisible||=ui.records.some(r=>r?.v.getInt16(288,true)===4096&&!!r.bytes[3]);
  }
  assert.equal(actor.stageFlags&2,2);assert.ok(startVisible);assert.equal(camera.capture,undefined);
  assert.equal(channel.clip,1);assert.equal(g.readFloat(0x802cc4),actor.workView.getFloat32(0,true));
  assert.equal(hud.health.bytes[79],0);assert.ok(g.readDword(0x7b930c)&256);
  camera.requestEnd();
  for(let i=0;i<120&&(actor.stageFlags&2||state.world.flags&0x10000000||ui.textures.size>baseTextures);i++)stepConsole();
  assert.equal(actor.stageFlags&2,0);assert.equal(state.world.flags&0x10000000,0);
  assert.equal(g.readFloat(0x802cc4),10);assert.equal(g.readFloat(0x802cd4),25);
  assert.equal(hud.health.bytes[79],1);assert.equal(ui.textures.size,baseTextures);
  pool.lifecycle.release(actor);

  state.game.flags[17]&=~0x20000;
  actor=placement.createWcm(pool,row,modelId,()=>!!(state.game.flags[17]&0x20000))!;
  step();pool.requestWorldCamera(actor);step();await camera.settled();
  for(let i=0;i<120&&!camera.capture;i++){
   step();motion.update(actor.model!,tick);
  }
  assert.ok(camera.capture);
  pool.lifecycle.release(actor);
  assert.equal(camera.capture,undefined);
  assert.equal(g.readFloat(0x802cc4),10);assert.equal(g.readFloat(0x802cd4),25);
  assert.equal(ui.textures.size,baseTextures);
  hud.dispose();resources.dispose();
 }finally{ui.dispose();await reader.close();}
});

test('Steam weapons 0–6 contact an EVENT209 console and specialized targets',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,events,chars,models,effects,kotodama]=await Promise.all(
   ['maps64','event64','character64','pchr64','ptcl64','kotodama64'].map(name=>reader.bytes('data/_dat/'+name+'.bnd')));
  const tables=new NativeSceneTables(maps,events,chars,models);
  const map=new NativeMapCollision(await reader.bytes('data/_map/mp02_un03_03.bnm'),1000);
  const row=new NativeEventFile(await reader.bytes('data/_evt/'+tables.event(209).file)).placements().find(p=>p.type==='wcm')!;
  const modelId=tables.modelIdByName(row.name)!;
  const resources=new NativeCharacterResources(models,effects,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},
   path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path)),async path=>reader.index.assets.some(a=>a.path===path),()=>{});
  try{
   const state=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const g=new NativePlayerStartupGlobals(state.memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
   await Promise.all([resources.ensureEventModel(modelId),resources.model(4),resources.model(256)]);
   const placement=new NativeActorPlacement(()=>map,()=>0,()=>0),consoleActor=placement.createWcm(pool,row,modelId,()=>true)!;
   const weapon=pool.allocate(4,1)!,target=consoleActor.physics!,pos:WorldPoint=[...target.position];
   assert.equal(consoleActor.flags,0x1080);
   const data=new NativeKotodamaReset(kotodama);data.reset(state.game);
   const poses=new NativeModelPose(pool),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   const volumes={count:0,ends:new Float32Array(consoleActor.bytes.buffer,256,46*6),radii:new Float32Array(consoleActor.bytes.buffer,72,46)};
   const shapes=Array.from({length:target.view.getInt32(1584,true)},(_,i)=>({
    boneA:target.i16(112+4*i),boneB:target.i16(114+4*i),radius:target.f32(1400+4*i),
    localA:target.point(296+24*i),localB:target.point(308+24*i),
   }));
   const consoleModel=consoleActor.model!;
   refreshNativeActorBounds(consoleActor,{shapes:()=>shapes,volumes:()=>volumes,evaluatePose:()=>poses.evaluate(consoleModel,clock),
    bonePosition:(_model,bone,out,offset)=>poses.bonePosition(consoleModel,bone,out,offset)});
   consoleActor.bytes[68]=volumes.count;
   const random=NativeRandom.seeded(1),particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(random);
   const cues:number[]=[],impacts:{id:number;position:WorldPoint}[]=[];
   const shots=new NativePlayerShots(pool,g,data,particles,placement,id=>cues.push(id),(id,position)=>impacts.push({id,position}),
    flag=>writeNativeScriptFlag(state.game.flags,flag,1),random);
   await shots.prepare();
   const probe=g.aimingBody=pool.allocateBody()!;
   probe.halfX=.1;
   const muzzle:WorldPoint=[volumes.ends[0]-.2,volumes.ends[1],(volumes.ends[2]+volumes.ends[5])/2];
   muzzle.forEach((value,i)=>g.float(0x317340+4*i,value));
   muzzle.forEach((value,i)=>g.float(0x317350+4*i,value+(i===0?2:0)));
   g.byte(0x317360,1);g.dword(0x313cf0,data.value(384));g.float(0x317370,data.value(64)*.01);g.float(0x317390,data.value(128)*.001);
   const solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
   g.word(0x769df0,411);g.word(0x769df4,0x102);
   const shoot=()=>{
    shots.fire(weapon,false,poses,clock);
    const projectile=pool.actors.find(a=>a.serial&&a.id===256)!;
    projectile.update!(projectile,clock);
    shots.collide(solver,[target],clock,{game:state.game,enemies:{offerStandardHit:()=>assert.fail('Console entered enemy attack dispatch')}});
    assert.equal(shots.active,false);
    assert.equal(projectile.serial,0);
   };
   const serial=consoleActor.serial,previousState=consoleActor.u16(36);
   shoot();
   assert.equal(consoleActor.u16(38),previousState);
   assert.equal(consoleActor.u16(36),1);
   assert.equal(consoleActor.u16(1368),data.damage(state.game,0));
   assert.equal(consoleActor.stageFlags&8,8);
   assert.equal((state.game.flags[411>>>5]>>>(411&31))&1,1);
   writeNativeScriptFlag(state.game.flags,411,0);
   g.word(0x769df4,0x103);
   consoleActor.stageFlags=(consoleActor.stageFlags&~8)|1;
   consoleActor.word(36,12);
   shoot();
   assert.equal((state.game.flags[411>>>5]>>>(411&31))&1,0);
   assert.equal(consoleActor.u16(36),12);
   assert.equal(consoleActor.stageFlags&8,0);
   assert.deepEqual(cues,[84,84]);
   assert.deepEqual(impacts.map(hit=>hit.id),[102,102]);
   assert.equal(g.readDword(0x3173d4),0);
   assert.ok(impacts.every(hit=>Math.hypot(...hit.position.map((value,i)=>value-pos[i]))<2));
   assert.ok(particles.uses(resources.effects.get(13)!));
   weapon.word(1370,1);
   g.byte(0x317360,0);
   shots.fire(weapon,false,poses,clock);
   assert.equal(shots.active,false);
   assert.equal(cues.at(-1),86);
   assert.ok(particles.uses(resources.effects.get(113)!));
   const bone=new Float32Array(3);
   poses.bonePosition(weapon.model!,2,bone,0);
   for(let i=0;i<3;i++)weapon.model!.position[i]+=muzzle[i]-bone[i];
   weapon.model!.flags&=~0x1000;
   g.float(0x317374,data.value(68)*.01);g.float(0x317394,data.value(132)*.001);
   g.float(0x802cc4,muzzle[0]);g.float(0x802cc8,muzzle[1]);g.float(0x802ccc,muzzle[2]);
   g.float(0x802cf4,1);
   g.byte(0x317360,1);
   consoleActor.stageFlags&=~1;
   for(let i=0;i<2;i++){
    shots.fire(weapon,false,poses,clock);
    const projectile=pool.actors.find(a=>a.serial&&a.id===256)!;
    assert.equal(projectile.u16(1370),1);
    assert.equal(projectile.workView.getFloat32(48,true),Math.fround(probe.halfX*Math.fround(.8)));
    assert.ok(Math.abs(projectile.workView.getFloat32(8,true)-g.readFloat(0x317394))<.00001);
    assert.ok(Math.hypot(...[0,1,2].map(axis=>g.readFloat(0x317340+4*axis)-muzzle[axis]))>.09);
    projectile.update!(projectile,clock);
    shots.collide(solver,[target],clock,{game:state.game,enemies:{offerStandardHit:()=>assert.fail('Console entered enemy attack dispatch')}});
    assert.equal(shots.active,false);
    assert.equal(projectile.serial,0);
    assert.equal(consoleActor.u16(1368),data.damage(state.game,1));
    assert.equal(consoleActor.u16(1370),1);
   }
   assert.deepEqual(impacts.slice(-4).map(hit=>hit.id),[86,103,86,103]);
   assert.equal([78,79,80,81].filter(id=>particles.uses(resources.effects.get(id)!)).length,2);
   assert.ok(particles.uses(resources.effects.get(83)!));
   weapon.word(1370,2);
   g.byte(0x317360,0);
   shots.fire(weapon,false,poses,clock);
   assert.equal(shots.active,false);
   assert.equal(cues.at(-1),87);
   g.byte(0x317360,1);
   g.float(0x317378,data.value(72)*.01);g.float(0x317398,data.value(136)*.001);
   muzzle.forEach((value,i)=>g.float(0x317340+4*i,value));
   muzzle.forEach((value,i)=>g.float(0x317350+4*i,value+(i===0?2:0)));
   shots.fire(weapon,false,poses,clock);
   const shock=pool.actors.find(a=>a.serial&&a.id===256)!;
   assert.equal(shock.u16(1370),2);
   assert.equal(shock.workView.getFloat32(48,true),probe.halfX);
   assert.ok(Math.abs(shock.workView.getFloat32(8,true)-g.readFloat(0x317398))<.00001);
   assert.ok(particles.uses(resources.effects.get(90)!));
   shock.update!(shock,clock);
   shots.collide(solver,[target],clock,{game:state.game,enemies:{offerStandardHit:()=>assert.fail('Console entered enemy attack dispatch')}});
   assert.equal(shock.serial,0);
   assert.equal(shots.active,false);
   assert.equal(consoleActor.u16(1368),data.damage(state.game,2));
   assert.equal(consoleActor.u16(1370),2);
   assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[87,104]);
   for(const id of [117,92])assert.ok(particles.uses(resources.effects.get(id)!));
   weapon.word(1370,3);
   g.float(0x317368,data.value(400));g.float(0x31737c,data.value(76)*.01);g.float(0x31739c,data.value(140)*.001);
   for(const [mode,trails] of [[0,[65,66,67,68]],[4,[166,167,168,169]]] as const){
    g.dword(0x7ebbc4,mode);
    shots.fire(weapon,false,poses,clock);
    const rounds=pool.actors.filter(a=>a.serial&&a.id===256).sort((a,b)=>a.workView.getInt32(56,true)-b.workView.getInt32(56,true));
    assert.equal(rounds.length,4);
    const lateral=rounds.map(round=>round.workView.getFloat32(12,true));
    assert.ok(lateral[0]>lateral[1]&&lateral[1]>0&&lateral[2]<0&&lateral[2]>lateral[3],JSON.stringify(lateral));
    assert.equal(lateral[0],-lateral[3]);assert.equal(lateral[1],-lateral[2]);
    assert.equal(impacts.at(-1)!.id,88);
    for(const id of trails)assert.ok(particles.uses(resources.effects.get(id)!));
    for(const round of rounds)round.update!(round,clock);
    shots.collide(solver,[target],clock,{game:state.game,enemies:{offerStandardHit:()=>assert.fail('Console entered enemy attack dispatch')}});
    assert.ok(shots.active);assert.ok(rounds.every(round=>pool.lifecycle.owns(round)));
    assert.equal(consoleActor.u16(1368),data.damage(state.game,3));assert.equal(consoleActor.u16(1370),3);
    assert.equal(impacts.at(-1)!.id,105);assert.ok(particles.uses(resources.effects.get(70)!));
    shots.clear();assert.ok(rounds.every(round=>!pool.lifecycle.owns(round)));
   }
   weapon.word(1370,4);
   g.byte(0x317360,0);
   shots.fire(weapon,false,poses,clock);
   assert.equal(shots.active,false);assert.equal(cues.at(-1),89);
   g.byte(0x317360,1);
   g.float(0x317380,data.value(80)*.01);g.float(0x3173a0,data.value(144)*.001);
   shoot();
   // 032605 converts Dance to duration before 0328A5 writes the object hit.
   assert.equal(consoleActor.u16(1368),30*Math.trunc(data.damage(state.game,4)/10));
   assert.equal(consoleActor.u16(1370),4);
   assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[89,106]);
   for(const id of [17,19])assert.ok(particles.uses(resources.effects.get(id)!));
   weapon.word(1370,5);
   g.byte(0x317360,0);
   shots.fire(weapon,false,poses,clock);
   assert.equal(shots.active,false);assert.equal(cues.at(-1),90);
   g.byte(0x317360,1);
   g.float(0x317384,data.value(84)*.01);g.float(0x3173a4,data.value(148)*.001);
   g.float(0x317340,muzzle[0]-2);
   g.float(0x802cdc,.5);g.float(0x802ce0,.25);
   const attachmentBones:number[]=[];
   const shotPose={evaluate:poses.evaluate.bind(poses),bonePosition:(model:typeof consoleModel,id:number,out:Float32Array,offset:number)=>{
    if(model.actor?.id===278)attachmentBones.push(id);
    poses.bonePosition(model,id,out,offset);
   }};
   shots.fire(weapon,false,shotPose,clock);
   const controlRound=pool.actors.find(a=>a.id===256&&pool.lifecycle.owns(a))!;
   const visual=pool.actors.find(a=>a.id===278&&pool.lifecycle.owns(a))!;
   assert.ok(visual.model);assert.equal(visual.physics,null);
   shots.collide(solver,[],clock);
   assert.deepEqual([...visual.model.position],[...controlRound.model!.position]);
   assert.equal(visual.model.heading,.5);assert.equal(visual.model.f32(128),.25);
   assert.deepEqual(attachmentBones,[1]);
   weapon.word(1370,0);shots.fire(weapon,false,poses,clock);
   shots.clearWorldCameraShots();
   assert.equal(controlRound.serial,0);assert.equal(visual.serial,0);
   assert.equal(shots.active,true);assert.ok(particles.uses(resources.effects.get(182)!));
   shots.clear();assert.equal(shots.active,false);
   weapon.word(1370,5);
   g.float(0x317340,muzzle[0]);
   shoot();
   assert.equal(pool.actors.some(a=>a.id===278&&pool.lifecycle.owns(a)),false);
   assert.equal(consoleActor.u16(1368),data.damage(state.game,5));
   assert.equal(consoleActor.u16(1370),5);
   assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[90,107]);
   for(const id of [107,109])assert.ok(particles.uses(resources.effects.get(id)!));
   shots.fire(weapon,false,poses,clock);
   const expiringRound=pool.actors.find(a=>a.id===256&&pool.lifecycle.owns(a))!;
   const expiringVisual=pool.actors.find(a=>a.id===278&&pool.lifecycle.owns(a))!;
   expiringRound.workView.setFloat32(44,g.readFloat(0x317384),true);
   expiringRound.update!(expiringRound,clock);
   assert.equal(expiringRound.serial,0);assert.equal(expiringVisual.serial,0);
   assert.equal(shots.active,false);
   weapon.word(1370,6);
   g.byte(0x317360,0);
   shots.fire(weapon,false,poses,clock);
   assert.equal(shots.active,false);
   assert.equal(cues.at(-1),91);
   g.byte(0x317360,1);
   g.float(0x317388,data.value(88)*.01);g.float(0x3173a8,data.value(152)*.001);
   for(const powerSwitch of [false,true]){
    // 032865 uses the power-switch bit only for the Detect effect's position bias.
    consoleActor.flags8=powerSwitch?consoleActor.flags8|2:consoleActor.flags8&~2;
    shoot();
    assert.equal(consoleActor.u16(1368),data.damage(state.game,6));
    assert.equal(consoleActor.u16(1370),6);
    assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[91,100]);
    for(const id of [14,15])assert.ok(particles.uses(resources.effects.get(id)!));
   }
   consoleActor.stageFlags|=1;
   shoot();
   assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[91,108]);
   assert.ok(particles.uses(resources.effects.get(16)!));
   consoleActor.flags8&=~2;
   consoleActor.flags|=0x400;
   consoleActor.stageFlags=1;
   consoleActor.word(36,12);
   consoleActor.hitSource={actor:weapon,generation:weapon.allocationGeneration};
   weapon.word(1370,0);
   shoot();
   assert.deepEqual(impacts.slice(-1).map(hit=>hit.id),[94]);
   assert.ok(particles.uses(resources.effects.get(12)!));
   assert.equal(consoleActor.stageFlags,9);
   assert.equal(consoleActor.u16(38),12);
   assert.equal(consoleActor.u16(1368),data.damage(state.game,0));
   assert.equal(consoleActor.hitSource,null);
   weapon.word(1370,6);
   consoleActor.stageFlags=1;
   shoot();
   assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[91,108]);
   assert.equal(consoleActor.stageFlags,1);
   assert.equal(consoleActor.u16(1370),0);
   consoleActor.flags&=~0x400;
   assert.equal(consoleActor.serial,serial);
   assert.equal(consoleActor.physics,target);
   assert.equal(pool.lifecycle.interactionCandidate().kind,'live');
   pool.lifecycle.release(consoleActor);

   // PCHR148 carries 0x1800 in the Steam table. Aim and placement are supplied by this test.
   await resources.ensureEventModel(148);
   const shiro=pool.allocate(148)!,shiroBody=shiro.physics!,shiroModel=shiro.model!;
   assert.equal(shiro.flags,0x1800);
   placement.place(shiro,pos,0);
   const shiroShapes=Array.from({length:shiroBody.view.getInt32(1584,true)},(_,i)=>({
    boneA:shiroBody.i16(112+4*i),boneB:shiroBody.i16(114+4*i),radius:shiroBody.f32(1400+4*i),
    localA:shiroBody.point(296+24*i),localB:shiroBody.point(308+24*i),
   }));
   const shiroVolumes={count:0,ends:new Float32Array(shiro.bytes.buffer,256,46*6),radii:new Float32Array(shiro.bytes.buffer,72,46)};
   refreshNativeActorBounds(shiro,{shapes:()=>shiroShapes,volumes:()=>shiroVolumes,evaluatePose:()=>poses.evaluate(shiroModel,clock),
    bonePosition:(_model,bone,out,offset)=>poses.bonePosition(shiroModel,bone,out,offset)});
   assert.ok(shiroVolumes.count);
   shiro.bytes[68]=shiroVolumes.count;
   const origin:WorldPoint=[shiroVolumes.ends[0]-.2,shiroVolumes.ends[1],shiroVolumes.ends[2]];
   origin.forEach((value,i)=>g.float(0x317340+4*i,value));
   origin.forEach((value,i)=>g.float(0x317350+4*i,value+(i===0?2:0)));
   const hitShiro=(kind:number)=>{
    weapon.word(1370,kind);
    shots.fire(weapon,false,poses,clock);
    const projectile=pool.actors.find(a=>a.serial&&a.id===256)!;
    projectile.update!(projectile,clock);
    shots.collide(solver,[shiroBody],clock,{game:state.game,enemies:{offerStandardHit:()=>assert.fail('PCHR148 entered enemy attack dispatch')}});
    assert.equal(projectile.serial,0);
   };
   shiro.word(36,12);shiro.word(1368,123);
   hitShiro(4);
   assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[89,98]);
   assert.equal(shiro.stageFlags&8,8);
   assert.equal(shiro.u16(36),1);assert.equal(shiro.u16(38),12);
   assert.equal(shiro.u16(1368),0);assert.equal(shiro.u16(1370),4);
   assert.deepEqual([...shiro.point(40)],origin.map(Math.fround));
   shiro.stageFlags&=~8;
   hitShiro(6);
   assert.deepEqual(impacts.slice(-2).map(hit=>hit.id),[91,108]);
   assert.equal(shiro.stageFlags&8,0);assert.equal(shiro.u16(1370),4);
   shiro.stageFlags|=1;
   const impactCount=impacts.length;
   const cueCount=cues.length;
   hitShiro(0);
   assert.deepEqual(cues.slice(cueCount),[84]);
   assert.equal(impacts.length,impactCount);
   assert.equal(shiro.stageFlags,1);assert.equal(shiro.physics,shiroBody);
   pool.releaseBody(probe);pool.lifecycle.release(weapon);pool.lifecycle.release(shiro);
   for(const effect of resources.effects.values())particles.retire(effect);
   assert.equal(particles.pools.emitterCount,0);
   assert.equal(pool.lifecycle.size,0);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});
