/** Read-only compatibility check. Reports references and framing, not asset payloads. */
import {localCpkReader} from '../local-cpk-reader.ts';
import {atomicJson} from '../../src/dataset.ts';
import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';
import {decodeDialogue} from '../../src/runtime/dialogue-host.ts';
import {NativeSceneTables,NativeEventFile} from '../../src/runtime/scene-data.ts';
import {scriptName} from '../../src/runtime/script-host.ts';

const reader=await localCpkReader();
try{
 const [maps,events,characters,models]=await Promise.all(['maps64','event64','character64','pchr64'].map(n=>reader.bytes('data/_dat/'+n+'.bnd')));
 const record=new NativeSceneTables(maps,events,characters,models).event(64);
 const file=new NativeEventFile(await reader.bytes('data/_evt/'+record.file));
 const scripts=file.mscriptTracks().map(track=>track.map(r=>({chunk:r.chunk,index:r.index,script:r.script,start:r.startFrame,end:r.endFrame,gate:r.gate})));
 const referencedLin=[];
 for(const name of new Set(scripts.flat().map(r=>scriptName(r.script)))){
  const path='data/_scr/ha/'+name,lin=decodeLin(await reader.bytes(path));
  const instructions=decodeLinInstructions(lin);
  const windows=instructions.filter(c=>c.opcode===0x7019).map(c=>({offset:c.offset,mode:c.operands[0]}));
  const lines=instructions.filter(c=>c.opcode===0x7001).map(c=>{
   const index=256*c.operands[0]+c.operands[1],source=lin.texts[index];
   if(typeof source!=='string')return {offset:c.offset,index,compatibility:'missing-text'};
   try{decodeDialogue(source);return {offset:c.offset,index,compatibility:'parsed'};}
   catch{return {offset:c.offset,index,compatibility:'unsupported-control'};}
  });
  referencedLin.push({path,bytecodeOffset:lin.bytecodeOffset,bytecodeEnd:lin.bytecodeEnd,instructions:instructions.length,dialogue:{windows,lines}});
 }
 const result={scope:'Static CPK, EVENT64, EV8 and referenced LIN framing',event:record,chunks:file.chunks,scripts,referencedLin,sources:reader.sources};
 await atomicJson('cache/verification/event64-resource.json',result);
 console.log(JSON.stringify({...result,sources:reader.sources.length},null,2));
}finally{await reader.close();}
