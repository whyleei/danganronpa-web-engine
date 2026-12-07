import {NativePoolActor,type NativeActorPool} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeEmitterHandle} from './native-bpe-runtime.ts';
import {publishNativeCameraLook,type NativeVector} from './native-camera.ts';
import type {NativeCharacterPreloader} from './native-character-preload.ts';
import {nativeDangerCircleWork,NATIVE_DEATH_RESCUE_UI,nativeEndingCircleTiming} from './native-death-rescue.ts';
import {loadNativeEventResource,nativeCinematicCameraTimeline,type NativeEventDataResource} from './native-event-resource.ts';
import type {NativeVoice} from './native-event-sound.ts';
import type {NativeGameState} from './native-game-state.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
import type {NativeModelPose} from './native-model-pose.ts';
import type {NativePlayerCreation} from './native-player-creation.ts';
import {bindNativePlayerMotionBanks,requestNativePlayerMotion} from './native-player-motion-request.ts';
import type {NativePlayerStartupGlobals} from './native-player-state.ts';
import type {NativeRandom} from './native-random.ts';
import type {NativeSceneTables} from './scene-data.ts';
import {nativeControllerCameraActor} from './native-scene-lifecycle.ts';
import type {NativeUiResources} from './native-ui-resource.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {WorldPoint} from './native-world-state.ts';

const f=Math.fround;
export const NATIVE_BIG_BANG_END_EVENT=1164;
export const NATIVE_BIG_BANG_END_LIN=[84,103,5] as const;
export const NATIVE_BIG_BANG_END_BANKS=[[1,136],[4,137],[81,139],[5,138]] as const;
export const NATIVE_BIG_BANG_END_EFFECTS=[59,90,91,117,183] as const;
export const NATIVE_BIG_BANG_END_CUES=[87,96,1026,1118,1119,1122,1124] as const;
export const NATIVE_BIG_BANG_END_VOICES=[{speaker:1,bank:7,line:73},{speaker:0,bank:7,line:25}] as const;
type Sound={stop:()=>void;setControl:(name:string,value:number)=>void};
type Phase='cover'|'opening'|'circle'|'feedback'|'closing'|'follow-up';
type Bindings<T,U>={
 globals:NativePlayerStartupGlobals;game:NativeGameState;memory:Uint8Array;params:Uint8Array;characters:Uint8Array;
 pool:NativeActorPool<T>;creation:NativePlayerCreation<T>;preload:NativeCharacterPreloader;
 motion:NativeModelMotion;pose:()=>NativeModelPose;placement:NativeActorPlacement;
 tables:NativeSceneTables;readEvent:(path:string)=>Promise<Uint8Array>;ui:NativeUiResources<U>;random:NativeRandom;
 fade:(out:boolean,ticks:number,palette:number)=>void;fadeBusy:()=>boolean;
 enterWorld:()=> (completed:boolean)=>void;overlay:(value:boolean)=>void;danger:(stage:0|1|4|7)=>void;
 cue:(id:number)=>void;voice:(voice:NativeVoice)=>void;startClock:()=>Sound;
 effect:(id:number,position:WorldPoint,size:number)=>NativeEmitterHandle|undefined;
 loadFollowUp:(current:()=>boolean)=>Promise<void>;finish:(boss:NativePoolActor)=>void;
};
type Scene={
 phase:Phase;boss:NativePoolActor;generation:number;originalPause:number;ready:boolean;coverStarted:boolean;cameraStarted:boolean;
 timing:ReturnType<typeof nativeEndingCircleTiming>;
 actors:NativePoolActor[];attachment?:NativePoolActor;event?:NativeEventDataResource;
 leases:Map<NativePoolActor,number>;
 timeline?:ReturnType<typeof nativeCinematicCameraTimeline>;slots:number[];restore?:(completed:boolean)=>void;
 smokeTime:number;clockSound?:Sound;round:number;remaining:number;feedback:number;ringVisible:boolean;emitters:Set<NativeEmitterHandle>;
 projectile?:{emitter:NativeEmitterHandle;position:[number,number,number];velocity:NativeVector};
 failure?:{cause:unknown};
};

/** Task 22 plays the authored staged motion banks, two timing prompts and
 * the camera-only subset of EVENT1164 before publishing its follow-up LIN. */
export class NativeBigBangEnding<T,U>{
 private current?:Scene;
 private pending?:Promise<void>;
 private retiring?:Promise<void>;
 private readonly view:DataView;
 private readonly parameterBase:number;
 private readonly cameraMemory:DataView;
 private readonly b:Bindings<T,U>;
 constructor(b:Bindings<T,U>){
  this.b=b;
  this.view=new DataView(b.params.buffer,b.params.byteOffset,b.params.byteLength);
  this.parameterBase=Number(this.view.getBigUint64(24,true));
  this.cameraMemory=new DataView(b.memory.buffer,b.memory.byteOffset,b.memory.byteLength);
 }
 get active(){return !!this.current;}
 get phase(){return this.current?.phase;}
 async settled(){await this.pending;await this.retiring;}
 start(){
  if(this.current)return;
  if(this.retiring)throw Error('Native 04B7D0 previous task still closing');
  const b=this.b,boss=nativeControllerCameraActor(b.pool.lifecycle.players);
  if(!(boss instanceof NativePoolActor)||boss.characterId!==81||!b.pool.lifecycle.owns(boss))
   throw Error('Native 04B7D0 directed Big Bang actor unavailable');
  const level=Number(b.game.hasSkill(26))+Number(b.game.hasSkill(27));
  const scene:Scene={phase:'cover',boss,generation:boss.allocationGeneration,originalPause:b.globals.readWord(0x802be8)&2,
   timing:nativeEndingCircleTiming(b.params,level),ready:false,actors:[],leases:new Map(),slots:[],smokeTime:0,
   coverStarted:false,cameraStarted:false,round:0,remaining:0,feedback:0,ringVisible:false,emitters:new Set()};
  this.current=scene;
  this.launch(scene,async()=>{
   for(const [id,bank] of NATIVE_BIG_BANG_END_BANKS){
    await b.preload.prepare(id);
    if(this.current!==scene)return;
    await b.preload.prepareMotionSet(bank);
    if(this.current!==scene)return;
   }
   await b.pool.resources.ensureEventModel(19);
   for(const id of NATIVE_BIG_BANG_END_EFFECTS){
    if(this.current!==scene)return;
    await b.pool.resources.effect(id);
   }
   if(this.current!==scene)return;
   const event=await loadNativeEventResource(b.tables,NATIVE_BIG_BANG_END_EVENT,b.readEvent,null);
   if(this.current!==scene){await event.dispose();return;}
   scene.event=event;
   await event.prepare();
   if(this.current!==scene)return;
   scene.timeline=nativeCinematicCameraTimeline(event);
   for(const file of NATIVE_DEATH_RESCUE_UI[level]){
    const slot=await b.ui.loadTexture(file,22);
    if(this.current!==scene){b.ui.releaseTexture(slot);return;}
    scene.slots.push(slot);
   }
   scene.ready=true;
  });
 }
 private launch(scene:Scene,operation:()=>Promise<void>){
  this.pending=operation().catch(cause=>{if(this.current===scene)scene.failure={cause};}).finally(()=>{this.pending=undefined;});
 }
 private createActor(scene:Scene,id:number,bank:number,clock:NativeWorldClock){
  const b=this.b,actor=b.creation.createResidentCharacter(id);
  if(!actor)throw Error('Native 04D390 ending actor unavailable '+id);
  scene.leases.set(actor,actor.allocationGeneration);
  try{
   if(actor.physics){b.pool.releaseBody(actor.physics);actor.physics=null;}
   b.placement.place(actor,[0,0,500],0);
   const model=actor.model!;
   if(id===81){model.float(120,1);model.float(124,1);}
   model.flags=(model.flags&~2)|0x40;
   for(const child of actor.attachments)if(child?.model)child.model.flags|=0x40;
   if(id===1){
    const weapon=actor.attachments[2]?.model;
    if(!weapon)throw Error('Native 04D59A ending weapon unavailable');
    weapon.float(120,0);weapon.float(124,0);
   }
   bindNativePlayerMotionBanks(b.pool,actor,b.characters,bank);
   this.request(actor,0,clock);
   return actor;
  }catch(error){this.release(scene,actor);throw error;}
 }
 private request(actor:NativePoolActor,clip:number,clock:NativeWorldClock){
  const {motion}=this.b,model=actor.model!;
  if(!motion.findClip(model,clip))throw Error('Native 04D390 missing ending clip '+actor.characterId+'/'+clip);
  requestNativePlayerMotion(actor,clip,0,true,true,motion);
  for(const part of [actor,...actor.attachments.slice(0,2)])if(part?.model)motion.update(part.model,clock);
 }
 private publishOpening(scene:Scene,clock:NativeWorldClock){
  const b=this.b,g=b.globals;
  scene.restore=b.enterWorld();
  for(const [id,bank] of NATIVE_BIG_BANG_END_BANKS.slice(0,3))scene.actors.push(this.createActor(scene,id,bank,clock));
  scene.attachment=b.pool.allocate(19,1)??undefined;
  if(scene.attachment)scene.leases.set(scene.attachment,scene.attachment.allocationGeneration);
  const model=scene.attachment?.model;
  if(!model)throw Error('Native 04D61E ending attachment unavailable');
  model.parent=scene.actors[1].model;model.word(224,34);
  b.overlay(false);
  g.word(0x802be8,g.readWord(0x802be8)&~2);
  for(let i=0;i<6;i++)g.float(0x802cc4+4*i,f(f(this.view.getInt32(this.parameterBase+4*(187+i),true)*f(.01))+(i===2||i===5?500:0)));
  publishNativeCameraLook(g);
  scene.phase='opening';b.cue(1118);
 }
 private release(scene:Scene,actor:NativePoolActor){
  const b=this.b;
  const generation=scene.leases.get(actor);
  scene.leases.delete(actor);
  if(actor.allocationGeneration!==generation||!b.pool.lifecycle.owns(actor))return;
  b.creation.releaseAttachments(actor);b.pool.lifecycle.release(actor);
 }
 private bone(actor:NativePoolActor,bone:number,clock:NativeWorldClock,offset:NativeVector=[0,0,0]){
  const pose=this.b.pose(),model=actor.model!;
  pose.evaluate(model,clock);
  return pose.bonePoint(model,bone,offset);
 }
 private startCircle(scene:Scene){
  for(const actor of scene.actors)this.speed(actor,0);
  scene.phase='circle';scene.remaining=scene.timing.duration;
  scene.clockSound=this.b.startClock();this.b.danger(1);
 }
 private speed(actor:NativePoolActor,speed:number){
  for(const part of [actor,...actor.attachments.slice(0,2)])if(part?.model?.channels[0])part.model.channels[0].speed=speed;
 }
 private advanceCircle(scene:Scene,clock:NativeWorldClock,pressed:boolean){
  const {timing}=scene;
  if(scene.phase==='circle'){
   if(pressed&&timing.end<=scene.remaining&&scene.remaining<=timing.start){
    scene.feedback=960;scene.phase='feedback';this.b.cue(1122);
   }else{
    scene.remaining=f(scene.remaining-32);
    if(scene.remaining<=0)scene.remaining=f(scene.remaining+timing.duration);
   }
   scene.clockSound?.setControl('deadCircle_speed',f(scene.remaining/timing.duration));
   scene.ringVisible=true;
   return;
  }
  if(scene.feedback>0){scene.ringVisible=(Math.trunc(scene.feedback/160)&1)===0;scene.feedback-=clock.integerDelta;return;}
  scene.clockSound?.stop();scene.clockSound=undefined;
  for(const actor of scene.actors)this.speed(actor,32);
  this.b.danger(scene.round===0?7:4);this.b.voice(NATIVE_BIG_BANG_END_VOICES[Math.min(scene.round,1)]);
  scene.round++;scene.phase='opening';
 }
 private smoke(scene:Scene,clock:NativeWorldClock){
  if(scene.smokeTime>0){scene.smokeTime-=clock.integerDelta;return;}
  const {random}=this.b;
  const angle=f(f(f(random.inclusive(-60,60)*f(2*Math.PI))/360)-f(Math.PI/2));
  const position=this.bone(scene.actors[2],5,clock,[f(f(Math.cos(angle))*2),f(f(Math.sin(angle))*2),random.float(.5,3.5)]);
  this.effect(scene,183,position,f(random.float(0,.6)+f(.7)));
  scene.smokeTime=32*random.inclusive(30,90);
 }
 private effect(scene:Scene,id:number,position:WorldPoint,size:number){
  for(const emitter of scene.emitters)if(!emitter.alive())scene.emitters.delete(emitter);
  const emitter=this.b.effect(id,position,size);
  if(emitter)scene.emitters.add(emitter);
  return emitter;
 }
 private openingMarkers(scene:Scene,clock:NativeWorldClock){
  const b=this.b,[hero,companion,boss]=scene.actors,main=hero.model!.channels[0]!,support=companion.model!.channels[0]!;
  if(!scene.attachment)return;
  if((support.flags&4)&&(support.commands&0x200)){
   b.cue(1124);this.effect(scene,59,this.bone(scene.attachment,2,clock),1);
  }
  if((main.flags&4)&&(main.commands&0x1000))b.cue(87);
  const flight=scene.projectile;
  if(flight){
   for(let i=0;i<3;i++)flight.position[i]=f(flight.position[i]+f(flight.velocity[i]*clock.normalizedDelta));
   flight.emitter.move(flight.position);
  }
  if(!(main.flags&4))return;
  if(main.commands&0x1000000){
   if(flight){this.effect(scene,91,flight.position,1);flight.emitter.stop();scene.projectile=undefined;b.cue(96);}
   else{
    const weapon=hero.attachments[2];
    if(!weapon)throw Error('Native 04CEBC ending bullet origin unavailable');
    const position=this.bone(weapon,2,clock),target=this.bone(boss,8,clock);
    this.effect(scene,117,position,1);
    const emitter=this.effect(scene,90,position,1);
    const velocity:NativeVector=[0,1,2].map(i=>f(f(target[i]-position[i])*f(1/26))) as [number,number,number];
    if(emitter)scene.projectile={emitter,position,velocity};
   }
  }else if(main.commands&0x2000000)this.startCircle(scene);
 }
 advance(clock:NativeWorldClock,frame:number,pressed:boolean,movieStarted=false){
  const scene=this.current,b=this.b;
  if(!scene)return;
  try{
   if(scene.failure)throw Error('Native 04B7D0 ending task failed',{cause:scene.failure.cause});
   for(const [actor,generation] of scene.leases)
    if(actor.allocationGeneration!==generation||!b.pool.lifecycle.owns(actor))throw Error('Native 04C340 ending cast is stale');
   switch(scene.phase){
    case 'cover':
     if(!scene.coverStarted){
      scene.coverStarted=true;
      b.globals.word(0x802be8,b.globals.readWord(0x802be8)|2);
      b.fade(true,30,11);
     }
     if(scene.ready&&!b.fadeBusy())this.publishOpening(scene,clock);
     return;
    case 'circle':case 'feedback':this.advanceCircle(scene,clock,pressed);return;
    case 'opening':case 'closing':{
     if(!scene.cameraStarted){
      scene.timeline!.start(0,frame,false);scene.cameraStarted=true;
      b.fade(false,0,0);b.danger(0);
     }
     scene.timeline!.update(clock.integerDelta,frame);
     scene.event!.runtime.publishCamera(this.cameraMemory,500);
     publishNativeCameraLook(b.globals);
     this.smoke(scene,clock);
     if(scene.phase==='opening')this.openingMarkers(scene,clock);
     if(scene.phase!=='opening'&&scene.phase!=='closing')return;
     if(!(scene.actors[0].model!.channels[0]!.flags&1))return;
     if(scene.phase==='opening'){
      if(scene.attachment){this.release(scene,scene.attachment);scene.attachment=undefined;}
      this.release(scene,scene.actors[1]);
      scene.actors[1]=this.createActor(scene,5,138,clock);
      this.request(scene.actors[0],1,clock);this.request(scene.actors[2],1,clock);
      scene.phase='closing';
     }else{
      scene.phase='follow-up';this.launch(scene,()=>b.loadFollowUp(()=>this.current===scene));
     }
     return;
    }
    case 'follow-up':
     if(this.pending||!movieStarted)return;
     if(!b.pool.lifecycle.owns(scene.boss)||scene.boss.allocationGeneration!==scene.generation)
      throw Error('Native 04D8E0 ending boss is stale');
     this.releaseScene(true);b.finish(scene.boss);b.cue(1026);
   }
  }catch(error){this.dispose();throw error;}
 }
 work(){
  const scene=this.current,b=this.b;
  if(!scene||!['circle','feedback'].includes(scene.phase))return [];
  const fraction=scene.ringVisible?scene.remaining/scene.timing.duration:undefined;
  return nativeDangerCircleWork(b.ui,scene.slots,b.game.playerBattery,b.globals,fraction);
 }
 dispose(){this.releaseScene(false);}
 private releaseScene(completed:boolean){
  const scene=this.current;
  if(!scene)return;
  this.current=undefined;
  const b=this.b,g=b.globals,pending=this.pending;
  try{
   scene.clockSound?.stop();
   for(const emitter of scene.emitters)emitter.stop();
   if(scene.attachment)this.release(scene,scene.attachment);
   for(const actor of scene.actors.reverse())this.release(scene,actor);
   for(const slot of scene.slots)b.ui.releaseTexture(slot);
  }finally{
   try{scene.restore?.(completed);}
   finally{
    g.word(0x802be8,(g.readWord(0x802be8)&~2)|scene.originalPause);
    this.retiring=(async()=>{try{await pending;await scene.event?.dispose();}finally{this.retiring=undefined;}})();
   }
  }
 }
}
