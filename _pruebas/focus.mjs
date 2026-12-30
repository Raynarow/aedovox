import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {wordIndex} from '../src/focus.js';
const marks=[.2,.4,1,1.8];
for(const [t,index] of [[0,-1],[.2,0],[.39,0],[.4,1],[1.3,2],[1.8,3],[4,3],[.25,0]])
  assert.equal(wordIndex(marks,t),index);
const html=readFileSync('index.html','utf8');
const reader=html.slice(html.indexOf('id="reader"'),html.indexOf('<aside id="player-tip"'));
const guide=readFileSync('src/guide.js','utf8');
const targets=new Set([...guide.matchAll(/^\['([a-z -]+)',/gm)].flatMap(m=>m[1].split(' ')));
for(const [,id] of reader.matchAll(/<(?:button|input|select) [^>]*?id="([^"]+)"/g))
  assert(targets.has(id),'Control sin guía '+id);
assert(!/id="(mb-view|desktop-view|av-undo)"/.test(reader));
console.log('OK · seguimiento y cobertura de controles');
