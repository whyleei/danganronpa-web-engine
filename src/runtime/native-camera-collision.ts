import type {NativeCameraFrame,NativeCameraCollision} from './native-camera.ts';
import {NativeMapCollision,type NativeFloorSample,type CollisionPoint} from './native-map-collision.ts';
import type {NativeWorldActor,NativeCameraCandidates} from './native-world-state.ts';
const f=Math.fround,add=(a:number,b:number)=>f(a+b),sub=(a:number,b:number)=>f(a-b),mul=(a:number,b:number)=>f(a*b),div=(a:number,b:number)=>f(a/b),sin=(a:number)=>f(Math.sin(a)),cos=(a:number)=>f(Math.cos(a)),PI=f(Math.PI);
const xyLength=(a:CollisionPoint,b:CollisionPoint)=>{const x=sub(b[0],a[0]),y=sub(b[1],a[1]);return f(Math.sqrt(add(mul(y,y),mul(x,x))));};
/** 0574D0, generated from the actual owner heading, not a static world axis. */
export function nativeCameraDirections(heading:number){if(!Number.isFinite(heading))throw new Error('Native camera direction heading missing');return Array.from({length:8},(_,i)=>{const a=add(div(mul(45*i,f(2*Math.PI)),360),f(heading));return [cos(a),sin(a)] as const;});}
/** 021170. Deliberately uses the native exact0/±pi branch and strict bounds,
 * rather than treating all headings as an arbitrary rotated browser box. */
export function nativeCameraActorContains(actor:NativeWorldActor,point:CollisionPoint,padding:number,checkHeight:boolean){
 const p=actor.physics;if(!p||p.flags&0x90)return false;const m=actor.model;if(!m)throw new Error('Native camera candidate has no model');
 const axial=p.heading===0||p.heading===PI||p.heading===-PI,hx=add(axial?p.halfY:p.halfX,padding),hy=add(axial?p.halfX:p.halfY,padding),v=m.position;
 return point[0]>sub(v[0],hx)&&add(v[0],hx)>point[0]&&point[1]>sub(v[1],hy)&&add(v[1],hy)>point[1]&&(!checkHeight||point[2]>v[2]&&add(mul(m.height,m.scaleZ),v[2])>point[2]);
}
function firstActor(c:NativeCameraCandidates,point:CollisionPoint,padding:number,height:boolean){for(let i=0;i<c.slots.length;i++){const actor=c.slots[i];if(!actor)return null;if(nativeCameraActorContains(actor,point,padding,height))return actor;}throw new Error('Native camera candidate list has no terminator');}
/** 020F60 searches the WORLD list, excluding the supplied actor. Its Z box
 * is centered (half scaled height), unlike021170's base-to-top interval.
 * The fourth mask is native "flags8==0 OR(flags8&mask)!=0", not a generic
 * exclusion-mask test despite some decompiler callers' parameter naming. */
export function findNativeCameraWorldActor(actors:Iterable<NativeWorldActor>,ignored:NativeWorldActor,point:CollisionPoint,required:number,flags8Mask:number,padding:number,checkHeight:boolean):NativeWorldActor|null{
 for(const actor of actors){if(actor===ignored)continue;const p=actor.physics;if(!p||p.flags&0x90)continue;
  if(!ignored.physics)throw new Error('Native020F60 ignored actor physics missing');
  if(ignored.physics.flags&p.flags&0x6000||!(required&actor.flags)||actor.flags8&&!(actor.flags8&flags8Mask))continue;
  if(!nativeCameraActorContains(actor,point,padding,false))continue;
  const m=actor.model!;if(!checkHeight)return actor;const half=mul(mul(m.height,m.scaleZ),f(.5));if(point[2]>sub(m.position[2],half)&&add(m.position[2],half)>point[2])return actor;
 }return null;
}
export type NativeCameraCollisionQueries={
 /** 020F60, only required for0212C0's special empty-list/slot1 branch. */
 pointCollision?:(actor:NativeWorldActor,point:CollisionPoint,required:number,excluded:number,padding:number,checkHeight:boolean)=>boolean;
 /** Same ordered actor view used by NativeWorldLoop. Supplies020F60 directly
  * when the browser backend does not override pointCollision. */
 actorsInWorldOrder?:()=>Iterable<NativeWorldActor>;
};
export type NativeSegmentLimits={height:number;step:number;ignoreMask:number;start:number;below:number;above:number};
/** 0212C0 follows the change in floor height after the initial sample. */
export function nativeFloorSegmentDistance(from:CollisionPoint,to:CollisionPoint,input:NativeSegmentLimits,noFloor:number,
 floor:(x:number,y:number,z:number,ignoreMask:number)=>number,actorBlocks:(x:number,y:number,z:number)=>boolean){
 const length=xyLength(from,to),step=Math.max(f(.01),f(input.step));if(length<=input.start)return length;
 const heading=f(Math.atan2(sub(to[1],from[1]),sub(to[0],from[0]))),cx=cos(heading),sy=sin(heading),base=floor(from[0],from[1],from[2],0);
 let delta=div(sub(to[2],from[2]),div(length,step)),height=f(input.height),distance=f(input.start);
 for(let n=0;n<1000000;n++){
  const x=add(mul(cx,distance),from[0]),y=add(mul(sy,distance),from[1]),h=floor(x,y,noFloor,input.ignoreMask);
  if(h===noFloor||sub(height,add(input.below,f(.001)))>h||h>add(add(input.above,f(.001)),height))return distance;
  height=add(delta,input.height);
  if(actorBlocks(x,y,height))return distance;
  const next=add(distance,step);if(next===distance)throw new Error('Native floor segment cannot advance');distance=next;
  delta=sub(floor(x,y,height,0),base);if(distance>=length)return length;
 }
 throw new Error('Native floor segment exceeds bounded query');
}
/** Actual native collision passes backed by the same PSM9 world as physics.
 * No RAF clock and no guessed distance, floor or actor activation fallback. */
export class NativeCameraWorldCollision implements NativeCameraCollision {
 readonly map:NativeMapCollision;readonly candidates:NativeCameraCandidates;readonly queries:NativeCameraCollisionQueries;
 directions:readonly (readonly [number,number])[];
 private sample:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 private eye:[number,number,number]=[0,0,0];private target:[number,number,number]=[0,0,0];private point:[number,number,number]=[0,0,0];private shifted:[number,number,number]=[0,0,0];
 constructor(map:NativeMapCollision,candidates:NativeCameraCandidates,directions:readonly (readonly [number,number])[],queries:NativeCameraCollisionQueries={}){this.map=map;this.candidates=candidates;this.directions=directions;this.queries=queries;}
 private floor(x:number,y:number,ignore=0,z=this.map.noFloor){return this.map.sampleFloor(x,y,z,ignore,false,this.sample).height;}
 /** 021E50 ->021DC0: five radial searches around the target. ASM223B1
  * returns the sin/cos FACTOR, rather than an inferred movement distance. */
 first=(pose:NativeCameraFrame)=>{
  if(pose.length!==10||this.directions.length!==8)throw new Error('Native camera collision state incomplete');
  const target=this.target;target[0]=pose[3];target[1]=pose[4];target[2]=pose[5];const height=this.floor(target[0],target[1]);
  const onFloor=height!==this.map.noFloor&&sub(target[2],1000)<=height&&height<=add(target[2],f(.15))&&!firstActor(this.candidates,target,0,true);
  let low=0,high=f(.55),radius=mul(sub(high,low),f(.5)),directionX=f(1),directionY=f(1),sign=0;
  for(let pass=0;pass<5;pass++){
   let blocked=false;
   for(const direction of this.directions){const x=add(mul(direction[0],radius),target[0]),y=add(mul(direction[1],radius),target[1]),h=this.floor(x,y,0x08400000);
    const point=this.point;point[0]=x;point[1]=y;point[2]=target[2];const valid=h!==this.map.noFloor&&sub(target[2],f(2.55))<=h&&h<=add(target[2],f(.85))&&!firstActor(this.candidates,point,0,true);
    if(onFloor?!valid:valid){blocked=true;directionX=direction[0];directionY=direction[1];sign=onFloor?1:-1;break;}
   }
   if(blocked&&onFloor){high=radius;radius=sub(radius,mul(sub(radius,low),f(.5)));}
   else{low=radius;radius=add(radius,mul(sub(high,radius),f(.5)));}
  }
  const angle=div(mul(mul(radius,PI),f(.5)),f(.54140627)),factor=onFloor?cos(angle):sin(angle);
  pose[3]=sub(pose[3],mul(mul(mul(directionX,factor),sign),f(.55)));pose[4]=sub(pose[4],mul(mul(mul(directionY,factor),sign),f(.55)));return factor;
 };
 segment(from:CollisionPoint,to:CollisionPoint,input:NativeSegmentLimits&{required:number;excluded:number}){
  return nativeFloorSegmentDistance(from,to,input,this.map.noFloor,(x,y,z,mask)=>this.floor(x,y,mask,z),(x,y,z)=>{
   const point=this.point;point[0]=x;point[1]=y;point[2]=z;
   if(this.candidates.slots[0])return !!firstActor(this.candidates,point,f(.4),true);
   const special=this.candidates.slots[1];if(!special)return false;
   if(this.queries.pointCollision)return this.queries.pointCollision(special,point,input.required,input.excluded,f(.4),true);
   if(!this.queries.actorsInWorldOrder)throw new Error('Native camera020F60 world actor view required');
   return !!findNativeCameraWorldActor(this.queries.actorsInWorldOrder(),special,point,input.required,input.excluded,f(.4),true);
  });
 }
 /** 0217E0. Five pairs of offset segments shorten native distance; the
  * hidden XMM0 return is the retained best reduction factor (not distance). */
 second=(pose:NativeCameraFrame)=>{
  const eye=this.eye,target=this.target;for(let i=0;i<3;i++){eye[i]=pose[i];target[i]=pose[i+3];}const length=xyLength(eye,target),dx=sub(target[0],eye[0]),dy=-sub(target[1],eye[1]);
  let low=0,high=f(.2),radius=mul(sub(high,low),f(.5)),sum=radius,limit=length,effect=0;
  for(let pass=0;pass<5;pass++){
   let blocked=false,best=length;const offsetX=mul(dy,radius),offsetY=mul(dx,radius);
   for(let ray=0;ray<2;ray++){const shifted=this.shifted,sign=ray?-1:1;shifted[0]=add(eye[0],mul(sign,offsetX));shifted[1]=add(eye[1],mul(sign,offsetY));shifted[2]=eye[2];const hit=this.segment(target,shifted,{height:target[2],step:f(.05),ignoreMask:0x08400000,required:-1,excluded:-32769,start:f(.1),below:100,above:f(-.125)});if(hit<length){blocked=true;if(best>hit)best=hit;}}
   if(blocked){high=radius;const delta=mul(sub(radius,low),f(.5));radius=sub(radius,delta);sum=add(sum,delta);const factor=sub(1,div(radius,sum)),candidate=mul(sub(length,mul(sin(mul(mul(factor,PI),f(.5))),sub(length,best))),f(.8));if(limit>candidate){limit=candidate;effect=factor;}}
   else{low=radius;const delta=mul(sub(high,radius),f(.5));radius=add(radius,delta);sum=add(sum,delta);}
  }
  limit=Math.max(f(.4),limit);limit=Math.min(limit,pose[9]);pose[9]=Math.max(f(.1),limit);return effect;
 };
}
