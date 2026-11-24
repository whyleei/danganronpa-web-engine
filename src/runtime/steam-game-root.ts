import type {NativeModeQueue} from './native-mode-queue.ts';
import type {NativeWorldClock,NativeWorldLoop} from './native-world-loop.ts';

/** Steam 121B20 publishes one fixed-size sample per game tick. Display
 * scheduling is independent from the units consumed by game subsystems. */
const steamClock:Readonly<NativeWorldClock>=Object.freeze({integerDelta:32,floatingDelta:32,normalizedDelta:1});

type RootBindings={
 sample(clock:NativeWorldClock,frame:number):void;
 canSimulate():boolean;
 beginSimulation(clock:NativeWorldClock):void;
 /** Only for a host command that changes the live world/context in place. */
 completePhase3():boolean;
 completeIo():void;
 prepareView():void;
 preparePresentation(clock:NativeWorldClock):void;
 present(alpha:number):{gpuDraws:number};
};

/** 1225F0. Interruption leaves the last entered stage visible and never
 * counts a complete frame. WorldLoop and ModeQueue keep their own state. */
export class SteamGameRoot {
 tickCount=0;
 frames=0;
 presentations=0;
 gpuDraws=0;
 stage='ready';
 blocked:unknown=null;
 private world:NativeWorldLoop;
 private modes:NativeModeQueue;
 private bindings:RootBindings;
 private ticking=false;
 private continueWorld=false;
 private ready=false;

 constructor(world:NativeWorldLoop,modes:NativeModeQueue,bindings:RootBindings){
  this.world=world;
  this.modes=modes;
  this.bindings=bindings;
 }

 tick(){
  if(this.blocked!==null)throw this.blocked;
  if(this.ticking)throw Error('Steam root cannot reenter');
  this.ticking=true;
  try{
   let activeWorld=false;
   let simulating=true;
   if(!this.continueWorld){
    this.stage='121B20/input';
    this.bindings.sample(steamClock,++this.tickCount);
    simulating=this.bindings.canSimulate();
    if(simulating){
     this.bindings.beginSimulation(steamClock);
     this.stage='002850/queue-actors-phase3';
     this.continueWorld=this.world.updateActors(steamClock);
    }
   }
   if(this.continueWorld){
    this.stage='002850/phase3-command';
    if(!this.bindings.completePhase3())return;
   }
   if(simulating){
    this.stage='0028A0/world-phase4';
    activeWorld=this.continueWorld&&!(this.world.state.flags&0x200000);
    this.continueWorld=false;
    this.world.updateWorld(steamClock);
   }
   this.stage='10D7C0/io';
   this.bindings.completeIo();
   this.stage='124B80/view';
   this.bindings.prepareView();
   this.stage='002B70/phase5';
   const phase5=this.modes.dispatchPhase(5);
   if(phase5)throw Error('Steam root phase 5 requires a synchronous submission boundary');
   this.bindings.preparePresentation(steamClock);
   if(activeWorld)this.frames++;
   this.ready=true;
   this.stage='prepared';
  }catch(error){
   this.blocked=error??Error('Steam root failed');
   throw this.blocked;
  }finally{this.ticking=false;}
 }

 /** rAF draws the last committed scene. It does not visit any game phase. */
 render(alpha:number){
  if(this.blocked!==null)throw this.blocked;
  if(!this.ready)return;
  if(this.ticking)throw Error('Cannot render an uncommitted Steam tick');
  try{
   const receipt=this.bindings.present(this.continueWorld?1:alpha);
   if(!Number.isSafeInteger(receipt.gpuDraws)||receipt.gpuDraws<0)throw Error('Invalid Steam renderer receipt');
   this.gpuDraws+=receipt.gpuDraws;
   this.presentations++;
  }catch(error){
   this.stage='121D70/present';
   this.blocked=error??Error('Steam render failed');
   throw this.blocked;
  }
 }
}
