import type{Geometry3D}from'./renderer3d.ts';
export type BnmMapPass=0|2;
export type BnmMapPacket={slot:number;geometry:Geometry3D;pass:BnmMapPass;twoSided:boolean};
/** PSM9 primary geometry/UV layer from 109F70,109E50,11C160.
 * Native portal visibility, lightmap/environment passes and collision are separate.
 */
export function decodeBnmMap(source:Uint8Array,nativePackets=false){
 const v=new DataView(source.buffer,source.byteOffset,source.byteLength),need=(o:number,n:number)=>{if(!Number.isSafeInteger(o)||o<0||n<0||o+n>source.length)throw new Error('Map range outside source');};
 const u16=(o:number)=>{need(o,2);return v.getUint16(o,true);},s16=(o:number)=>{need(o,2);return v.getInt16(o,true);},u32=(o:number)=>{need(o,4);return v.getUint32(o,true);},f=(o:number)=>{need(o,4);const n=v.getFloat32(o,true);if(!Number.isFinite(n))throw new Error('Invalid map coordinate');return n;};
 const ptr=(o:number)=>{need(o,8);const p=v.getBigUint64(o,true);if(p>BigInt(source.length))throw new Error('Invalid map pointer');return Number(p);};
 if(source.length>32*1024*1024||u32(0)!==0x394d5350)throw new Error('Expected PSM9 map');
 const vp=ptr(16),fp=ptr(24),cp=ptr(32),up=ptr(40),vertices=u32(vp),faces=u32(fp),uvCount=u32(up),colorCount=u16(cp);
 const animation=nativePackets?ptr(88):0,animated=animation!==0&&u16(animation)!==0;
 if(vertices>1000000||faces>1000000||uvCount>65535)throw new Error('Map exceeds supported counts');need(vp+4,vertices*16);need(fp+4,faces*44);need(up+4,uvCount*40);need(cp+2,colorCount*3);
 const names:string[]=[];let at=ptr(128);for(let i=0;i<128;i++){let name='';for(let j=0;j<256;j++){need(at,1);const c=source[at++];if(!c)break;name+=String.fromCharCode(c);if(j===255)throw new Error('Unterminated map texture');}if(!name)break;if(!/^[A-Za-z][A-Za-z0-9_]+\.tga$/i.test(name))throw new Error('Unsupported map texture name');names.push(name.slice(1).replace(/\.tga$/i,'.btx'));}
 type Group={slot:number;pass:BnmMapPass;twoSided:boolean;p:number[];uv:number[];c:number[];ix:number[]};const groups=new Map<number,Group>();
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
  if(tex>=names.length)throw new Error('Missing map texture slot');
  uv=Array.from({length:8},(_,j)=>f(u+j*4));
  // 11D4E0 classifies packets by the UV descriptor and face attributes.
  // The currently supported packets are base color and depth-disabled additive.
  const mode=source[u+35],pass:BnmMapPass=nativePackets&&mode===0x20?2:0;
  const twoSided=nativePackets&&!!(flags&1);
  const materialFlags=u32(r+16)&0xb080;
  // 11D4E0 turns 0xA000 into descriptor bits 2 and 4. 11BE90 selects
  // shader 25 with fog_rate=0. Its color target reduces to texel * vertex
  // color, so it can use the existing base-color shader without fog.
  if(nativePackets&&(mode!==0&&mode!==0x20||(materialFlags!==0&&materialFlags!==0xa000)))
   unsupported??='11D4E0 material packet';
  const key=tex+128*(pass+Number(twoSided));
  const g=groups.get(key)??{slot:tex,pass,twoSided,p:[],uv:[],c:[],ix:[]};groups.set(key,g);const base=g.p.length/3;
  for(let j=0;j<corners;j++){
   const index=u32(r+j*4);if(index>=vertices)throw new Error('Map face index outside vertices');const p=vp+4+index*16;g.p.push(f(p),f(p+4),f(p+8));g.uv.push(uv[j*2],uv[j*2+1]);
   const color=ci+((flags&4)?j:0);if(color>=colorCount)throw new Error('Map color index outside table');for(let c=0;c<3;c++)g.c.push(Math.min(255,source[cp+2+color*3+c]*2)/255);g.c.push(1);
  }
  g.ix.push(base,base+1,base+2);if(corners===4)g.ix.push(base+2,base+3,base);
 }
 const packets:BnmMapPacket[]=[...groups.values()].map(g=>({slot:g.slot,pass:g.pass,twoSided:g.twoSided,geometry:{positions:new Float32Array(g.p),uvs:new Float32Array(g.uv),colors:new Float32Array(g.c),indices:g.p.length/3>65535?new Uint32Array(g.ix):new Uint16Array(g.ix)}}));
 const primitives:[number,Geometry3D][]=packets.map(({slot,geometry})=>[slot,geometry]);
 return {vertices,faces,names,primitives,packets,unsupported,animated};
}
