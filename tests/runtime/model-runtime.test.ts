import test from 'node:test';
import assert from 'node:assert/strict';
import { identityMatrix, multiplyAffine, nativeModelMatrix, selectPoseRecords } from '../../src/runtime/model-transform.ts';
import { ModelPipeline } from '../../src/runtime/model-pipeline.ts';
import { World3D } from '../../src/runtime/world3d.ts';
import type { Renderer3D } from '../../src/runtime/renderer3d.ts';
const point=(p:number[],m:Float32Array)=>[0,1,2].map(c=>p[0]*m[c]+p[1]*m[4+c]+p[2]*m[8+c]+m[12+c]);
const close=(a:number[],b:number[])=>a.forEach((n,i)=>assert.ok(Math.abs(n-b[i])<1e-5,`${a} != ${b}`));
test('native affine product composes local then parent, including alias and translation',()=>{
 const local=identityMatrix();local[12]=2;
 const parent=nativeModelMatrix(2,3,0,0,Math.PI/2,10,20,30);
 const p=[1,2,3];close(point(p,multiplyAffine(local,parent)),point(point(p,local),parent));
 const expected=multiplyAffine(local,parent);multiplyAffine(local,parent,local);assert.deepEqual(local,expected);
 assert.throws(()=>multiplyAffine(new Float32Array(16),parent));
});
test('native transform applies XY/Z scale, negative Euler order and final translation',()=>{
 close(point([1,2,3],nativeModelMatrix(2,3,0,0,0,10,20,30)),[12,24,39]);
 close(point([1,0,0],nativeModelMatrix(1,1,0,Math.PI/2,0,0,0,0)),[0,0,-1]);
 assert.notDeepEqual(nativeModelMatrix(1,1,.3,.5,.8,0,0,0,true),nativeModelMatrix(1,1,.3,.5,.8,0,0,0,false));
 assert.throws(()=>nativeModelMatrix(NaN,1,0,0,0,0,0,0));
});
test('native pose selection follows signed links and fills the reserved last record',()=>{
 const pool=new Float32Array(4*52),next=new Int16Array([2,-1,0x7fff,-1]);
 assert.deepEqual([...selectPoseRecords(0,4,next,pool)],[0,2,3,3]);
 assert.deepEqual([...selectPoseRecords(-1,2,next,pool)],[3,3]);
 next[0]=9;assert.throws(()=>selectPoseRecords(0,2,next,pool));
});
test('model preparation preserves list order, parent dependencies and pause flags',()=>{
 const p=new ModelPipeline(),calls:number[]=[];
 for(const [id,parent,flags] of [[3,2,0],[2,1,0],[1,undefined,0],[4,undefined,2],[5,undefined,0x8000]] as const)p.add({id,parent,flags,prepare:()=>{calls.push(id);}});
 assert.deepEqual(p.prepare(0),{prepared:[1,5,2,3],unresolved:[]});
 calls.length=0;assert.deepEqual(p.prepare(1),{prepared:[5],unresolved:[]});assert.deepEqual(calls,[5]);
 assert.deepEqual(p.prepare(0x10000),{prepared:[],unresolved:[]});
});
test('model preparation reports dependency cycles without running their pose callbacks',()=>{
 const p=new ModelPipeline();for(const [id,parent] of [[1,2],[2,1]])p.add({id,parent,flags:0,prepare:()=>assert.fail('cycle executed')});
 assert.deepEqual(p.prepare(0),{prepared:[],unresolved:[1,2]});
});
test('reusable preparation keeps native ordering and pass snapshots across structural changes',()=>{
 const p=new ModelPipeline(),calls:number[]=[],result={prepared:[] as number[],unresolved:[] as number[]};let mutated=false;
 p.add({id:1,flags:0,prepare:()=>{calls.push(1);if(!mutated){mutated=true;p.remove(2);p.add({id:3,flags:0,prepare:()=>{calls.push(3);}});}}});p.add({id:2,flags:0,parent:1,prepare:()=>{calls.push(2);}});
 const first=p.prepare(0);assert.deepEqual(first.prepared,[1,2]);assert.equal(p.prepareInto(0,result),result);assert.deepEqual(result.prepared,[1,3]);assert.deepEqual(first.prepared,[1,2]);const prepared=result.prepared,unresolved=result.unresolved;
 p.prepareInto(0x10000,result);assert.equal(result.prepared,prepared);assert.equal(result.unresolved,unresolved);assert.deepEqual(result,{prepared:[],unresolved:[]});p.prepareInto(0,result);assert.deepEqual(result.prepared,[1,3]);
});
test('world prepares attached transforms and retains shared geometry until all owners release it',()=>{
 const draws:number[]=[],releases:number[]=[];
 const backend={upload:()=>7,begin:()=>{},draw:(id:number)=>draws.push(id),release:(id:number)=>releases.push(id)} as unknown as Renderer3D;
 const world=new World3D(backend),geometry=world.upload({positions:new Float32Array(9),indices:new Uint16Array([0,1,2])});
 const child=world.add(2,geometry,nativeModelMatrix(1,1,0,0,0,2,0,0),{parent:1});
 world.add(1,geometry,nativeModelMatrix(2,2,0,0,0,10,0,0));
 assert.deepEqual(world.prepare(),{prepared:[1,2],unresolved:[]});close(point([0,0,0],child.world),[14,0,0]);
 const reusable=world.prepareReusable(),prepared=reusable.prepared;assert.deepEqual(reusable,{prepared:[1,2],unresolved:[]});assert.equal(world.prepareReusable(),reusable);assert.equal(reusable.prepared,prepared);close(point([0,0,0],child.world),[14,0,0]);
 world.render(identityMatrix());assert.deepEqual(draws,[7,7]);
 assert.throws(()=>world.releaseGeometry(geometry));assert.throws(()=>world.remove(1));
 world.remove(2);world.remove(1);world.releaseGeometry(geometry);assert.deepEqual(releases,[7]);
 world.dispose();assert.deepEqual(releases,[7]);
});
