import path from 'node:path';
import {mkdir,writeFile} from 'node:fs/promises';
import{loadConfig,loadIndex,selectAsset,withAsset,sha256}from'../../src/dataset.ts';
const config=await loadConfig(path.resolve('dataset.local.json')),index=await loadIndex(config,'udg-steam-ko');
await mkdir('cache/model-native',{recursive:true});
for(const name of process.argv.slice(2).length?process.argv.slice(2):['en00_helmet','en00','pl00_body','pl00_hair','pl00_ac_face']){
 const asset=selectAsset(index,`data/_chr/${name}.bnc`),b=await withAsset(config,index,asset,(a,e)=>a.readMember(e,{maxBytes:32*1024*1024}));
 await writeFile(`cache/model-native/${name}.bnc`,b);
 const n=b.readUInt32LE(4),aux=b.subarray(n+16);
 console.log(JSON.stringify({name,bytes:b.length,sha256:sha256(b),header:b.subarray(0,32).toString('hex'),psca:b.subarray(16,160).toString('hex'),auxBytes:aux.length,aux:aux.subarray(0,192).toString('hex')}));
}
