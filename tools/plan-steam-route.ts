import {readFile,writeFile} from 'node:fs/promises';
import {parseArgs} from 'node:util';
import {decodeLin,decodeLinInstructions,linGachaItems,linPointDropItems,type LinFile} from '../src/formats/lin.ts';
import {NativeEventFile,NativeItemTable,NativeSceneTables,type NativeItemRecipe} from '../src/runtime/scene-data.ts';
import {NativeMapTable,nativeEventMapName,nativeMapTextureNames} from '../src/runtime/native-map-table.ts';
import {decodeBnbBackground} from '../src/runtime/bnb-map.ts';
import {NativeCharacterPreloader,NativeCharacterResources} from '../src/runtime/native-character-preload.ts';
import {NATIVE_FORM_CUES,NATIVE_FORM_EFFECT,NATIVE_FORM_MOVIES} from '../src/runtime/native-player-form-change.ts';
import {NATIVE_SCISSOR_CUES,NATIVE_SCISSOR_EFFECT,NATIVE_CHARGED_SCISSOR_EFFECT,NATIVE_SCISSOR_CHARGE_AURAS,NATIVE_SCISSOR_MODELS} from '../src/runtime/native-player-scissors.ts';
import {NATIVE_FINISHER_DOOR_UV,NATIVE_FINISHER_EYE_TEXTURES,NativeFinisherTable} from '../src/runtime/native-finisher-presentation.ts';
import {NATIVE_FINISHER_MODELS,NATIVE_FINISHER_MODEL_TEXTURES,NATIVE_FINISHER_MOTIONS} from '../src/runtime/native-finisher-models.ts';
import {NATIVE_PLAYER_FINISHER_CUES} from '../src/runtime/native-player-finisher.ts';
import {nativeEventMotionSoundCues} from '../src/runtime/native-event-motion-sound.ts';
import {NATIVE_TRANSITION_SOUND,NativeEventSoundTable} from '../src/runtime/native-event-sound.ts';
import {nativeEventEffectNameBytes} from '../src/runtime/native-event-particle.ts';
import {NativeLinFlashTable,NATIVE_KOTODAMA_CUT_IN_FILES,NATIVE_SONG_GAUGE_FILE,NATIVE_RESULT_TALK_FILE,NATIVE_CONTROLLER_CHOICE_CUES,NATIVE_LIN_FINISHER_PAK,NATIVE_PUZZLE_CLEAR_CUE,NATIVE_PUZZLE_CLEAR_FLASH_CUE,nativeControllerChoiceUvFiles,nativeKotodamaCutIn} from '../src/runtime/native-lin-flash.ts';
import {nativeScriptHelpFile} from '../src/runtime/native-help-flash.ts';
import {NATIVE_DIALOGUE_LOG_MOVIES,NATIVE_DIALOGUE_LOG_TABLES} from '../src/runtime/native-dialogue-log.ts';
import {isNativeChapterJudgment,NATIVE_CHAPTER_COMMENTARY,NATIVE_CHAPTER_JUDGMENT_CUES,NATIVE_CHAPTER_RESULT_RESOURCES} from '../src/runtime/native-chapter-judgment.ts';
import {NATIVE_SAVE_BACKGROUNDS,NATIVE_SAVE_SLOT_CUES} from '../src/runtime/native-save-slots.ts';
import {NATIVE_COUNTDOWN_ATLAS,NATIVE_COUNTDOWN_CUES,NATIVE_COUNTDOWN_LAYOUT} from '../src/runtime/native-script-countdown.ts';
import {nativeResultFlashRecipe,nativeResultRoseCutInFile} from '../src/runtime/native-result-flash.ts';
import {nativeLinPicturePaths} from '../src/runtime/native-lin-picture.ts';
import {NATIVE_NOVEL_CHAPTERS,NATIVE_NOVEL_ENTRY_VOICE,NATIVE_NOVEL_SE,NATIVE_NOVEL_UI} from '../src/runtime/native-novel-mode.ts';
import {NATIVE_DEATH_ATTACHMENT,NATIVE_DEATH_CHARACTERS,NATIVE_DEATH_CUES,NATIVE_DEATH_EFFECTS,NATIVE_DEATH_EVENT_PAIRS,NATIVE_DEATH_RUNTIME_VARIANTS,NATIVE_DEATH_VARIANT_13} from '../src/runtime/native-death-cinematic.ts';
import {NATIVE_DEATH_RESCUE_CUES,NATIVE_DEATH_RESCUE_LIN,NATIVE_DEATH_RESCUE_UI} from '../src/runtime/native-death-rescue.ts';
import {NATIVE_LIN_CUTIN_CUES,NATIVE_LIN_CUTIN_PAK,nativeLinCutInTexture} from '../src/runtime/native-lin-cutin.ts';
import {NATIVE_SKILL_REWARD_CUES,NATIVE_SKILL_REWARD_PAK,nativeSkillRewardAssets} from '../src/runtime/native-skill-reward.ts';
import {NATIVE_PASSWORD_CUES,NATIVE_PASSWORD_LAYOUT,nativePasswordTexture} from '../src/runtime/native-password-panel.ts';
import {NATIVE_ARCHIVE_READER_CUES,NATIVE_ARCHIVE_READER_DATA,NATIVE_KILL_LIST_CUES,isNativeImageArchive,nativeArchiveReaderFiles,nativeArchiveNavigationFiles,nativeKillListFiles,readNativeArchiveEntry} from '../src/runtime/native-archive-reader.ts';
import {NativePortraitAnimationTable,nativePortraitPath} from '../src/runtime/native-portrait.ts';
import {NATIVE_SCREEN_SPARKS_ID} from '../src/runtime/native-screen-effects.ts';
import {NATIVE_RAPID_SHOT_CUES,NATIVE_RAPID_SHOT_EFFECTS,NATIVE_SHOCK_SHOT_CUES,NATIVE_SHOCK_SHOT_EFFECTS,NATIVE_SPREAD_SHOT_CUES,NATIVE_SPREAD_SHOT_EFFECTS,NATIVE_DETECT_SHOT_CUES,NATIVE_DETECT_SHOT_EFFECTS,NATIVE_DANCE_SHOT_CUES,NATIVE_DANCE_SHOT_EFFECTS,NATIVE_CONTROL_SHOT_CUES,NATIVE_CONTROL_SHOT_EFFECTS,NATIVE_CONTROL_SHOT_MODEL,NATIVE_STANDARD_OBJECT_HIT_CUE,NATIVE_STANDARD_SHOT_EFFECTS} from '../src/runtime/native-player-shots.ts';
import {NATIVE_PLAYER_HIT_EFFECT,NATIVE_PLAYER_SHOCK_CUES,NATIVE_RECT_CROSSING_CUES,NATIVE_RECT_DOOR_CUES,NATIVE_TRAVERSAL_CUES} from '../src/runtime/native-player-update.ts';
import {NATIVE_CHASER_AIM_CUE,NATIVE_CHASER_CROSSING_CUES,NATIVE_CHASER_DOOR_CUES,NATIVE_CHASER_GAS_EFFECT,NATIVE_CHASER_HIT_CUES} from '../src/runtime/native-player-chasers.ts';
import {NATIVE_DIALOGUE_ADVANCE_CUE,NATIVE_DIALOGUE_AUTO_CUE} from '../src/runtime/dialogue-host.ts';
import {writeNativeChaser} from '../src/runtime/boot-state.ts';
import {nativeClassZeroCue,nativePlacedEnemyCue,nativeRescueKind,nativeShieldEnemy,NATIVE_CLASS_ZERO_SHOCK_EFFECTS,NATIVE_CLASS_ZERO_SHOCK_MODEL,NATIVE_JUMP_ENEMY_TYPE,NATIVE_JUMP_ATTACK_MODEL,NATIVE_JUMP_ATTACK_CUES,NATIVE_JUMP_CHAIN_EFFECT,NATIVE_JUMP_CHAIN_CUE,NATIVE_RAMPAGE_ENEMY_TYPE,NATIVE_GUARD_ATTACK_MODELS,NATIVE_GUARD_ATTACK_CUES,NATIVE_RESCUE_HEALTH_MODEL,NATIVE_RESCUE_HIT_EFFECT,NATIVE_RESCUE_HIT_CUES,NATIVE_SHOCK_CONDUCTION_CUE,NATIVE_SHOCK_FLOOR_EFFECT} from '../src/runtime/native-character-spawn.ts';
import {NATIVE_ENEMY_GRENADE_CUES,NATIVE_ENEMY_GRENADE_EXPLOSION,NATIVE_ENEMY_GRENADE_MODELS,NATIVE_ENEMY_GRENADE_MOTION,NATIVE_GRENADE_DEATH_EFFECTS,NATIVE_BALL_PROJECTILE_MODELS,NATIVE_BALL_PROJECTILE_EFFECTS,NATIVE_BALL_PROJECTILE_CUES,NATIVE_FLYING_PROJECTILE_MODELS,NATIVE_FLYING_PROJECTILE_EFFECTS,NATIVE_FLYING_PROJECTILE_CUES,NATIVE_HAZARD_SPLASH_MODELS,NATIVE_HAZARD_SPLASH_CUE} from '../src/runtime/native-enemy-grenades.ts';
import {NATIVE_BOSS_MISSILE_MODELS,NATIVE_BOSS_MISSILE_BOUNDS,NATIVE_BOSS_MISSILE_EFFECTS,NATIVE_BOSS_MISSILE_CUES,NATIVE_BOSS_MISSILE_DROPS,
 NATIVE_BOSS_MISSILE_LAUNCH_CUE,NATIVE_BOSS_MISSILE_RIGHT_AUX_CUE,
 NATIVE_BOSS_SHELL_MODELS,NATIVE_BOSS_SHELL_EFFECTS,NATIVE_BOSS_SHELL_CUES,NATIVE_BOSS_SHELL_LAUNCH_CUES} from '../src/runtime/native-enemy-grenades.ts';
import {NATIVE_BOSS2_BOOSTER_MODEL,NATIVE_BOSS2_BOOSTER_EFFECT,NATIVE_BOSS2_ARMOUR_IMPACT_EFFECT,NATIVE_BOSS2_ARMOUR_TRANSITION_EFFECT,NATIVE_BOSS2_DEFEAT_EFFECT,NATIVE_BOSS2_DANCE_EFFECT,NATIVE_BOSS2_DANCE_CUE,NATIVE_BOSS2_SCISSOR_EFFECT,NATIVE_BOSS2_BOOSTER_CUES,NATIVE_BOSS2_ACTION_CUES,NATIVE_BOSS2_RESCUE_CUE,NATIVE_BOSS2_RESCUE_EFFECT} from '../src/runtime/native-boss2-combat.ts';
import {NATIVE_BOSS12_TYPE,NATIVE_BOSS12_CHILDREN,NATIVE_BOSS12_MODELS,NATIVE_BOSS12_MOTIONS,NATIVE_BOSS12_EFFECTS,NATIVE_BOSS12_CUES,NATIVE_BOSS12_MISSILE_DROPS} from '../src/runtime/native-boss12-assets.ts';
import {nativeBallEnemy,nativeControlEnemyStyle,nativeFlyingEnemy,nativeGrenadeEnemy,nativeOrdinaryEnemy,nativeScoutEnemy,NATIVE_BALL_CUES,NATIVE_BALL_FALL_MODEL,NATIVE_BALL_FALL_EFFECT,NATIVE_FLYING_CUES,NATIVE_FLYING_APPROACH_MODEL,NATIVE_SCOUT_ALARM_CUE,NATIVE_AUTHORED_WAIT_CUE,NATIVE_RAMPAGE_WAKE_MODEL,NATIVE_RAMPAGE_SWING_MODEL,NATIVE_RAMPAGE_CAPTURE_MODEL,NATIVE_RAMPAGE_CUES,NATIVE_ENEMY_NOTICE_MODEL} from '../src/runtime/native-character-spawn.ts';
import {nativeControlledPortrait} from '../src/runtime/native-ui-boot-tables.ts';
import {NATIVE_PICKUP_FILE_BOX_CUE,nativeEnemyDropGroups,nativeEnemyDropDependencies,nativePickupMarker,nativePickupSkillEffect,nativePickupSupported} from '../src/runtime/native-world-pickups.ts';
import {NATIVE_WCM_CONSOLE_CUE,NATIVE_WCM_MOVIES} from '../src/runtime/native-world-camera.ts';
import {NATIVE_HIDDEN_KID_PAK,NATIVE_HIDDEN_KID_EFFECTS,NATIVE_HIDDEN_KID_CUES,nativeHiddenKidIcon} from '../src/runtime/native-hidden-kids.ts';
import {NativeDialogueMovie,NATIVE_DIALOGUE_FILES,NATIVE_PICKUP_NOTICE_FILES,NativeOneShotGroups,nativeUiAudioCommands,nativeUiPak} from '../src/runtime/dialogue-window.ts';
import {scriptName} from '../src/runtime/script-host.ts';
import {nativeFlashResourcePath,nativeUiResourcePath} from '../src/runtime/native-ui-resource.ts';
import {NATIVE_BALL_RESIDUE_TEXTURE} from '../src/runtime/native-player-aiming.ts';
import {NATIVE_BIG_BANG_CUES,NATIVE_BIG_BANG_EFFECTS,NATIVE_BIG_BANG_MODELS} from '../src/runtime/native-big-bang-combat.ts';
import {NATIVE_BIG_BANG_END_EVENT,NATIVE_BIG_BANG_END_LIN,NATIVE_BIG_BANG_END_BANKS,NATIVE_BIG_BANG_END_EFFECTS,NATIVE_BIG_BANG_END_CUES,NATIVE_BIG_BANG_END_VOICES} from '../src/runtime/native-big-bang-ending.ts';
import {steamMovieSource} from '../src/runtime/native-movie.ts';
import {AcbWaveResolver,resolveNativeBgm,resolveNativeSe,resolveNativeVoice,type NativeSoundCue} from '../src/server/sound-cues.ts';
import {decodeNativeMapMetadata,nativeMapSoundMarkers} from '../src/runtime/native-map-publish.ts';
import {nativeTowerSweepPath} from '../src/runtime/native-tower-challenge.ts';
import {localCpkReader} from './local-cpk-reader.ts';
import {findAssetPath} from '../src/dataset.ts';
import {nativeBreakableImpact,NATIVE_DETECT_OBJECT_MOTION_CUE,NATIVE_DETECT_REVEAL_CUE,NATIVE_FLAGGED_OBJECT_CUE,NATIVE_GACHA_CUES,NATIVE_PRESSURE_GATE_CUES,NATIVE_POWER_SWITCH_MODELS,NATIVE_POWER_SWITCH_EFFECTS,NATIVE_POWER_SWITCH_CUE,NATIVE_ROLLING_OBJECT,NATIVE_SAVE_POINT} from '../src/runtime/native-actor-placement.ts';
import {NATIVE_CONTINUE_FILES} from '../src/runtime/native-continue-menu.ts';
import {NATIVE_KOTODAMA_SHOP_FILES,NATIVE_SCISSOR_SHOP_FILES,NATIVE_SHOP_CUES,NATIVE_SHOP_FILES} from '../src/runtime/native-shop.ts';
import {NATIVE_TENTACLE_FLASH,NATIVE_TENTACLE_SPRITES,nativeTentacleFlashFile,nativeTentacleTextureFile} from '../src/runtime/native-tentacle.ts';
import {NATIVE_TENTACLE_FAILURE_LIN} from '../src/runtime/native-tentacle-result.ts';
import {NATIVE_ACTOR_USE_INDICATOR} from '../src/runtime/actor-use.ts';
import {NATIVE_PROFILE_FILE} from '../src/runtime/native-profile-overlay.ts';
import {isNativeArchivePlacement,NATIVE_ARCHIVE_EFFECT,NativeSkillValues} from '../src/runtime/native-game-state.ts';

type Request={path:string;options:{format:string;[key:string]:unknown};references?:string[]};
const {values,positionals}=parseArgs({allowPositionals:true,options:{
 scope:{type:'string'},base:{type:'string'},out:{type:'string'},audit:{type:'string'},novel:{type:'boolean'}
}});
if(!values.scope||!values.out||(!positionals.length&&!values.novel))throw Error(
 'Usage: node tools/plan-steam-route.ts --scope NAME --out PLAN [--base PLAN] [--audit REPORT] [--novel] [e40_001_000.lin ...]');
const reader=await localCpkReader();
try{
 const requests=new Map<string,Request>(),available=new Set(reader.index.assets.map(a=>a.path));
 const assetPath=(path:string)=>available.has(path)?path:findAssetPath(reader.index,path)?.path;
 const missing=new Set<string>(),observedScripts=new Set<string>(),followedEvents=new Set<number>(),seenMaps=new Set<number>();
 const externalScripts=new Set<string>(),deferred=new Set<string>();
 const sites:Array<{file:string;pc:number;opcode:number;args:number[]}>=[];
 const add=(path:string,options:Request['options'],references:string[]=[])=>{
  const resolve=(name:string)=>{
   const canonical=assetPath(name);
   if(!canonical)missing.add(name);
   return canonical??name;
  };
  path=resolve(path);
  references=references.map(resolve);
  const key=JSON.stringify([path,Object.entries(options).sort(([a],[b])=>a.localeCompare(b))]);
  const merged=[...new Set([...(requests.get(key)?.references??[]),...references])];
  requests.set(key,{path,options,...(merged.length?{references:merged}:{})});
 };
 if(values.base){
  const base=JSON.parse(await readFile(values.base,'utf8')) as {requests:Request[]};
  for(const {path,options,references} of base.requests)add(path,options,references);
 }
 add('data/_flash/loading.pak',{format:'bin'});
 for(const [file,kind] of NATIVE_DIALOGUE_LOG_MOVIES)add(nativeFlashResourcePath(file,kind,3),{format:'bin'});
 for(const path of NATIVE_DIALOGUE_LOG_TABLES)add(path,{format:'bin'});
 add('data/_font/ha/FontKids.table',{format:'bin'});
 add('data/_font/ha/FontKids.btx',{format:'png'});
 for(const file of [NATIVE_CONTINUE_FILES.intro,NATIVE_CONTINUE_FILES.menu])
  add(nativeFlashResourcePath(file,NATIVE_CONTINUE_FILES.kind,3),{format:'bin'});
 add('data/_scr/ha/'+NATIVE_CONTINUE_FILES.script,{format:'lin'});
 add(NATIVE_PICKUP_NOTICE_FILES.strings,{format:'bin'});
 add('data/_dat/skill64.bnd',{format:'bin'});
 const readTable=(name:string)=>{
  const path='data/_dat/'+name+'64.bnd';add(path,{format:'bin'});return reader.bytes(path);
 };
 const [maps,events,characters,models,effects]=await Promise.all(['maps','event','character','pchr','ptcl'].map(readTable));
 const tables=new NativeSceneTables(maps,events,characters,models),mapTable=new NativeMapTable(maps);
 add(NATIVE_DIALOGUE_FILES.names,{format:'bin'});
 const oneShotGroups=new NativeOneShotGroups(await readTable('oneshot'));
 const params=await readTable('params'),flash=new NativeLinFlashTable(params);
 let skillRewardTable:NativeSkillValues|undefined;
 const archiveCatalogs=new Map<string,Uint8Array>();
 const combatParams=new DataView(params.buffer,params.byteOffset,params.byteLength),combatParamBase=Number(combatParams.getBigUint64(24,true));
 let portraitAnimations:NativePortraitAnimationTable|undefined,itemTable:NativeItemTable|undefined;
 const preloadState={settingsByte:3,worldFlags:0,flag:()=>0,work22:()=>0};
 const effectResources=new NativeCharacterResources(models,effects,preloadState,
  path=>reader.bytes(path),async path=>path,async path=>!!assetPath(path),()=>{});
 const sound=await readTable('sound'),sheets=new Map<string,AcbWaveResolver>(),eventSounds=new NativeEventSoundTable(sound);
 const plannedFlashAudio=new Set<string>();
 async function cue(entry:NativeSoundCue,allWaves=false){
  add(entry.acbPath,{format:'bin'});
  let sheet=sheets.get(entry.acbPath);
  if(!sheet){sheet=new AcbWaveResolver(await reader.bytes(entry.acbPath));sheets.set(entry.acbPath,sheet);}
  const waves=allWaves?sheet.candidateWaves(entry.cueId):[sheet.resolve(entry.cueId)];
  for(const wave of waves){
   const path=wave.streaming?entry.awbPath:entry.acbPath;
   add(path,{format:'m4a',waveId:wave.waveId},wave.streaming?[entry.acbPath,'data/_dat/sound64.bnd']:['data/_dat/sound64.bnd']);
  }
 }
 async function flashAudio(path:string){
  if(plannedFlashAudio.has(path))return;
  plannedFlashAudio.add(path);
  try{
   const [source]=nativeUiPak(await reader.bytes(path));
   for(const action of nativeUiAudioCommands(new NativeDialogueMovie(source))){
    if(action.kind==='se')await cue(resolveNativeSe(sound,action.id),true);
    else if(action.kind==='voice')await cue(resolveNativeVoice(sound,action));
   }
  }catch(error){deferred.add(path+' LLFS audio: '+(error instanceof Error?error.message:String(error)));}
 }
 const texture=(name:string)=>add('data/_tex_pc/'+name,{format:'png'});
 function effect(id:number){
  const recipe=effectResources.effectRecipe(id);
  add('data/_ptcl/'+recipe.file,{format:'bin'});
  for(const name of recipe.names)texture(name);
 }
 for(const id of [...NATIVE_STANDARD_SHOT_EFFECTS,...NATIVE_RAPID_SHOT_EFFECTS,...NATIVE_SHOCK_SHOT_EFFECTS,...NATIVE_SPREAD_SHOT_EFFECTS,...NATIVE_DETECT_SHOT_EFFECTS,...NATIVE_DANCE_SHOT_EFFECTS,...NATIVE_CONTROL_SHOT_EFFECTS,...NATIVE_CLASS_ZERO_SHOCK_EFFECTS,NATIVE_SHOCK_FLOOR_EFFECT,NATIVE_PLAYER_HIT_EFFECT])effect(id);
 for(const id of [0,2,4,5,33,34,35,61,62,63,64,65,66,67,68,69,70,71,74,84,85,94,101,NATIVE_STANDARD_OBJECT_HIT_CUE,...NATIVE_RAPID_SHOT_CUES,...NATIVE_SHOCK_SHOT_CUES,...NATIVE_SPREAD_SHOT_CUES,...NATIVE_DETECT_SHOT_CUES,...NATIVE_DANCE_SHOT_CUES,...NATIVE_CONTROL_SHOT_CUES,NATIVE_SHOCK_CONDUCTION_CUE,...NATIVE_PLAYER_SHOCK_CUES,785,786,790,800,809,1117,1118,1125,1126,...[50003,50017,50018,50019,50022,50025,50027,50028,50029,50030].map(n=>nativeClassZeroCue(combatParams,combatParamBase,n))]){
  if(id<0)continue;
  try{await cue(resolveNativeSe(sound,id),true);}
  catch(error){deferred.add('Gameplay shot cue '+id+': '+(error instanceof Error?error.message:String(error)));}
 }
 await cue(resolveNativeBgm(sound,63));
 await cue(resolveNativeSe(sound,NATIVE_TRANSITION_SOUND),true);
 const characterFile=(file:string)=>add('data/_chr/'+file,{format:'bin'});
 const motionFiles=(motion:ReturnType<NativeSceneTables['motionSet']>)=>{
  for(const bank of [motion.body,motion.face,motion.hair,...motion.accessories])if(bank)characterFile(bank.file);
 };
 function model(id:number){
  if(id<=0)return;
  const entry=tables.model(id);
  characterFile(entry.file);
  const recipe=effectResources.modelRecipe(id);
  const localized=new DataView(recipe.buffer,recipe.byteOffset,recipe.byteLength).getUint32(128,true)&0x40000;
  for(const name of entry.textures.filter(Boolean)){
   const variant=name.replace(/\.btx$/i,'_ha.btx');
   texture(localized&&assetPath('data/_tex_pc/'+variant)?variant:name);
  }
 }
 model(NATIVE_CLASS_ZERO_SHOCK_MODEL);
 model(NATIVE_CONTROL_SHOT_MODEL);
 const plannedMotions=new Set<number>();
 const typedResources=new NativeCharacterPreloader(characters,{
  motions:plannedMotions,
  model:async id=>{model(id);},
  motion:async id=>{
   const entry=tables.motion(id);
   if(entry){characterFile(entry.file);plannedMotions.add(id);}
  },
  effect:async id=>{effect(id);},
 },preloadState);
 for(const file of NATIVE_FORM_MOVIES){
  const path=nativeFlashResourcePath(file,27,3);
  add(path,{format:'bin'});await flashAudio(path);
 }
 for(const id of NATIVE_FORM_CUES)await cue(resolveNativeSe(sound,id),true);
 for(const id of [859,860])await cue(resolveNativeSe(sound,id),true);
 await cue(resolveNativeBgm(sound,9));
 effect(NATIVE_FORM_EFFECT);
 for(const id of NATIVE_SCISSOR_MODELS)model(id);
 for(const id of NATIVE_SCISSOR_CUES)await cue(resolveNativeSe(sound,id),true);
 effect(NATIVE_SCISSOR_EFFECT);
 effect(NATIVE_CHARGED_SCISSOR_EFFECT);
 for(const id of NATIVE_SCISSOR_CHARGE_AURAS)effect(id);
 const finisher=new NativeFinisherTable(await readTable('chokkin'));
 for(const id of NATIVE_FINISHER_MODELS)model(id);
 for(const file of NATIVE_FINISHER_MODEL_TEXTURES)texture(file);
 for(const id of NATIVE_FINISHER_MOTIONS)await typedResources.prepareDependency(id,4);
 for(const file of NATIVE_FINISHER_EYE_TEXTURES)add(nativeUiResourcePath(file,22,3),{format:'bin'});
 add(nativeUiResourcePath(NATIVE_FINISHER_DOOR_UV,18,3),{format:'bin'});
 const finisherCues=new Set<number>(NATIVE_PLAYER_FINISHER_CUES);
 for(let i=0;i<6;i++){
  const style=finisher.style(i);
  for(const {file} of style.backgrounds)add(nativeUiResourcePath(file,22,3),{format:'bin'});
  for(const {file} of style.movies){
   const common=nativeFlashResourcePath(file,27,3);
   const path=assetPath(common)?common:nativeFlashResourcePath(file,28,3);
   add(path,{format:'bin'});await flashAudio(path);
  }
  for(const id of style.cues.flat(2))finisherCues.add(id);
  if(style.effect)effect(style.effect);
 }
 for(const id of finisherCues)await cue(resolveNativeSe(sound,id),true);
 for(const id of [1,4,5])await typedResources.prepare(id);
 for(const bank of [5,7,8])await typedResources.prepareMotionSet(bank);
 for(const id of NATIVE_DEATH_CHARACTERS)await typedResources.prepare(id);
 await typedResources.prepare(NATIVE_DEATH_VARIANT_13.character);
 for(const [id] of NATIVE_DEATH_VARIANT_13.attachments)model(id);
 for(const variant of NATIVE_DEATH_RUNTIME_VARIANTS)
  for(const id of NATIVE_DEATH_EVENT_PAIRS[variant])add('data/_evt/'+tables.event(id).file,{format:'ev8'});
 model(NATIVE_DEATH_ATTACHMENT);
 for(const id of Object.values(NATIVE_DEATH_EFFECTS))effect(id);
 for(const id of NATIVE_DEATH_CUES)await cue(resolveNativeSe(sound,id),true);
 for(const id of NATIVE_DEATH_RESCUE_CUES)await cue(resolveNativeSe(sound,id),true);
 for(const file of NATIVE_DEATH_RESCUE_UI.flat())add(nativeUiResourcePath(file,22,3),{format:'bin'});
 add('data/_dat/strings64.bnd',{format:'bin'});
 add(nativeFlashResourcePath('sys_pl.pak',28,3),{format:'bin'});
 async function map(id:number){
  if(seenMaps.has(id))return;
  seenMaps.add(id);
  const record=mapTable.record(id);
  if(!record.geometry)throw Error('Missing route map geometry '+id);
  const sweep=nativeTowerSweepPath(id);
  if(sweep)add(sweep,{format:'bin'});
  const path='data/_map/'+record.geometry;
  add(path,{format:'bin'});
  const source=await reader.bytes(path);
  for(const slot of nativeMapTextureNames(source))texture(slot.file);
  for(const {kind} of nativeMapSoundMarkers(decodeNativeMapMetadata(source))){
   const id=eventSounds.mapCue(kind);
   if(id!==null)await cue(resolveNativeSe(sound,id),true);
  }
  if(record.overlay){
   const backgroundPath='data/_bg/'+record.overlay;
   add(backgroundPath,{format:'bin'});
   for(const name of decodeBnbBackground(await reader.bytes(backgroundPath)).textures)
    if(name)texture(name);
  }
 }
 const scriptQueue=[...positionals,NATIVE_DEATH_RESCUE_LIN];
 const characterRows=new DataView(characters.buffer,characters.byteOffset,characters.byteLength);
 const characterRowsStart=Number(characterRows.getBigUint64(24,true));
 const plannedPickups=new Set<number>();
 async function planSkillReward(id:number){
  skillRewardTable??=new NativeSkillValues(await readTable('skill'));
  const {book,name}=nativeSkillRewardAssets(skillRewardTable,id,3);
  add(nativeFlashResourcePath(NATIVE_SKILL_REWARD_PAK,28,3),{format:'bin'},[book,name]);
  add(book,{format:'png'});add(name,{format:'png'});
  for(const id of NATIVE_SKILL_REWARD_CUES)await cue(resolveNativeSe(sound,id),true);
 }
 async function planPickup(item:NativeItemRecipe){
  if(item.modelId<=0||plannedPickups.has(item.id))return;
  plannedPickups.add(item.id);
  model(item.modelId);
  const marker=nativePickupMarker(item);
  if(marker){model(marker[0]);effect(marker[1]);}
  if(item.kind===1)effect(60);
  if(item.kind===1||item.kind===2||item.kind>=16&&item.kind<=18)add('data/_dat/skill64.bnd',{format:'bin'});
  if(item.kind===19){
   add('data/_dat/skill64.bnd',{format:'bin'});
   const skillEffect=nativePickupSkillEffect(item);
   if(skillEffect!==null)effect(skillEffect);
   for(const id of new Set(item.amounts))await planSkillReward(id);
  }
  if(nativePickupSupported(item.kind)){
   const {strings,layout,texture}=NATIVE_PICKUP_NOTICE_FILES;
   add(strings,{format:'bin'});add(layout,{format:'bin'});add(texture,{format:'png'});
  }
  const cues=item.kind===1?[20,807]:item.kind===2?[24]:item.kind>=16&&item.kind<=18?[21]:item.kind>=12&&item.kind<=14?[19,894]:item.kind>=3&&item.kind<=10?[19]:item.kind===11?[894]:item.kind===15?[NATIVE_PICKUP_FILE_BOX_CUE]:[];
  for(const id of cues)try{await cue(resolveNativeSe(sound,id),true);}
  catch(error){deferred.add('Pickup sound '+id+': '+(error instanceof Error?error.message:String(error)));}
 }
 let grenadeAssetsPlanned=false,rescueAssetsPlanned=false,jumpAssetsPlanned=false,shieldAssetsPlanned=false,scoutAssetsPlanned=false,authoredWaitPlanned=false,rampageAssetsPlanned=false,hazardAssetsPlanned=false;
 async function planSaveSlots(){
  for(const path of NATIVE_SAVE_BACKGROUNDS)add(path,{format:'png'});
  add('data/_dat/strings64.bnd',{format:'bin'});
  for(const id of NATIVE_SAVE_SLOT_CUES)await cue(resolveNativeSe(sound,id),true);
 }
 async function event(id:number){
  if(followedEvents.has(id))return;
  followedEvents.add(id);
  const record=tables.event(id),path='data/_evt/'+record.file;
  add(path,{format:'ev8'});
  const ev=new NativeEventFile(await reader.bytes(path));
  for(const row of ev.mscriptTracks().flat())scriptQueue.push(scriptName(row.script));
  for(const placement of ev.placements()){
   if(placement.type==='tbx'?!placement.data[2592]:!placement.name)continue;
   if(placement.type==='object'){
    const recipe=tables.objectModel(placement);
    if(!recipe)continue;
    const modelId=recipe.id;
    model(modelId);
    if(modelId===NATIVE_ROLLING_OBJECT.model){
     model(NATIVE_ROLLING_OBJECT.stoppedModel);effect(NATIVE_ROLLING_OBJECT.effect);
     for(const id of NATIVE_ROLLING_OBJECT.cues)await cue(resolveNativeSe(sound,id),true);
    }
    if(modelId===NATIVE_SAVE_POINT.model){
     model(NATIVE_SAVE_POINT.marker);effect(NATIVE_SAVE_POINT.effect);
     await cue(resolveNativeSe(sound,NATIVE_SAVE_POINT.cue),true);
     await planSaveSlots();
    }
    const row=effectResources.modelRecipe(modelId),flags=new DataView(row.buffer,row.byteOffset,row.byteLength).getUint32(132,true);
    if(flags&0x100)await cue(resolveNativeSe(sound,NATIVE_DETECT_OBJECT_MOTION_CUE),true);
    const impact=nativeBreakableImpact(modelId);
    if(impact){
     if(impact.effect!==null)effect(impact.effect);
     try{await cue(resolveNativeSe(sound,impact.cue),true);}
     catch(error){deferred.add(path+' breakable sound '+impact.cue+': '+(error instanceof Error?error.message:String(error)));}
    }
    const motion=tables.objectMotion(placement);
    if(motion)characterFile(motion.file);
   }else if(placement.type==='particle'){
    const id=effectResources.effectId(nativeEventEffectNameBytes(placement.data));
    if(id!==null)effect(id);
   }else if(placement.type==='tbx'){
    itemTable??=new NativeItemTable(await readTable('item'));
    const item=itemTable.forPlacement(placement);
    if(item)await planPickup(item);
   }else if(placement.type==='wcm'){
    const id=tables.modelIdFromEventRecord(placement.data);
    if(id)model(id);
    if(id===391)model(419);
    model(259);
    for(const [file,kind] of NATIVE_WCM_MOVIES)add(nativeFlashResourcePath(file,kind,3),{format:'bin'});
    try{for(const id of [2,4,NATIVE_WCM_CONSOLE_CUE])await cue(resolveNativeSe(sound,id),true);}
    catch(error){deferred.add('WCM activation sound: '+(error instanceof Error?error.message:String(error)));}
   }else{
    const character=tables.characterByName(placement.name);
    for(const id of [character.body,character.face.model,character.hair.model,...character.accessories.map(x=>x.model)])model(id);
    motionFiles(tables.motions(character.id));
    if(placement.type==='character'&&character.body===118){
     for(const id of NATIVE_BIG_BANG_MODELS)model(id);
     for(const id of NATIVE_BIG_BANG_EFFECTS)effect(id);
     for(const id of NATIVE_BIG_BANG_CUES)await cue(resolveNativeSe(sound,id),true);
     for(const [id,bank] of NATIVE_BIG_BANG_END_BANKS){
      const staged=tables.character(id);
      for(const modelId of [staged.body,staged.face.model,staged.hair.model,...staged.accessories.map(x=>x.model)])model(modelId);
      motionFiles(tables.motionSet(bank));
     }
     model(NATIVE_DEATH_ATTACHMENT);
     for(const id of NATIVE_BIG_BANG_END_EFFECTS)effect(id);
     for(const id of NATIVE_BIG_BANG_END_CUES)await cue(resolveNativeSe(sound,id),true);
     for(const voice of NATIVE_BIG_BANG_END_VOICES)await cue(resolveNativeVoice(sound,voice));
     for(const file of NATIVE_DEATH_RESCUE_UI.flat())add(nativeUiResourcePath(file,22,3),{format:'bin'});
     scriptQueue.push(scriptName(NATIVE_BIG_BANG_END_LIN));
     await event(NATIVE_BIG_BANG_END_EVENT);
    }
    if(placement.type==='character'&&character.body===81){
     for(const id of [NATIVE_BOSS2_BOOSTER_MODEL,...NATIVE_BOSS_MISSILE_MODELS,...NATIVE_BOSS_SHELL_MODELS])model(id);
     for(const id of new Set([NATIVE_BOSS2_BOOSTER_EFFECT,NATIVE_BOSS2_ARMOUR_IMPACT_EFFECT,NATIVE_BOSS2_ARMOUR_TRANSITION_EFFECT,NATIVE_BOSS2_DEFEAT_EFFECT,
      NATIVE_BOSS2_DANCE_EFFECT,NATIVE_BOSS2_SCISSOR_EFFECT,NATIVE_BOSS2_RESCUE_EFFECT,...NATIVE_BOSS_MISSILE_EFFECTS,...NATIVE_BOSS_SHELL_EFFECTS]))effect(id);
     characterFile(tables.motion(NATIVE_BOSS_MISSILE_BOUNDS)!.file);
     for(const id of [NATIVE_BOSS_MISSILE_LAUNCH_CUE,NATIVE_BOSS_MISSILE_RIGHT_AUX_CUE,...NATIVE_BOSS_MISSILE_CUES,
      ...NATIVE_BOSS_SHELL_LAUNCH_CUES,...NATIVE_BOSS_SHELL_CUES,...NATIVE_BOSS2_BOOSTER_CUES,...NATIVE_BOSS2_ACTION_CUES,NATIVE_BOSS2_RESCUE_CUE])await cue(resolveNativeSe(sound,id),true);
     const dance=nativePlacedEnemyCue(combatParams,combatParamBase,NATIVE_BOSS2_DANCE_CUE,9);
     if(dance>=0)await cue(resolveNativeSe(sound,dance),true);
     itemTable??=new NativeItemTable(await readTable('item'));
     for(const id of NATIVE_BOSS_MISSILE_DROPS)if(id)await planPickup(itemTable.recipe(id));
     const groups=nativeEnemyDropGroups(placement.data,9);
     if(groups)for(const item of nativeEnemyDropDependencies(itemTable,groups))await planPickup(item);
    }
    const enemyType=characterRows.getInt16(characterRowsStart+72*character.id+2,true);
    if(placement.type==='character'&&enemyType===NATIVE_BOSS12_TYPE){
     for(const id of NATIVE_BOSS12_MODELS)model(id);
     for(const id of NATIVE_BOSS12_MOTIONS)characterFile(tables.motion(id)!.file);
     for(const id of NATIVE_BOSS12_CHILDREN){
      const child=tables.character(id);
      for(const part of [child.body,child.face.model,child.hair.model,...child.accessories.map(x=>x.model)])model(part);
      motionFiles(tables.motions(id));
     }
     for(const id of NATIVE_BOSS12_EFFECTS)effect(id);
     for(const id of NATIVE_BOSS12_CUES)await cue(resolveNativeSe(sound,id),true);
     itemTable??=new NativeItemTable(await readTable('item'));
     for(const id of NATIVE_BOSS12_MISSILE_DROPS)if(id)await planPickup(itemTable.recipe(id));
     const groups=nativeEnemyDropGroups(placement.data,12);
     if(groups)for(const item of nativeEnemyDropDependencies(itemTable,groups))await planPickup(item);
    }
    const shield=nativeShieldEnemy(enemyType),scout=nativeScoutEnemy(enemyType),ordinary=nativeOrdinaryEnemy(enemyType),grenade=nativeGrenadeEnemy(enemyType),ball=nativeBallEnemy(enemyType),flying=nativeFlyingEnemy(enemyType);
    if(placement.type==='character'&&!hazardAssetsPlanned&&
      (ordinary||scout||grenade||shield||ball||flying||enemyType===NATIVE_JUMP_ENEMY_TYPE||enemyType===NATIVE_RAMPAGE_ENEMY_TYPE||nativeRescueKind(enemyType)!==null)){
     hazardAssetsPlanned=true;
     for(const id of NATIVE_HAZARD_SPLASH_MODELS)model(id);
     await cue(resolveNativeSe(sound,NATIVE_HAZARD_SPLASH_CUE),true);
    }
    const controlStyle=nativeControlEnemyStyle(enemyType);
    if(placement.type==='character'&&controlStyle>=0){
     add(nativeUiResourcePath(nativeControlledPortrait(controlStyle),23,3),{format:'bin'});
     if(ordinary||scout)for(const id of NATIVE_GUARD_ATTACK_MODELS)model(id);
    }
    if(placement.type==='character'&&!authoredWaitPlanned){
     const row=new DataView(placement.data.buffer,placement.data.byteOffset,placement.data.byteLength);
     for(let i=0;i<64;i++)if(row.getInt16(2602+8*i,true)===10){
      authoredWaitPlanned=true;
      try{await cue(resolveNativeSe(sound,NATIVE_AUTHORED_WAIT_CUE),true);}
      catch(error){deferred.add('Authored enemy cue '+NATIVE_AUTHORED_WAIT_CUE+': '+(error instanceof Error?error.message:String(error)));}
      break;
     }
    }
    if(placement.type==='character'&&scout&&!scoutAssetsPlanned){
     scoutAssetsPlanned=true;
     const cues=[NATIVE_SCOUT_ALARM_CUE,...[50002,50003,50004,50017,50018,50019,50022,50024,50025,50027,50028,50029,50030].map(id=>nativePlacedEnemyCue(combatParams,combatParamBase,id,1))];
     for(const id of cues){
      try{if(id>=0)await cue(resolveNativeSe(sound,id),true);}
      catch(error){deferred.add('Scout enemy cue '+id+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&nativeRescueKind(enemyType)!==null&&!rescueAssetsPlanned){
     rescueAssetsPlanned=true;
     model(NATIVE_RESCUE_HEALTH_MODEL);
     effect(NATIVE_RESCUE_HIT_EFFECT);
     for(const id of NATIVE_RESCUE_HIT_CUES){
      try{await cue(resolveNativeSe(sound,id),true);}
      catch(error){deferred.add('Rescue cue '+id+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&grenade&&!grenadeAssetsPlanned){
     grenadeAssetsPlanned=true;
     for(const id of NATIVE_ENEMY_GRENADE_MODELS)model(id);
     characterFile(tables.motion(NATIVE_ENEMY_GRENADE_MOTION)!.file);
     effect(NATIVE_ENEMY_GRENADE_EXPLOSION);
     for(const id of NATIVE_GRENADE_DEATH_EFFECTS)effect(id);
     const cues=[162,...NATIVE_ENEMY_GRENADE_CUES,...[50002,50003,50004,50017,50018,50019,50024,50025,50027,50028,50029,50030].map(id=>nativePlacedEnemyCue(combatParams,combatParamBase,id,2))];
     for(const cueId of cues){
      try{if(cueId>=0)await cue(resolveNativeSe(sound,cueId),true);}
      catch(error){deferred.add('Grenade enemy cue '+cueId+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&enemyType===NATIVE_RAMPAGE_ENEMY_TYPE&&!rampageAssetsPlanned){
     rampageAssetsPlanned=true;
     effect(NATIVE_JUMP_CHAIN_EFFECT);
     model(NATIVE_RAMPAGE_WAKE_MODEL);
     model(NATIVE_RAMPAGE_SWING_MODEL);
     model(NATIVE_RAMPAGE_CAPTURE_MODEL);
     model(NATIVE_ENEMY_NOTICE_MODEL);
     for(const id of NATIVE_RAMPAGE_CUES){
      const cueId=nativePlacedEnemyCue(combatParams,combatParamBase,id,6);
      try{if(cueId>=0)await cue(resolveNativeSe(sound,cueId),true);}
      catch(error){deferred.add('Class6 enemy cue '+cueId+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&enemyType===NATIVE_JUMP_ENEMY_TYPE&&!jumpAssetsPlanned){
     jumpAssetsPlanned=true;
     model(NATIVE_JUMP_ATTACK_MODEL);
     effect(NATIVE_JUMP_CHAIN_EFFECT);
     for(const id of [...NATIVE_JUMP_ATTACK_CUES,NATIVE_JUMP_CHAIN_CUE,50029,50030]){
      const cueId=nativePlacedEnemyCue(combatParams,combatParamBase,id,3);
      try{if(cueId>=0)await cue(resolveNativeSe(sound,cueId),true);}
      catch(error){deferred.add('Jump enemy cue '+cueId+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&shield&&!shieldAssetsPlanned){
     shieldAssetsPlanned=true;
     for(const id of NATIVE_GUARD_ATTACK_MODELS)model(id);
     for(const id of [...NATIVE_GUARD_ATTACK_CUES,50029,50030]){
      const cueId=nativePlacedEnemyCue(combatParams,combatParamBase,id,4);
      try{if(cueId>=0)await cue(resolveNativeSe(sound,cueId),true);}
      catch(error){deferred.add('Shield enemy cue '+cueId+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&flying){
     effect(NATIVE_ENEMY_GRENADE_EXPLOSION);
     model(NATIVE_FLYING_APPROACH_MODEL);
     for(const id of NATIVE_FLYING_PROJECTILE_MODELS)model(id);
     for(const id of NATIVE_FLYING_PROJECTILE_EFFECTS)effect(id);
     for(const id of [...NATIVE_FLYING_CUES,...NATIVE_FLYING_PROJECTILE_CUES]){
      const cueId=nativePlacedEnemyCue(combatParams,combatParamBase,id,7);
      try{if(cueId>=0)await cue(resolveNativeSe(sound,cueId),true);}
      catch(error){deferred.add('Flying enemy cue '+cueId+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&ball){
     add(nativeUiResourcePath(NATIVE_BALL_RESIDUE_TEXTURE,22,3),{format:'bin'});
     model(NATIVE_BALL_FALL_MODEL);effect(NATIVE_BALL_FALL_EFFECT);
     for(const id of NATIVE_BALL_PROJECTILE_MODELS)model(id);
     for(const id of NATIVE_BALL_PROJECTILE_EFFECTS)effect(id);
     for(const id of [...NATIVE_BALL_CUES,...NATIVE_BALL_PROJECTILE_CUES]){
      const cueId=nativePlacedEnemyCue(combatParams,combatParamBase,id,5);
      try{if(cueId>=0)await cue(resolveNativeSe(sound,cueId),true);}
      catch(error){deferred.add('Ball enemy cue '+cueId+': '+(error instanceof Error?error.message:String(error)));}
     }
    }
    if(placement.type==='character'&&(ordinary||scout||grenade||ball||flying||enemyType===NATIVE_JUMP_ENEMY_TYPE||shield||enemyType===NATIVE_RAMPAGE_ENEMY_TYPE)){
     add('data/_dat/skill64.bnd',{format:'bin'});
     const groups=nativeEnemyDropGroups(placement.data,enemyType===NATIVE_RAMPAGE_ENEMY_TYPE?6:flying?7:ball?5:shield?4:scout?1:ordinary?0:grenade?2:3);
     if(groups){
      itemTable??=new NativeItemTable(await readTable('item'));
      for(const item of nativeEnemyDropDependencies(itemTable,groups))await planPickup(item);
     }
    }
   }
  }
  const motionSounds=new Set<number>();
  for(const track of ev.animationTracks()){
   const first=track[0];
   if(first?.type==='OBJTYP_EVTMDL')model(tables.modelIdFromEventRecord(first.data));
   else if(first?.type==='OBJTYP_DSOMAP'){
    const id=mapTable.eventMapId(nativeEventMapName(first.data));
    if(id!==null)await map(id);
   }
   else if(first?.type==='OBJTYP_DSOCHR'){
    const id=tables.eventCharacterId(first.data);
    if(id>0){
     const character=tables.character(id);
     for(const id of [character.body,character.face.model,character.hair.model,...character.accessories.map(a=>a.model)])model(id);
     motionFiles(tables.motions(character.id));
     if(track.some(({data})=>!(data[2645]&16))){
      for(const id of [character.body,character.accessories[0].model])if(id>0)
       for(const cueId of nativeEventMotionSoundCues(id))motionSounds.add(cueId);
     }
    }
    for(const bank of tables.eventCharacterMotionSets(track.map(({data})=>data)))motionFiles(tables.motionSet(bank));
   }
   else if(first?.type==='OBJTYP_EVTPTC')for(const record of track){
    const id=effectResources.effectId(nativeEventEffectNameBytes(record.data));
    if(id!==null)effect(id);
   }
   else if(first?.type==='OBJTYP_EVTSE')for(const record of track){
    const id=eventSounds.id(record.data);
    if(id===null||record.data[2734]>=3)continue;
    try{await cue(resolveNativeSe(sound,id),true);}
    catch(error){deferred.add(path+' EVTSE '+id+': '+(error instanceof Error?error.message:String(error)));}
   }
   else deferred.add('EV timeline/runtime-derived assets');
  }
  for(const id of motionSounds){
   try{await cue(resolveNativeSe(sound,id),true);}
   catch(error){deferred.add(path+' DSOCHR marker '+id+': '+(error instanceof Error?error.message:String(error)));}
  }
 }
 const word=(p:Uint8Array,i=0)=>p[i]*256+p[i+1];
 const linUiAtlases=new Set<string>();
 const addLinUiAtlas=(path:string)=>{linUiAtlases.add(path);add(path,{format:'png'});};
 const bundledScripts=new Map<string,LinFile>();
 if(values.novel){
  for(const [file,kind] of NATIVE_NOVEL_UI){
   const path=nativeFlashResourcePath(file,kind,3);add(path,{format:'bin'});await flashAudio(path);
  }
  for(const path of NATIVE_NOVEL_CHAPTERS){
   add(path,{format:'bin'});
   nativeUiPak(await reader.bytes(path)).forEach((member,index)=>{
    const name=path+'#'+(index+1);bundledScripts.set(name,decodeLin(member));scriptQueue.push(name);
   });
  }
  for(const id of Object.values(NATIVE_NOVEL_SE))await cue(resolveNativeSe(sound,id),true);
  await cue(resolveNativeBgm(sound,0));await cue(resolveNativeVoice(sound,NATIVE_NOVEL_ENTRY_VOICE));
  add(NATIVE_DIALOGUE_FILES.fontRules,{format:'bin'});
  for(const font of NATIVE_DIALOGUE_FILES.fontNames){
   add('data/_font/ha/'+font+'.table',{format:'bin'});add('data/_font/ha/'+font+'.btx',{format:'png'});
  }
 }
 let usesSepia=false,usesDialogueIndicator=false;
 for(const name of scriptQueue){
  const bundled=bundledScripts.get(name);
  if(!bundled&&!/^e\d{2}_\d{3}_\d{3}\.lin$/.test(name))throw Error('Invalid Steam LIN filename '+name);
  if(observedScripts.has(name))continue;
  if(observedScripts.size>=128)throw Error('Steam route script limit exceeded');
  observedScripts.add(name);externalScripts.delete(name);
  const path='data/_scr/ha/'+name;
  if(!bundled)add(path,{format:'lin'});
  const file=bundled??decodeLin(await reader.bytes(path));
  for(const command of decodeLinInstructions(file)){
   const {opcode,offset,operands:p}=command;
   if(opcode===0x700c)usesDialogueIndicator=true;
   if(opcode===0x7019&&p[0]===2)add(nativeFlashResourcePath(NATIVE_RESULT_TALK_FILE,27,3),{format:'bin'});
   if([0x7005,0x7009,0x700e,0x7010,0x701d,0x701e,0x7021,0x7022,0x7026,0x7027,0x7028,0x702b,0x7030,0x703d,0x703f,0x7041,0x704a].includes(opcode)||opcode===0x701a&&p[0]===22)
    sites.push({file:name,pc:offset,opcode,args:[...p]});
   if(opcode===0x703f)await typedResources.prepareDependency(word(p),word(p,2));
   if(opcode===0x7017&&word(p)===500&&p[2]===1){
    await typedResources.prepare(4);
    await typedResources.prepare(1);
    model(250);
    motionFiles(tables.motionSet(55));
    for(const id of [75,76,77,78,79,80])await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x7021)await map(word(p));
   if(opcode===0x700b)itemTable??=new NativeItemTable(await readTable('item'));
   if(opcode===0x7043){
    add('data/_dat/skill64.bnd',{format:'bin'});
    if(p[2])await planSkillReward(word(p));
   }
   if([0x7022,0x7028,0x702d,0x702e,0x703e,0x7041,0x7045,0x704d].includes(opcode)||isNativeArchivePlacement(opcode))await event(word(p));
   if(opcode===0x702d||opcode===0x703e)model(NATIVE_ACTOR_USE_INDICATOR);
   if(opcode===0x704d){
    await cue(resolveNativeSe(sound,NATIVE_PUZZLE_CLEAR_CUE),true);
    if(p[4]===1){
     const file=flash.file(1000),localized=nativeFlashResourcePath(file,28,3);
     const path=available.has(localized)?localized:nativeFlashResourcePath(file,27,3);
     add(path,{format:'bin'});await flashAudio(path);
     await cue(resolveNativeSe(sound,NATIVE_PUZZLE_CLEAR_FLASH_CUE),true);
    }
   }
   if(opcode===0x702e){
    for(const id of NATIVE_POWER_SWITCH_MODELS)model(id);
    for(const id of NATIVE_POWER_SWITCH_EFFECTS)effect(id);
    await cue(resolveNativeSe(sound,NATIVE_POWER_SWITCH_CUE),true);
   }
   if(opcode===0x7045||isNativeArchivePlacement(opcode))effect(NATIVE_ARCHIVE_EFFECT);
   if(opcode===0x7030&&word(p)===0x26&&word(p,2)===2){
    for(const path of nativeKillListFiles(3))add(path,{format:'bin'});
    add(NATIVE_DIALOGUE_FILES.fontRules,{format:'bin'});
    for(const format of ['table','btx'] as const)add('data/_font/ha/FontNormal.'+format,{format:format==='btx'?'png':'bin'});
    for(const id of NATIVE_KILL_LIST_CUES)await cue(resolveNativeSe(sound,id),true);
   }
   if(isNativeArchivePlacement(opcode)){
    const files=nativeArchiveReaderFiles(opcode,3),movie=nativeFlashResourcePath(files.movie,27,3);
    for(const path of [files.catalog,files.background])add(path,{format:'bin'});
    if(isNativeImageArchive(opcode)){
     const navigation=Object.values(nativeArchiveNavigationFiles(3));
     for(const path of navigation)add(path,{format:'bin'});
     add(movie,{format:'bin'},[files.catalog,...navigation]);
    }else{
     const catalog=archiveCatalogs.get(files.catalog)??await reader.bytes(files.catalog);
     archiveCatalogs.set(files.catalog,catalog);
     const entry=readNativeArchiveEntry(catalog,opcode,word(p,4),3);
     for(const path of NATIVE_ARCHIVE_READER_DATA)add(path,{format:'bin'});
     add(NATIVE_DIALOGUE_FILES.fontRules,{format:'bin'});
     for(const font of NATIVE_DIALOGUE_FILES.fontNames.slice(0,2)){
      add('data/_font/ha/'+font+'.table',{format:'bin'});
      add('data/_font/ha/'+font+'.btx',{format:'png'});
     }
     add(movie,{format:'bin'},[entry.image]);
     add(entry.image,{format:'png'});
    }
    for(const id of NATIVE_ARCHIVE_READER_CUES)await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x703d||opcode===0x704a){
    await event(word(p));
    const id=opcode===0x703d?NATIVE_DETECT_REVEAL_CUE:NATIVE_FLAGGED_OBJECT_CUE;
    try{await cue(resolveNativeSe(sound,id),true);}
    catch(error){deferred.add(path+' object sound '+id+': '+(error instanceof Error?error.message:String(error)));}
   }
   if(opcode===0x702b){await event(word(p));model(259);}
   if(opcode===0x702c)await event(word(p));
   const controllerChoice=opcode===0x7030&&word(p)===0x3c;
   if(opcode===0x7006&&p[3]<=100||controllerChoice){
    const id=controllerChoice?1028+word(p,2):word(p,1);
    const kotodama=nativeKotodamaCutIn(id);
    const specialized=nativeResultRoseCutInFile(id)??nativeScriptHelpFile(id);
    const controller=id>=1029&&id<=1032;
    if(id<133||id===1000||id===1001||id===1018||id===1019||kotodama||specialized||controller){
     const tables=controller?nativeControllerChoiceUvFiles(id):kotodama?NATIVE_KOTODAMA_CUT_IN_FILES:[];
     const uv=tables.map(file=>nativeUiResourcePath(file,18,3));
     const files=id===1041?[flash.file(id),flash.file(id,2)]:[flash.file(id)];
     for(const file of files){
      const localized=nativeFlashResourcePath(file,28,3);
      const path=available.has(localized)?localized:nativeFlashResourcePath(file,27,3);
      add(path,{format:'bin'},uv);
      if(specialized||controller)await flashAudio(path);
     }
     for(const path of uv)add(path,{format:'bin'});
     const cues=controllerChoice?NATIVE_CONTROLLER_CHOICE_CUES:kotodama?[72,1026]:id===1001?[1026,1032]:id===1000?[1026]:[];
     for(const se of cues){
      try{await cue(resolveNativeSe(sound,se),true);}
      catch(error){deferred.add('Cut-in '+id+' sound '+se+': '+(error instanceof Error?error.message:String(error)));}
     }
    }else if(id<1002||id>1013)deferred.add('LIN 7006 special flash '+id);
   }
   if(opcode===0x7012&&p[3]!==3){
    portraitAnimations??=new NativePortraitAnimationTable(await readTable('bustupanm'));
    const portrait=nativePortraitPath(p[1],p[2],true);
    const alternate=nativePortraitPath(p[1],p[2],false);
    if(available.has(portrait)||!available.has(alternate))addLinUiAtlas(portrait);
    if(available.has(alternate))addLinUiAtlas(alternate);
    if(portrait!==alternate&&(!available.has(portrait)||!available.has(alternate)))
     deferred.add(name+'@'+offset+' portrait costume depends on game state');
    const animation=portraitAnimations.file(p[1],p[2]);
    if(animation)add(nativeFlashResourcePath(animation,27,3),{format:'bin'});
   }
   if(opcode===0x701c&&p[3]>=1&&p[3]<=3){
    const id=word(p,1),base=nativeLinPicturePaths(id,3,0)[0];
    addLinUiAtlas(base);
    for(const device of [1,2]){
     const [preferred]=nativeLinPicturePaths(id,3,device);
     if(available.has(preferred))addLinUiAtlas(preferred);
    }
   }
   if(opcode===0x700e||opcode===0x7010){
    const target=scriptName([word(p),word(p,2),word(p,4)]);
    if(!observedScripts.has(target))externalScripts.add(target);
    if(opcode===0x700e&&name===scriptName(NATIVE_BIG_BANG_END_LIN))add('data/_scr/ha/'+target,{format:'lin'});
   }
   if(opcode===0x7030&&word(p)===0x28&&word(p,2))effect(NATIVE_SCREEN_SPARKS_ID);
   if(opcode===0x7030&&word(p)===0){
    const file=flash.file(1000),localized=nativeFlashResourcePath(file,28,3);
    add(available.has(localized)?localized:nativeFlashResourcePath(file,27,3),{format:'bin'});
    if(word(p,6)===3)for(const id of NATIVE_CHASER_DOOR_CUES){
     try{await cue(resolveNativeSe(sound,id),true);}
     catch(error){deferred.add('Chaser door cue '+id+': '+(error instanceof Error?error.message:String(error)));}
    }
   }
   if(opcode===0x7030&&word(p)===0x19&&word(p,4)){
    const slots=new Uint16Array(2);
    writeNativeChaser(slots,word(p,2),word(p,4),word(p,6));
    const id=slots[word(p,6)===1?0:1];
    await typedResources.prepare(id);
    if(id<=3)await typedResources.prepareMotionSet(7);
    if(id===4)await cue(resolveNativeSe(sound,NATIVE_CHASER_AIM_CUE),true);
    if(id===93)effect(NATIVE_CHASER_GAS_EFFECT);
    for(const soundId of NATIVE_CHASER_HIT_CUES)await cue(resolveNativeSe(sound,soundId),true);
   }
   if(opcode===0x7030&&word(p)<=2)for(const id of word(p)===0?NATIVE_RECT_DOOR_CUES:NATIVE_TRAVERSAL_CUES){
    try{await cue(resolveNativeSe(sound,id),true);}
    catch(error){deferred.add('Traversal cue '+id+': '+(error instanceof Error?error.message:String(error)));}
   }
   if(opcode===0x7030&&word(p)===3){
    const variant=word(p,2);
    if(variant<=1)for(const id of variant===0?[...NATIVE_RECT_CROSSING_CUES[0],...NATIVE_CHASER_CROSSING_CUES]:NATIVE_RECT_CROSSING_CUES[1]){
     try{await cue(resolveNativeSe(sound,id),true);}
     catch(error){deferred.add('Crossing cue '+id+': '+(error instanceof Error?error.message:String(error)));}
    }
   }
   if(opcode===0x7030&&word(p)===8){
    add(NATIVE_PASSWORD_LAYOUT,{format:'bin'});
    add(nativePasswordTexture(3),{format:'png'});
    for(const id of NATIVE_PASSWORD_CUES)await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x7030&&word(p)===0x14&&word(p,2))await event(word(p,4));
   if(opcode===0x7030&&word(p)===0x1a&&word(p,2)===8&&word(p,4)===1){
    await Promise.all([event(word(p,6)),typedResources.prepare(1),typedResources.prepare(4)]);
   }
   if(opcode===0x7030&&word(p)===0x1a&&[1,2].includes(word(p,2))&&word(p,4)===1){
    await event(word(p,6));
    for(const id of [6,11])await typedResources.prepare(id);
    for(const id of [42,44])await typedResources.prepareDependency(id,4);
    for(const id of [43,258])model(id);
    for(const id of [29,31,150])effect(id);
    await cue(resolveNativeSe(sound,180),true);
   }
   if(opcode===0x7030&&word(p)===0x37&&word(p,2))usesSepia=true;
   if(opcode===0x7030&&word(p)===0x31){
    // 0889A0 prepares the 087490 Flash instances and the 2FD460 texture table.
    scriptQueue.push(scriptName(NATIVE_TENTACLE_FAILURE_LIN)); // 0892B0 state 52 opens the failure LIN.
    const flashPaths=new Set(NATIVE_TENTACLE_FLASH.map(([name,kind])=>nativeFlashResourcePath(nativeTentacleFlashFile(name),kind,3)));
    for(const path of flashPaths){add(path,{format:'bin'});await flashAudio(path);}
    for(const [name] of NATIVE_TENTACLE_SPRITES)
     add(nativeUiResourcePath(nativeTentacleTextureFile(name),22,3),{format:'bin'});
    await cue(resolveNativeBgm(sound,42)); // 08C300
    // 0879B0 uses fixed and randomized rows at 214910/214940. 0892B0 plays the result cues.
    for(const id of [5,438,439,440,441,442,443,444,445,446,454,455,456,1105])await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x7030&&word(p)===0x39)add(nativeFlashResourcePath(NATIVE_SONG_GAUGE_FILE,27,3),{format:'bin'});
   if(opcode===0x703e||opcode===0x7030&&word(p)===0x48){
    add('data/_dat/strings64.bnd',{format:'bin'});
    add(NATIVE_DIALOGUE_FILES.fontRules,{format:'bin'});
    for(const font of ['FontNormal','FontKids']){
     add('data/_font/ha/'+font+'.table',{format:'bin'});
     add('data/_font/ha/'+font+'.btx',{format:'png'});
    }
    for(const [file,kind] of [...NATIVE_SHOP_FILES,...NATIVE_SCISSOR_SHOP_FILES,...NATIVE_KOTODAMA_SHOP_FILES,['sys_pl.pak',28] as const]){
     const path=nativeFlashResourcePath(file,kind,3);
     add(path,{format:'bin'});await flashAudio(path);
    }
    for(const id of NATIVE_SHOP_CUES)await cue(resolveNativeSe(sound,id),true);
    await cue(resolveNativeBgm(sound,43));
   }
   if(opcode===0x7030&&word(p)===0x43){
    const path=nativeFlashResourcePath(NATIVE_LIN_FINISHER_PAK,28,3);
    add(path,{format:'bin'});await flashAudio(path);
   }
   if(isNativeChapterJudgment(command)){
    scriptQueue.push(scriptName(NATIVE_CHAPTER_COMMENTARY));
    add('data/_dat/strings64.bnd',{format:'bin'});
    const prompt=nativeFlashResourcePath('sys_pl.pak',28,3);
    add(prompt,{format:'bin'});await flashAudio(prompt);
    for(const [file,kind] of NATIVE_CHAPTER_RESULT_RESOURCES){
     const path=nativeFlashResourcePath(file,kind,3);
     add(path,{format:'bin'});await flashAudio(path);
    }
    for(const id of NATIVE_CHAPTER_JUDGMENT_CUES)await cue(resolveNativeSe(sound,id),true);
    for(const id of [2,5])await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x702f||isNativeChapterJudgment(command))await planSaveSlots();
   if(opcode===0x7030&&word(p)===0x35){
    const file=flash.file(1019),localized=nativeFlashResourcePath(file,28,3);
    const path=available.has(localized)?localized:nativeFlashResourcePath(file,27,3);
    add(path,{format:'bin'});await flashAudio(path);
    add(NATIVE_DIALOGUE_FILES.fontRules,{format:'bin'});
    add('data/_dat/FlashTexUV64.bnd',{format:'bin'});
    add('data/_font/ha/FontNormal.table',{format:'bin'});
    add('data/_font/ha/FontNormal.btx',{format:'png'});
   }
   if(opcode===0x7030&&word(p)===0x30){
    const ids=[word(p,2),word(p,4),word(p,6)] as [number,number,number];
    if(ids.some(Boolean)){
     add(nativeFlashResourcePath(NATIVE_PROFILE_FILE,28,3),{format:'bin'});
     scriptQueue.push(scriptName(ids));
    }
   }
   if(opcode===0x7030&&word(p)===0x2b){
    const eventId=word(p,2),group=word(p,4);
    await event(eventId);
    const data=new NativeEventFile(await reader.bytes('data/_evt/'+tables.event(eventId).file));
    const count=data.placements().filter(row=>row.type==='object'&&row.group===group&&row.id>0&&row.id<100&&tables.objectModel(row)).length;
    const path=nativeFlashResourcePath(NATIVE_HIDDEN_KID_PAK,28,3);
    add(path,{format:'bin'});await flashAudio(path);
    for(let n=0;n<count;n++)add('data/_cg/'+nativeHiddenKidIcon(word(p,6)+n),{format:'bin'});
    for(const id of NATIVE_HIDDEN_KID_EFFECTS)effect(id);
    for(const id of [...NATIVE_HIDDEN_KID_CUES,92,93])await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x702f||opcode===0x7030&&(word(p)===0x2d||word(p)===0x40)){
    add(nativeFlashResourcePath('sys_pl.pak',28,3),{format:'bin'});
    add(NATIVE_DIALOGUE_FILES.fontRules,{format:'bin'});
    add('data/_dat/FlashTexUV64.bnd',{format:'bin'});
    add('data/_font/ha/FontNormal.table',{format:'bin'});
    add('data/_font/ha/FontNormal.btx',{format:'png'});
    await cue(resolveNativeSe(sound,2),true);
    if(opcode===0x702f||word(p)===0x2d)await cue(resolveNativeSe(sound,5),true);
   }
   if(opcode===0x7030&&word(p)===0x12){
    add(nativeFlashResourcePath(NATIVE_LIN_CUTIN_PAK,27,3),{format:'bin'});
    add(nativeLinCutInTexture(word(p,4),3),{format:'png'});
    for(const id of NATIVE_LIN_CUTIN_CUES)await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x7030&&word(p)===0x18){
    add(NATIVE_COUNTDOWN_LAYOUT,{format:'bin'});
    add(NATIVE_COUNTDOWN_ATLAS,{format:'png'});
    for(const id of NATIVE_COUNTDOWN_CUES)await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x7030&&(word(p)===0xf||word(p)===0x25)){
    await event(word(p,2));
    itemTable??=new NativeItemTable(await readTable('item'));
    const items=word(p)===0xf?linPointDropItems(file,command):linGachaItems(file,command);
    for(const id of items){
     const item=itemTable.recipe(id);
     await planPickup(item);
    }
    if(word(p)===0x25)for(const id of NATIVE_GACHA_CUES)await cue(resolveNativeSe(sound,id),true);
   }
   if(opcode===0x7030&&word(p)===0x42&&word(p,4)){
    const id=1033+word(p,2);
    for(const file of new Set([nativeScriptHelpFile(id),nativeScriptHelpFile(id,2)])){
     if(!file)throw Error('Steam help Flash ID outside range: '+id);
     const localized=nativeFlashResourcePath(file,28,3);
     const path=available.has(localized)?localized:nativeFlashResourcePath(file,27,3);
     add(path,{format:'bin'});await flashAudio(path);
    }
   }
   if(opcode===0x7030&&word(p)===0x47&&word(p,6)===100)for(const {file} of nativeResultFlashRecipe(word(p,4)).layers){
    const path=nativeFlashResourcePath(file,27,3);add(path,{format:'bin'});
    await flashAudio(path);
   }
   try{
    if(opcode===0x7045&&word(p,4)<10000)await cue(resolveNativeSe(sound,1),true);
    if(opcode===0x7008&&p[0]!==255)await cue(resolveNativeBgm(sound,p[0]));
    if(opcode===0x7007&&p[0]!==99)await cue(resolveNativeVoice(sound,{speaker:p[0],bank:p[1],line:word(p,2)}));
    if(opcode===0x7030&&word(p)===0x0a&&word(p,2)===76)
     for(const {voice} of oneShotGroups.group(word(p,6)))if(voice)await cue(resolveNativeVoice(sound,voice));
    if(opcode===0x7009&&word(p)!==255)await cue(resolveNativeSe(sound,word(p)),true);
   }catch(error){deferred.add(name+'@'+offset+' audio: '+(error instanceof Error?error.message:String(error)));}
   if(opcode===0x7041)for(const id of Object.values(NATIVE_PRESSURE_GATE_CUES)){
    try{await cue(resolveNativeSe(sound,id),true);}
    catch(error){deferred.add(name+'@'+offset+' pressure gate SE '+id+': '+(error instanceof Error?error.message:String(error)));}
   }
   if(opcode===0x7005&&p[2]!==2){
    const {path,audioTrack}=steamMovieSource(word(p));
    add(path,{format:'mp4',audioTrack});
   }
  }
 }
 // The flag lives across calls and borrowed contexts. Retain indexed source
 // for route UI atlases when any included script can enable it.
 if(usesSepia)for(const path of linUiAtlases)add(path,{format:'bin'});
 if(usesDialogueIndicator){
  add(NATIVE_DIALOGUE_FILES.indicator,{format:'bin'});
  add(NATIVE_DIALOGUE_FILES.autoIndicator,{format:'bin'});
  await cue(resolveNativeSe(sound,NATIVE_DIALOGUE_ADVANCE_CUE),true);
  await cue(resolveNativeSe(sound,NATIVE_DIALOGUE_AUTO_CUE),true);
 }
 const audit={scripts:[...observedScripts],events:[...followedEvents],maps:[...seenMaps],
  externalScripts:[...externalScripts],deferred:[...deferred,'Event UI, recursive actor dependencies and dynamic branches from compact trace'],
  requests:requests.size,missing:[...missing],sites};
 if(values.audit)await writeFile(values.audit,JSON.stringify(audit,null,2)+'\n');
 if(missing.size)throw Error('Steam route members absent from source: '+[...missing].join(', '));
 await writeFile(values.out,JSON.stringify({scope:values.scope,requests:[...requests.values()]},null,2)+'\n');
 const {sites:rows,...summary}=audit;
 console.log(JSON.stringify({...summary,commandSites:rows.length}));
}finally{await reader.close();}
