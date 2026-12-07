import {NativeEventTasks,type NativeEventManager,type NativeEventScriptRegistry} from './native-event-tasks.ts';
import {NativeEventFile,NativeSceneTables,type Placement,type SceneAnimationRecord,type MScriptRecord} from './scene-data.ts';import type {NativeContextResource} from './native-script-context.ts';
import {decodeRectVolumes,type RectVolume} from './world-interaction.ts';
import {isPreparedEvent,readPreparedEvent} from './prepared-event.ts';
import {NativeEventTimeline,type NativeEventTimeControl} from './event-timeline.ts';
/** Data/lifetime side of04EE90/04B870. Reuses recovered converters and retains
 * raw source only when the decoder still references it. Task execution/actor
 * construction are explicit later owners.
 * Unknown native chunk converters never become successful empty data. */
export class NativeEventDataResource implements NativeContextResource {
 readonly flags:number;readonly id:number;private source:Uint8Array;private decoded?:NativeEventFile;private closing?:Promise<void>;private runtimeReady=false;private failure:unknown;private consumers:(()=>void|Promise<void>)[]=[];
 placements:Placement[]=[];animations:SceneAnimationRecord[][]=[];scripts:MScriptRecord[][]=[];volumes:RectVolume[]=[];
 readonly timeControl:NativeEventTimeControl={frozen:false,releaseRequested:false};
 readonly runtime:NativeEventTasks; constructor(id:number,flags:number,source:Uint8Array,manager:NativeEventManager=null,scripts?:NativeEventScriptRegistry){this.id=id;this.flags=flags;this.source=source;this.runtime=new NativeEventTasks(manager,scripts);}
 get ready(){return this.runtimeReady&&!this.closing;}
 get file(){if(!this.decoded)throw Error('Native EV data is not prepared or has been released');return this.decoded;}
 async prepare(){
  if(this.closing)throw Error('Native EV resource already closing or disposed');
  if(this.failure)throw this.failure;
  if(this.runtimeReady)return;
  const prepared=isPreparedEvent(this.source)?readPreparedEvent(this.source):undefined;
  const file=new NativeEventFile(prepared??this.source);
  const supported=new Set(['OBJTYP_POST_PLY','OBJTYP_POST_ENM','OBJTYP_POST_OBJ','OBJTYP_POST_PTC','OBJTYP_POST_WCM','OBJTYP_POST_TBX','OBJTYP_DSOMAP','OBJTYP_DSOCHR','OBJTYP_EVTMDL','OBJTYP_EVTSE','OBJTYP_EVTCOLOR','OBJTYP_EVTPTC','OBJTYP_EVCAMPOS','OBJTYP_EVCAMTRG','OBJTYP_MSCRIPT','OBJTYP_RECT00','OBJTYP_PLIST']);
  for(const c of file.chunks)if(!supported.has(c.name))throw Error('Native EV chunk converter unavailable: '+c.name);
  const placements=file.placements(),animations=file.animationTracks(),scripts=file.mscriptTracks();
  const volumes=prepared?.volumes??decodeRectVolumes(this.source,file);
  this.decoded=file;this.placements=placements;this.animations=animations;this.scripts=scripts;this.volumes=volumes;
  try{
   this.runtime.initialize(this);
   this.runtimeReady=true;
   if(prepared)this.source=new Uint8Array(0);
  }
  catch(error){this.failure=error;throw error;}
 }
 attachConsumer(dispose:()=>void|Promise<void>){if(this.closing||typeof dispose!=='function')throw Error('Native EV consumer lifetime required');this.consumers.push(dispose);}
 dispose(){return this.closing??=Promise.resolve().then(()=>this.destroy());}
 private async destroy(){
  const errors:unknown[]=[];
  for(const dispose of this.consumers){try{await dispose();}catch(error){errors.push(error);}}
  this.consumers=[];
  try{this.runtime.dispose();}
  finally{this.decoded=undefined;this.source=new Uint8Array(0);this.placements=[];this.animations=[];this.scripts=[];this.volumes=[];}
  if(errors.length===1)throw errors[0];
  if(errors.length)throw new AggregateError(errors,'Native EV consumers failed to release');
 }
}
export async function loadNativeEventResource(tables:NativeSceneTables,id:number,load:(path:string)=>Promise<Uint8Array>,manager:NativeEventManager,scripts?:NativeEventScriptRegistry){if(manager===undefined)throw Error('Native EV manager owner must be explicit');const record=tables.event(id);return new NativeEventDataResource(id,record.flags,await load('data/_evt/'+record.file),manager,scripts);}

/** 04F930/04F4B0 filter the prepared event to camera tasks. DSOCHR rows
 * in these cinematics are independent of the task's staged motion banks. */
export function nativeCinematicCameraTimeline(resource:NativeEventDataResource){
 const staticChunks=new Set<number>();
 for(const task of resource.runtime.tasks){
  if(task.type===23)staticChunks.add(task.chunk);
  else if(task.type!==27&&task.type!==28)throw Error('Native 04F4B0 unexpected cinematic EV task '+task.type);
 }
 return new NativeEventTimeline(resource.file,{staticChunks,dialogueBusy:()=>false,
  script:()=>{throw Error('Native 04F4B0 cinematic EV unexpectedly dispatched LIN');},
  animation:(record,sample)=>resource.runtime.sampleCamera(record,sample),
 },undefined,resource.timeControl);
}


