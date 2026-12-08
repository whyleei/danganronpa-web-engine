import type {LinInstruction} from '../formats/lin.ts';
import {NATIVE_UI_SEPIA_FLAG,nativeScriptFadeBlocked,type NativeScriptGlobals} from './native-script-globals.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {NativeLinFlashTable} from './native-lin-flash.ts';
import type {NativeUiQuadWork,NativeUiResource,NativeUiResources,NativeUiSolidWork,NativeUiTexture,PreparedUiTexture} from './native-ui-resource.ts';

const BASE=0x769b04, STRIDE=84, FULL=4096, EDGE=960*512;
const truncateStep=(value:number)=>Math.trunc(value/32)*32;
const signedPosition=(units:number)=>(units<<16>>16)/16;

export function nativePortraitPath(character:number,expression:number,baseCostume:boolean){
 const variant=character===0&&!baseCostume?expression+40:expression;
 return `data/_cg/bustup_${String(character).padStart(2,'0')}_${String(variant).padStart(2,'0')}.btx`;
}

/** A3530 reads the 16-byte BUSTUPANM64 rows, terminated by a negative actor. */
export class NativePortraitAnimationTable {
 private entries=new Map<number,string>();
 constructor(source:Uint8Array){
  const v=new DataView(source.buffer,source.byteOffset,source.byteLength);
  const rows=v.getBigUint64(24,true),count=v.getUint32(32,true);
  if(!rows||rows+16n*BigInt(count)>BigInt(source.length))throw Error('Native BUSTUPANM64 table outside source');
  for(let i=0;i<count;i++){
   const at=Number(rows)+16*i,character=v.getInt16(at,true),expression=v.getInt16(at+2,true);
   if(character<0)break;
   const offset=v.getBigUint64(at+8,true);
   if(!offset||offset>=BigInt(source.length))throw Error('Native BUSTUPANM64 name outside source');
   const name=source.subarray(Number(offset),Number(offset)+64),end=name.indexOf(0);
   const file=end>0?new TextDecoder().decode(name.subarray(0,end)):'';
   if(!/^[a-z0-9_]+$/i.test(file))throw Error('Invalid native BUSTUPANM64 name');
   const key=character*256+expression;
   if(!this.entries.has(key))this.entries.set(key,file+'.pak');
  }
 }
 file(character:number,expression:number){return this.entries.get(character*256+expression);}
}

type PortraitAssets<T>={texture:NativeUiTexture<T>;flash?:NativeUiResource<T>};
type PortraitSlot<T>=Partial<PortraitAssets<T>>&{
 pending?:boolean;
 prepared?:Partial<PortraitAssets<T>>;
 loadComplete?:boolean;
 playing?:boolean;
 failed?:{cause:unknown};
};

/** 09D150 → A73F0 → A7880. Three active and three outgoing native rows.
 * The sidecars hold leases in the same UI bank as the rest of the LIN UI. */
export class NativePortraits<T>{
 private readonly slots:(PortraitSlot<T>|undefined)[]=Array(6);
 private readonly positions:number[];
 private readonly enterLabel:string;
 private readonly jobs=new Set<Promise<void>>();
 private readonly ui:NativeUiResources<T>;
 private readonly memory:NativePlayerStartupGlobals;
 private readonly globals:NativeScriptGlobals;
 private readonly loadTable:()=>Promise<Uint8Array>;
 private readonly loadTexture:(path:string,sepia?:boolean)=>Promise<PreparedUiTexture<T>>;
 private animations?:Promise<NativePortraitAnimationTable>;
 constructor(ui:NativeUiResources<T>,memory:NativePlayerStartupGlobals,globals:NativeScriptGlobals,
  params:Uint8Array,loadTable:()=>Promise<Uint8Array>,loadTexture:(path:string,sepia?:boolean)=>Promise<PreparedUiTexture<T>>){
  this.ui=ui;this.memory=memory;this.globals=globals;this.loadTable=loadTable;this.loadTexture=loadTexture;
  const v=new DataView(params.buffer,params.byteOffset,params.byteLength),base=Number(v.getBigUint64(24,true));
  if(base<1||base+876>params.length)throw Error('Native PARAMS64 portrait positions outside source');
  this.positions=[864,872,868].map(at=>v.getInt32(base+at,true));
  this.enterLabel=new NativeLinFlashTable(params).label(1);
  for(let slot=0;slot<this.slots.length;slot++){
   this.memory.word(BASE+STRIDE*slot+30,400);
   this.memory.word(BASE+STRIDE*slot+42,8);
  }
  this.memory.word(0x769d7e,4102);
  this.clear();
 }
 get pending(){return this.slots.some(slot=>slot?.pending===true);}
 /** 09CF50 requests the existing A73F0 three-sample close once. */
 closeForScriptTeardown(){
  if(!(this.globals.scriptFlags&0x80000000))return false;
  for(let slot=0;slot<3;slot++)if(this.get(slot,0)>=0&&!this.memory.readByte(BASE+STRIDE*slot+16))this.byte(slot,16,3);
  return true;
 }
 async settled(){await Promise.all(this.jobs);}
 private accelerated(){return ((this.memory.readWord(0x80352c)|this.memory.readWord(0x803536))&0x4040)===0x4040;}
 private get(slot:number,field:number){return this.memory.readDword(BASE+STRIDE*slot+field,true);}
 private put(slot:number,field:number,value:number){this.memory.dword(BASE+STRIDE*slot+field,value);}
 private byte(slot:number,field:number,value:number){this.memory.byte(BASE+STRIDE*slot+field,value);}
 private release(slot:number){
  const previous=this.slots[slot];this.slots[slot]=undefined;
  this.releaseLease(previous);
  this.releaseLease(previous?.prepared);
  this.put(slot,0,-1);this.put(slot,8,0);this.put(slot,12,-1);this.byte(slot,16,0);this.put(slot,72,0);this.put(slot,76,0);this.byte(slot,80,0);
 }
 private releaseLease(lease?:Partial<PortraitAssets<T>>){
  const flash=lease?.flash,texture=lease?.texture;
  if(flash&&this.ui.records[flash.id]===flash)this.ui.release(flash.id);
  if(texture&&this.ui.textures.get(texture.slot)===texture)this.ui.releaseTexture(texture.slot);
 }
 clear(){
  for(let i=0;i<this.slots.length;i++)this.release(i);
  this.memory.byte(0x769dbc,0);
  this.globals.scriptFlags=(this.globals.scriptFlags&0x7fffffff)>>>0;
 }
 private load(slot:number,state:PortraitSlot<T>,path:string,character:number,expression:number){
  const cached=this.ui.retainResolvedTexture(path);
  if(cached){
   state.texture=cached;this.put(slot,12,cached.slot);
   return;
  }
  const animated=this.globals.resourceLoaded!==0;
  const prepared:Partial<PortraitAssets<T>>={};
  state.prepared=prepared;
  state.pending=true;
  const run=(async()=>{
   const lease:Partial<PortraitAssets<T>>={};
   try{
    const textureId=await this.ui.loadResolvedTexture(path,()=>this.loadTexture(path,!!(this.globals.scriptFlags&NATIVE_UI_SEPIA_FLAG)),true);
    lease.texture=this.ui.textures.get(textureId);
    if(this.slots[slot]!==state)return;
    if(!lease.texture)throw Error('Native portrait texture lost its UI lease');
    // A73F0 can publish the BTX while the separate LLFS read is still pending.
    prepared.texture=lease.texture;
    lease.texture=undefined;
    if(animated){
     const table=await (this.animations??=this.loadTable().then(source=>new NativePortraitAnimationTable(source)).catch(error=>{this.animations=undefined;throw error;}));
     const file=table.file(character,expression);
     if(file&&this.slots[slot]===state){
      lease.flash=this.ui.get(await this.ui.load(file,27,!!(this.globals.scriptFlags&NATIVE_UI_SEPIA_FLAG)));
      if(this.slots[slot]!==state)return;
      lease.flash.visible(false);
      if(lease.flash.v.getInt16(40,true)>3&&this.memory.readByte(0x7b931d)===3)lease.flash.swapTextures(0,3);
      prepared.flash=lease.flash;
      lease.flash=undefined;
     }
    }
    if(this.slots[slot]===state)state.loadComplete=true;
   }catch(cause){
    if(this.slots[slot]===state){
     this.releaseLease(state);
     this.releaseLease(prepared);
     delete prepared.texture;
     delete prepared.flash;
     delete state.texture;
     delete state.flash;
     state.failed={cause};
    }
   }finally{this.releaseLease(lease);}
  })();
  this.jobs.add(run);
  void run.then(()=>this.jobs.delete(run),()=>this.jobs.delete(run));
 }
 private transfer(slot:number){
  const old=this.slots[slot];
  this.release(slot+3);
  if(old?.flash&&this.ui.records[old.flash.id]===old.flash)old.flash.visible(false);
  this.slots[slot+3]=old;this.slots[slot]=undefined;
  for(const field of [0,4,12,76])this.put(slot+3,field,this.get(slot,field));
  const x=truncateStep(this.get(slot,20)),alpha=truncateStep(this.get(slot,32));
  this.tween(slot+3,20,x,x);
  this.tween(slot+3,32,alpha,this.accelerated()?alpha:0);
  this.byte(slot+3,16,3);
  this.put(slot,12,-1);this.put(slot,76,0);this.byte(slot,80,0);
 }
 private tween(slot:number,offset:number,now:number,target:number){
  this.put(slot,offset,now);
  this.put(slot,offset+4,target);
  this.byte(slot,offset+8,0);
 }
 execute(c:LinInstruction){
  const p=c.operands;
  if(c.opcode===0x7013){
   const m=this.memory;
   if(m.readByte(0x769dbc))return {yield:true,nextOffset:c.offset};
   if(p.length!==7)throw Error('Native 09D640 screen flash operands unavailable');
   const [r,g,b,fadeIn,hold,fadeOut,opacity]=p;
   m.dword(0x769d60,Math.max(1,fadeIn));m.dword(0x769d64,32*hold);m.dword(0x769d68,Math.max(1,fadeOut));
   m.dword(0x769d6c,opacity);m.dword(0x769d74,(r<<16)|(g<<8)|b);
   const mode=m.readDword(0x7b9740);
   if(mode<=1)m.word(0x769d7e,mode===1?4108:4102);
   m.qwordZero(0x769db4);m.byte(0x769dbc,1);
   return {yield:false};
  }
  if(c.opcode===0x7030&&p[0]===0&&p[1]===0x44){this.globals.resourceLoaded=Number(!!(p[2]||p[3]));return {yield:false};}
  if(c.opcode===0x7030&&p[0]===0&&p[1]===0x37){
   this.globals.scriptFlags=p[2]||p[3]?(this.globals.scriptFlags|NATIVE_UI_SEPIA_FLAG)>>>0:(this.globals.scriptFlags&~NATIVE_UI_SEPIA_FLAG)>>>0;
   return {yield:false};
  }
  if(c.opcode!==0x7012)return;
  const [slot,character,expression,side,transition]=p;
  if(slot>=3||side>4)throw Error('Unsupported native 09D150 portrait slot or side');
  if(this.pending)throw Error('Native 09D150 portrait command arrived while loading');
  const previous=this.get(slot,0),different=previous!==character||this.get(slot,4)!==expression;
  if(previous>=0&&different&&side<3)this.transfer(slot);
  if(side!==3){
   const path=nativePortraitPath(character,expression,!!(this.memory.readDword(0x7b9790)&8));
   if(this.slots[slot]?.texture?.name!==path){
    this.release(slot);
    const next:PortraitSlot<T>={};this.slots[slot]=next;
    this.load(slot,next,path,character,expression);
   }
  }
  this.put(slot,0,character);this.put(slot,4,expression);this.byte(slot,17,0);
  if(side===4){this.tween(slot,20,EDGE,EDGE);this.tween(slot,32,0,0);return {yield:true};}
  const target=side===3?0:(this.positions[side]-(side===0&&character===10?30:side===1&&character===9?64:0))*512;
  this.tween(slot,32,FULL,FULL);
  if(side===3){
   if(transition===1)this.tween(slot,32,this.accelerated()?0:FULL,0);
   else if(transition===3||transition===4)this.tween(slot,20,truncateStep(this.get(slot,20)),transition===3?-EDGE:EDGE);
   else this.tween(slot,32,0,0);
   this.byte(slot,16,3);
   const flash=this.slots[slot]?.flash;
   if(flash&&this.ui.records[flash.id]===flash)flash.visible(false);
  }else{
   const now=transition===2?truncateStep(this.get(slot,20)):transition===3?-EDGE:transition===4?EDGE:target;
   this.tween(slot,20,now,target);
   if(transition===1)this.tween(slot,32,0,FULL);
   this.byte(slot,16,0);
  }
  return {yield:true};
 }
 private advanceTween(slot:number,offset:number,delta:number){
  const now=this.get(slot,offset),target=this.get(slot,offset+4);
  this.byte(slot,offset+8,Number(now===target));
  if(now===target)return true;
  const step=delta*this.memory.readWord(BASE+STRIDE*slot+offset+10,true);
  const direction=Math.sign(target-now),oldStep=truncateStep(now),next=now+direction*step;
  const sample=!step||direction*(next-target)>0?target:truncateStep(next)===oldStep?oldStep+direction*32:next;
  this.put(slot,offset,direction*(sample-target)>0?target:sample);
  return false;
 }
 advance(delta:number){
  const fast=this.accelerated();
  this.globals.scriptFlags=(this.globals.scriptFlags&0x7fffffff)>>>0;
  for(let slot=0;slot<this.slots.length;slot++){
   const state=this.slots[slot];
   if(state?.failed){
    this.put(slot,12,-1);this.put(slot,76,0);
    throw Error('Native A73F0 portrait preparation failed',state.failed);
   }
   if(this.get(slot,0)<0)continue;
   this.globals.scriptFlags=(this.globals.scriptFlags|0x80000000)>>>0;
   if(state?.prepared?.texture){
    state.texture=state.prepared.texture;
    this.put(slot,12,state.texture.slot);
    delete state.prepared.texture;
   }
   if(state?.loadComplete){
    state.flash=state.prepared?.flash;
    this.put(slot,76,state.flash?.id??0);
    state.prepared=undefined;state.pending=false;
    state.loadComplete=false;
   }
   if(state?.pending||(slot>=3&&this.slots[slot-3]?.pending))continue;
   const xReady=this.advanceTween(slot,20,delta),alphaReady=this.advanceTween(slot,32,delta);
   if(!xReady||!alphaReady){
    if(fast)for(const offset of [20,32]){
     this.put(slot,offset,this.get(slot,offset+4));this.byte(slot,offset+8,1);
    }
    continue;
   }
   const closing=this.memory.readByte(BASE+STRIDE*slot+16);
   if(closing>0){
    if(closing===1)this.release(slot);else this.byte(slot,16,closing-1);
   }else if(slot<3&&state?.flash&&!state.playing){
    state.flash.v.setUint32(288,4102,true);
    state.flash.seekLabel(this.enterLabel);state.flash.visible(true);
    state.playing=true;this.byte(slot,80,1);
   }
  }
  this.advanceColorFlash(delta);
 }
 /** AAED0 advances after A73F0. In the portrait branch even a hidden
  * outgoing slot can keep the full-screen flash clock waiting. */
 private advanceColorFlash(delta:number){
  const m=this.memory;
  if(!m.readByte(0x769dbc)||m.readByte(0x760755)||m.readByte(0x760751)>=8)return;
  if(nativeScriptFadeBlocked(this.globals))return;
  if(this.globals.scriptFlags&0x80000000){
   for(let slot=0;slot<this.slots.length;slot++)if(this.get(slot,0)>=0){
    const row=BASE+slot*STRIDE;
    if((slot<3&&this.get(slot,8)>0)||!m.readByte(row+28)||!m.readByte(row+40))return;
   }
  }
  const phase=m.readDword(0x769db8),opacity=m.readDword(0x769d6c),ticks=m.readDword(0x769db4,true);
  if(phase===1){
   if(ticks+delta>=m.readDword(0x769d64)){m.dword(0x769db8,2);m.dword(0x769db4,32*opacity);}
   else m.dword(0x769db4,ticks+delta);
   return;
  }
  if(phase!==0&&phase!==2)throw Error('Native AAED0 invalid color flash phase');
  const step=Math.trunc(delta*opacity/m.readDword(phase===0?0x769d60:0x769d68));
  const next=phase===0?Math.min(32*opacity,ticks+step):ticks-step;
  if(phase===0&&next>=32*opacity){m.dword(0x769db8,1);m.dword(0x769db4,0);}
  else m.dword(0x769db4,next);
  if(phase===2&&next<=0){m.byte(0x769dbc,0);return;}
  m.dword(0x769d74,(m.readDword(0x769d74)&0xffffff)|(Math.trunc(next/32)<<24));
 }
 /** A3C96 and A36DC submit an untextured full-screen primitive. */
 colorFlash():NativeUiSolidWork[]{
  const m=this.memory;
  if(!m.readByte(0x769dbc))return [];
  const rgba=m.readDword(0x769d74);
  return [{texture:null,bucket:m.readWord(0x769d7e),order:0,
   positions:[0,0,960,0,0,544,960,544],uvs:[0,0,0,0,0,0,0,0],
   color:[16,8,0,24].map(shift=>Math.min(255,2*(rgba>>>shift&255))/255)}];
 }
 work():NativeUiQuadWork<T>[]{
  const work:NativeUiQuadWork<T>[]=[];
  if(this.memory.readByte(0x76a193)===1||this.globals.scriptFlags&0x8400000||this.memory.readWord(0x76a2e8)===257)return work;
  const cutIn=this.memory.readByte(0x76a41d);
  if(cutIn>=1&&cutIn<=4)return work;
  const shifted=this.memory.readByte(0x769dd4)!==0;
  const baseX=shifted?this.memory.readDword(0x769dcc,true)-8:-8;
  const y=shifted?signedPosition(16*this.memory.readDword(0x769dd0,true)):0;
  for(let slot=0;slot<this.slots.length;slot++){
   const state=this.slots[slot],texture=state?.texture,alpha=Math.trunc(this.get(slot,32)/32);
   if(!texture||alpha<=0||this.ui.textures.get(texture.slot)!==texture)continue;
   const row=BASE+slot*STRIDE;
   if(this.memory.readByte(row+16)&&this.memory.readByte(row+28)&&this.memory.readByte(row+40))continue;
   const x=signedPosition(16*baseX+Math.trunc(this.get(slot,20)/32));
   // A7880 → 080600 shares the drawn portrait's signed 12.4 origin with its LLFS record.
   const flash=state.flash;
   if(slot<3&&state.playing&&flash&&this.ui.records[flash.id]===flash){
    flash.v.setFloat32(60,x,true);
    flash.v.setFloat32(64,y,true);
   }
   const u=.8/texture.width,v=.8/texture.height,u1=(1920-.4)/texture.width,v1=(1088-.4)/texture.height;
   work.push({texture,bucket:4101,order:slot,positions:[x,y,x+960,y,x,y+544,x+960,y+544],
    uvs:[u,v,u1,v,u,v1,u1,v1],color:[1,1,1,Math.min(255,2*alpha)/255]});
  }
  return work;
 }
 /** Event phase 5 uses the protected dialogue playback path instead of the
  * general UI pass that already advances these PAKs in ordinary play. */
 eventFlashWork():NativeUiQuadWork<T>[]{
  const work:NativeUiQuadWork<T>[]=[];
  if(this.memory.readDword(0x7ebba4)&0x8000||this.memory.readDword(0x7ebba0)&0x40000)return work;
  for(const state of this.slots){
   const flash=state?.flash;
   if(!flash||this.ui.records[flash.id]!==flash)continue;
   this.ui.advanceOwnedResource(flash.id);
   flash.appendQuadWork(work,this.ui.textures);
  }
  return work;
 }
}
