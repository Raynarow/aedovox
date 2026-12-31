/* Aedovox en el navegador: hace de "servidor" sin servidor.
   La app (app.js) es la misma que en la Mac y le pide todo a /api/…; acá esos pedidos se responden
   dentro del navegador: la biblioteca se guarda en IndexedDB y la voz sale de los workers de Pocket y de Kokoro.
   Nada de lo tuyo sale de tu computadora. */
(() => {
  document.documentElement.classList.add('web');

  /* ---------- Almacenamiento (IndexedDB) ---------- */
  const desktop=window.AV_DESKTOP===true;
  if(desktop)document.documentElement.classList.add('av-desktop');
  const DB_NAME = desktop?'aedovox-desktop-alpha':'voz-alta-web';
  const personalEngine=()=>(localStorage.getItem('av-personal-engine')||(desktop?'chatterbox':'pocket'))==='chatterbox'?'chatterbox':'pocket';
  const STORES = ['books', 'texts', 'notes', 'files', 'shelves', 'kv', 'voices', 'embs'];
  let dbp = null;
  const open = () => (dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 3);
    req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s); };
    req.onsuccess = () => {
      const db = req.result;
      // Si otra pestaña abre una versión más nueva de Aedovox, esta suelta la base para no trabarla.
      db.onversionchange = () => { db.close(); dbp = null; };
      resolve(db);
    };
    req.onerror = () => { dbp = null; reject(req.error); };
    // Una pestaña vieja de Aedovox abierta impide actualizar la biblioteca: se avisa en vez de quedar en blanco.
    req.onblocked = () => {
      const msg = 'Aedovox se actualizó. Cerrá las otras pestañas de Aedovox (o reiniciá el navegador) para ver tu biblioteca.';
      const t = document.querySelector('.toast');
      if (t) { t.textContent = msg; t.hidden = false; t.classList.add('show'); } else alert(msg);
    };
  }));
  // En iPhone, Safari corta la conexión con la base cuando la página queda en segundo plano (por ejemplo, al ir a
  // otra app a copiar un texto). Al volver, la primera escritura falla con "Connection to Indexed Database server lost".
  // Si pasa eso, se vuelve a abrir la base y se reintenta una vez.
  const once = async (store, mode, fn) => {
    const db = await open();
    return new Promise((resolve, reject) => {
      let t;
      try { t = db.transaction(store, mode); } catch (e) { reject(e); return; }
      let r;
      try { r = fn(t.objectStore(store)); } catch (e) { reject(e); return; }
      t.oncomplete = () => resolve(r?.result);
      t.onerror = () => reject(t.error || r?.error);
      t.onabort = () => reject(t.error || r?.error || new DOMException('Transacción cancelada', 'AbortError')); // p. ej., sin espacio
    });
  };
  const lost = (e) => e && (e.name === 'InvalidStateError' || e.name === 'UnknownError' || /connection|closing|server lost/i.test(e.message || ''));
  const tx = async (store, mode, fn) => {
    try { return await once(store, mode, fn); } catch (e) {
      if (!lost(e)) throw e;
      try { (await dbp)?.close(); } catch { /* ya estaba cerrada */ }
      dbp = null;
      return once(store, mode, fn);
    }
  };
  // Al volver a la pestaña, se reabre por las dudas (barato, y evita el primer error).
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && dbp) dbp.then((db) => { try { db.transaction('kv', 'readonly').abort(); } catch { dbp = null; } }, () => { dbp = null; });
  });
  const get = (s, k) => tx(s, 'readonly', (o) => o.get(k));
  const put = (s, k, v) => tx(s, 'readwrite', (o) => o.put(v, k));
  const del = (s, k) => tx(s, 'readwrite', (o) => o.delete(k));
  const all = (s) => tx(s, 'readonly', (o) => o.getAll());

  // Pedirle al navegador que no borre la biblioteca solo (Safari puede hacerlo con páginas que no visitás).
  let persistAsked = false;
  const askPersist = () => { if (!persistAsked) { persistAsked = true; navigator.storage?.persist?.().catch(() => {}); } };

  const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json' } });
  const notFound = () => new Response(null, { status: 404 });
  const bodyJSON = async (body) => (typeof body === 'string' ? JSON.parse(body) : JSON.parse(await new Response(body).text()));

  async function library(method, kind, item, body, type) {
    if (method === 'GET') {
      if (kind === 'books' && !item) return json(await all('books'));
      if (kind === 'shelves' && !item) return json(await all('shelves'));
      if (kind === 'settings') return json((await get('kv', 'settings')) || {});
      if (kind === 'texts') { const t = await get('texts', item); return t ? json(t) : notFound(); }
      if (kind === 'notes') return json((await get('notes', item)) || { bookmarks: [], highlights: [] });
      if (kind === 'files') { const f = await get('files', item); return f ? new Response(f) : notFound(); }
      return notFound();
    }
    if (method === 'PUT') {
      if (kind === 'settings') await put('kv', 'settings', await bodyJSON(body));
      else if (kind === 'books') { await put('books', item, await bodyJSON(body)); askPersist(); }
      else if (kind === 'texts') await put('texts', item, await bodyJSON(body));
      else if (kind === 'notes') await put('notes', item, await bodyJSON(body));
      else if (kind === 'shelves') await put('shelves', item, await bodyJSON(body));
      else if (kind === 'files') await put('files', item, body instanceof Blob ? body : new Blob([body], { type: type || '' }));
      else return notFound();
      return json({ ok: true });
    }
    if (method === 'PATCH' && kind === 'books') {
      const b = await get('books', item);
      if (!b) return notFound();
      const changes = await bodyJSON(body);
      for (const k of ['pos', 'progress', 'lastOpenedAt', 'playedAt', 'prefs', 'toc', 'download', 'pageChars', 'fav', 'title', 'author', 'hash', 'finishedAt']) if (k in changes) b[k] = changes[k];
      await put('books', item, b);
      return json({ ok: true });
    }
    if (method === 'DELETE') {
      if (kind === 'books') { await forgetRecent(item).catch(()=>{}); for (const s of ['books', 'texts', 'notes', 'files']) await del(s, item); }
      else if (kind === 'shelves') await del('shelves', item);
      else return notFound();
      return json({ ok: true });
    }
    return new Response(null, { status: 405 });
  }

  /* ---------- Voz natural (Kokoro en un worker) ---------- */
  const VOICES = [
    ['ef_dora', 'Dora', 'es'], ['em_alex', 'Alex', 'es'], ['em_santa', 'Santa', 'es'],
    ['pf_dora', 'Dora', 'pt'], ['pm_alex', 'Alex', 'pt'], ['pm_santa', 'Santa', 'pt'],
    ['af_heart', 'Heart', 'en'], ['af_bella', 'Bella', 'en'], ['af_nicole', 'Nicole (susurrada)', 'en'], ['af_aoede', 'Aoede', 'en'],
    ['af_kore', 'Kore', 'en'], ['af_sarah', 'Sarah', 'en'], ['am_michael', 'Michael', 'en'], ['am_fenrir', 'Fenrir', 'en'],
    ['am_puck', 'Puck', 'en'], ['bf_emma', 'Emma (británica)', 'en'], ['bm_george', 'George (británico)', 'en'], ['bm_fable', 'Fable (británico)', 'en'],
  ].map(([id, name, lang]) => ({ id, name, lang }));
  const VOICE_IDS = new Set(VOICES.map((v) => v.id));

  // Pocket TTS (Kyutai): voces más naturales, y la que clona tu voz. Solo voces de licencia libre.
  const POCKET = { pt:['aeda'], es: ['aeda','eponine', 'alba', 'fantine', 'azelma', 'marius', 'javert'], en: ['aeda','alba', 'eponine', 'fantine', 'azelma', 'marius', 'javert'] };
  const POCKET_VOICES = Object.entries(POCKET).flatMap(([lang, names]) => names.map((n) => (
    { id: `pk:${n}`, name: n[0].toUpperCase() + n.slice(1), lang, engine: 'pocket', group: 'Voces naturales (Pocket)' })));
  const KOKORO_VOICES = VOICES.map((v) => ({ ...v, group: 'Voces neuronales (Kokoro)' }));

  // Cola de cada motor: una frase por vez, para poder reordenar o soltar las que ya no hacen falta (si saltás a otra parte).
  const lanes = { chatterbox:{q:[],busy:false}, piper:{q:[],busy:false}, kokoro: { q: [], busy: false }, pocket: { q: [], busy: false } };
  function inLane(name, req, run) {
    const l = lanes[name];
    return new Promise((resolve, reject) => {
      const x = { req, run, resolve, reject };
      if (req.ahead) l.q.push(x); else l.q.unshift(x); // lo que se está por escuchar va primero
      pump(l);
    });
  }
  async function pump(l) {
    if (l.busy) return;
    l.busy = true;
    for (let x; (x = l.q.shift());) await x.run().then(x.resolve, x.reject);
    l.busy = false;
  }

  let worker = null, seq = 0;
  const pending = new Map();
  const VOZ = window.VOZ_WEB = { backend: null, loaded: false, lastSecs: 0, lastAudio: 0, speed: {} };
  // Velocidad del motor en este equipo: segundos de voz por segundo de trabajo (promedio que se va actualizando).
  const measure = (engine, r) => {
    VOZ.lastSecs = r.secs;
    VOZ.lastAudio = r.audio.length / r.sr;
    if (VOZ.lastAudio < 1 || !r.secs) return;
    const v = VOZ.lastAudio / r.secs;
    VOZ.speed[engine] = VOZ.speed[engine] ? VOZ.speed[engine] * 0.6 + v * 0.4 : v;
  };
  // El lector avisa qué frases siguen: el resto de lo pedido por adelantado se suelta, y la cola queda en ese orden.
  VOZ.keep = (keys) => {
    const at = (x) => keys.indexOf(x.req.key);
    for (const l of Object.values(lanes)) {
      const drop = l.q.filter((x) => x.req.ahead && at(x) < 0);
      l.q = l.q.filter((x) => !drop.includes(x)).sort((a, b) => at(a) - at(b));
      for (const x of drop) x.reject(new Error('obsoleta'));
    }
  };
  function resetWorker(engine){
    if(engine==='piper'){piper?.terminate();piper=null;}else if(engine==='kokoro'){worker?.terminate();worker=null;}else{pocket?.terminate();pocket=null;}
    for(const [id,p] of pending)if(p.engine===engine){pending.delete(id);p.reject(Error('Se interrumpió el motor. Probá de nuevo.'));}
  }
  VOZ.reset=resetWorker;
  function getWorker() {
    if (worker) return worker;
    worker = new Worker(new URL('voz/worker.js', document.baseURI), { type: 'module' });
    worker.addEventListener('error',()=>resetWorker('kokoro'));
    worker.onmessage = ({ data }) => {
      const p = pending.get(data.id);
      if (workerNote(data)) return;
      if (data.type === 'loaded') { VOZ.loaded = true; VOZ.backend = data.backend; VOZ.threads = data.threads; hideProgress(); }
      if (!p) return;
      pending.delete(data.id);
      hideProgress(data.type === 'error');
      if (data.type === 'error') p.reject(new Error(data.error)); else p.resolve(data);
    };
    return worker;
  }
  const call = (msg) => new Promise((resolve, reject) => {
    const id = ++seq;
    pending.set(id, { resolve, reject, engine:'kokoro' });
    getWorker().postMessage({ ...msg, id, ep: localStorage.getItem('va-motor') || undefined });
  });

  // Tarjeta de la primera descarga de la voz: porcentaje, MB, cancelar, "preparando" y "lista".
  const DL = { on: false, failed: false, timer: 0 };
  const dlEls = () => ({ box: document.getElementById('dl-card'), bar: document.getElementById('dl-bar'),
    num: document.getElementById('dl-num'), title: document.getElementById('dl-title'), text: document.getElementById('dl-text'),
    cancel: document.getElementById('dl-cancel'), ok: document.getElementById('dl-ok') });
  const mb = (n) => Math.max(0, Math.round(n / 2 ** 20));
  const tr = (es) => window.VOZ_I18N?.t?.(es) || es;
  function dlShow() {
    const e = dlEls();
    if (!e.box) return null;
    clearTimeout(DL.timer);
    if (!DL.on) {
      DL.on = true;
      askPersist(); // pedirle al navegador que no borre la voz guardada
      e.box.dataset.state = 'down';
      e.title.textContent = tr('Estamos preparando tu voz');
      e.text.textContent = tr('Aedovox necesita descargar el motor de voz para funcionar directamente en tu dispositivo. Esta descarga puede tardar unos instantes. Tus documentos permanecen privados.');
      e.cancel.hidden = false;
      e.ok.hidden = true;
      e.box.hidden = false;
    }
    return e;
  }
  function showProgress(got, total, part) {
    const e = dlShow();
    if (!e) return;
    if (part === 'clon') e.title.textContent = tr('Preparando la clonación de voz');
    const pct = total ? Math.min(100, Math.floor((got / total) * 100)) : 0;
    e.bar.style.width = total ? `${pct}%` : '';
    e.bar.parentElement.classList.toggle('indet', !total);
    e.bar.parentElement.setAttribute('aria-valuenow', String(pct));
    e.num.textContent = total ? `${pct}% · ${mb(got)} de ${mb(total)} MB` : `${mb(got)} MB`;
  }
  function showPhase() {
    const e = dlShow();
    if (!e) return;
    e.box.dataset.state = 'prep';
    e.bar.style.width = '100%';
    e.num.textContent = tr('Descarga completa. Preparando el modelo en tu dispositivo…');
    e.cancel.hidden = true;
  }
  function hideProgress(failed = false) {
    if (!DL.on) return;
    DL.on = false;
    const e = dlEls();
    if (!e.box) return;
    if (failed) { e.box.hidden = true; return; } // el error lo muestra el lector
    e.box.dataset.state = DL.failed ? 'warn' : 'done';
    e.cancel.hidden = true;
    e.bar.style.width = '100%';
    if (DL.failed) {
      e.title.textContent = tr('Tu voz está lista, pero no quedó guardada');
      e.num.textContent = tr('El navegador no dejó guardarla (poco espacio o navegación privada): la próxima vez se volverá a descargar.');
      e.ok.hidden = false;
      return; // queda a la vista hasta que la cierres
    }
    e.title.textContent = tr('Tu voz quedó disponible en este dispositivo');
    e.num.textContent = tr('La próxima vez arranca al instante, incluso sin conexión.');
    DL.timer = setTimeout(() => { e.box.hidden = true; }, 4000);
  }
  function cancelDownload() {
    // Cortar la descarga = cerrar los motores. Lo pedido queda sin respuesta: se avisa como "cancelada".
    for (const w of [worker, pocket, piper]) w?.terminate();
    worker = null; pocket = null; piper=null;
    VOZ.loaded = false;
    for (const [, p] of pending) p.reject(new Error('cancelada'));
    pending.clear();
    for (const l of Object.values(lanes)) for (const x of l.q.splice(0)) x.reject(new Error('cancelada'));
    DL.on = false;
    const e = dlEls();
    if (e.box) e.box.hidden = true;
    window.dispatchEvent(new Event('voz-cancelada'));
  }
  VOZ.cancelDownload = cancelDownload;
  document.addEventListener('click', (ev) => {
    if (ev.target.closest('#dl-cancel')) cancelDownload();
    if (ev.target.closest('#dl-ok')) { const b = document.getElementById('dl-card'); if (b) b.hidden = true; }
  });
  function workerNote(data) {
    if (data.type === 'progress') { showProgress(data.got, data.total, data.part); return true; }
    if (data.type === 'phase') { showPhase(); return true; }
    if (data.type === 'ready') { hideProgress(); return true; }
    if (data.type === 'cache-failed') { DL.failed = true; console.warn('No se pudo guardar el modelo:', data.error); return true; }
    return false;
  }

  function wav(f32, sr) {
    const buf = new ArrayBuffer(44 + f32.length * 2);
    const v = new DataView(buf);
    const w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
    w(0, 'RIFF'); v.setUint32(4, 36 + f32.length * 2, true); w(8, 'WAVE'); w(12, 'fmt ');
    v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, f32.length * 2, true);
    const pcm=new Int16Array(buf,44);
    window.avBlood.pcm(f32,pcm);
    if(!pcm.some(v=>Math.abs(v)>32)||!f32.every(Number.isFinite))throw Error('El motor no produjo sonido');
    return new Blob([buf], { type: 'audio/wav' });
  }

  // Los motores dejan ~0,2 s de silencio en cada punta de la frase, que se suma a la pausa del lector y suena a que se traba.
  // Se deja un respiro mínimo; las marcas de palabra se corren lo mismo.
  function trim(x, sr, marks, text, estimate) {
    const w = Math.round(sr / 100), n = Math.floor(x.length / w), e = new Float32Array(n);
    let top = 0;
    window.avBlood.energy(x,w,e);
    for(let k=0;k<n;k++){ e[k]=Math.sqrt(e[k]); top=Math.max(top,e[k]); }
    if (top < 0.005) return { x, marks };
    const min = Math.max(0.0015, top * 0.012);
    let a = 0, b = n;
    while (a < n && e[a] < min) a++;
    while (b > a && e[b - 1] < min) b--;
    a = Math.max(0, a - 3) * w; b = Math.min(n, b + 5) * w;
    const times=marks?.length ? Array.from(marks,m=>Math.max(0,m-a/sr))
      : estimate(text,e.subarray(a/w,b/w),w/sr);
    return { x:x.slice(a,b),marks:times };
  }

  async function speechResponse(r,text){
    const {speechMarks}=await import('./src/focus.js');
    const t=trim(r.audio,r.sr,r.marks,text,speechMarks);
    const headers={'Content-Type':'audio/wav'};
    if(t.marks?.length)headers['X-Marcas']=t.marks.join(',');
    return new Response(wav(t.x,r.sr),{headers});
  }

  let pocket = null;
  const pocketCall = (msg, transfer) => new Promise((resolve, reject) => {
    if (!pocket) {
      pocket = new Worker(new URL('voz/pocket.js', document.baseURI), { type: 'module' });
      pocket.addEventListener('error',()=>resetWorker('pocket'));
      pocket.onmessage = ({ data }) => {
        if (workerNote(data)) return;
        const p = pending.get(data.id);
        if (!p) return;
        pending.delete(data.id);
        hideProgress(data.type === 'error');
        if (data.type === 'error') p.reject(new Error(data.error)); else p.resolve(data);
      };
    }
    const id = ++seq;
    pending.set(id, { resolve, reject, engine:'pocket' });
    pocket.postMessage({ ...msg, id }, transfer || []);
  });

  // Muestra de una voz clonada (WAV mono 16 bits que arma la app) → Float32 a 24 kHz.
  // Lo que el modelo "escuchó" de cada voz (embs) se guarda aparte: no entra en la copia, se recalcula solo.
  const EMB_V = { es: 'v5', en: 'v4' }; // subirlo cuando cambia el modelo o cómo se prepara la muestra: las voces ya guardadas se recalculan solas
  async function refAudio(blob) {
    const b = await blob.arrayBuffer();
    const v = new DataView(b);
    const n = v.getUint32(40, true) / 2;
    const out = new Float32Array(Math.min(n, 24000 * 30)); // el motor usa unos 15 s
    for (let i = 0; i < out.length; i++) out[i] = v.getInt16(44 + i * 2, true) / 32768;
    return out;
  }

  async function pocketTTS(req) {
    const lang = req.lang==='pt' && req.voice==='pk:aeda' ? 'pt' : req.lang === 'en' ? 'en' : 'es';
    let voice;
    if (req.voice.startsWith('c:')) {
      const id = req.voice.slice(2);
      const meta = await get('voices', id);
      if (!meta) throw new Error('no encontré esa voz');
      const sampleLang = meta.langs.includes(lang) ? lang : meta.langs[0];
      const key = `${id}:${sampleLang}:${meta.updated || ''}`;
      voice = { key };
      const emb = await get('embs', `${key}|${lang}|${EMB_V[lang]}`);
      if (emb) voice.emb = emb;
      else voice.ref = await refAudio(await get('files', `voz-${id}-${sampleLang}`));
    } else {
      const name = req.voice.slice(3);
      voice = POCKET[lang].includes(name) ? name : POCKET[lang][0];
    }
    const r = await pocketCall({ type: 'tts', text: req.text, lang, voice });
    if (r.emb && voice.key) {
      const old = (await keysOf('embs').catch(() => [])).filter((k) => String(k).startsWith(`${voice.key}|${r.lang}|`) && !String(k).endsWith(`|${EMB_V[r.lang]}`));
      for (const k of old) await del('embs', k).catch(() => {});
      await put('embs', `${voice.key}|${r.lang}|${EMB_V[r.lang]}`, r.emb).catch(() => {});
    }
    VOZ.backend = 'wasm';
    measure('pocket', r);
    return speechResponse(r,req.text);
  }

  /* ---------- Mis voces (clonadas): la grabación queda solo en este navegador ---------- */
  const myVoices = async () => (await all('voices')).sort((a, b) => (a.created < b.created ? -1 : 1))
    .map(({ id, name, langs, acento }) => ({ id, name, langs, acento, engine: personalEngine() }));
  const b64Blob = (b64) => {
    const bin = atob(b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Blob([u8], { type: 'audio/wav' });
  };
  async function voicesApi(method, id, sub, body) {
    if (method === 'POST' && !id) {
      const req = await bodyJSON(body);
      if (!req.consent) return json({ error: 'Falta confirmar que tenés permiso para usar esa voz.' }, 400);
      const name = String(req.name || '').trim().slice(0, 40);
      if (!name || !req.wav_b64) return json({ error: 'Faltan el nombre o la grabación.' }, 400);
      const lang = req.lang === 'en' ? 'en' : 'es';
      const now = new Date().toISOString();
      const v = { id: crypto.randomUUID(), name, langs: [lang], created: now, updated: now, consentAt: now };
      await put('files', `voz-${v.id}-${lang}`, b64Blob(req.wav_b64));
      await put('voices', v.id, v);
      askPersist();
      return json({ id: v.id, name, langs: v.langs });
    }
    const v = id && await get('voices', id);
    if (!v) return notFound();
    if (method === 'POST' && sub === 'sample') {
      const req = await bodyJSON(body);
      if (!req.consent) return json({ error: 'Falta confirmar que tenés permiso para usar esa voz.' }, 400);
      const lang = req.lang === 'en' ? 'en' : 'es';
      await put('files', `voz-${id}-${lang}`, b64Blob(req.wav_b64));
      v.langs = [...new Set([...v.langs, lang])];
      v.updated = new Date().toISOString();
      await put('voices', id, v);
      return json({ id, name: v.name, langs: v.langs });
    }
    if (method === 'DELETE' && sub) { // borrar solo la muestra de un idioma; la voz sigue con las otras
      if (!v.langs.includes(sub)) return notFound();
      if (v.langs.length < 2) return json({ error: 'Es la única muestra de esta voz.' }, 400);
      v.langs = v.langs.filter((l) => l !== sub);
      v.updated = new Date().toISOString();
      await put('voices', id, v);
      await del('files', `voz-${id}-${sub}`);
      await forgetRecent().catch(()=>{});
      for (const k of await keysOf('embs')) if (String(k).startsWith(`${id}:`)) await del('embs', k);
      return json({ id, name: v.name, langs: v.langs });
    }
    if (method === 'DELETE') {
      for (const l of ['es', 'en']) await del('files', `voz-${id}-${l}`);
      for (const k of await keysOf('embs')) if (String(k).startsWith(`${id}:`)) await del('embs', k);
      await del('voices', id);
      await forgetRecent().catch(()=>{});
      return json({ ok: true });
    }
    if (method === 'PATCH'&&desktop){
      const {acento}=await bodyJSON(body);
      if(!['latino','general'].includes(acento))return json({error:'Acento inválido'},400);
      await put('voices',id,{...v,acento});
      return json({ok:true});
    }
    return new Response(null, { status: 405 });
  }

  let piper=null;
  async function piperTTS(req){
    if(!piper){
      piper=new Worker(new URL('voz/piper.js',document.baseURI),{type:'module'});
      piper.onerror=()=>resetWorker('piper');
      piper.onmessage=({data})=>{
        const p=pending.get(data.id);
        pending.delete(data.id);
        if(data.error)p?.reject(Error(data.error));else p?.resolve(data);
      };
    }
    const r=await new Promise((resolve,reject)=>{
      const id=++seq;
      const timer=setTimeout(()=>{if(pending.has(id))resetWorker('piper')},90000);
      pending.set(id,{resolve:r=>{clearTimeout(timer);resolve(r)},reject:e=>{clearTimeout(timer);reject(e)},engine:'piper'});
      piper.postMessage({id,text:req.text,voice:req.voice,expr:req.expr});
    });
    measure('piper',r);
    return speechResponse(r,req.text);
  }
  // Caché de lectura reciente de Chatterbox, independiente de las descargas elegidas.
  const speechCache=desktop?'av-desktop-recent-v1':'av-web-recent-cb-v1';
  if(!desktop)window.addEventListener('cb-removed',()=>forgetRecent().catch(()=>{}));
  async function recentKey(req){
    if(!req.book||req.temporary||!globalThis.caches)return null;
    const info=req.voice.startsWith('c:')?await get('voices',req.voice.slice(2)):null;
    const source=JSON.stringify([req.voice,req.lang,req.expr,req.text,info?.updated,info?.acento]);
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(source));
    return '/__recent/'+encodeURIComponent(req.book)+'/'+Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
  }
  async function forgetRecent(book){
    if(!globalThis.caches)return;
    if(!book)return caches.delete(speechCache);
    const cache=await caches.open(speechCache);
    for(const k of await cache.keys())if(new URL(k.url).pathname.startsWith('/__recent/'+encodeURIComponent(book)+'/'))await cache.delete(k);
  }
  async function recentSpeech(req){
    const generate=desktop?desktopTTS:webChatterbox;
    const key=await recentKey(req).catch(()=>null);
    if(!key)return inLane('chatterbox',req,()=>generate(req));
    const cache=await caches.open(speechCache).catch(()=>null);
    const hit=cache?await cache.match(key).catch(()=>null):null;
    if(hit)return hit;
    return inLane('chatterbox',req,async()=>{
      const audio=await generate(req);
      try{
        if(cache&&await get('books',req.book)&&key===await recentKey(req)){
          const keys=await cache.keys();
          for(const k of keys.slice(0,Math.max(0,keys.length-(desktop?255:63))))await cache.delete(k);
          await cache.put(key,audio.clone());
        }
      }catch{/* Sin espacio se sigue leyendo en memoria. */}
      return audio;
    });
  }
  async function desktopTTS(req){
    const body={text:req.text,lang:req.lang,expr:req.expr||'equilibrada'};
    if(req.voice.startsWith('c:')){
      const id=req.voice.slice(2);
      const info=await get('voices',id);
      if(!info)throw Error('Voz no disponible');
      body.accent=info.acento||'latino';
      const lang=info.langs.includes(req.lang)?req.lang:info.langs[0];
      const ref=await get('files','voz-'+id+'-'+lang);
      if(!ref)throw Error('Falta el audio de referencia');
      body.wav=await new Promise((resolve,reject)=>{
        const reader=new FileReader();
        reader.onerror=()=>reject(reader.error);
        reader.onload=()=>resolve(reader.result.split(',')[1]);
        reader.readAsDataURL(ref);
      });
    }
    const start=performance.now();
    const response=await realFetch('/desktop/tts',{method:'POST',redirect:'error',credentials:'omit',
      headers:{'Content-Type':'application/json','X-Aedovox':'desktop'},body:JSON.stringify(body),signal:AbortSignal.timeout(600000)});
    if(!response.ok)throw Error('Chatterbox no está disponible. Revisá la instalación o elegí Pocket.');
    const data=await response.arrayBuffer();
    VOZ.backend='Chatterbox';
    VOZ.lastAudio=(data.byteLength-44)/48000;
    VOZ.lastSecs=(performance.now()-start)/1000;
    VOZ.speed.chatterbox=VOZ.lastAudio/VOZ.lastSecs;
    const headers={'Content-Type':'audio/wav'};
    const marks=response.headers.get('X-Marcas');
    if(marks)headers['X-Marcas']=marks;
    return new Response(data,{headers});
  }
  async function webChatterbox(req){
    const {generate}=await import('./src/chatterbox.js');
    const id=req.voice.startsWith('c:')?req.voice.slice(2):null;
    const meta=id?await get('voices',id):null;
    if(id&&!meta)throw Error('Falta la voz elegida.');
    const lang=meta&&!meta.langs.includes(req.lang)?meta.langs[0]:req.lang;
    const r=await generate([req.voice,lang,meta?.updated].join('|'),req,async()=>{
      if(id)return refAudio(await get('files','voz-'+id+'-'+lang));
      const res=await realFetch('/voces/aeda/aeda-'+lang+'.flac');
      const ctx=new OfflineAudioContext(1,1,24000);
      return (await ctx.decodeAudioData(await res.arrayBuffer())).getChannelData(0);
    });
    measure('chatterbox',r);
    VOZ.backend='Chatterbox';
    return speechResponse(r,req.text);
  }
  VOZ.personalEngine=personalEngine;
  async function tts(req) {
    if((req.voice==='cb:aeda'||(req.voice?.startsWith('c:')&&personalEngine()==='chatterbox')))
      return recentSpeech(req);
    if(req.voice?.startsWith('pi:'))return inLane('piper',req,()=>piperTTS(req));
    if (req.voice?.startsWith('pk:') || req.voice?.startsWith('c:')) return inLane('pocket', req, () => pocketTTS(req));
    return inLane('kokoro', req, () => kokoroTTS(req));
  }

  async function kokoroTTS(req) {
    const voice = VOICE_IDS.has(req.voice) ? req.voice : ({ en: 'af_heart', pt: 'pf_dora' }[req.lang] || 'ef_dora');
    const r = await call({ type: 'tts', text: req.text, latin:req.latin, voice, speed: Math.max(0.5, Math.min(2, req.speed || 1)), lang: req.lang });
    VOZ.backend = r.backend;
    measure('kokoro', r);
    return speechResponse(r,req.text);
  }

  /* ---------- Copia de seguridad: toda la biblioteca en un solo archivo .aedovox (también se aceptan los .vozalta de antes) ----------
     Formato: una línea "VOZALTA-COPIA 1", una línea con el índice (JSON) y después los archivos originales
     pegados uno tras otro (el índice dice cuánto mide cada uno). Así no hace falta tener todo en memoria. */
  const MAGIC = 'VOZALTA-COPIA 1';
  const say = (msg, ms = 4000) => {
    if (window.VOZ_TOAST) return window.VOZ_TOAST(msg, ms); // el de app.js: también se ve sobre una ventana abierta
    const t = document.getElementById('toast');
    if (!t) return;
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(say.timer);
    say.timer = setTimeout(() => { t.hidden = true; }, ms);
  };
  const keysOf = (s) => tx(s, 'readonly', (o) => o.getAllKeys());
  async function makeBackup() {
    const db = await open();
    const names = ['books','texts','notes','shelves','kv','voices','files'];
    const data = await new Promise((resolve,reject)=>{
      const tx=db.transaction(names,'readonly');
      const reads=names.map(k=>{
        const store=tx.objectStore(k);
        return [k,store.getAllKeys(),store.getAll()];
      });
      tx.onabort=()=>reject(tx.error);
      tx.oncomplete=()=>resolve(Object.fromEntries(reads.map(([s,keys,vals])=>[s,keys.result.map((k,i)=>[k,vals.result[i]])])));
    });
    const temp=new Set(data.books.filter(([,b])=>b.temp).map(([k])=>k));
    for(const s of ['books','notes','texts'])data[s]=data[s].filter(([k])=>!temp.has(k));
    const files=data.files.filter(([k])=>!temp.has(k));delete data.files;
    const index = { app: 'Aedovox', made: new Date().toISOString(), data, files: files.map(([k, b]) => [k, b.type || '', b.size]) };
    return new Blob([MAGIC + '\n', JSON.stringify(index) + '\n', ...files.map(([, b]) => b)], { type: 'application/octet-stream' });
  }

  window.avBackup=makeBackup;
  async function restoreBackup(file) {
    const head = new Uint8Array(await file.slice(0, 64 * 2 ** 20).arrayBuffer());
    const nl1 = head.indexOf(10);
    if (new TextDecoder().decode(head.subarray(0, nl1)) !== MAGIC) throw new Error('ese archivo no es una copia de Aedovox');
    let nl2 = head.indexOf(10, nl1 + 1);
    let indexBytes = head.subarray(nl1 + 1, nl2);
    if (nl2 < 0) { // índice muy grande: leerlo entero
      const rest = new Uint8Array(await file.slice(nl1 + 1).arrayBuffer());
      nl2 = nl1 + 1 + rest.indexOf(10);
      indexBytes = rest.subarray(0, nl2 - nl1 - 1);
    }
    const index = JSON.parse(new TextDecoder().decode(indexBytes));
    let at = nl2 + 1;
    const files = index.files.map(([k, type, size]) => { if(!Number.isSafeInteger(size)||size<0)throw Error('Tamaño inválido'); const b = file.slice(at, at + size, type); at += size; return [k, b]; });
    if (at !== file.size) throw new Error('la copia está incompleta');
    return window.vault.restore(await open(), index, files, STORES);
  }

  async function refreshBackupBtn() {
    const btn=document.getElementById('backup-btn');
    if(btn)btn.hidden=false;
  }
  window.VOZ_BACKUP = { refresh: () => refreshBackupBtn().catch(() => {}) };

  const fmtDate = (iso) => new Date(iso).toLocaleDateString(window.VOZ_I18N?.locale || 'es-AR', { day: 'numeric', month: 'long', year: 'numeric' });
  async function backupState() {
    const el = document.getElementById('backup-state');
    const n = (await keysOf('books')).length;
    const last = await get('kv', 'lastBackup');
    const days = last ? (Date.now() - new Date(last)) / 864e5 : Infinity;
    el.textContent = !n ? 'Todavía no hay libros para guardar.'
      : !last ? `Tenés ${n} ${n === 1 ? 'libro' : 'libros'} y nunca guardaste una copia.`
      : `Última copia: ${fmtDate(last)}. Tenés ${n} ${n === 1 ? 'libro' : 'libros'}.`;
    el.classList.toggle('warn', n > 0 && days > 14);
    document.getElementById('backup-save').disabled = !n && !(await keysOf('voices')).length;
  }

  document.addEventListener('DOMContentLoaded', () => {
    if (!document.getElementById('donate-dlg')) return; // revisar.html usa este archivo sin la app
    // Donaciones, código y cambio de idioma (config.js)
    const cfg = window.VOZ_CONFIG || {};
    const link = (sel, url) => document.querySelectorAll(sel).forEach((a) => {
      a.hidden = !url;
      if (url) { a.href = url; a.target = '_blank'; a.rel = 'noopener'; }
    });
    const wallets = (Array.isArray(cfg.cripto) ? cfg.cripto : []).filter((w) => w && w.direccion);
    link('.js-donate', cfg.donar);
    link('.js-cafecito', cfg.cafecito);
    document.querySelectorAll('.js-cripto').forEach((b) => { b.hidden = !wallets.length; });
    const ways = [cfg.donar, cfg.cafecito, wallets.length].filter(Boolean).length;
    const dlgD = document.getElementById('donate-dlg');
    const waysBox = document.getElementById('donate-ways');
    const cryptoBox = document.getElementById('crypto-box');
    const back = document.getElementById('donate-back');
    const titleD = document.getElementById('donate-title');
    const showCrypto = (on) => {
      waysBox.hidden = on; cryptoBox.hidden = !on; back.hidden = !on || ways === 1;
      titleD.textContent = on ? 'Donar con cripto' : 'Ayudá a mantener Aedovox gratuito';
    };
    window.VOZ_DONATE = { open: () => { if (!ways) return; showCrypto(false); dlgD.showModal(); }, ways };
    back.onclick = () => showCrypto(false);
    if (ways > 1) {
      // Varias formas: Donar (arriba) y Apoyar el proyecto (pie) abren la ventana para elegir.
      document.querySelectorAll('#donate-top, .site-foot .js-donate').forEach((a) => {
        a.removeAttribute('target');
        a.href = '#apoyar';
        a.onclick = (ev) => { ev.preventDefault(); showCrypto(false); dlgD.showModal(); };
      });
    }
    if (!ways) document.querySelectorAll('.site-foot .js-donate').forEach((a) => {
      a.hidden = false;
      a.onclick = (ev) => { ev.preventDefault(); say('Las donaciones abren muy pronto. ¡Gracias por querer ayudar!'); };
    });
    if (wallets.length) {
      const tabs = document.getElementById('crypto-tabs');
      const card = document.getElementById('crypto-card');
      const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };
      const show = (w) => {
        tabs.querySelectorAll('button').forEach((b, i) => b.setAttribute('aria-pressed', String(wallets[i] === w)));
        card.replaceChildren();
        if (w.qr) {
          const img = new Image();
          img.src = w.qr; img.alt = `Código QR de la billetera ${w.nombre || w.red}`; img.className = 'crypto-qr';
          card.append(img);
        }
        const warn = el('p', 'crypto-warn');
        warn.append('Al enviar, elegí la red ', el('b', '', w.red || w.nombre), '. Si usás otra red, la donación se pierde y no se puede recuperar.');
        if (w.acepta) card.append(el('p', 'crypto-accepts', w.acepta));
        const addr = el('code', 'crypto-addr', w.direccion);
        const copy = el('button', 'btn small', 'Copiar dirección');
        copy.type = 'button';
        copy.onclick = async () => {
          try { await navigator.clipboard.writeText(w.direccion); copy.textContent = '✓ Copiada'; } catch { copy.textContent = 'Seleccionala y copiala'; }
          setTimeout(() => { copy.textContent = 'Copiar dirección'; }, 2500);
        };
        card.append(addr, copy, warn);
      };
      for (const w of wallets) {
        const b = el('button', '', w.nombre || w.red);
        b.type = 'button';
        b.onclick = () => show(w);
        tabs.append(b);
      }
      tabs.hidden = wallets.length < 2;
      show(wallets[0]);
      document.querySelectorAll('.js-cripto').forEach((b) => {
        b.onclick = () => { showCrypto(true); if (!dlgD.open) dlgD.showModal(); };
      });
    }
    const code = document.querySelector('.js-code');
    if (code && cfg.codigo) { code.href = cfg.codigo; code.target = '_blank'; code.rel = 'noopener'; code.hidden = false; }
    document.querySelectorAll('[data-ui-lang]').forEach((b) => {
      const on = b.dataset.uiLang === (window.VOZ_I18N?.lang || 'es');
      if (on) b.setAttribute('aria-current', 'true');
      b.onclick = () => { if (!on) window.VOZ_I18N?.set(b.dataset.uiLang); };
    });

    const dlg = document.getElementById('backup-dlg');
    const input = document.getElementById('backup-file');
    const openBackup = async () => { await backupState(); dlg.showModal(); };
    document.getElementById('backup-btn').onclick = openBackup;
    document.getElementById('restore-link').onclick = openBackup;
    refreshBackupBtn().catch(() => {});
    document.getElementById('backup-save').onclick = async (ev) => {
      const btn = ev.currentTarget;
      btn.disabled = true;
      try {
        const blob = await window.vault.protect(await makeBackup());
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `Aedovox - copia ${new Date().toISOString().slice(0, 10)}.aedovox`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 60000);
        await put('kv', 'lastBackup', new Date().toISOString()); localStorage.setItem('av-save', Date.now());
        await backupState();
        say('Descarga iniciada. Verificá el archivo. Guardala en un lugar seguro.');
        window.umami?.track('copia-guardada');
      } catch (e) {
        say(`No pude guardar la copia: ${e.message}`, 8000);
      } finally { btn.disabled = false; }
    };
    document.getElementById('backup-restore').onclick = () => input.click();
    input.onchange = async () => {
      const f = input.files[0];
      input.value = '';
      if (!f) return;
      try {
        if(window.avReading?.())throw Error('Cerrá el libro abierto antes de restaurar.');
        const n = await restoreBackup(await window.vault.unlock(f));
        if(n===null)return;
        say(`Listo: ${n} ${n === 1 ? 'libro restaurado' : 'libros restaurados'}.`);
        setTimeout(() => location.reload(), 1200);
      } catch (e) {
        say(`No pude restaurar: ${e.message}`, 8000);
      }
    };
  });

  const realFetch = window.fetch.bind(window);

  /* ---------- Versión ---------- */
  // En el iPhone, Safari deja la página abierta en memoria días enteros y, si la cierra, la restaura con la copia vieja
  // sin preguntarle al servidor: un arreglo publicado no llegaba nunca. Al abrir y al volver a la pestaña se compara con
  // version.txt y, si hay una más nueva, se recarga sola. Nunca corta una lectura ni algo a medio hacer (VOZ_APP.idle).
  const VERSION = '2026-12-30 23:49'; // la pone _pruebas/sellar-version.py
  VOZ.version = VERSION;
  let checking = false;
  async function update(wait = 0) {
    if (checking || document.visibilityState !== 'visible') return;
    checking = true;
    try {
      const r = await realFetch('version.txt', { cache: 'no-store' });
      const latest = r.ok ? (await r.text()).split('\n')[0] : '';
      if (!/^\d{4}-\d\d-\d\d \d\d:\d\d$/.test(latest) || latest === VERSION) return;
      if (sessionStorage.getItem('va-version') === latest) return; // ya se recargó por esta versión: no insistir
      // Al volver de elegir un archivo o de copiar un texto, se espera a ver si estás por usarlo.
      if (wait) await new Promise((ok) => setTimeout(ok, wait));
      if (window.VOZ_APP && !window.VOZ_APP.idle()) return;
      window.VOZ_APP?.leaving();
      sessionStorage.setItem('va-version', latest);
      location.reload();
    } catch { /* sin conexión: se sigue con esta */ } finally { checking = false; }
  }
  update();
  document.addEventListener('visibilitychange', () => update(2500));
  window.addEventListener('pageshow', (e) => { if (e.persisted) update(2500); });
  document.addEventListener('DOMContentLoaded', () => {
    for (const el of document.querySelectorAll('.js-version')) el.textContent = VERSION;
  });

  // El teléfono usa esta misma biblioteca. Solo la ventana local atiende la cola.
  function phone(action,data={}){
    return realFetch('/desktop/phone/'+action,{method:'POST',headers:{'X-Aedovox':'desktop','Content-Type':'application/json'},body:JSON.stringify(data)});
  }
  async function answerPhone(job){
    const {id,path,method,body}=job;
    let value;
    try{
      if(path==='position'){
        const b=await get('books',body.id);
        if(!b)throw Error();
        const counts=b.counts||[],page=Math.max(0,body.page),s=Math.max(0,body.s);
        const progress=Math.min(1,(counts.slice(0,page).reduce((x,y)=>x+y,0)+s)/(b.total||counts.reduce((x,y)=>x+y,0)||1));
        await library('PATCH','books',body.id,JSON.stringify({pos:{page,s},progress,lastOpenedAt:Date.now(),playedAt:b.playedAt||Date.now()}));
        value={ok:true};
      }else{
        const r=await window.fetch(path,{method,body:method==='GET'?undefined:JSON.stringify(body)});
        if(!r.ok)throw Error();
        if(path==='/api/tts'){
          const bytes=new Uint8Array(await r.arrayBuffer());
          let raw='';
          for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384));
          value=btoa(raw);
        }else value=await r.json();
      }
      if(path==='position'||method==='PATCH'||method==='PUT')window.dispatchEvent(new Event('phone-update'));
      await phone('reply',{id,value});
    }catch{await phone('reply',{id,error:true})}
  }
  async function pollPhone(){
    let delay=0;
    try{
      const job=await (await phone('poll')).json();
      if(job.off)delay=3000;
      if(job.id)answerPhone(job).catch(()=>{});
    }catch{delay=5000}
    setTimeout(pollPhone,delay);
  }
  if(desktop)setTimeout(pollPhone,500);

  /* ---------- Pedidos a /api/… ---------- */
  window.fetch = async (input, init = {}) => {
    const url = new URL(typeof input === 'string' ? input : input.url, location.href);
    if (url.origin !== location.origin || !url.pathname.startsWith('/api/')) return realFetch(input, init);
    const method = (init.method || 'GET').toUpperCase();
    const path = url.pathname.slice(5);
    try {
      if(desktop&&path.startsWith('acceso/'))return phone(path.slice(7),init.body?await bodyJSON(init.body):{});
      const m = path.match(/^library\/([a-z]+)(?:\/([A-Za-z0-9-]+))?$/);
      if (m) return await library(method, m[1], m[2], init.body, init.headers?.['Content-Type']);
      if (path === 'voices') {
        return json({
          engine: 'kokoro', voices: [
          ...['es','en','pt'].map(lang=>({id:'cb:aeda',lang,name:'Aeda · Chatterbox'+(desktop?'':' · 1.56 GB'),engine:'chatterbox',group:'Chatterbox'})),
          ...POCKET_VOICES.map(v=>v.id==='pk:aeda'?{...v,name:'Aeda · Pocket'}:v),
          {id:'pi:ar',name:'Daniela · Argentina',lang:'es',engine:'piper',group:'Latinoamérica (Piper)'},
          ...KOKORO_VOICES], my_voices: await myVoices(),
          clone: { available: true, ready: true, error: null, status: 'Tus voces y sus grabaciones se guardan solo en este navegador: no se suben a ningún lado.' },
        });
      }
      const mv = path.match(/^my-voices(?:\/([A-Za-z0-9-]+))?(?:\/(sample|es|en))?$/);
      if (mv) return await voicesApi(method, mv[1], mv[2], init.body);
      if (path === 'tts' && method === 'POST') {
        const req = await bodyJSON(init.body);
        if (req.cached_only) return new Response(null, { status: 204 });
        return await tts(req);
      }
      if (path === 'disk') {
        const e = await navigator.storage?.estimate?.().catch(() => null);
        return json({ free: e ? e.quota - e.usage : 0, audio: 0 });
      }
      if (path.startsWith('clone/downloads')) return json({ downloads: [], offline: false });
      return json({ error: 'Esto no está disponible en la versión web.' }, 404);
    } catch (e) {
      if(e.message!=='obsoleta')console.warn('Aedovox (almacenamiento):', e);
      const full = e && (e.name === 'QuotaExceededError' || /quota|space|espacio/i.test(e.message || ''));
      return json({ error: e.message || String(e), kind: full ? 'full' : (e && e.name) || 'error' }, full ? 507 : 500);
    }
  };
})();
