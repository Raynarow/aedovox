import assert from 'node:assert/strict';
import fs from 'node:fs';
import {samples,initialVoice} from '../src/samples.js';
import {cardsFor,tsv,ankiNotes,obsidianLink,anki} from '../src/notes.js';
globalThis.window={VOZ_I18N:{t:s=>s}};
for(const [lang,s] of Object.entries(samples)){
 const audio=fs.readFileSync(s.file);
 assert.equal(audio.toString('ascii',0,4),'RIFF');
 assert.equal(audio.readUInt32LE(40),audio.length-44);
 assert.equal(Math.round((audio.length-44)/audio.readUInt32LE(28)),s.seconds);
 const voices=[{id:'other',value:'k:other'},{id:s.voice,value:'k:'+s.voice}];
 for(const saved of ['', 's:robot','unknown'])assert.equal(initialVoice(lang,saved,voices,[]).id,s.voice);
 assert.equal(initialVoice(lang,'k:other',voices,[]).id,'other');
}
const rows=cardsFor([{kind:'highlight',page:1,item:{text:'¿A < B?',note:'Sí & más'}},{kind:'bookmark',page:2,item:{text:'Capítulo'}}],'Mi libro');
assert.deepEqual(rows,[['¿A < B?','Sí & más\n\nMi libro · Página 2']]);
assert.match(tsv(rows),/^#separator:tab\n#html:false\n¿A < B\?\tSí & más/);
const uri=new URL(obsidianLink('Mi bóveda','Libro #1','Una nota & otra\nLínea'));
assert.equal(uri.searchParams.get('content'),'Una nota & otra\nLínea');
assert.equal(uri.searchParams.get('vault'),'Mi bóveda');
assert.ok(!uri.searchParams.has('overwrite'));
const notes=ankiNotes(rows,'Repaso','Básico',['Anverso','Reverso']);
assert.equal(notes[0].fields.Anverso,'¿A &lt; B?');
assert.equal(notes[0].options.allowDuplicate,false);
assert.throws(()=>ankiNotes(rows,'Repaso','Otro',['Campo']));
globalThis.fetch=async (url,opts)=>{
 assert.equal(url,'http://127.0.0.1:8765/');
 assert.deepEqual(JSON.parse(opts.body),{action:'addNotes',params:{notes},version:6});
 return Response.json({result:[123],error:null});
};
assert.deepEqual(await anki('addNotes',{notes}),[123]);
console.log('OK · 3 muestras, preferencias, tarjetas, TSV, enlace de Obsidian y petición simulada de AnkiConnect');

globalThis.AV_DESKTOP=true;
for(const lang of ['es','pt','en']){
 const voices=[{id:'pk:aeda',value:'k:pk:aeda'},{id:'cb:aeda',value:'k:cb:aeda'}];
 assert.equal(initialVoice(lang,'',voices,[]).id,'cb:aeda');
 assert.equal(initialVoice(lang,'k:pk:aeda',voices,[]).id,'pk:aeda');
}
console.log('OK · Chatterbox predeterminado y opción Pocket en los tres idiomas');
