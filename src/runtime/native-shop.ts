import type {LinInstruction} from '../formats/lin.ts';
import {startFadeFromColor,startFadeToColor,type FadeState} from './fade.ts';
import type {NativeFlashTable} from './native-flash-table.ts';
import type {NativeGameState,NativeKotodamaReset} from './native-game-state.ts';
import {NativeTaskStack} from './native-task-stack.ts';
import type {NativeUiGeometry,NativeUiResource,NativeUiResources} from './native-ui-resource.ts';
import {NativeLocalizedTextTable} from './scene-data.ts';

export const NATIVE_SHOP_FILES=[['shop_top1.pak',28],['shop_top2.pak',27],['shop_top3.pak',27],['shop_medal.pak',27],['shop_poop.pak',27]] as const;
export const NATIVE_SCISSOR_SHOP_FILES=[['shop_hasami.pak',28],['shop_hasami_navi.pak',28]] as const;
export const NATIVE_KOTODAMA_SHOP_FILES=[['shop_dkdm.pak',28]] as const;
export const NATIVE_SHOP_CUES=[0,2,4,5,16,970,971,972,1033,1034] as const;
const topTextures=[9,9,10,10,4,0,1,3,2,6,6,6,6,5,7,7,7,7,11,12];
const topNames=['i_bt_circle','i_bt_cross','i_navi_tx_001','i_navi_tx_003','i_shop_ksr','i_shop_guide_pl_000','i_shop_guide_pl_001','i_shop_ksk','i_shop_hsm','alpha_add_shop_light_s_anime1_000','alpha_add_shop_light_s_anime1_001','alpha_add_shop_light_s_anime2_000','alpha_add_shop_light_s_anime2_001','alpha_add_shop_light_l','i_shop_table','i_shop_light_mask','p_shop_menu_tx_hsm','p_shop_menu_tx_dcdm','p_shop_sold_tx_dkdm','p_shop_sold_tx_hsm'];
const backgroundNames=['i_beta','i_shop_bg','i_shop_crtn_l_000','i_shop_crtn_l_001','i_shop_crtn_s','p_shop_rope_000','p_shop_rope_001','p_shop_kanban_tx',...Array.from({length:6},(_,i)=>'p_shop_star_anime_00'+i)];
const backgroundUv=[0,293,293,309,309,309,309,309,309];
const backgroundUvNames=[backgroundNames[7],...backgroundNames.slice(5,7),...backgroundNames.slice(8)];
const topUv=[[0,32],[0,96],[0,0],[960,0],[0,190],[256,190]] as const;
const modifierRows=8;
const modifierName=(part:string,row:number)=>'p_shop_dkdm_'+part+'_00'+row;

export type NativeShopInput={confirm:boolean;cancel:boolean;direction:number;up?:boolean;down?:boolean;upHeld?:boolean;downHeld?:boolean;sort?:boolean};
type State='opening'|'quiescing'|'preparing'|'menu'|'submenu'|'closing'|'releasing'|'returning';
type ShopModifier=ReturnType<NativeKotodamaReset['shopModifier']>;
type ShopSubmenu<T>={
 phase:'loading'|'active'|'confirm'|'closing';selected:number;
 records:NativeUiResource<T>[];text?:NativeLocalizedTextTable;
}&({kind:'scissors'}|{kind:'kotodama';catalog:ShopModifier[];scroll:number;sort:number});
type ScissorShop<T>=Extract<ShopSubmenu<T>,{kind:'scissors'}>;
type KotodamaShop<T>=Extract<ShopSubmenu<T>,{kind:'kotodama'}>;
type ShopText={sourceText:string;x:number;y:number;baseRule:number;width:number;height:number;alignment:number;bucket:number};
type PurchaseBindings={
 game:NativeGameState;params:Uint8Array;kotodama:NativeKotodamaReset;readStrings:()=>Promise<Uint8Array>;trophy:(id:number)=>void;
 prepareChoice:()=>Promise<void>;
 openChoice:(prompt:string,options:readonly[string,string]|readonly[],result:(selected:0|1)=>void,capture?:boolean)=>void;
 updateChoice:(delta:number,input:{advance:boolean;choiceDirection:number})=>void;cancelChoice:()=>void;
};
type Bindings={
 enter:()=>()=>void; cue:(id:number)=>void; music:()=>()=>void;
 device:()=>number; buttonUv:(index:0|16|24)=>readonly[number,number]; language:number;
 medals:()=>number; soldOut:()=>readonly[boolean,boolean]; flash:NativeFlashTable;
 fade:FadeState; palette:Uint32Array;purchase:PurchaseBindings;
};

/** 0863A0/F0B40 use task 19. The root keeps pumping this owner while normal
 * world and LIN updates are suspended. F11B0 owns the separate menu branches. */
export class NativeShop<T>{
 private readonly ui:NativeUiResources<T>;
 private readonly b:Bindings;
 private readonly task=new NativeTaskStack(8,null);
 private readonly jobs=new Set<Promise<void>>();
 private records:NativeUiResource<T>[]=[];
 private restore?:()=>void;
 private restoreMusic?:()=>void;
 private failure?:{cause:unknown};
 private active?:State;
 private generation=0;
 private choice:0|1=0;
 private submenu?:ShopSubmenu<T>;
 private parentFade?:FadeState;
 private delta=0;
 private input:NativeShopInput={confirm:false,cancel:false,direction:0};
 constructor(ui:NativeUiResources<T>,bindings:Bindings){this.ui=ui;this.b=bindings;}
 get running(){return this.active!==undefined;}
 get state(){return this.active;}
 get selected(){return this.choice;}
 settled(){return Promise.all([...this.jobs]);}
 execute(command:LinInstruction){
  const p=command.operands;
  if(command.opcode!==0x7030||p[0]||p[1]!==0x48)return;
  this.start(p[2]*256+p[3],false); // AF100 hands off to task 19; AF200 restores HUD after teardown.
  return {yield:true};
 }
 start(shop:number,fromActor:boolean){
  if(this.running)throw Error('Native F1770 shop already active');
  if(shop!==0)throw Error('Native F1770 unsupported shop variant '+shop);
  this.choice=0;
  this.parentFade={...this.b.fade};
  this.active='opening';
  try{
   this.restore=this.b.enter();
   this.b.cue(970);
   this.task.push(phase=>{if(phase===1)this.updateMenu(fromActor);return 0;});
   this.task.push(phase=>{if(phase===1)this.bindWhenReady();return 0;});
   let remaining=160;
   this.task.push(phase=>{
    if(phase===0)this.active='quiescing';
    if(phase===1&&(remaining-=this.delta)<=0){this.task.pop();this.load();}
    return 0;
   });
   if(!(this.b.fade.worldFlags&0x800000))this.task.push(phase=>{
    if(phase===0)startFadeToColor(this.b.fade,30,0,this.b.palette);
    if(phase===1&&!(this.b.fade.worldFlags&0x400000))this.task.pop();
    return 0;
   });
  }catch(error){this.clear();throw error;}
  const generation=this.generation;
  return {
   running:()=>this.generation===generation&&this.running,
   cancel:()=>{if(this.generation===generation&&this.running)this.clear();},
  };
 }
 private load(){
  this.active='preparing';
  const generation=this.generation;
  const job=Promise.allSettled(NATIVE_SHOP_FILES.map(async ([file,kind])=>this.ui.get(await this.ui.load(file,kind)))).then(results=>{
   const records=results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]);
   const failure=results.find(result=>result.status==='rejected');
   if(failure||generation!==this.generation){
    this.release(records);
    if(failure&&generation===this.generation)this.failure={cause:failure.reason};
    return;
   }
   this.records=records;
  });
  this.jobs.add(job);void job.then(()=>this.jobs.delete(job));
 }
 private bindWhenReady(){
  if(!this.records.length)return;
  const [top,,background, ,transition]=this.records;
  const device=this.b.device();
  if(device===1||device===2)top.swapTextures(9,device===1?13:14);
  topNames.forEach((name,i)=>top.texture(name,top.textureSlot(topTextures[i])));
  top.uv(topNames[0],...this.b.buttonUv(24));
  top.uv(topNames[1],...this.b.buttonUv(16));
  ['i_navi_tx_001','i_navi_tx_003','i_shop_table','i_shop_light_mask','p_shop_menu_tx_hsm','p_shop_menu_tx_dcdm']
   .forEach((name,i)=>top.uv(name,topUv[i][0],topUv[i][1]));
  backgroundNames.forEach((name,i)=>{
   const slot=([0,1,2,2,3,4,4,4+this.b.language] as const)[i]??4;
   background.texture(name,background.textureSlot(slot));
  });
  backgroundUvNames.forEach((name,i)=>background.uv(name,backgroundUv[i],0));
  this.records.forEach((record,i)=>{
   record.order([32,28,0,72,0][i]);
   record.seekLabel(i===4?'fl_stop':'fl_in');
  });
  transition.v.setUint32(288,4106,true);
  this.refreshStock();
  this.b.cue(1033);
  this.restoreMusic=this.b.music();
  if(this.b.fade.worldFlags&0x800000)startFadeFromColor(this.b.fade,30,0,this.b.palette);
  this.active='menu';
  this.task.pop();
 }
 private refreshStock(){
  const [weapon,scissors]=this.b.soldOut();
  this.records[0].visibleName('p_shop_sold_tx_dkdm',weapon);
  this.records[0].visibleName('p_shop_sold_tx_hsm',scissors);
 }
 private updateMenu(fromActor:boolean){
  const {direction,confirm,cancel}=this.input,top=this.records[0];
  if(direction){
   const next=direction<0?0:1;
   if(next!==this.choice){this.choice=next;this.b.cue(5);top.seekLabel(next?'fl_sele_hsm':'fl_sele_dcdm');}
   return;
  }
  if(confirm){
   if(this.b.soldOut()[this.choice]){this.b.cue(0);return;}
   this.b.cue(2);
   const transition=this.records[4];
   transition.seekLabel('fl_in');
   this.active='submenu';
   this.task.push(phase=>{
    if(phase===1&&this.stopped(transition)){
     this.task.pop();this.startPurchaseMenu(this.choice?'scissors':'kotodama');
    }
    return 0;
   });
   return;
  }
  if(!cancel)return;
  this.active='closing';this.b.cue(972);this.b.cue(1034);
  startFadeToColor(this.b.fade,30,0,this.b.palette);
  let remaining=160;
  this.task.push(phase=>{
   if(phase===1&&!(this.b.fade.worldFlags&0x400000)){
    if(this.active==='returning'){this.finish();return 0;}
    if(this.active==='closing'){
     this.active='releasing';
     for(const record of this.records.slice(0,4)){record.seekLabel('fl_stop');record.visible(false);}
     this.restoreMusic?.();this.restoreMusic=undefined;
     return 0;
    }
    remaining-=this.delta;
    if(remaining<0){
     this.release(this.records);this.records=[];
     this.restore?.();this.restore=undefined;
     if(fromActor){this.active='returning';startFadeFromColor(this.b.fade,30,0,this.b.palette);}
     else this.finish();
    }
   }
   return 0;
  });
 }
 private stopped(record:NativeUiResource<T>){return !record.bytes[4]||!!record.bytes[6];}
 private startPurchaseMenu(kind:ShopSubmenu<T>['kind']){
  const generation=this.generation,purchase=this.b.purchase;
  const base={phase:'loading' as const,records:[],selected:0};
  const menu:ShopSubmenu<T>=kind==='scissors'?{...base,kind}:{...base,kind,catalog:[],scroll:0,sort:0};
  const files=kind==='scissors'?NATIVE_SCISSOR_SHOP_FILES:NATIVE_KOTODAMA_SHOP_FILES;
  this.submenu=menu;
  const job=Promise.allSettled(files.map(async ([file,kind])=>this.ui.get(await this.ui.load(file,kind)))).then(async results=>{
   const records=results.flatMap(result=>result.status==='fulfilled'?[result.value]:[]);
   const failed=results.find(result=>result.status==='rejected');
   if(generation!==this.generation){this.release(records);return;}
   menu.records=records;
   if(failed)throw failed.reason;
   const [strings]=await Promise.all([purchase.readStrings(),purchase.prepareChoice()]);
   if(generation===this.generation)menu.text=new NativeLocalizedTextTable(strings);
  }).catch(cause=>{if(generation===this.generation)this.failure={cause};});
  this.jobs.add(job);void job.then(()=>this.jobs.delete(job));
  this.task.push(phase=>{if(phase===1)this.updatePurchaseMenu(menu);return 0;});
 }
 private bindScissors(scissors:ScissorShop<T>){
  const [,nav]=scissors.records;
  const device=this.b.device();
  if(device===1||device===2)nav.swapTextures(0,device===1?4:5);
  for(const [name,slot] of [['i_bt_cross',0],['i_bt_circle',0],['i_navi_tx_010',1],['i_navi_tx_003',1],
   ['i_shop_hasami_guide_pl_s',3],['i_shop_hasami_guide_pl_l_000',2],['i_shop_hasami_guide_pl_l_001',2]] as const)
   nav.texture(name,nav.textureSlot(slot));
  nav.uv('i_bt_cross',...this.b.buttonUv(16));
  nav.uv('i_bt_circle',...this.b.buttonUv(24));
  nav.uv('i_navi_tx_010',0,320);nav.uv('i_navi_tx_003',0,96);
  this.refreshScissors(scissors);
 }
 private bindPurchaseMenu(menu:ShopSubmenu<T>){
  if(menu.kind==='scissors')this.bindScissors(menu);
  else this.bindKotodama(menu);
  for(const record of menu.records){
   record.v.setInt32(288,4103,true);record.visible(true);record.seekLabel('fl_in');
  }
  // F11B0 retains the medal record while suspending the three top-menu records.
  for(const record of this.records.slice(0,3)){record.seekLabel('fl_stop');record.visible(false);}
  this.records[4].seekLabel('fl_out');
  menu.phase='active';
 }
 private refreshScissors(scissors:ScissorShop<T>){
  const [list]=scissors.records,{game,params}=this.b.purchase;
  for(let row=0;row<7;row++){
   const {level}=game.scissorUpgrade(params,row),selected=row===scissors.selected;
   list.visibleName('i_shop_hasami_cursor_00'+row,selected);
   list.visibleName('p_max_00'+row,level>=3);
   for(let grade=0;grade<3;grade++){
    const key=(row+1)+'_00'+grade,icon='i_shop_hasami_ico_'+key;
    list.visibleName(icon,grade<level);
    list.visibleName('i_shop_powerup_'+key,grade===level&&selected);
    if(level>=3)list.texture(icon,list.textureSlot(30));
   }
  }
  list.texture('p_shop_hasami_detail',list.textureSlot([3,24,25,26,27,28,29][scissors.selected]));
 }
 private shopString(menu:ShopSubmenu<T>,id:number){
  const text=menu.text!.read(id,this.b.language);
  if(text===null)throw Error('Native shop localized row unavailable: '+id);
  return text;
 }
 private updatePurchaseMenu(menu:ShopSubmenu<T>){
  const transition=this.records[4],purchase=this.b.purchase;
  switch(menu.phase){
   case 'loading':
    if(menu.text)this.bindPurchaseMenu(menu);
    return;
   case 'confirm':
    purchase.updateChoice(this.delta,{advance:this.input.confirm,choiceDirection:this.input.direction});
    return;
   case 'closing':
    if(!this.stopped(transition))return;
    transition.seekLabel('fl_out');
    for(const record of this.records.slice(0,4)){record.visible(true);record.seekLabel('fl_in');}
    this.refreshStock();
    this.release(menu.records);this.submenu=undefined;
    this.task.pop();
    this.active='menu';
    return;
  }
  if(menu.kind==='scissors')this.updateScissors(menu);
  else this.updateKotodama(menu);
 }
 private closePurchaseMenu(menu:ShopSubmenu<T>){
  this.b.cue(4);this.records[4].seekLabel('fl_in');menu.phase='closing';
 }
 private updateScissors(scissors:ScissorShop<T>){
  const {up,down,upHeld,downHeld,confirm,cancel}=this.input,row=scissors.selected;
  let next=row;
  if(down&&row===6)next=0;
  else if((down||downHeld)&&row<6)next=row+1;
  else if((up||upHeld)&&row>0)next=row-1;
  if(next!==row){
   scissors.selected=next;this.refreshScissors(scissors);this.b.cue(5);
   return;
  }
  if(confirm){this.confirmScissors(scissors);return;}
  if(cancel)this.closePurchaseMenu(scissors);
 }
 private confirmScissors(scissors:ScissorShop<T>){
  const {game,params}=this.b.purchase,row=scissors.selected;
  const {level,price}=game.scissorUpgrade(params,row),balance=game.medalBalance;
  if(price===null||price>balance){this.b.cue(0);return;}
  this.b.cue(2);
  const text=(id:number)=>this.shopString(scissors,id);
  const name='#R1#c000#.'+text(298+row),template=text(314);
  const prompt=(template.includes('○')?template.replace(/○○?/g,()=>name):name+template)+balance+text(315)+(balance-price);
  scissors.phase='confirm';
  this.b.purchase.openChoice(prompt,[text(265),text(266)],selected=>{
   if(this.submenu!==scissors)return;
   scissors.phase='active';
   if(selected!==0)return;
   const result=game.buyScissorUpgrade(params,row,level);
   if(!result){this.b.cue(0);return;}
   for(const id of result.trophies)this.b.purchase.trophy(id);
   this.refreshScissors(scissors);this.b.cue(16);this.b.cue(971);
  });
 }
 /** EC950 builds the unowned catalog once. EE250 marks a purchased row in
  * place so the current cursor, sort and scroll survive confirmation. */
 private bindKotodama(menu:KotodamaShop<T>){
  const [list]=menu.records,[top]=this.records,{game,kotodama}=this.b.purchase;
  const owned=new Set(game.ownedKotodamaModifiers());
  menu.catalog=kotodama.availableShopModifiers(game.kotodamaShopChapter()).filter(id=>!owned.has(id))
   .map(id=>kotodama.shopModifier(id,this.b.language));
  for(const [name,slot] of [['i_bt_square',9],['i_bt_cross',9],['i_bt_circle',9],
   ['i_navi_tx_008',10],['i_navi_tx_010',10],['i_navi_tx_003',10]] as const)
   list.texture(name,top.textureSlot(slot));
  for(const [name,slot] of [['i_shop_guide_pl_000',0],['i_shop_guide_pl_001',1],
   ['i_shop_ksr',0],['i_shop_dkdm_bg_tx',7]] as const)list.texture(name,list.textureSlot(slot));
  for(const [name,index] of [['i_bt_square',0],['i_bt_cross',16],['i_bt_circle',24]] as const)
   list.uv(name,...this.b.buttonUv(index));
  for(const [name,y] of [['i_navi_tx_008',256],['i_navi_tx_010',320],['i_navi_tx_003',96]] as const)
   list.uv(name,0,y);
  for(let row=0;row<modifierRows;row++)
   for(const [part,slot] of [['cursor',1],['stmp_rcmd',2],['stmp_new',3],['marker',4],['stmp_tx',6]] as const)
    list.texture(modifierName(part,row),list.textureSlot(slot));
  this.sortKotodama(menu);
 }
 /** ED7C0 exchanges rows in place, including its ordering of tied stats. */
 private sortKotodama(menu:KotodamaShop<T>){
  const {catalog,sort}=menu;
  const field=sort===1?'attack':sort===2?'capacity':'rate';
  const comesAfter=(left:ShopModifier,right:ShopModifier)=>sort?left[field]<right[field]:
   this.b.language===0||this.b.language===3?left.defaultOrder>right.defaultOrder:left.name<right.name;
  for(let i=0;i<catalog.length;i++)for(let j=i+1;j<catalog.length;j++)
   if(comesAfter(catalog[i],catalog[j]))[catalog[i],catalog[j]]=[catalog[j],catalog[i]];
  this.refreshKotodama(menu);
 }
 private refreshKotodama(menu:KotodamaShop<T>){
  const [list]=menu.records,{game}=this.b.purchase;
  const owned=new Set(game.ownedKotodamaModifiers()),chapter=game.kotodamaShopChapter();
  for(let row=0;row<modifierRows;row++){
   const item=menu.catalog[row+menu.scroll],sold=!!item&&owned.has(item.id);
   const newThisChapter=item?.chapter===chapter&&!sold;
   list.visibleName(modifierName('cursor',row),row===menu.selected);
   list.visibleName(modifierName('stmp_new',row),newThisChapter);
   list.visibleName(modifierName('stmp_rcmd',row),newThisChapter&&item.recommended);
   list.visibleName(modifierName('stmp_tx',row),sold);
   list.texture(modifierName('marker',row),list.textureSlot(sold?5:4));
  }
 }
 private updateKotodama(menu:KotodamaShop<T>){
  const {cancel,confirm,sort,up,down,upHeld,downHeld}=this.input;
  if(cancel){this.closePurchaseMenu(menu);return;}
  if(confirm){this.confirmKotodama(menu);return;}
  if(sort){menu.sort=(menu.sort+1)%4;this.sortKotodama(menu);this.b.cue(2);return;}
  const maxScroll=Math.max(0,menu.catalog.length-modifierRows);
  let {selected,scroll}=menu;
  if(up||upHeld){
   if(upHeld&&selected<=1&&scroll>0){selected=1;scroll--;}
   else if(selected>0)selected--;
   else if(up){selected=7;scroll=maxScroll;}
  }else if(down||downHeld){
   if(downHeld&&selected>=6&&scroll<maxScroll){selected=6;scroll++;}
   else if(selected<7)selected++;
   else if(down){selected=0;scroll=0;}
  }
  if(selected!==menu.selected||scroll!==menu.scroll){
   menu.selected=selected;menu.scroll=scroll;this.refreshKotodama(menu);this.b.cue(5);
  }
 }
 private confirmKotodama(menu:KotodamaShop<T>){
  const purchase=this.b.purchase,{game,kotodama}=purchase;
  const item=menu.catalog[menu.selected+menu.scroll],balance=game.medalBalance;
  if(!item||item.price>balance||game.ownedKotodamaModifiers().includes(item.id)){this.b.cue(0);return;}
  const text=(id:number)=>this.shopString(menu,id),name=text(36)+item.name+text(37);
  const message=(id:number)=>this.b.language?text(id).replace(/○○?/g,()=>name):name+text(id);
  menu.phase='confirm';this.b.cue(2);
  purchase.openChoice(message(321)+balance+text(322)+(balance-item.price),[text(265),text(266)],selected=>{
   if(this.submenu!==menu)return;
   menu.phase='active';
   if(selected!==0)return;
   const trophies=game.buyKotodamaModifier(kotodama,item.id,item.price);
   if(trophies===null){this.b.cue(0);return;}
   for(const id of trophies)purchase.trophy(id);
   this.refreshKotodama(menu);
   menu.phase='confirm';this.b.cue(971);
   purchase.openChoice(message(339),[],()=>{
    if(this.submenu!==menu)return;
    menu.phase='active';this.b.cue(16);
   },false);
  },false);
 }
 advance(delta:number,input:()=>NativeShopInput){
  if(!this.running)return;
  if(this.failure){const {cause}=this.failure;this.clear();throw Error('Native F09D0 shop preparation failed',{cause});}
  this.delta=delta;
  if(this.active==='menu'||this.submenu?.phase==='active'||this.submenu?.phase==='confirm')this.input=input();
  try{this.task.pump();}catch(error){this.clear();throw error;}
 }
 text(){
  if(this.active!=='menu'&&this.active!=='submenu')return [];
  const anchor=this.b.flash.textAnchor(63),position=this.records[3].clipPosition(anchor.name);
  const work=position?[{sourceText:String(this.b.medals()),x:Math.trunc(position[0]),y:Math.trunc(position[1]),baseRule:anchor.rule,
   width:anchor.width,height:anchor.height,alignment:anchor.alignment,bucket:4105}]:[];
  const menu=this.submenu;
  if(!menu?.text||menu.phase==='loading')return work;
  if(menu.kind==='kotodama')return work.concat(this.kotodamaText(menu));
  const scissors=menu;
  const [list]=scissors.records,{game,params}=this.b.purchase;
  // F0170 sets the vertical alignment to zero for these text records.
  const add=(name:string,sourceText:string,baseRule:number,width:number,alignment=0)=>{
   const position=list.clipPosition(name);
   if(position)work.push({sourceText,x:Math.trunc(position[0]),y:Math.trunc(position[1]),baseRule,width,height:0,alignment,bucket:4105});
  };
  add('tx_c_cl37_000',this.shopString(scissors,297),37,470);
  const device=this.b.device(),row=scissors.selected;
  add('tx_l_cl38_000',this.shopString(scissors,row?305+row:device===1?312:device===2?313:305),38,630);
  const suffix=this.shopString(scissors,323);
  for(let i=0;i<7;i++){
   const {price}=game.scissorUpgrade(params,i);
   if(price!==null)add('tx_r_cl39_00'+i,price+suffix,39,100,2);
  }
  return work;
 }
 private kotodamaText(menu:KotodamaShop<T>){
  const [list]=menu.records,language=this.b.language,work:ShopText[]=[];
  const add=(index:number,sourceText:string,dx=0,dy=language===0?3:0,width?:number)=>{
   const {name,rule,alignment,width:defaultWidth,height}=this.b.flash.textAnchor(index),position=list.clipPosition(name);
   if(position)work.push({sourceText,x:Math.trunc(position[0])+dx,y:Math.trunc(position[1])+dy,
    baseRule:rule,width:width??defaultWidth,height,alignment,bucket:4105});
  };
  const suffix=this.shopString(menu,323),statOffset=language===0?-20:0,priceOffset=[38,40,0,0][language];
  for(let row=0;row<modifierRows;row++){
   const item=menu.catalog[row+menu.scroll];
   if(!item)break;
   add(92+row,item.name);
   add(100+row,String(item.attack),statOffset);
   add(108+row,String(item.capacity),statOffset);
   add(116+row,String(item.rate),statOffset);
   const price=item.price>=10000?'#i-1#u80#.'+String(item.price).padStart(5):String(item.price).padStart(4);
   add(124+row,price+suffix,priceOffset);
  }
  add(132,(language===3?'#i-2':'')+this.shopString(menu,316+menu.sort),0,language===0?3:0,474);
  return work;
 }
 displayWork(){
  const work:NativeUiGeometry<T>[]=[];
  if(this.active==='menu'||this.active==='submenu'||this.active==='closing'){
   work.push({texture:null,bucket:4100,order:33,positions:[0,0,960,0,0,544,960,544],uvs:[0,0,1,0,0,1,1,1],color:[0,0,0,1]});
  }
  if(this.active==='menu'||this.active==='submenu'||this.active==='closing')for(const record of this.records){
   this.ui.advanceOwnedResource(record.id);
   record.appendQuadWork(work,this.ui.textures);
  }
  if(this.submenu&&this.submenu.phase!=='loading')for(const record of this.submenu.records){
   this.ui.advanceOwnedResource(record.id);
   record.appendQuadWork(work,this.ui.textures);
  }
  return work;
 }
 private release(records:NativeUiResource<T>[]){for(const record of records.reverse())if(this.ui.records[record.id]===record)this.ui.release(record.id);}
 private finish(){
  this.generation++;this.failure=undefined;
  if(this.submenu?.phase==='confirm')this.b.purchase.cancelChoice();
  if(this.submenu)this.release(this.submenu.records);
  this.submenu=undefined;
  this.task.reset();this.release(this.records);this.records=[];this.active=undefined;
  this.restoreMusic?.();this.restoreMusic=undefined;
  this.restore?.();this.restore=undefined;
 }
 clear(){
  if(this.running&&this.parentFade)Object.assign(this.b.fade,this.parentFade);
  this.finish();this.parentFade=undefined;
 }
}
