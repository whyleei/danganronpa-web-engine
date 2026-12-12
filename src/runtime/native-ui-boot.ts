import {NativeUiResources,type NativeUiGeometry,type NativeUiResource} from './native-ui-resource.ts';
import {NativeHealthHud} from './native-health-hud.ts';
import {NativeFlashTable,bindNativeMainHudTextures,NATIVE_KOTODAMA_UI_ORDER as ORDER,NATIVE_MAIN_HUD_FILES} from './native-flash-table.ts';
import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BASE} from './native-player-state.ts';
import type {NativeGameState,NativeKotodamaReset} from './native-game-state.ts';
import {readLinChoice,readLinConfirmation,type LinInstruction} from '../formats/lin.ts';
import type {LinMachine} from './lin-machine.ts';
import type {NativeRandom} from './native-random.ts';
import {writeNativeScriptFlag} from './native-script-globals.ts';
import {nativeSpeakerRect,type NativeFontRules} from './dialogue-window.ts';
import {JENO_FILES,JENO_NAMES,LEVEL_BINDINGS,MONO_FILES,MONO_BINDINGS,MONO_ORDERS,MONO_UV,KOTODAMA_COLORS,nativeControlledPortrait} from './native-ui-boot-tables.ts';
const view=(b:Uint8Array)=>new DataView(b.buffer,b.byteOffset,b.length);
type ChoiceBindings={
 lock:()=>(cancelled:boolean)=>void;hud:(visible:boolean)=>void;interruptCamera:()=>void;
 captureReady:()=>void;sound:(id:number)=>void;
};
type ChoicePhase='lock'|'hide-hud'|'delay'|'capture'|'opening'|'waiting'|'accepted'|'closing'|'finish'|'show-hud'|'unlock';
type ChoiceText={prompt:string;options:readonly string[];flag:number|null};
const uv=(b:Uint8Array,n:number):readonly[number,number]=>{if(n<0||16*n+4>b.length)throw Error('Native HUD BCT outside source');const v=view(b);return [v.getUint16(n*16,true),v.getUint16(n*16+2,true)];};
const HELP_TEXTURES={
 1:[
  ['i_base_001',0,0,0],['i_base_002',0,0,0],['i_base_003',0,0,0],
  ['i_tx_003',1,0,32],['i_tx_002',1,0,64],['i_tx_000',1,0,96],
  ['i_bt_r',2,64,150],['i_bt_stk_r',2,200,50]
 ],
 3:[
  ['i_base_000',0,0,0],['i_base_001',0,0,0],['i_base_002',0,0,0],['i_base_003',0,0,0],['i_base_004',0,0,0],
  ['i_tx_003',1,0,32],['i_tx_002',1,128,0],['i_tx_001',1,0,96],['i_tx_000',1,0,0],
  ['i_bt_circle',2,0,0],['i_bt_l',2,0,150],['i_bt_r',2,64,150],['i_bt_udlr',2,0,100],
  ['i_help_tx_004',1,0,64],['i_tx_005',1,0,128],['i_tx_006',1,0,96]
 ]
} as const;
/** Known .data initializer, not a successful HUD boot or a synthesized query. */
export function initializeNativeUiStaticState(g:NativePlayerStartupGlobals){g.external.setUint8(0x2fcf68-NATIVE_PLAYER_STARTUP_BASE,1);}
/** 116F90's actual selector over82A8FF; zero is not keyboard's return value. */
export function nativeUiDeviceMode(type:number){return [1,2,6,9].includes(type)?1:[3,5,7,8].includes(type)?0:2;}
/** 079A90's roots borrow one UI resource owner. All handles and player/HUD
 * globals are shared with the existing player-state owner, not copied per LIN. */
export class NativeGameUi<T>{
 readonly ui:NativeUiResources<T>;readonly health:NativeHealthHud<T>;readonly game:NativeGameState;readonly globals:NativePlayerStartupGlobals;readonly flash:NativeFlashTable;
 readonly trace:string[]=[];readonly jeno=new Uint8Array(56);readonly level=new Uint8Array(16);readonly monokuma=new Uint8Array(88);readonly handles=new Int32Array(7).fill(-1);
 jenoUv:Uint8Array|null=null;monokumaUv:Uint8Array|null=null;buttonUv:Uint8Array|null=null;ready=false;
 private monokumaRevision=0;
 private monokumaBasePortrait=-1;
 kotodamaData:NativeKotodamaReset|null=null;
 private closed=false;private owned:number[]=[];private pending?:Promise<void>;private device:()=>number;
 constructor(ui:NativeUiResources<T>,game:NativeGameState,globals:NativePlayerStartupGlobals,flash:NativeFlashTable,device:()=>number){this.ui=ui;this.game=game;this.globals=globals;this.flash=flash;this.device=device;this.health=new NativeHealthHud(ui,game);}
 private live(){if(this.closed)throw Error('Native UI boot cancelled');}
 private async load(file:string,kind:number){this.live();const id=await this.ui.load(file,kind);if(this.closed){this.ui.release(id);throw Error('Native UI boot cancelled');}this.owned.push(id);return id;}
 private r(id:number){return this.ui.get(id);}
 private scriptDialogueIcon?:NativeUiResource<T>;
 /** The novel mode owns its UI lease. The dialogue pump borrows that exact
  * record, including its generation, for the two wait-indicator labels. */
 bindScriptDialogueIcon(id:number){
  const icon=this.r(id);
  if(this.scriptDialogueIcon)throw Error('Native 094560 script dialogue icon already bound');
  this.scriptDialogueIcon=icon;
  return ()=>{
   if(this.scriptDialogueIcon!==icon)return;
   this.hideScriptDialogueIcon();
   this.scriptDialogueIcon=undefined;
  };
 }
 private liveScriptDialogueIcon(){
  const icon=this.scriptDialogueIcon;
  return icon&&this.ui.records[icon.id]===icon&&icon.phase==='ready'?icon:undefined;
 }
 showScriptDialogueIcon(pageTurn:boolean,alignRight:boolean,alignBottom:boolean){
  this.globals.byte(0x760756,0);
  const icon=this.liveScriptDialogueIcon();
  if(!icon)return;
  icon.seekLabel(pageTurn?'fl_page':'fl_text');
  icon.v.setFloat32(60,alignRight?896:this.globals.readDword(0x766bf8,true),true);
  icon.v.setFloat32(64,alignBottom?480:this.globals.readDword(0x766bfc,true),true);
  icon.visible(true);
 }
 hideScriptDialogueIcon(){this.liveScriptDialogueIcon()?.visible(false);}
 private choiceHandle=-1;
 private choiceLoad?:{job:Promise<void>;error?:{cause:unknown}};
 private choiceBindings?:ChoiceBindings;
 private choice?:{
  choice:ChoiceText;machine?:LinMachine;
  onResult?:(selected:0|1)=>void;
  phase:ChoicePhase;wait:number;captureTicks:number;capture?:{opacity:number};selected:0|1;
  unlock?:(cancelled:boolean)=>void;hudHidden:boolean;activeBit:boolean;started:boolean;alpha:number;chapterSave:boolean;bucket:number;skipEvent:boolean;
  shop:boolean;inlineShop:boolean;closingStarted:boolean;
 };
 private help?:{id:number;handle:number;phase:'loading'|'ready'|'opening'|'waiting'|'closing'|'release';releaseTicks:number;error?:unknown};
 private nextHelp:number|null=null;
 get helpStatus(){const help=this.help;return help?{id:help.id,phase:help.phase,handle:help.handle}:null;}
 /** 09F570/42, slot four of the help overlay table. The normal world
  * keeps ticking while the ADF80 resource is in flight. */
 executeHelp(command:LinInstruction){
  const p=command.operands;
  if(command.opcode!==0x7030||p[0]!==0||p[1]!==0x42)return undefined;
  const id=p[2]*256+p[3],open=p[4]*256+p[5]!==0;
  if(open&&id!==0&&id!==1&&id!==3)throw Error('Native A9400 help binding unavailable: '+id);
  const current=this.help;
  if(open){
   if(current?.phase==='loading'||current?.phase==='ready')throw Error('Native ADF80 help replacement is still preparing');
   this.globals.dword(0x76a100,1033+id);
   this.globals.byte(0x76a41c,1);
   if(!current)this.loadHelp(id);
   else this.nextHelp=id;
  }
  if(current&&current.handle>0&&current.phase!=='closing'&&current.phase!=='release'){
   this.r(current.handle).seekLabel('fl_out');
   current.phase='closing';
  }
  return {yield:true};
 }
 private loadHelp(id:number){
  const help:NonNullable<NativeGameUi<T>['help']>={id,handle:-1,phase:'loading',releaseTicks:0};
  this.help=help;
  void this.ui.load(`help_${String(id).padStart(3,'0')}.pak`,28).then(handle=>{
   if(this.help!==help||this.closed){this.ui.release(handle);return;}
   help.handle=handle;help.phase='ready';
  },error=>{if(this.help===help)help.error=error;});
 }
 advanceHelp(){
  const help=this.help;
  if(!help)return;
  if(help.error)throw Error('Native ADF80 help resource preparation failed',{cause:help.error});
  if(help.phase==='loading')return;
  const record=this.r(help.handle),g=this.globals,done=!record.bytes[4]||!!record.bytes[6];
  if(help.phase==='ready'){
   // A9400's resource-local bindings apply before A86D0 substitutes the input atlas.
   if(help.id===0)record.uv('i_bt_circle',200,0);
   else if(help.id===1||help.id===3){
    for(const [label,index,x,y] of HELP_TEXTURES[help.id]){
     record.texture(label,record.textureSlot(index));
     record.uv(label,x,y);
    }
    if(help.id===1){
     if(!this.buttonUv)throw Error('Native A9400 button UV owner unavailable');
     record.texture('i_bt_circle',record.textureSlot(2));
     record.uv('i_bt_circle',...uv(this.buttonUv,4));
     record.texture('i_tx_001',record.textureSlot(1));
     record.uv('i_tx_001',0,0);
     record.uv('i_bt_r',...uv(this.buttonUv,15));
    }
   }
   const device=this.device();
   if(device===1||device===2){
    const slot=record.textureSlot(device===1?3:4);
    for(const label of ['i_bt_l','i_bt_r','i_bt_udlr','i_bt_stk_r','i_bt_circle',
     'i_bt_circle_004','i_bt_circle_003','i_bt_circle_002','i_bt_circle_001','i_bt_circle_000'])record.texture(label,slot);
    if(device===2&&help.id!==1){record.uv('i_bt_r',192,182);record.uv('i_bt_l',192,214);}
    if(device===2&&help.id===3)record.uv('i_bt_udlr',150,100);
   }
   record.v.setUint32(288,4105,true);
   record.visible(true);record.seekLabel('fl_in');
   g.dword(0x76a0fc,help.handle);g.byte(0x76a105,1);
   help.phase='opening';
  }else if(help.phase==='opening'&&done){
   record.seekLabel('fl_wait');
   g.byte(0x76a41c,0);
   help.phase='waiting';
  }else if(help.phase==='closing'&&done){
   record.visible(false);
   g.byte(0x76a105,0);
   help.releaseTicks=5;
   help.phase='release';
  }else if(help.phase==='release'&&!--help.releaseTicks){
   const next=this.nextHelp;
   this.releaseHelp();
   if(next!==null){g.dword(0x76a100,1033+next);g.byte(0x76a41c,1);this.loadHelp(next);}
  }
 }
 releaseHelp(){
  if(this.help&&this.help.handle>0)this.ui.release(this.help.handle);
  this.help=undefined;this.nextHelp=null;
  for(const address of [0x76a0fc,0x76a100])this.globals.dword(address,0);
  for(const address of [0x76a105,0x76a41c])this.globals.byte(address,0);
 }
 lastChoice:{selected:0|1;flag:number|null;value:number|null}|null=null;
 get choiceStatus(){const c=this.choice;return c?{phase:c.phase,selected:c.selected,flag:c.choice.flag}:null;}
 get choiceCapture(){return this.choice?.chapterSave||this.choice?.inlineShop?undefined:this.choice?.capture;}
 get choiceCaptureBucket(){return this.choice?this.choice.bucket-1:undefined;}
 bindChoice(bindings:ChoiceBindings){
  if(this.choiceBindings)throw Error('Native F2DC0 choice owner already bound');
  this.choiceBindings=bindings;
 }
 prepareChoice(){
  if(this.choiceHandle>=0)return Promise.resolve();
  if(this.choiceLoad)return this.choiceLoad.job;
  const job=this.ui.load('sys_pl.pak',28).then(id=>{
   try{
    if(this.choiceLoad?.job!==job)throw Error('Native F2990 choice preparation cancelled');
    this.live();
    const r=this.r(id);
    for(const [name,index] of [['i_beta',0],['p_sys_pl',3],['p_syso_cursor_yes',1],['p_sys_cursor_no',1],['p_sys_cursor_ok',1]] as const)
     r.texture(name,r.textureSlot(index));
    r.v.setInt32(288,4105,true);r.visible(false);
    this.choiceHandle=id;
   }catch(error){if(this.ui.records[id])this.ui.release(id);throw error;}
  }).catch(cause=>{
   if(this.choiceLoad?.job===job)this.choiceLoad.error={cause};
   throw cause;
  });
  this.choiceLoad={job};
  return job;
 }
 resetChoice(){
  const c=this.choice;
  if(!c)return;
  if(c.started&&!c.onResult)this.setChoiceFlag(c.activeBit);
  if(c.hudHidden)this.choiceBindings!.hud(true);
  c.unlock?.(true);
  this.choice=undefined;
  const r=this.ui.records[this.choiceHandle];
  if(r){r.visible(false);r.seekLabel('fl_stop');}
 }
 releaseChoice(){
  this.resetChoice();
  this.choiceLoad=undefined;
  if(this.choiceHandle>=0){
   if(this.ui.records[this.choiceHandle])this.ui.release(this.choiceHandle);
   this.choiceHandle=-1;
  }
 }
 /** F24A0 resets the display on event exit. The existing lease owns release. */
 resetChoiceForEventExit(){
  if(this.choice?.phase==='accepted')this.resetChoice();
  if(this.choiceHandle<0||!this.globals.readByte(0x2fcf68))return;
  if(this.choice)throw Error('Native F24A0 event ended while a choice task was active');
  const r=this.r(this.choiceHandle);
  r.visible(false);
  r.seekLabel('fl_stop');
 }
 /** F2470/F2410 closes the accepted prompt during the movie stop fade. */
 startAcceptedEventChoiceOutro(){
  if(this.choice?.phase!=='accepted'||!this.choice.skipEvent)throw Error('Native F2470 movie skip choice unavailable');
  if(this.globals.readByte(0x2fcf68))this.r(this.choiceHandle).seekLabel('fl_out');
 }
 advanceAcceptedEventChoiceOutro(delta:number){
  const c=this.choice;
  if(c?.phase==='accepted'&&this.globals.readByte(0x2fcf68))c.alpha=Math.max(0,c.alpha-8*delta);
 }
 executeChoice(command:LinInstruction,machine:LinMachine){
  const selector=command.operands[1];
  if(command.opcode!==0x7030||command.operands[0]||(selector!==0x2d&&selector!==0x40))return undefined;
  if(!this.choiceBindings||this.choice)throw Error('Native F2DC0 choice owner is unavailable');
  if(this.choiceLoad?.error)throw Error('Native F2990 choice preparation failed',this.choiceLoad.error);
  if(this.choiceHandle<0){
   void this.prepareChoice().catch(()=>{});
   return {yield:true,nextOffset:command.offset};
  }
  if(selector===0x40&&(this.globals.readDword(0x7ebba0)&0x10000000))this.choiceBindings.interruptCamera();
  const choice=selector===0x2d?readLinChoice(machine.file,command):readLinConfirmation(machine.file,command);
  if(choice.flag!==null&&choice.flag>=machine.flags.length*32)throw Error('Native choice flag outside canonical storage');
  this.openChoice(choice,selector===0x2d?1:0,machine);
  return {yield:true,nextOffset:choice.resumeOffset};
 }
 /** AF040 shares F2DC0. Its parent task owns the lock and script flag. */
 openSystemChoice(prompt:string,options:readonly [string,string],onResult:(selected:0|1)=>void){
  this.openChoice({prompt,options,flag:null},0,undefined,onResult,false,4106);
 }
 /** 04CBA0 supplies F2DC0's capture work bucket and initially selects No. */
 openRescueSkipChoice(prompt:string,options:readonly [string,string],onResult:(selected:0|1)=>void){
  this.openChoice({prompt,options,flag:null},1,undefined,onResult,false,4107);
 }
 /** 0866F0's F2B90(1) hands an accepted choice directly to the mode fade. */
 openEventSkipChoice(prompt:string,options:readonly [string,string],onResult:(selected:0|1)=>void){
  this.openChoice({prompt,options,flag:null},1,undefined,onResult,false,4107,true);
 }
 /** 0870E0 invokes F2DC0 with capture disabled and work bucket 4096. */
 openChapterSaveChoice(prompt:string,options:readonly [string,string],onResult:(selected:0|1)=>void){
  this.openChoice({prompt,options,flag:null},0,undefined,onResult,true);
 }
 /** EFB67 requests a captured background; EDCB0 and EE250 draw over the shop. */
 openShopChoice(prompt:string,options:readonly [string,string]|readonly [],onResult:(selected:0|1)=>void,capture=true){
  this.openChoice({prompt,options,flag:null},options.length?1:0,undefined,onResult,false,4106,false,true,!capture);
 }
 shopChoiceWork(){
  const work:NativeUiGeometry<T>[]=[];
  if(this.choice?.shop&&this.choice.capture?.opacity){
   this.ui.advanceOwnedResource(this.choiceHandle);
   this.r(this.choiceHandle).appendQuadWork(work,this.ui.textures);
  }
  return work;
 }
 private openChoice(choice:ChoiceText,selected:0|1,machine?:LinMachine,onResult?:(selected:0|1)=>void,chapterSave=false,bucket=chapterSave?4096:4105,skipEvent=false,shop=false,inlineShop=false){
  if(this.choiceHandle<0||!this.choiceBindings||this.choice)throw Error('Native F2DC0 choice owner is unavailable');
  const r=this.r(this.choiceHandle);
  // F2130 style 1 uses the shop panel and its matching cursor art.
  r.texture('p_sys_pl',r.textureSlot(shop?4:3));
  for(const name of ['p_syso_cursor_yes','p_sys_cursor_no','p_sys_cursor_ok'])r.texture(name,r.textureSlot(shop?2:1));
  r.v.setInt32(288,bucket,true);
  r.visible(false);r.seekLabel('fl_stop');
  const direct=chapterSave||inlineShop;
  this.choice={choice,machine,onResult,wait:1920,captureTicks:4,selected,phase:direct?'opening':onResult?'capture':'lock',
   capture:direct?{opacity:0}:undefined,chapterSave,bucket,skipEvent,shop,inlineShop,closingStarted:false,hudHidden:false,
   activeBit:!!(this.globals.readDword(0x76075c)&0x8000000),started:false,alpha:4096};
  this.lastChoice=null;
 }
 private setChoiceFlag(active:boolean){
  const g=this.globals;
  g.dword(0x76075c,(g.readDword(0x76075c)&~0x8000000)|(active?0x8000000:0));
 }
 /** AC120/AF230/AF170 and F30C0/F31A0/F2F10/F3220 share the same modal lifetime. */
 updateChoice(delta:number,input:{advance?:boolean;choiceDirection?:number}){
  const c=this.choice;
  if(!c)return false;
  const r=this.r(this.choiceHandle),b=this.choiceBindings!,enabled=!!this.globals.readByte(0x2fcf68),options=c.choice.options.length;
  const stopped=()=>!r.bytes[4]||!!r.bytes[6];
  switch(c.phase){
   case 'lock':c.unlock=b.lock();c.phase='hide-hud';break;
   case 'hide-hud':b.hud(false);c.hudHidden=true;c.phase='delay';break;
   case 'delay':
    if(c.wait>0)c.wait-=delta;else c.phase='capture';
    break;
   case 'capture':
    if(!c.started){if(!c.onResult)this.setChoiceFlag(true);c.started=true;}
    if(c.captureTicks>0)c.captureTicks--;
    else{c.capture={opacity:0};b.captureReady();c.phase='opening';}
    break;
   case 'opening':
    if(!c.capture!.opacity){
     c.capture!.opacity=1;
     if(enabled){r.visible(true);r.seekLabel('fl_in');}
    }
    if(stopped()){
     if(c.choice.flag!==null)writeNativeScriptFlag(c.machine!.flags,c.choice.flag,0,c.machine!.nativeGlobals);
     c.phase='waiting';
    }
    break;
   case 'waiting':
    if(input.advance){
     if(c.choice.flag!==null)writeNativeScriptFlag(c.machine!.flags,c.choice.flag,Number(c.selected===0),c.machine!.nativeGlobals);
     const result={selected:c.selected,flag:c.choice.flag,value:c.choice.flag===null?null:Number(c.selected===0)};
     b.sound(2);
     this.lastChoice=result;
     if(c.skipEvent&&c.selected===0){
      c.phase='accepted';c.onResult!(0);break;
     }
     c.phase='closing';
    }else if(options===2&&input.choiceDirection){
     const selected=input.choiceDirection<0?0:1;
     if(selected!==c.selected)b.sound(5);
     c.selected=selected;
    }
    break;
   case 'accepted':break;
   case 'closing':
    if(!c.closingStarted){c.closingStarted=true;if(enabled)r.seekLabel('fl_out');}
    c.alpha=Math.max(0,c.alpha-8*delta);
    if(!enabled||stopped()){r.visible(false);r.seekLabel('fl_stop');c.phase='finish';}
    break;
   case 'finish':
    if(c.onResult){this.choice=undefined;c.onResult(c.selected);return true;}
    this.setChoiceFlag(false);c.started=false;c.capture=undefined;c.phase='show-hud';break;
   case 'show-hud':b.hud(true);c.hudHidden=false;c.phase='unlock';break;
   case 'unlock':c.unlock?.(false);this.choice=undefined;return true;
  }
  r.visibleName('p_syso_cursor_yes',options===2&&c.selected===0);
  r.visibleName('p_sys_cursor_no',options===2&&c.selected===1);
  r.visibleName('p_sys_cursor_ok',options===1);
  return true;
 }
 choiceText(rules:NativeFontRules){
  const c=this.choice;
  if(!c?.capture?.opacity||!c.alpha||!this.globals.readByte(0x2fcf68))return [];
  const r=this.r(this.choiceHandle);
  const prompt=c.choice.prompt.split('\n');
  // F2500 picks simple or question anchors from the supplied text buffer
  // count. Both shop paths pass one buffer, even if its string contains LF.
  const index=c.shop?(c.choice.options.length?136:134):prompt.length===2?137:136;
  const buttonIndices=c.choice.options.length===1?[140]:c.choice.options.length===2?[138,139]:[];
  const bucket=c.bucket+1;
  const opacity=Math.trunc(c.alpha/32)/128;
  const body=this.flash.textAnchor(index),position=r.clipPosition(body.name),work=[];
  if(position){
   const rule=rules.rule(body.rule),spacing=rule.lineGap+Math.trunc(40*Math.trunc(1000*rule.size/30)/1000);
   for(const [i,sourceText] of prompt.entries())work.push({sourceText,x:0,y:Math.trunc(position[1])+i*spacing,
    width:960,height:body.height,bucket,baseRule:body.rule,opacity});
  }
  for(const [i,textIndex] of buttonIndices.entries()){
   const {name,rule,alignment,width,height}=this.flash.textAnchor(textIndex),pos=r.clipPosition(name);
   if(pos)work.push({sourceText:c.choice.options[i]!,x:Math.trunc(pos[0]),y:Math.trunc(pos[1]),width,height,
    alignment,bucket,baseRule:rule,opacity});
  }
  return work;
 }
 /** 0863E0 restores the ordinary HUD and message roots after an EV return. */
 resetForPlayEntry(){
  this.requireReady();
  const g=this.globals;
  for(const at of [0x786878,0x786608,0x78687a,0x78687b,0x786880,0x786881,0x78661e])g.byte(at,0);
  for(const at of [0x786884,0x786888,0x786874])g.dword(at,0);
  this.showGameplayOverlay();
  if(g.readByte(0x2fcf68)&&this.handles[1]>0){
   const emergency=this.r(this.handles[1]),action=this.r(this.handles[6]);
   for(const r of [emergency,action]){r.visible(false);r.seekLabel('fl_stop');}
   action.v.setFloat32(60,0,true);action.v.setFloat32(64,-156,true);
   g.byte(0x78660b,0);
  }
  this.r(this.ui.protectedHandles[this.game.gameFlags.flags&2?2:0]).seekLabel('fl_stop');
  if(this.ui.protectedHandles[1]>0)this.r(this.ui.protectedHandles[1]).seekLabel('fl_stop');
 }
 /** E3270/E32F0/E3340 use the two atlas placements in the protected name slot. */
 changeDialogueSpeaker(names:Uint8Array,next:number,previous:number){
  const r=this.r(this.ui.protectedHandles[1]);
  if(next<0){r.seekLabel('fl_out');return;}
  const current=nativeSpeakerRect(names,next),old=previous<0?null:nativeSpeakerRect(names,previous);
  r.uv('p_msg_name_000',current.x,current.y);
  if(old)r.uv('p_msg_name_001',old.x,old.y);
  r.seekLabel(old?'fl_change':'fl_in');
  r.visible(true);
 }
 /** The level HUD may be gone while the protected dialogue bank remains. */
 eventDialoguePlayback(){
  const g=this.globals,flags=()=>this.game.gameFlags.flags;
  const scriptOnly=()=>!!(g.readDword(0x76075c)&0x10000);
  const suppressNormalWindow=()=>!!(g.readDword(0x7ebba4)&0x40000000);
  return {
   suppressNormalWindow,
   windowReady:()=>this.ui.dialogueWindowReady(flags(),g.readByte(0x2fcf68)!==0),
   onWindow:(open:boolean)=>{
    this.live();
    if(scriptOnly()||open&&suppressNormalWindow())return;
    this.ui.transitionDialogueWindow(flags(),open);
   },
   advanceUiPlayback:()=>{
    this.live();
    const enabled=!(g.readDword(0x7ebba4)&0x8000)&&!(g.readDword(0x7ebba0)&0x40000);
    g.byte(0x2fcf68,Number(enabled));
    if(enabled){
     this.ui.advanceDialogueWindow(flags());
     if(this.ui.protectedHandles[1]>0)this.ui.advanceOwnedResource(this.ui.protectedHandles[1]);
     for(const index of [3,4])this.ui.advanceOwnedResource(this.ui.protectedHandles[index]);
     if(this.choice?.capture?.opacity)this.ui.advanceOwnedResource(this.choiceHandle);
    }
   },
   stageUiGeometry:(consume:(work:readonly NativeUiGeometry<T>[])=>void)=>{
    this.live();
    if(g.readByte(0x2fcf68))this.ui.submitDialogueWindow(flags(),work=>{
     const staged=[...work];
     if(this.ui.protectedHandles[1]>0)this.r(this.ui.protectedHandles[1]).appendQuadWork(staged,this.ui.textures);
     for(const index of [3,4])this.r(this.ui.protectedHandles[index]).appendQuadWork(staged,this.ui.textures);
     if(this.choice?.capture?.opacity)this.r(this.choiceHandle).appendQuadWork(staged,this.ui.textures);
     consume(staged);
    });
    else consume([]);
   }
  };
 }
 /** D1B70 at the beginning of07F540 uses the existing level root/resource.
  * This seek is not the subsequent UI texture-work sweep or root destruction. */
 resetLevelForModeExit(){this.live();if(!this.ready)throw Error('Native D1B70 level root not initialized');this.r(view(this.level).getInt32(8,true)).seekLabel('fl_stop');this.trace.push('D1B70-080490-fl_stop');}
 /** 07F540 ->CE0E0/D0800/D1CC0/F5EE0. Uses existing root views and bank.
  * File IO handles at+4 are zero in the restored synchronous load path;
  * live unmodelled IO or sound IDs remain required dependencies. */
 releaseForModeExit(){this.stopControlledEnemy(false);this.resetLevelForModeExit();this.releaseHelp();this.releaseChoice();this.ui.synchronizeTextureDestruction();this.ui.sweepForModeExit();const release=(bytes:Uint8Array,io:number,handle:number)=>{const v=view(bytes);if(v.getInt32(io,true)>0)throw Error('Native10D800 UI root IO owner unavailable');if(v.getInt32(handle,true)>0)this.ui.releaseWithProtection(v.getInt32(handle,true));};for(let i=0;i<3;i++)release(this.jeno,4+4*i,16+4*i);this.jeno.fill(0);this.jenoUv=null;this.trace.push('CE0E0-root-release');this.health.releaseForModeExit();this.trace.push('D0800-root-release');release(this.level,4,8);this.level.fill(0);this.trace.push('D1CC0-root-release');for(let i=0;i<4;i++)release(this.monokuma,4+4*i,20+4*i);const auxiliary=view(this.monokuma).getInt32(80,true);if(auxiliary>=0)this.ui.releaseNativeTexture(auxiliary);this.monokuma.fill(0);this.monokumaUv=null;this.trace.push('F5EE0-root-release');this.ready=false;this.pending=undefined;this.owned=[];this.handles.fill(-1);this.buttonUv=null;}
 prepare(){if(this.closed)return Promise.reject(Error('Native UI boot disposed'));if(this.ready)return Promise.resolve();return this.pending??=this.boot();}
 private async boot(){try{
  await this.health.prepareHealthPrefix();this.live();this.trace.push('079AC2-CFA80-CFED0');
  this.jeno.fill(0);this.trace.push('CDBE0');const jv=view(this.jeno),jh:number[]=[];for(const [i,[file,kind]]of JENO_FILES.entries()){const id=await this.load(file,kind);jh.push(id);jv.setInt32(16+4*i,id,true);}const jenoUv=await this.ui.read('act_jeno_01fever.bct',18);this.live();this.jenoUv=jenoUv;jv.setUint32(0,4103,true);const jt=this.r(jh[0]).textureSlot(0);
  for(let i=0;i<54;i++){const r=this.r(jh[i<36?0:i<46?1:2]);r.texture(JENO_NAMES[i],jt);r.uv(JENO_NAMES[i],...uv(this.jenoUv,i<36?(i%12<6?18:19):i-36));}for(let i=0;i<5;i++)this.r(jh[1]).uv(JENO_NAMES[i+36],...uv(this.jenoUv,i));[228,228,192].forEach((n,i)=>this.r(jh[i]).order(n));this.trace.push('CDC30');
  this.level.fill(0);this.trace.push('D1B90');const lv=await this.load('act_lvup.pak',28);view(this.level).setInt32(8,lv,true);for(const [name,x,y]of LEVEL_BINDINGS){this.r(lv).texture(name,this.r(lv).textureSlot(0));this.r(lv).uv(name,x,y);}this.trace.push('D1BD0');
  this.monokuma.fill(0);const mv=view(this.monokuma);mv.setInt32(80,-1,true);this.trace.push('F5B00');const mh:number[]=[];for(const [i,[file,kind]]of MONO_FILES.entries()){const id=await this.load(file,kind);mh.push(id);mv.setInt32(20+4*i,id,true);}const monokumaUv=await this.ui.read('act_mnkm_uv.bct',18);this.live();this.monokumaUv=monokumaUv;for(const [name,dest,source,x,y]of MONO_BINDINGS){this.r(mh[dest]).texture(name,this.r(mh[source]).textureSlot(0));this.r(mh[dest]).uv(name,x,y);}MONO_ORDERS.forEach((n,i)=>this.r(mh[i]).order(n));const count=this.r(mh[0]).textureBindings.length/10;mv.setInt32(36,count,true);for(let i=0;i<Math.min(8,count);i++)mv.setInt32(40+i*4,this.r(mh[0]).textureSlot(i),true);const mode=this.device();if(mode===1||mode===2)this.r(mh[0]).swapTextures(0,mode);for(const [name,n]of MONO_UV){this.r(mh[0]).uv(name,...uv(this.monokumaUv,n));this.r(mh[0]).texture(name,this.r(mh[0]).textureSlot(0));}this.trace.push('F5B50');
  for(const [i,[file,kind]]of NATIVE_MAIN_HUD_FILES.entries())this.handles[i]=await this.load(file,kind);this.r(this.handles[0]).doubleUv(true);bindNativeMainHudTextures(this.flash,this.ui,this.handles);this.trace.push('079B46-main-bindings');const buttonUv=await this.ui.read('bt_ico_uv_pc.bnu',27);this.live();this.buttonUv=buttonUv;this.layoutMain();this.ready=true;this.trace.push('07D0B1-ready');
 }catch(error){this.dispose();throw error;}}
 private layoutMain(){const h=this.handles,r=this.r(h[0]),f=this.flash,mode=this.device(),name=(i:number)=>{const n=f.binding(i).name;if(n===null)throw Error('Native079A90 required UI label missing');return n;},set=(row:number,n:number)=>r.uv(name(row),...f.uv(n));
  if(mode===1||mode===2)r.swapTextures(4,mode===1?8:9);
  for(let i=0;i<8;i++){const k=ORDER[i];r.uv(`p_ktdm_kanji_${i}_000`,...f.uv(k+26));r.uv(`p_ktdm_kanji_${i}_001`,...f.uv(k+26));r.uv(`p_ktdm_kanji_l_${i}_000`,...f.uv(k+18));r.uv(`p_ktdm_fullname_${i}_000`,...f.uv(k+34));for(let j=0;j<8;j++)r.uv(name(8*i+32+j),j===0?300:j===7?240:0,40);r.visibleName(name(8*i+39),false);}
  r.texture('alpha_add_ktdm_kanji_power',r.textureSlot(7));r.uv('alpha_add_ktdm_kanji_power',882,882);for(let i=0;i<37;i++)set(103+i,61+i);
  for(const [label,n]of [['P_ktdm_ui_core_0',98],['p_ktdm_change_circle_0',106],['i_ktdm_ui_line',114],['i_ktdm_ui_main',115],['i_ktdm_ui_tx',116],['i_ktdm_ui_tx_sele',117]] as const)r.uv(label,...f.uv(n));for(const [row,n]of [[99,54],[100,45],[101,44]])set(row,n);[0,32,64].forEach((y,i)=>r.uv(name(96+i),0,y));r.texture('alpha_add_ktdm_kanji_power',r.textureSlot(7));r.uv('alpha_add_ktdm_kanji_power',882,882);
  const cm=this.r(h[2]);if(mode===1||mode===2)cm.swapTextures(1,mode===1?3:4);cm.texture('i_beta_000',cm.textureSlot(2));cm.texture('p_act_cmnd_tx_000',cm.textureSlot(0));cm.texture('i_mc_bt_circle',cm.textureSlot(1));if(!this.buttonUv||this.buttonUv.length<100)throw Error('Native B9AE0 button UV owner unavailable');const bv=view(this.buttonUv);cm.uv('i_mc_bt_circle',bv.getUint16(96,true),bv.getUint16(98,true));
  const action=this.r(h[6]);if(mode===1||mode===2){action.swapTextures(0,mode===1?2:4);action.swapTextures(1,mode===1?3:5);}const get=this.r(h[3]);for(const [label,n]of [['i_beta_000',3],['p_icon_000',1],['p_icon_001',1],['p_icon_002',2],['p_icon_003',2],['p_tx_get',0],['p_num_fuchi_s_get_0_batsu',4],['p_num_fuchi_s_get_1_batsu',4],['p_num_fuchi_s_get_2_batsu',4],['p_num_fuchi_s_get_0_0',4],['p_num_fuchi_s_get_1_0',4],['p_num_fuchi_s_get_1_1',4],['p_num_fuchi_s_get_2_0',4],['p_num_fuchi_s_get_2_1',4],['p_num_fuchi_s_get_2_2',4]] as const)get.texture(label,get.textureSlot(n));for(let i=0;i<3;i++)get.uv(`p_num_fuchi_s_get_${i}_batsu`,280,40);
  const num=this.r(h[4]);for(const label of ['p_num_fuchi_0_000','p_num_fuchi_1_000','p_num_fuchi_1_001','p_num_fuchi_2_000','p_num_fuchi_2_001','p_num_fuchi_2_002','p_num_infinity_0']){num.texture(label,get.textureSlot(4));num.uv(label,label==='p_num_infinity_0'?360:0,0);}const emergency=this.r(h[1]),labels=['p_danger_tx','p_danger_img_0','p_danger_img_1','p_success_tx_0','p_success_tx_1','alpha_add_success_tx_flash_0','alpha_add_success_tx_flash_1'],coords=[[360,0],[0,0],[180,0],[0,566],[0,675],[0,824],[0,924]];labels.forEach((label,i)=>{emergency.texture(label,emergency.textureSlot(0));emergency.uv(label,...coords[i] as [number,number]);});r.order(300);num.order(578);get.order(-64);
 }
 requireReady(){this.live();if(!this.ready)throw Error('Native079A90 UI boot not ready');}
 /** BE790 between 07F2D0 passes. The initial HUD has no live DB8D0
  * meter or health transition. Stop if an active native branch is reached. */
 updateStartupHudBetweenPasses(){
  this.requireReady();
  const g=this.globals,health=this.health.requireRoot();
  if(!g.readByte(0x2fcf68))return;
  const mode=health.v.getInt32(60,true);
  const anchor=this.r(health.v.getInt32(40,true)).clipPosition('p_zahyo');
  if(anchor)for(const at of [32,36]){
   const v=this.r(health.v.getInt32(at,true)).v;
   v.setFloat32(60,anchor[0],true);v.setFloat32(64,anchor[1],true);
  }
  if((mode===3||mode===7)&&!health.bytes[74])throw Error('Native D09A0 HUD size transition owner unavailable');
  const action=this.r(this.handles[2]),finished=(record:typeof action)=>!record.bytes[4]||!!record.bytes[6];
  const hide=!!g.readByte(0x786615)||g.readDword(0x30198c,true)===-1;
  if(hide&&!(g.readDword(0x7ebba0)&0x10000000)){
   g.byte(0x786615,0);
   if(g.readDword(0x301988,true)!==-1||g.readByte(0x786616)){
    g.byte(0x786616,0);
    if(finished(action)){action.seekLabel('fl_out');g.dword(0x301988,-1);}
    else g.byte(0x786615,1);
   }
  }
  g.dword(0x30198c,-1);
  if(g.readByte(0x78661d)&&finished(this.r(this.handles[4]))&&!(this.game.work[22]&2)){
   const remaining=g.readWord(0x786654,true)-Math.trunc(g.readFloat(0x802ca4));
   if(remaining>=0)g.word(0x786654,remaining);
   else{
    g.byte(0x78661d,0);g.word(0x786654,-10);
    this.updateCounter(g.readWord(0x786650,true),g.readWord(0x7b9372));
    this.r(this.handles[4]).seekLabel('fl_num_add_out');
   }
  }
 }
 /** BE8E0(2) presents the pickup action using the common device atlas. */
 showPickupPrompt(){this.showInteractionPrompt(2);}
 /** BE8E0 shares the existing action movie for use, pickup and flag triggers. */
 showInteractionPrompt(id:-1|0|1|2|3|5|6|7|8|9){
  const g=this.globals;
  if(!g.readByte(0x2fcf68)||this.handles[2]<1||(g.readDword(0x7ebba0)&0x10000000))return;
  g.dword(0x30198c,id);
  if(g.readDword(0x301988,true)===id&&!g.readByte(0x786616))return;
  const action=this.r(this.handles[2]);
  g.byte(0x786616,0);
  if(id===-1){
   if(action.bytes[4]&&!action.bytes[6]){g.byte(0x786615,1);return;}
   action.seekLabel('fl_out');
  }else{
   let index:number=id>=8?id-1:id;
   if(id===7){
    const map=g.readWord(0x7ec25c+4*g.readWord(0x7ec250));
    if((map>=34&&map<=37)||map===114)index=5;
    else if((map>=38&&map<=40)||map===43||map===44)index=6;
   }
   action.uv('p_act_cmnd_tx_000',Math.trunc(index/4)*84,(index%4)*32);action.seekLabel('fl_in');
  }
  g.dword(0x301988,id);
 }
 actionAnimationFinished(){
  if(!this.globals.readByte(0x2fcf68)||this.handles[2]<1)return true;
  const action=this.r(this.handles[2]);
  return !action.bytes[4]||!!action.bytes[6];
 }
 /** BEA20 stops the existing prompt before the save-screen transition. */
 closeSavePointPrompt(){
  if(!this.globals.readByte(0x2fcf68)||this.handles[2]<1)return;
  this.showInteractionPrompt(-1);
  this.r(this.handles[2]).seekLabel('fl_stop');
 }
 /** BE3B0 shares the game HUD handles rather than drawing a second HUD. */
 showWorldCameraHud(visible:boolean){
  const g=this.globals;
  if(!g.readByte(0x2fcf68)||this.handles[0]<1)return;
  if(visible){
   this.health.refreshPlayerHealth(!!g.readByte(0x786609));
   g.byte(0x786617,0);
  }
  g.byte(0x78660b,Number(!visible));g.byte(0x786614,Number(visible));
  if(!(this.game.work[22]&2))for(const handle of [this.handles[0],this.handles[4]])this.r(handle).visible(visible);
  for(const handle of [this.handles[3],this.handles[5]])this.r(handle).visible(visible);
  this.health.showForWorldCamera(visible,!!g.readByte(0x786609));
 }
 /** BEAD0 uses the resident emergency and danger-loop HUD movies. */
 gameOverDanger(stage:0|1|2|3|4|7){
  const g=this.globals;
  if(!g.readByte(0x2fcf68)||this.handles[1]<1)return;
  const danger=this.r(this.handles[1]),loop=this.r(this.handles[6]);
  if(stage===0){
   this.showWorldCameraHud(false);
   danger.visible(true);danger.seekLabel('fl_danger_ui_in');
  }else if(stage===1){loop.visible(true);loop.seekLabel('fl_loop_000');}
  else{
   if(stage!==7)danger.seekLabel(stage===2?'fl_cut_50per':stage===3?'fl_cut_100per':'fl_danger_ui_out');
   loop.seekLabel('fl_stop');
  }
 }
 /** F5D80 borrows one named texture for the resident four Monokuma movies. */
 async startControlledEnemy(style:number){
  this.requireReady();
  this.stopControlledEnemy(false);
  const revision=++this.monokumaRevision,v=view(this.monokuma);
  const portrait=this.r(v.getInt32(32,true));
  this.monokumaBasePortrait=portrait.names.get('p_act_mnkm_name_en00')!.v.getInt16(16,true);
  this.monokuma[85]=1;
  for(let i=0;i<4;i++)this.r(v.getInt32(20+4*i,true)).seekLabel('fl_in');
  this.showWorldCameraHud(false);
  const slot=await this.ui.loadTexture(nativeControlledPortrait(style),23);
  if(revision!==this.monokumaRevision){this.ui.releaseNativeTexture(slot);return;}
  v.setInt32(80,slot,true);
  for(const [name,destination] of MONO_BINDINGS)if(destination===3)portrait.texture(name,slot);
 }
 /** F5F90 maps the next native clock sample onto frames 1..202. */
 updateControlledEnemy(elapsed:number,seconds:number,delta:number){
  if(!this.monokuma[85]||seconds<=0)return;
  const f=Math.fround,frame=f(f(f(f(f(elapsed+delta)/60)*f(.03125))*f(201/seconds))+1);
  this.r(view(this.monokuma).getInt32(28,true)).seekFrame(Math.trunc(Math.min(202,Math.max(1,frame))));
 }
 stopControlledEnemy(restoreHud=true){
  ++this.monokumaRevision;
  if(!this.monokuma[85])return;
  const v=view(this.monokuma),slot=v.getInt32(80,true);
  const portrait=this.r(v.getInt32(32,true));
  for(const [name,destination] of MONO_BINDINGS)if(destination===3)portrait.texture(name,this.monokumaBasePortrait);
  for(let i=0;i<4;i++)this.r(v.getInt32(20+4*i,true)).seekLabel('fl_stop');
  if(slot>=0){this.ui.synchronizeTextureDestruction();this.ui.releaseNativeTexture(slot);v.setInt32(80,-1,true);}
  this.monokuma[85]=0;
  if(restoreHud)this.showWorldCameraHud(true);
 }
 /** BED20 uses the resident act_get movie and the same inventory selection. */
 showPickupReward(kind:number,amount:number){
  const g=this.globals;
  if(!g.readByte(0x2fcf68)||this.handles[3]<1)return;
  const record=this.r(this.handles[3]);
  for(let i=0;i<4;i++)record.visibleName(`p_icon_00${i}`,false);
  for(let group=0;group<3;group++){
   record.visibleName(`p_num_fuchi_s_get_${group}_batsu`,false);
   for(let i=0;i<=group;i++)record.visibleName(`p_num_fuchi_s_get_${group}_${i}`,false);
  }
  if(kind===1){record.visibleName('p_icon_001',true);record.uv('p_icon_001',368,10);}
  else if(kind===2){record.visibleName('p_icon_002',true);record.uv('p_icon_002',0,0);}
  else if(kind>=16&&kind<=18){record.visibleName('p_icon_003',true);record.uv('p_icon_003',64,0);}
  else{
   const icon=[[840,0],[0,840],[840,552],[840,368],[840,184],[184,840],[552,840],[368,840]][kind-3];
   if(!icon)throw Error(`Native BED20 item icon unavailable for type ${kind}`);
   record.visibleName('p_icon_000',true);record.uv('p_icon_000',icon[0],icon[1]);
   const selected=[0,4,3,2,1,5,7,6][kind-3]===g.readWord(0x7b9372);
   if(selected&&!(this.game.work[22]&2)&&this.handles[4]>=1){
    g.byte(0x78661d,1);g.word(0x786654,10);this.r(this.handles[4]).seekLabel('fl_num_add_in');
   }
  }
  if(amount>0){
   const group=amount>=100?2:amount>=10?1:0;
   record.visibleName(`p_num_fuchi_s_get_${group}_batsu`,true);
   for(let i=0;i<=group;i++){
    const label=`p_num_fuchi_s_get_${group}_${i}`,digit=i===2?Math.trunc(amount/100):Math.trunc(amount/10**i)%10;
    record.visibleName(label,true);record.uv(label,24*digit,40);
   }
  }
  record.seekLabel('fl_in');
 }
 /** 05E390 reads the SAME save stock/work as LIN and inventory. */
 hasKotodama(id:number){if(!Number.isInteger(id)||id<0||id>=8)throw Error('Native kotodama id outside0..7');return !!(this.game.work[22]&4)||this.game.stock[id]!==-1;}
 private kotodamaSelection(selection:number){if(!Number.isInteger(selection)||selection<0||selection>7)throw Error('Native kotodama selection outside0..7');const r=this.r(this.handles[0]);for(let i=0;i<8;i++){const selected=ORDER[i]===selection;for(let j=0;j<3;j++)r.visibleName(`p_ktdm_ui_biri_${i}_${String(j).padStart(3,'0')}`,selected);r.visibleName(`p_ktdm_ui_dot_${i}`,this.hasKotodama(ORDER[i]));r.visibleName(`p_ktdm_kanji_${i}_000`,selected);r.visibleName(`p_ktdm_kanji_l_${i}_000`,selected);}
  const bytes=Uint8Array.from(KOTODAMA_COLORS.flat()),v=view(bytes),rgb=[v.getInt32(selection*12,true),v.getInt32(selection*12+4,true),v.getInt32(selection*12+8,true)],gradient=[[98,255,0],[0,128,255],[255,0,170],[255,255,0],[255,255,255]];for(let i=0;i<5;i++){const c=selection===5?gradient[i]:rgb;r.color(`p_ktdm_ui_circle_${String(i).padStart(3,'0')}`,Math.trunc(c[2]/2),Math.trunc(c[1]/2),Math.trunc(c[0]/2));}for(const [name,offset]of [['P_ktdm_ui_core_0',98],['p_ktdm_change_circle_0',106]] as const){r.texture(name,r.textureSlot(7));r.uv(name,...this.flash.uv(selection+offset));}
 }
 /** C07B0 has an actual early return while786608/work22 hide the UI. */
 shortcut(selection:number){this.requireReady();const g=this.globals;if(!g.readByte(0x2fcf68)||g.readByte(0x786608)||(this.game.work[22]&2))return;g.word(0x786658,selection);const r=this.r(this.handles[0]);r.seekLabel('fl_shortcut');this.kotodamaSelection(selection);for(const name of ['i_navi_tx_000','i_navi_tx_001','i_navi_tx_002','i_mc_bt_left_right','i_mc_bt_circle','i_mc_bt_cross'])r.visibleName(name,false);this.trace.push('C07B0');}
 /** C00B0 uses the resident weapon HUD's normal or rapid-fire label. */
 showShot(selection:number){
  if(this.globals.readByte(0x2fcf68)&&selection>=0&&selection<=7&&this.handles[0]>=1&&!(this.game.work[22]&2))
   this.r(this.handles[0]).seekLabel(selection===1?'fl_shoot_1':'fl_shoot_0');
 }
 /** C18B0 releases the looping rapid-fire HUD animation. */
 endRapidShot(){
  if(this.globals.readByte(0x2fcf68)&&this.handles[0]>=1&&!(this.game.work[22]&2))
   this.r(this.handles[0]).seekLabel('fl_shoot_1_loop_end');
 }
 /** C0FC0/C0280 updates the selected nodes without restarting the HUD clip. */
 private previewKotodamaSelection(selection:number){
  const g=this.globals,r=this.r(this.handles[0]);
  g.word(0x786658,selection);
  for(let i=0;i<ORDER.length;i++){
   const id=ORDER[i],available=this.hasKotodama(id);
   r.visibleName(`p_ktdm_kanji_${i}_001`,available&&id!==selection);
   r.visibleName(`p_ktdm_fullname_${i}_000`,available&&id===selection);
  }
 }
 private synchronizeKotodamaSelection(selection:number){
  const g=this.globals;
  this.previewKotodamaSelection(selection);
  g.byte(0x786614,1);g.word(0x786654,-10);g.byte(0x301990,1);
 }
 /** C0C80/C0110 and C01D0/C0150 use the existing HUD movie and handles. */
 openWeaponMenu(play:(id:number)=>void){
  const g=this.globals;
  if(!this.weaponMenuAvailable())return;
  this.r(this.handles[0]).seekLabel('fl_change_in');
  play(70);
  this.updateInventory();
  g.byte(0x786614,0);g.byte(0x301990,0);g.byte(0x786652,1);
  this.r(this.handles[2]).visible(false);this.r(this.handles[3]).visible(false);
  this.r(this.handles[4]).seekLabel('fl_out');
  this.showGameplayOverlay(false);
 }
 weaponMenuAnimationFinished(){
  const g=this.globals;
  if(!g.readByte(0x2fcf68)||this.handles[0]<1)return true;
  const r=this.r(this.handles[0]);
  if(r.bytes[4]&&!r.bytes[6])return false;
  g.byte(0x786614,1);
  return true;
 }
 previewWeaponMenu(selection:number){
  if(!this.weaponMenuAvailable())return;
  this.previewKotodamaSelection(selection);
  this.kotodamaSelection(selection);
 }
 closeWeaponMenu(selection:number|null,play:(id:number)=>void){
  const g=this.globals;
  if(!this.weaponMenuAvailable())return;
  if(selection!==null){
   g.word(0x786658,selection);
   this.updateCounter(this.game.work[22]&4?-2:this.game.stock[selection],selection);
   this.updateInventory();
  }
  this.r(this.handles[0]).seekLabel(selection===null?'fl_change_cancel':'fl_change_ok');
  play(selection===null?71:62+selection);
  g.byte(0x301990,1);g.byte(0x786652,0);
  this.r(this.handles[2]).visible(true);
  this.r(this.handles[4]).seekLabel('fl_in');
 }
 private weaponMenuAvailable(){
  return !!this.globals.readByte(0x2fcf68)&&this.handles[0]>=1&&!(this.game.work[22]&2);
 }
 /** C18F0 seeks the already loaded act_weakshot HUD animation. */
 showWeakShot(){if(this.globals.readByte(0x2fcf68)&&this.handles[5]>=1)this.r(this.handles[5]).seekLabel('fl_in');}
 /** D1B50 cues the resident level root when rank advances. */
 showLevelUp(){if(this.ready)this.r(view(this.level).getInt32(8,true)).seekLabel('fl_in');}
 showGameplayOverlay(visible=true){
  const g=this.globals,overlay=g.readDword(0x76a0fc,true);
  if(overlay>0){g.byte(0x76a105,Number(visible));this.r(overlay).visible(visible);}
 }
 /** BFEA0. No main HUD handle is manufactured here to bypass boot. */
 initializeKotodama(selection:number){this.requireReady();const g=this.globals;if(!g.readByte(0x2fcf68))return;const r=this.r(this.handles[0]),num=this.r(this.handles[4]);if(this.game.work[22]&2){r.visible(false);num.visible(false);this.trace.push('BFEA0-hidden');return;}r.visible(true);num.visible(true);r.visibleName('alpha_add_ktdm_kanji_power',!selection&&(!!this.game.bytes[13]||!!(this.game.work[22]&4)));for(let i=0;i<8;i++){const k=ORDER[i];for(let j=0;j<3;j++)r.uv(`p_ktdm_ui_biri_${i}_${String(j).padStart(3,'0')}`,...this.flash.uv(3*(k+22)+j));r.uv(`p_ktdm_ui_dot_${i}`,...this.flash.uv(k+90));}this.shortcut(selection);r.seekLabel('fl_in');num.seekLabel('fl_in');g.byte(0x786614,1);g.byte(0x301990,1);g.word(0x786654,-10);this.trace.push('BFEA0');}
 /** BF5C0 uses current selection/count, not a synthesized full magazine. */
 updateCounter(count:number,selection:number){this.requireReady();const g=this.globals;if(!g.readByte(0x2fcf68)||!g.readByte(0x786614))return;const n=this.r(this.handles[4]);if(this.game.work[22]&2){n.visible(false);return;}n.visible(true);if(g.readByte(0x78661d)){g.word(0x786650,count);return;}if(selection!==g.readWord(0x786658,true))this.synchronizeKotodamaSelection(selection);const names=['p_num_fuchi_0_000','p_num_fuchi_1_000','p_num_fuchi_1_001','p_num_fuchi_2_000','p_num_fuchi_2_001','p_num_fuchi_2_002','p_num_infinity_0'];for(const label of names)n.visibleName(label,false);if(count===-2)n.visibleName('p_num_infinity_0',true);else if(count!==-1){const hundreds=Math.trunc(count/100),tens=Math.trunc((count-100*hundreds)/10),ones=count-10*(tens+10*hundreds),digits=hundreds>0?[ones,tens,hundreds]:tens>0?[ones,tens]:[ones],group=digits.length-1;digits.forEach((d,i)=>{const name=`p_num_fuchi_${group}_${String(i).padStart(3,'0')}`;n.visibleName(name,true);n.uv(name,36*d,0);});}this.kotodamaSelection(selection);this.trace.push('BF5C0');}
 /** C1020 ->C0D40/05E390/05E1D0/05E9D0. */
 updateInventory(){this.requireReady();const g=this.globals;if(!g.readByte(0x2fcf68)||(this.game.work[22]&2))return;const r=this.r(this.handles[0]),save=view(this.game.bytes),patterns=['p_ktdm_kanji_','p_ktdm_kanji_l_','p_ktdm_fullname_'];for(let i=0;i<8;i++){for(const prefix of patterns)r.visibleName(prefix+i+'_000',true);r.visibleName(`p_ktdm_kanji_${i}_001`,true);}for(let i=0;i<8;i++){const id=ORDER[i],has=this.hasKotodama(id),selected=id===save.getInt16(0x12,true),count=this.game.work[22]&4?-2:this.game.stock[id];r.visibleName(`p_ktdm_ui_dot_${i}`,has);r.visibleName(`p_ktdm_num_slash_${i}`,has);for(const prefix of ['p_ktdm_num_','p_ktdm_num_max_'])for(let j=0;j<3;j++)r.visibleName(prefix+i+'_'+String(j).padStart(3,'0'),has);r.visibleName(`p_ktdm_num_infinity_${i}`,has);
   if(has){if(selected)g.word(0x786658,id);r.visibleName(`p_ktdm_kanji_${i}_000`,selected);r.visibleName(`p_ktdm_kanji_l_${i}_000`,selected);r.visibleName(`p_ktdm_kanji_${i}_001`,!selected);r.visibleName(`p_ktdm_fullname_${i}_000`,selected);if(count!==-2){if(!this.kotodamaData)throw Error('Native05E9D0 kotodama data owner unavailable');const max=this.kotodamaData.maximum(this.game,id),digits=(v:number)=>{const h=Math.trunc(v/100),t=Math.trunc((v-100*h)/10);return [v-10*(t+10*h),t,h];},a=digits(count),b=digits(max);for(let j=0;j<3;j++){r.uv(`p_ktdm_num_${i}_${String(j).padStart(3,'0')}`,24*a[j],40);r.uv(`p_ktdm_num_max_${i}_${String(j).padStart(3,'0')}`,24*b[2-j],40);}r.visibleName(`p_ktdm_num_infinity_${i}`,false);}}
   if(!has||count===-2){if(!has){for(const prefix of patterns)r.visibleName(prefix+i+'_000',false);r.visibleName(`p_ktdm_kanji_${i}_001`,false);r.visibleName(`p_ktdm_num_infinity_${i}`,false);}r.visibleName(`p_ktdm_num_slash_${i}`,false);for(const prefix of ['p_ktdm_num_','p_ktdm_num_max_'])for(let j=0;j<3;j++)r.visibleName(prefix+i+'_'+String(j).padStart(3,'0'),false);}}
  for(let i=0;i<8;i++)if(!this.hasKotodama(ORDER[i])){for(const prefix of patterns)r.visibleName(prefix+i+'_000',false);r.visibleName(`p_ktdm_kanji_${i}_001`,false);}this.trace.push('C1020');}
 /** D0EB0's mode transitions retain its suppression and pending bits. */
 setHealthMode(mode:number){const h=this.health,old=h.v.getInt32(60,true);if(!h.bytes[79])return;if(old===3||old===5){if(mode===4)return;if(mode===6){const r=this.r(h.v.getInt32(24,true)),label=new TextDecoder().decode(r.bytes.subarray(144,208)).split('\0')[0];if(label!=='fl_jeno_out'){h.v.setInt32(60,6,true);h.v.setUint16(73,1,true);}return;}}if((old!==7&&old!==2)||mode!==0){h.v.setInt32(60,mode,true);if(old!==mode)h.v.setUint16(73,1,true);}}
 /** The 060BD0 HUD initialization ends at BE260 on the resident main bank. */
 initializeScriptedPursuit(params:Uint8Array){
  this.requireReady();
  const g=this.globals,selection=g.readWord(0x7b9372),small=!!g.readByte(0x786609);
  this.health.initializePlayerHealth(params,small);
  this.health.refreshBattery(params,undefined,{charge:g.readWord(0x7b93d0,true),progress:g.readFloat(0x7b93d4)});
  this.initializeKotodama(selection);
  this.updateCounter(this.game.work[22]&4?-2:this.game.stock[selection],selection);
  this.updateInventory();
  this.setSmallHud(false);
  if(!g.readByte(0x2fcf68))return;
  for(const handle of this.handles)this.r(handle).visible(false);
  g.byte(0x78660b,1);g.byte(0x786614,0);
  this.setHealthMode(1);
 }
 /** D2A60 state 0 advances the selected HUD label before BE520 updates
  * the regular player health presentation. Active alternate modes have
  * their own timing and task owners. */
 advancePlayerHud(params:Uint8Array,selectedEnemy:boolean,skillValues?:Uint8Array){
  this.requireReady();
  const g=this.globals,h=this.health,r=this.r(this.handles[0]),selection=g.readWord(0x7b9372);
  const label=(record:typeof r)=>new TextDecoder().decode(record.bytes.subarray(144,208)).split('\0',1)[0];
  const done=(record:typeof r)=>!record.bytes[4]||!!record.bytes[6];
  if(g.readDword(0x786874)||g.readByte(0x786880))throw Error('Native D2A60 active HUD transition owner unavailable');
  if(g.readByte(0x2fcf68)&&selection<=7&&this.handles[0]>=1&&!(this.game.work[22]&2)&&g.readByte(0x786609)!==1){
   let current=label(r);
   if(done(r)&&['fl_change_ok','fl_change_cancel','fl_shoot_0'].includes(current)){
    const flags=g.readDword(0x76075c);
    if(current==='fl_shoot_0'&&(flags&0x20000)&&g.readDword(0x767298,true)>0){
     const index=g.readDword(0x767290,true),state=0x767e30+1032*index;
     if(index<0||state-0x760750>=g.runtime.byteLength)throw Error('Native A5420 saved dialogue index unavailable');
     const saved=g.readByte(state);
     if(saved>1&&saved<128)throw Error('Native A5420 resumed dialogue owner unavailable');
    }
    if(current==='fl_shoot_0'&&(flags&0x20000))g.dword(0x76075c,flags&~0x40000);
    current='fl_wait_0';r.seekLabel(current);
    if(!selectedEnemy)this.showGameplayOverlay();
   }
   const power=!!(g.readByte(0x7b936d)||(this.game.work[22]&4));
   if(!selection&&power&&done(r)&&current!=='fl_wait_1'&&current!=='fl_change_in')r.seekLabel('fl_wait_1');
   r.visibleName('alpha_add_ktdm_kanji_power',!selection&&power);
  }
  const mode=h.v.getInt32(60,true);
  if(!h.bytes[72])throw Error('Native CF460 deferred HUD initialization owner unavailable');
  if(mode<0||mode>7)throw Error('Native D0C40 HUD animation mode unavailable: '+mode);
  if(mode===1){
   h.advanceHidden();
   h.updateBatteryFrames(params,skillValues,{charge:g.readWord(0x7b93d0,true),progress:g.readFloat(0x7b93d4)});
   return;
  }
  if(mode===0&&h.bytes[73])h.initializePlayerHealth(params,!!g.readByte(0x786609),skillValues);
  if(mode===3||mode===4||mode===6||mode===7){
   if(h.bytes[73]){
    const entry=mode===3?'fl_komaru_change_jeno':mode===4?'fl_jeno_in':mode===6?'fl_jeno_out':'fl_jeno_change_komaru';
    for(const at of [24,28,40])this.r(h.v.getInt32(at,true)).seekLabel(entry);
    h.v.setUint16(73,0,true);
   }
   if((mode===4||mode===6)&&!h.bytes[74])h.bytes[74]=1;
   if((mode===3||mode===4)&&h.bytes[74])h.v.setInt32(60,5,true);
   if(mode===7&&h.bytes[74])h.v.setInt32(60,2,true);
  }
  h.refreshPlayerHealth(!!g.readByte(0x786609));
  h.refreshBattery(params,skillValues,{charge:g.readWord(0x7b93d0,true),progress:g.readFloat(0x7b93d4)});
  if(mode===0||mode===4){
   for(const at of [32,36]){const record=this.r(h.v.getInt32(at,true));record.v.setFloat32(68,h.scaleX,true);record.v.setFloat32(72,h.scaleY,true);}
   if(mode===0&&h.bytes[74])h.v.setInt32(60,2,true);
  }
  this.setSmallHud(!!g.readByte(0x786609));
  if(this.jeno[53]&&this.jeno[52]&&done(this.r(view(this.jeno).getInt32(16,true))))
   {this.updateAlternateGaugeVisibility();this.jeno[52]=0;}
 }
 private alternateRecord(index:number){return this.r(view(this.jeno).getInt32(16+4*index,true));}
 /** CDAA0 updates six scissors across both base, reveal and sparkle layers. */
 private updateAlternateGaugeVisibility(){
  const state=view(this.jeno),record=this.alternateRecord(0),charge=state.getInt32(40,true),capacity=state.getInt32(48,true);
  for(let i=0;i<6;i++)for(let layer=0;layer<6;layer++)record.visibleName(JENO_NAMES[6*layer+i],i<capacity&&(layer<2||i<charge));
 }
 /** CD490 reveals the newest scissor on its animation layers before CDAA0
  * settles the movie back to the ordinary filled state. */
 gainAlternateGauge(charge:number){
  if(!this.ready)return;
  const state=view(this.jeno),capacity=state.getInt32(48,true);
  if(state.getInt32(40,true)===charge)return;
  state.setInt32(40,charge,true);
  const record=this.alternateRecord(0);
  record.seekLabel(capacity%2?'fl_add_odd':'fl_add_even');
  for(let i=0;i<6;i++){
   const present=i<capacity,reveal=present&&i===charge-1,filled=present&&i<charge-1;
   [present,present,reveal,reveal,filled,filled].forEach((visible,layer)=>record.visibleName(JENO_NAMES[layer*6+i],visible));
  }
  this.jeno[52]=1;
 }
 /** CE150 stages the spent scissors separately from the remaining stock. */
 spendAlternateGauge(previous:number,cost:number){
  if(!this.ready)return;
  const state=view(this.jeno),capacity=state.getInt32(48,true),remaining=previous-cost;
  const record=this.alternateRecord(0);
  record.seekLabel(capacity%2?'fl_use_odd':'fl_use_even');
  if(state.getInt32(40,true)===capacity)this.alternateRecord(1).seekLabel('fl_max_down');
  for(let i=0;i<6;i++){
   const present=i<capacity,spent=present&&i>=remaining&&i<previous,filled=present&&i<remaining;
   [present,present,spent,spent,filled,filled].forEach((visible,layer)=>record.visibleName(JENO_NAMES[layer*6+i],visible));
  }
  this.jeno[52]=1;
  state.setInt32(40,remaining,true);
 }
 /** CD700 and CDEF0 use the existing fever and blood movie records. */
 rechargeAlternateGauge(progress:number,threshold:number,random:NativeRandom){
  if(!this.ready)return;
  const full=progress>=threshold,segment=Math.trunc(progress/20),gauge=this.alternateRecord(1);
  if(!full)view(this.jeno).setInt32(44,segment,true);
  if(full||segment>=0){
   if(!full&&segment>=5)throw Error('Native CD700 alternate gauge segment outside the movie');
   gauge.seekLabel(full?'fl_max':`fl_charge_00${segment}`);
   for(let i=0;i<5;i++){
    const lit=full||i<=segment,level=lit?255:76;
    for(const slot of [36+i,41+i])gauge.color(JENO_NAMES[slot],level,level,lit?0:76);
   }
  }
  this.alternateRecord(2).seekLabel(`fl_in_${random.inclusive(0,4)+1}`);
 }
 /** CD8E0 updates the gauge after damage without the recharge sparkle. */
 drainAlternateGauge(progress:number){
  if(!this.ready)return;
  const state=view(this.jeno),segment=Math.trunc(progress/20);
  if(state.getInt32(44,true)===segment)return;
  state.setInt32(44,segment,true);
  if(segment<1||segment>4)return;
  const gauge=this.alternateRecord(1);
  gauge.seekLabel(segment===4?'fl_max_down':`fl_down_00${segment+1}`);
  for(let i=0;i<5;i++){
   const level=i<segment?255:76;
   for(const slot of [36+i,41+i])gauge.color(JENO_NAMES[slot],level,level,i<segment?0:76);
  }
 }
 private enterAlternateHud(){
  if(this.jeno[53])return;
  const g=this.globals,state=view(this.jeno),gauge=this.alternateRecord(1),progress=g.readWord(0x7b93da,true);
  const segment=Math.trunc(progress/20),capacity=3+((g.readByte(0x7b93e0)<<24)>>24);
  state.setInt32(40,g.readWord(0x7b93d8,true),true);state.setInt32(44,segment,true);state.setInt32(48,capacity,true);
  gauge.seekLabel('fl_in');
  for(let i=0;i<5;i++){
   const lit=progress>0&&i<=segment,level=lit?255:76;
   gauge.color(JENO_NAMES[36+i],level,level,lit?0:76);gauge.color(JENO_NAMES[41+i],level,level,level);
  }
  this.alternateRecord(0).seekLabel(capacity%2?'fl_in_odd':'fl_in_even');
  this.updateAlternateGaugeVisibility();this.jeno[53]=1;
 }
 private leaveAlternateHud(force:boolean){
  if(!this.jeno[53])return;
  if(force){for(let i=0;i<3;i++)this.alternateRecord(i).seekLabel('fl_stop');}
  else{
   const state=view(this.jeno),capacity=state.getInt32(48,true);
   this.alternateRecord(1).seekLabel(state.getInt32(40,true)===capacity?'fl_max_out':'fl_out');
   this.alternateRecord(0).seekLabel(capacity%2?'fl_out_odd':'fl_out_even');
   // CDA10 asks for fl_out even though the installed blood movie only has numbered variants.
   this.alternateRecord(2).seekLabel('fl_out','retain-frame');
  }
  this.jeno[53]=0;
 }
 /** BE560 uses the existing weapon, health and Jeno LLFS roots. */
 setSmallHud(small:boolean){
  this.requireReady();const g=this.globals;if(!g.readByte(0x2fcf68)||this.handles[0]<1)return;
  const previous=g.readByte(0x786609),forced=!!g.readByte(0x78661e);
  g.byte(0x786609,Number(small));if(g.readByte(0x786608))return;
  const weapon=this.r(this.handles[0]),number=this.r(this.handles[4]);
  if(small){
   if(forced){this.r(this.handles[3]).visible(false);this.leaveAlternateHud(true);this.setHealthMode(6);return;}
   this.enterAlternateHud();this.setHealthMode(previous?4:3);
   weapon.seekLabel(previous?'fl_stop':'fl_out');number.seekLabel(previous?'fl_stop':'fl_out');return;
  }
  if(g.readByte(0x78660b)){this.setHealthMode(1);return;}
  if(forced){weapon.seekLabel('fl_out');number.seekLabel('fl_out');this.r(this.handles[3]).visible(false);this.leaveAlternateHud(true);this.setHealthMode(1);return;}
  this.r(this.handles[3]).visible(true);this.leaveAlternateHud(false);
  if(previous!==1){
   this.setHealthMode(0);const label=new TextDecoder().decode(weapon.bytes.subarray(144,208)).split('\0')[0];
   if(label!=='fl_out'){this.trace.push('BE560');return;}
  }else this.setHealthMode(7);
  weapon.seekLabel('fl_in');number.seekLabel('fl_in');this.trace.push('BE560');
 }
 dispose(){if(this.closed)return;this.stopControlledEnemy(false);this.releaseHelp();this.releaseChoice();this.closed=true;this.ready=false;this.health.dispose();for(const id of this.owned)this.ui.release(id);this.owned=[];this.handles.fill(-1);this.jenoUv=null;this.monokumaUv=null;this.buttonUv=null;}
}
