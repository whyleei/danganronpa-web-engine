import test from 'node:test';import assert from 'node:assert/strict';
import {NativeWorldLoop,type NativeWorldSystems,type NativeWorldLoopState} from '../../src/runtime/native-world-loop.ts';
import {collectNativeCameraCandidates,type NativeCameraCandidates} from '../../src/runtime/native-world-state.ts';
import {floorBody,worldActor} from '../fixtures/native-collision.ts';
import {SteamGameRoot} from '../../src/runtime/steam-game-root.ts';
import type {NativeModeQueue} from '../../src/runtime/native-mode-queue.ts';
const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
function setup(){
 const a=worldActor(1),b=worldActor(2),trace:string[]=[],list=[b,a],s:NativeWorldLoopState={flags:0,markerByte:7,movementDelta:0,mapAngleSpeed:.1,mapAngles:Array.from({length:4},()=>({firstWord:1,secondWord:1,activeByte:1,angle:0}))};
 const systems:NativeWorldSystems={preparation:{pending:false,error:null},managerBusy:()=>false,managerPhaseEnabled:()=>true,managerPhase:()=>{trace.push('phase');},body:(p,bodies)=>{trace.push('body'+(p===a.physics?1:2));assert.equal(bodies[0],b.physics);p.position[0]+=1;},modelMotion:m=>{trace.push('motion'+(m===a.model?1:2));assert.equal(m.position[0],6);m.flags=0x1001;},actorBounds:x=>{trace.push('bounds'+x.id);assert.equal(x.model!.flags,1);},particleEmitters:()=>{trace.push('contacts');},particleUpdate:()=>{trace.push('objects');},postEffects:()=>{trace.push('effects');}};
 const pool=[a,b].map(actor=>({active:1,actor,update:()=>{trace.push('update'+actor.id);}})),candidates:NativeCameraCandidates={slots:[null],count:0},loop=new NativeWorldLoop(s,pool,()=>list,systems,candidates);
 return {loop,s,a,b,list,systems,trace,candidates};
}
test('world integration keeps pool/list order, shared physics identity and post-pose contact order',()=>{
 const {loop,s,a,b,trace}=setup(),support=floorBody({groundHeight:9});a.physics!.support=support;const pos=a.model!.position;
 loop.advance(clock);assert.deepEqual(trace,['update1','update2','phase','body2','motion2','bounds2','body1','motion1','bounds1','phase','contacts','objects','effects']);
 assert.equal(a.model!.position,pos);assert.equal(a.model!.groundHeight,9);assert.equal(b.model!.groundHeight,0);assert.equal(s.markerByte,0);assert.equal(s.movementDelta,1);assert.equal(s.mapAngles[0].angle,Math.fround(.1));
});
test('pause still builds body list and runs post-world hooks; signed16 override updates',()=>{
 const x=setup();x.s.flags=1;x.a.stageFlags=0x8000;x.b.stageFlags=0x10000;
 x.loop.advance(clock);assert.deepEqual(x.trace,['update1','update2','phase','body1','motion1','bounds1','phase','contacts','objects','effects']);
});
test('world gates do not invent disabled phase effects or clear persistent scratch',()=>{
 const x=setup();x.s.flags=0x8000|0x10;x.loop.advance(clock);assert.deepEqual(x.trace,['phase','phase','contacts','objects','effects']);assert.equal(x.s.mapAngles[0].angle,0);
 x.trace.length=0;x.systems.managerBusy=()=>true;x.s.flags=0x200000;const prior=x.s.movementDelta;x.loop.advance(clock);assert.deepEqual(x.trace,[]);assert.equal(x.s.movementDelta,prior);
});
test('camera candidate gates retain stale tail, honor actual body and actor flags',()=>{
 const a=worldActor(1),b=worldActor(2),c=worldActor(3),out:NativeCameraCandidates={slots:[null],count:0};b.physics!.flags=0x8000;c.physics!.flags=0x90;c.flags8=0x8000;
 assert.equal(collectNativeCameraCandidates([a,b,c],0,out),true);assert.deepEqual(out.slots,[a,c,null]);assert.equal(out.count,2);
 assert.equal(collectNativeCameraCandidates([],0x800,out),false);assert.equal(out.count,2);
 collectNativeCameraCandidates([],0,out);assert.equal(out.count,0);assert.deepEqual(out.slots,[null,c,null]);
});
test('native manager callback receives3 between actor and body phases and4 before particles',()=>{const x=setup(),seen:number[]=[];x.systems.managerPhase=phase=>{seen.push(phase);x.trace.push('phase'+phase);};x.loop.advance(clock);assert.deepEqual(seen,[3,4]);assert.ok(x.trace.indexOf('phase3')>x.trace.indexOf('update2'));assert.ok(x.trace.indexOf('phase3')<x.trace.indexOf('body2'));assert.ok(x.trace.indexOf('phase4')>x.trace.indexOf('bounds1'));assert.ok(x.trace.indexOf('phase4')<x.trace.indexOf('contacts'));assert.equal(x.loop.lastFrameComplete,true);});
test('resource preparation suspends after LIN phase3 and resumes only the remaining phases with the original clock',()=>{const x=setup(),preparation={pending:false,error:null as unknown|null},worldClocks:number[]=[];x.systems.preparation=preparation;x.systems.managerPhase=phase=>{x.trace.push('phase'+phase);if(phase===3)preparation.pending=true;};x.systems.resumePhase3=c=>{x.trace.push('resume3');assert.equal(c.integerDelta,32);};const body=x.systems.body;x.systems.body=(p,b,c)=>{worldClocks.push(c.integerDelta);body(p,b,c);};x.loop.advance(clock);assert.deepEqual(x.trace,['update1','update2','phase3']);assert.equal(x.loop.lastFrameComplete,false);x.loop.advance({integerDelta:192,floatingDelta:192,normalizedDelta:6});assert.deepEqual(x.trace,['update1','update2','phase3']);preparation.pending=false;x.loop.advance({integerDelta:192,floatingDelta:192,normalizedDelta:6});assert.deepEqual(worldClocks,[32,32]);assert.equal(x.trace.filter(s=>s==='update1').length,1);assert.equal(x.trace.filter(s=>s==='phase3').length,1);assert.equal(x.loop.lastFrameComplete,true);});
test('pre-existing pending resources and asynchronous failures cannot run actors or become completed frames',()=>{const x=setup(),preparation={pending:true,error:null as unknown|null};x.systems.preparation=preparation;x.loop.advance(clock);assert.deepEqual(x.trace,[]);assert.equal(x.s.markerByte,7);assert.equal(x.loop.lastFrameComplete,false);preparation.pending=false;preparation.error=Error('real resource failure');assert.throws(()=>x.loop.advance(clock),/real resource failure/);preparation.error=null;assert.throws(()=>x.loop.advance(clock),/real resource failure/);assert.deepEqual(x.trace,[]);});

test('ready resource data cannot skip an unacknowledged LIN phase3 continuation',()=>{const x=setup(),preparation={pending:false,error:null as unknown|null};x.systems.preparation=preparation;x.systems.managerPhase=phase=>{if(phase===3)preparation.pending=true;};assert.throws(()=>x.loop.advance(clock),/LIN continuation owner unavailable/);assert.equal(x.trace.some(s=>s.startsWith('body')),false);assert.equal(x.loop.lastFrameComplete,false);});

test('rAF can redraw the committed frame while Steam phase 3 is suspended without resampling input',()=>{
 const x=setup(),rendered:number[][]=[];
 x.systems.body=()=>{};x.systems.modelMotion=()=>{};x.systems.actorBounds=()=>{};
 let ready=true,samples=0,commits=0;
 const modes={dispatchPhase(phase:number){assert.equal(phase,5);}} as unknown as NativeModeQueue;
 const root=new SteamGameRoot(x.loop,modes,{sample:()=>{samples++;},canSimulate:()=>true,beginSimulation:()=>{},
  completePhase3:()=>ready,completeIo:()=>{},prepareView:()=>{},preparePresentation:()=>{commits++;},
  present(alpha){rendered.push([commits,alpha]);return {gpuDraws:0};}});
 root.tick();root.render(.25);
 ready=false;root.tick();root.render(.2);root.tick();root.render(.3);
 assert.equal(samples,2);assert.equal(root.frames,1);
 assert.deepEqual(rendered,[[1,.25],[1,1],[1,1]]);
 ready=true;root.tick();root.render(.4);
 assert.equal(samples,2);assert.equal(root.frames,2);assert.deepEqual(rendered.at(-1),[2,.4]);
});
