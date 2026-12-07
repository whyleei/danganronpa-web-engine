function graphValue(points,time){
 if(time<=points[0][0])return points[0][1];
 for(let i=1;i<points.length;i++){
  const [end,value]=points[i];
  if(time<=end){const [start,initial]=points[i-1];return initial+(value-initial)*(time-start)/(end-start);}
 }
 return points.at(-1)[1];
}

function automationValue(curve,seconds){return graphValue(curve.points,seconds*1000-curve.startMs);}

function scheduleAutomation(parameter,curve,elapsed,when){
 parameter.setValueAtTime(automationValue(curve,elapsed),when);
 for(const [ms,value] of curve.points){
  const offset=(curve.startMs+ms)/1000-elapsed;
  if(offset>0)parameter.linearRampToValueAtTime(value,when+offset);
 }
}

/** A detune ramp advances source samples at 2^(cents/1200), including while
 * the sequence clock continues linearly. Recover the source offset on resume. */
function detunedOffset(curve,from,to){
 if(!curve||from===to)return to-from;
 const ends=curve.points.map(([ms])=>(curve.startMs+ms)/1000).filter(time=>time>from&&time<to);
 ends.push(to);
 let offset=0;
 for(const end of ends){
  const startPitch=automationValue(curve,from),endPitch=automationValue(curve,end);
  const change=(endPitch-startPitch)*Math.LN2/1200;
  offset+=(end-from)*2**(startPitch/1200)*(change?Math.expm1(change)/change:1);
  from=end;
 }
 return offset;
}

function rampValue(ramp,time){
 if(!ramp)return 1;
 if(time>=ramp.end)return ramp.to;
 return ramp.from+(ramp.to-ramp.from)*Math.max(0,time-ramp.start)/(ramp.end-ramp.start);
}
/** 189B8C -> 1B759C. The latter passes end minus start to the zero-time path. */
function timedRamp(previous,value,velocity,time){
 const from=rampValue(previous,time);
 const delta=Math.fround(Math.fround(value)-Math.fround(from));
 const seconds=Math.fround(delta/Math.fround(velocity));
 const millis=Math.trunc(Math.abs(Math.fround(seconds*1000)));
 return {from,to:value,start:time,end:time+millis/1000};
}

const MAX_SOUND_EFFECTS=32;
const rejectedEffect={accepted:false,stop(){},setControl(){},done:Promise.resolve()};

/** Native browser media adapter. Short voice lines use native AudioContext
 * decoding, long BGM/video remain ranged HTML media streams. */
export function createGameSound(client,controller,onStatus,createBgmVolume,effectPriority,sheets,locale='jp'){
 let context,bgm,bgmGain,bgmEnvelope,bgmVolume,bgmId=-1,bgmGeneration=0,disposed=false,oneShotsPaused=false,voicePauses=0,bgmHolds=0;const voices=new Set(),effects=new Map(),effectMixers=new Set(),selections=new Map(),pendingCues=new Map();
 const voiceRequests=new Map();
 const categories=new Map();
 async function unlock(){if(!context)context=new AudioContext();if(context.state==='suspended')await context.resume();}
 function categoryBus(id){
  let bus=categories.get(id);
  if(!bus){
   const gain=context.createGain();gain.connect(context.destination);
   bus={gain,input:gain,ramps:new Map()};categories.set(id,bus);
  }
  return bus;
 }
 function outputFor(id){return id===undefined?context.destination:categoryBus(id).input;}
 function cutoff(value){return 24*1000**Math.max(0,Math.min(1,value));}
 function rampCategory(action){
  const bus=categoryBus(action.categoryId),now=context.currentTime,filtering=action.parameter==='high-cutoff';
  let parameter=bus.gain.gain;
  if(filtering){
   if(!bus.filter){
    const filter=context.createBiquadFilter();filter.type='lowpass';filter.Q.value=-3.01029995664;
    bus.gain.disconnect();bus.gain.connect(filter);filter.connect(context.destination);bus.filter=filter;
   }
   parameter=bus.filter.frequency;
  }
  const ramp=timedRamp(bus.ramps.get(action.parameter),action.value,action.velocity,now);
  const {from:start,to,end}=ramp,seconds=end-now,convert=filtering?cutoff:value=>value;
  parameter.cancelScheduledValues(now);
  parameter.setValueAtTime(convert(seconds?start:to),now);
  if(seconds){
   if(filtering){
    // Keep the normalized ramp linear before applying 1894F4's logarithmic mapping.
    const initial=Math.min(1,start);
    if(initial!==start&&to<1)parameter.setValueAtTime(cutoff(initial),now+seconds*(start-initial)/(start-to));
    parameter.exponentialRampToValueAtTime(convert(to),end);
   }
   else parameter.linearRampToValueAtTime(to,end);
  }
  bus.ramps.set(action.parameter,ramp);
 }
 async function resolve(kind,fields,signal=controller.signal){const q=new URLSearchParams({kind,locale,...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,String(v)]))}),r=await fetch('/api/sound?'+q,{signal});if(!r.ok)throw new Error('음성 자료 연결 실패: HTTP '+r.status);return r.json();}
 function resolveEffect(fields,signal){
  const id=fields.id,previous=pendingCues.get(id);
  const pending=(previous?.catch(()=>{})??Promise.resolve()).then(async()=>{
   signal.throwIfAborted();
   const selection=selections.get(id),cue=await resolve('se',selection?{...fields,selection}:fields,signal);
   signal.throwIfAborted();
   if(cue.selection)selections.set(id,cue.selection);
   return cue;
  }).finally(()=>{if(pendingCues.get(id)===pending)pendingCues.delete(id);});
  pendingCues.set(id,pending);
  return pending;
 }
 async function decodeWave(awbPath,wave,signal){
  const url=await client.assetUrl(wave.sourcePath??awbPath,'m4a',{waveId:wave.waveId});
  const response=await fetch(url,{signal});
  if(!response.ok)throw new Error('음성 전달 실패');
  const length=Number(response.headers.get('content-length'));
  if(!Number.isSafeInteger(length)||length<=0||length>8*1024*1024){
   await response.body?.cancel();throw new Error('음성 크기 제한');
  }
  const bytes=await response.arrayBuffer();
  signal.throwIfAborted();
  return context.decodeAudioData(bytes);
 }
 async function short(kind,fields,volume,{signal=controller.signal,onPlaying,pan=0,mix,oneShot=false,effectRequest}={}){
  signal.throwIfAborted();await unlock();signal.throwIfAborted();
  const cue=await (kind==='se'?resolveEffect(fields,signal):resolve(kind,fields,signal));
  signal.throwIfAborted();
  if(cue.silent)return;
  const decoding=new Map();
  const getBuffer=wave=>{
   const key=JSON.stringify([wave.sourcePath??cue.awbPath,wave.waveId]);
   if(!decoding.has(key))decoding.set(key,decodeWave(cue.awbPath,wave,signal));
   return decoding.get(key);
  };
  async function prepare(waves,actions){
   const [buffers,preparedActions]=await Promise.all([Promise.all(waves.map(getBuffer)),Promise.all(actions.map(async action=>
    action.kind==='start-cue'?{...action,plan:await prepare(action.plan.waves,action.plan.actions)}:action))]);
   return {waves,buffers,actions:preparedActions};
  }
  const plan=await prepare(cue.waves??[cue],cue.actions??[]);
  signal.throwIfAborted();if(disposed)throw new Error('Audio disposed');
  return playShort(cue.acbPath,cue.cueId,kind,plan,volume,{signal,onPlaying,pan,mix,oneShot,effectRequest,sheet:cue.sheetId});
 }
 function playShort(acbPath,cueId,kind,{waves,buffers,actions},volume,{signal,onPlaying,pan,mix,oneShot,effectRequest,sheet}){
  const categoryId=waves[0]?.categoryId;
  if(waves.some(wave=>wave.categoryId!==categoryId))throw Error('ACB cue output categories differ');
  return new Promise((resolve,reject)=>{
   const gain=context.createGain(),panner=pan||mix?context.createStereoPanner():null;
   const sources=new Map(),ended=new Set(),timers=new Map(),acted=new Set(),controlledPitch=new Map();
   const record={cancel,stop:()=>finish(),started:false,acbPath,cueId,oneShot,kind,effectRequest,sheet,pausePlayback,resumePlayback,updateControls,rampCueGain};
   let elapsed=0,playbackStart=null,actionGain,cueGainRamp;
   function cancelSource(source){source.onended=null;try{source.stop();}catch{}source.disconnect();}
   function clearSources(){
    for(const {source,level,controlLevel} of sources.values()){cancelSource(source);level?.disconnect();controlLevel?.disconnect();}
    for(const timer of timers.values())cancelSource(timer);
    sources.clear();timers.clear();
   }
   function finish(error){
    if(!voices.delete(record))return;
    signal.removeEventListener('abort',cancel);
    clearSources();
    gain.disconnect();panner?.disconnect();actionGain?.disconnect();effectMixers.delete(updateMix);
    if(error)reject(error);else resolve();
   }
   function cancel(){finish(signal.reason??Error('Audio cancelled'));}
   function pausePlayback(){
    if(playbackStart===null)return;
    elapsed+=context.currentTime-playbackStart;
    for(const pitch of controlledPitch.values())advanceOffset(pitch,elapsed);
    playbackStart=null;scheduleCueGain(context.currentTime);clearSources();
   }
   function scheduleCueGain(now){
    if(!actionGain)return;
    const position=elapsed+(playbackStart===null?0:now-playbackStart),parameter=actionGain.gain;
    parameter.cancelScheduledValues(now);
    parameter.setValueAtTime(rampValue(cueGainRamp,position),now);
    if(playbackStart!==null&&cueGainRamp.end>position)
     parameter.linearRampToValueAtTime(cueGainRamp.to,now+(cueGainRamp.end-position));
   }
   function rampCueGain(action){
    const now=context.currentTime,position=elapsed+(playbackStart===null?0:now-playbackStart);
    if(!actionGain){
     actionGain=context.createGain();
     const tail=panner??gain;
     tail.disconnect();tail.connect(actionGain).connect(output);
    }
    cueGainRamp=timedRamp(cueGainRamp,action.value,action.velocity,position);
    scheduleCueGain(now);
   }
   function advanceOffset(state,time){
    if(time<=state.at)return;
    state.offset+=detunedOffset(state.automation,state.at,time)*state.rate;
    state.at=time;
   }
   function namedValue(graph,unbound){
    const input=effectRequest?.controls.get(graph.name);
    return input===undefined?unbound:graphValue(graph.points,input);
   }
   function applyControls(item,position,now,name){
    const {source,controlLevel,ampGraph,pitchGraph,pitchState,when}=item;
    const at=Math.max(now,when);
    if(pitchGraph&&(name===undefined||name===pitchGraph.name)){
     advanceOffset(pitchState,position);
     pitchState.rate=2**(namedValue(pitchGraph,0)/1200);
     source.playbackRate.setValueAtTime(pitchState.rate,at);
    }
    if(ampGraph&&(name===undefined||name===ampGraph.name))controlLevel.gain.setValueAtTime(namedValue(ampGraph,1),at);
   }
   function updateControls(name){
    if(playbackStart===null)return;
    const now=context.currentTime,position=elapsed+(now-playbackStart);
    for(const item of sources.values())applyControls(item,position,now,name);
   }
   function completeIfReady(){
    if(ended.size===buffers.length&&acted.size===actions.length)finish();
   }
   function runAction(index,action){
    acted.add(index);
    try{
     if(action.kind==='stop-cue'){
      // 7101 scope 0 selects the target ACB and cue among already started instances.
      for(const other of voices)if(other.started&&other.acbPath===acbPath&&other.cueId===action.cueId)other.stop();
     }else if(action.kind==='start-cue'){
      const options={signal,pan,mix,oneShot,effectRequest,sheet};
      void playShort(acbPath,action.cueId,kind,action.plan,volume,options).catch(error=>{if(!signal.aborted)onStatus(error.message);});
     }else if(action.kind==='category-ramp')rampCategory(action);
     else if(action.kind==='cue-gain-ramp'){
      for(const other of voices)
       if(other.started&&other.acbPath===acbPath&&other.cueId===action.cueId)other.rampCueGain(action);
     }
     else throw Error('Unsupported ACB playback action');
    }catch(error){finish(error);return;}
    completeIfReady();
   }
   function resumePlayback(){
    if(playbackStart!==null||!voices.has(record)||effectRequest?.paused||oneShot&&oneShotsPaused||kind==='voice'&&voicePauses)return;
    try{
     const now=context.currentTime;playbackStart=now;scheduleCueGain(now);
     for(const [i,buffer] of buffers.entries()){
      const wave=waves[i],delay=(wave.startMs??0)/1000;
      if(ended.has(i))continue;
      const pitch=wave.automation?.find(c=>c.kind==='detune'),amplitude=wave.automation?.find(c=>c.kind==='gain');
      const pitchGraph=wave.namedControls?.find(c=>c.kind==='detune'),ampGraph=wave.namedControls?.find(c=>c.kind==='gain');
      const waveTime=Math.max(delay,elapsed),when=now+(waveTime-elapsed);
      let offset=detunedOffset(pitch,delay,waveTime);
      let pitchState;
      if(pitchGraph){
       pitchState=controlledPitch.get(i);
       if(!pitchState)controlledPitch.set(i,pitchState={at:waveTime,offset,automation:pitch,rate:1});
       offset=pitchState.offset;
      }
      if(!wave.loop&&offset>=buffer.duration){ended.add(i);continue;}
      const source=context.createBufferSource();source.buffer=buffer;
      const level=amplitude?context.createGain():null,controlLevel=ampGraph?context.createGain():null;
      const item={source,level,controlLevel,ampGraph,pitchGraph,pitchState,when};
      sources.set(i,item);
      if(pitch)scheduleAutomation(source.detune,pitch,waveTime,when);
      if(amplitude){scheduleAutomation(level.gain,amplitude,waveTime,when);level.connect(controlLevel??gain);}
      controlLevel?.connect(gain);
      applyControls(item,waveTime,now);
      if(wave.loop){
       source.loop=true;
       const low=wave.loopStartSample===undefined?0:wave.loopStartSample/wave.sampleRate;
       const high=wave.loopEndSample===undefined?buffer.duration:Math.min(buffer.duration,wave.loopEndSample/wave.sampleRate);
       source.loopStart=low;source.loopEnd=high;
       if(offset>=high&&high>low)offset=low+(offset-low)%(high-low);
      }
      source.connect(level??controlLevel??gain);
      source.onended=()=>{
       if(sources.get(i)?.source!==source)return;
       sources.delete(i);controlledPitch.delete(i);source.disconnect();level?.disconnect();controlLevel?.disconnect();ended.add(i);
       completeIfReady();
      };
      source.start(when,offset);
     }
     for(const [i,action] of actions.entries()){
      if(acted.has(i))continue;
      const remaining=action.startMs/1000-elapsed;
      if(remaining<=0){runAction(i,action);if(!voices.has(record))return;continue;}
      // A silent scheduled source uses the same AudioContext clock as the notes.
      const timer=context.createConstantSource();timer.offset.value=0;timer.connect(gain);timers.set(i,timer);
      timer.onended=()=>{
       if(timers.get(i)!==timer)return;
       timers.delete(i);timer.disconnect();runAction(i,action);
      };
      timer.start(now);timer.stop(now+remaining);
     }
     completeIfReady();
     if(voices.has(record)&&!record.started){record.started=true;onPlaying?.();}
    }catch(error){finish(error);}
   }
   function applyMix(level,balance){
    gain.gain.value=Math.max(0,Math.min(1,(level??100)/100));
    if(panner)panner.pan.value=Math.max(-1,Math.min(1,balance/100));
   }
   function updateMix(){const sample=mix();applyMix(sample.volume,sample.pan);}
   applyMix(volume,pan);
   const output=outputFor(categoryId);
   if(panner)gain.connect(panner).connect(output);
   else gain.connect(output);
   if(mix)effectMixers.add(updateMix);
   voices.add(record);signal.addEventListener('abort',cancel,{once:true});
   resumePlayback();
  });
 }
 async function voice(v,options={}){
  // 12CE00 reserves one of eight voice slots before starting a cue.
  if(disposed||controller.signal.aborted||options.signal?.aborted||voiceRequests.size===8)return;
  const sheet=sheets?.voiceSheet(v);
  if(sheets&&!sheets.active(sheet))return;
  const request=new AbortController(),signal=AbortSignal.any([controller.signal,options.signal??controller.signal,request.signal]);
  const release=()=>{voiceRequests.delete(request);};
  voiceRequests.set(request,sheet);
  signal.addEventListener('abort',release,{once:true});
  try{await short('voice',{speaker:v.speaker,bank:v.bank,line:v.line},v.volume,{...options,signal});}
  catch(error){if(!request.signal.aborted)throw error;}
  finally{signal.removeEventListener('abort',release);release();}
 }
 function startEffect(id,volume=100,options={}){
  // BD290 and BD420 share 32 SE slots. A request owns a slot while its
  // cue and waves are asynchronously prepared, so rendering cannot overbook it.
  if(disposed||controller.signal.aborted||options.signal?.aborted||effects.size>=MAX_SOUND_EFFECTS)return rejectedEffect;
  const sheet=sheets?.effectSheet(id);
  if(sheets&&!sheets.active(sheet))return rejectedEffect;
  const handle=new AbortController();
  const effectRequest={priority:effectPriority?.(id),paused:false,sheet,controls:new Map()};
  const signal=AbortSignal.any([controller.signal,options.signal??controller.signal,handle.signal]);
  const release=()=>{effects.delete(handle);};
  effects.set(handle,effectRequest);
  signal.addEventListener('abort',release,{once:true});
  const done=short('se',{id},volume,{...options,signal,effectRequest}).catch(error=>{
   if(!handle.signal.aborted)throw error;
  }).finally(()=>{signal.removeEventListener('abort',release);release();});
  return {accepted:true,stop:()=>handle.abort(),setControl(name,value){
   if(!effects.has(handle))return;
   if(typeof name!=='string'||!name||!Number.isFinite(value)||value<0||value>1)throw Error('Invalid named AISAC control');
   effectRequest.controls.set(name,value);
   for(const record of voices)if(record.effectRequest===effectRequest)record.updateControls(name);
  },pause(paused){
   if(!effects.has(handle))return;
   effectRequest.paused=paused;
   for(const record of voices)if(record.effectRequest===effectRequest)
    (paused?record.pausePlayback:record.resumePlayback)();
  },done};
 }
 const effect=(id,volume,options)=>startEffect(id,volume,options).done;
 function stopEffects(){for(const handle of effects.keys())handle.abort();effects.clear();for(const record of voices)if(record.kind==='se')record.stop();}
 // BD120 and BD1B0 select only 12C850's priority 255 records.
 function pauseExistingEffects(paused=true){
  for(const request of effects.values())if(request.priority===255)request.paused=paused;
  for(const record of voices)if(record.effectRequest?.priority===255)
   (paused?record.pausePlayback:record.resumePlayback)();
 }
 function stopPriorityEffects(){for(const [handle,request] of effects)if(request.priority===255)handle.abort();}
 function stopVoices(){for(const request of voiceRequests.keys())request.abort();voiceRequests.clear();for(const record of voices)if(record.kind==='voice')record.stop();}
 function holdVoices(){
  if(++voicePauses===1)for(const record of voices)if(record.kind==='voice')record.pausePlayback();
  let held=true;
  return ()=>{
   if(!held)return;
   held=false;
   if(--voicePauses===0)for(const record of voices)if(record.kind==='voice')record.resumePlayback();
  };
 }
 function releaseSheet(sheet){
  for(const [handle,request] of effects)if(request.sheet===sheet)handle.abort();
  for(const [request,bank] of voiceRequests)if(bank===sheet)request.abort();
  // An ACB action can leave a child cue playing after the parent handle ended.
  for(const record of voices)if(record.sheet===sheet)record.stop();
  for(const id of selections.keys())if(sheets?.effectSheet(id)===sheet)selections.delete(id);
  for(const id of pendingCues.keys())if(sheets?.effectSheet(id)===sheet)pendingCues.delete(id);
 }
 async function releaseBgm(rate){
  if(!bgm)return;
  const old=bgm,oldGain=bgmGain,oldEnvelope=bgmEnvelope;
  bgm=undefined;bgmGain=undefined;bgmEnvelope=undefined;bgmVolume=undefined;bgmId=-1;
  if(rate&&context&&oldGain){const now=context.currentTime;oldGain.gain.cancelScheduledValues(now);oldGain.gain.setValueAtTime(oldGain.gain.value,now);oldGain.gain.linearRampToValueAtTime(0,now+rate/60);await new Promise(r=>setTimeout(r,rate*1000/60));}
  old.pause();old.removeAttribute('src');old.load();oldGain?.disconnect();oldEnvelope?.disconnect();
 }
 function stopBgm(rate=0){bgmGeneration++;return releaseBgm(rate);}
 function resumeBgm(){if(!disposed&&!bgmHolds&&context?.state==='running'&&bgm&&!bgm.ended)void bgm.play().catch(e=>onStatus(e.message));}
 function holdBgm(){
  if(++bgmHolds===1)bgm?.pause();
  let held=true;
  return ()=>{
   if(!held)return;
   held=false;
   if(--bgmHolds===0)resumeBgm();
  };
 }
 function applyBgmVolume(volume){if(volume!==undefined)bgmGain.gain.value=Math.min(1,volume/100);}
 function changeBgmVolume(volume,rate){if(bgmId!==-1&&!bgm.ended)applyBgmVolume(bgmVolume.request(volume,rate));}
 async function playBgm(id,volume,rate,current=()=>true,fadeIn=0){
  if(disposed||!current())return;
  const generation=++bgmGeneration;
  if(id===bgmId&&bgm&&!bgm.ended)return;
  await unlock();
  const cue=await resolve('bgm',{id}),url=await client.assetUrl(cue.awbPath,'m4a',{waveId:cue.waveId});
  if(generation!==bgmGeneration||!current())return;
  await releaseBgm(rate);
  if(generation!==bgmGeneration||!current())return;
  const element=bgm=new Audio(url);
  element.preload='metadata';element.loop=!!cue.loop&&cue.loopStartSample===undefined;
  if(cue.loop&&cue.loopStartSample!==undefined){
   const start=cue.loopStartSample/cue.sampleRate,end=cue.loopEndSample/cue.sampleRate;
   element.addEventListener('timeupdate',()=>{if(element.currentTime>=end)element.currentTime=start+(element.currentTime-end);});
   element.addEventListener('ended',()=>{if(bgm===element){element.currentTime=start;void element.play().catch(e=>onStatus(e.message));}});
  }
  bgmGain=context.createGain();bgmVolume=createBgmVolume(volume);applyBgmVolume(volume);
  const output=outputFor(cue.categoryId);
  const envelope=bgmEnvelope=fadeIn?context.createGain():undefined;
  if(envelope){envelope.gain.value=0;bgmGain.connect(envelope).connect(output);}
  else bgmGain.connect(output);
  context.createMediaElementSource(element).connect(bgmGain);
  try{
   if(!bgmHolds)await element.play();
   if(bgm!==element||generation!==bgmGeneration)return;
   if(bgmHolds)element.pause();
   if(!current()){await releaseBgm(0);return;}
   bgmId=id;
   if(envelope){const now=context.currentTime;envelope.gain.setValueAtTime(0,now);envelope.gain.linearRampToValueAtTime(1,now+Math.trunc(1000*fadeIn/60)/1000);}
  }
  catch(error){if(bgm===element){await releaseBgm(0);throw error;}}
 }
 return {unlock,voice,voiceBusy:()=>voiceRequests.size!==0,effect,startEffect,updateEffectMix(){for(const update of effectMixers)update();},stopEffects,stopVoices,stopBgm,playBgm,changeBgmVolume,
  advanceBgmVolume(delta){if(bgmId!==-1&&!bgm.ended)applyBgmVolume(bgmVolume.advance(delta));},
  pauseExistingEffects,stopPriorityEffects,releaseSheet,
  holdVoices,holdBgm,pauseOneShots(paused){oneShotsPaused=paused;for(const record of voices)if(record.oneShot)(paused?record.pausePlayback:record.resumePlayback)();},
  playing:()=>bgmId!==-1&&bgm&&!bgm.ended,currentBgm:()=>bgm&&!bgm.ended?bgmId:-1,pause(){bgm?.pause();if(context?.state==='running')void context.suspend();},resume(){if(context?.state==='suspended')void context.resume().then(resumeBgm,e=>onStatus(e.message));else resumeBgm();},dispose(){disposed=true;stopEffects();stopVoices();selections.clear();pendingCues.clear();for(const v of voices)v.cancel();void stopBgm();for(const bus of categories.values()){bus.gain.disconnect();bus.filter?.disconnect();}categories.clear();void context?.close();}};
}
