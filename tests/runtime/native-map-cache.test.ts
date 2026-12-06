import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {NativeMapTable,nativeEventMapName,nativeInitialMapId,nativeMapTextureNames} from '../../src/runtime/native-map-table.ts';
import {NativeMapPublisher} from '../../src/runtime/native-map-publish.ts';
import {NativeEventFile} from '../../src/runtime/scene-data.ts';
import {prepareEventArtifact,readPreparedEvent} from '../../src/runtime/prepared-event.ts';
import {NativeMapResources} from '../../src/runtime/native-map-resources.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {NativeMapCache,initializeNativeMapCache,initializeNativeMapWorker} from '../../src/runtime/native-map-cache.ts';
import {NativeMapHost} from '../../src/runtime/native-map-host.ts';import {NativeMapTransition} from '../../src/runtime/native-map-transition.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import type {NativeScriptGlobals} from '../../src/runtime/native-script-globals.ts';import {decodeLin} from '../../src/formats/lin.ts';import {LinMachine} from '../../src/runtime/lin-machine.ts';import {syntheticLin,command as op} from '../fixtures/lin.ts';
function table(){const b=Buffer.alloc(4096);b.writeBigUInt64LE(128n,24);b.writeUInt32LE(6,32);for(let i=0;i<6;i++){const at=128+i*104,name=1024+i*64;b.writeBigUInt64LE(BigInt(name),at);b.write('mp_test_'+i+'.bnm\0',name);b.writeInt32LE(i<4?42:9,at+88);}return new NativeMapTable(b);}
function state(){const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));initializeNativeMapCache(b.mapCache);initializeNativeMapWorker(b.mapCache);return b;}
const flush=()=>new Promise<void>(r=>setImmediate(r));
test('B5170 clears deferred only, drains existing jobs and never marks unfinished worker ready',async()=>{const b=state();let finish!:(value:{id:number})=>void;const loaded:number[]=[],cache=new NativeMapCache(b.mapCache,table(),{prepare:r=>{loaded.push(r.record.id);return new Promise(resolve=>finish=resolve);}});cache.preload(1);await flush();Object.assign(b.mapCache.deferred,{id:2,slot:0,option:1});assert.equal(cache.drainForMode(),false);assert.deepEqual(b.mapCache.deferred,{id:0,slot:0,option:0});assert.equal(b.mapCache.jobs[0].busy,1);assert.equal(b.mapCache.slots[0].status,0);finish({id:1});await cache.settled();assert.equal(cache.drainForMode(),true);assert.deepEqual(loaded,[1]);assert.equal(b.mapCache.slots[0].status,0);cache.update();assert.equal(b.mapCache.slots[0].status,1);});
test('B5170 surfaces actual failed map preparation rather than waiting forever or reporting ready',async()=>{const b=state(),failure=Error('map decode failed'),cache=new NativeMapCache(b.mapCache,table(),{prepare:async()=>{throw failure;}});cache.preload(1);await cache.settled();assert.throws(()=>cache.drainForMode(),e=>e===failure);assert.equal(b.mapCache.slots[0].status,0);});
test('a group change releases old buffers only after the map worker drains',async()=>{
 const b=state();
 let finish!:(value:{id:number})=>void;
 const cache=new NativeMapCache(b.mapCache,table(),{prepare:r=>r.initial?Promise.resolve({id:r.record.id}):new Promise(resolve=>finish=resolve)});
 await cache.bootstrap(1);
 cache.preload(2);
 await flush();
 assert.throws(()=>cache.clearForGroup(),/before the worker drained/);
 assert.equal(cache.buffers[0]?.id,1);
 finish({id:2});
 await cache.settled();
 cache.clearForGroup();
 assert.deepEqual(cache.buffers,[undefined,undefined]);
 assert.deepEqual(b.mapCache.slots,[{id:-1,status:-1},{id:-1,status:-1}]);
 assert.equal(b.world.flags&0x3000000,0);
 await cache.bootstrap(4);
 assert.equal(cache.currentId(),4);
});
test('MAPS64 relocation/null names and A4300 framed scan use actual command fields',()=>{
 const t=table();assert.equal(t.record(2).geometry,'mp_test_2.bnm');assert.equal(t.record(2).overlay,null);assert.equal(t.record(2).group,42);assert.throws(()=>t.record(-1));
 t.bytes.set(Buffer.from('EV_MAP_2\0'),1800);new DataView(t.bytes.buffer,t.bytes.byteOffset,t.bytes.byteLength).setBigUint64(128+104*2+96,1800n,true);
 assert.equal(t.eventMapId('EV_MAP_2'),2);assert.equal(t.eventMapId('ev_map_2'),null);assert.equal(t.eventMapId('mp_test_2'),null);
 const b=state(),scan={work:b.game.work,flags:b.game.flags,metadata:b.scanMetadata},f=decodeLin(syntheticLin([...op(0x7000,0x70,0x21),...op(0x7021,0,5,1),...op(0x7021,0,1,0)]));assert.equal(nativeInitialMapId(f,scan),5);assert.throws(()=>nativeInitialMapId(decodeLin(syntheticLin(op(0x7025))),scan));
});
test('073690 prepares a different map while the worker is paused and preserves the active map across cancellation',async()=>{
 const b=state();let finish!:()=>void,valid=true,loads=0;
 const cache=new NativeMapCache(b.mapCache,table(),{prepare:async request=>{
  loads++;
  if(!request.initial)await new Promise<void>(resolve=>{finish=resolve;});
  return {id:request.record.id};
 }});
 await cache.bootstrap(1);cache.pauseForMode(1);
 const prior=cache.buffers[0];
 const pending=cache.prepareForEvent(2,()=>valid);
 assert.equal(cache.currentId(),1);assert.equal(cache.buffers[1],undefined);
 valid=false;finish();
 await assert.rejects(pending,/cancelled/);
 assert.equal(cache.buffers[1],undefined);assert.strictEqual(cache.buffers[0],prior);
 valid=true;const retry=cache.prepareForEvent(2,()=>valid);finish();
 const ready=await retry;
 assert.equal(ready.slot,1);assert.equal(cache.currentId(),1);assert.equal(loads,3);
 assert.strictEqual((await cache.prepareForEvent(2,()=>true)).value,ready.value);
 assert.equal(loads,3);
});
test('Steam worker inherits the other map sky while DSOMAP publishes its own background on completion',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,params,ev]=await Promise.all(['data/_dat/maps64.bnd','data/_dat/params64.bnd','data/_evt/e00_020_001.ev8'].map(path=>reader.bytes(path)));
  const table=new NativeMapTable(maps),b=state();
  const skyReads:string[]=[],released=new Set<object>();
  let hold=false,resume!:()=>void,entered!:()=>void;
  const requested=new Promise<void>(resolve=>{entered=resolve;});
  const bytes=async(path:string)=>{
   if(path.startsWith('data/_bg/')){
    skyReads.push(path);
    if(hold){entered();await new Promise<void>(resolve=>{resume=resolve;});}
   }
   return reader.bytes(path);
  };
  const resources=new NativeMapResources<object>(bytes,async name=>({file:name.file}),1000,texture=>{
   assert.ok(!released.has(texture));released.add(texture);
  },async name=>decodeBtx(await reader.bytes('data/_tex_pc/'+name)));
  const cache=new NativeMapCache(b.mapCache,table,{prepare:resources.prepare.bind(resources)});
  const publisher=new NativeMapPublisher<object>(b.memory,params,{enabled:false});
  await cache.bootstrap(187);
  const first=cache.buffers[0]!.value;
  first.overlayYaw=.5;
  publisher.publish(table.record(187),first);
  assert.equal(table.record(187).group,table.record(103).group);
  assert.ok(first.overlay?.background.packets.length);
  cache.preload(103);await cache.settled();cache.update();
  const preloaded=cache.buffers[1]!.value;
  assert.strictEqual(preloaded.overlay,first.overlay);
  assert.equal(preloaded.overlayYaw,.5);
  preloaded.overlayYaw=1;
  assert.equal(first.overlayYaw,.5);
  assert.notStrictEqual(preloaded.collision,first.collision);
  assert.deepEqual(skyReads,['data/_bg/bg05_go01_sky.bnb']);

  const name=(source:ConstructorParameters<typeof NativeEventFile>[0])=>{
   const record=new NativeEventFile(source).animationTracks().flat().find(r=>r.type==='OBJTYP_DSOMAP');
   assert.ok(record);
   return nativeEventMapName(record.data);
  };
  cache.pauseForMode(1);
  let live=true;
  hold=true;
  const cancel=publisher.prepareEventMap(cache,name(ev),()=>live);
  await requested;
  live=false;resume();
  await assert.rejects(cancel,/cancelled/);
  assert.strictEqual(publisher.active,first);
  assert.strictEqual(cache.buffers[1]!.value,preloaded);
  assert.equal(released.size,0);
  hold=false;live=true;
  await publisher.prepareEventMap(cache,name(readPreparedEvent(prepareEventArtifact(ev))),()=>live);
  const final=publisher.active!;
  assert.equal(final.id,103);assert.equal(cache.currentId(),103);
  assert.strictEqual(final.geometry,preloaded.geometry);assert.strictEqual(final.collision,preloaded.collision);
  assert.equal(final.overlayYaw,0);
  assert.ok(final.overlay?.background.packets.length);
  assert.notStrictEqual(final.overlay,first.overlay);
  assert.deepEqual(skyReads,['data/_bg/bg05_go01_sky.bnb','data/_bg/bg05_go00_sky.bnb','data/_bg/bg05_go00_sky.bnb']);
  await publisher.prepareEventMap(cache,name(ev),()=>live);
  assert.strictEqual(publisher.active,final);
  assert.equal(skyReads.length,3);
  publisher.clearForGroup();cache.clearForGroup();resources.clearForGroup();
  assert.ok([...first.overlay.textures.values(),...final.overlay.textures.values()].every(texture=>released.has(texture)));
 }finally{await reader.close();}
});
test('109A50 consumes128 packed entries including holes; B73C0 preserves prefix/suffix parameter choices',()=>{
 const b=Buffer.alloc(1024);b.writeUInt32LE(0x394d5350);b.writeBigUInt64LE(160n,128);let at=160;for(const s of ['Pname_u.tga','','Xname_uv.tga','Pname_v.tga','Xplain.tga']){b.write(s,at);at+=Buffer.byteLength(s)+1;}
 const n=nativeMapTextureNames(b);assert.deepEqual(n.map(x=>x.sourceSlot),[0,2,3,4]);assert.deepEqual(n.map(x=>[x.file,x.parameter0,x.parameter1,x.parameter2]),[['name_u.btx',0,1,0],['name_uv.btx',undefined,1,1],['name_v.btx',0,0,1],['plain.btx',undefined,0,0]]);
 b.writeBigUInt64LE(1024n,128);assert.throws(()=>nativeMapTextureNames(b),/outside/);
});
test('actual Steam map 83 prepares its BMP-authored texture in the original PSM9 slot',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const maps=new NativeMapTable(await reader.bytes('data/_dat/maps64.bnd')),record=maps.record(83);
  const texture=async (file:string)=>decodeBtx(await reader.bytes('data/_tex_pc/'+file));
  const resources=new NativeMapResources(path=>reader.bytes(path),name=>texture(name.file),1000,undefined,texture);
  const map=await resources.prepare({record,slot:0,initial:true});
  const file='mp01_st02_obj05.btx',entry=map.textures.find(texture=>texture.sourceSlot===35)!;
  assert.equal(entry.file,file);assert.equal(entry.bankSlot,35);assert.equal(entry.prefix,76);
  assert.ok(entry.resource.width>0&&entry.resource.height>0);
  assert.equal(map.geometry.names[35],file);
  assert.equal(map.geometry.textureNames.length,map.textures.length);
  for(const [slot] of map.geometry.primitives)assert.ok(map.textures.some(texture=>texture.sourceSlot===slot));
  resources.clearForGroup();assert.equal(resources.textureBank.every(slot=>slot===undefined),true);
 }finally{await reader.close();}
});
test('native map cache and worker fields alias supplied runtime memory',()=>{
 const b=state(),v=new DataView(b.memory.buffer);assert.deepEqual(b.mapCache.slots.map(s=>[s.id,s.status]),[[-1,-1],[-1,-1]]);b.mapCache.jobs[1].busy=1;assert.equal(v.getUint8(0x76b70d-0x760750),1);v.setInt16(0x7ec250-0x760750,1,true);assert.equal(b.mapCache.activeSlot,1);b.world.flags=0x2000000;assert.equal(b.mapCache.world.flags,0x2000000);
});
test('mode0 preload continues LIN; worker completion requires BAE70 before native ready publication',async()=>{
 const b=state();let done!:(v:{loaded:number})=>void;const cache=new NativeMapCache(b.mapCache,table(),{prepare:()=>new Promise(r=>done=r)}),host=new NativeMapHost(cache),vm=new LinMachine(decodeLin(syntheticLin([...op(0x7021,0,1,0),...op(0x701a,7,0,0,42),...op(0x7025)])),{work:b.game.work,flags:b.game.flags,stateOwnership:'shared',host});
 assert.equal(vm.run().event.kind,'boundary');assert.equal(b.game.work[7],42);assert.equal(cache.query(1),-2);assert.equal(cache.preload(1),-2);await flush();done({loaded:1});await cache.settled();assert.equal(cache.query(1),-2);cache.update();assert.equal(cache.query(1),0);assert.equal(b.world.flags,0x1000000);assert.equal(cache.preload(1),0);
});
test('native single deferred request is overwritten, workers remain serial across both slots',async()=>{
 const b=state(),calls:number[]=[];let release!:()=>void;const cache=new NativeMapCache(b.mapCache,table(),{prepare:async r=>{calls.push(r.record.id);if(r.record.id===1)await new Promise<void>(r=>release=r);return {id:r.record.id};}});
 cache.preload(1);await flush();cache.preload(2);cache.preload(3);cache.preload(4);assert.equal(b.mapCache.deferred.id,4);assert.deepEqual(calls,[1]);release();await cache.settled();assert.deepEqual(calls,[1,2,4]);cache.update();assert.equal(cache.query(1),0);assert.equal(cache.query(4),0);assert.equal(cache.buffers[1]!.id,4);assert.equal(b.mapCache.deferred.id,0);assert.equal(b.mapCache.jobs.some(j=>j.busy===1),false);
});
test('failed map preparation leaves native busy/slot state and never reports success',async()=>{
 const b=state(),cache=new NativeMapCache(b.mapCache,table(),{prepare:async()=>{throw Error('texture decoder failed');}});cache.preload(1);await cache.settled();assert.equal(b.mapCache.jobs[0].busy,1);assert.equal(b.mapCache.slots[0].status,0);assert.throws(()=>cache.query(1),/decoder/);assert.throws(()=>cache.update(),/decoder/);assert.equal(b.world.flags,0x2000000);
});
test('BB080 bootstrap publishes after actual preparation; cached path requires B4B90 install owner',async()=>{
 const b=state();let done!:(v:{id:number})=>void;const cache=new NativeMapCache(b.mapCache,table(),{prepare:()=>new Promise(r=>done=r)}),task=cache.bootstrap(1);assert.equal(b.mapCache.slots[0].id,-1);done({id:1});await task;assert.equal(cache.currentId(),1);assert.equal(cache.query(1),0);assert.equal(b.world.flags,0);await assert.rejects(()=>cache.bootstrap(1),/B4B90/);
});
function globals(b:ReturnType<typeof state>):NativeScriptGlobals{return {...b,scriptFlags:0,textSpeed:1,textDelay:0,resourceLoaded:1,scanLimit:8};}
test('mode2 missing scene owners blocks original command without changing active slot or flags',async()=>{
 const b=state(),cache=new NativeMapCache(b.mapCache,table(),{prepare:async()=>({ready:true})});await cache.bootstrap(1);const g=globals(b),transition=new NativeMapTransition(cache,g,b.modeState,{marker:()=>0,contextCoordinates:()=>[0,0,0],rememberScript:()=>{throw Error('not reached');}}),vm=new LinMachine(decodeLin(syntheticLin(op(0x7021,0,1,2))),{work:b.game.work,flags:b.game.flags,host:new NativeMapHost(cache,transition)});
 assert.equal(vm.step().kind,'blocked');assert.equal(vm.pc,12);assert.equal(b.world.flags,0);assert.equal(cache.currentId(),1);
});
test('mode2 scene callbacks execute once in native order, retaining100000 only across context preparation',async()=>{
 const b=state(),cache=new NativeMapCache(b.mapCache,table(),{prepare:async()=>({ready:true})});await cache.bootstrap(1);const g=globals(b),calls:string[]=[];let release!:()=>void;const transition=new NativeMapTransition(cache,g,b.modeState,{marker:()=>0,contextCoordinates:()=>[0,0,0],rememberScript:()=>{throw Error('not reached');},activate:()=>{calls.push('BB310');},borrowContext:()=>{assert.ok(b.world.flags&0x100000);calls.push('AFA80');},prepareScene:async()=>{calls.push('A5590');await new Promise<void>(r=>release=r);},popContext:()=>{calls.push('A5B30');assert.ok(b.world.flags&0x100000);},publishScene:()=>{assert.equal(b.world.flags&0x100000,0);calls.push('A5A40');}}),vm=new LinMachine(decodeLin(syntheticLin([...op(0x7021,0,1,2),...op(0x7025)])),{work:b.game.work,flags:b.game.flags,host:new NativeMapHost(cache,transition)});
 assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,12);await flush();vm.step();assert.deepEqual(calls,['BB310','AFA80','A5590']);release();await transition.settled();assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,17);assert.equal(vm.step().kind,'boundary');assert.deepEqual(calls,['BB310','AFA80','A5590','A5B30','A5A40']);
});
test('different group requests native mode flags and holds following commands until owner commit',async()=>{
 for(const flag of [0,0x800000]){const b=state(),cache=new NativeMapCache(b.mapCache,table(),{prepare:async()=>({ready:true})});await cache.bootstrap(1);b.world.flags=flag;b.modeState.mode=1;const g=globals(b),calls:unknown[]=[],transition=new NativeMapTransition(cache,g,b.modeState,{marker:()=>0,contextCoordinates:()=>[4,2,3],rememberScript:ids=>calls.push(ids),requestMode:(...args)=>{calls.push(args);}}),vm=new LinMachine(decodeLin(syntheticLin([...op(0x7021,0,4,2),...op(0x701a,6,0,0,9),...op(0x7025)])),{work:b.game.work,flags:b.game.flags,host:new NativeMapHost(cache,transition)});
 assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,17);assert.deepEqual(calls,[[4,2,3],[1,0,flag?128:132,4]]);assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,17);assert.equal(vm.work[6],0);transition.modeCommitted();assert.equal(vm.run().event.kind,'boundary');assert.equal(vm.work[6],9);}
});
