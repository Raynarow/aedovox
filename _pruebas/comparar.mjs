import { readFileSync } from 'node:fs';
import { phonemizeEs } from '../fonemas-es.js';
const ref = JSON.parse(readFileSync(new URL('./ref-es.json', import.meta.url)));
let ok = 0, tot = 0, okLoose = 0;
const strip = (w) => w.replace(/ˌ/g, '');
const bad = [];
for (const [t, r] of ref) {
  const m = phonemizeEs(t);
  const a = r.split(' '), b = m.split(' ');
  if (a.length !== b.length) { bad.push(`LEN ${t}\n  ref: ${r}\n  mía: ${m}`); tot += a.length; continue; }
  a.forEach((x, i) => { tot++; if (x === b[i]) ok++; if (strip(x) === strip(b[i])) okLoose++; else bad.push(`${x}  ≠  ${b[i]}   (${t.slice(0,40)})`); });
}
console.log(`exactas ${ok}/${tot} (${(100*ok/tot).toFixed(1)}%) · sin contar acento secundario ${okLoose}/${tot} (${(100*okLoose/tot).toFixed(1)}%)`);
console.log(bad.join('\n'));
