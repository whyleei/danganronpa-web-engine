import { createHash, randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, writeFile, rename, realpath, stat, unlink } from 'node:fs/promises';
import path from 'node:path';
import { CpkArchive } from './assets/cpk.ts';
import type { CpkEntry } from './assets/cpk.ts';

export type Profile = {
  id: string; game: 'udg'; platform: 'steam' | 'vita'; textLocale: string; voiceLocale: string;
  sourceRoot: string; archives: string[]; archiveEncoding: 'utf-8' | 'shift_jis'; duplicatePolicy: 'error' | 'first' | 'last';
};
export type Config = { schemaVersion: 1; cacheRoot: string; datasets: Profile[] };
export type IndexedAsset = CpkEntry & { assetId: string; archiveId: string };
export type ArchiveIdentity = { archiveId: string; path: string; size: number; mtimeMs: number; sha256: string };
export type DatasetIndex = {
  schemaVersion: 1; game: 'udg'; datasetId: string; platform: string; textLocale: string; voiceLocale: string;
  fingerprint: string; generatedAt: string; archiveEncoding: Profile['archiveEncoding']; duplicatePolicy: Profile['duplicatePolicy'];
  archives: ArchiveIdentity[]; assets: IndexedAsset[];
  duplicates: { path: string; assetIds: string[]; selectedAssetId: string | null }[];
};
export const sha256 = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');

export function safeRelative(value: unknown): string {
  if (typeof value !== 'string' || !value || value.includes('\0') || value.includes(':') || value.startsWith('/') || value.startsWith('\\')) {
    throw new Error(`Expected a relative asset path: ${String(value)}`);
  }
  const normalized = value.replaceAll('\\', '/');
  if (normalized.split('/').some(p => p === '..' || p === '.' || !p)) throw new Error(`Unsafe relative path: ${value}`);
  return normalized;
}
function identifier(value: unknown): value is string { return typeof value === 'string' && /^[a-z0-9][a-z0-9_-]{0,79}$/.test(value); }
function object(value: unknown): value is Record<string, any> { return !!value && typeof value === 'object' && !Array.isArray(value); }

export async function loadConfig(filename: string): Promise<Config> {
  const input = JSON.parse(await readFile(filename, 'utf8'));
  if (!object(input) || input.schemaVersion !== 1 || typeof input.cacheRoot !== 'string' || !input.cacheRoot || !Array.isArray(input.datasets) || !input.datasets.length) throw new Error('Invalid configuration v1');
  const ids = new Set<string>();
  for (const p of input.datasets) {
    if (!object(p) || !identifier(p.id) || ids.has(p.id) || p.game !== 'udg' || !['steam','vita'].includes(p.platform) ||
        typeof p.textLocale !== 'string' || !p.textLocale || typeof p.voiceLocale !== 'string' || !p.voiceLocale ||
        typeof p.sourceRoot !== 'string' || !p.sourceRoot || !Array.isArray(p.archives) || !p.archives.length ||
        !['utf-8','shift_jis'].includes(p.archiveEncoding) || !['error','first','last'].includes(p.duplicatePolicy)) throw new Error(`Invalid dataset profile: ${p?.id}`);
    p.archives = p.archives.map(safeRelative);
    if (new Set(p.archives).size !== p.archives.length) throw new Error(`Repeated archive: ${p.id}`);
    ids.add(p.id);
    p.sourceRoot = path.resolve(path.dirname(filename), p.sourceRoot);
  }
  input.cacheRoot = path.resolve(path.dirname(filename), input.cacheRoot);
  return input as Config;
}
export function getProfile(config: Config, id: string): Profile {
  const profile = config.datasets.find(p => p.id === id);
  if (!profile) throw new Error(`Unknown dataset: ${id}`);
  return profile;
}
export async function sourceFile(profile: Profile, relative: string): Promise<string> {
  const root = await realpath(profile.sourceRoot);
  const filename = await realpath(path.join(root, safeRelative(relative)));
  const rel = path.relative(root, filename);
  if (!rel || rel === '..' || rel.startsWith(`..${path.sep}`) || path.isAbsolute(rel)) throw new Error('Source escaped configured root');
  return filename;
}
export async function atomicJson(filename: string, value: unknown) {
  await mkdir(path.dirname(filename), { recursive: true });
  const tmp = `${filename}.${randomUUID()}.tmp`;
  try {
    await writeFile(tmp, JSON.stringify(value, null, 2) + '\n', { flag: 'wx' });
    await rename(tmp, filename);
  } finally { await unlink(tmp).catch(() => {}); }
}
export async function fileHash(filename: string) {
  const hash = createHash('sha256');
  for await (const chunk of createReadStream(filename)) hash.update(chunk);
  return hash.digest('hex');
}
export function resolveDuplicates(assets: IndexedAsset[], policy: Profile['duplicatePolicy']) {
  const paths = new Map<string, IndexedAsset[]>();
  for (const asset of assets) {
    const bucket = paths.get(asset.path) ?? [];
    bucket.push(asset); paths.set(asset.path, bucket);
  }
  return [...paths].filter(([, a]) => a.length > 1).map(([name, entries]) => ({
    path: name, assetIds: entries.map(a => a.assetId),
    selectedAssetId: policy === 'error' ? null : (policy === 'first' ? entries[0] : entries.at(-1)!).assetId,
  }));
}
export function validateIndexShape(index:any, profile:Profile):asserts index is DatasetIndex {
  if(!object(index) || index.schemaVersion!==1 || index.game!=='udg' || index.datasetId!==profile.id || index.platform!==profile.platform ||
    index.textLocale!==profile.textLocale || index.voiceLocale!==profile.voiceLocale || index.archiveEncoding!==profile.archiveEncoding ||
    index.duplicatePolicy!==profile.duplicatePolicy || !Array.isArray(index.archives) || !Array.isArray(index.assets) ||
    !Array.isArray(index.duplicates) || !/^[0-9a-f]{64}$/.test(index.fingerprint) ||
    JSON.stringify(index.archives.map((a:any)=>a?.path))!==JSON.stringify(profile.archives)) throw new Error('Stale or invalid index; rebuild it');
  const archiveMap=new Map<string,ArchiveIdentity>();
  const nonnegative=(n:unknown):n is number=>typeof n==='number' && Number.isSafeInteger(n) && n>=0;
  for(const [position,a] of index.archives.entries()) {
    if(!object(a)||!nonnegative(a.size)||!Number.isFinite(a.mtimeMs)||!/^[0-9a-f]{64}$/.test(a.sha256)||a.archiveId!==`a${position}-${a.sha256.slice(0,16)}`)throw new Error('Invalid archive identity');
    safeRelative(a.path);archiveMap.set(a.archiveId,a as ArchiveIdentity);
  }
  const ids=new Set<string>(),paths=new Set<string>();
  for(const a of index.assets) {
    if(!object(a)||typeof a.assetId!=='string'||!/^[0-9a-f]{32}$/.test(a.assetId)||ids.has(a.assetId)||!nonnegative(a.offset)||!nonnegative(a.storedSize)||!nonnegative(a.extractedSize)||
      !['none','crilayla','unknown'].includes(a.compression)||(a.id!==undefined&&!nonnegative(a.id)))throw new Error('Invalid indexed asset');
    safeRelative(a.path);
    const archive=archiveMap.get(a.archiveId);
    if(!archive||a.offset>archive.size-a.storedSize||a.assetId!==sha256(`${profile.platform}\0${archive.path}\0${archive.sha256}\0${a.path}`).slice(0,32))throw new Error('Invalid indexed asset reference or range');
    if(a.compression==='none'&&a.storedSize!==a.extractedSize)throw new Error('Indexed size mismatch');
    const key=a.archiveId+'\0'+a.path;
    if(paths.has(key))throw new Error('Duplicate member in indexed archive');
    paths.add(key);ids.add(a.assetId);
  }
  if(JSON.stringify(index.duplicates)!==JSON.stringify(resolveDuplicates(index.assets,profile.duplicatePolicy)))throw new Error('Invalid duplicate resolution table');
  const fingerprint=sha256(JSON.stringify({game:profile.game,platform:profile.platform,textLocale:profile.textLocale,voiceLocale:profile.voiceLocale,archiveEncoding:profile.archiveEncoding,duplicatePolicy:profile.duplicatePolicy,archives:index.archives.map((a:any)=>({path:a.path,sha256:a.sha256}))}));
  if(index.fingerprint!==fingerprint)throw new Error('Dataset fingerprint mismatch');
}
export async function buildIndex(profile: Profile, progress = (_message: string) => {}): Promise<DatasetIndex> {
  const archives: ArchiveIdentity[] = [];
  const assets: IndexedAsset[] = [];
  for (const [position, relative] of profile.archives.entries()) {
    const filename = await sourceFile(profile, relative);
    const before = await stat(filename);
    progress(`Indexing and SHA-256: ${relative} (${before.size} bytes)`);
    const archive = await CpkArchive.open(filename,{stringEncoding:profile.archiveEncoding});
    try {
      const digest = await fileHash(filename);
      const after = await stat(filename);
      if (before.size !== after.size || before.mtimeMs !== after.mtimeMs) throw new Error(`Source changed while indexing: ${relative}`);
      const archiveId = `a${position}-${digest.slice(0,16)}`;
      archives.push({ archiveId, path: relative, size: after.size, mtimeMs: after.mtimeMs, sha256: digest });
      for (const entry of archive.entries) assets.push({ ...entry, archiveId, assetId: sha256(`${profile.platform}\0${relative}\0${digest}\0${entry.path}`).slice(0,32) });
    } finally { await archive.close(); }
  }
  const fingerprint = sha256(JSON.stringify({ game: profile.game, platform: profile.platform, textLocale: profile.textLocale, voiceLocale: profile.voiceLocale, archiveEncoding:profile.archiveEncoding, duplicatePolicy: profile.duplicatePolicy, archives: archives.map(a => ({ path:a.path, sha256:a.sha256 })) }));
  return { schemaVersion:1, game:'udg', datasetId:profile.id, platform:profile.platform, textLocale:profile.textLocale, voiceLocale:profile.voiceLocale,
    fingerprint, generatedAt:new Date().toISOString(), archiveEncoding:profile.archiveEncoding, duplicatePolicy:profile.duplicatePolicy, archives, assets, duplicates:resolveDuplicates(assets,profile.duplicatePolicy) };
}
export const indexFile = (config: Config, id: string) => path.join(config.cacheRoot, 'index', `${id}.json`);

export async function loadIndex(config: Config, id: string): Promise<DatasetIndex> {
  const profile = getProfile(config,id);
  const index = JSON.parse(await readFile(indexFile(config,id), 'utf8'));
  validateIndexShape(index,profile);
  for (const archive of index.archives) {
    const stamp = await stat(await sourceFile(profile,archive.path));
    if (stamp.size !== archive.size || stamp.mtimeMs !== archive.mtimeMs) throw new Error(`Source changed; re-index ${archive.path}`);
  }
  return index;
}
export function selectAsset(index: DatasetIndex, selector: string): IndexedAsset {
  const id = index.assets.find(a => a.assetId === selector);
  if (id) return id;
  const asset = findAssetPath(index,selector);
  if (!asset) throw new Error(`Asset not found: ${selector}`);
  return asset;
}

/** Steam resource recipes sometimes differ in ASCII case from the CPK TOC. */
export function findAssetPath(index:DatasetIndex,selector:string):IndexedAsset|undefined{
  let matches=index.assets.filter(a=>a.path===selector);
  if(!matches.length&&index.platform==='steam'){
    const fold=(name:string)=>name.replace(/[A-Z]/g,c=>c.toLowerCase());
    const key=fold(selector);
    matches=index.assets.filter(a=>fold(a.path)===key);
    if(matches.some(a=>a.path!==matches[0].path))throw Error(`Ambiguous asset path; select assetId explicitly: ${selector}`);
  }
  if(!matches.length)return;
  if (matches.length === 1) return matches[0];
  const resolution = index.duplicates.find(d => d.path === matches[0].path)?.selectedAssetId;
  if (!resolution) throw new Error(`Ambiguous asset path; select assetId explicitly: ${selector}`);
  return matches.find(a => a.assetId === resolution)!;
}
export async function withAsset<T>(config: Config, index: DatasetIndex, asset: IndexedAsset, fn: (archive:CpkArchive, entry:CpkEntry) => Promise<T>): Promise<T> {
  const identity = index.archives.find(a => a.archiveId === asset.archiveId);
  if (!identity) throw new Error('Invalid archive reference');
  const filename = await sourceFile(getProfile(config,index.datasetId),identity.path);
  const archive = await CpkArchive.open(filename,{stringEncoding:getProfile(config,index.datasetId).archiveEncoding});
  try {
    const entry = archive.entries.find(e => e.path === asset.path);
    if (!entry || entry.offset !== asset.offset || entry.storedSize !== asset.storedSize || entry.extractedSize !== asset.extractedSize || entry.compression !== asset.compression || entry.id !== asset.id) throw new Error('Index does not match archive');
    return await fn(archive, entry);
  } finally { await archive.close(); }
}
