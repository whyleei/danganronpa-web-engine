import { decodeLin } from '/formats/lin.js';
import { CameraSetupScene, dialogueRuns } from '/runtime/camera-scene.js';
import { RenderIndependentClock } from '/runtime/native-clock.js';
const $=s=>document.querySelector(s), clock=new RenderIndependentClock();
let scene, pendingInput=false, previous, request, controller, lastView='';
const json=async(url,options)=>{const r=await fetch(url,options);if(!r.ok)throw new Error(`HTTP ${r.status}`);return r.json();};
async function load(signal){
 const path='data/_scr/ha/e00_000_200.lin', page=await json(`/api/assets?filter=${encodeURIComponent(path)}`,{signal}), asset=page.assets.find(a=>a.path===path);
 if(!asset)throw new Error('카메라 설정 LIN을 설치본에서 찾지 못했습니다.');
 let job=await json(`/api/assets/${asset.assetId}/prepare`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({format:'bin'}),signal});
 const deadline=performance.now()+30000;
 while(['queued','running'].includes(job.state)){
  if(performance.now()>deadline)throw new Error('장면 준비 시간이 초과됐습니다.');
  await new Promise((resolve,reject)=>{const abort=()=>{clearTimeout(t);reject(signal.reason);};const t=setTimeout(()=>{signal.removeEventListener('abort',abort);resolve();},100);signal.addEventListener('abort',abort,{once:true});if(signal.aborted)abort();});
  job=await json(`/api/jobs/${job.id}`,{signal});
 }
 if(job.state!=='ready')throw new Error(job.error??'장면 준비 실패');
 const url=new URL(job.url,location.href);if(url.origin!==location.origin||!url.pathname.startsWith('/api/'))throw new Error('잘못된 장면 URL');
 const r=await fetch(url,{signal}), length=Number(r.headers.get('content-length'));if(!r.ok||!Number.isSafeInteger(length)||length>65536){await r.body?.cancel();throw new Error('장면 전달 실패');}
 return decodeLin(new Uint8Array(await r.arrayBuffer()));
}
function render(){
 const key=JSON.stringify([scene.phase,scene.text,scene.selected,scene.visible,scene.mode]);if(key===lastView)return;lastView=key;
 $('#screen').dataset.phase=scene.phase;$('#screen').dataset.pc=scene.vm.pc;$('#screen').dataset.cameraMode=scene.mode??'';
 $('#dialogue').hidden=!scene.visible||scene.phase==='choice'||scene.phase==='complete';$('#choice').hidden=scene.phase!=='choice';$('#complete').hidden=scene.phase!=='complete';
 $('#dialogue-text').replaceChildren(...dialogueRuns(scene.text).map(run=>{const span=document.createElement('span');span.className=run.color;span.textContent=run.text;return span;}));
 $('#advance').hidden=scene.phase!=='text';
 if(scene.phase==='choice'){
  $('#question').textContent=scene.text;$('#options').replaceChildren(...scene.options.map((name,i)=>{const b=document.createElement('button');b.textContent=name.trim();b.setAttribute('aria-pressed',String(scene.selected===i));b.addEventListener('pointerenter',()=>{scene.selected=i;render();});b.addEventListener('click',()=>{scene.selected=i;pendingInput=true;});return b;}));
 }
 if(scene.phase==='complete'){
  try{localStorage.setItem('udg.camera-mode',scene.mode);}catch{}
  $('#completion-text').textContent=`카메라 설정 완료 · ${scene.mode==='auto'?'자동':'수동'}`;
  $('#screen').dispatchEvent(new CustomEvent('camera-setting-complete',{bubbles:true,detail:{mode:scene.mode}}));
 }
 if(scene.phase==='blocked'){$('#entry').hidden=false;$('#status').textContent=`장면 실행 중단: ${scene.error}`;}
}
function frame(now){
 request=undefined;if(!scene||document.hidden)return;const nowUs=Math.round(now*1000);
 if(previous!==undefined)clock.advanceElapsedUs(nowUs-previous,{},delta=>{if(pendingInput){pendingInput=false;scene.confirm();return;}scene.update(delta);});
 previous=nowUs;render();if(!['complete','blocked'].includes(scene.phase))request=requestAnimationFrame(frame);
}
async function start(){controller?.abort();controller=new AbortController();cancelAnimationFrame(request);scene=undefined;$('#start').disabled=true;$('#entry').hidden=false;$('#complete').hidden=true;$('#status').textContent='장면을 준비하고 있습니다…';
 try{const file=await load(controller.signal);scene=new CameraSetupScene(file);pendingInput=false;previous=undefined;clock.reset();lastView='';$('#entry').hidden=true;request=requestAnimationFrame(frame);}catch(e){if(!controller.signal.aborted)$('#status').textContent=e.message;}finally{$('#start').disabled=false;}}
$('#start').addEventListener('click',start);$('#restart').addEventListener('click',start);$('#advance').addEventListener('click',()=>{pendingInput=true;});
document.addEventListener('keydown',e=>{if(!scene||e.repeat)return;if(['Enter',' '].includes(e.key)){e.preventDefault();pendingInput=true;}else if(scene.phase==='choice'&&['ArrowLeft','ArrowRight'].includes(e.key)){e.preventDefault();scene.selected=e.key==='ArrowLeft'?0:1;render();}});
document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(request);request=undefined;previous=undefined;pendingInput=false;clock.reset();if(!document.hidden&&scene&&!['complete','blocked'].includes(scene.phase))request=requestAnimationFrame(frame);});
window.addEventListener('pagehide',()=>{controller?.abort();cancelAnimationFrame(request);});
