import type {NativeEventSample} from './event-timeline.ts';
import type {NativeBpeRuntime} from './native-bpe-runtime.ts';
import type {NativeCharacterResources} from './native-character-preload.ts';
import {liveNativeEventActor,type NativeEventTask} from './native-event-tasks.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import {sampleNativeEventCurve,sampleNativeEventTransform} from './native-event-animation.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {findNativePscaNamedPart} from './bnc-animation.ts';
const f=Math.fround;

export type NativeEventParticleBindings={
 resources:Pick<NativeCharacterResources<unknown>,'effectId'|'effect'|'effects'>;
 runtime:Pick<NativeBpeRuntime<unknown>,'start'>;
 collision:()=>NativeMapCollision|null;
 pose?:()=>Pick<NativeModelPose,'evaluate'|'bonePoint'>|undefined;
};

/** EVTPTC and POST_PTC pass the same +2560 name field to B7BE0. */
export function nativeEventEffectNameBytes(row:Uint8Array){
 const end=row.indexOf(0,2560);
 if((row.length!==2668&&row.length!==2600)||end<0)throw Error('Invalid native event effect record/name');
 return row.subarray(2560,end);
}

/** 06E200 borrows the first active task in the authored group and caches its part. */
function particleAttachment(task:NativeEventTask,tasks:readonly NativeEventTask[],row:Uint8Array,v:DataView){
 const bound=task.particleAttachment;
 if(bound?.task.active&&liveNativeEventActor(bound.task)?.model===bound.model&&bound.model.allocationGeneration===bound.generation)return bound;
 task.particleAttachment=undefined;
 const target=tasks.find(t=>t.active&&t.group===v.getInt16(2608,true));
 if(!target||(target.type!==23&&target.type!==24))return;
 const model=liveNativeEventActor(target)?.model;
 if(!model)return;
 if(!model.psca)throw Error('Native 06E200 EVTPTC parent PSCa unavailable');
 const name=row.subarray(2632,2664),end=name.indexOf(0);
 const part=Math.max(0,findNativePscaNamedPart(model.psca,end<0?name:name.subarray(0,end)));
 return task.particleAttachment={task:target,model,generation:model.allocationGeneration,part};
}

/** 074C10/06FEE0 publishes either a world curve or a bone-relative transform. */
export function sampleNativeEventParticle(task:NativeEventTask,tasks:readonly NativeEventTask[],sample:NativeEventSample,owner:NativeEventParticleBindings,clock:NativeWorldClock){
 const row=task.records[sample.index],memory=new DataView(task.memory.buffer);
 task.current=row;
 memory.setUint32(40,sample.flags,true);
 if(sample.flags&9)return;
 const elapsed=Math.min(sample.durationTicks,sample.elapsedTicks+8);
 if(!sample.frozen){
  const changed=memory.getInt32(128,true)!==sample.index;
  memory.setUint32(40,(sample.flags&~4)|(changed?4:0),true);
  memory.setInt32(128,sample.index,true);
  memory.setInt32(144,sample.durationTicks,true);
  memory.setInt32(148,elapsed,true);
  if(changed)task.particleAttachment=undefined;
 }
 let handle=task.eventParticle;
 if(sample.setup||handle===null||handle&&!handle.alive())return;
 const v=new DataView(row.buffer,row.byteOffset,row.byteLength);
 if(!handle){
  const id=owner.resources.effectId(nativeEventEffectNameBytes(row));
  if(id===null)return;
  const effect=owner.resources.effects.get(id);
  if(!effect)throw Error('Native 070300 EVTPTC effect is not resident: '+id);
  // 070300 allocates at row+80 before 06FEE0 checks the pause or moves it.
  handle=task.eventParticle=owner.runtime.start(effect,[v.getFloat32(80,true),v.getFloat32(84,true),v.getFloat32(88,true)],0,1)??null;
 }
 if(!handle||sample.frozen)return;
 const mode=row[2596],relative=!!(row[2597]&2);
 let position:[number,number,number]=[0,0,0],heading=0,size=1;
 if(relative)size=v.getFloat32(96,true);
 else{
  const t=sample.durationTicks>0&&elapsed>0?f(elapsed/sample.durationTicks):f(.00002);
  const [x,y,z,yaw,stretch]=sampleNativeEventTransform(row,t);
  position=[x,y,z];
  let tangent=0;
  if(row[752]>1){
   const previous=sampleNativeEventCurve(row,756,3,f(t-f(t*f(.001))));
   // 103310 measures planar movement before 1032A0 computes yaw.
   const dx=f(x-previous[0]),dy=f(y-previous[1]);
   if(f(Math.sqrt(f(f(dx*dx)+f(dy*dy))))>f(.0000001))tangent=f(Math.atan2(dy,dx));
  }
  heading=mode===0?tangent:mode===1?yaw:mode===2?f(tangent+yaw):0;
  size=row[752]?stretch:1;
  if(!(row[2600]&4)){
   const map=owner.collision();
   if(!map)throw Error('Native 06E700 EVTPTC floor collision owner unavailable');
   const floor=map.sampleFloor(x,y,map.noFloor,0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});
   if(floor.height!==map.noFloor)position[2]=floor.height;
  }
 }
 const bound=row[2604]?particleAttachment(task,tasks,row,v):undefined;
 if(bound){
  const pose=owner.pose?.();
  if(!pose)throw Error('Native 06DEE0 EVTPTC parent pose owner unavailable');
  const {model,part}=bound;
  pose.evaluate(model,clock);
  const offset=pose.bonePoint(model,part,[v.getFloat32(2620,true),v.getFloat32(2624,true),v.getFloat32(2628,true)]);
  for(let i=0;i<3;i++)position[i]=f(position[i]+offset[i]);
  if(relative){
   const yaw=v.getFloat32(92,true);
   heading=mode===0?model.heading:mode===1?yaw:mode===2?f(model.heading+yaw):0;
  }
 }
 handle.move(position,heading,size);
}

/** 0716B0 stops emission and releases the task handle. Particles drain normally. */
export function endNativeEventParticle(task:NativeEventTask){
 task.eventParticle?.stop();
 task.eventParticle=undefined;
 task.particleAttachment=undefined;
}
