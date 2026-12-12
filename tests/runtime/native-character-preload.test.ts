import test from 'node:test';import assert from 'node:assert/strict';
import {NativeCharacterPreloader,NativeCharacterResources,type NativePreloadState} from '../../src/runtime/native-character-preload.ts';import {decodeNativeEffect} from '../../src/runtime/native-effect-resource.ts';
import {createNativeCharacterWithPreloadAsync} from '../../src/runtime/native-character-spawn.ts';
import {NativeBpeRuntime,nativeBpeSpriteTracks,orderNativeParticleSprites} from '../../src/runtime/native-bpe-runtime.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';
import {Renderer3D} from '../../src/runtime/renderer3d.ts';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {NativeContextCommands} from '../../src/runtime/native-context-commands.ts';
import type {NativeScriptContexts} from '../../src/runtime/native-script-context.ts';
import type {NativeSceneTables} from '../../src/runtime/scene-data.ts';
import type {NativeLinScanState} from '../../src/runtime/native-lin-scan.ts';
const state:NativePreloadState={settingsByte:0,worldFlags:0,flag:()=>0,work22:()=>0};
function chars(){const b=Buffer.alloc(16000);b.writeBigUInt64LE(128n,24);b.writeUInt32LE(100,32);b.writeBigUInt64LE(8000n,40);b.writeUInt32LE(20,48);b.writeBigUInt64LE(9000n,56);return b;}

test('A0B80 prepares all 31 Steam typed LIN references and consumes the same commands outside prepass', {skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [characters,pchr,ptcl]=await Promise.all(['character','pchr','ptcl'].map(n=>reader.bytes('data/_dat/'+n+'64.bnd')));
  const world={flags:0x100000};
  const preloadState={...state,settingsByte:3,get worldFlags(){return world.flags;}};
  const contexts={globals:{world}} as NativeScriptContexts;
  const available=new Set(reader.index.assets.map(a=>a.path));
  const kinds=new Map<number,number>();
  for(const script of ['e53_001_001','e68_002_003','e76_000_004','e77_000_004','e77_001_004','e77_002_004']){
   const file=decodeLin(await reader.bytes('data/_scr/ha/'+script+'.lin'));
   const typed=decodeLinInstructions(file).filter(c=>c.opcode===0x703f);
   let textures=0,releases=0;
   const resources=new NativeCharacterResources(pchr,ptcl,preloadState,path=>reader.bytes(path),async path=>{
    const image=decodeBtx(await reader.bytes(path),path);textures++;return image;
   },async path=>available.has(path),()=>{releases++;});
   try{
    const preloader=new NativeCharacterPreloader(characters,resources,preloadState);
    const commands=new NativeContextCommands(contexts,{} as NativeSceneTables,{} as NativeLinScanState,
     path=>reader.bytes(path),{create:()=>{throw Error('Unexpected actor allocation');},tag:()=>{}},null);
    commands.bindCharacterPreloader(preloader);
    world.flags=0x100000;
    for(const command of typed){
     const operands=new DataView(command.operands.buffer,command.operands.byteOffset,command.operands.length);
     const id=operands.getUint16(0),kind=operands.getUint16(2);
     await commands.prepassHandlers.get(0x703f)!(command);
     if(kind===1)assert.deepEqual(preloader.trace.at(-1),{character:id,stage:'ready'});
     if(kind===3)assert.ok(resources.models.has(id));
     if(kind===4)assert.ok(resources.motions.has(id));
     kinds.set(kind,(kinds.get(kind)??0)+1);
    }
    const reads=reader.sources.length;
    world.flags=0;
    for(const command of typed)assert.deepEqual(commands.execute(command),{yield:false});
    assert.equal(reader.sources.length,reads);
   }finally{resources.dispose();}
   assert.equal(releases,textures);
  }
  assert.deepEqual([...kinds].sort(([a],[b])=>a-b).map(([kind])=>kind),[1,3,4]);
  assert.equal([...kinds.values()].reduce((sum,count)=>sum+count,0),31);
 }finally{await reader.close();}
});
test('023500 preserves model field order, selects standard banks and decodes dependency pairs as ID then type',async()=>{const b=chars(),at=128+23*72;[0,6,12,18,20,4,10,16].forEach((o,i)=>b.writeInt16LE(i+1,at+o));b.writeInt16LE(42,at+2);b.writeInt16LE(2,at+26);b.writeInt16LE(7,8000+48+2);b.writeBigUInt64LE(9200n,9000);b.writeInt16LE(42,9200);b.writeInt16LE(21,9202);b.writeInt16LE(5,9204);b.writeInt16LE(9,9206);b.writeInt16LE(3,9208);const calls:unknown[]=[],resources={motions:new Map(),model:async(id:number)=>{calls.push(['model',id]);},motion:async(id:number)=>{calls.push(['motion',id]);},effect:async(id:number)=>{calls.push(['effect',id]);}};await new NativeCharacterPreloader(b,resources,state).prepare(23);assert.deepEqual(calls,[...Array.from({length:8},(_,i)=>['model',i+1]),['motion',7],['effect',21],['model',9]]);});
test('hero bank alternatives and flag499/500 preserve native extra requests',async()=>{const b=chars();for(let bank=0;bank<20;bank++)b.writeInt16LE(100+bank,8000+bank*24+2);const calls:unknown[]=[],resources={motions:new Map(),model:async(id:number)=>{calls.push(['model',id]);},motion:async(id:number)=>{calls.push(['motion',id]);},effect:async()=>{}};await new NativeCharacterPreloader(b,resources,{...state,work22:()=>1,flag:()=>1}).prepare(1);assert.deepEqual(calls,[['motion',105],['motion',107],['model',11],['model',13],['motion',237],['motion',238],['motion',239],['model',250]]);});
test('failed typed dependency never publishes ready or remains permanently visiting',async()=>{const b=chars(),at=128+23*72;b.writeInt16LE(2,at+2);b.writeBigUInt64LE(9200n,9000);b.writeInt16LE(2,9200);b.writeInt16LE(9,9202);b.writeInt16LE(2,9204);b.writeInt16LE(27,8000+24*9+2);const resources={motions:new Map(),model:async()=>{},motion:async(id:number)=>{assert.equal(id,27);throw Error('motion absent');},effect:async()=>{}},p=new NativeCharacterPreloader(b,resources,state);for(let i=0;i<2;i++)await assert.rejects(()=>p.prepare(23),/motion absent/);assert.equal(p.trace.some(t=>t.stage==='ready'),false);});
function tables(){const p=Buffer.alloc(2048);p.writeBigUInt64LE(128n,24);p.writeUInt32LE(3,32);p.writeBigUInt64LE(900n,40);p.writeUInt32LE(1,48);for(let id=1;id<=2;id++){p.writeBigUInt64LE(BigInt(1200+id*32),128+224*id);p.write('model'+id+'.bnc',1200+id*32);p.writeBigUInt64LE(1400n,128+224*id+8);}p.write('shared.btx',1400);const ptcl=Buffer.alloc(64);ptcl.writeBigUInt64LE(40n,24);const raw=Buffer.alloc(256);raw.write('PSCa');raw[4]=1;raw.writeBigUInt64LE(128n,128);raw.writeBigUInt64LE(32n,152);return {p,ptcl,raw};}
test('simultaneous distinct models share one texture allocation; repeat model only increments model references',async()=>{const {p,ptcl,raw}=tables();let reads=0,releases=0;const r=new NativeCharacterResources(p,ptcl,state,async()=>raw,async()=>{reads++;await new Promise(r=>setImmediate(r));return {value:1};},async()=>false,()=>{releases++;});await Promise.all([r.model(1),r.model(2)]);assert.equal(reads,1);assert.equal(r.textures.get('shared.btx')!.references,2);const same=r.models.get(1);await r.model(1);assert.equal(r.models.get(1),same);assert.equal(same!.references,2);assert.equal(r.textures.get('shared.btx')!.references,2);r.dispose();assert.equal(releases,1);});
test('late texture resource is released after owner disposal and never enters cache',async()=>{const {p,ptcl,raw}=tables();let done!:(x:number)=>void,released=0;const r=new NativeCharacterResources(p,ptcl,state,async()=>raw,()=>new Promise<number>(resolve=>done=resolve),async()=>false,()=>{released++;}),task=r.model(1);const rejected=assert.rejects(task,/disposed/);await new Promise(r=>setImmediate(r));r.dispose();done(1);await rejected;assert.equal(released,1);assert.equal(r.models.size,0);assert.equal(r.textures.size,0);});
test('localized texture uses existing suffix or original fallback',async()=>{const {p,ptcl,raw}=tables();p.writeUInt32LE(0x40000,128+224+128);const paths:string[]=[];const r=new NativeCharacterResources(p,ptcl,{...state,settingsByte:3},async()=>raw,async path=>{paths.push(path);return 1;},async path=>path.endsWith('_ha.btx'),()=>{});await r.model(1);assert.deepEqual(paths,['data/_tex_pc/shared_ha.btx']);});
test('100C10 compiles float32 angles/scales without changing Buffer source, and1011E0 retains keys',()=>{const b=Buffer.alloc(8+492+10+2+8+24);b[4]=1;b[5]=1;b.writeUInt16LE(1,6);b.writeInt32LE(3,8+4);b.writeFloatLE(1,8+9*4);b.writeFloatLE(180,8+52*4);b.writeFloatLE(200,8+53*4);const at=500;b.write('SPA',at);b.writeInt16LE(1,at+6);b.writeInt16LE(1,at+8);b.writeInt16LE(1,at+10);b.writeFloatLE(9,at+20);const before=Buffer.from(b),effect=decodeNativeEffect(b),v=new DataView(effect.emitters[0].buffer);assert.deepEqual(b,before);assert.equal(v.getFloat32(52*4,true),Math.fround(Math.PI));assert.equal(v.getFloat32(53*4,true),2);assert.equal(effect.animations[0].keys[0].length,24);assert.throws(()=>decodeNativeEffect(b.subarray(0,b.length-1)),/outside/);b.writeUInt16LE(2,6);assert.throws(()=>decodeNativeEffect(b),/version/);});
test('preload branch cannot return native null before asynchronous residency completes',async()=>{let finish!:()=>void,complete=false;const p=createNativeCharacterWithPreloadAsync(0x100000,0,23,{}, {preload:()=>new Promise<void>(r=>finish=r),allocate:()=>{throw Error('wrong branch');}}).then(value=>{complete=true;return value;});await Promise.resolve();assert.equal(complete,false);finish();assert.equal(await p,null);});
test('B5790 outside1..5 follows the verified no-effect native return rather than a fake resource request',async()=>{const b=chars(),at=128+23*72;b.writeInt16LE(2,at+2);b.writeBigUInt64LE(9200n,9000);b.writeInt16LE(2,9200);b.writeInt16LE(21,9202);b.writeInt16LE(9,9204);const resources={motions:new Map(),model:async()=>{throw Error('unexpected model');},motion:async()=>{throw Error('unexpected motion');},effect:async()=>{throw Error('unexpected effect');}};const p=new NativeCharacterPreloader(b,resources,state);await p.prepare(23);assert.equal(p.trace.at(-1)!.stage,'ready');});
test('resident flags preserve permanent source bit while adding native world20 marker',async()=>{const {p,ptcl,raw}=tables();p[128+224+150]=1;const before=Buffer.from(p),r=new NativeCharacterResources(p,ptcl,{...state,worldFlags:0x20},async()=>raw,async()=>1,async()=>false,()=>{});await r.model(1);assert.equal(r.models.get(1)!.flags,7);assert.equal(r.textures.get('shared.btx')!.permanent,true);assert.deepEqual(p,before);});
test('shared BPE emitter preserves timed SPA keys, orbital movement and handle lifetimes',()=>{
 const source=Buffer.alloc(8+492+10+2+16+48);
 source[4]=source[5]=1;source.writeUInt16LE(1,6);
 source.writeUInt16LE(100,8+150);source.writeUInt16LE(8,8+154);source.writeUInt16LE(8,8+156);
 source[8+158]=1;source[8+159]=100;source.writeUInt32LE(0x801,8+176);
 source.writeFloatLE(1,8+4+8);
 source.writeFloatLE(1,8+180);source.writeFloatLE(1,8+184);
 source[8+236]=100;
 for(const key of [8+204,8+236]){
  source.writeFloatLE(100,key+8);source.writeFloatLE(100,key+12);
  for(let c=0;c<4;c++)source.writeFloatLE(128,key+16+c*4);
 }
 const spa=500;
 source.write('SPA',spa);
 source.writeUInt16LE(2,spa+6);source.writeUInt16LE(1,spa+8);source.writeUInt16LE(2,spa+10);
 source.set([0,0,8,8,0,0,1,4,8,0,8,8,0,0,2,4],spa+12);
 source.writeUInt16LE(2,spa+30);source.writeUInt16LE(1,spa+52);source.writeUInt16LE(3,spa+54);
 const runtime=new NativeBpeRuntime(NativeRandom.seeded(1)),effect={source,effect:decodeNativeEffect(source),textures:[42],flags:2,references:1};
 const emitter=runtime.start(effect,[0,0,1],0,2)!;
 const tick=()=>{runtime.advanceEmitters(32);runtime.advanceParticles(32,1);};
 tick();
 assert.equal(runtime.sprites()[0].blend,1);
 assert.ok(Math.abs(runtime.sprites()[0].position[0])<.000001);
 assert.ok(Math.abs(runtime.sprites()[0].position[1]-.012)<.000001);
 assert.notEqual(runtime.sprites()[0].angle,0);
 assert.deepEqual(runtime.sprites()[0].atlas,[1,1,6,6]);
 assert.deepEqual(runtime.sprites()[0].scale,[Math.fround(16/100),Math.fround(16/100)]);
 tick();assert.equal(runtime.sprites()[0].blend,2);
 emitter.stop();assert.equal(runtime.pools.particleCount,1);
 for(let i=0;i<99;i++)tick();
 assert.equal(runtime.pools.particleCount,0);assert.ok(emitter.alive());
 tick();assert.equal(runtime.pools.emitterCount,0);assert.equal(emitter.alive(),false);
 const noRollSource=Buffer.from(source);
 noRollSource.writeUInt32LE(1,8+176);
 noRollSource.writeFloatLE(-1,8+184);
 runtime.start({...effect,source:noRollSource,effect:decodeNativeEffect(noRollSource)},[0,0,1],0,2);
 tick();
 assert.equal(runtime.sprites()[0].angle,0);
 assert.ok(Math.abs(runtime.sprites()[0].position[1]-.002)<.010001);

 const orbiter=Buffer.from(noRollSource);
 orbiter.fill(0,8+180,8+204);
 orbiter.writeUInt32LE(6,8+4);
 orbiter.writeFloatLE(30,8+4+8);
 orbiter.writeFloatLE(2,8+4+16);
 orbiter.writeFloatLE(1,8+4+24);
 orbiter.writeFloatLE(5*180/Math.PI,8+4+32);
 const orbitalEffect={...effect,source:orbiter,effect:decodeNativeEffect(orbiter)};
 const orb=runtime.start(orbitalEffect,[1,0,0])!;
 tick();
 const position=runtime.sprites().find(s=>s.position[0]>1)!.position;
 assert.ok(Math.abs(position[0]-(1+Math.cos(.5)*.033))<.000001);
 orb.move([5,0,0],0,3);
 tick();
 const next=runtime.sprites().find(s=>s.position[0]>1)!.position;
 assert.ok(Math.abs(next[0]-(1+Math.cos(1)*.034))<.000001);
 assert.equal(next[1],0);
 runtime.retire(orbitalEffect);
 assert.equal(orb.alive(),false);
 assert.equal(runtime.pools.emitterCount,1);
 assert.equal(runtime.pools.particleCount,1);

 const aligned=Buffer.from(noRollSource);
 aligned.fill(0,8+180,8+204);
 aligned.writeUInt32LE(0x1400,8+176);
 aligned.writeFloatLE(3,8+4+8);
 const facing=new NativeBpeRuntime<number>(NativeRandom.seeded(1));
 facing.start({...effect,source:aligned,effect:decodeNativeEffect(aligned)},[0,0,1]);
 const camera={nativeViewProjection:new Float32Array([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]),logicalWidth:960,logicalHeight:544};
 facing.advanceEmitters(32);facing.advanceParticles(32,1);
 assert.throws(()=>facing.sprites(),/requires the committed camera/);
 assert.equal(facing.sprites(camera)[0].angle,Math.fround(Math.PI/2));
 assert.equal(facing.sprites(camera)[0].groundPlane,true);
 camera.nativeViewProjection[0]=0;camera.nativeViewProjection[1]=1;
 facing.advanceParticles(32,.01); // Below FE6B0's 0.1 logical pixel threshold.
 assert.equal(facing.sprites(camera)[0].angle,Math.fround(Math.PI/2));

 const following=Buffer.from(aligned);
 following.writeUInt32LE(0x61,8+176);
 const tethered=new NativeBpeRuntime<number>(NativeRandom.seeded(1));
 const tether=tethered.start({...effect,source:following,effect:decodeNativeEffect(following)},[0,0,1])!;
 tethered.advanceEmitters(32);tethered.advanceParticles(32,1);
 assert.ok(Math.abs(tethered.sprites()[0].position[0]-.003)<.000001);
 tether.move([5,6,7],0);
 assert.equal(tethered.sprites()[0].position[2],1);
 tethered.advanceEmitters(32);
 tethered.advanceParticles(32,1);
 const [x,y,z]=tethered.sprites()[0].position;
 assert.ok(Math.abs(x-5)<.000001);
 assert.ok(Math.abs(y-6.006)<.000001);
 assert.equal(z,7);
 tether.stop();tether.move([10,20,30]);
 tethered.advanceEmitters(32);tethered.advanceParticles(32,1);
 assert.equal(tethered.sprites()[0].position[2],7);
});

test('Steam BPE detaches the short trail at the movement boundary while its sprite keeps fading',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const ptcl=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(ptcl,ptcl,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   await resources.effect(11);
   const resource=resources.effects.get(11)!,track=nativeBpeSpriteTracks(resource)[2];
   assert.deepEqual([track.life,track.motionLife,track.followPosition],[[8,8],[4,4],true]);
   assert.equal(resource.textures[0],resource.textures[1]);
   assert.notEqual(resource.textures[0],resource.textures[2]);
   assert.equal(track.textureSlot,2);
   const runtime=new NativeBpeRuntime(NativeRandom.seeded(4));
   const scratch:[number,number,number]=[1,0,0];
   const emitter=runtime.start(resource,scratch)!;
   assert.throws(()=>emitter.move([999,0,0],NaN),/nonfinite emitter transform/);
   const trails=()=>runtime.sprites().filter(sprite=>sprite.color[0]===64/255&&sprite.color[1]===192/255);
   for(let frame=1;frame<=7;frame++){
    if(frame>1){scratch[0]=frame;emitter.move(scratch);}
    // An actor or bone sampler may reuse the input before FD470 runs.
    scratch[0]=100;
    runtime.advanceEmitters(32);
    runtime.advanceParticles(32,1);
    const original=trails().find(sprite=>sprite.color[3]===(8-frame)*16/255);
    assert.deepEqual(original?.position,[Math.min(3,frame),0,0]);
    assert.equal(original?.texture,resource.textures[2]);
    if(frame===1){
     const sprites=runtime.sprites();
     assert.deepEqual(orderNativeParticleSprites(sprites),[sprites[3],sprites[2],sprites[1],sprites[0]]);
    }
   }
   // The original trail disappears even though the same recipe emitted again.
   const before=trails().length;
   emitter.stop();runtime.advanceEmitters(32);runtime.advanceParticles(32,1);
   assert.equal(trails().length,before-1);
   for(let i=0;i<100&&emitter.alive();i++){runtime.advanceEmitters(32);runtime.advanceParticles(32,1);}
   assert.equal(runtime.pools.particleCount,0);assert.equal(runtime.pools.emitterCount,0);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam BPE flame sprites keep adjacent batch order and submit later batches first',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const ptcl=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(ptcl,ptcl,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   await resources.effect(98);
   await resources.effect(162);
   const resource=resources.effects.get(98)!;
   const shock=resources.effects.get(162)!;
   const runtime=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(4));
   runtime.start(resource,[0,0,0]);
   const tick=()=>{runtime.advanceEmitters(32);runtime.advanceParticles(32,1);};
   for(let i=0;i<8;i++)tick();
   const projection=identityMatrix();
   const sprites=runtime.sprites({nativeViewProjection:projection,logicalWidth:960,logicalHeight:544});
   assert.deepEqual(sprites.map(sprite=>sprite.layer),[0,0,0,0,0,0,0]);
   assert.deepEqual(sprites.map(sprite=>sprite.batchParameters),[0xff82,0xff82,0,0,0xff82,0,0xff7b]);
   assert.equal(sprites[0].texture,sprites[1].texture);
   assert.equal(sprites[2].texture,sprites[3].texture);
   assert.notEqual(sprites[0].texture,sprites[2].texture);
   const order=[6,5,4,2,3,0,1].map(i=>sprites[i]);
   assert.deepEqual(orderNativeParticleSprites(sprites),order);
   const draws:typeof resource.textures=[],alphaTest:number[]=[],depthWrites:boolean[]=[],uvs:number[]=[],wrap:string[]=[];
   const blendEquations:string[][]=[],blendFactors:string[][]=[];
   const drawRanges:number[][]=[],vertexUploads:Float32Array[]=[];
   let dynamicBuffers=0;
   const gl=new Proxy({},{get(_target,key:string){
    if(key===key.toUpperCase())return key;
    if(key.startsWith('create'))return ()=>({key});
    if(key==='getShaderParameter'||key==='getProgramParameter')return ()=>true;
    if(key==='getUniformLocation')return (_program:unknown,name:string)=>name;
    if(key==='uniform1i')return (name:string,value:number)=>{if(name==='preserveZeroAlpha')alphaTest.push(value);};
    if(key==='depthMask')return (enabled:boolean)=>depthWrites.push(enabled);
    if(key==='blendEquationSeparate')return (...equations:string[])=>blendEquations.push(equations);
    if(key==='blendFuncSeparate')return (...factors:string[])=>blendFactors.push(factors);
    if(key==='bufferData')return (_target:string,_data:unknown,usage:string)=>{if(usage==='DYNAMIC_DRAW')dynamicBuffers++;};
    if(key==='bufferSubData')return (_target:string,_offset:number,data:Float32Array,start:number,length:number)=>{
     vertexUploads.push(data.slice(start,start+length));
     for(let i=start;i<start+length;i+=17)uvs.push(data[i+3],data[i+4]);
    };
    if(key==='drawElements')return (_mode:string,count:number,_type:string,offset:number)=>drawRanges.push([count,offset]);
    if(key==='texParameteri')return (_target:string,name:string,value:string)=>{if(name.startsWith('TEXTURE_WRAP_'))wrap.push(value);};
    return ()=>{};
   }}) as WebGL2RenderingContext;
   const renderer=new Renderer3D(gl);
   try{
    const textures=new Map([...new Set([...resource.textures,...shock.textures])].map(t=>[t,renderer.uploadTexture(t as unknown as TexImageSource)]));
    assert.equal(wrap.length,textures.size*2);
    assert.ok(wrap.every(value=>value==='REPEAT'));
    renderer.begin(projection);
    depthWrites.length=0;
    assert.equal(renderer.drawParticleSprites(sprites,{yaw:0,pitch:0},texture=>{
     draws.push(texture);return textures.get(texture)!;
    }),5);
    assert.deepEqual(draws,[6,5,4,2,0].map(i=>sprites[i].texture));
    assert.deepEqual(drawRanges,[[6,0],[6,12],[6,24],[12,36],[12,60]]);
    assert.equal(renderer.drawCount,5);
    assert.equal(vertexUploads.length,1);
    assert.equal(vertexUploads[0].length,7*4*17);
    for(const [i,sprite] of order.entries()){
     const start=i*4*17;
     assert.deepEqual([...vertexUploads[0].subarray(start+5,start+9)],sprite.color.map(Math.fround));
    }
    assert.deepEqual(alphaTest,[1,0]);
    assert.deepEqual(depthWrites,[false,false,false,false,false,true]);
    // The installed assets use modes 0–2. Exercise the native mode-3 flags with the same live quad.
    renderer.drawParticleSprites([{...sprites[0],blend:3}],{yaw:0,pitch:0},texture=>textures.get(texture)!);
    assert.deepEqual(blendEquations.at(-1),['FUNC_ADD','FUNC_ADD']);
    assert.deepEqual(blendFactors.at(-1),['SRC_ALPHA','ONE_MINUS_SRC_ALPHA','ONE','ZERO']);
    runtime.retire(resource);
    runtime.start(shock,[0,0,0]);tick();
    const shockSprites=runtime.sprites({nativeViewProjection:projection,logicalWidth:960,logicalHeight:544});
    uvs.length=0;
    const shockDraws=renderer.drawParticleSprites(shockSprites,{yaw:0,pitch:0},texture=>textures.get(texture)!);
    assert.ok(shockDraws>0&&shockDraws<=shockSprites.length);
    assert.ok(uvs.includes(263/256));
    assert.equal(dynamicBuffers,1);
   }finally{renderer.dispose();}
   runtime.retire(shock);
   assert.deepEqual(runtime.sprites(),[]);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam effect 120 samples the live track floor before the next burst',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const ptcl=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(ptcl,ptcl,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   await resources.effect(120);
   const resource=resources.effects.get(120)!;
   assert.equal(nativeBpeSpriteTracks(resource)[0].axes[2].mode,5);
   for(const stop of [false,true]){
    const runtime=new NativeBpeRuntime(NativeRandom.seeded(4));
    const emitter=runtime.start(resource,[1,2,4])!;
    const tick=()=>{runtime.advanceEmitters(32);runtime.advanceParticles(32,1);};
    tick();tick();
    assert.equal(runtime.pools.particleCount,2);
    const sprites=runtime.sprites();
    assert.ok(sprites.every(sprite=>sprite.position[2]>4));
    assert.deepEqual(sprites.map(sprite=>sprite.atlas),[[33,25,14,14],[17,25,14,14]]);
    assert.ok(sprites.every(sprite=>Math.abs(sprite.scale[0]-.01098237)<1e-8&&sprite.scale[0]===sprite.scale[1]));
    if(stop)emitter.stop();
    emitter.move([1,2,100]);
    tick();
    assert.equal(runtime.pools.particleCount,stop?2:0);
    if(!stop){tick();assert.equal(runtime.pools.particleCount,2);assert.ok(runtime.sprites().every(sprite=>sprite.position[2]>100));emitter.stop();}
    for(let i=0;i<128&&emitter.alive();i++)tick();
    assert.equal(runtime.pools.particleCount,0);
    assert.equal(runtime.pools.emitterCount,0);
   }
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam charge effects integrate mode 7 toward their origin and retire spent particles',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const ptcl=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(ptcl,ptcl,{...state,settingsByte:3},path=>reader.bytes(path),
   async path=>decodeBtx(await reader.bytes(path),path),async path=>reader.index.assets.some(a=>a.path===path),()=>{});
  const camera={nativeViewProjection:identityMatrix(),logicalWidth:960,logicalHeight:544};
  const origin:[number,number,number]=[2,3,4];
  const distance=(point:readonly number[])=>Math.hypot(...point.map((n,i)=>n-origin[i]));
  try{
   for(const id of [88,153,154,155,156,161]){
    await resources.effect(id);
    const effect=resources.effects.get(id)!;
    assert.deepEqual(nativeBpeSpriteTracks(effect)[0].axes.map(axis=>axis.mode),[7,7,7]);
    const runtime=new NativeBpeRuntime(NativeRandom.seeded(5)),emitter=runtime.start(effect,origin)!;
    const tick=()=>{runtime.advanceEmitters(32);runtime.advanceParticles(32,1);return runtime.sprites(camera);};
    const first=tick(),second=tick();
    // Effect 88 starts both moving particles at once and the static sprite
    // remains when the next update exceeds the first burst's travel budget.
    if(id===88){
     assert.equal(first.length,3);
     for(let i=0;i<2;i++)assert.ok(distance(first[i].position)>distance(second[i].position));
     runtime.advanceParticles(32,25);
     assert.deepEqual(runtime.sprites(camera).map(sprite=>sprite.position),[origin]);
    }
    let maximumDistance=0;
    for(let i=0;i<80;i++)for(const sprite of tick()){
     assert.ok([...sprite.position,...sprite.color,...sprite.scale,sprite.angle].every(Number.isFinite));
     maximumDistance=Math.max(maximumDistance,distance(sprite.position));
    }
    assert.ok(maximumDistance>.1);
    emitter.stop();
    for(let i=0;i<100&&emitter.alive();i++)tick();
    assert.equal(emitter.alive(),false);
    assert.equal(runtime.pools.emitterCount,0);
    assert.equal(runtime.pools.particleCount,0);
   }
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam BPE wind flag affects linear, base-relative and finite-travel axes',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const ptcl=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(ptcl,ptcl,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   const camera={nativeViewProjection:identityMatrix(),logicalWidth:960,logicalHeight:544};
   for(const id of [88,120]){
    await resources.effect(id);
    const source=resources.effects.get(id)!;
    const authored=nativeBpeSpriteTracks(source);
    assert.ok(authored.every(track=>!track.wind));
    const modes=new Set(authored.flatMap(track=>track.axes.map(axis=>axis.mode)));
    assert.deepEqual(modes,id===88?new Set([7,0]):new Set([2,5]));
    const prepare=(wind:boolean)=>({...source,effect:{...source.effect,emitters:source.effect.emitters.map(data=>{
     const copy=Buffer.from(data);
     copy[160]=copy[174]=50;
     if(wind)copy.writeUInt32LE(copy.readUInt32LE(176)|2,176);
     return copy;
    })}});
    const create=(wind:boolean)=>{
     const runtime=new NativeBpeRuntime(NativeRandom.seeded(5)),emitter=runtime.start(prepare(wind),[2,3,4])!;
     runtime.advanceEmitters(32);
     return {runtime,emitter};
    };
    const on=create(true),off=create(false),zero=create(false);
    for(let frame=1;frame<=2;frame++){
     const drift:[number,number,number]=[.125,-.25,0];
     on.runtime.advanceParticles(32,1,drift);off.runtime.advanceParticles(32,1,drift);zero.runtime.advanceParticles(32,1);
     const moved=on.runtime.sprites(camera),unchanged=off.runtime.sprites(camera);
     assert.deepEqual(unchanged,zero.runtime.sprites(camera));
     assert.ok(moved.length);
     assert.equal(moved.length,unchanged.length);
     for(const [i,sprite] of moved.entries()){
      assert.ok(Math.abs(sprite.position[0]-unchanged[i].position[0]-frame*.625)<.00001);
      assert.ok(Math.abs(sprite.position[1]-unchanged[i].position[1]+frame*1.25)<.00001);
      assert.equal(sprite.position[2],unchanged[i].position[2]);
     }
    }
    for(const {runtime,emitter} of [on,off,zero]){
     emitter.stop();
     for(let i=0;i<256&&emitter.alive();i++){runtime.advanceEmitters(32);runtime.advanceParticles(32,1);}
     assert.equal(runtime.pools.emitterCount,0);assert.equal(runtime.pools.particleCount,0);
    }
   }
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam BPE retains the emitter slot for the sampled tail even after particles expire',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(table,table,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  const runtime=new NativeBpeRuntime(NativeRandom.seeded(5));
  const tick=()=>{runtime.advanceEmitters(32);runtime.advanceParticles(32,1);};
  const start=async(id:number)=>{
   await resources.effect(id);
   const effect=resources.effects.get(id)!;
   return {effect,handle:runtime.start(effect,[0,0,4])!};
  };
  try{
   const natural=await start(23);
   // Latest track: 2 delay frames, 10 enabled ticks and a 60-frame tail.
   for(let i=0;i<70;i++)tick();
   assert.equal(runtime.pools.particleCount,0);
   assert.equal(natural.handle.alive(),true);
   assert.equal(runtime.uses(natural.effect),true);
   tick();
   assert.equal(natural.handle.alive(),false);
   assert.equal(runtime.uses(natural.effect),false);

   const long=await start(62);tick();assert.ok(runtime.pools.particleCount>0);
   assert.deepEqual([...runtime.pools.emitterFlags.subarray(0,3)],[0,1,0]);
   long.handle.stop();
   for(let i=0;i<149;i++)tick();
   assert.equal(runtime.pools.particleCount,0);
   assert.equal(long.handle.alive(),true);
   tick();assert.equal(long.handle.alive(),false);

   const short=await start(45);tick();short.handle.stop();
   assert.deepEqual([...runtime.pools.emitterFlags.subarray(0,3)],[0,0,1]);
   for(let i=0;i<20;i++)tick();
   short.handle.stop();
   for(let i=0;i<99;i++)tick();
   assert.equal(runtime.pools.particleCount,0);
   assert.equal(short.handle.alive(),true);
   tick();assert.equal(short.handle.alive(),false);
   assert.equal(runtime.pools.emitterCount,0);

   // If teardown occurs between the two particle stages, the expired slot
   // no longer owns the effect but its unconsumed sprite still borrows it.
   const detached=await start(45);tick();detached.handle.stop();
   for(let i=0;i<100;i++)runtime.advanceEmitters(32);
   assert.equal(detached.handle.alive(),false);
   assert.ok(runtime.pools.particleCount>0);
   assert.equal(runtime.uses(detached.effect),true);
   runtime.retire(detached.effect);
   assert.equal(runtime.uses(detached.effect),false);
   assert.equal(runtime.pools.particleCount,0);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam BPE trail copies use the common cadence and freeze movement and SPA',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(table,table,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   await resources.effect(120);
   const original=resources.effects.get(120)!;
   const track=Buffer.from(original.effect.emitters[0]);
   assert.equal(nativeBpeSpriteTracks(original)[0].trail,false);
   track.writeUInt32LE(track.readUInt32LE(176)|0x80,176);
   const trail={...original,effect:{...original.effect,emitters:[track]}};
   const sourceRandom=NativeRandom.seeded(4),trailRandom=NativeRandom.seeded(4);
   const source=new NativeBpeRuntime(sourceRandom),runtime=new NativeBpeRuntime(trailRandom);
   const origin:[number,number,number]=[1,0,4];
   source.start(original,origin);runtime.start(trail,origin);
   const tick=()=>{for(const r of [source,runtime]){r.advanceEmitters(32);r.advanceParticles(32,1);}};
   tick();
   assert.equal(runtime.remainingTrailTicks,320);
   const firstCopies=source.pools.particleCount;
   assert.ok(firstCopies>0);assert.equal(runtime.pools.particleCount,2*firstCopies);
   const copy=runtime.sprites()[firstCopies];
   assert.equal(copy.position[2],origin[2]);
   assert.notDeepEqual(runtime.sprites()[0].position,copy.position);
   for(let i=0;i<9;i++){
    tick();
    const ghost=runtime.sprites().find(sprite=>sprite.position.every((value,axis)=>value===copy.position[axis]));
    assert.ok(ghost);
    assert.deepEqual(ghost.atlas,copy.atlas);
    assert.equal(runtime.pools.particleCount,source.pools.particleCount+firstCopies);
   }
   assert.equal(runtime.remainingTrailTicks,32);
   tick();
   assert.equal(runtime.remainingTrailTicks,320);
   assert.ok(runtime.pools.particleCount>source.pools.particleCount+firstCopies);
   assert.equal(trailRandom.nextUint32(),sourceRandom.nextUint32());
   runtime.retire(trail);
   assert.equal(runtime.pools.particleCount,0);assert.equal(runtime.pools.emitterCount,0);
   assert.ok(runtime.pools.particleBits.every(word=>word===0));

   // FD920 can place a new trail in a vacancy that the current scan passed.
   // It enters the render list on the next update, when that slot is visited.
   const dense=new NativeBpeRuntime(NativeRandom.seeded(4));
   const single=Buffer.from(track);single[158]=1;single[172]=0;single.writeUInt32LE(single.readUInt32LE(176)&~0x80,176);
   const plain={...original,effect:{...original.effect,emitters:[single]}};
   const removed={...plain};
   const singleTrail=Buffer.from(single);singleTrail.writeUInt32LE(singleTrail.readUInt32LE(176)|0x80,176);
   const trailing={...plain,effect:{...plain.effect,emitters:[singleTrail]}};
   for(let i=0;i<65;i++)dense.start(i===1?removed:i===64?trailing:plain,origin);
   dense.advanceEmitters(32);dense.retire(removed);
   dense.advanceParticles(32,1);
   assert.equal(dense.pools.particleBits[0],0xffffffff);
   assert.equal(dense.pools.particleCount,64);
   dense.advanceParticles(32,1);
   assert.equal(dense.pools.particleWords[1],1);
   assert.equal(dense.pools.particleCount,65);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam BPE directed axes integrate acceleration and the independent vertical increment',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(table,table,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   await resources.effect(120);
   const original=resources.effects.get(120)!,track=Buffer.from(original.effect.emitters[0]);
   track.fill(0,4,148);track.fill(0,180,204);
   track[159]=100;track[173]=0;
   for(const at of [4,52,100])track.writeUInt32LE(1,at);
   track.writeFloatLE(1000,12);track.writeFloatLE(500,20);
   track.writeFloatLE(1,28);track.writeFloatLE(1,32);
   track.writeFloatLE(20,132);
   const resource={...original,effect:{...original.effect,emitters:[track]}};
   const runtime=new NativeBpeRuntime(NativeRandom.seeded(4));
   runtime.start(resource,[2,3,4]);
   runtime.advanceEmitters(32);
   const f=Math.fround,increment=f(.02);
   runtime.advanceParticles(32,1);
   assert.deepEqual(runtime.sprites().map(s=>s.position),[[6.5,3,f(4+increment)],[6.5,3,f(4+increment)]]);
   runtime.advanceParticles(32,.5);
   assert.deepEqual(runtime.sprites().map(s=>s.position),[[9.125,3,f(f(4+increment)+increment)],[9.125,3,f(f(4+increment)+increment)]]);
   runtime.retire(resource);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam BPE inline event pause affects existing world emitters and preserves their particles',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(table,table,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   await resources.effect(120);
   const effect=resources.effects.get(120)!,random=NativeRandom.seeded(4),runtime=new NativeBpeRuntime(random);
   assert.ok(runtime.start(effect,[2,3,4]));
   runtime.advanceEmitters(32);runtime.advanceParticles(32,1);
   assert.ok(runtime.pools.particleCount>0);
   runtime.pauseExistingEmitters(true);
   assert.equal(runtime.pools.emitters[632],2);
   for(let i=0;i<240;i++){runtime.advanceEmitters(32);runtime.advanceParticles(32,1);}
   assert.equal(runtime.pools.particleCount,0);assert.equal(runtime.pools.emitterCount,1);
   assert.ok(runtime.start(effect,[6,7,8]));
   assert.equal(runtime.pools.emitters[640+632],0);
   runtime.pools.emitters[640+632]=0x40;
   runtime.pauseExistingEmitters(true);assert.equal(runtime.pools.emitters[640+632],0x40);
   runtime.pauseExistingEmitters(false);assert.equal(runtime.pools.emitters[632],0);
   assert.equal(runtime.pools.emitters[640+632],0x40);
   runtime.retire(effect);assert.equal(runtime.pools.emitterCount,0);
   assert.equal(runtime.pools.emitters[640+632],0);
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

test('Steam BPE camera-plane axes project different radii and use the native floor branches',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const table=await reader.bytes('data/_dat/ptcl64.bnd');
  const resources=new NativeCharacterResources(table,table,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async()=>true,()=>{});
  try{
   await resources.effect(120);
   const original=resources.effects.get(120)!,track=Buffer.from(original.effect.emitters[0]);
   track.fill(0,4,148);track.fill(0,180,204);
   track[159]=100;track[173]=0;
   for(const at of [4,52,100])track.writeUInt32LE(8,at);
   track.writeFloatLE(2000,60);track.writeFloatLE(1000,68);track.writeFloatLE(-1000,108);
   const origin:[number,number,number]=[2,3,4];
   const start=(flags:number,xMode=8,yMode=8)=>{
    const emitter=Buffer.from(track);emitter.writeUInt32LE(flags,176);
    emitter.writeUInt32LE(xMode,4);emitter.writeUInt32LE(yMode,52);
    const resource={...original,effect:{...original.effect,emitters:[emitter]}};
    const runtime=new NativeBpeRuntime(NativeRandom.seeded(4));
    runtime.start(resource,origin);runtime.advanceEmitters(32);
    return runtime;
   };
   const x=start(4),y=start(4),kill=start(0),sampled=start(0xc),half=start(4);
   const xOnly=start(4,8,0),yOnly=start(4,0,8);
   const wind:[number,number,number]=[0,0,0],floor=()=>assert.fail('Unexpected collision query');
   const side={yaw:-Math.PI/2,floor},ahead={yaw:0,floor};
   x.advanceParticles(32,1,wind,side);y.advanceParticles(32,1,wind,ahead);
   half.advanceParticles(16,.5,wind,side);
   xOnly.advanceParticles(32,1,wind,side);yOnly.advanceParticles(32,1,wind,ahead);
   kill.advanceParticles(32,1,wind,ahead);assert.equal(kill.pools.particleCount,0);
   const sampleCalls:number[][]=[];
   sampled.advanceParticles(32,1,wind,{yaw:0,floor:(a,b,c)=>{sampleCalls.push([a,b,c]);return 3.5;}});
   const xFirst=x.sprites(),yFirst=y.sprites(),sampledFirst=sampled.sprites(),halfFirst=half.sprites();
   assert.ok(xFirst.length);
   const near=(a:number,b:number)=>assert.ok(Math.abs(a-b)<.00001,`${a} differs from ${b}`);
   for(let i=0;i<xFirst.length;i++){
    near(xFirst[i].position[1],3);near(yFirst[i].position[0],2);
    near(yFirst[i].position[1],5);
    near(halfFirst[i].position[0]-2,.5*(xFirst[i].position[0]-2));
    assert.ok(Math.abs(xFirst[i].position[0]-2)<=2);
    assert.equal(yFirst[i].position[2],4);
    sampleCalls[i].forEach((value,axis)=>near(value,[0,yFirst[i].position[1]-3,-1][axis]));
    assert.equal(sampledFirst[i].position[2],3.5);
   }
   assert.ok(xFirst.some(sprite=>Math.abs(sprite.position[0]-2)<1.99));
   assert.ok(xOnly.sprites().every(sprite=>sprite.position[0]===2&&sprite.position[1]===5));
   assert.ok(yOnly.sprites().every(sprite=>sprite.position[0]===2&&sprite.position[1]===3));
   x.advanceParticles(32,1,wind,side);
   y.advanceParticles(32,1,wind,ahead);
   for(const [i,sprite] of x.sprites().entries())near(sprite.position[0],xFirst[i].position[0]);
   assert.ok(y.sprites().every(sprite=>sprite.position[1]===5));
  }finally{resources.dispose();}
 }finally{await reader.close();}
});

