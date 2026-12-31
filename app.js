import {pagePreview} from './src/page-preview.js';
import {focusTracker} from './src/focus.js';
import {guide} from './src/guide.js';
import {preview} from './src/academic.js';
import {lookup,discard,status as savedAudio} from './src/download.js';
import {initialVoice} from './src/samples.js';
import {bindNotes} from './src/notes.js';
import {loadBlood} from './src/blood.js';
import {pdfjs, margins, ordered} from './src/documents.js';
import {install} from './src/studio.js';
const blood=await loadBlood();
window.avBlood=blood;
const localSpeech=window.speechSynthesis;
const studio=install({blood,context:()=>({allowChatterbox,R,settings,db,renderLibrary,tts,fetchTTS,ttsMarks,ttsKey,neuralSpeed,voiceOptions,pickVoice,saveSettings,saveBookPrefs,rangeTexts,chapterAt,notesMarkdown,play,stop,jumpTo,startReview,toast,restartIfPlaying,fillVoiceSelect,clearTTS})});
window.avReading=()=>!!R.book;
function tts(text,voice,lang){ return fetchTTS(text,voice,1,lang); }
import { parseEpub, parseMobi, parseMarkdown, parseText, decodeText, parseDocx, parseOdt, parseHtmlFile, parseRtf, parseFb2 } from './formatos.js';

const $ = (sel) => document.querySelector(sel);

/* =========================================================
   Biblioteca local en IndexedDB.
   ========================================================= */
async function api(path, { method = 'GET', body, type = 'application/json', keepalive = false } = {}) {
  const r = await fetch(`/api/library/${path}`, {
    method, keepalive,
    headers: body != null ? { 'Content-Type': type } : undefined,
    body: body == null ? undefined : (type === 'application/json' ? JSON.stringify(body) : body),
  });
  if (r.status === 404 && method === 'GET') return null;
  if (!r.ok) {
    const info = await r.json().catch(() => null);
    if (r.status === 507 || info?.kind === 'full') throw new Error('No queda espacio para guardar en este dispositivo. Liberá espacio o borrá libros que ya no uses, y probá de nuevo.');
    throw new Error(window.VOZ_WEB
      ? `No se pudo guardar en este navegador${info?.kind ? ` (${info.kind})` : ''}. Recargá la página y probá de nuevo. Si sigue pasando, revisá que no estés en navegación privada.`
      : `No se pudo guardar en Mis datos (${r.status}).`);
  }
  return r;
}
const json = async (p) => { const r = await p; return r && r.json(); };
const db = {
  books: async () => (await json(api('books'))) || [],
  putBook: (b) => api(`books/${b.id}`, { method: 'PUT', body: b }),
  // Al cerrar la pestaña: solo la posición (pedido chico, con keepalive para que llegue aunque la página se cierre).
  savePos: (b) => api(`books/${b.id}`, {
    method: 'PATCH', keepalive: true, body: { pos: b.pos, progress: b.progress, lastOpenedAt: b.lastOpenedAt },
  }),
  getText: (id) => json(api(`texts/${id}`)),
  getNotes: async (id) => (await json(api(`notes/${id}`))) || { bookmarks: [], highlights: [] },
  putNotes: (id, notes) => api(`notes/${id}`, { method: 'PUT', body: notes }),
  putText: (id, pages) => api(`texts/${id}`, { method: 'PUT', body: pages }),
  getFile: async (id) => { const r = await api(`files/${id}`); return r && r.blob(); },
  putFile: (id, blob) => api(`files/${id}`, { method: 'PUT', body: blob, type: blob.type || 'application/pdf' }),
  shelves: async () => (await json(api('shelves'))) || [],
  putShelf: (sh) => api(`shelves/${sh.id}`, { method: 'PUT', body: sh }),
  deleteShelf: (id) => api(`shelves/${id}`, { method: 'DELETE' }),
  remove: (id) => api(`books/${id}`, { method: 'DELETE' }),
  patchBook: (id, changes) => api(`books/${id}`, { method: 'PATCH', body: changes }).catch(() => {}),
};

/* ---------- Preferencias (también en Mis datos) ---------- */
const settings = Object.assign({ rate: 1, expr: 'equilibrada', voices: {}, pron: [] }, (await json(api('settings'))) || {});
settings.reading = Object.assign({ size: 21, font: 'serif', lh: '1.75', width: '720', theme: 'auto' }, settings.reading || {});

/* ---------- Pronunciación: lo que la voz lee en lugar de lo escrito (nombres, siglas…) ---------- */
let pronCache = { key: null, list: [] };
const escapeRe = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
function spoken(text) {
  const list = settings.pron || [];
  const key = JSON.stringify(list);
  if (pronCache.key !== key) {
    pronCache = {
      key,
      list: list.filter((p) => p.from?.trim() && p.to != null)
        .map((p) => [new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(p.from.trim())}(?![\\p{L}\\p{N}])`, 'giu'), p.to]),
    };
  }
  let t = text;
  for (const [re, to] of pronCache.list) t = t.replace(re, () => to);
  return t;
}
const saveSettings = () => api('settings', { method: 'PUT', body: settings }).catch((e) => toast(e.message));

/* ---------- Copia única de lo que había guardado en Safari (versiones anteriores) ---------- */
async function migrateFromBrowser() {
  const done = settings.migratedFrom || [];
  if (done.includes(location.origin)) return;
  const old = await new Promise((resolve) => {
    const req = indexedDB.open('vozalta');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  const read = (name, fn) => new Promise((resolve) => {
    if (!old || !old.objectStoreNames.contains(name)) return resolve(null);
    const r = fn(old.transaction(name, 'readonly').objectStore(name));
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => resolve(null);
  });
  const books = (await read('books', (st) => st.getAll())) || [];
  const shelves = (await read('shelves', (st) => st.getAll())) || [];
  if (books.length) {
    const existing = new Set((await db.books()).map((b) => b.id));
    toast(`Copiando tu biblioteca a Mis datos (${books.length} libros)…`, 0);
    for (const sh of shelves) await db.putShelf(sh);
    for (const b of books) {
      if (existing.has(b.id)) continue;
      const [pages, file] = await Promise.all([read('texts', (st) => st.get(b.id)), read('files', (st) => st.get(b.id))]);
      if (file) await db.putFile(b.id, file);
      if (pages) await db.putText(b.id, pages);
      await db.putBook(b); // el libro se escribe último: si algo falla a mitad, se reintenta la próxima vez
    }
    // Ajustes viejos (velocidad, expresividad, voces) si todavía no había ninguno en Mis datos.
    const oldSettings = JSON.parse(localStorage.getItem('vozalta.settings') || 'null');
    if (oldSettings && !settings.migratedFrom) Object.assign(settings, oldSettings);
    toast(`Listo: tu biblioteca (${books.length} libros) ahora está en Mis datos.`);
  }
  old?.close();
  settings.migratedFrom = [...done, location.origin];
  await saveSettings();
}

/* ---------- Avisos ---------- */
let toastTimer;
// Estadísticas anónimas (Umami, versión web): solo que algo pasó, nunca qué libro, texto ni voz.
const track = (name, data) => { try { window.umami?.track(name, data); } catch { /* sin estadísticas */ } };
const tracked = new Set();

function toast(msg, ms = 3500) {
  const el = $('#toast');
  // Con una ventana abierta (Mis voces, Copia…) el aviso va adentro de ella: si no, queda tapado
  // (en el celular esas ventanas ocupan toda la pantalla y no se veía nada).
  const home = [...document.querySelectorAll('dialog[open]')].pop() || document.body;
  if (el.parentNode !== home) home.append(el);
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  if (ms) toastTimer = setTimeout(() => (el.hidden = true), ms);
}
window.VOZ_TOAST = toast; // web-api.js lo usa para sus avisos (copia de seguridad)
// Al cerrar la ventana, un aviso que seguía visible vuelve a la página en vez de desaparecer con ella.
document.addEventListener('close', (e) => { const t = $('#toast'); if (t.parentNode === e.target) document.body.append(t); }, true);

/* =========================================================
   Importar PDF → texto limpio → frases
   ========================================================= */
// Formatos que se pueden cargar: extensión → { formato, tipo MIME con que se guarda el original }
const FORMATS = {
  pdf: { format: 'pdf', mime: 'application/pdf' },
  epub: { format: 'epub', mime: 'application/epub+zip' },
  mobi: { format: 'mobi', mime: 'application/x-mobipocket-ebook' },
  azw3: { format: 'mobi', mime: 'application/x-mobipocket-ebook' },
  md: { format: 'md', mime: 'text/markdown' },
  markdown: { format: 'md', mime: 'text/markdown' },
  txt: { format: 'txt', mime: 'text/plain' },
  docx: { format: 'docx', mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' },
  odt: { format: 'odt', mime: 'application/vnd.oasis.opendocument.text' },
  html: { format: 'html', mime: 'text/html' },
  htm: { format: 'html', mime: 'text/html' },
  xhtml: { format: 'html', mime: 'text/html' },
  rtf: { format: 'rtf', mime: 'application/rtf' },
  fb2: { format: 'fb2', mime: 'application/x-fictionbook+xml' },
};
// Fotos de páginas: se reconoce el texto (como en los PDF escaneados) y quedan como un libro de texto.
const IMAGE_EXT = /^(jpe?g|png|heic|heif|webp|gif|bmp|tiff?)$/;
// Formatos que no se pueden leer acá: se explica cómo convertirlos.
const CONVERT = {
  doc: 'es un Word viejo (.doc). Abrilo en Word, Pages o Google Docs y guardalo como .docx o PDF',
  pages: 'es un documento de Pages. Abrilo en Pages y usá Archivo › Exportar a › Word o PDF',
  odp: 'es una presentación. Exportala como PDF y cargala de nuevo',
  pptx: 'es una presentación. Exportala como PDF y cargala de nuevo',
  key: 'es una presentación de Keynote. Exportala como PDF y cargala de nuevo',
};
const SUPPORTED = 'PDF, EPUB, MOBI, Word, LibreOffice, RTF, HTML, FB2, Markdown, TXT o fotos de páginas';
const isPdf = (book) => !book.format || book.format === 'pdf';
// En los PDF, "página" es la del archivo; en los demás formatos, el texto se divide en partes.
const unit = (book, short = false) => (isPdf(book) ? (short ? 'Pág.' : 'Página') : 'Parte');

const fileHash = async (file) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()))]
  .slice(0, 16).map((x) => x.toString(16).padStart(2, '0')).join('');

// Pregunta de sí o no, con los botones que digan lo que hacen.
function askYesNo(title, text, yes, no) {
  const dlg = $('#ask-dlg');
  $('#ask-title').textContent = title;
  $('#ask-text').textContent = text;
  $('#ask-yes').textContent = yes;
  $('#ask-no').textContent = no;
  dlg.returnValue = '';
  dlg.showModal();
  return new Promise((resolve) => dlg.addEventListener('close', () => resolve(dlg.returnValue === 'yes'), { once: true }));
}

let importing = 0; // archivos leyéndose: no es momento de actualizar la página
async function importFiles(files) {
  importing++;
  try { await importAll(files); } finally { importing--; }
}
async function importAll(files) {
  const extOf = (f) => (f.name.match(/\.([a-z0-9]+)$/i)?.[1] || '').toLowerCase();
  const images = files.filter((f) => IMAGE_EXT.test(extOf(f)) || /^image\//.test(f.type));
  for (const file of files) {
    if (images.includes(file)) continue;
    const ext = extOf(file);
    const kind = FORMATS[ext] || (/pdf$/i.test(file.type) ? FORMATS.pdf : null);
    if (!kind) {
      toast(CONVERT[ext] ? `“${file.name}” ${CONVERT[ext]}.` : `“${file.name}”: formato no soportado. Podés cargar ${SUPPORTED}.`, 8000);
      continue;
    }
    try {
      // ¿Ya está en la biblioteca? Mismo archivo (huella) o, en libros viejos sin huella, mismo nombre.
      const hash = await fileHash(file).catch(() => '');
      const name = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ').trim();
      const dup = (await db.books()).find((b) => !b.temp && !b.guide && ((hash && b.hash === hash) || (!b.hash && b.title === name)));
      if (dup && !(await askYesNo('Ya está en tu biblioteca', `“${dup.title}” ya está en tu biblioteca. ¿Querés agregarlo otra vez?`, 'Agregar igual', 'No, dejarlo'))) continue;
      if (kind.format === 'pdf') await importPdf(file, hash);
      else await importDocument(file, kind, hash);
    } catch (err) {
      console.error(err);
      toast(`No pude abrir “${file.name}”: ${err.message}`, 6000);
    }
  }
  if (images.length) {
    try { await importImages(images); } catch (err) { console.error(err); toast(`No pude leer las fotos: ${err.message}`, 8000); }
  }
  renderLibrary();
}

$('#av-pdf-review').onclick=async e=>{
  const btn=e.currentTarget,book=R.book;
  if(!book||!isPdf(book))return;
  if(R.playing)stop();
  btn.disabled=true;
  try{
   const original=await db.getFile(book.id);
   if(!original?.size)throw Error('No se encontró el original.');
   const id=await importPdf(new File([original],book.title+'.pdf'),'',book);
   if(id&&R.book===book)await openBook(id);
  }catch(err){toast(err.message,6000)}finally{btn.disabled=false}
};
async function importPdf(file, hash = '',source=null) {
  const buf = await file.arrayBuffer();
  const pdf = await pdfjs.getDocument({ data: new Uint8Array(buf.slice(0)) }).promise;
  const meta = await pdf.getMetadata().catch(() => null);
  let title = (meta?.info?.Title || '').trim();
  if (title.length < 3 || /untitled|microsoft (word|powerpoint)|^document/i.test(title)) {
    title = file.name.replace(/\.pdf$/i, '').replace(/[_]+/g, ' ');
  }
  const author = (meta?.info?.Author || '').trim();

  const raw = [],columns=[];
  for (let i = 1; i <= pdf.numPages; i++) {
    toast(`Procesando “${title}”: página ${i} de ${pdf.numPages}…`, 0);
    raw.push(await extractPage(pdf, i,columns));
  }
  const id = crypto.randomUUID();
  if(!IS_WEB)await db.putFile(id,new Blob([buf],{type:"application/pdf"}));
  // Páginas sin texto (escaneadas): se reconoce el texto de la imagen, en esta Mac.
  const empty = raw.map((t, i) => (t.replace(/\s+/g, '').length < 15 ? i : -1)).filter((i) => i >= 0);
  if (empty.length) {
    try {
      const found = document.documentElement.classList.contains('web')
        ? await webOcr(pdf, empty, title) // web: en el navegador, solo para estas páginas
        : await runOcr(id, detectLang(raw.join(' ')), empty, title);
      for (const [i, t] of Object.entries(found)) if (t.trim()) columns[i]=raw[i] = t;
    } catch (e) {
      toast(`No pude reconocer el texto escaneado de “${title}”: ${e.message}`, 8000);
    }
  }
  $('#pdf-copy').hidden=!source;
  $('#av-preview button[value="ok"]').textContent=source?'Crear copia revisada':'Importar texto revisado';
  if(source)title=source.title+' · Revisado';
  toast('',1);
  const reviewed=await preview(raw,columns,settings,cleanPage);
  if(!reviewed){pdf.destroy();toast('Importación cancelada');return}
  if(IS_WEB)await db.putFile(id,new Blob([buf],{type:'application/pdf'}));
  const lang=detectLang(reviewed.join(' '));
  const pages=toSentences(reviewed,lang,{structured:true});
  const counts = pages.map((p) => p.length);
  const total = counts.reduce((a, b) => a + b, 0);
  const pageChars = pageCharsOf(pages);
  if (!total) toast(`“${title}” no tiene texto que se pueda leer. Lo agrego igual.`, 8000);

  const cover = await renderCover(pdf).catch(() => null);
  await db.putText(id, pages);
  await db.putBook({
    id, title, author, lang, cover, counts, total, pageChars, format: 'pdf',
    pos: { page: 0, s: 0 }, progress: 0,
    addedAt: Date.now(), lastOpenedAt: 0, hash,
    shelves: LIB.shelf ? [LIB.shelf] : [],
  });
  pdf.destroy();
  if (total) toast(`“${title}” agregado (${LANG_NAME[lang] || 'español'})`);
  track('archivo-agregado', { formato: 'pdf', idioma: lang });
  return id;
}

// EPUB, MOBI, Word, LibreOffice, HTML, RTF, FB2, Markdown y TXT: texto ya estructurado en párrafos y capítulos.
async function importDocument(file, kind, hash = '', extra = {}) {
  const name = file.name.replace(/\.[a-z0-9]+$/i, '').replace(/[_]+/g, ' ');
  toast(`Procesando “${name}”…`, 0);
  const buf = await file.arrayBuffer();
  const doc = await parseDoc(buf, kind.format);
  const title = doc.title && doc.title.length >= 2 ? doc.title : name;
  const starts = [];
  const raw = sectionsToPages(doc.sections, 4000, starts).map((paras) => paras.join('\n'));
  const lang = extra.lang || detectLang(raw.join(' ').slice(0, 200000));
  const pages = toSentences(raw, lang, { structured: true });
  const counts = pages.map((p) => p.length);
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) throw new Error('no encontré texto para leer');
  const cover = extra.cover || (doc.cover ? await imageCover(doc.cover).catch(() => null) : null);
  const toc = tocFromStarts(starts, pages);

  const id = crypto.randomUUID();
  await db.putFile(id, new Blob([buf], { type: kind.mime }));
  await db.putText(id, pages);
  await db.putBook({
    id, title, author: doc.author || '', lang, cover, counts, total, pageChars: pageCharsOf(pages), format: kind.format, toc,
    pos: { page: 0, s: 0 }, progress: 0,
    addedAt: Date.now(), lastOpenedAt: 0, hash,
    shelves: LIB.shelf ? [LIB.shelf] : [],
    ...(extra.source ? { source: extra.source } : {}),
    ...(extra.classic ? { classic: extra.classic, tint: extra.tint } : {}),
  });
  toast(`“${title}” agregado (${LANG_NAME[lang] || 'español'})`);
  if (!extra.classic) track('archivo-agregado', { formato: kind.format, idioma: lang });
  return id;
}

// Libro a partir de secciones de texto (la guía, un texto pegado). extra: campos propios (guide, temp, source…).
async function addTextBook({ title, sections, lang = null, extra = {} }) {
  const starts = [];
  const raw = sectionsToPages(sections, 4000, starts).map((paras) => paras.join('\n'));
  const l = lang || detectLang(raw.join(' ').slice(0, 200000));
  const pages = toSentences(raw, l, { structured: true });
  const counts = pages.map((p) => p.length);
  const total = counts.reduce((a, b) => a + b, 0);
  if (!total) throw new Error('no hay texto para leer');
  const id = extra.id || crypto.randomUUID();
  await db.putText(id, pages);
  await db.putBook({
    title, author: '', lang: l, cover: null, counts, total, pageChars: pageCharsOf(pages), format: 'txt',
    toc: tocFromStarts(starts, pages), pos: { page: 0, s: 0 }, progress: 0,
    addedAt: Date.now(), lastOpenedAt: 0, shelves: [], ...extra, id,
  });
  return id;
}

/* ---------- Guía "Empezá por aquí": un libro corto para probar la lectura antes de subir nada ---------- */
const GUIDE_ID = 'guia-aedovox';
const GUIDE = {
  es: { title: 'Empezá por aquí', sections: [
    ['Empezá por aquí',
      'Hola. Esta es una guía corta para que conozcas Aedovox mientras la escuchás. Si estás escuchando esto, ya sabés lo más importante: tocás play y Aedovox lee en voz alta.',
      'Aedovox es gratis, no necesita cuenta y procesa todo en tu dispositivo. Tus archivos no se suben a ningún servidor.'],
    ['Cómo agregar algo para escuchar',
      'Tocá Agregar para sumar un archivo: PDF, EPUB, MOBI, Word, LibreOffice, RTF, una página web, FB2, Markdown o TXT. También podés arrastrarlo a la ventana.',
      'En el celular también podés elegir fotos de páginas, por ejemplo de un libro en papel o una fotocopia: Aedovox reconoce el texto y te lo lee.',
      'Si el PDF es un escaneo, Aedovox reconoce el texto de las imágenes. Tarda unos segundos por página.',
      '¿Tenés un texto suelto, un correo, la respuesta de una inteligencia artificial o un hilo de Reddit? Tocá Pegar texto, pegalo y escuchalo al instante. Podés guardarlo en tu biblioteca o escucharlo sin guardar nada.'],
    ['El reproductor',
      'Tocá cualquier frase para empezar a escuchar desde ahí.',
      'Con velocidad elegís qué tan rápido lee. Con voz cambiás la voz y el idioma.',
      'La luna es el temporizador: pausa la lectura después de un rato o al terminar el capítulo. Ideal para dormirte escuchando.',
      'En el índice ves los capítulos y podés buscar palabras dentro del libro.',
      'Debajo del texto ves cuánto avanzaste y cuánto falta. Tocalo para cambiar entre porcentaje y tiempo.'],
    ['Para estudiar',
      'Seleccioná un pedazo de texto para subrayarlo o agregarle una nota. Con marcar guardás la página. Todo queda reunido en Notas.',
      'El modo TDAH muestra el texto de a pocas palabras, al ritmo de la voz, con un fondo animado o un minijuego para no perder el hilo.'],
    ['Las voces',
      'La primera vez que escuchás, Aedovox descarga la voz a tu dispositivo. Después queda guardada y arranca al instante.',
      'También podés clonar tu voz, o la de alguien que te dio permiso, con el micrófono de arriba. La grabación tampoco sale de tu navegador.'],
    ['Tus datos y la accesibilidad',
      'Tu biblioteca vive en este navegador. Cuando empieces a escuchar tus propios archivos vas a ver el botón Copia: guardá una copia de vez en cuando para no perder nada o para pasar tu biblioteca a otro dispositivo.',
      'En el pie de la página está Accesibilidad: contraste alto, menos movimiento, color del resaltado y espaciado del texto.'],
    ['Listo',
      'Eso es todo. Podés borrar esta guía cuando quieras desde las opciones de su portada.',
      'Aedovox es un proyecto independiente y de código abierto. Si te sirve, podés apoyarlo desde el botón Donar. ¡Que lo disfrutes!'],
  ] },
  en: { title: 'Start here', sections: [
    ['Start here',
      'Hi. This is a short guide to get to know Aedovox while you listen to it. If you can hear this, you already know the most important part: press play and Aedovox reads aloud.',
      'Aedovox is free, needs no account, and processes everything on your device. Your files are never uploaded to any server.'],
    ['How to add something to listen to',
      'Press Add to bring in a file: PDF, EPUB, MOBI, Word, LibreOffice, RTF, a web page, FB2, Markdown or TXT. You can also drag it onto the window.',
      'On your phone you can also pick photos of pages, like a paper book or a photocopy: Aedovox recognizes the text and reads it to you.',
      'If the PDF is a scan, Aedovox recognizes the text in the images. It takes a few seconds per page.',
      'Have a loose text, an email, an answer from an AI or a Reddit thread? Press Paste text, paste it, and listen right away. You can save it to your library or listen without saving anything.'],
    ['The player',
      'Tap any sentence to start listening from there.',
      'Speed sets how fast it reads. Voice changes the voice and the language.',
      'The moon is the sleep timer: it pauses after a while or at the end of the chapter. Perfect for falling asleep while listening.',
      'The contents show the chapters and let you search for words in the book.',
      'Below the text you can see how far you are and how much is left. Tap it to switch between percentage and time.'],
    ['For studying',
      'Select a piece of text to highlight it or add a note. Bookmark saves the page. Everything is gathered in Notes.',
      'ADHD mode shows the text a few words at a time, in sync with the voice, with an animated background or a mini-game so you do not lose the thread.'],
    ['Voices',
      'The first time you listen, Aedovox downloads the voice to your device. After that it is saved and starts instantly.',
      'You can also clone your own voice, or the voice of someone who gave you permission, with the microphone at the top. The recording never leaves your browser either.'],
    ['Your data and accessibility',
      'Your library lives in this browser. Once you start listening to your own files you will see the Backup button: save a copy now and then so you never lose anything, or to move your library to another device.',
      'At the bottom of the page you will find Accessibility: high contrast, reduced motion, highlight color and text spacing.'],
    ['That is it',
      'That is all. You can delete this guide whenever you like from its cover options.',
      'Aedovox is an independent, open source project. If it helps you, you can support it with the Donate button. Enjoy!'],
  ] },
  pt: { title: 'Comece por aqui', sections: [
    ['Comece por aqui',
      'Olá. Este é um guia curto para você conhecer o Aedovox enquanto o ouve. Se está ouvindo isto, já sabe o mais importante: toque no play e o Aedovox lê em voz alta.',
      'O Aedovox é gratuito, não precisa de conta e processa tudo no seu dispositivo. Seus arquivos não são enviados para nenhum servidor.'],
    ['Como adicionar algo para ouvir',
      'Toque em Adicionar para incluir um arquivo: PDF, EPUB, MOBI, Word, LibreOffice, RTF, uma página web, FB2, Markdown ou TXT. Você também pode arrastá-lo para a janela.',
      'No celular você também pode escolher fotos de páginas, por exemplo de um livro de papel ou de uma cópia: o Aedovox reconhece o texto e o lê para você.',
      'Se o PDF for uma digitalização, o Aedovox reconhece o texto das imagens. Leva alguns segundos por página.',
      'Tem um texto solto, um e-mail, a resposta de uma inteligência artificial ou uma conversa do Reddit? Toque em Colar texto, cole e ouça na hora. Você pode salvá-lo na sua biblioteca ou ouvir sem salvar nada.'],
    ['O player',
      'Toque em qualquer frase para começar a ouvir dali.',
      'Em velocidade você escolhe o quão rápido ele lê. Em voz você troca a voz e o idioma.',
      'A lua é o timer: pausa a leitura depois de um tempo ou ao terminar o capítulo. Ideal para dormir ouvindo.',
      'No sumário você vê os capítulos e pode buscar palavras dentro do livro.',
      'Embaixo do texto você vê quanto avançou e quanto falta. Toque ali para alternar entre porcentagem e tempo.'],
    ['Para estudar',
      'Selecione um trecho do texto para destacá-lo ou adicionar uma nota. Com marcar você salva a página. Tudo fica reunido em Notas.',
      'O modo TDAH mostra o texto poucas palavras por vez, no ritmo da voz, com um fundo animado ou um minijogo para você não perder o fio.'],
    ['As vozes',
      'Na primeira vez que você ouve, o Aedovox baixa uma voz natural para o seu dispositivo, que depois fica salva e começa na hora. Em português há três vozes do Brasil: Dora, Alex e Santa. Você também pode escolher a voz em português do seu celular ou computador.',
      'Você também pode clonar sua voz, ou a de alguém que te deu permissão, com o microfone lá em cima. A gravação também não sai do seu navegador.'],
    ['Seus dados e a acessibilidade',
      'Sua biblioteca fica neste navegador. Quando começar a ouvir seus próprios arquivos, você vai ver o botão Backup: salve uma cópia de vez em quando para não perder nada ou para levar sua biblioteca para outro dispositivo.',
      'No rodapé da página está Acessibilidade: alto contraste, menos movimento, cor do destaque e espaçamento do texto.'],
    ['Pronto',
      'É isso. Você pode apagar este guia quando quiser, nas opções da capa dele.',
      'O Aedovox é um projeto independente e de código aberto. Se ele te ajuda, você pode apoiá-lo pelo botão Doar. Aproveite!'],
  ] },
};
// Se crea al entrar por primera vez, en el idioma de la página; si nunca se escuchó y cambiás el idioma, se rehace.
// Siempre en el idioma de la página: si lo cambiás, se rehace y conserva si ya la escuchaste o la terminaste.
async function ensureGuide() {
  if (settings.guideRemoved) return;
  const ui = GUIDE[window.VOZ_I18N?.lang] ? window.VOZ_I18N.lang : 'es';
  const g = (await db.books()).find((b) => b.id === GUIDE_ID);
  if (g && g.lang === ui) return;
  const { title, sections } = GUIDE[ui];
  const keep = g ? {
    progress: g.progress >= 0.999 ? 1 : 0, playedAt: g.playedAt, finishedAt: g.finishedAt, lastOpenedAt: g.lastOpenedAt || 0,
    fav: g.fav, shelves: g.shelves || [],
  } : {};
  for (const k of Object.keys(keep)) if (keep[k] === undefined) delete keep[k];
  if (g) await db.putNotes(GUIDE_ID, { bookmarks: [], highlights: [] }).catch(() => {}); // apuntaban a frases del otro idioma
  await addTextBook({ title, sections, lang: ui, extra: { id: GUIDE_ID, guide: true, addedAt: 0, ...keep } });
}

/* ---------- Clásicos: libros completos de dominio público, en el idioma de la página ----------
   Los archivos están en clasicos/ (de dónde sale cada uno: THIRD_PARTY.md). Un toque lo baja a la biblioteca y
   queda como cualquier otro libro: si después cambiás el idioma de la página, los que ya tenías siguen ahí. */
let classicsList = null;
async function classicsSection(books) {
  classicsList ??= await fetch('clasicos/indice.json').then((r) => (r.ok ? r.json() : [])).catch(() => null);
  const lang = window.VOZ_I18N?.lang || 'es';
  const have = new Set(books.map((b) => b.classic));
  const list = (classicsList || []).filter((c) => c.lang === lang && !have.has(c.id));
  if (!list.length) return null;
  const box = el('section', 'classics');
  const head = el('div', 'classics-head');
  const toggle = el('button', 'link', settings.classicsHidden ? 'Mostrar' : 'Ocultar');
  toggle.type = 'button';
  toggle.setAttribute('aria-expanded', String(!settings.classicsHidden));
  toggle.onclick = () => { settings.classicsHidden = !settings.classicsHidden; saveSettings(); renderLibrary(); };
  head.append(el('h2', 'section-title', 'Clásicos gratis'), toggle);
  box.append(head);
  if (settings.classicsHidden) return box;
  const grid = el('div', 'grid');
  for (const c of list) grid.append(classicCard(c));
  box.append(el('p', 'classics-note muted', 'Libros completos y de dominio público. Tocá uno y queda en tu biblioteca.'), grid);
  return box;
}
// La lista se baja aparte: la biblioteca no la espera para dibujarse.
function addClassics(root, books) {
  const slot = el('div');
  root.append(slot);
  classicsSection(books).then((s) => (s ? slot.replaceWith(s) : slot.remove()));
}
function classicCard(c) {
  const card = el('button', 'card classic-card');
  card.type = 'button';
  card.setAttribute('aria-label', `Agregar “${c.title}”, de ${c.author}, a tu biblioteca`);
  const meta = el('div', 'card-meta', `${c.hours} h de escucha`);
  card.append(coverEl({ ...c, classic: c.id }), el('div', 'card-title', c.title), meta);
  if (c.translator) card.append(el('div', 'card-meta', `Trad. de ${c.translator}`));
  card.onclick = async () => {
    if (card.classList.contains('busy')) return;
    card.classList.add('busy');
    meta.textContent = 'Bajando…';
    importing++;
    try {
      const r = await fetch(`clasicos/${c.id}.epub`);
      if (!r.ok) throw new Error(r.status);
      const file = new File([await r.blob()], `${c.id}.epub`, { type: 'application/epub+zip' });
      const id = await importDocument(file, { format: 'epub', mime: 'application/epub+zip' }, '', { lang: c.lang, classic: c.id, tint: c.tint });
      
      await renderLibrary();
      await openBook(id);
    } catch (e) {
      console.warn(e);
      card.classList.remove('busy');
      meta.textContent = `${c.hours} h de escucha`;
      toast(`No pude bajar “${c.title}”. Revisá la conexión y probá de nuevo.`, 6000);
    } finally { importing--; }
  };
  return card;
}

/* ---------- Pegar texto: escucharlo al instante, guardándolo o no ---------- */
function openPaste() {
  const dlg = $('#paste-dlg');
  const ta = $('#paste-text');
  const go = $('#paste-go');
  ta.value = '';
  go.disabled = true;
  ta.oninput = () => { go.disabled = !ta.value.trim(); };
  go.onclick = async () => {
    const text = ta.value.trim();
    if (!text) return;
    const save = $('#paste-save').checked;
    go.disabled = true;
    try {
      const { sections } = parseMarkdown(text); // también sirve para texto plano; saltea bloques de código
      const first = text.replace(/[#*_>`\[\]]/g, '').split(/(?<=[.!?…])\s|\n/).map((t) => t.trim()).find(Boolean) || '';
      const title = first.length > 60 ? `${first.slice(0, 57).trim()}…` : first;
      const id = await addTextBook({ title: title || 'Texto pegado', sections, extra: save ? { source: 'pegado' } : { source: 'pegado', temp: true } });
      dlg.close();
      track('texto-pegado', { guardado: save ? 'si' : 'no' });
      unlockAudio();
      await openBook(id, true);
    } catch (e) {
      toast(`No pude leer ese texto: ${e.message}`, 6000);
    } finally { go.disabled = false; }
  };
  dlg.showModal();
  ta.focus();
}
// Lo pegado sin guardar se borra al cerrarlo (y, por las dudas, al volver a entrar).
async function purgeTemp(except = null) {
  for (const b of await db.books()) if (b.temp && b.id !== except) await db.remove(b.id);
}

function pasteCard() {
  const card = el('button', 'card paste-card');
  card.type = 'button';
  card.setAttribute('aria-label', 'Pegar texto para escucharlo');
  const cover = el('div', 'cover paste-cover');
  cover.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="4" width="14" height="17" rx="2.2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M9 4.2V3h6v1.2M8.5 10h7M8.5 13.5h7M8.5 17h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
  card.append(cover, el('div', 'card-title', window.VOZ_I18N?.t?.('Pegar texto') || 'Pegar texto'), el('div', 'card-meta muted', 'Escuchalo al instante')); // los títulos no se traducen solos
  card.onclick = openPaste;
  return card;
}

const parseDoc = async (buf, format) => (format === 'epub' ? parseEpub(buf)
  : format === 'mobi' ? parseMobi(buf)
  : format === 'md' ? parseMarkdown(decodeText(buf))
  : format === 'docx' ? parseDocx(buf)
  : format === 'odt' ? parseOdt(buf)
  : format === 'html' ? parseHtmlFile(decodeText(buf))
  : format === 'rtf' ? parseRtf(buf)
  : format === 'fb2' ? parseFb2(buf)
  : parseText(decodeText(buf)));

// Agrupa párrafos en partes de un largo cómodo (~4000 letras), cortando preferentemente al empezar un capítulo.
// starts (opcional) recibe dónde empieza cada capítulo: { page, first: su primer párrafo }.
function sectionsToPages(sections, max = 4000, starts = null) {
  const pages = [];
  let cur = [], len = 0;
  const flush = () => { if (cur.length) pages.push(cur); cur = []; len = 0; };
  for (const sec of sections) {
    if (len >= 1200) flush();
    sec.forEach((p, j) => {
      if (len && len + p.length > max) flush();
      if (j === 0 && starts) starts.push({ page: pages.length, first: p });
      cur.push(p);
      len += p.length + 1;
    });
  }
  flush();
  return pages;
}

/* =========================================================
   Índice: capítulos del libro
   ========================================================= */
const norm = (t) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Del comienzo de cada capítulo (su primer párrafo, que suele ser el título) a una entrada del índice.
function tocFromStarts(starts, pages) {
  const out = [];
  starts.forEach(({ page, first }, i) => {
    const sents = pages[page] || [];
    const key = norm(first).slice(0, 24);
    let s = sents.findIndex((t) => { const n = norm(t); return n.startsWith(key) || key.startsWith(n.slice(0, 24)); });
    if (s < 0) s = 0;
    const title = first.length <= 90 ? first.replace(/[.:]\s*$/, '') : `Sección ${i + 1}: ${first.slice(0, 50).trim()}…`;
    const prev = out[out.length - 1];
    if (prev && prev.page === page && prev.s === s) return;
    out.push({ title, page, s, depth: 0 });
  });
  return out.length > 1 ? out : null;
}

async function pdfToc(book) {
  const own = R.pdf && R.book?.id === book.id;
  const pdf = own ? R.pdf : await pdfjs.getDocument({ data: new Uint8Array(await (await db.getFile(book.id)).arrayBuffer()) }).promise;
  const out = [];
  const walk = async (items, depth) => {
    for (const it of items || []) {
      let dest = it.dest;
      if (typeof dest === 'string') dest = await pdf.getDestination(dest).catch(() => null);
      const ref = Array.isArray(dest) ? dest[0] : null;
      const page = ref && typeof ref === 'object' ? await pdf.getPageIndex(ref).catch(() => null)
        : Number.isInteger(ref) ? ref : null;
      if (page != null && it.title?.trim()) out.push({ title: it.title.trim().slice(0, 90), page, s: 0, depth });
      if (depth < 1) await walk(it.items, depth + 1);
    }
  };
  await walk(await pdf.getOutline(), 0);
  if (!own) pdf.destroy();
  return out.length > 1 ? out.sort((a, b) => a.page - b.page) : null;
}

async function docToc(book) {
  const blob = await db.getFile(book.id);
  if (!blob) return null;
  const doc = await parseDoc(await blob.arrayBuffer(), book.format);
  const starts = [];
  sectionsToPages(doc.sections, 4000, starts);
  const pages = book.id === R.book?.id ? R.pages : (await db.getText(book.id)) || [];
  return tocFromStarts(starts, pages);
}

// El índice se calcula una vez por libro (también para los que ya estaban) y queda guardado.
async function ensureToc(book) {
  if (book.toc !== undefined) return book.toc;
  let toc = null;
  try { toc = isPdf(book) ? await pdfToc(book) : await docToc(book); } catch (e) { console.warn('Índice:', e); }
  book.toc = toc;
  db.patchBook(book.id, { toc });
  return toc;
}

// Capítulos para navegar, descargar y el temporizador. Sin índice: grupos de páginas o partes.
function chapterList(book, pages) {
  const n = pages.length;
  if (book.toc?.length) {
    const list = book.toc.filter((c) => c.page < n).map((c) => ({ ...c, generated: false }));
    if (list.length && (list[0].page > 0 || list[0].s > 0)) list.unshift({ title: 'Comienzo', page: 0, s: 0, depth: 0 });
    return withEnds(list, pages);
  }
  const size = isPdf(book) ? Math.max(10, Math.ceil(n / 60)) : Math.max(1, Math.ceil(n / 60));
  const list = [];
  for (let p = 0; p < n; p += size) {
    const last = Math.min(n, p + size);
    const first = (pages[p] || []).find((t) => t.trim()) || '';
    list.push({
      title: isPdf(book) ? `Páginas ${p + 1}–${last}` : size === 1 ? `Parte ${p + 1}: ${first.slice(0, 48)}${first.length > 48 ? '…' : ''}` : `Partes ${p + 1}–${last}`,
      page: p, s: 0, depth: 0, generated: true,
    });
  }
  return withEnds(list, pages);
}

function withEnds(list, pages) {
  return list.map((c, i) => {
    const nx = list[i + 1];
    const end = nx ? { page: nx.page, s: nx.s } : { page: pages.length, s: 0 };
    return { ...c, end, chars: rangeTexts(pages, c, end).reduce((a, t) => a + t.length, 0) };
  });
}

// Las frases desde a (incluida) hasta b (excluida). a y b: { page, s }.
function rangeTexts(pages, a, b) {
  const out = [];
  for (let p = a.page; p < Math.min(b.page + 1, pages.length); p++) {
    const sents = pages[p] || [];
    const from = p === a.page ? a.s : 0;
    const to = p === b.page ? b.s : sents.length;
    out.push(...sents.slice(from, to));
  }
  return out;
}

const before = (a, b) => a.page < b.page || (a.page === b.page && a.s < b.s);
function chapterAt(page, s) {
  const list = R.chapters || [];
  let cur = null;
  for (const c of list) if (!before({ page, s }, c)) cur = c;
  return cur;
}

function renderToc() {
  const list = $('#toc-list');
  list.replaceChildren();
  const chs = R.chapters || [];
  if (chs[0]?.generated) list.append(el('p', 'muted', isPdf(R.book) ? 'Este PDF no trae índice: acá va por páginas. Para encontrar algo puntual, usá Buscar.' : 'Este libro no trae índice: acá va por partes.'));
  const cur = chapterAt(R.page, R.s);
  for (const c of chs) {
    const b = el('button', `toc-item${c === cur ? ' current' : ''}${c.depth ? ' sub' : ''}`);
    b.type = 'button';
    b.append(el('span', 'toc-title', c.title), el('span', 'toc-page', `${unit(R.book, true)} ${c.page + 1}`));
    b.onclick = () => { $('#toc-dlg').close(); jumpTo(c.page, c.s); };
    list.append(b);
  }
  setTimeout(() => list.querySelector('.current')?.scrollIntoView({ block: 'center' }), 0);
}

function openToc(tab = 'toc') {
  renderToc();
  $('#toc-dlg').showModal();
  showTocTab(tab);
}
function showTocTab(tab) {
  $('#toc-tab').setAttribute('aria-selected', String(tab === 'toc'));
  $('#search-tab').setAttribute('aria-selected', String(tab === 'search'));
  $('#toc-pane').hidden = tab !== 'toc';
  $('#search-pane').hidden = tab !== 'search';
  if (tab === 'search') { $('#search-input').focus(); $('#search-input').select(); }
}

// Buscador: sin distinguir mayúsculas ni tildes.
let searchTimer;
function runSearch() {
  const q = norm($('#search-input').value.trim());
  const list = $('#search-list');
  list.replaceChildren();
  if (q.length < 2) { $('#search-count').textContent = ''; return; }
  let count = 0;
  for (let p = 0; p < R.pages.length; p++) {
    R.pages[p].forEach((t, s) => {
      const i = norm(t).indexOf(q);
      if (i < 0) return;
      count++;
      if (count > 300) return;
      const b = el('button', 'toc-item');
      b.type = 'button';
      const from = Math.max(0, i - 50);
      const snip = el('span', 'toc-title');
      snip.append(`${from ? '…' : ''}${t.slice(from, i)}`, el('mark', 'hit', t.slice(i, i + q.length)), `${t.slice(i + q.length, i + q.length + 70)}…`);
      b.append(snip, el('span', 'toc-page', `${unit(R.book, true)} ${p + 1}`));
      b.onclick = () => { $('#toc-dlg').close(); jumpTo(p, s); };
      list.append(b);
    });
  }
  $('#search-count').textContent = count ? `${count > 300 ? 'Más de 300' : count} resultado${count === 1 ? '' : 's'}` : 'No aparece en el libro.';
}

// Portada a partir de una imagen (EPUB/MOBI), del mismo tamaño que las de los PDF.
async function imageCover(blob) {
  const img = await createImageBitmap(blob);
  const canvas = document.createElement('canvas');
  canvas.width = 360;
  canvas.height = Math.round((img.height / img.width) * 360);
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  img.close();
  return canvas.toDataURL('image/jpeg', 0.82);
}

// Web: PDF escaneados (páginas que son fotos, sin texto). Tesseract.js reconoce el texto en el
// navegador de quien lo usa. Se descarga solo la primera vez que hace falta (unos 9 MB) y queda
// guardado; los PDF con texto nunca lo cargan.
let tesseractLoad = null;
const loadTesseract = () => (tesseractLoad ||= new Promise((ok, fail) => {
  const s = document.createElement('script');
  s.src = 'vendor/ocr/tesseract.min.js';
  s.onload = () => ok(window.Tesseract);
  s.onerror = () => { tesseractLoad = null; s.remove(); fail(new Error('no se pudo descargar el reconocedor de texto')); };
  document.head.append(s);
}));

async function webOcr(pdf, pages, title) {
  toast(`“${title}” es un escaneo: preparando el reconocimiento de texto…`, 0);
  const T = await loadTesseract();
  const base = new URL('vendor/ocr/', location.href).href;
  // Español e inglés hasta saber el idioma; después, solo ese (más rápido).
  const worker = await T.createWorker(['spa', 'eng'], T.OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`, corePath: `${base}core`, langPath: `${base}lang`, workerBlobURL: false,
  });
  // Que Tesseract detecte columnas y bloques (escaneos de dos páginas lado a lado, títulos sueltos).
  const auto = () => worker.setParameters({ tessedit_pageseg_mode: T.PSM.AUTO });
  await auto();
  const read = async (page, rotation) => {
    const vp1 = page.getViewport({ scale: 1, rotation });
    const viewport = page.getViewport({ scale: Math.min(3, Math.max(1, 1800 / vp1.width)), rotation });
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(viewport.width);
    canvas.height = Math.round(viewport.height);
    await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
    const { data } = await worker.recognize(canvas, {}, { blocks: true });
    canvas.width = canvas.height = 0;
    return data;
  };
  const lines = {};
  let sample = '';
  let single = false;
  try {
    for (const [n, i] of pages.entries()) {
      toast(`Reconociendo el texto de “${title}”: página ${n + 1} de ${pages.length}…`, 0);
      const page = await pdf.getPage(i + 1);
      let data = await read(page, 0);
      // Página escaneada de costado o al revés: se prueba girada y queda la versión más clara.
      if (data.confidence < 60) {
        for (const rot of [270, 90, 180]) {
          const d = await read(page, rot);
          if (d.confidence > data.confidence) data = d;
          if (data.confidence >= 75) break;
        }
      }
      page.cleanup();
      // Solo los renglones que Tesseract leyó con confianza: fuera sellos, manchas y anotaciones.
      lines[i] = (data.blocks || []).flatMap((b) => b.paragraphs.flatMap((p) => p.lines))
        .filter((l) => l.confidence >= 60)
        .map((l) => l.text.replace(/^(?:[|!;:'‘’.,_~]\s+)+/, '').trim())
        .filter((l) => (l.match(/\p{L}/gu) || []).length >= 2);
      sample += ' ' + lines[i].join(' ');
      if (!single && sample.length > 600) {
        single = true;
        await worker.reinitialize(detectLang(sample) === 'es' ? 'spa' : 'eng', T.OEM.LSTM_ONLY);
        await auto();
      }
    }
  } finally {
    await worker.terminate();
  }
  // Encabezados y pies que se repiten en muchas páginas (sellos de archivo, numeración): no se leen.
  // Se comparan tramos de 12 letras, así un error de lectura en el sello no lo salva.
  const grams = (l) => {
    const k = l.toLowerCase().replace(/[^a-z0-9áéíóúñü]+/g, ''); // con números: códigos de archivo
    const g = new Set();
    for (let x = 0; x + 12 <= k.length; x++) g.add(k.slice(x, x + 12));
    return [...g];
  };
  const seen = new Map();
  for (const ls of Object.values(lines)) for (const g of new Set(ls.flatMap(grams))) seen.set(g, (seen.get(g) || 0) + 1);
  const limit = Math.max(3, Math.ceil(pages.length * 0.3));
  const repeated = (l) => {
    const g = grams(l);
    return g.length >= 3 && g.filter((x) => seen.get(x) >= limit).length / g.length >= 0.5;
  };
  const found = {};
  for (const [i, ls] of Object.entries(lines)) found[i] = ls.filter((l) => !repeated(l)).join('\n');
  return found;
}

// Fotos de páginas (de la cámara o la fototeca): se reconoce el texto en el dispositivo y se arma un libro con
// una parte por foto, en el orden elegido. Se guarda el texto reconocido (no las fotos), más una portada chiquita.
async function importImages(files) {
  const n = files.length;
  toast(n === 1 ? 'Preparando el reconocimiento de texto de la foto…' : `Preparando el reconocimiento de texto de ${n} fotos…`, 0);
  const T = await loadTesseract();
  const base = new URL('vendor/ocr/', location.href).href;
  const worker = await T.createWorker(['spa', 'eng'], T.OEM.LSTM_ONLY, {
    workerPath: `${base}worker.min.js`, corePath: `${base}core`, langPath: `${base}lang`, workerBlobURL: false,
  });
  await worker.setParameters({ tessedit_pageseg_mode: T.PSM.AUTO });
  const draw = (bmp, rot) => {
    const s = Math.min(2, 2200 / Math.max(bmp.width, bmp.height));
    const w = Math.round(bmp.width * s), h = Math.round(bmp.height * s);
    const c = document.createElement('canvas');
    [c.width, c.height] = rot % 180 ? [h, w] : [w, h];
    const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height);
    g.translate(c.width / 2, c.height / 2); g.rotate((rot * Math.PI) / 180);
    g.drawImage(bmp, -w / 2, -h / 2, w, h);
    return c;
  };
  const sections = [];
  let cover = null, sample = '', single = false;
  try {
    for (const [k, f] of files.entries()) {
      toast(n === 1 ? 'Reconociendo el texto de la foto…' : `Reconociendo el texto: foto ${k + 1} de ${n}…`, 0);
      let bmp;
      try { bmp = await createImageBitmap(f); } catch {
        toast(`No pude abrir “${f.name}”. Probá con la foto en JPG o PNG.`, 6000);
        continue;
      }
      if (!cover) cover = await imageCover(f).catch(() => null);
      let data = null;
      for (const rot of [0, 90, 270, 180]) { // foto de costado o al revés: queda la versión más clara
        const c = draw(bmp, rot);
        const { data: d } = await worker.recognize(c, {}, { blocks: true });
        c.width = c.height = 0;
        if (!data || d.confidence > data.confidence) data = d;
        if (data.confidence >= 60) break;
      }
      bmp.close();
      const paras = (data.blocks || []).flatMap((b) => b.paragraphs).map((p) => p.lines
        .filter((l) => l.confidence >= 55)
        .map((l) => l.text.replace(/^(?:[|!;:'‘’.,_~]\s+)+/, '').trim())
        .filter((l) => (l.match(/\p{L}/gu) || []).length >= 2)
        .join('\n').replace(/([a-záéíóúñü])-\n([a-záéíóúñü])/gi, '$1$2').replace(/\n/g, ' ').trim()).filter(Boolean);
      if (paras.length) sections.push(paras);
      sample += ` ${paras.join(' ')}`;
      if (!single && sample.length > 600 && k < n - 1) {
        single = true;
        await worker.reinitialize(detectLang(sample) === 'es' ? 'spa' : 'eng', T.OEM.LSTM_ONLY);
        await worker.setParameters({ tessedit_pageseg_mode: T.PSM.AUTO });
      }
    }
  } finally {
    await worker.terminate();
  }
  if (!sections.length) throw new Error(n === 1 ? 'no encontré texto en la foto. Probá con más luz y la página derecha y completa' : 'no encontré texto en las fotos');
  const first = sections[0][0];
  const title = first.length > 60 ? `${first.slice(0, 57).trim()}…` : first;
  const text = sections.map((s) => s.join('\n\n')).join('\n\n');
  const file = new File([text], `${title || 'Foto de página'}.txt`, { type: 'text/plain' });
  await importDocument(file, FORMATS.txt, '', { cover, source: 'foto' });
  track('fotos-agregadas', { cantidad: String(n) });
}

async function extractPage(pdf, n,columns) {
  const page = await pdf.getPage(n);
  const tc = await page.getTextContent();
  function lines(items){
  let out = '';
  let lastY = null;
  for (const it of items) {
    if (!('str' in it)) continue;
    const y = it.transform[5];
    if (lastY !== null && Math.abs(y - lastY) > 2 && !out.endsWith('\n')) out += '\n';
    out += it.str;
    if (it.hasEOL) out += '\n';
    lastY = y;
  }
  return out;
  }
  const sorted=ordered(tc.items,page.getViewport({scale:1}).width);
  if(columns)columns.push(lines(sorted));
  page.cleanup();
  return lines(!columns&&settings.columns?sorted:tc.items);
}

// Une renglones, repara palabras cortadas con guion y quita números de página.
// Los renglones cortos sin puntuación (títulos, viñetas de presentaciones) quedan como frase propia.
function cleanPage(text,removeNumbers=true) {
  const lines = text
    .split('\n')
    .map((l) => l.replace(/^[•▪●◦‣∙·\-–]\s+/, '').trim())
    .filter((l) => l && (!removeNumbers||!/^(\d{1,4}|p(á|a)g(ina|e)?\.?\s*\d+|\d+\s*(\/|de|of)\s*\d+)$/i.test(l)));
  let s = '';
  let prev = '';
  for (const l of lines) {
    if (!s) s = l;
    else if (/[a-záéíóúñü]-$/i.test(s) && /^[a-záéíóúñü]/.test(l)) s = s.slice(0, -1) + l;
    else if (prev.length < 60 && !/[.,;:!?…"”»)]$/.test(prev) && /^[A-ZÁÉÍÓÚÑ¿¡\d"“«]/.test(l)) s += '\n' + l;
    else s += ' ' + l;
    prev = l;
  }
  return s.replace(/[ \t]+/g, ' ').trim();
}

function splitLong(sentence,max=260){ return blood.split(sentence,max); }

const ABBREV_END = /(?:^|\s)(?:Mr|Mrs|Ms|Dr|Prof|St|Mt|Sr|Sra|Srta|Dra|Lic|Ing|Arq|Gral|Av|Avda|Pág|pág|Cap|cap|Núm|núm|Nro|nro|Ej|ej|Vs|vs|Nº|pp|e\.g|i\.e)\.$/;

// structured: el texto ya viene en párrafos limpios (un párrafo por renglón), sin renglones partidos de PDF.
function toSentences(rawPages, lang, { structured = false } = {}) {
  const seg = new Intl.Segmenter(lang, { granularity: 'sentence' });
  let carry = '';
  return (!structured && settings.cleanPdf ? margins(rawPages) : rawPages).map((raw, i) => {
    let text = structured ? raw : cleanPage(raw);
    if(!structured && settings.cleanPdf) text=text.replace(/https?:\/\/\S{26,}/gu,'').replace(/\[(?:\d{1,3}[,– -]*)+\]/g,'');
    if (carry) { text = carry + (text ? (structured ? '\n' : ' ') + text : ''); carry = ''; }
    const out = [];
    for (const block of text.split('\n')) {
      let held = '';
      for (const { segment } of seg.segment(block)) {
        const s = (held + segment).trim();
        held = '';
        // "Mr. Smith", "Dr. Pérez", "Sra. Gómez": la abreviatura no termina la oración.
        if (ABBREV_END.test(s)) { held = s + ' '; continue; }
        if (s) out.push(...splitLong(s));
      }
      if (held.trim()) out.push(...splitLong(held.trim()));
    }
    // Una frase cortada por el salto de página se lee entera en la página siguiente.
    const last = out[out.length - 1];
    if (!structured && i < rawPages.length - 1 && last && !/[.!?…:;"”»)\]]$/.test(last) && last.length < 400) carry = out.pop();
    return out;
  });
}

const ES_WORDS = new Set('de la que el en y los se del las por un para con no una su al es lo como más pero sus le ya este porque esta entre cuando muy sin sobre también fue había son está hay desde todo nos durante ni contra'.split(' '));
const EN_WORDS = new Set('the of and to in is that it for was on are as with his they be at one have this from by not but what all were we when your can said there an which she do their if will would been has more'.split(' '));
// Portugués: solo palabras que no existen (o casi no se usan) en castellano, para no confundirlos.
const PT_WORDS = new Set('não é você uma os do da dos das em ao aos às com também muito isso isto pelo pela seu sua são foi tem então ele ela eles elas já só até há onde ou mesmo mais quando ainda depois porque nós vocês está estão sobre'.split(' '));
function countLang(text) {
  let es = 0, en = 0, pt = 0;
  for (const w of text.toLowerCase().split(/[^a-záéíóúñüãõçâêôà]+/).slice(0, 5000)) {
    if (ES_WORDS.has(w)) es++;
    if (EN_WORDS.has(w)) en++;
    if (PT_WORDS.has(w)) pt++;
  }
  return { es, en, pt };
}
function detectLang(text) {
  const { es, en, pt } = countLang(text);
  if (pt > es * 0.8 && pt > en) return 'pt';
  return en > es ? 'en' : 'es';
}
// Solo cuando no hay duda de si el texto está en inglés o en español/portugués; si no, null.
// Cada idioma tiene su motor: el inglés leyendo un texto en español come y mezcla palabras (1 % de palabras mal → 20 %).
function sureLang(text) {
  const { es, en, pt } = countLang(text);
  const latin = Math.max(es, pt);
  if (Math.max(latin, en) < 10) return null;
  if (en > latin * 4) return 'en';
  return latin > en * 4 ? detectLang(text) : null;
}
// ¿El idioma elegido no tiene nada que ver con el texto? (inglés contra español o portugués)
const wrongLang = (lang, sure) => !!sure && (lang === 'en') !== (sure === 'en');
// Muestras de texto repartidas por todo el libro: un prólogo en otro idioma no cambia el resultado.
function textSamples(pages) {
  const n = pages.length, out = [];
  for (let k = 0; k < 12; k++) out.push((pages[Math.floor((k + 0.5) * n / 12)] || []).join(' ').slice(0, 2500));
  return n > 12 ? out.join(' ') : pages.flat().join(' ').slice(0, 30000);
}

async function renderCover(pdf) {
  const page = await pdf.getPage(1);
  const vp1 = page.getViewport({ scale: 1 });
  const vp = page.getViewport({ scale: 360 / vp1.width });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width);
  canvas.height = Math.round(vp.height);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  return canvas.toDataURL('image/jpeg', 0.82);
}

/* =========================================================
   Biblioteca (estilo Kindle)
   ========================================================= */
const PALETTE = ['#7a4b3a', '#33566b', '#5d6b3a', '#6b3a5d', '#3a6b62', '#8a6a2c'];

function coverEl(book) {
  const div = document.createElement('div');
  if (book.cover) {
    div.className = 'cover';
    const img = document.createElement('img');
    img.src = book.cover;
    img.alt = '';
    div.append(img);
  } else {
    div.className = 'cover placeholder';
    div.style.background = book.tint || PALETTE[book.title.length % PALETTE.length];
    if (book.classic) { div.classList.add('classic'); div.append(el('b', '', book.title), el('span', '', book.author || '')); } else div.textContent = book.title;
  }
  return div;
}

function barEl(progress) {
  const bar = document.createElement('div');
  bar.className = 'bar';
  const fill = document.createElement('i');
  fill.style.width = `${Math.round(progress * 100)}%`;
  bar.append(fill);
  return bar;
}

const progressText = (b) => (b.progress >= 0.999 ? 'Terminado' : b.progress > 0 ? `${Math.round(b.progress * 100)}% leído` : 'Nuevo');

/* ---------- Avance en tiempo (como en YouTube): tocá el porcentaje para cambiar ----------
   'pct' → "35% leído" · 'time' → "21:37 / 57:17" (escuchado / total) · 'left' → "−35:40" (lo que falta).
   El tiempo se estima por la cantidad de letras y la velocidad elegida para el libro. */
// smart: "5% completado · Quedan aproximadamente 8 h 23 min" (y el tiempo dentro del capítulo). Tocando, los otros formatos.
const PROG_MODES = ['smart', 'pct', 'time', 'left'];
if (settings.progV !== 2) { settings.progView = 'smart'; settings.progV = 2; }
const PROG_HINT = {
  smart: 'Tocá para ver la página y el porcentaje',
  pct: 'Tocá para ver el tiempo escuchado y el total',
  time: 'Tocá para ver cuánto falta',
  left: 'Tocá para volver al resumen',
};
// 8 h 23 min · 23 min · menos de 1 min
const dur = (sec) => {
  const m = Math.round(sec / 60);
  if (m < 1) return 'menos de 1 min';
  const h = Math.floor(m / 60);
  return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`;
};
function pageCharsOf(pages) { return pages.map((p) => p.reduce((a, t) => a + t.length, 0)); }
const clock = (sec) => {
  const t = Math.max(0, Math.round(sec));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  const ss = String(s).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};
// Segundos escuchados y totales de un libro; pos y pages (las frases) son opcionales, para el libro abierto.
function bookTimes(b, pos = b.pos, pages = null) {
  const pc = b.pageChars;
  if (!pc?.length) return null;
  const cps = CHARS_PER_SEC * (b.prefs?.rate || settings.rate || 1);
  const total = pc.reduce((a, n) => a + n, 0);
  let done = 0;
  const page = Math.min(pos?.page || 0, pc.length - 1);
  for (let i = 0; i < page; i++) done += pc[i];
  if (pages?.[page]) for (let i = 0; i < (pos.s || 0); i++) done += pages[page][i]?.length || 0;
  else if (b.counts?.[page]) done += pc[page] * Math.min(1, (pos?.s || 0) / b.counts[page]);
  if (b.progress >= 0.999 && !pages) done = total;
  return { done: done / cps, total: total / cps };
}
function progLabel(b, pos, pages) {
  const mode = settings.progView || 'smart';
  const t = mode !== 'pct' && bookTimes(b, pos, pages);
  if (!t) return progressText(b);
  if (mode === 'smart') { // en la tapa: corto
    if (b.progress >= 0.999 || t.total - t.done < 1) return 'Terminado';
    if (!b.progress && !b.playedAt) return `Nuevo · ${dur(t.total)}`;
    return `${Math.round(b.progress * 100)}% · quedan ${dur(t.total - t.done)}`;
  }
  if (mode === 'time') return `${clock(t.done)} / ${clock(t.total)}`;
  return t.total - t.done < 1 ? 'Terminado' : `−${clock(t.total - t.done)}`;
}
function progEl(b) {
  const btn = el('button', 'prog', progLabel(b));
  btn.type = 'button';
  btn.dataset.id = b.id;
  btn.title = PROG_HINT[settings.progView || 'smart'];
  btn.onclick = (e) => { e.stopPropagation(); cycleProg(); };
  btn.onkeydown = (e) => e.stopPropagation();
  return btn;
}
function refreshProg() {
  const hint = PROG_HINT[settings.progView || 'smart'];
  for (const n of document.querySelectorAll('.prog[data-id]')) {
    const b = LIB.books.find((x) => x.id === n.dataset.id);
    if (b) { n.textContent = progLabel(b); n.title = hint; }
  }
  if (R.book && !$('#reader').hidden) updateLabels();
}
function cycleProg() {
  const i = PROG_MODES.indexOf(settings.progView || 'smart');
  settings.progView = PROG_MODES[(i + 1) % PROG_MODES.length];
  saveSettings();
  refreshProg();
  if (settings.progView !== 'pct') ensurePageChars();
}
// Libros agregados antes de esto no saben cuántas letras tiene cada página: se calcula una vez, de a uno.
let charsBusy = false;
async function ensurePageChars() {
  if (charsBusy) return;
  charsBusy = true;
  try {
    for (const b of LIB.books.filter((x) => !x.pageChars || x.pageChars.length !== x.counts?.length)) {
      const pages = (await db.getText(b.id)) || [];
      b.pageChars = pageCharsOf(pages);
      await db.patchBook(b.id, { pageChars: b.pageChars });
      refreshProg();
    }
  } finally { charsBusy = false; }
}

// Vista de la biblioteca: 'all' (todo, alfabético) o 'shelves' (estanterías). LIB.shelf = estantería abierta.
// Descargas de audio (ver "Libros descargados" más abajo).
const DLS = { list: [], offline: false, of: {}, timer: 0 };
const DL_SVG = (ring) => `<svg viewBox="0 0 20 20" aria-hidden="true"><circle class="bg" cx="10" cy="10" r="8.6"/>${ring}<path d="M10 5.6v8.2M6.6 10.6 10 14l3.4-3.4"/></svg>`;
// Selección de varios libros (botón "Seleccionar"): para descargar, quitar descargas, estanterías o eliminar.
const SEL = { on: false, ids: new Set(), last: null };
const LIB = { view: ['shelves', 'listening'].includes(settings.libView) ? settings.libView : 'all', shelf: null, books: [], shelves: [] };
const byName = (a, b) => a.localeCompare(b, 'es', { sensitivity: 'base', numeric: true });
const el = (tag, cls, text) => { const n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;

function bookCard(b) {
  const card = el('div', 'card');
  card.tabIndex = 0;
  card.setAttribute('role', 'button');
  card.setAttribute('aria-label', `${b.title}${b.author ? `, ${b.author}` : ''}${b.fav ? ', favorito' : ''}, ${progressText(b)}`);
  card.onclick = (e) => (SEL.on ? pickCard(b.id, e) : openBook(b.id));
  card.onkeydown = (e) => { if (e.key === 'Enter' || (SEL.on && e.key === ' ')) { e.preventDefault(); card.onclick(e); } };
  if (SEL.ids.has(b.id)) card.classList.add('picked');
  const pick = el('span', 'pick');
  pick.setAttribute('aria-hidden', 'true');
  const more = el('button', 'more', '⋯');
  more.setAttribute('aria-label', `Opciones de ${b.title}`);
  more.onclick = (e) => { e.stopPropagation(); openBookMenu(b.id); };
  const meta = el('div', 'card-meta');
  meta.append(progEl(b));
  const state=savedAudio(b.id);
  const saveAudio=el('button','av-save-audio',state?.startsWith('Disponible')?'✓ Audio':state?'↓ Continuar':'↓ Audio');
  saveAudio.title=state||'Preparar audiolibro sin conexión';
  saveAudio.onkeydown=e=>e.stopPropagation();
  saveAudio.onclick=async e=>{e.stopPropagation();await openBook(b.id);if(R.book?.id===b.id)$('#av-audio').click()};
  meta.append(saveAudio);
  card.append(coverEl(b), pick, more, el('div', 'card-title', b.title), barEl(b.progress), meta);
  if (b.fav) { const star = el('span', 'fav-badge', '★'); star.title = 'Favorito'; card.append(star); }
  card.dataset.id = b.id;
  const st = dlState(b);
  if (st) card.append(dlBadge(st));
  return card;
}

/* ---------- Buscar, ordenar y filtrar la biblioteca ---------- */
const LIBQ = { q: '' };
const SORTS = { name: 'Por título', added: 'Agregados recientemente', opened: 'Escuchados recientemente' };
const FILTERS = { all: 'Todos', fav: '★ Favoritos', reading: 'Sin terminar', done: 'Terminados' };
function libTools() {
  const bar = el('div', 'lib-tools');
  const search = document.createElement('input');
  search.type = 'search';
  search.id = 'lib-search';
  search.className = 'lib-search';
  search.placeholder = 'Buscar por título o autor';
  search.setAttribute('aria-label', 'Buscar en tu biblioteca por título o autor');
  search.value = LIBQ.q;
  search.oninput = () => { LIBQ.q = search.value; renderAllGrid(); };
  const sort = document.createElement('select');
  sort.className = 'lib-sort';
  sort.setAttribute('aria-label', 'Ordenar la biblioteca');
  for (const [k, v] of Object.entries(SORTS)) sort.append(new Option(v, k, false, (settings.libSort || 'name') === k));
  sort.onchange = () => { settings.libSort = sort.value; saveSettings(); renderAllGrid(); };
  const filt = el('div', 'seg lib-filter');
  filt.setAttribute('role', 'group');
  filt.setAttribute('aria-label', 'Mostrar');
  for (const [k, v] of Object.entries(FILTERS)) {
    const b = el('button', null, v);
    b.type = 'button';
    b.dataset.f = k;
    b.setAttribute('aria-pressed', String((settings.libFilter || 'all') === k));
    b.onclick = () => {
      settings.libFilter = k; saveSettings();
      filt.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      renderAllGrid();
    };
    filt.append(b);
  }
  bar.append(search, sort, filt);
  return bar;
}
function renderAllGrid() {
  const wrap = document.querySelector('.lib-grid-wrap');
  if (!wrap) return;
  const q = norm(LIBQ.q.trim());
  const f = settings.libFilter || 'all';
  const sort = settings.libSort || 'name';
  let list = LIB.books.filter((b) => (!q || norm(`${b.title} ${b.author || ''}`).includes(q))
    && (f === 'all' || (f === 'fav' && b.fav) || (f === 'done' && b.progress >= 0.999) || (f === 'reading' && b.progress < 0.999)));
  if (sort === 'added') list = [...list].sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  else if (sort === 'opened') list = [...list].sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
  const grid = bookGrid(list);
  if (!q && f === 'all') grid.prepend(pasteCard());
  wrap.replaceChildren(grid);
  if (!list.length) wrap.append(el('p', 'muted lib-none', q ? `No encontré nada con “${LIBQ.q.trim()}”.` : 'No hay libros con este filtro.'));
}

function bookGrid(books) {
  const grid = el('div', 'grid');
  for (const b of books) grid.append(bookCard(b));
  return grid;
}

const refreshContinue = () => { if (!$('#library').hidden) renderContinue(LIB.books, !LIB.shelf); };

function renderContinue(books, show) {
  // "Continuar escuchando": el último abierto que no esté terminado.
  // Si hay un libro sonando, no se muestra (ya está la barra de arriba); si quedó en pausa, es ese libro.
  const current = !show ? null
    : R.minimized && R.book ? (R.playing ? null : R.book)
    : [...books].sort((a, b) => b.lastOpenedAt - a.lastOpenedAt).find((b) => b.lastOpenedAt && b.progress < 0.999);
  const cont = $('#continue');
  cont.hidden = !current;
  cont.replaceChildren();
  if (!current) return;
  const info = el('div', 'info');
  info.innerHTML = '<div class="eyebrow">Continuar escuchando</div>';
  const btn = el('button', 'btn primary', '▶ Seguir escuchando');
  btn.onclick = () => { unlockAudio(); openBook(current.id, true); };
  const line = el('div', 'muted', `${unit(current)} ${current.pos.page + 1} de ${current.counts.length} · `);
  line.append(progEl(current));
  info.append(
    el('h2', null, current.title),
    line,
    barEl(current.progress), btn,
  );
  const c = coverEl(current);
  c.style.cursor = 'pointer';
  c.onclick = () => openBook(current.id);
  cont.append(c, info);
}

async function renderLibrary() {
  const [stored, shelves] = await Promise.all([db.books(), db.shelves(), loadDownloads()]);
  if(localStorage.getItem('av-pending-positions'))try{const {restorePending}=await import('./src/qr.js');await restorePending(db,stored)}catch{toast('No se pudo recuperar el progreso pendiente.')}
  const books = stored.filter((b) => !b.temp); // lo pegado sin guardar no se lista
  books.sort((a, b) => (b.guide ? 1 : 0) - (a.guide ? 1 : 0) || byName(a.title, b.title));
  shelves.sort((a, b) => byName(a.name, b.name));
  const ids = new Set(shelves.map((sh) => sh.id));
  for (const b of books) b.shelves = (b.shelves || []).filter((id) => ids.has(id));
  Object.assign(LIB, { books, shelves });
  if (LIB.shelf && !ids.has(LIB.shelf)) LIB.shelf = null;

  // Quien recién llega (solo la guía) sigue viendo la portada de bienvenida, con la guía y Pegar texto abajo.
  const own = books.filter((b) => !b.guide);
  $('#empty').hidden = own.length > 0;
  $('#view-switch').hidden = own.length === 0;
  $('#select-btn').hidden = own.length === 0;
  for (const id of [...SEL.ids]) if (!books.some((b) => b.id === id)) SEL.ids.delete(id);
  if (!books.length) SEL.on = false;
  updateSelBar();
  if ((settings.progView || 'smart') !== 'pct') ensurePageChars();
  for (const btn of document.querySelectorAll('#view-switch button')) {
    btn.setAttribute('aria-pressed', String(btn.dataset.view === LIB.view));
  }
  renderContinue(books, !LIB.shelf);
  window.VOZ_BACKUP?.refresh();

  const root = $('#lib-content');
  root.replaceChildren();
  if (!own.length && !LIB.shelf) {
    const grid = bookGrid(books.filter((b) => b.guide));
    grid.append(pasteCard());
    root.append(el('h2', 'section-title', 'Probá antes de subir nada'), grid);
    addClassics(root, books);
    return;
  }

  if (LIB.shelf) return renderShelfDetail(root, shelves.find((sh) => sh.id === LIB.shelf));
  if (LIB.view === 'all') {
    root.append(el('h2', 'section-title', 'Tu biblioteca'), libTools(), el('div', 'lib-grid-wrap'));
    renderAllGrid();
    addClassics(root, books);
    return;
  }
  if (LIB.view === 'listening') {
    // Solo los libros que empezaste: primero los más avanzados (por porcentaje escuchado).
    const started = books.filter((b) => b.playedAt || b.progress > 0);
    const going = started.filter((b) => b.progress < 0.999)
      .sort((a, b) => b.progress - a.progress || b.lastOpenedAt - a.lastOpenedAt);
    const done = started.filter((b) => b.progress >= 0.999).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt);
    if (!started.length) root.append(el('p', 'muted', 'Todavía no empezaste ningún libro. Dale ▶ a uno y va a aparecer acá.'));
    if (going.length) root.append(el('h2', 'section-title', 'Escuchando'), bookGrid(going));
    if (done.length) root.append(el('h2', 'section-title', 'Terminados'), bookGrid(done));
    return;
  }

  // Vista "Estanterías"
  const bar = el('div', 'lib-toolbar');
  const add = el('button', 'btn small', '+ Nueva estantería');
  add.onclick = createShelf;
  bar.append(add);
  root.append(bar);

  if (!shelves.length) {
    root.append(el('h2', 'section-title', 'Sin estantería'), bookGrid(books));
    return;
  }
  const list = el('div', 'shelves');
  for (const sh of shelves) {
    const inShelf = books.filter((b) => b.shelves.includes(sh.id));
    const card = el('button', 'shelf-card');
    card.type = 'button';
    card.setAttribute('aria-label', `Estantería ${sh.name}, ${plural(inShelf.length, 'libro', 'libros')}`);
    card.onclick = () => openShelf(sh.id);
    const head = el('div', 'shelf-head');
    head.append(el('span', 'shelf-name', sh.name), el('span', 'shelf-count', `${plural(inShelf.length, 'libro', 'libros')} ›`));
    const strip = el('div', 'shelf-strip');
    if (!inShelf.length) strip.append(el('span', 'shelf-empty', 'Vacía'));
    for (const b of inShelf.slice(0, 16)) strip.append(coverEl(b));
    card.append(head, strip);
    list.append(card);
  }
  root.append(list);

  const loose = books.filter((b) => !b.shelves.length);
  if (loose.length) root.append(el('h2', 'section-title', 'Sin clasificar'), bookGrid(loose));
}

function renderShelfDetail(root, sh) {
  const books = LIB.books.filter((b) => b.shelves.includes(sh.id));
  const head = el('div', 'shelf-detail-head');
  const back = el('button', 'btn ghost small', '← Estanterías');
  back.onclick = () => { LIB.shelf = null; renderLibrary(); };
  const rename = el('button', 'btn ghost small', 'Renombrar');
  rename.onclick = async () => {
    const name = await askName('Renombrar estantería', sh.name);
    if (name) { sh.name = name; await db.putShelf(sh); renderLibrary(); }
  };
  const del = el('button', 'btn ghost small danger', 'Borrar');
  del.onclick = async () => {
    if (!confirm(`¿Borrar la estantería “${sh.name}”? Los libros no se borran: siguen en tu biblioteca.`)) return;
    for (const b of books) { b.shelves = b.shelves.filter((id) => id !== sh.id); await db.putBook(b); }
    await db.deleteShelf(sh.id);
    LIB.shelf = null;
    renderLibrary();
  };
  const actions = el('div', 'shelf-actions');
  actions.append(rename, del);
  head.append(back, actions);
  const title = el('h2', 'shelf-title', sh.name);
  const count = el('p', 'muted', books.length
    ? plural(books.length, 'libro', 'libros')
    : 'Esta estantería está vacía. Agregá libros con el botón ⋯ de cada portada, o arrastrá un archivo acá.');
  root.append(head, title, count);
  if (books.length) root.append(bookGrid(books));
}

function openShelf(id) {
  LIB.shelf = id;
  renderLibrary();
  window.scrollTo(0, 0);
}

function setLibView(view) {
  LIB.view = view;
  LIB.shelf = null;
  settings.libView = view;
  saveSettings();
  renderLibrary();
}

async function createShelf() {
  const name = await askName('Nueva estantería', '');
  if (!name) return null;
  const sh = { id: crypto.randomUUID(), name, createdAt: Date.now() };
  await db.putShelf(sh);
  await renderLibrary();
  return sh;
}

// Pide un nombre con un diálogo propio (minimalista y accesible).
function askName(title, initial) {
  const dlg = $('#name-dlg');
  $('#name-dlg-title').textContent = title;
  const input = $('#name-input');
  input.value = initial;
  input.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); dlg.close('ok'); } };
  dlg.returnValue = '';
  dlg.showModal();
  input.select();
  return new Promise((resolve) => {
    dlg.addEventListener('close', () => {
      const v = input.value.trim().slice(0, 40);
      resolve(dlg.returnValue === 'ok' && v ? v : null);
    }, { once: true });
  });
}

// Menú de un libro: en qué estanterías está (puede ser más de una) y quitarlo de la biblioteca.
function openBookMenu(id) {
  const b = LIB.books.find((x) => x.id === id);
  if (!b) return;
  const dlg = $('#book-dlg');
  $('#book-dlg-title').textContent = b.title;
  const ti = $('#book-title-in'), au = $('#book-author-in'), fav = $('#book-fav');
  ti.value = b.title;
  au.value = b.author || '';
  const paintFav = () => { fav.setAttribute('aria-pressed', String(Boolean(b.fav))); fav.textContent = b.fav ? '★ Favorito' : '☆ Marcar como favorito'; };
  paintFav();
  fav.onclick = async () => { b.fav = !b.fav; paintFav(); await db.patchBook(b.id, { fav: b.fav }); renderLibrary(); };
  const saveMeta = async () => {
    const title = ti.value.trim() || b.title, author = au.value.trim();
    if (title === b.title && author === (b.author || '')) return;
    Object.assign(b, { title, author });
    $('#book-dlg-title').textContent = title;
    await db.patchBook(b.id, { title, author });
    if (R.book?.id === b.id) { R.book.title = title; R.book.author = author; $('#reader-title').textContent = title; }
    renderLibrary();
  };
  ti.onchange = saveMeta;
  au.onchange = saveMeta;
  for (const inp of [ti, au]) inp.onkeydown = (e) => { if (e.key === 'Enter') { e.preventDefault(); inp.blur(); } };
  const list = $('#book-shelves');
  const fill = () => {
    list.replaceChildren();
    if (!LIB.shelves.length) list.append(el('p', 'muted', 'Todavía no creaste estanterías.'));
    for (const sh of LIB.shelves) {
      const label = el('label', 'check');
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = b.shelves.includes(sh.id);
      cb.onchange = async () => {
        b.shelves = cb.checked ? [...new Set([...b.shelves, sh.id])] : b.shelves.filter((x) => x !== sh.id);
        await db.putBook(b);
        renderLibrary();
      };
      label.append(cb, el('span', null, sh.name));
      list.append(label);
    }
  };
  fill();
  $('#book-new-shelf').onclick = async () => {
    dlg.close();
    const sh = await createShelf();
    if (sh) { b.shelves = [...b.shelves, sh.id]; await db.putBook(b); await renderLibrary(); }
    openBookMenu(id);
  };
  $('#book-download').onclick = () => { dlg.close(); openDownloads(b); };
  $('#book-delete').onclick = async () => {
    if (!confirm(`¿Quitar “${b.title}” de la biblioteca? Se borran el archivo, el progreso y las notas guardados en este navegador.`)) return;
    dlg.close();
    await deleteBooks([b]);
    renderLibrary();
  };
  if (!dlg.open) dlg.showModal();
}

/* =========================================================
   Selección de varios libros
   ========================================================= */
const selectedBooks = () => LIB.books.filter((b) => SEL.ids.has(b.id));

function setSelecting(on) {
  SEL.on = on;
  if (!on) { SEL.ids.clear(); SEL.last = null; }
  $('#library').classList.toggle('selecting', on);
  $('#select-btn').textContent = on ? 'Listo' : 'Seleccionar';
  $('#select-btn').setAttribute('aria-pressed', String(on));
  for (const c of document.querySelectorAll('.card[data-id]')) c.classList.toggle('picked', SEL.ids.has(c.dataset.id));
  updateSelBar();
}

// Clic: marca o desmarca. Con Mayúscula: todo el tramo desde el último marcado (en el orden de la pantalla).
function pickCard(id, e) {
  const order = [...new Set([...document.querySelectorAll('#lib-content .card[data-id]')].map((c) => c.dataset.id))];
  const on = !SEL.ids.has(id);
  if (e?.shiftKey && SEL.last && order.includes(SEL.last)) {
    const [a, b] = [order.indexOf(SEL.last), order.indexOf(id)].sort((x, y) => x - y);
    for (const x of order.slice(a, b + 1)) { if (on) SEL.ids.add(x); else SEL.ids.delete(x); }
  } else if (on) SEL.ids.add(id); else SEL.ids.delete(id);
  SEL.last = id;
  for (const c of document.querySelectorAll('.card[data-id]')) c.classList.toggle('picked', SEL.ids.has(c.dataset.id));
  updateSelBar();
}

function selectAllVisible() {
  const ids = [...document.querySelectorAll('#lib-content .card[data-id]')].map((c) => c.dataset.id);
  const all = ids.every((id) => SEL.ids.has(id));
  for (const id of ids) { if (all) SEL.ids.delete(id); else SEL.ids.add(id); }
  for (const c of document.querySelectorAll('.card[data-id]')) c.classList.toggle('picked', SEL.ids.has(c.dataset.id));
  updateSelBar();
}

function updateSelBar() {
  const bar = $('#sel-bar');
  if (!bar) return;
  bar.hidden = !SEL.on;
  $('#library').classList.toggle('selecting', SEL.on);
  if (!SEL.on) return;
  const books = selectedBooks();
  const n = books.length;
  $('#sel-count').textContent = n ? plural(n, 'libro elegido', 'libros elegidos') : 'Tocá las tapas para elegir';
  const visible = [...document.querySelectorAll('#lib-content .card[data-id]')].map((c) => c.dataset.id);
  $('#sel-all').textContent = visible.length && visible.every((id) => SEL.ids.has(id)) ? 'Ninguno' : 'Todos';
  for (const b of bar.querySelectorAll('[data-act]')) b.disabled = !n;
  $('#sel-undl').disabled = !books.some((b) => dlState(b));
  $('#sel-unshelf').disabled = !books.some((b) => b.shelves.length);
}

// Voz clonada con la que descargar un libro: la que usa ese libro, la elegida para su idioma o la primera.
function downloadVoiceFor(b) {
  const mine = neural.my.map((v) => `c:${v.id}`);
  return [b.download?.voice, b.prefs?.voice, settings.voices[b.lang]].find((v) => mine.includes(v)) || mine[0] || null;
}

async function postDownload(book, { voice, chapters, texts, of, expr }) {
  const r = await fetch('/api/clone/download', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ voice, book: book.id, lang: book.lang, expr, pages: chapters, texts, of }),
  });
  if (!r.ok) throw await ttsError(r);
  book.download = chapters.length ? { voice, chapters, expr, at: Date.now() } : null;
  db.patchBook(book.id, { download: book.download });
  const lb = LIB.books.find((x) => x.id === book.id);
  if (lb && lb !== book) lb.download = book.download;
}

async function removeDownloads(b) {
  for (const d of DLS.list.filter((x) => x.book === b.id)) {
    const r = await fetch('/api/clone/download', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ voice: `c:${d.voice_id}`, book: b.id, lang: d.lang, expr: d.expr, pages: [], texts: [] }) }).catch(() => null);
    if (!r?.ok) throw new Error('No se pudo quitar: ¿está corriendo el motor de tu voz? Probá de nuevo en un momento.');
  }
  b.download = null;
  db.patchBook(b.id, { download: null });
}

async function downloadSelected() {
  const books = selectedBooks();
  if (!neural.my.length) { toast('Descargar sirve para tus voces clonadas (Mis voces). Las voces Kokoro y las del sistema ya suenan al instante.', 7000); return; }
  if (!neural.clone.ready) { toast('El motor de tu voz todavía está arrancando. Probá de nuevo en un momento.'); return; }
  let ok = 0;
  for (const b of books) {
    toast(`Preparando la descarga: ${ok + 1} de ${books.length}…`, 0);
    try {
      const pages = (await db.getText(b.id)) || [];
      await ensureToc(b);
      const chapters = chapterList(b, pages);
      if (!chapters.length) continue;
      const idx = chapters.map((_, i) => i);
      const texts = chapters.flatMap((c) => rangeTexts(pages, c, c.end)).map(spoken);
      await postDownload(b, { voice: downloadVoiceFor(b), chapters: idx, texts, of: chapters.length, expr: b.prefs?.expr || settings.expr });
      ok++;
    } catch (e) { toast(`No pude descargar “${b.title}”: ${e.message}`, 7000); return; }
  }
  toast(`${plural(ok, 'libro en descarga', 'libros en descarga')}, uno detrás de otro y con pausas para que la Mac no se caliente. Sigue sola aunque cierres la app.`, 8000);
  setSelecting(false);
  await loadDownloads();
  renderLibrary();
}

async function undownloadSelected() {
  const books = selectedBooks().filter((b) => dlState(b));
  const bytes = books.reduce((a, b) => a + dlState(b).bytes, 0);
  if (!books.length || !confirm(`¿Quitar el audio descargado de ${plural(books.length, 'libro', 'libros')}? Se liberan ${fmtSize(bytes)}. Lo podés volver a descargar cuando quieras.`)) return;
  try {
    for (const b of books) await removeDownloads(b);
    toast('Descargas quitadas: ese espacio se libera.');
  } catch (e) { toast(e.message, 7000); }
  setSelecting(false);
  await loadDownloads();
  renderLibrary();
}

// Elegir estantería para agregar (o sacar) todos los libros elegidos.
function shelfSelected(mode) {
  const books = selectedBooks();
  if (!books.length) return;
  const dlg = $('#shelf-pick-dlg');
  const add = mode === 'add';
  $('#shelf-pick-title').textContent = `${add ? 'Agregar' : 'Sacar'} ${plural(books.length, 'libro', 'libros')} ${add ? 'a' : 'de'}…`;
  const list = $('#shelf-pick-list');
  list.replaceChildren();
  const shelves = add ? LIB.shelves : LIB.shelves.filter((sh) => books.some((b) => b.shelves.includes(sh.id)));
  if (!shelves.length) list.append(el('p', 'muted', add ? 'Todavía no creaste estanterías.' : 'Ninguno de estos libros está en una estantería.'));
  const apply = async (sh) => {
    dlg.close();
    for (const b of books) {
      const has = b.shelves.includes(sh.id);
      if (add === has) continue;
      b.shelves = add ? [...b.shelves, sh.id] : b.shelves.filter((x) => x !== sh.id);
      await db.putBook(b);
    }
    toast(`${plural(books.length, 'libro', 'libros')} ${add ? 'en' : 'fuera de'} “${sh.name}”.`);
    setSelecting(false);
    renderLibrary();
  };
  for (const sh of shelves) {
    const n = books.filter((b) => b.shelves.includes(sh.id)).length;
    const row = el('button', 'shelf-pick');
    row.type = 'button';
    const note = !add ? `${n} de ${books.length}` : n === books.length ? 'ya están todos' : n ? `${n} de ${books.length} ya están` : '';
    row.append(el('span', null, sh.name), el('span', 'muted', note));
    row.disabled = add && n === books.length;
    row.onclick = () => apply(sh);
    list.append(row);
  }
  $('#shelf-pick-new').hidden = !add;
  $('#shelf-pick-new').onclick = async () => {
    dlg.close();
    const sh = await createShelf();
    if (sh) await apply(sh);
  };
  dlg.showModal();
}

// Borra libros de la app: también su audio descargado. Si alguno está sonando, primero se cierra.
async function deleteBooks(books) {
  const ids = new Set(books.map((b) => b.id));
  if (R.book && ids.has(R.book.id)) {
    clearTimeout(saveTimer);
    R.book = null; // así cerrar no vuelve a guardar su posición (y no lo "revive")
    closeBook();
  }
  if (books.some((b) => b.guide)) { settings.guideRemoved = true; saveSettings(); }
  for (const b of books) {
    if (DLS.list.some((d) => d.book === b.id)) await removeDownloads(b).catch(() => {});
    await discard(b.id);
    await db.remove(b.id);
  }
}

async function deleteSelected() {
  const books = selectedBooks();
  if (!books.length) return;
  const names = books.slice(0, 3).map((b) => `“${b.title}”`).join(', ') + (books.length > 3 ? ` y ${books.length - 3} más` : '');
  if (!confirm(`¿Eliminar ${plural(books.length, 'libro', 'libros')} de Aedovox (${names})?\n\nSe borran de este navegador el archivo, el progreso y las notas. No se puede deshacer.`)) return;
  await deleteBooks(books);
  toast(`${plural(books.length, 'libro eliminado', 'libros eliminados')}.`);
  setSelecting(false);
  renderLibrary();
}

/* =========================================================
   Voces (Web Speech API, voces del sistema)
   ========================================================= */
const NOVELTY = /^(albert|bad news|bahh|bells|boing|bubbles|cellos|wobble|fred|good news|jester|junior|organ|superstar|ralph|trinoids|whisper|zarvox|grandma|grandpa|rocko|shelley|sandy|eddy|flo|reed|buenas noticias|malas noticias|burbujas|campanas|(ó|o)rgano|susurro|superestrella|violonchelos|bamboleo|trinoides)\b/i;
const voiceScore = (v) =>
  /premium|neural|natural/i.test(v.name) ? 4
  : /enhanced|mejorada|google|microsoft/i.test(v.name) ? 3
  : /m(ó|o)nica|paulina|diego|jorge|juan|isabela|ava|zoe|evan|samantha|daniel|karen|moira|tessa|alex|luciana|felipe|francisca|thalita|antonio/i.test(v.name) ? 2
  : 1;

function voicesFor(lang) {
  return (localSpeech?.getVoices() || []).filter(v=>v.localService===true)
    .filter((v) => v.lang.toLowerCase().startsWith(lang) && !NOVELTY.test(v.name))
    // En portugués, primero las de Brasil (Luciana, Felipe…) y después las de Portugal.
    .sort((a, b) => (lang === 'pt' ? /br/i.test(b.lang) - /br/i.test(a.lang) : 0) || voiceScore(b) - voiceScore(a) || a.name.localeCompare(b.name));
}

// Voces neuronales (Kokoro) y clonadas ("Mis voces"), servidas por server.py.
// Si el servidor no está, quedan las voces del sistema.
const neural = { voices: [], my: [], clone: { available: false, ready: false, error: null } };
let voicesTimer;
let voicesPolls = 0;
async function loadVoices() {
  const wasReady = neural.clone.ready;
  try {
    const d = await (await fetch('/api/voices')).json();
    neural.voices = d.engine ? d.voices : [];
    neural.my = d.my_voices || [];
    neural.clone = d.clone || neural.clone;
  } catch { /* servidor estático: solo voces del sistema */ }
  if (R.book) fillVoiceSelect();
  renderMyVoices();
  // Mientras el motor de clonación carga, seguimos consultando.
  clearTimeout(voicesTimer);
  // El motor de clonación tarda en arrancar: seguimos consultando hasta que esté listo
  // (hasta ~5 min, o mientras "Mis voces" esté abierto) y entonces preparamos el audio.
  const c = neural.clone;
  const dialogOpen = document.querySelector('#voices-dlg')?.open;
  if (c.ready && !wasReady) {
    if (R.book) { warmClone(); prepareAhead(); } else preloadLastBook();
  }
  if (!c.ready && !c.error && (++voicesPolls < 60 || dialogOpen)) voicesTimer = setTimeout(loadVoices, 5000);
}
loadVoices();

const LANG_NAME = { es: 'español', en: 'inglés', pt: 'portugués' };
const isNeuralEngine = (e) => e==='chatterbox'||e==='piper'|| e === 'kokoro' || e === 'clone' || e === 'pocket';

// Opciones de voz para un idioma: { value: 'c:id' | 'k:id' | 's:uri', label, engine, id?, voice? }
// Las voces clonadas hablan los dos idiomas; leen mejor el idioma para el que tienen muestra propia.
function voiceOptions(lang) {
  const c = neural.my.map((v) => {
    const langs = v.langs?.length ? v.langs : ['es'];
    const native = langs.includes(lang);
    return {
      value: `c:${v.id}`, engine: v.engine || 'clone', id: `c:${v.id}`, native,
      label: `${v.name} · ${langs.map((l) => LANG_NAME[l]).join(' + ')}`
        + (native ? '' : ` (también lee en ${LANG_NAME[lang]})`)
        + (neural.clone.ready || v.engine ? '' : ' (cargando motor…)'),
    };
  }).sort((a, b) => b.native - a.native);
  const k = neural.voices.filter((v) => v.lang === lang)
    .map((v) => ({ value: `k:${v.id}`, label: v.name, engine: v.engine || 'kokoro', id: v.id, group: v.group || 'Voces neuronales (Kokoro)' }));
  return { c, k, sys: [] };
}

function pickVoice(lang) {
  const { c, k, sys } = voiceOptions(lang);
  const saved = settings.voices[lang] || '';
  return initialVoice(lang,saved,k,c);
}

function updateExpression(voice){
  const enabled=['chatterbox','kokoro','piper'].includes(voice?.engine);
  $('#expr').classList.toggle('supported',enabled);
  return enabled;
}
function fillVoiceSelect() {
  const { c, k, sys } = voiceOptions(R.lang);
  const sel = $('#voice');
  const group = (label, opts) => {
    const g = document.createElement('optgroup');
    g.label = label;
    for (const o of opts) {
      const el = document.createElement('option');
      el.value = o.value;
      el.textContent = o.label;
      g.append(el);
    }
    return g;
  };
  sel.replaceChildren();
  if (c.length) sel.append(group('Mis voces', c));
  const groups = new Map(); // en la web: Pocket y Kokoro
  for (const o of k) groups.set(o.group, [...(groups.get(o.group) || []), o]);
  for (const [label, opts] of groups) sel.append(group(label, opts));
  if (sys.length) sel.append(group('Voces del sistema', sys));
  const v = pickVoice(R.lang);
  updateExpression(v);
  if (v) sel.value = v.value;
  else sel.innerHTML = '<option>No hay voces para este idioma</option>';
}


/* ---------- Audio de Kokoro: caché + precarga ---------- */
import {checkedAudio,playClip} from './src/timeline.js';
let pausedClip,playingKey;
const audio = new Audio();
audio.preservesPitch = true;
const ttsCache = new Map();
const ttsMarks = new Map(); // audio → cuándo empieza cada palabra (modo TDAH)

// Pausa en comas y punto y coma (segundos) según la expresividad.
const CLAUSE_PAUSE = { sutil: 0.05, equilibrada: 0.12, expresiva: 0.22 };

async function ttsError(r) {
  const msg = await r.json().then((j) => j.error, () => null);
  return new Error(msg || `el servidor respondió ${r.status}`);
}

const clipSeconds=new Map();
const ttsDone = new Set(); // claves de las frases ya listas para sonar
function clearTTS() {
 for(const job of ttsCache.values())job.then(url=>{URL.revokeObjectURL(url);ttsMarks.delete(url)},()=>{});
 ttsCache.clear(); ttsDone.clear(); clipSeconds.clear();
}
function ttsKey(original, voice, speed, lang = R.lang) {
  const mode=voice.startsWith('c:')?window.VOZ_WEB.personalEngine():voice.startsWith('pi:')?'piper2':'';
  const variant=window.AV_DESKTOP&&lang==='es'&&mode==='chatterbox'&&neural.my.find(v=>'c:'+v.id===voice)?.acento==='general'?'mtl|':'';
  return `${variant}${mode}${settings.latin?1:0}|${voice}|${speed.toFixed(2)}|${CLAUSE_PAUSE[settings.expr] ?? 0.12}|${settings.expr}|${lang}|${spoken(original)}`;
}
// ahead: se pide por adelantado (en la web, se puede soltar si saltás a otra parte).
function fetchTTS(original, voice, speed, lang = R.lang, ahead = false, book = R.book?.id) {
  const text = spoken(original);
  const clause_pause = CLAUSE_PAUSE[settings.expr] ?? 0.12;
  const expr = settings.expr;
  const key = ttsKey(original, voice, speed, lang);
  if (!ttsCache.has(key)) {
    const job = lookup(book,key).catch(()=>null).then(hit=>hit||fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, voice, speed, clause_pause, expr, lang, book, key, ahead, latin:settings.latin, temporary:!!R.book?.temp }),
    }))
      .then(async (r) => {
        if (!r.ok) throw await ttsError(r);
        const clip=await checkedAudio(await r.blob());
        const url=URL.createObjectURL(clip);
        if(window.AV_DESKTOP&&clip.type.includes("wav"))clipSeconds.set(key,(clip.size-44)/48000);
        const marks = r.headers.get('X-Marcas'); // cuándo empieza cada palabra (para el modo TDAH)
        if (marks) ttsMarks.set(url, marks.split(',').map(Number));
        ttsDone.add(key);
        return url;
      });
    job.catch(() => {if(ttsCache.get(key)===job)ttsCache.delete(key)});
    ttsCache.set(key, job);
    while (ttsCache.size > 30) {
      const [oldKey, oldJob] = ttsCache.entries().next().value;
      ttsCache.delete(oldKey);
      ttsDone.delete(oldKey);clipSeconds.delete(oldKey);
      oldJob.then((u) => { URL.revokeObjectURL(u); ttsMarks.delete(u); }, () => {});
    }
  }
  return ttsCache.get(key);
}

// Velocidad: Kokoro admite 0.5–2×; por encima, el resto se aplica al reproducir (sin cambiar el tono).
// Las voces clonadas se generan a velocidad normal y se aceleran al reproducir.
function neuralSpeed(text, engine = 'kokoro') {
  const target = settings.rate * prosody(text, settings.expr).rate;
  // Clonadas y Pocket: velocidad al reproducir. En la web, a velocidad normal se deja el audio como es: el celular lo estira feo.
  if (engine !== 'kokoro') return { ks: 1, playback: IS_WEB && settings.rate === 1 ? 1 : target };
  // En la web Kokoro habla directamente a la velocidad justa (y el celular no tiene que estirar nada).
  const steps = IS_WEB ? 100 : 20;
  const ks = Math.round(Math.min(2, Math.max(0.5, target)) * steps) / steps;
  return { ks, playback: Math.abs(target / ks - 1) < 0.011 && IS_WEB ? 1 : target / ks };
}

// Safari exige un gesto del usuario para reproducir audio: "desbloqueamos" el elemento al tocar ▶.
const SILENCE = 'data:audio/wav;base64,UklGRsQAAABXQVZFZm10IBAAAAABAAEAQB8AAIA+AAACABAAZGF0YaAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA';
function unlockAudio() {

  if (audio.src) return;
  audio.src = SILENCE;
  audio.play().catch(() => {});
}

// ¿La frase ya está preparada con la voz clonada? Devuelve su audio o null, sin esperar a que se genere.
async function cachedClone(text, voice) {
  const r = await fetch('/api/tts', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text: spoken(text), voice, lang: R.lang, expr: settings.expr, cached_only: true, book: R.book?.id }),
  });
  return r.status === 200 ? URL.createObjectURL(await r.blob()) : null;
}

// Divide una frase larga en un comienzo corto (hasta una coma, o ~5 palabras) y el resto.
function splitHead(text) {
  if (text.length <= 30) return [text];
  const m = text.slice(10, 34).match(/^.*?[,;:—]\s/);
  let cut = m ? 10 + m[0].length : -1;
  if (cut < 0) {
    const words = text.split(' ');
    cut = words.slice(0, 4).join(' ').length + 1;
  }
  const head = text.slice(0, cut).trim(), tail = text.slice(cut).trim();
  return tail.length >= 8 && head.length >= 8 ? [head, tail] : [text];
}

function upcoming(n) {
  const out = [];
  let { page, s } = R;
  while (out.length < n && page < R.pages.length) {
    s++;
    if (s >= R.pages[page].length) { page++; s = -1; continue; }
    out.push(R.pages[page][s]);
  }
  return out;
}

/* ---------- Colchón (web): la voz se genera en el propio equipo, así que se prepara texto por adelantado ---------- */
// Un celular puede tardar casi tanto en preparar una frase como en leerla. Antes de empezar (o si se quedó sin audio)
// se junta lo necesario para no cortarse: poco en un equipo rápido, más en uno lento.
const IS_WEB = document.documentElement.classList.contains('web');
const BUFFER_MAX_MS = 15000;
const engineSpeed = (engine) => window.VOZ_WEB?.speed?.[engine] || 0; // 0: todavía no se midió

function aheadTexts(engine) {
  if(engine==='chatterbox'&&window.AV_DESKTOP)return upcoming(16);
  if (!IS_WEB) return upcoming(engine === 'clone' ? 3 : 2);
  const v = engineSpeed(engine);
  const want = blood.buffer(v,settings.rate);
  const out = [];
  let chars = 0;
  for (const t of upcoming(engine==='chatterbox'?4:16)) { if (chars >= want) break; out.push(t); chars += t.length; }
  return out;
}

// ¿Si empieza a sonar ahora, cada frase va a llegar a tiempo? items: { len, done, playback } en orden.
function desktopQueue(current){
  const rows=[];
  let chars=0;
  for(const text of [current,...aheadTexts('chatterbox')]){
    const v=studio.narrator(text)||pickVoice(R.lang);
    if(!v)break;
    const {ks:speed,playback}=neuralSpeed(text,v.engine);
    rows.push({text,voice:v.id,speed,playback,key:ttsKey(text,v.id,speed)});
    chars+=text.length;
    if(chars>=1500)break;
  }
  return rows;
}

// Reunir una reserva al arrancar o después de un salto. La cola sigue trabajando al reproducir.
async function desktopBuffer(token,rows,jobs){
  const status=$('#desktop-prep'),start=performance.now();
  const target=Math.min(rows.length,6);
  let seconds=0;
  for(let i=0;i<target;i++){
    if(token!==R.token||!R.playing)return;
    const wait=24000-(performance.now()-start);
    if(wait<=0||seconds>=12)return;
    if(!ttsDone.has(rows[i].key)){
      status.hidden=false;
      status.textContent='Chatterbox · Preparando lectura continua… '+Math.round(seconds)+' s listos';
      let timer;
      try{await Promise.race([jobs[i],new Promise(resolve=>{timer=setTimeout(resolve,wait)})])}
      catch{return}
      finally{clearTimeout(timer)}
    }
    if(!ttsDone.has(rows[i].key))return;
    seconds+=(clipSeconds.get(rows[i].key)||rows[i].text.length/CHARS_PER_SEC)/rows[i].playback;
  }
}

function flowsWell(items, speed) {
  let made = 0, played = 0; // segundos desde ahora
  for (const x of items) {
    const secs = x.len / CHARS_PER_SEC;
    if (!x.done()) { made += (secs / speed) * 1.25; if (made > played) return false; }
    played += secs / x.playback;
  }
  return true;
}

async function fillBuffer(token, engine, items, jobs) {
  const t0 = performance.now();
  let told = false;
  for (let i = 1; i < jobs.length; i++) {
    if (flowsWell(items, engineSpeed(engine) || 1)) return;
    const left = BUFFER_MAX_MS - (performance.now() - t0);
    if (left <= 0) return;
    if (!told && i > 1) { told = true; toast('Preparando audio por adelantado para que no se corte…', 4000); }
    await Promise.race([jobs[i].catch(() => {}), new Promise((r) => setTimeout(r, left))]);
    if (token !== R.token) return;
  }
}

/* =========================================================
   Expresividad: ajusta tono, ritmo y pausas frase a frase
   según la puntuación (preguntas, exclamaciones, incisos…).
   ========================================================= */
function prosody(s, level) {
  const end = s.replace(/["”»)\]\s]+$/, '');
  const question = /\?$/.test(end);
  const exclaim = /!$/.test(end);
  const aside = /^[("“«—]/.test(s);
  const trailing = /(…|\.\.\.)$/.test(end);
  const colon = /[:;]$/.test(end);
  const short = s.length < 45;

  if (level === 'sutil') return { rate: 1, pitch: 1, pause: 60 + (colon ? 120 : 0) };

  const k = level === 'expresiva' ? 1 : 0.45;
  let rate = 1, pitch = 1, pause = level === 'expresiva' ? 360 : 200;
  if (question) { pitch += 0.18 * k; pause += 120 * k; }
  if (exclaim) { pitch += 0.12 * k; rate += 0.07 * k; pause += 100 * k; }
  if (aside) { pitch -= 0.08 * k; rate -= 0.05 * k; }
  if (short && !question && !exclaim) { rate -= 0.07 * k; pause += 80 * k; }
  if (s.length > 180) rate += 0.03 * k;
  if (trailing) pause += 350 * k;
  if (colon) pause += 180 * k;
  if (level === 'expresiva') {
    // micro-variación de tono entre frases para que no suene monótono
    let h = 0;
    for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 997;
    pitch += ((h % 5) - 2) * 0.02;
  }
  return { rate, pitch, pause };
}

/* =========================================================
   Lector
   ========================================================= */
// started: ya se dio play en este libro (recién ahí se prepara audio con voces clonadas).
// minimized: el libro sigue sonando mientras recorrés la biblioteca · notes: subrayados, notas y marcadores.
const R = { book: null, pages: [], page: 0, s: 0, lang: 'es', playing: false, token: 0, timer: 0, utter: null, pdf: null, showPdf: false, started: false, sinceSync: 0, minimized: false, notes: { bookmarks: [], highlights: [] } };

async function openBook(id, autoplay = false) {
  if (R.book?.id === id && R.minimized) { // es el que está sonando: volver a él sin cortar
    restoreBook();
    if (autoplay && !R.playing) play();
    return;
  }
  if (R.book) { // otro libro seguía sonando en segundo plano
    stop();
    clearTimeout(prepTimer);
    R.minimized = false;
    updateNowPlaying();
  }
  const book = (await db.books()).find((b) => b.id === id);
  if (!book) return;
  navigation.reset();
  R.book = book; studio.reset();
  R.pages = (await db.getText(id)) || [];
  R.notes = await db.getNotes(id).catch(() => ({ bookmarks: [], highlights: [] }));
  R.page = Math.min(book.pos.page, Math.max(R.pages.length - 1, 0));
  if (book.pageChars?.length !== R.pages.length) book.pageChars = pageCharsOf(R.pages);
  R.started = false;
  R.sinceSync = 0;
  R.s = book.pos.s;
  // Idioma guardado que no es el del texto (se elegía sin querer junto con la voz): se corrige solo.
  const sure = sureLang(textSamples(R.pages));
  if (wrongLang(book.lang, sure)) {
    if (book.prefs && !book.prefs.voice?.startsWith('c:')) delete book.prefs.voice; // era una voz del otro idioma; las clonadas siguen
    book.lang = sure;
  }
  R.lang = book.lang;
  R.pdf?.destroy();
  R.pdf = null;
  book.lastOpenedAt = Date.now();
  db.putBook(book);

  $('#library').hidden = true;
  $('#reader').hidden = false;
  $('#reader-title').textContent = book.title;
  $('#lang').value = R.lang;
  $('#av-pdf-review').hidden=$('#toggle-view').hidden = !isPdf(book);
  if (!isPdf(book) && R.showPdf) $('#toggle-view').click();
  applyBookPrefs(book);
  endStudy();
  R.chapters = chapterList(book, R.pages);
  ensureToc(book).then(() => { if (R.book === book) { R.chapters = chapterList(book, R.pages); mediaInfo(); } });
  fillVoiceSelect();
  renderPage();
  pollPrep();
  warmClone();
  studio.line();
  if (autoplay) play();
  showPlayerTip();
  if(!autoplay) primeOpening(book);

}

// Primer libro propio terminado (no la guía ni un texto pegado): una tarjetita para apoyar, una sola vez.
async function primeOpening(book){
  // Preparar solamente si el paquete está completo. No iniciar descargas al abrir libros.
  const {lang,page,s}=R;
  const text=R.pages[page]?.[s];
  if(!text)return;
  const choice=studio.narrator(text)||pickVoice(lang);
  if(window.AV_DESKTOP&&choice?.engine!=='chatterbox')window.VOZ_WEB.keep([]);
  if(window.AV_DESKTOP&&choice?.engine==='chatterbox'){
    const rows=desktopQueue(text);
    window.VOZ_WEB.keep(rows.map(r=>r.key));
    for(const row of rows)fetchTTS(row.text,row.voice,row.speed,lang,true).catch(()=>{});
    return;
  }
  if(navigator.connection?.saveData||document.hidden||!choice||choice.engine==='chatterbox'||choice.value.startsWith('c:'))return;
  try{
    const {files}=await (await fetch('/packs.json')).json();
    const p=choice.engine==='piper'?choice.id.slice(3):choice.engine==='pocket'?lang:'ko';
    const group=files.filter(f=>f.pack===p);
    const cache=await caches.open(choice.engine==='piper'?'av-'+p:p==='ko'?'voz-alta-modelo-v1':'aedovox-pocket-v1');
    const keys=new Set((await cache.keys()).map(r=>new URL(r.url).pathname));
    if(!group.length||group.some(f=>!keys.has(f.url)))return;
    if(book!==R.book||R.playing||lang!==R.lang||page!==R.page||s!==R.s||document.hidden)return;
    await fetchTTS(text,choice.id,neuralSpeed(text,choice.engine).ks,lang,true);
  }catch{/* El botón Reproducir reintenta y muestra cualquier error. */}
}
function maybeAskSupport(book) {
  if (book.guide || book.source === 'pegado' || book.temp || settings.askedSupport) return;
  if (!window.VOZ_DONATE?.ways) return;
  settings.askedSupport = Date.now();
  saveSettings();
  const box = $('#finish-ask');
  box.hidden = false;
  const close = () => { box.hidden = true; };
  $('#finish-x').onclick = close;
  $('#finish-no').onclick = close;
  $('#finish-yes').onclick = () => { close(); window.VOZ_DONATE.open(); };
}

// Cada libro conserva su propio aviso. La ayuda siempre queda disponible.
function showPlayerTip(force=false) {
  guide.open(R.book,force);
}
$('#av-help').onclick=()=>showPlayerTip(true);

function closeBook() {
  navigation.reset();
  guide.hide();
  stop();
  if(window.AV_DESKTOP)window.VOZ_WEB.keep([]);
  clearTimeout(prepTimer);
  cancelPrep();
  if (R.book?.temp) db.remove(R.book.id);
  R.pdf?.destroy();
  R.pdf = null;
  R.book = null;
  R.minimized = false;
  hideSelTools();
  updateNowPlaying();
  $('#reader').hidden = true;
  $('#library').hidden = false;
  renderLibrary();
}

function renderPage() {
  const textArea = $('#text');
  textArea.lang = R.lang;
  const sents = R.pages[R.page] || [];
  textArea.replaceChildren();
  if (!sents.length) {
    const p = document.createElement('p');
    p.className = 'empty-page';
    p.textContent = `Esta ${isPdf(R.book) ? 'página' : 'parte'} no tiene texto para leer (puede ser una imagen o estar en blanco).`;
    textArea.append(p);
    if (isPdf(R.book) && !document.documentElement.classList.contains('web')) {
      const b = el('button', 'btn small', 'Reconocer el texto (escaneo)');
      b.onclick = () => ocrExisting(b);
      textArea.append(b);
    }
  }
  sents.forEach((txt, i) => {
    const span = document.createElement('span');
    span.className = 's';
    // Títulos (renglón corto sin puntuación final, en libros que no son PDF): en su propio renglón.
    if (!isPdf(R.book) && txt.length < 90 && !/[.!?…:;,"”»)\]]$/.test(txt.trim())) span.classList.add('s-head');
    span.dataset.i = i;
    fillSentence(span, i);
    span.onclick = (e) => {
      if (selectedText()) return; // terminaste de seleccionar: no es un salto
      const mark = e.target.closest('mark.hl');
      if (mark) { openHighlight(mark.dataset.id); return; }
      jumpTo(R.page, i);
    };
    textArea.append(span);
  });
  updateBookmarkBtn();
  navigation.sync();
  $('.reader-main').scrollTop = 0;
  updateLabels();
  highlight();
  if (R.showPdf) renderPdfPage();
}

function highlight() {
  document.querySelectorAll('#text .s.on').forEach((n) => n.classList.remove('on'));
  const cur = document.querySelector(`#text .s[data-i="${R.s}"]`);
  if (cur) {
    cur.classList.add('on');
    const busy = Date.now() < userBusyUntil || selectedText() || $('#hl-dlg').open || !$('#sel-tools').hidden;
    if (!R.showPdf && !R.minimized && !busy) cur.scrollIntoView({ block: 'center', behavior: window.VOZ_A11Y?.reduceMotion() ? 'auto' : 'smooth' });
  }
  updateNowPlaying();
  mSync();
}

function progressOf() {
  const b = R.book;
  if (!b.total) return 0;
  let before = 0;
  for (let i = 0; i < R.page; i++) before += b.counts[i];
  return Math.min(1, (before + R.s) / b.total);
}

function updateLabels() {
  studio.line();
  const pos = { page: R.page, s: R.s };
  const mode = settings.progView || 'smart';
  const last = R.pages.length - 1;
  const ended = R.book.progress >= 0.999 && R.page >= last && R.s >= (R.pages[last]?.length || 1) - 1;
  const p = ended ? 1 : progressOf();
  const t = mode === 'smart' && bookTimes({ ...R.book, progress: p }, pos, R.pages);
  if (t) {
    const left = t.total - t.done;
    const parts = [`${Math.round(p * 100)}% completado`, ended ? 'Terminado' : left < 30 ? 'Casi terminado' : `Quedan aproximadamente ${dur(left)}`];
    const ch = chapterClock();
    if (ch) parts.push(ch);
    $('#page-label').textContent = parts.join(' · ');
  } else {
    const prog = mode === 'pct' || mode === 'smart' ? `${Math.round(p * 100)}%` : progLabel({ ...R.book, progress: p }, pos, R.pages);
    $('#page-label').textContent = `${unit(R.book, true)} ${R.page + 1} de ${R.pages.length} · ${prog}`;
  }
  $('#page-label').title = PROG_HINT[mode];
  mSync();
}

// Dentro del capítulo: "12:34 / 28:15" (solo si el libro tiene más de un capítulo).
function chapterClock() {
  if ((R.chapters?.length || 0) < 2) return '';
  const c = chapterAt(R.page, R.s);
  if (!c?.chars) return '';
  const cps = CHARS_PER_SEC * (R.book.prefs?.rate || settings.rate || 1);
  const done = rangeTexts(R.pages, c, { page: R.page, s: R.s }).reduce((a, x) => a + x.length, 0);
  return `${c.generated ? 'Parte' : 'Capítulo'} ${clock(done / cps)} / ${clock(c.chars / cps)}`;
}

let saveTimer;
function savePosition(now = false, closing = false) {
  const b = R.book;
  if (!b) return;
  b.pos = { page: R.page, s: R.s };
  b.progress = progressOf();
  b.lastOpenedAt = Date.now();
  clearTimeout(saveTimer);
  if (b.temp) return; // texto pegado sin guardar: no se guarda nada (y así no "revive" al borrarlo)
  if (closing) db.savePos(b);
  else if (now) db.putBook(b);
  else saveTimer = setTimeout(() => db.putBook(b), 400);
}

let pendingPdf;
async function loadPdf() {
  if (R.pdf) return R.pdf;
  const book = R.book;
  if (pendingPdf?.book === book) return pendingPdf.promise;
  const promise = (async () => {
    const blob = await db.getFile(book.id);
    const pdf = await pdfjs.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
    if (R.book !== book) { pdf.destroy(); return null; }
    return R.pdf = pdf;
  })();
  pendingPdf = {book,promise};
  try { return await promise; }
  finally { if (pendingPdf?.promise === promise) pendingPdf = null; }
}

async function renderPdfPage() {
  const wrap = $('#pdf-wrap');
  const pdf = await loadPdf();
  if (!pdf) return;
  const page = await pdf.getPage(R.page + 1);
  const vp1 = page.getViewport({ scale: 1 });
  const scale = Math.min(2, (Math.min(wrap.clientWidth || 800, 1000) / vp1.width)) * (window.devicePixelRatio || 1);
  const vp = page.getViewport({ scale });
  const canvas = $('#pdf-canvas');
  canvas.width = vp.width;
  canvas.height = vp.height;
  canvas.style.width = `${vp.width / (window.devicePixelRatio || 1)}px`;
  await page.render({ canvasContext: canvas.getContext('2d'), viewport: vp }).promise;
}

/* ---------- Reproducción ---------- */
// Tres estados a la vista: Preparando (la voz todavía no suena) → Reproduciendo → Pausado.
const playState = () => (!R.playing ? 'paused' : $('#play').classList.contains('loading') ? 'preparing' : 'playing');
const PLAY_LOOK = {
  paused: ['▶', 'Reproducir'], playing: ['❚❚', 'Pausar'], preparing: ['', 'Preparando la voz… (tocá para detener)'],
};
function paintPlay(b, state = playState()) {
  const [glyph, label] = PLAY_LOOK[state];
  if (b.dataset.state !== state) {
    b.dataset.state = state;
    if (state === 'preparing') b.innerHTML = '<span class="spin" aria-hidden="true"></span>';
    else b.textContent = glyph;
  }
  b.setAttribute('aria-label', label);
  b.title = label;
}
function setLoading(on) {
  $('#play').classList.toggle('loading', on);
  setPlayButton();
}
function setPlayButton() {
  studio.line();
  for (const b of [$('#play'), $('#np-play')]) paintPlay(b);
  mediaInfo();
  mSync();
  if (R.minimized) refreshContinue(); // en la biblioteca: en pausa vuelve el aviso de "Continuar"
}

/* ---------- Teclas de música, auriculares y Centro de control ---------- */
function mediaInfo() {
  if (!('mediaSession' in navigator)) return;
  const ms = navigator.mediaSession;
  if (!R.book) { ms.metadata = null; ms.playbackState = 'none'; return; }
  const ch = chapterAt(R.page, R.s);
  ms.metadata = new MediaMetadata({
    title: R.book.title,
    artist: R.book.author || 'Aedovox',
    album: ch?.title || `${unit(R.book)} ${R.page + 1}`,
    artwork: R.book.cover ? [{ src: R.book.cover, sizes: '400x600', type: 'image/jpeg' }] : [],
  });
  ms.playbackState = R.playing ? 'playing' : 'paused';
}
if ('mediaSession' in navigator) {
  const nativeTrack=()=>document.querySelector('#av-native:not([hidden])');
  const actions = {
    play: () => { if(nativeTrack())return nativeTrack().play();if (R.book && !R.playing) play(); },
    pause: () => { if(nativeTrack())return nativeTrack().pause();if (R.playing) stop(); },
    stop: () => { if(nativeTrack())return nativeTrack().pause();if (R.playing) stop(); },
    previoustrack: () => { if (R.book) stepSentence(-1); },
    nexttrack: () => { if (R.book) stepSentence(1); },
    seekbackward: () => nativeTrack()?nativeTrack().currentTime-=15:studio.seek(-15),
    seekforward: () => nativeTrack()?nativeTrack().currentTime+=15:studio.seek(15),
  };
  for (const [a, fn] of Object.entries(actions)) {
    try { navigator.mediaSession.setActionHandler(a, fn); } catch { /* acción no soportada */ }
  }
}

function play() {
  if (!R.book) return;
  unlockAudio();
  if (!R.book.total) { toast('Este archivo no tiene texto para leer.'); return; }
  R.started = true;
  if (!R.book.playedAt) { R.book.playedAt = Date.now(); db.patchBook(R.book.id, { playedAt: R.book.playedAt }); }
  R.fastStart = true; // con voz clonada, la preparación arranca cuando ya suena el primer audio
  if (pickVoice(R.lang)?.engine === 'clone') cancelPrep(); // lo que se preparaba en otra parte del libro, se suelta
  R.playing = true;
  setPlayButton();
  speakCurrent();
  if (!tracked.has(R.book.id)) { tracked.add(R.book.id); track('escuchar', { motor: pickVoice(R.lang)?.engine || 'ninguno', idioma: R.lang }); }
}

function stop() {
  R.playing = false;
  R.flowing = false;
  $('#desktop-prep').hidden=true;
  $('#play').classList.remove('loading');
  R.token++;
  clearTimeout(R.timer);
  localSpeech?.cancel();
  const clock=audio;
  if(playingKey)pausedClip={key:playingKey,at:clock.currentTime};
  playingKey=null;
  audio.pause();
  setPlayButton();
  savePosition(true);
}

function restartIfPlaying() {
  if (!R.playing) return;
  stop();
  play();
}

// Saltea páginas vacías hacia adelante. Devuelve false al llegar al final.
function normalizeForward() {
  while (R.page < R.pages.length && R.s >= (R.pages[R.page]?.length || 0)) {
    R.page++;
    R.s = 0;
  }
  return R.page < R.pages.length;
}

function speakCurrent() {
  const token = ++R.token;
  const startPage = R.page;
  if (!normalizeForward()) {
    R.page = R.pages.length - 1;
    R.s = Math.max(0, R.pages[R.page].length - 1);
    R.playing = false;
    setPlayButton();
    R.book.progress = 1;
    if (!R.book.finishedAt) R.book.finishedAt = Date.now();
    db.putBook(R.book);
    updateLabels();
    toast('Fin del documento 🎉');
    maybeAskSupport(R.book);
    return;
  }
  if (R.page !== startPage) renderPage();
  else highlight();
  updateLabels();

  const text = R.pages[R.page][R.s];
  R.sentAt = performance.now(); // para el modo TDAH: qué palabra va
  R.wordAt = -1;
  const mod = prosody(text, settings.expr);
  const choice = studio.narrator(text) || pickVoice(R.lang);

  const next = () => {
    if (token !== R.token || !R.playing) return;
    playingKey=null;
    studio.completed(text);
    if (studyNext(token)) return; // repetir un pasaje o repasar subrayados
    R.s++;

    savePosition();
    if (SLEEP.chapter && startsChapter(R.page, R.s)) { // temporizador: "al terminar el capítulo"
      setSleep(0, true);
      stop();
      toast('Terminó el capítulo: la lectura quedó en pausa. 🌙', 6000);
      return;
    }
    if(isNeuralEngine(choice?.engine))speakCurrent();
    else R.timer=setTimeout(speakCurrent,mod.pause/Math.max(settings.rate,0.5));
  };

  // Con voz clonada, la ventana de preparación avanza con la lectura (se renueva cada 8 frases).
  if (choice?.engine === 'clone' && ++R.sinceSync >= 8) prepareAhead();

  if (isNeuralEngine(choice?.engine)) {
    const { playback } = neuralSpeed(text, choice.engine);
    const fastStart = R.fastStart && choice.engine === 'clone';
    R.fastStart = false;
    const tts = (t, ahead = false) => fetchTTS(t, choice.id, neuralSpeed(t, choice.engine).ks, R.lang, ahead);
    // Precarga las próximas frases mientras suena esta.
    const follow = () => {const list=aheadTexts(choice.engine); if(!R.notes.cast?.length)return list; const cut=list.findIndex(t=>(studio.narrator(t)||pickVoice(R.lang))?.value!==choice.value);return cut<0?list:list.slice(0,cut)};
    const prefetch = () => follow().map((t) => { const j = tts(t, true); j.catch(() => {}); return j; });
    const fail = (err) => {
      if (token !== R.token) return;
      setLoading(false);
      if (err.message === 'cancelada') { stop(); toast('Descarga cancelada. Tocá ▶ cuando quieras volver a intentarlo.', 5000); return; }
      console.warn(err);
      stop();
      toast(`No pude generar la voz (${err.message}). Probá con otra voz o recargá la página.`, 8000);
    };
    // Reproduce una lista de trozos de la misma frase, uno tras otro.
    // late: las frases siguientes se piden recién cuando llega este audio (así no le ganan el turno).

    const playParts = (jobs, i = 0, late = false) => jobs[i]()
      .then((url) => {
        if (token !== R.token || !R.playing) return;
        if (i + 1 < jobs.length) jobs[i + 1](); // el resto se pide apenas llega el primer trozo
        else if (late) { prefetch(); prepareAhead(); }
        setLoading(false);
        const key=JSON.stringify([R.book.id,R.page,R.s,ttsKey(text,choice.id,neuralSpeed(text,choice.engine).ks)]);
        const offset=pausedClip?.key===key?pausedClip.at:0;
        pausedClip=null;
        playingKey=key;
        R.srcKey=R.page+':'+R.s;
        return playClip(audio,{url,offset,rate:playback,valid:()=>token===R.token&&R.playing,fail,
          finish:()=>i+1<jobs.length?playParts(jobs,i+1,late).catch(fail):next()});
      });
    const once = (fn) => { let p; return () => (p ??= fn()); };
    setLoading(true);

    if(window.AV_DESKTOP&&choice.engine==='chatterbox'){
      const rows=desktopQueue(text);
      window.VOZ_WEB.keep(rows.map(r=>r.key));
      const continuous=R.flowing&&ttsDone.has(rows[0].key);
      R.flowing=false;
      if(!ttsDone.has(rows[0].key)){
        $('#desktop-prep').hidden=false;
        $('#desktop-prep').textContent='Chatterbox · Preparando la voz…';
      }
      const jobs=rows.map((r,i)=>{
        const job=fetchTTS(r.text,r.voice,r.speed,R.lang,i!==0);
        job.catch(()=>{});
        return job;
      });
      playParts([once(async()=>{
        const url=await jobs[0];
        if(!continuous&&!pausedClip)await desktopBuffer(token,rows,jobs);
        if(token===R.token)$('#desktop-prep').hidden=true;
        return url;
      })]).then(()=>{if(token===R.token)R.flowing=true}).catch(fail);
      return;
    }
    if (IS_WEB) {
      const list = [text, ...follow()];
      const keys = list.map((t) => ttsKey(t, choice.id, neuralSpeed(t, choice.engine).ks));
      window.VOZ_WEB?.keep?.(keys);
      const ready = ttsDone.has(keys[0]) && R.flowing; // venía sonando y esta frase ya está: sigue de largo
      R.flowing = false;
      const now = tts(text);
      const jobs = [now, ...prefetch()];
      const upcomingText=upcoming(list.length)[list.length-1];
      if(upcomingText&&R.notes.cast?.length){
        const v=studio.narrator(upcomingText)||pickVoice(R.lang);
        if(v?.id&&v.value!==choice.value)fetchTTS(upcomingText,v.id,neuralSpeed(upcomingText,v.engine).ks,R.lang,true).catch(()=>{});
      }
      const items = list.map((t, i) => ({ len: t.length, done: () => ttsDone.has(keys[i]), playback: neuralSpeed(t, choice.engine).playback }));
      playParts([once(async () => {
        const url = await now;
        if (!ready&&!pausedClip&&!savedAudio(R.book.id)) await fillBuffer(token, choice.engine, items, jobs);
        return url;
      })]).then(() => { if (token === R.token) R.flowing = true; }).catch(fail);
      return;
    }
    if (!fastStart) {
      playParts([once(() => tts(text))]).catch(fail);
      prefetch();
      return;
    }
    // Arranque rápido con voz clonada: si la frase no está preparada, primero suena un trozo corto
    // (hasta la primera coma o unas 5 palabras, ~5 s de espera) mientras se genera el resto.
    cachedClone(text, choice.id).then((url) => {
      if (token !== R.token || !R.playing) return;
      const parts = url ? [text] : splitHead(text);
      const jobs = parts.map((t, k) => once(() => (k === 0 && url ? Promise.resolve(url) : tts(t))));
      return playParts(jobs, 0, true);
    }).catch(fail);
    return;
  }

  if (!choice?.voice?.localService) {stop();toast('Elegí una voz local o neuronal.');return;}
  const u = new SpeechSynthesisUtterance(spoken(text));
  const voice = choice?.voice;
  if (voice) u.voice = voice;
  u.lang = voice?.lang || ({ es: 'es-ES', en: 'en-US', pt: 'pt-BR' }[R.lang] || 'es-ES');
  u.rate = Math.max(0.3, Math.min(4, settings.rate * mod.rate));
  u.pitch = Math.max(0.5, Math.min(1.6, mod.pitch));
  let started = false;
  u.onstart = () => { started = true; };
  // Las voces del sistema avisan cada palabra que empiezan: el modo TDAH la marca justo.
  u.onboundary = (e) => {
    if (token !== R.token || e.name === 'sentence') return;
    R.wordAt = u.text.slice(0, e.charIndex).split(/\s+/).filter(Boolean).length;
    tracker.boundary();
  };
  u.onend = () => {
    if (token !== R.token || !R.playing) return;
    if (!started) {
      // El navegador "terminó" sin hablar: no tiene motor de voz utilizable.
      stop();
      toast('Este navegador no puede hablar. Abrí Aedovox en Safari o Chrome.', 8000);
      return;
    }
    next();
  };
  u.onerror = (e) => {
    if (e.error === 'interrupted' || e.error === 'canceled') return;
    console.warn('Error de voz', e.error);
    if (token === R.token && R.playing) { R.s++; speakCurrent(); }
  };
  R.utter = u; // evita que Safari descarte la frase antes de terminar
  speechSynthesis.speak(u);
}

function jumpTo(page, s) {
  const L = R.loop, V = R.review?.list[R.review.i];
  if (L && (page !== L.page || s < L.from || s > L.to)) endStudy();
  if (V && (page !== V.page || s < V.start.s || s > V.end.s)) endStudy();
  const was = R.playing;
  if (was) stop();
  const changed = page !== R.page;
  R.page = Math.max(0, Math.min(page, R.pages.length - 1));
  R.s = Math.max(0, s);
  if (changed) renderPage();
  else { highlight(); updateLabels(); }
  savePosition();
  if (was) play();
  else if(window.AV_DESKTOP)primeOpening(R.book);
}

function stepSentence(dir) {
  let { page, s } = R;
  s += dir;
  if (s < 0) {
    do { page--; } while (page >= 0 && !R.pages[page].length);
    if (page < 0) return;
    s = R.pages[page].length - 1;
  } else if (s >= (R.pages[page]?.length || 0)) {
    do { page++; } while (page < R.pages.length && !R.pages[page].length);
    if (page >= R.pages.length) return;
    s = 0;
  }
  jumpTo(page, s);
}

/* =========================================================
   Voz, velocidad y expresividad de cada libro
   ========================================================= */
function saveBookPrefs() {
  if (!R.book) return;
  R.book.prefs = { voice: settings.voices[R.lang], rate: settings.rate, expr: settings.expr };
  db.patchBook(R.book.id, { prefs: R.book.prefs });
}
function applyBookPrefs(book) {
  const p = book.prefs;
  if (p) {
    if (p.rate) settings.rate = p.rate;
    if (p.expr) settings.expr = p.expr;
    if (p.voice) settings.voices[book.lang] = p.voice;
  }
  $('#rate').value = settings.rate;
  $('#rate-out').textContent = `${Number(settings.rate).toFixed(1)}×`;
  $('#rate').setAttribute('aria-valuetext', `${Number(settings.rate).toFixed(1)}×`);
  const radio = document.querySelector(`#expr input[value="${settings.expr}"]`);
  if (radio) radio.checked = true;
}

/* =========================================================
   Ajustes de lectura: tamaño, letra, interlineado, ancho y tema
   ========================================================= */
const FONTS = {
  serif: 'var(--serif)',
  sans: 'var(--ui)',
  legible: '"Atkinson Hyperlegible", Verdana, "Trebuchet MS", sans-serif',
};
function applyReading() {
  const r = settings.reading;
  const st = document.documentElement.style;
  st.setProperty('--read-size', `${r.size}px`);
  st.setProperty('--read-font', FONTS[r.font] || FONTS.serif);
  st.setProperty('--read-lh', r.lh);
  st.setProperty('--read-width', `${r.width}px`);
  st.setProperty('--read-spacing', r.font === 'legible' ? '.02em' : 'normal');
  if (r.theme === 'auto') delete document.documentElement.dataset.theme;
  else document.documentElement.dataset.theme = r.theme;
  $('#size-out').textContent = r.size;
  updateThemeBtn();
  for (const seg of document.querySelectorAll('#read-pop .seg[data-key]')) {
    for (const b of seg.querySelectorAll('button')) b.setAttribute('aria-pressed', String(String(r[seg.dataset.key]) === b.dataset.v));
  }
}

// Tema de toda la app con un toque desde la biblioteca (el mismo de "Aa" en el lector):
// automático (como tu dispositivo) → claro → oscuro → sepia.
const THEMES = [
  ['auto', 'automático, como tu dispositivo', '<circle cx="10" cy="10" r="6.5" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 3.5a6.5 6.5 0 0 1 0 13z" fill="currentColor"/>'],
  ['light', 'claro', '<circle cx="10" cy="10" r="3.4" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M10 2.5v2M10 15.5v2M2.5 10h2M15.5 10h2M4.7 4.7l1.4 1.4M13.9 13.9l1.4 1.4M4.7 15.3l1.4-1.4M13.9 6.1l1.4-1.4" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/>'],
  ['dark', 'oscuro', '<path d="M15.8 12.6A6.6 6.6 0 0 1 7.4 4.2a6.6 6.6 0 1 0 8.4 8.4z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>'],
  ['sepia', 'sepia', '<rect x="4.5" y="3.5" width="11" height="13" rx="1.6" fill="#d9bf8f" stroke="currentColor" stroke-width="1.4"/><path d="M7 7.5h6M7 10h6M7 12.5h4" stroke="#6b4f2a" stroke-width="1.2" stroke-linecap="round"/>'],
];
function updateThemeBtn() {
  const b = document.getElementById('theme-btn');
  if (!b) return;
  const [, name, icon] = THEMES.find(([k]) => k === settings.reading.theme) || THEMES[0];
  b.innerHTML = `<svg viewBox="0 0 20 20" aria-hidden="true">${icon}</svg><span>Tema: ${name}</span>`; // en el pie, con su nombre
  b.title = `Tema: ${name}`;
  b.setAttribute('aria-label', `Tema: ${name}`);
}

function togglePop(pop, anchor) {
  const open = pop.hidden;
  closePops();
  if (!open) return;
  pop.hidden = false;
  const r = anchor.getBoundingClientRect();
  const w = pop.offsetWidth, h = pop.offsetHeight;
  pop.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, r.left + r.width / 2 - w / 2))}px`;
  pop.style.top = `${r.bottom + 8 + h < innerHeight ? r.bottom + 8 : Math.max(8, r.top - h - 8)}px`;
}
function closePops() { for (const p of document.querySelectorAll('.popover')) p.hidden = true; }

/* =========================================================
   Temporizador para dormir
   ========================================================= */
const SLEEP = { until: 0, chapter: false, timer: 0, tick: 0 };
function setSleep(min, quiet = false) {
  clearTimeout(SLEEP.timer);
  clearInterval(SLEEP.tick);
  Object.assign(SLEEP, { until: 0, chapter: false });
  if (min === 'chapter') SLEEP.chapter = true;
  else if (Number(min) > 0) {
    SLEEP.until = Date.now() + min * 60000;
    SLEEP.timer = setTimeout(() => {
      setSleep(0, true);
      if (R.playing) stop();
      toast('Temporizador: la lectura quedó en pausa. 🌙', 6000);
    }, min * 60000);
    SLEEP.tick = setInterval(showSleep, 15000);
  }
  showSleep();
  if (!quiet) {
    toast(SLEEP.chapter ? 'La lectura se va a pausar al terminar este capítulo.'
      : SLEEP.until ? `La lectura se va a pausar en ${min >= 60 ? '1 hora' : `${min} minutos`}.` : 'Temporizador apagado.');
  }
}
function showSleep() {
  const left = SLEEP.until ? Math.max(1, Math.ceil((SLEEP.until - Date.now()) / 60000)) : 0;
  $('#sleep-left').textContent = SLEEP.chapter ? ' cap.' : left ? ` ${left} min` : '';
  $('#sleep-btn').classList.toggle('on', Boolean(SLEEP.chapter || left));
  mSync();
}
// ¿En esta posición empieza otro capítulo? (si la página terminó, cuenta la siguiente)
function startsChapter(page, s) {
  while (page < R.pages.length && s >= (R.pages[page]?.length || 0)) { page++; s = 0; }
  if (page >= R.pages.length) return false;
  return (R.chapters || []).some((c) => c.page === page && c.s === s);
}

/* =========================================================
   Modo estudio: repetir un pasaje en bucle o repasar los subrayados
   ========================================================= */
function startLoop(page, from, to) {
  R.review = null;
  R.loop = { page, from, to };
  updateStudyChip();
  jumpTo(page, from);
  if (!R.playing) play();
}

function startReview() {
  const list = [...R.notes.highlights].sort((a, b) => a.page - b.page || a.start.s - b.start.s || a.start.o - b.start.o);
  if (!list.length) { toast('Todavía no hay subrayados en este libro.'); return; }
  R.loop = null;
  R.review = { list, i: 0 };
  updateStudyChip();
  jumpTo(list[0].page, list[0].start.s);
  if (!R.playing) play();
}

function endStudy() {
  R.loop = null;
  R.review = null;
  updateStudyChip();
}

function updateStudyChip() {
  const chip = $('#study-chip');
  chip.hidden = !R.loop && !R.review;
  if (R.loop) {
    const n = R.loop.to - R.loop.from + 1;
    $('#study-text').textContent = `🔁 Repitiendo un pasaje (${n} frase${n === 1 ? '' : 's'}) hasta que salgas`;
  } else if (R.review) {
    $('#study-text').textContent = `▶ Repasando subrayados: ${R.review.i + 1} de ${R.review.list.length}`;
  }
}

// Se llama al terminar cada frase. Devuelve true si el modo estudio decidió qué sigue.
function studyNext(token) {
  let target = null;
  if (R.loop && R.page === R.loop.page && R.s >= R.loop.to) target = { page: R.loop.page, s: R.loop.from };
  const V = R.review;
  if (!target && V) {
    const h = V.list[V.i];
    if (R.page === h.page && R.s >= h.end.s) {
      V.i++;
      if (V.i >= V.list.length) {
        endStudy();
        stop();
        toast('Repaso terminado. ✓');
        return true;
      }
      target = { page: V.list[V.i].page, s: V.list[V.i].start.s };
      updateStudyChip();
    }
  }
  if (!target) return false;
  const changed = target.page !== R.page;
  R.page = target.page;
  R.s = target.s;
  if (changed) renderPage(); else highlight();
  savePosition();
  R.timer = setTimeout(() => { if (token === R.token && R.playing) speakCurrent(); }, 900);
  return true;
}

/* =========================================================
   Descargar audio (voz clonada) o exportarlo como archivos
   Por defecto solo quedan en disco unos 30 minutos de los 2 últimos libros;
   lo descargado se guarda aparte, comprimido, y suena al instante.
   ========================================================= */
const DL = { book: null, pages: [], chapters: [], sel: new Set(), last: null, timer: 0, status: [] };
const CHARS_PER_SEC = 13; // ritmo típico de lectura en voz alta
const fmtDur = (sec) => {
  const m = Math.round(sec / 60);
  return m < 60 ? `${Math.max(1, m)} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
const fmtSize = (b) => (b >= 2 ** 30 ? `${(b / 2 ** 30).toFixed(1).replace('.', ',')} GB`
  : b >= 2 ** 20 ? `${Math.round(b / 2 ** 20)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

async function openDownloads(book) {
  DL.book = book;
  DL.pages = book.id === R.book?.id ? R.pages : (await db.getText(book.id)) || [];
  await ensureToc(book);
  DL.chapters = chapterList(book, DL.pages);
  $('#dl-dlg-title').textContent = `Audio de “${book.title}”`;
  const sel = $('#dl-voice');
  sel.replaceChildren();
  const { c, k, sys } = voiceOptions(book.lang);
  const group = (label, opts) => {
    if (!opts.length) return;
    const g = el('optgroup');
    g.label = label;
    for (const o of opts) { const op = el('option', null, o.label); op.value = o.value; g.append(op); }
    sel.append(g);
  };
  group('Mis voces (se pueden descargar)', c);
  group('Kokoro (solo exportar)', k);
  group('Del sistema (solo exportar)', sys);
  const pref = book.download?.voice || book.prefs?.voice || settings.voices[book.lang];
  sel.value = [...sel.options].some((o) => o.value === pref) ? pref : (c[0]?.value || sel.options[0]?.value || '');
  sel.onchange = () => { DL.sel = new Set(statusFor()?.pages || []); renderDl(); };
  $('#dl-dlg').showModal();
  await refreshDl(true);
  clearInterval(DL.timer);
  DL.timer = setInterval(() => { if ($('#dl-dlg').open) refreshDl(); else clearInterval(DL.timer); }, 4000);
}

const statusFor = () => DL.status.find((d) => `c:${d.voice_id}` === $('#dl-voice').value);

async function refreshDl(first = false) {
  try {
    const [st, disk] = await Promise.all([
      fetch(`/api/clone/downloads/${DL.book.id}`).then((r) => r.json()),
      DL.disk && !first ? DL.disk : fetch('/api/disk').then((r) => r.json()),
    ]);
    DL.status = st.downloads || [];
    DL.disk = disk;
  } catch { DL.status = []; }
  if (first) DL.sel = new Set(statusFor()?.pages || []);
  renderDl(!first);
}

function renderDl(stateOnly = false) {
  const voice = $('#dl-voice').value;
  const clone = voice.startsWith('c:');
  const st = statusFor();
  if (!stateOnly) {
    $('#dl-intro').textContent = clone
      ? 'Elegí qué capítulos tener siempre listos con tu voz: suenan al instante y quedan guardados (comprimidos) hasta que los quites. También podés guardarlos como archivos de audio.'
      : 'Esta voz suena al instante, así que no hace falta descargarla. Podés guardar capítulos como archivos de audio (.m4a) para escucharlos en otro lado.';
    const list = $('#dl-list');
    list.replaceChildren();
    DL.chapters.forEach((c, i) => {
      const row = el('label', `dl-item${c.depth ? ' sub' : ''}`);
      const cb = el('input');
      cb.type = 'checkbox';
      cb.checked = DL.sel.has(i);
      cb.onclick = (e) => {
        if (e.shiftKey && DL.last != null) { // rango: del último marcado a este
          const [a, b] = [Math.min(DL.last, i), Math.max(DL.last, i)];
          for (let j = a; j <= b; j++) { if (cb.checked) DL.sel.add(j); else DL.sel.delete(j); }
        } else if (cb.checked) DL.sel.add(i); else DL.sel.delete(i);
        DL.last = i;
        renderDl();
      };
      row.append(cb, el('span', 'dl-name', c.title), el('span', 'dl-len', fmtDur(c.chars / CHARS_PER_SEC)));
      if (st && st.pages.includes(i)) row.append(el('span', 'dl-mark', '⤓'));
      list.append(row);
    });
  }
  const chosen = [...DL.sel].filter((i) => DL.chapters[i]);
  const secs = chosen.reduce((a, i) => a + DL.chapters[i].chars, 0) / CHARS_PER_SEC;
  const bytes = secs * 8000; // AAC 64 kbit/s
  const free = DL.disk?.free || 0;
  let sum = chosen.length
    ? `${chosen.length} de ${DL.chapters.length} · ≈ ${fmtDur(secs)} de audio · ocupa ≈ ${fmtSize(bytes)}`
    : 'Marcá los capítulos que quieras.';
  if (free) sum += ` · libre en el disco: ${fmtSize(free)}`;
  if (chosen.length && clone) sum += `. Prepararlo lleva ≈ ${fmtDur(secs * 1.25)}: avanza de a poco, con pausas para que la Mac no se caliente, cuando no estás escuchando otra cosa, y sigue sola si cerrás y abrís la app.`;
  if (free && bytes > free * 0.1) sum += ' ⚠️ Es mucho para el espacio libre que queda.';
  $('#dl-summary').textContent = sum;
  $('#dl-state').textContent = !st ? '' : st.done >= st.total
    ? `✓ Descargado: ${st.pages.length} capítulo${st.pages.length === 1 ? '' : 's'} (${fmtSize(st.bytes)}).`
    : `Descargando: ${st.done} de ${st.total} frases listas (${fmtSize(st.bytes)} hasta ahora).`;
  $('#dl-save').hidden = !clone;
  $('#dl-save').textContent = st ? 'Actualizar descarga' : 'Descargar';
  $('#dl-save').disabled = !chosen.length || !neural.clone.ready;
  $('#dl-remove').hidden = !st;
  $('#dl-export').disabled = !chosen.length || EXPORTING.on;
}

async function saveDownload(chapters) {
  const voice = $('#dl-voice').value;
  const book = DL.book;
  const texts = chapters.flatMap((i) => rangeTexts(DL.pages, DL.chapters[i], DL.chapters[i].end)).map(spoken);
  const expr = book.prefs?.expr || settings.expr;
  try {
    await postDownload(book, { voice, chapters, texts, of: DL.chapters.length, expr });
  } catch (e) { toast(e.message); return; }
  setTimeout(() => loadDownloads().then(refreshBadges), 500);
  toast(chapters.length ? 'Descarga en marcha. Podés cerrar esta ventana: sigue sola.' : 'Descarga quitada: ese espacio se libera.');
  renderLibrary();
  await refreshDl();
}

const EXPORTING = { on: false };
// Cómo la entiende el servidor: Kokoro por su nombre interno, las del sistema por su nombre (para `say`).
function exportVoice(value, lang) {
  if (value.startsWith('k:')) return value.slice(2);
  if (value.startsWith('s:')) {
    const o = voiceOptions(lang).sys.find((x) => x.value === value);
    return `s:${o?.voice.name || value.slice(2)}`;
  }
  return value;
}
async function exportAudio() {
  const voice = $('#dl-voice').value;
  const book = DL.book;
  const chosen = [...DL.sel].sort((a, b) => a - b).filter((i) => DL.chapters[i]);
  const parts = chosen.map((i) => {
    const c = DL.chapters[i];
    return { page: c.page, label: c.title, texts: rangeTexts(DL.pages, c, c.end).map(spoken) };
  });
  const r = await fetch('/api/export/audio', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: book.title, book: book.id, voice: exportVoice(voice, book.lang), lang: book.lang, expr: book.prefs?.expr || settings.expr, parts,
      clause_pause: CLAUSE_PAUSE[settings.expr] ?? 0.12 }),
  });
  if (!r.ok) { toast((await ttsError(r)).message); return; }
  EXPORTING.on = true;
  renderDl(true);
  toast(voice.startsWith('c:') ? 'Exportando con tu voz: lleva casi lo mismo que escucharlo. Te aviso al terminar.' : 'Exportando… te aviso al terminar.', 6000);
  const poll = async () => {
    const st = await fetch('/api/export/audio').then((x) => x.json()).catch(() => null);
    if (st?.running) {
      if ($('#dl-dlg').open) $('#dl-state').textContent = `Exportando: ${st.done} de ${st.total} frases…`;
      setTimeout(poll, 2000);
      return;
    }
    EXPORTING.on = false;
    if ($('#dl-dlg').open) renderDl(true);
    toast(st?.error ? `No pude exportar: ${st.error}` : `Listo: el audio está en Mis datos › Exportaciones › ${st?.title}.`, 8000);
  };
  poll();
}

/* =========================================================
   Exportar notas a Obsidian y Anki
   ========================================================= */
/* =========================================================
   PDFs escaneados: reconocimiento de texto de macOS (en esta Mac)
   ========================================================= */
async function runOcr(bookId, lang, pages, title) {
  const out = {};
  for (let i = 0; i < pages.length; i += 4) {
    const chunk = pages.slice(i, i + 4);
    toast(`Reconociendo el texto escaneado de “${title}”: ${Math.min(i + 4, pages.length)} de ${pages.length} páginas…`, 0);
    const r = await fetch(`/api/ocr/${bookId}`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pages: chunk, lang }),
    });
    if (!r.ok) throw await ttsError(r);
    const d = await r.json();
    chunk.forEach((p, k) => { out[p] = d.pages[k] || ''; });
  }
  return out;
}

async function ocrExisting(btn) {
  const book = R.book;
  const empty = R.pages.map((p, i) => (p.length ? -1 : i)).filter((i) => i >= 0);
  if (!empty.length) return;
  btn.disabled = true;
  try {
    const found = await runOcr(book.id, book.lang, empty, book.title);
    let added = 0;
    for (const [i, t] of Object.entries(found)) {
      if (!t.trim()) continue;
      R.pages[i] = toSentences([t], book.lang)[0];
      added++;
    }
    book.counts = R.pages.map((p) => p.length);
    book.total = book.counts.reduce((a, b) => a + b, 0);
    book.pageChars = pageCharsOf(R.pages);
    await db.putText(book.id, R.pages);
    await db.putBook(book);
    toast(added ? `Listo: reconocí el texto de ${added} página${added === 1 ? '' : 's'}.` : 'No encontré texto en esas páginas.');
    renderPage();
  } catch (e) {
    toast(`No pude reconocer el texto: ${e.message}`, 8000);
    btn.disabled = false;
  }
}

/* =========================================================
   Diccionario de pronunciación
   ========================================================= */
function renderPron() {
  const list = $('#pron-list');
  list.replaceChildren();
  if (!settings.pron.length) list.append(el('p', 'muted', 'Todavía no agregaste ninguna.'));
  settings.pron.forEach((p, i) => {
    const row = el('div', 'pron-row');
    const del = el('button', 'icon-btn small', '✕');
    del.type = 'button';
    del.setAttribute('aria-label', `Quitar ${p.from}`);
    del.onclick = () => { settings.pron.splice(i, 1); saveSettings(); clearTTS(); renderPron(); };
    row.append(el('span', 'pron-from', p.from), el('span', 'muted', '→'), el('span', 'pron-to', p.to), del);
    list.append(row);
  });
}

/* =========================================================
   Seguir escuchando desde la biblioteca
   ========================================================= */
// "← Biblioteca" con el libro sonando: la lectura sigue y arriba queda una barra con pausa.
function leaveReader() {
  navigation.dismiss();
  guide.hide();
  window.TDAH?.newSession(); // los puntos del modo TDAH cuentan por sesión de lectura
  if (!R.playing) { closeBook(); return; }
  R.minimized = true;
  hideSelTools();
  $('#reader').hidden = true;
  $('#library').hidden = false;
  renderLibrary();
  updateNowPlaying();
}

function restoreBook() {
  R.minimized = false;
  updateNowPlaying();
  $('#library').hidden = true;
  $('#reader').hidden = false;
  renderPage();
}

function updateNowPlaying() {
  const np = $('#now-playing');
  np.hidden = !(R.book && R.minimized);
  if (np.hidden) return;
  $('#np-title').textContent = R.book.title;
  $('#np-line').textContent = R.pages[R.page]?.[R.s] || '';
}

/* =========================================================
   Subrayados, notas y marcadores
   Se guardan por libro en Mis datos (notas.json). Seleccionar, subrayar
   o anotar nunca pausa la lectura: solo el botón de pausa la detiene.
   ========================================================= */
let userBusyUntil = 0; // mientras recorrés o seleccionás el texto, la página no se mueve sola
const saveNotes = () => db.putNotes(R.book.id, R.notes).catch((e) => toast(e.message));
const selectedText = () => {
  const sel = getSelection();
  return !sel.isCollapsed && $('#text').contains(sel.anchorNode) ? sel.toString().trim() : '';
};

// Una frase con sus subrayados (puede haber varios, o uno que empieza en otra frase).
function fillSentence(span, i) {
  const txt = R.pages[R.page][i];
  const parts = [];
  for (const h of R.notes.highlights) {
    if (h.page !== R.page || i < h.start.s || i > h.end.s) continue;
    const a = i === h.start.s ? h.start.o : 0;
    const b = i === h.end.s ? h.end.o : txt.length;
    if (b > a) parts.push({ a, b, h, last: i === h.end.s });
  }
  parts.sort((x, y) => x.a - y.a);
  span.replaceChildren();
  let pos = 0;
  for (const { a: a0, b, h, last } of parts) {
    const a = Math.max(a0, pos);
    if (b <= a) continue;
    if (a > pos) span.append(txt.slice(pos, a));
    const m = el('mark', `hl${h.note && last ? ' note-end' : ''}`, txt.slice(a, b));
    m.dataset.id = h.id;
    if (h.note) m.title = h.note;
    span.append(m);
    pos = b;
  }
  span.append(`${txt.slice(pos)} `);
}

const paintMarks = () => document.querySelectorAll('#text .s').forEach((sp) => fillSentence(sp, +sp.dataset.i));

// Dónde cae un punto de la selección: { s: frase, o: letra dentro de la frase }.
function posOf(node, offset, isEnd) {
  const page = R.pages[R.page];
  let span = (node.nodeType === 1 ? node : node.parentElement)?.closest('#text .s');
  if (!span) {
    if (node !== $('#text')) return null;
    span = node.childNodes[isEnd ? offset - 1 : offset];
    if (!span?.classList?.contains('s')) return null;
    return { s: +span.dataset.i, o: isEnd ? page[+span.dataset.i].length : 0 };
  }
  const r = document.createRange();
  r.setStart(span, 0);
  r.setEnd(node, offset);
  const i = +span.dataset.i;
  return { s: i, o: Math.min(r.toString().length, page[i].length) };
}

function selectionRange() {
  const sel = getSelection();
  if (sel.isCollapsed || !sel.rangeCount || !selectedText()) return null;
  const r = sel.getRangeAt(0);
  const start = posOf(r.startContainer, r.startOffset, false);
  const end = posOf(r.endContainer, r.endOffset, true);
  if (!start || !end || (start.s === end.s && end.o <= start.o)) return null;
  // Como en Kindle: una palabra cortada a la mitad se toma entera.
  const page = R.pages[R.page];
  const word = /[\p{L}\p{N}]/u;
  while (start.o > 0 && word.test(page[start.s][start.o - 1]) && word.test(page[start.s][start.o])) start.o--;
  while (end.o < page[end.s].length && word.test(page[end.s][end.o - 1]) && word.test(page[end.s][end.o])) end.o++;
  const text = start.s === end.s ? page[start.s].slice(start.o, end.o)
    : [page[start.s].slice(start.o), ...page.slice(start.s + 1, end.s), page[end.s].slice(0, end.o)].join(' ');
  return { start, end, text: text.trim(), rect: r.getBoundingClientRect() };
}

function showSelTools() {
  const sel = selectionRange();
  const tools = $('#sel-tools');
  if (!sel || R.showPdf) { hideSelTools(); return; }
  tools.hidden = false;
  const w = tools.offsetWidth;
  const top = sel.rect.top > 60 ? sel.rect.top - tools.offsetHeight - 8 : sel.rect.bottom + 8;
  tools.style.top = `${top}px`;
  tools.style.left = `${Math.max(8, Math.min(innerWidth - w - 8, sel.rect.left + sel.rect.width / 2 - w / 2))}px`;
}
function hideSelTools() { $('#sel-tools').hidden = true; }

function addHighlight(withNote) {
  const sel = selectionRange();
  if (!sel) { hideSelTools(); return; }
  const h = {
    id: crypto.randomUUID(), page: R.page, start: sel.start, end: sel.end,
    text: sel.text, note: '', createdAt: Date.now(),
  };
  R.notes.highlights.push(h);
  saveNotes();
  getSelection().removeAllRanges();
  hideSelTools();
  paintMarks();
  if (withNote) openHighlight(h.id);
}

let editing = null;
function openHighlight(id) {
  editing = R.notes.highlights.find((h) => h.id === id);
  if (!editing) return;
  $('#hl-quote').textContent = editing.text;
  $('#hl-note').value = editing.note || '';
  $('#hl-dlg').showModal();
  $('#hl-note').focus();
}

function updateBookmarkBtn() {
  const on = R.notes.bookmarks.some((b) => b.page === R.page);
  const btn = $('#bookmark-btn');
  btn.setAttribute('aria-pressed', String(on));
  btn.title = on ? 'Quitar el marcador de esta página' : 'Marcar esta página';
  btn.setAttribute('aria-label', btn.title);
  mSync();
}

function toggleBookmark() {
  const i = R.notes.bookmarks.findIndex((b) => b.page === R.page);
  if (i >= 0) {
    R.notes.bookmarks.splice(i, 1);
    toast('Marcador quitado.');
  } else {
    const first = (R.pages[R.page] || []).find((t) => t.trim()) || '';
    R.notes.bookmarks.push({ id: crypto.randomUUID(), page: R.page, s: 0, text: first.slice(0, 140), createdAt: Date.now() });
    toast(`${unit(R.book)} ${R.page + 1} marcada. La encontrás en Notas.`);
  }
  saveNotes();
  updateBookmarkBtn();
}

// Todo en el orden del libro.
function notesInOrder() {
  const items = [
    ...R.notes.bookmarks.map((b) => ({ kind: 'bookmark', page: b.page, s: b.s, o: -1, item: b })),
    ...R.notes.highlights.map((h) => ({ kind: 'highlight', page: h.page, s: h.start.s, o: h.start.o, item: h })),
  ];
  return items.sort((a, b) => a.page - b.page || a.s - b.s || a.o - b.o);
}

function renderNotes() {
  noteTools.refresh();
  const list = $('#notes-list');
  list.replaceChildren();
  const items = notesInOrder();
  if (!items.length) {
    list.append(el('p', 'muted', 'Todavía no hay nada. Seleccioná texto con el mouse para subrayarlo o anotarlo, o tocá la cinta de arriba para marcar una página.'));
    $('#notes-copy').disabled = true;
    return;
  }
  $('#notes-copy').disabled = false;
  for (const { kind, page, s, item } of items) {
    const row = el('div', `note-item ${kind}`);
    const go = el('button', 'note-go');
    go.type = 'button';
    go.append(el('span', 'note-where', `${kind === 'bookmark' ? '🔖 ' : ''}${unit(R.book, true)} ${page + 1}`));
    go.append(el(kind === 'bookmark' ? 'span' : 'q', 'note-text', item.text));
    if (item.note) go.append(el('span', 'note-note', item.note));
    go.onclick = () => { $('#notes-dlg').close(); jumpTo(page, s); };
    const del = el('button', 'icon-btn small note-del', '✕');
    del.type = 'button';
    del.title = kind === 'bookmark' ? 'Quitar marcador' : 'Quitar subrayado y su nota';
    del.setAttribute('aria-label', del.title);
    del.onclick = () => {
      const arr = kind === 'bookmark' ? R.notes.bookmarks : R.notes.highlights;
      arr.splice(arr.indexOf(item), 1);
      saveNotes();
      renderNotes();
      paintMarks();
      updateBookmarkBtn();
    };
    row.append(go, del);
    list.append(row);
  }
}

function notesMarkdown() {
  const lines = [`# ${R.book.title}`, ''];
  for (const { kind, page, item } of notesInOrder()) {
    const where = `${unit(R.book, true)} ${page + 1}`;
    if (kind === 'bookmark') lines.push(`- 🔖 ${where}: ${item.text}`);
    else {
      lines.push(`> ${item.text}`, `> — ${where}`);
      if (item.note) lines.push('', item.note);
    }
    lines.push('');
  }
  return lines.join('\n');
}

/* =========================================================
   Voces clonadas: preparar el audio por adelantado
   (el motor es más lento que la lectura, así que genera el resto
   del documento en segundo plano y lo guarda en disco)
   ========================================================= */
let prepTimer;
// Lo que viene adelante: unas 2 páginas, medidas en letras (~3.000) y no en páginas del archivo,
// para que una portada de cuatro renglones no cuente como una página entera.
// El motor genera más rápido de lo que se escucha, así que la ventana se mantiene adelante.
const PREP_CHARS = 3000;
// Por defecto, desde la frase siguiente: la actual ya se está pidiendo para escucharla.
function windowTexts(pages = R.pages, page = R.page, from = R.s + 1) {
  const out = [];
  let chars = 0;
  for (let p = page; p < pages.length && chars < PREP_CHARS; p++) {
    for (const t of pages[p].slice(p === page ? from : 0)) {
      out.push(t);
      chars += t.length;
      if (chars >= PREP_CHARS) break;
    }
  }
  return out;
}

const postPrep = (body) => fetch('/api/clone/prepare', {
  method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
});
 
async function prepareAhead() {
  const choice = R.book && pickVoice(R.lang);
  // Nada se prepara hasta que se da play en el libro.
  if (!R.started || choice?.engine !== 'clone' || !neural.clone.ready) { showPrepStatus(null); return; }
  R.sinceSync = 0;
  try {
    await postPrep({ voice: choice.id, lang: R.lang, expr: settings.expr, texts: windowTexts().map(spoken), book: R.book.id });
  } catch { /* se reintenta en el próximo play */ }
  pollPrep();
}

// Al abrir la app: el último libro que escuchabas con tu voz clonada empieza a prepararse solo,
// desde la frase donde quedaste, así el play suena enseguida.
let preloaded = false;
async function preloadLastBook() {
  if (preloaded || R.book || !neural.clone.ready) return;
  preloaded = true;
  const last = (await db.books())
    .filter((b) => b.lastOpenedAt && b.progress < 0.999)
    .sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0];
  const choice = last && pickVoice(last.lang);
  if(window.AV_DESKTOP&&last?.playedAt&&!last.temp){
    const voice=last.prefs?.voice||choice?.value;
    const {c,k}=voiceOptions(last.lang);
    const previous=[...c,...k].find(v=>v.value===voice);
    if(previous?.engine==='chatterbox'){
      const pages=await db.getText(last.id);
      const notes=await db.getNotes(last.id);
      if(!pages||R.book||notes?.cast?.length||last.prefs?.expr&&last.prefs.expr!==settings.expr)return;
      const rows=windowTexts(pages,last.pos.page,last.pos.s).slice(0,6);
      for(const text of rows)fetchTTS(text,previous.id,1,last.lang,true,last.id).catch(()=>{});
      return;
    }
  }
  if (choice?.engine !== 'clone') return;
  const pages = (await db.getText(last.id)) || [];
  const texts = windowTexts(pages, Math.min(last.pos.page, Math.max(pages.length - 1, 0)), last.pos.s);
  const expr = last.prefs?.expr || settings.expr;
  if (texts.length && !R.book) postPrep({ voice: choice.id, lang: last.lang, expr, texts: texts.map(spoken), book: last.id }).catch(() => {});
}

// Al cerrar el libro o dejar la voz clonada: se cancela lo pendiente.
function cancelPrep() {
  postPrep({ voice: '', texts: [] }).catch(() => {});
}

// Con voz clonada elegida, carga el modelo en memoria (sin generar audio) para que el play arranque rápido.
function warmClone() {
  if (R.book && pickVoice(R.lang)?.engine === 'clone' && neural.clone.ready) {
    fetch('/api/clone/warm', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ lang: R.lang, voice: pickVoice(R.lang).id, expr: settings.expr }),
    })
      .catch(() => {});
  }
}

function showPrepStatus(st) {
  const el = $('#clone-prep');
  if (st?.loading) {
    el.hidden = false;
    el.textContent = 'Cargando tu voz en memoria… (unos 15 segundos, solo la primera vez)';
    return;
  }
  if (!st || !st.total) { el.hidden = true; return; }
  el.hidden = false;
  el.textContent = st.remaining
    ? `Preparando con tu voz lo que viene (≈2 páginas): ${st.done} de ${st.total} frases listas.`
    : `✓ Las próximas ≈2 páginas ya están listas con tu voz.`;
}

async function pollPrep() {
  clearTimeout(prepTimer);
  const choice = R.book && pickVoice(R.lang);
  if (choice?.engine !== 'clone') { showPrepStatus(null); return; }
  try {
    const st = await (await fetch('/api/clone/status')).json();
    showPrepStatus(st.loading ? st : st.voice_id && `c:${st.voice_id}` === choice.id ? st : null);
    if (st.remaining || st.loading) prepTimer = setTimeout(pollPrep, 3000);
  } catch { showPrepStatus(null); }
}

/* =========================================================
   Mis voces: grabar o subir una voz para clonarla
   ========================================================= */
const VS = { wav: null, recorder: null, release: null, target: null };

function renderMyVoices() {
  window.VOZ_BACKUP?.refresh();
  const status = $('#clone-status');
  if (!status) return;
  const c = neural.clone;
  status.textContent = !c.available
    ? 'Buscando el motor de clonación… Si este mensaje no cambia, abrí la app con “Abrir Aedovox.command”.'
    : c.error ? `El motor de clonación falló al cargar: ${c.error}`
    : !c.ready ? 'Cargando el motor de clonación… (tarda unos segundos cada vez que abrís la app)'
    : c.status || 'Motor de clonación listo.';
  status.dataset.state = !c.available || c.error ? 'error' : c.ready ? 'ok' : 'loading';

  // Redibujar la lista solo si cambió algo: así los botones no se recrean bajo el dedo mientras el motor carga.
  const key = JSON.stringify([neural.my, c.ready]);
  if (key === renderMyVoices.key) return;
  renderMyVoices.key = key;
  const list = $('#my-voices');
  list.replaceChildren();
  if (!neural.my.length) {
    const li = document.createElement('li');
    li.className = 'muted';
    li.textContent = 'Todavía no agregaste ninguna voz.';
    list.append(li);
  }
  for (const v of neural.my) {
    const li = document.createElement('li');
    li.dataset.voice = v.id;
    const langs = v.langs?.length ? v.langs : ['es'];
    const name = document.createElement('span');
    name.textContent = v.name;
    const badges = el('span', 'lang-badges');
    for (const l of ['es', 'en']) {
      const b = el('span', `lang-badge${langs.includes(l) ? ' on' : ''}`, l.toUpperCase());
      b.title = langs.includes(l) ? `Tiene muestra en ${LANG_NAME[l]}` : `Sin muestra en ${LANG_NAME[l]}`;
      badges.append(b);
    }
    name.append(badges);
    const missing = ['es', 'en'].filter((l) => !langs.includes(l));
    const add = missing.map((l) => {
      const b = el('button', 'btn small', `+ ${l === 'es' ? 'Español' : 'Inglés'}`);
      b.title = `Agregar una muestra en ${LANG_NAME[l]} para que lea ese idioma con su acento natural`;
      b.onclick = () => startAddSample(v, l);
      return b;
    });
    // Acento al leer en español: el ajuste latino (por defecto) o el modelo multilingüe general.
    const accent = el('select', 'accent-select');
    accent.title = 'Acento al leer en español. Latino: ajuste latinoamericano (suele sonar mexicano). General: el modelo multilingüe, más neutro.';
    accent.setAttribute('aria-label', `Acento en español de ${v.name}`);
    for (const [val, label] of [['latino', 'Acento latino'], ['general', 'Acento general']]) {
      const o = el('option', '', label);
      o.value = val;
      accent.append(o);
    }
    if(window.AV_DESKTOP&&v.engine==='chatterbox')accent.classList.add('native-accent');
    accent.value = v.acento || 'latino';
    accent.onchange = async () => {
      const r = await fetch(`/api/my-voices/${v.id}`, {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ acento: accent.value }),
      });
      if (!r.ok) { toast('No pude cambiar el acento.'); accent.value = v.acento || 'latino'; return; }
      v.acento = accent.value;
      clearTTS(); // lo ya pedido con el otro acento no sirve
      toast(accent.value === 'general'
        ? `${v.name} va a leer en español con el modelo general (la primera frase tarda unos segundos más).`
        : `${v.name} va a leer en español con el ajuste latino.`);
      if (R.playing && pickVoice(R.lang)?.id === `c:${v.id}`) restartIfPlaying();
    };
    const test = document.createElement('button');
    test.className = 'btn small';
    test.textContent = '▶ Probar';
    test.disabled = !neural.clone.ready;
    test.onclick = () => testVoice(v, test);
    const del = document.createElement('button');
    del.className = 'btn small ghost';
    del.textContent = 'Borrar';
    del.onclick = async () => {
      let only = '';
      if (langs.length > 1) {
        only = await askWhichSample(v, langs);
        if (only == null) return;
      } else if (!confirm(`¿Borrar la voz “${v.name}” y su grabación? No se puede deshacer.`)) return;
      const r = await fetch(`/api/my-voices/${v.id}${only ? `/${only}` : ''}`, { method: 'DELETE' }).catch(() => null);
      if (!r?.ok) { toast('No pude borrar la grabación. Probá de nuevo.'); return; }
      clearTTS();
      if (VS.target?.id === v.id) cancelAddSample();
      if (only) toast(`Borré la muestra en ${LANG_NAME[only]} de “${v.name}”.`);
      loadVoices();
    };
    li.append(name, ...add, accent, test, del);
    list.append(li);
  }
}

// Voz con muestras en más de un idioma: ¿cuál se borra? Devuelve 'es', 'en', '' (la voz entera) o null (cancelar).
function askWhichSample(v, langs) {
  const dlg = $('#del-voice-dlg');
  $('#del-voice-title').textContent = `Borrar “${v.name}”`;
  const box = $('#del-voice-opts');
  box.replaceChildren();
  return new Promise((resolve) => {
    let answer = null;
    const option = (label, value, cls = 'btn') => {
      const b = el('button', cls, label);
      b.type = 'button';
      b.onclick = () => { answer = value; dlg.close(); };
      box.append(b);
    };
    for (const l of langs) option(`Solo la muestra en ${LANG_NAME[l]}`, l);
    option('La voz entera, con todas sus muestras', '', 'btn danger');
    option('Cancelar', null, 'btn ghost');
    dlg.onclose = () => resolve(answer);
    dlg.showModal();
  });
}

const SAMPLE = {
  es: 'Hola, esta es mi voz leyendo con Aedovox. ¿Qué te parece cómo suena?',
  en: 'Hi, this is my voice reading with Aedovox. How does it sound?',
};
async function testVoice(v, btn) {
  const lang = R.book ? R.lang : (v.langs?.[0] || 'es');
  btn.disabled = true;
  btn.textContent = 'Generando…';
  try {
    const url = await fetchTTS(SAMPLE[lang], `c:${v.id}`, 1, lang);
    const a = new Audio(url);
    await a.play();
  } catch (err) {
    toast(`No pude probar la voz: ${err.message}`, 6000);
  } finally {
    btn.disabled = false;
    btn.textContent = '▶ Probar';
  }
}

const REF_MAX_S = 180; // hasta 3 minutos de muestra
const BEST_S = 10;     // el motor toma el timbre de los primeros 10 s (y la forma de hablar de los primeros 6 s)

// Busca los mejores 10 s: la mayor cantidad de voz continua, sin saturación. Corta en una pausa para no partir palabras.
function bestWindow(x, SR) {
  const fl = SR / 20; // cuadros de 50 ms
  const n = Math.floor(x.length / fl);
  const W = BEST_S * 20;
  if (n <= W + 40) return null; // muestra corta: se usa tal cual
  const rms = new Float32Array(n), clip = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    let e = 0, c = 0;
    for (let j = i * fl; j < (i + 1) * fl; j++) { e += x[j] * x[j]; if (Math.abs(x[j]) > 0.98) c = 1; }
    rms[i] = Math.sqrt(e / fl); clip[i] = c;
  }
  const sorted = [...rms].sort((a, b) => a - b);
  const thr = 0.15 * sorted[Math.floor(n * 0.95)];
  // puntaje por cuadro: +1 si hay voz, -3 si satura; suma deslizante de 10 s
  const pre = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + (rms[i] > thr ? 1 : 0) - 3 * clip[i];
  let best = 0, bestScore = -Infinity;
  for (let i = 0; i + W <= n; i++) {
    const sc = pre[i + W] - pre[i];
    if (sc > bestScore) { bestScore = sc; best = i; }
  }
  // mover los bordes al cuadro más silencioso cercano (±0,5 s)
  const quietest = (from, to) => { let k = from; for (let i = Math.max(0, from); i < Math.min(n, to); i++) if (rms[i] < rms[k]) k = i; return Math.max(0, k); };
  const a = quietest(best - 10, best + 10);
  const b = Math.max(a + W - 20, quietest(best + W - 10, best + W + 10));
  return { start: a * fl, end: Math.min(x.length, b * fl) };
}

// Convierte cualquier audio que entienda el navegador en WAV mono 24 kHz, sin silencios en los bordes, máx. 3 min.
// Si la muestra es larga, pone primero el mejor fragmento de 10 s (el que más pesa en el parecido) y después el resto.
const READ_MAX_S = REF_MAX_S + 60; // un poco más que la muestra, para el silencio de los bordes

// Lee un WAV a mano: el iPhone no decodifica algunas variantes (24/32 bits, "extensible", flotante) y un WAV largo
// decodificado entero llena la memoria y Safari recarga la página. Así se leen solo los primeros minutos.
async function readWav(blob) {
  const head = new DataView(await blob.slice(0, 12).arrayBuffer());
  const tag = (dv, o) => String.fromCharCode(dv.getUint8(o), dv.getUint8(o + 1), dv.getUint8(o + 2), dv.getUint8(o + 3));
  if (head.byteLength < 12 || !/^RIFF|^RF64/.test(tag(head, 0)) || tag(head, 8) !== 'WAVE') return null;
  let pos = 12, fmt = null, dataAt = 0, dataLen = 0;
  while (pos + 8 <= blob.size) {
    const ch = new DataView(await blob.slice(pos, pos + 8).arrayBuffer());
    const id = tag(ch, 0), len = ch.getUint32(4, true);
    if (id === 'fmt ') fmt = new DataView(await blob.slice(pos + 8, pos + 8 + Math.min(len, 64)).arrayBuffer());
    if (id === 'data') { dataAt = pos + 8; dataLen = len && len !== 0xffffffff ? Math.min(len, blob.size - dataAt) : blob.size - dataAt; break; }
    pos += 8 + len + (len & 1);
  }
  if (!fmt || !dataAt) return null;
  let code = fmt.getUint16(0, true);
  const chans = fmt.getUint16(2, true), sr = fmt.getUint32(4, true), bits = fmt.getUint16(14, true);
  if (code === 0xfffe && fmt.byteLength >= 26) code = fmt.getUint16(24, true); // "extensible": el formato real va adentro
  if (!chans || !sr || (code !== 1 && code !== 3)) return null; // comprimido (ADPCM, etc.): que lo intente el navegador
  const bps = bits / 8, frame = bps * chans;
  const frames = Math.floor(Math.min(dataLen, frame * sr * READ_MAX_S) / frame);
  const dv = new DataView(await blob.slice(dataAt, dataAt + frames * frame).arrayBuffer());
  const out = new Float32Array(frames);
  const read = code === 3
    ? (bits === 64 ? (o) => dv.getFloat64(o, true) : (o) => dv.getFloat32(o, true))
    : bits === 8 ? (o) => (dv.getUint8(o) - 128) / 128
    : bits === 16 ? (o) => dv.getInt16(o, true) / 32768
    : bits === 24 ? (o) => ((dv.getUint8(o) | (dv.getUint8(o + 1) << 8) | (dv.getInt8(o + 2) << 16))) / 8388608
    : bits === 32 ? (o) => dv.getInt32(o, true) / 2147483648 : null;
  if (!read) return null;
  for (let i = 0; i < frames; i++) {
    let v = 0;
    for (let c = 0; c < chans; c++) v += read(i * frame + c * bps);
    out[i] = v / chans;
  }
  return { data: out, sr };
}

// Cualquier otro formato (m4a, mp3, el audio de un video…) lo decodifica el navegador; nos quedamos con los primeros minutos en mono.
async function decodeAny(blob) {
  const wav = await readWav(blob).catch(() => null);
  if (wav) return wav;
  const bytes = await blob.arrayBuffer();
  const AC = window.AudioContext || window.webkitAudioContext;
  const ctx = new AC();
  try {
    const dec = await new Promise((ok, bad) => { const p = ctx.decodeAudioData(bytes, ok, bad); if (p && p.then) p.then(ok, bad); });
    const n = Math.min(dec.length, Math.round(dec.sampleRate * READ_MAX_S));
    const out = new Float32Array(n);
    for (let c = 0; c < dec.numberOfChannels; c++) { const d = dec.getChannelData(c); for (let i = 0; i < n; i++) out[i] += d[i] / dec.numberOfChannels; }
    return { data: out, sr: dec.sampleRate };
  } finally { ctx.close?.(); }
}

// Lleva el audio a 24 kHz con un filtro de verdad (seno cardinal con ventana): promediar muestras vecinas
// metía un siseo que no estaba en la grabación, y la voz clonada lo imitaba.
function resample(x, from, to) {
  if (from === to) return x;
  const step = from / to, cut = Math.min(1, to / from) * 0.95, Z = 16, R = 256, half = Z / cut;
  const k = new Float32Array(Z * R + 2); // el filtro, de un solo lado y con R puntos por cruce
  for (let i = 0; i < Z * R; i++) {
    const t = i / R, a = Math.PI * t;
    k[i] = cut * (t ? Math.sin(a) / a : 1) * (0.5 + 0.5 * Math.cos(a / Z));
  }
  const y = new Float32Array(Math.floor(x.length / step));
  for (let i = 0; i < y.length; i++) {
    const p = i * step, end = Math.min(x.length - 1, Math.floor(p + half));
    let s = 0;
    for (let j = Math.max(0, Math.ceil(p - half)); j <= end; j++) {
      const u = Math.abs(j - p) * cut * R, q = u | 0;
      s += x[j] * (k[q] + (k[q + 1] - k[q]) * (u - q));
    }
    y[i] = s;
  }
  return y;
}

async function toReferenceWav(blob) {
  const SR = 24000;
  const { data, sr } = await decodeAny(blob);
  let x = resample(data, sr, SR);

  const win = SR / 50;
  const loud = (i) => { let m = 0; for (let j = i; j < Math.min(i + win, x.length); j++) m = Math.max(m, Math.abs(x[j])); return m > 0.02; };
  let a = 0, b = x.length;
  while (a < b && !loud(a)) a += win;
  while (b > a && !loud(Math.max(0, b - win))) b -= win;
  x = x.slice(Math.max(0, a - win * 5), Math.min(x.length, b + win * 5)).slice(0, SR * REF_MAX_S);

  const bw = bestWindow(x, SR);
  if (bw) {
    const reordered = new Float32Array(x.length);
    reordered.set(x.subarray(bw.start, bw.end), 0);
    reordered.set(x.subarray(0, bw.start), bw.end - bw.start);
    reordered.set(x.subarray(bw.end), bw.end);
    x = reordered;
  }

  let peak = 0;
  for (const v of x) peak = Math.max(peak, Math.abs(v));
  const gain = peak > 0 ? 0.9 / peak : 1;

  const buf = new ArrayBuffer(44 + x.length * 2);
  const dv = new DataView(buf);
  const str = (o, s) => [...s].forEach((ch, i) => dv.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF'); dv.setUint32(4, 36 + x.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, 1, true);
  dv.setUint32(24, SR, true); dv.setUint32(28, SR * 2, true); dv.setUint16(32, 2, true); dv.setUint16(34, 16, true);
  str(36, 'data'); dv.setUint32(40, x.length * 2, true);
  x.forEach((v, i) => dv.setInt16(44 + i * 2, Math.max(-1, Math.min(1, v * gain)) * 32767, true));
  return { wav: new Blob([buf], { type: 'audio/wav' }), seconds: x.length / SR, bestFrom: bw && bw.start / SR };
}

const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const AUDIO_EXT = /\.(wav|wave|m4a|mp3|aac|caf|aif|aiff|flac|ogg|oga|opus|webm|mp4|m4v|mov|3gp|amr)$/i;

async function useRecording(blob,session=recSession) {
  if (blob.name && !/^(audio|video)\//.test(blob.type) && !AUDIO_EXT.test(blob.name)) {
    toast('Ese archivo no parece un audio. Elegí una grabación (m4a, mp3 o wav) o un video con tu voz.', 6000);
    return;
  }
  $('#rec-info').textContent = 'Leyendo el audio…';
  try {
    const { wav, seconds, bestFrom } = await toReferenceWav(blob);
    if(session!==recSession)return;
    if (seconds < 6) {
      $('#rec-info').textContent=`La grabación quedó muy corta (${seconds.toFixed(0)} s). Hacen falta al menos 10 segundos de voz.`;
      return;
    }
    VS.wav = wav;
    const prev = $('#rec-preview');
    prev.src = URL.createObjectURL(wav);
    prev.hidden = false;
    const mmss = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
    $('#rec-info').textContent = bestFrom != null
      ? `${mmss(seconds)} de voz. Elegí el mejor fragmento (desde ${mmss(bestFrom)}) para el timbre, y uso todo el audio para afinar el parecido. Al escuchar acá, ese fragmento suena primero.`
      : `${seconds.toFixed(0)} segundos de voz${seconds < 12 ? ' (alcanza, pero con 15 s o más se parece más)' : ''}.`;
  } catch (err) {
    console.warn(err);
    if(session!==recSession)return;
    $('#rec-info').textContent = IOS
      ? 'No pude leer ese audio. Probá con otro formato (m4a, mp3 o wav). Desde Notas de voz: tocá la grabación, Compartir, Guardar en Archivos, y elegila desde ahí.'
      : 'No pude leer ese audio. Probá con otro formato (m4a, mp3 o wav).';
  }
  updateSaveButton();
}

const recLang = () => document.querySelector('input[name=rec-lang]:checked').value;
function setRecLang(lang) {
  document.querySelector(`input[name=rec-lang][value=${lang}]`).checked = true;
  $('#read-text-es').hidden = lang !== 'es';
  $('#read-text-en').hidden = lang !== 'en';
}

// Sumar a una voz existente la muestra en otro idioma.
function startAddSample(v, lang) {
  VS.target = { id: v.id, name: v.name, lang };
  setRecLang(lang);
  document.querySelectorAll('input[name=rec-lang]').forEach((i) => (i.disabled = true));
  $('#add-voice-title').textContent = `Muestra en ${LANG_NAME[lang]} para “${v.name}”`;
  $('#add-sample-text').textContent = `Grabá o subí a ${v.name} hablando en ${LANG_NAME[lang]}. Se suma a su voz: no crea una nueva.`;
  $('#add-sample-banner').hidden = false;
  $('#voice-name-field').hidden = true;
  $('#save-voice').textContent = 'Guardar muestra';
  updateSaveButton();
  $('#add-voice-title').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function cancelAddSample() {
  VS.target = null;
  document.querySelectorAll('input[name=rec-lang]').forEach((i) => (i.disabled = false));
  $('#add-voice-title').textContent = 'Agregar una voz';
  $('#add-sample-banner').hidden = true;
  $('#voice-name-field').hidden = false;
  $('#save-voice').textContent = 'Guardar voz';
  updateSaveButton();
}

function updateSaveButton() {
  $('#save-voice').disabled = !(VS.wav && (VS.target || $('#voice-name').value.trim()) && $('#consent').checked);
}

let recSession=0;
function recordingError(err){
  if(err.name==='NotAllowedError'||err.name==='SecurityError'){
    if(window.AV_DESKTOP&&/Mac/.test(navigator.platform))
      return 'Permití el micrófono para Aedovox en Ajustes del Sistema → Privacidad y seguridad → Micrófono. Después volvé a abrir la aplicación.';
    return window.AV_DESKTOP?'Revisá el permiso del micrófono para Aedovox en los ajustes del sistema.':'No tengo permiso para usar el micrófono. Revisalo en los ajustes del navegador.';
  }
  if(err.name==='NotFoundError')return 'No se encontró un micrófono. Conectá uno y volvé a intentar.';
  return 'No se pudo iniciar la grabación. Revisá el dispositivo de entrada y volvé a intentar.';
}

async function toggleRecording() {
  const btn=$('#rec'), info=$('#rec-info');
  if(btn.disabled)return;
  if(VS.recorder){
    if(VS.recorder.state!=='inactive')VS.recorder.stop();
    return;
  }
  const session=++recSession;
  const current=()=>session===recSession&&$('#voices-dlg').open;
  let stream,recorder,timer;
  const chunks=[];
  const release=()=>{
    clearInterval(timer);
    stream?.getTracks().forEach(track=>track.stop());
    if(session!==recSession)return;
    VS.recorder=null;VS.release=null;
    btn.disabled=false;
    btn.classList.remove('recording');
    btn.textContent='● Grabar';
  };
  btn.disabled=true;
  info.textContent='Esperando acceso al micrófono…';
  try{
    stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:false,noiseSuppression:true,autoGainControl:true}});
    if(!current()){release();return}
    recorder=new MediaRecorder(stream);
    recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};
    recorder.onerror=e=>{
      recorder.onstop=null;
      release();
      if(current())info.textContent=recordingError(e.error||e);
    };
    recorder.onstop=async()=>{
      release();
      if(!current())return;
      if(!chunks.length){info.textContent='No se recibió audio del micrófono.';return}
      btn.disabled=true;
      try{await useRecording(new Blob(chunks,{type:recorder.mimeType}),session)}
      finally{if(current())btn.disabled=false}
    };
    recorder.start();
    VS.recorder=recorder;
    btn.disabled=false;
    info.textContent='';
    btn.classList.add('recording');
    btn.textContent='■ Detener (0 s)';
    const t0=Date.now();
    timer=setInterval(()=>{
      const elapsed=Math.floor((Date.now()-t0)/1000);
      btn.textContent='■ Detener ('+elapsed+' s)';
      if(elapsed>=REF_MAX_S&&recorder.state!=='inactive')recorder.stop();
    },500);
    VS.release=release;
  }catch(err){
    release();
    if(current())info.textContent=recordingError(err);
  }
}

async function saveVoice() {
  const btn = $('#save-voice');
  if (!VS.wav) { toast('Primero grabá o elegí un audio con tu voz.', 5000); return; }
  btn.disabled = true;
  const label = btn.textContent;
  btn.textContent = 'Guardando…';
  try { await saveVoiceNow(); } catch (err) {
    console.warn(err);
    toast(`No pude guardar la voz (${err.message || err}). Probá de nuevo; si sigue, recargá la página.`, 8000);
  } finally {
    btn.textContent = label;
    updateSaveButton();
  }
}

async function saveVoiceNow() {
  const bytes = new Uint8Array(await VS.wav.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  const target = VS.target;
  const lang = recLang();
  const r = await fetch(target ? `/api/my-voices/${target.id}/sample` : '/api/my-voices', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: $('#voice-name').value.trim(), lang, consent: $('#consent').checked, wav_b64: btoa(bin) }),
  });
  if (!r.ok) throw new Error((await ttsError(r)).message);
  const v = await r.json();
  if (target) {
    clearTTS(); // el audio de esta voz cambia en ese idioma
    toast(`Listo: “${target.name}” ahora tiene muestra en ${LANG_NAME[lang]}.`);
    track('muestra-agregada', { idioma: lang });
    cancelAddSample();
  } else {
    toast(`✓ Nueva voz creada: “${v.name}” (${LANG_NAME[lang]}). Elegila en el selector de voz del lector.`, 7000);
    track('voz-clonada', { idioma: lang });
  }
  VS.wav = null;
  $('#voice-name').value = '';
  $('#consent').checked = false;
  $('#rec-preview').hidden = true;
  $('#rec-info').textContent = '';
  await loadVoices();
  // La lista está arriba de todo: en el celular, quien guardó está abajo y no la ve. La mostramos y resaltamos la voz.
  const li = document.querySelector(`#my-voices li[data-voice="${CSS.escape(String(target?.id || v.id))}"]`);
  if (li) {
    li.scrollIntoView({ behavior: window.VOZ_A11Y?.reduceMotion?.() ? 'auto' : 'smooth', block: 'center' });
    li.classList.remove('just-saved');
    void li.offsetWidth;
    li.classList.add('just-saved');
  }
}

async function allowChatterbox(){
 if(window.AV_DESKTOP)return true;
 try{
  const cb=await import('./src/chatterbox.js');
  let last=-1;
  return await cb.request(s=>{if(s!==last){toast(s,3000);last=s}});
 }catch(e){toast(e.message,7000);return false}
}
{
  if(!window.AV_DESKTOP)$('#personal-engine option[value="chatterbox"]').textContent+=' · 1.56 GB';
  $('#personal-engine').value=window.VOZ_WEB.personalEngine();
  $('#personal-engine').onchange=async e=>{
    const next=e.target.value;
    if(next==='chatterbox'&&!await allowChatterbox()){e.target.value=window.VOZ_WEB.personalEngine();return}
    if(R.playing)stop();
    localStorage.setItem('av-personal-engine',next);
    clearTTS();
    await loadVoices();
  };
  window.addEventListener('cb-removed',()=>{
    localStorage.setItem('av-personal-engine','pocket');
    $('#personal-engine').value='pocket';
    for(const l of ['es','en','pt'])if(settings.voices[l]==='k:cb:aeda')settings.voices[l]='k:pk:aeda';
    saveSettings();clearTTS();loadVoices();
  });
}
if(window.AV_DESKTOP){
  document.title='Aedovox · Alpha 1.1';
  document.querySelector('.foot-code small').textContent='Alpha 1.1';
  for(const b of document.querySelectorAll('[data-desktop]'))b.hidden=false;
  $('#av-hq').textContent='Pocket';
  $('#av-natural').textContent='Kokoro';
}
function openVoices() {
  if (!VS.target) setRecLang(R.book ? R.lang : recLang()); // por defecto, el idioma de lo que estás leyendo
  renderMyVoices();
  $('#voices-dlg').showModal();
  loadVoices();
}

$('#my-voices-btn').onclick = openVoices;
$('#voices-mini').onclick = openVoices; // web: el botoncito de arriba
$('#my-voices-link').onclick = openVoices;
$('#rec').onclick = toggleRecording;
// En iPhone, "audio/*" deja grises algunos .wav en Archivos: ahí mostramos todos los archivos y revisamos después.
if (IOS) $('#voice-file').removeAttribute('accept');
// El campo se vacía recién cuando terminamos de leer: en iPhone, vaciarlo antes puede borrar la copia del archivo.
$('#voice-file').onchange = async (e) => { const f = e.target.files[0]; if (f) await useRecording(f); e.target.value = ''; };
$('#voice-name').oninput = updateSaveButton;
$('#consent').onchange = updateSaveButton;
$('#save-voice').onclick = saveVoice;
$('#voices-dlg').addEventListener('close', () => {
  if(VS.recorder&&VS.recorder.state!=='inactive')VS.recorder.stop();
  VS.release?.();
  recSession++;
  $('#rec').disabled=false;
  if(!VS.wav)$('#rec-info').textContent='';
  if(VS.target)cancelAddSample();
});
$('#add-sample-cancel').onclick = cancelAddSample;
for (const i of document.querySelectorAll('input[name=rec-lang]')) i.onchange = () => setRecLang(recLang());

/* =========================================================
   Eventos
   ========================================================= */
// En iPhone: se muestran todos los archivos (con la lista de formatos, a veces quedan grises los .md, .mobi o .epub)
// y el campo se vacía recién cuando terminamos de leerlos (vaciarlo antes puede borrar la copia temporal del archivo).
if (IOS) $('#file-input').removeAttribute('accept');
$('#file-input').onchange = async (e) => { await importFiles([...e.target.files]); e.target.value = ''; };
document.querySelector('label[for=file-input]').onkeydown = (e) => {
  if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#file-input').click(); }
};

let dragDepth = 0;
window.addEventListener('dragenter', (e) => { e.preventDefault(); dragDepth++; $('#drop-overlay').hidden = false; });
window.addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; $('#drop-overlay').hidden = true; } });
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', (e) => {
  e.preventDefault();
  dragDepth = 0;
  $('#drop-overlay').hidden = true;
  if (e.dataTransfer?.files?.length) importFiles([...e.dataTransfer.files]);
});

$('#back').onclick = leaveReader;
$('#np-open').onclick = restoreBook;
$('#np-play').onclick = () => (R.playing ? stop() : play());
$('#np-close').onclick = closeBook;
$('#bookmark-btn').onclick = toggleBookmark;
$('#notes-btn').onclick = () => { renderNotes(); $('#notes-dlg').showModal(); };
// Modo TDAH (tdah.js): texto palabra por palabra sobre un fondo animado, o minijuegos.
$('#tdah-btn').onclick = async () => {await import('./tdah.js'); if(R.book) window.TDAH.open({
  title: R.book?.title,
  state() {
    const text = R.pages[R.page]?.[R.s] || '';
    const engine = pickVoice(R.lang)?.engine;
    const isNeural = isNeuralEngine(engine);
    // El audio cargado tiene que ser el de esta frase (al pasar de frase, un instante sigue el anterior).
    const fresh = R.srcKey === `${R.page}:${R.s}`;
    const clock=audio;
    const neural = isNeural && fresh && clock.duration > 0 && isFinite(clock.duration);
    // Voces neuronales: el servidor dice cuándo empieza cada palabra. Voces del sistema: avisan cada palabra.
    let frac;
    if (neural) frac = clock.currentTime / clock.duration;
    else if (isNeural) frac = 0; // todavía no llegó el audio de esta frase
    else frac = R.playing ? (performance.now() - (R.sentAt || 0)) / 1000 / Math.max(0.6, text.length / 13 / Math.max(0.5, settings.rate)) : 0;
    return {
      text, upcoming: upcoming(3), playing: R.playing, frac: Math.max(0, Math.min(1, frac)),
      marks: neural ? ttsMarks.get(clock.src) : null, at: clock.currentTime,
      word: !neural && R.wordAt >= 0 ? R.wordAt : null,
    };
  },
  toggle: () => (R.playing ? stop() : play()),
  prev: () => stepSentence(-1),
  next: () => stepSentence(1),
}); };
// Lo que subrayaste o marcaste en el celular aparece al volver a la Mac.
async function refreshNotes() {
  if (!R.book || document.hidden) return;
  const id = R.book.id;
  const n = await db.getNotes(id).catch(() => null);
  if (!n || R.book?.id !== id || JSON.stringify(n) === JSON.stringify(R.notes)) return;
  R.notes = n;
  paintMarks();
  updateBookmarkBtn();
  if ($('#notes-dlg').open) renderNotes();
}
window.addEventListener('focus', refreshNotes);
document.addEventListener('visibilitychange', refreshNotes);
$('#notes-dlg [data-close]').onclick = () => $('#notes-dlg').close();
async function copyText(text, host = document.querySelector('dialog[open]') || document.body) {
  try { await navigator.clipboard.writeText(text); return true; } catch {
    const t = el('textarea'); // respaldo para la app de Mac si el portapapeles moderno no está disponible
    t.value = text;
    host.append(t);
    t.select();
    const ok = document.execCommand('copy');
    t.remove();
    return ok;
  }
}
$('#notes-copy').onclick = async () => {
  const ok = await copyText(notesMarkdown(), $('#notes-dlg'));
  toast(ok ? 'Notas copiadas. Pegalas donde quieras (Notas, Obsidian, un documento…).' : 'No pude copiar.');
};
$('#hl-dlg').addEventListener('close', () => {
  if (!editing) return;
  if ($('#hl-dlg').returnValue === 'save') {
    editing.note = $('#hl-note').value.trim();
    saveNotes();
    paintMarks();
  }
  editing = null;
});
$('#hl-remove').onclick = () => {
  R.notes.highlights.splice(R.notes.highlights.indexOf(editing), 1);
  editing = null;
  saveNotes();
  paintMarks();
  $('#hl-dlg').close();
};
// Selección con el mouse: aparecen "Subrayar" y "Nota" junto al texto. La lectura sigue.
$('#text').addEventListener('mousedown', () => { userBusyUntil = Date.now() + 8000; });
document.addEventListener('mouseup', (e) => {
  if (e.target.closest?.('#sel-tools')) return;
  setTimeout(showSelTools, 0);
});
document.addEventListener('keyup', (e) => { if (e.shiftKey) showSelTools(); });
document.addEventListener('selectionchange', () => { if (!selectedText()) hideSelTools(); });
$('.reader-main').addEventListener('wheel', () => { userBusyUntil = Date.now() + 6000; hideSelTools(); }, { passive: true });
$('#sel-tools').addEventListener('mousedown', (e) => e.preventDefault()); // que no se pierda la selección
$('#sel-tools').onclick = (e) => {
  const act = e.target.closest('button')?.dataset.act;
  if (act === 'loop') {
    const sel = selectionRange();
    getSelection().removeAllRanges();
    hideSelTools();
    if (sel) startLoop(R.page, sel.start.s, sel.end.s);
  } else if (act) addHighlight(act === 'note');
};
$('#hl-loop').onclick = () => {
  const h = editing;
  $('#hl-dlg').close();
  if (h) startLoop(h.page, h.start.s, h.end.s);
};
$('#notes-review').onclick = () => { $('#notes-dlg').close(); startReview(); };
const noteTools=bindNotes(()=>({R,notesMarkdown,notesInOrder,saveNotes,stop,tts,pickVoice,paintMarks}));
$('#study-exit').onclick = endStudy;

// Índice y buscador
$('#toc-btn').onclick = () => openToc('toc');
$('#toc-tab').onclick = () => showTocTab('toc');
$('#search-tab').onclick = () => showTocTab('search');
$('#toc-dlg [data-close]').onclick = () => $('#toc-dlg').close();
$('#search-input').oninput = () => { clearTimeout(searchTimer); searchTimer = setTimeout(runSearch, 180); };

// Ajustes de lectura
$('#read-btn').onclick = (e) => { e.stopPropagation(); togglePop($('#read-pop'), e.currentTarget); };
$('#read-pop').onclick = (e) => {
  e.stopPropagation();
  const b = e.target.closest('button');
  if (!b) return;
  const r = settings.reading;
  if (b.dataset.size) r.size = Math.max(15, Math.min(34, r.size + Number(b.dataset.size)));
  else { const key = b.closest('.seg')?.dataset.key; if (key) r[key] = b.dataset.v; }
  applyReading();
  saveSettings();
};

// Temporizador
$('#sleep-btn').onclick = (e) => { e.stopPropagation(); togglePop($('#sleep-pop'), e.currentTarget); };
$('#sleep-pop').onclick = (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  closePops();
  setSleep(b.dataset.min === 'chapter' ? 'chapter' : Number(b.dataset.min));
};
document.addEventListener('click', (e) => { if (!e.target.closest?.('.popover')) closePops(); });

// Más opciones del libro, descargas y pronunciación
$('#reader-more').onclick = () => openBookMenu(R.book.id);
$('#dl-dlg [data-close]').onclick = () => $('#dl-dlg').close();
$('#dlm-dlg [data-close]').onclick = () => $('#dlm-dlg').close();
$('#dlm-btn').onclick = openDownloadManager;
$('#dl-all').onclick = () => { DL.sel = new Set(DL.chapters.map((_, i) => i)); renderDl(); };
$('#dl-none').onclick = () => { DL.sel = new Set(); renderDl(); };
$('#dl-save').onclick = () => saveDownload([...DL.sel].sort((a, b) => a - b));
$('#dl-remove').onclick = () => {
  if (confirm('¿Quitar el audio descargado de este libro? Se libera ese espacio; lo podés volver a descargar cuando quieras.')) saveDownload([]);
};
$('#dl-export').onclick = exportAudio;
$('#pron-link').onclick = () => { renderPron(); $('#pron-dlg').showModal(); $('#pron-from').focus(); };

/* ---------- Celular: acceso por Tailscale ---------- */
const PHONE = { link: null };
async function renderPhone() {
  const st = await (await fetch('/api/acceso/estado')).json();
  const mark = (id, ok) => $(id).classList.toggle('ok', !!ok);
  mark('#ph-ts', st.running);
  $('#ph-ts-text').textContent = !st.installed ? 'Instalá Tailscale desde tailscale.com y entrá con tu cuenta.'
    : !st.running ? 'Abrí Tailscale (arriba, en la barra de menú) y conectate.'
    : `Conectada como ${st.owner || 'tu cuenta'}. Solo esa cuenta va a poder entrar.`;
  mark('#ph-pin', st.pin);
  $('#ph-pin-text').textContent = st.pin ? 'PIN guardado. Podés cambiarlo (los teléfonos van a tener que escribirlo de nuevo).' : 'Lo vas a escribir una vez en cada teléfono.';
  const on = st.serving;
  mark('#ph-on', on);
  $('#ph-activate').disabled = !st.running || !st.pin;
  $('#ph-activate').hidden = on;
  $('#ph-link').hidden = on || !PHONE.link;
  $('#ph-on-text').textContent = on ? 'Activo.' : PHONE.link
    ? 'Falta un paso en tu cuenta de Tailscale: activar las direcciones seguras (HTTPS). Abrí la página, tocá el botón para activarlo y volvé a tocar Activar.'
    : !st.pin ? 'Primero elegí el PIN.' : 'Publica Aedovox solo dentro de tu red privada.';
  $('#ph-ready').hidden = !st.enabled;
  for(const el of document.querySelectorAll('#ph-ready > p'))el.hidden=!on;
  if(!on&&st.enabled)$('#ph-on-text').textContent='Acceso interrumpido. Revisá Tailscale o desactivá el acceso.';
  $('#ph-url').textContent = st.url || '';
}
$('#phone-btn').onclick = () => { $('#phone-dlg').showModal(); renderPhone(); };
$('#ph-pin-save').onclick = async () => {
  const r = await fetch('/api/acceso/pin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ pin: $('#ph-pin-input').value }) });
  const d = await r.json();
  if (!r.ok) { toast(d.error); return; }
  $('#ph-pin-input').value = '';
  toast('PIN guardado.');
  renderPhone();
};
$('#ph-activate').onclick = async () => {
  const b = $('#ph-activate');
  b.disabled = true;
  b.textContent = 'Activando…';
  const d = await (await fetch('/api/acceso/activar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: true }) })).json();
  b.textContent = 'Activar';
  PHONE.link = d.link || null;
  if (!d.ok && !d.link) toast(`Tailscale: ${d.message || 'no respondió'}`, 8000);
  renderPhone();
};
$('#ph-link').onclick = () => {
  if(PHONE.link?.startsWith('https://login.tailscale.com/'))location.href=PHONE.link;
};
window.addEventListener('phone-update',()=>{if(!R.book)renderLibrary();else refreshNotes()});
$('#ph-copy').onclick = async () => toast(await copyText($('#ph-url').textContent) ? 'Dirección copiada.' : 'No pude copiar.');
$('#phone-dlg [data-close]').onclick = () => $('#phone-dlg').close();
$('#ph-off').onclick = async () => {
  const off=await (await fetch('/api/acceso/activar', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ on: false }) })).json();
  PHONE.link = null;
  toast(off.ok?'Acceso desde el celular desactivado.':'Acceso bloqueado. Revisá Tailscale Serve.');
  renderPhone();
};
$('#pron-dlg [data-close]').onclick = () => $('#pron-dlg').close();
$('#pron-add').onclick = () => {
  const from = $('#pron-from').value.trim(), to = $('#pron-to').value.trim();
  if (!from || !to) { toast('Completá las dos casillas.'); return; }
  settings.pron = [...settings.pron.filter((p) => p.from.toLowerCase() !== from.toLowerCase()), { from, to }];
  saveSettings();
  clearTTS();
  $('#pron-from').value = '';
  $('#pron-to').value = '';
  renderPron();
  $('#pron-from').focus();
};
$('#pron-to').onkeydown = (e) => { if (e.key === 'Enter') $('#pron-add').click(); };
$('#pron-test').onclick = async () => {
  const to = $('#pron-to').value.trim() || $('#pron-from').value.trim();
  const choice = pickVoice(R.lang);
  if (!to || !choice) return;
  if (isNeuralEngine(choice.engine)) {
    try { const a = new Audio(await fetchTTS(to, choice.id, 1)); a.play(); } catch (err) { toast(err.message); }
  } else {
    const u = new SpeechSynthesisUtterance(to);
    if (choice.voice) u.voice = choice.voice;
    speechSynthesis.speak(u);
  }
};
/* =========================================================
   Celular (versión web): el mismo reproductor que la app del teléfono (movil.html de la Mac).
   Usa el motor de este lector: estos botones manejan los de la barra de abajo.
   ========================================================= */
function mSentence(d) {
  let { page, s } = R;
  s += d;
  while (page >= 0 && page < R.pages.length) {
    const n = (R.pages[page] || []).length;
    if (s >= 0 && s < n) return R.pages[page][s];
    if (s < 0) { page -= 1; s = page >= 0 ? (R.pages[page] || []).length - 1 : 0; } else { page += 1; s = 0; }
  }
  return '';
}
const tracker=focusTracker($('#m-now'),audio,ttsMarks,R);
function mSync() {
  if (!R.book || !R.pages || !$('#m-top')) return;
  $('#m-prev').textContent = mSentence(-1);
  tracker.sync(R.pages[R.page]?.[R.s] || (R.book.total ? '' : 'Este archivo no tiene texto para leer.'));
  $('#m-next').textContent = mSentence(1);
  $('#m-book').textContent = R.book.title;
  $('#m-chapter').textContent = chapterAt(R.page, R.s)?.title || R.book.author || '';
  $('#m-bar').style.width = `${Math.round(progressOf() * 1000) / 10}%`;
  $('#m-where').textContent = $('#page-label').textContent;
  $('#m-where').title = $('#page-label').title;
  $('#m-status').textContent = $('#play').classList.contains('loading') ? 'Preparando la voz…' : pickVoice(R.lang)?.label || '';
  paintPlay($('#mb-play'));
  $('#mb-rate-val').textContent = `${Number(settings.rate).toFixed(settings.rate % 1 ? 1 : 0)}×`;
  const left = SLEEP.until ? Math.max(1, Math.ceil((SLEEP.until - Date.now()) / 60000)) : 0;
  $('#mb-sleep-left').textContent = SLEEP.chapter ? 'fin cap.' : left ? `${left} min` : 'dormir';
  $('#mb-sleep').classList.toggle('on', Boolean(SLEEP.chapter || left));
  $('#mb-bookmark').setAttribute('aria-pressed', $('#bookmark-btn').getAttribute('aria-pressed'));
}
new MutationObserver(mSync).observe($('#play'), { attributes: true, attributeFilter: ['class'] });

// ↺15 / ↻15: el audio va de a una frase, así que se saltan las frases que entran en unos 15 segundos.
function mSkip(dir) {
  let { page, s } = R;
  let chars = 0;
  while (chars < 15 * 15) {
    s += dir;
    if (s < 0) {
      do { page--; } while (page >= 0 && !R.pages[page].length);
      if (page < 0) { page = 0; s = 0; break; }
      s = R.pages[page].length - 1;
    } else if (s >= (R.pages[page]?.length || 0)) {
      do { page++; } while (page < R.pages.length && !R.pages[page].length);
      if (page >= R.pages.length) return;
      s = 0;
    }
    chars += R.pages[page][s].length;
  }
  jumpTo(page, s);
}

function mSheet(title, build) {
  $('#m-sheet-title').textContent = title;
  const body = $('#m-sheet-body');
  body.replaceChildren();
  build(body);
  if (!$('#m-sheet').open) $('#m-sheet').showModal();
}
const mCloseSheet = () => $('#m-sheet').close();
function mOpt(text, side, onclick, cls = '') {
  const b = el('button', `m-opt ${cls}`.trim(), text);
  b.type = 'button';
  if (side) b.append(el('span', '', side));
  b.onclick = onclick;
  return b;
}
function mChips(list, current, onpick) {
  const box = el('div', 'm-chips');
  for (const [v, label] of list) {
    const b = el('button', v === current ? 'on' : '', label);
    b.type = 'button';
    b.onclick = () => onpick(v);
    box.append(b);
  }
  return box;
}

function mRate() {
  mSheet('Velocidad', (body) => {
    const val = el('div', 'm-rate-val', `${Number(settings.rate).toFixed(1)}×`);
    const range = el('input', 'm-rate-range');
    Object.assign(range, { type: 'range', min: 0.5, max: 2.5, step: 0.1, value: settings.rate });
    const apply = (v) => {
      const r = $('#rate');
      r.value = v;
      r.dispatchEvent(new Event('input'));
      r.dispatchEvent(new Event('change'));
      mSync();
    };
    range.oninput = () => { val.textContent = `${Number(range.value).toFixed(1)}×`; };
    range.onchange = () => apply(range.value);
    body.append(val, range, mChips([0.8, 1, 1.2, 1.5, 2].map((v) => [v, `${v}×`]), Number(settings.rate), (v) => { apply(v); mRate(); }));
  });
}

function mVoices() {
  mSheet('Voz', (body) => {
    const { c, k, sys } = voiceOptions(R.lang);
    const cur = pickVoice(R.lang)?.value;
    const groups = new Map();
    if (c.length) groups.set('Mis voces', c);
    for (const o of k) groups.set(o.group, [...(groups.get(o.group) || []), o]);
    if (sys.length) groups.set('Voces del sistema', sys);
    for (const [label, opts] of groups) {
      body.append(el('h4', '', label));
      for (const o of opts) {
        body.append(mOpt(o.label, o.value === cur ? '✓' : '', () => {
          $('#voice').value = o.value;
          $('#voice').dispatchEvent(new Event('change'));
          mCloseSheet();
          mSync();
        }, o.value === cur ? 'cur' : ''));
      }
    }
    // Va al final y dice "del texto": arriba de las voces parecía el idioma de la voz.
    body.append(el('h4', '', 'Idioma del texto'), mChips([['es', 'Español'], ['en', 'English'], ['pt', 'Português']], R.lang, (v) => {
      $('#lang').value = v;
      $('#lang').dispatchEvent(new Event('change'));
      mVoices();
    }));
    if(updateExpression(pickVoice(R.lang))){
      const opts=[...$('#expr input')].map(input=>[input.value,input.nextElementSibling.textContent]);
      body.append(el('h4','',$('#expr legend').textContent),mChips(opts,settings.expr,value=>{
        document.querySelector('#expr input[value="'+value+'"]').click();
        mVoices();
      }));
    }
    body.append(el('h4', '', 'Más'),
      mOpt('+ Clonar una voz', '', () => { mCloseSheet(); openVoices(); }, 'act'),
      mOpt('Pronunciación', '', () => { mCloseSheet(); $('#pron-link').click(); }, 'act'));
  });
}

function mSleep() {
  mSheet('Temporizador para dormir', (body) => {
    const cur = SLEEP.chapter ? 'chapter' : SLEEP.until ? 'on' : 0;
    for (const [v, label] of [[0, 'Apagado'], [15, '15 minutos'], [30, '30 minutos'], [45, '45 minutos'], [60, '1 hora'], ['chapter', 'Al terminar el capítulo']]) {
      body.append(mOpt(label, v === cur ? '✓' : '', () => { setSleep(v); mCloseSheet(); }, v === cur ? 'cur' : ''));
    }
  });
}

function pageView(){
  studio.view('page');
  highlight();
}
$('#av-mode').onclick=()=>{
  const mode=$('#reader').dataset.view;
  if(mode==='listen')pageView();
  else {
    studio.view(mode==='page'?'focus':'listen');
    mSync();
  }
};

$('#m-close').onclick = leaveReader;
$('#m-more').onclick = () => openBookMenu(R.book.id);
$('#mb-play').onclick = () => (R.playing ? stop() : play());
$('#mb-prev').onclick = () => stepSentence(-1);
$('#mb-next').onclick = () => stepSentence(1);
$('#mb-back').onclick = () => mSkip(-1);
$('#mb-fwd').onclick = () => mSkip(1);
$('#mb-rate').onclick = mRate;
$('#mb-toc').onclick = () => openToc('toc');
$('#mb-sleep').onclick = mSleep;
$('#mb-voice').onclick = mVoices;
$('#mb-read').onclick = (e) => { e.stopPropagation(); togglePop($('#read-pop'), e.currentTarget); };
$('#mb-mark').onclick = () => { pageView(); toast('Seleccioná el texto con el dedo para subrayarlo o anotarlo.'); };
$('#mb-bookmark').onclick = toggleBookmark;
$('#mb-notes').onclick = () => $('#notes-btn').click();
$('#mb-tdah').onclick = () => $('#tdah-btn').click();
$('#m-sheet-close').onclick = mCloseSheet;
$('#m-sheet').addEventListener('click', (e) => { if (e.target === e.currentTarget) mCloseSheet(); }); // tocar afuera cierra

applyReading();
$('#theme-btn').onclick = () => {
  const i = THEMES.findIndex(([k]) => k === settings.reading.theme);
  const [key, name] = THEMES[(i + 1) % THEMES.length];
  settings.reading.theme = key;
  applyReading();
  saveSettings();
  toast(`Tema: ${name}`, 1800);
};
for (const btn of document.querySelectorAll('#view-switch button')) btn.onclick = () => setLibView(btn.dataset.view);
$('#select-btn').onclick = () => setSelecting(!SEL.on);
$('#hero-paste').onclick = openPaste;
$('#sel-all').onclick = selectAllVisible;
$('#sel-done').onclick = () => setSelecting(false);
$('#sel-dl').onclick = downloadSelected;
$('#sel-undl').onclick = undownloadSelected;
$('#sel-shelf').onclick = () => shelfSelected('add');
$('#sel-unshelf').onclick = () => shelfSelected('remove');
$('#sel-delete').onclick = deleteSelected;
$('#page-label').onclick = cycleProg;
$('#m-where').onclick = cycleProg;
$('#m-where').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); cycleProg(); } };
$('#page-label').onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); cycleProg(); } };
$('#play').onclick = () => (R.playing ? stop() : play());
$('#prev-sent').onclick = () => stepSentence(-1);
$('#next-sent').onclick = () => stepSentence(1);
$('#prev-page').onclick = () => jumpTo(R.page - 1, 0);
$('#next-page').onclick = () => jumpTo(R.page + 1, 0);
const navigation = pagePreview({R,isPdf,chapterAt,jumpTo,loadPdf});

const rate = $('#rate');
rate.value = settings.rate;
$('#rate-out').textContent = `${Number(settings.rate).toFixed(1)}×`;
rate.oninput = () => { const v = `${Number(rate.value).toFixed(1)}×`; $('#rate-out').textContent = v; rate.setAttribute('aria-valuetext', v); };
rate.onchange = () => { settings.rate = Number(rate.value); saveSettings(); saveBookPrefs(); restartIfPlaying(); };

document.querySelector(`#expr input[value="${settings.expr}"]`).checked = true;
$('#expr').onchange = (e) => {
  settings.expr = e.target.value;
  saveSettings();
  saveBookPrefs();
  if (R.playing) restartIfPlaying();
  else if(window.AV_DESKTOP)primeOpening(R.book);
  else prepareAhead();
};

$('#lang').onchange = (e) => {
  // Según lo que se está por leer: en un libro bilingüe se puede cambiar donde cambia el idioma.
  const here = R.pages.slice(R.page, R.page + 6).flat().join(' ').slice(0, 6000);
  const sure = sureLang(here) || sureLang(textSamples(R.pages));
  if (wrongLang(e.target.value, sure)) {
    e.target.value = R.lang;
    toast(`Este texto está en ${LANG_NAME[sure]} y se lee en ${LANG_NAME[sure]}. Cualquier voz de la lista lo lee, también si la grabaste en otro idioma.`, 9000);
    return;
  }
  R.lang = e.target.value;
  R.book.lang = R.lang;
  db.putBook(R.book);
  $('#text').lang = R.lang;
  fillVoiceSelect();
  if (R.playing) restartIfPlaying(); else prepareAhead();
};
$('#voice').onchange = async (e) => {
  const next=e.target.value,book=R.book,lang=R.lang;
  if(next==='k:cb:aeda'||(next.startsWith('c:')&&window.VOZ_WEB.personalEngine()==='chatterbox')){
    fillVoiceSelect();
    if(!await allowChatterbox()||R.book!==book||R.lang!==lang)return;
    e.target.value=next;
  }
  settings.voices[R.lang] = next;
  updateExpression(pickVoice(R.lang));
  saveSettings();
  saveBookPrefs();
  if (pickVoice(R.lang)?.engine === 'clone') warmClone(); else cancelPrep();
  if (R.playing) restartIfPlaying();
  else if(window.AV_DESKTOP)primeOpening(R.book);
  else prepareAhead();
};

$('#toggle-view').onclick = (e) => {
  pageView();
  R.showPdf = !R.showPdf;
  e.currentTarget.textContent = R.showPdf ? 'Ver texto' : 'Ver página';
  e.currentTarget.setAttribute('aria-pressed', R.showPdf);
  $('#text').hidden = R.showPdf;
  $('#pdf-wrap').hidden = !R.showPdf;
  if (R.showPdf) renderPdfPage(); else highlight();
};

document.addEventListener('keydown', (e) => {
  if (navigation.key(e)) return;
  const inLibrary = !$('#library').hidden && !document.querySelector('dialog[open]');
  if (inLibrary && SEL.on && e.key === 'Escape') { setSelecting(false); return; }
  if (inLibrary && SEL.on && (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'a' && !/INPUT|TEXTAREA/.test(e.target.tagName)) {
    e.preventDefault();
    selectAllVisible();
    return;
  }
  if (e.key === 'Escape' && !$('#library').hidden && LIB.shelf && !document.querySelector('dialog[open]')) {
    LIB.shelf = null;
    renderLibrary();
    return;
  }
  if (e.key === 'Escape') closePops();
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'f' && !$('#reader').hidden && !document.querySelector('dialog[open]')) {
    e.preventDefault();
    openToc('search');
    return;
  }
  const tag = e.target.tagName;
  if (e.metaKey || e.ctrlKey || ['INPUT', 'SELECT', 'TEXTAREA', 'BUTTON'].includes(tag) || document.querySelector('dialog[open]')) return;
  if ($('#reader').hidden) { // en la biblioteca, con un libro sonando: espacio pausa o sigue
    if (e.key === ' ' && R.minimized) { e.preventDefault(); R.playing ? stop() : play(); }
    return;
  }
  if (e.key === ' ') { e.preventDefault(); R.playing ? stop() : play(); }
  else if (e.key === 'ArrowRight') stepSentence(1);
  else if (e.key === 'ArrowLeft') stepSentence(-1);
  else if (e.key === 'Escape') { if (!$('#sel-tools').hidden) { getSelection().removeAllRanges(); hideSelTools(); } else leaveReader(); }
  else if (e.key.toLowerCase() === 'm' && !e.altKey) toggleBookmark();
});

// La web se actualiza sola al volver a la pestaña (web-api.js): solo si no corta nada, y después vuelve al mismo libro.
window.VOZ_APP = {
  idle: () => !R.playing && !importing && !VS.recorder && !VS.wav && !EXPORTING.on && !R.book?.temp
    && !document.querySelector('dialog[open]') && !document.documentElement.classList.contains('tdah-on')
    && !/^(INPUT|TEXTAREA)$/.test(document.activeElement?.tagName || '') && !selectedText(),
  leaving: () => { if (R.book && !$('#reader').hidden) sessionStorage.setItem('va-volver', R.book.id); },
};

window.addEventListener('pagehide', () => {
  if (!R.book) return;
  clearTimeout(saveTimer);
  savePosition(true, true);
});

migrateFromBrowser()
  .catch((e) => toast(`No se pudo copiar la biblioteca anterior: ${e.message}`, 8000))
  .then(() => purgeTemp())
  .then(() => ensureGuide())
  .catch((e) => console.warn(e))
  .finally(renderLibrary)
  .then(() => {
    const back = sessionStorage.getItem('va-volver');
    sessionStorage.removeItem('va-volver');
    if (back && !R.book) return openBook(back);
  })
  .catch((e) => console.warn(e));

/* =========================================================
   Libros descargados: flechita en la tapa (como en Spotify) y administrador de descargas y espacio
   ========================================================= */

async function loadDownloads() {
  try {
    const d = await fetch('/api/clone/downloads').then((r) => r.json());
    DLS.list = d.downloads || [];
    DLS.offline = !!d.offline;
  } catch { DLS.offline = true; }
  // Mientras algo se descarga, la flechita muestra el avance.
  clearTimeout(DLS.timer);
  if (DLS.list.some((d) => d.done < d.total)) DLS.timer = setTimeout(() => loadDownloads().then(refreshBadges), 8000);
  // Descargas anteriores a este cambio no saben cuántos capítulos tiene el libro: se calcula una vez.
  for (const d of DLS.list) if (d.of == null && DLS.of[d.book] == null) chapterCount(d.book);
}

async function chapterCount(id) {
  DLS.of[id] = -1;
  try {
    const book = LIB.books.find((b) => b.id === id) || (await db.books()).find((b) => b.id === id);
    if (!book) return;
    await ensureToc(book);
    DLS.of[id] = chapterList(book, (await db.getText(id)) || []).length;
    refreshBadges();
  } catch { /* queda como "algunos capítulos" */ }
}

function dlState(b) {
  const list = DLS.list.filter((d) => d.book === b.id);
  if (!list.length) return DLS.offline && b.download?.chapters?.length ? { kind: 'part', frac: 1, bytes: 0, list } : null;
  const total = list.reduce((a, d) => a + d.total, 0);
  const done = list.reduce((a, d) => a + d.done, 0);
  const bytes = list.reduce((a, d) => a + d.bytes, 0);
  const complete = list.some((d) => { const of = d.of ?? DLS.of[d.book]; return of > 0 && d.pages.length >= of && d.done >= d.total; });
  return { kind: done < total ? 'busy' : complete ? 'full' : 'part', frac: total ? done / total : 1, bytes, list };
}

function dlBadge(st) {
  const ring = st.kind === 'busy'
    ? `<circle class="ring" cx="10" cy="10" r="8.6" stroke-dasharray="${(st.frac * 54.04).toFixed(1)} 54.04" transform="rotate(-90 10 10)"/>` : '';
  const s = el('span', `dl-badge ${st.kind}`);
  s.innerHTML = DL_SVG(ring);
  s.title = st.kind === 'full' ? 'Descargado completo' : st.kind === 'busy' ? `Descargando… ${Math.round(st.frac * 100)} %` : 'Algunos capítulos descargados';
  return s;
}

function refreshBadges() {
  for (const card of document.querySelectorAll('.card[data-id]')) {
    const b = LIB.books.find((x) => x.id === card.dataset.id);
    card.querySelector('.dl-badge')?.remove();
    const st = b && dlState(b);
    if (st) card.append(dlBadge(st));
  }
  if ($('#dlm-dlg').open) renderDownloadManager();
}

async function openDownloadManager() {
  $('#dlm-dlg').showModal();
  renderDownloadManager();
  await loadDownloads();
  renderDownloadManager();
  fetch('/api/disk').then((r) => r.json()).then((d) => { DLS.disk = d; renderDownloadManager(); }).catch(() => {});
}

function renderDownloadManager() {
  const books = LIB.books.filter((b) => dlState(b));
  const dlBytes = DLS.list.reduce((a, d) => a + d.bytes, 0);
  const parts = [`Descargas: ${fmtSize(dlBytes)}`];
  if (DLS.disk) {
    parts.push(`audio temporal: ${fmtSize(Math.max(0, DLS.disk.audio - dlBytes))}`);
    parts.push(`libre en el disco: ${fmtSize(DLS.disk.free)}`);
  }
  $('#dlm-space').textContent = parts.join(' · ');
  const list = $('#dlm-list');
  list.replaceChildren();
  if (DLS.offline) list.append(el('p', 'muted', 'El motor de tu voz todavía está arrancando: en un momento aparecen tus descargas.'));
  else if (!books.length) {
    list.append(el('p', 'muted', 'Todavía no descargaste ningún libro. Para hacerlo, abrí las opciones de un libro (⋯ en su tapa) y elegí "Descargar o exportar audio".'));
  }
  for (const b of books) {
    const st = dlState(b);
    const row = el('div', 'dlm-row');
    const info = el('div', 'dlm-info');
    const chapters = st.list.reduce((a, d) => a + d.pages.length, 0);
    const of = st.list.map((d) => d.of ?? DLS.of[d.book]).find((n) => n > 0);
    const voices = st.list.map((d) => neural.my.find((v) => v.id === d.voice_id)?.name || 'tu voz').join(', ');
    const what = st.kind === 'full' ? 'Completo' : `${chapters}${of ? ` de ${of}` : ''} capítulo${chapters === 1 && !of ? '' : 's'}`;
    const state = st.kind === 'busy' ? ` · descargando ${Math.round(st.frac * 100)} %` : '';
    info.append(el('b', null, b.title), el('span', 'muted', `${what}${state} · ${fmtSize(st.bytes)} · ${voices}`));
    const edit = el('button', 'btn small', 'Elegir capítulos');
    edit.onclick = () => { $('#dlm-dlg').close(); openDownloads(b); };
    const del = el('button', 'btn small danger', 'Quitar');
    del.onclick = async () => {
      if (!confirm(`¿Quitar el audio descargado de "${b.title}"? Se liberan ${fmtSize(st.bytes)}. Lo podés volver a descargar cuando quieras.`)) return;
      try { await removeDownloads(b); } catch (e) { toast(e.message); return; }
      toast('Descarga quitada: ese espacio se libera.');
      await loadDownloads();
      DLS.disk = await fetch('/api/disk').then((r) => r.json()).catch(() => DLS.disk);
      refreshBadges();
      renderDownloadManager();
    };
    const badge = dlBadge(st);
    badge.classList.add('inline');
    row.append(badge, info, edit, del);
    list.append(row);
  }
}


/* ---------- App de Mac: copia de la biblioteca compatible con aedovox.com, y tema y accesibilidad arriba ----------
   En la web, la copia la arma web-api.js desde el navegador. En la Mac, la arma el servidor desde la carpeta
   "Mis datos", en el mismo formato .aedovox: así una copia de la Mac se restaura en aedovox.com y al revés. */
if (!document.documentElement.classList.contains('web')) {
  // El pie con el tema y la accesibilidad es de la web: en la Mac, esos dos botones van a la barra de arriba.
  const bar = document.querySelector('#library .topbar');
  const before = $('#backup-btn');
  for (const id of ['theme-btn', 'a11y-btn']) {
    const b = document.getElementById(id);
    if (!b || !bar) continue;
    b.className = 'theme-btn mac-moved';
    if (id === 'a11y-btn') { b.setAttribute('aria-label', 'Accesibilidad'); b.title = 'Accesibilidad'; }
    bar.insertBefore(b, before);
  }
  updateThemeBtn();

  const dlg = $('#backup-dlg');
  const btn = $('#backup-btn');
  btn.hidden = false;
  $('#backup-title').textContent = 'Copia de tu biblioteca';
  dlg.querySelector('p.muted').textContent = 'Tu biblioteca vive en esta Mac, en la carpeta “Voz Alta - Mis datos”. Exportá una copia para seguir en aedovox.com (desde el navegador, con “Restaurar una copia”) o para pasarla a otra Mac. También podés importar acá una copia hecha en la web.';
  const state = async () => {
    const books = (await db.books()).filter((b) => !b.temp && !b.guide);
    $('#backup-state').textContent = books.length ? `Tenés ${plural(books.length, 'libro', 'libros')} en esta Mac.` : 'Todavía no hay libros para exportar.';
    $('#backup-save').disabled = false;
  };
  btn.onclick = async () => { await state(); dlg.showModal(); };
  $('#backup-save').textContent = '⤓ Exportar copia';
  $('#backup-restore').textContent = 'Importar una copia…';
  $('#backup-save').onclick = async (ev) => {
    const b = ev.currentTarget;
    b.disabled = true;
    toast('Armando la copia…', 0);
    try {
      const r = await fetch('/api/backup/export', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voices: $('#backup-voices').checked }),
      });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.status);
      toast(`Copia guardada en Mis datos › ${j.file}. Para seguir en la web, abrí aedovox.com › Restaurar una copia y elegí ese archivo.`, 12000);
    } catch (e) {
      toast(`No pude exportar la copia: ${e.message}`, 8000);
    } finally { b.disabled = false; }
  };
  $('#backup-restore').onclick = () => $('#backup-file').click();
  $('#backup-file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    toast('Importando la copia…', 0);
    try {
      const r = await fetch('/api/backup/import', { method: 'POST', headers: { 'Content-Type': 'application/octet-stream' }, body: f });
      const j = await r.json();
      if (!r.ok) throw new Error(j.error || r.status);
      toast(`Listo: ${plural(j.books, 'libro importado', 'libros importados')}${j.voices ? ` y ${plural(j.voices, 'voz', 'voces')}` : ''}.`, 6000);
      setTimeout(() => location.reload(), 1500);
    } catch (err) {
      toast(`No pude importar la copia: ${err.message}`, 8000);
    } finally { e.target.value = ''; }
  };
}
