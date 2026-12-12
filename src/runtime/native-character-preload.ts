import {decodeNativeEffect} from './native-effect-resource.ts';
import {decodeNativeBnc} from './bnc-model.ts';import {BncAnimation} from './bnc-animation.ts';
import {NATIVE_BOSS12_TYPE,NATIVE_BOSS12_CHILDREN,NATIVE_BOSS12_MODELS,NATIVE_BOSS12_MOTIONS,NATIVE_BOSS12_EFFECTS} from './native-boss12-assets.ts';
class Table {
 readonly bytes:Uint8Array;readonly v:DataView;constructor(bytes:Uint8Array){this.bytes=bytes;this.v=new DataView(bytes.buffer,bytes.byteOffset,bytes.length);}
 need(p:number,n:number){if(!Number.isSafeInteger(p)||p<0||n<0||p+n>this.bytes.length)throw Error('Native character preload table outside source');}
 ptr(p:number){this.need(p,8);const n=this.v.getBigUint64(p,true);if(n>BigInt(this.bytes.length))throw Error('Native preload pointer outside source');return Number(n);}
 i16(p:number){this.need(p,2);return this.v.getInt16(p,true);}
 nameBytes(p:number){this.need(p,1);let end=p;while(end<this.bytes.length&&this.bytes[end]&&end-p<256)end++;if(end===this.bytes.length||end-p===256)throw Error('Native preload name unterminated');return this.bytes.subarray(p,end);}
 str(p:number){return p?new TextDecoder('shift_jis',{fatal:true}).decode(this.nameBytes(p)):'';}
 row(id:number,stride:number,header=24){const base=this.ptr(header);this.need(header+8,4);const count=this.v.getUint32(header+8,true);if(!Number.isInteger(id)||id<0||id>=count)throw Error('Native preload table ID outside range: '+id+' stride'+stride+' header'+header+' count'+count);this.need(base+id*stride,stride);return base+id*stride;}
}
export type NativePreloadState={settingsByte:number;worldFlags:number;flag:(id:number)=>number;work22:()=>number};
export type PreparedCharacterModel<T>={id:number;source:Uint8Array;model:ReturnType<typeof decodeNativeBnc>|BncAnimation;textures:{file:string;slot:number;resource:T}[];flags:number;references:number};
export type PreparedCharacterMotion={id:number;source:Uint8Array;motion:BncAnimation;flags:number;references:number};
export type PreparedNativeEffect<T>={source:Uint8Array;effect:ReturnType<typeof decodeNativeEffect>;textures:T[];flags:number;references:number};
/** B5390/B6D00/B7800 and B45C0/B6340: one shared character resource owner.
 * Decoders are reused; source tables immutable, runtime flags/refcounts sidecars.
 * This owner is not an actor, GPU instance or animation channel owner. */
export class NativeCharacterResources<T>{
 readonly effects=new Map<number,PreparedNativeEffect<T>>();readonly models=new Map<number,PreparedCharacterModel<T>>();readonly motions=new Map<number,PreparedCharacterMotion>();
 readonly textures=new Map<string,{slot:number;resource:T;references:number;permanent:boolean;leases?:number}>();readonly trace:{kind:string;id?:number;file?:string}[]=[];
 private queue:Promise<void>=Promise.resolve();private pendingEffects=new Map<number,Promise<void>>();private pendingModels=new Map<number,Promise<void>>();private pendingMotions=new Map<number,Promise<void>>();private table:Table;private effectTable:Table;private disposed=false;
 private state:NativePreloadState;private load:(path:string)=>Promise<Uint8Array>;private texture:(path:string)=>Promise<T>;private releaseTexture:(resource:T)=>void;private exists:(path:string)=>Promise<boolean>;constructor(pchr:Uint8Array,ptcl:Uint8Array,state:NativePreloadState,load:(path:string)=>Promise<Uint8Array>,texture:(path:string)=>Promise<T>,exists:(path:string)=>Promise<boolean>,releaseTexture:(resource:T)=>void){this.releaseTexture=releaseTexture;this.state=state;this.load=load;this.texture=texture;this.exists=exists;this.table=new Table(pchr);this.effectTable=new Table(ptcl);}
 private schedule(work:()=>Promise<void>){const task=this.queue.then(()=>{this.live();return work();});this.queue=task.then(()=>{},()=>{});return task;}
 private live(){if(this.disposed)throw Error('Native character resources disposed');}
 private freeTextureSlot(){
  const occupied=new Set(Array.from(this.textures.values(),entry=>entry.slot));
  for(let slot=204;slot<396;slot++)if(!occupied.has(slot))return slot;
  throw Error('Native character texture slots204..395 exhausted');
 }
 /** B5FF0 model-local bindings use the same texture slots as PCHR. */
 async leaseTexture(file:string){
  let slot=-1;
  await this.schedule(async()=>{
   let existing=this.textures.get(file);
   if(!existing){
    const slot=this.freeTextureSlot(),resource=await this.texture('data/_tex_pc/'+file);
    if(this.disposed){this.releaseTexture(resource);this.live();}
    existing={slot,resource,references:0,permanent:false};
    this.textures.set(file,existing);
   }
   existing.references++;existing.leases=(existing.leases??0)+1;slot=existing.slot;
  });
  let released=false;
  return {slot,release:()=>{
   if(released)return;
   released=true;
   const entry=this.textures.get(file);
   if(!entry)return;
   entry.leases=entry.leases!-1;
   this.releaseTextureReference(file);
  }};
 }
 /** Immutable PCHR recipe; residency stays in this owner's sidecars. */
 modelRecipe(id:number){this.live();const at=this.table.row(id,224);return this.table.bytes.subarray(at,at+224);}
 effectRecipe(id:number){
  this.live();
  const at=this.effectTable.row(id,144),names:string[]=[];
  for(let i=0;i<8;i++){
   const name=this.effectTable.str(this.effectTable.ptr(at+8+8*i));
   if(!name)break;
   names.push(name);
  }
  return {file:this.effectTable.str(this.effectTable.ptr(at)),flags:this.effectTable.bytes[at+72],names};
 }
 /** B7BE0/108BD0 compare the authored EV name bytes in the PTCL64 recipe table. */
 effectId(name:string|Uint8Array){
  this.live();
  if(!name.length)return null;
  const table=this.effectTable,count=table.v.getUint32(32,true);
  for(let id=1;id<count;id++){
   const at=table.row(id,144),ptr=table.ptr(at+80);
   if(typeof name==='string'){
    if(table.str(ptr)===name)return id;
   }else if(ptr){
    const entry=table.nameBytes(ptr);
    if(entry.length===name.length&&name.every((byte,index)=>byte===entry[index]))return id;
   }
  }
  return null;
 }
 private modelId(id:number){return this.state.settingsByte===1?({349:350,344:345,352:353} as Record<number,number>)[id]??id:id;}
 async model(id:number){this.live();id=this.modelId(id);const old=this.models.get(id);if(old){old.references++;return;}const pending=this.pendingModels.get(id);if(pending){await pending;this.live();this.models.get(id)!.references++;return;}
 const task=this.schedule(()=>this.prepareModel(id));this.pendingModels.set(id,task);try{await task;}finally{this.pendingModels.delete(id);}}
 /** B5390/B7800 skips an already resident row before loading textures. */
 async ensureEventModel(id:number){
  this.live();
  if(this.models.has(id))return;
  const pending=this.pendingModels.get(id);
  if(pending){await pending;this.live();return;}
  await this.model(id);
 }
 async leaseModel(id:number){
  await this.model(id);
  id=this.modelId(id);
  const current=this.models.get(id);
  if(!current)throw Error('Native leased model cache row unavailable: '+id);
  let released=false;
  return ()=>{
   if(released)return;
   released=true;
   if(this.models.get(id)!==current||--current.references!==0||(current.flags&1))return;
   this.models.delete(id);
   for(const {file} of current.textures)this.releaseTextureReference(file);
  };
 }
 private async prepareModel(id:number){const at=this.table.row(id,224),name=this.table.str(this.table.ptr(at)),source=await this.load('data/_chr/'+name),model=(()=>{try{return new DataView(source.buffer,source.byteOffset,source.length).getUint32(0,true)===0x61435350?new BncAnimation(source):decodeNativeBnc(source);}catch(error){throw Error('Native model '+id+'/'+name+': '+(error as Error).message+' header '+Array.from(source.subarray(0,16),v=>v.toString(16).padStart(2,'0')).join(''));}})(),textures:PreparedCharacterModel<T>['textures']=[];
 try{this.live();for(let i=0;i<10;i++){const original=this.table.str(this.table.ptr(at+8+i*8));if(!original)break;let file=original;if(this.table.v.getUint32(at+128,true)&0x40000){const dot=original.lastIndexOf('.');if(dot<0)throw Error('Native texture has no extension');const suffix=['','_en','_ch','_ha'][this.state.settingsByte]??'';const localized=original.slice(0,dot)+suffix+original.slice(dot);if(await this.exists('data/_tex_pc/'+localized))file=localized;}
 let entry=this.textures.get(file);if(entry)entry.references++;else{const slot=this.freeTextureSlot();const resource=await this.texture('data/_tex_pc/'+file);if(this.disposed){this.releaseTexture(resource);this.live();}entry={slot,resource,references:1,permanent:!!(this.table.bytes[at+150]&1)};this.textures.set(file,entry);}
 textures.push({file,slot:entry.slot,resource:entry.resource});}
 this.live();this.models.set(id,{id,source,model,textures,flags:this.table.bytes[at+150]|2|(this.state.worldFlags&0x20?4:0),references:1});this.trace.push({kind:'model',id,file:name});
 }catch(error){for(const {file} of textures)this.releaseTextureReference(file);throw error;}}
 private releaseTextureReference(file:string){
  const texture=this.textures.get(file);
  if(texture&&--texture.references===0&&!texture.permanent){this.textures.delete(file);this.releaseTexture(texture.resource);}
 }
 async motion(id:number){this.live();const old=this.motions.get(id);if(old){old.references++;return;}const pending=this.pendingMotions.get(id);if(pending){await pending;this.live();this.motions.get(id)!.references++;return;}
 const task=(async()=>{const at=this.table.row(id,48,40),file=this.table.str(this.table.ptr(at)),source=await this.load('data/_chr/'+file),motion=new BncAnimation(source);this.live();this.motions.set(id,{id,source,motion,flags:this.table.bytes[at+8]|2|(this.state.worldFlags&0x20?4:0),references:1});this.trace.push({kind:'motion',id,file});})();this.pendingMotions.set(id,task);try{await task;}finally{this.pendingMotions.delete(id);}}
 async leaseMotion(id:number){
  await this.motion(id);
  const current=this.motions.get(id)!;
  let released=false;
  return ()=>{
   if(released)return;
   released=true;
   if(this.motions.get(id)===current&&--current.references===0&&!(current.flags&1))this.motions.delete(id);
  };
 }
 async effect(id:number){this.live();const old=this.effects.get(id);if(old){old.references++;return;}const pending=this.pendingEffects.get(id);if(pending){await pending;this.live();this.effects.get(id)!.references++;return;}const task=this.schedule(()=>this.prepareEffect(id));this.pendingEffects.set(id,task);try{await task;}finally{this.pendingEffects.delete(id);}}
 private async prepareEffect(id:number){
  const {file,flags,names}=this.effectRecipe(id),source=await this.load('data/_ptcl/'+file);
  const effect=decodeNativeEffect(source),textures:T[]=[],leased:string[]=[];
  this.live();
  try{
   for(const name of names){
    let entry=this.textures.get(name);
    if(entry)entry.references++;
    else{
     const slot=this.freeTextureSlot();
     const resource=await this.texture('data/_tex_pc/'+name);
     if(this.disposed){this.releaseTexture(resource);this.live();}
     entry={slot,resource,references:1,permanent:!!(flags&1)};
     this.textures.set(name,entry);
    }
    leased.push(name);textures.push(entry.resource);
   }
   this.effects.set(id,{source,effect,textures,flags:flags|2|(this.state.worldFlags&0x20?4:0),references:1});
   this.trace.push({kind:'effect',id,file});
  }catch(error){
   for(const name of leased){
    const entry=this.textures.get(name);
    if(entry&&!--entry.references){this.textures.delete(name);this.releaseTexture(entry.resource);}
   }
   throw error;
  }
 }
 /** B67A0 selects temporary records with bit4 set and permanent bit1 clear.
  * Existing ordinary requests may retain these records, so a live temporary
  * set requires a lease-aware eviction path. */
 checkEventExit(effectInUse:(effect:PreparedNativeEffect<T>)=>boolean=()=>false,retire?:(effect:PreparedNativeEffect<T>)=>void){
  this.live();
  if(this.pendingModels.size||this.pendingMotions.size||this.pendingEffects.size)throw Error('Native B67A0 resource requests still pending');
  for(const record of this.effects.values())if((record.flags&5)===4&&effectInUse(record)){
   if(!retire)throw Error('Native B67A0 temporary effect still used by an emitter');
   retire(record);
   if(effectInUse(record))throw Error('Native B67A0 failed to retire temporary effect');
  }
  for(const [id,model] of this.models)if((model.flags&5)===4){
   this.models.delete(id);
   for(const {file} of model.textures)this.releaseTextureReference(file);
  }
  for(const [id,motion] of this.motions)if((motion.flags&5)===4)this.motions.delete(id);
  for(const [id,effect] of this.effects)if((effect.flags&5)===4){
   this.effects.delete(id);
   for(const file of this.effectRecipe(id).names)this.releaseTextureReference(file);
  }
 }
 /** B64D0 retires the loaded nonpermanent PCHR/PTCL rows after actor exit. */
 clearForGroup(){
  this.live();
  if(this.pendingModels.size||this.pendingMotions.size||this.pendingEffects.size)throw Error('Native B64D0 resources still preparing');
  for(const bank of [this.models,this.motions,this.effects])
   for(const [id,record] of bank)if(!(record.flags&1))bank.delete(id);
  const retained=new Map<T,number>();
  for(const model of this.models.values())
   for(const {resource} of model.textures)retained.set(resource,(retained.get(resource)??0)+model.references);
  for(const effect of this.effects.values())
   for(const resource of effect.textures)retained.set(resource,(retained.get(resource)??0)+effect.references);
  for(const [file,entry] of this.textures){
   const references=(retained.get(entry.resource)??0)+(entry.leases??0);
   if(references)entry.references=references;
   else if(!entry.permanent){this.textures.delete(file);this.releaseTexture(entry.resource);}
  }
 }
 dispose(){this.disposed=true;for(const t of this.textures.values())this.releaseTexture(t.resource);this.models.clear();this.motions.clear();this.effects.clear();this.textures.clear();}
}
type CharacterPreloadResources=Pick<NativeCharacterResources<unknown>,'model'|'motion'|'effect'>&{
 motions:Pick<NativeCharacterResources<unknown>['motions'],'has'>;
};
/** 023500 and LIN 703F use the same B5790 resource dispatch. */
export class NativeCharacterPreloader{
 private chars:Table;private visiting=new Set<number>();readonly trace:{character:number;stage:string}[]=[];
 private readonly resources:CharacterPreloadResources;
 private readonly state:NativePreloadState;
 constructor(characters:Uint8Array,resources:CharacterPreloadResources,state:NativePreloadState){
  this.resources=resources;this.state=state;this.chars=new Table(characters);
 }
 prepareDependency(id:number,kind:number){
  switch(kind){
   case 1:return this.prepare(id,0);
   case 2:return this.prepareMotionSet(id);
   case 3:return this.resources.model(id);
   case 4:return this.resources.motion(id);
   case 5:return this.resources.effect(id);
   default:return undefined; // B57AB -> B5815 consumes no resource for this kind.
  }
 }
 /** 022AE0 prepares the five resident motion banks of a CHARACTER64 row. */
 async prepareMotionSet(bank:number){
  const row=this.chars.row(bank,24,40);
  for(let i=1;i<=5;i++){
   const motion=this.chars.i16(row+2*i);
   if(motion>0&&!this.resources.motions.has(motion))await this.resources.motion(motion);
  }
 }
 async prepare(id:number,variant=1){if(this.visiting.has(id))throw Error('Native character preload dependency cycle');this.visiting.add(id);try{const at=this.chars.row(id,72),read=(p:number)=>this.chars.i16(at+p);this.trace.push({character:id,stage:'models'});
 for(const offset of [0,6,12,18,20,4,10,16]){const n=read(offset);if(n)await this.resources.model(n);}
 if(id>=1&&id<=3){if(variant){const mode=this.state.work22(),index=mode&1?1:mode&2?2:0;for(const bank of [[1,6],[5,7],[8,6]][index])await this.prepareMotionSet(bank);}if(this.state.flag(499)){await this.resources.model(11);await this.resources.model(13);}if(this.state.flag(500)===1){for(const n of [237,238,239])await this.resources.motion(n);await this.resources.model(250);}}
 else{const bank=read(26);if(bank>0)await this.prepareMotionSet(bank);}
 this.trace.push({character:id,stage:'dependencies'});const list=this.chars.ptr(56);if(list){const key=read(2);for(let i=0;i<65536;i++){const p=this.chars.ptr(list+i*8);if(!p)break;if(this.chars.i16(p)!==key)continue;for(let q=p+2,j=0;j<65536;j++,q+=4){const value=this.chars.i16(q);if(!value)break;await this.prepareDependency(value,this.chars.i16(q+2));}break;}}
 if(read(2)===NATIVE_BOSS12_TYPE){
  // 014790 and the mine action allocate these directly. Keep browser I/O
  // in the prepass so the first controller frame can bind resident parts.
  for(const model of NATIVE_BOSS12_MODELS)await this.resources.model(model);
  for(const motion of NATIVE_BOSS12_MOTIONS)if(!this.resources.motions.has(motion))await this.resources.motion(motion);
  for(const child of NATIVE_BOSS12_CHILDREN)await this.prepare(child,0);
  for(const effect of NATIVE_BOSS12_EFFECTS)await this.resources.effect(effect);
 }
 this.trace.push({character:id,stage:'ready'});}finally{this.visiting.delete(id);}}
}












