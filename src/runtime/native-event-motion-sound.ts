import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeFloorSample,NativeMapCollision} from './native-map-collision.ts';

const commonCues=[75,76,77,743,702,703,716] as const;
// 001540 selectors are keyed by the actor's PCHR model ID.
const cueRows:Array<[number[],number[]]>=[
 [[249],[723,723,723,743,724,-1,-1]],
 [[29,32,33,34,35,36,37,38,41,118],[151,151,152,743,-1,-1,-1]],
 [[42,45],[176,176,177,743,-1,-1,-1]],
 [[46],[188,188,189,743,-1,-1,-1]],
 [[48,51],[216,216,217,743,-1,-1,-1]],
 [[52,54],[226,226,227,743,-1,-1,-1]],
 [[59],[262,262,262,743,-1,-1,-1]],
 [[61,63],[246,246,246,743,-1,-1,-1]],
 [[76],[290,290,290,743,-1,-1,-1]],
 [[81],[335,335,335,743,-1,-1,-1]],
 [[86],[395,395,395,743,-1,-1,-1]],
 [[92],[457,457,457,743,-1,-1,-1]],
 [[99],[513,513,513,743,-1,-1,-1]],
 [[143],[151,151,152,743,702,703,716]],
 [[148],[666,666,152,743,702,703,716]]
];
const modelCues=new Map(cueRows.flatMap(([ids,row])=>ids.map(id=>[id,row] as const)));
const markers=[[0x100,0],[0x800,3],[0x1000,4],[0x2000,5],[0x4000,6]] as const;

function motionCue(modelId:number,command:number,surface:number){
 const column=command?command:surface===3||surface===5||surface===8?1:surface===6||surface===10?2:0;
 return (modelCues.get(modelId)??commonCues)[column];
}

export type NativeEventMotionSoundBindings={
 collision:()=>NativeMapCollision|null;
 play:(id:number)=>void;
};

/** 002080 visits body then accessory zero, and returns after the first
 * matching marker even when the selected floor or cue suppresses playback. */
export function playNativeEventMotionSound(actor:NativePoolActor,flags:number,worldFlags:number,owner?:NativeEventMotionSoundBindings){
 if(worldFlags&0x8000||flags&0x1000)return;
 for(const part of [actor,actor.attachments[2]]){
  const channel=part?.model?.channels[0];
  if(!part||!channel||(channel.flags&0x14)!==4)continue;
  const marker=markers.find(([mask])=>!!(channel.commands&mask));
  if(!marker)continue;
  const command=marker[1];
  let surface=0;
  if(part===actor&&command===0){
   const collision=owner?.collision();
   if(!collision||!actor.physics)throw Error('Native 002080 motion sound floor owner unavailable');
   const [x,y,z]=actor.physics.position;
   const scratch:NativeFloorSample={height:0,polygon:-1,part:0,slope:90,mask:0,surface:0,count:0};
   const floor=collision.sampleFloor(x,y,Math.fround(z+Math.fround(.1)),0,false,scratch);
   if(floor.height>=collision.noFloor)return;
   const face=collision.faces[floor.polygon];
   if(!face)throw Error('Native FAE80 motion sound floor has no source polygon');
   surface=face.mask>>>28;
  }
  const cue=motionCue(part.id,command,surface);
  if(cue>0){
   if(!owner)throw Error('Native 001540 motion sound owner unavailable');
   owner.play(cue);
  }
  return;
 }
}

/** The route planner reserves possible sounds for body and accessory zero.
 * Actual runtime cue selection still uses the current map's polygon. */
export function nativeEventMotionSoundCues(modelId:number){
 return (modelCues.get(modelId)??commonCues).filter(cue=>cue>0);
}
