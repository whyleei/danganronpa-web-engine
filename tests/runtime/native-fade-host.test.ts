import test from 'node:test';import assert from 'node:assert/strict';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {NativeFadeHost} from '../../src/runtime/native-fade-host.ts';import {nativeScriptFadeBlocked,type NativeScriptGlobals} from '../../src/runtime/native-script-globals.ts';
import {decodeLin} from '../../src/formats/lin.ts';import {LinMachine} from '../../src/runtime/lin-machine.ts';import {WorldScriptRunner} from '../../src/runtime/world-script-runner.ts';import {syntheticLin,command as op} from '../fixtures/lin.ts';
function setup(code:number[]){const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)),g:NativeScriptGlobals={...b,scriptFlags:0,textSpeed:1,textDelay:0,resourceLoaded:1,scanLimit:8},colors:number[]=[],palette=new Uint32Array(256);palette[3]=0x123456;const host=new NativeFadeHost(b.fade,palette,b.modeState,g,color=>colors.push(color)),vm=new LinMachine(decodeLin(syntheticLin(code)),{work:b.game.work,flags:b.game.flags,nativeGlobals:g,stateOwnership:'shared',host});return {b,g,colors,host,vm};}
test('7016 mode1 fades using native rate/color order; normal dispatch waits and compositor receives native alpha',()=>{
 const {b,g,colors,host,vm}=setup([...op(0x7016,1,3,2),...op(0x7025)]);assert.equal(vm.step().kind,'yield');assert.equal(b.fade.rate,2);assert.equal(b.fade.color,0x123456);assert.equal(b.world.flags,0x400000);assert.equal(nativeScriptFadeBlocked(g),true);
 host.advance(32);assert.equal(b.fade.progress,2048);assert.equal(colors[0],0x40123456);assert.equal(nativeScriptFadeBlocked(g),true);host.advance(32);assert.equal(b.world.flags,0x800000);assert.equal(colors[1],0x80123456);assert.equal(nativeScriptFadeBlocked(g),false);
});
test('7016 modes2/3 allow LIN while fading and A3DB0 clears that permission after completion',()=>{
 for(const mode of [2,3]){const {b,g,host,vm}=setup(op(0x7016,mode,3,2));vm.step();assert.equal(g.scriptFlags,0x100000);assert.equal(nativeScriptFadeBlocked(g),false);host.advance(32);host.advance(32);assert.equal(nativeScriptFadeBlocked(g),false);assert.equal(g.scriptFlags,0);assert.equal(b.fade.rate,0);}
});
test('7016 native game/resume skip advances PC without starting fade or setting mode2 permission',()=>{
 const {b,g,vm}=setup(op(0x7016,2,3,2));b.modeState.mode=1;b.modeState.submode=0;b.world.flags=0x100;assert.equal(vm.step().kind,'yield');assert.equal(vm.pc,17);assert.equal(b.fade.rate,0);assert.equal(g.scriptFlags,0);assert.equal(b.world.flags,0x100);
 const next=setup(op(0x7016,2,3,2));next.b.modeState.mode=1;next.b.world.flags=0x100;next.g.scriptFlags=0x10000000;next.vm.step();assert.equal(next.b.fade.rate,2);assert.equal(next.g.scriptFlags,0x10100000);
});
test('fade pump blocks countdown before dispatch and releases when renderer phase finishes',()=>{
 const {b,g,host}=setup([]),r=new WorldScriptRunner(decodeLin(syntheticLin([...op(0x7016,1,3,2),...op(0x701a,6,0,0,8),...op(0x7025)])),[0,0,0],{work:b.game.work,flags:b.game.flags,nativeGlobals:g},{createHost:()=>host,loadScript:async()=>{throw Error('not reached');}});
 assert.equal(r.update(32)?.kind,'yield');b.game.work[0]=32;assert.equal(r.update(32)?.kind,'yield');assert.equal(b.game.work[0],32);host.advance(32);host.advance(32);assert.equal(r.update(32)?.kind,'yield');assert.equal(b.game.work[0],0);assert.equal(b.game.work[6],0);assert.equal(r.update(32)?.kind,'boundary');assert.equal(b.game.work[6],8);
});
