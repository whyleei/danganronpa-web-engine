/** Bound conversion requests below the server's queue capacity. Other tabs can
 * still fill it: retry HTTP429 with bounded backoff, never a busy loop. */
export function createAssetClient(controller,{fetch:request=fetch,baseUrl=location.href,timeoutMs=60000,mediaTimeoutMs=660000,onArtifactRequest}={}){
 const signal=controller.signal,queue=[],inflight=new Map();let active=0;
 const delay=ms=>new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(timer);reject(signal.reason);};const timer=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},ms);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();});
 function acquire(){
  if(signal.aborted)return Promise.reject(signal.reason);
  if(active<4){active++;return Promise.resolve();}
  return new Promise((resolve,reject)=>{const entry={resolve,abort:()=>{const index=queue.indexOf(entry);if(index>=0)queue.splice(index,1);reject(signal.reason);}};queue.push(entry);signal.addEventListener('abort',entry.abort,{once:true});});
 }
 function release(){const next=queue.shift();if(next){signal.removeEventListener('abort',next.abort);next.resolve();}else active--;}
 async function response(url,options,deadline){let retryMs=100;
  for(;;){if(signal.aborted)throw signal.reason;if(performance.now()>=deadline)throw new Error('자산 준비 시간 초과');
   const r=await request(url,{...options,signal});if(r.status!==429)return r;await r.body?.cancel();
   const remaining=deadline-performance.now();if(remaining<=0)throw new Error('자산 준비 시간 초과');await delay(Math.min(retryMs,remaining));retryMs=Math.min(1500,retryMs*2);
  }
 }
 async function json(url,options,deadline){const r=await response(url,options,deadline);if(!r.ok){await r.body?.cancel();throw new Error(`HTTP ${r.status}`);}return r.json();}
 async function find(path,deadline=performance.now()+timeoutMs){
  const page=await json(`/api/assets?filter=${encodeURIComponent(path)}&exact=1`,undefined,deadline);
  return page.assets[0];
 }
 async function prepare(path,format,mediaOptions){await acquire();const deadline=performance.now()+(format==='mp4'||format==='m4a'?Math.max(timeoutMs,mediaTimeoutMs):timeoutMs);
  try{
   const asset=await find(path,deadline);if(!asset)throw new Error(`설치본에 없음: ${path}`);
   let job=await json(`/api/assets/${asset.assetId}/prepare`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...mediaOptions,format})},deadline);
   while(['queued','running'].includes(job.state)){if(performance.now()>=deadline)throw new Error('자산 준비 시간 초과');await delay(100);job=await json(`/api/jobs/${job.id}`,undefined,deadline);}
   if(job.state!=='ready')throw new Error(job.error??'자산 준비 실패');const url=new URL(job.url,baseUrl);if(url.origin!==new URL(baseUrl).origin||!url.pathname.startsWith('/api/'))throw new Error('Invalid asset URL');
   onArtifactRequest?.({path:asset.path,options:{...mediaOptions,format}});
   return url;
  }finally{release();}
 }
 function assetUrl(path,format,mediaOptions={}){const key=JSON.stringify([path,format,mediaOptions]);if(!inflight.has(key)){const task=prepare(path,format,mediaOptions);inflight.set(key,task);task.then(()=>inflight.delete(key),()=>inflight.delete(key));}return inflight.get(key);}
 async function bytes(path,{maxBytes,format='bin'}={}){
  if(format!=='bin'&&format!=='lin'&&format!=='ev8')throw new Error('Invalid binary asset format');
  const ceiling=(format==='bin'?64:128)*1024*1024;
  maxBytes??=format==='bin'?32*1024*1024:ceiling;
  if(!Number.isSafeInteger(maxBytes)||maxBytes<1||maxBytes>ceiling)throw new Error('Invalid asset byte limit');
  const r=await response(await assetUrl(path,format),undefined,performance.now()+timeoutMs),n=Number(r.headers.get('content-length'));
  if(!r.ok||!Number.isSafeInteger(n)||n<1||n>maxBytes){await r.body?.cancel();throw new Error('자원 읽기 실패 또는 크기 제한');}
  const b=new Uint8Array(await r.arrayBuffer());
  if(b.length!==n)throw new Error('Truncated asset');
  return b;
 }
 return {assetUrl,bytes,exists:async path=>!!await find(path)};
}
