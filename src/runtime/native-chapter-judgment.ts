import type {NativeGameState} from './native-game-state.ts';
import type {NativeTaskCallback,NativeTaskStack} from './native-task-stack.ts';
import type {NativeUiResource,NativeUiResources} from './native-ui-resource.ts';
import type {LinInstruction} from '../formats/lin.ts';

export const NATIVE_CHAPTER_JUDGMENT_PAK='result_jadgement.pak';
export const NATIVE_RESULT_TALK_FILE='result_talk_window.pak';
export const NATIVE_RESULT_BONUS_FILE='result_bonus_window.pak';
export const NATIVE_CHAPTER_RESULT_RESOURCES=[
 [NATIVE_CHAPTER_JUDGMENT_PAK,28],[NATIVE_RESULT_TALK_FILE,27],[NATIVE_RESULT_BONUS_FILE,28],
] as const;
export const NATIVE_CHAPTER_JUDGMENT_CUES=[37,38,39,7] as const;
export const NATIVE_CHAPTER_COMMENTARY=[0,0,102] as const;
export function isNativeChapterJudgment(command:LinInstruction){
 return command.opcode===0x7030&&command.operands[0]===0&&command.operands[1]===0x27;
}

const bonusEffects=['alpha_add_kirari_ef_s_000','alpha_add_kirari_ef_s_001','alpha_add_kirari_ef_s_002',
 'alpha_add_kirari_ef_s000_002','alpha_add_kirari_ef_s000_003'];
export function bindNativeResultTalk<T>(record:NativeUiResource<T>){
 const texture=record.textureSlot(0);
 for(const name of ['i_window_000_left','i_window_000_right','i_window_nobi'])record.texture(name,texture);
 record.uv('i_window_nobi',32,0);
}
export function bindNativeResultBonus<T>(record:NativeUiResource<T>){
 const texture=record.textureSlot(0);
 for(const name of bonusEffects){record.texture(name,texture);record.uv(name,128,0);}
 record.texture('i_bonus',record.textureSlot(1));
}

function judgmentParameters(source:Uint8Array){
 if(source.byteLength<40)throw Error('Native EB9C0 PARAMS64 header unavailable');
 const view=new DataView(source.buffer,source.byteOffset,source.byteLength);
 const base=Number(view.getBigUint64(24,true)),count=view.getUint32(32,true);
 if(!Number.isSafeInteger(base)||base<40||count<1315||base+count*4>source.byteLength)
  throw Error('Native EB9C0 PARAMS64 judgment tables unavailable');
 return (offset:number)=>view.getInt32(base+offset,true);
}

/** EB9C0 reads authored counters and writes grade only when the result UI is prepared. */
export function readNativeChapterJudgment(params:Uint8Array,game:NativeGameState,difficulty:number){
 const param=judgmentParameters(params);
 const chapter=Math.max(0,game.work[7]-1),missions=game.work[26],missionScore=game.work[27];
 const retries=game.nativeBoot.counter0|0;
 if(chapter>=5||!Number.isInteger(difficulty)||difficulty<0||difficulty>=3||missions<0||missions>99||missionScore<0||missionScore>10||retries<0)
  throw Error('Native EB9C0 judgment counters unavailable');
 let hiddenKids=0;
 for(let i=0;i<5;i++){
  const flag=1024+5*chapter+i;
  hiddenKids+=game.flags[flag>>>5]>>>(flag&31)&1;
 }
 const row=difficulty+3*chapter;
 const total=param(3700+4*(22*row+missionScore))+param(3744+4*(22*row+Math.min(10,retries)))+20*hiddenKids;
 const threshold=5020+16*row;
 const grade=total>=param(threshold)?0:total>=param(threshold+4)?1:total>=param(threshold+8)?2:3;
 if(total<0||total>999)throw Error('Native EB9C0 judgment total outside digit atlas');
 return {chapter,difficulty,missions,missionScore,retries:Math.min(99,retries),hiddenKids,total,grade} as const;
}

const textureBindings=[
 ['i_mekure',3],['i_beta',0],['p_tassei_count_000',1],['p_tassei_count_001',1],['i_slash_000',2],['i_slash_001',2],
 ['p_tassei_count_002',1],['p_tassei_count_003',1],['i_continue_tani_tx',4],['p_continue_count_001',1],['p_continue_count_000',1],
 ['p_monokuma_count_000',1],['p_monokuma_count_001',1],['p_stamp_tx',6],['i_paper_tx',5],['i_count_total_ten',7],
 ['p_count_total_0',7],['p_count_total_1',7],['p_count_total_2',7],
] as const;
const stampUv=[[193,200],[0,200],[193,0],[0,0]] as const;

function bindJudgment<T>(record:NativeUiResource<T>,judgment:ReturnType<typeof readNativeChapterJudgment>,device:number){
 const {missions,missionScore,retries,hiddenKids,total,grade}=judgment;
 for(const [name,slot] of textureBindings)record.texture(name,record.textureSlot(slot));
 const digit=(name:string,value:number)=>record.uv(name,24*(value%5),24*Math.floor(value/5));
 digit('p_continue_count_001',Math.floor(retries/10));
 digit('p_continue_count_000',retries%10);
 if(device===1)record.visibleName('i_continue_tani_tx',false);
 digit('p_monokuma_count_001',hiddenKids);
 digit('p_monokuma_count_000',5);
 digit('p_tassei_count_001',Math.floor(missions/10));
 digit('p_tassei_count_000',missions%10);
 digit('p_tassei_count_003',Math.floor(missionScore/10));
 digit('p_tassei_count_002',missionScore%10);
 for(let i=0;i<3;i++){
  const d=Math.floor(total/10**i)%10;
  record.uv('p_count_total_'+i,28*(d%6),38*Math.floor(d/6));
 }
 record.uv('i_count_total_ten',112,38);
 const [stampX,stampY]=stampUv[grade];
 record.uv('p_stamp_tx',stampX,stampY);
 record.order(0);
}

type JudgmentBindings={
 difficulty:()=>number;device:()=>number;recordTrophy:(id:number)=>void;cue:(id:number)=>void;
 delta:()=>number;confirm:()=>boolean;startFade:(duration:number,palette:number)=>void;fadeBusy:()=>boolean;
};

/** EC450/EB9C0 and EC5C0 → EC6F0. The enclosing mode owns the task stack.
 * Phase 5 advances the published LLFS record through the ordinary UI passes. */
export class NativeChapterJudgment<T>{
 private movie?:NativeUiResource<T>;
 private talk?:NativeUiResource<T>;
 private bonus?:NativeUiResource<T>;
 private pending?:Promise<ReturnType<typeof readNativeChapterJudgment>>;
 private disposed=false;
 private queued=false;
 private elapsed=0;
 private cueIndex=0;
 private readonly cueTimes:readonly number[];
 private readonly ui:NativeUiResources<T>;
 private readonly game:NativeGameState;
 private readonly params:Uint8Array;
 private readonly bindings:JudgmentBindings;
 constructor(ui:NativeUiResources<T>,game:NativeGameState,params:Uint8Array,bindings:JudgmentBindings){
  this.ui=ui;this.game=game;this.params=params;this.bindings=bindings;
  const param=judgmentParameters(params);
  this.cueTimes=Array.from({length:4},(_,i)=>32*param(1248+i*4));
 }
 prepare(){
  if(this.disposed)throw Error('Native EC450 chapter judgment disposed');
  if(this.pending||this.movie)throw Error('Native EC450 chapter judgment already prepared or pending');
  const job=this.loadMovie();
  this.pending=job;
  const settle=()=>{if(this.pending===job)this.pending=undefined;};
  void job.then(settle,settle);
  return job;
 }
 private async loadMovie(){
  const acquired:NativeUiResource<T>[]=[];
  try{
   for(const [file,kind] of NATIVE_CHAPTER_RESULT_RESOURCES){
    acquired.push(this.ui.get(await this.ui.load(file,kind)));
    if(this.disposed)throw Error('Native EC450 chapter judgment cancelled');
   }
   const [movie,talk,bonus]=acquired;
   const judgment=readNativeChapterJudgment(this.params,this.game,this.bindings.difficulty());
   bindJudgment(movie,judgment,this.bindings.device());movie.visible(false);
   bindNativeResultTalk(talk);talk.order(40);talk.visible(false);
   bindNativeResultBonus(bonus);bonus.order(80);bonus.visible(false);
   for(const trophy of this.game.publishChapterGrade(judgment.chapter,judgment.difficulty,judgment.grade))this.bindings.recordTrophy(trophy);
   this.movie=movie;this.talk=talk;this.bonus=bonus;
   return judgment;
  }catch(error){for(const resource of acquired)if(resource.phase==='ready')this.ui.release(resource.id);throw error;}
 }
 commentaryResources(){
  if(this.talk?.phase!=='ready'||this.bonus?.phase!=='ready')throw Error('Native EC770 chapter commentary resources unavailable');
  return {talk:this.talk,bonus:this.bonus};
 }
 queue<Owner>(tasks:NativeTaskStack<Owner>,after:NativeTaskCallback<Owner>){
  const movie=this.movie,b=this.bindings;
  if(!movie||movie.phase!=='ready'||this.queued)throw Error('Native EC500 chapter judgment unavailable');
  tasks.push(phase=>{
   if(phase===0){
    b.cue(37);
    movie.seekLabel('fl_in');
    movie.visible(true);
   }else if(phase===1){
    if(this.cueIndex<this.cueTimes.length){
     if(this.elapsed>=this.cueTimes[this.cueIndex]){
      b.cue(this.cueIndex===3?39:38);
      this.cueIndex++;
     }
     this.elapsed+=b.delta();
    }
    if(b.confirm()){
     b.cue(7);
     tasks.pop();
     tasks.push(after);
     tasks.push(close);
    }
   }
   return 0;
  });
  const close:NativeTaskCallback<Owner>=phase=>{
   if(phase===0){
    b.startFade(30,10);
    movie.seekLabel('fl_out');
   }else if(phase===1&&(!movie.bytes[4]||movie.bytes[6])&&!b.fadeBusy()){
    movie.seekLabel('fl_stop');
    tasks.pop();
   }
   return 0;
  };
  this.queued=true;
 }
 dispose(){
  this.disposed=true;
  for(const resource of [this.movie,this.talk,this.bonus])if(resource?.phase==='ready')this.ui.release(resource.id);
  this.movie=undefined;this.talk=undefined;this.bonus=undefined;
 }
}
