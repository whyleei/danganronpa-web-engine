import type {Geometry3D} from './renderer3d.ts';
import type {NativeVector} from './native-camera.ts';

export type BnbBackground={
 radius:number;
 textures:(string|null)[];
 packets:{slot:number;geometry:Geometry3D}[];
};

/** 1062D0/1063B0 → 1173C0. PSB7 sky geometry has its own texture slots
 * and 42-byte faces. Steam's static backgrounds use the ordinary opaque
 * shader 26 branch, regardless of the face's unused packet byte 0. */
export function decodeBnbBackground(source:Uint8Array):BnbBackground{
 const view=new DataView(source.buffer,source.byteOffset,source.byteLength);
 const requireRange=(at:number,length:number)=>{
  if(at<0||length<0||at+length>source.length)throw Error('PSB7 section outside source');
 };
 requireRange(0,40);
 if(view.getUint32(0,true)!==0x37425350||source.length>655360)throw Error('Expected bounded PSB7 background');
 const vertices=view.getUint32(8,true),faces=view.getUint32(16,true);
 const curves=view.getUint32(24,true),names=view.getUint32(32,true);
 for(const ptr of [vertices,faces,curves,names]){
  if(ptr&&ptr<40)throw Error('PSB7 section overlaps the header');
  requireRange(ptr,ptr?2:0);
 }
 if(curves&&view.getUint16(curves,true))throw Error('Native 102090 animated PSB7 background unavailable');
 const textures:(string|null)[]=Array(16).fill(null);
 if(names){
  let at=names;
  for(let i=0;i<textures.length;i++){
   const end=source.indexOf(0,at);
   if(end<0||end-at>=256)throw Error('Unterminated PSB7 texture name');
   if(end>at){
    const name=new TextDecoder('shift_jis',{fatal:true}).decode(source.subarray(at,end));
    if(!/^[a-z][a-z0-9_]+\.(?:tga|dds)$/i.test(name))throw Error('Unsupported PSB7 texture name');
    textures[i]=name.slice(1,-4)+'.btx';
   }
   at=end+1;
  }
 }
 if(!vertices||!faces)return {radius:0,textures,packets:[]};
 requireRange(vertices,4);requireRange(faces,4);
 const vertexCount=view.getUint32(vertices,true),faceCount=view.getInt16(faces,true);
 if(faceCount<0||faceCount>0x4000)throw Error('Invalid PSB7 face count');
 requireRange(vertices+4,vertexCount*12);requireRange(faces+4,faceCount*42);
 let maxLength=0;
 const points=new Float32Array(vertexCount*3),f=Math.fround;
 for(let i=0;i<points.length;i+=3){
  const [x,y,z]=[0,1,2].map(j=>view.getFloat32(vertices+4+(i+j)*4,true));
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z))throw Error('Invalid PSB7 vertex');
  points[i]=x;points[i+1]=y;points[i+2]=z;
  maxLength=Math.max(maxLength,f(Math.sqrt(f(f(f(x*x)+f(y*y))+f(z*z)))));
 }
 const groups=new Map<number,{p:number[];uv:number[];colors:number[];indices:number[]}>();
 for(let i=0;i<faceCount;i++){
  const at=faces+4+i*42,flags=source[at];
  if(!(flags&8))continue; // 1178C0 excludes untextured records.
  if(flags&0x77)throw Error('Native PSB7 alternate blend or layer unavailable');
  const slot=view.getInt8(at+1);
  if(slot<0||!textures[slot])throw Error('Native PSB7 packet has no texture');
  const g=groups.get(slot)??{p:[],uv:[],colors:[],indices:[]};
  groups.set(slot,g);
  const first=g.p.length/3;
  const count=view.getUint16(at+22,true)===view.getUint16(at+32,true)?3:4;
  for(let j=0;j<count;j++){
   const corner=at+2+j*10,index=view.getInt16(corner,true);
   if(index<0||index>=vertexCount)throw Error('PSB7 face vertex outside source');
   g.p.push(points[index*3],points[index*3+1],points[index*3+2]);
   g.uv.push(view.getInt16(corner+6,true)/16384,view.getInt16(corner+8,true)/16384);
   for(let c=0;c<3;c++)g.colors.push(Math.min(255,2*source[corner+2+c])/255);
   g.colors.push(1); // VS 26 takes alpha from the bloom constant (1).
  }
  g.indices.push(first,first+1,first+2);
  if(count===4)g.indices.push(first+2,first+3,first);
 }
 const packets=Array.from(groups,([slot,g])=>({slot,geometry:{
  positions:new Float32Array(g.p),uvs:new Float32Array(g.uv),
  colors:new Float32Array(g.colors),indices:new Uint16Array(g.indices)
 }}));
 return {radius:maxLength,textures,packets};
}

/** 117090 scales the sphere inside the far plane, rotates its descriptor
 * around native Z, and centers it on the presented camera. */
export function writeBnbTransform(out:Float32Array,radius:number,eye:NativeVector,far:number,shakeZ:number,yaw=0){
 const f=Math.fround,scale=f(far/f(radius+5));
 if(!(scale>0)||!Number.isFinite(scale))throw Error('Invalid native background scale');
 out[0]=out[5]=f(scale*f(Math.cos(yaw)));out[10]=scale;
 out[1]=f(scale*f(Math.sin(yaw)));out[4]=yaw===0?0:-out[1];
 out[12]=eye[0];out[13]=eye[1];out[14]=f(eye[2]+shakeZ);
}
