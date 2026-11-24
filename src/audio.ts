import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { link, mkdir, open, realpath, stat, unlink, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';
import { Readable } from 'node:stream';
import { AssetFormatError, requireRange, safeInteger } from './assets/errors.ts';
import { readAwb } from './formats/inspect.ts';
import { isClosedInputPipe } from './pipe.ts';
import { captureMediaTool, mediaExecution, type MediaExecutionOptions } from './media.ts';

export type AwbWaveOptions = MediaExecutionOptions & { waveId: number; sampleSeconds?: number };
export type AwbMember = { offset: number; storedSize: number };
const MAX_TABLE_BYTES = 16 * 1024 * 1024;
const diagnostic = (s: string) => s.slice(-65536);
const errorCode = (e: unknown): string => e instanceof Error && 'code' in e ? String(e.code) : '';
function fail(message: string, code = 'AUDIO_CONVERSION_FAILED'): never { throw new AssetFormatError(message, code); }

function validateOptions(options: AwbWaveOptions): void {
  safeInteger(options.waveId, 'waveId');
  if (options.waveId > 0xffffffff) fail('waveId exceeds AWB id range', 'INVALID_MEDIA_OPTIONS');
  if (options.sampleSeconds !== undefined && (!Number.isFinite(options.sampleSeconds) || options.sampleSeconds <= 0 || options.sampleSeconds > 3600)) {
    fail('sampleSeconds must be finite and in (0,3600]', 'INVALID_MEDIA_OPTIONS');
  }
}

export function awbWaveTranscodeArgs(output: string, codec: 'hca' | 'adx', options: AwbWaveOptions): string[] {
  validateOptions(options);
  if (!['hca','adx'].includes(codec)) fail('Unsupported AWB codec', 'UNSUPPORTED_AUDIO_CODEC');
  const extension = path.extname(output).toLowerCase();
  if (!['.wav','.m4a'].includes(extension)) fail('Audio output must end in .m4a or .wav', 'INVALID_MEDIA_OUTPUT');
  return [
    '-hide_banner','-nostdin','-loglevel','error','-xerror','-n','-err_detect','explode','-threads','1',
    '-f',codec,'-i','pipe:0','-map','0:a:0','-vn',
    ...(options.sampleSeconds === undefined ? [] : ['-t',String(options.sampleSeconds)]),
    '-threads:a','1',
    ...(extension === '.wav' ? ['-c:a','pcm_s16le','-f','wav'] : ['-c:a','aac','-b:a','192k','-movflags','+faststart','-f','ipod']),
    '-map_metadata','-1',output,
  ];
}

/** Header-only check. Nonzero cipher modes are explicitly unsupported. */
export function inspectHcaHeader(data: Buffer): any {
  requireRange(0,8,data.length,'HCA header');
  if (!data.subarray(0,4).equals(Buffer.from('HCA\0'))) fail('Encrypted/masked or unsupported HCA signature','UNSUPPORTED_AUDIO_ENCRYPTION');
  const version=data.readUInt16BE(4),headerBytes=data.readUInt16BE(6);
  if (![0x0101,0x0102,0x0103,0x0200].includes(version)) fail(`Unsupported HCA version ${version.toString(16)}`,'UNSUPPORTED_AUDIO_CODEC');
  requireRange(0,headerBytes,data.length,'HCA declared header');
  if(headerBytes<26)fail('HCA header too short','INVALID_AUDIO_HEADER');
  const result:any={codec:'hca',version,headerBytes,cipherType:0};let p=8,fmt=false,comp=false;
  while(p<headerBytes-2){
    requireRange(p,4,headerBytes-2,'HCA chunk tag');
    const tag=data.subarray(p,p+4).toString('latin1');let length:number;
    switch(tag){
      case 'fmt\0': length=16;requireRange(p,length,headerBytes-2,'HCA fmt');
        result.channels=data[p+4];result.sampleRate=data.readUIntBE(p+5,3);result.frameCount=data.readUInt32BE(p+8);result.encoderDelay=data.readUInt16BE(p+12);result.encoderPadding=data.readUInt16BE(p+14);fmt=true;break;
      case 'comp':length=16;requireRange(p,length,headerBytes-2,'HCA comp');result.frameBytes=data.readUInt16BE(p+4);comp=true;break;
      case 'dec\0':length=12;requireRange(p,length,headerBytes-2,'HCA dec');result.frameBytes=data.readUInt16BE(p+4);comp=true;break;
      case 'vbr\0':length=8;break;
      case 'ath\0':length=6;break;
      case 'loop':length=16;requireRange(p,length,headerBytes-2,'HCA loop');result.loop={startFrame:data.readUInt32BE(p+4),endFrame:data.readUInt32BE(p+8),startDelay:data.readUInt16BE(p+12),endPadding:data.readUInt16BE(p+14)};break;
      case 'ciph':length=6;requireRange(p,length,headerBytes-2,'HCA cipher');result.cipherType=data.readUInt16BE(p+4);
        if(result.cipherType!==0)fail(`HCA cipher type ${result.cipherType} requires unsupported decryption`,'UNSUPPORTED_AUDIO_ENCRYPTION');break;
      case 'rva\0':length=8;break;
      case 'comm':requireRange(p,5,headerBytes-2,'HCA comment');length=5+data[p+4];break;
      case 'pad\0':p=headerBytes-2;continue;
      default:fail(`Unsupported HCA chunk ${data.subarray(p,p+4).toString('hex')}`,'UNSUPPORTED_AUDIO_CODEC');
    }
    requireRange(p,length,headerBytes-2,'HCA chunk');p+=length;
  }
  if(!fmt||!comp||!result.channels||result.channels>16||!result.sampleRate||result.frameBytes<8)fail('Incomplete/invalid HCA format','INVALID_AUDIO_HEADER');
  return result;
}

/** AWB next-entry offsets include alignment padding. HCA declares its own
 * exact frame extent; padding is not an extra (corrupt) decoder packet. */
export function hcaPayloadBytes(header:{headerBytes:number;frameCount:number;frameBytes:number},waveBytes:number):number {
 safeInteger(waveBytes,'AWB wave size');safeInteger(header.headerBytes,'HCA header size');safeInteger(header.frameCount,'HCA frames');safeInteger(header.frameBytes,'HCA frame size');
 const bytes=header.headerBytes+header.frameCount*header.frameBytes;if(!Number.isSafeInteger(bytes)||bytes>waveBytes||header.frameBytes<8)fail('HCA declared frames outside selected wave','INVALID_AUDIO_HEADER');return bytes;
}

/**
 * Stream a single selected wave from an uncompressed AWB member in a CPK.
 * Reads bounded metadata first; never buffers or extracts the whole AWB.
 * This converts the wave bytes only, without cue scheduling or loop playback.
 */
export async function transcodeAwbWave(sourcePath: string | Buffer, entry: AwbMember, outputPath: string, options: AwbWaveOptions): Promise<any> {
  validateOptions(options);
  // Validate output profile independently of codec, before creating a file.
  awbWaveTranscodeArgs(outputPath,'hca',options);
  const execution=mediaExecution(options);
  let input:FileHandle|undefined,feedInput:FileHandle|undefined,temp:string|undefined,metadataBytesRead=0;
  try{
    execution.check();
    const memory=typeof sourcePath!=='string'?sourcePath:null;
    if(typeof sourcePath==='string')input=await open(sourcePath,'r');
    const initial=await input?.stat();
    if(initial&&!initial.isFile())fail('Audio source must be a regular file','INVALID_MEDIA_SOURCE');
    requireRange(entry.offset,entry.storedSize,memory?.length??initial!.size,'AWB member');
    async function read(relative:number,length:number):Promise<Buffer>{
      execution.check();
      requireRange(relative,length,entry.storedSize,'AWB bounded read');
      if(memory){metadataBytesRead+=length;return memory.subarray(entry.offset+relative,entry.offset+relative+length);}
      const b=Buffer.allocUnsafe(length);let p=0;
      while(p<length){execution.check();const r=await input!.read(b,p,length-p,entry.offset+relative+p);if(!r.bytesRead)fail('AWB source truncated during metadata read','MEDIA_SOURCE_CHANGED');p+=r.bytesRead;}
      metadataBytesRead+=length;return b;
    }
    const header=await read(0,16);if(header.subarray(0,4).toString('ascii')!=='AFS2')fail('Expected uncompressed AFS2 AWB member','INVALID_MEDIA_SOURCE');
    const offsetBytes=header[5],idBytes=header.readUInt16LE(6),count=header.readUInt32LE(8);
    if(![2,4].includes(offsetBytes)||![2,4].includes(idBytes)||count>1_000_000)fail('Unsupported AWB index layout','UNSUPPORTED_AUDIO_CODEC');
    if(header.readUInt16LE(14)!==0)fail('AWB with encryption subkey is unsupported','UNSUPPORTED_AUDIO_ENCRYPTION');
    const tableBytes=16+count*idBytes+(count+1)*offsetBytes;
    if(tableBytes>MAX_TABLE_BYTES)fail('AWB index exceeds metadata limit','LIMIT_EXCEEDED');
    const bank=readAwb(await read(0,tableBytes));
    if(bank.declaredBytes>entry.storedSize)fail('AWB declared size exceeds its CPK member','INVALID_AUDIO_HEADER');
    const matches=bank.waves.filter((w:any)=>w.id===options.waveId);
    if(matches.length!==1)fail(`AWB waveId ${options.waveId} resolves to ${matches.length} entries`,'INVALID_WAVE_ID');
    const wave=matches[0];requireRange(wave.offset,wave.size,entry.storedSize,'Selected AWB wave');
    const prefix=await read(wave.offset,Math.min(wave.size,24));let codec:'hca'|'adx',codecHeader:any;
    if(prefix.length>=8&&Buffer.from(prefix.subarray(0,4).map(b=>b&0x7f)).equals(Buffer.from('HCA\0'))){
      codec='hca';const n=prefix.readUInt16BE(6);requireRange(0,n,wave.size,'HCA wave header');
      codecHeader=inspectHcaHeader(await read(wave.offset,n));
      requireRange(codecHeader.headerBytes,codecHeader.frameCount*codecHeader.frameBytes,wave.size,'HCA declared frames');
    }else if(prefix.length>=20&&prefix.readUInt16BE(0)===0x8000){
      codec='adx';const n=prefix.readUInt16BE(2)+4;requireRange(0,n,wave.size,'ADX wave header');
      const adx=await read(wave.offset,n);if(n<24||adx.subarray(n-6,n).toString('ascii')!=='(c)CRI')fail('Invalid ADX header','INVALID_AUDIO_HEADER');
      if(adx[19]!==0)fail('Encrypted ADX requires unsupported decryption','UNSUPPORTED_AUDIO_ENCRYPTION');
      codecHeader={codec,headerBytes:n,version:adx[18],channels:adx[7],sampleRate:adx.readUInt32BE(8),numSamples:adx.readUInt32BE(12)};
    }else fail('AWB wave codec is unsupported or encrypted','UNSUPPORTED_AUDIO_CODEC');

    const sourceReal=typeof sourcePath==='string'?await realpath(sourcePath):null,output=path.resolve(outputPath);
    if(sourceReal&&(process.platform==='win32'?sourceReal.toLowerCase()===output.toLowerCase():sourceReal===output))fail('Output must differ from source','INVALID_MEDIA_OUTPUT');
    try{await stat(output);fail('Audio output already exists','MEDIA_OUTPUT_EXISTS');}catch(e){if(errorCode(e)!=='ENOENT')throw e;}
    const ffmpegVersion=(await captureMediaTool('ffmpeg',['-version'],execution.signal)).split(/\r?\n/)[0];
    await mkdir(path.dirname(output),{recursive:true});
    temp=path.join(path.dirname(output),`.${path.basename(output)}.${randomUUID()}.tmp${path.extname(output)}`);
    if(sourceReal&&initial){
      feedInput=await open(sourceReal,'r');const before=await feedInput.stat();
      if(before.size!==initial.size||before.mtimeMs!==initial.mtimeMs||before.ino!==initial.ino||before.dev!==initial.dev)fail('AWB source changed before conversion','MEDIA_SOURCE_CHANGED');
    }
    const child=spawn('ffmpeg',awbWaveTranscodeArgs(temp,codec,options),{shell:false,windowsHide:true,stdio:['pipe','ignore','pipe']});
    let stderr='';
    const abortChild=()=>child.kill('SIGKILL');
    execution.signal.addEventListener('abort',abortChild,{once:true});
    if(execution.signal.aborted)abortChild();
    child.stderr.on('data',(b:Buffer)=>{stderr=diagnostic(stderr+b.toString());});
    const completion=new Promise<{code:number|null;signal:NodeJS.Signals|null}>((resolve,reject)=>{
      let spawnError:Error|undefined;
      child.on('error',e=>{spawnError=e;});
      child.on('close',(code,signal)=>{
        execution.signal.removeEventListener('abort',abortChild);
        if(spawnError)reject(new AssetFormatError(`ffmpeg: ${spawnError.message}`,'MEDIA_TOOL_UNAVAILABLE'));
        else resolve({code,signal});
      });
    });
    const payloadBytes=codec==='hca'?hcaPayloadBytes(codecHeader,wave.size):wave.size;
    const start=entry.offset+wave.offset;
    const source=feedInput?.createReadStream({start,end:start+payloadBytes-1});
    const payload=source??Readable.from([memory!.subarray(start,start+payloadBytes)]);
    const feed=pipeline(payload,child.stdin,{signal:execution.signal}).catch(e=>{if(!isClosedInputPipe(e))child.kill('SIGKILL');throw e;});
    const [done,fed]=await Promise.allSettled([completion,feed]);
    execution.check();
    if(done.status==='rejected')throw done.reason;
    if(done.value.code!==0)fail(`AWB transcode failed (${done.value.code??done.value.signal}): ${stderr}`);
    if(fed.status==='rejected'&&!(options.sampleSeconds!==undefined&&isClosedInputPipe(fed.reason)))throw fed.reason;
    const after=await input?.stat();if(after&&initial&&(after.size!==initial.size||after.mtimeMs!==initial.mtimeMs))fail('AWB changed during conversion','MEDIA_SOURCE_CHANGED');
    const ffprobe=JSON.parse(await captureMediaTool('ffprobe',['-v','error','-show_entries','format=format_name,duration,size:stream=index,codec_name,codec_type,sample_rate,channels','-of','json',temp],execution.signal));
    const streams=ffprobe.streams??[],expected=path.extname(output).toLowerCase()==='.wav'?'pcm_s16le':'aac';
    if(streams.length!==1||streams[0].codec_type!=='audio'||streams[0].codec_name!==expected||Number(streams[0].sample_rate)!==codecHeader.sampleRate||streams[0].channels!==codecHeader.channels)fail('Audio output profile mismatch','MEDIA_PROFILE_MISMATCH');
    const outputStat=await stat(temp);if(!outputStat.size)fail('Audio output is empty');
    execution.check();await link(temp,output);
    if(execution.signal.aborted){await unlink(output);execution.check();}
    await unlink(temp);temp=undefined;
    return {profile:expected==='aac'?'aac-m4a-v1':'pcm16-wav-v1',waveId:options.waveId,awb:{count:bank.count,subkey:bank.subkey,declaredBytes:bank.declaredBytes},wave:{...wave,codec:codec.toUpperCase()},codecHeader,ffmpegVersion,ffprobe,metadataBytesRead,sourceBytesRead:source?.bytesRead??payloadBytes,outputBytes:outputStat.size,...(options.sampleSeconds===undefined?{}:{sampleSeconds:options.sampleSeconds})};
  }finally{
    execution.dispose();await feedInput?.close();await input?.close();if(temp)await unlink(temp).catch(()=>undefined);
  }
}
