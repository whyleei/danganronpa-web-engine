/** Bounded, read-only LIN comparison. Proprietary byte windows remain local. */
import { parseArgs } from 'node:util';
import path from 'node:path';
import { CpkArchive } from '../../src/assets/cpk.ts';
import { atomicJson, getProfile, loadConfig, loadIndex, selectAsset, sha256, sourceFile } from '../../src/dataset.ts';
import { inspectLin } from '../../src/formats/inspect.ts';

const REFERENCE = 'https://github.com/SpiralFramework/Spiral/blob/f43cfdc845deabaecfc1183a16f77370faf8ec60/';
// Only lengths explicitly listed by Spiral's UDG.kt, for diagnostic comparison.
// This is incomplete third-party knowledge, not an original-runtime opcode table.
const referenceLengths: Record<number, number> = { 0x00: 2, 0x01: 2, 0x05: 3, 0x07: 5, 0x08: 3, 0x0c: 0, 0x12: 5, 0x13: 7, 0x15: 1, 0x18: 2, 0x1b: 2 };
const { values } = parseArgs({ options: { config: { type: 'string', default: 'dataset.local.json' }, dataset: { type: 'string', multiple: true }, asset: { type: 'string', multiple: true }, output: { type: 'string', default: 'docs/evidence/p3-lin-corpus.json' } } });
const config = await loadConfig(path.resolve(values.config!));
const profiles = values.dataset ?? ['udg-steam-ko', 'udg-vita-ko'];
const names = values.asset ?? ['data/_scr/ha/e00_000_000.lin', 'data/_scr/ha/e00_000_100.lin', 'data/_scr/ha/e00_000_105.lin'];
if (profiles.length > 4 || names.length > 16) throw new Error('Probe limit: at most four datasets and sixteen members');
const records: any[] = [];
for (const datasetId of profiles) {
  const profile = getProfile(config, datasetId), index = await loadIndex(config, datasetId);
  const selected = names.map(name => selectAsset(index, name));
  for (const identity of index.archives.filter(a => selected.some(asset => asset.archiveId === a.archiveId))) {
    const archive = await CpkArchive.open(await sourceFile(profile, identity.path), { stringEncoding: profile.archiveEncoding });
    try {
      for (const asset of selected.filter(a => a.archiveId === identity.archiveId)) {
        const entry = archive.entries.find(e => e.path === asset.path);
        if (!entry || entry.offset !== asset.offset || entry.storedSize !== asset.storedSize || entry.extractedSize !== asset.extractedSize || entry.compression !== asset.compression) throw new Error('Index does not match source TOC');
        const data = await archive.readMember(entry, { maxBytes: 8 * 1024 * 1024 });
        const inspected = inspectLin(data), code = data.subarray(inspected.bytecodeOffset, inspected.textOffset);
        const prefix: any[] = [];
        let cursor = 0, stop: any;
        while (cursor < code.length && prefix.length < 32) {
          const offset = cursor;
          if (code[cursor++] !== 0x70) { stop = { reason: 'non-marker at required boundary', offset }; break; }
          if (cursor >= code.length) { stop = { reason: 'truncated opcode', offset }; break; }
          const opcode = code[cursor++], size = referenceLengths[opcode];
          if (size === undefined) { stop = { reason: 'opcode absent from partial UDG reference', offset, opcode }; break; }
          if (cursor + size > code.length) { stop = { reason: 'truncated operands', offset, opcode }; break; }
          prefix.push({ codeOffset: offset, fileOffset: inspected.bytecodeOffset + offset, opcode, operandsHex: code.subarray(cursor, cursor + size).toString('hex'), operandBytes: size }); cursor += size;
        }
        const markerPositions = Array.from(code.keys()).filter(p => code[p] === 0x70);
        const distribution: Record<string, Record<string, number>> = {};
        for (let i = 0; i + 1 < markerPositions.length; i++) {
          const at = markerPositions[i], opcode = code[at + 1];
          if (opcode === undefined) continue;
          const key = opcode.toString(16).padStart(2, '0'), length = String(markerPositions[i + 1] - at - 2);
          (distribution[key] ??= {})[length] = (distribution[key]?.[length] ?? 0) + 1;
        }
        records.push({ datasetId, datasetFingerprint: index.fingerprint, path: asset.path, assetId: asset.assetId, bytes: data.length, sha256: sha256(data), parts: inspected.parts, bytecodeOffset: inspected.bytecodeOffset, bytecodeBytes: code.length, bytecodeSha256: sha256(code), textOffset: inspected.textOffset, textCount: inspected.text?.count ?? 0, headerHex: data.subarray(0, inspected.bytecodeOffset).toString('hex'), codePrefixHex: code.subarray(0, 256).toString('hex'), referencePrefix: { source: 'partial UDG-specific Spiral table, not native evidence', commands: prefix, stop: stop ?? { reason: cursor === code.length ? 'end' : 'prefix count limit', offset: cursor } }, rawMarkerCandidates: { warning: '0x70 may occur inside operands; these are byte windows, NOT decoded commands', totalMarkers: markerPositions.length, first32: markerPositions.slice(0, 32).map((offset, i) => ({ codeOffset: offset, opcodeByte: code[offset + 1], spanToNextMarkerHex: code.subarray(offset, Math.min(markerPositions[i + 1] ?? code.length, offset + 32)).toString('hex') })), operandByteDistanceHistogram: distribution } });
      }
    } finally { await archive.close(); }
  }
}
const comparisons = names.map(name => {
  const group = records.filter(r => r.path === name);
  return { path: name, files: group.map(r => ({ datasetId: r.datasetId, bytes: r.bytes, bytecodeBytes: r.bytecodeBytes, textCount: r.textCount })), decodedFileEqual: new Set(group.map(r => r.sha256)).size === 1, bytecodeEqual: new Set(group.map(r => r.bytecodeSha256)).size === 1 };
});
await atomicJson(path.resolve(values.output!), { generatedAt: new Date().toISOString(), scope: 'Selected decoded LIN members only; no runtime execution or native opcode claims', sources: [REFERENCE + 'formats/src/main/kotlin/info/spiralframework/formats/game/hpa/UDG.kt', REFERENCE + 'formats/src/main/kotlin/info/spiralframework/formats/scripting/lin/udg/UDGTextEntry.kt', REFERENCE + 'formats/src/main/kotlin/info/spiralframework/formats/scripting/lin/TextCountEntry.kt'], thirdPartySourceLicense: 'Spiral repository GPL-3.0; comparison only, no source code copied into runtime', comparisons, records });
console.log(JSON.stringify({ report: path.resolve(values.output!), comparisons }, null, 2));
