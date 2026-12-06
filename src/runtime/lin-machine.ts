import { decodeLinInstructionAt, type LinFile, type LinInstruction } from '../formats/lin.ts';
import { copyBootState, resetBootModeZero,selectNativePlayerModel,writeNativeChaser, type NativeBootState } from './boot-state.ts';
import {NATIVE_SCRIPT_DIALOGUE_FLAG,writeNativeScriptFlag,writeNativeScriptWork,type NativeScriptGlobals} from './native-script-globals.ts';
import {nativeConditionalNext,type NativeLinScanState} from './native-lin-scan.ts';

export type LinEvent =
  | { kind: 'continue'; offset: number; opcode: number }
  | { kind: 'movie'; offset: number; movieId: number; mode: number }
  | { kind: 'boundary'; offset: number }
  | { kind: 'yield'; offset: number; reason: 'boot-reset' | 'host-command' | 'context-switch' | 'context-return' | 'native-command' | 'script-delay' | 'script-fade' | 'mode-transition' }
  | { kind: 'transition'; offset: number; ids: [number, number, number] }
  | { kind: 'call'; offset:number;ids:[number,number,number] }
  | { kind: 'return'; offset:number }
  | { kind: 'teardown'; offset:number }
  | { kind: 'blocked'; offset: number; opcode?: number; reason: string };
export type LinHost = { execute(instruction: LinInstruction, machine: LinMachine): { nextOffset?: number; yield: boolean; teardown?:true } | undefined; suspended?():boolean; readFlag?(id: number): number | undefined;pushBorrowedContext?(resume:number,entry:number):void;popBorrowedContext?():void;resetContexts?():void;teardown?():void|Promise<void> };
type BorrowedWrapper={enter:()=>void;leave:()=>void;phase:'enter'|'body'|'leave'};
type BorrowedFrame={returnOffset:number;wrapper?:BorrowedWrapper};
export type LinInitialState = { work: Int32Array; flags: Uint32Array; chaserSlots?: Uint16Array; nativeBoot?: NativeBootState; nativeGlobals?:NativeScriptGlobals;stateOwnership?:'copy'|'shared';scriptHost?: boolean; host?: LinHost; entryOffset?:number };
const be16 = (bytes: Uint8Array, p = 0) => bytes[p] * 256 + bytes[p + 1];

/** Partial native-backed execution core. Unknown effects stop before state/PC changes.
 * Persistent game state must be supplied by the caller; zeroes are not a claim
 * about the original new-game state. Movie/dialog/camera host integration is separate.
 */
export class LinMachine {
  readonly file: LinFile;
  readonly work: Int32Array;
  readonly flags: Uint32Array;
  readonly chaserSlots?: Uint16Array;
  readonly nativeBoot?: NativeBootState;
  readonly nativeGlobals?:NativeScriptGlobals;
  #pc: number;
  #pending?: LinEvent;
  #movieNext?: number;
  #callNext?:number;
  #scriptHost: boolean;
  #host?: LinHost;
  #conditionalState:Pick<NativeLinScanState,'work'|'flags'|'nativeGlobals'|'readFlag'>;
  #borrowedReturns:BorrowedFrame[]=[];
  constructor(file: LinFile, initial: LinInitialState) {
    this.#scriptHost = initial.scriptHost === true;
    this.#host = initial.host;
    if (!(initial.work instanceof Int32Array) || initial.work.length !== 48 || !(initial.flags instanceof Uint32Array) || initial.flags.length !== 64) throw new Error('Explicit state requires 48 int32 work values and 2048 flag bits');
    if (initial.chaserSlots !== undefined && (!(initial.chaserSlots instanceof Uint16Array) || initial.chaserSlots.length !== 2)) throw new Error('Chaser state requires exactly two uint16 slots');
    if(initial.stateOwnership!==undefined&&!['copy','shared'].includes(initial.stateOwnership))throw Error('Invalid LIN state ownership');const shared=initial.stateOwnership==='shared';
    this.file = file; this.work = shared?initial.work:initial.work.slice(); this.flags = shared?initial.flags:initial.flags.slice(); this.#pc = initial.entryOffset??file.bytecodeOffset;
    if(initial.entryOffset!==undefined)decodeLinInstructionAt(file,this.#pc);
    this.chaserSlots = shared?initial.chaserSlots:initial.chaserSlots?.slice();
    if(initial.nativeBoot)copyBootState(initial.nativeBoot);
    this.nativeBoot = initial.nativeBoot === undefined ? undefined : shared?initial.nativeBoot:copyBootState(initial.nativeBoot);
    this.nativeGlobals=initial.nativeGlobals;
    this.#conditionalState={work:this.work,flags:this.flags,nativeGlobals:this.nativeGlobals,readFlag:id=>this.#host?.readFlag?.(id)};
  }
  get pc() { return this.#pc; }
  get contextDepth() { return 1+this.#borrowedReturns.length; }
  get pending() { return this.#pending; }
  /** AEEB0 restores the line with a forced reveal and dispatches again
   * from the first command following its original 7001. */
  resumeProfileLine(offset:number) {
    const line=decodeLinInstructionAt(this.file,offset);
    if(this.#pending||line.opcode!==0x7001||this.#pc<line.nextOffset)throw Error('Native AEEB0 profile line is no longer resumable');
    this.#pc=line.nextOffset;
  }
  /** A7DD0/AFA80 and A6840 share the active script and resource slots.
   * A pending native terminal wait may be interrupted; active I/O may not. */
  enterBorrowed(entryOffset:number,wrapper?:Pick<BorrowedWrapper,'enter'|'leave'>):()=>boolean {
    if(this.#pending&&this.#pending.kind!=='boundary')throw new Error('Script is not interruptible');
    let at=this.file.bytecodeOffset,found=false;
    while(at<this.file.bytecodeEnd){if(at===entryOffset){found=true;break;}at=decodeLinInstructionAt(this.file,at).nextOffset;}
    if(!found)throw new Error('Event entry is not a LIN command boundary');
    const child=this.#borrow(this.#pc,entryOffset);this.#pending=undefined;this.#pc=child;
    const frame=this.#borrowedReturns.at(-1)!;
    if(wrapper)frame.wrapper={...wrapper,phase:'enter'};
    return ()=>this.#borrowedReturns.includes(frame);
  }
  #block(reason: string, opcode?: number): LinEvent {
    return this.#pending = { kind: 'blocked', offset: this.#pc, opcode, reason };
  }
  #workIndex(index: number) {
    if (index < 0 || index >= this.work.length) throw new Error('Work index outside supported state');
  }
  #flagId(id: number) { if (id >= this.flags.length * 32) throw new Error('Flag ID outside supported state'); }
  labelOffset(id: number): number {
    let pc = this.file.bytecodeOffset;
    for (let n = 0; pc < this.file.bytecodeEnd && n < 100000; n++) {
      const instruction = decodeLinInstructionAt(this.file, pc);
      if (instruction.opcode === 0x7018 && be16(instruction.operands) === id) return instruction.nextOffset;
      pc = instruction.nextOffset;
    }
    throw new Error('Label missing or scan limit reached');
  }
  #switch(index:number,pc:number):number {
    this.#workIndex(index);
    // A03A0: a following 701B points to the end label. Search only
    // framed 7037 cases before that label; FFFF is the default case.
    const jump=decodeLinInstructionAt(this.file,pc);
    if(jump.opcode!==0x701b)throw new Error('Switch requires end-label jump');
    const end=this.labelOffset(be16(jump.operands));let fallback=end;
    if(end<=jump.nextOffset)throw new Error('Invalid switch end label');
    for(let at=jump.nextOffset,n=0;at<end&&n<100000;n++){
      const c=decodeLinInstructionAt(this.file,at);
      if(c.opcode===0x7037){const id=be16(c.operands);if(id===this.work[index])return this.#borrow(end,c.nextOffset);if(id===65535)fallback=c.nextOffset;}
      at=c.nextOffset;
    }
    return fallback===end?end:this.#borrow(end,fallback);
  }
  #borrow(parentReturn:number,childEntry:number){if(this.#borrowedReturns.length>=7)throw new Error('Native script context stack overflow');this.#host?.pushBorrowedContext?.(parentReturn,childEntry);this.#borrowedReturns.push({returnOffset:parentReturn});return childEntry;}
  #returnBorrowed(){this.#host?.popBorrowedContext?.();this.#pc=this.#borrowedReturns.pop()!.returnOffset;}
  step(): LinEvent {
    if (this.#pending) return this.#pending;
    const wrapper=this.#borrowedReturns.at(-1)?.wrapper;
    if(wrapper&&wrapper.phase!=='body'){
      const offset=this.#pc;
      try{
        if(wrapper.phase==='enter'){wrapper.enter();wrapper.phase='body';}
        else{wrapper.leave();this.#returnBorrowed();}
      }catch(error){return this.#block((error as Error).message);}
      return {kind:'yield',offset,reason:'context-return'};
    }
    let instruction: LinInstruction;
    try { instruction = decodeLinInstructionAt(this.file, this.#pc); }
    catch (error) { return this.#block((error as Error).message); }
    const { opcode, operands: p, offset } = instruction;
    let next = instruction.nextOffset;
    try {
      const effect = this.#host?.execute(instruction, this);
      if (effect) {
        if(effect.teardown){
          if(!this.#scriptHost||!this.#host?.teardown)throw Error('Native A3130 LIN teardown owner unavailable');
          return this.#pending={kind:'teardown',offset};
        }
        const target = effect.nextOffset ?? next;
        if (!Number.isSafeInteger(target) || target < this.file.bytecodeOffset || target > this.file.bytecodeEnd) throw new Error('Invalid host command PC');
        this.#pc = target;
        return effect.yield ? { kind: 'yield', offset, reason: 'host-command' } : { kind: 'continue', offset, opcode };
      }
      switch (opcode) {
        case 0x7000: case 0x7002: case 0x7003: case 0x7023:
        case 0x7018: // native generic payload skip at 0x14009DA60
        case 0x7024: case 0x7034: case 0x7035: // A0F70: neither7032 nor7033 ->return0, zero payload
        case 0x7037: case 0x7038: case 0x7039: case 0x704f:
          break;
        case 0x7017: {
          const id = be16(p); this.#flagId(id);
          writeNativeScriptFlag(this.flags,id,p[2],this.nativeGlobals);
          break;
        }
        case 0x701a: {
          const index = p[0], operation = p[1], operand = be16(p, 2); this.#workIndex(index);
          if(writeNativeScriptWork(this.work,index,operation,operand,this.nativeGlobals)){this.#pc=next;return {kind:'yield',offset,reason:'native-command'};}break;
        }
        case 0x701b: next = this.labelOffset(be16(p)); break;
        case 0x7036: this.#pc=this.#switch(be16(p),next);return {kind:'yield',offset,reason:'context-switch'};
        case 0x7030: {
          const selector=be16(p),value=be16(p,2);
          if(selector===0x50)break; // 09F639 jump table points to the native leaf return.
          if(selector===0x32){
            const g=this.nativeGlobals;
            if(!g)throw Error('Native selector32 script globals required');
            g.scriptFlags=((g.scriptFlags&~NATIVE_SCRIPT_DIALOGUE_FLAG)|(value?NATIVE_SCRIPT_DIALOGUE_FLAG:0))>>>0;
            break;
          }
          if(selector===0x6){
            const g=this.nativeGlobals;
            if(!g||value&&!this.nativeBoot)throw Error('Native selector06 script and boot owners required');
            if(value)this.nativeBoot!.auxiliaryByte=be16(p,4)&255;
            g.scriptFlags=(value?g.scriptFlags|0x8000:g.scriptFlags&~0x8000)>>>0;
            break;
          }
          if(selector===0x1f){
            if(!this.nativeBoot)throw Error('Native selector1F player save owner required');
            selectNativePlayerModel(this.nativeBoot,value);
            break;
          }
          if(selector===0x49){if(!this.nativeGlobals)throw Error('Native selector49 script globals required');this.nativeGlobals.scriptFlags=(value?this.nativeGlobals.scriptFlags&~0x1000:this.nativeGlobals.scriptFlags|0x1000)>>>0;break;}
          if(selector===0x20||selector===0x2f){
            const owner=this.nativeGlobals?.gameFlags,bit=selector===0x20?4:2;
            if(!owner||!Number.isInteger(owner.flags)||owner.flags<0||owner.flags>0xffffffff)throw Error('Native selector save flag owner required');
            owner.flags=(value?owner.flags|bit:owner.flags&~bit)>>>0;
            break;
          }
          if (be16(p) === 0x2e) {
            if (be16(p, 2) !== 0) throw new Error('Only native reset mode0 is supported');
            if (!this.nativeBoot || !this.chaserSlots) throw new Error('Explicit native boot and chaser state required');
            resetBootModeZero(this.nativeBoot, this.work, this.chaserSlots);
            this.#pc = next;
            // Original handler returns1; continue only in a subsequent update.
            return { kind: 'yield', offset, reason: 'boot-reset' };
          }
          if (be16(p) !== 0x19) throw new Error('Extended selector has unimplemented game effects');
          if (!this.chaserSlots) throw new Error('Explicit chaser state is required for selector 0x19');
          const character = be16(p, 2), enabled = be16(p, 4), side = be16(p, 6);
          writeNativeChaser(this.chaserSlots,character,enabled,side);
          break;
        }
        case 0x7021:
          if (p[2] !== 1) throw new Error('Context/cache transition host is not implemented for this mode');
          // Native 0x14009E3D0 branches only for modes0/2; boot mode1 returns0.
          break;
        case 0x7032: case 0x7033:next=nativeConditionalNext(this.file,instruction,this.#conditionalState);break;
        case 0x700e:
          if (!this.#scriptHost) throw new Error('Script transition requires a session host');
          return this.#pending = { kind: 'transition', offset, ids: [be16(p), be16(p, 2), be16(p, 4)] };
        case 0x7010:
          if(!this.#scriptHost)throw new Error('Script call requires a session host');
          this.#callNext=next;return this.#pending={kind:'call',offset,ids:[be16(p),be16(p,2),be16(p,4)]};
        case 0x7011:
          if(this.#borrowedReturns.length){if(wrapper)wrapper.phase='leave';else this.#returnBorrowed();return {kind:'yield',offset,reason:'context-return'};}
          if(!this.#scriptHost)throw new Error('Context return requires a session host');
          return this.#pending={kind:'return',offset};
        case 0x7005:
          if (p[2] === 2) throw new Error('Native 09C160 mode 2 requires the shared movie presentation owner');
          this.#movieNext = next;
          return this.#pending = { kind: 'movie', offset, movieId: be16(p), mode: p[2] };
        case 0x702a:this.#pc=next;return {kind:'yield',offset,reason:'native-command'};
        case 0x7025:if(this.nativeGlobals)this.nativeGlobals.scriptFlags=(this.nativeGlobals.scriptFlags|0x2000)>>>0;return this.#pending = { kind: 'boundary', offset };
        default: return this.#block('Native game effects are not implemented for this opcode', opcode);
      }
    } catch (error) { return this.#block((error as Error).message, opcode); }
    this.#pc = next;
    return { kind: 'continue', offset, opcode };
  }
  /** The host reports real playback completion or a permitted skip. */
  completeMovie(offset: number): void {
    if (this.#pending?.kind !== 'movie' || this.#pending.offset !== offset || this.#movieNext === undefined) throw new Error('No matching movie is awaiting completion');
    this.#pc = this.#movieNext; this.#movieNext = undefined; this.#pending = undefined;
  }
  completeCall(offset:number):void {if(this.#pending?.kind!=='call'||this.#pending.offset!==offset||this.#callNext===undefined)throw new Error('No matching script call');this.#pc=this.#callNext;this.#callNext=undefined;this.#pending=undefined;}
  run(maxSteps = 1024): { steps: number; event: LinEvent } {
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1 || maxSteps > 100000) throw new Error('Invalid instruction budget');
    let event: LinEvent = { kind: 'continue', offset: this.#pc, opcode: 0 };
    for (let i = 0; i < maxSteps; i++) { event = this.step(); if (event.kind !== 'continue') return { steps: i + 1, event }; }
    return { steps: maxSteps, event };
  }
}
