import type {EventScriptAdapters,EventScriptSession} from './event-script-session.ts';
import type {LinMachine} from './lin-machine.ts';
import type {NativeEventDataResource} from './native-event-resource.ts';
import type {NativeEventPlayback} from './native-event-playback.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativeScriptGlobals} from './native-script-globals.ts';

type Bindings=Pick<EventScriptAdapters,'loadScript'|'createHost'|'dialogueBusy'|'beforeScriptDispatch'>&{
 clock:()=>{delta:number;frame:number};
 enter:()=>void;
 leave:()=>void;
 clearVoice:()=>void;
 requireMap:(name:string)=>void;
 holdScript:()=>boolean;
};

/** 09E8DC restores the ordinary path after AF910 releases the event. */
export function finishNativeInlineEvent(globals:NativeScriptGlobals,leave:()=>void){
 if(!(globals.scriptFlags&0x80000))return;
 globals.scriptFlags=(globals.scriptFlags&~0x80000)>>>0;
 leave();
 globals.world.flags=(globals.world.flags&~0x10)>>>0;
}

/** 09E860 plays an already owned EV while the ordinary mode remains installed. */
export class NativeInlineEvent {
 private current?:{resource:NativeEventDataResource;parent:LinMachine;session?:EventScriptSession};
 private readonly contexts:NativeScriptContexts;
 private readonly playback:NativeEventPlayback;
 private readonly bindings:Bindings;
 constructor(contexts:NativeScriptContexts,playback:NativeEventPlayback,bindings:Bindings){
  this.contexts=contexts;this.playback=playback;this.bindings=bindings;
 }
 get preparing(){return this.current?.session?.preparing??false;}
 get childActive(){return (this.current?.session?.contextDepth??0)>0;}
 get session(){return this.current?.session;}
 async settled(){await this.current?.session?.settled();}
 private get globals(){return this.contexts.globals;}
 finish(){finishNativeInlineEvent(this.globals,this.bindings.leave);}
 begin(resource:NativeEventDataResource,parent:LinMachine):Promise<void>|undefined{
  if(this.current){
   if(this.current.resource!==resource||this.current.parent!==parent||!this.current.session)
    throw Error('Native 09E860 another inline EV owns playback');
   return;
  }
  if(this.globals.scriptFlags&0x80000)throw Error('Native 09E860 inline EV flag has no owner');
  const events=this.contexts.events,parentDepth=this.contexts.host.depth;
  const current:NonNullable<NativeInlineEvent['current']>={resource,parent};
  this.current=current;
  const valid=()=>this.current===current&&resource.ready&&this.contexts.host.depth===parentDepth&&this.contexts.events===events;
  return (async()=>{
   try{
    await this.playback.prepare(resource,valid,async name=>this.bindings.requireMap(name));
    if(!valid())throw Error('Native 09E860 inline event preparation cancelled');
    const session=this.playback.createSession(resource,{...this.bindings,parentDepth},()=>this.bindings.clock().delta);
    current.session=session;
    resource.attachConsumer(()=>{if(this.current===current)this.current=undefined;});
    this.bindings.enter();
    this.globals.world.flags=(this.globals.world.flags|0x10)>>>0;
    this.globals.scriptFlags=(this.globals.scriptFlags|0x80000)>>>0;
    const {delta,frame}=this.bindings.clock();
    await this.playback.start(resource,session,delta,frame,valid);
    this.bindings.clearVoice();
   }catch(error){
    try{if(valid())await this.contexts.releaseEvent(resource.id);}
    finally{
     if(current.session)this.finish();
     if(this.current===current)this.current=undefined;
    }
    throw error;
   }
  })();
 }
 advanceParent(){
  const current=this.current,session=current?.session;
  if(!current||!session)throw Error('Native 086E70 inline event owner unavailable');
  this.checkScript();
  const {delta,frame}=this.bindings.clock();
  const active=session.updateInlineTimeline(delta,frame);
  this.playback.publishCamera(current.resource);
  if(active)return false;
  this.contexts.retainPlayedEvent(current.resource);
  return true;
 }
 advanceChild(acknowledging=false){
  const session=this.current?.session;
  if(!session||!this.childActive)throw Error('Native A3DB0 inline child unavailable');
  this.checkScript();
  const {delta,frame}=this.bindings.clock();
  const result=session.update(delta,frame,{holdTimeline:true,holdScript:this.bindings.holdScript(),acknowledging});
  this.checkScript();
  return result;
 }
 checkScript(){
  const session=this.current?.session;
  if(session?.phase==='faulted'||session?.phase==='blocked')throw Error(session.error??'Native inline MSCRIPT stopped');
 }
}
