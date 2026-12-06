import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import test from 'node:test';
import {NativeFinisherPresentation,NativeFinisherTable,NATIVE_FINISHER_TABLE} from '../../src/runtime/native-finisher-presentation.ts';
import {NativeFinisherModels} from '../../src/runtime/native-finisher-models.ts';
import {decodeNativeUiTexture} from '../../src/runtime/dialogue-window.ts';
import {decodeBtx} from '../../src/formats/btx.ts';
import {NativeActorPlacement} from '../../src/runtime/native-actor-placement.ts';
import {NativeActorModel,NativeActorPool} from '../../src/runtime/native-actor-pool.ts';
import {NativeBpeRuntime} from '../../src/runtime/native-bpe-runtime.ts';
import {NativeCharacterPreloader,NativeCharacterResources} from '../../src/runtime/native-character-preload.ts';
import {NativeModelMotion} from '../../src/runtime/native-model-motion.ts';
import {NativeModelPose} from '../../src/runtime/native-model-pose.ts';
import {NativeMapCollision} from '../../src/runtime/native-map-collision.ts';
import {NativeMapTable} from '../../src/runtime/native-map-table.ts';
import {NativePlayerCreation} from '../../src/runtime/native-player-creation.ts';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import {NativeUiResources,nativeUiResourcePath} from '../../src/runtime/native-ui-resource.ts';
import {advanceFade,readFadePalette,startFadeFromColor,startFadeToColor,type FadeState} from '../../src/runtime/fade.ts';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';

test('Steam finisher marker samples play the six installed CHOKKIN64 Flash styles', {skip:!existsSync('dataset.local.json')},async()=>{
 const reader=await localCpkReader();
 try{
  const paths=new Set(reader.index.assets.map(row=>row.path));
  const table=new NativeFinisherTable(await reader.bytes(NATIVE_FINISHER_TABLE));
  let blockedPath:string|undefined;
  const ui=new NativeUiResources({
   textureLifetime:'managed',worldFlags:()=>0,resolve:(file,kind)=>nativeUiResourcePath(file,kind,3),
   load:path=>path===blockedPath?Promise.reject(Error('CPK member unavailable')):reader.bytes(path),
   texture:async source=>{const t=decodeNativeUiTexture(source);return {...t,resource:t};},
   occupied:()=>false,releaseTexture:()=>{},
  });
  const cues:number[]=[];
  const rng=NativeRandom.seeded(19),expectedRng=NativeRandom.seeded(19);
  const [characters,models,effects,maps,params]=await Promise.all(['character','pchr','ptcl','maps','params'].map(name=>reader.bytes('data/_dat/'+name+'64.bnd')));
  const mapFile=new NativeMapTable(maps).record(101).geometry;
  const collision=new NativeMapCollision(await reader.bytes('data/_map/'+mapFile),1000);
  const state={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
  const resources=new NativeCharacterResources(models,effects,state,path=>reader.bytes(path),async path=>decodeBtx(await reader.bytes(path)),
   async path=>paths.has(path),()=>{});
  const particles=new NativeBpeRuntime<ReturnType<typeof decodeBtx>>(NativeRandom.seeded(5)),fades:([boolean,number,number])[]=[],started:number[]=[];
  const fade:FadeState={worldFlags:0,color:0,rate:0,progress:0,direction:0},palette=readFadePalette(params);
  const presentation=new NativeFinisherPresentation({ui,language:3,exists:async path=>paths.has(path),device:()=>2,random:rng,cue:id=>cues.push(id),
   prepareEffect:async id=>{if(!resources.effects.has(id))await resources.effect(id);particles.prepare(resources.effects.get(id)!);},
   startEffect:(id,point)=>{started.push(id);return particles.start(resources.effects.get(id)!,point);},
   fadeBusy:()=>!!(fade.worldFlags&0x400000),
   fade(out,ticks,color){fades.push([out,ticks,color]);(out?startFadeToColor:startFadeFromColor)(fade,ticks,color,palette);},
  });
  const pool=new NativeActorPool(resources,{player:null,chasers:[null,null],attachments:Array(80).fill(null),attachmentCount:0,
   controllers:Array(17).fill(null),controllerCount:0,selectedController:-1,markerByte:0},
   {worldFlags:()=>0,scale:()=>1,stateExit:new Map(),releasePlayerAttachments:()=>assert.fail('cutscene actor published as player')});
  const preloader=new NativeCharacterPreloader(characters,resources,state),placement=new NativeActorPlacement(()=>collision,()=>0,()=>0);
  const factory=new NativePlayerCreation(characters,pool,placement,{...state,worldFlags:()=>0,initialPosition:()=>[0,0,0],
   modelVisibility:()=>0,preload:id=>preloader.prepare(id),enterState1:()=>assert.fail('cutscene actor entered live player state'),
   motionBanks:()=>{},camera:()=>{},update:()=>{}});
  const motion=new NativeModelMotion(),pose=new NativeModelPose(pool),finisherModels=new NativeFinisherModels(pool,factory,()=>preloader.prepare(5),motion);
  const off={flags:0,commands:0},sound={flags:4,commands:0x1000},nextMovie={flags:4,commands:0x8000000};
  const noTime={normalizedDelta:0},tick={normalizedDelta:1};
  const label=(record:NonNullable<(typeof ui.records)[number]>)=>new TextDecoder().decode(record.bytes.subarray(144,208)).split('\0',1)[0];
  const visible=()=>ui.records.filter(r=>r?.bytes[3]);
  try{
   for(let i=0;i<6;i++){
    const style=table.style(i);
    assert.equal(style.damage,1000);
    assert.deepEqual(style.movies.map(m=>m.order),[[0],[0],[0],[0,-30],[0,50,95],[0,-6,128]][i]);
    assert.ok(await presentation.open(style,78));
    assert.equal(visible().length,1);
    presentation.advance({flags:0,commands:0x8001000},off,noTime);
    assert.equal(visible().length,1);
    for(let n=1;n<style.movies.length;n++){
     presentation.advance(nextMovie,off,noTime);
     assert.equal(visible().length,n+1);
    }
    assert.deepEqual(visible().map(r=>r!.v.getInt16(56,true)),style.movies.map(m=>m.order));
    assert.ok(visible().every(r=>label(r!)==='fl_in'));
    if(i===4){
     const eyes=visible()[2]!.names.get('i_choki_eye_kuma')?.v.getInt16(16,true);
     assert.ok(eyes!==undefined&&ui.textures.get(eyes)?.name.endsWith('/choki_eye_kotoko.btx'));
     presentation.advance({flags:4,commands:0x10000000},off,noTime);
     assert.equal(label(visible()[1]!), 'fl_stop');
    }
    if(i===5){
     const [_,fade,door]=visible();
     assert.equal(fade!.bytes[292],1);
     assert.equal(door!.names.get('p_choki_genki_001_tx')!.v.getInt16(28,true),314);
    }
    const expected=[];
    const start=cues.length;
    for(let marker=0;marker<6;marker++){
     for(const steps of style.cues){
      const choices=steps[marker];
      if(choices?.length)expected.push(choices[expectedRng.inclusive(0,choices.length-1)]);
     }
     presentation.advance(sound,sound,noTime);
    }
    assert.deepEqual(cues.slice(start),expected);
    const backgrounds=presentation.backgroundWork();
    assert.equal(backgrounds[0].positions[2],960);
    assert.equal(backgrounds[0].positions[5],i===5?544:512);
    assert.ok(backgrounds.every(quad=>quad.texture.references>0));
    assert.equal(backgrounds.filter(quad=>quad.bucket===4099).length,i<4?5:0);
    const cloud=backgrounds.find(quad=>quad.bucket===1)!;
    for(let n=0;n<4;n++)presentation.advance(off,{flags:4,commands:0x12800000},tick);
    const moved=presentation.backgroundWork().find(quad=>quad.bucket===1)!;
    const recipe=style.backgrounds[1],speed=recipe.velocities[1];
    let expectedX=recipe.x;
    for(let n=0;n<4;n++)expectedX=Math.fround(expectedX+speed);
    assert.equal(moved.positions[0],Math.trunc(expectedX));
    assert.ok(moved.positions[0]>cloud.positions[0]);
    assert.deepEqual(presentation.backgroundWork().find(quad=>quad.bucket===1),moved);
    const work=ui.advanceDisplayPass(0).concat(ui.advanceDisplayPass(1));
    assert.ok(work.length>0);
    assert.ok(work.every(p=>p.positions.every(Number.isFinite)));
    presentation.close();
    assert.equal(ui.records.filter(Boolean).length,0);assert.equal(ui.textures.size,0);
   }
   assert.ok(cues.length>0);
   const pending=presentation.open(table.style(4),17);
   presentation.close();
   assert.equal(await pending,false);
   assert.equal(ui.textures.size,0);
   blockedPath='data/_flash/ha/choki_act_001_sign.pak';
   await assert.rejects(presentation.open(table.style(4),17),/CPK member unavailable/);
   assert.equal(ui.records.filter(Boolean).length,0);assert.equal(ui.textures.size,0);
   blockedPath=undefined;
   assert.ok(await presentation.open(table.style(4),17));
   presentation.close();
   for(let i=0;i<6;i++){
    const style=table.style(i),start=cues.length;
    await finisherModels.prepare(i);
    finisherModels.open(i);
    await presentation.open(style,6);
    assert.equal(pool.lifecycle.players.player,null);
    assert.ok([...pool.lifecycle.ordered()].every(actor=>actor.physics===null));
    const clock={integerDelta:32,floatingDelta:32,normalizedDelta:1};
    let finished=false;
    for(let n=0;n<900&&!finished;n++){
     for(const actor of pool.lifecycle.ordered())if(actor.model instanceof NativeActorModel){
      motion.update(actor.model,clock);
      actor.model.flags&=~0x1000;
     }
     const sample=finisherModels.sample();
     assert.equal(sample.player.clip,i);assert.equal(sample.target.clip,0);
     presentation.advance(sample.player,sample.target,clock,{origin:[...sample.model.position],eye:[5,0,500],
      bone:id=>{pose.evaluate(sample.model,clock);return pose.bonePoint(sample.model,id,[0,0,0]);}});
     ui.advanceDisplayPass(0);ui.advanceDisplayPass(1);
     advanceFade(fade,32);particles.advanceEmitters(32);particles.advanceParticles(32,1);
     finished=sample.finished;
    }
    assert.ok(finished,'authored tableau did not finish in style '+i);
    assert.equal(visible().length,style.movies.length);
    assert.ok(cues.length>start,'authored motion did not request cues in style '+i);
    finisherModels.close();presentation.close();
    for(const effect of resources.effects.values())particles.retire(effect);
    assert.equal(pool.lifecycle.size,0);assert.equal(ui.textures.size,0);
   }
   assert.deepEqual([...new Set(started)].sort((a,b)=>a-b),[112,116,142]);
   assert.ok(fades.some(([out,ticks,color])=>out&&ticks===5&&color===6));
   assert.ok(fades.some(([out,ticks,color])=>!out&&ticks===15&&color===6));
   assert.equal(particles.pools.emitterCount,0);
  }finally{finisherModels.close();presentation.close();ui.dispose();resources.dispose();}
 }finally{await reader.close();}
});
