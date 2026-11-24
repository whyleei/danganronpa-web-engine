import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import {loadConfig,getProfile,sourceFile,atomicJson,sha256} from '../../src/dataset.ts';
import {CpkArchive} from '../../src/assets/cpk.ts';
import {NativeEventFile} from '../../src/runtime/scene-data.ts';
const config=await loadConfig(path.resolve('dataset.local.json')),profile=getProfile(config,'udg-steam-ko');
const inventory:{path:string;archive:string;sha256:string;chunks:{type:string;count:number;stride:number}[]}[]=[],totals:Record<string,number>={};
await mkdir('cache/native-scene',{recursive:true});
for(const name of profile.archives){const archive=await CpkArchive.open(await sourceFile(profile,name),{stringEncoding:profile.archiveEncoding});try{
 for(const entry of archive.entries.filter(e=>e.path.toLowerCase().endsWith('.ev8'))){const bytes=await archive.readMember(entry,{maxBytes:32*1024*1024}),ev=new NativeEventFile(bytes),view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength),chunks=ev.chunks.map(c=>({type:c.name,count:view.getUint32(c.offset+4,true),stride:view.getUint32(c.offset,true)}));
  for(const c of chunks)totals[c.type]=(totals[c.type]??0)+c.count;
  if(chunks.some(c=>!c.type.startsWith('OBJTYP_POST')&&!['OBJTYP_MSCRIPT','OBJTYP_RECT00'].includes(c.type))){inventory.push({path:entry.path,archive:name,sha256:sha256(bytes),chunks});if(inventory.length<=12)await writeFile(path.join('cache/native-scene',path.basename(entry.path)),bytes);}
 }
}finally{await archive.close();}}
await atomicJson(path.resolve('cache/verification/event-animation-inventory.json'),{totals,files:inventory});console.log(JSON.stringify({totals,files:inventory.slice(0,20),fileCount:inventory.length},null,2));
