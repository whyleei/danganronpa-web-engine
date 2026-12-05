import path from 'node:path';
import {writeFile} from 'node:fs/promises';
import {loadConfig,loadIndex,selectAsset,withAsset,atomicJson,sha256} from '../src/dataset.ts';
import {decodeLin} from '../src/formats/lin.ts';
import {LinMachine} from '../src/runtime/lin-machine.ts';
import {NativeSceneTables} from '../src/runtime/scene-data.ts';
import {LinWorldHost} from '../src/runtime/lin-world-host.ts';
import {decodeNativeBnc}from'../src/runtime/bnc-model.ts';
import {BncAnimation}from'../src/runtime/bnc-animation.ts';
const c=await loadConfig(path.resolve('dataset.local.json')),i=await loadIndex(c,'udg-steam-ko');
const bytes=(name:string)=>withAsset(c,i,selectAsset(i,name),(a,e)=>a.readMember(e,{maxBytes:32*1024*1024}));
const t=await Promise.all(['maps64','event64','character64','pchr64'].map(n=>bytes('data/_dat/'+n+'.bnd')));
const tables=new NativeSceneTables(t[0],t[1],t[2],t[3]),actions:unknown[]=[];
const file=await bytes('data/_scr/ha/e41_000_000.lin');
const host=new LinWorldHost(tables,{loadBytes:bytes,map:async r=>{await bytes('data/_map/'+r.file);actions.push({type:'map',...r});},player:async p=>{const c=tables.characterByName(p.name);actions.push({type:'player',position:p.position,rotation:p.rotationDegrees,character:c});},characters:async placements=>{for(const p of placements){const c=tables.characterByName(p.name),m=tables.model(c.body),bank=tables.motions(c.id).body!,model=decodeNativeBnc(await bytes('data/_chr/'+m.file)),animation=new BncAnimation(await bytes('data/_chr/'+bank.file));if(model.nodeCount!==animation.nodeCount)throw new Error('Source model/motion mismatch');animation.clip(0);actions.push({type:'character',position:p.position,characterId:c.id,model:m.file,motion:bank.file,primitives:model.primitives.length,nodes:model.nodeCount});}},objects:async placements=>{for(const p of placements){const model=tables.objectModel(p);if(!model)continue;const bank=tables.objectMotion(p),geometry=decodeNativeBnc(await bytes('data/_chr/'+model.file));if(bank){const animation=new BncAnimation(await bytes('data/_chr/'+bank.file));animation.clip(new DataView(p.data.buffer).getInt16(2596,true));if(animation.nodeCount!==geometry.nodeCount)throw new Error('Prop skeleton mismatch');}actions.push({type:'object',id:p.id,model:model.file,primitives:geometry.primitives.length});}},fade:(mode,rate,paletteIndex)=>{actions.push({type:'fade',mode,rate,paletteIndex});}},new Uint8Array(0x32768),0);
const work=new Int32Array(48);work[4]=102; // explicit diagnostic entry contract, not new-game proof
const vm=new LinMachine(decodeLin(file),{work,flags:new Uint32Array(64),host,scriptHost:true}),events=[];
for(let n=0;n<100;n++){const event=vm.run(2048).event;events.push(event);if(event.kind==='return'||event.kind==='blocked'||event.kind==='boundary')break;await host.settled();}
const report={scriptSha256:sha256(file),entry:{work4:102,scope:'explicit scene checkpoint; native full boot not recovered'},result:events.at(-1),actions,trace:host.trace,events};
await atomicJson(path.resolve('cache/verification/lin-world-local.json'),report);
console.log(JSON.stringify(report,null,2));if(events.at(-1)?.kind!=='boundary')process.exitCode=1;
// A second explicit checkpoint exercises the actual 7027 branch. It must stop
// at the next unrecovered effect (701D), never skip it to manufacture success.
const active=vm.work.slice();active[4]=0;active[7]=1;active[8]=13;
const next=new LinMachine(decodeLin(file),{work:active,flags:vm.flags,host,scriptHost:true});let final;
for(let n=0;n<100;n++){final=next.run(2048).event;if(['return','blocked','boundary','transition'].includes(final.kind))break;await host.settled();}
await atomicJson(path.resolve('cache/verification/lin-world-active.json'),{checkpoint:{work4:0,work7:1,work8:13},result:final,actions,trace:host.trace});
console.log('Active checkpoint',final,'characters',actions.filter((a:any)=>a.type==='character').length);
if(final?.kind!=='boundary')process.exitCode=1;
