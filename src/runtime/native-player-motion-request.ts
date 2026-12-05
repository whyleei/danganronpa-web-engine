import type {NativePoolActor,NativeActorModel,NativeActorPool} from './native-actor-pool.ts';
import {NativeMotionBank,requestNativeMotion} from './native-motion.ts';
import type {NativeModelMotion} from './native-model-motion.ts';
/** BC740 writes the canonical pooled channel. Missing model/channel is the
 * original conditional return, never an invented completed animation. */
export function requestNativeActorMotion(actor:NativePoolActor,clip:number,channel=0){const c=actor.model?.channels[channel];if(c)requestNativeMotion(c,clip);}
/** 101DB0/101B90 before022C80 binds any external bank set. A future bound
 * bank owner must supply fallback resolution; nonzero raw pointers are gated. */
function embeddedClipCount(model:NativeActorModel,clip:number){if(model.motionSet||model.bytes.subarray(64,72).some(Boolean))throw Error('Native101DB0 external motion bank owner unavailable');if(!model.psca)throw Error('Native101DB0 model source unavailable');return new NativeMotionBank(model.psca).getClip(clip)?.keys.length??0;}
/** 022B80. Face and hair requests are conditional on native clip lookup. */
export function requestNativePlayerMotion(actor:NativePoolActor,clip:number,channel=0,stopAfterCycle=false,disableMerge=false,motions?:NativeModelMotion){requestNativeActorMotion(actor,clip,channel);if(!actor.model)throw Error('Native022B80 player model unavailable');if(stopAfterCycle){const c=actor.model.channels[channel];if(!c)throw Error('Native022B80 stop channel unavailable');c.flags|=0x20;}if(disableMerge)actor.model.flags|=0x10;for(const child of actor.attachments.slice(0,2)){if(!child)continue;if(!child.model)throw Error('Native101B90 attachment model unavailable');if(motions?motions.findClip(child.model,clip):embeddedClipCount(child.model,clip)){requestNativeActorMotion(child,clip);if(disableMerge)child.model.flags|=0x10;}}}
/** 022DD0 ->1014B0's directory-absent branch, before022C80. It still
 * clears channel interpolation. Reachable evaluator/special branches block
 * until their complete bank/frame owner is connected. This is not a pose. */
export function initializeNativePlayerChannels(actor:NativePoolActor){for(const a of [actor,...actor.attachments.slice(0,2)]){if(!a)continue;const m=a.model;if(!m)throw Error('Native022DD0 model unavailable');if(m.bytes[0]&0x80)throw Error('Native101A80 special motion owner unavailable');if(!m.psca)continue;const v=new DataView(m.psca.buffer,m.psca.byteOffset,m.psca.length);for(let i=0;i<2;i++){const c=m.channels[i];if(!c)continue;c.interpolation=0;if((i===0&&m.motionSet)||v.getBigUint64(32,true))throw Error('Native1014B0 bound motion evaluator owner unavailable');}if(m.u16(144)&0x100)throw Error('Native1013D0 special model parameter owner unavailable');}}
/** 024A10 selects a CHARACTER secondary row. All five motion IDs are
 * forwarded in022C80 order; the body bank alone is not the whole binding. */
export function nativePlayerMotionBankIds(characters:Uint8Array,bank:number){
 const v=new DataView(characters.buffer,characters.byteOffset,characters.length),base=Number(v.getBigUint64(40,true)),count=v.getUint32(48,true);
 if(!Number.isInteger(bank)||bank<0||bank>=count||!Number.isSafeInteger(base)||base<0||base+24*(bank+1)>characters.length)throw Error('Native022C80 CHARACTER bank row unavailable');
 const row=base+bank*24;
 return Array.from({length:5},(_,i)=>v.getInt16(row+2+2*i,true));
}
export function bindNativePlayerMotionBanks<T>(pool:NativeActorPool<T>,actor:NativePoolActor,characters:Uint8Array,bank:number){
 const ids=nativePlayerMotionBankIds(characters,bank);
 pool.bindMotion(actor,ids[0]);
 for(let i=0;i<4;i++){const child=actor.attachments[i];if(child&&ids[i+1])pool.bindMotion(child,ids[i+1]);}
 return ids;
}
