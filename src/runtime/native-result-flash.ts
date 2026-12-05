import type {NativeUiResource} from './native-ui-resource.ts';

const STYLES=['bustup','up','body'] as const;
const TIERS=['bad','better','good','best'] as const;

export type NativeResultFlashLayer='primary'|'portrait'|'background'|'effect';
type ResultFlashRecipe={
 tier:number;
 style:number;
 layers:readonly {file:string;role:NativeResultFlashLayer}[];
};

/** A8FB0, 2FE390 and 2FE3D0. Each result type uses three or four LLFS movies. */
export function nativeResultFlashRecipe(id:number):ResultFlashRecipe{
 const index=id-1002,tier=Math.floor(index/3),style=index%3;
 if(!Number.isInteger(id)||index<0||tier>=TIERS.length)throw Error('Native A8FB0 result Flash ID outside the Steam table');
 const quality=TIERS[tier],name=STYLES[style];
 const layers:ResultFlashRecipe['layers'][number][]=[{role:'primary',file:`result_togami_${name}.pak`}];
 if(style!==1)layers.push({role:'portrait',file:`result_togami_${name}_${quality}.pak`});
 layers.push(
  {role:'background',file:tier===3?'result_togami_bg.pak':`result_togami_bg_${quality}.pak`},
  {role:'effect',file:tier===0?'result_white_ef_bad.pak':tier===3?'result_white_ef.pak':'result_white_ef_better_good.pak'},
 );
 return {tier,style,layers};
}

type AtlasRow=readonly [name:string,x:number,y:number];

/** AA060 reads one row of localized texture indices from 2FEA20 per name. */
const BUSTUP_ATLAS:readonly (readonly [string, readonly number[], number, number])[]=[
 ['i_kuuki_000',[13,-1,-1,-1],0,0],
 ['i_togami_body_a',[4,-1,-1,-1],0,0],
 ['i_togami_face_a',[6,-1,-1,-1],0,0],
 ['i_pisi_000',[11,17,21,25],0,0],
 ['i_pisi_001',[12,18,22,26],0,0],
 ['i_voice_000',[9,15,19,23],245,0],
 ['i_voice_001',[9,15,19,23],0,0],
 ['i_baki',[10,16,20,24],0,0],
 ['i_togami_body_b',[5,-1,-1,-1],0,0],
 ['i_togami_face_b',[6,-1,-1,-1],457,0],
 ['alpha_add_kirari_ef_s_000',[14,-1,-1,-1],128,0],
 ['alpha_add_kirari_ef_s_001',[14,-1,-1,-1],128,0],
 ['alpha_add_kirari_ef_s_002',[14,-1,-1,-1],128,0],
 ['alpha_add_kirari_ef_s_003',[14,-1,-1,-1],128,0],
 ['alpha_add_kirari_ef_s_004',[14,-1,-1,-1],128,0],
 ['alpha_add_kirari_ef_s_005',[14,-1,-1,-1],128,0],
 ['i_togami_mouth_open',[7,-1,-1,-1],0,45],
 ['i_mouse_close',[7,-1,-1,-1],0,0],
 ['i_chihedo_001',[0,-1,-1,-1],0,245],
 ['i_chihedo_000',[0,-1,-1,-1],369,253],
 ['i_bashi_cut_b',[1,-1,-1,-1],0,0],
 ['i_bashi_cut_a',[0,-1,-1,-1],0,0],
];
const BODY_BINDINGS=[
 ['i_togami_000',1],
 ['i_togami_parts_body',0],
 ['p_beta',5],
] as const;

/** AA410 and AA920 select named overlays and their UV within the PAK atlas. */
const PORTRAIT_ATLAS:readonly (readonly (readonly AtlasRow[])[])[]=[
 [
  [['i_rose_right_002',0,0],['i_rose_left_004',184,0],['i_hanabira_l_001',368,0],['i_hanabira_s_000',368,88]],
  [['i_rose_right_000',0,0],['i_rose_right_001',0,0],['i_rose_left_000',184,0],['i_hanabira_l_a_001',368,0],['i_hanabira_s_a000',368,88]],
 ],
 [
  [['i_rose_right_002',0,0],['i_rose_left_000',184,0],['i_rose_left_001',184,0],['i_rose_left_002',184,0],['i_rose_left_004',184,0],['i_hanabira_l_000',368,0],['i_hanabira_l_001',368,0],['i_hanabira_s_000',368,88],['i_hanabira_s_001',368,88]],
  [['i_rose_right_000',0,0],['i_rose_right_001',0,0],['i_rose_right_002',0,0],['i_rose_right_003',0,0],['i_rose_right_005',0,0],['i_rose_right_006',0,0],['i_rose_right_007',0,0],['i_rose_left_000',184,0],['i_rose_left_001',184,0],['i_hanabira_l_b_001',368,0],['i_hanabira_l_a_001',368,0],['i_hanabira_s_a000',368,0],['i_hanabira_s_a001',368,88]],
 ],
 [
  [['i_rose_right_002',0,0],['i_rose_left_000',184,0],['i_rose_left_004',184,0],['i_hanabira_l_001',368,0],['i_hanabira_s_000',368,88]],
  [['i_rose_right_000',0,0],['i_rose_right_001',0,0],['i_rose_right_002',0,0],['i_rose_right_003',0,0],['i_rose_right_004',0,0],['i_rose_left_000',184,0],['i_hanabira_s_b000',368,0],['i_hanabira_l_a_000',368,0],['i_hanabira_s_a000',368,88]],
 ],
 [
  [['i_rose_right_000',0,0],['i_rose_right_001',0,0],['i_rose_right_002',0,0],['i_rose_left_000',169,0],['i_rose_left_001',169,0],['i_rose_left_002',169,0],['i_rose_left_003',169,0],['i_rose_left_004',169,0],['i_hanabira_l_000',337,0],['i_hanabira_l_001',337,0],['i_hanabira_l_002',337,0],['i_hanabira_s_000',337,87],['i_hanabira_s_001',337,87]],
  [['i_rose_right_000',0,0],['i_rose_right_001',0,0],['i_rose_right_002',0,0],['i_rose_right_003',0,0],['i_rose_right_004',0,0],['i_rose_right_005',0,0],['i_rose_right_006',0,0],['i_rose_right_007',0,0],['i_rose_right_008',0,0],['i_rose_left_000',184,0],['i_rose_left_001',184,0],['i_rose_left_002',184,0],['i_rose_left_003',184,0],['i_rose_left_004',184,0],['i_rose_left_005',184,0],['i_hanabira_l_b_000',368,0],['i_hanabira_l_b_002',368,0],['i_hanabira_l_a_000',368,0],['i_hanabira_l_a_001',368,0],['i_hanabira_s_a000',368,87]],
 ],
];
const EFFECT_ATLAS:readonly (readonly AtlasRow[])[]=[
 [['alpha_add_kirari_ef_s_000',128,0],['alpha_add_kirari_ef_ss_000',128,0],['alpha_add_kirari_ef_ss_001',128,0],['alpha_add_kirari_ef_ss_002',128,0],['alpha_add_kirari_ef_ss_003',128,0],['alpha_add_kirari_ef_ss_004',128,0]],
 [['alpha_add_kirari_ef_s_000',128,0],['alpha_add_kirari_ef_s_001',128,0],['alpha_add_kirari_ef_s_002',128,0],['alpha_add_kirari_ef_l_000',0,0],['alpha_add_kirari_ef_ss_000',128,0],['alpha_add_kirari_ef_ss_001',128,0],['alpha_add_kirari_ef_ss_002',128,0],['alpha_add_kirari_ef_ss_003',128,0],['alpha_add_kirari_ef_ss_004',128,0],['alpha_add_kirari_ef_ss_005',128,0],['alpha_add_kirari_ef_ss_006',128,0]],
 [['alpha_add_kirari_ef_s_000',128,0],['alpha_add_kirari_ef_s_001',128,0],['alpha_add_kirari_ef_s_002',128,0],['alpha_add_kirari_ef_s_003',128,0],['alpha_add_kirari_ef_s_004',128,0],['alpha_add_kirari_ef_s_005',128,0],['alpha_add_kirari_ef_s_006',128,0],['alpha_add_kirari_ef_s_007',128,0],['alpha_add_kirari_ef_l_000',0,0],['alpha_add_kirari_ef_l_001',0,0],['alpha_add_kirari_ef_l_002',0,0],['alpha_add_kirari_ef_l_003',0,0],['alpha_add_kirari_ef_l_004',0,0],['alpha_add_kirari_ef_ss_000',128,0],['alpha_add_kirari_ef_ss_001',128,0],['alpha_add_kirari_ef_ss_002',128,0],['alpha_add_kirari_ef_ss_003',128,0],['alpha_add_kirari_ef_ss_004',128,0],['alpha_add_kirari_ef_ss_005',128,0],['alpha_add_kirari_ef_ss_006',128,0],['alpha_add_kirari_ef_ss_007',128,0],['alpha_add_kirari_ef_ss_008',128,0],['alpha_add_kirari_ef_ss_009',128,0],['alpha_add_kirari_ef_ss_010',128,0],['alpha_add_kirari_ef_ss_011',128,0],['alpha_add_kirari_ef_ss_012',128,0],['alpha_add_kirari_ef_ss_013',128,0],['alpha_add_kirari_ef_ss_014',128,0]],
];
const LAYER_ORDER={primary:150,portrait:50,background:0,effect:500} as const;

export function initializeNativeResultFlash<T>(record:NativeUiResource<T>,role:NativeResultFlashLayer,tier:number,style:number,language:number){
 record.order(LAYER_ORDER[role]);
 const texture=(index:number)=>index<record.textureBindings.length/10?record.textureSlot(index):-1;
 const bindAtlas=(rows:readonly AtlasRow[])=>{
  const slot=texture(0);
  for(const [name,x,y] of rows){record.texture(name,slot);record.uv(name,x,y);}
 };
 if(role==='portrait')bindAtlas(PORTRAIT_ATLAS[tier][style===2?1:0]);
 else if(role==='effect'){
  bindAtlas(EFFECT_ATLAS[tier===3?2:tier===0?0:1]);
  record.texture('i_fog_000',texture(1));
 }else if(role==='primary'){
  if(style===0){
   if(language<0||language>3)throw Error('Native AA060 result Flash language outside 0..3');
   for(const [name,indices,x,y] of BUSTUP_ATLAS){
    const index=indices[language]>=0?indices[language]:indices[0];
    record.texture(name,texture(index));record.uv(name,x,y);
   }
  }else if(style===1)record.visibleName('i_shuchu',true);
  else{
   for(const [name,index] of BODY_BINDINGS)record.texture(name,texture(index));
   record.v.setFloat32(140,.5,true);
  }
 }
}

export function nativeResultRoseCutInFile(id:number){
 if(id<1014||id>1017)return undefined;
 return `result_rose_feed${id===1017?'':'_'+TIERS[id-1014]}.pak`;
}

/** AA230 and 2FF390/2FF3E0 bind the same named batches to the two atlas layouts. */
export function initializeNativeResultRoseCutIn<T>(record:NativeUiResource<T>,id:number){
 const best=id===1017,edge=best?368:337,petalY=best?88:87;
 for(const [prefix,count,index,x,y] of [
  ['i_hanabira_l_',13,1,edge,0],
  ['i_hanabira_s_',21,1,edge,petalY],
  ['i_mc_hanabira_s001_',22,1,edge,petalY],
  ['i_rose_left_',16,1,best?184:169,0],
  ['i_rose_l_',16,0,0,0],
  ['i_hanabira_l001_',19,1,edge,0],
 ] as const){
  const slot=record.textureSlot(index);
  for(let i=0;i<count;i++){
   const name=prefix+String(i).padStart(3,'0');
   record.texture(name,slot);record.uv(name,x,y);
  }
 }
 record.texture('i_beta',record.textureSlot(2));record.uv('i_beta',0,0);
 record.order(1000);
}
