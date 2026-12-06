import type {NativeFinisherModels} from './native-finisher-models.ts';
import type {NativeFinisherPresentation,NativeFinisherTable} from './native-finisher-presentation.ts';
import type {NativeFinisherPlan} from './native-finisher-selection.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import {NativeTaskStack,type NativeTaskCallback} from './native-task-stack.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';

type Bindings={
 table:NativeFinisherTable;
 models:Pick<NativeFinisherModels<unknown>,'prepare'|'open'|'sample'|'close'>;
 presentation:Pick<NativeFinisherPresentation<unknown>,'open'|'show'|'close'|'advance'>;
 fadeBusy:()=>boolean;fade:(out:boolean,ticks:number,color:number)=>void;
 beginLoad?:()=>()=>void;
 enterScene:(plan:NativeFinisherPlan)=>()=>void;
 offerDamage:(plan:NativeFinisherPlan,damage:number)=>void;
 restored:(plan:NativeFinisherPlan)=>void;revealed:(plan:NativeFinisherPlan)=>void;
};
type Sample={clock:NativeWorldClock;pose:NativeModelPose;eye:WorldPoint};
type Active={
 plan:NativeFinisherPlan;prepared?:NonNullable<Awaited<ReturnType<NativeFinisherModels<unknown>['prepare']>>>;ready:boolean;
 failed?:{cause:unknown};restore?:()=>void;endLoad?:()=>void;
};

/** 048DD0's five LIFO callbacks. The surrounding game supplies fade, world
 * snapshot and damage owners and advances models before this presentation pass. */
export class NativeFinisherCutscene{
 private readonly bindings:Bindings;
 private readonly stack=new NativeTaskStack(5,null);
 private current?:Active;
 private sample?:Sample;
 private preparation?:Promise<void>;
 constructor(bindings:Bindings){this.bindings=bindings;}
 get active(){return !!this.current;}
 get sceneActive(){return !!this.current?.restore;}
 get settled(){return this.preparation;}

 start(plan:NativeFinisherPlan){
  if(this.current)throw Error('Native 048DD0 finisher task is already active');
  const active:Active={plan,ready:false};
  const b=this.bindings,style=b.table.style(plan.style);
  if(!plan.targets.length||!plan.previewTypes.length)throw Error('Native 048DD0 finisher plan has no target');
  this.current=active;
  this.stack.push(phase=>{
   if(phase===0)b.fade(false,10,style.fadeOutColor);
   if(phase===1&&!b.fadeBusy())this.stack.pop();
   if(phase===2){
    this.current=undefined;
    b.revealed(plan);
   }
   return 0;
  });
  this.stack.push(phase=>{
   if(phase===0)b.fade(true,10,style.fadeOutColor);
   if(phase===1)this.presentUntil(()=>!b.fadeBusy());
   if(phase===2){
    this.closeScene(active,()=>b.offerDamage(plan,style.damage));
    b.restored(plan);
   }
   return 0;
  });
  this.stack.push(phase=>{
   if(phase===1)this.presentUntil(finished=>finished);
   return 0;
  });
  this.stack.push(phase=>{
   if(phase===0)b.fade(false,10,style.fadeInColor);
   if(phase===1)this.presentUntil(()=>!b.fadeBusy());
   return 0;
  });
  this.stack.push(this.install(active,style.fadeInColor));
  this.preparation=b.models.prepare(plan,()=>this.current===active).then(async prepared=>{
   if(!prepared)return;
   if(this.current!==active){prepared.release();return;}
   active.prepared=prepared;
   active.ready=await b.presentation.open(style,plan.previewTypes[0],false);
  }).catch(cause=>{if(this.current===active)active.failed={cause};});
 }
 private install(active:Active,color:number):NativeTaskCallback<null>{
  const b=this.bindings;
  return phase=>{
   if(phase===0){
    b.fade(true,10,color);
    active.endLoad=b.beginLoad?.();
   }
   else if(phase===1&&!b.fadeBusy()&&active.ready)this.stack.pop();
   else if(phase===2){
    active.restore=b.enterScene(active.plan);
    if(!active.prepared)throw Error('Native 04A5C0 finisher tableau unavailable');
    b.models.open(active.prepared);
    b.presentation.show();
    active.endLoad?.();active.endLoad=undefined;
   }
   return 0;
  };
 }
 private presentUntil(done:(finished:boolean)=>boolean){
  const {clock,pose,eye}=this.sample!,{models,presentation}=this.bindings;
  const {model,player,target,finished}=models.sample();
  presentation.advance(player,target,clock,{origin:[...model.position],eye,bone:id=>{
   pose.evaluate(model,clock);
   return pose.bonePoint(model,id,[0,0,0]);
  }});
  if(done(finished))this.stack.pop();
 }
 advance(clock:NativeWorldClock,pose:NativeModelPose,eye:WorldPoint){
  if(!this.current)return;
  if(this.sample)throw Error('Native 048DD0 finisher task cannot reenter');
  try{
   if(this.current.failed)throw Error('Native 04A5C0 finisher preparation failed',this.current.failed);
   this.sample={clock,pose,eye};
   this.stack.pump();
  }catch(error){this.cancel();throw error;}
  finally{this.sample=undefined;}
 }
 private closeScene(active:Active,damage?:()=>void){
  const {models,presentation}=this.bindings;
  const restore=active.restore;active.restore=undefined;
  try{
   try{models.close();}finally{
    try{presentation.close();}finally{active.prepared?.release();active.prepared=undefined;}
   }
   damage?.();
  }finally{
   try{restore?.();}finally{active.endLoad?.();active.endLoad=undefined;}
  }
 }
 cancel(){
  const active=this.current;this.current=undefined;
  this.stack.reset();
  if(active)this.closeScene(active);
 }
}
