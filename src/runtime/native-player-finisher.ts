import type {NativePoolActor} from './native-actor-pool.ts';
import {nativeDegreesToRadians} from './native-camera.ts';
import type {NativeFinisherPlan,NativeFinisherTarget} from './native-finisher-selection.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import {requestNativePlayerMotion} from './native-player-motion-request.ts';
import type {NativePlayerScissors} from './native-player-scissors.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';

const ACTION=17,WORK=149;
const ENTERED=1,RESTORED=2,FINISHED=4,RELEASE=8,RELEASED=16,PITCH_RESET=32,MULTIPLE=64;
export const NATIVE_PLAYER_FINISHER_CUES=[143,144,840,862,866] as const;
type Bindings={
 globals:NativePlayerStartupGlobals;motion:NativeModelMotion;random:NativeRandom;
 scissors:Pick<NativePlayerScissors<unknown>,'lockTarget'|'planFinisher'|'refreshLockAfterFinisher'>;
 cutscene:{start:(plan:NativeFinisherPlan)=>void;cancel:()=>void};
 spend:(stock:number,cost:number)=>void;
 play:(id:number)=>void;playAt:(id:number,position:WorldPoint)=>void;
 releaseTarget:(target:NativeFinisherTarget)=>void;
 keyboardEdges?:()=>number;
};

/** 04FAA0/0516D0 enter action 17. 056300 consumes the live motion channel
 * and the same cutscene plan throughout its restore and release callbacks. */
export class NativePlayerFinisher{
 private readonly b:Bindings;
 private readonly singleCost:number;
 private readonly multipleCost:number;
 private active?:{actor:NativePoolActor;generation:number;plan?:NativeFinisherPlan};

 constructor(params:Uint8Array,bindings:Bindings){
  this.b=bindings;
  const view=new DataView(params.buffer,params.byteOffset,params.byteLength);
  const base=Number(view.getBigUint64(24,true));
  this.singleCost=view.getInt32(base+120,true);
  this.multipleCost=view.getInt32(base+116,true);
 }

 request(actor:NativePoolActor){
  const {globals:g,scissors}=this.b;
  if(this.active||g.readDword(0x7ebba0)&0x18800800||
     ((g.readWord(0x7b9364)-1)&0xffff)<=2||!scissors.lockTarget(actor))return false;
  const pressed=g.readWord(0x80352e),stock=g.readWord(0x7b93d8,true);
  const raw=this.b.keyboardEdges?.()??0;
  const padSingle=(pressed&g.readWord(0x7b92fc))&&stock>=this.singleCost;
  const padMultiple=(pressed&g.readWord(0x7b9300))&&stock>=this.multipleCost;
  const single=padSingle||!padMultiple&&(raw&0x20)&&stock>=this.singleCost;
  const multiple=padMultiple||(raw&0x40)&&stock>=this.multipleCost;
  if(!single&&!multiple)return false;
  actor.workView.setUint8(WORK,single?0:MULTIPLE);
  actor.word(38,actor.u16(36));actor.word(36,ACTION);
  this.active={actor,generation:actor.allocationGeneration};
  return true;
 }

 update(actor:NativePoolActor){
  const active=this.active,{globals:g,motion,scissors}=this.b;
  const model=actor.model,channel=model?.channels[0],work=actor.workView;
  if(!active||!this.owns(actor)||!model||!channel)throw Error('Native 056300 player finisher owner unavailable');
  const flags=work.getUint8(WORK),multiple=!!(flags&MULTIPLE);
  const request=(clip:number,stop:boolean)=>{
   if(!motion.findClip(model,clip))throw Error('Native 056300 finisher motion unavailable: '+clip);
   requestNativePlayerMotion(actor,clip,0,stop,stop,motion);
  };
  actor.stageFlags|=1;
  if(!(flags&ENTERED)){
   request(25,true);
   this.b.play(143);this.b.playAt(144,[...model.position]);this.b.play(840);
   if(!(work.getUint32(100,true)&0x40)){
    const stock=g.readWord(0x7b93d8,true),cost=multiple?this.multipleCost:this.singleCost;
    this.b.spend(stock,cost);g.word(0x7b93d8,stock-cost);
   }
   work.setUint8(WORK,flags|ENTERED);
  }
  if(!(flags&RESTORED)){
   if(!active.plan&&channel.clip===25&&channel.flags&1){
    const plan=scissors.planFinisher(actor,multiple);
    if(!plan)throw Error('Native 048DD0 finisher target lease unavailable');
    active.plan=plan;
    this.b.cutscene.start(plan);
   }
   return;
  }

  if(!active.plan)throw Error('Native 056300 restored finisher plan unavailable');
  const clip=multiple?26:1;
  if(channel.clip!==clip)request(clip,multiple);
  let next=flags;
  if(channel.clip===26){
   if(!(next&RELEASED)&&channel.commands&0x1000000)next|=RELEASE;
   if(channel.flags&1)next|=FINISHED;
  }
  if((next&(RELEASE|RELEASED))===RELEASE){
   if(!(g.readDword(0x7ebbc4)&4))for(const target of active.plan.targets)this.b.releaseTarget(target);
   next|=RELEASED;
   if(!multiple)next|=FINISHED;
  }
  if(next&FINISHED){
   next=0;
   scissors.refreshLockAfterFinisher(actor);
   actor.word(38,ACTION);actor.word(36,0);
   this.active=undefined;
  }
  g.dword(0x2e4504,1);
  if(!(next&PITCH_RESET)){
   g.float(0x2e44f0,nativeDegreesToRadians(g.readFloat(0x7ebbd0)));
   next|=PITCH_RESET;
  }
  work.setUint8(WORK,next);
 }

 private owns(actor:NativePoolActor){
  return this.active?.actor===actor&&this.active.generation===actor.allocationGeneration;
 }
 private signal(plan:NativeFinisherPlan,bit:number){
  const active=this.active;
  if(!active||active.plan!==plan||!this.owns(active.actor)||active.actor.u16(36)!==ACTION)
   throw Error('Native 056300 stale finisher cutscene callback');
  const work=active.actor.workView;
  work.setUint8(WORK,work.getUint8(WORK)|bit);
 }
 restored(plan:NativeFinisherPlan){
  this.signal(plan,RESTORED);
  this.b.play(this.b.random.inclusive(0,1)?866:862);
 }
 revealed(plan:NativeFinisherPlan){if(plan.style<3)this.signal(plan,RELEASE);}
 cancel(actor:NativePoolActor){
  if(!this.owns(actor))return;
  this.active=undefined;
  actor.workView.setUint8(WORK,0);
  this.b.cutscene.cancel();
 }
}
