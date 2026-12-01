import type {LinInstruction} from '../formats/lin.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {nativeFlashResourcePath,type NativeUiResource,type NativeUiResources} from './native-ui-resource.ts';

const BASE=0x76a0b8;
const KOREAN_SWAPS:Readonly<Record<number,readonly (readonly [number,number])[]>>={
 1:[[0,10],[1,11],[2,12]],9:[[14,22],[15,23]],14:[[11,18],[12,19]],
 16:[[13,29],[14,30],[15,31],[16,32],[17,33]],17:[[11,15]],20:[[6,9]],
 21:[[18,38],[19,39],[20,40],[21,41],[22,42],[25,43]],25:[[0,4]],
 28:[[0,4]],30:[[0,5]],39:[[16,31],[17,32],[18,33],[19,34],[20,35]],
 40:[[12,17],[3,18]],67:[[12,15]],77:[[1,8],[0,9]],78:[[0,4]],79:[[0,4]],
 80:[[0,7],[1,8]],82:[[6,10]],84:[[9,12]]
};
type FlashSlot<T>={id:number;resource?:NativeUiResource<T>;prepared?:NativeUiResource<T>;error?:unknown};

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
  if(id===1018)return 'result_mousou.pak';
  if(id===1019)return 'result_bonus_window.pak';
  if(id>=133)throw Error('Native A8D00 special flash entry unavailable: '+id);
  return this.name(id+1)+'.pak';
 }
 label(mode:number){return this.name(134+mode);}
}

/** 09C410/A8D00/A86D0 for ordinary PARAMS64 flash entries. The slot words
 * are the same ones examined by script skip and A3130. */
export class NativeLinFlash<T>{
 private readonly slots:(FlashSlot<T>|undefined)[]=Array(5);
 private readonly table:NativeLinFlashTable;
 private readonly ui:NativeUiResources<T>;
 private readonly globals:NativePlayerStartupGlobals;
 private readonly exists:(path:string)=>Promise<boolean>;
 constructor(ui:NativeUiResources<T>,globals:NativePlayerStartupGlobals,params:Uint8Array,exists:(path:string)=>Promise<boolean>){
  this.ui=ui;this.globals=globals;this.table=new NativeLinFlashTable(params);this.exists=exists;
 }
 private begin(slot:number,id:number){
  const file=this.table.file(id),at=BASE+16*slot,state:FlashSlot<T>={id};
  this.release(slot);
  this.slots[slot]=state;
  this.globals.dword(at,1);
  this.globals.dword(at+8,id);
  void this.exists(nativeFlashResourcePath(file,28,3)).then(localized=>{
   if(this.slots[slot]!==state)return;
   return this.ui.load(file,localized?28:27).then(handle=>{
    if(this.slots[slot]===state)state.prepared=this.ui.get(handle);
    else this.ui.release(handle);
   });
  }).catch(error=>{if(this.slots[slot]===state)state.error=error;});
 }
 execute(command:LinInstruction){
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
   if(record){record.bytes[4]=0;record.visible(false);this.globals.byte(at+12,5);}
   return {yield:false};
  }
  if(mode===104){record?.order(id);return {yield:false};}
  if(!record||state?.id!==id){
   if(!this.globals.readDword(at+12,true))this.begin(slot,id);
   return {yield:true,nextOffset:command.offset};
  }
  if(id===1018)record.order(800);
  record.v.setUint32(288,4103,true);
  record.seekLabel(this.table.label(mode));
  return {yield:false};
 }
 /** A86D0 publishes a finished request and advances a closing slot once per tick. */
 advance(){
  const held=this.globals.readWord(0x80352c)|this.globals.readWord(0x803536);
  const acceleration=(held&0x4040)===0x4040?8:1;
  for(const [slot,state] of this.slots.entries()){
   if(!state)continue;
   if(state.error)throw Error('Native A86D0 flash preparation failed',{cause:state.error});
   const at=BASE+16*slot;
   if(state.prepared){
    const record=state.prepared;
    state.resource=record;state.prepared=undefined;
    for(const [from,to] of KOREAN_SWAPS[state.id]??[])record.swapTextures(from,to);
    this.globals.dword(at,0);
    this.globals.dword(at+4,record.id);
    continue;
   }
   if(!state.resource)continue;
   const closing=this.globals.readDword(at+12,true)&255;
   if(closing){
    this.globals.byte(at+12,closing-1);
    if(closing===1)this.release(slot);
   }else state.resource.v.setFloat32(140,(state.id===2?.5:1)*acceleration,true);
  }
 }
 private release(slot:number){
  const state=this.slots[slot];
  if(!state)return;
  this.slots[slot]=undefined;
  for(const resource of [state.resource,state.prepared])
   if(resource&&this.ui.records[resource.id]===resource)this.ui.release(resource.id);
  const at=BASE+16*slot;
  this.globals.dword(at,0);this.globals.dword(at+4,0);this.globals.byte(at+12,0);
 }
 owns(slot:number){return !!this.slots[slot];}
 clear(){for(let slot=0;slot<this.slots.length;slot++)this.release(slot);}
}
