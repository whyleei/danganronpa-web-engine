import test from 'node:test';
import assert from 'node:assert/strict';
import {NativeActorBody,NativeActorModel,NativePoolActor} from '../../src/runtime/native-actor-pool.ts';
import type {NativeFloorSample,NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {nativePlanEnemyPursuit} from '../../src/runtime/native-enemy-pursuit.ts';

function worldActor(index:number,x:number,y:number){
 const actor=new NativePoolActor(index);
 actor.model=new NativeActorModel(index);
 actor.physics=new NativeActorBody(index);
 for(const point of [actor.model.position,actor.physics.position]){
  point[0]=x;point[1]=y;point[2]=.2;
 }
 actor.physics.maxDrop=2;
 return actor;
}

test('pursuit samples the canonical floor and turns away from a qualifying world actor',()=>{
 const enemy=worldActor(1,0,0),obstacle=worldActor(2,.75,0);
 enemy.characterId=23;
 obstacle.flags=0x80;
 obstacle.flags8=4;
 const queries:{mask:number;z:number}[]=[];
 const map={noFloor:1000,sampleFloor(_x:number,_y:number,z:number,mask:number,_reverse:boolean,out:NativeFloorSample){
  queries.push({mask,z});
  out.height=Math.fround(.2);
  return out;
 }} as NativeMapCollision;
 const floor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 const target:[number,number,number]=[5,0,.2];
 const clear=nativePlanEnemyPursuit(enemy,target,1,map,()=>[enemy],floor);
 const obstructed=nativePlanEnemyPursuit(enemy,target,1,map,()=>[enemy,obstacle],floor);
 const sampleCount=queries.length;
 const direct=nativePlanEnemyPursuit(enemy,target,3,map,()=>assert.fail('Direct path must not probe world actors'),floor,false);
 assert.deepEqual(direct,{goal:target,period:8});
 assert.equal(queries.length,sampleCount);
 assert.deepEqual(clear,{goal:[2.25,0,.2],period:1});
 assert.ok(obstructed.goal[1]<0);
 assert.ok(obstructed.period>clear.period);
 assert.ok(queries.some(({mask,z})=>mask===0x0b800000&&z===map.noFloor));
 assert.ok(queries.some(({mask,z})=>mask===0&&z===enemy.physics!.position[2]));
 assert.equal(enemy.model!.heading,0);
 assert.deepEqual([...enemy.model!.position],[0,0,Math.fround(.2)]);
 obstacle.flags8=1;
 assert.deepEqual(nativePlanEnemyPursuit(enemy,target,1,map,()=>[enemy,obstacle],floor),clear);
});
