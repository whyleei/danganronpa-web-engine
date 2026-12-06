import path from 'node:path';import {readFile,writeFile} from 'node:fs/promises';
import {CpkArchive} from '../src/assets/cpk.ts';
import {loadConfig,loadIndex,getProfile,sourceFile,selectAsset,atomicJson,sha256} from '../src/dataset.ts';
import {decodeLin} from '../src/formats/lin.ts';
import {inspectLinCode,linCommandVariant,opcodeKey} from '../src/analysis/lin-corpus.ts';
import {LIN_OPCODE_COVERAGE,type LinOpcodeCoverage} from '../src/runtime/lin-opcodes.ts';
type Count={count:number;files:number;examples:{path:string;offset:number}[]};
type CorpusFile={path:string;assetId:string;sha256:string;bytes:number;header:boolean;framingComplete:boolean;codeSha256?:string;error?:string|null};
type CensusDataset={datasetId:string;fingerprint:string;summary:Record<string,number|boolean>;files:CorpusFile[];[key:string]:unknown};
const config=await loadConfig(path.resolve('dataset.local.json')),datasets:CensusDataset[]=[];
const bump=(map:Map<string,Count>,key:string,seen:Set<string>,name:string,offset:number)=>{let row=map.get(key);if(!row){row={count:0,files:0,examples:[]};map.set(key,row);}row.count++;if(!seen.has(key)){row.files++;seen.add(key);}if(row.examples.length<3)row.examples.push({path:name,offset});};
for(const datasetId of ['udg-steam-ko','udg-vita-ko']){
 const index=await loadIndex(config,datasetId),profile=getProfile(config,datasetId),selected=[...new Set(index.assets.filter(a=>/\.lin$/i.test(a.path)).map(a=>a.path))].map(n=>selectAsset(index,n));
 const files=[],opcodes=new Map<string,Count>(),variants=new Map<string,Count>(),pairs=new Map<string,Count>(),triples=new Map<string,Count>(),selectors=new Map<string,Count>();
 for(const identity of index.archives){const members=selected.filter(a=>a.archiveId===identity.archiveId);if(!members.length)continue;
  const archive=await CpkArchive.open(await sourceFile(profile,identity.path),{stringEncoding:profile.archiveEncoding});
  try{for(const asset of members){const entry=archive.entries.find(e=>e.path===asset.path);if(!entry||entry.offset!==asset.offset||entry.storedSize!==asset.storedSize||entry.extractedSize!==asset.extractedSize||entry.compression!==asset.compression)throw Error('LIN census TOC mismatch: '+asset.path);
   const raw=await archive.readMember(entry,{maxBytes:16*1024*1024}),base={path:asset.path,assetId:asset.assetId,sha256:sha256(raw),bytes:raw.length};
   try{const file=decodeLin(raw),scan=inspectLinCode(file),seen=[new Set<string>(),new Set<string>(),new Set<string>(),new Set<string>(),new Set<string>()],freq:Record<string,number>={},refs=[];
    for(let i=0;i<scan.instructions.length;i++){const c=scan.instructions[i],key=opcodeKey(c.opcode);freq[key]=(freq[key]??0)+1;bump(opcodes,key,seen[0],asset.path,c.offset);bump(variants,linCommandVariant(c),seen[1],asset.path,c.offset);
     if(i)bump(pairs,opcodeKey(scan.instructions[i-1].opcode)+'>'+key,seen[2],asset.path,c.offset);if(i>1)bump(triples,scan.instructions.slice(i-2,i+1).map(x=>opcodeKey(x.opcode)).join('>'),seen[3],asset.path,c.offset);
     if(c.opcode===0x7030)bump(selectors,(c.operands[0]*256+c.operands[1]).toString(16),seen[4],asset.path,c.offset);
     if(c.opcode===0x700e||c.opcode===0x7010)refs.push({offset:c.offset,opcode:key,ids:[0,2,4].map(n=>c.operands[n]*256+c.operands[n+1])});
    }
    files.push({...base,header:true,codeSha256:sha256(Buffer.from(file.bytecode)),codeBytes:file.bytecode.length,textCount:file.texts.length,framingComplete:scan.complete,decodedInstructions:scan.instructions.length,stoppedAt:scan.stoppedAt,error:scan.error,paddingBytes:scan.paddingBytes,opcodes:freq,references:refs});
   }catch(e){files.push({...base,header:false,framingComplete:false,error:(e as Error).message});}
  }}finally{await archive.close();}
 }
 const object=(m:Map<string,Count>)=>Object.fromEntries([...m].sort(([a],[b])=>a.localeCompare(b)));
 const summary={files:files.length,headerDecoded:files.filter(f=>f.header).length,framingComplete:files.filter(f=>f.framingComplete).length,observedOpcodes:opcodes.size,observedSelectors:selectors.size,instructions:[...opcodes.values()].reduce((n,r)=>n+r.count,0),prefixOnlyCounts:files.some(f=>!f.framingComplete)};
 const locales:Record<string,number>={};for(const f of files){const locale=f.path.split('/').slice(0,-1).join('/');locales[locale]=(locales[locale]??0)+1;}
 datasets.push({datasetId,fingerprint:index.fingerprint,summary,locales,files,opcodes:object(opcodes),selectors:object(selectors),variants:object(variants),adjacentPairs:object(pairs),adjacentTriples:object(triples)});console.log(JSON.stringify({datasetId,...summary}));
}
const vita=JSON.parse(await readFile('docs/evidence/lin-audit-20261116/vita-dispatch-tables.json','utf8')) as {handlers:(string|null)[];lengths:number[];sha256:string};
const vitaAssembly=new Set(['0x81076054','0x8107658a','0x8107687c','0x8107689c','0x81077246','0x810777b2']);
async function evidence(platform:string,address:string|null){
 if(address===null)return {address,source:null,directCallees:[] as string[],referencedGlobals:[] as string[],returnExpressions:[] as string[],indirectCallsUnresolved:false};
 const filename='docs/evidence/lin-handlers-'+platform+'/'+address+'_'+address+'.c';
 if(platform==='vita'&&vitaAssembly.has(address))return {address,source:'docs/evidence/lin-audit-20261116/vita-leaf-handlers.asm.txt',format:'assembly',directCallees:[],referencedGlobals:[],returnExpressions:[],indirectCallsUnresolved:false};
 const source=await readFile(filename,'utf8'),unique=(xs:string[])=>[...new Set(xs)];return {address,source:filename,format:'decompiled',sha256:sha256(source),directCallees:unique([...source.matchAll(/sub_([0-9a-f]+)\(/ig)].map(m=>'0x'+m[1].toLowerCase())).filter(a=>a!==address),referencedGlobals:unique([...source.matchAll(/\b(?:byte|word|dword|qword|unk|xmmword)_[0-9a-f]+\b/ig)].map(m=>m[0])),returnExpressions:unique([...source.matchAll(/\breturn ([^;]+);/g)].map(m=>m[1])),indirectCallsUnresolved:/\(\*\(|\bv\d+\([^;]*\)/.test(source)};
}
type HandlerEvidence=Awaited<ReturnType<typeof evidence>>;
const handlerAudit:(Omit<LinOpcodeCoverage,'opcode'>&{opcode:string;runtimeBaseline:string;steam:HandlerEvidence;vita:HandlerEvidence&{executionEquivalence:string};directCallees:string[];indirectCallsUnresolved:boolean})[]=[];
for(const [i,row] of LIN_OPCODE_COVERAGE.entries()){
 const steam=await evidence('steam',row.handlerRva===null?null:'0x'+(0x140000000+row.handlerRva).toString(16)),vitaEvidence=await evidence('vita',vita.handlers[i]);
 handlerAudit.push({...row,opcode:opcodeKey(row.opcode),runtimeBaseline:'steam',steam,vita:{...vitaEvidence,executionEquivalence:'not-proven'},directCallees:steam.directCallees,indirectCallsUnresolved:steam.indirectCallsUnresolved});
}
const common=datasets[0].files.flatMap(a=>{const b=datasets[1].files.find(b=>b.path===a.path);return b?[{path:a.path,wholeEqual:a.sha256===b.sha256,codeEqual:'codeSha256'in a&&'codeSha256'in b?a.codeSha256===b.codeSha256:null}]:[];});
const generatedAt=new Date().toISOString(),scope='All indexed Steam/Vita LIN members; strict header/framing census and opcode/operand/adjacency counts. Counts from failed streams are PREFIX ONLY. No script execution or complete subsystem compatibility claim. Referenced globals/return expressions/direct callees are lexical evidence indexes, not a complete write/wait/callback analysis or recursive dependency closure.';
await atomicJson(path.resolve('cache/verification/lin-full-corpus-audit.json'),{scope,generatedAt,handlerAudit,datasets,comparison:{commonFiles:common.length,equalFiles:common.filter(r=>r.wholeEqual).length,equalCode:common.filter(r=>r.codeEqual).length,files:common}});
const counts=(i:number,key:string)=>datasets[i][key] as Record<string,Count>,coverage=Object.fromEntries(['handler-local','partial','unimplemented'].map(k=>[k,handlerAudit.filter(r=>r.execution===k).length]));
await atomicJson(path.resolve('cache/verification/lin-coverage-summary.json'),{scope,generatedAt,coverage,datasets:datasets.map((d,i)=>({datasetId:d.datasetId,fingerprint:d.fingerprint,summary:d.summary,locales:d.locales,variants:Object.keys(counts(i,'variants')).length,pairs:Object.keys(counts(i,'adjacentPairs')).length,triples:Object.keys(counts(i,'adjacentTriples')).length,observedByCoverage:Object.fromEntries(Object.keys(coverage).map(k=>[k,handlerAudit.filter(r=>r.execution===k&&counts(i,'opcodes')[r.opcode]).map(r=>r.opcode)]))})),handlerAudit});
const lines=['# LIN dispatcher 전체 구현 범위','',`생성: ${generatedAt}. 원본 실행 의미의 기준은 Steam. Vita handler 원문/leaf ASM도 연결하지만 실행 동등성은 검증 전이다.`,``, `분류: handler-local ${coverage['handler-local']} / partial ${coverage.partial} / unimplemented ${coverage.unimplemented}. handler-local은 명령 자체가 marker/skip/yield인 경우에만 사용한다. 게임/하위 시스템 전체 호환을 뜻하지 않는다.`,``, '고정 구조/가변 구조의 해독과 실행 복원은 독립 축이다. 7034/7035는 Steam/Vita ASM 대조로 zero-payload·return0이 확인됐으며 설치된 corpus에 없다. 직계 호출 목록과 전역 참조는 탐색 색인이며 하위 호출·비동기·callback 의존성이 모두 복원되었다는 증거가 아니다.','', '|opcode|Steam handler|Vita handler|Steam 횟수|Vita 횟수|구조|실행|구현 및 남은 범위|직계 호출 수|','|---|---|---|---:|---:|---|---|---|---:|'];
for(const r of handlerAudit)lines.push(`|${r.opcode}|${r.steam.address??'null'}|${r.vita.address??'null'}|${counts(0,'opcodes')[r.opcode]?.count??0}|${counts(1,'opcodes')[r.opcode]?.count??0}|${r.framing}|${r.execution}|${r.implementation.join(', ')}: ${r.limits}|${r.directCallees.length}|`);
lines.push('','## 7030 selector 전체 사용 목록','','아래 실행 범위는 보수적 분류다. 일부 분기라도 있는 경우 partial, 다른 모드/하위 시스템까지 성공을 뜻하지 않는다. 원작 handler09F570에 있는 미관측 selector도 별도 복원 대상이다.','','|selector(hex)|Steam 횟수|Vita 횟수|현재 실행 범위|원본 위치 예시|','|---|---:|---:|---|---|');
const verifiedSelectorNotes:Record<string,string>={
 '27':'partial. Steam 평가·결과 LIN 진입·다음 챕터 준비 Node 검증. 저장 확인에서 공통 웹 슬롯 작업으로 연결',
 '3d':'partial; Steam 17건의 지속 감전·입자·해제 Node 검증',
};
for(const key of [...new Set([...Object.keys(counts(0,'selectors')),...Object.keys(counts(1,'selectors'))])].sort((a,b)=>parseInt(a,16)-parseInt(b,16))){
 const a=counts(0,'selectors')[key],b=counts(1,'selectors')[key],ex=(a??b).examples[0];
 const status=verifiedSelectorNotes[key]??(['a','13','16','19','21','2e','2f'].includes(key)?'partial; 필수 상태/owner와 지원 submode 필요':'unimplemented; 실행 정지');
 lines.push(`|${key}|${a?.count??0}|${b?.count??0}|${status}|${ex.path}@${ex.offset}|`);
}
await writeFile('docs/LIN_OPCODE_COVERAGE.generated.ko.md',lines.join('\n')+'\n');
console.log('Wrote cache/verification/lin-full-corpus-audit.json');
