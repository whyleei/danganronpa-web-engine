import { readFile, stat } from 'node:fs/promises';
import { fileHash } from './dataset.ts';

/** Existing derivatives are used only when their metadata and output digest agree. */
export async function cachedDerivative(filename:string, expected:Record<string,unknown>):Promise<boolean> {
  try {
    const metadata=JSON.parse(await readFile(filename+'.json','utf8'));
    if(!metadata || typeof metadata!=='object' || Array.isArray(metadata))return false;
    for(const [key,value] of Object.entries(expected)) if(metadata[key]!==value)return false;
    if(!/^[0-9a-f]{64}$/.test(metadata.outputSha256))return false;
    const stamp=await stat(filename);
    return stamp.isFile() && stamp.size===metadata.bytes && await fileHash(filename)===metadata.outputSha256;
  } catch(error) {
    if((error as NodeJS.ErrnoException).code==='ENOENT' || error instanceof SyntaxError)return false;
    throw error;
  }
}
