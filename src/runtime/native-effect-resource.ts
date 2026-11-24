/** 100C10/1011E0 effect resource compilation. Emitter behavior/update is a
 * separate consumer. Original bytes are retained; converted records are owned. */
export type NativeEffectFile={source:Uint8Array;emitters:Uint8Array[];animations:{header:Uint8Array;counts:Int16Array;timing:Uint8Array;keys:Uint8Array[]}[]};
export function decodeNativeEffect(source:Uint8Array):NativeEffectFile{
 const v=new DataView(source.buffer,source.byteOffset,source.length),need=(p:number,n:number)=>{if(!Number.isSafeInteger(p)||p<0||n<0||p+n>source.length)throw Error('Native effect outside source');};need(0,8);if(v.getUint16(6,true)!==1)throw Error('Native EffectFile version unsupported');const count=source[4],animationCount=source[5];if(count>8||animationCount>8)throw Error('Native effect pointer-table capacity exceeded');need(8,count*492);
 const emitters:Uint8Array[]=[];const f=Math.fround,rad=(n:number)=>f(f(n*f(6.2831855))/360),percent=f(.0099999998);
 for(let i=0;i<count;i++){const data=new Uint8Array(source.subarray(8+492*i,8+492*(i+1))),d=new DataView(data.buffer),r=(j:number)=>d.getFloat32(j*4,true),w=(j:number,n:number)=>d.setFloat32(j*4,n,true);
  for(let j=0;j<3;j++){const mode=d.getInt32(4*(12*j+1),true);if(mode>=3&&mode<=6&&mode!==5)for(let k=9;k<=12;k++)w(12*j+k,rad(f(r(12*j+k)*100)));if(mode===8&&j<2)for(const k of j===0?[3,4]:[15,16])w(k,rad(f(r(k)*100)));}
  for(const j of [52,60,68,76,84,92,100,108]){w(j,rad(r(j)));w(j+1,f(r(j+1)*percent));w(j+2,f(r(j+2)*percent));}emitters.push(data);
 }
 let at=8+492*count;const animations:NativeEffectFile['animations']=[];
 for(let i=0;i<animationCount;i++){need(at,10);if(source[at]!==83||source[at+1]!==80||source[at+2]!==65)throw Error('Native effect SPA signature missing');const channels=v.getInt16(at+8,true),entries=v.getInt16(at+6,true);if(channels<0||entries<0)throw Error('Native effect negative SPA count');let p=at+10;need(p,channels*2);const counts=new Int16Array(channels);for(let j=0;j<channels;j++){counts[j]=v.getInt16(p+j*2,true);if(counts[j]<0)throw Error('Native effect negative key count');}p+=2*channels;need(p,8*entries);const timing=new Uint8Array(source.subarray(p,p+8*entries));p+=8*entries;const keys:Uint8Array[]=[];for(const n of counts){need(p,n*24);keys.push(new Uint8Array(source.subarray(p,p+n*24)));p+=n*24;}animations.push({header:new Uint8Array(source.subarray(at,at+10)),counts,timing,keys});
  if(i+1<animationCount){let next=at+1;while(next+2<source.length&&(source[next]!==83||source[next+1]!==80||source[next+2]!==65))next++;need(next,10);at=next;}
 }
 return {source,emitters,animations};
}


