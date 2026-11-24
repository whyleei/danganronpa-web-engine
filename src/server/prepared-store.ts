import {randomUUID} from 'node:crypto';
import {copyFile,mkdir,readFile,rename,stat,unlink} from 'node:fs/promises';
import path from 'node:path';
import {setTimeout} from 'node:timers/promises';
import {atomicJson,fileHash,getProfile,selectAsset,sha256,validateIndexShape,type Config,type DatasetIndex} from '../dataset.ts';
import {AssetRepository,RepositoryError} from './repository.ts';
import {converterFor,JobManager,LIMITS,mediaTypes,prepareOptions,type JobView,type PrepareOptions} from './jobs.ts';

type Request = {assetId:string;options:PrepareOptions};
type IndexedAsset = DatasetIndex['assets'][number];
type Artifact = Request & {key:string;converter:string;bytes:number;digest:string;references:string[]};
type Manifest = {
  version:1; index:DatasetIndex; scope:string;
  required:Request[];artifacts:Artifact[];missing:Request[];complete:boolean;
};
const keyFor = ({assetId,options}:Request) => sha256(JSON.stringify({assetId,options}));
const object = (value:unknown):value is Record<string,unknown> => !!value&&typeof value==='object'&&!Array.isArray(value);
function location(config:Config,id:string){
  if(!/^[a-z0-9][a-z0-9_-]{0,79}$/.test(id))throw new Error('Invalid prepared dataset ID');
  return path.resolve(config.cacheRoot,'prepared-v1',id);
}
function filename(directory:string,a:Artifact){return path.join(directory,'objects',a.key+'.'+a.options.format);}
function validateRequest(assets:ReadonlyMap<string,IndexedAsset>,raw:unknown):Request{
  if(!object(raw)||typeof raw.assetId!=='string')throw new Error('Invalid prepared asset request');
  const asset=assets.get(raw.assetId);
  if(!asset)throw new RepositoryError('Unknown assetId',404);
  return {assetId:asset.assetId,options:prepareOptions(raw.options,asset.path,asset.compression)};
}
async function manifestAt(directory:string,id:string):Promise<Manifest>{
  let raw:unknown;
  try{raw=JSON.parse(await readFile(path.join(directory,'manifest.json'),'utf8'));}
  catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT')throw new RepositoryError('Prepared manifest missing; import a plan first',404);throw error;}
  if(!object(raw)||raw.version!==1||typeof raw.scope!=='string'||!raw.scope||
     !Array.isArray(raw.required)||!Array.isArray(raw.artifacts))throw new Error('Invalid prepared manifest');
  const index=raw.index as DatasetIndex;
  if(!index||index.platform!=='steam'||index.datasetId!==id||!Array.isArray(index.archives))throw new Error('Prepared runtime requires a Steam dataset');
  validateIndexShape(index,{id,game:'udg',platform:'steam',textLocale:index.textLocale,voiceLocale:index.voiceLocale,
    archiveEncoding:index.archiveEncoding,duplicatePolicy:index.duplicatePolicy,archives:index.archives.map(a=>a.path),sourceRoot:''});
  const assets=new Map(index.assets.map(asset=>[asset.assetId,asset]));
  const required=raw.required.map(value=>validateRequest(assets,value));
  const requests=new Set(required.map(keyFor));
  if(!required.length||requests.size!==required.length)throw new Error('Invalid prepared request set');
  const artifacts=raw.artifacts.map((value:unknown):Artifact=>{
    const request=validateRequest(assets,value);
    if(!object(value)||typeof value.key!=='string'||!/^[a-f0-9]{64}$/.test(value.key)||
       typeof value.digest!=='string'||!/^[a-f0-9]{64}$/.test(value.digest)||
       typeof value.bytes!=='number'||!Number.isSafeInteger(value.bytes)||value.bytes<0||value.bytes>LIMITS.outputBytes||
       typeof value.converter!=='string'||!Array.isArray(value.references)||
       !value.references.every(id=>typeof id==='string'&&assets.has(id))||
       !requests.has(keyFor(request)))throw new Error('Invalid prepared artifact record');
    return {...request,key:value.key,digest:value.digest,bytes:value.bytes,converter:value.converter,references:value.references};
  });
  if(new Set(artifacts.map(keyFor)).size!==artifacts.length||new Set(artifacts.map(a=>a.key)).size!==artifacts.length)
    throw new Error('Duplicate prepared artifact');
  return manifest(index,raw.scope,required,artifacts);
}
function manifest(index:DatasetIndex,scope:string,required:Request[],artifacts:Artifact[]):Manifest{
  const ready=new Set(artifacts.filter(a=>a.converter===converterFor(a.options.format)).map(keyFor));
  const missing=required.filter(r=>!ready.has(keyFor(r)));
  return {version:1,index,scope,required,artifacts,missing,complete:missing.length===0};
}
async function verifiedFile(directory:string,a:Artifact,verified?:Map<string,string>){
  const file=filename(directory,a), info=await stat(file).catch(error=>{
    if((error as NodeJS.ErrnoException).code==='ENOENT')throw new RepositoryError('Prepared artifact missing',404);
    throw error;
  });
  if(!info.isFile()||info.size!==a.bytes)
    throw new RepositoryError('Prepared artifact integrity check failed');
  const signature=(s:typeof info)=>[s.dev,s.ino,s.size,s.mtimeMs,s.ctimeMs].join(':');
  const stamp=signature(info);
  if(verified?.get(a.key)!==stamp){
    if(await fileHash(file)!==a.digest)throw new RepositoryError('Prepared artifact integrity check failed');
    if(signature(await stat(file))!==stamp)throw new RepositoryError('Prepared artifact changed during validation');
    verified?.set(a.key,stamp);
  }
  return {filename:file,bytes:a.bytes,digest:a.digest,contentType:mediaTypes[a.options.format],mtimeMs:info.mtimeMs,release:()=>{}};
}

/** Same HTTP contract as the source provider, with no archive handles. */
export class PreparedArtifactStore {
  readonly index:DatasetIndex;
  readonly status:{scope:string;complete:boolean;required:number;missing:number};
  private directory:string;
  private assets:ReadonlyMap<string,IndexedAsset>;
  private requests = new Map<string,Artifact>();
  private files = new Map<string,Artifact>();
  private jobs = new Map<string,JobView>();
  private verified = new Map<string,string>();
  private closed=false;
  static async create(config:Config,id:string){
    const directory=location(config,id);
    return new PreparedArtifactStore(directory,await manifestAt(directory,id));
  }
  private constructor(directory:string,state:Manifest){
    this.directory=directory;this.index=state.index;
    this.assets=new Map(this.index.assets.map(asset=>[asset.assetId,asset]));
    this.status={scope:state.scope,complete:state.complete,required:state.required.length,missing:state.missing.length};
    for(const artifact of state.artifacts){
      if(artifact.converter!==converterFor(artifact.options.format))continue;
      this.requests.set(keyFor(artifact),artifact);this.files.set(artifact.key,artifact);
    }
  }
  async validate(){if(this.closed)throw new RepositoryError('Prepared session closed',503);}
  async prepare(assetId:string,input:unknown){
    await this.validate();
    const request=validateRequest(this.assets,{assetId,options:input}), artifact=this.requests.get(keyFor(request));
    if(!artifact)throw new RepositoryError('Asset derivative is absent from the import plan or needs reimport',404);
    await verifiedFile(this.directory,artifact,this.verified);
    const id=randomUUID(),job:JobView={id,state:'ready',url:'/api/files/'+artifact.key};
    this.jobs.set(id,job);
    if(this.jobs.size>LIMITS.jobs)this.jobs.delete(this.jobs.keys().next().value!);
    return job;
  }
  get(id:string){const job=this.jobs.get(id);if(!job)throw new RepositoryError('Unknown job',404);return {...job};}
  async file(key:string){
    await this.validate();
    const artifact=this.files.get(key);
    if(!artifact)throw new RepositoryError('Prepared artifact not found',404);
    return verifiedFile(this.directory,artifact,this.verified);
  }
  async readMember(assetId:string,maxBytes:number){
    await this.validate();
    const artifact=this.requests.get(keyFor({assetId,options:{format:'bin'}}));
    if(!artifact)throw new RepositoryError('Prepared metadata not in import plan',404);
    if(artifact.bytes>maxBytes)throw new RepositoryError('Prepared metadata exceeds byte limit',413);
    return readFile((await verifiedFile(this.directory,artifact,this.verified)).filename);
  }
  async close(){this.closed=true;this.jobs.clear();this.verified.clear();}
}

/** Audit the complete import scope without opening the source installation. */
export async function verifyPreparedAssets(config:Config,id:string){
  const directory=location(config,id),state=await manifestAt(directory,id);
  const byRequest=new Map(state.artifacts.map(a=>[keyFor(a),a]));
  const byAsset=new Map(state.index.assets.map(a=>[a.assetId,a.path]));
  const missing:{path:string;options:PrepareOptions;reason:string}[]=[];
  for(const request of state.required){
    const artifact=byRequest.get(keyFor(request));
    try{
      if(!artifact||artifact.converter!==converterFor(request.options.format))throw new RepositoryError('Artifact missing or converter version changed');
      await verifiedFile(directory,artifact);
    }catch(error){
      if(!(error instanceof RepositoryError))throw error;
      missing.push({path:byAsset.get(request.assetId)!,options:request.options,reason:error.message});
    }
  }
  return {scope:state.scope,fingerprint:state.index.fingerprint,required:state.required.length,complete:missing.length===0,missing};
}

/** Explicit import. JobManager remains the sole source decoder/worker and
 * provides its writer lock. The durable store is outside its eviction set. */
export async function importPreparedAssets(config:Config,id:string,plan:unknown,signal?:AbortSignal){
  if(!object(plan)||typeof plan.scope!=='string'||!plan.scope||!Array.isArray(plan.requests)||!plan.requests.length)
    throw new Error('Import plan requires a scope and a nonempty requests array');
  if(getProfile(config,id).platform!=='steam')throw new Error('Importer requires a Steam dataset');
  const scope=plan.scope;
  const directory=location(config,id),repository=await AssetRepository.create(config,id);
  const jobs=new JobManager(repository,config.cacheRoot);
  try{
    const {index}=repository;
    const required=new Map<string,Request>();
    const references=new Map<string,Set<string>>();
    for(const value of plan.requests){
      if(!object(value)||typeof value.path!=='string')throw new Error('Invalid import request path');
      const asset=selectAsset(index,value.path);
      const request={assetId:asset.assetId,options:prepareOptions(value.options,asset.path,asset.compression)};
      const key=keyFor(request);
      required.set(key,request);
      const links=references.get(key)??new Set([asset.assetId]);
      if(value.references!==undefined){
        if(!Array.isArray(value.references)||!value.references.every(name=>typeof name==='string'))throw new Error('Invalid import reference paths');
        for(const name of value.references)links.add(selectAsset(index,name).assetId);
      }
      references.set(key,links);
    }
    await jobs.init();
    let previous:Manifest|undefined;
    try{previous=await manifestAt(directory,id);}
    catch(error){if(!(error instanceof RepositoryError)||error.status!==404)throw error;}
    const artifacts:Artifact[]=[];
    const recorded=new Map(previous?.index.fingerprint===index.fingerprint?previous.artifacts.map(a=>[keyFor(a),a]):[]);
    await mkdir(path.join(directory,'objects'),{recursive:true});
    for(const [key,request] of required){
      const cached=recorded.get(key);
      if(cached&&cached.converter===converterFor(cached.options.format)){
        try{await verifiedFile(directory,cached);artifacts.push({...cached,references:[...references.get(key)!]});}
        catch(error){if(!(error instanceof RepositoryError))throw error;}
      }
    }
    const requests=[...required.values()];
    const save=async()=>{const current=manifest(index,scope,requests,artifacts);await atomicJson(path.join(directory,'manifest.json'),current);return current;};
    await save();
    let converted=0;
    const ready=new Set(artifacts.map(keyFor));
    for(const request of requests){
      signal?.throwIfAborted();
      if(ready.has(keyFor(request)))continue;
      let job=await jobs.prepare(request.assetId,request.options);
      while(job.state==='queued'||job.state==='running'){
        await setTimeout(25,undefined,{signal});
        job=jobs.get(job.id);
      }
      if(job.state!=='ready'||!job.url)throw new Error(job.error??'Artifact preparation failed');
      const key=job.url.split('/').at(-1)!;
      const source=await jobs.file(key);
      try{
        const record:Artifact={...request,key,converter:converterFor(request.options.format),bytes:source.bytes,
          digest:source.digest,references:[...references.get(keyFor(request))!]};
        const target=filename(directory,record), temporary=target+'.'+randomUUID()+'.tmp';
        try{
          await copyFile(source.filename,temporary);
          if(await fileHash(temporary)!==record.digest)throw new Error('Artifact changed during import');
          await rename(temporary,target);
        }finally{await unlink(temporary).catch(()=>{});}
        artifacts.push(record);converted++;
        await save();
      }finally{source.release();}
    }
    const final=await save();
    return {datasetId:id,fingerprint:index.fingerprint,scope:final.scope,complete:final.complete,
      required:requests.length,reused:ready.size,imported:converted,missing:final.missing.length};
  }finally{try{await jobs.close();}finally{await repository.close();}}
}
