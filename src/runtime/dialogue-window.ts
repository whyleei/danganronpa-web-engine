import type {NativeLocalizedTextTable} from './scene-data.ts';
import type {NativeUiQuadWork} from './native-ui-resource.ts';
/** Native dialogue presentation data. Steam E3110/E33F0/7E420/7D590,
 * B8F30/B8BF0/B91B0. This is the checked LLFS-v3 subset used by msg_*.pak,
 * not a general Flash or ActionScript interpreter. */
class Data {
 readonly b:Uint8Array;readonly v:DataView;
 constructor(b:Uint8Array){this.b=b;this.v=new DataView(b.buffer,b.byteOffset,b.byteLength);}
 need(p:number,n:number){if(!Number.isSafeInteger(p)||!Number.isSafeInteger(n)||p<0||n<0||p+n>this.b.length)throw new Error('Native dialogue data outside source');}
 u16(p:number){this.need(p,2);return this.v.getUint16(p,true);}i16(p:number){this.need(p,2);return this.v.getInt16(p,true);}u32(p:number){this.need(p,4);return this.v.getUint32(p,true);}i32(p:number){this.need(p,4);return this.v.getInt32(p,true);}
 ptr(p:number){this.need(p,8);const n=this.v.getBigUint64(p,true);if(n>BigInt(this.b.length))throw new Error('Native dialogue pointer outside source');return Number(n);}
 str(p:number,end:number){this.need(p,end-p);let at=p;while(at<end&&this.b[at])at++;if(at===end)throw new Error('Unterminated native UI label');return new TextDecoder().decode(this.b.subarray(p,at));}
}
export const NATIVE_DIALOGUE_VIEW={width:960,height:544,textX:51,textY:455} as const;
export const NATIVE_DIALOGUE_FILES={window:'data/_flash/msg_pl.pak',name:'data/_flash/ha/msg_name.pak',indicator:'data/_flash/msg_icon.pak',autoIndicator:'data/_flash/msg_pl_auto.pak',names:'data/_scr/chr_name.bnu',fontRules:'data/_dat/Font_Rule64.bnd',oneShotGroups:'data/_dat/oneshot64.bnd',fontNames:['FontNormal','FontDeco','FontKids']} as const;
export function nativeUiPak(data:Uint8Array):Uint8Array[]{const d=new Data(data),count=d.u32(0);if(count<1||count>64)throw new Error('Invalid UI PAK count');d.need(4,count*4);const out:Uint8Array[]=[];let previous=4+count*4;for(let i=0;i<count;i++){const at=d.u32(4+4*i),end=i+1<count?d.u32(8+4*i):data.length;if(at<previous||end<at)throw new Error('Invalid UI PAK member range');d.need(at,end-at);out.push(data.subarray(at,end));previous=end;}return out;}
/** 127ED0: Fs/Ff use DXGI28 (RGBA); FS/FF use DXGI87 (BGRA).
 * Header12, optional256-entry palette, then linear texels. This decoder
 * returns browser RGBA. 127BF0 transforms indexed palettes before expansion. */
export function decodeNativeUiTexture(data:Uint8Array,sepia=false){
 const d=new Data(data);d.need(0,12);const signature=new TextDecoder().decode(data.subarray(0,4)),variant=new TextDecoder().decode(data.subarray(4,6));
 if(signature!=='SHTX'||!['FS','FF','Fs','Ff'].includes(variant))throw new Error('Unsupported native UI texture');
 const width=d.u16(6),height=d.u16(8),indexed=variant==='FS'||variant==='Fs',bgra=variant==='FS'||variant==='FF',count=width*height,end=12+(indexed?1024:0)+count*(indexed?1:4);
 if(!width||!height||width>4096||height>4096||data[10]>15||data[11]>15||2**data[10]!==width||2**data[11]!==height||data.length<end||data.length-end>=16||data.subarray(end).some(n=>n!==0))throw new Error('Invalid native UI texture size');
 const palette=sepia&&indexed?new Uint8ClampedArray(1024):null;
 if(palette){
  const tone=(luma:number,bias:number)=>Math.trunc(8*Math.trunc((luma+bias)/0x100000)/10);
  for(let i=0;i<1024;i+=4){
   const low=data[12+i],green=data[13+i],high=data[14+i];
   const red=bgra?high:low,blue=bgra?low:high;
   const luma=1024*(306*red+601*green+117*blue);
   palette[i]=(low>>2)+tone(luma,26623440);
   palette[i+1]=(green>>2)+tone(luma,-6123303);
   palette[i+2]=(high>>2)+tone(luma,-37077975);
   palette[i+3]=data[15+i];
  }
 }
 const rgba=new Uint8ClampedArray(count*4);
 for(let i=0;i<count;i++){
  const o=4*i;
  if(palette){
   const p=4*data[1036+i];
   rgba[o]=palette[p];rgba[o+1]=palette[p+1];rgba[o+2]=palette[p+2];rgba[o+3]=palette[p+3];
  }else{
   const p=indexed?12+4*data[1036+i]:12+4*i;
   rgba[o]=data[p+(bgra?2:0)];rgba[o+1]=data[p+1];rgba[o+2]=data[p+(bgra?0:2)];rgba[o+3]=data[p+3];
  }
 }
 return {width,height,rgba};
}
export type NativeGlyph={codepoint:number;index:number;x:number;y:number;width:number;height:number};
export class NativeBitmapFont {
 private d:Data;private count:number;private map:number;private records:number;private glyphCount:number;
 readonly atlasWidth:number;readonly atlasHeight:number;
 constructor(data:Uint8Array,atlasWidth:number,atlasHeight:number){const d=this.d=new Data(data);if(d.u32(0)!==0x53704674||d.u32(4)!==4)throw new Error('Unsupported native font table');this.glyphCount=d.u32(8);this.records=d.u32(12);this.count=d.u32(16);this.map=d.u32(20);this.atlasWidth=atlasWidth;this.atlasHeight=atlasHeight;if(this.count>65536||this.glyphCount>65535||!atlasWidth||!atlasHeight)throw new Error('Native font count limit');d.need(this.map,this.count*2);d.need(this.records,this.glyphCount*16);}
 glyph(codepoint:number):NativeGlyph{const d=this.d;let cp=codepoint;if(!Number.isInteger(cp)||cp<=0||cp>=this.count||d.u16(this.map+2*cp)===65535)cp=8801;if(cp>=this.count)throw new Error('Native font fallback missing');const index=d.u16(this.map+cp*2);if(index>=this.glyphCount)throw new Error('Native font glyph missing');const at=this.records+16*index,x=d.u16(at+2),y=d.u16(at+4),width=d.u16(at+6),height=d.u16(at+8);if(!width||!height||x+width>this.atlasWidth||y+height>this.atlasHeight)throw new Error('Native glyph outside atlas');return {codepoint:cp,index,x,y,width,height};}
}
export type NativeFontRule={id:number;font:number;outline:number;size:number;lineGap:number;color:number;outlineColor:number};
export class NativeFontRules {private d:Data;private base:number;readonly count:number;
 constructor(data:Uint8Array,language=0){this.d=new Data(data);if(!Number.isInteger(language)||language<0||language>=this.d.u32(0))throw new Error('Invalid native font language');this.base=this.d.ptr(24+16*language);this.count=this.d.u32(32+16*language);if(this.count>1024)throw new Error('Native font rule limit');this.d.need(this.base,this.count*24);}
 rule(id:number,colorVariant=0):NativeFontRule{if(!Number.isInteger(id)||id<0||id>=this.count||!Number.isInteger(colorVariant)||colorVariant<0||colorVariant>2)throw new Error('Native font rule missing');const at=this.base+id*24,d=this.d;return {id,font:d.b[at],outline:d.b[at+1],size:d.i16(at+2),lineGap:d.i16(at+4),color:d.u32(at+8+4*colorVariant),outlineColor:d.u32(at+20)};}
}
export type NativeTextGlyph={glyph:NativeGlyph;font:number;rule:NativeFontRule;x:number;y:number;width:number;height:number};
/** AB9A0 selects the normal rule from the PARAMS64 speaker row; AB620 uses
 * the same row for its CLT color commands. */
export function nativeDialogueSpeakerStyle(params:Uint8Array){
 const d=new Data(params),table=d.ptr(24)+948;
 return (speaker:number)=>({
  speakerAlternate:Number.isInteger(speaker)&&speaker>=0&&d.i32(table+4*speaker)!==1,
  baseRule:speaker===75?1:undefined,
  nativeLineScale:50
 });
}
/** Normal #l50#. sets line spacing. CLT maps to the recovered font rules,
 * never CSS's generic font or named colors. Native coordinates are1/16px. */
export function layoutNativeDialogue(source:string,rules:NativeFontRules,fonts:ReadonlyMap<number,NativeBitmapFont>,options:{visibleGlyphs?:number;speakerAlternate?:boolean;x?:number;y?:number;baseRule?:number;colorVariant?:number;nativeLineScale?:number;lineSpacing?:number;lineGap?:number;centerLines?:number}={}):{glyphs:NativeTextGlyph[];endX:number;endY:number;maxWidth:number}{
 const speakerRule=options.speakerAlternate?5:1;
 let rule=rules.rule(options.baseRule??speakerRule,options.colorVariant),x=16*(options.x??51),y=16*(options.y??455),visible=0;
 const start=x,out:NativeTextGlyph[]=[],stack:number[]=[];
 const normal=options.nativeLineScale===undefined?(options.baseRule??speakerRule):speakerRule;
 let firstGlyph=0,maxWidth=0,spacing=0,horizontalSize:number|undefined;
 const centerLine=()=>{
  maxWidth=Math.max(maxWidth,Math.trunc((x-start-32)/16));
  if(options.centerLines===undefined)return;
  const dx=Math.trunc((options.centerLines-(x-start)/16)/2)-start/16;
  for(let i=firstGlyph;i<out.length;i++)out[i].x+=dx;
  firstGlyph=out.length;
 };
 const select=(id:number)=>rules.rule(id===3?(options.speakerAlternate?6:2):id===4?10:id===6?9:normal);
 // B7F50 locks the #l step using the initial rule. B9610 scales it at each LF.
 const nativeLineStep=options.nativeLineScale===undefined?undefined:Math.trunc(Math.trunc(14*Math.trunc(1000*rule.size/30)/15)*options.nativeLineScale/1000);
 for(let at=0;at<source.length;){
  if(source[at]==='<'){const m=/^<CLT\s*(\d*)>/.exec(source.slice(at));if(!m)throw new Error('Unsupported native dialogue text control');if(m[1]){stack.push(Number(m[1]));rule=select(Number(m[1]));}else{if(!stack.length)throw new Error('Native dialogue color stack underflow');stack.pop();rule=select(stack.at(-1)??0);}at+=m[0].length;continue;}
  if(source[at]==='#'){
   // B9610 dispatches R (rule), c (RGB), i (spacing), u (horizontal scale), and . (delimiter).
   const control=/^#(?:R(\d+)(?:\.(\d+))?|c([0-9a-fA-F]{1,3})|i(-?\d+)|u(\d+)|I(\d+)|\.)/.exec(source.slice(at));
   if(control){
    if(control[1]){rule=rules.rule(Number(control[1]),Number(control[2]??0));horizontalSize=undefined;}
    else if(control[3]){
     const rgb=parseInt(control[3],16);
     rule={...rule,color:(rgb&0xf00)<<12|(rgb&0xf0)<<8|(rgb&0xf)<<4};
    }else if(control[4])spacing=16*Number(control[4]);
    else if(control[5])horizontalSize=10*Number(control[5]);
    else if(control[6])rule={...rule,font:Number(control[6])}; // B7F30 changes the glyph bank until the next rule.
    at+=control[0].length;continue;
   }
  }
  const cp=source.codePointAt(at)!;at+=cp>65535?2:1;if(cp===13)continue;const size=Math.trunc(1000*rule.size/30),scale=Math.trunc(8*size/15);
  if(cp===10){
   centerLine();x=start;
   if(nativeLineStep!==undefined)y+=Math.trunc(Math.trunc(16*14*size/15)*(nativeLineStep+rule.lineGap)/1000);
   else y+=options.lineSpacing===undefined?Math.trunc(Math.trunc(16*14*size/15)*((options.lineGap??30)+rule.lineGap)/1000):16*options.lineSpacing;
   continue;
  }
  if(visible++>=(options.visibleGlyphs??Infinity))break;
  if(cp===32||cp===12288){x+=(cp===32?128:256)+32+spacing;continue;}
  const font=fonts.get(rule.font);if(!font)throw new Error('Native font atlas not loaded: '+rule.font);
  const glyph=font.glyph(cp),horizontalScale=Math.trunc(8*(horizontalSize??size)/15);
  const width=Math.trunc(16*glyph.width*horizontalScale/1000),height=Math.trunc(16*glyph.height*scale/1000);
  out.push({glyph,font:rule.font,rule,x:x/16,y:(y+Math.trunc(32*size/1000))/16,width:width/16,height:height/16});x+=width+32+spacing;
 }centerLine();return {glyphs:out,endX:x/16,endY:y/16,maxWidth};
}

/** 09BE30 measures only the new line for a centered page; the same origin
 * applies to the retained text. Measure with B8870's rule 1. */
export function nativeScriptDialogueOrigin(sample:{x:number;y:number;nativeLineScale:number;centerSource?:string},
 rules:NativeFontRules,fonts:ReadonlyMap<number,NativeBitmapFont>,width:number){
 const {x,y,nativeLineScale,centerSource}=sample;
 const left=centerSource===undefined?x:Math.trunc((width-layoutNativeDialogue(centerSource,rules,fonts,{baseRule:1}).maxWidth)/2);
 return {x:left,y,nativeLineScale,baseRule:1};
}

/** A3530 loads the Steam BND. B2C30 walks 40-byte rows and wraps at a negative speaker. */
type OneShotGroupRow={speakerId:number;texts:readonly string[];voice:{speaker:number;bank:number;line:number;volume:number}|null};
export class NativeOneShotGroups {
 private readonly rows:(readonly OneShotGroupRow[]|null)[]=[];
 constructor(bytes:Uint8Array){
  const d=new Data(bytes),payloadEnd=d.u32(8),table=d.ptr(24),count=d.u32(32);
  d.need(0,payloadEnd);
  if(table<40||table+count*8>payloadEnd)throw new Error('Invalid native ONESHOT group table');
  const decoder=new TextDecoder('utf-16le',{ignoreBOM:true});
  for(let group=0;group<count;group++){
   let at=d.ptr(table+8*group);
   if(!at){this.rows.push(null);continue;}
   if(at<table+count*8)throw new Error('Invalid native ONESHOT row pointer');
   const rows:OneShotGroupRow[]=[];
   while(at+40<=payloadEnd&&d.i16(at)>=0){
    const speakerId=d.i16(at),line=d.i16(at+2),texts:string[]=[];
    for(let lang=0;lang<4;lang++){
     const start=d.ptr(at+8+lang*8);
     let end=start;
     if(!start||start%2)throw new Error('Invalid native ONESHOT text pointer');
     while(end+2<=payloadEnd&&d.u16(end))end+=2;
     if(end+2>payloadEnd)throw new Error('Unterminated native ONESHOT text');
     texts.push(decoder.decode(bytes.subarray(start,end)));
    }
    rows.push({speakerId,texts,voice:line<0?null:{speaker:speakerId,bank:7,line,volume:100}});
    at+=40;
   }
   if(at+2>payloadEnd||d.i16(at)>=0||!rows.length)throw new Error('Invalid native ONESHOT group terminator');
   this.rows.push(rows);
  }
 }
 group(group:number){
  const rows=this.rows[group];
  if(!rows)throw new Error('Native ONESHOT random group unavailable: '+group);
  return rows;
 }
 select(group:number,language:number,random:(minimum:number,maximum:number)=>number){
  const rows=this.group(group);
  if(!Number.isInteger(language)||language<0||language>=4)throw new Error('Native ONESHOT language unavailable: '+language);
  const {speakerId,texts,voice}=rows[random(100,1000)%rows.length];
  return {speakerId,sourceText:texts[language],voice};
 }
}

/** A3530/B2C30/AF430 use the position table and a separate portrait UV array. */
export class NativeOneShotLayout {
 private readonly layout:Data;
 private readonly portraits:Data;
 private readonly params:Data;
 private readonly paramBase:number;
 constructor(layout:Uint8Array,portraits:Uint8Array,params:Uint8Array){
  this.layout=new Data(layout);
  this.portraits=new Data(portraits);
  this.params=new Data(params);
  this.paramBase=this.params.ptr(24);
  this.layout.need(8,28*73);
  this.portraits.need(0,16*23);
 }
 row(speaker:number,lineCount:number){
  if(!Number.isInteger(speaker)||speaker<0||speaker>255||lineCount<1||lineCount>2)throw Error('Native B2C30 oneshot layout variant unavailable');
  const line=lineCount-1,portraitAt=16*(speaker<18?speaker:speaker===55?20:speaker===56?21:speaker===73||speaker===74?22:18);
  const icon=8+28*line,text=8+28*(line===0?12:47);
  const iconY=this.layout.i16(icon+8);
  const [u,v,width,height]=[0,2,4,6].map(i=>this.portraits.i16(portraitAt+i));
  if(u<0||v<0||width<=0||height<=0)throw Error('Native cicon UV rectangle invalid');
  const baseRule=this.params.i32(this.paramBase+948+4*speaker)===1?11:12;
  return {u,v,width,height,x:this.layout.i16(icon+6),y:iconY,
   textX:this.layout.i16(text+6),textY:this.layout.i16(text+8),lineSpacing:this.layout.i16(8+28*72+8)-this.layout.i16(8+28*47+8),
   baseRule,slideIn:16*(this.layout.u16(2)+16-iconY)};
 }
}

export const NATIVE_PICKUP_NOTICE_FILES={items:'data/_dat/item64.bnd',strings:'data/_dat/strings64.bnd',layout:'data/_scr/ONESHOT.bnl',texture:'data/_tex_pc/shd01.btx'} as const;

/** 05D7C0 → A4950 is a short, non-modal text window in the common UI pass. */
export class NativePickupNotice {
 private readonly layout:Data;
 private readonly items:NativeLocalizedTextTable;
 private readonly strings:NativeLocalizedTextTable;
 private readonly language:number;
 private text:string|null=null;
 private ticks=0;
 constructor(layout:Uint8Array,items:NativeLocalizedTextTable,strings:NativeLocalizedTextTable,language:number){
  this.layout=new Data(layout);this.layout.need(8+98*28,4*28);
  this.items=items;this.strings=strings;this.language=language;
 }
 get active(){return this.text!==null;}
 show(kind:number){
  const id=kind===1?238:kind>=3&&kind<=8?241:kind===9||kind===10?244:kind===11?253:kind>=16&&kind<=18?247:252;
  const template=this.strings.read(id,this.language)??this.strings.read(id,0);
  if(!template)throw Error(`Native 05D7C0 rejection text ${id} unavailable`);
  const name=kind===1?'':this.items.read(kind,this.language);
  if(name===null)throw Error(`Native 05D7C0 item name ${kind} unavailable`);
  this.text=kind===1?template:this.language?template.replace(/\u25cb\u25cb?/g,()=>name):name+template;
  this.ticks=3840;
 }
 clear(){this.text=null;this.ticks=0;}
 advance(delta:number){if(this.text===null)return;if(this.ticks>0)this.ticks-=delta;else this.clear();}
 /** A4950 measures at 80%, removes trailing glyph spacing, then centers
  * the three SHD01 regions in the original logical viewport. */
 sample<T>(fonts:ReadonlyMap<number,NativeBitmapFont>,rules:NativeFontRules,texture:NonNullable<NativeUiQuadWork<T>['texture']>){
  const sourceText=this.text;
  if(sourceText===null)return null;
  const baseRule=11,empty={x:0,y:0,baseRule},d=this.layout,at=8+98*28;
  const measured=Math.trunc(layoutNativeDialogue(sourceText,rules,fonts,empty).endX-2);
  const widths=[d.i16(at+18),measured,d.i16(at+2*28+18)],total=widths.reduce((sum,w)=>sum+w,0);
  const left=Math.trunc((NATIVE_DIALOGUE_VIEW.width-total)/2),y=d.i16(at+8),bucket=4105;
  let x=left;
  const geometry=widths.map((width,i):NativeUiQuadWork<T>=>{
   const a=at+28*i,height=d.i16(a+20),u=d.i16(a+14),v=d.i16(a+16),w=d.i16(a+10),h=d.i16(a+12);
   if(width<=0||height<=0||u<0||v<0||w<=0||h<=0||u+w>texture.width||v+h>texture.height)
    throw Error('Native A4950 rejection banner outside SHD01 atlas');
   const right=x+width,bottom=y+height,positions=[x,y,right,y,x,bottom,right,bottom];x=right;
   const l=u/texture.width,t=v/texture.height,r=(u+w)/texture.width,b=(v+h)/texture.height;
   return {texture,bucket,order:12-i,positions,uvs:[l,t,r,t,l,b,r,b],color:[1,1,1,1]};
  });
  const text={sourceText,x:left+d.i16(at+3*28+6)-d.i16(at+6),y:d.i16(at+3*28+8),bucket,baseRule,nativeShadow:true};
  return {geometry,text};
 }
}
type Tag={id:number;data:Uint8Array};export type NativeUiFrame={label:string;tags:Tag[]};
export type NativeUiGroup={id:number;children:{type:number;entries:number;offset:number;data:Uint8Array}[]};
type UiRect={texture:number;rgba:readonly number[];x:number;y:number;width:number;height:number};
type Matrix=[number,number,number,number,number,number];
export type Placement={flags:number;matrixFlags?:number;depth:number;kind?:number;index?:number;matrix?:Matrix;color?:[number,number,number,number];colorAdd?:number[];name?:string};
class Bits {at=0;readonly b:Uint8Array;constructor(b:Uint8Array){this.b=b;}unsigned(n:number){if(n<0||n>31||this.at+n>this.b.length*8)throw new Error('Native UI bit field outside data');let v=0;while(n--){v=v*2+((this.b[this.at>>3]>>(7-(this.at&7)))&1);this.at++;}return v;}signed(n:number){const v=this.unsigned(n);return n&&v>=2**(n-1)?v-2**n:v;}get bytes(){return Math.ceil(this.at/8);}}
export function nativeUiPlacement(data:Uint8Array):Placement{const d=new Data(data);d.need(0,3);const flags=data[0],out:Placement={flags,depth:d.u16(1)};let at=3;
 if(flags&2){d.need(at,3);out.kind=data[at];out.index=d.u16(at+1);at+=3;}
 if(flags&4){d.need(at,1);const f=data[at++];out.matrixFlags=f;const bits=new Bits(data.subarray(at)),m:Matrix=[1,0,0,1,0,0];if(f&0x11){const n=bits.unsigned(5);if(f&1)m[0]=Math.fround(bits.signed(n))/65536;if(f&16)m[3]=Math.fround(bits.signed(n))/65536;}if(f&10){const n=bits.unsigned(5);if(f&2)m[1]=Math.fround(bits.signed(n))/65536;if(f&8)m[2]=Math.fround(bits.signed(n))/65536;}if(f&36){const n=bits.unsigned(5);if(f&4)m[4]=Math.fround(Math.fround(bits.signed(n))*Math.fround(.05));if(f&32)m[5]=Math.fround(Math.fround(bits.signed(n))*Math.fround(.05));}at+=bits.bytes;out.matrix=m;}
 if(flags&8){d.need(at,1);const mask=data[at++],bits=new Bits(data.subarray(at)),mul:[number,number,number,number]=[255,255,255,255];if(mask){const n=bits.unsigned(4);for(let i=0;i<4;i++)if(mask&(1<<i))mul[i]=bits.signed(n);for(let i=0;i<4;i++)if(mask&(16<<i)){(out.colorAdd??=Array(4).fill(0))[i]=bits.signed(n);}}at+=bits.bytes;out.color=mul;}
 if(flags&64){d.need(at,2);at+=2;}if(flags&32)out.name=d.str(at,data.length);return out;
}
function frames(data:Uint8Array,count:number){const d=new Data(data),out:NativeUiFrame[]=[];let at=0;if(count>4096)throw new Error('Native UI frame limit');for(let n=0;n<count;n++){const size=d.u32(at),header=d.u16(at+4),tags=d.u16(at+6);if(header<9||tags>256)throw new Error('Invalid native UI frame');d.need(at,header+size);const label=d.str(at+8,at+header),commands:Tag[]=[];let p=at+header;for(let i=0;i<tags;i++){const id=d.u16(p),length=d.u16(p+2);p+=4;d.need(p,length);if(p+length>at+header+size)throw new Error('Native UI tag outside frame');commands.push({id,data:data.subarray(p,p+length)});p+=length;}if(p!==at+header+size)throw new Error('Native UI frame size mismatch');out.push({label,tags:commands});at+=header+size;}if(at!==data.length)throw new Error('Trailing native UI frame data');return out;}
function compose(a:Matrix,b:Matrix):Matrix{return [a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];}
export type NativeUiQuad={texture:number;source:{x:number;y:number;width:number;height:number};rect:{x:number;y:number;width:number;height:number};matrix:Matrix;rgba:readonly number[];name:string};
/** Checked packet decoder and deterministic frame sampler. Wall-clock Flash
 * scheduling, ActionScript and arbitrary SWF tags are deliberately separate. */
export class NativeDialogueMovie {
 readonly nativeGroups:NativeUiGroup[]=[];readonly timelines=new Map<number,NativeUiFrame[]>();
 readonly frames:NativeUiFrame[]=[];readonly rectangles:UiRect[]=[];readonly clips:number[]=[];readonly textureSizes:{width:number;height:number}[]=[];
 constructor(data:Uint8Array){const d=new Data(data);if(d.u32(0)!==0x53464c4c||d.u32(4)!==3)throw new Error('Unsupported native dialogue movie');let at=16;const groups=d.u32(12);if(groups>32)throw new Error('Native UI group limit');for(let g=0;g<groups;g++){const id=d.u32(at),size=d.u32(at+4),count=d.u32(at+8);d.need(at+16,size);const group:NativeUiGroup={id,children:[]};this.nativeGroups.push(group);let p=at+16;for(let i=0;i<count;i++){const type=d.u32(p),bytes=d.u32(p+4),entries=d.u16(p+10),start=p+16;d.need(start,bytes);if(start+bytes>at+16+size)throw new Error('Native UI group child outside bounds');const payload=data.subarray(start,start+bytes);group.children.push({type,entries,offset:start,data:payload});
    if(id===1){if(bytes!==4)throw new Error('Native UI clip declaration size');this.clips.push(d.u32(start));}
    else if(id===2){if(entries!==1||bytes!==4)throw new Error('Native UI texture declaration not recovered');this.textureSizes.push({width:d.u16(start),height:d.u16(start+2)});}
    else if(id===3){if(bytes!==24*entries)throw new Error('Native UI rectangle size');for(let j=0;j<entries;j++){const r=start+j*24;this.rectangles.push({texture:d.i16(r),rgba:Array.from(data.subarray(r+4,r+8),n=>Math.min(255,2*n)),x:d.i32(r+8),y:d.i32(r+16),width:d.i32(r+12)-d.i32(r+8),height:d.i32(r+20)-d.i32(r+16)});}}
    else if(id===4)this.timelines.set(type,frames(payload,entries));else if(id===5)this.frames.push(...frames(payload,entries));else if(id!==2)throw new Error('Native UI group not implemented: '+id);p=start+bytes;
   }if(p!==at+16+size)throw new Error('Native UI group size mismatch');at+=16+size;}if(at!==data.length&&(data.length-at>=16||data.subarray(at).some(n=>n!==0)))throw new Error('Trailing native dialogue movie');}
 sample(label:string,offset=0,options:{childFrame?:number;nameSource?:(name:string)=>{x:number;y:number;width:number;height:number}|undefined}={}):NativeUiQuad[]{const start=this.frames.findIndex(f=>f.label===label);if(start<0||!Number.isInteger(offset)||offset<0||start+offset>=this.frames.length)throw new Error('Native UI label/frame missing');const result:NativeUiQuad[]=[];
  const evaluate=(list:NativeUiFrame[],end:number,parent:Matrix,parentColor:readonly number[],parentName:string,depth:number)=>{if(depth>8)throw new Error('Native UI clip depth limit');const display=new Map<number,Placement>();for(let f=0;f<=end;f++)for(const tag of list[f].tags){if(tag.id===26){const next=nativeUiPlacement(tag.data);if(next.colorAdd?.some(n=>n!==0))throw new Error('Additive native UI color not implemented');const old=display.get(next.depth);display.set(next.depth,{...old,...next});}else if(tag.id===28){const t=new Data(tag.data);display.delete(t.u16(0));}else if(![0,1,12].includes(tag.id))throw new Error('Native UI tag not implemented: '+tag.id);}
   for(const [,p]of [...display.entries()].sort((a,b)=>a[0]-b[0])){const matrix=compose(parent,p.matrix??[1,0,0,1,0,0]),rgba=parentColor.map((c,i)=>c*(p.color?.[i]??255)/255),name=p.name??parentName;if(p.kind===4){const clip=this.clips[p.index!],timeline=this.timelines.get(clip);if(!timeline)throw new Error('Native UI timeline missing');evaluate(timeline,Math.min(options.childFrame??0,timeline.length-1),matrix,rgba,name,depth+1);}else if(p.kind===3){const rect=this.rectangles[p.index!];if(!rect)throw new Error('Native UI rectangle missing');result.push({texture:rect.texture,source:options.nameSource?.(name)??{x:0,y:0,width:rect.width,height:rect.height},rect,matrix,rgba:rgba.map((c,i)=>c*rect.rgba[i]/255),name});}else throw new Error('Native UI placement symbol missing');}
  };evaluate(this.frames,start+offset,[1,0,0,1,0,0],[255,255,255,255],'',0);return result;
 }
}
export function nativeSpeakerRect(data:Uint8Array,id:number){const d=new Data(data);if(!Number.isInteger(id)||id<0||id*16+16>data.length)throw new Error('Native speaker name missing');const p=id*16;return {x:d.u16(p),y:d.u16(p+2),width:d.u16(p+4),height:d.u16(p+6)};}

/** 07E8C0 sets name-movie byte294. 0789A0 carries it as packet bit800,
 * and11E9B0 doubles UV coordinates (not geometry), then applies the native
 * inward .8/-.4 texel offsets. Return the pixel equivalent for Canvas2D.
 * This is the positive axis-aligned UV branch used by the dialogue packets. */
export function nativeUiTextureRegion(source:{x:number;y:number;width:number;height:number},textureWidth:number,textureHeight:number,doubleUv:boolean){
 const f=Math.fround;if(![source.x,source.y,source.width,source.height,textureWidth,textureHeight].every(Number.isFinite)||source.width<=0||source.height<=0||textureWidth<=0||textureHeight<=0||typeof doubleUv!=='boolean')throw new Error('Invalid native UI texture region');
 const axis=(start:number,size:number,extent:number)=>{const factor=doubleUv?2:1,inv=f(1/extent),lo=f(f(start*factor)*inv),hi=f(f((start+size)*factor)*inv),center=f(f(f(f(lo+lo)+hi)+hi)*f(.25));
  const inset=(n:number)=>n<=center?f(n+f(inv*f(.8))):f(n-f(inv*f(.4))),a=inset(lo),b=inset(hi);return [a*extent,(b-a)*extent];};
 const x=axis(source.x,source.width,textureWidth),y=axis(source.y,source.height,textureHeight);return {x:x[0],y:y[0],width:x[1],height:y[1]};
}

export type NativeUiAudioAction={kind:'se';id:number}|{kind:'voice';speaker:number;bank:number;line:number}|{kind:'stop-se'|'stop-voice'};

function* nativeUiActionRecords(data:Uint8Array){
 const d=new Data(data);
 for(let at=0;at<data.length;){
  d.need(at,4);
  const op=data[at],length=d.u16(at+2);
  d.need(at+4,length);
  if(op===0)break;
  yield {op,payload:data.subarray(at+4,at+4+length)};
  at+=4+length;
 }
}

/** 07D250/085210 use Action 83 for local audio cues. */
function nativeUiAudio(payload:Uint8Array):NativeUiAudioAction|undefined{
 const d=new Data(payload),name=d.str(0,payload.length);
 if(name!=='se'&&name!=='voice')return;
 const parameter=d.str(name.length+1,payload.length);
 const digits=(value:string)=>value.replace(/[^0-9]/g,'');
 if(name==='se'){
  const id=digits(parameter);
  if(id.length)return Number(id)===999?{kind:'stop-se'}:{kind:'se',id:Number(id)};
 }else{
  const [speaker,bank,line]=parameter.split(/[_\-.]/,3).map(digits);
  if(speaker&&Number(speaker)===99)return {kind:'stop-voice'};
  if(speaker&&bank&&line)return {kind:'voice',speaker:Number(speaker),bank:Number(bank),line:Number(line)};
 }
}

/** The preparation planner follows the same source cues in both timeline kinds. */
export function* nativeUiAudioCommands(movie:NativeDialogueMovie){
 for(const timeline of [movie.frames,...movie.timelines.values()])for(const frame of timeline)for(const tag of frame.tags)
  if(tag.id===12||tag.id===59)for(const {op,payload} of nativeUiActionRecords(tag.data))if(op===0x83){
   const action=nativeUiAudio(payload);if(action)yield action;
  }
}

/** Shared 07D250 interpreter. Child actions share the audio owner but do not
 * change the main frame or its playback flag. */
export function runNativeUiActions(data:Uint8Array,state:{frame:number;stopped:boolean}|undefined,frameCount:number,bindings?:{
 audio:(action:NativeUiAudioAction)=>void;findLabel?:(label:string)=>number;
}):boolean{
 let suppressAdvance=false;
 for(const {op,payload} of nativeUiActionRecords(data)){
  if(op===0x83){
   const action=nativeUiAudio(payload);
   if(action){if(!bindings)throw Error('Native LLFS audio owner unavailable');bindings.audio(action);}
   continue;
  }
  if(![4,5,6,7,0x81,0x8c].includes(op))throw Error('Native UI action not recovered: '+op);
  if(!state)continue;
  if(op===4){state.frame++;suppressAdvance=true;}
  else if(op===5){state.frame--;suppressAdvance=true;}
  else if(op===6)state.stopped=false;
  else if(op===7){state.stopped=true;suppressAdvance=true;}
  else if(op===0x81){if(payload.length<2)throw Error('Native UI goto frame truncated');state.frame=new Data(payload).i16(0);suppressAdvance=true;}
  else if(op===0x8c){
   if(!bindings?.findLabel)throw Error('Native LLFS label owner unavailable');
   const frame=bindings.findLabel(new Data(payload).str(0,payload.length));
   if(frame>=0)state.frame=frame;
   suppressAdvance=true;
  }
  if(state.frame<0||state.frame>=frameCount)throw Error('Native UI action frame outside timeline');
 }
 return suppressAdvance;
}
/** Standalone 080490/07D0F0 timeline consumer driven by caller UI ticks. */
export class NativeUiPlayer {
 readonly movie:NativeDialogueMovie;frame=0;stopped=true;visible=false;enabled=false;loop=false;
 constructor(movie:NativeDialogueMovie){if(!movie.frames.length)throw new Error('Native UI timeline is empty');this.movie=movie;}
 seekLabel(label:string){const index=this.movie.frames.findIndex(f=>f.label===label);if(index<0)throw new Error('Native UI label missing: '+label);this.frame=index;this.stopped=false;this.loop=false;this.enabled=true;}
 packet(childFrame:number){if(!Number.isInteger(childFrame)||childFrame<0)throw new Error('Explicit native child frame required');let at=this.frame;while(at>0&&!this.movie.frames[at].label)at--;return {label:this.movie.frames[at].label,offset:this.frame-at,childFrame};}
 /** 080290 returns true for a disabled player or a stopped animation. */
 ready(){return !this.enabled||this.stopped;}
 step(){
  if(!this.enabled||this.stopped)return;let suppressAdvance=false;
  for(const tag of this.movie.frames[this.frame].tags)if(tag.id===12||tag.id===59){
   // 07D0F0 replaces v6 with each action tag's result, rather than ORing tags.
   suppressAdvance=runNativeUiActions(tag.data,this,this.movie.frames.length);
  }
  if(!suppressAdvance){this.frame++;if(this.frame>=this.movie.frames.length){if(this.loop)this.frame=0;else{this.frame=this.movie.frames.length-1;this.stopped=true;}}}
 }
}
