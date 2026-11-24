import path from 'node:path';
import {loadConfig,loadIndex,selectAsset,withAsset,atomicJson,sha256} from '../../src/dataset.ts';
import {NativeSceneTables,NativeEventFile} from '../../src/runtime/scene-data.ts';
import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';
import {WorldInteractions,decodeRectVolumes} from '../../src/runtime/world-interaction.ts';
const config=await loadConfig(path.resolve('dataset.local.json')),index=await loadIndex(config,'udg-steam-ko');
const bytes=(name:string)=>withAsset(config,index,selectAsset(index,name),(a,e)=>a.readMember(e,{maxBytes:32*1024*1024}));
const tablesData=await Promise.all(['maps64','event64','character64','pchr64'].map(n=>bytes('data/_dat/'+n+'.bnd'))),tables=new NativeSceneTables(tablesData[0],tablesData[1],tablesData[2],tablesData[3]),report=[];
for(const name of['e41_000_000.lin','e52_004_001.lin','e99_000_001.lin']){
 const source=await bytes('data/_scr/ha/'+name),file=decodeLin(source),commands=decodeLinInstructions(file),world=new WorldInteractions(file),mapCommand=commands.find(c=>c.opcode===0x7021)!,map=tables.map(mapCommand.operands[0]*256+mapCommand.operands[1]),events=new Map<number,{bytes:Uint8Array;file:NativeEventFile}>(),evReport=[];
 for(const c of commands.filter(c=>c.opcode===0x7022)){
  const id=c.operands[0]*256+c.operands[1];if(events.has(id))continue;const record=tables.event(id),data=await bytes('data/_evt/'+record.file),event=new NativeEventFile(data);events.set(id,{bytes:data,file:event});
  evReport.push({id,file:record.file,flags:record.flags,sha256:sha256(data),rects:decodeRectVolumes(data).map(({data,...r})=>r)});
 }
 const rectBindings=[];for(const [id,event]of events){const flags=tables.event(id).flags;if(flags&4)rectBindings.push(...world.registerEvent(id,event.bytes,flags).map(({volume,...b})=>b));}
 const useBindings=[];for(const c of commands.filter(c=>c.opcode===0x702d)){
  const id=c.operands[0]*256+c.operands[1],group=c.operands[2]*256+c.operands[3],placementId=c.operands[4]*256+c.operands[5],event=events.get(id);if(!event)throw new Error('NPC source event not loaded');
  const p=event.file.placements().find(p=>p.type==='character'&&p.group===group&&p.id===placementId);if(!p)throw new Error('NPC source placement not found');
  const binding=world.registerActorUse(c,p.position),definition=tables.characterByName(p.name),body=tables.model(definition.body),block=commands.filter(x=>x.offset>=binding.entryOffset&&x.offset<binding.nextOffset),textIds=block.filter(x=>x.opcode===0x7001).map(x=>x.operands[0]*256+x.operands[1]);
  useBindings.push({commandPc:c.offset,...binding,characterId:definition.id,characterName:p.name,model:body.file,block: block.map(x=>({pc:x.offset,opcode:x.opcode.toString(16),hex:Buffer.from(x.operands).toString('hex')})),texts:textIds.map(id=>({id,text:file.texts[id]}))});
 }
 report.push({source:name,sha256:sha256(source),map,events:evReport,rectBindings,useBindings});
}
await atomicJson(path.resolve('cache/verification/world-interactions-native.json'),{datasetId:index.datasetId,sourceFingerprint:index.fingerprint,report});
console.log(JSON.stringify(report.map(r=>({source:r.source,map:r.map,rectBindings:r.rectBindings,useBindings:r.useBindings})),null,2));
