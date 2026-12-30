/* Español escrito → fonemas (alfabeto fonético que entiende Kokoro), sin bibliotecas externas.
   El español se escribe casi como se pronuncia, así que alcanza con reglas. Imita lo que hace
   eSpeak NG (el conversor que usa Kokoro en la Mac): acento marcado con ˈ antes de la vocal tónica,
   acentos secundarios ˌ en palabras largas, b/d/g suaves (β ð ɣ) entre vocales, ll → ʎ, y → ʝ, etc. */

const VOWELS = 'aeiouáéíóúü';
const STRONG = new Set(['a', 'e', 'o']);
const ACCENT = { á: 'a', é: 'e', í: 'i', ó: 'o', ú: 'u' };

// Palabras que no llevan acento propio (artículos, preposiciones, pronombres átonos…).
const UNSTRESSED = new Set(('el la los las lo le les de del al a y e o u en con por que se me te nos os mi mis tu tus su sus sin si ni '
  + 'un unos unas').split(' '));
// Palabras con acento débil (eSpeak les pone solo acento secundario).
const WEAK = new Set('pero para cuando mientras aunque hasta hacia como donde sobre entre desde porque según contra cuanto'.split(' '));
UNSTRESSED.delete('un'); UNSTRESSED.delete('unos'); UNSTRESSED.delete('unas'); // eSpeak sí acentúa "un"

/* ---------- Números → palabras ---------- */
const U = 'cero uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciséis diecisiete dieciocho diecinueve veinte veintiuno veintidós veintitrés veinticuatro veinticinco veintiséis veintisiete veintiocho veintinueve'.split(' ');
const T = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const H = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];
function under1000(n) {
  if (n < 30) return U[n];
  if (n < 100) return T[Math.floor(n / 10)] + (n % 10 ? ` y ${U[n % 10]}` : '');
  if (n === 100) return 'cien';
  return H[Math.floor(n / 100)] + (n % 100 ? ` ${under1000(n % 100)}` : '');
}
export function numberWords(n) {
  if (n < 1000) return under1000(n);
  if (n < 1e6) {
    const k = Math.floor(n / 1000), r = n % 1000;
    return (k === 1 ? 'mil' : `${under1000(k).replace(/uno$/, 'un')} mil`) + (r ? ` ${under1000(r)}` : '');
  }
  if (n < 1e12) {
    const m = Math.floor(n / 1e6), r = n % 1e6;
    return (m === 1 ? 'un millón' : `${numberWords(m).replace(/uno$/, 'un')} millones`) + (r ? ` ${numberWords(r)}` : '');
  }
  return String(n).split('').map((d) => U[+d]).join(' ');
}
function spellNumbers(text) {
  return text
    .replace(/(\d+)\s?%/g, '$1 por ciento')
    .replace(/\d{1,3}(?:\.\d{3})+(?!\d)/g, (m) => m.replace(/\./g, '')) // 1.000.000
    .replace(/(\d+),(\d+)/g, (_, a, b) => `${numberWords(+a)} coma ${b.length <= 2 ? numberWords(+b) : b.split('').map((d) => U[+d]).join(' ')}`)
    .replace(/\d+/g, (m) => (m.length > 1 && m[0] === '0' ? m.split('').map((d) => U[+d]).join(' ') : numberWords(+m)));
}

/* ---------- Una palabra → unidades (fonema, si es vocal, acento escrito) ---------- */
function units(word) {
  const out = [];
  const w = word;
  const at = (k) => w[k] || '';
  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = at(i + 1);
    const vowel = (p, acc = false, weak = false) => out.push({ p, v: true, acc, weak });
    const cons = (p, cls) => out.push({ p, v: false, cls });
    if (ACCENT[c]) { vowel(ACCENT[c], true, false); continue; }
    if (c === 'ü') { vowel('u', false, true); continue; }
    if ('aeo'.includes(c)) { vowel(c); continue; }
    if (c === 'i' || c === 'u') { vowel(c, false, true); continue; }
    switch (c) {
      case 'c':
        if (n === 'h') { cons('tʃ'); i++; } else if ('eéiíy'.includes(n) && n) cons('θ'); else cons('k');
        break;
      case 'q': cons('k'); if (n === 'u') i++; break;
      case 'g':
        if (n === 'u' && 'eéií'.includes(at(i + 2)) && at(i + 2)) { cons('G', 'G'); i++; } else if ('eéií'.includes(n) && n) cons('x'); else cons('G', 'G');
        break;
      case 'j': cons('x'); break;
      case 'h': break;
      case 'l': if (n === 'l') { cons('ʎ'); i++; } else cons('l'); break;
      case 'r': {
        const prev = at(i - 1);
        if (n === 'r') { cons('r', 'R'); i++; } else if (i === 0 || 'lns'.includes(prev)) cons('r', 'R'); else cons('ɾ', 'R');
        break;
      }
      case 'ñ': cons('ɲ'); break;
      case 'b': case 'v': cons('B', 'B'); break;
      case 'd': cons('D', 'D'); break;
      case 'z': cons('θ'); break;
      case 'x': cons('k'); cons('s'); break;
      case 'y':
        if (w === 'y') vowel('i', false, true);
        else if (i === w.length - 1 && i > 0 && VOWELS.includes(at(i - 1))) { vowel('i', false, true); out[out.length - 1].fromY = true; }
        else if (!n || !VOWELS.includes(n)) vowel('i', false, true);
        else cons('ʝ');
        break;
      case 'w': vowel('u', false, true); break;
      case 'k': case 'f': case 'm': case 'n': case 'p': case 's': case 't': cons(c); break;
      default: break; // letras de otros idiomas: se ignoran
    }
  }
  return out;
}

// Agrupa vocales en núcleos de sílaba: dos fuertes (a, e, o, o una acentuada) se separan; las débiles se pegan.
function nuclei(us) {
  const groups = [];
  let cur = null;
  us.forEach((u, k) => {
    if (!u.v) { cur = null; return; }
    const strong = STRONG.has(u.p) || u.acc;
    if (cur) {
      const hasStrong = cur.some((j) => STRONG.has(us[j].p) || us[j].acc);
      if (strong && hasStrong) { cur = [k]; groups.push(cur); return; }
      cur.push(k);
      return;
    }
    cur = [k];
    groups.push(cur);
  });
  // Núcleo principal de cada grupo: la vocal fuerte o acentuada; si son dos débiles (ui, iu), la segunda.
  return groups.map((g) => {
    let main = g.find((j) => us[j].acc) ?? g.find((j) => STRONG.has(us[j].p));
    if (main == null) main = us[g[g.length - 1]].fromY ? g[0] : g[g.length - 1];
    return { idx: g, main };
  });
}

function analyze(word,engine) {
  const us = units(word);
  const syl = engine ? engine.nuclei(us) : nuclei(us);
  if (!syl.length) return { us, syl, primary: -1 };
  let primary = syl.findIndex((s) => s.idx.some((j) => us[j].acc));
  if (primary < 0) {
    const last = word[word.length - 1];
    primary = syl.length === 1 ? 0 : ('aeiouns'.includes(last) ? syl.length - 2 : syl.length - 1);
  }
  // Hiatos que hace eSpeak: la i/u débil queda como vocal propia después de una r fuerte en sílaba tónica
  // ("corrió", "ruido") o de un grupo consonante + l/r ("vidrios", "biblioteca").
  for (let si = syl.length - 1; si >= 0; si--) {
    const s = syl[si];
    const first = s.idx[0];
    if (s.idx.length < 2 || first === s.main || !us[first].weak || first < 1) continue;
    const prev = us[first - 1], before = us[first - 2];
    const cluster = (prev.cls === 'R' || prev.p === 'l') && before && !before.v;
    const trill = prev.cls === 'R' && si === primary;
    if (!cluster && !trill) continue;
    syl.splice(si, 1, { idx: [first], main: first }, { idx: s.idx.slice(1), main: s.main });
    if (si <= primary) primary++;
  }
  return { us, syl, primary };
}

/* ---------- Texto → fonemas ---------- */
// Abreviaturas comunes: se dicen enteras y sin la pausa del punto.
const ABREV = {
  sr: 'señor', sra: 'señora', srta: 'señorita', sres: 'señores', dr: 'doctor', dra: 'doctora', lic: 'licenciado',
  ing: 'ingeniero', prof: 'profesor', profa: 'profesora', arq: 'arquitecto', gral: 'general', av: 'avenida',
  avda: 'avenida', pág: 'página', págs: 'páginas', cap: 'capítulo', núm: 'número', nro: 'número', aprox: 'aproximadamente',
  etc: 'etcétera', ej: 'ejemplo', tel: 'teléfono', dpto: 'departamento', depto: 'departamento', sta: 'santa', sto: 'santo',
};
function expandAbbrev(text) {
  return text
    .replace(/\bEE\.\s?UU\./g, 'Estados Unidos')
    .replace(/\bn\.º\s?/gi, 'número ')
    .replace(/(^|[^\p{L}])(\p{L}+)\.(\s*)(?=(\S)?)/gu, (m, pre, w, sp, next) => {
      const full = ABREV[w.toLowerCase()];
      if (!full) return m;
      // Si después viene minúscula o número, la oración sigue: sin punto. Si no, el punto queda (fin de oración).
      const goesOn = next && /[\p{Ll}\p{N}(]/u.test(next) || /^(sr|sra|srta|sres|dr|dra|lic|ing|prof|profa|arq|gral|av|avda|sta|sto)$/i.test(w);
      return pre + full + (goesOn ? '' : '.') + sp;
    });
}

export function phonemizeEs(text,engine) {
  const clean = spellNumbers(expandAbbrev(text.normalize('NFC')))
    .replace(/[«»]/g, '"').replace(/[¿¡]/g, '').replace(/[“”]/g, '"')
    .toLowerCase();
  // Palabras y signos de puntuación
  const tokens = clean.match(/[a-záéíóúüñ]+|[.,;:!?—…"()-]/g) || [];
  const words = [];
  for (const t of tokens) {
    if (/^[a-záéíóúüñ]/.test(t)) words.push({ word: t, ...analyze(t,engine) });
    else words.push({ punct: t === '-' ? '—' : t });
  }

  // Marcas de acento por palabra.
  for (const w of words) {
    if (w.punct || w.primary < 0) continue;
    w.marks = new Map();
    const unstressed = UNSTRESSED.has(w.word), weak = WEAK.has(w.word);
    if (!unstressed) w.marks.set(w.primary, weak ? 'ˌ' : 'ˈ');
    if (!unstressed && !weak && w.primary >= 2) {
      for (let k = 0; k < w.primary - 1; k += 2) w.marks.set(k, 'ˌ');
    }
  }

  // Secuencia plana de fonemas, para decidir alófonos según lo que viene antes y después.
  const seq = []; // { p, word index, kind }
  words.forEach((w, wi) => {
    if (w.punct) { seq.push({ pause: true, p: w.punct, wi }); return; }
    const glide = new Map(); // índice de unidad → fonema de deslizamiento
    const stressAt = new Map(); // índice de unidad → marca
    w.syl.forEach((s, si) => {
      const mainV = w.us[s.main].p;
      for (const j of s.idx) {
        if (j === s.main) continue;
        const u = w.us[j];
        if (j < s.main) glide.set(j, u.p === 'i' ? 'j' : 'w');
        else if (STRONG.has(mainV)) glide.set(j, u.p === 'i' ? 'ɪ' : 'ʊ');
        else glide.set(j, u.p === 'i' ? 'j' : 'w');
      }
      if (w.marks?.has(si)) stressAt.set(s.main, w.marks.get(si));
    });
    const weakWord = WEAK.has(w.word);
    w.us.forEach((u, j) => {
      seq.push({ ...u, p: glide.get(j) ?? u.p, mark: stressAt.get(j), wi, weakWord, last: j === w.us.length - 1, first: j === 0 });
    });
  });

  const out = [];
  let prevWord = -1;
  for (let k = 0; k < seq.length; k++) {
    const s = seq[k];
    if (s.pause) { out.push(s.p === '—' ? ' —' : s.p); prevWord = s.wi; continue; }
    if (s.wi !== prevWord) { if (out.length) out.push(' '); prevWord = s.wi; }
    const prev = seq[k - 1], next = seq[k + 1];
    const afterPause = !prev || prev.pause;
    const afterNasal = prev && !prev.pause && ['m', 'n', 'ɲ'].includes(prev.p);
    let p = s.p;
    if (s.cls === 'B') p = afterPause || afterNasal ? 'b' : 'β';
    else if (s.cls === 'D') p = afterPause || afterNasal ? 'd' : (s.last && (!next || next.pause) ? 'd' : 'ð');
    else if (s.cls === 'G') p = afterPause || afterNasal ? 'ɡ' : 'ɣ';
    else if (p === 'n' && next && !next.pause) {
      if (next.cls === 'B' || next.p === 'p' || (next.p === 'm' && next.wi === s.wi)) p = 'm';
      else if ((next.cls === 'G' || next.p === 'x') && next.wi === s.wi) p = 'ŋ';
    }
    if (s.v && s.p === 'e' && s.mark && !s.weakWord) {
      // eSpeak abre la e tónica antes de n + consonante: "siento" → sjˈɛnto
      const n1 = seq[k + 1], n2 = seq[k + 2];
      if (n1 && !n1.pause && n1.p === 'n' && n2 && !n2.pause && !n2.v && n1.wi === s.wi && n2.wi === s.wi) p = 'ɛ';
    }
    out.push((s.mark || '') + p);
  }
  return out.join('').replace(/ ([.,;:!?…)"])/g, '$1').replace(/([("]) /g, '$1').replace(/\s+/g, ' ').trim();
}

// Cuántas palabras habladas sale de cada palabra escrita (separadas por espacios): "1987" son cuatro, "—" ninguna.
export function spokenWordCounts(text) {
  return text.split(/\s+/).filter(Boolean).map((w) => (spellNumbers(w).toLowerCase().match(/[a-záéíóúüñ]+/g) || []).length);
}
