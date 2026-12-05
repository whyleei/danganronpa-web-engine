import type {NativePoolActor,NativeActorModel} from './native-actor-pool.ts';
import type {NativeMapCollision,NativeFloorSample} from './native-map-collision.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {nativeWrapAngle} from './player-controller.ts';

const f=Math.fround;
const degrees=(value:number)=>f(f(value*f(2*Math.PI))/360);
const i16=(value:number)=>value<<16>>16;

/** 101BE0 followed by the actor's horizontal scale and heading. */
export function nativeHorizontalMotion(model:NativeActorModel,distance:number,bearing:number,step:number):[number,number]{
 const angle=f(model.heading+degrees(bearing)),advance=f(f(f(distance*step)/1000)*model.f32(120));
 return [f(f(Math.cos(angle))*advance),f(f(Math.sin(angle))*advance)];
}

/** 0BC7A0/101BE0 read the key list last bound on the existing channel.
 * A fresh motion request changes the ID and index, and the evaluator binds
 * the new list on its own turn. Horizontal movement accumulates on the body. */
export function applyNativeActorMotion(actor:NativePoolActor,floatingDelta:number){
 const {model,physics:body}=actor,channel=model?.channels[0];
 if(!model||!channel?.resolvedClip)return 0;
 const key=channel.resolvedClip.keys[channel.keyIndex];
 if(!key)throw Error('Native101BE0 key outside bound motion list');
 const [distance,bearing,turn]=key.movement;
 const step=f(f(channel.speed*f(floatingDelta))*.0009765625);
 let result=0;
 if(key.parameter20>5&&(channel.flags&4)){
  if(body){
   const height=f(f(key.parameter20/1000)*model.scaleZ);
   body.verticalVelocity=f(Math.sqrt(f(f(height*2)*body.gravity)));
  }
  result|=1;
 }
 if(Math.abs(distance)>2){
  const [dx,dy]=nativeHorizontalMotion(model,distance,bearing,step);
  const offset=body?.pendingMovement??model.position;
  offset[0]=f(offset[0]+dx);
  offset[1]=f(offset[1]+dy);
  result|=2;
 }
 if(Math.abs(turn)>2){
  const duration=i16(key.durationWord);
  if(!duration)throw Error('Native101BE0 movement turn with zero duration');
  const rotation=f(f(degrees(turn)*step)/duration);
  if(rotation){
   model.heading=nativeWrapAngle(f(model.heading+rotation));
   result|=4;
  }
 }
 return result;
}

/** 024DD0 keeps the high byte as a mode and blends the three low bytes.
 * Changing mode with a nonzero source fades through zero. */
function blendSurface(target:number,source:number,amount:number){
 const targetMode=target>>>24,sourceMode=source>>>24;
 let output=(targetMode<<24)>>>0;
 for(let shift=0;shift<24;shift+=8){
  const a=(target>>>shift)&255,b=(source>>>shift)&255;
  let value:number;
  if(!source||sourceMode===targetMode)value=b+Math.trunc(f((a-b)*amount));
  else if(amount<.5){
   output=(output&0xffffff)|(sourceMode<<24);
   value=Math.trunc(f(b*f(1-f(amount*2))));
  }else value=Math.trunc(f(a*f(f(amount-.5)*2)));
  output|=(value&255)<<shift;
 }
 return output>>>0;
}

/** 023060 takes the current body position through BC5E0/FAE80/F8D00.
 * MAPS blend colors and timing already live in the common map owner. */
export function applyNativePlayerSurface(actor:NativePoolActor,globals:NativePlayerStartupGlobals,collision:NativeMapCollision|null,scratch:NativeFloorSample,delta:number){
 applyNativeActorSurface(actor,actor,globals,collision,scratch,delta);
 for(const attachment of actor.attachments){
  if(!attachment)continue;
  if(!attachment.model)throw Error('Native023060 attachment model unavailable');
  attachment.model.dword(140,actor.model!.u32(140));
 }
}
export function applyNativeActorSurface(actor:NativePoolActor,source:NativePoolActor,globals:NativePlayerStartupGlobals,collision:NativeMapCollision|null,scratch:NativeFloorSample,delta:number){
 const {model}=actor,body=source.physics;
 if(!model)throw Error('Native023060 actor model unavailable');
 let surface=-1;
 if(body){
  if(!collision)throw Error('NativeBC5E0/FAE80 active map collision unavailable');
  const [x,y,z]=body.position;
  const sample=collision.sampleFloor(x,y,z,0,false,scratch);
  const face=collision.faces[sample.polygon];
  if(sample.height<collision.noFloor){
   if(!face)throw Error('NativeFAE80 floor has no source polygon');
   const kind=face.mask>>>28;
   if(kind>=12&&kind<=14)surface=kind-12;
  }
 }
 let color=actor.u32(1376),ticks=actor.i16(1380),prior=actor.view.getInt8(1383);
 const duration=globals.readWord(0x7ec270,true);
 const target=(index:number)=>{
  if(index<0||index>2)throw Error('Native023060 surface color index unavailable');
  return globals.readDword(0x7ec264+4*index);
 };
 if(surface<0){
  color=0;
  if(ticks>0)ticks=Math.max(0,i16(ticks-delta));
 }else{
  const started=!!(actor.bytes[1382]&1);
  if(started&&prior!==-1&&prior!==surface){
   color=blendSurface(target(prior),color,f(ticks/duration));
   ticks=0;
  }
  if(started&&ticks<duration)ticks=i16(ticks+delta);
  if(!started||ticks>=duration){ticks=duration;color=0;}
  prior=surface;
 }
 actor.bytes[1382]|=1;
 let published:number;
 if(ticks>0)published=blendSurface(target(prior),color,f(ticks/duration));
 else if(surface>=0){published=target(prior);color=published;}
 else{published=color=0;prior=-1;}
 actor.dword(1376,color);
 actor.word(1380,ticks);
 actor.view.setInt8(1383,prior);
 model.dword(140,published);
}
