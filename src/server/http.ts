import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

export type Representation = {
  size: number;
  etag: string;
  contentType: string;
  lastModified?: Date;
  /** Open exactly the inclusive byte interval; called only for a nonempty GET. */
  open: (start: number, end: number) => Readable;
};

type ByteRange = { start: number; end: number } | 'unsatisfiable' | undefined;

function singleRange(value: string | undefined, size: number): ByteRange {
  if (!value) return;
  // A server may ignore malformed/unknown-unit/multiple ranges. Supporting only
  // one interval avoids multipart buffering and covers native media seeking.
  const match = /^bytes=(\d*)-(\d*)$/i.exec(value.trim());
  if (!match || (!match[1] && !match[2])) return;
  const total = BigInt(size);
  if (!match[1]) {
    const suffix = BigInt(match[2]);
    if (suffix === 0n || total === 0n) return 'unsatisfiable';
    return { start: Number(suffix >= total ? 0n : total - suffix), end: size - 1 };
  }
  const start = BigInt(match[1]);
  const end = match[2] ? BigInt(match[2]) : total - 1n;
  if (match[2] && end < start) return;
  if (start >= total) return 'unsatisfiable';
  return { start: Number(start), end: Number(end >= total ? total - 1n : end) };
}

function weakMatch(value: string, etag: string): boolean {
  if (value.trim() === '*') return true;
  // Commas may occur inside an opaque tag, so splitting on commas is incorrect.
  const tags: string[] = [];
  const token = /\s*((?:W\/)?"[^"\r\n]*")\s*(,|$)/gy;
  let position = 0;
  while (position < value.length) {
    token.lastIndex = position;
    const match = token.exec(value);
    if (!match || (match[2] === ',' && token.lastIndex === value.length)) return false;
    tags.push(match[1]); position = token.lastIndex;
  }
  const stripped = etag.replace(/^W\//, '');
  return tags.some(tag => tag.replace(/^W\//, '') === stripped);
}

function modifiedSeconds(date: Date | undefined): number | undefined {
  return date && Number.isFinite(date.getTime()) ? Math.floor(date.getTime() / 1000) : undefined;
}

function ifRangeAllows(value: string | string[] | undefined, rep: Representation): boolean {
  if (value === undefined) return true;
  if (Array.isArray(value)) return false;
  value = value.trim();
  if (value.startsWith('"') || value.startsWith('W/')) {
    return !value.startsWith('W/') && !rep.etag.startsWith('W/') && value === rep.etag;
  }
  const timestamp = Date.parse(value), modified = modifiedSeconds(rep.lastModified);
  return modified !== undefined && Number.isFinite(timestamp) && modified <= Math.floor(timestamp / 1000);
}

/** Deliver one immutable representation without materializing it in memory. */
export async function sendRepresentation(req: IncomingMessage, res: ServerResponse, rep: Representation): Promise<void> {
  if (!Number.isSafeInteger(rep.size) || rep.size < 0) throw new Error('Invalid representation size');
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Length': '0' }); res.end(); return;
  }
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Type', rep.contentType);
  res.setHeader('ETag', rep.etag);
  res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const modified = modifiedSeconds(rep.lastModified);
  if (modified !== undefined) res.setHeader('Last-Modified', new Date(modified * 1000).toUTCString());
  const noneMatch = req.headers['if-none-match'];
  const since = req.headers['if-modified-since'];
  const unchanged = noneMatch !== undefined ? weakMatch(noneMatch, rep.etag)
    : since !== undefined && modified !== undefined && Number.isFinite(Date.parse(since))
      && modified <= Math.floor(Date.parse(since) / 1000);
  if (unchanged) { res.statusCode = 304; res.end(); return; }

  // Range is defined for GET. HEAD describes the complete representation.
  const range = req.method === 'GET' && ifRangeAllows(req.headers['if-range'], rep)
    ? singleRange(req.headers.range, rep.size) : undefined;
  if (range === 'unsatisfiable') {
    res.writeHead(416, { 'Content-Range': `bytes */${rep.size}`, 'Content-Length': '0' }); res.end(); return;
  }
  const start = range?.start ?? 0, end = range?.end ?? rep.size - 1;
  res.statusCode = range ? 206 : 200;
  if (range) res.setHeader('Content-Range', `bytes ${start}-${end}/${rep.size}`);
  res.setHeader('Content-Length', String(range ? end - start + 1 : rep.size));
  if (req.method === 'HEAD' || rep.size === 0) { res.end(); return; }
  const source = rep.open(start, end);
  try { await pipeline(source, res); }
  catch (error) {
    // pipeline destroys its source on client cancellation. A disconnected
    // request must not surface as an unhandled server rejection.
    const code = error instanceof Error && 'code' in error ? String(error.code) : undefined;
    if (!res.destroyed || (code !== 'ERR_STREAM_PREMATURE_CLOSE' && code !== 'ECONNRESET')) throw error;
  }
}
