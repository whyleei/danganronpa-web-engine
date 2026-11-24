import { open, type FileHandle } from 'node:fs/promises';
import { AssetFormatError, requireRange, safeInteger } from './errors.ts';
import { decodeUtfPacket, parseUtf, type UtfRow } from './utf.ts';
import { decompressCrilayla } from './crilayla.ts';

export interface CpkEntry {
  readonly path: string; readonly offset: number; readonly storedSize: number; readonly extractedSize: number;
  readonly id?: number; readonly compression: 'none' | 'crilayla' | 'unknown';
}
const MAX_TABLE = 32 * 1024 * 1024, DEFAULT_MAX_MEMBER = 256 * 1024 * 1024;

export function normalizeMemberPath(path: string): string {
  if (typeof path !== 'string' || /[\x00-\x1f\x7f:]/.test(path)) throw new AssetFormatError('Invalid member path');
  const slash = path.replaceAll('\\', '/');
  if (slash.startsWith('/') || /^[a-z]:/i.test(slash)) throw new AssetFormatError('Absolute member path is forbidden');
  const parts = slash.split('/');
  if (parts.some(part => part === '.' || part === '..')) throw new AssetFormatError('Relative traversal in member path');
  const normalized = parts.filter(Boolean).join('/');
  if (!normalized) throw new AssetFormatError('Empty member path');
  return normalized;
}

export class CpkArchive {
  readonly sourcePath: string;
  readonly size: number;
  readonly header: UtfRow;
  readonly entries: CpkEntry[];
  #file: FileHandle;
  #members: Set<CpkEntry>;
  #closed = false;
  private constructor(file: FileHandle, sourcePath: string, size: number, header: UtfRow, entries: CpkEntry[]) {
    this.#file = file; this.sourcePath = sourcePath; this.size = size; this.header = header; this.entries = entries;
    this.#members = new Set(entries);
  }
  static async open(path: string, options: { stringEncoding?: string } = {}): Promise<CpkArchive> {
    const file = await open(path, 'r');
    try {
      const stat = await file.stat({ bigint: true });
      if (!stat.isFile()) throw new AssetFormatError('CPK source is not a regular file');
      const size = safeInteger(stat.size, 'CPK file size');
      async function readExact(offset: number, length: number): Promise<Buffer> {
        requireRange(offset, length, size, 'CPK read');
        const b = Buffer.allocUnsafe(length);
        for (let pos = 0; pos < length;) {
          const result = await file.read(b, pos, length - pos, offset + pos);
          if (!result.bytesRead) throw new AssetFormatError('CPK changed or was truncated during read');
          pos += result.bytesRead;
        }
        return b;
      }
      async function packet(offset: number, magic: string) {
        const outer = await readExact(offset, 16);
        if (outer.subarray(0, 4).toString('ascii') !== magic) throw new AssetFormatError(`Expected ${magic} packet at ${offset}`);
        const length = safeInteger(outer.readBigUInt64LE(8), 'CPK UTF packet length');
        if (length < 32 || length > MAX_TABLE) throw new AssetFormatError('CPK table exceeds size bounds', 'LIMIT_EXCEEDED');
        const data = decodeUtfPacket(await readExact(offset + 16, length));
        const table = parseUtf(data, 0, options);
        if (table.byteLength !== length) throw new AssetFormatError('CPK UTF inner/outer size mismatch');
        return table;
      }
      const headerTable = await packet(0, 'CPK ');
      if (headerTable.rows.length !== 1) throw new AssetFormatError('CPK header must have one row');
      const header = headerTable.rows[0];
      if (header.TocOffset === null || header.TocOffset === undefined || header.TocOffset === 0) throw new AssetFormatError('CPK without TOC is unsupported (ITOC-only)', 'UNSUPPORTED_FORMAT');
      const tocOffset = safeInteger(header.TocOffset, 'CPK TocOffset'), contentOffset = safeInteger(header.ContentOffset, 'CPK ContentOffset');
      requireRange(contentOffset, 0, size, 'CPK content start');
      const toc = await packet(tocOffset, 'TOC ');
      if (header.Files !== undefined && safeInteger(header.Files, 'CPK Files') !== toc.rows.length) throw new AssetFormatError('CPK TOC count disagrees with header');
      const base = Math.min(tocOffset, contentOffset);
      const entries: CpkEntry[] = [], paths = new Set<string>();
      for (const row of toc.rows) {
        if (typeof row.FileName !== 'string' || (row.DirName != null && typeof row.DirName !== 'string')) throw new AssetFormatError('CPK member name is missing or invalid');
        const path = normalizeMemberPath((row.DirName ? row.DirName.replace(/[\\/]+$/, '') + '/' : '') + row.FileName);
        if (paths.has(path)) throw new AssetFormatError(`Duplicate normalized CPK path ${path}`, 'DUPLICATE_PATH');
        paths.add(path);
        const relative = safeInteger(row.FileOffset, `${path} FileOffset`), storedSize = safeInteger(row.FileSize, `${path} FileSize`);
        const extractedSize = safeInteger(row.ExtractSize, `${path} ExtractSize`), offset = base + relative;
        requireRange(offset, storedSize, size, `CPK member ${path}`);
        let compression: CpkEntry['compression'] = 'none';
        if (storedSize !== extractedSize) {
          const head = await readExact(offset, Math.min(storedSize, 8));
          compression = head.toString('ascii') === 'CRILAYLA' ? 'crilayla' : 'unknown';
        }
        entries.push(Object.freeze({ path, offset, storedSize, extractedSize, ...(row.ID == null ? {} : { id: safeInteger(row.ID, `${path} ID`) }), compression }));
      }
      return new CpkArchive(file, path, size, header, Object.freeze(entries) as unknown as CpkEntry[]);
    } catch (error) { await file.close(); throw error; }
  }
  async readStored(entry: CpkEntry, options: { maxBytes?: number } = {}): Promise<Buffer> {
    if (this.#closed) throw new AssetFormatError('CPK archive is closed', 'CLOSED');
    if (!this.#members.has(entry)) throw new AssetFormatError('Member does not belong to this archive');
    const limit = safeInteger(options.maxBytes ?? DEFAULT_MAX_MEMBER, 'CPK read limit');
    if (entry.storedSize > limit) throw new AssetFormatError(`Stored member ${entry.path} exceeds limit ${limit}`, 'LIMIT_EXCEEDED');
    const b = Buffer.allocUnsafe(entry.storedSize);
    for (let pos = 0; pos < b.length;) {
      const result = await this.#file.read(b, pos, b.length - pos, entry.offset + pos);
      if (!result.bytesRead) throw new AssetFormatError('CPK changed or was truncated during member read');
      pos += result.bytesRead;
    }
    return b;
  }
  async readMember(entry: CpkEntry, options: { maxBytes?: number } = {}): Promise<Buffer> {
    const maxBytes = safeInteger(options.maxBytes ?? DEFAULT_MAX_MEMBER, 'CPK decoded member limit');
    if (entry.extractedSize > maxBytes) throw new AssetFormatError(`Decoded member ${entry.path} exceeds limit ${maxBytes}`, 'LIMIT_EXCEEDED');
    if (entry.compression === 'unknown') throw new AssetFormatError(`Unknown compression for ${entry.path}`, 'UNSUPPORTED_FORMAT');
    const stored = await this.readStored(entry, { maxBytes });
    if (entry.compression === 'crilayla') return decompressCrilayla(stored, { maxBytes, expectedSize: entry.extractedSize });
    if (stored.length !== entry.extractedSize) throw new AssetFormatError('Stored and extracted size disagree');
    return stored;
  }
  async close(): Promise<void> {
    if (!this.#closed) { this.#closed = true; await this.#file.close(); }
  }
}
