import {NATIVE_ENEMY_MOTION_TABLES} from './native-enemy-motion-tables.ts';
import {requestNativeMotion,type NativeMotionChannel} from './native-motion.ts';

/** 0295F0 selects sequence 20 for the ordinary Dance reaction. */
export const NATIVE_DANCE_ACTION_SEQUENCE=Int32Array.of(28,47,0,1,9,0,75);

/** 028540 class aliases, then042EE0/042CF0. Class4's virtual+528 result
 * is supplied by the actual actor, never replaced by a guessed state. */
export function nativeEnemyClass(kind:number){
 if(!Number.isInteger(kind)||kind<0||kind>0xffffffff)throw new Error('Invalid native enemy class');
 if([23,29,30,31,32,33].includes(kind))return 0;
 return ({24:1,25:2,26:4,34:4,27:5,35:5,28:7} as Record<number,number>)[kind]??kind;
}
export function nativeEnemyMotionClip(kind:number,semantic:number,class4Override?:boolean){
 if(!Number.isInteger(semantic)||semantic< -2147483648||semantic>2147483647)throw new Error('Invalid native semantic motion');
 nativeEnemyClass(kind); // validate even when the direct-clip branch is taken
 if(kind===4){if(typeof class4Override!=='boolean')throw new Error('Missing native class4 motion query');if(class4Override)kind=0;}
 // 042EE0 queries the actor first;042CF0 then bypasses the class table.
 if(semantic>=166)return semantic-166;
 const normalized=nativeEnemyClass(kind),key=normalized===16?15:[20,21].includes(normalized)?17:normalized;
 const table=(key===99?undefined:NATIVE_ENEMY_MOTION_TABLES[key])??NATIVE_ENEMY_MOTION_TABLES[-1];
 const entry=table.find(row=>row[0]===semantic);
 if(entry)return entry[1];
 if(key===22)throw new Error('Unrecovered native class22 motion table tail');
 return NATIVE_ENEMY_MOTION_TABLES[99].find(row=>row[0]===semantic)?.[1]??-1;
}

export type NativeAiMotionActor={modelFlags:number;channels:readonly NativeMotionChannel[];hasClip(clip:number):boolean;linked:readonly [NativeAiMotionActor|null,NativeAiMotionActor|null]};
export type NativeAiMotionRequest={semantic:number;channel:number;loop:boolean;reuse:boolean;mergeAllowed:boolean;propagate:boolean};
function channel(actor:NativeAiMotionActor,index:number){const c=actor.channels[index];if(!Number.isInteger(index)||!c)throw new Error('Native AI motion channel missing');return c;}
/** 02BBB0 and022B80, including companions' distinct flags. Actual bank
 * resolution remains the model owner's101DB0/101B90 responsibility. */
export function requestNativeAiMotion(actor:NativeAiMotionActor,request:NativeAiMotionRequest,resolve:(semantic:number)=>number){
 const value=resolve(request.semantic);if(!Number.isInteger(value)||value< -2147483648||value>0xffffffff)throw new Error('Native semantic motion resolver did not return a value');
 const clip=(value<<16)>>16;if(clip<0||!actor.hasClip(clip))return false;
 const c=channel(actor,request.channel);
 if(!request.reuse||c.clip!==clip||(c.flags&0x803)){
  requestNativeMotion(c,clip);
  if(request.propagate){
   if(!request.loop)c.flags|=0x20;if(!request.mergeAllowed)actor.modelFlags|=0x10;
   for(const linked of actor.linked)if(linked&&linked.hasClip(clip)){requestNativeMotion(channel(linked,0),clip);if(!request.mergeAllowed)linked.modelFlags|=0x10;}
  }
 }
 c.flags=request.loop?c.flags&~0x20:c.flags|0x20;
 actor.modelFlags=request.mergeAllowed?actor.modelFlags&~0x10:actor.modelFlags|0x10;
 return true;
}

export type NativeAiSequenceState={words:Int32Array|null;pc:number;lastOpcode:number;delay:number;initialDelay:number;timers:Float32Array;timerIndex:number;variables:Int16Array;propagateMotion:boolean};
export type NativeAiSequenceBackend={
 motion(request:NativeAiMotionRequest):void;motionFlags(channel:number):number;
 setCue?:(slot:number,cue:number)=>void;playCue?:(cue:number)=>void;
 retainCue?:(cue:number)=>void;stopRetainedCue?:()=>void;
 faceTarget?:()=>void;
 stopLocomotion?:()=>void;
 moveFacing?:(mode:number)=>void;
 lockFacing?:()=>void;
 locomotionScale?:(ratio:number)=>void;
 trackTarget?:(source:number,mode:number)=>void;
 setImpulse?:(vector:number)=>void;clearImpulse?:()=>void;ascending?:()=>boolean;enableBounce?:()=>void;
 landed?:()=>boolean;noFloor?:()=>boolean;refreshGround?:()=>void;
 setBodyPassThrough?:(value:boolean)=>void;setDirectImpulse?:(value:boolean)=>void;
 impactReached?:()=>boolean;prepareLandingFloor?:()=>void;preserveImpulse?:()=>void;
 setActionFlag?:(bit:number)=>void;
 suppressAutomaticActions?:()=>void;
 startEffect?:(id:number,slot:number,bone:number)=>void;hideModel?:()=>void;
 attachModel?:(id:number,slot:number,bank:number,bone:number)=>void;
 animateModel?:(clip:number,slot:number,reuse:boolean)=>void;
 releaseModel?:(slot:number)=>void;
};
/** Recovered02BFE0 clock, motion opcodes26..31, waits8..11, yield2 and
 * terminators0/75. This executes native command WORDS, separately from LIN.
 * Unrecovered movement/attack opcodes stop before consumption. No chase AI,
 * substituted hit test, render-frame clock or absent actor is fabricated. */
export function updateNativeAiSequence(s:NativeAiSequenceState,backend:NativeAiSequenceBackend,normalizedDelta:number){
 if(!s.words||s.lastOpcode===75)return true;
 if(!Number.isInteger(s.pc)||s.pc<0||s.timers.length!==8||s.variables.length!==8||!Number.isInteger(s.delay)||typeof s.propagateMotion!=='boolean'||!Number.isFinite(normalizedDelta)||normalizedDelta<0)throw new Error('Explicit native AI sequence state required');
 if(s.delay===-1)return false;if(s.delay>0){s.delay--;return false;}
 const f=Math.fround;for(let i=0;i<8;i++)if(s.timers[i]>0)s.timers[i]=Math.max(0,f(s.timers[i]-f(f(normalizedDelta)*f(.5))));
 const word=(at:number)=>{if(at<0||at>=s.words!.length)throw new Error('Native AI sequence outside source');return s.words![at];};
 const variable=(at:number)=>{const i=word(at);if(i<0||i>=8)throw new Error('Native AI variable outside source');return s.variables[i];};
 // Bounded-source protection, not a native game scheduling budget.
 for(let n=0;n<=s.words.length;n++){
  const pc=s.pc,op=word(pc);
  if(op===0||op===75){s.pc++;s.lastOpcode=75;return true;}
  if(op===2){s.pc++;s.lastOpcode=op;return false;}
  if(op===8||op===9){let delay=op===8?word(pc+1):variable(pc+1);if(delay>0)delay=(2*delay)|0;s.delay=s.initialDelay=delay;s.pc+=2;s.lastOpcode=op;return false;}
  if(op===10){if(!Number.isInteger(s.timerIndex)||s.timerIndex<0||s.timerIndex>=8)throw new Error('Native AI timer index invalid');if(s.timers[s.timerIndex]>0){s.lastOpcode=op;return false;}s.pc++;continue;}
  if(op===11){const flags=backend.motionFlags(word(pc+1));if(!Number.isInteger(flags))throw new Error('Native AI motion flags missing');if(!(flags&0x801)&&((flags&0x20)||!(flags&2))){s.lastOpcode=op;return false;}s.pc+=2;continue;}
  if(op===18){if(!backend.stopLocomotion)throw Error('Native02BCD0 AI stop owner unavailable');backend.stopLocomotion();s.pc++;continue;}
  if(op===19){if(!backend.faceTarget)throw Error('Native02BCD0 AI facing owner unavailable');backend.faceTarget();s.pc++;continue;}
  if(op===21){if(!backend.moveFacing)throw Error('Native02BCA0 AI facing movement owner unavailable');backend.moveFacing(word(pc+1));s.pc+=2;continue;}
  if(op===24){if(!backend.playCue)throw Error('Native 041380 AI audio owner unavailable');backend.playCue(word(pc+1));s.pc+=2;continue;}
  if(op===25){if(!backend.setCue)throw Error('Native02BEC0 AI cue owner unavailable');backend.setCue(word(pc+1),word(pc+2));s.pc+=3;continue;}
  if(op>=26&&op<=31){const semantic=op===28||op===29?word(pc+1):variable(pc+1),part=word(pc+2),flags=word(pc+3);
   backend.motion({semantic,channel:part,loop:!!(flags&1),reuse:!!(op&1),mergeAllowed:!(flags&2),propagate:s.propagateMotion});s.pc+=4;continue;
  }
  if(op===34){if(!backend.trackTarget)throw Error('Native02BAB0 AI tracking owner unavailable');backend.trackTarget(word(pc+1),word(pc+2));s.pc+=3;continue;}
  if(op===44){if(!backend.setImpulse)throw Error('Native 02A9D0 AI impulse owner unavailable');backend.setImpulse(word(pc+1));s.pc+=2;continue;}
  if(op===45){if(!backend.clearImpulse)throw Error('Native02AA60 AI impulse owner unavailable');backend.clearImpulse();s.pc++;continue;}
  if(op===46){if(!backend.lockFacing)throw Error('Native02AA70 AI facing lock owner unavailable');backend.lockFacing();s.pc++;continue;}
  if(op===47){if(!backend.ascending)throw Error('Native02BFE0 AI vertical velocity owner unavailable');if(backend.ascending()){s.lastOpcode=op;return false;}s.pc++;continue;}
  if(op===48){
   if(!backend.impactReached||!backend.stopRetainedCue)throw Error('Native02BFE0 AI impact owner unavailable');
   if(!backend.impactReached()){s.lastOpcode=op;return false;}
   backend.stopRetainedCue();s.pc++;continue;
  }
  if(op===49){if(!backend.landed)throw Error('Native 02BFE0 AI landing owner unavailable');if(!backend.landed()){s.lastOpcode=op;return false;}s.pc++;continue;}
  if(op===50){if(!backend.noFloor)throw Error('Native02BFE0 AI floor probe unavailable');if(backend.noFloor()){s.lastOpcode=op;return false;}s.pc++;continue;}
  if(op===51){if(!backend.enableBounce)throw Error('Native 02BF30 AI bounce owner unavailable');backend.enableBounce();s.pc++;continue;}
  if(op===52){if(!backend.refreshGround)throw Error('Native02C89A AI ground owner unavailable');backend.refreshGround();s.pc++;continue;}
  if(op===53||op===54){if(!backend.setBodyPassThrough)throw Error('Native02BFE0 AI body owner unavailable');backend.setBodyPassThrough(op===54);s.pc++;continue;}
  if(op===55){if(!backend.prepareLandingFloor)throw Error('Native02BF70 AI landing floor owner unavailable');backend.prepareLandingFloor();s.pc++;continue;}
  if(op===56||op===57){if(!backend.setDirectImpulse)throw Error('Native02BF80/02BF90 AI impulse mode unavailable');backend.setDirectImpulse(op===56);s.pc++;continue;}
  if(op===59){if(!backend.startEffect)throw Error('Native02BAD0 AI effect owner unavailable');backend.startEffect(word(pc+1),word(pc+2),word(pc+3));s.pc+=4;continue;}
  if(op===61){if(!backend.attachModel)throw Error('Native02BCE0 AI model owner unavailable');backend.attachModel(word(pc+1),word(pc+2),word(pc+3),word(pc+4));s.pc+=5;continue;}
  if(op===62){if(!backend.animateModel)throw Error('Native02BE10 AI model motion owner unavailable');backend.animateModel(word(pc+1),word(pc+2),word(pc+3)===1);s.pc+=4;continue;}
  if(op===63){if(!backend.releaseModel)throw Error('Native02AA20 AI model release owner unavailable');backend.releaseModel(word(pc+1));s.pc+=2;continue;}
  if(op===64){if(!backend.hideModel)throw Error('Native02CB63 AI visibility owner unavailable');backend.hideModel();s.pc++;continue;}
  if(op===65){if(!backend.suppressAutomaticActions)throw Error('Native02BFE0 AI action selection owner unavailable');backend.suppressAutomaticActions();s.pc++;continue;}
  if(op===68){if(!backend.preserveImpulse)throw Error('Native02CB90 AI momentum owner unavailable');backend.preserveImpulse();s.pc++;continue;}
  if(op===69){if(!backend.locomotionScale)throw Error('Native02AA70 AI speed multiplier owner unavailable');backend.locomotionScale(word(pc+1)/100);s.pc+=2;continue;}
  if(op===70){if(!backend.setActionFlag)throw Error('Native02CC06 AI action flags owner unavailable');backend.setActionFlag(word(pc+1));s.pc+=2;continue;}
  if(op===73){if(!backend.retainCue)throw Error('Native02BFE0 retained cue owner unavailable');backend.retainCue(word(pc+1));s.pc+=2;continue;}
  if(op===74){if(!backend.stopRetainedCue)throw Error('Native02BFE0 retained cue owner unavailable');backend.stopRetainedCue();s.pc++;continue;}
  throw new Error('Native AI sequence opcode not recovered: '+op+' at word '+pc);
 }
 throw new Error('Native AI sequence failed to yield within bounded source');
}
