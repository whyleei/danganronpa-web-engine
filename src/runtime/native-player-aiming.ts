import {NativeActorPool,type NativePoolActor} from './native-actor-pool.ts';
import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BASE} from './native-player-state.ts';
import type {NativeUiQuadWork,NativeUiResources} from './native-ui-resource.ts';
import type {NativeKotodamaReset} from './native-game-state.ts';
import {nativeCapsuleContacts} from './native-actor-bounds.ts';
import type {NativeBodySolver,NativeBody} from './native-body-solver.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';
import {projectNativeScreenPoint,type NativeScreenProjection} from './native-camera.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import {nativeAngleDifference} from './player-controller.ts';
import type {NativeRandom} from './native-random.ts';

export const NATIVE_BALL_RESIDUE_TEXTURE='ef_gomi_000.btx';
const residueTiles=[
 [0,0,276,254],[0,254,174,258],[276,0,114,324],[394,0,116,254],[170,254,106,104],
 [170,354,106,158],[276,320,122,192],[394,254,122,128],[394,378,122,134],
] as const; // 2378A0
type ResiduePanel={tile:number;x:number;y:number;speed:number;angle:number};
function createResiduePanels(random:NativeRandom):ResiduePanel[]{
 const pick=(min:number,max:number)=>random.inclusive(min,max);
 const panels:ResiduePanel[]=[0,pick(1,3),pick(1,3),pick(4,8),pick(4,8),pick(4,8),pick(4,8),1,pick(4,8)]
  .map(tile=>({tile,x:0,y:0,speed:1,angle:0}));
 // CEDA0 retries overlapping starting cells while consuming their speed roll.
 for(let i=0;i<6;){
  const panel=panels[i];
  panel.x=320*pick(0,2);panel.y=272*pick(0,1);
  if(i){
   const duplicate=panels.slice(0,i).some(p=>p.x===panel.x&&p.y===panel.y);
   panels[duplicate?i-1:i].speed=pick(1,4);
   if(duplicate)continue;
  }
  i++;
 }
 panels[6].x=320;panels[6].y=136;panels[7].x=640;panels[7].y=272;
 for(const [i,panel] of panels.entries()){
  panel.x=Math.max(0,panel.x+pick(-128,128)+(i<6?276:0));
  panel.y+=pick(-16,16)+136;
  const width=residueTiles[panel.tile][2];
  if(panel.x+width>960)panel.x-=width;
  panel.angle=panel.tile===3?180:panel.tile===1?0:pick(0,360);
 }
 return panels;
}

const f=Math.fround;
const rightAngle=f(Math.PI/2);
const difference=(a:WorldPoint,b:WorldPoint):WorldPoint=>[f(a[0]-b[0]),f(a[1]-b[1]),f(a[2]-b[2])];
const length=([x,y,z]:WorldPoint)=>f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z))));
const addStep=(a:WorldPoint,d:WorldPoint,n:number):WorldPoint=>[f(a[0]+f(d[0]*n)),f(a[1]+f(d[1]*n)),f(a[2]+f(d[2]*n))];
const dot=(a:WorldPoint,b:WorldPoint)=>f(f(f(a[0]*b[0])+f(a[1]*b[1]))+f(a[2]*b[2]));
const cross=(a:WorldPoint,b:WorldPoint):WorldPoint=>[
 f(f(a[1]*b[2])-f(a[2]*b[1])),f(f(a[2]*b[0])-f(a[0]*b[2])),f(f(a[0]*b[1])-f(a[1]*b[0])),
];
function normalize(v:WorldPoint,n:number):WorldPoint{
 if(n<f(.000001))return [0,0,1];
 const inv=f(1/n);return [f(v[0]*inv),f(v[1]*inv),f(v[2]*inv)];
}
/** 034110 changes the shared eight ranges for both the pointer and firing. */
export function publishNativeShotRanges(g:NativePlayerStartupGlobals,data:NativeKotodamaReset,profile:0|1){
 const base=profile===1?96:64;
 for(let i=0;i<8;i++)g.float(0x317370+i*4,f(f(data.value(base+i*4))*f(.01)));
}
/** 035010. Already resident models, canonical actors/models, shared global
 * UV state. This does not replace subsequent033D40/032350/motion setup. */
export class NativePlayerAiming<T,U=unknown>{
 readonly trace:string[]=[];private pool:NativeActorPool<T>;readonly globals:NativePlayerStartupGlobals;private leases:{actor:NativePoolActor;generation:number}[]=[];private ui:NativeUiResources<U>|null;private textures:number[]=[];private epoch=0;private pointerPending:Promise<void>|null=null;private pointerFailed=false;
 private kotodama?:NativeKotodamaReset;
 private alternateProjection?:NativeScreenProjection;
 private residueTexture:number|undefined;
 private residuePreparation:Promise<void>|undefined;
 private residue?:{player:NativePoolActor;generation:number;actor:NativePoolActor;actorGeneration:number;
  textureSlot:number;random:NativeRandom;panels:ResiduePanel[]|null;shown:boolean;held:number;angle:number};
 private readonly clearShots?:()=>void;
 constructor(pool:NativeActorPool<T>,globals:NativePlayerStartupGlobals,ui:NativeUiResources<U>|null=null,clearShots?:()=>void){this.pool=pool;this.globals=globals;this.ui=ui;this.clearShots=clearShots;}
 initializeTargets(){const g=this.globals;if(g.aimingActors.some(Boolean))throw Error('Native035010 target actors already owned');const allocate=(id:number,slot:number)=>{const a=this.pool.allocate(id,1);g.aimingActors[slot]=a;if(a)this.leases.push({actor:a,generation:a.allocationGeneration});return a;},a=allocate(267,0);if(a?.model){const m=a.model;m.dword(248,0x4000010);m.word(136,2048);g.textureScroll[4]=g.textureScroll[5]=Math.fround(.04);g.textureTransforms.set([1,1,0,.25],4);m.word(2,m.u16(2)|1);m.dword(8,-1110651699);m.dword(128,1083624420);m.dword(132,1070141403);const b=allocate(274,1);if(b?.model){b.model.dword(248,0x4800110);b.model.word(136,2051);}const c=allocate(277,2);if(c?.model){c.model.dword(132,1070141403);c.model.word(2,c.model.u16(2)|1);c.model.word(136,4099);}}g.dword(0x313cf4,0);this.trace.push('035010-target-actors');}
 /** Cancellation of the incomplete state prefix, not native full state exit. */
 initializePointer(data:NativeKotodamaReset){if(this.pointerFailed)return Promise.reject(Error('Native033D40 failed prefix requires cleanup'));return this.pointerPending??=this.preparePointer(data).catch(error=>{this.pointerFailed=true;throw error;}).finally(()=>{this.pointerPending=null;});}
 private async preparePointer(data:NativeKotodamaReset){const g=this.globals,epoch=this.epoch;if(!g.aimingPointer){const a=this.pool.allocate(273,1);if(!a?.model)throw Error('Native033D40 pointer actor allocation unavailable');g.aimingPointer=a;this.leases.push({actor:a,generation:a.allocationGeneration});a.model.word(2,a.model.u16(2)|1);a.model.dword(248,a.model.u32(248)|0x80000000);if(!this.ui)throw Error('Native033D40 named texture owner unavailable');for(const [i,file]of ['pl00_pointer.btx','aim_fktb.btx'].entries()){const slot=await this.ui.loadTexture(file,22);if(epoch!==this.epoch){this.ui.releaseTexture(slot);throw Error('Native aiming initialization cancelled');}this.textures.push(slot);g.aimingTextures[i]=slot;}}
  for(let i=0;i<96;i++){g.qwordZero(0x313d40+i*144);new Uint8Array(g.external.buffer,g.external.byteOffset+0x313d48-NATIVE_PLAYER_STARTUP_BASE+i*144,128).fill(0);g.dword(0x313dc8+i*144,-1);}if(!g.aimingBody)g.aimingBody=this.pool.allocateBody();const b=g.aimingBody;if(!b)throw Error('Native033D40 aiming body allocation unavailable');const temporary=this.pool.allocate(256);if(!temporary?.physics)throw Error('Native033D40 temporary body allocation unavailable');try{for(const offset of [44,48,52,56])b.dword(offset,temporary.physics.u32(offset));b.flags|=0x21;b.word(4,b.u16(4)|0x8000);}finally{this.pool.lifecycle.release(temporary);}publishNativeShotRanges(g,data,0);for(let i=0;i<8;i++)g.float(0x317390+i*4,Math.fround(Math.fround(data.value(128+i*4))*Math.fround(.001)));if(!g.readDword(0x313cf0))g.dword(0x313cf0,data.value(384));g.float(0x317368,Math.fround(data.value(400)));g.float(0x31736c,Math.fround(Math.fround(data.value(404))*Math.fround(.01)));this.kotodama=data;this.trace.push('033D40-pointer-body-registry');
 }
 initializeBoneLink(){if(this.globals.readByte(0x313d28))throw Error('Native032350/CEB00 weapon bone actor owner unavailable');this.trace.push('032350-native-disabled');}
 prepareBallResidue():Promise<void>{
  if(this.residueTexture!==undefined)return Promise.resolve();
  const ui=this.ui,epoch=this.epoch;
  if(!ui)return Promise.reject(Error('NativeCEB00 ball residue texture owner unavailable'));
  return this.residuePreparation??=ui.loadTexture(NATIVE_BALL_RESIDUE_TEXTURE,22).then(slot=>{
   if(epoch!==this.epoch){ui.releaseTexture(slot);throw Error('NativeCEB00 ball residue preparation cancelled');}
   this.residueTexture=slot;
  }).finally(()=>{this.residuePreparation=undefined;});
 }
 /** 0341D0 installs one attached actor and one screen task until 033100 closes it. */
 startBallResidue(player:NativePoolActor,random:NativeRandom){
  if(this.residue)return;
  const ui=this.ui,texture=this.residueTexture===undefined?undefined:ui?.textures.get(this.residueTexture);
  if(!ui||!texture||!player.model)throw Error('Native0341D0 ball residue owner unavailable');
  const actor=this.pool.allocate(58,1);
  if(!actor?.model){
   if(actor)this.pool.lifecycle.release(actor);
   throw Error('Native032350 ball residue actor unavailable');
  }
  const lease=ui.retainResolvedTexture(texture.name);
  if(!lease){
   this.pool.lifecycle.release(actor);
   throw Error('NativeCEB00 ball residue texture lease unavailable');
  }
  actor.model.parent=player.model;actor.model.word(224,player.workView.getUint16(32,true));actor.model.position.fill(0);
  requestNativeActorMotion(actor,1);
  this.residue={player,generation:player.allocationGeneration,actor,actorGeneration:actor.allocationGeneration,
   textureSlot:lease.slot,random,panels:null,shown:false,held:0,angle:this.globals.readFloat(0x80351c)};
  this.globals.byte(0x313d28,1);
 }
 advanceBallResidue(clock:NativeWorldClock,worldFlags:number){
  const s=this.residue,g=this.globals,actors=this.pool.lifecycle;
  if(!s){
   if(g.readByte(0x313d28))throw Error('Native033100 ball residue owner unavailable');
   return;
  }
  if(s.player.allocationGeneration!==s.generation||!actors.owns(s.player)||s.actor.allocationGeneration!==s.actorGeneration||!actors.owns(s.actor)){
   this.releaseBoneLinkNative();return;
  }
  if(g.readFloat(0x803520)===0)s.held=0;
  else{
   const current=g.readFloat(0x80351c);
   s.held+=clock.integerDelta+(Math.abs(nativeAngleDifference(s.angle,current))>f(2.3561945)?64:0);
   s.angle=current;
   if(s.held>=3840){
    for(const panel of s.panels??[])panel.speed+=2;
    s.held=0;
   }
  }
  if(!s.panels){s.panels=createResiduePanels(s.random);return;}
  if(s.panels.every(panel=>panel.y-residueTiles[panel.tile][3]>=544)){this.releaseBoneLinkNative();return;}
  s.shown=true;
  if(!g.readByte(0x802be7)&&!(g.readDword(0x802be8)&0x43)&&!(worldFlags&0x10))
   for(const panel of s.panels)panel.y+=panel.speed;
 }
 ballResidueWork(worldFlags:number):NativeUiQuadWork<U>[]{
  const s=this.residue,flags=this.globals.readDword(0x802be8);
  if(!s?.shown||flags&0x43||worldFlags&0x10&&!(flags&4))return [];
  const texture=this.ui?.textures.get(s.textureSlot);
  if(!texture)throw Error('NativeCE610 ball residue texture unavailable');
  return s.panels!.map((panel,order)=>{
   const [u,v,w,h]=residueTiles[panel.tile],angle=f(panel.angle*f(Math.PI/180));
   const cos=f(Math.cos(angle)),sin=f(Math.sin(angle));
   const positions=[[-w,-h],[w,-h],[-w,h],[w,h]].flatMap(([x,y])=>[
    panel.x+Math.trunc(f(f(x*cos)-f(y*sin))),panel.y+Math.trunc(f(f(y*cos)+f(x*sin))),
   ]);
   const left=u/texture.width,right=(u+w)/texture.width,top=v/texture.height,bottom=(v+h)/texture.height;
   return {texture,bucket:4104,order,positions,uvs:[left,top,right,top,left,bottom,right,bottom],color:[1,1,1,1]};
  });
 }
 /** 034240 → FB350 uses the existing body solver with the allocated 033D40
  * probe. Flags 0x21 prohibit its contact test from pushing world bodies. */
 private sweep(from:WorldPoint,toward:WorldPoint,range:number,step:number,solver:NativeBodySolver,bodies:readonly NativeBody[],clock:NativeWorldClock,scale?:number){
  const body=this.globals.aimingBody;
  if(!body||!(body.flags&0x20))throw Error('Native034240 prepared aiming body unavailable');
  if(!Number.isFinite(range)||!Number.isFinite(step)||range<0||step<0||!step&&range>.5)
   throw Error('Native034240 invalid sweep bounds');
  const vector=difference(toward,from),direction=normalize(vector,length(vector));
  const delta=addStep([0,0,0],direction,step);
  const {halfX,halfY,height}=body;
  try{
   if(scale!==undefined){body.halfX=f(halfX*scale);body.halfY=f(halfY*scale);body.height=f(height*scale);body.below=f(body.below*scale);}
   let distance=f(.5);
   for(let i=0;i<3;i++)body.position[i]=from[i];
   for(let count=0;count<32768;count++){
    const previous:WorldPoint=[...body.position];
    for(let i=0;i<3;i++)body.pendingMovement[i]=delta[i];
    if(solver.advance(body,bodies,clock)&0x7c){
     const point=addStep(previous,delta,1);
     for(let i=0;i<3;i++)body.position[i]=point[i];
     return {point,blocked:true};
    }
    distance=f(distance+step);
    if(distance>=range)return {point:[...body.position] as WorldPoint,blocked:false};
   }
   throw Error('Native034240 sweep exceeded bounded query');
  }finally{
   // 34561..34573 restore the fourth dimension from the saved height too.
   body.halfX=halfX;body.halfY=halfY;body.height=height;body.below=height;
  }
 }
 /** 033240 takes the nearest native capsule impact in the first matching
  * interval and projects its distance onto the segment direction. */
 private clipToActor(from:WorldPoint,to:WorldPoint,step:number,radius:number){
  const vector=difference(to,from),range=length(vector),direction=normalize(vector,range);
  if(!step&&range>0)throw Error('Native033240 capsule sweep cannot advance');
  let start=from,covered=0;
  for(let i=0;i<32768;i++){
   const amount=covered===0?step:Math.min(step,f(range-covered)),end=addStep(start,direction,amount);
   let nearest=10000;
   for(const {impact} of nativeCapsuleContacts(this.pool.actors,null,start,end,radius,0x1400,0,0x31))
    nearest=Math.min(nearest,length(difference(impact,start)));
   if(nearest!==10000)return {target:addStep(start,direction,nearest),actorHit:true};
   covered=f(covered+amount);
   if(covered>=range)return {target:to,actorHit:false};
   start=end;
  }
  throw Error('Native033240 capsule sweep exceeded bounded query');
 }
 /** 05B255 calls 032B70(weapon,1,0,0,1). It publishes the muzzle and
  * clipped target but suppresses pointer drawing during the ready transition. */
 updateReadyTarget(player:NativePoolActor,pose:Pick<NativeModelPose,'evaluate'|'bonePosition'>,solver:NativeBodySolver,bodies:readonly NativeBody[],clock:NativeWorldClock){
  this.sampleTarget(player,pose,solver,bodies,clock,true,false);
 }
 /** 062773 passes 032B70(weapon,1,0,1,0): follow the weapon's axis. */
 updateCompanionTarget(weapon:NativePoolActor,pose:Pick<NativeModelPose,'evaluate'|'bonePosition'>,solver:NativeBodySolver,bodies:readonly NativeBody[],clock:NativeWorldClock){
  const g=this.globals;
  g.byte(0x317360,0);
  if(g.readDword(0x7ebba0)&0x10000000)return;
  const model=weapon.model,body=g.aimingBody,selection=weapon.i16(1370);
  if(!model||!body||!this.pool.lifecycle.owns(weapon)||selection!==0)throw Error('Native062773 companion weapon or aim probe unavailable');
  pose.evaluate(model,clock);
  const joints=new Float32Array(6);
  pose.bonePosition(model,2,joints,0);pose.bonePosition(model,3,joints,3);
  const muzzle:WorldPoint=[joints[0],joints[1],joints[2]],tip:WorldPoint=[joints[3],joints[4],joints[5]];
  const axis=difference(tip,muzzle),direction=normalize(axis,length(axis));
  const profile=g.readDword(0x313d20);
  if(profile>1)throw Error('Native034240 unknown aim sample profile');
  const multiplier=profile===0?.5:.125;
  const range=g.readFloat(0x317370),step=f(f(clock.normalizedDelta*g.readFloat(0x317390))*multiplier);
  const {point}=this.sweep(muzzle,addStep(muzzle,direction,range),range,step,solver,bodies,clock);
  const {target}=this.clipToActor(muzzle,point,step,body.halfX);
  for(let i=0;i<3;i++){g.float(0x317340+4*i,muzzle[i]);g.float(0x317350+4*i,target[i]);}
  g.byte(0x317360,1);
  return {muzzle,target};
 }
 private sampleTarget(player:NativePoolActor,pose:Pick<NativeModelPose,'evaluate'|'bonePosition'>,solver:NativeBodySolver,bodies:readonly NativeBody[],clock:NativeWorldClock,clipActors:boolean,fullSize:boolean){
  const g=this.globals;
  g.byte(0x317360,0);
  if(g.readDword(0x7ebba0)&0x10000000)return;
  const weapon=player.attachments[2],body=g.aimingBody;
  if(!player.model||!weapon?.model||!this.pool.lifecycle.owns(weapon)||!body)throw Error('Native032B70 canonical aim actor, weapon or probe unavailable');
  const part=new Float32Array(3);
  pose.evaluate(weapon.model,clock);
  pose.bonePosition(weapon.model,2,part,0);
  const muzzle:WorldPoint=[part[0],part[1],part[2]];
  for(let i=0;i<3;i++)g.float(0x317340+4*i,muzzle[i]);
  const profile=g.readDword(0x313d20);
  if(profile>1)throw Error('Native034240 unknown aim sample profile');
  const multiplier=profile?f(.125):f(.5);
  const [x,y]=player.model.position,from:WorldPoint=[x,y,muzzle[2]],muzzleDistance=length(difference(muzzle,from));
  if(this.sweep(from,muzzle,muzzleDistance,f(f(muzzleDistance*.5)*multiplier),solver,bodies,clock).blocked){
   if(g.aimingPointer?.model)g.aimingPointer.model.flags|=1;
   return;
  }
  const selection=weapon.i16(1370);
  if(selection<0||selection>=8)throw Error('Native032B70 weapon slot outside Kotodama table');
  const range=g.readFloat(0x317370+4*selection),step=f(f(clock.normalizedDelta*g.readFloat(0x317390+4*selection))*multiplier);
  const eye:WorldPoint=[g.readFloat(0x802cc4),g.readFloat(0x802cc8),g.readFloat(0x802ccc)];
  const direction:WorldPoint=[g.readFloat(0x802cf4),g.readFloat(0x802cf8),g.readFloat(0x802cfc)];
  if(fullSize&&!this.kotodama)throw Error('Native034353 Kotodama sizing table unavailable');
  const scale=selection===0?f((fullSize?this.kotodama!.value(392):g.readDword(0x313cf0,true))*f(.01)):undefined;
  const ray=this.sweep(muzzle,addStep(eye,direction,range),range,step,solver,bodies,clock,scale);
  const {target,actorHit}=clipActors?this.clipToActor(muzzle,ray.point,step,f(body.halfX*(scale??1))):{target:ray.point,actorHit:false};
  for(let i=0;i<3;i++)g.float(0x317350+4*i,target[i]);
  g.byte(0x317360,1);
  return {muzzle,target,actorHit,selection};
 }
 /** 0582D0 -> 032B70 after 124B80. Position the pooled laser here and
  * pass the target marker to the existing renderer's sorted UI pass. */
 preparePresentation(player:NativePoolActor,pose:Pick<NativeModelPose,'evaluate'|'bonePosition'>,solver:NativeBodySolver,bodies:readonly NativeBody[],clock:NativeWorldClock,camera:NativeScreenProjection){
  const g=this.globals,weapon=g.aimingWeapon,packets:NativeUiQuadWork<U>[]=[];
  if(g.readDword(0x7ebba0)&0x10||!weapon||weapon.serial!==g.readDword(0x317d74)||!this.pool.lifecycle.owns(weapon))return {packets};
  if(weapon!==player.attachments[2])throw Error('Native0582D0 aim weapon differs from player attachment');
  const selected=g.readWord(0x7b9372,true);
  if(selected<0||selected>7)return {packets};
  if(selected===7){this.prepareAlternateArea(weapon,pose,clock,camera);return {packets};}
  const spread=selected===3;
  const aim=this.sampleTarget(player,pose,solver,bodies,clock,!spread,selected===0&&g.readByte(0x7b936d)!==0);
  if(!aim)return {packets};
  const pointer=g.aimingPointer?.model;
  if(!pointer)throw Error('Native032F2B pointer actor unavailable');
  const hideHud=g.readByte(0x786608)!==0;
  if(spread){
   pointer.flags|=1;
   if(hideHud)return {packets};
   const data=this.kotodama;
   if(!data)throw Error('Native032D7C Kotodama reticle table unavailable');
   const [cx,cy,dx,dy,tileX,tileY]=[408,412,416,420,424,428].map(at=>data.value(at));
   const x=cx-Math.trunc(tileX/2),y=cy-Math.trunc(tileY/2);
   for(const [sx,sy,u,v,du,dv] of [[x,y,tileX,tileY,tileX,tileY],[x-dx,y-dy,0,0,tileX,tileY],
    [x+dx,y-dy,tileX,0,-tileX,tileY],[x-dx,y+dy,0,tileY,tileX,-tileY],[x+dx,y+dy,tileX,tileY,-tileX,-tileY]])
    packets.push(this.aimMark(1,sx,sy,16,u,v,du,dv));
   return {packets};
  }
  const delta=difference(aim.muzzle,aim.target),[x,y,z]=delta;
  for(let i=0;i<3;i++)pointer.position[i]=aim.muzzle[i];
  pointer.heading=f(f(Math.atan2(y,x))+rightAngle);
  pointer.float(132,f(f(Math.atan2(z,length([x,y,0])))+rightAngle));
  pointer.float(124,length(delta));
  pointer.flags&=~0x1001;
  if(aim.actorHit&&!hideHud){
   const [screenX,screenY]=projectNativeScreenPoint(aim.target,camera);
   if(Number.isFinite(screenX)&&Number.isFinite(screenY))packets.push(this.aimMark(0,Math.trunc(screenX)-4,Math.trunc(screenY)-4,8,8*aim.selection,0,8,8));
  }
  return {packets,beam:{model:pointer,uvOffset:[aim.selection/8,0] as const}};
 }
 /** 035270 publishes the projected area from the resident 267/274/277 models. */
 private prepareAlternateArea(weapon:NativePoolActor,pose:Pick<NativeModelPose,'evaluate'|'bonePosition'>,clock:NativeWorldClock,camera:NativeScreenProjection){
  const g=this.globals,[area,background,outline]=g.aimingActors;
  if(!weapon.model||!area?.model||!outline?.model)throw Error('Native 035270 alternate target models unavailable');
  for(const m of [area.model,outline.model]){
   m.parent=weapon.model;m.word(224,2);m.position.fill(0);
   m.flags=(m.flags&~0x1001)|0x40;
  }
  area.model.dword(8,-1110651699);
  if(background?.model){
   const m=background.model,direction=this.cameraDirection(),d=normalize(direction,length(direction));
   const eye:WorldPoint=[g.readFloat(0x802cc4),g.readFloat(0x802cc8),g.readFloat(0x802ccc)];
   const position=addStep(eye,d,3),yaw=f(-Math.atan2(d[0],d[1])),pitch=f(Math.atan2(f(d[2]-1),0));
   const diagonal=f(yaw+f(Math.PI/4)),x=f(f(Math.cos(diagonal))*.25),y=f(f(Math.sin(diagonal))*.25);
   m.position[0]=f(position[0]+f(x-y));m.position[1]=f(position[1]+f(x+y));m.position[2]=position[2];
   m.float(128,yaw);m.float(132,pitch);m.flags=(m.flags&~0x1001)|0x40;
  }
  pose.evaluate(area.model,clock);
  const positions=new Float32Array(12),world=(i:number):WorldPoint=>[positions[i*3],positions[i*3+1],positions[i*3+2]];
  const projected=[];
  for(let n=0;n<4;n++){
   pose.bonePosition(area.model,n+1,positions,n*3);
   projected.push(projectNativeScreenPoint(world(n),camera));
  }
  const center=world(0);
  center.forEach((value,i)=>area.float(304+4*i,value));
  area.float(76,f(length(difference(center,world(1)))+length(difference(world(2),world(1)))));
  area.float(72,f(Math.hypot(f(projected[2][0]-projected[1][0]),f(projected[2][1]-projected[1][1]))));
  projected.forEach(([x,y],i)=>{area.float(256+12*i,x);area.float(260+12*i,y);});
  area.bytes[68]=0;
  this.alternateProjection=camera;
  g.dword(0x313cf4,2);
 }
 private cameraDirection():WorldPoint{
  const g=this.globals;
  return [g.readFloat(0x802cf4),g.readFloat(0x802cf8),g.readFloat(0x802cfc)];
 }
 /** 046470 needs all four target bones, the range gate and the facing gate. */
 intersectsAlternateArea(origin:WorldPoint,points:readonly [WorldPoint,WorldPoint,WorldPoint,WorldPoint]){
  const area=this.globals.aimingActors[0],projection=this.alternateProjection;
  if(!this.globals.readDword(0x313cf4)||!area||!projection)return false;
  const center:WorldPoint=[area.f32(304),area.f32(308),area.f32(312)];
  if(!(f(3*area.f32(76))>length(difference(origin,center))))return false;
  const normal=cross(difference(points[2],points[1]),difference(points[1],points[0]));
  if(!(-dot(normalize(normal,length(normal)),this.cameraDirection())>f(-.1)))return false;
  const a=[area.f32(256),area.f32(260)],b=[area.f32(280),area.f32(284)],c=[area.f32(292),area.f32(296)];
  const xMid=area.f32(268),yMid=area.f32(272),r=area.f32(72);
  const side=([ax,ay]:number[],[bx,by]:number[],x:number,y:number)=>f(f(f(y-by)*f(bx-ax))-f(f(x-bx)*f(by-ay)));
  return points.every(point=>{
   const [x,y]=projectNativeScreenPoint(point,projection);
   if(f(Math.hypot(f(x-xMid),f(y-yMid)))<r)return true;
   const p=side(a,b,x,y),q=side(b,c,x,y),s=side(c,a,x,y);
   return (p>0&&q>0&&s>0)||(p<0&&q<0&&s<0);
  });
 }
 private aimMark(slot:number,x:number,y:number,size:number,u:number,v:number,width:number,height:number):NativeUiQuadWork<U>{
  const texture=this.ui?.textures.get(this.globals.aimingTextures[slot]);
  if(!texture)throw Error('Native aiming mark texture lease unavailable');
  const left=(u+(width>0?.8:-.4))/texture.width,right=(u+width+(width>0?-.4:.8))/texture.width;
  const top=(v+(height>0?.8:-.4))/texture.height,bottom=(v+height+(height>0?-.4:.8))/texture.height;
  return {texture,bucket:4100,order:0,positions:[x,y,x+size,y,x,y+size,x+size,y+size],uvs:[left,top,right,top,left,bottom,right,bottom],color:[1,1,1,1],blend:slot===0?'one-one':undefined};
 }
 /** 060A5E-B6200 uses the SAME named texture bank as033D40. */
 async initializeTargetTexture(actor:NativePoolActor){if(!this.ui)throw Error('Native060A5E named texture owner unavailable');const epoch=this.epoch,generation=actor.allocationGeneration,slot=await this.ui.loadTexture('ui_jeno_target.btx',22);if(epoch!==this.epoch||generation!==actor.allocationGeneration||!this.pool.lifecycle.owns(actor)){this.ui.releaseTexture(slot);throw Error('Native target texture initialization cancelled');}this.textures.push(slot);actor.workView.setInt32(144,slot,true);this.trace.push('060AAD-target-texture');}
 private releaseActorNative(actor:NativePoolActor){const index=this.leases.findIndex(l=>l.actor===actor&&l.generation===actor.allocationGeneration);if(index<0)throw Error('Native aiming actor lease missing');this.pool.lifecycle.release(actor);this.leases.splice(index,1);}
 private releaseNamedNative(slot:number){if(!this.ui)throw Error('Native aiming texture owner unavailable');const index=this.textures.indexOf(slot);if(index<0)throw Error('Native aiming texture lease missing');this.ui.releaseTexture(slot);this.textures.splice(index,1);}
 /** 0351D0, distinct from prefix cancellation. */
 releaseTargetsNative(){for(let i=0;i<3;i++){const a=this.globals.aimingActors[i];if(a){this.releaseActorNative(a);this.globals.aimingActors[i]=null;}}this.alternateProjection=undefined;this.globals.dword(0x313cf4,0);this.trace.push('0351D0');}
 releaseTargetTextureNative(actor:NativePoolActor){const slot=actor.workView.getInt32(144,true);if(slot!==-1){if(!this.ui)throw Error('Native target texture owner unavailable');this.ui.synchronizeTextureDestruction();this.releaseNamedNative(slot);}this.trace.push('05DC41-target-texture');}
 /** 033C20 retains the registry's native row tail and does not free the
  * independent7EBBC8 camera body. Live effect/actor rows need their owners. */
 releasePointerNative(){this.clearShots?.();const g=this.globals;for(let i=0;i<96;i++){const at=0x313d40+144*i;if(g.readDword(at)||g.readDword(at+4))throw Error('Native033C20 live aiming registry actor owner unavailable');if(g.readDword(at+136,true)!==-1)throw Error('Native06AF10 live aiming effect owner unavailable');new Uint8Array(g.external.buffer,g.external.byteOffset+at+8-NATIVE_PLAYER_STARTUP_BASE,128).fill(0);}if(g.aimingPointer){this.releaseActorNative(g.aimingPointer);g.aimingPointer=null;}if(!this.ui)throw Error('Native033C20 named texture owner unavailable');this.ui.synchronizeTextureDestruction();for(let i=0;i<2;i++){const slot=g.aimingTextures[i];if(slot!==-1){this.releaseNamedNative(slot);g.aimingTextures[i]=-1;}}if(g.aimingBody){this.pool.releaseBody(g.aimingBody);g.aimingBody=null;}this.kotodama=undefined;this.trace.push('033C20');}
 releaseBoneLinkNative(){
  const s=this.residue;
  if(s){
   this.residue=undefined;
   if(s.actor.allocationGeneration===s.actorGeneration&&this.pool.lifecycle.owns(s.actor)){
    s.actor.model!.parent=null;s.actor.model!.word(224,-1);
    this.pool.lifecycle.release(s.actor);
   }
   this.globals.byte(0x313d28,0);
   this.ui!.releaseTexture(s.textureSlot);
   this.trace.push('0331E0-ball-residue');
   return;
  }else if(this.globals.readByte(0x313d28))throw Error('Native0331E0/CEC00 active bone HUD owner unavailable');
  this.trace.push('0331E0-native-disabled');
 }
 disposePrefix(){this.epoch++;this.clearShots?.();if(this.residue)this.releaseBoneLinkNative();if(this.residueTexture!==undefined){this.ui!.releaseTexture(this.residueTexture);this.residueTexture=undefined;}this.kotodama=undefined;this.pointerFailed=false;if(this.globals.aimingBody){this.pool.releaseBody(this.globals.aimingBody);this.globals.aimingBody=null;}for(const slot of this.textures)this.ui!.releaseTexture(slot);this.textures=[];for(const {actor,generation}of this.leases){if(actor.allocationGeneration!==generation)throw Error('Native aiming actor lease changed');this.pool.lifecycle.release(actor);}this.leases=[];this.globals.aimingActors.fill(null);this.globals.aimingPointer=null;this.globals.aimingTextures.fill(-1);this.alternateProjection=undefined;this.globals.dword(0x313cf4,0);}
}
