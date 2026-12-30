// Aedovox en el celular: tu biblioteca del equipo, audio continuo (sigue con la pantalla bloqueada)
// y "Para el viaje" (las próximas horas guardadas en el teléfono, para escuchar sin señal).
const $ = (s) => document.querySelector(s);
const audio = $('#audio');

/* ---------- Pedidos al equipo ---------- */
async function api(path, { method = 'GET', body } = {}) {
  const r = await fetch(path, {
    method, credentials: 'same-origin',
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  if (r.status === 401) { location.href = '/acceso'; throw new Error('sin sesión'); }
  if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || `Error ${r.status}`);
  return r;
}
const getJSON = (p) => api(p).then((r) => r.json());
const post = (p, body) => api(p, { method: 'POST', body }).then((r) => r.json());
const uuid = () => crypto.randomUUID?.() || ([1e7] + -1e3 + -4e3 + -8e3 + -1e11).replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16));

/* ---------- Viajes guardados en el teléfono (IndexedDB) ----------
   "viajes": uno por libro (dónde vas, cuánto hay). "partes": el audio en pedazos de unos minutos,
   que se bajan de a uno apenas el equipo los tiene listos. */
const idb = (() => {
  let opening;
  const open = () => opening ||= new Promise((res, rej) => {
    const r = indexedDB.open('vozalta-viajes', 2);
    r.onupgradeneeded = (e) => {
      const db = r.result;
      if (e.oldVersion < 2) {
        if (db.objectStoreNames.contains('viajes')) db.deleteObjectStore('viajes'); // formato viejo: un solo archivo
        db.createObjectStore('viajes', { keyPath: 'id' });
        db.createObjectStore('partes', { keyPath: 'id' }).createIndex('book', 'book');
      }
    };
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  const tx = async (store, mode, fn) => {
    const db = await open();
    return new Promise((res, rej) => {
      const t = db.transaction(store, mode);
      const req = fn(t.objectStore(store));
      t.oncomplete = () => res(req?.result);
      t.onerror = () => rej(t.error);
    });
  };
  return {
    all: (store) => tx(store, 'readonly', (s) => s.getAll()),
    get: (store, id) => tx(store, 'readonly', (s) => s.get(id)),
    put: (store, v) => tx(store, 'readwrite', (s) => s.put(v)),
    del: (store, id) => tx(store, 'readwrite', (s) => s.delete(id)),
    parts: (book) => tx('partes', 'readonly', (s) => s.index('book').getAll(book)),
  };
})();

/* ---------- Estado ---------- */
const S = { books: [], shelves: [], settings: { voices: {}, rate: 1, expr: 'equilibrada' }, kokoro: [], my: [], online: true, trips: [], remote: [],
  view: ['shelves', 'listening'].includes(localStorage.getItem('va-vista')) ? localStorage.getItem('va-vista') : 'all', shelf: null };
const P = {
  book: null, pages: null, chapters: [], mode: null, // 'stream' (desdel equipo) o 'trip' (guardado en el teléfono)
  sid: null, timeline: [], ready: 0, done: false, cur: -1, pos: { page: 0, s: 0 },
  trip: null, rate: 1, voice: '', expr: 'equilibrada', waiting: false, pausedAt: 0, retries: 0, sleep: null,
  notes: { bookmarks: [], highlights: [] }, marking: false,
};
const pagesCache = new Map();
localStorage.removeItem('va-viaje'); // de la versión anterior

/* ---------- Utilidades ---------- */
let toastTimer;
function toast(msg, ms = 3500) {
  const t = $('#toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { t.hidden = true; }, ms);
}
$('#toast').addEventListener('click', () => { clearTimeout(toastTimer); $('#toast').hidden = true; }); // se cierra al tocarlo
function el(tag, cls, text) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
}
function coverEl(b, cls = 'cover') {
  if (b.cover) {
    const img = el('img', cls);
    img.src = b.cover;
    img.alt = '';
    return img;
  }
  return el('div', cls, (b.title || '?').slice(0, 18));
}
const fmtMin = (sec) => {
  if (sec < 60) return `${Math.round(sec)} s`;
  const m = Math.round(sec / 60);
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
const pct = (b) => Math.round((b.progress || 0) * 100);

// Avance de cada libro, como en el equipo: tocá el número para pasar de "35 %" a "21:37 / 57:17" (escuchado / total)
// y a "−35:40" (lo que falta). El tiempo se estima por las letras del libro y su velocidad.
const PROG_MODES = ['pct', 'time', 'left'];
let progMode = localStorage.getItem('va-prog') || 'pct';
const clock = (sec) => {
  const t = Math.max(0, Math.round(sec));
  const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), s = t % 60;
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
};
function progLabel(b) {
  const done = (b.progress || 0) >= 0.999;
  const pc = b.pageChars;
  if (progMode === 'pct' || !pc?.length) return done ? '✓' : pct(b) ? `${pct(b)} %` : '';
  const cps = 13 * (b.prefs?.rate || S.settings.rate || 1);
  const total = pc.reduce((a, n) => a + n, 0);
  const page = Math.min(b.pos?.page || 0, pc.length - 1);
  let read = 0;
  for (let i = 0; i < page; i++) read += pc[i];
  if (b.counts?.[page]) read += pc[page] * Math.min(1, (b.pos?.s || 0) / b.counts[page]);
  if (done) read = total;
  if (progMode === 'time') return `${clock(read / cps)} / ${clock(total / cps)}`;
  return done ? '✓' : `−${clock((total - read) / cps)}`;
}
function cycleProg() {
  progMode = PROG_MODES[(PROG_MODES.indexOf(progMode) + 1) % PROG_MODES.length];
  localStorage.setItem('va-prog', progMode);
  document.querySelectorAll('.pct[data-id]').forEach((n) => {
    const b = S.books.find((x) => x.id === n.dataset.id);
    if (b) n.textContent = progLabel(b);
  });
}
const isPdf = (b) => !b.format || b.format === 'pdf';
const before = (a, b) => a.page < b.page || (a.page === b.page && a.s <= b.s);

function progressAt(book, pos) {
  if (!book.total || !book.counts) return book.progress || 0;
  let n = 0;
  for (let i = 0; i < pos.page; i++) n += book.counts[i] || 0;
  return Math.min(1, (n + pos.s) / book.total);
}

// Capítulos: el índice que armó el equipo o, si no hay, grupos de páginas (como en el equipo).
function chapterList(book, pages) {
  const n = pages.length;
  if (book.toc?.length) {
    const list = book.toc.filter((c) => c.page < n);
    if (list.length && (list[0].page > 0 || list[0].s > 0)) list.unshift({ title: 'Comienzo', page: 0, s: 0, depth: 0 });
    return list;
  }
  const size = isPdf(book) ? Math.max(10, Math.ceil(n / 60)) : Math.max(1, Math.ceil(n / 60));
  const list = [];
  for (let p = 0; p < n; p += size) {
    const last = Math.min(n, p + size);
    list.push({ title: isPdf(book) ? `Páginas ${p + 1}–${last}` : size === 1 ? `Parte ${p + 1}` : `Partes ${p + 1}–${last}`, page: p, s: 0, depth: 0 });
  }
  return list;
}
const chapterIndex = (pos) => {
  let i = -1;
  P.chapters.forEach((c, k) => { if (before(c, pos)) i = k; });
  return i;
};

/* ---------- Biblioteca ---------- */
async function loadLibrary() {
  try {
    const [books, settings, voices, shelves] = await Promise.all([
      getJSON('/api/library/books'), getJSON('/api/library/settings'), getJSON('/api/voices').catch(() => ({})),
      getJSON('/api/library/shelves').catch(() => []),
    ]);
    S.books = books;
    S.shelves = shelves.sort((a, b) => a.name.localeCompare(b.name, 'es'));
    S.settings = Object.assign({ voices: {}, rate: 1, expr: 'equilibrada' }, settings || {});
    S.kokoro = voices.voices || [];
    S.my = voices.my_voices || [];
    setOnline(true);
  } catch (e) {
    if (e.message !== 'sin sesión') setOnline(false);
  }
  renderHome();
}

function setOnline(on) {
  S.online = on;
  $('#net').hidden = on;
  $('#lib-sec').hidden = !on;
}

const playing = () => !!P.book && (!audio.paused || P.waiting);

function renderHome() {
  updateNowPlaying();
  const hero = $('#hero');
  hero.replaceChildren();
  // Como en el equipo: mientras un libro suena, está la barra de arriba; pausado o cerrado, vuelve "Seguir escuchando".
  const current = P.book && P.mode === 'stream' ? (S.books.find((b) => b.id === P.book.id) || P.book) : null;
  const last = !S.online || playing() || (P.book && P.mode === 'trip') ? null
    : current || [...S.books].filter((b) => b.lastOpenedAt && (b.progress || 0) < 0.999).sort((a, b) => b.lastOpenedAt - a.lastOpenedAt)[0];
  hero.hidden = !last;
  if (last) {
    const box = el('div', 'hero');
    const info = el('div');
    info.append(el('div', 'kicker', 'Seguir escuchando'), el('h3', null, last.title), el('div', 'muted', last.author || ''));
    const bar = el('div', 'bar');
    const fill = el('i');
    fill.style.width = `${pct(last)}%`;
    bar.append(fill);
    const play = el('button', 'big-play', `▶  Seguir · ${pct(last)} %`);
    play.onclick = () => {
      if (P.book?.id === last.id && P.mode === 'stream') { togglePlay(); renderHome(); return; }
      openBook(last);
      startStream(P.pos);
    };
    info.append(bar, play);
    box.append(coverEl(last), info);
    box.querySelector('.cover').onclick = () => openOrResume(last);
    hero.append(box);
  }
  renderBooks();
  renderTrips();
}

// Abre el libro; si es el que está sonando, vuelve a él sin cortar.
function openOrResume(b) {
  if (P.book?.id === b.id && P.mode === 'stream') { reopenPlayer(); return; }
  openBook(b);
}

function bookRow(b) {
  const row = el('button', 'row');
  const meta = el('div', 'meta');
  meta.append(el('b', null, b.title), el('span', null, b.author || ''));
  const prog = el('span', 'pct', progLabel(b));
  prog.dataset.id = b.id;
  prog.onclick = (e) => { e.stopPropagation(); cycleProg(); };
  row.append(coverEl(b), meta, prog);
  row.onclick = () => openOrResume(b);
  return row;
}

// Tres vistas, como en el equipo: Biblioteca (todo, alfabético), Estanterías y Escuchando (por porcentaje).
function renderBooks() {
  document.querySelectorAll('#views button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.view === S.view)));
  const q = $('#search').value.trim().toLowerCase();
  const books = S.books.filter((b) => !q || `${b.title} ${b.author || ''}`.toLowerCase().includes(q));
  const byTitle = (a, b) => a.title.localeCompare(b.title, 'es');
  const box = $('#books');
  const out = [];
  if (S.view === 'all' || q) {
    out.push(...[...books].sort(byTitle).map(bookRow));
    if (q && !books.length) out.push(el('p', 'muted', 'Ningún libro coincide.'));
  } else if (S.view === 'listening') {
    const started = books.filter((b) => b.playedAt || (b.progress || 0) > 0);
    const going = started.filter((b) => b.progress < 0.999).sort((a, b) => b.progress - a.progress || (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    const done = started.filter((b) => b.progress >= 0.999).sort((a, b) => (b.lastOpenedAt || 0) - (a.lastOpenedAt || 0));
    if (!started.length) out.push(el('p', 'muted', 'Todavía no empezaste ningún libro. Dale ▶ a uno y va a aparecer acá.'));
    out.push(...going.map(bookRow));
    if (done.length) out.push(el('h3', 'sec-title', 'Terminados'), ...done.map(bookRow));
  } else if (S.shelf) {
    const sh = S.shelves.find((x) => x.id === S.shelf);
    const back = el('button', 'back', '← Estanterías');
    back.onclick = () => { S.shelf = null; renderBooks(); };
    const inShelf = sh ? books.filter((b) => (b.shelves || []).includes(sh.id)).sort(byTitle) : [];
    out.push(back, el('h3', 'sec-title', sh?.name || ''), ...inShelf.map(bookRow));
    if (!inShelf.length) out.push(el('p', 'muted', 'Esta estantería está vacía. Los libros se ordenan en estanterías desdel equipo.'));
  } else {
    for (const sh of S.shelves) {
      const n = books.filter((b) => (b.shelves || []).includes(sh.id)).length;
      const row = el('button', 'row shelf-row');
      const meta = el('div', 'meta');
      meta.append(el('b', null, sh.name), el('span', null, `${n} ${n === 1 ? 'libro' : 'libros'}`));
      row.append(el('div', 'cover', '☰'), meta, el('span', 'pct', '›'));
      row.onclick = () => { S.shelf = sh.id; renderBooks(); };
      out.push(row);
    }
    const ids = new Set(S.shelves.map((x) => x.id));
    const loose = books.filter((b) => !(b.shelves || []).some((id) => ids.has(id))).sort(byTitle);
    if (!S.shelves.length) out.push(el('p', 'muted', 'Todavía no hay estanterías. Se crean desdel equipo.'));
    if (loose.length) out.push(el('h3', 'sec-title', 'Sin estantería'), ...loose.map(bookRow));
  }
  box.replaceChildren(...out);
  $('#lib-empty').hidden = !!S.books.length || !S.online;
}

/* ---------- Barra "Escuchando" en la biblioteca ---------- */
function updateNowPlaying() {
  const show = !!P.book && $('#player').hidden;
  $('#np').hidden = !show;
  if (!show) return;
  $('#np-title').textContent = P.book.title;
  const line = P.mode === 'trip' ? P.timeline[Math.max(0, P.cur)]?.[3] : sentenceAt(P.pos, 0)?.text;
  $('#np-line').textContent = P.waiting ? 'Preparando la voz…' : (line || P.book.author || '');
  const on = playing();
  $('#np-play').textContent = on ? '❚❚' : '▶';
  $('#np-play').setAttribute('aria-label', on ? 'Pausar' : 'Reproducir');
}

function reopenPlayer() {
  $('#player').hidden = false;
  $('#home').hidden = true;
  renderText();
  setPlayButton();
}

function closeBook() {
  savePos(true);
  stopAll();
  P.book = null;
  P.mode = null;
  setSleep(null);
  if ('mediaSession' in navigator) navigator.mediaSession.metadata = null;
  loadLibrary();
}

// Partes de un libro guardadas en el teléfono, en orden (solo las del viaje más nuevo).
async function tripParts(rec) {
  return (await idb.parts(rec.id).catch(() => [])).filter((x) => x.trip === rec.trip).sort((a, b) => a.k - b.k);
}

async function renderTrips() {
  if ($('#home').hidden) return; // se dibuja al volver a la biblioteca
  S.trips = await idb.all('viajes').catch(() => []);
  const ids = new Set(S.trips.map((t) => t.id));
  const preparing = S.remote.filter((v) => !v.done && !v.error && !ids.has(v.book));
  const rows = [...S.trips.map((t) => ({ t, v: S.remote.find((x) => x.book === t.id && x.id === t.trip) })),
    ...preparing.map((v) => ({ t: null, v }))];
  $('#trips-sec').hidden = !rows.length;
  $('#trips').replaceChildren(...rows.map(({ t, v }) => {
    const book = S.books.find((b) => b.id === (t?.id || v.book)) || {};
    const title = t?.meta.title || v?.title || book.title || '';
    const row = el('div', 'row');
    const meta = el('div', 'meta');
    let line = t ? `${fmtMin(t.duration || 0)} guardadas · vas por ${fmtMin(t.at || 0)}` : 'Esperando la primera parte…';
    if (v && !v.done && !v.error) line += ` · el equipo va ${Math.round((v.seconds / v.target) * 100)} %`;
    meta.append(el('b', null, title), el('span', null, line));
    row.append(coverEl({ ...book, title, cover: book.cover || t?.meta.cover }), meta);
    if (t) {
      const play = el('button', 'mini', '▶');
      play.setAttribute('aria-label', `Escuchar ${title} sin conexión`);
      play.onclick = () => openTrip(t);
      row.append(play);
    }
    const del = el('button', 'mini', '✕');
    del.setAttribute('aria-label', t ? 'Borrar del teléfono' : 'Cancelar');
    del.onclick = async () => {
      if (!confirm(t ? `¿Borrar "${title}" del teléfono? (El libro sigue en tu equipo.)` : `¿Cancelar lo que se prepara de "${title}"?`)) return;
      if (v) api(`/api/viaje/${v.id}`, { method: 'DELETE' }).catch(() => {});
      S.remote = S.remote.filter((x) => x !== v);
      if (t) {
        if (P.mode === 'trip' && P.trip?.rec.id === t.id) closeBook();
        for (const x of await idb.parts(t.id)) await idb.del('partes', x.id);
        await idb.del('viajes', t.id);
      }
      renderTrips();
    };
    row.append(del);
    return row;
  }));
}

/* ---------- Reproductor ---------- */
function prefsOf(book) {
  const p = book.prefs || {};
  return {
    voice: p.voice || S.settings.voices?.[book.lang || 'es'] || 'k:cb:aeda',
    rate: p.rate || S.settings.rate || 1,
    expr: p.expr || S.settings.expr || 'equilibrada',
  };
}

function openBook(book) {
  stopAll();
  Object.assign(P, { book, mode: 'stream', trip: null, notes: { bookmarks: [], highlights: [] }, shownPage: null, pos: { ...(book.pos || { page: 0, s: 0 }) }, pages: pagesCache.get(book.id) || null,
    timeline: [], cur: -1, ...prefsOf(book) });
  P.chapters = P.pages ? chapterList(book, P.pages) : [];
  showPlayer();
  if (!P.pages) {
    getJSON(`/api/library/texts/${book.id}`).then((pages) => {
      pagesCache.set(book.id, pages);
      if (P.book !== book) return;
      P.pages = pages;
      P.chapters = chapterList(book, pages);
      applyView();
      renderText();
    }).catch(() => {});
  }
  loadNotes();
  if (P.voice.startsWith('c:')) {
    post('/api/clone/warm', { voice: P.voice, lang: book.lang || 'es', expr: P.expr }).catch(() => {});
  }
}

async function openTrip(rec) {
  const parts = await tripParts(rec);
  if (!parts.length) { toast('Todavía no bajó ninguna parte.'); return; }
  stopAll();
  const book = S.books.find((b) => b.id === rec.id) || {};
  Object.assign(P, { book: { ...book, ...rec.meta, id: rec.id, cover: book.cover || rec.meta.cover }, mode: 'trip', trip: { rec, parts },
    part: 0, pages: null, chapters: [], timeline: [], cur: -1, pos: { ...parts[0].start }, rate: S.settings.rate || 1,
    voice: rec.meta.voice || '', expr: '' });
  showPlayer();
  const k = Math.min(rec.k || 0, parts.length - 1);
  loadPart(k, k === (rec.k || 0) ? rec.t || 0 : 0, true);
}

function loadPart(i, t, play) {
  const part = P.trip.parts[i];
  P.part = i;
  P.timeline = part.timeline;
  P.cur = -1;
  if (P.partUrl) URL.revokeObjectURL(P.partUrl);
  P.partUrl = URL.createObjectURL(part.blob);
  audio.src = P.partUrl;
  audio.defaultPlaybackRate = audio.playbackRate = P.rate;
  audio.addEventListener('loadedmetadata', () => {
    audio.currentTime = Math.min(t || 0, Math.max(0, audio.duration - 0.5));
    onTime();
  }, { once: true });
  if (play) audio.play().catch(() => {});
}

// Al terminar una parte sigue la próxima (también si se bajó mientras escuchabas).
async function nextPart() {
  P.trip.parts = await tripParts(P.trip.rec);
  if (P.part + 1 < P.trip.parts.length) { loadPart(P.part + 1, 0, true); return; }
  const v = S.remote.find((x) => x.book === P.trip.rec.id && !x.done);
  toast(v ? 'Terminó lo que bajaste. La próxima parte se baja cuando tengas conexión con el equipo.'
    : 'Terminó lo que llevaste para el viaje. Con conexión, seguí desde la biblioteca.', 6000);
}

function showPlayer() {
  $('#player').hidden = false;
  $('#home').hidden = true;
  $('#p-book').textContent = P.book.title;
  $('#b-trip').hidden = P.mode === 'trip';
  $('#b-voice').hidden = P.mode === 'trip';
  $('#b-toc').hidden = P.mode === 'trip';
  // En viaje se puede leer el texto incluido en cada tramo.
  for (const id of ['#b-mark', '#b-bookmark', '#b-notes']) $(id).hidden = P.mode === 'trip';
  setMarking(false);
  updateRate();
  renderText();
  setPlayButton();
  mediaMeta();
}

// Volver a la biblioteca: lo que suena sigue sonando (con la barra de arriba para pausar o cerrar).
function closePlayer() {
  setMarking(false);
  TDAH.newSession(); // los puntos del modo TDAH cuentan por sesión de lectura
  $('#player').hidden = true;
  $('#home').hidden = false;
  loadLibrary();
}

function stopAll() {
  if (P.mode === 'trip' && P.trip) saveTripPos(true);
  audio.pause();
  if (P.partUrl) { URL.revokeObjectURL(P.partUrl); P.partUrl = null; }
  if (audio.src.startsWith('blob:')) URL.revokeObjectURL(audio.src);
  audio.removeAttribute('src');
  audio.load();
  P.sid = null;
  P.waiting = false;
  clearTimeout(infoTimer);
}

// El iPhone solo deja sonar audio que empieza con un toque. Un instante de silencio "habilita" el reproductor,
// y después se le puede dar el audio del equipo cuando esté listo (aunque tarde unos segundos).
const SILENCE = (() => {
  const n = 2400;
  const buf = new ArrayBuffer(44 + n * 2);
  const v = new DataView(buf);
  const w = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  w(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 24000, true); v.setUint32(28, 48000, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  w(36, 'data'); v.setUint32(40, n * 2, true);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
})();
const silent = () => audio.src === SILENCE;

// Audio continuo desde una posición. Se llama dentro del toque del usuario.
function startStream(pos) {
  if (!S.online) { toast('Sin conexión: escuchá lo que llevaste para el viaje.'); return; }
  audio.src = SILENCE;
  audio.play().catch(() => {});
  P.sid = uuid();
  P.pos = { ...pos };
  P.timeline = [];
  P.ready = 0;
  P.done = false;
  P.cur = -1;
  P.retries = 0;
  P.mode = 'stream';
  P.waiting = true;
  P.waitStart = Date.now();
  renderText();
  setPlayButton();
  const sid = P.sid;
  post(`/api/stream/${sid}/crear`, { book: P.book.id, page: pos.page, s: pos.s, voice: P.voice, lang: P.book.lang || 'es', expr: P.expr })
    .then(() => connect(sid))
    .catch((e) => { toast(e.message); P.waiting = false; setPlayButton(); });
  clearTimeout(infoTimer);
  infoTimer = setTimeout(pollInfo, 2000);
}

// Conecta el reproductor cuando el equipo ya tiene unos segundos de audio.
async function connect(sid) {
  for (let i = 0; i < 300 && sid === P.sid; i++) {
    const d = await getJSON(`/api/stream/${sid}/info`).catch(() => null);
    if (sid !== P.sid) return;
    if (d?.error) { toast(`No se pudo generar la voz: ${d.error}`, 6000); P.waiting = false; setPlayButton(); return; }
    if (d && (d.parts >= 2 || d.done)) {
      P.timeline = d.timeline;
      P.ready = d.ready;
      P.done = d.done;
      audio.src = `/api/stream/${sid}/lista.m3u8`;
      audio.defaultPlaybackRate = audio.playbackRate = P.rate;
      audio.play().catch(() => {});
      return;
    }
    await new Promise((r) => setTimeout(r, 600));
  }
}

// Qué frases ya preparó el equipo. Se piden solo las nuevas, y cada vez menos seguido cuando hay audio de sobra
// (con la pantalla apagada o en pausa no se pide nada: ahorra batería).
let infoTimer;
async function pollInfo() {
  clearTimeout(infoTimer);
  if (P.mode !== 'stream' || !P.sid) return;
  const sid = P.sid;
  let wait = 2000;
  if (!document.hidden && !silent() && (!audio.paused || P.waiting)) {
    try {
      const d = await getJSON(`/api/stream/${sid}/info?desde=${P.timeline.length}`);
      if (sid !== P.sid) return;
      if (d.since === P.timeline.length) P.timeline = P.timeline.concat(d.timeline);
      else P.timeline = (await getJSON(`/api/stream/${sid}/info`)).timeline;
      P.ready = d.ready;
      P.done = d.done;
      if (d.error) toast(`No se pudo generar la voz: ${d.error}`, 6000);
      if (d.done) return;
      onTime();
    } catch { /* se reintenta */ }
    const ahead = P.ready - (audio.currentTime || 0);
    wait = ahead > 120 ? 15000 : ahead > 40 ? 6000 : 2000;
  } else wait = 5000;
  if (sid === P.sid) infoTimer = setTimeout(pollInfo, wait);
}

function togglePlay() {
  if (!P.book) return;
  if (P.waiting) { P.sid = null; P.waiting = false; audio.pause(); setPlayButton(); return; } // cancelar la espera
  if (!audio.paused) { audio.pause(); return; }
  // Después de una pausa larga (o si en el equipo seguiste escuchando), arranca de nuevo desde donde va el libro.
  if (P.mode === 'stream' && (!P.sid || Date.now() - P.pausedAt > 5 * 60_000)) {
    const fresh = S.books.find((b) => b.id === P.book.id);
    if (fresh?.pos && fresh.lastOpenedAt > (P.savedAt || 0)) P.pos = { ...fresh.pos };
    startStream(P.pos);
    return;
  }
  audio.play().catch(() => {});
}

// Frase del audio que está sonando.
function currentIndex() {
  const t = audio.currentTime + 0.05;
  let lo = 0;
  let hi = P.timeline.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (P.timeline[mid][0] <= t) { ans = mid; lo = mid + 1; } else hi = mid - 1;
  }
  return ans;
}

let lastPost = 0;
function onTime() {
  if (silent() || audio.seeking) return;
  const i = currentIndex();
  if (i >= 0 && i !== P.cur) {
    P.cur = i;
    const [, page, s] = P.timeline[i];
    P.pos = { page, s };
    if (showPage()) {
      followPage();
      updateBookmarkBtn();
      afterText();
    } else renderText();
    updateNowPlaying();
    checkSleepChapter();
  }
  updateBar();
  if (Date.now() - lastPost > 20_000 && !audio.paused) savePos();
  if (P.sleep?.until && Date.now() >= P.sleep.until) sleepNow();
}

function savePos(now) {
  if (!P.book) return;
  lastPost = Date.now();
  if (P.mode === 'trip') { saveTripPos(now); return; }
  if (P.cur < 0) return;
  P.savedAt = Date.now();
  // Con el segundo exacto, la velocidad y si está en pausa: así el equipo sabe dónde quedó aunque el teléfono deje de avisar.
  post('/api/posicion', { book: P.book.id, page: P.pos.page, s: P.pos.s, sid: P.sid, t: audio.currentTime, rate: audio.playbackRate, paused: audio.paused }).catch(() => {});
}

let tripSaved = 0;
function saveTripPos(now) {
  const tr = P.trip;
  if (!tr) return;
  const before = tr.parts.slice(0, P.part).reduce((a, x) => a + x.duration, 0);
  Object.assign(tr.rec, { k: P.part, t: audio.currentTime || 0, at: before + (audio.currentTime || 0) });
  if (now || Date.now() - tripSaved > 20_000) {
    tripSaved = Date.now();
    const { k, t, at } = tr.rec;
    idb.get('viajes', tr.rec.id).then((r) => r && idb.put('viajes', { ...r, k, t, at })).catch(() => {});
  }
  if (S.online && P.cur >= 0) post('/api/posicion', { book: tr.rec.id, page: P.pos.page, s: P.pos.s }).catch(() => {});
}

function sentenceAt(pos, delta) {
  if (!P.pages) return null;
  let { page, s } = pos;
  s += delta;
  while (page >= 0 && page < P.pages.length) {
    const n = (P.pages[page] || []).length;
    if (s >= 0 && s < n) return { page, s, text: P.pages[page][s] };
    if (s < 0) { page -= 1; s = page >= 0 ? (P.pages[page] || []).length - 1 : 0; } else { page += 1; s = 0; }
  }
  return null;
}

function renderText() {
  let prev;
  let now;
  let next;
  if (P.mode === 'trip') {
    const i = Math.max(0, P.cur);
    [prev, now, next] = [P.timeline[i - 1]?.[3], P.timeline[i]?.[3], P.timeline[i + 1]?.[3]];
  } else if (P.pages) {
    // Con los subrayados del libro pintados.
    [-1, 0, 1].forEach((d, k) => {
      const at = sentenceAt(P.pos, d);
      const box = $(['#t-prev', '#t-now', '#t-next'][k]);
      box.replaceChildren();
      if (at) fillSentence(box, at.page, at.s);
    });
    if (showPage() && !drag.on) renderPage();
    afterText();
    return;
  }
  $('#t-prev').textContent = prev || '';
  $('#t-now').textContent = now || (P.pages || P.mode === 'trip' ? '' : 'Cargando el texto…');
  $('#t-next').textContent = next || '';
  afterText();
}

function afterText() {
  if(!$('#p-text').hidden){prepareWords();scheduleWords()}
  if(P.mode==='trip')updateTripPage();
  updateNowPlaying();
  const ci = chapterIndex(P.pos);
  $('#p-chapter').textContent = ci >= 0 ? P.chapters[ci].title : (P.book.author || '');
  updateBar();
  mediaMeta();
}

/* ---------- Subrayados, notas y marcadores (los mismos del equipo) ---------- */
const unitName = () => (isPdf(P.book) ? 'Página' : 'Parte');
async function loadNotes() {
  const id = P.book.id;
  const n = await getJSON(`/api/library/notes/${id}`).catch(() => null);
  if (!n || P.book?.id !== id) return;
  P.notes = n;
  renderText();
  updateBookmarkBtn();
}
// Cambios sobre la versión más reciente (por si también anotaste en el equipo).
async function changeNotes(fn) {
  const id = P.book.id;
  try {
    const fresh = await getJSON(`/api/library/notes/${id}`);
    fn(fresh);
    await api(`/api/library/notes/${id}`, { method: 'PUT', body: fresh });
    if (P.book?.id === id) P.notes = fresh;
  } catch (e) {
    toast(`No se pudo guardar: ${e.message}`);
  }
  renderText();
  updateBookmarkBtn();
}

// Una frase con sus subrayados (y el que se está marcando con el dedo).
function fillSentence(box, page, i, pending) {
  const txt = P.pages[page]?.[i] || '';
  const list = [...P.notes.highlights.filter((h) => h.page === page), ...(pending && pending.page === page ? [pending] : [])];
  const parts = [];
  for (const h of list) {
    if (i < h.start.s || i > h.end.s) continue;
    const a = i === h.start.s ? h.start.o : 0;
    const b = i === h.end.s ? h.end.o : txt.length;
    if (b > a) parts.push({ a, b, h, last: i === h.end.s });
  }
  parts.sort((x, y) => x.a - y.a);
  let pos = 0;
  for (const { a: a0, b, h, last } of parts) {
    const a = Math.max(a0, pos);
    if (b <= a) continue;
    if (a > pos) box.append(txt.slice(pos, a));
    const m = el('mark', `hl${h === pending ? ' pend' : ''}${h.note && last ? ' note-end' : ''}`, txt.slice(a, b));
    if (h.id) m.dataset.id = h.id;
    box.append(m);
    pos = b;
  }
  box.append(txt.slice(pos));
}

const modes={pagina:'enfoque',enfoque:'escucha',escucha:'pagina'};
const savedView=localStorage.getItem('va-lectura');
P.view=Object.hasOwn(modes,savedView)?savedView:'enfoque';
const showPage=()=>!!P.pages && (P.marking||P.view==='pagina');
function applyView(scroll=true){
  const view=P.marking?'pagina':P.view;
  const page=showPage();
  $('#p-page').hidden=!page;
  $('#p-listen').hidden=view!=='escucha';
  $('#p-listen strong').textContent=P.book?.title||'';
  $('#trip-page').hidden=!(P.mode==='trip'&&view==='pagina');
  $('#p-text').hidden=page||view==='escucha'||!$('#trip-page').hidden;
  const next={pagina:'Página',enfoque:'Enfoque',escucha:'Escucha'}[modes[view]];
  $('#b-view small').textContent=next;
  $('#b-view').setAttribute('aria-label','Cambiar a '+next);
  if(page)renderPage(scroll);
}
function toggleView(){
  P.view=modes[P.marking?'pagina':P.view];
  localStorage.setItem('va-lectura',P.view);
  setMarking(false);
  renderText();
}
$('#p-toggle').onclick=togglePlay;

let tripTimeline,tripPage,focusFrame,activeWord,wordPieces=[];
function updateTripPage(){
  const box=$('#trip-page');
  if(box.hidden||!P.timeline.length)return;
  const index=Math.max(0,P.cur),page=P.timeline[index]?.[1];
  if(tripTimeline!==P.timeline||tripPage!==page){
    tripTimeline=P.timeline;tripPage=page;
    box.replaceChildren();
    P.timeline.forEach(([t,p,,text],i)=>{
      if(p!==page)return;
      const span=el('span','s',text);
      span.dataset.index=i;
      span.onclick=()=>{audio.currentTime=t+.01};
      box.append(span,' ');
    });
  }
  box.querySelector('.now')?.classList.remove('now');
  const current=box.querySelector('[data-index="'+index+'"]');
  current?.classList.add('now');
  if(Date.now()-touchedAt>3000)current?.scrollIntoView({block:'center'});
}
$('#trip-page').addEventListener('touchstart',()=>{touchedAt=Date.now()},{passive:true});

// Split text nodes only, preserving the user's existing clickable highlights.
function prepareWords(){
  activeWord=-1;wordPieces=[];
  const box=$('#t-now'),walker=document.createTreeWalker(box,NodeFilter.SHOW_TEXT);
  const nodes=[];
  while(walker.nextNode())nodes.push(walker.currentNode);
  let space=true;
  for(const node of nodes){
    const fragment=document.createDocumentFragment();
    for(const token of node.data.match(/\s+|\S+/gu)||[]){
      if(!token.trim()){space=true;fragment.append(token);continue}
      if(space)wordPieces.push([]);
      const part=el('span',null,token);
      wordPieces.at(-1).push(part);
      fragment.append(part);space=false;
    }
    node.replaceWith(fragment);
  }
}
function followWords(){
  focusFrame=0;
  if(!P.book||$('#player').hidden||$('#p-text').hidden||audio.paused||audio.ended||silent())return;
  const index=currentIndex();
  if(index>=0&&index!==P.cur&&!audio.seeking)onTime();
  const current=P.timeline[index];
  if(current&&wordPieces.length){
    const t=Math.max(0,audio.currentTime-current[0]);
    const at=t+Math.min(.16*audio.playbackRate,t*.75);
    const marks=current[4];
    let i=-1;
    if(marks?.length===wordPieces.length){
      while(i+1<marks.length&&marks[i+1]<=at)i++;
    }else{
      const duration=(P.timeline[index+1]?.[0]-current[0])||$('#t-now').textContent.length/13;
      i=Math.min(wordPieces.length-1,Math.floor(at/Math.max(.3,duration)*wordPieces.length));
    }
    if(activeWord!==i){
      for(const n of wordPieces[activeWord]||[])n.classList.remove('spoken-word');
      for(const n of wordPieces[i]||[])n.classList.add('spoken-word');
      activeWord=i;
      const word=wordPieces[i]?.[0],area=$('#p-text').getBoundingClientRect();
      if(word&&(word.getBoundingClientRect().top<area.top||word.getBoundingClientRect().bottom>area.bottom))
        word.scrollIntoView({block:'center'});
    }
  }
  scheduleWords();
}
function scheduleWords(){if(!focusFrame)focusFrame=requestAnimationFrame(followWords)}
audio.addEventListener('playing',scheduleWords);

function setMarking(on) {
  P.marking = on && !!P.pages;
  $('#b-mark').setAttribute('aria-pressed', String(P.marking));
  $('#p-page').classList.toggle('marking', P.marking);
  P.shownPage = null;
  applyView();
  if (P.marking) toast('Mantené el dedo y movelo para subrayar.', 1800);
}

// Página que se muestra: la que suena, salvo que hayas ido a otra con las flechas.
const shownPage = () => P.shownPage ?? P.pos.page;

function renderPage(scroll, pending) {
  const box = $('#p-page');
  const page = shownPage();
  const keep = box.scrollTop;
  box.replaceChildren(el('p', 'hint', P.marking
    ? `${unitName()} ${page + 1} · mantené apretado y mové el dedo para subrayar`
    : `${unitName()} ${page + 1}`));
  const p = el('p');
  (P.pages[page] || []).forEach((_, i) => {
    const sp = el('span', `s${page === P.pos.page && i === P.pos.s ? ' now' : ''}`);
    sp.dataset.i = i;
    fillSentence(sp, page, i, pending);
    p.append(sp, ' ');
  });
  box.append(p);
  const nav = el('div', 'chips');
  const go = (n) => () => { P.shownPage = n === P.pos.page ? null : n; renderPage(); box.scrollTop = 0; };
  if (page > 0) { const b = el('button', null, `← ${unitName()} ${page}`); b.onclick = go(page - 1); nav.append(b); }
  if (page !== P.pos.page) { const b = el('button', 'on', 'Volver a donde suena'); b.onclick = () => { P.shownPage = null; renderPage(true); }; nav.append(b); }
  if (page < P.pages.length - 1) { const b = el('button', null, `${unitName()} ${page + 2} →`); b.onclick = go(page + 1); nav.append(b); }
  box.append(nav);
  if (scroll) box.querySelector('.s.now')?.scrollIntoView({ block: 'center' });
  else box.scrollTop = keep;
}

// Al avanzar la lectura en la vista página: se marca la frase y, si no estás recorriendo con el dedo, la sigue.
let touchedAt = 0;
function followPage() {
  if (drag.on) return;
  const box = $('#p-page');
  if (!P.marking && P.shownPage == null && +box.dataset.page !== P.pos.page) { box.dataset.page = P.pos.page; renderPage(true); return; }
  box.querySelector('.s.now')?.classList.remove('now');
  if (shownPage() !== P.pos.page) return;
  const now = box.querySelector(`.s[data-i="${P.pos.s}"]`);
  now?.classList.add('now');
  if (!P.marking && Date.now() - touchedAt > 6000) now?.scrollIntoView({ block: 'center', behavior: 'smooth' });
}

// Letra del texto bajo el dedo: { s, o } dentro de la página que se muestra.
function caretAt(x, y) {
  let node;
  let offset;
  if (document.caretRangeFromPoint) {
    const r = document.caretRangeFromPoint(x, y);
    if (!r) return null;
    node = r.startContainer;
    offset = r.startOffset;
  } else if (document.caretPositionFromPoint) {
    const c = document.caretPositionFromPoint(x, y);
    if (!c) return null;
    node = c.offsetNode;
    offset = c.offset;
  } else return null;
  const span = (node.nodeType === 1 ? node : node.parentElement)?.closest('#p-page .s');
  if (!span) return null;
  const r = document.createRange();
  r.setStart(span, 0);
  r.setEnd(node, offset);
  const i = +span.dataset.i;
  return { s: i, o: Math.min(r.toString().length, P.pages[shownPage()][i].length) };
}

function rangeFrom(a, b) {
  const page = P.pages[shownPage()];
  const [start, end] = a.s < b.s || (a.s === b.s && a.o <= b.o) ? [{ ...a }, { ...b }] : [{ ...b }, { ...a }];
  const word = /[\p{L}\p{N}]/u;
  // Como en el equipo: las palabras se toman enteras.
  while (start.o > 0 && word.test(page[start.s][start.o - 1] || '')) start.o--;
  while (end.o < page[end.s].length && word.test(page[end.s][end.o] || '')) end.o++;
  if (start.s === end.s && end.o <= start.o) return null;
  const text = start.s === end.s ? page[start.s].slice(start.o, end.o)
    : [page[start.s].slice(start.o), ...page.slice(start.s + 1, end.s), page[end.s].slice(0, end.o)].join(' ');
  return { page: shownPage(), start, end, text: text.trim() };
}

// Lo que se está subrayando se pinta en una capa encima del texto, sin tocar el texto:
// así el iPhone no pierde el dedo (si el texto se rearma mientras arrastrás, deja de avisar y desplaza la página).
const pageBox = $('#p-page');
const layer = el('div', 'pend-layer');
layer.setAttribute('aria-hidden', 'true');

function domPoint(span, o) {
  const walk = document.createTreeWalker(span, NodeFilter.SHOW_TEXT);
  let n;
  let left = o;
  let last = null;
  while ((n = walk.nextNode())) {
    if (left <= n.length) return [n, left];
    left -= n.length;
    last = n;
  }
  return last ? [last, last.length] : [span, 0];
}

function paintPending(h) {
  layer.replaceChildren();
  if (!h) { layer.remove(); return; }
  if (!layer.isConnected) pageBox.append(layer);
  const sa = pageBox.querySelector(`.s[data-i="${h.start.s}"]`);
  const sb = pageBox.querySelector(`.s[data-i="${h.end.s}"]`);
  if (!sa || !sb) return;
  const r = document.createRange();
  r.setStart(...domPoint(sa, h.start.o));
  r.setEnd(...domPoint(sb, h.end.o));
  const box = pageBox.getBoundingClientRect();
  for (const q of r.getClientRects()) {
    if (q.width < 1) continue;
    const d = el('div', 'pend-mark');
    d.style.cssText = `top:${q.top - box.top + pageBox.scrollTop}px;left:${q.left - box.left + pageBox.scrollLeft}px;width:${q.width}px;height:${q.height}px`;
    layer.append(d);
  }
}

const drag = { on: false, mode: null, from: null, cur: null, x: 0, y: 0, lastX: 0, lastY: 0, timer: 0, raf: 0, target: null, top0: 0, v: 0, t: 0 };

function moveTo(x, y) {
  drag.lastX = x;
  drag.lastY = y;
  const r = pageBox.getBoundingClientRect();
  const to = caretAt(x, Math.max(r.top + 4, Math.min(r.bottom - 4, y)));
  if (!to) return;
  drag.cur = rangeFrom(drag.from, to);
  paintPending(drag.cur);
}

// Solo si el dedo llega bien al borde de arriba o de abajo, el texto avanza despacio, sin dejar de subrayar.
const EDGE = 34;
function edgeScroll() {
  if (drag.raf) return;
  let last = performance.now();
  let carry = 0;
  const step = (now) => {
    if (!drag.on) { drag.raf = 0; return; }
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const r = pageBox.getBoundingClientRect();
    let v = 0;  // píxeles por segundo: de 30 apenas tocás el borde a 120 bien encima
    if (drag.lastY < r.top + EDGE) v = -(30 + 90 * Math.min(1, (r.top + EDGE - drag.lastY) / EDGE));
    else if (drag.lastY > r.bottom - EDGE) v = 30 + 90 * Math.min(1, (drag.lastY - (r.bottom - EDGE)) / EDGE);
    carry += v * dt;
    if (Math.abs(carry) >= 1) {
      const px = Math.trunc(carry);
      carry -= px;
      const before = pageBox.scrollTop;
      pageBox.scrollTop += px;
      if (pageBox.scrollTop !== before) moveTo(drag.lastX, drag.lastY);
    }
    drag.raf = requestAnimationFrame(step);
  };
  drag.raf = requestAnimationFrame(step);
}

function startDrag() {
  drag.on = true;
  drag.mode = 'mark';
  clearTimeout(drag.timer);
  if (navigator.vibrate) navigator.vibrate(8);
  moveTo(drag.lastX, drag.lastY);  // la palabra bajo el dedo se pinta enseguida
  edgeScroll();
}

function endDrag(tapTarget) {
  clearTimeout(drag.timer);
  cancelAnimationFrame(drag.raf);
  drag.raf = 0;
  const was = drag.on;
  drag.on = false;
  drag.mode = null;
  if (was) {
    const h = drag.cur;
    paintPending(null);
    if (h && h.text) {
      const item = { id: uuid(), page: h.page, start: h.start, end: h.end, text: h.text, note: '', createdAt: Date.now() };
      P.notes.highlights.push(item);
      changeNotes((n) => n.highlights.push(item));
      if (navigator.vibrate) navigator.vibrate(12);
    }
    renderPage();
    return;
  }
  const m = tapTarget?.closest?.('mark.hl[data-id]');
  if (m) openHighlight(m.dataset.id);
}

// En modo subrayar la página no se desplaza sola (touch-action: none): la mueve el código.
//  · Mantener el dedo quieto un momento, o arrastrar de costado: subraya. La página queda quieta salvo en los bordes.
//  · Deslizar hacia arriba o abajo sin esperar: recorre la página, con su envión al soltar.
let glide = 0;
function stopGlide() { cancelAnimationFrame(glide); glide = 0; }
function startGlide(v) {
  stopGlide();
  const step = () => {
    if (Math.abs(v) < 0.2) { glide = 0; return; }
    pageBox.scrollTop -= v;
    v *= 0.95;
    glide = requestAnimationFrame(step);
  };
  glide = requestAnimationFrame(step);
}

pageBox.addEventListener('touchstart', (e) => {
  touchedAt = Date.now();
  if (!P.marking || e.touches.length !== 1) return;
  stopGlide();
  const t = e.touches[0];
  Object.assign(drag, { on: false, mode: null, x: t.clientX, y: t.clientY, lastX: t.clientX, lastY: t.clientY, cur: null,
    target: e.target, top0: pageBox.scrollTop, v: 0, t: performance.now(), from: caretAt(t.clientX, t.clientY) });
  clearTimeout(drag.timer);
  drag.timer = setTimeout(() => { if (!drag.mode && drag.from) startDrag(); }, 280);
}, { passive: false });

pageBox.addEventListener('touchmove', (e) => {
  if (!P.marking) return;
  e.preventDefault();
  const tt = e.touches[0];
  if (!tt) return;
  if (!drag.mode) {
    const dx = Math.abs(tt.clientX - drag.x);
    const dy = Math.abs(tt.clientY - drag.y);
    if (Math.max(dx, dy) < 10) return;  // un temblor del dedo no decide nada
    clearTimeout(drag.timer);
    drag.lastX = tt.clientX;
    drag.lastY = tt.clientY;
    if (dx >= dy && drag.from) startDrag();
    else drag.mode = 'scroll';
  }
  if (drag.mode === 'mark') { moveTo(tt.clientX, tt.clientY); return; }
  // Recorrer la página con el dedo.
  const now = performance.now();
  const dy = tt.clientY - drag.lastY;
  pageBox.scrollTop = drag.top0 - (tt.clientY - drag.y);
  drag.v = 0.8 * drag.v + 0.2 * (dy / Math.max(1, now - drag.t)) * 16;
  drag.t = now;
  drag.lastY = tt.clientY;
}, { passive: false });

const touchEnd = () => {
  if (!P.marking) return;
  clearTimeout(drag.timer);
  if (drag.mode === 'scroll') {
    drag.mode = null;
    if (performance.now() - drag.t < 80) startGlide(drag.v);
    return;
  }
  endDrag(drag.mode ? null : drag.target);
};
pageBox.addEventListener('touchend', touchEnd);
pageBox.addEventListener('touchcancel', touchEnd);

// Con el mouse (en la compu, para probar): arrastrar subraya.
pageBox.addEventListener('pointerdown', (e) => {
  if (e.pointerType !== 'mouse') return;
  touchedAt = Date.now();
  if (!P.marking) return;
  Object.assign(drag, { on: false, decided: false, x: e.clientX, y: e.clientY, lastX: e.clientX, lastY: e.clientY, cur: null, from: caretAt(e.clientX, e.clientY), mouse: true });
  pageBox.setPointerCapture?.(e.pointerId);
});
pageBox.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse' || !drag.mouse || !drag.from || !(e.buttons & 1)) return;
  drag.lastX = e.clientX;
  drag.lastY = e.clientY;
  if (!drag.on && Math.hypot(e.clientX - drag.x, e.clientY - drag.y) > 4) startDrag();
  if (drag.on) moveTo(e.clientX, e.clientY);
});
pageBox.addEventListener('pointerup', (e) => {
  if (e.pointerType !== 'mouse' || !drag.mouse) return;
  drag.mouse = false;
  endDrag(drag.on ? null : e.target);
});
pageBox.addEventListener('wheel', () => { touchedAt = Date.now(); }, { passive: true });
// Fuera del modo subrayar, tocar un subrayado de la página lo abre.
pageBox.addEventListener('click', (e) => {
  if (P.marking) return;
  const m = e.target.closest?.('mark.hl[data-id]');
  if (m) openHighlight(m.dataset.id);
});

// Tocar un subrayado también funciona fuera del modo subrayar.
$('#p-text').addEventListener('click', (e) => {
  const m = e.target.closest?.('mark.hl[data-id]');
  if (m) openHighlight(m.dataset.id);
});

function openHighlight(id) {
  const h = P.notes.highlights.find((x) => x.id === id);
  if (!h) return;
  sheet('Subrayado', (body) => {
    body.append(el('blockquote', null, h.text));
    const ta = el('textarea');
    ta.placeholder = 'Escribí una nota (opcional)';
    ta.value = h.note || '';
    const save = el('button', 'btn', 'Guardar nota');
    save.onclick = () => {
      const note = ta.value.trim();
      h.note = note;
      closeSheet();
      changeNotes((n) => { const x = n.highlights.find((y) => y.id === id); if (x) x.note = note; });
    };
    const listen = el('button', 'btn alt', '▶ Escuchar desde acá');
    listen.onclick = () => { closeSheet(); setMarking(false); startStream({ page: h.page, s: h.start.s }); };
    const del = el('button', 'btn alt', 'Quitar subrayado');
    del.onclick = () => {
      closeSheet();
      P.notes.highlights = P.notes.highlights.filter((x) => x.id !== id);
      changeNotes((n) => { n.highlights = n.highlights.filter((x) => x.id !== id); });
    };
    body.append(ta, save, listen, del);
  });
}

function updateBookmarkBtn() {
  const on = !!P.book && P.notes.bookmarks.some((b) => b.page === P.pos.page);
  $('#b-bookmark').setAttribute('aria-pressed', String(on));
  $('#b-bookmark').setAttribute('aria-label', on ? 'Quitar el marcador de esta página' : 'Marcar esta página');
}
function toggleBookmark() {
  if (!P.pages) return;
  const page = P.pos.page;
  const on = P.notes.bookmarks.some((b) => b.page === page);
  const first = (P.pages[page] || []).find((t) => t.trim()) || '';
  const item = { id: uuid(), page, s: 0, text: first.slice(0, 140), createdAt: Date.now() };
  if (on) P.notes.bookmarks = P.notes.bookmarks.filter((b) => b.page !== page);
  else P.notes.bookmarks.push(item);
  toast(on ? 'Marcador quitado.' : `${unitName()} ${page + 1} guardada en Notas.`, 1800);
  updateBookmarkBtn();
  changeNotes((n) => {
    n.bookmarks = n.bookmarks.filter((b) => b.page !== page);
    if (!on) n.bookmarks.push(item);
  });
}

function openNotes() {
  sheet('Notas', (body) => {
    const items = [
      ...P.notes.bookmarks.map((b) => ({ kind: 'bookmark', page: b.page, s: b.s, o: -1, item: b })),
      ...P.notes.highlights.map((h) => ({ kind: 'highlight', page: h.page, s: h.start.s, o: h.start.o, item: h })),
    ].sort((a, b) => a.page - b.page || a.s - b.s || a.o - b.o);
    if (!items.length) {
      body.append(el('p', null, 'Todavía no hay nada. Tocá ✎ subrayar y pasá el dedo sobre el texto, o 🔖 marcar para guardar la página. Lo que anotes en el equipo también aparece acá.'));
      return;
    }
    for (const { kind, page, s, item } of items) {
      const row = el('div', 'note-row');
      const go = el('button', 'opt');
      go.append(el('span', 'where', `${kind === 'bookmark' ? '🔖 ' : ''}${unitName()} ${page + 1}`), el(kind === 'bookmark' ? 'span' : 'q', null, item.text));
      if (item.note) go.append(el('span', 'nn', item.note));
      go.onclick = () => {
        if (kind === 'highlight') { openHighlight(item.id); return; }
        closeSheet();
        setMarking(false);
        startStream({ page, s });
      };
      const del = el('button', 'ic', '✕');
      del.setAttribute('aria-label', kind === 'bookmark' ? 'Quitar marcador' : 'Quitar subrayado');
      del.onclick = () => {
        if (kind === 'highlight' && item.note && !confirm('¿Quitar este subrayado y su nota?')) return;
        const key = kind === 'bookmark' ? 'bookmarks' : 'highlights';
        P.notes[key] = P.notes[key].filter((x) => x.id !== item.id);
        row.remove();
        changeNotes((n) => { n[key] = n[key].filter((x) => x.id !== item.id); });
      };
      row.append(go, del);
      body.append(row);
    }
  });
}

const barCache = { w: '', where: '' };
function updateBar() {
  if (!P.book) return;
  let frac;
  let where;
  if (P.mode === 'trip') {
    const parts = P.trip?.parts || [];
    const total = parts.reduce((a, x) => a + x.duration, 0) || 1;
    const at = parts.slice(0, P.part).reduce((a, x) => a + x.duration, 0) + (audio.currentTime || 0);
    frac = at / total;
    where = `${fmtMin(at)} de ${fmtMin(total)} guardadas`;
  } else {
    frac = progressAt(P.book, P.pos);
    where = `${Math.round(frac * 100)} % del libro`;
  }
  // Solo se toca la pantalla si cambió algo visible (esto corre varias veces por segundo).
  const w = `${Math.min(100, frac * 100).toFixed(1)}%`;
  if (w !== barCache.w) { barCache.w = w; $('#p-bar').style.width = w; }
  if (where !== barCache.where) { barCache.where = where; $('#p-where').textContent = where; }
}

let wasPlaying = false;
function setPlayButton() {
  updateNowPlaying();
  // Al pausar o reanudar desde la biblioteca, el cuadro "Seguir escuchando" aparece o se va.
  if (playing() !== wasPlaying) { wasPlaying = playing(); if (!$('#home').hidden) renderHome(); }
  const b = $('#b-play');
  const on = !audio.paused || P.waiting;
  $('#p-toggle').textContent=on?(P.waiting?'Cancelar':'Ⅱ Pausar'):'▶ Reproducir';
  b.textContent = on && !P.waiting ? '❚❚' : '▶';
  b.setAttribute('aria-label', on ? 'Pausar' : 'Reproducir');
  b.classList.toggle('busy', P.waiting);
  let status = '';
  if (P.waiting) {
    status = Date.now() - (P.waitStart || 0) > 7000 && P.voice.startsWith('c:') ? 'Despertando tu voz en el equipo…' : 'Preparando la voz…';
  }
  $('#p-status').textContent = status;
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = on ? 'playing' : 'paused';
}

// Frase anterior / siguiente: dentro de lo ya generado se mueve al instante; si no, arranca desde ahí.
function step(delta) {
  if (P.mode === 'trip') {
    const i = Math.max(0, P.cur) + delta;
    if (i < 0 && P.part > 0) { const prev = P.trip.parts[P.part - 1]; loadPart(P.part - 1, prev.timeline.at(-1)[0] + 0.01, !audio.paused); return; }
    if (i >= P.timeline.length && P.part + 1 < P.trip.parts.length) { loadPart(P.part + 1, 0, !audio.paused); return; }
  }
  if (P.mode === 'trip' || P.timeline.length) {
    const i = Math.max(0, P.cur) + delta;
    const tl = P.timeline[i];
    if (tl && (P.mode === 'trip' || tl[0] < P.ready - 0.5)) {
      audio.currentTime = tl[0] + 0.01;
      P.cur = i;
      P.pos = { page: tl[1], s: tl[2] };
      renderText();
      return;
    }
    if (P.mode === 'trip') return;
  }
  const target = sentenceAt(P.pos, delta);
  if (target) startStream(target);
}

function seekBy(sec) {
  const max = P.mode === 'trip' ? audio.duration || 0 : P.ready - 0.5;
  audio.currentTime = Math.max(0, Math.min(max, audio.currentTime + sec));
}

/* ---------- Pantalla bloqueada y auriculares ---------- */
// Lo que muestra la pantalla bloqueada. Solo se actualiza si cambia (la tapa es una imagen grande:
// mandarla en cada frase hacía trabajar de más al iPhone).
let metaKey = '';
function mediaMeta() {
  if (!('mediaSession' in navigator) || !P.book) return;
  const ci = chapterIndex(P.pos);
  const key = `${P.book.id}|${ci}|${P.book.cover?.length || 0}`;
  if (key === metaKey && navigator.mediaSession.metadata) return;
  metaKey = key;
  navigator.mediaSession.metadata = new MediaMetadata({
    title: ci >= 0 ? P.chapters[ci].title : P.book.title,
    artist: P.book.author || 'Aedovox',
    album: P.book.title,
    artwork: P.book.cover ? [{ src: P.book.cover, sizes: '400x600', type: 'image/jpeg' }] : [{ src: '/icono-512.png', sizes: '512x512', type: 'image/png' }],
  });
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const set = (a, f) => { try { ms.setActionHandler(a, f); } catch { /* acción no disponible */ } };
  set('play', () => togglePlay());
  set('pause', () => audio.pause());
  set('seekbackward', () => seekBy(-15));
  set('seekforward', () => seekBy(15));
  set('previoustrack', () => step(-1));
  set('nexttrack', () => step(1));
}

audio.addEventListener('timeupdate', onTime);
audio.addEventListener('playing', () => { if (silent()) return; P.waiting = false; P.retries = 0; setPlayButton(); });
audio.addEventListener('waiting', () => { if (P.mode === 'stream' && !silent()) { P.waiting = true; setPlayButton(); } });
audio.addEventListener('play', setPlayButton);
audio.addEventListener('pause', () => { if (silent()) return; P.pausedAt = Date.now(); setPlayButton(); savePos(true); });
audio.addEventListener('ended', () => {
  if (silent()) return;
  setPlayButton();
  if (P.mode === 'trip') nextPart();
  else if (P.done) toast('¡Terminaste el libro!');
});
audio.addEventListener('error', () => {
  // La Mac tardó en tener lista la primera parte (por ejemplo, mientras carga tu voz): se reintenta.
  if (P.mode !== 'stream' || !P.sid || P.done || silent() || !audio.src.includes('.m3u8')) return;
  if (++P.retries > 6) { P.waiting = false; setPlayButton(); toast('No llega el audio. ¿La Mac está prendida y con Aedovox abierta?', 6000); return; }
  const sid = P.sid;
  setTimeout(() => {
    if (sid !== P.sid) return;
    audio.src = `/api/stream/${sid}/lista.m3u8?r=${P.retries}`;
    audio.play().catch(() => {});
  }, 2000);
});
setInterval(() => { if (P.waiting) setPlayButton(); }, 1000);

document.addEventListener('visibilitychange', () => {
  if (document.hidden) savePos(true);
  else if (P.mode === 'stream' && P.sid) pollInfo();
});
window.addEventListener('pagehide', () => savePos(true));

/* ---------- Hojas: índice, voz, velocidad, dormir, viaje ---------- */
function sheet(title, build) {
  $('#sheet-title').textContent = title;
  const body = $('#sheet-body');
  body.replaceChildren();
  build(body);
  const d = $('#sheet');
  if (!d.open) d.showModal();
}
const closeSheet = () => $('#sheet').close();
function option(text, side, onclick, cls = '') {
  const b = el('button', `opt ${cls}`);
  b.append(el('div', null, text));
  if (side) b.append(el('span', null, side));
  b.onclick = onclick;
  return b;
}

// Flechita en un círculo: capítulo guardado en el teléfono (llena) o solo una parte (de línea).
const DL_ICON = '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="8.6"/><path d="M10 5.6v8.2M6.6 10.6 10 14l3.4-3.4"/></svg>';
const cmpPos = (a, b) => a.page - b.page || a.s - b.s;

// Qué tramo del libro está guardado en el teléfono: [desde, hasta] por cada viaje.
async function savedRanges(bookId) {
  const byTrip = new Map();
  for (const x of await idb.parts(bookId).catch(() => [])) (byTrip.get(x.trip) || byTrip.set(x.trip, []).get(x.trip)).push(x);
  return [...byTrip.values()].map((list) => {
    list.sort((a, b) => a.k - b.k);
    const upto = list.findIndex((x, i) => x.k !== i); // solo lo continuo desde el principio
    const ok = upto < 0 ? list : list.slice(0, upto);
    return ok.length ? [ok[0].start, ok.at(-1).end] : null;
  }).filter(Boolean);
}

function chapterEnd(i) {
  const next = P.chapters[i + 1];
  if (!next) { const last = P.pages.length - 1; return { page: last, s: Math.max(0, (P.pages[last] || []).length - 1) }; }
  if (next.s > 0) return { page: next.page, s: next.s - 1 };
  let page = next.page - 1;
  while (page > 0 && !(P.pages[page] || []).length) page--;
  return { page, s: Math.max(0, (P.pages[page] || []).length - 1) };
}

async function openToc() {
  if (!P.chapters.length) { toast('Cargando el índice…'); return; }
  const cur = chapterIndex(P.pos);
  const ranges = await savedRanges(P.book.id);
  sheet('Índice', (body) => {
    P.chapters.forEach((c, i) => {
      const b = option(c.title, '', () => { closeSheet(); startStream({ page: c.page, s: c.s }); },
        `${c.depth ? 'sub' : ''} ${i === cur ? 'cur' : ''}`);
      const side = el('span', 'toc-side');
      if (isPdf(P.book)) side.append(`p. ${c.page + 1}`);
      if (ranges.length) {
        const a = { page: c.page, s: c.s };
        const z = chapterEnd(i);
        const full = ranges.some(([from, to]) => cmpPos(from, a) <= 0 && cmpPos(z, to) <= 0);
        const some = !full && ranges.some(([from, to]) => cmpPos(a, to) <= 0 && cmpPos(from, z) <= 0);
        if (full || some) {
          const ic = el('i', `dl ${full ? 'full' : 'part'}`);
          ic.innerHTML = DL_ICON;
          ic.title = full ? 'Guardado en el teléfono' : 'Una parte está guardada en el teléfono';
          side.append(ic);
          b.setAttribute('aria-label', `${c.title}. ${ic.title}`);
        }
      }
      if (side.childNodes.length) b.append(side);
      body.append(b);
    });
    body.querySelector('.cur')?.scrollIntoView({ block: 'center' });
  });
}

function voiceLabel(v) {
  if (v.startsWith('c:')) return S.my.find((x) => `c:${x.id}` === v)?.name || 'Tu voz';
  if (v.startsWith('k:')) return S.kokoro.find((x) => `k:${x.id}` === v)?.name || 'Kokoro';
  if (v.startsWith('s:')) return `${v.slice(2).split('.').pop()} (voz del equipo)`;
  return 'Voz neuronal';
}
function openVoices() {
  const lang = P.book.lang || 'es';
  sheet('Voz', (body) => {
    const pick = (v) => () => {
      closeSheet();
      P.voice = v;
      saveBookPrefs();
      toast(`Voz: ${voiceLabel(v)}`);
      if (!audio.paused || P.waiting) startStream(P.pos);
    };
    if (S.my.length) body.append(el('h4', null, 'Tus voces'));
    S.my.forEach((v) => body.append(option(v.name, '', pick(`c:${v.id}`), P.voice === `c:${v.id}` ? 'cur' : '')));
    const k = S.kokoro.filter((v) => v.lang === lang);
    if (k.length) body.append(el('h4', null, 'Voces neuronales'));
    k.forEach((v) => body.append(option(v.name, '', pick(`k:${v.id}`), P.voice === `k:${v.id}` ? 'cur' : '')));
    if (P.voice.startsWith('s:')) {
      body.append(el('h4', null, 'De el equipo'));
      body.append(option(voiceLabel(P.voice), '', pick(P.voice), 'cur'));
    }
  });
}

function saveBookPrefs() {
  if (P.mode !== 'stream') return;
  P.book.prefs = { voice: P.voice, rate: P.rate, expr: P.expr };
  api(`/api/library/books/${P.book.id}`, { method: 'PATCH', body: { prefs: P.book.prefs } }).catch(() => {});
}

const RATES = [0.8, 0.9, 1, 1.1, 1.25, 1.5, 1.75, 2];
function updateRate() {
  $('#b-rate').firstChild.textContent = fmtRate(P.rate);
}
const fmtRate = (v) => `${String(+v.toFixed(2)).replace('.', ',')}×`;
// Velocidad: una barra para arrastrar (cambia mientras la movés) y atajos.
function openRate() {
  sheet('Velocidad', (body) => {
    const val = el('div', 'rate-val', fmtRate(P.rate));
    const range = el('input', 'rate-range');
    Object.assign(range, { type: 'range', min: '0.5', max: '2.5', step: '0.05', value: String(P.rate) });
    range.setAttribute('aria-label', 'Velocidad de lectura');
    const ends = el('div', 'rate-ends');
    ends.append(el('span', null, '0,5×'), el('span', null, '1×'), el('span', null, '2,5×'));
    const chips = el('div', 'chips');
    const set = (v, save) => {
      P.rate = Math.round(Math.min(2.5, Math.max(0.5, v)) * 100) / 100;
      audio.defaultPlaybackRate = audio.playbackRate = P.rate;
      val.textContent = fmtRate(P.rate);
      range.value = String(P.rate);
      chips.querySelectorAll('button').forEach((c) => c.classList.toggle('on', +c.dataset.v === P.rate));
      updateRate();
      if (save) saveBookPrefs();
    };
    for (const v of RATES) {
      const c = el('button', '', fmtRate(v));
      c.dataset.v = v;
      c.onclick = () => set(v, true);
      chips.append(c);
    }
    range.oninput = () => set(+range.value, false);
    range.onchange = () => set(+range.value, true);
    body.append(val, range, ends, chips);
    set(P.rate, false);
  });
}

function openSleep() {
  sheet('Dormir', (body) => {
    body.append(el('p', null, 'La lectura se pausa sola.'));
    const opts = [[15, '15 minutos'], [30, '30 minutos'], [45, '45 minutos'], [60, '1 hora']];
    for (const [m, label] of opts) body.append(option(label, '', () => { setSleep({ until: Date.now() + m * 60_000, label: `${m}′` }); closeSheet(); }));
    if (P.mode === 'stream') body.append(option('Al terminar el capítulo', '', () => { setSleep({ chapter: chapterIndex(P.pos), label: 'cap.' }); closeSheet(); }));
    if (P.sleep) body.append(option('Apagar el temporizador', '', () => { setSleep(null); closeSheet(); }));
  });
}
function setSleep(v) {
  P.sleep = v;
  $('#b-sleep').classList.toggle('on', !!v);
  $('#sleep-left').textContent = v ? v.label : 'dormir';
  if (v) toast(v.chapter != null ? 'Se pausa al terminar el capítulo.' : `Se pausa en ${v.label.replace('′', ' minutos')}.`);
}
function checkSleepChapter() {
  if (P.sleep?.chapter != null && chapterIndex(P.pos) > P.sleep.chapter) sleepNow();
}
function sleepNow() {
  audio.pause();
  setSleep(null);
  toast('Pausado por el temporizador. ¡Buenas noches!');
}

/* ---------- Para el viaje ----------
   La Mac prepara el audio en partes; el teléfono baja cada una apenas está lista (mientras la app está abierta),
   así a los pocos minutos ya tenés algo para escuchar sin señal. */
function openTrip_() {
  const v = S.remote.find((x) => x.book === P.book.id && !x.done && !x.error);
  sheet('Para el viaje', async (body) => {
    if (v) {
      const rec = await idb.get('viajes', P.book.id).catch(() => null);
      const have = rec?.trip === v.id ? rec.duration || 0 : 0;
      const bar = el('div', 'bar');
      const fill = el('i');
      fill.style.width = `${Math.min(100, (v.seconds / v.target) * 100)}%`;
      bar.append(fill);
      body.append(el('p', null, `La Mac preparó ${fmtMin(v.seconds)} de ${fmtMin(v.target)}. En el teléfono ya tenés ${fmtMin(have)}, para escuchar sin señal.`),
        bar, el('p', 'muted', 'Las partes se bajan solas mientras la app está abierta y con conexión al equipo.'));
      const cancel = el('button', 'btn alt', 'Cancelar lo que falta');
      cancel.onclick = () => {
        api(`/api/viaje/${v.id}`, { method: 'DELETE' }).catch(() => {});
        S.remote = S.remote.filter((x) => x !== v);
        closeSheet();
        renderTrips();
        toast('Listo: quedó en el teléfono lo que ya se había bajado.');
      };
      body.append(cancel);
      return;
    }
    body.append(el('p', null, 'Guardá en el teléfono las próximas horas desde donde vas, para escuchar sin señal (subte, avión, ruta). Ocupa unos 30 MB por hora.'));
    let hours = 2;
    const chips = el('div', 'chips');
    for (const h of [1, 2, 3, 5]) {
      const c = el('button', h === hours ? 'on' : '', `${h} h`);
      c.onclick = () => { hours = h; chips.querySelectorAll('button').forEach((x) => x.classList.toggle('on', x === c)); note(); };
      chips.append(c);
    }
    const info = el('p');
    const note = () => {
      info.textContent = P.voice.startsWith('c:')
        ? `Con tu voz, el equipo tarda casi lo mismo que dura (~${fmtMin(hours * 3600 / 1.15)}), y le da prioridad a lo que estés escuchando. La primera parte llega en un par de minutos y las demás se van bajando solas.`
        : 'Con esta voz, el equipo lo prepara en pocos minutos. Se va bajando solo, por partes.';
    };
    note();
    const go = el('button', 'btn', 'Preparar');
    go.onclick = async () => {
      try {
        await post('/api/viaje', { book: P.book.id, page: P.pos.page, s: P.pos.s, hours, voice: P.voice, lang: P.book.lang || 'es', expr: P.expr });
        toast('Preparando… podés seguir escuchando mientras tanto.');
        closeSheet();
        setTimeout(syncTrips, 1500);
      } catch (e) { toast(e.message); }
    };
    body.append(chips, info, go);
  });
}

// Baja las partes que el equipo ya tiene listas. Se repite cada 20 s mientras quede algo por preparar.
let syncing = false;
let syncTimer;
async function syncTrips() {
  clearTimeout(syncTimer);
  if (syncing || !S.online) return;
  syncing = true;
  let again = false;
  try {
    S.remote = (await getJSON('/api/viajes')).viajes || [];
    for (const v of S.remote) {
      let mine = (await idb.parts(v.book)).filter((x) => x.trip === v.id);
      const have = new Set(mine.map((x) => x.k));
      for (const part of v.parts) {
        if (have.has(part.k)) continue;
        const info = await getJSON(`/api/viaje/${v.id}/parte/${part.k}`);
        const blob = await (await api(`/api/viaje/${v.id}/parte/${part.k}.m4a`)).blob();
        if (!blob.size) throw new Error('vacío');
        if (!have.size) { // primera parte de este viaje: reemplaza lo que había de ese libro
          for (const old of await idb.parts(v.book)) await idb.del('partes', old.id);
        }
        await idb.put('partes', { id: `${v.id}:${part.k}`, book: v.book, trip: v.id, ...info, blob });
        have.add(part.k);
        mine = (await idb.parts(v.book)).filter((x) => x.trip === v.id);
        const book = S.books.find((b) => b.id === v.book) || {};
        const old = await idb.get('viajes', v.book);
        const keep = old?.trip === v.id ? old : { k: 0, t: 0, at: 0 };
        await idb.put('viajes', { ...keep, id: v.book, trip: v.id, duration: mine.reduce((a, x) => a + x.duration, 0), parts: mine.length,
          meta: { book: v.book, title: v.title || book.title, author: book.author, lang: book.lang, cover: book.cover, voice: '' } });
        if (P.mode === 'trip' && P.trip?.rec.id === v.book) P.trip.parts = mine.sort((a, b) => a.k - b.k);
        if (part.k === 0) toast(`Ya podés escuchar "${v.title}" sin señal. Lo demás se sigue bajando.`, 5000);
        renderTrips();
      }
      if (v.done || v.error) {
        if (have.size >= v.parts.length) {
          api(`/api/viaje/${v.id}`, { method: 'DELETE' }).catch(() => {});
          if (v.error) toast(`La preparación de "${v.title}" se cortó (${v.error}). Quedó en el teléfono lo que alcanzó a hacerse.`, 7000);
          else toast(`Listo: "${v.title}" completo en el teléfono.`, 4000);
        }
      } else again = true;
    }
  } catch {
    again = true;
  } finally {
    syncing = false;
  }
  renderTrips();
  if (again) syncTimer = setTimeout(syncTrips, 45_000);
}

/* ---------- Modo TDAH (tdah.js): texto palabra por palabra sobre un fondo animado, o minijuegos ---------- */
function tdahState() {
  if (!P.book) return { text: '', upcoming: [], playing: false };
  const trip = P.mode === 'trip';
  // La frase se busca en cada cuadro por el tiempo del audio (P.cur llega con hasta ¼ s de atraso).
  const k = P.timeline.length ? currentIndex() : -1;
  const cur = P.timeline[k];
  const at = cur ? { page: cur[1], s: cur[2] } : P.pos;
  const text = trip ? cur?.[3] || '' : sentenceAt(at, 0)?.text || '';
  const upcoming = trip ? P.timeline.slice(k + 1, k + 4).map((x) => x[3])
    : [1, 2, 3].map((d) => sentenceAt(at, d)?.text).filter(Boolean);
  // Cuándo empieza cada palabra (lo midel equipo al generar el audio); si falta, se estima.
  let frac = 0;
  if (cur) {
    const t1 = P.timeline[k + 1]?.[0] ?? cur[0] + Math.max(1, text.length / 13);
    frac = ((audio.currentTime || 0) - cur[0]) / Math.max(0.4, t1 - cur[0] - 0.35);
  }
  return {
    text, upcoming, marks: cur?.[4], at: cur ? (audio.currentTime || 0) - cur[0] : 0,
    frac: Math.max(0, Math.min(1, frac)), playing: !audio.paused && !P.waiting && !silent(),
  };
}
function openTdah() {
  setMarking(false);
  TDAH.open({ title: P.book?.title, state: tdahState, toggle: togglePlay, prev: () => step(-1), next: () => step(1) });
}

/* ---------- Botones ---------- */
$('#b-play').onclick = togglePlay;
$('#b-prev').onclick = () => step(-1);
$('#b-next').onclick = () => step(1);
$('#b-back').onclick = () => seekBy(-15);
$('#b-fwd').onclick = () => seekBy(15);
$('#b-rate').onclick = openRate;
$('#b-toc').onclick = openToc;
$('#b-voice').onclick = openVoices;
$('#b-sleep').onclick = openSleep;
$('#b-trip').onclick = openTrip_;
$('#np-open').onclick = reopenPlayer;
$('#np-play').onclick = () => { togglePlay(); };
$('#np-close').onclick = closeBook;
document.querySelectorAll('#views button').forEach((b) => {
  b.onclick = () => { S.view = b.dataset.view; S.shelf = null; localStorage.setItem('va-vista', S.view); renderBooks(); };
});
$('#b-mark').onclick = () => setMarking(!P.marking);
$('#b-view').onclick = toggleView;
$('#b-bookmark').onclick = toggleBookmark;
$('#b-notes').onclick = openNotes;
$('#b-tdah').onclick = openTdah;
$('#p-close').onclick = closePlayer;
$('#sheet-close').onclick = closeSheet;
$('#sheet').addEventListener('click', (e) => { if (e.target === $('#sheet')) closeSheet(); });
$('#search').addEventListener('input', renderBooks);
window.addEventListener('online', () => { loadLibrary(); syncTrips(); });
window.addEventListener('offline', () => { setOnline(false); renderHome(); });
document.addEventListener('visibilitychange', () => { if (document.hidden) return; if ($('#player').hidden) loadLibrary(); syncTrips(); });

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
await loadLibrary();
syncTrips();
