import type {LinFile} from '../formats/lin.ts';import {nativeScanLin,type NativeLinScanState} from './native-lin-scan.ts';
export type NativeMapRecord={id:number;geometry:string|null;overlay:string|null;group:number;data:Uint8Array};
export function nativeEventMapName(record:Uint8Array){
 const bytes=record.subarray(80,112),end=bytes.indexOf(0);
 if(end<0)throw Error('Native 075240 unterminated EV map name');
 return new TextDecoder('shift_jis',{fatal:true}).decode(bytes.subarray(0,end));
}
/** MAPS64 primary records104; only offsets0/8 are filename pointers. Scalar
 * environment fields are retained as bytes, never interpreted as pointers. */
export class NativeMapTable {
 readonly bytes:Uint8Array;readonly count:number;private view:DataView;private base:number;
 constructor(bytes:Uint8Array){this.bytes=bytes;this.view=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);if(bytes.length<40)throw Error('Truncated MAPS64');const base=this.view.getBigUint64(24,true);this.count=this.view.getUint32(32,true);if(base<40n||base>BigInt(bytes.length)||this.count>32768||Number(base)+104*this.count>bytes.length)throw Error('Invalid MAPS64 primary array');this.base=Number(base);}
 private name(at:number,extension:string){const offset=this.view.getBigUint64(at,true);if(!offset)return null;if(offset>=BigInt(this.bytes.length))throw Error('MAPS64 filename outside source');let end=Number(offset);while(end<this.bytes.length&&this.bytes[end]&&end-Number(offset)<256)end++;if(end===this.bytes.length||end-Number(offset)>=256)throw Error('Unterminated MAPS64 filename');const name=new TextDecoder('shift_jis',{fatal:true}).decode(this.bytes.subarray(Number(offset),end));if(!new RegExp('^[a-z0-9_]+\\.'+extension+'$','i').test(name))throw Error('Unsupported MAPS64 resource filename');return name;}
 record(id:number):NativeMapRecord{if(!Number.isInteger(id)||id<0||id>=this.count)throw Error('Native map ID outside table');const at=this.base+104*id;return {id,geometry:this.name(at,'bnm'),overlay:this.name(at+8,'bnb'),group:this.view.getInt32(at+88,true),data:this.bytes.subarray(at,at+104)};}
 /** 075240 uses the authored MAPS64 name at +96, independent of BNM filenames. */
 eventMapId(name:string){
  const decoder=new TextDecoder('shift_jis',{fatal:true});
  for(let id=1;id<this.count;id++){
   const offset=this.view.getBigUint64(this.base+104*id+96,true);
   if(!offset)continue;
   if(offset>=BigInt(this.bytes.length))throw Error('Native MAPS64 event name outside source');
   const start=Number(offset),end=this.bytes.indexOf(0,start);
   if(end<0||end-start>255)throw Error('Unterminated MAPS64 event name');
   if(decoder.decode(this.bytes.subarray(start,end))===name)return id;
  }
  return null;
 }
}
/** A4300 -> AFB60 scans FRAMED commands from context code start, not current
 * dispatch PC. Conditions/RNG/metadata use shared scan state. Subsequent A5590
 * pre-creates resources and reloads the context; that lifecycle is separate.
 * This lookup leaves the port VM PC untouched, preserving native scan effects. */
export function nativeInitialMapId(file:LinFile,state:NativeLinScanState){const c=nativeScanLin(file,0x7021,file.bytecodeOffset,state);if(!c)throw Error('Native A4300 MTB NOT FOUND');return c.operands[0]*256+c.operands[1];}
export type NativeMapTextureName={sourceSlot:number;key:string;file:string;prefix:number;parameter0:0|undefined;parameter1:0|1;parameter2:0|1};
/** 109A50 copies128 PACKED strings. Empty entries consume their terminator;
 * they do not terminate the whole table. B7010 replaces extension via108EB0,
 * B73C0 selects native texture parameters from prefix/suffix. */
export function nativeMapTextureNames(bytes:Uint8Array):NativeMapTextureName[]{
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);if(bytes.length<136||v.getUint32(0,true)!==0x394d5350)throw Error('Native map texture names require PSM9');const offset=v.getBigUint64(128,true);if(offset===0n)return [];if(offset>=BigInt(bytes.length))throw Error('Native map names outside source');let at=Number(offset);const out:NativeMapTextureName[]=[];
 const decoder=new TextDecoder('shift_jis',{fatal:true});
 for(let sourceSlot=0;sourceSlot<128;sourceSlot++){
  const begin=at;
  while(at<bytes.length&&bytes[at]&&at-begin<256)at++;
  if(at===bytes.length||at-begin>=256)throw Error('Truncated native map texture name');
  const raw=decoder.decode(bytes.subarray(begin,at++));
  if(!raw)continue;
  const prefix=bytes[begin],name=raw.slice(1);
  if(!/^[a-z0-9_]+(?:\.[a-z0-9_]+)*\.?$/i.test(name))throw Error('Unsupported native map texture filename');
  const dot=name.lastIndexOf('.'),stem=dot<0?name:name.slice(0,dot);
  const suffix=stem.slice(-2),both=['_uv','_vu','_UV','_VU'].includes(stem.slice(-3));
  const file=(dot<0?name:name.slice(0,dot+1))+'btx';
  out.push({sourceSlot,key:raw[0]+file,file,prefix,parameter0:prefix===80?0:undefined,
   parameter1:suffix==='_u'||suffix==='_U'||both?1:0,parameter2:suffix==='_v'||suffix==='_V'||both?1:0});
 }
 return out;
}
