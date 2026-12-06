import {parseUtf,type UtfRow} from '../assets/utf.ts';
import {nativeSoundVoiceCue,type NativeVoice} from '../runtime/native-event-sound.ts';

export type {NativeVoice};
export type NativeSoundCue={cueId:number;sheetId:number;acbPath:string;awbPath:string};
export type AcbAutomation={kind:'gain'|'detune';startMs:number;points:[timeMs:number,value:number][]};
export type AcbNamedControl={kind:AcbAutomation['kind'];name:string;points:[control:number,value:number][]};
type AcbGraph=AcbAutomation|AcbNamedControl;
export type AcbWave={waveId:number;waveformIndex:number;streaming:number;loop?:boolean;loopFlag:number;loopStartSample?:number;loopEndSample?:number;numSamples:number;duration:number;channels:number;sampleRate:number;encodeType:number;cueDurationMs?:number;categoryId?:number;startMs:number;automation?:readonly AcbAutomation[];namedControls?:readonly AcbNamedControl[];parameterCommands:{table:string;index:number;hex:string}[];parameterSemantics:'preserved-not-applied'};
function integer(n:number,label:string,max=0x7fffffff){if(!Number.isInteger(n)||n<0||n>max)throw new Error('Invalid '+label);return n;}
class SoundData {
 readonly b:Buffer;constructor(b:Buffer){this.b=b;if(b.length>32*1024*1024)throw new Error('Sound table byte limit');}
 need(at:number,size:number){if(!Number.isSafeInteger(at)||!Number.isSafeInteger(size)||at<0||size<0||at+size>this.b.length)throw new Error('Sound table outside source');}
 ptr(at:number){this.need(at,8);const n=this.b.readBigUInt64LE(at);if(n>BigInt(this.b.length))throw new Error('Sound table pointer outside source');return Number(n);}
 table(header:number,stride:number){const base=this.ptr(header);this.need(header+8,4);const count=this.b.readUInt32LE(header+8);if(count>65535)throw new Error('Sound table record limit');this.need(base,count*stride);return {base,count};}
 name(at:number,extension:string){const p=this.ptr(at);this.need(p,1);const end=this.b.indexOf(0,p);if(end<0||end-p>255)throw new Error('Unterminated sound filename');const name=this.b.subarray(p,end).toString('ascii');if(!new RegExp('^[A-Za-z0-9_]+\\.'+extension+'$','i').test(name))throw new Error('Invalid sound filename');return name;}
 sheet(id:number,cueId:number,locale:string):NativeSoundCue{if(!['jp','en'].includes(locale))throw new Error('Unsupported voice locale');integer(id,'sound sheet');integer(cueId,'native cue',65535);const t=this.table(40,24);if(id>=t.count)throw new Error('Native sound sheet missing');const at=t.base+24*id;return {cueId,sheetId:id,acbPath:'data/_snd_pc/'+locale+'/'+this.name(at,'acb'),awbPath:'data/_snd_pc/'+locale+'/'+this.name(at+8,'awb')};}
}
/** Steam BDCC0: zero means no playable voice. */
export function resolveNativeVoice(sound:Buffer,voice:NativeVoice,locale='jp'):NativeSoundCue{
 integer(voice.speaker,'voice speaker');integer(voice.bank,'voice bank',7);integer(voice.line,'voice line',65535);
 const d=new SoundData(sound),cue=nativeSoundVoiceCue(new DataView(sound.buffer,sound.byteOffset,sound.byteLength),voice);
 if(!cue)throw Error('Native voice has no playable cue');
 return d.sheet(cue.sheetId,cue.cueId,locale);
}
/** BCFD0 selects the BGM cue short from SOUND's array at header56.
 * This resolver is explicitly the prologue/static-sheet projection. Stage
 * sheet activation and the native two-slot loaded-sheet selector are separate. */
export function resolveNativeBgm(sound:Buffer,id:number,locale='jp'):NativeSoundCue{
 integer(id,'BGM id',65535);const d=new SoundData(sound),t=d.table(56,16);if(id>=t.count)throw new Error('Native BGM id missing');const cueId=sound.readInt16LE(t.base+id*16);if(cueId<0)throw new Error('Native BGM has no playable cue');return d.sheet(0,cueId,locale);
}
/** BD290: SOUND header72 has24-byte sound-effect rows, sheet/ cue shorts0/2. */
export function resolveNativeSe(sound:Buffer,id:number,locale='jp'):NativeSoundCue{integer(id,'SE id',65535);const d=new SoundData(sound),t=d.table(72,24);if(id>=t.count)throw new Error('Native SE id missing');const row=t.base+24*id;return d.sheet(sound.readInt16LE(row),sound.readInt16LE(row+2),locale);}
function number(row:UtfRow,key:string,fallback?:number){const n=row[key];if(n===null||n===undefined){if(fallback!==undefined)return fallback;throw new Error('Missing ACB '+key);}if(typeof n!=='number'||!Number.isInteger(n)||n<0||n>0xffffffff)throw new Error('Invalid ACB '+key);return n;}
function binary(row:UtfRow,key:string){const b=row[key];if(!Buffer.isBuffer(b))throw new Error('Missing ACB binary '+key);return b;}
export type AcbSelection=Readonly<Record<string,number>>;
export type AcbStopAction={kind:'stop-cue';cueId:number;startMs:number};
export type AcbAction=AcbStopAction|
 {kind:'start-cue';cueId:number;startMs:number;plan:AcbPlan}|
 {kind:'cue-gain-ramp';cueId:number;startMs:number;value:number;velocity:number}|
 {kind:'category-ramp';categoryId:number;startMs:number;parameter:'gain'|'high-cutoff';value:number;velocity:number};
export type AcbPlan={waves:AcbWave[];actions:AcbAction[]};
export type AcbPlayback=AcbPlan&{selection:AcbSelection};
/** Resolves parallel and delayed notes, plus weighted random (including no repeat).
 * Native 7101 actions can stop active instances of another cue in the same bank. */
export class AcbWaveResolver {
 private header:UtfRow;private tables=new Map<string,UtfRow[]>();private cues=new Map<number,UtfRow>();
 constructor(acb:Buffer){if(acb.length>32*1024*1024)throw new Error('ACB byte limit');const header=parseUtf(acb);if(header.rows.length!==1)throw new Error('Invalid ACB header row count');this.header=header.rows[0];for(const row of this.table('CueTable')){const id=number(row,'CueId');if(this.cues.has(id))throw new Error('Duplicate ACB cue ID');this.cues.set(id,row);}}
 private table(name:string):UtfRow[]{if(!this.tables.has(name)){const data=this.header[name];if(!Buffer.isBuffer(data)||!data.length)throw new Error('Missing ACB table '+name);this.tables.set(name,parseUtf(data).rows);}return this.tables.get(name)!;}
 private row(name:string,index:number){integer(index,'ACB record');const row=this.table(name)[index];if(!row)throw new Error('ACB '+name+' index outside table');return row;}
 resolve(cueId:number):AcbWave{
  const {waves,actions}=this.resolvePlayback(cueId);
  if(actions.length)throw new Error('ACB cue needs an action playback owner');
  if(waves.length!==1)throw new Error('ACB cue requires multiple simultaneous waves');
  return waves[0];
 }
 resolvePlayback(cueId:number,previous:AcbSelection={},random:()=>number=Math.random):AcbPlayback{
  return this.walk(cueId,previous,random,false);
 }
 candidateWaves(cueId:number):AcbWave[]{
  const collect=(plan:AcbPlan):AcbWave[]=>[...plan.waves,...plan.actions.flatMap(action=>action.kind==='start-cue'?collect(action.plan):[])];
  return collect(this.walk(cueId,{},Math.random,true));
 }
 /** 1930F0 publishes elapsed sequence time as control 2000+row. A47DC
  * decodes GraphTable types 1/2 as linear amplitude and signed pitch cents. */
 private sequenceAutomation(sequence:UtfRow,startMs:number,inherited:readonly AcbGraph[],controlMap:boolean):readonly AcbGraph[]{
  const ids=sequence.LocalAisacs;
  if(!Buffer.isBuffer(ids)||!ids.length){
   if(controlMap)throw new Error('ACB cue control map has no local graph');
   return inherited;
  }
  if(ids.length%2||ids.length>16)throw new Error('ACB local AISAC references outside supported layout');
  const automation=[...inherited];
  let namedControl=false;
  for(let at=0;at<ids.length;at+=2){
   const index=ids.readUInt16BE(at),aisac=this.row('AisacTable',index);
   const mode=number(aisac,'Type'),control=number(aisac,'ControlId');
   const external=mode===0&&controlMap?this.table('AisacControlNameTable').find(row=>number(row,'AisacControlId')===control):undefined;
   const name=external?.AisacControlName;
   if(external&&(typeof name!=='string'||!name||name.length>128))throw new Error('Invalid ACB AISAC control name');
   if((!external&&(mode!==1||control!==2000+index))||aisac.RandomRange!==0||
    number(aisac,'AutoModulationIndex')!==65535||number(aisac,'DefaultControlFlag')!==0)
    throw new Error('ACB AISAC control mode not supported');
   const graphs=binary(aisac,'GraphIndexes');
   if(!graphs.length||graphs.length%2||graphs.length>4)throw new Error('ACB AISAC graph list outside supported layout');
   for(let n=0;n<graphs.length;n+=2){
    const graph=this.row('GraphTable',graphs.readUInt16BE(n)),type=number(graph,'Type');
    if(type!==1&&type!==2)throw new Error('ACB AISAC graph type not supported: '+type);
    const kind=type===1?'gain':'detune';
    if(automation.some(c=>c.kind===kind&&('name' in c)===Boolean(external)))throw new Error('ACB overlapping AISAC graphs not supported');
    const controls=binary(graph,'Controls'),destinations=binary(graph,'Destinations'),curve=binary(graph,'Curve');
    const count=controls.length/4;
    if(!Number.isInteger(count)||!count||count>64||destinations.length!==2*count||curve.length!==2*count)
     throw new Error('ACB AISAC point layout not supported');
    const points:AcbAutomation['points']=[];
    for(let i=0;i<count;i++){
     const time=controls.readFloatBE(4*i),value=destinations.readInt16BE(2*i)/(type===1?10000:1);
     if(!Number.isFinite(time)||time<0||external&&time>1||time<=(points.at(-1)?.[0]??-1)||curve.readUInt16BE(2*i)!==100||(type===1&&value<0))
      throw new Error('ACB AISAC point or curve not supported');
     points.push([time,value]);
    }
    // 1AD960 registers the type 0 graph. 18C47C bypasses it until
    // an external value is installed when DefaultControlFlag is clear.
    if(typeof name==='string'){automation.push({kind,name,points});namedControl=true;}
    else automation.push({kind,startMs,points});
   }
  }
  if(controlMap&&!namedControl)throw new Error('ACB cue control map has no external graph');
  return automation;
 }
 private walk(cueId:number,previous:AcbSelection,random:()=>number,allTracks:boolean):AcbPlayback{
  const cuePath=new Set<number>(),selection:Record<string,number>={...previous};
  let remaining=1024;
  let scheduled=0;
  const checkAisac=(row:UtfRow)=>{
   if(number(row,'GlobalAisacNumRefs',0)||(Buffer.isBuffer(row.LocalAisacs)&&row.LocalAisacs.length))
    throw new Error('ACB AISAC graph not supported');
  };
  const parameters=(row:UtfRow,table:string,commands:AcbWave['parameterCommands'])=>{
   const i=number(row,'CommandIndex',65535);
   if(i!==65535&&Buffer.isBuffer(this.header[table])){
    const data=binary(this.row(table,i),'Command');
    if(data.length)commands.push({table,index:i,hex:data.toString('hex')});
   }
   if(table!=='SeqCommandTable'){
    checkAisac(row);
    if(number(row,'NumActionTracks',0))throw new Error('ACB action owner not supported');
   }else if(number(row,'GlobalAisacNumRefs',0))throw new Error('ACB global AISAC graph not supported');
  };
  function* eventCommands(data:Buffer){
   for(let at=0;at<data.length;){
    if(--remaining<0)throw new Error('ACB event command limit');
    if(at+3>data.length)throw new Error('Truncated ACB event command');
    const code=data.readUInt16BE(at),length=data[at+2];at+=3;
    if(at+length>data.length)throw new Error('ACB event command outside data');
    if(code===0&&length===0){
     if(data.subarray(at).some(n=>n!==0))throw new Error('ACB event data after terminator');
     break;
    }
    yield {code,length,at};at+=length;
   }
  }
  const sequenceActions=(sequence:UtfRow,startMs:number,actions:AcbAction[])=>{
   const count=number(sequence,'NumActionTracks',0);
   if(!count)return;
   const base=number(sequence,'ActionTrackStartIndex');
   if(count>32)throw new Error('ACB action track limit');
   for(let index=0;index<count;index++){
    const track=this.row('ActionTrackTable',base+index);
    checkAisac(track);
    const target=number(track,'TargetId');
    const targetType=number(track,'TargetType'),sameBank=targetType===1&&!!this.header.Name&&track.TargetAcbName===this.header.Name&&this.cues.has(target);
    const category=targetType===2&&track.TargetAcbName===''&&target<65535;
    if(!(sameBank||category)||number(track,'Scope')!==0||number(track,'EventIndex')!==65535||
     number(track,'TargetTrackNo')!==65535||track.TargetName!=='')
     throw new Error('ACB action target not supported');
    const data=binary(this.row('TrackEventTable',number(track,'CommandIndex')),'Command');
    let time=startMs,commands=0,waiting=false;
    for(const {code,length,at} of eventCommands(data)){
     if(code===2001&&length===4){time=integer(time+data.readUInt32BE(at),'ACB action time');waiting=true;continue;}
     if(++scheduled>64)throw new Error('ACB action command limit');
     if(code===7101&&length===0&&sameBank)actions.push({kind:'stop-cue',cueId:target,startMs:time});
     else if(code===7100&&length===0&&sameBank)actions.push({kind:'start-cue',cueId:target,startMs:time,plan:planCue(target)});
     else if(code===7107&&length===12&&data.readUInt16BE(at)===100){
      // 196661 skips curve and strength before mapping selector 2/7 to volume/high cutoff.
      const selector=data.readUInt16BE(at+2),value=data.readInt32BE(at+4)/10000,velocity=data.readFloatBE(at+8);
      if(value<0||value>1||!Number.isFinite(velocity)||velocity<Math.fround(.0001))
       throw new Error('ACB action ramp parameters not supported');
      if(sameBank&&selector===2)actions.push({kind:'cue-gain-ramp',cueId:target,startMs:time,value,velocity});
      else if(category&&(selector===2||selector===7))
       actions.push({kind:'category-ramp',categoryId:target,startMs:time,parameter:selector===2?'gain':'high-cutoff',value,velocity});
      else throw new Error('ACB action ramp target or parameter not supported');
     }else throw new Error('ACB action command not supported: '+code);
     commands++;waiting=false;
    }
    if(!commands||waiting)throw new Error('ACB action needs a terminal command');
   }
  };
  const choices=(row:UtfRow,key:string,count:number)=>{
   if(!count||count>256)throw new Error('ACB reference count outside supported range');
   const mode=number(row,'Type',0);
   if(mode===0)return Array.from({length:count},(_,i)=>i);
   if(mode!==3&&mode!==4)throw new Error('ACB selection mode not supported: '+mode);
   const values=binary(row,'TrackValues');
   if(values.length!==count*2)throw new Error('Invalid ACB random weights');
   const weights=Array.from({length:count},(_,i)=>values.readUInt16BE(i*2));
   if(allTracks){
    const eligible=weights.flatMap((weight,i)=>weight>0?[i]:[]);
    if(!eligible.length)throw new Error('ACB random selection has no eligible tracks');
    return eligible;
   }
   const last=Object.hasOwn(selection,key)?selection[key]:-1;
   if(mode===4&&last>=0&&last<count&&weights.some((weight,i)=>i!==last&&weight>0))weights[last]=0;
   const sum=weights.reduce((total,n)=>total+n,0);
   if(!sum)throw new Error('ACB random selection has no eligible tracks');
   const roll=random();
   if(!Number.isFinite(roll)||roll<0||roll>=1)throw new Error('Invalid ACB random sample');
   let cumulative=0;
   const selected=weights.findIndex(weight=>(cumulative+=weight)>roll*sum);
   if(mode===4){
    if(!Object.hasOwn(selection,key)&&Object.keys(selection).length>=64)throw new Error('ACB selection state limit');
    selection[key]=selected;
   }
   return [selected];
  };
  const planCue=(id:number):AcbPlan=>{
   integer(id,'ACB cue ID',0xffffffff);
   const cue=this.cues.get(id);
   if(!cue)throw new Error('ACB cue ID missing');
   const controlMaps=number(cue,'NumAisacControlMaps',0);
   if(controlMaps&&(number(cue,'ReferenceType')!==3||controlMaps>64||binary(cue,'AisacControlMap').length!==controlMaps))
    throw new Error('ACB cue control map layout not supported');
   if(cuePath.has(id)||cuePath.size>=8)throw new Error('Cyclic or nested ACB cue limit');
   cuePath.add(id);
   const path=new Set<string>(),waves:AcbWave[]=[],actions:AcbAction[]=[];
   const reference=(type:number,index:number,commands:AcbWave['parameterCommands'],startMs:number,automation:readonly AcbGraph[]=[],categoryId?:number)=>{
    if(--remaining<0||path.size>=16)throw new Error('ACB reference limit');
    const key=type+'_'+index;
    if(path.has(key))throw new Error('Cyclic ACB reference');
    path.add(key);
    try{
     if(type===1){
      if(!allTracks&&waves.length>=32)throw new Error('ACB simultaneous wave limit');
      const wave=this.wave(index,cue,commands,startMs);
      if(categoryId!==undefined)wave.categoryId=categoryId;
      const timeCurves=automation.filter((c):c is AcbAutomation=>!('name' in c));
      const namedCurves=automation.filter(c=>'name' in c);
      if(timeCurves.length)wave.automation=timeCurves;
      if(namedCurves.length)wave.namedControls=namedCurves;
      waves.push(wave);
     }else if(type===2){
      const synth=this.row('SynthTable',index),items=binary(synth,'ReferenceItems'),next=[...commands];
      if(items.length%4)throw new Error('Invalid ACB synth references');
      parameters(synth,'SynthCommandTable',next);
      for(const i of choices(synth,key,items.length/4))reference(items.readUInt16BE(i*4),items.readUInt16BE(i*4+2),next,startMs,automation,categoryId);
     }else if(type===3){
      const sequence=this.row('SequenceTable',index),ids=binary(sequence,'TrackIndex'),count=number(sequence,'NumTracks'),next=[...commands];
      if(ids.length!==2*count||number(sequence,'PlaybackRatio',100)!==100)throw new Error('ACB track layout or playback ratio not supported');
      parameters(sequence,'SeqCommandTable',next);
      const param=next.length>commands.length?next.at(-1):undefined;
      if(param){
       const data=binary(this.row(param.table,param.index),'Command');
       for(const {code,length,at} of eventCommands(data))if(code===65&&length===4&&data.readUInt16BE(at)===0)categoryId=data.readUInt16BE(at+2);
      }
      const curves=this.sequenceAutomation(sequence,startMs,automation,Boolean(controlMaps)&&index===number(cue,'ReferenceIndex'));
      sequenceActions(sequence,startMs,actions);
      if(!count&&!number(sequence,'NumActionTracks',0))throw new Error('ACB sequence has no tracks');
      for(const i of count?choices(sequence,key,count):[]){
       const track=this.row('TrackTable',ids.readUInt16BE(2*i)),trackCommands=[...next];
       parameters(track,'TrackCommandTable',trackCommands);
       if((typeof track.TargetAcbName==='string'&&track.TargetAcbName)||number(track,'TargetType',0))
        throw new Error('ACB external track target not supported');
       const event=this.row(Buffer.isBuffer(this.header.TrackEventTable)?'TrackEventTable':'TrackCommandTable',number(track,'EventIndex'));
       const data=binary(event,'Command');
       let notes=0,trackMs=startMs,waiting=false;
       for(const {code,length,at} of eventCommands(data)){
        if(length!==4)throw new Error('ACB timed/unknown event command not supported');
        if(code===2001){
         // Steam 195301 reads a big-endian interval and subtracts it from the track's time budget.
         const delay=data.readUInt32BE(at);
         trackMs=integer(trackMs+delay,'ACB track time');
         waiting||=delay>0;
        }else if(code===2000){
         reference(data.readUInt16BE(at),data.readUInt16BE(at+2),trackCommands,trackMs,curves,categoryId);
         notes++;
         waiting=false;
        }else throw new Error('ACB timed/unknown event command not supported');
       }
       if(!notes)throw new Error('ACB event has no playable reference');
       if(waiting)throw new Error('ACB trailing track wait not supported');
      }
     }else throw new Error('ACB cue reference type not supported: '+type);
    }finally{path.delete(key);}
   };
   try{
    reference(number(cue,'ReferenceType'),number(cue,'ReferenceIndex'),[],0);
    return {waves,actions};
   }finally{cuePath.delete(id);}
  };
  return {...planCue(cueId),selection};
 }
 private wave(waveformIndex:number,cue:UtfRow,commands:AcbWave['parameterCommands'],startMs:number):AcbWave{
  const wave=this.row('WaveformTable',waveformIndex),streaming=number(wave,'Streaming',0);if(streaming>1)throw new Error('ACB prefetched hybrid wave not supported');
  const waveId=number(wave,streaming?'StreamAwbId':'MemoryAwbId',number(wave,'Id',65535));if(waveId===65535)throw new Error('ACB wave has no AWB ID');if(streaming&&number(wave,'StreamAwbPortNo',0)!==0)throw new Error('ACB multi-port stream not supported');
  const sampleRate=number(wave,'SamplingRate'),numSamples=number(wave,'NumSamples'),channels=number(wave,'NumChannels'),loopFlag=number(wave,'LoopFlag',0);if(!sampleRate||sampleRate>384000||!channels||channels>16)throw new Error('Invalid ACB waveform format');
  const result:AcbWave={waveId,waveformIndex,streaming,loopFlag,numSamples,duration:numSamples/sampleRate,channels,sampleRate,encodeType:number(wave,'EncodeType'),startMs,parameterCommands:commands,parameterSemantics:'preserved-not-applied'};
  if(loopFlag===1)result.loop=false;else if(loopFlag===2){result.loop=true;const extension=number(wave,'ExtensionData',65535);if(extension!==65535){const row=this.row('WaveformExtensionDataTable',extension),start=number(row,'LoopStart'),end=number(row,'LoopEnd');if(start>=end||end>numSamples)throw new Error('Invalid ACB loop samples');result.loopStartSample=start;result.loopEndSample=end;}}
  const duration=number(cue,'Length',0xffffffff);if(duration!==0xffffffff)result.cueDurationMs=duration;return result;
 }
}
export function resolveAcbWave(acb:Buffer,cueId:number):AcbWave{return new AcbWaveResolver(acb).resolve(cueId);}
