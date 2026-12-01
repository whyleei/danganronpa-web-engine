import type {NativeEventSample} from './event-timeline.ts';
import type {NativeBpeRuntime} from './native-bpe-runtime.ts';
import type {NativeCharacterResources} from './native-character-preload.ts';
import type {NativeEventTask} from './native-event-tasks.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
import {sampleNativeEventCurve,sampleNativeEventTransform} from './native-event-animation.ts';

export type NativeEventParticleBindings={
 resources:Pick<NativeCharacterResources<unknown>,'effectId'|'effect'|'effects'>;
 runtime:Pick<NativeBpeRuntime<unknown>,'start'>;
 collision:()=>NativeMapCollision|null;
};

export function nativeEventParticleName(row:Uint8Array){
 const field=row.subarray(2560,2592),end=field.indexOf(0);
 if(row.length!==2668||end<0)throw Error('Invalid native EVTPTC record/name');
 return new TextDecoder('shift_jis',{fatal:true}).decode(field.subarray(0,end));
}

/** 074C10/06FEE0; 06E700 uses the authored curve with optional floor projection. */
export function sampleNativeEventParticle(task:NativeEventTask,sample:NativeEventSample,owner:NativeEventParticleBindings){
 const row=task.records[sample.index],memory=new DataView(task.memory.buffer);
 task.current=row;
 memory.setUint32(40,sample.flags,true);
 if(sample.flags&9)return;
 const elapsed=Math.min(sample.durationTicks,sample.elapsedTicks+8);
 if(!sample.frozen){
  memory.setUint32(40,(sample.flags&~4)|(memory.getInt32(128,true)!==sample.index?4:0),true);
  memory.setInt32(128,sample.index,true);
  memory.setInt32(144,sample.durationTicks,true);
  memory.setInt32(148,elapsed,true);
 }
 const handle=task.eventParticle;
 if(sample.setup||handle===null||handle&&!handle.alive())return;
 let effect;
 if(!handle){
  const name=nativeEventParticleName(row),id=name?owner.resources.effectId(name):null;
  if(id===null)return;
  effect=owner.resources.effects.get(id);
  if(!effect)throw Error('Native 070300 EVTPTC effect is not resident: '+id);
  if(sample.frozen){
   const v=new DataView(row.buffer,row.byteOffset,row.byteLength);
   task.eventParticle=owner.runtime.start(effect,[v.getFloat32(80,true),v.getFloat32(84,true),v.getFloat32(88,true)],0,1)??null;
   return;
  }
 }
 if(sample.frozen)return;
 if(row[2604]||row[2597]&2)throw Error('Native 06E200 EVTPTC bone attachment is unavailable');
 const f=Math.fround,t=sample.durationTicks>0&&elapsed>0?f(elapsed/sample.durationTicks):f(.00002);
 const [x,y,z,yaw,stretch]=sampleNativeEventTransform(row,t),position:[number,number,number]=[x,y,z];
 let tangent=0;
 if(row[752]>1){
  const previous=sampleNativeEventCurve(row,756,3,f(t-f(t*f(.001))));
  const dx=f(x-previous[0]),dy=f(y-previous[1]);
  if(f(Math.sqrt(f(f(dx*dx)+f(dy*dy))))>f(.0000001))tangent=f(Math.atan2(dy,dx));
 }
 const mode=row[2596],heading=mode===0?tangent:mode===1?yaw:mode===2?f(tangent+yaw):0;
 const size=row[752]?stretch:1;
 if(!(row[2600]&4)){
  const map=owner.collision();
  if(!map)throw Error('Native 06E700 EVTPTC floor collision owner unavailable');
  const floor=map.sampleFloor(x,y,map.noFloor,0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});
  if(floor.height!==map.noFloor)position[2]=floor.height;
 }
 if(handle)handle.move(position,heading,size);
 else task.eventParticle=owner.runtime.start(effect!,position,heading,size)??null;
}

/** 0716B0 stops emission and releases the task handle. Particles drain normally. */
export function endNativeEventParticle(task:NativeEventTask){
 task.eventParticle?.stop();
 task.eventParticle=undefined;
}
