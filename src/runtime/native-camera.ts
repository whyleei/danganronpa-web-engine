/** Steam camera kernels, recovered from 0224B0/021690/124B80. Addresses are
 * image-relative to 0x140000000. This module does not supply missing world
 * collision, camera mode dispatch, player bones, or initial history values. */
import type {NativePlayerStartupGlobals} from './native-player-state.ts';

const f=Math.fround;
const PI=f(Math.PI),TAU=f(2*Math.PI);
const add=(a:number,b:number)=>f(a+b),sub=(a:number,b:number)=>f(a-b),mul=(a:number,b:number)=>f(a*b),div=(a:number,b:number)=>f(a/b);
const sin=(a:number)=>f(Math.sin(a)),cos=(a:number)=>f(Math.cos(a));
export type NativeVector=readonly [number,number,number];
/** 103D50 publishes the derived axes and angles of a directly positioned view. */
export function publishNativeCameraLook(g:Pick<NativePlayerStartupGlobals,'readFloat'|'float'>){
 const [x,y,z]=[0,1,2].map(i=>sub(g.readFloat(0x802cd0+4*i),g.readFloat(0x802cc4+4*i)));
 const horizontalSquared=add(mul(x,x),mul(y,y));
 const horizontal=f(Math.sqrt(horizontalSquared)),distance=f(Math.sqrt(add(horizontalSquared,mul(z,z))));
 const scale=distance<f(.000001)?0:div(1,distance);
 [mul(x,scale),mul(y,scale),scale?mul(z,scale):1].forEach((value,i)=>g.float(0x802cf4+4*i,value));
 g.float(0x802ce4,distance);g.float(0x802ce8,horizontal);g.float(0x802cec,z);
 g.float(0x802cdc,f(Math.atan2(y,x)));g.float(0x802ce0,f(Math.atan2(z,horizontal)));
}
export type NativeScreenProjection={nativeViewProjection:Float32Array;logicalWidth:number;logicalHeight:number};
/** 10EAC0 projects to the top-left-origin logical viewport. */
export function projectNativeScreenPoint([x,y,z]:NativeVector,{nativeViewProjection:m,logicalWidth,logicalHeight}:NativeScreenProjection):[number,number]{
 const component=(i:number)=>add(add(add(mul(x,m[i]),mul(y,m[i+4])),mul(z,m[i+8])),m[i+12]);
 const inverse=div(1,component(3)),halfWidth=Math.trunc(logicalWidth/2),halfHeight=Math.trunc(logicalHeight/2);
 return [add(halfWidth,mul(mul(halfWidth,component(0)),inverse)),sub(halfHeight,mul(mul(halfHeight,component(1)),inverse))];
}
/** eyeXYZ, targetXYZ, yaw, pitch, zoom, distance. Native stride 40 bytes. */
export type NativeCameraFrame=Float32Array;
export type NativeCameraParameters={pitchDegrees:number;distance:number;lateralOffset:number;heightOffset:number;inputSpeed:number;minPitchDegrees:number;maxPitchDegrees:number;zoom:number};
export function nativeCameraParameterIndex(characterId:number):120|134{return characterId>=1&&characterId<=3?120:134;}
/** 0600B0; PARAMS64 primary pointer is header+24, count at +32. */
export function decodeNativeCameraParameters(bytes:Uint8Array,index:number):NativeCameraParameters{
 if(bytes.length<36||!Number.isSafeInteger(index)||index<0)throw new Error('Invalid camera parameter table/index');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),base=view.getBigUint64(24,true),count=view.getUint32(32,true);
 if(base>BigInt(bytes.length)||index+8>count||base+BigInt((index+8)*4)>BigInt(bytes.length))throw new Error('Truncated camera parameter array');
 const a=Array.from({length:8},(_,i)=>f(view.getInt32(Number(base)+(index+i)*4,true)));
 return {pitchDegrees:a[0],distance:mul(a[1],f(.01)),lateralOffset:mul(a[2],f(.01)),heightOffset:mul(a[3],f(.01)),inputSpeed:mul(a[4],f(.01)),minPitchDegrees:a[5],maxPitchDegrees:a[6],zoom:mul(a[7],f(.01))};
}
export function applyNativeCameraParameters(globals:NativePlayerStartupGlobals,bytes:Uint8Array,index:number){
 const p=decodeNativeCameraParameters(bytes,index);
 [p.pitchDegrees,p.distance,p.lateralOffset,p.heightOffset,p.inputSpeed,p.minPitchDegrees,p.maxPitchDegrees,p.zoom].forEach((value,i)=>globals.float(0x7ebbd0+4*i,value));
 globals.float(0x2e44f0,nativeDegreesToRadians(p.pitchDegrees));
}
export const nativeDegreesToRadians=(degrees:number)=>div(mul(f(degrees),TAU),360);
/** 103B80's bounded, float32 wrapping (four groups of four adjustments). */
export function normalizeNativeCameraAngle(value:number):number{
 let a=f(value);if(!Number.isFinite(a))throw new Error('Non-finite camera angle');
 for(let i=0;i<16;i++){if(a>PI)a=sub(a,TAU);else if(a< -PI)a=add(a,TAU);else return a;}return a;
}
function frame(a:Float32Array){if(a.length!==10||!Array.from(a).every(Number.isFinite))throw new Error('Native camera frame must contain ten finite floats');}
/** 021690. Angle delta return lives in XMM0; Hex-Rays' printed pseudocode
 * loses that return and misleadingly multiplies the old angle instead. */
export function interpolateNativeCamera(out:NativeCameraFrame,from:NativeCameraFrame,to:NativeCameraFrame,alpha:number,zoomAlpha:number):void{
 frame(out);frame(from);frame(to);const a=from.slice(),b=to.slice();
 for(let i=0;i<6;i++)out[i]=add(a[i],mul(sub(b[i],a[i]),alpha));
 for(let i=6;i<8;i++)out[i]=normalizeNativeCameraAngle(add(a[i],mul(normalizeNativeCameraAngle(sub(b[i],a[i])),alpha)));
 for(let i=8;i<10;i++)out[i]=add(a[i],mul(sub(b[i],a[i]),zoomAlpha));
}
export type NativeCameraState={
 /** Native +0/+40/+80/+120 histories. Supply actual initialized frames. */
 current:NativeCameraFrame;goal:NativeCameraFrame;resolved:NativeCameraFrame;output:NativeCameraFrame;
 smoothingScale:number;inertia:number;skipFirstCollision:boolean;skipSecondCollision:boolean;resetCount:number;forceReset:boolean;previousCorrection:number;
};
export type NativeCameraCollision={
 /** 021DC0 and 0217E0 mutate the +80 frame and return their correction.
  * The owner supplies the native +2360 candidate list and world queries. */
 first?:(pose:NativeCameraFrame)=>number;second?:(pose:NativeCameraFrame)=>number;
};
function eyeFromPose(p:NativeCameraFrame){
 // Native 0224B0 intentionally has no cos(pitch) factor on horizontal XY.
 p[0]=sub(p[3],mul(cos(p[6]),p[9]));p[1]=sub(p[4],mul(sin(p[6]),p[9]));p[2]=sub(p[5],mul(sin(p[7]),p[9]));
}
function recalculatePose(p:NativeCameraFrame){
 const x=sub(p[0],p[3]),y=sub(p[1],p[4]),z=sub(p[2],p[5]);
 p[9]=f(Math.sqrt(add(add(mul(y,y),mul(x,x)),mul(z,z))));
 p[6]=f(Math.atan2(sub(p[4],p[1]),sub(p[3],p[0])));
 p[7]=f(Math.atan2(sub(p[5],p[2]),mul(cos(p[7]),p[9])));
}
/** 0224B0. nativeDeltaScale is global 802CA4, NOT seconds or RAF count.
 * Both native collision branches are mandatory unless their actual skip
 * bytes are set. There is deliberately no zero-effect collision fallback. */
export function advanceNativeCamera(state:NativeCameraState,nativeDeltaScale:number,collision:NativeCameraCollision):NativeCameraFrame{
 for(const p of[state.current,state.goal,state.resolved,state.output])frame(p);
 if(!Number.isFinite(nativeDeltaScale)||!Number.isInteger(state.resetCount)||state.resetCount<0||state.resetCount>65535)throw new Error('Invalid native camera state');
 if(!state.skipFirstCollision&&typeof collision.first!=='function')throw new Error('Native camera 021DC0 collision adapter missing');
 if(!state.skipSecondCollision&&typeof collision.second!=='function')throw new Error('Native camera 0217E0 collision adapter missing');
 let alpha=mul(nativeDeltaScale,state.smoothingScale);if(alpha>1||state.resetCount>0||state.forceReset)alpha=1;
 let zoomAlpha=Math.max(alpha,f(.7));
 interpolateNativeCamera(state.current,state.current,state.goal,alpha,zoomAlpha);
 eyeFromPose(state.goal);state.resolved.set(state.goal);
 let correction=state.skipFirstCollision?0:f(collision.first!(state.resolved));
 recalculatePose(state.resolved);
 if(!state.skipSecondCollision)correction=add(correction,collision.second!(state.resolved));
 if(!Number.isFinite(correction))throw new Error('Invalid native camera collision correction');
 state.inertia=Math.min(f(.9),add(state.inertia,Math.abs(sub(state.previousCorrection,correction))));state.previousCorrection=correction;
 let secondAlpha=Math.max(f(.3),sub(1,state.inertia));
 if(state.forceReset||state.resetCount>0){state.forceReset=false;state.resetCount=(state.resetCount-1)&65535;secondAlpha=1;zoomAlpha=1;}
 secondAlpha=mul(secondAlpha,alpha);
 interpolateNativeCamera(state.output,state.output,state.resolved,secondAlpha,zoomAlpha);
 if(state.output[9]>state.goal[9])state.output[9]=state.goal[9];eyeFromPose(state.output);
 state.inertia=mul(state.inertia,f(.925));return state.output;
}
/** 0227A0 writes desired values into the +40 history before 0224B0. */
export function setNativeCameraGoal(state:NativeCameraState,target:NativeVector,yaw:number,pitch:number,distance:number,zoom:number){
 state.goal.set(target,3);state.goal[6]=yaw;state.goal[7]=pitch;state.goal[8]=zoom;state.goal[9]=distance;
}
/** Ordinary 05BF00 target branch only; filteredYaw is native state+64,
 * not raw player heading. Bone/alternate-camera branches must use their own
 * recovered transforms and must not call this helper as a fallback. */
export function nativeFreeCameraTarget(player:NativeVector,filteredYaw:number,parameters:NativeCameraParameters):NativeVector{
 const a=sub(filteredYaw,div(TAU,4));return [add(player[0],mul(cos(a),parameters.lateralOffset)),add(player[1],mul(sin(a),parameters.lateralOffset)),add(player[2],parameters.heightOffset)];
}
/** 060F80 reset assignments. These are inputs to 0583C0, not a completed
 * camera frame: mode dispatch and both collision passes still have to run. */
export function nativeCameraResetInputs(parameters:NativeCameraParameters,playerHeading:number){
 return {mode:1 as const,yaw:f(playerHeading),pitch:nativeDegreesToRadians(parameters.pitchDegrees),distance:parameters.distance,zoom:parameters.zoom,near:f(.05),resetCount:1};
}
/** 020E10 global publication; 021C40 is debug target drawing only. */
export function publishNativeCameraFrame(p:NativeCameraFrame){
 frame(p);const {horizontal,vertical,direction}=nativeCameraOrbitVector(p[6],p[7],p[9]);
 return {eye:[p[0],p[1],p[2]] as NativeVector,target:[p[3],p[4],p[5]] as NativeVector,yaw:p[6],pitch:p[7],zoom:p[8],distance:p[9],horizontalDistance:horizontal,verticalDistance:vertical,direction};
}
function nativeCameraOrbitVector(yaw:number,pitch:number,distance:number){
 const horizontal=mul(cos(pitch),distance),vertical=mul(sin(pitch),distance);
 const raw:NativeVector=[mul(cos(yaw),horizontal),mul(sin(yaw),horizontal),vertical];
 const length=f(Math.sqrt(add(add(mul(raw[0],raw[0]),mul(raw[1],raw[1])),mul(raw[2],raw[2]))));
 // 10E6F0 uses one reciprocal followed by multiplication; unlike the view
 // matrix normalizer it has an epsilon branch and a +Z fallback.
 const inverse=div(1,length),direction:NativeVector=Math.abs(length)>=f(.000001)?[mul(raw[0],inverse),mul(raw[1],inverse),mul(raw[2],inverse)]:[0,0,1];
 return {raw,horizontal,vertical,direction};
}
/** 103E50 puts the eye at the supplied distance and bearing from the target. */
export function publishNativeCameraOrbit(g:NativePlayerStartupGlobals,target:NativeVector,yaw:number,pitch:number,distance:number){
 const {raw,horizontal,vertical,direction}=nativeCameraOrbitVector(yaw,pitch,distance);
 target.forEach((value,i)=>{
  g.float(0x802cc4+4*i,sub(value,raw[i]));
  g.float(0x802cd0+4*i,value);
  g.float(0x802cf4+4*i,direction[i]);
 });
 [yaw,pitch,distance,horizontal,vertical].forEach((value,i)=>g.float(0x802cdc+4*i,value));
}
export type NativeCameraMatrixInput={eye:NativeVector;target:NativeVector;yaw:number;pitch:number;roll:number;zoom:number;near:number;far:number;fov:number;logicalWidth:number;logicalHeight:number;specialUp:boolean;shakeTicks:number;shakeZ?:number;backgroundShakeZ?:number};
/** 124B80 samples from accumulated native seconds, then ages the timer.
 * rAF reuses the sampled offset and never consumes the timer. */
export function nativeViewShake(seconds:number,frequency:number,amplitude:number,ticks:number,total:number,delta:number){
 if(ticks===0)return {z:0,ticks};
 if(!Number.isFinite(seconds)||!Number.isFinite(frequency)||!Number.isFinite(amplitude)||total<=0)
  throw Error('Invalid native camera shake state');
 const envelope=Math.min(1,mul(div(ticks,total),2));
 const phase=f(mul(mul(seconds,64),frequency)%TAU);
 return {z:mul(sin(phase),mul(amplitude,envelope)),ticks:Math.max(0,ticks-delta)};
}
function dot(a:NativeVector,b:NativeVector){return add(add(mul(a[0],b[0]),mul(a[1],b[1])),mul(a[2],b[2]));}
function cross(a:NativeVector,b:NativeVector):NativeVector{return [sub(mul(a[1],b[2]),mul(a[2],b[1])),sub(mul(a[2],b[0]),mul(a[0],b[2])),sub(mul(a[0],b[1]),mul(a[1],b[0]))];}
function normalized(v:NativeVector):NativeVector{const length=f(Math.sqrt(dot(v,v)));if(!(length>0)||!Number.isFinite(length))throw new Error('Unrecovered singular native camera matrix input');return [div(v[0],length),div(v[1],length),div(v[2],length)];}
function product(a:Float32Array,b:Float32Array){const out=new Float32Array(16);for(let r=0;r<4;r++)for(let c=0;c<4;c++)out[r*4+c]=add(add(mul(a[r*4+3],b[12+c]),mul(a[r*4+1],b[4+c])),add(mul(a[r*4+2],b[8+c]),mul(a[r*4],b[c])));return out;}
const cameraUp=(i:NativeCameraMatrixInput):NativeVector=>i.specialUp
 ?normalized([-mul(cos(i.yaw),sin(i.pitch)),cos(i.pitch),-mul(sin(i.yaw),sin(i.pitch))]):[0,1,0];

/** 085C70 → 126AC0 sets the ordinary shadow volume. 125920 uses the
 * unshaken camera target for both the light origin and the caster search. */
export function nativeShadowView(camera:NativeCameraMatrixInput,direction:NativeVector){
 const halfWidth=5,sweep=mul(add(mul(sin(camera.pitch),f(.4)),f(.3)),halfWidth);
 const target=camera.target;
 const focus:[number,number]=[add(target[0],mul(cos(camera.yaw),sweep)),add(target[1],mul(sin(camera.yaw),sweep))];
 const origin:NativeVector=[-add(target[0],mul(direction[0],50)),add(target[2],mul(direction[2],50)),add(target[1],mul(direction[1],50))];
 const forwardRaw:NativeVector=[sub(-focus[0],origin[0]),sub(target[2],origin[1]),sub(focus[1],origin[2])];
 if(!dot(forwardRaw,forwardRaw))return null;
 const forward=normalized(forwardRaw),rightRaw=cross(cameraUp(camera),forward);
 if(!dot(rightRaw,rightRaw))return null;
 const right=normalized(rightRaw),up=cross(forward,right);
 // Native world → (-X,Z,Y) → light view → D3D orthographic clip coordinates.
 const worldToLight=new Float32Array([-right[0],-up[0],-forward[0],0,
  right[2],up[2],forward[2],0,right[1],up[1],forward[1],0,
  -dot(origin,right),-dot(origin,up),-dot(origin,forward),1]);
 const near=-40,invDepth=div(1,100-near),scale=div(1,halfWidth);
 const ortho=new Float32Array([scale,0,0,0,0,scale,0,0,0,0,invDepth,0,0,0,mul(-near,invDepth),1]);
 return {focus,halfWidth,projection:product(worldToLight,ortho)};
}
/** 124B80 + 1209F0, finite/non-singular inputs. Matrices use
 * native row-vector row-major storage. nativeView already accepts native
 * Z-up model coordinates: do not perform another Y/Z conversion upstream.
 * WebGL projection changes clip depth [0,1]→[-1,1] only. */
export function nativeCameraMatrices(input:NativeCameraMatrixInput){
 const i=input,shake=i.shakeZ??0;
 if(i.shakeTicks!==0&&i.shakeZ===undefined)throw Error('Native camera active shake branch requires a sampled offset');
 if(![...i.eye,...i.target,i.yaw,i.pitch,i.roll,i.zoom,i.near,i.far,i.fov,i.logicalWidth,i.logicalHeight,shake].every(Number.isFinite)||i.logicalWidth<=0||i.logicalHeight<=0||i.near<=0||i.far<=i.near||i.fov<=0||i.fov>=PI)throw new Error('Invalid native camera matrix input');
 const target:[number,number,number]=[...i.target];
 if(!i.specialUp&&i.eye[0]===target[0]&&i.eye[1]===target[1])target[1]=add(i.eye[1],i.eye[2]===target[2]?1:f(.001));
 const eye:[number,number,number]=[f(i.eye[0]),f(i.eye[2]),f(i.eye[1])],at:[number,number,number]=[f(target[0]),f(target[2]),f(target[1])];
 // Native compares the packed render coordinates bitwise. Common finite
 // inputs have identical numeric and bitwise comparison except signed zero.
 const packed=new Float32Array([...eye,...at]),bits=new Uint32Array(packed.buffer);
 if(bits[0]===bits[3]&&bits[1]===bits[4]&&bits[2]===bits[5])eye[1]=add(eye[1],3);
 if(shake){eye[1]=add(eye[1],shake);at[1]=add(at[1],shake);}
 const up=cameraUp(i);
 const forward=normalized([sub(at[0],eye[0]),sub(at[1],eye[1]),sub(at[2],eye[2])]),right=normalized(cross(up,forward)),vertical=cross(forward,right);
 const look=new Float32Array([right[0],vertical[0],forward[0],0,right[1],vertical[1],forward[1],0,right[2],vertical[2],forward[2],0,-dot(eye,right),-dot(eye,vertical),-dot(eye,forward),1]);
 const c=cos(-i.roll),s=sin(-i.roll),roll=new Float32Array([c,s,0,0,-s,c,0,0,0,0,1,0,0,0,0,1]),renderView=product(look,roll),nativeView=new Float32Array(16);
 nativeView.set(renderView.subarray(0,4),0);nativeView.set(renderView.subarray(8,12),4);nativeView.set(renderView.subarray(4,8),8);nativeView.set(renderView.subarray(12,16),12);
 const half=mul(i.fov,f(.5)),cot=div(cos(half),sin(half)),depth=div(i.far,sub(i.far,i.near));
 const nativeProjection=new Float32Array([mul(div(cot,div(i.logicalWidth,i.logicalHeight)),i.zoom),0,0,0,0,mul(cot,i.zoom),0,0,0,0,depth,1,0,0,-mul(depth,i.near),0]);
 const glDepth=new Float32Array([1,0,0,0,0,1,0,0,0,0,2,0,0,0,-1,1]);
 const webglProjection=product(nativeProjection,glDepth);
 return {nativeView,nativeProjection,webglProjection,nativeViewProjection:product(nativeView,nativeProjection),webglViewProjection:product(nativeView,webglProjection),adjustedTarget:target};
}
