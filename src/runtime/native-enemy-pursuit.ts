import {findNativeCameraWorldActor} from './native-camera-collision.ts';
import type {NativePoolActor} from './native-actor-pool.ts';
import type {CollisionPoint,NativeFloorSample,NativeMapCollision} from './native-map-collision.ts';
import type {NativeWorldActor} from './native-world-state.ts';
import {nativeAngleDifference,nativeBearing,nativeWrapAngle} from './player-controller.ts';

const f=Math.fround;
const probeAngles=Float32Array.of(.2617994,-.22689281,.69813174,-.71558499,1.2217306,-1.186824,1.5533431,-1.5707964,0);
const probeDistances=Float32Array.of(.75,1.5,2.25,3);
const probeMargins=Float32Array.of(.4,.45,.5,.55);
// 2DEB50: four floating turns followed by a signed side weight per row.
const deflection=Float32Array.of(-.38397247,-.22689281,-.10471976,-.087266468,.38397247,.22689281,.10471976,.087266468,
 -.34906587,-.20943952,-.087266468,-.06981317,.34906587,.20943952,.087266468,.06981317,
 -.33161256,-.20943952,-.087266468,-.06981317,.33161256,.20943952,.087266468,.06981317,
 -.31415927,-.17453294,-.06981317,-.052359879,.31415927,.17453294,.06981317,.052359879,.20943952,.10471976,.052359879,.034906585);
const sideWeight=[2,-2,3,-3,3,-3,4,-4,-2];
const forwardActorDeflection=Float32Array.of(.20943952,.10471976,.052359879,.034906585);

export function nativePlanEnemyPursuit(actor:NativePoolActor,target:[number,number,number],gain:number,map:NativeMapCollision,
 actors:()=>Iterable<NativeWorldActor>,floor:NativeFloorSample,probePath=true) {
 const {model,physics:body}=actor;
 if(!model||!body)throw Error('Native027D70 pursuit actor detached');
 // 027DB1/027DCF copies the target XY and returns a fixed period when probes are disabled.
 if(!probePath)return {goal:[...target] as CollisionPoint,period:8};
 const [x,y,z]=model.position,dx=f(target[0]-x),dy=f(target[1]-y),distanceSquared=f(f(dx*dx)+f(dy*dy));
 const targetTurn=nativeAngleDifference(nativeBearing([x,y,z],target),model.heading);
 let straight=f(Math.max(-1.7,Math.min(1.7,targetTurn))),avoidance=0,weight=0,side=0;
 for(let ray=0;ray<probeAngles.length;ray++){
  const heading=nativeWrapAngle(f(model.heading-probeAngles[ray])),cos=f(Math.cos(heading)),sin=f(Math.sin(heading));
  let height=body.position[2];
  for(let step=0;step<probeDistances.length;step++){
   const distance=probeDistances[step],limit=f(distance+.5),stepWeight=4-step;
   if(f(limit*limit)>distanceSquared)continue;
   const px=f(x+f(cos*distance)),py=f(y+f(sin*distance));
   const next=map.sampleFloor(px,py,map.noFloor,0x0b800000,false,floor).height;
   const turn=deflection[ray*4+step];
   // 104C00 calls 085350 at 105195. Its 085591 write sets the live threshold.
   if(next===map.noFloor||next<f(height-body.maxDrop)||next>f(height+.5)){
    const reverse=ray===8&&avoidance<0;
    avoidance=f(avoidance+(reverse?-turn:turn));
    if(!reverse)side+=2*stepWeight*sideWeight[ray];
    weight+=stepWeight;
    break;
   }
   const hit=findNativeCameraWorldActor(actors(),actor,[px,py,next],0x896,0x0c,probeMargins[step],false);
   if(hit){
    const scale=hit.flags&0x814?.5:1;
    const sign=ray===8&&avoidance<0?-1:1;
    avoidance=f(avoidance+f(sign*scale*(ray===8?forwardActorDeflection[step]:turn)));
    side+=stepWeight*(ray===8?-2*sign:sideWeight[ray]);
    weight+=stepWeight;
   }
   height=map.sampleFloor(px,py,height,0,false,floor).height;
  }
 }
 const period=Math.trunc(weight/3)+1;
 avoidance=f(Math.max(f(-3.1241393),Math.min(f(3.1241393),avoidance)));
 if((avoidance>0&&side<0)||(avoidance<=0&&side>0))straight=f(straight/period);
 else avoidance=f(avoidance/period);
 let turn=nativeWrapAngle(f(straight+avoidance));
 if(side)turn=f(Math.max(-.15,Math.min(.15,turn)));
 turn=f(turn*f((distanceSquared<f(5.6624999)?.5:1)*gain));
 if(actor.characterId===48){
  turn=nativeWrapAngle(turn);
  turn=Math.max(Math.min(0,targetTurn),Math.min(Math.max(0,targetTurn),turn));
 }
 const heading=nativeWrapAngle(f(model.heading-turn));
 const horizon=probeDistances[2];
 return {goal:[f(x+f(f(Math.cos(heading))*horizon)),f(y+f(f(Math.sin(heading))*horizon)),target[2]] as CollisionPoint,
  period:Math.trunc(f(period*gain))};
}
