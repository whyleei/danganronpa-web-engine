/** libuv on Windows may report EOF where POSIX reports EPIPE after an early consumer exit. */
export function isClosedInputPipe(error:unknown):boolean {
  const code=error instanceof Error && 'code' in error?String(error.code):'';
  return ['EPIPE','EOF','ERR_STREAM_PREMATURE_CLOSE'].includes(code);
}
