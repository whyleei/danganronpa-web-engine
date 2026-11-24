import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import {writeNativeScriptFlag,writeNativeScriptWork,nativeExternalScriptFlag,type NativeScriptGlobals} from '../../src/runtime/native-script-globals.ts';
import {LinMachine} from '../../src/runtime/lin-machine.ts';
import {WorldScriptRunner} from '../../src/runtime/world-script-runner.ts';
import {DialogueHost} from '../../src/runtime/dialogue-host.ts';
import {decodeLin} from '../../src/formats/lin.ts';
import {syntheticLin,command as op} from '../fixtures/lin.ts';
const globals=():NativeScriptGlobals=>({scriptFlags:0,textSpeed:1,textDelay:9,resourceLoaded:0,scanLimit:0,world:{flags:0x100},platform787024:{flags:0},platform786FC8:{flags:0}});
test('09D970 special flag writes affect the shared owners only in their native direction',()=>{
 const g=globals(),flags=new Uint32Array(64);writeNativeScriptFlag(flags,2031,1);assert.equal(flags[63]>>>15&1,1);
 assert.throws(()=>writeNativeScriptFlag(flags,2031,0),/owner/);assert.equal(flags[63]>>>15&1,1);
 writeNativeScriptFlag(flags,2031,0,g);assert.equal(g.world.flags,0);assert.equal(flags[63]>>>15&1,0);
 writeNativeScriptFlag(flags,2037,1,g);writeNativeScriptFlag(flags,1304,1,g);assert.equal(g.platform787024.flags,0x200000);assert.equal(g.platform786FC8.flags,0x1000000);
 writeNativeScriptFlag(flags,2037,0);writeNativeScriptFlag(flags,1304,0);assert.equal(g.platform787024.flags,0x200000);assert.equal(g.platform786FC8.flags,0x1000000);
});
test('09DCA0 work3 retains native speed for out-of-range values and dialogue sees the same scalar',()=>{
 const g=globals(),host=new DialogueHost({nativeGlobals:g}),work=new Int32Array(48);
 for(const [operand,speed] of [[0,128],[1,64],[2,0],[3,256],[5,256]]){assert.equal(writeNativeScriptWork(work,3,0,operand,g),false);assert.equal(host.textSpeed,speed);assert.equal(work[3],operand);}
 host.setTextSpeed(32);assert.equal(g.textSpeed,32);assert.throws(()=>writeNativeScriptWork(work,3,0,0),/owner/);assert.equal(work[3],5);
});
test('1044B0 uses unsigned modulo, mutates shared words and wraps the521-word cursor',()=>{
 const words=new Uint32Array(521);words[0]=0xffffffff;words[489]=0;const rng=new NativeRandom(words,520);
 assert.equal(rng.inclusive(0,99),95);assert.equal(rng.index,0);assert.equal(words[0],0xffffffff);
 words[1]=0x80000000;words[490]=1;assert.equal(rng.nextUint32(),0x80000001);
 const draw=rng.inclusive;assert.equal(draw(7,7),7);assert.equal(rng.index,2);
 assert.throws(()=>rng.inclusive(9,8));assert.throws(()=>new NativeRandom(new Uint32Array(520),0));
});
test('104170 seeded state is deterministic across signed/unsigned seed representations',()=>{
 const a=NativeRandom.seeded(-1),b=NativeRandom.seeded(0xffffffff),c=NativeRandom.seeded(0);
 assert.deepEqual(a.words,b.words);assert.notDeepEqual(a.words,c.words);
 for(let i=0;i<1100;i++)assert.equal(a.nextUint32(),b.nextUint32());
});
test('7033 consumes RNG for every term even when a previous AND term is false',()=>{
 const g=globals();g.random=new NativeRandom(new Uint32Array(521),520);
 const code=[...op(0x7033,0,7,0,0,1,6,0,1,0,0,0,6,0,1,0,0,0,0x70,0x4f),...op(0x701b,0,1),...op(0x7018,0,1),...op(0x7025)];
 const vm=new LinMachine(decodeLin(syntheticLin(code)),{work:new Int32Array(48),flags:new Uint32Array(64),nativeGlobals:g});
 assert.equal(vm.step().kind,'continue');assert.equal(g.random.index,1);assert.equal(vm.pc,12+21);
 const absent=new LinMachine(decodeLin(syntheticLin(code)),{work:new Int32Array(48),flags:new Uint32Array(64)});assert.equal(absent.step().kind,'blocked');assert.equal(absent.pc,12);
});
test('A0F70 true condition skips fixed4 bytes, or6 with704F, without executing the skipped opcode',()=>{
 for(const separator of [[],op(0x704f)]){const vm=new LinMachine(decodeLin(syntheticLin([...op(0x7032,0,0,0,0),...separator,...op(0x7001,0,0),...op(0x7025)])),{work:new Int32Array(48),flags:new Uint32Array(64)});
  assert.equal(vm.step().kind,'continue');assert.equal(vm.step().kind,'boundary');}
 const g=globals();g.platformQuery=()=>1;assert.equal(nativeExternalScriptFlag(9991,g),1);assert.equal(nativeExternalScriptFlag(9990,g),0);assert.equal(nativeExternalScriptFlag(9994),0);assert.throws(()=>nativeExternalScriptFlag(9993),/query/);
});
test('702A yields once and7025 sets native script bit2000 while holding the terminal PC',()=>{
 const g=globals(),vm=new LinMachine(decodeLin(syntheticLin([...op(0x702a,0,0),...op(0x7025)])),{work:new Int32Array(48),flags:new Uint32Array(64),nativeGlobals:g});
 assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,16);const event=vm.step();assert.equal(event.kind,'boundary');assert.equal(g.scriptFlags,0x2000);assert.equal(vm.pc,16);assert.equal(vm.step(),event);
});
test('selector2F writes the save word owner and preserves unrelated bits',()=>{
 const g=globals();g.gameFlags={flags:0xa0};const vm=new LinMachine(decodeLin(syntheticLin([...op(0x7030,0,0x2f,0,1,0,0,0,0),...op(0x7030,0,0x2f,0,0,0,0,0,0)])),{work:new Int32Array(48),flags:new Uint32Array(64),nativeGlobals:g});
 vm.step();assert.equal(g.gameFlags.flags,0xa2);vm.step();assert.equal(g.gameFlags.flags,0xa0);
});
test('owned calls share work/flags during child execution and reset LIN-load scalar state',async()=>{
 const g=globals(),state={work:new Int32Array(48),flags:new Uint32Array(64),nativeGlobals:g};
 const r=new WorldScriptRunner(decodeLin(syntheticLin([...op(0x7010,0,1,0,2,0,3),...op(0x7025)])),[0,0,0],state,{createHost:()=>({execute:()=>undefined}),loadScript:async()=>syntheticLin([...op(0x701a,6,0,0,42),...op(0x7017,0,31,1),...op(0x702a,0,0),...op(0x7011)])});
 assert.deepEqual([g.textSpeed,g.textDelay,g.resourceLoaded,g.scanLimit],[1,0,1,8]);const parent=r.machine;r.update();g.textSpeed=256;await r.settled();assert.equal(g.textSpeed,1);assert.equal(r.machine.work,state.work);assert.equal(r.machine.flags,parent.flags);
 assert.equal(r.update()?.kind,'yield');assert.equal(state.work[6],42);assert.equal(parent.flags[0],0x80000000);assert.equal(r.depth,2);assert.equal(r.update()?.kind,'return');assert.equal(r.depth,1);
});
test('WorldScriptRunner countdown consumes the update reaching zero before continuing',()=>{
 const state={work:new Int32Array(48),flags:new Uint32Array(64)},r=new WorldScriptRunner(decodeLin(syntheticLin([...op(0x701a,0,0,0,2),...op(0x701a,6,0,0,7),...op(0x7025)])),[0,0,0],state,{createHost:()=>({execute:()=>undefined}),loadScript:async()=>{throw Error('not used');}});
 assert.equal(r.update()?.kind,'yield');assert.equal(state.work[0],64);assert.throws(()=>r.update(),/clock/);assert.equal(r.update(32)?.kind,'yield');assert.equal(r.update(32)?.kind,'yield');assert.equal(state.work[0],0);assert.equal(state.work[6],0);assert.equal(r.update(32)?.kind,'boundary');assert.equal(state.work[6],7);
});
