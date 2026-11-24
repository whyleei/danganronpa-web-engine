/** Confirmed player input/UI gates. Values are native globals, not browser key
 * guesses. Full player state dispatch, aim camera/raycast and menu owners must
 * still execute their own recovered functions. */
export type NativePlayerInput={deviceMode:number;worldFlags:number;buttons:number;actionMask:number};
function validate(i:NativePlayerInput){for(const [key,value]of Object.entries(i))if(!Number.isInteger(value)||value<0||value>0xffffffff)throw new Error('Explicit native player input required: '+key);}
/** 05D620, held-input query, with device-mode2's additional lowbit2 path. */
export function nativePlayerHeldAction(i:NativePlayerInput){validate(i);if(i.worldFlags&0x18800000)return false;if(i.deviceMode===2&&(i.buttons&2))return true;return !!((i.buttons&65535)&(i.actionMask&65535));}
/** 05D680. device-mode2 checks a specific pressed/released combination. */
export function nativePlayerPressedAction(i:NativePlayerInput){validate(i);if(i.worldFlags&0x18800000)return false;const held=i.buttons&65535,pressed=i.buttons>>>16,mask=i.actionMask&65535;
 if(i.deviceMode!==2)return !!(pressed&mask);
 if(i.buttons&0x20000)return !(held&mask);
 if(!(pressed&mask))return false;
 return !(i.buttons&2);
}
/** 058770 menu-entry gate. Callee results are actual queried values and must
 * never be filled with true merely to open a fabricated browser settings UI. */
export function nativeCanOpenPlayerMenu(i:{playerHasCallback5A120:boolean;managerPresent:boolean;managerReady:boolean;worldFlags:number;deferredPresent:boolean;deferredReady:boolean;playerPresent:boolean;playerSidecarFlags:number;playerFlags:number;gameBusy:boolean;dialogueState:number;menuReady:boolean;otherMenuReady:boolean;systemFlags:number;pressedButtons:number;menuButtonMask:number}){
 for(const key of ['playerHasCallback5A120','managerPresent','managerReady','deferredPresent','deferredReady','playerPresent','gameBusy','menuReady','otherMenuReady'] as const)if(typeof i[key]!=='boolean')throw new Error('Missing native menu query: '+key);
 for(const key of ['worldFlags','playerSidecarFlags','playerFlags','dialogueState','systemFlags','pressedButtons','menuButtonMask'] as const)if(!Number.isInteger(i[key]))throw new Error('Missing native menu state: '+key);
 if(i.playerPresent&&i.playerHasCallback5A120)return false;if(i.managerPresent&&!i.managerReady)return false;if(i.worldFlags&0x10)return false;if(i.deferredPresent&&!i.deferredReady)return false;
 if(i.playerPresent&&((i.playerSidecarFlags&0x20)||(i.playerFlags&0x10)))return false;
 return !i.gameBusy&&!(i.worldFlags&0x18800000)&&i.dialogueState!==1&&i.menuReady&&i.otherMenuReady&&!(i.systemFlags&2)&&!!(i.pressedButtons&i.menuButtonMask&65535);
}
/** CF840 only: confirmed HUD visibility change for native movie slots and
 * named children. HP values/heart counts come from the HUD owner separately. */
export function nativeHealthHudVisibility(input:{initialized:boolean;flag499:boolean;visible:boolean},apply:(visible:boolean)=>void){if(input.initialized&&!input.flag499)apply(input.visible);}
export const NATIVE_PLAYER_UI_FILES={health:['act_hp_bat.pak','act_hp.pak','act_bat_gauge.pak','act_bat_gauge_red.pak','act_bat_pl.pak'],options:'system_option.pak'} as const;

export type NativeHudCommand={op:'visibility';name:string;visible:boolean}|{op:'label';label:string};
/** D0490. Return exact named-symbol writes and native packet label changes.
 * Health is the actual game value; this function never initializes full HP. */
export function nativeHealthHudChange(previousHp:number,hp:number,nativeA2:boolean,flag499:boolean):NativeHudCommand[]{
 if(!Number.isInteger(previousHp)||!Number.isInteger(hp)||typeof nativeA2!=='boolean'||typeof flag499!=='boolean')throw new Error('Explicit native health HUD state required');
 const commands:NativeHudCommand[]=[],name=(prefix:string,index:number)=>prefix+String(index).padStart(3,'0'),show=(prefix:string,index:number,visible:boolean)=>commands.push({op:'visibility',name:name(prefix,index),visible});
 for(let i=0;i<6;i++)show('p_hp_on_',i,i+1<=hp);
 if(previousHp<hp){for(let i=0;i<6;i++){for(const prefix of ['p_hp_flash_','p_hp_kira_0_','p_hp_kira_1_','p_hp_kira_2_'])show(prefix,i,i+1===hp);}commands.push({op:'label',label:nativeA2?'fl_jeno_hp_heal':flag499?'fl_vs_hp_heal':'fl_komaru_hp_heal'});}
 else if(previousHp>hp){for(let i=0;i<6;i++)commands.push({op:'visibility',name:name('p_hp_on_',i)+'_dmg',visible:i+1===previousHp});if(!nativeA2)commands.push({op:'label',label:flag499?'fl_vs_hp_dmg':'fl_komaru_hp_dmg'});}
 return commands;
}
/** CFF50. A gauge movie seek, not a fabricated HTML progress bar. */
export function nativeHealthGaugeFrame(i:{query580B0:boolean;partnerId:number;flag499:boolean;hp:number;maxHp:number;amount:number;duelHp:number;duelMaxHp:number}){
 if(i.query580B0&&!i.partnerId&&!i.flag499)return null;
 if(i.flag499){if(!Number.isFinite(i.duelHp)||!Number.isFinite(i.duelMaxHp)||i.duelMaxHp===0)throw new Error('Native duel gauge requires finite nonzero maximum');const f=Math.fround;return {frame:Math.max(601,Math.min(900,Math.trunc(f(f(i.duelMaxHp-i.duelHp)*f(300/i.duelMaxHp)))+601)),amount:i.amount};}
 if(![i.hp,i.maxHp,i.amount].every(Number.isInteger))throw new Error('Explicit native gauge health required');const amount=i.hp>=i.maxHp?0:i.amount;return {frame:Math.max(1,100*(6-i.hp)-amount),amount};
}
