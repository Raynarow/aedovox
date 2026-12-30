export const samples={
 es:{voice:'pk:aeda',label:'Aeda',file:'voces/aeda/aeda-pocket-es.flac',seconds:8,headline:['Tus libros,','en voz alta.'],tag:'MUESTRA DE VOZ · ESPAÑOL',quote:'“Hay libros que nos acompañan toda la vida.”',play:'Escuchar muestra',pause:'Pausar muestra',error:'Volver a intentar'},
 en:{voice:'pk:aeda',label:'Aeda',file:'voces/aeda/aeda-pocket-en.flac',seconds:6,headline:['Your books,','read aloud.'],tag:'VOICE SAMPLE · ENGLISH',quote:'“Some books stay with us for a lifetime.”',play:'Play sample',pause:'Pause sample',error:'Try again'},
 pt:{voice:'pk:aeda',label:'Aeda',file:'voces/aeda/aeda-pocket-pt.flac',seconds:7,headline:['Seus livros,','em voz alta.'],tag:'AMOSTRA DE VOZ · PORTUGUÊS',quote:'“Há livros que nos acompanham a vida inteira.”',play:'Ouvir amostra',pause:'Pausar amostra',error:'Tentar novamente'}
};
export function initialVoice(lang,saved,voices,custom){
 return [...custom,...voices].find(v=>v.value===saved)||voices.find(v=>v.id===(globalThis.AV_DESKTOP?'cb:aeda':samples[lang]?.voice))||voices[0]||null;
}
export function showSample(audio,btn){
 const s=samples[document.documentElement.lang]||samples.es;
 const demo=btn.closest('section');
 const title=document.querySelector('.hero-title'),em=document.createElement('em');
 em.textContent=s.headline[1];title.replaceChildren(s.headline[0],document.createElement('br'),em);
 demo.querySelector('small').textContent=s.tag;
 demo.setAttribute('aria-label',s.tag);
 demo.querySelector('blockquote').textContent=s.quote;
 btn.nextElementSibling.textContent=s.label+' · 0:0'+s.seconds;
 audio.src=globalThis.AV_DESKTOP?s.file.replace('pocket-',''):s.file;
 audio.onplay=()=>btn.textContent='Ⅱ '+s.pause;
 audio.onpause=()=>btn.textContent='▶ '+s.play;
 audio.onpause();
 return s;
}
