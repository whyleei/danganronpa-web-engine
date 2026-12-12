import test from 'node:test';import assert from 'node:assert/strict';
import {decodeLin,decodeLinInstructionAt,decodeLinInstructions,prepareLinArtifact,readPreparedLin} from '../../src/formats/lin.ts';import {LinMachine} from '../../src/runtime/lin-machine.ts';
import {commitNativeDialogueCursor,DialogueHost,decodeDialogue,decodeDialogueTiming} from '../../src/runtime/dialogue-host.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {syntheticLin,command as op} from '../fixtures/lin.ts';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {NATIVE_DIALOGUE_FILES,NativeOneShotGroups,NativeOneShotLayout} from '../../src/runtime/dialogue-window.ts';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import {resolveNativeVoice} from '../../src/server/sound-cues.ts';
function create(code:number[],texts:(string|null)[],host=new DialogueHost()){
 const vm=new LinMachine(decodeLin(syntheticLin(code,texts)),{work:new Int32Array(48),flags:new Uint32Array(64),host,scriptHost:true});
 const tick=(input={})=>host.update(32,input).hold?undefined:vm.run(256).event;return {host,vm,tick};
}
test('native dialogue reveal, 700C input barrier and accepted edge occupy separate updates',()=>{
 const {host,vm,tick}=create([...op(0x7015,1),...op(0x7001,0,0),...op(0x700c),...op(0x701a,6,0,0,9),...op(0x7011)],['가나']);
 tick();assert.equal(host.speakerId,1);tick();assert.equal(host.text,'');const afterText=vm.pc;
 tick();assert.equal(host.text,'가');assert.equal(vm.pc,afterText);tick();assert.equal(host.text,'가나');assert.equal(host.revealing,true);
 tick();assert.equal(host.revealing,false);assert.equal(host.active,true);assert.equal(vm.pc,afterText);
 tick();assert.equal(host.waiting,true);assert.equal(host.waitTicks,480);const afterWait=vm.pc;
 tick({advance:true});assert.equal(host.waiting,false);assert.equal(vm.pc,afterWait);assert.equal(vm.work[6],0);
 assert.equal(tick()?.kind,'return');assert.equal(vm.work[6],9);
});
test('native 700C phase 3 and visible phase 5 use the same hold word and confirm stops voice once',()=>{
 const storage=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const view=new DataView(storage.memory.buffer),base=0x760750,events:string[]=[];
 view.setUint32(0x76075c-base,0x2000,true);
 const dialogue=new DialogueHost({windowState:storage.dialogueWindow,onWait:()=>events.push('wait'),onAdvance:()=>events.push('stop and cue')});
 const {vm}=create([...op(0x700c),...op(0x7011)],[],dialogue);
 assert.equal(vm.run().event.kind,'yield');
 assert.equal(view.getUint32(0x76075c-base,true),0x2010);
 assert.equal(view.getInt32(0x76708c-base,true),480);
 assert.equal(dialogue.updateScript(32).hold,true);
 commitNativeDialogueCursor(view,[32,48],32);
 assert.equal(dialogue.waitTicks,416);
 for(let i=0;i<13;i++)assert.equal(dialogue.updateScript(32).hold,true);
 assert.equal(dialogue.canAdvance,true);assert.equal(dialogue.waitTicks,0);
 assert.equal(dialogue.updateScript(32,{advance:true}).hold,true);
 assert.equal(view.getUint32(0x76075c-base,true),0x2000);
 assert.equal(dialogue.updateScript(32,{advance:true}).hold,false);
 assert.deepEqual(events,['wait','stop and cue']);
 assert.equal(vm.run().event.kind,'return');
});
test('force reveal does not accept the separate advance barrier or execute another instruction',()=>{
 const {host,vm,tick}=create([...op(0x7001,0,0),...op(0x700c),...op(0x7011)],['첫째\n둘째']);tick();const pc=vm.pc;
 tick({forceReveal:true,advance:true});assert.equal(host.text,'첫째\n둘째');assert.equal(host.revealing,false);assert.equal(vm.pc,pc);assert.equal(host.waiting,false);
 tick();assert.equal(host.waiting,true);tick();assert.equal(host.waiting,true);
});
test('7019 retries source PC until presentation ready and text waits native 640 units',()=>{
 let ready=false;const host=new DialogueHost({windowReady:()=>ready}),{vm,tick}=create([...op(0x7019,1),...op(0x7001,0,0),...op(0x700c),...op(0x7019,0),...op(0x7011)],['예'],host),start=vm.pc;
 tick();assert.equal(vm.pc,start);assert.equal(host.visible,false);ready=true;tick();assert.equal(host.visible,true);
 for(let i=0;i<19;i++){tick();assert.equal(host.textIndex,-1);}tick();assert.equal(host.textIndex,0);
 tick({forceReveal:true});tick();tick({advance:true});tick();assert.equal(host.visible,false);assert.equal(tick()?.kind,'return');
});
test('7019 close releases the shared name latch and only hides the manual prompt in the native branches',()=>{
 const {memory,dialogueWindow}=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES));
 const views:number[][]=[];let hides=0,auto=false;
 const host=new DialogueHost({windowState:dialogueWindow,onSpeaker:(next,previous)=>views.push([next,previous]),
  hideManualPrompt:()=>{hides++;},autoAdvance:{enabled:()=>auto,allowed:()=>true,voiceBusy:()=>false,toggle:()=>{}},
 });
 const {vm}=create([...op(0x7015,1),...op(0x7019,0),...op(0x7019,0),...op(0x7019,0)],[],host);
 vm.step();assert.equal(memory[0x769af4-0x760750],1);
 vm.step();assert.equal(memory[0x769af4-0x760750],0);assert.equal(hides,1);
 auto=true;vm.step();assert.equal(hides,1);
 memory[0x7670a4-0x760750]=1;vm.step();assert.equal(hides,2);
 assert.deepEqual(views,[[1,-1],[-1,1]]);
});
test('native text-speed threshold, whitespace skipping and CLT nesting preserve source semantics',()=>{
 const host=new DialogueHost({textSpeed:32}),{tick}=create([...op(0x7001,0,0),...op(0x700c)],['\n\u3000<CLT 03>황<CLT 06>청<CLT>금<CLT>'],host);tick();tick();assert.equal(host.text,'');tick();assert.equal(host.text,'\n\u3000황');tick();tick();assert.equal(host.text,'\n\u3000황청');
 assert.deepEqual(host.runs.map(r=>[r.text,r.color]),[['\n\u3000','normal'],['황','yellow'],['청','blue']]);
 assert.equal(decodeDialogue('<CLT 99>사용자색<CLT>').runs[0].sourceColor,99);
});
test('unknown controls and null source stop at original PC before publishing replacement dialogue',()=>{
 for(const text of ['<WAIT 30>잘못됨',null]){const {vm,host}=create([...op(0x7001,0,0)], [text]);const pc=vm.pc;assert.equal(vm.run().event.kind,'blocked');assert.equal(vm.pc,pc);assert.equal(host.sourceText,'');assert.equal(host.busy,false);}
 assert.throws(()=>decodeDialogue('<CLT>'));assert.throws(()=>decodeDialogue('<CLT 3>unclosed'));
 const host=new DialogueHost();assert.equal(host.readFlag(0x2706),undefined);
});
test('source oneshot block is consumed as metadata and never executes its text as normal dialogue',()=>{
 const code=[...op(0x7030,0,10,0,0,0,1,0,0),...op(0x701b,2,32),...op(0x7007,0,0,0,35,100),...op(0x7001,0,0),...op(0x7018,2,32),...op(0x701a,6,0,0,5),...op(0x7025)];
 let voices=0;const host=new DialogueHost({oneShotTicks:[296,64,96],onOneShotVoice:entry=>{voices++;assert.deepEqual(entry.voice,{speaker:0,bank:0,line:35,volume:100});}}),{vm}=create(code,['누가 좀… 도와줘요…!\n'],host);
 assert.equal(vm.run().event.kind,'boundary');assert.equal(vm.work[6],5);assert.equal(host.revealing,false);assert.equal(host.busy,false);assert.equal(host.oneShotBusy,true);assert.equal(host.currentOneShot?.text,'누가 좀… 도와줘요…!\n');assert.equal(voices,0);
 assert.equal(host.update(32).hold,false);assert.equal(voices,1);host.update(32);for(let i=0;i<40;i++)host.update(32,{advance:true});assert.equal(host.oneShotBusy,true);assert.equal(host.currentOneShot?.opacity,4096);
 host.completeOneShotVoice(host.currentOneShot!.serial,'ended');for(let i=0;i<33;i++)host.update(32);assert.equal(host.oneShotBusy,false);
});
test('oneshot native resource timing is required and failed voice is not treated as completion',()=>{
 const code=[...op(0x7030,0,10,0,0,0,1,0,0),...op(0x701b,0,9),...op(0x7007,0,0,0,1,100),...op(0x7001,0,0),...op(0x7018,0,9),...op(0x7025)];
 const missing=create(code,['대사\n']);assert.equal(missing.vm.run().event.kind,'blocked');assert.equal(missing.host.oneShotBusy,false);
 const host=new DialogueHost({oneShotTicks:[0,0,0]}),{vm}=create(code,['대사\n'],host);vm.run();const serial=host.currentOneShot!.serial;host.completeOneShotVoice(serial,'failed');for(let i=0;i<40;i++)host.update(32);assert.equal(host.currentOneShot?.voiceState,'failed');assert.equal(host.oneShotBusy,true);
});
test('oneshot replacement releases earlier playback and ignores its late completion',()=>{
 const released:number[]=[];
 const host=new DialogueHost({oneShotTicks:[32,64,96],onOneShotRelease:entry=>released.push(entry.serial)});
 const lin=(line:number)=>create([...op(0x7030,0,10,0,0,0,1,0,0),...op(0x701b,0,9),
  ...op(0x7007,0,0,0,line,100),...op(0x7001,0,0),...op(0x7018,0,9),...op(0x7025)],['Voice\n'],host).vm;
 lin(1).run();
 const first=host.currentOneShot!;
 host.advanceOneShot(32);
 host.completeOneShotVoice(first.serial,'playing');
 lin(1).run();
 assert.equal(host.currentOneShot,first);
 lin(2).run();
 assert.deepEqual(released,[first.serial]);
 host.completeOneShotVoice(first.serial,'ended');
 assert.equal(host.currentOneShot?.voiceState,'pending');
});
test('Steam LIN random ONESHOT uses localized BND rows, the shared RNG and the existing ring',async()=>{
 const reader=await localCpkReader();
 try{
  const [table,layout,portraits,params,sound]=await Promise.all([
   reader.bytes(NATIVE_DIALOGUE_FILES.oneShotGroups),reader.bytes('data/_scr/ONESHOT.bnl'),reader.bytes('data/_scr/cicon_uv.bnu'),
   reader.bytes('data/_dat/params64.bnd'),reader.bytes('data/_dat/sound64.bnd'),
  ]);
  const groups=new NativeOneShotGroups(table),geometry=new NativeOneShotLayout(layout,portraits,params);
  assert.deepEqual([1,2,3,4,5,6,7].map(group=>groups.group(group).length),[6,7,3,5,3,3,3]);
  const fixed=(min:number,max:number)=>{assert.deepEqual([min,max],[100,1000]);return max;};
  const fixedRow=groups.select(1,3,fixed);
  assert.deepEqual(fixedRow.voice,{speaker:1,bank:7,line:23,volume:100});
  assert.notEqual(fixedRow.sourceText,groups.select(1,0,fixed).sourceText);
  assert.throws(()=>groups.select(0,3,()=>assert.fail('invalid group must not consume RNG')),/group unavailable/);
  const cases=[['e51_000_001.lin',1],['e57_003_002.lin',2],['e50_006_001.lin',3],['e77_000_004.lin',5],['e77_000_004.lin',6],['e56_001_002.lin',7]] as const;
  for(const [name,group] of cases){
   for(const {voice} of groups.group(group)){
    assert.ok(voice);
    const cue=resolveNativeVoice(sound,voice);
    assert.equal(cue.sheetId,0);
    assert.ok(reader.index.assets.some(asset=>asset.path===cue.acbPath));
   }
   const source=await reader.bytes('data/_scr/ha/'+name);
   for(const file of [decodeLin(source),readPreparedLin(prepareLinArtifact(source))]){
    const commands=decodeLinInstructions(file),site=commands.find(c=>c.opcode===0x7030&&c.operands[1]===10&&c.operands[3]===76&&c.operands[7]===group);
    assert.ok(site);
    const jump=decodeLinInstructionAt(file,site.nextOffset),label=decodeLinInstructionAt(file,jump.nextOffset);
    assert.equal(jump.opcode,0x701b);assert.equal(label.opcode,0x7018);assert.deepEqual(label.operands,jump.operands);
    const random=NativeRandom.seeded(12),oracle=NativeRandom.seeded(12);
    const playback:number[]=[],released:number[]=[];
    const host=new DialogueHost({oneShotTicks:decodeDialogueTiming(params),oneShotLayout:(speaker,lines)=>geometry.row(speaker,lines),
     oneShotRandom:id=>groups.select(id,3,random.inclusive),
     onOneShotVoice:entry=>playback.push(entry.serial),onOneShotRelease:entry=>released.push(entry.serial)});
    const enter=()=>new LinMachine(file,{entryOffset:site.offset,work:new Int32Array(48),flags:new Uint32Array(64),host,scriptHost:true});
    const vm=enter(),expected=groups.select(group,3,oracle.inclusive);
    assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,label.nextOffset);
    const active=host.currentOneShot!;
    assert.equal(active.textIndex,-1);assert.equal(active.sourceText,expected.sourceText);
    assert.equal(active.speakerId,expected.speakerId);assert.deepEqual(active.voice,expected.voice);
    assert.equal(random.index,oracle.index);assert.deepEqual(playback,[]);
    host.advanceOneShot(32);host.completeOneShotVoice(active.serial,'playing');
    assert.deepEqual(playback,[active.serial]);
    assert.equal(enter().step().kind,'continue');assert.deepEqual(released,[active.serial]);
    assert.notEqual(host.currentOneShot?.serial,active.serial);
    host.completeOneShotVoice(active.serial,'ended');
    assert.equal(host.currentOneShot?.voiceState,'pending');
   }
  }
 }finally{await reader.close();}
});
test('PARAMS64 duration fields follow relocated primary-array pointer and native scaling',()=>{
 const b=Buffer.alloc(1100);b.writeUInt32LE(3);b.writeBigUInt64LE(128n,24);b.writeUInt32LE(240,32);b.writeUInt32LE(296,128+872);b.writeUInt32LE(180,128+928);b.writeUInt32LE(240,128+932);assert.deepEqual(decodeDialogueTiming(b),[296,5760,7680]);const bad=Buffer.from(b);bad.writeBigUInt64LE(1000n,24);assert.throws(()=>decodeDialogueTiming(bad));
});
test('09D810 speaker visibility is independent of retained speaker ID; closing and reopening the same speaker runs fl_in',()=>{
 const changes:number[][]=[],windows:boolean[]=[],host=new DialogueHost({onSpeaker:(next,previous)=>changes.push([next,previous]),onWindow:v=>windows.push(v)});
 const {tick}=create([...op(0x7019,1),...op(0x7015,1),...op(0x7015,1),...op(0x7015,2),...op(0x7019,0),...op(0x7015,2),...op(0x7015,72),...op(0x7015,72)],[],host);
 for(let i=0;i<8;i++)tick();assert.deepEqual(changes,[[1,-1],[2,1],[-1,2],[2,-1],[-1,2]]);assert.deepEqual(windows,[true,false]);
});
