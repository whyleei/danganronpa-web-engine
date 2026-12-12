const BASE=0x760750,HEADER=0x7ba294-BASE,ROWS=HEADER+4,ROW_BYTES=776,CAPACITY=256;
const SPEAKER=0x769af0-BASE,VOICE=0x769af8-BASE;

/** A2870 writes the same save-backed history during display and event exit. */
export class NativeDialogueHistory {
 private readonly bytes:Uint8Array;
 private readonly view:DataView;
 private readonly standardRule:(speaker:number)=>boolean;
 constructor(bytes:Uint8Array,standardRule:(speaker:number)=>boolean){
  if(bytes.byteLength<ROWS+ROW_BYTES*CAPACITY)throw Error('Native dialogue history storage unavailable');
  this.bytes=bytes;this.view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);this.standardRule=standardRule;
 }
 setSpeaker(speaker:number){this.view.setInt32(SPEAKER,speaker,true);}
 setVoice(speaker:number,bank:number,line:number){
  this.view.setInt32(VOICE,speaker,true);this.view.setInt32(VOICE+4,bank,true);this.view.setInt32(VOICE+8,line,true);
 }
 get count(){return this.view.getUint16(HEADER+2,true);}
 /** C2660's downward page check addresses the saved array directly. */
 hasPhysicalEntry(slot:number){
  const count=this.count,next=this.view.getUint16(HEADER,true);
  if(!Number.isInteger(slot)||slot<0||slot>=CAPACITY||count>CAPACITY||next>=CAPACITY)
   throw Error('Native dialogue history slot outside saved ring');
  const first=(next-count+CAPACITY)%CAPACITY;
  return (slot-first+CAPACITY)%CAPACITY<count&&this.view.getInt16(ROWS+slot*ROW_BYTES,true)!==-1000;
 }
 /** C2300 starts at the newest four entries, using the saved ring cursor. */
 read(index:number){
  const count=this.count,next=this.view.getUint16(HEADER,true);
  if(count>CAPACITY||next>=CAPACITY||!Number.isInteger(index)||index<0||index>=count)
   throw Error('Native dialogue history index outside saved ring');
  const row=ROWS+ROW_BYTES*((next-count+index+CAPACITY)%CAPACITY);
  let sourceText='';
  for(let at=row+8;at<row+ROW_BYTES;at+=2){
   const code=this.view.getUint16(at,true);
   if(!code)break;
   sourceText+=String.fromCharCode(code);
  }
  const speaker=this.view.getInt16(row,true),line=this.view.getInt16(row+6,true);
  const voice=line<0?null:{speaker:this.view.getInt16(row+2,true),bank:this.view.getInt16(row+4,true),line,volume:100};
  return {speaker,sourceText,voice};
 }
 recordDisplayed(source:string){
  if(!(this.view.getUint16(0x76075e-BASE,true)&1)&&!this.bytes[0x76a194-BASE]&&!this.bytes[0x76a195-BASE])this.record(source);
 }
 record(source:string){
  const v=this.view,speaker=v.getInt32(SPEAKER,true),id=speaker<0?72:speaker;
  const voiceId=id>=21&&id<=26?20:id>=28&&id<=53?27:id;
  const standard=this.standardRule(voiceId),alternateColor=speaker>=0&&!this.standardRule(speaker);
  const fontPrefix=standard?'':'#I2#.',colors:number[]=[];
  let text='',lines=0,units=0;
  // AB620 mode 1 translates CLT directives to persistent font-rule tokens.
  for(let at=0;at<source.length;units++){
   const ch=source[at++];
   if(ch!=='<'){text+=ch;lines+=Number(ch==='\n');continue;}
   if(!source.startsWith('CLT',at))continue;
   const token=/^CLT\s*(\d*)>/.exec(source.slice(at));
   if(!token)throw Error('Native AB620 invalid history text color');
   at+=token[0].length;
   if(token[1])colors.push(Number(token[1]));
   else colors.pop();
   const color=colors.at(-1)??v.getInt8(0x76a191-BASE);
   if(color>=0){
    const rule=color===4?10:color===6?9:color===3?(alternateColor?6:2):(alternateColor?5:1);
    text+='#R'+String(rule).padStart(2,'0')+'#.';
   }
  }
  text=fontPrefix+text;
  if(lines>1){
   const first=text.indexOf('\n'),priorRule=[...text.slice(0,first).matchAll(/#R(\d{1,2})/g)].at(-1)?.[1];
   text=text.slice(0,first+1)+fontPrefix+(priorRule===undefined?'':'#R'+priorRule.padStart(2,'0')+'#.')+text.slice(first+1);
  }
  const slot=v.getUint16(HEADER,true),count=v.getUint16(HEADER+2,true);
  if(slot>=CAPACITY||count>CAPACITY||text.length>=(ROW_BYTES-8)/2)throw Error('Native A2870 dialogue history outside storage');
  const row=ROWS+ROW_BYTES*slot,line=v.getInt32(VOICE+8,true),voiceSpeaker=v.getInt32(VOICE,true);
  this.bytes.fill(0,row,row+ROW_BYTES);
  v.setInt16(row,id,true);
  if((voiceSpeaker===voiceId||id===73||id===74)&&line>=0){
   v.setInt16(row+2,voiceSpeaker,true);v.setInt16(row+4,v.getInt16(VOICE+4,true),true);v.setInt16(row+6,line,true);
   v.setInt32(VOICE+8,-1,true);
  }else v.setInt16(row+6,-1,true);
  for(let i=0;i<text.length;i++)v.setUint16(row+8+2*i,text.charCodeAt(i),true);
  v.setUint16(HEADER,(slot+1)%CAPACITY,true);v.setUint16(HEADER+2,Math.min(count+1,CAPACITY),true);
  v.setUint8(0x76709b-BASE,0);
  v.setInt32(0x767090-BASE,0,true);
  const clock=v.getInt32(0x802c9c-BASE,true);
  v.setInt32(0x767084-BASE,v.getInt32(0x767084-BASE,true)+Math.imul(clock,units),true);
 }
}
