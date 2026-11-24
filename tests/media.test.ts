import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readdir, rm, writeFile, readFile } from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';
import { transcodeUsm, usmTranscodeArgs } from '../src/media.ts';

test('USM command always selects explicit audio track and browser output profile', () => {
  const args = usmTranscodeArgs('/tmp/output with spaces.mp4', { audioTrack: 1, sampleSeconds: 2 });
  assert.equal(args[args.indexOf('-map') + 1], '0:v:0');
  assert.equal(args[args.lastIndexOf('-map') + 1], '0:a:1');
  assert.ok(args.includes('+faststart'));
  assert.ok(args.includes('yuv420p'));
  assert.ok(args.includes('libx264'));
  assert.ok(args.includes('aac'));
  assert.equal(args.at(-1), '/tmp/output with spaces.mp4');
  assert.equal(args[args.indexOf('-t') + 1], '2');
  assert.equal(usmTranscodeArgs('/tmp/full.mp4', { audioTrack: 0 }).includes('-t'), false);
});

test('invalid media options fail before launching tools', () => {
  for (const audioTrack of [-1, 0.1, Infinity, NaN, 256]) {
    assert.throws(() => usmTranscodeArgs('x', { audioTrack }), /audioTrack/);
  }
  for (const sampleSeconds of [0, -1, Infinity, NaN, 3601]) {
    assert.throws(() => usmTranscodeArgs('x', { audioTrack: 0, sampleSeconds }), /sampleSeconds/);
  }
});

test('bad member ranges and signatures leave no derived output', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'udg-media-'));
  try {
    const source = path.join(directory, 'source.cpk');
    const output = path.join(directory, 'result.mp4');
    await writeFile(source, Buffer.from('CPK fake data'));
    for (const entry of [
      { offset: -1, storedSize: 4 }, { offset: 0, storedSize: 14 },
      { offset: 0, storedSize: 0 }, { offset: 0.5, storedSize: 4 },
      { offset: Number.MAX_SAFE_INTEGER, storedSize: 4 },
    ]) {
      await assert.rejects(transcodeUsm(source, entry, output, { audioTrack: 0 }));
    }
    await assert.rejects(transcodeUsm(source, { offset: 0, storedSize: 4 }, output, { audioTrack: 0 }), /CRID/);
    assert.deepEqual(await readdir(directory), ['source.cpk']);
    assert.equal((await readFile(source)).toString(), 'CPK fake data');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('source and existing output are protected before ffmpeg launch', async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'udg-media-'));
  try {
    const source = path.join(directory, 'source.cpk');
    const output = path.join(directory, 'existing.mp4');
    await writeFile(source, 'CRIDnot-a-real-stream');
    await writeFile(output, 'preserve');
    await assert.rejects(transcodeUsm(source, { offset: 0, storedSize: 20 }, source, { audioTrack: 0 }), /differ/);
    await assert.rejects(transcodeUsm(source, { offset: 0, storedSize: 20 }, output, { audioTrack: 0 }), /exists/);
    assert.equal((await readFile(output)).toString(), 'preserve');
    assert.equal((await readFile(source)).toString(), 'CRIDnot-a-real-stream');
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('ffmpeg rejects malformed USM and removes partial output', {
  skip: spawnSync('ffmpeg', ['-version'], { windowsHide: true }).status !== 0 ? 'ffmpeg not installed' : false,
}, async () => {
  const directory = await mkdtemp(path.join(os.tmpdir(), 'udg-media-'));
  try {
    const source = path.join(directory, 'source.cpk');
    const output = path.join(directory, 'failed.mp4');
    await writeFile(source, Buffer.concat([Buffer.from('CRID'), Buffer.alloc(512)]));
    await assert.rejects(
      transcodeUsm(source, { offset: 0, storedSize: 516 }, output, { audioTrack: 0, sampleSeconds: 2 }),
      /USM transcode failed/,
    );
    assert.deepEqual(await readdir(directory), ['source.cpk']);
  } finally { await rm(directory, { recursive: true, force: true }); }
});
