/** Model preparation order recovered from Steam 002B70.
 * Flags belong to native model owners (+32); callbacks perform pose/packet work.
 * This is not the gameplay mode dispatcher.
 */
export type ModelOwner = { id:number; flags:number; parent?:number; prepare:()=>void };
export type ModelPass = { prepared:number[]; unresolved:number[] };
export class ModelPipeline {
  private owners = new Map<number,ModelOwner>();
  private ordered:ModelOwner[]=[];private indices=new Map<number,number>();private structureDirty=false;
  private scratch={completed:new Uint8Array(0),deferred:[] as number[]};private preparing=0;
  add(owner:ModelOwner):void {
    if(!Number.isSafeInteger(owner.id)||this.owners.has(owner.id)||!Number.isInteger(owner.flags)||owner.flags<0||owner.flags>65535)throw new Error('Invalid model owner');
    this.owners.set(owner.id,owner);this.structureDirty=true;
  }
  remove(id:number):void { if(this.owners.delete(id))this.structureDirty=true; }
  prepare(mainFlags:number):ModelPass {
    return this.prepareInto(mainFlags,{prepared:[],unresolved:[]});
  }
  /** Retains native traversal/ten-sweep ordering while reusing caller-owned
   * result arrays. Compatibility prepare() still returns an independent pass. */
  prepareInto(mainFlags:number,result:ModelPass):ModelPass {
    if(result.prepared===result.unresolved)throw new Error('Aliased model pass arrays');result.prepared.length=0;result.unresolved.length=0;
    if(mainFlags&0x210000)return result;
    if(this.structureDirty){this.ordered=[...this.owners.values()];this.indices=new Map(this.ordered.map((o,i)=>[o.id,i]));this.structureDirty=false;}
    // A callback can add/remove owners. Keep this pass's original list/map,
    // matching the old snapshot behavior; recursive calls get separate scratch.
    const owners=this.ordered,indices=this.indices,scratch=this.preparing?{completed:new Uint8Array(owners.length),deferred:[] as number[]}:this.scratch;
    if(scratch.completed.length<owners.length)scratch.completed=new Uint8Array(owners.length);const completed=scratch.completed,deferred=scratch.deferred,prepared=result.prepared;
    completed.fill(1,0,owners.length);deferred.length=0;this.preparing++;
    try{
    const paused=!!(mainFlags&1)&&!(mainFlags&2);
    // Native list order is retained; skipped owners keep their completed bit.
    for(let index=0;index<owners.length;index++){const o=owners[index];
      if((o.flags&6)||(paused&&!(o.flags&0x8000)))continue;
      if(o.parent!==undefined){completed[index]=0;deferred.push(index);}
      else {o.prepare();prepared.push(o.id);}
    }
    // Native bound is ten dependency sweeps, not an unbounded graph sort.
    for(let pass=0;pass<10;pass++){
      let pending=0;
      for(let i=0;i<deferred.length;i++){const index=deferred[i],o=owners[index];
        if(completed[index])continue;
        const parent=indices.get(o.parent!);if(parent===undefined||!completed[parent]){pending++;continue;}
        o.prepare();prepared.push(o.id);completed[index]=1;
      }
      if(!pending)break;
    }
    for(let i=0;i<deferred.length;i++)if(!completed[deferred[i]])result.unresolved.push(owners[deferred[i]].id);return result;
    }finally{this.preparing--;}
  }
}
