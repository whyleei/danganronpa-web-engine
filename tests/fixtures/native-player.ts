import {NativeActorPool,NativePoolActor} from '../../src/runtime/native-actor-pool.ts';
import {NativeCharacterResources,type PreparedCharacterModel} from '../../src/runtime/native-character-preload.ts';
import {NativeActorPlacement} from '../../src/runtime/native-actor-placement.ts';
import {NativePlayerCreation} from '../../src/runtime/native-player-creation.ts';
import type {NativePlayerOwners} from '../../src/runtime/native-scene-lifecycle.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {collisionFixture,square} from './native-collision.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
export function createNativePlayerFixture(enterState1:(a:NativePoolActor)=>void=()=>{throw Error('Native060180 player state entry owner unavailable');}){
 const pchr=new Uint8Array(128+224*10),v=new DataView(pchr.buffer);v.setBigUint64(24,128n,true);v.setUint32(32,10,true);
 const resources=new NativeCharacterResources(pchr,new Uint8Array(128),{settingsByte:0,worldFlags:0,flag:()=>0,work22:()=>0},async()=>{throw Error('Unexpected IO');},async()=>{throw Error('Unexpected texture IO');},async()=>false,()=>{});
 for(let id=1;id<10;id++){const at=128+224*id;v.setUint32(at+128,8193,true);v.setUint32(at+132,0x4000,true);v.setInt16(at+138,250,true);v.setInt16(at+140,350,true);v.setUint16(at+144,0x24,true);v.setUint16(at+146,3,true);
  const source=new Uint8Array(160);new DataView(source.buffer).setUint32(0,0x61435350,true);source[4]=2;
  // Explicit decoder-independent resident recipe fixture; actual CPK test uses the real decoder.
  resources.models.set(id,{id,source,model:{} as PreparedCharacterModel<never>['model'],textures:[],flags:2,references:1});}
 const chars=new Uint8Array(128+72*2),cv=new DataView(chars.buffer);cv.setBigUint64(24,128n,true);cv.setUint32(32,2,true);const row=200;for(const [at,n]of [[0,1],[4,5],[6,2],[8,8],[10,7],[12,3],[14,8],[16,6],[18,4],[20,8],[22,31],[24,58],[26,1]])cv.setInt16(row+at,n,true);
 const players:NativePlayerOwners={player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0};let factory:NativePlayerCreation<never>;const pool=new NativeActorPool(resources,players,{worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:a=>factory.releaseAttachments(a as NativePoolActor)}),map=new NativeMapCollision(collisionFixture([square(0)]),1000),placement=new NativeActorPlacement(()=>map,()=>0,()=>0);const updates:NativePoolActor[]=[];
 factory=new NativePlayerCreation(chars,pool,placement,{worldFlags:()=>0,initialPosition:()=>[5,5,1],modelVisibility:()=>1,preload:async()=>{throw Error('Unexpected preload');},work22:()=>0,special81:()=>{throw Error('Unexpected81');},update:a=>{updates.push(a as NativePoolActor);},enterState1,motionBanks:()=>{throw Error('Native022C80 owner unavailable');},camera:()=>{throw Error('Native060F80 owner unavailable');}});
 const game=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)).game;game.nativeBoot.playerModelId=1;return {pool,resources,players,chars,pchr,placement,factory,updates,game};
}
