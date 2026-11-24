export class AssetFormatError extends Error {
  readonly code: string;
  constructor(message: string, code = 'INVALID_FORMAT') {
    super(message);
    this.name = 'AssetFormatError';
    this.code = code;
  }
}

export function requireRange(offset: number, length: number, end: number, context: string): void {
  if (!Number.isSafeInteger(offset) || !Number.isSafeInteger(length) || offset < 0 || length < 0 || offset > end || length > end - offset) {
    throw new AssetFormatError(`${context}: range ${offset}+${length} exceeds ${end}`, 'OUT_OF_BOUNDS');
  }
}

export function safeInteger(value: unknown, context: string): number {
  if (typeof value === 'bigint' && value >= 0n && value <= BigInt(Number.MAX_SAFE_INTEGER)) return Number(value);
  if (typeof value === 'number' && Number.isSafeInteger(value) && value >= 0) return value;
  throw new AssetFormatError(`${context}: expected a non-negative safe integer`, 'UNSAFE_INTEGER');
}
