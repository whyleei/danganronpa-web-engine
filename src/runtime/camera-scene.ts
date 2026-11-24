import { readLinChoice, type LinFile, type LinInstruction } from '../formats/lin.ts';
import { LinMachine, type LinHost } from './lin-machine.ts';
const word = (p: Uint8Array, n = 0) => p[n]*256+p[n+1];
export type CameraMode = 'manual' | 'auto';
export type ColorRun = { text: string; color: 'normal' | 'blue' | 'yellow' };
export function dialogueRuns(text: string): ColorRun[] {
  const result: ColorRun[] = []; let color: ColorRun['color'] = 'normal', at = 0;
  for (const m of text.matchAll(/<CLT(?: (\d+))?>/g)) {
    if (m.index! > at) result.push({text:text.slice(at,m.index),color});
    if (m[1] && !['03','06'].includes(m[1])) throw new Error(`Unsupported CLT ${m[1]}`);
    color=m[1]==='03'?'yellow':m[1]==='06'?'blue':'normal'; at=m.index!+m[0].length;
  }
  if (at<text.length) result.push({text:text.slice(at),color});
  if (result.some(r=>r.text.includes('<'))) throw new Error('Unknown text control');
  return result;
}
/** The observed e00_000_200 camera setup. Runs the actual LIN branch/flag program.
 * Port presentation uses instant text; native glyph metrics/reveal animation remain separate.
 */
export class CameraSetupScene implements LinHost {
  readonly vm: LinMachine;
  phase: 'running'|'text'|'choice'|'complete'|'blocked' = 'running';
  text = ''; options: string[] = []; selected = 1; mode?: CameraMode; error?: string;
  visible = false; scriptFlags = 0; delay = 0; textIndex = -1; private choiceFlag = -1;
  constructor(file: LinFile) {
    this.vm=new LinMachine(file,{work:new Int32Array(48),flags:new Uint32Array(64),host:this});
  }
  readFlag(id: number) { return id===0x2709?1:[0x2706,0x2707].includes(id)?0:undefined; }
  private textAt(index: number) { const t=this.vm.file.texts[index]; if(typeof t!=='string')throw new Error('Missing scene text'); dialogueRuns(t); return t; }
  execute(c: LinInstruction, vm: LinMachine) {
    const p=c.operands;
    switch(c.opcode) {
      case 0x7008: if([...p].join(',')!=='255,60,0')throw new Error('Only observed BGM-stop prelude supported'); return {yield:false};
      case 0x7019: if(![0,1].includes(p[0]))throw new Error('Unknown dialogue window mode');this.visible=!!p[0];this.delay=p[0]?640:0;return {yield:true};
      case 0x7015: if(p[0]!==72)throw new Error('Camera scene must have no speaker');return {yield:true};
      case 0x7001: this.textIndex=word(p);this.text=this.textAt(this.textIndex);return {yield:true};
      case 0x700c: this.phase='text';return {yield:true};
      case 0x7011: this.phase='complete';this.visible=false;return {yield:true};
      case 0x7030: {
        const selector=word(p), arg=word(p,2);
        if(selector===0x49){this.scriptFlags=arg?this.scriptFlags&~0x1000:this.scriptFlags|0x1000;return {yield:false};}
        if(selector===0x46){this.mode=arg>0?'auto':'manual';return {yield:false};}
        if(selector!==0x2d)return;
        const choice=readLinChoice(vm.file,c);
        if(choice.flag===null)throw new Error('Choice has no result flag');
        this.text=choice.prompt;this.options=[...choice.options];this.choiceFlag=choice.flag;this.phase='choice';return {yield:true,nextOffset:choice.endLabel};
      }
    }
  }
  update(nativeDelta=32) {
    if(this.phase!=='running')return;
    if(this.delay>0){this.delay=Math.max(0,this.delay-nativeDelta);return;}
    const event=this.vm.run(256).event;
    if(event.kind==='blocked'){this.phase='blocked';this.error=event.reason;}
  }
  confirm() {
    if(this.phase==='text'){this.phase='running';return;}
    if(this.phase==='choice') {
      const mask=1<<(this.choiceFlag&31), i=this.choiceFlag>>>5;
      //F2F10 clears result flag at initialization, sets it for option0 only.
      this.vm.flags[i]=this.selected===0?this.vm.flags[i]|mask:this.vm.flags[i]&~mask;
      this.phase='running';this.options=[];
    }
  }
}
