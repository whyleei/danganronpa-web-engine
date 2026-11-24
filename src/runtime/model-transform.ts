/** Steam 10F4A0: row-vector affine product; translation at 12..14.
 * The same bytes uploaded column-major to GLSL act on column vectors.
 */
const f = Math.fround;
function overlaps(a:Float32Array,b:Float32Array){return a.buffer===b.buffer&&a.byteOffset<b.byteOffset+b.byteLength&&b.byteOffset<a.byteOffset+a.byteLength;}
export function identityMatrix(): Float32Array {
  return new Float32Array([1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1]);
}
export function requireMatrix(m: Float32Array): void {
  if (!(m instanceof Float32Array) || m.length !== 16 || m.some(n => !Number.isFinite(n))) throw new Error('Invalid model matrix');
}
export function multiplyAffine(left: Float32Array, right: Float32Array, out: Float32Array = new Float32Array(16)): Float32Array {
  requireMatrix(left); requireMatrix(right);
  if (left[3] || left[7] || left[11] || left[15] !== 1 || right[3] || right[7] || right[11] || right[15] !== 1) throw new Error('Expected affine matrices');
  requireMatrix(out);
  // Aliasing is supported in the port with a temporary result.
  const result = overlaps(out,left)||overlaps(out,right) ? new Float32Array(16) : out;
  for (let row=0; row<4; row++) for(let col=0; col<3; col++) {
    const i=row*4;
    // Preserve the native scalar float32 evaluation order (column 1/2 add y first).
    const x=f(left[i]*right[col]), y=f(left[i+1]*right[4+col]);
    result[i+col]=f(f(f(col===0?f(x+y):f(y+x))+f(left[i+2]*right[8+col]))+f(left[i+3]*right[12+col]));
  }
  result[3]=result[7]=result[11]=0;result[15]=1;if(result!==out)out.set(result);return out;
}
/** Steam 10EEF0: scale XY/Z, negative Euler angles; order switch selects XYZ/ZXY. */
export function nativeModelMatrix(scaleXY:number, scaleZ:number, rx:number, ry:number, rz:number, x:number, y:number, z:number, xyzOrder=true):Float32Array {
  return nativeModelMatrixInto(new Float32Array(16),scaleXY,scaleZ,rx,ry,rz,x,y,z,xyzOrder);
}
// Scratch is private to this synchronous arithmetic function; neither callbacks
// nor returned matrices can retain it. Float32 operation order is unchanged.
const modelScale=identityMatrix(),modelX=identityMatrix(),modelY=identityMatrix(),modelZ=identityMatrix(),modelTranslation=identityMatrix(),modelA=identityMatrix(),modelB=identityMatrix();
export function nativeModelMatrixInto(out:Float32Array,scaleXY:number, scaleZ:number, rx:number, ry:number, rz:number, x:number, y:number, z:number, xyzOrder=true):Float32Array {
  if (![scaleXY,scaleZ,rx,ry,rz,x,y,z].every(Number.isFinite)) throw new Error('Invalid model transform');
  const s=modelScale;s[0]=s[5]=f(scaleXY);s[10]=f(scaleZ);
  const mx=modelX,my=modelY,mz=modelZ;
  const cx=f(Math.cos(-f(rx))),sx=f(Math.sin(-f(rx))),cy=f(Math.cos(-f(ry))),sy=f(Math.sin(-f(ry))),cz=f(Math.cos(-f(rz))),sz=f(Math.sin(-f(rz)));
  mx[5]=mx[10]=cx;mx[9]=sx;mx[6]=-sx;
  my[0]=my[10]=cy;my[2]=sy;my[8]=-sy;
  mz[0]=mz[5]=cz;mz[4]=sz;mz[1]=-sz;
  if(xyzOrder){multiplyAffine(s,mx,modelA);multiplyAffine(modelA,my,modelB);multiplyAffine(modelB,mz,modelA);}
  else{multiplyAffine(s,mz,modelA);multiplyAffine(modelA,mx,modelB);multiplyAffine(modelB,my,modelA);}
  const t=modelTranslation;t[12]=f(x);t[13]=f(y);t[14]=f(z);return multiplyAffine(modelA,t,out);
}
/** Steam 107FE0: map model nodes to the linked 208-byte pose pool.
 * A missing/terminated chain uses the final reserved record, never bone zero.
 */
export function selectPoseRecords(first:number,nodeCount:number,next:Int16Array,pool:Float32Array):Uint32Array {
  if (!Number.isInteger(first)||first < -32768||first>32767||!Number.isInteger(nodeCount)||nodeCount<0||nodeCount>255||pool.length%52||!pool.length||next.length!==pool.length/52)throw new Error('Invalid pose pool');
  const count=next.length, fallback=count-1,result=new Uint32Array(nodeCount);result.fill(fallback);
  let cursor=first;
  for(let i=0;i<nodeCount&&cursor>=0&&cursor!==0x7fff;i++) {
    if(cursor>=count)throw new Error('Pose chain outside pool');result[i]=cursor;cursor=next[cursor];
  }
  return result;
}
