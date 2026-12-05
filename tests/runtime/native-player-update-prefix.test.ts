import {NativePlayerStateEntry} from '../../src/runtime/native-player-state.ts';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {NativeEventFile} from '../../src/runtime/scene-data.ts';
import {nativeWcmPlacementWork} from '../../src/runtime/native-actor-placement.ts';
import {NativeGameUi,initializeNativeUiStaticState} from '../../src/runtime/native-ui-boot.ts';
import {NativeUiResources,nativeUiResourcePath} from '../../src/runtime/native-ui-resource.ts';
import {NativeFlashTable} from '../../src/runtime/native-flash-table.ts';
import {decodeNativeUiTexture} from '../../src/runtime/dialogue-window.ts';
import {NativePlayerAiming} from '../../src/runtime/native-player-aiming.ts';
import {NativePlayerStateExit} from '../../src/runtime/native-player-state-exit.ts';
import {NativeModelMotion} from '../../src/runtime/native-model-motion.ts';
import {NativeModelPose} from '../../src/runtime/native-model-pose.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativeWorldLoop} from '../../src/runtime/native-world-loop.ts';
import {NativeTaskStack} from '../../src/runtime/native-task-stack.ts';
import {SteamGameRoot} from '../../src/runtime/steam-game-root.ts';
import type {NativeModeQueue} from '../../src/runtime/native-mode-queue.ts';
import {NativeKotodamaReset} from '../../src/runtime/native-game-state.ts';
import {NativeGameOver,nativeGameOverPresentation} from '../../src/runtime/native-game-over.ts';
import {NativeContinueMenu,selectNativeContinueAdvice,type NativeContinueInput} from '../../src/runtime/native-continue-menu.ts';
import {decodeLin,prepareLinArtifact,readPreparedLin} from '../../src/formats/lin.ts';
import {advanceFade,readFadePalette,type FadeState} from '../../src/runtime/fade.ts';
import {applyNativeActorMotion} from '../../src/runtime/native-player-post-motion.ts';
import {requestNativeActorMotion} from '../../src/runtime/native-player-motion-request.ts';
import {collisionFixture,square} from '../fixtures/native-collision.ts';
import test from 'node:test';import assert from 'node:assert/strict';import {createNativePlayerFixture} from '../fixtures/native-player.ts';import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES} from '../../src/runtime/native-player-state.ts';import {NativePlayerUpdate} from '../../src/runtime/native-player-update.ts';import {NativeRandom} from '../../src/runtime/native-random.ts';import {NativePlayerChasers} from '../../src/runtime/native-player-chasers.ts';
async function setup(states:ReadonlyMap<number,(actor:import('../../src/runtime/native-actor-pool.ts').NativePoolActor)=>void>=new Map()){const x=createNativePlayerFixture(),actor=(await x.factory.createCharacter(1))!,g=new NativePlayerStartupGlobals(new Uint8Array(x.game.bytes.buffer),new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null),params=new Uint8Array(1024),pv=new DataView(params.buffer);pv.setBigUint64(24,128n,true);pv.setInt16(128+780,4,true);pv.setInt32(128+104,1,true);pv.setInt32(128+124,60,true);g.word(0x7b93d0,4);const rng=NativeRandom.seeded(7),update=new NativePlayerUpdate(g,x.game,params,rng,states);return {...x,actor,g,params,rng,update};}
test('0590C0 prefix mutates shared physics/weapon/timers before requiring the common movement owner',async()=>{const x=await setup();x.g.dword(0x7ebbc4,1);x.g.word(0x7b9372,3);x.actor.stageFlags=0x21;x.actor.word(34,64);x.actor.word(36,2);x.actor.workView.setInt16(118,2,true);x.actor.workView.setInt16(150,16,true);x.actor.workView.setInt16(274,64,true);x.g.dword(0x2e4504,1);assert.throws(()=>x.update.update(x.actor,{integerDelta:32,floatingDelta:32,normalizedDelta:1}),/Native0516D0 ordinary player movement owner required/);assert.ok(x.actor.physics!.flags&0x1000);assert.equal(x.actor.physics!.flags&4,0);assert.equal(x.actor.attachments[2]!.u16(1370),3);assert.equal(x.actor.i16(34),32);assert.equal(x.actor.stageFlags,1);assert.equal(x.actor.workView.getInt16(274,true),32);assert.equal(x.g.readDword(0x2e4504),0);assert.equal(x.players.player,null);});
test('0590C0 hero battery regeneration uses native threshold/clock and the same save storage',async()=>{const x=await setup();x.g.word(0x7b93d0,3);assert.throws(()=>x.update.update(x.actor,{integerDelta:16,floatingDelta:16,normalizedDelta:1}),/04FAA0/);assert.equal(x.g.readWord(0x7b93d0),4);assert.equal(x.g.readFloat(0x7b93d4),0);});
test('state-change RNG is the shared owner and an installed movement handler cannot hide the missing post-state tail',async()=>{let calls=0;const x=await setup(new Map([[0,()=>{calls++;}]])),control=NativeRandom.seeded(7),expected=control.inclusive(0,2);x.actor.workView.setInt16(118,5,true);x.actor.workView.setInt32(96,99,true);assert.throws(()=>x.update.update(x.actor,{integerDelta:32,floatingDelta:32,normalizedDelta:1}),/024DA0/);assert.equal(calls,1);assert.equal(x.actor.workView.getInt16(272,true),expected);assert.equal(x.actor.workView.getInt32(96,true),0);assert.equal(x.rng.index,control.index);});
test('063EB0 keeps common target/bone identity and allocates a single3072-byte history;063AD0 releases that history',async()=>{const x=await setup(),actor=x.pool.allocate(1)!;actor.characterId=1;actor.work.fill(0x5a);const bones=actor.work.slice(32,40),c=new NativePlayerChasers(x.factory,x.game,x.chars,x.params,x.placement,{globals:x.g,motion:new NativeModelMotion(),random:x.rng,collision:()=>null,cue:()=>assert.fail('Unexpected cue')});c.enter(actor,x.actor);assert.equal(actor.followTarget,x.actor);assert.equal(actor.followHistory!.byteLength,3072);assert.deepEqual([...actor.followHistory!.slice(0,3)],[...x.actor.model!.position]);assert.deepEqual(actor.work.slice(32,40),bones);assert.equal(actor.work[300],0x5a);assert.equal(actor.workView.getInt32(156,true),-1);assert.equal(actor.workView.getInt32(164,true),-1);c.exit(actor);assert.equal(actor.followHistory,null);assert.equal(actor.followTarget,x.actor);});
test('024340 empty slots follow the real native return without constructing or publishing followers',async()=>{const x=await setup(),before=x.pool.lifecycle.size,c=new NativePlayerChasers(x.factory,x.game,x.chars,x.params,x.placement,{globals:x.g,motion:new NativeModelMotion(),random:x.rng,collision:()=>null,cue:()=>assert.fail('Unexpected cue')});x.game.chaserSlots.fill(0);await c.create();assert.equal(x.pool.lifecycle.size,before);assert.deepEqual(x.players.chasers,[null,null]);assert.deepEqual(c.trace,['024340-return']);});

test('failed exit on an explicit prefix fixture is latched and cannot replay earlier releases',async()=>{const x=await setup(),missing=()=>{throw Error('unreached prefix dependency');},entry=new NativePlayerStateEntry(x.pool,x.placement,x.game,x.chars,x.params,x.g,{alternate500:missing,spawnEffect64:missing,healthRoot:()=>null,continueAfterD0BE0:missing});assert.throws(()=>entry.enter(x.actor));x.actor.stateId=1;x.actor.workView.setInt32(144,-1,true);x.actor.workView.setInt32(248,7,true);x.actor.workView.setInt32(252,-1,true);const aim=new NativePlayerAiming(x.pool,x.g),exit=new NativePlayerStateExit(x.pool,x.game,x.g,entry,aim);let first:unknown;try{exit.exit(x.actor);}catch(e){first=e;}assert.match((first as Error).message,/active sound owner/);const trace=aim.trace.slice();assert.throws(()=>exit.exit(x.actor),e=>e===first);assert.deepEqual(aim.trace,trace);assert.equal(entry.ownsPrefix(x.actor),true);entry.discardPrefix(x.actor);x.factory.releaseAttachments(x.actor);x.pool.lifecycle.release(x.actor);});

const tick={integerDelta:32,floatingDelta:32,normalizedDelta:1};

test('04B410 queues one native game-over fade and releases only its pause bit', {skip:!existsSync('dataset.local.json')},async()=>{
 const x=await setup(),reader=await localCpkReader();
 try{
  const characters=await reader.bytes('data/_dat/character64.bnd');
  const palette=readFadePalette(await reader.bytes('data/_dat/params64.bnd'));
  const fade:FadeState={worldFlags:0,color:0,rate:0,progress:0,direction:0};
  const attacker=x.pool.allocate(1)!;attacker.characterId=23;
  x.players.player=x.actor;x.actor.hitSource={actor:attacker,generation:attacker.allocationGeneration};
  let clears=0;
  const gameOver=new NativeGameOver(x.g,x.pool.lifecycle,characters,fade,palette,()=>{clears++;});
  x.g.dword(0x76075c,0x20004);x.g.dword(0x7b975c,1);x.g.dword(0x767298,1);
  x.g.word(0x802be8,0x20);
  gameOver.request(x.actor);gameOver.request(x.actor,true);
  assert.deepEqual(gameOver.presentation,{variant:0,characterType:6,cues:[1134,1135]});
  assert.deepEqual(nativeGameOverPresentation(characters,23,11).cues,[1136,1137]);
  assert.equal(clears,1);assert.equal(x.g.readDword(0x76075c),4);
  assert.equal(x.g.readDword(0x7b975c)|x.g.readDword(0x767298),0);
  gameOver.advance();
  assert.equal(x.g.readWord(0x802be8),0x22);assert.equal(fade.rate,30);
  for(let frame=0;frame<30;frame++){advanceFade(fade,32);gameOver.advance();}
  assert.equal(fade.worldFlags&0x400000,0x400000);
  advanceFade(fade,32);
  assert.equal(fade.color>>>24,128);
  assert.throws(()=>gameOver.advance(),/death scene actor setup unavailable/);
  assert.throws(()=>gameOver.advance(),/death scene actor setup unavailable/);
  gameOver.dispose();assert.equal(x.g.readWord(0x802be8),0x20);
  fade.worldFlags=0;
  x.actor.hitSource={actor:attacker,generation:attacker.allocationGeneration-1};
  gameOver.request(x.actor);
  assert.deepEqual(gameOver.presentation,{variant:-1,characterType:-1,cues:[-1,-1]});
  gameOver.dispose();
 }finally{await reader.close();}
});

test('04E370 runs the Steam Continue PAKs, observes input and releases the pause after retry fade',{skip:!existsSync('dataset.local.json')},async()=>{
 const x=await setup(),reader=await localCpkReader(),released:object[]=[];
 const fade:FadeState={worldFlags:0,color:0,rate:0,progress:0,direction:0};
 let pendingMenuLoad:Promise<void>|undefined;
 const ui=new NativeUiResources({worldFlags:()=>fade.worldFlags,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
  async load(path){if(path.endsWith('/continue_menu.pak'))await pendingMenuLoad;return reader.bytes(path);},
  texture:async bytes=>{const texture=decodeNativeUiTexture(bytes);return {width:texture.width,height:texture.height,resource:texture};},
  releaseTexture:resource=>released.push(resource),occupied:()=>false});
 try{
  const [characters,params,lin,button]=await Promise.all([
   'data/_dat/character64.bnd','data/_dat/params64.bnd','data/_scr/ha/e00_000_100.lin','data/_flash/bt_ico_uv_pc.bnu',
  ].map(path=>reader.bytes(path)));
  const palette=readFadePalette(params),boot=createNativePlayerFixture();
  const advice=(file:ReturnType<typeof decodeLin>)=>selectNativeContinueAdvice(file,{
   work:boot.game.work,flags:boot.game.flags,nativeGlobals:{random:NativeRandom.seeded(5),platformQuery:()=>0,
    scriptFlags:0,textSpeed:1,textDelay:0,resourceLoaded:1,scanLimit:8,world:{flags:0},platform787024:{flags:0},platform786FC8:{flags:0}},
  });
  const logicalAdvice=advice(decodeLin(lin));assert.ok(logicalAdvice);
  assert.equal(advice(readPreparedLin(prepareLinArtifact(lin))),logicalAdvice);
  const cues:number[]=[],cursor:boolean[]=[],chosen:number[]=[];
  let enters=0,leaves=0,music=0,maxQuads=0,text=false,extraColor=false;
  const menu=new NativeContinueMenu(ui,{advice:async()=>logicalAdvice,device:()=>0,buttonUv:()=>[button.readUInt16LE(96),button.readUInt16LE(98)],
   hasChapterSave:()=>false,cue:id=>cues.push(id),cursorCue:confirm=>cursor.push(confirm),music:()=>{music++;}});
  x.players.player=x.actor;
  x.game.setScriptCoordinates([40,1,0]);x.game.snapshot();
  x.game.setScriptCoordinates([41,0,0]);x.game.nativeBoot.counter0=98;
  const gameOver=new NativeGameOver(x.g,x.pool.lifecycle,characters,fade,palette,()=>{},
   {menu,enter:()=>{enters++;},leave:()=>{leaves++;},select:choice=>{chosen.push(choice);x.game.recordContinue(3);}});
  const pump=(input:NativeContinueInput={})=>{
   gameOver.advance(32,input);
   const work=menu.displayWork();
   maxQuads=Math.max(maxQuads,work.length);
   extraColor||=work.some((entry,i)=>i>0&&entry.positions===work[i-1].positions&&entry.order===work[i-1].order+1&&entry.color[2]===51/255);
   text||=menu.text.some(line=>line.sourceText===logicalAdvice&&line.baseRule===55);
   if(fade.worldFlags&0x400000)advanceFade(fade,32);
  };
  gameOver.request(x.actor,true);
  for(let frame=0;frame<32;frame++)pump();
  assert.equal(enters,1);assert.equal(menu.status?.stage,'loading');assert.equal(x.g.readWord(0x802be8)&2,2);
  await menu.settled();
  assert.equal(ui.textures.size,25);
  pump({confirm:true});assert.equal(menu.status?.stage,'intro');assert.deepEqual(chosen,[]);
  for(let frame=0;frame<120;frame++)pump();
  assert.ok(maxQuads>0);assert.equal(text,true);assert.equal(extraColor,true);assert.deepEqual(cues,[1117,1125]);assert.equal(music,1);
  pump({confirm:true});assert.equal(menu.status?.stage,'select');assert.deepEqual(chosen,[]);
  for(let frame=0;frame<20;frame++)pump();
  pump({down:true});assert.equal(menu.status?.selected,2);
  pump({up:true});assert.equal(menu.status?.selected,0);
  pump({confirm:true});assert.deepEqual(chosen,[0]);assert.equal(cursor.at(-1),true);
  pump();assert.equal(fade.rate,10);
  for(let frame=0;frame<12;frame++)pump();
  assert.equal(leaves,1);assert.equal(ui.textures.size,0);assert.equal(released.length,25);assert.equal(x.g.readWord(0x802be8)&2,0);
  x.game.restore();assert.deepEqual(x.game.scriptCoordinates,[40,1,0]);assert.equal(x.game.playerHealth,3);assert.equal(x.game.nativeBoot.counter0,99);

  let unblock!:()=>void;
  pendingMenuLoad=new Promise<void>(resolve=>{unblock=resolve;});
  menu.prepare();
  for(let turns=0;turns<100&&ui.textures.size===0;turns++)await new Promise(resolve=>setImmediate(resolve));
  menu.dispose();unblock();await menu.settled();
  assert.equal(ui.textures.size,0);assert.ok(ui.records.every(record=>record===null));
 }finally{ui.dispose();await reader.close();}
});

test('054480 starts aim clip 25, preserves the weapon on strafe, and prioritizes aim release over fire',async()=>{
 const x=await setup(),{actor,g,pool}=x,model=actor.model!,weapon=actor.attachments[2]!;
 const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
 const cues:number[]=[];
 const update=new NativePlayerUpdate(g,x.game,x.params,x.rng,undefined,{
  actors:pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
  updateWeaponCounter:()=>{},aimInput:{poll:()=>{},rawType:()=>0},playAimCue:id=>cues.push(id),
 });
 update.bindPose(new NativeModelPose(pool));
 x.players.player=actor;
 x.game.work[22]=6;
 actor.word(36,12);
 model.channels[1]=pool.allocateChannel();
 actor.workView.setInt32(248,-1,true);
 actor.workView.setFloat32(48,1,true);actor.workView.setFloat32(52,1000,true);
 g.word(0x7b92c4,1);g.word(0x7b92c8,2);g.word(0x80352c,1);g.word(0x80352e,2);
 update.update(actor,tick);
 assert.equal(actor.u16(36),12);assert.equal(model.channels[1]?.clip,25);
 assert.equal(g.aimingWeapon,weapon);assert.equal(g.readDword(0x317d74),weapon.serial);
 assert.equal(g.readDword(0x2e4504),3);
 assert.throws(()=>update.update(actor,tick),/shot-entry effect\/weapon owner/);
 x.game.work[22]=2;x.game.stock[0]=0;
 update.update(actor,tick);
 assert.equal(actor.u16(36),12);assert.equal(x.game.stock[0],0);
 assert.deepEqual(cues,[0]);assert.equal(g.readDword(0x2e4504),3);
 g.word(0x80352e,0);g.float(0x803520,64);
 update.update(actor,tick);
 assert.equal(model.channels[0]?.clip,23);
 assert.ok(actor.physics!.pendingMovement[1]<0);
 const chaser=pool.allocate(1)!;
 x.players.chasers[0]=chaser;chaser.workView.setUint32(112,0xc,true);
 g.word(0x80352c,0);g.word(0x80352e,2);
 update.update(actor,tick);
 assert.equal(actor.u16(36),13);assert.equal(actor.u16(38),12);
 assert.equal(chaser.workView.getUint32(112,true),8);
});

for(const selection of [0,2,3,4,5,6])test(`0549A0 weapon ${selection} spends one round on entry and returns to aim after the upper clip`,async()=>{
 const x=await setup(),{actor,g,pool}=x,model=actor.model!,weapon=actor.attachments[2]!;
 const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
 const fired:boolean[]=[],shown:number[]=[],counts:number[]=[];
 const update=new NativePlayerUpdate(g,x.game,x.params,x.rng,undefined,{
  actors:pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
  updateWeaponCounter:count=>counts.push(count),aimInput:{poll:()=>{},rawType:()=>0},playAimCue:()=>{},
  shots:{validateEntry:id=>assert.equal(id,selection),fire:(source,powered)=>{assert.equal(source,weapon);assert.equal(weapon.u16(1370),selection);fired.push(powered);}},
  kotodama:{shotMotionRate:(game,id)=>{assert.equal(game,x.game);assert.equal(id,selection);return 44;}},
  showShot:id=>shown.push(id),
 });
 update.bindPose(new NativeModelPose(pool));
 x.players.player=actor;x.game.work[22]=2;x.game.stock[selection]=3;x.game.equipment.fill(-1);
 g.word(0x7b9372,selection);g.byte(0x7b936d,Number(selection===2));
 actor.word(36,12);actor.workView.setInt32(248,-1,true);
 const upper=model.channels[1]=pool.allocateChannel()!;upper.clip=25;
 g.word(0x7b92c4,1);g.word(0x7b92c8,2);g.word(0x80352c,1);g.word(0x80352e,2);
 update.update(actor,tick);
 assert.equal(actor.u16(36),14);assert.deepEqual(shown,[selection]);assert.deepEqual(fired,[]);
 g.float(0x3173dc,777);g.float(0x3173e0,777);
 update.update(actor,tick);
 assert.equal(upper.clip,28);assert.equal(upper.speed,44);assert.equal(x.game.stock[selection],2);
 assert.deepEqual([g.readFloat(0x3173dc),g.readFloat(0x3173e0)],[model.position[0],model.position[1]]);
 update.update(actor,tick);
 assert.deepEqual(fired,[false]);assert.deepEqual(counts,[3,2,2]);
 upper.flags|=1;
 update.update(actor,tick);
 assert.equal(actor.u16(36),12);assert.equal(actor.u16(38),14);assert.equal(upper.speed,32);
 assert.equal(x.game.stock[selection],2);
 assert.equal(g.readByte(0x7b936d),Number(selection===2));
});

test('0549A0 repeats clip 29 at the equipment interval, spends finite stock and ends the HUD loop',async()=>{
 const x=await setup(),{actor,g,pool,game}=x,weapon=actor.attachments[2]!;
 const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
 const actions:string[]=[];
 const update=new NativePlayerUpdate(g,game,x.params,x.rng,undefined,{
  actors:pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
  updateWeaponCounter:()=>{},aimInput:{poll:()=>{},rawType:()=>0},playAimCue:()=>{},
  shots:{validateEntry:id=>assert.equal(id,1),fire:(source,charged)=>{
   assert.equal(source,weapon);assert.equal(weapon.i16(1370),1);assert.equal(charged,false);actions.push('fire');
  }},
  kotodama:{shotMotionRate:()=>64},showShot:()=>actions.push('start'),endRapidShot:()=>actions.push('end'),
 });
 update.bindPose(new NativeModelPose(pool));
 update.bindRapidAim((player,clock)=>{assert.equal(player,actor);assert.equal(clock,tick);actions.push('aim');});
 x.players.player=actor;game.work[22]=2;game.stock[1]=3;game.equipment.fill(-1);
 actor.word(36,12);actor.workView.setInt32(248,-1,true);
 const upper=actor.model!.channels[1]=pool.allocateChannel()!;upper.clip=25;
 g.word(0x7b9372,1);g.byte(0x7b936d,1);
 g.word(0x7b92c4,1);g.word(0x7b92c8,2);g.word(0x80352c,3);g.word(0x80352e,2);
 update.update(actor,tick);
 assert.equal(actor.u16(36),14);
 g.word(0x80352e,0);
 update.update(actor,tick);
 assert.equal(upper.clip,29);assert.equal(upper.speed,64);assert.equal(upper.flags&0x20,0);
 assert.equal(game.stock[1],2);assert.equal(actor.i16(34),32);assert.equal(g.readByte(0x7b936d),1);
 update.update(actor,tick);update.update(actor,tick);
 assert.equal(actor.i16(34),96);assert.deepEqual(actions,['start','fire']);
 update.update(actor,tick);
 assert.equal(game.stock[1],1);assert.equal(actor.i16(34),0);
 assert.deepEqual(actions,['start','fire','aim','fire']);
 for(let i=0;i<4;i++)update.update(actor,tick);
 assert.equal(game.stock[1],0);assert.equal(actor.u16(36),14);
 update.update(actor,tick);
 assert.equal(actor.u16(36),12);assert.equal(upper.speed,32);
 assert.deepEqual(actions,['start','fire','aim','fire','aim','fire','end']);
 upper.clip=25;game.stock[1]=-2;
 g.word(0x80352e,2);
 update.update(actor,tick);update.update(actor,tick);
 g.word(0x80352c,1);g.word(0x80352e,0);
 update.update(actor,tick);
 assert.equal(game.stock[1],-2);assert.equal(actor.u16(36),12);
 assert.deepEqual(actions.slice(-3),['start','fire','end']);
});

test('04FAA0 runs from the world pool, accepts an empty candidate and stops before phase 3 at the active-input boundary',async()=>{
 const x=await setup(),{actor,g}=x,body=actor.physics!,model=actor.model!,channel=model.channels[0]!;
 x.players.player=actor;
 const chaser=x.pool.allocate(2)!;
 chaser.characterId=8;
 chaser.workView.setUint32(112,0xf,true);
 x.players.chasers[0]=chaser;
 const update=new NativePlayerUpdate(g,x.game,x.params,x.rng,undefined,{
  actors:x.pool.lifecycle,motion:new NativeModelMotion(),collision:()=>null,
 });
 const unexpected=()=>{throw Error('World phases ran after the blocked actor callback');};
 actor.update=(a,clock)=>{
  assert.equal(a,actor);
  update.update(actor,clock);
 };
 const world=new NativeWorldLoop({
  flags:0,markerByte:1,movementDelta:0,mapAngleSpeed:0,
  mapAngles:Array.from({length:4},()=>({firstWord:0,secondWord:0,activeByte:0,angle:0})),
 },x.pool.pool,()=>x.pool.lifecycle.ordered(),{
  preparation:{pending:false,error:null},managerBusy:()=>false,managerPhaseEnabled:()=>true,
  managerPhase:unexpected,body:unexpected,modelMotion:unexpected,actorBounds:unexpected,
  particleEmitters:unexpected,particleUpdate:unexpected,postEffects:unexpected,
 },g.cameraCandidates);
 channel.clip=1;
 model.heading=.625;
 actor.workView.setInt32(40,123,true);
 actor.workView.setInt32(44,456,true);
 actor.workView.setInt32(92,1920,true);
 actor.workView.setInt32(96,1920,true);
 assert.throws(()=>world.advance(tick),/05F400\/115FF0/);
 assert.ok(update.trace.includes('05EFA0-empty'));
 assert.equal(world.lastFrameComplete,false);
 assert.equal(chaser.workView.getUint32(112,true),7);
 assert.equal(actor.workView.getFloat32(68,true),.625);
 assert.equal(actor.workView.getFloat32(72,true),.625);
 assert.equal(actor.workView.getUint32(40,true),0);
 assert.equal(actor.workView.getUint32(44,true),0);
 assert.equal(actor.workView.getInt32(92,true),1952);
 assert.equal(actor.model?.channels[0],channel);
 assert.equal(actor.physics,body);
 assert.throws(()=>world.advance(tick),/05F400\/115FF0/);
 assert.equal(actor.workView.getInt32(92,true),1952);
});

test('04FAA0 and 024DA0 share the same actors through the recovered locked-input player callback',async()=>{
 const x=await setup(),{actor,g}=x,model=actor.model!,channel=model.channels[0]!;
 const collision=new NativeMapCollision(collisionFixture([{...square(0),mask:0xc0000000}]),1000);
 const counter:number[][]=[];
 const update=new NativePlayerUpdate(g,x.game,x.params,x.rng,undefined,{
  actors:x.pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
  updateWeaponCounter:(count,selection)=>counter.push([count,selection]),
 });
 x.players.player=actor;
 x.game.work[22]=2;
 g.dword(0x7ebba0,0x00400000);
 g.word(0x7ec270,64);
 g.dword(0x7ec264,0x01aaaaff);
 actor.physics!.position[0]=5;actor.physics!.position[1]=5;actor.physics!.position[2]=1;
 model.flags|=0x40;
 channel.clip=200;
 channel.flags|=1;
 actor.workView.setInt32(92,999,true);
 actor.workView.setInt32(96,100,true);
 actor.workView.setInt32(248,-1,true);
 x.game.stock[0]=4;
 update.update(actor,tick);
 assert.equal(channel.clip,1);
 assert.equal(actor.workView.getInt32(92,true),0);
 assert.equal(actor.workView.getInt32(96,true),0);
 assert.equal(g.readDword(0x2e4504),1);
 assert.equal(model.u32(140),0x01aaaaff);
 assert.equal(model.flags&0x40,0);
 for(const child of actor.attachments)if(child)assert.equal(child.model?.u32(140),0x01aaaaff);
 assert.deepEqual(counter,[[4,0]]);
 assert.deepEqual(update.trace.slice(-4),['024DA0/BC7A0-motion','024DA0/023060-surface','0590C0/023B10-model-flags','0590C0-return']);
});

test('idle and moving aim input obey work22 and enter the native ready state with distinct work bits',async()=>{
 const x=await setup(),{actor,g}=x;
 const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
 const update=new NativePlayerUpdate(g,x.game,x.params,x.rng,undefined,{
  actors:x.pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,updateWeaponCounter:()=>{},
  readWeaponSelection:()=>({shortcut:0,takeWheel:()=>0}),
 });
 x.players.player=actor;
 actor.physics!.position[0]=5;actor.physics!.position[1]=5;
 actor.workView.setInt32(248,-1,true);
 g.word(0x7b92c4,1);g.word(0x80352c,1);
 x.game.work[22]=2;
 update.update(actor,tick);
 assert.equal(actor.u16(36),0);
 x.game.work[22]=0;
 actor.workView.setUint32(100,1,true);
 update.update(actor,tick);
 assert.equal(actor.u16(36),11);
 assert.equal(actor.u16(38),0);
 assert.equal(actor.workView.getUint32(100,true)&1,0);
 actor.word(36,2);
 update.update(actor,tick);
 assert.equal(actor.u16(36),11);
 assert.equal(actor.u16(38),2);
 assert.equal(actor.workView.getUint32(100,true)&1,1);
});

test('0482D0 publishes only after setup and B1CA0 copies 24 bytes before releasing the shared body/model',async()=>{
 const x=await setup(),candidate=x.pool.allocate(2)!,life=x.pool.lifecycle;
 candidate.flags8|=1;
 x.players.player=x.actor;
 const work=Uint8Array.from({length:152},(_,i)=>i);
 assert.deepEqual(life.interactionCandidate(),{kind:'empty'});
 assert.throws(()=>x.pool.enterInteractivePlacement(candidate,work.subarray(0,151),()=>true),/work span/);
 assert.equal(candidate.update,null);
 assert.deepEqual(life.interactionCandidate(),{kind:'empty'});
 x.pool.enterInteractivePlacement(candidate,work,()=>true);
 const serial=candidate.serial,model=candidate.model!,body=candidate.physics!;
 assert.deepEqual(life.interactionCandidate(),{kind:'live',actor:candidate,serial});
 assert.equal(body.flags&0x8000,0x8000);
 assert.equal(model.channels[0]?.clip,1);
 assert.deepEqual(candidate.work.slice(0,152),work);
 x.actor.word(36,1);
 const callback=candidate.update!;
 callback(candidate,tick);
 assert.equal(candidate.work[163],1);
 candidate.serial=serial+1;
 assert.deepEqual(life.interactionCandidate(),{kind:'stale',serial});
 assert.throws(()=>x.pool.releaseInteractionCandidateWork(),/CAN NOT DISPOSE WCM: stale/);
 assert.equal(x.pool.bodyBusy[body.poolIndex],1);
 candidate.serial=serial;
 assert.deepEqual(x.pool.releaseInteractionCandidateWork(),work.subarray(0,24));
 assert.deepEqual(life.interactionCandidate(),{kind:'released',serial});
 assert.equal(candidate.serial,0);
 assert.equal(candidate.update,null);
 assert.equal(x.pool.bodyBusy[body.poolIndex],0);
 assert.equal(x.pool.modelBusy[model.poolIndex],0);
 assert.throws(()=>x.pool.releaseInteractionCandidateWork(),/released/);
 const next=life.take()?.actor;
 assert.equal(next===candidate?next:life.take()?.actor,candidate);
 candidate.allocationGeneration++;
 candidate.id=2;
 candidate.serial=serial;
 assert.deepEqual(life.interactionCandidate(),{kind:'stale',serial});
 assert.throws(()=>x.pool.releaseInteractionCandidateWork(),/stale/);
 assert.throws(()=>callback(candidate,tick),/actor released/);
});

test('05EFA0 displays the Steam WCM prompt and arms the live candidate from the player update',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),x=await setup(),{pool,g,actor}=x;
 const ui=new NativeUiResources({worldFlags:()=>g.readDword(0x7ebba0),resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
  load:path=>reader.bytes(path),texture:async source=>{const t=decodeNativeUiTexture(source);return {...t,resource:t};},
  releaseTexture:()=>{},occupied:()=>false});
 try{
  const gameUi=new NativeGameUi(ui,x.game,g,new NativeFlashTable(await reader.bytes('data/_dat/FlashTexUV64.bnd')),()=>2);
  const handle=await ui.load('act_cmnd.pak',28),movie=ui.get(handle);
  gameUi.handles[2]=handle;g.byte(0x2fcf68,1);g.dword(0x301988,-1);
  const raw=await reader.bytes('data/_evt/e02_044_001.ev8');
  const record=new NativeEventFile(raw).placements().find(row=>row.type==='wcm'&&row.name)!;
  const target=pool.allocate(2)!;target.flags8|=1;
  pool.enterInteractivePlacement(target,nativeWcmPlacementWork(record.data),()=>true);
  target.update!(target,tick);
  x.players.player=actor;g.dword(0x7b983c,0x20000);
  x.game.work[22]=2;actor.word(36,0);actor.workView.setInt32(248,-1,true);
  x.placement.place(actor,[5,5,0],0);x.placement.heading(actor,Math.PI);
  x.placement.place(target,[4,5,0],0);x.placement.heading(target,0);
  g.word(0x7b92d0,32);g.word(0x7b92e8,4);
  const cues:number[]=[],shortcuts:boolean[]=[];
  const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
  const update=new NativePlayerUpdate(g,x.game,x.params,x.rng,undefined,{
   actors:pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,updateWeaponCounter:()=>{},
   secondaryInteractionPressed:()=>false,interactionPrompt:id=>gameUi.showInteractionPrompt(id),
   activateWorldCamera:(a,shortcut)=>{pool.requestWorldCamera(a);shortcuts.push(shortcut);cues.push(2);gameUi.showInteractionPrompt(-1);},
   activatePickup:()=>{throw Error('WCM consumed the edge first');}
  });
  update.update(actor,tick);
  assert.equal(movie.names.get('p_act_cmnd_tx_000')!.v.getInt16(30,true),32);
  assert.equal(g.readDword(0x301988),1);
  assert.equal(target.u16(1370),0);
  // Primary presses show feedback without bypassing facing or the serial test.
  x.placement.heading(actor,0);
  g.word(0x80352e,32);update.update(actor,tick);assert.equal(cues.length,0);
  x.placement.heading(actor,Math.PI);
  actor.workView.setUint32(100,0x100000,true);
  update.update(actor,tick);
  assert.deepEqual(cues,[2]);assert.deepEqual(shortcuts,[false]);
  assert.equal(target.u16(1370),6);assert.equal(target.u16(36),1);assert.equal(target.u16(38),0);
  assert.equal(g.readByte(0x786615),1); // 080290 holds the hide until the intro finishes.
  target.word(36,0);
  x.placement.heading(actor,0);g.word(0x80352e,4);
  update.update(actor,tick);assert.deepEqual(shortcuts,[false,true]);assert.equal(target.u16(36),1);
  const serial=target.serial;target.serial=serial+1;
  assert.throws(()=>update.update(actor,tick),/cannot activate stale/);
  assert.equal(cues.length,2);
  target.serial=serial;pool.releaseInteractionCandidateWork();
  assert.equal(pool.lifecycle.interactionCandidate().kind,'released');
 }finally{ui.dispose();await reader.close();}
});

test('05F400 uses an available keyboard shortcut, updates the canonical selection and publishes the counter',async()=>{
 const x=await setup(),{actor,g}=x;
 const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
 x.players.player=actor;
 x.game.stock.fill(-1);
 x.game.stock[3]=5;
 actor.workView.setInt32(248,-1,true);
 const calls:string[]=[];
 const update=new NativePlayerUpdate(g,x.game,x.params,x.rng,undefined,{
  actors:x.pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
  readWeaponSelection:()=>({shortcut:2,takeWheel:()=>{throw Error('Digit shortcut does not consume wheel');}}),
  previewWeaponSelection:id=>calls.push('preview:'+id),
  playWeaponSelectionCue:()=>calls.push('cue'),
  updateWeaponCounter:(count,id)=>calls.push('count:'+count+':'+id),
 });
 update.update(actor,tick);
 assert.equal(g.readWord(0x7b9372),3);
 assert.equal(g.readWord(0x80352c)&0xf000,0x3000);
 assert.equal(actor.work[169],4);
 assert.deepEqual(calls,['cue','preview:3','count:5:3']);
});

test('05F400 wheel wraps in shortcut order, skips locked stock and reads once per unlocked tick',async()=>{
 const x=await setup(),{actor,g,game}=x;
 const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
 const selections:number[]=[],cues:number[]=[];
 let wheel=-1,reads=0;
 const update=new NativePlayerUpdate(g,game,x.params,x.rng,undefined,{
  actors:x.pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
  readWeaponSelection:()=>({shortcut:0,takeWheel:()=>{reads++;const value=wheel;wheel=0;return value;}}),
  previewWeaponSelection:id=>selections.push(id),playWeaponSelectionCue:id=>cues.push(id),updateWeaponCounter:()=>{},
 });
 x.players.player=actor;actor.workView.setInt32(248,-1,true);
 game.stock.fill(-1);game.stock[0]=-2;game.stock[1]=3;game.stock[5]=2;
 const step=(held=0,pressed=0)=>{g.word(0x80352c,held);g.word(0x80352e,pressed);update.update(actor,tick);};
 g.dword(0x7ebba0,0x800000);step();assert.equal(reads,0);
 g.dword(0x7ebba0,0);step();assert.equal(reads,1);
 assert.equal(g.readWord(0x7b9372),1);assert.equal(g.readWord(0x80352c)&0xf000,0xc000);
 wheel=-1;step();
 assert.equal(g.readWord(0x7b9372),5);
 wheel=-1;step();
 assert.equal(g.readWord(0x7b9372),0);
 wheel=1;step();
 assert.equal(g.readWord(0x7b9372),5);
 step();assert.equal(g.readWord(0x7b9372),5);
 assert.deepEqual(selections,[1,5,0,5]);assert.equal(reads,5);
 assert.deepEqual(cues,[61,61,61,61,67]);
 step(0xc000,0xc000);assert.equal(g.readWord(0x7b9372),1);
 step(0xc000);
 step(0x8000);assert.equal(g.readWord(0x7b9372),1);
 step();assert.equal(g.readWord(0x7b9372),1);
 assert.deepEqual(cues.slice(-2),[61,63]);
 assert.equal(actor.workView.getUint16(162,true),0);
 assert.equal(actor.workView.getUint16(164,true),0);
 assert.equal(actor.workView.getUint16(166,true),0);
});

test('0589F0 pauses simulation while the phase 5 task runs the Steam weapon menu PAK to selection and cancel',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),x=await setup(),{actor,g,game,pool}=x;
 const [params,flash,kotodama]=await Promise.all(['params64','FlashTexUV64','kotodama64'].map(name=>reader.bytes('data/_dat/'+name+'.bnd')));
 const ui=new NativeUiResources({worldFlags:()=>0,allocationPolicy:()=>({heapTag:29,forcePool:false}),
  resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),load:path=>reader.bytes(path,{maxBytes:64*1024*1024}),
  texture:async bytes=>{const texture=decodeNativeUiTexture(bytes);return {...texture,resource:texture};},
  releaseTexture:()=>{},occupied:()=>false});
 try{
  const hud=new NativeGameUi(ui,game,g,new NativeFlashTable(flash),()=>2);
  hud.kotodamaData=new NativeKotodamaReset(kotodama);initializeNativeUiStaticState(g);g.byte(0x7b931d,3);
  await hud.prepare();
  game.stock.fill(-1);game.stock[0]=-2;game.stock[1]=17;
  hud.initializeKotodama(0);
  const rootHud=ui.get(hud.handles[0]),label=()=>new TextDecoder().decode(rootHud.bytes.subarray(144,208)).split('\0')[0];
  const cues:number[]=[],pause:string[]=[],cue=(id:number)=>cues.push(id);
  const collision=new NativeMapCollision(collisionFixture([square(0)]),1000);
  const update=new NativePlayerUpdate(g,game,x.params,x.rng,undefined,{
   actors:pool.lifecycle,motion:new NativeModelMotion(),collision:()=>collision,
   updateWeaponCounter:(count,slot)=>hud.updateCounter(count,slot),
   readWeaponSelection:()=>({shortcut:0,takeWheel:()=>0}),playWeaponSelectionCue:cue,
   weaponMenu:{
    open:()=>hud.openWeaponMenu(cue),animationFinished:()=>hud.weaponMenuAnimationFinished(),
    preview:id=>hud.previewWeaponMenu(id),close:id=>hud.closeWeaponMenu(id,cue),
    pauseOneShot:()=>{pause.push('pause');return ()=>pause.push('resume');},
   }
  });
  x.players.player=actor;actor.workView.setInt32(248,-1,true);
  const tasks=new NativeTaskStack<unknown>(5,{});g.actionTasks={task:tasks};
  g.word(0x7b92e0,0x80);
  let held=0,edge=0,simulation=0,lastWork=0;
  const world=new NativeWorldLoop({flags:0,markerByte:0,movementDelta:0,mapAngleSpeed:0,mapAngles:Array.from({length:4},()=>({firstWord:0,secondWord:0,activeByte:0,angle:0}))},
   [{actor,active:1,update:(a,sample)=>update.update(a as typeof actor,sample)}],()=>[actor],{
    preparation:{pending:false,error:null},managerBusy:()=>false,managerPhaseEnabled:()=>true,
    managerPhase:phase=>{if(phase===3)simulation++;},
    body:()=>{},modelMotion:()=>{},actorBounds:()=>{},particleEmitters:()=>{},particleUpdate:()=>{},postEffects:()=>{},
   },g.cameraCandidates);
  const modes={dispatchPhase(phase:number){
   assert.equal(phase,5);
   update.advanceWeaponMenu(actor);
   hud.advancePlayerHud(params,false);
   lastWork=ui.advanceDisplayPass(0).length+ui.advanceDisplayPass(1).length;
  }} as unknown as NativeModeQueue;
  const root=new SteamGameRoot(world,modes,{
   sample(sample){g.dword(0x802c9c,sample.integerDelta);g.word(0x80352c,held);g.word(0x80352e,edge);},
   canSimulate:()=>!g.readWord(0x802be8),beginSimulation:()=>{},completePhase3:()=>true,completeIo:()=>{},
   prepareView:()=>{},preparePresentation:()=>{},present:()=>({gpuDraws:0}),
  });
  const step=(buttons=0,pressed=0)=>{held=buttons;edge=pressed;root.tick();};
  const until=(count:number)=>{for(let i=0;tasks.count!==count&&i<300;i++)step();assert.equal(tasks.count,count);};
  step(0,0x80);assert.equal(label(),'fl_change_in');assert.equal(tasks.count,3);
  assert.equal(g.readWord(0x802be8),2);assert.equal(simulation,1);assert.equal(lastWork>0,true);
  until(2);
  step(0xc000,0xc000);assert.equal(g.readWord(0x786658),1);
  assert.equal(label(),'fl_change_in');assert.equal(g.readWord(0x7b9372),0);
  step();assert.equal(label(),'fl_change_ok');assert.equal(tasks.count,1);
  assert.equal(g.readWord(0x7b9372),1);assert.equal(actor.attachments[2]!.u16(1370),0);
  until(0);
  assert.equal(simulation,1);assert.equal(root.frames,1);
  assert.equal(actor.attachments[2]!.u16(1370),1);assert.equal(g.readWord(0x802be8),0);
  assert.deepEqual(pause,['pause','resume']);assert.deepEqual(cues,[70,61,63,2]);
  step();assert.equal(simulation,2);assert.equal(label(),'fl_wait_0');
  step(0,0x80);until(2);step(0,0x80);
  assert.equal(label(),'fl_change_cancel');until(0);assert.equal(g.readWord(0x7b9372),1);
  assert.deepEqual(cues.slice(-3),[70,71,4]);assert.deepEqual(pause,['pause','resume','pause','resume']);
  step(0,0x80);g.word(0x802be8,6);update.releaseWeaponMenu(actor);tasks.dispose();
  assert.equal(g.readWord(0x802be8),4);assert.deepEqual(pause.slice(-2),['pause','resume']);
  hud.dispose();assert.equal(ui.textures.size,0);
 }finally{ui.dispose();await reader.close();}
});

test('BC7A0 consumes the last evaluated key across a pending request on the same body and channel',async()=>{
 const {actor,pool}=await setup(),model=actor.model!,body=actor.physics!,channel=model.channels[0]!;
 assert.equal(applyNativeActorMotion(actor,32),0);
 const keys=new Uint8Array(160),v=new DataView(keys.buffer);
 v.setUint32(0,0x61435350,true);
 v.setInt16(6,2,true);
 v.setBigUint64(32,64n,true);
 v.setBigUint64(80,112n,true);
 v.setUint16(114,4,true);
 v.setFloat32(120,1000,true);
 v.setFloat32(132,1000,true);
 v.setUint16(138,0x8004,true);
 model.psca=keys;
 model.flags|=0x10;
 model.float(120,2);
 model.float(124,3);
 body.gravity=6;
 channel.clip=1;
 new NativeModelMotion().update(model,tick);
 assert.equal(applyNativeActorMotion(actor,32),3);
 assert.equal(body.pendingMovement[0],2);
 assert.equal(body.verticalVelocity,6);
 requestNativeActorMotion(actor,2);
 assert.equal(channel.resolvedClip?.id,1);
 assert.equal(applyNativeActorMotion(actor,32),3);
 assert.equal(body.pendingMovement[0],4);
 assert.equal(pool.models[model.poolIndex],model);
 pool.releaseModel(pool.models[model.poolIndex]);
 assert.equal(channel.resolvedClip,null);
});
