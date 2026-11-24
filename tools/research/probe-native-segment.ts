import path from 'node:path';
import { loadConfig, loadIndex, selectAsset, withAsset, atomicJson } from '../../src/dataset.ts';
import { decodeLin, decodeLinInstructionAt } from '../../src/formats/lin.ts';
const config = await loadConfig(path.resolve('dataset.local.json'));
const index = await loadIndex(config, 'udg-steam-ko');
const records = [];
for (const name of ['e00_000_100', 'e00_000_105']) {
  const asset = selectAsset(index, `data/_scr/ha/${name}.lin`);
  const bytes = await withAsset(config,index,asset,(a,e)=>a.readMember(e,{maxBytes:8*1024*1024}));
  const file = decodeLin(bytes), commands = []; let pc = file.bytecodeOffset;
  for (let i=0;i<120 && pc < file.bytecodeEnd;i++) {
    try { const c = decodeLinInstructionAt(file,pc); commands.push({offset:pc,opcode:c.opcode.toString(16),args:[...c.operands],text:c.opcode===0x7001?file.texts[c.operands[0]*256+c.operands[1]]:undefined}); pc = c.nextOffset; }
    catch(e) {commands.push({offset:pc,error:(e as Error).message});break;}
  }
  records.push({name,texts:file.texts.map((text,i)=>({i,text})).filter(e=>/カメラ|카메라|조작법|설정/.test(e.text??'')),commands});
}
await atomicJson(path.resolve('docs/evidence/p3-camera-segment-probe.json'),records);
console.log(JSON.stringify(records,null,2));
