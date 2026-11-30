import type {Geometry3D} from './renderer3d.ts';

export type Point3=[number,number,number];
export type PlayerMovement={walkSpeed:number;walkAcceleration:number;runSpeed:number;runAcceleration:number;turnSlowdown:number;turnRate:number};
const f=Math.fround;
const PI=f(Math.PI),TAU=f(Math.PI*2),HALF_PI=f(Math.PI/2);
function scalar(n:number,label:string){if(!Number.isFinite(n)||!Number.isFinite(f(n)))throw new Error('Invalid native movement '+label);return f(n);}
function validateMovement(m:PlayerMovement){for(const key of ['walkSpeed','walkAcceleration','runSpeed','runAcceleration','turnSlowdown','turnRate'] as const)scalar(m[key],key);}
/** 060180 copies these CHARACTER64 float fields without clamping them. */
export function readPlayerMovement(bytes:Uint8Array,id:number):PlayerMovement{
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 if(bytes.length<40||!Number.isInteger(id)||id<0||id>=v.getUint32(32,true))throw new Error('Invalid movement character table');
 const p=v.getBigUint64(24,true);if(p<56n||p>BigInt(bytes.length)||p+72n*BigInt(v.getUint32(32,true))>BigInt(bytes.length))throw new Error('Movement table pointer outside source');
 const row=Number(p)+72*id,values=[40,44,48,52,56,60].map(o=>v.getFloat32(row+o,true));
 const m={walkSpeed:values[0],walkAcceleration:values[1],runSpeed:values[2],runAcceleration:values[3],turnSlowdown:values[4],turnRate:values[5]};validateMovement(m);return m;
}
/** Runtime actor+1408+40, ten consecutive float32 fields. Initial values must
 * come from 060180/actor state; this type is not an invented new-game state. */
export type NativeMovementState=PlayerMovement & {speed:number;targetSpeed:number;heading:number;targetHeading:number};
export type NativeMotionVectors={physicsFlags:number;directXY:[number,number];pendingXY:[number,number]};
export type NativeMotionResult={channel:'directXY'|'pendingXY';delta:[number,number];speed:number;targetSpeed:number};
function validateState(s:NativeMovementState){validateMovement(s);scalar(s.speed,'speed');scalar(s.targetSpeed,'target speed');scalar(s.heading,'heading');scalar(s.targetHeading,'target heading');}
function validateVectors(v:NativeMotionVectors){if(!Number.isInteger(v.physicsFlags)||v.physicsFlags<0||v.physicsFlags>65535||v.directXY.length!==2||v.pendingXY.length!==2)throw new Error('Explicit native physics state required');for(const n of [...v.directXY,...v.pendingXY])scalar(n,'physics vector');}
/** 103B80: at most sixteen float32 +/-2pi corrections, not atan2(sin,cos). */
export function nativeWrapAngle(value:number):number{let a=scalar(value,'angle');for(let n=0;n<16;n++){if(a>PI)a=f(a-TAU);else if(a< -PI)a=f(a+TAU);else return a;}return a;}
/** 1032C0 assembly subtracts xmm0 FROM xmm1, then jumps to 103B80. */
export function nativeAngleDifference(from:number,to:number){return nativeWrapAngle(f(scalar(to,'to angle')-scalar(from,'from angle')));}
/** 024260, including its unusual zero-only epsilon branch. BCAA0 copies the
 * returned heading to render+4 and physics+60; it does not negate the angle. */
export function nativeTurn(state:Pick<NativeMovementState,'heading'|'targetHeading'|'turnRate'>,input:{targetHeading:number;normalizedDelta:number;multiplier:number;epsilon:number}){
 const target=scalar(input.targetHeading,'target heading'),delta=scalar(input.normalizedDelta,'normalized delta'),multiplier=scalar(input.multiplier,'turn multiplier'),epsilon=scalar(input.epsilon,'turn epsilon');
 let factor=f(f(delta*scalar(state.turnRate,'turn rate'))*multiplier);if(factor>.5)factor=.5;
 let difference=nativeAngleDifference(state.heading,target),turn=f(difference*factor);
 if(epsilon>turn&&turn>f(-epsilon)&&turn>=0&&turn<=0){difference=0;turn=0;}
 state.targetHeading=target;state.heading=nativeWrapAngle(f(turn+f(state.heading)));
 return {heading:state.heading,absoluteDifference:f(Math.abs(difference))};
}
function addDisplacement(vectors:NativeMotionVectors,angle:number,speed:number,normalizedDelta:number,channel:'directXY'|'pendingXY'):NativeMotionResult['delta']{
 // cosf/sinf are platform math primitives. Float32 stores/arithmetic match the
 // SSE sites; JS transcendental last-bit parity with Microsoft's CRT is unproved.
 const dx=f(f(Math.cos(angle))*f(speed*normalizedDelta)),dy=f(f(Math.sin(angle))*f(normalizedDelta*speed)),v=vectors[channel];v[0]=f(f(v[0])+dx);v[1]=f(f(v[1])+dy);return [dx,dy];
}
/** 023970 -> 0239D0. movementAngle and facingAngle are separate native float
 * arguments. 05EA20 passes the post-turn RENDER heading for BOTH arguments. */
export function nativeAccelerate(state:NativeMovementState,vectors:NativeMotionVectors,input:{running:boolean;movementAngle:number;facingAngle:number;analogScale:number;speedMultiplier:number;normalizedDelta:number}):NativeMotionResult{
 validateState(state);validateVectors(vectors);const angle=scalar(input.movementAngle,'movement angle'),facing=scalar(input.facingAngle,'facing angle'),analog=scalar(input.analogScale,'analog scale'),multiplier=scalar(input.speedMultiplier,'speed multiplier'),delta=scalar(input.normalizedDelta,'normalized delta');
 let acceleration=f(input.running?state.runAcceleration:state.walkAcceleration);if(acceleration>1)acceleration=1;
 const selectedSpeed=f(f(input.running?state.runSpeed:state.walkSpeed)*multiplier),converted=f(f(f(f(selectedSpeed/60)/60)/60)*1000),difference=nativeWrapAngle(f(facing-angle));
 const turnPenalty=f(f(f(Math.abs(difference))/PI)*f(1-f(state.turnSlowdown))),target=f(f(1-turnPenalty)*f(converted*analog)),speed=f(f(f(target-f(state.speed))*acceleration)+f(state.speed));
 state.targetSpeed=target;state.speed=speed;const channel=(vectors.physicsFlags&0x80)?'directXY':'pendingXY';return {channel,delta:addDisplacement(vectors,angle,speed,delta,channel),speed,targetSpeed:target};
}
/** 0241A0 always accumulates into physics+28/+32, even when flag80 is set.
 * The <=.01 speed reset happens AFTER this sample's displacement is stored. */
export function nativeDecelerate(state:NativeMovementState,vectors:NativeMotionVectors,input:{renderHeading:number;normalizedDelta:number}):NativeMotionResult & {stopped:boolean}{
 validateState(state);validateVectors(vectors);const angle=scalar(input.renderHeading,'render heading'),delta=scalar(input.normalizedDelta,'normalized delta');let acceleration=f(state.walkAcceleration);if(acceleration>1)acceleration=1;
 const speed=f(f(f(0-f(state.speed))*acceleration)+f(state.speed));state.targetSpeed=0;state.speed=speed;const displacement=addDisplacement(vectors,angle,speed,delta,'pendingXY'),stopped=speed<=f(.01);if(stopped)state.speed=0;
 return {channel:'pendingXY',delta:displacement,speed:state.speed,targetSpeed:0,stopped};
}
export type NativeLocomotionInput={
 worldFlags:number;characterId:number;buttons:number;runButtonMask:number;runTimer:number;suppressMovement:boolean;
 stickAngle:number;stickMagnitude:number;cameraHeading:number;lockedCameraHeading:number;renderHeading:number;normalizedDelta:number;
};
/** The movement-kernel portion of 05EA20. Inputs name native globals/fields,
 * not browser WASD/camera guesses. The caller must still run 023D00/063000 and
 * native collision; pendingXY is not a permission to commit world position. */
export function nativeLocomotionStep(state:NativeMovementState,vectors:NativeMotionVectors,input:NativeLocomotionInput){
 validateState(state);validateVectors(vectors);
 for(const n of [input.worldFlags,input.buttons])if(!Number.isInteger(n)||n<0||n>0xffffffff)throw new Error('Explicit native locomotion flags required');
 if(!Number.isInteger(input.characterId)||input.characterId<0||input.characterId>65535||!Number.isInteger(input.runButtonMask)||input.runButtonMask<0||input.runButtonMask>65535||!Number.isInteger(input.runTimer)||input.runTimer< -32768||input.runTimer>32767)throw new Error('Explicit native locomotion actor state required');
 const magnitude=scalar(input.stickMagnitude,'stick magnitude'),delta=scalar(input.normalizedDelta,'normalized delta'),world=input.worldFlags,blockedInput=!!(world&0x18800000),human=((input.characterId-1)&65535)<=2;
 let runTimer=input.runTimer;const runPressed=human&&!blockedInput&&!!((input.buttons&65535)&input.runButtonMask);if(runPressed)runTimer=480;
 const running=!human||runPressed||runTimer!==0,clip=running?15:7;
 if(input.suppressMovement)return {kind:'suppressed' as const,clip,runTimer,running};
 if(blockedInput||magnitude===0){const motion=nativeDecelerate(state,vectors,{renderHeading:input.renderHeading,normalizedDelta:delta});return {kind:'decelerate' as const,clip,runTimer,running,motion,renderHeading:input.renderHeading,requiredPostHandlers:['023D00','063000','023D00'] as const};}
 const camera=scalar((world&0x800)?input.lockedCameraHeading:input.cameraHeading,'native camera heading'),stick=scalar(input.stickAngle,'native stick angle'),target=nativeWrapAngle(f(nativeWrapAngle(f(camera-HALF_PI))+stick));
 const turn=nativeTurn(state,{targetHeading:target,normalizedDelta:delta,multiplier:1,epsilon:0.06981316953897476}); // native 20E2D8 = 0x3d8efa35
 const analog=running?1:f(magnitude*f(1/128)),motion=nativeAccelerate(state,vectors,{running,movementAngle:turn.heading,facingAngle:turn.heading,analogScale:analog,speedMultiplier:1,normalizedDelta:delta});
 return {kind:'accelerate' as const,clip,runTimer,running,motion,renderHeading:turn.heading,requiredPostHandlers:['023D00','063000','023D00'] as const};
}

function uint32(n:number,label:string){if(!Number.isInteger(n)||n<0||n>0xffffffff)throw new Error('Explicit native '+label+' required');return n;}
function point3(p:Point3,label:string){if(!Array.isArray(p)||p.length!==3)throw new Error('Explicit native '+label+' required');for(const n of p)scalar(n,label);}
/** Native world adapter boundary. The adapter must resolve physics+96 ->
 * collisionObject+1592 to the actual game actor. A nearest render object is
 * not a substitute. Object identity preserves pointer equality and aliases. */
export type NativeLinkedMotionActor={
 actorFlags:number; // actor+4
 stateWord:number; // actor+36
 renderPosition:Point3; // actor.render+8
 pendingMovement:Point3; // actor.physics+28
 resultPosition:Point3; // actor.sidecar+96
 resultFlags:number; // actor.sidecar+112
};
export type NativePostMoveActor={
 contactFlags:number; // own physics+4, byte mask30
 pendingMovement:Point3; // own physics+28/+32/+36; Z must be supplied, never assumed0
 renderPosition:Point3;
 renderHeading:number;
 linkedActor:NativeLinkedMotionActor|null;
};
export type NativeCompanionSlots=readonly[NativeLinkedMotionActor|null,NativeLinkedMotionActor|null];
function validateLinked(a:NativeLinkedMotionActor){uint32(a.actorFlags,'linked actor flags');uint32(a.resultFlags,'linked result flags');if(!Number.isInteger(a.stateWord)||a.stateWord<0||a.stateWord>65535)throw new Error('Explicit native linked actor state word required');point3(a.renderPosition,'linked render position');point3(a.pendingMovement,'linked pending movement');point3(a.resultPosition,'linked result position');}
function validatePostActor(a:NativePostMoveActor){uint32(a.contactFlags,'contact flags');point3(a.pendingMovement,'pending movement');point3(a.renderPosition,'render position');scalar(a.renderHeading,'render heading');if(a.linkedActor===undefined)throw new Error('Explicit native linked actor resolution required');if(a.linkedActor!==null)validateLinked(a.linkedActor);}
function validateCompanions(slots:NativeCompanionSlots){if(!Array.isArray(slots)||slots.length!==2||slots.some(a=>a===undefined||(a!==null&&typeof a!=='object')))throw new Error('Exactly two explicit native companion slots required');}
/** 1032A0: XY bearing with float32 subtraction before atan2f. */
export function nativeBearing(from:Point3,to:Point3){point3(from,'bearing origin');point3(to,'bearing target');return f(Math.atan2(f(f(to[1])-f(from[1])),f(f(to[0])-f(from[0]))));}
/** 1045F0: ordered (x*x+y*y)+z*z, then sqrtf. */
export function nativeLength3(vector:Point3){point3(vector,'length vector');return f(Math.sqrt(f(f(f(f(vector[0])*f(vector[0]))+f(f(vector[1])*f(vector[1])))+f(f(vector[2])*f(vector[2])))));}
/** 104510: three ordered float additions; output may alias either operand. */
export function nativeAddVector3(out:Point3,left:Point3,right:Point3){point3(out,'vector output');point3(left,'vector left');point3(right,'vector right');for(let i=0;i<3;i++)out[i]=f(f(left[i])+f(right[i]));return out;}
/** 023D00: push the resolved linked actor's pending XY, gated by actual native
 * contact/actor flags. No world-position commit and no fabricated collision. */
export function nativePushLinkedActor(actor:NativePostMoveActor,requiredMask:number,excludedMask:number,scale:number){
 validatePostActor(actor);uint32(requiredMask,'required actor mask');uint32(excludedMask,'excluded actor mask');const factor=scalar(scale,'linked push scale');
 if(!(actor.contactFlags&0x30))return {applied:false as const,reason:'contact-flags' as const};
 let strength=f(nativeLength3(actor.pendingMovement)*factor);if(strength===0)strength=f(.05); // native20D750
 const linked=actor.linkedActor;if(linked===null)return {applied:false as const,reason:'no-linked-actor' as const};
 if(!(linked.actorFlags&requiredMask)||(linked.actorFlags&excludedMask))return {applied:false as const,reason:'linked-actor-flags' as const};
 const angle=nativeBearing(actor.renderPosition,linked.renderPosition),dx=f(f(Math.cos(angle))*strength),dy=f(f(Math.sin(angle))*strength);
 linked.pendingMovement[0]=f(dx+f(linked.pendingMovement[0]));linked.pendingMovement[1]=f(dy+f(linked.pendingMovement[1]));
 return {applied:true as const,angle,strength,delta:[dx,dy] as [number,number]};
}
/** 063000: select a lateral target only for the actual linked actor when it
 * matches either of the TWO native companion pointers. The branch tests the
 * returned bearing-minus-heading difference, not the heading's own sign. */
export function nativeRedirectCompanion(actor:NativePostMoveActor,companionSlots:NativeCompanionSlots){
 validatePostActor(actor);validateCompanions(companionSlots);const updates:{slot:0|1;angle:number;resultPosition:Point3;resultFlags:number}[]=[];
 if(!(actor.contactFlags&0x30)||actor.linkedActor===null)return updates;
 const linked=actor.linkedActor;
 for(let slot=0;slot<2;slot++)if(companionSlots[slot]===linked&&!(linked.stateWord&0xfffd)){
  const difference=nativeAngleDifference(actor.renderHeading,nativeBearing(actor.renderPosition,linked.renderPosition)),angle=nativeWrapAngle(difference<0?f(f(actor.renderHeading)-HALF_PI):f(f(actor.renderHeading)+HALF_PI));
  nativeAddVector3(linked.resultPosition,linked.renderPosition,[f(Math.cos(angle)),f(Math.sin(angle)),0]);linked.resultFlags=((linked.resultFlags&~0x10)|0x20)>>>0;
  updates.push({slot:slot as 0|1,angle,resultPosition:linked.resultPosition.slice() as Point3,resultFlags:linked.resultFlags});
 }
 return updates;
}
/** Exact 05EA20 tail call order/constant arguments. Resolving the graph and
 * invoking the native collision main pass remain the world adapter's job. */
export function nativeLocomotionPostStep(actor:NativePostMoveActor,companionSlots:NativeCompanionSlots){
 validatePostActor(actor);validateCompanions(companionSlots);
 const firstPush=nativePushLinkedActor(actor,0x801,0x10014,f(.9)); // 20CE5C=0x3f666666
 const companionUpdates=nativeRedirectCompanion(actor,companionSlots);
 const secondPush=nativePushLinkedActor(actor,4,0x10811,.5);
 return {firstPush,companionUpdates,secondPush};
}

export class NativeMovementUnsupportedError extends Error{readonly code='NATIVE_MOVEMENT_UNSUPPORTED';constructor(message:string){super(message);this.name='NativeMovementUnsupportedError';}}
const unsupported=():never=>{throw new NativeMovementUnsupportedError('Native actor/input/collision lifecycle is not recovered; render-geometry movement fallback is disabled');};
/** Compatibility guard only: previous render-mesh collision has been removed.
 * Kept as a rejecting export so old callers cannot silently keep using it. */
export class MapCollision{
 constructor(_geometries:readonly Geometry3D[]){unsupported();}
 get triangleCount():number{return unsupported();}
 groundAt(_x:number,_y:number,_z:number,_rise?:number,_drop?:number):number|undefined{return unsupported();}
 move(..._args:unknown[]):{position:Point3;blocked:boolean;grounded:boolean}{return unsupported();}
}
export type PlayerInput={x:number;y:number;cameraYaw:number;running?:boolean;enabled?:boolean};
/** Compatibility guard, NOT an active controller. Supply recovered native
 * state to the kernels above; no arbitrary collision/body/camera adapter. */
export class PlayerController{
 declare readonly position:Point3;declare heading:number;declare readonly movement:PlayerMovement;declare moving:boolean;declare running:boolean;declare blocked:boolean;declare grounded:boolean;declare motionClip:number;
 constructor(_options:{position:Point3;heading:number;movement:PlayerMovement;collision:MapCollision;shape?:unknown}){unsupported();}
 update(_delta:number,_input:PlayerInput):void{unsupported();}
}
