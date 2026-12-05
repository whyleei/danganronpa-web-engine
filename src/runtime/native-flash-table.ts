import type {NativeUiResources} from './native-ui-resource.ts';
/** 077690@077EDB loads FlashTexUV64.BND through B4640. Pointers below
 * remain source-relative; no second copy of the native UI resource owner. */
export class NativeFlashTable {
 readonly source:Uint8Array;readonly view:DataView;
 readonly uvOffset:number;readonly uvCount:number;readonly bindingOffset:number;readonly bindingCount:number;readonly auxiliaryOffset:number;readonly auxiliaryCount:number;
 constructor(source:Uint8Array){this.source=source;this.view=new DataView(source.buffer,source.byteOffset,source.length);this.need(0,72);if(this.view.getUint32(0,true)!==3)throw Error('Native flash table requires three sections');this.uvOffset=this.pointer(24);this.uvCount=this.view.getUint32(32,true);this.bindingOffset=this.pointer(40);this.bindingCount=this.view.getUint32(48,true);this.auxiliaryOffset=this.pointer(56);this.auxiliaryCount=this.view.getUint32(64,true);this.need(this.uvOffset,4*this.uvCount);this.need(this.bindingOffset,24*this.bindingCount);/* Third section layout is not needed by the restored prefix. */}
 private need(at:number,length:number){if(!Number.isSafeInteger(at)||!Number.isSafeInteger(length)||at<0||length<0||at+length>this.source.length)throw Error('Native flash table outside source');}
 private pointer(at:number){this.need(at,8);const p=this.view.getBigUint64(at,true);if(p>BigInt(this.source.length))throw Error('Native flash table pointer outside source');return Number(p);}
 uv(index:number):readonly[number,number]{if(!Number.isInteger(index)||index<0||index>=this.uvCount)throw Error('Native flash UV index outside source');const at=this.uvOffset+4*index;return [this.view.getUint16(at,true),this.view.getUint16(at+2,true)];}
 binding(index:number){if(!Number.isInteger(index)||index<0||index>=this.bindingCount)throw Error('Native flash binding index outside source');const at=this.bindingOffset+24*index,p=this.pointer(at);let name:string|null=null;if(p){let end=p;while(end<this.source.length&&this.source[end])end++;if(end===this.source.length)throw Error('Unterminated native flash binding name');name=new TextDecoder().decode(this.source.subarray(p,end));}return {index,name,target:this.view.getInt16(at+8,true),source:this.view.getInt16(at+10,true),texture:this.view.getInt16(at+12,true)};}
 /** 077690 publishes the third section as 7EC228. */
 textAnchor(index:number){
  if(!Number.isInteger(index)||index<0||index>=this.auxiliaryCount)throw Error('Native flash text anchor outside source');
  const at=this.auxiliaryOffset+24*index,p=this.pointer(at),end=this.source.indexOf(0,p);
  this.need(at,24);
  if(!p||end<0)throw Error('Native flash text anchor name unavailable');
  return {name:new TextDecoder().decode(this.source.subarray(p,end)),rule:this.view.getInt32(at+8,true),
   alignment:this.view.getInt16(at+14,true),width:this.view.getInt32(at+16,true),height:this.view.getInt32(at+20,true)};
 }
}
/** 079B46..079C1E: exactly153 rows, even though the data has484.
 * Negative movie handles and null labels have real native skip semantics.
 * This prefix does not complete079A90's later UV/layout/visibility stages. */
export function bindNativeMainHudTextures<T>(table:NativeFlashTable,ui:NativeUiResources<T>,handles:ArrayLike<number>){if(table.bindingCount<153)throw Error('Native079A90 requires153 flash binding records');let applied=0;for(let i=0;i<153;i++){const row=table.binding(i);if(row.name===null)continue;if(row.target<0||row.source<0||row.target>=handles.length||row.source>=handles.length)throw Error('Native079A90 movie handle array unavailable');const target=handles[row.target],source=handles[row.source];if(!Number.isInteger(target)||!Number.isInteger(source))throw Error('Native079A90 movie handle missing');if(target<0||source<0)continue;const value=ui.get(source).readTextureWord(10*row.texture);if(target>=60)continue;const dest=ui.records[target];if(!dest)continue;dest.texture(row.name,value);applied++;}return applied;}
/** 301998, used by BFEA0/C07B0 and079A90's inlined initial layout. */
export const NATIVE_KOTODAMA_UI_ORDER=Object.freeze([0,3,4,2,6,1,7,5]);
/** 213B30, consumed only AFTER the preceding079A90 root/resource stages. */
export const NATIVE_MAIN_HUD_FILES:readonly(readonly[string,number])[]=[['act_ktdm.pak',28],['act_emergency_ui.pak',28],['act_cmnd.pak',28],['act_get.pak',28],['act_ktdm_num.pak',27],['act_weakshot.pak',28],['act_emergency_action.pak',27]];
