import type {PreparedNativeEffect} from './native-character-preload.ts';
import type {NativeRandom} from './native-random.ts';
import type {NativeParticleResetState} from './native-scene-lifecycle.ts';
import {nativeEventAngleDelta} from './native-event-animation.ts';
import {normalizeNativeCameraAngle,projectNativeScreenPoint,type NativeScreenProjection} from './native-camera.ts';

type Point=[number,number,number];
type Range=[number,number];
type Axis={mode:number;initial:Range;acceleration:Range;bounce:number;fallGravity:number;orbit?:[Range,Range,Range];swing?:[Range,Range,Range,Range];returnAcceleration?:Range;
 directed?:{target:Range;rise:Range}};
type Key={time:number;angle:number;scale:Range;color:number[];batchParameters:Range};
type AtlasFrame={rect:[number,number,number,number];size:Range;blend:number;layer:number};
type SpriteKey={frame:AtlasFrame;duration:number};
type Track={axes:Axis[];interval:Range;life:Range;motionLife:Range;count:Range;offset:Range[];delay:Range;clampFloor:boolean;sampleFloor:boolean;
 duration:Range;burstScale:Range;windScale:Range;channels:SpriteKey[][];textureSlot:number;loop:boolean;wind:boolean;followPosition:boolean;followHeading:boolean;trail:boolean;randomRoll:boolean;alignTravel:boolean;groundPlane:boolean;tintRgb:boolean;keys:Key[]};
type EmitterTrack={track:Track;cooldown:number;duration:number;delay:number;position:Point;heading:number};
type Emitter<T>={position:Point;heading:number;size:number;tracks:EmitterTrack[];
 resource:PreparedNativeEffect<T>;stopped:boolean;particles:number;tailTicks:number};
type Particle<T>={emitter:Emitter<T>;emission:EmitterTrack;position:Point;origin:Point;heading:number;distance:Point;direction:Point;velocity:Point;acceleration:Point;orbit?:Point[];
 swing?:[number,number,number,number][];remaining:number;lifetime:number;motionRemaining:number;channel:SpriteKey[];frame:number;frameTicks:number;angle:number;scale:number;windScale:number;
 followOffset?:Point;travel?:{previous:Point;roll:number};frozenFrame?:boolean;rise?:Range;cameraRadius:number};
export type NativeEmitterHandle={move:(position:Point,heading?:number,size?:number)=>void;stop:()=>void;alive:()=>boolean;cancelBeforeUpdate:()=>void};
export type NativeParticleSprite<T>={texture:T;position:Point;angle:number;scale:Range;color:number[];
 atlas:AtlasFrame['rect'];blend:number;layer:number;batchParameters:number;groundPlane?:boolean};
export const NATIVE_PARTICLE_CAPACITY=1024;
export type NativeParticleCamera=NativeScreenProjection;
type ParticleWorld={readonly yaw:number;floor:(x:number,y:number,z:number)=>number};

const f=Math.fround;
const defaultHeading=f(-Math.PI/2);
function copyEmitterPosition([x,y,z]:Point):Point{
 const point:Point=[f(x),f(y),f(z)];
 if(!point.every(Number.isFinite))throw Error('Native BPE nonfinite emitter position');
 return point;
}
const checked=(range:Range)=>{if(range.some(n=>!Number.isFinite(n)))throw Error('Native BPE invalid parameter range');return range;};
/** FF9B0 rotates the randomized origin. FF17E uses the same polar operation
 * for displacement relative to that origin when preparing a sprite. */
function rotateParticleOffset(x:number,y:number,heading:number):Range{
 if(heading===defaultHeading)return [x,y];
 const distance=f(Math.sqrt(f(f(x*x)+f(y*y))));
 const angle=f(f(heading+f(Math.PI/2))+(x===y?0:f(Math.atan2(y,x))));
 return [f(f(Math.cos(angle))*distance),f(f(Math.sin(angle))*distance)];
}
function presentationPoint(position:Point,origin:Point,heading:number):Point{
 if(heading===defaultHeading)return [...position];
 const [x,y]=rotateParticleOffset(f(position[0]-origin[0]),f(position[1]-origin[1]),heading);
 return [f(origin[0]+x),f(origin[1]+y),position[2]];
}

/** 11F560 appends compatible adjacent sprites to a batch. 124B00 visits
 * buckets in order and consumes the most recently inserted batch first. */
export function nativeParticleBatches<T>(sprites:readonly NativeParticleSprite<T>[]){
 const batches:{start:number;end:number;layer:number}[]=[];
 let start=0;
 for(let i=1;i<=sprites.length;i++){
  const first=sprites[start],next=sprites[i];
  if(next&&next.texture===first.texture&&next.blend===first.blend&&next.batchParameters===first.batchParameters)continue;
  batches.push({start,end:i,layer:first.layer});
  start=i;
 }
 batches.sort((a,b)=>a.layer-b.layer||b.start-a.start);
 return batches;
}

export function orderNativeParticleSprites<T>(sprites:readonly NativeParticleSprite<T>[]){
 if(sprites.length<2)return sprites;
 const ordered:NativeParticleSprite<T>[]=[];
 for(const {start,end} of nativeParticleBatches(sprites))for(let i=start;i<end;i++)ordered.push(sprites[i]);
 return ordered;
}

/** FD170/FD470/FF9B0/FD920 and FE6B0's keyed world sprites. The supported
 * packet uses axial movement, timed SPA atlas keys,
 * and percent-of-life rotation/size/RGBA keys. Other recipes fail before
 * the emitter is registered with the shared world pool. */
export function nativeBpeSpriteTracks<T>(resource:PreparedNativeEffect<T>):Track[]{
 return resource.effect.emitters.map((bytes,textureSlot)=>{
  // 06AE70 → FD170 installs one PTCL64 texture per emitter. FE6B0
  // reads that binding before looking up the animated SPA rectangle.
  if(resource.textures[textureSlot]===undefined)throw Error('Native BPE emitter texture binding unavailable');
  const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  const float=(at:number)=>v.getFloat32(at,true);
  const spread=(at:number,scale:number):Range=>{
   const range:Range=[f(float(at)*scale),f(f(float(at)+float(at+4))*scale)];
   if(!range.every(Number.isFinite))throw Error('Native BPE invalid axis values');
   return range;
  };
  const axes=Array.from({length:3},(_,axis)=>{
   const at=4+axis*48,mode=v.getUint32(at,true);
   if(![0,1,2,3,4,6,7,8].includes(mode)&&!(axis===2&&mode===5))throw Error('Native BPE unsupported axial mode '+mode);
   return {mode,initial:spread(at+8,.001),acceleration:spread(at+16,.001),
    bounce:f(float(at+24)*.01),fallGravity:f(float(at+32)*.001),
    orbit:mode===6?[spread(at+24,.001),spread(at+32,.001),spread(at+40,.001)] as [Range,Range,Range]:undefined,
    swing:mode===3||mode===4?[spread(at+16,.001),spread(at+24,.001),spread(at+32,.001),spread(at+40,.001)] as [Range,Range,Range,Range]:undefined,
    returnAcceleration:mode===7?spread(at+24,.001):undefined,
    directed:mode===1?{target:checked([float(at+24),float(at+28)]),rise:checked([float(at+32),float(at+36)])}:undefined};
  });
  const flags=v.getUint32(176,true);
  if(flags&~0x1def)throw Error(`Native BPE unsupported world sprite packet 0x${flags.toString(16)}`);
  const animation=resource.effect.animations[v.getUint16(2,true)];
  const channels=Array.from({length:bytes[175]+1},(_,i)=>{
   const channel=bytes[161]+i;
   const count=animation?.counts[channel];
   if(!count||count>127)throw Error('Native BPE unsupported SPA channel');
   const key=animation.keys[channel],data=new DataView(key.buffer,key.byteOffset,key.byteLength);
   return Array.from({length:count},(_,index):SpriteKey=>{
    const row=index*24,at=data.getUint16(row,true)*8,duration=data.getUint16(row+2,true)*32;
    const frame=animation.timing.subarray(at,at+8);
    if(frame.length!==8||!frame[2]||!frame[3]||frame[6]>3||
       duration>32767)throw Error('Native BPE unsupported SPA frame');
    // FE91B–FE987 crops the UVs by one texel. FF11C adds the SPA key's
    // bucket offset to the emitter's base bucket, independently of the atlas frame.
    return {duration,frame:{rect:[frame[0]+1,frame[1]+1,frame[2]-2,frame[3]-2],size:[frame[2],frame[3]],blend:frame[6],layer:key[row+18]}};
   });
  });
  const keys:Key[]=[];
  for(let i=0;i<8;i++){
   const at=204+i*32,time=bytes[at],angle=float(at+4),scale:[number,number]=[float(at+8),float(at+12)];
   const color=Array.from({length:4},(_,c)=>float(at+16+c*4));
   if(time>100||time<=(keys.at(-1)?.time??-1)||![angle,...scale,...color].every(Number.isFinite))throw Error('Native BPE invalid sprite keys');
   keys.push({time,angle,scale,color,batchParameters:[bytes[at+2],bytes[at+3]]});
   if(time===100)break;
  }
  if(keys[0].time!==0||keys.at(-1)?.time!==100)throw Error('Native BPE sprite keys incomplete');
  const range=(base:number,spread:number):Range=>[base,base+spread],u16=(at:number)=>v.getUint16(at,true);
  const interval=range(u16(150),u16(164)),life=range(u16(154),u16(168)),motionLife=range(u16(156),u16(170)),count=range(bytes[158],bytes[172]);
  if(!life[0]||life[1]>1023||motionLife[1]>1023||count[1]>64||(!count[0]&&axes.some(axis=>axis.mode===6)))
   throw Error('Native BPE sprite lifetime/count outside supported range');
  return {axes,interval,life,motionLife,count,clampFloor:!!(flags&4),sampleFloor:!!(flags&8),
   offset:[180,188,196].map(at=>checked([f(float(at)*.01),f(float(at+4)*.01)])),
   delay:range(u16(152),u16(166)),duration:range(u16(148),u16(162)),
   burstScale:[bytes[159],bytes[159]+bytes[173]],windScale:[bytes[160],bytes[174]],channels,textureSlot,loop:!!(flags&1),wind:!!(flags&2),
   followPosition:!!(flags&0x20),followHeading:!!(flags&0x40),trail:!!(flags&0x80),randomRoll:!!(flags&0x800),
   alignTravel:!!(flags&0x1000),groundPlane:!!(flags&0x400),tintRgb:!!(flags&0x100),keys};
 });
}

export class NativeBpeRuntime<T>{
 // 06B280 allocates the native emitter and particle capacities together.
 readonly pools:NativeParticleResetState={emitterCapacity:256,emitterFlags:new Uint8Array(256),emitters:new Uint8Array(256*640),
  emitterCount:0,particleCapacity:NATIVE_PARTICLE_CAPACITY,particleBits:new Uint32Array(NATIVE_PARTICLE_CAPACITY/32),particleWords:new Uint16Array(NATIVE_PARTICLE_CAPACITY),particleCount:0,
  configuration0:0,configuration1:0,resetWork:()=>{this.emitters.fill(undefined);this.particles.fill(undefined);}};
 private readonly emitters=new Array<Emitter<T>|undefined>(256);
 private readonly particles=new Array<Particle<T>|undefined>(NATIVE_PARTICLE_CAPACITY);
 private readonly recipes=new WeakMap<PreparedNativeEffect<T>,Track[]>();
 private emitterCursor=0;
 private trailTicks=0;
 private rng:NativeRandom;
 constructor(rng:NativeRandom){this.rng=rng;}
 get remainingTrailTicks(){return this.trailTicks;}
 uses(resource:PreparedNativeEffect<T>){
  return this.emitters.some(emitter=>emitter?.resource===resource)||this.particles.some(particle=>particle?.emitter.resource===resource);
 }
 /** FD840/FD430 gate existing emitters. Their already-spawned particles
  * retain their independent lifetime and animation in FD920. */
 pauseExistingEmitters(paused:boolean){
  const {emitters,emitterFlags}=this.pools;
  for(let slot=0;slot<this.emitters.length;slot++){
   if(!emitterFlags[slot])continue;
   const flags=slot*640+632;
   if(!paused)emitters[flags]&=~2;
   else if(!(emitters[flags]&0x40))emitters[flags]|=2;
  }
 }
 private removeEmitter(slot:number){
  this.emitters[slot]=undefined;
  this.pools.emitterFlags[slot]=0;
  this.pools.emitters[slot*640+632]=0;
  this.pools.emitterCount--;
 }
 /** BBE10 evicts temporary resources before clearing the particle pool.
  * During a web transition the eviction and final reset can be split by IO. */
 retire(resource:PreparedNativeEffect<T>){
  for(const [i,emitter] of this.emitters.entries())if(emitter?.resource===resource){
   this.removeEmitter(i);
  }
  for(const [slot,particle] of this.particles.entries())if(particle?.emitter.resource===resource){
   this.particles[slot]=undefined;this.pools.particleBits[slot>>>5]&=~(1<<(slot&31));
  }
  let count=0;
  for(let i=0;i<this.pools.particleCount;i++){
   const slot=this.pools.particleWords[i];
   if(this.particles[slot])this.pools.particleWords[count++]=slot;
  }
  this.pools.particleWords.fill(0,count,this.pools.particleCount);
  this.pools.particleCount=count;
 }
 prepare(resource:PreparedNativeEffect<T>){if(!this.recipes.has(resource))this.recipes.set(resource,nativeBpeSpriteTracks(resource));}
 start(resource:PreparedNativeEffect<T>,position:Point,heading=defaultHeading,size=1):NativeEmitterHandle|undefined{
  // FD120 → FD890 copies the sample into the emitter record.
  const origin=copyEmitterPosition(position);
  if(!Number.isFinite(f(heading))||!Number.isFinite(f(size)))throw Error('Native BPE nonfinite emitter transform');
  this.prepare(resource);
  const flags=this.pools.emitterFlags;
  let slot=flags.indexOf(0,this.emitterCursor);
  if(slot<0&&this.emitterCursor)slot=flags.indexOf(0);
  if(slot<0)return undefined;
  const tracks=this.recipes.get(resource)!.map<EmitterTrack>(track=>({track,position:[...origin],heading:f(heading),delay:32*this.rng.inclusive(...track.delay),
   cooldown:0,duration:32*this.rng.inclusive(...track.duration)}));
  const emitter:Emitter<T>={position:origin,heading:f(heading),size:f(size),tracks,resource,stopped:false,particles:0,tailTicks:0};
  // FD170 increments the scan origin, independent of the slot it found.
  this.emitterCursor=(this.emitterCursor+1)%flags.length;
  this.emitters[slot]=emitter;flags[slot]=1;this.pools.emitterCount++;
  return {move:(next:Point,heading?:number,size?:number)=>{
   if(this.emitters[slot]!==emitter)return;
   const yaw=heading===undefined?emitter.heading:f(heading);
   const scale=size===undefined?emitter.size:f(size);
   if(!Number.isFinite(yaw)||!Number.isFinite(scale))throw Error('Native BPE nonfinite emitter transform');
   emitter.position=copyEmitterPosition(next); // 06B370 → FD890
   emitter.heading=yaw;emitter.size=scale;
  },
   stop:()=>{
    if(this.emitters[slot]!==emitter)return;
    emitter.stopped=true;
    // FD720 extends the remaining slot lifetime to at least 100 frames.
    emitter.tailTicks=Math.max(emitter.tailTicks,3200);
   },
   cancelBeforeUpdate:()=>{
    if(this.emitters[slot]!==emitter)return;
    if(emitter.particles)throw Error('Cannot cancel an emitter after its particles were published');
    this.removeEmitter(slot);
   },
   alive:()=>this.emitters[slot]===emitter};
 }
 private value([low,high]:Range){return f(low+f(f(f(high-low)*f(this.rng.nextUint32()))*f(2**-32)));}
 private burst(emitter:Emitter<T>,emission:EmitterTrack,count:number,scale:number){
  // FF9B0 visits the first free particle before checking the decremented count.
  const {track,position:source,heading}=emission;
  count=Math.max(1,count);
  const burstCount=count;
  let longestLife=0;
  for(let slot=0;count>0&&slot<this.particles.length;slot++){
   if(this.particles[slot])continue;
   const lifetime=32*this.rng.inclusive(...track.life),motionRemaining=32*this.rng.inclusive(...track.motionLife);
   longestLife=Math.max(longestLife,lifetime);
   const offset=track.offset.map(range=>this.value(range)) as Point;
   if(heading!==defaultHeading)[offset[0],offset[1]]=rotateParticleOffset(offset[0],offset[1],heading);
   const point=source.map((n,i)=>f(n+offset[i])) as Point;
   const position=[...point] as Point;
   const windScale=f(this.value(track.windScale)*f(.01));
   const channel=track.channels[this.rng.inclusive(0,track.channels.length-1)];
   const angle=track.randomRoll?this.value([-f(Math.PI),f(Math.PI)]):0;
   const velocity=[0,0,0] as Point,acceleration=[0,0,0] as Point,direction=[1,1,1] as Point,distance=[0,0,0] as Point;
   let orbit:Point[]|undefined,swing:[number,number,number,number][]|undefined,rise:Range|undefined;
   for(let i=0;i<3;i++){
    const axis=track.axes[i];
    if(axis.mode===2)direction[i]=f(Math.cos(this.value([-f(Math.PI),f(Math.PI)])));
    if(axis.mode===8&&i===0)direction[i]=this.value([-f(Math.PI),f(Math.PI)]);
    velocity[i]=axis.initial[0]===axis.initial[1]?f(axis.initial[0]*scale):this.value(axis.initial);
    if(axis.mode===8&&i===0)continue;
    if(axis.returnAcceleration){
     // FF9B0@100839: sample the signed displacement even for a fixed extent.
     const start=direction[i]=this.value([-velocity[i],velocity[i]]);
     const towardOrigin=f(-start*scale);
     const [speedMin,speedMax]=axis.acceleration,[accelMin,accelMax]=axis.returnAcceleration;
     velocity[i]=f(towardOrigin*(speedMin===speedMax?speedMin:this.value(axis.acceleration)));
     acceleration[i]=f(towardOrigin*(accelMin===accelMax?accelMin:this.value(axis.returnAcceleration)));
     distance[i]=Math.abs(towardOrigin);
     position[i]=f(point[i]+start);
     continue;
    }
    if(axis.swing){
     swing??=[];
     swing[i]=axis.swing.map(r=>r[0]===r[1]?f(r[0]*scale):this.value(r)) as [number,number,number,number];
     direction[i]=0;
    }else acceleration[i]=axis.acceleration[0]===axis.acceleration[1]?f(axis.acceleration[0]*scale):this.value(axis.acceleration);
    if(axis.directed){
     // FF9B0@100006 samples endpoint values before adding the track origin.
     direction[i]=f(f(this.value(axis.directed.target)+source[i])*scale);
     if(i===2)rise=axis.directed.rise.map(value=>f(value*scale)) as Range;
    }
    if(axis.orbit){
     orbit??=[];
     orbit[i]=axis.orbit.map(r=>r[0]===r[1]?f(r[0]*scale):this.value(r)) as Point;
     direction[i]=f(f(f(2*Math.PI)/burstCount)*count);
     distance[i]=acceleration[i];
    }
   }
   this.particles[slot]={emitter,emission,position,origin:point,heading,distance,direction,velocity,acceleration,orbit,swing,
    lifetime,remaining:lifetime,motionRemaining,channel,frame:0,frameTicks:channel[0].duration,angle,scale,windScale,rise,
    cameraRadius:track.axes[1].mode===8?velocity[1]:0,
    followOffset:track.followPosition?offset:undefined,travel:track.alignTravel?{previous:presentationPoint(position,point,heading),roll:angle}:undefined};
   this.pools.particleBits[slot>>>5]|=1<<(slot&31);
   emitter.particles++;count--;
  }
  return longestLife;
 }
 advanceEmitters(delta:number){
  if(!this.pools.emitterCount)return;
  for(let i=0;i<this.emitters.length;i++){
   const e=this.emitters[i];
   if(!e||this.pools.emitters[i*640+632]&2)continue;
   if(!e.stopped){
    for(const time of e.tracks){
     if(time.delay){time.delay=Math.max(0,time.delay-delta);continue;}
     if(!time.track.loop&&time.duration<0)continue;
     // FD470 publishes per-track position, heading and floor before its burst check.
     for(let axis=0;axis<3;axis++)time.position[axis]=e.position[axis];
     time.heading=e.heading;
     time.cooldown-=delta;
     if(time.cooldown<0){
      time.cooldown=32*this.rng.inclusive(...time.track.interval);
      const count=this.rng.inclusive(...time.track.count),scale=f(f(this.value(time.track.burstScale)*f(.01))*e.size);
      e.tailTicks=Math.max(e.tailTicks,this.burst(e,time,count,scale));
     }
     time.duration-=delta;
    }
   }
   // FD470 starts the tail countdown on the tick that disables the final
   // track. FF9B0 reports the longest sampled lifetime when it emits a burst.
   // An early floor hit can kill a particle without releasing the emitter.
   if(e.stopped||e.tracks.every(t=>!t.track.loop&&t.duration<0)){
    e.tailTicks-=delta;
    if(e.tailTicks<=0)this.removeEmitter(i);
   }
  }
 }
 /** FD920 reserves the next available trail slot in the same particle pool. */
 private copyTrail(p:Particle<T>,firstSlot:number){
  const bits=this.pools.particleBits;
  for(let slot=firstSlot;slot<this.particles.length;slot++){
   const word=slot>>>5,bit=slot&31;
   if(!bit&&bits[word]){slot+=32;continue;}
   if(bits[word]&(1<<bit))continue;
   this.particles[slot]={...p,position:[...p.position],origin:[...p.origin],
    travel:p.travel&&{...p.travel},motionRemaining:0,frozenFrame:true};
   bits[word]|=1<<bit;
   p.emitter.particles++;
   return true;
  }
  return false;
 }
 advanceParticles(delta:number,scale:number,wind:Point=[0,0,0],world?:ParticleWorld){
  const trailDue=this.trailTicks<=delta;
  this.trailTicks=trailDue?320:this.trailTicks-delta;
  this.pools.particleWords.fill(0);
  let count=0,firstHole=0,seenHole=false;
  if(this.pools.emitterCount||this.pools.particleBits.some(Boolean))for(let i=0;i<this.particles.length;i++){
   const p=this.particles[i];
   if(!p){if(!seenHole){firstHole=i;seenHole=true;}continue;}
   const {position:source,heading,track}=p.emission;
   if(!p.frozenFrame){
    p.frameTicks-=delta;
    if(p.frameTicks<=0){
     p.frame=(p.frame+1)%p.channel.length;
     p.frameTicks=p.channel[p.frame].duration;
    }
   }
   p.remaining-=delta;
   // FD920 subtracts the movement timer after SPA/lifetime updates. At zero,
   // the sprite stays visible and keeps aging while its transform is held.
   p.motionRemaining=Math.max(0,p.motionRemaining-delta);
   const moving=p.motionRemaining>0;
   if(p.remaining>0&&moving){
    // FD920 reloads origin and heading independently. The spawn offset and
    // accumulated axial movement survive when the emitter moves.
    if(p.followOffset)for(let axis=0;axis<3;axis++){
     const origin=f(source[axis]+p.followOffset[axis]);
     p.position[axis]=f(origin+f(p.position[axis]-p.origin[axis]));
     p.origin[axis]=origin;
    }
    if(track.followHeading)p.heading=heading;
    // FD920 starts at the earliest remembered vacancy, even behind this particle.
    if(trailDue&&track.trail&&this.copyTrail(p,Math.max(0,firstHole)))firstHole=-1;
    if(p.travel)p.travel.previous=presentationPoint(p.position,p.origin,p.heading);
   }
   for(let axis=0;p.remaining>0&&moving&&axis<3;axis++){
    const motion=track.axes[axis],v=p.velocity[axis],a=p.acceleration[axis];
    const drift=track.wind?f(f(wind[axis]*10)*p.windScale):0;
    // FDFA7/FE374 apply wind per update. The wave and distance modes
    // move their base, while linear and finite-travel modes move the offset.
    if(drift&&(motion.mode===2||motion.mode===3||motion.mode===4||motion.mode===6))
     p.origin[axis]=f(p.origin[axis]+drift);
    if(motion.mode===0){p.position[axis]=f(p.position[axis]+f(v*scale));p.velocity[axis]=f(v+f(a*scale));}
    if(motion.mode===1){
     p.velocity[axis]=f(v+f(a*scale));
     p.position[axis]=f(p.position[axis]+f(f(p.velocity[axis]*p.direction[axis])*scale));
     if(axis===2){
      const [base,spread]=p.rise!;
      const step=spread===0?f(base*.001):this.value([f(base*.001),f(f(base+spread)*.001)]);
      p.position[axis]=f(p.position[axis]+step);
     }
    }
    if(motion.mode===2){
     p.velocity[axis]=f(v+f(a*scale));
     p.distance[axis]=f(p.distance[axis]+f(p.velocity[axis]*scale));
     p.position[axis]=f(p.origin[axis]+f(p.distance[axis]*p.direction[axis]));
    }
    if(motion.mode===3||motion.mode===4){
     const swing=p.swing![axis],angularVelocity=swing[2];
     swing[0]=f(swing[0]+f(swing[1]*scale));
     swing[2]=f(angularVelocity+f(swing[3]*scale));
     const phase=p.direction[axis]=nativeEventAngleDelta(0,f(p.direction[axis]+f(angularVelocity*scale)));
     const wave=motion.mode===3?Math.sin(phase):Math.cos(phase);
     p.position[axis]=f(p.origin[axis]+f(f(wave)*f(v+swing[0])));
    }
    if(motion.mode===5){
     p.position[axis]=f(p.position[axis]+f(v*scale));
     p.velocity[axis]=f(v-f(a*scale));
     if(p.velocity[axis]<0)p.velocity[axis]=f(p.velocity[axis]-f(f(motion.fallGravity*p.scale)*scale));
     const floor=source[2];
     if(p.position[axis]<floor){
      p.position[axis]=floor;
      if(motion.bounce===0)p.remaining=0;
      else p.velocity[axis]=f(-motion.bounce*p.velocity[axis]);
     }
    }
    if(motion.mode===6){
     const spin=p.orbit![axis];
     p.distance[axis]=f(p.distance[axis]+f(spin[0]*scale));
     p.direction[axis]=nativeEventAngleDelta(0,f(p.direction[axis]+f(spin[1]*scale)));
     spin[1]=f(spin[1]+f(spin[2]*scale));
     const trig=axis===0?Math.cos(p.direction[axis]):Math.sin(p.direction[axis]);
     p.position[axis]=f(p.origin[axis]+f(f(trig)*f(v+p.distance[axis])));
    }
    if(motion.mode===7){
     // FD920@FE2FB integrates the local offset, then consumes travel budget.
     p.velocity[axis]=f(v+f(a*scale));
     const step=f(p.velocity[axis]*scale);
     p.distance[axis]=f(p.distance[axis]-Math.abs(step));
     if(p.distance[axis]<=0)p.remaining=0;
     else{
      p.direction[axis]=f(f(p.direction[axis]+step)+drift);
      p.position[axis]=f(p.origin[axis]+p.direction[axis]);
     }
    }
    if(motion.mode===8){
     if(axis===2){
      // FE43D integrates vertical motion then applies the track or sampled floor.
      p.velocity[axis]=f(v-f(a*scale));
      p.position[axis]=f(p.position[axis]+f(f(v*scale)*scale));
      let floor=source[2];
      if(track.sampleFloor){
       if(!world)throw Error('Native FE49A particle floor owner unavailable');
       floor=world.floor(f(p.position[0]-p.origin[0]),f(p.position[1]-p.origin[1]),f(p.position[2]-p.origin[2]));
      }
      if(floor>p.position[axis]){
       if(track.clampFloor)p.position[axis]=floor;
       else p.remaining=0;
      }
     }else{
      if(!world)throw Error('Native FE39D particle camera owner unavailable');
      const heading=f(world.yaw+f(Math.PI/2));
      if(axis===0){
       p.direction[0]=nativeEventAngleDelta(0,f(p.direction[0]+f(v*scale)));
       const radius=f(f(f(Math.cos(p.direction[0]))*p.cameraRadius)*scale);
       p.position[0]=f(p.origin[0]+f(f(Math.cos(heading))*radius));
      }else{
       p.velocity[1]=f(v+f(a*scale));
       // FE3F4 copies the original radius into Y's projection field.
       const radius=track.axes[0].mode===8?p.cameraRadius:0;
       p.position[1]=f(p.origin[1]+f(f(Math.sin(heading))*radius));
      }
     }
     if(drift){
      p.origin[axis]=f(p.origin[axis]+drift);
      p.position[axis]=f(p.position[axis]+drift);
     }
    }
    if(drift&&(motion.mode===0||motion.mode===1||motion.mode===5))p.position[axis]=f(p.position[axis]+drift);
   }
   if(p.remaining<=0){p.emitter.particles--;this.particles[i]=undefined;this.pools.particleBits[i>>>5]&=~(1<<(i&31));}
   else this.pools.particleWords[count++]=i;
  }
  this.pools.particleCount=count;
 }
 sprites(camera?:NativeParticleCamera,tint?:Point):NativeParticleSprite<T>[]{
  const result:NativeParticleSprite<T>[]=[];
  for(let i=0;i<this.pools.particleCount;i++){
   const particle=this.particles[this.pools.particleWords[i]]!;
   const {position,emission:{track}}=particle;
   // FD920 and FE6B0 use an integer percentage before interpolating the key.
   const t=Math.trunc((particle.lifetime-particle.remaining)*100/particle.lifetime);
   const {frame}=particle.channel[particle.frame];
   const next=track.keys.findIndex(key=>key.time>t);
   const [a,b]=[track.keys[next-1],track.keys[next]];
   const duration=b.time-a.time,elapsed=t-a.time;
   const blend=(x:number,y:number)=>f(x+f(f(f(y-x)/duration)*elapsed));
   const drawPosition=presentationPoint(position,particle.origin,particle.heading),travel=particle.travel;
   if(travel){
    if(!camera)throw Error('Native FE6B0 travel-aligned sprite requires the committed camera');
    const [x,y]=projectNativeScreenPoint(drawPosition,camera),[px,py]=projectNativeScreenPoint(travel.previous,camera);
    const dx=f(x-px),dy=f(y-py);
    if(f(Math.sqrt(f(f(dx*dx)+f(dy*dy))))>f(.1)&&Number.isFinite(dx)&&Number.isFinite(dy))
     travel.roll=normalizeNativeCameraAngle(f(f(Math.atan2(dy,dx))+f(Math.PI/2)));
   }
   const [alpha,red,green,blue]=a.color.map((n,i)=>Math.trunc(blend(n,b.color[i])));
   // FF0C1 applies the optional 7ECBC0/7ECBC4 fixed-point RGB multipliers.
   const rgb=[red,green,blue].map((n,i)=>track.tintRgb&&tint?Math.imul(n,tint[i])>>7:n);
   const packed=(alpha<<24)|(rgb[0]<<16)|(rgb[1]<<8)|rgb[2];
   const batchParameters=a.batchParameters.reduce((packed,from,i)=>{
    const n=from+elapsed*Math.trunc((b.batchParameters[i]-from)/duration);
    return packed|((n&255)<<(8*i));
   },0);
   result.push({texture:particle.emitter.resource.textures[track.textureSlot],position:drawPosition,angle:f(blend(a.angle,b.angle)+(travel?.roll??particle.angle)),
    scale:frame.size.map((pixels,i)=>f(f(pixels*f(blend(a.scale[i],b.scale[i])*particle.scale))/100)) as Range,
    color:[16,8,0,24].map(shift=>Math.min(255,2*((packed>>>shift)&255))/255),
    atlas:frame.rect,blend:frame.blend,layer:frame.layer,batchParameters,groundPlane:track.groundPlane});
  }
  return result;
 }
}
