import type {LinInstruction} from '../formats/lin.ts';
import type {NativeGameState,NativeSkillValues} from './native-game-state.ts';
import {NativeTaskStack,type NativeTaskCallback} from './native-task-stack.ts';
import {nativeUiResourcePath,type NativeUiGeometry,type NativeUiResource,type NativeUiResources,type NativeUiTexture,type PreparedUiTexture} from './native-ui-resource.ts';

export const NATIVE_SKILL_REWARD_PAK='skill_get.pak';
export const NATIVE_SKILL_REWARD_CUES=[22,1026] as const;
const label='fl_in';

/** F1B30 uses SKILL64+72 for the book and Steam 306070 for the name sheet. */
export function nativeSkillRewardAssets(skills:NativeSkillValues,id:number,language:number){
 if(!Number.isInteger(id)||id<0||id>27)throw Error('Native F1B30 skill reward atlas row unavailable');
 const book=skills.rewardBook(id),sheet=Math.min(2,Math.floor(id/9));
 if(book<1||book>6)throw Error('Native F1B30 skill book texture index unavailable');
 return {
  book:nativeUiResourcePath(`skill_book_00${book-1}.btx`,23,language),
  name:nativeUiResourcePath(`skill_name_tx_uv${sheet}_000.btx`,23,language),
  y:50*(id-9*sheet),
 };
}

type Assets<T>={record:NativeUiResource<T>;textures:NativeUiTexture<T>[]};
type RewardBindings<T>={
 skills:()=>NativeSkillValues|undefined;prepareSkills:()=>Promise<void>;
 texture:(path:string)=>Promise<PreparedUiTexture<T>>;
 control:(paused:boolean,cancelled?:boolean)=>void;cue:(id:number)=>void;trophy:(id:number)=>void;
 pauseDialogue?:()=>()=>void;
};

/** A12E0 schedules AC120, AE320, AE960 and AC0D0 in the LIN task order. */
export class NativeSkillReward<T>{
 private readonly task=new NativeTaskStack(6,null);
 private readonly jobs=new Set<Promise<void>>();
 private ui:NativeUiResources<T>;
 private game:NativeGameState;
 private language:number;
 private bindings:RewardBindings<T>;
 private held=false;
 private paused=false;
 private resumeDialogue?:()=>void;
 private tableJob?:Promise<void>;
 private tableFailure?:{cause:unknown};
 private generation=0;
 private assets?:Assets<T>;

 constructor(ui:NativeUiResources<T>,game:NativeGameState,language:number,bindings:RewardBindings<T>){
  this.ui=ui;this.game=game;this.language=language;this.bindings=bindings;
 }
 get blocksDispatch(){return this.held||this.task.count>0;}
 settled(){return Promise.all([...this.jobs]);}

 execute(c:LinInstruction){
  if(c.opcode!==0x7043)return;
  const id=c.operands[0]*256+c.operands[1],acquired=c.operands[2]!==0;
  if(id>=64)throw Error('Native A12E0 skill index outside save bitmap');
  if(acquired&&this.game.hasAcquiredSkill(id))return {yield:false};
  const skills=this.bindings.skills();
  if(!skills){
   if(this.tableFailure)throw Error('Native 077690 SKILL64 preparation failed',this.tableFailure);
   if(!this.tableJob){
    const generation=this.generation;
    this.tableJob=this.track(this.bindings.prepareSkills().catch(cause=>{
     if(generation===this.generation)this.tableFailure={cause};
    }).finally(()=>{if(generation===this.generation)this.tableJob=undefined;}));
   }
   return {yield:true,nextOffset:c.offset};
  }
  if(acquired)this.queueAcquisition(id,skills);
  else for(const trophy of this.game.updateAcquiredSkill(id,false,skills.count))this.bindings.trophy(trophy);
  return {yield:false};
 }

 /** A6520 uses the same reward task with AE580/AE600 around it. */
 collect(id:number){
  const skills=this.bindings.skills(),pauseDialogue=this.bindings.pauseDialogue;
  if(!skills||!pauseDialogue)throw Error('Native A6520 pickup skill reward owner unavailable');
  this.queueAcquisition(id,skills,pauseDialogue);
 }
 private queueAcquisition(id:number,skills:NativeSkillValues,pauseDialogue?:()=>()=>void){
  if(this.task.count)throw Error('Native F1A70 skill acquisition already active');
  const atlas=nativeSkillRewardAssets(skills,id,this.language);
  for(const trophy of this.game.updateAcquiredSkill(id,true,skills.count))this.bindings.trophy(trophy);
  if(pauseDialogue)this.task.push(this.changeDialoguePause());
  this.task.push(this.changeControl(false));
  this.task.push(this.play);
  this.task.push(this.prepare(atlas));
  this.task.push(this.changeControl(true));
  if(pauseDialogue)this.task.push(this.changeDialoguePause(pauseDialogue));
 }
 private changeDialoguePause(pause?:()=>()=>void):NativeTaskCallback<null>{return phase=>{
  if(phase===1){
   if(pause)this.resumeDialogue=pause();
   else{this.resumeDialogue?.();this.resumeDialogue=undefined;}
   this.task.pop();
  }
  return 0;
 };}

 private track(job:Promise<void>){
  this.jobs.add(job);void job.then(()=>this.jobs.delete(job));return job;
 }
 private changeControl(paused:boolean):NativeTaskCallback<null>{return phase=>{
  if(phase===1){
   this.paused=paused;this.bindings.control(paused);
   this.task.pop();
  }
  return 0;
 };}
 private prepare(atlas:ReturnType<typeof nativeSkillRewardAssets>):NativeTaskCallback<null>{
  let ready=false,failure:{cause:unknown}|undefined;
  return phase=>{
   if(phase===0){
    const generation=this.generation;
    this.track(this.load(atlas,()=>this.generation===generation).then(()=>{ready=true;},cause=>{failure={cause};}));
   }else if(phase===1){
    if(failure)throw Error('Native F1B30 skill reward preparation failed',failure);
    if(ready)this.task.pop();
   }
   return 0;
  };
 }
 private async load(atlas:ReturnType<typeof nativeSkillRewardAssets>,current:()=>boolean){
  const record=this.ui.get(await this.ui.load(NATIVE_SKILL_REWARD_PAK,28));
  const assets:Assets<T>={record,textures:[]};
  try{
   if(!current())return;
   record.visible(false);
   for(const path of [atlas.book,atlas.name]){
    const slot=await this.ui.loadResolvedTexture(path,()=>this.bindings.texture(path),true);
    const texture=this.ui.textures.get(slot);
    if(!texture||texture.name!==path)throw Error('Native F1880 skill texture lease unavailable');
    assets.textures.push(texture);
    if(!current())return;
   }
   const [book,name]=assets.textures;
   for(const [slot,instance] of [
    [record.textureSlot(0),'i_ktdm_get_pl'],[record.textureSlot(1),'i_grid_anime'],
    [record.textureSlot(5),'p_skill_get_tx_000'],[record.textureSlot(6),'p_skill_get_tx_001'],
    [book.slot,'p_skill_book'],[book.slot,'alpha_add_skill_book'],[record.textureSlot(4),'i_skillname_pl'],
    [record.textureSlot(2),'alpha_add_kira2'],[record.textureSlot(2),'alpha_add_kira'],[name.slot,'p_skill_name_tx'],
   ] as const)record.texture(instance,slot);
   record.uv('p_skill_name_tx',0,atlas.y);
   this.assets=assets;
  }finally{if(this.assets!==assets)this.release(assets);}
 }
 private play:NativeTaskCallback<null>=phase=>{
  const record=this.assets?.record;
  if(!record)throw Error('Native AE960 skill reward movie unavailable');
  if(phase===0){
   record.seekLabel(label);record.visible(true);this.bindings.cue(NATIVE_SKILL_REWARD_CUES[0]);
  }else if(phase===1&&record.bytes[6]){
   this.task.pop();
  }else if(phase===2){
   this.release(this.assets!);this.assets=undefined;this.bindings.cue(NATIVE_SKILL_REWARD_CUES[1]);
  }
  return 0;
 };
 advance(){
  this.held=this.task.count>0;
  try{this.task.pump();}catch(error){this.clear();throw error;}
 }
 advanceEventUi(){if(this.assets?.record.bytes[4])this.ui.advanceOwnedResource(this.assets.record.id);}
 eventWork(){
  const work:NativeUiGeometry<T>[]=[];
  this.assets?.record.appendQuadWork(work,this.ui.textures);
  return work;
 }
 private release({record,textures}:Assets<T>){
  if(this.ui.records[record.id]===record)this.ui.release(record.id);
  for(const texture of textures)if(this.ui.textures.get(texture.slot)===texture)this.ui.releaseTexture(texture.slot);
 }
 clear(){
  this.generation++;this.task.reset();
  if(this.assets){this.release(this.assets);this.assets=undefined;}
  if(this.paused){this.paused=false;this.bindings.control(false,true);}
  this.resumeDialogue?.();this.resumeDialogue=undefined;
  this.tableJob=undefined;this.tableFailure=undefined;this.held=false;
 }
}
