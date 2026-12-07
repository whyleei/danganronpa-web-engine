import type {LinInstruction} from '../formats/lin.ts';
import type {NativeCharacterResources,PreparedNativeEffect} from './native-character-preload.ts';
import type {NativeBpeRuntime} from './native-bpe-runtime.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';

const f=Math.fround;
/** 09E330 selects portrait (1), world (2), both (3), or off (time 0).
 * The high bits of the intensity byte are discarded by the native handler. */
export function executeNativeScriptShake(command:LinInstruction,g:NativePlayerStartupGlobals){
 if(command.opcode!==0x7020)return;
 const [mode,time,strength]=command.operands;
 g.dword(0x769dc4,mode);g.dword(0x769dc0,time*32);
 g.dword(0x769dc8,2*(strength&7)+2);
 g.byte(0x769dd4,Number(time>0));g.byte(0x769dd5,Number(time===255));
 return {yield:false};
}

/** The A3DB0 update precedes VM dispatch and portrait work. The shared
 * 1044B0 RNG is consumed twice only for the portrait-axis branch. */
export function advanceNativeScriptShake(g:NativePlayerStartupGlobals,delta:number,rng:NativeRandom){
 if(!g.readByte(0x769dd4))return;
 const ticks=g.readDword(0x769dc0,true);
 if(ticks>0&&!g.readByte(0x769dd5)){
  g.dword(0x769dc0,ticks-delta);
  if(ticks<=delta){g.byte(0x769dd4,0);return;}
 }
 const mode=g.readDword(0x769dc4),strength=g.readDword(0x769dc8);
 if(mode===1||mode===3){
  const radius=Math.min(8,strength);
  g.dword(0x769dcc,rng.inclusive(0,2*radius)-radius);
  g.dword(0x769dd0,rng.inclusive(0,2*radius)-radius);
 }
 if(mode===2||mode===3){
  g.dword(0x802d24,100);g.dword(0x802d28,100);
  g.float(0x802d1c,f(strength/100));
 }
}

export const NATIVE_SCREEN_SPARKS_ID=120;
/** 12A3C0/12A560 advance the ramp per post-effects update. Only the hold
 * duration uses the normalized time sample. */
export class NativeScreenDistortion{
 private transition?:{center:[number,number];spread:[number,number];samples:number;amount:number;peak:number;step:number;hold:number;elapsed:number;release:number;phase:1|2|3};
 start(center:[number,number],spread:[number,number],samples:number,attack:number,hold:number,release:number,peak:number){
  const amount=Math.trunc(this.transition?.amount??0);
  this.transition={center,spread,samples,amount,peak,step:f((peak-amount)/attack),hold,elapsed:0,release,phase:1};
 }
 advance(delta:number){
  const t=this.transition;
  if(!t)return;
  t.amount=f(t.amount+t.step);
  if(t.phase===1&&t.amount>=t.peak){t.amount=t.peak;t.step=0;t.phase=2;}
  else if(t.phase===2&&t.hold>0){
   t.elapsed=f(t.elapsed+delta);
   if(t.elapsed>=t.hold){t.step=-f(t.peak/t.release);t.phase=3;}
  }else if(t.phase===3&&t.amount<=0)this.transition=undefined;
 }
 get work(){
  const t=this.transition;
  if(t&&t.amount>=1)return {center:t.center,spread:t.spread,samples:t.samples,opacity:Math.trunc(t.amount)/255};
 }
}
export type NativeScreenDistortionWork=NonNullable<NativeScreenDistortion['work']>;
export class NativeScreenEffects<T>{
 private resources:NativeCharacterResources<T>;
 private particles:NativeBpeRuntime<T>;
 private emitter?:ReturnType<NativeBpeRuntime<T>['start']>;
 private amount=0;
 private delta=0;
 private frames=0;
 private phase=0;
 private widthPhase=0;
 private center=200;
 private width=200;
 private ambientShake=false;
 private preparing?:{command:LinInstruction;task:Promise<void>;error?:unknown};
 readonly levels=new Uint8Array(3);
 readonly distortion=new NativeScreenDistortion();
 constructor(resources:NativeCharacterResources<T>,particles:NativeBpeRuntime<T>){this.resources=resources;this.particles=particles;}
 get remainingFrames(){return this.frames;}
 /** 12A1E0 snapshots the current intensity before the queue clears it. */
 get active(){return this.amount>0;}
 ensurePrepared():void|Promise<void>{
  const resource=this.resources.effects.get(NATIVE_SCREEN_SPARKS_ID);
  if(resource){this.particles.prepare(resource);return;}
  return this.resources.effect(NATIVE_SCREEN_SPARKS_ID).then(()=>{
   const loaded=this.resources.effects.get(NATIVE_SCREEN_SPARKS_ID);
   if(!loaded)throw Error('Native 12A660 spark recipe unavailable');
   this.particles.prepare(loaded);
  });
 }
 async settled(){await this.preparing?.task;}
 /** 0863D0/085C00 reset on normal mode entry and exit. Pending 124B80
  * shake samples still age on the existing timer. */
 clearAmbientShake(){this.ambientShake=false;}
 /** 085F30 runs after the ordinary mode's phase 5. B4440 publishes a new
  * shake only near expiry, then the same RNG nudges the shared eye/target. */
 advanceAmbientShake(g:NativePlayerStartupGlobals,rng:NativeRandom){
  if(!this.ambientShake||g.readWord(0x802be8)||g.readByte(0x802be7))return;
  let ticks=g.readDword(0x802d24,true);
  if(ticks<128){
   ticks=32*rng.inclusive(30,60);
   const frequency=f(rng.float(.7,1)*f(.8));
   const amplitude=rng.float(.01,.02);
   g.float(0x802d20,frequency);g.float(0x802d1c,amplitude);
   g.dword(0x802d24,ticks);g.dword(0x802d28,ticks);
  }
  if(!ticks)return;
  const heading=f(g.readFloat(0x802cdc)+f(Math.PI/2));
  const distance=f(rng.float(-.1,.1)*.5);
  const x=f(f(Math.cos(heading))*distance),y=f(f(Math.sin(heading))*distance);
  for(const [at,shift] of [[0x802cc4,x],[0x802cc8,y],[0x802cd0,x],[0x802cd4,y]])
   g.float(at,f(g.readFloat(at)+shift));
 }
 /** 09FAD7 -> 12A200. The native handler does not wait on the color ramp.
  * Keep the VM at its current command only while the provider prepares BPE. */
 execute(command:LinInstruction){
  const bytes=command.operands;
  if(command.opcode!==0x7030||bytes[0]!==0)return;
  if(bytes[1]===0x1e){this.ambientShake=!!(bytes[2]|bytes[3]);return {yield:false};}
  if(bytes[1]!==0x28)return;
  const resource=this.resources.effects.get(NATIVE_SCREEN_SPARKS_ID),enabled=!!(bytes[2]|bytes[3]);
  if(enabled&&!resource){
   const p=this.preparing;
   if(p&&p.command.offset!==command.offset)throw Error('Native screen effect command changed during preparation');
   if(p?.error)throw p.error;
   if(!p){
    const job:{command:LinInstruction;task:Promise<void>;error?:unknown}={command,task:this.resources.effect(NATIVE_SCREEN_SPARKS_ID)};
    this.preparing=job;
    job.task=job.task.catch(error=>{job.error=error??Error('Native screen effect preparation failed');});
   }
   return {yield:true,nextOffset:command.offset};
  }
  if(resource)this.particles.prepare(resource);
  this.preparing=undefined;
  this.transition((bytes[4]<<8|bytes[5])<<16>>16||1,enabled);
  return {yield:false};
 }
 transition(frames:number,enabled:boolean){
  this.frames=frames;
  this.delta=f(f(Number(enabled)-this.amount)/frames);
 }
 /** 12A660 advances once after FD470/FD920. Restart the origin lease after
  * BB310 clears the pool. The ramp is root-owned and survives that reset. */
 advance(eye:readonly [number,number,number],yaw:number,floor:(x:number,y:number,z:number)=>number){
  if(this.frames>0){this.frames--;this.amount=f(this.amount+this.delta);}
  if(this.amount<=f(.004)){
   this.levels.fill(0);this.amount=this.phase=this.widthPhase=0;
   this.emitter?.stop();
   if(!this.emitter?.alive())this.emitter=undefined;
   return;
  }
  this.amount=Math.min(1,this.amount);
  this.phase=f(this.phase+f(.05));this.widthPhase=f(this.widthPhase+f(.2));
  this.center=200+Math.trunc(f(f(f(Math.sin(this.phase))-.5)*48));
  this.width=200+Math.trunc(f(f(f(Math.sin(this.widthPhase))-.5)*32));
  this.levels[0]=Math.trunc(f(110*this.amount));
  this.levels[1]=Math.trunc(f(48*this.amount));
  this.levels[2]=Math.trunc(f(128*this.amount));
  const x=f(eye[0]+f(4*f(Math.cos(yaw)))),y=f(eye[1]+f(4*f(Math.sin(yaw))));
  const position:[number,number,number]=[x,y,floor(x,y,eye[2])];
  if(!this.emitter?.alive()){
   const resource:PreparedNativeEffect<T>|undefined=this.resources.effects.get(NATIVE_SCREEN_SPARKS_ID);
   if(!resource)throw Error('Native 12A660 spark recipe unavailable');
   this.emitter=this.particles.start(resource,position);
  }else this.emitter.move(position);
 }
 /** 124660 supplies three contiguous screen-space bands before the ordinary
  * framebuffer fade. 30A500..520 contain red for all three bands. */
 bands(height=544){
  if(!this.levels.some(Boolean))return [];
  const top=Math.max(0,this.center-Math.ceil(this.width/2)),bottom=Math.min(height,this.center+Math.floor(this.width/2));
  const alpha=(i:number)=>Math.min(255,2*this.levels[i])/255;
  return [{from:0,to:top,alpha:alpha(0)},{from:top,to:bottom,alpha:alpha(1)},
   {from:bottom,to:height,alpha:alpha(2)}].filter(band=>band.to>band.from);
 }
}
