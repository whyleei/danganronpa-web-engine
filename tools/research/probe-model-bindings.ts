import path from 'node:path';import{writeFile,mkdir}from'node:fs/promises';
import{loadConfig,loadIndex,selectAsset,withAsset}from'../../src/dataset.ts';import{decodeBtxToPng}from'../../src/formats/btx.ts';
const c=await loadConfig(path.resolve('dataset.local.json')),i=await loadIndex(c,'udg-steam-ko');await mkdir('cache/model-native',{recursive:true});
for(const name of ['pchr64','resource64','character64','enemy64']){const b=await withAsset(c,i,selectAsset(i,`data/_dat/${name}.bnd`),(a,e)=>a.readMember(e,{maxBytes:16*1024*1024}));await writeFile(`cache/model-native/${name}.bnd`,b);const at=b.indexOf('en00');console.log(name,b.length,'en00',at,b.subarray(Math.max(0,at-32),at+150).toString('hex'));}
const b=await withAsset(c,i,selectAsset(i,'data/_tex_pc/en00_body.btx'),(a,e)=>a.readMember(e,{maxBytes:16*1024*1024}));await writeFile('cache/model-native/en00_body.png',decodeBtxToPng(b));
