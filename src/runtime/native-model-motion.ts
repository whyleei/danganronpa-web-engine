import type {NativeActorModel} from './native-actor-pool.ts';import {NativeMotionBank,advanceNativeMotionChannel,nativeMotionByte217} from './native-motion.ts';import type {NativeWorldClock} from './native-world-loop.ts';
/** 1014B0 bank/channel owner. Resolution cursor and source persist across
 * the two channels, as in native code. Cache entries borrow resident bytes. */
export class NativeModelMotion{
 private banks=new WeakMap<Uint8Array,NativeMotionBank>();
 bank(source:Uint8Array){let b=this.banks.get(source);if(!b||b.clipCount!==new DataView(source.buffer,source.byteOffset,source.length).getInt16(6,true)){b=new NativeMotionBank(source);this.banks.set(source,b);}return b;}
 /** 101DB0 is a lookup. It starts with the embedded directory even if
  * 1014B0's primary evaluator starts at the external bank. */
 findClip(model:NativeActorModel,id:number){
  if(!model.psca)throw Error('Native101DB0 model source unavailable');
  const embedded=this.bank(model.psca).getClip(id);
  if(embedded)return embedded;
  if(!model.motionSet&&model.bytes.subarray(64,72).some(Boolean))throw Error('Native101DB0 external motion bank owner unavailable');
  const first=model.motionSet?.banks[0];
  if(!first)return null;
  const secondary=model.motionSet?.banks[1];
  return this.bank(first.source).getClip(id)??(secondary?this.bank(secondary.source).getClip(id):null);
 }
 update(model:NativeActorModel,clock:Pick<NativeWorldClock,'integerDelta'|'floatingDelta'>){if(model.bytes[0]&0x80)throw Error('Native101A80 signed model motion owner unavailable');if(!model.psca)return;let source=model.psca,bank=this.bank(source),stage=0,directory=new DataView(source.buffer,source.byteOffset,source.length).getBigUint64(32,true)!==0n,held=false;for(let i=0;i<2;i++){const c=model.channels[i];if(!c)continue;c.interpolation=0;const external=i===0&&!!model.motionSet;if(!external&&!directory)continue;if(c.clip<0)throw Error('Native1014B0 negative motion ID');if(c.flags&0x10)return;let flags:0|0x200|0x400|0x600=0,clip=external?null:bank.getClip(c.clip);if(!external)c.directoryFlags=bank.nativeDirectoryFlags(c.clip);while(!clip){if((i>0&&!external)||!model.motionSet||stage>=2){c.flags=(c.flags&0xf9ff)|0x80f;c.remainingTicks=0;return;}const slot=stage===0?0:1;stage++;const resource=model.motionSet.banks[slot];if(!resource){c.flags=(c.flags&0xf9ff)|0x80f;c.remainingTicks=0;return;}source=resource.source;bank=this.bank(source);flags=(flags|(slot===0?0x200:0x400)) as typeof flags;directory=new DataView(source.buffer,source.byteOffset,source.length).getBigUint64(32,true)!==0n;if(directory){c.directoryFlags=bank.nativeDirectoryFlags(c.clip);clip=bank.getClip(c.clip);}}c.resolvedBank=bank;c.resolvedSource=source;c.resolvedClip=clip;const result=advanceNativeMotionChannel(c,bank,{integerDelta:clock.integerDelta,floatingDelta:clock.floatingDelta,modelFlags:model.flags,bankFlags:flags});if(result.stopAfterCycle)held=true;}const c=model.channels[0];if((model.u16(144)&0x100)&&!held&&c?.resolvedBank)model.bytes[217]=nativeMotionByte217(c,c.resolvedBank,model.bytes[217]);}
}
