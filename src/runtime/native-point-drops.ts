import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeRandom} from './native-random.ts';
import type {NativeItemTable} from './scene-data.ts';

const rowSize=40,rowCount=8,rows=0x769ec0-0x760750;
const timer=0x76a000-0x760750,interval=timer+4,liveCount=timer+8,limit=timer+9;
type DropLease={actor:NativePoolActor;generation:number};

/** B02B0 uses the same eight slots for borrowed and owned LIN frames.
 * A5DC0 resets their keys and timers in the supplied canonical storage. */
export class NativePointDrops {
 private readonly bytes:DataView;
 private readonly random:NativeRandom;
 private readonly actors:(DropLease|undefined)[]=Array(rowCount);
 constructor(memory:Uint8Array,random:NativeRandom){
  this.bytes=new DataView(memory.buffer,memory.byteOffset,memory.byteLength);
  this.random=random;
 }
 configure(capacity:number,delay:number){
  const v=this.bytes,cap=capacity&255;
  if(v.getUint8(limit)===cap)return;
  v.setUint8(limit,cap);v.setInt32(interval,delay*32,true);v.setInt32(timer,delay*32,true);
 }
 /** A3DB0's tail runs once after the LIN/borrowed callbacks for this sample. */
 advance(delta:number){
  const v=this.bytes,remaining=v.getInt32(timer,true);
  if(v.getInt8(limit)>0&&remaining>0)v.setInt32(timer,Math.max(0,remaining-delta),true);
 }
 offer(group:number,id:number,entries:(write:(index:number,value:number)=>void)=>void,
  delta:number,items:NativeItemTable,stock:(kind:number)=>readonly [number,number],
  spawn:(item:ReturnType<NativeItemTable['recipe']>)=>NativePoolActor|null){
  const v=this.bytes;
  let slot=-1,empty=-1;
  for(let i=0;i<rowCount;i++){
   const at=rows+rowSize*i,key=v.getInt16(at,true);
   if(key===group&&v.getInt16(at+2,true)===id){slot=i;break;}
   if(key<0&&empty<0)empty=i;
  }
  if(slot<0){
   if(empty<0)throw Error('Native B02B0 point drop slot capacity exhausted');
   slot=empty;
   const at=rows+rowSize*slot;
   v.setInt16(at,group,true);v.setInt16(at+2,id,true);
   this.actors[slot]=undefined;
   for(let i=0;i<9;i++)v.setInt16(at+6+2*i,-1,true);
   entries((index,value)=>{
    if(index<8)v.setInt16(at+6+2*index,value,true);
    else if(index===10)v.setInt16(at+22,value,true);
   });
   this.shuffle(at);
  }
  const at=rows+rowSize*slot;
  if(v.getInt32(timer,true)>0)return;
  const lease=this.actors[slot];
  if(lease){
   if(lease.actor.id<=0||lease.generation!==lease.actor.allocationGeneration||lease.actor.serial!==v.getUint16(at+26,true)){
    this.actors[slot]=undefined;
    v.setUint8(liveCount,v.getUint8(liveCount)-1);
    v.setInt32(timer,v.getInt32(interval,true),true);
   }
   return;
  }
  const local=v.getInt16(at+24,true);
  if(local>0){v.setInt16(at+24,Math.max(0,local-delta),true);return;}
  if(v.getInt8(liveCount)>=v.getInt8(limit))return;
  const threshold=v.getInt16(at+22,true);
  let selected=0;
  for(let i=0;i<8;i++){
   if(v.getInt16(at+4,true)>=8)this.shuffle(at);
   const cursor=v.getInt16(at+4,true);
   v.setInt16(at+4,cursor+1,true);
   selected=v.getInt16(at+6+2*cursor,true);
   if(selected<=0)continue;
   const [current,maximum]=stock(items.kind(selected));
   if(maximum<=0)continue;
   if(threshold<0?Math.fround(Math.fround(current)/Math.fround(maximum))<.5:current<=threshold)break;
   selected=0;
  }
  if(selected<=0)return;
  const actor=spawn(items.recipe(selected));
  if(!actor)return;
  this.actors[slot]={actor,generation:actor.allocationGeneration};
  v.setUint16(at+26,actor.serial,true);v.setInt16(at+24,256,true);
  v.setUint8(liveCount,v.getUint8(liveCount)+1);
  v.setInt32(timer,v.getInt32(interval,true),true);
 }
 private shuffle(at:number){
  const v=this.bytes;
  for(let i=0;i<500;i++){
   const a=at+6+this.random.inclusive(0,7)*2,b=at+6+this.random.inclusive(0,7)*2;
   if(a===b)continue;
   const first=v.getInt16(a,true);
   v.setInt16(a,v.getInt16(b,true),true);v.setInt16(b,first,true);
  }
  v.setInt16(at+4,0,true);
 }
}
