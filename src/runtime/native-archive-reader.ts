import {decodeLin,decodeLinInstructionAt,decodeLinInstructions,readLinArgumentBlock} from '../formats/lin.ts';
import type {NativeGameState} from './native-game-state.ts';
import {nativeUiResourcePath,type NativeUiResource,type NativeUiResources,type NativeUiTexture,type PreparedUiTexture} from './native-ui-resource.ts';

export type NativeReadableArchive=0x7046|0x7048;
export const isNativeReadableArchive=(opcode:number):opcode is NativeReadableArchive=>opcode===0x7046||opcode===0x7048;
export const NATIVE_ARCHIVE_READER_CUES=[4,7,23] as const;
export const NATIVE_ARCHIVE_READER_DATA=['data/_flash/file_icon_uv.bnu','data/_flash/menu_file.bnl','data/_dat/flashTexUV64.bnd'] as const;
const fileImages=[
 'hunt_00','mag_00','mag_01','mag_02','mag2_00','memo_00','memo_01','memo_02','memo2_00','memo2_01','memo2_02',
 'memo3_00','memo3_01','memo3_02','memo3_03','memo3_04','memo3_05','memo3_06','memo3_07','note_00','note_01','note_02','raku_00',
] as const; // Steam 3023A0.

export function nativeArchiveReaderFiles(opcode:NativeReadableArchive,language:number){
 return {
  catalog:'data/_scr/'+['jp','en','ch','ha'][language]+'/'+(opcode===0x7046?'file_scrapnote.pak':'file_book.pak'),
  background:nativeUiResourcePath('menu_bg.pak',28,language),
  movie:opcode===0x7046?'file_memo.pak':'file_book.pak',
 };
}

type Page={text:string;blankLines:number;centered:boolean};
type Entry={title:string;pages:Page[];image:string};

/** CBD20/CBA50 read a PAK member as LIN, then A4430 selects work14's
 * two authored text sections. No world command runs while reading a page. */
export function readNativeArchiveEntry(source:Uint8Array,opcode:NativeReadableArchive,id:number,language:number):Entry{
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

type Anchor={name:string;rule:number;width:number};
type ReaderText={sourceText:string;x:number;y:number;bucket:number;baseRule:number;centerLines?:number;leadingLines?:number;lineGap?:number};
type ReaderInput={confirm:boolean;cancel:boolean;direction:number};
type ReaderAssets<T>={records:NativeUiResource<T>[];image?:NativeUiTexture<T>;entry?:Entry;anchors?:[Anchor,Anchor];arrows?:[number,number][]};
type ReaderSession<T>={opcode:NativeReadableArchive;phase:'loading'|'reading'|'turn-out'|'turn-in'|'closing'|'release';assets:ReaderAssets<T>;page:number;direction:number;delay:number;failure?:{cause:unknown};open:boolean};
type ReaderBindings<T>={
 read:(path:string)=>Promise<Uint8Array>;texture:(path:string)=>Promise<PreparedUiTexture<T>>;
 enter:()=>()=>void;acquire:(opcode:NativeReadableArchive,id:number)=>void;
 closeEntry:(opcode:NativeReadableArchive)=>void;cue:(id:number)=>void;
};

/** C64D0/C8D00/C7A60 use the common LLFS bank, page text anchors and
 * A3DB0 script barrier. The owner holds the PAK and separate image leases. */
export class NativeArchiveReader<T>{
 private ui:NativeUiResources<T>;private game:NativeGameState;private language:number;private bindings:ReaderBindings<T>;
 private active?:ReaderSession<T>;
 private held=false;
 private restore?:()=>void;
 private jobs=new Set<Promise<void>>();
 private data=new Map<string,Promise<Uint8Array>>();
 constructor(ui:NativeUiResources<T>,game:NativeGameState,language:number,bindings:ReaderBindings<T>){
  this.ui=ui;this.game=game;this.language=language;this.bindings=bindings;
 }
 get pending(){return !!this.active;}
 get blocksDispatch(){return this.pending||this.held;}
 get page(){return this.active?.page;}
 settled(){return Promise.all([...this.jobs]);}
 start(opcode:NativeReadableArchive,id:number){
  if(this.active)throw Error('Native C5F70 archive reader already active');
  if(this.game.hasArchiveEntry(opcode,id))return;
  this.restore=this.bindings.enter();
  this.bindings.acquire(opcode,id);
  const active:ReaderSession<T>={opcode,phase:'loading',assets:{records:[]},page:0,direction:0,delay:0,open:false};
  this.active=active;
  const job=this.load(active,opcode,id).catch(cause=>{if(this.active===active)active.failure={cause};});
  this.jobs.add(job);void job.then(()=>this.jobs.delete(job));
 }
 private read(path:string){
  let pending=this.data.get(path);
  if(!pending){
   pending=this.bindings.read(path).catch(error=>{this.data.delete(path);throw error;});
   this.data.set(path,pending);
  }
  return pending;
 }
 private async load(active:ReaderSession<T>,opcode:NativeReadableArchive,id:number){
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
 private hideArrows(active:ReaderSession<T>){
  const {page,assets}=active;
  assets.records[1].visibleName('p_menu_arrow_pnk_l',page>0);
  assets.records[1].visibleName('p_menu_arrow_pnk_r',page+1<assets.entry!.pages.length);
 }
 advance(input:()=>ReaderInput){
  const active=this.active;
  this.held=!!active;
  if(!active)return;
  if(active.failure){this.clear();throw Error('Native C6220 archive preparation failed',active.failure);}
  if(active.phase==='loading')return;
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
 text():ReaderText[]{
  const active=this.active;
  if(!active?.open||active.phase==='release'||active.phase==='closing')return [];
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
  if(image&&this.ui.textures.get(image.slot)===image)this.ui.releaseTexture(image.slot);
  assets.image=undefined;
 }
 clear(){
  const active=this.active;
  this.active=undefined;
  this.held=false;
  if(active)this.release(active.assets);
  this.restore?.();this.restore=undefined;
 }
}
