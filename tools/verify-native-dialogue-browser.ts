/** Owned browser QA fixture, not a product scene or a native game boot. */
import {createServer} from 'node:http';import {readFile} from 'node:fs/promises';
const routes=new Map([['/native-dialogue-view.js','public/native-dialogue-view.js'],['/asset-client.js','public/asset-client.js'],['/runtime/dialogue-window.js','dist/web/runtime/dialogue-window.js'],['/runtime/dialogue-host.js','dist/web/runtime/dialogue-host.js'],['/runtime/lin-machine.js','dist/web/runtime/lin-machine.js'],['/runtime/boot-state.js','dist/web/runtime/boot-state.js'],['/formats/lin.js','dist/web/formats/lin.js']]);
routes.set('/runtime/native-script-globals.js','dist/web/runtime/native-script-globals.js');
routes.set('/runtime/native-lin-scan.js','dist/web/runtime/native-lin-scan.js');
const script=`import {NativeDialogueView,NativeDialoguePresentation} from '/native-dialogue-view.js';import {createAssetClient}from'/asset-client.js';import{decodeLin,decodeLinInstructions}from'/formats/lin.js';import{DialogueHost}from'/runtime/dialogue-host.js';import{LinMachine}from'/runtime/lin-machine.js';
const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d'),controller=new AbortController(),client=createAssetClient(controller);
try{const view=await NativeDialogueView.load(ctx,client),file=decodeLin(await client.bytes('data/_scr/ha/e00_005_000.lin')),instructions=decodeLinInstructions(file),presentation=new NativeDialoguePresentation(view),host=new DialogueHost(presentation.hostOptions()),vm=new LinMachine(file,{work:new Int32Array(48),flags:new Uint32Array(64),host,scriptHost:true});
// Owned UI replay of selected REAL LIN commands, not execution of their
// enclosing scene/world script or a native game boot. No synthetic LIN text.
const open=instructions.find(c=>c.opcode===0x7019&&c.operands[0]===1),close=instructions.find(c=>c.opcode===0x7019&&c.operands[0]===0),line=instructions.find(c=>c.opcode===0x7001&&/[가-힣]/.test(file.texts[c.operands[0]*256+c.operands[1]]??''));
const speaker=instructions.filter(c=>c.opcode===0x7015&&c.offset<line?.offset&&c.operands[0]!==72).at(-1);if(!open||!close||!line||!speaker)throw new Error('Native LIN UI replay commands missing');
const pump=n=>{for(let i=0;i<n;i++){presentation.updateUiFrame();host.update(32);}},draw=()=>{ctx.fillStyle='#15151a';ctx.fillRect(0,0,960,544);presentation.draw(host,{window:0,name:0,indicator:0,speakerAlternate:false});};
const reopen=()=>{host.execute(open,vm);pump(20);host.execute(speaker,vm);host.execute(line,vm);for(let i=0;i<1000&&host.revealing;i++)pump(1);draw();if(!host.text||!presentation.window.ready())throw new Error('Native UI replay did not reach stopped window');};
reopen();canvas.dataset.text=host.text;canvas.dataset.sourcePc=String(line.offset);canvas.dataset.ready='true';
document.querySelector('button').addEventListener('click',()=>{try{host.execute(close,vm);pump(40);draw();reopen();canvas.dataset.reopened='true';canvas.dataset.windowFrame=String(presentation.window.frame);canvas.dataset.nameFrame=String(presentation.name.frame);}catch(e){canvas.dataset.error=e.message;console.error(e);}});
addEventListener('pagehide',()=>{view.dispose();controller.abort();});}catch(e){canvas.dataset.error=e.message;console.error(e);}`;
const server=createServer(async(req,res)=>{try{
 const url=new URL(req.url??'/', 'http://127.0.0.1:4190');
 if(url.pathname.startsWith('/api/')){const chunks:Buffer[]=[];for await(const chunk of req)chunks.push(Buffer.from(chunk));const response=await fetch('http://127.0.0.1:4174'+url.pathname+url.search,{method:req.method,headers:req.headers['content-type']?{'Content-Type':req.headers['content-type']}:undefined,body:chunks.length?Buffer.concat(chunks):undefined});const b=Buffer.from(await response.arrayBuffer());res.writeHead(response.status,{'Content-Type':response.headers.get('content-type')??'application/octet-stream','Content-Length':b.length});res.end(b);return;}
 if(url.pathname==='/'){res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'});res.end('<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>body{margin:0;background:#15151a}canvas{display:block;width:960px;height:544px}</style><canvas width="960" height="544"></canvas><button>검증: 닫기 후 같은 화자로 다시 열기</button><script type="module" src="/verify.js"></script>');return;}
 if(url.pathname==='/verify.js'){res.writeHead(200,{'Content-Type':'text/javascript'});res.end(script);return;}
 const file=routes.get(url.pathname);if(!file){res.writeHead(404);res.end();return;}res.writeHead(200,{'Content-Type':'text/javascript'});res.end(await readFile(file));
 }catch(e){res.writeHead(500);res.end((e as Error).message);}});
server.listen(4190,'127.0.0.1',()=>console.log('Owned native UI QA fixture http://127.0.0.1:4190'));
