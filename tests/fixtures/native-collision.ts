import type {NativeFloorBody} from '../../src/runtime/native-body-floor.ts';
import type {NativeWorldActor} from '../../src/runtime/native-world-state.ts';
export type FaceFixture={points:readonly (readonly[number,number,number])[];flags?:number;mask?:number;surface?:number;vertexFlag?:number};
export const square=(z:number,x0=0,y0=0,x1=10,y1=10):FaceFixture=>({points:[[x0,y0,z],[x1,y0,z],[x1,y1,z],[x0,y1,z]]});
/** Independently packed source format, not the runtime's derived records. */
export function collisionFixture(faces:FaceFixture[],list=faces.map((_,i)=>i),grid=true){
 const vp=80,vc=faces.length*4,fp=vp+4+vc*16,gp=fp+4+faces.length*44,bytes=new Uint8Array(gp+26+(list.length+1)*2),v=new DataView(bytes.buffer);
 v.setUint32(0,0x394d5350,true);v.setBigUint64(16,BigInt(vp),true);v.setBigUint64(24,BigInt(fp),true);if(grid)v.setBigUint64(48,BigInt(gp),true);
 v.setUint32(vp,vc,true);v.setUint32(fp,faces.length,true);
 faces.forEach((face,i)=>{for(let j=0;j<4;j++){const point=face.points[Math.min(j,face.points.length-1)];point.forEach((n,k)=>v.setFloat32(vp+4+(i*4+j)*16+k*4,n,true));bytes[vp+4+(i*4+j)*16+14]=face.vertexFlag??0;v.setInt32(fp+4+i*44+j*4,i*4+(j===3&&face.points.length===3?2:j),true);}
  v.setUint16(fp+4+i*44+16,face.flags??0x400,true);v.setUint32(fp+4+i*44+28,face.mask??0,true);v.setUint32(fp+4+i*44+32,face.surface??0,true);v.setInt16(fp+4+i*44+36,-1,true);
 });
 v.setFloat32(gp,20,true);v.setInt16(gp+12,1,true);v.setInt16(gp+14,1,true);v.setUint32(gp+16,list.length+1,true);v.setInt16(gp+20,0,true);list.forEach((id,i)=>v.setInt16(gp+22+i*2,id,true));v.setInt16(gp+22+list.length*2,-1,true);
 return bytes;
}
export function floorBody(overrides:Partial<NativeFloorBody>={}):NativeFloorBody{return {flags:1,contactFlags:0,heading:0,halfX:.5,halfY:.5,position:[5,5,0],groundHeight:0,support:null,height:1,below:0,ignoreMask:0,supportMask:0,...overrides};}
export function worldActor(id:number,physics:NativeFloorBody|null=floorBody()):NativeWorldActor{return {id,flags:0,flags8:0,stageFlags:0,physics,model:{flags:0,position:[...(physics?.position??[0,0,0])],groundHeight:0,height:1,scaleZ:1,parent:null}};}
