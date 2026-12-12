import test from 'node:test';import assert from 'node:assert/strict';
import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';import {syntheticLin,command as op} from '../fixtures/lin.ts';
import {NativeScriptContexts} from '../../src/runtime/native-script-context.ts';import {NativeScenePrepass,NATIVE_PREPASS_OPCODES} from '../../src/runtime/native-scene-prepass.ts';import {ScriptSession,ScriptTransitionHost} from '../../src/runtime/script-host.ts';import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES,initializeNativeScriptStorage} from '../../src/runtime/native-runtime-storage.ts';import {NativeRandom} from '../../src/runtime/native-random.ts';
import {NativeActorLifecycle,resetNativeParticlePools,type NativePlayerOwners} from '../../src/runtime/native-scene-lifecycle.ts';import type {NativeWorldActor} from '../../src/runtime/native-world-state.ts';import {publishNativeSceneSnapshot} from '../../src/runtime/native-scene-bindings.ts';
import {NativeEventDataResource} from '../../src/runtime/native-event-resource.ts';import {registerNativeEventCallbacks} from '../../src/runtime/native-event-callbacks.ts';
import {spawnNativeEventCharacters,spawnNativeEventCharactersAsync} from '../../src/runtime/native-event-tasks.ts';import {createNativePlacedCharacter} from '../../src/runtime/native-character-spawn.ts';import {WorldScriptRunner} from '../../src/runtime/world-script-runner.ts';
import {createNativeCharacterWithPreload} from '../../src/runtime/native-character-spawn.ts';
import {prepareNativePlayerPrepass} from '../../src/runtime/native-player-prepass.ts';
import {LinMachine} from '../../src/runtime/lin-machine.ts';
import {prepareEventArtifact,readPreparedEvent} from '../../src/runtime/prepared-event.ts';
function fixture(commands:number[]){const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));initializeNativeScriptStorage(b.scriptGlobals);const bytes=syntheticLin(commands),file=decodeLin(bytes),host=new ScriptTransitionHost({globals:b.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(0),records:new Uint8Array(0)})) as never}),g=host.bindGlobals({...b,gameFlags:b.game.gameFlags,random:NativeRandom.seeded(0)});host.commit([4,2,3],file);const ctx=new NativeScriptContexts(host,g,async()=>bytes);ctx.attachCurrent(file);const scan={work:b.game.work,flags:b.game.flags,nativeGlobals:g,metadata:b.scanMetadata};return {b,g,host,ctx,scan,file};}
test('borrowed contexts share EV resources with owned ancestor and never dispose them on borrowed pop',async()=>{const {ctx,host,g}=fixture(op(0x7025));g.world.flags=0x100000;let prepare=0,dispose=0;const ev={flags:0,prepare:async()=>{prepare++;},dispose:()=>{dispose++;}};ctx.pc=ctx.file.bytecodeEnd;ctx.borrow(ctx.file.bytecodeOffset);await ctx.loadEvent(634,async()=>ev);assert.equal(host.depth,6);assert.equal(ctx.borrowed,true);assert.equal(ctx.events[0].resource,ctx.eventsAt(7)[0].resource);assert.equal(prepare,1);g.scriptFlags|=0x4000;await ctx.pop();assert.equal(dispose,0);assert.equal(ctx.pc,ctx.file.bytecodeEnd);assert.equal(g.scriptFlags&0x4000,0);await ctx.pop();assert.equal(dispose,1);assert.equal(host.depth,8);});
test('switch execution borrows the canonical VM and returns to the parent PC without releasing it',async()=>{
 const {ctx,file,scan,host}=fixture(op(0x7025));
 const adapter={execute:()=>undefined},machine=new LinMachine(file,scan);
 let released=0;
 ctx.bindExecution(machine,adapter,()=>released++);
 ctx.borrowExecution(file.bytecodeEnd,file.bytecodeOffset);
 assert.equal(host.depth,6);
 assert.equal(ctx.pc,file.bytecodeOffset);
 assert.equal(ctx.execution?.machine,machine);
 ctx.popBorrowedExecution();
 assert.equal(host.depth,7);
 assert.equal(ctx.pc,file.bytecodeEnd);
 assert.equal(ctx.execution?.machine,machine);
 assert.equal(released,0);
 await ctx.pop();
 assert.equal(released,1);
});
test('7011 resumes the canonical parent PC after A8450 rewinds it',async()=>{
 const {b,g,ctx,file,host,scan}=fixture([...op(0x7023,0,7),...op(0x701b,0,8),...op(0x7024,51,2),...op(0x7018,0,8),...op(0x7011)]);
 const childEntry=decodeLinInstructions(file).at(-1)!.offset;
 const session=new ScriptSession(file,{work:b.game.work,flags:b.game.flags,nativeGlobals:g,entryOffset:childEntry},host,async()=>file);
 session.machine.enterBorrowed(childEntry);
 const resource=new NativeEventDataResource(7,4,rect());
 await ctx.loadEvent(7,async()=>resource,(event,depth)=>{registerNativeEventCallbacks(ctx,event,resource,scan,depth);});
 assert.equal(ctx.pc,childEntry);assert.equal(ctx.pcAt(7),file.bytecodeOffset);
 assert.equal(session.update()?.kind,'yield');
 assert.equal(host.depth,7);assert.equal(session.machine.pc,file.bytecodeOffset);
 assert.equal(ctx.pc,file.bytecodeOffset);assert.equal(ctx.callbacks.length,1);
 await ctx.pop();assert.equal(resource.ready,false);
});
test('owned pop waits for pending IO before disposing resources',async()=>{const {ctx,host}=fixture(op(0x7025));let finish!:()=>void,disposed=false;await ctx.loadEvent(1,async()=>({flags:0,prepare:async()=>{},dispose:()=>{disposed=true;}}));ctx.setPendingIo(new Promise<void>(r=>finish=r));const task=ctx.pop();assert.equal(host.depth,8);assert.equal(disposed,false);finish();await task;assert.equal(disposed,true);});
test('event slot4 capacity, duplicate identity and missing callback owners are explicit',async()=>{const {ctx,g}=fixture(op(0x7025));let calls=0;const create=async()=>{calls++;return {flags:0,prepare:async()=>{},dispose:()=>{}};};for(let i=1;i<=4;i++)await ctx.loadEvent(i,create);await ctx.loadEvent(2,create);assert.equal(calls,4);await assert.rejects(()=>ctx.loadEvent(5,create),/capacity4/);const f=fixture(op(0x7025));f.g.world.flags=0x100000;await assert.rejects(()=>f.ctx.loadEvent(1,async()=>({flags:4,prepare:async()=>{},dispose:()=>{}})),/A8450/);assert.equal(g.world.flags,0);});
test('A5590 uses native opcode pass order and reloads owned context, preserving party',async()=>{const commands=[...op(0x7030,0,0x1f,0,2,0,0,0,0),...op(0x7027,0,1,1),...op(0x7022,0,1),...op(0x7025)],{ctx,b,scan,host}=fixture(commands),calls:number[]=[];b.game.nativeBoot.playerModelId=9;b.game.chaserSlots.set([7,8]);const handlers=new Map([0x7022,0x7027].map(n=>[n,()=>{assert.equal(b.game.nativeBoot.playerModelId,5);calls.push(n);}] as const));const pre=new NativeScenePrepass(ctx,b.game,scan,{handlers});await pre.run();assert.deepEqual(calls,[0x7022,0x7027]);assert.equal(NATIVE_PREPASS_OPCODES.length,16);assert.equal(b.game.nativeBoot.playerModelId,9);assert.deepEqual([...b.game.chaserSlots],[7,8]);assert.equal(host.depth,7);assert.equal(ctx.pc,ctx.file.bytecodeOffset);assert.deepEqual(ctx.coordinates,[4,2,3]);});
test('A5590 stops at missing handler and retains native prefix effects',async()=>{const {ctx,b,scan}=fixture([...op(0x7030,0,0x1f,0,2,0,0,0,0),...op(0x7027,0,1,1),...op(0x7025)]);await assert.rejects(()=>new NativeScenePrepass(ctx,b.game,scan,{handlers:new Map()}).run(),/7027/);assert.equal(b.game.nativeBoot.playerModelId,5);assert.equal(ctx.host.depth,7);});
test('A5590 world100 skips player initialization but world100000 forces command placement',async()=>{for(const flags of [0x100,0x100100]){const {ctx,b,g,scan}=fixture([...op(0x7026,0,2,0,3,0,4),...op(0x7025)]),calls:unknown[]=[];g.world.flags=flags;await new NativeScenePrepass(ctx,b.game,scan,{handlers:new Map(),player:ids=>{calls.push(ids);}}).run();assert.deepEqual(calls,flags&0x100000?[[2,3,4]]:[]);assert.deepEqual(b.game.placementCoordinates,[0,0,0]);}});
test('A5590 selector14 resolves EV from second argument and group from third',async()=>{const {ctx,b,g,scan}=fixture([...op(0x7030,0,0x14,0,99,0,7,0,13),...op(0x7025)]);g.world.flags=0x100000;await ctx.loadEvent(7,async()=>({flags:0,prepare:async()=>{},dispose:()=>{}}));const seen:unknown[]=[];await new NativeScenePrepass(ctx,b.game,scan,{handlers:new Map(),characters:(e,group)=>{seen.push([e.id,group]);}}).run();assert.deepEqual(seen,[[7,13]]);});
test('A5590 reserves one song gauge, rolls back a failed load, and A3130 releases it',async()=>{
 const {ctx,b,g,scan}=fixture([0,1,0,2].flatMap(value=>op(0x7030,0,0x39,0,value,0,0,0,0)).concat(op(0x7025)));
 let starts=0;
 const prepass=new NativeScenePrepass(ctx,b.game,scan,{handlers:new Map(),prepareSongGauge:async()=>{
  assert.equal(g.scriptFlags&0x800000,0x800000);
  if(++starts===1)throw Error('atlas failed');
 }});
 await assert.rejects(prepass.run(),/atlas failed/);
 assert.equal(g.scriptFlags&0x800000,0);
 await prepass.run();
 assert.equal(starts,2);
 assert.equal(g.scriptFlags&0x800000,0x800000);
 const calls:number[]=[];
 const unexpected=()=>assert.fail('Unexpected resource owner');
 await ctx.clearForMode({texture:unexpected,ui:unexpected,io:unexpected,call:a=>{calls.push(a);},mode:1,modeFlags:0});
 assert.equal(calls.filter(a=>a===0xf2020).length,1);
 assert.equal(g.scriptFlags&0x800000,0);
});
function players():NativePlayerOwners{return {player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:1};}
const actor=(id:number):NativeWorldActor=>({id,flags:15,flags8:9,stageFlags:4,model:null,physics:null});
test('BA850 releases same shared actor and circular nodes without skipping neighbors',()=>{const actors=[actor(1),actor(2),actor(3)],active=new Uint8Array([1,1,1]),order:number[]=[],lifecycle=new NativeActorLifecycle(active,actors.map((actor,poolIndex)=>({actor,poolIndex,stateId:0,work:{pooled:false,dispose:()=>{order.push(poolIndex);}}})),players(),{stateExit:new Map()});for(const a of lifecycle.ordered())lifecycle.release(a);assert.deepEqual(order,[0,1,2]);assert.equal(lifecycle.size,0);assert.deepEqual([...active],[0,0,0]);assert.ok(actors.every(a=>a.id===0&&a.flags===0&&a.stageFlags===0&&a.flags8===9));});
test('live model release owner is required before actor is cleared',()=>{const a=actor(1);a.model={flags:0,position:[0,0,0],groundHeight:0,height:1,scaleZ:1,parent:null};const l=new NativeActorLifecycle(new Uint8Array([1]),[{actor:a,poolIndex:0,stateId:0,work:null}],players(),{stateExit:new Map()});assert.throws(()=>l.release(a),/model release/);assert.equal(a.id,1);assert.equal(l.size,1);});
test('0227E0 invokes state exit, player attachment owner, controllers and destructors in order',()=>{const a=actor(1),p=players(),calls:string[]=[];p.player=a;p.attachments[79]={dispose:()=>calls.push('attachment')};p.controllers[16]={actor:a,dispose:()=>calls.push('controller'),releaseActor:v=>{assert.equal(v,a);calls.push('controller-actor');}};p.controllerCount=1;p.selectedController=16;const l=new NativeActorLifecycle(new Uint8Array([1]),[{actor:a,poolIndex:0,stateId:2,work:null}],p,{stateExit:new Map([[2,()=>calls.push('exit')]]),releasePlayerAttachments:()=>calls.push('player-attachments')});l.clearPlayers();assert.deepEqual(calls,['exit','player-attachments','attachment','controller','controller-actor']);assert.equal(p.player,null);assert.equal(p.controllerCount,0);assert.equal(p.selectedController,-1);assert.equal(p.markerByte,0);});
test('particle reset preserves allocated buffers and native non-rounded bitmap tail',()=>{const s={emitterCapacity:1,emitterFlags:new Uint8Array([3,9]),emitters:new Uint8Array(641).fill(8),emitterCount:1,particleCapacity:33,particleBits:new Uint32Array([7,9]),particleWords:new Uint16Array(34).fill(6),particleCount:33,configuration0:0,configuration1:0};resetNativeParticlePools(s);assert.deepEqual([...s.particleBits],[0,9]);assert.deepEqual([...s.emitterFlags],[0,9]);assert.equal(s.emitters[640],8);assert.equal(s.particleWords[33],6);assert.equal(s.configuration0,8388736);assert.equal(s.configuration1,128);});
test('A5A40 empty and mismatched snapshots differ from unsupported matching restoration',()=>{const {b}=fixture(op(0x7025)),v=new DataView(b.memory.buffer),at=0x76a198-0x760750;publishNativeSceneSnapshot(b.memory,[4,2,3]);v.setInt32(at,1,true);publishNativeSceneSnapshot(b.memory,[4,2,3]);assert.equal(v.getInt32(at,true),0);v.setInt32(at,1,true);v.setInt32(at+4,4,true);v.setInt32(at+8,2,true);v.setInt32(at+12,3,true);assert.throws(()=>publishNativeSceneSnapshot(b.memory,[4,2,3]),/restoration owner/);assert.equal(v.getInt32(at,true),1);});
function rect(){const c=308,stride=2620,b=Buffer.alloc(c+16+stride),at=c+16,data=at+48;b.write('EvtMake ver 0.1');b.writeUInt32LE(1,264);b.write('OBJTYP_RECT00',268);b.writeUInt32LE(c,300);b.writeUInt32LE(b.length-c,304);b.writeUInt32LE(stride,c);b.writeUInt32LE(1,c+4);b.writeUInt32LE(16,c+8);b.writeUInt32LE(0xc0010000,at);b.writeUInt32LE(3,at+20);[80,2480,12].forEach((size,j)=>{b.writeUInt32LE([0,80,2560][j],at+24+8*j);b.writeUInt32LE(size,at+28+8*j);});b.writeUInt16LE(51,data+8);b.writeUInt16LE(2,data+10);[3,5,2].forEach((v,j)=>b.writeFloatLE(v,data+80+j*4));[-2,-4,4].forEach((v,j)=>b.writeFloatLE(v,data+100+j*4));b.writeInt16LE(7,data+2560);return b;}
test('A8450 condition-aware registry shares borrowed callbacks with owner and writes native slots',async()=>{const {ctx,b,g,scan,host}=fixture([...op(0x7023,0,7),...op(0x701b,0,8),...op(0x7032,0,3,0,1),...op(0x7024,50,1),...op(0x7024,51,2),...op(0x7018,0,8),...op(0x7025)]);b.game.flags[0]|=8;g.world.flags=0x100000;ctx.borrow(ctx.file.bytecodeOffset);const resource=new NativeEventDataResource(7,4,rect());await ctx.loadEvent(7,async()=>resource,event=>{registerNativeEventCallbacks(ctx,event,resource,scan);});assert.equal(ctx.callbacks.length,1);assert.equal(ctx.callbacks[0].group,51);assert.equal(ctx.callbacks[0].id,2);assert.equal(ctx.pc,ctx.file.bytecodeOffset);assert.equal(ctx.callbacksAt(7)[0],ctx.callbacks[0]);const v=new DataView(host.state.globals.buffer),slot=16+6*0xc90+136;assert.equal(v.getUint8(slot),51);assert.equal(v.getUint32(slot+16,true),ctx.callbacks[0].entryOffset);assert.equal(v.getFloat32(slot+20,true),-2);assert.equal(v.getInt16(slot+2,true),7);await ctx.pop();assert.equal(ctx.callbacks.length,1);assert.equal(resource.volumes.length,1);await ctx.pop();assert.equal(resource.volumes.length,0);});
test('A7DD0 runs a registered volume on the active VM and 7011 returns to the same terminal PC',async()=>{
 const {ctx,g,scan,host,file}=fixture([
  ...op(0x7023,0,7),...op(0x701b,0,8),...op(0x7024,51,2),
  ...op(0x701a,6,0,0,9),...op(0x7011),...op(0x7018,0,8),...op(0x7025)
 ]);
 g.world.flags=0x100000;
 const resource=new NativeEventDataResource(7,4,rect());
 await ctx.loadEvent(7,async()=>resource,event=>{registerNativeEventCallbacks(ctx,event,resource,scan);});
 g.world.flags=0;
 const session=new ScriptSession(file,scan,host,async()=>file);
 assert.equal(session.update(32)?.kind,'boundary');
 const trigger=ctx.callbacks[0],pc=ctx.pc;
 session.update(32,()=>[trigger]);
 assert.equal(scan.work[6],9);
 assert.equal(ctx.pc,pc);
 assert.equal(ctx.worldCallback,undefined);
 assert.equal(ctx.events[0].resource,resource);
 assert.equal(session.update(32)?.kind,'boundary');
 await ctx.pop();
 assert.equal(resource.volumes.length,0);
});
test('overlapping callbacks can reach 700E and replace the borrowed and owned slots together',async()=>{
 const {ctx,g,scan,host,file}=fixture([
  ...op(0x701b,0,8),...op(0x701a,6,0,0,9),...op(0x7011),
  ...op(0x700e,0,5,0,0,0,0),...op(0x7018,0,8),...op(0x7025)
 ]);
 const resource=new NativeEventDataResource(7,4,rect());
 await ctx.loadEvent(7,async()=>resource);
 const volume=resource.volumes[0];
 const trigger=(index:number)=>({
  eventId:7,group:51,id:index,action:0,entryOffset:decodeLinInstructions(file)[index].offset,
  minimum:[-2,-4] as [number,number],maximum:[3,5] as [number,number],centerZ:3,zTolerance:.2,volume
 });
 ctx.installCallbacks([trigger(1),trigger(3)]);
 const next=decodeLin(syntheticLin([...op(0x701a,6,1,0,1),...op(0x7025)]));
 const session=new ScriptSession(file,scan,host,async()=>next);
 assert.equal(session.update(32)?.kind,'boundary');
 const event=session.update(32,()=>ctx.callbacks);
 assert.equal(event?.kind,'transition');
 assert.equal(scan.work[6],9);
 await session.settled();
 assert.equal(session.phase,'running');
 assert.equal(host.depth,7);
 assert.deepEqual(ctx.coordinates,[5,0,0]);
 assert.equal(ctx.execution?.machine,session.machine);
 assert.equal(ctx.callbacks.length,0);
 assert.equal(resource.volumes.length,0);
 assert.equal(session.update(32)?.kind,'boundary');
 assert.equal(scan.work[6],10);
});
test('A7DD0 scans the current registry and defers dispatch of a rewritten parent PC',async()=>{
 const {ctx,scan,host,file}=fixture([
  ...op(0x701a,6,1,0,1),...op(0x701b,0,8),
  ...op(0x7000,0,0),...op(0x7011),
  ...op(0x701a,7,0,0,11),...op(0x7011),
  ...op(0x701a,8,0,0,22),...op(0x7011),
  ...op(0x7018,0,8),...op(0x7025),
 ]);
 const instructions=decodeLinInstructions(file);
 const resource=new NativeEventDataResource(7,4,rect());
 await ctx.loadEvent(7,async()=>resource);
 await resource.prepare();
 const volume=resource.volumes[0];
 const trigger=(index:number)=>({
  eventId:7,group:51,id:index,action:0,entryOffset:instructions[index].offset,
  minimum:[-2,-4] as [number,number],maximum:[3,5] as [number,number],centerZ:3,zTolerance:.2,volume,
 });
 const first=trigger(2),displaced=trigger(4),replacement=trigger(6);
 ctx.installCallbacks([first,displaced]);
 const session=new ScriptSession(file,{...scan,entryOffset:instructions.at(-1)!.offset,host:{execute:c=>{
  if(c.offset===first.entryOffset){ctx.setPcAt(7,file.bytecodeOffset);ctx.installCallbacks([first,replacement],7);}
  return undefined;
 }}},host,async()=>file);
 assert.equal(session.update(32)?.kind,'boundary');
 function* activeRows(){for(let i=0;i<ctx.callbacks.length;i++)yield ctx.callbacks[i];}
 const scanned=session.update(32,activeRows);
 assert.equal(scanned?.kind,'yield');assert.equal(ctx.pc,file.bytecodeOffset);
 assert.deepEqual([...scan.work.subarray(6,9)],[0,0,22]);
 assert.equal(session.update(32)?.kind,'boundary');
 assert.deepEqual([...scan.work.subarray(6,9)],[1,0,22]);
 await ctx.pop();assert.equal(resource.ready,false);
});
test('borrow creates empty registry even when parent has callbacks; unrelated EV clears child only',async()=>{const {ctx,g,scan}=fixture([...op(0x7023,0,7),...op(0x701b,0,8),...op(0x7024,51,2),...op(0x7018,0,8),...op(0x7025)]);g.world.flags=0x100000;const resource=new NativeEventDataResource(7,4,rect());await ctx.loadEvent(7,async()=>resource,event=>{registerNativeEventCallbacks(ctx,event,resource,scan);});ctx.borrow(ctx.file.bytecodeOffset);assert.equal(ctx.callbacks.length,0);registerNativeEventCallbacks(ctx,{id:8,flags:0,resource},resource,scan);assert.equal(ctx.callbacks.length,0);assert.equal(ctx.callbacksAt(7).length,1);await ctx.pop();assert.equal(ctx.callbacks.length,1);});
test('EV preparation and callback failures remain failures on duplicate loads',async()=>{for(const flags of [0,4]){const {ctx,g}=fixture(op(0x7025));g.world.flags=0x100000;const create=async()=>({flags,prepare:async()=>{if(!flags)throw Error('decoder failed');},dispose:()=>{}}),expected=flags?/A8450/:/decoder failed/;await assert.rejects(()=>ctx.loadEvent(7,create),expected);await assert.rejects(()=>ctx.loadEvent(7,async()=>{throw Error('must not create replacement');}),expected);}});
test('legacy transition cannot erase sidecar resources or replace their context owner',async()=>{const {ctx,host,g,file}=fixture(op(0x7025));let disposed=0;await ctx.loadEvent(7,async()=>({flags:0,prepare:async()=>{},dispose:()=>{disposed++;}}));const before=host.state.globals.slice();assert.throws(()=>host.commit([5,0,0],file),/explicit pop/);assert.deepEqual(host.state.globals,before);assert.equal(disposed,0);assert.throws(()=>new NativeScriptContexts(host,g,async()=>file.data),/already bound/);await ctx.pop();assert.equal(disposed,1);await ctx.pushOwned([5,0,0]);assert.deepEqual(ctx.coordinates,[5,0,0]);});
test('Astra counterexamples: general root load preserves700E-only bits/registries; nested AADD0 clears76A400',async()=>{const {ctx,b,host}=fixture(op(0x7025)),v=new DataView(b.memory.buffer),at=(a:number)=>a-0x760750;v.setUint32(at(0x7b983c),0x20000,true);v.setUint16(at(0x76a610),123,true);await ctx.pop();await ctx.pushOwned([4,2,3]);assert.equal(v.getUint32(at(0x7b983c),true),0x20000);assert.equal(v.getUint16(at(0x76a610),true),123);v.setUint32(at(0x76a400),123,true);await ctx.pushOwned([4,2,4]);assert.equal(v.getUint32(at(0x76a400),true),0);host.finishReplacement();assert.equal(v.getUint32(at(0x7b983c),true),0);assert.equal(v.getUint16(at(0x76a610),true),0);});
test('Astra counterexample: late EV after pop is disposed once and cannot publish into a reused frame',async()=>{const {ctx}=fixture(op(0x7025));let done!:(v:any)=>void,disposed=0;const task=ctx.loadEvent(7,()=>new Promise(r=>done=r));const result=assert.rejects(task,/cancelled/);await ctx.pop();await ctx.pushOwned([5,0,0]);done({flags:0,prepare:async()=>{},dispose:()=>{disposed++;}});await result;assert.equal(disposed,1);assert.equal(ctx.events.some(e=>e.id),false);});
test('cancellation during EV prepare also disposes on rejected preparation',async()=>{const {ctx,g}=fixture(op(0x7025));g.world.flags=0x100000;let reject!:(e:Error)=>void,disposed=0;const task=ctx.loadEvent(7,async()=>({flags:0,prepare:()=>new Promise<void>((_,r)=>reject=r),dispose:()=>{disposed++;}}));const result=assert.rejects(task,/decoder failure/);await new Promise(r=>setImmediate(r));await ctx.pop();reject(Error('decoder failure'));await result;assert.equal(disposed,1);});
test('canonical globals cannot be used by a second legacy runner',()=>{const {file,g,b}=fixture(op(0x7025));assert.throws(()=>new WorldScriptRunner(file,[0,0,0],{work:b.game.work,flags:b.game.flags,nativeGlobals:g},{createHost:()=>({execute:()=>undefined}),loadScript:async()=>file.data}),/canonical/);});
test('RECT00 task initializes compact runtime volume data instead of only decoded editor data',async()=>{const resource=new NativeEventDataResource(7,4,rect());await resource.prepare();const t=resource.runtime.tasks[0];assert.equal(t.type,31);assert.equal(t.group,51);assert.equal(t.eventId,7);const r=new DataView(t.rectangles!.buffer);assert.equal(r.getUint16(2,true),2);assert.equal(r.getInt16(4,true),7);assert.equal(r.getFloat32(8,true),3);await resource.dispose();assert.equal(resource.runtime.tasks.length,0);});
function enemyFile(){
 const count=2,parts=[80,2480,32,8,1,512],header=24+parts.length*8,c=308;
 const stride=header+parts.reduce((size,part)=>size+part,0),b=Buffer.alloc(c+16+count*stride);
 b.write('EvtMake ver 0.1');b.writeUInt32LE(1,264);b.write('OBJTYP_POST_ENM',268);
 b.writeUInt32LE(c,300);b.writeUInt32LE(b.length-c,304);
 b.writeUInt32LE(stride,c);b.writeUInt32LE(count,c+4);b.writeUInt32LE(16,c+8);
 for(let i=0;i<count;i++){
  const at=c+16+i*stride,data=at+header;
  b.writeUInt32LE(0xc0010000,at);b.writeUInt32LE(parts.length,at+20);
  let offset=0;
  parts.forEach((size,j)=>{b.writeUInt32LE(offset,at+24+8*j);b.writeUInt32LE(size,at+28+8*j);offset+=size;});
  b.writeUInt16LE(2,data+8);b.writeUInt16LE(i+1,data+10);b.write('enemy',data+2560);
  b.writeUInt16LE(6,data+2601);b.writeUInt16LE(1,data+2603);
 }
 return b;
}

test('prepared POST_ENM keeps the command array aligned at the native pointer offset',()=>{
 const [actor]=readPreparedEvent(prepareEventArtifact(enemyFile())).placements;
 const view=new DataView(actor.data.buffer,actor.data.byteOffset,actor.data.byteLength);
 assert.equal(actor.data[2601],0);
 assert.equal(view.getInt16(2602,true),6);
 assert.equal(view.getInt16(2604,true),1);
});
test('06C5D0/06E350 use task type/group/enabled record and manager gates, retaining shared actor',async()=>{const r=new NativeEventDataResource(634,2,enemyFile(),{eligible:(_,id)=>id===1});await r.prepare();const t=r.runtime.tasks[0],a=actor(6),calls:unknown[]=[];spawnNativeEventCharacters(r.runtime,634,2,0,{create:(record,chunk)=>{calls.push(chunk);assert.equal(record,t.records[0]);return a;},tag:(...args)=>calls.push(args)});assert.equal(t.actors![0],a);assert.equal(t.actors![1],null);assert.deepEqual(calls,[0,[a,634,2,1]]);await r.dispose();assert.equal(a.id,6);assert.equal(t.actors,null);});

test('disposed POST_ENM task rejects a late allocation and returns it to the actor owner',async()=>{
 const resource=new NativeEventDataResource(634,2,enemyFile(),null);
 await resource.prepare();
 const task=resource.runtime.tasks[0],allocated=actor(6);
 let finish!:()=>void,discarded=0;
 const pending=spawnNativeEventCharactersAsync(resource.runtime,634,2,1,{
  async create(_record,_chunk,current){
   assert.equal(current?.(),true);
   await new Promise<void>(resolve=>{finish=resolve;});
   assert.equal(current?.(),false);
   return allocated;
  },
  tag:()=>assert.fail('disposed task published an actor'),
  discard:actor=>{assert.equal(actor,allocated);discarded++;}
 });
 await resource.dispose();
 finish();
 await assert.rejects(pending,/disposed during preparation/);
 assert.equal(task.actors,null);
 assert.equal(discarded,1);
});
test('06BCF0 writes placement state and invokes dependencies on the original actor in native order',()=>{const record=new Uint8Array(3152),v=new DataView(record.buffer);record.set(new TextEncoder().encode('enemy'),2560);v.setInt16(2592,180,true);v.setInt8(752,-4);v.setInt16(2596,11,true);v.setInt16(2598,12,true);const a=actor(5),calls:string[]=[];const result=createNativePlacedCharacter(record,9,{debug:false,resolveName:()=>6,create:p=>{assert.equal(p.heading,Math.fround(Math.PI));calls.push('create');return a;},debugFind:()=>{throw Error('wrong branch');},configure:(x,mode)=>{assert.equal(x,a);assert.equal(mode,2);calls.push('configure');},modelReady:()=>{throw Error('no model');},bindPlacement:(x,data)=>{assert.equal(x,a);assert.equal(data,record);calls.push('bind');},enter:x=>{assert.equal(x,a);calls.push('enter');}});assert.equal(result,a);assert.deepEqual(calls,['create','configure','bind','enter']);assert.equal(v.getInt32(3124,true),-4);assert.equal(v.getInt16(3120,true),9);assert.equal(v.getInt16(3144,true),11);assert.equal(v.getInt16(3146,true),12);});
test('022920 world100000 really preloads and returns null; cap17 bypasses preload',()=>{let preloads=0,allocations=0;const a=actor(2),owner={preload:()=>{preloads++;},allocate:()=>{allocations++;return a;}};assert.equal(createNativeCharacterWithPreload(0x100000,0,6,{},owner),null);assert.equal(preloads,1);assert.equal(allocations,0);assert.equal(createNativeCharacterWithPreload(0x100000,17,6,{},owner),null);assert.equal(preloads,1);assert.equal(createNativeCharacterWithPreload(0,0,6,{},owner),a);assert.equal(allocations,1);assert.throws(()=>createNativeCharacterWithPreload(0x100000,0,6,{}, {...owner,preload:()=>{throw Error('preload unavailable');}}),/preload unavailable/);});
test('A7AF0 prepass preserves repeated player preloads then chaser order and flag500 override',async()=>{for(const flag500 of [false,true]){const {ctx,g,b}=fixture(op(0x7025));g.world.flags=0x100000;b.game.nativeBoot.playerModelId=1;b.game.chaserSlots.set([5,0]);if(flag500)b.game.flags[500>>>5]|=1<<(500&31);const bytes=enemyFile();bytes.fill(0,268,300);bytes.write('OBJTYP_POST_PLY',268);await ctx.loadEvent(7,async()=>new NativeEventDataResource(7,2,bytes));const calls:number[]=[];await prepareNativePlayerPrepass(ctx,b.game,[7,2,1],async id=>{calls.push(id);},false);assert.deepEqual(calls,flag500?[4,4,1]:[1,1,5]);assert.deepEqual([...b.game.chaserSlots],flag500?[1,0]:[5,0]);}});
test('player prepass never substitutes asset preparation for normal actor creation',async()=>{const {ctx,b}=fixture(op(0x7025));await assert.rejects(()=>prepareNativePlayerPrepass(ctx,b.game,[0,0,0],async()=>{throw Error('must not preload');},false),/normal player/);});


