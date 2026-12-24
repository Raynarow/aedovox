// Compara los fonemas en inglés del navegador con los de eSpeak en Python (los de la Mac). node _pruebas/comparar-en.mjs
import { readFileSync } from 'node:fs';
import { phonemizeEn } from '../voz/fonemas-en.js';
const dir = new URL('.', import.meta.url);
const vocab = JSON.parse(readFileSync(new URL('../voz/vocab.json', dir)));
const lines = readFileSync(new URL('frases-en.txt', dir), 'utf8').split('\n').filter((l) => l.trim());
const ref = JSON.parse(readFileSync(new URL('ref-en.json', dir)));
let ok = 0, tot = 0;
for (let i = 0; i < lines.length; i++) {
  const got = [...(await phonemizeEn(lines[i]))].filter((c) => vocab[c] != null).join('').trim();
  const a = got.split(/\s+/), b = ref[i].split(/\s+/);
  for (let k = 0; k < Math.max(a.length, b.length); k++) { tot++; if (a[k] === b[k]) ok++; }
  if (got !== ref[i]) console.log(`\n${lines[i]}\n  web: ${got}\n  mac: ${ref[i]}`);
}
console.log(`\npalabras iguales ${ok}/${tot} (${(100 * ok / tot).toFixed(1)}%)`);
