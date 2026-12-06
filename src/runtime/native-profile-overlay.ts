import type {LinInstruction} from '../formats/lin.ts';
import type {DialogueHost} from './dialogue-host.ts';
import type {LinMachine} from './lin-machine.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeTaskCallback,NativeTaskStack} from './native-task-stack.ts';
import type {NativeUiQuadWork,NativeUiResource,NativeUiResources} from './native-ui-resource.ts';

export const NATIVE_PROFILE_FILE='shoukai_ico.pak';
type ScriptIds=[number,number,number];
export type NativeProfileBindings={
 dialogue:()=>DialogueHost;
 openScript:(ids:ScriptIds,parent:LinMachine,returned:()=>void)=>void;
 device:()=>number;
 fade:FadeState;
 palette:Uint32Array;
 stopVoice:()=>void;
 playCue:(id:number)=>void;
};

/** 09F570/30 and A3DB0's profile interrupt use the common LIN modal stack.
 * The icon's PAK stays resident across the five slide pairs until A3130. */
export class NativeProfileOverlay<T>{
 private record?:NativeUiResource<T>;
 private loading?:{error?:{cause:unknown}};
 private readonly ui:NativeUiResources<T>;
 private readonly g:NativePlayerStartupGlobals;
 private readonly task:NativeTaskStack<null>;
 private readonly bindings:NativeProfileBindings;
 finishedTask=false;
 constructor(ui:NativeUiResources<T>,g:NativePlayerStartupGlobals,task:NativeTaskStack<null>,bindings:NativeProfileBindings){
  this.ui=ui;this.g=g;this.task=task;this.bindings=bindings;
 }
 private pop(){this.task.pop();this.finishedTask=true;}

 execute(c:LinInstruction){
  const p=c.operands;
  if(c.opcode!==0x7030||p[0]!==0||p[1]!==0x30)return;
  if(this.task.count)return {yield:true,nextOffset:c.offset};
  const ids:ScriptIds=[p[2]*256+p[3],p[4]*256+p[5],p[6]*256+p[7]];
  const {g,task}=this;
  if(ids.some(id=>id!==0)){
   g.word(0x76a2e8,1);
   ids.forEach((id,i)=>g.dword(0x76a2ec+4*i,id));
   task.push(this.slide(true));
   if(!this.record)task.push(this.load());
  }else{
   g.word(0x76a2e8,0);
   if(this.record&&g.readByte(0x76a315))task.push(this.slide(false));
  }
  return {yield:false};
 }

 private load():NativeTaskCallback<null>{
  const ticket:NonNullable<NativeProfileOverlay<T>['loading']>={};
  return phase=>{
   if(phase===0){
    this.loading=ticket;
    void this.ui.load(NATIVE_PROFILE_FILE,28).then(handle=>{
     if(this.loading!==ticket){this.ui.release(handle);return;}
     try{
      const resource=this.ui.get(handle),device=this.bindings.device();
      if(device===1||device===2)resource.swapTextures(1,device+1);
      resource.visible(false);
      this.record=resource;this.g.dword(0x76a2fc,handle);
     }catch(error){this.ui.release(handle);throw error;}
    }).catch(cause=>{if(this.loading===ticket)ticket.error={cause};});
   }else if(phase===1){
    if(ticket.error)throw Error('Native AD730 profile icon preparation failed',ticket.error);
    if(this.record){this.loading=undefined;this.pop();}
   }
   return 0;
  };
 }

 private slide(open:boolean):NativeTaskCallback<null>{
  const {g}=this;
  return phase=>{
   if(phase===0){
    if(open){
     const width=this.texture(0).width;
     g.dword(0x76a308,960*512);g.word(0x76a312,8);
     g.byte(0x76a315,1);g.byte(0x760756,0);g.dword(0x76a30c,(960-width)*512);
    }else g.dword(0x76a30c,960*512);
    g.byte(0x76a310,0);
   }
   if(phase===1){
    if(g.readByte(0x76a310))this.pop();
    else{
     const now=g.readDword(0x76a308,true),target=g.readDword(0x76a30c,true);
     if(now===target)g.byte(0x76a310,1);
     else{
      // B40A0 a2=0. Force an integer-position step when truncation would stall.
      const direction=Math.sign(target-now),old=Math.trunc(now/32);
      const step=Math.trunc(g.readDword(0x802c9c,true)*g.readWord(0x76a312,true)*Math.abs(target-now)/1280);
      let next=now+direction*step;
      if(Math.trunc(next/32)===old)next=(old+direction)*32;
      g.dword(0x76a308,!step||direction*(next-target)>0?target:next);
     }
    }
   }else if(phase===2&&!open)g.byte(0x76a315,0);
   return 0;
  };
 }

 /** A3DB0 sees the upper-word 0x80 input edge only outside an active task. */
 advanceInput(){
  const {g,task,bindings}=this;
  if(g.readWord(0x76a2e8)!==1)return;
  const parent=bindings.dialogue().profileLineOwner;
  if(!parent||!(g.readWord(0x80352e)&0x80)){
   g.byte(0x760756,(g.readByte(0x760756)+1)&255);
   return;
  }
  const ids:ScriptIds=[g.readDword(0x76a2ec),g.readDword(0x76a2f0),g.readDword(0x76a2f4)];
  g.word(0x76a2e8,257);bindings.stopVoice();bindings.playCue(2);
  task.push(phase=>{
   if(phase===0){
    const restore=bindings.dialogue().takeProfileLine(parent);
    bindings.openScript(ids,parent,()=>{
     // 09D0F0 pushes AEEB0 above the fade-from-color task.
     task.push(this.fade(false));
     task.push(restorePhase=>{
      if(restorePhase===0){g.word(0x76a2e8,0);restore();}
      else if(restorePhase===1)this.pop();
      return 0;
     });
    });
   }else if(phase===1)this.pop();
   return 0;
  });
  task.push(this.slide(false));task.push(this.fade(true));
 }

 private fade(toColor:boolean):NativeTaskCallback<null>{
  return phase=>{
   const {fade,palette}=this.bindings;
   if(phase===0){
    if(toColor)startFadeToColor(fade,30,0,palette,true);
    else startFadeFromColor(fade,30,0,palette);
   }else if(phase===1&&!(fade.worldFlags&0x400000))this.pop();
   return 0;
  };
 }

 private texture(index:number){
  const texture=this.record&&this.ui.textures.get(this.record.textureSlot(index));
  if(!texture)throw Error('Native AB460 profile icon lost its texture lease');
  return texture;
 }

 /** AB460 queues its 800-by-800 native-unit sprite in bucket 4103. */
 work():NativeUiQuadWork<T>[] {
  const {g}=this,cutIn=g.readByte(0x76a41d);
  if(!g.readByte(0x76a315)||g.readWord(0x76a2e8)===257||g.readByte(0x76a193)===1||
     g.readDword(0x76075c)&0x8400000||cutIn>=1&&cutIn<=4)return [];
  const texture=this.texture(1),x=(Math.trunc(g.readDword(0x76a308,true)/32)+880)/16;
  const v=(g.readByte(0x760756)&0x10?50:0)/texture.height,u1=50/texture.width,v1=v+50/texture.height;
  return [{texture,bucket:4103,order:0,positions:[x,1,x+50,1,x,51,x+50,51],uvs:[0,v,u1,v,0,v1,u1,v1],color:[1,1,1,1]}];
 }

 clear(){
  this.loading=undefined;this.finishedTask=false;
  const record=this.record;this.record=undefined;
  if(record&&this.ui.records[record.id]===record)this.ui.release(record.id);
  this.g.dword(0x76a2fc,0);this.g.word(0x76a2e8,0);this.g.byte(0x76a315,0);
 }
}
