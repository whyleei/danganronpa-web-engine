import {EventScriptSession,type EventScriptAdapters} from './event-script-session.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativeSceneTables,SceneAnimationRecord} from './scene-data.ts';
import type {NativeGameState} from './native-game-state.ts';
import type {NativeEventSample} from './event-timeline.ts';
import {endNativeEventModel,releaseNativeEventModel,sampleNativeEventModel,type NativeEventModelBindings} from './native-event-model.ts';
import {endNativeEventCharacter,eventCharacterName,sampleNativeEventCharacter,type NativeEventCharacterBindings} from './native-event-character.ts';
import {endNativeEventSound,sampleNativeEventSound,type EventSoundBindings} from './native-event-sound.ts';
import {endNativeEventParticle,nativeEventParticleName,sampleNativeEventParticle,type NativeEventParticleBindings} from './native-event-particle.ts';
import type {NativeContextCommands} from './native-context-commands.ts';
import {nativeEventMapName} from './native-map-table.ts';
import type {NativeEventCamera} from './native-event-animation.ts';
type PlacementRollback=void|(()=>void);
type EventPlacements=Pick<NativeContextCommands,'prepareEventPlacements'>&{
 startEventPlacements:(resource:NativeEventDataResource,current:()=>boolean)=>PlacementRollback|Promise<PlacementRollback>;
};
const eventPlacementTypes=new Set([32,33,34,35,38,39]);
// PLIST and RECT00 are consumed by lookup and interaction owners. Their
// 086B50/086670 slots return without starting a timeline callback.
const eventLookupTypes=new Set([30,31]);

export type NativeEventPlaybackBindings={
 eventCamera:NativeEventCamera;
 eventMapReady?:(file:string)=>boolean;
 prepareEventMap?:(name:string,current:()=>boolean)=>Promise<void>;
 eventModels?:NativeEventModelBindings;
 eventCharacters?:NativeEventCharacterBindings;
 eventSound?:EventSoundBindings;
 eventParticles?:NativeEventParticleBindings;
 eventPlacements?:EventPlacements;
};

/** 086B50 and the EV task callbacks shared by both LIN slots and installed modes. */
export class NativeEventPlayback {
 private readonly runtime:DataView;
 private readonly contexts:NativeScriptContexts;
 private readonly tables:NativeSceneTables;
 private readonly game:NativeGameState;
 private readonly bindings:NativeEventPlaybackBindings;
 constructor(memory:Uint8Array,contexts:NativeScriptContexts,tables:NativeSceneTables,game:NativeGameState,bindings:NativeEventPlaybackBindings){
  this.runtime=new DataView(memory.buffer,memory.byteOffset,memory.length);
  this.contexts=contexts;this.tables=tables;this.game=game;
  this.bindings={...bindings,eventParticles:bindings.eventParticles&&{...bindings.eventParticles,
   pose:bindings.eventParticles.pose??bindings.eventCharacters?.pose}};
 }
 createSession(resource:NativeEventDataResource,adapters:EventScriptAdapters,delta:()=>number){
  const {contexts,game}=this;
  const staticChunks=new Set(resource.runtime.tasks.filter(task=>eventPlacementTypes.has(task.type)||eventLookupTypes.has(task.type)).map(task=>task.chunk));
  const session=new EventScriptSession(resource.file,{work:game.work,flags:game.flags,nativeGlobals:contexts.globals,
   nativeBoot:game.nativeBoot,chaserSlots:game.chaserSlots},{...adapters,contexts,staticChunks,timeControl:resource.timeControl,
   scriptRequested:r=>{
    const task=resource.runtime.tasks[r.chunk];
    if(!task||task.type!==29)throw Error('Native MSCRIPT runtime task missing');
    new DataView(task.memory.buffer).setInt32(104,r.index,true);
   },animation:(r,sample)=>this.sampleAnimation(resource,r,sample,delta()),
   animationEnd:r=>{
    const task=resource.runtime.tasks[r.chunk];
    if(r.type==='OBJTYP_EVTMDL')endNativeEventModel(task);
    if(r.type==='OBJTYP_DSOCHR')endNativeEventCharacter(task,this.bindings.eventCharacters!,this.motionClock(delta()));
    if(r.type==='OBJTYP_EVTSE')endNativeEventSound(task);
    if(r.type==='OBJTYP_EVTPTC')endNativeEventParticle(task);
   },scriptStarted:r=>contexts.eventScripts.started(r.group,r.script)},contexts.eventScripts.dispatchClock);
  resource.attachConsumer(()=>session.stop());
  return session;
 }
 start(resource:NativeEventDataResource,session:EventScriptSession,delta:number,frame:number,current=()=>resource.ready){
  if(session.phase!=='ready')throw Error('Native 086670 event playback already started or closed');
  const launch=(undo:PlacementRollback)=>{
   try{
    if(!current())throw Error('Native 086670 event playback cancelled');
    session.start(delta,frame);
    this.publishCamera(resource);
   }catch(error){undo?.();throw error;}
  };
  const placements=this.bindings.eventPlacements?.startEventPlacements(resource,current);
  if(placements&&typeof placements!=='function')return placements.then(launch);
  launch(placements);
 }
 publishCamera(resource:NativeEventDataResource){resource.runtime.publishCamera(this.bindings.eventCamera);}
 async prepare(resource:NativeEventDataResource,current:()=>boolean,prepareMap:NativeEventPlaybackBindings['prepareEventMap']|false=this.bindings.prepareEventMap){
  for(const task of resource.runtime.tasks){
   if(!current())throw Error('Native 086B50 event task preparation cancelled');
   if(task.type===21){
    // 09E860 starts the inline DSOMAP task through 086670 (+64).
    // The map-load virtual (+56) belongs to the installed event's 086B50.
    if(prepareMap===false)continue;
    const name=nativeEventMapName(task.records[0]);
    if(prepareMap)await prepareMap(name,current);
    else if(!name||!this.bindings.eventMapReady?.(name))throw Error('Native 073690 EV map preparation unavailable: '+name);
   }else if(task.type===23){
    const owner=this.bindings.eventCharacters;
    if(!owner)throw Error('Native 0735D0 DSOCHR character owner unavailable');
    const name=eventCharacterName(task.records[0]);
    resource.attachConsumer(()=>releaseNativeEventModel(task,owner));
    if(name){
     const id=this.tables.characterByName(name).id;
     new DataView(task.memory.buffer).setInt32(120,id,true);
     await owner.preloadCharacter(id);
     if(!current())throw Error('Native DSOCHR character preparation cancelled');
    }
    const banks=new Set(task.records.map(r=>this.tables.characterMotionSetId(eventCharacterName(r,2592))));
    for(const id of banks)if(id>0){
     await owner.preloadMotionSet(id);
     if(!current())throw Error('Native DSOCHR motion preparation cancelled');
    }
   }else if(task.type===24){
    const id=this.tables.modelIdFromEventRecord(task.records[0]);
    if(id===0)continue;
    const owner=this.bindings.eventModels;
    if(!owner)throw Error('Native 0736D0 EVTMDL model owner unavailable');
    new DataView(task.memory.buffer).setInt32(104,id,true);
    resource.attachConsumer(()=>releaseNativeEventModel(task,owner));
    await owner.preload(id);
    if(!current())throw Error('Native EVTMDL resource preparation cancelled');
   }else if(task.type===25){
    const owner=this.bindings.eventParticles;
    if(!owner)throw Error('Native 073710 EVTPTC shared particle owner unavailable');
    resource.attachConsumer(()=>endNativeEventParticle(task));
    for(const row of task.records){
     const name=nativeEventParticleName(row),id=name?owner.resources.effectId(name):null;
     if(id!==null&&!owner.resources.effects.has(id))await owner.resources.effect(id);
     if(!current())throw Error('Native EVTPTC resource preparation cancelled');
    }
   }else if(task.type===26){
    if(!this.bindings.eventSound)throw Error('Native 06ED80 EVTSE audio owner unavailable');
    resource.attachConsumer(()=>endNativeEventSound(task));
   }else if(eventPlacementTypes.has(task.type)){
    if(!this.bindings.eventPlacements)throw Error('Native 086B50 posted placement owner unavailable');
    await this.bindings.eventPlacements.prepareEventPlacements(resource,task,current);
   }else if(task.type!==22&&task.type!==27&&task.type!==28&&task.type!==29&&!eventLookupTypes.has(task.type)){
    throw Error('Native086B50 event task setup unavailable: '+task.type);
   }
  }
 }
 private motionClock(delta:number){return {integerDelta:delta,floatingDelta:this.runtime.getFloat32(0x802ca0-0x760750,true)};}
 private sampleAnimation(resource:NativeEventDataResource,record:SceneAnimationRecord,sample:NativeEventSample,delta:number){
  if(record.type==='OBJTYP_EVTCOLOR'){resource.runtime.sampleColor(record,sample,this.runtime);return;}
  if(record.type==='OBJTYP_EVTPTC'){
   const task=resource.runtime.tasks[record.chunk];
   if(!this.bindings.eventParticles||!task?.active||task.type!==25||task.records[sample.index]!==record.data)
    throw Error('Native 074C10 EVTPTC task/record mismatch');
   const clock=this.motionClock(delta);
   sampleNativeEventParticle(task,resource.runtime.tasks,sample,this.bindings.eventParticles,{...clock,normalizedDelta:Math.fround(clock.floatingDelta/32)});
   return;
  }
  if(record.type==='OBJTYP_EVTSE'){
   const task=resource.runtime.tasks[record.chunk];
   if(!this.bindings.eventSound||!task?.active||task.type!==26||task.records[sample.index]!==record.data)
    throw Error('Native 074CC0 EVTSE task/record mismatch');
   sampleNativeEventSound(task,record,sample,this.bindings.eventSound);
   return;
  }
  const clock=this.motionClock(delta);
  if(record.type==='OBJTYP_DSOCHR'){
   const task=resource.runtime.tasks[record.chunk];
   if(!this.bindings.eventCharacters||!task?.active||task.type!==23||task.records[sample.index]!==record.data)
    throw Error('Native 0749D0 DSOCHR task/record mismatch');
   sampleNativeEventCharacter(task,sample,this.bindings.eventCharacters,this.tables,clock,this.contexts.globals.world.flags);
   return;
  }
  if(record.type==='OBJTYP_EVTMDL'){
   const task=resource.runtime.tasks[record.chunk];
   if(!task?.active||task.type!==24||task.records[sample.index]!==record.data)
    throw Error('Native 074B30 EVTMDL task/record mismatch');
   sampleNativeEventModel(task,resource.runtime.tasks,sample,this.bindings.eventModels,clock);
   return;
  }
  if(record.type!=='OBJTYP_DSOMAP'){resource.runtime.sampleCamera(record,sample);return;}
  const task=resource.runtime.tasks[record.chunk];
  if(!task?.active||task.type!==21||task.records[sample.index]!==record.data)
   throw Error('Native 074E70 map task/record mismatch');
  task.current=record.data;
  new DataView(task.memory.buffer).setUint32(40,sample.flags,true);
  if(sample.setup)return;
  const visible=!(record.data[112]&8)||!(sample.flags&0x19);
  this.runtime.setInt32(0x7ebbc0-0x760750,visible?3:0,true);
 }
}
