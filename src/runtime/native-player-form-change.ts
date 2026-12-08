import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';
import type {NativeUiResource,NativeUiResources,NativeUiSolidWork} from './native-ui-resource.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {NativeBpeRuntime,NativeEmitterHandle} from './native-bpe-runtime.ts';
import type {NativeCharacterResources} from './native-character-preload.ts';

export const NATIVE_FORM_MOVIES=['geno_henshin.pak','geno_kaijo.pak'] as const;
export const NATIVE_FORM_CUES=[0,41,42,831,868,869,870,871,872] as const;
export const NATIVE_FORM_EFFECT=64;
type AuraLease={actor:NativePoolActor;generation:number;effect:number;handle:NativeEmitterHandle};

/** 0603E6 and 059B93 publish the same form-effect slot in the common BPE pool. */
export class NativePlayerAura<T>{
 private lease?:AuraLease;
 private readonly resources:NativeCharacterResources<T>;
 private readonly particles:NativeBpeRuntime<T>;
 constructor(resources:NativeCharacterResources<T>,particles:NativeBpeRuntime<T>){
  this.resources=resources;this.particles=particles;
 }
 async prepare(){
  if(!this.resources.effects.has(NATIVE_FORM_EFFECT))await this.resources.effect(NATIVE_FORM_EFFECT);
  this.particles.prepare(this.resources.effects.get(NATIVE_FORM_EFFECT)!);
 }
 private current(actor:NativePoolActor){
  const lease=this.lease;
  if(lease&&(lease.actor!==actor||lease.generation!==actor.allocationGeneration))throw Error('Native 06AF10 stale player emitter owner');
  return lease;
 }
 update(actor:NativePoolActor,effect:number,replace=false){
  const lease=this.current(actor),work=actor.workView;
  if(lease?.effect===effect&&!replace&&lease.handle.alive())return effect;
  if(!lease&&work.getUint32(220,true)&&work.getUint32(220,true)!==0xffffffff)throw Error('Native 06AF10 unknown player emitter');
  const resource=effect?this.resources.effects.get(effect):undefined;
  if(effect&&(!resource||!actor.model))throw Error('Native 059B93 form emitter resource or model unavailable');
  lease?.handle.stop();this.lease=undefined;
  if(!resource){work.setUint32(220,0,true);return 0;}
  const model=actor.model!,handle=this.particles.start(resource,[...model.position],model.heading);
  if(handle)this.lease={actor,generation:actor.allocationGeneration,effect,handle};
  const key=handle?effect:0xffffffff;work.setUint32(220,key,true);
  return key;
 }
 follow(actor:NativePoolActor){
  const lease=this.current(actor),work=actor.workView;
  if(!lease){if(work.getUint32(220,true)===0xffffffff)work.setUint32(220,0,true);return false;}
  if(lease.handle.alive()){
   if(!actor.model)throw Error('Native 058100 player emitter model unavailable');
   lease.handle.move([...actor.model.position]);
  }else{this.lease=undefined;work.setUint32(220,0,true);}
  return true;
 }
 cancelEntry(actor:NativePoolActor){
  this.current(actor)?.handle.cancelBeforeUpdate();this.lease=undefined;
  actor.workView.setUint32(220,0,true);
 }
}

const TRANSFORM=19;
type FormId=1|5;
type Bindings<T>={
 globals:NativePlayerStartupGlobals;ui:NativeUiResources<T>;random:NativeRandom;
 prepare:(target:FormId,includeCompanion?:boolean)=>Promise<void>;
 swap:(actor:NativePoolActor,target:FormId,clock:NativeWorldClock)=>void;
 play:(id:number)=>void;changeMusic:(target:FormId)=>void;
 setOverlayVisible:(visible:boolean)=>void;updateCamera:()=>void;
 clearAimUi:()=>void;
};
type Active<T>={
 actor:NativePoolActor;generation:number;target:FormId;sceneFlags:number;renderFlags:number;
 movement:0|typeof TRANSFORM;presentationTicks:number;
 previousOverlay:boolean;overlayHidden:boolean;movie?:NativeUiResource<T>;readySeen:boolean;failure?:{cause:unknown};
};

/** 056AD0 / 057880 drive the actor's native movement work and the common
 * LLFS record. Phase 5 continues to run while root simulation is paused. */
export class NativePlayerFormChange<T>{
 private change?:Active<T>;
 private readonly bindings:Bindings<T>;
 constructor(bindings:Bindings<T>){this.bindings=bindings;}

 /** 058690 may run before the normal form HUD/cut-in task starts. */
 prepareDirectReturn(){return this.bindings.prepare(1,true);}
 returnToPrimary(actor:NativePoolActor,clock:NativeWorldClock){
  const b=this.bindings,g=b.globals,work=actor.workView;
  // 058070 uses the saved form together with the published player's state.
  if(actor.stateId===1&&((g.readWord(0x7b9364)-1)&0xffff)<=2)return;
  if(this.change||g.readWord(0x317d90)||g.readWord(0x802be8)&2||actor.stateId!==1||!actor.model)
   throw Error('Native 058690 direct form change owner unavailable');
  b.changeMusic(1);
  g.word(0x317d90,1);
  try{
   // 057880(0) consumes the request immediately, including model, companion,
   // motion, HUD and aura updates handled by the existing swap binding.
   work.setUint32(100,work.getUint32(100,true)&~2,true);
   b.swap(actor,1,clock);
   work.setInt32(92,0,true);
  }finally{g.word(0x317d90,0);}
 }

 /** 04FF6B–050003. The caller has consumed the configured input edge. */
 request(actor:NativePoolActor){
  const {globals:g,play}=this.bindings;
  if(this.change||g.readWord(0x317d90)||actor.u16(36)===TRANSFORM)return false;
  if((g.readDword(0x7ebba0)&0x800)||(g.readWord(0x7b93d0,true)<=0&&g.readFloat(0x7b93d4)<=0)){
   play(0);return false;
  }
  actor.word(38,actor.u16(36));actor.word(36,TRANSFORM);
  return true;
 }

 begin(actor:NativePoolActor){this.start(actor,TRANSFORM);}

 /** 08DA90 enters 056AD0 once, then 057060 returns the actor to movement 0.
  * The phase-5 task still owns the cut-in and performs the in-place swap. */
 beginArenaReturn(actor:NativePoolActor){
  const g=this.bindings.globals;
  if(actor.u16(36)!==23||this.change)throw Error('Native 057CA0 invalid arena return');
  if(((g.readWord(0x7b9364)-1)&0xffff)>2){
   g.word(0x317d90,0);
   actor.word(38,23);actor.word(36,TRANSFORM);
   this.start(actor,0);
  }
  actor.word(38,actor.u16(36));actor.word(36,0);
  g.dword(0x7b9360,g.readDword(0x7b9360)|4);
 }

 private start(actor:NativePoolActor,movement:0|typeof TRANSFORM){
  const b=this.bindings,g=b.globals,w=actor.workView;
  if(this.change||g.readWord(0x317d90)||actor.u16(36)!==TRANSFORM||!actor.model)throw Error('Native 056AD0 invalid form start');
  const target:FormId=movement===0?1:actor.characterId>=1&&actor.characterId<=3?5:1;
  b.clearAimUi();
  const change:Active<T>={actor,generation:actor.allocationGeneration,target,sceneFlags:g.readDword(0x7ebba0),
   renderFlags:g.readWord(0x802be8),movement,presentationTicks:0,
   previousOverlay:!!g.readByte(0x76a105),overlayHidden:false,readySeen:false};
  this.change=change;
  actor.stageFlags|=1;g.dword(0x2e4504,1);
  g.dword(0x7ebba0,change.sceneFlags|0x4000);g.word(0x802be8,change.renderFlags|2);g.word(0x317d90,target);
  b.play(target===5?868+b.random.inclusive(0,4):831);
  b.play(target===5?41:42);
  w.setInt32(232,target===5?3:0,true);w.setInt32(92,0,true);w.setInt16(112,1,true);
  void this.load(change).catch(cause=>{if(this.change===change)change.failure={cause};});
 }

 private async load(change:Active<T>){
  const {ui,prepare}=this.bindings;
  await prepare(change.target);
  if(this.change!==change)return;
  const id=await ui.load(NATIVE_FORM_MOVIES[change.target===5?0:1],27);
  if(this.change!==change){if(ui.records[id])ui.release(id);return;}
  change.movie=ui.get(id);change.movie.visible(false);
 }

 advancePresentation(actor:NativePoolActor,clock:NativeWorldClock){
  const t=this.change,b=this.bindings,g=b.globals;
  if(!t){
   if(g.readWord(0x317d90))throw Error('Native 057880 direct form switch unavailable');
   return;
  }
  try{
   if(t.actor!==actor||t.generation!==actor.allocationGeneration||actor.u16(36)!==t.movement)
    throw Error('Native 056AD0 lost player lease');
   if(t.failure)throw Error('Native CE430 form resources unavailable',t.failure);
   t.presentationTicks++;
   actor.stageFlags|=1;g.dword(0x2e4504,1);
   const w=actor.workView,phase=w.getInt16(112,true);
   if(phase===3&&t.movie?.bytes[6]){this.end(t,false);return;}
   const elapsed=w.getInt32(92,true)+clock.integerDelta;
   w.setInt32(92,elapsed,true);
   if(phase===1){
    if(t.readySeen)w.setInt16(112,2,true);
    else if(t.movie)t.readySeen=true; // CE4A0 publishes a handle before the ready poll.
   }else if(phase===2){
    if(elapsed>=160){
     const movie=t.movie!;
     movie.visible(true);movie.seekLabel('fl_in');
     t.overlayHidden=true;b.setOverlayVisible(false);
     w.setInt32(92,0,true);w.setInt16(112,3,true);
    }
   }else if(phase===3){
    if(elapsed>=640&&actor.characterId!==t.target){
     b.changeMusic(t.target);
     w.setUint32(100,w.getUint32(100,true)|2,true);
    }
    b.updateCamera();
    if(w.getUint32(100,true)&2){
     b.swap(actor,t.target,clock);
     w.setUint32(100,w.getUint32(100,true)&~2,true);w.setInt32(92,0,true);
    }
   }else throw Error('Native 056AD0 unknown transition phase: '+phase);
  }catch(error){
   if(this.change===t){
    try{this.end(t,true);}catch(cleanupError){throw new AggregateError([error,cleanupError],'Native 056AD0 transition and cleanup failed');}
   }
   throw error;
  }
 }

 /** 11FA90's solid packet is retained by the common UI submission. */
 background():NativeUiSolidWork[]{
  const t=this.change;
  if(!t||(t.movement===0&&t.presentationTicks>1))return [];
  return [{texture:null,bucket:4102,order:0,positions:[0,0,960,0,0,544,960,544],
   uvs:[0,0,0,0,0,0,0,0],color:[0,0,0,1]}];
 }

 cancel(actor?:NativePoolActor){
  const t=this.change;
  if(t&&(!actor||t.actor===actor))this.end(t,true);
 }
 private end(t:Active<T>,cancelled:boolean){
  const b=this.bindings,g=b.globals;
  this.change=undefined;
  try{
   if(t.movie&&b.ui.records[t.movie.id]===t.movie){b.ui.synchronizeTextureDestruction();b.ui.release(t.movie.id);}
   if(t.overlayHidden)b.setOverlayVisible(cancelled?t.previousOverlay:true);
  }finally{
   g.dword(0x7ebba0,(g.readDword(0x7ebba0)&~0x4000)|(cancelled?t.sceneFlags&0x4000:0));
   g.word(0x802be8,(g.readWord(0x802be8)&~2)|(cancelled?t.renderFlags&2:0));g.word(0x317d90,0);
   if(t.actor.allocationGeneration===t.generation&&t.actor.u16(36)===t.movement){
    t.actor.word(38,t.movement);t.actor.word(36,0);
    t.actor.workView.setUint32(100,t.actor.workView.getUint32(100,true)&~2,true);
   }
  }
 }
}
