import {decodeLin,decodeLinInstructionAt,decodeLinInstructions,readLinArgumentBlock,type LinInstruction} from '../formats/lin.ts';
import {unwrapDr} from '../formats/dr.ts';
import {nativeUiPak} from './dialogue-window.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import type {NativeArchivePlacementOpcode,NativeGameState} from './native-game-state.ts';
import {NativeLocalizedTextTable} from './scene-data.ts';
import {nativeUiResourcePath,type NativeUiGeometry,type NativeUiResource,type NativeUiResources,type NativeUiTexture,type PreparedUiTexture} from './native-ui-resource.ts';

type NativeTextArchive=0x7046|0x7048;
type NativeImageArchive=0x7047|0x7049;
export const isNativeImageArchive=(opcode:NativeArchivePlacementOpcode):opcode is NativeImageArchive=>opcode===0x7047||opcode===0x7049;
export const NATIVE_ARCHIVE_READER_CUES=[4,7,23] as const;
export const NATIVE_ARCHIVE_READER_DATA=['data/_flash/file_icon_uv.bnu','data/_flash/menu_file.bnl','data/_dat/flashTexUV64.bnd'] as const;
export const NATIVE_KILL_LIST_CUES=[0,2,4,5] as const;
const killListMovies=[['menu_bg.pak',28],['menu_file.pak',28],['menu_scr.pak',27],['file_kill.pak',27],['file_btnavi.pak',28]] as const;
const pictureNavigation='file_btnavi.pak';
export function nativeArchiveNavigationFiles(language:number){
 return {
  movie:nativeUiResourcePath(pictureNavigation,28,language),
  textUv:nativeUiResourcePath('navi_tx_uv.bnu',28,language),
  buttonUv:nativeUiResourcePath('bt_ico_uv_pc.bnu',27,language),
 };
}
export function nativeKillListFiles(language:number){
 const files=nativeArchiveReaderFiles(0x7047,language),nav=nativeArchiveNavigationFiles(language);
 return [files.catalog,nav.textUv,nav.buttonUv,...NATIVE_ARCHIVE_READER_DATA,'data/_dat/strings64.bnd',
  ...killListMovies.map(([name,kind])=>nativeUiResourcePath(name,kind,language))];
}
const fileImages=[
 'hunt_00','mag_00','mag_01','mag_02','mag2_00','memo_00','memo_01','memo_02','memo2_00','memo2_01','memo2_02',
 'memo3_00','memo3_01','memo3_02','memo3_03','memo3_04','memo3_05','memo3_06','memo3_07','note_00','note_01','note_02','raku_00',
] as const; // Steam 3023A0.

export function nativeArchiveReaderFiles(opcode:NativeArchivePlacementOpcode,language:number){
 const name=(['memo','kill','book','ehon'] as const)[opcode-0x7046];
 return {
  catalog:isNativeImageArchive(opcode)?nativeUiResourcePath('file_img_'+name+'.pak',23,language)
   :'data/_scr/'+['jp','en','ch','ha'][language]+'/'+(opcode===0x7046?'file_scrapnote.pak':'file_book.pak'),
  background:nativeUiResourcePath('menu_bg.pak',28,language),
  movie:'file_'+name+'.pak',
 };
}

type Page={text:string;blankLines:number;centered:boolean};
type Entry={title:string;pages:Page[];image:string};

/** CBD20/CBA50 read a PAK member as LIN, then A4430 selects work14's
 * two authored text sections. No world command runs while reading a page. */
export function readNativeArchiveEntry(source:Uint8Array,opcode:NativeTextArchive,id:number,language:number):Entry{
 const view=new DataView(source.buffer,source.byteOffset,source.byteLength),count=view.getUint32(0,true);
 if(count!==(opcode===0x7046?69:23)||!Number.isInteger(id)||id<0||id>=count)
  throw Error('Native 0793D0 archive member unavailable');
 const start=view.getUint32(4+4*id,true),end=id+1<count?view.getUint32(8+4*id,true):source.length;
 if(start<4+4*count||end<=start||end>source.length)throw Error('Native 079450 archive member range invalid');
 const file=decodeLin(source.subarray(start,end)),instructions=decodeLinInstructions(file);
 const select=instructions.find(c=>c.opcode===0x7036);
 if(!select||select.operands[0]!==0||select.operands[1]!==14)throw Error('Native A4380 archive text selector unavailable');
 const {jump,label}=readLinArgumentBlock(file,select),pages:Page[]=[];
 let mode=-1,title:string|undefined,blankLines=0,centered=false;
 for(let at=jump.nextOffset;at<label.offset;){
  const row=decodeLinInstructionAt(file,at),p=row.operands,word=p[0]*256+p[1];
  at=row.nextOffset;
  if(row.opcode===0x7037){mode=word;continue;}
  if(row.opcode===0x7011||row.opcode===0x700c)continue;
  if(row.opcode===0x7030&&word===0x4e){if(!p[3]||language!==1)blankLines++;continue;}
  if(row.opcode===0x7030&&word===0x4d){centered=true;continue;}
  if(row.opcode!==0x7001||!(mode===0||mode===1))throw Error('Native A4430 unsupported archive text instruction');
  const authored=file.texts[word];
  if(!authored)throw Error('Native A4430 archive text is missing');
  const text=authored.replace(/\r?\n$/,'');
  if(mode===0)title=text;
  else pages.push({text,blankLines,centered});
  blankLines=0;centered=false;
 }
 if(!title||!pages.length||pages.length>(opcode===0x7046?8:4))throw Error('Native archive page count unavailable');
 let image:string;
 if(opcode===0x7046){
  const assignment=instructions.find(c=>c.offset<select.offset&&c.opcode===0x701a&&c.operands[0]===31&&c.operands[1]===0);
  if(!assignment)throw Error('Native CAF80 archive image index unavailable');
  const stem=fileImages[assignment.operands[2]*256+assignment.operands[3]];
  if(!stem)throw Error('Native CAF80 archive image outside table');
  image='file_img_'+stem+'.btx';
 }else image='file_img_book_'+String(id).padStart(2,'0')+'.btx';
 return {title,pages,image:nativeUiResourcePath(image,23,language)};
}

/** CAD40/CAE60 feed CC020/CC150 one decoded 0793D0 member per view. */
export function readNativeArchiveIllustration(source:Uint8Array,opcode:NativeImageArchive,id:number):Uint8Array{
 const members=nativeUiPak(unwrapDr(source,8*1024*1024));
 if(members.length!==(opcode===0x7047?14:10)||!Number.isInteger(id)||!members[id]?.length)
  throw Error('Native archive illustration member unavailable');
 return members[id];
}

type Anchor={name:string;rule:number;width:number};
type ReaderText={sourceText:string;x:number;y:number;bucket:number;baseRule:number;centerLines?:number;leadingLines?:number;lineGap?:number;width?:number;alignment?:number;opacity?:number};
type ReaderInput={confirm:boolean;cancel:boolean;direction:number;up?:boolean;down?:boolean;upHeld?:boolean;downHeld?:boolean};
type ReaderAssets<T>={records:NativeUiResource<T>[];image?:NativeUiTexture<T>;entry?:Entry;anchors?:[Anchor,Anchor];arrows?:[number,number][]};
type ReaderSession<T>={opcode:NativeArchivePlacementOpcode;phase:'loading'|'reading'|'turn-out'|'turn-in'|'closing'|'release';assets:ReaderAssets<T>;page:number;direction:number;delay:number;failure?:{cause:unknown};open:boolean};
type ReaderBindings<T>={
 read:(path:string)=>Promise<Uint8Array>;texture:(path:string)=>Promise<PreparedUiTexture<T>>;
 packedTexture:(source:Uint8Array)=>Promise<PreparedUiTexture<T>>;
 fade:FadeState;palette:Uint32Array;device:()=>number;
 enter:()=>()=>void;acquire:(opcode:NativeArchivePlacementOpcode,id:number)=>void;
 closeEntry:(opcode:NativeArchivePlacementOpcode)=>void;cue:(id:number)=>void;
 selectionPhase?:(value:2|5|null)=>void;
};
type Selection<T>={
 phase:'loading'|'intro'|'select'|'closing'|'retiring'|'reset'|'release';assets:ReaderAssets<T>;slot:number;ids:number[];titles:string[];
 cursor:number;scroll:number;alpha:number;delay:number;heldDirection:number;repeatTicks:number;
 icons?:DataView;layout?:DataView;anchors:Anchor[];categoryFlags:boolean[];illustrations?:Uint8Array[];
 loadingImage:boolean;retired:{texture:NativeUiTexture<T>;ticks:number}[];failure?:{cause:unknown};
};
const suffix=(i:number)=>String(i).padStart(3,'0');

/** C64D0/C8D00/C7A60 use the common LLFS bank, page text anchors and
 * A3DB0 script barrier. The owner holds the PAK and separate image leases. */
export class NativeArchiveReader<T>{
 private ui:NativeUiResources<T>;private game:NativeGameState;private language:number;private bindings:ReaderBindings<T>;
 private active?:ReaderSession<T>;
 private selection?:Selection<T>;
 private held=false;
 private restore?:()=>void;
 private jobs=new Set<Promise<void>>();
 private data=new Map<string,Promise<Uint8Array>>();
 constructor(ui:NativeUiResources<T>,game:NativeGameState,language:number,bindings:ReaderBindings<T>){
  this.ui=ui;this.game=game;this.language=language;this.bindings=bindings;
 }
 get pending(){return !!(this.active||this.selection);}
 get blocksDispatch(){return this.pending||this.held;}
 get page(){return this.active?.page;}
 private get records(){return this.selection?.assets.records??this.active?.assets.records??[];}
 settled(){return Promise.all([...this.jobs]);}
 /** The EV presentation only advances explicit owners. Ordinary phase 5
  * already visits these same records in its shared display passes. */
 advanceEventUi(){for(const record of this.records)this.ui.advanceOwnedResource(record.id);}
 eventWork(){
  const work:NativeUiGeometry<T>[]=[];
  for(const record of this.records)record.appendQuadWork(work,this.ui.textures);
  return work;
 }
 start(opcode:NativeArchivePlacementOpcode,id:number){
  if(this.pending)throw Error('Native C5F70 archive reader already active');
  if(this.game.hasArchiveEntry(opcode,id))return;
  this.restore=this.bindings.enter();
  this.bindings.acquire(opcode,id);
  const active:ReaderSession<T>={opcode,phase:'loading',assets:{records:[]},page:0,direction:0,delay:0,open:false};
  this.active=active;
  this.track(this.load(active,opcode,id).catch(cause=>{if(this.active===active)active.failure={cause};}));
 }
 private track(job:Promise<void>){
  this.jobs.add(job);void job.then(()=>this.jobs.delete(job));
 }
 /** B1B60 type 6 opens the same archive owner and writes work only on confirm/cancel. */
 execute(command:LinInstruction){
  const p=command.operands;
  if(command.opcode!==0x7030||p[0]!==0||p[1]!==0x26||p[2]!==0||p[3]!==2)return;
  const slot=p[4]*256+p[5];
  if(slot>=this.game.work.length||this.pending)throw Error('Native B1B60 archive selection owner or work unavailable');
  const ids=Array.from({length:14},(_,id)=>id).filter(id=>this.game.killListStatus(id).acquired);
  if(!ids.length)throw Error('Native C9550 needs at least one acquired kill list');
  const selection:Selection<T>={phase:'loading',assets:{records:[]},slot,ids,titles:[],cursor:0,scroll:0,
   alpha:0,delay:0,heldDirection:0,repeatTicks:0,anchors:[],categoryFlags:[],loadingImage:false,retired:[]};
  this.restore=this.bindings.enter();this.selection=selection;
  this.track(this.loadSelection(selection).catch(cause=>{if(this.selection===selection)selection.failure={cause};}));
  return {yield:true};
 }
 private read(path:string){
  let pending=this.data.get(path);
  if(!pending){
   pending=this.bindings.read(path).catch(error=>{this.data.delete(path);throw error;});
   this.data.set(path,pending);
  }
  return pending;
 }
 private async loadSelection(selection:Selection<T>){
  const [catalog,navText,navButton,icons,layout,flash,strings]=await Promise.all(nativeKillListFiles(this.language).slice(0,7).map(path=>this.read(path)));
  if(this.selection!==selection)return;
  const titles=new NativeLocalizedTextTable(strings);
  selection.titles=selection.ids.map(id=>{
   const title=titles.read(324+id,this.language)??titles.read(324+id,0);
   if(title===null)throw Error('Native C64D0 kill list title unavailable');
   return title.replace(/\r?\n/g,' ');
  });
  selection.categoryFlags=[...([0x7046,0x7047,0x7048,0x7049] as const).map((opcode,i)=>
   Array.from({length:[69,14,23,10][i]},(_,id)=>id).some(id=>this.game.hasArchiveEntry(opcode,id))),!!(this.game.flags[32]&0x1ffffff)];
  selection.icons=new DataView(icons.buffer,icons.byteOffset,icons.byteLength);
  selection.layout=new DataView(layout.buffer,layout.byteOffset,layout.byteLength);
  if(icons.length<384||layout.length<46||navText.length<84||navButton.length<164)throw Error('Native CC4B0 archive UI table truncated');
  const table=new DataView(flash.buffer,flash.byteOffset,flash.byteLength),base=Number(table.getBigUint64(56,true));
  selection.anchors=Array.from({length:8},(_,i)=>{
   const at=base+3864+24*i,start=Number(table.getBigUint64(at,true)),end=flash.indexOf(0,start);
   if(start<=0||end<=start||end-start>64)throw Error('Native C5D80 archive row anchor unavailable');
   return {name:new TextDecoder('ascii',{fatal:true}).decode(flash.subarray(start,end)),rule:table.getInt32(at+8,true),width:table.getInt32(at+16,true)};
  });
  selection.illustrations=nativeUiPak(unwrapDr(catalog,8*1024*1024));
  if(selection.illustrations.length!==14)throw Error('Native CAD40 kill list illustration catalog unavailable');
  const {records}=selection.assets;
  for(const [name,kind] of killListMovies){
   const record=this.ui.get(await this.ui.load(name,kind));
   if(this.selection!==selection){this.ui.release(record.id);return;}
   record.visible(false);records.push(record);
  }
  const [background,menu,scroll,paper,nav]=records,device=this.bindings.device();
  if(device===1||device===2){background.swapTextures(3,device===1?6:7);nav.swapTextures(2,device===1?3:4);}
  [0,25,110,300,400].forEach((order,i)=>records[i].order(order));
  scroll.seekLabel('fl_in');scroll.visible(true);
  const icon=menu.textureSlot(3),fresh=menu.textureSlot(4),uv=(name:string,row:number)=>{
   menu.texture(name,icon);menu.uv(name,selection.icons!.getUint16(16*row,true),selection.icons!.getUint16(16*row+2,true));
  };
  for(let i=0;i<5;i++){
   const id=suffix(i),name='p_file_icon_l_'+id;
   uv(name,19+i);if(!selection.categoryFlags[i])menu.color(name,64,64,64);
   menu.visibleName('p_cursor_category_off_'+id,false);menu.visibleName('p_cursor_category_on_'+id,false);
  }
  uv('p_menu_arrow_l',17);uv('p_menu_arrow_r',18);
  menu.visibleName('p_menu_arrow_l',false);menu.visibleName('p_menu_arrow_r',false);
  for(let i=0;i<8;i++){
   const id=suffix(i);
   menu.texture('p_file_icon_s_new_'+id,icon);menu.uv('p_file_icon_s_new_'+id,selection.icons.getUint16(256,true),selection.icons.getUint16(258,true));
   menu.texture('p_file_icon_s_'+id,icon);
  }
  menu.texture('p_file_tx_dammy',fresh);
  const button=new DataView(navButton.buffer,navButton.byteOffset,navButton.byteLength),text=new DataView(navText.buffer,navText.byteOffset,navText.byteLength);
  for(const [name,atlas,d,at] of [['i_bt_cross',2,button,64],['i_bt_circle',2,button,96],['i_bt_akey',2,button,160],
   ['i_navi_tx_000',1,text,0],['i_navi_tx_003',1,text,48],['i_navi_tx_012',1,text,80]] as const){
   nav.texture(name,nav.textureSlot(atlas));nav.uv(name,d.getUint16(at,true),d.getUint16(at+2,true));
  }
  for(const name of ['i_navi_tx_001','i_navi_tx_011'])nav.visibleName(name,false);
  for(const name of ['i_bt_cross','i_bt_circle','i_bt_akey','i_navi_tx_000','i_navi_tx_003','i_navi_tx_012'])nav.visibleName(name,true);
  for(const name of ['p_menu_arrow_pnk_l','p_menu_arrow_pnk_r'])paper.visibleName(name,false);
  background.seekLabel('fl_in');menu.seekLabel('fl_in');background.visible(true);menu.visible(true);
  this.layoutSelection(selection);
  this.bindings.selectionPhase?.(2);
  if(this.bindings.fade.worldFlags&0x800000)startFadeFromColor(this.bindings.fade,30,0,this.bindings.palette);
  selection.phase='intro';
 }
 private layoutSelection(selection:Selection<T>){
  const [,menu,scroll]=selection.assets.records,{ids,cursor,icons,layout}=selection;
  for(let row=0;row<8;row++){
   const id=ids[row+selection.scroll],suffixId=suffix(row),visible=id!==undefined;
   const {selected,unread}=visible?this.game.killListStatus(id):{selected:false,unread:false};
   const name='p_file_icon_s_'+suffixId;
   menu.visibleName('p_cursor_list_'+suffixId,visible&&row===cursor&&selection.phase==='select');
   menu.visibleName('p_file_icon_s_new_'+suffixId,unread);
   menu.visibleName(name,visible&&!unread);
   if(visible&&!unread){const at=16*(selected?4:3);menu.uv(name,icons!.getUint16(at,true),icons!.getUint16(at+2,true));}
  }
  const half=Math.trunc(layout!.getInt16(28,true)/2),top=half+layout!.getInt16(16,true),bottom=half+layout!.getInt16(44,true);
  const scrolling=ids.length>8&&selection.phase==='select';
  scroll.v.setFloat32(60,scrolling?layout!.getInt16(14,true)+Math.trunc(layout!.getInt16(26,true)/2):0,true);
  scroll.v.setFloat32(64,scrolling?top+(bottom-top)*selection.scroll/(ids.length-8):1000,true);
 }
 private loadSelectionImage(selection:Selection<T>,opening=false){
  const [, , ,paper,nav]=selection.assets.records,id=selection.ids[selection.scroll+selection.cursor];
  const catalog=nativeArchiveReaderFiles(0x7047,this.language).catalog;
  selection.loadingImage=true;
  const job=(async()=>{
   const slot=await this.ui.loadResolvedTexture(catalog+'#'+id,()=>this.bindings.packedTexture(selection.illustrations![id]));
   const texture=this.ui.textures.get(slot);
   if(!texture)throw Error('Native CC020 kill list illustration lease unavailable');
   if(this.selection!==selection){this.ui.releaseTexture(slot);return;}
   if(selection.assets.image)selection.retired.push({texture:selection.assets.image,ticks:5});
   selection.assets.image=texture;
   paper.texture('p_file_img_kill',slot);
   if(opening){paper.seekLabel('fl_in');paper.visible(true);nav.seekLabel('fl_in_2');nav.visible(true);}
   selection.loadingImage=false;
  })().catch(cause=>{if(this.selection===selection)selection.failure={cause};});
  this.track(job);
 }
 private async load(active:ReaderSession<T>,opcode:NativeArchivePlacementOpcode,id:number){
  if(isNativeImageArchive(opcode)){await this.loadIllustration(active,opcode,id);return;}
  const files=nativeArchiveReaderFiles(opcode,this.language),assets=active.assets;
  const [source,uv,layout,flash]=await Promise.all([files.catalog,...NATIVE_ARCHIVE_READER_DATA].map(path=>this.read(path)));
  if(this.active!==active)return;
  const entry=readNativeArchiveEntry(source,opcode,id,this.language);
  if(layout.length<42||uv.length<404)throw Error('Native C6220 archive UI layout unavailable');
  const v=new DataView(uv.buffer,uv.byteOffset,uv.byteLength);
  assets.arrows=[384,400].map(at=>[v.getUint16(at,true),v.getUint16(at+2,true)]);
  const table=new DataView(flash.buffer,flash.byteOffset,flash.byteLength),base=Number(table.getBigUint64(56,true));
  const utf8=new TextDecoder('ascii',{fatal:true});
  const row=opcode===0x7046?4056:4104;
  assets.anchors=[row,row+24].map(offset=>{
   const at=base+offset,pointer=Number(table.getBigUint64(at,true)),end=flash.indexOf(0,pointer);
   if(pointer<=0||end<=pointer||end-pointer>64)throw Error('Native C7610 archive anchor name unavailable');
   return {name:utf8.decode(flash.subarray(pointer,end)),rule:table.getInt32(at+8,true),width:table.getInt32(at+16,true)};
  }) as [Anchor,Anchor];
  try{
   for(const [name,kind] of [['menu_bg.pak',28],[files.movie,27]] as const){
    const record=this.ui.get(await this.ui.load(name,kind));
    assets.records.push(record);record.visible(false);
    if(this.active!==active)return;
   }
   const slot=await this.ui.loadResolvedTexture(entry.image,()=>this.bindings.texture(entry.image),true);
   assets.image=this.ui.textures.get(slot);
   if(!assets.image)throw Error('Native CAF80 archive image lease unavailable');
   if(this.active!==active)return;
   const [background,paper]=assets.records;
   background.order(0);paper.order(300);
   paper.texture(opcode===0x7046?'p_file_img_memo':'p_file_img_book',slot);
   for(const [i,name] of ['p_menu_arrow_pnk_l','p_menu_arrow_pnk_r'].entries()){
    paper.texture(name,paper.textureSlot(0));paper.uv(name,...assets.arrows[i]);
   }
   assets.entry=entry;
   active.phase='reading';
   active.open=true;
   this.hideArrows(active);
   background.seekLabel('fl_in');background.visible(true);
   paper.seekLabel('fl_in');paper.visible(true);
  }finally{if(this.active!==active)this.release(assets);}
 }
 private async loadIllustration(active:ReaderSession<T>,opcode:NativeImageArchive,id:number){
  const assets=active.assets,files=nativeArchiveReaderFiles(opcode,this.language),navigation=nativeArchiveNavigationFiles(this.language);
  const [source,textUv,buttonUv]=await Promise.all([
   this.bindings.read(files.catalog),this.read(navigation.textUv),this.read(navigation.buttonUv),
  ]);
  if(this.active!==active)return;
  const picture=readNativeArchiveIllustration(source,opcode,id);
  const text=new DataView(textUv.buffer,textUv.byteOffset,textUv.byteLength);
  const button=new DataView(buttonUv.buffer,buttonUv.byteOffset,buttonUv.byteLength);
  if(text.byteLength<132||button.byteLength<68)throw Error('Native CA660 navigation UV unavailable');
  try{
   for(const [name,kind] of [['menu_bg.pak',28],[files.movie,27],[pictureNavigation,28]] as const){
    const record=this.ui.get(await this.ui.load(name,kind));
    assets.records.push(record);record.visible(false);
    if(this.active!==active)return;
   }
   const slot=await this.ui.loadResolvedTexture(files.catalog+'#'+id,()=>this.bindings.packedTexture(picture));
   assets.image=this.ui.textures.get(slot);
   if(!assets.image)throw Error('Native archive illustration lease unavailable');
   if(this.active!==active)return;
   const [background,paper,nav]=assets.records,device=this.bindings.device();
   if(device===1||device===2){
    background.swapTextures(3,device===1?6:7);
    nav.swapTextures(2,device===1?3:4);
   }
   background.order(0);paper.order(300);nav.order(400);
   paper.texture(opcode===0x7047?'p_file_img_kill':'p_file_img_ehon',slot);
   paper.visibleName('p_menu_arrow_pnk_l',false);
   paper.visibleName('p_menu_arrow_pnk_r',false);
   for(const name of ['i_bt_circle','i_bt_akey','i_navi_tx_000','i_navi_tx_001','i_navi_tx_011'])nav.visibleName(name,false);
   for(const [name,index,uv,at] of [['i_bt_cross',2,button,64],['i_navi_tx_003',1,text,128],['i_navi_tx_012',1,text,80]] as const){
    nav.texture(name,nav.textureSlot(index));
    nav.uv(name,uv.getUint16(at,true),uv.getUint16(at+2,true));
    nav.visibleName(name,true);
   }
   background.seekLabel('fl_in');background.visible(true);
   paper.seekLabel('fl_wait_l');paper.visible(true);
   nav.seekLabel('fl_ok_3');nav.visible(true);
   active.open=true;active.phase='reading';
  }finally{if(this.active!==active)this.release(assets);}
 }
 private hideArrows(active:ReaderSession<T>){
  const {page,assets}=active;
  assets.records[1].visibleName('p_menu_arrow_pnk_l',page>0);
  assets.records[1].visibleName('p_menu_arrow_pnk_r',page+1<assets.entry!.pages.length);
 }
 advance(input:()=>ReaderInput,delta=32){
  const active=this.active;
  this.held=this.pending;
  const selection=this.selection;
  if(selection){this.advanceSelection(selection,input,delta);return;}
  if(!active)return;
  if(active.failure){this.clear();throw Error('Native C6220 archive preparation failed',active.failure);}
  if(active.phase==='loading')return;
  if(isNativeImageArchive(active.opcode)){this.advanceIllustration(active,input);return;}
  const [background,paper]=active.assets.records;
  if(active.phase==='release'){
   if(--active.delay<=0){this.bindings.closeEntry(active.opcode);this.clear();this.held=true;}
   return;
  }
  if(active.phase!=='reading'&&!paper.bytes[6])return;
  if(active.phase==='turn-out'){
   active.page+=active.direction;
   paper.seekLabel(active.direction>0?'fl_scr_r_in':'fl_scr_l_in');
   active.phase='turn-in';
  }else if(active.phase==='turn-in'){
   paper.seekLabel('fl_wait');this.hideArrows(active);active.phase='reading';
  }else if(active.phase==='closing'){
   paper.visible(false);background.visible(false);
   active.phase='release';active.delay=5;
  }else{
   const edge=input(),pages=active.assets.entry!.pages.length;
   const step=edge.direction<0?-1:edge.direction>0||edge.confirm?1:0,next=active.page+step;
   if(edge.cancel||edge.confirm&&active.page===pages-1){
    this.bindings.cue(4);active.phase='closing';
    paper.seekLabel('fl_out');background.seekLabel('fl_out');
   }else if(step&&next>=0&&next<pages){
    this.bindings.cue(7);active.phase='turn-out';active.direction=step;
    paper.seekLabel(step>0?'fl_scr_r_out':'fl_scr_l_out');
   }
  }
 }
 private advanceSelection(s:Selection<T>,input:()=>ReaderInput,delta:number){
  if(s.failure){this.clear();throw Error('Native C6220 kill list preparation failed',s.failure);}
  if(s.phase==='loading')return;
  s.retired=s.retired.filter(entry=>{
   if(--entry.ticks>0)return true;
   this.releaseImage(entry.texture);return false;
  });
  const {fade,palette}=this.bindings,[background,menu]=s.assets.records;
  if(s.phase==='intro'){
   if(s.alpha<4096){s.alpha=Math.min(4096,s.alpha+4*delta);return;}
   if(!menu.bytes[6])return;
   menu.seekLabel('fl_wait');background.seekLabel('fl_wait');
   s.phase='select';this.layoutSelection(s);this.loadSelectionImage(s,true);
   return;
  }
  if(s.phase==='closing'){
   if(fade.worldFlags&0x400000)return;
   for(const record of s.assets.records.slice(1))record.visible(false);
   s.phase='retiring';s.delay=5; // CB6D0 has already consumed the first of six hidden samples.
   return;
  }
  if(s.phase==='retiring'){
   if(--s.delay<=0){s.phase='reset';s.delay=6;} // CA520 waits five samples before CC280.
   return;
  }
  if(s.phase==='reset'){
   if(--s.delay>0)return;
   const image=s.assets.image;
   if(image){this.releaseImage(image);s.assets.image=undefined;}
   background.visible(false);s.phase='release';s.delay=5; // CBF80 retires the shared background.
   return;
  }
  if(s.phase==='release'){
   if(--s.delay>0)return;
   this.bindings.closeEntry(0x7047);
   this.bindings.selectionPhase?.(5);
   startFadeFromColor(fade,30,0,palette);
   this.clear(true);this.held=true;
   return;
  }
  if(s.loadingImage)return;
  const edge=input();
  const direction=edge.upHeld||edge.up?-1:edge.downHeld||edge.down?1:0;
  let repeat=false;
  if(direction!==s.heldDirection){s.heldDirection=direction;s.repeatTicks=0;}
  else if(direction){
   s.repeatTicks+=delta;
   // 105BF0 uses the shared Steam repeat thresholds 416 then 128 units.
   repeat=s.repeatTicks>=416;
   if(repeat)s.repeatTicks=288+(s.repeatTicks-416)%128;
  }
  if(direction&&(repeat||edge.up||edge.down)&&this.moveSelection(s,direction,!!(edge.up||edge.down))){
   this.layoutSelection(s);this.loadSelectionImage(s);this.bindings.cue(5);
   return;
  }
  if(!edge.confirm&&!edge.cancel)return;
  const id=s.ids[s.cursor+s.scroll];
  if(edge.confirm){
   if(this.game.killListStatus(id).selected){this.bindings.cue(0);return;}
   this.game.selectKillList(id);this.game.work[s.slot]=id;this.bindings.cue(2);
  }else{this.game.work[s.slot]=-1;this.bindings.cue(4);}
  startFadeToColor(fade,30,0,palette,true);s.phase='closing';
 }
 /** C7930 keeps the cursor one row from the end until the list can no longer scroll.
  * Only a new directional edge wraps at either end. */
 private moveSelection(s:Selection<T>,direction:number,edge:boolean){
  const count=s.ids.length,last=Math.min(8,count)-1,maxScroll=Math.max(0,count-8);
  if(count<=1)return false;
  if(direction<0){
   if(s.cursor===1&&s.scroll>0)s.scroll--;
   else if(s.cursor>0)s.cursor--;
   else if(edge){s.cursor=last;s.scroll=maxScroll;}
   else return false;
  }else{
   if(s.cursor===6&&s.scroll<maxScroll)s.scroll++;
   else if(s.cursor<last)s.cursor++;
   else if(edge){s.cursor=0;s.scroll=0;}
   else return false;
  }
  return true;
 }
 private advanceIllustration(active:ReaderSession<T>,input:()=>ReaderInput){
  const {fade,palette}=this.bindings;
  if(active.phase==='reading'){
   if(!input().cancel)return;
   this.bindings.cue(4);
   startFadeToColor(fade,30,0,palette,true);
   active.phase='closing';
   return;
  }
  if(active.phase==='closing'){
   if(fade.worldFlags&0x400000)return;
   active.assets.records[1].visible(false);
   active.assets.records[2].visible(false);
   active.phase='release';active.delay=5;
   return;
  }
  if(active.phase==='release'&&--active.delay<=0){
   this.bindings.closeEntry(active.opcode);
   startFadeFromColor(fade,30,0,palette);
   this.clear();this.held=true;
  }
 }
 text():ReaderText[]{
  const selection=this.selection;
  if(selection&&(selection.phase==='intro'||selection.phase==='select'||selection.phase==='closing')){
   const menu=selection.assets.records[1],out:ReaderText[]=[];
   for(const [row,anchor] of selection.anchors.entries()){
    const text=selection.titles[selection.scroll+row],position=menu.clipPosition(anchor.name);
    if(text&&position)out.push({sourceText:text,x:Math.trunc(position[0]),y:Math.trunc(position[1]),
     bucket:4105,baseRule:anchor.rule,width:anchor.width,alignment:0,opacity:Math.trunc(selection.alpha/32)/128});
   }
   return out;
  }
  const active=this.active;
  if(!active?.open||isNativeImageArchive(active.opcode)||active.phase==='release'||active.phase==='closing')return [];
  const {assets,page}=active,paper=assets.records[1],[title,body]=assets.anchors!;
  const header=paper.clipPosition(title.name),position=paper.clipPosition(body.name),entry=assets.entry!,selected=entry.pages[page];
  const out:ReaderText[]=[];
  if(header)out.push({sourceText:entry.title,x:Math.trunc(header[0]),y:Math.trunc(header[1]),bucket:4105,baseRule:title.rule});
  if(position&&active.phase!=='turn-out')
   out.push({sourceText:selected.text,x:Math.trunc(position[0]),y:Math.trunc(position[1]),bucket:4105,baseRule:body.rule,
    leadingLines:selected.blankLines,centerLines:selected.centered?960:undefined,lineGap:50});
  return out;
 }
 private release(assets:ReaderAssets<T>){
  for(const record of assets.records)if(this.ui.records[record.id]===record)this.ui.release(record.id);
  assets.records.length=0;
  const image=assets.image;
  if(image)this.releaseImage(image);
  assets.image=undefined;
 }
 private releaseImage(image:NativeUiTexture<T>){if(this.ui.textures.get(image.slot)===image)this.ui.releaseTexture(image.slot);}
 clear(completed=false){
  const active=this.active;
  this.active=undefined;
  const selection=this.selection;this.selection=undefined;
  this.held=false;
  if(active)this.release(active.assets);
  if(selection){
   this.release(selection.assets);
   for(const {texture} of selection.retired)this.releaseImage(texture);
   if(!completed)this.bindings.selectionPhase?.(null);
  }
  this.restore?.();this.restore=undefined;
 }
}
