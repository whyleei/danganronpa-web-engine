import {decodeLinInstructionAt} from './formats/lin.js';
import {createSteamSession} from './steam-session.js';
const output=document.querySelector('#result'),start=document.querySelector('#start');
start.addEventListener('click',async()=>{
 start.disabled=true;output.dataset.ready='false';delete output.dataset.error;delete output.dataset.pass;delete output.dataset.teardown;
 output.textContent='원작 시작 경로와 공통 실행 모듈 검사 중';

 const controller=new AbortController();
 let preparedSession;
 const playerUpdateCheck=new URL(location.href).searchParams.has('player-update-check');
 try{
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=4;
  preparedSession=await createSteamSession({canvas,controller,input:playerUpdateCheck,diagnostic:true,onProgress:message=>{output.textContent=message;}});
  const {loadingMode,binding,host,globals,contexts,session,modeQueue,eventMode,dialogue,gameUi,uiResources,renderer,healthHud,aiming,camera,chasers,playerUpdate,players,actorPool,actors,stateEntry,stateExit,playerStartup,playerCreation,characterResources,characterPreloader,publisher,prepared,mapCache,mapTransition,commands,fadeHost,prepass,cleanup,modeStages,oldModePhase6,defaultFlags,ids,reset,next,rootPrepass,initialMapId,requests,sources,externalCalls,composites}=preparedSession;
  let stopped=session.update(32),fadeUpdates=0;while(stopped?.kind==='yield'&&fadeUpdates<31){fadeHost.advance(32);mapCache.update();fadeUpdates++;stopped=session.update(32);}const initialFadeComposites=composites.length;await mapTransition.settled();stopped=session.update(32);for(let i=0;stopped?.kind==='yield'&&!modeQueue.pending&&i<256;i++){fadeHost.advance(32);mapCache.update();await mapTransition.settled();await commands.settled();stopped=session.update(32);}
  const parentEvents=contexts.eventsAt(7).filter(e=>e.resource).map(e=>({id:e.id,flags:e.flags,placements:e.resource.placements.length,chunks:e.resource.file.chunks.map(c=>c.name)})),callbacks=contexts.callbacks.map(t=>({eventId:t.eventId,group:t.group,id:t.id,entryOffset:t.entryOffset})),v=new DataView(binding.memory.buffer),at=a=>a-0x760750;
  const pass=defaultFlags.length===100&&ids.every(n=>n===0)&&reset.offset===5223&&next.offset===5250&&rootPrepass.at(-1).stage==='reload-script'&&initialMapId===101&&publisher.active===prepared&&prepared.geometry.faces===6092&&prepared.textures.length===48&&initialFadeComposites===31&&composites.slice(initialFadeComposites).every(color=>color===0x80000000)&&composites.at(-1)===0x80000000&&!contexts.borrowed&&host.depth===7&&(binding.world.flags&0x100000)===0&&parentEvents.map(e=>e.id).join()==='634,635,633'&&stopped?.kind==='yield'&&stopped.offset===315&&session.machine.pc===320&&contexts.pc===320&&modeQueue.pending&&session.error===undefined&&actors.size===9&&actorPool.modelBusy.reduce((n,v)=>n+v,0)===12&&actorPool.bodyBusy.reduce((n,v)=>n+v,0)===3&&players.player===actorPool.actors[0]&&actorPool.actors[0].stateId===1&&binding.game.placementCoordinates.join()==='635,50,1';
  const report={pass,scope:'공통 실행 연결: 첫 LIN 사전 실행·재로드 → 맵101 준비·활성화 → 빌린 문맥 → EV634/635/633·영역 callback. 캐릭터·효과·플레이어 자원 준비와 문맥 복귀 완료. 정상7026 본체·부착·그림자 생성과 초기 body 배치·060180 이동 work/채널/카메라 body/방향 벡터·공통 task 스택과 079A90 공통 UI 생성·자원·바인딩·초기 배치와 BFEA0/C07B0·탄수·소지 갱신 → 035010/033D40 조준 actor/body·표적 텍스처 → 022B80 모션 요청·022DD0 directory-absent 채널 초기화 → 022C80 모션 bank·body 경계 연결 → 024BEA player 게시·060F80 camera 초기화 → 실제06C980 EV배치·후속camera → 024340 빈 chaser 반환 → 7026 정상 반환. 7028@315가 정상 yield하여 PC320에서 mode1 전환 queue를 시작. 기존 mode phase6·A3130 해제와 EVENT64 초기화·첫 LIN 실행은 아래 modeTransition 결과 참조. 실제 전체 프레임/플레이 가능 상태 미완료. 전체 boot/장면/게임 플레이가 아님.',fixtures:'명시적인 mode1 reset 경로의 할당 태그29와 언어3 fixture. 079A90 자원·바인딩·배치 연결; UI 프레임 실행·렌더러 및 전체 mode boot 미완료. 외부 player global0 + 실제 data 초기값(2FCF68=1,2E43E4=-1) fixture, 입력 type0→device2, 097AA0 이후 mode1/submode0 fixture(boot 자체는 미실행), auxiliary3411C0 null, 설정0, RNG seed0, 초기 빈 actor capacity256/joint5120, particle capacity1·33, audio disabled, event manager null; HUD/trophy/compositor 호출 기록. 시작 경로는 검사 코드가 명시적으로 호출.',sources,externalCalls,rootPrepass,gameUi:{trace:gameUi.trace,ready:gameUi.ready,handles:[...gameUi.handles],resourceCount:uiResources.records.filter(Boolean).length},aiming:{trace:aiming.trace.slice(),actors:playerStartup.aimingActors.map(a=>a?.poolIndex),pointer:playerStartup.aimingPointer?.poolIndex,body:playerStartup.aimingBody?.poolIndex,pointerTextures:[...playerStartup.aimingTextures],targetTexture:actorPool.actors[0].workView.getInt32(144,true)},camera:{initializations:camera.initializations,updates:camera.updates,current:[...camera.state.current],goal:[...camera.state.goal],output:[...camera.state.output],trace:camera.trace.slice(),candidateCount:playerStartup.cameraCandidates.count},chasers:{slots:[...binding.game.chaserSlots],trace:chasers.trace.slice()},healthHud:{trace:healthHud.trace,textureCount:uiResources.textures.size,root:[...healthHud.bytes],resources:uiResources.trace.map(t=>{const r=uiResources.get(t.id);return {...t,declared:r.movie.textureSizes.length,bindings:r.textureBindings.length/10,images:r.textures.length,adjacentReads:r.adjacentReads,frame:r.v.getUint32(128,true)};})},error:session.error,playerStatePrefix:{trace:stateEntry.trace,actionCapacity:playerStartup.actionTasks?.task.capacity,actionTasks:playerStartup.actionTasks?.task.count,inventoryCapacity:playerStartup.inventory?.task.capacity,inventoryTasks:playerStartup.inventory?.task.count,cameraPitch:playerStartup.readFloat(0x2e44f0),cameraBody:playerStartup.cameraBody?{poolIndex:playerStartup.cameraBody.poolIndex,flags:playerStartup.cameraBody.flags,ignoreMask:playerStartup.cameraBody.ignoreMask,halfX:playerStartup.cameraBody.halfX}:null},playerCreation:{trace:playerCreation.trace,worldActors:[...actors.ordered()].map(a=>({poolIndex:a.poolIndex,id:a.id,serial:a.serial,stateId:a.stateId,stageFlags:a.stageFlags,model:a.model?.resource?.id,shadow:a.model?.shadow?.resource?.id,parent:a.model?.parent?.resource?.id,body:a.physics?{position:[...a.physics.position],flags:a.physics.flags,ignoreMask:a.physics.ignoreMask,polygon:a.physics.polygon,halfX:a.physics.halfX,halfY:a.physics.halfY,height:a.physics.height}:null})),models:actorPool.modelBusy.reduce((n,v)=>n+v,0),channels:actorPool.channelBusy.reduce((n,v)=>n+v,0),joints:actorPool.jointLinks.filter(n=>n>=0).length,motionSets:actorPool.motionSetBusy.reduce((n,v)=>n+v,0),motionBindings:[actorPool.actors[0],...actorPool.actors[0].attachments].map(a=>a?.model?.motionSet?.banks.map(b=>b?.id??null)??null),publishedPlayer:players.player!==null,placementCoordinates:binding.game.placementCoordinates},characterPreload:{models:characterResources.models.size,motions:characterResources.motions.size,effects:characterResources.effects.size,textures:characterResources.textures.size,trace:characterPreloader.trace},initialMap:{id:initialMapId,faces:prepared.geometry.faces,collisionFaces:prepared.collision.faces.length,textures:prepared.textures.map(t=>({file:t.file,width:t.resource.width,height:t.resource.height,bankSlot:t.bankSlot})),publishedFlags:v.getUint32(at(0x7ebbc0),true),navigationCount:v.getInt32(at(0x7ee7e0),true),heading:publisher.heading},context:{depth:host.depth,borrowed:contexts.borrowed,parentEvents,callbacks,parentCallbackCount:contexts.callbacksAt(7).length},reset,next,fadeUpdates,composites:{initialFadeComposites,count:composites.length,last:composites.at(-1)},prepassTrace:prepass.trace,stopped};
  const created=actorPool.actors[0],post=contexts.events.find(e=>e.id===635).resource.runtime.tasks.find(t=>t.type===32&&t.group===50).records.find(r=>new DataView(r.buffer,r.byteOffset,r.length).getUint16(10,true)===1),postView=new DataView(post.buffer,post.byteOffset,post.length),requested=[80,84,88].map(p=>postView.getFloat32(p,true));if(created.physics.position[0]!==requested[0]||created.physics.position[1]!==requested[1]||camera.initializations!==2)throw Error('Native7026 EV placement/camera path failed');const normalEVPlacement={scope:'Reached through actual7026 command; no isolated placement call',eventId:635,group:50,id:1,requested,position:[...created.physics.position],heading:created.physics.heading};
  let playerUpdateProbe;
  if(playerUpdateCheck){
   const body=created.physics,model=created.model,channel=model.channels[0];
   const owner=actorPool.pool[created.poolIndex];
   if(owner.actor!==created||players.player!==created||!owner.update)throw Error('Player probe requires the published pool callback');
   const before=created.workView.getInt32(92,true);
   let stopped='';
   try{owner.update(owner.actor,{integerDelta:32,floatingDelta:32,normalizedDelta:1});}
   catch(error){stopped=error instanceof Error?error.message:String(error);}
   const callbackComplete=playerUpdate.trace.includes('0590C0-return');
   if(!callbackComplete&&!stopped)throw Error('Player callback returned without completion or a dependency');
   playerUpdateProbe={source:'Installed actor-pool callback after startup with a supplied clock sample',before,idleTicks:created.workView.getInt32(92,true),kind:created.u16(36),clip:channel.clip,sharedModel:created.model===model,sharedChannel:created.model?.channels[0]===channel,sharedBody:created.physics===body,trace:playerUpdate.trace.slice(),stopped,callbackComplete,candidate:actors.interactionCandidate().kind,candidateFlagActors:[...actors.ordered()].filter(a=>a.flags8&1).length,playerSerial:created.serial,worldFlags:binding.world.flags,rootFrames:0};
  }
  const savedSnapshot={eventId:eventMode.eventId,script:eventMode.returnScript,count:v.getInt32(at(0x76a198),true)},retainedEvents=contexts.events.filter(e=>e.resource).map(e=>e.resource),beforeMap=publisher.active,beforeModels=[...characterResources.models.values()];let modeError='',heldTicks=0;try{for(let i=0;i<32&&modeQueue.pending;i++){if(modeQueue.advanceBeforeWorld(32))heldTicks++;await modeQueue.settled();}}catch(error){modeError=error.message;}
  if(modeError||modeQueue.pending||!preparedSession.installedMode||session.phase!=='stopped'||host.depth!==8||retainedEvents.some(e=>e.runtime.tasks.length))throw Error('Native mode queue did not complete: '+modeError);if(publisher.active!==beforeMap||[...characterResources.models.values()].some((m,i)=>m!==beforeModels[i]))throw Error('Native retained cache identity changed');
  const installedMode=preparedSession.installedMode;
  let frame=0,evError='';
  const tickEvent=async(checkPresentation=false)=>{
   installedMode.setClock(32,++frame);
   modeQueue.dispatchPhase(3);
   await installedMode.settled();
   const phase3=globals.textDelay;
   if(checkPresentation){
    try{modeQueue.dispatchPhase(5);}catch(error){evError=error.message;}
    if(!evError.includes('Native UI work prepared without an output surface'))throw Error('Unexpected native phase 5 result: '+evError);
   }else installedMode.advanceDialogueUiPhase();
   const phase5=globals.textDelay;
   installedMode.advanceDialogueUiPhase();
   if(globals.textDelay!==phase5)throw Error('The same sample ticked UI twice');
   return {phase3,phase5};
  };
  let opening;
  while(frame<24&&!dialogue.visible)opening=await tickEvent();
  if(!dialogue.visible||opening.phase3!==640||opening.phase5!==608)throw Error('Native event dialogue did not open in phase 3');
  const resourceId=uiResources.protectedHandles[binding.game.gameFlags.flags&2?2:0],windowRecord=uiResources.get(resourceId);
  const openedFrame=windowRecord.v.getUint32(128,true);
  if(!windowRecord.bytes[3]||!windowRecord.bytes[4]||new TextDecoder().decode(windowRecord.bytes.subarray(144,208)).split('\0')[0]!=='fl_in')throw Error('Native message playback did not start on the protected resource');
  const child=windowRecord.childShapes.get(0);
  if(!child?.[0])throw Error('Native message child shape is inactive');
  const childView=new DataView(child.buffer,child.byteOffset,child.byteLength),childDepth=childView.getUint16(4,true);
  if(childDepth!==1||windowRecord.textureSlot(childView.getInt16(6,true))!==windowRecord.textures[0].slot)throw Error('Native child shape lost its resource binding');
  const eventVm=installedMode.session.machine,speakerCommand=decodeLinInstructionAt(eventVm.file,eventVm.pc);
  const speaker=await tickEvent();
  if(speakerCommand.opcode!==0x7015||installedMode.lastEvent?.offset!==speakerCommand.offset||speaker.phase3!==608||speaker.phase5!==576)throw Error('Native event did not execute the speaker command');
  const firstWait=await tickEvent(),waitingPc=eventVm.pc,wait=decodeLinInstructionAt(eventVm.file,waitingPc);
  if(waitingPc!==49||wait.opcode!==0x7001||!eventVm.file.instructionEnds?.has(waitingPc)||firstWait.phase3!==576||firstWait.phase5!==544)throw Error('Prepared LIN did not reach the event opening wait');
  let terminalWait=firstWait;
  for(let ticks=firstWait.phase5;ticks>0;ticks-=32){
   terminalWait=await tickEvent();
   if(terminalWait.phase3!==ticks||terminalWait.phase5!==Math.max(0,ticks-32)||eventVm.pc!==waitingPc||contexts.pc!==waitingPc||installedMode.lastEvent?.kind!=='yield'||installedMode.lastEvent.offset!==waitingPc||dialogue.textIndex!==-1)throw Error('Native 7001 did not hold across the UI phase');
  }
  if(contexts.coordinates.join()!=='0,0,200'||installedMode.session.phase!=='running')throw Error('Native event lost its canonical LIN context');
  const stoppedFrame=windowRecord.v.getUint32(128,true),stoppedLabel=windowRecord.movie.frames[stoppedFrame]?.label;
  if(stoppedLabel!=='fl_wait'||windowRecord.bytes[6]!==1||uiResources.get(resourceId)!==windowRecord)throw Error('Native message playback did not stop on its original resource');
  await tickEvent();
  if(installedMode.lastEvent?.kind!=='yield'||installedMode.lastEvent.offset!==waitingPc||eventVm.pc!==wait.nextOffset||contexts.pc!==eventVm.pc||!dialogue.revealing||dialogue.textIndex!==wait.operands[0]*256+wait.operands[1])throw Error('Native 7001 did not resume the next phase 3');
  const resumeFrame=installedMode.session.trace.at(-1).frame;
  await tickEvent(true);
  const {geometryStage}=preparedSession;
  if(eventVm.pc!==wait.nextOffset||contexts.pc!==eventVm.pc||installedMode.lastUiSubmission||geometryStage?.frame!==resumeFrame+1||geometryStage.delta!==32||geometryStage.slot!==windowRecord.textures[0].slot||geometryStage.bucket!==4104||geometryStage.order!==2||geometryStage.glyphs!==1||geometryStage.prepared!==2||geometryStage.glyphBucket!==4105)throw Error('UI work must use the current event clock, visible text and texture');
  const dialogueWindow={opening,firstWait,terminalWait,waitingPc,openedFrame,childDepth,stoppedFrame,stoppedLabel,resumedPc:eventVm.pc,textIndex:dialogue.textIndex,geometryStage,presentation:false};
  const linArtifacts=sources.filter(source=>source.path.endsWith('.lin'));
  if(!linArtifacts.length||linArtifacts.some(source=>source.format!=='lin')||
     new Set(linArtifacts.map(source=>source.path)).size!==linArtifacts.length)throw Error('Session read a raw or duplicate LIN artifact');
  const modeTransition={scope:'Actual7028 ->BBA50 ->old phase6 ->A3130 ->086C40(0/2) ->086BC0(3). Harness supplies ticks, never manually starts/loads EV or changes PC',savedSnapshot,oldLin:{file:'e40_000_000.lin',pc:session.machine.pc,phase:session.phase},lin:{file:'e00_000_200.lin',pc:installedMode.session.machine.pc,contextPc:contexts.pc},mode:{mode:binding.modeState.mode,submode:binding.modeState.submode},previous:modeQueue.previous,flags:modeQueue.flags,worldFlags:binding.world.flags,scriptFlags:globals.scriptFlags,heldTicks,remainingTasks:modeQueue.task.count,queueComplete:!modeQueue.pending,stages:modeStages,trace:modeQueue.trace.slice(),cleanup:cleanup.trace.map(n=>n.toString(16)),oldModePhase6,error:evError,eventTaskExecuted:true,ev:{id:installedMode.resource.id,trace:installedMode.trace.slice(),scripts:installedMode.session.trace.slice(),registry:contexts.eventScripts.rows.map(r=>({...r})),tasks:installedMode.resource.runtime.tasks.map(t=>({type:t.type,phase:t.phase,lastScript:new DataView(t.memory.buffer).getInt32(104,true)}))},fullSimulationFrames:0,activeActors:actors.size,models:actorPool.modelBusy.reduce((n,v)=>n+v,0),channels:actorPool.channelBusy.reduce((n,v)=>n+v,0),bodies:actorPool.bodyBusy.reduce((n,v)=>n+v,0),uiResources:uiResources.records.filter(Boolean).length,uiTextures:uiResources.textures.size,protectedUi:[...uiResources.protectedHandles],uiTrace:gameUi.trace.slice(-5),cachePreserved:true,contextDepth:host.depth};
  const normalExit={trace:stateExit.trace.slice(),retainedCameraBody:playerStartup.cameraBody?.poolIndex,bodyActive:playerStartup.cameraBody?actorPool.bodyBusy[playerStartup.cameraBody.poolIndex]:null,uiTextures:uiResources.textures.size};await installedMode.dispose();while(host.depth<8)await contexts.pop(0);playerStartup.cameraBody=null;gameUi.dispose();uiResources.dispose();if(renderer.textureCount||uiResources.textures.size||uiResources.records.some(Boolean)||actors.size||actorPool.motionSetBusy.some(Boolean)||actorPool.modelBusy.some(Boolean)||actorPool.channelBusy.some(Boolean)||actorPool.bodyBusy.some(Boolean)||actorPool.jointLinks.some(n=>n>=0))throw Error('Native engine teardown failed');output.textContent=JSON.stringify({...report,loadingMode,assetRequests:[...requests.values()],linArtifacts,modeTransition:{...modeTransition,dialogueWindow},playerUpdateProbe,normalEVPlacement,normalExit,actualFullFrame:false},null,2);output.dataset.teardown='true';
  output.dataset.ready='true';output.dataset.pass=String(pass);if(!pass)throw Error('회귀 검사 실패');

 }catch(error){output.dataset.error=error.message;output.textContent+='\nFAIL: '+error.message;console.error(error);}
 finally{
  try{await preparedSession?.dispose();}
  finally{start.disabled=false;}
 }
});
