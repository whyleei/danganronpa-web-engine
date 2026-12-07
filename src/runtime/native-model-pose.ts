import {BncAnimation,nativePoseQuaternion,poseMatrixFromQuaternion} from './bnc-animation.ts';
import {multiplyAffine,nativeModelMatrixInto,selectPoseRecords} from './model-transform.ts';
import type {NativeActorModel,NativeActorPool,NativePoolActor} from './native-actor-pool.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {ModelPrimitive} from './bnc-model.ts';
import type {SkinPose} from './renderer3d.ts';

const f=Math.fround;
const valid=0x1000;
const blend=(a:number,b:number,t:number)=>t===1?b:t===0?a:f(a+f(f(b-a)*t));
const shadowCastersPerView=64;

/** 002D77/002DCD apply the committed view before the model is evaluated. */
export function prepareNativeCameraFacing(actor:NativePoolActor,yaw:number,pitch:number){
 const {model,physics}=actor;
 if(!(actor.stageFlags&0x4000)||!model)return;
 const heading=f(f(yaw)+f(Math.PI));
 const rotation=f(pitch);
 const useParentRoot=model.parent!==null&&model.i16(224)===0;
 if(model.heading!==heading||model.f32(128)!==rotation||useParentRoot)model.flags&=~valid;
 model.heading=heading;
 model.float(128,rotation);
 if(physics)physics.heading=heading;
 if(useParentRoot)model.word(224,0x7fff);
}

/** 120830 follows the shortest arc, using a linear blend for nearby quaternions. */
function blendRotation(a:Float32Array,b:Float32Array,t:number,out:Float32Array){
 if(t===0){out.set(a);return;}
 const dot=a[0]*b[0]+a[1]*b[1]+a[2]*b[2]+a[3]*b[3];
 let x=1-t,y=t;
 if(1-Math.abs(dot)>.001){
  const theta=Math.acos(Math.abs(dot)),scale=Math.sin(theta);
  x=Math.sin((1-t)*theta)/scale;y=Math.sin(t*theta)/scale;
 }
 if(dot<0)y=-y;
 for(let i=0;i<4;i++)out[i]=f(a[i]*x+b[i]*y);
}

type Joint={offset:number;applied:Float32Array;target:Float32Array;appliedRotation:Float32Array;
 targetRotation:Float32Array;matrix:Float32Array;basis?:Float32Array;worldBasis?:Float32Array};
type Pose={generation:number;skeleton:BncAnimation;joints:Joint[];children:number[][];order:number[];visited:Uint8Array};
export type NativeShadowCaster={
 model:NativeActorModel;
 draws:{primitive:ModelPrimitive;skin:SkinPose}[];
};

/** 1082E0/1073B0 writes the allocated joint records. The same matrix views
 * are used for 108180, 107140 attachments and the GPU bone palette. */
export class NativeModelPose {
 readonly counts={evaluations:0,bounds:0,attachments:0,renderModels:0,palettes:0};
 private skeletons=new WeakMap<Uint8Array,BncAnimation>();
 private poses=new WeakMap<NativeActorModel,Pose>();
 private computing=new Set<NativeActorModel>();
 private local=new Float32Array(16);
 private key=new Float32Array(7);
 private rotation=new Float32Array(4);
 private bytes:DataView;
 private pool:Pick<NativeActorPool<unknown>,'joints'|'jointLinks'|'modelBusy'>;
 constructor(pool:Pick<NativeActorPool<unknown>,'joints'|'jointLinks'|'modelBusy'>){
  this.pool=pool;
  const p=pool.joints;this.bytes=new DataView(p.buffer,p.byteOffset,p.byteLength);
 }
 private skeleton(source:Uint8Array){let s=this.skeletons.get(source);if(!s){s=new BncAnimation(source);this.skeletons.set(source,s);}return s;}
 private state(model:NativeActorModel):Pose{
  if(!this.pool.modelBusy[model.poolIndex]||!model.psca)throw Error('Native107FE0 model is not resident');
  const existing=this.poses.get(model);
  if(existing?.generation===model.allocationGeneration)return existing;
  const skeleton=this.skeleton(model.psca),n=skeleton.nodeCount;
  const pool=this.pool.joints,floatPool=new Float32Array(pool.buffer,pool.byteOffset,pool.byteLength/4);
  const indices=selectPoseRecords(model.i16(212),n,this.pool.jointLinks,floatPool);
  if(!n||indices.includes(this.pool.jointLinks.length-1)||new Set(indices).size!==n)throw Error('Native107FE0 incomplete joint chain');
  const joints=Array.from(indices,i=>{
   const offset=i*208,view=(at:number,length:number)=>new Float32Array(pool.buffer,pool.byteOffset+offset+at,length);
   return {offset,applied:view(64,4),target:view(96,4),targetRotation:view(112,4),appliedRotation:view(128,4),matrix:view(144,16)};
  });
  const order:number[]=[],visited=new Uint8Array(n);
  const children:number[][]=Array.from({length:n},()=>[]);
  for(let i=0;i<n;i++){const p=skeleton.parentNode(i);if(p>=0)children[p].push(i);}
  function visit(i:number){
   if(visited[i])throw Error('Invalid PSCa root traversal');
   visited[i]=1;order.push(i);
   for(const child of children[i])visit(child);
  }
  for(const root of skeleton.poseRoots()){
   if(skeleton.parentNode(root)>=0)throw Error('PSCa root has a parent');
   visit(root);
  }
  visited[n-1]=1;
  const pose={generation:model.allocationGeneration,skeleton,joints,children,order,visited};
  this.poses.set(model,pose);return pose;
 }
 evaluate(model:NativeActorModel,clock:NativeWorldClock):void{
  const pose=this.state(model);
  if(model.flags&valid)return;
  if(this.computing.has(model))throw Error('Native pose attachment cycle');
  this.computing.add(model);
  try{
   const {joints,skeleton}=pose;
   const flags=model.flags;
   if(flags&0x200)throw Error('Native108360 copied pose owner unavailable');
   // 104C00 initializes the selector at 802E10 to joint 0. Steam has no
   // other writer. 106810 forces the selected joint's quaternion for this pass.
   const resetJoint=flags&0x20?0:-1;
   const parent=model.parent;
   const root=joints.at(-1)!.matrix;
   const bone=model.i16(224);
   let [x,y,z]=model.position;
   if(parent){
    this.evaluate(parent,clock);
    this.counts.attachments++;
    if(bone<0){
     const m=this.matrix(parent,-bone);
     const point=model.position;
     x=f(point[0]*m[0]+point[1]*m[4]+point[2]*m[8]+m[12]);
     y=f(point[0]*m[1]+point[1]*m[5]+point[2]*m[9]+m[13]);
     z=f(point[0]*m[2]+point[1]*m[6]+point[2]*m[10]+m[14]);
    }
   }
   const attached=parent&&bone>=0;
   nativeModelMatrixInto(attached?this.local:root,model.f32(120),model.f32(124),
    model.f32(128),model.f32(132),f(model.heading+(attached?0:f(Math.PI/2))),x,y,z);
   if(attached)multiplyAffine(this.local,this.matrix(parent,bone===0x7fff?-1:bone),root);

   const pool=this.pool.joints,head=joints[0].offset;
   const reset=!!(flags&0x10)||!!(pool[head+3]&1);
   const skipSmooth=reset||!!(flags&0x800);
   const channels=model.channels;
   const primary=channels[0],bankFlags=primary?.flags??0;
   const bankIndex=Number(!!(bankFlags&0x400));
   const bank=(bankFlags&0x600)?model.motionSet?.banks[bankIndex]:null;
   if((bankFlags&0x600)&&!bank)throw Error('Native106C80 external pose bank unavailable');
   const primaryFrame=primary?.frame??0;
   const frames=[primaryFrame,channels[1]?.frame??primaryFrame];
   const factor=channels.map(c=>c&&!reset?c.interpolation:1);
   const smooth=channels.map(c=>!c||c.directoryFlags<=10?1:Math.min(1,f(f(10/c.directoryFlags)*clock.floatingDelta/32)));
   for(const i of pose.order){
    const joint=joints[i],offset=joint.offset;
    const ticks=this.bytes.getInt16(offset,true);
    const parentIndex=skeleton.parentNode(i);
    const parentMatrix=parentIndex<0?root:joints[parentIndex].matrix;
    if(joint.worldBasis){
     joint.matrix.set(joint.worldBasis);
     continue;
    }
    if(joint.basis){
     multiplyAffine(joint.basis,parentMatrix,joint.matrix);
     continue;
    }
    if(ticks<-1)throw Error('Native106810 special joint transform unavailable');
    const channel=pool[offset+2];
    if(channel>1)throw Error('Native106C80 joint channel outside model');
    let available=true,weight=factor[channel];
    if(ticks>0){
     const saved=new Float64Array(pool.buffer,pool.byteOffset+offset+8,7);
     this.key.set(saved);
     if(weight!==0){
      let remaining=reset?0:ticks-clock.integerDelta;
      weight=remaining<=clock.integerDelta?1:Math.min(1,f(clock.floatingDelta/remaining));
      if(weight===1)remaining=model.bytes[144]&0x40?1:0;
      this.bytes.setInt16(offset,remaining,true);
     }
    }else{
     const mapped=bank?model.motionSet!.i16(552*bankIndex+36+2*i):i;
     available=mapped>=0&&(bank?bank.motion:skeleton).sampleLocal(mapped,frames[channel],this.key);
    }
    if(!available||this.key[0]===999){
     if(joint.applied[0]===999){joint.matrix.set(parentMatrix);continue;}
     this.key.fill(0);this.key[3]=1;
    }
    const {target,targetRotation,applied,appliedRotation}=joint;
    const second=skipSmooth||(skeleton.nodeFlags(i)&0x40)?1:smooth[channel];
    for(let j=0;j<4;j++){
     target[j]=reset?this.key[j]:blend(target[j],this.key[j],weight);
     applied[j]=blend(applied[j],target[j],second);
    }
    nativePoseQuaternion(this.key[4],this.key[5],this.key[6],this.rotation);
    if(reset||i===resetJoint)targetRotation.set(this.rotation);else blendRotation(targetRotation,this.rotation,weight,targetRotation);
    if(i===resetJoint)appliedRotation.set(targetRotation);
    else blendRotation(appliedRotation,targetRotation,second,appliedRotation);
    poseMatrixFromQuaternion(applied[0],applied[1],applied[2],applied[3],appliedRotation,this.local);
    multiplyAffine(this.local,parentMatrix,joint.matrix);
   }
   pool[head+3]&=~1;
   for(const c of channels)if(c)c.interpolation=0;
   model.flags=(flags&~0x30)|valid;
   this.counts.evaluations++;
  }finally{this.computing.delete(model);}
 }
 private matrix(model:NativeActorModel,part:number){
  const {skeleton,joints,visited}=this.state(model);
  const node=skeleton.partNode(part);
  if(!(model.flags&valid)||!visited[node])throw Error('Native joint matrix is not evaluated');
  return joints[node].matrix;
 }

 /** 107A30 registers a borrowed joint matrix for the next pose evaluation. */
 setJointBasis(model:NativeActorModel,part:number,basis:Float32Array){
  const {skeleton,joints}=this.state(model);
  const node=skeleton.partNode(part);
  if(!joints[node])throw Error('Native107A30 joint outside pose');
  joints[node].worldBasis=undefined;
  joints[node].basis=basis;
 }
 /** 1076B0 releases the external basis owned by a completed action. */
 releaseJointBasis(model:NativeActorModel,part:number,basis:Float32Array){
  const {skeleton,joints}=this.state(model),joint=joints[skeleton.partNode(part)];
  if(joint?.basis!==basis)return;
  joint.basis=undefined;
  this.bytes.setInt16(joint.offset,0,true);
 }
 /** 1079A0 / 106810(-4) uses a borrowed world matrix for a detached part. */
 freezeJointFrom(model:NativeActorModel,part:number,source:NativeActorModel,sourcePart:number){
  const {skeleton,joints}=this.state(model),node=skeleton.partNode(part);
  if(!joints[node])throw Error('Native1079A0 joint outside pose');
  joints[node].basis=undefined;
  joints[node].worldBasis=this.matrix(source,sourcePart).slice();
  model.flags&=~valid;
 }
 /** 107EF0 writes joint+2 at the selected part and every descendant. The
  * committed matrices keep their normal validity until the next pose update. */
 setMotionChannel(model:NativeActorModel,part:number,channel:0|1){
  if(!model.channels[channel])throw Error('Native107EF0 motion channel unavailable');
  const {skeleton,joints,children,visited}=this.state(model);
  const root=skeleton.partNode(part);
  if(!Number.isInteger(part)||part<0||!visited[root]||root===joints.length-1)
   throw Error('Native107EF0 skeletal subtree unavailable');
  const pending=[root];
  for(let i=0;i<pending.length;i++){
   const node=pending[i];
   this.bytes.setUint8(joints[node].offset+2,channel);
   pending.push(...children[node]);
  }
 }
 /** 1076B0 cancels the selected joint's timed transform. */
 clearJointTimer(model:NativeActorModel,part:number){
  const {skeleton,joints,visited}=this.state(model),node=skeleton.partNode(part);
  if(!visited[node]||node===joints.length-1)throw Error('Native1076B0 joint unavailable');
  this.bytes.setInt16(joints[node].offset,0,true);
 }
 /** 1078F0 samples the model's embedded primary clip and freezes the part
  * through the ordinary 107AC0 timer. Missing part IDs are skipped by 049E50. */
 setPartMotionEnabled(model:NativeActorModel,part:number,enabled:boolean,motion:NativeModelMotion){
  const {skeleton,joints,visited}=this.state(model),node=skeleton.findPartNode(part);
  if(node<0)return false;
  if(!visited[node]||node===joints.length-1)throw Error('Native 049E50 part joint unavailable');
  const offset=joints[node].offset;
  if(enabled)this.bytes.setInt16(offset,0,true);
  else{
   const channel=model.channels[0],clip=channel?.clip??0;
   let frame=0;
   if(clip>=0){
    const key=motion.bank(model.psca!).getClip(clip)?.keys[channel?.keyIndex??0];
    frame=key?.frame??-1;
   }
   if(frame<0)this.key.fill(0);
   else if(!skeleton.sampleLocal(node,frame,this.key)){this.key.fill(0);this.key[3]=1;}
   new Float64Array(this.pool.joints.buffer,this.pool.joints.byteOffset+offset+8,7).set(this.key);
   this.bytes.setInt16(offset,32,true);
  }
  model.flags&=~valid;
  return true;
 }
 /** 107BB0 keeps the current joint translation/scale and overrides rotation. */
 setJointRotation(model:NativeActorModel,part:number,angles:readonly [number,number,number],frames:number){
  const {skeleton,joints,visited}=this.state(model),node=skeleton.partNode(part);
  if(!visited[node]||node===joints.length-1)throw Error('Native107BB0 joint unavailable');
  if(!Number.isInteger(frames)||frames<1||frames>1023||!angles.every(Number.isFinite))
   throw Error('Invalid native timed joint rotation');
  const joint=joints[node],offset=joint.offset;
  if(model.flags&valid)this.key.set(joint.applied);
  else if(!skeleton.sampleLocal(node,0,this.key)){this.key.fill(0);this.key[3]=1;}
  this.bytes.setInt16(offset,32*frames,true);
  for(let i=0;i<4;i++)this.bytes.setFloat64(offset+8+8*i,this.key[i],true);
  for(let i=0;i<3;i++)this.bytes.setFloat64(offset+40+8*i,f(angles[i]),true);
 }
 bonePosition(model:NativeActorModel,part:number,out:Float32Array,offset:number){
  const m=this.matrix(model,part);
  out[offset]=m[12];out[offset+1]=m[13];out[offset+2]=m[14];this.counts.bounds++;
 }
 /** 108180/10EA20 transforms an authored point by the committed joint matrix. */
 bonePoint(model:NativeActorModel,part:number,local:readonly [number,number,number]):[number,number,number]{
  const m=this.matrix(model,part),[x,y,z]=local;
  const axis=(i:number)=>f(f(f(f(m[i]*x)+f(m[4+i]*y))+f(m[8+i]*z))+m[12+i]);
  return [axis(0),axis(1),axis(2)];
 }
 renderPalette(model:NativeActorModel,bones:readonly number[],out:Float32Array){
  for(let i=0;i<bones.length;i++)out.set(this.matrix(model,bones[i]),16*i);
  this.counts.palettes++;
 }

 /** 119900 collects shadow meshes in main-model submission order. 11A580
  * indexes the submitting model's joint chain with the shadow mesh palette. */
 prepareShadowCasters(models:Iterable<NativeActorModel>,focus:readonly [number,number],halfWidth:number){
  const limit=f(f(halfWidth+20)**2);
  const casters:NativeShadowCaster[]=[];
  for(const model of models){
   if(casters.length===shadowCastersPerView)break;
   const shadow=model.shadow;
   if((model.flags&3)!==2||!shadow)continue;
   if(!model.parent){
    const dx=f(model.position[0]-focus[0]),dy=f(model.position[1]-focus[1]);
    if(f(f(dx*dx)+f(dy*dy))>=limit)continue;
   }
   const shape=shadow.resource?.model;
   if(!this.pool.modelBusy[shadow.poolIndex]||!shape||!('primitives' in shape))
    throw Error('Native 119900 shadow GPU packet unavailable');
   const draws=shape.primitives.map(primitive=>{
    const matrices=new Float32Array(16*16);
    this.renderPalette(model,primitive.palette,matrices);
    // Shader 67 uses the same first-influence offset as ordinary skinning.
    // Shader 66 has one influence, so no offset enters its vertex position.
    return {primitive,skin:{matrices,offsets:primitive.skin.offsets}};
   });
   casters.push({model,draws});
  }
  return casters;
 }
}
