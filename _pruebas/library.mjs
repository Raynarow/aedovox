import {encodeGroup,decodeGroup,restorePending,matrix} from '../src/qr.js';
import {selection} from '../src/chapters.js';
import {audioBook} from '../src/export.js';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
globalThis.self=globalThis;
const jsQR=(await import('../vendor/jsQR.js')).default||globalThis.jsQR;
const rows=Array.from({length:30},(_,i)=>({id:(i+1).toString(16).padStart(24,'0'),page:1,s:2,progress:.45,time:1700000000000}));
const m=matrix(encodeGroup(rows)),n=m.getModuleCount(),w=(n+8)*5;
const a=new Uint8ClampedArray(w*w*4).fill(255);
for(let y=0;y<5*n;y++)for(let x=0;x<5*n;x++)if(m.isDark(Math.floor(y/5),Math.floor(x/5))){
 const k=((y+20)*w+x+20)*4;a.fill(0,k,k+3);
}
const data=decodeGroup(jsQR(a,w,w).data);
assert.equal(data.length,30);
for(const [i,row] of data.entries()){
 assert(Math.abs(rows[i].progress-row.progress)<.00001);
 assert.deepEqual({...row,progress:.45},rows[i]);
}
assert.throws(()=>decodeGroup('AV3:AAAA'));
let pending=JSON.stringify(data.map(r=>[r.id,r]));
globalThis.localStorage={getItem:()=>pending,setItem:(k,v)=>pending=v};
const b={id:'other',hash:rows[0].id+'11223344',counts:[8,9],total:17};
const applied=[];
await restorePending({savePos:async b=>applied.push(b)},[b]);
assert.deepEqual(b.pos,{page:1,s:2});assert.equal(applied.length,1);assert.equal(JSON.parse(pending).length,29);
globalThis.window=globalThis;
const pages=[['a'],['b'],['c']],chapters=pages.map((p,i)=>({page:i,s:0,chars:1,end:{page:i+1,s:0}}));
const R={pages,chapters,page:0,s:0,book:{title:'Libro'}};
const called=[],demo=readFileSync('demo.wav'),url=URL.createObjectURL(new Blob([demo]));
const ctx={R,rangeTexts:(p,c,end)=>p.slice(c.page,end.page).flat(),chapterAt:()=>chapters[0],pickVoice:()=>({id:'v'}),tts:async t=>{called.push(t);return url}};
globalThis.showSaveFilePicker=async()=>({createWritable:async()=>({write:async()=>{},seek:async()=>{},close:async()=>{}})});
assert.throws(()=>selection(ctx,[]));
assert(selection(ctx,chapters).whole);
await audioBook(ctx,selection(ctx,[chapters[0],chapters[2]]),()=>null,new AbortController().signal,()=>{});
assert.deepEqual(called,['a','c']);URL.revokeObjectURL(url);
console.log('OK · QR sin contraseña de 30 libros, progreso pendiente y exportación de capítulos 1 y 3');
