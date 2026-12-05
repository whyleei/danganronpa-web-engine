import test from 'node:test';import assert from 'node:assert/strict';
import {dispatchNativeAiAction,dispatchNativeRampageAction,consumeNativeAiCommand,nativeWaitSequence,nativeClassZeroHitPriority,type NativeAiQueueState} from '../../src/runtime/native-enemy-ai.ts';
const state=():NativeAiQueueState=>({readIndex:0,count:0,commands:new Int32Array(64),arguments:new Int16Array(64),extras:new Int16Array(64),history:new Int32Array(8),variables:new Int16Array(8)});
test('0363A0 maps actions to commands, truncates native shorts and preserves two-command action18',()=>{const s=state();dispatchNativeAiAction(s,18,65535,32768,()=>0);assert.deepEqual([...s.commands.slice(0,2)],[18,15]);assert.deepEqual([...s.arguments.slice(0,2)],[10,-1]);assert.deepEqual([...s.extras.slice(0,2)],[-32768,-32768]);dispatchNativeAiAction(s,7,-1,0,()=>0);assert.equal(s.commands[2],30);assert.equal(s.arguments[2],0);});
test('inclusive RNG thresholds and discarded case11 roll precede queue capacity checks',()=>{for(const [roll,command]of [[0,102],[9,102],[10,104],[24,104],[25,105],[49,105],[50,5],[74,5],[75,4],[100,4]]){const s=state();dispatchNativeAiAction(s,4,3,0,(min,max)=>{assert.equal(min,0);assert.equal(max,100);return roll;});assert.equal(s.commands[0],command);}const s=state();s.count=64;let draws=0;dispatchNativeAiAction(s,11,0,0,(_min,max)=>{assert.equal(max,4);draws++;return 4;});assert.equal(draws,1);assert.equal(s.count,64);assert.equal(s.history[7],11);});
test('AI scratch variables share add/set slots and wrap as native signed16',()=>{const s=state();dispatchNativeAiAction(s,38,32767,0,()=>0);dispatchNativeAiAction(s,30,1,0,()=>0);assert.equal(s.variables[0],-32768);dispatchNativeAiAction(s,29,5,0,()=>0);assert.equal(s.count,0);assert.deepEqual([...s.history.slice(-3)],[38,30,29]);});
test('03CF00 consumes one command, increments before dispatch and calls command0 only for empty count',()=>{const s=state(),out:number[]=[];consumeNativeAiCommand(s,c=>out.push(c.command));dispatchNativeAiAction(s,3,2,0,()=>0);consumeNativeAiCommand(s,c=>{assert.equal(s.readIndex,1);out.push(c.command);});assert.equal(consumeNativeAiCommand(s,()=>assert.fail()),undefined);assert.deepEqual(out,[0,48]);});
test('067710 consumes the class6 pursuit and dodge draws even at queue capacity',()=>{
 const draws=[[0,1,1],[1,3,2],[18,24,21],[0,3,0],[4,6,5],[0,3,3],[4,6,6],[0,3,0],[4,6,4],[0,3,3],[4,6,4]];
 for(const count of [0,63]){
  const s=state();s.count=count;
  let draw=0;
  dispatchNativeRampageAction(s,17,90,9,12.9,(min,max)=>{
   const [a,b,result]=draws[draw++];
   assert.deepEqual([min,max],[a,b]);return result;
  });
  assert.equal(draw,draws.length);
  if(count===0){
   assert.deepEqual([...s.commands.slice(0,s.count)],[54,13,56,13,57,13,56,13,57]);
   assert.deepEqual([...s.arguments.slice(0,s.count)],[20,45,0,40,0,34,0,30,0]);
  }else assert.equal(s.count,64);
  assert.equal(s.extras[count],9);assert.equal(s.history[7],0);
 }
});
test('Wait1 uses native32bit command words and recovered table indices',()=>{assert.deepEqual([...nativeWaitSequence(24)],[29,42,0,1,11,0,75,0]);assert.equal(nativeWaitSequence(0)[1],0);assert.throws(()=>nativeWaitSequence(4),/not recovered/);});
test('037900 uses facing-relative hit arcs and degrades an outside weak point to a regular hit',()=>{
 const weak={left:Math.fround(-Math.PI/4),right:Math.fround(Math.PI/2),action:2};
 assert.equal(nativeClassZeroHitPriority(weak,0,0,100),2);
 assert.equal(nativeClassZeroHitPriority(weak,Math.PI/2,Math.PI/2,100),2);
 assert.equal(nativeClassZeroHitPriority(weak,Math.PI/2,-Math.PI/2,100),1);
 assert.equal(nativeClassZeroHitPriority(weak,0,0,0),0);
 assert.equal(nativeClassZeroHitPriority({...weak,action:1},Math.PI/2,-Math.PI/2,100),0);
 assert.equal(nativeClassZeroHitPriority({left:0,right:0,action:1},0,Math.PI,100),1);
});
