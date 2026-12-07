import type {NativeGameState} from './native-game-state.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeUiGeometry,NativeUiResources,NativeUiTexture} from './native-ui-resource.ts';

const f=Math.fround;
const nativeMilliseconds=(ms:number)=>f(f(f(ms/1000)*60)*32);
const circle=Array.from({length:361},(_,i)=>[Math.cos(i*Math.PI/180),Math.sin(i*Math.PI/180)] as const);
const square=[224,16,736,16,224,528,736,528],uvs=[0,0,1,0,0,1,1,1],white=[1,1,1,1];
export const NATIVE_DEATH_RESCUE_UI=Array.from({length:3},(_,level)=>[
 `danger_circle_${level}_y.btx`,`danger_circle_${level}_b.btx`,
] as const);
export const NATIVE_DEATH_RESCUE_LIN='e00_000_101.lin';
export const NATIVE_DEATH_RESCUE_CUES=[28,819,820,821,822,823,1119,1120,1121,1122,1129] as const;
type RescueResult=0|1|2;
type RescueStage='idle'|'intro'|'attempt'|'feedback'|'done';
type RescueClock={stop():void;setControl(name:string,value:number):void};
type RescueBindings={cue:(id:number)=>void;startClock:()=>RescueClock|undefined;hud:(label:0|1|2|3|4)=>void};

/** 04C490 uses the original PARAMS64 windows. No game clock is advanced
 * while the auxiliary UI owns 802BE8 bit 2. */
export function nativeDeathRescueTiming(params:Uint8Array,level:number){
 const data=new DataView(params.buffer,params.byteOffset,params.byteLength),base=Number(data.getBigUint64(24,true));
 if(!Number.isInteger(level)||level<0||level>2||!Number.isSafeInteger(base)||base+864>data.byteLength)
  throw Error('Native 04C490 missing rescue timing table');
 const units=nativeMilliseconds,at=base+816+16*level;
 const [wideStart,wideEnd,narrowStart,narrowEnd]=[0,4,8,12].map(offset=>data.getInt32(at+offset,true));
 const duration=data.getInt32(base+808,true),step=duration-(narrowEnd+10);
 return {wideStart:units(wideStart),wideEnd:units(wideEnd),narrowStart:units(narrowStart),narrowEnd:units(narrowEnd),
  duration:units(step+duration-66*Math.trunc(step/66))};
}

/** 04D140 shares the 04C490 windows and uses the unadjusted period. */
export function nativeEndingCircleTiming(params:Uint8Array,level:number){
 const timing=nativeDeathRescueTiming(params,level);
 const data=new DataView(params.buffer,params.byteOffset,params.byteLength);
 return {start:timing.wideStart,end:timing.wideEnd,duration:nativeMilliseconds(data.getInt32(Number(data.getBigUint64(24,true))+808,true))};
}

/** 04C270's two texture jobs and 04C030's projected ring. */
export function nativeDangerCircleWork<T>(ui:NativeUiResources<T>,slots:readonly number[],battery:number,
 globals:NativePlayerStartupGlobals,fraction?:number):NativeUiGeometry<T>[] {
 const work:NativeUiGeometry<T>[]=slots.slice(battery>0?0:1).map((slot,index)=>({
  texture:ui.textures.get(slot) as NativeUiTexture<T>,bucket:4101,order:index,positions:square,uvs,color:white,
 }));
 if(fraction===undefined||fraction<=0)return work;
 const projection=272*globals.readFloat(0x802cbc)/Math.tan(globals.readFloat(0x802cf0)*.5);
 const pixels=projection*(fraction*.5)/.6;
 if(!Number.isFinite(pixels)||pixels<=0)return work;
 const outer=pixels+.5,inner=Math.max(0,pixels-.5),color=[1,1,1,128/255];
 for(let i=0;i<360;i++){
  const [a,b]=circle[i],[c,d]=circle[i+1];
  work.push({texture:null,bucket:4102,order:i,
   positions:[480+a*outer,272+b*outer,480+c*outer,272+d*outer,480+a*inner,272+b*inner,480+c*inner,272+d*inner],uvs,color});
 }
 return work;
}

/** 04C270's two screen work items and 04C030's camera-facing ring share the
 * existing texture bank and logical UI viewport. */
export class NativeDeathRescue<T>{
 private slots:number[]=[];
 private loading?:Promise<void>;
 private closed=false;
 private failure?:{cause:unknown};
 private timing?:ReturnType<typeof nativeDeathRescueTiming>;
 private stage:RescueStage='idle';
 private remaining=0;
 private feedback=0;
 private result?:RescueResult;
 private sound?:RescueClock;
 private readonly ui:NativeUiResources<T>;
 private readonly game:NativeGameState;
 private readonly globals:NativePlayerStartupGlobals;
 private readonly params:Uint8Array;
 private readonly bindings:RescueBindings;
 constructor(ui:NativeUiResources<T>,game:NativeGameState,globals:NativePlayerStartupGlobals,params:Uint8Array,bindings:RescueBindings){
  this.ui=ui;this.game=game;this.globals=globals;this.params=params;this.bindings=bindings;
 }
 get status(){return {stage:this.stage,remaining:this.remaining,feedback:this.feedback,result:this.result,timing:this.timing};}
 get ready(){
  if(this.failure)throw Error('Native 04F0D0 rescue atlas preparation failed',{cause:this.failure.cause});
  return this.slots.length===2&&!this.closed;
 }
 settled(){return this.loading;}
 prepare(){
  if(this.loading||this.slots.length)throw Error('Native 04F0D0 rescue already owns textures');
  this.closed=false;this.failure=undefined;this.result=undefined;
  const level=Number(this.game.hasSkill(26))+Number(this.game.hasSkill(27));
  this.timing=nativeDeathRescueTiming(this.params,level);
  this.remaining=this.timing.duration;this.feedback=0;
  this.loading=(async()=>{
   for(const file of NATIVE_DEATH_RESCUE_UI[level]){
    const slot=await this.ui.loadTexture(file,22);
    if(this.closed){if(this.ui.textures.has(slot))this.ui.releaseTexture(slot);return;}
    this.slots.push(slot);
   }
  })().catch(cause=>{if(!this.closed)this.failure={cause};this.releaseTextures();})
   .finally(()=>{this.loading=undefined;});
 }
 showDanger(){this.bindings.hud(0);}
 intro(){this.stage='intro';this.bindings.hud(1);}
 start(){
  if(!this.ready||this.stage!=='intro')throw Error('Native 04E4E0 rescue is not ready');
  this.sound=this.bindings.startClock();
  this.stage='attempt';
 }
 advance(delta:number,pressed:boolean){
  const g=this.globals;
  if(this.stage==='attempt'){
   const {wideStart,wideEnd,narrowStart,narrowEnd}=this.timing!;
   const speed=g.readFloat(0x7b93cc),time=this.remaining=Math.max(0,f(this.remaining-f(speed*32)));
   // 04E706–04E71A publishes the remaining fraction to the current SE slot.
   this.sound?.setControl('deadCircle_speed',f(time/this.timing!.duration));
   if(!pressed&&time>0)return;
   let result:RescueResult=0;
   if(pressed&&wideStart>=time&&time>=wideEnd)
    result=narrowStart>=time&&time>=narrowEnd?2:this.game.playerBattery>0?1:0;
   this.result=result;this.feedback=pressed?960:0;
   this.bindings.cue(pressed?[1120,1121,1122][result]:1129);
   this.stage='feedback';
   if(pressed)g.float(0x7b93cc,result?Math.min(2,f(speed+.5)):1);
   return;
  }
  if(this.stage!=='feedback')return;
  if(this.feedback>0){this.feedback-=delta;return;}
  this.stage='done';
  this.bindings.hud(this.result===2?3:this.result===1?2:4);
  this.sound?.stop();this.sound=undefined;
  this.releaseTextures();
  return this.result;
 }
 work():NativeUiGeometry<T>[] {
  if(!this.ready||this.stage==='idle'||this.stage==='done')return [];
  const fraction=this.stage==='intro'||this.feedback>0&&(Math.trunc(this.feedback/160)&1)?undefined:this.remaining/this.timing!.duration;
  return nativeDangerCircleWork(this.ui,this.slots,this.game.playerBattery,this.globals,fraction);
 }
 private releaseTextures(){for(const slot of this.slots.splice(0))if(this.ui.textures.has(slot))this.ui.releaseTexture(slot);}
 dispose(){
  this.closed=true;this.stage='idle';this.failure=undefined;
  this.sound?.stop();this.sound=undefined;
  this.releaseTextures();
 }
}
