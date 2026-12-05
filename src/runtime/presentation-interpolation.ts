import {identityMatrix,multiplyAffine,nativeModelMatrixInto} from './model-transform.ts';
import type {NativeCameraMatrixInput} from './native-camera.ts';

type Vec3=readonly [number,number,number];
export type DisplayTransform={position:Vec3;rotation:Vec3};
const lerp=(a:number,b:number,t:number)=>a+(b-a)*t;
const angle=(a:number,b:number,t:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*t;
const position=(a:Vec3,b:Vec3,t:number):[number,number,number]=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];

export function interpolateDisplayCamera(a:NativeCameraMatrixInput,b:NativeCameraMatrixInput,t:number):NativeCameraMatrixInput{
 if(a.specialUp!==b.specialUp||t===1)return b;
 return {...b,eye:position(a.eye,b.eye,t),target:position(a.target,b.target,t),yaw:angle(a.yaw,b.yaw,t),
  pitch:angle(a.pitch,b.pitch,t),roll:angle(a.roll,b.roll,t),zoom:lerp(a.zoom,b.zoom,t),fov:lerp(a.fov,b.fov,t),
  shakeZ:lerp(a.shakeZ??0,b.shakeZ??0,t),backgroundShakeZ:lerp(a.backgroundShakeZ??0,b.backgroundShakeZ??0,t)};
}

/** The joint palette already contains world coordinates. Transform the resulting
 * vertices from the current rigid root frame into the display root frame. */
export function createDisplayTransformWriter(){
 const identity=identityMatrix(),inverse=identityMatrix(),target=identityMatrix(),rotation=identityMatrix();
 return (out:Float32Array,previous:DisplayTransform,current:DisplayTransform,t:number)=>{
  if(t===1||previous===current){out.set(identity);return;}
  const a=previous.rotation,b=current.rotation;
  nativeModelMatrixInto(rotation,1,1,...b,0,0,0);
  for(let i=0;i<3;i++)for(let j=0;j<3;j++)inverse[4*i+j]=rotation[4*j+i];
  nativeModelMatrixInto(target,1,1,angle(a[0],b[0],t),angle(a[1],b[1],t),angle(a[2],b[2],t),0,0,0);
  multiplyAffine(inverse,target,out);
  const p=current.position,q=position(previous.position,p,t);
  for(let i=0;i<3;i++)out[12+i]=q[i]-p[0]*out[i]-p[1]*out[4+i]-p[2]*out[8+i];
 };
}
