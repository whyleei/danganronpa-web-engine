/** Native elapsed-sample model recovered from Vita 810CE656/810CE8CC.
 * See docs/formats/TIMING_NATIVE_P3.ko.md. This is not a wall-clock adapter.
 */
export type NativeClockOptions = {
  speed?: number;
  /** false selects native cap 3; true selects the extended cap 6 (config bit0 clear). */
  extendedCap?: boolean;
};

const f32 = Math.fround;
export const REFERENCE_STEP_US = 16667;

function validateElapsed(elapsedUs: number): void {
  if (!Number.isInteger(elapsedUs) || elapsedUs < 0 || elapsedUs > 0x7fffffff) throw new RangeError('Elapsed microseconds must be an integer in 0..INT32_MAX');
}

function validateOptions(options: NativeClockOptions): { speed: number; cap: number } {
  if (!options || typeof options !== 'object') throw new TypeError('Clock options must be an object');
  const requestedSpeed = options.speed, extendedCap = options.extendedCap;
  const speed = requestedSpeed === undefined ? 128 : requestedSpeed;
  if (!Number.isInteger(speed) || speed < 0 || speed > 0x7fff) throw new RangeError('Supported native speed is an integer in 0..32767');
  if (extendedCap !== undefined && typeof extendedCap !== 'boolean') throw new TypeError('extendedCap must be boolean');
  return { speed, cap: extendedCap ? 6 : 3 };
}

export class NativeClock {
  private h0 = REFERENCE_STEP_US;
  private h1 = REFERENCE_STEP_US;
  private h2 = REFERENCE_STEP_US;

  reset(): void { this.h0 = this.h1 = this.h2 = REFERENCE_STEP_US; }

  /** Caller supplies forward elapsed us, including an explicit zero for native bootstrap if needed. */
  advanceElapsedUs(elapsedUs: number, options: NativeClockOptions = {}): number {
    validateElapsed(elapsedUs);
    const { speed, cap } = validateOptions(options);
    const dt = f32(Math.max(1667, Math.min(66668, elapsedUs)));
    const sum = f32(Math.trunc(f32(f32(f32(this.h0 + this.h1) + this.h2) + dt)));
    let normalized = f32(sum / f32(66668));
    if (speed !== 128) normalized = f32(f32(speed * f32(1 / 128)) * normalized);
    normalized = Math.min(normalized, f32(cap));
    const units = Math.trunc(f32(f32(normalized * f32(32)) + f32(0.5)));
    this.h2 = this.h1; this.h1 = this.h0; this.h0 = dt;
    return units;
  }
}

/** Port policy: reference-sized simulation steps, independent of uncapped presentation.
 * This quantum preserves a consistent integer-delta cadence; it is not evidence
 * that the original game had a fixed simulation rate. Render using alpha between
 * previous/current states. Feed differences of rounded absolute timestamps, not
 * separately rounded frame intervals. On pause/resume the host must reset and
 * discard the suspended interval before supplying the next elapsed value.
 */
export class RenderIndependentClock {
  readonly maxSteps: number;
  private accumulatorUs = 0;
  private native = new NativeClock();
  private advancing = false;

  constructor({ maxSteps = 8 }: { maxSteps?: number } = {}) {
    if (!Number.isSafeInteger(maxSteps) || maxSteps < 1) throw new RangeError('maxSteps must be a positive safe integer');
    this.maxSteps = maxSteps;
  }

  reset(): void {
    if (this.advancing) throw new Error('Cannot reset the clock from an active simulation step');
    this.accumulatorUs = 0; this.native.reset();
  }

  /** A callback exception propagates: its step is consumed, remaining time is retained.
   * Game-state side effects cannot be rolled back by the clock. Reentrant advance/reset
   * is rejected; apply host pause/reset requests after this update returns.
   */
  advanceElapsedUs(elapsedUs: number, options: NativeClockOptions = {}, onStep?: (nativeDelta: number) => void): { steps: number; alpha: number; droppedUs: number } {
    validateElapsed(elapsedUs);
    const { speed, cap } = validateOptions(options);
    const stepOptions = { speed, extendedCap: cap === 6 };
    if (onStep !== undefined && typeof onStep !== 'function') throw new TypeError('onStep must be a function');
    if (this.advancing) throw new Error('Cannot advance the clock from an active simulation step');
    const totalUs = this.accumulatorUs + elapsedUs;
    if (!Number.isSafeInteger(totalUs)) throw new RangeError('Clock backlog exceeds the safe integer range');
    this.advancing = true;
    try {
      this.accumulatorUs = totalUs;
      const steps = Math.min(Math.floor(this.accumulatorUs / REFERENCE_STEP_US), this.maxSteps);
      for (let i = 0; i < steps; i++) {
        this.accumulatorUs -= REFERENCE_STEP_US;
        const nativeDelta = this.native.advanceElapsedUs(REFERENCE_STEP_US, stepOptions);
        onStep?.(nativeDelta);
      }
      // Bound catch-up work while retaining the fraction used for interpolation.
      const droppedUs = Math.floor(this.accumulatorUs / REFERENCE_STEP_US) * REFERENCE_STEP_US;
      this.accumulatorUs -= droppedUs;
      return { steps, alpha: this.accumulatorUs / REFERENCE_STEP_US, droppedUs };
    } finally {
      this.advancing = false;
    }
  }
}
