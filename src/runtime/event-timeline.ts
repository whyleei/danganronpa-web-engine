import {NativeEventFile,type MScriptRecord,type SceneAnimationRecord} from './scene-data.ts';

export type NativeEventSample={flags:number;index:number;durationTicks:number;elapsedTicks:number;frozen:boolean;initial:boolean;setup:boolean};

export type EventTimelineCallbacks={
 /** 0865D0 -> A4770 is dialogue flags, NOT generic LIN/movie activity. */
 dialogueBusy():boolean;
 script(record:MScriptRecord):void;
 /** Explicit recovered object backend. Without it mixed EV files still stop. */
 animation?(record:SceneAnimationRecord,sample:NativeEventSample):void;
 animationEnd?(record:SceneAnimationRecord):void;
 /** Mode-owned chunks executed through 086670 rather than sampled tracks. */
 staticChunks?:ReadonlySet<number>;
};
type Track={records:readonly (MScriptRecord|SceneAnimationRecord)[];enabled:boolean;ticks:number;index:number;lastTriggered:number};
export type EventDispatchClock={lastScriptFrame:number};
export type NativeEventTimeControl={frozen:boolean;releaseRequested:boolean};
/** 09EDB0 writes the selected EV's clock gate, including before its first sample. */
export function controlNativeEventTime(control:NativeEventTimeControl,mode:number){
 if(mode!==0&&mode!==1)throw Error('Event control mode not recovered');
 control.frozen=mode===1;
 if(mode===0)control.releaseRequested=true;
}
/** MSCRIPT subset of CEvtHnd, 04ECD0/086F00/086E70/074DA0. Unsupported
 * EV object types are rejected before creating tracks. This is an event clock,
 * not an alternative scene renderer or a complete EV8 object interpreter. */
export class NativeEventTimeline {
 readonly tracks:Track[];
 activeCount=0;limitTicks=0;progressCount=0;
 get frozen(){return this.timeControl.frozen;}
 get releaseRequested(){return this.timeControl.releaseRequested;}
 private started=false;private dispatchClock:EventDispatchClock;
 private callbacks:EventTimelineCallbacks;
 private readonly timeControl:NativeEventTimeControl;
 constructor(file:NativeEventFile,callbacks:EventTimelineCallbacks,dispatchClock:EventDispatchClock={lastScriptFrame:0},
  timeControl:NativeEventTimeControl={frozen:false,releaseRequested:false}){
  const animation=file.animationTracks(),supported=new Set(animation.map(t=>t[0]?.chunk));
  const unsupported=file.chunks.find((c,i)=>c.name!=='OBJTYP_MSCRIPT'&&!callbacks.staticChunks?.has(i)&&(!callbacks.animation||!supported.has(i)));if(unsupported)throw new Error('EV timeline object not recovered: '+unsupported.name);
  if(!Number.isSafeInteger(dispatchClock.lastScriptFrame)||dispatchClock.lastScriptFrame<0)throw new Error('Invalid shared event frame guard');
  this.timeControl=timeControl;this.dispatchClock=dispatchClock;this.callbacks=callbacks;this.tracks=[...file.mscriptTracks(),...animation].filter(records=>!callbacks.staticChunks?.has(records[0]?.chunk)).sort((a,b)=>(a[0]?.chunk??0)-(b[0]?.chunk??0)).map(records=>({records,enabled:records.length>0,ticks:0,index:0,lastTriggered:-1}));
 }
 /** 086F00's initial pump sets flag40, suppressing script dispatch. */
 start(nativeDelta:number,frame:number,initialPump=true){if(this.started)throw new Error('Event timeline already started');this.validate(nativeDelta,frame);this.started=true;this.activeCount=1;this.progressCount=0;
  // 04F010 emits one setup callback before 086F00's initial pump.
  for(const t of this.tracks){const r=t.records[0];if(r&&'type'in r)this.callbacks.animation!(r,{flags:0x22|(r.startFrame>0?8:0),index:0,durationTicks:32*(r.endFrame-r.startFrame),elapsedTicks:0,frozen:this.frozen,initial:true,setup:true});}
  if(initialPump)this.pump(nativeDelta,frame,true);}
 update(nativeDelta:number,frame:number){if(!this.started)throw new Error('Event timeline not started');this.validate(nativeDelta,frame);if(this.releaseRequested&&!this.progressCount)this.limitTicks=0;this.activeCount=0;this.progressCount=0;this.pump(nativeDelta,frame,false);return this.activeCount;}
 /** 7029 mode0 clears freeze and requests release of a gated frame limit;
  * mode1 freezes time. The ID is resolved by the owning runtime first. */
 control(mode:number){controlNativeEventTime(this.timeControl,mode);}
 private validate(delta:number,frame:number){if(!Number.isInteger(delta)||delta<0||delta>192||!Number.isSafeInteger(frame)||frame<0)throw new Error('Invalid event simulation sample');}
 private pump(delta:number,frame:number,initial:boolean){
  for(const t of this.tracks){if(!t.enabled)continue;
   const row=t.records[t.index],script=!('type'in row);
   if(script&&this.callbacks.dialogueBusy()&&!this.limitTicks&&!this.releaseRequested){this.activeCount++;continue;}
   if(!this.frozen)t.ticks+=delta+1;
   // Native elapsed is calculated BEFORE the shared gate clamps the counter.
   const elapsed=Math.max(32,t.ticks-32*row.startFrame);
   if(this.limitTicks&&t.ticks>=this.limitTicks)t.ticks=this.limitTicks-1;else this.progressCount++;
   const position=Math.trunc(t.ticks/32),before=position<row.startFrame,duration=32*(row.endFrame-row.startFrame);
   if(script&&!initial&&!before&&t.index>t.lastTriggered&&duration>32&&frame!==this.dispatchClock.lastScriptFrame){
    this.callbacks.script(row as MScriptRecord); // failure stops before the entry is marked consumed
    t.lastTriggered=t.index;this.dispatchClock.lastScriptFrame=frame;
    if((row as MScriptRecord).gate){this.timeControl.releaseRequested=false;this.limitTicks=32*row.endFrame;}
   }
   if(!script)this.callbacks.animation!(row as SceneAnimationRecord,{flags:2|(before?8:position>row.endFrame?16:0)|(initial?64:0),index:t.index,durationTicks:duration,elapsedTicks:elapsed,frozen:this.frozen,initial,setup:false});
   // 086E70 returns the counter written by each task's virtual +24.
   // EVTSE/EVTPTC leave it alone. DSOMAP counts only its timed visibility rows.
   if(script||row.type!=='OBJTYP_EVTSE'&&row.type!=='OBJTYP_EVTPTC'&&(row.type!=='OBJTYP_DSOMAP'||row.data[112]&8))
    this.activeCount++;
   if(!before&&Math.trunc(elapsed/32)>row.endFrame-row.startFrame){if(!script)this.callbacks.animationEnd?.(row as SceneAnimationRecord);t.index++;if(t.index>=t.records.length){t.enabled=false;t.index=t.records.length-1;}}
  }
 }
}
