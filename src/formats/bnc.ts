/** Bounded, pointer-based subset of Steam BNC. No heuristic byte scanning.
 * Layout provenance and unsupported transforms are in docs/formats/BNC_P3.ko.md.
 */
const WRAPPER = 0xfe1265ac;
const MAX_BYTES = 32 * 1024 * 1024;
export type BncSimpleMesh = {
  format: 'steam-bnc-psca-030101-triangles';
  coordinateSpace: 'file-local';
  name: string;
  nodeCount: 2;
  vertexTag: 0x100;
  positions: Float32Array;
  indices: Uint16Array;
  cornerUvs: Float32Array;
  uvStatus: 'record-candidate-unverified';
  sourceRanges: { pscaBytes: number; auxiliaryBytes: number; descriptor: number; geometry: number; vertices: number; faces: number; uvRecords: number; uvRecordCount: number };
};

function need(data: Buffer, offset: number, bytes: number): void {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(bytes) || offset < 0 || bytes < 0 || offset + bytes > data.length) throw new Error('BNC section outside source bounds');
}
function pointer(data: Buffer, offset: number): number {
  need(data, offset, 8); const value = data.readBigUInt64LE(offset);
  if (value > BigInt(data.length)) throw new Error('BNC pointer outside PSCa section');
  return Number(value);
}
function unsupported(detail: string): never { throw new Error(`Unsupported BNC layout: ${detail}`); }
function scalar(data: Buffer, offset: number): number {
  const value = data.readFloatLE(offset);
  if (!Number.isFinite(value)) throw new Error('BNC contains a non-finite coordinate');
  return value;
}

/**
 * Only PC wrapped PSCa 03/01/01, two nodes, constant vertex tag and contiguous
 * 48-byte triangle records. Positions remain in file-local XYZ; this function
 * does not pose a skeleton, change axes, pair textures, or assert gameplay use.
 */
export function decodeBncSimpleMesh(source: Buffer): BncSimpleMesh {
  if (source.length > MAX_BYTES) throw new Error('BNC source exceeds 32MiB limit');
  need(source, 0, 16);
  if (source.readUInt32LE(0) !== WRAPPER) unsupported('expected Steam wrapper');
  const pscaBytes = source.readUInt32LE(4), auxiliaryBytes = source.readUInt32LE(8);
  if (pscaBytes + auxiliaryBytes + 16 !== source.length || source.readUInt32LE(12) !== 0) throw new Error('Invalid BNC wrapper section sizes');
  const data = source.subarray(16, 16 + pscaBytes);
  need(data, 0, 0x90);
  if (data.subarray(0, 4).toString('ascii') !== 'PSCa') throw new Error('Invalid BNC PSCa signature');
  if (data.readUInt32LE(4) !== 0x010103) unsupported('PSCa version');
  if (data.readUInt32LE(0x10) !== 2) unsupported('requires two-node subset');
  const descriptor = pointer(data, 0x80), geometry = pointer(data, 0x70), nameOffset = pointer(data, 0x78);
  if (nameOffset < 0x90 || descriptor < 0x90 || geometry < 0x90) unsupported('section overlaps PSCa header');
  need(data, descriptor, 0x70);
  const vertexCount = data.readUInt16LE(descriptor), faceCount = data.readUInt16LE(descriptor + 2);
  if (!vertexCount || !faceCount || data.readUInt32LE(descriptor + 4) !== 0xffffff00) unsupported('mesh descriptor');
  if (data.readBigUInt64LE(descriptor + 0x18) !== 0x70n || data.readBigUInt64LE(descriptor + 0x28) !== 0n) unsupported('descriptor variant');
  const vertexStart = pointer(data, descriptor + 0x20), faceStart = pointer(data, descriptor + 0x30);
  const faceEnd = pointer(data, descriptor + 0x38), uvStart = pointer(data, descriptor + 0x40), uvEnd = pointer(data, descriptor + 0x48);
  if (vertexStart !== 16 || faceStart !== vertexStart + vertexCount * 16 || faceEnd !== faceStart + faceCount * 48 || uvStart < faceEnd || uvEnd <= uvStart || (uvEnd - uvStart) % 40 !== 0) unsupported('noncontiguous geometry sections');
  if (descriptor + 0x70 > geometry) unsupported('descriptor overlaps geometry');
  need(data, geometry, uvEnd);
  const vertices = geometry + vertexStart, faces = geometry + faceStart, uvRecords = geometry + uvStart;
  const uvRecordCount = (uvEnd - uvStart) / 40;
  need(data, nameOffset, 1);
  const nameEnd = data.indexOf(0, nameOffset);
  if (nameEnd < nameOffset || nameEnd - nameOffset > 255 || nameEnd >= descriptor) throw new Error('Invalid BNC model name');
  const nameBytes = data.subarray(nameOffset, nameEnd);
  if (nameBytes.some(byte => byte < 0x20 || byte > 0x7e)) unsupported('non-ASCII model name');
  const positions = new Float32Array(vertexCount * 3), indices = new Uint16Array(faceCount * 3), cornerUvs = new Float32Array(faceCount * 6);
  for (let i = 0; i < vertexCount; i++) {
    const offset = vertices + i * 16;
    if (data.readUInt32LE(offset) !== 0x100) unsupported('multiple or weighted vertex influences');
    for (let k = 0; k < 3; k++) positions[i * 3 + k] = scalar(data, offset + 4 + k * 4);
  }
  for (let i = 0; i < faceCount; i++) {
    const offset = faces + i * 48;
    const a = data.readUInt32LE(offset), b = data.readUInt32LE(offset + 4), c = data.readUInt32LE(offset + 8), d = data.readUInt32LE(offset + 12);
    if (a >= vertexCount || b >= vertexCount || c >= vertexCount || a === b || b === c || a === c) throw new Error('Invalid BNC triangle vertex indices');
    if (d !== c || data.readUInt32LE(offset + 16) !== 9) unsupported('quad or variable-length face');
    const strip = Array.from({ length: 9 }, (_, k) => data.readUInt16LE(offset + 20 + k * 2));
    if (strip[0] !== 0 || strip[2] !== 1 || strip[3] !== 2 || strip[4] !== 0xffff || strip[8] !== strip[7]) unsupported('triangle corner layout');
    if (strip[1] >= uvRecordCount) throw new Error('BNC UV record index outside section');
    indices.set([a, b, c], i * 3);
    const uvOffset = uvRecords + strip[1] * 40;
    for (let k = 0; k < 6; k++) cornerUvs[i * 6 + k] = scalar(data, uvOffset + k * 4);
  }
  return { format: 'steam-bnc-psca-030101-triangles', coordinateSpace: 'file-local', name: nameBytes.toString('ascii'), nodeCount: 2, vertexTag: 0x100, positions, indices, cornerUvs, uvStatus: 'record-candidate-unverified',
    sourceRanges: { pscaBytes, auxiliaryBytes, descriptor, geometry, vertices, faces, uvRecords, uvRecordCount } };
}
