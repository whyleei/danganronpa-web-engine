import test from 'node:test';import assert from 'node:assert/strict';
import {WorldScriptRunner,ScriptDelayHost} from '../../src/runtime/world-script-runner.ts';import{LinMachine}from'../../src/runtime/lin-machine.ts';import{decodeLin}from'../../src/formats/lin.ts';import{syntheticLin,command as op}from'../fixtures/lin.ts';
const state=()=>({work:new Int32Array(48),flags:new Uint32Array(64)});
test('EV borrowed entry interrupts terminal wait and restores its parent PC/resources',()=>{
 let pushed=0,popped=0;const file=decodeLin(syntheticLin([...op(0x701b,0,9),...op(0x701a,6,0,0,42),...op(0x7011),...op(0x7018,0,9),...op(0x7025)])),vm=new LinMachine(file,{...state(),host:{execute:()=>undefined,pushBorrowedContext:()=>{pushed++;},popBorrowedContext:()=>{popped++;}}});
 assert.equal(vm.run().event.kind,'boundary');const parent=vm.pc;assert.throws(()=>vm.enterBorrowed(file.bytecodeOffset+1),/boundary/);vm.enterBorrowed(file.bytecodeOffset+4);assert.equal(vm.run().event.kind,'yield');assert.equal(vm.work[6],42);assert.equal(vm.pc,parent);assert.equal(vm.run().event.kind,'boundary');assert.equal(pushed,1);assert.equal(popped,1);
});
test('7010 owned file call holds parent until prepared and returns updated shared work',async()=>{
 const root=decodeLin(syntheticLin([...op(0x7010,0,1,0,2,0,3),...op(0x701a,7,0,0,8),...op(0x7025)])),r=new WorldScriptRunner(root,[0,0,0],state(),{createHost:()=>({execute:()=>undefined}),loadScript:async name=>{assert.equal(name,'e01_002_003.lin');return syntheticLin([...op(0x701a,6,0,0,9),...op(0x7011)]);}});
 assert.equal(r.update()?.kind,'call');assert.equal(r.phase,'loading');assert.equal(r.update(),undefined);await r.settled();assert.equal(r.depth,2);assert.equal(r.update()?.kind,'return');assert.equal(r.depth,1);assert.equal(r.update()?.kind,'boundary');assert.equal(r.machine.work[6],9);assert.equal(r.machine.work[7],8);
});
test('a failed owned call preserves its original pending caller PC',async()=>{
 const r=new WorldScriptRunner(decodeLin(syntheticLin(op(0x7010,0,1,0,2,0,3))),[0,0,0],state(),{createHost:()=>({execute:()=>undefined}),loadScript:async()=>{throw new Error('missing');}}),pc=r.machine.pc;r.update();await r.settled();assert.equal(r.phase,'blocked');assert.equal(r.machine.pc,pc);assert.equal(r.depth,1);
});
test('work0 countdown yields in native units and holds the zero-reaching update',()=>{
 const host=new ScriptDelayHost(),vm=new LinMachine(decodeLin(syntheticLin([...op(0x701a,0,0,0,2),...op(0x7025)])),{...state(),host});assert.equal(vm.run().event.kind,'yield');assert.equal(vm.work[0],64);assert.equal(host.update(32,vm),true);assert.equal(host.update(32,vm),true);assert.equal(host.update(32,vm),false);assert.equal(vm.run().event.kind,'boundary');
});
