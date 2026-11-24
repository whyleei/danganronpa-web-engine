import type {NativeMapCache} from './native-map-cache.ts';import type {PreparedNativeMap} from './native-map-resources.ts';import type {NativeMapPublisher} from './native-map-publish.ts';import {NativeActorLifecycle,resetNativeParticlePools,type NativeParticleResetState} from './native-scene-lifecycle.ts';
/** BB310. Actual actor/particle owners run before B4B90 map publication.
 * Prepared buffers alone are not an activated scene. */
export class NativeMapActivation<T> {
 private cache:NativeMapCache<PreparedNativeMap<T>>;readonly publisher:NativeMapPublisher<T>;readonly actors:NativeActorLifecycle;readonly particles:NativeParticleResetState;
 constructor(cache:NativeMapCache<PreparedNativeMap<T>>,publisher:NativeMapPublisher<T>,actors:NativeActorLifecycle,particles:NativeParticleResetState){this.cache=cache;this.publisher=publisher;this.actors=actors;this.particles=particles;}
 activate(id:number,map:PreparedNativeMap<T>,slot:number){const cached=this.cache.buffers[slot];if(!cached||cached.value!==map||cached.id!==id||this.cache.state.slots[slot]?.status!==1)throw Error('Native map activation requires matching ready buffer');this.cache.state.activeSlot=slot;this.actors.clearPlayers();resetNativeParticlePools(this.particles);for(const actor of this.actors.ordered())this.actors.release(actor);this.publisher.publish(this.cache.table.record(cached.id),map);}
}
