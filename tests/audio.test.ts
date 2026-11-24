import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { awbWaveTranscodeArgs, inspectHcaHeader, transcodeAwbWave } from '../src/audio.ts';

function hca(cipher=0):Buffer {
  const b=Buffer.alloc(48);b.write('HCA\0');b.writeUInt16BE(0x0200,4);b.writeUInt16BE(48,6);
  b.write('fmt\0',8);b[12]=2;b.writeUIntBE(48000,13,3);b.writeUInt32BE(1,16);
  b.write('comp',24);b.writeUInt16BE(8,28);b.write('ciph',40);b.writeUInt16BE(cipher,44);return b;
}
function awb(wave=hca(),subkey=0):Buffer {
  const b=Buffer.alloc(32+wave.length+8);b.write('AFS2');b[4]=1;b[5]=4;b.writeUInt16LE(2,6);b.writeUInt32LE(1,8);b.writeUInt16LE(32,12);b.writeUInt16LE(subkey,14);
  b.writeUInt16LE(7,16);b.writeUInt32LE(26,18);b.writeUInt32LE(b.length,22);wave.copy(b,32);return b;
}
test('AWB audio output profile is explicit and sample bounds reject invalid values',()=>{
  const args=awbWaveTranscodeArgs('a clip.m4a','hca',{waveId:7,sampleSeconds:2});
  assert.equal(args[args.indexOf('-f')+1],'hca');assert.equal(args[args.indexOf('-map')+1],'0:a:0');assert.ok(args.includes('aac'));assert.ok(args.includes('+faststart'));assert.ok(args.includes('-xerror'));
  assert.ok(awbWaveTranscodeArgs('clip.wav','adx',{waveId:7}).includes('pcm_s16le'));
  for(const waveId of [-1,1.5,NaN,Infinity,2**32])assert.throws(()=>awbWaveTranscodeArgs('x.m4a','hca',{waveId}));
  for(const sampleSeconds of [0,-1,NaN,Infinity,3601])assert.throws(()=>awbWaveTranscodeArgs('x.m4a','hca',{waveId:7,sampleSeconds}),/sampleSeconds/);
  assert.throws(()=>awbWaveTranscodeArgs('clip.mp3','hca',{waveId:7}),/m4a or .wav/);
});
test('HCA metadata validates required chunks and rejects unsupported encryption',()=>{
  assert.deepEqual(inspectHcaHeader(hca()),{codec:'hca',version:512,headerBytes:48,cipherType:0,channels:2,sampleRate:48000,frameCount:1,encoderDelay:0,encoderPadding:0,frameBytes:8});
  assert.throws(()=>inspectHcaHeader(hca(56)),/unsupported decryption/);
  assert.throws(()=>inspectHcaHeader(hca(1)),/unsupported decryption/);
  assert.throws(()=>inspectHcaHeader(hca().subarray(0,30)),/range/);
  const masked=hca();masked[0]|=0x80;assert.throws(()=>inspectHcaHeader(masked),/masked/);
  const unknown=hca();unknown.write('xxxx',24);assert.throws(()=>inspectHcaHeader(unknown),/chunk/);
});
test('AWB bad range, key and missing-wave errors leave source and output untouched',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'udg-audio-'));
  try{
    const p=join(dir,'source.bin'),out=join(dir,'out.m4a'),good=awb();await writeFile(p,good);
    for(const entry of [{offset:-1,storedSize:1},{offset:0,storedSize:good.length+1},{offset:0.1,storedSize:1},{offset:2**32,storedSize:1}])await assert.rejects(transcodeAwbWave(p,entry,out,{waveId:7}));
    await assert.rejects(transcodeAwbWave(p,{offset:0,storedSize:good.length},out,{waveId:0}),/resolves to 0/);
    assert.deepEqual(await readFile(p),good);assert.deepEqual(await readdir(dir),['source.bin']);
    for(const bytes of [awb(hca(56)),awb(hca(),1)]){await writeFile(p,bytes);await assert.rejects(transcodeAwbWave(p,{offset:0,storedSize:bytes.length},out,{waveId:7}),/unsupported/);}
    assert.deepEqual(await readdir(dir),['source.bin']);
    const malformed=awb();malformed.writeUInt32LE(malformed.length+500,22);await writeFile(p,malformed);await assert.rejects(transcodeAwbWave(p,{offset:0,storedSize:malformed.length},out,{waveId:7}),/exceeds/);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('existing outputs and source path cannot be replaced',async()=>{
  const dir=await mkdtemp(join(tmpdir(),'udg-audio-'));
  try{
    const p=join(dir,'source.m4a'),out=join(dir,'out.m4a'),bytes=awb();await writeFile(p,bytes);await writeFile(out,'keep');
    await assert.rejects(transcodeAwbWave(p,{offset:0,storedSize:bytes.length},p,{waveId:7}),/differ/);
    await assert.rejects(transcodeAwbWave(p,{offset:0,storedSize:bytes.length},out,{waveId:7}),/exists/);
    assert.equal((await readFile(out)).toString(),'keep');assert.deepEqual(await readFile(p),bytes);
  }finally{await rm(dir,{recursive:true,force:true});}
});
test('invalid HCA frames fail FFmpeg and remove partial derivative',{
  skip:spawnSync('ffmpeg',['-version'],{windowsHide:true}).status!==0?'FFmpeg unavailable':false,
},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'udg-audio-'));
  try{
    const p=join(dir,'source.cpk'),out=join(dir,'out.m4a'),bank=awb(),prefix=Buffer.alloc(123,0x42);await writeFile(p,Buffer.concat([prefix,bank,Buffer.from('private suffix')]));
    await assert.rejects(transcodeAwbWave(p,{offset:123,storedSize:bank.length},out,{waveId:7,sampleSeconds:2}),/AWB transcode failed/);
    assert.deepEqual(await readdir(dir),['source.cpk']);
  }finally{await rm(dir,{recursive:true,force:true});}
});
