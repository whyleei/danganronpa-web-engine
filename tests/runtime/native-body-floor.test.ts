import test from 'node:test';import assert from 'node:assert/strict';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativeBodyFloorProbe,createNativeBodyFloorState,nativeBodyHalfExtents} from '../../src/runtime/native-body-floor.ts';
import {collisionFixture,floorBody,square} from '../fixtures/native-collision.ts';
test('body footprint snaps at native sector boundaries and uses actual padding flag',()=>{
 const b=floorBody({halfX:2,halfY:1});assert.deepEqual(nativeBodyHalfExtents(b),[1,2]);b.heading=Math.fround(Math.PI/2);assert.deepEqual(nativeBodyHalfExtents(b),[2,1]);
 assert.equal(createNativeBodyFloorState(b,.25).halfX,2);b.flags|=0x800;assert.equal(createNativeBodyFloorState(b,.25).halfX,2.25);
});
test('four-corner floor preserves native mask reductions and blocks partial ledges',()=>{
 const map=new NativeMapCollision(collisionFixture([{...square(0,0,0,5,10),mask:1,surface:2},{...square(0,5,0,10,10),mask:4,surface:6}]),1000),probe=new NativeBodyFloorProbe(map,0),b=floorBody(),s=createNativeBodyFloorState(b,0);
 assert.equal(probe.sample(b,[b],5,5,s),true);assert.equal(s.height,0);assert.equal(s.mask,5);assert.equal(s.andMask,0);assert.equal(s.surface,6);assert.equal(s.andSurface,2);
 assert.equal(probe.sample(b,[b],9.75,5,s),false);assert.equal(s.height,1000);assert.equal(s.minimum,0);
});
test('floor support surface failure propagates result bit100 and native noFloor-.001',()=>{
 const probe=new NativeBodyFloorProbe(new NativeMapCollision(collisionFixture([{...square(0),surface:2}]),1000),0),b=floorBody({supportMask:4}),s=createNativeBodyFloorState(b,0);
 assert.equal(probe.sample(b,[b],5,5,s),false);assert.equal(s.height,Math.fround(1000-Math.fround(.001)));assert.ok(s.resultFlags&0x100);
 b.flags|=2;const point=createNativeBodyFloorState(b,0);assert.equal(probe.sample(b,[b],5,5,point),false);assert.equal(point.height,0);assert.ok(point.resultFlags&0x100);
});
test('body platforms preserve first identity, below offsets and cross-flag exclusions',()=>{
 const probe=new NativeBodyFloorProbe(new NativeMapCollision(collisionFixture([square(-5)]),1000),0),b=floorBody({position:[5,5,2]}),a=floorBody({position:[5,5,0],height:1.5,below:.5}),c=floorBody({position:[5,5,0],height:1.5,below:.5}),s=createNativeBodyFloorState(b,0);
 assert.equal(probe.sample(b,[b,a,c],5,5,s),true);assert.equal(s.height,1);assert.equal(s.minimum,-5);assert.equal(s.support,a);
 a.flags=0x8000;b.contactFlags=0x8000;probe.sample(b,[b,a,c],5,5,s);assert.equal(s.support,c);
 b.flags|=0x10;const disabled=createNativeBodyFloorState(b,0);probe.sample(b,[b,a,c],5,5,disabled);assert.equal(disabled.height,-5);assert.equal(disabled.support,null);
});
test('skip-all fast path keeps native ground and previous corner scratch',()=>{
 const probe=new NativeBodyFloorProbe(new NativeMapCollision(collisionFixture([square(0)]),1000),0),b=floorBody({groundHeight:7}),s=createNativeBodyFloorState(b,0);s.skipCorners=15;s.maximum=42;s.corners.fill(8);
 assert.equal(probe.sample(b,[],5,5,s),true);assert.equal(s.height,7);assert.equal(s.maximum,42);assert.deepEqual([...s.corners],[8,8,8,8]);assert.equal(s.polygon,-1);
});
test('edge sampling detects a narrow raised strip missed by four corners',()=>{
 const map=new NativeMapCollision(collisionFixture([square(2,4.9,0,5.1,10),square(0)]),1000),b=floorBody({position:[5,5,0],halfX:1,halfY:1}),s=createNativeBodyFloorState(b,0),probe=new NativeBodyFloorProbe(map,0);
 probe.sample(b,[],5,5,s);assert.equal(s.height,0);probe.edgeSpacing=1;probe.sample(b,[],5,5,s);assert.equal(s.height,2);
});
test('placement rebind uses raw samples and span rejection instead of F96A0 coercion',()=>{
 const probe=new NativeBodyFloorProbe(new NativeMapCollision(collisionFixture([{...square(0),surface:2}]),1000),0),b={...floorBody({supportMask:4}),maxDrop:10},s=createNativeBodyFloorState(b,0);
 probe.placement(b,[],5,5,s);assert.equal(s.height,1000);assert.equal(s.minimum,0);assert.equal(s.andSurface,2);
 b.supportMask=0;s.supportMask=0;probe.placement(b,[],9.75,5,s);assert.equal(s.height,1000);assert.equal(s.minimum,0);
});
