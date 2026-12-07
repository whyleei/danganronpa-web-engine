import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeLin,decodeLinInstructions,prepareLinArtifact,readPreparedLin} from '../../src/formats/lin.ts';
import {NativeMapTable} from '../../src/runtime/native-map-table.ts';
import {NativeEventSoundTable,type EventSoundRequest} from '../../src/runtime/native-event-sound.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {decodeBnmMap} from '../../src/runtime/bnm-map.ts';
import {decodeBnbBackground,writeBnbTransform} from '../../src/runtime/bnb-map.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {CharacterObject} from '../../src/runtime/character-object.ts';
import {NativeActorPool} from '../../src/runtime/native-actor-pool.ts';
import {NativeCharacterResources} from '../../src/runtime/native-character-preload.ts';
import {NativeEventDataResource} from '../../src/runtime/native-event-resource.ts';
import {NativeEventTimeline} from '../../src/runtime/event-timeline.ts';
import {NativeEventScriptRegistry} from '../../src/runtime/native-event-tasks.ts';
import {prepareEventArtifact} from '../../src/runtime/prepared-event.ts';
import {World3D} from '../../src/runtime/world3d.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';
import {Renderer3D,type Geometry3D,type MapDrawState,type MapFog,type NativeModelLight,type NativeSceneLight,type SkinPose} from '../../src/runtime/renderer3d.ts';
import {NativeMapPublisher,decodeNativeMapMetadata,nativeModelLight} from '../../src/runtime/native-map-publish.ts';import {NativeMapResources,type PreparedNativeMap} from '../../src/runtime/native-map-resources.ts';import {NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
function fixture(){const source=Buffer.alloc(1100);source.writeUInt32LE(0x394d5350);source.writeBigUInt64LE(160n,104);source.writeUInt32LE(20,160);for(let i=16;i<20;i++){const at=164+i*28;source.writeInt16LE(i<18?1:2,at+12);source.writeInt16LE(i===16?1:i===17?2:i-11,at+14);source.writeFloatLE(i,at);}
 source.writeBigUInt64LE(800n,120);source.writeUInt32LE(3,800);for(let i=0;i<3;i++)source.fill(255,804+i*24+12,804+i*24+24);[2,3,8,5,7,8].forEach((n,j)=>source.writeFloatLE(n,828+Math.trunc(j/3)*24+j%3*4));source.writeInt8(2,840);source.writeInt8(1,864);
 const params=Buffer.alloc(5700);params.writeBigUInt64LE(64n,24);params.writeInt32LE(-123,64+5580);params.writeUInt32LE(0x12345678,64+5592);const data=Buffer.alloc(104);data.writeInt16LE(-222,18);data.writeInt32LE(250,52);data.writeUInt16LE(123,62);data.writeInt32LE(1050,72);data.writeFloatLE(180,44);data.writeUInt32LE(9,92);
 const record={id:1,geometry:'test.bnm',overlay:null,group:4,data},map={id:1,source,geometry:{},textures:[],collision:{noFloor:1000,sampleFloor:(_x:number,_y:number,_z:number,mask:number,back:boolean,out:object)=>{assert.equal(mask,0);assert.equal(back,false);return Object.assign(out,{height:2,polygon:4,mask:0xf0,surface:3,part:2});}}} as unknown as PreparedNativeMap<never>,memory=new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),v=new DataView(memory.buffer),at=(a:number)=>a-0x760750;return {source,params,record,map,memory,v,at};}
test('BB3C0 publishes shared map identity, exact globals and heading; navigation projects floors and computes costs',()=>{const {params,record,map,memory,v,at,source}=fixture(),before=source.slice(),p=new NativeMapPublisher(memory,params,{enabled:false});v.setUint32(at(0x802b54),0x10,true);v.setUint8(at(0x800891),99);p.publish(record,map);assert.equal(p.active,map);assert.deepEqual(source,before);assert.equal(v.getFloat32(at(0x802d58),true),Math.fround(-222/100));assert.equal(v.getFloat32(at(0x802d4c),true),2.5);assert.equal(v.getFloat32(at(0x802d80),true),Math.fround(-1.23));assert.equal(v.getUint32(at(0x802d8c),true),0x12345678);assert.equal(v.getUint16(at(0x7ec270),true),Math.trunc(Math.fround(Math.fround(1050/1000)*60))*32);assert.equal(p.heading,Math.fround(Math.PI));assert.equal(p.audioPresetId,9);assert.equal(v.getInt32(at(0x7ee7e0),true),3);assert.equal(v.getInt8(at(0x7fe890+4)),-2);assert.equal(v.getUint32(at(0x7fe890+60),true),0x10);assert.equal(v.getFloat32(at(0x7fe890+60+16),true),5);assert.deepEqual([...p.activeMetadata!.positions],[0,0,0,2,3,2,5,7,2]);assert.equal(v.getUint8(at(0x800891)),99);assert.equal(v.getInt8(at(0x800890)),-1);});
test('BAD40 ignores first16 markers, limits special markers and preserves raw coordinates',()=>{const {params,record,map,memory,v,at}=fixture(),p=new NativeMapPublisher(memory,params,{enabled:false});p.publish(record,map);assert.deepEqual([0x786030,0x786034,0x78623c].map(a=>v.getInt32(at(a),true)),[1,1,2]);assert.equal(v.getInt32(at(0x786038),true),16);assert.equal(v.getInt32(at(0x786138),true),17);assert.deepEqual([0x786240,0x786244].map(a=>v.getInt32(at(a),true)),[7,8]);assert.equal(v.getFloat32(at(0x786250),true),18);});
test('enabled audio and malformed native metadata never become a ready map',()=>{const {params,record,map,memory,source}=fixture(),p=new NativeMapPublisher(memory,params,{enabled:true});assert.throws(()=>p.publish(record,map),/audio preset owner/);assert.equal(p.active,null);source.writeBigUInt64LE(1099n,120);assert.throws(()=>decodeNativeMapMetadata(source),/outside/);});
test('map audio preset receives source ID and zero-frame transition',()=>{const {params,record,map,memory}=fixture(),calls:unknown[]=[];new NativeMapPublisher(memory,params,{enabled:true,applyPreset:(...args)=>{calls.push(args);}}).publish(record,map);assert.deepEqual(calls,[[9,0]]);});

test('Steam ambient map markers resolve positional cues and retain only the first two accepted leases',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,params,sound]=await Promise.all(['maps64','params64','sound64'].map(name=>reader.bytes('data/_dat/'+name+'.bnd')));
  const table=new NativeMapTable(maps),sounds=new NativeEventSoundTable(sound);
  const memory=new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),v=new DataView(memory.buffer),flags=0x76075c-0x760750;
  const publisher=new NativeMapPublisher(memory,params,{enabled:false});
  const requests:EventSoundRequest[]=[],paused:boolean[]=[],stopped:number[]=[];
  let rejectNext=false;
  const owner={table:sounds,mix:()=>({volume:10,pan:50}),play:(request:EventSoundRequest)=>{
   requests.push(request);const index=requests.length;
   if(rejectNext){rejectNext=false;return {accepted:false,stop:()=>assert.fail('Rejected map sound was retained')};}
   return {pause:(value:boolean)=>paused.push(value),stop:()=>stopped.push(index)};
  }};
  async function publish(id:number){
   const record=table.record(id),source=await reader.bytes('data/_map/'+record.geometry);
   publisher.publish(record,{id,source,geometry:decodeBnmMap(source,true),collision:new NativeMapCollision(source,1000),textures:[]});
  }
  await publish(4);
  v.setUint32(flags,0x2000,true);
  rejectNext=true;
  publisher.startMapSounds(owner);publisher.startMapSounds(owner);
  assert.equal(v.getUint32(flags,true),0x02002000);
  assert.deepEqual(requests,[
   {id:626,volume:10,pan:50,position:[98.52182006835938,-5.90670919418335,0]},
   {id:626,volume:10,pan:50,position:[99.709716796875,-5.90670919418335,0]},
  ]);
  publisher.pauseMapSounds(true);publisher.pauseMapSounds(false);
  assert.deepEqual(paused,[true,false]);
  publisher.stopMapSounds();publisher.stopMapSounds();
  assert.deepEqual(stopped,[2]);
  await publish(47);
  v.setUint32(flags,0x2000,true);
  publisher.startMapSounds(owner);
  assert.deepEqual(requests.slice(2).map(request=>request.id),[629,629]);
  assert.ok(requests[2].position![2]<0);
  publisher.clearForGroup();
  assert.deepEqual(stopped,[2,3,4]);
 }finally{await reader.close();}
});

test('Steam 7030/22 turns the active BNB toward both authored headings using the root clock',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,params,lin]=await Promise.all(['data/_dat/maps64.bnd','data/_dat/params64.bnd','data/_scr/ha/e42_000_000.lin'].map(path=>reader.bytes(path)));
  const record=new NativeMapTable(maps).record(100);
  const [source,sky]=await Promise.all([reader.bytes('data/_map/'+record.geometry),reader.bytes('data/_bg/'+record.overlay)]);
  const memory=new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),v=new DataView(memory.buffer),clock=0x802ca4-0x760750;
  const publisher=new NativeMapPublisher(memory,params,{enabled:false}),background=decodeBnbBackground(sky);
  assert.ok(background.packets.length);
  const geometry=decodeBnmMap(source,true),collision=new NativeMapCollision(source,1000);
  for(const file of [decodeLin(lin),readPreparedLin(prepareLinArtifact(lin))]){
   const commands=decodeLinInstructions(file).filter(c=>c.opcode===0x7030&&c.operands[1]===0x22);
   assert.deepEqual(commands.map(c=>[c.offset,...c.operands]),[[991,0,34,0,90,0,28,0,0],[1185,0,34,0,180,0,28,0,0]]);
   const map={id:100,source,geometry,collision,textures:[],overlay:{background,textures:new Map()},overlayYaw:0};
   publisher.publish(record,map);
   v.setFloat32(clock,0,true);
   assert.deepEqual(publisher.executeBackground(commands[0]),{yield:false});assert.equal(map.overlayYaw,0);
   v.setFloat32(clock,.5,true);publisher.executeBackground(commands[0]);assert.equal(map.overlayYaw,Math.fround(Math.fround(.028)*.5));
   v.setFloat32(clock,1,true);
   for(let i=0;i<60;i++)publisher.executeBackground(commands[0]);
   assert.equal(map.overlayYaw,Math.fround(Math.PI/2));
   const matrix=identityMatrix();writeBnbTransform(matrix,background.radius,[1,2,3],300,1,map.overlayYaw);
   assert.ok(Math.abs(matrix[0])<.00001&&matrix[1]>0&&matrix[4]===-matrix[1]);
   assert.deepEqual([...matrix.slice(12)],[1,2,4,1]);
   for(let i=0;i<60;i++)publisher.executeBackground(commands[1]);
   assert.equal(map.overlayYaw,Math.fround(Math.PI));
   assert.strictEqual(publisher.active?.collision,collision);
  }
 }finally{await reader.close();}
});

test('Steam LIN scales MAPS64 lighting and replaces alternate colors in the same live registers',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const bytes=(path:string)=>reader.bytes(path);
  const [maps,params,...scripts]=await Promise.all(['data/_dat/maps64.bnd','data/_dat/params64.bnd',
   'data/_scr/ha/e64_000_003.lin','data/_scr/ha/e65_001_003.lin','data/_scr/ha/e03_003_000.lin'].map(bytes));
  const table=new NativeMapTable(maps),memory=new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),v=new DataView(memory.buffer);
  const publisher=new NativeMapPublisher(memory,params,{enabled:false}),at=(address:number)=>address-0x760750;
  const packed=()=>[0x802d64,0x802d68,0x802d7c,0x802d78,0x802d48].map(address=>v.getUint32(at(address),true));
  const scales=()=>Array.from({length:5},(_,i)=>v.getUint16(at(0x7ec252)+2*i,true));
  for(const prepared of [false,true]){
   const files=scripts.map(bytes=>prepared?readPreparedLin(prepareLinArtifact(bytes)):decodeLin(bytes));
   const [first,second,event]=files.map(file=>decodeLinInstructions(file));
   for(const [commands,id] of [[first,86],[second,89]] as const){
    const map=commands.find(c=>c.opcode===0x7021)!;
    assert.deepEqual([...map.operands],[0,id,2]);
    const record=table.record(id),source=await bytes('data/_map/'+record.geometry);
    publisher.publish(record,{id,source,geometry:decodeBnmMap(source,true),collision:new NativeMapCollision(source,1000),textures:[]});
    const execute=(offset:number)=>assert.deepEqual(publisher.executeLighting(commands.find(c=>c.offset===offset)!),{yield:false});
    if(id===86){
     v.setUint32(at(0x802d48),0xa5abcdef,true);
     execute(809);
     assert.deepEqual(packed(),[0x0000a3,0xffffff,0x1e000f,0xffffff,0xa5000c4c]);
     assert.deepEqual(scales(),[255,255,255,255,255]);
     execute(1651);
     assert.deepEqual(packed(),[0x0000a3,0xffffff,0x020001,0x1c1a2c,0xa5000c4c]);
     assert.deepEqual(scales(),[255,255,255,20,20]);
     execute(809);
     assert.deepEqual(packed(),[0x0000a3,0xffffff,0x1e000f,0xffffff,0xa5000c4c]);
    }else{
     execute(328);
     assert.deepEqual(packed(),[0x151515,0x3f3f3f,0x030001,0x454242,0]);
     v.setUint32(at(0x802d78),0xa5454242,true);
     v.setUint32(at(0x802d7c),0xb7030001,true);
     execute(338);
     assert.deepEqual(packed(),[0x151515,0x3f3f3f,0xb7030001,0xa5404040,0]);
     execute(348);
     assert.deepEqual(packed(),[0x151515,0x3f3f3f,0xb7404040,0xa5404040,0]);
     assert.deepEqual(scales(),[33,33,100,33,33]);
     assert.deepEqual(publisher.sampleLighting().alternate,{diffuse:[64/255,64/255,64/255],ambient:[64/255,64/255,64/255]});
     execute(358);
     assert.deepEqual(packed(),[0x151515,0x3f3f3f,0xb70c0006,0xa5454242,0]);
     assert.deepEqual(scales(),[33,33,100,33,100]);
     assert.deepEqual(publisher.sampleLighting().alternate,{diffuse:[12/255,0,6/255],ambient:[69/255,66/255,66/255]});
    }
   }
   publisher.clearForGroup();
   assert.throws(()=>publisher.executeLighting(first.find(c=>c.offset===809)!),/environment unavailable/);
   const ambient=event.find(c=>c.offset===64)!;
   assert.deepEqual(publisher.executeLighting(ambient),{yield:false});
   assert.equal(packed()[3],0xa5505064);
   const saturated=new Uint8Array(ambient.operands);saturated.set([255,255,1,0,0,0],2);
   publisher.executeLighting({...ambient,operands:saturated});
   assert.equal(packed()[3],0xa5ffff00);
  }
 }finally{await reader.close();}
});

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
   entry.mapDraw=packet;entry.texture=packet.slot;
  }
  world.prepare();
  const fog=publisher.sampleFog();
  assert.equal(world.render(matrix,undefined,undefined,fog).mapDraws,22);
  assert.equal(calls.filter(c=>!c.fogged).length,3);
  assert.equal(frames[0],fog);
 }finally{await reader.close();}
});

test('Steam PSM9 draw uses native blend, depth and fixed-clock UV tracks',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=new NativeMapTable(await reader.bytes('data/_dat/maps64.bnd'));
  const load=(id:number)=>reader.bytes('data/_map/'+table.record(id).geometry);
  const sources=await Promise.all([9,17,58,73,101].map(load));
  const [nine,seventeen,fiftyEight,seventyThree,oneOhOne]=sources.map(source=>decodeBnmMap(source,true));
  for(const map of [nine,seventeen,fiftyEight,seventyThree,oneOhOne])assert.equal(map.unsupported,undefined);
  const opaque=fiftyEight.packets.find(packet=>packet.blend==='replace')!;
  const translucent=nine.packets.find(packet=>packet.blend==='alpha')!;
  const additive=oneOhOne.packets.find(packet=>packet.blend==='additive')!;
  assert.deepEqual([opaque.pass,opaque.depthWrite,translucent.pass,translucent.depthWrite,additive.pass,additive.depthWrite],[0,true,2,true,2,false]);
  assert.ok(additive.geometry.colors!.some((value,i)=>i%4===3&&value===Math.fround(204/255)));
  assert.equal(opaque.lit,false); // PSM9 face flag 0x2000 selects shader 25.
  assert.equal(opaque.geometry.normals,undefined);
  const source=sources[4],vertices=Number(source.readBigUInt64LE(16)),faces=Number(source.readBigUInt64LE(24));
  const normals=Number(source.readBigUInt64LE(96)),uvs=Number(source.readBigUInt64LE(40));
  const readPoint=(at:number)=>[0,4,8].map(offset=>source.readFloatLE(at+offset));
  const byVertex=new Map<string,Set<string>>();
  for(let i=0;i<source.readUInt32LE(faces);i++){
   const face=faces+4+i*44,flags=source.readUInt16LE(face+16),uv=source.readInt16LE(face+20);
   if(flags&8||uv<0)continue;
   const uvAt=uvs+4+40*uv;
   if(source[uvAt+32]>=128)continue;
   assert.equal(flags&0x2004,4);
   for(let j=0;j<(flags&0x4000?3:4);j++){
    const vertex=vertices+4+16*source.readUInt32LE(face+4*j);
    const point=readPoint(vertex).join('/');
    const n=readPoint(normals+4+12*source.readUInt16LE(vertex+12))
     .map(c=>Math.fround(Math.trunc(Math.fround(c*127))/127)).join('/');
    let values=byVertex.get(point);if(!values){values=new Set();byVertex.set(point,values);}values.add(n);
   }
  }
  assert.ok(byVertex.size>100);
  for(const {lit,geometry} of oneOhOne.packets){
   assert.equal(lit,true);
   assert.equal(geometry.normals!.length,geometry.positions.length);
   for(let i=0;i<geometry.positions.length;i+=3)
    assert.ok(byVertex.get(geometry.positions.subarray(i,i+3).join('/'))?.has(geometry.normals!.subarray(i,i+3).join('/')));
  }
  const animated=seventyThree.uvAnimation!;
  const scroll=seventyThree.packets.find(packet=>packet.track===1)!;
  assert.equal(scroll.blend,'alpha');
  assert.ok(seventyThree.packets.some(packet=>packet.track===2));
  assert.deepEqual([...animated.offsets],[0,0,0,0,0,0]);
  animated.advance(1,32);animated.advance(1,64);animated.advance(2,32);
  assert.deepEqual([...animated.offsets],[0,0,128/16384,0,0,0]);
  animated.advance(3,32);
  assert.equal(animated.offsets[2],256/16384);
  for(let frame=4;frame<=129;frame++)animated.advance(frame,32);
  assert.deepEqual([...animated.offsets.slice(4)],[0,0]);
  animated.advance(130,32);
  assert.deepEqual([...animated.offsets.slice(4)],[1/4,0]);
  seventeen.uvAnimation!.advance(1,32);
  assert.deepEqual([...seventeen.uvAnimation!.offsets],[0,0,16352/16384,16352/16384]);
  // The next key's dwell absorbs a previous negative timer.
  seventeen.uvAnimation!.advance(2,33);
  seventeen.uvAnimation!.advance(3,32);
  seventeen.uvAnimation!.advance(4,31);
  seventeen.uvAnimation!.advance(5,32);
  assert.deepEqual([...seventeen.uvAnimation!.offsets],[0,0,16288/16384,16288/16384]);

  // Pass the actual decoded packets through World3D into the WebGL state
  // adapter. Node records API arguments, without a framebuffer or GPU.
  const log:unknown[][]=[];
  const gl={
   CULL_FACE:'cull',BACK:'back',CW:'cw',CCW:'ccw',BLEND:'blend',
   FUNC_ADD:'add',SRC_ALPHA:'src',ONE_MINUS_SRC_ALPHA:'invsrc',ONE:1,ZERO:0,
   useProgram:()=>{},uniform1i:(uniform:unknown,value:number)=>log.push([uniform,value]),
   cullFace:()=>{},frontFace:()=>{},enable:(flag:string)=>log.push(['enable',flag]),
   disable:(flag:string)=>log.push(['disable',flag]),depthMask:(write:boolean)=>log.push(['depthMask',write]),
   blendEquation:()=>{},blendFuncSeparate:(...factors:unknown[])=>log.push(['blend',...factors]),
  };
  let handle=0;
  const renderer={gl,upload:()=>++handle,begin:()=>{},drawMap:Renderer3D.prototype.drawMap,
   shadowStage:'shadowStage',preserveZeroAlpha:'zeroAlpha',shadowReady:true,
   draw:(...args:unknown[])=>{log.push(['draw',args[0],...args.slice(8)]);log.push(['lighting',args[7]]);}} as unknown as Renderer3D;
  const world=new World3D(renderer),matrix=identityMatrix();
  for(const [i,packet] of [opaque,translucent,additive,scroll].entries()){
   const instance=world.add(i,world.upload(packet.geometry),matrix);
   instance.mapDraw=packet;instance.texture=packet.slot;
  }
  world.prepare();
  assert.equal(world.render(matrix,undefined,undefined,undefined,undefined,animated.offsets).mapDraws,4);
  assert.deepEqual(log.filter(op=>['blend','depthMask','draw'].includes(op[0] as string)),[
   ['draw',1,0,0],['blend','src','invsrc',1,0],['draw',2,0,0],
   ['depthMask',false],['blend','src',1,1,0],['draw',3,0,0],['depthMask',true],
   ...(scroll.depthWrite?[]:[['depthMask',false]]),
   ['blend','src','invsrc',1,0],['draw',4,animated.offsets[2],0],
   ...(scroll.depthWrite?[]:[['depthMask',true]]),
  ]);
  assert.deepEqual(log.filter(op=>op[0]==='zeroAlpha').map(op=>op[1]),[1,0,1,0,1,0,1,0]);
  assert.deepEqual(log.filter(op=>op[0]==='shadowStage').map(op=>op[1]),[2,0,2,0,2,0]);
  assert.deepEqual(log.filter(op=>op[0]==='lighting').map(op=>op[1]),
   [undefined,...Array(3).fill({bank:1,extra:[0,0,0],fogged:false})]);
 }finally{await reader.close();}
});

test('Steam layered PSM9 maps submit the authored UVs after their base faces within pass zero',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=new NativeMapTable(await reader.bytes('data/_dat/maps64.bnd'));
  const loadTexture=async(file:string)=>decodeBtx(await reader.bytes('data/_tex_pc/'+file),file);
  const resources=new NativeMapResources(path=>reader.bytes(path),name=>loadTexture(name.file),1000,undefined,loadTexture);
  for(const [id,expectedTriangles] of [[62,72],[158,230]]){
   const {source,geometry:decoded,textures}=await resources.prepare({record:table.record(id),slot:0,initial:true});
   assert.equal(decoded.unsupported,undefined);
   const v=new DataView(source.buffer,source.byteOffset,source.byteLength);
   const [verts,faces,uvs]=[16,24,40].map(at=>Number(v.getBigUint64(at,true)));
   const point=(slot:number,x:number,y:number,z:number)=>[slot,x,y,z].join('/');
   const expected=new Map<string,number>(),observed=new Map<string,number>();
   const add=(set:Map<string,number>,key:string)=>set.set(key,(set.get(key)??0)+1);
   for(let i=0;i<v.getUint32(faces,true);i++){
    const face=faces+4+44*i,flags=v.getUint16(face+16,true);
    if(flags&8)continue;
    for(const field of [22,24]){
     const layer=v.getInt16(face+field,true);
     if(layer<0)continue;
     const at=uvs+4+40*layer,slot=source[at+32],corners=flags&0x4000?3:4;
     for(let j=0;j<corners;j++){
      const xyz=verts+4+16*v.getUint32(face+4*j,true),uv=at+8*j;
      const position=point(slot,v.getFloat32(xyz,true),v.getFloat32(xyz+4,true),v.getFloat32(xyz+8,true));
      add(expected,position+'/'+v.getFloat32(uv,true)+'/'+v.getFloat32(uv+4,true));
     }
    }
   }
   const base=new Set<string>();
   const uploads:typeof decoded.packets[number]['geometry'][]=[];
   let triangles=0;
   const renderer={upload:(geometry:typeof uploads[number])=>uploads.push(geometry),begin:()=>{},
    drawMap(state:typeof decoded.packets[number],mesh:number,_matrix:Float32Array,_tint:number[],handle:number){
     if(state.pass!==0)return;
     const texture=textures.find(t=>t.bankSlot+1===handle);
     assert.ok(texture&&texture.resource.width>0&&texture.resource.height>0);
     const slot=texture.sourceSlot;
     const {positions,uvs,indices}=uploads[mesh-1];
     if(state.blend==='alpha'){
      assert.equal(state.depthWrite,true);
      triangles+=indices.length/3;
     }else assert.equal(state.blend,'replace');
     for(let n=0;n<positions.length/3;n++){
      const xyz=3*n,position=point(slot,positions[xyz],positions[xyz+1],positions[xyz+2]);
      if(state.blend==='replace')base.add(position);
      else{
       assert.ok(base.has(position),'additional UV layer was submitted before its base');
       add(observed,position+'/'+uvs![2*n]+'/'+uvs![2*n+1]);
      }
     }
    },
   } as unknown as Renderer3D;
   const world=new World3D(renderer),matrix=identityMatrix();
   for(const [i,packet] of decoded.packets.toSorted((a,b)=>a.pass-b.pass).entries()){
    const instance=world.add(i,world.upload(packet.geometry),matrix);
    instance.mapDraw=packet;instance.texture=textures.find(texture=>texture.sourceSlot===packet.slot)!.bankSlot+1;
   }
   world.prepare();
   assert.equal(world.render(matrix).mapDraws,decoded.packets.length);
   assert.equal(triangles,expectedTriangles);
   assert.deepEqual(observed,expected);
  }
 }finally{await reader.close();}
});

test('Steam EVTCOLOR drives the alternate character light bank through the shared World3D',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [maps,params,pchr,ptcl,raw]=await Promise.all([
   'data/_dat/maps64.bnd','data/_dat/params64.bnd','data/_dat/pchr64.bnd','data/_dat/ptcl64.bnd','data/_evt/e04_153_001.ev8',
  ].map(path=>reader.bytes(path)));
  const record=new NativeMapTable(maps).record(99),source=await reader.bytes('data/_map/'+record.geometry);
  const memory=new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),registers=new DataView(memory.buffer);
  const publisher=new NativeMapPublisher(memory,params,{enabled:false});
  const map={id:record.id,source,geometry:decodeBnmMap(source,true),collision:new NativeMapCollision(source,1000),textures:[]};
  const resources=new NativeCharacterResources(pchr,ptcl,{settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0},
   path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path)),async path=>reader.index.assets.some(asset=>asset.path===path),()=>{});
  try{
   await Promise.all([resources.model(1),resources.model(512)]);
   const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
    controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
    {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
   const playerModel=pool.allocateModel(1)!;
   const playerMesh=playerModel.resource!.model;
   if(!('primitives' in playerMesh))assert.fail('Expected Steam player geometry');
   assert.deepEqual(nativeModelLight(playerModel,playerMesh.primitives[0]),{bank:1,extra:[0,0,0],fogged:true});
   playerModel.dword(248,0x80000000);
   assert.equal(nativeModelLight(playerModel,playerMesh.primitives[0]),undefined);
   pool.releaseModel(playerModel);

   const model=pool.allocateModel(512)!;
   const mesh=model.resource!.model;
   if(!('primitives' in mesh))assert.fail('Expected Steam BNC character geometry');
   const index=mesh.primitives.findIndex(part=>nativeModelLight(model,part)!==undefined),part=mesh.primitives[index];
   assert.ok(part?.skin.normals?.some(n=>Math.abs(n)>.5));
   assert.equal(part.skin.normals!.length,part.positions.length);
   assert.deepEqual(nativeModelLight(model,part),{bank:1,extra:[0,0,0],fogged:true});

   // The event source changes cb12. Select that pass on the existing model
   // without relying on the story that originally spawned the model.
   model.dword(248,0xa0000000);
   model.dword(140,0x01204080);
   const light=nativeModelLight(model,part);
   assert.deepEqual(light,{bank:2,extra:[-32/255,-64/255,-128/255],fogged:false});
   model.dword(248,0xa0400000);
   assert.deepEqual(nativeModelLight(model,part)?.extra,[0,0,0]);
   model.dword(248,0x80100000);
   assert.equal(nativeModelLight(model,part),undefined);

   const uploaded:Geometry3D[]=[],frames:NativeSceneLight[]=[],calls:{light?:NativeModelLight;skin?:SkinPose}[]=[];
   const renderer={upload:(data:Geometry3D)=>uploaded.push(data),release:()=>{},
    begin:(_vp:unknown,_clear:unknown,_fog:unknown,state:NativeSceneLight)=>frames.push(state),
    draw:(_id:unknown,_matrix:unknown,_tint:unknown,_texture:unknown,skin:SkinPose,_style:unknown,_fog:unknown,work:NativeModelLight)=>calls.push({skin,light:work}),
   } as unknown as Renderer3D;
   const world=new World3D(renderer);
   const view=new CharacterObject(world,mesh,1,new Map(mesh.primitives.map(p=>[p.textureSlot,p.textureSlot])),true);
   view.prepareWorldPose((palette,matrices)=>{for(const [i,node] of palette.entries())matrices.set(mesh.bindPose[node],i*16);});
   view.instances[index].lighting=light;
   assert.equal(uploaded[index].skin?.normals,part.skin.normals);
   world.prepare();
   const traces=[];
   for(const bytes of [raw,prepareEventArtifact(raw)]){
    publisher.publish(record,map);
    const before=publisher.sampleLighting();
    const event=new NativeEventDataResource(1,0,bytes,null,new NativeEventScriptRegistry());
    await event.prepare();
    try{
     const timeline=new NativeEventTimeline(event.file,{dialogueBusy:()=>false,script:()=>{},animation(record,sample){
      if(record.type==='OBJTYP_EVTCOLOR')event.runtime.sampleColor(record,sample,registers);
     }});
     timeline.start(32,0);
     const lighting=publisher.sampleLighting();
     assert.deepEqual(lighting.alternate.ambient,[130/255,123/255,125/255]);
     assert.deepEqual(lighting.main.ambient,lighting.alternate.ambient);
     assert.deepEqual(lighting.main.diffuse,before.main.diffuse);
     assert.deepEqual(lighting.alternate.diffuse,before.alternate.diffuse);
     assert.deepEqual(lighting.direction,before.direction);
     assert.notDeepEqual(lighting.alternate.ambient,before.alternate.ambient);
     frames.length=calls.length=0;
     assert.equal(world.render(identityMatrix(),undefined,undefined,publisher.sampleFog(),lighting).skinnedDraws,mesh.primitives.length);
     assert.equal(frames[0],lighting);
     assert.equal(calls[index].light,light);
     assert.equal(calls[index].skin,view.instances[index].skin);
     traces.push(lighting);
    }finally{await event.dispose();}
   }
   assert.deepEqual(traces[0],traces[1]);
   // The original character VS clamps fog per vertex. A PSM9 draw on the
   // same program must switch back to interpolating the unclamped depth.
   const uniforms:number[]=[],shaders:string[]=[];
   const gl=new Proxy({},{get(_target,key:string){
    if(key===key.toUpperCase())return key;
    if(key.startsWith('create'))return ()=>({key});
    if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
    if(key==='getUniformLocation')return (_program:unknown,name:string)=>name;
    if(key==='shaderSource')return (_shader:unknown,source:string)=>shaders.push(source);
    if(key==='uniform1i')return (uniform:string,value:number)=>{if(uniform==='modelFogClamp')uniforms.push(value);};
    return ()=>{};
   }}) as WebGL2RenderingContext;
   const gpu=new Renderer3D(gl),matrix=identityMatrix();
   try{
    const packet=map.geometry.packets.find(packet=>packet.fogged);
    assert.ok(packet);
    model.dword(248,0x80000000);
    const fogLight=nativeModelLight(model,part);
    assert.equal(fogLight?.fogged,true);
    const skin=view.instances[index].skin;
    const characterMesh=gpu.upload(uploaded[index]),mapMesh=gpu.upload(packet.geometry);
    const texture=gpu.uploadTexture(model.resource!.textures[part.textureSlot].resource as unknown as TexImageSource);
    const fog=publisher.sampleFog();
    gpu.begin(matrix,undefined,{...fog,color:[...fog.color.slice(0,3),1] as [number,number,number,number]},traces[0]);
    gpu.draw(characterMesh,matrix,undefined,texture,skin,undefined,false,fogLight);
    gpu.drawMap(packet,mapMesh,matrix,[1,1,1,1],texture);
    gpu.draw(characterMesh,matrix,undefined,texture,skin,undefined,false,fogLight);
    assert.deepEqual(uniforms,[1,0,1]);
    assert.ok(shaders.some(s=>s.includes('if(modelFogClamp)fogDepth=clamp(fogDepth,0.0,1.0)')));
   }finally{gpu.dispose();}
   view.destroy();
   pool.releaseModel(model);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});
