import type {NativeScriptContexts} from './native-script-context.ts';import type {NativeGameState} from './native-game-state.ts';import {NativeEventDataResource} from './native-event-resource.ts';
/** A7AF0 world100000 branch ->06C980/024A10/024340 ->022920 ->023500.
 * Repeated preload calls are intentional native reference-count effects.
 * Normal world creation/placement/camera is a separate required owner. */
export async function prepareNativePlayerPrepass(ctx:NativeScriptContexts,game:NativeGameState,coordinates:readonly[number,number,number],preload:(id:number)=>Promise<void>,debug:boolean,prepareAlternate?:()=>Promise<void>){
 if(!(ctx.globals.world.flags&0x100000))throw Error('Native A7AF0 normal player allocation owner unavailable');
 const flag500=()=>!!(game.flags[500>>>5]>>>(500&31)&1),player=async()=>{
  const scripted=flag500();if(scripted)game.nativeBoot.playerModelId=4;
  const model=game.nativeBoot.playerModelId;
  await preload(model);
  if(!scripted&&(model<1||model>3))await prepareAlternate?.();
 };
 const [eventId,group,id]=coordinates;if(eventId&&group&&id){const resource=ctx.events.find(e=>e.id===eventId)?.resource;if(!(resource instanceof NativeEventDataResource))throw Error('Native player EV task owner unavailable');
  for(const task of resource.runtime.tasks){if(!task.active||task.phase!=='initialized'||task.type!==32||task.eventId!==eventId||task.group!==group)continue;const count=(task.records.length<<24)>>24;
   for(let i=0;i<count;i++){const r=task.records[i],v=new DataView(r.buffer,r.byteOffset,r.length);if(v.getUint16(10,true)!==id)continue;if(debug)await preload(1);else await player();}
  }
 }
 await player();if(flag500()){game.chaserSlots[0]=1;game.chaserSlots[1]=0;}for(const chaser of game.chaserSlots)if(chaser)await preload(chaser);
}

