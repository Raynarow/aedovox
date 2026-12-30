import {loadBlood} from '../src/blood.js';
const blood=loadBlood();
/* Motor de voz natural (Kokoro) dentro del navegador. Corre en un "worker", aparte de la página,
   así leer no traba la pantalla. El modelo (~90 MB) se baja una sola vez y queda guardado.
   Mensajes: { id, type: 'load' } y { id, type: 'tts', text, voice, speed, lang } → audio (Float32, 24 kHz). */
import { phonemizeEs, spokenWordCounts } from '../fonemas-es.js';
import { phonemizePt, spokenWordCountsPt } from '../fonemas-pt.js';
import { phonemizeEn } from './fonemas-en.js';

const MODEL_URL = new URL('../modelo/kokoro-v1.0.int8.onnx', import.meta.url).href;
const CACHE = 'voz-alta-modelo-v1';
const SR = 24000;
const MAX_TOKENS = 500;

let ready = null; // promesa de carga
let ort, sess, vocab, backend = 'wasm', timed = false;
const voices = new Map();

const post = (msg, transfer) => self.postMessage(msg, transfer || []);

async function fetchCached(url, onProgress) {
  const cache = await caches.open(CACHE);
  const hit = await cache.match(url);
  if (hit) return new Uint8Array(await hit.arrayBuffer());
  const r = await fetch(url);
  if (!r.ok) throw new Error(`no se pudo bajar el modelo (${r.status})`);
  const total = +r.headers.get('Content-Length') || 0;
  const reader = r.body.getReader();
  const parts = [];
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    got += value.length;
    onProgress?.(got, total);
  }
  const data = new Uint8Array(got);
  let o = 0;
  for (const p of parts) { data.set(p, o); o += p.length; }
  await cache.put(url, new Response(data, { headers: { 'Content-Type': 'application/octet-stream' } }))
    .catch((e) => post({ type: 'cache-failed', error: e?.name || String(e) }));
  return data;
}

/* Modelo con la duración de cada sonido a la vista (igual que en la Mac, marcas.py): se agrega en memoria
   una salida "duration" (un nodo Identity sobre la duración que el modelo ya calcula). */
const enc = new TextEncoder();
function varint(n) {
  const out = [];
  while (n > 127) { out.push((n % 128) | 128); n = Math.floor(n / 128); }
  out.push(n);
  return out;
}
function readVarint(d, i) {
  let n = 0, mul = 1, b;
  do { b = d[i++]; n += (b & 127) * mul; mul *= 128; } while (b & 128);
  return [n, i];
}
const field = (num, bytes) => {
  const v = typeof bytes === 'string' ? [...enc.encode(bytes)] : bytes;
  return [...varint(num * 8 + 2), ...varint(v.length), ...v];
};
function timedModel(data, tensor = '/encoder/Clip_output_0') {
  const node = [...field(1, tensor), ...field(2, 'duration'), ...field(3, 'duration_out'), ...field(4, 'Identity')];
  const vinfo = [...field(1, 'duration'), ...field(2, field(1, [8, 1]))]; // tensor float
  const extra = new Uint8Array([...field(1, node), ...field(12, vinfo)]);
  let i = 0;
  while (i < data.length) {
    const [tag, j0] = readVarint(data, i);
    const num = Math.floor(tag / 8), wt = tag & 7;
    let j = j0, k;
    if (wt === 0) k = readVarint(data, j)[1];
    else if (wt === 1) k = j + 8;
    else if (wt === 5) k = j + 4;
    else if (wt === 2) {
      let len;
      [len, j] = readVarint(data, j);
      k = j + len;
      if (num === 7) { // el grafo
        const head = new Uint8Array([...varint(7 * 8 + 2), ...varint(len + extra.length)]);
        const out = new Uint8Array(data.length + head.length - (j - i) + extra.length);
        out.set(data.subarray(0, i), 0);
        out.set(head, i);
        out.set(data.subarray(j, k), i + head.length);
        out.set(extra, i + head.length + len);
        out.set(data.subarray(k), i + head.length + len + extra.length);
        return out;
      }
    } else throw new Error('formato inesperado');
    i = k;
  }
  throw new Error('sin grafo');
}

async function load(id, prefer) {
  const t0 = performance.now();
  // Con varios hilos (página aislada) el procesador rinde igual que la placa de video y es más predecible;
  // sin hilos, la placa de video es la única forma de llegar a tiempo.
  prefer ||= self.crossOriginIsolated ? 'wasm' : 'webgpu';
  const gpu = prefer === 'webgpu' && !!self.navigator?.gpu && (await self.navigator.gpu.requestAdapter().catch(() => null));
  ort = await import(gpu ? '../vendor/ort/ort.webgpu.min.mjs' : '../vendor/ort/ort.wasm.min.mjs');
  ort.env.wasm.wasmPaths = new URL('../vendor/ort/', import.meta.url).href;
  ort.env.wasm.numThreads = (await blood).threads(false);
  vocab = await (await fetch(new URL('vocab.json', import.meta.url))).json();
  let last = 0;
  const model = await fetchCached(MODEL_URL, (got, total) => {
    const now = performance.now();
    if (now - last > 250) { last = now; post({ id, type: 'progress', got, total }); }
  });
  if (last) post({ id, type: 'phase', phase: 'prepare' }); // hubo descarga: ahora se arma el modelo
  const tries = gpu ? ['webgpu', 'wasm'] : ['wasm'];
  let patched = null;
  try { patched = timedModel(model); } catch { /* sin tiempos por palabra */ }
  for (const ep of tries) {
    try {
      try {
        if (!patched) throw new Error('sin tiempos');
        sess = await ort.InferenceSession.create(patched, { executionProviders: [ep] });
        timed = sess.outputNames.includes('duration');
      } catch {
        sess = await ort.InferenceSession.create(model, { executionProviders: [ep] });
        timed = false;
      }
      backend = ep;
      break;
    } catch (e) {
      if (ep === tries[tries.length - 1]) throw e;
    }
  }
  if (last) post({ id, type: 'ready' }); // se cierra el aviso de descarga
  return { backend, threads: ort.env.wasm.numThreads, secs: (performance.now() - t0) / 1000 };
}

async function voiceStyle(name) {
  if (!voices.has(name)) {
    const r = await fetch(new URL(`../voces/${name}.bin`, import.meta.url));
    if (!r.ok) throw new Error(`no encontré la voz ${name}`);
    voices.set(name, new Float32Array(await r.arrayBuffer()));
  }
  return voices.get(name);
}


const tokenize = (ph) => [...ph].map((c) => vocab[c]).filter((x) => x != null);
const PUNCT = /^[\p{P}\p{S}]$/u;

// Cuándo empieza cada palabra hablada (en segundos), según la duración de cada sonido que informa el modelo.
// Junta también cuántos sonidos van hasta ahí, para repartir cuando las palabras escritas no coinciden.
function phonemeWords(known, duration, samples, offset, acc) {
  const frames = [0];
  for (const d of duration) frames.push(frames[frames.length - 1] + Number(d));
  const scale = samples / frames[frames.length - 1];
  const at = (k) => (offset + Math.round(frames[k] * scale)) / SR;
  let fresh = true;
  for (let i = 0; i < known.length; i++) {
    const c = known[i];
    if (c === ' ') { fresh = true; continue; }
    if (PUNCT.test(c)) continue;
    if (fresh) { acc.starts.push(at(i + 1)); acc.pos.push(acc.sounds); fresh = false; }
    acc.sounds++;
    acc.end = at(i + 2);
  }
}

// De las palabras habladas a las escritas. Si coinciden una a una (un número escrito son varias habladas), exacto;
// si no (el inglés a veces junta "there was"), se reparte según cuántas letras van hasta cada palabra.
function wordMarks(text, acc, kind) {
  const words = text.split(/\s+/).filter(Boolean);
  if (!words.length || !acc.starts.length) return null;
  const counts = kind === 'es' ? spokenWordCounts(text) : kind === 'pt' ? spokenWordCountsPt(text) : words.map((w) => (/[\p{L}\p{N}]/u.test(w) ? 1 : 0));
  const marks = new Array(words.length).fill(null);
  if (counts.reduce((a, n) => a + n, 0) === acc.starts.length) {
    let k = 0;
    words.forEach((w, i) => { if (counts[i]) { marks[i] = acc.starts[k]; k += counts[i]; } });
  } else {
    const xs = [...acc.pos.map((p) => p / acc.sounds), 1], ts = [...acc.starts, acc.end];
    const letters = words.map((w) => (w.match(/[\p{L}\p{N}]/gu) || []).length);
    const total = letters.reduce((a, n) => a + n, 0) || 1;
    let before = 0;
    words.forEach((w, i) => {
      if (letters[i]) {
        const x = before / total;
        let k = 0;
        while (k < xs.length - 2 && xs[k + 1] <= x) k++;
        const f = xs[k + 1] > xs[k] ? Math.min(1, (x - xs[k]) / (xs[k + 1] - xs[k])) : 0;
        marks[i] = ts[k] + f * (ts[k + 1] - ts[k]);
      }
      before += letters[i];
    });
  }
  let next = marks.findLast((m) => m != null) ?? 0;
  for (let i = marks.length - 1; i >= 0; i--) { if (marks[i] == null) marks[i] = next; next = marks[i]; }
  return marks.map((m) => Math.round(m * 100) / 100);
}

// Divide fonemas largos en tramos de hasta MAX_TOKENS, cortando en puntuación o espacios.
function chunks(ph) {
  const out = [];
  let rest = ph;
  while (tokenize(rest).length > MAX_TOKENS) {
    let cut = -1;
    for (const re of [/[.!?…;:,—]\s/g, /\s/g]) {
      let m;
      re.lastIndex = 0;
      while ((m = re.exec(rest)) && tokenize(rest.slice(0, m.index + 1)).length <= MAX_TOKENS) cut = m.index + m[0].length;
      if (cut > 0) break;
    }
    if (cut <= 0) cut = MAX_TOKENS;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut);
  }
  if (rest.trim()) out.push(rest.trim());
  return out;
}

// Kokoro dice la última palabra de cada frase entre 5 y 9 dB más bajo que el resto: suena desganada.
// Se la acerca al volumen de la frase (no del todo: bajar un poco al final es natural), subiendo desde la palabra anterior.
function liftEnd(x, starts) {
  if (starts.length < 2) return;
  const from = Math.round(starts[starts.length - 2] * SR), last = Math.round(starts[starts.length - 1] * SR);
  let top = 0;
  for (const v of x) top = Math.max(top, Math.abs(v));
  const rms = (a, b) => { let s = 0, n = 0; for (let i = a; i < b; i++) if (Math.abs(x[i]) > top * 0.01) { s += x[i] * x[i]; n++; } return n ? Math.sqrt(s / n) : 0; };
  const body = starts.length > 2 ? rms(0, from) : rms(from, last), end = rms(last, x.length);
  if (!body || !end) return;
  const up = Math.min(2.2, (body / end) ** 0.7) - 1;
  if (up <= 0.05) return;
  for (let i = Math.max(0, from); i < x.length; i++) {
    const v = x[i] * (1 + up * Math.min(1, (i - from) / Math.max(1, last - from))), a = Math.abs(v);
    x[i] = a <= 0.8 ? v : Math.sign(v) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); // sin saturar
  }
}

// Kokoro habla unos 2 dB más bajo que Pocket: se lleva al mismo volumen (nunca se baja).
function loudness(x) {
  const W = 1200, e = [];
  for (let i = 0; i + W <= x.length; i += W) { let s = 0; for (let j = i; j < i + W; j++) s += x[j] * x[j]; e.push(s / W); }
  const top = Math.max(0, ...e), on = e.filter((v) => v > top * 0.004);
  if (top < 1e-5) return;
  const g = Math.min(1.6, 0.1 / Math.sqrt(on.reduce((a, v) => a + v, 0) / on.length));
  if (g <= 1.03) return;
  for (let i = 0; i < x.length; i++) { const v = x[i] * g, a = Math.abs(v); x[i] = a <= 0.8 ? v : Math.sign(v) * (0.8 + 0.19 * Math.tanh((a - 0.8) / 0.19)); }
}

async function tts({ text, voice, speed = 1, lang, latin }) {
  const t0 = performance.now();
  const style = await voiceStyle(voice);
  const espeakLang = voice.startsWith('b') ? 'en-gb' : 'en-us';
  // Las voces españolas (e…) y brasileñas (p…) leen siempre en su idioma; las inglesas, según el texto.
  const kind = voice.startsWith('e') ? 'es' : voice.startsWith('p') ? 'pt' : lang === 'es' || lang === 'pt' ? lang : 'en';
  let ph = kind === 'es' ? phonemizeEs(text,await blood) : kind === 'pt' ? phonemizePt(text) : await phonemizeEn(text, espeakLang);
  if(latin&&kind==='es') ph=ph.replaceAll('θ','s').replaceAll('ʎ','ʝ');
  const pcm = [];
  let len = 0;
  const acc = { starts: [], pos: [], sounds: 0, end: 0 };
  for (const part of chunks(ph)) {
    const ids = tokenize(part);
    if (!ids.length) continue;
    const n = Math.min(ids.length, 510);
    const feeds = {
      tokens: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0].map(BigInt)), [1, ids.length + 2]),
      style: new ort.Tensor('float32', style.slice((n - 1) * 256, n * 256), [1, 256]),
      speed: new ort.Tensor('float32', new Float32Array([speed]), [1]),
    };
    const out = await sess.run(feeds);
    const a = out.audio.data;
    if (timed && out.duration) {
      const known = [...part].filter((c) => vocab[c] != null);
      phonemeWords(known, out.duration.data, a.length, len, acc);
    }
    pcm.push(a);
    len += a.length;
  }
  const marks = timed ? wordMarks(text, acc, kind) : null;
  const audio = new Float32Array(len);
  let o = 0;
  for (const a of pcm) { audio.set(a, o); o += a.length; }
  liftEnd(audio, acc.starts);
  loudness(audio);
  return { audio, secs: (performance.now() - t0) / 1000, phonemes: ph, marks };
}

// Una síntesis a la vez, en orden (el modelo no se puede usar en paralelo).
let queue = Promise.resolve();
self.onmessage = ({ data }) => {
  const { id, type } = data;
  if (type === 'load') {
    ready ??= load(id, data.ep);
    ready.then((info) => post({ id, type: 'loaded', ...info }), (e) => { ready = null; post({ id, type: 'error', error: e.message }); });
    return;
  }
  if (type === 'tts') {
    queue = queue.then(async () => {
      try {
        ready ??= load(id, data.ep);
        await ready;
        const r = await tts(data);
        post({ id, type: 'audio', audio: r.audio, secs: r.secs, backend, sr: SR, marks: r.marks }, [r.audio.buffer]);
      } catch (e) {
        post({ id, type: 'error', error: e.message || String(e) });
      }
    });
  }
};
