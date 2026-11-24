import path from 'node:path';import{writeFile,mkdir}from'node:fs/promises';import{loadConfig,loadIndex,selectAsset,withAsset}from'../../src/dataset.ts';
const c=await loadConfig(path.resolve('dataset.local.json')),i=await loadIndex(c,'udg-steam-ko');await mkdir('cache/model-native',{recursive:true});
for(const name of process.argv.slice(2)){const a=selectAsset(i,name),b=await withAsset(c,i,a,(a,e)=>a.readMember(e,{maxBytes:32*1024*1024}));await writeFile(`cache/model-native/${path.posix.basename(name)}`,b);console.log(name,b.length,b.subarray(0,160).toString('hex'));}
