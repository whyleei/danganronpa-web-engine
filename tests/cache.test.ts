import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { atomicJson, sha256 } from '../src/dataset.ts';
import { cachedDerivative } from '../src/cache.ts';

test('derivative cache rejects stale converter versions and corrupt output',async()=>{
  const temp=await mkdtemp(path.join(os.tmpdir(),'udg-cache-'));
  try {
    const file=path.join(temp,'output.png'),data=Buffer.from('synthetic output'),expected={schemaVersion:1,converter:'v1'};
    assert.equal(await cachedDerivative(file,expected),false);
    await writeFile(file,data);await atomicJson(file+'.json',{...expected,bytes:data.length,outputSha256:sha256(data)});
    assert.equal(await cachedDerivative(file,expected),true);
    assert.equal(await cachedDerivative(file,{...expected,converter:'v2'}),false);
    await writeFile(file,Buffer.from('corrupt', 'utf8'));
    assert.equal(await cachedDerivative(file,expected),false);
    await writeFile(file+'.json','{');assert.equal(await cachedDerivative(file,expected),false);
    for(const metadata of [null,[],42,'text']) {
      await writeFile(file+'.json',JSON.stringify(metadata));assert.equal(await cachedDerivative(file,expected),false);
    }
  } finally {await rm(temp,{recursive:true,force:true});}
});
