import type {NativePoolActor} from './native-actor-pool.ts';

type BossActionQueue={
 clear:()=>void;
 push:(command:number,argument:number)=>void;
 /** 0087D0 owns the knockback program selected by 0099C0/009D92. */
 react:(damage:number)=>void;
 /** 0099C0 applies the bone-64 impact and asks the common HP owner to post damage. */
 impact:(damage:number,sendDamage:boolean)=>void;
};
const exposed=(action:number)=>action===39||action===83;
const blocksExposure=(action:number)=>action===23||action===25||action===26||action===37||exposed(action);

/** Class 9's distinct armour pools and pending-hit ordering. 00B430 seeds
 * them from ENEMY64; the actor work still owns the current action and HP. */
export class NativeBoss2Combat{
 private readonly actor:NativePoolActor;
 private readonly generation:number;
 private readonly queue:BossActionQueue;
 private readonly firstArmour:number;
 private readonly secondArmour:number;
 private reflected=0;
 private reactionTicks=0;
 private recoveryAction=0;
 private hitLock=false;
 private pendingReaction=0;
 private pendingReflectedDamage:number|null=null;
 private armour:number;
 private guard:number;
 constructor(actor:NativePoolActor,tuning:DataView,queue:BossActionQueue){
  this.actor=actor;this.queue=queue;this.generation=actor.allocationGeneration;
  this.firstArmour=tuning.getInt16(0xd2,true);this.secondArmour=tuning.getInt16(0xd4,true);
  this.armour=this.firstArmour;this.guard=2*this.firstArmour;
 }
 get armourHealth(){return this.armour;}
 get guardHealth(){return this.guard;}
 get exposureTicks(){return this.reactionTicks;}

 /** 02F520/0099A5 are producers. The phase-0 owner reads the mailbox after
  * the ordinary hit pass, so a newly reflected hit applies on the next update. */
 reflect=(mask:number)=>{this.reflected|=mask;};
 reflectionReceiver(actor:NativePoolActor){
  if(actor!==this.actor||actor.allocationGeneration!==this.generation)throw Error('Native 00BAF1 shell receiver actor mismatch');
  return this.reflect;
 }
 /** 009920 owns the direct guard-hit virtual. Its caller has already
  * passed 0371A0's resistance calculation. */
 hitGuard(priority:number,damage:number){
  const action=this.actor.workView.getInt16(190,true);
  if(!priority||this.hitLock||action===25||action===26||action===83)return;
  this.guard=Math.max(0,this.guard-damage);
  if(!this.guard){
   if(action===39)this.hitArmour(priority,damage);
   else this.reflected=1;
  }
 }
 advance(alternateArmour:boolean){
  this.consumeHit();
  const work=this.actor.workView,action=work.getInt16(190,true);
  const reflected=this.reflected&15;
  if(reflected){
   const canExpose=!blocksExposure(action)&&((action!==4&&action!==98)||!!(reflected&4));
   if(canExpose){
    this.queue.clear();this.queue.push(25,139);this.queue.push(39,140);
    this.recoveryAction=39;
    this.reactionTicks=work.getInt16(84,true)>0?420:540;
   }
   if(exposed(action)&&(reflected&4)&&this.pendingReflectedDamage===null)this.pendingReflectedDamage=work.getInt16(214,true);
   this.reflected=0;
  }
  if(exposed(action)){
   this.reflected=0x1000;
   if(!this.pendingReaction){
    this.queue.clear();this.queue.push(this.recoveryAction,140);this.hitLock=false;
   }else if(!this.hitLock){
    this.queue.react(this.pendingReaction);this.queue.push(this.recoveryAction,140);
    this.pendingReaction=0;this.hitLock=true;
   }
   if(this.reactionTicks<=0){
    this.queue.clear();this.queue.push(26,141);this.hitLock=false;
   }
   this.reactionTicks--;
  }
  if(action===26){
   this.armour=alternateArmour?this.firstArmour:this.secondArmour;
   this.guard=2*this.armour;
  }
 }
 private consumeHit(){
  const raw=this.pendingReflectedDamage,work=this.actor.workView;
  if(raw===null||work.getInt16(80,true)<=0||this.actor.stageFlags&1)return;
  this.pendingReflectedDamage=null;
  // 009CCB sends work+214 as the input damage as well as using weapon 2.
  const damage=Math.trunc(Math.imul(raw,work.getInt16(214,true))/100);
  this.hitArmour(10,damage);
 }
 private hitArmour(priority:number,damage:number){
  if(!priority||this.hitLock||this.actor.workView.getInt16(190,true)===83)return;
  this.armour-=damage;
  const broke=this.armour<=0;
  this.queue.impact(damage,!broke);
  if(broke){this.queue.react(damage);this.queue.push(26,141);}
  else this.pendingReaction=damage;
 }
}
