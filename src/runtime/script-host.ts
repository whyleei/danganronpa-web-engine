import { loadedLin, type LinFile,type LinSource } from '../formats/lin.ts';
import { LinMachine, type LinInitialState, type LinEvent } from './lin-machine.ts';
import {consumeNativeScriptDelay,nativeScriptFadeBlocked,type NativeScriptGlobals} from './native-script-globals.ts';
import type {NativeScriptContexts} from './native-script-context.ts';
import type {WorldTrigger} from './world-interaction.ts';

// Storage projection of Steam common700E/A5DC0. Addresses name recovered fields,
// not executable pointers. Port resources stay in sidecars, never in native pointers.
const BASE = 0x760750, END = 0x7b9840, CONTEXT = 0x760760, STRIDE = 0xc90;
export const SCRIPT_GLOBAL_BYTES = END - BASE;
export type ScriptContainer = { capacity: number; count: number; cursor: bigint; slots: Uint8Array; records: Uint8Array };
export type ScriptHostState = {
  globals: Uint8Array; pool: Uint32Array; poolIndices: [number, number, number, number, number];
  ownerFlags: Uint8Array; ownerWord: number; containers: [ScriptContainer, ScriptContainer];
  singleton: null; worldConfig: number; afterReplacement?:()=>void;
};
export function scriptName(ids: readonly number[]): string {
  if (ids.length !== 3 || ids.some(n => !Number.isInteger(n) || n < 0 || n > 65535)) throw new Error('Invalid script coordinates');
  return `e${String(ids[0]).padStart(2, '0')}_${String(ids[1]).padStart(3, '0')}_${String(ids[2]).padStart(3, '0')}.lin`;
}

/** First common route: owned LIN contexts with no pending I/O/native objects.
 * Live objects and special context modes are rejected before any mutation.
 * State is explicitly caller-owned; zeroes are not a recovered native new game.
 */
export class ScriptTransitionHost {
  readonly state: ScriptHostState;
  private view: DataView;
  private contextOwner?:object;
  private assertEmptyContextOwner?:()=>void;
  private rootUiEffects?:()=>void;
  bindRootUiEffects(apply:()=>void){if(this.rootUiEffects)throw Error('Native root UI effects already bound');this.rootUiEffects=apply;}
  constructor(state: ScriptHostState) {
    if (!(state.globals instanceof Uint8Array) || state.globals.length !== SCRIPT_GLOBAL_BYTES) throw new Error('Invalid script global projection');
    this.state = state; this.view = new DataView(state.globals.buffer, state.globals.byteOffset, state.globals.byteLength);
    this.validate();
  }
  private u8(a: number, v?: number): number { if (v !== undefined) this.view.setUint8(a - BASE, v); return this.view.getUint8(a - BASE); }
  private u16(a: number, v?: number): number { if (v !== undefined) this.view.setUint16(a - BASE, v, true); return this.view.getUint16(a - BASE, true); }
  private u32(a: number, v?: number): number { if (v !== undefined) this.view.setUint32(a - BASE, v, true); return this.view.getUint32(a - BASE, true); }
  private zero(a: number, size: number) { this.state.globals.fill(0, a - BASE, a - BASE + size); }
  get depth() { return this.u8(0x760751); }
  /** Pointer sidecars must not be erased by the legacy empty-resource path. */
  bindContextOwner(owner:object,assertEmpty:()=>void){if(this.contextOwner&&this.contextOwner!==owner)throw Error('Native script context owner already bound');this.contextOwner=owner;this.assertEmptyContextOwner=assertEmpty;}
  get coordinates():[number,number,number]{if(this.depth>=8)throw Error('Native script has no active context');const a=CONTEXT+this.depth*STRIDE;return [this.u16(a),this.u16(a+2),this.u16(a+4)];}
  /** Scalar accessors over the SAME script globals changed by commit(). */
  bindGlobals(owners:Omit<NativeScriptGlobals,'scriptFlags'|'textSpeed'|'textDelay'|'resourceLoaded'|'scanLimit'>):NativeScriptGlobals {
    const host=this;return {...owners,get scriptFlags(){return host.u32(0x76075c);},set scriptFlags(n:number){host.u32(0x76075c,n);},get textSpeed(){return host.u32(0x767094);},set textSpeed(n:number){host.u32(0x767094,n);},get textDelay(){return host.view.getInt16(0x767098-BASE,true);},set textDelay(n:number){host.view.setInt16(0x767098-BASE,n,true);},get resourceLoaded(){return host.u8(0x769d08);},set resourceLoaded(n:number){host.u8(0x769d08,n);},get scanLimit(){return host.u8(0x76a188);},set scanLimit(n:number){host.u8(0x76a188,n);}};
  }
  validate(): void {
    this.assertEmptyContextOwner?.();
    const s = this.state;
    if (s.singleton !== null || !Number.isInteger(s.worldConfig) || s.worldConfig < 0 || s.worldConfig > 0xffffffff) throw new Error('Unmapped transition singleton/config');
    if (this.depth > 8) throw new Error('Unsupported script depth');
    if (this.u32(0x76075c) & ((1 << 15) | (1 << 17) | (1 << 25))) throw new Error('Unsupported script transition flags');
    if (!(s.ownerFlags instanceof Uint8Array) || s.ownerFlags.length !== 17 || !Number.isInteger(s.ownerWord) || s.ownerWord < 0 || s.ownerWord > 0xffffffff) throw new Error('Invalid owner projection');
    if (!(s.pool instanceof Uint32Array) || s.poolIndices.length !== 5) throw new Error('Explicit pool projection required');
    for (let i = 0; i < 5; i++) {
      const index = s.poolIndices[i];
      if (!Number.isInteger(index) || (i === 4 && index <= 0 ? index < -0x80000000 : index < 0 || index >= s.pool.length)) throw new Error('Invalid script pool index');
    }
    if (s.containers.length !== 2) throw new Error('Two script containers required');
    for (const c of s.containers) {
      if (!c || !Number.isSafeInteger(c.capacity) || c.capacity < 0 || c.capacity > 1048576 || !Number.isInteger(c.count) || c.count < 0 || c.count > 0xffffffff || typeof c.cursor !== 'bigint' || c.cursor < 0n || c.cursor > 0xffffffffffffffffn || !(c.slots instanceof Uint8Array) || c.slots.length < c.capacity * 8 || !(c.records instanceof Uint8Array) || c.records.length < c.capacity * 16) throw new Error('Invalid script container');
    }
    for (let d = this.depth; d < 8; d++) {
      const a = CONTEXT + d * STRIDE;
      if (this.u8(a + 0x1c) !== 0 || this.u32(a + 8) !== 0) throw new Error('Live or borrowed script context unsupported');
      if (this.view.getBigUint64(a + 0x20 - BASE, true) !== 0n) throw new Error('Unmapped native script allocation');
      // Native pointer side effects require port resource adapters before enabling.
      if (this.view.getBigUint64(a + 0x28 - BASE, true) !== 0n) throw new Error('Unmapped native text allocation');
      for (let i = 0; i < 4; i++) if (this.u16(a + 0x40 + i * 16) && this.view.getBigUint64(a + 0x38 + i * 16 - BASE, true)) throw new Error('Live context object unsupported');
    }
  }
  commit(ids: [number, number, number], file: LinFile, purpose:'replace'|'load'='replace'): void {
    scriptName(ids); this.validate(); // last validation after asynchronous preparation
    while (this.depth < 8) {
      this.state.ownerFlags.fill(0); //03F320, no object destruction
      const a = CONTEXT + this.depth * STRIDE;
      const d = this.depth + 1; this.u8(0x760751, d);
      if (d < 8 && this.u16(a) === 0 && this.u16(a + 2) === 0 && [101, 104].includes(this.u16(a + 4))) {
        for (let i = 0; i < 3; i++) this.u16(0x7b972c + i * 2, this.u16(CONTEXT + d * STRIDE + i * 2));
      }
      this.u32(0x76075c, this.u32(0x76075c) & ~0x4000); this.zero(a + 0x20, 8);
    }
    if(purpose==='replace'){this.u32(0x76075c, this.u32(0x76075c) & ~0x40000); this.state.ownerWord = 0;}
    this.u32(0x76075c, this.u32(0x76075c) & 0x2901006);
    for (const a of [0x760755, 0x769dbc, 0x767a2c, 0x769df5, 0x769a88, 0x769aa8, 0x769ac8, 0x769ae8]) this.u8(a, 0);
    this.u32(0x76a3f8, 0x100a); this.zero(0x76709b, 2);
    if (this.u8(0x769dd4) && !this.u8(0x769dd5)) this.u8(0x769dd4, 0);
    const [a, b, c, d, e] = this.state.poolIndices;
    if(this.rootUiEffects)this.rootUiEffects();else{this.state.pool[a] = 0x1008; this.state.pool[b] = 0x1008;
    this.state.pool[c] = 0x1009; this.state.pool[d] = 0x1009;
    if (e > 0) this.state.pool[e] = 0x100a;}
    for (let i = 0; i < 4; i++) this.zero(0x769a70 + i * 0x20, 16);
    for (let i = 0; i < 8; i++) { this.u16(0x769ec0 + i * 0x28, 0xffff); this.u16(0x769ec2 + i * 0x28, 0xffff); }
    this.zero(0x76a000, 10);
    for (const c of this.state.containers) { c.count = 0; c.slots.fill(0, 0, c.capacity * 8); c.cursor = 0n; c.records.fill(0, 0, c.capacity * 16); }
    this.zero(0x767290, 12);
    if (this.state.worldConfig & 0x40) this.u8(0x760752, 0xff);
    this.u8(0x760751, 7); const frame = CONTEXT + 7 * STRIDE; this.zero(frame, STRIDE);
    ids.forEach((id, i) => { this.u16(frame + i * 2, id); this.u16(0x7b972c + i * 2, id); });
    this.u32(frame + 0xc, file.bytecodeOffset); this.u32(frame + 0x10, file.bytecodeOffset);
    this.u32(frame + 0x18, file.textOffset);
    this.u32(0x767094, 1); this.u16(0x767098, 0); this.u8(0x769d08, 1);
    this.u8(0x76a188, 8); this.u32(0x76a400, 0);
    if(purpose==='replace')this.finishReplacement();
  }
  /** 09CD20 postlude, deliberately absent from A5DC0/A5590 reload. */
  finishReplacement(){this.u32(0x7b983c,this.u32(0x7b983c)&~0x20000);for(let i=0;i<8;i++){this.u16(0x76a610+i*0x150,0);this.zero(0x76a618+i*0x150,8);}this.state.afterReplacement?.();}
}

/** Executes LIN across files. Loading holds simulation; a commit yields one update.
 * The caller owns media/dialog/world adapters. Unsupported commands remain stops.
 */
export class ScriptSession {
  machine: LinMachine;
  phase: 'running' | 'loading' | 'blocked' | 'faulted' | 'stopped' | 'returned' = 'running';
  error?: string;
  private generation = 0;
  private task?: Promise<void>;
  private abort?: AbortController;
  private commandHost?: LinInitialState['host'];
  private contexts?: NativeScriptContexts;
  private clearingForTeardown = false;
  readonly host: ScriptTransitionHost;
  private load: (name: string, signal: AbortSignal) => Promise<LinSource>;
  constructor(file: LinFile, initial: LinInitialState, host: ScriptTransitionHost, load: (name: string, signal: AbortSignal) => Promise<LinSource>) {
    this.host = host; this.load = load;this.commandHost=initial.host;
    const owner=initial.nativeGlobals?.contextOwner as NativeScriptContexts|undefined;
    if(owner){
      if(typeof owner.bindExecution!=='function')throw Error('Native script execution owner unavailable');
      this.contexts=owner;
      const commands=this.commandHost;
      this.commandHost={
        execute:(c,m)=>commands?.execute(c,m),readFlag:id=>commands?.readFlag?.(id),
        suspended:()=>commands?.suspended?.()??false,resetContexts:()=>commands?.resetContexts?.(),
        teardown:commands?.teardown,
        pushBorrowedContext:(resume,entry,sourceDepth)=>owner.borrowExecution(resume,entry,sourceDepth),
        popBorrowedContext:()=>owner.popBorrowedExecution()
      };
    }
    this.machine = new LinMachine(file, { ...initial,host:this.commandHost,stateOwnership:'shared', scriptHost: true });
    this.bindExecution();
  }
  private bindExecution(){this.contexts?.bindExecution(this.machine,this.commandHost??{execute:()=>undefined},()=>{if(!this.clearingForTeardown)this.stop();});}
  update(nativeDelta?:number,terminalCallbacks?:()=>Iterable<WorldTrigger>,beforeDispatch?:()=>void): LinEvent | undefined {
    if (this.phase !== 'running') return;
    // BBA50 gates the old mode's LIN while its common task stack transitions.
    // Do this before countdown/fade handling: asynchronous teardown is not time.
    if(this.commandHost?.suspended?.())return {kind:'yield',offset:this.machine.pc,reason:'mode-transition'};
    if(this.machine.nativeGlobals&&nativeScriptFadeBlocked(this.machine.nativeGlobals))return {kind:'yield',offset:this.machine.pc,reason:'script-fade'};
    if(this.machine.work[0]>0){if(nativeDelta===undefined)throw Error('Native countdown clock required');if(consumeNativeScriptDelay(this.machine.work,nativeDelta))return {kind:'yield',offset:this.machine.pc,reason:'script-delay'};}
    beforeDispatch?.();
    const waiting=this.machine.pending?.kind==='boundary';
    const event = waiting&&this.contexts&&terminalCallbacks
      ? this.runWorldCallbacks(this.contexts,terminalCallbacks())
      : this.machine.run(2048).event;
    if(this.contexts?.execution?.machine===this.machine)this.contexts.pc=this.machine.pc;
    if(event.kind==='call'){this.phase='blocked';this.error='Owned script calls require WorldScriptRunner';return event;}
    if (event.kind === 'blocked') { this.phase = 'blocked'; this.error = event.reason; return event; }
    if(event.kind==='return'){this.phase='returned';return event;}
    if(event.kind==='teardown'){
      const token=++this.generation;
      this.phase='loading';this.clearingForTeardown=true;
      this.task=Promise.resolve().then(async()=>{
        if(token!==this.generation)return;
        await this.commandHost!.teardown!();
        if(token!==this.generation)return;
        if(this.contexts&&this.host.depth!==8)throw Error('Native A3130 left live LIN contexts');
        this.phase='returned';
      }).catch(error=>{if(token===this.generation){this.phase='faulted';this.error=error instanceof Error?error.message:String(error);}}).finally(()=>{this.clearingForTeardown=false;});
    }
    if (event.kind === 'transition') {
      if(!this.contexts){
        try { this.host.validate(); } catch (error) { this.phase = 'faulted'; this.error = (error as Error).message; return event; }
      }
      this.phase = 'loading'; const token = ++this.generation; this.abort = new AbortController();
      this.task = this.prepare(event.ids, token, this.abort.signal);
    }
    return event;
  }
  private runWorldCallbacks(contexts:NativeScriptContexts,callbacks:Iterable<WorldTrigger>):LinEvent {
    const parentDepth=this.host.depth;
    const terminal=this.machine.pending!;
    let event=terminal,returned=false;
    for(const trigger of callbacks){
      contexts.callWorldCallback(trigger,returned);
      event=this.machine.run(2048).event;
      if(event.kind!=='yield'||event.reason!=='context-return'||this.host.depth!==parentDepth)return event;
      // A7DD0 keeps scanning after an immediate return. A rewritten parent
      // PC belongs to the ordinary dispatcher on its next update.
      returned=true;
    }
    return returned&&this.machine.pc===terminal.offset?this.machine.step():event;
  }
  private async prepare(ids: [number, number, number], token: number, signal: AbortSignal) {
    try {
      const file = loadedLin(await this.load(scriptName(ids), signal));
      if (signal.aborted || token !== this.generation) return;
      const old = this.machine;
      const next = new LinMachine(file, { work: old.work, flags: old.flags, chaserSlots: old.chaserSlots, nativeBoot: old.nativeBoot,nativeGlobals:old.nativeGlobals,stateOwnership:'shared',scriptHost: true,host:this.commandHost });
      if(this.contexts)await this.contexts.replaceRoot(old,ids,file,signal);
      else this.host.commit(ids,file);
      if(signal.aborted||token!==this.generation)return;
      this.commandHost?.resetContexts?.();
      this.machine=next;
      this.bindExecution();
      this.phase='running';
    } catch (error) { if (!signal.aborted && token === this.generation) { this.phase = 'faulted'; this.error = (error as Error).message; } }
  }
  async settled() { await this.task; }
  stop() { ++this.generation; this.abort?.abort(); this.phase = 'stopped'; }
}
