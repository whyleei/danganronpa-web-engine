import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isClosedInputPipe } from '../src/pipe.ts';

test('Windows EOF and POSIX EPIPE are classified without hiding source I/O failures',()=>{
  for(const code of ['EOF','EPIPE','ERR_STREAM_PREMATURE_CLOSE'])assert.equal(isClosedInputPipe(Object.assign(new Error('write failed'),{code})),true);
  for(const code of ['EIO','EACCES','ENOENT'])assert.equal(isClosedInputPipe(Object.assign(new Error('source error'),{code})),false);
  assert.equal(isClosedInputPipe(new Error('EOF')),false);
});
