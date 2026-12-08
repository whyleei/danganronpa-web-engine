import {NativeActorPool,NativePoolActor,type NativeActorBody} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeGameState} from './native-game-state.ts';
import {NATIVE_RUNTIME_STORAGE_BASE,NATIVE_RUNTIME_STORAGE_BYTES} from './native-runtime-storage.ts';
import {applyNativeCameraParameters,nativeCameraParameterIndex,nativeDegreesToRadians} from './native-camera.ts';
import {NativeTaskStack} from './native-task-stack.ts';
import type {NativeWorldActor,NativeCameraCandidates,WorldPoint} from './native-world-state.ts';
const f=Math.fround;
export const NATIVE_PLAYER_STARTUP_BASE=0x2e43d8;
const scriptControlByte=0x317e1a-NATIVE_PLAYER_STARTUP_BASE;
export const NATIVE_PLAYER_STARTUP_BYTES=0x317e30-NATIVE_PLAYER_STARTUP_BASE;
/** One view for player/camera globals outside the existing world storage.
 * Camera frame consumers can use these same views; no camera is simulated. */
export class NativePlayerStartupGlobals {
 readonly runtime:DataView;readonly external:DataView;readonly directions:Float32Array;
 cameraBody:NativeActorBody|null=null;interactionActor:NativePoolActor|null;
 cameraActor:NativeWorldActor|null=null;cameraOverride:((actor:NativeWorldActor)=>number)|null=null;readonly cameraCandidates:NativeCameraCandidates={slots:Array(257).fill(null),count:0};
 /** 317D78/317D80 are borrowed coordinates consumed by the directed camera. */
 controllerFocus:{point?:Readonly<WorldPoint>;offset?:Readonly<WorldPoint>;source?:{actor:NativePoolActor;generation:number}}|null=null;
 actionTasks:{task:NativeTaskStack<unknown>}|null=null;inventory:{memory:Uint8Array;task:NativeTaskStack<unknown>}|null=null;
 /** 313D08/10/18 borrow the SAME actor pool;834330/350 UV registers are
  * shared with future material consumers, not a second render model. */
 aimingActors:(NativePoolActor|null)[]=[null,null,null];readonly textureTransforms=new Float32Array(8);readonly textureScroll=new Float32Array(8);
 aimingPointer:NativePoolActor|null=null;aimingBody:NativeActorBody|null=null;readonly aimingTextures=new Int32Array(2).fill(-1);
 aimingWeapon:NativePoolActor|null=null;
 constructor(runtime:Uint8Array,external:Uint8Array,interactionActor:NativePoolActor|null){if(runtime.length!==NATIVE_RUNTIME_STORAGE_BYTES||external.length!==NATIVE_PLAYER_STARTUP_BYTES||external.byteOffset%4)throw Error('Explicit native player startup storage required');this.runtime=new DataView(runtime.buffer,runtime.byteOffset,runtime.length);this.external=new DataView(external.buffer,external.byteOffset,external.length);this.directions=new Float32Array(external.buffer,external.byteOffset+0x313c40-NATIVE_PLAYER_STARTUP_BASE,16);this.interactionActor=interactionActor;}
 private at(address:number){
  // 03F850/03F860 mirror control into an earlier static byte. Its sidecar
  // leaves the camera, aiming and UI work offsets in the existing span intact.
  if(address===0x2e27f0)return {v:this.external,p:scriptControlByte};
  const runtime=address>=NATIVE_RUNTIME_STORAGE_BASE;return {v:runtime?this.runtime:this.external,p:address-(runtime?NATIVE_RUNTIME_STORAGE_BASE:NATIVE_PLAYER_STARTUP_BASE)};
 }
 byte(address:number,value:number){const {v,p}=this.at(address);v.setUint8(p,value);}readByte(address:number){const {v,p}=this.at(address);return v.getUint8(p);}readWord(address:number,signed=false){const {v,p}=this.at(address);return signed?v.getInt16(p,true):v.getUint16(p,true);}readDword(address:number,signed=false){const {v,p}=this.at(address);return signed?v.getInt32(p,true):v.getUint32(p,true);}
 word(address:number,value:number){const {v,p}=this.at(address);v.setUint16(p,value,true);}dword(address:number,value:number){const {v,p}=this.at(address);v.setUint32(p,value,true);}float(address:number,value:number){const {v,p}=this.at(address);v.setFloat32(p,value,true);}qwordZero(address:number){const {v,p}=this.at(address);v.setBigUint64(p,0n,true);}readFloat(address:number){const {v,p}=this.at(address);return v.getFloat32(p,true);}
 /** BE1A0/09AF70 update the common trophy bitmap before the platform adapter. */
 recordTrophy(id:number){
  const oneBased=id+1;
  if(!Number.isInteger(id)||id<0||oneBased>63)throw Error('Native trophy index unavailable');
  const at=0x7b930c+4*(oneBased>>>5);
  this.dword(at,this.readDword(at)|(1<<(oneBased&31)));
 }
 setAimingWeapon(actor:NativePoolActor|null){
  this.aimingWeapon=actor;
  this.dword(0x317d74,actor?.serial??0);
 }
}
/** 0574D0. Eight float32 direction pairs and ordered absolute sums. */
export function initializeNativePlayerDirections(globals:NativePlayerStartupGlobals,angle:number){let x=0,y=0;for(let i=0;i<8;i++){const a=f(nativeDegreesToRadians(i*45)+f(angle)),c=f(Math.cos(a)),s=f(Math.sin(a));globals.directions[2*i]=c;globals.directions[2*i+1]=s;x=f(x+Math.abs(c));y=f(y+Math.abs(s));}globals.float(0x313c38,f(x*.5));globals.float(0x313c3c,f(y*.5));}
export type NativePlayerStateDependencies={alternate500:(actor:NativePoolActor)=>void;spawnEffect64:(actor:NativePoolActor)=>number;healthRoot:()=>{scaleX:number;scaleY:number}|null;continueAfterD0BE0:(actor:NativePoolActor)=>void|Promise<void>;discardContinuation?:(actor:NativePoolActor)=>void;};
/** 060180 prefix through087060 task creation and D0BE0 root transform.
 * Later equipment/HUD/weapon/bone initialization is a mandatory continuation.
 * Successful prefix execution is never a successful state1 entry. */
export class NativePlayerStateEntry<T>{
 readonly globals:NativePlayerStartupGlobals;readonly trace:string[]=[];private pool:NativeActorPool<T>;private placement:NativeActorPlacement;private game:NativeGameState;private characters:DataView;private params:Uint8Array;private pv:DataView;private paramBase:number;private deps:NativePlayerStateDependencies;
 private owner:NativePoolActor|null=null;private generation=0;private alternate=false;
 constructor(pool:NativeActorPool<T>,placement:NativeActorPlacement,game:NativeGameState,characters:Uint8Array,params:Uint8Array,globals:NativePlayerStartupGlobals,deps:NativePlayerStateDependencies){this.pool=pool;this.placement=placement;this.game=game;this.characters=new DataView(characters.buffer,characters.byteOffset,characters.length);this.params=params;this.pv=new DataView(params.buffer,params.byteOffset,params.length);const ptr=this.pv.getBigUint64(24,true);if(ptr>BigInt(params.length)||Number(ptr)+568>params.length)throw Error('Native player PARAMS truncated');this.paramBase=Number(ptr);this.globals=globals;this.deps=deps;}
 private flag(id:number){return this.game.flags[id>>>5]>>>(id&31)&1;}private param(offset:number){return this.pv.getInt32(this.paramBase+offset,true);}
 ownsPrefix(actor:NativePoolActor){return this.owner===actor&&actor.allocationGeneration===this.generation;}
 ownsAlternate(actor:NativePoolActor){return this.alternate&&this.ownsPrefix(actor);}
 enter(actor:NativePoolActor){if(this.owner)throw Error('Native060180 previous player state prefix still owned');if(!this.pool.lifecycle.owns(actor)||!actor.model||!actor.physics)throw Error('Native060180 requires common actor/model/body');this.owner=actor;this.generation=actor.allocationGeneration;const g=this.globals,w=actor.workView,bones=actor.work.slice(32,40);actor.work.fill(0,0,280);actor.playerTool=null;actor.work.set(bones,32);w.setInt16(120,130,true);w.setInt16(122,130,true);this.trace.push('060180-preserve-attachments-reset-work');
  this.alternate=!!this.flag(500);
  if(this.alternate){
   this.placeAndTune(actor,120);
   this.createCameraBody();
   g.qwordZero(0x317db8);g.qwordZero(0x317dc0);g.word(0x317d90,0);
   this.deps.alternate500(actor);
   this.trace.push('060BD0-scripted-pursuit');
   return;
  }
  const hero=this.game.nativeBoot.playerModelId>=1&&this.game.nativeBoot.playerModelId<=3,work22=this.game.work[22];
  if(hero){for(const [mask,slot]of [[2,2],[8,3]])if(work22&mask){const m=actor.attachments[slot]?.model;if(!m)throw Error('Native060180 hidden attachment missing');m.float(120,0);m.float(124,0);}
   if(this.flag(498)){actor.playerTool=this.pool.allocate(9,9);if(actor.playerTool?.model){actor.playerTool.model.parent=actor.model;actor.playerTool.model.word(224,w.getInt16(120,true));actor.playerTool.model.position.fill(0);}}
   g.word(0x7b9370,this.flag(499)?2*this.pv.getInt16(this.paramBase+24,true):0);w.setUint32(220,0,true);w.setUint32(224,0,true);w.setUint32(228,0,true);const channel=this.pool.allocateChannel();actor.model.channels[1]=channel;if(channel){channel.word(4,1);channel.word(6,-1);channel.word(2,channel.u16(2)&0xffdc);channel.word(12,0);channel.word(8,0);}this.trace.push('0603BE-second-channel');
  }else{w.setUint32(220,this.deps.spawnEffect64(actor),true);w.setUint32(224,0,true);w.setUint32(228,0,true);w.setUint32(232,3,true);}
  this.placeAndTune(actor,nativeCameraParameterIndex(this.game.nativeBoot.playerModelId));
  this.createCameraBody();g.setAimingWeapon(null);if(g.interactionActor?.model)g.interactionActor.model.flags|=1;this.trace.push('060796-camera-direction-interaction');
  if(!g.actionTasks){const wrapper={} as {task:NativeTaskStack<unknown>};wrapper.task=new NativeTaskStack<unknown>(5,wrapper);g.actionTasks=wrapper;}
  if(!g.inventory){const inventory={memory:new Uint8Array(1496),task:null as unknown as NativeTaskStack<unknown>};inventory.task=new NativeTaskStack<unknown>(6,inventory);g.inventory=inventory;}g.qwordZero(0x317db8);g.qwordZero(0x317dc0);g.word(0x317d90,0);const save=new DataView(this.game.bytes.buffer,this.game.bytes.byteOffset,this.game.bytes.length);if(!save.getUint16(14,true))save.setUint16(14,1,true);this.trace.push('060873-task-owners');
  const root=this.deps.healthRoot();if(!root)throw Error('NativeD0BE0 health root786810 owner unavailable');const factor=this.flag(499)||!hero?1:new DataView(Uint32Array.of(1054162813).buffer).getFloat32(0,true);root.scaleX=factor;root.scaleY=factor;this.trace.push('D0BE0-health-root-scale');return this.deps.continueAfterD0BE0(actor);
 }
 private placeAndTune(actor:NativePoolActor,cameraParameters:number){
  const g=this.globals,w=actor.workView,model=actor.model!,id=actor.characterId;
  const count=this.characters.getUint32(32,true),base=this.characters.getBigUint64(24,true);
  if(id>=count||base>BigInt(this.characters.byteLength)||Number(base)+72*(id+1)>this.characters.byteLength)throw Error('Native player CHARACTER outside source');
  const row=Number(base)+72*id;
  for(const [from,to]of [[40,52],[44,48],[48,60],[52,56],[56,64],[60,76]])w.setUint32(to,this.characters.getUint32(row+from,true),true);
  w.setUint32(72,model.u32(4),true);w.setUint32(68,model.u32(4),true);
  w.setFloat32(80,f(this.param(0)),true);w.setFloat32(84,f(this.param(4)),true);w.setFloat32(88,f(f(this.param(8))*f(.1)),true);
  this.placement.place(actor,[g.readFloat(0x786a78),g.readFloat(0x786a7c),g.readFloat(0x786a80)],2);this.placement.heading(actor,0);
  applyNativeCameraParameters(g,this.params,cameraParameters);
  for(let i=0;i<6;i++)g.float(0x7ebbf0+4*i,f(f(this.param(512+4*i))*(i?f(.01):1)));
 }
 private createCameraBody(){
  const g=this.globals;
  // 06072F overwrites the camera pointer even if allocation returns null.
  // BB310 preserves this independent body through same-group map activation.
  const previous=g.cameraBody;
  if(previous&&(previous.actor||this.pool.bodies[previous.poolIndex]!==previous||!this.pool.bodyBusy[previous.poolIndex]))
   throw Error('Native06072F retained camera body lease invalid');
  const body=this.pool.allocateBody();g.cameraBody=body;
  if(previous)this.pool.releaseBody(previous);
  if(body){body.dword(44,1008981770);body.dword(48,1008981770);body.dword(52,1008981770);body.flags|=0x21;body.ignoreMask|=0x08400000;}
  g.byte(0x2e5528,1);initializeNativePlayerDirections(g,0);
 }
 /** Browser cancellation/shutdown of this incomplete prefix. This is not a
  * replacement for the full05DB70 native state exit/HUD/audio destructors. */
 finishNativeExit(actor:NativePoolActor){if(!this.ownsPrefix(actor))throw Error('Native player state exit identity changed');this.owner=null;}
 discardPrefix(actor:NativePoolActor){if(this.owner!==actor||actor.allocationGeneration!==this.generation)throw Error('Native player state prefix identity changed');if(this.alternate){if(this.globals.cameraActor===actor)this.globals.cameraActor=null;}else this.deps.discardContinuation?.(actor);if(actor.playerTool){if(actor.playerTool.model){actor.playerTool.model.parent=null;actor.playerTool.model.word(224,-1);}this.pool.lifecycle.release(actor.playerTool);actor.playerTool=null;}if(this.globals.cameraBody){this.pool.releaseBody(this.globals.cameraBody);this.globals.cameraBody=null;}this.globals.actionTasks?.task.dispose();this.globals.inventory?.task.dispose();this.globals.actionTasks=null;this.globals.inventory=null;this.owner=null;}
}
