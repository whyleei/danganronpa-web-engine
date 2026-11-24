/** Native EV8 binary sections, independent of the production reader. */
export function mscriptEvent(rows:{start:number;end:number;script:[number,number,number];gate?:boolean}[]){
 const stride=136,chunk=308,b=Buffer.alloc(chunk+16+stride*rows.length);b.write('EvtMake ver 0.1');b.writeUInt32LE(1,264);b.write('OBJTYP_MSCRIPT',268);b.writeUInt32LE(chunk,300);b.writeUInt32LE(b.length-chunk,304);b.writeUInt32LE(stride,chunk);b.writeUInt32LE(rows.length,chunk+4);b.writeUInt32LE(16,chunk+8);
 rows.forEach((r,i)=>{const at=chunk+16+stride*i,data=at+48;b.writeUInt32LE(0xc0010000,at);b.writeUInt32LE(3,at+20);[80,6,1].forEach((n,j)=>{b.writeUInt32LE([0,80,86][j],at+24+8*j);b.writeUInt32LE(n,at+28+8*j);});b.writeInt32LE(r.start,data);b.writeInt32LE(r.end,data+4);b.writeUInt16LE(7,data+8);b.writeUInt16LE(i+1,data+10);b.write('CAS:'+i,data+16);r.script.forEach((v,j)=>b.writeUInt16LE(v,data+80+j*2));b[data+86]=r.gate?1:0;});return b;
}
/** Independently packed EVCAMPOS sections: common80, curves2480, flags2. */
export function cameraEvent(start:number,end:number){
 const chunk=308,stride=48+2562,b=Buffer.alloc(chunk+16+stride);b.write('EvtMake ver 0.1');b.writeUInt32LE(1,264);b.write('OBJTYP_EVCAMPOS',268);b.writeUInt32LE(chunk,300);b.writeUInt32LE(b.length-chunk,304);
 b.writeUInt32LE(stride,chunk);b.writeUInt32LE(1,chunk+4);b.writeUInt32LE(16,chunk+8);const at=chunk+16,data=at+48;b.writeUInt32LE(0xc0010000,at);b.writeUInt32LE(3,at+20);
 [80,2480,2].forEach((n,j)=>{b.writeUInt32LE([0,80,2560][j],at+24+8*j);b.writeUInt32LE(n,at+28+8*j);});b.writeInt32LE(start,data);b.writeInt32LE(end,data+4);b.write('camera-test',data+16);return b;
}
