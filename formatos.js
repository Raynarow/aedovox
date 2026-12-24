/* =========================================================
   Lectores de formatos (sin dependencias): EPUB, MOBI/AZW3, Word, LibreOffice, HTML, RTF, FB2, Markdown y TXT.
   Cada uno devuelve { title, author, cover: Blob|null, sections: [[párrafo, …], …] }.
   Una "sección" es un corte natural (capítulo, archivo del EPUB, salto de página del MOBI).
   ========================================================= */

const clean = (s) => s.replace(/\s+/g, ' ').trim();

/* ---------- HTML → párrafos ---------- */
const BLOCK = 'p,h1,h2,h3,h4,h5,h6,li,blockquote,dd,dt,pre,figcaption,td,th,div,section,article,aside,header,footer';

function parseHtml(src) {
  // Primero como XHTML (EPUB); si no es XML válido, como HTML tolerante.
  let doc = new DOMParser().parseFromString(src, 'application/xhtml+xml');
  if (doc.querySelector('parsererror') || !doc.querySelector('body')) doc = new DOMParser().parseFromString(src, 'text/html');
  return doc;
}

export function htmlParagraphs(src) {
  const doc = typeof src === 'string' ? parseHtml(src) : src;
  const body = doc.querySelector('body') || doc.documentElement;
  if (!body) return [];
  body.querySelectorAll('script,style,noscript,rt,title').forEach((n) => n.remove());
  body.querySelectorAll('br').forEach((n) => n.replaceWith(doc.createTextNode(' ')));
  const out = [];
  for (const el of body.querySelectorAll(BLOCK)) {
    if (el.querySelector(BLOCK)) continue; // solo bloques "hoja": evita repetir texto
    const t = clean(el.textContent);
    if (t) out.push(t);
  }
  if (!out.length) {
    const t = clean(body.textContent);
    if (t) out.push(t);
  }
  return out;
}

/* ---------- ZIP (para EPUB) ---------- */
async function inflateRaw(bytes) {
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

function readZip(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  let eocd = -1;
  for (let i = u8.length - 22; i >= Math.max(0, u8.length - 66000); i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('el archivo EPUB está dañado (no es un ZIP válido)');
  const count = dv.getUint16(eocd + 10, true);
  let p = dv.getUint32(eocd + 16, true);
  const files = new Map();
  const dec = new TextDecoder();
  for (let n = 0; n < count && dv.getUint32(p, true) === 0x02014b50; n++) {
    const method = dv.getUint16(p + 10, true);
    const size = dv.getUint32(p + 20, true);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    const local = dv.getUint32(p + 42, true);
    const name = dec.decode(u8.subarray(p + 46, p + 46 + nameLen));
    files.set(name, { method, size, local });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return {
    has: (name) => files.has(name),
    names: () => [...files.keys()],
    async bytes(name) {
      const f = files.get(name);
      if (!f) return null;
      const start = f.local + 30 + dv.getUint16(f.local + 26, true) + dv.getUint16(f.local + 28, true);
      const data = u8.subarray(start, start + f.size);
      if (f.method === 0) return data;
      if (f.method === 8) return inflateRaw(data);
      throw new Error('el EPUB usa una compresión no soportada');
    },
    async text(name) {
      const b = await this.bytes(name);
      return b && new TextDecoder().decode(b);
    },
  };
}

/* ---------- EPUB ---------- */
export async function parseEpub(buf) {
  const zip = readZip(buf);
  if (zip.has('META-INF/encryption.xml')) {
    const enc = await zip.text('META-INF/encryption.xml');
    // Las fuentes "ofuscadas" son normales; el contenido cifrado es DRM.
    if (/EncryptedData/.test(enc) && /\.x?html?["']/i.test(enc)) {
      throw new Error('este EPUB tiene protección DRM y no se puede leer');
    }
  }
  const container = new DOMParser().parseFromString(await zip.text('META-INF/container.xml') || '', 'application/xml');
  const opfPath = container.querySelector('rootfile')?.getAttribute('full-path');
  if (!opfPath) throw new Error('no encontré el índice del EPUB');
  const opf = new DOMParser().parseFromString(await zip.text(opfPath), 'application/xml');
  const base = opfPath.includes('/') ? opfPath.slice(0, opfPath.lastIndexOf('/') + 1) : '';
  const resolve = (href) => decodeURIComponent(new URL(href, `http://x/${base}`).pathname.slice(1));
  const tag = (name) => [...opf.getElementsByTagNameNS('*', name)];

  const items = new Map(tag('item').map((it) => [it.getAttribute('id'), {
    href: resolve(it.getAttribute('href') || ''),
    type: it.getAttribute('media-type') || '',
    props: it.getAttribute('properties') || '',
  }]));
  const title = clean(tag('title')[0]?.textContent || '');
  const author = clean(tag('creator')[0]?.textContent || '');

  // Portada: EPUB 3 (properties="cover-image"), EPUB 2 (<meta name="cover">) o una imagen llamada "cover".
  const coverId = tag('meta').find((m) => m.getAttribute('name') === 'cover')?.getAttribute('content');
  const coverItem = [...items.values()].find((i) => /cover-image/.test(i.props))
    || items.get(coverId)
    || [...items.values()].find((i) => i.type.startsWith('image/') && /cover/i.test(i.href));
  let cover = null;
  if (coverItem?.type.startsWith('image/')) {
    const b = await zip.bytes(coverItem.href).catch(() => null);
    if (b) cover = new Blob([b], { type: coverItem.type });
  }

  const sections = [];
  for (const ref of tag('itemref')) {
    const it = items.get(ref.getAttribute('idref'));
    if (!it || !/html|xml/.test(it.type) || /nav/.test(it.props)) continue;
    const src = await zip.text(it.href).catch(() => null);
    if (!src) continue;
    const paras = htmlParagraphs(src);
    if (paras.length) sections.push(paras);
  }
  return { title, author, cover, sections };
}

/* ---------- MOBI / AZW3 (Kindle sin DRM) ---------- */
// Descompresión PalmDOC (LZ77 simple).
function palmdoc(data) {
  const out = [];
  for (let i = 0; i < data.length;) {
    const c = data[i++];
    if (c >= 1 && c <= 8) { for (let k = 0; k < c && i < data.length; k++) out.push(data[i++]); }
    else if (c < 0x80) out.push(c);
    else if (c >= 0xc0) out.push(32, c ^ 0x80);
    else {
      const pair = (c << 8) | data[i++];
      const dist = (pair >> 3) & 0x7ff;
      const len = (pair & 7) + 3;
      for (let k = 0; k < len; k++) out.push(out[out.length - dist]);
    }
  }
  return Uint8Array.from(out);
}

// Cada registro de texto puede traer datos extra al final: se descartan antes de descomprimir.
function trailingSize(rec, flags) {
  let size = rec.length;
  let num = 0;
  const entry = (end) => {
    let bitpos = 0, result = 0;
    while (end > 0) {
      const v = rec[end - 1];
      result |= (v & 0x7f) << bitpos;
      bitpos += 7;
      end--;
      if (v & 0x80 || bitpos >= 28 || end === 0) break;
    }
    return result;
  };
  for (let f = flags >> 1; f; f >>= 1) if (f & 1) num += entry(size - num);
  if (flags & 1) num += (rec[size - num - 1] & 0x3) + 1;
  return num;
}

export function parseMobi(buf) {
  const u8 = new Uint8Array(buf);
  const dv = new DataView(buf);
  const kind = new TextDecoder().decode(u8.subarray(60, 68));
  if (kind !== 'BOOKMOBI' && kind !== 'TEXtREAd') throw new Error('no es un archivo MOBI válido');
  const nrec = dv.getUint16(76);
  const recStart = (i) => dv.getUint32(78 + i * 8);
  const record = (i) => u8.subarray(recStart(i), i + 1 < nrec ? recStart(i + 1) : u8.length);
  const r0 = record(0);
  const h = new DataView(r0.buffer, r0.byteOffset, r0.byteLength);

  const compression = h.getUint16(0);
  const textRecords = h.getUint16(8);
  if (h.getUint16(12) !== 0) throw new Error('este libro tiene protección DRM (típico de los comprados en Amazon) y no se puede leer');
  if (compression === 17480) throw new Error('este MOBI usa una compresión no soportada (HUFF/CDIC). Convertilo a EPUB con Calibre y cargalo de nuevo');

  let title = '', author = '', encoding = 1252, extraFlags = 0, cover = null;
  if (kind === 'BOOKMOBI' && r0.length > 20 && new TextDecoder().decode(r0.subarray(16, 20)) === 'MOBI') {
    const mobiLen = h.getUint32(20);
    encoding = h.getUint32(28);
    const version = r0.length > 0x6c ? h.getUint32(0x68) : 0;
    if (mobiLen >= 0xe4 && version >= 5 && r0.length >= 0xf4) extraFlags = h.getUint16(0xf2);
    const dec = new TextDecoder(encoding === 65001 ? 'utf-8' : 'windows-1252');
    title = dec.decode(r0.subarray(h.getUint32(0x54), h.getUint32(0x54) + h.getUint32(0x58)));
    const firstImage = h.getUint32(0x6c);
    if (h.getUint32(0x80) & 0x40) {
      let p = 16 + mobiLen;
      const count = h.getUint32(p + 8);
      p += 12;
      for (let k = 0; k < count && p + 8 <= r0.length; k++) {
        const type = h.getUint32(p), len = h.getUint32(p + 4);
        const data = r0.subarray(p + 8, p + len);
        if (type === 100 && !author) author = dec.decode(data);
        if (type === 503) title = dec.decode(data);
        if (type === 201 && firstImage !== 0xffffffff) {
          const idx = firstImage + new DataView(data.buffer, data.byteOffset).getUint32(0);
          if (idx < nrec) cover = new Blob([record(idx).slice()], { type: 'image/jpeg' });
        }
        p += len;
      }
    }
  }

  const parts = [];
  for (let i = 1; i <= textRecords && i < nrec; i++) {
    let rec = record(i);
    rec = rec.subarray(0, rec.length - trailingSize(rec, extraFlags));
    parts.push(compression === 2 ? palmdoc(rec) : rec);
  }
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let off = 0;
  for (const p of parts) { all.set(p, off); off += p.length; }
  const html = new TextDecoder(encoding === 65001 ? 'utf-8' : 'windows-1252').decode(all);

  const sections = html.split(/<mbp:pagebreak\s*\/?>/i).map(htmlParagraphs).filter((s) => s.length);
  return { title: clean(title), author: clean(author), cover, sections };
}

/* ---------- Markdown ---------- */
function mdInline(s) {
  return s
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')            // imágenes
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')         // enlaces → su texto
    .replace(/\[([^\]]+)\]\[[^\]]*\]/g, '$1')
    .replace(/<https?:[^>]+>/g, '')                   // enlaces sueltos
    .replace(/<[^>]+>/g, '')                          // etiquetas HTML
    .replace(/`([^`]*)`/g, '$1')
    .replace(/(\*\*|__|~~)(.+?)\1/g, '$2')
    .replace(/(^|[^\w*])[*_](?!\s)(.+?)(?<!\s)[*_](?=[^\w*]|$)/g, '$1$2')
    .replace(/\\([\\`*_{}[\]()#+\-.!])/g, '$1');
}

export function parseMarkdown(text) {
  const lines = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  let i = 0;
  if (lines[0]?.trim() === '---') { // encabezado YAML
    const end = lines.indexOf('---', 1);
    if (end > 0) i = end + 1;
  }
  const sections = [[]];
  let title = '';
  let para = [];
  let fence = null;
  const flush = () => { const t = clean(mdInline(para.join(' '))); if (t) sections.at(-1).push(t); para = []; };
  for (; i < lines.length; i++) {
    const line = lines[i];
    const f = line.match(/^\s*(```|~~~)/);
    if (fence) { if (f && f[1] === fence) fence = null; continue; } // los bloques de código no se leen
    if (f) { flush(); fence = f[1]; continue; }
    const hd = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (hd) {
      flush();
      const t = clean(mdInline(hd[2]));
      if (hd[1].length <= 2 && sections.at(-1).length) sections.push([]);
      if (!title && hd[1].length === 1) title = t;
      if (t) sections.at(-1).push(t);
      continue;
    }
    if (/^\s*$/.test(line) || /^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); continue; }
    if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)) continue; // separador de tabla
    if (/^\s*\|.*\|\s*$/.test(line)) { // fila de tabla → celdas separadas por coma
      flush();
      const t = clean(mdInline(line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim()).filter(Boolean).join(', ')));
      if (t) sections.at(-1).push(t);
      continue;
    }
    const item = line.match(/^\s*(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (item) { flush(); para.push(item[1]); continue; }
    para.push(line.replace(/^\s*>\s?/, ''));
  }
  flush();
  return { title, author: '', cover: null, sections: sections.filter((s) => s.length) };
}

/* ---------- Texto plano ---------- */
export function decodeText(buf) {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buf);
  } catch {
    return new TextDecoder('windows-1252').decode(buf); // textos viejos de Windows
  }
}

const CHAPTER = /^\s*(cap[ií]tulo|chapter|parte|part|libro|book|pr[oó]logo|prologue|ep[ií]logo|epilogue)\b.{0,60}$/i;

export function parseText(text) {
  text = text.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  const lines = text.split('\n');
  const blank = lines.filter((l) => !l.trim()).length;
  // Con líneas en blanco entre párrafos (lo habitual), los renglones de un párrafo se unen.
  const blocks = blank > lines.length * 0.05
    ? text.split(/\n\s*\n/).map((b) => b.replace(/([a-záéíóúñü])-\n([a-záéíóúñü])/gi, '$1$2').replace(/\n/g, ' '))
    : lines;
  const sections = [[]];
  for (const b of blocks) {
    const t = clean(b);
    if (!t) continue;
    if (CHAPTER.test(t) && sections.at(-1).length) sections.push([]);
    sections.at(-1).push(t);
  }
  return { title: '', author: '', cover: null, sections: sections.filter((s) => s.length) };
}

/* ---------- Word (.docx) ---------- */
// Un .docx es un ZIP con el texto en word/document.xml. Los títulos (estilo "Título 1/2", "Heading 1/2") abren capítulo.
const W_NS = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const xml = (s) => new DOMParser().parseFromString(s || '', 'application/xml');

async function officeMeta(zip, path) {
  const m = xml(await zip.text(path).catch(() => null));
  const pick = (name) => clean(m.getElementsByTagNameNS('*', name)[0]?.textContent || '');
  return { title: pick('title'), author: pick('creator') || pick('initial-creator') };
}

export async function parseDocx(buf) {
  const zip = readZip(buf);
  const src = await zip.text('word/document.xml');
  if (!src) throw new Error('no es un documento de Word válido');
  const doc = xml(src);
  const sections = [[]];
  // Texto de un párrafo, sin meterse en los párrafos de cuadros de texto (esos se recorren aparte).
  const textOf = (node) => {
    let s = '';
    for (const c of node.childNodes) {
      if (c.nodeType !== 1) continue;
      const n = c.localName;
      if (n === 't') s += c.textContent;
      else if (n === 'tab' || n === 'br' || n === 'cr') s += ' ';
      else if (n === 'p' || n === 'del' || n === 'instrText' || n === 'delText') continue;
      else s += textOf(c);
    }
    return s;
  };
  for (const p of doc.getElementsByTagNameNS(W_NS, 'p')) {
    const t = clean(textOf(p));
    if (!t) continue;
    const style = p.getElementsByTagNameNS(W_NS, 'pStyle')[0]?.getAttributeNS(W_NS, 'val') || p.getElementsByTagNameNS(W_NS, 'pStyle')[0]?.getAttribute('w:val') || '';
    const heading = /^(heading|t[ií]?tulo|ttulo|title)\s*[12]?$/i.test(style) || /^(heading|t[ií]?tulo|ttulo)[12]$/i.test(style);
    if (heading && sections.at(-1).length) sections.push([]);
    sections.at(-1).push(t);
  }
  const meta = await officeMeta(zip, 'docProps/core.xml');
  return { ...meta, cover: null, sections: sections.filter((s) => s.length) };
}

/* ---------- LibreOffice / OpenOffice (.odt) ---------- */
export async function parseOdt(buf) {
  const zip = readZip(buf);
  const src = await zip.text('content.xml');
  if (!src) throw new Error('no es un documento de LibreOffice válido');
  const doc = xml(src);
  const textOf = (node) => {
    let s = '';
    for (const c of node.childNodes) {
      if (c.nodeType === 3) s += c.textContent;
      else if (c.nodeType !== 1) continue;
      else if (c.localName === 's') s += ' '.repeat(+(c.getAttribute('text:c') || 1));
      else if (c.localName === 'tab' || c.localName === 'line-break') s += ' ';
      else if (c.localName === 'note' || c.localName === 'p' || c.localName === 'h') continue; // notas al pie y párrafos anidados: aparte o afuera
      else s += textOf(c);
    }
    return s;
  };
  const sections = [[]];
  const all = doc.getElementsByTagNameNS('*', 'body')[0] || doc.documentElement;
  for (const el of all.getElementsByTagName('*')) {
    if (el.localName !== 'p' && el.localName !== 'h') continue;
    if ([...ancestors(el)].some((x) => x.localName === 'note')) continue;
    const t = clean(textOf(el));
    if (!t) continue;
    const level = +(el.getAttribute('text:outline-level') || 0);
    if (el.localName === 'h' && level <= 2 && sections.at(-1).length) sections.push([]);
    sections.at(-1).push(t);
  }
  const meta = await officeMeta(zip, 'meta.xml');
  return { ...meta, cover: null, sections: sections.filter((s) => s.length) };
}
function* ancestors(el) { for (let a = el.parentNode; a && a.nodeType === 1; a = a.parentNode) yield a; }

/* ---------- Página web guardada (.html) ---------- */
// Se queda con el artículo (article/main) si lo hay, sin menús ni barras laterales; h1/h2 abren capítulo.
export function parseHtmlFile(text) {
  const doc = new DOMParser().parseFromString(text, 'text/html');
  const title = clean(doc.querySelector('title')?.textContent || doc.querySelector('h1')?.textContent || '');
  doc.querySelectorAll('script,style,noscript,nav,aside,form,button,iframe,svg,template,[aria-hidden="true"],[role="navigation"]').forEach((n) => n.remove());
  const cand = [...doc.querySelectorAll('article, main, [role="main"]')].sort((a, b) => b.textContent.length - a.textContent.length)[0];
  const root = cand && cand.textContent.trim().length > 400 ? cand : doc.body || doc.documentElement;
  root.querySelectorAll('br').forEach((n) => n.replaceWith(doc.createTextNode(' ')));
  const sections = [[]];
  for (const el of root.querySelectorAll(BLOCK)) {
    if (el.querySelector(BLOCK)) continue;
    const t = clean(el.textContent);
    if (!t) continue;
    if (/^H[12]$/.test(el.tagName) && sections.at(-1).length) sections.push([]);
    sections.at(-1).push(t);
  }
  if (!sections[0].length) { const t = clean(root.textContent || ''); if (t) sections[0].push(t); }
  return { title, author: clean(doc.querySelector('meta[name="author"]')?.content || ''), cover: null, sections: sections.filter((s) => s.length) };
}

/* ---------- RTF (TextEdit, WordPad) ---------- */
// Lector chico: recorre los grupos { }, entiende \par, \tab, \'hh, \uN y se saltea tablas de fuentes, colores, imágenes, etc.
const RTF_SKIP = new Set(['fonttbl', 'colortbl', 'stylesheet', 'listtable', 'listoverridetable', 'rsidtbl', 'generator', 'pict', 'object', 'header', 'headerl', 'headerr',
  'headerf', 'footer', 'footerl', 'footerr', 'footerf', 'footnote', 'themedata', 'colorschememapping', 'datastore', 'latentstyles', 'xmlnstbl', 'fldinst', 'filetbl',
  'revtbl', 'pgdsctbl', 'expandedcolortbl', 'bkmkstart', 'bkmkend', 'nonshppict', 'shppict', 'mmathPr', 'wgrffmtfilter', 'pnseclvl', 'listtext', 'operator', 'company']);
export function parseRtf(buf) {
  const u8 = new Uint8Array(buf);
  const src = new TextDecoder('latin1').decode(u8);
  if (!src.startsWith('{\\rtf')) throw new Error('no es un archivo RTF válido');
  let cp = +(src.match(/\\ansicpg(\d+)/)?.[1] || 1252);
  let dec;
  try { dec = new TextDecoder(`windows-${cp}`); } catch { dec = new TextDecoder('windows-1252'); }
  let out = '', bytes = [];
  const flush = () => { if (bytes.length) { out += dec.decode(new Uint8Array(bytes)); bytes = []; } };
  const emit = (s) => { flush(); out += s; };
  const meta = { title: '', author: '' };
  const stack = [];
  let skip = false, uc = 1, pendingSkip = 0, metaKey = '', metaBuf = '';
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (ch === '{') { stack.push({ skip, uc, metaKey }); i++; continue; }
    if (ch === '}') {
      if (metaKey && meta[metaKey] === '' ) meta[metaKey] = clean(metaBuf);
      const s = stack.pop() || {}; skip = s.skip; uc = s.uc ?? 1; if (metaKey !== s.metaKey) { metaKey = s.metaKey || ''; metaBuf = ''; }
      i++; continue;
    }
    if (ch === '\\') {
      const nx = src[i + 1];
      if (nx === "'") { // byte en la página de códigos
        const b = parseInt(src.substr(i + 2, 2), 16);
        if (pendingSkip > 0) pendingSkip--; else if (!skip) { if (metaKey) metaBuf += String.fromCharCode(b); else bytes.push(b); }
        i += 4; continue;
      }
      if (nx === '*') { skip = true; i += 2; continue; } // destino opcional desconocido
      if (nx === '\\' || nx === '{' || nx === '}') { if (!skip) emit(nx); i += 2; continue; }
      if (nx === '~') { if (!skip) emit(' '); i += 2; continue; }
      if (nx === '-' || nx === '_') { i += 2; continue; }
      if (nx === '\n' || nx === '\r') { if (!skip) emit('\n\n'); i += 2; continue; }
      const m = /^([a-zA-Z]+)(-?\d+)? ?/.exec(src.slice(i + 1, i + 40));
      if (!m) { i++; continue; }
      i += 1 + m[0].length;
      const w = m[1], n = m[2] != null ? +m[2] : null;
      if (RTF_SKIP.has(w)) { skip = true; continue; }
      if (w === 'title' || w === 'author') { metaKey = w; metaBuf = ''; continue; }
      if (w === 'info') continue;
      if (skip) continue;
      if (w === 'par' || w === 'sect' || w === 'page') emit('\n\n');
      else if (w === 'line') emit('\n');
      else if (w === 'tab' || w === 'cell') emit(' ');
      else if (w === 'row') emit('\n\n');
      else if (w === 'emdash') emit('—'); else if (w === 'endash') emit('–');
      else if (w === 'lquote') emit('‘'); else if (w === 'rquote') emit('’');
      else if (w === 'ldblquote') emit('“'); else if (w === 'rdblquote') emit('”');
      else if (w === 'bullet') emit('•');
      else if (w === 'uc') uc = n ?? 1;
      else if (w === 'u') { emit(String.fromCharCode(n < 0 ? n + 65536 : n)); pendingSkip = uc; }
      continue;
    }
    if (ch === '\r' || ch === '\n') { i++; continue; }
    if (pendingSkip > 0) { pendingSkip--; i++; continue; }
    if (!skip) { if (metaKey) metaBuf += ch; else { flush(); out += ch; } }
    i++;
  }
  flush();
  const doc = parseText(out);
  return { ...doc, title: meta.title, author: meta.author };
}

/* ---------- FB2 (FictionBook) ---------- */
export function parseFb2(buf) {
  const head = new TextDecoder('latin1').decode(new Uint8Array(buf).subarray(0, 200));
  const enc = head.match(/encoding=["']([\w-]+)["']/i)?.[1] || 'utf-8';
  let text;
  try { text = new TextDecoder(enc).decode(buf); } catch { text = new TextDecoder('utf-8').decode(buf); }
  const doc = xml(text);
  if (doc.querySelector('parsererror')) throw new Error('no es un libro FB2 válido');
  const tag = (root, name) => [...root.getElementsByTagNameNS('*', name)];
  const info = tag(doc, 'title-info')[0] || doc;
  const title = clean(tag(info, 'book-title')[0]?.textContent || '');
  const a = tag(info, 'author')[0];
  const author = a ? clean(['first-name', 'middle-name', 'last-name'].map((k) => tag(a, k)[0]?.textContent || '').join(' ')) : '';
  // Portada: <coverpage><image l:href="#id"/> apunta a un <binary id="id"> en base64.
  let cover = null;
  const img = tag(info, 'coverpage')[0] && tag(tag(info, 'coverpage')[0], 'image')[0];
  const href = img && [...img.attributes].find((x) => x.localName === 'href')?.value?.replace(/^#/, '');
  const bin = href && tag(doc, 'binary').find((b) => b.getAttribute('id') === href);
  if (bin) {
    try {
      const raw = atob(bin.textContent.replace(/\s+/g, ''));
      cover = new Blob([Uint8Array.from(raw, (c) => c.charCodeAt(0))], { type: bin.getAttribute('content-type') || 'image/jpeg' });
    } catch { cover = null; }
  }
  const bodies = tag(doc, 'body').filter((b) => !/notes|comments/i.test(b.getAttribute('name') || ''));
  const sections = [];
  const PARA = new Set(['p', 'v', 'subtitle', 'text-author']);
  const walk = (node, cur) => {
    for (const c of node.children) {
      if (c.localName === 'section') {
        const sec = [];
        sections.push(sec);
        walk(c, sec);
      } else if (PARA.has(c.localName)) {
        const t = clean(c.textContent);
        if (t) cur.push(t);
      } else if (c.localName !== 'binary' && c.localName !== 'image') walk(c, cur);
    }
  };
  for (const b of bodies) { const first = []; sections.push(first); walk(b, first); }
  return { title, author, cover, sections: sections.filter((s) => s.length) };
}
