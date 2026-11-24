import test from 'node:test';
import assert from 'node:assert/strict';
// @ts-expect-error Buildless browser module is executed directly by Node for policy verification.
import { AdaptiveResolution, createRenderScheduler, createUniformCache, renderSize, resizeDrawingBuffer, rotationAfter } from '../../public/performance.js';

test('elapsed animation has equal speed at 60Hz and 120Hz without a frame-count rule', () => {
  const simulate = (hz: number) => {
    let yaw = -0.4;
    for (let frame = 0; frame < hz * 3; frame++) yaw = rotationAfter(yaw, 1 / hz);
    return yaw;
  };
  assert.ok(Math.abs(simulate(60) - simulate(120)) < 1e-12);
  assert.ok(Math.abs(simulate(120) - (-0.4 + 3 * 0.35)) < 1e-12);
});

test('render resolution accepts native DPR3 and high supersampling within explicit budgets', () => {
  const input = { cssWidth: 300, cssHeight: 200, dpr: 3, maxRenderbufferSize: 8192, maxViewport: [8192, 8192], memoryBytes: 64 * 1024 * 1024, bytesPerPixel: 12 };
  const native = renderSize({ ...input, mode: 'native' });
  assert.equal(native.width, 900); assert.equal(native.height, 600); assert.equal(native.bounded, false);
  const high = renderSize({ ...input, mode: 'high' });
  assert.equal(high.width, 1350); assert.equal(high.height, 900);
  const bounded = renderSize({ ...input, mode: 'high', maxRenderbufferSize: 1000 });
  assert.ok(bounded.width <= 1000 && bounded.height <= 1000); assert.equal(bounded.bounded, true);
  const thin = renderSize({ ...input, cssWidth: 1000000, cssHeight: 1, memoryBytes: 12 });
  assert.equal(thin.width * thin.height, 1);
});

test('adaptive quality waits for sustained measured pressure and raises quality with headroom', () => {
  const weak = new AdaptiveResolution();
  for (let i = 0; i < 7; i++) assert.equal(weak.observe({ cpuMs: 1, gpuMs: 15, frameMs: 16, continuous: true }), false);
  assert.equal(weak.observe({ cpuMs: 1, gpuMs: 15, frameMs: 16, continuous: true }), true);
  const reduced = weak.scale; assert.ok(reduced < 1);
  for (let i = 0; i < 50; i++) weak.observe({ cpuMs: 1, gpuMs: 15, frameMs: 16, continuous: true });
  assert.equal(weak.scale, reduced);
  const strong = new AdaptiveResolution();
  for (let i = 0; i < 119; i++) strong.observe({ cpuMs: 0.2, gpuMs: 0.5, frameMs: 8.3, continuous: true });
  assert.equal(strong.scale, 1);
  strong.observe({ cpuMs: 0.2, gpuMs: 0.5, frameMs: 8.3, continuous: true });
  assert.ok(strong.scale > 1);
  strong.setMode('native'); for (let i = 0; i < 300; i++) strong.observe({ cpuMs: 7, frameMs: 8.3, continuous: true });
  assert.equal(strong.scale, 1);
  const idle = new AdaptiveResolution(); for (let i = 0; i < 300; i++) idle.observe({ cpuMs: 15, frameMs: 16, continuous: false });
  assert.equal(idle.scale, 1);
});

test('CPU-only timing cannot claim GPU headroom but sustained CPU pressure can lower quality', () => {
  const unknownGpu = new AdaptiveResolution();
  for (let i = 0; i < 1200; i++) unknownGpu.observe({ cpuMs: 0.2, frameMs: 33.3, continuous: true });
  assert.equal(unknownGpu.scale, 1);
  for (const gpuMs of [NaN, Infinity, -1]) {
    for (let i = 0; i < 120; i++) unknownGpu.observe({ cpuMs: 0.2, gpuMs, frameMs: 16, continuous: true });
    assert.equal(unknownGpu.scale, 1);
  }
  const cpuBound = new AdaptiveResolution();
  for (let i = 0; i < 8; i++) cpuBound.observe({ cpuMs: 15, frameMs: 16, continuous: true });
  assert.ok(cpuBound.scale < 1);
  const interruptedGpu = new AdaptiveResolution();
  for (let i = 0; i < 119; i++) interruptedGpu.observe({ cpuMs: 0.2, gpuMs: 0.5, frameMs: 16, continuous: true });
  interruptedGpu.observe({ cpuMs: 0.2, frameMs: 16, continuous: true });
  interruptedGpu.observe({ cpuMs: 0.2, gpuMs: 0.5, frameMs: 16, continuous: true });
  assert.equal(interruptedGpu.scale, 1);
});

test('scheduler consumes every active rAF, coalesces idle invalidation, and drops hidden elapsed time', () => {
  let clock = 0, id = 0, callbacks = new Map<number, (time: number) => void>();
  const frames: { elapsedSeconds: number; timestamp: number }[] = [];
  const scheduler = createRenderScheduler({ render: (frame: { elapsedSeconds: number; timestamp: number }) => frames.push(frame), now: () => clock, requestFrame: (callback: (time: number) => void) => { callbacks.set(++id, callback); return id; }, cancelFrame: (request: number) => callbacks.delete(request) });
  function fire(at: number) { clock = at; const pending = [...callbacks.values()]; callbacks.clear(); pending.forEach(callback => callback(at)); }
  scheduler.invalidate(); scheduler.invalidate(); assert.equal(callbacks.size, 1);
  fire(1); assert.equal(frames.length, 1); assert.equal(callbacks.size, 0);
  scheduler.setAnimating(true);
  for (let i = 1; i <= 120; i++) fire(1 + i * 1000 / 120);
  assert.equal(frames.length, 121); assert.equal(callbacks.size, 1);
  const rotation = frames.reduce((sum, frame) => sum + frame.elapsedSeconds * 0.35, 0); assert.ok(Math.abs(rotation - 0.35) < 1e-12);
  scheduler.setSuspended(true); assert.equal(callbacks.size, 0);
  clock = 60000; scheduler.setSuspended(false); fire(60008);
  assert.equal(frames.at(-1)!.elapsedSeconds, 0.008);
  scheduler.dispose(); assert.equal(callbacks.size, 0); scheduler.invalidate(); assert.equal(callbacks.size, 0);
});

test('unchanged drawing dimensions and repeated uniforms do not reallocate or re-query', () => {
  let width = 600, height = 400, writes = 0, viewports = 0, queries = 0;
  const canvas = { get width() { return width; }, set width(value: number) { writes++; width = value; }, get height() { return height; }, set height(value: number) { writes++; height = value; } };
  const gl = { viewport() { viewports++; }, getUniformLocation(_program: unknown, name: string) { queries++; return name === 'unused' ? null : { name }; } };
  for (let i = 0; i < 120; i++) assert.equal(resizeDrawingBuffer(canvas, gl, { width: 600, height: 400 }), false);
  assert.equal(writes, 0); assert.equal(viewports, 0);
  assert.equal(resizeDrawingBuffer(canvas, gl, { width: 900, height: 600 }), true); assert.equal(writes, 2); assert.equal(viewports, 1);
  const uniform = createUniformCache(gl, {});
  for (let i = 0; i < 120; i++) { uniform('angle'); uniform('aspect'); uniform('unused'); }
  assert.equal(queries, 3);
});
