/** 102090: PSM9 and PSCa share a clock and a pair of offsets per track. */
export function decodeNativeUvAnimation(source:Uint8Array,offset:number){
 const view=new DataView(source.buffer,source.byteOffset,source.byteLength);
 const need=(at:number,bytes:number)=>{if(at<0||at+bytes>source.length)throw Error('Native UV animation outside source');};
 need(offset,2);
 const count=view.getInt16(offset,true);
 if(count<0||count>15)throw Error('Native UV track count unavailable');
 const tracks:Int16Array[]=[];
 let at=offset+2;
 for(let id=0;id<count;id++){
  need(at,2);
  const length=view.getInt16(at,true);at+=2;
  // 101F60 indexes key triples with a signed byte.
  if(length<0||length>43)throw Error('Native 101E70 UV key count unavailable');
  const words=length*3;
  need(at,2*words);
  const track=Int16Array.from({length:words},(_,i)=>view.getInt16(at+2*i,true));
  at+=2*words;tracks.push(track);
 }
 return count?new NativeUvAnimation(tracks):undefined;
}

/** 101E70 advances once per 802C90 sample, with 32-unit dwell counters. */
class NativeUvAnimation {
 readonly offsets:Float32Array;
 private readonly tracks:Int16Array[];
 private readonly keys:Int8Array;
 private readonly timers:Int16Array;
 private readonly held:Uint8Array;
 private frame=-1;
 constructor(tracks:Int16Array[]){
  this.tracks=tracks;
  this.keys=new Int8Array(tracks.length).fill(-1);
  this.timers=new Int16Array(tracks.length);
  this.held=new Uint8Array(tracks.length);
  this.offsets=new Float32Array(2*(tracks.length+1));
 }
 /** 1020D0 writes signed 14-bit-fraction offsets and stops this track's keys. */
 setTrackOffset(id:number,u:number,v:number){
  if(!Number.isInteger(id)||id<=0||id>this.tracks.length)return false;
  this.held[id-1]=1;
  this.offsets[2*id]=(u<<16>>16)/16384;
  this.offsets[2*id+1]=(v<<16>>16)/16384;
  return true;
 }
 advance(frame:number,integerDelta:number){
  if(this.frame===frame)return;
  this.frame=frame;
  for(const [i,track] of this.tracks.entries()){
   if(!track.length||this.held[i])continue;
   if(this.timers[i]>0){this.timers[i]-=integerDelta;continue;}
   const key=this.keys[i]+1;
   this.keys[i]=key*3<track.length?key:0;
   const at=3*this.keys[i],mode=track[at],output=2*(i+1);
   if(mode>=0){
    this.offsets[output]=(track[at+1]<<22>>16)/16384;
    this.offsets[output+1]=(track[at+2]<<22>>16)/16384;
   }else{
    const extent=mode>=-5?16384>>(-mode-1):16384;
    for(let axis=0;axis<2;axis++){
     const value=this.offsets[output+axis]*16384+track[at+1+axis];
     const wrapped=value>extent?value-extent:value<0?value+extent:value;
     this.offsets[output+axis]=(wrapped<<16>>16)/16384;
    }
   }
   const timer=this.timers[i]+32*(mode<0?1:mode);
   this.timers[i]=Math.max(0,timer<<16>>16);
  }
 }
}
