import {NativePoolActor,type NativeActorPool,type NativeActorBody,type NativeActorModel} from './native-actor-pool.ts';
import type {Placement} from './scene-data.ts';
import {NativeBodyFloorProbe,createNativeBodyFloorState,nativeBodyHalfExtents,type NativeFloorBody} from './native-body-floor.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import type {NativeMapCollision,NativeFloorSample} from './native-map-collision.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
import type {NativeWorldActor,WorldPoint} from './native-world-state.ts';
import type {NativeArchivePlacementOpcode} from './native-game-state.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {initializeNativeHiddenKidObject} from './native-hidden-kids.ts';
import {nativeAngleDifference,nativeBearing,nativeWrapAngle} from './player-controller.ts';
import {nativeActorUseEligible} from './world-interaction.ts';

const f=Math.fround;
export const NATIVE_PRESSURE_GATE_CUES={plate:659,open:660,opened:661,close:1241,closed:1242} as const;
export const NATIVE_DETECT_REVEAL_CUE=656;
export const NATIVE_DETECT_OBJECT_MOTION_CUE=652;
export const NATIVE_FLAGGED_OBJECT_CUE=662;
export const NATIVE_POWER_SWITCH_MODELS=[260,261] as const;
export const NATIVE_POWER_SWITCH_EFFECTS=[44,45] as const;
export const NATIVE_POWER_SWITCH_CUE=620;
export const NATIVE_ROLLING_OBJECT={model:391,stoppedModel:419,character:200,effect:47,cues:[621,622,623]} as const;
export const NATIVE_SAVE_POINT={model:495,marker:296,effect:133,cue:60} as const;
const powerFlash=[4,-15,2,-2,2,-2,2,-8,1000] as const; // Steam 2E4270.
type PowerSwitchBindings={
 readScales:()=>readonly [number,number,number];
 setScales:(ambient:number,diffuse:number,fog:number)=>void;
 setFlag:(id:number)=>void;
 cue:(id:number)=>void;
 bonePoint:(model:NativeActorModel,bone:number)=>[number,number,number];
 effect:(id:number,point:[number,number,number],heading:number)=>NativeEmitterHandle|undefined;
};

/** 0488F0 binds the flag to the switch initialized by 048800. */
export function configureNativePowerSwitch(actor:NativeWorldActor,flag:number,enabled:boolean){
 if(!(actor instanceof NativePoolActor)||!(actor.flags8&2)||!actor.update||!actor.disposePlacement)
  throw Error('Native 0488F0 switch callback unavailable');
 const work=actor.workView;
 work.setInt32(12,flag,true);work.setInt8(43,-1);
 if(!enabled)return;
 work.setUint8(44,3);work.setUint8(42,1);
 actor.flags&=~0x1000;actor.flags8&=~2;
}

/** 048800/0484A0 own two pooled indicator models and at most one BPE emitter. */
function bindPowerSwitch<T>(actor:NativePoolActor,pool:NativeActorPool<T>,bindings:PowerSwitchBindings){
 const work=actor.workView,source=actor.model,body=actor.physics;
 if(!source||!body)throw Error('Native 048800 switch model/body unavailable');
 const indicators:{actor:NativePoolActor;generation:number}[]=[];
 let emitter:NativeEmitterHandle|undefined;
 actor.disposePlacement=()=>{
  emitter?.stop();emitter=undefined;
  for(const child of indicators)if(pool.lifecycle.owns(child.actor)&&child.actor.allocationGeneration===child.generation)
   pool.lifecycle.release(child.actor);
 };
 for(const id of NATIVE_POWER_SWITCH_MODELS){
  const child=pool.allocate(id,1);
  if(!child)throw Error('Native 048800 indicator actor unavailable');
  indicators.push({actor:child,generation:child.allocationGeneration});
  if(!child.model)throw Error('Native 048800 indicator model unavailable');
  child.model.flags|=1;
 }
 body.flags|=0x8000;
 actor.update=(_actor,clock)=>{
  if(actor.i16(1368)>0){
   if(actor.u16(1370)===6){
    const original=bindings.readScales();
    const settled=original[0]===100&&original[1]===100;
    work.setUint8(44,settled?3:1);
    work.setUint8(45,0);work.setInt32(4,0,true);work.setInt32(8,0,true);
    original.forEach((value,index)=>work.setUint16(36+2*index,value,true));
    if(settled){work.setUint8(42,1);work.setInt8(43,-1);}
    actor.flags&=~0x1080;actor.flags8&=~2;
    bindings.cue(NATIVE_POWER_SWITCH_CUE);bindings.setFlag(work.getInt32(12,true));
   }
   actor.word(1368,0);
  }
  const phase=work.getUint8(44),remaining=work.getInt32(4,true);
  if(phase===1){
   const index=work.getUint8(45);
   if(remaining){
    const next=Math.max(0,remaining-clock.integerDelta);
    work.setInt32(4,next,true);
    if(!next)work.setUint8(45,index+1);
   }else{
    const frames=powerFlash[index];
    if(frames===undefined)throw Error('Native 0484A0 switch flash index unavailable');
    if(frames===1000){
     work.setUint8(44,2);work.setUint8(42,1);
    }else{
     work.setInt32(4,Math.abs(frames)*32,true);
     if(frames>0)bindings.setScales(90,90,90);
     else bindings.setScales(work.getUint16(36,true),work.getUint16(38,true),work.getUint16(40,true));
    }
   }
  }else if(phase===2){
   const percent=Math.trunc(remaining/32);
   bindings.setScales(percent,percent,percent);
   if(percent>=100)work.setUint8(44,3);
   else work.setInt32(4,Math.min(3200,remaining+8*clock.integerDelta),true);
  }
  const index=work.getUint8(42),selected=indicators[index],other=indicators[1-index];
  if(!pool.lifecycle.owns(selected.actor)||selected.actor.allocationGeneration!==selected.generation||
     !pool.lifecycle.owns(other.actor)||other.actor.allocationGeneration!==other.generation)
   throw Error('Native 0484A0 switch lost an indicator actor');
  const model=selected.actor.model!;
  if(index!==work.getInt8(43)){
   emitter?.stop();emitter=undefined;
   model.flags=(model.flags&~0x1001)|0x10;other.actor.model!.flags|=1;
   for(let axis=0;axis<3;axis++)model.position[axis]=source.position[axis];
   model.groundHeight=source.position[2];model.heading=source.heading;model.placementRevision++;
   work.setUint8(43,index);
  }
  if(!emitter&&(model.flags&0x1000))
   emitter=bindings.effect(NATIVE_POWER_SWITCH_EFFECTS[index],bindings.bonePoint(model,2),model.heading);
 };
}

export const NATIVE_GACHA_CUES=[643,644] as const;

/** 044810/044630 bind a Detect reaction and one pickup to a live POST_OBJ. */
export function bindNativeGachaBox(actor:NativePoolActor,itemId:number,flag:number,bindings:{
 flagged:(flag:number)=>boolean;setFlag:(flag:number)=>void;play:(id:number)=>void;drop:()=>NativePoolActor|null;
}){
 const channel=actor.model?.channels[0],body=actor.physics,work=actor.workView;
 if(!channel||!body)throw Error('Native 044810 gacha box body or motion unavailable');
 if(flag&&bindings.flagged(flag)){
  actor.flags&=~0x1000;actor.flags8&=~0x80;actor.update=null;
  requestNativeActorMotion(actor,2);
  return;
 }
 body.flags|=0x8000;
 actor.flags|=0x1000;actor.flags8=0x80;
 work.setInt32(0,itemId,true);work.setInt32(4,flag,true);
 actor.update=()=>{
  if(actor.flags8&0x80){
   if(actor.u16(36)!==1)return;
   if(actor.u16(1370)!==6){actor.word(36,0);return;}
   requestNativeActorMotion(actor,1);
   actor.flags8=(actor.flags8&~0x80)|0x8000;actor.flags&=~0x1080;
   bindings.play(NATIVE_GACHA_CUES[0]);work.setUint8(8,0);
   if(flag)bindings.setFlag(flag);
  }
  if(channel.clip!==1)return;
  if(!work.getUint8(8)&&(channel.flags&4)&&channel.remainingTicks>=40){
   if(bindings.drop())bindings.play(NATIVE_GACHA_CUES[1]);
   work.setUint8(8,1);
  }
  if(channel.flags&1)requestNativeActorMotion(actor,2);
 };
}

/** 044980 installs 0448C0 on the existing POST_OBJ actor. */
export function bindNativeDetectObject(actor:NativeWorldActor,radius:number,flag:number,bindings:{
 writeFlag:(id:number)=>void;play:(cue:number)=>void;observe:(decoy:NativePoolActor,radius:number)=>void;
}){
 if(!(actor instanceof NativePoolActor)||!actor.physics||!actor.model?.channels[0])
  throw Error('Native 044980 detect object body or channel unavailable');
 actor.physics.flags|=0x8000;
 actor.flags8=0x8020;
 actor.workView.setFloat32(0,radius,true);
 actor.workView.setInt32(4,flag,true);
 actor.update=()=>{
  if(actor.flags8&0x20){
   if(actor.u16(1370)!==6){actor.stateId=0;return;}
   requestNativeActorMotion(actor,1);
   actor.flags8&=~0x20;
   actor.flags&=~0x1080;
   if(actor.workView.getInt32(4,true)>0)bindings.writeFlag(actor.workView.getInt32(4,true));
   bindings.play(NATIVE_DETECT_REVEAL_CUE);
  }
  const channel=actor.model!.channels[0]!;
  if(channel.clip===1&&(channel.flags&1))requestNativeActorMotion(actor,2);
  bindings.observe(actor,actor.workView.getFloat32(0,true));
 };
}

/** A1D90 binds A6CF0 to a previously placed POST_OBJ. */
export function bindNativeFlaggedObject(actor:NativeWorldActor,flag:number,bindings:{actors:NativeActorLifecycle;globals:NativePlayerStartupGlobals;
 flagged:(id:number)=>boolean;writeFlag:(id:number)=>void;play:(cue:number)=>void;prompt:()=>void;
}){
 if(!(actor instanceof NativePoolActor)||!bindings.actors.owns(actor)||!actor.physics||!actor.model?.channels[0])
  throw Error('Native A1D90 flagged object body or channel unavailable');
 const source=actor.model,channel=source.channels[0]!,body=actor.physics,f=Math.fround;
 body.flags|=0x10;
 if(bindings.flagged(flag)){requestNativeActorMotion(actor,2);return;}
 actor.dword(60,flag);
 actor.update=()=>{
  if(channel.clip===0){
   const player=bindings.actors.players.player;
   if(player instanceof NativePoolActor&&player.model){
    const target=player.model,from=source.position,to=target.position;
    const bearing=nativeBearing([...from],[...to]),heading=nativeWrapAngle(f(target.heading+f(Math.PI)));
    const dx=f(to[0]-from[0]),dy=f(to[1]-from[1]);
    if(Math.abs(nativeAngleDifference(bearing,source.heading))<f(40*Math.PI/180)&&
       Math.abs(nativeAngleDifference(heading,source.heading))<f(Math.PI/4)&&f(Math.sqrt(f(f(dx*dx)+f(dy*dy))))<2.5){
     const action=placementConfirm(player,heading,bindings.globals);
     if(action==='confirm')bindings.writeFlag(actor.u32(60));
     else if(action==='prompt')bindings.prompt();
    }
   }
   if(bindings.flagged(actor.u32(60))){bindings.play(NATIVE_FLAGGED_OBJECT_CUE);requestNativeActorMotion(actor,1);}
  }else if(channel.clip===1&&(channel.flags&9)){
   requestNativeActorMotion(actor,2);
   actor.update=null;
   body.flags&=~0x10;
  }
 };
}

type MarkerBindings={actors:NativeActorLifecycle;globals:NativePlayerStartupGlobals;
 marker:(position:readonly[number,number,number])=>NativeEmitterHandle|undefined;prompt:()=>void};
export type NativeStoryObjectEntry={coordinates:readonly[number,number,number];depth:number;offset:number;flag:number;group:number;id:number};

/** 0441D0/0440D0/044050/044150 attach the same 043BA0 world callback. */
export function bindNativeArchiveObject(actor:NativeWorldActor,opcode:NativeArchivePlacementOpcode,id:number,bindings:MarkerBindings,reader?:{
 begin:()=>boolean;ready:()=>boolean;endPreparation:()=>void;read:()=>void;
}){
 const mode=3+2*(opcode-0x7046);
 if(!(actor instanceof NativePoolActor))throw Error('Native 043BA0 archive work unavailable');
 const work=actor.workView;
 bindNativeMarkedObject(actor,mode,id,bindings,true,undefined,()=>{
  if(!reader)throw Error('Native '+['A66F0','A6460','A6310','A65A0'][opcode-0x7046]+' archive acquisition UI owner unavailable');
  if(reader.begin())work.setUint8(32,mode+1);
 });
 if(!reader)return;
 const prompt=actor.update!,dispose=actor.disposePlacement;
 actor.disposePlacement=()=>{
  if(work.getUint8(32)===mode+1)reader.endPreparation();
  dispose?.();
 };
 actor.update=(source,clock)=>{
  const phase=work.getUint8(32);
  if(phase===mode){prompt(source,clock);return;}
  if(phase===mode+1&&reader.ready()){
   bindings.actors.release(actor);
   reader.read();
  }
 };
}

/** 043F60 installs a script interaction, or a marker alone for flagged models. */
export function bindNativeStoryObject(actor:NativeWorldActor,entry:NativeStoryObjectEntry,bindings:MarkerBindings&{
 currentCoordinates:()=>readonly[number,number,number]|undefined;
 begin:()=>void;ready:()=>boolean;endPreparation:()=>void;
 activate:(entry:NativeStoryObjectEntry)=>()=>boolean;writeFlag:(flag:number)=>void;
}){
 const {coordinates,depth,offset,flag,group,id}=entry;
 const marked=!!(actor.flags8&0x400);
 if(!(actor instanceof NativePoolActor))throw Error('Native 043F60 story object work unavailable');
 const work=actor.workView;
 bindNativeMarkedObject(actor,1,flag,bindings,marked,
  ()=>{const current=bindings.currentCoordinates();return coordinates.every((value,i)=>current?.[i]===value);},
  ()=>{bindings.begin();work.setUint8(32,2);});
 actor.view.setUint8(58,group);actor.view.setUint8(59,id);
 work.setInt32(4,depth,true);work.setUint32(8,offset,true);
 coordinates.forEach((value,i)=>work.setInt16(20+i*2,value,true));
 if(marked&&flag>=10000){actor.update=null;return;}
 const prompt=actor.update!,dispose=actor.disposePlacement;
 let active:(()=>boolean)|undefined;
 actor.disposePlacement=()=>{
  if(work.getUint8(32)===2)bindings.endPreparation();
  dispose?.();
 };
 actor.update=(source,clock)=>{
  const state=work.getUint8(32);
  if(state===1){prompt(source,clock);return;}
  if(state===2&&bindings.ready()){
   if(flag>=10000)throw Error('Native A6840 unmarked story sentinel branch unavailable');
   active=bindings.activate(entry);work.setUint8(32,11);
   bindings.endPreparation();if(flag>0)bindings.writeFlag(flag);
  }else if(state===11&&active&&!active()){
   active=undefined;work.setUint8(32,12);work.setInt32(16,1920,true);
  }else if(state===12){
   const remaining=work.getInt32(16,true);
   if(remaining<=0)work.setUint8(32,1);
   else work.setInt32(16,remaining-clock.integerDelta,true);
  }
 };
}

function bindNativeMarkedObject(actor:NativeWorldActor,mode:number,id:number,bindings:MarkerBindings,marked:boolean,
 current:(()=>boolean)|undefined,activate:()=>void){
 const {actors,globals}=bindings,f=Math.fround;
 if(!(actor instanceof NativePoolActor)||!actors.owns(actor)||!actor.physics||!actor.model||actor.disposePlacement)
  throw Error('Native 043BA0 marked object body or lifetime unavailable');
 const body=actor.physics;
 if(marked){
  const emitter=bindings.marker([...body.position]);
  actor.disposePlacement=emitter?()=>emitter.stop():null;
  actor.stageFlags|=2;
 }
 body.flags|=0x8000;
 actor.workView.setUint8(32,mode);actor.workView.setInt32(12,id,true);actor.workView.setInt32(28,mode===1?0:6,true);
 actor.update=()=>{
  if(!(actor.stageFlags&2)){
   const heading=f(globals.readFloat(0x802cdc)+f(Math.PI));
   if(actor.model){actor.model.heading=heading;actor.model.float(128,globals.readFloat(0x802ce0));}
   if(actor.physics)actor.physics.heading=heading;
  }
  const player=actors.players.player,source=actor.model;
  if(!(player instanceof NativePoolActor)||!player.model||!source)return;
  const target=player.model;
  const dx=f(target.position[0]-source.position[0]),dy=f(target.position[1]-source.position[1]);
  if(f(f(dx*dx)+f(dy*dy))>2)return;
  const heading=nativeWrapAngle(f(target.heading+f(Math.PI))),bearing=nativeBearing([...source.position],[...target.position]);
  if(Math.abs(nativeAngleDifference(bearing,heading))>=f(Math.PI/6))return;
  const action=placementConfirm(player,heading,globals);
  if(action==='confirm'){if(!current||current())activate();}
  else if(action==='prompt')bindings.prompt();
 };
}

/** 05C890 consumes the shared player work bits before checking the input edge. */
function placementConfirm(player:NativePoolActor,heading:number,globals:NativePlayerStartupGlobals){
 const f=Math.fround,angle=Math.trunc(f(f(heading*360)/f(2*Math.PI)));
 return interactionConfirm(player,angle,globals);
}

/** AFE40 passes RECT00's signed degree heading directly to 05C890. */
export function nativeRectConfirm(player:NativeWorldActor|null,heading:number,globals:NativePlayerStartupGlobals,
 prompt:1|3|6|7|8,blockedByDialogue:boolean,show:(id:1|3|6|7|8)=>void){
 if(blockedByDialogue&&globals.readByte(0x76709c))return false;
 if(!(player instanceof NativePoolActor)||!player.model)throw Error('Native 05C890 RECT00 player unavailable');
 const action=interactionConfirm(player,heading,globals);
 if(action==='prompt')show(prompt);
 return action==='confirm';
}

function interactionConfirm(player:NativePoolActor,angle:number,globals:NativePlayerStartupGlobals){
 if(!nativeRectFacing(player,angle,globals,false))return;
 const work=player.workView,allowed=!(globals.readDword(0x7ebba0)&0x18800000);
 work.setUint32(100,work.getUint32(100,true)&0xff0e07ff,true);
 return allowed&&(globals.readWord(0x80352e)&globals.readWord(0x7b92d0))?'confirm':'prompt';
}

/** 05C890/05D1D0/05D070 share the asymmetric facing bounds. */
export function nativeRectFacing(player:NativePoolActor,angle:number,globals:NativePlayerStartupGlobals,allowWorldLock:boolean){
 const f=Math.fround,state=player.u16(36),world=globals.readDword(0x7ebba0);
 const held=globals.readWord(0x80352c),form=globals.readWord(0x7b9364),allowed=!(world&0x18800000);
 if(!(player.workView.getUint32(100,true)&0x100)||state===15||state===16||(!allowWorldLock&&(world&0x10000000))||
  ((form<1||form>3)&&allowed&&(held&globals.readWord(0x7b92f8))))return false;
 const difference=nativeAngleDifference(player.model!.heading,f(f(angle*f(2*Math.PI))/360));
 return difference<f(-115*Math.PI/180)||difference>f(100*Math.PI/180);
}

/** 0445E0/044250. The paired gate borrows the plate's callback lifetime. */
export function bindNativePressureGate(plate:NativeWorldActor,gate:NativeWorldActor,flag:number,actors:NativeActorLifecycle,
 writeFlag:(flag:number,set:boolean)=>void,play:(cue:number)=>void){
 if(!(plate instanceof NativePoolActor)||!(gate instanceof NativePoolActor)||plate===gate||!actors.owns(plate)||!actors.owns(gate)||
  !plate.physics||!gate.physics||!plate.model?.channels[0]||!gate.model?.channels[0])throw Error('Native 0445E0 pressure plate/gate owner unavailable');
 const generation=gate.allocationGeneration,cues=NATIVE_PRESSURE_GATE_CUES,f=Math.fround;
 const contains=(body:NativeActorBody,actor:NativeWorldActor)=>{
  const position=actor.model?.position;
  if(!position)throw Error('Native 044250 occupant model unavailable');
  const [x,y]=body.position;
  return position[0]>=f(x-body.halfX)&&position[0]<=f(x+body.halfX)&&position[1]>=f(y-body.halfY)&&position[1]<=f(y+body.halfY);
 };
 let pressed=false,opened=false,transition:'opening'|'closing'|undefined;
 plate.physics.flags|=0x8000;
 plate.update=()=>{
  if(!actors.owns(gate)||gate.allocationGeneration!==generation){plate.update=null;return;}
  const pad=plate.physics,door=gate.physics,motion=gate.model?.channels[0];
  if(!pad||!door||!motion)throw Error('Native 044250 pressure gate lost its body/channel');
  const {player,chasers}=actors.players;
  let down=!!player&&contains(pad,player);
  let occupied=!!player&&(contains(door,player)||chasers.some(actor=>actor&&actor.id>0&&contains(door,actor)));
  for(const actor of actors.placed())if(actor.id>0){
   down||=contains(pad,actor);occupied||=contains(door,actor);
  }
  if(pressed!==down){
   requestNativeActorMotion(plate,Number(down));pressed=down;play(cues.plate);
  }
  if(opened!==down&&(down||!occupied)){
   if(down)writeFlag(flag,true);
   requestNativeActorMotion(gate,down?1:2);motion.flags&=~8;
   if(down)door.flags|=0x10;
   else{door.flags&=~0x10;writeFlag(flag,false);}
   opened=down;transition=down?'opening':'closing';play(down?cues.open:cues.close);
  }
  if(transition==='opening'&&(motion.flags&9)){
   transition=undefined;play(cues.opened);
  }else if(transition==='closing'&&!(motion.flags&9)){
   transition=undefined;play(cues.closed);
  }
 };
}

/** 043480 prepares the effect that 043290 uses alongside a positional cue. */
export function nativeBreakableImpact(modelId:number){
 if([395,551,553,555].includes(modelId))return {effect:57,cue:615};
 if([414,483,488].includes(modelId))return {effect:56,cue:617};
 if([473,475,538].includes(modelId))return {effect:null,cue:616};
}

type BreakableBindings={
 effect:(id:number,position:[number,number,number])=>void;
 cue:(id:number,position:[number,number,number])=>void;
 play?:(id:number)=>void;
 setFlag:(flag:number)=>void;
};
type RollingObjectBindings={
 characters:Uint8Array;
 bone:(actor:NativePoolActor,index:number,clock:NativeWorldClock)=>WorldPoint;
 startRollingSound:(position:()=>WorldPoint)=>{stop():void;playing():boolean};
 enemyImpact:(actor:NativePoolActor,origin:WorldPoint,damage:number)=>void;
};
type SavePointBindings={
 offer:(point:NativePoolActor,onConfirm:()=>void)=>void;
 release:(point:NativePoolActor)=>void;
 prompt:()=>void;
 promptFinished:()=>boolean;
 begin:()=>void;
 effect:(id:number,position:WorldPoint)=>NativeEmitterHandle|undefined;
};

/** FAF60 uses the body footprints with inclusive endpoints. */
function rollingObjectOverlap(a:NativeActorBody,b:NativeActorBody){
 const [ax,ay]=nativeBodyHalfExtents(a),[bx,by]=nativeBodyHalfExtents(b),p=a.position,q=b.position;
 return f(q[0]+bx)>=f(p[0]-ax)&&f(p[0]+ax)>=f(q[0]-bx)&&
  f(q[1]+by)>=f(p[1]-ay)&&f(p[1]+ay)>=f(q[1]-by)&&
  f(q[2]+b.height)>=f(p[2]-a.below)&&f(p[2]+a.height)>=f(q[2]-b.below);
}

/** 048A00 installs a Detect-triggered motion and flag callback. */
function bindDetectMotionObject(actor:NativePoolActor,bindings:BreakableBindings){
 const body=actor.physics,channel=actor.model?.channels[0],play=bindings.play;
 if(!body||!channel||!play)throw Error('Native 048A00 Detect object owner unavailable');
 body.flags|=0x8000;
 actor.workView.setInt32(0,0,true);
 channel.flags&=~0x20;
 actor.update=()=>{
  if(actor.flags8&0x100){
   if(actor.u16(1370)!==6){actor.word(36,0);return;}
   requestNativeActorMotion(actor,1);
   actor.flags&=~0x1080;
   actor.flags8&=~0x100;
   const flag=actor.workView.getInt32(0,true);
   if(flag>0)bindings.setFlag(flag);
  }
  if(channel.clip!==1)return;
  if(channel.flags&1)requestNativeActorMotion(actor,2);
  else if((channel.flags&4)&&(channel.commands&0x1000))play(NATIVE_DETECT_OBJECT_MOTION_CUE);
 };
}

function bindBreakable<T>(pool:NativeActorPool<T>,actor:NativePoolActor,bindings:BreakableBindings){
 const model=actor.model,channel=model?.channels[0];
 if(!model||!channel)throw Error('Native 043290 breakable motion channel unavailable');
 actor.update=()=>{
  if(actor.u16(36)!==1)return;
  if(channel.clip!==1){
   if((actor.id===414||actor.id===488)&&actor.u16(1370)===8){actor.word(36,0);return;}
   const impact=nativeBreakableImpact(actor.id);
   if(impact){
    const position:[number,number,number]=[...model.position];
    if(impact.effect!==null)bindings.effect(impact.effect,position);
    bindings.cue(impact.cue,position);
   }
   requestNativeActorMotion(actor,1);
   channel.flags|=0x20;model.flags|=0x10;
   const body=actor.physics;
   if(body){pool.releaseBody(body);body.actor=null;actor.physics=null;}
  }
  if(!(channel.flags&1))return;
  const flag=actor.view.getInt32(60,true);
  if(flag>0)bindings.setFlag(flag);
  actor.word(36,0);
  pool.lifecycle.release(actor);
 };
}
/** 06F1B0 passes three optional camera sections in a 152-byte work block. */
export function nativeWcmPlacementWork(record:Uint8Array){
 if(record.length!==2636)throw Error('Native POST_WCM2636 required');
 const src=new DataView(record.buffer,record.byteOffset,record.byteLength),work=new Uint8Array(152),out=new DataView(work.buffer);
 const copy=(from:number,to:number,count:number)=>work.set(record.subarray(from,from+count),to);
 copy(100,0,12);copy(120,12,20);copy(140,32,12);copy(160,44,12);
 if([140,144,148].every(at=>src.getFloat32(at,true)===0)){
  for(let axis=0;axis<3;axis++){
   const value=src.getFloat32(100+axis*4,true),extent=axis===2?0:1;
   out.setFloat32(32+axis*4,value+extent,true);
   out.setFloat32(44+axis*4,value-extent,true);
  }
 }
 const flags=src.getUint32(2600,true);
 for(let i=0;i<3;i++)if(flags&(1<<i)){
  const at=56+32*i,distance=src.getFloat32(2624+4*i,true);
  work[at]=1;
  copy(distance===0?120:180+20*i,at+4,12);
  for(let axis=0;axis<3;axis++)out.setFloat32(at+16+4*axis,src.getInt16(2604+6*i+2*axis,true),true);
  out.setFloat32(at+28,distance===0?.1:distance,true);
 }
 return work;
}
/** A6C90 uses the existing POST_OBJ actor callback and clip completion bit. */
export function sequenceNativeObjectMotion(actor:NativePoolActor,clips:Int32Array){
 if(!actor.model?.channels[0])throw Error('Native A6C90 object motion channel unavailable');
 actor.word(34,-1);
 actor.update=()=>{
  let index=actor.i16(34);
  const channel=actor.model?.channels[0];
  if(!channel)throw Error('Native A6C90 object owns no motion channel');
  if(index<0){index=0;actor.word(34,index);}
  else if(!(channel.flags&1))return;
  const clip=clips[index]??-1;
  if(clip<0){actor.update=null;return;}
  requestNativeActorMotion(actor,clip);
  actor.word(34,index+1);
 };
}
/** BCAA0/BCB10/BCB40 and FB700(a4=null,a5=0,a6=1). Existing native
 * collision queries are reused; no render mesh or invented capsule fallback. */
export class NativeActorPlacement {
 private collision:()=>NativeMapCollision|null;private padding:()=>number;private edgeSpacing:()=>number;
 private breakables?:BreakableBindings;
 private powerSwitches?:PowerSwitchBindings;
 private rollingObjects?:RollingObjectBindings;
 private savePoints?:SavePointBindings;
 private chaserStart?:{enabled:()=>boolean;place:(position:WorldPoint,heading:number)=>void};
 constructor(collision:()=>NativeMapCollision|null,padding:()=>number,edgeSpacing:()=>number,breakables?:BreakableBindings,powerSwitches?:PowerSwitchBindings){this.collision=collision;this.padding=padding;this.edgeSpacing=edgeSpacing;this.breakables=breakables;this.powerSwitches=powerSwitches;}
 bindRollingObjects(bindings:RollingObjectBindings){
  if(this.rollingObjects)throw Error('Native 043AD0 rolling object owner already bound');
  this.rollingObjects=bindings;
 }
 bindSavePoints(bindings:SavePointBindings){
  if(this.savePoints)throw Error('Native 045ED0 save point owner already bound');
  this.savePoints=bindings;
 }
 bindChaserStart(enabled:()=>boolean,place:(position:WorldPoint,heading:number)=>void){
  if(this.chaserStart)throw Error('Native 0644E0 chaser marker owner already bound');
  this.chaserStart={enabled,place};
 }
 heading(actor:NativePoolActor,angle:number){if(actor.model){actor.model.heading=angle;actor.model.placementRevision++;}if(actor.physics)actor.physics.heading=angle;}
 /** 023DE0/025400 looks for a level footprint before changing the player body. */
 playerFormPosition(actor:NativePoolActor):WorldPoint{
  const map=this.collision(),body=actor.physics,model=actor.model;
  if(!map||!body||!model)throw Error('Native 025400 player floor owner unavailable');
  const [x,y,z]=model.position,{halfX,halfY,groundHeight}=body;
  const corners=[[-halfX,-halfY],[-halfX,halfY],[halfX,halfY],[halfX,-halfY]];
  const out:NativeFloorSample={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
  const span=(cx:number,cy:number)=>{
   let lo=groundHeight,hi=groundHeight;
   for(const [ox,oy] of corners){
    const {height}=map.sampleFloor(f(cx+ox),f(cy+oy),groundHeight,0,false,out);
    lo=Math.min(lo,height);hi=Math.max(hi,height);
   }
   return f(hi-lo);
  };
  if(span(x,y)>.25){
   for(let radius=.25;radius<5;radius+=.25){
    for(let angle=0;angle<360;angle+=45){
     const a=f(f(angle*f(2*Math.PI))/360);
     const cx=f(x+f(f(Math.cos(a))*radius)),cy=f(y+f(f(Math.sin(a))*radius));
     if(span(cx,cy)<.25)return [cx,cy,z];
    }
   }
  }
  return [x,y,z];
 }
 /** 06CA83..06CAD5, called only AFTER024A10 returns in normal dispatch. */
 playerRecord(actor:NativePoolActor,record:Uint8Array){if(record.length!==2604)throw Error('Native POST_PLY2604 required');const v=new DataView(record.buffer,record.byteOffset,record.length),f=Math.fround;this.place(actor,[v.getFloat32(80,true),v.getFloat32(84,true),v.getFloat32(88,true)],record[2602]&1?0:2);if(actor.model)this.heading(actor,f(f(v.getInt16(2592,true)*f(6.2831855))/360));}
 /** 06EA50 normal allocation. The context retains the task handle, while
  * the world pool owns the actor, model and body after placement. */
 createObject<T>(pool:NativeActorPool<T>,placement:Placement,modelId:number,motionId:number|null){
  const record=placement.data;
  if(placement.type!=='object'||record.length!==2648)throw Error('Native POST_OBJ2648 required');
  const actor=pool.allocate(modelId);
  if(!actor)return null;
  try{
   const detectObject=!!(actor.flags8&0x100);
   if(actor.characterId===81||(actor.flags8&1)||!detectObject&&(actor.flags&0x100))
    throw Error('Native0482D0 object special initialization unavailable');
   const {model,physics:body}=actor,v=new DataView(record.buffer,record.byteOffset,record.length),f=Math.fround;
   const angle=(at:number)=>f(f(v.getInt16(at,true)*f(2*Math.PI))/360);
   if(body)body.ignoreMask|=0x800000;
   if(model){
    if(modelId!==426&&modelId!==490&&modelId!==465)model.dword(248,model.u32(248)|3);
    this.heading(actor,angle(2632));
    model.float(128,angle(2636));model.float(132,angle(2638));
    const channel=model.channels[0];
    if(channel){
     if(motionId!==null){
      if(!body)throw Error('Native06EBDE motion bounds body unavailable');
      const {halfX,halfY}=body;
      pool.bindMotion(actor,motionId);
      if(halfX)body.halfX=halfX;
      if(halfY)body.halfY=halfY;
     }
     channel.clip=v.getInt16(2596,true);channel.previousClip=-1;channel.keyIndex=0;
     channel.clearResolvedMotion();channel.remainingTicks=999;
     channel.flags=(channel.flags&0xffd4)|(record[2592]&1?0:0x20);
     if(body&&v.getInt32(2640,true)<0)body.flags|=v.getUint16(2640,true);
    }
   }
   this.place(actor,placement.position,record[2644]&1?0:2);
   if(detectObject){
    if(!this.breakables)throw Error('Native 048A00 Detect object owner unavailable');
    bindDetectMotionObject(actor,this.breakables);
    return actor;
   }
   if(actor.flags8&2){
    if(!this.powerSwitches)throw Error('Native 048800 power-switch owner unavailable');
    bindPowerSwitch(actor,pool,this.powerSwitches);
   }
   else if(actor.flags8&4)this.bindRollingObject(pool,actor);
   else if(actor.flags8&8){
    if(!this.breakables)throw Error('Native 043480 breakable object owner unavailable');
    bindBreakable(pool,actor,this.breakables);
   }
   else if(actor.flags8&0x10)initializeNativeHiddenKidObject(actor,0);
   else if(actor.flags8&0x2000){
    if(!this.chaserStart)throw Error('Native 0644E0 chaser marker owner unavailable');
    if(this.chaserStart.enabled()){
     if(!model)throw Error('Native 0644E0 marker model unavailable');
     this.chaserStart.place([...model.position],model.heading);
    }
    // BA2D0 → BA4D0 leaves the serial-bearing POST_OBJ actor in its EV slot.
    if(model){pool.releaseModel(model as NativeActorModel<T>);model.actor=null;actor.model=null;}
    if(body){pool.releaseBody(body);body.actor=null;actor.physics=null;}
   }
   else if(!(actor.flags&0x804)&&(actor.flags8&0x40))this.bindSavePoint(pool,actor);
   return actor;
  }catch(error){pool.lifecycle.release(actor);throw error;}
 }
 /** 045ED0 → 046060/0460E0 starts the map marker and the shared action prompt. */
 private bindSavePoint<T>(pool:NativeActorPool<T>,actor:NativePoolActor){
  const owner=this.savePoints,model=actor.model;
  if(!owner||!model||actor.id!==NATIVE_SAVE_POINT.model)throw Error('Native 045ED0 save point owner unavailable');
  const marker=pool.allocate(NATIVE_SAVE_POINT.marker,9),generation=marker?.allocationGeneration;
  let effect:NativeEmitterHandle|undefined;
  actor.disposePlacement=()=>{
   owner.release(actor);effect?.stop();
   if(marker&&marker.allocationGeneration===generation&&pool.lifecycle.owns(marker))pool.lifecycle.release(marker);
  };
  const point:WorldPoint=[...model.position];
  if(marker)this.place(marker,point,0);
  effect=owner.effect(NATIVE_SAVE_POINT.effect,point);
  let phase=0,remaining=0;
  const activate=()=>{phase=1;owner.begin();};
  actor.update=(_actor,clock)=>{
   const player=pool.lifecycle.players.player;
   if(phase===0){phase=1;return;}
   if(!(player instanceof NativePoolActor)||!player.model||
      !nativeActorUseEligible(player.model.position,player.model.heading,model.position)){
    if(phase===2)owner.release(actor);
    phase=1;return;
   }
   if(phase===1){phase=2;remaining=1920;return;}
   if(remaining>0){
    owner.prompt();
    remaining=owner.promptFinished()?0:Math.max(0,remaining-clock.integerDelta);
    return;
   }
   owner.offer(actor,activate);
  };
 }
 /** 043AD0 → 043690/043580 owns one cart on the normal actor list. */
 private bindRollingObject<T>(pool:NativeActorPool<T>,actor:NativePoolActor){
  const owner=this.rollingObjects,fx=this.breakables,model=actor.model,body=actor.physics,channel=model?.channels[0];
  if(!owner||!fx||!model||!body||!channel)throw Error('Native 043AD0 rolling object owner unavailable');
  const {character,stoppedModel,effect,cues}=NATIVE_ROLLING_OBJECT,work=actor.workView;
  const data=new DataView(owner.characters.buffer,owner.characters.byteOffset,owner.characters.byteLength);
  const row=Number(data.getBigUint64(24,true))+72*character;
  if(row+64>data.byteLength||actor.id!==NATIVE_ROLLING_OBJECT.model)throw Error('Native 043AD0 character data unavailable');
  actor.characterId=character;
  body.flags|=0x8000;
  for(const [to,from] of [[12,40],[8,44],[20,48],[16,52],[24,56],[36,60]])
   work.setFloat32(to,data.getFloat32(row+from,true),true);
  work.setFloat32(28,model.heading,true);work.setFloat32(32,model.heading,true);work.setInt32(40,-1,true);
  let audio:ReturnType<RollingObjectBindings['startRollingSound']>|undefined;
  const activePosition=():WorldPoint=>[...actor.model!.position];
  const motion=(clip:number,stop=false)=>{
   requestNativeActorMotion(actor,clip);
   if(stop)actor.model!.channels[0]!.flags|=0x20;
   actor.model!.flags|=0x10;
  };
  const stop=(clock:NativeWorldClock)=>{
   const point=activePosition(),heading=model.heading;
   fx.effect(effect,owner.bone(actor,9,clock));
   pool.replaceParts(actor,stoppedModel,()=>{});
   const nextBody=actor.physics!;
   nextBody.ignoreMask|=0x800000;
   this.heading(actor,heading);this.place(actor,point,0);
   motion(1,true);actor.word(36,1);
   actor.stopPlacementEffect();audio=undefined;
   fx.cue(cues[2],activePosition());
   actor.update=()=>{
    const {player,chasers}=pool.lifecycle.players;
    nextBody.flags&=~0x2000;
    for(const target of [player,...chasers]){
     if(!(target instanceof NativePoolActor)||!target.physics)continue;
     target.physics.flags&=~0x2000;
     if(rollingObjectOverlap(target.physics,nextBody)){target.physics.flags|=0x2000;nextBody.flags|=0x2000;}
    }
    if(actor.u16(36)&&actor.model!.channels[0]!.flags&1){motion(0);actor.word(36,0);}
   };
  };
  actor.update=(_actor,clock)=>{
   const phase=actor.u16(36);
   if(!phase)return;
   if(actor.u16(1370)!==6){actor.word(36,0);return;}
   if(phase===1){
    const flag=actor.view.getInt32(60,true);
    if(flag>0)fx.setFlag(flag);
    motion(1,true);actor.stageFlags|=1;actor.word(36,2);fx.cue(cues[0],activePosition());
   }else if(phase===2&&channel.flags&1){
    motion(2);body.flags|=0x200;actor.word(36,3);
    audio=owner.startRollingSound(activePosition);
    actor.disposePlacement=()=>audio?.stop();
   }else if(phase===3){
    body.contactFlags|=0x8000;body.flags|=0x4000;
    if(audio&&!audio.playing()){actor.disposePlacement=null;audio=undefined;}
    const markers=channel.commands&0xe00000;
    if(markers){
     const a=owner.bone(actor,data.getInt16(row+28,true),clock),b=owner.bone(actor,data.getInt16(row+30,true),clock);
     const radius=f(data.getInt16(row+(markers&0x200000?32:markers&0x400000?34:36),true)/100);
     const source=activePosition();
     for(const {actor:target,impact} of nativeCapsuleContacts(pool.actors,actor,a,b,radius,5,0,32)){
      if(target.stageFlags&1)continue;
      impact.forEach((value,i)=>target.float(40+i*4,value));
      target.stageFlags|=8;target.word(1368,10000);target.word(1370,10);target.bytes[1372]=1;
      target.hitSource={actor,generation:actor.allocationGeneration};
      target.word(38,target.u16(36));target.word(36,1);
      owner.enemyImpact(target,source,10000);
     }
    }
    if(body.contactFlags&4){stop(clock);return;}
    // 0439EE–0439F6 supplies the same heading for movement and facing.
    const wanted=f(f(f(f(work.getFloat32(20,true)/60)/60)/60)*1000);
    const old=work.getFloat32(0,true),speed=f(old+f(f(wanted-old)*Math.min(1,work.getFloat32(16,true))));
    work.setFloat32(4,wanted,true);work.setFloat32(0,speed,true);
    const step=f(speed*clock.normalizedDelta),destination=body.flags&0x80?body.position:body.pendingMovement;
    destination[0]=f(destination[0]+f(f(Math.cos(model.heading))*step));
    destination[1]=f(destination[1]+f(f(Math.sin(model.heading))*step));
   }
  };
 }
 /** 06F1B0 creates the WCM actor in the world pool before initializing its
  * interactive work and publishing the candidate through 046E70. */
 createWcm<T>(pool:NativeActorPool<T>,placement:Placement,modelId:number,talkMode:()=>boolean){
  if(placement.type!=='wcm')throw Error('Native POST_WCM placement required');
  const record=placement.data,work=nativeWcmPlacementWork(record),actor=pool.allocate(modelId);
  if(!actor)return null;
  try{
   if(!actor.model)throw Error('Native 06F1B0 WCM model unavailable');
   actor.model.dword(248,actor.model.u32(248)|3);
   this.place(actor,placement.position,record[2596]&1?0:2);
   const angle=new DataView(record.buffer,record.byteOffset,record.byteLength).getInt16(2592,true);
   this.heading(actor,Math.fround(Math.fround(angle*Math.fround(2*Math.PI))/360));
   pool.enterInteractivePlacement(actor,work,talkMode);
   return actor;
  }catch(error){pool.lifecycle.release(actor);throw error;}
 }
 /** FB700 can test a candidate without changing the body or its contact state. */
 probePlacementFloor(body:NativeActorBody,x:number,y:number,bodies:readonly NativeFloorBody[]=[]){
  const map=this.collision();
  if(!map||map.noFloor!==1000)throw Error('Native placement requires active collision owner');
  return this.placementFloor(map,body,x,y,bodies);
 }
 private placementFloor(map:NativeMapCollision,body:NativeActorBody,x:number,y:number,bodies:readonly NativeFloorBody[]){
  const probe=new NativeBodyFloorProbe(map,this.edgeSpacing()),out=createNativeBodyFloorState(body,this.padding());
  return probe.placement(body,bodies,x,y,out);
 }
 place(actor:NativePoolActor,position:readonly[number,number,number],mode:0|1|2,bodies:readonly NativeFloorBody[]=[]){const body=actor.physics,model=actor.model,map=mode?this.collision():null;if(mode&&(!map||map.noFloor!==1000))throw Error('Native placement requires active collision owner');if(body){for(let i=0;i<3;i++)body.position[i]=position[i];body.groundHeight=position[2];if(mode){const out=this.placementFloor(map!,body,body.position[0],body.position[1],bodies);
    // FB700 tail commits even the sentinel. BCB40 then restores incoming Z.
    if(out.part)body.contactFlags|=0x2000;body.polygon=out.polygon;body.floorMask=out.mask;body.andFloorMask=out.andMask;body.floorSurface=out.surface;body.andFloorSurface=out.andSurface;body.groundHeight=out.height;if(body.groundHeight===1000)body.groundHeight=position[2];if(mode===2)body.position[2]=body.groundHeight;
   }body.smoothedZ=body.position[2];if(model){for(let i=0;i<3;i++)model.position[i]=body.position[i];model.groundHeight=body.groundHeight;}}
  else if(model){for(let i=0;i<3;i++)model.position[i]=position[i];model.groundHeight=position[2];if(mode){const query=map!.sampleFloor(position[0],position[1],position[2],0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});const height=query.height===1000?position[2]:query.height;if(mode===2)model.groundHeight=model.position[2]=height;}}
  if(model)model.placementRevision++;
 }
 /** 06E950's per-sample translation. FB700's contact query is shared with
  * placement, while BCB40's teleport-only model/body fields retain their values. */
 placeEventModel(actor:NativePoolActor,position:readonly [number,number,number],noFloor:boolean|null){
  const body=actor.physics,model=actor.model;
  if(!body||noFloor===null){
   for(let i=0;i<3;i++){
    if(model)model.position[i]=position[i];
    if(body)body.position[i]=position[i];
   }
   return;
  }
  if(noFloor)body.flags|=1;
  else body.flags&=~1;
  const smoothed=body.smoothedZ,revision=model?.placementRevision,ground=model?.groundHeight;
  this.place(actor,position,noFloor?0:2);
  body.smoothedZ=smoothed;
  if(model){model.placementRevision=revision!;model.groundHeight=ground!;}
 }
}
