import test from 'node:test';import assert from 'node:assert/strict';
import {clipNativeBodyAxis,type NativeContactBody,type NativeBodyContactState} from '../../src/runtime/native-body-contact.ts';
import {floorBody} from '../fixtures/native-collision.ts';
function body(x:number,y:number):NativeContactBody{return {...floorBody({position:[x,y,0]}),pendingMovement:[0,0,0],contact:null};}
const state=():NativeBodyContactState=>({flags:1,resultFlags:0,x:5,y:5,dx:2,dy:2,heading:0,bodyHeight:1,below:0});
test('four native directions clip distance, write contact identity and axis bits',()=>{
 for(const [axis,positive] of [[0,true],[0,false],[1,true],[1,false]] as const){const b=body(5,5),other=body(axis===0?(positive?7:3):5,axis===1?(positive?7:3):5),s=state();s.dx=axis===0?(positive?2:-2):0;s.dy=axis===1?(positive?2:-2):0;
  clipNativeBodyAxis(b,[b,other],s,axis,positive,.03,32);assert.equal(b.contact,other);assert.equal(s.resultFlags,axis?0x20:0x10);assert.ok(Math.abs((axis?s.dy:s.dx)-(positive?.999:-.999))<1e-6);
 }
});
test('native close-contact push accumulates pending XY without moving the other body',()=>{
 const b=body(5,5),o=body(6,5),s=state();s.dy=0;clipNativeBodyAxis(b,[b,o],s,0,true,Math.fround(.03),32);assert.equal(s.dx,0);assert.equal(o.pendingMovement[0],Math.fround(.03));assert.equal(o.position[0],6);
 o.pendingMovement[0]=0;o.flags|=0x40;clipNativeBodyAxis(b,[b,o],s,0,true,.03,32);assert.equal(o.pendingMovement[0],0);
});
test('vertical and cross flags suppress contact, without symmetric swept-axis guessing',()=>{
 const b=body(5,5),o=body(7,6.1),s=state();clipNativeBodyAxis(b,[b,o],s,0,true,.03,32);assert.equal(s.dx,2);assert.equal(b.contact,null);
 o.position=[7,5,1];clipNativeBodyAxis(b,[b,o],s,0,true,.03,32);assert.equal(b.contact,null);o.position[2]=0;s.flags|=0x8000;o.contactFlags|=0x8000;clipNativeBodyAxis(b,[b,o],s,0,true,.03,32);assert.equal(b.contact,null);
});
