/** Installed PSM9 collision audit. This is not a running player/world boot. */
import assert from 'node:assert/strict';import path from 'node:path';
import {loadConfig,loadIndex,selectAsset,withAsset,atomicJson,sha256} from '../src/dataset.ts';
import {NativeMapCollision,type NativeFloorSample} from '../src/runtime/native-map-collision.ts';
const config=await loadConfig(path.resolve('dataset.local.json')),index=await loadIndex(config,'udg-steam-ko'),name='data/_map/mp00_fr00_00.bnm';
const bytes=await withAsset(config,index,selectAsset(index,name),(a,e)=>a.readMember(e,{maxBytes:32*1024*1024}));
// 104C00 ->802B50 writes1148846080 =1000, copied by105480 to world+288.
const world=new NativeMapCollision(bytes,1000),samples=[];
for(const [x,y] of [[-12.37476921081543,-7.178762435913086],[-10,-5],[-5,-5],[0,0],[5,5]]){
 const out:NativeFloorSample={height:0,polygon:-1,part:0,slope:90,mask:0,surface:0,count:0};world.sampleFloor(x,y,0,0,false,out);samples.push({x,y,...out});
}
assert.ok(world.grid);assert.ok(world.faces.some(f=>f.flags&0x400));assert.ok(samples.some(s=>s.height!==world.noFloor));
const report={scope:'Original PSM9 collision grid/face query at the native loader state. Not F9AF0 body movement, post-update group state or gameplay.',path:name,sha256:sha256(bytes),vertices:world.vertices.length,faces:world.faces.length,floorFaces:world.faces.filter(f=>f.flags&0x400).length,grid:{...world.grid,cells:world.grid.cells.length,lists:world.grid.lists.length},groups:world.groups,samples};
await atomicJson(path.resolve('cache/verification/native-collision-local.json'),report);console.log(JSON.stringify(report,null,2));
