import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';
import {existsSync} from 'node:fs';
import {NativeBgmVolume} from '../../src/runtime/gameplay-host.ts';
import {NativeEventSoundTable} from '../../src/runtime/native-event-sound.ts';
import {AcbWaveResolver,resolveNativeSe} from '../../src/server/sound-cues.ts';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeLin,decodeLinInstructionAt} from '../../src/formats/lin.ts';

const createBgmVolume=(volume:number)=>new NativeBgmVolume(volume);

test('shared voice slots include pending loads and the native stop releases all eight',async t=>{
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:class {state='running';close(){return Promise.resolve();}},configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 const pending:AbortSignal[]=[];
 t.mock.method(globalThis,'fetch',(_url:string,init:RequestInit)=>new Promise<Response>((_resolve,reject)=>{
  const signal=init.signal!;pending.push(signal);signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 }));
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:()=>assert.fail('Stopped voice entered asset loading')},new AbortController(),()=>{},createBgmVolume);
 try{
  const requests=Array.from({length:9},(_,line)=>audio.voice({speaker:9,bank:5,line,volume:100}));
  await settle();
  assert.equal(pending.length,8);
  assert.equal(audio.voiceBusy(),true);
  audio.stopVoices();
  assert.equal(audio.voiceBusy(),false);
  assert.ok(pending.every(signal=>signal.aborted));
  await Promise.all(requests);
  const restarted=audio.voice({speaker:9,bank:5,line:35,volume:100});
  await settle();
  assert.equal(pending.length,9);
  audio.dispose();
  await restarted;
  assert.equal(audio.voiceBusy(),false);
 }finally{audio.dispose();}
});

test('all effect callers share 32 live slots and a cancelled request releases its own slot immediately',async t=>{
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:class {state='running';close(){return Promise.resolve();}},configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 const pending=new Map<number,{signal:AbortSignal,finish:(reply:Response)=>void}>();
 t.mock.method(globalThis,'fetch',(url:string,init:RequestInit)=>new Promise<Response>((resolve,reject)=>{
  const signal=init.signal!,query=new URL(url,'http://localhost').searchParams;
  pending.set(Number(query.get('id')),{signal,finish:resolve});
  signal.addEventListener('abort',()=>reject(signal.reason),{once:true});
 }));
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:()=>assert.fail('No wave should be downloaded')},new AbortController(),()=>{},createBgmVolume);
 const requests:Promise<void>[]=[];
 const start=(id:number,options={})=>{
  const handle=audio.startEffect(id,100,options);
  requests.push(handle.done);
  return handle;
 };
 try{
  requests.push(audio.effect(10));
  const handles=Array.from({length:31},(_,index)=>start(11+index,{pan:90,mix:()=>({volume:30,pan:10})}));
  assert.ok(handles.every(handle=>handle.accepted));
  assert.equal(start(42).accepted,false);
  await settle();
  assert.equal(pending.size,32);
  handles[0].stop();
  const replacement=start(43);
  assert.equal(replacement.accepted,true);
  await handles[0].done;
  handles[0].stop();
  assert.equal(start(44).accepted,false);
  await settle();
  assert.equal(pending.get(11)!.signal.aborted,true);
  assert.equal(pending.get(43)!.signal.aborted,false);
  pending.get(43)!.finish(Response.json({silent:true}));
  await replacement.done;
  assert.equal(start(45).accepted,true);
  assert.equal(start(46).accepted,false);
  audio.stopEffects();
  assert.equal(start(47).accepted,true);
  await settle();
  assert.deepEqual([...pending].filter(([id,entry])=>!entry.signal.aborted&&id!==43).map(([id])=>id),[47]);
 }finally{audio.dispose();await Promise.allSettled(requests);}
});

test('Steam BD120 and BD1B0 select only priority 255 cues, including an already requested decode',{skip:!existsSync('dataset.local.json')},async t=>{
 const cpk=await localCpkReader();
 t.after(()=>cpk.close());
 const soundTable=await cpk.bytes('data/_dat/sound64.bnd'),table=new NativeEventSoundTable(soundTable);
 const select=(id:number)=>resolveNativeSe(soundTable,id);
 const bank=new AcbWaveResolver(await cpk.bytes(select(720).acbPath));
 assert.equal(table.priority(720),255);assert.equal(table.priority(2),200);
 const started:{wave:number;offset:number;source:{stopped:boolean;onended:(()=>void)|null}}[]=[];
 let now=0,delay!:()=>void;
 const delayedWave=new Promise<void>(resolve=>{delay=resolve;});
 class TestAudioContext {
  state='running';destination={};
  get currentTime(){return now;}
  async decodeAudioData(bytes:ArrayBuffer){return {duration:12,wave:new DataView(bytes).getUint16(0)};}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  createBufferSource(){
   const source={buffer:{wave:0},stopped:false,onended:null,connect(){},disconnect(){},
    start(_when:number,offset:number){started.push({wave:source.buffer.wave,offset,source});},stop(){source.stopped=true;}};
   return source;
  }
  close(){return Promise.resolve();}
 }
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:TestAudioContext,configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 let delayed=false;
 t.mock.method(globalThis,'fetch',async(url:string)=>{
  if(url.startsWith('/api/sound')){
   const cue=select(Number(new URL(url,'http://localhost').searchParams.get('id')));
   return Response.json({...cue,...bank.resolvePlayback(cue.cueId)});
  }
  const wave=Number(url.slice(6));
  if(delayed&&wave===224)await delayedWave;
  return new Response(Uint8Array.of(wave>>>8,wave&255),{headers:{'content-length':'2'}});
 });
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:(_path:string,_format:string,{waveId}:{waveId:number})=>'/wave/'+waveId},new AbortController(),()=>{},createBgmVolume,(id:number)=>table.priority(id));
 const requests:Promise<void>[]=[];
 try{
  requests.push(audio.effect(2),audio.effect(720));await settle();
  const normal=started.find(item=>item.wave===320)!.source,loop=started.find(item=>item.wave===224)!.source;
  delayed=true;
  requests.push(audio.effect(720));await settle();
  now=.25;audio.pauseExistingEffects();
  assert.equal(normal.stopped,false);assert.equal(loop.stopped,true);
  delay();await settle();
  assert.equal(started.length,2);
  now=2;audio.pauseExistingEffects(false);
  assert.deepEqual(started.slice(2).map(item=>[item.wave,item.offset]),[[224,.25],[224,0]]);
  audio.stopPriorityEffects();
  assert.ok(started.slice(2).every(item=>item.source.stopped));
  assert.equal(normal.stopped,false);
  normal.onended!();
  await Promise.all(requests);
 }finally{delay();audio.dispose();await Promise.allSettled(requests);}
});

test('a cut-in resumes ONESHOT waves at their offsets without restarting ordinary audio',async t=>{
 const starts:{when:number;offset:number;track:Track}[]=[];
 type Track={stopped:boolean;onended:(()=>void)|null};
 const clock={currentTime:4};
 class TestAudioContext {
  get currentTime(){return clock.currentTime;}
  state='running';
  destination={};
  async decodeAudioData(){return {duration:3};}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  createBufferSource(){
   const track={stopped:false,onended:null,connect(){},disconnect(){},
    start(when:number,offset:number){starts.push({when,offset,track});},stop(){track.stopped=true;}};
   return track;
  }
  close(){return Promise.resolve();}
 }
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:TestAudioContext,configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 t.mock.method(globalThis,'fetch',async (url:string)=>url.startsWith('/api/sound')?
  Response.json({awbPath:'bank',waves:[{waveId:1},{waveId:2,startMs:1000}]}):
  new Response(Uint8Array.of(1),{headers:{'content-length':'1'}}));
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const controller=new AbortController(),audio=createGameSound({assetUrl:async()=>'/asset'},controller,()=>{},createBgmVolume);
 try{
  let voiceStarts=0;
  const line={speaker:1,bank:0,line:2,volume:100};
  const dialogue=audio.voice(line,{oneShot:true,onPlaying:()=>voiceStarts++}),other=audio.voice(line);
  await settle();
  assert.equal(voiceStarts,1);assert.equal(starts.length,4);
  const first=starts[0],delayed=starts[1],otherFirst=starts[2],otherDelayed=starts[3];
  assert.deepEqual([first.when,delayed.when],[4,5]);
  clock.currentTime=4.5;audio.pauseOneShots(true);
  assert.equal(first.track.stopped,true);assert.equal(delayed.track.stopped,true);
  assert.equal(otherFirst.track.stopped,false);assert.equal(otherDelayed.track.stopped,false);
  clock.currentTime=10;audio.pauseOneShots(false);
  const resumed=starts.slice(4);
  assert.deepEqual(resumed.map(({when,offset})=>[when,offset]),[[10,.5],[10.5,0]]);
  assert.equal(voiceStarts,1);
  for(const {track} of resumed.concat([otherFirst,otherDelayed]))track.onended!();
  await Promise.all([dialogue,other]);
 }finally{audio.dispose();}
});

test('a scheduled ACB stop survives a paused cue and stops only matching bank instances',async t=>{
 const clock={now:2};
 type Source={stopTime:number|undefined;onended:(()=>void)|null;connect:()=>void;disconnect:()=>void;start:()=>void;stop:(time?:number)=>void};
 const notes:Source[]=[],timers:Source[]=[];
 const source=()=>{const item:Source={stopTime:undefined,onended:null,connect(){},disconnect(){},start(){},stop(time=clock.now){item.stopTime=time;}};return item;};
 class TestAudioContext {
  get currentTime(){return clock.now;}
  state='running';destination={};
  async decodeAudioData(){return {duration:3};}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  createBufferSource(){const item=source();notes.push(item);return item;}
  createConstantSource(){const timer=Object.assign(source(),{offset:{value:0}});timers.push(timer);return timer;}
  close(){return Promise.resolve();}
 }
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:TestAudioContext,configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 t.mock.method(globalThis,'fetch',async (url:string)=>{
  if(!url.startsWith('/api/sound'))return new Response(Uint8Array.of(1),{headers:{'content-length':'1'}});
  const id=new URL(url,'http://localhost').searchParams.get('id');
  const actions=id==='661'?[{kind:'stop-cue',cueId:860,startMs:50}]:[];
  return Response.json({acbPath:id==='670'?'other-bank':'stage-bank',awbPath:'bank',cueId:id==='661'?861:860,waves:[{waveId:1}],actions});
 });
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:async()=>'/asset'},new AbortController(),()=>{},createBgmVolume);
 const started:Promise<void>[]=[];
 try{
  started.push(audio.effect(660),audio.effect(670));await settle();
  started.push(audio.effect(661,100,{oneShot:true}));await settle();
  assert.equal(timers[0].stopTime,2.05);
  const cancelled=timers[0].onended!;
  clock.now=2.02;audio.pauseOneShots(true);cancelled();
  assert.equal(notes[0].stopTime,undefined);
  clock.now=3;audio.pauseOneShots(false);
  assert.ok(Math.abs(timers[1].stopTime!-3.03)<1e-9);
  clock.now=3.03;timers[1].onended!();
  assert.equal(notes[0].stopTime,3.03);assert.equal(notes[1].stopTime,undefined);
  notes[1].onended!();notes[3].onended!();
  await Promise.all(started);
 }finally{audio.dispose();await Promise.allSettled(started);}
});

test('AISAC ramps apply to source pitch and volume and resume at the detuned sample offset',async t=>{
 const clock={now:4},schedules:{kind:string;value:number;when:number}[]=[];
 const param=(kind:string)=>({value:0,setValueAtTime(value:number,when:number){schedules.push({kind,value,when});},
  linearRampToValueAtTime(value:number,when:number){schedules.push({kind,value,when});}});
 const starts:{when:number;offset:number}[]=[];
 class TestAudioContext {
  get currentTime(){return clock.now;}
  state='running';destination={};
  async decodeAudioData(){return {duration:3};}
  createGain(){return {gain:param('gain'),connect(){},disconnect(){}};}
  createBufferSource(){return {detune:param('detune'),onended:null,connect(){},disconnect(){},stop(){},start(when:number,offset:number){starts.push({when,offset});}};}
  close(){return Promise.resolve();}
 }
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:TestAudioContext,configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 t.mock.method(globalThis,'fetch',async(url:string)=>url.startsWith('/api/sound')?Response.json({awbPath:'bank',waves:[{waveId:384,automation:[
  {kind:'detune',startMs:0,points:[[0,-2400],[334,-1036]]},{kind:'gain',startMs:0,points:[[206,1],[894,0]]},
 ]}]}):new Response(Uint8Array.of(1),{headers:{'content-length':'1'}}));
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:async()=>'/asset'},new AbortController(),()=>{},createBgmVolume);
 const effect=audio.startEffect(660,100,{oneShot:true});
 try{
  await settle();
  assert.deepEqual(starts,[{when:4,offset:0}]);
  assert.deepEqual(schedules.map(({kind,value})=>[kind,value]),[['detune',-2400],['detune',-1036],['gain',1],['gain',1],['gain',0]]);
  clock.now=4.25;audio.pauseOneShots(true);
  clock.now=5;audio.pauseOneShots(false);
  assert.equal(starts[1].when,5);
  const initialRate=.25,finalRate=2**((-2400+1364*.25/.334)/1200);
  const averageRate=(finalRate-initialRate)/Math.log(finalRate/initialRate);
  assert.ok(Math.abs(starts[1].offset-.25*averageRate)<1e-9);
  assert.ok(Math.abs(schedules[5].value-(-2400+1364*.25/.334))<1e-9);
  assert.ok(Math.abs(schedules[7].value-(1-(250-206)/(894-206)))<1e-9);
 }finally{effect.stop();await effect.done;audio.dispose();}
});

test('Steam named AISAC controls update the actual rescue loop and preserve its sample position',{skip:!existsSync('dataset.local.json')},async t=>{
 const cpk=await localCpkReader();
 t.after(()=>cpk.close());
 const cue=resolveNativeSe(await cpk.bytes('data/_dat/sound64.bnd'),1119);
 const playback=new AcbWaveResolver(await cpk.bytes(cue.acbPath)).resolvePlayback(cue.cueId);
 const wave=playback.waves[0];
 assert.equal(wave.waveId,462);assert.equal(wave.loop,true);
 assert.deepEqual(wave.namedControls,[{name:'deadCircle_speed',kind:'detune',points:[[0,2400],[1,-2400]]}]);
 assert.equal(wave.automation,undefined);
 let now=1;
 const rates:number[]=[],starts:number[]=[];
 class TestAudioContext {
  get currentTime(){return now;}
  state='running';destination={};
  async decodeAudioData(){return {duration:wave.duration};}
  createGain(){return {gain:{value:0},connect(){},disconnect(){}};}
  createBufferSource(){return {playbackRate:{setValueAtTime(value:number){rates.push(value);}},
   onended:null,connect(){},disconnect(){},stop(){},start(_when:number,offset:number){starts.push(offset);}};}
  close(){return Promise.resolve();}
 }
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:TestAudioContext,configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 t.mock.method(globalThis,'fetch',async(url:string)=>url.startsWith('/api/sound')?Response.json({...cue,...playback}):
  new Response(Uint8Array.of(1),{headers:{'content-length':'1'}}));
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:async()=>'/asset'},new AbortController(),()=>{},createBgmVolume);
 const effect=audio.startEffect(1119);
 try{
  effect.setControl('deadCircle_speed',1);
  await settle();
  assert.deepEqual(starts,[0]);assert.deepEqual(rates,[.25]);
  now=1.04;effect.setControl('deadCircle_speed',.5);
  now=1.06;effect.pause(true);
  effect.setControl('deadCircle_speed',0);
  now=2;effect.pause(false);
  assert.ok(Math.abs(starts[1]-.03)<1e-9);
  assert.deepEqual(rates,[.25,1,4]);
  assert.throws(()=>effect.setControl('deadCircle_speed',1.5),/Invalid named AISAC control/);
 }finally{effect.stop();await effect.done;audio.dispose();}
});

test('BGM cancels a pending Continue cue and changes gain on the next live stream',async t=>{
 let releaseUrl!:(url:string)=>void,seenUrl!:()=>void;
 const assetRequested=new Promise<void>(resolve=>{seenUrl=resolve;});
 const url=new Promise<string>(resolve=>{releaseUrl=resolve;});
 let elements=0;
 const transport:string[]=[];
 const nodes:TestGain[]=[];
 class TestGain {
  disconnected=false;
  schedules:[string,number,number][]=[];
  gain={value:1,setValueAtTime:(value:number,time:number)=>this.schedules.push(['set',value,time]),
   linearRampToValueAtTime:(value:number,time:number)=>this.schedules.push(['ramp',value,time])};
  connect(node:TestGain){return node;}
  disconnect(){this.disconnected=true;}
 }
 t.mock.method(globalThis,'fetch',async()=>Response.json({awbPath:'bank',waveId:63}));
 for(const [name,value] of [['AudioContext',class {state='running';currentTime=10;createGain(){const gain=new TestGain();nodes.push(gain);return gain;}createMediaElementSource(){return new TestGain();}close(){return Promise.resolve();}}],
  ['Audio',class {ended=false;id=++elements;async play(){transport.push('play '+this.id);}pause(){transport.push('pause '+this.id);}removeAttribute(){}load(){}}]] as const){
  const saved=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,name,saved);else Reflect.deleteProperty(globalThis,name);});
 }
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:()=>{seenUrl();return url;}},new AbortController(),()=>{},createBgmVolume);
 try{
  let current=true;
  const departed=audio.playBgm(52,100,0,()=>current);
  await assetRequested;
  current=false;
  releaseUrl('/cue');await departed;
  assert.equal(elements,0);
  const unsettled=audio.playBgm(63,100,45);
  await audio.stopBgm(16);
  await unsettled;
  assert.equal(elements,0);assert.equal(audio.playing(),false);
  await audio.playBgm(63,100,0);
  const resume=audio.holdBgm(),resumeNested=audio.holdBgm();
  resume();
  assert.deepEqual(transport,['play 1','pause 1']);
  resumeNested();resumeNested();
  assert.deepEqual(transport,['play 1','pause 1','play 1']);
  const gain=nodes[0].gain;
  audio.changeBgmVolume(50,2);assert.equal(gain.value,1);
  audio.advanceBgmVolume(32);assert.equal(gain.value,.75);
  audio.advanceBgmVolume(32);assert.equal(gain.value,.5);
  assert.equal(elements,1);
  await audio.stopBgm();audio.advanceBgmVolume(32);
  assert.equal(audio.playing(),false);
  await audio.playBgm(9,100,0,()=>true,45);
  const [,volume,envelope]=nodes;
  assert.deepEqual(envelope.schedules,[['set',0,10],['ramp',1,10.75]]);
  audio.changeBgmVolume(50,0);
  assert.equal(volume.gain.value,.5);
  assert.equal(envelope.schedules.length,2);
  const resumeAfterStop=audio.holdBgm();
  await audio.stopBgm();
  resumeAfterStop();
  assert.deepEqual(transport.slice(3),['pause 1','play 2','pause 2','pause 2']);
  assert.ok(volume.disconnected&&envelope.disconnected);
 }finally{audio.dispose();}
});

test('ACB subcues share the audio clock and replace only their category ramps',async t=>{
 const clock={now:4};
 function parameter(value:number){return {value,events:[] as [string,number,number][],
  cancelScheduledValues(when:number){this.events.push(['cancel',0,when]);},
  setValueAtTime(next:number,when:number){this.events.push(['set',next,when]);},
  linearRampToValueAtTime(next:number,when:number){this.events.push(['linear',next,when]);},
  exponentialRampToValueAtTime(next:number,when:number){this.events.push(['exp',next,when]);}};}
 class AudioNode {
  gain=parameter(1);frequency=parameter(0);Q={value:0};offset={value:0};
  onended:(()=>void)|null=null;target:AudioNode|null=null;stopTime?:number;
  connect(next:AudioNode){this.target=next;return next;}disconnect(){this.target=null;}
  start(){}stop(time?:number){this.stopTime=time;}
 }
 const notes:AudioNode[]=[],timers:AudioNode[]=[],filters:AudioNode[]=[];
 class TestAudioContext {
  get currentTime(){return clock.now;}
  state='running';destination=new AudioNode();
  async decodeAudioData(){return {duration:3};}
  createGain(){return new AudioNode();}
  createBufferSource(){const node=new AudioNode();notes.push(node);return node;}
  createConstantSource(){const node=new AudioNode();timers.push(node);return node;}
  createBiquadFilter(){const node=new AudioNode();filters.push(node);return node;}
  close(){return Promise.resolve();}
 }
 const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
 Object.defineProperty(globalThis,'AudioContext',{value:TestAudioContext,configurable:true});
 t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
 const ramp=(parameter:string,value:number,velocity:number)=>({kind:'category-ramp',categoryId:2,startMs:0,parameter,value,velocity});
 const start=(cueId:number,startMs:number,actions:unknown[])=>({kind:'start-cue',cueId,startMs,plan:{waves:[],actions}});
 t.mock.method(globalThis,'fetch',async (url:string)=>{
  if(!url.startsWith('/api/sound'))return new Response(Uint8Array.of(1),{headers:{'content-length':'1'}});
  const id=Number(new URL(url,'http://localhost').searchParams.get('id'));
  const actions=id===3?[start(7,0,[ramp('gain',.2,1),ramp('high-cutoff',.5,1)]),start(8,400,[ramp('gain',.8,1)])]:[];
  return Response.json({acbPath:'bank',awbPath:'bank',cueId:id,waves:id===3?[]:[{waveId:id,categoryId:id}],actions});
 });
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:async()=>'/asset'},new AbortController(),()=>{},createBgmVolume);
 const active=[audio.effect(1),audio.effect(2)];
 try{
  await settle();
  const [other,affected]=notes.map(note=>note.target!.target!);
  active.push(audio.effect(3));await settle();
  assert.deepEqual(affected.gain.events,[['cancel',0,4],['set',1,4],['linear',.2,4.8]]);
  assert.deepEqual(other.gain.events,[]);assert.equal(affected.target,filters[0]);
  assert.equal(filters[0].frequency.events[2][0],'exp');
  assert.ok(Math.abs(filters[0].frequency.events[2][1]-24*Math.sqrt(1000))<1e-9);
  assert.equal(timers[0].stopTime,4.4);
  clock.now=4.4;timers[0].onended!();
  const [[,value],[,destination,when]]=affected.gain.events.slice(-2);
  assert.ok(Math.abs(value-.6)<1e-9);assert.equal(destination,.8);assert.ok(Math.abs(when-4.6)<.002);
  const current=audio.startEffect(3);await settle();const stale=timers[1].onended!;
  current.stop();await current.done;
  const count=affected.gain.events.length;stale();assert.equal(affected.gain.events.length,count);
  notes.forEach(note=>note.onended!());await Promise.all(active);
 }finally{audio.dispose();await Promise.allSettled(active);}
});

test('Steam pursuit cue fades the active same-bank loops and stops them on its authored clock',{skip:!existsSync('dataset.local.json')},async t=>{
 const cpk=await localCpkReader();
 try{
  const [sound,lin]=await Promise.all([cpk.bytes('data/_dat/sound64.bnd'),cpk.bytes('data/_scr/ha/e84_005_005.lin')]);
  const file=decodeLin(lin),cueAt=(pc:number)=>{
   const c=decodeLinInstructionAt(file,pc);assert.equal(c.opcode,0x7009);return c.operands[0]*256+c.operands[1];
  };
  const trigger=cueAt(89),exit=cueAt(298),loopCue=resolveNativeSe(sound,trigger),exitCue=resolveNativeSe(sound,exit);
  assert.equal(loopCue.acbPath,exitCue.acbPath);
  const acb=new AcbWaveResolver(await cpk.bytes(loopCue.acbPath)),loop=acb.resolvePlayback(loopCue.cueId),finish=acb.resolvePlayback(exitCue.cueId);
  assert.deepEqual(loop.waves.map(w=>[w.waveId,w.loop]),[[333,true]]);
  assert.deepEqual(finish.waves.map(w=>w.waveId),[334]);
  assert.deepEqual(finish.actions,[{kind:'cue-gain-ramp',cueId:loopCue.cueId,startMs:0,value:0,velocity:Math.fround(.6)},
   {kind:'stop-cue',cueId:loopCue.cueId,startMs:834}]);
  assert.deepEqual(acb.candidateWaves(exitCue.cueId).map(w=>w.waveId),[334]);
  const clock={now:2};
  class AudioNode {
   target:AudioNode|null=null;stopped?:number;onended:(()=>void)|null=null;offset={value:0};
   gain={value:1,events:[] as [number,number][],
    cancelScheduledValues(_time:number){},setValueAtTime(value:number,time:number){this.events.push([value,time]);},
    linearRampToValueAtTime(value:number,time:number){this.events.push([value,time]);}};
   connect(node:AudioNode){this.target=node;return node;}
   disconnect(){this.target=null;}
   start(){}
   stop(when=clock.now){this.stopped=when;}
  }
  const notes:AudioNode[]=[],timers:AudioNode[]=[];
  class TestAudioContext {
   get currentTime(){return clock.now;}
   state='running';destination=new AudioNode();
   async decodeAudioData(){return {duration:6};}
   createGain(){return new AudioNode();}
   createBufferSource(){const node=new AudioNode();notes.push(node);return node;}
   createConstantSource(){const node=new AudioNode();timers.push(node);return node;}
   close(){return Promise.resolve();}
  }
  const saved=Object.getOwnPropertyDescriptor(globalThis,'AudioContext');
  Object.defineProperty(globalThis,'AudioContext',{value:TestAudioContext,configurable:true});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,'AudioContext',saved);else Reflect.deleteProperty(globalThis,'AudioContext');});
  t.mock.method(globalThis,'fetch',async(url:string)=>{
   if(!url.startsWith('/api/sound'))return new Response(Uint8Array.of(1),{headers:{'content-length':'1'}});
   const id=Number(new URL(url,'http://localhost').searchParams.get('id'));
   if(id===exit)return Response.json({...exitCue,...finish});
   return Response.json({...loopCue,...loop,acbPath:id===77?'other-bank':loopCue.acbPath,cueId:id===78?78:loopCue.cueId});
  });
  const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
  const audio=createGameSound({assetUrl:async()=>'/asset'},new AbortController(),(message:string)=>assert.fail(message),createBgmVolume);
  const first=audio.startEffect(trigger,40),second=audio.startEffect(trigger,85),foreign=audio.startEffect(77,60),unrelated=audio.startEffect(78,70);
  const active=[first,second,foreign,unrelated];
  try{
   await settle();
   const [firstNote,secondNote,foreignNote,unrelatedNote]=[.4,.85,.6,.7].map(level=>notes.find(note=>note.target!.gain.value===level)!);
   const mix=[firstNote,secondNote,foreignNote,unrelatedNote].map(note=>note.target!),bus=mix[0].target;
   const transition=audio.startEffect(exit);active.push(transition);
   await settle();
   const firstRamp=mix[0].target!,secondRamp=mix[1].target!;
   assert.notEqual(firstRamp,secondRamp);
   assert.deepEqual(firstRamp.gain.events,[[1,2],[0,3.666]]);
   assert.deepEqual(secondRamp.gain.events,firstRamp.gain.events);
   assert.equal(mix[0].gain.value,.4);assert.equal(mix[1].gain.value,.85);
   assert.equal(firstRamp.target,bus);assert.equal(mix[2].target,bus);assert.equal(mix[3].target,bus);
   assert.deepEqual(bus!.gain.events,[]);
   clock.now=2.4;first.pause(true);assert.ok(Math.abs(firstRamp.gain.events.at(-1)![0]-(1-.4/1.666))<1e-9);
   clock.now=2.6;first.pause(false);assert.deepEqual(firstRamp.gain.events.at(-1),[0,3.866]);
   const resumed=notes.find(note=>note.target===mix[0])!;
   assert.equal(timers[0].stopped,2.834);
   clock.now=2.834;timers[0].onended!();
   await Promise.all([first.done,second.done]);
   assert.equal(secondNote.stopped,2.834);assert.equal(resumed.stopped,2.834);
   assert.equal(foreignNote.stopped,undefined);assert.equal(unrelatedNote.stopped,undefined);
   assert.equal(firstRamp.target,null);assert.equal(secondRamp.target,null);
  }finally{audio.dispose();await Promise.allSettled(active.map(handle=>handle.done));}
 }finally{await cpk.close();}
});
