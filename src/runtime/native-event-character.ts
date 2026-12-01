import type {NativeActorModel,NativePoolActor} from './native-actor-pool.ts';
import {findNativePscaNamedPart} from './bnc-animation.ts';
import {applyNativeEventMotionChannel,nativeEventAngleDelta} from './native-event-animation.ts';
import type {NativeEventSample} from './event-timeline.ts';
import type {NativeEventTask} from './native-event-tasks.ts';
import type {NativeSceneTables} from './scene-data.ts';
import {placeNativeEventActor,type NativeEventModelBindings} from './native-event-model.ts';
import {nativeMotionClipDurationFrames} from './native-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';

export type NativeEventCharacterBindings=Omit<NativeEventModelBindings,'preload'|'allocate'>&{
 preloadCharacter:(id:number)=>Promise<void>;
 preloadMotionSet:(id:number)=>Promise<void>;
 createCharacter:(id:number)=>NativePoolActor|null;
 bindMotionSet:(actor:NativePoolActor,id:number)=>void;
 pose?:()=>NativeModelPose|undefined;
};

export function eventCharacterName(row:Uint8Array,offset=2560){
 const bytes=row.subarray(offset,offset+32),end=bytes.indexOf(0);
 if(end<0)throw Error('Native DSOCHR unterminated name');
 return new TextDecoder('shift_jis',{fatal:true}).decode(bytes.subarray(0,end));
}

const characterModels=(actor:NativePoolActor)=>[actor.model,...actor.attachments.map(part=>part?.model??null)];
const f=Math.fround;
function checkMotionSoundMarkers(actor:NativePoolActor,flags:number,worldFlags:number){
 if((worldFlags&0x8000)||(flags&0x1000))return;
 for(const part of [actor,actor.attachments[2]]){
  const channel=part?.model?.channels[0];
  if(channel&&(channel.flags&0x14)===4&&(channel.commands&0x7900))
   throw Error('Native 002080 event motion sound marker unavailable');
 }
}

function requirePose(owner:NativeEventCharacterBindings){
 const pose=owner.pose?.();
 if(!pose)throw Error('Native DSOCHR joint override pose owner unavailable');
 return pose;
}

/** 074420 cancels the timed joint and, for a held channel, refreshes
 * the same key and pose before restoring its playback flags. */
function clearOverride(task:NativeEventTask,owner:NativeEventCharacterBindings,clock:{integerDelta:number;floatingDelta:number}){
 const override=task.boneOverride,model=task.modelActor?.actor.model;
 if(override&&model){
  const pose=requirePose(owner);
  pose.clearJointTimer(model,override.part);
  const channel=model.channels[0],flags=channel?.flags??0;
  if(channel&&((flags&0x21)===0x21||(flags&0x10))){
   channel.previousClip=channel.clip;
   channel.remainingTicks=1;
   channel.flags&=0xffe4;
   channel.keyIndex--;
   try{
    owner.motion.update(model,clock);
    model.flags&=~0x1000;
    pose.evaluate(model,{...clock,normalizedDelta:clock.floatingDelta/32});
   }finally{channel.flags=flags;}
  }
 }
 task.boneOverride=undefined;
}

/** 0744E0 binds the authored joint; 070BE0 advances its current angles. */
function updateOverride(task:NativeEventTask,model:NativeActorModel,owner:NativeEventCharacterBindings,index:number,elapsedTicks:number){
 const override=task.boneOverride;
 if(!override)return;
 const v=new DataView(override.record.buffer,override.record.byteOffset,override.record.length);
 const duration=v.getInt32(2668,true);
 const ratio=index===override.index&&duration?f(Math.trunc(elapsedTicks/32)/duration):1;
 if(ratio>1)return;
 for(const [axis,offset] of [2650,2652,2648].entries()){
  const to=f(f(v.getInt16(offset,true)*f(Math.PI*2))/360),from=override.rotation[axis];
  override.rotation[axis]=f(from+f(nativeEventAngleDelta(from,to)*ratio));
 }
 requirePose(owner).setJointRotation(model,override.part,override.rotation,1);
}

/** 0749D0/06FB90. Construction happens on the first live sample using
 * the shared 022920 path with the resources already resident. */
export function sampleNativeEventCharacter(task:NativeEventTask,sample:NativeEventSample,owner:NativeEventCharacterBindings,tables:NativeSceneTables,clock:{integerDelta:number;floatingDelta:number},worldFlags:number){
 const row=task.records[sample.index],r=new DataView(row.buffer,row.byteOffset,row.length),v=new DataView(task.memory.buffer),flags=r.getUint32(2644,true);
 let actor=task.modelActor?.actor;
 if(actor&&(task.modelActor!.generation!==actor.allocationGeneration||!owner.owns(actor)))throw Error('Native DSOCHR actor released during track');
 task.current=row;
 v.setUint32(40,sample.flags,true);
 if(sample.flags&8){
  if(sample.index===0)v.setInt32(212,-2,true);
  if(actor)checkMotionSoundMarkers(actor,flags,worldFlags);
  return;
 }
 if(sample.flags&1)return;
 const changed=v.getInt32(136,true)!==sample.index||v.getInt32(212,true)!==sample.index||
   (sample.index===0&&v.getInt32(140,true)>sample.durationTicks);
 v.setInt32(136,sample.index,true);
 v.setInt32(140,sample.durationTicks,true);
 v.setInt32(144,Math.min(sample.durationTicks,sample.elapsedTicks+8),true);
 v.setInt32(212,sample.index,true);
 if(changed)v.setUint32(40,sample.flags|4,true);
 if(sample.setup)return;
 const born=!actor;
 if(!actor){
  const id=v.getInt32(120,true);
  if(id<=0)return; // 0701E0 has no actor for an unassigned character track.
  actor=owner.createCharacter(id)??undefined;
  if(!actor)return;
  task.modelActor={actor,generation:actor.allocationGeneration};
  actor.flags|=0x8000;
 }
 if(born||changed){
  if(row[2672]&&actor.model?.psca){
   const bytes=row.subarray(2672,2704),end=bytes.indexOf(0);
   const part=findNativePscaNamedPart(actor.model.psca,end<0?bytes:bytes.subarray(0,end),{end:actor.model.psca[4]-1});
   if(part>0){
    if(task.boneOverride&&task.boneOverride.part!==part)requirePose(owner).clearJointTimer(actor.model,task.boneOverride.part);
    task.boneOverride={index:sample.index,part,record:row,rotation:task.boneOverride?.rotation??[0,0,0]};
   }
  }
  if(born){
   const first=tables.characterMotionSetId(eventCharacterName(task.records[0],2592));
   if(first>0){owner.bindMotionSet(actor,first);v.setInt16(220,first,true);}
  }
  const bank=tables.characterMotionSetId(eventCharacterName(row,2592));
  if(bank>0&&bank!==v.getInt16(220,true)){owner.bindMotionSet(actor,bank);v.setInt16(220,bank,true);}
  const restart=sample.index===0||!!(flags&0x400);
  for(const [part,model] of characterModels(actor).entries()){
   if(!model)continue;
   const channel=model.channels[0];
   if(!channel)throw Error('Native 0744E0 DSOCHR model channel unavailable');
   applyNativeEventMotionChannel(row,part,channel,{
    available:clip=>{const motion=clip>=0?owner.motion.findClip(model,clip):null;return !!motion&&nativeMotionClipDurationFrames(motion)>0;},
    restart:restart?()=>{model.flags|=0x30;owner.motion.update(model,clock);}:undefined
   });
  }
 }
 if(!born)checkMotionSoundMarkers(actor,flags,worldFlags);
 if(actor.model)updateOverride(task,actor.model,owner,sample.index,v.getInt32(144,true));
 for(const model of characterModels(actor))if(model)model.flags=(model.flags&~1)|(flags&2?1:0);
 if(!sample.frozen||sample.initial)
  placeNativeEventActor(actor,row,sample,owner.placement,!!(row[2641]&2),row[2640],flags,[0,0,0]);
}

/** 06F630 consumes the optional hide-on-end bit without releasing the actor. */
export function endNativeEventCharacter(task:NativeEventTask,owner:NativeEventCharacterBindings,clock:{integerDelta:number;floatingDelta:number}){
 new DataView(task.memory.buffer).setInt32(212,-2,true);
 const actor=task.modelActor?.actor;
 if(actor&&task.current&&(task.current[2645]&2))
  for(const model of characterModels(actor))if(model)model.flags|=1;
 if(task.current&&(task.current[2645]&8))clearOverride(task,owner,clock);
}
