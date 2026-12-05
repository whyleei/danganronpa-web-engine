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
