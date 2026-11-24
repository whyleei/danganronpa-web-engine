import test from 'node:test';
import assert from 'node:assert/strict';
import { CameraSetupScene, dialogueRuns } from '../../src/runtime/camera-scene.ts';
import { decodeLin } from '../../src/formats/lin.ts';
import { syntheticLin, command as op } from '../fixtures/lin.ts';
test('camera dialogue waits for its separate advance opcode and returns without falling through',()=>{
 const scene=new CameraSetupScene(decodeLin(syntheticLin([...op(0x7001,0,0),...op(0x700c),...op(0x7011),...op(0x7001,0,1)],['<CLT 06>안내<CLT>','wrong'])));
 scene.update();assert.equal(scene.text,'<CLT 06>안내<CLT>');assert.equal(scene.phase,'running');
 scene.update();assert.equal(scene.phase,'text');const pc=scene.vm.pc;for(let i=0;i<10;i++)scene.update();assert.equal(scene.vm.pc,pc);
 scene.confirm();scene.update();assert.equal(scene.phase,'complete');scene.update();assert.equal(scene.textIndex,0);
});
test('camera renderer preserves color runs and refuses unknown controls',()=>{
 assert.deepEqual(dialogueRuns('<CLT 03>선택<CLT><CLT 06> 안내<CLT>'),[{text:'선택',color:'yellow'},{text:' 안내',color:'blue'}]);
 assert.throws(()=>dialogueRuns('<CLT 99>oops'));assert.throws(()=>dialogueRuns('<UNKNOWN>oops'));
 const scene=new CameraSetupScene(decodeLin(syntheticLin(op(0x7001,0,1),['only0'])));scene.update();assert.equal(scene.phase,'blocked');
});
test('choice flag uses native option0=set semantics and executes both LIN branches',()=>{
 const code=[...op(0x7030,0,0x2d,0,0,0,0,0,0),...op(0x701b,0,10),
  ...op(0x7039,0,0,0,0),...op(0x7001,0,0),...op(0x7039,0,1,0,0),...op(0x7001,0,1),...op(0x7039,0,2,0,0),...op(0x7001,0,2),...op(0x7039,0,3,1,255),
  ...op(0x7018,0,10),...op(0x7032,1,255,0,0),...op(0x704f),...op(0x701b,0,11),...op(0x7030,0,0x46,0,1,0,0,0,0),...op(0x701b,0,12),
  ...op(0x7018,0,11),...op(0x7030,0,0x46,0,0,0,0,0,0),...op(0x7018,0,12),...op(0x7011)];
 for(const selected of [0,1]){
  const s=new CameraSetupScene(decodeLin(syntheticLin(code,['question','manual','auto'])));s.update();assert.equal(s.phase,'choice');
  s.selected=selected;s.confirm();assert.equal(s.vm.flags[15]>>>31,selected===0?1:0);s.update();assert.equal(s.phase,'complete');assert.equal(s.mode,selected?'auto':'manual');
 }
});
