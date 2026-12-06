import type {LinInstruction} from '../formats/lin.ts';
import {NativeTaskStack,type NativeTaskCallback} from './native-task-stack.ts';
import {nativeUiResourcePath,type NativeUiQuadWork,type NativeUiResources,type NativeUiTexture,type PreparedUiTexture} from './native-ui-resource.ts';
import {NATIVE_UI_SEPIA_FLAG,type NativeScriptGlobals} from './native-script-globals.ts';

const FULL=4096;
// AD090 uses alternate input diagrams only for these Steam picture IDs.
const localizedByInput=new Set([18,19,22,23,24,34,35,36,37,38,39,40,54,56,69,70]);
export function nativeLinPicturePaths(id:number,language:number,device:number){
 const stem=`pic_${String(id).padStart(3,'0')}`;
 const path=(suffix:string)=>nativeUiResourcePath(`${stem}${suffix}.btx`,23,language);
 const base=path('');
 if(!localizedByInput.has(id)||device===0)return [base];
 if(device!==1&&device!==2)throw Error('Invalid Steam picture input profile');
 return [path(device===1?'_pc':'_ky'),base];
}

type PictureSlot<T>={
 stack:NativeTaskStack<null>;id:number;visible:boolean;alpha:number;fading:boolean;loading:boolean;closing:boolean;
 texture?:NativeUiTexture<T>;prepared?:NativeUiTexture<T>;error?:unknown;
};

/** 09DF10/A3DB0/A3A80. Two native picture slots share the UI texture bank
 * and pump one LIFO callback per simulation tick. */
export class NativeLinPictures<T>{
 private readonly slots:PictureSlot<T>[] = Array.from({length:2},()=>({
  stack:new NativeTaskStack(4,null),id:-1,visible:false,alpha:0,fading:false,loading:false,closing:false
 }));
 private readonly pending=new Set<Promise<void>>();
 private readonly ui:NativeUiResources<T>;
 private readonly language:number;
 private readonly device:()=>number;
 private readonly exists:(path:string)=>Promise<boolean>;
 private readonly prepare:(path:string,sepia?:boolean)=>Promise<PreparedUiTexture<T>>;
 private readonly globals?:Pick<NativeScriptGlobals,'scriptFlags'>;
 private delta=0;
 constructor(ui:NativeUiResources<T>,language:number,device:()=>number,exists:(path:string)=>Promise<boolean>,prepare:(path:string,sepia?:boolean)=>Promise<PreparedUiTexture<T>>,globals?:Pick<NativeScriptGlobals,'scriptFlags'>){
  this.ui=ui;this.language=language;this.device=device;this.exists=exists;this.prepare=prepare;this.globals=globals;
 }

 settled(){return Promise.all(this.pending);}
 get busy(){return this.slots.some(slot=>slot.stack.count!==0);}
 private release(texture?:NativeUiTexture<T>){
  if(texture&&this.ui.textures.get(texture.slot)===texture)this.ui.releaseTexture(texture.slot);
 }
 private load(slot:PictureSlot<T>):NativeTaskCallback<null>{
  let complete=false,active=true;
  return phase=>{
   if(phase===2){active=false;slot.loading=false;return 0;}
   if(phase===1){
    if(!complete)return 0;
    this.release(slot.texture);
    slot.texture=slot.prepared;slot.prepared=undefined;
    slot.stack.pop();return 0;
   }
   slot.visible=false;slot.loading=true;
   const [preferred,base]=nativeLinPicturePaths(slot.id,this.language,this.device());
   const job=(async()=>{
    try{
     const path=base&&!await this.exists(preferred)?base:preferred;
     if(!active)return;
     const sepia=!!((this.globals?.scriptFlags??0)&NATIVE_UI_SEPIA_FLAG);
     const handle=await this.ui.loadResolvedTexture(sepia?path+'#sepia':path,()=>this.prepare(path,sepia),true);
     const texture=this.ui.textures.get(handle);
     if(!texture)throw Error('Steam picture lost its UI lease');
     if(active){slot.prepared=texture;complete=true;}else this.release(texture);
    }catch(error){if(active)slot.error=error;}
   })();
   this.pending.add(job);void job.then(()=>this.pending.delete(job));
   return 0;
  };
 }
 private close(slot:PictureSlot<T>):NativeTaskCallback<null>{
  let remaining=0;
  return phase=>{
   if(phase===0){slot.closing=true;slot.visible=false;remaining=slot.texture?3:0;}
   else if(phase===2)slot.closing=false;
   else if(!slot.texture)slot.stack.pop();
   else if(remaining--<=0){this.release(slot.texture);slot.texture=undefined;}
   return 0;
  };
 }
 private fade(slot:PictureSlot<T>,enter:boolean):NativeTaskCallback<null>{
  const target=enter?FULL:0;
  return phase=>{
   if(phase===0){slot.fading=true;slot.visible=true;if(enter)slot.alpha=0;}
   else if(phase===2){slot.fading=false;if(!enter)slot.visible=false;}
   else if(slot.alpha===target)slot.stack.pop();
   else{
    // B40A0 with slope 8. The native result becomes complete on the next sample.
    const step=Math.trunc(Math.trunc(this.delta*8*Math.abs(target-slot.alpha)/40)/32);
    const direction=Math.sign(target-slot.alpha),old=Math.trunc(slot.alpha/32);
    const moved=slot.alpha+direction*step;
    const next=old===Math.trunc(moved/32)?32*(old+direction):moved;
    slot.alpha=!step||direction*(next-target)>0?target:next;
   }
   return 0;
  };
 }
 execute(command:LinInstruction){
  if(command.opcode!==0x701c)return;
  const p=command.operands,slot=this.slots[p[0]],id=p[1]*256+p[2],mode=p[3];
  if(!slot||mode>5)throw Error('Unsupported Steam 09DF10 picture slot or mode');
  const retry={yield:true,nextOffset:command.offset};
  if(mode===0)return slot.id>=0&&(slot.loading||slot.fading)?retry:{yield:false};
  if(slot.loading||slot.closing)return retry;
  if(mode<=3)this.beginPicture(slot,id,mode);
  else{
   slot.stack.reset();
   if(slot.id>=0){
    slot.id=-1;
    slot.stack.push(this.close(slot));
    if(mode===4)slot.stack.push(this.fade(slot,false));
    else slot.closing=true;
   }
  }
  return {yield:false};
 }
 private beginPicture(slot:PictureSlot<T>,id:number,mode:number){
  slot.stack.reset();
  if(mode===2){
   if(slot.id===id){slot.visible=true;slot.alpha=FULL;return;}
   slot.stack.push(phase=>{if(phase===0){slot.visible=true;slot.alpha=FULL;}else if(phase===1)slot.stack.pop();return 0;});
  }else if(mode===3)slot.stack.push(this.fade(slot,true));
  if(mode===1||slot.id!==id){
   slot.stack.push(this.load(slot));
   if(slot.id>=0&&slot.id!==id){slot.stack.push(this.close(slot));slot.closing=true;}
   slot.loading=true;
  }
  slot.id=id;
 }
 /** A4F30 restores the first novel picture through the ordinary texture task. */
 async restoreNovelBackdrop(id:number){
  const slot=this.slots[0];
  if(!Number.isInteger(id)||id<0||id>65535||slot.id>=0||slot.stack.count)
   throw Error('Native A4F30 novel backdrop slot unavailable');
  this.beginPicture(slot,id,2);
  await this.settled();
  if(slot.error)throw Error('Native A4F30 novel backdrop load failed',{cause:slot.error});
 }
 advance(delta:number){
  this.delta=delta;
  for(const slot of this.slots){
   if(slot.error)throw Error('Steam picture load failed',{cause:slot.error});
   slot.stack.pump();
  }
 }
 work():NativeUiQuadWork<T>[]{
  const work:NativeUiQuadWork<T>[]=[];
  for(const [index,slot] of this.slots.entries()){
   const texture=slot.texture;
   if(!slot.visible||!texture)continue;
   const l=.8/texture.width,t=.8/texture.height,r=959.6/texture.width,b=543.6/texture.height;
   // A3A80 submits slot 0 first; the shared bucket draws slot 1 underneath it.
   work.push({texture,bucket:4100,order:1-index,positions:[0,0,960,0,0,544,960,544],
    uvs:[l,t,r,t,l,b,r,b],color:[1,1,1,Math.min(255,2*Math.trunc(slot.alpha/32))/255]});
  }
  return work;
 }
 clear(){
  for(const slot of this.slots){
   while(slot.stack.count)slot.stack.pop();
   this.release(slot.texture);this.release(slot.prepared);
   slot.id=-1;slot.texture=slot.prepared=undefined;slot.error=undefined;
   slot.visible=slot.fading=slot.closing=slot.loading=false;
  }
 }
}
