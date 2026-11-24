/** Optional integration verification against user-provided sources; never bundled fixtures. */
import { parseArgs } from 'node:util';
import path from 'node:path';
import { open } from 'node:fs/promises';
import { CpkArchive } from '../src/assets/cpk.ts';
import { atomicJson, getProfile, loadConfig, loadIndex, sha256, sourceFile } from '../src/dataset.ts';
import { inspectAsset } from '../src/formats/inspect.ts';
import { decodeBtxToPng } from '../src/formats/btx.ts';

const {values} = parseArgs({options:{config:{type:'string',default:'dataset.local.json'},dataset:{type:'string',default:'udg-steam-ko'}}});
const config = await loadConfig(path.resolve(values.config!)), profile = getProfile(config,values.dataset!);
const index = await loadIndex(config,profile.id);
const maxBytes = 64 * 1024 * 1024;
const selected = new Set<string>();
const wanted = ['data/_cg/aim_fktb.btx','data/_font/ha/FontDeco.btx','data/_scr/ha/e00_000_100.lin','data/_evt/e00_000_200.ev8','data/_chr/ariwall00.bnc'];
for (const name of wanted) {
  const asset = index.assets.find(a=>a.path===name);
  if (!asset) throw new Error(`Required representative asset missing: ${name}`);
  selected.add(asset.assetId);
}
for (const identity of index.archives) {
  const entries = index.assets.filter(a=>a.archiveId===identity.archiveId && a.extractedSize<=maxBytes);
  const compressed = entries.filter(a=>a.compression==='crilayla').sort((a,b)=>a.extractedSize-b.extractedSize);
  for (const a of [compressed[0],compressed.at(-1),entries.find(a=>a.compression==='none'),...['.pak','.acb','.awb','.lin','.ev8','.btx','.bnc'].map(ext=>entries.find(a=>a.path.endsWith(ext)))]) if(a) selected.add(a.assetId);
}
const records:any[] = [];
for (const identity of index.archives) {
  const filename = await sourceFile(profile,identity.path);
  const archive = await CpkArchive.open(filename,{stringEncoding:profile.archiveEncoding});
  try {
    for (const asset of index.assets.filter(a=>a.archiveId===identity.archiveId && selected.has(a.assetId))) {
      const entry = archive.entries.find(e=>e.path===asset.path)!;
      process.stderr.write(`Reading ${asset.path} (${asset.extractedSize} decoded bytes)\n`);
      const data = await archive.readMember(entry,{maxBytes});
      if(data.length!==asset.extractedSize)throw new Error(`Size mismatch: ${asset.path}`);
      const record:any = {assetId:asset.assetId,path:asset.path,storedSize:asset.storedSize,extractedSize:data.length,compression:asset.compression,sha256:sha256(data)};
      if(/\.(btx|lin|ev8|bnc|pak|acb|awb)$/.test(asset.path)) {
        let inspected;
        try { inspected=inspectAsset(data,asset.path); }
        catch(error) {
          if(wanted.includes(asset.path) && profile.platform==='steam') throw error;
          record.inspection={status:'unsupported',message:(error as Error).message};
          records.push(record);
          process.stderr.write(`Decompression verified; format unsupported: ${asset.path}: ${(error as Error).message}\n`);
          continue;
        }
        // Report counts, not the full script content or wave tables.
        if (inspected.text) inspected.text={count:inspected.text.count,encoding:inspected.text.encoding,hangulStrings:inspected.text.strings.filter((s:string)=>/[\uac00-\ud7a3]/.test(s)).length};
        if(inspected.waves)inspected.waves=inspected.waves.slice(0,3);
        if(inspected.members) inspected.members={count:inspected.members.length,sample:inspected.members.slice(0,3)};
        record.inspection=inspected;
      }
      if(asset.path.endsWith('.btx')) {
        const png=decodeBtxToPng(data);
        if(!png.subarray(0,8).equals(Buffer.from('89504e470d0a1a0a','hex')))throw new Error('Invalid PNG output');
        record.png={bytes:png.length,sha256:sha256(png),width:png.readUInt32BE(16),height:png.readUInt32BE(20)};
      }
      records.push(record);
      process.stderr.write(`Verified ${asset.path} (${data.length} bytes)\n`);
    }
  } finally {await archive.close();}
}
// Exercise a real >4GiB file offset without buffering the movie.
const beyond4G = index.assets.find(a=>a.offset>0x100000000 && a.storedSize>=32);
if(beyond4G) {
  const identity=index.archives.find(a=>a.archiveId===beyond4G.archiveId)!;
  const file=await open(await sourceFile(profile,identity.path),'r');
  try {
    const b=Buffer.alloc(32), {bytesRead}=await file.read(b,0,b.length,beyond4G.offset);
    if(bytesRead!==32)throw new Error('Large offset read failed');
    records.push({path:beyond4G.path,offset:beyond4G.offset,largeOffsetReadBytes:bytesRead,headHex:b.toString('hex')});
  } finally {await file.close();}
}
const report={schemaVersion:1,datasetId:profile.id,datasetFingerprint:index.fingerprint,archives:index.archives.length,assets:index.assets.length,
  compressionCounts:Object.fromEntries(['none','crilayla','unknown'].map(kind=>[kind,index.assets.filter(a=>a.compression===kind).length])),samples:records,
  limitations:'Representative decoding and format structure checks only; no VM semantics, original gameplay, Firefox or iPhone Safari playback verified.'};
const destination=path.join(config.cacheRoot,'verification',`${profile.id}.json`);
Object.assign(report, {decodedSamples:records.filter(r=>r.sha256).length,unsupportedFormats:records.filter(r=>r.inspection?.status==='unsupported').map(r=>({path:r.path,message:r.inspection.message}))});
await atomicJson(destination,report);
process.stdout.write(JSON.stringify({datasetId:profile.id,decodedSamples:records.filter(r=>r.sha256).length,unsupportedFormats:records.filter(r=>r.inspection?.status==='unsupported').map(r=>r.path),largeOffsetRead:!!beyond4G,report:destination})+'\n');
