import {NativeMapPublisher} from '../src/runtime/native-map-publish.ts';
/** Actual-map preparation and BB3C0 metadata publication regression;
 * the enclosing LIN scenes, actor prepass and full render activation are NOT
 * executed. Map IDs are read from real7021 commands, not filename ordering. */
import assert from 'node:assert/strict';import {atomicJson,sha256} from '../src/dataset.ts';import {localCpkReader} from './local-cpk-reader.ts';
import {decodeLin,decodeLinInstructions} from '../src/formats/lin.ts';import {decodeBtx} from '../src/formats/btx.ts';import {NativeBodyFloorProbe} from '../src/runtime/native-body-floor.ts';
import {NativeMapTable,nativeInitialMapId} from '../src/runtime/native-map-table.ts';import {NativeMapCache,initializeNativeMapCache,initializeNativeMapWorker} from '../src/runtime/native-map-cache.ts';import {NativeMapResources} from '../src/runtime/native-map-resources.ts';import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../src/runtime/native-runtime-storage.ts';
const reader=await localCpkReader();
try{
 const table=new NativeMapTable(await reader.bytes('data/_dat/maps64.bnd')),binding=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));initializeNativeMapCache(binding.mapCache);initializeNativeMapWorker(binding.mapCache);const publisher=new NativeMapPublisher<ReturnType<typeof decodeBtx>>(binding.memory,await reader.bytes('data/_dat/params64.bnd'),{enabled:false});
 const resources=new NativeMapResources(path=>reader.bytes(path),async name=>decodeBtx(await reader.bytes('data/_tex_pc/'+name.file)),1000),requests:{id:number;initial:boolean;slot:number}[]=[],cache=new NativeMapCache(binding.mapCache,table,{prepare:(r:Parameters<typeof resources.prepare>[0])=>{requests.push({id:r.record.id,initial:r.initial,slot:r.slot});return resources.prepare(r);}}),maps=[];
 for(const [i,script]of ['data/_scr/ha/e00_000_000.lin','data/_scr/ha/e00_000_002.lin'].entries()){
  const file=decodeLin(await reader.bytes(script)),id=nativeInitialMapId(file,{work:binding.game.work,flags:binding.game.flags,metadata:binding.scanMetadata}),command=decodeLinInstructions(file).find(c=>c.opcode===0x7021)!;if(i===0){assert.equal(id,101);await cache.bootstrap(id);}else{assert.equal(id,157);assert.equal(cache.preload(id),1);assert.equal(cache.query(id),-2);await cache.settled();assert.equal(cache.query(id),-2);cache.update();assert.equal(cache.query(id),0);}
  const slot=cache.state.slots.findIndex(s=>s.id===id),prepared=cache.buffers[slot]!.value,probe=new NativeBodyFloorProbe(prepared.collision,0);assert.equal(probe.map,prepared.collision);assert.ok(prepared.geometry.primitives.length&&prepared.collision.faces.length&&prepared.textures.length);
  publisher.publish(table.record(id),prepared);const publishedView=new DataView(binding.memory.buffer);assert.equal(publisher.active,prepared);maps.push({publication:{heading:publisher.heading,markers:publisher.activeMetadata!.markerCount,navigation:publisher.activeMetadata!.navigationCount,publishedNavigation:publishedView.getInt32(0x7ee7e0-0x760750,true)},script,commandOffset:command.offset,id,file:table.record(id).geometry,group:table.record(id).group,slot,geometryFaces:prepared.geometry.faces,collisionFaces:prepared.collision.faces.length,draws:prepared.geometry.primitives.length,textures:prepared.textures.map(t=>({file:t.file,sourceSlot:t.sourceSlot,bankSlot:t.bankSlot,width:t.resource.width,height:t.resource.height,pixelSha256:sha256(t.resource.rgba)}))});
 }
 const loadTexture=async (file:string)=>decodeBtx(await reader.bytes('data/_tex_pc/'+file));
 const overlayMap=new NativeMapResources(path=>reader.bytes(path),name=>loadTexture(name.file),1000,undefined,loadTexture);
 const record=table.record(41),prepared=await overlayMap.prepare({record,slot:1,initial:true});
 assert.ok(prepared.overlay?.background.packets.length);
 for(const packet of prepared.overlay.background.packets)assert.ok(prepared.overlay.textures.get(packet.slot)?.rgba.length);
 publisher.publish(record,prepared);
 assert.equal(new DataView(binding.memory.buffer).getUint32(0x7ebbc0-0x760750,true)&3,3);
 const report={scope:'Actual CPK MAPS64 and two real LIN7021 selections -> BB080 bootstrap/BAF90 asynchronous preload -> BAE70 publication -> shared primary map geometry/collision and decoded BTX bindings -> BB3C0 environment/markers/navigation publication. Separate PSB7 preparation and publication. No complete scene, player, GPU/portal/full scene activation, A5590 or full109F70 compatibility claim.',sources:reader.sources,fingerprint:reader.index.fingerprint,noFloorFixture:1000,requests,maps,overlay:{id:record.id,packets:prepared.overlay.background.packets.length},textureBankUsed:resources.textureBank.filter(Boolean).length,activeMap:cache.currentId(),worldFlags:binding.world.flags,unsupported:'Empty-map inheritance, actor creation/full context activation, enabled audio preset backend and complete render passes remain gated'};
 await atomicJson('cache/verification/native-map-resource-runtime.json',report);console.log(JSON.stringify({pass:true,maps:maps.map(m=>({...m,textures:m.textures.length})),textureBankUsed:report.textureBankUsed,requests},null,2));
}finally{await reader.close();}

