import {NativeEventFile,isNativeAnimationFrameRange,type EventChunk,type EventPointRecord,type MScriptRecord,type Placement,type PreparedEventFile,type SceneAnimationRecord} from './scene-data.ts';
import {decodeRectVolumes,type RectVolume} from './world-interaction.ts';

const MAGIC=0x32564550; // PEV2: POST_ENM command bytes start at 2602.
const LIMIT=128*1024*1024;
type PreparedEvent=PreparedEventFile&{volumes:RectVolume[]};
type NativeRecord=MScriptRecord|SceneAnimationRecord|Placement|RectVolume|EventPointRecord;

export function isPreparedEvent(bytes:Uint8Array){
  return bytes.length>=8&&new DataView(bytes.buffer,bytes.byteOffset,8).getUint32(0,true)===MAGIC;
}

/** Run the existing normalization before storing. The artifact keeps source
 * chunk indices and normalized record bytes, never live EV tasks or pointers. */
export function prepareEventArtifact(source:Uint8Array){
  const file=new NativeEventFile(source),blocks:Uint8Array[]=[];
  let dataBytes=0;
  const pack=({data,...record}:NativeRecord)=>{
    const offset=dataBytes;
    blocks.push(data);dataBytes+=data.length;
    if(dataBytes>LIMIT)throw Error('Prepared EV exceeds byte limit');
    return {...record,offset,length:data.length};
  };
  const header=new TextEncoder().encode(JSON.stringify({
    chunks:file.chunks,
    scripts:file.mscriptTracks().map(track=>track.map(pack)),
    animations:file.animationTracks().map(track=>track.map(pack)),
    placements:file.placements().map(pack),
    volumes:decodeRectVolumes(source,file).map(pack),
    points:file.pointLists().map(pack)
  }));
  if(8+header.length+dataBytes>LIMIT)throw Error('Prepared EV exceeds byte limit');
  const output=new Uint8Array(8+header.length+dataBytes),view=new DataView(output.buffer);
  view.setUint32(0,MAGIC,true);view.setUint32(4,header.length,true);
  output.set(header,8);
  let offset=8+header.length;
  for(const block of blocks){output.set(block,offset);offset+=block.length;}
  return output;
}

export function readPreparedEvent(bytes:Uint8Array):PreparedEvent{
  const invalid=()=>Error('Invalid prepared EV artifact');
  if(!isPreparedEvent(bytes)||bytes.length>LIMIT)throw invalid();
  const base=8+new DataView(bytes.buffer,bytes.byteOffset,8).getUint32(4,true);
  if(base>bytes.length)throw invalid();
  let metadata:unknown;
  try{metadata=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(8,base)));}
  catch{throw invalid();}
  const record=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v);
  const natural=(v:unknown):v is number=>typeof v==='number'&&Number.isSafeInteger(v)&&v>=0;
  const point=(v:unknown)=>Array.isArray(v)&&v.length===3&&v.every(Number.isFinite);
  if(!record(metadata)||!Array.isArray(metadata.chunks)||metadata.chunks.length>256)throw invalid();
  const chunks=metadata.chunks.map((c:unknown):EventChunk=>{
    if(!record(c)||typeof c.name!=='string'||c.name.length>31||!natural(c.offset)||!natural(c.size))throw invalid();
    return {name:c.name,offset:c.offset,size:c.size};
  });
  let consumed=0;
  const unpack=<T extends NativeRecord>(value:unknown,length:number,chunkName:string):T=>{
    if(!record(value)||!natural(value.chunk)||chunks[value.chunk]?.name!==chunkName||!natural(value.index)||
       !natural(value.group)||value.group>65535||!natural(value.id)||value.id>65535||value.offset!==consumed||
       value.length!==length||base+consumed+length>bytes.length)throw invalid();
    const {offset:_,length:__,...fields}=value;
    const data=bytes.slice(base+consumed,base+consumed+length);
    consumed+=length;
    return {...fields,data} as T;
  };
  const list=(v:unknown,maximum:number):unknown[]=>{
    if(!Array.isArray(v)||v.length>maximum)throw invalid();
    return v;
  };
  const window=(v:Record<string,unknown>)=>natural(v.startFrame)&&natural(v.endFrame)&&v.endFrame>=v.startFrame&&v.endFrame<=0x3ffffff;
  let scriptsCount=0,animationCount=0;
  const scripts=list(metadata.scripts,256).map(t=>list(t,160).map(v=>{
    if(!record(v)||!window(v)||typeof v.name!=='string'||typeof v.gate!=='boolean'||
       !Array.isArray(v.script)||v.script.length!==3||!v.script.every(n=>natural(n)&&n<=65535)||++scriptsCount>160)throw invalid();
    return unpack<MScriptRecord>(v,88,'OBJTYP_MSCRIPT');
  }));
  const animationSizes=new Map([['OBJTYP_EVCAMPOS',2564],['OBJTYP_EVCAMTRG',2564],['OBJTYP_DSOCHR',2704],['OBJTYP_DSOMAP',116],['OBJTYP_EVTMDL',2668],['OBJTYP_EVTSE',2736],['OBJTYP_EVTCOLOR',132],['OBJTYP_EVTPTC',2668]]);
  const animations=list(metadata.animations,256).map(t=>list(t,160).map(v=>{
    if(!record(v)||typeof v.startFrame!=='number'||typeof v.endFrame!=='number'||!isNativeAnimationFrameRange(v.startFrame,v.endFrame)||
       typeof v.name!=='string'||typeof v.type!=='string'||++animationCount>4096)throw invalid();
    const length=animationSizes.get(v.type);
    if(!length)throw invalid();
    const animation=unpack<SceneAnimationRecord>(v,length,v.type),data=new DataView(animation.data.buffer,animation.data.byteOffset,length);
    if(data.getInt32(0,true)!==animation.startFrame||data.getInt32(4,true)!==animation.endFrame)throw invalid();
    return animation;
  }));
  const represented=new Set(animations.map(track=>track[0]?.chunk));
  const stale=chunks.find((chunk,i)=>['OBJTYP_EVTSE','OBJTYP_EVTCOLOR','OBJTYP_EVTPTC'].includes(chunk.name)&&!represented.has(i));
  if(stale)throw Error('Prepared EV lacks '+stale.name+' records. Rebuild the EV8 artifact.');
  const placements=list(metadata.placements,256*127).map(v=>{
    if(!record(v)||typeof v.name!=='string'||!point(v.position)||!Number.isFinite(v.rotationDegrees))throw invalid();
    switch(v.type){
      case 'player':return unpack<Placement>(v,2604,'OBJTYP_POST_PLY');
      case 'object':return unpack<Placement>(v,2648,'OBJTYP_POST_OBJ');
      case 'character':return unpack<Placement>(v,3152,'OBJTYP_POST_ENM');
      case 'particle':return unpack<Placement>(v,2600,'OBJTYP_POST_PTC');
      case 'wcm':return unpack<Placement>(v,2636,'OBJTYP_POST_WCM');
      case 'tbx':return unpack<Placement>(v,2632,'OBJTYP_POST_TBX');
      default:throw invalid();
    }
  });
  const placementChunks=new Set(placements.filter(row=>row.type==='tbx').map(row=>row.chunk));
  if(chunks.some((chunk,i)=>chunk.name==='OBJTYP_POST_TBX'&&!placementChunks.has(i)))
    throw Error('Prepared EV lacks POST_TBX records. Rebuild the EV8 artifact.');
  const volumes=list(metadata.volumes,Math.floor(LIMIT/2572)).map(v=>{
    if(!record(v)||!point(v.cornerA)||!point(v.cornerB)||!Number.isInteger(v.action)||!natural(v.flags)||v.flags>0xffffffff)throw invalid();
    return unpack<RectVolume>(v,2572,'OBJTYP_RECT00');
  });
  const points=list(metadata.points??[],Math.floor(LIMIT/2568)).map(v=>unpack<EventPointRecord>(v,2568,'OBJTYP_PLIST'));
  const pointChunks=new Set(points.map(row=>row.chunk));
  if(chunks.some((chunk,i)=>chunk.name==='OBJTYP_PLIST'&&!pointChunks.has(i)))
    throw Error('Prepared EV lacks PLIST records. Rebuild the EV8 artifact.');
  if(base+consumed!==bytes.length)throw invalid();
  return {chunks,scripts,animations,placements,volumes,points};
}
