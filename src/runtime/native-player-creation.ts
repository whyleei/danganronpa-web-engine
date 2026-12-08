import {NativeActorPool,NativePoolActor,type NativeActorModel} from './native-actor-pool.ts';
import type {NativeActorPlacement} from './native-actor-placement.ts';
import type {NativeActorPoolSlot} from './native-world-loop.ts';
import type {NativeGameState} from './native-game-state.ts';
import type {NativeFloorBody} from './native-body-floor.ts';
import {nativePlayerMotionBankIds,requestNativeActorMotion} from './native-player-motion-request.ts';
/** Pointer fields in the 512-byte work become the SAME common actors.
 * Unknown state-entry, motion-bank, camera and chaser consumers are mandatory
 * boundaries. The factory does not publish a player before native024BEA. */
export type NativePlayerCreationBindings={worldFlags:()=>number;initialPosition:()=>readonly[number,number,number];modelVisibility:()=>number;preload:(id:number)=>Promise<void>;work22:()=>number;
 update:NonNullable<NativeActorPoolSlot['update']>;enterState1:(actor:NativePoolActor)=>void|Promise<void>;discardStateEntry?:(actor:NativePoolActor)=>void;motionBanks:(actor:NativePoolActor,bank:number)=>void;camera:(angle?:number)=>void;};
export class NativePlayerCreation<T> {
 readonly pool:NativeActorPool<T>;readonly trace:{stage:string;actor:number;character:number}[]=[];
 private characters:DataView;private bytes:Uint8Array;private bindings:NativePlayerCreationBindings;private placement:NativeActorPlacement;private epoch=0;private closed=false;
 constructor(characters:Uint8Array,pool:NativeActorPool<T>,placement:NativeActorPlacement,bindings:NativePlayerCreationBindings){this.bytes=characters;this.characters=new DataView(characters.buffer,characters.byteOffset,characters.length);this.pool=pool;this.placement=placement;this.bindings=bindings;}
 private row(id:number){const count=this.characters.getUint32(32,true),base=this.characters.getBigUint64(24,true);if(!Number.isInteger(id)||id<0||id>=count||base>BigInt(this.bytes.length)||Number(base)+72*(id+1)>this.bytes.length)throw Error('Native CHARACTER row outside source');return Number(base)+72*id;}
 private live(epoch:number,actor?:NativePoolActor,generation?:number,current:()=>boolean=()=>true){if(this.closed||epoch!==this.epoch||!current()||actor&&(!this.pool.lifecycle.owns(actor)||actor.allocationGeneration!==generation))throw Error('Native player creation cancelled');}
 private stage(stage:string,a:NativePoolActor){this.trace.push({stage,actor:a.poolIndex,character:a.characterId});}
 private visual(a:NativePoolActor){if(!a.model)throw Error('Native player model allocation missing');a.model.dword(248,a.model.u32(248)|0x80000000);if(this.bindings.modelVisibility()>=0)a.model.flags&=~2;}
 private releaseCancelled(a:NativePoolActor,generation:number){if(this.pool.lifecycle.owns(a)&&a.allocationGeneration===generation){this.bindings.discardStateEntry?.(a);this.releaseAttachments(a);this.pool.lifecycle.release(a);}}
 async prepareCharacter(id:number,current:()=>boolean=()=>true){
  const epoch=this.epoch;
  this.live(epoch,undefined,undefined,current);
  await this.bindings.preload(id);
  this.live(epoch,undefined,undefined,current);
 }
 /** 022920 ->024F60, BCB10 placement. This is also the shared character creator. */
 async createCharacter(id:number,current:()=>boolean=()=>true,discardOnFailure=false){
  this.live(this.epoch,undefined,undefined,current);
  if(this.bindings.worldFlags()&0x100000){await this.prepareCharacter(id,current);return null;}
  const build=this.constructCharacter(id,current,discardOnFailure);
  let step=build.next();
  while(!step.done){
   try{await this.pool.resources.model(step.value);}
   catch(error){build.throw(error);throw error;}
   step=build.next();
  }
  return step.value;
 }
 /** Event mode preloads the same parts before the first timed actor callback. */
 createResidentCharacter(id:number){
  const build=this.constructCharacter(id,()=>true,true),step=build.next();
  if(!step.done){const error=Error('Native EV character shadow is not resident: '+step.value);build.throw(error);throw error;}
  return step.value;
 }
 private *constructCharacter(id:number,current:()=>boolean,discardOnFailure:boolean):Generator<number,NativePoolActor|null,void>{
  const epoch=this.epoch;this.live(epoch,undefined,undefined,current);
  const row=this.row(id),r=(o:number)=>this.characters.getInt16(row+o,true),a=this.pool.allocate(r(0),0);
  if(!a)return null;const generation=a.allocationGeneration;try{a.characterId=id;a.stateId=0;this.visual(a);this.stage('022920-body',a);
  yield* this.constructParts(a,id,r,()=>this.live(epoch,a,generation,current));
  this.stage('024F60-attachments',a);this.live(epoch,a,generation,current);if(!a.physics)throw Error('Native player body allocation missing');a.physics.maxDrop=2;this.placement.heading(a,0);this.placement.place(a,this.bindings.initialPosition(),2);this.stage('022920-initial-placement',a);
  if(id===187||id===188||id>=1&&id<=3){if(this.bindings.work22()&8){const m=a.attachments[3]?.model;if(!m)throw Error('Native player hidden accessory missing');m.float(120,0);m.float(124,0);}}
  else if(id===81)for(const part of [a,...a.attachments])if(part?.model)part.model.flags|=0x40; // 022920 → 023B10
  return a;
  }catch(error){if(discardOnFailure||this.closed||this.epoch!==epoch||!current())this.releaseCancelled(a,generation);throw error;}
 }
 private *constructParts(a:NativePoolActor,id:number,r:(offset:number)=>number,checkLive:()=>void):Generator<number,void,void>{
  // 024F60. Shadow cache residency is reused without another texture decode.
  if(r(4)){if(!this.pool.resources.models.has(r(4)))yield r(4);checkLive();a.model!.shadow=this.pool.allocateModel(r(4)) as NativeActorModel|null;}
  for(let slot=0;slot<4;slot++){const modelId=r([6,12,18,20][slot]);if(!modelId)continue;checkLive();const child=this.pool.allocate(modelId,slot===0&&id===81?0:1);a.attachments[slot]=child;if(!child)continue;if(child.model&&a.model){child.model.parent=a.model;child.model.word(224,r([8,14,22,24][slot]));child.model.position.fill(0);}a.workView.setInt16(32+2*slot,r([8,14,22,24][slot]),true);
   if(slot<2){const shadowId=r(slot===0?10:16);if(shadowId){if(!this.pool.resources.models.has(shadowId))yield shadowId;checkLive();child.model!.shadow=this.pool.allocateModel(shadowId) as NativeActorModel|null;}}this.visual(child);
  }
 }
 private motionBank(id:number,r:(offset:number)=>number){const bits=this.bindings.work22();return id>=1&&id<=3?(bits&1?5:bits&2?8:1):r(26);}
 /** 024C10 through 023DE0, 024F60 and 022C80 on the same player slot. */
 replacePlayerForm(actor:NativePoolActor,id:number,bodies:readonly NativeFloorBody[]=[]){
  if(this.pool.lifecycle.players.player!==actor||actor.stateId!==1)
   throw Error('Native 024C10 common player unavailable');
  this.replaceCharacterParts(actor,id,false,bodies);
 }
 /** 024630 and 063900 replace the same first chaser kept by the party. */
 replaceChaserForm(actor:NativePoolActor,id:number,bodies:readonly NativeFloorBody[]=[]){
  if(this.pool.lifecycle.players.chasers[0]!==actor||actor.stateId!==2)
   throw Error('Native 024630 common chaser unavailable');
  this.replaceCharacterParts(actor,id,true,bodies);
  actor.flags|=2;
  const work=actor.workView;
  work.setUint16(116,0,true);work.setUint32(112,work.getUint32(112,true)&~0x2c,true);
  actor.word(38,actor.u16(36));actor.word(36,0);
 }
 private replaceCharacterParts(actor:NativePoolActor,id:number,chaser:boolean,bodies:readonly NativeFloorBody[]){
  if(!actor.model||!actor.physics)throw Error('Native 023DE0 actor parts unavailable');
  const epoch=this.epoch,generation=actor.allocationGeneration,checkLive=()=>this.live(epoch,actor,generation);
  checkLive();
  const row=this.row(id),r=(o:number)=>this.characters.getInt16(row+o,true);
  const bank=chaser&&id>=1&&id<=3?(this.bindings.work22()&1?7:6):this.motionBank(id,r);
  for(const at of [0,4,6,10,12,16,18,20]){
   const modelId=r(at);
   if(modelId&&!((this.pool.resources.models.get(modelId)?.flags??0)&2))
    throw Error('Native 024C10 replacement model not resident: '+modelId);
  }
  for(const motionId of nativePlayerMotionBankIds(this.bytes,bank)){
   if(motionId&&!((this.pool.resources.motions.get(motionId)?.flags??0)&2))
    throw Error('Native 024C10 replacement motion not resident: '+motionId);
  }
  const position=this.placement.playerFormPosition(actor),{heading}=actor.model,surface=actor.model.u32(140),previousBody=actor.physics;
  this.pool.replaceParts(actor,r(0),()=>this.releaseAttachments(actor));
  this.visual(actor);
  const parts=this.constructParts(actor,id,r,checkLive).next();
  if(!parts.done)throw Error('Native 024C10 replacement attachment lost residency: '+parts.value);
  this.placement.heading(actor,heading);
  this.placement.place(actor,position,2,bodies.filter(body=>body!==previousBody&&body!==actor.physics));
  actor.physics!.maxDrop=2;actor.physics!.ignoreMask|=0x0d000000;actor.characterId=id;
  actor.model!.dword(140,surface);
  for(const child of actor.attachments)if(child?.model){child.model.dword(140,surface);child.model.dword(248,child.model.u32(248)|0x1000000);}
  for(const part of [actor,...actor.attachments])if(part?.physics)part.physics.flags|=0x8000;
  this.bindings.motionBanks(actor,bank);
  if(id>=1&&id<=3){
   for(const [bit,slot] of [[2,2],[8,3]])if(this.bindings.work22()&bit){
    const m=actor.attachments[slot]?.model;
    if(!m)throw Error('Native 057880 hidden accessory missing');
    m.float(120,0);m.float(124,0);
   }
   if(!chaser){actor.model!.channels[1]=this.pool.allocateChannel();requestNativeActorMotion(actor,1,1);}
  }
  const work=actor.workView;
  for(const [from,to]of [[40,52],[44,48],[48,60],[52,56],[56,64],[60,76]])work.setUint32(to,this.characters.getUint32(row+from,true),true);
  work.setFloat32(68,heading,true);work.setFloat32(72,heading,true);
  this.stage(chaser?'024630-form-published':'024C10-form-published',actor);
 }
 /** 024A10 awaits actual060180 completion before publishing state1. Normal
  * LIN requests opt into rollback, while direct prefix probes can inspect it. */
 async createPlayer(game:NativeGameState,current:()=>boolean=()=>true,discardOnFailure=false){const epoch=this.epoch;if(game.flags[500>>>5]>>>(500&31)&1)game.nativeBoot.playerModelId=4;const id=game.nativeBoot.playerModelId,a=await this.createCharacter(id,current,discardOnFailure);if(!a)return null;const generation=a.allocationGeneration;try{this.live(epoch,a,generation,current);a.physics!.ignoreMask|=0x0d000000;for(const actor of [a,...a.attachments])if(actor?.physics)actor.physics.flags|=0x8000;a.update=this.bindings.update;this.stage('024A10-before-state1',a);await this.bindings.enterState1(a);this.live(epoch,a,generation,current);a.stateId=1;
  const row=this.row(id),bank=this.motionBank(id,o=>this.characters.getInt16(row+o,true));this.bindings.motionBanks(a,bank);for(const child of a.attachments)if(child?.model)child.model.dword(248,child.model.u32(248)|0x1000000);this.pool.lifecycle.players.player=a;this.bindings.camera(a.model!.heading);this.stage('024A10-published',a);return a;
  }catch(error){if(discardOnFailure||this.closed||this.epoch!==epoch||!current()){
   const owners=this.pool.lifecycle.players;if(owners.player===a)owners.player=null;
   this.releaseCancelled(a,generation);
  }throw error;}
 }
 /** 025280/BC930 shared attachment/shadow destruction. */
 releaseAttachment(actor:NativePoolActor,slot:number){
  const child=actor.attachments[slot];
  if(!child)return;
  if(child.model){
   child.model.parent=null;child.model.word(224,-1);
   if(slot<2&&child.model.shadow){this.pool.releaseModel(child.model.shadow as NativeActorModel<T>);child.model.shadow=null;}
  }
  this.pool.lifecycle.release(child);actor.attachments[slot]=null;
 }
 releaseAttachments(a:NativePoolActor){for(let slot=0;slot<4;slot++)this.releaseAttachment(a,slot);if(a.model?.shadow){this.pool.releaseModel(a.model.shadow as NativeActorModel<T>);a.model.shadow=null;}}
 /** Cancels asynchronous construction. World lifecycle still owns live actors;
  * caller may inspect the blocked prefix before releasing it through the pool. */
 cancel(){this.closed=true;this.epoch++;}
}
