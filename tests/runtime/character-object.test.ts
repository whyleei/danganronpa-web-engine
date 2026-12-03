import test from'node:test';import assert from'node:assert/strict';import{CharacterObject}from'../../src/runtime/character-object.ts';import{World3D}from'../../src/runtime/world3d.ts';import{identityMatrix}from'../../src/runtime/model-transform.ts';import type{Renderer3D}from'../../src/runtime/renderer3d.ts';import type{decodeNativeBnc}from'../../src/runtime/bnc-model.ts';
test('character attachment follows the parent bone and cascades GPU owner destruction',()=>{
 let next=0;const freed:number[]=[];const renderer={upload:()=>++next,release:(id:number)=>freed.push(id)}as unknown as Renderer3D;
 const world=new World3D(renderer),matrix=identityMatrix();matrix[12]=3;
 const model:ReturnType<typeof decodeNativeBnc>={name:'fixture',nodeCount:1,bindPose:[matrix],pose:'frame-zero',primitives:[{positions:new Float32Array(9),normals:new Float32Array(9),uvs:new Float32Array(6),colors:new Float32Array(12),indices:new Uint16Array([0,1,2]),textureSlot:0,uvGroup:0,materialFlags:0,flags:0,palette:[0],skin:{positions:new Float32Array(9),boneIndices:new Float32Array(12),weights:new Float32Array(12),offsets:new Float32Array(48)}}]};
 const parent=new CharacterObject(world,model,0,new Map([[0,1]])),child=new CharacterObject(world,model,10,new Map([[0,1]]));child.attachTo(parent,0);assert.equal(child.instances[0].skin!.matrices[12],6);
 parent.poseMatrices[0][12]=5;child.update(0);assert.equal(child.instances[0].skin!.matrices[12],10);assert.throws(()=>parent.attachTo(child,0),/cycle/);
 parent.destroy();assert.equal(child.instances.length,0);assert.equal(parent.instances.length,0);assert.deepEqual(freed,[2,1]);parent.destroy();assert.equal(freed.length,2);assert.throws(()=>child.attachTo(parent,0));
});
test('unchanged attachment updates skip palette writes and detect direct parent bone changes',()=>{
 let next=0;const world=new World3D({upload:()=>++next,release:()=>{}} as unknown as Renderer3D),matrix=identityMatrix();matrix[12]=3;
 const model:ReturnType<typeof decodeNativeBnc>={name:'attachment-cache',nodeCount:1,bindPose:[matrix],pose:'frame-zero',primitives:[{positions:new Float32Array(9),normals:new Float32Array(9),uvs:new Float32Array(6),colors:new Float32Array(12),indices:new Uint16Array([0,1,2]),textureSlot:0,uvGroup:0,materialFlags:0,flags:0,palette:[0],skin:{positions:new Float32Array(9),boneIndices:new Float32Array(12),weights:new Float32Array(12),offsets:new Float32Array(48)}}]};
 const parent=new CharacterObject(world,model,0,new Map([[0,1]])),child=new CharacterObject(world,model,10,new Map([[0,1]]));child.attachTo(parent,0);let writes=0;const skin=child.instances[0].skin!.matrices,set=skin.set.bind(skin);Object.defineProperty(skin,'set',{value:(source:ArrayLike<number>,offset?:number)=>{writes++;return set(source,offset);}});
 for(let i=0;i<100;i++)child.update(0);assert.equal(writes,0);parent.poseMatrices[0][12]=5;child.update(0);assert.equal(writes,1);assert.equal(skin[12],10);child.update(32);assert.equal(writes,1);child.transform[12]=7;child.update(0);assert.equal(child.instances[0].local[12],7);assert.equal(writes,1);parent.destroy();
});
test('World3D submits depth-tested additive models after opaque geometry with their own UV offset',()=>{
 let next=0;
 const calls:unknown[][]=[];
 const renderer={upload:()=>++next,begin:()=>{},draw:(...args:unknown[])=>calls.push(args)} as unknown as Renderer3D;
 const world=new World3D(renderer),matrix=identityMatrix();
 const geometry=world.upload({positions:new Float32Array(9),indices:Uint16Array.of(0,1,2)});
 const beam=world.add(0,geometry,matrix);
 beam.style={uvOffset:[.25,0],blend:'one-one'};beam.texture=5;
 const wall=world.add(1,geometry,matrix);wall.texture=6;
 world.prepare();world.render(matrix);
 assert.deepEqual(calls.map(a=>[a[3],a[5]]),[[6,undefined],[5,beam.style]]);
 calls.length=0;beam.flags=2;
 world.prepare();world.render(matrix);
 assert.deepEqual(calls.map(a=>a[3]),[6]);
});
