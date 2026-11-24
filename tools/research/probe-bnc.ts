/** Bounded opt-in local verification. Proprietary output stays in ignored cache. */
import { parseArgs } from 'node:util';
import path from 'node:path';
import { loadConfig, loadIndex, selectAsset, withAsset, atomicJson, sha256 } from '../../src/dataset.ts';
import { decodeBncSimpleMesh } from '../../src/formats/bnc.ts';

const { values } = parseArgs({ options: {
  config: { type: 'string', default: 'dataset.local.json' }, dataset: { type: 'string', default: 'udg-steam-ko' },
  asset: { type: 'string', multiple: true }, output: { type: 'string', default: 'cache/verification/p3-bnc.json' },
} });
const config = await loadConfig(path.resolve(values.config!)), index = await loadIndex(config, values.dataset!);
const records = [];
for (const selector of values.asset ?? ['data/_chr/en00_helmet.bnc', 'data/_chr/ariwall00.bnc', 'data/_chr/en00_helmet_anm.bnc', 'data/_chr/obj99_item_cell.bnc']) {
  const asset = selectAsset(index, selector);
  const data = await withAsset(config, index, asset, (archive, entry) => archive.readMember(entry, { maxBytes: 32 * 1024 * 1024 }));
  const common = { path: asset.path, assetId: asset.assetId, bytes: data.length, sourceSha256: sha256(data) };
  try {
    const mesh = decodeBncSimpleMesh(data);
    const bounds = { min: [Infinity, Infinity, Infinity], max: [-Infinity, -Infinity, -Infinity] };
    for (let i = 0; i < mesh.positions.length; i++) { const axis = i % 3; bounds.min[axis] = Math.min(bounds.min[axis], mesh.positions[i]); bounds.max[axis] = Math.max(bounds.max[axis], mesh.positions[i]); }
    records.push({ ...common, status: 'decoded-subset', name: mesh.name, vertexCount: mesh.positions.length / 3, triangles: mesh.indices.length / 3, candidateCornerUvPairs: mesh.cornerUvs.length / 2, uvStatus: mesh.uvStatus, coordinateSpace: mesh.coordinateSpace, sourceRanges: mesh.sourceRanges, bounds });
  } catch (error) { records.push({ ...common, status: 'unsupported', error: (error as Error).message }); }
}
const output = path.resolve(values.output!);
await atomicJson(output, { at: new Date().toISOString(), datasetFingerprint: index.fingerprint, modelRuntimeVerified: false, records });
console.log(JSON.stringify({ report: output, records }));
