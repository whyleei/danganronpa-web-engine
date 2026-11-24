import type {NativeEventManager} from './native-event-tasks.ts';
import type {LinHost} from './lin-machine.ts';import type {NativeScriptContexts} from './native-script-context.ts';import type {NativeLinScanState} from './native-lin-scan.ts';import type {NativeSceneTables} from './scene-data.ts';
import {loadNativeEventResource,NativeEventDataResource} from './native-event-resource.ts';import {registerNativeEventCallbacks} from './native-event-callbacks.ts';import {spawnNativeEventCharactersAsync,type NativeCharacterSpawn,type NativeAsyncCharacterSpawn} from './native-event-tasks.ts';
/** One resource owner for dispatcher and A5590. No independent EV Map.
 * Async dispatch scheduling remains the caller's barrier; prepass awaits it. */
export class NativeContextCommands {
 private pending?:{offset:number;ready:boolean;failed:boolean;error?:unknown};private task?:Promise<void>;
 private playerOwner?:{execute:(ids:readonly[number,number,number])=>Promise<void>};
 bindPlayer(owner:{execute:(ids:readonly[number,number,number])=>Promise<void>}){if(this.playerOwner)throw Error('Native player command owner already bound');this.playerOwner=owner;}
 readonly contexts:NativeScriptContexts;private tables:NativeSceneTables;private scan:NativeLinScanState;private load:(path:string)=>Promise<Uint8Array>;private actors:NativeCharacterSpawn|NativeAsyncCharacterSpawn;private manager:NativeEventManager;
 constructor(contexts:NativeScriptContexts,tables:NativeSceneTables,scan:NativeLinScanState,load:(path:string)=>Promise<Uint8Array>,actors:NativeCharacterSpawn|NativeAsyncCharacterSpawn,manager:NativeEventManager){if(manager===undefined)throw Error('Native event manager owner required');this.manager=manager;this.contexts=contexts;this.tables=tables;this.scan=scan;this.load=load;this.actors=actors;}
 async event(id:number){await this.contexts.loadEvent(id,n=>loadNativeEventResource(this.tables,n,this.load,this.manager,this.contexts.eventScripts),e=>{registerNativeEventCallbacks(this.contexts,e,e.resource as NativeEventDataResource,this.scan);});}
 async characters(id:number,group:number,recordId=0){const slot=this.contexts.events.find(e=>e.id===id);if(!slot||!(slot.resource instanceof NativeEventDataResource)||slot.flags&255)throw Error('Native character EV runtime task owner unavailable');await spawnNativeEventCharactersAsync(slot.resource.runtime,id,group,recordId,this.actors);}
 get hasPendingCommand(){return !!this.pending;}
 get preparationPending(){return !!this.pending&&!this.pending.ready&&!this.pending.failed;}
 get preparationError(){return this.pending?.failed?(this.pending.error??Error('Native context preparation failed')):null;}
 async settled(){await this.task;}
 execute(c:Parameters<LinHost['execute']>[0]){
  if(this.pending){const p=this.pending;if(c.offset!==p.offset)throw Error('Native context command changed while pending');if(p.failed)throw p.error??Error('Native context resource preparation failed');if(!p.ready)return {yield:true,nextOffset:c.offset};this.pending=undefined;return {yield:c.opcode===0x7022};}
  if(c.opcode===0x7026&&!this.playerOwner)throw Error('Native A7AF0 normal player allocation/placement owner unavailable');if(![0x7022,0x7026,0x7027].includes(c.opcode))return undefined;
  const p={offset:c.offset,ready:false,failed:false,error:undefined as unknown};this.pending=p;
  this.task=(c.opcode===0x7022?this.event(c.operands[0]*256+c.operands[1]):c.opcode===0x7026?this.playerOwner!.execute([c.operands[0]*256+c.operands[1],c.operands[2]*256+c.operands[3],c.operands[4]*256+c.operands[5]]):this.characters(c.operands[0]*256+c.operands[1],c.operands[2])).then(()=>{p.ready=true;},error=>{p.failed=true;p.error=error;});return {yield:true,nextOffset:c.offset};
 }
 readonly prepassHandlers=new Map<number,(c:Parameters<LinHost['execute']>[0])=>Promise<void>|void>([[0x7022,c=>this.event(c.operands[0]*256+c.operands[1])],[0x7027,c=>this.characters(c.operands[0]*256+c.operands[1],c.operands[2])]]);
}


