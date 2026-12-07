import {World3D,type ModelInstance3D}from'./world3d.ts';
import {type decodeNativeBnc,type ModelPrimitive}from'./bnc-model.ts';import {BncAnimation,MotionPlayer}from'./bnc-animation.ts';
import {identityMatrix,multiplyAffine}from'./model-transform.ts';
import type {NativeActorModel} from './native-actor-pool.ts';
import type {NativeModelDrawStyle} from './renderer3d.ts';

const white=[1,1,1,1] as const;
const additive:NativeModelDrawStyle={blend:'source-alpha-additive',depthWrite:true};
const opacity:NativeModelDrawStyle={blend:'alpha',depthWrite:true};
const f=Math.fround;

/** 119900/10EAC0 sort transparent packets on clip W. Attached models
 * inherit their parent's projection point but retain their own bias. */
export function nativeModelDrawBucket(model:NativeActorModel,root:NativeActorModel,matrix:Float32Array,
 yaw:number,near:number,far:number){
 const explicit=model.i16(136);
 if(explicit)return explicit;
 const x=f(root.position[0]+f(f(Math.cos(yaw))*root.f32(108)));
 const y=f(root.position[1]+f(f(Math.sin(yaw))*root.f32(108)));
 const z=f(root.position[2]+f(f(root.f32(112)+root.f32(116))*.5));
 const clipW=f(f(f(f(x*matrix[3])+f(y*matrix[7]))+f(z*matrix[11]))+matrix[15]);
 const biased=f(clipW+f(model.view.getInt8(216)*f(.08)));
 if(biased<=0)return 4095;
 const base=100; // 085350 seeds 802E0C for the ordinary world view.
 const bucket=base-Math.trunc(f(f(f(biased-far)*-4086)/f(near-far)));
 return Math.min(4094,Math.max(base+2,bucket));
}

/** 119900 stages the model alpha byte for 117A40's explicit blend overrides.
 * The 128 sentinel selects zero for the override and retains the depth draw. */
export function prepareNativeModelMaterial(instance:ModelInstance3D,model:NativeActorModel,part:ModelPrimitive){
 const flags=model.u32(248);
 instance.style=undefined;
 instance.tint=white;
 if((flags&0x800000)||(part.materialFlags&0x60))return; // Separate depth modes.
 if(flags&0x10000000)instance.style=opacity; // 118079 forces SRC_ALPHA/INV_SRC_ALPHA with depth writes.
 else if((flags&0x200000)&&(part.flags&2)&&part.materialFlags===2&&
         !part.textureSlots?.some((slot,index)=>index>0&&slot>0))instance.style=additive;
 else return;
 const alpha=model.bytes[217],packed=flags&0x400000?model.u32(140):0x80808080;
 instance.tint=[(packed>>>16&255)/128,(packed>>>8&255)/128,(packed&255)/128,alpha<128?alpha/128:0];
}
/** Runtime object owns model instances, motion state, transform and GPU lifetime.
 * Native actor AI/collision/LIN spawn adapters are separate consumers.
 */
export class CharacterObject {
 readonly instances:ModelInstance3D[]=[];readonly transform=identityMatrix();motion?:MotionPlayer;
 poseMatrices:Float32Array[]=[];private parent?:CharacterObject;private parentBone=0;
 private children=new Set<CharacterObject>();
 private poseOutput?:Float32Array[];private attachedParentPose=new Float32Array(16);private parentPoseCached=false;private attachmentScratch=new Float32Array(16);
 private world:World3D;private model:ReturnType<typeof decodeNativeBnc>;private lastFrame=-1;private dead=false;
 private worldPose:boolean;
 private materialUvOffsets?:Float32Array;
 constructor(world:World3D,model:ReturnType<typeof decodeNativeBnc>,idBase:number,textures:Map<number,number>,worldPose=false){
  this.worldPose=worldPose;
  this.world=world;this.model=model;
  try{for(const [i,part]of model.primitives.entries()){const geometry=world.upload(part);let instance:ModelInstance3D;
   try{instance=world.add(idBase+i,geometry,this.transform,{tint:[1,1,1,1]});}catch(e){world.releaseGeometry(geometry);throw e;}
   this.instances.push(instance);instance.texture=textures.get(part.textureSlot);if(instance.texture===undefined)throw new Error('Missing character texture');instance.skin={matrices:new Float32Array(256),offsets:part.skin.offsets};}}
  catch(e){this.destroy();throw e;}if(!worldPose)this.setPose(model.bindPose);
 }
 /** The gameplay joint pool supplies world-space matrices. Instance transforms
  * stay identity and the presentation never advances or owns a motion channel. */
 prepareWorldPose(write:(palette:readonly number[],matrices:Float32Array)=>void){
  if(this.dead||!this.worldPose)throw Error('Character requires a live external pose binding');
  for(let i=0;i<this.instances.length;i++)write(this.model.primitives[i].palette,this.instances[i].skin!.matrices);
 }
 /** 119900 advances the shared PCHR tracks and copies seven offsets into
  * each prepared model packet. A held model can still sample current offsets. */
 prepareMaterialUvs(frame:number,integerDelta:number,held:boolean){
  const animation=this.model.uvAnimation;
  if(!animation)return;
  if(!held)animation.advance(frame,integerDelta);
  const offsets=this.materialUvOffsets??=new Float32Array(16);
  offsets.set(animation.offsets.subarray(0,offsets.length));
  for(const instance of this.instances)instance.materialUvOffsets=offsets;
 }
 private setPose(matrices:Float32Array[]){if(matrices.length!==this.model.nodeCount)throw new Error('Motion/model node mismatch');this.poseMatrices=matrices;const parent=this.parent?.poseMatrices[this.parentBone];for(let i=0;i<this.instances.length;i++){const part=this.model.primitives[i],skin=this.instances[i].skin!;for(let j=0;j<part.palette.length;j++){const bone=part.palette[j];skin.matrices.set(parent?multiplyAffine(matrices[bone],parent,this.attachmentScratch):matrices[bone],j*16);}}if(parent){this.attachedParentPose.set(parent);this.parentPoseCached=true;}else this.parentPoseCached=false;}
 private parentPoseChanged(){const parent=this.parent?.poseMatrices[this.parentBone];if(!parent)return false;if(!this.parentPoseCached)return true;for(let i=0;i<16;i++)if(!Object.is(parent[i],this.attachedParentPose[i]))return true;return false;}
 attachTo(parent:CharacterObject,bone:number){if(this.dead||parent.dead||this.worldPose||parent.worldPose||parent===this||!Number.isInteger(bone)||bone<0||bone>=parent.model.nodeCount)throw new Error('Invalid character attachment');let p:CharacterObject|undefined=parent;while(p){if(p===this)throw new Error('Character attachment cycle');p=p.parent;}this.parent?.children.delete(this);this.parent=parent;parent.children.add(this);this.parentBone=bone;this.setPose(this.poseMatrices);}
 play(animation:BncAnimation,clip:number){if(this.dead||this.worldPose)throw new Error('Character cannot own preview motion');if(animation.nodeCount!==this.model.nodeCount)throw new Error('Animation requires matching skeleton');const motion=new MotionPlayer(animation,clip),output=animation.createPoseBuffer();animation.poseInto(motion.frame,output);this.setPose(output);this.poseOutput=output;this.motion=motion;this.lastFrame=motion.frame;}
 update(nativeUnits:number){if(this.dead)return;this.motion?.advance(nativeUnits);if(this.motion&&this.motion.frame!==this.lastFrame){this.motion.animation.poseInto(this.motion.frame,this.poseOutput!);this.setPose(this.poseOutput!);this.lastFrame=this.motion.frame;}else if(this.parentPoseChanged())this.setPose(this.poseMatrices);for(const instance of this.instances){let changed=false;for(let i=0;i<16;i++)if(!Object.is(instance.local[i],this.transform[i])){changed=true;break;}if(changed)instance.local.set(this.transform);}}
 destroy(){if(this.dead)return;this.dead=true;for(const child of this.children)child.destroy();this.children.clear();this.parent?.children.delete(this);this.parent=undefined;for(const instance of this.instances){this.world.remove(instance.id);this.world.releaseGeometry(instance.geometry);}this.instances.length=0;this.motion=undefined;}
}
