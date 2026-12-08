import type {PreparedNativeMap} from './native-map-resources.ts';import type {NativeMapRecord} from './native-map-table.ts';
import type {NativeMapCache} from './native-map-cache.ts';
import type {LinInstruction} from '../formats/lin.ts';
import type {MapFog,NativeModelLight,NativeSceneLight,LightRgb} from './renderer3d.ts';
import type {NativeActorModel} from './native-actor-pool.ts';
import type {ModelPrimitive} from './bnc-model.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {EventSoundBindings,EventSoundHandle} from './native-event-sound.ts';
import {nativeDegreesToRadians,normalizeNativeCameraAngle} from './native-camera.ts';
const f=Math.fround,BASE=0x760750;
const rgb=(packed:number):LightRgb=>[(packed>>>16&255)/255,(packed>>>8&255)/255,(packed&255)/255];

/** 119900/117A40 choose the base lit shader from the model and packet.
 * Specialized auxiliary textures retain their existing presentation path. */
export function nativeModelLight(model:NativeActorModel,part:ModelPrimitive):NativeModelLight|undefined{
 const flags=model.u32(248);
 if(!part.skin.normals||!part.textureSlots||(part.flags&2)||(flags&0x4000000))return;
 const alternate=!!(flags&0x80000000);
 let features=0;
 for(let i=0;i<part.textureSlots.length;i++){
  const slot=part.textureSlots[i];
  if(slot<(i===0?0:1))continue;
  if(slot>=10)throw Error('Native 117A40 model texture index outside PCHR bindings');
  if(model.i16(146+2*slot)<0)continue;
  const type=model.u32(168+4*slot)>>>24;
  if((type&15)===10)return;
  const feature=type&0xf0;
  if(feature===0x10||feature===0x20||feature===0x40)features|=feature;
 }
 if(features===0x20||alternate&&(features===0x10||features===0x40||features===0x50||
    (flags&0x100000)&&!(part.flags&0x200)))return;
 const packed=model.u32(140),factor=(packed>>>24)?-1:1;
 const [r,g,b]=rgb(packed);
 const extra:LightRgb=flags&0x400000?[0,0,0]:[factor*r,factor*g,factor*b];
 return {bank:alternate?2:1,extra,fogged:!(flags&0x20000000)};
}
export type NativeMapAudioOwner={enabled:boolean;applyPreset?:(id:number,frames:number)=>void};
export type NativeMapMetadata={markers:DataView;markerCount:number;positions:Float32Array;neighbors:Int8Array;navigationCount:number;
 bossArenaOrigin:()=>WorldPoint};
/** 109F70 primary metadata at PSM9 header104/120 -> runtime264/280.
 * Navigation positions are mutable compiled data; source bytes stay immutable. */
export function decodeNativeMapMetadata(source:Uint8Array):NativeMapMetadata{
 const v=new DataView(source.buffer,source.byteOffset,source.length),need=(at:number,n:number)=>{if(!Number.isSafeInteger(at)||at<0||n<0||at+n>source.length)throw Error('Native map metadata outside source');};need(0,136);if(v.getUint32(0,true)!==0x394d5350)throw Error('Native map metadata requires PSM9');
 const section=(header:number,stride:number)=>{const p=v.getBigUint64(header,true);if(!p)return {at:0,count:0};if(p>BigInt(source.length))throw Error('Native metadata pointer outside source');const at=Number(p);need(at,4);const count=v.getUint32(at,true);if(count>1000000)throw Error('Native metadata record count exceeds source limits');need(at+4,count*stride);return {at:at+4,count};};
 const markers=section(104,28),nav=section(120,24),positions=new Float32Array(nav.count*3),neighbors=new Int8Array(nav.count*12);
 for(let i=0;i<nav.count;i++){for(let j=0;j<3;j++){const n=v.getFloat32(nav.at+i*24+j*4,true);if(!Number.isFinite(n))throw Error('Nonfinite native navigation position');positions[i*3+j]=n;}for(let j=0;j<12;j++)neighbors[i*12+j]=v.getInt8(nav.at+i*24+12+j);}
 // 0094BF borrows runtime+280 directly. With no navigation entries,
 // 10AABE–10AC1C places the next zeroed 256-byte work area at that address.
 const bossArenaOrigin=():WorldPoint=>{
  if(nav.count)return [positions[0],positions[1],positions[2]];
  const next=section(112,24);
  return next.count?[v.getFloat32(next.at,true),v.getFloat32(next.at+4,true),v.getFloat32(next.at+8,true)]:[0,0,0];
 };
 return {markers:new DataView(source.buffer,source.byteOffset+markers.at,markers.count*28),markerCount:markers.count,positions,neighbors,navigationCount:nav.count,bossArenaOrigin};
}
/** BAD40 keeps only the first two ambient markers, after reserved entries 0–15. */
export function nativeMapSoundMarkers({markers,markerCount}:NativeMapMetadata){
 const sounds:{kind:number;position:WorldPoint}[]=[];
 for(let index=16;index<markerCount&&sounds.length<2;index++){
  const at=index*28;
  if(markers.getInt16(at+12,true)===2)sounds.push({kind:markers.getInt16(at+14,true),
   position:[markers.getFloat32(at,true),markers.getFloat32(at+4,true),markers.getFloat32(at+8,true)]});
 }
 return sounds;
}
/** 105460/B4B90/BB3C0 plus BAD40/10B1D0. Publish the actual prepared object,
 * so renderer, floor probe and AI navigation resolve the same map identity.
 * Actor/particle teardown belongs to BB310 and is performed before this owner. */
export class NativeMapPublisher<T> {
 active:PreparedNativeMap<T>|null=null;activeMetadata:NativeMapMetadata|null=null;audioPresetId:number|undefined;heading=0;
 readonly memory:Uint8Array;private v:DataView;private params:DataView;private paramBase:number;private audio:NativeMapAudioOwner;private metadata=new WeakMap<PreparedNativeMap<T>,NativeMapMetadata>();
 private mapEnvironment:DataView|null=null;
 private mapSounds:EventSoundHandle[]=[];
 constructor(memory:Uint8Array,params:Uint8Array,audio:NativeMapAudioOwner){if(memory.length<0x803dd0-BASE)throw Error('Native map publication storage missing');this.memory=memory;this.v=new DataView(memory.buffer,memory.byteOffset,memory.length);this.params=new DataView(params.buffer,params.byteOffset,params.length);if(params.length<40)throw Error('Native map PARAMS missing');const p=this.params.getBigUint64(24,true);if(p>BigInt(params.length)||Number(p)+5600>params.length)throw Error('Native map PARAMS truncated');this.paramBase=Number(p);this.audio=audio;}
 private u32(a:number,n:number){this.v.setUint32(a-BASE,n,true);}private i32(a:number,n:number){this.v.setInt32(a-BASE,n,true);}private u16(a:number,n:number){this.v.setUint16(a-BASE,n,true);}private fl(a:number,n:number){this.v.setFloat32(a-BASE,n,true);}private word(a:number){return this.v.getUint32(a-BASE,true);}
 /** A13D0 sets the same packed fog registers used by MAPS64 and EVTCOLOR. */
 executeFog(c:LinInstruction){
  if(c.opcode!==0x7044)return;
  const p=c.operands,word=(at:number)=>(p[at]<<8)|p[at+1];
  const r=Math.min(255,word(0)),g=Math.min(255,word(2)),b=Math.min(255,word(4)),a=Math.min(255,word(6));
  this.u32(0x802d48,(a<<24)|(r<<16)|(g<<8)|b);
  this.fl(0x802d4c,word(8)/100);this.fl(0x802d50,word(10)/100);
  return {yield:false};
 }
 /** 09F570/22 → B0130 steps the active PSB7 descriptor's yaw. */
 executeBackground(c:LinInstruction){
  if(c.opcode!==0x7030||c.operands[0]!==0||c.operands[1]!==0x22)return;
  const map=this.active;
  if(map?.overlay?.background.packets.length){
   const p=c.operands,angle=nativeDegreesToRadians(p[2]*256+p[3]);
   const current=map.overlayYaw??0,difference=normalizeNativeCameraAngle(f(angle-current));
   const step=f(f((p[4]*256+p[5])/1000)*this.v.getFloat32(0x802ca4-BASE,true));
   if(Math.abs(difference)>f(.0017453294))map.overlayYaw=normalizeNativeCameraAngle(f(current+Math.max(-step,Math.min(step,difference))));
  }
  return {yield:false};
 }
 /** BB5F0/BB7D0 apply MAPS64 scales. 09FB1E writes the alternate RGB
  * directly. Both paths update the same lighting registers and preserve alpha. */
 executeLighting(c:LinInstruction){
  if(c.opcode!==0x7030||c.operands[0]!==0)return;
  const p=c.operands,selector=p[1],word=(at:number)=>p[at]*256+p[at+1];
  if(selector===0x29||selector===0x2a){
   const address=selector===0x29?0x802d78:0x802d7c;
   const r=Math.min(255,word(2)),g=Math.min(255,word(4)),b=Math.min(255,word(6));
   this.u32(address,(this.word(address)&0xff000000)|(r<<16)|(g<<8)|b);
   return {yield:false};
  }
  if(selector!==9&&selector!==0x23)return;
  const ambient=word(2),diffuse=word(4),fog=word(6);
  this.setLightingScales(ambient,diffuse,fog,selector===0x23);
  return {yield:false};
 }
 /** BB5F0 also receives the power-switch callback's temporary map-light scales. */
 setLightingScales(ambient:number,diffuse:number,fog:number,alternateOnly=false){
  const environment=this.mapEnvironment;
  if(!environment)throw Error('Native BB5F0/BB7D0 active MAPS64 environment unavailable');
  const scale=(address:number,field:number,percent:number)=>{
   const base=environment.getUint32(field,true);
   let packed=this.word(address)&0xff000000;
   for(const shift of [0,8,16])packed|=Math.min(255,Math.trunc((base>>>shift&255)*percent/100))<<shift;
   this.u32(address,packed);
  };
  if(!alternateOnly){
   scale(0x802d48,48,fog);
   scale(0x802d68,28,ambient);
   scale(0x802d64,24,diffuse);
   this.u16(0x7ec252,ambient);this.u16(0x7ec254,diffuse);this.u16(0x7ec256,fog);
  }
  scale(0x802d78,36,ambient);
  scale(0x802d7c,32,diffuse);
  this.u16(0x7ec258,ambient);this.u16(0x7ec25a,diffuse);
 }
 /** 126080 converts the current registers into the map's shader constants. */
 sampleFog():MapFog{
  const packed=this.word(0x802d48),near=this.v.getFloat32(0x802d4c-BASE,true),far=this.v.getFloat32(0x802d50-BASE,true);
  const span=f(far-near);
  return {color:[(packed>>>16&255)/255,(packed>>>8&255)/255,(packed&255)/255,(packed>>>24)/255],
   offset:span?f(far/span):0,slope:span?f(-1/span):0};
 }
 /** 126080/121D70 publish cb11 and cb12. Both the light and the DXBC normals
  * use the same axis permutation, so the WebGL dot product uses native XYZ. */
 sampleLighting():NativeSceneLight{
  const floats=(at:number)=>this.v.getFloat32(at-BASE,true);
  return {direction:[-floats(0x802d58),-floats(0x802d5c),-floats(0x802d60)],
   main:{diffuse:rgb(this.word(0x802d64)),ambient:rgb(this.word(0x802d68))},
   alternate:{diffuse:rgb(this.word(0x802d7c)),ambient:rgb(this.word(0x802d78))}};
 }
 /** 1054C0 switches to the empty collision workspace before B64D0 frees maps. */
 clearForGroup(){
  this.stopMapSounds();
  this.active=null;this.activeMetadata=null;this.mapEnvironment=null;this.audioPresetId=undefined;this.heading=0;
  this.u32(0x7ebbc0,0);
  this.u32(0x7ee7e0,0);
  for(const at of [0x802c88,0x802c8c,0x802c90,0x802c94,0x802c98])this.u32(at,0);
  this.fl(0x802d1c,.05);this.fl(0x802d20,1);this.u32(0x802d24,0);
 }
 /** 073690 → 075240/B4CA0 → B4B90 uses the existing collision publisher. */
 async prepareEventMap(cache:NativeMapCache<PreparedNativeMap<T>>,name:string,current:()=>boolean){
  const id=cache.table.eventMapId(name);
  if(id===null)return; // 075240 miss deliberately leaves the current map resident.
  const {slot,record,value}=await cache.prepareForEvent(id,current);
  if(!current())throw Error('Native event map publication cancelled');
  value.overlayYaw=0; // 1063B0 initializes the new event descriptor.
  this.publish(record,value);
  cache.state.activeSlot=slot;
 }
 publish(record:NativeMapRecord,map:PreparedNativeMap<T>){if(record.id!==map.id)throw Error('Native map record/resource identity mismatch');if(map.collision.noFloor!==1000)throw Error('Native BB3C0 requires no-floor1000');if(this.audio.enabled&&!this.audio.applyPreset)throw Error('Native map audio preset owner unavailable');let metadata=this.metadata.get(map);if(!metadata){metadata=decodeNativeMapMetadata(map.source);this.metadata.set(map,metadata);}const r=new DataView(record.data.buffer,record.data.byteOffset,record.data.length);if(r.byteLength!==104)throw Error('Native MAPS record104 required');
  this.active=map;this.activeMetadata=metadata;this.mapEnvironment=r;this.u32(0x7ebbc0,this.word(0x7ebbc0)|1|(map.overlay?2:0));
  [18,20,22].forEach((o,i)=>this.fl(0x802d58+4*i,f(f(r.getInt16(o,true))/100)));
  for(const [o,a]of [[24,0x802d64],[28,0x802d68],[32,0x802d7c],[36,0x802d78],[40,0x802d44],[48,0x802d48]])this.u32(a,r.getUint32(o,true));
  for(const [o,a]of [[52,0x802d4c],[56,0x802d50],[64,0x802cb4],[68,0x802cb8]])this.fl(a,f(f(r.getInt32(o,true))/100));
  this.v.setUint8(0x802db8-BASE,r.getUint8(60));this.fl(0x802dbc,f(f(r.getUint16(62,true))/1000));
  for(let i=0;i<3;i++)this.fl(0x802d80+4*i,f(f(this.params.getInt32(this.paramBase+5580+4*i,true))/100));
  this.u32(0x802d8c,this.params.getUint32(this.paramBase+5592,true));this.u32(0x802d90,this.params.getUint32(this.paramBase+5596,true));for(let i=0;i<3;i++)this.u32(0x7ec264+4*i,r.getUint32(76+4*i,true));
  const seconds=f(f(r.getInt32(72,true))/1000),ticks=f(seconds*60);this.u16(0x7ec270,32*Math.trunc(ticks));this.audioPresetId=r.getUint32(92,true);if(this.audio.enabled)this.audio.applyPreset!(this.audioPresetId,0);
  this.u16(0x7ec252,100);this.u32(0x7ec254,0x640064);this.fl(0x802b50,1000);
  this.buildNavigation(metadata,map);this.heading=f(f(r.getFloat32(44,true)*f(6.2831855))/360);this.buildMarkers(metadata);
 }
 private buildMarkers(m:NativeMapMetadata){this.stopMapSounds();this.memory.fill(0,0x786030-BASE,0x786030-BASE+0x238);this.v.setBigInt64(0x786248-BASE,-1n,true);let a=0,b=0;
  for(let i=16;i<m.markerCount;i++){const at=i*28,type=m.markers.getInt16(at+12,true),kind=m.markers.getInt16(at+14,true);if(type===1){if(kind===1&&a<64)this.i32(0x786038+4*a++,i);if(kind===2&&b<64)this.i32(0x786138+4*b++,i);}}
  const sources=nativeMapSoundMarkers(m);
  for(const [slot,{kind,position}] of sources.entries()){
   this.i32(0x786240+4*slot,kind);
   position.forEach((value,axis)=>this.fl(0x786250+12*slot+4*axis,value));
  }
  this.i32(0x786030,a);this.i32(0x786034,b);this.i32(0x78623c,sources.length);
 }
 /** A7DD0 starts BB1B0 once on the terminal LIN pump, before trigger eligibility. */
 startMapSounds(sounds?:Pick<EventSoundBindings,'table'|'mix'|'play'>){
  const flags=this.word(0x76075c);
  if(flags&0x2000000)return;
  this.u32(0x76075c,flags|0x2000000);
  if(!sounds||!this.active)return;
  for(let i=0;i<this.word(0x78623c);i++){
   const id=sounds.table.mapCue(this.v.getInt32(0x786240+4*i-BASE,true));
   if(id===null)continue;
   const at=0x786250+12*i-BASE;
   const position:WorldPoint=[this.v.getFloat32(at,true),this.v.getFloat32(at+4,true),this.v.getFloat32(at+8,true)];
   const mix=sounds.mix(position),handle=sounds.play({id,...mix,position:mix.pan!==0?position:undefined});
   if(handle.accepted!==false)this.mapSounds.push(handle);
  }
 }
 /** BB150 and BB950 act only on the leases acquired at BB1B0. */
 pauseMapSounds(paused:boolean){for(const sound of this.mapSounds)sound.pause?.(paused);}
 stopMapSounds(){
  for(const sound of this.mapSounds)sound.stop();
  this.mapSounds.length=0;
 }
 /** 03FAC0 calls BB260 eight times for the source's current material.
  * Both marker tables share the native countdown at 786238. */
 advanceConductiveSparks(surface:6|10,delta:number,random:Pick<NativeRandom,'inclusive'>,emit:(position:WorldPoint)=>void){
  const kind=surface===6?0:1,count=this.word(0x786030+kind*4);
  if(!this.activeMetadata||!count)return;
  const {markers}=this.activeMetadata,timer=0x786238;
  for(let i=0;i<8;i++){
   const remaining=this.v.getInt32(timer-BASE,true)-delta;
   this.i32(timer,remaining);
   if(remaining>0)continue;
   const index=this.word(0x786038+kind*256+4*random.inclusive(0,count-1))*28;
   emit([markers.getFloat32(index,true),markers.getFloat32(index+4,true),markers.getFloat32(index+8,true)]);
   this.i32(timer,32*random.inclusive(2,5));
  }
 }
 /** FB610 publishes the floor result even when the probe misses. */
 sampleActiveFloor(x:number,y:number,z:number){
  if(!this.active)throw Error('Native FB610 active map unavailable');
  return this.sampleFloor(this.active,x,y,z,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});
 }
 private sampleFloor(map:PreparedNativeMap<T>,x:number,y:number,z:number,scratch:Parameters<PreparedNativeMap<T>['collision']['sampleFloor']>[5]){
  const floor=map.collision.sampleFloor(x,y,z,0,false,scratch);
  this.u16(0x803dc0,floor.polygon);
  this.u32(0x803dc4,floor.mask);
  this.u32(0x803dc8,floor.surface);
  this.v.setUint8(0x802bdb-BASE,floor.part);
  return floor;
 }
 private buildNavigation(m:NativeMapMetadata,map:PreparedNativeMap<T>){const flags=this.memory.subarray(0x7fe810-BASE,0x7fe810-BASE+128),count=Math.min(128,m.navigationCount),scratch={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};flags.fill(0);let published=0;
  for(let i=0;i<count;i++){const at=0x7fe890-BASE+i*60,p=i*3,x=m.positions[p],y=m.positions[p+1],z=m.positions[p+2];if(x===0&&y===0&&z===0){this.v.setInt8(at+4,-2);continue;}flags[i]=1;this.memory.set(m.neighbors.subarray(i*12,i*12+12),at+4);const floor=this.sampleFloor(map,x,y,z,scratch);if(floor.height<1000)m.positions[p+2]=floor.height;this.v.setUint32(at,floor.polygon<0?0:floor.mask&this.word(0x802b54),true);published=i+1;}
  this.i32(0x7ee7e0,published);
  for(let i=0;i<published;i++)if(flags[i])for(let j=0;j<12;j++){const neighbor=m.neighbors[i*12+j];if(neighbor<0)break;if(neighbor>=m.navigationCount)throw Error('Native navigation neighbor outside map');const p=i*3,q=neighbor*3,dx=f(m.positions[p]-m.positions[q]),dy=f(m.positions[p+1]-m.positions[q+1]),dz=f(m.positions[p+2]-m.positions[q+2]),distance=f(Math.sqrt(f(f(f(dy*dy)+f(dx*dx))+f(dz*dz))));this.v.setFloat32(0x7fe890-BASE+i*60+16+4*j,distance,true);}
  for(let i=0;i<64;i++){this.v.setUint8(0x800910-BASE+i,0);this.v.setInt8(0x800890-BASE+2*i,-1);}
 }
}
