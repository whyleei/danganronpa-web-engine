/** FB350/F9AF0 body owner. Recovered gravity, floor/step, body contact,
 * support and smoothing writes share one actor state. Moving vertices/groups
 * are updated by the world owner before querying their current collision. */
import {NativeBodyFloorProbe,createNativeBodyFloorState,nativeBodyHalfExtents,type NativeBodyFloorState} from './native-body-floor.ts';
import {clipNativeBodyAxis,type NativeContactBody} from './native-body-contact.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import {nativeWrapAngle} from './player-controller.ts';
const f=Math.fround,add=(a:number,b:number)=>f(a+b),sub=(a:number,b:number)=>f(a-b),mul=(a:number,b:number)=>f(a*b),div=(a:number,b:number)=>f(a/b);
export type NativeBody=NativeContactBody & {
 polygon:number;smoothedZ:number;verticalVelocity:number;gravity:number;slopeLimit:number;maxDrop:number;
 floorMask:number;andFloorMask:number;floorSurface:number;andFloorSurface:number;
 support:NativeBody|null;
};
export type NativePhysicsConfiguration={stepHeight:number;substepDistance:number;padding:number;pushStrength:number};
/** Actual104C00 initial globals and30A300 data, not tunable player guesses. */
export function nativePhysicsBootConfiguration():NativePhysicsConfiguration{return {stepHeight:f(.26),substepDistance:10,padding:0,pushStrength:f(.03)};}
export type NativeBodySolveState=NativeBodyFloorState & {x:number;y:number;dx:number;dy:number;heading:number;travel:number;trial:number;bodyHeight:number;below:number;queryZ:number};
export type NativeBodySolverBindings={
 movingFloor?:(body:NativeBody,bodies:readonly NativeBody[])=>{height:number;polygon:number};
 /** FA402..FA8A5, actual polygon-edge crossing/retry. Never a generic slide. */
 mapEdgeSlide?:(body:NativeBody,bodies:readonly NativeBody[],state:NativeBodySolveState,clock:NativeWorldClock)=>'retry'|'stop';
};
// Read directly from30A310 (mask-indexed8-byte XY records).
const ledgeOffsets=[0,0,.5,.5,-.5,.5,0,.5,-.5,-.5,-.5,.5,-.5,0,-.5,.5,.5,-.5,.5,0,.5,.5,.5,.5,0,-.5,.5,-.5,-.5,-.5,0,0];
export class NativeBodySolver {
 readonly probe:NativeBodyFloorProbe;readonly config:NativePhysicsConfiguration;readonly bindings:NativeBodySolverBindings;
 private scratch:NativeBodySolveState|null=null;private placementScratch:NativeBodyFloorState|null=null;private active=false;
 constructor(probe:NativeBodyFloorProbe,config:NativePhysicsConfiguration,bindings:NativeBodySolverBindings={}){for(const value of Object.values(config))if(!Number.isFinite(value))throw new Error('Explicit native physics configuration required');this.probe=probe;this.config=config;this.bindings=bindings;}
 private prepare(body:NativeBody){
  if(!this.scratch)this.scratch={...createNativeBodyFloorState(body,this.config.padding),x:0,y:0,dx:0,dy:0,heading:0,travel:0,trial:0,bodyHeight:body.height,below:body.below,queryZ:0};
  const s=this.scratch,[x,y]=nativeBodyHalfExtents(body),extra=body.flags&0x800?this.config.padding:0;
  s.flags=body.flags;s.halfX=add(x,extra);s.halfY=add(y,extra);s.skipCorners=0;s.resultFlags=body.contactFlags&0x8000;s.supportMask=body.supportMask;s.support=null;s.trial=0;s.bodyHeight=body.height;s.below=body.below;
  return s;
 }
 private sample(body:NativeBody,bodies:readonly NativeBody[],x:number,y:number,s:NativeBodySolveState){s.queryZ=add(body.position[2],body.height);return this.probe.sample(body,bodies,x,y,s);}
 private raw(body:NativeBody,s:NativeBodySolveState,x:number,y:number){return this.probe.map.sampleFloor(x,y,s.queryZ,body.ignoreMask,s.includeBackfaces,s.query).height;}
 /** FA402..FA8A5. Native scans up to TEN future axis footprints, then tests
  * polygon-edge side changes and retries along the selected edge at half the
  * original travel. ASM FA599 is inc edi (Hex-Rays incorrectly prints5). */
 private slide(body:NativeBody,s:NativeBodySolveState):'retry'|'stop'{
  const left=sub(s.x,s.halfX),right=add(s.x,s.halfX),bottom=sub(s.y,s.halfY),upper=add(s.y,s.halfY),threshold=add(body.groundHeight,this.config.stepHeight),noFloor=this.probe.map.noFloor;
  let high=false;for(let i=0;i<4;i++)if(s.corners[i]>threshold){high=true;break;}
  if(!high){let dx=s.dx,dy=s.dy,edge=false;
   for(let distance=0;distance<10&&!edge;distance++){
    for(let i=0;i<4;i++){const xi=((i+1)>>1)&1,yi=i>>1,x=add(xi?right:left,dx),y=yi?upper:bottom;s.corners[i]=this.raw(body,s,x,y);if(s.corners[i]===noFloor){s.bounds[xi]=x;edge=true;break;}}
    if(edge)break;
    for(let i=0;i<4;i++){const xi=((i+1)>>1)&1,yi=i>>1,x=xi?right:left,y=add(yi?upper:bottom,dy);s.corners[i]=this.raw(body,s,x,y);if(s.corners[i]===noFloor){s.bounds[yi+2]=y;edge=true;break;}}
    if(!edge){dx=add(dx,s.dx);dy=add(dy,s.dy);}
   }if(!edge)return 'stop';
  }
  while(s.trial<4){const i=s.trial,xi=((i+1)>>1)&1,yi=i>>1,x=xi?right:left,y=yi?upper:bottom;
   if(s.corners[i]<=threshold||this.raw(body,s,x,y)>=noFloor){s.trial++;continue;}
   if(s.corners[i]<noFloor&&s.corners[i]>body.groundHeight){const z=s.queryZ;s.includeBackfaces=true;s.queryZ=add(body.groundHeight,10);if(this.raw(body,s,s.bounds[xi],s.bounds[yi+2])===noFloor){s.trial++;continue;}s.queryZ=z;}
   const face=this.probe.map.faces[s.query.polygon];if(!face)throw new Error('Native slide floor polygon missing');const count=face.indices[2]===face.indices[3]?3:4;
   for(let edge=0;edge<count;edge++){const a=this.probe.map.vertices[face.indices[edge]],b=this.probe.map.vertices[face.indices[(edge+1)%count]],ex=sub(b[0],a[0]),ey=sub(b[1],a[1]);
    const from=sub(mul(sub(y,a[1]),ex),mul(sub(x,a[0]),ey)),to=sub(mul(sub(s.bounds[yi+2],a[1]),ex),mul(sub(s.bounds[xi],a[0]),ey));
    if(mul(to,from)>=0)continue;
    let heading=f(Math.atan2(ey,ex));if(Math.abs(nativeWrapAngle(sub(heading,s.heading)))>=f(Math.PI/2))heading=nativeWrapAngle(add(heading,f(Math.PI)));
    const distance=mul(s.travel,f(.5));s.dx=mul(f(Math.cos(heading)),distance);s.dy=mul(f(Math.sin(heading)),distance);s.resultFlags=(s.resultFlags&0xfafb)|0x200;s.trial++;return 'retry';
   }s.trial++;
  }return 'stop';
 }
 private metadata(body:NativeBody,s:NativeBodySolveState){body.polygon=s.polygon;body.floorMask=s.mask;body.andFloorMask=s.andMask;body.floorSurface=s.surface;body.andFloorSurface=s.andSurface;body.support=s.support as NativeBody|null;if(s.part)s.resultFlags|=0x2000;}
 private stopSupportVelocity(body:NativeBody){if(body.support&&body.support.verticalVelocity>0)body.support.verticalVelocity=0;}
 private recoverLedge(body:NativeBody,bodies:readonly NativeBody[],s:NativeBodySolveState){
  for(let attempt=0;attempt<256;attempt++){
   this.sample(body,bodies,body.position[0],body.position[1],s);const z=body.position[2];for(let i=0;i<4;i++)if(s.corners[i]>z)s.skipCorners|=1<<i;
   if(!s.skipCorners){body.flags&=0xfeff;return;}
   if(s.skipCorners!==15){body.position[0]=add(body.position[0],ledgeOffsets[s.skipCorners*2]);body.position[1]=add(body.position[1],ledgeOffsets[s.skipCorners*2+1]);this.sample(body,bodies,body.position[0],body.position[1],s);body.groundHeight=s.maximum;return;}
   s.skipCorners=0;let found=false,angle=0;
   for(let direction=0;direction<4;direction++,angle=add(angle,f(Math.PI/2))){const dx=mul(f(Math.cos(angle)),-.5),dy=mul(f(Math.sin(angle)),-.5);this.sample(body,bodies,add(body.position[0],dx),add(body.position[1],dy),s);
    let corner=0;while(corner<4&&z<s.corners[corner])corner++;if(corner===4)continue;
    body.groundHeight=s.corners[corner];if(attempt){body.pendingMovement[0]=dx;body.pendingMovement[1]=dy;s.skipCorners=15;return;}
    body.position[0]=add(body.position[0],dx);body.position[1]=add(body.position[1],dy);found=true;break;
   }
   if(!found){s.skipCorners=15;return;}
  }throw new Error('Native ledge recovery exceeds bounded query');
 }
 advance(body:NativeBody,bodies:readonly NativeBody[],clock:NativeWorldClock){
  if(body.flags&0x80)return body.contactFlags;
  if(this.active)throw new Error('Native body solver cannot reenter');this.active=true;
  try{return this.solve(body,bodies,clock);}finally{this.active=false;}
 }
 private solve(body:NativeBody,bodies:readonly NativeBody[],clock:NativeWorldClock){
  const s=this.prepare(body),p=body.position,v=body.pendingMovement,oldContact=body.contactFlags,step=!(s.flags&1)||oldContact&1?this.config.stepHeight:f(.01);
  if(s.flags&0x400){const z=p[2],smooth=body.smoothedZ;if(mul(step,2)<Math.abs(sub(z,smooth))){if(body.groundHeight>z)p[2]=body.groundHeight;}else{p[2]=smooth;body.smoothedZ=z;}if(body.verticalVelocity>0&&body.groundHeight>p[2])p[2]=body.groundHeight;}
  body.contact=null;
  if(body.polygon>=0){const face=this.probe.map.faces[body.polygon];if(!face)throw new Error('Native body floor polygon missing');
   const group=face.groupSlot>=0?this.probe.map.groups[face.groupSlot]:null;
   if(face.flags&0x40000||face.flags&0x80000&&group?.state128){
    let q:{height:number;polygon:number};if(this.bindings.movingFloor)q=this.bindings.movingFloor(body,bodies);else{
     if(!this.placementScratch)this.placementScratch=createNativeBodyFloorState(body,this.config.padding);const out=this.placementScratch;out.flags=s.flags;out.halfX=s.halfX;out.halfY=s.halfY;out.supportMask=body.supportMask;
     q=this.probe.placement(body,bodies,p[0],p[1],out);
    }
    if(q.height<this.probe.map.noFloor){const prior=body.groundHeight;if(prior>q.height){if(p[2]===prior&&body.verticalVelocity<=0&&sub(p[2],q.height)<.5){body.groundHeight=q.height;p[2]=q.height;body.smoothedZ=q.height;}else body.groundHeight=q.height;}
     else if(face.groupSlot<0||q.polygon>=0&&face.groupSlot===this.probe.map.faces[q.polygon]?.groupSlot){body.groundHeight=q.height;if(q.height>p[2]){p[2]=q.height;body.smoothedZ=q.height;}}}
   }
  }
  if(!(s.flags&1)){const dt=mul(clock.floatingDelta,f(.125)),gravity=mul(dt,body.gravity),velocity=body.verticalVelocity;v[2]=add(sub(mul(velocity,dt),mul(mul(gravity,dt),f(.5))),v[2]);body.verticalVelocity=sub(velocity,gravity);if(body.verticalVelocity===0)body.verticalVelocity=f(-.00001);}
  if(s.flags&0x100&&this.probe.map.grid)this.recoverLedge(body,bodies,s);
  s.x=p[0];s.y=p[1];s.dx=v[0];s.dy=v[1];
  if(oldContact&0x80){this.sample(body,bodies,p[0],p[1],s);body.groundHeight=s.height;body.support=s.support as NativeBody|null;}else body.support=null;
  let steps=0;if(s.flags&0x200){const distance=Math.max(Math.abs(v[0]),Math.abs(v[1])),limit=sub(this.config.substepDistance,f(.002));if(distance>limit){steps=2;while(div(distance,steps)>limit){if(++steps>127)throw new Error('Native body subdivision exceeds signed-byte capacity');}}}
  let remaining=steps,abort=false;
  if(s.dx!==0||s.dy!==0)for(let pass=0;pass<128;pass++){
   if(remaining){const factor=div(1,steps);s.dx=mul(factor,v[0]);s.dy=mul(factor,v[1]);remaining--;}
   s.heading=f(Math.atan2(s.dy,s.dx));s.travel=f(Math.sqrt(add(mul(s.dx,s.dx),mul(s.dy,s.dy))));
   let accepted=false;
   for(let retry=0;retry<256;retry++){
    if(retry===255)throw new Error('Native body collision retry exceeds bounded query');
    if(!(s.flags&0x10)&&bodies.length){if(s.dx!==0)clipNativeBodyAxis(body,bodies,s,0,s.dx>0,this.config.pushStrength,clock.floatingDelta);if(s.dy!==0)clipNativeBodyAxis(body,bodies,s,1,s.dy>0,this.config.pushStrength,clock.floatingDelta);}
    let dx=s.dx,dy=s.dy;const valid=this.sample(body,bodies,add(s.x,dx),add(s.y,dy),s);
    if(sub(body.groundHeight,s.minimum)<=body.maxDrop){
     if(valid){s.x=add(s.x,dx);s.y=add(s.y,dy);this.metadata(body,s);
      if(!(s.flags&1)&&body.verticalVelocity<0&&oldContact&1){const drop=sub(s.height,sub(body.groundHeight,body.below));if(drop<0&&drop>f(-.125))v[2]=add(drop,v[2]);}
      body.groundHeight=s.height<this.probe.map.noFloor?s.height:sub(body.groundHeight,f(.25));accepted=true;break;
     }
     s.resultFlags|=4;const base=sub(p[2],body.below);
     if(base<=body.groundHeight&&step>sub(s.height,base)&&(s.slope&255)<=body.slopeLimit){
      p[2]=add(s.height,f(.063));if(s.flags&8){const scale=f(Math.cos(div(mul((s.slope<<24)>>24,f(2*Math.PI)),360)));dx=mul(dx,scale);dy=mul(dy,scale);}
      if(this.sample(body,bodies,add(s.x,dx),add(s.y,dy),s)&&s.height!==this.probe.map.noFloor){const rise=sub(s.height,base);if(rise<step){s.x=add(s.x,dx);s.y=add(s.y,dy);v[2]=sub(v[2],rise);body.groundHeight=s.height;p[2]=sub(s.height,body.below);this.metadata(body,s);s.resultFlags&=0xfffb;accepted=true;break;}}
      p[2]=base;
     }
    }else s.resultFlags|=0x404;
    if(!(s.flags&0x1004)){abort=true;break;}
    if(s.flags&0x1000){let scale=0,angle=s.heading;switch(s.trial){case 0:scale=mul(s.travel,f(.3));break;case 1:scale=mul(s.travel,f(.7));angle=add(angle,f(.34906587));break;case 2:angle=sub(angle,f(.34906587));break;case 3:scale=mul(s.travel,f(.5));angle=add(angle,f(1.0471976));break;case 4:angle=sub(angle,f(1.0471976));break;default:abort=true;}
     if(abort)break;s.trial++;s.dx=mul(f(Math.cos(angle)),scale);s.dy=mul(f(Math.sin(angle)),scale);if(s.dx===0&&s.dy===0){abort=true;break;}s.resultFlags=(s.resultFlags&0xfafb)|0x200;continue;
    }
    if(p[2]<=body.groundHeight&&p[0]===s.x&&p[1]===s.y){const next=this.bindings.mapEdgeSlide?this.bindings.mapEdgeSlide(body,bodies,s,clock):this.slide(body,s);if(next==='retry')continue;}
    break;
   }
   if(abort)break;p[0]=s.x;p[1]=s.y;if(accepted&&remaining&&!(s.resultFlags&0x734))continue;break;
  }
  if(body.support)s.resultFlags|=0x80;
  const oldZ=p[2],vertical=v[2];
  if(vertical>0){p[2]=add(vertical,p[2]);s.supportMask=0;const valid=this.sample(body,bodies,p[0],p[1],s);s.resultFlags|=0x800;if(!valid){p[2]=oldZ;body.verticalVelocity=0;s.resultFlags|=8;}
   if(!body.support&&s.support){s.resultFlags|=0x80;body.groundHeight=s.height;body.support=s.support as NativeBody;if(s.height>p[2]){s.resultFlags|=0x40;this.stopSupportVelocity(body);}}
  }else{
   if(vertical<0)s.resultFlags|=0x1000;
   if(sub(p[2],body.below)>add(body.groundHeight,f(.1))&&!body.support&&!(s.flags&0x10)&&bodies.length){this.sample(body,bodies,p[0],p[1],s);if(s.support){s.resultFlags|=0x80;body.groundHeight=s.height;body.support=s.support as NativeBody;if(s.height>p[2]){s.resultFlags|=0x40;this.stopSupportVelocity(body);}}}
   p[2]=add(vertical,p[2]);const floor=sub(body.groundHeight,body.below);if(floor>=p[2]){p[2]=floor;body.verticalVelocity=0;s.resultFlags|=9;if(s.resultFlags&0x80){s.resultFlags|=0x40;this.stopSupportVelocity(body);}}
  }
  if(s.flags&1&&p[2]===sub(body.groundHeight,body.below))s.resultFlags|=1;if(s.resultFlags&1&&!(oldContact&1))s.resultFlags|=2;
  if(s.flags&0x400){const z=p[2],smooth=body.smoothedZ;if(z!==smooth){if(s.resultFlags&1&&z>smooth&&mul(step,2)>sub(z,smooth)){s.resultFlags|=0x4000;body.smoothedZ=Math.min(add(mul(clock.floatingDelta,f(.001875)),smooth),z);if(sub(z,body.smoothedZ)>step)body.smoothedZ=sub(z,step);}else body.smoothedZ=z;}const current=p[2];p[2]=body.smoothedZ;body.smoothedZ=current;}
  body.contactFlags=s.resultFlags&65535;v[0]=0;v[1]=0;v[2]=0;return body.contactFlags;
 }
}
