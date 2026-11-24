/** Installed-resource integration audit. No fabricated native boot/perception. */
import path from 'node:path';import {parseArgs} from 'node:util';import assert from 'node:assert/strict';
import {loadConfig,loadIndex,selectAsset,withAsset,atomicJson,sha256} from '../src/dataset.ts';
import {NativeSceneTables,NativeEventFile} from '../src/runtime/scene-data.ts';
import {NativeMotionBank,nativeMotionDurationFrames,advanceNativeMotionChannel,type NativeMotionChannel} from '../src/runtime/native-motion.ts';
import {nativeWaitSequence} from '../src/runtime/native-enemy-ai.ts';
import {nativeEnemyMotionClip,requestNativeAiMotion,updateNativeAiSequence,type NativeAiSequenceState,type NativeAiMotionActor} from '../src/runtime/native-ai-sequence.ts';
import {NativeEventTimeline} from '../src/runtime/event-timeline.ts';
import {decodeNativeBnc} from '../src/runtime/bnc-model.ts';
import {evaluateNativeEventCamera} from '../src/runtime/native-event-animation.ts';
import {NativeDialogueMovie,nativeUiPak,decodeNativeUiTexture,NativeBitmapFont,NativeFontRules,layoutNativeDialogue,NATIVE_DIALOGUE_FILES} from '../src/runtime/dialogue-window.ts';
import {decodeLin} from '../src/formats/lin.ts';
const {values}=parseArgs({options:{config:{type:'string',default:'dataset.local.json'},dataset:{type:'string',default:'udg-steam-ko'}}});
const config=await loadConfig(path.resolve(values.config!)),index=await loadIndex(config,values.dataset!),sources:{path:string;sha256:string}[]=[];
const bytes=async(name:string)=>{const b=await withAsset(config,index,selectAsset(index,name),(a,e)=>a.readMember(e,{maxBytes:32*1024*1024}));sources.push({path:name,sha256:sha256(b)});return b;};
const data=await Promise.all(['maps64','event64','character64','pchr64'].map(n=>bytes('data/_dat/'+n+'.bnd'))),tables=new NativeSceneTables(data[0],data[1],data[2],data[3]);
const character=tables.character(1),motions=tables.motions(1),parts=[];
for(const item of [{kind:'body',model:character.body,bone:null,bank:motions.body},{kind:'face',...character.face,bank:motions.face},{kind:'hair',...character.hair,bank:motions.hair},...character.accessories.map((a,i)=>({kind:'accessory'+i,...a,bank:motions.accessories[i]}))]){
 if(!item.model)continue;const model=tables.model(item.model),geometry=decodeNativeBnc(await bytes('data/_chr/'+model.file)),bank=item.bank?new NativeMotionBank(await bytes('data/_chr/'+item.bank.file)):null;
 parts.push({...item,modelFile:model.file,modelNodes:geometry.nodeCount,primitives:geometry.primitives.length,bank:item.bank,clipCount:bank?.clipCount,clip1:bank?{durationFrames:nativeMotionDurationFrames(bank,1),keys:bank.getClip(1)?.keys.length??0}:null});
}
const source=await bytes('data/_evt/e00_003_000.ev8'),event=new NativeEventFile(source),tracks=event.animationTracks(),camera=[];
for(const track of event.cameraTracks())for(const row of track){const durationTicks=32*(row.endFrame-row.startFrame);camera.push({kind:row.kind,startFrame:row.startFrame,endFrame:row.endFrame,first:evaluateNativeEventCamera(row,{flags:2,durationTicks,elapsedTicks:32}),last:evaluateNativeEventCamera(row,{flags:2,durationTicks,elapsedTicks:durationTicks})});}
// Exercise the real mixed-track clock. This recorder is NOT a DSOMAP/DSOCHR
// renderer: missing actor/map lifecycle stays listed as unimplemented.
let animationSamples=0,endedRecords=0,scriptCalls=0;const timeline=new NativeEventTimeline(event,{dialogueBusy:()=>false,script:()=>scriptCalls++,animation:()=>animationSamples++,animationEnd:()=>endedRecords++});
timeline.start(32,0);for(let frame=1;frame<20000&&timeline.activeCount;frame++){timeline.control(0);timeline.update(32,frame);}assert.equal(timeline.activeCount,0);assert.equal(endedRecords,tracks.reduce((n,t)=>n+t.length,0));
// Actual Monokuma PSCa: semantic Wait1 -> clip36 -> native terminal flags ->
// opcode75. Explicit audit state is not a recovered game boot or perception.
// Resolve through the EV's actual CHARACTER name, never an assumed table ID.
const enemyCharacter=tracks.flat().filter(r=>r.type==='OBJTYP_DSOCHR').map(r=>{const field=r.data.subarray(2560,2592),end=field.indexOf(0);if(end<0)throw new Error('Unterminated EV actor resource');return tables.characterByName(new TextDecoder('shift_jis',{fatal:true}).decode(field.subarray(0,end)));}).find(c=>tables.model(c.body).file==='en00.bnc');
if(!enemyCharacter)throw new Error('Monokuma actor missing from actual EV');
const enemyMotion=tables.motions(enemyCharacter.id).body;if(!enemyMotion)throw new Error('Actual enemy motion bank missing');const enemyBank=new NativeMotionBank(await bytes('data/_chr/'+enemyMotion.file));
const enemyChannel:NativeMotionChannel={speed:32,flags:0,clip:0,previousClip:-1,remainingTicks:0,durationTicks:0,keyIndex:0,commands:0,frame:0,previousFrame:0,interpolation:0,directoryFlags:0,mergeThreshold:0,mergeLimit:0};
const enemy:NativeAiMotionActor={modelFlags:0,channels:[enemyChannel],linked:[null,null],hasClip:clip=>!!enemyBank.getClip(clip)};
const sequence:NativeAiSequenceState={words:nativeWaitSequence(2),pc:0,lastOpcode:0,delay:0,initialDelay:0,timers:new Float32Array(8),timerIndex:0,variables:new Int16Array(8),propagateMotion:true};
let enemyUpdates=0,completed=false;const requestedClips:number[]=[];
const backend={motion:(request:Parameters<typeof requestNativeAiMotion>[1])=>{assert.ok(requestNativeAiMotion(enemy,request,semantic=>{const clip=nativeEnemyMotionClip(0,semantic);requestedClips.push(clip);return clip;}));},motionFlags:(part:number)=>enemy.channels[part].flags};
for(;enemyUpdates<10000;enemyUpdates++){if(updateNativeAiSequence(sequence,backend,1)){completed=true;break;}advanceNativeMotionChannel(enemyChannel,enemyBank,{integerDelta:32,floatingDelta:32,modelFlags:enemy.modelFlags,bankFlags:0});}
assert.ok(completed);assert.deepEqual(requestedClips,[36]);assert.equal(sequence.lastOpcode,75);
const ui=[];
for(const key of ['window','name','indicator'] as const){const pieces=nativeUiPak(await bytes(NATIVE_DIALOGUE_FILES[key])),movie=new NativeDialogueMovie(pieces[0]),texture=decodeNativeUiTexture(pieces[1]);ui.push({key,frames:movie.frames.length,labels:movie.frames.filter(f=>f.label).map(f=>f.label),declaredTextures:movie.textureSizes,waitQuads:movie.sample('fl_wait'),texture:{width:texture.width,height:texture.height,header:Buffer.from(pieces[1].subarray(0,12)).toString('hex')}});}
const rules=new NativeFontRules(await bytes(NATIVE_DIALOGUE_FILES.fontRules)),fonts=new Map<number,NativeBitmapFont>();
for(const [id,name]of NATIVE_DIALOGUE_FILES.fontNames.entries())fonts.set(id,new NativeBitmapFont(await bytes('data/_font/ha/'+name+'.table'),3072,1536));
const script=decodeLin(await bytes('data/_scr/ha/e41_000_000.lin')),text=script.texts.find((t):t is string=>typeof t==='string'&&/[가-힣]/.test(t));if(!text)throw new Error('Korean source line missing');
const layout=layoutNativeDialogue(text,rules,fonts);
const report={scope:'Native resource decoding, actor attachment/motion resolution and curve/UI sampling. Not full player gameplay, collision, perception, menu execution or native boot validation.',sources,player:{character,parts},enemy:{character:enemyCharacter,bank:enemyMotion.file,auditClass:0,requestedClips,enemyUpdates,completed,lastOpcode:sequence.lastOpcode,terminalFlags:enemyChannel.flags},event:{chunks:event.chunks.map(c=>c.name),tracks:tracks.map(t=>({type:t[0]?.type,records:t.length})),camera,clock:{animationSamples,endedRecords,scriptCalls,limit:'Recording callbacks only; actor/map owner and LIN scene execution are not provided by this verifier.'}},dialogue:{ui,rule50:rules.rule(50),text,glyphCount:layout.glyphs.length,firstGlyph:layout.glyphs[0]}};
await atomicJson(path.resolve('cache/verification/native-systems-local.json'),report);console.log(JSON.stringify({parts:parts.map(p=>({part:p.kind,model:p.modelFile,bone:p.bone,motion:p.bank?.file})),cameraRecords:camera.length,ui:ui.map(p=>({key:p.key,frames:p.frames})),glyphs:layout.glyphs.length},null,2));

