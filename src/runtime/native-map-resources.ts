import {decodeBnmMap} from './bnm-map.ts';import {NativeMapCollision} from './native-map-collision.ts';
import type {NativeMapTextureName} from './native-map-table.ts';import type {NativeMapRequest} from './native-map-cache.ts';
import {decodeBnbBackground,type BnbBackground} from './bnb-map.ts';
export type NativeMapTexture<T>=NativeMapTextureName&{bankSlot:number;resource:T};
export type PreparedNativeMap<T>={id:number;source:Uint8Array;geometry:ReturnType<typeof decodeBnmMap>;collision:NativeMapCollision;textures:NativeMapTexture<T>[];overlay?:{background:BnbBackground;textures:Map<number,T>};overlayYaw?:number};
/** B7010's primary PSM9/texture preparation using existing geometry/collision
 * modules. Retains raw source for remaining native portal/material consumers.
 * Empty-map inheritance and full109F70 render representation are
 * explicit remaining dependencies, never substituted with white textures. */
export class NativeMapResources<T> {
 readonly textureBank:({key:string;resource:T}|undefined)[]=Array(128);private used=new Uint8Array(128);private busy=false;
 private backgroundTextures=new Map<string,T>();
 private loadBytes:(path:string)=>Promise<Uint8Array>;private loadTexture:(entry:NativeMapTextureName,bankSlot:number)=>Promise<T>;private noFloor:number;
 private releaseTexture?:(value:T)=>void;
 private loadBackgroundTexture?: (file:string)=>Promise<T>;
 constructor(loadBytes:(path:string)=>Promise<Uint8Array>,loadTexture:(entry:NativeMapTextureName,bankSlot:number)=>Promise<T>,noFloor:number,releaseTexture?:(value:T)=>void,loadBackgroundTexture?:(file:string)=>Promise<T>){if(typeof loadBytes!=='function'||typeof loadTexture!=='function'||!Number.isFinite(noFloor))throw Error('Native map byte/texture/no-floor owners required');this.loadBytes=loadBytes;this.loadTexture=loadTexture;this.noFloor=noFloor;this.releaseTexture=releaseTexture;this.loadBackgroundTexture=loadBackgroundTexture;}
 clearForGroup(){
  if(this.busy)throw Error('Native map textures still preparing during group reset');
  this.clearBank();
 }
 private clearBank(){
  if(this.releaseTexture)for(const resource of new Set([...this.textureBank.flatMap(t=>t?[t.resource]:[]),...this.backgroundTextures.values()]))this.releaseTexture(resource);
  this.used.fill(0);this.textureBank.fill(undefined);
  this.backgroundTextures.clear();
 }
 async prepare({record,initial,event,otherBuffer,preparedPrimary,current=()=>true}:NativeMapRequest<PreparedNativeMap<T>>):Promise<PreparedNativeMap<T>>{
  if(this.busy)throw Error('Native shared map texture preparation must be serialized');if(!record.geometry)throw Error('Native empty-map B4CA0 inheritance owner unavailable');this.busy=true;
  const added:number[]=[],addedBackground:string[]=[];
  try{
   if(preparedPrimary&&(preparedPrimary.id!==record.id||initial))throw Error('Native map primary snapshot does not match the prepared slot');
   const source=preparedPrimary?.source??await this.loadBytes('data/_map/'+record.geometry);
   if(!current())throw Error('Native map preparation cancelled');if(source.length>0x1fffff0)throw Error('Native map melt size over');
   const geometry=preparedPrimary?.geometry??decodeBnmMap(source,true),collision=preparedPrimary?.collision??new NativeMapCollision(source,this.noFloor);
   const textures:NativeMapTexture<T>[]=preparedPrimary?.textures??[];
   if(initial)this.clearBank();
   if(!preparedPrimary)for(const name of geometry.textureNames){let slot=initial?name.sourceSlot:this.textureBank.findIndex((v,i)=>this.used[i]&&v?.key===name.key);if(slot<0)slot=this.used.findIndex(v=>!v);if(slot<0)throw Error('Native128 map texture bank capacity exhausted');let resource=this.textureBank[slot]?.resource;
    if(!this.used[slot]||this.textureBank[slot]?.key!==name.key){resource=await this.loadTexture(name,slot);if(resource===undefined||resource===null)throw Error('Native map texture owner returned no resource');this.textureBank[slot]={key:name.key,resource};this.used[slot]=1;added.push(slot);if(!current())throw Error('Native map preparation cancelled');}
    textures.push({...name,bankSlot:slot,resource:resource!});
   }
   for(const [slot]of geometry.primitives)if(!textures.some(t=>t.sourceSlot===slot))throw Error('Native map draw has no prepared texture');
   // B4CA0 copies the opposite buffer's descriptor for an ordinary worker
   // load. The initial load and DSOMAP instead select MAPS64's own BNB.
   let overlay=initial||event?undefined:otherBuffer?.overlay;
   if((initial||event)&&record.overlay){
    if(!this.loadBackgroundTexture)throw Error('Native B69A0 background texture owner unavailable');
    const background=decodeBnbBackground(await this.loadBytes('data/_bg/'+record.overlay));
    if(!current())throw Error('Native map preparation cancelled');
    const backgroundTextures=new Map<number,T>();
    for(const [slot,file] of background.textures.entries()){
     if(!file)continue;
     let resource=this.backgroundTextures.get(file);
     if(resource===undefined){
      resource=await this.loadBackgroundTexture(file);
      if(resource===undefined||resource===null)throw Error('Native PSB7 texture owner returned no resource');
      this.backgroundTextures.set(file,resource);
      addedBackground.push(file);
      if(!current())throw Error('Native map preparation cancelled');
     }
     backgroundTextures.set(slot,resource);
    }
    overlay={background,textures:backgroundTextures};
   }
   const overlayYaw=initial||event?0:otherBuffer?.overlayYaw??0;
   return {id:record.id,source,geometry,collision,textures,overlay,overlayYaw};
  }catch(error){
   const discarded=new Set([...added.map(slot=>this.textureBank[slot]!.resource),...addedBackground.map(file=>this.backgroundTextures.get(file)!)]);
   for(const slot of added){this.textureBank[slot]=undefined;this.used[slot]=0;}
   for(const file of addedBackground)this.backgroundTextures.delete(file);
   for(const texture of discarded)
    if(!this.textureBank.some(entry=>entry?.resource===texture)&&![...this.backgroundTextures.values()].includes(texture))this.releaseTexture?.(texture);
   throw error;
  }finally{this.busy=false;}
 }
}
