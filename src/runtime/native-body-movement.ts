import type {NativeMotionVectors} from './player-controller.ts';
import type {NativeContactBody} from './native-body-contact.ts';
/** Persistent view: locomotion writes physics+28/+32 directly; F9AF0 consumes
 * the SAME pending array. No copy/commit bridge or second player position.
 * Construct once when the actual actor owner creates its physics object. */
export function nativeBodyMovementView(body:NativeContactBody):NativeMotionVectors{
 const pair=(pending:boolean):[number,number]=>{const out:[number,number]=[0,0];for(let i=0;i<2;i++)Object.defineProperty(out,i,{enumerable:true,configurable:false,get:()=>pending?body.pendingMovement[i]:body.position[i],set:(n:number)=>{if(!Number.isFinite(n))throw new Error('Invalid shared native displacement');if(pending)body.pendingMovement[i]=Math.fround(n);else body.position[i]=Math.fround(n);}});return out;};
 return {get physicsFlags(){return body.flags;},set physicsFlags(value:number){body.flags=value;},directXY:pair(false),pendingXY:pair(true)};
}
