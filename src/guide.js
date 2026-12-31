// Each step points to the desktop and compact controls for the same action.
const steps=[
['play mb-play prev-sent next-sent mb-prev mb-next',
'Reproducí a tu ritmo|▶ inicia o pausa. Los botones de ambos lados saltan una frase. En Página, tocá una frase para empezar ahí. Usá las flechas de esta guía o deslizá para avanzar.',
'Listen at your pace|▶ plays or pauses. The buttons beside it move one sentence at a time. In Page view, tap a sentence to start there. Swipe or use the guide arrows to continue.',
'Ouça no seu ritmo|▶ inicia ou pausa. Os botões ao lado voltam ou avançam uma frase. Em Página, toque numa frase para começar ali. Deslize ou use as setas deste guia.'],
['av-mode av-bigplay',
'Tres vistas, un botón|El botón indica la próxima vista. Enfoque subraya la palabra que suena. Escucha deja el título y un botón grande para reproducir o pausar. Página recupera el texto completo.',
'Three views, one button|The button names the next view. Focus underlines the spoken word. Listen shows the title and a large play or pause button. Page brings back the full text.',
'Três modos, um botão|O botão indica o próximo modo. Foco sublinha a palavra narrada. Ouvir mostra o título e um botão grande para iniciar ou pausar. Página volta ao texto completo.'],
['av-minus av-plus mb-back mb-fwd',
'Saltos de 15 segundos|−15 vuelve atrás y +15 adelanta. El salto es aproximado para retomar al comienzo de una frase.',
'Skip 15 seconds|−15 goes back and +15 goes forward. The jump is approximate so you land at the start of a sentence.',
'Saltos de 15 segundos|−15 volta e +15 avança. O salto é aproximado para retomar no início de uma frase.'],
['page-label m-where prev-page next-page',
'Ubicate en el libro|Tocá el progreso para alternar las estimaciones de tiempo. Los botones de los extremos de la barra pasan a la página anterior o siguiente.',
'Track your progress|Tap the progress text to cycle through time estimates. The buttons at either end of the slider move one page back or forward.',
'Acompanhe o progresso|Toque no progresso para alternar as estimativas de tempo. Os botões nas pontas da barra levam à página anterior ou à próxima.'],
['page-slider mobile-slider page-go page-cancel page-undo mobile-undo',
'Explorá sin perder tu lugar|Arrastrá la barra para ver el texto y el capítulo. Elegí «Moverme aquí» para saltar o «Cancelar» para seguir donde estabas. Deshacer (⌘Z o Ctrl+Z) recupera la frase anterior al último salto de la barra.',
'Preview before jumping|Drag the slider to preview the text and chapter. Choose “Move here” to jump or “Cancel” to stay. Undo (⌘Z or Ctrl+Z) returns to the sentence before your last slider jump.',
'Explore sem perder seu lugar|Arraste a barra para ver o texto e o capítulo. Escolha “Ir para cá” ou “Cancelar”. Desfazer (⌘Z ou Ctrl+Z) volta à frase anterior ao último salto pela barra.'],
['toc-btn mb-toc',
'Índice y búsqueda|Elegí un capítulo para saltar a él. En Buscar, escribí una palabra y tocá un resultado para ir al pasaje.',
'Contents and search|Choose a chapter to jump there. Open Search, enter a word and select a result to read that passage.',
'Índice e busca|Escolha um capítulo para ir até ele. Em Buscar, digite uma palavra e toque no resultado para abrir o trecho.'],
['rate mb-rate expr',
'Velocidad y expresividad|1× es el ritmo normal. Bajalo para escuchar con calma o subilo para repasar. Si aparece Expresividad, probá Sutil, Equilibrada o Expresiva para variar la entonación y las pausas.',
'Speed and expression|1× is normal speed. Slow down for detail or speed up for review. When available, the three expression settings change intonation and pauses.',
'Velocidade e expressividade|1× é o ritmo normal. Diminua para ouvir com calma ou aumente para revisar. Quando disponíveis, os três níveis de expressividade variam a entonação e as pausas.'],
['sleep-btn mb-sleep',
'Temporizador|Tocá la luna para pausar después de unos minutos o al terminar el capítulo. Elegí Apagado para cancelar.',
'Sleep timer|Tap the moon to pause after a set time or at the end of the chapter. Choose Off to cancel.',
'Temporizador|Toque na lua para pausar após alguns minutos ou no fim do capítulo. Selecione Desligado para cancelar.'],
['lang voice mb-voice',
'Idioma y voz|Elegí el idioma del texto para ajustar la pronunciación. Después elegí quién lee. La primera vez, algunas voces necesitan descargar su motor. En pantallas chicas, ambas opciones están en Voz.',
'Language and voice|Set the text language for correct pronunciation, then choose a reader. Some voices need an engine download on first use. On small screens both settings are under Voice.',
'Idioma e voz|Escolha o idioma do texto para ajustar a pronúncia e depois a voz. Algumas vozes precisam baixar o motor no primeiro uso. Em telas pequenas, as duas opções ficam em Voz.'],
['my-voices-link mb-voice',
'Voces personales|En Clonar una voz, elegí el motor y grabá o cargá una muestra con permiso. Guardala con un nombre. En Mis voces podés elegir, ajustar o borrar tus voces y muestras.',
'Personal voices|Open Clone a voice, choose an engine and record or upload a sample you have permission to use. Give it a name. My voices lets you select, adjust or delete voices and samples.',
'Vozes pessoais|Em Clonar uma voz, escolha o motor e grave ou envie uma amostra com autorização. Dê um nome a ela. Em Minhas vozes, escolha, ajuste ou exclua vozes e amostras.'],
['pron-link mb-voice av-studio',
'Pronunciación|Escribí el texto original y cómo querés que suene. Probalo con ▶ y agregalo al diccionario. Se aplica a todos los libros. En las ondas podés exportarlo o importar un JSON.',
'Pronunciation|Enter the original spelling and how it should sound. Test with ▶ and add it to your dictionary for all books. Use the waveform panel to export it or import JSON.',
'Pronúncia|Digite a grafia original e como deve soar. Teste com ▶ e adicione ao dicionário de todos os livros. No painel de ondas, exporte ou importe um JSON.'],
['av-studio',
'Las ondas · motores|Elegí un motor o compará voces. Revisá el tamaño antes de descargar. Voces sin conexión permite guardar motores o importar un paquete. En Kokoro podés probar CPU o WebGPU y ajustar la pronunciación del español.',
'Waveform · engines|Choose an engine or compare voices. Check sizes before downloading. Offline voices lets you save engines or import a package. For Kokoro, try CPU or WebGPU and adjust Spanish pronunciation.',
'Ondas · motores|Escolha um motor ou compare vozes. Confira o tamanho antes de baixar. Em Vozes offline, salve motores ou importe um pacote. No Kokoro, teste CPU ou WebGPU e ajuste a pronúncia do espanhol.'],
['av-studio',
'Narradores y controles grandes|Asigná una voz a un nombre para líneas como «Ana: Hola». Sin nombre, lee diálogos con raya o comillas. Quitá el reparto para volver a una voz. Controles grandes abre Escucha y Concentración abre TDAH.',
'Narrators and large controls|Assign a voice to a name for lines like “Ana: Hi”. Leave the name blank for dialogue starting with a dash or quote. Clear the cast to return to one voice. Large controls opens Listen. Concentration opens ADHD mode.',
'Narradores e controles grandes|Atribua uma voz a um nome para falas como “Ana: Oi”. Sem nome, ela lê diálogos iniciados por travessão ou aspas. Remova o elenco para voltar a uma voz. Controles grandes abre Ouvir e Concentração abre TDAH.'],
['read-btn mb-read',
'Aa · apariencia|En Página, ajustá tamaño, letra, interlineado y ancho. Elegí el tema claro, sepia, oscuro o el del sistema. El subrayado de Enfoque usa el color del tema.',
'Aa · appearance|In Page view, adjust type size, font, spacing and width. Choose light, sepia, dark or system colors. The Focus underline matches your theme.',
'Aa · aparência|Em Página, ajuste tamanho, fonte, espaçamento e largura. Escolha o tema claro, sépia, escuro ou do sistema. O sublinhado de Foco acompanha o tema.'],
['bookmark-btn mb-bookmark notes-btn mb-notes',
'Marcadores|Tocá la cinta para marcar esta página o parte. Tocala otra vez para quitar la marca. En Notas, tocá un marcador para volver a ese lugar.',
'Bookmarks|Tap the ribbon to bookmark this page or part. Tap it again to remove the bookmark. Open Notes and select a bookmark to return there.',
'Marcadores|Toque na fita para marcar a página ou parte atual. Toque de novo para remover a marca. Em Notas, escolha um marcador para voltar ao trecho.'],
['mb-mark notes-btn mb-notes study-exit',
'Subrayá, anotá y repetí|Seleccioná texto en Página para subrayarlo, escribir una nota o repetir el pasaje en bucle. Tocá el subrayado para editarlo o quitarlo. En Notas podés escuchar todos los subrayados. Salir termina el repaso o la repetición.',
'Highlight, annotate and loop|Select text in Page view to highlight, add a note or loop a passage. Tap a highlight to edit or remove it. In Notes, play all highlights. Exit ends the review or loop.',
'Grife, anote e repita|Selecione texto em Página para grifar, anotar ou repetir um trecho em ciclo. Toque no grifo para editar ou remover. Em Notas, ouça todos os grifos. Sair encerra a revisão ou repetição.'],
['av-study',
'El birrete · tarjetas|El subrayado va al frente y la nota al dorso. Repasá pendientes o usá la frase actual. Escuchá la pregunta, revelá la respuesta y calificá la dificultad para programar el próximo repaso. Avanzá a la siguiente tarjeta.',
'Graduation cap · cards|Highlights go on the front, notes on the back. Review due cards or use the current sentence. Listen to the question, reveal the answer and rate its difficulty to schedule the next review. Move to the next card.',
'Capelo · cartões|O grifo fica na frente e a nota no verso. Revise os pendentes ou use a frase atual. Ouça a pergunta, revele a resposta e avalie a dificuldade para agendar a revisão. Avance para o próximo cartão.'],
['av-study',
'Personalizá el repaso|En Configurar repaso podés escuchar cada lado automáticamente, ocultar una palabra si falta la nota o practicar todas las tarjetas. Editá la pregunta o usá IA local si está disponible.',
'Review settings|Enable automatic playback of each side, hide a word when a note is missing or practice all cards. Edit the question or use local AI where available.',
'Configure a revisão|Ative a leitura automática dos dois lados, oculte uma palavra quando faltar a nota ou pratique todos os cartões. Edite a pergunta ou use IA local quando disponível.'],
['notes-btn mb-notes av-study',
'Exportá tu estudio|En Notas, copiá el texto o descargá Markdown. En Estudio, exportá las tarjetas en TSV para Anki.',
'Export your work|In Notes, copy the text or download Markdown. In Study, export cards as TSV for Anki.',
'Exporte seu estudo|Em Notas, copie o texto ou baixe em Markdown. Em Estudo, exporte cartões em TSV para o Anki.'],
['tdah-btn mb-tdah',
'Modo TDAH|Seguí pocas palabras a la vez. Elegí un fondo o minijuego, ajustá sonido y volumen, o alterná concentración y descansos con el temporizador. El ojo oculta opciones. Abajo podés pausar o saltar frases. ✕ vuelve al libro.',
'ADHD mode|Follow a few words at a time. Choose a background or game, adjust sound and volume or set focus and break intervals. The eye hides options. Pause or skip sentences below. ✕ returns to the book.',
'Modo TDAH|Acompanhe poucas palavras por vez. Escolha fundo ou jogo, ajuste som e volume ou alterne foco e descanso com o temporizador. O olho oculta opções. Embaixo, pause ou pule frases. ✕ volta ao livro.'],
['av-audio',
'Flecha · leer sin conexión|Elegí capítulos o todo el libro y guardá la narración para leer con seguimiento y notas. Conservá la misma voz y ajustes. Abrí el libro en el lector. Quitar audio libera espacio sin borrar el libro.',
'Arrow · offline reading|Select chapters or the entire book and save narration to follow along and take notes offline. Keep the same voice and settings. Open in the reader. Remove audio frees space without deleting the book.',
'Seta · leitura offline|Selecione capítulos ou o livro inteiro e salve a narração para acompanhar e anotar offline. Mantenha a voz e os ajustes. Abra no leitor. Remover áudio libera espaço sem apagar o livro.'],
['av-audio',
'Exportar o escuchar de corrido|Exportá la selección en un MP3 compacto o WAV sin comprimir. Para escuchar con la pantalla bloqueada, uní el capítulo desde tu posición. Dejá el panel abierto durante la preparación o usá Cancelar.',
'Export or listen continuously|Export the selection as compact MP3 or uncompressed WAV. Join the rest of this chapter into one track for locked-screen listening. Keep the panel open during preparation or choose Cancel.',
'Exporte ou ouça sem interrupções|Exporte a seleção em MP3 compacto ou WAV sem compressão. Una o restante do capítulo para ouvir com a tela bloqueada. Mantenha o painel aberto durante o preparo ou use Cancelar.'],
['toggle-view av-pdf-review',
'Revisar un PDF|Alterná entre la página original y el texto cuando esté disponible. En Revisar PDF, ordená columnas, filtrá márgenes, citas u otros elementos y corregí el texto página por página. Restablecé los cambios o importá una copia sin alterar el original.',
'Review a PDF|Switch between the original page and text where available. Review PDF lets you reorder columns, filter margins, citations and other elements, and edit each page. Reset edits or import a copy without changing the original.',
'Revisar PDF|Alterne entre a página original e o texto quando disponível. Ordene colunas, filtre margens, citações e outros elementos e edite página por página. Restaure as alterações ou importe uma cópia sem mudar o original.'],
['reader-more m-more',
'Menú del libro|En ⋯ editá título y autor, marcá favoritos, organizá el libro en estanterías o creá una nueva. Quitar el libro también borra el progreso y las notas locales.',
'Book menu|Use ⋯ to edit the title and author, mark favorites, organize the book on shelves or create a new shelf. Removing a book also deletes local progress and notes.',
'Menu do livro|Use ⋯ para editar título e autor, marcar favoritos, organizar o livro em estantes ou criar uma nova. Remover o livro também apaga o progresso e as notas locais.'],
['back m-close',
'Volvé a la biblioteca|Si el libro está sonando, sigue mientras explorás. Usá el minirreproductor para pausar, retomar, volver al libro o cerrarlo.',
'Back to the library|Playback continues as you browse. Use the mini player to pause, resume, reopen the book or close it.',
'Volte à biblioteca|O áudio continua enquanto você navega. Use o minirreprodutor para pausar, retomar, reabrir o livro ou fechá-lo.'],
['av-help',
'La ayuda está en ?|Volvé a abrir esta guía cuando quieras. Con teclado, Espacio reproduce o pausa, ← y → cambian de frase, M marca la página y ⌘F o Ctrl+F busca en el libro. Esc cierra la guía.',
'Find help under ?|Reopen this guide anytime. Space plays or pauses, ← and → change sentences, M bookmarks and ⌘F or Ctrl+F searches the book. Esc closes the guide.',
'Ajuda em ?|Reabra este guia quando quiser. Espaço inicia ou pausa, ← e → mudam de frase, M marca a página e ⌘F ou Ctrl+F busca no livro. Esc fecha o guia.']
];
const el=id=>document.getElementById(id);
const download=el('dl-card');
const tip=el('player-tip'),prev=el('guide-prev'),next=el('guide-next'),skip=el('player-tip-ok');
const lang=({es:1,en:2,pt:3})[document.documentElement.lang]||1;
const labels=[null,['Omitir','Anterior','Siguiente','Listo'],['Skip','Previous','Next','Done'],['Pular','Anterior','Próximo','Concluir']][lang];
let list=[],index=0,key='',targets=[],start;
function clear(){for(const t of targets)t.classList.remove('guide-target');targets=[]}
function place(){
 if(tip.hidden)return;
 clear();
 targets=list[index][0].split(' ').map(el).filter(t=>t?.getClientRects().length);
 for(const t of targets)t.classList.add('guide-target');
 const rect=targets[0]?.getBoundingClientRect();
 const y=rect&&rect.top>innerHeight/2?rect.top-tip.offsetHeight-16:(rect?.bottom||48)+16;
 const x=rect?rect.left+(rect.width-tip.offsetWidth)/2:(innerWidth-tip.offsetWidth)/2;
 tip.style.top=Math.max(8,Math.min(y,innerHeight-tip.offsetHeight-8))+'px';
 tip.style.left=Math.max(8,Math.min(x,innerWidth-tip.offsetWidth-8))+'px';
 // Keep the first voice download and its cancel button clear of the tour.
 const bounds=tip.getBoundingClientRect();
 const above=bounds.top>innerHeight-bounds.bottom;
 download.dataset.guide=above?'above':'below';
 download.style.setProperty('--guide-edge',(above?innerHeight-bounds.top:bounds.bottom)+12+'px');
}
function render(){
 const [title,body]=list[index][lang].split('|');
 el('player-tip-title').textContent=title;
 el('guide-body').textContent=body;
 el('guide-count').textContent=(index+1)+' / '+list.length;
 skip.textContent=labels[0];
 prev.textContent='← '+labels[1];prev.disabled=!index;
 next.textContent=index===list.length-1?labels[3]:labels[2]+' →';
 el('guide-copy').scrollTop=0;
 place();
}
function hide(){
 tip.hidden=true;clear();
 delete download.dataset.guide;
 download.style.removeProperty('--guide-edge');
}
function dismiss(){
 const focused=tip.contains(document.activeElement);
 hide();
 if(key)try{localStorage.setItem(key,'1')}catch{}
 if(focused)el('av-help').focus({preventScroll:true});
}
function open(book,force){
 hide();
 key=book.temp?'':'av-help-v2-'+book.id;
 try{if(!force&&key&&localStorage.getItem(key))return}catch{}
 list=steps.filter(([ids])=>!ids.includes('av-pdf-review')||!el('av-pdf-review').hidden);
 if(window.AV_DESKTOP)list.splice(list.findIndex(s=>s[0].startsWith('tdah-btn')),0,
 ['notes-btn mb-notes av-study','Obsidian y Anki|Abrí tus notas en Obsidian indicando la bóveda. Para enviar tarjetas, abrí Anki con AnkiConnect, elegí mazo y tipo de nota y confirmá el envío.',
 'Obsidian and Anki|Enter a vault name to open your notes in Obsidian. To send cards, open Anki with AnkiConnect, choose the deck and note type, then confirm.',
 'Obsidian e Anki|Informe o cofre para abrir as notas no Obsidian. Para enviar cartões, abra o Anki com AnkiConnect, escolha baralho e tipo de nota e confirme.']);
 index=0;tip.hidden=false;render();
 if(force)next.focus({preventScroll:true});
}
skip.onclick=dismiss;
prev.onclick=()=>{if(index){index--;render();if(!index)next.focus()}};
next.onclick=()=>{if(index===list.length-1)return dismiss();index++;render()};
tip.addEventListener('touchstart',e=>{start=e.touches[0]},{passive:true});
tip.addEventListener('touchend',e=>{
 const end=e.changedTouches[0];
 if(!start||!end)return;
 const dx=end.clientX-start.clientX,dy=end.clientY-start.clientY;
 if(Math.abs(dx)>50&&Math.abs(dx)>Math.abs(dy)*1.5)(dx<0?next:prev).click();
 start=null;
});
document.addEventListener('keydown',e=>{
 if(tip.hidden||el('reader').hidden||document.querySelector('dialog[open]')||document.documentElement.classList.contains('tdah-on'))return;
 if(e.key==='Escape'){e.stopImmediatePropagation();dismiss()}
 else if(tip.contains(e.target)&&['ArrowLeft','ArrowRight'].includes(e.key)){
  e.preventDefault();e.stopImmediatePropagation();(e.key==='ArrowLeft'?prev:next).click();
 }
},true);
new ResizeObserver(place).observe(tip);
window.addEventListener('resize',place);
export const guide={open,hide};

// The bar can wrap on narrow screens, in PDFs or with larger text.
const toolbar=document.querySelector('#reader .av-bar');
const layout=new ResizeObserver(()=>{
 if(!toolbar.getClientRects().length)return;
 download.style.setProperty('--reader-toolbar-end',Math.ceil(toolbar.getBoundingClientRect().bottom+8)+'px');
 place();
});
layout.observe(toolbar);
layout.observe(el('m-top'));
