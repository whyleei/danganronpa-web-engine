import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {NativeGameState,NativeKotodamaReset,NativeSkillValues,NATIVE_GAME_STATE_BYTES,resetNativeGameStorage,nativeGameEntryScript} from '../../src/runtime/native-game-state.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES,initializeNativeScriptStorage} from '../../src/runtime/native-runtime-storage.ts';
import {ScriptTransitionHost} from '../../src/runtime/script-host.ts';
import {LinMachine} from '../../src/runtime/lin-machine.ts';
import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES} from '../../src/runtime/native-player-state.ts';
import {decodeLin,decodeLinInstructionAt,prepareLinArtifact,readPreparedLin} from '../../src/formats/lin.ts';import {syntheticLin,command as op} from '../fixtures/lin.ts';
import {nativeInitialMapId} from '../../src/runtime/native-map-table.ts';
const aux=()=>({sentinelByte:0,modeByte:5,auxiliaryByte:9,optionsTag:0});
const create=()=>{const a=aux(),world={flags:0x100},s=new NativeGameState(new Uint8Array(NATIVE_GAME_STATE_BYTES),new Uint8Array(NATIVE_GAME_STATE_BYTES),world,a);return {s,a,world};};
function table(size:number){const b=Buffer.alloc(128+size);b.writeBigUInt64LE(128n,24);b.writeUInt32LE(Math.ceil(size/4),32);return b;}
function resources(){const params=table(780),level=table(16),k=table(224+56);params.writeUInt16LE(90,128+16);params.writeUInt16LE(17,128+772);level.writeInt32LE(-1,128+8);level.writeUInt16LE(12,128+12);k.writeBigUInt64LE(352n,40);k.writeUInt32LE(1,48);k.writeInt32LE(7,352+4);for(let i=0;i<8;i++){k.writeInt32LE(i===1?-1:10,128+4*i);k.writeInt32LE(i===1?4:20,128+192+4*i);}return {params,level,kotodama:new NativeKotodamaReset(k),settings:{word:0x1234}};}
test('save/work/flag and native boot views preserve identity across checkpoint restore',()=>{
 const {s,a,world}=create(),work=s.work,flags=s.flags;work[6]=42;flags[63]=0x80000000;s.nativeBoot.counter0=11;s.snapshot();work[6]=1;flags[63]=0;s.restore();assert.equal(s.work,work);assert.equal(s.flags,flags);assert.equal(work[6],42);assert.equal(flags[63],0x80000000);
 s.nativeBoot.mainFlags=0x12;assert.equal(world.flags,0x12);assert.equal(s.gameFlags.flags,0);s.gameFlags.flags=2;assert.equal(world.flags,0x12);s.nativeBoot.modeByte=0;assert.equal(a.modeByte,0);
 s.nativeBoot.counter1=99;assert.equal(new DataView(s.checkpoint.buffer).getUint32(0x88,true),99);assert.equal(s.nativeBoot.counter0,11);
 assert.throws(()=>new NativeGameState(s.bytes,s.bytes,world,a),/distinct/);
});
test('Steam B0880 resets the live state for all five authored chapter boot LINs',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  for(const [index,expectedMap] of [157,86,85,157,166].entries()){
   const chapter=index+2,b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const file=readPreparedLin(prepareLinArtifact(await reader.bytes(`data/_scr/ha/e00_000_00${chapter}.lin`)));
   const game=b.game,saved=new DataView(game.bytes.buffer,game.bytes.byteOffset,game.bytes.byteLength);
   game.nativeBoot.counter0=90;game.nativeBoot.counter1=21;game.chaserSlots.set([17,19]);
   game.work[5]=43;game.work[9]=32;b.world.flags=0x1100;
   game.bytes.fill(0x7b,0x634,0xe34);saved.setUint32(0x594,2,true);
   const state={work:game.work,flags:game.flags,nativeBoot:game.nativeBoot,chaserSlots:game.chaserSlots};
   let recorded=0;
   const vm=new LinMachine(file,{...state,stateOwnership:'shared',host:{execute:command=>{
    recorded=saved.getUint32(0x594,true);return game.executeChapterReset(command,1);
   }}});
   const exit=vm.run(2048).event;assert.equal(exit.kind,'yield');
   assert.deepEqual([...decodeLinInstructionAt(file,exit.offset).operands.slice(0,6)],[0,0x2e,0,chapter,0,0]);
   assert.equal(nativeInitialMapId(file,{...state,metadata:b.scanMetadata}),expectedMap);
   assert.equal(game.nativeBoot.modeByte,chapter);assert.equal(game.work[7],chapter);
   assert.equal(game.nativeBoot.sentinelByte,255);assert.equal(game.nativeBoot.counter0,0);assert.equal(game.nativeBoot.counter1,0);
   assert.equal(game.work[5],0);assert.equal(game.work[9],0);assert.equal(b.world.flags,0x1000);
   assert.deepEqual([...game.chaserSlots],[chapter===6?0:4,0]);
   assert.equal(game.flags[63]>>>22&63,(1<<chapter)-1);
   for(let offset=0x634;offset<0xe34;offset+=4)assert.equal(saved.getUint32(offset,true),65535);
   if(chapter===6)assert.equal(saved.getUint32(0x594,true),recorded|0x5fc00000);
  }
 }finally{await reader.close();}
});
test('LIN actor selection, event flag, auxiliary byte, and HP sample use the shared save',()=>{
 const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const {game}=b,globals={...b,scriptFlags:0x1000,textSpeed:1,textDelay:0,resourceLoaded:1,scanLimit:8,gameFlags:game.gameFlags};
 const args=(selector:number,first:number,second=0)=>op(0x7030,0,selector,first>>>8,first&255,second>>>8,second&255,0,0);
 const file=decodeLin(syntheticLin([...args(0x1f,2),...args(0x6,1,0x102),...args(0x20,1),
  ...args(0x45,12),...args(0x6,0),...args(0x20,0),...args(0x1f,0),...args(0x45,48)]));
 const vm=new LinMachine(file,{work:game.work,flags:game.flags,nativeBoot:game.nativeBoot,nativeGlobals:globals,stateOwnership:'shared',
  host:{execute:c=>game.executeScriptSave(c,b.world.flags,0)}});
 game.gameFlags.flags=0x20;
 game.changePlayerHealth(3,5);
 assert.equal(vm.step().kind,'continue');
 assert.equal(game.nativeBoot.playerModelId,5);
 for(let i=0;i<3;i++)assert.equal(vm.step().kind,'continue');
 assert.equal(b.aux.auxiliaryByte,2);
 assert.equal(globals.scriptFlags,0x9000);
 assert.equal(game.gameFlags.flags,0x24);
 assert.equal(game.work[12],3);
 for(let i=0;i<3;i++)assert.equal(vm.step().kind,'continue');
 assert.equal(b.aux.auxiliaryByte,2);
 assert.equal(globals.scriptFlags,0x1000);
 assert.equal(game.gameFlags.flags,0x20);
 assert.equal(game.nativeBoot.playerModelId,1);
 const bad=vm.pc;
 assert.equal(vm.step().kind,'blocked');
 assert.equal(vm.pc,bad);
});

test('Steam file and skill selectors update the save flags used by later LIN',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [noteBytes,skillBytes]=await Promise.all(['e59_001_002.lin','e00_000_102.lin'].map(name=>reader.bytes('data/_scr/ha/'+name)));
  for(const prepared of [false,true]){
   const read=prepared?(bytes:Uint8Array)=>readPreparedLin(prepareLinArtifact(bytes)):decodeLin;
   const file=decodeLinInstructionAt(read(noteBytes),164),skill=decodeLinInstructionAt(read(skillBytes),546);
   assert.deepEqual([...file.operands],[0,0x3b,0,55,0,1,0,0]);
   assert.deepEqual([...skill.operands],[0,0x33,0,15,0x04,0xe7,0,0]);
   const {s}=create(),v=new DataView(s.bytes.buffer),bit=(id:number)=>s.flags[id>>>5]>>>(id&31)&1;
   assert.deepEqual(s.executeScriptSave(file,0,0),{yield:false});
   assert.equal(s.bytes[0x59e],128);assert.equal(s.bytes[0x5a8],128);assert.equal(bit(1225),1);
   s.snapshot();
   const clear={...file,operands:new Uint8Array(file.operands)};clear.operands[5]=0;
   s.executeScriptSave(clear,0,0);
   assert.equal(s.bytes[0x59e],0);assert.equal(s.bytes[0x5a8],0);assert.equal(bit(1225),0);
   s.restore();assert.equal(s.bytes[0x59e],128);assert.equal(bit(1225),1);
   v.setUint32(0x94,1<<15,true); // Equipped bits do not satisfy 09A840.
   s.flags[1255>>>5]|=1<<(1255&31);
   s.executeScriptSave(skill,0,0);assert.equal(bit(1255),0);
   v.setUint32(0x8c,1<<15,true);v.setUint32(0x94,0,true);
   s.executeScriptSave(skill,0,0);assert.equal(bit(1255),1);assert.ok(s.hasAcquiredSkill(15));
  }
 }finally{await reader.close();}
});
test('Steam 7030/34 and /36 share the trophy bitmap and medal balance in both LIN formats',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [chapter,rewards]=await Promise.all(['e44_000_000.lin','e00_000_102.lin'].map(name=>reader.bytes('data/_scr/ha/'+name)));
  for(const prepared of [false,true]){
   const read=prepared?(bytes:Uint8Array)=>readPreparedLin(prepareLinArtifact(bytes)):decodeLin;
   const {memory,game}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
   const globals=new NativePlayerStartupGlobals(memory,new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
   const bitmap=()=>globals.readDword(0x7b930c);
   const step=(file:ReturnType<typeof decodeLin>,at:number,selector:number)=>{
    const command=decodeLinInstructionAt(file,at);
    assert.equal(command.opcode,0x7030);assert.equal(command.operands[1],selector);
    const vm=new LinMachine(file,{work:game.work,flags:game.flags,stateOwnership:'shared',
     host:{execute:(c,m)=>game.executeScriptSave(c,0,0,m,undefined,id=>globals.recordTrophy(id))}});
    vm.enterBorrowed(at);
    assert.deepEqual(vm.step(),{kind:'continue',offset:at,opcode:0x7030});
    assert.equal(vm.pc,command.nextOffset);
   };
   globals.recordTrophy(31);
   step(read(chapter),198,0x34);
   assert.equal(bitmap(),2);
   assert.equal(globals.readDword(0x7b9310),1);
   const script=read(rewards);
   step(script,1986,0x36);
   assert.equal(game.medalBalance,50);assert.equal(game.medalsEarned,50);assert.equal(bitmap(),2);
   step(script,1543,0x36);
   assert.equal(game.medalBalance,150);assert.equal(bitmap(),2|1<<20);
   game.awardMedals(9550);
   step(script,1087,0x36);
   assert.equal(game.medalBalance,10000);assert.equal(bitmap(),2|1<<20|1<<21);
   game.awardMedals(89998);
   step(script,631,0x36);
   assert.equal(game.medalBalance,99999);assert.equal(game.medalsEarned,99999);
   assert.equal(bitmap(),2|1<<20|1<<21);
  }
 }finally{await reader.close();}
});
test('Steam 7030/26 counts acquired and unselected archive entries in shared work',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const source=await reader.bytes('data/_scr/ha/e59_000_002.lin');
  for(const file of [decodeLin(source),readPreparedLin(prepareLinArtifact(source))]){
   const {s}=create(),vm=new LinMachine(file,{work:s.work,flags:s.flags,stateOwnership:'shared',host:{execute:c=>s.executeScriptSave(c,0,0)}});
   const set=(id:number)=>{s.flags[id>>>5]|=1<<(id&31);};
   const at=2144,selection=3928;
   assert.deepEqual([...decodeLinInstructionAt(file,at).operands],[0,0x26,0,1,0,6,0,0]);
   assert.deepEqual([...decodeLinInstructionAt(file,selection).operands],[0,0x26,0,2,0,6,0,0]);
   for(const id of [0,5,6,7,8,13])set(1080+id);
   for(const id of [5,8,12])set(1050+id);
   set(1065);set(1094);
   const flags=s.flags.slice();
   s.work.set([17,-1,18],5);
   vm.enterBorrowed(at);
   assert.deepEqual(vm.step(),{kind:'continue',offset:at,opcode:0x7030});
   assert.deepEqual([...s.work.subarray(5,8)],[17,4,18]);
   assert.deepEqual(s.flags,flags);
   vm.enterBorrowed(selection);
   const blocked=vm.step();assert.equal(blocked.kind,'blocked');assert.match(blocked.reason,/selection task unavailable/);
   assert.equal(vm.pc,selection);assert.equal(s.work[6],4);assert.deepEqual(s.flags,flags);
  }
 }finally{await reader.close();}
});
test('058DE0 health adjustment clamps the save-backed value and reports the amount applied',()=>{
 const {s}=create();
 assert.equal(s.changePlayerHealth(7,3),3);
 s.snapshot();
 assert.equal(s.changePlayerHealth(-1,3),-1);
 assert.equal(s.playerHealth,2);
 assert.equal(s.changePlayerHealth(-9,3),-2);
 assert.equal(s.changePlayerHealth(-1,3),0);
 s.restore();
 assert.equal(s.playerHealth,3);
 assert.throws(()=>s.changePlayerHealth(Number.NaN,3),/Invalid/);
 let refresh=0;
 const bindings={kotodama:resources().kotodama,maximumHealth:()=>4,maximumBattery:()=>3,healthChanged:()=>{refresh++;},
  inventoryChanged:()=>{throw Error('Unexpected inventory refresh');}};
 assert.equal(s.grantItem(1,10,bindings),1);
 assert.equal(s.grantItem(1,10,bindings),0);
 assert.equal(s.playerHealth,4);assert.equal(refresh,1);
});
test('058DE0 battery refill keeps partial progress and obeys the reserved final segment',()=>{
 const {s}=create(),v=new DataView(s.bytes.buffer);
 const changed=()=>{throw Error('Battery change must leave heart and inventory UI untouched');};
 const grant=(amount:number)=>s.grantItem(2,amount,{kotodama:resources().kotodama,maximumHealth:()=>4,maximumBattery:()=>3,
  healthChanged:changed,inventoryChanged:changed});
 v.setInt16(0x70,2,true);v.setFloat32(0x74,100,true);
 assert.equal(grant(1),0);assert.equal(s.playerBattery,2);assert.equal(v.getFloat32(0x74,true),100);
 assert.equal(s.changePlayerBattery(-1,3),-1);assert.equal(s.playerBattery,1);
 assert.equal(grant(5),2);assert.equal(s.playerBattery,3);assert.equal(v.getFloat32(0x74,true),0);
 assert.equal(grant(1),0);assert.equal(s.changePlayerBattery(-5,3),-3);assert.equal(s.playerBattery,0);
 v.setFloat32(0x74,99,true);
 assert.equal(grant(2),2);assert.equal(v.getFloat32(0x74,true),99);
 assert.equal(grant(1),1);assert.equal(v.getFloat32(0x74,true),0);
});
test('099A90 resets native storage from relocated resources and sets exactly100 default LIN flags',()=>{
 const {s,a}=create(),r=resources(),calls:string[]=[];s.bytes.fill(0xa5);s.checkpoint.fill(0xa5);
 resetNativeGameStorage(s,a,r,{unlockTrophy:id=>calls.push('trophy:'+id),hideHealthHud:()=>{calls.push('hud');r.settings.word=0x5678;}});
 assert.deepEqual(calls,['trophy:34','hud']);assert.equal(new DataView(s.bytes.buffer).getUint16(0xa,true),0x5678);assert.equal(new DataView(s.bytes.buffer).getUint16(0xe,true),90);assert.equal(new DataView(s.bytes.buffer).getUint16(0x24,true),12);
 assert.deepEqual([...s.stock],[10,-2,10,10,10,10,10,10]);assert.deepEqual([...s.equipment],Array(16).fill(-1));assert.equal(s.work.some(Boolean),false);assert.deepEqual(s.scriptCoordinates,[0,0,0]);
 const set=[];for(let id=0;id<2048;id++)if(s.flags[id>>>5]>>>(id&31)&1)set.push(id);assert.deepEqual(set,Array.from({length:100},(_,i)=>1380+i));
 assert.equal(s.nativeBoot.counter1,0);assert.equal(s.bytes[0],0);assert.equal(s.bytes[1],0xa5);assert.equal(new DataView(s.bytes.buffer).getInt16(0x7ba298-0x7b9360,true),-1000);assert.equal(new DataView(s.bytes.buffer).getInt16(0x7b9994-0x7b9360,true),-1);assert.equal(a.modeByte,0);assert.equal(a.auxiliaryByte,0);assert.equal(a.optionsTag,3);
});
test('missing initialization owners and truncated resources fail before storage reset',()=>{
 const {s,a}=create();s.bytes.fill(3);const before=s.bytes.slice(),r=resources();assert.throws(()=>resetNativeGameStorage(s,a,r,{} as never),/owners/);assert.deepEqual(s.bytes,before);
 assert.throws(()=>resetNativeGameStorage(s,a,{...r,params:table(16)},{unlockTrophy:()=>{throw Error('not reached');},hideHealthHud:()=>{throw Error('not reached');}}),/Truncated/);assert.deepEqual(s.bytes,before);
});
test('085C70 selects actual saved coordinates or modeByte and rejects the separate resume path',()=>{
 assert.deepEqual(nativeGameEntryScript([0,0,0],0,0),[0,0,0]);assert.deepEqual(nativeGameEntryScript([0,0,0],105,0),[0,0,105]);assert.deepEqual(nativeGameEntryScript([4,7,2],0,0),[4,7,2]);assert.throws(()=>nativeGameEntryScript([0,0,0],0,0x2000),/023500/);
});
test('script projection/save/checkpoint/world bindings alias the same native storage',()=>{
 const binding=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));initializeNativeScriptStorage(binding.scriptGlobals);assert.deepEqual([...binding.scriptGlobals.slice(0,3)],[1,8,255]);
 const host=new ScriptTransitionHost({globals:binding.scriptGlobals,pool:new Uint32Array(4),poolIndices:[0,1,2,3,0],ownerFlags:new Uint8Array(17),ownerWord:0,singleton:null,worldConfig:0,containers:[0,1].map(()=>({capacity:0,count:0,cursor:0n,slots:new Uint8Array(0),records:new Uint8Array(0)})) as never});
 const globals=host.bindGlobals({...binding,gameFlags:binding.game.gameFlags});host.commit([40,7,2],decodeLin(syntheticLin(op(0x7025))));assert.deepEqual(binding.game.scriptCoordinates,[40,7,2]);assert.equal(globals.textSpeed,1);globals.textSpeed=256;assert.equal(new DataView(binding.scriptGlobals.buffer).getUint32(0x767094-0x760750,true),256);
 binding.game.flags[17]=0x20000;host.commit([0,1,0],decodeLin(syntheticLin(op(0x7025))));assert.equal(binding.game.flags[17],0); //7B983C bit20000 alias, not a shadow copy
 binding.platform787024.flags=0x200000;binding.game.checkpoint.fill(0);assert.equal(binding.platform787024.flags,0); //787024 is inside checkpoint storage
});

test('05E210, 05E9D0 and 099360 use the same directional combination and native field widths',()=>{
 const {s}=create(),data=table(400),equipment=352,combination=464;
 data.writeBigUInt64LE(BigInt(equipment),40);data.writeUInt32LE(2,48);
 data.writeBigUInt64LE(BigInt(combination),56);data.writeUInt32LE(2,64);
 data.writeInt32LE(10,128);data.writeInt32LE(100,128+32);
 data.writeInt32LE(5,equipment);data.writeInt32LE(7,equipment+4);data.writeInt8(120,equipment+8);
 data.writeInt32LE(6,equipment+56);data.writeInt32LE(8,equipment+60);data.writeInt8(12,equipment+64);
 for(let i=0;i<4;i++)data.writeBigUInt64LE(BigInt(496+i*4),combination+8*i);
 data.writeUInt32LE(2,496);data.writeUInt32LE(2,500); // strong wins when both masks match
 data.writeUInt32LE(1,504);
 const kotodama=new NativeKotodamaReset(data);
 s.equipment.fill(-1);assert.equal(kotodama.maximum(s,0),10);assert.equal(kotodama.damage(s,0),100);
 s.equipment[1]=0;assert.equal(kotodama.maximum(s,0),17);assert.equal(kotodama.shotMotionRate(s,0),152);
 s.equipment[0]=0;s.equipment[1]=1;
 assert.equal(kotodama.maximum(s,0),32);assert.equal(kotodama.damage(s,0),116);assert.equal(kotodama.shotMotionRate(s,0),102);
 s.equipment[0]=1;s.equipment[1]=0;
 assert.equal(kotodama.maximum(s,0),28);assert.equal(kotodama.damage(s,0),113);assert.equal(kotodama.shotMotionRate(s,0),140);
 s.work[22]=4;assert.equal(kotodama.maximum(s,0),-1);assert.equal(kotodama.damage(s,0),113);
 assert.throws(()=>kotodama.damage(s,8),/id outside/);
});

test('Enemy removal records a unique saved defeat tuple and LIN 7030/11 selects its guarded block',()=>{
 const {s}=create(),v=new DataView(s.bytes.buffer);
 for(let at=0x634;at<0xe34;at+=4)v.setInt16(at,-1,true);
 const file=decodeLin(syntheticLin([...op(0x7030,0,0x11,2,0x89,0,2,0,1),...op(0x701b,0,3),...op(0x7025),...op(0x7018,0,3),...op(0x7025)]));
 const machine=()=>new LinMachine(file,{work:s.work,flags:s.flags,host:{execute:(c,m)=>s.executeScriptSave(c,0,0,m)}});
 const missing=machine();assert.equal(missing.step().kind,'continue');assert.equal(missing.pc,missing.labelOffset(3));
 s.snapshot();
 assert.deepEqual(s.recordEnemyDefeat(0,649,2,1,0x1004),[13]);
 const found=machine();assert.equal(found.step().kind,'continue');assert.equal(found.pc,file.bytecodeOffset+14);
 assert.deepEqual(s.recordEnemyDefeat(0,649,2,1,0x1004),[]);assert.equal(v.getInt16(0x638,true),-1);
 s.recordEnemyDefeat(0,649,2,2,0x200);assert.equal(s.isEnemyDefeated(649,2,2),false);
 s.restore();assert.equal(s.isEnemyDefeated(649,2,1),false);
});

test('0572D0 uses the save mode, applies weak-point experience, then publishes rank and points',()=>{
 const {s}=create(),v=new DataView(s.bytes.buffer),level=table(24);
 for(const [rank,threshold,points] of [[0,0,0],[1,100,1],[2,-1,5]]){
  level.writeInt32LE(threshold,128+8*rank);level.writeUInt16LE(points,132+8*rank);
 }
 v.setUint16(4,1,true);v.setUint8(12,1);
 assert.deepEqual(s.awardEnemyExperience(70,true,0x100,level),{advanced:false,trophies:[]});
 assert.equal(v.getInt32(0x28,true),0);
 assert.deepEqual(s.awardEnemyExperience(70,true,0,level),{advanced:true,trophies:[34]});
 assert.deepEqual([v.getInt32(0x28,true),v.getUint8(12),v.getUint16(0x24,true)],[105,2,5]);
 assert.deepEqual(s.awardEnemyExperience(100,false,0,level),{advanced:false,trophies:[]});
 assert.equal(v.getInt32(0x28,true),105);
});

test('0572D0 stacks equipped experience modifiers from the actual Steam SKILL64 table',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [skill,level]=await Promise.all(['skill','level'].map(name=>reader.bytes(`data/_dat/${name}64.bnd`)));
  const {s}=create(),v=new DataView(s.bytes.buffer),values=new NativeSkillValues(skill);
  v.setUint16(4,1,true);v.setUint8(12,1);v.setInt32(0x28,1150,true);
  v.setUint32(0x94,0x7000,true);
  assert.equal(values.percentageBonus(s,12),100);
  assert.throws(()=>s.awardEnemyExperience(80,true,0,level),/skill table/);
  assert.deepEqual(s.awardEnemyExperience(80,true,0x400,level,values),{advanced:false,trophies:[]});
  assert.equal(v.getInt32(0x28,true),1150);
  assert.deepEqual(s.awardEnemyExperience(80,true,0,level,values),{advanced:true,trophies:[]});
  assert.deepEqual([v.getInt32(0x28,true),v.getUint8(12),v.getUint16(0x24,true)],[1350,2,2]);
  s.snapshot();
  v.setUint32(0x94,1<<13,true);
  assert.deepEqual(s.awardEnemyExperience(99,false,0,level,values),{advanced:false,trophies:[]});
  assert.equal(v.getInt32(0x28,true),1478);
  s.restore();
  assert.equal(v.getInt32(0x28,true),1350);
  assert.equal(values.percentageBonus(s,12),100);
 }finally{await reader.close();}
});
