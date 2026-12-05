import test from 'node:test';
import assert from 'node:assert/strict';
import {setImmediate as settle} from 'node:timers/promises';
import {NativeBgmVolume} from '../../src/runtime/gameplay-host.ts';

const createBgmVolume=(volume:number)=>new NativeBgmVolume(volume);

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

test('BGM cancels a pending Continue cue and changes gain on the next live stream',async t=>{
 let releaseUrl!:(url:string)=>void,seenUrl!:()=>void;
 const assetRequested=new Promise<void>(resolve=>{seenUrl=resolve;});
 const url=new Promise<string>(resolve=>{releaseUrl=resolve;});
 let elements=0;
 const gain={value:1};
 const node={gain,connect:()=>node,disconnect:()=>{}};
 t.mock.method(globalThis,'fetch',async()=>Response.json({awbPath:'bank',waveId:63}));
 for(const [name,value] of [['AudioContext',class {state='running';createGain(){return node;}createMediaElementSource(){return node;}close(){return Promise.resolve();}}],
  ['Audio',class {ended=false;constructor(){elements++;}async play(){}pause(){}removeAttribute(){}load(){}}]] as const){
  const saved=Object.getOwnPropertyDescriptor(globalThis,name);
  Object.defineProperty(globalThis,name,{value,configurable:true});
  t.after(()=>{if(saved)Object.defineProperty(globalThis,name,saved);else Reflect.deleteProperty(globalThis,name);});
 }
 const {createGameSound}=await import(new URL('../../public/game-sound.js',import.meta.url).href);
 const audio=createGameSound({assetUrl:()=>{seenUrl();return url;}},new AbortController(),()=>{},createBgmVolume);
 try{
  const unsettled=audio.playBgm(63,100,45);
  await assetRequested;
  await audio.stopBgm(16);
  releaseUrl('/cue');await unsettled;
  assert.equal(elements,0);assert.equal(audio.playing(),false);
  await audio.playBgm(63,100,0);
  audio.changeBgmVolume(50,2);assert.equal(gain.value,1);
  audio.advanceBgmVolume(32);assert.equal(gain.value,.75);
  audio.advanceBgmVolume(32);assert.equal(gain.value,.5);
  assert.equal(elements,1);
  await audio.stopBgm();audio.advanceBgmVolume(32);
  assert.equal(audio.playing(),false);
 }finally{audio.dispose();}
});
