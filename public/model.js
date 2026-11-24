import { AdaptiveResolution, createRenderScheduler, renderSize, resizeDrawingBuffer, rotationAfter } from './performance.js';
import { Renderer3D } from '/runtime/renderer3d.js';
import { identityMatrix, multiplyAffine, nativeModelMatrix } from '/runtime/model-transform.js';
import { World3D } from '/runtime/world3d.js';

/** Geometry check only: file-local coordinates, no material/animation guesses. */
export function showMesh(container, mesh) {
  if (mesh?.format !== 'steam-bnc-psca-030101-triangles' || mesh.coordinateSpace !== 'file-local' || !Array.isArray(mesh.positions) || !Array.isArray(mesh.indices) || mesh.positions.length < 9 || mesh.positions.length % 3 || mesh.positions.length > 65535 * 3 || mesh.indices.length % 3 || mesh.indices.length > 65535 * 3 || mesh.positions.some(n => typeof n !== 'number' || !Number.isFinite(n)) || mesh.indices.some(n => !Number.isSafeInteger(n) || n < 0 || n >= mesh.positions.length / 3)) throw new Error('지원 범위의 모델 데이터가 아닙니다.');
  const canvas = document.createElement('canvas'), caption = document.createElement('p'), wrapper = document.createElement('div');
  const controls = document.createElement('div'), statistics = document.createElement('p'), rotation = document.createElement('button');
  wrapper.className = 'mesh-preview'; controls.className = 'actions'; statistics.className = 'hint mesh-stats'; statistics.setAttribute('aria-live', 'off');
  canvas.width = 600; canvas.height = 400; canvas.tabIndex = 0;
  canvas.setAttribute('aria-label', '모델 삼각형 확인 · 드래그 회전');
  caption.className = 'hint'; caption.textContent = `${mesh.name} · ${mesh.positions.length / 3} 정점 / ${mesh.indices.length / 3} 삼각형 · 깊이 검사 삼각형 렌더 · 드래그로 회전. 원작 재질·골격·애니메이션 미복원.`;
  const policy = new AdaptiveResolution();
  const qualityButtons = [];
  for (const [mode, label] of [['auto', '자동 화질'], ['native', '원본 배율'], ['high', '고화질']]) {
    const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.className = 'quiet';
    button.dataset.quality = mode; button.setAttribute('aria-pressed', String(mode === 'auto'));
    button.addEventListener('click', () => { policy.setMode(mode); for (const b of qualityButtons) b.setAttribute('aria-pressed', String(b.dataset.quality === mode)); scheduler.invalidate(); });
    qualityButtons.push(button); controls.append(button);
  }
  rotation.type = 'button'; rotation.textContent = '자동 회전 시작'; rotation.className = 'quiet'; rotation.setAttribute('aria-pressed', 'false'); controls.append(rotation);
  let gl;
  try { gl = canvas.getContext('webgl2', { antialias: true, alpha: false }); } catch { gl = null; }
  if (!gl) throw new Error('WebGL 2가 필요합니다.');
  let queries = [], caps, timerExtension, renderer, world3d, instance;
  let yaw = -0.4, pitch = -0.2, drag, disposed = false, lost = false, rotating = false;
  let renderedFrames = 0, cadence, cpuAverage, gpuAverage, lastStatsAt = -Infinity;
  const positions = new Float32Array(mesh.positions);
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  mesh.positions.forEach((n, i) => { const k = i % 3; min[k] = Math.min(min[k], n); max[k] = Math.max(max[k], n); });
  const center = min.map((n, k) => (n + max[k]) / 2), radius = Math.max(...min.map((n, k) => max[k] - n)) / 2;
  if (!Number.isFinite(radius) || radius <= 0) { gl.getExtension('WEBGL_lose_context')?.loseContext(); throw new Error('모델의 유효한 크기를 확인할 수 없습니다.'); }
  function cleanObjects() {
    if (!gl.isContextLost()) {
      world3d?.dispose(); renderer?.dispose();
      for (const query of queries) gl.deleteQuery(query);
    }
    queries = [];
  }
  function setup() {
    renderer = new Renderer3D(gl);
    world3d = new World3D(renderer);
    const meshHandle = world3d.upload({positions, indices: new Uint16Array(mesh.indices)});
    instance = world3d.add(1,meshHandle,identityMatrix());
    const samples = Math.max(1, Number(gl.getParameter(gl.SAMPLES)) || 1);
    caps = { maxRenderbufferSize: gl.getParameter(gl.MAX_RENDERBUFFER_SIZE), maxViewport: gl.getParameter(gl.MAX_VIEWPORT_DIMS), bytesPerPixel: samples > 1 ? samples * 8 + 4 : 12 };
    timerExtension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    gl.viewport(0, 0, canvas.width, canvas.height);
  }
  function pollGpuTime() {
    if (!timerExtension) return;
    if (gl.getParameter(timerExtension.GPU_DISJOINT_EXT)) { for (const q of queries) gl.deleteQuery(q); queries = []; gpuAverage = undefined; return; }
    while (queries.length && gl.getQueryParameter(queries[0], gl.QUERY_RESULT_AVAILABLE)) {
      const query = queries.shift(), milliseconds = gl.getQueryParameter(query, gl.QUERY_RESULT) / 1e6; gl.deleteQuery(query);
      if (Number.isFinite(milliseconds) && milliseconds >= 0) gpuAverage = gpuAverage === undefined ? milliseconds : gpuAverage * 0.85 + milliseconds * 0.15;
    }
  }
  function draw(frame) {
    if (disposed || lost || gl.isContextLost()) return;
    const start = performance.now();
    pollGpuTime();
    if (rotating) yaw = rotationAfter(yaw, frame.elapsedSeconds);
    const cssWidth = canvas.clientWidth || 600, cssHeight = canvas.clientHeight || cssWidth * 2 / 3;
    const size = renderSize({ cssWidth, cssHeight, dpr: window.devicePixelRatio, mode: policy.mode, autoScale: policy.scale, ...caps });
    resizeDrawingBuffer(canvas, gl, size);
    let query;
    if (timerExtension && queries.length < 3) { query = gl.createQuery(); if (query) gl.beginQuery(timerExtension.TIME_ELAPSED_EXT, query); }
    // Preview framing is a port policy. File-local geometry is never rewritten.
    const normalize = identityMatrix();normalize[0]=normalize[5]=normalize[10]=1/radius;
    normalize[12]=-center[0]/radius;normalize[13]=-center[1]/radius;normalize[14]=-center[2]/radius;
    const world=multiplyAffine(normalize,nativeModelMatrix(1,1,pitch,yaw,0,0,0,0));
    const projection=identityMatrix();projection[0]=0.8/(canvas.width/canvas.height);projection[5]=0.8;projection[10]=0.2;
    instance.local.set(world);world3d.prepare();world3d.render(projection);
    if (query) { gl.endQuery(timerExtension.TIME_ELAPSED_EXT); queries.push(query); }
    const cpuMs = performance.now() - start;
    cpuAverage = cpuAverage === undefined ? cpuMs : cpuAverage * 0.85 + cpuMs * 0.15;
    if (frame.animating && frame.frameMs > 0 && frame.frameMs < 100) cadence = cadence === undefined ? frame.frameMs : cadence * 0.9 + frame.frameMs * 0.1;
    policy.observe({ cpuMs, gpuMs: gpuAverage, frameMs: cadence, continuous: frame.animating });
    renderedFrames++;
    canvas.dataset.renderedFrames = String(renderedFrames); canvas.dataset.quality = policy.mode; canvas.dataset.renderScale = String(size.effectiveDpr / size.nativeDpr);
    if (!frame.animating || frame.timestamp - lastStatsAt >= 250) {
      const interval = frame.animating && cadence ? `${(1000 / cadence).toFixed(1)}회/초 · ${cadence.toFixed(2)}ms` : '입력·크기 변경 때 그리기';
      statistics.textContent = `활성 rAF ${interval} · CPU 제출 ${cpuAverage.toFixed(2)}ms · GPU ${timerExtension ? gpuAverage === undefined ? '측정 대기' : `${gpuAverage.toFixed(2)}ms` : '타이머 미지원'} · ${canvas.width}×${canvas.height} · DPR ${size.nativeDpr.toFixed(2)} → ${size.effectiveDpr.toFixed(2)}${size.bounded ? ' (버퍼 예산 제한)' : ''} · ${policy.mode}`;
      lastStatsAt = frame.timestamp;
    }
  }
  const scheduler = createRenderScheduler({ render: draw });
  const down = e => { if (!drag && !lost) { drag = { id: e.pointerId, x: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId); } };
  const move = e => { if (drag?.id !== e.pointerId) return; yaw += (e.clientX - drag.x) * 0.01; pitch += (e.clientY - drag.y) * 0.01; drag.x = e.clientX; drag.y = e.clientY; scheduler.invalidate(); };
  const end = e => { if (drag?.id === e.pointerId) drag = undefined; };
  const resize = new ResizeObserver(() => scheduler.invalidate());
  const visibility = () => { drag = undefined; scheduler.setSuspended(document.hidden || lost); };
  const contextLost = e => { e.preventDefault(); lost = true; scheduler.setSuspended(true); cleanObjects(); statistics.textContent = 'GPU 컨텍스트 중단 · 복구 대기'; };
  const contextRestored = () => {
    if (disposed) return;
    try { setup(); lost = false; policy.reset(); cadence = undefined; cpuAverage = undefined; gpuAverage = undefined; visibility(); }
    catch (error) { statistics.textContent = `GPU 복구 실패: ${error.message}`; }
  };
  function dispose() {
    if (disposed) return; disposed = true; scheduler.dispose(); resize.disconnect();
    canvas.removeEventListener('pointerdown', down); canvas.removeEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.removeEventListener(type, end);
    canvas.removeEventListener('webglcontextlost', contextLost); canvas.removeEventListener('webglcontextrestored', contextRestored); document.removeEventListener('visibilitychange', visibility);
    cleanObjects(); gl.getExtension('WEBGL_lose_context')?.loseContext(); wrapper.remove();
  }
  try {
    setup();
    canvas.addEventListener('pointerdown', down); canvas.addEventListener('pointermove', move);
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, end);
    canvas.addEventListener('webglcontextlost', contextLost); canvas.addEventListener('webglcontextrestored', contextRestored); document.addEventListener('visibilitychange', visibility);
    rotation.addEventListener('click', () => { rotating = !rotating; rotation.textContent = rotating ? '자동 회전 중지' : '자동 회전 시작'; rotation.setAttribute('aria-pressed', String(rotating)); cadence = undefined; scheduler.setAnimating(rotating); scheduler.invalidate(); });
    wrapper.append(canvas, controls, statistics, caption); container.replaceChildren(wrapper); resize.observe(canvas); visibility(); scheduler.invalidate(); return dispose;
  } catch (error) { dispose(); throw error; }
}
