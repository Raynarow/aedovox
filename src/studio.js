import {download,status,discard,track} from './download.js';
import {showSample} from './samples.js';
import {chapterPicker} from './chapters.js';
import {packs,ensureReader} from './offline.js';
import {vault} from './vault.js';
import {audioBook,save} from './export.js';
const id=s=>document.getElementById('av-'+s);
const on=(s,f)=>id(s).onclick=f;
const txt=(s,t)=>id(s).textContent=t;
const stat=()=>Number(localStorage.getItem('av-words'))||0;
export function install({blood,context}){
 window.vault=vault;
 on('qr',async()=>{try{const {openQR}=await import('./qr.js');await openQR(context())}catch(e){alert(e.message)}});
 const sample=id('sample'),panel=id('tools'),device=id('device'),reader=document.getElementById('reader');
 const sampleCopy=showSample(sample,id('demo'));
 const lang=['es','pt','en'].includes(document.documentElement.lang)?document.documentElement.lang:'es';
 const copy={
  es:['MISMO TEXTO · DOS MOTORES','A se preparó en la app. B es la voz del lector web.'],
  en:['SAME TEXT · TWO ENGINES','A was prepared in the app. B is the web reader voice.'],
  pt:['MESMO TEXTO · DOIS MOTORES','A foi preparada no aplicativo. B é a voz do leitor web.']
 }[lang];
 txt('compare-label',copy[0]);
 txt('compare-caption',copy[1]);
 const aeda=new Audio();
 aeda.preload='none';
 const options=[id('aeda-app'),id('aeda-web')];
 let selected=-1;
 function playing(){
  options.forEach((button,i)=>{
   const active=i===selected&&!aeda.paused;
   button.setAttribute('aria-pressed',String(active));
   button.querySelector('b').textContent=active?'Ⅱ':i?'B':'A';
  });
 }
 options.forEach((button,i)=>button.onclick=async()=>{
  if(selected===i&&!aeda.paused){aeda.pause();return}
  const {stop,R}=context();if(R.playing)stop();
  sample.pause();
  if(selected!==i){
   selected=i;
   aeda.src='voces/aeda/aeda-'+(i?'pocket-':'')+lang+'.flac';
  }
  txt('compare-caption',copy[1]);
  try{await aeda.play()}catch(e){if(e.name!=='AbortError')txt('compare-caption',sampleCopy.error)}
 });
 aeda.onplay=aeda.onpause=aeda.onended=playing;
 const bars=[...document.querySelectorAll('.av-wave i')];
 const history=[];
 let undo=false,exporting=null;
 on('demo',async()=>{
  aeda.pause();
  if(!sample.paused){sample.pause();return}
  const {stop,R}=context();if(R.playing)stop();
  try{await sample.play()}catch{txt('demo',sampleCopy.error)}
 });
 sample.ontimeupdate=()=>bars.forEach((b,i)=>b.classList.toggle('heard',i<bars.length*sample.currentTime/sample.duration));
 on('settings',async()=>{
  const {settings}=context();device.showModal();
  txt('diagnostic','Blood · WebAssembly · '+blood.threads(true)+' hilos para Pocket · '+blood.threads(false)+' para Kokoro · '+(navigator.gpu?'WebGPU detectable':'CPU'));
  txt('stats',stat().toLocaleString('es')+' palabras en frases reproducidas en este navegador.');
  txt('backup-note',Date.now()-Number(localStorage.getItem('av-save')||0)>14*86400000?'Hace más de 14 días que no se inició una copia, o aún no guardaste ninguna.':'Última descarga de copia · '+new Date(+localStorage.getItem('av-save')).toLocaleDateString());
  for(const [k,p] of [['clean','cleanPdf'],['cols','columns']]){
   id(k).checked=settings[p]??true;
   id(k).onchange=()=>{settings[p]=id(k).checked;context().saveSettings()};
  }
  try{await packs()}catch(e){txt('progress',e.message)}
 });
 on('reader-downloads',()=>{panel.close();id('settings').click()});
 on('transfer',()=>{device.close();document.getElementById('backup-btn').click()});
 id('sync').hidden=!window.showOpenFilePicker||!window.showSaveFilePicker;
 on('sync',async()=>{
  try{const {sync}=await import('./sync.js');await sync(context(),m=>txt('backup-note',m))}
  catch(e){txt('backup-note',e.message)}
 });
 let readyFile;
 device.onclose=()=>{readyFile=null;txt('share','Compartir copia cifrada')};
 on('share',async()=>{
  if(readyFile){
    try{await navigator.share({files:[readyFile]})}catch(e){txt('backup-note',e.message)}
    finally{readyFile=null;txt('share','Compartir copia cifrada')}
    return;
  }
  try{
   const file=new File([await vault.protect(await window.avBackup(),true)],'Biblioteca.aedovox',{type:'application/octet-stream'});
   if(navigator.canShare?.({files:[file]})){
     readyFile=file;txt('share','Elegir destino');
   }else save(file.name,file);
  }catch(e){txt('backup-note',e.message)}
 });
 function listen(value,drive=false){
  reader.classList.toggle('av-listening',value);reader.classList.toggle('av-driving',drive);
  id('listen').hidden=!value;txt('mode',value?'Lectura':'Escucha');line();
 }
 function line(){
  const {R}=context();if(!R.book)return;
  txt('title',R.book.title);txt('line',R.pages?.[R.page]?.[R.s]||'');
  txt('bigplay',R.playing?'Ⅱ Pausar':'▶ Reproducir');
 }
 function remember(){
  const {R}=context();
  if(undo||!R.book)return;
  history.push([R.page,R.s]);if(history.length>50)history.shift();id('undo').disabled=false;
 }
 function seek(sec){
  const {R,settings,jumpTo}=context();if(!R.book)return;
  let p=R.page,s=R.s,n=Math.abs(sec)*13*settings.rate;
  const d=Math.sign(sec);
  let target;
  while(n>0){
   if(d>0)n-=R.pages[p]?.[s]?.length||0;
   s+=d;
   while(p>=0&&p<R.pages.length&&(!R.pages[p].length||s<0||s>=R.pages[p].length)){
    p+=d;s=d>0?0:(R.pages[p]?.length||0)-1;
   }
   if(!R.pages[p])break;
   if(d<0)n-=R.pages[p][s].length;
   target=[p,s];
  }
  if(target)jumpTo(...target);
 }
 on('minus',()=>seek(-15));on('plus',()=>seek(15));
 on('undo',()=>{if(history.length){undo=true;try{context().jumpTo(...history.pop())}finally{undo=false;id('undo').disabled=!history.length}}});
 on('mode',()=>listen(id('listen').hidden));
 on('drive',()=>{panel.close();listen(true,true)});
 on('bigplay',()=>document.getElementById('play').click());
 on('focus',()=>{panel.close();document.getElementById('tdah-btn').click()});
 const choices=()=>{const {R,voiceOptions}=context();const {k,c,sys}=voiceOptions(R.lang);return [...k,...c,...sys]};
 const engine=k=>choices().find(v=>v.engine===k);
 function select(v){
  if(!v)return;
  const sel=document.getElementById('voice');
  sel.value=v.value;sel.dispatchEvent(new Event('change',{bubbles:true}));
  txt('report','Voz elegida · '+v.label);
 }
 for(const [k,e] of [['natural','kokoro'],['hq','pocket']])on(k,()=>select(engine(e)));
 function cast(){return context().R.notes?.cast||[]}
 function narrator(t){
  const rule=cast().find(x=>x.name&&t.trimStart().toLowerCase().startsWith(x.name.toLowerCase()+':'))||
   (/^\s*[“«"—–]/u.test(t)&&cast().find(x=>!x.name));
  return rule?choices().find(v=>v.value===rule.value):null;
 }
 id('latin').onchange=()=>{
  const {settings,saveSettings,restartIfPlaying,clearTTS}=context();
  settings.latin=id('latin').checked;saveSettings();clearTTS();restartIfPlaying();
 };
 function displayCast(){
  txt('cast',cast().map(r=>(r.name||'Diálogos')+' · '+r.label).join(' / '));
 }
 function applyCast(list){
  const {R,db,restartIfPlaying}=context();R.notes.cast=list;
  if(!R.book.temp)db.putNotes(R.book.id,R.notes).catch(e=>txt('cast',e.message));
  displayCast();restartIfPlaying();
 }
 on('assign',()=>{
  const name=id('person').value.trim(),v=choices().find(v=>v.value===id('role').value);
  if(v)applyCast([...cast().filter(r=>r.name!==name),{name,value:v.value,label:v.label}]);
  id('person').value='';
 });
 on('chatterbox',()=>select(engine('chatterbox')));
 on('clear',()=>applyCast([]));
 on('studio',()=>openTools('voice'));
 on('audio',()=>openTools('audio'));

 function openTools(section){
  const {R,pickVoice}=context();
  id('role').replaceChildren(...choices().map(v=>new Option(v.label,v.value)));
  displayCast();
  for(const [k,e] of [['natural','kokoro'],['hq','pocket']])id(k).disabled=!engine(e);
  id('latin').checked=!!context().settings.latin;

  id('backend').value=localStorage.getItem('va-motor')||'wasm';
  txt('report','Voz actual · '+(pickVoice(R.lang)?.label||'Sin voz'));
  id('voice-pane').hidden=section!=='voice';
  id('audio-pane').hidden=section!=='audio';
  txt('tools-title',section==='voice'?'Voces y narradores':'Audio del libro');
  txt('job','');
  txt('audio-voice',R.book.title+' · '+(pickVoice(R.lang)?.label||''));
  if(section==='audio'){
   for(const d of id('audio-pane').querySelectorAll('details'))d.open=false;
   const ctx=context(),v=pickVoice(R.lang);
   picker=chapterPicker(ctx,ctx.ttsKey('',v?.id||'',ctx.settings.rate,R.lang)+JSON.stringify(R.notes.cast||[]));
   stored();
  }
  panel.showModal();panel.scrollTop=0;
 }
 id('backend').onchange=()=>{
  const {R,stop,clearTTS}=context();if(R.playing)stop();
  localStorage.setItem('va-motor',id('backend').value);window.VOZ_WEB.reset('kokoro');clearTTS();
  txt('report','El cambio se aplicará al generar la próxima frase.');
 };
 on('test',async()=>{
  const {R,settings,tts,stop,clearTTS}=context();
  if(R.playing)stop();
  const lang=R.lang,book=R.book.id;
  const phrases={es:'La luz de la mañana cruzó la ventana y llenó la casa de color.',en:'The morning light came through the window and filled the house with color.',pt:'A luz da manhã entrou pela janela e encheu a casa de cor.'};
  const speeds={},results=[];
  id('test').disabled=true;
  try{
   for(const k of (window.AV_DESKTOP?['chatterbox','pocket','kokoro']:['kokoro','pocket'])){
    const v=engine(k);if(!v)continue;
    txt('report','Probando '+v.label+'…');
    try{
     clearTTS();await tts(phrases[lang],v.id,lang);
     if(!panel.open||book!==R.book?.id||R.lang!==lang)return;
     speeds[k]=window.VOZ_WEB.lastAudio/window.VOZ_WEB.lastSecs;
     results.push(k+' '+speeds[k].toFixed(2)+'× ('+window.VOZ_WEB.backend+')');
    }catch(e){results.push(k+' · '+e.message)}
   }
   if(!panel.open||book!==R.book?.id||R.lang!==lang)return;
   const best=engine(blood.recommend(speeds.pocket||0,speeds.kokoro||0,settings.rate,false));
   if(best&&speeds[best.engine])select(best);
   txt('report',results.join(' · ')+' · Seleccionada '+(context().pickVoice(lang)?.label||'ninguna'));
  }finally{id('test').disabled=false}
 });
 on('dict',()=>save('Pronunciación.json',new Blob([JSON.stringify(context().settings.pron,null,2)],{type:'application/json'})));
 id('import').onchange=async e=>{
  try{
   const rows=JSON.parse(await e.target.files[0].text());
   if(!Array.isArray(rows)||rows.length>2000||!rows.every(x=>typeof x?.from==='string'&&typeof x.to==='string'&&x.from.length<200&&x.to.length<500))throw Error('Diccionario inválido.');
   const {settings,saveSettings}=context();settings.pron.push(...rows.map(({from,to})=>({from,to})));await saveSettings();txt('job','Se sumaron '+rows.length+' entradas.');
  }catch(err){txt('job',err.message)}finally{e.target.value=''}
 };
 let picker;
 const native=id('native');
 function releaseTrack(){
  if(!native.paused&&'mediaSession' in navigator)navigator.mediaSession.playbackState='paused';
  native.pause();
  if(native.src){URL.revokeObjectURL(native.src);native.removeAttribute('src');native.load()}
  native.hidden=id('native-tip').hidden=true;
  native.ontimeupdate=native.onpause=native.onplay=null;
 }
 function stored(){
  const state=status(context().R.book?.id);
  id('store').hidden=!!context().R.book?.temp;
  txt('saved',context().R.book?.temp?'Guardá este texto en la biblioteca para preparar el audiolibro.':state||'Sin descargar');
  txt('store',state?'Guardar o continuar selección':'Guardar para leer sin conexión');
  picker?.refresh();id('advanced').hidden=!state;
  id('remove').hidden=id('track').hidden=!state;
 }
 on('remove',async()=>{if(!exporting&&confirm('¿Quitar el audio guardado de este libro?')){releaseTrack();await discard(context().R.book.id);stored();txt('job','')}});
 on('read',()=>{panel.close();picker.resume()});
 on('store',()=>render('store'));
 on('track',()=>render('track'));
 async function prepareTrack(ctx,signal){
  txt('job','Preparando pista…');
  const {blob,positions,rate}=await track(ctx,narrator,signal);
  signal.throwIfAborted();
  native.src=URL.createObjectURL(blob);native.playbackRate=rate;
  native.hidden=id('native-tip').hidden=false;
  native.onplay=native.onpause=()=>{if('mediaSession' in navigator)navigator.mediaSession.playbackState=native.paused?'paused':'playing'};
  native.ontimeupdate=()=>{
   const pos=positions.findLast(p=>p.at<=native.currentTime);
   if(pos&&ctx.R.book&&(pos.page!==ctx.R.page||pos.s!==ctx.R.s))ctx.jumpTo(pos.page,pos.s);
  };
  txt('job','');native.scrollIntoView({block:'nearest'});
 }
 async function render(whole){
  if(exporting)return;
  releaseTrack();const ctx=context();if(ctx.R.playing)ctx.stop();
  id('wav').disabled=id('read').disabled=id('scope').disabled=true;id('chapters').inert=true;
  exporting=new AbortController();id('cancel').hidden=false;id('cancel').scrollIntoView({block:'nearest'});
  id("track").disabled=id("store").disabled=id("remove").disabled=true;
  try{
   const signal=exporting.signal,update=msg=>txt('job',msg);
   if(whole==='track')await prepareTrack(ctx,signal);
   else{
    const choice=picker.get();
    if(whole==='store'){
     update('Guardando el lector…');await ensureReader();signal.throwIfAborted();
     await download(ctx,narrator,signal,update,choice);
    }else await audioBook(ctx,choice,narrator,signal,update,id('format').value==='mp3');
   }
  }
  catch(e){txt('job',e.name==='AbortError'?'Cancelado':e.message)}
  finally{stored();id("track").disabled=id("store").disabled=id("remove").disabled=false;id('wav').disabled=id('read').disabled=id('scope').disabled=false;id('chapters').inert=false;exporting=null;id('cancel').hidden=true}
 }
 on('wav',()=>render(false));on('cancel',()=>exporting?.abort());
 panel.onclose=()=>{exporting?.abort();releaseTrack()};
 return {line,seek,remember,narrator,reset(){history.length=0;id('undo').disabled=true;sample.pause();aeda.pause();listen(false);txt('job','')},
 completed(t){
 localStorage.setItem('av-words',stat()+t.trim().split(/\s+/).length)}};
}
