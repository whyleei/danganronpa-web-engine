/** Source-data/unsupported-boundary audit. Does not simulate game movement. */
import path from 'node:path';
import {parseArgs} from 'node:util';
import assert from 'node:assert/strict';
import {loadConfig,loadIndex,selectAsset,withAsset,atomicJson,sha256} from '../src/dataset.ts';
import {readPlayerMovement,MapCollision,NativeMovementUnsupportedError} from '../src/runtime/player-controller.ts';
const {values}=parseArgs({options:{config:{type:'string',default:'dataset.local.json'},dataset:{type:'string',default:'udg-steam-ko'}}});
const config=await loadConfig(path.resolve(values.config!)),index=await loadIndex(config,values.dataset!);
const asset=selectAsset(index,'data/_dat/character64.bnd');
const bytes=await withAsset(config,index,asset,(archive,entry)=>archive.readMember(entry,{maxBytes:32*1024*1024}));
const characters=[1,2,3].map(id=>({id,movement:readPlayerMovement(bytes,id)}));
assert.throws(()=>new MapCollision([]),NativeMovementUnsupportedError);
const report={
 scope:'Original CHARACTER64 movement fields and rejection of guessed geometry collision. No native controller/world-position/camera parity claim.',
 source:{path:asset.path,assetId:asset.assetId,sha256:sha256(bytes)},characters,
 guard:'NativeMovementUnsupportedError',
 required:['0590C0/0516D0 actor lifecycle','native input state','023D00/063000 linked-actor posthandlers','FB350/F9AF0 collision lifecycle','native camera collision and published globals'],
 supersedes:'player-control-local.json was a retired render-geometry fallback result; do not use it as current native movement evidence'
};
await atomicJson(path.resolve('cache/verification/player-control-native-audit.json'),report);
console.log(JSON.stringify(report,null,2));
