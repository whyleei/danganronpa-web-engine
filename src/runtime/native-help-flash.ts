import type {NativeUiResource} from './native-ui-resource.ts';

type Binding=readonly [name:string,slot:number,x?:number,y?:number];
const bases:readonly Binding[]=[
 ['i_base_000',0,0,0],['i_base_001',0,0,0],['i_base_002',0,0,0],['i_base_003',0,0,0],['i_base_004',0,0,0],
];
const controls:readonly Binding[]=[
 ...bases,['i_tx_003',1,0,32],['i_tx_002',1,128,0],['i_tx_001',1,0,96],['i_tx_000',1,0,0],
 ['i_bt_circle',2,0,0],['i_bt_l',2,0,150],['i_bt_r',2,64,150],
 ['i_help_tx_004',1,0,64],['i_tx_005',1,0,128],['i_tx_006',1,0,96],['i_bt_stk_r',2,200,50],
];
// A9400's static name/texture/UV rows. The files supply the authored clips.
const bindings:Readonly<Record<number,readonly Binding[]>>={
 1034:[...bases.slice(1,4),['i_tx_003',1,0,32],['i_tx_002',1,0,64],['i_tx_000',1,0,96],
  ['i_bt_r',2,64,150],['i_bt_stk_r',2,200,50],['i_bt_circle',2],['i_tx_001',1,0,0]],
 1035:[['i_01',1,0,0],['i_lr_l1',0,385,129],['i_vita_000',0,0,0],['i_02',2,0,0],['i_lr_r',0,449,129],
  ['i_lr_2',0,385,129],['i_03',3,0,0],['i_00',4,0,0],['alpha_add_red_gamen_000',0,385,0],['alpha_add_key_zyuuzi',0,385,64],['alpha_add_key_bt',0,449,0]],
 1036:[...controls,['i_bt_udlr',2,0,100]],
 1038:[...controls,['i_bt_udlr',2,128,182],['i_ktdm_tx_000',3,0,0]],
 1039:[['i_01',1,0,0],['i_vita_000',0,0,0],['alpha_add_key_bt',0,385,0],['alpha_add_key_bt2',0,385,0],['i_lr_l1',0,385,33]],
 1040:[['i_base_003',0],['i_tx_003',1],['i_bt_circle',2,50,0]],
 1041:[...bases.slice(0,4),['i_tx_006',1,0,96],['i_tx_005',1,0,32],['i_tx_004',1,32,96],['i_tx_003',1,0,64],
  ['i_tx_002',1,128,64],['i_tx_001',1,128,0],['i_tx_000',1,0,0],['i_bt_circle_000',2,0,0],['i_bt_circle_001',2,100,0],
  ['i_bt_circle_002',2,0,0],['i_bt_circle_003',2,50,0],['i_bt_circle_004',2,150,0],['i_bt_l',2,0,150]],
 1042:[['i_yazirusi',1]],1049:[['i_yazirusi',3]],
 1065:[['i_01',1,0,0],['i_vita_000',0,0,0],['i_02',2,0,0],['alpha_add_red_gamen_000',0,385,0],
  ['alpha_add_key_zyuuzi',0,385,64],['alpha_add_key_bt',0,449,0]],
};
const deviceHelp=new Set([1033,1034,1036,1038,1040,1041]);
const buttonClips=['i_bt_l','i_bt_r','i_bt_udlr','i_bt_stk_r','i_bt_circle','i_bt_circle_004','i_bt_circle_003',
 'i_bt_circle_002','i_bt_circle_001','i_bt_circle_000'];
const consoleOnlyClips=['i_lr_l1','i_vita_000','i_lr_r','i_lr_2','alpha_add_red_gamen_000','alpha_add_key_zyuuzi','alpha_add_key_bt','alpha_add_key_bt2'];

/** A8D00 chooses the keyboard PAK before the localized/common path lookup. */
export function nativeScriptHelpFile(id:number,device=0){
 if(id<1033||id>1065||!Number.isInteger(id))return undefined;
 return `help_${String(id-1033).padStart(3,'0')}${id===1041&&device===2?'_ky':''}.pak`;
}

/** A9400 and A86D0 run once on the published slot, before starting a label. */
export function bindNativeHelpFlash(record:NativeUiResource<unknown>,id:number,device:number,buttonUv?:Uint8Array|null){
 for(const [name,index,x,y] of bindings[id]??[]){
  record.texture(name,record.textureSlot(index));
  if(x!==undefined&&y!==undefined)record.uv(name,x,y);
 }
 if(id===1033)record.uv('i_bt_circle',200,0);
 if(id===1034||id===1041){
  if(!buttonUv||buttonUv.byteLength<(id===1034?244:100))throw Error('Native A9400 button UV owner unavailable');
  const uv=new DataView(buttonUv.buffer,buttonUv.byteOffset,buttonUv.byteLength);
  const bind=(name:string,at:number)=>record.uv(name,uv.getUint16(at,true),uv.getUint16(at+2,true));
  if(id===1034){bind('i_bt_circle',64);bind('i_bt_r',240);}
  else{bind('i_bt_circle_004',96);bind('i_bt_circle_001',64);}
 }
 if(!deviceHelp.has(id)||device!==1&&device!==2)return;
 const index=id===1038?device+3:id===1041&&device===2?2:device+2;
 const slot=record.textureSlot(index);
 for(const name of buttonClips)record.texture(name,slot);
 if(device!==2)return;
 if(id!==1034){record.uv('i_bt_l',192,214);record.uv('i_bt_r',192,182);}
 if(id===1036)record.uv('i_bt_udlr',150,100);
 if(id===1041){
  for(const name of ['i_bt_circle_000','i_bt_circle_002'])record.uv(name,192,182);
  record.uv('i_bt_circle_003',144,104);record.uv('i_bt_circle_004',204,104);
 }
}

/** 09C410's per-label Steam/Sony clip selection. */
export function showNativeHelpFlash(record:NativeUiResource<unknown>,id:number,device?:number){
 if(id===1065){
  if(device===undefined)throw Error('Native 09C410 help input device owner unavailable');
  if(device===1||device===2)record.texture('i_01',record.textureSlot(device+2));
 }
 if(id===1035||id===1039||id===1042||id===1049||id===1065)
  for(const name of consoleOnlyClips)record.visibleName(name,false);
}
