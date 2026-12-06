import {NativeDialogueMovie,nativeUiPak,nativeUiPlacement,nativeUiTextureRegion,runNativeUiActions,type NativeUiAudioAction} from './dialogue-window.ts';
const view=(b:Uint8Array)=>new DataView(b.buffer,b.byteOffset,b.length);
const word=(v:DataView,p:number,n:number)=>v.setUint16(p,n,true),dword=(v:DataView,p:number,n:number)=>v.setUint32(p,n,true);
function matrix(v:DataView){for(const p of [84,100,116])dword(v,p,0x3f800000);}
type UiPlacement=ReturnType<typeof nativeUiPlacement>;
function applyRectanglePlacement(bytes:Uint8Array,q:DataView,p:UiPlacement){
 if(p.matrix){
  const f=Math.fround,[a,b,c,d,x,y]=p.matrix.map(f),mf=p.matrixFlags??0;
  let sx=1,sy=1,angle=0;
  if(mf&27){sx=f(Math.sqrt(f(f(c*c)+f(a*a))));sy=f(f(f(d*a)-f(c*b))/sx);angle=f(f(f(Math.acos(f(a/sx)))*180)/f(Math.PI));if(c<0)angle=f(-angle);}
  [a,b,x,c,d,y,0,0,1].forEach((n,j)=>q.setFloat32(84+j*4,n,true));
  q.setFloat32(56,sx,true);q.setFloat32(60,sy,true);q.setFloat32(72,angle,true);
  q.setFloat32(40,mf&36?x:q.getFloat32(48,true),true);q.setFloat32(44,mf&36?y:q.getFloat32(52,true),true);
 }
 if(p.color){p.color.forEach((n,j)=>bytes[12+j]=n);(p.colorAdd??[0,0,0,0]).forEach((n,j)=>q.setInt32(16+j*4,n<<16>>16,true));}
}
export type NativeUiTexture<T>={slot:number;name:string;resource:T;width:number;height:number;references:number;addressU:number;addressV:number;nativeType?:number};
/** Borrowed only for the synchronous submission; the bank owns the texture. */
export type NativeUiQuadWork<T>={
 readonly texture:NativeUiTexture<T>;
 readonly bucket:number;
 readonly order:number;
 readonly positions:ReadonlyArray<number>;
 readonly uvs:ReadonlyArray<number>;
 readonly color:ReadonlyArray<number>;
 readonly blend?:'one-one';
};
export type NativeUiSolidWork=Omit<NativeUiQuadWork<never>,'texture'>&{readonly texture:null};
export type NativeUiGeometry<T>=NativeUiQuadWork<T>|NativeUiSolidWork;
/** 115440 routes tags below30 (or forced allocations) through FC4A0,
 * which writes 30A390 ->23EF08 `mem_chk!` after the requested bytes.
 * 115520's adjacent heap bytes are deliberately not inferred. */
export type NativeUiAllocationPolicy={heapTag:number;forcePool:boolean};
const POOL_GUARD=Uint8Array.of(109,101,109,95,99,104,107,33);
/** B6C20: only kind28 is language-relative;27 and explicit29..31 are fixed. */
export function nativeFlashResourcePath(file:string,kind:number,language:number){if(!Number.isInteger(language)||language<0||language>3)throw Error('Native flash language outside0..3');const index=kind===28?kind+language:kind,folder=['','jp/','en/','ch/','ha/'][index-27];if(folder===undefined)throw Error('Native flash resource kind not recovered');return 'data/_flash/'+folder+file;}
export function nativeUiResourcePath(file:string,kind:number,language:number){if(kind===22)return 'data/_cg/'+file;if(kind>=27&&kind<=31)return nativeFlashResourcePath(file,kind,language);if(!Number.isInteger(language)||language<0||language>3)throw Error('Native UI language outside0..3');const folders=['jp/','en/','ch/','ha/'];if(kind===23)return 'data/_cg/'+folders[language]+file;const index=kind===18?18+language:kind,folder=folders[index-18];if(folder===undefined)throw Error('Native UI resource kind not recovered');return 'data/_ui/'+folder+file;}
/** 084DE0 ASM caches the FIRST tag's ID and length for each frame.
 * Do not replace this with a conventional variable-length tag iteration. */
export function nativeUiChildShapeCount(source:Uint8Array,offset:number,frames:number,rectangles:Uint8Array){const v=view(source);let count=0,at=offset;for(let f=0;f<frames;f++){const header=v.getUint16(at+4,true),tags=v.getUint16(at+6,true),first=at+header;if(tags){const id=v.getUint16(first,true),stride=v.getUint16(first+2,true)+4;for(let n=0;n<tags;n++){const p=first+n*stride+4;if(id!==26)continue;if(p>=source.length)throw Error('Native084DE0 tag walk outside recovered source');if(!(source[p]&2))continue;if(p+4>source.length)throw Error('Native084DE0 tag walk outside recovered source');if(source[p+3]===3){if(p+6>source.length)throw Error('Native084DE0 tag walk outside recovered source');const group=v.getInt16(p+4,true);for(let i=1;i<rectangles.length;i+=148)if(rectangles[i]===group)count++;}}}at+=header+v.getUint32(at,true);}if(count>32767)throw Error('Native084DE0 signed shape capacity exceeded');return count;}
/** 084480/084680 cache entries. Labels may precede a live216-byte clip. */
export class NativeUiNameState {
 readonly bytes=new Uint8Array(48);readonly v=view(this.bytes);readonly name:string;
 constructor(name:string){const b=new TextEncoder().encode(name);if(!b.length||b.length>63||b.some(n=>n>127))throw Error('Native UI label outside recovered ASCII range');this.name=name;dword(this.v,22,257);word(this.v,16,-1);dword(this.v,32,65537000);dword(this.v,36,65537000);word(this.v,40,-1);this.bytes[42]=255;this.bytes[26]=254;}
}
/** Shared07F0F0/07E420 resource. Native pointers use source references and
 * same clip/shape buffers. Parsing reuses the existing LLFS decoder. */
export class NativeUiResource<T> {
 readonly id:number;readonly bytes=new Uint8Array(296);readonly v=view(this.bytes);readonly movie:NativeDialogueMovie;readonly source:Uint8Array;
 readonly textureBindings:Uint8Array;readonly rectangles:Uint8Array;readonly clips:Uint8Array;readonly childShapes=new Map<number,Uint8Array>();readonly names=new Map<string,NativeUiNameState>();readonly textures:NativeUiTexture<T>[]=[];
 private frameOffsets:number[]=[];phase:'preparing'|'ready'|'disposed'='preparing';
 timelineAudio?:(action:NativeUiAudioAction)=>void;
 allocationPolicy?:NativeUiAllocationPolicy;
 readonly adjacentReads:{byteOffset:number;value:number;source:'FC4A0-guard'}[]=[];
 /** CF460 reads word(table+10), even for a one-row table. Preserve that
  * scalar read when its allocation route is known; never invent a texture. */
 readTextureWord(byteOffset:number){this.live();if(!Number.isInteger(byteOffset)||byteOffset<0)throw Error('Native UI texture word offset invalid');if(byteOffset+2<=this.textureBindings.length)return view(this.textureBindings).getInt16(byteOffset,true);const tail=byteOffset-this.textureBindings.length,p=this.allocationPolicy;if(tail<0||tail+2>POOL_GUARD.length||!p||!(p.forcePool===true||Number.isInteger(p.heapTag)&&p.heapTag>=0&&p.heapTag<30))throw Error('Native CF460 adjacent texture-table memory unavailable');const value=view(POOL_GUARD).getInt16(tail,true);this.adjacentReads.push({byteOffset,value,source:'FC4A0-guard'});return value;}
 constructor(id:number,source:Uint8Array,totalBytes:number,textureCount=0){this.id=id;this.source=Uint8Array.from(source);this.movie=new NativeDialogueMovie(this.source);const v=this.v;word(v,2,256);this.bytes[0]=1;this.bytes[1]=id;dword(v,16,65793);word(v,26,-256);dword(v,20,4103);dword(v,68,0x3f800000);dword(v,72,0x3f800000);dword(v,112,this.source.length);dword(v,116,totalBytes);dword(v,140,0x3f800000);word(v,272,-1);dword(v,240,1139802112);dword(v,244,1132986368);
  const nativeTextures=textureCount||this.movie.textureSizes.length;this.textureBindings=new Uint8Array(10*nativeTextures);const tv=view(this.textureBindings);for(let i=0;i<nativeTextures;i++)word(tv,10*i,-1);this.movie.textureSizes.slice(0,nativeTextures).forEach((t,i)=>{word(tv,10*i+2,t.width);word(tv,10*i+4,t.height);});word(v,40,nativeTextures||-1);
  const shapes=this.movie.nativeGroups.find(g=>g.id===3)?.children??[],rectCount=shapes.reduce((n,c)=>n+c.entries,0);if(rectCount>32767||this.movie.clips.length>32767)throw Error('Native UI signed count exceeded');this.rectangles=new Uint8Array(rectCount*148);word(v,44,rectCount);word(v,46,shapes.length);
  let rectIndex=0;for(const [group,c]of shapes.entries())for(let j=0;j<c.entries;j++){const src=c.data.subarray(j*24,j*24+24),s=view(src),r=this.rectangles.subarray(rectIndex++*148,rectIndex*148),q=view(r);r[1]=group;r[2]=j;word(q,4,-1);const tex=s.getInt16(0,true);word(q,6,tex);for(let k=0;k<4;k++)r[8+k]=r[12+k]=Math.min(255,2*src[7-k]);word(q,36,s.getUint16(12,true)-s.getUint16(8,true));word(q,38,s.getUint16(20,true)-s.getUint16(16,true));dword(q,56,0x3f800000);dword(q,60,0x3f800000);let sx=1,sy=1;if(tex>=0&&tex<nativeTextures){const size={width:tv.getUint16(tex*10+2,true),height:tv.getUint16(tex*10+4,true)};sx=Math.fround(q.getInt16(36,true)/size.width);sy=Math.fround(q.getInt16(38,true)/size.height);word(q,36,size.width);word(q,38,size.height);}q.setFloat32(64,sx,true);q.setFloat32(68,sy,true);q.setFloat32(48,s.getInt32(8,true),true);q.setFloat32(52,s.getInt32(16,true),true);for(const [from,to]of [[8,76],[16,78],[12,80],[20,82]])word(q,to,s.getUint16(from,true));matrix(q);dword(q,120,q.getUint32(36,true));r.set(r.subarray(48,56),124);r.set(r.subarray(64,72),132);r.set(r.subarray(76,84),140);}
  this.clips=new Uint8Array(this.movie.clips.length*216);word(v,50,this.movie.clips.length);for(let i=0;i<this.movie.clips.length;i++){const r=this.clip(i),q=view(r);word(q,12,i);word(q,14,this.movie.clips[i]);word(q,16,-1);dword(q,0,16842752);dword(q,44,-1);dword(q,72,0x3f800000);dword(q,76,0x3f800000);r[6]=254;dword(q,188,65537000);dword(q,192,65537000);word(q,196,-1);r[198]=255;word(q,18,-1);matrix(q);}
  const timelines=this.movie.nativeGroups.find(g=>g.id===4)?.children??[];
  for(const [index,timeline]of timelines.entries()){const frames=this.movie.timelines.get(timeline.type);if(!frames)throw Error('Native UI timeline data missing');const shapeCount=nativeUiChildShapeCount(this.source,timeline.offset,timeline.entries,this.rectangles);
   for(let i=0;i<this.movie.clips.length;i++)if(view(this.clip(i)).getUint16(14,true)===index){const q=view(this.clip(i));dword(q,32,timeline.offset);dword(q,40,timeline.offset);dword(q,28,timeline.entries);word(q,24,shapeCount);const shapes=new Uint8Array(shapeCount*148);for(let n=0;n<shapeCount;n++){const r=shapes.subarray(n*148,n*148+148),rv=view(r);word(rv,4,-1);word(rv,6,-1);r.fill(255,8,16);dword(rv,56,0x3f800000);dword(rv,60,0x3f800000);matrix(rv);}this.childShapes.set(i,shapes);}}
  const main=this.movie.nativeGroups.find(g=>g.id===5)?.children??[];for(const timeline of main){dword(v,120,timeline.entries);dword(v,124,timeline.offset);dword(v,132,timeline.offset);let offset=timeline.offset;const sv=view(this.source);this.frameOffsets=[];for(let i=0;i<timeline.entries;i++){this.frameOffsets.push(offset);offset+=sv.getUint32(offset,true)+sv.getUint16(offset+4,true);}}
 }
 private clip(index:number){return this.clips.subarray(index*216,index*216+216);}
 clipPosition(name:string){
  const target=new TextEncoder().encode(name);
  const index=target.length<64?this.movie.clips.findIndex((_,i)=>{
   const clip=this.clip(i);
   return clip[0]!==0&&clip[120+target.length]===0&&target.every((byte,j)=>clip[120+j]===byte);
  }): -1;
  if(index<0)return null;
  const clip=view(this.clip(index));
  return [clip.getFloat32(64,true),clip.getFloat32(68,true)] as const;
 }
 /** 0799D0/07E310/083CA0: rectangles take precedence over clips. */
 remove(depth:number,parentClip=-1){this.live();if(parentClip!==-1){if(parentClip<0||parentClip>=this.movie.clips.length)return;const shapes=this.childShapes.get(parentClip);if(shapes)for(let i=0;i<shapes.length;i+=148){const v=view(shapes);if(v.getUint16(i+4,true)===(depth&65535)){shapes[i]=0;word(v,i+4,-1);}}return;}
  let rectangle=false;for(let i=0;i<this.rectangles.length;i+=148)if(this.rectangles[i]&&view(this.rectangles).getUint16(i+4,true)===(depth&65535)){rectangle=true;break;}if(rectangle){for(let i=0;i<this.rectangles.length;i+=148)if(view(this.rectangles).getUint16(i+4,true)===(depth&65535)){this.rectangles[i]=0;word(view(this.rectangles),i+4,-1);}return;}let clipActive=false;for(let i=0;i<this.movie.clips.length;i++)if(this.clip(i)[0]&&view(this.clip(i)).getUint16(16,true)===(depth&65535)){clipActive=true;break;}if(clipActive)for(let i=0;i<this.movie.clips.length;i++){const c=this.clip(i),v=view(c);if(v.getUint16(16,true)===(depth&65535)){c[0]=0;word(v,16,-1);return;}}
 }
 /** 07D590 dispatch over main and child timeline placement/remove tags. */
 replayTag(tag:{id:number;data:Uint8Array},parentClip=-1){this.live();if(tag.id===28){this.remove(view(tag.data).getUint16(0,true),parentClip);return;}if(tag.id!==26)throw Error('Native UI replay expects place/remove');const p=nativeUiPlacement(tag.data),depth=p.depth;
  if(parentClip!==-1){
   this.placeChildRectangle(parentClip,p);
   return;
  }
  if(p.kind!==undefined&&p.kind!==3&&p.kind!==4)throw Error('Native UI placement symbol kind not recovered');
  if(p.kind===3){const saved=new Uint8Array(148),sv=view(saved);saved.fill(255,12,16);matrix(sv);for(let i=0;i<this.rectangles.length;i+=148){const c=this.rectangles.subarray(i,i+148),v=view(c);if(v.getUint16(4,true)!==depth)continue;saved.set(c.subarray(12,32),12);saved.set(c.subarray(84,120),84);c[0]=0;word(v,4,-1);}for(let i=0;i<this.rectangles.length;i+=148){const c=this.rectangles.subarray(i,i+148),v=view(c);if(c[1]!==p.index||(c[0]&&v.getUint16(4,true)!==depth))continue;c[0]=1;word(v,4,depth);c.set(c.subarray(48,56),40);c.set(saved.subarray(12,32),12);dword(v,56,0x3f800000);dword(v,60,0x3f800000);dword(v,72,0);c.set(saved.subarray(84,120),84);}}
  if(p.kind===4){for(let i=0;i<this.movie.clips.length;i++){const c=this.clip(i),v=view(c);if(v.getUint16(14,true)!==p.index||c[0])continue;c[0]=1;word(v,16,depth);dword(v,40,v.getUint32(32,true));dword(v,36,0);dword(v,44,-1);c.fill(0,48,120);dword(v,72,0x3f800000);dword(v,76,0x3f800000);matrix(v);dword(v,2,257);word(v,18,-1);c[6]=254;dword(v,184,0);dword(v,188,65537000);dword(v,192,65537000);word(v,196,-1);c[198]=255;c.fill(0,120,184);if(p.name)c.set(new TextEncoder().encode(p.name).subarray(0,63),120);
    if(p.name==='alpha_add')c[3]=4;else if(p.name==='alpha_add2')c[3]=1;const state=p.name?this.names.get(p.name):undefined;if(state){const s=state.bytes;c[2]=s[22];if(p.name!=='alpha_add'&&p.name!=='alpha_add2')c[3]=s[23];c.set(s.subarray(24,27),4);c.set(s.subarray(16,18),18);c.set(s.subarray(28,43),184);c.set(s.subarray(8,16),200);c.set(s.subarray(18,22),7);}break;}}
  let rectangle=false;for(let i=0;i<this.rectangles.length;i+=148)if(this.rectangles[i]&&view(this.rectangles).getUint16(i+4,true)===depth){rectangle=true;break;}
  if(rectangle){for(let i=0;i<this.rectangles.length;i+=148){const c=this.rectangles.subarray(i,i+148),q=view(c);if(q.getUint16(4,true)===depth)applyRectanglePlacement(c,q,p);}return;}
  let active=false;for(let i=0;i<this.movie.clips.length;i++)if(this.clip(i)[0]&&view(this.clip(i)).getUint16(16,true)===depth){active=true;break;}if(!active)return;
  if(p.matrix){const f=Math.fround,[a,b,c,d,x,y]=p.matrix.map(f),mf=p.matrixFlags??0;let sx=1,sy=1,angle=0;if(mf&27){sx=f(Math.sqrt(f(f(c*c)+f(a*a))));sy=f(f(f(d*a)-f(c*b))/sx);angle=f(f(f(Math.acos(f(a/sx)))*180)/f(Math.PI));if(c<0)angle=f(-angle);}let first=true;for(let i=0;i<this.movie.clips.length;i++){const q=view(this.clip(i));if(q.getUint16(16,true)!==depth)continue;[a,b,x,c,d,y,0,0,1].forEach((n,j)=>q.setFloat32(84+j*4,n,true));if(!first)continue;first=false;q.setFloat32(72,sx,true);q.setFloat32(76,sy,true);q.setFloat32(80,angle,true);q.setFloat32(64,mf&36?x:0,true);q.setFloat32(68,mf&36?y:0,true);}}
  if(p.color){for(let i=0;i<this.movie.clips.length;i++){const c=this.clip(i),q=view(c);if(q.getUint16(16,true)!==depth)continue;p.color.forEach((n,j)=>c[44+j]=n);(p.colorAdd??[0,0,0,0]).forEach((n,j)=>q.setInt32(48+j*4,n<<16>>16,true));break;}}
 }
 /** 07D590 child branch: 0841F0 copies the rectangle, then the transform
  * and color mutators visit every slot with that depth, including moves. */
 private placeChildRectangle(parent:number,p:UiPlacement){
  const shapes=this.childShapes.get(parent);
  if(!shapes)throw Error('Native0841F0 child shape storage unavailable');
  if(p.kind===3)for(let i=0;i<this.rectangles.length;i+=148){
   const template=this.rectangles.subarray(i,i+148);
   if(template[1]!==p.index)continue;
   for(let j=0;j<shapes.length;j+=148){
    const shape=shapes.subarray(j,j+148),sv=view(shape);
    if(shape[0]&&sv.getUint16(4,true)!==p.depth)continue;
    shape[0]=1;shape.set(template.subarray(1,3),1);word(sv,4,p.depth);
    shape.set(template.subarray(6,12),6);shape.set(template.subarray(8,12),12);shape.fill(0,16,32);
    shape.set(template.subarray(32,40),32);
    shape.set(template.subarray(48,56),40);shape.set(template.subarray(48,56),48);
    dword(sv,56,0x3f800000);dword(sv,60,0x3f800000);
    shape.set(template.subarray(64,72),64);dword(sv,72,0);
    shape.set(template.subarray(76,84),76);shape.fill(0,84,120);matrix(sv);
    shape.set(template.subarray(120,148),120);
    break;
   }
  }
  for(let i=0;i<shapes.length;i+=148){
   const shape=shapes.subarray(i,i+148),v=view(shape);
   if(v.getUint16(4,true)===p.depth)applyRectanglePlacement(shape,v,p);
  }
 }
 private live(){if(this.phase!=='ready')throw Error('Native UI resource is not ready');}
 private named(name:string){this.live();let state=this.names.get(name);if(!state){if(this.names.size>=256)throw Error('Native UI name override capacity exceeded');state=new NativeUiNameState(name);this.names.set(name,state);word(this.v,52,this.names.size);}return state;}
 private update(name:string,fn:(cache:DataView)=>void,live:(clip:DataView)=>void){const state=this.named(name);fn(state.v);for(let i=0;i<this.movie.clips.length;i++){const r=this.clip(i);if(!r[0]||!r[120])continue;const end=r.subarray(120,184).indexOf(0);if(end>=0&&new TextDecoder().decode(r.subarray(120,120+end))===name){live(view(r));break;}}}
 texture(name:string,slot:number){this.update(name,v=>word(v,16,slot),v=>word(v,18,slot));}
 color(name:string,r:number,g:number,b:number){this.update(name,v=>{v.setUint8(40,r);v.setUint8(41,g);v.setUint8(42,b);},v=>{v.setUint8(196,r);v.setUint8(197,g);v.setUint8(198,b);});}
 /** 080C40 changes only scalar texture references, preserving dimensions. */
 swapTextures(a:number,b:number){this.live();const n=this.textureBindings.length/10;if(!Number.isInteger(a)||!Number.isInteger(b)||a<0||b<0||a>=n||b>=n||a===b)return;const v=view(this.textureBindings),t=v.getInt16(a*10,true);word(v,a*10,v.getInt16(b*10,true));word(v,b*10,t);}
 uv(name:string,x:number,y:number){this.update(name,v=>{word(v,28,x);word(v,30,y);},v=>{word(v,184,x);word(v,186,y);});}
 scale(name:string,x:number,y:number){this.update(name,v=>{word(v,32,x);word(v,34,y);},v=>{word(v,188,x);word(v,190,y);});}
 visibleName(name:string,visible:boolean){this.update(name,v=>v.setUint8(22,Number(visible)),v=>{v.setUint8(2,Number(visible));if(name.startsWith('p_beta_bat_zab_')||/^p_hp_bat_line_[123]$/.test(name))v.setUint8(0,Number(visible));else if(['p_obj_on_off_000','p_obj_on_off_001','p_obj_off_on_000','p_obj_off_on_001',...Array.from({length:4},(_,i)=>'p_obj_move_00'+i+'_before'),...Array.from({length:4},(_,i)=>'p_obj_move_00'+i+'_after')].includes(name))v.setUint8(0,Number(visible));});}
 order(n:number){this.live();word(this.v,56,n);}visible(n:boolean){this.live();this.bytes[3]=Number(n);}doubleUv(n:boolean){this.live();this.bytes[294]=Number(n);}textureSlot(index:number){this.live();if(!Number.isInteger(index)||index<0||index>=this.textureBindings.length/10)throw Error('Native UI texture index outside source');return view(this.textureBindings).getInt16(index*10,true);}
 /** 080490/084C50/07EBD0. A seek MUST replay preceding place/remove
  * instructions, even when the target label itself only changes Action state. */
 seekLabel(label:string,missing:'error'|'retain-frame'='error'){this.live();
  if(this.v.getUint16(54,true))throw Error('Native animated UI wrapper seek owner unavailable');
  const at=this.movie.frames.findIndex(f=>f.label===label);if(at<0&&missing==='error')throw Error('Native UI label missing: '+label);
  dword(this.v,4,257);dword(this.v,12,1);this.bytes.fill(0,144,208);this.bytes.set(new TextEncoder().encode(label).subarray(0,64),144);
  // 0803D0 restarts playback at the current cursor if 07EB20 finds no label.
  if(at<0)return;
  this.replayToFrame(at);
 }
 /** 0802C0 republishes placement at a numeric frame and preserves its label. */
 seekFrame(frame:number){
  this.live();
  if(!Number.isInteger(frame)||frame<0||!this.movie.frames.length||this.v.getUint16(54,true))throw Error('Native 0802C0 frame unavailable');
  dword(this.v,4,257);dword(this.v,12,1);
  if(frame!==this.v.getUint32(128,true))this.replayToFrame(Math.min(frame,this.movie.frames.length-1));
 }
 private replayToFrame(at:number){
  for(let i=0;i<this.rectangles.length;i+=148){this.rectangles[i]=0;word(view(this.rectangles),i+4,-1);}for(let i=0;i<this.movie.clips.length;i++){const r=this.clip(i),v=view(r);word(v,0,0);word(v,16,-1);dword(v,40,v.getUint32(32,true));dword(v,36,0);r.fill(0,120,184);const shapes=this.childShapes.get(i);if(shapes)for(let j=0;j<shapes.length;j+=148){shapes[j]=0;word(view(shapes),j+4,-1);}}
  for(let i=0;i<at;i++)for(const tag of this.movie.frames[i].tags)if(tag.id===26||tag.id===28){this.replayTag(tag);}this.setMainFrame(at);if(this.v.getFloat32(140,true)<1)dword(this.v,136,1056964608);
 }
 private setMainFrame(frame:number){dword(this.v,128,frame);dword(this.v,132,this.frameOffsets[frame]);}
 private dispatchAudio(action:NativeUiAudioAction){
  const voice=action.kind==='voice'||action.kind==='stop-voice';
  if(this.bytes[voice?18:16]!==1)return;
  if(!this.timelineAudio)throw Error('Native 07D250 LLFS audio owner unavailable');
  this.timelineAudio(action);
 }
 /** 07D0F0 main timeline on the existing resource record. Child-timeline
  * playback and submission are separate 0847F0/080CC0/084750 operations. */
 advanceMainTimeline(){
  this.live();
  if(!this.bytes[0]||!this.bytes[4]||this.bytes[6]===1||this.bytes[8]===1)return;
  const frame=this.v.getUint32(128,true),last=this.movie.frames.length-1;
  const source=this.movie.frames[frame];
  if(!source)throw Error('Native UI frame outside main timeline');
  const resource=this;
  const actions={
   get frame(){return resource.v.getUint32(128,true);},
   set frame(next){resource.setMainFrame(Math.min(next>>>0,last));},
   get stopped(){return resource.bytes[6]===1;},
   set stopped(value){resource.bytes[6]=Number(value);}
  };
  let suppressAdvance=false;
  for(const tag of source.tags){
   if(tag.id===26||tag.id===28)this.replayTag(tag);
   else if(tag.id===12||tag.id===59)suppressAdvance=runNativeUiActions(tag.data,actions,last+1,{
    audio:action=>this.dispatchAudio(action),findLabel:label=>this.movie.frames.findIndex(frame=>frame.label===label),
   });
  }
  if(suppressAdvance)return;
  if(frame===last){
   if(this.bytes[7]===1)this.setMainFrame(0);
   else this.bytes[6]=1;
  }else this.setMainFrame(frame+1);
 }
 /** 0847F0: active child timelines advance independently of main stop. */
 advanceChildTimelines(){
  this.live();
  if(!this.bytes[4]||this.bytes[8]===1)return;
  const source=view(this.source);
  for(let index=0;index<this.movie.clips.length;index++){
   const clip=this.clip(index),v=view(clip);
   if(!clip[0])continue;
   if(clip[1]){clip[1]=0;continue;}
   const frame=v.getUint32(36,true),offset=v.getUint32(40,true);
   const timeline=this.movie.timelines.get(this.movie.clips[index]);
   if(!timeline?.[frame]||timeline.length!==v.getUint32(28,true))throw Error('Native0847F0 child timeline missing');
   for(const tag of timeline[frame].tags){
    if(tag.id===26||tag.id===28)this.replayTag(tag,index);
    else if(tag.id===12||tag.id===59)runNativeUiActions(tag.data,undefined,0,{audio:action=>this.dispatchAudio(action)});
   }
   if(frame+1===timeline.length){
    dword(v,36,0);dword(v,40,v.getUint32(32,true));
   }else{
    dword(v,36,frame+1);
    dword(v,40,offset+source.getUint32(offset,true)+source.getUint16(offset+4,true));
   }
  }
 }
 /** 080CC0/082250 submit 078670 for a solid and 0789A0 for a bound texture. */
 appendQuadWork(out:NativeUiGeometry<T>[],textures:ReadonlyMap<number,NativeUiTexture<T>>){
  this.live();
  if(this.bytes[3]!==1)return;
  if(this.bytes[28]||this.bytes[295])throw Error('Native transformed UI resource submission unavailable');
  const push=(shape:DataView,clip?:DataView)=>{
   const mul=(a:number,b:number)=>Math.trunc(a*b/255);
   const tint=Array.from({length:4},(_,i)=>clip?mul(shape.getUint8(12+i),clip.getUint8(44+i)):shape.getUint8(12+i));
   // 080CC0/082250 subtract negative additions from modulation. The
   // positive RGB amounts become a second 0789A0 packet at order + 1.
   const add=Array.from({length:4},(_,i)=>shape.getInt32(16+i*4,true)+(clip?.getInt32(48+i*4,true)??0));
   const clamp=(n:number)=>Math.min(255,Math.max(0,n));
   for(let i=0;i<4;i++)tint[i]=clamp(tint[i]+Math.min(0,add[i]));
   if(!tint[3])return;
   if(clip&&(clip.getUint16(4,true)||clip.getUint8(3)!==1||
        clip.getUint32(188,true)!==65537000||clip.getUint32(192,true)!==65537000))throw Error('Native UI crop or blend branch unavailable');
   const extra=add.slice(0,3).map(clamp);
   if(clip)for(let i=0;i<3;i++){
    const override=clip.getUint8(196+i);
    tint[i]=mul(tint[i],override);extra[i]=mul(extra[i],override);
   }
   const override=clip?.getInt16(18,true)??-1;
   const binding=shape.getInt16(6,true);
   const slot=override!==-1?override:binding>=0&&binding<this.textureBindings.length/10?this.textureSlot(binding):-1;
   const transform=(v:DataView,x:number,y:number)=>{
    const f=Math.fround;
    return [f(f(f(x*v.getFloat32(84,true))+f(y*v.getFloat32(96,true)))+v.getFloat32(92,true)),
     f(f(f(x*v.getFloat32(88,true))+f(y*v.getFloat32(100,true)))+v.getFloat32(104,true))];
   };
   const [left,top,right,bottom]=[76,78,80,82].map(at=>shape.getInt16(at,true));
   const quantize=(value:number)=>{
    if(!Number.isFinite(value))throw Error('Native UI packet coordinate invalid');
    // 0789A0 selects integer pixels when 080CC0 passes the +292 flag.
    if(this.bytes[292]&&slot!==-1)return Math.trunc(value)<<16>>16;
    return (Math.trunc(Math.fround(value*16))<<16>>16)/16;
   };
   const positions=[left,top,right,top,left,bottom,right,bottom];
   for(let i=0;i<8;i+=2){
    const point=transform(shape,positions[i],positions[i+1]);
    point[0]=Math.fround(point[0]*this.v.getFloat32(68,true));
    point[1]=Math.fround(point[1]*this.v.getFloat32(72,true));
    const [x,y]=clip?transform(clip,point[0],point[1]):point;
    positions[i]=quantize(Math.fround(x+this.v.getFloat32(60,true)));
    positions[i+1]=quantize(Math.fround(y+this.v.getFloat32(64,true)));
   }
   const depth=clip?clip.getUint16(16,true):shape.getUint16(4,true);
   const geometry={bucket:this.v.getInt16(288,true)||4103,order:this.v.getInt16(56,true)+2*depth,positions};
   if(slot===-1){
    const color=tint.slice(0,3).map(n=>n/255);
    color.push(2*Math.trunc(tint[3]*255/512)/255);
    out.push({...geometry,texture:null,uvs:[0,0,0,0,0,0,0,0],color});
   }else{
    const texture=textures.get(slot);
    if(!texture||texture.references<1)throw Error('Native UI packet texture is not owned');
    const {width,height}=texture,source=nativeUiTextureRegion({
     x:clip?clip.getInt16(184,true):shape.getInt16(32,true),
     y:clip?clip.getInt16(186,true):shape.getInt16(34,true),
     width:shape.getInt16(36,true),height:shape.getInt16(38,true),
    },width,height,this.bytes[294]===1);
    const u=source.x/width,v=source.y/height,u1=(source.x+source.width)/width,v1=(source.y+source.height)/height;
    const work={...geometry,texture,uvs:[u,v,u1,v,u,v1,u1,v1],color:tint.map(n=>n/255)};
    out.push(work);
    if(extra.some(Boolean))out.push({...work,order:work.order+1,color:[...extra,tint[3]].map(n=>n/255)});
   }
   if(out.length>256)throw Error('Native UI quad work capacity exceeded');
  };
  const rectangles=(shapes:Uint8Array,clip?:DataView)=>{
   for(let at=0;at<shapes.length;at+=148)if(shapes[at]&&shapes[at+15])push(view(shapes.subarray(at,at+148)),clip);
  };
  rectangles(this.rectangles);
  for(const [index,shapes] of this.childShapes){
   const clip=this.clip(index);
   if(clip[0]&&clip[2])rectangles(shapes,view(clip));
  }
 }
}
export type PreparedUiTexture<T>={width:number;height:number;resource:T};
export type NativeUiResourceBackend<T>={textureLifetime?:'managed'|'external-gpu';synchronizeTextureUse?:()=>void;worldFlags:()=>number;resolve:(file:string,kind:number)=>string;load:(path:string)=>Promise<Uint8Array>;texture:(source:Uint8Array,addressing?:{clampU:boolean;clampV:boolean;sepia?:boolean})=>Promise<PreparedUiTexture<T>>;releaseTexture:(resource:T)=>void;occupied:(slot:number)=>boolean;allocationPolicy?:()=>NativeUiAllocationPolicy;timelineAudio?:(action:NativeUiAudioAction)=>void;};
/** 080190 ->07FD90. One serial UI resource/texture owner for handles1..59.
 * Character-range fallback must be integrated explicitly, never overlap it. */
export class NativeUiResources<T> {
 readonly records:(NativeUiResource<T>|null)[]=Array(60).fill(null);readonly textures=new Map<number,NativeUiTexture<T>>();readonly trace:{file:string;kind:number;id:number}[]=[];serial=1;
 /** Native BSS work buffers. Render submission078670/0789A0/079020 must use
  * these same buffers when restored; texture allocations remain in this bank. */
 readonly textureWork=new Uint8Array(256*80);readonly textWork=new Uint8Array(32*136);
 readonly protectedHandles=new Int32Array(5);readonly workHandles=new Int32Array(24);readonly specialHandles=new Int32Array(5);
 movieHandle=-1;overlayHandle=0;private globalsReady=false;private globalsPending?:Promise<void>;
 private backend:NativeUiResourceBackend<T>;private closed=false;private queue:Promise<void>=Promise.resolve();
 private standalone=new Map<string,NativeUiTexture<T>>();
 constructor(backend:NativeUiResourceBackend<T>){this.backend=backend;}
 /** 07EE80's persistent loading presentation uses the same protected bank
  * as the other UI packets and survives the play-mode resource sweep. */
 async prepareLoading(){
  if(this.overlayHandle>0)return;
  const id=await this.load('loading.pak',27);
  try{
   const resource=this.get(id),background=resource.textureSlot(0);
   for(const label of ['i_base','i_eye_000','alpha_add_ef'])resource.texture(label,background);
   resource.texture('i_load_tx_000',resource.textureSlot(1));
   resource.uv('i_eye_000',0,160);resource.uv('alpha_add_ef',0,272);
   resource.v.setUint32(288,4100,true);
   resource.visible(false);this.overlayHandle=id;
  }catch(error){this.release(id);throw error;}
 }
 resetTransientWork(){
  this.clearTextureWork();
  this.textureWork.fill(0);this.textWork.fill(0);
  const a=view(this.textureWork),b=view(this.textWork);
  for(let i=0;i<256;i++)word(a,80*i+8,-1);
  for(let i=0;i<32;i++)word(b,136*i+2,-1);
 }
 async read(file:string,kind:number){this.live();const b=await this.backend.load(this.backend.resolve(file,kind));this.live();return b;}
 /** B6200 named textures share this bank with PAK images. */
 loadTexture(file:string,kind:number){
  const name=this.backend.resolve(file,kind);
  return this.loadResolvedTexture(name,async()=>{
   const source=await this.backend.load(name);
   this.live();
   return this.backend.texture(source);
  });
 }
 /** Allow an existing decoder or delivery backend to prepare a named atlas.
  * The returned lease uses the same bank, release and cancellation path. */
 retainResolvedTexture(name:string){
  this.live();
  const texture=this.standalone.get(name);
  if(texture)texture.references++;
  return texture;
 }
 loadResolvedTexture(name:string,prepare:()=>Promise<PreparedUiTexture<T>>,clamp=false){
  const run=this.queue.then(async()=>{
   const cached=this.retainResolvedTexture(name);
   if(cached)return cached.slot;
   const findSlot=()=>{
    for(let i=12;i<204;i++)if(!this.textures.has(i)&&!this.backend.occupied(i))return i;
    return -1;
   };
   if(findSlot()<0)throw Error('Native named UI texture bank exhausted');
   const prepared=await prepare();
   if(this.closed){this.backend.releaseTexture(prepared.resource);throw Error('Native UI texture preparation cancelled');}
   const slot=findSlot();
   if(slot<0){this.backend.releaseTexture(prepared.resource);throw Error('Native named UI texture bank exhausted');}
   const address=clamp?3:1;
   const t={slot,name,...prepared,references:1,addressU:address,addressV:address};
   this.standalone.set(name,t);this.textures.set(slot,t);
   return slot;
  });
  this.queue=run.then(()=>{},()=>{});
  return run;
 }
 releaseTexture(slot:number){const t=this.textures.get(slot);if(!t||this.standalone.get(t.name)!==t)throw Error('Native foreign named texture release');this.releaseNativeTexture(slot);}
 /** 0806D0 redirects one LLFS texture entry without changing its authored UV dimensions.
  * The resource retains its own reference in addition to the caller's lease. */
 replaceTextureBinding(id:number,index:number,texture:NativeUiTexture<T>){
  const record=this.get(id),slot=record.textureSlot(index);
  if(this.textures.get(texture.slot)!==texture)throw Error('Native 0806D0 replacement texture lease unavailable');
  if(slot===texture.slot)return;
  const old=this.textures.get(slot),owned=old?record.textures.indexOf(old):-1;
  if(slot>=0&&owned<0)throw Error('Native 0806D0 previous texture owner unavailable');
  texture.references++;
  record.textures.push(texture);
  const table=view(record.textureBindings);
  word(table,index*10,texture.slot);dword(table,index*10+6,0);
  if(owned>=0){record.textures.splice(owned,1);this.releaseNativeTexture(slot);}
 }
 /** B5820: type0/255+ is a real no-effect branch, not unconditional success.
  * B6200 installs UI textures with type250; empty slots have native BSS type0.
  * A character-owned slot must be routed to its existing bank owner. */
 releaseNativeTexture(slot:number):0|1{if(!Number.isInteger(slot)||slot<0||slot>=573)throw Error('Native B5820 texture slot outside bank');const t=this.textures.get(slot);if(!t){if(this.backend.occupied(slot))throw Error('Native B5820 character texture owner unavailable');return 0;}const type=t.nativeType??250;if(type<1||type>254)return 0;t.references=(t.references-1)<<16>>16;if(t.references>0)return 0;this.backend.releaseTexture(t.resource);this.textures.delete(slot);if(this.standalone.get(t.name)===t)this.standalone.delete(t.name);t.references=0;return 1;}
 /** 0783A0 scans ALL slots, including non-live render work. The second table
  * deliberately retains its texture word after release, as the native does. */
 clearTextureWork(){this.live();const a=view(this.textureWork),b=view(this.textWork);for(let i=0;i<256;i++){const p=80*i+8,n=a.getInt16(p,true);if(n>=0){this.releaseNativeTexture(n);word(a,p,-1);}}for(let i=0;i<32;i++){const n=b.getInt16(136*i+2,true);if(n>=0)this.releaseNativeTexture(n);}}
 /** 07E920's four permanent message resources. Index1 is the separately
  * loaded temporary name resource. No independent dialogue resource cache. */
 prepareGlobals(){
  this.live();
  if(this.globalsReady)return Promise.resolve();
  return this.globalsPending??=this.loadGlobals().finally(()=>{this.globalsPending=undefined;});
 }
 private async loadGlobals(){
  const staged:{index:number;resource:NativeUiResource<T>}[]=[];
  try{
   for(const [index,file]of [[0,'msg_pl.pak'],[2,'msg_pl_simple.pak'],[3,'msg_pl_auto.pak'],[4,'msg_icon.pak']] as const){
    const id=await this.load(file,27);
    this.live();
    staged.push({index,resource:this.get(id)});
   }
   if(staged.some(({resource})=>this.records[resource.id]!==resource))throw Error('Native global UI preparation invalidated');
   for(const {index,resource} of staged)this.protectedHandles[index]=resource.id;
   this.globalsReady=true;
  }catch(error){
   for(const {resource} of staged)if(this.records[resource.id]===resource)this.release(resource.id);
   throw error;
  }
 }
 /** 07F850 with the original protection policy. Forced cleanup is separate. */
 releaseWithProtection(id:number,force=false){if(!Number.isInteger(id)||id<1||id>=60)return;if(!force){const index=this.protectedHandles.indexOf(id);if(index>=0){if(index!==1)return;this.protectedHandles[1]=-1;}if(id===this.movieHandle||id===this.overlayHandle)return;}this.release(id);}
 setGlobalVisible(index:number,visible:boolean){const id=this.protectedHandles[index];if(id>=0&&id<60)this.records[id]?.visible(visible);}
 /** E3190 selects the current message resource. 080290 tests its playback
  * bytes, after the port has published the prepared resource. */
 dialogueWindowReady(gameFlags:number,uiEnabled:boolean){
  if(!uiEnabled)return true;
  const id=this.protectedHandles[gameFlags&2?2:0],resource=this.records[id];
  if(!this.globalsReady||!resource||resource.phase!=='ready')return false;
  return !resource.bytes[4]||resource.bytes[6]!==0;
 }
 /** E33A0 uses the protected message slot already resolved by E3190. */
 transitionDialogueWindow(gameFlags:number,open:boolean){
  const resource=this.get(this.protectedHandles[gameFlags&2?2:0]);
  if(open)resource.visible(true);
  resource.seekLabel(open?'fl_in':'fl_out');
 }
 /** E3220/E31D0 use the permanent indicators with their authored labels. */
 transitionDialogueIndicator(open:boolean,automatic=false){
  const resource=this.get(this.protectedHandles[automatic?3:4]);
  resource.seekLabel(open?'fl_in':'fl_out');
  if(open)resource.visible(true);
 }
 /** 07F2D0 playback of the active protected message slot.
  * Geometry submission and other resource classes have separate dependencies. */
 advanceDialogueWindow(gameFlags:number){
  this.advanceResource(this.get(this.protectedHandles[gameFlags&2?2:0]));
 }
 private advanceResource(resource:NativeUiResource<T>){
  const {bytes,v}=resource;
  if(!bytes[0]||!bytes[2])return;
  const step=v.getFloat32(140,true);
  let accumulated=Math.fround(v.getFloat32(136,true)+step);
  if(!(step>0)||!Number.isFinite(accumulated)||Math.abs(accumulated)>=0x1000000)throw Error('Native UI timeline step invalid');
  v.setFloat32(136,accumulated,true);
  if(v.getUint32(12,true))v.setUint32(12,v.getUint32(12,true)===1?2:0,true);
  if(v.getUint16(54,true))throw Error('Native079560 wrapper interpolation unavailable');
  while(accumulated>=step){
   resource.advanceMainTimeline();
   resource.advanceChildTimelines();
   accumulated=Math.fround(accumulated-1);
   v.setFloat32(136,accumulated,true);
   if(bytes[9])break;
  }
  if(bytes[9])v.setUint16(8,1,true);
 }
 /** 07F2D0: the +293 byte assigns normal records to pass zero and
  * deferred HUD records to pass one. Results are consumed in this tick. */
 advanceDisplayPass(pass:0|1){
  this.live();
  const work:NativeUiGeometry<T>[]=[];
  for(const resource of this.records){
   if(!resource||resource.phase!=='ready'||!resource.bytes[0]||!resource.bytes[2])continue;
   const kind=resource.bytes[293];
   if((kind===1&&pass===0)||(kind===0&&pass===1))continue;
   this.advanceResource(resource);
   resource.appendQuadWork(work,this.textures);
  }
  return work;
 }
 advanceOwnedResource(id:number){this.advanceResource(this.get(id));}
 /** Consume in the same call stack. No work record retains texture ownership
  * across a frame or a mode change. */
 submitDialogueWindow(gameFlags:number,submit:(work:readonly NativeUiGeometry<T>[])=>void){
  this.live();
  const work:NativeUiGeometry<T>[]=[];
  this.get(this.protectedHandles[gameFlags&2?2:0]).appendQuadWork(work,this.textures);
  submit(work);
 }
 /** A5DC0 root load ->E3520/E3360, over actual protected UI records. */
 initializeRootLinUi(){for(const index of [0,2,3,4]){const id=this.protectedHandles[index];this.get(id).v.setUint32(288,index===0||index===2?4104:4105,true);}const name=this.protectedHandles[1];if(name>0)this.get(name).v.setUint32(288,4106,true);}
 releaseTemporaryName(){const id=this.protectedHandles[1];if(id>0){this.releaseWithProtection(id,true);this.protectedHandles[1]=-1;}}
 async prepareTemporaryName(){
  this.releaseTemporaryName();
  const id=await this.load('msg_name.pak',28);
  this.live();
  try{
   const r=this.get(id),slot=r.textureSlot(0);
   r.doubleUv(true);
   r.texture('p_msg_name_000',slot);r.texture('p_msg_name_001',slot);
   r.v.setInt32(288,4106,true);
   r.visible(false);
   this.protectedHandles[1]=id;
  }catch(error){this.release(id);throw error;}
 }
 /** 07F540 resource sweep, between0783A0 and concrete root destructors. */
 sweepForModeExit(){this.clearTextureWork();for(let id=1;id<60;id++)this.releaseWithProtection(id);this.workHandles.fill(-1);this.specialHandles.fill(-1);}
 synchronizeTextureDestruction(){this.live();if(this.backend.textureLifetime==='managed')return;if(this.backend.textureLifetime!=='external-gpu'||!this.backend.synchronizeTextureUse)throw Error('Native125F30 texture completion owner unavailable');this.backend.synchronizeTextureUse();}
 private live(){if(this.closed)throw Error('Native UI resources disposed');}
 load(file:string,kind:number,sepia=false){const run=this.queue.then(()=>this.prepare(file,kind,sepia));this.queue=run.then(()=>{},()=>{});return run;}
 private async prepare(file:string,kind:number,sepia:boolean){this.live();const source=await this.backend.load(this.backend.resolve(file,kind));this.live();const sv=view(source);if(sv.getInt32(0,true)===-1872744208)throw Error('Native0794C0 animated UI wrapper consumer unavailable');const parts=nativeUiPak(source),id=this.records.findIndex((r,i)=>i>0&&!r);if(id<0)throw Error('Native UI resource capacity60 exceeded');const resource=new NativeUiResource<T>(id,parts[0],source.length,parts.length-1);const policy=this.backend.allocationPolicy?.();resource.allocationPolicy=policy?{...policy}:undefined;resource.timelineAudio=this.backend.timelineAudio;this.records[id]=resource;
  try{for(let i=1;i<parts.length;i++){let slot=-1;for(let n=12;n<204;n++)if(!this.textures.has(n)&&!this.backend.occupied(n)){slot=n;break;}if(slot<0)throw Error(this.backend.worldFlags()&0x2000?'Native UI shared character texture fallback owner unavailable':'Native UI texture slots12..203 exhausted');const prepared=await this.backend.texture(parts[i],{clampU:true,clampV:true,...(sepia?{sepia:true}:{})});if(this.closed||this.records[id]!==resource){this.backend.releaseTexture(prepared.resource);throw Error('Native UI preparation cancelled');}const texture={slot,name:`flash_tex${this.serial}_${String(i).padStart(3,'0')}_${String(slot).padStart(3,'0')}`,resource:prepared.resource,width:prepared.width,height:prepared.height,references:1,addressU:3,addressV:3};this.textures.set(slot,texture);resource.textures.push(texture);if(i-1<resource.textureBindings.length/10){const tv=view(resource.textureBindings);word(tv,(i-1)*10,slot);dword(tv,(i-1)*10+6,0);}}
   resource.bytes[2]=1;resource.phase='ready';this.serial=this.serial===-1?1:(this.serial+1)|0;this.trace.push({file,kind,id});return id;
  }catch(error){if(this.records[id]===resource)this.release(id);throw error;}
 }
 get(id:number){const r=this.records[id];if(!r||r.phase!=='ready')throw Error('Native UI handle unavailable');return r;}
 /** Forced07F850 teardown: caller handles native protected-global policy. */
 release(id:number){const r=this.records[id];if(!r)return;for(const t of r.textures)if(this.textures.get(t.slot)===t)this.releaseNativeTexture(t.slot);for(let p=0;p<r.textureBindings.length;p+=10)word(view(r.textureBindings),p,-1);r.textures.length=0;r.phase='disposed';r.bytes[0]=0;r.names.clear();r.childShapes.clear();this.records[id]=null;}
 dispose(){if(this.closed)return;this.closed=true;for(let i=1;i<60;i++)this.release(i);for(const t of this.textures.values()){t.references=0;this.backend.releaseTexture(t.resource);}this.textures.clear();this.standalone.clear();}
}
