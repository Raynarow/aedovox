import {schedule,question} from './review.js';
import {save} from './export.js';
const el=id=>document.getElementById(id);
const say=text=>el(el('study-dialog').open?'notes-feedback':'notes-message').textContent=text;
const strip=s=>String(s).replace(/[\\/:*?"<>|#^\[\]]/g,'-').trim().slice(0,100)||'Aedovox';
const html=s=>s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replace(/\r?\n/g,'<br>');
const tr=s=>window.VOZ_I18N.t(s);
export function cardsFor(items,title){
 return items.filter(i=>i.kind==='highlight'&&i.item.text?.trim()).map(({item,page})=>[item.question||item.text,[item.question?item.text:null,item.note,title+' · '+tr('Página')+' '+(page+1)].filter(Boolean).join('\n\n')]);
}
export function tsv(rows){
 const field=s=>s.replace(/[\t\r\n]+/g,' ').replace(/^\s*([=+@#-])/,"'$1");
 return '#separator:tab\n#html:false\n'+rows.map(r=>r.map(field).join('\t')).join('\n')+'\n';
}
export function obsidianLink(vault,title,content){
 return 'obsidian://new?vault='+encodeURIComponent(vault)+'&name='+encodeURIComponent(strip(title))+'&content='+encodeURIComponent(content);
}
export async function anki(action,params={}){
 const res=await fetch('http://127.0.0.1:8765/',{method:'POST',credentials:'omit',redirect:'error',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(action==='requestPermission'?45000:12000),body:JSON.stringify({action,params,version:6})});
 if(!res.ok)throw Error('AnkiConnect '+res.status);
 const data=await res.json();
 if(data.error)throw Error(data.error);
 return data.result;
}
export function ankiNotes(rows,deckName,modelName,fields){
 if(fields.length!==2)throw Error(tr('Elegí un tipo básico con dos campos.'));
 return rows.map(([front,back])=>({deckName,modelName,fields:{[fields[0]]:html(front),[fields[1]]:html(back)},tags:['Aedovox'],options:{allowDuplicate:false}}));
}
export function bindNotes(ctx){
 let rows=[],index=0,revision=0;
 function refresh(){
  revision++;
  const {R,notesInOrder}=ctx(),items=notesInOrder();
  silence();cards=items.filter(i=>i.kind==="highlight"&&i.item.text?.trim()).map(i=>i.item);stats();
  rows=cardsFor(items,R.book.title);
  el('notes-flash').hidden=el('anki-options').hidden=true;
  el('note-count').textContent=rows.length?tr('Tarjetas')+' · '+rows.length+' — '+tr('El subrayado va adelante y tu nota, atrás.') :tr('Subrayá una frase para crear una tarjeta. Agregale una nota como respuesta.');
  for(const b of ['notes-quiz','notes-tsv','notes-anki'])el(b).disabled=!rows.length;
  for(const b of ['notes-md','notes-obsidian'])el(b).disabled=!items.length;
  say('');
 }
 function markdown(){
  save(strip(ctx().R.book.title)+'.md',new Blob([ctx().notesMarkdown()],{type:'text/markdown;charset=utf-8'}));
  say('Descarga de notas iniciada.');
 }
 el('notes-md').onclick=markdown;
 el('notes-tsv').onclick=()=>{
  save(strip(ctx().R.book.title)+'.tsv',new Blob([tsv(rows)],{type:'text/tab-separated-values;charset=utf-8'}));
  say('En Anki elegí Archivo → Importar y seleccioná el TSV.');
 };
 el('notes-obsidian').onclick=()=>{
  const vault=prompt('Nombre de la bóveda de Obsidian en este equipo',localStorage.getItem('av-vault')||'')?.trim();
  if(!vault)return;
  localStorage.setItem('av-vault',vault);
  const uri=obsidianLink(vault,ctx().R.book.title,ctx().notesMarkdown());
  if(uri.length>7500){markdown();say('Nota extensa. Guardá el archivo .md dentro de tu bóveda.');return}
  say('Si Obsidian no se abre, descargá el archivo .md y guardalo dentro de tu bóveda.');
  location.href=uri;
 };
 let cards=[],dueOnly=false,player,job=0;
 function silence(){job++;player?.pause()}
 const study=el('study-dialog');
 study.addEventListener('close',silence);
 for(const id of ['study-auto','study-hide']){
  const input=el(id);
  input.checked=JSON.parse(localStorage.getItem(id)??String(input.checked));
  input.onchange=()=>{localStorage.setItem(id,input.checked);if(id==='study-hide'&&!el('notes-flash').hidden)show(index)};
 }
 el('av-study').onclick=()=>{
  if(ctx().R.playing)ctx().stop();
  refresh();study.showModal();say('');
  el('study-settings').open=el('study-export').open=false;
  el('study-settings').hidden=el('study-export').hidden=!rows.length;
  el('study-intro').hidden=false;
  el('flash-edit').hidden=el('flash-ai').hidden=true;
  el('flash-due').hidden=!rows.length;
  const {R}=ctx();
  el('study-current').hidden=!R.pages[R.page]?.[R.s];
  el('study-current').className=rows.length?'btn ghost small':'btn primary';
  el('note-count').textContent=!rows.length?tr('Seleccioná un fragmento del libro y tocá Subrayar. Tu primera tarjeta aparecerá acá.'):cards.some(due)?tr('Para hoy')+' · '+cards.filter(due).length+' / '+cards.length:tr('Estás al día');
  if(rows.length&&!cards.some(due)){el('flash-due').hidden=true;nextDue()}
 };
 el('study-current').onclick=()=>{
  const {R,saveNotes,paintMarks}=ctx(),{page,s}=R;
  const text=R.pages[page]?.[s];if(!text)return;
  let h=R.notes.highlights.find(h=>h.page===page&&h.start.s===s&&h.end.s===s&&h.text===text);
  if(!h){
   h={id:crypto.randomUUID(),page,start:{s,o:0},end:{s,o:text.length},text,note:'',createdAt:Date.now()};
   R.notes.highlights.push(h);saveNotes();paintMarks();
  }
  refresh();el('study-settings').hidden=el('study-export').hidden=false;
  el('study-current').className='btn ghost small';dueOnly=true;show(cards.indexOf(h));
 };
 const due=c=>(c.review?.due||0)<=Date.now();
 function stats(){
  const total=cards.reduce((n,c)=>n+(c.review?.count||0),0),good=cards.reduce((n,c)=>n+(c.review?.correct||0),0);
  el('flash-stats').textContent=tr('Pendientes')+' · '+cards.filter(due).length+' / '+cards.length+' · '+tr('Repasos')+' '+total+(total?' · '+Math.round(good/total*100)+'% '+tr('Bien o fácil'):'');
  el('flash-due').disabled=!cards.some(due);
 }
 function show(i){
  silence();say('');
  index=i%rows.length;el('notes-flash').hidden=false;
  el('flash-count').textContent=(index+1)+' / '+rows.length;
  el('study-intro').hidden=true;
  el('flash-edit').hidden=el('flash-ai').hidden=false;
  const card=cards[index];
  let [front,back]=rows[index];
  if(!card.question&&!card.note){
   const word=front.match(/\p{L}{4,}/gu)?.sort((a,b)=>b.length-a.length)[0];
   front=word&&el('study-hide').checked?front.replace(word,'_____'):tr('¿Qué recordás de este fragmento?')+' '+front.slice(0,36)+'…';
   back=card.text+'\n\n'+back;
  }
  el('flash-question').textContent=front;el('flash-answer').textContent=back;
  if(el('study-auto').checked)queueMicrotask(()=>el('flash-play').click());
  el('flash-grades').hidden=el('flash-answer').hidden=true;el('flash-show').hidden=false;
  el('flash-next').hidden=rows.length===1||dueOnly;
  el('notes-flash').scrollIntoView({block:'nearest'});
 }
 function nextDue(){
  const i=cards.findIndex(due);
  if(i>=0)return show(i);
  silence();el('notes-flash').hidden=true;
  el('flash-edit').hidden=el('flash-ai').hidden=true;el('study-intro').hidden=false;el('flash-due').hidden=true;el('note-count').textContent=tr('Estás al día');
  say(tr('Próximo repaso')+' · '+new Date(Math.min(...cards.map(c=>c.review.due))).toLocaleString());
 }
 el('flash-due').onclick=()=>{dueOnly=true;nextDue()};
 el('notes-quiz').onclick=()=>{el('study-settings').open=false;dueOnly=false;show(0)};
 el('flash-next').onclick=()=>show(index+1);
 el('flash-show').onclick=()=>{silence();el('flash-grades').hidden=el('flash-answer').hidden=false;el('flash-show').hidden=true;if(el('study-auto').checked)el('flash-play').click();el('flash-grades').scrollIntoView({block:'nearest'})};
 el('flash-grades').onclick=e=>{
  if(!e.target.hasAttribute('data-grade'))return;
  const card=cards[index];
  card.review=schedule(card.review,+e.target.dataset.grade);
  ctx().saveNotes();stats();if(!dueOnly&&index+1<rows.length)show(index+1);else nextDue();
 };
 function edit(q){
  const text=prompt(tr('Pregunta de estudio'),q);
  if(text===null)return;
  cards[index].question=text.trim();
  ctx().saveNotes();rows=cardsFor(ctx().notesInOrder(),ctx().R.book.title);show(index);
 }
 el('flash-edit').onclick=()=>edit(cards[index].question||'');
 el('flash-ai').onclick=async()=>{
  silence();const token=job;
  say(tr('Generando pregunta…'));
  try{const q=await question(cards[index].text,ctx().R.lang);if(job===token){say('');edit(q)}}
  catch(e){if(job===token)say(e.message)}
 };
 el('flash-play').onclick=async()=>{
  silence();const token=job;
  const {R,stop,tts,pickVoice}=ctx();if(R.playing)stop();
  const v=pickVoice(R.lang);
  if(!v?.id)return say('Elegí una voz neuronal.');
  try{
   const text=el(el('flash-answer').hidden?'flash-question':'flash-answer').textContent;
   for(const part of window.avBlood.split(text,240)){
    const url=await tts(part,v.id,R.lang);
    if(job!==token)return;
    player=new Audio(url);
    await new Promise((ok,fail)=>{player.onended=player.onpause=ok;player.onerror=fail;player.play().catch(fail)});
    if(job!==token)return;
   }
  }catch{say('No se pudo leer la tarjeta.')}
 };
 el('notes-anki').onclick=async()=>{
  const rev=revision;
  say('Abrí Anki con AnkiConnect y autorizá este origen en la aplicación.');
  el('notes-anki').disabled=true;
  try{
   const permission=await anki('requestPermission');
   if(permission?.permission!=='granted'||permission.requireApiKey)throw Error('Permiso no disponible');
   const [decks,models]=await Promise.all([anki('deckNames'),anki('modelNames')]);
   if(revision!==rev)return;
   for(const [name,options] of [['deck',decks],['model',models]]){
    const sel=el('anki-'+name);
    sel.replaceChildren(...options.map(o=>new Option(o,o)));
    if(name==='model')sel.value=options.find(o=>/^(basic|básico|básica|básica simples)$/i.test(o))||options[0];
   }
   el('anki-options').hidden=false;
   say('Elegí el mazo y un tipo de nota de dos campos. Solo se enviarán las tarjetas al confirmar.');
   el('anki-options').scrollIntoView({block:'nearest'});
  }catch{say('No pude conectar con Anki. Abrí Anki con AnkiConnect y autorizá la conexión local, o usá Descargar Anki .tsv.')}
  finally{el('notes-anki').disabled=!rows.length}
 };
 el('anki-send').onclick=async()=>{
  const rev=revision,deck=el('anki-deck').value,model=el('anki-model').value;
  el('anki-send').disabled=true;
  try{
   const fields=await anki('modelFieldNames',{modelName:model});
   if(rev!==revision||!study.open)return;
   const notes=ankiNotes(rows,deck,model,fields);
   const results=await anki('addNotes',{notes});
   say(tr('Tarjetas agregadas')+' · '+results.filter(x=>typeof x==='number').length+' / '+rows.length+'. '+tr('Se omiten duplicados.'));
   el('anki-options').hidden=true;
  }catch(e){say(e.message+' · '+tr('También podés descargar el TSV.'))}
  finally{el('anki-send').disabled=false}
 };
 return {refresh};
}
