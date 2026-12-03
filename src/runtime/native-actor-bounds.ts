/** BC380: shared collision volumes consumed by hit/use/contact systems. */
import type {NativeWorldActor,NativeWorldModel,WorldPoint} from './native-world-state.ts';
import type {NativeFloorBody} from './native-body-floor.ts';
import type {NativePoolActor} from './native-actor-pool.ts';
export type NativeHitShape={boneA:number;boneB:number;localA:WorldPoint;localB:WorldPoint;radius:number};
export type NativeActorVolumes={count:number;ends:Float32Array;radii:Float32Array};
export type NativeActorBoundsBindings={
 shapes:(actor:NativeWorldActor)=>readonly NativeHitShape[];
 volumes:(actor:NativeWorldActor)=>NativeActorVolumes;
 /** Actual1082E0 pose owner, mandatory only when a bone endpoint needs it. */
 evaluatePose:(model:NativeWorldModel)=>void;
 /** 108180 world-space bone translation, written into the supplied buffer. */
 bonePosition:(model:NativeWorldModel,bone:number,out:Float32Array,offset:number)=>void;
};
export function refreshNativeActorBounds(actor:NativeWorldActor,bindings:NativeActorBoundsBindings){
 if(!actor.physics)return;const body=actor.physics as NativeFloorBody,shapes=bindings.shapes(actor),out=bindings.volumes(actor);
 const count=shapes.length||1;if(count>255||out.ends.length<count*6||out.radii.length<count)throw new Error('Native actor collision volume capacity exceeded');out.count=count;
 if(shapes.length){
  for(let i=0;i<shapes.length;i++){const shape=shapes[i];out.radii[i]=shape.radius;
   for(let endpoint=0;endpoint<2;endpoint++){const bone=endpoint?shape.boneB:shape.boneA,offset=i*6+endpoint*3;
    if(bone===-1){const local=endpoint?shape.localB:shape.localA;for(let k=0;k<3;k++)out.ends[offset+k]=Math.fround(Math.fround(local[k])+Math.fround(body.position[k]));}
    else{if(!actor.model)throw new Error('Native collision bone has no model');if(!(actor.model.flags&0x1000))bindings.evaluatePose(actor.model);bindings.bonePosition(actor.model,bone,out.ends,offset);}
   }
  }
 }else{
  if(!actor.model)throw new Error('Native default collision capsule has no model');if(!Number.isFinite(body.height)||!Number.isFinite(body.below))throw new Error('Native collision body dimensions missing');
  const p=actor.model.position;out.radii[0]=Math.max(body.halfX,body.halfY);out.ends[0]=p[0];out.ends[1]=p[1];out.ends[2]=Math.fround(p[2]+body.below);out.ends[3]=p[0];out.ends[4]=p[1];out.ends[5]=Math.fround(p[2]+body.height);
 }
 return out;
}

const f=Math.fround;
const difference=(a:WorldPoint,b:WorldPoint):WorldPoint=>[f(a[0]-b[0]),f(a[1]-b[1]),f(a[2]-b[2])];
const dot=(a:WorldPoint,b:WorldPoint)=>f(f(f(a[0]*b[0])+f(a[1]*b[1]))+f(a[2]*b[2]));
const position=(a:WorldPoint,d:WorldPoint,t:number):WorldPoint=>[f(a[0]+f(d[0]*t)),f(a[1]+f(d[1]*t)),f(a[2]+f(d[2]*t))];
const clamp=(t:number)=>Math.max(0,Math.min(1,t));

/** 1033E0 independently clamps the two line parameters. Its parallel
 * branch tries the first endpoint of each line before picking end caps. */
function closestNativeSegments(a:WorldPoint,b:WorldPoint,c:WorldPoint,d:WorldPoint){
 const u=difference(b,a),v=difference(d,c),w=difference(a,c),uu=dot(u,u),vv=dot(v,v),uv=dot(u,v),uw=dot(u,w),vw=dot(v,w);
 const determinant=f(f(uu*vv)-f(uv*uv));
 if(!uu)return [a,position(c,v,vv?clamp(f(vw/vv)):0)] as const;
 if(!vv)return [position(a,u,clamp(f(-uw/uu))),c] as const;
 if(!determinant){
  const t=f(vw/vv),s=f(-uw/uu);
  if(t>=0&&t<=1)return [a,position(c,v,t)] as const;
  if(s>=0&&s<=1)return [position(a,u,s),c] as const;
  return t<=0?[b,c] as const:[a,d] as const;
 }
 const inverse=f(1/determinant);
 return [position(a,u,clamp(f(f(f(vw*uv)-f(uw*vv))*inverse))),position(c,v,clamp(f(f(f(vw*uu)-f(uw*uv))*inverse)))] as const;
}

/** 0035C0 against BC380's committed, world-space capsules in pool order. */
export function* nativeCapsuleContacts(pool:Iterable<NativePoolActor>,source:NativePoolActor|null,a:WorldPoint,b:WorldPoint,radius:number,required:number,alternate:number,excluded:number){
 const centerX=f(f(a[0]+b[0])*.5),centerY=f(f(a[1]+b[1])*.5);
 const halfX=f(Math.max(Math.abs(a[0]-centerX),Math.abs(b[0]-centerX))+radius);
 const halfY=f(Math.max(Math.abs(a[1]-centerY),Math.abs(b[1]-centerY))+radius);
 let matches=0;
 for(const actor of pool){
  if(!actor.serial||actor===source||(actor.flags&excluded)||(!(actor.flags&required)&&!(actor.flags8&alternate)))continue;
  const body=actor.physics,point=body?.position??actor.model?.position;
  if(!point)continue;
  if((!body||body.halfX<=4&&body.halfY<=4)&&(Math.abs(f(centerX-point[0]))-4>halfX||Math.abs(f(centerY-point[1]))-4>halfY))continue;
  for(let i=0;i<actor.bytes[68];i++){
   const at=256+24*i,r=actor.f32(72+4*i);
   const [target,attack]=closestNativeSegments(actor.point(at),actor.point(at+12),a,b);
   const offset=difference(attack,target),length=f(Math.sqrt(dot(offset,offset))),combined=f(r+radius);
   if(combined<length)continue;
   const arm=f(r-f(f(combined-length)*.5));
   const impact=position(target,offset,length?f(arm/length):0);
   yield {actor,impact,region:i};
   if(++matches===64)return;
  }
 }
}
