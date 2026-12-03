/** Shared Steam104170 seed/1044B0 draw. One owner is used by LIN and AI.
 * A supplied seed is explicit replay state; no guessed native boot time. */
export class NativeRandom {
 readonly words:Uint32Array;index:number;
 constructor(words:Uint32Array,index:number){if(!(words instanceof Uint32Array)||words.length!==521||!Number.isInteger(index)||index<0||index>=521)throw Error('Explicit native521-word RNG state required');this.words=words;this.index=index;}
 static seeded(seed:number){
  if(!Number.isInteger(seed)||seed< -0x80000000||seed>0xffffffff)throw Error('Invalid native RNG seed');
  const words=new Uint32Array(521);let state=seed|0,bits=0;
  for(let i=0;i<=16;i++){for(let j=0;j<16;j++){const first=(Math.imul(1566083941,state)+1)|0;state=(Math.imul(1566083941,first)+1)|0;bits=((state&0x80000000)|(((first&0x80000000)|(bits>>>1))>>>1))>>>0;}words[i]=bits;}
  words[16]=(words[15]^(words[16]<<23)^(words[0]>>>9))>>>0;
  for(let i=1;i<=504;i++)words[i+16]=((words[i]>>>9)^words[i+15]^(words[i-1]<<23))>>>0;
  for(let pass=0;pass<2;pass++){for(let i=0;i<32;i++)words[i]=(words[i]^words[i+489])>>>0;for(let i=0;i<489;i++)words[i+32]=(words[i+32]^words[i])>>>0;}
  return new NativeRandom(words,520);
 }
 nextUint32=()=>{const i=this.index+1>=521?0:this.index+1;this.index=i;const other=i<32?i+489:i-32;return this.words[i]=(this.words[i]^this.words[other])>>>0;};
 /** 104440 rounds the unsigned draw and each SSE arithmetic step to float32. */
 float=(minimum:number,maximum:number)=>{
  const f=Math.fround,low=f(minimum),range=f(f(maximum)-low);
  return f(low+f(f(range*f(this.nextUint32()))*2**-32));
 };
 inclusive=(minimum:number,maximum:number)=>{if(!Number.isInteger(minimum)||!Number.isInteger(maximum)||minimum< -0x80000000||maximum>0x7fffffff||minimum>maximum||maximum-minimum+1>0xffffffff)throw Error('Invalid native RNG integer interval');return (minimum+this.nextUint32()%(maximum-minimum+1))|0;};
}
