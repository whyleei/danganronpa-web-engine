import type {NativeWorldClock} from './native-world-loop.ts';

type Point=readonly [number,number];
export type NativeTentaclePage=0|1|2;
type Page=NativeTentaclePage;
type AttackStage=0|1|2|4;
type AnchorRow=readonly [x:number,y:number,nearY:number,farY:number,nearPage:Page,farPage:Page];

// 2FD5B0 stores each source point and three destinations. Only columns
// zero and one are selected by the Steam mode's 08AEE0 callback.
const anchors:readonly AnchorRow[]=[
 [60,91,272,272,0,0],[60,272,272,272,0,0],[60,458,272,640,0,1],[60,640,640,640,1,1],
 [60,822,1008,640,2,1],[60,1008,1008,1008,2,2],[60,1189,1008,1008,2,2],[480,1189,1008,1008,2,2],
 [900,1189,1008,1008,2,2],[900,1008,1008,1008,2,2],[900,822,1008,640,2,1],[900,640,640,640,1,1],
 [900,458,272,640,0,1],[900,272,272,272,0,0],[900,91,272,272,0,0],[480,91,272,272,0,0]
];

// 2FD830. Limits use the native inclusive comparison with previous active count.
const difficulty=[
 [9600,0,100,true],[28800,2,100,false],[67200,3,100,false],[76800,1,100,true],[115200,3,100,false]
] as const;

const f=Math.fround;
function length(x:number,y:number){return f(Math.sqrt(f(f(x*x)+f(y*y))));}
function normalized(x:number,y:number):Point{
 const magnitude=length(x,y);
 if(magnitude<0.000001)return [0,0];
 const inverse=f(1/magnitude);
 return [f(x*inverse),f(y*inverse)];
}
function dot(x:number,y:number,u:number,v:number){return f(f(x*u)+f(y*v));}

/** 088630 board-plane contact. 1032D0 returns Euclidean length in XMM0. */
export function nativeTentacleContact(point:Point,start:Point,end:Point,radius:number){
 const [x,y]=point,[sx,sy]=start,[ex,ey]=end;
 const dx=f(x-sx),dy=f(y-sy),[ux,uy]=normalized(dx,dy),[vx,vy]=normalized(f(ex-sx),f(ey-sy));
 const angle=dot(ux,uy,vx,vy);
 let px=x,py=y;
 if(angle!==1&&angle!==-1){
  const distance=length(dx,dy);
  px=f(f(f(angle*vx)*distance)+sx);
  py=f(f(f(vy*angle)*distance)+sy);
  if(length(f(x-px),f(y-py))>radius)return false;
 }
 return dot(f(sx-px),f(sy-py),f(ex-px),f(ey-py))<=0;
}

type Destination={page:Page;axis:Point;origin:Point};
type Attack={
 destinations:readonly [Destination,Destination];destination:0|1;stage:AttackStage;
 extent:number;wobbleTime:number;twistTime:number;contact:0|1|3;length:number;
 animationFrame:0|1|2;animationTime:number;
};
export type NativeTentacleRandom={inclusive(minimum:number,maximum:number):number};

function destination(x:number,y:number,targetY:number,page:Page,width:number):Destination{
 const axis=normalized(480-x,targetY-y),offset=width+Math.trunc(width/2);
 const origin:Point=[Math.trunc(f(x-f(offset*axis[0]))),Math.trunc(f(y-f(offset*axis[1])))];
 return {page,axis,origin};
}

/** The 089E10/08AEE0/088050 attack system uses the session's existing RNG. */
export class NativeTentacleAttacks {
 private readonly arms:Attack[];
 private readonly random:NativeTentacleRandom;
 private readonly width:number;
 private readonly contactRadius:number;
 private active=0;
 private remainingToSpawn:number;
 private spawnRank=0;
 private elapsed=0;
 private difficultyRow=-1;
 private outcome:0|1|2=0;
 private pagePressure:[number,number,number]=[0,0,0];

 constructor(random:NativeTentacleRandom,width:number,height:number){
  this.random=random;
  this.width=width;
  this.contactRadius=f(height*0.5);
  this.remainingToSpawn=32*random.inclusive(10,60);
  this.arms=anchors.map(([x,y,a,b,pageA,pageB],index)=>({
   destinations:[destination(x,y,a,pageA,width),destination(x,y,b,pageB,width)],
   destination:0,stage:0,extent:0,wobbleTime:32*random.inclusive(0,20),twistTime:0,contact:0,
   length:index===7||index===15?f(width*0.75):width,animationFrame:0,animationTime:0
  }));
 }

 /** Damage is consumed immediately per fully extended arm, as in 08AEE0. */
 advance(clock:Readonly<NativeWorldClock>,page:Page,scroll:number,taps:readonly (Point|undefined)[],
  onPressure:(page:Page,delta:number,outcome:0|1|2)=>boolean,onDifficultyAlert:()=>void){
  const delta=clock.integerDelta;
  this.pagePressure=[0,0,0];
  if(!this.outcome){
   this.elapsed=Math.min(115200,this.elapsed+delta);
   let row=difficulty.findIndex(([until])=>this.elapsed<until);
   if(row<0)row=difficulty.length-1;
   if(this.difficultyRow!==row){
    this.difficultyRow=row;
    if(difficulty[row][3])onDifficultyAlert();
   }
   this.remainingToSpawn-=delta;
   if(this.remainingToSpawn<=0){
    this.remainingToSpawn=32*this.random.inclusive(10,60);
    if(difficulty[row][1]>=this.active)this.spawnRank=this.random.inclusive(0,15-this.active)+1;
   }
   this.active=0;
  }
  for(const [index,arm] of this.arms.entries()){
   arm.contact=0;
   const spawn=!arm.stage&&this.spawnRank===1;
   if(!arm.stage&&this.spawnRank>0)this.spawnRank--;
   if(spawn){
    arm.stage=1;
    const selected=this.random.inclusive(0,1) as 0|1;
    const upper=index===2||index===12,lower=index===4||index===10;
    arm.destination=page===0&&upper||page===2&&lower?0:page===2&&upper?1:selected;
    this.active++;
   }else if(arm.stage){
    this.active++;
    if((arm.stage===1&&arm.extent>1920)||arm.stage===2){
     const page=arm.destinations[arm.destination].page;
     this.pagePressure[page]++;
     if(arm.stage===2&&onPressure(page,delta,this.outcome)&&!this.outcome)this.outcome=1;
    }
   }
   if(!arm.stage)continue;
   arm.wobbleTime+=delta;
   if(arm.wobbleTime>=640)arm.wobbleTime-=640;
   arm.twistTime+=8*delta;
   if(arm.twistTime>=5760)arm.twistTime-=5760;
   if(arm.stage===1){
    arm.extent=f(arm.extent+Math.trunc(difficulty[this.difficultyRow][2]*delta/100));
    if(arm.extent>5760){arm.extent=5760;arm.stage=2;}
   }else if(arm.stage===4){
    arm.extent=f(f(arm.extent-delta)-delta);
    if(arm.extent<0){arm.stage=0;arm.extent=0;}
   }
   // The stock 08AEE0 callback does not advance the hold counter read by
   // 087E10. Its live hold ends on hit or outcome; no synthetic expiry is added.
   if(arm.stage===1||arm.stage===2){
    const {start,end}=this.segment(arm);
    for(const tap of taps){
     if(!tap)continue;
     arm.contact=1;
     if(nativeTentacleContact([tap[0],tap[1]+scroll],start,end,this.contactRadius)){
      arm.stage=4;arm.contact=3;break;
     }
    }
   }
  }
  if(!this.outcome&&this.elapsed>=115200){
   this.outcome=2;
   for(const arm of this.arms)arm.stage=4;
  }
  return {outcome:this.outcome,pressure:this.pagePressure,elapsed:this.elapsed,
   contactCue:this.contactCue()};
 }

 /** 089AF0 probes after touch processing and modifies only the first hit. */
 aim(point:Point,fire:boolean){
  for(const arm of this.arms){
   if(arm.stage!==1&&arm.stage!==2)continue;
   if(fire)arm.contact=1;
   const {start,end}=this.segment(arm);
   if(!nativeTentacleContact(point,start,end,this.contactRadius))continue;
   if(fire){arm.contact=3;arm.stage=4;}
   return true;
  }
  return false;
 }

 contactCue(){
  const connections=this.arms.reduce((flags,arm)=>flags|arm.contact,0);
  return connections&2?454:connections&1?1105:null;
 }

 private segment(arm:Attack){
  const {axis:[u,v],origin:[x,y]}=arm.destinations[arm.destination];
  const progress=f(arm.extent/5760),ratio=f(progress*progress);
  const start:Point=[f(x+f(f(arm.length*u)*ratio)),f(y+f(f(arm.length*v)*ratio))];
  const end:Point=[f(start[0]+f(this.width*u)),f(start[1]+f(this.width*v))];
  return {start,end};
 }

 /** 088ED0 advances the texture cycle only on the mode's visible phase 5. */
 advancePresentation(delta:number){
  for(const arm of this.arms){
   if(!arm.stage)continue;
   if(arm.animationTime<256)arm.animationTime+=delta;
   else{
    arm.animationTime=0;
    arm.animationFrame=arm.animationFrame===2?0:arm.animationFrame===1?2:1;
   }
  }
  return this.sample();
 }

 sample(){
  return this.arms.flatMap((arm,index)=>{
   if(!arm.stage)return [];
   const t=f(arm.wobbleTime/640),s=f(f(3-f(t*2))*f(t*t));
   const wobble=f(0.5-f(f(f(1-s)*s)*4));
   const {axis,page}=arm.destinations[arm.destination];
   return [{index,stage:arm.stage,page,axis,animationFrame:arm.animationFrame,
    extent:arm.extent,wobble,twist:arm.twistTime,...this.segment(arm)}];
  });
 }
}
