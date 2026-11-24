import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeMotionBank,advanceNativeMotionChannel,requestNativeMotion,restartNativeMotion,nativeMotionDurationFrames,nativeMotionByte217,type NativeMotionChannel,type NativeMotionTick} from '../../src/runtime/native-motion.ts';

function bank(keys:{frame:number;duration:number;commands?:number;parameter20?:number}[]){
 const b=Buffer.alloc(160+keys.length*24);b.write('PSCa');b.writeInt16LE(1,6);b.writeUInt16LE(100,10);b.writeBigUInt64LE(128n,32);b.writeBigUInt64LE(160n,128);b[136]=7;
 keys.forEach((k,i)=>{const at=160+i*24;b.writeInt16LE(k.frame,at);b.writeUInt16LE(k.duration,at+2);b.writeUInt32LE(k.commands??0,at+4);b.writeFloatLE(k.parameter20??0,at+20);});
 return new NativeMotionBank(b);
}
const tick=(extra:Partial<NativeMotionTick>={}):NativeMotionTick=>({integerDelta:32,floatingDelta:32,modelFlags:0,bankFlags:0,...extra});
const channel=(extra:Partial<NativeMotionChannel>={}):NativeMotionChannel=>({speed:32,flags:0,clip:0,previousClip:-1,remainingTicks:0,durationTicks:0,keyIndex:0,commands:0,frame:-1,previousFrame:-1,interpolation:0,directoryFlags:0,mergeThreshold:0,mergeLimit:0,...extra});

test('BC740 clears only its native request bits and forces reevaluation of the same clip',()=>{
 const s=channel({flags:0xffff,previousClip:0,keyIndex:4,remainingTicks:99,durationTicks:88,frame:7});requestNativeMotion(s,0);
 assert.equal(s.flags,0xffdc);assert.equal(s.previousClip,-1);assert.equal(s.keyIndex,0);assert.equal(s.remainingTicks,0);assert.equal(s.durationTicks,88);assert.equal(s.frame,7);
});
test('EV101D50 restart differs from BC740 and101CE0 sums native frame durations',()=>{
 const s=channel({flags:0xffff});restartNativeMotion(s,0);assert.equal(s.flags,0xffd4);assert.equal(s.remainingTicks,999);
 const b=bank([{frame:1,duration:3},{frame:2,duration:0x8004}]);assert.equal(nativeMotionDurationFrames(b,0),7);assert.equal(nativeMotionDurationFrames(b,1),0);
 advanceNativeMotionChannel(s,b,tick());assert.equal(s.previousClip,-1,'pause flag10 survives raw101D50 until0744E0 clears it');s.flags&=~0x10;
 advanceNativeMotionChannel(s,b,tick({modelFlags:0x10}));assert.equal(s.previousClip,0);assert.equal(s.remainingTicks,96);
});
test('PSCa keys retain terminal flag, commands, movement and indefinite duration without collapsing metadata',()=>{
 const b=bank([{frame:2,duration:4,commands:0x80000008},{frame:5,duration:0x8000|9999,parameter20:25}]);
 assert.equal(b.getClip(0)!.keys[1].durationWord,0x8000|9999);assert.equal(b.getClip(0)!.keys[0].commands,0x80000008);assert.equal(b.getClip(1),null);
 const s=channel();advanceNativeMotionChannel(s,b,tick());assert.equal(s.frame,2);assert.equal(s.remainingTicks,128);assert.equal(s.interpolation,.25);assert.equal(s.directoryFlags,7);
 for(let i=0;i<4;i++)advanceNativeMotionChannel(s,b,tick());assert.equal(s.frame,5);assert.equal(s.remainingTicks,32767);assert.ok(s.flags&8);
 advanceNativeMotionChannel(s,b,tick());assert.equal(s.remainingTicks,32767);
});
test('terminal sample is signaled then naturally loops while stop-after-cycle preserves the held channel',()=>{
 const b=bank([{frame:1,duration:4},{frame:8,duration:0x8001}]),s=channel();advanceNativeMotionChannel(s,b,tick());
 for(let i=0;i<4;i++)advanceNativeMotionChannel(s,b,tick());assert.equal(s.frame,8);assert.equal(s.flags&3,3);
 advanceNativeMotionChannel(s,b,tick());assert.equal(s.frame,1);assert.equal(s.keyIndex,0);assert.equal(s.remainingTicks,128);
 const held=channel({flags:0x20});advanceNativeMotionChannel(held,b,tick());for(let i=0;i<4;i++)advanceNativeMotionChannel(held,b,tick());
 const before={...held};const result=advanceNativeMotionChannel(held,b,tick());assert.equal(result.kind,'held');assert.equal(result.stopAfterCycle,true);assert.deepEqual(held,{...before,interpolation:0});
});
test('native initialization merges short keys and ORs their commands without merging into a terminal key',()=>{
 const b=bank([{frame:0,duration:2,commands:1},{frame:1,duration:2,commands:2},{frame:2,duration:4,commands:4},{frame:3,duration:0x8001,commands:8}]);
 const s=channel();advanceNativeMotionChannel(s,b,tick());assert.equal(s.keyIndex,2);assert.equal(s.frame,2);assert.equal(s.commands,7);assert.equal(s.durationTicks,256);
 const exact=channel();advanceNativeMotionChannel(exact,b,tick({modelFlags:0x10}));assert.equal(exact.keyIndex,0);assert.equal(exact.frame,0);assert.equal(exact.interpolation,1);assert.equal(exact.durationTicks,64);
});
test('overshoot accumulates crossed commands; positive parameter20 clamps the current key to one tick',()=>{
 const b=bank([{frame:0,duration:1,commands:1},{frame:1,duration:1,commands:2},{frame:2,duration:1,commands:4},{frame:3,duration:0x8001,commands:8}]);
 const s=channel();advanceNativeMotionChannel(s,b,tick());advanceNativeMotionChannel(s,b,tick({integerDelta:80,floatingDelta:80}));
 assert.equal(s.keyIndex,2);assert.equal(s.commands,6);assert.equal(s.remainingTicks,16);assert.equal(s.previousFrame,1);assert.equal(s.frame,2);
 const clamped=channel(),c=bank([{frame:0,duration:1},{frame:1,duration:1,commands:2,parameter20:10},{frame:2,duration:0x8001}]);
 advanceNativeMotionChannel(clamped,c,tick());advanceNativeMotionChannel(clamped,c,tick({integerDelta:80,floatingDelta:80}));assert.equal(clamped.keyIndex,1);assert.equal(clamped.remainingTicks,1);
});
test('channel speed scales integer and float clocks separately and pause does not consume time',()=>{
 const b=bank([{frame:0,duration:4},{frame:1,duration:0x8001}]),s=channel({speed:16});advanceNativeMotionChannel(s,b,tick({floatingDelta:31.5}));
 assert.equal(s.remainingTicks,128);assert.equal(s.interpolation,Math.fround(15.75/128));advanceNativeMotionChannel(s,b,tick());assert.equal(s.remainingTicks,112);
 s.flags|=0x10;const remaining=s.remainingTicks;assert.equal(advanceNativeMotionChannel(s,b,tick()).kind,'paused');assert.equal(s.remainingTicks,remaining);assert.equal(s.interpolation,0);
});
test('native missing-clip status and model byte217 remain explicit',()=>{
 const b=bank([{frame:0,duration:0x8004,parameter20:50}]),s=channel({clip:1,flags:0x600});
 assert.equal(advanceNativeMotionChannel(s,b,tick()).kind,'missing-clip');assert.equal(s.flags,0x80f);assert.equal(s.remainingTicks,0);
 const ready=channel();advanceNativeMotionChannel(ready,b,tick());assert.equal(nativeMotionByte217(ready,b,0),64);
 const hundred=channel();const all=bank([{frame:0,duration:0x8004,parameter20:100}]);advanceNativeMotionChannel(hundred,all,tick());assert.equal(nativeMotionByte217(hundred,all,0),1);
 assert.throws(()=>advanceNativeMotionChannel(ready,b,tick({floatingDelta:NaN})),/clock/);
});
