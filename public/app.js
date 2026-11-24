import { showMesh } from './model.js';

const $ = selector => document.querySelector(selector);
const LIMIT = 30;
const PREFETCH_LIMIT = 256 * 1024;
const record = { schemaVersion: 1, startedAt: new Date().toISOString(), userAgent: navigator.userAgent, probes: {}, mediaEvents: [], transport: [], pointer: { events: 0, maxSimultaneous: 0, types: [] } };
let selected, currentUrl, currentFormat, offset = 0, total = 0, requestController, searchController, media;
let audioContext;
let previewController, disposeModel, cachedPreview;
const assetFormat = asset => ({ btx: 'png', usm: 'mp4', awb: 'm4a', bnc: 'mesh', lin: 'bin' })[asset.path.split('.').at(-1).toLowerCase()];
const types = new Set(), pointers = new Set();

function message(text, error = false) { $('#job-status').textContent = text; $('#job-status').classList.toggle('error', error); }
function activity(text) { $('#activity').textContent = text; }
function bytes(value) { return value >= 1048576 ? `${(value / 1048576).toFixed(1)} MiB` : `${(value / 1024).toFixed(1)} KiB`; }
function appendLimited(list, value, limit = 100) { list.push(value); if (list.length > limit) list.shift(); }
function safeUrl(value) {
  const url = new URL(value, location.href);
  if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) throw new Error('서버가 유효하지 않은 자산 URL을 반환했습니다.');
  return url.href;
}
async function json(url, options = {}) {
  const response = await fetch(url, { cache: 'no-store', credentials: 'same-origin', ...options });
  const result = await response.json();
  if (!response.ok) throw new Error(typeof result.error === 'string' ? result.error : `HTTP ${response.status}`);
  return result;
}
const delay = (milliseconds, signal) => new Promise((resolve, reject) => {
  if (signal.aborted) return reject(signal.reason);
  const timer = setTimeout(() => { signal.removeEventListener('abort', abort); resolve(); }, milliseconds);
  function abort() { clearTimeout(timer); reject(signal.reason); }
  signal.addEventListener('abort', abort, { once: true });
});
function clearMedia() {
  previewController?.abort(); previewController = undefined; disposeModel?.(); disposeModel = undefined;
  if (media instanceof HTMLMediaElement) { media.pause(); media.removeAttribute('src'); media.load(); }
  if (media instanceof HTMLImageElement) media.removeAttribute('src');
  media = undefined;
  const empty = document.createElement('p'); empty.className = 'empty'; empty.textContent = '재생·다운로드 대기';
  $('#media-stage').replaceChildren(empty);
}
function stopRequests(keepReady = true) {
  requestController?.abort(); requestController = undefined; clearMedia();
  $('#stop').disabled = true; $('#prepare').disabled = false;
  if (!keepReady) { currentUrl = undefined; currentFormat = undefined; cachedPreview = undefined; }
  $('#reopen').hidden = !currentUrl;
  $('#transport-test').disabled = !currentUrl;
}
async function finiteFile(url, signal) {
  const response = await fetch(url, { signal, cache: 'no-cache' });
  if (!response.ok) throw new Error(`자산 전달 실패: HTTP ${response.status}`);
  const limit = 8 * 1024 * 1024, reader = response.body.getReader(); let bytes = 0; const chunks = [];
  try {
    while (true) { const next = await reader.read(); if (next.done) break; bytes += next.value.length; if (bytes > limit) throw new Error('이 확인 화면의 8MiB 자산 예산을 초과했습니다.'); chunks.push(next.value); }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  const data = new Uint8Array(bytes); let p = 0; for (const chunk of chunks) { data.set(chunk, p); p += chunk.length; } return data;
}
async function attachMedia() {
  if (!currentUrl || document.hidden) return;
  clearMedia();
  if (currentFormat === 'mesh' || currentFormat === 'bin') {
    const controller = new AbortController(); previewController = controller;
    const url = currentUrl, format = currentFormat;
    try {
      const data = cachedPreview?.url === url ? cachedPreview.data : await finiteFile(url, controller.signal);
      if (controller.signal.aborted || url !== currentUrl || document.hidden) return;
      cachedPreview = { url, data };
      if (format === 'mesh') { disposeModel = showMesh($('#media-stage'), JSON.parse(new TextDecoder().decode(data))); activity('file-local 삼각형 확인 · 원작 재질/애니메이션 미복원'); }
      else {
        const { showScript } = await import('./script.js');
        if (controller.signal.aborted || url !== currentUrl || document.hidden) return;
        showScript($('#media-stage'), data, result => {
          appendLimited(record.mediaEvents, { event: 'lin-diagnostic', assetId: selected?.assetId, result: structuredClone(result) });
          activity(`LIN 부분 실행 · ${result.execution.event.kind}`);
        });
      }
      media = $('#media-stage').firstElementChild; $('#stop').disabled = false; $('#reopen').hidden = true;
    } catch (error) { if (!controller.signal.aborted) message(error.message, true); }
    return;
  }
  media = document.createElement(currentFormat === 'png' ? 'img' : currentFormat === 'mp4' ? 'video' : 'audio');
  const element = media, assetId = selected?.assetId;
  if (media instanceof HTMLImageElement) { media.alt = selected?.path ?? '선택한 게임 자산'; media.addEventListener('load', () => { if (element === media) activity(`이미지 ${element.naturalWidth} × ${element.naturalHeight}`); }, { once: true }); }
  else {
    media.controls = true; media.preload = 'metadata';
    if (media instanceof HTMLVideoElement) { media.playsInline = true; media.setAttribute('playsinline', ''); }
    for (const event of ['loadedmetadata', 'canplay', 'play', 'pause', 'waiting', 'stalled', 'seeking', 'seeked', 'ended', 'error']) media.addEventListener(event, () => {
      appendLimited(record.mediaEvents, { at: new Date().toISOString(), assetId, event, currentTime: element.currentTime, duration: Number.isFinite(element.duration) ? element.duration : null, errorCode: element.error?.code });
      if (element === media) activity(event === 'error' ? `재생 오류 ${element.error?.code ?? ''}` : `미디어 · ${event}`);
    });
  }
  media.addEventListener('error', () => { if (element === media) message('브라우저에서 이 자산을 열지 못했습니다. 검증 기록의 오류와 코덱 지원을 확인하세요.', true); });
  media.src = currentUrl; $('#media-stage').replaceChildren(media);
  $('#stop').disabled = false; $('#reopen').hidden = true;
}
function select(asset) {
  stopRequests(false); selected = asset;
  $('#transport-result').hidden = true;
  $('#selected-path').textContent = asset.path;
  document.querySelectorAll('[data-asset]').forEach(button => { const active = button.dataset.asset === asset.assetId; button.classList.toggle('selected', active); button.setAttribute('aria-pressed', String(active)); });
  const extension = asset.path.split('.').at(-1).toLowerCase();
  const format = assetFormat(asset);
  $('#format-label').textContent = format ? `${extension.toUpperCase()} → ${format.toUpperCase()}` : extension.toUpperCase();
  $('#prepare-form').hidden = !format;
  $('#media-options').hidden = !['mp4', 'm4a'].includes(format);
  $('#track-label').hidden = format !== 'mp4'; $('#wave-label').hidden = format !== 'm4a';
  $('#audio-track').disabled = format !== 'mp4'; $('#wave-id').disabled = format !== 'm4a'; $('#sample-seconds').disabled = !['mp4', 'm4a'].includes(format);
  $('#sample-seconds').value = format === 'm4a' ? '2' : '12';
  $('#prepare-hint').textContent = format === 'png' ? '지원하는 텍스처 형식을 PNG로 준비합니다. 미지원 형식은 오류를 표시합니다.' : format === 'mp4' ? '트랙 번호와 음성 언어의 대응은 미확인입니다. 선택한 트랙과 길이를 별도 표본으로 준비합니다.' : 'Cue ID가 아닌 AWB의 Wave ID를 지정합니다. 선택한 Wave의 짧은 표본을 준비합니다.';
  if (format === 'mesh') $('#prepare-hint').textContent = '현재 en00_helmet.bnc의 작은 형식을 지원합니다. 삼각형만 확인하며 재질·골격·애니메이션은 후속 복원 대상입니다.';
  if (format === 'bin') $('#prepare-hint').textContent = 'LIN 명령 구조와 부분 실행부를 확인합니다. 미지원 게임 효과에서는 실행을 멈춥니다.';
  message(format ? `${bytes(asset.storedSize)} 저장 / ${bytes(asset.extractedSize)} 압축 해제 · 준비 버튼을 누르세요.` : '이 화면은 BTX·USM·AWB 표본을 지원합니다. 이 자산의 실행 의미는 후속 분석 대상입니다.');
}
async function search() {
  searchController?.abort(); searchController = new AbortController();
  const signal = searchController.signal;
  $('#asset-count').textContent = '조회 중';
  try {
    const query = new URLSearchParams({ filter: $('#filter').value, offset: String(offset), limit: String(LIMIT) });
    const result = await json(`./api/assets?${query}`, { signal });
    if (signal.aborted) return;
    total = result.total; $('#assets').replaceChildren();
    for (const asset of result.assets) {
      const item = document.createElement('li'), button = document.createElement('button'); button.type = 'button'; button.dataset.asset = asset.assetId;
      const name = document.createElement('span'); name.className = 'asset-name'; name.textContent = asset.path;
      const meta = document.createElement('span'); meta.className = 'asset-meta'; meta.textContent = `${bytes(asset.extractedSize)} · ${asset.compression}`;
      button.append(name, meta); button.classList.toggle('selected', selected?.assetId === asset.assetId); button.setAttribute('aria-pressed', String(selected?.assetId === asset.assetId)); button.addEventListener('click', () => select(asset)); item.append(button); $('#assets').append(item);
    }
    if (!result.assets.length) { const empty = document.createElement('li'); empty.className = 'hint'; empty.textContent = '검색 결과가 없습니다.'; $('#assets').append(empty); }
    $('#asset-count').textContent = `${total.toLocaleString()}개`;
    $('#page-info').textContent = total ? `${offset + 1}–${Math.min(offset + LIMIT, total)} / ${total}` : '0 / 0';
    $('#previous').disabled = offset === 0; $('#next').disabled = offset + LIMIT >= total;
  } catch (error) { if (!signal.aborted) { $('#asset-count').textContent = '조회 실패'; message(error.message, true); } }
}
async function boundedPrefix(url, budget, signal) {
  // A finite prefix warms only an upcoming file's beginning, never the whole movie.
  const response = await fetch(url, { headers: { Range: `bytes=0-${budget - 1}` }, signal, cache: 'no-cache' });
  if (response.status !== 206) { await response.body?.cancel(); throw new Error(`부분 요청을 지원하지 않습니다(HTTP ${response.status}).`); }
  const range = /^bytes 0-(\d+)\/(\d+)$/.exec(response.headers.get('content-range') ?? '');
  if (!range || !Number.isSafeInteger(Number(range[2])) || Number(range[1]) !== Math.min(budget, Number(range[2])) - 1) { await response.body?.cancel(); throw new Error('부분 응답의 Content-Range가 요청 범위와 다릅니다.'); }
  const expected = Number(range[1]) + 1;
  const reader = response.body.getReader(); let count = 0;
  try {
    while (true) { const { value, done } = await reader.read(); if (done) break; count += value.length; if (count > budget) throw new Error('선행 읽기 예산을 초과했습니다.'); }
  } finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
  if (count !== expected) throw new Error('부분 응답 길이가 Content-Range와 다릅니다.');
  return count;
}
async function prepare(event) {
  event.preventDefault(); if (!selected) return;
  stopRequests(false); const controller = new AbortController(); requestController = controller; const { signal } = controller;
  $('#prepare').disabled = true; $('#stop').disabled = false;
  const asset = selected;
  const format = assetFormat(asset);
  const options = { format };
  if (['mp4', 'm4a'].includes(format)) options.sampleSeconds = Number($('#sample-seconds').value);
  if (format === 'mp4') options.audioTrack = Number($('#audio-track').value);
  if (format === 'm4a') options.waveId = Number($('#wave-id').value);
  try {
    message('서버에 준비를 요청하는 중…');
    let job = await json(`./api/assets/${encodeURIComponent(asset.assetId)}/prepare`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(options), signal });
    while (job.state === 'queued' || job.state === 'running') {
      message(job.state === 'queued' ? '준비 대기 중 · 같은 자산의 변환은 공유합니다.' : '선택한 자산을 변환하는 중 · 완료 후 재생할 수 있습니다.');
      await delay(800, signal); job = await json(`./api/jobs/${encodeURIComponent(job.id)}`, { signal });
    }
    if (job.state !== 'ready' || !job.url) throw new Error(job.error ?? '자산 준비가 완료되지 않았습니다.');
    if (signal.aborted || selected?.assetId !== asset.assetId || requestController !== controller) return;
    currentUrl = safeUrl(job.url); currentFormat = format;
    if (format === 'mp4' || format === 'm4a') { const warmed = await boundedPrefix(currentUrl, PREFETCH_LIMIT, signal); activity(`선행 읽기 ${bytes(warmed)} / 최대 ${bytes(PREFETCH_LIMIT)}`); }
    if (signal.aborted || selected?.assetId !== asset.assetId || requestController !== controller) return;
    $('#transport-test').disabled = false; message('준비 완료 · 완성 파일을 개별 URL로 전달합니다.'); await attachMedia();
  } catch (error) { if (!signal.aborted) message(error.message, true); }
  finally { if (requestController === controller) { $('#prepare').disabled = false; $('#stop').disabled = !media; } }
}
async function transportTest() {
  if (!currentUrl) return; requestController?.abort();
  const controller = new AbortController(); requestController = controller; const { signal } = controller;
  $('#transport-test').disabled = true; $('#stop').disabled = false;
  const url = currentUrl, results = { at: new Date().toISOString(), assetId: selected?.assetId };
  try {
    const head = await fetch(url, { method: 'HEAD', cache: 'no-store', signal });
    results.head = { status: head.status, length: head.headers.get('content-length'), type: head.headers.get('content-type'), etag: head.headers.get('etag'), acceptRanges: head.headers.get('accept-ranges') };
    if (head.status !== 200 || !results.head.etag) throw new Error('HEAD 또는 ETag 응답을 확인할 수 없습니다.');
    results.prefixBytes = await boundedPrefix(url, Math.min(PREFETCH_LIMIT, 4096), signal);
    const conditional = await fetch(url, { headers: { 'If-None-Match': results.head.etag }, cache: 'no-store', signal });
    results.conditionalStatus = conditional.status; await conditional.body?.cancel();
    const suffix = await fetch(url, { headers: { Range: 'bytes=-4' }, cache: 'no-store', signal });
    results.suffix = { status: suffix.status, contentRange: suffix.headers.get('content-range') };
    if (suffix.status === 206) {
      const reader = suffix.body.getReader(); let count = 0;
      try { while (true) { const { value, done } = await reader.read(); if (done) break; count += value.length; if (count > 4) throw new Error('Suffix 응답이 요청한 4바이트를 초과했습니다.'); } }
      finally { await reader.cancel().catch(() => {}); reader.releaseLock(); }
      results.suffix.bytes = count;
    } else await suffix.body?.cancel();
    const fullSize = Number(results.head.length), suffixStart = Math.max(0, fullSize - 4);
    results.pass = Number.isSafeInteger(fullSize) && fullSize > 0 && results.head.acceptRanges === 'bytes' && results.conditionalStatus === 304 && results.suffix.status === 206 && results.suffix.contentRange === `bytes ${suffixStart}-${fullSize - 1}/${fullSize}` && results.suffix.bytes === Math.min(4, fullSize);
  } catch (error) { if (signal.aborted) return; results.error = error.message; results.pass = false; }
  finally { if (requestController === controller) { $('#transport-test').disabled = !currentUrl; $('#stop').disabled = !media; } }
  appendLimited(record.transport, results, 20); $('#transport-result').textContent = JSON.stringify(results, null, 2); $('#transport-result').hidden = false;
}
function probe() {
  const canvas = document.createElement('canvas'); let gl;
  try { gl = canvas.getContext('webgl2'); } catch { gl = null; }
  const video = document.createElement('video'), audio = document.createElement('audio');
  record.probes = { webAssembly: typeof WebAssembly === 'object' && typeof WebAssembly.instantiate === 'function', webGL2: !!gl, maxTextureSize: gl?.getParameter(gl.MAX_TEXTURE_SIZE) ?? null, webAudio: !!(window.AudioContext || window.webkitAudioContext), mp4H264Aac: video.canPlayType('video/mp4; codecs="avc1.42E01E, mp4a.40.2"') || '미지원', m4aAac: audio.canPlayType('audio/mp4; codecs="mp4a.40.2"') || '미지원', secureContext: isSecureContext, coarsePointer: matchMedia('(pointer: coarse)').matches, pointerEvents: 'PointerEvent' in window, maxTouchPoints: navigator.maxTouchPoints, viewport: { width: innerWidth, height: innerHeight, devicePixelRatio }, audioContextState: '시작 전' };
  // The current 720p conversion sample is High/level31; probe it separately.
  record.probes.mp4H264HighAac = video.canPlayType('video/mp4; codecs="avc1.64001f, mp4a.40.2"') || '미지원';
  gl?.getExtension('WEBGL_lose_context')?.loseContext(); renderProbes();
}
function renderProbes() {
  const labels = { webAssembly: 'WebAssembly', webGL2: 'WebGL 2', maxTextureSize: '최대 텍스처', webAudio: 'Web Audio', mp4H264Aac: 'MP4 · H.264 / AAC', m4aAac: 'M4A · AAC', secureContext: '보안 컨텍스트', coarsePointer: '주 포인터가 터치 계열', maxTouchPoints: '최대 터치 포인트', audioContextState: '오디오 시작 결과' };
  $('#capabilities').replaceChildren();
  labels.mp4H264Aac = 'MP4 · H.264 Baseline / AAC';
  labels.mp4H264HighAac = 'MP4 · H.264 High 3.1 / AAC';
  for (const [key, label] of Object.entries(labels)) { const row = document.createElement('div'), title = document.createElement('dt'), value = document.createElement('dd'); title.textContent = label; const probeValue = record.probes[key]; value.textContent = typeof probeValue === 'boolean' ? probeValue ? '사용 가능' : '아니요' : probeValue ?? '확인 불가'; row.append(title, value); $('#capabilities').append(row); }
}
$('#audio-unlock').addEventListener('click', async () => {
  try { const Constructor = window.AudioContext || window.webkitAudioContext; if (!Constructor) throw new Error('Web Audio 미지원'); audioContext ??= new Constructor(); await audioContext.resume(); record.probes.audioContextState = audioContext.state; }
  catch (error) { record.probes.audioContextState = error.message; }
  renderProbes();
});
function pointerUpdate(event) {
  if (event.type === 'pointerdown') { pointers.add(event.pointerId); types.add(event.pointerType); $('#touch-area').setPointerCapture(event.pointerId); }
  else pointers.delete(event.pointerId);
  record.pointer.events++; record.pointer.maxSimultaneous = Math.max(record.pointer.maxSimultaneous, pointers.size); record.pointer.types = [...types];
  $('#touch-status').textContent = `현재 ${pointers.size}개 · 최대 동시 ${record.pointer.maxSimultaneous}개 · ${[...types].join(', ')}`;
  $('#touch-area').classList.toggle('active', pointers.size > 0);
}
for (const event of ['pointerdown', 'pointerup', 'pointercancel', 'lostpointercapture']) $('#touch-area').addEventListener(event, pointerUpdate);
$('#search-form').addEventListener('submit', event => { event.preventDefault(); offset = 0; search(); });
$('#previous').addEventListener('click', () => { offset = Math.max(0, offset - LIMIT); search(); });
$('#next').addEventListener('click', () => { offset += LIMIT; search(); });
$('#prepare-form').addEventListener('submit', prepare);
$('#stop').addEventListener('click', () => { stopRequests(); message('브라우저 재생과 요청을 중지했습니다.'); });
$('#reopen').addEventListener('click', attachMedia);
$('#transport-test').addEventListener('click', transportTest);
document.addEventListener('visibilitychange', () => { if (document.hidden) { stopRequests(); searchController?.abort(); audioContext?.suspend().catch(() => {}); pointers.clear(); $('#touch-area').classList.remove('active'); message('페이지가 비활성화되어 재생과 요청을 정리했습니다. 복귀 후 직접 다시 여세요.'); } });
window.addEventListener('pagehide', () => { stopRequests(); searchController?.abort(); audioContext?.suspend().catch(() => {}); });
$('#export').addEventListener('click', () => { const blob = new Blob([JSON.stringify({ ...record, exportedAt: new Date().toISOString(), viewportAtExport: { width: innerWidth, height: innerHeight }, visibility: document.visibilityState }, null, 2)], { type: 'application/json' }); const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = `udg-browser-check-${new Date().toISOString().replaceAll(':', '-')}.json`; link.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); });
probe();
try { const status = await json('./api/status'); record.server = status; $('#dataset').textContent = status.datasetId; $('#dataset-info').textContent = `${status.assetCount.toLocaleString()} assets · ${status.fingerprint.slice(0, 12)}`; $('#connection-dot').classList.add('ready'); await search(); }
catch (error) { $('#dataset').textContent = '서버 연결 실패'; $('#dataset-info').textContent = error.message; $('#connection-dot').classList.add('failed'); }

