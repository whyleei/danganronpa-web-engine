import type {NativeEventSample} from './event-timeline.ts';
import type {NativeEventTask} from './native-event-tasks.ts';
import type {SceneAnimationRecord} from './scene-data.ts';

type Point=readonly [number,number,number];
export type EventSoundMix={volume:number;pan:number};
export type EventSoundRequest=EventSoundMix&{id:number;position?:Point};
export type EventSoundHandle={accepted?:boolean;stop():void;pause?(paused:boolean):void};
export type EventSoundBindings={table:NativeEventSoundTable;position:()=>Point;mix:(point:Point)=>EventSoundMix;play:(request:EventSoundRequest)=>EventSoundHandle};
export type NativeVoice={speaker:number;bank:number;line:number};
export const NATIVE_STEAM_VOICE_LANGUAGE='jp';
export const NATIVE_TRANSITION_SOUND=1026; // BD650

/** BDCC0 resolves an actor, one of eight banks, and a line within that bank. */
export function nativeSoundVoiceCue(view:DataView,{speaker,bank,line}:NativeVoice){
 if(!Number.isInteger(bank)||bank<0||bank>=8||!Number.isInteger(line)||line<0)return;
 const base=Number(view.getBigUint64(104,true)),count=view.getUint32(112,true);
 if(count>65535||base+112*count>view.byteLength)throw Error('Native SOUND voice table outside source');
 for(let i=0;i<count;i++){
  const record=base+112*i;
  if(view.getInt32(record,true)!==speaker)continue;
  const rows=Number(view.getBigUint64(record+8+8*bank,true)),lines=view.getUint32(record+72+4*bank,true);
  if(!rows||line>=lines)return;
  if(lines>65535||rows+16*lines>view.byteLength)throw Error('Native SOUND voice bank outside source');
  const entry=rows+16*line,cueId=view.getUint16(entry+2,true);
  if(cueId)return {sheetId:view.getInt16(entry,true),cueId};
  return;
 }
}

function name(bytes:Uint8Array){
 const end=bytes.indexOf(0);
 if(end<0)throw Error('Unterminated EVTSE name');
 // 06DE00 and 108BD0 compare source bytes up to the first NUL.
 return String.fromCharCode(...bytes.subarray(0,end));
}

/** 06DE00/06DE70 scan separate symbol and authored-name columns in SOUND64. */
export class NativeEventSoundTable{
 private names:Map<string,number>[]=[new Map(),new Map()];
 private priorities:Int16Array;
 private effectBase:number;
 private view:DataView;
 constructor(bytes:Uint8Array){
  if(bytes.length<84)throw Error('Truncated SOUND64 SE table');
  const v=this.view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),base=Number(v.getBigUint64(72,true)),count=v.getUint32(80,true);
  if(count>65535||base+24*count>bytes.length)throw Error('SOUND64 SE table outside source');
  this.effectBase=base;
  this.priorities=Int16Array.from({length:count},(_,i)=>v.getInt16(base+24*i+4,true));
  for(let i=0;i<count;i++)for(let j=0;j<2;j++){
   const at=Number(v.getBigUint64(base+24*i+8+8*j,true));
   if(at===0)continue;
   if(at>=bytes.length)throw Error('SOUND64 SE name outside source');
   const key=name(bytes.subarray(at,at+256)),column=this.names[j];
   if(!column.has(key))column.set(key,i);
  }
 }
 priority(id:number){return this.priorities[id];}
 effectSheet(id:number){return Number.isInteger(id)&&id>=0&&id<this.priorities.length?this.view.getInt16(this.effectBase+24*id,true):undefined;}
 voiceSheet(voice:NativeVoice){return nativeSoundVoiceCue(this.view,voice)?.sheetId;}
 /** BB1B0 scans SOUND64's 16-byte ambient marker rows in source order. */
 mapCue(marker:number){
  const v=this.view;
  if(v.byteLength<100)throw Error('Native ambient sound table missing');
  const base=Number(v.getBigUint64(88,true)),count=v.getUint32(96,true);
  if(count>65535||base+16*count>v.byteLength)throw Error('Native ambient sound table outside source');
  for(let i=0;i<count;i++){
   const row=base+16*i;
   if(v.getInt16(row,true)===marker)return v.getInt16(row+2,true);
  }
  return null;
 }
 id(record:Uint8Array){
  if(record.length!==2736)throw Error('Native EVTSE2736 required');
  const symbol=record[2564]!==0,offset=symbol?2564:2692;
  return this.names[Number(symbol)].get(name(record.subarray(offset)))??null;
 }
}

/** BDDF0 measures XY distance and projects onto the listener's right vector. */
export function nativeEventSoundMix(point:Point,listener:Point,forward:Point,radius:number):EventSoundMix{
 if(!Number.isFinite(radius)||radius<=0)throw Error('Native positional SE radius unavailable');
 const f=Math.fround,x=f(point[0]-listener[0]),y=f(point[1]-listener[1]);
 const distance=f(Math.sqrt(f(f(x*x)+f(y*y))));
 const horizontal=f(Math.sqrt(f(f(forward[0]*forward[0])+f(forward[1]*forward[1]))));
 const ratio=f(distance/radius);
 const gain=distance>radius?f(1/f(ratio*ratio)):1;
 const pan=distance&&horizontal?f(f(f(forward[1]/horizontal)*f(x/distance))-f(f(forward[0]/horizontal)*f(y/distance))):0;
 return {volume:Math.trunc(f(100*gain)),pan:Math.trunc(f(100*pan))};
}

/** 074CC0 → 06ED80. Setup and the first clock sample can share a row. */
export function sampleNativeEventSound(task:NativeEventTask,record:SceneAnimationRecord,sample:NativeEventSample,owner:EventSoundBindings){
 const v=new DataView(task.memory.buffer),row=record.data;
 task.current=row;
 v.setUint8(144,0);
 v.setUint32(40,sample.flags,true);
 if(sample.flags&8){if(sample.index<=0)v.setInt32(148,-2,true);return;}
 if(sample.flags&1||sample.frozen)return;
 const previous=v.getInt32(120,true),lastPlayed=v.getInt32(148,true),previousDuration=v.getInt32(124,true);
 const changed=previous!==sample.index||lastPlayed!==sample.index||(!sample.index&&previousDuration>sample.durationTicks);
 v.setUint32(40,(sample.flags&~4)|(changed?4:0),true);
 v.setInt32(120,sample.index,true);
 v.setInt32(124,sample.durationTicks,true);
 v.setInt32(128,sample.elapsedTicks,true);
 if(changed){
  v.setInt32(148,sample.index,true);
  task.eventSound=undefined;
  const id=owner.table.id(row),mode=row[2734];
  if(id!==null&&mode<3){
   const src=new DataView(row.buffer,row.byteOffset,row.length);
   let request:EventSoundRequest;
   if(mode===2){
    const position=[src.getFloat32(80,true),src.getFloat32(84,true),src.getFloat32(88,true)] as const,mix=owner.mix(position);
    request={id,...mix,position:mix.pan!==0?position:undefined};
   }else{
    const volume=mode?src.getInt16(2730,true):100,pan=mode?src.getInt16(2732,true):0;
    request={id,volume,pan,position:pan!==0?owner.position():undefined};
   }
   const handle=owner.play(request);
   if(handle.accepted!==false)task.eventSound=handle;
  }
 }
 v.setInt32(128,Math.min(sample.durationTicks,sample.elapsedTicks+8),true);
}

/** 06F6D0 releases only cues marked for stopping at the record boundary. */
export function endNativeEventSound(task:NativeEventTask){
 if((task.current?.[2724]??0)&1)task.eventSound?.stop();
 task.eventSound=undefined;
 new DataView(task.memory.buffer).setInt32(148,-2,true);
}
