/** Small native-backed projection, not a complete game/save-state layout.
 * Steam B0880(mode0)+9A3C0, Vita 81071B2A(mode0)+81066E9C.
 * Opaque fields retain names by storage role until their consumers are recovered.
 */
export type NativeBootState = {
  mainFlags: number;
  playerModelId: number;
  sentinelByte: number;
  modeByte: number;
  auxiliaryByte: number;
  counter0: number;
  counter1: number;
};
const nativeChaserModels=new Map([[0,1],[1,4],[10,0x7a],[15,0x7b],[12,0x5d],[13,0x70]]);
/** B0730 shared by main LIN dispatch and A5590's first selector pass. */
export function writeNativeChaser(slots:Uint16Array,character:number,enabled:number,side:number){if(slots.length!==2||!Number.isInteger(side)||side<0||side>1)throw Error('Unsupported chaser side');const value=enabled?nativeChaserModels.get(character):0;if(value===undefined)throw Error('Unsupported chaser character');slots[side===1?0:1]=value;}
/** 09F570/1F and A5590's party prepass select the same save-backed model. */
export function selectNativePlayerModel(state:NativeBootState,character:number){
 if(!Number.isInteger(character)||character<0||character>2)throw Error('Native INVALID CHARA_ID spfPLAYER');
 state.playerModelId=character?5:1;
}
export function copyBootState(state: NativeBootState): NativeBootState {
  if (!state || typeof state !== 'object') throw new Error('Explicit native boot state is required');
  for (const [key, max] of Object.entries({ mainFlags: 0xffffffff, playerModelId: 0xffff, sentinelByte: 0xff, modeByte: 0xff, auxiliaryByte: 0xff, counter0: 0xffffffff, counter1: 0xffffffff })) {
    const value = state[key as keyof NativeBootState];
    if (!Number.isSafeInteger(value) || value < 0 || value > max) throw new Error(`Invalid native boot field: ${key}`);
  }
  return { ...state };
}

/** Mode0 has no callback scheduling and ignores the two remaining words. */
export function resetBootModeZero(state: NativeBootState, work: Int32Array, chaserSlots: Uint16Array): void {
  // Validate all operands before the first mutation, including alias targets.
  copyBootState(state);
  if (!(work instanceof Int32Array) || work.length !== 48 || !(chaserSlots instanceof Uint16Array) || chaserSlots.length !== 2) throw new Error('Unsupported native state projection');
  state.sentinelByte = 0xff;
  work[5] = 0; work[9] = 0;
  state.playerModelId = 1; chaserSlots[0] = 0; chaserSlots[1] = 0;
  state.mainFlags = (state.mainFlags & ~0x100) >>> 0;
  state.modeByte = 0; state.auxiliaryByte = 0;
  state.counter0 = 0; state.counter1 = 0;
}
