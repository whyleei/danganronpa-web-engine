import {NATIVE_TENTACLE_SPRITES,NativeTentaclePresentation,NativeTentacleView,type NativeTentacleInput} from './native-tentacle.ts';
import type {NativeTentacleAttacks,NativeTentacleRandom} from './native-tentacle-attacks.ts';
import {NativeTentacleResult,type NativeTentacleResultBindings} from './native-tentacle-result.ts';
import type {NativeUiQuadWork,NativeUiResources} from './native-ui-resource.ts';
import type {NativeWorldClock} from './native-world-loop.ts';
import type {LinInstruction} from '../formats/lin.ts';
import type {NativeModeQueue} from './native-mode-queue.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {NativeGameState} from './native-game-state.ts';

/** 09FC2F snapshots the active LIN tuple before requesting submode 2. */
export function requestNativeTentacleMode(command:LinInstruction,contexts:NativeScriptContexts,
 game:NativeGameState,queue:NativeModeQueue){
 if(command.opcode!==0x7030||command.operands[0]!==0||command.operands[1]!==0x31)return undefined;
 if(queue.pending||queue.error||contexts.host.depth>=8)throw Error('Steam 09FC2F tentacle entry unavailable');
 game.setScriptCoordinates(contexts.coordinates);
 queue.request(1,2,134);
 return {yield:true};
}

const scriptedCues=[438,439,440,441] as const;
const ambientCues=[439,443,444,445,446,440,442] as const;
type CueHandle={playing():boolean;stop():void};
type ModeBindings<T>=NativeTentacleResultBindings&{
 clock():Readonly<NativeWorldClock>;
 input():NativeTentacleInput;
 device():NativeTentacleInput['device'];
 heartAtlas():0|1;
 random:NativeTentacleRandom;
 startCue(id:number):CueHandle;
 startBgm(id:number):void;
 submit(work:NativeUiQuadWork<T>[],clock:Readonly<NativeWorldClock>,dialogue:boolean):void;
};

/** 0879B0 replaces its own cue and applies three-selection ambient cooldowns. */
class TentacleCues {
 private readonly random:NativeTentacleRandom;
 private readonly play:(id:number)=>CueHandle;
 private readonly cooldowns=ambientCues.map(()=>0);
 private timer:number;
 private handle?:CueHandle;

 constructor(random:NativeTentacleRandom,play:(id:number)=>CueHandle){
  this.random=random;
  this.play=play;
  this.timer=32*(random.inclusive(0,120)+60);
 }

 scripted(index:0|1|2|3){this.handle?.stop();this.handle=this.play(scriptedCues[index]);}

 ambient(elapsed:number,delta:number){
  if((elapsed>=61440&&elapsed<=78720)||elapsed>=109440||this.handle?.playing())return;
  if(this.timer){this.timer=Math.max(0,this.timer-delta);return;}
  const eligible:number[]=[];
  for(const [i,remaining] of this.cooldowns.entries()){
   if(remaining<=0)eligible.push(i);
   else this.cooldowns[i]--;
  }
  const index=eligible[this.random.inclusive(0,eligible.length-1)];
  this.cooldowns[index]=3;
  this.timer=32*(this.random.inclusive(0,120)+120);
  this.handle=this.play(ambientCues[index]);
 }

 dispose(){this.handle?.stop();this.handle=undefined;}
}

/** 08ADD0/087CB0. Presentation position is sampled independently of the world. */
class TentacleCutIn {
 private phase:0|1|2|3=0;
 private elapsed=0;
 private voiceStage=0;
 private x=0;
 private readonly width=NATIVE_TENTACLE_SPRITES[15][1];
 get offset(){return this.phase?this.x:null;}

 start(){this.phase=1;this.elapsed=0;this.x=this.width;}

 advance(delta:number,cues:TentacleCues,random:NativeTentacleRandom){
  if(!this.phase)return;
  this.elapsed+=delta;
  const f=Math.fround;
  if(this.phase===1){
   if(this.voiceStage===0){cues.scripted(0);this.voiceStage=1;}
   else if(this.voiceStage===2){random.inclusive(0,2);cues.scripted(3);this.voiceStage=3;}
   if(this.elapsed>=480){this.phase=2;this.elapsed=0;}
   else{
    const fraction=f(1-f(this.elapsed/480));
    this.x=Math.trunc(f(f(fraction*fraction)*this.width));
   }
  }else if(this.phase===2){
   this.x=0;
   if(this.elapsed>=3840){this.phase=3;this.elapsed=0;}
  }else if(this.elapsed>=960){
   this.x=this.width;
   this.phase=0;
   this.elapsed=0;
   if(this.voiceStage===1){cues.scripted(1);this.voiceStage=2;}
  }else{
   const fraction=f(this.elapsed/960);
   this.x=Math.trunc(f(f(fraction*fraction)*this.width));
  }
 }
}

/** 075390 callback contract. The common mode queue remains the phase scheduler. */
export class NativeTentacleMode<T> {
 private readonly ui:NativeUiResources<T>;
 private readonly params:Uint8Array;
 private readonly b:ModeBindings<T>;
 private readonly abort=new AbortController();
 private readonly view=new NativeTentacleView();
 private readonly cutIn=new TentacleCutIn();
 private display?:NativeTentaclePresentation<T>;
 private attacks?:NativeTentacleAttacks;
 private result?:NativeTentacleResult<T>;
 private cues?:TentacleCues;
 private elapsed=0;
 private outcome:0|1|2=0;

 constructor(ui:NativeUiResources<T>,params:Uint8Array,bindings:ModeBindings<T>){this.ui=ui;this.params=params;this.b=bindings;}

 settled(){return this.result?.settled();}

 phase(phase:number){
  if(phase===0)return this.prepare();
  if(phase===2)this.requireDisplay().enter(this.b.device(),this.b.startBgm);
  if(phase===3)this.update();
  if(phase===5)this.submit();
  if(phase===6)this.dispose();
 }

 private async prepare(){
  if(this.display)throw Error('Steam tentacle mode already prepared');
  const display=await NativeTentaclePresentation.prepare(this.ui,this.params,this.b.heartAtlas(),this.abort.signal);
  if(this.abort.signal.aborted){display.dispose();this.abort.signal.throwIfAborted();}
  this.display=display;
  this.attacks=display.createAttacks(this.b.random);
  this.cues=new TentacleCues(this.b.random,this.b.startCue);
  this.result=new NativeTentacleResult(display,this.b);
 }

 private requireDisplay(){if(!this.display)throw Error('Steam tentacle mode has no presentation owner');return this.display;}

 private update(){
  const display=this.requireDisplay(),result=this.result!,attacks=this.attacks!,cues=this.cues!;
  const b=this.b,clock=b.clock(),input=b.input(),delta=clock.integerDelta,view=this.view;
  const consumePressure=(_:number,delta:number,result:0|1|2)=>display.applyPressure(delta,result);
  if(this.outcome){
   result.advance(this.outcome,delta,!!(input.held&0x200000),view);
   if(result.stage===-1)return;
   // 0892B0 finishes with a pan and attack pass before 08AB60's regular pass.
   view.update(input,clock,false,b.cue);
   attacks.advance(clock,view.page,view.scroll,[],consumePressure,()=>this.cutIn.start());
  }
  const {taps}=view.update(input,clock,!this.outcome,b.cue);
  if(!this.outcome)cues.ambient(this.elapsed+delta,delta);
  const attack=attacks.advance(clock,view.page,view.scroll,taps,consumePressure,()=>this.cutIn.start());
  this.outcome=attack.outcome;
  this.elapsed=attack.elapsed;
  display.updateWarnings(view,attack.pressure,clock);
  this.cutIn.advance(delta,cues,b.random);
  if(!this.outcome)display.updatePadAim(view,attacks,input,b.cue);
  const contactCue=attacks.contactCue();
  if(contactCue!==null)b.cue(contactCue);
 }

 private submit(){
  const display=this.requireDisplay(),result=this.result!;
  if(result.stage===-1)return;
  const clock=this.b.clock(),dialogue=result.failureDialogue;
  this.b.submit(display.phase5(this.view,this.attacks!,clock,dialogue,this.cutIn.offset),clock,dialogue);
 }

 dispose(){this.abort.abort();this.result?.dispose();this.cues?.dispose();this.display?.dispose();}
}
