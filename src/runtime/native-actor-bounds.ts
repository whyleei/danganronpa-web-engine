/** BC380: shared collision volumes consumed by hit/use/contact systems. */
import type {NativeWorldActor,NativeWorldModel,WorldPoint} from './native-world-state.ts';
import type {NativeFloorBody} from './native-body-floor.ts';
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
