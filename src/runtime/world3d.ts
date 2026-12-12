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

// 085350/11D140 put the ordinary world map in buckets 3, 4, 6 and 4096.
// The authored map packet types currently use passes 0, 2 and 3.
const mapBuckets={0:3,2:6,3:4096};
function drawBucket(instance:ModelInstance3D){
  if(instance.mapDraw)return mapBuckets[instance.mapDraw.pass];
  return instance.style?instance.blendedOrder?.bucket??Infinity:3;
}
const drawKind=(instance:ModelInstance3D)=>instance.mapDraw?0:instance.style?2:1;

/** Common runtime model ownership and render submission. Transforms are supplied
 * by recovered gameplay/pose adapters. Bone-specific attachment is not inferred.
 * A parent here denotes its supplied world transform (native full-matrix route).
 */
export class World3D {
  private instances=new Map<number,ModelInstance3D>();
  private geometryRefs=new Map<number,number>();
  private pipeline=new ModelPipeline();
  private readonly ready:ModelInstance3D[]=[];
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
  private clearPrepared(){this.ready.length=0;}
  private publish(pass:ModelPass){
    for(const id of pass.prepared){
      const instance=this.instances.get(id);
      if(instance)this.ready.push(instance);
    }
    // 124B00 visits ascending buckets. The map is enqueued after 1084C0's
    // models by 002B70, placing it at the head of any shared bucket.
    this.ready.sort((a,b)=>{
      const bucketA=drawBucket(a),bucketB=drawBucket(b);
      if(bucketA!==bucketB)return bucketA-bucketB;
      const kind=drawKind(a)-drawKind(b);
      if(kind)return kind;
      // Preserve 119900's translucent model head insertion and material order.
      return a.style&&b.style?(b.blendedOrder?.sequence??0)-(a.blendedOrder?.sequence??0):0;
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
    for(const instance of this.ready){
      const {geometry,world,presentationTransform,tint,texture,skin,mapDraw,style,lighting:light,materialUvOffsets,radialSurface}=instance;
      if(mapDraw){
        if(texture===undefined)throw new Error('Native map draw lost its texture');
        this.renderer.drawMap(mapDraw,geometry,world,tint,texture,mapUvOffsets);
        mapDraws++;
        continue;
      }
      const transform=presentationTransform??world;
      const nativeAlpha=style?.blend!=='one-one';
      this.renderer.draw(geometry,transform,tint,texture,skin,style,false,
        nativeAlpha?light:undefined,0,0,nativeAlpha?materialUvOffsets:undefined);
      if(skin)skinnedDraws++;
      if(!style&&radialSurface){
        this.renderer.drawRadialSurface(geometry,transform,radialSurface,skin);
        if(skin)skinnedDraws++;
      }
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
