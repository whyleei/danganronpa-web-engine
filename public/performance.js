/** Render policy is independent of browser/device names and contains no FPS cap. */
export function rotationAfter(yaw, elapsedSeconds, radiansPerSecond = 0.35) {
  return yaw + Math.max(0, elapsedSeconds) * radiansPerSecond;
}

/** Native DPR is the baseline; only explicit capability/memory budgets bound it. */
export function renderSize({ cssWidth, cssHeight, dpr = 1, mode = 'auto', autoScale = 1, maxRenderbufferSize = 4096, maxViewport = [4096, 4096], memoryBytes = 64 * 1024 * 1024, bytesPerPixel = 12 }) {
  const positive = (n, fallback) => Number.isFinite(n) && n > 0 ? n : fallback;
  const width = positive(cssWidth, 1), height = positive(cssHeight, 1), nativeDpr = positive(dpr, 1);
  const requestedScale = mode === 'high' ? 1.5 : mode === 'native' ? 1 : Math.max(0.5, Math.min(1.25, positive(autoScale, 1)));
  const requestedDpr = nativeDpr * requestedScale;
  const pixelBudget = Math.max(1, Math.floor(positive(memoryBytes, 1) / positive(bytesPerPixel, 12)));
  const bound = Math.min(positive(maxRenderbufferSize, 1) / width, positive(maxRenderbufferSize, 1) / height, positive(maxViewport[0], 1) / width, positive(maxViewport[1], 1) / height, Math.sqrt(pixelBudget / (width * height)));
  const ratio = Math.min(requestedDpr, bound);
  let resultWidth = Math.max(1, Math.floor(width * ratio)), resultHeight = Math.max(1, Math.floor(height * ratio));
  // A one-pixel minimum on a very thin canvas must not defeat the pixel budget.
  if (resultWidth * resultHeight > pixelBudget) {
    if (resultWidth >= resultHeight) resultWidth = Math.max(1, Math.floor(pixelBudget / resultHeight));
    else resultHeight = Math.max(1, Math.floor(pixelBudget / resultWidth));
  }
  return { width: resultWidth, height: resultHeight, nativeDpr, effectiveDpr: Math.min(resultWidth / width, resultHeight / height), requestedScale, bounded: ratio < requestedDpr, estimatedBytes: resultWidth * resultHeight * bytesPerPixel };
}

/** Avoid reallocating the default framebuffer for every pointer/frame event. */
export function resizeDrawingBuffer(canvas, gl, size) {
  if (canvas.width === size.width && canvas.height === size.height) return false;
  if (canvas.width !== size.width) canvas.width = size.width;
  if (canvas.height !== size.height) canvas.height = size.height;
  gl.viewport(0, 0, size.width, size.height);
  return true;
}

export function createUniformCache(gl, program) {
  const locations = new Map();
  return name => {
    if (!locations.has(name)) locations.set(name, gl.getUniformLocation(program, name));
    return locations.get(name);
  };
}

/** Opt-in CPU/rAF diagnostics only. These samples do not measure GPU time and
 * never change simulation, quality, camera, or animation policy. */
export class FrameProfile {
  constructor(capacity=2048){this.capacity=capacity;this.count=0;this.cursor=0;this.sincePublish=0;this.samples=Object.fromEntries(['frame','simulation','transform','prepare','submit','total'].map(k=>[k,new Float64Array(capacity)]));}
  record(frameMs,times,target,timestamp){
    if(!Number.isFinite(frameMs)||frameMs<0)return;
    const index=this.cursor;this.samples.frame[index]=frameMs;
    for(const key of['simulation','transform','prepare','submit','total'])this.samples[key][index]=times[key];
    this.cursor=(index+1)%this.capacity;this.count=Math.min(this.capacity,this.count+1);
    if(timestamp-this.sincePublish<1000||this.count<10)return;this.sincePublish=timestamp;
    const report={samples:this.count,scope:'CPU submission and rAF intervals; not GPU time'};
    for(const [name,values]of Object.entries(this.samples)){const sorted=values.slice(0,this.count).sort();report[name]={p50:sorted[Math.floor((this.count-1)*.5)],p95:sorted[Math.floor((this.count-1)*.95)],p99:sorted[Math.floor((this.count-1)*.99)],max:sorted[this.count-1]};}
    target.dataset.profile=JSON.stringify(report);
  }
}

/** Hysteresis adapts resolution from measured work against actual active cadence. */
export class AdaptiveResolution {
  constructor(mode = 'auto') { this.mode = mode; this.scale = 1; this.reset(); }
  reset() { this.slow = 0; this.fast = 0; this.cooldown = 0; this.load = undefined; }
  setMode(mode) {
    if (!['auto', 'native', 'high'].includes(mode)) throw new Error('Unknown render quality');
    this.mode = mode; this.scale = 1; this.reset();
  }
  observe({ cpuMs, gpuMs, frameMs, continuous }) {
    if (this.mode !== 'auto' || !continuous || !Number.isFinite(frameMs) || frameMs < 2 || frameMs > 100) return false;
    const hasGpuTime = Number.isFinite(gpuMs) && gpuMs >= 0;
    const work = hasGpuTime ? Math.max(cpuMs, gpuMs) : cpuMs;
    if (!Number.isFinite(work) || work < 0) return false;
    const ratio = work / frameMs;
    this.load = this.load === undefined ? ratio : this.load * 0.85 + ratio * 0.15;
    if (this.cooldown > 0) { this.cooldown--; return false; }
    this.slow = this.load > 0.75 ? this.slow + 1 : 0;
    // CPU submission alone cannot establish GPU headroom on timer-less browsers.
    this.fast = hasGpuTime && this.load < 0.35 ? this.fast + 1 : 0;
    if (this.slow >= 8 && this.scale > 0.5) {
      this.scale = Math.max(0.5, this.scale * 0.85); this.slow = 0; this.fast = 0; this.cooldown = 60; return true;
    }
    if (this.fast >= 120 && this.scale < 1.25) {
      this.scale = Math.min(1.25, this.scale * 1.05); this.slow = 0; this.fast = 0; this.cooldown = 120; return true;
    }
    return false;
  }
}

/** rAF for active animation, one requested frame for idle changes. No timer gate. */
export function createRenderScheduler({ render, requestFrame = requestAnimationFrame, cancelFrame = cancelAnimationFrame, now = () => performance.now() }) {
  let pending, animating = false, suspended = false, disposed = false, dirty = false, previous;
  function schedule() { if (!disposed && !suspended && pending === undefined && (dirty || animating)) pending = requestFrame(frame); }
  function frame(timestamp) {
    pending = undefined;
    if (disposed || suspended) return;
    const interval = previous === undefined ? undefined : Math.max(0, timestamp - previous);
    const elapsedSeconds = animating && interval !== undefined ? interval / 1000 : 0;
    previous = timestamp;
    if (dirty || animating) { dirty = false; render({ timestamp, elapsedSeconds, frameMs: interval, animating }); }
    if (!animating) previous = undefined;
    schedule();
  }
  return {
    invalidate() { dirty = true; schedule(); },
    setAnimating(value) { animating = !!value; previous = animating && !suspended ? now() : undefined; if (animating) dirty = true; schedule(); },
    setSuspended(value) {
      suspended = !!value; previous = undefined;
      if (suspended && pending !== undefined) { cancelFrame(pending); pending = undefined; }
      if (!suspended) { dirty = true; if (animating) previous = now(); schedule(); }
    },
    dispose() { disposed = true; if (pending !== undefined) cancelFrame(pending); pending = undefined; },
  };
}
