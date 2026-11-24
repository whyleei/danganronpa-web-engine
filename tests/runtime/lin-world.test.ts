import test from 'node:test';import assert from 'node:assert/strict';
import {decodeLin}from'../../src/formats/lin.ts';import{LinMachine}from'../../src/runtime/lin-machine.ts';import{LinWorldHost}from'../../src/runtime/lin-world-host.ts';import{NativeEventFile,NativeSceneTables}from'../../src/runtime/scene-data.ts';import{syntheticLin,command as op}from'../fixtures/lin.ts';
const initial=()=>({work:new Int32Array(48),flags:new Uint32Array(64)});
test('native switch selects matching/default cases without executing skipped effects',()=>{
 const code=[...op(0x7036,0,4),...op(0x701b,0,5),...op(0x7037,0,102),...op(0x701a,6,0,0,7),...op(0x7011),...op(0x7037,255,255),...op(0x701a,6,0,0,8),...op(0x7011),...op(0x7018,0,5),...op(0x701a,7,0,0,9),...op(0x7025)];
 for(const [value,expected]of[[102,7],[99,8]]){const state=initial();state.work[4]=value;const vm=new LinMachine(decodeLin(syntheticLin(code)),state);assert.equal(vm.run().event.kind,'yield');assert.equal(vm.run().event.kind,'yield');assert.equal(vm.run().event.kind,'boundary');assert.equal(vm.work[6],expected);assert.equal(vm.work[7],9);}
});
test('world resource barrier holds PC and runs preparation/commit exactly once',async()=>{
 const tables={map:(id:number)=>({id,file:'map.bnm',group:1,name:'map'})} as NativeSceneTables;
 let resolve!:()=>void,calls=0;const gate=new Promise<void>(r=>resolve=r),host=new LinWorldHost(tables,{loadBytes:async()=>new Uint8Array(),map:async()=>{calls++;await gate;},player:async()=>{},characters:async()=>{},fade:()=>{}},new Uint8Array(0x32768),0);
 const vm=new LinMachine(decodeLin(syntheticLin([...op(0x7021,0,99,2),...op(0x7011)])),{...initial(),host,scriptHost:true}),pc=vm.pc;
 assert.equal(vm.step().kind,'yield');await Promise.resolve();assert.equal(vm.pc,pc);assert.equal(vm.step().kind,'yield');assert.equal(calls,1);resolve();await host.settled();assert.equal(vm.step().kind,'yield');assert.equal(host.mapId,99);assert.equal(host.trace.length,1);assert.equal(vm.step().kind,'return');
});
test('failed world preparation remains stopped at source instruction',async()=>{
 const tables={map:(id:number)=>({id,file:'map.bnm',group:1,name:'map'})} as NativeSceneTables,host=new LinWorldHost(tables,{loadBytes:async()=>new Uint8Array(),map:async()=>{throw new Error('asset failed');},player:async()=>{},characters:async()=>{},fade:()=>{}},new Uint8Array(0x32768),0),vm=new LinMachine(decodeLin(syntheticLin(op(0x7021,0,99,2))),{...initial(),host});const pc=vm.pc;vm.step();await host.settled();assert.equal(vm.step().kind,'blocked');assert.equal(vm.pc,pc);assert.equal(host.mapId,undefined);assert.equal(host.trace.length,0);
});
test('borrowed switch context restores parent event slots after child return',async()=>{
 const empty=Buffer.alloc(268);empty.write('EvtMake ver 0.1');const reads:string[]=[];
 const tables={event:(id:number)=>({id,file:`event${id}.ev8`,flags:0})} as NativeSceneTables;
 const host=new LinWorldHost(tables,{loadBytes:async name=>{reads.push(name);return empty;},map:async()=>{},player:async()=>{},characters:async()=>{},fade:()=>{}},new Uint8Array(0x32768),0);
 const code=[...op(0x7022,0,1),...op(0x7036,0,4),...op(0x701b,0,5),...op(0x7037,0,1),...op(0x7022,0,2),...op(0x7011),...op(0x7018,0,5),...op(0x7022,0,2),...op(0x7025)],state=initial();state.work[4]=1;
 const vm=new LinMachine(decodeLin(syntheticLin(code)),{...state,host});let event;
 for(let n=0;n<30;n++){event=vm.run().event;if(event.kind==='boundary'||event.kind==='blocked')break;await host.settled();}
 assert.equal(event?.kind,'boundary');assert.deepEqual(reads,['data/_evt/event1.ev8','data/_evt/event2.ev8','data/_evt/event2.ev8']);
});
function placementFixture(){const b=Buffer.alloc(308+16+80+24+2560),chunk=308,at=chunk+16,data=at+24+16;b.write('EvtMake ver 0.1');b.writeUInt32LE(1,264);b.write('OBJTYP_POST_PLY',268);b.writeUInt32LE(chunk,300);b.writeUInt32LE(b.length-chunk,304);b.writeUInt32LE(b.length-at,chunk);b.writeUInt32LE(1,chunk+4);b.writeUInt32LE(16,chunk+8);b.writeUInt32LE(0xc0010000,at);b.writeUInt32LE(2,at+20);b.writeUInt32LE(0,at+24);b.writeUInt32LE(80,at+28);b.writeUInt32LE(80,at+32);b.writeUInt32LE(2480,at+36);b.writeUInt16LE(50,data+8);b.writeUInt16LE(1,data+10);b.writeFloatLE(-12.25,data+80);b.writeFloatLE(7,data+84);return b;}
test('EV8 fields use declared chunks and zero-fill absent native sections',()=>{const data=placementFixture(),p=new NativeEventFile(data).placements()[0];assert.equal(p.group,50);assert.equal(p.id,1);assert.deepEqual(p.position,[-12.25,7,0]);assert.equal(p.name,'');assert.equal(p.data.length,2604);assert.throws(()=>new NativeEventFile(data.subarray(0,data.length-1)),/outside/);const bad=Buffer.from(data);bad.writeUInt32LE(0xffffff00,308+16+32);assert.throws(()=>new NativeEventFile(bad).placements(),/outside record/);});
