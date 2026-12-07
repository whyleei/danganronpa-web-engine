import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../tools/local-cpk-reader.ts';
import {resolveNativeVoice,resolveNativeBgm,resolveNativeSe,resolveAcbWave,AcbWaveResolver} from '../src/server/sound-cues.ts';
import {parseUtf} from '../src/assets/utf.ts';
import {readAwb} from '../src/formats/inspect.ts';

/** Independent minimal UTF serializer: all values are explicit row values. */
function utf(name:string,rows:Record<string,number|string|Buffer>[]):Buffer{
 const columns=Object.keys(rows[0]??{}),types=columns.map(k=>Buffer.isBuffer(rows[0][k])?11:typeof rows[0][k]==='string'?10:4),strings:Buffer[]=[],offsets=new Map<string,number>();let stringSize=0;
 const intern=(s:string)=>{if(!offsets.has(s)){offsets.set(s,stringSize);const b=Buffer.from(s+'\0');strings.push(b);stringSize+=b.length;}return offsets.get(s)!;};intern(name);columns.forEach(intern);rows.forEach(r=>columns.forEach(k=>{if(typeof r[k]==='string')intern(r[k] as string);}));
 const stride=types.reduce((n,t)=>n+(t===11?8:4),0),rowsAt=32+columns.length*5,stringsAt=rowsAt+stride*rows.length,dataAt=stringsAt+stringSize,data=rows.flatMap(r=>columns.filter(k=>Buffer.isBuffer(r[k])).map(k=>r[k] as Buffer)),b=Buffer.alloc(dataAt+data.reduce((n,a)=>n+a.length,0));
 b.write('@UTF');b.writeUInt32BE(b.length-8,4);b.writeUInt16BE(rowsAt-8,10);b.writeUInt32BE(stringsAt-8,12);b.writeUInt32BE(dataAt-8,16);b.writeUInt32BE(intern(name),20);b.writeUInt16BE(columns.length,24);b.writeUInt16BE(stride,26);b.writeUInt32BE(rows.length,28);
 columns.forEach((k,i)=>{b[32+i*5]=0x50|types[i];b.writeUInt32BE(intern(k),33+i*5);});let at=rowsAt,blob=0;for(const r of rows)for(const [i,k]of columns.entries()){const v=r[k];if(types[i]===11){const a=v as Buffer;b.writeUInt32BE(blob,at);b.writeUInt32BE(a.length,at+4);a.copy(b,dataAt+blob);blob+=a.length;at+=8;}else{b.writeUInt32BE(types[i]===10?intern(v as string):v as number,at);at+=4;}}
 Buffer.concat(strings).copy(b,stringsAt);return b;
}
const pair=(a:number,b:number)=>{const out=Buffer.alloc(4);out.writeUInt16BE(a);out.writeUInt16BE(b,2);return out;};
const note=()=>Buffer.concat([Buffer.from([7,208,4]),pair(2,0),Buffer.from([0,0,0])]);
function fixture(overrides:Record<string,Record<string,number|string|Buffer>[]>={}){
 const tables:Record<string,Record<string,number|string|Buffer>[]>={
  CueTable:[{CueId:10,ReferenceType:1,ReferenceIndex:0,Length:1000},{CueId:20,ReferenceType:2,ReferenceIndex:0,Length:1000},{CueId:30,ReferenceType:3,ReferenceIndex:0,Length:1000}],
  SequenceTable:[{Type:0,PlaybackRatio:100,NumTracks:1,TrackIndex:Buffer.from([0,0]),CommandIndex:0}],
  TrackTable:[{EventIndex:0,CommandIndex:0,TargetType:0,TargetAcbName:''}],TrackEventTable:[{Command:note()}],
  SynthTable:[{Type:0,ReferenceItems:pair(1,0),CommandIndex:0}],
  WaveformTable:[{Streaming:1,StreamAwbId:51,MemoryAwbId:65535,StreamAwbPortNo:0,EncodeType:2,SamplingRate:48000,NumChannels:1,NumSamples:48000,LoopFlag:2,ExtensionData:0}],
  WaveformExtensionDataTable:[{LoopStart:12000,LoopEnd:48000}],
  SeqCommandTable:[{Command:Buffer.from([0,0,0])}],TrackCommandTable:[{Command:Buffer.from([0,0,0])}],SynthCommandTable:[{Command:Buffer.from([0,0,0])}],...overrides
 };return utf('Header',[Object.fromEntries(Object.entries(tables).map(([k,v])=>[k,utf(k,v)]))]);
}
function soundFixture(){const b=Buffer.alloc(1400);b.writeBigUInt64LE(200n,40);b.writeUInt32LE(1,48);b.writeBigUInt64LE(264n,56);b.writeUInt32LE(2,64);b.writeBigUInt64LE(320n,104);b.writeUInt32LE(1,112);b.writeBigUInt64LE(1200n,200);b.writeBigUInt64LE(1220n,208);b.write('SEPK_STATIC.acb\0',1200);b.write('SEPK_STATIC.awb\0',1220);b.writeInt32LE(5,320);b.writeBigUInt64LE(500n,320+8+2*8);b.writeUInt32LE(4,320+72+2*4);b.writeInt16LE(0,500+3*16);b.writeInt16LE(1535,502+3*16);b.writeInt16LE(7,264+16);return b;}
test('SOUND voice actor/bank/line IDs relocate to sheet files and cue, with explicit locale',()=>{
 const b=soundFixture(),before=Buffer.from(b);assert.deepEqual(resolveNativeVoice(b,{speaker:5,bank:2,line:3}),{sheetId:0,cueId:1535,acbPath:'data/_snd_pc/jp/SEPK_STATIC.acb',awbPath:'data/_snd_pc/jp/SEPK_STATIC.awb'});assert.match(resolveNativeVoice(b,{speaker:5,bank:2,line:3},'en').awbPath,/\/en\//);assert.equal(resolveNativeBgm(b,1).cueId,7);assert.deepEqual(b,before);
 for(const voice of[{speaker:6,bank:2,line:3},{speaker:5,bank:8,line:3},{speaker:5,bank:2,line:4},{speaker:5,bank:0,line:0}])assert.throws(()=>resolveNativeVoice(b,voice));assert.throws(()=>resolveNativeVoice(b,{speaker:5,bank:2,line:3},'../jp'));
 const bad=Buffer.from(b);bad.writeBigUInt64LE(1300n,320+8+2*8);bad.writeUInt32LE(100,320+72+2*4);assert.throws(()=>resolveNativeVoice(bad,{speaker:5,bank:2,line:3}),/outside/);
});
test('ACB direct/synth/sequence graphs select the same AWB ID, retaining loop/sample metadata',()=>{
 const acb=fixture(),resolver=new AcbWaveResolver(acb);for(const id of[10,20,30]){const wave=resolver.resolve(id);assert.equal(wave.waveId,51);assert.equal(wave.duration,1);assert.equal(wave.sampleRate,48000);assert.equal(wave.channels,1);assert.equal(wave.loop,true);assert.equal(wave.loopStartSample,12000);assert.equal(wave.loopEndSample,48000);assert.equal(wave.cueDurationMs,1000);assert.equal(wave.parameterSemantics,'preserved-not-applied');}
 assert.equal(resolveAcbWave(acb,30).waveId,51);assert.throws(()=>resolver.resolve(999),/missing/);
});
test('Unknown ACB commands, circular references and corrupt indices fail closed in a single-wave projection',()=>{
 const cases=[fixture({SequenceTable:[{Type:1,NumTracks:1,TrackIndex:Buffer.from([0,0])}]}),fixture({SequenceTable:[{Type:0,NumTracks:2,TrackIndex:Buffer.from([0,0,0,1])}]}),fixture({SynthTable:[{Type:0,ReferenceItems:Buffer.concat([pair(1,0),pair(1,0)])}]}),fixture({SynthTable:[{Type:0,ReferenceItems:pair(2,0)}]}),fixture({TrackEventTable:[{Command:Buffer.from([0,1,0])}]}),fixture({TrackEventTable:[{Command:Buffer.from([7,208,4,0,2])}]}),fixture({TrackEventTable:[{Command:Buffer.concat([note().subarray(0,7),note()])}]}),fixture({SynthTable:[{Type:0,ReferenceItems:pair(1,99)}]})];for(const source of cases)assert.throws(()=>resolveAcbWave(source,30));
 const bad=fixture();bad.writeUInt32BE(0xffffffff,4);assert.throws(()=>new AcbWaveResolver(bad));
});
test('ACB 2001 accumulates relative waits on each track and passes the time through nested notes',()=>{
 const wait=(ms:number)=>Buffer.concat([Buffer.of(7,209,4),pair(0,ms)]);
 const body=note().subarray(0,7);
 const resolver=new AcbWaveResolver(fixture({
  SequenceTable:[{Type:0,NumTracks:2,TrackIndex:Buffer.of(0,0,0,1)},{Type:0,NumTracks:1,TrackIndex:Buffer.of(0,2)}],
  TrackTable:[{EventIndex:0},{EventIndex:1},{EventIndex:2}],
  TrackEventTable:[{Command:Buffer.concat([wait(150),Buffer.of(7,208,4),pair(3,1),wait(35),note()])},
   {Command:note()},{Command:Buffer.concat([wait(10),note()])}]
 }));
 assert.deepEqual(resolver.resolvePlayback(30).waves.map(w=>[w.waveId,w.startMs]),[[51,160],[51,185],[51,0]]);
 assert.deepEqual(resolver.candidateWaves(30).map(w=>w.startMs),[160,185,0]);
 const trailing=new AcbWaveResolver(fixture({TrackEventTable:[{Command:Buffer.concat([body,wait(10),Buffer.alloc(3)])}]}));
 assert.throws(()=>trailing.resolvePlayback(30),/trailing track wait/);
});
test('ACB mixes simultaneous notes and preserves weighted no-repeat selection per playback client',()=>{
 const event=Buffer.concat([note().subarray(0,7),Buffer.from([7,208,4]),pair(1,1),Buffer.alloc(3)]);
 const wave={Streaming:0,MemoryAwbId:97,StreamAwbId:65535,StreamAwbPortNo:65535,
  EncodeType:2,SamplingRate:48000,NumChannels:1,NumSamples:2400,LoopFlag:1};
 const resolver=new AcbWaveResolver(fixture({
  SequenceTable:[{Type:4,NumTracks:2,TrackIndex:Buffer.from([0,0,0,1]),TrackValues:Buffer.from([0,75,0,25])}],
  TrackTable:[{EventIndex:0},{EventIndex:1}],TrackEventTable:[{Command:event},{Command:note()}],
  WaveformTable:[wave,{...wave,MemoryAwbId:98}]
 }));
 const first=resolver.resolvePlayback(30,{},()=>.70);
 assert.deepEqual(first.waves.map(w=>w.waveId),[97,98]);
 const second=resolver.resolvePlayback(30,first.selection,()=>0);
 assert.deepEqual(second.waves.map(w=>w.waveId),[97]);
 assert.deepEqual(second.selection,{'3_0':1});
 assert.deepEqual(first.selection,{'3_0':0});
 assert.deepEqual(resolver.resolvePlayback(30,{},()=>.80).selection,{'3_0':1});
 assert.deepEqual(resolver.candidateWaves(30).map(w=>w.waveId),[97,98,97]);
});
test('Steam gate effects resolve their wave, timed 7101 stop, and AISAC curves',{skip:!existsSync('dataset.local.json')},async()=>{
 const cpk=await localCpkReader();
 try{
  const sound=await cpk.bytes('data/_dat/sound64.bnd'),stop=resolveNativeSe(sound,661),target=resolveNativeSe(sound,660);
  assert.equal(stop.acbPath,target.acbPath);
  const resolver=new AcbWaveResolver(await cpk.bytes(stop.acbPath));
  const {waves,actions}=resolver.resolvePlayback(stop.cueId);
  assert.deepEqual(waves.map(w=>[w.waveId,w.startMs]),[[385,0]]);
  assert.deepEqual(actions,[{kind:'stop-cue',cueId:target.cueId,startMs:50}]);
  assert.equal(resolver.candidateWaves(stop.cueId)[0].waveId,385);
  assert.throws(()=>resolver.resolve(stop.cueId),/action playback owner/);
  for(const [id,kind,points] of [
   [660,'detune',[[0,-2400],[334,-1036]]],
   [1241,'detune',[[0,-935],[334,-2400]]],
   [1242,'gain',[[206,1],[894,0]]],
  ] as const){
   const result=resolver.resolvePlayback(resolveNativeSe(sound,id).cueId);
   assert.equal(result.waves[0].waveId,id===1242?385:384);
   assert.deepEqual(result.waves[0].automation,[{kind,startMs:0,points}]);
   if(id===1242)assert.deepEqual(result.actions,[{kind:'stop-cue',cueId:360,startMs:50}]);
  }
  // BallMnkm_rollSpeed is an external graph with no default or bound
  // setter on this path. Its installed loop remains playable at base pitch.
  const rolling=resolveNativeSe(sound,228),acb=await cpk.bytes(rolling.acbPath);
  const loop=new AcbWaveResolver(acb).resolve(rolling.cueId);
  assert.deepEqual([loop.waveId,loop.sampleRate,loop.loop,loop.loopStartSample,loop.loopEndSample],
   [86,48000,true,75771,202057]);
  assert.equal(loop.automation,undefined);
  const bank=parseUtf(acb).rows[0].AwbFile;
  assert.ok(Buffer.isBuffer(bank));
  const member=readAwb(bank).waves.find((wave:{id:number})=>wave.id===loop.waveId);
  assert.ok(member?.size>0);
 }finally{await cpk.close();}
});

test('Steam cut-in effects resolve action-only categories and delayed subcues',{skip:!existsSync('dataset.local.json')},async()=>{
 const cpk=await localCpkReader();
 try{
  const sound=await cpk.bytes('data/_dat/sound64.bnd'),close=resolveNativeSe(sound,1026),open=resolveNativeSe(sound,1032);
  assert.equal(close.acbPath,open.acbPath);
  const resolver=new AcbWaveResolver(await cpk.bytes(open.acbPath));
  const end=resolver.resolvePlayback(close.cueId),start=resolver.resolvePlayback(open.cueId);
  assert.equal(end.waves.length,0);
  const ramps=(actions:typeof end.actions)=>actions.map(a=>{
   assert.equal(a.kind,'category-ramp');
   return [a.categoryId,a.parameter,a.value,Math.round(a.velocity*10)/10];
  });
  assert.deepEqual(ramps(end.actions),[[2,'gain',.4,10],[2,'high-cutoff',1,10],[1,'gain',.8,10]]);
  assert.deepEqual(start.waves.map(w=>[w.waveId,w.categoryId]),[[446,0]]);
  assert.deepEqual(start.actions.map(a=>{
   assert.equal(a.kind,'start-cue');assert.equal(a.plan.waves.length,0);
   return [a.cueId,a.startMs,ramps(a.plan.actions)];
  }),[[160,0,[[2,'gain',.12,.5]]],[154,1167,[[2,'gain',.4,.3],[2,'high-cutoff',1,.3]]],
   [169,0,[[1,'gain',.24,10]]],[164,1167,[[1,'gain',.8,.3]]]]);
  assert.equal(resolver.resolve(7).categoryId,2);
  assert.equal(resolver.resolve(1500).categoryId,3);
  assert.deepEqual(resolver.candidateWaves(open.cueId).map(w=>w.waveId),[446]);
 }finally{await cpk.close();}
});

test('Steam Big Bang bomb resolves its track-local AISAC and loop wave',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const sound=await reader.bytes('data/_dat/sound64.bnd'),cue=resolveNativeSe(sound,572);
  const acb=await reader.bytes(cue.acbPath),resolver=new AcbWaveResolver(acb);
  const wave=resolver.resolve(cue.cueId);
  assert.deepEqual([wave.waveId,wave.sampleRate,wave.loop,wave.loopStartSample,wave.loopEndSample],[11,44100,true,24108,72324]);
  assert.deepEqual(wave.namedControls,[{kind:'detune',name:'BigBang_bomDistance',points:[[0,-533],[Math.fround(.8),152],[1,818]]}]);
  assert.equal(wave.automation,undefined);
  assert.deepEqual(resolver.candidateWaves(cue.cueId).map(w=>w.waveId),[11]);
  const bank=parseUtf(acb).rows[0].AwbFile;
  assert.ok(Buffer.isBuffer(bank));
  assert.ok(readAwb(bank).waves.some((member:{id:number;size:number})=>member.id===wave.waveId&&member.size>0));
 }finally{await reader.close();}
});
