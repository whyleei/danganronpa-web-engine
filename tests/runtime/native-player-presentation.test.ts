import test from 'node:test';import assert from 'node:assert/strict';
import {nativePlayerHeldAction,nativePlayerPressedAction,nativeCanOpenPlayerMenu,nativeHealthHudChange,nativeHealthGaugeFrame} from '../../src/runtime/native-player-presentation.ts';
test('05D620/05D680 preserve device2 hold/edge distinctions and world input blocking',()=>{
 const input={deviceMode:2,worldFlags:0,buttons:2,actionMask:32};assert.equal(nativePlayerHeldAction(input),true);assert.equal(nativePlayerPressedAction(input),false);
 assert.equal(nativePlayerPressedAction({...input,buttons:0x20000}),true);assert.equal(nativePlayerPressedAction({...input,buttons:0x20020}),false);
 assert.equal(nativePlayerPressedAction({...input,deviceMode:1,buttons:32<<16}),true);assert.equal(nativePlayerHeldAction({...input,worldFlags:0x800000}),false);
});
test('058770 requires actual native query results and all menu entry gates',()=>{
 const input={playerHasCallback5A120:false,managerPresent:false,managerReady:false,worldFlags:0,deferredPresent:false,deferredReady:false,playerPresent:true,playerSidecarFlags:0,playerFlags:0,gameBusy:false,dialogueState:0,menuReady:true,otherMenuReady:true,systemFlags:0,pressedButtons:4,menuButtonMask:4};
 assert.equal(nativeCanOpenPlayerMenu(input),true);for(const change of [{gameBusy:true},{dialogueState:1},{worldFlags:0x10},{playerFlags:0x10},{managerPresent:true},{playerHasCallback5A120:true},{systemFlags:2}])assert.equal(nativeCanOpenPlayerMenu({...input,...change}),false);
 assert.throws(()=>nativeCanOpenPlayerMenu({...input,menuReady:undefined} as unknown as typeof input),/Missing native/);
});
test('native HP writes exact named hearts/damage/heal symbols and labels',()=>{
 const damage=nativeHealthHudChange(4,3,false,false);assert.deepEqual(damage.at(-1),{op:'label',label:'fl_komaru_hp_dmg'});
 assert.deepEqual(damage.filter(c=>c.op==='visibility'&&c.visible).map(c=>'name'in c?c.name:''),['p_hp_on_000','p_hp_on_001','p_hp_on_002','p_hp_on_003_dmg']);
 assert.equal(nativeHealthHudChange(4,3,true,false).filter(c=>c.op==='label').length,0);
 assert.deepEqual(nativeHealthHudChange(2,3,true,false).at(-1),{op:'label',label:'fl_jeno_hp_heal'});
 assert.deepEqual(nativeHealthHudChange(3,3,false,false).at(-1),{op:'visibility',name:'p_hp_on_005',visible:false});
});
test('CFF50 gauge seeks original frame ranges and does not invent a standalone gauge',()=>{
 const input={query580B0:false,partnerId:0,flag499:false,hp:4,maxHp:6,amount:20,duelHp:50,duelMaxHp:100};
 assert.deepEqual(nativeHealthGaugeFrame(input),{frame:180,amount:20});assert.deepEqual(nativeHealthGaugeFrame({...input,hp:6}),{frame:1,amount:0});
 assert.equal(nativeHealthGaugeFrame({...input,query580B0:true}),null);assert.deepEqual(nativeHealthGaugeFrame({...input,flag499:true}),{frame:751,amount:20});
});
