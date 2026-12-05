import type {LinInstruction} from '../formats/lin.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {nativeFlashResourcePath,type NativeUiResource,type NativeUiResources} from './native-ui-resource.ts';
import {initializeNativeResultFlash,initializeNativeResultRoseCutIn,nativeResultFlashRecipe,nativeResultRoseCutInFile,type NativeResultFlashLayer} from './native-result-flash.ts';

const BASE=0x76a0b8;
const KOREAN_SWAPS:Readonly<Record<number,readonly (readonly [number,number])[]>>={
 1:[[0,10],[1,11],[2,12]],9:[[14,22],[15,23]],14:[[11,18],[12,19]],
 16:[[13,29],[14,30],[15,31],[16,32],[17,33]],17:[[11,15]],20:[[6,9]],
 21:[[18,38],[19,39],[20,40],[21,41],[22,42],[25,43]],25:[[0,4]],
 28:[[0,4]],30:[[0,5]],39:[[16,31],[17,32],[18,33],[19,34],[20,35]],
 40:[[12,17],[3,18]],67:[[12,15]],77:[[1,8],[0,9]],78:[[0,4]],79:[[0,4]],
 80:[[0,7],[1,8]],82:[[6,10]],84:[[9,12]]
};
type FlashSlot<T>={id:number;resource?:NativeUiResource<T>;prepared?:NativeUiResource<T>;error?:unknown;pausedOneShot?:boolean;kotodamaUv?:readonly Uint8Array[]};
type CutInBindings={interruptWorldCamera:()=>void;pauseOneShot:(paused:boolean)=>void;playCue:(id:number)=>void;deviceMode?:()=>number};
type ResultMember<T>={role:NativeResultFlashLayer;file:string;prepared?:NativeUiResource<T>;resource?:NativeUiResource<T>;closing:number};
type ResultGroup<T>={tier:number;style:number;members:ResultMember<T>[];loading:boolean;error?:unknown};
type SongGauge<T>={pending?:Promise<void>;resource?:NativeUiResource<T>;variant:number};
export const NATIVE_SONG_GAUGE_FILE='act_song_gauge.pak';
const isCutIn=(id:number)=>id===1000||id===1001;
export const nativeKotodamaCutIn=(id:number)=>id>=1021&&id<=1028;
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
  if(id===1019)return 'result_bonus_window.pak';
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
 private kotodamaUv?:Promise<readonly Uint8Array[]>;
 private songGauge?:SongGauge<T>;
 constructor(ui:NativeUiResources<T>,globals:NativePlayerStartupGlobals,params:Uint8Array,exists:(path:string)=>Promise<boolean>,cutIn?:CutInBindings){
  this.ui=ui;this.globals=globals;this.table=new NativeLinFlashTable(params);this.exists=exists;this.cutIn=cutIn;
 }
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
    state.pausedOneShot=true;
    this.cutIn!.pauseOneShot(true);
    g.dword(0x76075c,g.readDword(0x76075c)|0x40000);
   }
  }
  this.globals.dword(at,1);
  this.globals.dword(at+8,id);
  void this.exists(nativeFlashResourcePath(file,28,3)).then(async localized=>{
   if(this.slots[slot]!==state)return;
   if(nativeKotodamaCutIn(id))state.kotodamaUv=await this.loadKotodamaUv();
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
 execute(command:LinInstruction){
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
   if(!this.globals.readDword(at+12,true))this.begin(slot,id);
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
  const held=this.globals.readWord(0x80352c)|this.globals.readWord(0x803536);
  let acceleration=(held&0x4040)===0x4040?8:1;
  for(const [slot,state] of this.slots.entries()){
   if(!state)continue;
   if(state.error){this.release(slot);throw Error('Native A86D0 flash preparation failed',{cause:state.error});}
   const at=BASE+16*slot;
   if(state.prepared){
    const record=state.prepared;
    state.resource=record;state.prepared=undefined;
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
    this.globals.dword(at,0);
    this.globals.dword(at+4,record.id);
    continue;
   }
   if(!state.resource)continue;
   const closing=this.globals.readDword(at+12,true)&255;
   if(closing){
    this.globals.byte(at+12,closing-1);
    if(closing===1)this.release(slot);
   }else{
    if(state.id===1000)acceleration=1;
    state.resource.v.setFloat32(140,(state.id===2?.5:1)*acceleration,true);
   }
  }
  this.advanceResultGroups((held&0x4040)===0x4040?8:1);
 }
 private release(slot:number){
  const state=this.slots[slot];
  if(!state)return;
  this.slots[slot]=undefined;
  for(const resource of [state.resource,state.prepared])
   if(resource&&this.ui.records[resource.id]===resource)this.ui.release(resource.id);
  const at=BASE+16*slot;
  this.globals.dword(at,0);this.globals.dword(at+4,0);this.globals.byte(at+12,0);
  if(isCutIn(state.id)){
   const g=this.globals;
   g.dword(0x7ebba0,g.readDword(0x7ebba0)&~0x8000000);
   if(state.pausedOneShot){
    this.cutIn!.pauseOneShot(false);
    g.dword(0x76075c,g.readDword(0x76075c)&~0x40000);
   }
  }
 }
 owns(slot:number){return !!this.slots[slot];}
 clear(){for(let slot=0;slot<this.slots.length;slot++)this.release(slot);for(let slot=0;slot<this.resultGroups.length;slot++)this.releaseResultGroup(slot);}
}
