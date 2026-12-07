import type{Geometry3D,MapDrawState}from'./renderer3d.ts';
import {nativeMapTextureNames} from './native-map-table.ts';
import {decodeNativeUvAnimation} from './native-uv-animation.ts';
import {nativeFaceNormal,type CollisionPoint} from './native-map-collision.ts';
export type BnmMapPacket=MapDrawState&{slot:number;geometry:Geometry3D};
/** PSM9 geometry and up to three UV layers from 109F70,109E50,11C160.
 * Native portal visibility, lightmap/environment passes and collision are separate.
 */
export function decodeBnmMap(source:Uint8Array,nativePackets=false){
 const v=new DataView(source.buffer,source.byteOffset,source.byteLength),need=(o:number,n:number)=>{if(!Number.isSafeInteger(o)||o<0||n<0||o+n>source.length)throw new Error('Map range outside source');};
 const u16=(o:number)=>{need(o,2);return v.getUint16(o,true);},s16=(o:number)=>{need(o,2);return v.getInt16(o,true);},u32=(o:number)=>{need(o,4);return v.getUint32(o,true);},f=(o:number)=>{need(o,4);const n=v.getFloat32(o,true);if(!Number.isFinite(n))throw new Error('Invalid map coordinate');return n;};
 const ptr=(o:number)=>{need(o,8);const p=v.getBigUint64(o,true);if(p>BigInt(source.length))throw new Error('Invalid map pointer');return Number(p);};
 if(source.length>32*1024*1024||u32(0)!==0x394d5350)throw new Error('Expected PSM9 map');
 const vp=ptr(16),fp=ptr(24),cp=ptr(32),up=ptr(40),vertices=u32(vp),faces=u32(fp),uvCount=u32(up),colorCount=u16(cp);
 const normalTable=nativePackets?ptr(96):0,normalCount=normalTable?u32(normalTable):0;
 if(normalCount)need(normalTable+4,normalCount*12);
 const animation=nativePackets?ptr(88):0,uvAnimation=animation?decodeNativeUvAnimation(source,animation):undefined;
 if(vertices>1000000||faces>1000000||uvCount>65535)throw new Error('Map exceeds supported counts');need(vp+4,vertices*16);need(fp+4,faces*44);need(up+4,uvCount*40);need(cp+2,colorCount*3);
 const names:string[]=[],textureNames=nativeMapTextureNames(source);
 for(const entry of textureNames)names[entry.sourceSlot]=entry.file;
 const point=(i:number):CollisionPoint=>[f(i),f(i+4),f(i+8)];
 const vertex=(face:number,corner:number)=>{
  const index=u32(face+corner*4);
  if(index>=vertices)throw new Error('Map face index outside vertices');
  return vp+4+index*16;
 };
 type Layer=MapDrawState&{slot:number;uvAt:number;alpha:number;key:number};
 type Group=MapDrawState&{slot:number;p:number[];uv:number[];c:number[];n:number[];ix:number[]};
 type LayeredFace={at:number;layers:Layer[];next:number};
 const groups=new Map<number,Group>(),ordered:Group[]=[],layered:LayeredFace[]=[];
 let hasLayers=false;
 if(nativePackets)for(let i=0;i<faces;i++){
  const r=fp+4+i*44;
  if(!(u16(r+16)&8)&&(s16(r+22)>=0||s16(r+24)>=0)){hasLayers=true;break;}
 }
 let unsupported:string|undefined;
 function readLayer(uvIndex:number,flags:number,facePass?:MapDrawState['pass']):Layer|undefined{
  // 109E50 returns a negative texture selector for both absent and constant layers.
  if(uvIndex<0)return;
  if(uvIndex>=uvCount)throw new Error('Map UV index outside table');
  const uvAt=up+4+uvIndex*40,slot=source[uvAt+32];
  if(nativePackets&&slot>=128)return;
  if(!names[slot])throw new Error('Missing map texture slot');
  const mode=nativePackets?source[uvAt+35]:0,track=nativePackets?source[uvAt+33]:0;
  // 109E50 remaps authored opacity to a signed-safe native byte before grouping.
  const opacity=source[uvAt+34],level=opacity===0||opacity===255?128:opacity>>1;
  const blend:MapDrawState['blend']=mode&0x40?'alpha':mode&0x30?'additive':'replace';
  const depthWrite=blend==='replace'||(blend==='alpha'&&level>118);
  const twoSided=nativePackets&&!!(flags&1),fogged=nativePackets&&!(flags&0x8000),lit=nativePackets&&!(flags&0x2000);
  const pass=facePass??(blend==='replace'?0:flags&0x1000?3:2);
  if(nativePackets&&(mode&~0x70||(flags&0x80)&&!(flags&0x4000)))unsupported??='11D4E0 material packet';
  if(track>=(uvAnimation?.offsets.length??2)/2)unsupported??='11D140 map UV track reference';
  const state=Number(twoSided)+2*Number(fogged)+4*Number(depthWrite)+8*(blend==='alpha'?1:blend==='additive'?2:0)+32*Number(lit);
  return {slot,pass,blend,depthWrite,track,twoSided,fogged,lit,uvAt,alpha:nativePackets?Math.min(255,level*2):255,
   key:slot+128*(state+64*(track+256*pass))};
 }
 function newGroup({slot,pass,blend,depthWrite,track,twoSided,fogged,lit}:Layer):Group{
  const group={slot,pass,blend,depthWrite,track,twoSided,fogged,lit,p:[],uv:[],c:[],n:[],ix:[]};
  ordered.push(group);
  return group;
 }
 function append(g:Group,r:number,{uvAt,alpha}:Layer){
  const flags=u16(r+16),corners=flags&0x4000?3:4,ci=u16(r+18),base=g.p.length/3;
  const smooth=!!(flags&4);
  // 109310 stores the (2,3,0) plane first for a quad. 11C160 uses
  // that normal for all its flat-shaded corners.
  const flat=g.lit&&!smooth?(u32(r+8)===u32(r+12)
   ?nativeFaceNormal(point(vertex(r,0)),point(vertex(r,1)),point(vertex(r,2)))
   :nativeFaceNormal(point(vertex(r,2)),point(vertex(r,3)),point(vertex(r,0)))):undefined;
  for(let j=0;j<corners;j++){
   const p=vertex(r,j);g.p.push(f(p),f(p+4),f(p+8));g.uv.push(f(uvAt+8*j),f(uvAt+8*j+4));
   if(g.lit){
    const normalIndex=smooth?u16(p+12):0;
    if(smooth&&normalIndex>=normalCount)throw Error('Map vertex normal outside table');
    const normal=flat??point(normalTable+4+normalIndex*12);
    // 11CA27/11CA2C pack SNORM8 before shader 21 normalizes the vector.
    for(const component of normal)g.n.push(Math.trunc(Math.fround(component*127))/127);
   }
   const color=ci+((flags&4)?j:0);if(color>=colorCount)throw new Error('Map color index outside table');for(let c=0;c<3;c++)g.c.push(Math.min(255,source[cp+2+color*3+c]*2)/255);
   const vertexFlags=nativePackets?source[p+14]:0;
   g.c.push((vertexFlags&0x80?0:vertexFlags&0x40?alpha>>1:alpha)/255);
  }
  g.ix.push(base,base+1,base+2);if(corners===4)g.ix.push(base+2,base+3,base);
 }
 for(let i=0;i<faces;i++){
  const r=fp+4+i*44,flags=u16(r+16);
  if(flags&8)continue;
  const primary=readLayer(s16(r+20),flags);
  if(!primary){
   if(hasLayers&&(s16(r+22)>=0||s16(r+24)>=0))unsupported??='11D4E0 secondary layer without primary';
   continue;
  }
  if(hasLayers){
   const layers=[primary];
   for(const at of [22,24]){
    const layer=readLayer(s16(r+at),flags,primary.pass);
    if(layer)layers.push(layer);
   }
   layered.push({at:r,layers,next:0});
   continue;
  }
  let group=groups.get(primary.key);
  if(!group){group=newGroup(primary);groups.set(primary.key,group);}
  append(group,r,primary);
 }
 // 11D4E0 selects the pass from the primary layer. Each scan batches
 // the first remaining layer and advances only matching layers of a face.
 // A blended layer therefore cannot overtake its face's earlier layer.
 if(hasLayers)for(const pass of [0,2,3]){
  const pending=layered.filter(face=>face.layers[0].pass===pass);
  while(pending.length){
   const first=pending[0].layers[pending[0].next],group=newGroup(first);
   let retained=0;
   for(const face of pending){
    const {layers}=face;
    while(face.next<layers.length&&layers[face.next].key===first.key){
     append(group,face.at,layers[face.next++]);
    }
    if(face.next<layers.length)pending[retained++]=face;
   }
   pending.length=retained;
  }
 }
 const packets:BnmMapPacket[]=ordered.map(({p,uv,c,n,ix,...state})=>({...state,geometry:{positions:new Float32Array(p),uvs:new Float32Array(uv),colors:new Float32Array(c),
  ...(state.lit?{normals:new Float32Array(n)}:{}),indices:p.length/3>65535?new Uint32Array(ix):new Uint16Array(ix)}}));
 const primitives:[number,Geometry3D][]=packets.map(({slot,geometry})=>[slot,geometry]);
 return {vertices,faces,names,textureNames,primitives,packets,unsupported,uvAnimation};
}
