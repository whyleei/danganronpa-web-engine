import type {NativeMotionBank,NativeMotionClip} from './native-motion.ts';
import {NativeActorLifecycle,type NativePlayerOwners} from './native-scene-lifecycle.ts';
import type {NativeWorldActor,NativeWorldModel,WorldPoint} from './native-world-state.ts';
import type {NativeBody} from './native-body-solver.ts';
import type {NativeActorPoolSlot} from './native-world-loop.ts';
import type {NativeCharacterResources,PreparedCharacterModel,PreparedCharacterMotion} from './native-character-preload.ts';
import {NativeTaskStack} from './native-task-stack.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
const f=Math.fround;
/** Fields with recovered offsets share byte storage. Native pointers are stable
 * object references, never fabricated numeric addresses. */
class Record {
 readonly bytes:Uint8Array;readonly view:DataView;
 constructor(size:number){this.bytes=new Uint8Array(size);this.view=new DataView(this.bytes.buffer);}
 u16(p:number){return this.view.getUint16(p,true);}i16(p:number){return this.view.getInt16(p,true);}u32(p:number){return this.view.getUint32(p,true);}f32(p:number){return this.view.getFloat32(p,true);}
 word(p:number,n:number){this.view.setUint16(p,n,true);}dword(p:number,n:number){this.view.setUint32(p,n,true);}float(p:number,n:number){this.view.setFloat32(p,n,true);}
 point(p:number){return new Float32Array(this.bytes.buffer,p,3) as unknown as WorldPoint;}
}
export class NativeActorBody extends Record implements NativeBody {
 readonly poolIndex:number;readonly position:WorldPoint;readonly pendingMovement:WorldPoint;
 actor:NativePoolActor|null=null;contact:NativeActorBody|null=null;support:NativeActorBody|null=null;
 constructor(index:number){super(1600);this.poolIndex=index;this.position=this.point(12);this.pendingMovement=this.point(28);}
 initialize(){this.bytes.fill(0);this.contact=null;this.support=null;this.actor=null;this.float(92,100);this.word(6,-1);this.word(0,12801);}
 get flags(){return this.u16(2);}set flags(n:number){this.word(2,n);}
 get contactFlags(){return this.u16(4);}set contactFlags(n:number){this.word(4,n);}
 get heading(){return this.f32(60);}set heading(n:number){this.float(60,n);}
 get groundHeight(){return this.f32(8);}set groundHeight(n:number){this.float(8,n);}
 get smoothedZ(){return this.f32(24);}set smoothedZ(n:number){this.float(24,n);}
 get halfX(){return this.f32(44);}set halfX(n:number){this.float(44,n);}
 get halfY(){return this.f32(48);}set halfY(n:number){this.float(48,n);}
 get height(){return this.f32(52);}set height(n:number){this.float(52,n);}
 get below(){return this.f32(56);}set below(n:number){this.float(56,n);}
 get gravity(){return this.f32(64);}set gravity(n:number){this.float(64,n);}
 get verticalVelocity(){return this.f32(40);}set verticalVelocity(n:number){this.float(40,n);}
 get polygon(){return this.i16(6);}set polygon(n:number){this.word(6,n);}
 get floorMask(){return this.u32(68);}set floorMask(n:number){this.dword(68,n);}
 get andFloorMask(){return this.u32(72);}set andFloorMask(n:number){this.dword(72,n);}
 get floorSurface(){return this.u32(76);}set floorSurface(n:number){this.dword(76,n);}
 get andFloorSurface(){return this.u32(80);}set andFloorSurface(n:number){this.dword(80,n);}
 get supportMask(){return this.u32(84);}set supportMask(n:number){this.dword(84,n);}
 get ignoreMask(){return this.u32(88);}set ignoreMask(n:number){this.dword(88,n);}
 get maxDrop(){return this.f32(92);}set maxDrop(n:number){this.float(92,n);}
 get slopeLimit(){return this.bytes[1];}set slopeLimit(n:number){this.bytes[1]=n;}
}
export class NativeActorChannel extends Record {
 resolvedBank:NativeMotionBank|null=null;resolvedSource:Uint8Array|null=null;
 /** 1014B0 publishes the key-list pointer independently of the requested ID. */
 resolvedClip:NativeMotionClip|null=null;
 readonly poolIndex:number;constructor(index:number){super(48);this.poolIndex=index;}
 clearResolvedMotion(){this.resolvedClip=null;this.resolvedBank=null;this.resolvedSource=null;}
 initialize(){this.clearResolvedMotion();this.bytes.fill(0);this.word(0,8193);this.float(24,1);this.word(6,-1);this.word(22,-1);}
 get speed(){return this.bytes[1];}set speed(n:number){this.bytes[1]=n;}
 get flags(){return this.u16(2);}set flags(n:number){this.word(2,n);}
 get clip(){return this.i16(4);}set clip(n:number){this.word(4,n);}
 get previousClip(){return this.i16(6);}set previousClip(n:number){this.word(6,n);}
 get remainingTicks(){return this.i16(8);}set remainingTicks(n:number){this.word(8,n);}
 get durationTicks(){return this.i16(10);}set durationTicks(n:number){this.word(10,n);}
 get keyIndex(){return this.i16(12);}set keyIndex(n:number){this.word(12,n);}
 get commands(){return this.u32(16);}set commands(n:number){this.dword(16,n);}
 get frame(){return this.i16(20);}set frame(n:number){this.word(20,n);}
 get previousFrame(){return this.i16(22);}set previousFrame(n:number){this.word(22,n);}
 get interpolation(){return this.f32(24);}set interpolation(n:number){this.float(24,n);}
 get directoryFlags(){return this.bytes[28];}set directoryFlags(n:number){this.bytes[28]=n;}
 get mergeThreshold(){return this.bytes[29];}set mergeThreshold(n:number){this.bytes[29]=n;}
 get mergeLimit(){return this.bytes[30];}set mergeLimit(n:number){this.bytes[30]=n;}
}
export class NativeActorModel<T=unknown> extends Record implements NativeWorldModel {
 placementRevision=0;
 allocationGeneration=0;
 readonly poolIndex:number;readonly position:WorldPoint;resource:PreparedCharacterModel<T>|null=null;psca:Uint8Array|null=null;
 actor:NativePoolActor|null=null;parent:NativeActorModel|null=null;shadow:NativeActorModel|null=null;
 channels:[NativeActorChannel|null,NativeActorChannel|null]=[null,null];
 motionSet:NativeActorMotionSet|null=null;
 constructor(index:number){super(264);this.poolIndex=index;this.position=this.point(8);}
 get flags(){return this.u16(2);}set flags(n:number){this.word(2,n);}
 get groundHeight(){return this.f32(20);}set groundHeight(n:number){this.float(20,n);}
 get height(){return this.f32(104);}set height(n:number){this.float(104,n);}
 get scaleZ(){return this.f32(124);}set scaleZ(n:number){this.float(124,n);}
 get heading(){return this.f32(4);}set heading(n:number){this.float(4,n);}
}
/** B9E20's1104-byte common pool record. Bank/resource/node pointers borrow
 * resident cache views; scalar state and mapping use this ONE record. */
export class NativeActorMotionSet extends Record {
 readonly poolIndex:number;readonly banks:(PreparedCharacterMotion|null)[]=[null,null];readonly nodeTables:(Uint8Array|null)[]=[null,null];readonly positions:(Uint8Array|null)[]=[null,null];readonly rotations:(Uint8Array|null)[]=[null,null];
 constructor(index:number){super(1104);this.poolIndex=index;}
 initialize(){this.bytes.fill(0);this.banks.fill(null);this.nodeTables.fill(null);this.positions.fill(null);this.rotations.fill(null);}
}
export class NativePoolActor extends Record implements NativeWorldActor {
 /** Browser async lease, independent of the original wrapping word+52. */
 allocationGeneration=0;
 /** Chaser work+80/+88 pointers borrow common actors and one3072-byte history. */
 followTarget:NativePoolActor|null=null;followHistory:Float32Array|null=null;
 eventPlacement:Uint8Array|null=null;
 disposePlacement:(()=>void)|null=null;
 stopPlacementEffect(){const dispose=this.disposePlacement;this.disposePlacement=null;dispose?.();}
 hitSource:{actor:NativePoolActor;generation:number}|null=null;
 readonly poolIndex:number;readonly work=new Uint8Array(512);readonly workView=new DataView(this.work.buffer);
 physics:NativeActorBody|null=null;model:NativeActorModel|null=null;attachments:(NativePoolActor|null)[]=Array(4).fill(null);/** player work+240 pointer */playerTool:NativePoolActor|null=null;
 update:NativeActorPoolSlot['update']=null;
 constructor(index:number){super(1416);this.poolIndex=index;}
 get id(){return this.u16(0);}set id(n:number){this.word(0,n);}
 get flags(){return this.u32(4);}set flags(n:number){this.dword(4,n);}
 get flags8(){return this.u32(8);}set flags8(n:number){this.dword(8,n);}
 get stageFlags(){return this.u16(32);}set stageFlags(n:number){this.word(32,n);}
 /** BC6D0 and BC620 apply the same visibility bits to the actor and its models. */
 setModelHidden(hidden:boolean){
  const model=this.model;
  if(!model)return;
  this.stageFlags=(this.stageFlags&~2)|(hidden?2:0);
  model.flags=(model.flags&~1)|Number(hidden);
  if(model.shadow)model.shadow.flags=(model.shadow.flags&~1)|Number(hidden);
 }
 get serial(){return this.u16(52);}set serial(n:number){this.word(52,n);}
 get characterId(){return this.u16(64);}set characterId(n:number){this.word(64,n);}
 get stateId(){return this.i16(66);}set stateId(n:number){this.word(66,n);}
}
function sourceView(source:Uint8Array){const v=new DataView(source.buffer,source.byteOffset,source.length);if(v.getUint32(0,true)===0xfe1265ac)return source.subarray(16,16+v.getUint32(4,true));return source;}
/** BCCA0/1085C0 bounding records, relative to the resident PSCa section. */
function bounds(source:Uint8Array){const v=new DataView(source.buffer,source.byteOffset,source.length),count=v.getInt8(15);if(!count)return {count,at:0,v,source};const ptr=v.getBigUint64(24,true);if(!ptr||ptr>BigInt(source.length)||Number(ptr)+36*Math.max(count,1)>source.length)throw Error('Native PSCa bounds outside source');return {count,at:Number(ptr),v,source};}
export function initializeNativeActorBounds(actor:NativePoolActor,source:Uint8Array,scale:number){const model=actor.model;if(!model)return;scale=f(scale);const b=bounds(source),{count,at,v}=b,m=(p:number)=>f(scale*v.getFloat32(at+p,true)),body=actor.physics;let used=0;
 if(count){if(b.source[at]){used=1;for(const [from,to]of [[4,108],[20,112],[32,116]])model.float(to,m(from));if(actor.id===92){model.float(108,f(model.f32(108)+f(scale*f(.4))));model.float(112,f(model.f32(112)-f(scale*f(.6))));}}
 if(count>=2){if(b.source[at+36]){model.float(100,m(40));model.float(104,m(68));if(body){body.halfX=body.halfY=m(40);body.height=m(68);body.below=m(56);}}used++;
 if(count>=3&&body){body.dword(1584,0);for(let i=2;i<48&&used!==count;i++){const q=at+36*i;if(q+36>source.length)throw Error('Native PSCa active bounds count unresolved');if(!b.source[q])continue;const n=body.u32(1584);if(n>=46)throw Error('Native body bounds capacity exceeded');for(let j=0;j<6;j++)body.float(296+24*n+4*j,f(scale*v.getFloat32(q+12+4*j,true)));body.dword(112+4*n,v.getUint32(q+8,true));body.dword(1400+4*n,v.getUint32(q+4,true));body.dword(1584,n+1);used++;}}}}
 model.float(120,scale);model.float(124,scale);
}
export type NativeActorPoolBindings={worldFlags:()=>number;scale:()=>number;stateExit:ReadonlyMap<number,((actor:NativeWorldActor)=>void)|null>;releasePlayerAttachments:(actor:NativeWorldActor)=>void};
/** BA520/BA030/BA3E0/BAA50. 085350 capacities, 0013F0/B9C20 list
 * and 107E40 joints share the existing map/world lifecycle owner. */
export class NativeActorPool<T> {
 readonly actors=Array.from({length:256},(_,i)=>new NativePoolActor(i));readonly models=Array.from({length:256},(_,i)=>new NativeActorModel<T>(i));readonly bodies=Array.from({length:256},(_,i)=>new NativeActorBody(i));readonly channels=Array.from({length:256},(_,i)=>new NativeActorChannel(i));
 readonly modelBusy=new Uint8Array(256);readonly bodyBusy=new Uint8Array(256);readonly channelBusy=new Uint8Array(256);
 readonly motionSets=Array.from({length:256},(_,i)=>new NativeActorMotionSet(i));readonly motionSetBusy=new Uint8Array(256);
 readonly jointLinks=new Int16Array(5120).fill(-1);readonly joints=new Uint8Array(5120*208);
 readonly lifecycle:NativeActorLifecycle;readonly pool:readonly NativeActorPoolSlot[];readonly resources:NativeCharacterResources<T>;
 private readonly interactionTasks=new NativeTaskStack(8,this);
 setModelLayersHidden(mask:number,hidden:boolean){
  for(const actor of this.lifecycle.ordered())
   if(actor instanceof NativePoolActor&&(actor.flags&mask))actor.setModelHidden(hidden);
 }
 private worldCamera?:Pick<import('./native-world-camera.ts').NativeWorldCamera<T,unknown>,'begin'|'release'>;
 bindWorldCamera(owner:NonNullable<NativeActorPool<T>['worldCamera']>){
  if(this.worldCamera)throw Error('Native world camera owner already bound');
  this.worldCamera=owner;
 }
 private bindings:NativeActorPoolBindings;private modelCursor=-1;private bodyCursor=-1;private channelCursor=-1;private motionSetCursor=-1;private jointCursor=0;serialCounter=1;
 constructor(resources:NativeCharacterResources<T>,players:NativePlayerOwners,bindings:NativeActorPoolBindings){this.resources=resources;this.bindings=bindings;this.lifecycle=new NativeActorLifecycle(new Uint8Array(256),[],players,{releaseModel:m=>this.releaseModel(m as NativeActorModel<T>),releasePhysics:b=>this.releaseBody(b as NativeActorBody),stateExit:bindings.stateExit,releasePlayerAttachments:bindings.releasePlayerAttachments,onReleased:(actor,candidate)=>{
  if(actor instanceof NativePoolActor){actor.stopPlacementEffect();actor.update=null;actor.eventPlacement=null;actor.hitSource=null;}
  if(candidate){if(actor instanceof NativePoolActor)this.worldCamera?.release(actor);this.interactionTasks.reset();}
 }});
 this.lifecycle.initializeFreePool(this.actors.map(actor=>({actor,poolIndex:actor.poolIndex,get stateId(){return actor.stateId;},work:{pooled:true}})));this.pool=this.actors.map(actor=>({actor,get active(){return actor.serial;},get update(){return actor.update;}}));}
 private slot(which:'model'|'body'|'channel'){const busy=which==='model'?this.modelBusy:which==='body'?this.bodyBusy:this.channelBusy,key=which==='model'?'modelCursor':which==='body'?'bodyCursor':'channelCursor';for(let n=0;n<256;n++){this[key]=(this[key]+1)%256;if(!busy[this[key]])return this[key];}return -1;}
 /** 0482D0 flags8 bit 0 placement branch. Input is the backed work span from
  * the placement owner, including the bytes after the common header. */
 enterInteractivePlacement(actor:NativeWorldActor,placementWork:Uint8Array,talkMode:()=>boolean){
  if(!(actor instanceof NativePoolActor)||actor.characterId===81||!(actor.flags8&1))throw Error('Native0482D0 other actor entry branch unavailable');
  if(!this.lifecycle.owns(actor)||!actor.id||!actor.serial||!actor.physics||!actor.model)
   throw Error('Native046E70 candidate actor/body/model unavailable');
  if(placementWork.byteLength<152)throw Error('Native0482D0 placement work span unavailable');
  const activeTalk=talkMode(),generation=actor.allocationGeneration;
  actor.work.set(placementWork.subarray(0,152));
  actor.update=()=>{
   if(actor.allocationGeneration!==generation||!this.lifecycle.owns(actor))throw Error('Native046E10 actor released');
   const player=this.lifecycle.players.player;
   actor.work[163]=Number(player instanceof NativePoolActor&&player.u16(36)===1);
   if(this.lifecycle.interactionCandidate().kind!=='live')throw Error('Native046E10 task owner unavailable');
   this.interactionTasks.pump();
  };
  actor.physics.flags|=0x8000;
  if(activeTalk)requestNativeActorMotion(actor,1);
  const previous=this.lifecycle.interactionCandidate();
  if(previous.kind==='live'&&previous.actor instanceof NativePoolActor)this.worldCamera?.release(previous.actor);
  this.interactionTasks.reset();
  const idle=(phase:0|1|2)=>{
   if(phase===0){
    requestNativeActorMotion(actor,talkMode()?1:0);
    actor.word(36,0);
   }else if(phase===1&&actor.u16(36)===1){
    if(actor.u16(1370)!==6||actor.work[163])actor.word(36,0);
    else{
     if(!this.worldCamera)throw Error('Native047FA0 active conversation task owner unavailable');
     this.worldCamera.begin(actor,this.interactionTasks,idle,talkMode());
    }
   }
   return 0;
  };
  this.interactionTasks.push(idle);
  this.lifecycle.publishInteractionCandidate(actor);
 }
 /** 05EFA0 publishes action 6 and 0BC730's current/previous command. */
 requestWorldCamera(actor:NativePoolActor){
  const candidate=this.lifecycle.interactionCandidate();
  if(candidate.kind!=='live'||candidate.actor!==actor)throw Error('Native 05EFA0 world camera candidate is no longer live');
  actor.word(1370,6);
  actor.word(38,actor.u16(36));actor.word(36,1);
 }

 /** B1CA0 snapshots work before BA850. A serial mismatch is the native
  * disposal error, even if the pool slot now owns another live actor. */
 releaseInteractionCandidateWork(expected?:NativeWorldActor){
  const slot=this.lifecycle.interactionCandidate();
  if(slot.kind!=='live'||!(slot.actor instanceof NativePoolActor))
   throw Error('NativeB1CA0 CAN NOT DISPOSE WCM: '+slot.kind);
  if(expected&&slot.actor!==expected)throw Error('NativeB1CA0 WCM placement lost its candidate');
  const work=slot.actor.work.slice(0,24);
  this.lifecycle.release(slot.actor);
  return work;
 }
 /** Native mode memset preserves pool/free-list/cache identities. The retained
  * camera-body reference is not nulled;085B80 makes its pool slot inactive. */
 resetModeStorage(address:number){if(this.lifecycle.size)throw Error('Native mode pool reset before actor destruction');if(address===0x85bb0){for(const a of this.actors){a.bytes.fill(0);a.work.fill(0);a.physics=null;a.model=null;a.attachments.fill(null);a.playerTool=null;a.followTarget=null;a.followHistory=null;a.update=null;}return;}if(address===0x85b80){this.bodyBusy.fill(0);for(const b of this.bodies){b.bytes.fill(0);b.actor=null;b.contact=null;b.support=null;}return;}if(address===0x85b20){this.channelBusy.fill(0);for(const c of this.channels){c.bytes.fill(0);c.clearResolvedMotion();}return;}if(address===0x85b50){this.modelBusy.fill(0);for(const m of this.models){m.bytes.fill(0);m.actor=null;m.channels.fill(null);m.motionSet=null;m.parent=null;m.shadow=null;m.resource=null;m.psca=null;}return;}if(address===0x85af0){this.motionSetBusy.fill(0);for(const s of this.motionSets)s.initialize();return;}throw Error('Native mode pool reset address unavailable');}
 private joint(){for(let n=0;n<this.jointLinks.length;n++){if(++this.jointCursor>=this.jointLinks.length-1)this.jointCursor=0;const i=this.jointCursor;if(this.jointLinks[i]>=0)continue;this.jointLinks[i]=0x7fff;this.joints[i*208]=this.joints[i*208+1]=this.joints[i*208+2]=0;this.joints[i*208+3]=1;return i;}return -1;}
 private freeJoints(head:number){for(let n=0;head>=0&&head!==0x7fff;n++){if(n>=this.jointLinks.length||head>=this.jointLinks.length||this.jointLinks[head]<0)throw Error('Native joint chain corrupt');const next=this.jointLinks[head];this.jointLinks[head]=-1;head=next;}}
 allocateChannel(){const i=this.slot('channel');if(i<0)return null;const c=this.channels[i];c.initialize();this.channelBusy[i]=1;return c;}
 allocateBody(){const i=this.slot('body');if(i<0)return null;const b=this.bodies[i];b.initialize();this.bodyBusy[i]=1;return b;}
 /** B9E20 with confirmed301898 initialword-1. BA2D0 releases this SAME set. */
 allocateMotionSet(){for(let n=0;n<256;n++){this.motionSetCursor=(this.motionSetCursor+1)%256;if(this.motionSetBusy[this.motionSetCursor])continue;const s=this.motionSets[this.motionSetCursor];s.initialize();this.motionSetBusy[s.poolIndex]=1;return s;}return null;}
 /** BAC30 uses the motion resource's PSCa bounds without binding its channel. */
 applyMotionBounds(actor:NativePoolActor,id:number){
  if(!this.lifecycle.owns(actor)||!actor.model)throw Error('Native BAC30 common actor/model required');
  const resource=this.resources.motions.get(id);
  if(!resource||!(resource.flags&2))throw Error('Native BAC30 bounds source not resident: '+id);
  initializeNativeActorBounds(actor,sourceView(resource.source),this.bindings.scale());
 }
 /** BA6E0 thenBAC30. This is the normal resident path. Preload uses the
 * existing character preloader; it must not allocate an execution object. */
 bindMotion(actor:NativePoolActor,id:number,slot:0|1=0){if(this.bindings.worldFlags()&0x100000)throw Error('Native BA6E0 requires shared motion preload path');if(!this.lifecycle.owns(actor)||!actor.model?.psca)throw Error('Native BA6E0 common actor/model required');const resource=this.resources.motions.get(id);if(!resource||!(resource.flags&2))throw Error('Native BA6E0 motion not resident: '+id);const source=resource.source,v=new DataView(source.buffer,source.byteOffset,source.length),ptr=(at:number)=>{if(at<0||at+8>source.length)throw Error('Native BA6E0 pointer outside source');const p=v.getBigUint64(at,true);if(p>BigInt(source.length))throw Error('Native BA6E0 pointer outside source');return Number(p);},position=ptr(48),rotation=ptr(56),mip=ptr(128);if(!mip)throw Error('Native BA6E0 MIP source unavailable');const relative=ptr(mip+24),nodes=relative?mip+relative:0;if(nodes>source.length)throw Error('Native BA6E0 nodes outside source');const model=actor.model,c=model.channels[0];if(!c)throw Error('Native BA6E0 primary channel unavailable');let s=model.motionSet;if(!s){s=this.allocateMotionSet();if(!s)throw Error('Native B9E20 motion set pool exhausted');model.motionSet=s;}
 const ps=model.psca!;new DataView(ps.buffer,ps.byteOffset,ps.length).setUint16(6,0,true);const base=552*slot;s.banks[slot]=resource;s.positions[slot]=position?source.subarray(position):null;s.rotations[slot]=rotation?source.subarray(rotation):null;s.nodeTables[slot]=nodes?source.subarray(nodes):null;s.float(base+32,1);for(let i=0;i<ps[4];i++)s.word(base+36+2*i,i);c.flags|=slot===1?0x400:0x200;initializeNativeActorBounds(actor,source,this.bindings.scale());
 }
 releaseBody(body:NativeActorBody){if(this.bodies[body.poolIndex]!==body)throw Error('Native foreign body release');this.bodyBusy[body.poolIndex]=0;body.bytes[0]=0;}
 allocateModel(id:number){const row=this.resources.modelRecipe(id),resource=this.resources.models.get(id);if(!resource||!(resource.flags&2))throw Error('Native BA030 model not resident: '+id);const i=this.slot('model');if(i<0)return null;const model=this.models[i];if(model.bytes[0])this.releaseModel(model);model.bytes.fill(0);model.actor=null;model.parent=null;model.shadow=null;model.channels=[null,null];model.motionSet=null;model.resource=resource;model.psca=sourceView(resource.source);model.word(212,-1);
 model.allocationGeneration++;
 try{const ps=model.psca,v=new DataView(ps.buffer,ps.byteOffset,ps.length);if(v.getUint32(0,true)!==0x61435350)throw Error('Native model PSCa missing');for(let t=0;t<10;t++)model.word(146+2*t,resource.textures[t]?.slot??-1);
 // 1085C0 calls 1014B0 before BA030 allocates the first channel. Its
 // 1013D0 tail returns on the null channel, leaving byte 217 at zero.
 if(ps[8]&0x20)model.word(144,model.u16(144)|0x100);
 model.float(120,1);model.float(124,1);model.bytes[220]=255;model.flags=16;let previous=-1;
 for(let n=0;n<ps[4];n++){const joint=this.joint();if(joint<0){this.freeJoints(model.i16(212));model.word(212,-1);return null;}if(previous<0)model.word(212,joint);else this.jointLinks[previous]=joint;previous=joint;}
 const b=bounds(ps);if(b.count){if(ps[b.at])for(const [from,to]of [[4,108],[20,112],[32,116]])model.dword(to,b.v.getUint32(b.at+from,true));if(b.count>=2&&ps[b.at+36]){model.dword(100,b.v.getUint32(b.at+40,true));model.dword(104,b.v.getUint32(b.at+68,true));}}
 model.bytes[0]=1;model.bytes.set(row.subarray(88,128),168);if(new DataView(row.buffer,row.byteOffset,row.length).getInt8(142)>=0)model.channels[0]=this.allocateChannel();this.modelBusy[i]=1;return model;
 }catch(error){this.freeJoints(model.i16(212));model.word(212,-1);model.bytes[0]=0;throw error;}}
 releaseModel(model:NativeActorModel<T>){if(this.models[model.poolIndex]!==model)throw Error('Native foreign model release');if(model.bytes[0]>127||model.bytes[222]||model.bytes.subarray(80,88).some(v=>v))throw Error('Native special model destructor owner unavailable');this.modelBusy[model.poolIndex]=0;if(model.motionSet){const s=model.motionSet;if(this.motionSets[s.poolIndex]!==s||!this.motionSetBusy[s.poolIndex])throw Error('Native foreign motion set release');this.motionSetBusy[s.poolIndex]=0;s.initialize();model.motionSet=null;}for(const c of model.channels)if(c){this.channelBusy[c.poolIndex]=0;c.bytes[0]=0;c.clearResolvedMotion();}if(model.bytes[0]){this.freeJoints(model.i16(212));model.bytes[1]=0;model.bytes[0]=0;}}
 /** BAA50 fills newly allocated parts for BA520 and the live BA950 swap. */
 private initializeParts(a:NativePoolActor,id:number,row:Uint8Array){
 const r=new DataView(row.buffer,row.byteOffset,row.length);
 a.id=id;a.flags=r.getUint32(128,true);a.flags8=r.getUint32(132,true);a.word(70,-1);const b=a.physics,m=a.model;
 if(b){b.flags=r.getUint16(144,true);b.slopeLimit=45;b.word(6,-1);b.maxDrop=100;b.dword(64,977574822);if(a.flags&1)b.flags|=0x400;if(m?.psca){const box=bounds(m.psca);if(box.count&&(box.count<2||!m.psca[box.at+36]))b.flags|=0x10;}}
 if(m?.psca){if(m.channels[0])m.channels[0].word(2,r.getUint16(142,true));m.bytes[216]=row[151];m.flags=r.getUint16(146,true)|0x10;m.parent=null;m.word(144,m.u16(144)|0x40);if(this.bindings.worldFlags()&0x20)m.flags|=0x40;initializeNativeActorBounds(a,m.psca,this.bindings.scale());}
 if(b){if(r.getInt16(138,true)>0)b.halfX=f(r.getInt16(138,true)/1000);if(r.getInt16(140,true)>0)b.halfY=f(r.getInt16(140,true)/1000);}
 }
 /** BA950 replaces the model/body on the registered actor. Prepare both new
  * parts before retiring the live pair so pool exhaustion cannot orphan it. */
 replaceParts(actor:NativePoolActor,id:number,releaseAttachments:()=>void){
  if(this.bindings.worldFlags()&0x100000||!this.lifecycle.owns(actor)||!actor.model||!actor.physics)
   throw Error('Native BA950 requires a live actor in normal mode');
  const row=this.resources.modelRecipe(id),oldModel=actor.model as NativeActorModel<T>,oldBody=actor.physics;
  const model=this.allocateModel(id);
  if(!model)throw Error('Native BA950 replacement model allocation failed');
  if(row[142]<128&&!model.channels[0]){
   this.releaseModel(model);throw Error('Native BA950 replacement channel allocation failed');
  }
  const body=this.allocateBody();
  if(!body){this.releaseModel(model);throw Error('Native BA950 replacement body allocation failed');}
  const {id:oldId,flags,flags8}=actor,extra=actor.u16(70);
  actor.model=model;actor.physics=body;model.actor=actor;body.actor=actor;
  let newFlags:number,newFlags8:number;
  try{this.initializeParts(actor,id,row);}
  catch(error){this.releaseModel(model);this.releaseBody(body);throw error;}
  finally{
   newFlags=actor.flags;newFlags8=actor.flags8;
   actor.model=oldModel;actor.physics=oldBody;actor.id=oldId;actor.flags=flags;actor.flags8=flags8;actor.word(70,extra);
  }
  try{releaseAttachments();this.releaseModel(oldModel);this.releaseBody(oldBody);}
  catch(error){this.releaseModel(model);this.releaseBody(body);throw error;}
  actor.model=model;actor.physics=body;actor.id=id;actor.flags=newFlags;actor.flags8=newFlags8;actor.word(70,-1);
 }
 allocate(id:number,options=0){if(this.bindings.worldFlags()&0x100000)throw Error('Native actor allocation requires normal mode; use shared character preloader');const row=this.resources.modelRecipe(id),resident=this.resources.models.get(id);if(!resident||!(resident.flags&2))throw Error('Native BA520 model not resident: '+id);const allocation=this.lifecycle.take();if(!allocation)return null;const a=allocation.actor as NativePoolActor;a.allocationGeneration++;a.bytes.fill(0);a.work.fill(0);a.physics=null;a.model=null;a.attachments.fill(null);a.playerTool=null;a.followTarget=null;a.followHistory=null;a.update=null;a.word(54,a.poolIndex);
 try{if(!(options&2)){const model=this.allocateModel(id);if(!model){this.lifecycle.release(a);return null;}a.model=model as NativeActorModel;model.actor=a;}if(!(options&1)){const body=this.allocateBody();if(!body){if(a.model)this.releaseModel(a.model as NativeActorModel<T>);this.lifecycle.release(a);return null;}a.physics=body;body.actor=a;}if(options&8){if(!a.model)throw Error('Native actor option8 requires model');a.model.word(136,4099);}
 this.initializeParts(a,id,row);
 a.serial=this.serialCounter;this.serialCounter=this.serialCounter===-1?1:(this.serialCounter+1)|0;a.word(56,-1);return a;
 }catch(error){if(a.model&&this.modelBusy[a.model.poolIndex])this.releaseModel(a.model as NativeActorModel<T>);if(a.physics&&this.bodyBusy[a.physics.poolIndex])this.releaseBody(a.physics);a.id=0;this.lifecycle.release(a);throw error;}}
}
