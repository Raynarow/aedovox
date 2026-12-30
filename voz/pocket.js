import {loadBlood} from '../src/blood.js';
const blood=loadBlood();
/* Voces naturales Pocket TTS (Kyutai, CC BY 4.0) dentro del navegador, en un worker aparte de la página.
   Basado en el worker de KevinAHM/pocket-tts-web (Apache-2.0), reescrito para Aedovox: se pide una frase
   y vuelve su audio entero (Float32, 24 kHz). El modelo de cada idioma (~140 MB) se baja una sola vez.
   Mensajes:
     { id, type: 'tts', text, lang: 'es'|'en'|'pt', voice: 'alba' }                       voz incluida
     { id, type: 'tts', text, lang, voice: { key, ref?: Float32Array (24 kHz), emb?: { data, dims } } }   voz clonada
   → { id, type: 'audio', audio, sr, secs, emb? }   ·   { type: 'progress', got, total } mientras baja el modelo
   Una voz clonada se "escucha" una sola vez (emb): la página la guarda y después la manda ya lista.
   Para no agotar la memoria del celular, la muestra se procesa de a tramos cortos y el codificador
   se carga solo para eso y se libera enseguida. */
const CACHE = 'aedovox-pocket-v1';
const BASE = new URL('../modelo/pocket/', import.meta.url);
const ENCODER = 'mimi_encoder_int8.onnx';
// Español: el modelo que Kyutai volvió a entrenar en octubre de 2026, pasado a onnx por nosotros (_pruebas/actualizar-pocket.py).
// El de abril estiraba, repetía y susurraba palabras, sobre todo con voces grabadas en inglés (8-10 % de palabras mal → 3-4 %).
// Cada versión va en una carpeta propia: así una pestaña vieja nunca mezcla piezas de dos modelos.
const DIR = { es: 'es-2026-10', en: 'en', pt:'pt' };
// Voces incluidas. Las de inglés son las que Kyutai rehízo en septiembre de 2026 para el mismo modelo: terminan en una pausa y no
// en medio de una palabra. Con las de antes, Marius se quedaba mudo en palabras sueltas ("Yes.") y a veces había un soplido al empezar.
const VOICES = { es: 'voces', en: 'voces-2026-09' };
const FILES = {
  text: 'text_conditioner_int8.onnx', main: 'flow_lm_main_int8.onnx', flow: 'flow_lm_flow_int8.onnx', decoder: 'mimi_decoder_int8.onnx',
};
const fileURL = (l, n) => new URL(`${DIR[l]}/${n}`, BASE).href;
// Los valores del Pocket TTS oficial. Más temperatura o más pasos no mejoran la voz y hacen que se equivoque más.
const GAP_S = 0.25, TEMP = 0.3, FLOW_STEPS = 1;
// En castellano, a las frases de pocas palabras ("¡Hijo!", "Nada.") una coma antes les da aire: 12 % de palabras mal → 7 %.
const LEAD = { es: ', ', en: '' }, SHORT = 4;
const BLOCK = 12; // cuadros que se pasan a audio por vez (~1 s)
const REF_S = 15; // segundos de la muestra que se usan
const ENC_CHUNK = 12, ENC_CTX = 12; // tramos de ~1 s con 1 s de contexto: ~90 MB en vez de ~1 GB, mismo resultado

let ort, lang = null, meta, sess = {}, sp, bos;
const states = new Map(); // voz ya preparada para el idioma cargado
const post = (msg, transfer) => self.postMessage(msg, transfer || []);

async function fetchCached(cache, url, onProgress) {
  const hit = await cache.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const r = await fetch(url);
  if (!r.ok) throw new Error(`no se pudo bajar la voz (${r.status})`);
  const reader = r.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onProgress?.(got);
  }
  const data = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { data.set(p, o); o += p.length; }
  // Si el navegador no deja guardarlo (poco espacio, navegación privada), avisamos: si no, se volvería a bajar en silencio.
  await cache.put(url, new Response(data, { headers: { 'Content-Type': 'application/octet-stream' } }))
    .catch((e) => post({ type: 'cache-failed', error: e?.name || String(e) }));
  return data;
}

async function load(l, id) {
  if (lang === l) return;
  if (!ort) {
    ort = await import('../vendor/ort/ort.wasm.min.mjs');
    ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href;
    ort.env.wasm.numThreads = (await blood).threads(true);
  }
  await Promise.all(Object.values(sess).map((s) => s.release?.()));
  sess = {};
  lang = null;
  states.clear();
  meta = await (await fetch(fileURL(l, 'bundle.json'))).json();
  const cache = await caches.open(CACHE);
  // El codificador (~20 MB) sirve solo para clonar una voz: se baja recién la primera vez que clonás.
  const all = [...Object.values(FILES), meta.tokenizer_file, meta.bos_before_voice_file].filter(Boolean);
  const url = (n) => fileURL(l, n);
  // Modelos y voces de una versión anterior: ocupan ~150 MB y ya no se usan. Se borran antes de bajar lo nuevo, para hacerle lugar.
  for (const k of await cache.keys()) {
    if (!k.url.startsWith(BASE.href)) continue;
    const [d, sub, file] = k.url.slice(BASE.href.length).split('/'), l2 = Object.keys(DIR).find((x) => DIR[x] === d);
    if (!l2 || (file && sub !== VOICES[l2])) await cache.delete(k);
  }
  const missing = [];
  for (const n of all) if (!(await cache.match(url(n)))) missing.push(n);
  const total = missing.reduce((a, n) => a + (meta.sizes?.[n] || 0), 0);
  let done = 0, last = 0;
  const bytes = {};
  for (const n of all) {
    const b = await fetchCached(cache, url(n), (got) => {
      const now = performance.now();
      if (now - last > 250) { last = now; post({ id, type: 'progress', got: done + got, total }); }
    });
    if (missing.includes(n)) done += b.length;
    bytes[n] = b;
  }
  if (missing.length) post({ id, type: 'phase', phase: 'prepare' });
  const opts = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
  for (const [k, n] of Object.entries(FILES)) sess[k] = await ort.InferenceSession.create(bytes[n], opts);
  const { SentencePieceProcessor } = await import('./sentencepiece.js');
  sp = new SentencePieceProcessor();
  let bin = '';
  const tk = bytes[meta.tokenizer_file];
  for (let i = 0; i < tk.length; i += 0x8000) bin += String.fromCharCode(...tk.subarray(i, i + 0x8000));
  await sp.loadFromB64StringModel(btoa(bin));
  bos = meta.insert_bos_before_voice && meta.bos_before_voice_file ? parseNpy(bytes[meta.bos_before_voice_file]) : null;
  lang = l;
  if (missing.length) post({ id, type: 'ready' }); // se cierra el aviso de descarga
}

function parseNpy(u8) {
  const v = new DataView(u8.buffer, u8.byteOffset);
  const major = v.getUint8(6);
  const hlen = major === 1 ? v.getUint16(8, true) : v.getUint32(8, true);
  const off = major === 1 ? 10 : 12;
  const head = new TextDecoder().decode(u8.subarray(off, off + hlen));
  const shape = head.match(/\(\s*([0-9,\s]+)\)/)[1].split(',').map((x) => x.trim()).filter(Boolean).map(Number);
  return { data: new Float32Array(u8.slice(off + hlen).buffer), shape };
}

/* ---------- Estado del modelo ---------- */
const T = (type, data, dims) => new ort.Tensor(type, data, dims);
function filled(e) {
  const n = e.shape.reduce((a, b) => a * b, 1);
  if (e.dtype === 'int64') return new BigInt64Array(n);
  if (e.dtype === 'bool') return new Uint8Array(n);
  const f = new Float32Array(n);
  if (e.fill === 'nan') f.fill(NaN); else if (e.fill === 'ones') f.fill(1);
  return f;
}
function initState(manifest) {
  const st = {};
  for (const e of manifest) st[e.input_name] = T(e.dtype, filled(e), e.shape);
  return st;
}
function updateState(st, out, manifest) {
  for (const e of manifest) st[e.input_name] = out[e.output_name];
}

// Copia un tensor más chico dentro de otro del mismo rango (la memoria de la voz ocupa solo el comienzo).
function copyInto(src, shape, dst, target) {
  if (shape.length !== target.length) { if (src.length === dst.length) dst.set(src); return; }
  let k = shape.length;
  while (k > 0 && shape[k - 1] === target[k - 1]) k--;
  if (k === 0) { dst.set(src.subarray(0, dst.length)); return; }
  const lim = shape.slice(0, k).map((d, i) => Math.min(d, target[i]));
  if (lim.some((d) => d === 0)) return;
  const block = shape.slice(k).reduce((a, b) => a * b, 1);
  const strides = (sh) => sh.map((_, i) => sh.slice(i + 1).reduce((a, b) => a * b, 1));
  const ss = strides(shape), ts = strides(target), idx = new Array(k).fill(0);
  for (;;) {
    let so = 0, to = 0;
    for (let i = 0; i < k; i++) { so += idx[i] * ss[i]; to += idx[i] * ts[i]; }
    dst.set(src.subarray(so, so + block), to);
    let i = k - 1;
    while (i >= 0 && ++idx[i] >= lim[i]) idx[i--] = 0;
    if (i < 0) break;
  }
}

// Las voces incluidas vienen ya preparadas (memoria del modelo en float16, una por archivo).
let H2F = null;
function half(u16) {
  if (!H2F) {
    H2F = new Float32Array(65536);
    for (let h = 0; h < 65536; h++) {
      const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023;
      H2F[h] = e === 0 ? s * 2 ** -14 * (m / 1024) : e === 31 ? (m ? NaN : s * Infinity) : s * 2 ** (e - 15) * (1 + m / 1024);
    }
  }
  const out = new Float32Array(u16.length);
  for (let i = 0; i < u16.length; i++) out[i] = H2F[u16[i]];
  return out;
}
function parseVoice(u8) {
  const buf = u8.buffer, v = new DataView(buf), dec = new TextDecoder();
  if (dec.decode(u8.subarray(0, 5)) !== 'PTVB1') throw new Error('archivo de voz inválido');
  let o = 9;
  const nl = v.getUint16(o, true); o += 2 + nl;
  const count = v.getUint16(o, true); o += 2;
  const out = {};
  for (let t = 0; t < count; t++) {
    const kl = v.getUint16(o, true); o += 2;
    const key = dec.decode(u8.subarray(o, o + kl)); o += kl;
    const code = v.getUint8(o), rank = v.getUint8(o + 1); o += 2;
    const shape = [];
    for (let i = 0; i < rank; i++) { shape.push(v.getUint32(o, true)); o += 4; }
    const len = v.getUint32(o, true); o += 4;
    const raw = buf.slice(o, o + len); o += len;
    const data = code === 0 ? new Float32Array(raw) : code === 1 ? new BigInt64Array(raw) : code === 3 ? half(new Uint16Array(raw)) : new Uint8Array(raw);
    const slash = key.indexOf('/');
    (out[key.slice(0, slash)] ??= {})[key.slice(slash + 1)] = { data, shape };
  }
  return out;
}
function stateFromRecord(rec) {
  const st = initState(meta.flow_lm_state_manifest);
  for (const e of meta.flow_lm_state_manifest) {
    const m = rec[e.module] || {};
    const src = m[e.key] || (e.key === 'step' ? m.offset : null);
    if (src) copyInto(src.data, src.shape, st[e.input_name].data, e.shape);
  }
  return st;
}

/* ---------- Volumen parejo ---------- */
// Lleva la voz hacia un nivel (RMS) con una ganancia que cambia despacio. force 1 = del todo; min/max = topes de la ganancia.
function level(x, { target = 0.1, force = 1, min = 0.4, max = 5 } = {}) {
  const w = 1200, n = Math.ceil(x.length / w), H = 8; // ventanas de 50 ms, promedio de ±0,4 s
  const e = new Float32Array(n);
  for (let k = 0; k < n; k++) {
    const end = Math.min(x.length, (k + 1) * w);
    let s = 0;
    for (let j = k * w; j < end; j++) s += x[j] * x[j];
    e[k] = Math.sqrt(s / (end - k * w));
  }
  const top = e.slice().sort()[Math.floor(n * 0.9)] || 0;
  if (top < 0.002) return x; // silencio
  const g = new Float32Array(n).fill(1);
  for (let k = 0; k < n; k++) {
    let s = 0, c = 0;
    for (let j = Math.max(0, k - H); j <= Math.min(n - 1, k + H); j++) if (e[j] > top * 0.06) { s += e[j] * e[j]; c++; }
    if (c) g[k] = Math.min(max, Math.max(min, (target / Math.sqrt(s / c)) ** force));
  }
  const y = new Float32Array(x.length);
  for (let i = 0; i < x.length; i++) {
    const p = Math.max(0, i / w - 0.5), k = Math.min(n - 1, Math.floor(p)), k2 = Math.min(n - 1, k + 1), f = p - k;
    const v = x[i] * (g[k] * (1 - f) + g[k2] * f), a = Math.abs(v);
    y[i] = a <= 0.8 ? v : Math.sign(v) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); // sin saturar
  }
  return y;
}

/* ---------- Muestra ---------- */
// Volumen parejo y hasta REF_S segundos, cortando en una pausa. Termina siempre en 80 ms de silencio, como las muestras con
// las que se entrenó el modelo: si termina en medio de una palabra, la primera frase arranca mal; con mucho silencio, tarda.
function prepareRef(ref) {
  const x = level(ref), F = 480; // cuadros de 20 ms
  let n = Math.floor(x.length / F);
  const rms = Array.from({ length: n }, (_, k) => {
    let s = 0;
    for (let i = k * F; i < (k + 1) * F; i++) s += x[i] * x[i];
    return Math.sqrt(s / F);
  });
  const max = Math.floor(REF_S * 24000 / F);
  if (n > max) {
    let low = Infinity;
    for (let k = Math.floor(max * 0.6); k < max - 2; k++) {
      const e = rms[k - 2] + rms[k - 1] + rms[k] + rms[k + 1] + rms[k + 2];
      if (e < low) { low = e; n = k + 1; }
    }
  }
  const loud = Math.max(...rms.slice(0, n)) * 10 ** (-35 / 20);
  while (n > 1 && rms[n - 1] <= loud) n--;
  const from = (n * F) % 1920; // el codificador lee de a 1920: lo que sobra se saca del comienzo, no del silencio final
  const out = new Float32Array(n * F - from + 1920); // + 80 ms de silencio
  out.set(x.subarray(from, n * F));
  for (let i = 0; i < F; i++) out[out.length - 1921 - i] *= i / F;
  return out;
}

// Voz clonada: la muestra pasa por el codificador de a tramos cortos (memoria acotada).
async function encode(ref) {
  const cache = await caches.open(CACHE);
  let last = 0;
  const total = meta.sizes?.[ENCODER] || 0;
  const encBytes = await fetchCached(cache, fileURL(lang, ENCODER), (got) => {
    const now = performance.now();
    if (now - last > 250) { last = now; post({ type: 'progress', got, total, part: 'clon' }); }
  });
  const enc = await ort.InferenceSession.create(encBytes,
    { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  try {
    const F = meta.samples_per_frame;
    const total = Math.floor(ref.length / F);
    const parts = [];
    let D = 0, frames = 0;
    for (let start = 0; start < total; start += ENC_CHUNK) {
      const from = Math.max(0, start - ENC_CTX), to = Math.min(total, start + ENC_CHUNK);
      const x = ref.slice(from * F, to * F);
      const out = (await enc.run({ audio: T('float32', x, [1, 1, x.length]) }))[enc.outputNames[0]];
      const dims = out.dims;
      D = dims[dims.length - 1];
      const n = dims[dims.length - 2];
      const skip = Math.min(n, start - from), take = Math.min(n - skip, to - start);
      parts.push(new Float32Array(out.data.subarray(skip * D, (skip + take) * D)));
      frames += take;
    }
    const data = new Float32Array(frames * D);
    let o = 0;
    for (const p of parts) { data.set(p, o); o += p.length; }
    return { data, dims: [1, frames, D] };
  } finally {
    await enc.release?.();
  }
}

// La voz (ya codificada) se "presenta" al modelo una vez.
async function stateFromEmb(emb) {
  let dims = emb.dims.slice();
  let data = emb.data;
  if (bos) {
    const joined = new Float32Array(bos.data.length + data.length);
    joined.set(bos.data, 0);
    joined.set(data, bos.data.length);
    data = joined;
    dims = [1, dims[1] + bos.shape[1], dims[2]];
  }
  const st = initState(meta.flow_lm_state_manifest);
  const r = await sess.main.run({ sequence: T('float32', new Float32Array(0), [1, 0, meta.latent_dim]), text_embeddings: T('float32', data, dims), ...st });
  updateState(st, r, meta.flow_lm_state_manifest);
  return st;
}

let fresh = null; // voz recién codificada: vuelve a la página para que la guarde
async function voiceState(voice) {
  const key = typeof voice === 'string' ? voice : `c:${voice.key}`;
  if (states.has(key)) return states.get(key);
  let st;
  if (voice === 'aeda') {
    const cache=await caches.open(CACHE);
    const bytes=await fetchCached(cache,fileURL(lang,'aeda.bin'));
    if(!bytes.length||bytes.length%4096)throw Error('Perfil de voz incompleto');
    const data=new Float32Array(bytes.buffer,bytes.byteOffset,bytes.length/4);
    st=await stateFromEmb({data,dims:[1,data.length/1024,1024]});
  } else if (typeof voice === 'string') {
    if (!meta.predefined_voices.includes(voice)) throw new Error(`no encontré la voz ${voice}`);
    const cache = await caches.open(CACHE);
    st = stateFromRecord(parseVoice(await fetchCached(cache, fileURL(lang, `${VOICES[lang]}/${voice}.bin`))));
  } else {
    let emb = voice.emb;
    if (!emb) {
      if (!voice.ref) throw new Error('falta la muestra de la voz');
      emb = await encode(prepareRef(voice.ref));
      fresh = emb;
    }
    st = await stateFromEmb(emb);
  }
  states.set(key, st);
  if (states.size > 8) states.delete(states.keys().next().value);
  return st;
}

/* ---------- Texto ---------- */
// Signos que el modelo no conoce (rayas, comillas, paréntesis, dos puntos…): lo desvían. Van como pausas o se quitan.
function clean(t) {
  const es = lang === 'es';
  // El español no conoce "¿" ni las mayúsculas con tilde: con "Ítaca" o "Él" se enredaba; con "ítaca" y "él" no.
  if (es) t = t.replace(/¿/g, '').replace(/[A-ZÁÉÍÓÚÜÑ]*[ÁÉÍÓÚÜÑ][A-ZÁÉÍÓÚÜÑ]*/g, (w) => w.toLowerCase());
  return t.replace(/[’‘]/g, "'").replace(/[«»“”„"‹›¡*_#|~^<>{}[\]\\]/g, '')
    .replace(/(\d)\s*%/g, es ? '$1 por ciento' : lang==='pt'?'$1 por cento':'$1 percent').replace(/\s*&\s*/g, es ? ' y ' : lang==='pt'?' e ':' and ')
    .replace(/(\d):(?=\d)/g, '$1 ').replace(/(\d)\s*[-–]\s*(?=\d)/g, lang!=='en' ? '$1 a ' : '$1 to ').replace(/(?:…|\.{2,})(?=\s*[a-zà-ÿ])/g, ',').replace(/…|\.{2,}/g, '.')
    .replace(/[;:—–()]|\s-+\s/g, ', ').replace(/[-/]/g, ' ')
    .replace(/\s+/g, ' ').replace(/ (?=[,.!?])/g, '').replace(/,[\s,]*(?=[,.!?])/g, '').replace(/([.!?]),/g, '$1').replace(/^[\s,.]+/, '').replace(/,\s*$/, '.').trim();
}
function prepare(text) {
  let t = clean(text);
  if (meta.remove_semicolons) t = t.replace(/;/g, ',');
  const words = t.split(' ').filter(Boolean).length;
  // Cuántos cuadros (80 ms) dejar después de que el modelo avisa que terminó: con menos se come el final de la palabra.
  const after = meta.model_recommended_frames_after_eos ?? (words <= 4 ? 5 : 3);
  if (t && (lang === 'es' ? /[a-z]/ : /[^A-ZÀ-Þ]/).test(t[0])) t = t[0].toUpperCase() + t.slice(1);
  if (t && /[0-9A-Za-zÀ-ÿ]/.test(t[t.length - 1])) t += '.';
  if (meta.pad_with_spaces_for_short_inputs && words < 5) t = '        ' + t;
  return { text: t, after };
}
// Tramos de hasta max_token_per_chunk: se juntan oraciones mientras entren, y una oración larga se parte.
function chunks(text) {
  const max = meta.max_token_per_chunk || 50;
  const out = [];
  let cur = '';
  for (const sentence of (text.match(/[^.!?]+[.!?]+|[^.!?]+$/g) || []).map((x) => x.trim()).filter(Boolean)) {
    const ids = sp.encodeIds(sentence);
    if (ids.length > max) {
      if (cur) { out.push(cur); cur = ''; }
      // Oración larga: se corta en comas y, si no alcanza, entre palabras. Nunca al medio de una palabra.
      const fits = (x) => sp.encodeIds(x).length <= max;
      let line = '';
      for (const clause of sentence.match(/[^,]+,?\s*/g).flatMap((c) => (fits(c) ? [c] : c.match(/\S+\s*/g)))) {
        if (line && !fits(line + clause)) { out.push(line.trim()); line = ''; }
        line += clause;
      }
      if (line.trim()) out.push(line.trim());
    } else if (!cur) cur = sentence;
    else if (sp.encodeIds(`${cur} ${sentence}`).length > max) { out.push(cur); cur = sentence; }
    else cur = `${cur} ${sentence}`;
  }
  if (cur) out.push(cur);
  return out;
}

/* ---------- Síntesis ---------- */
// Con qué fuerza salió un tramo: db = volumen de lo hablado; voz = cuánto vibra (1 plena, menos de 0,5 un susurro).
function strength(x) {
  const n = Math.floor(x.length / 2), W = 480, y = new Float32Array(n); // a 12 kHz alcanza
  for (let i = 0; i < n; i++) y[i] = (x[2 * i] + x[2 * i + 1]) / 2;
  const at = [], en = [];
  for (let i = 0; i + W + 171 <= n; i += W) {
    let e = 0;
    for (let j = i; j < i + W; j++) e += y[j] * y[j];
    at.push(i); en.push(e);
  }
  const top = Math.max(0, ...en);
  let sum = 0, all = 0, count = 0;
  for (let k = 0; k < at.length; k++) {
    if (en[k] <= top * 0.005) continue;
    const i = at[k];
    let best = 0, e2 = 0;
    for (let j = i + 30; j < i + 30 + W; j++) e2 += y[j] * y[j];
    for (let lag = 30; lag <= 171; lag++) { // 70 a 400 Hz
      let c = 0;
      for (let j = i; j < i + W; j++) c += y[j] * y[j + lag];
      best = Math.max(best, c / Math.sqrt(en[k] * e2 + 1e-12));
      e2 += y[i + lag + W] ** 2 - y[i + lag] ** 2;
    }
    sum += Math.min(1, best); all += en[k]; count++;
  }
  return count ? { db: 10 * Math.log10(all / count / W + 1e-12), voz: sum / count } : { db: -99, voz: 0 };
}
const score = (s) => Math.min(s.db, -24) / 2 + s.voz * 10;
const usual = new Map(); // por voz: cómo suenan sus últimos tramos (hay voces que de por sí son suaves)
function weak(key, s) {
  const h = usual.get(key) || [];
  const mid = (k) => h.map((x) => x[k]).sort((a, b) => a - b)[h.length >> 1];
  const own = h.length >= 4;
  return s.db < Math.min(-27, own ? mid('db') - 5 : 0) || s.voz < Math.min(0.48, own ? mid('voz') * 0.8 : 1);
}

// Una frase muy corta ("¡Ah!", "Así dijo.") a veces sale sin fuerza o en un susurro: se vuelve a decir y queda la mejor.
// Con tope de tiempo, para que un teléfono lento no se quede sin audio por insistir.
const TRIES = 4, RETRY_MS = 2000;
async function generate({ text, voice }) {
  const base = await voiceState(voice), key = `${lang}:${typeof voice === 'string' ? voice : voice.key}`;
  const { text: prepared, after } = prepare(text);
  const pcm = [];
  const parts = prepared ? chunks(prepared) : [];
  for (let c = 0; c < parts.length; c++) {
    let best = null;
    const t0 = performance.now(), lead = parts[c].split(' ').length <= SHORT ? LEAD[lang] : '';
    for (let t = 0; t < TRIES; t++) {
      const r = await piece((t % 2 ? '' : lead) + parts[c], base, after);
      const s = r.ended ? strength(r.audio) : { db: -60, voz: 0 }; // nunca avisó que terminó: divagó
      if (!best || score(s) > score(best.s)) best = { audio: r.audio, s };
      if (!weak(key, s) || performance.now() - t0 > RETRY_MS) break;
    }
    if (best.audio.length > 2 * meta.sample_rate && best.s.voz) usual.set(key, [...(usual.get(key) || []), best.s].slice(-15));
    if (best.s.db < -24) { // salió con voz pero bajita: se sube entera
      const g = Math.min(4, 10 ** ((-21 - best.s.db) / 20));
      for (let i = 0; i < best.audio.length; i++) best.audio[i] = Math.max(-0.95, Math.min(0.95, best.audio[i] * g));
    }
    pcm.push(best.audio);
    if (c < parts.length - 1) pcm.push(new Float32Array(Math.floor(GAP_S * meta.sample_rate)));
  }
  return join(pcm);
}
function join(pcm) {
  const audio = new Float32Array(pcm.reduce((a, p) => a + p.length, 0));
  let o = 0;
  for (const p of pcm) { audio.set(p, o); o += p.length; }
  return audio;
}

// Un tramo. Arranca siempre de la voz limpia: los errores no se acumulan.
async function piece(text, base, after) {
  const D = meta.latent_dim, C = meta.conditioning_dim, sd = Math.sqrt(TEMP);
  const empty = T('float32', new Float32Array(0), [1, 0, D]);
  const noText = T('float32', new Float32Array(0), [1, 0, C]);
  const st = { ...base }, pcm = [];
  let mimi = initState(meta.mimi_state_manifest), first = true, frames = [];
  const decode = async () => {
    const x = new Float32Array(frames.length * D);
    frames.forEach((f, i) => x.set(f, i * D));
    const r = await sess.decoder.run({ latent: T('float32', x, [1, frames.length, D]), ...mimi });
    updateState(mimi, r, meta.mimi_state_manifest);
    const audio = new Float32Array(r[sess.decoder.outputNames[0]].data);
    if (first) for (let i = 0; i < 120; i++) audio[i] *= i / 120; // 5 ms, para que no arranque con un chasquido
    first = false;
    frames = [];
    pcm.push(audio);
  };
  const ids = sp.encodeIds(text);
  let emb = (await sess.text.run({ token_ids: T('int64', BigInt64Array.from(ids, BigInt), [1, ids.length]) }))[sess.text.outputNames[0]];
  if (emb.dims.length === 2) emb = T('float32', new Float32Array(emb.data), [1, ...emb.dims]);
  updateState(st, await sess.main.run({ sequence: empty, text_embeddings: emb, ...st }), meta.flow_lm_state_manifest);
  let latent = T('float32', new Float32Array(D).fill(NaN), [1, 1, D]), eos = null;
  const limit = Math.ceil((ids.length / 3 + 2) * meta.frame_rate); // por si nunca avisa que terminó
  for (let n = 0; n < limit; n++) {
    const r = await sess.main.run({ sequence: latent, text_embeddings: noText, ...st });
    updateState(st, r, meta.flow_lm_state_manifest);
    if (eos == null && n >= 6 && r.eos_logit.data[0] > -4) eos = n; // antes de medio segundo es falsa alarma
    if (eos != null && n >= eos + after) break;
    const x = new Float32Array(D);
    for (let i = 0; i < D; i++) x[i] = Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random()) * sd;
    for (let q = 0; q < FLOW_STEPS; q++) {
      const flow = await sess.flow.run({ c: r.conditioning, s: T('float32', new Float32Array([q / FLOW_STEPS]), [1, 1]), t: T('float32', new Float32Array([(q + 1) / FLOW_STEPS]), [1, 1]), x: T('float32', x.slice(), [1, D]) });
      const dir = flow.flow_dir.data;
      for (let i = 0; i < D; i++) x[i] += dir[i] / FLOW_STEPS;
    }
    latent = T('float32', x, [1, 1, D]);
    frames.push(x);
    if (frames.length === BLOCK) await decode();
  }
  if (frames.length) await decode();
  return { audio: join(pcm), ended: eos != null };
}

async function tts(req) {
  await voiceState(req.voice); // escuchar la muestra no cuenta como velocidad de lectura
  const t0 = performance.now();
  const audio = await generate(req), secs = (performance.now() - t0) / 1000;
  // Lo que quede desparejo se empareja al final (nunca se baja nada).
  return { audio: level(audio, { force: 0.7, min: 1, max: 2.5 }), secs };
}

function crc(...arrays) { // FNV-1a
  let h = 0x811c9dc5;
  for (const a of arrays) for (const b of new Uint8Array(a.buffer, a.byteOffset, a.byteLength)) h = Math.imul(h ^ b, 0x01000193);
  return (h >>> 0).toString(16).padStart(8, '0');
}

// Una síntesis a la vez, en orden (el modelo no se puede usar en paralelo).
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  const { id } = data;
  queue = queue.then(async () => {
    try {
      await load(['en','pt'].includes(data.lang)?data.lang:'es', id);
      if (data.type === 'load') { post({ id, type: 'loaded' }); return; }
      // revisar.html: huella de lo que este equipo calcula al escuchar una muestra fija. Tiene que dar igual en todos.
      if (data.type === 'check') {
        const emb = await encode(data.ref), st = await stateFromEmb(emb);
        post({ id, type: 'check', sample: crc(emb.data), voice: crc(...meta.flow_lm_state_manifest.map((e) => st[e.input_name].data)) });
        return;
      }
      fresh = null;
      const r = await tts(data);
      post({ id, type: 'audio', audio: r.audio, secs: r.secs, sr: meta.sample_rate, emb: fresh, lang }, [r.audio.buffer]);
    } catch (e) {
      post({ id, type: 'error', error: e.message || String(e) });
    }
  });
};
