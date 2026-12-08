/** Native0363A0 action dispatch and03CF00 command consumption. This does not
 * invent perception, path finding, attack hit tests or class-specific overrides. */
import {nativeAngleDifference} from './player-controller.ts';
import {findNativeCameraWorldActor,nativeFloorSegmentDistance} from './native-camera-collision.ts';
import type {NativeFloorSample,NativeMapCollision} from './native-map-collision.ts';
import type {NativeWorldActor,WorldPoint} from './native-world-state.ts';

/** 037900/0385E0. A missed weak-point arc still returns an ordinary
 * reaction for profiles whose configured priority is 2. */
export function nativeClassZeroHitPriority(profile:{left:number;right:number;action:number},heading:number,bearing:number,resistance:number){
 if(!resistance)return 0;
 return nativeEnemyHitArc(profile,heading,bearing)?profile.action:Number(profile.action===2);
}
/** 03C8B0 repeats region 15's ENEMY64 profile for the higher region indices. */
export function nativeEnemyHitProfile(tuning:DataView,index:number){
 const at=82+Math.min(index,15)*8;
 const radians=(degrees:number)=>Math.fround(Math.fround(degrees*Math.fround(6.2831855))/360);
 return {left:radians(tuning.getInt16(at+2,true)),right:radians(tuning.getInt16(at+4,true)),action:tuning.getInt16(at,true)};
}
/** 0385E0's directed angular bounds, including equal endpoints. */
export function nativeEnemyHitArc(profile:{left:number;right:number},heading:number,bearing:number){
 const f=Math.fround,angle=nativeAngleDifference(profile.left,nativeAngleDifference(heading,bearing));
 const directed=angle<0?f(f(Math.PI)-angle):angle;
 return profile.left===profile.right||directed<f(Math.abs(f(profile.left-profile.right))+f(.1));
}
export type NativeAiQueueState={readIndex:number;count:number;commands:Int32Array;arguments:Int16Array;extras:Int16Array;history:Int32Array;variables:Int16Array};
export type NativeAiCommand={command:number;argument:number;extra:number};
/** 003C90 reads the same eight signed actor work words written by 0363A0. */
export function nativeAiWorkCondition(variables:Int16Array,id:number,operand:number):boolean|undefined{
 const slot=id-15;
 if(slot<0||slot>=32)return;
 const value=variables[slot%8]!;
 if(slot<8)return value===operand;
 if(slot<16)return value<operand;
 if(slot<24)return value>operand;
 return value!==operand;
}
const criterionCommand=new Map([[5,5],[6,5],[8,37],[9,25],[10,39],[11,7],[13,10],[14,10],
 [15,11],[16,12],[17,13],[18,14],[19,15],[21,18],[22,19],[23,53],[24,54],[26,52]]);
/** 003C90 @ 0040F0 selects against the querying enemy's action word. */
export function nativeAiActionCriterion(id:number,command:number):boolean|undefined{
 if(id===7)return command===23||command===38;
 if(id===12)return command===8||command===9;
 if(id===25)return command>=11&&command<=15;
 const required=criterionCommand.get(id);
 return required===undefined?undefined:command===required;
}
/** 003BA0 compares the directed distances from the first bound, inclusive. */
export function nativeAiAngleWithin(angle:number,start:number,end:number){
 const f=Math.fround,pi=f(Math.PI);
 const forward=(angle:number)=>angle<0?f(f(angle+pi)+pi):angle;
 const compared=nativeAngleDifference(start,angle),span=nativeAngleDifference(start,end);
 return forward(compared)<=forward(span);
}
/** 040460 → 027C90 floor-distance and world-body probe. */
export function nativeEnemyTargetReachable(actor:NativeWorldActor,target:NativeWorldActor,collision:NativeMapCollision,
 actors:()=>Iterable<NativeWorldActor>,sample:NativeFloorSample,distance:number,from=actor.model!.position,
 probe={ignored:target,below:3,above:2}){
 const to=target.model!.position,point:WorldPoint=[0,0,0];
 return nativeFloorSegmentDistance(from,to,{height:from[2],step:.5,ignoreMask:0x8800000,start:Math.fround(.6),below:probe.below,above:probe.above},collision.noFloor,
  (x,y,z,mask)=>collision.sampleFloor(x,y,z,mask,false,sample).height,(x,y,z)=>{
   point[0]=x;point[1]=y;point[2]=z;
   return !!findNativeCameraWorldActor(actors(),probe.ignored,point,0x180,0x2f,Math.fround(.4),true);
  })===distance;
}
/** 067ED8/067FF4 use a lower, finer 027C90 probe than ordinary perception. */
export function nativeRampageChargeReachable(actor:NativeWorldActor,target:NativeWorldActor,collision:NativeMapCollision,
 actors:()=>Iterable<NativeWorldActor>,sample:NativeFloorSample){
 const f=Math.fround,from=actor.model!.position,to=target.model!.position,point:WorldPoint=[0,0,0];
 const dx=f(to[0]-from[0]),dy=f(to[1]-from[1]),distance=f(Math.sqrt(f(f(dx*dx)+f(dy*dy))));
 return nativeFloorSegmentDistance(from,to,{height:from[2],step:f(.1),ignoreMask:0x08400000,start:1.25,below:100,above:f(.65)},
  collision.noFloor,(x,y,z,mask)=>collision.sampleFloor(x,y,z,mask,false,sample).height,(x,y,z)=>{
   point[0]=x;point[1]=y;point[2]=z;
   return !!findNativeCameraWorldActor(actors(),target,point,-1,-1,f(.4),true);
  })===distance;
}
/** 039480 with ordinary/cautious tuning and 003C90's narrow scan. */
export function nativeAiTargetVisible(actor:NativeWorldActor,heading:number,target:NativeWorldActor,collision:NativeMapCollision,
 actors:()=>Iterable<NativeWorldActor>,sample:NativeFloorSample,coneDegrees:number,rangeHundredths:number,cautious=false,nearHundredths?:number){
 if(!actor.model||!actor.physics||!target.model)throw Error('Native039480 detached sight actor');
 if(!(actor.physics.contactFlags&1))return false;
 const f=Math.fround,from=actor.model.position,to=target.model.position;
 const floor=(x:number,y:number,z:number,mask:number)=>collision.sampleFloor(x,y,z,mask,false,sample).height;
 const ground=floor(...from,0);
 if(ground===collision.noFloor||from[2]>f(ground+f(.1)))return false;
 const dx=f(to[0]-from[0]),dy=f(to[1]-from[1]),squared=f(f(dx*dx)+f(dy*dy)),range=f(f(rangeHundredths*f(.01))/(cautious?5:1));
 const near=nearHundredths===undefined?undefined:f(f(nearHundredths*f(.01))/(cautious?5:1));
 if(near===undefined||squared>f(near*near)){
  if(squared>f(range*range))return false;
  const extent=f(f(f(coneDegrees*.5)*f(2*Math.PI))/360),angle=nativeAngleDifference(heading,f(Math.atan2(dy,dx)));
  if(angle < -extent||angle > extent)return false;
 }
 // 027C90 puts this actor in slot 1 of an otherwise empty probe list.
 const point:WorldPoint=[0,0,0],height=f(from[2]+f(1.2));
 const distance=nativeFloorSegmentDistance(from,to,{height,step:.5,ignoreMask:0x8800000,start:f(.6),below:f(2.6),above:f(1.2)},collision.noFloor,floor,(x,y,z)=>{
  point[0]=x;point[1]=y;point[2]=z;
  return !!findNativeCameraWorldActor(actors(),actor,point,0x180,15,f(.4),true);
 });
 return distance===f(Math.sqrt(squared));
}
function valid(s:NativeAiQueueState){if(!Number.isInteger(s.count)||s.count<0||s.count>64||!Number.isInteger(s.readIndex)||s.readIndex<0||s.readIndex>64||s.commands.length!==64||s.arguments.length!==64||s.extras.length!==64||s.history.length!==8||s.variables.length!==8)throw new Error('Explicit native AI queue/history state required');}
const commandMap=new Map([[0,0],[1,2],[2,3],[3,48],[5,32],[6,31],[8,8],[9,9],[10,9],[12,65],[13,66],[14,11],[15,12],[16,13],[17,14],[19,16],[20,17],[21,18],[22,63],[23,19],[24,21],[25,20],[26,1],[27,53]]);
export function dispatchNativeAiAction(s:NativeAiQueueState,action:number,argument:number,extra:number,randomInclusive:(min:number,max:number)=>number){
 valid(s);if(!Number.isInteger(action)||!Number.isInteger(argument)||!Number.isInteger(extra))throw new Error('Invalid native AI action');
 const append=(command:number,arg=argument)=>{if(s.count>=64)return;const n=s.count++;s.commands[n]=command;s.arguments[n]=arg;s.extras[n]=extra;};
 const roll=(max:number)=>{const n=randomInclusive(0,max);if(!Number.isInteger(n)||n<0||n>max)throw new Error('Native AI random range mismatch');return n;};
 if(commandMap.has(action))append(commandMap.get(action)!);
 else if(action===4){const n=roll(100);append(n<10?102:n<25?104:n<50?105:n<75?5:4);}
 else if(action===7)append(argument===-1?30:7,argument===-1?0:argument);
 else if(action===11){roll(4);append(10);} // result deliberately discarded in original asm
 else if(action===18){append(18,10);append(15);}
 else if(action>=30&&action<=37)s.variables[action-30]+=argument;
 else if(action>=38&&action<=45)s.variables[action-38]=argument;
 // Native default also records history; IDs28/29 are not fabricated commands.
 for(let i=0;i<7;i++)s.history[i]=s.history[i+1];s.history[7]=action;
}
/** 067710 queues full class6 combinations. The fallback is the shared 0363A0. */
export function dispatchNativeRampageAction(s:NativeAiQueueState,action:number,argument:number,extra:number,distance:number,
 randomInclusive:(min:number,max:number)=>number){
 if(action<15||action>18){dispatchNativeAiAction(s,action,argument,extra,randomInclusive);return;}
 valid(s);
 const append=(command:number,arg=0,aux=0)=>{
  if(s.count>=64)return;
  const n=s.count++;s.commands[n]=command;s.arguments[n]=arg;s.extras[n]=aux;
 };
 if(action===15){
  append(54,argument);append(12,40);append(41);
 }else if(action===16){
  append(54,20,extra);append(13,60);append(41,1);
 }else if(action===17){
  append(54,20,extra);
  const swap=randomInclusive(0,1)!==0,first=swap?56:57,second=swap?57:56;
  const wholeDistance=Math.trunc(distance),repeats=Math.trunc(wholeDistance/6)+randomInclusive(1,3);
  let duration=randomInclusive(18,24)+2*wholeDistance;
  for(let i=0;i<repeats&&duration>=0;i++){
   append(13,duration);append(randomInclusive(0,3)===0?first:second);
   duration-=randomInclusive(4,6);
  }
 }else append(15,argument,extra);
}
/** Increment BEFORE virtual+136, as03CF00 does. No implicit dequeue loop. */
export function consumeNativeAiCommand(s:NativeAiQueueState,execute:(command:NativeAiCommand)=>void){
 valid(s);if(!s.count){const command={command:0,argument:0,extra:0};execute(command);return command;}
 if(s.readIndex>=s.count)return;
 const n=s.readIndex++,command={command:s.commands[n],argument:s.arguments[n],extra:s.extras[n]};execute(command);return command;
}
/** 039AC0 Wait1 variants feed these words to02CF80. Values40..44 are
 * semantic motion IDs; resolve042EE0/042CF0 before requesting a PSCa clip. */
export function nativeWaitSequence(variant:number){const semantic=new Map([[0,0],[1,1],[2,40],[3,41],[24,42],[25,43],[26,44]]).get(variant);if(semantic===undefined)throw new Error('Native Wait1 variant not recovered');return new Int32Array([29,semantic,0,1,11,0,75,0]);}
