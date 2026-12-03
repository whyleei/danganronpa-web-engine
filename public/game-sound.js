/** Native browser media adapter. Short voice lines use native AudioContext
 * decoding, long BGM/video remain ranged HTML media streams. */
export function createGameSound(client,controller,onStatus){
 let context,bgm,bgmGain,bgmId=-1,disposed=false;const voices=new Set(),effects=new Set(),effectMixers=new Set(),selections=new Map(),pendingCues=new Map();
 async function unlock(){if(!context)context=new AudioContext();if(context.state==='suspended')await context.resume();}
 async function resolve(kind,fields,signal=controller.signal){const q=new URLSearchParams({kind,locale:'jp',...Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,String(v)]))}),r=await fetch('/api/sound?'+q,{signal});if(!r.ok)throw new Error('음성 자료 연결 실패: HTTP '+r.status);return r.json();}
 function resolveEffect(fields,signal){
  const id=fields.id,previous=pendingCues.get(id);
  const pending=(previous?.catch(()=>{})??Promise.resolve()).then(async()=>{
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
 async function short(kind,fields,volume,{signal=controller.signal,onPlaying,pan=0,mix}={}){
  signal.throwIfAborted();await unlock();signal.throwIfAborted();
  const cue=await (kind==='se'?resolveEffect(fields,signal):resolve(kind,fields,signal));
  if(cue.silent)return;
  const waves=cue.waves??[cue];
  const decoding=new Map();
  const buffers=await Promise.all(waves.map(wave=>{
   const key=JSON.stringify([wave.sourcePath??cue.awbPath,wave.waveId]);
   if(!decoding.has(key))decoding.set(key,decodeWave(cue.awbPath,wave,signal));
   return decoding.get(key);
  }));
  signal.throwIfAborted();if(disposed)throw new Error('Audio disposed');
  return new Promise((resolve,reject)=>{
   const gain=context.createGain(),panner=pan||mix?context.createStereoPanner():null,sources=buffers.map((buffer,i)=>{
    const source=context.createBufferSource(),wave=waves[i];source.buffer=buffer;
    if(wave.loop){
     source.loop=true;
     if(wave.loopStartSample!==undefined){
      source.loopStart=wave.loopStartSample/wave.sampleRate;
      source.loopEnd=Math.min(buffer.duration,wave.loopEndSample/wave.sampleRate);
     }
    }
    source.connect(gain);return source;
   }),record={cancel};
   let remaining=sources.length;
   function finish(error){
    if(!voices.delete(record))return;
    signal.removeEventListener('abort',cancel);
    for(const source of sources){source.onended=null;source.disconnect();}
    gain.disconnect();panner?.disconnect();effectMixers.delete(updateMix);
    if(error)reject(error);else resolve();
   }
   function stop(error){
    for(const source of sources)try{source.stop();}catch{}
    finish(error);
   }
   function cancel(){stop(signal.reason??Error('Audio cancelled'));}
   function applyMix(level,balance){
    gain.gain.value=Math.max(0,Math.min(1,(level??100)/100));
    if(panner)panner.pan.value=Math.max(-1,Math.min(1,balance/100));
   }
   function updateMix(){const sample=mix();applyMix(sample.volume,sample.pan);}
   applyMix(volume,pan);
   if(panner)gain.connect(panner).connect(context.destination);
   else gain.connect(context.destination);
   if(mix)effectMixers.add(updateMix);
   voices.add(record);signal.addEventListener('abort',cancel,{once:true});
   try{
    const when=context.currentTime;
    sources.forEach((source,i)=>{
     source.onended=()=>{if(!--remaining)finish();};
     source.start(when+(waves[i].startMs??0)/1000);
    });
    onPlaying?.();
   }catch(error){stop(error);}
  });
 }
 const voice=(v,options)=>short('voice',{speaker:v.speaker,bank:v.bank,line:v.line},v.volume,options);
 function startEffect(id,volume=100,options={}){
  const handle=new AbortController();
  const signal=AbortSignal.any([controller.signal,options.signal??controller.signal,handle.signal]);
  effects.add(handle);
  const done=short('se',{id},volume,{...options,signal}).catch(error=>{
   if(!handle.signal.aborted)throw error;
  }).finally(()=>effects.delete(handle));
  return {stop:()=>handle.abort(),done};
 }
 const effect=(id,volume,options)=>startEffect(id,volume,options).done;
 function stopEffects(){for(const handle of effects)handle.abort();effects.clear();}
 async function stopBgm(rate=0){if(!bgm)return;const old=bgm,oldGain=bgmGain;bgm=undefined;bgmGain=undefined;bgmId=-1;if(rate&&context&&oldGain){const end=context.currentTime+rate/60;oldGain.gain.cancelScheduledValues(context.currentTime);oldGain.gain.setValueAtTime(oldGain.gain.value,context.currentTime);oldGain.gain.linearRampToValueAtTime(0,end);await new Promise(r=>setTimeout(r,rate*1000/60));}old.pause();old.removeAttribute('src');old.load();oldGain?.disconnect();}
 async function playBgm(id,volume,rate){if(id===bgmId)return;await unlock();const cue=await resolve('bgm',{id}),url=await client.assetUrl(cue.awbPath,'m4a',{waveId:cue.waveId});await stopBgm(rate);if(disposed)return;bgm=new Audio(url);const element=bgm;element.preload='metadata';element.loop=!!cue.loop&&cue.loopStartSample===undefined;if(cue.loop&&cue.loopStartSample!==undefined){const start=cue.loopStartSample/cue.sampleRate,end=cue.loopEndSample/cue.sampleRate;element.addEventListener('timeupdate',()=>{if(element.currentTime>=end)element.currentTime=start+(element.currentTime-end);});element.addEventListener('ended',()=>{if(bgm===element){element.currentTime=start;void element.play().catch(e=>onStatus(e.message));}});}bgmGain=context.createGain();bgmGain.gain.value=Math.min(1,volume/100);context.createMediaElementSource(element).connect(bgmGain).connect(context.destination);await element.play();bgmId=id;}
 return {unlock,voice,effect,startEffect,updateEffectMix(){for(const update of effectMixers)update();},stopEffects,stopBgm,playBgm,playing:()=>bgmId!==-1&&bgm&&!bgm.ended,pause(){bgm?.pause();if(context?.state==='running')void context.suspend();},resume(){if(context?.state==='suspended')void context.resume();if(bgm)void bgm.play().catch(e=>onStatus(e.message));},dispose(){disposed=true;stopEffects();selections.clear();pendingCues.clear();for(const v of voices)v.cancel();void stopBgm();void context?.close();}};
}
