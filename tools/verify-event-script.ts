import path from 'node:path';
import {loadConfig,loadIndex,selectAsset,withAsset,atomicJson,sha256} from '../src/dataset.ts';
import {NativeEventFile,NativeSceneTables} from '../src/runtime/scene-data.ts';
import {EventScriptSession} from '../src/runtime/event-script-session.ts';
const config=await loadConfig(path.resolve('dataset.local.json')),index=await loadIndex(config,'udg-steam-ko');
const bytes=(name:string)=>withAsset(config,index,selectAsset(index,name),(a,e)=>a.readMember(e,{maxBytes:32*1024*1024}));
const inputs=await Promise.all(['maps64','event64','character64','pchr64'].map(n=>bytes('data/_dat/'+n+'.bnd'))),tables=new NativeSceneTables(inputs[0],inputs[1],inputs[2],inputs[3]);
const id=Number(process.argv[2]??68),event=tables.event(id),source=await bytes('data/_evt/'+event.file),file=new NativeEventFile(source),loaded:{name:string;sha256:string}[]=[];
const work=new Int32Array(48); // explicit event-owner projection, not native scene boot
const session=new EventScriptSession(file,{work,flags:new Uint32Array(64)},{dialogueBusy:()=>false,createHost:()=>({execute:()=>undefined}),loadScript:async name=>{const data=await bytes('data/_scr/ha/'+name);loaded.push({name,sha256:sha256(data)});return data;}});
session.start(32,0);for(let frame=1;frame<=120;frame++){session.update(32,frame);await session.settled();if(['blocked','faulted','complete'].includes(session.phase))break;}
const report={scope:'Explicit EV owner state only; 7028 mode1 lifecycle and BGM/movie/dialogue hosts not supplied',eventId:id,eventFile:event.file,eventSha256:sha256(source),tracks:file.mscriptTracks().map(rows=>rows.map(({data,...r})=>r)),loaded,phase:session.phase,error:session.error,pc:session.machine?.pc,work6:session.work[6],contextDepth:session.contextDepth,trace:session.trace};
await atomicJson(path.resolve('cache/verification/event-script-local.json'),report);console.log(JSON.stringify(report,null,2));
// This bounded proof expects the first genuine unsupported effect, not a fake
// completion: EV68 -> binary [0,6,0] -> borrowed switch -> 7008 at LIN PC37.
if(id===68&&(report.phase!=='blocked'||report.pc!==37||report.trace.at(-1)?.event?.kind!=='blocked'||loaded[0]?.name!=='e00_006_000.lin'))process.exitCode=1;
