import path from 'node:path';
import {loadConfig,loadIndex,getProfile,sourceFile,atomicJson} from '../../src/dataset.ts';
import {CpkArchive} from '../../src/assets/cpk.ts';
import {decodeLin,decodeLinInstructionAt} from '../../src/formats/lin.ts';
const datasetId=process.argv[2]??'udg-steam-ko';
const config=await loadConfig(path.resolve('dataset.local.json')),index=await loadIndex(config,datasetId);
const records=[];
const archives=new Map<string,CpkArchive>();
for(const a of index.archives)archives.set(a.archiveId,await CpkArchive.open(await sourceFile(getProfile(config,index.datasetId),a.path),{stringEncoding:index.archiveEncoding}));
try{
for(const asset of index.assets.filter(a=>a.path.endsWith('.lin'))){
 const archive=archives.get(asset.archiveId)!,entry=archive.entries.find(e=>e.path===asset.path)!;
 if(entry.offset!==asset.offset||entry.storedSize!==asset.storedSize)throw new Error('Stale index');
 const source=await archive.readMember(entry,{maxBytes:8*1024*1024});
 const file=decodeLin(source),commands=[];let pc=file.bytecodeOffset,error='';
 while(pc<file.bytecodeEnd&&commands.length<100000){if(commands.at(-1)?.op==='7025'&&file.bytecodeEnd-pc<=3&&file.data.subarray(pc,file.bytecodeEnd).every(b=>b===0)){pc=file.bytecodeEnd;break;}try{const c=decodeLinInstructionAt(file,pc);commands.push({pc,op:c.opcode.toString(16),hex:Buffer.from(c.operands).toString('hex')});pc=c.nextOffset;}catch(e){error=(e as Error).message;break;}}
 records.push({path:asset.path,size:source.length,commands,stop:pc,error});
}
}finally{await Promise.all([...archives.values()].map(a=>a.close()));}
await atomicJson(path.resolve(`cache/verification/lin-world-corpus${datasetId==='udg-steam-ko'?'':'-'+datasetId}.json`),{datasetId,sourceFingerprint:index.fingerprint,records});
console.log(JSON.stringify(records.filter(r=>r.commands.some(c=>c.op==='7021')).map(r=>({path:r.path,setup:r.commands.filter(c=>['7021','7022','7026','7027','702b','7030'].includes(c.op)).slice(0,18),error:r.error})).slice(0,30),null,2));
