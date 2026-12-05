import type {LinInstruction} from '../formats/lin.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import {NativeTaskStack,type NativeTaskCallback} from './native-task-stack.ts';
import {nativeUiResourcePath,type NativeUiGeometry,type NativeUiResource,type NativeUiResources,type NativeUiTexture,type PreparedUiTexture} from './native-ui-resource.ts';

export const NATIVE_LIN_CUTIN_PAK='cutin_anim.pak';
export const NATIVE_LIN_CUTIN_CUES=[17,18] as const;
export function nativeLinCutInTexture(id:number,language:number){
 return nativeUiResourcePath(`cut_${String(id).padStart(3,'0')}.btx`,23,language);
}

const activeFlag=0x20000000;
type AsyncLeaf={done:boolean;error?:{cause:unknown}};

/** B0E70's cut-in task uses the script wait depth and the common LLFS bank.
 * It has no independent playback clock. AE9C0 observes the LLFS stop byte. */
export class NativeLinCutIn<T>{
 private readonly task=new NativeTaskStack(6,null);
 private readonly ui:NativeUiResources<T>;
 private readonly g:NativePlayerStartupGlobals;
 private readonly language:number;
 private readonly prepare:(path:string)=>Promise<PreparedUiTexture<T>>;
 private readonly cue:(id:number)=>void;
 private readonly pending=new Set<Promise<void>>();
 private generation=0;
 private waiting=false;
 private mode=0;
 private image=-1;
 private resource?:NativeUiResource<T>;
 private atlas?:NativeUiTexture<T>;
 constructor(ui:NativeUiResources<T>,globals:NativePlayerStartupGlobals,language:number,
  prepare:(path:string)=>Promise<PreparedUiTexture<T>>,cue:(id:number)=>void){
  this.ui=ui;this.g=globals;this.language=language;this.prepare=prepare;this.cue=cue;
 }
 get blocksDispatch(){return this.waiting;}
 settled(){return Promise.all(this.pending);}

 execute(c:LinInstruction){
  const p=c.operands;
  if(c.opcode!==0x7030||p[0]!==0||p[1]!==0x12)return;
  const mode=p[2]*256+p[3],image=p[4]*256+p[5];
  if(mode!==2&&mode!==4)throw Error('Unsupported Steam B0E70 cut-in mode '+mode);
  if(this.waiting||this.mode===4)return {yield:true,nextOffset:c.offset};
  const resident=this.resource&&this.image===image;
  this.task.reset();
  this.image=image;this.mode=mode;
  this.g.dword(0x76a01c,image);this.g.dword(0x76a028,mode);
  this.g.dword(0x76a024,1);
  this.g.dword(0x76075c,this.g.readDword(0x76075c)|activeFlag);
  if(resident){
   if(mode===4){this.task.push(this.finish);this.task.push(this.closeResource());}
   this.task.push(this.play);
  }else{
   this.task.push(this.play);
   this.task.push(this.once(()=>this.releaseWait()));
   this.task.push(this.loadMovie());
   this.task.push(this.loadAtlas(nativeLinCutInTexture(image,this.language)));
   if(this.resource)this.task.push(this.closeResource());
   this.task.push(this.once(()=>this.acquireWait()));
  }
  return {yield:true};
 }

 private once(action:()=>void):NativeTaskCallback<null>{return phase=>{
  if(phase===1){action();this.task.pop();}return 0;
 };}
 private asyncLeaf(action:(current:()=>boolean)=>Promise<void>):NativeTaskCallback<null>{
  const leaf:AsyncLeaf={done:false};
  const generation=this.generation,current=()=>this.generation===generation;
  return phase=>{
   if(phase===0){
    const job=action(current).then(()=>{leaf.done=true;},cause=>{leaf.error={cause};});
    this.pending.add(job);void job.then(()=>this.pending.delete(job));
   }else if(phase===1){
    if(leaf.error)throw Error('Native AD490/AD540 cut-in preparation failed',leaf.error);
    if(leaf.done)this.task.pop();
   }
   return 0;
  };
 }
 private loadAtlas(path:string){return this.asyncLeaf(async current=>{
  const id=await this.ui.loadResolvedTexture(path,()=>this.prepare(path),true),texture=this.ui.textures.get(id);
  if(texture?.name!==path){if(current())throw Error('Native AD490 cut-in atlas lease unavailable');return;}
  if(current())this.atlas=texture;
  else this.ui.releaseTexture(id);
 });}
 private loadMovie(){return this.asyncLeaf(async current=>{
  const id=await this.ui.load(NATIVE_LIN_CUTIN_PAK,27),record=this.ui.get(id);
  try{
   if(!current()){this.ui.release(id);return;}
   if(!this.atlas)throw Error('Native AD540 cut-in requires prepared atlas');
   this.ui.replaceTextureBinding(id,0,this.atlas);
   this.releaseAtlas();
   record.visible(false);record.v.setUint32(288,4103,true);
   this.resource=record;this.g.dword(0x76a020,id);
  }catch(error){this.ui.release(id);throw error;}
 });}
 private acquireWait(){this.g.byte(0x760755,this.g.readByte(0x760755)+1);this.waiting=true;}
 private releaseWait(){
  if(!this.waiting)return;
  this.waiting=false;
  const depth=this.g.readByte(0x760755);
  if(depth)this.g.byte(0x760755,depth-1);
 }
 private play:NativeTaskCallback<null>=phase=>{
  const record=this.resource;
  if(!record||this.ui.records[record.id]!==record)throw Error('Native AE9C0 cut-in resource unavailable');
  if(phase===0){
   record.seekLabel(this.mode===2?'fl_in':this.mode===3?'fl_wait':'fl_out');record.visible(true);
   if(this.mode===2||this.mode===4)this.cue(this.mode===2?NATIVE_LIN_CUTIN_CUES[0]:NATIVE_LIN_CUTIN_CUES[1]);
  }else if(phase===1&&record.bytes[6]){
   this.task.pop();
   if(this.mode===2){this.mode=3;this.g.dword(0x76a028,3);this.task.push(this.play);}
  }
  return 0;
 };
 private closeResource():NativeTaskCallback<null>{
  let delay=3;
  return phase=>{
   if(phase===0&&this.resource){this.resource.visible(false);this.resource.bytes[4]=0;}
   if(phase===1&&delay--<=0){this.releaseMovie();this.task.pop();}
   return 0;
  };
 }
 private finish:NativeTaskCallback<null>=phase=>{
  if(phase===1)this.task.pop();
  if(phase===2)this.resetRegisters();
  return 0;
 };
 advance(){
  try{this.task.pump();}catch(error){this.clear();throw error;}
 }
 /** Normal mode already visits the handle in its common display pass. */
 advanceEventUi(){if(this.resource)this.ui.advanceOwnedResource(this.resource.id);}
 eventWork():NativeUiGeometry<T>[] {
  const work:NativeUiGeometry<T>[]=[];
  this.resource?.appendQuadWork(work,this.ui.textures);
  return work;
 }
 private releaseAtlas(){
  const atlas=this.atlas;this.atlas=undefined;
  if(atlas&&this.ui.textures.get(atlas.slot)===atlas)this.ui.releaseTexture(atlas.slot);
 }
 private releaseMovie(){
  const record=this.resource;this.resource=undefined;
  if(record&&this.ui.records[record.id]===record)this.ui.release(record.id);
  this.g.dword(0x76a020,0);
 }
 private resetRegisters(){
  this.mode=0;
  this.g.dword(0x76a024,-1);
  this.g.dword(0x76075c,this.g.readDword(0x76075c)&~activeFlag);
 }
 clear(){
  this.generation++;this.task.reset();
  this.releaseAtlas();this.releaseMovie();this.releaseWait();this.resetRegisters();
 }
}
