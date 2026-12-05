/** Steam 003C90: native table-driven AI selection. The actor state machine,
 * perception and action executor supply predicates; unknown predicates stop.
 * This module does not substitute a generic chase controller. */
export type AiAction={id:number;argument:number;stage:'before'|'choice'|'after'};
export type AiSelectionInput={characterId:number;targetMode:0|1|2|3|4;difficulty:0|1|2;distanceSquared:number;near:number;far:number;condition(id:number,operand:number):boolean|undefined;criterion(id:number):boolean|undefined;roll():number};
class Reader{
 b:Uint8Array;v:DataView;constructor(b:Uint8Array){this.b=b;this.v=new DataView(b.buffer,b.byteOffset,b.byteLength);}
 need(o:number,n:number){if(!Number.isSafeInteger(o)||o<0||n<0||o+n>this.b.length)throw new Error('AI table outside source');}
 u32(o:number){this.need(o,4);return this.v.getUint32(o,true);}i16(o:number){this.need(o,2);return this.v.getInt16(o,true);}
 i32(o:number){this.need(o,4);return this.v.getInt32(o,true);}
 ptr(o:number){this.need(o,8);const n=this.v.getBigUint64(o,true);if(n>BigInt(this.b.length))throw new Error('AI pointer outside source');return Number(n);}
 table(index:number,stride:number){if(!Number.isInteger(index)||index<0||index>=this.u32(0))throw new Error('Invalid AI subtable');const base=this.ptr(24+16*index),count=this.u32(32+16*index);this.need(base,count*stride);return {base,count};}
}
export class NativeAiSelection{
 private choice:Reader;private characters:Reader;private actions:Reader;
 constructor(choice:Uint8Array,characters:Uint8Array,actions:Uint8Array){this.choice=new Reader(choice);this.characters=new Reader(characters);this.actions=new Reader(actions);}
 select(input:AiSelectionInput,emitAction?:(action:AiAction)=>void):{table:number;group:number;criterion:number;actions:AiAction[]}|null{
  if(!Number.isInteger(input.characterId)||input.characterId<5||![0,1,2,3,4].includes(input.targetMode)||![0,1,2].includes(input.difficulty)||![input.distanceSquared,input.near,input.far].every(Number.isFinite)||input.distanceSquared<0||input.near<0||input.far<input.near)throw new Error('Explicit native AI state required');
  const c=this.choice.table(0,20);let index=input.characterId-5;if(index>=c.count)index=0;const table=this.choice.u32(c.base+20*index+4*input.targetMode)-1;if(table<0)return null;
  const t=this.characters.table(table,36);let group=-1,criterion=-1,stop=false;
  const required=(value:boolean|undefined,label:string)=>{if(value===undefined)throw new Error('Unrecovered AI '+label);return value;};
  for(let row=1;row<t.count&&row<=21&&!stop;row++){
   const at=t.base+row*36,condition=this.characters.i16(at);if(condition===-1)break;
   if(condition!==8&&!required(input.condition(condition,this.characters.i16(at+2)),'condition '+condition))continue;
   for(let col=0;col<16;col++){
    const kind=this.characters.i16(t.base+4+col*2),action=this.characters.i16(at+4+col*2);if(kind===-1)break;if(!action)continue;
    const close=Math.fround(input.near*input.near),far=Math.fround(input.far*input.far),d=Math.fround(input.distanceSquared);
    const matches=kind===1?close>d:kind===2?d>=close&&far>=d:kind===3?d>far:required(input.criterion(kind),'criterion '+kind);
    if(!matches)continue;group=action;criterion=kind;if(action!==-1)stop=true;break;
   }
  }
  if(group===-1)return null;const a=this.actions.table(0,132);if(group<0||group>=a.count)throw new Error('Invalid AI action group');const base=a.base+132*group,out:AiAction[]=[];
  const roll=()=>{const n=input.roll();if(!Number.isInteger(n)||n<1||n>100)throw new Error('AI roll must be in 1..100');return n;};
  // Native dispatch is synchronous: an action can consume RNG before the
  // next selection roll. Executing the whole returned plan later changes AI.
  const action=(at:number,stage:AiAction['stage'])=>{const entry={id:this.actions.i16(at),argument:this.actions.i32(at+8),stage};out.push(entry);emitAction?.(entry);};
  for(let j=0;j<3;j++){const at=base+j*12;if(this.actions.i16(at+2+2*input.difficulty)>=roll())action(at,'before');}
  const pick=roll();let sum=0;for(let j=0;j<5;j++){const at=base+36+j*12;sum+=this.actions.i16(at+2+2*input.difficulty);if(sum>=pick){action(at,'choice');break;}}
  for(let j=0;j<3;j++){const at=base+96+j*12;if(this.actions.i16(at+2+2*input.difficulty)>=roll())action(at,'after');}
  return {table,group,criterion,actions:out};
 }
}
