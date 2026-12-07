import { ModelPipeline, type ModelPass } from './model-pipeline.ts';
import { identityMatrix, multiplyAffine, requireMatrix } from './model-transform.ts';
import type { Geometry3D, MapDrawState, MapFog, NativeModelDrawStyle, NativeModelLight, NativeRadialSurface, NativeSceneLight, Renderer3D, SkinPose } from './renderer3d.ts';
export type ModelInstance3D = {
  id:number; geometry:number; flags:number; parent?:number;
  local:Float32Array; world:Float32Array; tint:readonly number[];
  presentationTransform?:Float32Array;
  texture?:number;
  skin?:SkinPose;
  mapDraw?:MapDrawState;
  style?:NativeModelDrawStyle;
  blendedOrder?:{bucket:number;sequence:number};
  lighting?:NativeModelLight;
  radialSurface?:NativeRadialSurface;
  materialUvOffsets?:Float32Array;
};
/** Common runtime model ownership and render submission. Transforms are supplied
 * by recovered gameplay/pose adapters. Bone-specific attachment is not inferred.
 * A parent here denotes its supplied world transform (native full-matrix route).
 */
export class World3D {
  private instances=new Map<number,ModelInstance3D>();
  private geometryRefs=new Map<number,number>();
  private pipeline=new ModelPipeline();
  private ready:number[]=[];
  private readonly blended:ModelInstance3D[]=[];
  private readonly emptyReady:number[]=[];
  private readonly reusablePass:ModelPass={prepared:[],unresolved:[]};
  readonly renderer:Renderer3D;
  constructor(renderer:Renderer3D){this.renderer=renderer;}
  upload(data:Geometry3D):number{const id=this.renderer.upload(data);this.geometryRefs.set(id,0);return id;}
  add(id:number,geometry:number,local:Float32Array,options:{parent?:number;flags?:number;tint?:readonly number[]}={}):ModelInstance3D{
    requireMatrix(local);
    if(this.instances.has(id)||!this.geometryRefs.has(geometry)||options.parent===id)throw new Error('Invalid world model');
    const tint=options.tint??[1,.38,.66,1];if(tint.length!==4||tint.some(n=>!Number.isFinite(n)))throw new Error('Invalid model tint');
    const instance:ModelInstance3D={id,geometry,flags:options.flags??0,parent:options.parent,local:new Float32Array(local),world:identityMatrix(),tint:[...tint]};
    this.pipeline.add({id,get flags(){return instance.flags;},get parent(){return instance.parent;},prepare:()=>{
      if(instance.parent===undefined)instance.world.set(instance.local);
      else {const parent=this.instances.get(instance.parent);if(!parent)throw new Error('Unmapped parent model');multiplyAffine(instance.local,parent.world,instance.world);}
    }});
    this.instances.set(id,instance);this.geometryRefs.set(geometry,this.geometryRefs.get(geometry)!+1);this.clearPrepared();return instance;
  }
  prepare(mainFlags=0):ModelPass{this.clearPrepared();return this.publish(this.pipeline.prepare(mainFlags));}
  /** Hot render-loop route. The returned pass is reused by the next call;
   * callers retaining a snapshot should continue to use prepare(). */
  prepareReusable(mainFlags=0):ModelPass{this.clearPrepared();return this.publish(this.pipeline.prepareInto(mainFlags,this.reusablePass));}
  private clearPrepared(){this.ready=this.emptyReady;this.blended.length=0;}
  private publish(pass:ModelPass){
    this.ready=pass.prepared;
    for(const id of this.ready){
      const instance=this.instances.get(id);
      if(instance?.style&&!instance.mapDraw)this.blended.push(instance);
    }
    // 122BC0 walks buckets in ascending order. 119900 links the latest
    // model at the bucket head but draws its material packets in file order.
    this.blended.sort((a,b)=>{
      const first=a.blendedOrder,second=b.blendedOrder;
      if(first&&second)return first.bucket-second.bucket||second.sequence-first.sequence;
      return Number(!first)-Number(!second);
    });
    return pass;
  }
  render(viewProjection:Float32Array,clear?:readonly number[],background?:{
    transform:Float32Array;
    packets:readonly {geometry:number;texture:number}[];
  },fog?:MapFog,lighting?:NativeSceneLight,mapUvOffsets?:Float32Array,beforeModels?:()=>void){
    let mapDraws=0,skinnedDraws=0;
    this.renderer.begin(viewProjection,clear,fog,lighting);
    if(background)for(const packet of background.packets){
      this.renderer.drawMapBackground(packet.geometry,background.transform,packet.texture);
      mapDraws++;
    }
    beforeModels?.();
    for(const id of this.ready){
      const instance=this.instances.get(id);
      if(!instance)continue;
      const {geometry,world,tint,texture,skin,mapDraw,style}=instance;
      if(!mapDraw){
        if(style)continue;
        this.renderer.draw(geometry,instance.presentationTransform??world,tint,texture,skin,undefined,false,instance.lighting,0,0,instance.materialUvOffsets);
        if(skin)skinnedDraws++;
        if(instance.radialSurface){
          this.renderer.drawRadialSurface(geometry,instance.presentationTransform??world,instance.radialSurface,skin);
          if(skin)skinnedDraws++;
        }
        continue;
      }
      if(texture===undefined)throw Error('Native map draw lost its texture');
      this.renderer.drawMap(mapDraw,geometry,world,tint,texture,mapUvOffsets);
      mapDraws++;
    }
    for(const {geometry,world,presentationTransform,tint,texture,skin,style,materialUvOffsets,lighting} of this.blended){
      const nativeAlpha=style?.blend!=='one-one';
      this.renderer.draw(geometry,presentationTransform??world,tint,texture,skin,style,false,
        nativeAlpha?lighting:undefined,0,0,nativeAlpha?materialUvOffsets:undefined);
      if(skin)skinnedDraws++;
    }
    return {mapDraws,skinnedDraws};
  }
  remove(id:number):void{
    const instance=this.instances.get(id);if(!instance)return;
    // Parent lifetime is explicit; silently leaving attached models is invalid.
    for(const i of this.instances.values())if(i.parent===id)throw new Error('Remove attached children before parent');
    this.pipeline.remove(id);this.instances.delete(id);this.geometryRefs.set(instance.geometry,this.geometryRefs.get(instance.geometry)!-1);this.clearPrepared();
  }
  releaseGeometry(id:number):void{const refs=this.geometryRefs.get(id);if(refs===undefined)return;if(refs)throw new Error('Geometry still referenced');this.renderer.release(id);this.geometryRefs.delete(id);}
  dispose():void{this.instances.clear();this.clearPrepared();this.pipeline=new ModelPipeline();for(const id of this.geometryRefs.keys())this.renderer.release(id);this.geometryRefs.clear();}
}
