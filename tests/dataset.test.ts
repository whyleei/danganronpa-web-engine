import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, symlink, rm } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { loadConfig, safeRelative, selectAsset, resolveDuplicates, sourceFile, sha256, validateIndexShape } from '../src/dataset.ts';
import type { DatasetIndex, IndexedAsset, Profile } from '../src/dataset.ts';

test('relative paths reject traversal, absolute, drive, NUL and empty components',()=>{
  for (const value of ['../x','a/../x','a/./x','a//x','/x','C:\\x','\\\\server\\x','x\0y']) assert.throws(()=>safeRelative(value));
  assert.equal(safeRelative('data\\_scr\\ha\\a.lin'),'data/_scr/ha/a.lin');
});
test('duplicate policy is explicit and asset IDs disambiguate',()=>{
  const assets=[{assetId:'one',path:'data/file'},{assetId:'two',path:'data/file'}] as IndexedAsset[];
  const index={assets,duplicates:resolveDuplicates(assets,'error')} as DatasetIndex;
  assert.throws(()=>selectAsset(index,'data/file'),/Ambiguous/);
  assert.equal(selectAsset(index,'one').assetId,'one');
  index.duplicates=resolveDuplicates(assets,'last');
  assert.equal(selectAsset(index,'data/file').assetId,'two');
});
test('Steam CPK path fallback uses the unique ASCII spelling and keeps case collisions explicit',()=>{
  const assets=[{assetId:'one',path:'data/Mixed.btx'},{assetId:'two',path:'data/Mixed.btx'}] as IndexedAsset[];
  const index={platform:'steam',assets,duplicates:resolveDuplicates(assets,'last')} as DatasetIndex;
  assert.equal(selectAsset(index,'data/mixed.btx').assetId,'two');
  assets.push({assetId:'three',path:'data/MIXED.btx'} as IndexedAsset);
  assert.equal(selectAsset(index,'data/MIXED.btx').assetId,'three');
  assert.throws(()=>selectAsset(index,'data/mixed.btx'),/Ambiguous/);
  assert.throws(()=>selectAsset({...index,platform:'vita'},'data/mixed.btx'),/Asset not found/);
});
test('index validation rejects path injection, corrupt ranges, duplicate IDs and broken archive references',()=>{
  const profile:Profile={id:'test',game:'udg',platform:'steam',textLocale:'ko-KR',voiceLocale:'und',archiveEncoding:'shift_jis',sourceRoot:'unused',archives:['a.cpk'],duplicatePolicy:'error'};
  const digest='a'.repeat(64),archiveId=`a0-${digest.slice(0,16)}`;
  const asset={assetId:sha256(`steam\0a.cpk\0${digest}\0data/a.lin`).slice(0,32),archiveId,path:'data/a.lin',offset:32,storedSize:16,extractedSize:16,compression:'none'};
  const fingerprint=sha256(JSON.stringify({game:profile.game,platform:profile.platform,textLocale:profile.textLocale,voiceLocale:profile.voiceLocale,archiveEncoding:profile.archiveEncoding,duplicatePolicy:profile.duplicatePolicy,archives:[{path:'a.cpk',sha256:digest}]}));
  const good={schemaVersion:1,game:'udg',datasetId:'test',platform:'steam',textLocale:'ko-KR',voiceLocale:'und',archiveEncoding:'shift_jis',duplicatePolicy:'error',fingerprint,archives:[{archiveId,path:'a.cpk',size:64,mtimeMs:1,sha256:digest}],assets:[asset],duplicates:[]};
  assert.doesNotThrow(()=>validateIndexShape(good,profile));
  for(const change of [(i:any)=>i.assets[0].assetId='../escape',(i:any)=>i.assets[0].path='../escape',(i:any)=>i.assets[0].offset=63,(i:any)=>i.assets[0].offset=-1,(i:any)=>i.assets[0].archiveId='missing',(i:any)=>i.assets.push({...i.assets[0]}),(i:any)=>i.fingerprint='b'.repeat(64)]) {
    const bad=structuredClone(good);change(bad);assert.throws(()=>validateIndexShape(bad,profile));
  }
});
test('configuration resolves relative paths from the config location and rejects invalid profiles',async()=>{
  const temp=await mkdtemp(path.join(os.tmpdir(),'udg-config-'));
  try {
    const filename=path.join(temp,'config.json');
    const valid={schemaVersion:1,cacheRoot:'cache',datasets:[{id:'test',game:'udg',platform:'steam',textLocale:'ko-KR',voiceLocale:'und',archiveEncoding:'shift_jis',sourceRoot:'sources',archives:['a.cpk'],duplicatePolicy:'error'}]};
    await writeFile(filename,JSON.stringify(valid));
    const config=await loadConfig(filename);
    assert.equal(config.cacheRoot,path.join(temp,'cache'));
    assert.equal(config.datasets[0].sourceRoot,path.join(temp,'sources'));
    valid.datasets[0].archives=['../a.cpk'];
    await writeFile(filename,JSON.stringify(valid));
    await assert.rejects(loadConfig(filename),/Unsafe/);
  } finally {await rm(temp,{recursive:true,force:true});}
});
test('source containment rejects a symlink/junction escaping sourceRoot',async()=>{
  const temp=await mkdtemp(path.join(os.tmpdir(),'udg-containment-'));
  try {
    const root=path.join(temp,'source'),outside=path.join(temp,'outside');
    await mkdir(root);await mkdir(outside);await writeFile(path.join(outside,'a.cpk'),'synthetic');
    await symlink(outside,path.join(root,'link'),process.platform==='win32'?'junction':'dir');
    await assert.rejects(sourceFile({sourceRoot:root} as Profile,'link/a.cpk'),/escaped/);
  } finally {await rm(temp,{recursive:true,force:true});}
});
