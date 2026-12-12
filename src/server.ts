import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { createReadStream } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { isIP } from 'node:net';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { findAssetPath,getProfile,loadConfig,sha256,type Config } from './dataset.ts';
import { AssetRepository, RepositoryError } from './server/repository.ts';
import { JobManager, LIMITS } from './server/jobs.ts';
import {PreparedArtifactStore} from './server/prepared-store.ts';
import { sendRepresentation } from './server/http.ts';
import { Readable } from 'node:stream';
import {AcbWaveResolver,resolveNativeVoice,resolveNativeBgm,resolveNativeSe,type AcbPlan,type AcbWave} from './server/sound-cues.ts';

const publicRoot = fileURLToPath(new URL('../public/', import.meta.url));
const staticFiles = new Map([['/', ['index.html', 'text/html; charset=utf-8']], ['/app.js', ['app.js', 'text/javascript; charset=utf-8']], ['/style.css', ['style.css', 'text/css; charset=utf-8']], ['/model.js', ['model.js', 'text/javascript; charset=utf-8']], ['/script.js', ['script.js', 'text/javascript; charset=utf-8']], ['/performance.js', ['performance.js', 'text/javascript; charset=utf-8']]]);
const runtimeFiles = new Map([['/runtime/lin-machine.js', 'runtime/lin-machine.js'], ['/runtime/boot-state.js', 'runtime/boot-state.js'], ['/runtime/native-clock.js', 'runtime/native-clock.js'], ['/formats/lin.js', 'formats/lin.js']]);
runtimeFiles.set('/runtime/script-host.js', 'runtime/script-host.js');
runtimeFiles.set('/formats/dr.js', 'formats/dr.js');
runtimeFiles.set('/runtime/camera-scene.js', 'runtime/camera-scene.js');
  for (const name of ['model-transform', 'model-pipeline', 'renderer3d', 'world3d', 'bnc-model', 'bnc-animation', 'character-object', 'bnm-map','scene-data','lin-world-host','event-timeline','event-script-session','player-controller','world-interaction','dialogue-host','gameplay-host','world-script-runner','fade']) runtimeFiles.set(`/runtime/${name}.js`, `runtime/${name}.js`);
runtimeFiles.set('/runtime/actor-use.js','runtime/actor-use.js');
runtimeFiles.set('/runtime/native-camera.js','runtime/native-camera.js');
for(const name of ['native-motion','native-enemy-ai','native-enemy-motion-tables','native-ai-sequence','ai-selection','native-event-animation','native-player-presentation','dialogue-window'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-map-collision','native-camera-collision','native-world-state','native-world-loop','native-body-floor','native-body-contact','native-body-solver','native-body-movement','native-actor-bounds','steam-game-root'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
runtimeFiles.set('/runtime/native-model-pose.js','runtime/native-model-pose.js');
runtimeFiles.set('/runtime/presentation-interpolation.js','runtime/presentation-interpolation.js');
for(const name of ['native-random','native-script-globals','native-game-state','native-runtime-storage','native-fade-host','lin-opcodes'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-map-table','native-map-cache','native-map-resources','native-map-host','native-map-transition','native-lin-scan','native-uv-animation'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-script-context','native-scene-prepass','native-event-resource','native-event-callbacks','native-map-publish','native-scene-lifecycle','native-map-activation','native-scene-bindings'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-event-tasks','native-context-commands','native-character-spawn','native-enemy-pursuit','native-enemy-grenades','native-boss2-combat','native-boss12-assets','native-boss12-combat'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-event-playback','native-event-exit','native-inline-event','native-tower-challenge','native-target-challenge'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-dialogue-history','native-dialogue-log','native-help-flash'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-event-character','native-event-model','native-event-motion-sound','native-event-particle','native-event-sound','native-enemy-generators','native-lin-flash','native-result-flash','native-lin-picture','native-lin-cutin','native-skill-reward','native-archive-reader','native-portrait','native-profile-overlay','native-script-countdown','native-password-panel','native-world-pickups','native-point-drops','native-world-camera','native-hidden-kids','bnb-map'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-character-preload','native-effect-resource','native-bpe-runtime','native-screen-effects','native-player-prepass'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-actor-pool','native-actor-placement','native-player-creation','native-player-command','native-player-form-change','native-player-scissors'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-player-finisher','native-finisher-selection','native-finisher-models','native-finisher-world','native-finisher-presentation','native-finisher-cutscene'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
for(const name of ['native-event-runtime-mode','native-mode-cleanup','native-mode-queue','native-event-mode','native-movie','native-player-camera','native-camera-input','native-player-chasers','native-model-motion','native-player-state-exit','native-player-update','native-player-post-motion','native-ui-boot','native-ui-boot-tables','native-player-aiming','native-player-shots','native-player-state-continuation','native-player-motion-request','native-flash-table','native-ui-resource','native-hud-bindings','native-health-hud','native-player-state','native-task-stack'])runtimeFiles.set(`/runtime/${name}.js`,`runtime/${name}.js`);
staticFiles.set('/native-dialogue-view.js',['native-dialogue-view.js','text/javascript; charset=utf-8']);
runtimeFiles.set('/runtime/dialogue-panel.js','runtime/dialogue-panel.js');
runtimeFiles.set('/runtime/native-game-over.js','runtime/native-game-over.js');
runtimeFiles.set('/runtime/native-death-cinematic.js','runtime/native-death-cinematic.js');
runtimeFiles.set('/runtime/native-death-rescue.js','runtime/native-death-rescue.js');
runtimeFiles.set('/runtime/native-continue-menu.js','runtime/native-continue-menu.js');
runtimeFiles.set('/runtime/native-chapter-judgment.js','runtime/native-chapter-judgment.js');
runtimeFiles.set('/runtime/native-chapter-result-mode.js','runtime/native-chapter-result-mode.js');
runtimeFiles.set('/runtime/native-tentacle-mode.js','runtime/native-tentacle-mode.js');
runtimeFiles.set('/runtime/native-tentacle-result.js','runtime/native-tentacle-result.js');
runtimeFiles.set('/runtime/native-tentacle.js','runtime/native-tentacle.js');
runtimeFiles.set('/runtime/native-tentacle-attacks.js','runtime/native-tentacle-attacks.js');
runtimeFiles.set('/runtime/native-novel-mode.js','runtime/native-novel-mode.js');
runtimeFiles.set('/runtime/native-save-slots.js','runtime/native-save-slots.js');
runtimeFiles.set('/runtime/native-shop.js','runtime/native-shop.js');
runtimeFiles.set('/runtime/native-big-bang-combat.js','runtime/native-big-bang-combat.js');
runtimeFiles.set('/runtime/native-big-bang-ending.js','runtime/native-big-bang-ending.js');
runtimeFiles.set('/runtime/prepared-event.js','runtime/prepared-event.js');
staticFiles.set('/dialogue-panel.css',['dialogue-panel.css','text/css; charset=utf-8']);
for(const name of ['game-input','game-sound','game-movie'])staticFiles.set(`/${name}.js`,[`${name}.js`,'text/javascript; charset=utf-8']);
staticFiles.set('/game.css',['game.css','text/css; charset=utf-8']);
staticFiles.set('/asset-client.js', ['asset-client.js', 'text/javascript; charset=utf-8']);
staticFiles.set('/map.html', ['map.html', 'text/html; charset=utf-8']);
  staticFiles.set('/game.html', ['game.html', 'text/html; charset=utf-8']);
  staticFiles.set('/game.js', ['game.js', 'text/javascript; charset=utf-8']);
  staticFiles.set('/steam-game.js', ['steam-game.js', 'text/javascript; charset=utf-8']);
  staticFiles.set('/steam-session.js', ['steam-session.js', 'text/javascript; charset=utf-8']);
staticFiles.set('/map.js', ['map.js', 'text/javascript; charset=utf-8']);
staticFiles.set('/scene.html', ['scene.html', 'text/html; charset=utf-8']);
staticFiles.set('/scene.js', ['scene.js', 'text/javascript; charset=utf-8']);
staticFiles.set('/scene.css', ['scene.css', 'text/css; charset=utf-8']);
staticFiles.set('/play.html', ['play.html', 'text/html; charset=utf-8']);
staticFiles.set('/play.js', ['play.js', 'text/javascript; charset=utf-8']);
staticFiles.set('/play.css', ['play.css', 'text/css; charset=utf-8']);
staticFiles.set('/session-check.html', ['session-check.html', 'text/html; charset=utf-8']);
staticFiles.set('/session-check.js', ['session-check.js', 'text/javascript; charset=utf-8']);

function json(response: ServerResponse, status: number, value: unknown, head = false) {
  const data = Buffer.from(JSON.stringify(value));
  response.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': data.length, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
  response.end(head ? undefined : data);
}
async function body(request: IncomingMessage): Promise<unknown> {
  if (!request.headers['content-type']?.startsWith('application/json')) throw new RepositoryError('Expected application/json', 415);
  let bytes = 0; const chunks = [];
  for await (const chunk of request) { bytes += chunk.length; if (bytes > 4096) throw new RepositoryError('Request body too large', 413); chunks.push(chunk); }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw new RepositoryError('Invalid JSON', 400); }
}

export type LoadingMode='prepared'|'compact';
/** The selected provider is fixed for the lifetime of this HTTP session. */
export async function createAssetServer(config: Config, datasetId: string, options: { publicOrigin?: string;loadingMode?:LoadingMode } = {}) {
  const publicOrigin = options.publicOrigin ? new URL(options.publicOrigin) : undefined;
  if (publicOrigin && (!['http:', 'https:'].includes(publicOrigin.protocol) || publicOrigin.username || publicOrigin.password || publicOrigin.pathname !== '/' || publicOrigin.search || publicOrigin.hash)) throw new Error('publicOrigin must be an HTTP(S) origin');
  const loadingMode=options.loadingMode??'prepared';
  if(loadingMode!=='prepared'&&loadingMode!=='compact')throw new Error('Use prepared or compact loading mode');
  const prepared=loadingMode==='prepared'?await PreparedArtifactStore.create(config,datasetId):undefined;
  if(!prepared&&getProfile(config,datasetId).platform!=='steam')throw new Error('Runtime requires a Steam dataset');
  const repository=prepared??await AssetRepository.create(config,datasetId);
  const jobs=repository instanceof AssetRepository?new JobManager(repository,config.cacheRoot):repository;
  if(jobs instanceof JobManager){
    try{await jobs.init();}catch(error){await repository.close();throw error;}
  }
  let active = 0;
  const metadata=new Map<string,Promise<Buffer>>(),acbs=new Map<string,Promise<AcbWaveResolver>>();
  const readNamed=(name:string)=>{if(!metadata.has(name)){const asset=repository.index.assets.find(a=>a.path===name);if(!asset)throw new RepositoryError('Sound metadata not found',404);const task=repository.readMember(asset.assetId,16*1024*1024);metadata.set(name,task);void task.catch(()=>metadata.delete(name));}return metadata.get(name)!;};
  const server = createServer((request, response) => {
    response.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; media-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'");
    response.setHeader('Referrer-Policy', 'no-referrer');
    if (active >= LIMITS.requests) { json(response, 503, { error: 'Too many active requests' }); return; }
    active++; response.once('close', () => active--);
    void handle(request, response).catch(error => {
      if (response.destroyed) return;
      if (response.headersSent) { response.destroy(); return; }
      const known = error instanceof RepositoryError;
      if (!known) console.error('Request failed:', (error as Error).message);
      json(response, known ? error.status : 500, { error: known ? error.message : 'Server operation failed; see server log' }, request.method === 'HEAD');
    });
  });
  server.requestTimeout = 15000; server.headersTimeout = 10000; server.keepAliveTimeout = 5000;
  async function handle(request: IncomingMessage, response: ServerResponse) {
    const method = request.method;
    const host = request.headers.host ?? '';
    let url: URL;
    try { url = new URL(request.url ?? '/', publicOrigin?.origin ?? `http://${host}`); } catch { throw new RepositoryError('Invalid URL', 400); }
    if (url.host !== host || (publicOrigin ? url.origin !== publicOrigin.origin : url.hostname !== 'localhost' && !isIP(url.hostname.replace(/^\[|\]$/g, '')))) throw new RepositoryError('Invalid host', 403);
    if (request.headers.origin && request.headers.origin !== url.origin) throw new RepositoryError('Same-origin requests required', 403);
    if (request.headers['sec-fetch-site'] === 'cross-site') throw new RepositoryError('Same-origin requests required', 403);
    if (!['GET', 'HEAD', 'POST'].includes(method ?? '')) { response.setHeader('Allow', 'GET, HEAD, POST'); throw new RepositoryError('Method not allowed', 405); }
    const route = url.pathname;
    if(route==='/favicon.ico'){response.writeHead(204);response.end();return;}
    if(route==='/api/sound'&&(method==='GET'||method==='HEAD')){
      await repository.validate();const p=url.searchParams,kind=p.get('kind'),locale=p.get('locale')??'jp';
      if(!['jp','en'].includes(locale)||!['voice','bgm','se'].includes(kind??''))throw new RepositoryError('Invalid sound request',400);
      const integer=(name:string,max:number)=>{const s=p.get(name);if(s===null||!/^\d+$/.test(s)||Number(s)>max)throw new RepositoryError('Invalid sound coordinate',400);return Number(s);};
      try{
        const sound=await readNamed('data/_dat/sound64.bnd'),cue=kind==='voice'?resolveNativeVoice(sound,{speaker:integer('speaker',65535),bank:integer('bank',7),line:integer('line',65535)},locale):kind==='bgm'?resolveNativeBgm(sound,integer('id',65535),locale):resolveNativeSe(sound,integer('id',65535),locale);
        if(!acbs.has(cue.acbPath)){const task=readNamed(cue.acbPath).then(bytes=>new AcbWaveResolver(bytes));acbs.set(cue.acbPath,task);void task.catch(()=>acbs.delete(cue.acbPath));}
        const resolver=await acbs.get(cue.acbPath)!;
        const saved=p.get('selection')??'';
        if(saved.length>2048||saved&&!/^[23]_\d{1,5}:\d{1,3}(,[23]_\d{1,5}:\d{1,3}){0,63}$/.test(saved))
          throw new RepositoryError('Invalid sound selection history',400);
        const prior=Object.fromEntries(saved?saved.split(',').map(entry=>{const [key,value]=entry.split(':');return [key,Number(value)];}):[]);
        const playback=kind==='se'?resolver.resolvePlayback(cue.cueId,prior):{waves:[resolver.resolve(cue.cueId)],actions:[],selection:{}};
        const locateWave=(wave:AcbWave)=>{
          const sourcePath=wave.streaming?cue.awbPath:cue.acbPath;
          const asset=repository.index.assets.find(a=>a.path===sourcePath);
          if(!asset)throw new RepositoryError('Sound archive not found',404);
          return {...wave,sourcePath,assetId:asset.assetId};
        };
        const locatePlan=(plan:AcbPlan):{waves:ReturnType<typeof locateWave>[];actions:object[]}=>({waves:plan.waves.map(locateWave),actions:plan.actions.map(action=>
          action.kind==='start-cue'?{...action,plan:locatePlan(action.plan)}:action)});
        const {waves,actions}=locatePlan(playback);
        if(kind==='bgm'&&!waves[0].streaming)throw new RepositoryError('Embedded BGM is not supported',422);
        if(kind==='bgm'&&waves[0].startMs)throw new RepositoryError('Delayed streaming BGM is not supported',422);
        if(kind==='bgm'&&waves[0].automation?.length)throw new RepositoryError('AISAC streaming BGM is not supported',422);
        const selection=Object.entries(playback.selection).map(([key,value])=>key+':'+value).join(',');
        const wave=waves.length===1?waves[0]:{};
        json(response,200,{...cue,...wave,...(kind==='se'?{waves,actions,selection}:{})},method==='HEAD');return;
      }catch(error){if(error instanceof RepositoryError)throw error;throw new RepositoryError((error as Error).message,422);}
    }
    if (method === 'POST') {
      const match = /^\/api\/assets\/([a-f0-9]{32})\/prepare$/.exec(route);
      if (!match) throw new RepositoryError('Unknown preparation route', 404);
      const job = await jobs.prepare(match[1], await body(request));
      response.setHeader('Location', `/api/jobs/${job.id}`);
      json(response, job.state === 'ready' ? 200 : 202, job); return;
    }
    if (staticFiles.has(route) || runtimeFiles.has(route)) {
      const [filename, contentType] = staticFiles.get(route) ?? ['', 'text/javascript; charset=utf-8'];
      const data = await readFile(runtimeFiles.has(route) ? fileURLToPath(new URL(`../dist/web/${runtimeFiles.get(route)}`, import.meta.url)) : path.join(publicRoot, filename));
      await sendRepresentation(request, response, { size: data.length, etag: `"${sha256(data)}"`, contentType, open: (start, end) => Readable.from([data.subarray(start, end + 1)]) }); return;
    }
    if (route === '/api/status') {
      await repository.validate();
      const { index } = repository;
      json(response, 200, { datasetId: index.datasetId, fingerprint: index.fingerprint, textLocale: index.textLocale, voiceLocale: index.voiceLocale, assetCount: index.assets.length, stage: 'P3-foundation', limits: LIMITS,loadingMode,prepared:prepared?.status??null }, method === 'HEAD'); return;
    }
    if (route === '/api/assets') {
      await repository.validate();
      const offset = Number(url.searchParams.get('offset') ?? 0), limit = Number(url.searchParams.get('limit') ?? 30), filter = url.searchParams.get('filter') ?? '';
      if (!Number.isSafeInteger(offset) || offset < 0 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100 || filter.length > 200) throw new RepositoryError('Invalid asset page', 400);
      let matches;
      if(url.searchParams.get('exact')==='1'){
        let asset;
        try{asset=findAssetPath(repository.index,filter);}
        catch(error){throw new RepositoryError((error as Error).message);}
        matches=asset?[asset]:[];
      }else matches=repository.index.assets.filter(asset=>asset.path.includes(filter));
      json(response, 200, { total: matches.length, offset, assets: matches.slice(offset, offset + limit).map(({ assetId, path, storedSize, extractedSize, compression }) => ({ assetId, path, storedSize, extractedSize, compression })) }, method === 'HEAD'); return;
    }
    const job = /^\/api\/jobs\/([a-f0-9-]{36})$/.exec(route);
    if (job) { await repository.validate(); json(response, 200, jobs.get(job[1]), method === 'HEAD'); return; }
    const file = /^\/api\/files\/([a-f0-9]{64})$/.exec(route);
    if (file) {
      const artifact = await jobs.file(file[1]);
      try {
      await sendRepresentation(request, response, { size: artifact.bytes, etag: `"${artifact.digest}"`, lastModified: new Date(artifact.mtimeMs), contentType: artifact.contentType, open: (start, end) => createReadStream(artifact.filename, { start, end, highWaterMark: 64 * 1024 }) }); return;
      } finally { artifact.release(); }
    }
    throw new RepositoryError('Not found', 404);
  }
  let closing: Promise<void> | undefined;
  async function close() {
    return closing ??= (async () => {
      const closed = new Promise<void>(resolve => { if (!server.listening) resolve(); else server.close(() => resolve()); });
      server.closeAllConnections();
      if(jobs!==repository)await jobs.close(); await closed; await repository.close();
    })();
  }
  return { server, close, repository };
}

export async function main(args = process.argv.slice(2)) {
  const { values } = parseArgs({ args, options: { config: { type: 'string', default: 'dataset.local.json' }, dataset: { type: 'string', default: 'udg-steam-ko' }, host: { type: 'string', default: '127.0.0.1' }, port: { type: 'string', default: '4173' }, 'public-origin': { type: 'string' }, 'loading-mode':{type:'string',default:'prepared'},'prepared-cache':{type:'string'},help: { type: 'boolean' } } });
  if (values.help) { process.stdout.write('UDG local delivery server\n--loading-mode prepared|compact (default prepared)\n--prepared-cache <cacheRoot> starts prepared mode without source configuration\n--config dataset.local.json --dataset udg-steam-ko --host 127.0.0.1 --port 4173\nUse --host 0.0.0.0 for a trusted LAN iPhone test.\nFor a future HTTPS reverse proxy preserving Host, set --public-origin https://your-host.\n'); return; }
  const port = Number(values.port);
  if (!Number.isSafeInteger(port) || port < 0 || port > 65535 || !['localhost', '0.0.0.0', '::'].includes(values.host!) && !isIP(values.host!)) throw new Error('Invalid host or port');
  const loadingMode=values['loading-mode'];
  if(loadingMode!=='prepared'&&loadingMode!=='compact')throw Error('Use --loading-mode prepared or compact');
  if(values['prepared-cache']&&loadingMode!=='prepared')throw Error('--prepared-cache requires prepared loading mode');
  const config:Config=values['prepared-cache']
    ?{schemaVersion:1,cacheRoot:path.resolve(values['prepared-cache']),datasets:[]}
    :await loadConfig(path.resolve(values.config!));
  const app = await createAssetServer(config, values.dataset!, { publicOrigin: values['public-origin'],loadingMode });
  try {
    await new Promise<void>((resolve, reject) => { app.server.once('error', reject); app.server.listen(port, values.host, () => { app.server.removeListener('error', reject); resolve(); }); });
  } catch (error) { await app.close(); throw error; }
  const address = app.server.address() as { port: number };
  process.stdout.write(`Local: http://${values.host === '0.0.0.0' || values.host === '::' ? '127.0.0.1' : values.host === '::1' ? '[::1]' : values.host}:${address.port}\nDataset: ${values.dataset}\nLoading mode: ${loadingMode}\n`);
  for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => { void app.close().catch(e => { console.error(e); process.exitCode = 1; }); });
}
if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href) main().catch(error => { console.error((error as Error).message); process.exitCode = 1; });
