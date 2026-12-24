// Inglés escrito → fonemas, con eSpeak (vendor/phonemizer.js), igual que la versión de Mac.
// Esa biblioteca descarta la puntuación, así que se le pasa el texto por tramos y la puntuación
// (comillas, paréntesis, rayas) se vuelve a poner tal cual, con sus espacios: así el modelo hace las pausas.
// Solo se corta en la puntuación que separa palabras: "4.5", "U.S." o "10:30" quedan enteros.
let lib = null;
const PUNCT = /((?:^|\s)[("“‘\[]+|[.,;:!?…"”’)\]]+(?=\s|$)|\s*[—–]\s*)/;

export async function phonemizeEn(text, lang = 'en-us') {
  lib ??= (await import('../vendor/phonemizer.js')).phonemize;
  let out = '';
  // Un punto que no termina la oración (Mr. Smith, a.m. on, U.S. and) no tiene que hacer pausa.
  const clean = text.replace(/[“”]/g, '"')
    .replace(/\b(Mr|Mrs|Ms|Dr|Prof|St|Sr|Jr|Mt|Ft|Gen|Capt|Lt|Col|Rev)\.(?=\s+\p{Lu})/gu, '$1')
    .replace(/(?<!\.)\.(?=\s+\p{Ll})/gu, '');
  for (const piece of clean.split(PUNCT)) {
    if (!piece) continue;
    if (PUNCT.test(piece) && !/[\p{L}\p{N}]/u.test(piece)) {
      out += piece.replace(/\s+/g, ' ').replace(/[–]/g, '—').replace(/[‘’]/g, '');
      continue;
    }
    if (!piece.trim()) { out += ' '; continue; }
    const ph = (await lib(piece.trim(), lang)).join(' ')
      .replace(/oː(ɹ|$|\s)/g, 'ɔː$1'); // "four", "store": como el eSpeak de la Mac
    out += (/^\s/.test(piece) ? ' ' : '') + ph + (/\s$/.test(piece) ? ' ' : '');
  }
  return out.replace(/\s+/g, ' ').trim();
}
