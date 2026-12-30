import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {wordIndex,focusTime} from '../src/focus.js';
const marks=[.2,.4,1,1.8];
for(const [t,index] of [[0,-1],[.2,0],[.39,0],[.4,1],[1.3,2],[1.8,3],[4,3],[.25,0]])
  assert.equal(wordIndex(marks,t),index);
const html=readFileSync('index.html','utf8');
const reader=html.slice(html.indexOf('id="reader"'),html.indexOf('<aside id="player-tip"'));
const guide=readFileSync('src/guide.js','utf8');
const targets=new Set([...guide.matchAll(/^\['([a-z -]+)',/gm)].flatMap(m=>m[1].split(' ')));
for(const [,id] of reader.matchAll(/<(?:button|input|select) [^>]*?id="([^"]+)"/g))
  assert(targets.has(id),'Control sin guía '+id);
assert(!/id="(desktop-view|av-undo)"/.test(reader));
console.log('OK · seguimiento y cobertura de controles');

import {speechMarks} from '../src/focus.js';
const silence=n=>Array(n).fill(0);
const speech=n=>Array(n).fill(.2);
const frames=Float32Array.from([...silence(5),...speech(20),...silence(40),...speech(20),...silence(4)]);
assert.deepEqual(speechMarks('Hola, mundo',frames,.01),[.05,.65]);
assert.equal(speechMarks('Hola',new Float32Array(20),.01),undefined);
assert.equal(speechMarks('   ',frames,.01),undefined);
for(const text of ['El día de hoy','The day is sunny','O sol está brilhando']){
 const times=speechMarks(text,frames,.01);
 assert.equal(times.length,4);
 assert(times.every((t,i)=>t>=.05&&t<.85&&(!i||t>times[i-1])));
}
console.log('OK · marcas con pausas, silencio y tres idiomas');

assert.equal(focusTime(0,2),0);
assert.equal(wordIndex([0,.5,1],focusTime(.35,1)),1);
assert.equal(wordIndex([0,.5,1],focusTime(.2,1)),0);
assert.equal(wordIndex([0,.5,1],focusTime(.7,2)),2);
assert.equal(reader.match(/id="av-mode"/g).length,1);
