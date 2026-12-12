import { identityMatrix,requireMatrix } from './model-transform.ts';
import type {NativeUiQuadWork,NativeUiSolidWork} from './native-ui-resource.ts';
import {nativeParticleBatches,NATIVE_PARTICLE_CAPACITY,type NativeParticleSprite} from './native-bpe-runtime.ts';
import type {NativeTowerBeam} from './native-tower-challenge.ts';
import type {NativeSweepRibbon} from './native-big-bang-combat.ts';
import type {NativeShadowCaster} from './native-model-pose.ts';
import type {ModelPrimitive} from './bnc-model.ts';
export type SkinPose={matrices:Float32Array;offsets:Float32Array};
export type Geometry3D={positions:Float32Array;indices:Uint16Array|Uint32Array;uvs?:Float32Array;uvTracks?:Float32Array;colors?:Float32Array;normals?:Float32Array;skin?:{positions:Float32Array;normals?:Float32Array;boneIndices:Float32Array;weights:Float32Array}};
export type MapDrawState={
  pass:0|2|3;blend:'replace'|'alpha'|'additive';depthWrite:boolean;track:number;
  twoSided:boolean;fogged:boolean;lit?:boolean;
};
export type MapFog={color:readonly [number,number,number,number];offset:number;slope:number};
export type LightRgb=readonly [number,number,number];
type LightBank={diffuse:LightRgb;ambient:LightRgb};
export type NativeSceneLight={direction:LightRgb;main:LightBank;alternate:LightBank};
export type NativeModelLight={bank:1|2;extra:LightRgb;fogged:boolean};
const nativeMapLight:NativeModelLight={bank:1,extra:[0,0,0],fogged:false};
export type NativeModelDrawStyle=
  | {blend:'one-one';uvOffset:readonly [number,number]}
  | {blend:'source-alpha-additive'|'alpha';depthWrite:boolean;uvOffset?:readonly [number,number]};
export type NativeRadialSurface={center:readonly [number,number,number];offset:number;color:readonly [number,number,number,number];bands?:readonly [number,number]};
type GpuMesh={vao:WebGLVertexArrayObject;vertices:WebGLBuffer;elements:WebGLBuffer;count:number;type:number};
type ShadowTarget={framebuffer:WebGLFramebuffer;color:WebGLTexture;depth:WebGLRenderbuffer};
const shadowSize=1024;
// Native R16_FLOAT clears to 10000 (half-float 0x70E2).
const shadowClear=new Float32Array([0xe2/255,0x70/255,0,1]);
type RendererUiQuad=Pick<NativeUiQuadWork<unknown>,'positions'|'uvs'|'color'|'blend'>&{texture?:number;bucket?:number};
/** Browser backend. Native D3D calls are replaced here; original material shaders
 * are partially reconstructed with base texture/color, fog and weighted skin lighting.
 */
export class Renderer3D {
  readonly gl:WebGL2RenderingContext;
  private program:WebGLProgram;
  private meshes=new Map<number,GpuMesh>();
  private nextId=1;
  private textures=new Map<number,WebGLTexture>();
  private texturePins=new Map<number,number>();
  private retiredTextures=new Set<number>();
  get textureCount():number{return this.textures.size;}
  private submittedDraws=0;
  get drawCount():number{return this.submittedDraws;}
  private textured:WebGLUniformLocation;private sampler:WebGLUniformLocation;
  private uvOffset:WebGLUniformLocation;
  private uvX=0;private uvY=0;
  private modelUvOffsets:WebGLUniformLocation;
  private readonly zeroUvOffsets=new Float32Array(16);
  private uploadedUvOffsets?:Float32Array;
  private skinned:WebGLUniformLocation;private bones:WebGLUniformLocation;private offsets:WebGLUniformLocation;
  private model:WebGLUniformLocation;private vp:WebGLUniformLocation;private color:WebGLUniformLocation;private preserveZeroAlpha:WebGLUniformLocation;
  private mapFogColor:WebGLUniformLocation;private mapFogDepth:WebGLUniformLocation;private mapFogEnabled:WebGLUniformLocation;
  private modelFogClamp:WebGLUniformLocation;
  private frameHasFog=false;private drawingFog=false;private clampingModelFog=false;
  private readonly lighting:{bank:WebGLUniformLocation;direction:WebGLUniformLocation;mainDiffuse:WebGLUniformLocation;mainAmbient:WebGLUniformLocation;alternateDiffuse:WebGLUniformLocation;alternateAmbient:WebGLUniformLocation;extra:WebGLUniformLocation};
  private frameHasModelLight=false;private drawingLightBank=0;
  private uiMesh?:number;
  private uiVertices?:Float32Array;
  private particleMesh?:{id:number;vertices:Float32Array};
  private readonly particleTransform=identityMatrix();
  private readonly viewProjection=identityMatrix();
  private readonly shadowStage:WebGLUniformLocation;private readonly shadowProjection:WebGLUniformLocation;
  private readonly shadowSampler:WebGLUniformLocation;
  private readonly radialSurface:WebGLUniformLocation;
  private readonly radialEnabled:WebGLUniformLocation;
  private readonly radialBands:WebGLUniformLocation;
  private readonly screenDistortion:WebGLUniformLocation;
  private readonly screenDistortionCenter:WebGLUniformLocation;
  private shadowTarget?:ShadowTarget;
  private shadowReady=false;
  private readonly shadowMeshes=new Map<ModelPrimitive,number>();
  constructor(gl:WebGL2RenderingContext){
    this.gl=gl;
    const compile=(kind:number,source:string)=>{const s=gl.createShader(kind);if(!s)throw new Error('Shader allocation failed');gl.shaderSource(s,source);gl.compileShader(s);if(!gl.getShaderParameter(s,gl.COMPILE_STATUS)){const e=gl.getShaderInfoLog(s);gl.deleteShader(s);throw new Error(e??'Shader compilation failed');}return s;};
    const vs=compile(gl.VERTEX_SHADER,`#version 300 es
      layout(location=0) in vec3 position;layout(location=1) in vec2 uv;layout(location=2) in vec4 vertexColor;
      out vec2 texcoord;out vec4 vcolor;out float fogDepth;out vec3 lightNormal;out vec3 shadowPoint;
      layout(location=3) in vec4 boneIndex;layout(location=4) in vec4 weight;layout(location=5) in vec3 normal;
      layout(location=6) in float uvTrack;
      uniform bool skinned;uniform mat4 bones[16];uniform vec3 offsets[16];
      uniform mat4 model;uniform mat4 viewProjection;uniform vec2 uvOffset;uniform vec2 modelUvOffsets[8];uniform vec2 mapFogDepth;
      uniform bool modelFogClamp;
      uniform highp int modelLightBank;
      uniform highp int shadowStage;uniform mat4 shadowProjection;
      uniform bool radialEnabled;uniform vec4 radialSurface;
      uniform vec2 radialBands;
      void main(){
        vec4 p=vec4(position,1.0);vec3 n=normal;
        if(skinned){
          ivec4 bi=ivec4(boneIndex);p=vec4(0.0);n=vec3(0.0);
          for(int j=0;j<4;j++)if(weight[j]>0.0){
            vec3 local=position;
            if(j>0)local=(position+offsets[bi.x])-offsets[bi[j]];
            p+=weight[j]*(bones[bi[j]]*vec4(local,1.0));
            if(modelLightBank!=0)n+=weight[j]*(mat3(bones[bi[j]])*normal);
          }
        }
        lightNormal=vec3(0.0);
        if(modelLightBank!=0){
          n=mat3(model)*n;
          if(dot(n,n)>0.0)lightNormal=normalize(n);
        }
        vec4 world=model*p;
        if(shadowStage!=0){
          vec4 lightClip=shadowProjection*world;
          shadowPoint=lightClip.xyz;
          if(shadowStage==1){
            gl_Position=vec4(lightClip.xy,2.0*lightClip.z-lightClip.w,lightClip.w);
            return;
          }
        }
        gl_Position=viewProjection*world;texcoord=uv+uvOffset;
        if(uvTrack!=0.0)texcoord+=modelUvOffsets[int(uvTrack)];
        vcolor=vertexColor;
        if(radialEnabled){
          float period=radialBands.x+radialBands.y;
          float cycle=fract((distance(world.xyz,radialSurface.xyz)-radialSurface.w)/period);
          float crest=clamp((cycle-radialBands.x/period)/(radialBands.y/period),0.0,1.0);
          vcolor*=1.0-abs(2.0*crest-1.0);
        }
        fogDepth=mapFogDepth.x+mapFogDepth.y*gl_Position.w;
        if(modelFogClamp)fogDepth=clamp(fogDepth,0.0,1.0);
      }`);
    let fs:WebGLShader|undefined;const p=gl.createProgram();
    if(!p){gl.deleteShader(vs);throw new Error('Program allocation failed');}
    try{fs=compile(gl.FRAGMENT_SHADER,`#version 300 es
      precision highp float;uniform vec4 tint;uniform bool textured;uniform bool preserveZeroAlpha;uniform bool mapFogEnabled;uniform vec4 mapFogColor;uniform sampler2D baseTexture;in vec2 texcoord;in vec4 vcolor;in float fogDepth;in vec3 lightNormal;out vec4 color;
      precision highp int;
      uniform highp int modelLightBank;uniform highp int shadowStage;
      uniform highp sampler2D shadowTex;in vec3 shadowPoint;
      uniform vec3 lightDirection,mainDiffuse,mainAmbient,alternateDiffuse,alternateAmbient,extraAmbient;
      uniform vec3 screenDistortion;
      uniform vec2 screenDistortionCenter;
      void main(){
        if(shadowStage==1){
          uint bits=packHalf2x16(vec2(shadowPoint.z,0.0));
          color=vec4(float(bits&255u),float((bits>>8u)&255u),0.0,255.0)/255.0;
          return;
        }
        if(screenDistortion.z>0.0){
          vec2 stepUv=(screenDistortionCenter-texcoord)*screenDistortion.xy;
          vec3 samples=vec3(0.0);
          for(int i=0;i<int(screenDistortion.z);i++)samples+=texture(baseTexture,texcoord+float(i)*stepUv).rgb;
          color=vec4(samples/screenDistortion.z,tint.a);
          return;
        }
        color=tint*vcolor*(textured?texture(baseTexture,texcoord):vec4(1.0));if(!preserveZeroAlpha&&color.a<0.0039)discard;
        if(modelLightBank!=0){
          float incidence=max(dot(lightNormal,lightDirection),0.0);
          if(shadowStage==2){
            vec2 coord=shadowPoint.xy*0.5+0.5;
            if(all(greaterThanEqual(coord,vec2(0.0)))&&all(lessThan(coord,vec2(1.0)))){
              uvec2 sampleBytes=uvec2(round(texture(shadowTex,coord).rg*255.0));
              float depth=unpackHalf2x16(sampleBytes.x|(sampleBytes.y<<8u)).x;
              incidence*=step(shadowPoint.z,depth);
            }
          }
          color.rgb*=extraAmbient+(modelLightBank==1?mainAmbient+incidence*mainDiffuse:alternateAmbient+incidence*alternateDiffuse);
        }
        if(mapFogEnabled)color.rgb=mix(color.rgb,mapFogColor.rgb,(1.0-clamp(fogDepth,0.0,1.0))*mapFogColor.a);}`);gl.attachShader(p,vs);gl.attachShader(p,fs);gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw new Error(gl.getProgramInfoLog(p)??'Program link failed');}
    catch(e){gl.deleteProgram(p);throw e;}finally{gl.deleteShader(vs);if(fs)gl.deleteShader(fs);}
    this.program=p;
    const uniform=(name:string)=>{const u=gl.getUniformLocation(p,name);if(u===null)throw new Error(`Missing uniform ${name}`);return u;};
    this.model=uniform('model');this.vp=uniform('viewProjection');this.color=uniform('tint');
    this.preserveZeroAlpha=uniform('preserveZeroAlpha');
    this.screenDistortion=uniform('screenDistortion');this.screenDistortionCenter=uniform('screenDistortionCenter');
    this.mapFogColor=uniform('mapFogColor');this.mapFogDepth=uniform('mapFogDepth');this.mapFogEnabled=uniform('mapFogEnabled');
    this.modelFogClamp=uniform('modelFogClamp');
    this.lighting={bank:uniform('modelLightBank'),direction:uniform('lightDirection'),mainDiffuse:uniform('mainDiffuse'),mainAmbient:uniform('mainAmbient'),alternateDiffuse:uniform('alternateDiffuse'),alternateAmbient:uniform('alternateAmbient'),extra:uniform('extraAmbient')};
    this.textured=uniform('textured');this.sampler=uniform('baseTexture');
    this.uvOffset=uniform('uvOffset');
    this.modelUvOffsets=uniform('modelUvOffsets[0]');
    this.skinned=uniform('skinned');this.bones=uniform('bones[0]');this.offsets=uniform('offsets[0]');
    this.shadowStage=uniform('shadowStage');this.shadowProjection=uniform('shadowProjection');this.shadowSampler=uniform('shadowTex');
    this.radialEnabled=uniform('radialEnabled');this.radialSurface=uniform('radialSurface');this.radialBands=uniform('radialBands');
  }
  upload(data:Geometry3D):number{
    const {positions,indices}=data;
    if(!(positions instanceof Float32Array)||positions.length<9||positions.length%3||positions.some(n=>!Number.isFinite(n))||!(indices instanceof Uint16Array||indices instanceof Uint32Array)||!indices.length||indices.length%3||indices.some(n=>n>=positions.length/3))throw new Error('Invalid triangle geometry');
    const gl=this.gl,vao=gl.createVertexArray(),vertices=gl.createBuffer(),elements=gl.createBuffer();
    if(!vao||!vertices||!elements){if(vao)gl.deleteVertexArray(vao);if(vertices)gl.deleteBuffer(vertices);if(elements)gl.deleteBuffer(elements);throw new Error('Mesh allocation failed');}
    const count=positions.length/3,uvs=data.uvs,uvTracks=data.uvTracks,colors=data.colors;
    if((uvs&&(uvs.length!==count*2||uvs.some(n=>!Number.isFinite(n))))||(colors&&(colors.length!==count*4||colors.some(n=>!Number.isFinite(n))))) {gl.deleteVertexArray(vao);gl.deleteBuffer(vertices);gl.deleteBuffer(elements);throw new Error('Invalid texture/color attributes');}
    if(uvTracks&&(uvTracks.length!==count||uvTracks.some(n=>!Number.isInteger(n)||n<0||n>7))){gl.deleteVertexArray(vao);gl.deleteBuffer(vertices);gl.deleteBuffer(elements);throw new Error('Invalid model UV track indices');}
    const skin=data.skin;if(skin&&(skin.positions.length!==positions.length||skin.positions.some(n=>!Number.isFinite(n))||skin.boneIndices.length!==count*4||skin.weights.length!==count*4||skin.boneIndices.some(n=>!Number.isInteger(n)||n<0||n>15)||skin.weights.some(n=>!Number.isFinite(n)||n<0||n>1))){gl.deleteVertexArray(vao);gl.deleteBuffer(vertices);gl.deleteBuffer(elements);throw new Error('Invalid GPU skin attributes');}
    const normals=skin?.normals??data.normals;
    if(normals&&(normals.length!==positions.length||normals.some(n=>!Number.isFinite(n)))){gl.deleteVertexArray(vao);gl.deleteBuffer(vertices);gl.deleteBuffer(elements);throw new Error('Invalid GPU normals');}
    const uvTrackIndex=normals?20:17,stride=uvTrackIndex+Number(!!uvTracks),interleaved=new Float32Array(count*stride);
    for(let i=0;i<count;i++){
      const at=i*stride;
      interleaved.set((skin?.positions??positions).subarray(i*3,i*3+3),at);
      interleaved.set(uvs?.subarray(i*2,i*2+2)??[0,0],at+3);
      interleaved.set(colors?.subarray(i*4,i*4+4)??[1,1,1,1],at+5);
      interleaved.set(skin?.boneIndices.subarray(i*4,i*4+4)??[0,0,0,0],at+9);
      interleaved.set(skin?.weights.subarray(i*4,i*4+4)??[1,0,0,0],at+13);
      if(normals)interleaved.set(normals.subarray(i*3,i*3+3),at+17);
      if(uvTracks)interleaved[at+uvTrackIndex]=uvTracks[i];
    }
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vertices);gl.bufferData(gl.ARRAY_BUFFER,interleaved,gl.STATIC_DRAW);
    const attributes=[[0,3,0],[1,2,12],[2,4,20],[3,4,36],[4,4,52]];
    if(normals)attributes.push([5,3,68]);
    if(uvTracks)attributes.push([6,1,uvTrackIndex*4]);
    for(const [index,size,offset]of attributes){gl.enableVertexAttribArray(index);gl.vertexAttribPointer(index,size,gl.FLOAT,false,stride*4,offset);}
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,elements);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,indices,gl.STATIC_DRAW);gl.bindVertexArray(null);
    const id=this.nextId++;this.meshes.set(id,{vao,vertices,elements,count:indices.length,type:indices instanceof Uint16Array?gl.UNSIGNED_SHORT:gl.UNSIGNED_INT});return id;
  }
  begin(viewProjection:Float32Array,clear:readonly number[]=[0.06,0.05,0.08,1],fog?:MapFog,lighting?:NativeSceneLight):void{
    requireMatrix(viewProjection);if(clear.length!==4||clear.some(n=>!Number.isFinite(n)))throw new Error('Invalid clear color');
    this.viewProjection.set(viewProjection);
    const gl=this.gl;gl.useProgram(this.program);gl.viewport(0,0,gl.drawingBufferWidth,gl.drawingBufferHeight);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);gl.depthMask(true);gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.colorMask(true,true,true,true);gl.clearDepth(1);gl.clearColor(clear[0],clear[1],clear[2],clear[3]);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(this.vp,false,viewProjection);
    if(this.uploadedUvOffsets){
      gl.uniform2fv(this.modelUvOffsets,this.zeroUvOffsets);
      this.uploadedUvOffsets=undefined;
    }
    this.frameHasFog=!!fog?.color[3];
    if(fog&&this.frameHasFog){gl.uniform2f(this.mapFogDepth,fog.offset,fog.slope);gl.uniform4f(this.mapFogColor,...fog.color);}
    this.frameHasModelLight=!!lighting;
    if(lighting){
      gl.uniform3f(this.lighting.direction,...lighting.direction);
      gl.uniform3f(this.lighting.mainDiffuse,...lighting.main.diffuse);
      gl.uniform3f(this.lighting.mainAmbient,...lighting.main.ambient);
      gl.uniform3f(this.lighting.alternateDiffuse,...lighting.alternate.diffuse);
      gl.uniform3f(this.lighting.alternateAmbient,...lighting.alternate.ambient);
    }
  }
  private allocateShadowTarget():ShadowTarget{
    const gl=this.gl,framebuffer=gl.createFramebuffer(),color=gl.createTexture(),depth=gl.createRenderbuffer();
    try{
      if(!framebuffer||!color||!depth)throw Error('Shadow target allocation failed');
      // Encoding the R16F bits in RGBA8 keeps WebGL2 and Safari independent
      // of renderable float-format extensions and preserves the native compare.
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,color);
      gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,shadowSize,shadowSize);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.bindRenderbuffer(gl.RENDERBUFFER,depth);
      gl.renderbufferStorage(gl.RENDERBUFFER,gl.DEPTH_COMPONENT16,shadowSize,shadowSize);
      gl.bindFramebuffer(gl.FRAMEBUFFER,framebuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER,gl.COLOR_ATTACHMENT0,gl.TEXTURE_2D,color,0);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER,gl.DEPTH_ATTACHMENT,gl.RENDERBUFFER,depth);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE)throw Error('Shadow framebuffer incomplete');
      return {framebuffer,color,depth};
    }catch(error){
      if(depth)gl.deleteRenderbuffer(depth);
      if(color)gl.deleteTexture(color);
      if(framebuffer)gl.deleteFramebuffer(framebuffer);
      throw error;
    }finally{
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.activeTexture(gl.TEXTURE0);
    }
  }
  /** 124990 → 11A580. Called before begin() binds the main view. */
  drawShadowMap(projection:Float32Array|undefined,casters:readonly NativeShadowCaster[],transform:(model:NativeShadowCaster['model'])=>Float32Array){
    this.shadowReady=false;
    const used=new Set<ModelPrimitive>();
    if(projection)for(const {draws} of casters)for(const {primitive} of draws)used.add(primitive);
    for(const [primitive,id] of this.shadowMeshes)if(!used.has(primitive)){
      this.release(id);this.shadowMeshes.delete(primitive);
    }
    if(!projection||!used.size)return 0;
    requireMatrix(projection);
    const gl=this.gl,target=this.shadowTarget??=this.allocateShadowTarget();
    const wasDithered=gl.isEnabled(gl.DITHER);
    gl.useProgram(this.program);
    gl.activeTexture(gl.TEXTURE1);gl.bindTexture(gl.TEXTURE_2D,null);gl.uniform1i(this.shadowSampler,1);
    gl.bindFramebuffer(gl.FRAMEBUFFER,target.framebuffer);
    gl.viewport(0,0,shadowSize,shadowSize);
    gl.disable(gl.BLEND);gl.disable(gl.CULL_FACE);gl.disable(gl.SCISSOR_TEST);gl.disable(gl.DITHER);
    gl.enable(gl.DEPTH_TEST);gl.depthMask(true);gl.depthFunc(gl.LEQUAL);gl.clearDepth(1);
    gl.colorMask(true,true,true,true);gl.clearBufferfv(gl.COLOR,0,shadowClear);gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.uniform1i(this.shadowStage,1);gl.uniformMatrix4fv(this.shadowProjection,false,projection);
    gl.uniform1i(this.skinned,1);
    let count=0;
    try{
      for(const {model,draws} of casters){
        const matrix=transform(model);requireMatrix(matrix);gl.uniformMatrix4fv(this.model,false,matrix);
        for(const {primitive,skin} of draws){
          let id=this.shadowMeshes.get(primitive);
          if(id===undefined){
            id=this.upload({positions:primitive.positions,indices:primitive.indices,skin:primitive.skin});
            this.shadowMeshes.set(primitive,id);
          }
          const mesh=this.meshes.get(id)!;
          gl.bindVertexArray(mesh.vao);
          gl.uniformMatrix4fv(this.bones,false,skin.matrices);gl.uniform3fv(this.offsets,skin.offsets);
          gl.drawElements(gl.TRIANGLES,mesh.count,mesh.type,0);
          count++;this.submittedDraws++;
        }
      }
      this.shadowReady=true;
      return count;
    }finally{
      gl.uniform1i(this.shadowStage,0);
      gl.bindFramebuffer(gl.FRAMEBUFFER,null);
      gl.bindTexture(gl.TEXTURE_2D,this.shadowReady?target.color:null);gl.activeTexture(gl.TEXTURE0);
      if(wasDithered)gl.enable(gl.DITHER);
    }
  }
  /** Resolve the existing texture lease before entering the overlay draw pass. */
  prepareUiQuads<T>(work:readonly (NativeUiQuadWork<T>|NativeUiSolidWork)[],resolve:(value:T)=>number):RendererUiQuad[]{
    if(this.gl.isContextLost())throw new Error('UI renderer context lost');
    return work.map(({texture,positions,uvs,color,blend,bucket})=>{
      if((texture!==null&&texture.references<1)||positions.length!==8||uvs.length!==8||color.length!==4||
         positions.some(v=>!Number.isFinite(v))||uvs.some(v=>!Number.isFinite(v))||
         color.some(v=>!Number.isFinite(v)||v<0||v>1))throw new Error('Invalid UI quad work');
      if(texture===null)return {positions,uvs,color,bucket};
      const handle=resolve(texture.resource);
      if(!this.textures.has(handle))throw new Error('Unknown UI GPU texture');
      return blend?{texture:handle,positions,uvs,color,blend,bucket}:{texture:handle,positions,uvs,color,bucket};
    });
  }
  /** 078560 sorts texture work by descending draw order before 11FA90 pushes it.
   * 122BC0 links buckets ascending; 124B00 consumes their newest node first.
   * The glyphs within a batch retain their append order. */
  prepareUiWork<T>(
    glyphBatches:readonly (readonly NativeUiQuadWork<T>[])[], geometry:readonly (NativeUiQuadWork<T>|NativeUiSolidWork)[],
    resolve:(value:T)=>number
  ):RendererUiQuad[]{
    const textureWork=[...geometry];
    for(let i=0;i<textureWork.length;i++)for(let j=i+1;j<textureWork.length;j++){
      if(textureWork[i].order<textureWork[j].order)[textureWork[i],textureWork[j]]=[textureWork[j],textureWork[i]];
    }
    const nodes=[...glyphBatches,...textureWork.map(quad=>[quad])].map((quads,serial)=>{
      const bucket=quads[0]?.bucket;
      if(!Number.isInteger(bucket)||bucket<0||bucket>=4128||quads.some(quad=>quad.bucket!==bucket))
        throw new Error('UI work has an invalid render bucket');
      return {bucket,serial,quads};
    });
    nodes.sort((a,b)=>a.bucket-b.bucket||b.serial-a.serial);
    return this.prepareUiQuads(nodes.flatMap<NativeUiQuadWork<T>|NativeUiSolidWork>(node=>node.quads),resolve);
  }
  submitUiWork<T>(
    glyphBatches:readonly (readonly NativeUiQuadWork<T>[])[], geometry:readonly (NativeUiQuadWork<T>|NativeUiSolidWork)[],
    resolve:(value:T)=>number,width:number,height:number
  ):{prepared:number;gpuDraws:number}{
    const work=this.prepareUiWork(glyphBatches,geometry,resolve);
    const gpuDraws=this.drawUiQuads(work,width,height);
    if(this.gl.isContextLost())throw new Error('UI renderer context lost during submission');
    return {prepared:work.length,gpuDraws};
  }
  /** Ordered overlay pass. Reuse the existing shader, texture bank and one mesh. */
  drawUiQuads(quads:readonly RendererUiQuad[],width:number,height:number,additive=false):number{
    if(!Number.isFinite(width)||width<=0||!Number.isFinite(height)||height<=0)throw new Error('Invalid UI viewport');
    if(!quads.length)return 0;
    for(const quad of quads)if(quad.texture!==undefined&&!this.textures.has(quad.texture))throw new Error('UI GPU texture was released before draw');
    this.ensureQuad();
    const gl=this.gl;
    const projection=identityMatrix();
    projection[0]=2/width;projection[5]=-2/height;projection[12]=-1;projection[13]=1;
    gl.useProgram(this.program);
    gl.uniformMatrix4fv(this.vp,false,projection);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    gl.enable(gl.BLEND);
    gl.blendFuncSeparate(gl.SRC_ALPHA,additive?gl.ONE:gl.ONE_MINUS_SRC_ALPHA,gl.ONE,additive?gl.ZERO:gl.ONE_MINUS_SRC_ALPHA);
    const model=identityMatrix();
    try{
      let oneOne=false;
      for(const quad of quads){
        const next=quad.blend==='one-one';
        if(next!==oneOne){
          gl.blendFuncSeparate(next?gl.ONE:gl.SRC_ALPHA,next||additive?gl.ONE:gl.ONE_MINUS_SRC_ALPHA,gl.ONE,next||additive?gl.ZERO:gl.ONE_MINUS_SRC_ALPHA);
          oneOne=next;
        }
        this.drawQuad(quad,model,2);
      }
    }finally{
      gl.disable(gl.BLEND);gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
      gl.uniformMatrix4fv(this.vp,false,this.viewProjection);
    }
    return quads.length;
  }
  private ensureQuad(){
    if(this.uiMesh!==undefined)return;
    this.uiMesh=this.upload({positions:new Float32Array(12),indices:Uint16Array.of(0,1,2,2,1,3)});
    this.uiVertices=new Float32Array(4*17);
    for(let i=0;i<4;i++)this.uiVertices.fill(1,i*17+5,i*17+9);
  }
  private drawQuad(quad:RendererUiQuad,model:Float32Array,dimensions:2|3,endpointAlpha?:readonly [number,number]){
    const vertices=this.uiVertices!,gl=this.gl,mesh=this.meshes.get(this.uiMesh!)!;
    for(let i=0;i<4;i++){
      vertices[i*17]=quad.positions[i*dimensions];vertices[i*17+1]=quad.positions[i*dimensions+1];
      vertices[i*17+2]=dimensions===3?quad.positions[i*dimensions+2]:0;
      vertices[i*17+3]=quad.uvs[i*2];vertices[i*17+4]=quad.uvs[i*2+1];
      vertices[i*17+8]=endpointAlpha?.[i&1]??1;
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,mesh.vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices);
    this.draw(this.uiMesh!,model,quad.color,quad.texture);
  }
  /** 11E840 expands each radial segment into a camera-facing world quad. */
  drawTowerBeams(beams:readonly NativeTowerBeam[],camera:{eye:readonly number[];target:readonly number[]}){
    if(!beams.length)return 0;
    this.ensureQuad();
    const gl=this.gl,model=identityMatrix();
    const vx=camera.target[0]-camera.eye[0],vy=camera.target[1]-camera.eye[1],vz=camera.target[2]-camera.eye[2];
    const viewLength=Math.hypot(vx,vy,vz);
    if(!viewLength)return 0;
    gl.enable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
    let count=0;
    try{
      for(const {from,to,alpha,endAlpha} of beams){
        const dx=to[0]-from[0],dy=to[1]-from[1],dz=to[2]-from[2],length=Math.hypot(dx,dy,dz);
        if(!length)continue;
        let ox=0,oy=0,oz=.04;
        if(Math.abs((dx*vx+dy*vy+dz*vz)/(length*viewLength))<=.999){
          ox=dy*vz-dz*vy;oy=dz*vx-dx*vz;oz=dx*vy-dy*vx;
          const scale=.04/Math.hypot(ox,oy,oz);ox*=scale;oy*=scale;oz*=scale;
        }
        const positions=[from[0]+ox,from[1]+oy,from[2]+oz,to[0]+ox,to[1]+oy,to[2]+oz,
          from[0]-ox,from[1]-oy,from[2]-oz,to[0]-ox,to[1]-oy,to[2]-oz];
        this.drawQuad({positions,uvs:[0,0,0,0,0,0,0,0],color:[1,0,0,1]},model,3,[alpha,endAlpha]);
        count++;
      }
    }finally{gl.disable(gl.BLEND);gl.depthMask(true);}
    return count;
  }
  /** 0903E0 submits planar, untextured 11F200 quads after the world. */
  drawWorldRibbons(ribbons:readonly NativeSweepRibbon[]){
    if(!ribbons.length)return 0;
    this.ensureQuad();
    const gl=this.gl,model=identityMatrix();
    gl.enable(gl.DEPTH_TEST);gl.depthMask(false);gl.enable(gl.BLEND);
    gl.blendEquation(gl.FUNC_ADD);gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
    try{
      for(const {positions,alpha,endAlpha} of ribbons)
        this.drawQuad({positions,uvs:[0,0,0,0,0,0,0,0],color:[1,1,0,1]},model,3,[alpha,endAlpha]);
    }finally{gl.disable(gl.BLEND);gl.depthMask(true);}
    return ribbons.length;
  }
  /** FE6B0 type 9, using 120D10's alpha, additive and reverse-subtract states. */
  private ensureParticleMesh(){
    if(this.particleMesh)return this.particleMesh;
    const indices=new Uint16Array(6*NATIVE_PARTICLE_CAPACITY);
    for(let i=0;i<NATIVE_PARTICLE_CAPACITY;i++){
      const v=i*4;
      indices.set([v,v+1,v+2,v+2,v+1,v+3],i*6);
    }
    const vertices=new Float32Array(4*17*NATIVE_PARTICLE_CAPACITY);
    const id=this.upload({positions:new Float32Array(4*3*NATIVE_PARTICLE_CAPACITY),indices});
    const gl=this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER,this.meshes.get(id)!.vertices);
    gl.bufferData(gl.ARRAY_BUFFER,vertices.byteLength,gl.DYNAMIC_DRAW);
    return this.particleMesh={id,vertices};
  }
  /** Build 11F560's ordered quads in one vertex upload and submit each batch. */
  drawParticleSprites<T extends {width:number;height:number}>(sprites:readonly NativeParticleSprite<T>[],camera:{yaw:number;pitch:number},resolve:(texture:T)=>number){
    if(!sprites.length)return 0;
    if(sprites.length>NATIVE_PARTICLE_CAPACITY)throw Error('Particle submission exceeds the shared pool');
    const {id,vertices}=this.ensureParticleMesh(),gl=this.gl;
    const heading=camera.yaw+Math.PI/2,ch=Math.cos(heading),sh=Math.sin(heading);
    const cp=Math.cos(-camera.pitch),sp=Math.sin(-camera.pitch);
    const batches=nativeParticleBatches(sprites);
    let at=0;
    for(const {start,end} of batches)for(let j=start;j<end;j++){
      const {texture,position,angle,scale,atlas:[x,y,w,h],color,groundPlane}=sprites[j];
      if(color.length!==4||color.some(n=>!Number.isFinite(n)))throw Error('Invalid particle tint');
      const u=x/texture.width,v=y/texture.height,r=(x+w)/texture.width,b=(y+h)/texture.height;
      const c=Math.cos(angle),s=Math.sin(angle);
      for(let i=0;i<4;i++,at+=17){
        // 11F560 maps the positive local corner to the atlas origin.
        const dx=(i&1?-1:1)*scale[0],dy=(i&2?-1:1)*scale[1];
        const horizontal=c*dx-s*dy,vertical=s*dx+c*dy;
        const across=groundPlane?-vertical:sp*vertical;
        vertices[at]=position[0]+ch*horizontal+sh*across;
        vertices[at+1]=position[1]+sh*horizontal-ch*across;
        vertices[at+2]=position[2]+(groundPlane?0:cp*vertical);
        vertices[at+3]=i&1?r:u;
        vertices[at+4]=i&2?b:v;
        vertices.set(color,at+5);
      }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER,this.meshes.get(id)!.vertices);
    gl.bufferSubData(gl.ARRAY_BUFFER,0,vertices,0,at);
    // 11E490 → shader 8 multiplies the sampled RGBA without an alpha test.
    gl.useProgram(this.program);gl.uniform1i(this.preserveZeroAlpha,1);
    gl.enable(gl.DEPTH_TEST);
    try{
      let offset=0;
      for(const {start,end} of batches){
        const {texture,blend}=sprites[start],count=(end-start)*6;
        gl.depthMask(blend===0); // 126BF0 enables writes for opaque packets.
        if(blend){
          gl.enable(gl.BLEND);
          // 11E490 forwards code 3 as flags 1|2; 126BF0 gives bit 1 priority.
          gl.blendEquationSeparate(gl.FUNC_ADD,gl.FUNC_ADD);
          gl.blendFuncSeparate(gl.SRC_ALPHA,blend===2?gl.ONE:gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
        }else gl.disable(gl.BLEND);
        this.draw(id,this.particleTransform,[1,1,1,1],resolve(texture),undefined,undefined,false,undefined,0,0,undefined,{count,offset});
        offset+=count*Uint16Array.BYTES_PER_ELEMENT;
      }
    }finally{
      gl.uniform1i(this.preserveZeroAlpha,0);
      gl.blendEquation(gl.FUNC_ADD);gl.disable(gl.BLEND);gl.depthMask(true);
    }
    return batches.length;
  }
  drawScreenBands(bands:readonly {from:number;to:number;alpha:number}[],width:number,height:number){
    return this.drawUiQuads(bands.map(({from,to,alpha})=>({positions:[0,from,width,from,0,to,width,to],
      uvs:[0,0,0,0,0,0,0,0],color:[1,0,0,alpha]})),width,height,true);
  }
  /** 0024D0 packs alpha in 0..128 and submits a solid color after HUD work. */
  drawScreenFade(packed:number,width:number,height:number):number{
    const color=[(packed>>>16&255)/255,(packed>>>8&255)/255,(packed&255)/255,Math.min(1,(packed>>>24)/128)];
    return this.drawUiQuads([{positions:[0,0,width,0,0,height,width,height],uvs:[0,0,0,0,0,0,0,0],color}],width,height);
  }
  /** Read the just-composited framebuffer directly into the shared texture bank. */
  captureFramebuffer():number{
    const gl=this.gl,texture=gl.createTexture();
    if(!texture)throw Error('Framebuffer capture texture allocation failed');
    try{
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D,texture);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
      gl.copyTexImage2D(gl.TEXTURE_2D,0,gl.RGB,0,0,gl.drawingBufferWidth,gl.drawingBufferHeight,0);
      if(gl.getError()!==gl.NO_ERROR)throw Error('Framebuffer capture failed');
    }catch(error){gl.deleteTexture(texture);throw error;}
    const id=this.nextId++;this.textures.set(id,texture);return id;
  }
  drawCapturedFrame(texture:number,opacity:number,width:number,height:number):number{
    return this.drawUiQuads([{texture,positions:[0,0,width,0,0,height,width,height],uvs:[0,1,1,1,0,0,1,0],color:[1,1,1,opacity]}],width,height);
  }
  /** Steam shader 16 samples toward the center. Composite with the existing
   * full-frame pass after the scene and UI have both submitted. */
  drawScreenDistortion(work:import('./native-screen-effects.ts').NativeScreenDistortionWork,width:number,height:number):number{
    const texture=this.captureFramebuffer(),gl=this.gl;
    try{
      gl.useProgram(this.program);
      gl.uniform2f(this.screenDistortionCenter,work.center[0],1-work.center[1]);
      gl.uniform3f(this.screenDistortion,...work.spread,work.samples);
      return this.drawCapturedFrame(texture,work.opacity,width,height);
    }finally{
      gl.uniform3f(this.screenDistortion,0,0,0);
      this.releaseTexture(texture);
    }
  }
  uploadTexture(source:TexImageSource,addressing:{clampU?:boolean;clampV?:boolean}={}):number{
    const gl=this.gl,texture=gl.createTexture();if(!texture)throw new Error('Texture allocation failed');
    gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_COLORSPACE_CONVERSION_WEBGL,gl.NONE);
    try{gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,source);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,addressing.clampU?gl.CLAMP_TO_EDGE:gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,addressing.clampV?gl.CLAMP_TO_EDGE:gl.REPEAT);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);gl.generateMipmap(gl.TEXTURE_2D);}catch(e){gl.deleteTexture(texture);throw e;}
    const id=this.nextId++;this.textures.set(id,texture);return id;
  }
  draw(id:number,model:Float32Array,tint:readonly number[]=[1,0.38,0.66,1],texture?:number,skin?:SkinPose,style?:NativeModelDrawStyle,fogged=false,light?:NativeModelLight,mapU=0,mapV=0,modelUvOffsets?:Float32Array,indexRange?:{count:number;offset:number}):void{
    requireMatrix(model);if(tint.length!==4||tint.some(n=>!Number.isFinite(n)))throw new Error('Invalid material tint');
    const mesh=this.meshes.get(id);if(!mesh)throw new Error('Unknown GPU mesh');
    const gl=this.gl;gl.useProgram(this.program);gl.bindVertexArray(mesh.vao);gl.uniformMatrix4fv(this.model,false,model);gl.uniform4f(this.color,tint[0],tint[1],tint[2],tint[3]);
    const activeLight=this.frameHasModelLight?light:undefined,bank=activeLight?.bank??0;
    if(bank!==this.drawingLightBank){gl.uniform1i(this.lighting.bank,bank);this.drawingLightBank=bank;}
    if(activeLight)gl.uniform3f(this.lighting.extra,...activeLight.extra);
    const fog=this.frameHasFog&&(fogged||!!activeLight?.fogged);
    if(fog!==this.drawingFog){gl.uniform1i(this.mapFogEnabled,Number(fog));this.drawingFog=fog;}
    // Character VS27/35 saturate before interpolation. Map PS25 saturates the interpolated value.
    const modelFog=this.frameHasFog&&!!activeLight?.fogged;
    if(modelFog!==this.clampingModelFog){gl.uniform1i(this.modelFogClamp,Number(modelFog));this.clampingModelFog=modelFog;}
    const u=style?.uvOffset?.[0]??mapU,v=style?.uvOffset?.[1]??mapV;
    if(u!==this.uvX||v!==this.uvY){gl.uniform2f(this.uvOffset,u,v);this.uvX=u;this.uvY=v;}
    if(modelUvOffsets!==this.uploadedUvOffsets){
      gl.uniform2fv(this.modelUvOffsets,modelUvOffsets??this.zeroUvOffsets);
      this.uploadedUvOffsets=modelUvOffsets;
    }
    gl.uniform1i(this.skinned,skin?1:0);if(skin){if(skin.matrices.length!==256||skin.offsets.length!==48)throw new Error('Invalid skin palette');gl.uniformMatrix4fv(this.bones,false,skin.matrices);gl.uniform3fv(this.offsets,skin.offsets);}
    if(texture!==undefined&&!this.textures.has(texture))throw new Error('Unknown texture');gl.uniform1i(this.textured,texture===undefined?0:1);gl.uniform1i(this.sampler,0);gl.activeTexture(gl.TEXTURE0);gl.bindTexture(gl.TEXTURE_2D,texture===undefined?null:this.textures.get(texture)!);
    const count=indexRange?.count??mesh.count,offset=indexRange?.offset??0;
    if(style){
      const sourceAlpha=style.blend!=='one-one';
      gl.enable(gl.BLEND);gl.depthMask(sourceAlpha&&style.depthWrite);gl.blendEquation(gl.FUNC_ADD);
      gl.blendFuncSeparate(sourceAlpha?gl.SRC_ALPHA:gl.ONE,style.blend==='alpha'?gl.ONE_MINUS_SRC_ALPHA:gl.ONE,gl.ONE,gl.ZERO);
      if(sourceAlpha)gl.uniform1i(this.preserveZeroAlpha,1);
      try{gl.drawElements(gl.TRIANGLES,count,mesh.type,offset);}
      finally{
        if(sourceAlpha)gl.uniform1i(this.preserveZeroAlpha,0);
        gl.disable(gl.BLEND);gl.depthMask(true);
      }
    }else gl.drawElements(gl.TRIANGLES,count,mesh.type,offset);
    this.submittedDraws++;
  }
  /** 117A40 draws DXBC 64/65 immediately after the same model packet. */
  drawRadialSurface(id:number,model:Float32Array,surface:NativeRadialSurface,skin?:SkinPose):void{
    const gl=this.gl;
    gl.useProgram(this.program);
    gl.uniform1i(this.radialEnabled,1);gl.uniform4f(this.radialSurface,...surface.center,surface.offset);
    gl.uniform2f(this.radialBands,surface.bands?.[0]??540,surface.bands?.[1]??160);
    gl.uniform1i(this.preserveZeroAlpha,1);
    gl.enable(gl.BLEND);gl.depthMask(false);gl.blendEquation(gl.FUNC_ADD);
    gl.blendFuncSeparate(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA,gl.ONE,gl.ZERO);
    try{this.draw(id,model,surface.color,undefined,skin);}
    finally{
      gl.uniform1i(this.radialEnabled,0);gl.uniform1i(this.preserveZeroAlpha,0);
      gl.disable(gl.BLEND);gl.depthMask(true);
    }
  }
  /** 11BE90/126BF0 bind backface culling and the descriptor's depth/blend
   * state. Match D3D's render-target winding in WebGL's y-up window space. */
  drawMap(state:MapDrawState,id:number,model:Float32Array,tint:readonly number[],texture:number,offsets?:Float32Array):void{
    const gl=this.gl;
    gl.useProgram(this.program);gl.uniform1i(this.preserveZeroAlpha,1);
    if(!state.twoSided){gl.enable(gl.CULL_FACE);gl.cullFace(gl.BACK);gl.frontFace(gl.CW);}
    if(!state.depthWrite)gl.depthMask(false);
    if(state.blend!=='replace'){
      gl.enable(gl.BLEND);gl.blendEquation(gl.FUNC_ADD);
      gl.blendFuncSeparate(gl.SRC_ALPHA,state.blend==='alpha'?gl.ONE_MINUS_SRC_ALPHA:gl.ONE,gl.ONE,gl.ZERO);
    }
    const uv=2*state.track;
    const receivesShadow=state.lit&&this.shadowReady;
    if(receivesShadow)gl.uniform1i(this.shadowStage,2);
    try{this.draw(id,model,tint,texture,undefined,undefined,state.fogged,state.lit?nativeMapLight:undefined,offsets?.[uv],offsets?.[uv+1]);}
    finally{
      if(receivesShadow)gl.uniform1i(this.shadowStage,0);
      gl.uniform1i(this.preserveZeroAlpha,0);
      if(state.blend!=='replace')gl.disable(gl.BLEND);
      if(!state.twoSided){gl.disable(gl.CULL_FACE);gl.frontFace(gl.CCW);}
      if(!state.depthWrite)gl.depthMask(true);
    }
  }
  /** 117090's shader 26, blend state 0 and disabled depth writes. */
  drawMapBackground(id:number,transform:Float32Array,texture:number):void{
    const gl=this.gl;
    gl.useProgram(this.program);gl.uniform1i(this.preserveZeroAlpha,1);
    gl.disable(gl.DEPTH_TEST);gl.depthMask(false);
    try{this.draw(id,transform,[1,1,1,1],texture);}
    finally{
      gl.uniform1i(this.preserveZeroAlpha,0);
      gl.enable(gl.DEPTH_TEST);gl.depthMask(true);
    }
  }
  release(id:number):void{const m=this.meshes.get(id);if(!m)return;const g=this.gl;g.deleteVertexArray(m.vao);g.deleteBuffer(m.vertices);g.deleteBuffer(m.elements);this.meshes.delete(id);if(id===this.uiMesh){this.uiMesh=undefined;this.uiVertices=undefined;}if(id===this.particleMesh?.id)this.particleMesh=undefined;}
  /** A committed render packet may outlive its UI resource until the next tick. */
  pinTexture(id:number):void{
    if(!this.textures.has(id)||this.retiredTextures.has(id))throw Error('Cannot pin unavailable GPU texture');
    this.texturePins.set(id,(this.texturePins.get(id)??0)+1);
  }
  unpinTexture(id:number):void{
    const pins=this.texturePins.get(id);
    if(!pins)throw Error('GPU texture is not pinned');
    if(pins>1){this.texturePins.set(id,pins-1);return;}
    this.texturePins.delete(id);
    if(this.retiredTextures.delete(id))this.releaseTexture(id);
  }
  releaseTexture(id:number):void{
    const t=this.textures.get(id);
    if(!t)return;
    if(this.texturePins.has(id)){this.retiredTextures.add(id);return;}
    this.gl.deleteTexture(t);this.textures.delete(id);
  }
  releaseShadowMap(){
    this.shadowReady=false;
    for(const id of this.shadowMeshes.values())this.release(id);
    this.shadowMeshes.clear();
    if(this.shadowTarget){
      const {framebuffer,color,depth}=this.shadowTarget;this.shadowTarget=undefined;
      this.gl.deleteFramebuffer(framebuffer);this.gl.deleteTexture(color);this.gl.deleteRenderbuffer(depth);
    }
  }
  dispose():void{this.releaseShadowMap();for(const id of this.meshes.keys())this.release(id);this.texturePins.clear();this.retiredTextures.clear();for(const id of this.textures.keys())this.releaseTexture(id);this.gl.deleteProgram(this.program);}
}

