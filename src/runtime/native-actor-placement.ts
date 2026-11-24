import {NativePoolActor} from './native-actor-pool.ts';
import {NativeBodyFloorProbe,createNativeBodyFloorState} from './native-body-floor.ts';
import type {NativeMapCollision} from './native-map-collision.ts';
/** BCAA0/BCB10/BCB40 and FB700(a4=null,a5=0,a6=1). Existing native
 * collision queries are reused; no render mesh or invented capsule fallback. */
export class NativeActorPlacement {
 private collision:()=>NativeMapCollision|null;private padding:()=>number;private edgeSpacing:()=>number;
 constructor(collision:()=>NativeMapCollision|null,padding:()=>number,edgeSpacing:()=>number){this.collision=collision;this.padding=padding;this.edgeSpacing=edgeSpacing;}
 heading(actor:NativePoolActor,angle:number){if(actor.model){actor.model.heading=angle;actor.model.placementRevision++;}if(actor.physics)actor.physics.heading=angle;}
 /** 06CA83..06CAD5, called only AFTER024A10 returns in normal dispatch. */
 playerRecord(actor:NativePoolActor,record:Uint8Array){if(record.length!==2604)throw Error('Native POST_PLY2604 required');const v=new DataView(record.buffer,record.byteOffset,record.length),f=Math.fround;this.place(actor,[v.getFloat32(80,true),v.getFloat32(84,true),v.getFloat32(88,true)],record[2602]&1?0:2);if(actor.model)this.heading(actor,f(f(v.getInt16(2592,true)*f(6.2831855))/360));}
 place(actor:NativePoolActor,position:readonly[number,number,number],mode:0|1|2){const body=actor.physics,model=actor.model;let map:NativeMapCollision|null=null;if(mode){map=this.collision();if(!map||map.noFloor!==1000)throw Error('Native placement requires active collision owner');}if(body){for(let i=0;i<3;i++)body.position[i]=position[i];body.groundHeight=position[2];if(mode){const probe=new NativeBodyFloorProbe(map!,this.edgeSpacing()),out=createNativeBodyFloorState(body,this.padding());probe.placement(body,[],body.position[0],body.position[1],out);
    // FB700 tail commits even the sentinel. BCB40 then restores incoming Z.
    if(out.part)body.contactFlags|=0x2000;body.polygon=out.polygon;body.floorMask=out.mask;body.andFloorMask=out.andMask;body.floorSurface=out.surface;body.andFloorSurface=out.andSurface;body.groundHeight=out.height;if(body.groundHeight===1000)body.groundHeight=position[2];if(mode===2)body.position[2]=body.groundHeight;
   }body.smoothedZ=body.position[2];if(model){for(let i=0;i<3;i++)model.position[i]=body.position[i];model.groundHeight=body.groundHeight;}}
  else if(model){for(let i=0;i<3;i++)model.position[i]=position[i];model.groundHeight=position[2];if(mode){const query=map!.sampleFloor(position[0],position[1],position[2],0,false,{height:0,polygon:-1,part:0,slope:0,mask:0,surface:0,count:0});const height=query.height===1000?position[2]:query.height;if(mode===2)model.groundHeight=model.position[2]=height;}}
  if(model)model.placementRevision++;
 }
}
