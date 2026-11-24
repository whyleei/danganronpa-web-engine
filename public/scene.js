import {createAssetClient}from'/asset-client.js';
import{CharacterObject}from'/runtime/character-object.js';
import{BncAnimation}from'/runtime/bnc-animation.js';
import{RenderIndependentClock}from'/runtime/native-clock.js';
import {decodeNativeBnc,findModelBinding,characterAttachments} from '/runtime/bnc-model.js';
import {Renderer3D} from '/runtime/renderer3d.js';import {World3D} from '/runtime/world3d.js';
import {identityMatrix,multiplyAffine,nativeModelMatrixInto} from '/runtime/model-transform.js';
import {AdaptiveResolution,createRenderScheduler,renderSize,resizeDrawingBuffer,FrameProfile} from '/performance.js';
const canvas=document.querySelector('canvas'),status=document.querySelector('#status'),button=document.querySelector('#rotate'),controller=new AbortController();
const {assetUrl,bytes}=createAssetClient(controller);
let renderer,world,model,instances=[],actors=[],loaded=[],motionClock=new RenderIndependentClock(),previous,attachments,textures=[],drag,yaw=.12,pitch=0,distance=3.6,rotating=false,lost=false,disposed=false;
const query=new URLSearchParams(location.search),profile=query.get('profile')==='1'?new FrameProfile():undefined,quality=new AdaptiveResolution(query.get('quality')??'auto');let caps;
async function setup(){
 const gl=canvas.getContext('webgl2',{antialias:true,alpha:false});if(!gl)throw new Error('WebGL2 필요');renderer=new Renderer3D(gl);world=new World3D(renderer);instances=[];
 actors=[];instances=[];
 for(const [j,item]of loaded.entries()){
  const ids=new Map();for(const [slot,image]of item.images)ids.set(slot,renderer.uploadTexture(image));
  const actor=new CharacterObject(world,item.model,j*1000,ids);if(item.motion)actor.play(item.motion,item.clip);actors.push(actor);instances.push(...actor.instances);
 }
 if(attachments){actors[1].attachTo(actors[0],attachments.hair.bone);actors[2].attachTo(actors[0],attachments.face.bone);}
 const samples=Math.max(1,gl.getParameter(gl.SAMPLES)||1);caps={maxRenderbufferSize:gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),maxViewport:gl.getParameter(gl.MAX_VIEWPORT_DIMS),bytesPerPixel:samples>1?samples*8+4:12};
}
let center,radius;
const norm=identityMatrix(),baseRotation=identityMatrix(),orbit=identityMatrix(),intermediate=identityMatrix(),transform=identityMatrix(),projection=new Float32Array(16);
const scheduler=createRenderScheduler({render:frame=>{
 if(!world||lost||disposed)return;const start=performance.now(),nowUs=Math.round(frame.timestamp*1000);if(previous!==undefined)motionClock.advanceElapsedUs(nowUs-previous,{},delta=>{for(const actor of actors)actor.update(delta);});previous=nowUs;const simulated=performance.now();if(rotating)yaw+=frame.elapsedSeconds*.45;
 const size=renderSize({cssWidth:canvas.clientWidth,cssHeight:canvas.clientHeight,dpr:devicePixelRatio,mode:quality.mode,autoScale:quality.scale,...caps});resizeDrawingBuffer(canvas,renderer.gl,size);
 nativeModelMatrixInto(baseRotation,1,1,-Math.PI/2,0,0,0,0,0);multiplyAffine(norm,baseRotation,intermediate);
 nativeModelMatrixInto(orbit,1,1,pitch,yaw,0,0,0,-distance*Math.max(1,.77/(canvas.width/canvas.height)));multiplyAffine(intermediate,orbit,transform);
 for(const instance of instances)instance.local.set(transform);const transformed=performance.now();world.prepareReusable();const prepared=performance.now();
 const f=1/Math.tan(Math.PI/8),near=.05,far=100;projection[0]=f/(canvas.width/canvas.height);projection[5]=f;projection[10]=(far+near)/(near-far);projection[11]=-1;projection[14]=2*far*near/(near-far);world.render(projection);
 const ended=performance.now();quality.observe({cpuMs:ended-start,frameMs:frame.frameMs,continuous:frame.animating});profile?.record(frame.frameMs,{simulation:simulated-start,transform:transformed-simulated,prepare:prepared-transformed,submit:ended-prepared,total:ended-start},canvas,frame.timestamp);canvas.dataset.frames=String(Number(canvas.dataset.frames??0)+1);canvas.dataset.motionFrames=actors.map(a=>a.motion?.frame??0).join(',');
}});
canvas.addEventListener('pointerdown',e=>{if(drag)return;drag={id:e.pointerId,x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);});
canvas.addEventListener('pointermove',e=>{if(drag?.id!==e.pointerId)return;yaw+=(e.clientX-drag.x)*.008;pitch=Math.max(-1,Math.min(1,pitch+(e.clientY-drag.y)*.008));drag.x=e.clientX;drag.y=e.clientY;scheduler.invalidate();});for(const type of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(type,e=>{if(drag?.id===e.pointerId)drag=undefined;});
canvas.addEventListener('wheel',e=>{e.preventDefault();distance=Math.max(1.5,Math.min(8,distance+e.deltaY*.002));scheduler.invalidate();},{passive:false});
button.addEventListener('click',()=>{rotating=!rotating;button.textContent=rotating?'회전 중지':'자동 회전';scheduler.setAnimating(rotating||actors.some(a=>a.motion&&!a.motion.paused));scheduler.invalidate();});
const resize=new ResizeObserver(()=>scheduler.invalidate());resize.observe(canvas);
document.addEventListener('visibilitychange',()=>{drag=undefined;previous=undefined;motionClock.reset();scheduler.setSuspended(document.hidden||lost);});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();lost=true;scheduler.setSuspended(true);status.textContent='GPU 복구 대기';});
canvas.addEventListener('webglcontextrestored',async()=>{try{await setup();lost=false;quality.reset();scheduler.setSuspended(document.hidden);scheduler.invalidate();status.textContent='GPU 복구됨';}catch(e){status.textContent=e.message;}});
addEventListener('pagehide',()=>{disposed=true;controller.abort();scheduler.dispose();resize.disconnect();world?.dispose();renderer?.dispose();for(const [,image]of textures)image.close();});
document.querySelector('#character').addEventListener('change',e=>{location.href='/scene.html?character='+e.target.value;});
document.querySelector('#motion').addEventListener('click',e=>{const paused=!actors[0]?.motion?.paused;for(const actor of actors)if(actor.motion)actor.motion.paused=paused;e.target.textContent=paused?'애니메이션 재생':'애니메이션 정지';status.textContent=paused?'애니메이션 정지됨':'애니메이션 재생 중';previous=undefined;motionClock.reset();scheduler.setAnimating(rotating||!paused);scheduler.invalidate();});
try{
 const komaru=new URLSearchParams(location.search).get('character')==='komaru';
 document.querySelector('h1').textContent=komaru?'코마루':'모노쿠마';canvas.setAttribute('aria-label',komaru?'원작 코마루 3D 모델':'원작 모노쿠마 3D 모델');document.title='UDG · '+(komaru?'코마루':'모노쿠마')+' 3D';document.querySelector('#character').value=komaru?'komaru':'monokuma';
 const bindings=await bytes('data/_dat/pchr64.bnd');if(komaru){attachments=characterAttachments(await bytes('data/_dat/character64.bnd'),1);if(attachments.body!==1||attachments.face.model!==2||attachments.hair.model!==3)throw new Error('Character resource set changed');}
 const definitions=komaru?[['pl00_body','pl00_00_body_anm'],['pl00_hair','pl00_00_hair_anm'],['pl00_ac_face','pl00_00_ac_face_anm']]:[['en00','en00_anm']];
 for(const [name,motionName]of definitions){
  status.textContent=`${name} 준비 중…`;const parsed=decodeNativeBnc(await bytes(`data/_chr/${name}.bnc`)),binding=findModelBinding(bindings,`${name}.bnc`),images=[];
  const slots=[...new Set(parsed.primitives.map(p=>p.textureSlot))];
  for(const slot of slots){const tex=binding.textures[slot];if(!tex)throw new Error('Missing PCHR texture');const r=await fetch(await assetUrl(`data/_tex_pc/${tex}`,'png'),{signal:controller.signal});if(!r.ok)throw new Error('Texture delivery failed');const image=await createImageBitmap(await r.blob(),{colorSpaceConversion:'none',premultiplyAlpha:'none'});images.push([slot,image]);textures.push([slot,image]);}
  const motion=new BncAnimation(await bytes(`data/_chr/${motionName}.bnc`));let clip=-1;for(let i=0;i<motion.clipCount;i++){try{motion.clip(i);clip=i;break;}catch{}}if(clip<0)throw new Error('No supported motion clip');loaded.push({model:parsed,motion,clip,images});
 }
 model={primitives:loaded.flatMap(i=>i.model.primitives)};
 const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const part of model.primitives)part.positions.forEach((n,i)=>{min[i%3]=Math.min(min[i%3],n);max[i%3]=Math.max(max[i%3],n);});center=min.map((n,i)=>(n+max[i])/2);radius=Math.max(...min.map((n,i)=>max[i]-n))/2;if(!Number.isFinite(radius)||radius<=0)throw new Error('Invalid model bounds');norm[0]=norm[5]=norm[10]=1/radius;for(let i=0;i<3;i++)norm[12+i]=-center[i]/radius;
 await setup();status.textContent='애니메이션 재생 중';canvas.dataset.ready='true';scheduler.setSuspended(document.hidden);scheduler.setAnimating(true);scheduler.invalidate();
}catch(e){if(!disposed){status.textContent=e.message;canvas.dataset.error=e.message;console.error(e);}}
