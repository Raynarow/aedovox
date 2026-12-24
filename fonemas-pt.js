/* Portugués de Brasil escrito → fonemas (el alfabeto que entiende Kokoro), sin bibliotecas externas.
   Imita lo que hace eSpeak NG en pt-br, que es con lo que se entrenaron las voces brasileñas de Kokoro:
   e final átona → y, o final átona → ʊ, a final átona → æ; t/d antes de i → tʃ/dʒ; r fuerte → x;
   r al final de sílaba → ɾə; l al final de sílaba → ʊ; vocales nasales (ɐ̃, eɪŋ, iŋ, oŋ, ũŋ, ɐ̃ʊ̃…).
   El portugués no se escribe tan parejo como el castellano: la e y la o tónicas pueden ser abiertas
   (ɛ, ɔ) sin tilde, así que las palabras comunes que lo son van en una lista. */

const VOW = 'aeiouáéíóúâêôãõàü';
const isV = (c) => !!c && VOW.includes(c);
const ACC = { á: 'a', é: 'ɛ', í: 'i', ó: 'ɔ', ú: 'u', â: 'ɐ̃', ê: 'e', ô: 'o', à: 'a' };

// Palabras sin acento propio (artículos, preposiciones, pronombres átonos…), con cómo suenan.
const CLITIC = {
  o: 'ʊ', os: 'ʊs', a: 'a', as: 'as', e: 'i', um: 'ũŋ', uns: 'ũŋs', de: 'dʒy', do: 'dʊ', da: 'da', dos: 'dʊs', das: 'das',
  no: 'nʊ', na: 'na', nos: 'nʊs', nas: 'nas', ao: 'aʊ', aos: 'aʊs', à: 'aː', às: 'aːs', em: 'eɪŋ', que: 'ky', se: 'sy',
  me: 'my', te: 'tʃy', lhe: 'ljy', lhes: 'ljys', por: 'poR', pelo: 'pelʊ', pela: 'pelæ', pelos: 'pelʊs', pelas: 'pelæs',
  é: 'ɛ', meu: 'meʊ', com: 'koŋ', sem: 'seɪŋ', mas: 'mas', ou: 'ow', num: 'nũŋ', numa: 'numæ', nem: 'neɪŋ',
};
// Con acento débil (eSpeak les pone solo acento secundario).
const WEAK = new Set('para você vocês está estão estou não tenho tem pra como quando onde porque'.split(' '));

// Palabras comunes con e/o tónica abierta (ɛ/ɔ) sin tilde, o que no siguen las reglas.
const OPEN = new Set(('melhor pior era eras ela elas esta estas quero queres quer guerra terra serra fera festa testa certo certa perto perta velho velha '
  + 'sete bela belo janela panela tela telas vela pedra pele mel neve leve breve ferro serve servem perde perdem quiser puder '
  + 'qualquer biblioteca bibliotecas web zero erro erros meta reta seta época metro moeda '
  + 'forte porta portas hora horas agora nossa nosso nossas nossos moda obra obras ovos nova novos novas pode podem '
  + 'morte norte corpo copos bola cola cole escola sol gol porco posso volta olho jogos fotos foto toca toque toques bloco '
  + 'prova provas voz vozes nota notas ordem ordens code codes gosta gostam nove pobre fora roda rodas porta modo forma formas '
  + 'mostra troca troque blocos rosa amarelo papel nesta desta fecha conforme bordas percorre escolhe minijogo minijogos consegue '
  + 'tiver menor maior veloz escrevem multiverso amostra').split(' '));
// Terminaciones que en la tónica suelen abrir la e/o (como hace eSpeak): progresso, começa, direto, aberto, janela, nota.
const OPEN_END = /(?:esta|osas?|ess[ao]s?|ec[ae]s?|eç[aoe]s?|ert[ao]s?|et[ao]s?|el[ao]s|ela|ot[ao]s?|ol|ost[ao]s|orte|ort[ao]s?|oss[ao]s?)$/;
// Préstamos y palabras que no siguen las reglas: cómo las dice eSpeak, más o menos.
const LEX = {
  muito: 'mwˈiŋtʊ', muitos: 'mwˈiŋtʊs', muita: 'mwˈiŋtæ', muitas: 'mwˈiŋtæs', backup: 'bˈɛkæp', download: 'daʊŋlˈowd', downloads: 'daʊŋlˈowds',
  upload: 'ʌplˈowd', play: 'plˈeɪ', online: 'oŋlˈajny', site: 'sˈajtʃy', email: 'imˈeɪʊ', link: 'lˈiŋky', mouse: 'mˈawzy',
  shift: 'ʃˈiftʃy', ok: 'okˈeɪ', app: 'ˈap', aedovox: 'ˌaedovˈɔks', kokoro: 'kokˈɔɾʊ', pocket: 'pˈɔketʃy',
};
// Letras sueltas (siglas como PDF, QR, TXT): cómo se dicen.
const LETTER = { a: 'á', b: 'bê', c: 'cê', d: 'dê', e: 'é', f: 'éfe', g: 'gê', h: 'agá', i: 'í', j: 'jóta', k: 'cá', l: 'éle', m: 'ême',
  n: 'êne', o: 'ó', p: 'pê', q: 'quê', r: 'érre', s: 'ésse', t: 'tê', u: 'ú', v: 'vê', w: 'dáblio', x: 'xís', y: 'ípsilon', z: 'zê' };
function spellAcronyms(text) {
  return text.replace(/\b[A-Z]{2,5}\b/g, (m) => (!/[AEIOU]/.test(m) || m.length <= 2 ? m.toLowerCase().split('').map((c) => LETTER[c]).join(' ') : m));
}
// Palabras donde la tónica no es la que dan las reglas (sin tilde que lo indique).
const STRESS_AT = {};
// x que suena ks o s (lo común entre vocales es ʃ: "lixo", "baixo").
const X_KS = new Set('táxi taxi tóxico toxico sexo fixo fixa complexo complexa reflexo axila oxigênio boxe látex tórax xerox'.split(' '));
const X_S = new Set('próximo próxima próximos próximas máximo máxima auxílio trouxe trouxeram sintaxe'.split(' '));

/* ---------- Números → palabras ---------- */
const U = 'zero um dois três quatro cinco seis sete oito nove dez onze doze treze catorze quinze dezesseis dezessete dezoito dezenove'.split(' ');
const T = ['', '', 'vinte', 'trinta', 'quarenta', 'cinquenta', 'sessenta', 'setenta', 'oitenta', 'noventa'];
const H = ['', 'cento', 'duzentos', 'trezentos', 'quatrocentos', 'quinhentos', 'seiscentos', 'setecentos', 'oitocentos', 'novecentos'];
function under1000(n) {
  if (n < 20) return U[n];
  if (n < 100) return T[Math.floor(n / 10)] + (n % 10 ? ` e ${U[n % 10]}` : '');
  if (n === 100) return 'cem';
  return H[Math.floor(n / 100)] + (n % 100 ? ` e ${under1000(n % 100)}` : '');
}
export function numberWordsPt(n) {
  if (n < 1000) return under1000(n);
  if (n < 1e6) {
    const k = Math.floor(n / 1000), r = n % 1000;
    return (k === 1 ? 'mil' : `${under1000(k)} mil`) + (r ? (r < 100 || r % 100 === 0 ? ` e ${under1000(r)}` : ` ${under1000(r)}`) : '');
  }
  if (n < 1e12) {
    const m = Math.floor(n / 1e6), r = n % 1e6;
    return (m === 1 ? 'um milhão' : `${numberWordsPt(m)} milhões`) + (r ? ` ${numberWordsPt(r)}` : '');
  }
  return String(n).split('').map((d) => U[+d]).join(' ');
}
function spellNumbers(text) {
  return text
    .replace(/(\d+)\s?%/g, '$1 por cento')
    .replace(/\d{1,3}(?:\.\d{3})+(?!\d)/g, (m) => m.replace(/\./g, ''))
    .replace(/(\d+),(\d+)/g, (_, a, b) => `${numberWordsPt(+a)} vírgula ${b.length <= 2 ? numberWordsPt(+b) : b.split('').map((d) => U[+d]).join(' ')}`)
    .replace(/\d+/g, (m) => (m.length > 1 && m[0] === '0' ? m.split('').map((d) => U[+d]).join(' ') : numberWordsPt(+m)));
}

const ABREV = {
  sr: 'senhor', sra: 'senhora', srta: 'senhorita', dr: 'doutor', dra: 'doutora', prof: 'professor', profa: 'professora',
  av: 'avenida', pág: 'página', págs: 'páginas', cap: 'capítulo', núm: 'número', etc: 'etcétera', ex: 'exemplo', tel: 'telefone',
};
function expandAbbrev(text) {
  return text
    .replace(/\bn\.º\s?/gi, 'número ').replace(/\bnº\s?/gi, 'número ')
    .replace(/(^|[^\p{L}])(\p{L}+)\.(\s*)(?=(\S)?)/gu, (m, pre, w, sp, next) => {
      const full = ABREV[w.toLowerCase()];
      if (!full) return m;
      const goesOn = next && /[\p{Ll}\p{N}(]/u.test(next) || /^(sr|sra|srta|dr|dra|prof|profa|av)$/i.test(w);
      return pre + full + (goesOn ? '' : '.') + sp;
    });
}

/* ---------- Sílabas y acento ---------- */
// Núcleos vocálicos: posiciones de las vocales que forman sílaba (las semivocales de ai, ei, ou, ão… se pegan).
function nuclei(w) {
  const out = [];
  for (let i = 0; i < w.length; i++) {
    const c = w[i];
    if (!isV(c)) continue;
    if (c === 'u' && (w[i - 1] === 'q' || (w[i - 1] === 'g' && 'eéêií'.includes(w[i + 1] || ' ')))) continue; // qu, gue, gui
    if (c === 'u' && (w[i - 1] === 'q' || w[i - 1] === 'g') && isV(w[i + 1])) continue; // qua, gua: la u es semivocal
    const prev = w[i - 1];
    // Diptongos decrecientes: vocal + i/u (ai, ei, oi, ui, au, eu, ou, iu) y nasales ão, ãe, õe.
    if (isV(prev) && out.length && out[out.length - 1] === i - 1) {
      // Hiato antes de r, z, l, m, n, nh, nd: sair, juiz, ruim, ainda, rainha, contribuir.
      const hiatus = /^(r|z|l|m|n|nh|nd)(?![aeiouáéíóúâêôãõ])|^us?$/.test(w.slice(i + 1)) || /^nh/.test(w.slice(i + 1));
      const glide = ((c === 'i' || c === 'u') && 'aeoáéóâêôu'.includes(prev) || (c === 'u' && prev === 'i')) && !hiatus && !(c === 'u' && prev === 'u');
      const nasal = (prev === 'ã' && (c === 'o' || c === 'e')) || (prev === 'õ' && c === 'e');
      if (glide || nasal) continue;
    }
    out.push(i);
  }
  return out;
}

function stressIndex(w, nuc) {
  if (!nuc.length) return -1;
  if (STRESS_AT[w] != null) return Math.min(STRESS_AT[w], nuc.length - 1);
  const marked = nuc.findIndex((i) => 'áéíóúâêô'.includes(w[i]));
  if (marked >= 0) return marked;
  const tilde = nuc.findIndex((i) => 'ãõ'.includes(w[i]));
  if (tilde >= 0) return tilde;
  if (nuc.length === 1) return 0;
  // Graves: terminan en a, e, o (con s), am, em, ens. El resto es aguda (i, u, l, r, z, x, im, um…).
  if (/([aeo]s?|am|em|ens)$/.test(w)) {
    // "-i"/"-u" + vocal final forman hiato tónico: "tia", "rua", "dia" (la i/u es la tónica, penúltima sílaba).
    return nuc.length - 2;
  }
  return nuc.length - 1;
}

/* ---------- Una palabra → fonemas ---------- */
function wordPhones(w) {
  const nuc = nuclei(w);
  const st = stressIndex(w, nuc);
  const stressPos = nuc[st];
  const syllableOf = (i) => { let k = -1; for (let j = 0; j < nuc.length; j++) if (nuc[j] <= i) k = j; return k; };
  const lastNuc = nuc[nuc.length - 1];
  const out = []; // { p, v (vocal), s (marca de acento) }
  const V = (p, i) => out.push({ p, v: true, i });
  const C = (p) => out.push({ p, v: false });
  const at = (k) => w[k] || '';
  // ¿Después de esta posición sigue m/n que cierran la sílaba (consonante o fin de palabra)? → vocal nasal
  const nasalCoda = (i) => 'mn'.includes(at(i + 1)) && at(i + 1) && !isV(at(i + 2)) && at(i + 2) !== 'h';

  for (let i = 0; i < w.length; i++) {
    const c = w[i], n = at(i + 1), p = at(i - 1);
    const syl = syllableOf(i);
    const stressed = syl === st && nuc.includes(i);
    const isNuc = nuc.includes(i);
    const final = i === lastNuc && /^(s|m|ns)?$/.test(w.slice(i + 1));
    if (isV(c)) {
      if (!isNuc) { // semivocal
        if ('ãõ'.includes(p) && c === 'o') V('ʊ̃', i);
        else if ('ãõ'.includes(p) && c === 'e') V(p === 'õ' ? 'j' : 'y', i);
        else if (c === 'u' && (p === 'q' || p === 'g')) { if ('aoáóâôãõ'.includes(n)) C('w'); }
        else if (c === 'i') V(stressed || 'aeoáéóâêôu'.includes(p) ? 'ɪ' : 'j', i);
        else if (c === 'u') V(p === 'o' || p === 'ô' ? 'w' : 'ʊ', i);
        else if (c === 'ü') C('w');
        continue;
      }
      // Vocal nasal por m/n de cierre
      if (nasalCoda(i) && !'ãõ'.includes(c)) {
        const nx = at(i + 2);
        const base = ACC[c] || c;
        const wordEnd = i + 2 >= w.length || (at(i + 2) === 's' && i + 3 >= w.length);
        if (wordEnd && at(i + 1) === 'm' && (base === 'a') && !stressed) { V('ɐ̃', i); V('ʊ̃', i); i++; continue; } // falam
        if (base === 'e' || base === 'ɛ') { V('e', i); V('ɪ', i); if (!wordEnd && 'pb'.includes(nx)) C('m'); else C('ŋ'); i++; continue; }
        const nas = { a: 'ɐ̃', 'ɐ̃': 'ɐ̃', i: 'i', o: 'o', ɔ: 'o', u: 'ũ' }[base] || base;
        V(nas, i);
        C(!wordEnd && 'pb'.includes(nx) ? 'm' : 'ŋ');
        i++;
        continue;
      }
      if (c === 'ã') { V('ɐ̃', i); continue; }
      if (c === 'õ') { V('õ', i); continue; }
      if (ACC[c]) {
        let q = ACC[c];
        if (q === 'a' && stressed && 'mn'.includes(n) && n && (isV(at(i + 2)) || at(i + 2) === 'h')) q = 'ɐ̃';
        V(q, i);
        continue;
      }
      if (stressed) {
        let q = c;
        if (c === 'a' && 'mn'.includes(n) && n && (isV(at(i + 2)) || at(i + 2) === 'h')) q = 'ɐ̃'; // cama, ano, banho
        else if ((c === 'e' || c === 'o') && (OPEN.has(w) || OPEN_END.test(w.slice(i)))) q = c === 'e' ? 'ɛ' : 'ɔ';
        V(q, i);
        continue;
      }
      // Átonas
      if ((c === 'i' || c === 'u') && syl > st && st >= 0 && isV(n)) { V(c === 'i' ? 'j' : 'w', i); continue; } // cópia, sumário
      if (final || (syl > st && st >= 0)) {
        if (c === 'e' && ((n === 'l' && !isV(at(i + 2))) || n === 'i')) V('e', i);
        else if (c === 'a') V('æ', i);
        else if (c === 'e') V(final ? 'y' : 'i', i);
        else if (c === 'o') V('ʊ', i);
        else V(c, i);
      } else if (c === 'a' && n === 'n' && at(i + 2) === 'h') V('ɐ̃', i);
      else if (c === 'a' && 'mn'.includes(n) && n && isV(at(i + 2))) V('æ', i);
      else if (c === 'e' && i === 0 && (n === 's' || n === 'x') && !isV(at(i + 2))) V('e', i);
      else V(c, i);
      continue;
    }
    switch (c) {
      case 'c':
        if (n === 'h') { C('ʃ'); i++; } else if ('eiéíêy'.includes(n) && n) { if (p !== 's' && p !== 'x') C('s'); } else C('k');
        break;
      case 'ç': C('s'); break;
      case 'q': C('k'); break;
      case 'g': C('eiéíêy'.includes(n) && n ? 'ʒ' : 'ɡ'); break;
      case 'j': C('ʒ'); break;
      case 'h': break;
      case 'l':
        if (n === 'h') { C('l'); C('j'); i++; } else if (!n && p === 'o') C('l'); else if (!isV(n)) C(p === 'o' ? 'w' : 'ʊ'); else C('l');
        break;
      case 'n': if (n === 'h') { C('ɲ'); i++; } else C('n'); break;
      case 'm': C('m'); break;
      case 'r':
        if (n === 'r') { C('x'); i++; } else if (i === 0 || 'nls'.includes(p)) C('x');
        else if (!isV(p)) C('r'); // grupo br, tr, pr…
        else if (i === w.length - 1) C('R'); // final: se decide según lo que viene después
        else if (!isV(n)) { C('ɾ'); C('ə'); } else C('ɾ');
        break;
      case 's':
        if (n === 's') { C('s'); i++; } else if (n === 'c' && 'eiéíê'.includes(at(i + 2))) C('s');
        else if (isV(p) && isV(n)) C('z');
        else if (i === w.length - 1) C('S');
        else if (n && 'bdglmnrvz'.includes(n)) C('z');
        else C('s');
        break;
      case 'z': C(i === w.length - 1 ? 'S' : 'z'); break;
      case 'x': {
        if (X_KS.has(w) || i === w.length - 1) { C('k'); C('s'); } else if (X_S.has(w)) C('s');
        else if (i === 0 || p === 'n' || 'iu'.includes(p) && isV(at(i - 2))) C('ʃ'); // xícara, enxame, caixa, ouxe
        else if (p === 'e' && i <= 2 && isV(n)) C('z'); // exame, exemplo, êxito
        else if (n === 'c' || !isV(n)) C('s'); // excesso, texto, sexta
        else C('ʃ'); // lixo, roxo
        break;
      }
      case 't': C('t'); break;
      case 'd': C('d'); break;
      case 'w': C('w'); break;
      case 'y': V('i', i); break;
      case 'k': case 'b': case 'f': case 'p': case 'v': C(c); break;
      default: break;
    }
  }
  // t/d antes de un sonido i (letra i o e final átona) → tʃ/dʒ
  for (let k = 0; k < out.length - 1; k++) {
    const nx = out[k + 1];
    if ((out[k].p === 't' || out[k].p === 'd') && nx.v && ['i', 'y', 'ɪ', 'j'].includes(nx.p)) out[k].p = out[k].p === 't' ? 'tʃ' : 'dʒ';
  }
  // Marcas de acento: primaria en la tónica; secundaria en la primera sílaba de las palabras de 3 o más.
  const vowelAt = (i) => out.findIndex((u) => u.v && u.i === i && !['ɪ', 'ʊ̃', 'j', 'w', 'ʊ'].includes(u.p) || (u.v && u.i === i && nuc.includes(i)));
  if (stressPos != null) {
    const k = vowelAt(stressPos);
    if (k >= 0) out[k].s = WEAK.has(w) ? 'ˌ' : 'ˈ';
    if (!WEAK.has(w) && nuc.length >= 3 && st >= 1) {
      const k0 = vowelAt(nuc[0]);
      if (k0 >= 0 && k0 !== k) out[k0].s = 'ˌ';
    }
  }
  return out;
}

/* ---------- Texto → fonemas ---------- */
const WORD = /[a-záéíóúâêôãõàüç]+/;
export function phonemizePt(text) {
  const clean = spellNumbers(expandAbbrev(spellAcronyms(text.normalize('NFC'))))
    .replace(/[«»“”]/g, '"').replace(/[‘’]/g, "'")
    .toLowerCase();
  const tokens = clean.match(/[a-záéíóúâêôãõàüç]+|[.,;:!?—…"()-]/g) || [];
  const words = tokens.map((t) => (WORD.test(t) ? { word: t, ph: CLITIC[t] != null || LEX[t] ? null : wordPhones(t) } : { punct: t === '-' ? '—' : t }));
  const startsWithVowel = (w) => w && !w.punct && /^h?[aeiouáéíóúâêôãõà]/.test(w.word);
  const startsVoiced = (w) => w && !w.punct && /^[bdglmnrvzj]/.test(w.word);
  const out = [];
  words.forEach((w, k) => {
    if (w.punct) { out.push(w.punct === '—' ? ' —' : w.punct); return; }
    const next = words[k + 1];
    const vowelNext = startsWithVowel(next);
    const voiceS = vowelNext || startsVoiced(next); // la s final suena z antes de vocal o consonante sonora
    let s;
    if (!w.ph) {
      s = LEX[w.word] || CLITIC[w.word];
      if (voiceS && /[^k]s$/.test(s)) s = `${s.slice(0, -1)}z`; // "as horas", "os anos"
      if (/R$/.test(s)) s = s.slice(0, -1) + (vowelNext ? 'ɾ' : 'r');
      if (vowelNext && /y$/.test(s) && CLITIC[w.word] && w.word !== 'que') s = `${s.slice(0, -1)}j`; // "de um", "se está"
    } else {
      const ph = w.ph.map((u) => ({ ...u }));
      const last = ph[ph.length - 1];
      if (last?.p === 'S') last.p = voiceS ? 'z' : 's';
      if (last?.p === 'R') last.p = vowelNext ? 'ɾ' : 'r';
      // e/o final átona antes de vocal: se vuelve semivocal ("sabe o" → sabj ʊ, "rápido e" → xapidw i)
      if (vowelNext && last && !last.s && !WEAK.has(w.word) && (last.p === 'y' || last.p === 'ʊ') && ph.length > 1 && !ph[ph.length - 2].v) last.p = last.p === 'y' ? 'j' : 'w';
      s = ph.map((u) => (u.s || '') + u.p).join('');
    }
    if (out.length) out.push(' ');
    out.push(s);
  });
  return out.join('').replace(/ ([.,;:!?…)"])/g, '$1').replace(/([("]) /g, '$1').replace(/\s+/g, ' ').trim()
    .replace(/[ũõẽĩ]/g, (c) => c.normalize('NFD'));
}

// Cuántas palabras habladas sale de cada palabra escrita: "23" son tres ("vinte e três"), "—" ninguna.
export function spokenWordCountsPt(text) {
  return text.split(/\s+/).filter(Boolean).map((w) => (spellNumbers(spellAcronyms(w)).toLowerCase().match(/[a-záéíóúâêôãõàüç]+/g) || []).length);
}
