/** PSM9 collision resources and native F8D00/F6F60/F6E60 floor query.
 * Uses the ORIGINAL cell lists and collision flags, not renderer triangles.
 * 109F70 ->109310/109040/1091A0 build the derived records. Group/vertex
 * updates are owned by the native world and may be written explicitly.
 * This is not the F9AF0 body solver or a replacement movement controller. */
const f=Math.fround,add=(a:number,b:number)=>f(a+b),sub=(a:number,b:number)=>f(a-b),mul=(a:number,b:number)=>f(a*b),div=(a:number,b:number)=>f(a/b);
export type CollisionPoint=readonly [number,number,number];
export type NativeCollisionPlane={normal:CollisionPoint;reference:number};
export type NativeCollisionFace={indices:readonly [number,number,number,number];flags:number;mask:number;surface:number;group:number;groupSlot:number;bounds:readonly [number,number,number,number,number,number];planes:readonly [NativeCollisionPlane,NativeCollisionPlane];slopes:readonly [number,number]};
export type NativeCollisionGroup={object:number;type:number;position:CollisionPoint;bounds:[number,number,number,number];firstFace:number;faceCount:number;state128:number};
export type NativeFloorSample={height:number;polygon:number;part:number;slope:number;mask:number;surface:number;count:number};
class Reader{
 readonly b:Uint8Array;readonly v:DataView;constructor(b:Uint8Array){this.b=b;this.v=new DataView(b.buffer,b.byteOffset,b.byteLength);}
 need(o:number,n:number){if(!Number.isSafeInteger(o)||o<0||!Number.isSafeInteger(n)||n<0||o+n>this.b.length)throw new Error('Native collision data outside source');}
 u8(o:number){this.need(o,1);return this.b[o];}i16(o:number){this.need(o,2);return this.v.getInt16(o,true);}u16(o:number){this.need(o,2);return this.v.getUint16(o,true);}u32(o:number){this.need(o,4);return this.v.getUint32(o,true);}i32(o:number){this.need(o,4);return this.v.getInt32(o,true);}float(o:number){this.need(o,4);const n=this.v.getFloat32(o,true);if(!Number.isFinite(n))throw new Error('Nonfinite native collision scalar');return n;}
 ptr(o:number){this.need(o,8);const p=this.v.getBigUint64(o,true);if(p>BigInt(this.b.length))throw new Error('Native collision pointer outside source');return Number(p);}
}
function cross(a:CollisionPoint,b:CollisionPoint,c:CollisionPoint):CollisionPoint{
 const x=sub(b[0],a[0]),y=sub(b[1],a[1]),z=sub(b[2],a[2]),u=sub(c[0],a[0]),v=sub(c[1],a[1]),w=sub(c[2],a[2]);return [sub(mul(w,y),mul(v,z)),sub(mul(u,z),mul(w,x)),sub(mul(v,x),mul(u,y))];
}
/** 1091A0 uses (b-a)x(c-b), separately from109040's(c-a). */
export function nativeFaceNormal(a:CollisionPoint,b:CollisionPoint,c:CollisionPoint):CollisionPoint{
 const x=sub(b[0],a[0]),y=sub(b[1],a[1]),z=sub(b[2],a[2]),u=sub(c[0],b[0]),v=sub(c[1],b[1]),w=sub(c[2],b[2]);
 const [nx,ny,nz]=[sub(mul(w,y),mul(v,z)),sub(mul(u,z),mul(w,x)),sub(mul(v,x),mul(u,y))];
 const length=f(Math.sqrt(add(add(mul(nx,nx),mul(ny,ny)),mul(nz,nz))));
 if(length<f(.000001))return [0,0,1];
 const inverse=div(1,length);
 return [mul(nx,inverse),mul(ny,inverse),mul(nz,inverse)];
}
function slope(a:CollisionPoint,b:CollisionPoint,c:CollisionPoint){
 const [x,y,z]=nativeFaceNormal(a,b,c),xy=f(Math.sqrt(add(mul(x,x),mul(y,y))));
 return (Math.trunc(div(mul(sub(f(Math.PI/2),f(Math.atan2(z,xy))),360),f(2*Math.PI)))<<24)>>24;
}
const orient=(a:CollisionPoint,b:CollisionPoint,x:number,y:number)=>sub(mul(sub(b[0],a[0]),sub(y,a[1])),mul(sub(b[1],a[1]),sub(x,a[0])));
export class NativeMapCollision {
 readonly vertices:CollisionPoint[]=[];readonly vertexFlags:Uint8Array;readonly faces:NativeCollisionFace[]=[];readonly groups:NativeCollisionGroup[]=[];
 readonly grid:{spacing:number;inverseSpacing:number;originX:number;originY:number;width:number;height:number;cells:Int16Array;lists:Int16Array}|null;
 readonly noFloor:number;
 private listEnds=new Int32Array(0);
 private groupSample:NativeFloorSample={height:0,polygon:-1,part:0,slope:90,mask:0,surface:0,count:0};
 constructor(bytes:Uint8Array,noFloor:number){
  if(!Number.isFinite(noFloor))throw new Error('Explicit native world no-floor value required');this.noFloor=f(noFloor);const d=new Reader(bytes);if(d.u32(0)!==0x394d5350)throw new Error('Native collision requires PSM9');
  const vp=d.ptr(16),fp=d.ptr(24),gp=d.ptr(48),objects=d.ptr(8),groups=d.ptr(56),vc=vp?d.u32(vp):0,fc=fp?d.u32(fp):0;
  if(vc>1000000||fc>32767)throw new Error('Native collision record capacity exceeded');this.vertexFlags=new Uint8Array(vc);
  for(let i=0;i<vc;i++){const at=vp+4+16*i;this.vertices.push([d.float(at),d.float(at+4),d.float(at+8)]);this.vertexFlags[i]=d.u8(at+14);}
  const objectCount=objects?d.i16(objects):0;const groupMap=new Map<number,number>(),groupCount=groups?d.i16(groups):0;if(objectCount<0||objectCount>32767||groupCount<0||groupCount>128)throw new Error('Invalid native collision group count');
  for(let i=0;i<groupCount;i++){
   const at=groups+4+16*i,object=d.i16(at);if(object<0||object>=objectCount)throw new Error('Native collision group object missing');const obj=objects+4+48*object;
   groupMap.set(object,i);this.groups.push({object,type:d.i16(at+2),position:[d.float(at+4),d.float(at+8),d.float(at+12)],bounds:[0,0,0,0],firstFace:d.i16(obj+4),faceCount:d.i16(obj+6),state128:3});
   // Zero bounds/state128=3 are actual109F70 initialization, not live world
   // bounds. Native group transform updates must run before gameplay queries.
  }
  for(let i=0;i<fc;i++){
   const at=fp+4+44*i,indices=[0,4,8,12].map(o=>d.i32(at+o)) as [number,number,number,number];if(indices.some(n=>n<0||n>=vc))throw new Error('Native collision vertex missing');
   const points=indices.map(n=>this.vertices[n]),tri=indices[2]===indices[3],a=tri?[0,1,2]:[2,3,0],b=[0,1,2];
   let flags=d.u16(at+16);if(!(flags&0x80)){if(indices.some(n=>this.vertexFlags[n]&15))flags|=0x50000;if(d.u8(at+39))flags=(flags&0xfff7ffef)|0x80000;}
   const object=d.i16(at+36);this.faces.push({indices,flags,mask:d.u32(at+28),surface:d.u32(at+32),group:object,groupSlot:groupMap.get(object)??-1,
    bounds:[Math.min(...points.map(p=>p[0])),Math.max(...points.map(p=>p[0])),Math.min(...points.map(p=>p[1])),Math.max(...points.map(p=>p[1])),Math.min(...points.map(p=>p[2])),Math.max(...points.map(p=>p[2]))],
    planes:[{normal:cross(points[a[0]],points[a[1]],points[a[2]]),reference:a[1]},{normal:cross(points[b[0]],points[b[1]],points[b[2]]),reference:b[1]}],slopes:[slope(points[a[0]],points[a[1]],points[a[2]]),slope(points[b[0]],points[b[1]],points[b[2]])]});
  }
  if(!gp)this.grid=null;else{
   const spacing=d.float(gp),width=d.i16(gp+12),height=d.i16(gp+14),count=d.u32(gp+16);if(spacing<=0||width<0||height<0||width*height>16000000||count>16000000)throw new Error('Invalid native collision grid');
   const cells=Int16Array.from({length:width*height},(_,i)=>d.i16(gp+20+2*i)),start=gp+20+2*cells.length,lists=Int16Array.from({length:count},(_,i)=>d.i16(start+2*i));
   // Cache termination once, without copying, sorting or deduplicating the
   // original polygon lists. Queries do no per-cell array construction.
   this.listEnds=new Int32Array(lists.length);let end=-1;
   for(let i=lists.length-1;i>=0;i--){if(lists[i]<0)end=i;else if(lists[i]>=fc)throw new Error('Native collision cell polygon missing');this.listEnds[i]=end;}
   for(const at of cells){if(at>=lists.length)throw new Error('Native collision cell list missing');if(at>=0&&this.listEnds[at]<at)throw new Error('Native floor cell list unterminated');}
   this.grid={spacing,inverseSpacing:div(1,spacing),originX:d.float(gp+4),originY:d.float(gp+8),width,height,cells,lists};
  }
 }
 /** F6F60. Returns native half0/1 or-1. Boundaries remain inclusive. */
 contains(face:NativeCollisionFace,x:number,y:number,reverse:boolean):number{
  const b=face.bounds;if(x>b[1]||b[0]>x||y>b[3]||b[2]>y)return -1;
  const ids=face.indices,v0=this.vertices[ids[0]],v1=this.vertices[ids[1]],v2=this.vertices[ids[2]],v3=this.vertices[ids[3]];
  if(ids[2]===ids[3]){const a=orient(v0,v1,x,y),b=orient(v1,v2,x,y),c=orient(v2,v0,x,y);return (reverse?a<=0&&b<=0&&c<=0:a>=0&&b>=0&&c>=0)?0:-1;}
  const diagonal=orient(v0,v2,x,y);
  if(reverse?diagonal>0:diagonal<0){const a=orient(v0,v1,x,y),b=orient(v1,v2,x,y);return (reverse?a<=0&&b<=0:a>=0&&b>=0)?1:-1;}
  const a=orient(v2,v3,x,y),c=orient(v3,v0,x,y);return (reverse?a<=0&&c<=0:a>=0&&c>=0)?0:-1;
 }
 /** F6E60 with F8A90 recomputation for dynamic vertices. */
 height(face:NativeCollisionFace,part:number,x:number,y:number){
  let p=face.planes[part];if(!p)throw new Error('Native collision half missing');
  if(face.flags&0x10000){const order=face.indices[2]===face.indices[3]||part?[0,1,2]:[2,3,0];p={normal:cross(this.vertices[face.indices[order[0]]],this.vertices[face.indices[order[1]]],this.vertices[face.indices[order[2]]]),reference:order[1]};}
  else if(face.flags&0x200)return face.bounds[5];
  const [nx,ny,nz]=p.normal;if(nz===0)return face.bounds[5];const v=this.vertices[face.indices[p.reference]];return sub(v[2],div(add(mul(sub(y,v[1]),ny),mul(sub(x,v[0]),nx)),nz));
 }
 /** F8D00. Caller owns the scratch/result: out-of-grid metadata remains
  * unchanged just as in native code. Grid order is never sorted by height.
  * Groups/vertices reflect exactly the loader or actual world updates made
  * by their owner; loading this resource alone does not run map animations. */
 sampleFloor(x:number,y:number,z:number,ignoreMask:number,includeBackfaces:boolean,out:NativeFloorSample){
  if(!Number.isFinite(x)||!Number.isFinite(y)||!Number.isFinite(z)||!Number.isInteger(ignoreMask)||typeof includeBackfaces!=='boolean')throw new Error('Invalid native floor query');x=f(x);y=f(y);z=f(z);out.part=0;out.polygon=-1;out.height=this.noFloor;
  const g=this.grid;if(!g){out.mask=0;out.surface=0;return out;}
  // cvttss2si truncates toward ZERO: negative fractional cells can select0.
  const ix=Math.trunc(mul(sub(x,g.originX),g.inverseSpacing));if(ix<0||ix>=g.width)return out;const iy=Math.trunc(mul(sub(y,g.originY),g.inverseSpacing));if(iy<0||iy>=g.height)return out;
  out.count=0;out.slope=90;out.mask=0;out.surface=0;
  const list=g.cells[ix+iy*g.width];if(list>=0)this.scanFloor(list,this.listEnds[list],g.lists,x,y,z,ignoreMask,includeBackfaces,out,false);
  for(const group of this.groups){const b=group.bounds;if(group.type===4||x>b[1]||b[0]>x||y>b[3]||b[2]>y)continue;
   const next=this.groupSample;next.height=this.noFloor;next.polygon=-1;next.part=0;next.slope=90;next.mask=0;next.surface=0;next.count=0;
   if(group.firstFace<0||group.faceCount<0||group.firstFace+group.faceCount>this.faces.length)throw new Error('Native collision object face range invalid');
   this.scanFloor(group.firstFace,group.firstFace+group.faceCount,null,x,y,z,ignoreMask,includeBackfaces,next,true);if(next.count&&(next.height>out.height||!out.count))Object.assign(out,next);
  }return out;
 }
 private scanFloor(start:number,end:number,ids:Int16Array|null,x:number,y:number,z:number,ignoreMask:number,includeBackfaces:boolean,result:NativeFloorSample,groupMode:boolean){
  let published=false;
  for(let at=start;at<end;at++){const id=ids?ids[at]:at,face=this.faces[id];if(!face)throw new Error('Native floor polygon outside source');if(face.mask&ignoreMask||!(face.flags&0x400))continue;
   const reverse=!!(face.flags&0x100)&&(groupMode||!includeBackfaces),part=this.contains(face,x,y,reverse);if(part<0)continue;result.count=(result.count+1)&255;const height=this.height(face,part,x,y);
   if(reverse){published=false;if(groupMode&&z<height)result.count=0;}else if(!published){published=true;result.height=height;result.polygon=id;result.part=part;result.slope=face.slopes[part];result.mask=face.mask;result.surface=face.surface;}
   if(z>=height)break;
  }
 }
}
