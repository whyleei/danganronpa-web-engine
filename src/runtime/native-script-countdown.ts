import {readLinArgumentBlock,type LinInstruction} from '../formats/lin.ts';
import {nativeUiTextureRegion} from './dialogue-window.ts';
import type {LinMachine} from './lin-machine.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeUiQuadWork,NativeUiResources,NativeUiTexture,PreparedUiTexture} from './native-ui-resource.ts';

export const NATIVE_COUNTDOWN_LAYOUT='data/_scr/Timer.bnl';
export const NATIVE_COUNTDOWN_ATLAS='data/_cg/time_num.btx';
export const NATIVE_COUNTDOWN_CUES=[51,52,53] as const;
const readyAddress=0x76a171,tickingAddress=0x76a172,visibleAddress=0x76a174;
type Preparation<T>={texture?:NativeUiTexture<T>;rectangles?:readonly Rectangle[];failure?:{cause:unknown};job?:Promise<void>};
type Rectangle={x:number;y:number;width:number;height:number;u:number;v:number;uw:number;vh:number};

function readTimerRectangles(bytes:Uint8Array):readonly Rectangle[]{
 if(bytes.length!==8+18*28)throw Error('Native B3BF0 Timer.bnl rectangle table has the wrong size');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 return Array.from({length:18},(_,i)=>{
  const word=(offset:number)=>view.getInt16(8+28*i+offset,true);
  const rectangle={x:word(6),y:word(8),width:word(10),height:word(12),u:word(14),v:word(16),uw:word(18),vh:word(20)};
  if(rectangle.width<=0||rectangle.height<=0||rectangle.uw<=0||rectangle.vh<=0)
   throw Error('Native B3BF0 timer rectangle has no area');
  return rectangle;
 });
}

/** B37B0/AE360/AC670 use work 13 and the shared UI texture bank.
 * B3AD0 advances only when the script engine reaches its dispatch clock. */
export class NativeScriptCountdown<T>{
 private preparation?:Preparation<T>;
 private closing=-1;
 private readonly ui:NativeUiResources<T>;
 private readonly g:NativePlayerStartupGlobals;
 private readonly read:()=>Promise<Uint8Array>;
 private readonly loadAtlas:()=>Promise<PreparedUiTexture<T>>;
 private readonly cue:(id:number)=>void;
 constructor(ui:NativeUiResources<T>,globals:NativePlayerStartupGlobals,read:()=>Promise<Uint8Array>,loadAtlas:()=>Promise<PreparedUiTexture<T>>,cue:(id:number)=>void){
  this.ui=ui;this.g=globals;this.read=read;this.loadAtlas=loadAtlas;this.cue=cue;
 }
 get blocksDispatch(){return this.closing>=0;}
 settled(){return this.preparation?.job;}
 /** A7DD0 -> AF140/AE360 restores an active countdown without resetting
  * work 13 or playing the start chime. */
 async restore(current:()=>boolean){
  this.prepare();
  const prep=this.preparation;
  await prep?.job;
  if(!current()||this.preparation!==prep)throw Error('Native AE360 timer context changed');
  if(prep?.failure)throw Error('Native AE360 timer resources failed',prep.failure);
  if(!prep?.texture)throw Error('Native AE360 timer texture lease unavailable');
  this.g.byte(visibleAddress,1);this.g.byte(tickingAddress,1);
 }
 private prepare(){
  if(this.preparation)return;
  const request:Preparation<T>={};
  this.preparation=request;
  request.job=(async()=>{
   const rectangles=readTimerRectangles(await this.read());
   if(this.preparation!==request)return;
   const id=await this.ui.loadResolvedTexture(NATIVE_COUNTDOWN_ATLAS,this.loadAtlas,true);
   const texture=this.ui.textures.get(id);
   if(texture?.name!==NATIVE_COUNTDOWN_ATLAS){
    if(this.preparation!==request)return;
    throw Error('Native AE360 timer texture lease unavailable');
   }
   if(this.preparation!==request){this.ui.releaseTexture(id);return;}
   if(rectangles.some(r=>r.u<0||r.v<0||r.u+r.uw>texture.width||r.v+r.vh>texture.height)){
    this.ui.releaseTexture(id);
    throw Error('Native B3BF0 timer rectangle outside atlas');
   }
   request.texture=texture;
   request.rectangles=rectangles;
   this.g.dword(0x76a160,id);this.g.byte(readyAddress,1);
  })().catch(cause=>{if(this.preparation===request)request.failure={cause};});
 }
 execute(c:LinInstruction,m:LinMachine){
  const p=c.operands,word=(at:number)=>p[at]*256+p[at+1];
  if(c.opcode!==0x7030||word(0)!==0x18)return;
  const mode=word(2),value=word(4)<<16>>16,display=!!word(6),save=m.nativeGlobals?.gameFlags;
  if(!save)throw Error('Native B37B0 shared timer flags unavailable');
  if(this.blocksDispatch)return {yield:true,nextOffset:c.offset};
  if(mode===5){
   if(this.g.readByte(readyAddress)===1){this.closing=4;this.g.word(visibleAddress,0x0400);}
   save.flags&=~8;
   return {yield:true};
  }
  this.prepare();
  if(this.preparation?.failure)throw Error('Native AE360 timer resources failed',this.preparation.failure);
  if(!this.preparation?.texture)return {yield:true,nextOffset:c.offset};
  if(mode===1){
   const seconds=value-40*Math.trunc(value/100);
   m.work[13]=1920*seconds;
   this.g.byte(visibleAddress,1);this.g.byte(tickingAddress,1);
   this.g.dword(0x76a164,-1);save.flags|=8;
   this.cue(NATIVE_COUNTDOWN_CUES[0]);
  }else if(mode===2||mode===3){
   this.g.byte(tickingAddress,Number(mode===3&&display));this.g.byte(visibleAddress,Number(display));
   if(mode===2)save.flags&=~8;else save.flags|=8;
  }else if(mode===4){
   const {jump,label}=readLinArgumentBlock(m.file,c);
   const limit=value>0?60*(value-40*Math.trunc(value/100)):value;
   return {yield:false,nextOffset:Math.trunc(m.work[13]/32)<=limit?jump.nextOffset:label.nextOffset};
  }
  return {yield:false};
 }
 advanceTasks(){
  if(this.closing<0)return;
  if(this.closing===0)this.clear();
  else this.g.byte(visibleAddress+1,--this.closing);
 }
 advance(delta:number,m:LinMachine){
  if(this.blocksDispatch||!(m.work[13]>0)||this.g.readByte(tickingAddress)!==1||
    (this.g.readDword(0x7ebba0)&0x4000))return;
  const remaining=Math.max(0,m.work[13]-delta);
  m.work[13]=remaining;
  if(!remaining){this.cue(NATIVE_COUNTDOWN_CUES[2]);return;}
  const frames=Math.trunc(remaining/32),second=Math.trunc(frames/60)+1;
  if(frames>=3600||second===this.g.readDword(0x76a164,true)||(second>=10&&second%5))return;
  this.g.dword(0x76a164,second);
  this.cue(NATIVE_COUNTDOWN_CUES[1]);
 }
 work(ticks:number):NativeUiQuadWork<T>[]{
  if(this.g.readByte(visibleAddress)!==1)return [];
  // A3A80 leaves this bucket out while a modal UI owns the display.
  const archive=this.g.readByte(0x76a41d);
  if((archive>=1&&archive<=4)||this.g.readByte(0x76a193)===1||
    (this.g.readDword(0x76075c)&0x8400000)||this.g.readWord(0x76a2e8)===257||
    this.g.readByte(0x786608)||(this.g.readDword(0x7ebba0)&0x4000))return [];
  const texture=this.preparation?.texture,rects=this.preparation?.rectangles;
  if(!texture||!rects||this.ui.textures.get(texture.slot)!==texture)throw Error('Native B3BF0 timer texture owner unavailable');
  const frames=Math.trunc(ticks/32),minutes=Math.trunc(frames/3600),seconds=Math.trunc(frames/60)%60,centis=Math.trunc((frames%60)*100/60);
  if(frames<0||minutes>99)throw Error('Native B3BF0 timer outside displayed range');
  const indices=[8+Math.trunc(minutes/10),8+minutes%10,2,8+Math.trunc(seconds/10),8+seconds%10,5,8+Math.trunc(centis/10),8+centis%10];
  return indices.map((source,i)=>{
   const {x,y,width,height}=rects[i],{u,v,uw,vh}=rects[source];
   const uv=nativeUiTextureRegion({x:u,y:v,width:uw,height:vh},texture.width,texture.height,false);
   const u0=uv.x/texture.width,v0=uv.y/texture.height,u1=(uv.x+uv.width)/texture.width,v1=(uv.y+uv.height)/texture.height;
   const intensity=Number(frames>1800),alpha=i===2?2*Math.trunc(128*Math.min(centis,100-centis)/100)/255:1;
   return {texture,bucket:4106,order:i,positions:[x,y,x+width,y,x,y+height,x+width,y+height],
    uvs:[u0,v0,u1,v0,u0,v1,u1,v1],color:[1,intensity,intensity,alpha]};
  });
 }
 clear(){
  const texture=this.preparation?.texture;
  this.preparation=undefined;this.closing=-1;
  if(texture&&this.ui.textures.get(texture.slot)===texture)this.ui.releaseTexture(texture.slot);
  this.g.dword(0x76a160,0);this.g.word(readyAddress,0);this.g.word(visibleAddress,0);
 }
}
