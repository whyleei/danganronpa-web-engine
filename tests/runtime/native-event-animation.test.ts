import test from 'node:test';import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {NativeEventTimeline} from '../../src/runtime/event-timeline.ts';
import {sampleNativeEventCurve,sampleNativeEventTransform,evaluateNativeEventCamera,applyNativeEventMotionSelection,nativeEventAngleDelta} from '../../src/runtime/native-event-animation.ts';
import {bindNativeEventModelAttachment,endNativeEventModel,releaseNativeEventModel,sampleNativeEventModel} from '../../src/runtime/native-event-model.ts';
import {endNativeEventCharacter,sampleNativeEventCharacter} from '../../src/runtime/native-event-character.ts';
import {endNativeEventParticle,nativeEventEffectNameBytes,sampleNativeEventParticle} from '../../src/runtime/native-event-particle.ts';
import {NativeActorPlacement} from '../../src/runtime/native-actor-placement.ts';
import {NativeModelMotion} from '../../src/runtime/native-model-motion.ts';
import {NativeEventDataResource} from '../../src/runtime/native-event-resource.ts';
import {NativeEventScriptRegistry} from '../../src/runtime/native-event-tasks.ts';
import {bindNativeRuntimeStorage,NATIVE_RUNTIME_STORAGE_BASE,NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {prepareEventArtifact} from '../../src/runtime/prepared-event.ts';
import {NativeActorBody,NativeActorChannel,NativeActorModel,NativeActorPool,NativePoolActor} from '../../src/runtime/native-actor-pool.ts';
import {NativeCharacterPreloader,NativeCharacterResources} from '../../src/runtime/native-character-preload.ts';
import {NativePlayerCreation} from '../../src/runtime/native-player-creation.ts';
import {bindNativePlayerMotionBanks} from '../../src/runtime/native-player-motion-request.ts';
import {NativeMapTable,nativeEventMapName} from '../../src/runtime/native-map-table.ts';
import {NativeModelPose} from '../../src/runtime/native-model-pose.ts';
import {NativeBpeRuntime,nativeBpeSpriteTracks,type NativeEmitterHandle} from '../../src/runtime/native-bpe-runtime.ts';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {playNativeEventMotionSound} from '../../src/runtime/native-event-motion-sound.ts';
import {NativeMapCollision,type NativeFloorSample} from '../../src/runtime/native-map-collision.ts';
import type {NativeEventTask} from '../../src/runtime/native-event-tasks.ts';
import {NativeMotionBank,type NativeMotionChannel} from '../../src/runtime/native-motion.ts';
import {NativeSceneTables,type EventCameraRecord,type SceneAnimationRecord} from '../../src/runtime/scene-data.ts';
import type {WorldPoint} from '../../src/runtime/native-world-state.ts';

test('Steam EV596 consumes negative EVTMDL windows as separate terminal samples',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const raw=await reader.bytes('data/_evt/e17_012_000.ev8');
  for(const source of [raw,prepareEventArtifact(raw)]){
   const resource=new NativeEventDataResource(596,1,source,null,new NativeEventScriptRegistry());
   await resource.prepare();
   try{
    const track=resource.animations.find(rows=>rows[0]?.chunk===11)!;
    assert.deepEqual(track.map(row=>[row.startFrame,row.endFrame]),[[-5894,-5799],[-5662,-5567],[0,0],[887,982]]);
    const samples:number[][]=[],ended:number[]=[];
    const timeline=new NativeEventTimeline(resource.file,{
     dialogueBusy:()=>false,script:()=>{},animation:(row,sample)=>{
      if(row.chunk===11&&!sample.setup)samples.push([row.index,sample.flags,sample.durationTicks,sample.elapsedTicks]);
     },animationEnd:row=>{if(row.chunk===11)ended.push(row.index);},
    });
    timeline.start(32,0);
    for(let frame=1;frame<=3;frame++)timeline.update(32,frame);
    assert.deepEqual(samples,[[0,82,3040,188641],[1,18,3040,181250],[2,18,0,99],[3,10,3040,32]]);
    assert.deepEqual(ended,[0,1,2]);
   }finally{await resource.dispose();}
  }
 }finally{await reader.close();}
});
test('Steam sound and particle tracks do not extend event completion, while timed maps contribute to it',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const cases=[
   {name:'e01_009_000',type:'OBJTYP_EVTSE',initialActive:6,finish:146,auxEnd:179},
   {name:'e04_175_000',type:'OBJTYP_EVTPTC',initialActive:9,finish:60,auxEnd:69},
   {name:'e05_090_000',type:'OBJTYP_DSOMAP',initialActive:22,finish:306,auxEnd:74},
  ] as const;
  for(const {name,type,initialActive,finish,auxEnd} of cases){
   const raw=await reader.bytes('data/_evt/'+name+'.ev8');
   for(const source of [raw,prepareEventArtifact(raw)]){
    const resource=new NativeEventDataResource(1,1,source,null,new NativeEventScriptRegistry());
    await resource.prepare();
    const samples: {frame:number;flags:number}[]=[],ended:number[]=[],scripts:number[]=[];
    let frame=0;
    const timeline=new NativeEventTimeline(resource.file,{
     dialogueBusy:()=>false,script:row=>{scripts.push(row.startFrame);},
     animation:(row,sample)=>{if(row.type===type&&!sample.setup)samples.push({frame,flags:sample.flags});},
     animationEnd:row=>{if(row.type===type)ended.push(row.endFrame);},
    });
    try{
     timeline.start(32,frame);
     assert.equal(timeline.activeCount,initialActive,name);
     const tick=()=>{
      if(timeline.limitTicks&&!timeline.progressCount)timeline.control(0);
      return timeline.update(32,frame);
     };
     for(frame=1;frame<finish;frame++)assert.ok(tick()>0,`${name} ended at ${frame}`);
     assert.equal(tick(),0,name);
     assert.ok(samples.some(sample=>!(sample.flags&9)),name);
     if(type!=='OBJTYP_DSOMAP'){
      // The terminal update still pumps sound or particles before reporting zero.
      assert.deepEqual(samples.at(-1),{frame:finish,flags:2});
      assert.deepEqual(ended,[]);
      assert.ok(timeline.progressCount>0);
     }else{
      assert.ok(samples[0].flags&8);
      assert.deepEqual(ended,[auxEnd]);
      assert.ok(samples.at(-1)!.flags&16);
     }
     if(type==='OBJTYP_EVTPTC')assert.deepEqual(scripts,[0,30]);
    }finally{await resource.dispose();}
   }
  }
 }finally{await reader.close();}
});
test('native curve distinguishes constant, normalized two-point and stored cubic coefficients',()=>{
 const b=new Uint8Array(1028),v=new DataView(b.buffer);v.setInt16(128,1,true);[3,4,5].forEach((n,i)=>v.setFloat32(132+128*i,n,true));assert.deepEqual(sampleNativeEventCurve(b,0,3,.7),[3,4,5]);
 v.setInt16(128,2,true);v.setFloat32(0,.25,true);v.setFloat32(4,.75,true);v.setFloat32(136,7,true);assert.equal(sampleNativeEventCurve(b,0,3,.5)[0],5,'native two-point path uses normalized time directly');
 v.setInt16(128,3,true);v.setFloat32(0,0,true);v.setFloat32(4,.5,true);v.setFloat32(8,1,true);v.setFloat32(132,0,true);v.setFloat32(136,10,true);v.setFloat32(140,20,true);assert.equal(sampleNativeEventCurve(b,0,3,.25)[0],5);
 v.setFloat32(132+384,1,true);assert.notEqual(sampleNativeEventCurve(b,0,3,.25)[0],5,'stored coefficient must affect the cubic result');
});
test('event camera preserves native+8 time, easing and five curve outputs',()=>{
 const data=new Uint8Array(2564),v=new DataView(data.buffer);data[752]=1;[8,15.2,1.7,0,.85].forEach((n,i)=>v.setFloat32(80+4*i,n,true));
 const row:EventCameraRecord={chunk:0,index:0,kind:'position',startFrame:0,endFrame:29,group:0,id:0,data};
 assert.deepEqual(sampleNativeEventTransform(data,0),[8,Math.fround(15.2),Math.fround(1.7),0,Math.fround(.85)]);
 let sample=evaluateNativeEventCamera(row,{flags:2,durationTicks:100,elapsedTicks:42})!;assert.equal(sample.time,.5);assert.equal(sample.position[0],8);
 data[2561]=1;sample=evaluateNativeEventCamera(row,{flags:2,durationTicks:100,elapsedTicks:42})!;assert.equal(sample.time,.25);assert.equal(evaluateNativeEventCamera(row,{flags:10,durationTicks:100,elapsedTicks:42}),null);
});
test('Steam EV camera preserves staged fields across delayed and independently ending tracks',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const raw=await Promise.all(['e00_003_000','e00_005_000','e02_062_000'].map(name=>reader.bytes('data/_evt/'+name+'.ev8')));
  for(const prepared of [false,true]){
   const b=bindNativeRuntimeStorage(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES)),memory=new DataView(b.memory.buffer);
   const write=(address:number,value:number)=>memory.setFloat32(address-NATIVE_RUNTIME_STORAGE_BASE,value,true);
   const read=(address:number)=>memory.getFloat32(address-NATIVE_RUNTIME_STORAGE_BASE,true);
   const view=()=>[0x802cc4,0x802cc8,0x802ccc,0x802cd0,0x802cd4,0x802cd8,0x802cbc].map(read);
   const active=new NativeEventDataResource(66,1,prepared?prepareEventArtifact(raw[0]):raw[0],null,new NativeEventScriptRegistry());
   const delayed=new NativeEventDataResource(67,1,prepared?prepareEventArtifact(raw[1]):raw[1],null,new NativeEventScriptRegistry());
   const split=new NativeEventDataResource(248,1,prepared?prepareEventArtifact(raw[2]):raw[2],null,new NativeEventScriptRegistry());
   const timeline=(event:NativeEventDataResource)=>new NativeEventTimeline(event.file,{
    staticChunks:new Set(event.runtime.tasks.filter(t=>t.type!==27&&t.type!==28).map(t=>t.chunk)),
    dialogueBusy:()=>false,script:()=>assert.fail('Focused camera test entered MSCRIPT'),
    animation:(record,sample)=>event.runtime.sampleCamera(record,sample),
   });
   try{
    await active.prepare();await delayed.prepare();
    const first=timeline(active),second=timeline(delayed);
    first.start(32,0);active.runtime.publishCamera(b.eventCamera);
    const previous=view();
    assert.deepEqual(previous,[8,15.2,1.7,3.8,15.2,1,1].map(Math.fround));
    await active.dispose();
    write(0x802cc4,81);write(0x802cd0,-92);write(0x802cbc,2);
    write(0x802cc0,.25);write(0x802cf0,1.3);
    second.start(32,0);delayed.runtime.publishCamera(b.eventCamera);
    assert.deepEqual(view(),previous);assert.equal(read(0x802cc0),0);
    assert.equal(read(0x802cf0),Math.fround(1.3));
    for(let frame=1;frame<=28;frame++){
     second.update(32,frame);delayed.runtime.publishCamera(b.eventCamera);
     assert.deepEqual(view(),previous);
    }
    second.update(32,29);delayed.runtime.publishCamera(b.eventCamera);
    const [position,target]=delayed.file.cameraTracks().map(track=>track[0].data);
    const dataView=(bytes:Uint8Array)=>new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    assert.equal(position[752],1);assert.equal(target[752],1);
    const authored=[position,target].flatMap(bytes=>{
     const row=dataView(bytes);
     return [80,84,88].map(at=>row.getFloat32(at,true));
    });
    assert.deepEqual(view(),[...authored,dataView(position).getFloat32(96,true)]);
    const rows=delayed.file.cameraTracks().flat();
    const lastFrame=Math.max(...rows.map(row=>row.endFrame))+rows.length+2;
    for(let frame=30;frame<=lastFrame;frame++){
     second.update(32,frame);delayed.runtime.publishCamera(b.eventCamera);
    }
    assert.equal(second.activeCount,0);
    const last=view();
    write(0x802cc4,103);
    delayed.runtime.publishCamera(b.eventCamera);
    assert.equal(read(0x802cc4),103);
    const elevated=last.map((n,i)=>i===2||i===5?Math.fround(n+500):n);
    delayed.runtime.publishCamera(b.eventCamera,500);assert.deepEqual(view(),elevated);
    delayed.runtime.publishCamera(b.eventCamera,500);assert.deepEqual(view(),elevated);

    await split.prepare();
    const final=timeline(split);final.start(32,0);split.runtime.publishCamera(b.eventCamera);
    let frame=1;
    for(;frame<125&&final.activeCount!==1;frame++){
     final.update(32,frame);split.runtime.publishCamera(b.eventCamera);
    }
    assert.equal(final.activeCount,1);
    const transition=view();
    for(let i=0;i<10;i++){
     assert.equal(final.update(32,frame++),1);
     split.runtime.publishCamera(b.eventCamera);
     assert.deepEqual(view().slice(3,6),transition.slice(3,6));
    }
    assert.notDeepEqual(view().slice(0,3),transition.slice(0,3));
   }finally{await Promise.all([active.dispose(),delayed.dispose(),split.dispose()]);}
  }
 }finally{await reader.close();}
});
test('EVTMDL borrows the first matching character model and honors the signed attachment part',()=>{
 const task=(type:number,group:number):NativeEventTask=>({type,group,chunk:0,eventId:1,active:true,memory:new Uint8Array(272),records:[],actors:null,manager:null,phase:'initialized',current:null});
 const child=task(24,9),parent=task(23,2),actor=new NativePoolActor(3),model=new NativeActorModel(4);
 const row=Buffer.alloc(2668);
 row[2608]=2;row.writeInt16LE(2,2612);row.write('HEAD',2636);
 const psca=Buffer.alloc(160);
 psca.write('PSCa');psca[4]=3;psca.writeBigUInt64LE(112n,104);
 for(const [part,offset,name] of [[0,136,'ROOT'],[1,141,'HEAD'],[2,146,'TAIL']] as const){
  psca.writeBigUInt64LE(BigInt(offset),112+8*part);psca.write(name,offset);
 }
 parent.modelActor={actor,generation:actor.allocationGeneration};
 bindNativeEventModelAttachment(child,[parent],model,row);
 assert.equal(model.parent,null);
 actor.serial=1;
 actor.model=new NativeActorModel(3);actor.model.psca=psca;
 bindNativeEventModelAttachment(child,[parent],model,row);
 assert.strictEqual(model.parent,actor.model);assert.equal(model.i16(224),-1);
 row[2608]=1;bindNativeEventModelAttachment(child,[parent],model,row);
 assert.equal(model.i16(224),1);
 row[2608]=0;bindNativeEventModelAttachment(child,[parent],model,row);
 assert.equal(model.parent,null);
 assert.ok(Math.abs(nativeEventAngleDelta(3.1,-3.1)-(Math.PI*2-6.2))<.000001);
});

test('Steam e04_174 EVTPTC and EVTMDL borrow only the live event model pose',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [raw,maps,events,characters,pchr,ptcl]=await Promise.all(['data/_evt/e04_174_000.ev8',...['maps','event','character','pchr','ptcl'].map(n=>'data/_dat/'+n+'64.bnd')].map(path=>reader.bytes(path)));
  const tables=new NativeSceneTables(maps,events,characters,pchr),mapTable=new NativeMapTable(maps);
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(pchr,ptcl,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path),path),async path=>reader.index.assets.some(asset=>asset.path===path),()=>{});
  const actors=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
  {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
  const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1},pose=new NativeModelPose(actors);
  try{
   for(const source of [raw,prepareEventArtifact(raw)]){
    const resource=new NativeEventDataResource(1,0,source,null,new NativeEventScriptRegistry());
    await resource.prepare();
    const tasks=resource.runtime.tasks,particle=tasks.find(task=>task.type===25)!,parent=tasks.find(task=>task.type===24)!;
    const mapId=mapTable.eventMapId(nativeEventMapName(tasks.find(task=>task.type===21)!.records[0]));assert.notEqual(mapId,null);
    const collision=new NativeMapCollision(await reader.bytes('data/_map/'+mapTable.record(mapId!).geometry),1000);
    const placement=new NativeActorPlacement(()=>collision,()=>0,()=>0),motion=new NativeModelMotion();
    const preload=(id:number)=>resources.ensureEventModel(id);
    const modelOwner={preload,allocate:(id:number)=>actors.allocate(id),owns:(actor:NativePoolActor)=>actors.lifecycle.owns(actor),release:(actor:NativePoolActor)=>actors.lifecycle.release(actor),placement,motion};
    const modelId=tables.modelIdFromEventRecord(parent.records[0]);
    await preload(modelId);new DataView(parent.memory.buffer).setInt32(104,modelId,true);
    const effects=new NativeBpeRuntime(NativeRandom.seeded(1));
    const row=particle.records[0],effect=resources.effectId(nativeEventEffectNameBytes(row))!;
    assert.equal(effect,62);if(!resources.effects.has(effect))await resources.effect(effect);
    const emitterSamples:{position:WorldPoint;heading:number;size:number}[]=[];
    const owner={resources,collision:()=>collision,pose:()=>pose,runtime:{start:(...args:Parameters<typeof effects.start>):NativeEmitterHandle|undefined=>{
     const [prepared,position,heading=0,size=1]=args,handle=effects.start(prepared,position,heading,size);
     emitterSamples.push({position,heading,size});
     return handle&&{...handle,move:(next,nextHeading=heading,nextSize=size)=>{
      emitterSamples.push({position:next,heading:nextHeading,size:nextSize});handle.move(next,nextHeading,nextSize);
     }};
    }}};
    let child:NativeEventTask|undefined;
    resource.attachConsumer(()=>{
     endNativeEventParticle(particle);releaseNativeEventModel(parent,modelOwner);
     if(child)releaseNativeEventModel(child,modelOwner);
    });
    const active={index:0,flags:2,durationTicks:320,elapsedTicks:32,frozen:false,initial:false,setup:false};
    try{
     const original=new DataView(row.buffer,row.byteOffset,row.byteLength);
     const initial=[80,84,88].map(at=>original.getFloat32(at,true));
     sampleNativeEventParticle(particle,tasks,{...active,frozen:true},owner,clock);
     assert.deepEqual(emitterSamples,[{position:initial,heading:0,size:1}]);
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.equal(emitterSamples.length,2);
     assert.deepEqual(emitterSamples.at(-1)?.position,initial);
     effects.advanceEmitters(32);effects.advanceParticles(32,1);assert.ok(effects.pools.particleCount>0);
     endNativeEventParticle(particle);

     const occupied=Array.from({length:effects.pools.emitterCapacity-effects.pools.emitterCount},
      ()=>effects.start(resources.effects.get(effect)!,[0,0,0])!);
     assert.equal(effects.pools.emitterCount,effects.pools.emitterCapacity);
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.equal(particle.eventParticle,null);
     occupied.forEach(handle=>handle.cancelBeforeUpdate());
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.equal(particle.eventParticle,null);
     endNativeEventParticle(particle);

     const unmatched=row.slice();
     unmatched.fill(0,2560,2592);unmatched[2560]=0x81;
     particle.records[0]=unmatched;
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.equal(particle.eventParticle,undefined);

     // Keep the real PTCL/BPE data and exercise the planar yaw threshold.
     const curve=row.slice(),curveFields=new DataView(curve.buffer);
     curve[752]=2;curve[2596]=0;curve[2597]&=~2;curve[2600]|=4;
     curveFields.setInt16(756+128,2,true);
     for(const [axis,end] of [-.000001,0,100].entries()){
      const at=756+132+128*axis;
      curveFields.setFloat32(at,0,true);curveFields.setFloat32(at+4,end,true);
     }
     curveFields.setInt16(1784+128,1,true);curveFields.setFloat32(1784+132,0,true);
     curveFields.setFloat32(1784+132+128,1,true);
     particle.records[0]=curve;
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.equal(emitterSamples.at(-1)?.position[2],12.5);
     assert.equal(emitterSamples.at(-1)?.heading,0);
     curveFields.setFloat32(756+132+4,-1,true);
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.equal(emitterSamples.at(-1)?.heading,Math.fround(Math.PI));
     endNativeEventParticle(particle);

     sampleNativeEventModel(parent,tasks,active,modelOwner,clock);
     const attached=parent.modelActor!.actor,model=attached.model!,psca=model.psca!,names=new DataView(psca.buffer,psca.byteOffset,psca.byteLength);
     const table=Number(names.getBigUint64(104,true)),at=Number(names.getBigUint64(table+8,true)),end=psca.indexOf(0,at);
     assert.ok(end>at&&end-at<32);
     // The installed records use world-space effects. Supply the native
     // attachment fields as a fixture while keeping the EV/BPE/model data real.
     const attachment=row.slice(),fields=new DataView(attachment.buffer,attachment.byteOffset,attachment.byteLength);
     attachment[2596]=2;attachment[2597]|=2;attachment[2604]=1;fields.setInt16(2608,parent.group,true);
     fields.setFloat32(92,.25,true);fields.setFloat32(96,.75,true);fields.setFloat32(2620,2,true);
     attachment.fill(0,2632,2664);attachment.set(psca.subarray(at,end),2632);
     particle.records[0]=attachment;
     placement.heading(attached,Math.fround(Math.PI/2));model.flags&=~0x1000;
     const beforeAttach=emitterSamples.length;
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.deepEqual(emitterSamples[beforeAttach],{position:initial,heading:0,size:1});
     assert.equal(emitterSamples.length,beforeAttach+2);
     assert.equal(particle.particleAttachment?.model,model);assert.equal(particle.particleAttachment?.part,1);
     const matrix=new Float32Array(16);pose.renderPalette(model,[1],matrix);
     const expected=[12,13,14].map((index,i)=>Math.fround(Math.fround(matrix[i]*2)+matrix[index]));
     assert.deepEqual(emitterSamples.at(-1),{position:expected,heading:Math.fround(model.heading+.25),size:.75});

     const before=emitterSamples.length;
     sampleNativeEventParticle(particle,tasks,{...active,frozen:true},owner,clock);
     assert.equal(emitterSamples.length,before);

     const childActor=actors.allocate(modelId)!,childModel=childActor.model!;
     const childRow=parent.records[0].slice(),childFields=new DataView(childRow.buffer,childRow.byteOffset,childRow.byteLength);
     childRow[2608]=1;childFields.setInt16(2612,parent.group,true);
     childRow.fill(0,2636,2668);childRow.set(psca.subarray(at,end),2636);
     child={...parent,records:[childRow],memory:new Uint8Array(272),modelActor:{actor:childActor,generation:childActor.allocationGeneration}};
     bindNativeEventModelAttachment(child,tasks,childModel,childRow);
     assert.equal(childModel.parent,model);
     actors.lifecycle.release(attached);
     // BA850 leaves the task reference and original generation in place until the event ends.
     assert.equal(parent.modelActor!.actor,attached);
     assert.equal(attached.allocationGeneration,parent.modelActor!.generation);
     sampleNativeEventParticle(particle,tasks,active,owner,clock);
     assert.equal(particle.particleAttachment,undefined);assert.deepEqual(emitterSamples.at(-1)?.position,[0,0,0]);
     sampleNativeEventModel(child,tasks,{...active,frozen:true},modelOwner,clock);
     assert.equal(childModel.parent,null);assert.equal(child.parentGeneration,undefined);
    }finally{await resource.dispose();}
    assert.equal(actors.lifecycle.size,0);assert.equal(particle.eventParticle,undefined);
    const drainTicks=Math.max(100,...nativeBpeSpriteTracks(resources.effects.get(effect)!).map(track=>track.life[1]))+1;
    for(let i=0;i<drainTicks&&effects.pools.emitterCount;i++){effects.advanceEmitters(32);effects.advanceParticles(32,1);}
    assert.equal(effects.pools.emitterCount,0);assert.equal(effects.pools.particleCount,0);
   }
  }finally{resources.dispose();}
 }finally{await reader.close();}
});
test('0744E0 applies five-part native motion masks, immediate restart and explicit bone adapter requirement',()=>{
 const b=Buffer.alloc(184);b.write('PSCa');b.writeInt16LE(1,6);b.writeUInt16LE(1,10);b.writeBigUInt64LE(128n,32);b.writeBigUInt64LE(160n,128);b.writeUInt16LE(0x8004,162);const bank=new NativeMotionBank(b);
 const channel:NativeMotionChannel={speed:32,flags:0,clip:0,previousClip:-1,remainingTicks:0,durationTicks:0,keyIndex:0,commands:0,frame:-1,previousFrame:-1,interpolation:0,directoryFlags:0,mergeThreshold:0,mergeLimit:0};
 const data=new Uint8Array(2704),v=new DataView(data.buffer);v.setUint32(2624,1,true);const row:SceneAnimationRecord={type:'OBJTYP_DSOCHR',chunk:0,index:0,startFrame:0,endFrame:5,group:0,id:0,name:'',data},model={flags:0,channel,bank,bankFlags:0 as const};
 const result=applyNativeEventMotionSelection(row,[model,null,null,null,null],{restart:true,boneOverrideEnabled:false,clock:{integerDelta:32,floatingDelta:32}});assert.equal(result[0].clip,0);assert.equal(channel.previousClip,0);assert.equal(channel.interpolation,1);assert.equal(channel.flags&0x20,0);assert.equal(model.flags,0x30);
 data[2672]=1;assert.throws(()=>applyNativeEventMotionSelection(row,[model,null,null,null,null],{restart:true,boneOverrideEnabled:true,clock:{integerDelta:32,floatingDelta:32}}),/bone override/);
});
test('002080 selects one sound marker with body priority, native floor material and mute gates',()=>{
 const actor=new NativePoolActor(0),child=new NativePoolActor(1);
 actor.id=148;child.id=1;actor.attachments[2]=child;
 actor.model=new NativeActorModel(0);child.model=new NativeActorModel(1);
 const body=new NativeActorChannel(0),accessory=new NativeActorChannel(1);
 actor.model.channels[0]=body;child.model.channels[0]=accessory;
 actor.physics=new NativeActorBody(0);
 const position=actor.physics.position;
 position[0]=1;position[1]=2;position[2]=3;
 const source=Buffer.alloc(64);source.write('PSM9');
 const collision=new NativeMapCollision(source,1000);
 let material=8,noFloor=false;
 collision.sampleFloor=(x,y,z,mask,backface,out:NativeFloorSample)=>{
  assert.deepEqual([x,y,z,mask,backface],[1,2,Math.fround(3.1),0,false]);
  out.polygon=0;out.height=noFloor?1000:0;return out;
 };
 Object.defineProperty(collision.faces,0,{get:()=>({mask:material<<28})});
 const ids:number[]=[];
 const owner={collision:()=>collision,play:(id:number)=>ids.push(id)};
 body.flags=accessory.flags=4;body.commands=0x4100;accessory.commands=0x1000;
 playNativeEventMotionSound(actor,0x1000,0,owner);
 playNativeEventMotionSound(actor,0,0x8000,owner);
 assert.deepEqual(ids,[]);
 playNativeEventMotionSound(actor,0,0,owner);
 material=10;playNativeEventMotionSound(actor,0,0,owner);
 noFloor=true;playNativeEventMotionSound(actor,0,0,owner);
 body.commands=0x4800;playNativeEventMotionSound(actor,0,0,owner);
 body.flags|=16;playNativeEventMotionSound(actor,0,0,owner);
 assert.deepEqual(ids,[666,152,743,702]);
});

test('Steam EVENT67 freezes EVTMDL and DSOCHR playback and preserves reused actors at teardown',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const [raw,maps,events,characters,models]=await Promise.all(['data/_evt/e00_005_000.ev8',...['maps64','event64','character64','pchr64'].map(n=>'data/_dat/'+n+'.bnd')].map(path=>reader.bytes(path)));
  const tables=new NativeSceneTables(maps,events,characters,models),clock={integerDelta:32,floatingDelta:32};
  const placement=new NativeActorPlacement(()=>null,()=>0,()=>0),unexpected=()=>assert.fail('A frozen live actor changed its resource bindings');
  for(const source of [raw,prepareEventArtifact(raw)]){
   const resource=new NativeEventDataResource(67,tables.event(67).flags,source,null,new NativeEventScriptRegistry());
   await resource.prepare();
   for(const [type,index,elapsed,last] of [[24,136,156,164],[23,136,144,212]]){
    const task=resource.runtime.tasks.find(t=>t.type===type&&t.records[0][752]===1&&(type===23||!t.records[0][2608]))!;
    assert.ok(task);
    const actor=new NativePoolActor(type),model=actor.model=new NativeActorModel(type);
    model.channels[0]=new NativeActorChannel(type);
    model.position[0]=123;model.position[1]=321;
    task.modelActor={actor,generation:actor.allocationGeneration};
    const memory=new DataView(task.memory.buffer),row=task.records[0],v=new DataView(row.buffer,row.byteOffset,row.byteLength);
    if(type===23){
     assert.ok(tables.eventCharacterId(row)>0);
     const unknown=row.slice();
     unknown.fill(0,2560,2624);
     unknown[2560]=0x82; // Unpaired Shift-JIS lead byte in an opaque native name.
     assert.equal(tables.eventCharacterId(unknown),0);
     assert.equal(tables.eventCharacterMotionSetId(unknown),-1);
     unknown[2592]=0x82;
     assert.equal(tables.eventCharacterMotionSetId(unknown),0);
     const empty=unknown.slice();
     empty[2592]=0;
     assert.deepEqual([...tables.eventCharacterMotionSets([empty,unknown])],[]);
     assert.deepEqual([...tables.eventCharacterMotionSets([unknown,empty])],[0]);
    }
    const duration=32*(v.getInt32(4,true)-v.getInt32(0,true));
    memory.setInt32(index,0,true);memory.setInt32(last,0,true);memory.setInt32(elapsed,32,true);
    memory.setInt32(type===23?140:152,duration,true);
    const owner={owns:(a:NativePoolActor)=>a===actor,release:unexpected,placement,motion:new NativeModelMotion(),
     preload:unexpected,allocate:unexpected,preloadCharacter:unexpected,preloadMotionSet:unexpected,createCharacter:unexpected,bindMotionSet:unexpected};
    const sample={index:0,flags:2,durationTicks:duration,elapsedTicks:64,frozen:true,initial:false,setup:false};
    const update=()=>type===24?sampleNativeEventModel(task,resource.runtime.tasks,sample,owner,clock):
     sampleNativeEventCharacter(task,sample,owner,tables,clock,0);
    update();
    assert.equal(memory.getInt32(elapsed,true),32);assert.deepEqual([...model.position],[123,321,0]);
    sample.frozen=false;update();
    assert.equal(memory.getInt32(elapsed,true),Math.min(72,duration));
    assert.notDeepEqual([...model.position],[123,321,0]);assert.equal(task.modelActor.actor,actor);

    // Supply the terminal bits and model a pool slot reuse before animationEnd.
    task.current=row.slice();
    task.current[type===24?2605:2645]|=2;
    actor.serial=1;
    const end=()=>type===24?endNativeEventModel(task):endNativeEventCharacter(task,owner,clock);
    end();
    assert.equal(model.flags&1,1);
    actor.allocationGeneration++;
    const replacement=actor.model=new NativeActorModel(type);
    model.flags&=~1;
    if(type===23){
     task.current[2645]|=8;
     task.boneOverride={index:0,part:1,record:task.current,rotation:[0,0,0]};
    }
    end();
    assert.equal(memory.getInt32(last,true),-2);
    assert.equal(task.boneOverride,undefined);
    assert.equal(replacement.flags&1,0);
    assert.equal(model.flags&1,0);
   }
   await resource.dispose();
  }
 }finally{await reader.close();}
});

test('Steam EVENT67 applies authored DSOCHR restart before sound and clears its timed joint when rewound',{skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader(),load=(path:string)=>reader.bytes(path);
 try{
  const [raw,maps,events,characters,models,particles]=await Promise.all([
   'data/_evt/e00_005_000.ev8',...['maps','event','character','pchr','ptcl'].map(n=>'data/_dat/'+n+'64.bnd'),
  ].map(load));
  const tables=new NativeSceneTables(maps,events,characters,models),state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const collision=new NativeMapCollision(await load('data/_map/'+tables.map(102).file),1000);
  const resources=new NativeCharacterResources(models,particles,state,load,async path=>decodeBtx(await load(path),path),
   async path=>reader.index.assets.some(asset=>asset.path===path),()=>{});
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
  {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>{}});
  const preloader=new NativeCharacterPreloader(characters,resources,state),motion=new NativeModelMotion(),pose=new NativeModelPose(pool);
  const placement=new NativeActorPlacement(()=>collision,()=>0,()=>0),clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
  const unexpected=()=>assert.fail('Unexpected player-only update');
  const factory=new NativePlayerCreation(characters,pool,placement,{worldFlags:()=>0,initialPosition:()=>[0,0,0],modelVisibility:()=>0,
   preload:id=>preloader.prepare(id),work22:()=>0,enterState1:unexpected,motionBanks:unexpected,update:unexpected,camera:unexpected});
  const cues:number[]=[];
  const owner={placement,motion,pose:()=>pose,owns:(actor:NativePoolActor)=>pool.lifecycle.owns(actor),
   release:(actor:NativePoolActor)=>{factory.releaseAttachments(actor);pool.lifecycle.release(actor);},
   preloadCharacter:(id:number)=>preloader.prepare(id),preloadMotionSet:(id:number)=>preloader.prepareMotionSet(id),
   createCharacter:(id:number)=>factory.createResidentCharacter(id),
   bindMotionSet:(actor:NativePoolActor,id:number)=>bindNativePlayerMotionBanks(pool,actor,characters,id),
   motionSound:{collision:()=>collision,play:(id:number)=>cues.push(id)}};
  try{
   for(const source of [raw,prepareEventArtifact(raw)]){
    const resource=new NativeEventDataResource(67,tables.event(67).flags,source,null,new NativeEventScriptRegistry());
    await resource.prepare();
    const task=resource.runtime.tasks.find(task=>task.type===23&&tables.eventCharacterId(task.records[0])===188)!;
    resource.attachConsumer(()=>releaseNativeEventModel(task,owner));
    try{
     await owner.preloadCharacter(188);
     for(const bank of tables.eventCharacterMotionSets(task.records))await owner.preloadMotionSet(bank);
     new DataView(task.memory.buffer).setInt32(120,188,true);
     const sample=(index:number)=>{
      const row=new DataView(task.records[index].buffer,task.records[index].byteOffset);
      const durationTicks=32*(row.getInt32(4,true)-row.getInt32(0,true));
      sampleNativeEventCharacter(task,{index,flags:2,durationTicks,elapsedTicks:32,frozen:false,initial:false,setup:false},owner,tables,clock,0);
     };
     sample(0);
     const model=task.modelActor!.actor.model!,channel=model.channels[0]!;
     assert.equal(channel.clip,196);assert.equal(task.boneOverride?.index,0);
     channel.flags=(channel.flags&~0x10)|4;
     channel.commands=0x800; // An outgoing keyed sound left in clip 196.
     cues.length=0;
     sample(1);
     assert.equal(channel.clip,197);
     assert.ok(!(channel.commands&0x800));assert.ok(!cues.includes(743));
     sample(4);assert.equal(task.boneOverride?.index,4);
     sample(2);assert.equal(task.boneOverride,undefined);
    }finally{await resource.dispose();}
    assert.equal(pool.lifecycle.size,0);
   }
  }finally{resources.dispose();}
 }finally{await reader.close();}
});
