import {multiplyAffine} from './model-transform.ts';
import {nativePoseMatrix} from './bnc-animation.ts';
import {decodeNativeUvAnimation} from './native-uv-animation.ts';
export type ModelPrimitive={positions:Float32Array;uvs:Float32Array;uvTracks?:Float32Array;normals:Float32Array;colors:Float32Array;indices:Uint16Array;textureSlot:number;textureSlots?:readonly number[];uvGroup:number;materialFlags:number;flags:number;palette:number[];skin:{positions:Float32Array;normals?:Float32Array;boneIndices:Float32Array;weights:Float32Array;offsets:Float32Array}};
/** Steam 108910/119540/117A40 native GPU packet, frame-zero pose only.
 * No scanning for geometry, texture pairing or guessed UV records.
 */
export function decodeNativeBnc(source:Uint8Array){
 const v=new DataView(source.buffer,source.byteOffset,source.byteLength);
 const need=(o:number,n:number)=>{if(!Number.isSafeInteger(o)||!Number.isSafeInteger(n)||o<0||n<0||o+n>source.length)throw new Error('Model range outside file');};
 const u8=(o:number)=>{need(o,1);return v.getUint8(o);},u16=(o:number)=>{need(o,2);return v.getUint16(o,true);},s16=(o:number)=>{need(o,2);return v.getInt16(o,true);},u32=(o:number)=>{need(o,4);return v.getUint32(o,true);},i32=(o:number)=>{need(o,4);return v.getInt32(o,true);};
 const ptr=(o:number)=>{need(o,8);const n=v.getBigUint64(o,true);if(n>BigInt(source.length))throw new Error('Model pointer outside file');return Number(n);};
 const f32=(o:number)=>{need(o,4);const f=v.getFloat32(o,true);if(!Number.isFinite(f))throw new Error('Nonfinite model attribute');return f;};
 const string=(o:number)=>{let s='';for(let i=0;i<256;i++){const c=u8(o+i);if(!c)return s;if(c<32||c>126)throw new Error('Invalid model name');s+=String.fromCharCode(c);}throw new Error('Unterminated model name');};
 if(source.length>32*1024*1024||u32(0)!==0xfe1265ac||u32(12)!==0||u32(4)+u32(8)+16!==source.length)throw new Error('Unsupported BNC wrapper');
 const p=16,pscaBytes=u32(4),aux=p+pscaBytes;
 if(u32(p)!==0x61435350||u32(aux)!==0xf7a2c5e7||u32(aux+8)!==0x798)throw new Error('Missing native GPU packet');
 const pptr=(o:number)=>{const q=ptr(p+o);if(q>=pscaBytes)throw new Error('PSCa pointer outside section');return p+q;};
 const uvAnimation=ptr(p+80)?decodeNativeUvAnimation(source.subarray(0,aux),pptr(80)):undefined;
 const count=u8(p+4),mip=pptr(128),nodes=mip+ptr(mip+24),qtable=pptr(48),ttable=pptr(56);
 if(!count||count>255||!u8(p+5))throw new Error('Invalid model node count');need(nodes,count*48);
 const parent=new Int16Array(count);parent.fill(-1);
 const list=(o:number)=>{const ids:number[]=[];for(let i=0;i<=count;i++){const id=s16(o+i*2);if(id<0)return ids;if(id>=count)throw new Error('Invalid hierarchy node');ids.push(id);}throw new Error('Unterminated node list');};
 for(let i=0;i<count;i++){const o=ptr(nodes+i*48+32);if(o)for(const child of list(p+o)){if(parent[child]!==-1)throw new Error('Multiple node parents');parent[child]=i;}}
 const matrices:(Float32Array|undefined)[]=new Array(count),visiting=new Set<number>();
 const pose=(i:number):Float32Array=>{
  if(matrices[i])return matrices[i]!;if(visiting.has(i))throw new Error('Cyclic node hierarchy');visiting.add(i);
  const key=ptr(nodes+i*48+40);let x=0,y=0,z=0,scale=1,rx=0,ry=0,rz=0;
  if(key){const qi=i32(p+key),ti=i32(p+key+4);if(qi>=0){x=f32(qtable+qi*16);y=f32(qtable+qi*16+4);z=f32(qtable+qi*16+8);scale=f32(qtable+qi*16+12);}if(ti>=0){rx=f32(ttable+ti*12);ry=f32(ttable+ti*12+4);rz=f32(ttable+ti*12+8);}}
  const local=nativePoseMatrix(x,y,z,scale,rx,ry,rz);matrices[i]=parent[i]<0?local:multiplyAffine(local,pose(parent[i]));visiting.delete(i);return matrices[i]!;
 };
 for(let i=0;i<count;i++)pose(i);
 const packetBase=aux+0x798,packetBytes=u32(aux+16);need(packetBase,packetBytes);
 const packet=packetBase+ptr(aux+24),parts=u32(packet),table=packetBase+ptr(packet+8);
 if(!parts||parts>512)throw new Error('Invalid material count');need(table,parts*1672);
 const primitives:ModelPrimitive[]=[];
 for(let part=0;part<parts;part++){
  const m=table+part*1672,buffer=s16(m+28),start=u32(m+32),base=u32(m+36),num=u16(m+40),flags=u16(m+44),paletteCount=u8(m+10);
  if(flags&8)continue;if(buffer<0||buffer>1||!paletteCount||paletteCount>16||num%3)throw new Error('Unsupported draw packet');
  const h=aux+0xc8+buffer*56,vertices=u32(h-4),indices=u32(h),vp=aux+ptr(h-48),ip=aux+ptr(aux+0xa8+buffer*56);
  if(!vertices||vertices>65535||start+num>indices)throw new Error('Invalid native buffer counts');need(vp,vertices*72);need(ip,indices*2);
  const palette=Array.from({length:paletteCount},(_,i)=>u8(m+11+i));if(palette.some(n=>n>=count))throw new Error('Invalid bone palette');
  const offsets=packetBase+ptr(m);need(offsets,16*12);
  const raw:number[]=[],rawNormals:number[]=[],bones:number[]=[],weights:number[]=[],uvTracks:number[]=[];
  const positions:number[]=[],uvs:number[]=[],normals:number[]=[],colors:number[]=[],out:number[]=[],remap=new Map<number,number>();
  for(let k=0;k<num;k++){
   const index=base+u16(ip+(start+k)*2);if(index>=vertices)throw new Error('Native draw index out of range');
   let mapped=remap.get(index);if(mapped!==undefined){out.push(mapped);continue;}mapped=remap.size;remap.set(index,mapped);out.push(mapped);
   const at=vp+index*72,pos=[f32(at),f32(at+4),f32(at+8)],normal=[0,1,2].map(j=>Math.max(-1,v.getInt8(at+12+j)/127));
   raw.push(...pos);rawNormals.push(...normal);for(let j=0;j<4;j++){bones.push((flags&0x200)||j===0?f32(at+36+j*4):0);weights.push((flags&0x200)?f32(at+52+j*4):j===0?1:0);}
   const transformed=[0,0,0],n=[0,0,0],influences=flags&0x200?4:1;
   const firstBone=f32(at+36);if(!Number.isInteger(firstBone)||firstBone<0||firstBone>=palette.length)throw new Error('Invalid first skin bone');
   for(let j=0;j<influences;j++){
    const bone=f32(at+36+j*4),weight=influences===1?1:f32(at+52+j*4);
    if(!Number.isInteger(bone)||bone<0||bone>=palette.length||weight<0||weight>1)throw new Error('Invalid skin influence');
    const mat=matrices[palette[bone]]!;
    // Shader35 uses positions relative to influence0; later influences first
    // add cofs[firstBone]-cofs[bone]. Plain weighted matrices distort limbs.
    const local=pos.map((p,c)=>p+(j===0?0:f32(offsets+firstBone*12+c*4)-f32(offsets+bone*12+c*4)));
    for(let c=0;c<3;c++){transformed[c]+=weight*(local[0]*mat[c]+local[1]*mat[4+c]+local[2]*mat[8+c]+mat[12+c]);n[c]+=weight*(normal[0]*mat[c]+normal[1]*mat[4+c]+normal[2]*mat[8+c]);}
   }
   positions.push(...transformed);normals.push(...n);uvs.push(f32(at+24),f32(at+28));for(let j=0;j<4;j++)colors.push(u8(at+32+j)/255);
   if(uvAnimation)uvTracks.push(Math.trunc(f32(at+68)));
  }
  const textureSlots=Array.from({length:4},(_,i)=>v.getInt8(m+46+i));
  primitives.push({positions:new Float32Array(positions),uvs:new Float32Array(uvs),uvTracks:uvTracks.some(Boolean)?new Float32Array(uvTracks):undefined,normals:new Float32Array(normals),colors:new Float32Array(colors),indices:new Uint16Array(out),textureSlot:textureSlots[0],textureSlots,uvGroup:u8(m+50),materialFlags:u8(m+51),flags,palette,skin:{positions:new Float32Array(raw),normals:new Float32Array(rawNormals),boneIndices:new Float32Array(bones),weights:new Float32Array(weights),offsets:Float32Array.from({length:48},(_,i)=>i<paletteCount*3?f32(offsets+i*4):0)}});
 }
 return {name:string(pptr(120)),primitives,nodeCount:count,bindPose:matrices as Float32Array[],pose:'frame-zero' as const,...(uvAnimation?{uvAnimation}:{})};
}
/** PCHR64 records: B55B0/B4A40/B6D00, 224 bytes, ten ordered texture names. */
export function findModelBinding(data:Uint8Array,modelName:string){
 const v=new DataView(data.buffer,data.byteOffset,data.byteLength);const q=(o:number)=>{if(o<0||o+8>data.length)throw new Error('BND truncated');const n=v.getBigUint64(o,true);if(n>BigInt(data.length))throw new Error('BND pointer outside file');return Number(n);};
 const s=(o:number)=>{if(!o)return '';let r='';for(let i=0;i<256&&o+i<data.length;i++){const c=data[o+i];if(!c)return r;if(c<32||c>126)throw new Error('Invalid binding name');r+=String.fromCharCode(c);}throw new Error('Unterminated binding name');};
 if(data.length<56)throw new Error('BND truncated');const base=q(24),count=v.getUint32(32,true);if(count>65535||base+count*224>data.length)throw new Error('Invalid PCHR table');
 for(let i=0;i<count;i++){const at=base+i*224;if(s(q(at)).toLowerCase()!==modelName.toLowerCase())continue;const textures:string[]=[];for(let j=0;j<10;j++){const name=s(q(at+8+j*8));if(!name)break;if(!/^[a-z0-9_]+\.btx$/i.test(name))throw new Error('Unsupported texture name');textures.push(name);}return {record:i,textures};}
 throw new Error('Model missing from PCHR');
}
/** CHARACTER64 72-byte primary table consumed by 024F60. */
export function characterAttachments(data:Uint8Array,id:number){
 const v=new DataView(data.buffer,data.byteOffset,data.byteLength);if(data.length<40||!Number.isInteger(id)||id<0||id>=v.getUint32(32,true))throw new Error('Invalid character ID');
 const base=Number(v.getBigUint64(24,true)),at=base+id*72;if(!Number.isSafeInteger(at)||at+72>data.length)throw new Error('Character record outside data');
 return {body:v.getInt16(at,true),face:{model:v.getInt16(at+6,true),bone:v.getInt16(at+8,true)},hair:{model:v.getInt16(at+12,true),bone:v.getInt16(at+14,true)}};
}
