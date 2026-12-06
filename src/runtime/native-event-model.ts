import type {NativeActorModel,NativePoolActor} from './native-actor-pool.ts';
import {findNativePscaNamedPart} from './bnc-animation.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import {nativeEventAngleDelta,sampleNativeEventCurve,sampleNativeEventTransform} from './native-event-animation.ts';
import {liveNativeEventActor,type NativeEventTask} from './native-event-tasks.ts';
import type {NativeEventSample} from './event-timeline.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
const f=Math.fround;
const radians=(degrees:number)=>f(f(degrees*f(2*Math.PI))/360);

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

/** 06DFA0 finds the first initialized task of the authored group and asks
 * its virtual+88 for the primary model. The result is a borrowed pool slot. */
export function bindNativeEventModelAttachment(task:NativeEventTask,tasks:readonly NativeEventTask[],model:NativeActorModel,data:Uint8Array){
 const v=new DataView(data.buffer,data.byteOffset,data.length);
 if(!data[2608]){
  model.parent=null;task.parentGeneration=undefined;
 }else{
  const group=v.getInt16(2612,true),target=tasks.find(t=>t.active&&t.group===group);
  if(target){
   const parent=target.type===23||target.type===24?liveNativeEventActor(target)?.model:null;
   if(!parent)return;
   if(parent===model)throw Error('Native EVTMDL self attachment');
   if(!parent.psca)throw Error('Native EVTMDL parent PSCa unavailable');
   const name=data.subarray(2636,2668),end=name.indexOf(0),preferred=Math.abs(model.i16(224));
   const part=findNativePscaNamedPart(parent.psca,end<0?name:name.subarray(0,end),{preferred,lastMatch:true});
   model.parent=parent;task.parentGeneration=parent.allocationGeneration;
   model.word(224,(part<0?0:part)*(data[2608]===1?1:-1));
  }
  model.heading=radians(v.getInt16(2616,true));
 }
 model.float(128,radians(v.getInt16(2618,true)));
 model.float(132,radians(v.getInt16(2620,true)));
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
   const from=v.getFloat32(92+20*interval,true),to=v.getFloat32(112+20*interval,true),distance=Math.abs(f(to-from));
   if(distance>f(Math.PI))base[3]=f(f(nativeEventAngleDelta(from,to)*f(Math.abs(f(base[3]-from))/distance))+from);
  }
 }
 return {base,tangent};
}

/** 06E950 writes the same actor and model records consumed by pose/render. */
export function placeNativeEventActor(actor:NativePoolActor,data:Uint8Array,sample:NativeEventSample,placement:NativeActorPlacement,relative:boolean,headingMode:number,flags:number,offset:readonly number[]){
 const model=actor.model;
 if(!model)throw Error('Native 06E950 actor model unavailable');
 const source=new DataView(data.buffer,data.byteOffset,data.length);
 const fraction=sample.durationTicks>0?f(Math.min(sample.elapsedTicks+8,sample.durationTicks)/sample.durationTicks):0;
 const {base,tangent}=relative?{base:[0,0,0,0,source.getFloat32(96,true)],tangent:0}:modelTransform(data,fraction>0?fraction:f(.00002),model.heading);
 const position:[number,number,number]=[base[0],base[1],base[2]];
 if(![...base,tangent,...offset].every(Number.isFinite))throw Error('Native event actor nonfinite transform');
 if(!relative&&headingMode<=2)model.heading=headingMode===2?f(base[3]+tangent):headingMode===1?base[3]:tangent;
 model.float(120,base[4]);model.scaleZ=base[4];
 placement.placeEventModel(actor,position,relative?null:!!(flags&4));
 const body=actor.physics;
 for(let i=0;i<3;i++){
  model.position[i]=f(model.position[i]+offset[i]);
  if(body)body.position[i]=f(body.position[i]+offset[i]);
 }
 if(body)body.flags|=0x80;
}

/** 074B30/074800 → 06FDD0/070280. The task borrows a live pool slot.
 * A delayed track keeps its model resident until the first active sample. */
export function sampleNativeEventModel(task:NativeEventTask,tasks:readonly NativeEventTask[],sample:NativeEventSample,owner:NativeEventModelBindings,clock:{integerDelta:number;floatingDelta:number}){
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
 let changed=false;
 // 074B89 returns after publishing row/status during a handler pause.
 if(!sample.frozen){
  const oldIndex=v.getInt32(136,true),oldTicks=v.getInt32(156,true),lastLive=v.getInt32(164,true);
  changed=sample.index!==oldIndex||(!terminal&&lastLive!==sample.index)||(sample.index===0&&oldTicks>sample.elapsedTicks);
  if(!terminal)v.setInt32(164,sample.index,true);
  v.setUint32(40,(sample.flags&~4)|(changed?4:0),true);
  v.setInt32(136,sample.index,true);
  v.setInt32(152,sample.durationTicks,true);
  v.setInt32(156,Math.min(sample.elapsedTicks+8,sample.durationTicks),true);
 }
 if(sample.setup)return;
 const relative=!!(data[2601]&2);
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
 const parent=model.parent;
 if(parent&&(!parent.actor?.serial||parent.actor.model!==parent||parent.allocationGeneration!==task.parentGeneration)){
  model.parent=null;task.parentGeneration=undefined;
 }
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
  bindNativeEventModelAttachment(task,tasks,model,data);
  if(!terminal)model.flags=(model.flags&~1)|(mask&2?1:0);
  else if(mask&0x200)model.flags|=1;
 }
 if(data[2608]&&!model.parent&&!(changed||created))bindNativeEventModelAttachment(task,tasks,model,data);
 if(!data[2608]){model.parent=null;task.parentGeneration=undefined;}
 // 06FE53 still permits first allocation and a missing parent to bind.
 // The sampled position and collider are assigned only after thawing.
 if(!sample.frozen)placeNativeEventActor(actor,data,sample,owner.placement,relative,data[2600],mask,offset);
}

/** 06F6A0 → 06BCD0 hides a terminal model if requested by this record. */
export function endNativeEventModel(task:NativeEventTask){
 const v=new DataView(task.memory.buffer),row=task.current,model=liveNativeEventActor(task)?.model;
 v.setInt32(164,-2,true);
 if(row&&(row[2605]&2)&&model)model.flags|=1;
}

/** 071680 releases only the original BA520 allocation. */
export function releaseNativeEventModel(task:NativeEventTask,owner:Pick<NativeEventModelBindings,'owns'|'release'>){
 const slot=task.modelActor;
 if(slot&&slot.generation===slot.actor.allocationGeneration&&owner.owns(slot.actor))owner.release(slot.actor);
 task.modelActor=undefined;
}
