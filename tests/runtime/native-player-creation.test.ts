import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {NativeActorPool,NativePoolActor,initializeNativeActorBounds} from '../../src/runtime/native-actor-pool.ts';
import {NativeCharacterResources,type PreparedCharacterModel} from '../../src/runtime/native-character-preload.ts';
import {NativeActorPlacement,nativeWcmPlacementWork} from '../../src/runtime/native-actor-placement.ts';import {NativePlayerCreation} from '../../src/runtime/native-player-creation.ts';import {NativeWorldLoop,type NativeWorldSystems} from '../../src/runtime/native-world-loop.ts';
import type {NativePlayerOwners} from '../../src/runtime/native-scene-lifecycle.ts';import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';import {collisionFixture,square} from '../fixtures/native-collision.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {NativeContextCommands} from '../../src/runtime/native-context-commands.ts';import type {NativeScriptContexts} from '../../src/runtime/native-script-context.ts';import type {NativeSceneTables} from '../../src/runtime/scene-data.ts';import type {NativeLinScanState} from '../../src/runtime/native-lin-scan.ts';
import {createNativePlayerFixture as fixture} from '../fixtures/native-player.ts';
import {NativePlacedEnemies,tagNativePlacedActor} from '../../src/runtime/native-character-spawn.ts';
import {NativeModelPose} from '../../src/runtime/native-model-pose.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {Renderer3D} from '../../src/runtime/renderer3d.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';

test('Steam 119900 shadow geometry reuses the committed player and attachment joint palettes',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),{players,placement}=fixture();
 try{
  const [pchr,ptcl,chars]=await Promise.all(['pchr','ptcl','character'].map(name=>reader.bytes('data/_dat/'+name+'64.bnd')));
  const state={settingsByte:0,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(pchr,ptcl,state,path=>reader.bytes(path),
   async path=>decodeBtx(await reader.bytes(path),path),async path=>reader.index.assets.some(asset=>asset.path===path),()=>{});
  const beforeState1=()=>assert.fail('Unexpected player state entry');
  const pool=new NativeActorPool(resources,players,{worldFlags:()=>0,scale:()=>1,stateExit:new Map(),
   releasePlayerAttachments:actor=>factory.releaseAttachments(actor as NativePoolActor)});
  const factory=new NativePlayerCreation(chars,pool,placement,{worldFlags:()=>0,initialPosition:()=>[0,0,0],
   modelVisibility:()=>-1,preload:beforeState1,work22:()=>0,update:beforeState1,enterState1:beforeState1,
   motionBanks:beforeState1,camera:beforeState1});
  try{
   // These are the body, animated attachments and their ordinary render recipes
   // for Steam CHARACTER 1. The factory loads the three shadow recipes.
   const characterTable=new DataView(chars.buffer,chars.byteOffset,chars.byteLength);
   const record=Number(characterTable.getBigUint64(24,true))+72;
   for(const offset of [0,6,12,18,20]){
    const id=characterTable.getInt16(record+offset,true);if(id)await resources.model(id);
   }
   const player=await factory.createCharacter(1);
   assert.ok(player?.model);
   const body=player.model,face=player.attachments[0]!.model!,hair=player.attachments[1]!.model!;
   const models=[body,face,hair],pose=new NativeModelPose(pool);
   const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
   for(const model of models){
    assert.equal(model.flags&2,2);
    pose.evaluate(model,clock);
   }
   const focus:[number,number]=[body.position[0],body.position[1]];
   const casters=pose.prepareShadowCasters(models,focus,5);
   assert.deepEqual(casters.map(caster=>caster.model),models);
   assert.deepEqual(casters.map(caster=>caster.draws.length),[9,1,3]);
   assert.equal(pose.counts.evaluations,3);
   for(const {model,draws} of casters){
    const packet=model.shadow!.resource!.model;
    assert.ok('primitives' in packet);
    for(const [i,draw] of draws.entries()){
     assert.equal(draw.primitive,packet.primitives[i]);
     const expected=new Float32Array(16*16);
     pose.renderPalette(model,draw.primitive.palette,expected);
     assert.deepEqual(draw.skin.matrices,expected);
     assert.equal(draw.skin.offsets,draw.primitive.skin.offsets);
    }
    assert.equal(model.shadow!.flags&0x1000,0);
   }
   assert.ok(casters.some(caster=>caster.draws.some(draw=>draw.primitive.flags&0x200&&draw.skin.offsets.some(Boolean))));
   // Record WebGL API submissions for the actual Steam meshes, without
   // starting a browser or substituting synthetic caster geometry.
   const calls:unknown[][]=[];
   let framebufferComplete=true;
   const gl=new Proxy({},{
    get(_target,key:string){
     if(key==='drawingBufferWidth'||key==='drawingBufferHeight')return 960;
     if(key===key.toUpperCase())return key;
     if(key.startsWith('create'))return ()=>({key});
     if(key==='getShaderParameter'||key==='getProgramParameter'||key==='isEnabled')return ()=>true;
     if(key==='getUniformLocation')return (_program:unknown,name:string)=>name;
     if(key==='checkFramebufferStatus')return ()=>framebufferComplete?'FRAMEBUFFER_COMPLETE':'FRAMEBUFFER_INCOMPLETE_ATTACHMENT';
     return (...args:unknown[])=>calls.push([key,...args]);
    }
   }) as WebGL2RenderingContext;
   const renderer=new Renderer3D(gl),matrix=identityMatrix();
   assert.equal(renderer.drawShadowMap(matrix,casters,()=>matrix),13);
   assert.equal(renderer.drawCount,13);
   assert.equal(calls.filter(op=>op[0]==='drawElements').length,13);
   assert.deepEqual(calls.filter(op=>op[0]==='uniform1i'&&op[1]==='shadowStage').map(op=>op[2]),[1,0]);
   assert.deepEqual(calls.find(op=>op[0]==='viewport')?.slice(1),[0,0,1024,1024]);
   const offsetUploads=calls.filter(op=>op[0]==='uniform3fv'&&op[1]==='offsets[0]').map(op=>op[2]);
   assert.deepEqual(offsetUploads,casters.flatMap(caster=>caster.draws.map(draw=>draw.skin.offsets)));
   assert.equal(calls.filter(op=>op[0]==='bindFramebuffer').at(-1)?.[2],null);
   calls.length=0;
   assert.equal(renderer.drawShadowMap(matrix,casters,()=>matrix),13);
   assert.equal(calls.some(op=>op[0]==='bufferData'||op[0]==='texStorage2D'),false);
   const {primitive,skin}=casters[0].draws[0];
   const radialMesh=renderer.upload({positions:primitive.positions,indices:primitive.indices,colors:primitive.colors,skin:primitive.skin});
   calls.length=0;
   renderer.drawRadialSurface(radialMesh,matrix,{center:[1,2,3],offset:20,color:[1,0,0,.5]},skin);
   assert.deepEqual(calls.find(op=>op[0]==='uniform4f'&&op[1]==='radialSurface')?.slice(2),[1,2,3,20]);
   assert.deepEqual(calls.find(op=>op[0]==='uniform2f'&&op[1]==='radialBands')?.slice(2),[540,160]);
   assert.deepEqual(calls.find(op=>op[0]==='blendFuncSeparate')?.slice(1),['SRC_ALPHA','ONE_MINUS_SRC_ALPHA','ONE','ZERO']);
   assert.deepEqual(calls.filter(op=>op[0]==='depthMask').map(op=>op[1]),[false,true]);
   assert.deepEqual(calls.filter(op=>op[0]==='uniform1i'&&op[1]==='radialEnabled').map(op=>op[2]),[1,0]);
   assert.equal(calls.filter(op=>op[0]==='drawElements').length,1);
   calls.length=0;
   renderer.drawRadialSurface(radialMesh,matrix,{center:[1,2,3],offset:-.3,color:[1,1,1,.5],bands:[.5,5.5]},skin);
   assert.deepEqual(calls.find(op=>op[0]==='uniform2f'&&op[1]==='radialBands')?.slice(2),[.5,5.5]);
   assert.equal(calls.filter(op=>op[0]==='drawElements').length,1);
   renderer.release(radialMesh);calls.length=0;
   renderer.dispose();
   assert.equal(calls.filter(op=>op[0]==='deleteVertexArray').length,13);
   for(const name of ['deleteFramebuffer','deleteRenderbuffer','deleteTexture'])
    assert.equal(calls.filter(op=>op[0]===name).length,1);
   calls.length=0;framebufferComplete=false;
   const failed=new Renderer3D(gl);
   assert.throws(()=>failed.drawShadowMap(matrix,casters,()=>matrix),/Shadow framebuffer incomplete/);
   assert.equal(failed.drawCount,0);
   for(const name of ['deleteFramebuffer','deleteRenderbuffer','deleteTexture'])
    assert.equal(calls.filter(op=>op[0]===name).length,1);
   assert.equal(calls.filter(op=>op[0]==='bindFramebuffer').at(-1)?.[2],null);
   failed.dispose();
   assert.deepEqual(pose.prepareShadowCasters(models,[focus[0]+25,focus[1]],5).map(caster=>caster.model),[face,hair]);
   face.flags|=1;hair.flags&=~2;
   assert.deepEqual(pose.prepareShadowCasters(models,focus,5).map(caster=>caster.model),[body]);
   const staleShadow=body.shadow!;
   players.player=player;
   pool.lifecycle.discardPlayer(player);
   assert.equal(pool.modelBusy[staleShadow.poolIndex],0);
   assert.deepEqual(pose.prepareShadowCasters(models,focus,5),[]);
  }finally{await resources.dispose();}
 }finally{await reader.close();}
});

test('06F1B0 expands signed WCM camera sections and restores the authored zero-range defaults',()=>{
 const record=new Uint8Array(2636),src=new DataView(record.buffer);
 [100,120,180,200].forEach((offset,index)=>{
  for(let axis=0;axis<3;axis++)src.setFloat32(offset+4*axis,10*(index+1)+axis,true);
 });
 src.setUint32(2600,3,true);
 src.setInt16(2604,-90,true);
 src.setInt16(2606,45,true);
 src.setFloat32(2628,3,true);
 const work=nativeWcmPlacementWork(record),v=new DataView(work.buffer);
 const vec=(offset:number)=>[0,4,8].map(axis=>v.getFloat32(offset+axis,true));
 assert.deepEqual(vec(32),[11,12,12]);
 assert.deepEqual(vec(44),[9,10,12]);
 assert.deepEqual([work[56],work[88],work[120]],[1,1,0]);
 assert.deepEqual(vec(60),[20,21,22]);
 assert.deepEqual(vec(72),[-90,45,0]);
 assert.equal(v.getFloat32(84,true),Math.fround(.1));
 assert.deepEqual(vec(92),[40,41,42]);
 assert.equal(v.getFloat32(116,true),3);
});

test('native free order, active head insertion, release insertion and stable identities agree',()=>{const {pool}=fixture(),a=pool.allocate(1)!,b=pool.allocate(2)!,c=pool.allocate(3)!;assert.deepEqual([a.poolIndex,b.poolIndex,c.poolIndex],[0,255,254]);assert.deepEqual([...pool.lifecycle.ordered()],[a,c,b]);pool.lifecycle.release(b);const d=pool.allocate(2)!;assert.equal(d.poolIndex,253);assert.deepEqual([...pool.lifecycle.ordered()],[a,d,c]);assert.equal(a.model!.actor,a);assert.equal(a.physics!.actor,a);assert.equal(pool.pool[0].actor,a);assert.equal(a.view.getUint16(54,true),0);});
test('BAA50 preserves row flags, independent serial, native dimensions and channel layout',()=>{const {pool}=fixture(),a=pool.allocate(1)!;assert.equal(a.flags,8193);assert.equal(a.flags8,0x4000);assert.equal(a.serial,1);assert.equal(a.stageFlags,0);assert.equal(a.word(32,0x8010),undefined);assert.equal(a.serial,1);assert.equal(a.physics!.flags,0x424);assert.equal(a.physics!.halfX,Math.fround(.25));assert.equal(a.physics!.halfY,Math.fround(.35));assert.equal(a.physics!.slopeLimit,45);assert.equal(a.physics!.maxDrop,100);assert.equal(a.model!.flags,0x13);assert.equal(a.model!.channels[0]!.u16(0),8193);assert.equal(a.model!.channels[0]!.f32(24),1);assert.equal(a.model!.i16(212),1);assert.equal(pool.jointLinks[1],2);assert.equal(pool.jointLinks[2],0x7fff);});
test('body vectors alias original offsets while filters and contact results stay distinct',()=>{const {pool}=fixture(),b=pool.allocate(1)!.physics!;b.position[1]=3;b.pendingMovement[2]=4;assert.equal(b.f32(16),3);assert.equal(b.f32(36),4);b.ignoreMask=0x0d000000;b.contactFlags=0x200b;assert.equal(b.u32(88),0x0d000000);assert.equal(b.u16(4),0x200b);b.verticalVelocity=7;assert.equal(b.f32(40),7);});
test('BA850 clears serial+52 without clearing flags+32 and returns joints/channels/body',()=>{const {pool}=fixture(),a=pool.allocate(1)!;a.stageFlags=0x8012;const model=a.model!,body=a.physics!,channel=model.channels[0]!;pool.lifecycle.release(a);assert.equal(a.serial,0);assert.equal(a.stageFlags,0x8012);assert.equal(a.flags8,0x4000);assert.equal(pool.modelBusy[model.poolIndex],0);assert.equal(pool.bodyBusy[body.poolIndex],0);assert.equal(pool.channelBusy[channel.poolIndex],0);assert.equal(pool.jointLinks[1],-1);assert.equal(pool.jointLinks[2],-1);});
test('model allocation preserves the pre-channel PSCa flag and rejects unavailable resources',()=>{
 const {pool,resources}=fixture(),resource=resources.models.get(1)!;
 resource.flags=0;assert.throws(()=>pool.allocate(1),/not resident/);assert.equal(pool.lifecycle.size,0);
 resource.flags=2;resource.source[8]=0x20;
 const actor=pool.allocate(1)!;
 assert.equal(actor.model!.u16(144)&0x100,0x100);assert.equal(actor.model!.bytes[217],0);
 pool.lifecycle.release(actor);assert.equal(pool.lifecycle.size,0);
 pool.modelBusy.fill(1);assert.equal(pool.allocate(1),null);assert.equal(pool.lifecycle.size,0);assert.equal(pool.bodyBusy.some(Boolean),false);
});
test('BCCA0 writes recovered body bounds and positive PCHR override applies only at BAA50',()=>{const {pool}=fixture(),a=pool.allocate(1)!,source=new Uint8Array(256),v=new DataView(source.buffer);source[15]=2;v.setBigUint64(24,128n,true);source[128]=source[164]=1;v.setFloat32(128+40,.4,true);v.setFloat32(128+56,.2,true);v.setFloat32(128+68,1.6,true);initializeNativeActorBounds(a,source,2);assert.equal(a.physics!.halfX,Math.fround(.8));assert.equal(a.physics!.halfY,Math.fround(.8));assert.equal(a.physics!.height,Math.fround(3.2));assert.equal(a.physics!.below,Math.fround(.4));assert.equal(a.model!.height,a.physics!.height);});
test('BCB40 modes preserve body/model identity and commit actual native floor metadata',()=>{const {pool,placement}=fixture(),a=pool.allocate(1)!,p=a.physics!.position,m=a.model!.position;placement.place(a,[5,5,1],2);assert.equal(a.physics!.position,p);assert.equal(a.model!.position,m);assert.deepEqual([...p],[5,5,0]);assert.deepEqual([...m],[5,5,0]);assert.equal(a.physics!.polygon,0);assert.equal(a.physics!.smoothedZ,0);placement.place(a,[50,50,3],2);assert.deepEqual([...p],[50,50,3]);placement.place(a,[5,5,2],0);assert.equal(a.physics!.groundHeight,2);placement.heading(a,.7);assert.equal(a.model!.heading,a.physics!.heading);});
test('022920 shares five actors, eight models and one body through attachment teardown',async()=>{const {pool,factory}=fixture(),a=(await factory.createCharacter(1))!;assert.equal(pool.lifecycle.size,5);assert.equal(pool.modelBusy.reduce((s,n)=>s+n,0),8);assert.equal(pool.bodyBusy.reduce((s,n)=>s+n,0),1);assert.deepEqual(a.attachments.map(c=>c!.model!.parent),[a.model,a.model,a.model,a.model]);assert.deepEqual(a.attachments.map(c=>c!.model!.i16(224)),[8,8,31,58]);assert.equal(a.model!.shadow!.resource!.id,5);assert.equal(a.attachments[0]!.model!.shadow!.resource!.id,7);assert.equal(a.attachments[1]!.model!.shadow!.resource!.id,6);assert.deepEqual([...a.physics!.position],[5,5,0]);assert.equal(a.physics!.maxDrop,2);factory.releaseAttachments(a);pool.lifecycle.release(a);assert.equal(pool.lifecycle.size,0);assert.equal(pool.modelBusy.some(Boolean),false);assert.equal(pool.channelBusy.some(Boolean),false);assert.equal(pool.bodyBusy.some(Boolean),false);assert.equal(pool.jointLinks.some(n=>n>=0),false);});
test('024A10 reaches mandatory060180 with original prefix and does not claim state1 or publish',async()=>{const {factory,pool,players,game}=fixture();await assert.rejects(factory.createPlayer(game),/Native060180/);const a=[...pool.lifecycle.ordered()][0] as NativePoolActor;assert.equal(a.characterId,1);assert.equal(a.stateId,0);assert.equal(a.physics!.flags,0x8424);assert.equal(a.physics!.ignoreMask,0x0d000000);assert.equal(players.player,null);assert.equal(factory.trace.at(-1)!.stage,'024A10-before-state1');});
test('missing motion-bank dependency stops before024BEA publication even after real state entry',async()=>{let entry=0;const {factory,pool,players,game}=fixture(a=>{assert.equal(a.stateId,0);entry++;});await assert.rejects(factory.createPlayer(game),/022C80/);assert.equal(entry,1);assert.equal((pool.actors[0]).stateId,1);assert.equal(players.player,null);});
test('cancelled asynchronous shadow preparation releases partial actors without allocating late models',async()=>{const {factory,pool,resources}=fixture();resources.models.delete(5);let ready!:()=>void;const gate=new Promise<void>(r=>{ready=r;}),recipe=resources.models.get(6)!;resources.model=async id=>{await gate;resources.models.set(id,{...recipe,id});};const pending=factory.createCharacter(1);assert.equal(pool.lifecycle.size,1);factory.cancel();ready();await assert.rejects(pending,/cancelled/);assert.equal(pool.lifecycle.size,0);assert.equal(pool.modelBusy.some(Boolean),false);assert.equal(pool.bodyBusy.some(Boolean),false);assert.equal(pool.jointLinks.some(n=>n>=0),false);});
test('canonical world updates use serial+52 and flags+32 over the same pool actor',async()=>{const {factory,pool,updates}=fixture();await assert.rejects(factory.createPlayer(fixture().game),/Native060180/);const a=pool.actors[0],never=()=>{throw Error('Unexpected world hook');},systems:NativeWorldSystems={preparation:{pending:false,error:null},managerBusy:()=>false,managerPhaseEnabled:()=>false,managerPhase:null,body:never,modelMotion:never,actorBounds:never,particleEmitters:never,particleUpdate:never,postEffects:never},loop=new NativeWorldLoop({flags:0,markerByte:0,movementDelta:0,mapAngleSpeed:0,mapAngles:Array.from({length:4},()=>({firstWord:0,secondWord:0,activeByte:0,angle:0}))},pool.pool,()=>pool.lifecycle.ordered(),systems,{slots:[],count:0}),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};loop.updateActors(clock);assert.deepEqual(updates,[a]);a.stageFlags|=0x10;loop.updateActors(clock);assert.equal(updates.length,1);a.stageFlags=0;a.serial=0;loop.updateActors(clock);assert.equal(updates.length,1);});
test('full native actor capacity returns null and reuses the same free owner after teardown',()=>{const {pool}=fixture();for(let i=0;i<256;i++)assert.ok(pool.allocate(1,3));assert.equal(pool.lifecycle.size,256);assert.equal(pool.allocate(1,3),null);for(const a of pool.lifecycle.ordered())pool.lifecycle.release(a);assert.equal(pool.lifecycle.size,0);assert.equal(pool.allocate(1,3),pool.actors[0]);});
test('native serial writes wrap as word values independently of the async allocation generation',()=>{const {pool}=fixture();pool.serialCounter=0xffff;const a=pool.allocate(1,3)!,b=pool.allocate(1,3)!;assert.equal(a.serial,0xffff);assert.equal(b.serial,0);assert.equal(b.allocationGeneration,1);pool.serialCounter=-1;assert.equal(pool.allocate(1,3)!.serial,0xffff);assert.equal(pool.serialCounter,1);});
test('context cancellation between construction and state entry frees the complete unpublished prefix',async()=>{const {factory,pool,game}=fixture();let current=true;const pending=factory.createPlayer(game,()=>current);current=false;await assert.rejects(pending,/cancelled/);assert.equal(pool.lifecycle.size,0);assert.equal(pool.modelBusy.some(Boolean),false);assert.equal(pool.bodyBusy.some(Boolean),false);assert.equal(pool.channelBusy.some(Boolean),false);assert.equal(pool.jointLinks.some(n=>n>=0),false);});
test('normal LIN player allocation failure releases its actor attachments and shadow models',async()=>{
 const {factory,pool,players,game}=fixture();
 await assert.rejects(factory.createPlayer(game,()=>true,true),/Native060180/);
 assert.equal(players.player,null);
 assert.equal(pool.lifecycle.size,0);
 assert.ok(!pool.modelBusy.some(Boolean)&&!pool.bodyBusy.some(Boolean)&&!pool.channelBusy.some(Boolean));
 assert.ok(!pool.jointLinks.some(n=>n>=0));
});
test('late preparation cannot overwrite a reused actor even when native serial matches again',async()=>{const {factory,pool,resources}=fixture();const recipe=resources.models.get(5)!;resources.models.delete(5);let ready!:()=>void;const gate=new Promise<void>(r=>{ready=r;});resources.model=async()=>{await gate;resources.models.set(5,recipe);};const pending=factory.createCharacter(1);pool.lifecycle.release(pool.actors[0]);pool.allocate(2);pool.serialCounter=1;const reused=pool.allocate(3)!;assert.equal(reused,pool.actors[0]);assert.equal(reused.serial,1);assert.equal(reused.allocationGeneration,2);ready();await assert.rejects(pending,/cancelled/);assert.equal(reused.model!.resource!.id,3);assert.equal(reused.model!.shadow,null);assert.equal(pool.lifecycle.size,2);assert.equal(pool.modelBusy.reduce((n,v)=>n+v,0),2);});
function commandFixture(){return new NativeContextCommands({} as NativeScriptContexts,{} as NativeSceneTables,{} as NativeLinScanState,async()=>new Uint8Array(),{create:()=>null,tag:()=>{}},null);}
test('7026 async barrier decodes three BE16 words and releases PC only after its owner completes',async()=>{const commands=commandFixture(),c={offset:89,opcode:0x7026,operands:Uint8Array.from([2,123,0,50,0,1]),nextOffset:97};let done!:()=>void;const gate=new Promise<void>(r=>{done=r;}),received:unknown[]=[];commands.bindPlayer({execute:async ids=>{received.push(ids);await gate;}});assert.deepEqual(commands.execute(c),{yield:true,nextOffset:89});assert.deepEqual(commands.execute(c),{yield:true,nextOffset:89});assert.deepEqual(received,[[635,50,1]]);done();await commands.settled();assert.deepEqual(commands.execute(c),{yield:false});assert.throws(()=>commands.bindPlayer({execute:async()=>{}}),/already bound/);});
test('7026 missing dependency remains an error at the held PC rather than a successful empty player',async()=>{const commands=commandFixture(),c={offset:89,opcode:0x7026,operands:Uint8Array.from([2,123,0,50,0,1]),nextOffset:97};commands.bindPlayer({execute:async()=>{throw Error('Native060180 unavailable');}});commands.execute(c);await commands.settled();assert.throws(()=>commands.execute(c),/Native060180/);assert.throws(()=>commands.execute(c),/Native060180/);});

test('placed enemy shares the canonical body and channels and rolls back a failed bank bind',async()=>{
 const {factory,pool,pchr,players,resources}=fixture(),map=new NativeMapCollision(collisionFixture([square(0)]),1000);
 const placement=new NativeActorPlacement(()=>map,()=>0,()=>0);
 const chars=new Uint8Array(640),cv=new DataView(chars.buffer),row=128+72*5;
 cv.setBigUint64(24,128n,true);cv.setBigUint64(40,576n,true);cv.setUint32(48,1,true);cv.setInt16(row+2,6,true);cv.setInt16(578,1,true);
 // Fixture's creator reuses its resident CHARACTER body and shadow, returning
 // the real pooled actor. This test isolates placement registration and rollback.
 const create=factory.createCharacter.bind(factory);
 factory.createCharacter=async(_id,current,discard)=>create(1,current,discard);
 const recipe=new DataView(pchr.buffer);
 recipe.setUint32(128+224+128,0x1004,true);recipe.setUint32(128+224+132,0,true);
 const tuning=new Uint8Array(360),tv=new DataView(tuning.buffer);
 tv.setBigUint64(24,128n,true);tv.setUint32(32,1,true);tv.setInt16(132,87,true);
 const tables={characterByName:()=>({id:5})} as unknown as NativeSceneTables;
 const record=new Uint8Array(3152),rv=new DataView(record.buffer);
 record[2560]=65;rv.setFloat32(80,5,true);rv.setFloat32(84,5,true);rv.setFloat32(88,1,true);
 const owner=new NativePlacedEnemies(factory,{placement,tables,characters:chars,loadTuning:async()=>tuning,collision:()=>map,current:()=>true});
 await assert.rejects(owner.create(record,2),/BA6E0 motion not resident/);
 assert.equal(players.controllerCount,0);assert.equal(pool.lifecycle.size,0);assert.equal(pool.channelBusy.some(Boolean),false);
 const source=new Uint8Array(200),mv=new DataView(source.buffer);
 mv.setBigUint64(128,144n,true);
 resources.motions.set(1,{id:1,source,motion:{} as never,flags:2,references:1});
 const actor=(await owner.create(record,2)) as NativePoolActor;
 tagNativePlacedActor(actor,634,2,1);
 assert.equal(pool.lifecycle.placedCount,1);assert.equal(players.controllers[0]?.actor,actor);
 assert.equal(actor.model!.actor,actor);assert.equal(actor.physics!.actor,actor);
 assert.equal(actor.eventPlacement,record);assert.equal(actor.stateId,3);
 assert.equal(actor.workView.getInt16(82,true),87);assert.equal(actor.u16(56),634);
 assert.equal(actor.model!.motionSet!.banks[0]?.id,1);assert.ok(actor.model!.channels[1]);
 assert.deepEqual([...actor.physics!.position],[5,5,0]);
 pool.lifecycle.releaseController(0);
 assert.equal(actor.eventPlacement,null);assert.equal(pool.lifecycle.placedCount,0);assert.equal(pool.lifecycle.size,0);
 assert.equal(pool.modelBusy.some(Boolean),false);assert.equal(pool.bodyBusy.some(Boolean),false);assert.equal(pool.channelBusy.some(Boolean),false);
});
