import type {NativePoolActor} from './native-actor-pool.ts';
import type {NativeRandom} from './native-random.ts';
import type {WorldPoint} from './native-world-state.ts';

export type NativeFinisherTarget={actor:NativePoolActor;generation:number};
export type NativeFinisherPlan={
 style:number;source:WorldPoint;targets:NativeFinisherTarget[];previewTypes:number[];directed:boolean;
};

/** 048DD0 keeps separate three-style histories. The special-preview flag
 * writes 31794C, which is the used marker for style 4 itself. */
export class NativeFinisherStylePicker {
 private readonly used=new Uint8Array(6);
 pick(types:readonly number[],multiple:boolean,random:NativeRandom){
  const preview=types.slice(0,multiple?5:1);
  const firstSpecial=preview.findIndex(id=>id>=72&&id<=83);
  if(firstSpecial>=0){
   const [special]=preview.splice(firstSpecial,1);
   preview.unshift(special);
   if(multiple)this.used[4]=1;
  }
  const start=multiple?3:0;
  const available=[start,start+1,start+2].filter(style=>!this.used[style]);
  if(!available.length)throw Error('Native 048DD0 finisher style history exhausted');
  const chosen=available[random.inclusive(0,available.length-1)];
  this.used[chosen]=1;
  if(this.used[start]&&this.used[start+1]&&this.used[start+2]){
   this.used.fill(0,start,start+3);
   this.used[chosen]=1;
  }
  // 0493F5 reads the original slot after shifting the preview IDs.
  const forced=firstSpecial>=0&&preview[firstSpecial]>=77&&preview[firstSpecial]<=79;
  return {style:forced?(multiple?4:2):chosen,previewTypes:preview};
 }
}
