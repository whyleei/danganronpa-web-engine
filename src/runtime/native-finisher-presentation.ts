import type {NativeMotionChannel} from './native-motion.ts';
import type {NativeRandom} from './native-random.ts';
import {nativeUiTextureRegion} from './dialogue-window.ts';
import {nativeUiResourcePath,type NativeUiQuadWork,type NativeUiResource,type NativeUiResources,type NativeUiTexture} from './native-ui-resource.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {WorldPoint} from './native-world-state.ts';

export const NATIVE_FINISHER_TABLE='data/_dat/chokkin64.bnd';
const doorPak='choki_act_001_doo.pak';
export const NATIVE_FINISHER_DOOR_UV='choki_act_001_doo.bct';
const fadePak='choki_act_001_fade.pak';
const eyeOverlay='i_choki_eye_kuma';

type MotionMarker=Pick<NativeMotionChannel,'commands'|'flags'>;
type BackgroundRecipe={
 index:number;file:string;width:number;height:number;x:number;y:number;repeat:number;direction:number;initialSpeed:number;velocities:number[];
};
type FinisherStyle={
 id:number;damage:number;fadeInColor:number;fadeOutColor:number;effect:number;effectJoint:number;
 movies:{file:string;order:number}[];
 backgrounds:BackgroundRecipe[];
 cues:readonly [readonly (readonly number[])[],readonly (readonly number[])[]];
};

/** CHOKKIN64 as consumed by 04A5C0, 048AA0, 048D60 and 049F30. */
export class NativeFinisherTable {
 private readonly source:Uint8Array;
 private readonly data:DataView;
 private readonly styleOffset:number;
 private readonly cueTables:readonly [Map<number,readonly number[]>,Map<number,readonly number[]>];
 constructor(source:Uint8Array){
  this.source=source;
  this.data=new DataView(source.buffer,source.byteOffset,source.byteLength);
  this.styleOffset=this.pointer(24,6*88);
  this.cueTables=[this.readCues(40),this.readCues(56)];
 }
 private pointer(offset:number,length:number,optional=false){
  const at=Number(this.data.getBigUint64(offset,true));
  if(!at&&optional)return 0;
  if(!Number.isSafeInteger(at)||at<1||at+length>this.source.length)throw Error('Native CHOKKIN64 pointer outside source');
  return at;
 }
 private name(offset:number,extension:'.pak'|'.btx'){
  const end=this.source.indexOf(0,offset);
  if(end<offset)throw Error('Native CHOKKIN64 unterminated resource name');
  const name=new TextDecoder().decode(this.source.subarray(offset,end));
  if(!/^[a-z0-9_]+\.[a-z]{3}$/i.test(name)||!name.toLowerCase().endsWith(extension))
   throw Error('Native CHOKKIN64 malformed resource name');
  return name.toLowerCase();
 }
 private readCues(pointer:number){
  const cues=new Map<number,readonly number[]>();
  for(let at=this.pointer(pointer,2);at+2<=this.source.length;at+=12){
   const id=this.data.getInt16(at,true);
   if(id===-1)return cues;
   if(id<0||at+12>this.source.length||cues.has(id))throw Error('Native CHOKKIN64 malformed cue row');
   const choices:number[]=[];
   for(let i=1;i<=5;i++){
    const cue=this.data.getInt16(at+2*i,true);
    if(cue===-1)break;
    if(cue<0)throw Error('Native CHOKKIN64 invalid cue');
    choices.push(cue);
   }
   cues.set(id,choices);
  }
  throw Error('Native CHOKKIN64 unterminated cue table');
 }
 style(id:number):FinisherStyle{
  if(!Number.isInteger(id)||id<0||id>=6)throw Error('Native CHOKKIN64 style outside table');
  const at=this.styleOffset+88*id,movies:FinisherStyle['movies']=[];
  for(let i=0;i<5;i++){
   const name=this.pointer(at+32+8*i,1,true);
   if(!name)break;
   movies.push({file:this.name(name,'.pak'),order:this.data.getInt16(at+72+2*i,true)});
  }
  if(!movies.length)throw Error('Native CHOKKIN64 style has no movie');
  const cueSteps=(source:number)=>{
   const steps:(readonly number[])[]=[];
   for(let i=0;i<5;i++){
    const clue=this.data.getInt16(at+12+10*source+2*i,true);
    if(clue===-1)break;
    steps.push(this.cueTables[source].get(clue)??[]); // 049F30 consumes unmatched clues.
   }
   return steps;
  };
  return {id,damage:this.data.getInt32(at,true),fadeInColor:this.data.getInt16(at+4,true),
   fadeOutColor:this.data.getInt16(at+6,true),effect:this.data.getInt16(at+8,true),effectJoint:this.data.getInt16(at+10,true),
   movies,backgrounds:this.backgrounds(id),cues:[cueSteps(0),cueSteps(1)]};
 }
 private backgrounds(id:number){
  const v=this.data,base=this.pointer(72+16*id,8*48),layers:BackgroundRecipe[]=[];
  for(let index=0;index<7;index++){
   const at=base+48*(index+1),name=this.pointer(at,1,true);
   if(!name)continue;
   const width=v.getInt16(at+8,true),height=v.getInt16(at+10,true),x=v.getFloat32(at+12,true),y=v.getFloat32(at+16,true);
   const velocities=Array.from({length:5},(_,i)=>v.getFloat32(at+20+4*i,true));
   const initialSpeed=v.getInt16(at+42,true)-1,direction=v.getInt16(at+40,true);
   if(width<1||height<1||initialSpeed<0||initialSpeed>=velocities.length||![x,y,...velocities].every(Number.isFinite))
    throw Error('Native CHOKKIN64 invalid background recipe');
   const repeat=v.getInt16(at+44,true)?Math.trunc(960/width)+2:1;
   layers.push({index,file:this.name(name,'.btx'),width,height,x,y,velocities,initialSpeed,direction,repeat});
  }
  return layers;
 }
}

const eyeNames:Readonly<Record<number,string>>={
 9:'teisatsu',11:'bakudan',16:'furyouhin',17:'shield',19:'ball',20:'bousou',21:'hikouhei',
 34:'normal_metal',35:'teisatsu_metal',36:'bakudan_metal',37:'shield_metal',38:'ball_metal',39:'hikouhei_metal',
 77:'kotoko',78:'kotoko',79:'kotoko',
};
const eyePath=(suffix:string)=>'choki_eye_'+suffix+'.btx';
export const NATIVE_FINISHER_EYE_TEXTURES=[...new Set(['normal',...Object.values(eyeNames)])].map(eyePath);
type Active<T>={
 style:FinisherStyle;records:NativeUiResource<T>[];eye?:NativeUiTexture<T>;current:number;cueSteps:[number,number];ready:boolean;
 layers:BackgroundLayer<T>[];
 emitter?:NativeEmitterHandle;
 pulse:boolean;
};
type BackgroundLayer<T>={
 recipe:BackgroundRecipe;texture:NativeUiTexture<T>;uvs:number[];x:number;direction:number;speed:number;visible:boolean;
};
const backgroundBuckets=[0,1,1,1,1,2,4099];
const directionMarkers=[0x1000000,0x2000000,0x4000000];
const speedMarkers=[0x8000000,0x10000000,0x20000000,0x40000000,0x80000000];
type Bindings<T>={
 ui:NativeUiResources<T>;language:number;exists:(path:string)=>Promise<boolean>;
 device:()=>number;random:NativeRandom;cue:(id:number)=>void;
 prepareEffect:(id:number)=>Promise<void>;startEffect:(id:number,origin:WorldPoint)=>NativeEmitterHandle|undefined;
 fadeBusy:()=>boolean;fade:(out:boolean,ticks:number,color:number)=>void;
};
type EffectPose={origin:WorldPoint;eye:WorldPoint;bone:(id:number)=>WorldPoint};

/** 048AA0/048D60/049F30 render the authored rolls on the shared LLFS pass.
 * The cutscene's two canonical motion channels supply the playback markers. */
export class NativeFinisherPresentation<T> {
 private active?:Active<T>;
 private readonly bindings:Bindings<T>;
 constructor(bindings:Bindings<T>){this.bindings=bindings;}

 async open(style:FinisherStyle,targetId:number,publish=true){
  if(this.active)throw Error('Native C3C00 finisher presentation already owned');
  const active:Active<T>={style,records:[],current:0,cueSteps:[0,0],ready:false,layers:[],pulse:false};
  this.active=active;
  const {ui,exists,language}=this.bindings;
  try{
   if(style.effect)await this.bindings.prepareEffect(style.effect);
   if(this.active!==active)return false;
   for(const recipe of style.backgrounds){
    const slot=await ui.loadTexture(recipe.file,22);
    if(this.active!==active){ui.releaseTexture(slot);return false;}
    const texture=ui.textures.get(slot)!;
    const uv=nativeUiTextureRegion({x:0,y:0,width:recipe.width,height:recipe.height},texture.width,texture.height,false);
    const u=uv.x/texture.width,v=uv.y/texture.height,u1=(uv.x+uv.width)/texture.width,v1=(uv.y+uv.height)/texture.height;
    active.layers.push({recipe,texture,uvs:[u,v,u1,v,u,v1,u1,v1],
     x:recipe.x,direction:recipe.direction,speed:recipe.initialSpeed,visible:true});
   }
   for(const {file}of style.movies){
    const kind=await exists(nativeUiResourcePath(file,27,language))?27:28;
    if(this.active!==active)return false;
    const record=ui.get(await ui.load(file,kind));
    if(this.active!==active){ui.release(record.id);return false;}
    active.records.push(record);
    record.visible(false);
    if(file===fadePak){
     record.texture('i_beta',record.textureSlot(0));
     for(const name of ['i_choki_fade_r','i_choki_fade_l'])record.texture(name,record.textureSlot(1));
     record.bytes[292]=1;
    }
    if(file===doorPak){
     const bytes=await ui.read(NATIVE_FINISHER_DOOR_UV,18);
     if(this.active!==active)return false;
     this.configureDoor(record,bytes);
    }
   }
   if(style.id===4){
    const id=await ui.loadTexture(eyePath(eyeNames[targetId]??'normal'),22);
    if(this.active!==active){ui.releaseTexture(id);return false;}
    active.eye=ui.textures.get(id)!;
   }
   active.ready=true;
   if(publish)this.show();
   return true;
  }catch(error){
   if(this.active!==active)return false;
   this.close();
   throw error;
  }
 }
 show(){
  const active=this.active;
  if(!active?.ready||active.current)throw Error('Native 048D60 finisher presentation cannot be published');
  this.nextMovie(active);
 }
 private configureDoor(record:NativeUiResource<T>,coordinates:Uint8Array){
  const count=this.bindings.device()===1?5:3;
  if(coordinates.byteLength<16*(count-1)+4)throw Error('Native C3C60 door atlas rows unavailable for input device');
  const view=new DataView(coordinates.buffer,coordinates.byteOffset,coordinates.byteLength);
  record.texture('i_beta',record.textureSlot(0));
  for(let i=0;i<count;i++){
   const name='p_choki_genki_00'+i+'_tx',offset=i*16;
   record.texture(name,record.textureSlot(1));
   record.uv(name,view.getInt16(offset,true),view.getInt16(offset+2,true));
  }
 }
 private nextMovie(active:Active<T>){
  const index=active.current,movie=active.records[index];
  if(!movie)return;
  movie.order(active.style.movies[index].order);
  movie.seekLabel('fl_in');
  if(active.eye&&index===2)movie.texture(eyeOverlay,active.eye.slot);
  movie.visible(true);
  active.current++;
 }
 advance(player:MotionMarker,target:MotionMarker,clock:Pick<NativeWorldClock,'normalizedDelta'>,pose?:EffectPose){
  const active=this.active;
  if(!active?.current)return;
  for(const [index,model] of [player,target].entries()){
   if(!(model.flags&4)||!(model.commands&0x1000))continue;
   const choices=active.style.cues[index][active.cueSteps[index]];
   if(!choices)continue;
   const {random,cue}=this.bindings;
   if(choices.length)cue(choices[random.inclusive(0,choices.length-1)]);
   active.cueSteps[index]++;
  }
  const playerCommands=player.flags&4?player.commands:0;
  const targetCommands=target.flags&4?target.commands:0;
  this.advanceEffects(active,playerCommands,pose);
  if(playerCommands&0x10000000&&active.style.id===4)active.records[1].seekLabel('fl_stop');
  this.advanceBackgrounds(active,targetCommands,!!(playerCommands&0x10000000),clock.normalizedDelta);
  if(playerCommands&0x8000000)this.nextMovie(active);
 }
 /** 0498E0 follows the presented joint after 032070's half-unit
  * displacement toward the current camera. The existing BPE owns ageing. */
 private advanceEffects(active:Active<T>,commands:number,pose?:EffectPose){
  const {startEffect,fadeBusy,fade}=this.bindings;
  const id=active.style.effect;
  if(id&&commands&0x1000000){
   if(!pose)throw Error('Native 0498E0 finisher effect pose unavailable');
   active.emitter??=startEffect(id,pose.origin);
  }else if(commands&0x2000000){
   active.emitter?.stop();
   active.emitter=undefined;
  }
  if(active.emitter){
   if(!pose)throw Error('Native 0498E0 finisher effect pose unavailable');
   const joint=pose.bone(active.style.effectJoint);
   const x=pose.eye[0]-joint[0],y=pose.eye[1]-joint[1],z=pose.eye[2]-joint[2];
   const scale=.5/(Math.hypot(x,y,z)||1);
   active.emitter.move([joint[0]+x*scale,joint[1]+y*scale,joint[2]+z*scale]);
  }
  if(active.pulse&&!fadeBusy()){fade(false,15,6);active.pulse=false;}
  if(commands&0x4000000){fade(true,5,6);active.pulse=true;}
 }
 /** 049500 updates direction and speed from the target's keys before drawing
  * the seven strips. 049850–049883 repeats the scrolling foreground tiles. */
 private advanceBackgrounds(active:Active<T>,commands:number,hideFlowers:boolean,delta:number){
  if(!Number.isFinite(delta)||delta<0)throw Error('Native 049500 invalid clock sample');
  const f=Math.fround;
  for(const layer of active.layers){
   const {recipe}=layer,index=recipe.index;
   const family=index<5?(index===0?0:0x800000):index===5?0x400000:0x200000;
   if(commands&family){
    const direction=directionMarkers.findIndex(mask=>commands&mask);
    const speed=speedMarkers.findIndex(mask=>commands&mask);
    if(direction>=0)layer.direction=direction===0?-1:direction===1?1:0;
    if(speed>=0)layer.speed=speed;
   }
   if(hideFlowers&&index===6)layer.visible=false;
   if(!layer.visible)continue;
   layer.x=f(layer.x+f(f(recipe.velocities[layer.speed]*layer.direction)*delta));
   const max=recipe.repeat===1?960:recipe.width,min=recipe.repeat===1?-512:-recipe.width;
   if(layer.x>max)layer.x=recipe.repeat===1?f(f(layer.x-960)-512):f(layer.x-max);
   else if(layer.x<min)layer.x=recipe.repeat===1?f(f(layer.x+512)+960):f(layer.x-min);
  }
 }
 /** Borrow geometry for the existing renderer without advancing presentation. */
 backgroundWork():NativeUiQuadWork<T>[] {
  const active=this.active;
  if(!active?.current)return [];
  const out:NativeUiQuadWork<T>[]=[];
  for(const {recipe,texture,uvs,x,visible}of active.layers){
   if(!visible)continue;
   const {index,width,height,repeat}=recipe,y=Math.trunc(recipe.y),bucket=backgroundBuckets[index];
   const firstX=Math.trunc(x)-(repeat>1&&x>=0?width:0);
   const displayWidth=index===0?960:width,displayHeight=index===0&&active.style.id===5?544:height;
   for(let tile=0;tile<repeat;tile++){
    const left=firstX+tile*width,right=left+displayWidth,bottom=y+displayHeight;
    out.push({texture,bucket,order:0,positions:[left,y,right,y,left,bottom,right,bottom],uvs,color:[1,1,1,1]});
   }
  }
  return out;
 }
 close(){
  const active=this.active;
  this.active=undefined;
  if(!active)return;
  const {ui}=this.bindings;
  active.emitter?.stop();
  for(const record of active.records)if(ui.records[record.id]===record)ui.release(record.id);
  for(const {texture}of active.layers)if(ui.textures.get(texture.slot)===texture)ui.releaseTexture(texture.slot);
  if(active.eye&&ui.textures.get(active.eye.slot)===active.eye)ui.releaseTexture(active.eye.slot);
 }
}
