import test from 'node:test';import assert from 'node:assert/strict';
import {NativeMapCollision,type NativeFloorSample} from '../../src/runtime/native-map-collision.ts';
import {collisionFixture,square} from '../fixtures/native-collision.ts';
const sample=():NativeFloorSample=>({height:17,polygon:42,part:1,slope:7,mask:9,surface:10,count:11});
test('native floor query uses ordered source faces, caller height, masks and inclusive boundaries',()=>{
 const map=new NativeMapCollision(collisionFixture([{...square(3),mask:4,surface:8},square(1)]),1000),q=sample();
 map.sampleFloor(0,0,4,0,false,q);assert.equal(q.height,3);assert.equal(q.polygon,0);assert.equal(q.surface,8);assert.equal(q.count,1);
 map.sampleFloor(5,5,2,0,false,q);assert.equal(q.height,3);assert.equal(q.count,2); // second lower face ends search, first publication stays
 map.sampleFloor(5,5,4,4,false,q);assert.equal(q.height,1);assert.equal(q.polygon,1);assert.equal(q.mask,0);
 const reordered=new NativeMapCollision(collisionFixture([square(1),square(3)]),1000);reordered.sampleFloor(5,5,4,0,false,q);assert.equal(q.height,1);
});
test('native floor retains scratch outside grid, truncates cells toward zero, and clears no-grid masks',()=>{
 const map=new NativeMapCollision(collisionFixture([square(2,-1,-1,10,10)]),1000),q=sample();map.sampleFloor(-.5,-.5,4,0,false,q);assert.equal(q.height,2);
 map.sampleFloor(-21,0,4,0,false,q);assert.equal(q.height,1000);assert.equal(q.polygon,-1);assert.equal(q.part,0);assert.equal(q.mask,0);assert.equal(q.count,1);
 const noGrid=new NativeMapCollision(collisionFixture([square(0)],[],false),1000);q.mask=7;q.surface=8;noGrid.sampleFloor(1,1,0,0,false,q);assert.equal(q.mask,0);assert.equal(q.surface,0);assert.equal(q.count,1);
});
test('native quads use two source planes, and flagged vertices recompute heights',()=>{
 const face={points:[[0,0,0],[10,0,0],[10,10,10],[0,10,0]] as const},map=new NativeMapCollision(collisionFixture([face]),1000),q=sample();
 map.sampleFloor(2,8,20,0,false,q);assert.equal(q.height,2);assert.equal(q.part,0);map.sampleFloor(8,2,20,0,false,q);assert.equal(q.height,2);assert.equal(q.part,1);
 const dynamic=new NativeMapCollision(collisionFixture([{...square(0),vertexFlag:1}]),1000);assert.ok(dynamic.faces[0].flags&0x10000);for(let i=0;i<4;i++)dynamic.vertices[i]=[...dynamic.vertices[i].slice(0,2),2] as [number,number,number];
 dynamic.sampleFloor(5,5,4,0,false,q);assert.equal(q.height,2);
});
test('native reversed faces reset publication, with winding and byte counter preserved',()=>{
 const ceiling={points:[...square(2).points].reverse(),flags:0x500},map=new NativeMapCollision(collisionFixture([square(3),ceiling,square(0)]),1000),q=sample();
 map.sampleFloor(5,5,1,0,false,q);assert.equal(q.height,0);assert.equal(q.polygon,2);assert.equal(q.count,3);
 map.sampleFloor(5,5,1,0,true,q);assert.equal(q.height,3);assert.equal(q.count,2);
 const many=new NativeMapCollision(collisionFixture(Array.from({length:256},()=>square(3))),1000);many.sampleFloor(5,5,1,0,false,q);assert.equal(q.count,0);assert.equal(q.height,3);
});
test('native collision rejects truncated vertices, dangling list references and missing terminators',()=>{
 const bytes=collisionFixture([square(0)]);assert.throws(()=>new NativeMapCollision(bytes.subarray(0,100),1000),/outside source/);
 const view=new DataView(bytes.buffer),gp=Number(view.getBigUint64(48,true));view.setInt16(gp+22,2,true);assert.throws(()=>new NativeMapCollision(bytes,1000),/polygon missing/);
 view.setInt16(gp+22,0,true);view.setInt16(gp+24,0,true);assert.throws(()=>new NativeMapCollision(bytes,1000),/unterminated/);
});
test('dynamic groups use original object ranges, explicit owner bounds and type4 exclusion',()=>{
 const original=collisionFixture([{...square(2),surface:6,mask:8}],[]),obj=original.length,groups=obj+52,bytes=new Uint8Array(groups+20);bytes.set(original);const v=new DataView(bytes.buffer),fp=Number(v.getBigUint64(24,true));
 v.setBigUint64(8,BigInt(obj),true);v.setInt16(obj,1,true);v.setInt16(obj+8,0,true);v.setInt16(obj+10,1,true);v.setBigUint64(56,BigInt(groups),true);v.setInt16(groups,1,true);v.setInt16(groups+4,0,true);v.setInt16(fp+4+36,0,true);v.setUint8(fp+4+39,1);
 const map=new NativeMapCollision(bytes,1000),q=sample();assert.equal(map.groups[0].state128,3);assert.deepEqual(map.groups[0].bounds,[0,0,0,0]);map.sampleFloor(5,5,4,0,false,q);assert.equal(q.height,1000);
 map.groups[0].bounds=[0,10,0,10];map.sampleFloor(5,5,4,0,false,q);assert.equal(q.height,2);assert.equal(q.polygon,0);assert.equal(q.surface,6);map.groups[0].type=4;map.sampleFloor(5,5,4,0,false,q);assert.equal(q.height,1000);
});
