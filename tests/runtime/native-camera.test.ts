import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {localCpkReader} from '../../tools/local-cpk-reader.ts';
import {decodeLin,decodeLinInstructions} from '../../src/formats/lin.ts';
import {advanceNativeCamera,decodeNativeCameraParameters,interpolateNativeCamera,nativeCameraMatrices,nativeCameraParameterIndex,nativeCameraResetInputs,nativeDegreesToRadians,nativeViewShake,publishNativeCameraFrame,type NativeCameraState,type NativeCameraMatrixInput} from '../../src/runtime/native-camera.ts';
import {advanceNativeScriptShake,executeNativeScriptShake} from '../../src/runtime/native-screen-effects.ts';
import {NativePlayerStartupGlobals,NATIVE_PLAYER_STARTUP_BYTES} from '../../src/runtime/native-player-state.ts';
import {NATIVE_RUNTIME_STORAGE_BYTES} from '../../src/runtime/native-runtime-storage.ts';
import {NativeRandom} from '../../src/runtime/native-random.ts';
import {interpolateDisplayCamera} from '../../src/runtime/presentation-interpolation.ts';
const close=(a:number,b:number,tolerance=1e-5)=>assert.ok(Math.abs(a-b)<tolerance,`${a} != ${b}`);
const pose=()=>new Float32Array([-4,0,0,0,0,0,0,0,1,4]);
function state():NativeCameraState{return {current:pose(),goal:pose(),resolved:pose(),output:pose(),smoothingScale:.4,inertia:0,skipFirstCollision:true,skipSecondCollision:true,resetCount:0,forceReset:false,previousCorrection:0};}
test('PARAMS camera uses the relocated primary array and signed integer scaling',()=>{
 const bytes=new Uint8Array(900),v=new DataView(bytes.buffer);v.setBigUint64(24,96n,true);v.setUint32(32,160,true);
 const raw=[15,400,-30,160,200,-40,60,100];raw.forEach((n,i)=>v.setInt32(96+(120+i)*4,n,true));
 const p=decodeNativeCameraParameters(bytes,nativeCameraParameterIndex(1));
 close(p.lateralOffset,-.3);close(p.heightOffset,1.6);assert.equal(p.distance,4);assert.equal(p.inputSpeed,2);
 assert.equal(nativeCameraParameterIndex(4),134);assert.equal(nativeCameraResetInputs(p,1.5).yaw,1.5);close(nativeCameraResetInputs(p,1.5).pitch,Math.PI/12);
 assert.throws(()=>decodeNativeCameraParameters(bytes,155),/Truncated/);
});
test('021690 wraps across the angle seam and separates zoom/distance interpolation',()=>{
 const a=pose(),b=pose(),out=pose();a[6]=nativeDegreesToRadians(179);b[6]=nativeDegreesToRadians(-179);b[3]=10;b[8]=2;b[9]=10;
 interpolateNativeCamera(out,a,b,.5,.7);close(Math.abs(out[6]),Math.PI);assert.equal(out[3],5);close(out[8],1.7);close(out[9],8.2);
});
test('0224B0 requires both collision effects and preserves the reset-word wrap',()=>{
 const s=state();s.skipFirstCollision=false;s.skipSecondCollision=false;
 assert.throws(()=>advanceNativeCamera(s,1,{}),/021DC0/);
 assert.throws(()=>advanceNativeCamera(s,1,{first:()=>0}),/0217E0/);
 const order:string[]=[];s.forceReset=true;
 advanceNativeCamera(s,1,{first:p=>{order.push('first');p[0]=-2;return .25;},second:p=>{order.push('second');assert.equal(p[9],2);return .25;}});
 assert.deepEqual(order,['first','second']);assert.equal(s.resetCount,65535);assert.equal(s.forceReset,false);assert.equal(s.output[9],2);close(s.inertia,.5*.925);
});
test('collision inertia slows target interpolation while maintaining minimum zoom alpha',()=>{
 const s=state();s.inertia=.9;s.goal[3]=10;
 advanceNativeCamera(s,1,{});
 // Position alpha .4 × max(.3, 1-.9) = .12, not .4 and not .3.
 close(s.current[3],4);close(s.output[3],1.2);close(s.inertia,.9*.925);
});
test('020E10 publishes a normalized direction and native zero-length +Z fallback',()=>{
 const p=pose();p[6]=nativeDegreesToRadians(90);p[7]=nativeDegreesToRadians(30);
 const publication=publishNativeCameraFrame(p);close(publication.direction[0],0);close(publication.direction[1],Math.sqrt(3)/2);close(publication.direction[2],.5);
 p[9]=0;assert.deepEqual(publishNativeCameraFrame(p).direction,[0,0,1]);
});
const matrixInput=():NativeCameraMatrixInput=>({eye:[0,-4,2],target:[0,0,2],yaw:Math.PI/2,pitch:0,roll:0,zoom:1,near:.05,far:64,fov:nativeDegreesToRadians(40),logicalWidth:960,logicalHeight:544,specialUp:false,shakeTicks:0});
function transform(p:readonly number[],m:Float32Array){return Array.from({length:4},(_,c)=>p.reduce((sum,n,r)=>sum+n*m[r*4+c],0));}
test('native Z-up view transforms the eye to zero and original target onto positive LH Z',()=>{
 const input=matrixInput(),m=nativeCameraMatrices(input);const eye=transform([...input.eye,1],m.nativeView),at=transform([...input.target,1],m.nativeView);
 eye.slice(0,3).forEach(n=>close(n,0));close(at[0],0);close(at[1],0);close(at[2],4);
 const above=transform([0,0,3,1],m.nativeView);assert.ok(above[1]>0);
});
test('native projection maps near/far to 0/1; backend adaptation maps to -1/1',()=>{
 const i=matrixInput(),m=nativeCameraMatrices(i);
 for(const [z,expected] of [[i.near,0],[i.far,1]]){const p=transform([0,0,z,1],m.nativeProjection);close(p[2]/p[3],expected);const gl=transform([0,0,z,1],m.webglProjection);close(gl[2]/gl[3],expected*2-1);}
 // Native aspect comes from logical render dimensions, not a browser CSS box.
 close(m.nativeProjection[5]/m.nativeProjection[0],960/544);
 assert.throws(()=>nativeCameraMatrices({...i,shakeTicks:1}),/shake branch/);
});
test('124B80 shake shifts the render eye and target by the same amount and ages only in the simulation sample',()=>{
 const input=matrixInput(),elapsed=Math.PI/128;
 const a=nativeViewShake(elapsed,1,.12,100,100,32),b=nativeViewShake(elapsed,1,.12,36,100,32);
 close(a.z,.12);close(b.z,.0864);assert.equal(a.ticks,68);assert.equal(b.ticks,4);
 const shown=interpolateDisplayCamera({...input,shakeTicks:100,shakeZ:a.z,backgroundShakeZ:a.z},
  {...input,shakeTicks:36,shakeZ:b.z,backgroundShakeZ:b.z},.5);
 const m=nativeCameraMatrices(shown),offset=(a.z+b.z)/2;
 close(shown.backgroundShakeZ!,offset);
 close(transform([...input.eye,1],m.nativeView)[1],-offset);
 close(transform([...input.target,1],m.nativeView)[1],-offset);
 assert.deepEqual(m.adjustedTarget,input.target);
 assert.equal(shown.shakeTicks,36);
 assert.equal(nativeViewShake(elapsed,1,.12,4,100,32).ticks,0);
});
test('7020 runs the 33 original Steam commands through portrait and world shake samples',{skip:!existsSync('dataset.local.json')},async()=>{
 const paths=['e01_069_000','e01_093_000','e02_015_000','e02_087_001','e03_036_000','e04_088_000','e04_095_000',
  'e04_195_000','e05_114_001','e42_000_000','e43_001_000','e53_001_001','e56_001_002','e74_002_004'];
 const reader=await localCpkReader();
 const g=new NativePlayerStartupGlobals(new Uint8Array(NATIVE_RUNTIME_STORAGE_BYTES),new Uint8Array(NATIVE_PLAYER_STARTUP_BYTES),null);
 const rng=NativeRandom.seeded(12),control=NativeRandom.seeded(12);
 const modes=new Set<number>();
 let count=0,persistent=0;
 try{
  for(const path of paths){
   const lin=decodeLin(await reader.bytes('data/_scr/ha/'+path+'.lin'));
   for(const command of decodeLinInstructions(lin)){
    if(command.opcode!==0x7020)continue;
    const [mode,time,strength]=command.operands,radius=(strength&7)*2+2;
    modes.add(mode);count++;
    g.dword(0x802d24,0);g.dword(0x769dcc,127);g.dword(0x769dd0,127);
    assert.deepEqual(executeNativeScriptShake(command,g),{yield:false});
    assert.equal(g.readDword(0x769dc8),radius);
    const advance=()=>{
     advanceNativeScriptShake(g,32,rng);
     const range=Math.min(8,radius),offset=(mode&1)?[control.inclusive(0,2*range)-range,control.inclusive(0,2*range)-range]:[127,127];
     assert.deepEqual([g.readDword(0x769dcc,true),g.readDword(0x769dd0,true)],offset);
     assert.equal(rng.index,control.index);
     assert.equal(g.readDword(0x802d24),mode&2?100:0);
     if(mode&2)close(g.readFloat(0x802d1c),radius/100);
    };
    if(time===0){advanceNativeScriptShake(g,32,rng);assert.equal(g.readByte(0x769dd4),0);assert.equal(rng.index,control.index);}
    else {
     advance();
     if(time===255){persistent++;assert.equal(g.readDword(0x769dc0),time*32);advance();}
     else {
      assert.equal(g.readDword(0x769dc0),32*(time-1));
      const draws=rng.index;
      advanceNativeScriptShake(g,32*(time-1),rng);
      assert.equal(g.readByte(0x769dd4),0);assert.equal(rng.index,draws);
     }
    }
   }
  }
  assert.deepEqual([count,[...modes].sort(),persistent],[33,[0,2,3],9]);
 }finally{await reader.close();}
});
