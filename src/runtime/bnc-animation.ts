import {multiplyAffine} from './model-transform.ts';
const poseQuaternionScratch=new Float64Array(4);
/** Original PSCa node-name pointers are relative to the resident PSCa base. */
export function findNativePscaNamedPart(source:Uint8Array,name:Uint8Array,{preferred=-1,end,lastMatch=false}:{preferred?:number;end?:number;lastMatch?:boolean}={}){
 const v=new DataView(source.buffer,source.byteOffset,source.length);
 if(v.getUint32(0,true)!==0x61435350)throw Error('Native PSCa node names require a PSCa model');
 const count=source[4],table=Number(v.getBigUint64(104,true)),last=Math.min(count,end??count);
 if(!table||table+8*count>source.length)throw Error('Native PSCa node-name table unavailable');
 const equal=(part:number)=>{
  if(part<0||part>=last)return false;
  const start=Number(v.getBigUint64(table+8*part,true));
  if(!start||start+name.length>=source.length)throw Error('Native PSCa node name outside source');
  return !source[start+name.length]&&name.every((n,i)=>n===source[start+i]);
 };
 if(equal(preferred))return preferred;
 let found=-1;
 for(let part=1;part<last;part++)if(equal(part)){
  if(!lastMatch)return part;
  found=part;
 }
 return found;
}
/** 120700 -> 120580 quaternion matrix, then 10EBD0 scale/translation. */
export function nativePoseQuaternion(rx:number,ry:number,rz:number,out:Float32Array|Float64Array):void{
 const sx=Math.sin(-rx/2),sy=Math.sin(-ry/2),sz=Math.sin(-rz/2),cx=Math.cos(-rx/2),cy=Math.cos(-ry/2),cz=Math.cos(-rz/2);
 out[0]=cz*sx*cy-cx*sz*sy;out[1]=sz*sx*cy+cz*cx*sy;out[2]=cx*sz*cy+cz*sx*sy;out[3]=cz*cx*cy-sz*sx*sy;
}
export function nativePoseMatrix(x:number,y:number,z:number,scale:number,rx:number,ry:number,rz:number,out:Float32Array=new Float32Array(16)):Float32Array{
 nativePoseQuaternion(rx,ry,rz,poseQuaternionScratch);
 return poseMatrixFromQuaternion(x,y,z,scale,poseQuaternionScratch,out);
}
export function poseMatrixFromQuaternion(x:number,y:number,z:number,scale:number,q:Float32Array|Float64Array,out:Float32Array):Float32Array{
 const [qx,qy,qz,qw]=q;
 if(!(out instanceof Float32Array)||out.length!==16)throw new Error('Invalid pose matrix output');const m=out;m[0]=(1-2*(qz*qz+qy*qy))*scale;m[1]=2*(qy*qx-qw*qz)*scale;m[2]=2*(qw*qy+qz*qx)*scale;
 m[4]=2*(qw*qz+qy*qx)*scale;m[5]=(1-2*(qz*qz+qx*qx))*scale;m[6]=2*(qz*qy-qw*qx)*scale;
 m[8]=2*(qz*qx-qw*qy)*scale;m[9]=2*(qw*qx+qz*qy)*scale;m[10]=(1-2*(qy*qy+qx*qx))*scale;m[12]=x;m[13]=y;m[14]=z;m[3]=m[7]=m[11]=0;m[15]=1;return m;
}
export class BncAnimation {
 readonly nodeCount:number;readonly clipCount:number;
 private view:DataView;private source:Uint8Array;private nodes:number;private ps:number;private rotations:number;private directory:number;private parent:Int16Array;private maxFrame:number;
 private keyTables:Uint32Array;private evaluationOrder?:Uint16Array;
 private localScratch=new Float32Array(16);
 private localKey=new Float32Array(7);
 private roots?:readonly number[];
 private outputs=new WeakMap<Float32Array[],Float32Array[]>();
 constructor(source:Uint8Array){
  this.source=source;this.view=new DataView(source.buffer,source.byteOffset,source.byteLength);
  if(this.u32(0)!==0x61435350)throw new Error('Expected PSCa motion');this.nodeCount=this.u8(4);this.clipCount=this.u8(6);this.maxFrame=this.u16(10);
  const mip=this.ptr(128);this.nodes=mip+this.ptr(mip+24);this.need(this.nodes,this.nodeCount*48);this.ps=this.ptr(48);this.rotations=this.ptr(56);this.directory=this.ptr(32);this.parent=new Int16Array(this.nodeCount);this.parent.fill(-1);
  for(let i=0;i<this.nodeCount;i++){const p=this.ptr(this.nodes+i*48+32);if(!p)continue;for(let j=0;j<=this.nodeCount;j++){const child=this.i16(p+j*2);if(child<0)break;if(j===this.nodeCount||child>=this.nodeCount||this.parent[child]!==-1)throw new Error('Invalid motion hierarchy');this.parent[child]=i;}}
  this.keyTables=new Uint32Array(this.nodeCount);for(let i=0;i<this.nodeCount;i++)this.keyTables[i]=this.ptr(this.nodes+48*i+40);
 }
 private need(o:number,n:number){if(!Number.isSafeInteger(o)||o<0||n<0||o+n>this.source.length)throw new Error('Motion outside source');}
 private u8(o:number){this.need(o,1);return this.view.getUint8(o);}private u16(o:number){this.need(o,2);return this.view.getUint16(o,true);}private i16(o:number){this.need(o,2);return this.view.getInt16(o,true);}private u32(o:number){this.need(o,4);return this.view.getUint32(o,true);}private i32(o:number){this.need(o,4);return this.view.getInt32(o,true);}private f(o:number){this.need(o,4);const n=this.view.getFloat32(o,true);if(!Number.isFinite(n))throw new Error('Invalid motion scalar');return n;}
 private ptr(o:number){this.need(o,8);const n=this.view.getBigUint64(o,true);if(n>BigInt(this.source.length))throw new Error('Motion pointer outside source');return Number(n);}
 /** 106C80: a missing key table differs from a key with -1 components. */
 sampleLocal(node:number,frame:number,out:Float32Array):boolean{
  if(!Number.isInteger(node)||node<0||node>=this.nodeCount)throw new Error('Invalid motion node');
  const key=this.keyTables[node];
  if(!key)return false;
  // Static PSCa models can declare no motion frames and still store the
  // frame-zero component pair used by the native evaluator.
  if(!Number.isInteger(frame)||frame<0||frame>=Math.max(1,this.maxFrame))throw new Error('Invalid pose frame');
  const p=this.i32(key+8*frame),r=this.i32(key+8*frame+4);
  for(let i=0;i<4;i++)out[i]=p>=0?this.f(this.ps+16*p+4*i):Number(i===3);
  for(let i=0;i<3;i++)out[4+i]=r>=0?this.f(this.rotations+12*r+4*i):0;
  return true;
 }
 parentNode(node:number){return this.parent[node];}
 nodeFlags(node:number){return this.u8(this.nodes+node*48+14);}
 poseRoots():readonly number[]{
  if(this.roots)return this.roots;
  const pointer=this.ptr(40),roots:number[]=[];
  if(!pointer)throw Error('Native PSCa pose roots unavailable');
  for(let i=0;i<=this.nodeCount;i++){
   const node=this.i16(pointer+2*i);
   if(node<0)return this.roots=roots;
   if(node>=this.nodeCount)throw Error('Native PSCa pose root outside skeleton');
   roots.push(node);
  }
  throw Error('Unterminated PSCa pose roots');
 }
 findPartNode(part:number){
  if(part<0)return this.nodeCount-1;
  if(part<1000&&part<this.nodeCount)return part;
  if(part>=1000){
   const pointer=this.ptr(96);
   if(pointer)for(let i=0;i<this.nodeCount;i++)if(this.u16(pointer+2*i)===part)return i;
  }
  return -1;
 }
 partNode(part:number){
  const node=this.findPartNode(part);
  if(node<0)throw Error('Native PSCa part outside skeleton: '+part);
  return node;
 }
 clip(id:number){
  if(!Number.isInteger(id)||id<0||id>=this.clipCount)throw new Error('Invalid clip ID');const p=this.ptr(this.directory+16*id);if(!p)throw new Error('Empty clip');const keys:{frame:number;duration:number}[]=[];
  for(let i=0;i<4096;i++){const frame=this.i16(p+24*i),word=this.u16(p+24*i+2),duration=word&0x7fff;if(frame<0||frame>=this.maxFrame||!duration)throw new Error('Invalid clip key');keys.push({frame,duration});if(word&0x8000)return keys;}
  throw new Error('Unterminated clip');
 }
 /** Sample stored keys directly. Crossfade/interpolation is a separate native state. */
 pose(frame:number):Float32Array[]{
  return this.poseInto(frame,this.createPoseBuffer());
 }
 /** Each actor owns its output. Calling the compatibility pose() still returns
  * independent matrices; reusable storage never escapes into another actor. */
 createPoseBuffer():Float32Array[]{return Array.from({length:this.nodeCount},()=>new Float32Array(16));}
 poseInto(frame:number,out:Float32Array[]):Float32Array[]{
  if(!Number.isInteger(frame)||frame<0||frame>=this.maxFrame)throw new Error('Invalid pose frame');
  if(out.length!==this.nodeCount)throw new Error('Invalid pose output node count');
  const cached=this.outputs.get(out);let unchanged=!!cached;for(let i=0;unchanged&&i<out.length;i++)if(cached![i]!==out[i])unchanged=false;
  if(!unchanged){for(let i=0;i<out.length;i++){if(!(out[i] instanceof Float32Array)||out[i].length!==16)throw new Error('Invalid pose output matrix');for(let j=0;j<i;j++)if(out[i].buffer===out[j].buffer&&out[i].byteOffset<out[j].byteOffset+64&&out[j].byteOffset<out[i].byteOffset+64)throw new Error('Overlapping pose output matrices');}this.outputs.set(out,out.slice());}
  if(!this.evaluationOrder){const active=new Uint8Array(this.nodeCount),order:number[]=[];const visit=(i:number)=>{if(active[i]===2)return;if(active[i]===1)throw new Error('Motion cycle');active[i]=1;if(this.parent[i]>=0)visit(this.parent[i]);active[i]=2;order.push(i);};for(let i=0;i<this.nodeCount;i++)visit(i);this.evaluationOrder=new Uint16Array(order);}
  for(let at=0;at<this.evaluationOrder.length;at++){const i=this.evaluationOrder[at];
   const [x,y,z,s,rx,ry,rz]=this.sampleLocal(i,frame,this.localKey)?this.localKey:[0,0,0,1,0,0,0];
   if(this.parent[i]<0)nativePoseMatrix(x,y,z,s,rx,ry,rz,out[i]);else{nativePoseMatrix(x,y,z,s,rx,ry,rz,this.localScratch);multiplyAffine(this.localScratch,out[this.parent[i]],out[i]);}
  }return out;
 }
}
export class MotionPlayer {
 readonly animation:BncAnimation;readonly keys:{frame:number;duration:number}[];key=0;time=0;loops=0;paused=false;
 constructor(animation:BncAnimation,clip:number){this.animation=animation;this.keys=animation.clip(clip);}
 advance(nativeUnits:number){if(!Number.isFinite(nativeUnits)||nativeUnits<0)throw new Error('Invalid motion delta');if(this.paused)return;this.time+=nativeUnits;
  while(this.time>=this.keys[this.key].duration*32){this.time-=this.keys[this.key].duration*32;if(++this.key===this.keys.length){this.key=0;this.loops++;}}
 }
 get frame(){return this.keys[this.key].frame;}
}
