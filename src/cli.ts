import { parseArgs } from 'node:util';
import { pathToFileURL } from 'node:url';
import { createReadStream, createWriteStream } from 'node:fs';
import { open, stat, mkdir, readFile, rename, unlink, writeFile } from 'node:fs/promises';
import { pipeline } from 'node:stream/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { atomicJson, buildIndex, fileHash, getProfile, indexFile, loadConfig, loadIndex, selectAsset, sha256, sourceFile, withAsset } from './dataset.ts';
import type { Config, DatasetIndex, IndexedAsset } from './dataset.ts';
import { inspectAsset } from './formats/inspect.ts';
import { decodeBtxToPng } from './formats/btx.ts';
import { cachedDerivative } from './cache.ts';
import { transcodeUsm } from './media.ts';
import { transcodeAwbWave } from './audio.ts';
import { ffmpegVersion } from './tooling.ts';
import {importPreparedAssets,verifyPreparedAssets} from './server/prepared-store.ts';

export const CONVERTER_VERSION = 'udg-btx-png-v2';
function output(value: unknown) { process.stdout.write(JSON.stringify(value, (_k,v)=>typeof v==='bigint'?v.toString():v, 2) + '\n'); }
function compact(value:any):any {
  if(Array.isArray(value)) return value.length>8?{count:value.length,sample:value.slice(0,8).map(compact)}:value.map(compact);
  if(value && typeof value==='object') return Object.fromEntries(Object.entries(value).map(([k,v])=>[k,compact(v)]));
  return value;
}
function required(value: unknown, name: string): string { if (typeof value !== 'string' || !value) throw new Error(`Missing --${name}`); return value; }
function limit(value: string | undefined): number {
  if (value === undefined) return 64 * 1024 * 1024;
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 1 || n > 1024 * 1024 * 1024) throw new Error('--max-bytes must be 1..1073741824');
  return n;
}
async function prefix(config:Config, index:DatasetIndex, asset:IndexedAsset, count:number) {
  return withAsset(config,index,asset,async()=>{
  const identity = index.archives.find(a=>a.archiveId===asset.archiveId)!;
  const filename = await sourceFile(getProfile(config,index.datasetId),identity.path);
  const handle = await open(filename,'r');
  try {
    const buffer = Buffer.alloc(Math.min(count,asset.storedSize));
    const {bytesRead} = await handle.read(buffer,0,buffer.length,asset.offset);
    if (bytesRead !== buffer.length) throw new Error('Truncated source');
    return buffer;
  } finally { await handle.close(); }
  });
}

export async function main(args = process.argv.slice(2)) {
  const {values:v,positionals:p} = parseArgs({ args, allowPositionals:true, options:{
    config:{type:'string',default:'dataset.local.json'}, dataset:{type:'string',default:'udg-steam-ko'}, asset:{type:'string'},
    filter:{type:'string'}, raw:{type:'boolean'}, 'max-bytes':{type:'string'}, 'steam-root':{type:'string'}, 'vita-root':{type:'string'},
    'full-hash':{type:'boolean'}, help:{type:'boolean'},
    details:{type:'boolean'}, limit:{type:'string',default:'100'}, offset:{type:'string',default:'0'},
    'audio-track':{type:'string'}, 'sample-seconds':{type:'string'}, 'wave-id':{type:'string'},plan:{type:'string'}, 'prepared-cache':{type:'string'},
  }});
  const command = p[0];
  if (v.help || !command) {
    process.stdout.write(`UDG asset tools (Node >=24.12)\n\ninit --steam-root <path> [--vita-root <path>] [--config dataset.local.json]\nindex [--dataset udg-steam-ko]\nlist [--filter substring] [--offset 0 --limit 100]\ninspect --asset <assetId-or-member-path> [--details] [--max-bytes 67108864]\nextract --asset <id-or-path> [--raw] [--max-bytes N]\nconvert --asset <BTX-id-or-path>   (supported BTX -> PNG)\nconvert --asset <USM-id-or-path> --audio-track N [--sample-seconds N]\nconvert --asset <AWB-id-or-path> --wave-id N [--sample-seconds N]\nimport --plan <json> [--dataset udg-steam-ko]\nverify-prepared [--prepared-cache <cacheRoot>] [--dataset udg-steam-ko]\nverify [--full-hash]\n\nAll generated files remain under configured cacheRoot. Sources are read-only.\n`);
    return;
  }
  if (p.length !== 1) throw new Error('Expected one command; use --help');
  if(v['prepared-cache']!==undefined&&command!=='verify-prepared')throw new Error('--prepared-cache requires verify-prepared');
  const configPath = path.resolve(v.config!);
  if (command === 'init') {
    const datasets:any[] = [];
    if (v['steam-root']) datasets.push({id:'udg-steam-ko',game:'udg',platform:'steam',textLocale:'ko-KR',voiceLocale:'und',archiveEncoding:'shift_jis',sourceRoot:path.resolve(v['steam-root']),archives:[1,2,3,4,5].map(n=>`ha/a${n}.cpk`),duplicatePolicy:'error'});
    if (v['vita-root']) datasets.push({id:'udg-vita-ko',game:'udg',platform:'vita',textLocale:'ko-KR',voiceLocale:'und',archiveEncoding:'shift_jis',sourceRoot:path.resolve(v['vita-root']),archives:['cpk/dso_ha.cpk'],duplicatePolicy:'error'});
    if (!datasets.length) throw new Error('init requires --steam-root or --vita-root');
    await mkdir(path.dirname(configPath),{recursive:true});
    await writeFile(configPath,JSON.stringify({schemaVersion:1,cacheRoot:'./cache',datasets},null,2)+'\n',{flag:'wx'});
    output({config:configPath,datasets:datasets.map(d=>d.id)}); return;
  }
  const config:Config=v['prepared-cache']!==undefined
    ?{schemaVersion:1,cacheRoot:path.resolve(required(v['prepared-cache'],'prepared-cache')),datasets:[]}
    :await loadConfig(configPath);
  if(command==='verify-prepared'){
    const report=await verifyPreparedAssets(config,v.dataset!);
    output(report);
    if(!report.complete)process.exitCode=1;
    return;
  }
  if(command==='import'){
    const plan=JSON.parse(await readFile(required(v.plan,'plan'),'utf8'));
    const cancel=new AbortController(),abort=()=>cancel.abort();
    process.once('SIGINT',abort);process.once('SIGTERM',abort);
    try{output(await importPreparedAssets(config,v.dataset!,plan,cancel.signal));}
    finally{process.removeListener('SIGINT',abort);process.removeListener('SIGTERM',abort);}
    return;
  }
  const profile = getProfile(config,v.dataset!);
  if (command === 'index') {
    const index = await buildIndex(profile,m=>process.stderr.write(m+'\n'));
    await atomicJson(indexFile(config,profile.id),index);
    output({datasetId:index.datasetId,fingerprint:index.fingerprint,archives:index.archives.length,assets:index.assets.length,duplicates:index.duplicates.length,index:indexFile(config,profile.id)});
    return;
  }
  const index = await loadIndex(config,profile.id);
  if (command === 'list') {
    const start=Number(v.offset),count=Number(v.limit);
    if(!Number.isSafeInteger(start)||start<0||!Number.isSafeInteger(count)||count<1||count>1000)throw new Error('list requires offset >=0 and limit 1..1000');
    const matches=index.assets.filter(a=>!v.filter || a.path.includes(v.filter));
    output({total:matches.length,offset:start,assets:matches.slice(start,start+count).map(a=>({assetId:a.assetId,path:a.path,storedSize:a.storedSize,extractedSize:a.extractedSize,compression:a.compression}))});
    return;
  }
  if (command === 'verify') {
    if (v['full-hash']) for (const identity of index.archives) {
      const digest = await fileHash(await sourceFile(profile,identity.path));
      if (digest!==identity.sha256) throw new Error(`Archive SHA-256 mismatch: ${identity.path}`);
    }
    output({datasetId:index.datasetId,assets:index.assets.length,stamp:'matched',fullHash:v['full-hash']?'matched':'not-requested'}); return;
  }
  if (!['inspect','extract','convert'].includes(command)) throw new Error(`Unknown command: ${command}`);
  const asset = selectAsset(index,required(v.asset,'asset'));
  const maxBytes = limit(v['max-bytes']);
  if (command === 'inspect') {
    // Container headers can be inspected without downloading/decoding an entire movie or AWB.
    const partial = asset.compression === 'none' && asset.extractedSize > maxBytes;
    const data = partial ? await prefix(config,index,asset,Math.min(maxBytes,1024*1024)) : await withAsset(config,index,asset,(a,e)=>a.readMember(e,{maxBytes}));
    const inspected=inspectAsset(data,asset.path);
    output({asset,partial,bytesInspected:data.length,format:v.details?inspected:compact(inspected)}); return;
  }
  const directory = path.join(config.cacheRoot,command==='extract'?'extracted':'derived');
  await mkdir(directory,{recursive:true});
  if (command === 'extract') {
    const destination = path.join(directory,`${asset.assetId}${v.raw?'.stored':''}${path.extname(asset.path)}`);
    const temporary = `${destination}.${randomUUID()}.tmp`;
    try {
      if (v.raw || asset.compression==='none') {
        // Includes >4GiB offsets and large video members, never buffers the whole member.
        const identity = index.archives.find(a=>a.archiveId===asset.archiveId)!;
        const source = await sourceFile(profile,identity.path);
        await withAsset(config,index,asset,async()=>{
          if (asset.storedSize) await pipeline(createReadStream(source,{start:asset.offset,end:asset.offset+asset.storedSize-1}),createWriteStream(temporary,{flags:'wx'}));
          else await writeFile(temporary,Buffer.alloc(0),{flag:'wx'});
        });
      } else {
        const data = await withAsset(config,index,asset,(a,e)=>a.readMember(e,{maxBytes}));
        await writeFile(temporary,data,{flag:'wx'});
      }
      await rename(temporary,destination);
    } finally { await unlink(temporary).catch(()=>{}); }
    output({assetId:asset.assetId,path:destination,bytes:(await stat(destination)).size,sha256:await fileHash(destination),raw:!!v.raw}); return;
  }
  const extension=path.extname(asset.path).toLowerCase();
  if(extension==='.usm' || extension==='.awb') {
    if(asset.compression!=='none')throw new Error('Streaming media conversion requires an uncompressed CPK member');
    const video=extension==='.usm';
    const selection=Number(required(video?v['audio-track']:v['wave-id'],video?'audio-track':'wave-id'));
    if(!Number.isSafeInteger(selection)||selection<0||selection>(video?255:0xffffffff))throw new Error(`Invalid ${video?'audio-track':'wave-id'}`);
    const sampleSeconds=v['sample-seconds']===undefined?undefined:Number(v['sample-seconds']);
    if(sampleSeconds!==undefined && (!Number.isFinite(sampleSeconds)||sampleSeconds<=0||sampleSeconds>3600))throw new Error('--sample-seconds must be (0,3600]');
    const toolVersion=await ffmpegVersion();
    const converter=video?'udg-usm-h264-aac-v3':'udg-awb-aac-v2';
    const streamSelection=video?{audioTrack:selection}:{waveId:selection};
    const cacheKey=sha256(JSON.stringify({dataset:index.fingerprint,assetId:asset.assetId,converter,toolVersion,...streamSelection,sampleSeconds:sampleSeconds??null}));
    const destination=path.join(directory,`${cacheKey}.${video?'mp4':'m4a'}`);
    const metadata={schemaVersion:1,datasetFingerprint:index.fingerprint,assetId:asset.assetId,converter,toolVersion,...streamSelection,sampleSeconds:sampleSeconds??null};
    if(await cachedDerivative(destination,metadata)) {output({path:destination,cacheKey,cacheHit:true});return;}
    await unlink(destination).catch(e=>{if(e.code!=='ENOENT')throw e;});
    const identity=index.archives.find(a=>a.archiveId===asset.archiveId)!;
    const source=await sourceFile(profile,identity.path);
    const result=await withAsset(config,index,asset,(_a,entry)=>video?transcodeUsm(source,entry,destination,{audioTrack:selection,sampleSeconds}):transcodeAwbWave(source,entry,destination,{waveId:selection,sampleSeconds}));
    await atomicJson(destination+'.json',{...metadata,outputSha256:await fileHash(destination),bytes:result.outputBytes,result});
    output({assetId:asset.assetId,path:destination,cacheKey,cacheHit:false,...result});return;
  }
  if (extension!=='.btx') throw new Error('Conversion unavailable for this format; use inspect or extract');
  const data = await withAsset(config,index,asset,(a,e)=>a.readMember(e,{maxBytes}));
  const sourceHash = sha256(data);
  const cacheKey = sha256(JSON.stringify({dataset:index.fingerprint,assetId:asset.assetId,sourceHash,converter:CONVERTER_VERSION,output:'png'}));
  const destination = path.join(directory,`${cacheKey}.png`);
  const metadata={schemaVersion:1,assetId:asset.assetId,datasetFingerprint:index.fingerprint,sourceSha256:sourceHash,converter:CONVERTER_VERSION};
  if(await cachedDerivative(destination,metadata)) {
    output({assetId:asset.assetId,path:destination,bytes:(await stat(destination)).size,cacheKey,cacheHit:true});return;
  }
  const png = decodeBtxToPng(data, asset.path);
  const temporary = `${destination}.${randomUUID()}.tmp`;
  try { await writeFile(temporary,png,{flag:'wx'}); await rename(temporary,destination); }
  finally { await unlink(temporary).catch(()=>{}); }
  await atomicJson(destination+'.json',{...metadata,outputSha256:sha256(png),bytes:png.length});
  output({assetId:asset.assetId,path:destination,bytes:png.length,cacheKey,cacheHit:false});
}

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(e=>{process.stderr.write(`${e.name}: ${e.message}\n`);process.exitCode=1;});
