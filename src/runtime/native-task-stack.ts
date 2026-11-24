/** 10C670/10C750/10C620/10C640/10C700/10C7A0/10C7E0.
 * Native LIFO callback records, not a timer or a FIFO work queue. The same
 * owner object is passed to init(0), update(1), and removal(2). */
export type NativeTaskCallback<T>=(phase:0|1|2,owner:T)=>number;
type Entry<T>={callback:NativeTaskCallback<T>|null;initialized:number};
export class NativeTaskStack<T>{
 readonly capacity:number;readonly owner:T;private records:Entry<T>[];private countValue=0;private closed=false;
 constructor(capacity:number,owner:T){if(!Number.isInteger(capacity)||capacity<=0)throw Error('Native task capacity required');this.capacity=capacity;this.owner=owner;this.records=Array.from({length:capacity},()=>({callback:null,initialized:0}));}
 get count(){return this.countValue;}get disposed(){return this.closed;}
 private live(){if(this.closed)throw Error('Native task stack disposed');}
 push(callback:NativeTaskCallback<T>){this.live();if(this.countValue>=this.capacity)throw Error('Native task stack capacity exceeded');if(typeof callback!=='function')throw Error('Native task callback required');const record=this.records[this.countValue++];record.callback=callback;record.initialized=0;}
 pump(){this.live();if(!this.countValue)return;const record=this.records[this.countValue-1];let callback=record.callback;if(!callback)throw Error('Native live task callback missing');if(!record.initialized){const wait=callback(0,this.owner);if(!Number.isInteger(wait))throw Error('Native task initialization result required');if(wait)return;record.initialized=1;}callback=record.callback;if(!callback)throw Error('Native task removed in init without returning wait');callback(1,this.owner);}
 pop(){this.live();if(!this.countValue)return 0;const record=this.records[--this.countValue],callback=record.callback;record.callback=null;if(!callback)throw Error('Native removed task callback missing');return callback(2,this.owner);}
 /** 10C6D0 clears the callback table without invoking phase 2. */
 reset(){this.live();for(const record of this.records){record.callback=null;record.initialized=0;}this.countValue=0;}
 /** 10C6A0 frees storage without invoking phase2. Explicit pop invokes it. */
 dispose(){if(this.closed)return;this.closed=true;this.records=[];}
}
