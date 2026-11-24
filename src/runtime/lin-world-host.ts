import type {LinInstruction} from '../formats/lin.ts';
import type {LinHost,LinMachine} from './lin-machine.ts';
import {NativeEventFile,NativeSceneTables,type Placement} from './scene-data.ts';
const word=(p:Uint8Array,o=0)=>p[o]*256+p[o+1];
export type WorldAdapters={
 loadBytes(path:string):Promise<Uint8Array>;
 map(record:ReturnType<NativeSceneTables['map']>):Promise<void>;
 player(placement:Placement):Promise<void>;
 characters(placements:Placement[]):Promise<void>;
 objects?(placements:Placement[]):Promise<void>;
 eventControl?(id:number,mode:number,event:NativeEventFile):void;
 fade(mode:number,rate:number,paletteIndex:number):void;
};
/** Shared LIN -> world adapter. Async operations hold the SAME instruction until
 * their resources are committed; errors stop before advancing its PC. Callers
 * supply an explicit checkpoint projection, not guessed native new-game state. */
export class LinWorldHost implements LinHost {
 readonly tables:NativeSceneTables;readonly events=new Map<number,NativeEventFile>();
 readonly trace:{offset:number;opcode:number;effect:string}[]=[];
 readonly state:Uint8Array; snapshot?:Uint8Array;
 location:[number,number,number]=[0,0,0];worldFlags:number;mapId?:number;
 private adapters:WorldAdapters;private pending?:{instruction:LinInstruction;effect:string;ready:boolean;failed:boolean;error?:unknown};private task?:Promise<void>;
 private borrowedEvents:Map<number,NativeEventFile>[]=[];
 constructor(tables:NativeSceneTables,adapters:WorldAdapters,state:Uint8Array,worldFlags:number){if(state.length!==0x32768||!Number.isInteger(worldFlags)||worldFlags<0||worldFlags>0xffffffff)throw new Error('Explicit world state projection required');this.tables=tables;this.adapters=adapters;this.state=state;this.worldFlags=worldFlags;}
 private barrier(c:LinInstruction,effect:string,work:()=>Promise<void>){
  if(this.pending){if(this.pending.instruction.offset!==c.offset||this.pending.instruction.opcode!==c.opcode)throw new Error('Concurrent world instruction');if(this.pending.failed)throw this.pending.error??new Error('World resource preparation failed');if(!this.pending.ready)return {nextOffset:c.offset,yield:true};this.pending=undefined;this.trace.push({offset:c.offset,opcode:c.opcode,effect});return {yield:true};}
  const p={instruction:c,effect,ready:false,failed:false,error:undefined as unknown};this.pending=p;
  this.task=Promise.resolve().then(work).then(()=>{p.ready=true;},e=>{p.failed=true;p.error=e;});
  return {nextOffset:c.offset,yield:true};
 }
 async settled(){await this.task;}
 pushBorrowedContext(){if(this.pending||this.borrowedEvents.length>=7)throw new Error('Invalid world context push');this.borrowedEvents.push(new Map(this.events));}
 popBorrowedContext(){if(this.pending||!this.borrowedEvents.length)throw new Error('Invalid world context pop');const parent=this.borrowedEvents.pop()!;this.events.clear();for(const [id,event]of parent)this.events.set(id,event);}
 resetContexts(){if(this.pending)throw new Error('World preparation still pending');this.borrowedEvents=[];this.events.clear();}
 execute(c:LinInstruction,_machine:LinMachine){const p=c.operands;
  if(_machine.nativeGlobals?.contextOwner)throw Error('Legacy LinWorldHost cannot independently own canonical LIN/EV resources');
  if(this.pending)return this.barrier(c,this.pending.effect,async()=>{});
  switch(c.opcode){
   case 0x7021:{const id=word(p);if(p[2]===1)return undefined;if(p[2]!==2)throw new Error('Map mode not recovered');const map=this.tables.map(id);if(this.mapId===id)return {yield:true};return this.barrier(c,'map:'+id,async()=>{await this.adapters.map(map);this.mapId=id;});}
   case 0x7022:{const id=word(p);if(this.events.has(id)){this.trace.push({offset:c.offset,opcode:c.opcode,effect:'event-cached:'+id});return {yield:true};}if(this.events.size>=4)throw new Error('Native event slot limit');const record=this.tables.event(id);return this.barrier(c,'event:'+id,async()=>{const file=new NativeEventFile(await this.adapters.loadBytes('data/_evt/'+record.file));this.events.set(id,file);});}
   case 0x7026:{const ids:[number,number,number]=[word(p),word(p,2),word(p,4)],event=this.events.get(ids[0]);if(!event)throw new Error('Player placement event not loaded');const placement=event.placements().find(x=>x.type==='player'&&x.group===ids[1]&&x.id===ids[2]);if(!placement)throw new Error('Native player placement not found');return this.barrier(c,'player:'+ids.join(','),async()=>{await this.adapters.player(placement);this.location=ids;});}
   case 0x7027:{const id=word(p),event=this.events.get(id);if(!event)throw new Error('Character placement event not loaded');const placements=event.placements().filter(x=>x.type==='character'&&(p[2]===0||x.group===p[2])&&x.name);return this.barrier(c,'characters:'+id+','+p[2],()=>this.adapters.characters(placements));}
   case 0x701d:{const id=word(p),group=word(p,2),event=this.events.get(id);if(!event)throw new Error('Object placement event not loaded');if(!this.adapters.objects)throw new Error('Object renderer adapter not implemented');const placements=event.placements().filter(x=>x.type==='object'&&(!group||x.group===group)&&x.name);return this.barrier(c,'objects:'+id+','+group,()=>this.adapters.objects!(placements));}
   case 0x7029:{const id=word(p),event=this.events.get(id);if(!event)return undefined;if(!this.adapters.eventControl)throw new Error('Loaded EV timeline control adapter not implemented');this.adapters.eventControl(id,p[2],event);this.trace.push({offset:c.offset,opcode:c.opcode,effect:'event-control:'+id+','+p[2]});return {yield:false};}
   case 0x7016:if(p[0]>3)throw new Error('Invalid fade mode');this.adapters.fade(p[0],p[2],p[1]);this.trace.push({offset:c.offset,opcode:c.opcode,effect:'fade:'+p.join(',')});return {yield:true};
   case 0x7030:if(word(p)===22){if(!(this.worldFlags&0x500)){this.location=[0,0,0];const v=new DataView(this.state.buffer,this.state.byteOffset,this.state.byteLength);v.setUint16(0x3d2,0,true);v.setUint32(0x3d4,0,true);_machine.work.forEach((n,i)=>v.setInt32(0x3d8+i*4,n,true));_machine.flags.forEach((n,i)=>v.setUint32(0x498+i*4,n,true));this.snapshot=this.state.slice();}this.trace.push({offset:c.offset,opcode:c.opcode,effect:'checkpoint-snapshot'});return {yield:false};}return undefined;
  }return undefined;
 }
}
