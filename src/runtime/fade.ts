/** Recovered Steam2630 +24D0, first supported direction (7016 mode1).
 * Color is supplied by the game's palette resource, never guessed by the engine.
 * Packed alpha uses native0..128; compositor conversion is a separate adapter.
 */
export type FadeState = { worldFlags: number; color: number; rate: number; progress: number; direction: 0|1 };
function uint(n: number, max: number) { if (!Number.isInteger(n) || n < 0 || n > max) throw new Error('Invalid fade state/input'); }
export function startFadeToColor(state: FadeState, rate: number, paletteIndex: number, palette: Uint32Array, force = false): void {
  uint(state.worldFlags, 0xffffffff); uint(rate, 255); uint(paletteIndex, 255);
  if (!(palette instanceof Uint32Array) || paletteIndex >= palette.length) throw new Error('Required fade palette is not available');
  //7016 modes1/3 skip the helper when config bit23 is set.
  if (!force && state.worldFlags & 0x800000) return;
  state.color = palette[paletteIndex]; state.rate = rate; state.progress = 0; state.direction = 1;
  if (!rate) { state.color = ((state.color & 0xffffff) | 0x80000000) >>> 0; state.worldFlags = ((state.worldFlags & ~0x400000) | 0x800000) >>> 0; }
  else state.worldFlags = ((state.worldFlags & ~0x800000) | 0x400000) >>> 0;
}
export function advanceFadeToColor(state: FadeState, nativeDelta: number): void {
  uint(nativeDelta, 192); uint(state.worldFlags, 0xffffffff); uint(state.color, 0xffffffff);
  uint(state.rate, 255); uint(state.progress, 4096);
  if (state.direction !== 1) throw new Error('Unsupported fade direction');
  if (!state.rate || state.progress >= 4096) return;
  state.progress += Math.trunc((nativeDelta << 7) / state.rate);
  if (state.progress >= 4096) {
    state.progress = 4096; state.rate = 0;
    state.color = ((state.color & 0xffffff) | 0x80000000) >>> 0;
    state.worldFlags = ((state.worldFlags & ~0x400000) | 0x800000) >>> 0;
  } else state.color = ((state.color & 0xffffff) | (Math.trunc(state.progress / 32) << 24)) >>> 0;
}
/** Steam25D0/24D0: fade the supplied palette color back to the scene. */
export function startFadeFromColor(state:FadeState,rate:number,paletteIndex:number,palette:Uint32Array):void {
 uint(state.worldFlags,0xffffffff);uint(rate,255);uint(paletteIndex,255);
 if(!(palette instanceof Uint32Array)||paletteIndex>=palette.length)throw new Error('Required fade palette is not available');
 state.rate=rate;state.direction=0;state.progress=rate?4096:0;
 if(!rate){state.worldFlags=(state.worldFlags&~0xc00000)>>>0;return;}
 state.color=((palette[paletteIndex]&0xffffff)|0x80000000)>>>0;state.worldFlags=((state.worldFlags&~0xc00000)|0x400000)>>>0;
}
export function advanceFade(state:FadeState,nativeDelta:number):void {
 if(state.direction===1){advanceFadeToColor(state,nativeDelta);return;}
 uint(nativeDelta,192);uint(state.worldFlags,0xffffffff);uint(state.color,0xffffffff);uint(state.rate,255);if(!Number.isInteger(state.progress)||state.progress< -0x80000000||state.progress>4096)throw Error('Invalid fade progress');
 if(!state.rate)return;state.progress-=Math.trunc((nativeDelta<<7)/state.rate);
 if(state.progress<=0){state.rate=0;state.worldFlags=(state.worldFlags&~0x400000)>>>0;return;}
 state.color=((state.color&0xffffff)|(Math.trunc(state.progress/32)<<24))>>>0;
}
/** PARAMS64 primary uint32 table, palette index220 (byte880), per2630. */
export function readFadePalette(source:Uint8Array):Uint32Array {
 if(source.length<40)throw new Error('Truncated native parameters');const v=new DataView(source.buffer,source.byteOffset,source.byteLength),base=Number(v.getBigUint64(24,true)),count=v.getUint32(32,true);
 if(!Number.isSafeInteger(base)||base<40||count<476||base+count*4>source.length)throw new Error('Invalid native parameter palette');
 return Uint32Array.from({length:256},(_,i)=>v.getUint32(base+880+i*4,true));
}
