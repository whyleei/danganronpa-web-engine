import type {EventCameraRecord,SceneAnimationRecord} from './scene-data.ts';
import {NativeMotionBank,nativeMotionDurationFrames,restartNativeMotion,advanceNativeMotionChannel,type NativeMotionChannel,type NativeMotionTick} from './native-motion.ts';
import {publishNativeCameraLook,type NativeVector} from './native-camera.ts';
const f=Math.fround,add=(a:number,b:number)=>f(a+b),sub=(a:number,b:number)=>f(a-b),mul=(a:number,b:number)=>f(a*b),div=(a:number,b:number)=>f(a/b);
export function nativeEventAngleDelta(from:number,to:number){
 const pi=f(Math.PI),circle=f(Math.PI*2);
 let delta=sub(to,from);
 for(let i=0;i<16&&(delta>pi||delta<-pi);i++)delta=add(delta,delta>pi?-circle:circle);
 return delta;
}
/** 10BF20/10BAE0: native32-control-point cubic tables. Derivatives are stored
 * in the file; recomputing generic Catmull-Rom tangents changes the scene. */
export function sampleNativeEventCurve(data:Uint8Array,offset:number,components:2|3,time:number):number[]{
 const v=new DataView(data.buffer,data.byteOffset,data.byteLength),need=(p:number,n:number)=>{if(p<0||p+n>data.length)throw new Error('Native event curve outside source');};
 need(offset,132+components*256);const count=v.getInt16(offset+128,true);if(count<1||count>32||!Number.isFinite(time))throw new Error('Invalid native event curve count/time');time=f(time);
 const value=(p:number)=>{need(p,4);const n=v.getFloat32(p,true);if(!Number.isFinite(n))throw new Error('Nonfinite event curve');return n;};
 let lo=0,hi=count-1;while(lo<hi){const middle=Math.trunc((lo+hi)/2);if(time<=value(offset+middle*4))hi=middle;else lo=middle+1;}if(lo>0)lo--;
 const out:number[]=[];
 for(let axis=0;axis<components;axis++){
  const at=offset+132+axis*128;
  if(count===1)out.push(value(at));
  else if(count===2)out.push(add(mul(sub(value(at+4),value(at)),time),value(at)));
  else{
   const t0=value(offset+lo*4),dt=sub(value(offset+(lo+1)*4),t0);if(dt===0)throw new Error('Native event curve has zero interval');
   const x=sub(time,t0),a=value(at+lo*4),b=value(at+(lo+1)*4),derivatives=components*128,c=value(at+derivatives+lo*4),d=value(at+derivatives+(lo+1)*4);
   const linear=sub(div(sub(b,a),dt),mul(add(mul(c,2),d),dt));
   const cubic=mul(add(div(mul(sub(d,c),x),dt),mul(c,3)),x);
   out.push(add(mul(add(linear,cubic),x),a));
  }
 }return out;
}
/** 06BB40: state0 clears five outputs; state1 directly copies five floats;
 * state>=2 samples XYZ and two auxiliary channels at native offsets. */
export function sampleNativeEventTransform(data:Uint8Array,time:number):readonly[number,number,number,number,number]{
 if(data.length<2560)throw new Error('Native event transform outside source');const v=new DataView(data.buffer,data.byteOffset,data.byteLength),kind=data[752];
 if(!kind)return [0,0,0,0,0];if(kind===1){const out=Array.from({length:5},(_,i)=>v.getFloat32(80+i*4,true));if(!out.every(Number.isFinite))throw new Error('Nonfinite event transform');return out as [number,number,number,number,number];}
 return [...sampleNativeEventCurve(data,756,3,time),...sampleNativeEventCurve(data,1784,2,time)] as [number,number,number,number,number];
}
/** 074980→06F830/06F9F0. The caller supplies04ECD0's actual status/elapsed.
 * This is a camera-track callback, not the event owner/mode lifecycle. */
export function evaluateNativeEventCamera(record:EventCameraRecord,input:{flags:number;durationTicks:number;elapsedTicks:number}){
 if(!Number.isInteger(input.flags)||!Number.isInteger(input.durationTicks)||!Number.isInteger(input.elapsedTicks)||input.durationTicks<0)throw new Error('Explicit native camera event sample required');
 if(input.flags&9)return null;
 const ticks=Math.min(input.durationTicks,input.elapsedTicks+8);let t=input.durationTicks>0?div(ticks,input.durationTicks):0;if(t<=0)t=f(.00002);
 const kind=record.data[2561];
 if(kind===1)t=mul(t,t);else if(kind===2)t=sub(1,mul(sub(1,t),sub(1,t)));else if(kind===3)t=mul(sub(3,mul(t,2)),mul(t,t));else if(kind===4){const smooth=mul(sub(3,mul(t,2)),mul(t,t));t=sub(t,mul(sub(t,smooth),-1));}
 const values=sampleNativeEventTransform(record.data,t);
 return {kind:record.kind,position:values.slice(0,3) as [number,number,number],auxiliary:values.slice(3) as [number,number],time:t};
}

export type NativeEventCameraSample=NonNullable<ReturnType<typeof evaluateNativeEventCamera>>;
/** 2FCD38 points to a single zero-initialized staging view. 06F830 and
 * 06F9F0 replace their own fields before 075340/04F550 publishes the view. */
export class NativeEventCamera {
 private position:NativeVector=[0,0,0];
 private target:NativeVector=[0,0,0];
 private zoom=0;
 private readonly runtime:DataView;
 constructor(memory:Uint8Array){this.runtime=new DataView(memory.buffer,memory.byteOffset,memory.byteLength);}
 publish(position?:NativeEventCameraSample,target?:NativeEventCameraSample,elevation=0){
  if(position){this.position=position.position;this.zoom=position.auxiliary[1];}
  if(target)this.target=target.position;
  const readFloat=(address:number)=>this.runtime.getFloat32(address-0x760750,true);
  const float=(address:number,value:number)=>this.runtime.setFloat32(address-0x760750,value,true);
  float(0x802cbc,this.zoom);
  float(0x802cc0,0);
  for(let i=0;i<3;i++){
   float(0x802cc4+4*i,i===2?f(this.position[i]+elevation):this.position[i]);
   float(0x802cd0+4*i,i===2?f(this.target[i]+elevation):this.target[i]);
  }
  publishNativeCameraLook({readFloat,float});
 }
}

export type NativeEventModel={flags:number;channel:NativeMotionChannel;bank:NativeMotionBank;bankFlags:0|0x200|0x400};
/** 074735–0747B6 applies the selected clip and flags to a borrowed channel. */
export function applyNativeEventMotionChannel(data:Uint8Array,part:number,channel:NativeMotionChannel,input:{
 available:(clip:number)=>boolean;
 restart?:()=>void;
}){
 const v=new DataView(data.buffer,data.byteOffset,data.byteLength),flags=v.getUint32(2644,true),mask=v.getUint32(2624,true);
 const requested=v.getInt16(2630+2*part,true),clip=input.available(requested)?requested:0;
 channel.clip=clip;
 if(input.restart){
  restartNativeMotion(channel,clip);
  channel.flags&=~0x10;
  input.restart();
 }
 channel.flags=(channel.flags&~0x30)|(flags&0x10)|(mask&(1<<part)?0:0x20);
 return clip;
}
/** 0744E0 body/face/hair/accessory0/accessory1 selection. All five slots must
 * come from the actual actor graph. Null means a native null pointer, not an
 * excuse to discard an unimplemented body or gun attachment. */
export function applyNativeEventMotionSelection(record:SceneAnimationRecord,models:readonly (NativeEventModel|null)[],input:{restart:boolean;boneOverrideEnabled:boolean;clock:Pick<NativeMotionTick,'integerDelta'|'floatingDelta'>;boneOverride?:(data:Uint8Array)=>void}){
 if(record.type!=='OBJTYP_DSOCHR'||record.data.length!==2704||models.length!==5||models.some(m=>m===undefined))throw new Error('Explicit native DSOCHR actor graph required');
 const data=record.data;
 if(input.restart&&input.boneOverrideEnabled&&data[2672]){if(!input.boneOverride)throw new Error('Native DSOCHR bone override adapter missing');input.boneOverride(data);}
 const requests:{part:number;clip:number;restarted:boolean}[]=[];
 for(let part=0;part<5;part++){
  const model=models[part];if(model===null)continue;
  const clip=applyNativeEventMotionChannel(data,part,model.channel,{
   available:clip=>clip>=0&&nativeMotionDurationFrames(model.bank,clip)>0,
   restart:input.restart?()=>{model.flags|=0x30;advanceNativeMotionChannel(model.channel,model.bank,{...input.clock,modelFlags:model.flags,bankFlags:model.bankFlags});}:undefined
  });
  requests.push({part,clip,restarted:input.restart});
 }
 return requests;
}
