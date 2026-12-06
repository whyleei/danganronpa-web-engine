import {NativeUiResources} from './native-ui-resource.ts';
import {NATIVE_HEALTH_BINDINGS} from './native-hud-bindings.ts';
import type {NativeGameState} from './native-game-state.ts';
import {nativeHealthHudVisibility} from './native-player-presentation.ts';
const FILES:readonly(readonly[string,number])[]=[['act_hp_bat.pak',28],['act_hp.pak',27],['act_bat_gauge.pak',27],['act_bat_gauge_red.pak',27],['act_bat_pl.pak',27]];
const hero=(n:number)=>n>=1&&n<=3;
/** 09A2E0 signed16 intermediate sums, followed by the original32-bit return. */
export function nativeMaximumHealth(params:Uint8Array,game:NativeGameState,skillValues?:Uint8Array){const pv=new DataView(params.buffer,params.byteOffset,params.length),base=pv.getBigUint64(24,true);if(base>BigInt(params.length)||Number(base)+18>params.length)throw Error('Native health PARAMS outside source');const flags=new DataView(game.bytes.buffer,game.bytes.byteOffset,game.bytes.length).getUint32(0x94,true),skills=skillValues?new DataView(skillValues.buffer,skillValues.byteOffset,skillValues.length):undefined,skill=(offset:number)=>{if(!skills||offset+4>skills.byteLength)throw Error('Native09A2E0 skill table7EBE30 owner unavailable');return skills.getInt32(offset,true);};let hp=((flags&1?skill(4):0)+pv.getInt16(Number(base)+16,true))<<16>>16;hp=((flags&2?skill(84):0)+hp)<<16>>16;return ((flags&4?skill(164):0)+hp)>>>0;}
/** 09A280 reads battery capacity, independently of09A2E0's hearts. */
export function nativeMaximumBattery(params:Uint8Array,game:NativeGameState,skillValues?:Uint8Array){const pv=new DataView(params.buffer,params.byteOffset,params.length),base=pv.getBigUint64(24,true);if(base>BigInt(params.length)||Number(base)+782>params.length)throw Error('Native battery PARAMS outside source');const flags=new DataView(game.bytes.buffer,game.bytes.byteOffset,game.bytes.length).getUint32(0x94,true),skills=skillValues?new DataView(skillValues.buffer,skillValues.byteOffset,skillValues.length):undefined,skill=(offset:number)=>{if(!skills||offset+4>skills.byteLength)throw Error('Native09A280 skill table7EBE30 owner unavailable');return skills.getInt32(offset,true);};let value=((flags&64?skill(484):0)+pv.getInt16(Number(base)+780,true))<<16>>16;value=((flags&128?skill(564):0)+value)<<16>>16;return ((flags&256?skill(644):0)+value)>>>0;}
/** CFA80/CFED0/CF460, part of079A90. This owns actual root bytes and
 * borrows handles from the ONE UI resource owner. Other079A90 stages remain
 * a separate boot dependency; health-prefix readiness is not full boot. */
export class NativeHealthHud<T> {
 readonly bytes=new Uint8Array(80);readonly v=new DataView(this.bytes.buffer);readonly trace:string[]=[];readonly ui:NativeUiResources<T>;
 private game:NativeGameState;private closed=false;private ready=false;private epoch=0;private handles:number[]=[];private pending?:Promise<void>;
 constructor(ui:NativeUiResources<T>,game:NativeGameState){this.ui=ui;this.game=game;}
 private flag(n:number){return this.game.flags[n>>>5]>>>(n&31)&1;}
 get scaleX(){return this.v.getFloat32(52,true);}set scaleX(n:number){this.v.setFloat32(52,n,true);}get scaleY(){return this.v.getFloat32(56,true);}set scaleY(n:number){this.v.setFloat32(56,n,true);}
 get prepared(){return this.ready;}
 requireRoot(){if(!this.ready||this.closed)throw Error('Native CFED0 HUD health prefix not ready');return this;}
 prepareHealthPrefix(){if(this.closed)return Promise.reject(Error('Native HUD owner disposed'));if(this.ready)return Promise.resolve();if(this.pending)return this.pending;this.pending=this.prepare();return this.pending;}
 private async prepare(){const epoch=this.epoch;this.bytes.fill(0);this.v.setUint16(73,1,true);this.bytes[79]=1;this.v.setUint32(52,hero(this.game.nativeBoot.playerModelId)?1054162813:0x3f800000,true);this.v.setUint32(56,this.v.getUint32(52,true),true);this.trace.push('CFA80-root');
  try{for(const [i,[file,kind]]of FILES.entries()){const id=await this.ui.load(file,kind);if(this.closed||epoch!==this.epoch){this.ui.release(id);throw Error('Native HUD preparation cancelled');}this.handles.push(id);this.v.setInt32(24+4*i,id,true);}this.trace.push('CFED0-five-resources');this.configure();this.ready=true;
  }catch(error){for(const id of this.handles)this.ui.release(id);this.handles=[];throw error;}
 }
 private record(index:number){return this.ui.get(this.v.getInt32(24+index*4,true));}
 private configure(){const first=this.record(0).readTextureWord(0),second=this.record(0).readTextureWord(10);for(const [i,[name,x,y]]of NATIVE_HEALTH_BINDINGS.entries()){const r=this.record(i<30?0:i<37?1:i<43?2:3);r.texture(name,i>=8&&i<=29?second:first);if(i>=30&&i<=36){for(let n=0;n<6;n++){const label=name.replace('%03d',String(n).padStart(3,'0'));r.texture(label,first);r.uv(label,x,y);}}else r.uv(name,x,y);}
  for(let n=0;n<6;n++)this.record(4).scale(`p_beta_bat_zab_${n}_1`,1001,1000);this.v.setUint32(44,1102053376,true);this.v.setUint32(48,-1041235968,true);[0,0,192,128,96].forEach((n,i)=>this.record(i).order(n));this.record(2).bytes[293]=1;this.record(3).bytes[293]=1;this.bytes[72]=1;const variant=new DataView(this.game.bytes.buffer,this.game.bytes.byteOffset,this.game.bytes.length).getUint16(6,true);
  if(hero(this.game.nativeBoot.playerModelId)&&!variant&&!this.flag(499)){for(let i=5;i<=29;i++)this.record(0).visibleName(NATIVE_HEALTH_BINDINGS[i][0],false);for(const i of [2,3,4])this.record(i).visible(false);}else if(this.flag(499)){this.scaleX=1;this.scaleY=1;}this.record(4).doubleUv(true);this.trace.push('CF460-texture-uv-visibility');
 }
 /** D03B0/CFB10 health writes precede CF940/CFD00 label seek. Seek replays
  * placement commands, so the missing executor propagates as a real barrier. */
 initializePlayerHealth(params:Uint8Array,smallHud:boolean,skillValues?:Uint8Array){this.requireRoot();const max=nativeMaximumHealth(params,this.game,skillValues)<<16>>16,hp=this.game.playerHealth,r=this.record(1);for(let n=0;n<6;n++){r.visibleName(`p_hp_off_${String(n).padStart(3,'0')}`,n+1<=max);r.visibleName(`p_hp_on_${String(n).padStart(3,'0')}`,n+1<=hp);}const old=this.v.getInt32(64,true);
  if(old>hp){for(let n=0;n<6;n++)r.visibleName(`p_hp_on_${String(n).padStart(3,'0')}_dmg`,n+1===old);}else if(old<hp){for(let n=0;n<6;n++)for(const pattern of ['p_hp_flash_','p_hp_kira_0_','p_hp_kira_1_','p_hp_kira_2_'])r.visibleName(pattern+String(n).padStart(3,'0'),n+1===hp);}this.v.setInt32(64,hp,true);this.trace.push('BECC0-D03B0-CFB10-health');
  if(this.bytes[73]){const label=smallHud?'fl_jeno_in':this.flag(499)?'fl_vs_in':'fl_komaru_in';for(const i of [0,1,4])this.record(i).seekLabel(label);if(smallHud||!this.flag(499)){for(const i of [2,3]){this.record(i).v.setFloat32(68,i===2?this.scaleX:this.scaleY,true);this.record(i).v.setFloat32(72,1,true);}}this.v.setUint16(73,0,true);}if(!this.bytes[74])this.bytes[74]=1;this.trace.push('BECC0-HUD-entry');
 }
 /** BED00 -> D0490. Update the already loaded heart record and seek the
  * damage or healing timeline only on a change in the canonical save value. */
 refreshPlayerHealth(smallHud:boolean){
  this.requireRoot();
  const old=this.v.getInt32(64,true),hp=this.game.playerHealth;
  if(old===hp)return;
  const record=this.record(1),style=this.flag(499)?'vs':'komaru';
  for(let i=0;i<6;i++){
   const id=String(i).padStart(3,'0');
   record.visibleName(`p_hp_on_${id}`,i<hp);
   if(old>hp)record.visibleName(`p_hp_on_${id}_dmg`,i+1===old);
   else for(const prefix of ['p_hp_flash_','p_hp_kira_0_','p_hp_kira_1_','p_hp_kira_2_'])
    record.visibleName(prefix+id,i+1===hp);
  }
  if(old<hp)record.seekLabel(smallHud?'fl_jeno_hp_heal':`fl_${style}_hp_heal`);
  else if(!smallHud)record.seekLabel(`fl_${style}_hp_dmg`);
  this.v.setInt32(64,hp,true);
  this.trace.push('BED00-D0490-health');
 }
 /** BF590 ->D00B0/D0460/CFF50. Hero/no-partner normal gauge returns
  * without a seek in native code. Other gauge paths need0802C0 or duel owner. */
 refreshBattery(params:Uint8Array,skillValues?:Uint8Array,battery?:{charge:number;progress:number}){
  this.requireRoot();
  const save=new DataView(this.game.bytes.buffer,this.game.bytes.byteOffset,this.game.bytes.length);
  const partner=save.getUint16(6,true),isHero=hero(this.game.nativeBoot.playerModelId),duel=!!this.flag(499);
  const max=nativeMaximumBattery(params,this.game,skillValues)<<16>>16;
  if((isHero&&!partner)||!duel){
   for(let n=1;n<=3;n++)this.record(0).visibleName(`p_hp_bat_line_${n}`,max>=n+3&&max<=6);
   for(let n=12;n<=29;n++)this.record(0).visibleName(NATIVE_HEALTH_BINDINGS[n][0],max===6||max===5&&n<23||max===4&&n<17);
   for(let n=58;n<=66;n++)this.record(4).visibleName(NATIVE_HEALTH_BINDINGS[n][0],max===6||max===5&&n<64||max===4&&n<61);
   this.trace.push('BF590-D00B0-capacity');
  }
  this.trace.push('BF590-D0460-query');
  this.updateBatteryFrames(params,skillValues,battery);
  this.trace.push('BF590-CFF50-native-return');
 }
 /** CFF50 also runs while the health timeline is seeking its outro. */
 updateBatteryFrames(params:Uint8Array,skillValues?:Uint8Array,battery?:{charge:number;progress:number}){
  this.requireRoot();
  const partner=new DataView(this.game.bytes.buffer,this.game.bytes.byteOffset,this.game.bytes.byteLength).getUint16(6,true),
   isHero=hero(this.game.nativeBoot.playerModelId),duel=!!this.flag(499);
  if(duel)throw Error('Native CFF50 duel gauge owner unavailable');
  if(!isHero||partner){
   if(!battery)throw Error('Native 0802C0 gauge sample unavailable');
   const max=nativeMaximumBattery(params,this.game,skillValues)<<16>>16;
   const progress=battery.charge>=max?0:Math.trunc(battery.progress);
   const frame=Math.max(1,100*(6-battery.charge)-progress);
   this.record(2).seekFrame(frame);this.record(3).seekFrame(frame);
   if(this.v.getInt32(60,true)===5)this.v.setInt32(68,progress,true);
  }
 }
 /** CFE10 starts the form-specific health outro once, without releasing UI. */
 advanceHidden(){
  this.requireRoot();
  if(this.bytes[73]){
   const label=this.flag(499)?'fl_vs_out':'fl_komaru_out';
   for(const index of [0,1,4])this.record(index).seekLabel(label);
   this.v.setUint16(73,0,true);
  }
  this.bytes[74]=1;
 }
 setVisible(visible:boolean){this.requireRoot();nativeHealthHudVisibility({initialized:!!this.bytes[72],flag499:!!this.flag(499),visible},show=>{for(let i=5;i<=29;i++)this.record(0).visibleName(NATIVE_HEALTH_BINDINGS[i][0],show);for(const i of [2,3,4])this.record(i).visible(show);});}
 /** D0700 uses the existing health timelines during the camera takeover. */
 showForWorldCamera(visible:boolean,smallHud:boolean){
  this.requireRoot();this.bytes[79]=Number(visible);
  const style=this.flag(499)?'vs':(visible?smallHud:!hero(this.game.nativeBoot.playerModelId))?'jeno':'komaru';
  this.v.setInt32(60,visible?(style==='jeno'?4:0):(style==='jeno'?6:1),true);
  const label=`fl_${style}_${visible?'in':'out'}`;
  for(const index of [0,1,4])this.record(index).seekLabel(label);
  if(visible&&style!=='vs')for(const index of [2,3]){
   const v=this.record(index).v;v.setFloat32(68,index===2?this.scaleX:this.scaleY,true);v.setFloat32(72,1,true);
  }
  this.v.setUint16(73,0,true);if(!this.bytes[74])this.bytes[74]=1;
 }
 /** D0800 root destruction, after the07F540 sweep. The common UI owner
  * remains reusable; protected resource policy still belongs to ui. */
 releaseForModeExit(){this.epoch++;for(const id of this.handles)this.ui.releaseWithProtection(id);this.handles=[];this.ready=false;this.pending=undefined;this.bytes.fill(0);this.trace.push('D0800-root-release');}
 dispose(){if(this.closed)return;this.closed=true;this.epoch++;for(const id of this.handles)this.ui.release(id);this.handles=[];this.ready=false;}
}
