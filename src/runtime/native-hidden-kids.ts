import type {NativeActorPool,NativePoolActor} from './native-actor-pool.ts';
import type {NativeBpeRuntime,NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeUiResource,NativeUiResources} from './native-ui-resource.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';
import type {NativeRandom} from './native-random.ts';
import {normalizeNativeCameraAngle,publishNativeCameraLook} from './native-camera.ts';
import {NativeTaskStack} from './native-task-stack.ts';

export const NATIVE_HIDDEN_KID_PAK='kids_get.pak';
export const NATIVE_HIDDEN_KID_EFFECTS=[170,121] as const;
export const NATIVE_HIDDEN_KID_CUES=[25,26,27,1026] as const;
export const nativeHiddenKidIcon=(flag:number)=>'kids_ico_'+String(flag-1024).padStart(3,'0')+'.btx';
const atlasBindings=[
 ['i_ktdm_get_pl',0],['i_grid_anime',1],['i_kids_get_bg',2],['alpha_add_kids_get_ef',3],
 ['i_kids_name_pl',4],['i_kids_shadow',5],['alpha_add_kira',6],['alpha_add_kira2',6],
 ['p_kids_get_tx_000',7],['p_kids_get_tx_001',8],['p_kids_name_tx',9],
] as const;
const cameraWords=[0x802cbc,0x802cc0,0x802cdc,0x802ce0,0x802ce4,0x802ce8,0x802cec,
 0x802cc4,0x802cc8,0x802ccc,0x802cd0,0x802cd4,0x802cd8,0x802cf4,0x802cf8,0x802cfc];
const f=Math.fround;
const distance=(a:WorldPoint,b:WorldPoint)=>f(Math.hypot(f(a[0]-b[0]),f(a[1]-b[1]),f(a[2]-b[2])));
type Bindings<T,U>={
 pool:NativeActorPool<T>;ui:NativeUiResources<U>;globals:NativePlayerStartupGlobals;effects:NativeBpeRuntime<T>;
 pose:()=>Pick<NativeModelPose,'evaluate'|'bonePoint'>|undefined;random:NativeRandom;
 targeted:(origin:WorldPoint,bones:readonly [WorldPoint,WorldPoint,WorldPoint,WorldPoint])=>boolean;
 pauseDialogue:()=>()=>void;play:(id:number)=>void;playAt:(id:number,point:WorldPoint)=>void;
 flagged:(flag:number)=>boolean;setFlag:(flag:number)=>void;trophy:(id:number)=>void;
};
type Inspection<U>={
 actor:NativePoolActor;flag:number;elapsed:number;camera?:{restore:(cancelled:boolean)=>void;aim:(fraction:number)=>void};
 movie?:NativeUiResource<U>;icon?:number;cancelled:boolean;ready:boolean;error?:{cause:unknown};
};
/** 0482D0 bit 0x10 forwards the ordinary POST_OBJ initializer with flag zero. */
export function initializeNativeHiddenKidObject(actor:NativePoolActor,flag:number){
 const {model,physics:body,workView:work}=actor;
 if(!model||!body)throw Error('Native 046830 hidden kid model or body unavailable');
 body.flags|=0x8000;actor.word(64,flag);
 model.dword(248,0x20000110);model.word(136,2051);
 work.setInt32(0,flag,true);
 for(let at=4;at<=56;at+=4)work.setInt32(at,0,true);
 actor.update=null;
}

/** B1A40 feeds the same actor pool and pose buffer as the ordinary world.
 * The inspection is the original task slot 1, distinct from WCM slot 2. */
export class NativeHiddenKids<T,U>{
 private readonly task=new NativeTaskStack(2,null);
 private readonly b:Bindings<T,U>;
 private inspection?:Inspection<U>;
 private revision=0;
 constructor(bindings:Bindings<T,U>){this.b=bindings;}
 get cameraRevision(){return this.revision;}
 async prepare(){
  const {pool,effects}=this.b;
  for(const id of NATIVE_HIDDEN_KID_EFFECTS){
   if(!pool.resources.effects.has(id))await pool.resources.effect(id);
   const resource=pool.resources.effects.get(id);
   if(!resource)throw Error('Native B54F0 hidden kid effect preparation failed: '+id);
   effects.prepare(resource);
  }
 }
 private effect(id:number,point:WorldPoint,heading=0){
  const {pool,effects}=this.b,resource=pool.resources.effects.get(id);
  if(!resource)throw Error('Native hidden kid effect unavailable: '+id);
  return effects.start(resource,point,heading);
 }
 /** 046650 derives the spark volume from world-space joints 1 and 4. */
 bind(actor:NativePoolActor,flag:number){
  const b=this.b,{globals:g,pool}=b,model=actor.model,pose=b.pose();
  if(!model||!actor.physics||!pose)throw Error('Native 046650 hidden kid pose or body unavailable');
  const clock={integerDelta:g.readDword(0x802c9c),floatingDelta:g.readFloat(0x802ca0),normalizedDelta:g.readFloat(0x802ca4)};
  const work=actor.workView;
  initializeNativeHiddenKidObject(actor,flag);
  pose.evaluate(model,clock);
  const a=pose.bonePoint(model,1,[0,0,0]),z=pose.bonePoint(model,4,[0,0,0]);
  const center:WorldPoint=[f(f(a[0]+z[0])*.5),f(f(a[1]+z[1])*.5),f(f(a[2]+z[2])*.5)];
  const extent:WorldPoint=[Math.abs(f(a[0]-center[0])),Math.abs(f(a[1]-center[1])),Math.abs(f(a[2]-center[2]))];
  const length=distance(extent,[0,0,0]),inverse=length<f(.000001)?0:f(1/length);
  [...center,f(extent[0]*inverse),f(extent[1]*inverse),inverse?f(extent[2]*inverse):1,f(distance(a,z)*.5)]
   .forEach((value,i)=>work.setFloat32(32+i*4,value,true));
  let aura:NativeEmitterHandle|undefined=this.effect(170,[...model.position],model.heading);
  actor.stageFlags|=2;
  actor.disposePlacement=()=>{
   aura?.stop();aura=undefined;
   if(this.inspection?.actor===actor)this.cancel();
  };
  const selected=()=>{
   if(!g.readDword(0x313cf4))return false;
   pose.evaluate(model,clock);
   const bones=[1,2,3,4].map(bone=>pose.bonePoint(model,bone,[0,0,0])) as [WorldPoint,WorldPoint,WorldPoint,WorldPoint];
   return b.targeted([...model.position],bones);
  };
  actor.update=(_,sample)=>{
   Object.assign(clock,sample);
   if(this.inspection){
    if(this.inspection.actor===actor){
     try{this.task.pump();}
     catch(error){this.cancel();throw error;}
     if(!this.task.count){
      this.inspection=undefined;
      pool.lifecycle.release(actor);
     }
    }
    return;
   }
   const player=pool.lifecycle.players.player;
   if(player?.model&&distance(center,[...player.model.position])<=20&&selected()){
    const old=work.getFloat32(8,true);
    if(Math.trunc(old)<224){
     const next=f(old+sample.normalizedDelta),previous=work.getUint16(12,true),count=Math.min(8,Math.trunc(Math.trunc(next)/25));
     work.setFloat32(8,next,true);work.setUint16(14,previous,true);work.setUint16(12,count,true);
     if(count>previous)for(let i=0;i<count;i++)work.setInt16(16+i*2,3*i,true);
    }else if(!(g.readDword(0x7ebba0)&0x10000000)){
     this.begin(actor,flag);
     actor.stageFlags&=~2;model.dword(248,0);
     work.setFloat32(8,224,true);work.setUint16(12,8,true);work.setUint16(14,8,true);
    }
   }else{
    work.setBigUint64(8,0n,true);
   }
   let cue=false;
   for(let i=0;i<work.getUint16(12,true);i++){
    const at=16+i*2;
    let ticks=work.getInt16(at,true);
    if(ticks===0){
     const span=work.getFloat32(56,true);
     const point=center.map((value,axis)=>f(value+f(b.random.float(-span,span)*work.getFloat32(44+4*axis,true)))) as WorldPoint;
     this.effect(121,point);ticks=25;
     if(!cue){b.playAt(27,point);cue=true;}
    }
    work.setInt16(at,ticks-1,true);
   }
  };
 }
 private begin(actor:NativePoolActor,flag:number){
  const g=this.b.globals;
  const selection:Inspection<U>={actor,flag,elapsed:0,cancelled:false,ready:false};
  this.inspection=selection;
  this.task.push(phase=>{
   if(phase===0)this.startCamera(selection);
   if(phase===1){
    if(selection.error)throw Error('Native CF2D0 hidden kid presentation failed',selection.error);
    selection.elapsed=f(selection.elapsed+g.readFloat(0x802ca0));
    selection.camera!.aim(Math.min(1,f(selection.elapsed/1920)));
    if(selection.elapsed>=1920&&selection.ready){
     this.task.pop();
     this.task.push(next=>this.acquisition(next,selection));
    }
   }
   return 0;
  });
 }
 private startCamera(selection:Inspection<U>){
  const b=this.b,{globals:g}=b,model=selection.actor.model!;
  const old=cameraWords.map(at=>g.readDword(at));
  const from=[0x802cd0,0x802cd4,0x802cd8,0x802cdc,0x802ce0,0x802ce4].map(at=>g.readFloat(at));
  let yaw=normalizeNativeCameraAngle(f(model.heading-f(Math.PI/2)));
  if(from[3]<=0?yaw>=f(Math.PI):yaw<=f(-Math.PI))yaw=f(-yaw);
  const to=[...model.position,yaw,0,3];
  const bits=[g.readByte(0x3173d0),g.readByte(0x2e27f0)];
  const resume=b.pauseDialogue();
  selection.camera={
   restore:cancelled=>{
    cameraWords.forEach((at,i)=>g.dword(at,old[i]));
    resume();g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x10000000);
    g.byte(0x3173d0,cancelled?bits[0]:1);g.byte(0x2e27f0,cancelled?bits[1]:1);
   },
   aim:fraction=>{
    const [x,y,z,h,p,d]=to.map((value,i)=>fraction>=1?value:f(from[i]+f(f(f(value-from[i])*fraction)*fraction)));
    g.float(0x802cd0,x);g.float(0x802cd4,y);g.float(0x802cd8,z);
    const horizontal=f(f(Math.cos(p))*d);
    g.float(0x802cc4,f(x-f(f(Math.cos(h))*horizontal)));
    g.float(0x802cc8,f(y-f(f(Math.sin(h))*horizontal)));
    g.float(0x802ccc,f(z-f(f(Math.sin(p))*d)));
    publishNativeCameraLook(g);
   },
  };
  this.revision++;
  g.dword(0x7ebba0,g.readDword(0x7ebba0)|0x10000000);
  g.byte(0x3173d0,0);g.byte(0x2e27f0,0);b.play(25);
  void this.load(selection).catch(cause=>{if(!selection.cancelled)selection.error={cause};});
 }
 private async load(s:Inspection<U>){
  const {ui}=this.b,id=await ui.load(NATIVE_HIDDEN_KID_PAK,28);
  if(s.cancelled){if(ui.records[id])ui.release(id);return;}
  const movie=s.movie=ui.get(id);
  movie.visible(false);
  const icon=await ui.loadTexture(nativeHiddenKidIcon(s.flag),22);
  if(s.cancelled){if(ui.textures.has(icon))ui.releaseTexture(icon);return;}
  s.icon=icon;
  for(const [name,index] of atlasBindings)movie.texture(name,movie.textureSlot(index));
  for(const name of ['p_skill_kids_ico','alpha_add_kids_ico'])movie.texture(name,icon);
  movie.uv('p_kids_name_tx',0,50*((s.flag-1024)%5));
  movie.order(512);
  s.ready=true;
 }
 private acquisition(phase:0|1|2,s:Inspection<U>){
  const b=this.b,movie=s.movie!;
  if(phase===0){
   movie.visible(true);movie.seekLabel('fl_in');b.play(26);b.setFlag(s.flag);s.actor.stageFlags|=2;
  }else if(phase===1&&(!movie.bytes[4]||movie.bytes[6])){
   let count=0;
   for(let id=1024;id<=1048;id++)if(b.flagged(id))count++;
   if(count===1||count===25)b.trophy(count===1?23:31);
   this.task.pop();
  }else if(phase===2){
   b.play(1026);
   this.release(s);
   b.play(1026);
  }
  return 0;
 }
 private release(s:Inspection<U>,cancelled=false){
  s.cancelled=true;
  const {ui}=this.b;
  if(s.movie&&ui.records[s.movie.id]===s.movie)ui.release(s.movie.id);
  if(s.icon!==undefined&&ui.textures.has(s.icon))ui.releaseTexture(s.icon);
  if(s.camera){s.camera.restore(cancelled);this.revision++;}
  if(cancelled&&s.actor.model){
   s.actor.stageFlags|=2;s.actor.model.dword(248,0x20000110);
   s.actor.workView.setBigUint64(8,0n,true);
  }
 }
 cancel(){
  const s=this.inspection;
  if(!s)return;
  this.inspection=undefined;
  this.task.reset();this.release(s,true);
 }
}
