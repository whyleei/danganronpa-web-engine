import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeLin,decodeLinInstructions,prepareLinArtifact,readPreparedLin} from '../../src/formats/lin.ts';
import {NativeMapTable} from '../../src/runtime/native-map-table.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {decodeBnmMap} from '../../src/runtime/bnm-map.ts';
import {World3D} from '../../src/runtime/world3d.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';
import type {MapDrawState,MapFog,Renderer3D} from '../../src/runtime/renderer3d.ts';
import {NativeMapPublisher,decodeNativeMapMetadata} from '../../src/runtime/native-map-publish.ts';import type {PreparedNativeMap} from '../../src/runtime/native-map-resources.ts';import {NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
function fixture(){const source=Buffer.alloc(1100);source.writeUInt32LE(0x394d5350);source.writeBigUInt64LE(160n,104);source.writeUInt32LE(20,160);for(let i=16;i<20;i++){const at=164+i*28;source.writeInt16LE(i<18?1:2,at+12);source.writeInt16LE(i===16?1:i===17?2:i-11,at+14);source.writeFloatLE(i,at);}
 source.writeBigUInt64LE(800n,120);source.writeUInt32LE(3,800);for(let i=0;i<3;i++)source.fill(255,804+i*24+12,804+i*24+24);[2,3,8,5,7,8].forEach((n,j)=>source.writeFloatLE(n,828+Math.trunc(j/3)*24+j%3*4));source.writeInt8(2,840);source.writeInt8(1,864);
 const params=Buffer.alloc(5700);params.writeBigUInt64LE(64n,24);params.writeInt32LE(-123,64+5580);params.writeUInt32LE(0x12345678,64+5592);const data=Buffer.alloc(104);data.writeInt16LE(-222,18);data.writeInt32LE(250,52);data.writeUInt16LE(123,62);data.writeInt32LE(1050,72);data.writeFloatLE(180,44);data.writeUInt32LE(9,92);
 const record={id:1,geometry:'test.bnm',overlay:null,group:4,data},map={id:1,source,geometry:{},textures:[],collision:{noFloor:1000,sampleFloor:(_x:number,_y:number,_z:number,mask:number,back:boolean,out:object)=>{assert.equal(mask,0);assert.equal(back,false);return Object.assign(out,{height:2,polygon:4,mask:0xf0,surface:3,part:2});}}} as unknown as PreparedNativeMap<never>,memory=new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),v=new DataView(memory.buffer),at=(a:number)=>a-0x760750;return {source,params,record,map,memory,v,at};}
test('BB3C0 publishes shared map identity, exact globals and heading; navigation projects floors and computes costs',()=>{const {params,record,map,memory,v,at,source}=fixture(),before=source.slice(),p=new NativeMapPublisher(memory,params,{enabled:false});v.setUint32(at(0x802b54),0x10,true);v.setUint8(at(0x800891),99);p.publish(record,map);assert.equal(p.active,map);assert.deepEqual(source,before);assert.equal(v.getFloat32(at(0x802d58),true),Math.fround(-222/100));assert.equal(v.getFloat32(at(0x802d4c),true),2.5);assert.equal(v.getFloat32(at(0x802d80),true),Math.fround(-1.23));assert.equal(v.getUint32(at(0x802d8c),true),0x12345678);assert.equal(v.getUint16(at(0x7ec270),true),Math.trunc(Math.fround(Math.fround(1050/1000)*60))*32);assert.equal(p.heading,Math.fround(Math.PI));assert.equal(p.audioPresetId,9);assert.equal(v.getInt32(at(0x7ee7e0),true),3);assert.equal(v.getInt8(at(0x7fe890+4)),-2);assert.equal(v.getUint32(at(0x7fe890+60),true),0x10);assert.equal(v.getFloat32(at(0x7fe890+60+16),true),5);assert.deepEqual([...p.activeMetadata!.positions],[0,0,0,2,3,2,5,7,2]);assert.equal(v.getUint8(at(0x800891)),99);assert.equal(v.getInt8(at(0x800890)),-1);});
test('BAD40 ignores first16 markers, limits special markers and preserves raw coordinates',()=>{const {params,record,map,memory,v,at}=fixture(),p=new NativeMapPublisher(memory,params,{enabled:false});p.publish(record,map);assert.deepEqual([0x786030,0x786034,0x78623c].map(a=>v.getInt32(at(a),true)),[1,1,2]);assert.equal(v.getInt32(at(0x786038),true),16);assert.equal(v.getInt32(at(0x786138),true),17);assert.deepEqual([0x786240,0x786244].map(a=>v.getInt32(at(a),true)),[7,8]);assert.equal(v.getFloat32(at(0x786250),true),18);});
test('enabled audio and malformed native metadata never become a ready map',()=>{const {params,record,map,memory,source}=fixture(),p=new NativeMapPublisher(memory,params,{enabled:true});assert.throws(()=>p.publish(record,map),/audio preset owner/);assert.equal(p.active,null);source.writeBigUInt64LE(1099n,120);assert.throws(()=>decodeNativeMapMetadata(source),/outside/);});
test('map audio preset receives source ID and zero-frame transition',()=>{const {params,record,map,memory}=fixture(),calls:unknown[]=[];new NativeMapPublisher(memory,params,{enabled:true,applyPreset:(...args)=>{calls.push(args);}}).publish(record,map);assert.deepEqual(calls,[[9,0]]);});

test('Steam MAPS64 and all five 7044 commands publish fog for the shared PSM9 draw',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,params,...scripts]=await Promise.all([
   'data/_dat/maps64.bnd','data/_dat/params64.bnd',
   ...['e03_000_003','e05_110_000','e64_000_003'].map(name=>`data/_scr/ha/${name}.lin`),
  ].map(path=>reader.bytes(path)));
  const record=new NativeMapTable(maps).record(99),source=await reader.bytes('data/_map/'+record.geometry);
  const geometry=decodeBnmMap(source,true),collision=new NativeMapCollision(source,1000);
  const publisher=new NativeMapPublisher(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),params,{enabled:false});
  publisher.publish(record,{id:record.id,source,geometry,collision,textures:[]});
  assert.deepEqual(publisher.sampleFog(),{color:[1,1,1,1],offset:1,slope:Math.fround(-1/90)});
  const expected:MapFog[]=[
   {color:[0,5/255,20/255,1],offset:1.5,slope:-.5},
   {color:[213/255,200/255,1,180/255],offset:1,slope:-1},
   {color:[0,5/255,20/255,1],offset:1,slope:-.5},
   {color:[0,5/255,20/255,1],offset:1.25,slope:-.25},
   {color:[0,0,0,0],offset:1,slope:Math.fround(-1/70)},
  ];
  for(const prepared of [false,true]){
   const commands=scripts.flatMap(bytes=>decodeLinInstructions(prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes)).filter(c=>c.opcode===0x7044));
   assert.equal(commands.length,expected.length);
   for(const [i,c] of commands.entries()){
    assert.deepEqual(publisher.executeFog(c),{yield:false});
    assert.deepEqual(publisher.sampleFog(),expected[i]);
   }
  }

  publisher.executeFog(decodeLinInstructions(decodeLin(scripts[0])).find(c=>c.opcode===0x7044)!);
  const calls:MapDrawState[]=[],frames:MapFog[]=[];
  let id=0;
  const renderer={upload:()=>++id,begin:(_matrix:unknown,_clear:unknown,fog:MapFog)=>frames.push(fog),drawMap:(state:MapDrawState)=>calls.push(state)} as unknown as Renderer3D;
  const world=new World3D(renderer),matrix=identityMatrix();
  for(const [i,packet] of geometry.packets.entries()){
   const entry=world.add(i,world.upload(packet.geometry),matrix);
   entry.mapDraw={pass:packet.pass,twoSided:packet.twoSided,fogged:packet.fogged};entry.texture=packet.slot;
  }
  world.prepare();
  const fog=publisher.sampleFog();
  assert.equal(world.render(matrix,undefined,undefined,fog).mapDraws,22);
  assert.equal(calls.filter(c=>!c.fogged).length,3);
  assert.equal(frames[0],fog);
 }finally{await reader.close();}
});
