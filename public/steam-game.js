import {SteamGameRoot} from './runtime/steam-game-root.js';
import {NativeWorldLoop} from './runtime/native-world-loop.js';
import {NativeBodySolver,nativePhysicsBootConfiguration} from './runtime/native-body-solver.js';
import {NativeBodyFloorProbe} from './runtime/native-body-floor.js';
import {refreshNativeActorBounds} from './runtime/native-actor-bounds.js';
import {NativeModelPose,prepareNativeCameraFacing} from './runtime/native-model-pose.js';
import {World3D} from './runtime/world3d.js';
import {CharacterObject,nativeModelDrawBucket,prepareNativeModelMaterial} from './runtime/character-object.js';
import {identityMatrix} from './runtime/model-transform.js';
import {writeBnbTransform} from './runtime/bnb-map.js';
import {scriptName} from './runtime/script-host.js';
import {nativeTriggerContains} from './runtime/world-interaction.js';
import {nativeCameraMatrices,nativeShadowView,nativeViewShake} from './runtime/native-camera.js';
import {nativeCameraStick} from './runtime/native-camera-input.js';
import {nativeModelLight} from './runtime/native-map-publish.js';
import {RenderIndependentClock} from './runtime/native-clock.js';
import {createDisplayTransformWriter,interpolateDisplayCamera} from './runtime/presentation-interpolation.js';
import {createRenderScheduler,renderSize,resizeDrawingBuffer} from './performance.js';
import {createSteamSession} from './steam-session.js';
import {createGameMovie} from './game-movie.js';
import {beginNativeMovie,endNativeMovie,nativeMovieBackdrop,nativeMoviePresentation,nativeMovieVolume,steamMovieSource} from './runtime/native-movie.js';

const unavailable=address=>{throw Error('Native '+address+' owner unavailable');};

/** The game entry point owns the scheduler and canvas. The asset provider
 * and the canonical game objects are constructed by the shared factory. */
export async function prepareSteamGame(canvas,controller,notify,{loadCancelled}={}){
 let pendingUi=[],pendingFinisherBackground=[],displayUi=[],displayTextures=new Set();
 let preparedUi=0,inputEdge=false,choiceDirection=0,dialogueAdvanceDelivered=false,teardown;
 let dialogueAdvanceHeld=false,dialogueAutoToggle=false,dialogueLog=false,dialogueRevealHeld=false,dialogueSkipHeld=false,rescuePressed=false,rescueSkipPressed=false;
 let menuInput={},archiveCancel=false,archivePadDirection=0,finisherFireEdge=false,passwordTick=false;
 const session=await createSteamSession({
  canvas,controller,input:true,onProgress:message=>notify({message}),
  pauseEventMovie:()=>movie.pauseForEventChoice(),
  stopEventMovie:()=>movie.stopNativePlayback(),
  takeDialogueInput:()=>{
   const advance=inputEdge;
   inputEdge=false;
   if(advance&&session.dialogue.canAdvance)dialogueAdvanceDelivered=true;
   const direction=choiceDirection;choiceDirection=0;
   const toggleAuto=dialogueAutoToggle;dialogueAutoToggle=false;
   const history=dialogueLog;dialogueLog=false;
   return {advance,advanceHeld:dialogueAdvanceHeld,toggleAuto,history,forceReveal:dialogueRevealHeld,
    skipWait:dialogueSkipHeld,choiceDirection:direction};
  },
  takeArchiveInput:()=>{
   const {up,down,upHeld,downHeld,sort}=menuInput;
   const held=dialogueAdvanceHeld||!!g.readWord(0x80352c)||g.readFloat(0x803520)!==0;
   const sample={confirm:inputEdge,cancel:archiveCancel,direction:choiceDirection||archivePadDirection,up,down,upHeld,downHeld,sort,held};
   inputEdge=archiveCancel=false;choiceDirection=archivePadDirection=0;
   menuInput.sort=false;
   return sample;
  },
  takeControllerChoiceInput:()=>{
   const sample={confirm:inputEdge,up:!!menuInput.up,down:!!menuInput.down,left:!!menuInput.left,right:!!menuInput.right};
   inputEdge=false;choiceDirection=archivePadDirection=0;
   menuInput={...menuInput,up:false,down:false,left:false,right:false};
   return sample;
  },
  takeFinisherInput:()=>{
   const fire=finisherFireEdge;
   finisherFireEdge=false;
   return fire;
  },
  takePasswordInput:keys=>{
   const sample={...menuInput,keys,confirm:inputEdge,cancel:archiveCancel};
   inputEdge=archiveCancel=false;
   return sample;
  },
  stageDraw(quads){pendingUi.push(...quads);}
 });
 const {binding,actors,actorPool,playerStartup:g,players,camera,particles,particleRuntime,screenEffects,globals,modeQueue,mapCache,renderer,gl}=session;
 const movie=createGameMovie({surface:document.querySelector('#movie'),canvas,client:session.assetClient,signal:controller.signal});
 let movieRequest=null,movieSkip=false,lastMovieResume=null,movieFrameTexture;
 function releaseMovieFrame(){
  if(movieFrameTexture===undefined)return;
  renderer.releaseTexture(movieFrameTexture);movieFrameTexture=undefined;
 }
 function advanceMovie(event){
  const machine=session.contexts.execution?.machine;
  if(!machine)unavailable('09C160 LIN movie context');
  // The event mode retains lastEvent during the three post-stop samples.
  if(!movieRequest&&machine.pc!==event.offset)return;
  if(!movieRequest){
   const eventMode=binding.modeState.mode===1&&binding.modeState.submode===1;
   const {skippable,backdrop}=nativeMoviePresentation(event.mode,eventMode);
   const gain=nativeMovieVolume(session.params,event.movieId);
   beginNativeMovie(g,globals,event.mode,session.stopMovieVoice);
   releaseMovieFrame();
   movieRequest={machine,offset:event.offset,backdrop};
   movie.start({...steamMovieSource(event.movieId),skippable,volume:gain<0?undefined:gain/100});
  }else if(movieRequest.machine!==machine||movieRequest.offset!==event.offset)unavailable('09C160 mismatched LIN movie request');
  if(movieSkip)movie.requestSkip();
  if(movie.state==='failed')throw Error('동영상 재생 중단 · '+movie.error?.message,{cause:movie.error});
  if(movie.eventChoiceActive)return;
  if(movie.state!=='finished'&&movie.state!=='skipped')return;
  const reason=movie.state;
  if(movieRequest.backdrop&&(reason==='finished'||movie.hasFrame()))movieFrameTexture=movie.captureFrame(source=>renderer.uploadTexture(source,{clampU:true,clampV:true}));
  movie.release();
  const ev=session.installedMode?.session;
  if(ev?.machine===machine)ev.completeMovie(event.offset);
  else machine.completeMovie(event.offset);
  session.contexts.pc=machine.pc;
  lastMovieResume={reason,from:event.offset,to:machine.pc,tick:root.tickCount};
  endNativeMovie(g,globals);
  movieRequest=null;
 }
 const state={
  get flags(){return binding.world.flags;},
  get markerByte(){return g.readByte(0x802ca9);},
  set markerByte(n){g.byte(0x802ca9,n);},
  get movementDelta(){return g.readFloat(0x7ebcec);},
  set movementDelta(n){g.float(0x7ebcec,n);},
  // Active moving-map angles require the native runtime table. Keep the idle
  // view here; the active map branch is gated before consuming it.
  mapAngleSpeed:0,mapAngles:Array.from({length:4},()=>({firstWord:0,secondWord:0,activeByte:0,angle:0}))
 };
 let solver,clock,pendingCamera,displayCamera,previousCamera,displayState,pendingBeam;
 let captureOwner,captureTexture,captureReplayDraws=0,captureGpuDraws=0;
 let inputSamples=0,lastLin,lastPhase,phase3Count=0,phase4Count=0,phase5Count=0,queueTicks=0,phase3Acknowledgements=0;
 let mapGpuDraws=0,mapFrames=0,mapFrameDraws=0,characterGpuDraws=0,uiGpuDraws=0,fadeGpuDraws=0,gameplayFrames=0,playerFrames=0;
 let shadowGpuDraws=0;
 let movementSamples=0,actionEdges=0,interactiveSamples=0,dialogueAdvances=0,firstCharacterFrame=null;
 let aimSamples=0,fireEdges=0;
 let particleGpuDraws=0,screenEffectGpuDraws=0;
 const volumes=new WeakMap();
 const poses=new NativeModelPose(actorPool);
 session.playerUpdate.bindPose(poses);
 session.bindEventPose(poses);
 const modelWorld=new World3D(renderer);
 const characterViews=new Map(),characterTextures=new Map();
 let previousRoots=new Map(),displayRoots=new Map();
 const displayTransform=createDisplayTransformWriter();
 const sameVector=(a,b)=>a.every((value,i)=>value===b[i]);
 let nextCharacterPart=1;
 function releaseCharacter(model,view){
  view.object.destroy();
  characterViews.delete(model);
  for(const resource of view.resources){
   const entry=characterTextures.get(resource);
   if(!--entry.refs){renderer.releaseTexture(entry.id);characterTextures.delete(resource);}
  }
 }
 function prepareCharacters(frame,integerDelta,shadowTransforms){
  const paused=(binding.world.flags&3)===1;
  const {input,nativeViewProjection}=pendingCamera;
  let modelSequence=0;
  for(const actor of actors.ordered()){
   const {model,stageFlags}=actor;
   if(!model||(stageFlags&6)||paused&&!(stageFlags&0x8000))continue;
   const aimPointer=model===g.aimingPointer?.model;
   if(aimPointer&&pendingBeam?.model!==model)continue;
   if(stageFlags&0x4000)prepareNativeCameraFacing(actor,pendingCamera.input.yaw,pendingCamera.input.pitch);
   if((model.flags&1)||(model.parent&&!(model.parent.flags&0x2000))){
    model.flags=(model.flags&~0x2000)|0x10;
    continue;
   }
   const resource=model.resource;
   if(!resource||!('primitives' in resource.model))unavailable('119900 character GPU packet');
   poses.evaluate(model,clock);
   let view=characterViews.get(model);
   if(!view){
    const slotHandles=new Map(),uploaded=new Set();
    const textures=resource.textures;
    const keep={resources:uploaded,object:null,generation:model.allocationGeneration};
    try{
     for(const slot of new Set(resource.model.primitives.map(p=>p.textureSlot))){
      const boundSlot=model.i16(146+2*slot),authored=textures[slot];
      const texture=authored?.slot===boundSlot?authored:
       [...session.characterResources.textures.values()].find(entry=>entry.slot===boundSlot);
      if(!texture)unavailable('119900 character texture slot '+slot);
      let entry=characterTextures.get(texture.resource);
      if(!entry){
       entry={id:renderer.uploadTexture(texture.resource),refs:0};
       characterTextures.set(texture.resource,entry);
      }
      if(!uploaded.has(texture.resource)){entry.refs++;uploaded.add(texture.resource);}
      slotHandles.set(slot,entry.id);
     }
     keep.object=new CharacterObject(modelWorld,resource.model,nextCharacterPart,slotHandles,true);
     nextCharacterPart+=keep.object.instances.length;
     characterViews.set(model,view=keep);
    }catch(error){
     if(keep.object)keep.object.destroy();
     for(const bitmap of uploaded){const entry=characterTextures.get(bitmap);if(!--entry.refs){renderer.releaseTexture(entry.id);characterTextures.delete(bitmap);}}
     throw error;
    }
   }
   view.object.prepareWorldPose((palette,output)=>poses.renderPalette(model,palette,output));
   if(!aimPointer&&resource.model.uvAnimation)view.object.prepareMaterialUvs(frame,integerDelta,!!(model.bytes[144]&0x20));
   let rootModel=model;
   while(rootModel.parent)rootModel=rootModel.parent;
   let display=displayRoots.get(rootModel);
   if(!display){
    const old=previousRoots.get(rootModel);
    const generation=rootModel.allocationGeneration,revision=rootModel.placementRevision;
    display={generation,revision,position:[...rootModel.position],
     rotation:[rootModel.f32(128),rootModel.f32(132),Math.fround(rootModel.heading+Math.fround(Math.PI/2))],matrix:old?.matrix??identityMatrix()};
    display.previous=old?.generation===generation&&old.revision===revision&&
     !(sameVector(old.position,display.position)&&sameVector(old.rotation,display.rotation))?{position:old.position,rotation:old.rotation}:null;
    displayRoots.set(rootModel,display);
   }
   const radialSurface=aimPointer?undefined:session.shots?.radialSurface(model);
   let blendedOrder;
   for(const [index,instance] of view.object.instances.entries()){
    instance.flags=0;
    instance.presentationTransform=display.matrix;
    const part=resource.model.primitives[index];
    instance.lighting=aimPointer?undefined:nativeModelLight(model,part);
    instance.radialSurface=radialSurface;
    prepareNativeModelMaterial(instance,model,part);
    if(aimPointer){
     if(part.uvGroup!==1||part.materialFlags!==2)unavailable('119900 alternate aiming model material');
     instance.style={uvOffset:pendingBeam.uvOffset,blend:'one-one'};
    }
    instance.blendedOrder=instance.style?(blendedOrder??={
     bucket:nativeModelDrawBucket(model,rootModel,nativeViewProjection,input.yaw,input.near,input.far),
     sequence:++modelSequence
    }):undefined;
   }
   poses.counts.renderModels++;
   model.flags|=0x2000;
   if(model.shadow)shadowTransforms.set(model,display.matrix);
  }
 }
 const mapMatrix=identityMatrix();
 const backgroundPass={transform:identityMatrix(),packets:[]};
 let presentedMap=null;
 const mapInstances=[],mapTextureHandles=new Map();
 const particleTextures=new Map();
 function bindParticleTextures(sprites){
  const wanted=new Set(sprites.map(({texture})=>texture));
  for(const [texture,handle] of particleTextures)if(!wanted.has(texture)){
   renderer.releaseTexture(handle);particleTextures.delete(texture);
  }
  for(const texture of wanted)if(!particleTextures.has(texture))
   particleTextures.set(texture,renderer.uploadTexture(texture)); // 127ED0 uses WRAP for the PTCL64 texture.
 }
 function releaseMapPresentation(){
  for(const {id,mesh} of mapInstances){modelWorld.remove(id);modelWorld.releaseGeometry(mesh);}
  mapInstances.length=0;
  for(const {geometry} of backgroundPass.packets)modelWorld.releaseGeometry(geometry);
  backgroundPass.packets.length=0;
  for(const handle of mapTextureHandles.values())renderer.releaseTexture(handle);
  mapTextureHandles.clear();
  presentedMap=null;
 }
 function bindMapPresentation(map,primary){
  if(primary&&map?.geometry.unsupported)unavailable(map.geometry.unsupported);
  if(map===presentedMap)return;
  releaseMapPresentation();
  if(!map)return;
  const {packets,unsupported}=map.geometry;
  const textures=new Map(map.textures.map(texture=>[texture.sourceSlot,texture]));
  try{
   // 085350 consumes the primary map packets in pass order.
   for(const packet of unsupported?[]:packets.toSorted((a,b)=>a.pass-b.pass)){
    const texture=textures.get(packet.slot);
    if(!texture)throw Error('Native map packet lost its prepared texture');
    let handle=mapTextureHandles.get(texture.resource);
    if(handle===undefined){
     handle=renderer.uploadTexture(texture.resource,{clampU:!texture.parameter1,clampV:!texture.parameter2});
     mapTextureHandles.set(texture.resource,handle);
    }
    const id=-(mapInstances.length+1),mesh=modelWorld.upload(packet.geometry);
    const entry={id,mesh,instance:null};
    mapInstances.push(entry);
    const instance=entry.instance=modelWorld.add(id,mesh,mapMatrix,{tint:[1,1,1,1]});
    instance.texture=handle;
    instance.mapDraw=packet;
   }
   if(map.overlay)for(const packet of map.overlay.background.packets){
    const bitmap=map.overlay.textures.get(packet.slot);
    if(!bitmap)throw Error('Native background packet lost its prepared texture');
    let texture=mapTextureHandles.get(bitmap);
    if(texture===undefined){
     texture=renderer.uploadTexture(bitmap);
     mapTextureHandles.set(bitmap,texture);
    }
    backgroundPass.packets.push({geometry:modelWorld.upload(packet.geometry),texture});
   }
   if(gl.getError()!==gl.NO_ERROR)throw Error('Native map GPU upload failed');
   presentedMap=map;
  }catch(error){releaseMapPresentation();throw error;}
 }
 // 104C00 publishes the initial eye, target and zoom. 085350 replaces
 // near/far/FOV before mode1. Player/camera/map owners later replace these.
 for(const [address,bits] of [[0x802cc8,0x40800000],[0x802ccc,0x40800000],[0x802cd8,0x40000000],
  [0x802cbc,0x3f800000],[0x802cb0,1036831949],[0x802cb4,1120403456],[0x802cf0,1061752795]])g.dword(address,bits);
 const sizeCaps={maxRenderbufferSize:gl.getParameter(gl.MAX_RENDERBUFFER_SIZE),maxViewport:gl.getParameter(gl.MAX_VIEWPORT_DIMS)};

 function currentSolver(){
  const map=session.publisher.active?.collision;
  if(!map)unavailable('FB350 active map collision');
  if(solver?.probe.map!==map)solver=new NativeBodySolver(new NativeBodyFloorProbe(map,0),nativePhysicsBootConfiguration());
  return solver;
 }

 const world=new NativeWorldLoop(state,actorPool.pool,()=>actors.ordered(),{
  // Each async owner publishes its own readiness. In particular 700E
  // loading does not prevent the mode pump or the render stage from running.
  preparation:{pending:false,error:null},
  managerBusy(){
   const busy=modeQueue.advanceBeforeWorld(clock.integerDelta);
   if(busy)queueTicks++;
   return busy;
  },
  managerPhaseEnabled:()=>true,
  managerPhase(phase){
   const pending=modeQueue.dispatchPhase(phase);
   if(pending)unavailable('synchronous mode phase '+phase);
   if(phase===3&&!session.playingBigBangFollowUp){
    const event=session.novelMode?session.novelMode.lastEvent:session.installedMode?session.installedMode.lastEvent:session.chapterResult?session.chapterResult.lastEvent:lastLin;
    if(event?.kind==='movie')advanceMovie(event);
    else if(movieRequest&&movieRequest.machine!==session.contexts.execution?.machine)unavailable('09C160 lost LIN movie context');
   }
  },
  body(body,list,sample){currentSolver().advance(body,list,sample);},
  modelMotion:(model,sample)=>session.motionOwner.update(model,sample),
  actorBounds(actor){
   const body=actor.physics;
   if(!body)return;
   if(!actor.model)unavailable('BC380 body has no canonical model');
   const count=body.view.getInt32(1584,true);
   if(count<0||count>46)unavailable('BC380 invalid hit volume count');
   let output=volumes.get(actor);
   if(!output){
    output={count:0,ends:new Float32Array(actor.bytes.buffer,256,46*6),radii:new Float32Array(actor.bytes.buffer,72,46)};
    volumes.set(actor,output);
   }
   const shapes=Array.from({length:count},(_,i)=>({
    boneA:body.i16(112+4*i),boneB:body.i16(114+4*i),radius:body.f32(1400+4*i),
    localA:body.point(296+24*i),localB:body.point(308+24*i)
   }));
   refreshNativeActorBounds(actor,{
    shapes:()=>shapes,
    volumes:()=>output,
    evaluatePose:model=>poses.evaluate(model,clock),
    bonePosition:(model,bone,to,offset)=>poses.bonePosition(model,bone,to,offset)
   });
   actor.bytes[68]=output.count;
  },
  particleEmitters(sample){
   particleRuntime.advanceEmitters(sample.integerDelta);
  },
  particleUpdate(sample){
   particleRuntime.advanceParticles(sample.integerDelta,sample.floatingDelta/32,
    [g.readFloat(0x7ecbc8),g.readFloat(0x7ecbcc),g.readFloat(0x7ecbd0)],particleWorld);
   g.word(0x7ecbb0,particles.particleCount);
   g.dword(0x7ecbb8,particleRuntime.remainingTrailTicks);
  },
  postEffects(amount,sample){
   session.shots?.advanceRadialEffects(amount,poses,sample);
   screenEffects.distortion.advance(amount);
   screenEffects.advance([0x802cc4,0x802cc8,0x802ccc].map(a=>g.readFloat(a)),g.readFloat(0x802cdc),particleWorld.floor);
   const [a,b,c]=screenEffects.levels;
   g.word(0x802bd8,a|(b<<8));g.byte(0x802bda,c);
  }
 },g.cameraCandidates);
 session.playerUpdate.bindRapidAim((actor,sample)=>
  session.aiming.updateReadyTarget(actor,poses,currentSolver(),world.collisionBodies,sample));
 session.chasers.bindAimWorld(poses,()=>world.collisionBodies,{
  sample:(weapon,sample)=>session.aiming.updateCompanionTarget(weapon,poses,currentSolver(),world.collisionBodies,sample),
  fire:(weapon,sample)=>session.shots.fire(weapon,false,poses,sample,true)
 });
 const effectFloor={height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0};
 const particleWorld={get yaw(){return g.readFloat(0x802cdc);},floor(x,y,z){
  const map=session.publisher.active?.collision;
  if(!map)unavailable('FB610 active particle floor');
  return map.sampleFloor(x,y,z,0,false,effectFloor).height;
 }};

 let worldCallbackCount=0,lastWorldCallback=null;
 function* eligibleWorldCallbacks(){
  session.startMapSounds();
  const {contexts}=session,player=players.player;
  if((globals.scriptFlags&0x6000)!==0x2000||binding.world.flags&0x400000||
     !player?.model||!player.physics||!binding.game.playerHealth||!contexts.callbacks.length)return;
  const candidate=actors.interactionCandidate();
  if(candidate.kind==='live'&&candidate.actor.u16(36)===1)return;
  if(contexts.deferTraversalCallbacks(!!(player.stageFlags&0x40),binding.game.flags))return;
  const [x,y]=player.model.position,z=player.physics.position[2];
  for(let i=0;i<contexts.callbacks.length;i++){
   const trigger=contexts.callbacks[i];
   if(!nativeTriggerContains(trigger,[x,y,z]))continue;
   worldCallbackCount++;
   lastWorldCallback={event:trigger.eventId,group:trigger.group,id:trigger.id,pc:trigger.entryOffset};
   yield trigger;
  }
 }
 function updateMainLin(acknowledging=false){
  if(session.session.phase==='faulted'||session.session.phase==='blocked')throw Error(session.session.error);
  if(session.session.phase==='loading')return;
  if(session.session.phase==='returned'&&session.host.depth===8)return;
  if(session.session.phase!=='running')unavailable('0860B0 LIN '+session.session.phase);
  if(session.commands.resumeSavedBoundary(session.session.machine))return;
  lastLin=session.inlineEvent.childActive?session.inlineEvent.advanceChild(acknowledging):
   session.session.update(clock.integerDelta,eligibleWorldCallbacks,acknowledging?undefined:()=>session.advancePlayTimer(clock.integerDelta));
  if(lastLin?.kind==='blocked'||lastLin?.kind==='call')throw Error(session.session.error);
  if(lastLin?.kind==='boundary'&&session.commands.resumeSavedBoundary(session.session.machine))return;
  if(lastLin?.kind!=='teardown'&&lastLin?.reason!=='mode-transition')session.advanceScriptWorld(clock.integerDelta);
 }

 session.bindPlayPhase(phase=>{
  lastPhase=phase;
  if(phase===3){
   session.finishBigBangFollowUp();
   if(session.gameOver.deathWorld||session.bigBangEnding?.active||session.playingBigBangFollowUp){phase3Count++;return;}
   session.advanceScriptUi(clock.integerDelta);
   session.gameUi.advanceHelp();
   session.advanceOneShot(clock.integerDelta);
   updateMainLin();
   if(session.host.depth<8&&!g.readByte(0x760755)){
    session.placedEnemies.publishScriptCounts(binding.game.work);
    binding.game.work[25]=g.readDword(0x3173d4,true);
    binding.game.work[32]=g.readByte(0x7eaac4)<<24>>24;
   }
   phase3Count++;
   return;
  }
  if(phase===4){
   if(!(binding.world.flags&0x20000000)){
    if(!(binding.world.flags&0x810)&&players.player&&!(players.player.stageFlags&0x10)){
     camera.update(actor=>session.aiming.updateReadyTarget(actor,poses,currentSolver(),world.collisionBodies,clock),poses);
    }
    session.aiming.advanceBallResidue(clock,binding.world.flags);
    session.placedEnemies.updateControllers(0,clock,poses,session.motionOwner);
    if(players.attachmentCount)unavailable('031610 active attachment owner');
    if(session.shots?.active)session.shots.collide(currentSolver(),world.collisionBodies,clock,{game:binding.game,enemies:session.placedEnemies});
    else for(let i=0;i<96;i++){
     const at=0x313d40+i*144;
     if(g.readDword(at)||g.readDword(at+4))unavailable('0323E0 active aiming registry owner');
    }
    session.placedEnemies.updateControllers(1,clock,poses,session.motionOwner);
    if(players.player){
     const auraHandled=session.moveAlternateAura(players.player);
     if(g.readDword(0x317db8)||g.readDword(0x317dbc)||[176,180,216].some(at=>players.player.workView.getUint32(at,true))||
       (!auraHandled&&players.player.workView.getUint32(220,true)))unavailable('058100 active player effect owner');
    }
    session.pickups.finish();
    session.placedEnemies.updateControllers(2,clock,poses,session.motionOwner,body=>currentSolver().advance(body,[],clock));
    if(g.readDword(0x313cd0))unavailable('031EB0 active transition effect');
   }
   session.towerChallenge.updateChallengeCamera(clock);
   phase4Count++;
   return;
  }
  if(phase===5){
   if(binding.world.flags&0x200000)return;
   if(session.bigBangEnding?.active||session.playingBigBangFollowUp){
    session.bigBangEnding?.advance(clock,g.readDword(0x802c90),rescuePressed,movie.state==='playing'||movie.state==='finished'||movie.state==='skipped');
    if(session.playingBigBangFollowUp){
     session.advanceScriptUi(clock.integerDelta);
     updateMainLin();
     if(lastLin?.kind==='movie')advanceMovie(lastLin);
    }
    session.stageBigBangEndingUi(clock.integerDelta);
    phase5Count++;
    return;
   }
   if(session.advanceShop(clock.integerDelta)){phase5Count++;return;}
   if(session.gameOver.deathWorld){
    session.gameOver.advance(clock.integerDelta,{...menuInput,confirm:inputEdge,rescue:rescuePressed,skipGuide:rescueSkipPressed});
    inputEdge=false;
    if(session.gameOver.continuing)session.stagePlayUi(clock.integerDelta,session.continueMenu.displayWork(),true);
    else if(session.gameOver.rescuePresentation)session.stageDeathRescueUi(clock.integerDelta);
    phase5Count++;
    return;
   }
   let work=session.aiming.ballResidueWork(binding.world.flags);
   if(players.player&&!(g.readWord(0x802be8)&0x20)&&!(g.readByte(0x76075d)&1)){
    session.playerForm.advancePresentation(players.player,clock);
    const finisherWork=session.advancePlayerFinisher(clock);
    pendingFinisherBackground=renderer.prepareUiWork([],finisherWork.filter(quad=>quad.bucket<4),id=>id);
    work=work.concat(finisherWork.filter(quad=>quad.bucket>=4));
    if(g.aimingWeapon&&!(binding.world.flags&0x10)){
     const {packets,beam}=session.aiming.preparePresentation(players.player,poses,currentSolver(),world.collisionBodies,clock,pendingCamera);
     work=work.concat(packets);
     pendingBeam=beam;
    }
    if(!(binding.world.flags&0x10)){
     const pending=session.playerUpdate.advanceWeaponMenu(players.player);
     if(g.inventory?.task.count)unavailable('058770 active inventory task owner');
     if(!pending&&!(g.readWord(0x802be8)&2)&&!(binding.world.flags&0x18800000)&&
       g.readWord(0x80352e)&g.readWord(0x7b92e4))unavailable('058770 interactive menu entry');
    }
    if(g.readDword(0x786968)||g.readDword(0x78696c))unavailable('F16D0 active game menu owner');
    session.advancePlayerHud(!!players.controllers[players.selectedController]);
   }
   if(g.readDword(0x313cd0))unavailable('031B90 active transition effect');
   if(g.readDword(0x317950)||g.readDword(0x317954))unavailable('04B250 active phase5 task owner');
   session.gameOver.advance(clock.integerDelta);
   if(session.gameOver.continuing){
    session.stagePlayUi(clock.integerDelta,session.continueMenu.displayWork(),true);
    phase5Count++;
    return;
   }
   if(session.gameOver.deathWorld){phase5Count++;return;}
   mapCache.update();
   if(binding.world.flags&0x20000000)unavailable('086180 event LIN fallback');
   const glyphs=globals.textDelay===0&&session.dialogue.active&&!g.readByte(0x76a193)&&!g.readByte(0x76709a);
   if(globals.textDelay>0)globals.textDelay=Math.max(0,globals.textDelay-clock.integerDelta);
   const enabled=!(g.readDword(0x7ebba4)&0x8000)&&!(binding.world.flags&0x40000);
   g.byte(0x2fcf68,Number(enabled));
   session.stagePlayUi(clock.integerDelta,()=>{
    if(enabled){
     const first=session.uiResources.advanceDisplayPass(0);
     session.gameUi.updateStartupHudBetweenPasses();
     const second=session.uiResources.advanceDisplayPass(1);
     work=work.concat(first,second);
    }
    return work.concat(session.playerForm.background());
   },false,glyphs);
   phase5Count++;
   return;
  }
  unavailable('086230 phase '+phase);
 });

 function resizePresentation(){
  resizeDrawingBuffer(canvas,gl,renderSize({cssWidth:canvas.clientWidth,cssHeight:canvas.clientHeight,dpr:devicePixelRatio,...sizeCaps}));
 }
 function captureMovieChoiceFrame(){
  return movie.presentEventChoice(source=>{
   renderer.begin(pendingCamera.matrix,[0,0,0,1]);
   if(source){
    const texture=renderer.uploadTexture(source,{clampU:true,clampV:true});
    try{
     const scale=Math.min(960/source.videoWidth,544/source.videoHeight);
     const width=source.videoWidth*scale,height=source.videoHeight*scale;
     const x=(960-width)/2,y=(544-height)/2;
     captureReplayDraws+=renderer.drawUiQuads([{texture,positions:[x,y,x+width,y,x,y+height,x+width,y+height],
      uvs:[0,0,1,0,0,1,1,1],color:[1,1,1,1]}],960,544);
    }finally{renderer.releaseTexture(texture);}
   }
   return renderer.captureFramebuffer();
  });
 }
 function drawCommittedFrame(alpha){
  const {background,drawWorld,fade,sprites,bands,towerBeams,worldRibbons,showOverlay,map,mapUvOffsets,fog,lighting,capture,finisherBackground,shadow,distortion}=displayState;
  const interpolatedInput=previousCamera&&alpha<1?interpolateDisplayCamera(previousCamera.input,displayCamera.input,alpha):null;
  const interpolated=interpolatedInput?nativeCameraMatrices(interpolatedInput):null;
  const viewProjection=interpolated?.webglViewProjection??displayCamera.matrix;
  let mapDraws=0,characterDraws=0,finisherDraws=0,shadowDraws=0;
  if(!drawWorld){
   renderer.releaseShadowMap();
   renderer.begin(viewProjection,background);
  }
  else {
   for(const item of displayRoots.values())displayTransform(item.matrix,item.previous??item,item,alpha);
   if(shadow?.casters.length){
    const lightView=interpolatedInput?nativeShadowView(interpolatedInput,lighting.direction):shadow.view;
    shadowDraws=renderer.drawShadowMap(lightView?.projection,shadow.casters,model=>shadow.transforms.get(model));
   }else renderer.releaseShadowMap();
   if(showOverlay){
    const camera=interpolatedInput??displayCamera.input;
    writeBnbTransform(backgroundPass.transform,map.overlay.background.radius,camera.eye,camera.far,camera.backgroundShakeZ,map.overlayYaw);
   }
   const draws=modelWorld.render(viewProjection,background,showOverlay?backgroundPass:undefined,fog,lighting,mapUvOffsets,
    finisherBackground.length?()=>{finisherDraws=renderer.drawUiQuads(finisherBackground,960,544);}:undefined);
   mapDraws=draws.mapDraws;characterDraws=draws.skinnedDraws;
  }
  const particleDraws=renderer.drawParticleSprites(sprites,interpolatedInput??displayCamera.input,texture=>{
   const handle=particleTextures.get(texture);
   if(handle===undefined)throw Error('Native BPE GPU texture unavailable');
   return handle;
  });
  const towerDraws=renderer.drawTowerBeams(towerBeams,interpolatedInput??displayCamera.input);
  const ribbonDraws=renderer.drawWorldRibbons(worldRibbons);
  const bandDraws=renderer.drawScreenBands(bands,960,544);
  const uiDrawsBeforeCapture=capture?.layers?renderer.drawUiQuads(capture.layers[0],960,544):0;
  const captureDraws=capture&&capture.opacity>0?renderer.drawCapturedFrame(capture.texture,capture.opacity,960,544):0;
  const uiDraws=finisherDraws+uiDrawsBeforeCapture+renderer.drawUiQuads(capture?.layers?.[1]??(capture?[]:displayUi),960,544);
  const fadeDraws=fade===null?0:renderer.drawScreenFade(fade,960,544);
  const distortionDraws=distortion?renderer.drawScreenDistortion(distortion,960,544):0;
  return {mapDraws,characterDraws,shadowDraws,particleDraws,bandDraws,uiDraws,captureDraws,fadeDraws,
   total:mapDraws+characterDraws+shadowDraws+particleDraws+towerDraws+ribbonDraws+bandDraws+uiDraws+captureDraws+fadeDraws+distortionDraws};
 }

 const root=new SteamGameRoot(world,modeQueue,{
  sample(sample){
   clock=sample;
   g.dword(0x802c9c,sample.integerDelta);
   g.float(0x802ca0,sample.floatingDelta);
   g.float(0x802ca4,sample.normalizedDelta);
   if(!(g.readByte(0x802be7)&0xc)){
    g.float(0x802c88,g.readFloat(0x802c88)+Math.fround(sample.floatingDelta/1920));
    g.dword(0x802c8c,g.readDword(0x802c8c)+sample.integerDelta);
   }
   const weaponMenu=session.playerUpdate.weaponMenuActive;
   const input=session.gameInput.sample(0,!(binding.world.flags&0x18800000),weaponMenu);
   const pointer=session.cameraInput.mouse;
   const [lookX,lookY]=input.enabled&&binding.modeState.submode===0?input.look:[0,0];
   // Polls within the same tick share one 115C20 sample. A skipped poll
   // cannot carry a previous tick's motion into the new tick.
   pointer.frame++;
   pointer.x=1+lookX;
   pointer.y=1+lookY;
   g.float(0x803528,0);
   inputSamples++;
   inputEdge=session.gameInput.takeAction();
   rescuePressed=input.formPressed||inputEdge&&session.gameInput.device==='touch';
   rescueSkipPressed=input.startPressed;
   dialogueAdvanceHeld=input.dialogueAdvanceHeld;
   dialogueAutoToggle=input.toggleDialogueAuto;
   dialogueLog=input.dialogueLog;
   dialogueRevealHeld=input.running;
   dialogueSkipHeld=input.scriptAccelerate;
   const touchFinisher=inputEdge&&session.finisherVisible&&session.gameInput.device==='touch';
   finisherFireEdge=input.firePressed||touchFinisher;
   if(touchFinisher)inputEdge=false;
   menuInput={...input.menu,sort:input.profilePressed};
   choiceDirection=input.choiceDirection||Number(!!(input.dpadPressed&0x2000))-Number(!!(input.dpadPressed&0x8000));
   archiveCancel=input.menuCancel;
   archivePadDirection=Number(!!(input.dpadPressed&0x2000))-Number(!!(input.dpadPressed&0x8000));
   movieSkip=input.movieSkip;
   const {x,y}=input,magnitude=Math.min(1,Math.hypot(x,y));
   if(magnitude)movementSamples++;
   if(inputEdge)actionEdges++;
   if(input.aimHeld)aimSamples++;
   if(input.firePressed)fireEdges++;
   if(input.enabled&&players.player&&(magnitude||inputEdge))interactiveSamples++;
   // Steam 116DE0/115B50 use up = +pi/2 and right = 0.
   g.float(0x80351c,magnitude?Math.atan2(y,x):0);
   g.float(0x803520,magnitude*128);
   const form=binding.game.nativeBoot.playerModelId,armed=!(binding.game.work[22]&2);
   const keyboardFinisher=form===5&&input.aimHeld&&(session.gameInput.finisherKeyboardEdges&0x20);
   const actionMask=inputEdge&&!keyboardFinisher&&binding.modeState.submode===0?g.readWord(0x7b92d0):0;
   const combatEnabled=input.enabled&&binding.modeState.submode===0&&(armed||form===5);
   if(combatEnabled&&session.gameInput.device==='gamepad'&&input.stickLook){
    const stick=nativeCameraStick(...input.stickLook);
    g.float(0x803524,stick.angle);g.float(0x803528,stick.magnitude);pointer.sampledFrame=pointer.frame;
   }
   const aimMask=combatEnabled?(form===5?g.readWord(0x7b92f8):g.readWord(0x7b92c4)):0;
   const lockEdge=input.aimPressed&&form===5?aimMask:0;
   const fireMask=combatEnabled?g.readWord(0x7b92c8):0;
   const cameraShortcut=input.worldCameraShortcut&&!session.dialogue.busy&&binding.modeState.submode===0?g.readWord(0x7b92e8):0;
   const cameraCancel=input.worldCameraCancel&&(binding.world.flags&0x10000000)?0x40:0;
   const weaponMenuEdge=input.weaponMenuPressed&&binding.modeState.submode===0?g.readWord(0x7b92e0):0;
   const formEdge=input.formPressed&&input.enabled&&binding.modeState.submode===0?g.readWord(0x7b92d4):0;
   const dodgeEdge=input.dodgePressed&&combatEnabled&&form===5?g.readWord(0x7b92f4):0;
   const weaponMenuCancel=weaponMenu&&input.weaponMenuCancel?0x40:0;
   const controlEdge=players.selectedController!==-1&&input.enabled&&binding.modeState.submode===0
    ?(input.firePressed?g.readWord(0x7b92f0):0)|(input.menuCancel?g.readWord(0x7b92ec):0):0;
   const ordinaryRun=input.enabled&&binding.modeState.submode===0;
   const runButton=g.readWord(0x7b92cc);
   const runMask=input.sampledRun&&(ordinaryRun||input.scriptAccelerate)?runButton:0;
   const runEdge=ordinaryRun&&input.runPressed?runButton:0;
   g.word(0x80352c,actionMask|(input.aimHeld?aimMask:0)|cameraShortcut|(input.fireHeld?fireMask:0)|
    runMask|input.dpad);
   const profileEdge=input.profilePressed&&binding.modeState.submode===1?0x80:0;
   g.word(0x80352e,actionMask|runEdge|lockEdge|cameraShortcut|cameraCancel|weaponMenuEdge|weaponMenuCancel|formEdge|dodgeEdge|controlEdge|profileEdge|
    (input.startPressed&&binding.modeState.submode===1?0x200:0)|
    (input.firePressed?fireMask:0)|input.dpadPressed);
   passwordTick=session.advancePassword(sample.integerDelta);
  },
  canSimulate:()=>!passwordTick&&!g.readByte(0x802be7)&&!g.readWord(0x802be8),
  beginSimulation(sample){
   const frame=(g.readDword(0x802c90)+1)>>>0;
   g.dword(0x802c90,frame);
   g.dword(0x802c94,g.readDword(0x802c94)+sample.integerDelta);
   session.installedMode?.setClock(sample.integerDelta,frame);
  },
  completePhase3(){
   if(session.gameOver.deathWorld||session.bigBangEnding?.active||session.playingBigBangFollowUp)return true;
   if(session.session.phase==='loading'||session.inlineEvent.preparing)return false;
   session.inlineEvent.checkScript();
   if(session.session.phase==='faulted'||session.session.phase==='blocked')throw Error(session.session.error);
   if(!session.mapTransition.hasPendingCommand&&!session.commands.hasPendingCommand){session.towerChallenge.update(clock.integerDelta);return true;}
   const error=session.mapTransition.preparationError??session.commands.preparationError;
   if(error)throw error;
   if(session.mapTransition.preparationPending||session.commands.preparationPending)return false;
   // Acknowledge the same held LIN command. An original non-yielding
   // command may execute further instructions and start the next operation.
   updateMainLin(true);
   phase3Acknowledgements++;
   if(session.inlineEvent.preparing||session.mapTransition.hasPendingCommand||session.commands.hasPendingCommand)return false;
   session.towerChallenge.update(clock.integerDelta);
   return true;
  },
  completeIo(){
   // Map cache acknowledges completed IO before the next LIN command can
   // consume it. Promise consumers retain their original context/slot.
   if(binding.modeState.submode===1)mapCache.update();
  },
  prepareView(){
   const target=[0x802cd0,0x802cd4,0x802cd8];
   const shakeTicks=g.readDword(0x802d24,true);
   const shake=nativeViewShake(g.readFloat(0x802c88),g.readFloat(0x802d20),g.readFloat(0x802d1c),
    shakeTicks,g.readDword(0x802d28,true),clock.integerDelta);
   if(shakeTicks){g.dword(0x802d24,shake.ticks);g.float(0x802d2c,shake.z);}
   const input={
    eye:[0x802cc4,0x802cc8,0x802ccc].map(a=>g.readFloat(a)),target:target.map(a=>g.readFloat(a)),
    yaw:g.readFloat(0x802cdc),pitch:g.readFloat(0x802ce0),roll:g.readFloat(0x802cc0),
    zoom:g.readFloat(0x802cbc),near:g.readFloat(0x802cb0),far:g.readFloat(0x802cb4),fov:g.readFloat(0x802cf0),
    logicalWidth:960,logicalHeight:544,specialUp:!!(g.readWord(0x802be4)&0x20),shakeTicks,
    shakeZ:shake.z,backgroundShakeZ:g.readFloat(0x802d2c)
   };
   const matrices=nativeCameraMatrices(input);
   matrices.adjustedTarget.forEach((value,i)=>g.float(target[i],value));
   pendingCamera={input:{...input,target:matrices.adjustedTarget},matrix:matrices.webglViewProjection,
    nativeViewProjection:matrices.nativeViewProjection,logicalWidth:input.logicalWidth,logicalHeight:input.logicalHeight,
    actor:g.cameraActor,generation:g.cameraActor?.allocationGeneration,revision:g.cameraActor?.model?.placementRevision,
    worldCameraRevision:session.worldCamera.cameraRevision,puzzleCameraRevision:session.puzzleCameraRevision,
    hiddenKidCameraRevision:session.hiddenKidCameraRevision,challengeCameraRevision:session.towerChallenge.cameraRevision};
   pendingUi=[];
   pendingFinisherBackground=[];
   pendingBeam=undefined;
  },
  preparePresentation(sample){
   session.advanceSaveSlots(sample.integerDelta);
   const puzzleCapture=session.puzzleCapture,choiceCapture=session.gameUi.choiceCapture;
   const capture=choiceCapture??puzzleCapture??session.worldCamera.capture;
   if(capture!==captureOwner){
    if(capture){
     resizePresentation();
     let texture;
     if(choiceCapture&&movie.eventChoiceActive)texture=captureMovieChoiceFrame();
     else{
      if(!displayState||movie.state)unavailable('128BA0 previous game framebuffer');
      // Reuse the previous committed snapshot while its resources are live.
      captureReplayDraws+=drawCommittedFrame(1).total;
      texture=renderer.captureFramebuffer();
     }
     if(captureTexture!==undefined)renderer.releaseTexture(captureTexture);
     captureTexture=texture;
    }else if(captureTexture!==undefined){renderer.releaseTexture(captureTexture);captureTexture=undefined;}
    captureOwner=capture;
   }
   session.updateSoundMix(sample.integerDelta);
   const loading=!!(binding.world.flags&0x200000);
   if(loading)session.stageLoadingUi(sample.integerDelta);
   for(const [model,view] of characterViews)
    if(!actorPool.modelBusy[model.poolIndex]||view.generation!==model.allocationGeneration)releaseCharacter(model,view);
   const map=session.publisher.active,mode=binding.modeState.mode,submode=binding.modeState.submode;
   const movieChoice=!!choiceCapture&&movie.eventChoicePresented;
   const drawWorld=!movieChoice&&!loading&&!session.novelMode&&!session.gameOver.continuing&&!(binding.world.flags&0x10000);
   const mapFlags=g.readByte(0x7ebbc0);
   const mapUv=drawWorld&&(mapFlags&1)&&!(g.readWord(0x802be4)&1)?map?.geometry.uvAnimation:undefined;
   const finisherScene=session.playerFinisherScene;
   const continuous=displayState&&displayState.map===map&&displayState.mode===mode&&displayState.submode===submode&&displayState.drawWorld===drawWorld&&displayState.finisherScene===finisherScene&&!modeQueue.pending;
   previousRoots=continuous?displayRoots:new Map();
   displayRoots=new Map();
   const shadowTransforms=new Map();
   if(drawWorld){
    const frame=g.readDword(0x802c90);
    bindMapPresentation(mapFlags&3?map:null,mapFlags&1);
    mapUv?.advance(frame,sample.integerDelta);
    for(const {instance} of mapInstances)instance.flags=mapFlags&1?0:2;
    for(const {object} of characterViews.values())for(const instance of object.instances)instance.flags=2;
    prepareCharacters(frame,sample.integerDelta,shadowTransforms);
    session.towerChallenge.projectSidePlayer(pendingCamera);
   }else if(!map)releaseMapPresentation();
   session.fadeHost.advance(sample.integerDelta);
   if(drawWorld)modelWorld.prepareReusable();
   previousCamera=continuous&&displayCamera.actor===pendingCamera.actor&&displayCamera.generation===pendingCamera.generation&&
    displayCamera.revision===pendingCamera.revision&&displayCamera.worldCameraRevision===pendingCamera.worldCameraRevision&&
    displayCamera.puzzleCameraRevision===pendingCamera.puzzleCameraRevision&&
    displayCamera.hiddenKidCameraRevision===pendingCamera.hiddenKidCameraRevision&&displayCamera.challengeCameraRevision===pendingCamera.challengeCameraRevision&&
    !sameVector(displayCamera.matrix,pendingCamera.matrix)?displayCamera:null;
   displayCamera=pendingCamera;
   const clear=g.readDword(0x802d44);
   const tint=g.readWord(0x7ecbc6)?[g.readWord(0x7ecbc4,true),g.readWord(0x7ecbc2,true),g.readWord(0x7ecbc0,true)]:undefined;
   const sprites=drawWorld?particleRuntime.sprites(displayCamera,tint):[];
   bindParticleTextures(sprites);
   if(movieFrameTexture!==undefined){
    if(nativeMovieBackdrop(g)){
     const quad={texture:movieFrameTexture,bucket:4103,color:[1,1,1,1],
      positions:[0,0,960,0,0,544,960,544],uvs:[0,0,1,0,0,1,1,1]};
     const index=pendingUi.findIndex(work=>(work.bucket??0)>=4103);
     pendingUi.splice(index<0?pendingUi.length:index,0,quad);
    }else releaseMovieFrame();
   }
   const captureBucket=choiceCapture?session.gameUi.choiceCaptureBucket:puzzleCapture?33:Infinity;
   const captureLayers=capture?[[],[]]:undefined;
   if(captureLayers)for(const quad of pendingUi){
    const above=(quad.bucket??0)>captureBucket;
    if(above||!movieChoice)captureLayers[Number(above)].push(quad);
   }
   const lighting=drawWorld&&map?session.publisher.sampleLighting():undefined;
   const shadowView=lighting&&(mapFlags&1)&&shadowTransforms.size&&mapInstances.some(({instance})=>instance.mapDraw.lit)
    ?nativeShadowView(displayCamera.input,lighting.direction):null;
   const shadow=shadowView?{view:shadowView,transforms:shadowTransforms,
    casters:poses.prepareShadowCasters(shadowTransforms.keys(),shadowView.focus,shadowView.halfWidth)}:null;
   displayState={map,mode,submode,drawWorld,finisherScene,finisherBackground:pendingFinisherBackground,mapUvOffsets:mapUv?.offsets,showOverlay:!!(mapFlags&2&&map?.overlay),fog:session.publisher.sampleFog(),
    lighting,shadow,distortion:screenEffects.distortion.work,
    capture:capture?{texture:captureTexture,opacity:movieChoice?1:capture.opacity,layers:captureLayers}:undefined,
    background:loading?[0,0,0,1]:[(clear>>>16&255)/255,(clear>>>8&255)/255,(clear&255)/255,(clear>>>24)/255],
    fade:binding.world.flags&0xc00000?binding.fade.color:null,sprites,bands:session.gameOver.continuing?[]:screenEffects.bands(),
    towerBeams:drawWorld&&mode===1&&submode===0?session.towerChallenge.frameBeams:[],
    worldRibbons:drawWorld&&mode===1&&submode===0?session.towerChallenge.frameRibbons:[]};
   const textures=new Set([...pendingUi,...pendingFinisherBackground].map(quad=>quad.texture).filter(id=>id!==undefined));
   for(const id of textures)if(!displayTextures.has(id))renderer.pinTexture(id);
   for(const id of displayTextures)if(!textures.has(id))renderer.unpinTexture(id);
   displayTextures=textures;
   displayUi=pendingUi;
   preparedUi=movieChoice?captureLayers[1].length:displayUi.length;
  },
  present(alpha){
   if(gl.isContextLost())throw Error('Steam game canvas context lost');
   resizePresentation();
   if(movie.state&&!movie.eventChoicePresented)return {gpuDraws:0};
   const {mapDraws,characterDraws,shadowDraws,particleDraws,bandDraws,uiDraws,captureDraws,fadeDraws,total}=drawCommittedFrame(alpha);
   gl.flush();
   if(uiDraws!==preparedUi||gl.getError()!==gl.NO_ERROR)throw Error('Steam game GPU submission failed');
   mapFrameDraws=mapDraws;
   mapGpuDraws+=mapFrameDraws;
   characterGpuDraws+=characterDraws;
   shadowGpuDraws+=shadowDraws;
   if(characterDraws&&firstCharacterFrame===null)firstCharacterFrame=root.tickCount;
   if(mapFrameDraws)mapFrames++;
   uiGpuDraws+=uiDraws;
   particleGpuDraws+=particleDraws;screenEffectGpuDraws+=bandDraws;
   fadeGpuDraws+=fadeDraws;
   captureGpuDraws+=captureDraws;
   return {gpuDraws:total};
  }
 });
 const report=()=>({
  loadingMode:session.loadingMode,stage:root.stage,ticks:root.tickCount,rootFrames:root.frames,
  rates,
  presentations:root.presentations,gpuDraws:root.gpuDraws,assetGpuDraws:mapGpuDraws+characterGpuDraws+shadowGpuDraws+uiGpuDraws,
  mapGpuDraws,mapFrames,mapFrameDraws,characterGpuDraws,shadowGpuDraws,uiGpuDraws,fadeGpuDraws,preparedUi,inputSamples,queueTicks,firstCharacterFrame,
  captureReplayDraws,captureGpuDraws,
  effects:{emitters:particles.emitterCount,particles:particles.particleCount,levels:Array.from(screenEffects.levels),particleGpuDraws,screenEffectGpuDraws},
  input:{movementSamples,actionEdges,interactiveSamples,dialogueAdvances},
  dialogue:{visible:session.dialogue.visible,waiting:session.dialogue.canAdvance,textIndex:session.dialogue.textIndex,speaker:session.dialogue.visibleSpeakerId},
  oneShot:session.oneShotStatus(),
  help:session.gameUi.helpStatus,
  choice:session.gameUi.choiceStatus,choiceResult:session.gameUi.lastChoice,saveSlots:session.saveSlotStatus,
  automaticCamera:g.readByte(0x7b931a)!==0,
  movie:movie.snapshot(),lastMovie:movie.last,lastMovieResume,
  initializationFrames:root.frames-gameplayFrames,gameplayFrames,playerFrames,fade:{...binding.fade,worldFlags:binding.fade.worldFlags&0xc00000},
  phases:{phase3:phase3Count,phase4:phase4Count,phase5:phase5Count,lastEntered:lastPhase,phase3Acknowledgements},
  lastLin,coordinates:session.host.depth<8?session.contexts.coordinates:null,
  novel:session.novelMode?.status??null,
  linFile:session.host.depth<8?(session.novelMode?.status?
   'novel_ch'+String(session.novelMode.status.chapter).padStart(2,'0')+'.pak / '+(session.novelMode.status.member+1):scriptName(session.contexts.coordinates)):null,
  pc:session.host.depth<8?session.contexts.pc:null,scriptPhase:session.novelMode?.session?.phase??session.installedMode?.session?.phase??session.chapterResult?.session?.phase??session.inlineEvent.session?.phase??session.session.phase,
  lastEventLin:session.installedMode?.lastEvent??null,
  canonicalVm:session.host.depth<8&&session.contexts.execution?.machine===(session.novelMode?.session?.machine??session.installedMode?.session?.machine??session.chapterResult?.session?.machine??session.inlineEvent.session?.machine??session.session.machine),
  activeMap:session.publisher.active?.id??null,actors:actors.size,player:players.player?.poolIndex??null,
  placedActors:actors.placedCount,enemyControllers:players.controllers.filter(Boolean).map(({actor,updates})=>({
   slot:actor.poolIndex,serial:actor.serial,character:actor.characterId,state:actor.stateId,
   action:actor.workView.getInt16(190,true),clip:actor.model?.channels[0]?.clip,
   event:[actor.u16(56),actor.bytes[58],actor.bytes[59]],
   position:actor.physics?Array.from(actor.physics.position):null,updates,
   canonical:actors.owns(actor)&&actor.model?.actor===actor&&actor.physics?.actor===actor&&
    session.host.depth<8&&session.contexts.events.some(slot=>slot.resource?.runtime?.tasks.some(task=>task.actors?.includes(actor)))
  })),
  playerState:players.player?.stateId??null,
  combat:players.player?{
   weaponLocked:!!(binding.game.work[22]&2),worldInputLocked:!!(binding.world.flags&0x18800000),
   selection:g.readWord(0x7b9372),stock:Array.from(binding.game.stock),health:binding.game.playerHealth,aimSamples,fireEdges,
   hudHealth:session.healthHud.v.getInt32(64,true),cameraMode:g.readDword(0x2e4504),
   weaponBone:players.player.attachments[2]?.model?.i16(224)??null
  }:null,
  worldCallbacks:{count:worldCallbackCount,last:lastWorldCallback,registered:session.host.depth<8?
   session.contexts.callbacks.map(({eventId,group,id,minimum,maximum,centerZ,zTolerance})=>({eventId,group,id,minimum,maximum,centerZ,zTolerance})):[]},
  pose:{...poses.counts},
  playerPosition:players.player?.physics?Array.from(players.player.physics.position):null,cameraUpdates:camera.updates,
  playerMovement:players.player?{state:players.player.u16(36),heading:players.player.model?.heading,
   clip:players.player.model?.channels[0]?.clip,frame:players.player.model?.channels[0]?.frame,
   polygon:players.player.physics?.polygon,contactFlags:players.player.physics?.contactFlags}:null,
  cameraTarget:Array.from(camera.state.output.subarray(3,6)),cameraYaw:g.readFloat(0x2e4430),
  mode:{mode:binding.modeState.mode,submode:binding.modeState.submode,pending:modeQueue.pending},
  returnSnapshotCount:g.readDword(0x76a198,true),modeStage:session.modeStages.at(-1)??null,
  blocker:root.blocked?.message??null
 });
 const simulationClock=new RenderIndependentClock();
 let previousTime,droppedUs=0,rateStart,rateTicks=0,rateRenders=0,rates=null;
 let nextReport=0;
 const scheduler=createRenderScheduler({render({timestamp}){
  const now=Math.round(timestamp*1000);
  const elapsed=previousTime===undefined?0:Math.min(0x7fffffff,Math.max(0,now-previousTime));
  previousTime=now;
  try{
   const timing=simulationClock.advanceElapsedUs(elapsed,{},()=>{
    const before=root.frames,previousPhase4=phase4Count;
    dialogueAdvanceDelivered=false;
    root.tick();
    if(dialogueAdvanceDelivered&&!session.dialogue.canAdvance)dialogueAdvances++;
    if(root.frames!==before&&phase4Count!==previousPhase4&&players.player){
     playerFrames++;
     if(binding.modeState.mode===1&&binding.modeState.submode===0&&!movieRequest&&!(binding.world.flags&0x18c00010))gameplayFrames++;
    }
   });
   droppedUs+=timing.droppedUs;
   root.render(timing.alpha);
   rateStart??=timestamp;
   if(timestamp-rateStart>=1000){
    const seconds=(timestamp-rateStart)/1000;
    rates={simulationTps:(root.tickCount-rateTicks)/seconds,renderFps:(root.presentations-rateRenders)/seconds,droppedUs};
    rateStart=timestamp;rateTicks=root.tickCount;rateRenders=root.presentations;
   }
   if(timestamp>=nextReport){nextReport=timestamp+250;notify(report());}
  }
  catch{
   scheduler.setAnimating(false);
   notify(report());
  }
 }});
 const visibility=()=>{
  previousTime=undefined;simulationClock.reset();
  rateStart=undefined;rateTicks=root.tickCount;rateRenders=root.presentations;
  movie.visibility();
  scheduler.setSuspended(document.hidden);
 };
 document.addEventListener('visibilitychange',visibility);
 return {
  start(){if(loadCancelled)session.openSavedGame(loadCancelled);visibility();scheduler.setAnimating(true);},
  report,
  dispose(){
   return teardown??=(async()=>{
    scheduler.dispose();
    document.removeEventListener('visibilitychange',visibility);
    movie.dispose();
    if(movieRequest){endNativeMovie(g,globals);movieRequest=null;}
    for(const id of displayTextures)renderer.unpinTexture(id);
    displayTextures.clear();displayUi=[];pendingUi=[];
    releaseMovieFrame();
    if(captureTexture!==undefined){renderer.releaseTexture(captureTexture);captureTexture=undefined;captureOwner=undefined;}
    for(const [model,view] of characterViews)releaseCharacter(model,view);
    releaseMapPresentation();
    bindParticleTextures([]);
    modelWorld.dispose();
    await session.dispose();
    return {contextDepth:session.host.depth,actors:actors.size,placedActors:actors.placedCount,enemyControllers:players.controllerCount,
     bodies:actorPool.bodyBusy.reduce((n,b)=>n+b,0),models:actorPool.modelBusy.reduce((n,b)=>n+b,0),
     channels:actorPool.channelBusy.reduce((n,b)=>n+b,0),gpuTextures:renderer.textureCount};
   })();
  }
 };
}
