import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { captureMediaTool, mediaExecution, transcodeUsm, usmTranscodeArgs } from '../src/media.ts';
import { awbWaveTranscodeArgs, transcodeAwbWave } from '../src/audio.ts';

test('pre-aborted media requests do not open sources or create output directories', async () => {
  const controller = new AbortController(); controller.abort();
  const dir = await mkdtemp(join(tmpdir(), 'udg-control-'));
  try {
    const missing = join(dir, 'missing.cpk'), output = join(dir, 'new', 'output');
    await assert.rejects(transcodeUsm(missing, {offset:0,storedSize:4}, output+'.mp4', {audioTrack:0,signal:controller.signal}), {code:'MEDIA_ABORTED'});
    await assert.rejects(transcodeAwbWave(missing, {offset:0,storedSize:4}, output+'.m4a', {waveId:0,signal:controller.signal}), {code:'MEDIA_ABORTED'});
    assert.deepEqual(await readdir(dir), []);
  } finally { await rm(dir,{recursive:true,force:true}); }
});

test('execution limits reject invalid timeouts and FFmpeg arguments bound workers', () => {
  for (const timeoutMs of [0,-1,NaN,Infinity,0.5,3600001]) assert.throws(()=>mediaExecution({timeoutMs}), /timeoutMs/);
  const args=usmTranscodeArgs('output.mp4',{audioTrack:0});
  assert.equal(args[args.indexOf('-threads')+1], '2');
  assert.equal(args[args.indexOf('-threads:v')+1], '2');
  assert.equal(args[args.indexOf('-threads:a')+1], '1');
  const audio=awbWaveTranscodeArgs('output.m4a','hca',{waveId:0});
  assert.equal(audio[audio.indexOf('-threads:a')+1], '1');
});

test('aborting a running tool waits for child closure and clears cancellation listeners', async () => {
  const dir=await mkdtemp(join(tmpdir(),'udg-capture-'));
  const ready=join(dir,'pid');
  const controller=new AbortController();
  const execution=mediaExecution({signal:controller.signal,timeoutMs:10000});
  try {
    const script="require('node:fs').writeFileSync(process.argv[1],String(process.pid));setInterval(()=>{},1000)";
    const result=captureMediaTool(process.execPath,['-e',script,ready],execution.signal);
    // Attach rejection handling before the cancellation, including slow CI.
    const rejected=assert.rejects(result,{code:'MEDIA_ABORTED'});
    let pid=0;
    for(let i=0;i<250;i++) {
      try {pid=Number(await readFile(ready,'utf8'));break;} catch(e) {if((e as NodeJS.ErrnoException).code!=='ENOENT')throw e;}
      await new Promise(resolve=>setTimeout(resolve,20));
    }
    assert.ok(pid>0,'tool started');
    controller.abort();await rejected;
    assert.throws(()=>process.kill(pid,0));
  } finally { controller.abort();execution.dispose();await rm(dir,{recursive:true,force:true}); }
});

test('a total execution deadline terminates a running tool with a timeout code', async () => {
  const execution=mediaExecution({timeoutMs:40});
  try {
    await assert.rejects(captureMediaTool(process.execPath,['-e','setInterval(()=>{},1000)'],execution.signal),{code:'MEDIA_TOOL_TIMEOUT'});
  } finally {execution.dispose();}
});

test('USM deadline removes partial files and keeps source bytes unchanged', {
  skip:spawnSync('ffmpeg',['-version'],{windowsHide:true}).status!==0?'FFmpeg unavailable':false,
},async()=>{
  const dir=await mkdtemp(join(tmpdir(),'udg-timeout-'));
  try {
    const source=join(dir,'source.cpk'),out=join(dir,'output.mp4');
    const bytes=Buffer.concat([Buffer.from('CRID'),Buffer.alloc(512)]);await writeFile(source,bytes);
    await assert.rejects(transcodeUsm(source,{offset:0,storedSize:bytes.length},out,{audioTrack:0,timeoutMs:1}),{code:'MEDIA_TOOL_TIMEOUT'});
    assert.deepEqual(await readdir(dir),['source.cpk']);assert.deepEqual(await readFile(source),bytes);
  }finally{await rm(dir,{recursive:true,force:true});}
});
