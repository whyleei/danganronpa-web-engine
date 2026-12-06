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
  play.hidden=state!=='gesture';
  skip.hidden=!record.skippable||state!=='playing';
 }
 function attemptPlay(record){
  if(current!==record||record.state==='starting'||!record.url||document.hidden)return;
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
   if(current!==record||signal.aborted)return;
   record.url=url;
   video.src=url.href;
   attemptPlay(record);
  },error=>update(record,'failed',error));
 }
 function onEnded(){if(current)update(current,'finished');}
 function onError(){if(current?.url)update(current,'failed',Error('브라우저 동영상 재생 실패 (MediaError '+(video.error?.code??0)+')'));}
 function requestSkip(){if(current?.skippable&&current.state==='playing')update(current,'skipped');}
 // 10E060 stops an initialized, active movie through the mode task.
 // Keep the decoded frame available until the LIN owner completes the request.
 function stopNativePlayback(){
  const record=current;
  if(!record||!['playing','paused'].includes(record.state))return;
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
 function captureFrame(upload){
  if(!current||!['finished','skipped'].includes(current.state)||video.readyState<2||!video.videoWidth||!video.videoHeight)
   throw Error('마지막 동영상 프레임을 읽을 수 없습니다.');
  return upload(video);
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
  if(!current)return;
  if(document.hidden&&['playing','starting'].includes(current.state)){
   update(current,'paused');video.pause();
  }else if(!document.hidden&&['preparing','paused'].includes(current.state))attemptPlay(current);
 }
 video.addEventListener('ended',onEnded);
 video.addEventListener('error',onError);
 play.addEventListener('click',onPlay);
 skip.addEventListener('click',requestSkip);
 return {start,snapshot,captureFrame,requestSkip,stopNativePlayback,release,visibility,
  get last(){return last;},get state(){return current?.state??null;},get error(){return current?.error;},
  dispose(){
   release();
   video.removeEventListener('ended',onEnded);video.removeEventListener('error',onError);
   play.removeEventListener('click',onPlay);skip.removeEventListener('click',requestSkip);
  }
 };
}

/** B6C20 groups numbered Steam members by hundred. Title/logo callers can
 * provide their own resolved path to the same browser player. */
export function steamMoviePath(id,folder){
 if(!Number.isSafeInteger(id)||id<0||id>65535)throw Error('Invalid Steam movie ID');
 const caption=String(id).padStart(3,'0');
 const group=String(Math.floor(id/100)*100).padStart(3,'0');
 return 'data/'+folder+'/'+group+'/movie_'+caption+'.usm';
}
