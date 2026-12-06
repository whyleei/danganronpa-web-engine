import {decodeLin,decodeLinInstructions,type LinFile,type LinInstruction} from '../formats/lin.ts';
import {nativeUiPak} from './dialogue-window.ts';
import type {DialogueHost,DialogueInput} from './dialogue-host.ts';
import type {LinEvent} from './lin-machine.ts';
import {nativeScanLin,type NativeLinScanState} from './native-lin-scan.ts';
import type {NativeGameUi} from './native-ui-boot.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativeUiResource,NativeUiResources} from './native-ui-resource.ts';
import {NATIVE_SCRIPT_DIALOGUE_FLAG,type NativeFlagWord} from './native-script-globals.ts';
import type {ScriptSession} from './script-host.ts';

export const NATIVE_NOVEL_UI=[['novel_top.pak',28],['novel_icon.pak',27],['novel_bg.pak',27]] as const;
export const NATIVE_NOVEL_CHAPTERS=Array.from({length:5},(_,i)=>'data/_scr/ha/novel_ch0'+(i+1)+'.pak');
export const NATIVE_NOVEL_SE={move:5,cancel:4} as const;
export const NATIVE_NOVEL_ENTRY_VOICE={speaker:14,bank:7,line:21} as const;
type ChapterMember={file:LinFile;pages:number[]};
type NovelScan=NativeLinScanState&{metadata:{page:number}};
export type NativeNovelBookmark={chapter:number;member:number;page:number;line:number;bgm:number;picture:number};
type NovelResume={offset:number;lines:{command:LinInstruction;counters:Uint8Array}[]};
type MenuInput={up?:boolean;down?:boolean;direction?:number;confirm?:boolean;cancel?:boolean};
type NovelBindings={
 read:(path:string)=>Promise<Uint8Array>;delta:()=>number;gameFlags:NativeFlagWord;
 readMenu:()=>MenuInput;readDialogue:()=>DialogueInput;
 makeSession:(entryOffset:number)=>ScriptSession;clearLin:()=>Promise<void>;
 advanceScriptUi:(delta:number)=>void;advanceScriptTimers:(delta:number,session:ScriptSession)=>void;
 stage:(delta:number,glyphs:boolean)=>void;startFade:()=>void;reveal:()=>void;fadeBusy:()=>boolean;fadedOut:()=>boolean;
 cue:(id:number)=>void;menuMusic:()=>void;stopMenuMusic:()=>Promise<void>;requestTitle:()=>void;
 entryVoice:(signal:AbortSignal)=>Promise<void>;
 bookmark:()=>NativeNovelBookmark|undefined;
 restoreMedia:(bookmark:NativeNovelBookmark)=>Promise<void>;
};

/** 095020/0946C0 expect a PAK directory whose selected member is an entire LIN. */
function readChapter(source:Uint8Array):ChapterMember[]{
 return nativeUiPak(source).map(bytes=>{
  const file=decodeLin(bytes),program=decodeLinInstructions(file),pages=[file.bytecodeOffset];
  let pageStart:number|undefined;
  for(const command of program){
   if(command.opcode===0x7025)break;
   if(command.opcode===0x704c)pageStart=command.nextOffset;
   if(command.opcode===0x7001&&pageStart!==undefined){pages.push(pageStart);pageStart=undefined;}
  }
  return {file,pages};
 });
}

/** A5110 counts input waits inside one page then replays its text commands
 * with their AFB60 metadata. It never runs the skipped game commands. */
function resumePosition(member:ChapterMember,bookmark:NativeNovelBookmark,state:NativeLinScanState):NovelResume{
 const {file,pages}=member,start=pages[bookmark.page],end=pages[bookmark.page+1]??file.bytecodeEnd;
 if(start===undefined||!Number.isInteger(bookmark.line)||bookmark.line<0)throw Error('Native A5110 invalid novel bookmark');
 const scan={...state,metadata:{settingsByte:state.metadata.settingsByte,counters:new Uint8Array(3)}};
 let offset=start;
 for(let line=0;line<bookmark.line;line++){
  const wait=nativeScanLin(file,0x700c,offset,scan,end);
  if(!wait)throw Error('Native A5110 novel bookmark wait unavailable');
  offset=line+1===bookmark.line?wait.offset:wait.nextOffset;
 }
 const lines:NovelResume['lines']=[];
 for(let at=start;at<offset;){
  const line=nativeScanLin(file,0x7001,at,scan,offset);
  if(!line)break;
  lines.push({command:line,counters:scan.metadata.counters.slice()});
  at=line.nextOffset;
 }
 return {offset,lines};
}

function frameStopped(record:NativeUiResource<unknown>){return !record.bytes[4]||record.bytes[6]!==0;}

/** 096930's chapter selection and 095020/095190 member sequence. The mode
 * owns PAK and UI leases. The existing context stack owns the executing VM. */
export class NativeNovelMode<T>{
 private panels:NativeUiResource<T>[]=[];
 private releaseIcon?:()=>void;
 private chapterMembers?:ChapterMember[];
 private pending?:Promise<unknown>;
 private failure?:{cause:unknown};
 private disposal?:Promise<void>;
 private closed=false;
 private started=false;
 private stage:'menu'|'opening'|'loading'|'reading'|'finishing'|'leaving'='menu';
 private menuReady=false;
 private chapter=1;
 private member=0;
 private resume?:NativeNovelBookmark;
 private entryDelay=0;
 private readonly audioLifetime=new AbortController();
 private readonly ui:NativeUiResources<T>;
 private readonly gameUi:NativeGameUi<T>;
 private readonly contexts:NativeScriptContexts;
 private readonly dialogue:DialogueHost;
 private readonly scan:NovelScan;
 private readonly bindings:NovelBindings;
 session?:ScriptSession;
 lastEvent?:LinEvent;
 constructor(ui:NativeUiResources<T>,gameUi:NativeGameUi<T>,contexts:NativeScriptContexts,dialogue:DialogueHost,
  scan:NovelScan,bindings:NovelBindings){
  this.ui=ui;this.gameUi=gameUi;this.contexts=contexts;this.dialogue=dialogue;this.scan=scan;this.bindings=bindings;
 }
 get status(){
  if(!this.started||this.closed)return null;
  return {stage:this.stage,chapter:this.chapter,member:this.member,resuming:!!this.resume};
 }
 settled(){return this.pending;}
 phase(phase:number){
  if(phase===0)return this.prepare();
  if(phase===1)this.bindings.gameFlags.flags|=0x40;
  if(phase===2){this.started=true;this.bindings.gameFlags.flags&=~1;this.bindings.menuMusic();this.showMenu();}
  if(phase===3)this.advance();
  if(phase===5)this.draw();
  if(phase===6)return this.dispose();
 }
 private async prepare(){
  if(this.contexts.host.depth!==8)throw Error('Native 096930 requires released LIN contexts');
  try{
   for(const [file,kind] of NATIVE_NOVEL_UI){
    const record=this.ui.get(await this.ui.load(file,kind));
    this.panels.push(record);
    if(this.closed)throw Error('Native 096930 novel UI preparation cancelled');
   }
   const [top,icon,bg]=this.panels;
   for(let i=0;i<5;i++)for(const [stem,texture,x,y] of [
    ['i_moji_tx_hazime_',0,280,544],['i_hazime_ef_',2,408,360],
    ['i_moji_tx_siori_',0,280,576],['i_siori_ef_',2,408,360],
   ] as const){
    const name=stem+'00'+i;
    top.texture(name,top.textureSlot(texture));top.uv(name,x,y);
   }
   for(const [name,texture,x,y] of [
    ['i_card_000',0,0,545],['i_monophoto_000',2,655,0],['i_hagakure_photo_000',2,0,0],
    ['i_trotcard_000',2,408,0],['i_trotcard_001',2,408,0],['i_black_000',2,408,400],
   ] as const){top.texture(name,top.textureSlot(texture));top.uv(name,x,y);}
   for(const [name,x,y] of [['i_icon_base',32,0],['i_icon_text',0,32],['i_icon_page',0,0],['i_icon_page_parts',32,32]] as const){
    icon.texture(name,icon.textureSlot(0));icon.uv(name,x,y);
   }
   icon.visible(false);bg.order(200);
   this.releaseIcon=this.gameUi.bindScriptDialogueIcon(icon.id);
  }catch(error){this.releasePanels();throw error;}
 }
 private showMenu(){
  this.stage='menu';this.menuReady=false;this.member=0;
  this.chapterMembers=undefined;this.lastEvent=undefined;
  const bookmark=this.bindings.bookmark();
  this.chapter=bookmark?.chapter??1;this.resume=bookmark;
  const [top,,bg]=this.panels;
  for(const panel of [top,bg]){panel.seekLabel('fl_in');panel.visible(true);}
  this.updateSelection();
  if(this.bindings.fadedOut())this.bindings.reveal();
 }
 private updateSelection(){
  const top=this.panels[0];
  for(let i=0;i<NATIVE_NOVEL_CHAPTERS.length;i++){
   top.visibleName('i_hazime_ef_00'+i,this.chapter===i+1&&!this.resume);
   top.visibleName('i_siori_ef_00'+i,this.chapter===i+1&&!!this.resume);
  }
 }
 private queue(work:Promise<unknown>){
  this.pending=work.catch(cause=>{if(!this.closed)this.failure={cause};}).finally(()=>{this.pending=undefined;});
 }
 private select(){
  const b=this.bindings,top=this.panels[0],bg=this.panels[2];
  if(!this.menuReady){
   if(!frameStopped(top)||!frameStopped(bg))return;
   top.seekLabel('fl_wait');bg.seekLabel('fl_wait','retain-frame');this.menuReady=true;
  }
  const input=b.readMenu();
  if(input.cancel){
   b.cue(NATIVE_NOVEL_SE.cancel);this.stage='leaving';b.requestTitle();return;
  }
  const step=Number(!!input.down)-Number(!!input.up),bookmark=b.bookmark();
  if(step){
   this.chapter=(this.chapter-1+step+NATIVE_NOVEL_CHAPTERS.length)%NATIVE_NOVEL_CHAPTERS.length+1;
   this.resume=this.chapter===bookmark?.chapter?bookmark:undefined;
   this.updateSelection();b.cue(NATIVE_NOVEL_SE.move);return;
  }
  if(input.direction&&this.chapter===bookmark?.chapter){
   this.resume=this.resume?undefined:bookmark;this.updateSelection();b.cue(NATIVE_NOVEL_SE.move);return;
  }
  if(input.confirm){
   this.stage='opening';this.entryDelay=10;
   top.seekLabel('fl_out');
   this.queue(Promise.all([b.stopMenuMusic(),b.entryVoice(this.audioLifetime.signal)]));
  }
 }
 private async loadChapter(){
  if(this.closed)return;
  const members=await this.readChapter();
  if(this.closed)return;
  const bookmark=this.resume;
  this.member=bookmark?.member??0;
  const selected=members[this.member];
  if(!selected)throw Error('Native 095190 novel member unavailable');
  if(bookmark){resumePosition(selected,bookmark,this.scan);await this.bindings.restoreMedia(bookmark);}
  if(!this.closed)this.chapterMembers=members;
 }
 private startMember(){
  const selected=this.chapterMembers?.[this.member];
  if(!selected)throw Error('Native 094EA0 novel member unavailable');
  const bookmark=this.resume,saved=bookmark?resumePosition(selected,bookmark,this.scan):undefined;
  const entry=saved?.offset??selected.file.bytecodeOffset;
  this.contexts.installNovelMember(selected.file,entry);
  const session=this.bindings.makeSession(entry);
  this.session=session;this.stage='reading';this.resume=undefined;this.lastEvent=undefined;
  this.panels[0].visible(false);
  if(saved&&bookmark){
   this.contexts.globals.scriptFlags|=NATIVE_SCRIPT_DIALOGUE_FLAG;
   this.scan.metadata.page=bookmark.page;
   this.dialogue.restoreScriptPage(session.machine,saved.lines,this.bindings.delta());
   this.scan.metadata.counters.fill(0);
   this.bindings.reveal();
  }
 }
 private advance(){
  if(!this.started||this.closed)return;
  if(this.failure)throw Error('Native 095020 novel chapter preparation failed',{cause:this.failure.cause});
  if(this.stage==='menu'){this.select();return;}
  if(this.stage==='opening'){
   if(frameStopped(this.panels[0])){
    this.stage='loading';this.bindings.startFade();
   }
   return;
  }
  if(this.stage==='loading'){
   if(this.pending||this.bindings.fadeBusy())return;
   if(this.entryDelay>0){if(--this.entryDelay===0)this.queue(this.loadChapter());return;}
   this.startMember();
   return;
  }
  if(this.stage==='finishing'){
   if(!this.pending&&!this.bindings.fadeBusy()){
    this.queue(this.bindings.stopMenuMusic().then(()=>{
     if(!this.closed){this.bindings.menuMusic();this.showMenu();}
    }));
   }
   return;
  }
  if(this.stage!=='reading'||this.pending||!this.session)return;
  const s=this.session,b=this.bindings,delta=b.delta();
  if(s.phase==='returned'||s.machine.pending?.kind==='boundary'){
   const chapter=this.chapterMembers!;
   this.queue((async()=>{
    if(this.contexts.host.depth<8)await b.clearLin();
    if(this.closed)return;
    this.session=undefined;this.lastEvent=undefined;
    this.member++;
    if(this.member<chapter.length){this.startMember();return;}
    if(this.chapter===NATIVE_NOVEL_CHAPTERS.length){this.stage='finishing';b.startFade();return;}
    this.chapter++;this.stage='loading';this.chapterMembers=undefined;
   })().then(()=>{if(!this.closed&&this.stage==='loading')return this.readNextChapter();}));
   return;
  }
  b.advanceScriptUi(delta);
  if(this.dialogue.updateScript(delta,b.readDialogue(),false).hold)return;
  this.lastEvent=s.update(delta,undefined,()=>b.advanceScriptTimers(delta,s));
  if(s.phase==='blocked'||s.phase==='faulted')throw Error(s.error??'Native 094EA0 novel stopped');
 }
 private async readNextChapter(){
  const members=await this.readChapter();
  if(this.closed)return;
  this.chapterMembers=members;this.member=0;
 }
 private async readChapter(){
  const path=NATIVE_NOVEL_CHAPTERS[this.chapter-1];
  if(!path)throw Error('Native 095020 invalid novel chapter');
  return readChapter(await this.bindings.read(path));
 }
 private draw(){
  if(!this.started||this.closed)return;
  const delta=this.bindings.delta(),g=this.contexts.globals;
  const glyphs=this.stage==='reading'&&this.dialogue.active&&g.textDelay===0;
  if(g.textDelay>0)g.textDelay=Math.max(0,g.textDelay-delta);
  this.bindings.stage(delta,glyphs);
 }
 private releasePanels(){
  this.releaseIcon?.();this.releaseIcon=undefined;
  for(const panel of this.panels.reverse())if(this.ui.records[panel.id]===panel)this.ui.release(panel.id);
  this.panels=[];
 }
 dispose(){
  return this.disposal??=(async()=>{
   this.closed=true;
   this.audioLifetime.abort();
   try{
    await this.pending;
    if(this.started)await this.bindings.clearLin();
   }finally{this.session=undefined;this.releasePanels();this.bindings.gameFlags.flags&=~0x40;}
  })();
 }
}
