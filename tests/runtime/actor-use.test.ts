import test from 'node:test';import assert from 'node:assert/strict';
import {ActorUseMachine,type ActorUseInput} from '../../src/runtime/actor-use.ts';
import {WorldInteractions} from '../../src/runtime/world-interaction.ts';
import {LinMachine} from '../../src/runtime/lin-machine.ts';
import {DialogueHost} from '../../src/runtime/dialogue-host.ts';
import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';
import {syntheticLin,command as op} from '../fixtures/lin.ts';
const input=():ActorUseInput=>({playerPosition:[0,0,0],heading:0,confirm:false,allowed:true,busy:false,activationReady:false,contextToken:1});
function fixture(){
 const texts:(string|null)[]=Array(13).fill(null);texts[12]='こんな速さでどう？\n';
 const file=decodeLin(syntheticLin([...op(0x702d,0,4,0,24,0,1),...op(0x701b,2,15),...op(0x7015,0),...op(0x7019,1),...op(0x7001,0,12),...op(0x700c),...op(0x7019,0),...op(0x7011),...op(0x7018,2,15),...op(0x7025)],texts)),world=new WorldInteractions(file),binding=world.registerActorUse(decodeLinInstructions(file)[0],[1,0,0]);return {file,binding};
}
test('native actor use waits for player action, dispatches once after old-counter15 delay, and honors cooldown3840',()=>{
 const {binding}=fixture(),log:string[]=[],s=new ActorUseMachine(binding,{requestPlayerAction:(_b,h)=>{assert.equal(h,0);log.push('request');},activated:()=>log.push('activate'),enterBorrowed:()=>{log.push('enter');return 2;},completed:()=>log.push('complete')}),i=input();
 assert.equal(s.update(32,i).prompt,true);i.confirm=true;assert.equal(s.update(32,i).freezePlayer,true);i.confirm=false;
 for(let n=0;n<20;n++)s.update(32,i);assert.equal(s.phase,'player-action');assert.deepEqual(log,['request']);
 i.activationReady=true;s.update(32,i);assert.equal(s.delaySamples,15);for(let n=0;n<15;n++){const r=s.update(32,i);assert.equal(r.entry,undefined);}assert.equal(s.delaySamples,0);
 const entered=s.update(32,i);assert.equal(entered.entry,binding);assert.equal(s.phase,'script');i.contextToken=2;for(let n=0;n<10;n++){assert.equal(s.update(32,i).entry,undefined);}assert.deepEqual(log,['request','activate','enter']);
 i.contextToken=1;assert.equal(s.update(32,i).completed,true);assert.equal(s.cooldownTicks,3840);assert.equal(s.phase,'cooldown');
 for(let n=0;n<120;n++)assert.equal(s.update(32,i).prompt,false);assert.equal(s.cooldownTicks,0);assert.equal(s.update(32,i).prompt,true);assert.deepEqual(log,['request','activate','enter','complete']);
});
test('original NPC callback command12 reveals, waits for confirm, closes and genuinely returns to parent LIN',()=>{
 const {file,binding}=fixture(),dialogue=new DialogueHost(),i=input();let vm!:LinMachine;let finished=false;
 vm=new LinMachine(file,{work:new Int32Array(48),flags:new Uint32Array(64),scriptHost:true,host:{execute:(c)=>{if(c.opcode===0x702d)return {yield:false,nextOffset:binding.nextOffset};
  return dialogue.execute(c,vm);
 }}});assert.equal(vm.run().event.kind,'boundary');const parent=vm.pc;
 const controller=new ActorUseMachine(binding,{requestPlayerAction:()=>{},activated:()=>{},enterBorrowed:b=>{vm.enterBorrowed(b.entryOffset);return vm.contextDepth;},completed:()=>{finished=true;}});
 i.confirm=true;controller.update(32,i);i.confirm=false;i.activationReady=true;controller.update(32,i);for(let n=0;n<16;n++)controller.update(32,i);
 let confirmed=false,observedText=false;
 for(let frame=0;frame<120&&!finished;frame++){
  i.contextToken=vm.contextDepth;controller.update(32,i);
  const accept=dialogue.waiting&&!dialogue.revealing;if(accept){confirmed=true;assert.equal(vm.contextDepth,2);assert.equal(controller.phase,'script');}
  if(!dialogue.update(32,{advance:accept}).hold){const event=vm.run().event;assert.notEqual(event.kind,'blocked');}
  if(dialogue.textIndex===12){observedText=true;assert.equal(dialogue.fullText,file.texts[12]);}
 }
 assert.equal(observedText,true);assert.equal(confirmed,true);assert.equal(finished,true);assert.equal(vm.contextDepth,1);assert.equal(vm.pc,parent);assert.equal(dialogue.visible,false);assert.equal(controller.cooldownTicks,3840);
});
test('unavailable/busy/out-of-range actors never request or enter and malformed samples are rejected',()=>{
 const {binding}=fixture(),log:string[]=[],s=new ActorUseMachine(binding,{requestPlayerAction:()=>log.push('request'),activated:()=>log.push('activate'),enterBorrowed:()=>{log.push('enter');return 2;},completed:()=>log.push('complete')}),i=input();i.confirm=true;
 i.busy=true;s.update(32,i);i.busy=false;i.allowed=false;s.update(32,i);i.allowed=true;i.playerPosition=[100,0,0];s.update(32,i);assert.deepEqual(log,[]);assert.equal(s.phase,'idle');
 assert.throws(()=>s.update(-1,i),/Invalid/);assert.throws(()=>s.update(32,{...i,contextToken:NaN}),/Invalid/);assert.equal(s.phase,'idle');
});
