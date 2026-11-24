import path from 'node:path';import {loadConfig,loadIndex,selectAsset,withAsset,atomicJson,sha256} from '../../src/dataset.ts';
import {nativeUiPak,NativeDialogueMovie,decodeNativeUiTexture} from '../../src/runtime/dialogue-window.ts';
import {NATIVE_PLAYER_UI_FILES} from '../../src/runtime/native-player-presentation.ts';
const config=await loadConfig(path.resolve('dataset.local.json')),index=await loadIndex(config,'udg-steam-ko'),report=[];
for(const file of [...NATIVE_PLAYER_UI_FILES.health,NATIVE_PLAYER_UI_FILES.options]){
 // Descriptor load kind28 is language-specific; kind27 uses _flash directly.
 const name='data/_flash/'+(['act_hp_bat.pak','system_option.pak'].includes(file)?'ha/':'')+file,bytes=await withAsset(config,index,selectAsset(index,name),(a,e)=>a.readMember(e,{maxBytes:32*1024*1024})),parts=nativeUiPak(bytes),movie=new NativeDialogueMovie(parts[0]);
 const labels=movie.frames.flatMap((f,i)=>f.label?[{label:f.label,frame:i}]:[]),textures=parts.slice(1).map((b,i)=>{try{const t=decodeNativeUiTexture(b);return {slot:i,width:t.width,height:t.height};}catch(e){return {slot:i,error:(e as Error).message,magic:Buffer.from(b.subarray(0,12)).toString('hex'),bytes:b.length};}});
 const samples=labels.slice(0,3).map(l=>{try{return {...l,quads:movie.sample(l.label).length};}catch(e){return {...l,error:(e as Error).message};}});
 report.push({path:name,sha256:sha256(bytes),frames:movie.frames.length,labels,textures,samples});
}
await atomicJson(path.resolve('cache/verification/player-ui-resources.json'),report);console.log(JSON.stringify(report.map(r=>({path:r.path,frames:r.frames,textures:r.textures,samples:r.samples})),null,2));
