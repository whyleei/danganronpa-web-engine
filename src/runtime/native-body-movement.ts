import type {NativeLinkedMotionActor,NativeMotionVectors,NativeMovementState,NativePostMoveActor} from './player-controller.ts';
import type {NativeContactBody} from './native-body-contact.ts';
import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeActorLifecycle} from './native-scene-lifecycle.ts';
/** Persistent view: locomotion writes physics+28/+32 directly; F9AF0 consumes
 * the SAME pending array. No copy/commit bridge or second player position.
 * Construct once when the actual actor owner creates its physics object. */
export function nativeBodyMovementView(body:NativeContactBody):NativeMotionVectors{
 const pair=(pending:boolean):[number,number]=>{const out:[number,number]=[0,0];for(let i=0;i<2;i++)Object.defineProperty(out,i,{enumerable:true,configurable:false,get:()=>pending?body.pendingMovement[i]:body.position[i],set:(n:number)=>{if(!Number.isFinite(n))throw new Error('Invalid shared native displacement');if(pending)body.pendingMovement[i]=Math.fround(n);else body.position[i]=Math.fround(n);}});return out;};
 return {get physicsFlags(){return body.flags;},set physicsFlags(value:number){body.flags=value;},directXY:pair(false),pendingXY:pair(true)};
}

/** The player and chasers both pass work+40 to 023970/0241A0/024260. */
export function readNativeActorMovement(work:DataView):NativeMovementState{
 return {speed:work.getFloat32(40,true),targetSpeed:work.getFloat32(44,true),walkAcceleration:work.getFloat32(48,true),
  walkSpeed:work.getFloat32(52,true),runAcceleration:work.getFloat32(56,true),runSpeed:work.getFloat32(60,true),
  turnSlowdown:work.getFloat32(64,true),heading:work.getFloat32(68,true),targetHeading:work.getFloat32(72,true),turnRate:work.getFloat32(76,true)};
}
export function writeNativeActorMovement(work:DataView,state:NativeMovementState){
 work.setFloat32(40,state.speed,true);work.setFloat32(44,state.targetSpeed,true);
 work.setFloat32(68,state.heading,true);work.setFloat32(72,state.targetHeading,true);
}

/** Resolve physics+96 through the common actor list before applying 023D00. */
export function nativeActorContactMovement(actor:NativePoolActor,actors:NativeActorLifecycle){
 const body=actor.physics!,model=actor.model!,contact=body.contact,linked=contact?.actor;
 if(!(body.contactFlags&0x30)||!contact)return;
 if(!linked||!actors.owns(linked)||!linked.model||linked.physics!==contact)
  throw Error('Native023D00 linked collision actor unavailable');
 const work=linked.workView;
 const motion:NativeLinkedMotionActor={
  actorFlags:linked.flags,stateWord:linked.u16(36),pendingMovement:[...contact.pendingMovement],renderPosition:[...linked.model.position],
  resultPosition:[work.getFloat32(96,true),work.getFloat32(100,true),work.getFloat32(104,true)],resultFlags:work.getUint32(112,true)
 };
 const input:NativePostMoveActor={contactFlags:body.contactFlags,linkedActor:motion,renderHeading:model.heading,
  renderPosition:[...model.position],pendingMovement:[...body.pendingMovement]};
 return {input,motion,linked,commit:(redirect=false)=>{
  for(let i=0;i<3;i++)contact.pendingMovement[i]=motion.pendingMovement[i];
  if(redirect){
   motion.resultPosition.forEach((value,i)=>work.setFloat32(96+4*i,value,true));
   work.setUint32(112,motion.resultFlags,true);
  }
 }};
}
