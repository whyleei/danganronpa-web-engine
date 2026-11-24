/** Shared logical state for the recovered world systems. These objects preserve
 * native pointer identity without emulating native addresses or allocating a
 * second copy of each subsystem's actor. Boot/state owners provide values. */
export type WorldPoint=[number,number,number];
export type NativeWorldPhysics={flags:number;contactFlags:number;heading:number;halfX:number;halfY:number;position:WorldPoint;groundHeight:number;support:NativeWorldPhysics|null};
export type NativeWorldModel={flags:number;position:WorldPoint;groundHeight:number;height:number;scaleZ:number;parent:NativeWorldModel|null};
export type NativeWorldActor={id:number;flags:number;flags8:number;stageFlags:number;/** Native word+52; separate from update flags+32. Optional for legacy logical fixtures. */serial?:number;physics:NativeWorldPhysics|null;model:NativeWorldModel|null};

/** 0583C0 uses a persistent null-terminated candidate array. Keep the tail
 * because0212C0's empty-list path can inspect slot1. */
export type NativeCameraCandidates={slots:(NativeWorldActor|null)[];count:number};
export function collectNativeCameraCandidates(actors:Iterable<NativeWorldActor>,worldFlags:number,out:NativeCameraCandidates){
 if(worldFlags&0x10000800)return false;let count=0;
 for(const actor of actors){const p=actor.physics;if(p&&(!(p.flags&0x8090)&&!(p.contactFlags&0x8000)||(actor.flags&0x80)||!!(actor.flags8&0x8000))){if(count>=256)throw new Error('Native camera candidate capacity exceeded');out.slots[count++]=actor;}}
 out.slots[count]=null;out.count=count;return true;
}
