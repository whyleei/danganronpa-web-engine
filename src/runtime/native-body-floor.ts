/** F96A0/F74C0/F9210: body footprint and supporting-body query. The solver
 * owns position commits and contact flags; this probe only changes its scratch.
 * Storage is shared logical objects, not native-address/arena emulation. */
import {nativeWrapAngle} from './player-controller.ts';
import {NativeMapCollision,type NativeFloorSample} from './native-map-collision.ts';
import type {NativeWorldPhysics} from './native-world-state.ts';
const f=Math.fround,add=(a:number,b:number)=>f(a+b),sub=(a:number,b:number)=>f(a-b),mul=(a:number,b:number)=>f(a*b),div=(a:number,b:number)=>f(a/b);
export type NativeFloorBody=NativeWorldPhysics & {
 height:number;below:number;ignoreMask:number;supportMask:number;
};
export type NativeBodyFloorState={
 flags:number;halfX:number;halfY:number;skipCorners:number;resultFlags:number;supportMask:number;
 height:number;minimum:number;maximum:number;minimumSample:number;
 polygon:number;part:number;slope:number;mask:number;andMask:number;surface:number;andSurface:number;
 support:NativeFloorBody|null;corners:Float32Array;bounds:Float32Array;query:NativeFloorSample;includeBackfaces:boolean;
};
/** F8990/FB350. Quantized native footprint differs from021170's camera box.
 * ASM F89A4 confirms the wrapped XMM0 return is used in the sector formula. */
export function nativeBodyHalfExtents(body:NativeWorldPhysics):readonly[number,number]{
 const angle=nativeWrapAngle(body.heading),n=225-Math.trunc(div(mul(angle,-360),f(2*Math.PI))),sector=(90*(Math.trunc(n/90)+1))%360;
 return sector===0||sector===180?[body.halfX,body.halfY]:[body.halfY,body.halfX];
}
/** Allocate once per physics owner. Actual flags and dimensions are supplied,
 * not selected from a guessed player capsule. Floor metadata is query scratch. */
export function createNativeBodyFloorState(body:NativeFloorBody,padding:number):NativeBodyFloorState{
 const [x,y]=nativeBodyHalfExtents(body),extra=body.flags&0x800?f(padding):0;
 return {flags:body.flags,halfX:add(x,extra),halfY:add(y,extra),skipCorners:0,resultFlags:body.contactFlags&0x8000,supportMask:body.supportMask,
  height:body.groundHeight,minimum:body.groundHeight,maximum:body.groundHeight,minimumSample:body.groundHeight,polygon:-1,part:0,slope:0,mask:0,andMask:0,surface:0,andSurface:0,support:null,corners:new Float32Array(4),bounds:new Float32Array(4),includeBackfaces:false,query:{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0}};
}
export class NativeBodyFloorProbe {
 readonly map:NativeMapCollision;
 /** Actual global802B44. Boot104C00 writes0; the owner may change it. */
 edgeSpacing:number;
 constructor(map:NativeMapCollision,edgeSpacing:number){if(!Number.isFinite(edgeSpacing)||edgeSpacing<0)throw new Error('Explicit native edge sampling spacing required');this.map=map;this.edgeSpacing=f(edgeSpacing);}
 private aggregate(body:NativeFloorBody,x:number,y:number,top:number,out:NativeBodyFloorState,coerceSupport=true){
  const q=this.map.sampleFloor(x,y,top,body.ignoreMask,out.includeBackfaces,out.query);let height=q.height;
  if(coerceSupport&&height<this.map.noFloor&&out.supportMask&&!(out.supportMask&q.surface))height=sub(this.map.noFloor,f(.001));
  out.andMask=(out.andMask&q.mask)>>>0;out.andSurface=(out.andSurface&q.surface)>>>0;
  if(height>out.maximum){out.maximum=height;if(q.polygon>=0){out.polygon=q.polygon;out.part=q.part;}out.slope=q.slope;out.mask=q.mask;out.surface=q.surface;}
  else if(height===out.maximum){out.mask=(out.mask|q.mask)>>>0;out.surface=(out.surface|q.surface)>>>0;}
  if(out.minimumSample>height)out.minimumSample=height;return height;
 }
 /** F9210, retaining native list order, strict overlaps and pointer identity.
  * Equal top heights keep the first body. Cross8000 and shared6000 suppress
  * support independently; no renderer proximity heuristic is involved. */
 supportingBody(body:NativeFloorBody,bodies:readonly NativeFloorBody[],x:number,y:number,out:NativeBodyFloorState,foot=add(body.position[2],body.below)){
  const [hx,hy]=nativeBodyHalfExtents(body),left=sub(x,hx),right=add(x,hx),bottom=sub(y,hy),top=add(y,hy);
  let best=-1000;out.support=null;
  for(const other of bodies){if(other===body)continue;const [ox,oy]=nativeBodyHalfExtents(other),p=other.position;
   if(right<=sub(p[0],ox)||add(p[0],ox)<=left||top<=sub(p[1],oy)||add(p[1],oy)<=bottom)continue;
   if(out.flags&other.flags&0x6000||out.flags&other.contactFlags&0x8000||body.contactFlags&other.flags&0x8000)continue;
   const height=sub(add(p[2],other.height),other.below);
   if(foot<height||height<=best){if(foot<=p[2]||height<=best)continue;best=foot;}else best=height;
   out.support=other;
  }return best;
 }
 /** x/y are native hidden XMM1/XMM2 arguments, including pending movement
  * at FA1C8..FA1E0. Do not silently use the old body position instead. */
 sample(body:NativeFloorBody,bodies:readonly NativeFloorBody[],x:number,y:number,out:NativeBodyFloorState):boolean{
  x=f(x);y=f(y);const z=body.position[2],top=add(z,body.height);out.support=null;
  if(out.flags&2){const q=this.map.sampleFloor(x,y,top,body.ignoreMask,out.includeBackfaces,out.query);out.maximum=q.height;out.minimumSample=q.height;out.polygon=q.polygon;out.part=q.part;out.slope=q.slope;out.mask=q.mask;out.andMask=q.mask;out.surface=q.surface;out.andSurface=q.surface;}
  else{
   out.part=0;out.slope=0;out.mask=0;out.surface=0;out.height=body.groundHeight;out.minimum=body.groundHeight;out.polygon=-1;
   if(out.skipCorners===15)return true;
   // Native literal initial extrema are -100 and500, not +/-infinity.
   out.minimumSample=500;out.maximum=-100;out.andSurface=0xffffffff;out.andMask=0xffffffff;
   const left=sub(x,out.halfX),right=add(x,out.halfX),bottom=sub(y,out.halfY),upper=add(y,out.halfY);
   out.bounds[0]=left;out.bounds[1]=right;out.bounds[2]=bottom;out.bounds[3]=upper;
   for(let i=0;i<4;i++)if(!(out.skipCorners&(1<<i)))out.corners[i]=this.aggregate(body,((i+1)>>1)&1?right:left,i>>1?upper:bottom,top,out);
   const spacing=this.edgeSpacing;
   if(spacing>0){
    const width=sub(right,left);if(width>spacing){let n=2;while(div(width,n)>spacing){if(++n>1000000)throw new Error('Native floor perimeter exceeds bounded query');}for(let i=1;i<n;i++){const at=add(div(mul(i,width),n),left);this.aggregate(body,at,bottom,top,out);this.aggregate(body,at,upper,top,out);}}
    const height=sub(upper,bottom);if(height>spacing){let n=2;while(div(height,n)>spacing){if(++n>1000000)throw new Error('Native floor perimeter exceeds bounded query');}for(let i=1;i<n;i++){const at=add(div(mul(i,height),n),bottom);this.aggregate(body,left,at,top,out);this.aggregate(body,right,at,top,out);}}
   }
  }
  if(!(out.flags&0x10)&&bodies.length){const height=this.supportingBody(body,bodies,x,y,out);if(height<=out.maximum)out.support=null;else out.maximum=height;}
  out.height=out.maximum;out.minimum=out.minimumSample;
  for(let i=0;i<4;i++)if(out.skipCorners&(1<<i))out.corners[i]=out.maximum;
  if(out.supportMask&&out.maximum<this.map.noFloor&&!(out.supportMask&out.andSurface)){out.resultFlags|=0x100;return false;}
  return out.maximum<=sub(z,body.below);
 }
 /** FB700 placement/rebind query (a6=0 projection). Unlike F96A0 it seeds
  * extrema from the FIRST query, uses F6DE0 without support coercion, and
  * rejects excessive height span. Its scratch metadata is returned explicitly
  * instead of native process-global803DC0/4/8 publication. */
 placement(body:NativeFloorBody & {maxDrop:number},bodies:readonly NativeFloorBody[],x:number,y:number,out:NativeBodyFloorState){
  const top=add(body.position[2],body.height),left=sub(x,out.halfX),right=add(x,out.halfX),bottom=sub(y,out.halfY),upper=add(y,out.halfY),point=!!(out.flags&2);
  const q=this.map.sampleFloor(point?x:left,point?y:bottom,top,body.ignoreMask,out.includeBackfaces,out.query);out.maximum=q.height;out.minimumSample=q.height;out.polygon=q.polygon;out.part=q.part;out.slope=q.slope;out.mask=q.mask;out.andMask=q.mask;out.surface=q.surface;out.andSurface=q.surface;out.corners[0]=q.height;out.support=null;
  if(!point){
   for(let i=1;i<4;i++)out.corners[i]=this.aggregate(body,((i+1)>>1)&1?right:left,i>>1?upper:bottom,top,out,false);
   const spacing=this.edgeSpacing;if(spacing>0){
    const width=sub(right,left);if(width>spacing){let n=2;while(div(width,n)>spacing){if(++n>1000000)throw new Error('Native placement perimeter exceeds bounded query');}for(let i=1;i<n;i++){const at=add(div(mul(i,width),n),left);this.aggregate(body,at,bottom,top,out,false);this.aggregate(body,at,upper,top,out,false);}}
    const height=sub(upper,bottom);if(height>spacing){let n=2;while(div(height,n)>spacing){if(++n>1000000)throw new Error('Native placement perimeter exceeds bounded query');}for(let i=1;i<n;i++){const at=add(div(mul(i,height),n),bottom);this.aggregate(body,left,at,top,out,false);this.aggregate(body,right,at,top,out,false);}}
   }
  }
  if(!(out.flags&0x10)&&bodies.length){const height=this.supportingBody(body,bodies,x,y,out,body.position[2]);if(height>out.maximum)out.maximum=height;}
  if(sub(out.maximum,out.minimumSample)>body.maxDrop||out.supportMask&&!(out.supportMask&out.andSurface))out.maximum=this.map.noFloor;
  out.height=out.maximum;out.minimum=out.minimumSample;return out;
 }
}
