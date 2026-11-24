import test from 'node:test';import assert from 'node:assert/strict';
import {NativeEventFile} from '../../src/runtime/scene-data.ts';
import {NativeEventTimeline} from '../../src/runtime/event-timeline.ts';
import {EventScriptSession} from '../../src/runtime/event-script-session.ts';
import {DialogueHost} from '../../src/runtime/dialogue-host.ts';
import {decodeLinInstructions,decodeLin} from '../../src/formats/lin.ts';
import {mscriptEvent,cameraEvent} from '../fixtures/event.ts';import {syntheticLin,command as op} from '../fixtures/lin.ts';

test('MSCRIPT sections reconstruct runtime88 and use binary LIN IDs, not CAS metadata',()=>{
 const b=mscriptEvent([{start:0,end:29,script:[6,1,0],gate:true}]),r=new NativeEventFile(b).mscriptTracks()[0][0];
 assert.equal(r.data.length,88);assert.deepEqual(r.script,[6,1,0]);assert.equal(r.name,'CAS:0');assert.equal(r.group,7);assert.equal(r.id,1);assert.equal(r.gate,true);assert.equal(r.endFrame,29);
 const bad=Buffer.from(b);bad.writeUInt32LE(161,312);assert.throws(()=>new NativeEventFile(bad).mscriptTracks(),/array/);
 const field=Buffer.from(b);field.writeUInt32LE(0xffffff,324+40);assert.throws(()=>new NativeEventFile(field).mscriptTracks(),/outside record/);
});
test('event start suppresses dispatch, dialogue pauses time, gated records require 7029 release',()=>{
 let busy=true;const calls:number[]=[];const t=new NativeEventTimeline(new NativeEventFile(mscriptEvent([{start:0,end:3,script:[6,1,0],gate:true},{start:4,end:7,script:[6,1,0],gate:true}])),{dialogueBusy:()=>busy,script:r=>calls.push(r.index)});
 t.start(32,0);assert.equal(t.tracks[0].ticks,0);assert.equal(t.activeCount,2);assert.deepEqual(calls,[]);
 busy=false;t.update(32,1);assert.deepEqual(calls,[0]);for(let frame=2;frame<12;frame++)t.update(32,frame);assert.equal(t.tracks[0].ticks,95);assert.deepEqual(calls,[0]);
 t.control(0);t.update(32,12);t.update(32,13);assert.deepEqual(calls,[0,1]);assert.equal(t.limitTicks,224);
 const before=t.tracks[0].ticks;t.control(1);t.update(32,14);assert.equal(t.tracks[0].ticks,before);
 t.control(0);for(let frame=15;frame<25;frame++)t.update(32,frame);assert.equal(t.activeCount,0);
});
test('one native frame dispatches at most one MSCRIPT across chunks; initial/one-frame entries do not call LIN',()=>{
 const f=new NativeEventFile(mscriptEvent([{start:0,end:1,script:[1,1,1]},{start:2,end:8,script:[1,1,2]}]));
 // Two distinct EV objects share the native last-script-frame guard.
 const c=f.chunks[0];f.chunks.push({...c});const calls:number[]=[];const t=new NativeEventTimeline(f,{dialogueBusy:()=>false,script:r=>calls.push(r.chunk)});
 t.start(32,0);for(let i=1;i<5;i++)t.update(32,10);assert.equal(calls.length,1);t.update(32,11);assert.equal(calls.length,2);
});
test('parallel event owners share the native global per-frame dispatch guard',()=>{
 const file=new NativeEventFile(mscriptEvent([{start:0,end:10,script:[0,6,0]}])),guard={lastScriptFrame:0},calls:number[]=[];
 const a=new NativeEventTimeline(file,{dialogueBusy:()=>false,script:()=>calls.push(1)},guard),b=new NativeEventTimeline(file,{dialogueBusy:()=>false,script:()=>calls.push(2)},guard);
 a.start(32,0);b.start(32,0);a.update(32,1);b.update(32,1);assert.deepEqual(calls,[1]);b.update(32,2);assert.deepEqual(calls,[1,2]);
});
test('event-owned LIN loading holds the clock and propagates work through borrowed return and next invocation',async()=>{
 const file=new NativeEventFile(mscriptEvent([{start:0,end:5,script:[6,1,0],gate:true},{start:6,end:11,script:[6,1,0],gate:true}]));
 const code=syntheticLin([...op(0x7036,0,6),...op(0x701b,0,9),...op(0x7037,0,0),...op(0x701a,6,1,0,1),...op(0x7029,1,252,0),...op(0x7011),...op(0x7037,0,1),...op(0x701a,6,1,0,1),...op(0x7029,1,252,0),...op(0x7011),...op(0x7018,0,9),...op(0x7011)]);
 let reads=0,resets=0,release!:()=>void;const gate=new Promise<void>(r=>release=r),s=new EventScriptSession(file,{work:new Int32Array(48),flags:new Uint32Array(64)},{dialogueBusy:()=>false,createHost:()=>({execute:()=>undefined,resetContexts:()=>{resets++;}}),loadScript:async name=>{reads++;assert.equal(name,'e06_001_000.lin');await gate;return code;}});
 s.start(32,0);s.update(32,1);const ticks=s.timeline.tracks[0].ticks;s.update(32,2);assert.equal(s.timeline.tracks[0].ticks,ticks);assert.equal(s.phase,'loading');release();await s.settled();
 for(let i=3;i<40;i++){if(['complete','blocked','faulted'].includes(s.phase))break;s.update(32,i);await s.settled();}
 assert.equal(s.phase,'complete');assert.equal(s.work[6],2);assert.equal(reads,2);assert.equal(resets,2);assert.equal(s.contextDepth,0);
});
test('event-owned unknown effects and failed LIN reads stop without claiming event completion',async()=>{
 for(const fail of[false,true]){const s=new EventScriptSession(new NativeEventFile(mscriptEvent([{start:0,end:10,script:[6,1,0],gate:true}])),{work:new Int32Array(48),flags:new Uint32Array(64)},{dialogueBusy:()=>false,createHost:()=>({execute:()=>undefined}),loadScript:async()=>{if(fail)throw new Error('missing LIN');return syntheticLin(op(0x7008,255,60,0));}});s.start(32,0);s.update(32,1);await s.settled();if(fail){assert.equal(s.phase,'faulted');assert.equal(s.error,'missing LIN');}else{assert.equal(s.update(32,2)?.kind,'blocked');assert.equal(s.phase,'blocked');assert.equal(s.machine?.pc,s.machine?.file.bytecodeOffset);}}
});
test('stopping during script preparation prevents a late load from installing a context',async()=>{
 let release!:(bytes:Uint8Array)=>void;const pending=new Promise<Uint8Array>(r=>release=r),s=new EventScriptSession(new NativeEventFile(mscriptEvent([{start:0,end:10,script:[0,6,0]}])),{work:new Int32Array(48),flags:new Uint32Array(64)},{dialogueBusy:()=>false,createHost:()=>({execute:()=>undefined}),loadScript:()=>pending});
 s.start(32,0);s.update(32,1);s.stop();release(syntheticLin(op(0x7011)));await s.settled();assert.equal(s.phase,'stopped');assert.equal(s.contextDepth,0);
});

test('shared dialogue keeps an EV-owned LIN at the readiness, reveal and input barriers',async()=>{
 const file=new NativeEventFile(mscriptEvent([{start:0,end:100,script:[1,2,3]}]));
 const bytes=syntheticLin([...op(0x7019,1),...op(0x7015,8),...op(0x7001,0,0),...op(0x700c),...op(0x7019,0),...op(0x7019,1),...op(0x7011)],['항구 안내']);
 const commands=decodeLinInstructions(decodeLin(bytes));
 let ready=false;
 const dialogue=new DialogueHost({windowReady:()=>ready});
 const session=new EventScriptSession(file,{work:new Int32Array(48),flags:new Uint32Array(64)},{dialogueBusy:()=>false,dialogue,createHost:()=>({execute:()=>undefined}),loadScript:async()=>bytes});
 let frame=0;
 const step=(options:Parameters<EventScriptSession['update']>[2]={})=>session.update(32,++frame,options);
 session.start(32,frame);
 step();await session.settled();
 step();assert.equal(session.machine?.pc,commands[0].offset);assert.equal(dialogue.visible,false);
 ready=true;step();assert.equal(dialogue.visible,true);step();assert.equal(dialogue.visibleSpeakerId,8);
 // Standalone session fixture supplies the UI tick separately from LIN.
 for(let i=0;i<=20&&!dialogue.revealing;i++){
  const before=dialogue.openingTicks;
  step();
  assert.equal(dialogue.openingTicks,before);
  dialogue.openingTicks=Math.max(0,before-32);
 }
 assert.equal(dialogue.revealing,true);assert.equal(session.machine?.pc,commands[3].offset);
 const timelineTick=session.timeline.tracks[0].ticks;
 step({dialogueInput:{forceReveal:true,advance:true}});
 assert.equal(dialogue.text,'항구 안내');assert.equal(dialogue.waiting,false);assert.equal(session.machine?.pc,commands[3].offset);
 assert.equal(session.timeline.tracks[0].ticks,timelineTick);
 step();assert.equal(dialogue.canAdvance,true);
 step({dialogueInput:{advance:true}});assert.equal(session.machine?.pc,commands[4].offset);
 step();assert.equal(dialogue.visible,false);
 step();assert.equal(dialogue.visible,true);assert.equal(dialogue.text,'');assert.equal(dialogue.visibleSpeakerId,-1);
 session.stop();assert.equal(dialogue.visible,false);
});
test('animation callbacks receive native setup/before/initial and terminal samples; freeze holds the shared clock',()=>{
 const file=new NativeEventFile(cameraEvent(2,4));assert.throws(()=>new NativeEventTimeline(file,{dialogueBusy:()=>false,script:()=>{}}),/not recovered/);
 const samples:{flags:number;elapsedTicks:number;setup:boolean}[]=[],ended:number[]=[];
 const t=new NativeEventTimeline(file,{dialogueBusy:()=>true,script:()=>assert.fail(),animation:(r,s)=>{assert.equal(r.type,'OBJTYP_EVCAMPOS');samples.push(s);},animationEnd:r=>ended.push(r.index)});
 t.start(32,0);assert.equal(samples[0].flags,0x2a);assert.equal(samples[0].setup,true);assert.equal(samples[1].flags,0x4a);assert.equal(samples[1].elapsedTicks,32);
 const before=t.tracks[0].ticks;t.control(1);t.update(32,1);assert.equal(t.tracks[0].ticks,before);t.control(0);
 for(let frame=2;frame<12&&t.activeCount;frame++)t.update(32,frame);
 assert.equal(t.activeCount,0);assert.deepEqual(ended,[0]);assert.ok(samples.at(-1)!.flags&16);assert.ok(samples.at(-1)!.elapsedTicks>64);
});

