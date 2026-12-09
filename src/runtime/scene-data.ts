/** Steam BND tables and EV8 placement recovery. No scene filenames/coordinates
 * are inferred from naming conventions. Evidence: lin-world/04B870,06F0E0,
 * 072490,0728E0,075150,0751D0,B7010,A4300,A8220. */
class Bytes {
 readonly data:Uint8Array; readonly view:DataView;
 constructor(data:Uint8Array){this.data=data;this.view=new DataView(data.buffer,data.byteOffset,data.byteLength);}
 need(o:number,n:number){if(!Number.isSafeInteger(o)||!Number.isSafeInteger(n)||o<0||n<0||o+n>this.data.length)throw new Error('Scene data outside source');}
 u16(o:number){this.need(o,2);return this.view.getUint16(o,true);} i16(o:number){this.need(o,2);return this.view.getInt16(o,true);}
 u32(o:number){this.need(o,4);return this.view.getUint32(o,true);}
 ptr(o:number){this.need(o,8);const p=this.view.getBigUint64(o,true);if(p>BigInt(this.data.length))throw new Error('Scene pointer outside source');return Number(p);}
 nameBytes(o:number,max=256){
  this.need(o,1);let end=o;
  while(end<this.data.length&&end-o<max&&this.data[end])end++;
  if(end===this.data.length||end-o===max)throw new Error('Unterminated scene name');
  return this.data.subarray(o,end);
 }
 str(o:number,max=256,fatal=true){return o?new TextDecoder('shift_jis',{fatal}).decode(this.nameBytes(o,max)):'';}
 matchesName(o:number,name:Uint8Array){return !!o&&this.nameBytes(o).length===name.length&&name.every((byte,index)=>this.data[o+index]===byte);}
}
export class NativeSceneTables {
 private maps:Bytes;private events:Bytes;private characters:Bytes;private models:Bytes;
 constructor(maps:Uint8Array,events:Uint8Array,characters:Uint8Array,models:Uint8Array){this.maps=new Bytes(maps);this.events=new Bytes(events);this.characters=new Bytes(characters);this.models=new Bytes(models);}
 private record(b:Bytes,id:number,stride:number){const count=b.u32(32),base=b.ptr(24);if(!Number.isInteger(id)||id<0||id>=count||count>65535)throw new Error('Scene table ID out of range');b.need(base,count*stride);return base+id*stride;}
 map(id:number){const b=this.maps,r=this.record(b,id,104),file=b.str(b.ptr(r));if(!/^[a-z0-9_]+\.bnm$/i.test(file))throw new Error('Map has no supported geometry');return {id,file,group:b.u32(r+88),name:b.str(b.ptr(r+96))};}
 event(id:number){const b=this.events,r=this.record(b,id,24),file=b.str(b.ptr(r));if(!/^[a-z0-9_]+\.ev8$/i.test(file))throw new Error('Invalid event resource');return {id,file,flags:b.u32(r+8)};}
 character(id:number){const b=this.characters,r=this.record(b,id,72);return {id,body:b.i16(r),face:{model:b.i16(r+6),bone:b.i16(r+8)},hair:{model:b.i16(r+12),bone:b.i16(r+14)},accessories:[{model:b.i16(r+18),bone:b.i16(r+22)},{model:b.i16(r+20),bone:b.i16(r+24)}],name:b.str(b.ptr(r+64))};}
 characterByName(name:string){for(let id=1;id<this.characters.u32(32);id++){const c=this.character(id);if(c.name===name)return c;}throw new Error('EV8 character missing from CHARACTER64: '+name);}
 /** 075150 matches the first DSOCHR record against CHARACTER64 until its sentinel. */
 eventCharacterId(record:Uint8Array){
  const name=new Bytes(record).nameBytes(2560,32),b=this.characters;
  if(!name.length)return 0;
  for(let id=0;id<b.u32(32);id++){
   const at=this.record(b,id,72);
   if(b.u16(at)===0xffff)break;
   if(b.matchesName(b.ptr(at+64),name))return id;
  }
  return 0;
 }
 /** 0750D0 distinguishes an absent name (-1) from an unmatched name (0). */
 eventCharacterMotionSetId(record:Uint8Array){
  const name=new Bytes(record).nameBytes(2592,32);
  if(!name.length)return -1;
  const b=this.characters,base=b.ptr(40),count=b.u32(48);
  b.need(base,count*24);
  for(let id=0;id<count;id++){
   const at=base+24*id;
   if(b.u16(at+2)===0xffff)break;
   if(b.matchesName(b.ptr(at+16),name))return id;
  }
  return 0;
 }
 /** 0735D0 preloads set 0 for the first named record only. */
 eventCharacterMotionSets(records:readonly Uint8Array[]){
  const banks=new Set<number>();
  for(const [index,record] of records.entries()){
   const bank=this.eventCharacterMotionSetId(record);
   if(bank>0||(index===0&&bank===0))banks.add(bank);
  }
  return banks;
 }
 // CHARACTER64 secondary row selected by primary +26. 024A10/022C80
 // passes its body/face/hair bank IDs to BA6E0; B4480 uses 48-byte rows.
 motions(characterId:number){return this.motionSet(this.characters.i16(this.record(this.characters,characterId,72)+26));}
 motionSet(id:number){const b=this.characters,at=this.recordMotionSet(id);return {body:this.motion(b.i16(at+2)),face:this.motion(b.i16(at+4)),hair:this.motion(b.i16(at+6)),accessories:[this.motion(b.i16(at+8)),this.motion(b.i16(at+10))]};}
 private recordMotionSet(id:number){const b=this.characters,base=b.ptr(40),count=b.u32(48);if(!Number.isInteger(id)||id<0||id>=count)throw Error('Invalid character motion set');b.need(base,count*24);return base+id*24;}
 motion(id:number){if(!id)return null;const b=this.models,base=b.ptr(40),count=b.u32(48);if(id<0||id>=count)throw new Error('Invalid motion bank');b.need(base,count*48);const file=b.str(b.ptr(base+id*48));if(!/^[a-z0-9_]+\.bnc$/i.test(file))throw new Error('Invalid motion resource');return {id,file};}
 /** 06EA50/0751D0 and 075070 compare the original C-string bytes. An
  * unknown model returns null; an unknown optional bank leaves the model's default. */
 objectModel(p:Placement){
  if(p.type!=='object')throw Error('Object model requires POST_OBJ');
  const id=this.modelIdFromEventRecord(p.data);
  return id?this.model(id):null;
 }
 /** 0751D0 compares the raw name fields of POST_OBJ, POST_WCM and EVTMDL records. */
 modelIdFromEventRecord(record:Uint8Array){
  const name=new Bytes(record).nameBytes(2560,32),b=this.models;
  if(!name.length)return 0;
  for(let id=1;id<b.u32(32);id++)if(b.matchesName(b.ptr(this.record(b,id,224)+152),name))return id;
  return 0;
 }
 objectMotion(p:Placement){
  if(p.type!=='object')throw Error('Object motion requires POST_OBJ');
  const name=new Bytes(p.data).nameBytes(2600,32),b=this.models;
  if(!name.length)return null;
  const base=b.ptr(40),count=b.u32(48);
  b.need(base,count*48);
  for(let id=1;id<count;id++)if(b.matchesName(b.ptr(base+id*48+16),name))return this.motion(id);
  return null;
 }
 model(id:number){const b=this.models,r=this.record(b,id,224),file=b.str(b.ptr(r));if(!/^[a-z0-9_]+\.bnc$/i.test(file))throw new Error('Invalid PCHR model');const textures=Array.from({length:10},(_,j)=>b.str(b.ptr(r+8+j*8)));return {id,file,textures};}
 /** 0751D0 returns zero after scanning the named PCHR64 rows. */
 modelIdByName(name:string){
  const b=this.models;
  for(let id=1;id<b.u32(32);id++){
   const r=this.record(b,id,224),ptr=b.ptr(r+152);
   if(ptr&&b.str(ptr)===name)return id;
  }
  return 0;
 }
 modelByName(name:string){const id=this.modelIdByName(name);if(!id)throw new Error('EV8 object missing from PCHR64: '+name);return this.model(id);}
}

export type NativeItemRecipe={id:number;kind:number;modelId:number;amounts:readonly[number,number,number];medalRange?:readonly [number,number];randomAmmo?:readonly (readonly number[]|undefined)[]};

/** 077690 loads four UTF-16 pointers per primary row in ITEM64 and STRINGS64. */
export class NativeLocalizedTextTable {
 private readonly bytes:Bytes;
 private readonly base:number;
 private readonly count:number;
 constructor(source:Uint8Array){
  const b=this.bytes=new Bytes(source);
  this.base=b.ptr(24);this.count=b.u32(32);
  if(!this.base||this.count>65535)throw Error('Native localized table unavailable');
  b.need(this.base,this.count*32);
 }
 read(id:number,language:number){
  if(!Number.isInteger(id)||id<0||id>=this.count||!Number.isInteger(language)||language<0||language>3)
   throw Error('Native localized text row outside table');
  const at=this.bytes.ptr(this.base+id*32+language*8);
  if(!at)return null;
  let end=at;
  while(this.bytes.u16(end))end+=2;
  return new TextDecoder('utf-16le',{fatal:true}).decode(this.bytes.data.subarray(at,end));
 }
}

/** 077690 publishes the ITEM64 secondary array. 0752D0 scans byte-exact
 * names from row 1 until the first null name pointer. */
export class NativeItemTable {
 private readonly rows=new Map<string,NativeItemRecipe>();
 private readonly kinds:Int16Array;
 private readonly recipes:NativeItemRecipe[]=[];
 private readonly data:Bytes;
 constructor(source:Uint8Array){
  const b=new Bytes(source),base=b.ptr(40),count=b.u32(48);
  this.data=b;
  if(!base||count>65535)throw Error('Native ITEM64 recipe table unavailable');
  b.need(base,count*32);
  this.kinds=Int16Array.from({length:count},(_,id)=>b.i16(base+id*32));
  let scanningNames=true;
  for(let id=1;id<count;id++){
   const at=base+id*32,name=b.ptr(at+24);
   const kind=b.i16(at),item:NativeItemRecipe={id,kind,modelId:b.i16(at+2),amounts:[b.i16(at+4),b.i16(at+6),b.i16(at+8)]};
   // 044B60 selects ITEM64 directory +72, row kind−15.
   if(kind>=16&&kind<=18){
    const base=b.ptr(72),row=kind-15;
    if(!base||row>=b.u32(80))throw Error('Native ITEM64 medal range unavailable');
    const start=base+4*row;
    item.medalRange=[b.i16(start),b.i16(start+2)];
   }
   if(kind>=12&&kind<=14){
    // 0449C0 matches the ITEM64 +120 row by kind and difficulty key.
    const base=b.ptr(120),count=b.u32(128),rows=new Map<number,number[]>();
    if(!base||count>65535)throw Error('Native ITEM64 random ammunition table unavailable');
    b.need(base,count*14);
    for(let row=1;row<count;row++){
     const start=base+14*row,key=b.i16(start);
     if(b.i16(start+12)===kind&&!rows.has(key))rows.set(key,Array.from({length:5},(_,i)=>b.i16(start+2+2*i)));
    }
    item.randomAmmo=item.amounts.map(key=>rows.get(key));
   }
   this.recipes[id]=item;
   if(!name)scanningNames=false;
   if(scanningNames){
    const end=source.indexOf(0,name);
    if(end<0||end-name>=256)throw Error('Native ITEM64 name outside source');
    const key=String.fromCharCode(...source.subarray(name,end));
    if(!this.rows.has(key))this.rows.set(key,item);
   }
  }
 }
 /** 038DC0 indexes the same recipe table by the results of 038B30. */
 recipe(id:number){const item=this.recipes[id];if(!item)throw Error(`Native ITEM64 recipe ${id} unavailable`);return item;}
 dropRow(pool:0|1,id:number){
  const b=this.data,dir=pool?88:104,base=b.ptr(dir);
  if(!base||!Number.isInteger(id)||id<0||id>=b.u32(dir+8))throw Error(`Native 038B30 ITEM64 drop row ${pool}/${id} unavailable`);
  return Array.from({length:4},(_,slot)=>b.i16(base+id*8+slot*2));
 }
 dropChances(){
  const b=this.data,base=b.ptr(56);
  if(!base||b.u32(64)<4)throw Error('Native 038B30 ITEM64 chances unavailable');
  return [1,...[4,8,12].map(offset=>Math.fround((b.u32(base+offset)|0)/1000))];
 }
 /** 09CB90 indexes ITEM64 directly, independent of the placement name table. */
 kind(id:number){
  if(!Number.isInteger(id)||id<0||id>=this.kinds.length)throw Error(`Native 09CB90 ITEM64 row ${id} unavailable`);
  return this.kinds[id];
 }
 forPlacement(row:Placement){
  if(row.type!=='tbx'||row.data.length!==2632)throw Error('Native POST_TBX2632 required');
  // 06EFF0 passes +2592 to 0752D0. The first 32 bytes are the editor name.
  const name=row.data.subarray(2592,2624),end=name.indexOf(0);
  if(end<0)throw Error('Unterminated POST_TBX item name');
  return end?this.rows.get(String.fromCharCode(...name.subarray(0,end)))??null:null;
 }
}

export type EventChunk={name:string;offset:number;size:number};
export type MScriptRecord={chunk:number;index:number;startFrame:number;endFrame:number;group:number;id:number;name:string;script:[number,number,number];gate:boolean;data:Uint8Array};
export type SceneAnimationType='OBJTYP_DSOMAP'|'OBJTYP_DSOCHR'|'OBJTYP_EVTMDL'|'OBJTYP_EVCAMPOS'|'OBJTYP_EVCAMTRG'|'OBJTYP_EVTSE'|'OBJTYP_EVTCOLOR'|'OBJTYP_EVTPTC';
export type SceneAnimationRecord={type:SceneAnimationType;chunk:number;index:number;startFrame:number;endFrame:number;group:number;id:number;name:string;data:Uint8Array};
export type Placement={chunk:number;index:number;type:'player'|'character'|'object'|'particle'|'wcm'|'tbx';group:number;id:number;name:string;position:[number,number,number];rotationDegrees:number;data:Uint8Array};
export type EventCameraRecord={chunk:number;index:number;kind:'position'|'target';startFrame:number;endFrame:number;group:number;id:number;data:Uint8Array};
export type EventPointRecord={chunk:number;index:number;group:number;id:number;data:Uint8Array};
export type NativeEventPoint={group:number;id:number;kind:number;listFlag:number;origin:[number,number,number];destination:[number,number,number];spread:number};
export type PreparedEventFile={chunks:EventChunk[];scripts:MScriptRecord[][];animations:SceneAnimationRecord[][];placements:Placement[];points:EventPointRecord[]};
/** 04ECD0 compares signed frames and uses a signed 32-unit counter. */
export function isNativeAnimationFrameRange(start:number,end:number){
 return Number.isSafeInteger(start)&&Number.isSafeInteger(end)&&start>=-0x3ffffff&&
   end>=start&&end<=0x3ffffff&&end-start<=0x3ffffff;
}
export class NativeEventFile {
 readonly chunks:EventChunk[]=[];private b?:Bytes;private prepared?:PreparedEventFile;
 private animations?:SceneAnimationRecord[][];
 constructor(data:Uint8Array|PreparedEventFile){
  if(!(data instanceof Uint8Array)){this.prepared=data;this.chunks=data.chunks;return;}
  this.b=new Bytes(data);
  if(new TextDecoder().decode(data.subarray(0,15))!=='EvtMake ver 0.1')throw new Error('Unsupported EV8 header');const n=this.b.u32(264);if(n>256)throw new Error('EV8 chunk limit');this.b.need(268,n*40);for(let i=0;i<n;i++){const r=268+40*i,end=data.subarray(r,r+32).indexOf(0);if(end<0)throw new Error('Unterminated EV8 chunk');const name=new TextDecoder().decode(data.subarray(r,r+end)),offset=this.b.u32(r+32),size=this.b.u32(r+36);if(offset<268+n*40)throw new Error('EV8 chunk overlaps directory');this.b.need(offset,size);if(this.chunks.some(c=>offset<c.offset+c.size&&c.offset<offset+size))throw new Error('Overlapping EV8 chunks');this.chunks.push({name,offset,size});}
 }
 private records(c:EventChunk,sizes:readonly number[],destinations:readonly number[],length:number,maxCount:number){
  if(!this.b)throw new Error('Prepared EV requires normalized records');
  if(c.size<16)throw new Error('Truncated EV8 array');
  const stride=this.b.u32(c.offset),count=this.b.u32(c.offset+4),relative=this.b.u32(c.offset+8);
  if(count>maxCount||!stride||relative<16||relative+count*stride>c.size)throw new Error('Invalid EV8 record array');
  const records:Uint8Array[]=[];
  for(let i=0;i<count;i++){
   const at=c.offset+relative+i*stride;
   if(stride<24)throw new Error('Truncated EV8 binary chunk');
   const parts=this.b.u32(at+20);if(this.b.u32(at)!==0xc0010000||parts>32||24+8*parts>stride)throw new Error('Invalid EV8 binary chunk');
   const base=at+24+parts*8,data=new Uint8Array(length);
   for(let j=0;j<parts;j++){const offset=this.b.u32(at+24+j*8),size=this.b.u32(at+28+j*8);if(base+offset+size>at+stride)throw new Error('EV8 field outside record');if(j<sizes.length)data.set(this.b.data.subarray(base+offset,base+offset+Math.min(size,sizes[j])),destinations[j]);}
   records.push(data);
  }return records;
 }
 /** 0721C0/06D440 -> runtime88; 074DA0 reads LIN IDs at80/82/84.
  * The editor's CAS name is metadata, never a filename or script coordinate. */
 mscriptTracks():MScriptRecord[][]{
  if(this.prepared)return this.prepared.scripts;
  const tracks:MScriptRecord[][]=[];let total=0;
  for(const [chunk,c]of this.chunks.entries())if(c.name==='OBJTYP_MSCRIPT'){
   const records=this.records(c,[80,6,1],[0,80,86],88,160);total+=records.length;if(total>160)throw new Error('Native MSCRIPT registry capacity exceeded');
   tracks.push(records.map((data,index)=>{const b=new Bytes(data),startFrame=b.view.getInt32(0,true),endFrame=b.view.getInt32(4,true);if(startFrame<0||endFrame<startFrame||endFrame>0x3ffffff)throw new Error('Invalid MSCRIPT frame range');return {chunk,index,startFrame,endFrame,group:b.u16(8),id:b.u16(10),name:b.str(16,64),script:[b.u16(80),b.u16(82),b.u16(84)],gate:!!(data[86]&1),data};}));
  }return tracks;
 }
 /** 072EA0→0717A0: camera runtime2564, common80 + curve2480 + mode2.
  * 06F0E0 zero-fills destination fields before copying bounded source parts. */
 cameraTracks():EventCameraRecord[][]{
  return this.animationTracks().filter(t=>t[0]?.type==='OBJTYP_EVCAMPOS'||t[0]?.type==='OBJTYP_EVCAMTRG').map(t=>t.map(r=>({...r,kind:r.type==='OBJTYP_EVCAMPOS'?'position':'target'})));
 }
 /** 06CDC0/0717A0 camera and 06CFB0/071A40 actor converters.
  * Original records use min-copy + zero-fill, including older 12-byte motion
  * settings expanded into the current 16-byte destination. */
 animationTracks():SceneAnimationRecord[][]{
  if(this.prepared)return this.prepared.animations;
  if(this.animations)return this.animations;
  const tracks:SceneAnimationRecord[][]=[];let total=0;
  for(const [chunk,c]of this.chunks.entries()){
   let sizes:number[],destinations:number[],length:number;
   switch(c.name){
    case 'OBJTYP_EVCAMPOS':case 'OBJTYP_EVCAMTRG':sizes=[80,2480,2];destinations=[0,80,2560];length=2564;break;
    case 'OBJTYP_DSOCHR':sizes=[80,2480,64,16,8,56];destinations=[0,80,2560,2624,2640,2648];length=2704;break;
    case 'OBJTYP_EVTMDL':sizes=[80,2480,32,8,8,60];destinations=[0,80,2560,2592,2600,2608];length=2668;break;
    case 'OBJTYP_EVTSE':sizes=[80,2480,32,12,132];destinations=[0,80,2692,2724,2560];length=2736;break;
    case 'OBJTYP_EVTPTC':sizes=[80,2480,32,2,60,8];destinations=[0,80,2560,2592,2604,2596];length=2668;break;
    case 'OBJTYP_EVTCOLOR':sizes=[80,52];destinations=[0,80];length=132;break;
    case 'OBJTYP_DSOMAP':sizes=[80,32,4];destinations=[0,80,112];length=116;break;
    default:continue;
   }
   const records=this.records(c,sizes,destinations,length,160);total+=records.length;if(total>4096)throw new Error('EV animation record safety limit');
   tracks.push(records.map((data,index)=>{const b=new Bytes(data),startFrame=b.view.getInt32(0,true),endFrame=b.view.getInt32(4,true);if(!isNativeAnimationFrameRange(startFrame,endFrame))throw new Error('Invalid animation frame range');return {type:c.name as SceneAnimationType,chunk,index,startFrame,endFrame,group:b.u16(8),id:b.u16(10),name:b.str(16,64),data};}));
  }return this.animations=tracks;
 }
 /** 072340 normalizes the editor's four PLIST parts into the 2568-byte
  * source record borrowed by the type 30 execution task. */
 pointLists():EventPointRecord[]{
  if(this.prepared)return this.prepared.points;
  return this.chunks.flatMap((c,chunk)=>c.name==='OBJTYP_PLIST'?
   this.records(c,[80,2480,2,4],[0,80,2560,2562],2568,65535).map((data,index)=>{
    const b=new Bytes(data);
    return {chunk,index,group:b.u16(8),id:b.u16(10),data};
   }):[]);
 }
 placements():Placement[]{if(this.prepared)return this.prepared.placements;const out:Placement[]=[];
  for(const [chunk,c]of this.chunks.entries()){
   let contract:{type:Placement['type'];sizes:number[];destinations:number[];length:number};
   switch(c.name){
    case 'OBJTYP_POST_PLY':contract={type:'player',sizes:[80,2480,32,10,1],destinations:[0,80,2560,2592,2602],length:2604};break;
    case 'OBJTYP_POST_ENM':contract={type:'character',sizes:[80,2480,32,8,1,512],destinations:[0,80,2560,2592,2600,2602],length:3152};break;
    case 'OBJTYP_POST_OBJ':contract={type:'object',sizes:[80,2480,32,12,1,40],destinations:[0,80,2560,2632,2644,2592],length:2648};break;
    case 'OBJTYP_POST_PTC':contract={type:'particle',sizes:[80,2480,32,4,1],destinations:[0,80,2560,2592,2596],length:2600};break;
    case 'OBJTYP_POST_WCM':contract={type:'wcm',sizes:[80,2480,32,4,1,36],destinations:[0,80,2560,2592,2596,2600],length:2636};break;
    case 'OBJTYP_POST_TBX':contract={type:'tbx',sizes:[80,2480,64,4,1],destinations:[0,80,2560,2624,2628],length:2632};break;
    default:continue;
   }
   const {type,sizes,destinations,length}=contract;
   for(const [i,data]of this.records(c,sizes,destinations,length,127).entries()){
    const v=new DataView(data.buffer),position=[80,84,88].map(o=>v.getFloat32(o,true)) as [number,number,number];if(position.some(n=>!Number.isFinite(n)))throw new Error('Nonfinite EV8 position');
    // POST_OBJ, POST_WCM and POST_PTC consume raw bytes. This name is display metadata.
    const name=new Bytes(data).str(2560,type==='tbx'?64:type==='particle'?length-2560:32,type!=='object'&&type!=='wcm'&&type!=='particle');
    const rotationDegrees=type==='object'||type==='particle'?v.getFloat32(92,true)*180/Math.PI:v.getInt16(type==='tbx'?2624:2592,true);
    out.push({chunk,index:i,type,group:v.getUint16(8,true),id:v.getUint16(10,true),name,position,rotationDegrees,data});
   }
  }return out;
 }
}
