/** F7570/F7A20/F7F80/F84D0: native directional body contacts. Axis factoring
 * removes duplicated browser code while retaining original ordering/asymmetry. */
import {nativeBodyHalfExtents,type NativeFloorBody} from './native-body-floor.ts';
const f=Math.fround,add=(a:number,b:number)=>f(a+b),sub=(a:number,b:number)=>f(a-b),mul=(a:number,b:number)=>f(a*b);
export type NativeContactBody=NativeFloorBody & {pendingMovement:[number,number,number];contact:NativeContactBody|null};
export type NativeBodyContactState={flags:number;resultFlags:number;x:number;y:number;dx:number;dy:number;heading:number;bodyHeight:number;below:number};
export function clipNativeBodyAxis(body:NativeContactBody,bodies:readonly NativeContactBody[],out:NativeBodyContactState,axis:0|1,positive:boolean,pushStrength:number,floatingDelta:number){
 const own=nativeBodyHalfExtents(body),center=axis?out.y:out.x,edge=positive?add(center,own[axis]):sub(center,own[axis]),ortho=1-axis;
 // X passes keep the old Y box. Y passes include clipped pendingX in the old
 // X footprint. Expanding both axes would change corner collision behavior.
 let lo=sub(body.position[ortho],own[ortho]),hi=add(body.position[ortho],own[ortho]);
 if(axis===1){if(out.dx<=0)lo=add(lo,out.dx);else hi=add(hi,out.dx);}
 const bottom=sub(body.position[2],out.below),top=add(body.position[2],out.bodyHeight),pending=axis?out.dy:out.dx;
 let distance=positive?pending:-pending;
 for(const other of bodies){const p=other.position;if(other===body||(positive?p[axis]<=center:p[axis]>=center)||out.flags&other.flags&0x6000)continue;
  const ext=nativeBodyHalfExtents(other),candidate=positive?sub(sub(sub(p[axis],ext[axis]),edge),f(.001)):sub(sub(edge,add(p[axis],ext[axis])),f(.001));
  if(distance<=candidate||hi<=sub(p[ortho],ext[ortho])||add(p[ortho],ext[ortho])<=lo||out.flags&other.contactFlags&0x8000||body.contactFlags&other.flags&0x8000)continue;
  if(top<=p[2]||add(p[2],other.height)<=bottom)continue;
  distance=Math.max(0,candidate);out.resultFlags|=axis?0x20:0x10;body.contact=other;
  if(distance<=f(.01)&&!(out.flags&0x20)&&!(other.flags&0x40)){
   // Preserve (cos*strength/32)*delta SSE order, not cos*(strength*delta/32).
   const scale=mul(pushStrength,f(.03125));other.pendingMovement[0]=add(other.pendingMovement[0],mul(mul(f(Math.cos(out.heading)),scale),floatingDelta));other.pendingMovement[1]=add(other.pendingMovement[1],mul(mul(f(Math.sin(out.heading)),scale),floatingDelta));
  }
 }
 const next=positive?distance:-distance;if(axis){if(out.dy!==next)out.dy=next;}else if(out.dx!==next)out.dx=next;
}
