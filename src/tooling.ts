import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
const run=promisify(execFile);

export async function ffmpegVersion():Promise<string> {
  const {stdout}=await run('ffmpeg',['-version'],{shell:false,windowsHide:true,maxBuffer:1024*1024,timeout:10000});
  return stdout.split(/\r?\n/)[0];
}
