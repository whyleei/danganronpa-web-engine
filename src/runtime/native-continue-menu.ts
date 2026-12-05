import type {LinFile} from '../formats/lin.ts';
import {LinMachine,type LinInitialState} from './lin-machine.ts';
import type {NativeUiResource,NativeUiResources} from './native-ui-resource.ts';

export const NATIVE_CONTINUE_FILES={intro:'continue.pak',menu:'continue_menu.pak',script:'e00_000_100.lin',kind:28} as const;

/** A4430 reads the first selected 7001 with the same work, flag and RNG rules as the game LIN. */
export function selectNativeContinueAdvice(file:LinFile,state:Pick<LinInitialState,'work'|'flags'|'nativeGlobals'>){
 let text:string|null=null;
 let captured=false;
 const nativeGlobals=state.nativeGlobals?{...state.nativeGlobals}:undefined;
 const vm=new LinMachine(file,{...state,nativeGlobals,scriptHost:true,stateOwnership:'shared',host:{execute(command){
  if(command.opcode!==0x7001)return;
  const id=command.operands[0]*256+command.operands[1];
  if(id>=file.texts.length)throw Error('Native A4430 continue advice text index outside LIN');
  if(!captured)text=file.texts[id]?.replace(/\n$/,'')??null;
  captured=true;
  return {yield:false};
 }}});
 const result=vm.run(4096).event;
 if(result.kind==='blocked')throw Error('Native A4430 continue advice: '+result.reason);
 if(result.kind==='return'||result.kind==='boundary')return text;
 throw Error('Native A4430 continue advice did not resolve');
}

export type NativeContinueInput={confirm?:boolean;up?:boolean;down?:boolean;upHeld?:boolean;downHeld?:boolean};
type Stage='loading'|'ready'|'intro'|'select'|'chosen';
type Bindings={
 advice():Promise<string>;
 device():number;
 buttonUv():readonly [number,number];
 hasChapterSave():boolean;
 cue(id:number):void;
 cursorCue(confirm:boolean):void;
 music():void;
};
const cursors=['i_continue_cursor_000','i_continue_cursor_001','i_continue_cursor_002','i_continue_cursor_003'];
const kids=['i_kids','i_kids_bk_000_000','i_kids_bk_000_001','i_kids_bk_001_000','i_kids_bk_001_001','i_kids_bk_001_002'];

/** C42E0/C4390/C4D00/C4700. The shared 07F2D0 pass drives both PAK timelines. */
export class NativeContinueMenu<T>{
 private readonly ui:NativeUiResources<T>;
 private readonly bindings:Bindings;
 private intro?:NativeUiResource<T>;
 private menu?:NativeUiResource<T>;
 private stage?:Stage;
 private loading?:Promise<void>;
 private error?:unknown;
 private generation=0;
 private advice='';
 private anchor?:readonly [number,number];
 private elapsed=0;
 private animation=0;
 private hold=0;
 private selected=0;
 constructor(ui:NativeUiResources<T>,bindings:Bindings){this.ui=ui;this.bindings=bindings;}
 get status(){return this.stage?{stage:this.stage,selected:this.selected}:null;}
 async settled(){await this.loading;}
 prepare(){
  if(this.stage)throw Error('Native C42E0 continue menu already owns a task');
  this.stage='loading';this.error=undefined;
  const generation=++this.generation;
  const acquired:NativeUiResource<T>[]=[];
  const load=async (file:string)=>{
   const record=this.ui.get(await this.ui.load(file,NATIVE_CONTINUE_FILES.kind));
   acquired.push(record);
   if(generation!==this.generation)throw Error('Native C4390 cancelled');
   return record;
  };
  this.loading=(async()=>{
   try{
    const intro=await load(NATIVE_CONTINUE_FILES.intro),menu=await load(NATIVE_CONTINUE_FILES.menu);
    const advice=await this.bindings.advice();
    if(generation!==this.generation)throw Error('Native C45F0 cancelled');
    kids.forEach((name,i)=>intro.texture(name,intro.textureSlot([8,9,9,10,10,10][i])));
    const device=this.bindings.device();
    if(device===1||device===2)menu.swapTextures(2,device===1?12:13);
    menu.uv('i_bt_circle',...this.bindings.buttonUv());
    menu.order(64);
    if(!this.bindings.hasChapterSave())menu.color('i_continue_tx_001',48,48,48);
    this.intro=intro;this.menu=menu;this.advice=advice;this.stage='ready';
   }catch(error){
    for(const record of acquired.reverse())this.release(record);
    if(generation===this.generation)this.error=error??Error('Native C4390 continue preparation failed');
   }
  })();
 }
 open(){
  if(this.error)throw this.error;
  if(this.stage!=='ready')return false;
  this.intro!.seekLabel('fl_in');this.bindings.cue(1117);this.stage='intro';
  return true;
 }
 private stopped(record:NativeUiResource<T>){return !record.bytes[4]||!!record.bytes[6];}
 private showCursor(){cursors.forEach((name,i)=>this.menu!.visibleName(name,i===this.selected));}
 advance(delta:number,input:NativeContinueInput):number|undefined{
  if(this.stage==='intro'){
   if(this.elapsed>=0){this.elapsed+=delta;if(this.elapsed>=2400){this.bindings.cue(1125);this.elapsed=-1;}}
   if(this.stopped(this.intro!)&&!this.menu!.bytes[4]){this.menu!.seekLabel('fl_in_1');this.bindings.music();}
   if(this.menu!.bytes[4]&&!this.anchor){
    const position=this.menu!.clipPosition('tx_l_cl55_000');
    if(position)this.anchor=[Math.trunc(position[0]),Math.trunc(position[1])];
   }
   if(input.confirm&&this.stopped(this.intro!)&&this.stopped(this.menu!)){
    this.bindings.cursorCue(false);
    this.menu!.seekLabel('fl_out_1');this.menu!.seekLabel('fl_in_2');
    this.stage='select';this.showCursor();
   }
   return;
  }
  if(this.stage!=='select')return;
  this.animation=(this.animation+1)%9;
  if(this.animation%3===0)for(const name of cursors)this.menu!.texture(name,this.menu!.textureSlot(9+this.animation/3));
  if(!this.stopped(this.intro!)||!this.stopped(this.menu!))return;
  if(input.confirm){this.bindings.cursorCue(true);this.stage='chosen';return this.selected;}
  const step=input.up?-1:input.down?1:0;
  if(step){
   this.selected=(this.selected+step+4)%4;
   if(this.selected===1&&!this.bindings.hasChapterSave())this.selected=(this.selected+step+4)%4;
   this.bindings.cursorCue(false);this.showCursor();
  }else if(input.upHeld||input.downHeld){
   this.hold+=delta;
   if(this.hold>480){
    const heldStep=input.upHeld?-1:1,next=Math.min(3,Math.max(0,this.selected+heldStep));
    if(next!==this.selected){
     this.selected=next===1&&!this.bindings.hasChapterSave()?next+heldStep:next;
     this.bindings.cursorCue(false);this.showCursor();
    }
   }
  }else this.hold=0;
 }
 get text(){
  if(this.stage!=='intro'||!this.anchor||!this.advice)return [];
  return [{sourceText:this.advice,x:this.anchor[0],y:this.anchor[1],baseRule:55,bucket:4106}];
 }
 displayWork(){
  const work:Parameters<NativeUiResource<T>['appendQuadWork']>[0]=[];
  if(this.stage==='intro'||this.stage==='select'||this.stage==='chosen')for(const record of [this.intro!,this.menu!]){
   this.ui.advanceOwnedResource(record.id);
   record.appendQuadWork(work,this.ui.textures);
  }
  return work;
 }
 private release(record:NativeUiResource<T>){if(this.ui.records[record.id]===record)this.ui.release(record.id);}
 dispose(){
  this.generation++;
  if(this.menu)this.release(this.menu);
  if(this.intro)this.release(this.intro);
  this.menu=this.intro=undefined;this.stage=undefined;this.error=undefined;
  this.anchor=undefined;this.advice='';
  this.elapsed=this.animation=this.hold=this.selected=0;
 }
}
