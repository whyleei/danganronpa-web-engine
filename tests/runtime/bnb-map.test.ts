import test from 'node:test';
import assert from 'node:assert/strict';
import {decodeBnbBackground,writeBnbTransform} from '../../src/runtime/bnb-map.ts';
import {identityMatrix} from '../../src/runtime/model-transform.ts';

test('PSB7 decodes authored winding and signed UV, then follows the render camera',()=>{
 const bytes=Buffer.alloc(192),vertices=40,faces=92,names=138;
 bytes.write('PSB7');
 bytes.writeUInt32LE(vertices,8);bytes.writeUInt32LE(faces,16);bytes.writeUInt32LE(names,32);
 bytes.writeUInt32LE(4,vertices);bytes.writeFloatLE(10,vertices+4);bytes.writeInt16LE(1,faces);
 bytes[faces+4]=0x88;bytes[faces+5]=1;
 for(let i=0;i<4;i++){
  const corner=faces+6+i*10;
  bytes.writeInt16LE(i,corner);bytes.set([64,128,192,0],corner+2);
  bytes.writeInt16LE(-16384,corner+6);bytes.writeInt16LE(8192,corner+8);
 }
 bytes.write('Lsky.dds',names+1);
 const background=decodeBnbBackground(bytes),[{slot,geometry}]=background.packets;
 assert.equal(background.radius,10);assert.equal(background.textures[slot],'sky.btx');
 assert.deepEqual([...geometry.indices],[0,1,2,2,3,0]);
 assert.deepEqual([...geometry.uvs!.slice(0,2)],[-1,0.5]);
 assert.deepEqual([...geometry.colors!.slice(0,4)],[Math.fround(128/255),1,1,1]);
 const transform=identityMatrix();writeBnbTransform(transform,background.radius,[12,4,9],300,-3);
 assert.deepEqual([transform[0],transform[5],transform[10],...transform.slice(12)],[20,20,20,12,4,6,1]);
});
