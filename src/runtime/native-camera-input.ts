import type {NativePlayerStartupGlobals} from './native-player-state.ts';
export type NativeCameraMouse={frame:number;sampledFrame:number;x:number;y:number;width:number;height:number;sensitivity:number;captured:boolean};
/** 115B50 with Web Gamepad axes normalized to the controller's center/range. */
export function nativeCameraStick(x:number,y:number){
 const f=Math.fround,length=f(f(Math.sqrt(f(f(x*x)+f(y*y))))*128);
 return length<60?{angle:0,magnitude:0}:{angle:f(Math.atan2(y,x)),magnitude:Math.min(128,f(f(f(length-60)*128)/68))};
}
/** 115C20. Platform mouse record is supplied by the input owner. Controller
 * types return without changing the existing shared analog fields. A new
 * mouse frame requires the real recenter adapter (116FF0's browser equivalent). */
export class NativeCameraInput{
 readonly mouse:NativeCameraMouse;readonly rawType:()=>number;private g:NativePlayerStartupGlobals;private recenter:((x:number,y:number)=>void)|null;
 constructor(g:NativePlayerStartupGlobals,rawType:()=>number,mouse:NativeCameraMouse,recenter:((x:number,y:number)=>void)|null){this.g=g;this.rawType=rawType;this.mouse=mouse;this.recenter=recenter;}
 poll=()=>{if([1,2,3,5,6,7,8,9].includes(this.rawType()))return;const s=this.mouse;if(s.sampledFrame===s.frame)return;if(!this.recenter)throw Error('Native116FF0 mouse recenter owner unavailable');if(!Number.isInteger(s.frame)||!Number.isInteger(s.sampledFrame)||![s.x,s.y,s.width,s.height,s.sensitivity].every(Number.isFinite)||s.width<=0||s.height<=0||s.sensitivity<0||s.sensitivity>255)throw Error('Native115C20 mouse snapshot invalid');s.sampledFrame=s.frame;const f=Math.fround,x=f(f(s.x-Math.trunc(s.width/2))/10),y=f(-f(f(s.y-Math.trunc(s.height/2))/10)),length=f(Math.sqrt(f(f(y*y)+f(x*x))));this.g.float(0x803524,f(Math.atan2(y,x)));this.g.float(0x803528,f(f(length*128)*f(f(s.sensitivity)/5)));this.recenter(Math.trunc(s.width/2),Math.trunc(s.height/2));if(s.captured)this.g.float(0x803528,0);};
}
