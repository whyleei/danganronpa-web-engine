import test from 'node:test';import assert from 'node:assert/strict';
import {LIN_OPCODE_COVERAGE} from '../../src/runtime/lin-opcodes.ts';
import {inspectLinCode,linCommandVariant} from '../../src/analysis/lin-corpus.ts';
import {decodeLin,decodeLinInstructionAt} from '../../src/formats/lin.ts';
import {syntheticLin,command as op} from '../fixtures/lin.ts';
import {LinMachine} from '../../src/runtime/lin-machine.ts';
test('all80 dispatcher entries have explicit framing and execution scope, including real null slots',()=>{
 assert.equal(LIN_OPCODE_COVERAGE.length,80);for(let i=0;i<80;i++){const row=LIN_OPCODE_COVERAGE[i];assert.equal(row.opcode,0x7000+i);assert.notEqual(row.handlerRva,undefined);assert.ok(row.limits);}
 assert.deepEqual(LIN_OPCODE_COVERAGE.filter(r=>r.handlerRva===null).map(r=>r.opcode),[0x7024,0x7038,0x7039,0x704f]);assert.equal(LIN_OPCODE_COVERAGE.some(r=>r.framing==='unconfirmed'),false);
});
test('framing success can include wholly unimplemented effects and invalid opcodes retain prefix scope',()=>{
 const code=[...op(0x7006,0,0,0,0),...op(0x7012,0,0,0,0,0),...op(0x7014,0,0,0,0,0),...op(0x7025)];
 assert.equal(inspectLinCode(decodeLin(syntheticLin(code))).complete,true);
 assert.equal(LIN_OPCODE_COVERAGE[6].execution,'partial');
 assert.equal(LIN_OPCODE_COVERAGE[0x12].execution,'partial');
 assert.equal(LIN_OPCODE_COVERAGE[0x14].execution,'unimplemented');
 const unknown=inspectLinCode(decodeLin(syntheticLin([...op(0x7000,0,0),0x70,0x50])));assert.equal(unknown.complete,false);assert.equal(unknown.instructions.length,1);assert.match(unknown.error!,/Invalid UDG opcode/);
});
test('7034/7035 native empty handlers consume no payload and change no work/flag state',()=>{const f=decodeLin(syntheticLin([...op(0x7034),...op(0x7035),...op(0x7025)])),scan=inspectLinCode(f),work=new Int32Array(48).fill(7),flags=new Uint32Array(64).fill(0xa5a5a5a5),vm=new LinMachine(f,{work,flags});assert.equal(scan.complete,true);assert.deepEqual(scan.instructions.map(c=>c.operands.length),[0,0,0]);assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,14);assert.equal(vm.step().kind,'continue');assert.equal(vm.pc,16);assert.equal(vm.step().kind,'boundary');assert.deepEqual(vm.work,work);assert.deepEqual(vm.flags,flags);});
test('corpus variants preserve compared values and work operands instead of collapsing combinations',()=>{
 const variant=(code:number[])=>{const f=decodeLin(syntheticLin(code));return linCommandVariant(decodeLinInstructionAt(f,f.bytecodeOffset));};
 assert.notEqual(variant(op(0x701a,4,0,0,1)),variant(op(0x701a,4,0,0,2)));assert.notEqual(variant(op(0x7033,0,7,0,0,1,0x70,0x4f)),variant(op(0x7033,0,7,0,0,2,0x70,0x4f)));
});
