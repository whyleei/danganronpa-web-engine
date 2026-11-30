import assert from 'node:assert/strict';
import test from 'node:test';
import {NativeActorBody,NativePoolActor} from '../../src/runtime/native-actor-pool.ts';
import {nativeCapsuleContacts} from '../../src/runtime/native-actor-bounds.ts';

function target(slot:number,flags:number,x:number){
 const actor=new NativePoolActor(slot);
 actor.serial=1;
 actor.flags=flags;
 actor.bytes[68]=1;
 actor.float(72,.5);
 actor.float(256,x);actor.float(268,x);actor.float(276,2);
 return actor;
}

test('combat contact uses canonical capsule storage and respects native include and exclude masks',()=>{
 const source=target(0,0x800,0),live=target(1,1,1),boundary=target(2,1,2);
 const excluded=target(3,0x21,.5),unmatched=target(4,2,.5),released=target(5,1,.5);
 released.serial=0;
 const pool=[source,live,boundary,excluded,unmatched,released];
 // In production a body or model supplies the coarse world position.
 for(const actor of pool){
  const {position}=actor.physics=new NativeActorBody(actor.poolIndex);
  position[0]=actor.f32(256);
 }
 const hits=[...nativeCapsuleContacts(pool,source,[0,0,1],[1,0,1],.5,0x801,0,32)];
 assert.deepEqual(hits.map(hit=>hit.actor),[live,boundary]);
 assert.deepEqual(hits[1].impact,[1.5,0,1]);
 assert.equal(live.stageFlags,0);
});
