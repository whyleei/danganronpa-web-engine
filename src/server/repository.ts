import { open, stat, realpath, type FileHandle } from 'node:fs/promises';
import { CpkArchive, type CpkEntry } from '../assets/cpk.ts';
import { getProfile, loadIndex, sourceFile, type Config, type DatasetIndex, type IndexedAsset, type ArchiveIdentity } from '../dataset.ts';

type Mount = { archive: CpkArchive; file: FileHandle; filename: string; identity: ArchiveIdentity; dev: number; ino: number };
export class RepositoryError extends Error {
  readonly status: number;
  constructor(message: string, status = 409) { super(message); this.status = status; }
}

/** One validated index and TOC per session. Any source change poisons the session. */
export class AssetRepository {
  readonly index: DatasetIndex;
  #mounts = new Map<string, Mount>();
  #assets = new Map<string, { asset: IndexedAsset; entry: CpkEntry; mount: Mount }>();
  #invalid = false;
  #closed = false;
  private constructor(index: DatasetIndex) { this.index = index; }
  static async create(config: Config, datasetId: string): Promise<AssetRepository> {
    const index = await loadIndex(config, datasetId), profile = getProfile(config, datasetId);
    const repository = new AssetRepository(index);
    try {
      for (const identity of index.archives) {
        const filename = await sourceFile(profile, identity.path);
        const archive = await CpkArchive.open(filename, { stringEncoding: profile.archiveEncoding });
        let file: FileHandle;
        try { file = await open(filename, 'r'); } catch (error) { await archive.close(); throw error; }
        let stamp;
        try { stamp = await file.stat(); } catch (error) { await Promise.allSettled([archive.close(), file.close()]); throw error; }
        const mount = { archive, file, filename, identity, dev: stamp.dev, ino: stamp.ino };
        repository.#mounts.set(identity.archiveId, mount);
        const toc = new Map(archive.entries.map(entry => [entry.path, entry]));
        for (const asset of index.assets.filter(asset => asset.archiveId === identity.archiveId)) {
          const entry = toc.get(asset.path);
          if (!entry || entry.offset !== asset.offset || entry.storedSize !== asset.storedSize || entry.extractedSize !== asset.extractedSize || entry.compression !== asset.compression || entry.id !== asset.id) throw new RepositoryError('Index does not match archive; re-index sources');
          repository.#assets.set(asset.assetId, { asset, entry, mount });
        }
      }
      await repository.validate();
      return repository;
    } catch (error) { await repository.close(); throw error; }
  }
  async validate(): Promise<void> {
    if (this.#closed || this.#invalid) throw new RepositoryError('Source session invalid; re-index and restart server');
    try {
      for (const mount of this.#mounts.values()) {
        if (await realpath(mount.filename) !== mount.filename) throw new Error('Source path changed');
        const [live, named] = await Promise.all([mount.file.stat(), stat(mount.filename)]);
        for (const s of [live, named]) if (!s.isFile() || s.size !== mount.identity.size || s.mtimeMs !== mount.identity.mtimeMs || s.dev !== mount.dev || s.ino !== mount.ino) throw new Error('Source changed');
      }
    } catch { this.#invalid = true; throw new RepositoryError('Source changed; re-index and restart server'); }
  }
  get(assetId: string) {
    const item = this.#assets.get(assetId);
    if (!item) throw new RepositoryError('Unknown assetId', 404);
    return { asset: item.asset, entry: item.entry, sourcePath: item.mount.filename };
  }
  async readMember(assetId:string,maxBytes=16*1024*1024):Promise<Buffer>{await this.validate();const item=this.#assets.get(assetId);if(!item)throw new RepositoryError('Unknown assetId',404);return item.mount.archive.readMember(item.entry,{maxBytes});}
  async close(): Promise<void> {
    this.#closed = true;
    await Promise.allSettled([...this.#mounts.values()].flatMap(m => [m.archive.close(), m.file.close()]));
  }
}
