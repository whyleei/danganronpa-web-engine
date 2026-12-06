import {decodeLinInstructionAt,readLinArgumentBlock,type LinInstruction} from '../formats/lin.ts';
import type {LinMachine} from './lin-machine.ts';
import {nativeScanLin,type NativeLinScanState} from './native-lin-scan.ts';
import type {NativeUiGeometry,NativeUiResources,NativeUiTexture,PreparedUiTexture} from './native-ui-resource.ts';

export const NATIVE_PASSWORD_LAYOUT='data/_scr/password4.bnu';
export const NATIVE_PASSWORD_CUES=[0,2,4,5,624] as const;
export function nativePasswordTexture(language:number){
 const suffix=['','_en','_ch','_ha'][language];
 if(suffix===undefined)throw Error('Native AD270 password language unavailable');
 return `data/_cg/password4${suffix}.btx`;
}

type Rect=readonly [number,number,number,number];
type PasswordInput={keys:readonly string[];confirm:boolean;cancel:boolean;up:boolean;down:boolean;left:boolean;right:boolean};
type Bindings<T>={
 read:(path:string)=>Promise<Uint8Array>;texture:(path:string)=>Promise<PreparedUiTexture<T>>;
 current:(machine:LinMachine)=>boolean;lock:()=>((cancelled:boolean)=>void);hud:(visible:boolean)=>void;
 capture:(active:boolean)=>void;freeze:()=>()=>void;input:()=>PasswordInput;keypad:()=>boolean;cue:(id:number)=>void;stopOneShot:()=>void;
};
type Panel<T>={
 machine:LinMachine;resume:number;answer:string;correct:number;incorrect?:number;cancelled?:number;
 release:((cancelled:boolean)=>void)|undefined;thaw:()=>void;assets?:{texture:NativeUiTexture<T>;rects:Rect[]};error?:{cause:unknown};
 phase:'loading'|'entry'|'denied';value:string;column:number;row:number;ticks:number;
};
const keypad=['7','8','9','4','5','6','1','2','3','Escape','0','Backspace','Enter','Enter','Enter'];
const word=(bytes:Uint8Array)=>bytes[0]*256+bytes[1];

/** B17D0/AD270/ADC30. The active LIN borrows its authored result block
 * only after the input task ends. Atlas leases stay in the common UI bank. */
export class NativePasswordPanel<T>{
 private panel?:Panel<T>;
 private job?:Promise<void>;
 private completed=false;
 private readonly ui:NativeUiResources<T>;
 private readonly language:number;
 private readonly bindings:Bindings<T>;
 constructor(ui:NativeUiResources<T>,language:number,bindings:Bindings<T>){
  this.ui=ui;this.language=language;this.bindings=bindings;
 }
 get active(){return !!this.panel;}
 get blocksDispatch(){return this.completed||!!this.panel;}
 settled(){return this.job??Promise.resolve();}

 open(machine:LinMachine,command:LinInstruction,state:NativeLinScanState){
  if(this.panel)throw Error('Native B17D0 password input already active');
  const p=command.operands;
  if(p[2]||p[3]!==4||p[4]||p[5]!==2||p[6]||p[7])throw Error('Native AD270 unsupported password input parameters');
  const file=machine.file,{jump,label}=readLinArgumentBlock(file,command);
  const entries:number[]=[];
  for(let pc=jump.nextOffset;pc<label.offset;){
   const row=nativeScanLin(file,0x7038,pc,state,label.offset);
   if(!row)break;
   pc=row.nextOffset;
   const type=row.operands[0];
   if(type>=1&&type<=3)entries[type]=pc;
   else if(type===0){
    const line=decodeLinInstructionAt(file,pc);
    if(line.opcode!==0x7001)throw Error('Native B17D0 password text marker has no 7001');
    pc=line.nextOffset;
   }
  }
  const first=entries[1]===undefined?undefined:decodeLinInstructionAt(file,entries[1]);
  const answer=first?.opcode===0x7001?file.texts[word(first.operands)]?.replace(/[\r\n]+$/,''):undefined;
  if(!first||!answer||!/^[0-9]{4}$/.test(answer))throw Error('Native ADC30 invalid LIN password entry');
  const panel:Panel<T>={machine,resume:label.nextOffset,answer,correct:first.nextOffset,incorrect:entries[2],cancelled:entries[3],
   release:this.bindings.lock(),thaw:this.bindings.freeze(),phase:'loading',value:'',column:1,row:1,ticks:0};
  this.panel=panel;
  this.bindings.hud(false);
  this.job=this.prepare(panel).catch(cause=>{if(this.panel===panel)panel.error={cause};});
  return {yield:true,nextOffset:panel.resume};
 }

 private async prepare(panel:Panel<T>){
  const source=await this.bindings.read(NATIVE_PASSWORD_LAYOUT);
  if(this.panel!==panel)return;
  if(source.length!==19*16)throw Error('Native AD270 invalid password4.bnu');
  const data=new DataView(source.buffer,source.byteOffset,source.byteLength);
  const rects=Array.from({length:19},(_,i):Rect=>{
   const at=i*16;
   return [data.getInt16(at,true),data.getInt16(at+2,true),data.getInt16(at+4,true),data.getInt16(at+6,true)];
  });
  const path=nativePasswordTexture(this.language);
  const slot=await this.ui.loadResolvedTexture(path,()=>this.bindings.texture(path),true);
  const texture=this.ui.textures.get(slot);
  if(!texture||texture.name!==path)throw Error('Native AD270 password atlas unavailable');
  if(this.panel!==panel){this.ui.releaseTexture(slot);return;}
  panel.assets={rects,texture};
 }

 advance(delta:number){
  this.completed=false;
  const panel=this.panel,b=this.bindings;
  if(!panel)return;
  if(!b.current(panel.machine)||panel.machine.pc!==panel.resume){this.clear();return;}
  if(panel.error){this.clear();throw Error('Native AD270 password preparation failed',panel.error);}
  if(panel.phase==='loading'){
   if(panel.assets){panel.phase='entry';b.capture(true);b.cue(624);panel.release?.(false);panel.release=undefined;}
   return;
  }
  const input=b.input();
  panel.ticks+=delta;
  if(panel.phase==='denied'){
   if(input.confirm||input.cancel||input.keys.some(key=>key==='Enter'||key==='Escape')){b.cue(4);this.finish(panel.incorrect);}
   return;
  }
  if(input.cancel){b.cue(4);this.finish(panel.cancelled);return;}
  const keys=[...input.keys];
  if(b.keypad()){
   const dx=Number(input.right)-Number(input.left),dy=Number(input.down)-Number(input.up);
   if((dx&&panel.row!==4)||dy){
    if(panel.row!==4)panel.column=(panel.column+dx+3)%3;
    panel.row=(panel.row+dy+5)%5;b.cue(5);
   }
  }
  if(input.confirm){
   if(b.keypad())b.cue(2);
   keys.push(b.keypad()?keypad[3*panel.row+panel.column]:'Enter');
  }
  const originalLength=panel.value.length;
  for(const key of keys){
   if(key==='Escape'){b.cue(4);this.finish(panel.cancelled);return;}
   if(key==='Enter'){
    if(!panel.value){this.finish(panel.cancelled);return;}
    if(panel.value===panel.answer){this.finish(panel.correct);return;}
    panel.phase='denied';panel.release=b.lock();b.stopOneShot();b.cue(0);return;
   }
   if(key==='Backspace')panel.value=panel.value.slice(0,-1);
   else if(/^[0-9]$/.test(key)&&panel.value.length<4)panel.value+=key;
  }
  if(panel.value.length!==originalLength)b.cue(5);
 }

 work():NativeUiGeometry<T>[] {
  const panel=this.panel;
  if(!panel?.assets||panel.phase==='loading')return [];
  const {texture,rects}=panel.assets,work:NativeUiGeometry<T>[]=[];
  const place=(index:number,position=index)=>{
   const [u,v,w,h]=rects[index],[x,y]=rects[position];
   const [x0,y0,x1,y1]=[x+1,y+1,x+w-1,y+h-1];
   const [s0,t0,s1,t1]=[(u+1)/texture.width,(v+1)/texture.height,(u+w-1)/texture.width,(v+h-1)/texture.height];
   work.push({texture,bucket:4107,order:work.length,positions:[x0,y0,x1,y0,x0,y1,x1,y1],uvs:[s0,t0,s1,t0,s0,t1,s1,t1],color:[1,1,1,1]});
  };
  place(0);
  for(let i=0;i<panel.value.length;i++)place(1+Number(panel.value[i]),14+i);
  if(panel.value.length<4&&!(Math.floor(panel.ticks/32)&16))place(12,14+panel.value.length);
  if(panel.phase==='denied')place(13,18);
  if(panel.phase==='entry'&&this.bindings.keypad()){
   // 112EE0's native cursor table is laid out on the 460×230 keypad.
   const x=250+460*(panel.row===4?94:94+290*panel.column)/1024;
   const y=304+230*(15+100*panel.row)/512,w=460*(panel.row===4?836:256)/1024,h=230*80/512;
   const alpha=.7+.3*Math.sin(2*Math.PI*(panel.ticks/1920));
   work.push({texture:null,bucket:4120,order:0,positions:[x,y,x+w,y,x,y+h,x+w,y+h],uvs:[0,0,0,0,0,0,0,0],color:[1,1,1,alpha]});
  }
  return work;
 }

 private finish(entry:number|undefined){
  const panel=this.panel!;
  this.clear(false);this.completed=true;
  if(entry!==undefined)panel.machine.enterBorrowed(entry);
 }
 clear(cancelled=true){
  this.completed=false;
  const panel=this.panel;
  if(!panel)return;
  this.panel=undefined;
  this.bindings.capture(false);this.bindings.hud(true);panel.release?.(cancelled);panel.thaw();
  const texture=panel.assets?.texture;
  if(texture&&this.ui.textures.get(texture.slot)===texture)this.ui.releaseTexture(texture.slot);
 }
}
