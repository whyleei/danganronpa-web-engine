import type {NativeUiQuadWork,NativeUiResource,NativeUiResources,NativeUiTexture} from './native-ui-resource.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {NativeTentacleAttacks,type NativeTentaclePage,type NativeTentacleRandom} from './native-tentacle-attacks.ts';
import {normalizeNativeCameraAngle} from './native-camera.ts';

// 0889A0 child preparation order. CFLASH_DANGER has two live timelines.
export const NATIVE_TENTACLE_FLASH=[
 ['event',27],['clear',28],['gameover',28],['target',27],['danger',28],['danger',28],['heart',27]
] as const;
export const nativeTentacleFlashFile=(name:string)=>`shokushu_${name}.pak`;
export const nativeTentacleTextureFile=(name:string)=>`tentacle_${name}.btx`;

// 2FD460 stores the logical rectangle independently of BTX storage size.
export const NATIVE_TENTACLE_SPRITES=[
 ['alert_01',64,32],['alert_02',64,32],['alert_bg_00',960,512],['alert_bg_01',960,512],['alert_bg_02',960,512],
 ['bg',960,1280],['cursor',128,128],['hart_00',64,64],['hart_01',64,64],['hit',512,512],
 ['komaru_00',960,1280],['komaru_01',960,1280],['komaru_02',960,1280],['syokusyu_00',640,128],['syokusyu_01',640,128],
 ['cutin',512,256],['gekitai',128,32],['syokusyu',64,64],['hand_000',640,128],['hand_001',640,128],['hand_002',640,128]
] as const;

type Point=readonly [number,number];
type AttackSample=ReturnType<NativeTentacleAttacks['advancePresentation']>[number];
type PointerSample={held:boolean;pressed:boolean;x:number;y:number;cancelled?:boolean};
export type NativeTentacleInput={
 device:0|1|2;held:number;effective:number;keyboard:number;
 pointers:readonly [PointerSample?,PointerSample?];
};
type PointerResult={kind:'tap'|'swipe';start:Point;end:Point};
type HitMarker={point:Point;remaining:number};

/** 08C180 distinguishes short taps, drags, and long holds per slot. */
class NativeTentaclePointer {
 private duration=0;
 private start:Point=[0,0];
 private end:Point=[0,0];

 sample(pointer:PointerSample|undefined,delta:number):PointerResult|undefined{
  if(pointer?.cancelled){this.duration=-1;return;}
  if(this.duration<0){this.duration=0;this.start=[0,0];this.end=[0,0];}
  if(pointer?.held){
   if(pointer.pressed){
    this.start=this.end=[pointer.x,pointer.y];
    this.duration=1;
   }else if(this.duration){
    this.end=[pointer.x,pointer.y];
    this.duration=(this.duration+delta)<<16>>16;
   }
   return;
  }
  if(this.duration<=0)return;
  const duration=this.duration;
  this.duration=-1;
  if(duration>=512)return;
  const [x,y]=this.start,[endX,endY]=this.end;
  const f=Math.fround,dx=f(endX-x),dy=f(endY-y);
  const dragged=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))))>45;
  return {kind:duration>=256||dragged?'swipe':'tap',start:this.start,end:this.end};
 }
}

/** 087B70/08B2A0 update the mode's input and scroll once per simulation tick. */
export class NativeTentacleView {
 private readonly pointers=[new NativeTentaclePointer(),new NativeTentaclePointer()];
 private readonly markers:(HitMarker|null)[]=Array(16).fill(null);
 private keyboard=0;
 private y=0;
 private panTarget=0;
 get scroll(){return this.y;}
 get target(){return this.panTarget;}
 get page():NativeTentaclePage{return this.panTarget===736?2:this.panTarget===368?1:0;}
 panToStart(){this.panTarget=0;}

 update(input:NativeTentacleInput,clock:Readonly<NativeWorldClock>,running:boolean,playSe:(id:number)=>void){
  const taps:[Point?,Point?]=[];
  let swipe:PointerResult|undefined;
  if(running){
   for(const [index,pointer] of this.pointers.entries()){
    const gesture=pointer.sample(input.pointers[index],clock.integerDelta);
    if(gesture?.kind==='tap'){
     taps[index]=gesture.start;
     this.showHit(gesture.start);
    }
    if(gesture?.kind==='swipe'&&!swipe)swipe=gesture;
   }
  }
  const primary=input.device===2?(input.held|input.effective)>>>16:input.held;
  const up=input.device===2?0x1000:0x40000,down=input.device===2?0x4000:0x80000;
  let direction=primary&up?-1:primary&down?1:0;
  if(!direction&&input.device!==2&&swipe)direction=Math.sign(swipe.start[1]-swipe.end[1]);
  if(running&&input.device!==2){
   const pressed=input.keyboard&~this.keyboard;
   this.keyboard=input.keyboard;
   if(!direction)direction=pressed&0x1000?-1:pressed&0x4000?1:0;
  }
  const previous=this.panTarget;
  if(direction<0&&this.y>0)this.panTarget=this.y>368?368:0;
  if(direction>0&&this.y<736)this.panTarget=this.y<368?368:736;
  if(this.panTarget!==previous)playSe(5);
  const distance=Math.abs(this.panTarget-this.y);
  if(distance){
   const f=Math.fround,ratio=f(distance/368);
   const rate=f(f(f(f(1-ratio)*f(ratio*4))*1.5)*32);
   const step=f(Math.max(12,Math.min(rate,48))*clock.normalizedDelta);
   this.y=step>distance?this.panTarget:this.y+Math.sign(this.panTarget-this.y)*Math.trunc(Math.min(96,step));
  }
  return {taps,swipe};
 }

 /** 08B910 reuses the first free marker, or the last of the oldest. */
 showHit([x,y]:Point){
  let slot=this.markers.findIndex(marker=>marker===null);
  if(slot<0){
   slot=0;
   for(let i=1;i<this.markers.length;i++)if(this.markers[i]!.remaining<=this.markers[slot]!.remaining)slot=i;
  }
  this.markers[slot]={point:[x,y+this.y],remaining:384};
 }

 /** 089230 decrements before checking visibility. Once per simulation phase 5. */
 advanceHitMarkers(delta:number){
  const points:Point[]=[];
  for(const [index,marker] of this.markers.entries()){
   if(!marker)continue;
   marker.remaining-=delta;
   if(marker.remaining>0)points.push([marker.point[0],marker.point[1]-this.y]);
   else this.markers[index]=null;
  }
  return points;
 }
}

const targetUv=[
 ['i_gekitai_tx_000',288,80],['i_circle_lockon',0,168],['i_parts_left',160,80],
 ['i_parts_right',160,0],['i_parts_tail',288,0],['alpha_add_lockon_ef',160,161]
] as const;
// 2FD7F0 positions for the low-word pad masks in 0882C0.
const padAimPoints=new Map<number,Point>([
 [0x9000,[188,139]],[0x8000,[108,272]],[0xc000,[188,410]],[0x4000,[480,410]],
 [0x6000,[772,410]],[0x2000,[852,272]],[0x3000,[772,139]],[0x1000,[480,139]]
]);
const dangerNames=['i_yazirusi_000','i_yazirusi_001','i_danger_tx_000','i_danger_tx_001','i_yazirusi_000_000','i_yazirusi_001_000'];
const heartUv=[
 ['i_txgra_000',480,0],['i_wing_left',0,128],['i_wing_right',160,128],
 ['i_guage',0,0],['i_kaihatu_tx_000',320,128],['alpha_add_heart_ef_ef',400,0],
 ...Array.from({length:4},(_,i)=>[`alpha_add_heart_ef_ef_00${i}`,400,0] as const),
 ...Array.from({length:5},(_,i)=>[`i_heart_ef_on_00${i}`,400,64] as const)
] as const;
const heartLabels=[
 'fl_stop','fl_in','fl_wait_0','fl_out_0','fl_0_1','fl_wait_1','fl_out_1','fl_1_2','fl_wait_2','fl_out_2',
 'fl_2_3','fl_wait_3','fl_out_3','fl_3_4','fl_4_wait','fl_out_4','fl_4_5','fl_wait_5','fl_out_5'
] as const;
const clearLabels=['fl_in','fl_wait','fl_out'] as const;
const failureLabels=['fl_in_1','fl_wait_1','fl_in_2','fl_wait_2','fl_out'] as const;
const suffixNames=(prefix:string,count:number)=>Array.from({length:count},(_,i)=>`${prefix}_${String(i).padStart(3,'0')}`);
const resultFailureAtlas=[
 ['i_white_gra',858,512],
 ...suffixNames('i_hakudaku_000',4).map(name=>[name,512,0] as const),
 ...suffixNames('i_hakudaku_001',3).map(name=>[name] as const),
 ...suffixNames('i_lily_happa',3).map(name=>[name,672,512] as const),
 ...suffixNames('i_lily_tubomi',4).map(name=>[name,512,512] as const),
 ...suffixNames('i_lily_right',4).map(name=>[name,0,512] as const),
 ...suffixNames('i_lily_left',6).map(name=>[name,256,512] as const),
 ...suffixNames('alpha_add_kira_ef',11).map(name=>[name,512,640] as const),
 ['i_gra_000',856,640],['i_gameover_tx_000',0,745]
] as const;

export type NativeTentacleMovie='event'|'clear'|'gameover'|'target'|'up'|'down'|'heart';
const movieIndex:Record<NativeTentacleMovie,number>={event:0,clear:1,gameover:2,target:3,up:4,down:5,heart:6};

/** 088CE7/08B610 schedule five heart transitions from the Steam PARAMS value. */
class NativeTentacleHeart<T> {
 private readonly movie:NativeUiResource<T>;
 private readonly threshold:number;
 private current=1;
 private pending=2;
 private damage=0;

 constructor(movie:NativeUiResource<T>,params:Uint8Array){
  this.movie=movie;
  const data=new DataView(params.buffer,params.byteOffset,params.byteLength);
  if(data.byteLength<32)throw Error('Steam tentacle PARAMS header missing');
  const base=data.getBigUint64(24,true);
  if(base+1268n>BigInt(data.byteLength))throw Error('Steam tentacle PARAMS duration missing');
  this.threshold=32*data.getInt32(Number(base)+1264,true);
  if(this.threshold<=0||this.threshold>0x7fffffff/5)throw Error('Steam tentacle PARAMS duration invalid');
 }

 private seek(index:number){this.movie.seekLabel(heartLabels[index]);}

 apply(outcome:0|1|2,delta:number){
  if(outcome===2){
   const step=Math.floor((this.current-2)/3),base=2+3*step;
   this.seek(step>=0&&step<5&&(this.current===base||this.current===base+2)?base+1:18);
   this.pending=-1;
   return false;
  }
  if(this.damage>=5*this.threshold){
   if(outcome||this.current!==17)return false;
   this.seek(18);
   return true;
  }
  this.damage+=delta;
  const step=(this.current-2)/3;
  if(Number.isInteger(step)&&step>=0&&step<5&&this.damage>=(step+1)*this.threshold){
   this.current+=2;
   this.pending=this.current+1;
   this.seek(this.current);
  }
  return false;
 }

 /** 0891C0 waits for 080290's stopped or inactive LLFS condition. */
 advance(){
  if(this.pending<0||this.movie.bytes[4]&&!this.movie.bytes[6])return;
  this.current=this.pending;
  this.pending=-1;
  this.seek(this.current);
 }
}

/** Owns leases into NativeUiResources for the 0889A0/08C300/08AC40 UI path. */
export class NativeTentaclePresentation<T> {
 private readonly movies:NativeUiResource<T>[]=[];
 private readonly textures=new Map<string,NativeUiTexture<T>>();
 private state:'preparing'|'ready'|'active'|'disposed'='preparing';
 private warningUp=false;
 private warningDown=false;
 private pressureTicks=0;
 private eventPressure=0;
 private heart:NativeTentacleHeart<T>|null=null;
 private padMask=0;
 private aimStatus:0|1|2=0;

 private readonly ui:NativeUiResources<T>;
 private constructor(ui:NativeUiResources<T>){this.ui=ui;}

 static async prepare<T>(ui:NativeUiResources<T>,params:Uint8Array,heartAtlas:0|1,signal?:AbortSignal){
  const view=new NativeTentaclePresentation(ui);
  try{
   for(const [name,kind] of NATIVE_TENTACLE_FLASH){
    signal?.throwIfAborted();
    const id=await ui.load(nativeTentacleFlashFile(name),kind);
    view.movies.push(ui.get(id));
   }
   for(const [name,width,height] of NATIVE_TENTACLE_SPRITES){
    signal?.throwIfAborted();
    const slot=await ui.loadTexture(nativeTentacleTextureFile(name),22);
    const texture=ui.textures.get(slot);
    if(!texture)throw Error('Steam tentacle texture lease lost');
    view.textures.set(name,texture);
    if(texture.width<width||texture.height<height)throw Error(`Steam tentacle texture rectangle outside BTX: ${name}`);
   }
   signal?.throwIfAborted();
   const heart=view.movies[6];
   view.heart=new NativeTentacleHeart(heart,params);
   heart.seekLabel('fl_in');
   const heartTexture=heart.textureSlot(heartAtlas*3);
   for(const [name,x,y] of heartUv){
    heart.texture(name,heartTexture);
    if(name!=='i_guage')heart.uv(name,x,y);
   }
   heart.v.setUint32(288,4114,true);
   for(const index of [4,5]){
    const danger=view.movies[index];
    danger.seekLabel('fl_stop');
    const slot=danger.textureSlot(0);
    for(const name of dangerNames)danger.texture(name,slot);
    for(const name of dangerNames.slice(2,4))danger.uv(name,80,0);
    danger.v.setUint32(288,4112,true);
   }
   view.state='ready';
   return view;
  }catch(error){view.dispose();throw error;}
 }

 enter(device:NativeTentacleInput['device'],playBgm:(id:number)=>void){
  if(this.state!=='ready')throw Error('Steam tentacle presentation is not prepared');
  const [event,,,target]=this.movies;
  playBgm(42);
  event.seekLabel('fl_nomal');
  event.bytes[292]=1;
  event.v.setUint32(288,4106,true);
  target.seekLabel('fl_stop');
  if(device!==2){
   const slot=target.textureSlot(device===0?3:7);
   target.texture('i_circle_nomal',slot);
   for(const [name] of targetUv)target.texture(name,slot);
  }
  for(const [name,x,y] of targetUv)target.uv(name,x,y);
  target.v.setUint32(288,4111,true);
  this.state='active';
 }

 /** The attack manager uses the same source dimensions as 089E10/08A720. */
 createAttacks(random:NativeTentacleRandom){
  if(this.state==='disposed'||this.state==='preparing')throw Error('Steam tentacle presentation is not prepared');
  const [,width,height]=NATIVE_TENTACLE_SPRITES[18];
  return new NativeTentacleAttacks(random,width,height);
 }

 /** 088190/088560 route the shared attack sample to the active Flash clips. */
 updateWarnings(view:NativeTentacleView,[top,middle,bottom]:readonly [number,number,number],clock:Readonly<NativeWorldClock>){
  if(this.state!=='active')throw Error('Steam tentacle presentation is not active');
  const up=view.page===2?top+middle>0:view.page===1&&top>0;
  const down=view.page===0?middle+bottom>0:view.page===1&&bottom>0;
  if(this.warningUp!==up){this.movies[4].seekLabel(up?'fl_up':'fl_stop');this.warningUp=up;}
  if(this.warningDown!==down){this.movies[5].seekLabel(down?'fl_down':'fl_stop');this.warningDown=down;}
  const pressured=top+middle+bottom>0;
  this.pressureTicks=pressured?Math.min(3840,this.pressureTicks+clock.integerDelta):0;
  const eventPressure=this.pressureTicks>=3840?2:pressured?1:0;
  if(eventPressure!==this.eventPressure){
   this.movies[0].seekLabel(eventPressure?'fl_abnormal':'fl_nomal');
   this.eventPressure=eventPressure;
  }
 }

 /** Fully extended arms call this once each during phase 3. */
 applyPressure(delta:number,outcome:0|1|2=0){
  if(this.state!=='active'||!this.heart)throw Error('Steam tentacle presentation is not active');
  return this.heart.apply(outcome,delta);
 }

 /** 08BA30/08BB90 bind their authored subimages on entry. */
 startResult(outcome:1|2){
  const movie=this.movies[outcome===2?1:2];
  movie.seekLabel(outcome===2?clearLabels[0]:failureLabels[0]);
  movie.visible(true);
  movie.v.setUint32(288,4111,true);
  const slot=movie.textureSlot(0);
  if(outcome===2){movie.texture('i_clear_tx',slot);movie.uv('i_clear_tx',0,240);}
  else for(const [name,x,y] of resultFailureAtlas){
   movie.texture(name,slot);
   if(x!==undefined&&y!==undefined)movie.uv(name,x,y);
  }
 }

 resultLabel(movie:'clear'|'gameover',step:number){
  const label=(movie==='clear'?clearLabels:failureLabels)[step];
  if(label===undefined)throw Error('Steam tentacle result label outside table');
  this.movies[movieIndex[movie]].seekLabel(label);
 }

 /** 089651 indexes 08B510's clear table +4, an absent label on this PAK. */
 closeFailure(){this.movies[1].seekLabel('i_hakudaku_000_000','retain-frame');}

 movieReady(movie:NativeTentacleMovie){
  const {bytes}=this.movies[movieIndex[movie]];
  return !bytes[4]||bytes[6]!==0;
 }

 hideMovies(...movies:NativeTentacleMovie[]){for(const movie of movies)this.movies[movieIndex[movie]].visible(false);}
 showGameOver(){this.movies[2].visible(true);}
 releaseMovies(){for(const movie of this.movies.splice(0))if(this.ui.records[movie.id]===movie)this.ui.release(movie.id);}

 /** 0882C0 uses the previous target on the confirm tick. */
 updatePadAim(view:NativeTentacleView,attacks:NativeTentacleAttacks,input:NativeTentacleInput,playSe:(id:number)=>void){
  if(this.state!=='active')throw Error('Steam tentacle presentation is not active');
  const rawMask=input.device===2?0:(input.held|input.effective)&0xf000;
  const point=rawMask===0x1000&&view.page!==0||rawMask===0x4000&&view.page!==2?undefined:padAimPoints.get(rawMask);
  const mask=point?rawMask:0;
  const target=this.movies[3];
  if(this.padMask!==mask){
   this.padMask=mask;
   if(!point){target.seekLabel('fl_stop');return;}
   playSe(5);
   this.aimStatus=attacks.aim([point[0],point[1]+view.scroll],false)?1:0;
   target.seekLabel(this.aimStatus?'fl_nomal_lockon':'fl_nomal');
   target.v.setFloat32(60,point[0],true);
   target.v.setFloat32(64,point[1],true);
  }else if(point){
   const fire=(input.held&0x200000)!==0;
   if(fire)view.showHit(point);
   const locked=attacks.aim([point[0],point[1]+view.scroll],fire);
   if(locked&&fire){this.aimStatus=2;target.seekLabel('fl_gekitai');}
   else if(this.aimStatus!==Number(locked))this.padMask=-1;
  }
 }

 /** Before the common LLFS pass. The returned BTX work is borrowed for this submission. */
 phase5(view:NativeTentacleView,attacks:NativeTentacleAttacks,clock:Readonly<NativeWorldClock>,failureDialogue:boolean,cutInOffset:number|null=null):NativeUiQuadWork<T>[] {
  if(this.state!=='active')throw Error('Steam tentacle presentation is not active');
  const event=this.movies[0],y=-view.scroll;
  event.v.setFloat32(60,0,true);
  event.v.setFloat32(64,y,true);
  this.heart!.advance();
  const marker=NATIVE_TENTACLE_SPRITES[9],background=NATIVE_TENTACLE_SPRITES[5];
  const work=view.advanceHitMarkers(clock.integerDelta).map(([x,y])=>this.quad(marker,4108,x-marker[1]/2,y-marker[2]/2));
  if(cutInOffset!==null){
   const sprite=NATIVE_TENTACLE_SPRITES[15];
   work.push(this.quad(sprite,4106,960-sprite[1]+cutInOffset,0));
  }
  if(!failureDialogue){
   for(const arm of attacks.advancePresentation(clock.integerDelta))work.push(this.armQuad(arm,view.scroll));
   work.push(this.quad(background,4105,0,y));
  }
  return work;
 }

 /** 088ED0 rotates the quad about its base and separately displaces it perpendicular to the axis. */
 private armQuad(arm:AttackSample,scroll:number):NativeUiQuadWork<T>{
  const sprite=NATIVE_TENTACLE_SPRITES[18+arm.animationFrame];
  const quad=this.quad(sprite,4106,0,0),[,width,height]=sprite;
  const f=Math.fround,pi=f(Math.PI),[axisX,axisY]=arm.axis;
  const angle=f(Math.atan2(axisY,axisX)),rotate=f(angle+f(f(pi/36)*arm.wobble));
  const side=normalizeNativeCameraAngle(f(angle+f(pi/2)));
  const period=f(f(Math.trunc(arm.twist/32)*f(2*pi))/360);
  const wave=f(f(Math.sin(period))*16),sine=f(Math.sin(rotate)),cosine=f(Math.cos(rotate));
  const x=Math.trunc(arm.start[0])+Math.trunc(f(f(Math.cos(side))*wave));
  const y=Math.trunc(arm.start[1])+Math.trunc(f(f(Math.sin(side))*wave))-scroll;
  const half=height/2;
  const positions=[[0,-half],[width,-half],[0,half],[width,half]].flatMap(([u,v])=>[
   Math.trunc(f(f(u*cosine)-f(v*sine)))+x,Math.trunc(f(f(u*sine)+f(v*cosine)))+y
  ]);
  if(arm.index<8)return {...quad,positions};
  // 08A720 flips the second bank's V and applies its native one-texel adjustment.
  const u=(width-2)/quad.texture.width,top=(height-1)/quad.texture.height,bottom=-1/quad.texture.height;
  return {...quad,positions,uvs:[0,top,u,top,0,bottom,u,bottom]};
 }

 private quad([name,width,height]:typeof NATIVE_TENTACLE_SPRITES[number],bucket:number,x:number,y:number):NativeUiQuadWork<T>{
  const texture=this.textures.get(name);
  if(!texture||this.ui.textures.get(texture.slot)!==texture)throw Error('Steam tentacle texture lease lost');
  const u=(width-1)/texture.width,v=(height-1)/texture.height;
  return {texture,bucket,order:0,positions:[x,y,x+width,y,x,y+height,x+width,y+height],uvs:[0,0,u,0,0,v,u,v],color:[1,1,1,1]};
 }

 dispose(){
  if(this.state==='disposed')return;
  this.state='disposed';
  this.releaseMovies();
  for(const texture of this.textures.values())if(this.ui.textures.get(texture.slot)===texture)this.ui.releaseTexture(texture.slot);
  this.textures.clear();
 }
}
