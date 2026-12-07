/** Platform video surface. Media callbacks publish status for the game tick;
 * they never resume a script or retain a LIN context. */
export function createGameMovie({surface,canvas,client,signal}){
 const video=surface.querySelector('video');
 const play=surface.querySelector('#movie-play'),skip=surface.querySelector('#movie-skip');
 let current=null,last=null;

 function update(record,state,error){
  if(current!==record)return;
  record.state=state;
  record.error=error;
  play.hidden=!!record.eventChoice||state!=='gesture';
  skip.hidden=!!record.eventChoice||!record.skippable||state!=='playing';
 }
 function attemptPlay(record){
  if(current!==record||record.eventChoice||record.state==='starting'||!record.url||document.hidden)return;
  update(record,'starting');
  void video.play().then(()=>{
   if(current===record&&record.state==='starting')update(record,'playing');
  },error=>{
   if(current!==record||record.state!=='starting')return;
   if(error.name==='NotAllowedError')update(record,'gesture');
   else update(record,'failed',error);
  });
 }
 function start({path,audioTrack,skippable,volume}){
  if(current)throw Error('A movie is already active');
  signal.throwIfAborted();
  const record={path,audioTrack,skippable,state:'preparing',url:null};
  current=record;
  if(volume!==undefined)video.volume=Math.max(0,Math.min(1,volume));
  surface.hidden=false;
  update(record,'preparing');
  void client.assetUrl(path,'mp4',{audioTrack}).then(url=>{
   if(current!==record||signal.aborted||record.state==='skipped')return;
   record.url=url;
   video.src=url.href;
   attemptPlay(record);
  },error=>{if(record.state!=='skipped')update(record,'failed',error);});
 }
 function onEnded(){if(current&&current.state!=='skipped')update(current,'finished');}
 function onError(){if(current?.url&&current.state!=='skipped')update(current,'failed',Error('브라우저 동영상 재생 실패 (MediaError '+(video.error?.code??0)+')'));}
 function requestSkip(){if(current?.skippable&&!current.eventChoice&&current.state==='playing')update(current,'skipped');}
 function pauseForEventChoice(){
  const record=current;
  if(!record||record.eventChoice)throw Error('Native 126E40 movie pause owner unavailable');
  const choice={presenting:false};
  record.eventChoice=choice;
  if(['playing','starting'].includes(record.state)){
   update(record,'paused');video.pause();
  }else update(record,record.state,record.error);
  return ()=>{
   if(current!==record||record.eventChoice!==choice)return;
   record.eventChoice=undefined;
   surface.hidden=false;
   update(record,record.state,record.error);
   if(['preparing','paused'].includes(record.state))attemptPlay(record);
  };
 }
 // 10E060 stops an initialized, active movie through the mode task.
 // Keep the decoded frame available until the LIN owner completes the request.
 function stopNativePlayback(){
  const record=current;
  if(!record||!['playing','paused'].includes(record.state)&&(!record.eventChoice||!['preparing','gesture'].includes(record.state)))return;
  update(record,'skipped');
  video.pause();
 }
 function onPlay(){if(current?.state==='gesture')attemptPlay(current);}
 function snapshot(){
  return current?{path:current.path,state:current.state,skippable:current.skippable,
   time:video.currentTime,duration:Number.isFinite(video.duration)?video.duration:null,
   decodedFrames:video.getVideoPlaybackQuality?.().totalVideoFrames??null}:null;
 }
 /** Read the decoded image before release detaches the ranged stream. */
 const hasFrame=()=>!!current?.url&&video.readyState>=2&&video.videoWidth>0&&video.videoHeight>0;
 function captureFrame(upload){
  if(!hasFrame()||!['finished','skipped'].includes(current.state))
   throw Error('마지막 동영상 프레임을 읽을 수 없습니다.');
  return upload(video);
 }
 function presentEventChoice(capture){
  const choice=current?.eventChoice;
  if(!choice||choice.presenting)throw Error('Native 128BA0 movie choice capture owner unavailable');
  const frame=capture(hasFrame()?video:null);
  choice.presenting=true;
  const restoreFocus=surface.contains(document.activeElement);
  surface.hidden=true;
  if(restoreFocus)canvas.focus({preventScroll:true});
  return frame;
 }
 function release(){
  if(!current)return;
  const restoreFocus=surface.contains(document.activeElement);
  last=snapshot();
  current=null;
  video.pause();video.removeAttribute('src');video.load();
  surface.hidden=true;play.hidden=true;skip.hidden=true;
  if(!signal.aborted&&restoreFocus)canvas.focus({preventScroll:true});
 }
 function visibility(){
  if(!current||current.eventChoice)return;
  if(document.hidden&&['playing','starting'].includes(current.state)){
   update(current,'paused');video.pause();
  }else if(!document.hidden&&['preparing','paused'].includes(current.state))attemptPlay(current);
 }
 video.addEventListener('ended',onEnded);
 video.addEventListener('error',onError);
 play.addEventListener('click',onPlay);
 skip.addEventListener('click',requestSkip);
 return {start,snapshot,captureFrame,hasFrame,requestSkip,pauseForEventChoice,presentEventChoice,stopNativePlayback,release,visibility,
  get eventChoiceActive(){return !!current?.eventChoice;},get eventChoicePresented(){return !!current?.eventChoice?.presenting;},
  get last(){return last;},get state(){return current?.state??null;},get error(){return current?.error;},
  dispose(){
   release();
   video.removeEventListener('ended',onEnded);video.removeEventListener('error',onError);
   play.removeEventListener('click',onPlay);skip.removeEventListener('click',requestSkip);
  }
 };
}
