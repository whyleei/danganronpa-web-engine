import type{Geometry3D,MapDrawState}from'./renderer3d.ts';
import {nativeMapTextureNames} from './native-map-table.ts';
import {decodeNativeMapUvAnimation} from './native-map-uv.ts';
export type BnmMapPacket=MapDrawState&{slot:number;geometry:Geometry3D};
/** PSM9 primary geometry/UV layer from 109F70,109E50,11C160.
 * Native portal visibility, lightmap/environment passes and collision are separate.
 */
export function decodeBnmMap(source:Uint8Array,nativePackets=false){
 const v=new DataView(source.buffer,source.byteOffset,source.byteLength),need=(o:number,n:number)=>{if(!Number.isSafeInteger(o)||o<0||n<0||o+n>source.length)throw new Error('Map range outside source');};
 const u16=(o:number)=>{need(o,2);return v.getUint16(o,true);},s16=(o:number)=>{need(o,2);return v.getInt16(o,true);},u32=(o:number)=>{need(o,4);return v.getUint32(o,true);},f=(o:number)=>{need(o,4);const n=v.getFloat32(o,true);if(!Number.isFinite(n))throw new Error('Invalid map coordinate');return n;};
 const ptr=(o:number)=>{need(o,8);const p=v.getBigUint64(o,true);if(p>BigInt(source.length))throw new Error('Invalid map pointer');return Number(p);};
 if(source.length>32*1024*1024||u32(0)!==0x394d5350)throw new Error('Expected PSM9 map');
 const vp=ptr(16),fp=ptr(24),cp=ptr(32),up=ptr(40),vertices=u32(vp),faces=u32(fp),uvCount=u32(up),colorCount=u16(cp);
 const animation=nativePackets?ptr(88):0,uvAnimation=animation?decodeNativeMapUvAnimation(source,animation):undefined;
 if(vertices>1000000||faces>1000000||uvCount>65535)throw new Error('Map exceeds supported counts');need(vp+4,vertices*16);need(fp+4,faces*44);need(up+4,uvCount*40);need(cp+2,colorCount*3);
 const names:string[]=[],textureNames=nativeMapTextureNames(source);
 for(const entry of textureNames)names[entry.sourceSlot]=entry.file;
 type Group=MapDrawState&{slot:number;p:number[];uv:number[];c:number[];ix:number[]};const groups=new Map<number,Group>();
 let unsupported:string|undefined;
 for(let i=0;i<faces;i++){
  const r=fp+4+i*44,flags=u16(r+16),corners=(flags&0x4000)?3:4,uvIndex=s16(r+20),ci=u16(r+18);let tex=-1,uv:number[]=[0,0,0,0,0,0,0,0];
  // 11D4E0 excludes hidden faces and absent/constant-only texture layers from
  // texture draw packets. Constants may modulate other layers, not draw white.
  if(flags&8)continue;
  if(nativePackets&&(s16(r+22)>=0||s16(r+24)>=0))
   unsupported??='11D4E0 additional map layer';
  if(uvIndex<0)continue;
  if(uvIndex>=uvCount)throw new Error('Map UV index outside table');
  const u=up+4+uvIndex*40;
  tex=source[u+32];
  if(!names[tex])throw new Error('Missing map texture slot');
  uv=Array.from({length:8},(_,j)=>f(u+j*4));
  const mode=nativePackets?source[u+35]:0,track=nativePackets?source[u+33]:0;
  // 109E50 remaps authored opacity to a signed-safe native byte before grouping.
  const opacity=source[u+34],level=opacity===0||opacity===255?128:opacity>>1;
  const blend:MapDrawState['blend']=mode&0x40?'alpha':mode&0x30?'additive':'replace';
  const depthWrite=blend==='replace'||(blend==='alpha'&&level>118);
  const twoSided=nativePackets&&!!(flags&1),fogged=nativePackets&&!(flags&0x8000);
  const pass:MapDrawState['pass']=blend==='replace'?0:flags&0x1000?3:2;
  if(nativePackets&&(mode&~0x70||(flags&0x80)&&!(flags&0x4000)))unsupported??='11D4E0 material packet';
  if(track>=(uvAnimation?.offsets.length??2)/2)unsupported??='11D140 map UV track reference';
  // Packets share texture and pipeline state. Opacity is stored per vertex.
  const state=Number(twoSided)+2*Number(fogged)+4*Number(depthWrite)+8*(blend==='alpha'?1:blend==='additive'?2:0);
  const key=tex+128*(state+32*(track+256*pass));
  const g=groups.get(key)??{slot:tex,pass,blend,depthWrite,track,twoSided,fogged,p:[],uv:[],c:[],ix:[]};groups.set(key,g);const base=g.p.length/3;
  const alpha=nativePackets?Math.min(255,level*2):255;
  for(let j=0;j<corners;j++){
   const index=u32(r+j*4);if(index>=vertices)throw new Error('Map face index outside vertices');const p=vp+4+index*16;g.p.push(f(p),f(p+4),f(p+8));g.uv.push(uv[j*2],uv[j*2+1]);
   const color=ci+((flags&4)?j:0);if(color>=colorCount)throw new Error('Map color index outside table');for(let c=0;c<3;c++)g.c.push(Math.min(255,source[cp+2+color*3+c]*2)/255);
   const vertexFlags=nativePackets?source[p+14]:0;
   g.c.push((vertexFlags&0x80?0:vertexFlags&0x40?alpha>>1:alpha)/255);
  }
  g.ix.push(base,base+1,base+2);if(corners===4)g.ix.push(base+2,base+3,base);
 }
 const packets:BnmMapPacket[]=[...groups.values()].map(({p,uv,c,ix,...state})=>({...state,geometry:{positions:new Float32Array(p),uvs:new Float32Array(uv),colors:new Float32Array(c),indices:p.length/3>65535?new Uint32Array(ix):new Uint16Array(ix)}}));
 const primitives:[number,Geometry3D][]=packets.map(({slot,geometry})=>[slot,geometry]);
 return {vertices,faces,names,textureNames,primitives,packets,unsupported,uvAnimation};
}
