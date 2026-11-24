import path from 'node:path';import {loadConfig,loadIndex,selectAsset,withAsset} from '../../src/dataset.ts';import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';
const config=await loadConfig(path.resolve('dataset.local.json')),index=await loadIndex(config,'udg-steam-ko');
for(const file of ['e00_005_000','e00_008_000','e00_009_000','e00_011_000','e00_013_000','e00_014_000']){
 const name='data/_scr/ha/'+file+'.lin',bytes=await withAsset(config,index,selectAsset(index,name),(a,e)=>a.readMember(e,{maxBytes:8*1024*1024})),lin=decodeLin(bytes),commands=decodeLinInstructions(lin);
 console.log(JSON.stringify({file,ui:commands.filter(c=>[0x7019,0x7015,0x7001,0x700c].includes(c.opcode)).slice(0,35).map(c=>({pc:c.offset,opcode:c.opcode.toString(16),operands:[...c.operands],text:c.opcode===0x7001?lin.texts[c.operands[0]*256+c.operands[1]]:undefined}))}));
}
