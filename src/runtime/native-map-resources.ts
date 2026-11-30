import {decodeBnmMap} from './bnm-map.ts';import {NativeMapCollision} from './native-map-collision.ts';
import {nativeMapTextureNames,type NativeMapTextureName} from './native-map-table.ts';import type {NativeMapRequest} from './native-map-cache.ts';
export type NativeMapTexture<T>=NativeMapTextureName&{bankSlot:number;resource:T};
export type PreparedNativeMap<T>={id:number;source:Uint8Array;geometry:ReturnType<typeof decodeBnmMap>;collision:NativeMapCollision;textures:NativeMapTexture<T>[]};
/** B7010's primary PSM9/texture preparation using existing geometry/collision
 * modules. Retains raw source for remaining native portal/material consumers.
 * BNB overlay, empty-map inheritance and full109F70 render representation are
 * explicit remaining dependencies, never substituted with white textures. */
export class NativeMapResources<T> {
 readonly textureBank:({key:string;resource:T}|undefined)[]=Array(128);private used=new Uint8Array(128);private busy=false;
 private loadBytes:(path:string)=>Promise<Uint8Array>;private loadTexture:(entry:NativeMapTextureName,bankSlot:number)=>Promise<T>;private noFloor:number;
 private releaseTexture?:(value:T)=>void;
 constructor(loadBytes:(path:string)=>Promise<Uint8Array>,loadTexture:(entry:NativeMapTextureName,bankSlot:number)=>Promise<T>,noFloor:number,releaseTexture?:(value:T)=>void){if(typeof loadBytes!=='function'||typeof loadTexture!=='function'||!Number.isFinite(noFloor))throw Error('Native map byte/texture/no-floor owners required');this.loadBytes=loadBytes;this.loadTexture=loadTexture;this.noFloor=noFloor;this.releaseTexture=releaseTexture;}
 clearForGroup(){
  if(this.busy)throw Error('Native map textures still preparing during group reset');
  this.clearBank();
 }
 private clearBank(){
  if(this.releaseTexture)for(const resource of new Set(this.textureBank.flatMap(t=>t?[t.resource]:[])))this.releaseTexture(resource);
  this.used.fill(0);this.textureBank.fill(undefined);
 }
 async prepare({record,initial}:NativeMapRequest):Promise<PreparedNativeMap<T>>{
  if(this.busy)throw Error('Native shared map texture preparation must be serialized');if(!record.geometry)throw Error('Native empty-map B4CA0 inheritance owner unavailable');if(record.overlay)throw Error('Native BNB overlay/inheritance owner unavailable');this.busy=true;
  try{const source=await this.loadBytes('data/_map/'+record.geometry);if(source.length>0x1fffff0)throw Error('Native map melt size over');const names=nativeMapTextureNames(source),geometry=decodeBnmMap(source,true),collision=new NativeMapCollision(source,this.noFloor),textures:NativeMapTexture<T>[]=[];
   if(initial)this.clearBank();
   for(const name of names){let slot=initial?name.sourceSlot:this.textureBank.findIndex((v,i)=>this.used[i]&&v?.key===name.key);if(slot<0)slot=this.used.findIndex(v=>!v);if(slot<0)throw Error('Native128 map texture bank capacity exhausted');let resource=this.textureBank[slot]?.resource;
    if(!this.used[slot]||this.textureBank[slot]?.key!==name.key){resource=await this.loadTexture(name,slot);if(resource===undefined||resource===null)throw Error('Native map texture owner returned no resource');this.textureBank[slot]={key:name.key,resource};this.used[slot]=1;}
    textures.push({...name,bankSlot:slot,resource:resource!});
   }
   // This port renderer supports the primary layer and requires an actual
   // binding for every draw. Other native render passes remain a consumer gate.
   for(const [slot]of geometry.primitives)if(!textures.some(t=>t.sourceSlot===slot))throw Error('Native map draw has no prepared texture');
   return {id:record.id,source,geometry,collision,textures};
  }finally{this.busy=false;}
 }
}
