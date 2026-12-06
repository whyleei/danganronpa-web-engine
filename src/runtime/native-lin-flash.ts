import {decodeLinInstructionAt,readLinArgumentBlock,type LinFile,type LinInstruction} from '../formats/lin.ts';
import type {NativeFlashTable} from './native-flash-table.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {nativeFlashResourcePath,type NativeUiGeometry,type NativeUiResource,type NativeUiResources} from './native-ui-resource.ts';
import {initializeNativeResultFlash,initializeNativeResultRoseCutIn,nativeResultFlashRecipe,nativeResultRoseCutInFile,type NativeResultFlashLayer} from './native-result-flash.ts';
import {NativeTaskStack,type NativeTaskCallback} from './native-task-stack.ts';
import type {NativePoolActor} from './native-actor-pool.ts';
import {requestNativeActorMotion} from './native-player-motion-request.ts';
import {NativeProfileOverlay,type NativeProfileBindings} from './native-profile-overlay.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import {NativeLocalizedTextTable} from './scene-data.ts';
import {bindNativeResultTalk,bindNativeResultBonus,NATIVE_RESULT_TALK_FILE} from './native-chapter-judgment.ts';
export {NATIVE_RESULT_TALK_FILE} from './native-chapter-judgment.ts';

const BASE=0x76a0b8;
const KOREAN_SWAPS:Readonly<Record<number,readonly (readonly [number,number])[]>>={
 1:[[0,10],[1,11],[2,12]],9:[[14,22],[15,23]],14:[[11,18],[12,19]],
 16:[[13,29],[14,30],[15,31],[16,32],[17,33]],17:[[11,15]],20:[[6,9]],
 21:[[18,38],[19,39],[20,40],[21,41],[22,42],[25,43]],25:[[0,4]],
 28:[[0,4]],30:[[0,5]],39:[[16,31],[17,32],[18,33],[19,34],[20,35]],
 40:[[12,17],[3,18]],67:[[12,15]],77:[[1,8],[0,9]],78:[[0,4]],79:[[0,4]],
 80:[[0,7],[1,8]],82:[[6,10]],84:[[9,12]]
};
type FlashSlot<T>={id:number;resource?:NativeUiResource<T>;prepared?:NativeUiResource<T>;error?:unknown;pausedOneShot?:'owned'|'nested';kotodamaUv?:readonly Uint8Array[];controllerUv?:readonly Uint8Array[]};
type SavePrompt={prompt:string;options:readonly [string,string]};
/** AF040 selects two prompt rows and two button rows from STRINGS64. */
export function readNativeSavePrompt(source:Uint8Array,language:number):SavePrompt{
 const table=new NativeLocalizedTextTable(source);
 const [first,second,yes,no]=[262,263,265,266].map(id=>table.read(id,language));
 if(!first||!second||!yes||!no)throw Error('Native AF040 localized save prompt or options unavailable');
 return {prompt:first+'\n'+second,options:[yes,no]};
}
/** F2CB0/F2BA0 resolve STRINGS64 rows 17, 18 and 19 for 0870E0. */
export function readNativeChapterSavePrompt(source:Uint8Array,language:number):SavePrompt{
 const table=new NativeLocalizedTextTable(source);
 const [prompt,yes,no]=[17,18,19].map(id=>table.read(id,language)||table.read(id,0));
 if(!prompt||!yes||!no)throw Error('Native 0870E0 localized save prompt or options unavailable');
 return {prompt,options:[yes,no]};
}
type SaveBindings={
 prepare:()=>Promise<SavePrompt>;
 open:(prompt:SavePrompt,result:(selected:0|1)=>void)=>void;
 cancel:()=>void;
 lock:()=>(cancelled:boolean)=>void;
 fade:FadeState;
 palette:Uint32Array;
 save:(backgroundAlreadyHidden:boolean)=>void;
 chapterHud?:(visible:boolean)=>void;
};
type SavePromptTask={
 text?:SavePrompt;error?:{cause:unknown};opened?:boolean;selected?:0|1;
 unlock?:(cancelled:boolean)=>void;
 restoreBackground?:(cancelled:boolean)=>void;restoreFlag?:(cancelled:boolean)=>void;
};
type ControllerChoiceInput={up:boolean;down:boolean;left:boolean;right:boolean;confirm:boolean};
type ControllerChoiceBindings={
 input:()=>ControllerChoiceInput;setFlag:(id:number,enabled:boolean)=>void;
 control:(locked:boolean,cancelled:boolean)=>void;hud:(visible:boolean)=>void;
};
type CutInBindings={
 interruptWorldCamera:()=>void;pauseOneShot:(paused:boolean)=>void;playCue:(id:number)=>void;
 deviceMode?:()=>number;controllerChoice?:ControllerChoiceBindings;takeFinisherInput?:()=>boolean;
 resultBonus?:{confirm:()=>boolean;clearActiveLine:()=>void};
};
type PuzzleBindings={
 focus:(actor:NativePoolActor)=>()=>void;resetView:()=>void;
 lock:()=>(cancelled:boolean)=>void;pauseDialogue:()=>()=>void;hud:(visible:boolean)=>void;
 owns:(actor:NativePoolActor)=>boolean;release:(actor:NativePoolActor)=>void;
};
type PuzzleTask={
 slot?:number;capture?:{opacity:number};restoreView?:()=>void;resumeDialogue?:()=>void;
 unlock:(cancelled:boolean)=>void;hidden:boolean;
};
type Finisher<T>={record?:NativeUiResource<T>;error?:{cause:unknown};visible:boolean};
type ResultTalk<T>={phase:'loading'|'prepared'|'opening'|'active'|'closing';record?:NativeUiResource<T>;error?:{cause:unknown}};
type ResultMember<T>={role:NativeResultFlashLayer;file:string;prepared?:NativeUiResource<T>;resource?:NativeUiResource<T>;closing:number};
type ResultGroup<T>={tier:number;style:number;members:ResultMember<T>[];loading:boolean;error?:unknown};
type SongGauge<T>={pending?:Promise<void>;resource?:NativeUiResource<T>;variant:number};
export const NATIVE_SONG_GAUGE_FILE='act_song_gauge.pak';
const isCutIn=(id:number)=>id===1000||id===1001;
export const nativeKotodamaCutIn=(id:number)=>id>=1021&&id<=1028;
export const NATIVE_CONTROLLER_CHOICE_CUES=[5,1204] as const;
export const NATIVE_LIN_FINISHER_PAK='act_bb_todome.pak';
export const NATIVE_PUZZLE_CLEAR_CUE=1031,NATIVE_PUZZLE_CLEAR_FLASH_CUE=30;
const CONTROLLER_CHOICE_SLOT=4;
const RESULT_BONUS_SLOT=4,RESULT_BONUS_MOVIE=1019;
const controllerFiles=['controller_break_1_2_7','controller_break_3_4','controller_break_5_6','controller_break_8'] as const;
const sharedControllerClips=['i_beta_pink_000','i_text_tx_000','i_naname_000','i_beta_black','i_beta_pnk','i_not_break_0_4_nomal',
 'i_break_0_4_nomal','alpha_add_target_pink','alpha_add_break_0_4_ef','alpha_add_not_break_0_4_ef'] as const;
// A9AD0/A9C10/A9D50/A9ED0 use the original clip names and BCT row indices.
const controllerClips:readonly (readonly (readonly [string,number,number])[])[]=[
 sharedControllerClips.map((name,row)=>[name,0,row]),
 sharedControllerClips.map((name,index)=>[name,0,[1,2,3,4,5,6,7,0,8,9][index]]),
 [['i_beta_black',0,0],['i_beta_pnk',0,1],['i_not_break_5_6_nomal',0,2],['i_break_5_6_nomal',1,0],
  ['i_beta_pink_000',0,3],['i_naname',0,4],['i_text_tx_000',0,5],['alpha_add_not_break_5_6_ef',0,6],
  ['alpha_add_break_5_6_ef',1,1],['alpha_add_target_pink',1,2]],
 [['i_beta_black',0,0],['alpha_add_target_red',0,1],['i_break_8_2_nomal',1,0],['i_break_8_nomal',0,2],
  ['i_8_gra_000',0,3],['i_beta_red_000',0,4],['i_beta_red_001',0,4],['i_naname',0,5],['i_text_tx',0,6],
  ['alpha_add_break_8_ef',0,7],['alpha_add_break_8_2_ef',1,1],['alpha_add_break_8_ef2',0,8],['alpha_add_break_8_2_ef2',1,2]],
];
function controllerMovie(id:number){return controllerFiles[id-1029];}
export function nativeControllerChoiceUvFiles(id:number){
 const stem=controllerMovie(id);
 if(!stem)throw Error('Native 7030/3C controller choice resource unavailable');
 return id<=1030?[stem+'.bct']:[stem+'_a.bct',stem+'_b.bct'];
}
const KOTODAMA_CUT_IN_ATLASES=[
 ['ktdm_kanji_uv.bct',['p_ktdm_kanji','alpha_add_ktdm_kanji']],
 ['ktdm_fullname_uv.bct',['alpha_add_ktdm_fullname']],
 ['ktdm_pl_uv_000.bct',['alpha_add_ktdm_pl']],
 ['ktdm_ef_uv_000.bct',['alpha_add_ktdm_ef']],
] as const;
export const NATIVE_KOTODAMA_CUT_IN_FILES=KOTODAMA_CUT_IN_ATLASES.map(([file])=>file);
/** A9400's bindings for the five help IDs used by the Steam LIN corpus. */
const SCRIPT_HELP_ATLAS:Readonly<Record<number,readonly (readonly [string,number,number?,number?])[]>>={
 1035:[
  ["i_01",1,0,0],
  ["i_lr_l1",0,385,129],
  ["i_vita_000",0,0,0],
  ["i_02",2,0,0],
  ["i_lr_r",0,449,129],
  ["i_lr_2",0,385,129],
  ["i_03",3,0,0],
  ["i_00",4,0,0],
  ["alpha_add_red_gamen_000",0,385,0],
  ["alpha_add_key_zyuuzi",0,385,64],
  ["alpha_add_key_bt",0,449,0],
 ],
 1039:[
  ["i_01",1,0,0],
  ["i_vita_000",0,0,0],
  ["alpha_add_key_bt",0,385,0],
  ["alpha_add_key_bt2",0,385,0],
  ["i_lr_l1",0,385,33],
 ],
 1042:[
  ["i_yazirusi",1],
 ],
 1049:[
  ["i_yazirusi",3],
 ],
 1065:[
  ["i_01",1,0,0],
  ["i_vita_000",0,0,0],
  ["i_02",2,0,0],
  ["alpha_add_red_gamen_000",0,385,0],
  ["alpha_add_key_zyuuzi",0,385,64],
  ["alpha_add_key_bt",0,449,0],
 ],
};
const SCRIPT_HELP_HIDE=["i_lr_l1","i_vita_000","i_lr_r","i_lr_2","alpha_add_red_gamen_000","alpha_add_key_zyuuzi","alpha_add_key_bt","alpha_add_key_bt2"];
export function nativeScriptHelpFile(id:number){return SCRIPT_HELP_ATLAS[id]?`help_${String(id-1033).padStart(3,'0')}.pak`:undefined;}


export class NativeLinFlashTable{
 private readonly names:DataView;
 private readonly base:number;
 private readonly count:number;
 constructor(params:Uint8Array){
  this.names=new DataView(params.buffer,params.byteOffset,params.length);
  this.base=Number(this.names.getBigUint64(40,true));
  this.count=this.names.getUint32(48,true);
  if(this.base<1||this.base+8*this.count>params.length)throw Error('Native PARAMS64 flash name table outside source');
 }
 private name(index:number){
  if(index<0||index>=this.count)throw Error('Native PARAMS64 flash index outside source: '+index);
  const start=Number(this.names.getBigUint64(this.base+8*index,true));
  if(start<1||start>=this.names.byteLength)throw Error('Native PARAMS64 flash name outside source');
  const bytes=new Uint8Array(this.names.buffer,this.names.byteOffset+start,Math.min(this.names.byteLength-start,64));
  const end=bytes.indexOf(0);
  if(end<=0)throw Error('Native PARAMS64 flash name unterminated');
  return new TextDecoder('ascii',{fatal:true}).decode(bytes.subarray(0,end));
 }
 file(id:number){
  if(id===1000)return 'pzl_clr.pak';
  if(id===1001)return 'kids_cutin.pak';
  if(id===1018)return 'result_mousou.pak';
  if(id===RESULT_BONUS_MOVIE)return 'result_bonus_window.pak';
  const controller=controllerMovie(id);if(controller)return controller+'.pak';
  const rose=nativeResultRoseCutInFile(id);if(rose)return rose;
  const help=nativeScriptHelpFile(id);if(help)return help;
  if(nativeKotodamaCutIn(id))return 'ktdm_get.pak';
  if(id>=133)throw Error('Native A8D00 special flash entry unavailable: '+id);
  return this.name(id+1)+'.pak';
 }
 label(mode:number){return this.name(134+mode);}
}

/** 09C410/A8D00/A86D0 for ordinary PARAMS64 flash entries. The slot words
 * are the same ones examined by script skip and A3130. */
export class NativeLinFlash<T>{
 private readonly slots:(FlashSlot<T>|undefined)[]=Array(5);
 private readonly resultGroups:(ResultGroup<T>|undefined)[]=Array(2);
 private readonly resultRates:Partial<Record<NativeResultFlashLayer,number>>[]=[{},{}];
 private readonly table:NativeLinFlashTable;
 private readonly ui:NativeUiResources<T>;
 private readonly globals:NativePlayerStartupGlobals;
 private readonly exists:(path:string)=>Promise<boolean>;
 private readonly cutIn?:CutInBindings;
 private readonly modalTask=new NativeTaskStack(14,null);
 private puzzleBindings?:PuzzleBindings;
 private puzzle?:PuzzleTask;
 private modalCompletionPumped=false;
 private puzzleRevision=0;
 private finisher?:Finisher<T>;
 private resultBonus?:{sourceText:string;slot?:FlashSlot<T>};
 private resultTalk?:ResultTalk<T>;
 private chapterResult?:{talk:NativeUiResource<T>;bonus:NativeUiResource<T>};
 private profiles?:NativeProfileOverlay<T>;
 private saveBindings?:SaveBindings;
 private savePrompt?:SavePromptTask;
 private controllerLocked=false;
 private controllerHudHidden=false;
 private controllerOwnsSlot=false;
 private kotodamaUv?:Promise<readonly Uint8Array[]>;
 private songGauge?:SongGauge<T>;
 constructor(ui:NativeUiResources<T>,globals:NativePlayerStartupGlobals,params:Uint8Array,exists:(path:string)=>Promise<boolean>,cutIn?:CutInBindings){
  this.ui=ui;this.globals=globals;this.table=new NativeLinFlashTable(params);this.exists=exists;this.cutIn=cutIn;
 }
 bindPuzzle(bindings:PuzzleBindings){
  if(this.puzzleBindings)throw Error('Native A2080 puzzle owner already bound');
  this.puzzleBindings=bindings;
 }
 bindProfiles(bindings:NativeProfileBindings){
  if(this.profiles)throw Error('Native profile UI already bound');
  this.profiles=new NativeProfileOverlay(this.ui,this.globals,this.modalTask,bindings);
 }
 bindSave(bindings:SaveBindings){
  if(this.saveBindings)throw Error('Native 09F4D0 save owner already bound');
  this.saveBindings=bindings;
 }
 profileWork(){return this.profiles?.work()??[];}
 /** EC450 keeps these records alive across the individual LIN UI commands. */
 borrowChapterResult(resources:{talk:NativeUiResource<T>;bonus:NativeUiResource<T>}){
  if(this.chapterResult||this.resultTalk||this.resultBonus)throw Error('Native EC770 chapter UI already in use');
  this.chapterResult=resources;
  return ()=>{
   if(this.chapterResult!==resources)return;
   this.clearModal();
   this.chapterResult=undefined;
  };
 }
 /** 09DA90/AEC80/AEDE0 use the LIN Flash task stack. Only loading retries the command PC. */
 openResultTalk(ready:()=>void){
  const g=this.globals;
  if(this.blocksDispatch)throw Error('Native result dialogue cannot replace a pending script UI task');
  const state=this.resultTalk;
  if(!state){
   const loading:ResultTalk<T>={phase:'loading'};
   this.resultTalk=loading;
   g.byte(0x7670a4,1);
   this.modalTask.push(phase=>{
    if(phase===0){
     if(this.chapterResult)loading.record=this.chapterResult.talk;
     else void this.ui.load(NATIVE_RESULT_TALK_FILE,27).then(id=>{
      if(this.resultTalk===loading)loading.record=this.ui.get(id);
      else this.ui.release(id);
     }).catch(cause=>{if(this.resultTalk===loading)loading.error={cause};});
    }else if(phase===1){
     if(loading.error)throw Error('Native AEC80 result dialogue preparation failed',{cause:loading.error.cause});
     const record=loading.record;
     if(record){
      bindNativeResultTalk(record);
      record.v.setUint32(288,4104,true);
      g.dword(0x7670a8,record.id);
      loading.phase='prepared';
      this.modalTask.pop();
     }
    }
    return 0;
   });
   return false;
  }
  const record=state.record;
  if(state.phase!=='prepared'||!record)throw Error('Native AEDE0 result dialogue record unavailable');
  state.phase='opening';
  this.modalTask.push(phase=>{
   if(phase===0){
    record.seekLabel(this.table.label(1));
    record.visible(true);
   }else if(phase===1){
    const position=record.clipPosition('tx_l_cl60_000');
    if(position){g.word(0x7670b0,Math.trunc(position[0]));g.word(0x7670b2,Math.trunc(position[1]));}
    if(!record.bytes[4]||record.bytes[6]){
     if(!position)throw Error('Native AEDE0 result dialogue text anchor unavailable');
     record.seekLabel(this.table.label(6));
     this.modalTask.pop();
    }
   }else{
    state.phase='active';
    ready();
   }
   return 0;
  });
  return true;
 }
 /** AEBC0 keeps its texture lease through the outro and five further updates. */
 closeResultTalk(){
  const state=this.resultTalk;
  if(!state)return false;
  const g=this.globals,record=state.record;
  if(state.phase!=='active'||!record||this.blocksDispatch)throw Error('Native AEBC0 result dialogue is not open');
  g.byte(0x7670a4,0);
  state.phase='closing';
  this.modalTask.push(phase=>{
   if(phase===0){
    record.seekLabel(this.table.label(11));
    g.byte(0x7670a1,1);g.byte(0x7670a5,0);
   }else if(phase===1){
    const delay=g.readByte(0x7670a5);
    if(delay>5)this.modalTask.pop();
    else if(delay)g.byte(0x7670a5,delay+1);
    else if(!record.bytes[4]||record.bytes[6]){record.visible(false);g.byte(0x7670a5,1);}
   }else this.releaseResultTalk();
   return 0;
  });
  return true;
 }
 resultTalkTextOrigin(){
  if(this.resultTalk?.phase!=='active')return undefined;
  const g=this.globals;
  return {x:g.readWord(0x7670b0,true),y:g.readWord(0x7670b2,true),baseRule:60,colorVariant:1,nativeLineScale:68};
 }
 private releaseResultTalk(){
  const state=this.resultTalk;
  if(!state)return;
  this.resultTalk=undefined;
  const record=state.record,g=this.globals;
  if(record&&this.ui.records[record.id]===record){
   if(record===this.chapterResult?.talk)record.visible(false);
   else this.ui.release(record.id);
  }
  g.word(0x7670a0,0);g.byte(0x7670a4,0);g.dword(0x7670a8,0);
 }
 get puzzleCapture(){return this.puzzle?.capture;}
 get puzzleCameraRevision(){return this.puzzleRevision;}
 /** A5590 -> F1E50/F1E90. The gauge shares the regular LLFS display pass. */
 prepareSongGauge(){
  if(this.songGauge)return this.songGauge.pending;
  const state:SongGauge<T>={variant:-1};
  this.songGauge=state;
  state.pending=this.ui.load(NATIVE_SONG_GAUGE_FILE,27).then(id=>{
   const resource=this.ui.get(id);
   try{
    if(this.songGauge!==state)throw Error('Native F1E90 song gauge preparation cancelled');
    const texture=resource.textureSlot(0);
    resource.texture('p_act_song_gauge',texture);resource.uv('p_act_song_gauge',0,0);
    for(let i=0;i<3;i++){
     const name='p_act_song_note_'+i;
     resource.texture(name,texture);resource.uv(name,92*i,420);
    }
    resource.order(-4);
    state.resource=resource;
   }catch(error){this.ui.release(id);throw error;}
  }).catch(error=>{
   if(this.songGauge===state)this.songGauge=undefined;
   throw error;
  });
  return state.pending;
 }
 setSongGaugeVisible(visible:boolean){
  const resource=this.songGauge?.resource;
  if(resource&&this.ui.records[resource.id]===resource)resource.visible(visible);
 }
 releaseSongGauge(){
  const resource=this.songGauge?.resource;
  this.songGauge=undefined;
  if(resource&&this.ui.records[resource.id]===resource)this.ui.release(resource.id);
 }
 /** F1D90/F1DD0 retain the selected variation while it is playing. */
 private executeSongGauge(value:number){
  const state=this.songGauge,resource=state?.resource;
  if(!resource||this.ui.records[resource.id]!==resource){
   if(this.globals.readDword(0x76075c)&0x800000)throw Error('Native F1D90 song gauge owner unavailable');
  }else if(value===0&&state.variant>=0){
   resource.seekLabel('fl_out_'+state.variant);
   state.variant=-1;
  }else if(value>=1&&value<=4&&state.variant!==value-1){
   resource.seekLabel('fl_in_'+(value-1));
   state.variant=value-1;
  }
 }
 /** A3530 loads four localized UV tables. A9A00 reads a 16-byte row
  * indexed by the acquired weapon, independently of the HUD order. */
 private loadKotodamaUv(){
  this.kotodamaUv??=Promise.all(NATIVE_KOTODAMA_CUT_IN_FILES.map(async file=>{
   const data=await this.ui.read(file,18);
   if(data.byteLength<8*16)throw Error('Native A9A00 kotodama UV table truncated: '+file);
   return data;
  })).catch(error=>{this.kotodamaUv=undefined;throw error;});
  return this.kotodamaUv;
 }
 private begin(slot:number,id:number){
  const file=this.table.file(id),at=BASE+16*slot,state:FlashSlot<T>={id};
  if((isCutIn(id)||nativeKotodamaCutIn(id))&&!this.cutIn)throw Error('Native A8D00 cut-in callbacks unavailable');
  this.release(slot);
  this.slots[slot]=state;
  if(isCutIn(id)){
   const g=this.globals;
   g.dword(0x7ebba0,g.readDword(0x7ebba0)|0x8000000);
   if(id===1000)this.cutIn!.interruptWorldCamera();
   if(g.readDword(0x76075c)&0x20000){
    state.pausedOneShot=this.puzzle?.resumeDialogue?'nested':'owned';
    if(state.pausedOneShot==='owned')this.cutIn!.pauseOneShot(true);
    g.dword(0x76075c,g.readDword(0x76075c)|0x40000);
   }
  }
  this.globals.dword(at,1);
  this.globals.dword(at+8,id);
  if(id===RESULT_BONUS_MOVIE&&slot===RESULT_BONUS_SLOT&&this.chapterResult){
   state.prepared=this.chapterResult.bonus;
   return;
  }
  void this.exists(nativeFlashResourcePath(file,28,3)).then(async localized=>{
   if(this.slots[slot]!==state)return;
   if(nativeKotodamaCutIn(id))state.kotodamaUv=await this.loadKotodamaUv();
   if(controllerMovie(id))state.controllerUv=await Promise.all(nativeControllerChoiceUvFiles(id).map(file=>this.ui.read(file,18)));
   if(this.slots[slot]!==state)return;
   return this.ui.load(file,localized?28:27).then(handle=>{
    if(this.slots[slot]===state)state.prepared=this.ui.get(handle);
    else this.ui.release(handle);
   });
  }).catch(error=>{if(this.slots[slot]===state)state.error=error;});
 }
 /** A5580 starts the shared A8D00 load. The actor waits for A86D0 to publish it. */
 prepareDoorCutIn(){this.begin(0,1000);}
 get doorCutInPending(){return this.globals.readDword(BASE,true)>0;}
 execute(command:LinInstruction,machine?:{file:LinFile}){
  if(command.opcode===0x702f)return this.executeSave(command.operands[0]!==0);
  if(command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x3c)return this.executeControllerChoice(command);
  if(command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x35)return this.executeResultBonus(command,machine?.file);
  if(command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x30){
   if(!this.profiles)throw Error('Native 09F570/30 profile UI owner unavailable');
   return this.profiles.execute(command);
  }
  if(command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x43)return this.executeFinisher(command);
  if(command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x47)return this.executeResultGroup(command);
  if(command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x39){
   this.executeSongGauge(command.operands[2]*256+command.operands[3]);
   return {yield:false};
  }
  if(command.opcode!==0x7006)return;
  const p=command.operands,slot=p[0],id=p[1]*256+p[2],mode=p[3],at=BASE+16*slot;
  if(slot>=this.slots.length)throw Error('Native 09C410 flash work slot unavailable');
  const state=this.slots[slot],record=state?.resource;
  if(!state&&this.globals.readDword(at+4,true)>0)throw Error('Native 09C410 flash slot owned by another UI task');
  if(this.globals.readDword(at,true)>0)return {yield:true,nextOffset:command.offset};
  if(id>=1002&&id<=1013)return {yield:false}; // 2FE3D0 special table guard.
  if(mode===100){this.begin(slot,id);return {yield:true};}
  if(mode===101)return {yield:true};
  if(mode===102)return record?.bytes[4]&&!record.bytes[6]?{yield:true,nextOffset:command.offset}:{yield:true};
  if(mode===103){
   if(state&&(isCutIn(state.id)||nativeKotodamaCutIn(state.id)))this.cutIn!.playCue(1026);
   if(record){record.bytes[4]=0;record.visible(false);this.globals.byte(at+12,5);}
   return {yield:false};
  }
  if(mode===104){record?.order(id);return {yield:false};}
  if(!record||state?.id!==id){
   if(!this.globals.readByte(at+12))this.begin(slot,id);
   return {yield:true,nextOffset:command.offset};
  }
  if(id===1000)record.order(640);
  if(id===1018)record.order(800);
  if(SCRIPT_HELP_ATLAS[id]){
   // 09C410 hides console overlays before every playback. 1065 also selects
   // the platform-specific instruction sheet through 116F90.
   if(id===1065){
    const mode=this.cutIn?.deviceMode?.();
    if(mode===undefined)throw Error('Native 09C410 help input device owner unavailable');
    if(mode===1||mode===2)record.texture('i_01',record.textureSlot(mode===1?3:4));
   }
   for(const name of SCRIPT_HELP_HIDE)record.visibleName(name,false);
  }
  if(id===1001)this.cutIn!.playCue(1032);
  else{
   const kotodama=nativeKotodamaCutIn(id);
   if(kotodama)this.cutIn!.playCue(72);
   record.v.setUint32(288,id===1000||kotodama?4106:4103,true);
  }
  record.seekLabel(this.table.label(mode));
  return {yield:false};
 }
 get blocksDispatch(){return this.modalTask.count>0||this.modalCompletionPumped||!!this.profiles?.finishedTask;}
 get finisherVisible(){return !!this.finisher?.visible;}
 private modalOnce(action:()=>void):NativeTaskCallback<null>{return phase=>{
  if(phase===1){action();this.modalTask.pop();}
  return 0;
 };}
 /** B0880 schedules a black-background AF040 save before the boot LIN proceeds. */
 beginChapterResetSave(){this.executeSave(false,true);}
 /** 09F4D0 queues AC120, optional AC170, AF040, optional AC2A0 and AC0D0. */
 private executeSave(darkBackground:boolean,chapterReset=false):{yield:boolean;nextOffset?:number}{
  const b=this.saveBindings,g=this.globals,tasks=this.modalTask;
  if(!b||tasks.count||this.savePrompt)throw Error('Native 09F4D0 modal owner unavailable');
  if(chapterReset&&!b.chapterHud)throw Error('Native AF1D0 chapter HUD owner unavailable');
  const state:SavePromptTask={};
  this.savePrompt=state;
  void b.prepare().then(text=>{if(this.savePrompt===state)state.text=text;},cause=>{
   if(this.savePrompt===state)state.error={cause};
  });
  tasks.push(this.modalOnce(()=>{
   state.restoreBackground?.(false);
   state.unlock?.(false);
   this.savePrompt=undefined;
  }));
  if(darkBackground||chapterReset)tasks.push(phase=>{
   if(phase===0)startFadeToColor(b.fade,chapterReset?30:15,0,b.palette,true);
   if(phase===1&&!(b.fade.worldFlags&0x400000)){
    state.restoreBackground?.(false);state.restoreBackground=undefined;tasks.pop();
   }
   return 0;
  });
  tasks.push(phase=>{
   if(phase===0){
    if(!state.text)return 1;
    const at=0x76075c,bit=0x400000,prior=g.readDword(at)&bit;
    state.restoreFlag=cancelled=>g.dword(at,(g.readDword(at)&~bit)|(cancelled?prior:0));
    g.dword(at,g.readDword(at)|bit);
    b.open(state.text,result=>{if(this.savePrompt===state)state.selected=result;});
    state.opened=true;
   }
   if(phase===1&&state.selected!==undefined){
    if(state.selected===0)b.save(g.readDword(0x7ebbc0)===0);
    tasks.pop();
   }
   if(phase===2){state.restoreFlag?.(false);state.restoreFlag=undefined;}
   return 0;
  });
  if(darkBackground)tasks.push(phase=>{
   if(phase===0){
    if(b.fade.worldFlags&0x800000)startFadeFromColor(b.fade,15,0,b.palette);
    const background=g.readDword(0x7ebbc0),at=0x7ebba0,bit=0x10000,wasHidden=g.readDword(at)&bit;
    g.dword(0x76a408,background);g.dword(0x7ebbc0,0);g.dword(at,g.readDword(at)|bit);
    state.restoreBackground=cancelled=>{
     g.dword(0x7ebbc0,background);
     g.dword(at,(g.readDword(at)&~bit)|(cancelled?wasHidden:0));
    };
   }
   if(phase===1)tasks.pop();
   return 0;
  });
  if(chapterReset){
   let background=g.readDword(0x7ebbc0);
   g.dword(0x7ebbc0,0);
   g.dword(0x76a410,960);
   state.restoreBackground=cancelled=>{
    if(cancelled)g.dword(0x7ebbc0,background);
    g.dword(0x76a410,0);
   };
   tasks.push(phase=>{
    if(phase===0)startFadeFromColor(b.fade,30,0,b.palette);
    if(phase===1&&!(b.fade.worldFlags&0x400000))tasks.pop();
    return 0;
   });
   tasks.push(phase=>{
    if(phase===1){
     const ticks=g.readDword(0x76a410,true);
     if(ticks<=0)tasks.pop();
     else g.dword(0x76a410,ticks-g.readDword(0x802c9c));
    }
    return 0;
   });
   tasks.push(this.modalOnce(()=>{
    const published=g.readDword(0x7ebbc0);
    if(published){background=published;g.dword(0x7ebbc0,0);}
    const visible=!g.readByte(0x78660b);
    b.chapterHud!(false);
    state.unlock=cancelled=>{if(cancelled&&visible)b.chapterHud!(true);};
   }));
  }else tasks.push(this.modalOnce(()=>{state.unlock=b.lock();}));
  return {yield:true};
 }
 /** B3230 consumes the 7001 within the argument block and installs the
  * AE1A0 → AEA70 → AEB10 → AEB40 → AC4F0 callbacks on the LIN task stack. */
 private executeResultBonus(command:LinInstruction,file:LinFile|undefined){
  const g=this.globals,b=this.cutIn,slot=RESULT_BONUS_SLOT,at=BASE+16*slot;
  const bindings=b?.resultBonus;
  if(!file||!b||!bindings)throw Error('Native B3230 result bonus LIN or input owner unavailable');
  if(this.blocksDispatch)return {yield:true,nextOffset:command.offset};
  if(!this.slots[slot]&&(g.readDword(at,true)||g.readDword(at+4,true)))
   throw Error('Native AE1A0 result bonus conflicts with Flash slot 4');
  const {jump,label}=readLinArgumentBlock(file,command);
  let sourceText:string|null|undefined;
  for(let next=jump.nextOffset;next<label.offset;){
   const row=decodeLinInstructionAt(file,next);
   if(row.opcode===0x7001){sourceText=file.texts[row.operands[0]*256+row.operands[1]];break;}
   next=row.nextOffset;
  }
  if(typeof sourceText!=='string')throw Error('Native B3230 result bonus message unavailable');
  const state:NonNullable<NativeLinFlash<T>['resultBonus']>={sourceText};
  this.resultBonus=state;
  g.word(0x767098,0);g.word(0x76709b,0);g.dword(0x769af0,0);
  bindings.clearActiveLine();
  const record=()=>{
   const resource=state.slot?.resource;
   if(!resource)throw Error('Native result bonus Flash resource unavailable');
   return resource;
  };
  const stopped=()=>!record().bytes[4]||!!record().bytes[6];
  const pop=()=>this.modalTask.pop();
  this.modalTask.push(phase=>{
   if(phase===0)g.byte(at+12,5);
   else if(phase===1){
    if(!g.readByte(at+12)){this.resultBonus=undefined;pop();}
    else this.advanceFlash();
   }
   return 0;
  });
  this.modalTask.push(phase=>{
   if(phase===0)record().seekLabel(this.table.label(11));
   else if(phase===1&&stopped())pop();
   else if(phase===2){
    record().bytes[4]=0;record().visible(false);g.dword(0x76075c,g.readDword(0x76075c)&~8);
   }
   return 0;
  });
  this.modalTask.push(phase=>{
   if(phase===1&&bindings.confirm()){pop();b.playCue(2);}
   return 0;
  });
  this.modalTask.push(phase=>{
   if(phase===0){
    g.dword(0x76075c,g.readDword(0x76075c)|8);
    record().v.setUint32(288,4105,true);record().seekLabel(this.table.label(1));record().visible(true);
   }else if(phase===1&&stopped()){record().seekLabel(this.table.label(6));pop();}
   return 0;
  });
  this.modalTask.push(phase=>{
   if(phase===0){this.begin(slot,RESULT_BONUS_MOVIE);state.slot=this.slots[slot];}
   else if(phase===1){
    if(this.slots[slot]?.resource)pop();
    else this.advanceFlash();
   }else{
    bindNativeResultBonus(record());
   }
   return 0;
  });
  return {yield:true,nextOffset:label.nextOffset};
 }
 /** A3A80 draws the message at FlashTexUV row 173 when its clip is active. */
 resultBonusText(flash:NativeFlashTable){
  if(!this.resultBonus||!(this.globals.readDword(0x76075c)&8))return [];
  const anchor=flash.textAnchor(173),p=this.slots[RESULT_BONUS_SLOT]?.resource?.clipPosition(anchor.name);
  if(!p)return [];
  return [{sourceText:this.resultBonus.sourceText,x:0,y:Math.trunc(p[1]),baseRule:anchor.rule,bucket:4106,centerLines:960,lineGap:30}];
 }
 /** A2080 installs the puzzle sequence on the common LIN modal stack.
  * Its POST_OBJ handle is borrowed and checked again when motion ends. */
 beginPuzzleClear(actor:NativePoolActor,mode:0|1){
  const b=this.puzzleBindings,g=this.globals;
  if(!b||!this.cutIn||this.blocksDispatch||!b.owns(actor)||!actor.model?.channels[0])
   throw Error('Native A2080 puzzle task or live POST_OBJ motion unavailable');
  const serial=actor.serial,generation=actor.allocationGeneration;
  const live=()=>b.owns(actor)&&actor.serial===serial&&actor.allocationGeneration===generation;
  const state:PuzzleTask={unlock:b.lock(),hidden:false};
  this.puzzle=state;
  const push=this.modalTask.push.bind(this.modalTask);
  const pop=()=>this.modalTask.pop();
  const once=(action:()=>void)=>push(this.modalOnce(action));
  const resetCamera=()=>push(phase=>{
   if(phase===0){
    b.resetView();state.restoreView=undefined;this.puzzleRevision++;
   }else if(phase===1)pop();
   return 0;
  });
  const objectMotion=()=>push(phase=>{
   if(phase===0){
    if(!live()||!actor.model?.channels[0])throw Error('Native AE7A0 puzzle object expired before motion');
    requestNativeActorMotion(actor,1);actor.model.flags|=0x10;
    g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x8000);
    this.cutIn!.playCue(NATIVE_PUZZLE_CLEAR_CUE);
   }else if(phase===1){
    if(!live())pop();
    else if(actor.model!.channels[0]!.flags&1){b.release(actor);pop();}
   }
   return 0;
  });
  const cameraTransition=()=>{
   // AC340 waits before requesting the previous framebuffer. ACC00 then
   // publishes the new view and fades capture 581 over 4,096 clock units.
   push(phase=>{
    if(phase===0){
     if(!live())throw Error('Native ACC00 puzzle object expired before camera transition');
     state.restoreView=b.focus(actor);this.puzzleRevision++;
     g.dword(0x769ddc,4096);
    }
    if(phase===1){
     const ticks=g.readDword(0x769ddc,true);
     if(ticks>0){
      state.capture!.opacity=Math.trunc(ticks/32)/128;
      g.dword(0x769ddc,ticks-2*g.readDword(0x802c9c,true));
     }else{state.capture=undefined;pop();}
    }
    return 0;
   });
   push(phase=>{
    if(phase===0)g.dword(0x769ddc,1920);
    if(phase===1){
     const ticks=g.readDword(0x769ddc,true);
     if(ticks>0)g.dword(0x769ddc,ticks-2*g.readDword(0x802c9c,true));
     else{state.capture={opacity:0};pop();}
    }
    return 0;
   });
  };
  once(()=>{b.hud(true);state.hidden=false;this.puzzle=undefined;});
  once(()=>state.unlock(false));
  once(()=>{state.resumeDialogue?.();state.resumeDialogue=undefined;});
  if(mode===0){resetCamera();objectMotion();cameraTransition();}
  else {
   const first=(g.readDword(0x7b9360)&0x20)===0;
   const record=()=>this.slots[state.slot!]?.resource;
   const label=(id:number,cue?:number)=>push(phase=>{
    const active=record();
    if(!active)throw Error('Native AD980 puzzle Flash record unavailable');
    if(phase===0){
     if(cue!==undefined)this.cutIn!.playCue(cue);
     active.seekLabel(this.table.label(id));
    }else if(phase===1&&(!active.bytes[4]||active.bytes[6]))pop();
    return 0;
   });
   push(phase=>{
    if(phase===0){
     const active=record();
     if(!active)throw Error('Native AD6D0 puzzle Flash record unavailable');
     active.bytes[4]=0;active.visible(false);g.byte(BASE+16*state.slot!+12,5);
    }else if(phase===1)pop();
    return 0;
   });
   label(11);
   if(first)resetCamera();else objectMotion();
   label(6);label(1,NATIVE_PUZZLE_CLEAR_FLASH_CUE);
   push(phase=>{
    if(phase===0){
     const slot=this.slots.findIndex((entry,i)=>{
      const at=BASE+16*i;
      return !entry&&!g.readDword(at)&&!g.readDword(at+4)&&!g.readByte(at+12);
     });
     if(slot<0)throw Error('Native AD840 no empty Flash slot');
     state.slot=slot;g.dword(0x769dd8,slot);this.begin(slot,1000);
    }else if(phase===1&&record())pop();
    return 0;
   });
   if(first){objectMotion();cameraTransition();g.dword(0x7b9360,g.readDword(0x7b9360)|0x20);}
  }
  once(()=>{b.hud(false);state.hidden=true;});
  once(()=>{state.resumeDialogue=b.pauseDialogue();});
 }
 /** 09F570/3C uses slot four and the same A86D0 loader as ordinary Flash. */
 private executeControllerChoice(command:LinInstruction){
  const p=command.operands,kind=p[2]*256+p[3],flag=p[4]*256+p[5],id=1028+kind;
  const bindings=this.cutIn?.controllerChoice,slot=CONTROLLER_CHOICE_SLOT,at=BASE+16*slot,g=this.globals;
  if(!controllerMovie(id)||flag>=2048||!bindings)throw Error('Native ABA70 controller-choice owner or input unavailable');
  if(this.blocksDispatch)return {yield:true,nextOffset:command.offset};
  if(!this.slots[slot]&&(g.readDword(at,true)||g.readDword(at+4,true)))
   throw Error('Native AE0F0 controller choice conflicts with Flash slot 4');
  g.dword(0x76a320,flag);g.dword(0x76a324,slot);g.dword(0x76a31c,id);
  this.modalTask.push(this.modalOnce(()=>{bindings.hud(true);this.controllerHudHidden=false;}));
  this.modalTask.push(this.modalOnce(()=>{bindings.control(false,false);this.controllerLocked=false;}));
  let delay=5;
  this.modalTask.push(phase=>{
   if(phase===0){this.slots[slot]?.resource?.visible(false);g.byte(0x76a329,delay);}
   if(phase===1){g.byte(0x76a329,--delay);if(delay===0)this.modalTask.pop();}
   if(phase===2){this.release(slot);this.controllerOwnsSlot=false;}
   return 0;
  });
  let selected=0,animation=1;
  this.modalTask.push(phase=>{
   if(phase===2)return 0;
   const movie=this.slots[slot]?.resource;
   if(!movie)throw Error('Native ABA70 controller-choice movie unavailable');
   if(phase===0){
    g.dword(0x76a318,selected);g.byte(0x76a328,animation);
    movie.seekLabel('fl_in');movie.visible(true);return 0;
   }
   if(animation){
    if(!movie.bytes[6])return 0;
    if(animation===3)this.modalTask.pop();
    else movie.seekLabel(kind===4?'fl_wait_break_'+animation:animation===1?'fl_wait_break':'fl_wait_not_break');
    animation=0;g.byte(0x76a328,0);
    return 0;
   }
   const input=bindings.input();
   const previous=kind!==4&&input.up||kind>=3&&input.left;
   const next=kind!==4&&input.down||kind>=3&&input.right;
   if(selected?previous:next){
    selected=1-selected;animation=selected?2:1;
    g.dword(0x76a318,selected);g.byte(0x76a328,animation);
    movie.seekLabel(selected?'fl_in_1':'fl_in_2');this.cutIn!.playCue(NATIVE_CONTROLLER_CHOICE_CUES[0]);
   }else if(input.confirm){
    bindings.setFlag(flag,selected===0);
    animation=3;g.byte(0x76a328,animation);
    movie.seekLabel(selected?'fl_out_2':'fl_out_1');this.cutIn!.playCue(NATIVE_CONTROLLER_CHOICE_CUES[1]);
   }
   return 0;
  });
  this.modalTask.push(phase=>{
   if(phase===0){this.begin(slot,id);this.controllerOwnsSlot=true;}
   if(phase===1&&this.slots[slot]?.resource)this.modalTask.pop();
   return 0;
  });
  this.modalTask.push(this.modalOnce(()=>{bindings.control(true,false);this.controllerLocked=true;}));
  this.modalTask.push(this.modalOnce(()=>{bindings.hud(false);this.controllerHudHidden=true;}));
  return {yield:true};
 }
 private bindControllerAtlas(record:NativeUiResource<T>,id:number,tables:readonly Uint8Array[]){
  for(const [name,slot,row] of controllerClips[id-1029]){
   const b=tables[slot],at=row*16;
   if(!b||b.length<at+4)throw Error('Native A9AD0 controller choice UV table truncated');
   const uv=new DataView(b.buffer,b.byteOffset+at,4);
   record.texture(name,record.textureSlot(slot));
   record.uv(name,uv.getUint16(0,true),uv.getUint16(2,true));
  }
  record.texture('i_beta',record.textureSlot(tables.length));record.uv('i_beta',0,0);
 }
 /** D11B0 accepts a fire edge and D1250 waits for fl_out to stop. */
 private executeFinisher(command:LinInstruction){
  const fire=this.cutIn?.takeFinisherInput;
  if(!fire)throw Error('Native D11B0 finisher input owner unavailable');
  if(this.blocksDispatch)return {yield:true,nextOffset:command.offset};
  const state:Finisher<T>={visible:false},g=this.globals;
  this.finisher=state;
  let delay=5;
  this.modalTask.push(phase=>{
   if(phase===1&&--delay===0)this.modalTask.pop();
   if(phase===2)this.releaseFinisher();
   return 0;
  });
  let closing=false;
  this.modalTask.push(phase=>{
   if(phase===2)return 0;
   const record=state.record!;
   if(phase===0){
    g.dword(0x76075c,g.readDword(0x76075c)|0x800);
    record.v.setUint32(288,4108,true);
    record.seekLabel('fl_in');record.visible(true);state.visible=true;
   }else if(!closing&&fire()){
    record.seekLabel('fl_out');closing=true;
   }else if(closing&&record.bytes[6]){
    state.visible=false;record.visible(false);
    g.dword(0x76075c,g.readDword(0x76075c)&~0x800);
    this.modalTask.pop();
   }
   return 0;
  });
  this.modalTask.push(phase=>{
   if(phase===0){
    void this.ui.load(NATIVE_LIN_FINISHER_PAK,28).then(id=>{
     if(this.finisher!==state){this.ui.release(id);return;}
     state.record=this.ui.get(id);state.record.visible(false);
    }).catch(cause=>{if(this.finisher===state)state.error={cause};});
   }else if(phase===1){
    if(state.error)throw Error('Native D1060 finisher Flash preparation failed',state.error);
    if(state.record)this.modalTask.pop();
   }
   return 0;
  });
  return {yield:true};
 }
 private releaseFinisher(){
  const state=this.finisher;this.finisher=undefined;
  if(!state)return;
  if(state.visible)this.globals.dword(0x76075c,this.globals.readDword(0x76075c)&~0x800);
  const record=state.record;
  if(record&&this.ui.records[record.id]===record)this.ui.release(record.id);
 }
 private *eventFlashResources(includeOther:boolean){
  if(includeOther){
   for(const slot of this.slots){
    const record=slot?.resource;
    if(record&&this.ui.records[record.id]===record)yield record;
   }
   const record=this.finisher?.record;
   if(record&&this.finisher?.visible&&this.ui.records[record.id]===record)yield record;
  }
  const talk=this.resultTalk?.record;
  if(talk&&this.ui.records[talk.id]===talk&&talk.bytes[3])yield talk;
 }
 advanceModalEventUi(includeOther=true){
  for(const record of this.eventFlashResources(includeOther))this.ui.advanceOwnedResource(record.id);
 }
 modalEventWork(includeOther=true):NativeUiGeometry<T>[]{
  const work:NativeUiGeometry<T>[]=[];
  for(const record of this.eventFlashResources(includeOther))record.appendQuadWork(work,this.ui.textures);
  return work;
 }
 private clearModal(){
  this.modalTask.reset();
  this.releaseResultTalk();
  this.profiles?.clear();
  const save=this.savePrompt;
  if(save){
   this.savePrompt=undefined;
   if(save.opened)this.saveBindings!.cancel();
   save.restoreFlag?.(true);save.restoreBackground?.(true);save.unlock?.(true);
  }
  this.modalCompletionPumped=false;
  if(this.resultBonus){
   const slot=this.resultBonus.slot;
   this.resultBonus=undefined;
   if(slot&&this.slots[RESULT_BONUS_SLOT]===slot)this.release(RESULT_BONUS_SLOT);
   this.globals.dword(0x76075c,this.globals.readDword(0x76075c)&~8);
  }
  const puzzle=this.puzzle;this.puzzle=undefined;
  if(puzzle){
   if(puzzle.slot!==undefined)this.release(puzzle.slot);
   puzzle.resumeDialogue?.();
   if(puzzle.restoreView){puzzle.restoreView();this.puzzleRevision++;}
   puzzle.unlock(true);if(puzzle.hidden)this.puzzleBindings!.hud(true);
   this.globals.dword(0x769ddc,0);
  }
  this.releaseFinisher();
  if(this.controllerOwnsSlot)this.release(CONTROLLER_CHOICE_SLOT);
  this.controllerOwnsSlot=false;
  if(this.controllerLocked)this.cutIn!.controllerChoice!.control(false,true);
  if(this.controllerHudHidden)this.cutIn!.controllerChoice!.hud(true);
  this.controllerLocked=this.controllerHudHidden=false;
 }
 /** B0BA0. Wait for readiness or stopped LLFS playback across the selected group. */
 private executeResultGroup(command:LinInstruction){
  const p=command.operands,slot=p[2]*256+p[3],id=p[4]*256+p[5],mode=p[6]*256+p[7];
  if(slot>=this.resultGroups.length)throw Error('Native B0BA0 result Flash group outside Steam slots');
  if(mode===100){this.beginResultGroup(slot,id);return {yield:true};}
  const group=this.resultGroups[slot],members=group?.members??[];
  if(mode===101)return group?.loading||members.some(member=>member.prepared)?{yield:true,nextOffset:command.offset}:{yield:true};
  if(mode===102)return members.some(({resource})=>resource?.bytes[4]&&!resource.bytes[6])?{yield:true,nextOffset:command.offset}:{yield:true};
  if(mode===103){
   for(const member of members)if(member.resource&&!member.closing){
    member.resource.bytes[4]=0;member.resource.visible(false);member.closing=8;
   }
   return {yield:false};
  }
  const label=this.table.label(mode);
  // B0BA0 strips the final digit and its separator for the shared underlays.
  const underlay=/[0-9]$/.test(label)?label.slice(0,-2):label;
  for(const {resource,role} of members)resource?.seekLabel(role==='background'||role==='effect'?underlay:label,'retain-frame');
  return {yield:true};
 }
 private beginResultGroup(slot:number,id:number){
  const {tier,style,layers}=nativeResultFlashRecipe(id);
  this.releaseResultGroup(slot);
  const group:ResultGroup<T>={tier,style,members:layers.map(layer=>({...layer,closing:0})),loading:true};
  this.resultGroups[slot]=group;
  void (async()=>{
   for(const member of group.members){
    if(this.resultGroups[slot]!==group)return;
    const resource=this.ui.get(await this.ui.load(member.file,27));
    if(this.resultGroups[slot]===group)member.prepared=resource;
    else this.ui.release(resource.id);
   }
   group.loading=false;
  })().catch(error=>{if(this.resultGroups[slot]===group){group.error=error;group.loading=false;}});
 }
 private advanceResultGroups(acceleration:number){
  for(const [slot,group] of this.resultGroups.entries()){
   if(!group)continue;
   try{
    if(group.error)throw group.error;
    const rates=this.resultRates[slot];
    for(const member of group.members){
     if(member.prepared){
      initializeNativeResultFlash(member.prepared,member.role,group.tier,group.style,this.globals.readByte(0x7b931d));
      member.resource=member.prepared;member.prepared=undefined;
     }else if(member.resource){
      if(member.closing){
       if(--member.closing===0){this.ui.release(member.resource.id);member.resource=undefined;}
      }else if(rates[member.role]!==acceleration){
       rates[member.role]=acceleration;member.resource.v.setFloat32(140,acceleration,true);
      }
     }
    }
    if(!group.loading&&!group.members.some(member=>member.prepared||member.resource))this.releaseResultGroup(slot);
   }catch(error){this.releaseResultGroup(slot);throw Error('Native A86D0 result Flash preparation failed',{cause:error});}
  }
 }
 private releaseResultGroup(slot:number){
  const group=this.resultGroups[slot];this.resultGroups[slot]=undefined;
  if(!group)return;
  for(const member of group.members)for(const resource of [member.prepared,member.resource])
   if(resource&&this.ui.records[resource.id]===resource)this.ui.release(resource.id);
 }
 /** A86D0 publishes a finished request and advances a closing slot once per tick. */
 advance(){
  this.modalCompletionPumped=!!(this.puzzle||this.resultBonus||this.savePrompt||this.resultTalk&&this.resultTalk.phase!=='active'&&this.resultTalk.phase!=='prepared');
  if(this.profiles)this.profiles.finishedTask=false;
  const hadTask=!!this.modalTask.count;
  try{
   if(this.savePrompt?.error)throw Error('Native AF040 save confirmation preparation failed',{cause:this.savePrompt.error.cause});
   if(!this.resultBonus)this.advanceFlash();
   this.modalTask.pump();
   if(!hadTask)this.profiles?.advanceInput();
  }
  catch(error){this.clearModal();throw error;}
 }
 private advanceFlash(){
  const held=this.globals.readWord(0x80352c)|this.globals.readWord(0x803536);
  let acceleration=(held&0x4040)===0x4040?8:1;
  for(const [slot,state] of this.slots.entries()){
   if(!state)continue;
   if(state.error){this.release(slot);throw Error('Native A86D0 flash preparation failed',{cause:state.error});}
   const at=BASE+16*slot;
   if(state.prepared){
    const record=state.prepared;
    try{
     for(const [from,to] of KOREAN_SWAPS[state.id]??[])record.swapTextures(from,to);
     if(nativeResultRoseCutInFile(state.id))initializeNativeResultRoseCutIn(record,state.id);
     for(const [name,index,x,y] of SCRIPT_HELP_ATLAS[state.id]??[]){
      record.texture(name,record.textureSlot(index));
      if(x!==undefined&&y!==undefined)record.uv(name,x,y);
     }
     if(state.kotodamaUv){
      const offset=(state.id-1021)*16;
      for(const [i,[,labels]] of KOTODAMA_CUT_IN_ATLASES.entries()){
       const bytes=state.kotodamaUv[i],uv=new DataView(bytes.buffer,bytes.byteOffset+offset,4);
       for(const label of labels)record.uv(label,uv.getUint16(0,true),uv.getUint16(2,true));
      }
     }
     if(state.controllerUv){
      this.bindControllerAtlas(record,state.id,state.controllerUv);
      if(slot===CONTROLLER_CHOICE_SLOT&&this.controllerOwnsSlot)record.visible(false);
     }
    }catch(error){
     this.release(slot);
     throw Error('Native A86D0 flash initialization failed',{cause:error});
    }
    state.resource=record;state.prepared=undefined;
    this.globals.dword(at,0);
    this.globals.dword(at+4,record.id);
    continue;
   }
   if(!state.resource)continue;
   const closing=this.globals.readByte(at+12);
   if(closing){
    this.globals.byte(at+12,closing-1);
    if(closing===1)this.release(slot);
   }else{
    if(state.id===1000)acceleration=1;
    const slow=state.id===2||!!controllerMovie(state.id)&&this.globals.readByte(0x7b931d)===1;
    state.resource.v.setFloat32(140,(slow ? .5 : 1)*acceleration,true);
   }
  }
  this.advanceResultGroups((held&0x4040)===0x4040?8:1);
 }
 private release(slot:number){
  const state=this.slots[slot];
  if(!state)return;
  this.slots[slot]=undefined;
  for(const resource of [state.resource,state.prepared]){
   if(!resource||this.ui.records[resource.id]!==resource)continue;
   if(resource===this.chapterResult?.bonus)resource.visible(false);
   else this.ui.release(resource.id);
  }
  const at=BASE+16*slot;
  this.globals.dword(at,0);this.globals.dword(at+4,0);this.globals.byte(at+12,0);
  if(isCutIn(state.id)){
   const g=this.globals;
   g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x8000000);
   if(state.pausedOneShot){
    if(state.pausedOneShot==='owned')this.cutIn!.pauseOneShot(false);
    g.dword(0x76075c,g.readDword(0x76075c)&~0x40000);
   }
  }
 }
 owns(slot:number){return !!this.slots[slot];}
 clear(){this.clearModal();for(let slot=0;slot<this.slots.length;slot++)this.release(slot);for(let slot=0;slot<this.resultGroups.length;slot++)this.releaseResultGroup(slot);}
}
