import {decodeLinInstructions,type LinFile,type LinInstruction} from '../formats/lin.ts';
import {NativeEventFile} from './scene-data.ts';

export type RectVolume={chunk:number;index:number;group:number;id:number;action:number;flags:number;cornerA:[number,number,number];cornerB:[number,number,number];data:Uint8Array};
export type WorldTrigger={eventId:number;group:number;id:number;action:number;entryOffset:number;minimum:[number,number];maximum:[number,number];centerZ:number;zTolerance:number;volume:RectVolume};
export type TriggerConditions={allowed:boolean;busy:boolean};
export type ActorUseBinding={eventId:number;group:number;id:number;entryOffset:number;nextOffset:number;position:readonly [number,number,number]};
const be16=(p:Uint8Array,offset=0)=>p[offset]*256+p[offset+1];
const f32=Math.fround;
/** A7DD0 reads XY from the model and Z from the physics body. */
export function nativeTriggerContains(trigger:WorldTrigger,position:readonly[number,number,number]){
 const [x,y,z]=position;
 return trigger.group!==99&&x>=trigger.minimum[0]&&x<=trigger.maximum[0]&&
  y>=trigger.minimum[1]&&y<=trigger.maximum[1]&&Math.abs(f32(z-trigger.centerZ))<trigger.zTolerance;
}

/** RECT00 converter 072D40/06DD30 -> runtime2572; 0711B0 extracts the
 * interaction volume. Coordinates are two absolute corners, not XY+extent.
 * An editor name does not supply a script or require a confirm button. */
export function decodeRectVolumes(bytes:Uint8Array,file=new NativeEventFile(bytes)):RectVolume[]{
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),out:RectVolume[]=[];
 for(const [chunk,c]of file.chunks.entries()){
  if(c.name!=='OBJTYP_RECT00')continue;
  if(c.size<16)throw new Error('Truncated RECT00 array');
  const stride=view.getUint32(c.offset,true),count=view.getUint32(c.offset+4,true),relative=view.getUint32(c.offset+8,true);
  if(count>4096||stride<24||relative<16||relative+count*stride>c.size)throw new Error('Invalid RECT00 array');
  for(let index=0;index<count;index++){
   const at=c.offset+relative+index*stride,parts=view.getUint32(at+20,true);
   if(view.getUint32(at,true)!==0xc0010000||parts>32||24+8*parts>stride)throw new Error('Invalid RECT00 binary chunk');
   const base=at+24+8*parts,data=new Uint8Array(2572),sizes=[80,2480,12],destinations=[0,80,2560];
   for(let j=0;j<parts;j++){
    const offset=view.getUint32(at+24+8*j,true),size=view.getUint32(at+28+8*j,true);
    if(base+offset+size>at+stride)throw new Error('RECT00 field outside record');
    if(j<3)data.set(bytes.subarray(base+offset,base+offset+Math.min(size,sizes[j])),destinations[j]);
   }
   const r=new DataView(data.buffer),cornerA=[80,84,88].map(o=>r.getFloat32(o,true)) as [number,number,number],cornerB=[100,104,108].map(o=>r.getFloat32(o,true)) as [number,number,number];
   if([...cornerA,...cornerB].some(n=>!Number.isFinite(n)))throw new Error('Nonfinite RECT00 coordinates');
   out.push({chunk,index,group:r.getUint16(8,true),id:r.getUint16(10,true),action:r.getInt16(2560,true),flags:r.getUint32(2568,true),cornerA,cornerB,data});
  }
 }return out;
}

/** A8450 joins loaded EV RECT00 volumes to the SAME file's 7023/7024
 * block. A7DD0 tests bounds and enters a borrowed LIN context at entryOffset.
 * Caller supplies the native eligibility gates and owns call/return/state.
 * This is not a generic click-to-talk override for visual POST_OBJ instances. */
export class WorldInteractions {
 readonly file:LinFile;
 readonly bindings:WorldTrigger[]=[];
 readonly actorUses:ActorUseBinding[]=[];
 constructor(file:LinFile){this.file=file;}
 /** EVENT64 flags bit4 controls registration. Native A8450 replaces the
  * context registry when a registering EV is loaded; non-registering EVs do
  * not erase existing triggers. Prepare completely before replacing state. */
 registerEvent(eventId:number,bytes:Uint8Array,eventFlags:number):readonly WorldTrigger[]{
  if(!Number.isInteger(eventId)||eventId<0||eventId>65535||!Number.isInteger(eventFlags)||eventFlags<0||eventFlags>0xffffffff)throw new Error('Invalid world event identity');
  if(!(eventFlags&4))return this.bindings;
  const volumes=decodeRectVolumes(bytes),instructions=decodeLinInstructions(this.file),start=instructions.findIndex(c=>c.opcode===0x7023&&be16(c.operands)===eventId),next:WorldTrigger[]=[];
  if(start>=0){
   const jump=instructions[start+1];if(jump?.opcode!==0x701b)throw new Error('World trigger block requires end-label jump');
   const label=be16(jump.operands),end=instructions.find(c=>c.opcode===0x7018&&be16(c.operands)===label);
   if(!end||end.offset<=jump.offset)throw new Error('Invalid world trigger end label');
   for(let i=start+2;i<instructions.length&&instructions[i].offset<end.nextOffset;i++){
    const c=instructions[i];if(c.opcode!==0x7024)continue;
    if(next.length>=64)throw new Error('Native world trigger registry capacity exceeded');
    const [group,id]=c.operands;
    // 06C510 first finds the RECT00 object with this group, then ID in that
    // object's array. Preserve source order rather than merging editor names.
    const volume=volumes.find(v=>v.group===group&&v.id===id);if(!volume)throw new Error(`Missing RECT00 binding ${eventId}/${group}/${id}`);
    const a=volume.cornerA,b=volume.cornerB;
    next.push({eventId,group,id,action:volume.action,entryOffset:c.nextOffset,minimum:[Math.min(a[0],b[0]),Math.min(a[1],b[1])],maximum:[Math.max(a[0],b[0]),Math.max(a[1],b[1])],centerZ:f32(f32(a[2]+b[2])*.5),zTolerance:volume.flags&1?1000:f32(.2),volume});
   }
  }
  this.bindings.splice(0,this.bindings.length,...next);return this.bindings;
 }
 matches(position:readonly [number,number,number],conditions:TriggerConditions):WorldTrigger[]{
  if(position.some(n=>!Number.isFinite(n)))throw new Error('Nonfinite interaction position');
  if(typeof conditions.allowed!=='boolean'||typeof conditions.busy!=='boolean')throw new Error('Explicit interaction eligibility required');
  if(!conditions.allowed||conditions.busy)return [];
  const point:[number,number,number]=[f32(position[0]),f32(position[1]),f32(position[2])];
  return this.bindings.filter(t=>nativeTriggerContains(t,point));
 }
 poll(position:readonly [number,number,number],conditions:TriggerConditions):WorldTrigger|undefined{return this.matches(position,conditions)[0];}
 /** 702D/09F1E0 ->045D00 binds a POST_ENM actor's use callback to a LIN
  * block. Call only when that instruction actually executes, after its actor
  * group has been created. The returned nextOffset skips the callback body. */
 registerActorUse(command:LinInstruction,position:readonly [number,number,number]):ActorUseBinding{
  if(command.opcode!==0x702d||position.some(n=>!Number.isFinite(n)))throw new Error('Invalid native actor use registration');
  const instructions=decodeLinInstructions(this.file),index=instructions.findIndex(c=>c.offset===command.offset),source=instructions[index];
  if(!source||source.opcode!==0x702d||source.operands.some((v,i)=>v!==command.operands[i]))throw new Error('Actor use command does not belong to LIN');
  const jump=instructions[index+1];if(jump?.opcode!==0x701b)throw new Error('Actor use requires end-label jump');
  const label=be16(jump.operands),end=instructions.find(c=>c.opcode===0x7018&&be16(c.operands)===label);if(!end||end.offset<=jump.offset)throw new Error('Invalid actor use end label');
  const p=source.operands,binding:ActorUseBinding={eventId:be16(p),group:be16(p,2),id:be16(p,4),entryOffset:jump.nextOffset,nextOffset:end.nextOffset,position};
  const old=this.actorUses.findIndex(x=>x.eventId===binding.eventId&&x.group===binding.group&&x.id===binding.id);if(old>=0)this.actorUses[old]=binding;else this.actorUses.push(binding);return binding;
 }
 /** Native045870→05D530 geometry gate. Confirm-button consumption, camera
  * turning, callback delay, cooldown and borrowed context lifetime remain the
  * owning actor/runtime's responsibility; selecting a candidate causes no
  * inventory/text mutation. Source actor registration order is preserved. */
 pollForUse(position:readonly [number,number,number],heading:number,conditions:TriggerConditions):ActorUseBinding|undefined{
  if(!conditions.allowed||conditions.busy)return undefined;
  return this.actorUses.find(target=>nativeActorUseEligible(position,heading,target.position));
 }
}

/** 1032A0/1032C0/103B80 and 1033A0, including the native's unusual
 * sqrt(4)>=distanceSquared comparison at05D530 (NOT radius2). The angular
 * reject window is the executable's initial globals[-115,+100] degrees. */
export function nativeActorUseEligible(player:readonly [number,number,number],heading:number,target:readonly [number,number,number]):boolean{
 if(![...player,...target,heading].every(Number.isFinite))throw new Error('Nonfinite native use geometry');
 const pi=f32(Math.PI),tau=f32(6.2831855);
 let angle=f32(f32(Math.atan2(f32(player[1]-target[1]),f32(player[0]-target[0])))-f32(heading));
 for(let n=0;n<16&&(angle>pi||angle< -pi);n++)angle=f32(angle>pi?angle-tau:angle+tau);
 const low=f32(f32(-115*tau)/360),high=f32(f32(100*tau)/360);if(angle>=low&&angle<=high)return false;
 const delta=player.map((n,i)=>f32(n-target[i])),squared=f32(f32(f32(delta[1]*delta[1])+f32(delta[0]*delta[0]))+f32(delta[2]*delta[2]));
 return f32(Math.sqrt(4))>=squared;
}
