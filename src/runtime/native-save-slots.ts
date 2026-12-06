import {NativeLocalizedTextTable} from './scene-data.ts';
import {NATIVE_GAME_STATE_BYTES,type NativeGameState} from './native-game-state.ts';
import type {NativeUiGeometry,NativeUiResources,NativeUiTexture,PreparedUiTexture} from './native-ui-resource.ts';

const slotCount=30,visibleSlots=7;
export const NATIVE_SAVE_BACKGROUNDS=['data/_cg/save_bg0.btx','data/_cg/save_bg.btx'] as const;
export const NATIVE_SAVE_SLOT_CUES=[0,2,4,5] as const;

export type NativeSaveRecord={
 version:1;slot:number;created:number;title:string;detail:string;chapter:number;difficulty:number;
 storyVariant:number;playedHours:number;playedTicks:number;loadCount?:number;state:Uint8Array;
};
export type NativeSaveStore={list():Promise<NativeSaveRecord[]>;write(record:NativeSaveRecord):Promise<void>};

function validIndex(slot:number){return Number.isInteger(slot)&&slot>=0&&slot<slotCount;}

function validateRecord(record:NativeSaveRecord){
 if(record?.version!==1||!validIndex(record.slot)||!Number.isSafeInteger(record.created)||record.created<0||
    typeof record.title!=='string'||typeof record.detail!=='string'||record.title.length>256||record.detail.length>512||
    !Number.isInteger(record.chapter)||record.chapter<0||record.chapter>7||!Number.isInteger(record.difficulty)||record.difficulty<0||record.difficulty>2||
    !Number.isInteger(record.storyVariant)||record.storyVariant<0||record.storyVariant>255||
    !Number.isInteger(record.playedHours)||record.playedHours<0||record.playedHours>999||
    !Number.isInteger(record.playedTicks)||record.playedTicks<0||record.playedTicks>0x67b600||
    (record.loadCount!==undefined&&(!Number.isInteger(record.loadCount)||record.loadCount<0||record.loadCount>0xffffffff))||
    !(record.state instanceof Uint8Array)||record.state.byteLength!==NATIVE_GAME_STATE_BYTES)
  throw Error('Steam web save record is invalid');
}

/** Separate namespaces use the same slot numbers in compact and prepared mode. */
export function indexedNativeSaveStore(factory:IDBFactory,namespace:string):NativeSaveStore{
 async function transact<T>(mode:IDBTransactionMode,action:(store:IDBObjectStore)=>IDBRequest<T>):Promise<T>{
  const database=await new Promise<IDBDatabase>((resolve,reject)=>{
   const request=factory.open('udg-steam-saves',1);
   request.onupgradeneeded=()=>{request.result.createObjectStore('slots');};
   request.onerror=()=>reject(request.error);
   request.onsuccess=()=>resolve(request.result);
  });
  try{
   return await new Promise<T>((resolve,reject)=>{
    const tx=database.transaction('slots',mode),request=action(tx.objectStore('slots'));
    tx.oncomplete=()=>resolve(request.result);
    tx.onabort=()=>reject(tx.error??Error('Steam save transaction aborted'));
   });
  }finally{database.close();}
 }
 return {
  async list(){
   const records=await transact('readonly',store=>store.getAll(IDBKeyRange.bound([namespace,0],[namespace,slotCount-1])));
   for(const record of records)validateRecord(record);
   return records;
  },
  async write(record){
   validateRecord(record);
   await transact('readwrite',store=>store.put(record,[namespace,record.slot]));
  },
 };
}

type SaveFields={chapter:number;difficulty:number;storyVariant:number;playedHours:number;playedTicks:number;loadCount?:number;isSpecial:boolean};
type SaveDraft=Omit<NativeSaveRecord,'slot'|'created'>;
const twoDigits=(n:number)=>String(n).padStart(2,'0');
/** 098A90 uses STRINGS64 to describe the currently staged save. */
function captureNativeSave(game:NativeGameState,source:Uint8Array,language:number,fields:SaveFields):SaveDraft{
 const table=new NativeLocalizedTextTable(source),text=(id:number)=>{
  const value=table.read(id,language)??table.read(id,0);
  if(value===null)throw Error(`Native 098A90 STRINGS64 row ${id} is missing`);
  return value;
 };
 const {chapter,difficulty,storyVariant,playedHours,playedTicks,loadCount,isSpecial}=fields;
 const label=game.gameFlags.flags&0x40?31:chapter===0?26:chapter===6?27:20+chapter;
 const time:Record<string,string>={'①':String(playedHours),'②':twoDigits(Math.floor(playedTicks/115200)),'③':twoDigits(Math.floor(playedTicks%115200/1920))};
 const detail=[text(28).replace(/①/g,String(game.medalBalance)),text(29).replace(/[①②③]/g,key=>time[key]),`${text(30)} ${game.bytes[12]}`].join('\n');
 game.snapshot();
 return {version:1,title:(isSpecial?text(32):'')+text(label),detail,chapter,difficulty,storyVariant,playedHours,playedTicks,loadCount,state:game.bytes.slice()};
}

export function restoreNativeSave(game:NativeGameState,record:NativeSaveRecord){
 validateRecord(record);
 game.bytes.set(record.state);game.checkpoint.set(record.state);
 game.nativeBoot.modeByte=record.chapter;game.nativeBoot.auxiliaryByte=record.storyVariant;
 return {difficulty:record.difficulty,playedHours:record.playedHours,playedTicks:record.playedTicks};
}

type SlotInput={up?:boolean;down?:boolean;confirm?:boolean;cancel?:boolean};
type LoadCallbacks={selected:(record:NativeSaveRecord)=>void;cancelled:()=>void};
type SlotText={sourceText:string;x:number;y:number;bucket:4120;baseRule:1;nativeShadow:true;scale:readonly [number,number]};
type SlotBindings<T>={
 store:NativeSaveStore;readStrings:()=>Promise<Uint8Array>;texture:(path:string)=>Promise<PreparedUiTexture<T>>;
 fields:()=>SaveFields;pause:()=>()=>void;visible:(active:boolean)=>void;cue:(id:number)=>void;now?:()=>number;
};
type Operation<T>={
 phase:'preparing'|'selecting'|'writing'|'retiring';records:Map<number,NativeSaveRecord>;selected:number;first:number;
 frames:number;texture?:NativeUiTexture<T>;draft?:SaveDraft;releasePause:()=>void;error?:{cause:unknown};
 load?:LoadCallbacks;complete?:()=>void;
};

/** 098480(0), 09B620 and 09B810. All pending writes hold the save pause. */
export class NativeSaveSlots<T>{
 private readonly ui:NativeUiResources<T>;
 private readonly game:NativeGameState;
 private readonly language:number;
 private readonly b:SlotBindings<T>;
 private state?:Operation<T>;
 private pending?:Promise<void>;
 constructor(ui:NativeUiResources<T>,game:NativeGameState,language:number,bindings:SlotBindings<T>){
  this.ui=ui;this.game=game;this.language=language;this.b=bindings;
 }
 get active(){return !!this.state;}
 get status(){const s=this.state;return s?{phase:s.phase,selected:s.selected,first:s.first,...(s.load?{loading:true}:undefined)}:null;}
 settled(){return this.pending;}
 open(mapAlreadyHidden:boolean){this.begin(mapAlreadyHidden);}
 openLoad(load:LoadCallbacks){this.begin(true,load);}
 private begin(mapAlreadyHidden:boolean,load?:LoadCallbacks){
  if(this.state||this.pending)throw Error('Native 098480 save slot owner busy');
  const s:Operation<T>={phase:'preparing',records:new Map(),selected:0,first:0,frames:0,releasePause:this.b.pause(),load};
  this.state=s;
  this.track(s,this.prepare(s,mapAlreadyHidden));
 }
 private track(s:Operation<T>,job:Promise<void>){
  this.pending=job.catch(cause=>{if(this.state===s)s.error={cause};}).finally(()=>{this.pending=undefined;});
 }
 private async prepare(s:Operation<T>,mapAlreadyHidden:boolean){
  const [records,strings]=await Promise.all([this.b.store.list(),s.load?undefined:this.b.readStrings()]);
  if(this.state!==s)return;
  if(!mapAlreadyHidden){
   const path=NATIVE_SAVE_BACKGROUNDS[this.b.fields().chapter?1:0];
   const id=await this.ui.loadResolvedTexture(path,()=>this.b.texture(path),true);
   if(this.state!==s){if(this.ui.textures.has(id))this.ui.releaseTexture(id);return;}
   s.texture=this.ui.textures.get(id);
  }
  let newest=-1;
  for(const record of [...records].sort((a,b)=>a.slot-b.slot)){
   validateRecord(record);s.records.set(record.slot,record);
   if(record.created>newest){newest=record.created;s.selected=record.slot;}
  }
  s.first=Math.min(slotCount-visibleSlots,Math.max(0,s.selected-5));
  if(strings)s.draft=captureNativeSave(this.game,strings,this.language,this.b.fields());
  s.phase='selecting';this.b.visible(true);
 }
 tick(input:SlotInput){
  const s=this.state;
  if(!s)return;
  if(s.error){const {cause}=s.error;this.dispose();throw Error('Native 09B810 save slot operation failed',{cause});}
  if(s.phase==='retiring'){
   if(s.frames>0)s.frames--;
   else{this.dispose();s.complete?.();}
  }
  if(s.phase!=='selecting')return;
  const selection=Math.min(slotCount-1,Math.max(0,s.selected+(input.up?-1:input.down?1:0)));
  if(selection!==s.selected){
   s.selected=selection;s.first=Math.min(selection,Math.max(s.first,selection-visibleSlots+1));
   this.b.cue(5);
  }
  if(input.confirm){
   if(s.load){
    const record=s.records.get(s.selected);
    if(!record){this.b.cue(0);return;}
    const {selected}=s.load;
    this.b.cue(2);s.complete=()=>selected(record);this.retire(s);return;
   }
   if(!s.draft)throw Error('Native 09B620 staged save unavailable');
   this.b.cue(2);s.phase='writing';
   const record={...s.draft,slot:s.selected,created:this.b.now?.()??Date.now()};
   this.track(s,this.b.store.write(record).then(()=>{if(this.state===s)this.retire(s);}));
  }else if(input.cancel){this.b.cue(4);s.complete=s.load?.cancelled;this.retire(s);}
 }
 private retire(s:Operation<T>){s.phase='retiring';s.frames=4;this.b.visible(false);}
 private get presented(){const s=this.state;return s&&(s.phase==='selecting'||s.phase==='writing')?s:undefined;}
 work():NativeUiGeometry<T>[]{
  const s=this.presented;
  if(!s)return [];
  const rectangle=(x:number,y:number,w:number,h:number)=>[x,y,x+w,y,x,y+h,x+w,y+h];
  const uv=[0,0,1,0,0,1,1,1];
  const rows:NativeUiGeometry<T>[]=Array.from({length:visibleSlots},(_,i)=>({
   texture:null,bucket:4119,order:i,positions:rectangle(88,65+68*i,778,57),uvs:uv,
   color:i+s.first===s.selected?[0,.625,0,.75]:[.375,.375,.375,.75],
  }));
  if(s.texture)rows.unshift({texture:s.texture,bucket:4118,order:0,positions:rectangle(0,0,960,544),uvs:uv,color:[.5,.5,.5,1]});
  return rows;
 }
 text():SlotText[]{
  const s=this.presented;
  if(!s)return [];
  const out:SlotText[]=[];
  const push=(sourceText:string,x:number,y:number,w:number,h:number)=>out.push({sourceText,x,y,bucket:4120,baseRule:1,nativeShadow:true,scale:[w,h]});
  push(s.load?'LOAD':'SAVE',440,24,1,1);
  for(let i=0;i<visibleSlots;i++){
   const slot=s.first+i,n=slot+1,y=83+68*i,saved=s.records.get(slot);
   push(String(n),n<10?96:90,y,.4,.6);
   if(saved){
    const d=new Date(saved.created);
    push(`${d.getFullYear()}/${d.getMonth()+1}/${d.getDate()} ${d.getHours()}:${twoDigits(d.getMinutes())}:${twoDigits(d.getSeconds())}`,200,y-12,.6,.7);
    push(saved.title,200,y+13,.6,.7);
    push(saved.detail,450,y-16,.6,.6);
   }else push(`Unused slot ${n}`,200,y-2,.6,.7);
  }
  return out;
 }
 dispose(){
  const s=this.state;
  if(!s)return;
  this.state=undefined;
  if(s.phase==='selecting'||s.phase==='writing')this.b.visible(false);
  try{if(s.texture&&this.ui.textures.get(s.texture.slot)===s.texture)this.ui.releaseTexture(s.texture.slot);}
  finally{s.releasePause();}
 }
}
