import assert from 'node:assert/strict';
import path from 'node:path';
import { loadConfig, loadIndex, selectAsset, withAsset, atomicJson, sha256 } from '../src/dataset.ts';
import { decodeLin } from '../src/formats/lin.ts';
import { CameraSetupScene } from '../src/runtime/camera-scene.ts';
const config=await loadConfig(path.resolve('dataset.local.json')), index=await loadIndex(config,'udg-steam-ko');
const asset=selectAsset(index,'data/_scr/ha/e00_000_200.lin'), bytes=await withAsset(config,index,asset,(ar,en)=>ar.readMember(en,{maxBytes:65536}));
const records=[];
for(const selected of [0,1]){
 const scene=new CameraSetupScene(decodeLin(bytes)), texts:number[]=[];
 for(let i=0;i<2000&&scene.phase!=='complete';i++){
  scene.update(32);assert.notEqual(scene.phase,'blocked',`${scene.vm.pc}: ${scene.error}`);
  if(scene.phase==='text'){texts.push(scene.textIndex);const pc=scene.vm.pc;scene.update(32);assert.equal(scene.vm.pc,pc);scene.confirm();}
  else if(scene.phase==='choice'){assert.equal(scene.options.length,2);scene.selected=selected;scene.confirm();}
 }
 assert.equal(scene.phase,'complete');assert.deepEqual(texts,[0,1,4,5]);assert.equal(scene.mode,selected?'auto':'manual');
 records.push({selected,mode:scene.mode,textIndices:texts,pc:scene.vm.pc,phase:scene.phase});
}
await atomicJson(path.resolve('cache/verification/camera-scene-local.json'),{sourceSha256:sha256(bytes),assetId:asset.assetId,records,nativeObserved:true,fullGame:false});
console.log(JSON.stringify(records));
