/** Native save/work/flag views and099A90 storage reset. Addresses below name
 * recovered storage fields, not emulated pointers. Actor/render owners share
 * these same arrays; no per-LIN copies are needed. Full UI/mode boot is separate. */
import type {NativeBootState} from './boot-state.ts';
import {resetBootModeZero} from './boot-state.ts';
import {decodeLinInstructionAt,type LinInstruction} from '../formats/lin.ts';
import type {LinMachine} from './lin-machine.ts';
import {writeNativeScriptFlag,type NativeFlagWord,type NativeScriptGlobals} from './native-script-globals.ts';
const BASE=0x7b9360;export const NATIVE_GAME_STATE_BYTES=0x32768;
export const NATIVE_ARCHIVE_EFFECT=62;
export type NativeArchivePlacementOpcode=0x7046|0x7047|0x7048|0x7049;
export function isNativeArchivePlacement(opcode:number):opcode is NativeArchivePlacementOpcode{return opcode>=0x7046&&opcode<=0x7049;}
const itemStockSlots=[0,4,3,2,1,5,7,6] as const;
export type NativeGameAux={sentinelByte:number;modeByte:number;auxiliaryByte:number;optionsTag:number};
export class NativeGameState {
 readonly bytes:Uint8Array;readonly checkpoint:Uint8Array;readonly work:Int32Array;readonly flags:Uint32Array;readonly chaserSlots:Uint16Array;readonly equipment:Int32Array;readonly stock:Int16Array;readonly nativeBoot:NativeBootState;
 private view:DataView;
 constructor(bytes:Uint8Array,checkpoint:Uint8Array,world:NativeFlagWord,aux:NativeGameAux){
  if(bytes.length!==NATIVE_GAME_STATE_BYTES||checkpoint.length!==NATIVE_GAME_STATE_BYTES||bytes.byteOffset%4||checkpoint.byteOffset%4)throw Error('Native save/checkpoint storage required');
  if(bytes.buffer===checkpoint.buffer&&bytes.byteOffset<checkpoint.byteOffset+checkpoint.length&&checkpoint.byteOffset<bytes.byteOffset+bytes.length)throw Error('Native save and checkpoint must be distinct storage');
  this.bytes=bytes;this.checkpoint=checkpoint;this.view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  this.work=new Int32Array(bytes.buffer,bytes.byteOffset+0x3d8,48);this.flags=new Uint32Array(bytes.buffer,bytes.byteOffset+0x498,64);this.chaserSlots=new Uint16Array(bytes.buffer,bytes.byteOffset+6,2);this.equipment=new Int32Array(bytes.buffer,bytes.byteOffset+0x2c,16);this.stock=new Int16Array(bytes.buffer,bytes.byteOffset+0x14,8);
  const view=this.view,cp=new DataView(checkpoint.buffer,checkpoint.byteOffset,checkpoint.byteLength);
  this.nativeBoot={get mainFlags(){return world.flags;},set mainFlags(n:number){world.flags=n>>>0;},get playerModelId(){return view.getUint16(4,true);},set playerModelId(n:number){view.setUint16(4,n,true);},get sentinelByte(){return aux.sentinelByte;},set sentinelByte(n:number){aux.sentinelByte=n;},get modeByte(){return aux.modeByte;},set modeByte(n:number){aux.modeByte=n;},get auxiliaryByte(){return aux.auxiliaryByte;},set auxiliaryByte(n:number){aux.auxiliaryByte=n;},get counter0(){return view.getUint32(0x88,true);},set counter0(n:number){view.setUint32(0x88,n,true);},get counter1(){return cp.getUint32(0x88,true);},set counter1(n:number){cp.setUint32(0x88,n,true);}};
 }
 get gameFlags():NativeFlagWord{const v=this.view;return {get flags(){return v.getUint32(0,true);},set flags(n:number){v.setUint32(0,n,true);}};}
 get playerHealth(){return this.view.getInt16(14,true);}
 get playerBattery(){return this.view.getInt16(0x70,true);}
 private chapterRankOffset(chapter:number,difficulty:number){
  if(!Number.isInteger(chapter)||chapter<0||chapter>=5||!Number.isInteger(difficulty)||difficulty<0||difficulty>=3)
   throw Error('Native 099F80 chapter rank index unavailable');
  return 0x31754+3*chapter+difficulty;
 }
 /** 099F80/09A580 use the live save byte for each chapter and difficulty. */
 chapterBest(chapter:number,difficulty:number){return this.view.getInt8(this.chapterRankOffset(chapter,difficulty));}
 publishChapterGrade(chapter:number,difficulty:number,grade:0|1|2|3){
  const position=this.chapterRankOffset(chapter,difficulty),rank=4-grade;
  this.work[31]=grade;
  if(this.view.getInt8(position)<rank)this.view.setInt8(position,rank);
  const trophies:number[]=[];
  for(const [minimum,trophy] of [[3,0x1d],[4,0x1e]]){
   const chapters=[0,1,2,3,4];
   if(chapters.every(index=>[0,1,2].some(level=>this.chapterBest(index,level)>=minimum)))trophies.push(trophy);
  }
  return trophies;
 }
 /** 057D80 probes only the finite status and ammunition item classes. */
 pickupStock(kind:number,bindings:{kotodama:NativeKotodamaReset;maximumHealth:()=>number;maximumBattery:()=>number}):readonly [number,number]{
  if(kind===1)return [this.playerHealth,bindings.maximumHealth()];
  if(kind===2)return [this.playerBattery,bindings.maximumBattery()];
  if(kind<3||kind>10)return [0,0];
  const slot=itemStockSlots[kind-3];
  return [this.stock[slot],bindings.kotodama.maximum(this,slot)<<16>>16];
 }
 hasSkill(id:number){return !!(this.view.getUint32(0x94+4*(id>>>5),true)&(1<<(id&31)));}
 /** 09A840 reads the acquired skill bits, separately from equipped bits. */
 hasAcquiredSkill(id:number){return id>=0&&id<64&&!!(this.view.getUint32(0x8c+4*(id>>>5),true)&(1<<(id&31)));}
 /** 09A8C0 updates the acquisition bitmap and checks the SKILL64 count.
  * 09A870 marks fresh acquisitions in a separate bitmap. */
 updateAcquiredSkill(id:number,acquired:boolean,skillCount:number){
  if(!Number.isInteger(id)||id<0||id>=64||!Number.isInteger(skillCount)||skillCount<1||skillCount>64)
   throw Error('Native 09A8C0 skill bitmap index unavailable');
  const bit=1<<(id&31),word=4*(id>>>5),previous=this.view.getUint32(0x8c+word,true);
  this.view.setUint32(0x8c+word,acquired?previous|bit:previous&~bit,true);
  if(acquired)this.view.setUint32(0x9c+word,this.view.getUint32(0x9c+word,true)|bit,true);
  let total=0;
  for(let i=0;i<skillCount;i++)if(this.hasAcquiredSkill(i))total++;
  return total===skillCount?[0x18,0x21]:total?[0x18]:[];
 }
 /** A1760/A18F0/A1A70/A1C00 have distinct save gates for the four archive categories. */
 hasArchiveEntry(opcode:NativeArchivePlacementOpcode,id:number){
  const limit=[69,14,23,10][opcode-0x7046];
  if(!Number.isInteger(id)||id<0||id>=limit)throw Error('Native archive entry outside supported save state');
  if(opcode===0x7047){const flag=1080+id;return !!(this.flags[flag>>>5]&(1<<(flag&31)));}
  const address=opcode===0x7046?0x7b98f8:opcode===0x7048?0x7b990c:0x7b9914;
  return !!(this.bytes[address-BASE+(id>>>3)]&(1<<(id&7)));
 }
 /** A66F0/A6460/A6310/A65A0 commit the category's acquisition and unread state. */
 acquireReadableArchive(opcode:NativeArchivePlacementOpcode,id:number,globals?:NativeScriptGlobals){
  if(this.hasArchiveEntry(opcode,id))return;
  if(opcode===0x7046){this.setScriptFile(id,true,globals);return;}
  if(opcode===0x7047){
   this.assignSaveGate(1080+id,true,globals);
   this.assignSaveGate(1065+id,true,globals);
   return;
  }
  const offset=id>>>3,bit=1<<(id&7);
  const book=opcode===0x7048;
  for(const address of book?[0x7b990c,0x7b9910]:[0x7b9914,0x7b9917])this.bytes[address-BASE+offset]|=bit;
  this.assignSaveGate((book?1140:1120)+id,true,globals);
 }
 /** AC950 evaluates the separate 1050–1063 defeat bitmap on reader exit. */
 killListRewards():readonly number[]{
  let total=0;
  for(let flag=1050;flag<1064;flag++)total+=this.flags[flag>>>5]>>>(flag&31)&1;
  return total===14?[0x15,0x16]:total?[0x15]:[];
 }
 /** A25B0/A6BB0/A2610 keep selection and unread separate from acquisition. */
 killListStatus(id:number){
  const acquired=this.hasArchiveEntry(0x7047,id);
  const flag=(offset:number)=>!!(this.flags[(offset+id)>>>5]&(1<<((offset+id)&31)));
  return {acquired,selected:flag(1050),unread:flag(1065)};
 }
 selectKillList(id:number){
  const {acquired,selected}=this.killListStatus(id);
  if(!acquired||selected)throw Error('Native C9550 kill list selection unavailable');
  this.assignSaveGate(1050+id,true);
  this.assignSaveGate(1065+id,false);
 }
 /** 09FD78 sets both file bitmaps and their associated LIN gate. */
 private setScriptFile(id:number,value:boolean,globals?:NativeScriptGlobals){
  const flag=id+1170;
  this.assignSaveGate(flag,value,globals);
  if(id>=69)return;
  const bit=1<<(id&7),offset=id>>>3;
  for(const address of [0x7b98f8,0x7b9902]){
   const at=address-BASE+offset,previous=this.bytes[at];
   this.bytes[at]=value?previous|bit:previous&~bit;
  }
 }
 private assignSaveGate(id:number,value:boolean,globals?:NativeScriptGlobals){
  if(id<0||id>=this.flags.length*32)throw Error('Native save gate outside supported flag state');
  if(value)writeNativeScriptFlag(this.flags,id,1,globals);
  else this.flags[id>>>5]&=~(1<<(id&31)); // 09FCC8 clears the bit directly.
 }
 get medalBalance(){return this.view.getInt32(0x84,true);}
 get medalsEarned(){return this.view.getInt32(0x31790,true);}
 kotodamaShopChapter(){
  return this.bytes.subarray(0x31760,0x31763).some(value=>(value<<24>>24)>0)?6:this.work[7];
 }
 ownedKotodamaModifiers(){
  const count=this.view.getUint32(0x1a8,true);
  if(count>32)throw Error('Native 099550 invalid acquired kotodama modifier count');
  return Array.from({length:count},(_,i)=>this.view.getInt32(0x1ac+4*i,true));
 }
 /** F0260 reads the seven scissor levels and the acquired modifier list. */
 shopStock(kotodama:NativeKotodamaReset):readonly[boolean,boolean]{
  const scissors=this.bytes.subarray(0x7c,0x83).every(level=>level>=3);
  const acquired=new Set(this.ownedKotodamaModifiers());
  return [kotodama.availableShopModifiers(this.kotodamaShopChapter()).every(id=>acquired.has(id)),scissors];
 }
 /** EE250 uses the same inventory as 0994F0. 098EE0/099560 add the
  * modifier to the catalog, while 099500 publishes its newly acquired bit. */
 buyKotodamaModifier(kotodama:NativeKotodamaReset,id:number,price:number){
  const acquired=this.ownedKotodamaModifiers(),count=acquired.length;
  if(count>=32||acquired.includes(id)||!kotodama.availableShopModifiers(this.kotodamaShopChapter()).includes(id)||
   price!==kotodama.shopModifierPrice(id)||price>this.medalBalance)return null;
  const result=this.awardMedals(-price),v=this.view;
  v.setInt32(0x1ac+4*count,id,true);v.setUint32(0x1a8,count+1,true);
  const word=4*(id>>>5),bit=1<<(id&31);
  for(const offset of [0x3ac,0x3bc])v.setUint32(offset+word,v.getUint32(offset+word,true)|bit,true);
  const catalog=v.getUint32(0x3ac,true);
  let unlocked=0;
  for(let bits=catalog;bits;bits&=bits-1)unlocked++;
  if(unlocked>=16)result.trophies.push(17);
  if(unlocked===32)result.trophies.push(18);
  return result.trophies;
 }
 /** EF5C0 reads three prices per saved stat, with a seven-dword row stride. */
 scissorUpgrade(params:Uint8Array,row:number){
  if(!Number.isInteger(row)||row<0||row>=7)throw Error('Native 099F70 scissor upgrade row outside 0..6');
  const level=this.bytes[0x7c+row];
  if(level>=3)return {level,price:null};
  const table=new PrimaryTable(params),price=table.i32(144+4*(7*row+level));
  if(price<0)throw Error('Native EF5C0 invalid scissor upgrade price');
  return {level,price};
 }
 /** EFE60 commits the displayed quote once against the canonical save. */
 buyScissorUpgrade(params:Uint8Array,row:number,level:number){
  const current=this.scissorUpgrade(params,row);
  if(current.level!==level||current.price===null||current.price>this.medalBalance)return null;
  const result=this.awardMedals(-current.price);
  this.bytes[0x7c+row]=level+1;
  if(this.bytes.subarray(0x7c,0x83).every(value=>value===3))result.trophies.push(26);
  return {level:level+1,trophies:result.trophies};
 }
 /** 09A330 caps the current balance and counts positive income separately. */
 awardMedals(amount:number){
  if(!Number.isSafeInteger(amount))throw Error('Invalid native medal award');
  if(amount>0)this.view.setInt32(0x31790,Math.min(99999,this.medalsEarned+amount),true);
  const before=this.medalBalance,applied=Math.min(amount,99999-before),balance=before+applied;
  this.view.setInt32(0x84,balance,true);
  return {applied,trophies:[...(balance>=100?[19]:[]),...(balance>=10000?[20]:[])]};
 }
 awardPickupMedals(amount:number,values:NativeSkillValues){
  const percentage=100+values.percentageBonus(this,9);
  return this.awardMedals(Math.trunc(Math.imul(amount,percentage)/100));
 }
 /** 0572D0/09A530 use the save-backed experience, rank, and skill points. */
 awardEnemyExperience(amount:number,weak:boolean,worldFlags:number,levelData:Uint8Array,skills?:NativeSkillValues){
  const v=this.view,mode=v.getUint16(4,true);
  if((worldFlags&0x500)||mode<1||mode>3)return {advanced:false,trophies:[]};
  const table=new PrimaryTable(levelData),first=v.getUint8(12);
  let rank=first,threshold=table.i32(8*rank);
  if(threshold===-1)return {advanced:false,trophies:[]};
  if(!skills&&(v.getUint32(0x94,true)&0x7000))throw Error('Native 0572D0 experience skill table unavailable');
  const percentage=(weak?150:100)+(skills?.percentageBonus(this,12)??0);
  const experience=(v.getInt32(0x28,true)+Math.trunc(Math.imul(amount,percentage)/100))|0;
  const trophies:number[]=[];
  while(threshold!==-1&&experience>=threshold){
   const next=table.i32(8*++rank);
   if(rank>255||next!==-1&&next<=threshold)throw Error('Invalid native level experience thresholds');
   threshold=next;
   if(rank===20)trophies.push(27);else if(threshold===-1)trophies.push(34);
  }
  v.setInt32(0x28,experience,true);
  if(rank!==first){v.setUint8(12,rank);v.setUint16(0x24,table.u16(8*rank+4),true);}
  return {advanced:rank!==first,trophies};
 }
 /** 0997D0/0996A0 store the defeat before the controller releases its actor. */
 recordEnemyDefeat(kind:number,event:number,group:number,id:number,actorFlags:number){
  const v=this.view,trophies:number[]=[];
  if(kind<=7){
   const counter=0xe34,previous=v.getInt16(counter,true);
   if(previous!==-1){
    const count=(previous+1)<<16>>16;v.setInt16(counter,count,true);
    if(count===1)trophies.push(13);else if(count===100)trophies.push(14);else if(count===1000)trophies.push(15);
   }
   const mask=v.getUint8(counter+2)|(1<<kind);
   v.setUint8(counter+2,mask);if(mask===255)trophies.push(16);
  }
  if(event<0||group>=100||id>=100||actorFlags&0x20200)return trophies;
  let free=-1;
  for(let at=0x634;at<0xe34;at+=4){
   const recorded=v.getUint16(at,true);
   if(recorded&0x8000){if(free<0)free=at;}
   else if(recorded===event&&v.getUint8(at+2)===group&&v.getUint8(at+3)===id)return trophies;
  }
  if(free<0)throw Error('Native 0996A0 enemy defeat list full');
  v.setUint16(free,event,true);v.setUint8(free+2,group);v.setUint8(free+3,id);
  return trophies;
 }
 /** 099770 checks the same saved tuple from 09F570's defeat condition. */
 isEnemyDefeated(event:number,group:number,id:number){
  if(event<0||group>=100||id>=100)return false;
  const v=this.view;
  for(let at=0x634;at<0xe34;at+=4){
   if(v.getInt16(at,true)===event&&v.getUint8(at+2)===group&&v.getUint8(at+3)===id)return true;
  }
  return false;
 }
 /** 058DE0(1): change the save-backed value once and return the applied delta. */
 changePlayerHealth(delta:number,maximum:number){
  if(!Number.isInteger(delta)||!Number.isInteger(maximum)||maximum<0||maximum>32767)
   throw Error('Invalid player health change');
  const before=this.playerHealth;
  if(before<0)throw Error('Invalid saved player health');
  const applied=delta>0?Math.min(delta,Math.max(0,maximum-before)):Math.max(delta,-before);
  if(!applied)return 0;
  this.view.setInt16(14,before+applied,true);
  return applied;
 }
 /** 058DE0 → 058FF0. Finite stock always refreshes C1020, including at capacity. */
 changeItemStock(id:number,amount:number,maximum:()=>number,refresh:()=>void){
  if(!Number.isInteger(id)||id<0||id>=this.stock.length||!Number.isInteger(amount))throw Error('Invalid native item stock adjustment');
  const previous=this.stock[id];
  if((this.work[22]&4)||previous===-2)return 0;
  if(id>=6){this.stock[id]=-2;return -2;}
  const stock=previous===-1?0:previous;
  const delta=amount>=0?Math.min(maximum()-stock,amount):Math.max(-stock,amount);
  this.stock[id]=stock+delta;
  refresh();
  return delta;
 }
 /** 058DE0(2). BED10 → D0460 only queries 0580B0; its return is discarded. */
 changePlayerBattery(amount:number,maximum:number){
  if(!Number.isInteger(amount)||!Number.isInteger(maximum)||maximum<0||maximum>32767)throw Error('Invalid player battery change');
  const before=this.playerBattery;
  const delta=amount>0?Math.min(Math.max(0,maximum-before),amount):Math.max(-Math.max(0,before),amount);
  if(!delta||(delta>0&&before+1>=maximum&&this.view.getFloat32(0x74,true)>=100))return 0;
  const after=before+delta;
  this.view.setInt16(0x70,after,true);
  if(after===maximum)this.view.setFloat32(0x74,0,true);
  return delta;
 }
 grantItem(kind:number,amount:number,bindings:{kotodama:NativeKotodamaReset;maximumHealth:()=>number;maximumBattery:()=>number;healthChanged:()=>void;inventoryChanged:()=>void}){
  if(kind===1){
   const applied=this.changePlayerHealth(amount,bindings.maximumHealth());
   if(applied)bindings.healthChanged();
   return applied;
  }
  if(kind===2)return this.changePlayerBattery(amount,bindings.maximumBattery());
  const id=itemStockSlots[kind-3];
  if(id===undefined)return 0;
  return this.changeItemStock(id,amount,()=>bindings.kotodama.maximum(this,id),bindings.inventoryChanged);
 }
 get scriptCoordinates():[number,number,number]{return [this.view.getInt16(0x3cc,true),this.view.getInt16(0x3ce,true),this.view.getInt16(0x3d0,true)];}
 setScriptCoordinates(ids:readonly[number,number,number]){if(ids.some(n=>!Number.isInteger(n)||n<0||n>65535))throw Error('Invalid native saved script coordinates');ids.forEach((id,i)=>this.view.setUint16(0x3cc+i*2,id,true));}
 get placementCoordinates():[number,number,number]{return [this.view.getUint16(0x3d2,true),this.view.getUint16(0x3d4,true),this.view.getUint16(0x3d6,true)];}
 setPlacementCoordinates(ids:readonly[number,number,number]){if(ids.some(n=>!Number.isInteger(n)||n<0||n>65535))throw Error('Invalid native placement coordinates');ids.forEach((id,i)=>this.view.setUint16(0x3d2+i*2,id,true));}
 /** 0870E0 prepares the next chapter even if the player declines the save prompt. */
 prepareChapterCompletion(){
  const chapter=this.work[7];
  if(chapter<1||chapter>5)throw Error('Native 0870E0 chapter index unavailable');
  this.setScriptCoordinates([0,0,0]);
  this.setPlacementCoordinates([0,0,0]);
  this.nativeBoot.modeByte=chapter+1;
  this.view.setUint16(4,1,true);
  if(this.view.getUint16(6,true))this.view.setUint16(6,4,true);
 }
 /** B0880 mutates the same save in both ordinary and prompted chapter resets. */
 executeChapterReset(command:LinInstruction,difficulty:number,beginPrompt?:()=>void){
  const p=command.operands;
  if(command.opcode!==0x7030||p[0]!==0||p[1]!==0x2e)return;
  const chapter=p[2]*256+p[3],prompt=p[4]*256+p[5];
  if(!chapter)return;
  if(chapter>6||!Number.isInteger(difficulty)||difficulty<0||difficulty>2)
   throw Error('Native B0880 special chapter reset unavailable');
  if(prompt){
   if(!beginPrompt)throw Error('Native B0880 chapter save prompt owner unavailable');
   beginPrompt();
  }
  resetBootModeZero(this.nativeBoot,this.work,this.chaserSlots);
  this.nativeBoot.modeByte=chapter;
  if(chapter>=2&&chapter<=5)this.chaserSlots[0]=4;
  for(let flag=2038;flag<2038+chapter;flag++)this.flags[flag>>>5]|=1<<(flag&31);
  if(chapter===6)this.view.setUint32(0x594,this.view.getUint32(0x594,true)|[0x30000000,0x50000000,0x90000000][difficulty],true);
  this.bytes.fill(0,0x634,0xe34);
  for(let at=0x634;at<0xe34;at+=4)this.view.setInt16(at,-1,true);
  return {yield:true};
 }
 /** 09A3D0/09A1C0 copy data into existing storage; typed views stay valid. */
 snapshot(){this.checkpoint.set(this.bytes);}restore(){this.bytes.set(this.checkpoint);}
 /** C4700 → 098EC0/09A150. 085C10 later copies the updated checkpoint. */
 recordContinue(maximumHealth:number){
  if(!Number.isInteger(maximumHealth)||maximumHealth<1||maximumHealth>32767)throw Error('Native 09A150 continue health is invalid');
  const checkpoint=new DataView(this.checkpoint.buffer,this.checkpoint.byteOffset,this.checkpoint.byteLength);
  const count=Math.min(99,this.view.getInt32(0x88,true)+1);
  this.view.setInt32(0x88,count,true);checkpoint.setInt32(0x88,count,true);
  this.view.setBigUint64(0x94,checkpoint.getBigUint64(0x94,true),true);
  this.view.setInt16(14,maximumHealth,true);checkpoint.setInt16(14,maximumHealth,true);
 }
 /** 09F570 reads the saved defeat list or publishes checkpoint/HP state. */
 executeScriptSave(command:LinInstruction,worldFlags:number,secondaryFlags:number,machine?:Pick<LinMachine,'file'|'labelOffset'>,globals?:NativeScriptGlobals,recordTrophy?:(id:number)=>void){
  const p=command.operands;
  if(command.opcode!==0x7030||p[0]!==0)return undefined;
  if(p[1]===0x11){
   if(!machine)throw Error('Native 7030/11 LIN owner unavailable');
   const jump=decodeLinInstructionAt(machine.file,command.nextOffset);
   if(jump.opcode!==0x701b)throw Error('Native 7030/11 requires a 701B label');
   const label=machine.labelOffset(jump.operands[0]*256+jump.operands[1]);
   const matched=this.isEnemyDefeated(p[2]*256+p[3],p[4]*256+p[5],p[6]*256+p[7]);
   return {yield:false,nextOffset:matched?jump.nextOffset:label};
  }
  if(p[1]===0x45){
   const slot=p[2]*256+p[3];
   if(slot>=this.work.length)throw Error('Native selector45 work index outside save');
   this.work[slot]=this.playerHealth;
   return {yield:false};
  }
  if(p[1]===0x26){
   const mode=p[2]*256+p[3],slot=p[4]*256+p[5];
   if(mode===2)throw Error('Native B1B60 pending archive selection task unavailable');
   if(mode===1){
    if(slot>=this.work.length)throw Error('Native B1B60 work index outside save');
    // A18F0 uses the same acquisition bits. The pending list excludes
    // entries already marked by the selection task at flags 1050–1063.
    let pending=0;
    for(let id=0;id<14;id++){
     const {acquired,selected}=this.killListStatus(id);
     if(acquired&&!selected)pending++;
    }
    this.work[slot]=pending;
   }
   return {yield:false};
  }
  if(p[1]===0x33||p[1]===0x3b){
   const id=p[2]*256+p[3],arg=p[4]*256+p[5];
   if(p[1]===0x33)this.assignSaveGate(arg,this.hasAcquiredSkill(id),globals);
   else this.setScriptFile(id,arg!==0,globals);
   return {yield:false};
  }
  // 09F570 -> BE1A0 / 09A330. The latter uses raw script awards,
  // without the equipped pickup bonus applied to dropped medals.
  if(p[1]===0x34||p[1]===0x36){
   if(!recordTrophy)throw Error('Native BE1A0 trophy owner unavailable');
   const value=p[2]*256+p[3];
   const trophies=p[1]===0x34?[value]:this.awardMedals(value).trophies;
   for(const trophy of trophies)recordTrophy(trophy);
   return {yield:false};
  }
  if(p[1]!==0x16)return undefined;
  if(!(worldFlags&0x500)&&!(secondaryFlags&0x20)){
   this.setPlacementCoordinates([0,0,0]);
   this.snapshot();
  }
  return {yield:false};
 }
}
/** 085C70 actual call arguments: zero coordinates ->(0,0,signed modeByte),
 * otherwise saved signed16 triple. Branch2000 resumes a world without loading
 * this LIN and must be handled by its actual state owner. */
export function nativeGameEntryScript(coordinates:readonly[number,number,number],modeByte:number,entryFlags:number){
 if(entryFlags&0x2000)throw Error('Native world-resume entry requires023500 owner');
 if(!Number.isInteger(modeByte)||modeByte<0||modeByte>127||coordinates.some(n=>!Number.isInteger(n)||n<0||n>32767))throw Error('Unsupported native script entry coordinates');
 return coordinates.some(Boolean)?[...coordinates] as [number,number,number]:[0,0,modeByte] as [number,number,number];
}
class PrimaryTable {
 readonly data:Uint8Array;readonly view:DataView;readonly base:number;
 constructor(data:Uint8Array){this.data=data;this.view=new DataView(data.buffer,data.byteOffset,data.byteLength);if(data.length<40)throw Error('Native initialization table missing');const base=this.view.getBigUint64(24,true);if(base>BigInt(data.length)||!this.view.getUint32(32,true))throw Error('Invalid initialization primary table');this.base=Number(base);}
 need(offset:number,size:number){if(offset<0||this.base+offset+size>this.data.length)throw Error('Truncated native initialization table');}
 i32(offset:number){this.need(offset,4);return this.view.getInt32(this.base+offset,true);}u16(offset:number){this.need(offset,2);return this.view.getUint16(this.base+offset,true);}
}
/** 09A750 supplies the first signed value of an equipped SKILL64 row. */
export class NativeSkillValues {
 private table:PrimaryTable;
 constructor(source:Uint8Array){this.table=new PrimaryTable(source);}
 get count(){return this.table.view.getUint32(32,true);}
 rewardBook(id:number){
  if(!Number.isInteger(id)||id<0||id>=this.count)throw Error('Native F1B30 skill reward row unavailable');
  this.table.need(id*80+72,1);
  return this.table.data[this.table.base+id*80+72];
 }
 get(game:NativeGameState,id:number){
  if(!Number.isInteger(id)||id<0||id>=64||!game.hasSkill(id))return 0;
  if(id>=this.count)throw Error('Native equipped skill row unavailable');
  return this.table.i32(id*80+4);
 }
 percentageBonus(game:NativeGameState,first:number){
  let total=0;
  for(let id=first;id<first+3;id++){
   const value=this.get(game,id);
   total+=value>0?value-100:value;
  }
  return total;
 }
}
/** 077690 publishes the KOTODAMA64 main, equipment and combination tables. */
export class NativeKotodamaReset {
 private primary:PrimaryTable;private view:DataView;private secondary:number;private count:number;
 constructor(bytes:Uint8Array){this.primary=new PrimaryTable(bytes);this.primary.need(0,224);this.view=this.primary.view;if(bytes.length<52)throw Error('Missing kotodama cost directory');const p=this.view.getBigUint64(40,true);this.count=this.view.getUint32(48,true);if(p>BigInt(bytes.length)||Number(p)+56*this.count>bytes.length)throw Error('Invalid kotodama cost directory');this.secondary=Number(p);}
 value(offset:number){return this.primary.i32(offset);}
 availableShopModifiers(chapter:number){
  if(this.count<32||!Number.isInteger(chapter))throw Error('Native F0260 kotodama shop table unavailable');
  return Array.from({length:32},(_,i)=>i).filter(i=>this.view.getUint8(this.secondary+56*i+17)<=chapter);
 }
 private shopModifierOffset(id:number){
  if(!Number.isInteger(id)||id<0||id>=Math.min(32,this.count))throw Error('Native KOTODAMA64 shop modifier unavailable');
  return this.secondary+56*id;
 }
 shopModifierPrice(id:number){
  const price=this.view.getInt32(this.shopModifierOffset(id)+12,true);
  if(price<0)throw Error('Native KOTODAMA64 modifier price is negative');
  return price;
 }
 shopModifier(id:number,language:number){
  const row=this.shopModifierOffset(id),v=this.view;
  if(!Number.isInteger(language)||language<0||language>=4)throw Error('Native KOTODAMA64 shop language outside 0..3');
  const pointer=v.getBigUint64(row+24+8*language,true);
  if(pointer<1n||pointer>BigInt(v.byteLength-2)||pointer%2n)throw Error('Native KOTODAMA64 modifier name outside source');
  const begin=Number(pointer);
  let end=begin;
  while(end+2<=v.byteLength&&v.getUint16(end,true))end+=2;
  if(end+2>v.byteLength)throw Error('Native KOTODAMA64 modifier name unterminated');
  const name=new TextDecoder('utf-16le').decode(this.primary.data.subarray(begin,end));
  return {id,name,attack:v.getInt32(row,true),capacity:v.getInt32(row+4,true),rate:v.getUint8(row+8),
   price:this.shopModifierPrice(id),recommended:!!v.getUint8(row+16),chapter:v.getUint8(row+17),
   defaultOrder:v.getUint8(row+(language===3?21:22))};
 }
 private validateWeapon(id:number){if(!Number.isInteger(id)||id<0||id>=8)throw Error('Native kotodama id outside0..7');}
 private multiplier(left:number,right:number){
  if(left<0||right<0)return 1;
  const view=this.view,size=view.byteLength;
  if(size<68)throw Error('Native kotodama combination table missing');
  const base=view.getBigUint64(56,true),count=view.getUint32(64,true);
  if(base>BigInt(size)||Number(base)+16*count>size||left>=count)throw Error('Invalid kotodama combination table');
  const row=Number(base)+16*left,word=4*(right>>>5),bit=1<<(right&31);
  for(const column of [8,0]){
   const flags=view.getBigUint64(row+column,true);
   if(!flags||flags+BigInt(word+4)>BigInt(size))throw Error('Invalid kotodama combination bitset');
   if(view.getUint32(Number(flags)+word,true)&bit)return column?1.5:Math.fround(1.2);
  }
  return 1;
 }
 private modifier(state:NativeGameState,id:number,field:0|4|8){
  const left=state.equipment[id*2],right=state.equipment[id*2+1];
  let sum=0;
  for(const item of [left,right])if(item>=0){
   if(item>=this.count)throw Error('Native equipped kotodama record missing');
   const at=this.secondary+56*item+field;
   sum=(sum+(field===8?this.view.getInt8(at):this.view.getInt32(at,true)))|0;
  }
  if(field===8)sum=(sum<<24)>>24;
  return Math.trunc(Math.fround(Math.fround(sum)*this.multiplier(left,right)));
 }
 /** 05E9D0/099280. The unlimited work bit takes precedence over equipment. */
 maximum(state:NativeGameState,id:number){this.validateWeapon(id);return state.work[22]&4?-1:(this.primary.i32(id*4)+this.modifier(state,id,4))|0;}
 /** 05E210/0991A0, before target-specific defense and powered-shot overrides. */
 damage(state:NativeGameState,id:number){this.validateWeapon(id);return (this.primary.i32(32+id*4)+this.modifier(state,id,0))|0;}
 /** 056F56 reads the same weapon-five base and equipment modifier as 05E210. */
 controlDuration(state:NativeGameState){return Math.trunc(this.damage(state,5)/10);}
 /** 054A94 adds the original base 32 in AL before 022E20 takes a byte. */
 shotMotionRate(state:NativeGameState,id:number){this.validateWeapon(id);return (32+this.modifier(state,id,8))&0xff;}
 reset(state:NativeGameState){const table=this.primary;
  for(let i=0;i<8;i++){const raw=table.i32(192+i*4);state.stock[i]=table.i32(i*4)===-1&&raw!==-1?-2:raw;}
  // 09A000 clears each slot before reading the remaining equipment's cost.
  for(let i=0;i<8;i++)for(let side=0;side<2;side++){state.equipment[i*2+side]=-1;const maximum=(table.i32(i*4)+this.modifier(state,i,4))|0;if(state.stock[i]>maximum)state.stock[i]=maximum;}
  const v=new DataView(state.bytes.buffer,state.bytes.byteOffset,state.bytes.length);v.setUint16(0x12,0,true);v.setUint8(0xd,0);
 }
}
export type NativeNewGameResources={params:Uint8Array;level:Uint8Array;kotodama:NativeKotodamaReset;settings:{word:number}};
export type NativeNewGameBindings={unlockTrophy:(id:number)=>void;hideHealthHud:()=>void};
/** 099A90 complete storage-write order with required external owners.
 * Required trophy/HUD actions are not replaced by successful noops. This
 * function does not perform097AA0's menu/audio/difficulty/mode transition. */
export function resetNativeGameStorage(state:NativeGameState,aux:NativeGameAux,resources:NativeNewGameResources,bindings:NativeNewGameBindings){
 const params=new PrimaryTable(resources.params),level=new PrimaryTable(resources.level);params.need(0,774);level.need(0,14);if(!Number.isInteger(resources.settings.word)||resources.settings.word<0||resources.settings.word>65535)throw Error('Native settings word required');if(typeof bindings.unlockTrophy!=='function'||typeof bindings.hideHealthHud!=='function')throw Error('Native trophy/HUD initialization owners required');
 const b=state.bytes,v=new DataView(b.buffer,b.byteOffset,b.byteLength),at=(address:number)=>address-BASE,zero=(address:number,length:number)=>b.fill(0,at(address),at(address)+length),u16=(address:number,n:number)=>v.setUint16(at(address),n,true),u32=(address:number,n:number)=>v.setUint32(at(address),n,true);
 zero(0x7b936c,0x64);zero(0x7b93d0,20);zero(0x7b93ec,0x11c);zero(0x7b9508,0x224);zero(0x7b972c,0x1cc);u32(0x7b9364,262145);u16(0x7b9368,0);
 // The bonus flags in7B93F4 were cleared by the preceding memset: initial
 // life therefore takes PARAMS+16, without invented starting HP values.
 b[at(0x7b936c)]=1;u16(0x7b936e,params.u16(16));u16(0x7b9384,level.u16(12));if(level.i32(8)===-1)bindings.unlockTrophy(34);bindings.hideHealthHud();
 u16(0x7b93d0,params.u16(772));u32(0x7b93d4,0);resources.kotodama.reset(state);state.equipment.fill(-1);u16(0x7b9372,0);zero(0x7b93e4,8);state.nativeBoot.counter1=0;aux.modeByte=0;
 zero(0x7ba294,0x30804);for(let address=0x7ba298;address<0x7eaa98;address+=776)u16(address,-1000);for(let address=0x7b9994;address<0x7ba194;address+=4)u16(address,-1);aux.auxiliaryByte=0;
 // 098100 reads the live settings word after the preceding subsystem calls.
 u16(0x7b936a,resources.settings.word);
 u32(0x7b93cc,0x3f800000);
 for(let i=0;i<2;i++){zero(0x7b98f8+i*10,9);zero(0x7b990c+i*4,3);u16(0x7b9914+i*3,0);}
 u32(0x7b93ec,v.getUint32(at(0x7b93ec),true)|0x800000);u32(0x7b93fc,v.getUint32(at(0x7b93fc),true)|0x800000);b[0]=0;u32(0x7b991c,0);
 // A6280 sets100 flags1380..1479. None intersects7017's special cases.
 for(let id=1380;id<=1479;id++)state.flags[id>>>5]|=1<<(id&31);
 aux.optionsTag=3;
}
