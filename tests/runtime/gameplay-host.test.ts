import test from'node:test';import assert from'node:assert/strict';import{GameplayHost}from'../../src/runtime/gameplay-host.ts';import{LinMachine}from'../../src/runtime/lin-machine.ts';import{decodeLin}from'../../src/formats/lin.ts';import{syntheticLin,command as op}from'../fixtures/lin.ts';
import {existsSync} from 'node:fs';
import {decodeLinInstructionAt,prepareLinArtifact,readPreparedLin} from '../../src/formats/lin.ts';
import {NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {AcbWaveResolver,resolveNativeVoice} from '../../src/server/sound-cues.ts';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
const initial=()=>({work:new Int32Array(48),flags:new Uint32Array(64)});
test('missing freeze owner stops before PC and projected state change',()=>{const host=new GameplayHost(),vm=new LinMachine(decodeLin(syntheticLin(op(0x7030,0,19,0,1,0,0,0,0))),{...initial(),host}),pc=vm.pc;assert.equal(vm.step().kind,'blocked');assert.equal(vm.pc,pc);assert.equal(host.playerFrozen,false);assert.equal(host.actorsFrozen,false);});
test('native player lock and timer commands preserve actual work24 countdown',()=>{const effects:boolean[]=[],host=new GameplayHost({freeze:v=>effects.push(v)}),vm=new LinMachine(decodeLin(syntheticLin([...op(0x7030,0,19,0,1,0,0,0,0),...op(0x7030,0,33,0,1,0,5,0,0),...op(0x7025)])),{...initial(),host});assert.equal(vm.run().event.kind,'boundary');assert.equal(host.playerFrozen,true);assert.equal(host.actorsFrozen,true);assert.deepEqual(effects,[true]);assert.equal(vm.work[24],9600);host.update(32,vm);assert.equal(vm.work[24],9568);assert.equal(host.timerVisible,true);});
test('voice wait99 ends only after the actual voice promise, failed voices stay stopped',async()=>{for(const failed of[false,true]){let finish!:()=>void,reject!:(e:Error)=>void;const voice=new Promise<void>((a,b)=>{finish=a;reject=b;}),host=new GameplayHost({voice:async v=>{assert.deepEqual(v,{speaker:0,bank:0,line:35,volume:100});await voice;}}),vm=new LinMachine(decodeLin(syntheticLin([...op(0x7007,0,0,0,35,100),...op(0x7007,99,0,0,0,0),...op(0x7025)])),{...initial(),host});const event=vm.run().event;assert.equal(event.kind,'yield');const pc=vm.pc;assert.equal(host.voicePending,true);if(failed)reject(new Error('decoder failed'));else finish();await new Promise(r=>setImmediate(r));assert.equal(vm.run().event.kind,failed?'blocked':'boundary');if(failed)assert.equal(vm.pc,pc);}});
test('Steam 7007 shares voice state, suppresses playback on the original masks, and waits at the original LIN site',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [source,sound]=await Promise.all([reader.bytes('data/_scr/ha/e05_090_001.lin'),reader.bytes('data/_dat/sound64.bnd')]);
  const cue=resolveNativeVoice(sound,{speaker:9,bank:5,line:35});
  assert.ok(new AcbWaveResolver(await reader.bytes(cue.acbPath)).resolve(cue.cueId).numSamples>0);
  for(const file of [decodeLin(source),readPreparedLin(prepareLinArtifact(source))]){
   const play=decodeLinInstructionAt(file,45),wait=decodeLinInstructionAt(file,69);
   const bytes=new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),memory=new DataView(bytes.buffer),at=(address:number)=>address-0x760750;
   const calls:unknown[]=[];
   let busy=false;
   const host=new GameplayHost({nativeVoice:{memory:bytes,busy:()=>busy},voice:async voice=>{calls.push(voice);}});
   const vm=new LinMachine(file,{...initial(),host});
   memory.setUint16(at(0x80352c),0x40,true);memory.setUint16(at(0x803536),0x4000,true);
   assert.deepEqual(host.execute(play,vm),{yield:false});
   assert.equal(calls.length,0);
   assert.deepEqual([0x769af8,0x769afc,0x769b00].map(address=>memory.getInt32(at(address),true)),[9,5,35]);
   memory.setUint16(at(0x803536),0,true);
   memory.setUint32(at(0x7ebbb4),512,true);
   host.execute(play,vm);
   assert.equal(calls.length,0);
   memory.setUint32(at(0x7ebbb4),0,true);
   host.execute(play,vm);
   assert.deepEqual(calls,[{speaker:9,bank:5,line:35,volume:100}]);
   await Promise.resolve();
   busy=true;
   assert.deepEqual(host.execute(wait,vm),{yield:true,nextOffset:69});
   busy=false;
   assert.deepEqual(host.execute(wait,vm),{yield:false,nextOffset:undefined});
  }
 }finally{await reader.close();}
});
test('BGM resource preparation holds source PC until ready and stop255 requests its native fade',async()=>{let finish!:()=>void;const task=new Promise<void>(r=>finish=r),stops:number[]=[],host=new GameplayHost({bgm:()=>task,stopBgm:rate=>stops.push(rate)}),vm=new LinMachine(decodeLin(syntheticLin([...op(0x7008,11,100,45),...op(0x7008,255,60,0),...op(0x7025)])),{...initial(),host}),pc=vm.pc;assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,pc);finish();await Promise.resolve();assert.equal(vm.run().event.kind,'boundary');assert.deepEqual(stops,[60]);});
test('7009 decodes a wide effect ID and sends the stop sentinel to the same owner',()=>{
 const calls:([number,number]|'stop')[]=[];
 const host=new GameplayHost({effects:{play:(id,volume)=>calls.push([id,volume]),stop:()=>calls.push('stop')}});
 const file=decodeLin(syntheticLin([...op(0x7009,2,123,100),...op(0x7009,0,255,0),...op(0x7025)]));
 assert.equal(new LinMachine(file,{...initial(),host}).run().event.kind,'boundary');
 assert.deepEqual(calls,[[635,100],'stop']);
 const blocked=new LinMachine(file,{...initial(),host:new GameplayHost()});
 assert.equal(blocked.step().kind,'blocked');
 assert.equal(blocked.pc,file.bytecodeOffset);
});
