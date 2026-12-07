import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Buildless browser module executes directly in this test.
import {createGameMovie} from '../../public/game-movie.js';
import {steamMoviePath} from '../../src/runtime/native-movie.ts';

class Element extends EventTarget {
 hidden=true;
}
class Video extends Element {
 src='';currentTime=0;duration=20;error?:{code:number};plays=0;
 volume=1;readyState=4;videoWidth=1280;videoHeight=720;pauses=0;
 async play(){if(++this.plays===1)throw new DOMException('Activation required','NotAllowedError');}
 pause(){this.pauses++;}
 removeAttribute(name:string){assert.equal(name,'src');this.src='';}
 load(){}
 getVideoPlaybackQuality(){return {totalVideoFrames:3};}
}
const flush=()=>new Promise(resolve=>setImmediate(resolve));

test('movie adapts autoplay denial, skip policy, ended, decode failure and lease release',async()=>{
 const video=new Video(),play=new Element(),skip=new Element(),surface=Object.assign(new Element(),{
  querySelector(selector:string){return selector==='video'?video:selector==='#movie-play'?play:skip;},contains:()=>false
 });
 const signal=new AbortController().signal;
 Object.defineProperty(globalThis,'document',{value:{hidden:false,activeElement:null},configurable:true});
 const player=createGameMovie({surface,canvas:{focus(){}},signal,client:{
  async assetUrl(path:string,format:string,options:{audioTrack:number}){
   assert.equal(path,'data/ha/100/movie_101.usm');assert.equal(format,'mp4');assert.equal(options.audioTrack,0);
   return new URL('http://localhost/api/files/video');
  }
 }});
 const request={path:steamMoviePath(101,'ha'),audioTrack:0,skippable:false,volume:0.47};
 try{
  player.start(request);
  assert.equal(video.volume,0.47);
  assert.throws(()=>player.captureFrame(()=>1),/마지막 동영상 프레임/);
  await flush();
  assert.equal(player.state,'gesture');assert.equal(play.hidden,false);
  play.dispatchEvent(new Event('click'));
  await flush();
  assert.equal(player.state,'playing');assert.equal(skip.hidden,true);
  player.requestSkip();assert.equal(player.state,'playing');
  video.currentTime=20;video.dispatchEvent(new Event('ended'));
  assert.equal(player.state,'finished');
  assert.equal(player.captureFrame((frame:Video)=>{assert.equal(frame,video);assert.notEqual(frame.src,'');return 17;}),17);
  player.release();assert.equal(player.last?.state,'finished');assert.equal(video.src,'');
  player.start(request);await flush();
  const playing=video.plays;
  const resume=player.pauseForEventChoice();
  assert.equal(player.state,'paused');assert.equal(player.eventChoiceActive,true);
  player.visibility();assert.equal(video.plays,playing);
  assert.equal(player.presentEventChoice((frame:Video)=>frame.videoWidth),1280);
  assert.equal(surface.hidden,true);assert.equal(player.eventChoicePresented,true);
  resume();await flush();resume();
  assert.equal(player.state,'playing');assert.equal(video.plays,playing+1);
  assert.equal(surface.hidden,false);
  const releaseChoice=player.pauseForEventChoice();
  player.presentEventChoice((frame:Video)=>frame.videoWidth);
  player.stopNativePlayback();
  video.dispatchEvent(new Event('ended'));
  releaseChoice();await flush();
  assert.equal(player.state,'skipped');assert.equal(video.plays,playing+1);
  assert.equal(player.captureFrame((frame:Video)=>frame.videoWidth),1280);
  player.release();
  player.start({...request,skippable:true});await flush();
  assert.equal(skip.hidden,false);skip.dispatchEvent(new Event('click'));assert.equal(player.state,'skipped');player.release();
  player.start(request);
  player.stopNativePlayback();assert.equal(player.state,'preparing');
  await flush();
  const pauses=video.pauses;
  player.stopNativePlayback();
  assert.equal(player.state,'skipped');assert.equal(video.pauses,pauses+1);
  assert.equal(player.captureFrame((frame:Video)=>frame.videoWidth),1280);
  player.release();assert.equal(video.src,'');
  player.start(request);
  const staleChoice=player.pauseForEventChoice();
  assert.equal(player.presentEventChoice((frame:Video|null)=>frame),null);
  player.stopNativePlayback();await flush();
  assert.equal(player.state,'skipped');assert.equal(video.src,'');
  player.release();
  staleChoice();assert.equal(surface.hidden,true);
  player.start(request);await flush();
  video.error={code:3};video.dispatchEvent(new Event('error'));assert.equal(player.state,'failed');assert.match(String(player.error),/MediaError 3/);
 }finally{player.dispose();Reflect.deleteProperty(globalThis,'document');}
 assert.equal(surface.hidden,true);assert.equal(video.src,'');assert.equal(player.state,null);
});
