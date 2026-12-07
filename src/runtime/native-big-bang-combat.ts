import type {NativeActorModel,NativePoolActor} from './native-actor-pool.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeRadialSurface} from './renderer3d.ts';

export type NativeBigBangTuning={
 readonly reactionThresholds:readonly number[];
 readonly smokeThresholds:readonly number[];
 readonly scriptedDamageScale:number;
};

/** 01E2C0 reads both ordered damage thresholds from PARAMS64. */
export function nativeBigBangTuning(parameters:DataView,base:number):NativeBigBangTuning{
 const four=(offset:number)=>Array.from({length:4},(_,i)=>parameters.getInt32(base+offset+4*i,true));
 return {reactionThresholds:four(5432),smokeThresholds:four(5452),scriptedDamageScale:parameters.getInt32(base+5552,true)};
}

/** Big Bang's actor work owns the active weak point, separate HP and both
 * damage milestones. A matching round reaches 01E2C0 via 017C10. */
export function applyNativeBigBangWeakPoint(boss:NativePoolActor,selection:number,damage:number,tuning:NativeBigBangTuning,
 setFlag:((flag:number)=>void)|undefined){
 const work=boss.workView,max=work.getInt16(98,true);
 if(boss.id!==118||max<=0)throw Error('Native 017C10 Big Bang work unavailable');
 const weakPoint=work.getUint8(118);
 if(!work.getUint8(120)||selection<0||selection>3||weakPoint!==(selection===0?4:selection))return false;
 const body=boss.model,head=boss.attachments[0]?.model;
 if(!body||!head||head.parent!==body)throw Error('Native 018060 Big Bang head model unavailable');
 const action=work.getUint16(144,true),before=work.getInt16(96,true);
 const amount=action===13||action===14?Math.trunc(Math.imul(damage,tuning.scriptedDamageScale)/1000):damage;
 const hp=Math.max(0,((before-amount)<<16)>>16);
 const flags=work.getUint8(176),firstHalf=hp<Math.trunc(max/2)&&!(flags&8);
 if(firstHalf&&!setFlag)throw Error('Native 01E351 Big Bang script flag owner unavailable');
 work.setInt16(96,hp,true);
 if(firstHalf){work.setUint8(176,flags|8);setFlag!(1484);}
 const oldDamage=max-before,totalDamage=max-hp;
 work.setUint8(112,Math.min(127,work.getUint8(112)+1));
 for(const [i,threshold] of tuning.reactionThresholds.entries())if(oldDamage<threshold&&threshold<=totalDamage)work.setUint8(113,i+1);
 for(const [i,threshold] of tuning.smokeThresholds.entries()){
  if(threshold<=0||threshold>totalDamage)break;
  work.setUint8(114,i+1);
 }
 body.dword(248,body.u32(248)|0x40000);
 head.dword(248,head.u32(248)|0x40000);
 return true;
}

// 2DE7B0, the authored RGB table passed to 11BE60.
const impactColors=[[0,0,0],[1,0,21/255],[1,1,2/255],[2/255,254/255,1],[1/255,128/255,254/255]] as const;
type Lease={actor:NativePoolActor;generation:number;model:NativeActorModel;modelGeneration:number};
const borrow=(actor:NativePoolActor,model:NativeActorModel):Lease=>
 ({actor,generation:actor.allocationGeneration,model,modelGeneration:model.allocationGeneration});

/** 018060 -> 12A990. One render slot is shared by the head and body, with
 * its centre sampled once from the head's canonical bone 8 after phase 4. */
export class NativeBigBangImpact {
 private head?:Lease;
 private body?:Lease;
 private rgb:readonly [number,number,number]=impactColors[0];
 private alpha=0;
 private offset=0;
 private elapsed=0;
 private phase:0|1|2|3=0;
 private surface?:NativeRadialSurface;
 private live(lease:Lease){
  const {actor,model}=lease;
  return actor.serial&&lease.generation===actor.allocationGeneration&&actor.model===model&&lease.modelGeneration===model.allocationGeneration?model:null;
 }
 start(body:NativePoolActor){
  const head=body.attachments[0];
  const color=impactColors[body.workView.getUint8(118)];
  if(!head?.model||!body.model||!color)throw Error('Native 018060 Big Bang radial surface unavailable');
  this.head=borrow(head,head.model);this.body=borrow(body,body.model);
  this.rgb=color;this.offset=0;this.elapsed=0;this.phase=1;
 }
 advance(amount:number,pose:NativeModelPose,clock:NativeWorldClock){
  if(!this.head||!this.body)return;
  const head=this.live(this.head);
  if(!head||!this.live(this.body)){this.clear();return;}
  if(this.phase===1){this.alpha=1;this.phase=2;}
  else if(this.phase===2){this.elapsed+=amount;if(this.elapsed>=4)this.phase=3;}
  else this.alpha=Math.max(0,this.alpha-.5);
  if(!this.alpha){this.clear();return;}
  pose.evaluate(head,clock);
  const center=pose.bonePoint(head,8,[0,0,0]);
  // 12AB85 wraps only when the next shift strictly exceeds the period.
  this.offset+=20;if(this.offset>700)this.offset-=700;
  this.surface={center,offset:this.offset,color:[...this.rgb,this.alpha]};
 }
 forModel(model:NativeActorModel){
  if((this.head&&this.live(this.head)===model)||(this.body&&this.live(this.body)===model))return this.surface;
 }
 clear(){this.head=undefined;this.body=undefined;this.surface=undefined;this.alpha=0;this.phase=0;}
}
