import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import {sampleNativeEventCurve,sampleNativeEventTransform} from './native-event-animation.ts';
import type {NativeEventTask} from './native-event-tasks.ts';
import type {NativeEventSample} from './event-timeline.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
const f=Math.fround;

export type NativeEventModelBindings={
 preload:(id:number)=>Promise<void>;
 allocate:(id:number)=>NativePoolActor|null;
 owns:(actor:NativePoolActor)=>boolean;
 release:(actor:NativePoolActor)=>void;
 placement:NativeActorPlacement;
 motion:NativeModelMotion;
};

export function eventModelName(record:Uint8Array){
 const field=record.subarray(2560,2592),end=field.indexOf(0);
 if(end<=0)throw Error('Native 0751D0 EVTMDL model name unavailable');
 return new TextDecoder('shift_jis',{fatal:true}).decode(field.subarray(0,end));
}

/** 06E3D0 uses a short backward sample for path-facing, plus the separately
 * authored yaw curve. 1032C0 wraps the source yaw on marked intervals. */
function modelTransform(data:Uint8Array,t:number,heading:number){
 const kind=data[752];
 if(!kind)return {base:[0,0,0,0,1],tangent:0};
 const base=[...sampleNativeEventTransform(data,t)];
 if(kind===1)return {base,tangent:0};
 const previous=sampleNativeEventCurve(data,756,3,f(t-f(t*f(.001))));
 const x=f(base[0]-previous[0]),y=f(base[1]-previous[1]);
 const tangent=f(Math.sqrt(f(f(x*x)+f(y*y))))>f(.0000001)?f(Math.atan2(y,x)):heading;
 if(kind<128){
  const v=new DataView(data.buffer,data.byteOffset,data.length),interval=v.getInt16(886,true);
  if(interval>=0){
   if(interval>=31)throw Error('Native EVTMDL yaw interval outside transform');
   let from=v.getFloat32(92+20*interval,true);
   const distance=Math.abs(f(v.getFloat32(112+20*interval,true)-from)),pi=f(Math.PI),circle=f(Math.PI*2);
   if(distance>pi){
    const weight=f(Math.abs(f(base[3]-from))/distance),start=from;
    for(let i=0;i<16&&(from>pi||from<-pi);i++)from=f(from+(from>pi?-circle:circle));
    base[3]=f(f(from*weight)+start);
   }
  }
 }
 return {base,tangent};
}

/** 074B30/074800 → 06FDD0/070280. The task borrows a live pool slot.
 * A delayed track keeps its model resident until the first active sample. */
export function sampleNativeEventModel(task:NativeEventTask,sample:NativeEventSample,owner:NativeEventModelBindings,clock:{integerDelta:number;floatingDelta:number}){
 const data=task.records[sample.index],source=new DataView(data.buffer,data.byteOffset,data.length),v=new DataView(task.memory.buffer);
 let actor=task.modelActor?.actor;
 if(actor&&(task.modelActor!.generation!==actor.allocationGeneration||!owner.owns(actor)))throw Error('Native EVTMDL actor slot was released during its task');
 const terminal=sample.elapsedTicks>sample.durationTicks,mask=source.getUint32(2604,true);
 task.current=data;
 task.memory[160]=Number(terminal);
 v.setUint32(40,sample.flags,true);
 if(sample.flags&8){
  if(sample.index===0)v.setInt32(164,-2,true);
  return;
 }
 if(sample.flags&1)return;
 const oldIndex=v.getInt32(136,true),oldTicks=v.getInt32(156,true),lastLive=v.getInt32(164,true);
 const changed=sample.index!==oldIndex||(!terminal&&lastLive!==sample.index)||(sample.index===0&&oldTicks>sample.elapsedTicks);
 if(!terminal)v.setInt32(164,sample.index,true);
 if(changed)v.setUint32(40,sample.flags|4,true);
 v.setInt32(136,sample.index,true);
 v.setInt32(152,sample.durationTicks,true);
 v.setInt32(156,Math.min(sample.elapsedTicks+8,sample.durationTicks),true);
 if(sample.setup)return;
 const relative=!!(data[2601]&2);
 if(data[2608])throw Error('Native 06DFA0 EVTMDL bone attachment unavailable');
 const clip=source.getInt16(2596,true);
 if(clip<0)throw Error('Native EVTMDL negative motion ID');
 const initial=task.records[0],first=new DataView(initial.buffer,initial.byteOffset,initial.length);
 const offset=[2624,2628,2632].map(at=>source.getFloat32(at,true));
 const created=!actor;
 if(!actor){
  actor=owner.allocate(v.getInt32(104,true))??undefined;
  if(!actor)return; // BA520 full pool leaves the task eligible to retry next sample.
  task.modelActor={actor,generation:actor.allocationGeneration};
  actor.flags|=0x8000;
  owner.placement.place(actor,[80,84,88].map(at=>first.getFloat32(at,true)) as [number,number,number],2);
 }
 const model=actor.model,channel=model?.channels[0];
 if(!model||!channel)throw Error('Native 074800 EVTMDL primary model/channel unavailable');
 const fraction=sample.durationTicks>0?f(Math.min(sample.elapsedTicks+8,sample.durationTicks)/sample.durationTicks):0;
 const {base,tangent}=relative?{base:[0,0,0,0,source.getFloat32(96,true)],tangent:0}:modelTransform(data,fraction>0?fraction:f(.00002),model.heading);
 const position:[number,number,number]=[base[0],base[1],base[2]];
 if(![...base,tangent,...offset].every(Number.isFinite))throw Error('Native EVTMDL nonfinite transform');
 if(changed||created){
  if(changed)requestNativeActorMotion(actor,clip);
  channel.clip=clip;
  if(changed&&(sample.index<=0||(mask&0x400))){
   model.flags|=0x30;
   channel.flags&=~0x10;
   owner.motion.update(model,clock);
  }
  channel.flags=(channel.flags&~0x30)|(mask&0x10)|(data[2592]&1?0:0x20);
  actor.stageFlags=(actor.stageFlags&~0x4000)|(mask&0x100?0x4000:0);
  model.float(128,f(f(source.getInt16(2618,true)*f(2*Math.PI))/360));
  model.float(132,f(f(source.getInt16(2620,true)*f(2*Math.PI))/360));
  if(!terminal)model.flags=(model.flags&~1)|(mask&2?1:0);
  else if(mask&0x200)model.flags|=1;
 }
 model.parent=null;
 if(!relative&&data[2600]<=2)model.heading=data[2600]===2?f(base[3]+tangent):data[2600]===1?base[3]:tangent;
 model.float(120,base[4]);model.scaleZ=base[4];
 owner.placement.placeEventModel(actor,position,relative?null:!!(mask&4));
 const body=actor.physics;
 for(let i=0;i<3;i++){
  model.position[i]=f(model.position[i]+offset[i]);
  if(body)body.position[i]=f(body.position[i]+offset[i]);
 }
 if(body)body.flags|=0x80;
}

/** 06F6A0 → 06BCD0 hides a terminal model if requested by this record. */
export function endNativeEventModel(task:NativeEventTask){
 const v=new DataView(task.memory.buffer),row=task.current,model=task.modelActor?.actor.model;
 v.setInt32(164,-2,true);
 if(row&&(row[2605]&2)&&model)model.flags|=1;
}

/** 071680 releases only the original BA520 allocation. */
export function releaseNativeEventModel(task:NativeEventTask,owner:NativeEventModelBindings){
 const slot=task.modelActor;
 if(slot&&slot.generation===slot.actor.allocationGeneration&&owner.owns(slot.actor))owner.release(slot.actor);
 task.modelActor=undefined;
}
