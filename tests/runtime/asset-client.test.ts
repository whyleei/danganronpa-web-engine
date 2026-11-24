import test from 'node:test';import assert from 'node:assert/strict';
// Test the browser client against the HTTP contract, without global mutation.
// @ts-expect-error public ES module has no TypeScript declaration
import {createAssetClient} from '../../public/asset-client.js';
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status});
test('cold-cache asset burst bounds preparation jobs and deduplicates the same member',async()=>{
 let running=0,peak=0,posts=0;const polls=new Map<string,number>();
 const request=async(input:string,options?:RequestInit)=>{const url=new URL(input,'http://assets.test');
  if(url.pathname==='/api/assets'){const path=url.searchParams.get('filter')!;return json({assets:[{path,assetId:path}]});}
  if(options?.method==='POST'){posts++;running++;peak=Math.max(peak,running);assert.ok(running<=8,'server queue must not overflow');const id=url.pathname.split('/')[3];polls.set(id,0);return json({id,state:'queued'});}
  const id=url.pathname.split('/').at(-1)!;const n=polls.get(id)!+1;polls.set(id,n);if(n===1)return json({id,state:'running'});running--;return json({id,state:'ready',url:'/api/files/'+id});
 };
 const client=createAssetClient(new AbortController(),{fetch:request,baseUrl:'http://assets.test/game.html'}),names=Array.from({length:20},(_,n)=>'texture'+n);
 const same=client.assetUrl(names[0],'png'),urls=await Promise.all([same,...names.map(n=>client.assetUrl(n,'png'))]);assert.equal(posts,20);assert.equal(peak,4);assert.equal(running,0);assert.equal(urls[0].href,urls[1].href);
});
test('transient server backpressure retries; permanent errors release the preparation slot',async()=>{
 let attempts=0;const client=createAssetClient(new AbortController(),{baseUrl:'http://assets.test/',fetch:async(input:string)=>{if(String(input).startsWith('/api/assets?')){attempts++;if(attempts===1)return json({},429);return json({assets:[{path:'x',assetId:'x'}]});}return json({state:'ready',url:'/api/files/x'});}});
 assert.equal((await client.assetUrl('x','png')).pathname,'/api/files/x');assert.equal(attempts,2);
 const failure=createAssetClient(new AbortController(),{baseUrl:'http://assets.test/',fetch:async()=>json({},500)});const results=await Promise.allSettled(Array.from({length:12},(_,n)=>failure.assetUrl('x'+n,'png')));assert.ok(results.every(r=>r.status==='rejected'));
});
test('abort cancels backpressure and queued preparations without issuing later requests',async()=>{
 const controller=new AbortController();let requests=0;const client=createAssetClient(controller,{baseUrl:'http://assets.test/',fetch:async()=>{requests++;return json({},429);}});
 const tasks=Array.from({length:12},(_,n)=>client.assetUrl('x'+n,'png'));await new Promise(r=>setTimeout(r,10));controller.abort(new Error('stop'));const results=await Promise.allSettled(tasks);assert.equal(requests,4);assert.ok(results.every(r=>r.status==='rejected'&&(r.reason as Error).message==='stop'));
});

test('large native UI member requires an explicit bounded byte budget and still checks length',async()=>{let arrayReads=0,cancelled=0,declared=40*1024*1024;const client=createAssetClient(new AbortController(),{baseUrl:'http://assets.test/',fetch:async(input:string)=>{if(String(input).startsWith('/api/assets?'))return json({assets:[{path:'ui',assetId:'ui'}]});if(String(input).startsWith('/api/assets/'))return json({state:'ready',url:'/api/files/ui'});return {ok:true,headers:new Headers({'content-length':String(declared)}),body:{cancel:async()=>{cancelled++;}},arrayBuffer:async()=>{arrayReads++;return new ArrayBuffer(1);}};}});await assert.rejects(client.bytes('ui'),/\uD06C\uAE30 \uC81C\uD55C/);assert.equal(cancelled,1);assert.equal(arrayReads,0);await assert.rejects(client.bytes('ui',{maxBytes:64*1024*1024}),/Truncated/);assert.equal(arrayReads,1);await assert.rejects(client.bytes('ui',{maxBytes:65*1024*1024}),/Invalid/);declared=1;assert.deepEqual(await client.bytes('ui'),new Uint8Array(1));});
