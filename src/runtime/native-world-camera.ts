import type {NativeActorPool,NativePoolActor} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeGameState} from './native-game-state.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import {nativeAngleDifference} from './player-controller.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeUiResource,NativeUiResources} from './native-ui-resource.ts';

export const NATIVE_WCM_MOVIES=[['pzl_fr.pak',27],['pzl_start.pak',28],['pzl_rule.pak',28]] as const;
type WcmTask=(phase:0|1|2)=>number;
export type NativeWcmStack={push(task:WcmTask):void;pop():number};
type ActorLease={actor:NativePoolActor;generation:number};
type Lease<T>=ActorLease&{movies:NativeUiResource<T>[];markers:ActorLease[];hidden:ActorLease[];camera:number[];
 opened:boolean;restored:boolean;textHold:boolean;hudHidden:boolean;cancelled:boolean;ready:boolean;failed:boolean;loading?:Promise<void>;error?:unknown};
const cameraWords=[0x802cbc,0x802cc0,0x802cdc,0x802ce0,0x802ce4,0x802ce8,0x802cec,
 0x802cc4,0x802cc8,0x802ccc,0x802cd0,0x802cd4,0x802cd8,0x802cf4,0x802cf8,0x802cfc];
const stockOrder=[0,6,4,7,3,2,1,5] as const;
const ruleTiles=[[840,0],[368,840],[0,840],[552,840],[840,552],[840,368],[840,184],[184,840]] as const;
const numbered=(index:number)=>String(index).padStart(3,'0');
const f=Math.fround;
const length=(x:number,y:number,z=0)=>f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));
type Bindings<T,U>={pool:NativeActorPool<T>;placement:NativeActorPlacement;ui:NativeUiResources<U>;globals:NativePlayerStartupGlobals;
 game:NativeGameState;fade:FadeState;palette:Uint32Array;device:()=>number;promptFinished:()=>boolean;hidePrompt:()=>void;
 hud:(visible:boolean)=>void;playCue:(id:number)=>void};

/** 047FA0/0482A0/047E90/046F10 use the selected actor's existing task stack. */
export class NativeWorldCamera<T,U>{
 private readonly b:Bindings<T,U>;
 private active?:Lease<U>;
 constructor(bindings:Bindings<T,U>){this.b=bindings;}
 begin(actor:NativePoolActor,stack:NativeWcmStack,idle:WcmTask,talk:boolean){
  if(!talk)throw Error('Native 047DB0 non-talk world camera entry unavailable');
  if(this.active)throw Error('Native 047FA0 world camera already active');
  const g=this.b.globals;
  const lease:Lease<U>={actor,generation:actor.allocationGeneration,movies:[],markers:[],hidden:[],
   camera:cameraWords.map(at=>g.readDword(at)),opened:false,restored:false,textHold:false,hudHidden:false,
   cancelled:false,ready:false,failed:false};
  this.active=lease;actor.work[162]=actor.work[163]=0;
  g.dword(0x7ebba0,g.readDword(0x7ebba0)|0x10000000);
  stack.pop();
  stack.push(phase=>this.run(lease,()=>this.enter(phase,lease,stack,idle)));
  stack.push(phase=>{
   if(phase===1){
    if(lease.failed){this.release(actor);throw lease.error;}
    if(lease.ready)stack.pop();
   }
   return 0;
  });
  lease.loading=this.load(lease);
 }
 async settled(){await this.active?.loading;}
 /** 046E50 requests a normal view exit from a cut-in or hit reaction. */
 requestEnd(){
  const g=this.b.globals;
  if(g.readDword(0x7ebba0)&0x10000000)g.byte(0x3178e0,1);
 }
 private run(lease:Lease<U>,task:()=>number){
  try{return task();}
  catch(error){this.release(lease.actor);throw error;}
 }
 private async load(lease:Lease<U>){
  const {ui,globals:g,device}=this.b;
  try{
   for(const [file,kind] of NATIVE_WCM_MOVIES){
    const id=await ui.load(file,kind);
    if(lease.cancelled){ui.release(id);return;}
    const record=ui.get(id);
    record.visible(false);lease.movies.push(record);
   }
   const [frame,start,rule]=lease.movies,mode=device(),lang=g.readByte(0x7b931d);
   if(mode===2){frame.swapTextures(12,16);frame.swapTextures(1,18);frame.swapTextures(2,20);}
   else if(mode){frame.swapTextures(1,17);frame.swapTextures(12,15);frame.swapTextures(2,19);}
   if(lang>=1&&lang<=3){
    const [a,b]=[[8,9],[10,11],[13,14]][lang-1];
    frame.swapTextures(6,a);frame.swapTextures(7,b);
   }
   if(lang===1){
    start.texture('i_pzl_player_tx_002',start.textureSlot(4));
    start.texture('i_pzl_player_tx_001',start.textureSlot(5));
   }
   const bind=(name:string,slot:number)=>rule.texture(name,rule.textureSlot(slot));
   bind('p_rule_rule_tx',6);bind('p_rule_ktdm_tx',5);
   for(const [i,tile] of ruleTiles.entries()){
    bind('p_ktdm_kanji_'+numbered(i),0);rule.uv('p_ktdm_kanji_'+numbered(i),tile[0],tile[1]);
    bind('p_rule_x_'+numbered(i),4);
   }
   bind('i_rule_ktdm_pl_000',2);bind('i_rule_ktdm_pl_001',3);bind('i_rule_ktdm_box',1);rule.order(250);
   lease.ready=true;
  }catch(error){if(!lease.cancelled){lease.error=error;lease.failed=true;}}
 }
 private enter(phase:0|1|2,lease:Lease<U>,stack:NativeWcmStack,idle:WcmTask){
  const {globals:g,fade,palette}=this.b;
  if(phase===0){
   const flags=g.readDword(0x7ebba0);
   g.dword(0x7ebba0,flags&~0x10000000);
   this.b.hidePrompt();
   g.dword(0x7ebba0,flags);
   // 2630 itself restarts the fade. The opaque guard applies to LIN7016.
   fade.worldFlags=(fade.worldFlags&~0x800000)>>>0;
   startFadeToColor(fade,30,3,palette);
  }else if(phase===1&&!(fade.worldFlags&0x400000)&&lease.ready&&this.b.promptFinished()){
   stack.pop();
   if(lease.actor.work[163]){
    startFadeFromColor(fade,15,3,palette);
    this.finish(lease,stack,idle);
   }else stack.push(next=>this.run(lease,()=>this.view(next,lease,stack,idle)));
  }
  return 0;
 }
 private view(phase:0|1|2,lease:Lease<U>,stack:NativeWcmStack,idle:WcmTask){
  const {globals:g,pool,fade,palette,game}=this.b,actor=lease.actor,w=actor.workView;
  const [frame,,rule]=lease.movies;
  if(phase===0){
   const positions=Array.from({length:6},(_,i)=>w.getFloat32(4*i,true));
   if(!positions.every(Number.isFinite)||!Number.isFinite(w.getFloat32(28,true)))throw Error('Native 046F10 invalid WCM camera placement');
   lease.opened=true;
   positions.forEach((position,i)=>g.float(0x802cc4+4*i,position));
   g.float(0x802cbc,w.getFloat32(28,true));this.look();
   actor.stageFlags|=2;actor.word(36,0);
   g.byte(0x3178e0,0);
   g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x10000000);
   lease.hudHidden=true;this.b.hud(false);this.b.hidePrompt();
   g.dword(0x7ebba0,g.readDword(0x7ebba0)|0x10000000);
   if(fade.worldFlags&0x800000)startFadeFromColor(fade,30,3,palette);
   if(g.readByte(0x769df5)){
    const mask=g.readByte(0x769df4),detail=g.readWord(0x769df2);
    stockOrder.forEach((slot,i)=>{
     const enabled=game.stock[slot]!==-1,label=numbered(i);
     rule.visibleName('p_ktdm_kanji_'+label,enabled);rule.visibleName('p_rule_x_'+label,enabled&&!(mask&(1<<i)));
    });
    const hasDetail=g.readWord(0x769df2,true)>=0;
    if(hasDetail){
     rule.texture('p_rule_detail_tx',rule.textureSlot(detail+8));rule.texture('i_rule_pl',rule.textureSlot(7));
    }
    for(const name of ['p_rule_detail_tx','i_rule_pl','p_rule_rule_tx'])rule.visibleName(name,hasDetail);
    rule.visible(true);
   }
   frame.visible(true);frame.seekLabel('fl_navi_in');rule.seekLabel('fl_navi_in');
   for(const other of pool.actors)if(other.id&&(other.flags8&0x4000)&&!(other.stageFlags&4)){
    other.stageFlags|=4;lease.hidden.push({actor:other,generation:other.allocationGeneration});
   }
   actor.work[162]=actor.work[164]=0;
   g.byte(0x767a2c,(g.readByte(0x767a2c)+1)&255);lease.textHold=true;
  }else if(phase===1){
   const uiFinished=lease.movies.every(r=>!r.bytes[4]||!!r.bytes[6]);
   if(!actor.work[162]&&uiFinished){
    if(actor.work[164]===0)this.markers(lease);
    if(actor.work[164]>=16)actor.work[162]=1;
    actor.work[164]++;
   }
   this.pan(actor);
   const cancel=!!(g.readWord(0x80352e)&0x40),forced=!!g.readByte(0x3178e0);
   if(!(fade.worldFlags&0x400000)&&(cancel&&uiFinished||forced)){
    this.restore(lease);
    if(forced){frame.visible(false);rule.visible(false);}
    g.byte(0x3178e0,0);
    if(cancel)this.b.playCue(4);
    stack.pop();this.finish(lease,stack,idle);
   }
  }else{
   frame.seekLabel('fl_out');rule.seekLabel('fl_out');
   actor.work[162]=0;
  }
  return 0;
 }
 private markers(lease:Lease<U>){
  const {pool,placement}=this.b,a=lease.actor,w=a.workView;
  for(const base of [56,88,120])if(a.work[base]===1){
   const marker=pool.allocate(259,1);
   if(!marker)continue;
   lease.markers.push({actor:marker,generation:marker.allocationGeneration});const model=marker.model!;
   model.dword(248,model.u32(248)|0x800000);model.word(136,4097);
   const field=(i:number)=>w.getFloat32(base+i,true),radians=(i:number)=>f(f(field(i)*f(2*Math.PI))/360);
   placement.heading(marker,radians(16));placement.place(marker,[field(4),field(8),field(12)],0);
   model.float(128,radians(20));model.float(132,radians(24));model.float(120,field(28));model.scaleZ=field(28);
   model.flags&=~1;marker.stageFlags&=~2;
  }
 }
 /** 4724A–4772D translates the eye and target together. A rejected step
  * may slide once along the nearest permitted edge of the authored box. */
 private pan(actor:NativePoolActor){
  const g=this.b.globals,stick=g.readFloat(0x803520);
  if(stick<50)return;
  const w=actor.workView,xy=[0x802cc4,0x802cc8,0x802cd0,0x802cd4].map(at=>g.readFloat(at));
  const low=[32,36].map((a)=>Math.min(w.getFloat32(a,true),w.getFloat32(a+12,true)));
  const high=[32,36].map((a)=>Math.max(w.getFloat32(a,true),w.getFloat32(a+12,true)));
  const heading=f(f(g.readFloat(0x80351c)+g.readFloat(0x802cdc))-f(Math.PI/2));
  const amount=f(f(stick*.0078125)*f(g.readFloat(0x802ca4)*.25));
  const propose=(angle:number)=>{
   const dx=f(f(Math.cos(angle))*amount),dy=f(f(Math.sin(angle))*amount);
   return xy.map((p,i)=>f(p+(i&1?dy:dx)));
  };
  let next=propose(heading),outside=-1,other=-1;
  axes:for(let axis=0;axis<2;axis++)for(const edge of [low,high]){
   const crossed=(p:number)=>edge===low?p<edge[axis]:p>edge[axis];
   for(const i of [axis,axis+2])if(crossed(next[i])){outside=axis;other=i^1;break axes;}
  }
  if(outside>=0){
   const axis=outside^1,p=next[other],edge=next[other^1]<low[outside]?low[outside]:high[outside];
   const angles=[low[axis],high[axis]].map(end=>outside===0?
    Math.atan2(end-p,edge-next[other^1]):Math.atan2(edge-next[other^1],end-p));
   const positive=Math.abs(nativeAngleDifference(heading,angles[1]))<Math.abs(nativeAngleDifference(heading,angles[0]));
   const slide=outside===0?(positive?Math.PI/2:-Math.PI/2):positive?0:Math.PI;
   if(Math.abs(nativeAngleDifference(heading,slide))>=f(Math.PI/3))return;
   next=propose(slide);
   if(next.some((p,i)=>p<low[i&1]||p>high[i&1]))return;
  }
  [0x802cc4,0x802cc8,0x802cd0,0x802cd4].forEach((at,i)=>g.float(at,next[i]));this.look();
 }
 private look(){
  const g=this.b.globals,[x,y,z]=[0,1,2].map(i=>f(g.readFloat(0x802cd0+4*i)-g.readFloat(0x802cc4+4*i)));
  const horizontal=length(x,y),distance=length(x,y,z),scale=distance<f(.000001)?0:f(1/distance);
  [f(x*scale),f(y*scale),scale?f(z*scale):1].forEach((value,i)=>g.float(0x802cf4+4*i,value));
  g.float(0x802ce4,distance);g.float(0x802ce8,horizontal);g.float(0x802cec,z);
  g.float(0x802cdc,f(Math.atan2(y,x)));g.float(0x802ce0,f(Math.atan2(z,horizontal)));
 }
 private restore(lease:Lease<U>){
  if(!lease.opened||lease.restored)return;
  lease.restored=true;
  const {pool,globals:g}=this.b,a=lease.actor;
  cameraWords.forEach((at,i)=>g.dword(at,lease.camera[i]));
  if(pool.lifecycle.owns(a)&&a.allocationGeneration===lease.generation){
   a.stageFlags&=~2;a.flags&=~0x1000;a.flags8&=~1;a.word(36,0);
  }
  for(const {actor,generation} of lease.markers)if(actor.allocationGeneration===generation&&pool.lifecycle.owns(actor))pool.lifecycle.release(actor);
  for(const {actor,generation} of lease.hidden)if(actor.allocationGeneration===generation&&pool.lifecycle.owns(actor))actor.stageFlags&=~4;
  const depth=g.readByte(0x767a2c);
  if(lease.textHold&&depth>0)g.byte(0x767a2c,depth-1);
  if(lease.hudHidden)this.b.hud(true);
 }
 private finish(lease:Lease<U>,stack:NativeWcmStack,idle:WcmTask){
  const g=this.b.globals;
  stack.push(idle);
  stack.push(phase=>{
   if(phase===0){g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x10000000);lease.actor.workView.setInt32(156,5,true);}
   if(phase===1){
    const wait=lease.actor.workView.getInt32(156,true);
    if(wait<=0)stack.pop();
    else lease.actor.workView.setInt32(156,wait-1,true);
   }
   if(phase===2)this.release(lease.actor);
   return 0;
  });
 }
 release(actor:NativePoolActor){
  const lease=this.active;
  if(!lease||lease.actor!==actor)return;
  this.active=undefined;lease.cancelled=true;
  const {ui,globals:g}=this.b;
  try{this.restore(lease);}
  finally{
   for(const resource of lease.movies)if(ui.records[resource.id]===resource)ui.release(resource.id);
   lease.movies.length=0;
   g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x10000000);
  }
 }
}
