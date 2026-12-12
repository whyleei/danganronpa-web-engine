import {nativeSpeakerRect,NATIVE_DIALOGUE_FILES} from './dialogue-window.ts';
import type {NativeDialogueHistory} from './native-dialogue-history.ts';
import type {NativeFlashTable} from './native-flash-table.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import type {NativeUiResource,NativeUiResources} from './native-ui-resource.ts';

export const NATIVE_DIALOGUE_LOG_MOVIES=[['system_backlog.pak',28],['menu_scr.pak',27],['menu_bg.pak',28],['file_btnavi.pak',28]] as const;
export const NATIVE_DIALOGUE_LOG_TABLES=['data/_scr/system_backlog.bnu','data/_flash/ha/navi_tx_uv.bnu'] as const;
type Voice=NonNullable<ReturnType<NativeDialogueHistory['read']>['voice']>;
type LogInput={up?:boolean;down?:boolean;direction?:number;held?:boolean;confirm?:boolean;cancel?:boolean};
type Bindings={read:(path:string)=>Promise<Uint8Array>;buttonUv:()=>Uint8Array;device:()=>number;chapter:()=>number;
 fade:FadeState;palette:Uint32Array;enter:()=>()=>void;hideDialogue:()=>()=>void;setVisible:(visible:boolean)=>void;
 cue:(id:number)=>void;voice:(entry:Voice,signal:AbortSignal)=>Promise<void>;stopVoices:()=>void;skipCloseFade:()=>boolean};
type Session<T>={phase:'fade-out'|'loading'|'opening'|'browse'|'boundary'|'fade-close'|'closing'|'release';release:()=>void;restore?:()=>void;
 records:NativeUiResource<T>[];ready:boolean;layout?:DataView;names?:Uint8Array;failure?:{cause:unknown};
 alpha:number;delay:number;top:number;selected:number;voice?:{key:string;cancel:AbortController}};
const rowName=(head:string,n:number)=>head+'00'+n;
const chapterClips=['p_system_title_tx','p_chapter_tx','p_yazirusi_000','p_yazirusi_001','p_yazirusi_002','p_chapter_ef'];

/** A6FB0 opens the C2300/2660 reader over the existing save ring and LIN UI bank. */
export class NativeDialogueLog<T>{
 private state?:Session<T>;
 private readonly ui:NativeUiResources<T>;
 private readonly history:NativeDialogueHistory;
 private readonly flash:NativeFlashTable;
 private readonly bindings:Bindings;
 constructor(ui:NativeUiResources<T>,history:NativeDialogueHistory,flash:NativeFlashTable,bindings:Bindings){
  this.ui=ui;this.history=history;this.flash=flash;this.bindings=bindings;
 }
 get active(){return !!this.state;}
 get selection(){const s=this.state;return s?{phase:s.phase,top:s.top,selected:s.selected}:null;}
 open(){
  if(this.state)return false;
  const b=this.bindings,release=b.enter();
  this.state={phase:'fade-out',release,records:[],ready:false,alpha:0,delay:0,
   selected:this.history.count-1,top:Math.max(0,this.history.count-4)};
  b.cue(2);b.stopVoices();startFadeToColor(b.fade,30,0,b.palette,true);
  return true;
 }
 private async load(s:Session<T>){
  const b=this.bindings;
  try{
   for(const [file,kind] of NATIVE_DIALOGUE_LOG_MOVIES){
    const id=await this.ui.load(file,kind);
    if(this.state!==s){this.ui.release(id);return;}
    const record=this.ui.get(id);record.visible(false);s.records.push(record);
   }
   const [layout,navi,names]=await Promise.all([...NATIVE_DIALOGUE_LOG_TABLES,NATIVE_DIALOGUE_FILES.names].map(b.read));
   if(this.state!==s)return;
   if(layout.length<512||navi.length<116)throw Error('Native C2170 dialogue log UV table truncated');
   s.layout=new DataView(layout.buffer,layout.byteOffset,layout.byteLength);s.names=names;
   const nav=new DataView(navi.buffer,navi.byteOffset,navi.byteLength),button=b.buttonUv();
   if(button.byteLength<164)throw Error('Native C2E50 dialogue log button table truncated');
   const buttonView=new DataView(button.buffer,button.byteOffset,button.byteLength);
   const [panel,scroll,background,navigation]=s.records;
   for(const [i,record] of s.records.entries()){
    record.order([30,400,0,400][i]);record.v.setUint32(288,4100,true);record.seekLabel('fl_stop');
   }
   const bind=(record:NativeUiResource<T>,name:string,slot:number,uv:DataView,offset:number)=>{
    record.texture(name,record.textureSlot(slot));record.uv(name,uv.getUint16(offset,true),uv.getUint16(offset+2,true));
   };
   for(let i=0;i<4;i++){
    bind(panel,rowName('p_chara_icon_off_',i),1,s.layout,336);
    panel.texture(rowName('p_chara_icon_',i),panel.textureSlot(1));
    bind(panel,rowName('p_rappa_',i),1,s.layout,400);
    bind(panel,rowName('p_name_pl_',i),1,s.layout,496);
   }
   for(const [name,offset] of [['i_scroll',352],['i_scroll_ball_grey',368],['i_scroll_ball_yellow',384],['i_old_new_tx_old',448],['i_old_new_tx_new',464]] as const)
    bind(panel,name,1,s.layout,offset);
   const device=b.device();
   if(device===1||device===2){navigation.swapTextures(2,device+2);background.swapTextures(3,device+5);}
   for(const [name,offset] of [['i_bt_akey',160],['i_bt_circle',96],['i_bt_cross',64]] as const)bind(navigation,name,2,buttonView,offset);
   for(const [name,offset] of [['i_navi_tx_000',0],['i_navi_tx_003',48],['i_navi_tx_011',112]] as const)bind(navigation,name,1,nav,offset);
   for(const [i,slot] of [4,3,6,0,0,5].entries()){
    const name=chapterClips[i];panel.texture(name,panel.textureSlot(slot));panel.visibleName(name,true);
   }
   panel.uv('p_system_title_tx',0,128);panel.uv('p_chapter_tx',0,24*b.chapter());
   scroll.v.setFloat32(64,1000,true);
   s.ready=true;
  }catch(cause){if(this.state===s)s.failure={cause};}
 }
 advance(delta:number,input:LogInput){
  const s=this.state;if(!s)return false;
  const b=this.bindings,fadeBusy=!!(b.fade.worldFlags&0x400000);
  if(s.failure){this.clear();throw Error('Native dialogue log failed',{cause:s.failure.cause});}
  const [panel,scroll,background,nav]=s.records;
  if(s.phase==='fade-out'){
   if(!fadeBusy){s.phase='loading';s.restore=b.hideDialogue();void this.load(s);}
  }else if(s.phase==='loading'){
   if(s.ready){
    for(const record of [panel,background,scroll]){record.seekLabel('fl_in');record.visible(true);}
    nav.seekLabel('fl_in_2');nav.visible(true);
    b.setVisible(true);s.phase='opening';startFadeFromColor(b.fade,30,0,b.palette);
   }
  }else if(s.phase==='opening'){
   if(s.alpha<4096)s.alpha=Math.min(4096,s.alpha+4*delta);
   else if(!panel.bytes[4]||panel.bytes[6]){nav.seekLabel('fl_wait_2');s.phase='browse';}
  }else if(s.phase==='browse'){
   const move=input.up?-1:input.down?1:Math.sign(input.direction??0)*4;
   if(move)this.move(s,move);
   else if(input.confirm)this.playVoice(s);
   else if(input.cancel){
    b.cue(4);
    if(b.skipCloseFade())this.closePanel(s);
    else{startFadeToColor(b.fade,30,0,b.palette,true);s.phase='fade-close';}
   }
  }else if(s.phase==='boundary'){
   if(!input.held&&!input.up&&!input.down&&!input.direction&&!input.confirm&&!input.cancel)s.phase='browse';
  }else if(s.phase==='fade-close'){
   if(!fadeBusy){background.visible(false);this.closePanel(s);}
  }else if(s.phase==='closing'){
   if(s.alpha>0)s.alpha=Math.max(0,s.alpha-8*delta);
   else if(!panel.bytes[4]||panel.bytes[6]){
    panel.visible(false);scroll.visible(false);
    s.phase='release';s.delay=5;
   }
  }else if(--s.delay<=0){this.clear();startFadeFromColor(b.fade,30,0,b.palette);}
  if(s.ready&&this.state===s&&s.phase!=='release')this.bindRows(s);
  return true;
 }
 // C2660 moves the selected row within its window before scrolling from an edge.
 private move(s:Session<T>,amount:number){
  const count=this.history.count,row=s.selected-s.top;
  if(amount<0&&row>0){
   s.selected=s.top+Math.max(0,row+amount);this.bindings.cue(5);return;
  }
  if(amount>0&&row<3){
   if(this.history.hasPhysicalEntry(row+amount)){
    s.selected=s.top+Math.min(3,row+amount);this.bindings.cue(5);
   }else{s.phase='boundary';this.bindings.cue(0);}
   return;
  }
  const target=s.top+amount,top=Math.max(0,Math.min(Math.max(0,count-4),target));
  s.top=top;s.selected=top+row;
  if(target!==top){s.phase='boundary';this.bindings.cue(0);}
  else this.bindings.cue(5);
 }
 private closePanel(s:Session<T>){
  const [panel,scroll,,nav]=s.records;
  this.bindings.stopVoices();s.voice?.cancel.abort();s.voice=undefined;
  panel.seekLabel('fl_out');scroll.seekLabel('fl_out');nav.seekLabel('fl_out_2');s.phase='closing';
 }
 private playVoice(s:Session<T>){
  const voice=s.selected>=0?this.history.read(s.selected).voice:null;
  if(!voice){this.bindings.cue(0);return;}
  const key=[voice.speaker,voice.bank,voice.line].join('/');
  if(s.voice?.key===key)return;
  s.voice?.cancel.abort();
  const entry={key,cancel:new AbortController()};s.voice=entry;
  void this.bindings.voice(voice,entry.cancel.signal).catch(cause=>{
   if(this.state===s&&s.voice===entry&&!entry.cancel.signal.aborted)s.failure={cause};
  }).finally(()=>{if(s.voice===entry)s.voice=undefined;});
 }
 private bindRows(s:Session<T>){
  const [panel,scroll]=s.records,uv=s.layout!,count=this.history.count;
  const setUv=(name:string,offset:number)=>panel.uv(name,uv.getUint16(offset,true),uv.getUint16(offset+2,true));
  for(let i=0;i<4;i++){
   const index=s.top+i,selected=index===s.selected;
   const entry=index<count?this.history.read(index):undefined;
   const speaker=entry?.speaker??-1,hidePortrait=speaker<0||speaker>=11&&speaker<75&&((0xec003ffffffffe01n>>BigInt(speaker-11))&1n)!==0n;
   const on=rowName('p_chara_icon_',i),off=rowName('p_chara_icon_off_',i),name=rowName('p_name_tx_',i);
   panel.visibleName(on,!hidePortrait&&selected);panel.visibleName(off,!hidePortrait&&!selected);
   if(!hidePortrait)setUv(selected?on:off,speaker===71?288:16*speaker);
   panel.visibleName(name,!!entry);
   if(entry){const label=nativeSpeakerRect(s.names!,speaker);panel.texture(name,panel.textureSlot(2));panel.uv(name,label.x,label.y);}
   const voice=rowName('p_rappa_',i),nameplate=rowName('p_name_pl_',i),marker=rowName('p_ef_',i),grade=rowName('i_grade_',i);
   panel.visibleName(voice,!!entry?.voice&&speaker!==72);if(entry?.voice)setUv(voice,selected?400:416);
   panel.visibleName(nameplate,!!entry&&speaker!==72);if(entry&&speaker!==72)setUv(nameplate,selected?480:496);
   panel.visibleName(marker,!!entry&&selected);panel.visibleName(grade,!!entry&&!selected);
   if(entry)setUv(selected?marker:grade,selected?320:336);
  }
  if(count>4&&s.phase!=='opening'){
   scroll.v.setFloat32(60,931,true);scroll.v.setFloat32(64,80+382*s.top/(count-4),true);
  }
 }
 text(){
  const s=this.state,out:{sourceText:string;x:number;y:number;bucket:number;baseRule:number;width:number;height:number;alignment:number;opacity:number}[]=[];
  if(!s?.ready||s.phase==='release')return out;
  const panel=s.records[0],opacity=Math.trunc(s.alpha/32)/128;
  for(let i=0;i<4&&s.top+i<this.history.count;i++){
   const {speaker,sourceText}=this.history.read(s.top+i),split=sourceText.indexOf('\n');
   const lines=split<0||split===sourceText.length-1?[sourceText]:[sourceText.slice(0,split),sourceText.slice(split+1)];
   const first=141+4*i+(speaker<0||speaker===72?2:0);
   for(const [line,sourceText] of lines.entries()){
    const anchor=this.flash.textAnchor(first+line),point=panel.clipPosition(anchor.name);
    if(point)out.push({sourceText,x:Math.trunc(point[0]),y:Math.trunc(point[1]),bucket:4105,baseRule:anchor.rule,
     width:anchor.width,height:anchor.height,alignment:anchor.alignment,opacity});
   }
  }
  return out;
 }
 clear(){
  const s=this.state;if(!s)return;
  this.state=undefined;s.voice?.cancel.abort();this.bindings.setVisible(false);
  try{for(const record of s.records)if(this.ui.records[record.id]===record)this.ui.release(record.id);}
  finally{try{s.restore?.();}finally{s.release();}}
 }
}
