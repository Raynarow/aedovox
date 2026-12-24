/* Modo TDAH de Aedovox (lo usan la Mac y el teléfono).
   Cuatro formas de acompañar la lectura sin salir del texto:
     · Fondo: el texto de a pocas palabras, grande, sobre un escenario (quieto, lluvia, chimenea, tren, noche…)
       y, si querés, ruido blanco, marrón o el sonido del ambiente.
     · Interactúa: Saltar (correr y saltar; la línea que suena va debajo del personaje) o Clickear
       (un juego incremental: tus ayudantes escriben páginas mientras escuchás).
     · Palabras: Cazar palabras (tocá la palabra cuando la escuches) o Word Slicer (cortá cada palabra que sale volando).
     · Timer: sesiones de concentración con descanso.
   Todo se dibuja con código, en pixel art de baja resolución: no usa videos ni imágenes y gasta poca batería.
   Si la lectura está en pausa, la animación también.

   Uso: TDAH.open(host), donde host = {
     state(): { text, upcoming: [frases que siguen], playing,
                marks: [inicio de cada palabra, s], at: segundos dentro de la frase,   ← lo más preciso
                word: índice de la palabra (voces del sistema),
                frac: 0 a 1 dentro de la frase (si no hay lo anterior) },
     toggle(), prev(), next(), title }
   TDAH.newSession(): los puntos vuelven a cero (al volver a la biblioteca). */
(() => {
  const LS = (k, v) => (v === undefined ? localStorage.getItem(`va-tdah-${k}`) : localStorage.setItem(`va-tdah-${k}`, v));
  // Cuatro pestañas; Interactúa y Palabras tienen dos juegos cada una. "mode" es lo que se ve: fondo, saltar, paginas, palabras, slicer o timer.
  const TABS = [['fondo', 'Fondo'], ['interactua', 'Interactúa'], ['palabras', 'Palabras'], ['timer', 'Timer']];
  const SUBS = { interactua: [['saltar', 'Saltar'], ['paginas', 'Clickear']], palabras: [['palabras', 'Cazar palabras'], ['slicer', 'Word Slicer']] };
  const MODES = ['fondo', 'saltar', 'paginas', 'palabras', 'slicer', 'timer'];
  const tabOf = (m) => (m === 'saltar' || m === 'paginas' ? 'interactua' : m === 'slicer' ? 'palabras' : m);
  const SCENE_ICON = { estatico: '🟦', lluvia: '🌧️', chimenea: '🔥', tren: '🚆', noche: '🌙', pista: '🌅', bloques: '🧱', corredor: '🏃' };
  const SCENES = [['estatico', 'Fondo quieto'], ['lluvia', 'Lluvia en la ventana'], ['chimenea', 'Chimenea navideña'], ['tren', 'Viaje en tren'],
    ['noche', 'Paisaje nocturno'], ['pista', 'Ruta al atardecer'], ['bloques', 'Bloques'], ['corredor', 'Corredor']];
  const STOP = new Set(('a al algo algunas algunos ante antes aquel aquella aquello aquí así aunque cada como con contra cual cuando de del desde donde dos el ella ellas ellos en entre era eran es esa esas ese eso esos esta estaba estas este esto estos fue fueron había hacia hasta hay la las le les lo los más me mi mis mucho muy nada ni no nos nosotros o otra otras otro otros para pero poco por porque que qué se sea ser si sí sin sobre son su sus también tan tanto te tenía tiene todo todos tu tus un una uno unos usted ya yo the and that with from this have were which their there about would these other into been than then them could your what when where while after before because ' +
    'entonces mientras siempre nunca después luego todavía además ahora donde cómo cuándo según tras durante sino').split(' '));
  // La palabra se marca un pelito antes de que suene: llegar tarde se nota mucho más que llegar antes.
  const LEAD = 0.06;

  let host = null;
  let root;
  let cv;
  let ctx;
  let W = 180;
  let H = 320;
  let mode = LS('modo') || 'fondo';
  let clean = LS('limpio') === '1'; // opciones escondidas con el ojito
  // "sceneChoice" es lo que eligió la persona (puede ser "aleatorio"); "scene" es lo que se ve ahora.
  let sceneChoice = LS('escena') || 'pista';
  if (!MODES.includes(mode)) mode = 'fondo';
  if (sceneChoice !== 'aleatorio' && !SCENES.some(([m]) => m === sceneChoice)) sceneChoice = 'pista';
  const randomScene = (not) => { const opts = SCENES.map(([m]) => m).filter((m) => m !== not); return opts[Math.floor(Math.random() * opts.length)]; };
  let scene = sceneChoice === 'aleatorio' ? randomScene() : sceneChoice;
  let sceneAt = 0; // cuándo cambió el escenario (para el modo aleatorio)
  const RANDOM_EVERY = 75000;
  let raf = 0;
  let timer = 0;
  let last = 0;
  let acc = 0;
  let t = 0;
  const caption = { key: '' };
  let st = { text: '', frac: 0, upcoming: [], playing: false };
  const session = { notes: 0, hunt: 0 }; // puntos de esta sesión de lectura
  // Saltar: dónde queda el piso y la línea de texto, en píxeles del juego y de la pantalla.
  const GEO = { scale: 2, gy: 100, heroX: 30, textLeft: 0, textW: 300, textTop: 0, font: '', key: '' };

  /* ---------- Qué palabra suena ---------- */
  function words(text) { return (text || '').split(/\s+/).filter(Boolean); }
  const VOW = /[aeiouáéíóúüàèìòùy]+/gi;
  // Cuánto tarda en decirse: sílabas aproximadas (los números, más), y una pausa tras la puntuación.
  function weight(w) {
    const digits = (w.match(/\d/g) || []).length;
    return Math.max(1, (w.match(VOW) || []).length + 2 * digits) + 0.35 + (/[.,;:!?…]$/.test(w) ? 1.2 : 0);
  }
  function estimate(list, frac) {
    const ws = list.map(weight);
    const total = ws.reduce((a, b) => a + b, 0) || 1;
    let at = Math.max(0, Math.min(0.9999, frac)) * total;
    for (let i = 0; i < list.length; i++) { at -= ws[i]; if (at < 0) return i; }
    return list.length - 1;
  }
  function currentWord(list) {
    if (!list.length) return -1;
    if (st.word != null) return Math.max(0, Math.min(list.length - 1, st.word));
    const m = st.marks;
    if (Array.isArray(m) && m.length === list.length) {
      const at = (st.at || 0) + LEAD;
      let k = 0;
      while (k + 1 < m.length && m[k + 1] <= at) k++;
      return k;
    }
    return estimate(list, st.frac || 0);
  }
  // De a 1 a 3 palabras por "tarjeta", cortando en la puntuación (como los subtítulos de los videos).
  function chunks(list) {
    const out = [];
    let cur = [];
    list.forEach((w, i) => {
      cur.push(i);
      const long = cur.reduce((a, j) => a + list[j].length, 0) > 14;
      if (cur.length >= 3 || long || /[.,;:!?…]$/.test(w)) { out.push(cur); cur = []; }
    });
    if (cur.length) out.push(cur);
    return out;
  }
  const norm = (w) => w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zñ0-9]/g, '');

  // Saltar: la frase partida en renglones que entran en el ancho (se mide con la misma letra que se ve).
  const meas = document.createElement('canvas').getContext('2d');
  const lineCache = new Map();
  function splitLines(list, font, maxW) {
    const key = `${font}|${maxW}|${list.join(' ')}`;
    if (lineCache.has(key)) return lineCache.get(key);
    meas.font = font;
    const space = meas.measureText(' ').width;
    const lines = [];
    let cur = [];
    let width = 0;
    list.forEach((w, i) => {
      const ww = meas.measureText(w).width;
      if (cur.length && width + space + ww > maxW) { lines.push(cur); cur = []; width = 0; }
      width += (cur.length ? space : 0) + ww;
      cur.push(i);
    });
    if (cur.length) lines.push(cur);
    if (lineCache.size > 12) lineCache.delete(lineCache.keys().next().value);
    lineCache.set(key, lines);
    return lines;
  }

  function renderCaption() {
    const list = words(st.text);
    const i = currentWord(list);
    const key = `${mode}|${st.text}|${i}|${GEO.key}`;
    if (key === caption.key) return i;
    caption.key = key;
    const box = root.querySelector('.tdah-caption');
    box.replaceChildren();
    if (!list.length) return i;
    const span = (j, cls) => {
      const s = document.createElement('span');
      s.className = `w${cls}`;
      s.textContent = list[j];
      return s;
    };
    if (mode === 'fondo') {
      const group = chunks(list).find((c) => c.includes(i)) || [i];
      for (const j of group) box.append(span(j, j === i ? ' on' : ''), ' ');
    } else if (mode === 'saltar') {
      // Solo renglones: el que suena y, tenue, el que sigue.
      const lines = splitLines(list, GEO.font, GEO.textW);
      const li = Math.max(0, lines.findIndex((l) => l.includes(Math.max(0, i))));
      const cur = document.createElement('div');
      cur.className = 'ln';
      for (const j of lines[li]) cur.append(span(j, j === i ? ' on' : j < i ? ' past' : ''), ' ');
      box.append(cur);
      let next = lines[li + 1]?.map((j) => list[j]).join(' ');
      if (!next && st.upcoming[0]) {
        const up = words(st.upcoming[0]);
        next = splitLines(up, GEO.font, GEO.textW)[0]?.map((j) => up[j]).join(' ');
      }
      if (next) {
        const nx = document.createElement('div');
        nx.className = 'ln next';
        nx.textContent = next;
        box.append(nx);
      }
    } else {
      // Palabras: la frase entera, con la palabra que suena marcada.
      list.forEach((w, j) => box.append(span(j, j === i ? ' on' : j < i ? ' past' : ''), ' '));
    }
    return i;
  }

  /* ---------- Utilidades de dibujo ---------- */
  function rng(seed) { // números al azar repetibles (para que el paisaje no cambie al redibujarlo)
    let a = seed >>> 0;
    return () => {
      a = (a + 0x6D2B79F5) >>> 0;
      let x = Math.imul(a ^ (a >>> 15), 1 | a);
      x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
      return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
    };
  }
  const RGB = new Map();
  function rgb(hex) {
    if (!RGB.has(hex)) {
      const n = parseInt(hex.slice(1), 16);
      RGB.set(hex, [(n >> 16) & 255, (n >> 8) & 255, n & 255]);
    }
    return RGB.get(hex);
  }
  function mix(a, b, k) { // color entre a y b (k de 0 a 1)
    const x = rgb(a);
    const y = rgb(b);
    k = Math.max(0, Math.min(1, k));
    return `rgb(${Math.round(x[0] + (y[0] - x[0]) * k)},${Math.round(x[1] + (y[1] - x[1]) * k)},${Math.round(x[2] + (y[2] - x[2]) * k)})`;
  }
  function shade(a, b, k) { // igual que mix, pero devuelve #rrggbb
    const x = rgb(a);
    const y = rgb(b);
    return `#${x.map((v, i) => Math.round(v + (y[i] - v) * k).toString(16).padStart(2, '0')).join('')}`;
  }
  function offscreen(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w));
    c.height = Math.max(1, Math.round(h));
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    return [c, g];
  }
  function poly(pts, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(pts[0], pts[1]);
    for (let k = 2; k < pts.length; k += 2) ctx.lineTo(pts[k], pts[k + 1]);
    ctx.closePath();
    ctx.fill();
  }

  /* ---------- Escenarios del fondo ---------- */
  const rnd = (a, b) => a + Math.random() * (b - a);
  const S = {};

  // Ruta al atardecer: cielo, sol a rayas, montañas y una grilla que avanza.
  S.pista = {
    init() { this.mtn = Array.from({ length: 40 }, () => rnd(0.04, 0.16)); },
    draw(dt, moving) {
      const hz = Math.round(H * 0.58);
      const g = ctx.createLinearGradient(0, 0, 0, hz);
      g.addColorStop(0, '#1b0b3a'); g.addColorStop(0.6, '#5a1d6e'); g.addColorStop(1, '#f2766b');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, hz);
      const r = Math.round(W * 0.2);
      const cx = W / 2;
      const cy = hz - Math.round(r * 0.55);
      ctx.fillStyle = '#ffcf5c';
      ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f2766b';
      const off = moving ? (t * 6) % 6 : 0;
      for (let y = cy - r * 0.35; y < cy; y += 6) ctx.fillRect(cx - r, Math.round(y + off * 0.3), r * 2, 1 + Math.round((y - (cy - r)) / r * 2));
      ctx.fillStyle = '#2a0f45';
      const shift = moving ? t * 2 : 0;
      ctx.beginPath(); ctx.moveTo(0, hz);
      for (let x = 0; x <= W; x += 6) {
        const k = Math.floor((x + shift) / 6) % this.mtn.length;
        ctx.lineTo(x, hz - this.mtn[(k + this.mtn.length) % this.mtn.length] * H * 0.5);
      }
      ctx.lineTo(W, hz); ctx.fill();
      ctx.fillStyle = '#12061f'; ctx.fillRect(0, hz, W, H - hz);
      ctx.strokeStyle = '#ff4fd8'; ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = -12; i <= 12; i++) { ctx.moveTo(cx + i * W * 0.03, hz); ctx.lineTo(cx + i * W * 0.42, H); }
      const f = moving ? (t * 1.6) % 1 : 0;
      for (let k = 0; k < 14; k++) {
        const d = k + 1 - f;
        const y = Math.round(hz + (H - hz) / (d * 0.9));
        if (y <= H && y > hz) { ctx.moveTo(0, y + 0.5); ctx.lineTo(W, y + 0.5); }
      }
      ctx.stroke();
    },
  };

  // Bloques: piezas que caen solas, encajan y limpian filas (se juega solo).
  const SHAPES = [[[0, 0], [1, 0], [2, 0], [3, 0]], [[0, 0], [1, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]],
    [[0, 0], [0, 1], [1, 1], [2, 1]], [[2, 0], [0, 1], [1, 1], [2, 1]], [[1, 0], [2, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [1, 1], [2, 1]]];
  const COLORS = ['#7ad3ff', '#ffd166', '#c792ea', '#5ee6a8', '#ff9f6e', '#ff6f91', '#9fb4ff'];
  S.bloques = {
    init() {
      this.cols = 10;
      // El tablero ocupa el espacio libre entre los botones de arriba y los de abajo.
      // En un celular parado, casi todo el ancho; en pantallas anchas, un poco más de la mitad.
      const k = (root?.getBoundingClientRect().width || W) / W; // píxeles de pantalla por píxel del dibujo
      this.top = Math.round(118 / k);
      this.availH = Math.max(H * 0.5, H - this.top - Math.round(104 / k));
      const tall = H > W * 1.3;
      this.cell = Math.max(6, Math.floor(Math.min(W * (tall ? 0.92 : 0.62) / this.cols, this.availH / (tall ? 16 : 18))));
      this.rows = Math.max(10, Math.min(tall ? 26 : 22, Math.floor(this.availH / this.cell)));
      this.grid = Array.from({ length: this.rows }, () => Array(this.cols).fill(0));
      this.piece = null; this.flash = 0; this.fall = 0;
    },
    rot(cells, r) {
      let c = cells;
      for (let i = 0; i < r; i++) c = c.map(([x, y]) => [-y, x]);
      const mx = Math.min(...c.map((p) => p[0]));
      const my = Math.min(...c.map((p) => p[1]));
      return c.map(([x, y]) => [x - mx, y - my]);
    },
    fits(cells, ox, oy) {
      return cells.every(([x, y]) => ox + x >= 0 && ox + x < this.cols && oy + y < this.rows && (oy + y < 0 || !this.grid[oy + y][ox + x]));
    },
    drop(cells, ox) { let y = -4; if (!this.fits(cells, ox, y)) return null; while (this.fits(cells, ox, y + 1)) y++; return y; },
    // Elige dónde ponerla: poca altura, pocos huecos, muchas filas completas.
    best(shape) {
      let best = null;
      for (let r = 0; r < 4; r++) {
        const cells = this.rot(shape, r);
        for (let x = 0; x < this.cols; x++) {
          const y = this.drop(cells, x);
          if (y == null || cells.some(([, cy]) => y + cy < 0)) continue;
          const g = this.grid.map((row) => row.slice());
          cells.forEach(([cx, cy]) => { g[y + cy][x + cx] = 1; });
          const lines = g.filter((row) => row.every(Boolean)).length;
          const h = Array(this.cols).fill(0);
          let holes = 0;
          for (let c = 0; c < this.cols; c++) {
            let seen = false;
            for (let rr = 0; rr < this.rows; rr++) {
              if (g[rr][c]) { if (!seen) h[c] = this.rows - rr; seen = true; } else if (seen) holes++;
            }
          }
          const agg = h.reduce((a, b) => a + b, 0);
          const bump = h.slice(1).reduce((a, v, i) => a + Math.abs(v - h[i]), 0);
          const score = -0.51 * agg + 0.76 * lines - 0.36 * holes - 0.18 * bump + Math.random() * 0.05;
          if (!best || score > best.score) best = { score, cells, x, y };
        }
      }
      return best;
    },
    step() {
      if (this.flash > 0) return;
      if (!this.piece) {
        const k = Math.floor(Math.random() * SHAPES.length);
        const b = this.best(SHAPES[k]);
        if (!b) { this.init(); return; }
        this.piece = { ...b, color: k + 1, cy: -3 };
        return;
      }
      if (this.piece.cy < this.piece.y) { this.piece.cy++; return; }
      this.piece.cells.forEach(([x, y]) => { if (this.piece.y + y >= 0) this.grid[this.piece.y + y][this.piece.x + x] = this.piece.color; });
      this.piece = null;
      if (this.grid.some((row) => row.every(Boolean))) this.flash = 0.25;
    },
    draw(dt, moving) {
      ctx.fillStyle = '#101624'; ctx.fillRect(0, 0, W, H);
      const bw = this.cols * this.cell;
      const ox = Math.round((W - bw) / 2);
      const oy = Math.round(this.top + (this.availH - this.rows * this.cell) / 2);
      ctx.fillStyle = '#18213a'; ctx.fillRect(ox - 2, oy - 2, bw + 4, this.rows * this.cell + 4);
      if (moving) {
        if (this.flash > 0) {
          this.flash -= dt;
          if (this.flash <= 0) {
            this.grid = this.grid.filter((row) => !row.every(Boolean));
            while (this.grid.length < this.rows) this.grid.unshift(Array(this.cols).fill(0));
          }
        }
        this.fall += dt;
        while (this.fall > 0.07) { this.fall -= 0.07; this.step(); }
      }
      const cell = (x, y, c, lit) => {
        const px = ox + x * this.cell;
        const py = oy + y * this.cell;
        ctx.fillStyle = lit ? '#ffffff' : COLORS[(c - 1) % COLORS.length];
        ctx.fillRect(px, py, this.cell - 1, this.cell - 1);
        ctx.fillStyle = 'rgba(255,255,255,.35)'; ctx.fillRect(px, py, this.cell - 1, 1);
      };
      this.grid.forEach((row, y) => { const full = row.every(Boolean); row.forEach((c, x) => { if (c) cell(x, y, c, full && this.flash > 0); }); });
      if (this.piece) this.piece.cells.forEach(([x, y]) => { if (this.piece.cy + y >= 0) cell(this.piece.x + x, this.piece.cy + y, this.piece.color); });
    },
  };

  // Corredor: una carrera en 3D (falso 3D, proyectado a mano) por una calle al atardecer, de tres carriles.
  // El corredor va solo: cambia de carril para esquivar libros gigantes, salta vallas y junta notas doradas.
  const CITY = ['#f28c8c', '#f6b26b', '#7fc8c2', '#a58fd8', '#f4d58d', '#8fb8e8', '#e9a2c4'];
  const BOOKS = [['#d9534f', '#8f2a27'], ['#3f7fd9', '#234a85'], ['#4caf7a', '#2a6b48'], ['#e3a63b', '#8a5f17'], ['#9b59b6', '#5a2f6e']];
  S.corredor = {
    init() {
      this.f = W * 0.9;
      this.hy = Math.round(H * 0.36); // horizonte
      this.zr = (5.6 * this.f) / H; // profundidad a la que corre el personaje
      this.camH = 2.7;
      this.L = (Math.min(W / 3.1, H * 0.33) * this.zr) / this.f; // ancho de un carril
      this.RW = 1.5 * this.L; // media calle
      this.XB = this.RW + 0.9 * this.L; // donde empiezan los edificios
      this.zNear = (this.camH * this.f) / (H - this.hy) * 0.9;
      this.zFar = this.zr * 24;
      this.dist = 0; this.lane = 0; this.x = 0; this.y = 0; this.vy = 0; this.run = 0;
      this.objs = []; this.blds = []; this.fx = [];
      this.next = this.dist + this.zr * 4;
      this.side = { [-1]: 0, 1: 0 };
      this.rand = rng(7);
      this.fillCity();
      this.makeSky();
    },
    speed() { return this.zr * (7.5 + Math.min(4, this.dist / (this.zr * 900))); },
    makeSky() {
      const [c, g] = offscreen(W, this.hy + 2);
      const gr = g.createLinearGradient(0, 0, 0, this.hy);
      gr.addColorStop(0, '#26215e'); gr.addColorStop(0.55, '#c8527a'); gr.addColorStop(1, '#ffc98a');
      g.fillStyle = gr; g.fillRect(0, 0, W, this.hy + 2);
      const r = W * 0.16;
      const glow = g.createRadialGradient(W / 2, this.hy, r * 0.5, W / 2, this.hy, r * 2.6);
      glow.addColorStop(0, 'rgba(255,236,170,.55)'); glow.addColorStop(1, 'rgba(255,236,170,0)');
      g.fillStyle = glow; g.fillRect(0, 0, W, this.hy + 2);
      g.fillStyle = '#fff0b8';
      g.beginPath(); g.arc(W / 2, this.hy, r, Math.PI, 0); g.fill();
      // Siluetas de la ciudad lejana, a lo ancho y un poco más (se mueven poquito con la cámara).
      const R = rng(3);
      this.skyline = offscreen(W * 1.4, this.hy * 0.5);
      const [sc, sg] = this.skyline;
      for (let x = 0; x < sc.width;) {
        const w = 4 + R() * 10;
        const h = sc.height * (0.25 + R() * 0.75);
        sg.fillStyle = R() < 0.5 ? '#7a3f78' : '#6a3670';
        sg.fillRect(Math.round(x), Math.round(sc.height - h), Math.ceil(w), Math.ceil(h));
        sg.fillStyle = 'rgba(255,214,140,.55)';
        for (let wy = sc.height - h + 2; wy < sc.height - 2; wy += 3) {
          for (let wx = x + 1; wx < x + w - 1; wx += 2) if (R() < 0.25) sg.fillRect(Math.round(wx), Math.round(wy), 1, 1);
        }
        x += w + R() * 2;
      }
      this.skyC = c;
    },
    fillCity() {
      for (const s of [-1, 1]) {
        while (this.side[s] < this.dist + this.zFar) {
          const len = this.L * (2 + this.rand() * 3.5);
          this.blds.push({
            s, z: this.side[s], len, h: this.L * (2.5 + this.rand() * 6), d: this.L * 4,
            c: CITY[Math.floor(this.rand() * CITY.length)], seed: Math.floor(this.rand() * 1e9),
          });
          this.side[s] += len + this.L * (0.2 + this.rand() * 1.2);
        }
      }
    },
    spawn(z) {
      const R = Math.random;
      const free = Math.floor(R() * 3) - 1;
      const kind = R();
      const coinRow = (lane, z0, n, arc) => {
        for (let k = 0; k < n; k++) {
          const y = arc ? 0.35 + Math.sin((k / (n - 1)) * Math.PI) * 0.6 : 0.35;
          this.objs.push({ t: 'nota', lane, z: z0 + k * this.zr * 0.35, y });
        }
      };
      if (kind < 0.45) { // libros gigantes en uno o dos carriles; el libre, con notas
        for (const lane of [-1, 0, 1]) {
          if (lane === free || (R() < 0.4 && lane !== free)) continue;
          const b = BOOKS[Math.floor(R() * BOOKS.length)];
          this.objs.push({ t: 'libro', lane, z, len: this.zr * (0.9 + R() * 0.8), h: 0.75 + R() * 0.5, c: b });
        }
        coinRow(free, z - this.zr * 0.2, 5, false);
      } else if (kind < 0.75) { // valla en toda la calle: hay que saltar (con notas en arco)
        for (const lane of [-1, 0, 1]) this.objs.push({ t: 'valla', lane, z });
        coinRow(free, z - this.zr * 0.7, 5, true);
      } else {
        coinRow(free, z, 6, false);
      }
    },
    think() { // el corredor decide solo: esquiva libros, busca notas y salta vallas
      const sp = this.speed();
      const look = this.zr + sp * 0.9;
      const blocked = (l) => this.objs.some((o) => o.t === 'libro' && o.lane === l
        && o.z - this.dist < look && o.z + o.len - this.dist > this.zr - this.zr * 0.15);
      const coins = (l) => this.objs.filter((o) => o.t === 'nota' && o.lane === l && o.z - this.dist > this.zr && o.z - this.dist < look).length;
      if (this.goal == null) this.goal = this.lane;
      if (blocked(this.goal)) {
        const opts = [-1, 0, 1].filter((l) => !blocked(l))
          .sort((a, b) => Math.abs(a - this.lane) - Math.abs(b - this.lane) || coins(b) - coins(a));
        if (opts.length) this.goal = opts[0];
      } else if (this.goal === this.lane && !coins(this.lane)) {
        const c = [-1, 0, 1].find((l) => Math.abs(l - this.lane) === 1 && !blocked(l) && coins(l));
        if (c !== undefined) this.goal = c;
      }
      if (this.goal !== this.lane && Math.abs(this.x - this.lane * this.L) < this.L * 0.15) this.lane += Math.sign(this.goal - this.lane);
      const v = this.objs.find((o) => o.t === 'valla' && o.lane === this.lane
        && o.z - this.dist - this.zr < sp * 0.3 && o.z - this.dist - this.zr > sp * 0.12);
      if (v && this.y === 0) this.vy = 4.6;
    },
    step(dt) {
      const sp = this.speed();
      this.dist += sp * dt;
      this.run += dt;
      if (this.dist >= this.next - this.zFar) {
        this.spawn(this.next);
        this.next += sp * (0.55 + Math.random() * 0.5);
      }
      this.fillCity();
      this.think();
      const target = this.lane * this.L;
      this.x += Math.sign(target - this.x) * Math.min(Math.abs(target - this.x), this.L * 7 * dt);
      this.vy -= 15 * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y === 0) this.vy = Math.max(0, this.vy);
      for (const o of this.objs) {
        const rz = o.z - this.dist;
        if (o.t === 'nota' && !o.got && Math.abs(rz - this.zr) < this.zr * 0.12 && Math.abs(o.lane * this.L - this.x) < this.L * 0.45 && Math.abs(o.y - (this.y + 0.45)) < 0.6) {
          o.got = true;
          const [sx, sy] = this.p(o.lane * this.L, o.y, rz);
          for (let k = 0; k < 7; k++) this.fx.push({ x: sx, y: sy, vx: (Math.random() - 0.5) * 60, vy: -Math.random() * 50, life: 0.45 });
        }
      }
      this.objs = this.objs.filter((o) => !o.got && o.z + (o.len || 0) > this.dist + this.zNear * 0.6);
      this.blds = this.blds.filter((b) => b.z + b.len > this.dist + this.zNear * 0.5);
      for (const p of this.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 120 * dt; p.life -= dt; }
      this.fx = this.fx.filter((p) => p.life > 0);
    },
    // De coordenadas del mundo a la pantalla.
    p(x, y, z) {
      const s = this.f / z;
      return [W / 2 + (x - this.cam) * s, this.hy + (this.camH + this.bob - y) * s];
    },
    fog(color, z) { return mix(color, '#ffb98a', ((z - this.zr * 4) / (this.zFar - this.zr * 4)) * 0.85); },
    draw(dt, moving) {
      if (moving) this.step(Math.min(dt, 0.05));
      this.cam = this.x * 0.55;
      this.bob = moving && this.y === 0 ? Math.abs(Math.sin(this.run * 9)) * 0.05 : 0;
      ctx.drawImage(this.skyC, 0, 0);
      const [sc] = this.skyline;
      ctx.drawImage(sc, Math.round(-(sc.width - W) / 2 - this.cam * 3), this.hy - sc.height);
      // Piso: franjas que pasan (dan la sensación de velocidad), de lejos a cerca.
      const seg = this.zr * 0.5;
      const k0 = Math.floor((this.dist + this.zNear) / seg);
      const k1 = Math.ceil((this.dist + this.zFar) / seg);
      const segs = [];
      for (let k = k1; k >= k0; k--) {
        const z0 = Math.max(this.zNear, k * seg - this.dist);
        const z1 = (k + 1) * seg - this.dist;
        if (z1 > this.zNear) segs.push([k, z0, z1, this.p(0, 0, z0)[1], this.p(0, 0, z1)[1]]);
      }
      // Primero todo el pasto y después la calle encima (así no quedan rayas entre franjas).
      for (const [k, z0, , y0, y1] of segs) {
        ctx.fillStyle = this.fog(k % 2 === 0 ? '#6fae6a' : '#64a160', z0);
        ctx.fillRect(0, y1, W, y0 - y1 + 1);
      }
      for (const [k, z0, z1, y0, y1] of segs) {
        const odd = k % 2 === 0;
        const band = (xa, xb, col) => {
          const [ax0] = this.p(xa, 0, z0); const [bx0] = this.p(xb, 0, z0);
          const [ax1] = this.p(xa, 0, z1); const [bx1] = this.p(xb, 0, z1);
          poly([ax1, y1, bx1, y1, bx0, y0 + 0.8, ax0, y0 + 0.8], this.fog(col, z0));
        };
        band(-this.XB, -this.RW, odd ? '#d8cfc4' : '#cfc5b9');
        band(this.RW, this.XB, odd ? '#d8cfc4' : '#cfc5b9');
        band(-this.RW, this.RW, odd ? '#4a4a5c' : '#434355');
        band(-this.RW - 0.08 * this.L, -this.RW, '#ffffff');
        band(this.RW, this.RW + 0.08 * this.L, '#ffffff');
        if (odd) {
          band(-this.L / 2 - 0.04 * this.L, -this.L / 2 + 0.04 * this.L, '#f2e6a0');
          band(this.L / 2 - 0.04 * this.L, this.L / 2 + 0.04 * this.L, '#f2e6a0');
        }
      }
      // Edificios (de lejos a cerca).
      const vis = this.blds.filter((b) => b.z - this.dist < this.zFar).sort((a, b) => b.z - a.z);
      for (const b of vis) this.building(b);
      // Cosas en la calle y el corredor, de lejos a cerca.
      const list = this.objs.filter((o) => o.z - this.dist < this.zFar && o.z + (o.len || 0) - this.dist > this.zNear);
      list.push({ t: 'yo', z: this.dist + this.zr });
      list.sort((a, b) => b.z - a.z);
      for (const o of list) {
        if (o.t === 'yo') this.hero();
        else if (o.t === 'libro') this.book(o);
        else if (o.t === 'valla') this.fence(o);
        else this.note(o);
      }
      ctx.fillStyle = '#fff4b0';
      for (const p of this.fx) ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      // Líneas de velocidad a los costados.
      if (moving) {
        ctx.fillStyle = 'rgba(255,255,255,.35)';
        for (let k = 0; k < 6; k++) {
          const ph = (this.run * 2.2 + k / 6) % 1;
          const side = k % 2 ? 1 : -1;
          const x = W / 2 + side * W * (0.3 + ph * 0.6);
          const y = this.hy + (H - this.hy) * (0.15 + ((k * 37) % 60) / 100) * (0.6 + ph * 0.4);
          ctx.fillRect(Math.round(x), Math.round(y), Math.round(2 + ph * 8), 1);
        }
      }
    },
    building(b) {
      const z0 = Math.max(this.zNear, b.z - this.dist);
      const z1 = b.z + b.len - this.dist;
      if (z1 <= this.zNear) return;
      const xi = b.s * this.XB;
      const xo = b.s * (this.XB + b.d);
      const col = this.fog(b.c, z0);
      const dark = this.fog(shade(b.c, '#2a1d3a', 0.35), z0);
      // Cara hacia la calle.
      const [a0x, a0y] = this.p(xi, 0, z0); const [, a0t] = this.p(xi, b.h, z0);
      const [a1x, a1y] = this.p(xi, 0, z1); const [, a1t] = this.p(xi, b.h, z1);
      poly([a0x, a0y, a0x, a0t, a1x, a1t, a1x, a1y], dark);
      // Ventanas (solo en los edificios cercanos: lejos no se ven).
      if (z0 < this.zFar * 0.55) {
        const R = rng(b.seed);
        const rows = Math.max(1, Math.floor(b.h / (this.L * 0.9)));
        const cols = Math.max(1, Math.floor(b.len / (this.L * 1.1)));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const lit = R() < 0.45;
            const wz0 = b.z - this.dist + (c + 0.25) * (b.len / cols);
            const wz1 = wz0 + 0.5 * (b.len / cols);
            if (wz0 < this.zNear) continue;
            const wy0 = (r + 0.3) * (b.h / rows);
            const wy1 = wy0 + 0.45 * (b.h / rows);
            const [p0x, p0y] = this.p(xi, wy0, wz0); const [, p0t] = this.p(xi, wy1, wz0);
            const [p1x, p1y] = this.p(xi, wy0, wz1); const [, p1t] = this.p(xi, wy1, wz1);
            poly([p0x, p0y, p0x, p0t, p1x, p1t, p1x, p1y], this.fog(lit ? '#ffe39a' : '#3a3558', wz0));
          }
        }
      }
      // Frente (mira a la cámara) y techo.
      if (b.z - this.dist >= this.zNear) {
        const [f0x, f0y] = this.p(xi, 0, z0);
        const [f1x, f1t] = this.p(xo, b.h, z0);
        poly([f0x, f0y, f0x, f1t, f1x, f1t, f1x, f0y], col);
        ctx.fillStyle = this.fog('#ffffff', z0);
        ctx.globalAlpha = 0.25;
        ctx.fillRect(Math.min(f0x, f1x), f1t, Math.abs(f1x - f0x), 1);
        ctx.globalAlpha = 1;
      }
    },
    box(x, w, h, z0, z1, front, top, side) {
      const zz0 = Math.max(this.zNear, z0);
      if (z1 <= this.zNear) return;
      const xl = x - w / 2;
      const xr = x + w / 2;
      const sx = x > this.cam ? xl : xr; // se ve el costado que da a la cámara
      const [s0x, s0y] = this.p(sx, 0, zz0); const [, s0t] = this.p(sx, h, zz0);
      const [s1x, s1y] = this.p(sx, 0, z1); const [, s1t] = this.p(sx, h, z1);
      poly([s0x, s0y, s0x, s0t, s1x, s1t, s1x, s1y], this.fog(side, zz0));
      const [t0l, t0y] = this.p(xl, h, zz0); const [t0r] = this.p(xr, h, zz0);
      const [t1l, t1y] = this.p(xl, h, z1); const [t1r] = this.p(xr, h, z1);
      poly([t0l, t0y, t0r, t0y, t1r, t1y, t1l, t1y], this.fog(top, zz0));
      if (z0 >= this.zNear) {
        const [fl, fb] = this.p(xl, 0, z0); const [fr, ft] = this.p(xr, h, z0);
        poly([fl, fb, fl, ft, fr, ft, fr, fb], this.fog(front, z0));
        return [fl, ft, fr, fb];
      }
      return null;
    },
    book(o) { // un libro gigante acostado: tapa arriba, hojas al frente, lomo al costado
      const z0 = o.z - this.dist;
      const r = this.box(o.lane * this.L, this.L * 0.86, o.h, z0, z0 + o.len, '#f6ecd2', o.c[0], o.c[1]);
      if (r) {
        const [fl, ft, fr, fb] = r;
        ctx.fillStyle = this.fog(o.c[0], z0);
        ctx.fillRect(fl, ft, fr - fl, Math.max(1, (fb - ft) * 0.12));
        ctx.fillRect(fl, fb - Math.max(1, (fb - ft) * 0.12), fr - fl, Math.max(1, (fb - ft) * 0.12));
        ctx.fillStyle = this.fog('#d8ccb0', z0);
        for (let k = 1; k < 5; k++) ctx.fillRect(fl + 1, ft + ((fb - ft) * (0.12 + k * 0.15)), fr - fl - 2, 1);
      }
      const [tx, ty] = this.p(o.lane * this.L, o.h, z0 + o.len * 0.5);
      ctx.fillStyle = this.fog('#ffd76a', z0);
      const s = this.f / (z0 + o.len * 0.5);
      ctx.fillRect(tx - this.L * 0.25 * s, ty - 1, this.L * 0.5 * s, Math.max(1, s * 0.06));
    },
    fence(o) {
      const z0 = o.z - this.dist;
      if (z0 < this.zNear) return;
      const x = o.lane * this.L;
      const w = this.L * 0.9;
      const [l, b] = this.p(x - w / 2, 0, z0);
      const [r, top] = this.p(x + w / 2, 0.5, z0);
      const [, barB] = this.p(x, 0.28, z0);
      ctx.fillStyle = this.fog('#5b5b6b', z0);
      const leg = Math.max(1, (r - l) * 0.06);
      ctx.fillRect(l + (r - l) * 0.1, barB, leg, b - barB);
      ctx.fillRect(r - (r - l) * 0.1 - leg, barB, leg, b - barB);
      const n = 6;
      for (let k = 0; k < n; k++) {
        ctx.fillStyle = this.fog(k % 2 ? '#ffffff' : '#e8483f', z0);
        ctx.fillRect(l + ((r - l) * k) / n, top, (r - l) / n + 0.5, barB - top);
      }
    },
    note(o) {
      const z0 = o.z - this.dist;
      if (z0 < this.zNear) return;
      const [x, y] = this.p(o.lane * this.L, o.y, z0);
      const s = (this.f / z0) * this.L * 0.32;
      const sw = Math.abs(Math.cos(this.run * 7 + o.z)) * s;
      ctx.fillStyle = this.fog('#ffcf3a', z0);
      ctx.fillRect(x - sw / 2, y - s / 2, Math.max(1, sw), s);
      ctx.fillStyle = this.fog('#fff6c8', z0);
      ctx.fillRect(x - sw / 2, y - s / 2, Math.max(1, sw * 0.4), Math.max(1, s * 0.4));
    },
    hero() { // el corredor, de espaldas, con una mochila que es un libro
      const [gx, gy] = this.p(this.x, 0, this.zr);
      const [, hy] = this.p(this.x, this.y, this.zr);
      const u = ((this.f / this.zr) * 0.9) / 14;
      const air = this.y > 0.02;
      ctx.fillStyle = 'rgba(0,0,0,.28)';
      const sw = u * 7 * (1 - Math.min(0.6, this.y));
      ctx.fillRect(gx - sw / 2, gy - u * 0.6, sw, u * 1.2);
      const ph = Math.sin(this.run * 16);
      const lean = (this.lane * this.L - this.x) / this.L;
      const x0 = gx + lean * u * 1.5;
      const yb = hy;
      const R = (x, y, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x0 + x * u, yb - y * u, w * u, h * u); };
      // piernas
      if (air) { R(-2.2, 4, 1.8, 2.5, '#2f3e66'); R(0.4, 4, 1.8, 2.5, '#2f3e66'); } else {
        R(-2.2, 4 + Math.max(0, ph) * 1.5, 1.8, 4 - Math.max(0, ph) * 1.5, '#2f3e66');
        R(0.4, 4 + Math.max(0, -ph) * 1.5, 1.8, 4 - Math.max(0, -ph) * 1.5, '#2f3e66');
        R(-2.4, 0.9 + Math.max(0, ph) * 1.5, 2.2, 0.9, '#f4f4f4');
        R(0.2, 0.9 + Math.max(0, -ph) * 1.5, 2.2, 0.9, '#f4f4f4');
      }
      // brazos
      R(-4, 9 - ph * 0.8, 1.4, 4, '#f0b98d');
      R(2.6, 9 + ph * 0.8, 1.4, 4, '#f0b98d');
      // buzo, mochila-libro y cabeza
      R(-3, 10, 6, 6.5, '#ff7a45');
      R(-2.4, 9.4, 4.8, 4.4, '#3f7fd9');
      R(-2.4, 9.4, 0.7, 4.4, '#234a85');
      R(1.7, 9.0, 0.7, 3.6, '#f6ecd2');
      R(-1.2, 7.6, 2.4, 0.6, '#ffd76a');
      R(-2, 14, 4, 3.6, '#3b2a20');
      R(-2.4, 12.6, 0.6, 1.2, '#f0b98d');
      R(1.8, 12.6, 0.6, 1.2, '#f0b98d');
    },
  };

  /* ---------- Minijuego: Saltar ---------- */
  // Cada tanto cambia el escenario (y el juego va un poco más rápido). Los niveles no se terminan.
  const THEMES = [
    { name: 'Biblioteca', sky: ['#2a1b3d', '#6b3f6e', '#e08e83'], sun: '#ffe2a8', far: 'estantes', farC: '#5a3a62', mid: 'estantes', midC: '#3e2446', top: '#e8b36a', body: '#2b1a22', acc: '#ffcf3a' },
    { name: 'Conservatorio', sky: ['#123a63', '#3b82b8', '#a9e0ef'], sun: '#fff6c8', far: 'organo', farC: '#4f86ad', mid: 'colinas', midC: '#2f6b5c', top: '#8fd18a', body: '#1c3326', acc: '#ffe066' },
    { name: 'Imprenta', sky: ['#3b1f12', '#a2522b', '#f4bd77'], sun: '#fff0c8', far: 'ciudad', farC: '#80452a', mid: 'estantes', midC: '#5a2c17', top: '#d9a066', body: '#2a160c', acc: '#ffd9a0' },
    { name: 'Jazz de noche', sky: ['#060616', '#17174a', '#3d2a78'], moon: true, night: true, sun: '#f6f0d8', far: 'ciudad', farC: '#22224f', mid: 'ciudad', midC: '#141436', top: '#ff7ad9', body: '#0c0c20', acc: '#ff7ad9', win: '#ffd36b' },
    { name: 'Archivo', sky: ['#14301f', '#3a7350', '#b8e3a8'], sun: '#fffbe0', far: 'montes', farC: '#4f8a64', mid: 'colinas', midC: '#2d5e40', top: '#c9e27a', body: '#1a2a18', acc: '#b8ff6a' },
    { name: 'Ópera', sky: ['#2a0610', '#7a1a2a', '#f08a66'], sun: '#ffe0a0', far: 'organo', farC: '#6a1e2e', mid: 'ciudad', midC: '#3e0f1a', top: '#f2c46a', body: '#220810', acc: '#ffd27a' },
    { name: 'Rock', sky: ['#0b0b0b', '#2a1a2a', '#7a2a2a'], night: true, moon: true, sun: '#ffd0d0', far: 'montes', farC: '#2f1f2a', mid: 'ciudad', midC: '#1a1218', top: '#ff5252', body: '#0e0a0c', acc: '#ff5252', win: '#ff8a5a' },
    { name: 'Poesía', sky: ['#33285a', '#8a68b0', '#f6c2cf'], sun: '#fff3e0', far: 'montes', farC: '#7a5a9a', mid: 'colinas', midC: '#4e3a70', top: '#f6d38a', body: '#271a34', acc: '#fff07a' },
    { name: 'Laboratorio', sky: ['#04201f', '#0f5a57', '#79e0cf'], sun: '#e8fff8', far: 'organo', farC: '#1c6a64', mid: 'ciudad', midC: '#0d3f3c', top: '#7affd4', body: '#062120', acc: '#7affd4', win: '#b8fff0' },
    { name: 'Cósmico', sky: ['#03020a', '#160b3a', '#4a2380'], night: true, planet: true, sun: '#c9b8ff', far: 'montes', farC: '#2a1858', mid: 'montes', midC: '#170c36', top: '#9ad0ff', body: '#08051a', acc: '#9ad0ff' },
  ];

  // Siluetas del paisaje: se dibujan una vez por escenario (dos pantallas de ancho) y se repiten.
  function layer(kind, color, maxH, seed, th) {
    const TW = Math.round(W * 2);
    const [c, g] = offscreen(TW, maxH + 2);
    const R = rng(seed);
    const B = c.height;
    if (kind === 'estantes') {
      for (let x = 0; x < TW - 8;) {
        const unit = Math.min(TW - x - 2, 28 + Math.floor(R() * 26));
        const uh = Math.round(maxH * (0.5 + R() * 0.5));
        g.fillStyle = shade(color, '#000000', 0.3);
        g.fillRect(x, B - uh, unit, uh);
        for (let row = B - 3; row > B - uh + 6; row -= 11) {
          g.fillStyle = shade(color, '#ffffff', 0.12);
          g.fillRect(x, row, unit, 1);
          for (let bx = x + 2; bx < x + unit - 3;) {
            const bw = 2 + Math.floor(R() * 3);
            const bh = 6 + Math.floor(R() * 4);
            g.fillStyle = shade(color, R() < 0.5 ? '#ffffff' : th.acc, 0.08 + R() * 0.22);
            g.fillRect(bx, row - bh, bw, bh);
            bx += bw + (R() < 0.15 ? 2 : 0);
          }
        }
        x += unit + 3 + Math.floor(R() * 10);
      }
    } else if (kind === 'colinas') {
      const a = R() * 6;
      const b = R() * 6;
      g.fillStyle = color;
      for (let x = 0; x < TW; x++) {
        const h = maxH * (0.5 + 0.28 * Math.sin((2 * Math.PI * 2 * x) / TW + a) + 0.16 * Math.sin((2 * Math.PI * 5 * x) / TW + b));
        g.fillRect(x, Math.round(B - h), 1, Math.ceil(h));
      }
      for (let x = 8; x < TW - 8; x += 14 + Math.floor(R() * 26)) { // pinitos
        const h = maxH * (0.5 + 0.28 * Math.sin((2 * Math.PI * 2 * x) / TW + a) + 0.16 * Math.sin((2 * Math.PI * 5 * x) / TW + b));
        const th2 = 6 + Math.floor(R() * 6);
        g.fillStyle = shade(color, '#000000', 0.25);
        for (let k = 0; k < th2; k++) { const w = Math.max(1, Math.round((k / th2) * 5)); g.fillRect(x - Math.floor(w / 2), Math.round(B - h - th2 + k), w, 1); }
      }
    } else if (kind === 'ciudad') {
      for (let x = 0; x < TW - 6;) {
        const w = Math.min(TW - x - 1, 10 + Math.floor(R() * 18));
        const h = Math.round(maxH * (0.3 + R() * 0.7));
        g.fillStyle = shade(color, '#000000', R() * 0.2);
        g.fillRect(x, B - h, w, h);
        for (let wy = B - h + 3; wy < B - 3; wy += 4) {
          for (let wx = x + 2; wx < x + w - 2; wx += 3) {
            if (R() < (th.night ? 0.38 : 0.3)) {
              g.fillStyle = th.night ? (th.win || '#ffd36b') : shade(color, '#ffffff', 0.25);
              g.fillRect(wx, wy, 1, 2);
            }
          }
        }
        x += w + 1 + Math.floor(R() * 4);
      }
    } else if (kind === 'organo') {
      for (let x = 2; x < TW - 40;) {
        const n = 7 + Math.floor(R() * 5);
        for (let i = 0; i < n; i++) {
          const h = Math.round(maxH * (0.35 + 0.65 * Math.sin((Math.PI * (i + 0.5)) / n)));
          g.fillStyle = color; g.fillRect(x, B - h, 4, h);
          g.fillStyle = shade(color, '#ffffff', 0.3); g.fillRect(x, B - h, 1, h); g.fillRect(x, B - h, 4, 1);
          g.fillStyle = shade(color, '#000000', 0.45); g.fillRect(x + 1, B - h + 5, 2, 2);
          x += 5;
        }
        x += 6 + Math.floor(R() * 16);
      }
    } else { // montes
      const pts = [];
      for (let x = 0; x < TW; x += 26 + Math.floor(R() * 26)) pts.push([x, maxH * (0.45 + R() * 0.55)]);
      pts.push([TW, pts[0][1]]);
      for (let k = 0; k + 1 < pts.length; k++) {
        const [x0, h0] = pts[k];
        const [x1, h1] = pts[k + 1];
        const mid = (x0 + x1) / 2;
        const valley = Math.min(h0, h1) * 0.45;
        for (let x = x0; x < x1; x++) {
          const h = x < mid ? h0 + (valley - h0) * ((x - x0) / (mid - x0)) : valley + (h1 - valley) * ((x - mid) / (x1 - mid));
          g.fillStyle = color; g.fillRect(x, Math.round(B - h), 1, Math.ceil(h));
          const peak = Math.max(h0, h1);
          if (h > peak * 0.82) { g.fillStyle = shade(color, '#ffffff', 0.45); g.fillRect(x, Math.round(B - h), 1, Math.ceil(h - peak * 0.82)); }
        }
      }
    }
    return c;
  }

  const GAME = {
    ready: false,
    reset() {
      this.y = 0; this.vy = 0; this.jumps = 0; this.items = []; this.dist = 0; this.next = 80;
      this.passed = 0; this.base = 0; this.need = 10; this.level = 1; this.combo = 0;
      this.hurt = 0; this.flash = ''; this.fx = []; this.spin = 0; this.squash = 0; this.shake = 0;
      this.best = +LS('mejor-nivel') || 1;
      this.art = null; this.ready = true;
    },
    theme() { return THEMES[(this.level - 1) % THEMES.length]; },
    levelName() { const c = Math.floor((this.level - 1) / THEMES.length); return `${this.theme().name}${c ? ` ${c + 1}` : ''}`; },
    speed() { return Math.min(200, 85 * (1 + 0.07 * (this.level - 1))); },
    burst(x, y, n, colors, spread = 60) {
      for (let k = 0; k < n; k++) {
        const a = Math.random() * Math.PI * 2;
        const v = spread * (0.4 + Math.random() * 0.6);
        this.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 20, life: 0.5 + Math.random() * 0.3, c: colors[k % colors.length] });
      }
    },
    jump() {
      if (!st.playing) return;
      const gy = GEO.gy;
      if (this.y === 0) {
        this.vy = 230; this.jumps = 1;
        this.burst(GEO.heroX + 6, gy, 4, ['#d9cbb8', '#bfae98'], 25);
      } else if (this.jumps < 2) {
        this.vy = 200; this.jumps = 2; this.spin = 1;
        this.burst(GEO.heroX + 6, gy - this.y - 6, 8, ['#ffffff', this.theme().acc], 45);
      }
    },
    spawn() {
      const L = this.level;
      const pool = ['libros', 'libros', 'tintero'];
      if (L >= 3) pool.push('metronomo');
      if (L >= 5) pool.push('nota-alta', 'nota-alta');
      if (L >= 7) pool.push('torre');
      const kind = pool[Math.floor(Math.random() * pool.length)];
      const sizes = { libros: [13, 6 * (1 + Math.floor(Math.random() * Math.min(3, 1 + L / 2)))], tintero: [10, 11], metronomo: [11, 16], torre: [13, 30], 'nota-alta': [9, 10] };
      const [w, h] = sizes[kind];
      const x = W + 6;
      this.items.push({ kind, x, w, h, fly: kind === 'nota-alta' ? 18 + Math.random() * 10 : 0, seed: Math.floor(Math.random() * 1e9) });
      // Notas doradas: en arco sobre el obstáculo (se agarran saltando) o en fila por el piso.
      const r = Math.random();
      if (kind !== 'nota-alta' && r < 0.45) {
        const top = Math.min(32, h + 12);
        [[-16, top - 12], [w / 2 - 3, top], [w + 10, top - 12]].forEach(([dx, fly]) => this.items.push({ kind: 'oro', x: x + dx, w: 7, h: 9, fly: Math.max(3, fly) }));
      } else if (r < 0.8) {
        for (let k = 0; k < 3; k++) this.items.push({ kind: 'oro', x: x + w + 34 + k * 13, w: 7, h: 9, fly: 2 });
      }
      const sp = this.speed();
      // Siempre se puede pasar: el espacio alcanza para un salto y se achica de a poco con el nivel.
      this.next = sp * (Math.max(0.85, 1.7 - L * 0.06) + Math.random() * 0.9) + 20;
    },
    update(dt) {
      const speed = this.speed();
      this.dist += speed * dt;
      this.next -= speed * dt;
      if (this.next <= 0) this.spawn();
      const wasAir = this.y > 0;
      this.vy -= 700 * dt;
      this.y = Math.max(0, this.y + this.vy * dt);
      if (this.y === 0) {
        if (wasAir) { this.squash = 0.12; this.burst(GEO.heroX + 6, GEO.gy, 5, ['#d9cbb8', '#bfae98'], 30); }
        this.vy = Math.max(0, this.vy); this.jumps = 0;
      }
      this.spin = Math.max(0, this.spin - dt * 2.4);
      this.squash = Math.max(0, this.squash - dt);
      this.shake = Math.max(0, this.shake - dt);
      if (this.hurt > 0) this.hurt -= dt;
      const px = GEO.heroX + 1;
      const pw = 10;
      const ph = 12;
      for (const it of this.items) {
        it.x -= speed * dt;
        const overlapX = it.x < px + pw && it.x + it.w > px;
        const overlapY = this.y < it.fly + it.h && this.y + ph > it.fly;
        if (!it.done && overlapX && overlapY) {
          it.done = true;
          if (it.kind === 'oro') {
            it.gone = true;
            session.notes++;
            this.burst(it.x + 3, GEO.gy - it.fly - 5, 9, ['#ffe066', '#ffffff', '#ffb02e'], 55);
            popPlus(it.x + 3, GEO.gy - it.fly - 12);
          } else if (this.hurt <= 0) {
            this.hurt = 1; this.combo = 0; this.shake = 0.25;
          }
        }
        if (!it.passed && it.x + it.w < px && it.kind !== 'oro') {
          it.passed = true;
          if (!it.done) { this.combo++; this.passed++; }
          if (this.passed >= this.need) { // cada nivel pide un poco más que el anterior
            this.level++;
            this.base = this.passed;
            this.need = this.passed + 10 + 2 * this.level;
            this.flash = `Nivel ${this.level} · ${this.levelName()}`;
            this.burst(W / 2, GEO.gy * 0.4, 24, ['#ffe066', '#ff7ad9', '#7affd4', '#ffffff'], 90);
            if (this.level > this.best) { this.best = this.level; LS('mejor-nivel', this.level); }
          }
        }
      }
      this.items = this.items.filter((it) => it.x > -24 && !it.gone);
      for (const p of this.fx) { p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 160 * dt; p.life -= dt; }
      this.fx = this.fx.filter((p) => p.life > 0);
    },
    ensureArt() {
      const th = this.theme();
      const key = `${th.name}|${W}x${H}|${GEO.gy}`;
      if (this.art?.key === key) return;
      const gy = GEO.gy;
      const [sky, g] = offscreen(W, gy);
      const gr = g.createLinearGradient(0, 0, 0, gy);
      gr.addColorStop(0, th.sky[0]); gr.addColorStop(0.55, th.sky[1]); gr.addColorStop(1, th.sky[2]);
      g.fillStyle = gr; g.fillRect(0, 0, W, gy);
      const sx = W * 0.74;
      const sy = gy * 0.3;
      const r = Math.max(6, gy * 0.11);
      const glow = g.createRadialGradient(sx, sy, r * 0.6, sx, sy, r * 3.2);
      glow.addColorStop(0, `${th.sun}88`); glow.addColorStop(1, `${th.sun}00`);
      g.fillStyle = glow; g.fillRect(0, 0, W, gy);
      g.fillStyle = th.sun;
      g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill();
      if (th.moon) {
        g.fillStyle = shade(th.sun, '#000000', 0.12);
        g.beginPath(); g.arc(sx - r * 0.3, sy + r * 0.2, r * 0.22, 0, Math.PI * 2); g.fill();
        g.beginPath(); g.arc(sx + r * 0.35, sy - r * 0.3, r * 0.14, 0, Math.PI * 2); g.fill();
      }
      if (th.planet) {
        g.strokeStyle = shade(th.sun, '#ffffff', 0.4); g.lineWidth = 1;
        g.beginPath(); g.ellipse(sx, sy, r * 1.9, r * 0.45, -0.3, 0, Math.PI * 2); g.stroke();
      }
      const [ground, gg] = offscreen(W, H - gy);
      const gb = gg.createLinearGradient(0, 0, 0, H - gy);
      gb.addColorStop(0, th.body); gb.addColorStop(1, shade(th.body, '#000000', 0.55));
      gg.fillStyle = gb; gg.fillRect(0, 0, W, H - gy);
      gg.fillStyle = th.top; gg.fillRect(0, 0, W, 2);
      gg.fillStyle = shade(th.top, '#000000', 0.45); gg.fillRect(0, 2, W, 1);
      const seed = this.level * 977;
      const R = rng(seed);
      this.art = {
        key, sky, ground,
        far: layer(th.far, th.farC, Math.round(gy * 0.5), seed + 1, th),
        mid: layer(th.mid, th.midC, Math.round(gy * 0.3), seed + 2, th),
        stars: th.night ? Array.from({ length: 40 }, () => ({ x: Math.floor(R() * W), y: Math.floor(R() * gy * 0.6), ph: R() * 6, sp: 1 + R() * 3 })) : [],
        motes: Array.from({ length: 12 }, () => ({ x: R() * W, y: R() * gy * 0.85, v: 4 + R() * 10, ph: R() * 6, note: R() < 0.35 })),
      };
      root.style.setProperty('--acc', th.acc);
    },
    draw() {
      this.ensureArt();
      const th = this.theme();
      const A = this.art;
      const gy = GEO.gy;
      ctx.save();
      if (this.shake > 0) ctx.translate(Math.round(Math.random() * 4 - 2), Math.round(Math.random() * 2 - 1));
      ctx.drawImage(A.sky, 0, 0);
      for (const s of A.stars) {
        ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(t * s.sp + s.ph));
        ctx.fillStyle = '#ffffff'; ctx.fillRect(s.x, s.y, 1, 1);
      }
      ctx.globalAlpha = 1;
      const tile = (c, par) => {
        const off = Math.floor((this.dist * par) % c.width);
        ctx.drawImage(c, -off, gy - c.height);
        ctx.drawImage(c, c.width - off, gy - c.height);
      };
      tile(A.far, 0.12);
      // Motitas (y notitas) que flotan: le dan vida al aire.
      ctx.fillStyle = th.acc;
      for (const m of A.motes) {
        const x = (((m.x - t * m.v - this.dist * 0.2) % W) + W) % W;
        const y = m.y + Math.sin(t * 1.5 + m.ph) * 3;
        ctx.globalAlpha = 0.45;
        if (m.note) { ctx.fillRect(Math.round(x), Math.round(y) + 3, 2, 2); ctx.fillRect(Math.round(x) + 1, Math.round(y), 1, 4); } else ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
      }
      ctx.globalAlpha = 1;
      tile(A.mid, 0.35);
      ctx.drawImage(A.ground, 0, gy);
      ctx.fillStyle = shade(th.top, th.body, 0.55);
      for (let x = -(this.dist % 18); x < W; x += 18) ctx.fillRect(Math.round(x), gy + 1, 5, 1); // el piso corre
      for (const it of this.items) drawItem(it, gy, th);
      drawHero(GEO.heroX, gy, this);
      for (const p of this.fx) {
        ctx.globalAlpha = Math.min(1, p.life * 2.5);
        ctx.fillStyle = p.c; ctx.fillRect(Math.round(p.x), Math.round(p.y), 2, 2);
      }
      ctx.globalAlpha = 1;
      if (this.hurt > 0.75) { ctx.fillStyle = `rgba(255,70,70,${((this.hurt - 0.75) * 1.2).toFixed(2)})`; ctx.fillRect(0, 0, W, H); }
      ctx.restore();
    },
  };

  // El personaje: un libro con cara, patitas y un señalador que flamea.
  function drawHero(x, gy, g) {
    const air = g.y > 0;
    const sw = Math.max(4, 11 - g.y / 5);
    ctx.fillStyle = 'rgba(0,0,0,.35)';
    ctx.fillRect(Math.round(x + 6 - sw / 2), gy + 1, Math.round(sw), 2);
    if (g.hurt > 0 && Math.floor(t * 14) % 2) return; // titila al chocar
    ctx.save();
    ctx.translate(Math.round(x + 6), Math.round(gy - g.y));
    const sy = g.squash > 0 ? 0.78 : air && g.vy > 60 ? 1.12 : 1;
    if (g.spin > 0) { ctx.translate(0, -7); ctx.rotate(-(1 - g.spin) * Math.PI * 2); ctx.translate(0, 7); }
    ctx.scale(2 - sy, sy);
    const P = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(px, py, w, h); };
    const run = air ? 0 : Math.floor(t * 14) % 4;
    // patitas
    P(-4, run === 1 ? -3 : -2, 2, run === 1 ? 2 : 2, '#3a2a1a');
    P(2, run === 3 ? -3 : -2, 2, 2, '#3a2a1a');
    // tapa con borde, lomo y hojas
    P(-6, -14, 12, 12, '#6e1f24');
    P(-5, -13, 10, 10, '#e2504c');
    P(-5, -13, 2, 10, '#b13a38');
    P(-5, -11, 2, 1, '#ffd76a'); P(-5, -6, 2, 1, '#ffd76a');
    P(4, -13, 1, 10, '#fff3d6');
    // cara
    const blink = (t % 3.4) < 0.12;
    if (blink) { P(-2, -9, 2, 1, '#1b1b1b'); P(1, -9, 2, 1, '#1b1b1b'); } else {
      P(-2, -10, 2, 2, '#ffffff'); P(1, -10, 2, 2, '#ffffff');
      P(-1, -9, 1, 1, '#1b1b1b'); P(2, -9, 1, 1, '#1b1b1b');
    }
    P(-3, -7, 1, 1, '#ff9aa8'); P(3, -7, 1, 1, '#ff9aa8');
    P(-1, -6, 3, 1, '#7a1f22');
    // señalador
    const wave = Math.round(Math.sin(t * 12));
    P(-1, -15, 1, 2, '#ffd76a'); P(-2, -16 + wave, 1, 1, '#ffd76a'); P(-3, -16, 1, 1, '#ffd76a');
    ctx.restore();
  }

  function drawItem(it, gy, th) {
    const x = Math.round(it.x);
    const y = Math.round(gy - it.fly - it.h);
    const P = (px, py, w, h, c) => { ctx.fillStyle = c; ctx.fillRect(x + px, y + py, w, h); };
    if (it.kind === 'libros' || it.kind === 'torre') {
      const R = rng(it.seed);
      for (let k = 0; k < it.h; k += 6) {
        const [c, d] = BOOKS[Math.floor(R() * BOOKS.length)];
        const off = Math.floor(R() * 3) - 1;
        const bw = it.w - 1 - Math.floor(R() * 2);
        const by = it.h - k - 6;
        P(off, by, bw, 5, d);
        P(off, by, bw, 4, c);
        P(off + 1, by + 1, bw - 3, 1, 'rgba(255,255,255,.45)');
        P(off + bw - 2, by, 1, 4, '#f6ecd2');
      }
    } else if (it.kind === 'tintero') {
      P(1, 4, it.w - 2, it.h - 4, '#14204a');
      P(2, 5, it.w - 4, it.h - 6, '#24387a');
      P(3, 6, 1, 3, 'rgba(255,255,255,.6)');
      P(3, 1, it.w - 6, 3, '#14204a');
      P(6, -6, 1, 7, '#f2ece0'); P(7, -7, 1, 3, '#f2ece0'); P(5, -4, 1, 2, '#d8d0c0');
    } else if (it.kind === 'metronomo') {
      for (let r = 0; r < it.h; r++) {
        const half = Math.max(1, Math.round(((r + 2) / (it.h + 2)) * it.w / 2));
        P(Math.round(it.w / 2) - half, r, half * 2, 1, r === 0 || r === it.h - 1 ? '#4a2c14' : '#8a5a2b');
      }
      P(2, it.h - 4, it.w - 4, 2, '#f0e0c0');
      const sw = Math.round(Math.sin(t * 6) * 3);
      ctx.fillStyle = '#f6eedd';
      for (let k = 0; k < it.h - 6; k++) ctx.fillRect(x + Math.round(it.w / 2 + (sw * (it.h - 6 - k)) / (it.h - 6)), y + 2 + k, 1, 1);
    } else if (it.kind === 'nota-alta') { // nota desafinada: no saltes cuando pasa
      const wob = Math.round(Math.sin(t * 8 + it.seed) * 1.5);
      ctx.fillStyle = '#5a1e6e'; ctx.fillRect(x - 1, y + wob + 5, 6, 5);
      ctx.fillStyle = '#b04ad0'; ctx.fillRect(x, y + wob + 6, 4, 3); ctx.fillRect(x + 4, y + wob - 1, 1, 8); ctx.fillRect(x + 5, y + wob - 1, 3, 2);
      ctx.fillStyle = '#ffffff'; ctx.fillRect(x + 1, y + wob + 7, 1, 1);
    } else if (it.kind === 'oro') { // nota dorada que gira
      const bob = Math.round(Math.sin(t * 4 + it.x * 0.1) * 1.5);
      const s = Math.abs(Math.cos(t * 5 + it.x * 0.05));
      const cx = x + 3;
      const w = Math.max(1, Math.round(4 * s));
      ctx.fillStyle = '#a8701a'; ctx.fillRect(cx - Math.ceil(w / 2) - 1, y + bob + 5, w + 2, 4);
      ctx.fillStyle = '#ffd84a'; ctx.fillRect(cx - Math.ceil(w / 2), y + bob + 5, w, 3);
      ctx.fillRect(cx + Math.floor(w / 2), y + bob, 1, 7); ctx.fillRect(cx + Math.floor(w / 2), y + bob, 3, 1);
      ctx.fillStyle = '#fff6c8'; ctx.fillRect(cx - Math.ceil(w / 2), y + bob + 5, 1, 1);
    }
  }

  // "+1" que sube y se desvanece donde agarraste la nota (en HTML: se ve nítido).
  function popPlus(xg, yg) {
    const el = document.createElement('div');
    el.className = 'tdah-plus';
    el.textContent = '+1';
    el.style.left = `${Math.round(xg * GEO.scale)}px`;
    el.style.top = `${Math.round(yg * GEO.scale)}px`;
    root.append(el);
    el.addEventListener('animationend', () => el.remove());
    const pts = root.querySelector('.tdah-points');
    pts.querySelector('b').textContent = session.notes;
    pts.classList.remove('bump'); void pts.offsetWidth; pts.classList.add('bump');
  }

  /* ---------- Minijuego: Palabras (cazar la palabra cuando suena) ---------- */
  const HUNT = {
    reset() { this.target = null; this.streak = 0; this.best = +LS('mejor-palabras') || 0; this.seen = false; this.msg = 'Escuchá y tocá la palabra cuando aparezca en la lectura.'; },
    pick() {
      const list = words(st.text);
      const now = Math.max(0, currentWord(list));
      const pools = [[st.text, now + 3], ...st.upcoming.slice(0, 2).map((s) => [s, 0])];
      const cands = [];
      for (const [sent, from] of pools) {
        words(sent).forEach((w, i) => {
          const n = norm(w);
          if (i >= from && n.length >= 5 && !STOP.has(n)) cands.push({ sentence: sent, i, word: w.replace(/[^\p{L}\p{N}]/gu, '') });
        });
        if (cands.length >= 3) break;
      }
      this.target = cands.length ? cands[Math.floor(Math.random() * Math.min(cands.length, 4))] : null;
      this.seen = false;
      this.render();
    },
    live(i) { return this.target && st.text === this.target.sentence && i >= this.target.i - 1 && i <= this.target.i + 3; },
    tick(i) {
      if (!st.text) return;
      if (!this.target) { this.pick(); return; }
      const inPool = st.text === this.target.sentence || st.upcoming.includes(this.target.sentence);
      if (st.text === this.target.sentence) this.seen = true;
      if (this.seen && (st.text !== this.target.sentence || i > this.target.i + 3)) {
        this.streak = 0; this.msg = `Se te pasó «${this.target.word}». ¡Va otra!`; this.pick();
      } else if (!inPool) this.pick();
    },
    tap() {
      if (!this.target) return;
      const list = words(st.text);
      const i = currentWord(list);
      if (this.live(i)) {
        this.streak++;
        session.hunt += 10 + 5 * (this.streak - 1);
        if (session.hunt > this.best) { this.best = session.hunt; LS('mejor-palabras', session.hunt); }
        this.msg = this.streak > 2 ? `¡Bien! Racha de ${this.streak} 🔥` : '¡La cazaste! 🎯';
        root.querySelector('.tdah-target')?.classList.add('hit');
        setTimeout(() => this.pick(), 450);
      } else {
        this.msg = 'Todavía no… escuchá 👂';
        const b = root.querySelector('.tdah-target');
        b?.classList.remove('shake'); void b?.offsetWidth; b?.classList.add('shake');
      }
      this.render(true);
    },
    render(onlyText) {
      const box = root.querySelector('.tdah-hunt');
      if (!onlyText) {
        box.replaceChildren();
        const tip = document.createElement('p');
        tip.className = 'tdah-tip';
        const b = document.createElement('button');
        b.className = 'tdah-target';
        b.type = 'button';
        b.textContent = this.target ? this.target.word : '…';
        b.setAttribute('aria-label', this.target ? `Tocá cuando escuches: ${this.target.word}` : 'Esperando la próxima palabra');
        b.onclick = (e) => { e.stopPropagation(); this.tap(); };
        const score = document.createElement('p');
        score.className = 'tdah-score';
        box.append(tip, b, score);
      }
      box.querySelector('.tdah-tip').textContent = this.msg;
      box.querySelector('.tdah-score').textContent = `${session.hunt} puntos · racha ${this.streak} · récord ${this.best}`;
    },
  };

  /* ---------- Escenarios nuevos del fondo ---------- */
  // Fondo quieto: un degradé suave que se dibuja una sola vez (nada se mueve).
  S.estatico = {
    init() { this.key = ''; },
    draw() {
      const key = `${W}x${H}`;
      if (this.key === key) return;
      this.key = key;
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1d2536'); g.addColorStop(1, '#2c2339');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    },
  };

  // Lluvia sobre una ventana: luces de la ciudad desenfocadas detrás del vidrio y gotas que resbalan.
  S.lluvia = {
    init() {
      const r = rng(7);
      const [c, g] = offscreen(W, H);
      const grad = g.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0c1322'); grad.addColorStop(0.7, '#1a2338'); grad.addColorStop(1, '#2a2436');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      // Edificios lejanos con ventanas encendidas.
      for (let x = 0; x < W;) {
        const bw = Math.round(10 + r() * 22);
        const bh = Math.round(H * (0.18 + r() * 0.3));
        g.fillStyle = shade('#121a2c', '#1c2640', r());
        g.fillRect(x, H - bh, bw, bh);
        for (let wy = H - bh + 3; wy < H - 4; wy += 5) for (let wx = x + 2; wx < x + bw - 2; wx += 4) {
          if (r() < 0.32) { g.fillStyle = r() < 0.7 ? '#f3c66b' : '#9fd3ff'; g.globalAlpha = 0.35 + r() * 0.4; g.fillRect(wx, wy, 2, 2); }
        }
        g.globalAlpha = 1;
        x += bw + Math.round(r() * 4);
      }
      // Luces grandes y borrosas (como fuera de foco).
      for (let k = 0; k < 26; k++) {
        g.globalAlpha = 0.08 + r() * 0.14;
        g.fillStyle = ['#ffb35c', '#ff6f91', '#7ad3ff', '#ffe08a'][k % 4];
        g.beginPath(); g.arc(r() * W, H * (0.35 + r() * 0.6), 4 + r() * 12, 0, Math.PI * 2); g.fill();
      }
      g.globalAlpha = 1;
      this.bg = c;
      this.beads = Array.from({ length: Math.round(W * H / 260) }, () => ({ x: r() * W, y: r() * H, s: r() < 0.85 ? 1 : 2 }));
      this.drops = [];
      this.streaks = Array.from({ length: 40 }, () => ({ x: r() * W, y: r() * H, l: 3 + r() * 6 }));
    },
    draw(dt, moving) {
      ctx.drawImage(this.bg, 0, 0);
      // Lluvia de afuera (rayitas finas).
      ctx.fillStyle = 'rgba(180,200,235,.22)';
      for (const s of this.streaks) {
        if (moving) { s.y += dt * 160; s.x -= dt * 25; if (s.y > H) { s.y = -s.l; s.x = Math.random() * (W + 30); } }
        for (let k = 0; k < s.l; k++) ctx.fillRect(Math.round(s.x - k * 0.15), Math.round(s.y + k), 1, 1);
      }
      // Gotitas quietas en el vidrio.
      for (const b of this.beads) {
        ctx.fillStyle = 'rgba(200,220,255,.28)'; ctx.fillRect(Math.round(b.x), Math.round(b.y), b.s, b.s);
        ctx.fillStyle = 'rgba(255,255,255,.5)'; ctx.fillRect(Math.round(b.x), Math.round(b.y), 1, 1);
      }
      // Gotas que resbalan, dejando un caminito.
      if (moving && this.drops.length < 7 && Math.random() < dt * 1.4) this.drops.push({ x: Math.random() * W, y: Math.random() * H * 0.4, v: 4, trail: [] });
      for (const d of this.drops) {
        if (moving) {
          d.v = Math.min(70, d.v + dt * (20 + Math.random() * 30));
          d.y += d.v * dt;
          d.x += (Math.random() - 0.5) * 0.6;
          if (!d.trail.length || d.y - d.trail[d.trail.length - 1][1] > 3) d.trail.push([d.x, d.y]);
          if (d.trail.length > 30) d.trail.shift();
        }
        ctx.fillStyle = 'rgba(200,220,255,.22)';
        for (const [x, y] of d.trail) ctx.fillRect(Math.round(x), Math.round(y), 1, 1);
        ctx.fillStyle = 'rgba(210,230,255,.55)'; ctx.fillRect(Math.round(d.x) - 1, Math.round(d.y) - 1, 3, 3);
        ctx.fillStyle = '#fff'; ctx.fillRect(Math.round(d.x), Math.round(d.y) - 1, 1, 1);
      }
      this.drops = this.drops.filter((d) => d.y < H + 4);
      // Marco de la ventana.
      const f = Math.max(3, Math.round(W * 0.025));
      ctx.fillStyle = '#2b1d16';
      ctx.fillRect(0, 0, W, f); ctx.fillRect(0, H - f, W, f); ctx.fillRect(0, 0, f, H); ctx.fillRect(W - f, 0, f, H);
      ctx.fillRect(Math.round(W / 2 - f / 2), 0, f, H); ctx.fillRect(0, Math.round(H * 0.42), W, f);
      ctx.fillStyle = '#4a3325';
      ctx.fillRect(Math.round(W / 2 - f / 2), 0, 1, H); ctx.fillRect(0, Math.round(H * 0.42), W, 1);
    },
  };

  // Chimenea navideña en 8 bits: fuego de píxeles, medias colgadas, guirnalda y un arbolito con luces.
  const FIRE = ['#07070b', '#1f0707', '#2f0f07', '#470f07', '#571707', '#671f07', '#771f07', '#8f2707', '#9f2f07', '#af3f07', '#bf4707',
    '#c74707', '#df4f07', '#df5707', '#d75f07', '#d7670f', '#cf6f0f', '#cf770f', '#cf7f0f', '#cf8717', '#c78717', '#c78f17', '#c7971f',
    '#bf9f1f', '#bfa727', '#bfaf2f', '#b7b72f', '#cfcf6f', '#efefc7', '#ffffff'];
  S.chimenea = {
    init() {
      const r = rng(25);
      const [c, g] = offscreen(W, H);
      const floor = Math.round(H * 0.8);
      // Pared con papel a rayas y zócalo; piso de madera.
      for (let x = 0; x < W; x += 6) { g.fillStyle = (x / 6) % 2 ? '#5a1f24' : '#62252a'; g.fillRect(x, 0, 6, floor); }
      g.fillStyle = '#3b1518'; g.fillRect(0, floor - 4, W, 4);
      for (let y = floor; y < H; y += 5) { g.fillStyle = (y / 5) % 2 ? '#6b4426' : '#76502e'; g.fillRect(0, y, W, 5); }
      g.fillStyle = '#5a381f'; for (let y = floor; y < H; y += 5) for (let x = (y * 7) % 23; x < W; x += 23) g.fillRect(x, y, 1, 5);
      // Ventana con nieve (arriba a la izquierda).
      const wx = Math.round(W * 0.06), wy = Math.round(H * 0.1), ww = Math.round(W * 0.2), wh = Math.round(H * 0.2);
      g.fillStyle = '#0d1a33'; g.fillRect(wx, wy, ww, wh);
      g.fillStyle = '#e9eef5'; g.fillRect(wx, wy + wh - 3, ww, 3);
      g.fillStyle = '#3b2416'; g.fillRect(wx - 2, wy - 2, ww + 4, 2); g.fillRect(wx - 2, wy + wh, ww + 4, 3); g.fillRect(wx - 2, wy, 2, wh); g.fillRect(wx + ww, wy, 2, wh);
      g.fillRect(wx + Math.round(ww / 2) - 1, wy, 2, wh);
      this.win = { x: wx, y: wy, w: ww, h: wh };
      // Chimenea de ladrillo.
      const fw = Math.round(Math.min(W * 0.56, 140)), fh = Math.round(H * 0.3);
      const fx = Math.round((W - fw) / 2), fy = floor - fh;
      for (let y = fy; y < floor; y += 4) for (let x = fx - ((y / 4) % 2 ? 4 : 0); x < fx + fw; x += 8) {
        g.fillStyle = shade('#8c3b2a', '#a5492f', r()); g.fillRect(Math.max(fx, x), y, Math.min(7, fx + fw - Math.max(fx, x)), 3);
      }
      const ow = Math.round(fw * 0.6), oh = Math.round(fh * 0.62);
      const ox = Math.round(fx + (fw - ow) / 2), oy = floor - oh;
      g.fillStyle = '#120806'; g.fillRect(ox, oy, ow, oh);
      g.fillStyle = '#3a2a22'; g.fillRect(fx - 6, fy - 6, fw + 12, 6); // repisa
      g.fillStyle = '#4d3a2f'; g.fillRect(fx - 6, fy - 6, fw + 12, 1);
      // Troncos.
      g.fillStyle = '#4a2c17'; g.fillRect(ox + 4, floor - 5, ow - 8, 4);
      g.fillStyle = '#5e3a1e'; g.fillRect(ox + 8, floor - 8, ow - 16, 3);
      this.fire = { x: ox + 2, y: oy + 4, w: ow - 4, h: oh - 9 };
      // Medias.
      const n = 3;
      this.socks = [];
      for (let k = 0; k < n; k++) {
        const sx = Math.round(fx + fw * (0.2 + k * 0.3)) - 4, sy = fy;
        g.fillStyle = ['#c62f3a', '#2f8f4e', '#c62f3a'][k]; g.fillRect(sx, sy + 3, 8, 12); g.fillRect(sx - 4, sy + 11, 8, 5);
        g.fillStyle = '#f2f2f2'; g.fillRect(sx - 1, sy, 10, 4);
      }
      // Arbolito a la derecha, con regalos.
      const tx = Math.round(W * 0.86), tb = floor;
      const th = Math.round(H * 0.42);
      for (let y = 0; y < th; y++) {
        const half = Math.round((y % Math.round(th / 3)) * 0.55 + y * 0.18) + 1;
        g.fillStyle = y % 3 ? '#1f6b3a' : '#2a8048';
        g.fillRect(tx - half, tb - th - 6 + y, half * 2, 1);
      }
      g.fillStyle = '#5a381f'; g.fillRect(tx - 2, tb - 6, 4, 6);
      g.fillStyle = '#ffd84a'; g.fillRect(tx - 1, tb - th - 9, 3, 3);
      const gifts = [['#3f7fd9', '#ffd84a'], ['#d9534f', '#f2f2f2'], ['#9b59b6', '#5ee6a8']];
      gifts.forEach(([a, b], k) => { const gx = tx - 14 + k * 10, s = 7 + (k % 2) * 2; g.fillStyle = a; g.fillRect(gx, tb - s, s, s); g.fillStyle = b; g.fillRect(gx + Math.floor(s / 2), tb - s, 1, s); g.fillRect(gx, tb - s + 2, s, 1); });
      this.lights = Array.from({ length: 16 }, () => { const y = Math.round(r() * (th - 10)) + 6; const half = Math.round((y % Math.round(th / 3)) * 0.55 + y * 0.18); return { x: tx + Math.round((r() * 2 - 1) * half * 0.85), y: tb - th - 6 + y, c: ['#ff5d5d', '#ffd84a', '#7ad3ff', '#5ee6a8'][Math.floor(r() * 4)], p: r() * 6 }; });
      this.garland = Array.from({ length: Math.round(fw / 7) }, (_, k) => ({ x: fx - 4 + k * 7 + 3, y: fy - 3 + Math.round(Math.sin(k / 2) * 2) + 4, c: ['#ff5d5d', '#ffd84a', '#7ad3ff', '#5ee6a8'][k % 4], p: k }));
      this.bg = c;
      this.cols = Math.max(8, Math.round(this.fire.w / 2));
      this.rows = Math.max(8, Math.round(this.fire.h / 2));
      this.heat = new Uint8Array(this.cols * this.rows);
      this.decay = Math.max(1.4, 2.4 * FIRE.length / this.rows);
      for (let x = 0; x < this.cols; x++) this.heat[(this.rows - 1) * this.cols + x] = FIRE.length - 1;
      this.snow = Array.from({ length: 14 }, () => ({ x: r() * this.win.w, y: r() * this.win.h }));
      this.acc = 0;
    },
    spread() { // el algoritmo de fuego clásico de los juegos de los 90
      const { cols, rows, heat } = this;
      for (let x = 0; x < cols; x++) for (let y = 1; y < rows; y++) {
        const src = y * cols + x;
        const v = heat[src];
        if (!v) { heat[src - cols] = 0; continue; }
        const rnd3 = Math.floor(Math.random() * 3);
        const dst = src - cols - rnd3 + 1;
        const decay = (Math.random() * this.decay) | 0; // así las llamas se apagan antes de llegar arriba
        heat[Math.max(0, dst)] = Math.max(0, v - decay);
      }
    },
    draw(dt, moving) {
      ctx.drawImage(this.bg, 0, 0);
      this.acc += moving ? dt : 0;
      while (this.acc > 1 / 20) { this.acc -= 1 / 20; this.spread(); }
      const { x: fx, y: fy, w: fw, h: fh } = this.fire;
      const cw = fw / this.cols, chh = fh / this.rows;
      for (let y = 0; y < this.rows; y++) for (let x = 0; x < this.cols; x++) {
        const v = this.heat[y * this.cols + x];
        if (v < 2) continue;
        ctx.fillStyle = FIRE[v];
        ctx.fillRect(Math.floor(fx + x * cw), Math.floor(fy + y * chh), Math.ceil(cw), Math.ceil(chh));
      }
      // Resplandor sobre el piso.
      ctx.globalAlpha = 0.1 + (moving ? Math.random() * 0.05 : 0.02);
      ctx.fillStyle = '#ff8a2a'; ctx.fillRect(0, Math.round(H * 0.8), W, H);
      ctx.globalAlpha = 1;
      const blink = (p) => (Math.sin(t * 2.2 + p) > -0.2);
      for (const l of [...this.lights, ...this.garland]) { if (blink(l.p)) { ctx.fillStyle = l.c; ctx.fillRect(l.x, l.y, 2, 2); } }
      // Nieve en la ventana.
      ctx.fillStyle = '#ffffff';
      for (const s of this.snow) {
        if (moving) { s.y += dt * 8; s.x += Math.sin(t + s.y) * dt * 3; if (s.y > this.win.h - 3) { s.y = 0; s.x = Math.random() * this.win.w; } }
        ctx.fillRect(this.win.x + Math.round(s.x), this.win.y + Math.round(s.y), 1, 1);
      }
    },
  };

  // Viaje en tren: el paisaje pasa por la ventanilla a distintas velocidades.
  S.tren = {
    init() { this.x = 0; this.poles = 0; },
    hill(x, seed, amp, freq) { return amp * (0.55 * Math.sin(x * freq + seed) + 0.3 * Math.sin(x * freq * 2.3 + seed * 2) + 0.15 * Math.sin(x * freq * 5.1 + seed * 3)); },
    draw(dt, moving) {
      if (moving) this.x += dt;
      const wx = Math.round(W * 0.08), wy = Math.round(H * 0.16), ww = W - wx * 2, wh = Math.round(H * 0.5);
      const bob = moving ? Math.round(Math.sin(t * 9) * 0.6) : 0;
      ctx.save();
      ctx.beginPath(); ctx.rect(wx, wy, ww, wh); ctx.clip();
      const top = wy + bob;
      const g = ctx.createLinearGradient(0, top, 0, top + wh);
      g.addColorStop(0, '#6fa8dc'); g.addColorStop(0.6, '#f6c9a0'); g.addColorStop(1, '#f2a477');
      ctx.fillStyle = g; ctx.fillRect(wx, top - 2, ww, wh + 4);
      ctx.fillStyle = '#fff3c4'; ctx.beginPath(); ctx.arc(wx + ww * 0.75, top + wh * 0.42, Math.max(5, ww * 0.06), 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(255,255,255,.7)';
      for (let k = 0; k < 4; k++) { const cx = wx + ((k * 61 - this.x * 3) % (ww + 40) + ww + 40) % (ww + 40) - 20; ctx.fillRect(Math.round(cx), Math.round(top + wh * (0.12 + k * 0.07)), 18, 3); ctx.fillRect(Math.round(cx) + 4, Math.round(top + wh * (0.12 + k * 0.07)) - 2, 9, 2); }
      const band = (speed, base, amp, freq, seed, color) => {
        ctx.fillStyle = color;
        for (let x = 0; x < ww; x++) {
          const y = Math.round(top + wh * base - this.hill(x + this.x * speed, seed, amp, freq));
          ctx.fillRect(wx + x, y, 1, top + wh - y + 2);
        }
      };
      band(4, 0.62, wh * 0.14, 0.035, 1, '#8a8fb5');
      band(12, 0.74, wh * 0.09, 0.05, 4, '#6b9a6b');
      band(30, 0.84, wh * 0.05, 0.09, 9, '#4f7d4a');
      // Árboles cercanos.
      for (let k = 0; k < 8; k++) {
        const x = wx + ((k * 37 - this.x * 70) % (ww + 30) + ww + 30) % (ww + 30) - 15;
        const base = top + wh * 0.9;
        ctx.fillStyle = '#2f5a32'; ctx.fillRect(Math.round(x) - 4, Math.round(base - 14), 9, 10); ctx.fillRect(Math.round(x) - 2, Math.round(base - 18), 5, 4);
        ctx.fillStyle = '#4a2f1d'; ctx.fillRect(Math.round(x), Math.round(base - 4), 1, 4);
      }
      ctx.fillStyle = '#6b5a45'; ctx.fillRect(wx, Math.round(top + wh * 0.9), ww, wh);
      // Postes y cables, muy rápido.
      const gap = 120;
      const off = (this.x * 190) % gap;
      ctx.fillStyle = '#3a3030';
      for (let x = -off; x < ww + gap; x += gap) { ctx.fillRect(Math.round(wx + x), Math.round(top + wh * 0.08), 2, Math.round(wh * 0.84)); ctx.fillRect(Math.round(wx + x) - 3, Math.round(top + wh * 0.1), 8, 1); }
      ctx.fillStyle = 'rgba(40,30,30,.6)';
      for (let x = 0; x < ww; x++) { const k = ((x + off) % gap) / gap; ctx.fillRect(wx + x, Math.round(top + wh * 0.1 + Math.sin(k * Math.PI) * 4), 1, 1); }
      ctx.restore();
      // Interior del vagón: pared, ventanilla redondeada, cortinas y mesita.
      ctx.fillStyle = '#4a3b33';
      ctx.fillRect(0, 0, W, wy); ctx.fillRect(0, wy + wh, W, H - wy - wh); ctx.fillRect(0, wy, wx, wh); ctx.fillRect(wx + ww, wy, wx, wh);
      ctx.fillStyle = '#4a3b33';
      for (let k = 0; k < 3; k++) { ctx.fillRect(wx, wy + k, 3 - k, 1); ctx.fillRect(wx + ww - 3 + k, wy + k, 3 - k, 1); ctx.fillRect(wx, wy + wh - 1 - k, 3 - k, 1); ctx.fillRect(wx + ww - 3 + k, wy + wh - 1 - k, 3 - k, 1); }
      ctx.fillStyle = '#8c7a6a'; ctx.fillRect(wx - 2, wy + wh, ww + 4, 3);
      ctx.fillStyle = '#9b3d3d'; ctx.fillRect(wx - 6, wy - 4, 8, wh + 8); ctx.fillRect(wx + ww - 2, wy - 4, 8, wh + 8);
      ctx.fillStyle = '#b25050'; for (let y = wy - 4; y < wy + wh + 4; y += 4) { ctx.fillRect(wx - 4, y, 1, 3); ctx.fillRect(wx + ww + 1, y, 1, 3); }
      ctx.fillStyle = '#6b4a35'; ctx.fillRect(Math.round(W * 0.2), wy + wh + 10, Math.round(W * 0.6), 4);
      ctx.fillStyle = '#f2f2f2'; ctx.fillRect(Math.round(W * 0.62), wy + wh + 4, 6, 6);
      ctx.fillStyle = '#7a4a2a'; ctx.fillRect(Math.round(W * 0.62) + 1, wy + wh + 5, 4, 2);
    },
  };

  // Paisaje nocturno: estrellas que titilan, luna, montañas, un lago que refleja y luciérnagas.
  S.noche = {
    init() {
      const r = rng(41);
      this.stars = Array.from({ length: Math.round(W * H / 220) }, () => ({ x: r() * W, y: r() * H * 0.55, p: r() * 6, b: r() }));
      this.flies = Array.from({ length: 9 }, () => ({ x: r() * W, y: H * (0.66 + r() * 0.12), p: r() * 6 }));
      this.shoot = null;
      const [c, g] = offscreen(W, H);
      const grad = g.createLinearGradient(0, 0, 0, H * 0.62);
      grad.addColorStop(0, '#070b1e'); grad.addColorStop(1, '#1c2350');
      g.fillStyle = grad; g.fillRect(0, 0, W, H);
      const hz = Math.round(H * 0.62);
      const ridge = (amp, base, seed, color) => {
        g.fillStyle = color;
        for (let x = 0; x < W; x++) { const y = Math.round(base - amp * (0.6 * Math.abs(Math.sin(x * 0.03 + seed)) + 0.4 * Math.sin(x * 0.11 + seed * 2))); g.fillRect(x, y, 1, hz - y); }
      };
      ridge(H * 0.12, hz - 2, 2, '#151a3a');
      ridge(H * 0.06, hz, 5, '#0d1129');
      g.fillStyle = '#0a0e24'; g.fillRect(0, hz, W, H - hz);
      for (let k = 0; k < 9; k++) { const x = Math.round(r() * W), h = 8 + Math.round(r() * 12); g.fillStyle = '#060818'; for (let y = 0; y < h; y++) { const half = Math.round(y * 0.35); g.fillRect(x - half, hz - h + y, half * 2 + 1, 1); } }
      this.bg = c; this.hz = hz;
      this.moon = { x: Math.round(W * 0.74), y: Math.round(H * 0.16), r: Math.max(6, Math.round(W * 0.06)) };
    },
    draw(dt, moving) {
      ctx.drawImage(this.bg, 0, 0);
      for (const s of this.stars) {
        const a = 0.35 + 0.65 * (0.5 + 0.5 * Math.sin(t * (1 + s.b) + s.p));
        ctx.fillStyle = `rgba(255,255,240,${a.toFixed(2)})`; ctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
      }
      const m = this.moon;
      ctx.fillStyle = '#f4efd2'; ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#d9d2ae'; ctx.fillRect(m.x - 2, m.y - 1, 2, 2); ctx.fillRect(m.x + 2, m.y + 2, 3, 2);
      // Reflejo de la luna en el lago, con ondas.
      for (let k = 0; k < 14; k++) {
        const y = this.hz + 3 + k * 3;
        if (y >= H) break;
        const w = Math.max(2, m.r * 1.4 - k * 0.8) * (0.7 + 0.3 * Math.sin(t * 2 + k));
        ctx.fillStyle = `rgba(244,239,210,${(0.5 - k * 0.03).toFixed(2)})`;
        ctx.fillRect(Math.round(m.x - w / 2 + Math.sin(t * 1.5 + k) * 1.5), y, Math.round(w), 1);
      }
      // Estrella fugaz de vez en cuando.
      if (moving && !this.shoot && Math.random() < dt / 9) this.shoot = { x: Math.random() * W * 0.6, y: Math.random() * H * 0.25, life: 0.8 };
      if (this.shoot) {
        const s = this.shoot;
        if (moving) { s.x += dt * 140; s.y += dt * 50; s.life -= dt; }
        for (let k = 0; k < 10; k++) { ctx.fillStyle = `rgba(255,255,255,${((1 - k / 10) * s.life).toFixed(2)})`; ctx.fillRect(Math.round(s.x - k * 2.8), Math.round(s.y - k), 1, 1); }
        if (s.life <= 0) this.shoot = null;
      }
      // Luciérnagas.
      for (const f of this.flies) {
        if (moving) { f.x += Math.sin(t * 0.7 + f.p) * dt * 6; f.y += Math.cos(t * 0.9 + f.p * 2) * dt * 3; }
        const on = Math.sin(t * 1.8 + f.p) > 0.1;
        if (!on) continue;
        ctx.fillStyle = 'rgba(255,240,120,.25)'; ctx.fillRect(Math.round(f.x) - 1, Math.round(f.y) - 1, 3, 3);
        ctx.fillStyle = '#fff59a'; ctx.fillRect(Math.round(f.x), Math.round(f.y), 1, 1);
      }
    },
  };

  /* ---------- Sonido de fondo: ruido blanco, marrón o el ambiente del escenario (sintetizado, sin archivos) ---------- */
  const SOUNDS = [['off', '🔇', 'Sin sonido'], ['lluvia', '🌧️', 'Lluvia'], ['blanco', '⚪', 'Ruido blanco'], ['marron', '🟤', 'Ruido marrón'], ['ambiente', '🌿', 'Ambiente']];
  const SOUND = {
    ac: null, out: null, nodes: [], timers: [], kind: LS('sonido') || 'off', vol: LS('volumen') != null ? +LS('volumen') : 0.6, playing: '',
    ensure() {
      if (!this.ac) {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return false;
        this.ac = new AC();
        this.out = this.ac.createGain();
        this.out.connect(this.ac.destination);
      }
      this.ac.resume?.();
      this.out.gain.value = this.gain();
      return true;
    },
    buf(type) {
      this.bufs ||= {};
      if (this.bufs[type]) return this.bufs[type];
      const sr = this.ac.sampleRate, n = sr * 4;
      const b = this.ac.createBuffer(1, n, sr);
      const d = b.getChannelData(0);
      let last = 0, b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < n; i++) {
        const w = Math.random() * 2 - 1;
        if (type === 'marron') { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
        else if (type === 'rosa') { b0 = 0.99765 * b0 + w * 0.099; b1 = 0.963 * b1 + w * 0.2965; b2 = 0.57 * b2 + w * 1.0526; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.12; }
        else d[i] = w * 0.5;
      }
      return (this.bufs[type] = b);
    },
    loop(type, gain, filter) {
      const s = this.ac.createBufferSource();
      s.buffer = this.buf(type); s.loop = true;
      const g = this.ac.createGain(); g.gain.value = gain;
      let node = s;
      const filters = !filter ? [] : Array.isArray(filter[0]) ? filter : [filter];
      for (const [ft, fq] of filters) { const f = this.ac.createBiquadFilter(); f.type = ft; f.frequency.value = fq; node.connect(f); node = f; }
      node.connect(g); g.connect(this.out);
      s.start(0, Math.random() * 3);
      this.nodes.push(s);
      return g;
    },
    // Una ola lenta de volumen, para que el sonido respire y no parezca una máquina.
    swell(g, rate, depth) {
      const o = this.ac.createOscillator(), d = this.ac.createGain();
      o.frequency.value = rate; d.gain.value = depth;
      o.connect(d); d.connect(g.gain); o.start();
      this.nodes.push(o);
    },
    // Lluvia suave: un rumor grave y tibio, el siseo apagado de las gotas y alguna gota más cerca, de vez en cuando.
    rain() {
      const body = this.loop('rosa', 0.75, [['highpass', 120], ['lowpass', 1600]]);
      this.swell(body, 0.06, 0.18);
      const hiss = this.loop('rosa', 0.22, [['highpass', 900], ['lowpass', 5000]]);
      this.swell(hiss, 0.11, 0.07);
      this.loop('marron', 0.35, ['lowpass', 300]);
      this.every(() => 90 + Math.random() * 420, () => this.blip({ freq: 1800 + Math.random() * 2600, dur: 0.02 + Math.random() * 0.02, gain: 0.015 + Math.random() * 0.03, q: 3 }));
      this.every(() => 1400 + Math.random() * 3800, () => this.blip({ type: 'sine', freq: 900 + Math.random() * 900, dur: 0.06, gain: 0.025 }));
    },
    // Un golpecito corto: gotas, chasquidos del fuego, el traqueteo del tren, grillos.
    blip({ type = 'noise', freq = 2000, dur = 0.03, gain = 0.2, q = 1, at = 0 }) {
      const ac = this.ac, t0 = ac.currentTime + at;
      const g = ac.createGain();
      g.gain.setValueAtTime(gain, t0); g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      g.connect(this.out);
      if (type === 'noise') {
        const s = ac.createBufferSource(); s.buffer = this.buf('blanco');
        const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q;
        s.connect(f); f.connect(g); s.start(t0, Math.random() * 3, dur + 0.05);
      } else {
        const o = ac.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t0);
        if (type === 'sine' && freq < 200) o.frequency.exponentialRampToValueAtTime(freq * 0.6, t0 + dur);
        o.connect(g); o.start(t0); o.stop(t0 + dur + 0.05);
      }
    },
    every(ms, fn) { const tick = () => { fn(); this.timers.push(setTimeout(tick, ms())); }; this.timers.push(setTimeout(tick, ms())); },
    ambient(sc) {
      if (sc === 'chimenea') {
        this.loop('marron', 0.5, ['lowpass', 500]);
        this.every(() => 60 + Math.random() * 380, () => { const n = 1 + Math.floor(Math.random() * 3); for (let k = 0; k < n; k++) this.blip({ freq: 1500 + Math.random() * 3000, dur: 0.008 + Math.random() * 0.02, gain: 0.12 + Math.random() * 0.25, q: 0.7, at: k * 0.03 }); });
      } else if (sc === 'tren') {
        this.loop('marron', 0.9, ['lowpass', 220]);
        this.every(() => 1350, () => { for (const at of [0, 0.13]) { this.blip({ type: 'sine', freq: 90, dur: 0.12, gain: 0.35, at }); this.blip({ freq: 900, dur: 0.05, gain: 0.08, at }); } });
      } else if (sc === 'noche') {
        this.loop('marron', 0.25, ['lowpass', 350]);
        this.every(() => 700 + Math.random() * 900, () => { const f = 4200 + Math.random() * 400; for (let k = 0; k < 3; k++) this.blip({ type: 'sine', freq: f, dur: 0.04, gain: 0.03, at: k * 0.07 }); });
      } else { // lluvia (también para los demás escenarios)
        this.rain();
      }
    },
    stop() {
      for (const n of this.nodes) try { n.stop(); } catch { /* ya parado */ }
      this.nodes = []; this.timers.forEach(clearTimeout); this.timers = []; this.playing = '';
    },
    // Suena lo elegido mientras el modo TDAH está abierto; al cerrarlo, se calla.
    sync(sc) {
      const want = host && this.kind !== 'off' ? `${this.kind}|${this.kind === 'ambiente' ? sc : ''}` : '';
      if (want === this.playing) return;
      this.stop();
      if (!want || !this.ensure()) return;
      this.playing = want;
      if (this.kind === 'blanco') this.loop('blanco', 0.35);
      else if (this.kind === 'marron') this.loop('marron', 0.9);
      else if (this.kind === 'lluvia') this.rain();
      else this.ambient(sc);
    },
    // Curva al cuadrado: la mitad de abajo del control queda para volúmenes muy bajitos, sin llegar a silenciar.
    gain() { return 0.65 * this.vol * this.vol; },
    setVol(v) { this.vol = v; LS('volumen', v); if (this.out) this.out.gain.value = this.gain(); },
    chime(notes = [660, 880, 1320]) {
      if (!this.ensure()) return;
      notes.forEach((f, k) => this.blip({ type: 'sine', freq: f, dur: 0.9, gain: 0.25, at: k * 0.22 }));
    },
  };

  /* ---------- Interactúa › Clickear: un juego incremental. Cada clic escribe páginas; las mejoras escriben solas mientras escuchás ---------- */
  const BUILD = [
    ['lapiz', '✏️', 'Lápiz', 15, 0.1], ['maquina', '⌨️', 'Máquina de escribir', 100, 1], ['imprenta', '🖨️', 'Imprenta', 1100, 8],
    ['biblioteca', '🏛️', 'Biblioteca', 12000, 47], ['editorial', '🏢', 'Editorial', 130000, 260], ['robot', '🤖', 'Robot bibliotecario', 1.4e6, 1400],
    ['red', '🧠', 'Red neuronal', 2e7, 7800], ['satelite', '🛰️', 'Satélite lector', 3.3e8, 44000], ['infinita', '🌌', 'Biblioteca infinita', 5.1e9, 260000],
    ['multiverso', '♾️', 'Multiverso de páginas', 7.5e10, 1.6e6],
  ];
  const TIERS = [1, 5, 25, 50, 100, 150, 200, 250, 300, 400, 500];
  // Números grandes: en castellano escala larga (mil, millones, mil millones, billones…); en inglés K, M, B, T…
  const SUF = { es: ['', ' mil', ' M', ' mil M', ' B', ' mil B', ' T', ' mil T', ' Qa', ' mil Qa', ' Qi'], en: ['', 'K', 'M', 'B', 'T', 'Qa', 'Qi', 'Sx', 'Sp', 'Oc', 'No'],
    pt: ['', ' mil', ' mi', ' bi', ' tri', ' quatri', ' quint', ' sext', ' sept', ' oct', ' non'] }; // Brasil: escala corta
  function big(n, dec = false) {
    if (!Number.isFinite(n)) return '∞';
    const en = window.VOZ_I18N?.lang === 'en';
    const f = (x, d) => (en ? x.toFixed(d) : x.toFixed(d).replace('.', ','));
    if (n < 1000) return dec && n < 100 && n % 1 ? f(n, 1) : String(Math.floor(n));
    const suf = SUF[SUF[window.VOZ_I18N?.lang] ? window.VOZ_I18N.lang : 'es'];
    const e = Math.floor(Math.log10(n) / 3);
    if (e >= suf.length) return `${f(n / 10 ** Math.floor(Math.log10(n)), 2)}e${Math.floor(Math.log10(n))}`;
    return `${f(n / 1000 ** e, n / 1000 ** e < 100 ? 2 : 1)}${suf[e]}`;
  }
  // Mejoras globales: se desbloquean por páginas escritas en total y suben todo un 50 %.
  const GLOBS = [['☕', 'Café de la tarde'], ['🕯️', 'Vela de lectura'], ['🎧', 'Auriculares nuevos'], ['📚', 'Club de lectura'], ['🌟', 'Musa inspiradora'],
    ['🪶', 'Pluma de fénix'], ['🔭', 'Mirada lejana'], ['🌈', 'Tinta de arcoíris'], ['🐉', 'Dragón escritor'], ['👑', 'Corona de las letras']];
  const AUTO_TIERS = [1, 10, 25, 50, 100, 150, 200, 300];
  const costN = (base, owned, n) => Math.ceil(base * 1.15 ** owned * (1.15 ** n - 1) / 0.15);
  const PAGES = {
    s: null, el: null, saveAt: 0, uiAt: 0, golden: null, nextGold: 0, boost: 0, frenzy: 0,
    autoAcc: 0, autoGain: 0, popAt: 0, rainAcc: 0, curN: -1, curK: 0, amt: +(LS('pg-amt') || 1),
    load() {
      try { this.s = JSON.parse(LS('paginas') || 'null'); } catch { this.s = null; }
      this.s = Object.assign({ pages: 0, total: 0, owned: BUILD.map(() => 0), up: {}, click: 0, clicks: 0, milestone: 0, auto: 0, glob: 0 }, this.s || {});
      while (this.s.owned.length < BUILD.length) this.s.owned.push(0);
      this.nextGold = 60 + Math.random() * 120;
    },
    save() { if (this.s) LS('paginas', JSON.stringify(this.s)); },
    mult(i) { let m = 1; TIERS.forEach((_, k) => { if (this.s.up[`${i}:${k}`]) m *= 2; }); return m; },
    globMult() { return 1.5 ** this.s.glob; },
    rate(i) { return BUILD[i][4] * this.mult(i) * this.globMult(); },
    pps() { return BUILD.reduce((a, b, i) => a + this.s.owned[i] * this.rate(i), 0) * (this.boost > 0 ? 7 : 1); },
    cost(i, n = 1) { return costN(BUILD[i][3], this.s.owned[i], n); },
    // Clics automáticos: cada dedo toca el libro una vez cada 5 segundos (más rápido con mejoras).
    autoMult() { let m = 1; AUTO_TIERS.forEach((_, k) => { if (this.s.up[`a:${k}`]) m *= 2; }); return m; },
    autoCps() { return this.s.auto * 0.2 * this.autoMult(); },
    autoCost(n = 1) { return costN(20, this.s.auto, n); },
    clickPower() { return (2 ** this.s.click + this.pps() * 0.01 * this.s.click) * (this.frenzy > 0 ? 10 : 1); },
    clickCost() { return Math.round(100 * 12 ** this.s.click); },
    totalRate() { return this.pps() + this.autoCps() * this.clickPower(); },
    upgrades() {
      const out = [];
      if (this.s.total >= this.clickCost() / 3) out.push({ id: 'click', icon: '👆', name: 'Dedo veloz', desc: 'Cada clic, tuyo o automático, escribe el doble de páginas (y suma un poco de lo que producís por segundo).', cost: this.clickCost() });
      const ka = AUTO_TIERS.findIndex((_, j) => !this.s.up[`a:${j}`]);
      if (ka >= 0 && this.s.auto >= AUTO_TIERS[ka]) out.push({ id: `a:${ka}`, icon: '🖱️', name: 'Dedos más rápidos', desc: 'Los clics automáticos van el doble de rápido.', cost: Math.round(150 * 9 ** ka) });
      const g = this.s.glob;
      const gc = Math.round(5000 * 40 ** g);
      if (g < GLOBS.length && this.s.total >= gc * 0.4) out.push({ id: 'glob', icon: GLOBS[g][0], name: GLOBS[g][1], desc: 'Todo lo que escriben tus ayudantes, un 50 % más.', cost: gc });
      BUILD.forEach(([, icon, name, base], i) => {
        const k = TIERS.findIndex((_, j) => !this.s.up[`${i}:${j}`]);
        if (k >= 0 && this.s.owned[i] >= TIERS[k]) out.push({ id: `${i}:${k}`, icon, name: `${name} mejorado`, desc: `${name}: produce el doble.`, cost: Math.round(base * 10 * 6 ** k) });
      });
      return out.sort((a, b) => a.cost - b.cost).slice(0, 8);
    },
    add(n) {
      this.s.pages += n; this.s.total += n;
      const m = Math.floor(Math.log10(Math.max(1, this.s.total)) / 3);
      if (m > this.s.milestone && this.s.total >= 1000) { this.s.milestone = m; this.toast(`¡${big(10 ** (3 * m))} páginas escritas! 🎉`); }
    },
    bump() { const book = this.el.querySelector('.pg-book'); book.classList.remove('bump'); void book.offsetWidth; book.classList.add('bump'); },
    pop(x, y, text, cls = '') {
      const left = this.el.querySelector('.pg-left');
      if (left.querySelectorAll('.pg-plus').length > 24) return; // sin amontonar
      const plus = document.createElement('span');
      plus.className = `pg-plus ${cls}`;
      plus.textContent = text;
      plus.style.left = `${x}px`; plus.style.top = `${y}px`;
      left.append(plus);
      setTimeout(() => plus.remove(), 900);
    },
    tap(e) {
      const n = this.clickPower();
      this.add(n); this.s.clicks++;
      this.bump();
      const r = this.el.querySelector('.pg-left').getBoundingClientRect();
      const x = e && e.clientX ? e.clientX - r.left : r.width / 2;
      const y = e && e.clientY ? e.clientY - r.top : r.height / 2;
      this.pop(x + (Math.random() * 30 - 15), y - 10, `+${big(n, true)}`);
      this.ui(true);
    },
    buy(i, n) {
      if (i === 'auto') { for (let k = 0; k < n; k++) { const c = this.autoCost(); if (this.s.pages < c) break; this.s.pages -= c; this.s.auto++; } }
      else for (let k = 0; k < n; k++) { const c = this.cost(i); if (this.s.pages < c) break; this.s.pages -= c; this.s.owned[i]++; }
      this.ui(true); this.save();
    },
    buyUp(u) {
      if (this.s.pages < u.cost) return;
      this.s.pages -= u.cost;
      if (u.id === 'click') this.s.click++; else if (u.id === 'glob') this.s.glob++; else this.s.up[u.id] = true;
      this.toast(`${u.icon} ${window.VOZ_I18N?.t?.(u.name) || u.name}`);
      this.ui(true); this.save();
    },
    toast(msg) {
      const tt = this.el?.querySelector('.pg-toast');
      if (!tt) return;
      tt.textContent = msg; tt.hidden = false;
      tt.classList.remove('pop'); void tt.offsetWidth; tt.classList.add('pop');
      clearTimeout(this.tt); this.tt = setTimeout(() => { tt.hidden = true; }, 2600);
    },
    // Los dedos automáticos giran alrededor del libro; cada uno se ve tocar cuando hace clic.
    ring() {
      const n = Math.min(this.s.auto, 36);
      if (n === this.curN) return;
      this.curN = n;
      const ring = this.el.querySelector('.pg-ring');
      ring.replaceChildren();
      for (let k = 0; k < n; k++) {
        const c = document.createElement('span');
        c.className = 'pg-cur';
        c.style.setProperty('--a', `${(360 / n) * k}deg`);
        c.innerHTML = '<i>👆</i>';
        ring.append(c);
      }
    },
    // Cada clic automático se ve: un dedo toca, el libro rebota y salta su "+X" sobre el libro, al ritmo que corresponde.
    // Si son muchos por segundo (más de 8), se juntan en un solo "+X" cada 1/8 de segundo para no saturar.
    autoTick(dt) {
      const cps = this.autoCps();
      if (!cps) return;
      this.autoAcc += cps * dt;
      const whole = Math.floor(this.autoAcc);
      if (whole > 0) {
        this.autoAcc -= whole;
        const per = this.clickPower();
        this.add(whole * per);
        this.s.clicks += whole;
        const curs = this.el.querySelectorAll('.pg-cur');
        for (let k = 0; k < Math.min(whole, 4) && curs.length; k++) {
          const c = curs[this.curK++ % curs.length];
          c.classList.remove('tap'); void c.offsetWidth; c.classList.add('tap');
        }
        if (cps <= 8 && whole <= 3) for (let k = 0; k < whole; k++) this.autoPop(per);
        else this.autoGain += whole * per;
      }
      this.popAt += dt;
      if (this.autoGain > 0 && this.popAt >= 0.125) { this.popAt = 0; this.autoPop(this.autoGain); this.autoGain = 0; }
    },
    autoPop(n) {
      const book = this.el.querySelector('.pg-book').getBoundingClientRect();
      const r = this.el.querySelector('.pg-left').getBoundingClientRect();
      const x = book.left - r.left + book.width * (0.25 + Math.random() * 0.5);
      const y = book.top - r.top + book.height * (0.2 + Math.random() * 0.4);
      this.pop(x, y, `+${big(n, true)}`, 'auto');
      this.bump();
    },
    // Lluvia de hojas: más producción, más hojas cayendo detrás del libro.
    rainTick(dt) {
      if (window.VOZ_A11Y?.reduceMotion?.()) return;
      const rate = this.totalRate();
      if (!rate) return;
      this.rainAcc += dt * Math.min(7, 0.6 + Math.log10(1 + rate) * 1.2);
      const box = this.el.querySelector('.pg-rain');
      while (this.rainAcc >= 1) {
        this.rainAcc -= 1;
        if (box.childElementCount > 40) continue;
        const p = document.createElement('span');
        p.textContent = Math.random() < 0.85 ? '📄' : '📃';
        p.style.left = `${Math.random() * 94}%`;
        p.style.fontSize = `${12 + Math.random() * 12}px`;
        p.style.animationDuration = `${3 + Math.random() * 2.5}s`;
        p.style.setProperty('--r', `${Math.random() * 720 - 360}deg`);
        p.onanimationend = () => p.remove();
        box.append(p);
      }
    },
    build() {
      if (!this.s) this.load();
      const el = root.querySelector('.tdah-pages');
      this.el = el;
      this.curN = -1;
      el.innerHTML = `
        <section class="pg-left" aria-label="Escribir páginas">
          <div class="pg-rain" aria-hidden="true"></div>
          <p class="pg-count"><b>0</b><span>páginas</span></p>
          <p class="pg-rate"></p>
          <p class="pg-stats"></p>
          <div class="pg-bookwrap">
            <div class="pg-ring" aria-hidden="true"></div>
            <button class="pg-book" type="button" aria-label="Escribir páginas">
              <svg viewBox="0 0 64 52" aria-hidden="true"><path d="M32 10C24 4 12 3 3 5v40c9-2 21-1 29 5z" fill="#fff6e0" stroke="#5a3b1f" stroke-width="2.5" stroke-linejoin="round"/><path d="M32 10c8-6 20-7 29-5v40c-9-2-21-1-29 5z" fill="#fffaf0" stroke="#5a3b1f" stroke-width="2.5" stroke-linejoin="round"/><path d="M9 14c6-1 13 0 18 2M9 21c6-1 13 0 18 2M9 28c6-1 13 0 18 2M37 16c5-2 12-3 18-2M37 23c5-2 12-3 18-2M37 30c5-2 12-3 18-2" stroke="#c9b28c" stroke-width="2" fill="none" stroke-linecap="round"/><path d="M32 10v40" stroke="#5a3b1f" stroke-width="2.5"/></svg>
            </button>
          </div>
          <p class="pg-hint"></p>
          <button class="pg-gold" type="button" hidden aria-label="Página dorada: tocala para inspirarte">📜</button>
          <div class="pg-toast" role="status" hidden></div>
        </section>
        <section class="pg-mid" aria-label="Lectura"></section>
        <section class="pg-store" aria-label="Mejoras">
          <h3>Mejoras</h3>
          <div class="pg-ups"></div>
          <p class="pg-updesc" aria-live="polite"></p>
          <div class="pg-head"><h3>Ayudantes</h3><div class="pg-amt" role="group" aria-label="Cuántos comprar"></div></div>
          <div class="pg-items"></div>
        </section>`;
      el.querySelector('.pg-book').onclick = (e) => { e.stopPropagation(); this.tap(e); };
      el.querySelector('.pg-gold').onclick = (e) => {
        e.stopPropagation();
        this.golden = null; e.currentTarget.hidden = true;
        if (Math.random() < 0.6) { this.boost = 30; this.toast('¡Inspiración! Producción ×7 durante 30 segundos ✨'); }
        else { this.frenzy = 15; this.toast('¡Frenesí! Cada clic vale ×10 durante 15 segundos 🔥'); }
      };
      const amt = el.querySelector('.pg-amt');
      for (const n of [1, 10, 100]) {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.n = n; b.textContent = `×${n}`;
        b.onclick = (e) => { e.stopPropagation(); this.amt = n; LS('pg-amt', n); this.ui(true); };
        amt.append(b);
      }
      const items = el.querySelector('.pg-items');
      const item = (i, icon, name) => {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'pg-item'; b.dataset.i = i;
        b.innerHTML = `<span class="pg-ic" aria-hidden="true">${icon}</span><span class="pg-nm"><b></b><small></small></span><span class="pg-own"></span>`;
        b.querySelector('b').textContent = name;
        b.onclick = (e) => { e.stopPropagation(); this.buy(i === 'auto' ? 'auto' : +i, e.shiftKey ? 10 : this.amt); };
        items.append(b);
      };
      item('auto', '🖱️', 'Clic automático');
      BUILD.forEach(([, icon, name], i) => item(i, icon, name));
      el.querySelector('.pg-mid').append(root.querySelector('.tdah-caption'));
      this.upKey = '';
      this.ui(true);
    },
    teardown() {
      const cap = this.el?.querySelector('.tdah-caption');
      if (cap) root.insertBefore(cap, root.querySelector('.tdah-hunt'));
      if (this.el) this.el.innerHTML = '';
      this.el = null;
      this.save();
    },
    tick(dt) {
      if (!this.el) return;
      if (st.playing) {
        this.add(this.pps() * dt);
        this.autoTick(dt);
        this.rainTick(dt);
        if (this.boost > 0) this.boost -= dt;
        if (this.frenzy > 0) this.frenzy -= dt;
        this.nextGold -= dt;
        if (this.nextGold <= 0 && !this.golden) {
          this.golden = { life: 12 };
          const g = this.el.querySelector('.pg-gold');
          g.style.left = `${10 + Math.random() * 70}%`; g.style.top = `${18 + Math.random() * 55}%`;
          g.hidden = false;
          this.nextGold = 90 + Math.random() * 150;
        }
      }
      if (this.golden) { this.golden.life -= dt; if (this.golden.life <= 0) { this.golden = null; this.el.querySelector('.pg-gold').hidden = true; } }
      this.saveAt += dt;
      if (this.saveAt > 5) { this.saveAt = 0; this.save(); }
      this.uiAt += dt;
      if (this.uiAt > 0.12) this.ui();
    },
    ui(force) {
      if (!this.el) return;
      this.uiAt = 0;
      const s = this.s;
      const set = (sel, v) => { const n = this.el.querySelector(sel); if (n && n.textContent !== v) n.textContent = v; };
      set('.pg-count b', big(s.pages));
      const fx = `${this.boost > 0 ? ' · ✨ ×7' : ''}${this.frenzy > 0 ? ' · 🔥 ×10' : ''}`;
      set('.pg-rate', `${big(this.totalRate(), true)} por segundo${fx}`);
      const cps = this.autoCps();
      set('.pg-stats', `👆 ${big(this.clickPower(), true)} por clic${cps ? ` · 🖱️ ${big(cps, true)} clics/s` : ''}`);
      set('.pg-hint', st.playing ? 'Tus ayudantes escriben mientras escuchás.' : '⏸ En pausa: los ayudantes y los clics automáticos descansan. Tocá ▶ para que sigan.');
      this.ring();
      this.el.querySelector('.pg-ring').classList.toggle('rest', !st.playing);
      this.el.querySelectorAll('.pg-amt button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.n === this.amt)));
      const n = this.amt;
      this.el.querySelectorAll('.pg-item').forEach((b) => {
        const isAuto = b.dataset.i === 'auto';
        const i = +b.dataset.i;
        const one = isAuto ? this.autoCost() : this.cost(i);
        const c = isAuto ? this.autoCost(n) : this.cost(i, n);
        if (!isAuto) {
          const locked = i > 0 && !s.owned[i - 1] && !s.owned[i] && s.total < BUILD[i][3] * 0.5;
          b.hidden = locked && !(i > 0 && s.owned[i - 1] && !s.owned[i]);
        }
        b.disabled = s.pages < one;
        b.classList.toggle('full', s.pages >= c);
        const own = String((isAuto ? s.auto : s.owned[i]) || '');
        if (b.querySelector('.pg-own').textContent !== own) b.querySelector('.pg-own').textContent = own;
        const gain = isAuto ? `+${big(0.2 * this.autoMult(), true)} clics/s` : `+${big(this.rate(i), true)}/s`;
        const sm = `📄 ${big(c)}${n > 1 ? ` (×${n})` : ''} · ${gain}`;
        if (b.querySelector('small').textContent !== sm) b.querySelector('small').textContent = sm;
      });
      // Después del primer ayudante oculto, todos los siguientes también.
      let hide = false;
      this.el.querySelectorAll('.pg-item:not([data-i="auto"])').forEach((b) => { if (hide) b.hidden = true; if (b.hidden) hide = true; });
      const ups = this.upgrades();
      const key = ups.map((u) => u.id).join(',');
      const box = this.el.querySelector('.pg-ups');
      if (key !== this.upKey || force) {
        this.upKey = key;
        box.replaceChildren();
        const desc = this.el.querySelector('.pg-updesc');
        for (const u of ups) {
          const b = document.createElement('button');
          b.type = 'button'; b.className = 'pg-up';
          b.innerHTML = '<span aria-hidden="true"></span><small></small>';
          b.querySelector('span').textContent = u.icon;
          b.querySelector('small').textContent = big(u.cost);
          b.title = `${u.name}: ${u.desc} Cuesta ${big(u.cost)} páginas.`;
          b.setAttribute('aria-label', b.title);
          b.dataset.cost = u.cost;
          const show = () => { desc.textContent = b.title; };
          b.onpointerenter = (e) => { if (e.pointerType === 'mouse') show(); };
          b.onfocus = show;
          b.onpointerdown = (e) => { this.ptype = e.pointerType; };
          // Con el dedo: el primer toque muestra qué hace; el segundo, compra.
          b.onclick = (e) => {
            e.stopPropagation();
            if (this.ptype === 'touch' && this.sel !== u.id) {
              this.sel = u.id; show();
              box.querySelectorAll('.pg-up').forEach((x) => x.classList.toggle('sel', x === b));
              return;
            }
            this.sel = ''; this.buyUp(u);
          };
          box.append(b);
        }
        if (!ups.length) { const p = document.createElement('p'); p.className = 'pg-none'; p.textContent = 'Comprá ayudantes para desbloquear mejoras.'; box.append(p); }
        desc.textContent = ups.length ? 'Pasá el mouse por una mejora (o tocala una vez) para ver qué hace.' : '';
      }
      box.querySelectorAll('.pg-up').forEach((b) => { b.disabled = s.pages < +b.dataset.cost; });
    },
  };

  /* ---------- Palabras › Word Slicer: cada palabra que suena sale volando; cortala con el dedo o el mouse ---------- */
  const SLICE = {
    reset() {
      this.items = []; this.halves = []; this.parts = []; this.pops = []; this.trail = []; this.down = false;
      this.lastKey = ''; this.score = 0; this.combo = 0; this.best = +LS('mejor-slicer') || 0; this.cuts = 0;
    },
    dpr: 1,
    font() { return `800 ${Math.round(Math.max(26, Math.min(64, H / this.dpr * 0.075)) * this.dpr)}px -apple-system, "Arial Black", system-ui, sans-serif`; },
    spawn(word) {
      const txt = word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
      if (!txt) return;
      ctx.font = this.font();
      const w = ctx.measureText(txt).width, h = parseInt(ctx.font.match(/(\d+)px/)[1], 10);
      const x = W * (0.22 + Math.random() * 0.56);
      const peak = H * (0.22 + Math.random() * 0.14);
      const up = 1.1; // segundos que tarda en llegar arriba
      const g = 2 * (H + h - peak) / up ** 2;
      const vy = -g * up;
      const golden = norm(txt).length >= 7;
      this.items.push({ txt, x, y: H + h, vx: (W / 2 - x) * (0.15 + Math.random() * 0.25), vy, g, rot: (Math.random() - 0.5) * 0.4, vr: (Math.random() - 0.5) * 0.8, w, h, golden,
        color: golden ? '#ffd84a' : ['#ffffff', '#9fe8ff', '#c7f59a', '#ffc2e0', '#ffd6a5'][Math.floor(Math.random() * 5)] });
    },
    cut(it, ang) {
      it.cut = true;
      this.cuts++;
      this.combo++;
      const pts = (it.golden ? 25 : 10) + 5 * Math.min(10, this.combo - 1);
      this.score += pts;
      if (this.score > this.best) { this.best = this.score; LS('mejor-slicer', this.score); }
      const nx = Math.cos(ang + Math.PI / 2), ny = Math.sin(ang + Math.PI / 2);
      const sp = 90 * this.dpr;
      for (const side of [-1, 1]) this.halves.push({ ...it, side, vx: it.vx + nx * sp * side, vy: Math.min(it.vy, 0) * 0.3 + ny * sp * side - 60 * this.dpr, vr: it.vr + side * 3, ang, life: 1.2 });
      for (let k = 0; k < 18; k++) {
        const a = Math.random() * Math.PI * 2, v = (60 + Math.random() * 220) * this.dpr;
        this.parts.push({ x: it.x, y: it.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 80 * this.dpr, life: 0.5 + Math.random() * 0.4, c: k % 3 ? it.color : '#ffffff', s: (2 + Math.random() * 3) * this.dpr });
      }
      this.pops.push({ x: it.x, y: it.y - it.h, txt: `+${pts}`, life: 0.8, big: this.combo >= 3 ? `¡Combo ×${this.combo}!` : '' });
    },
    // ¿El trazo del dedo cruzó la palabra? (se compara contra su caja, girada con ella)
    hit(it, ax, ay, bx, by) {
      const c = Math.cos(-it.rot), s = Math.sin(-it.rot);
      const loc = (x, y) => [(x - it.x) * c - (y - it.y) * s, (x - it.x) * s + (y - it.y) * c];
      const [x1, y1] = loc(ax, ay), [x2, y2] = loc(bx, by);
      const hw = it.w / 2 + 10 * this.dpr, hh = it.h / 2 + 6 * this.dpr;
      for (let k = 0; k <= 8; k++) { const x = x1 + (x2 - x1) * k / 8, y = y1 + (y2 - y1) * k / 8; if (Math.abs(x) < hw && Math.abs(y) < hh) return true; }
      return false;
    },
    move(x, y) {
      const now = performance.now();
      const p = this.trail[this.trail.length - 1];
      this.trail.push({ x, y, t: now });
      if (!p || !this.down) return;
      const ang = Math.atan2(y - p.y, x - p.x);
      for (const it of this.items) if (!it.cut && this.hit(it, p.x, p.y, x, y)) this.cut(it, ang);
      if (this.cuts && !this.hintGone) { this.hintGone = true; root.querySelector('.tdah-slice-hint').hidden = true; }
    },
    key() { // Espacio: corta la palabra que está más arriba (para jugar con teclado)
      const it = this.items.filter((i) => !i.cut).sort((a, b) => a.y - b.y)[0];
      if (it) this.cut(it, 0.3);
    },
    update(dt) {
      const list = words(st.text);
      const i = currentWord(list);
      const k = `${st.text}|${i}`;
      if (st.playing && i >= 0 && k !== this.lastKey) { this.lastKey = k; this.spawn(list[i]); }
      for (const it of this.items) { it.vy += it.g * dt; it.x += it.vx * dt; it.y += it.vy * dt; it.rot += it.vr * dt; }
      const missed = this.items.filter((it) => !it.cut && it.y > H + it.h * 2 && it.vy > 0);
      if (missed.length) this.combo = 0;
      this.items = this.items.filter((it) => !it.cut && !(it.y > H + it.h * 2 && it.vy > 0));
      for (const h of this.halves) { h.vy += h.g * dt; h.x += h.vx * dt; h.y += h.vy * dt; h.rot += h.vr * dt; h.life -= dt; }
      this.halves = this.halves.filter((h) => h.life > 0 && h.y < H + 200);
      for (const p of this.parts) { p.vy += 600 * this.dpr * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt; }
      this.parts = this.parts.filter((p) => p.life > 0);
      for (const p of this.pops) { p.y -= 40 * this.dpr * dt; p.life -= dt; }
      this.pops = this.pops.filter((p) => p.life > 0);
      const now = performance.now();
      this.trail = this.trail.filter((p) => now - p.t < 140);
    },
    draw() {
      const g = ctx.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, '#1a1236'); g.addColorStop(1, '#0d2a3a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.font = this.font(); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      const word = (it) => {
        ctx.lineWidth = Math.max(4, it.h * 0.16); ctx.strokeStyle = '#120c24'; ctx.strokeText(it.txt, 0, 0);
        ctx.fillStyle = it.color; ctx.fillText(it.txt, 0, 0);
      };
      for (const it of this.items) { ctx.save(); ctx.translate(it.x, it.y); ctx.rotate(it.rot); word(it); ctx.restore(); }
      for (const h of this.halves) {
        ctx.save(); ctx.globalAlpha = Math.min(1, h.life * 1.5);
        ctx.translate(h.x, h.y); ctx.rotate(h.rot);
        ctx.beginPath();
        const R = Math.max(h.w, h.h) * 1.5;
        ctx.rotate(h.ang - h.rot); // el corte sigue la dirección del trazo
        if (h.side < 0) ctx.rect(-R, -R, 2 * R, R); else ctx.rect(-R, 0, 2 * R, R);
        ctx.rotate(-(h.ang - h.rot));
        ctx.clip(); word(h); ctx.restore();
      }
      for (const p of this.parts) { ctx.globalAlpha = Math.max(0, p.life * 1.6); ctx.fillStyle = p.c; ctx.fillRect(p.x, p.y, p.s, p.s); }
      ctx.globalAlpha = 1;
      if (this.trail.length > 1 && this.down) {
        const now = performance.now();
        ctx.lineCap = 'round';
        for (let k = 1; k < this.trail.length; k++) {
          const a = this.trail[k - 1], b = this.trail[k];
          const f = 1 - (now - b.t) / 140;
          ctx.strokeStyle = `rgba(120,220,255,${(0.35 * f).toFixed(2)})`; ctx.lineWidth = 14 * this.dpr * f;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
          ctx.strokeStyle = `rgba(255,255,255,${f.toFixed(2)})`; ctx.lineWidth = 4 * this.dpr * f;
          ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
        }
      }
      for (const p of this.pops) {
        ctx.globalAlpha = Math.min(1, p.life * 2);
        ctx.font = `900 ${Math.round(22 * this.dpr)}px -apple-system, system-ui, sans-serif`;
        ctx.lineWidth = 5 * this.dpr; ctx.strokeStyle = '#120c24'; ctx.strokeText(p.txt, p.x, p.y);
        ctx.fillStyle = '#ffd84a'; ctx.fillText(p.txt, p.x, p.y);
        if (p.big) { p.big = window.VOZ_I18N?.t?.(p.big) || p.big; ctx.font = `900 ${Math.round(30 * this.dpr)}px -apple-system, system-ui, sans-serif`; ctx.strokeText(p.big, p.x, p.y - 34 * this.dpr); ctx.fillStyle = '#ff7ad9'; ctx.fillText(p.big, p.x, p.y - 34 * this.dpr); }
      }
      ctx.globalAlpha = 1;
      const sc = root.querySelector('.tdah-slice-score');
      const txt = `${this.score}`;
      if (sc.querySelector('b').textContent !== txt) sc.querySelector('b').textContent = txt;
      const sub = this.combo >= 2 ? `combo ×${this.combo} · récord ${this.best}` : `récord ${this.best}`;
      if (sc.querySelector('small').textContent !== sub) sc.querySelector('small').textContent = sub;
    },
  };

  /* ---------- Timer: sesiones de concentración ---------- */
  const TIMER = {
    mins: +(LS('timer-min') || 25), phase: 'idle', end: 0, left: 0, total: 0, sessions: 0,
    today() { const d = new Date().toISOString().slice(0, 10); const v = JSON.parse(LS('timer-dia') || '{}'); return v.d === d ? v.n : 0; },
    bump() { const d = new Date().toISOString().slice(0, 10); const n = this.today() + 1; LS('timer-dia', JSON.stringify({ d, n })); return n; },
    start(kind = 'focus') {
      const m = kind === 'focus' ? this.mins : (this.today() % 4 === 0 ? 15 : 5);
      this.phase = kind; this.total = m * 60; this.end = Date.now() + this.total * 1000; this.left = this.total;
      if (kind === 'focus' && host && !st.playing) host.toggle();
      SOUND.chime([520, 660]);
      this.render(true);
    },
    pause() {
      if (this.phase === 'focus' || this.phase === 'break') { this.left = Math.max(0, (this.end - Date.now()) / 1000); this.paused = this.phase; this.phase = 'paused'; if (host && st.playing && this.paused === 'focus') host.toggle(); }
      else if (this.phase === 'paused') { this.phase = this.paused; this.end = Date.now() + this.left * 1000; if (this.phase === 'focus' && host && !st.playing) host.toggle(); }
      this.render(true);
    },
    stop() { this.phase = 'idle'; this.left = 0; this.render(true); },
    tick() {
      if (this.phase !== 'focus' && this.phase !== 'break') return this.render();
      this.left = Math.max(0, (this.end - Date.now()) / 1000);
      if (this.left <= 0) {
        if (this.phase === 'focus') {
          if (host && st.playing) host.toggle();
          const n = this.bump();
          SOUND.chime();
          this.msg = n === 1 ? '¡Sesión completa! Es la primera de hoy. Tomate un descanso.' : `¡Sesión completa! Ya van ${n} hoy. Tomate un descanso.`;
          this.start('break');
          return;
        }
        SOUND.chime([880, 660, 880]);
        this.msg = 'Terminó el descanso. ¿Otra sesión?';
        this.phase = 'done';
      }
      this.render();
    },
    render(force) {
      const box = root.querySelector('.tdah-timer');
      if (!box || box.hidden) return;
      const mm = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
      const running = this.phase === 'focus' || this.phase === 'break' || this.phase === 'paused';
      const shown = running ? this.left : this.mins * 60;
      const set = (sel, v) => { const n = box.querySelector(sel); if (n.textContent !== v) n.textContent = v; };
      set('.tm-time', mm(Math.ceil(shown)));
      const ph = this.phase === 'paused' ? this.paused : this.phase;
      set('.tm-label', ph === 'focus' ? 'Concentración' : ph === 'break' ? 'Descanso' : this.phase === 'done' ? 'Listo' : 'Sesión de concentración');
      set('.tm-msg', this.msg || (this.phase === 'idle' ? 'Elegí cuánto tiempo y empezá: la lectura arranca sola y se pausa al terminar.' : ''));
      set('.tm-today', `Sesiones de hoy: ${this.today()}`);
      const frac = running && this.total ? 1 - this.left / this.total : 0;
      box.querySelector('.tm-ring circle.fg').style.strokeDashoffset = String(Math.round(603 * (1 - frac)));
      box.dataset.phase = ph;
      if (force) {
        box.querySelector('.tm-presets').hidden = running;
        box.querySelectorAll('.tm-presets button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.m === this.mins)));
        const go = box.querySelector('.tm-go');
        go.textContent = this.phase === 'idle' || this.phase === 'done' ? '▶ Empezar' : this.phase === 'paused' ? '▶ Seguir' : '❚❚ Pausar';
        box.querySelector('.tm-stop').hidden = !running;
      }
    },
    build() {
      const box = root.querySelector('.tdah-timer');
      box.innerHTML = `
        <p class="tm-label"></p>
        <div class="tm-ring"><svg viewBox="0 0 220 220" aria-hidden="true"><circle class="bg" cx="110" cy="110" r="96"/><circle class="fg" cx="110" cy="110" r="96"/></svg>
          <span class="tm-time" role="timer" aria-live="off"></span></div>
        <div class="tm-presets" role="group" aria-label="Duración"></div>
        <div class="tm-actions"><button class="tm-go" type="button"></button><button class="tm-stop" type="button">Terminar</button></div>
        <p class="tm-msg" role="status"></p>
        <p class="tm-today"></p>`;
      for (const m of [10, 15, 25, 45, 60]) {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.m = m; b.textContent = `${m} min`;
        b.onclick = (e) => { e.stopPropagation(); this.mins = m; LS('timer-min', m); this.render(true); };
        box.querySelector('.tm-presets').append(b);
      }
      box.querySelector('.tm-go').onclick = (e) => { e.stopPropagation(); this.msg = ''; if (this.phase === 'idle' || this.phase === 'done') this.start(); else this.pause(); };
      box.querySelector('.tm-stop').onclick = (e) => { e.stopPropagation(); this.msg = ''; this.stop(); };
      this.render(true);
    },
  };

  /* ---------- Bucle (solo mientras está abierto) ---------- */
  // Resolución baja a propósito (pixel art): pocos píxeles que dibujar = poca batería.
  function resize() {
    const r = root.getBoundingClientRect();
    const cw = Math.max(1, r.width);
    const ch = Math.max(1, r.height);
    const box = root.querySelector('.tdah-caption');
    box.removeAttribute('style');
    if (mode === 'saltar') {
      const scale = Math.max(2, Math.min(4, Math.round(Math.min(cw / 300, ch / 220))));
      W = Math.ceil(cw / scale);
      H = Math.ceil(ch / scale);
      const textW = Math.round(Math.min(cw * 0.9, 860));
      const textLeft = Math.round((cw - textW) / 2);
      const fs = Math.round(Math.max(19, Math.min(30, cw / 24)));
      Object.assign(GEO, {
        scale, gy: Math.round(H * 0.5), textW, textLeft,
        font: `600 ${fs}px Georgia, "Iowan Old Style", serif`,
      });
      GEO.heroX = Math.max(14, Math.round((textLeft + textW * 0.06) / scale));
      GEO.textTop = GEO.gy * scale + Math.round(scale * 6);
      GEO.key = `${cw}x${ch}`;
      Object.assign(box.style, { left: `${textLeft}px`, width: `${textW}px`, top: `${GEO.textTop}px`, font: GEO.font });
      if (GAME.art) GAME.art = null;
    } else if (mode === 'slicer') { // nítido, a la resolución de la pantalla
      SLICE.dpr = Math.min(2, window.devicePixelRatio || 1);
      W = Math.round(cw * SLICE.dpr); H = Math.round(ch * SLICE.dpr);
    } else if (mode !== 'fondo') { // páginas, palabras y timer no usan el dibujo
      W = 8; H = 8;
    } else {
      W = scene === 'corredor' && mode === 'fondo'
        ? Math.round(Math.min(400, Math.max(200, cw / 3)))
        : Math.round(Math.min(320, Math.max(160, cw / 4)));
      H = Math.max(200, Math.min(W * 3, Math.round(W * (ch / cw))));
    }
    cv.width = W; cv.height = H;
    ctx.imageSmoothingEnabled = mode === 'slicer';
    if (mode === 'fondo') S[scene].init?.();
    caption.key = '';
  }

  function frame(now) {
    raf = 0;
    if (!host) return;
    const real = Math.min(5, (now - (last || now)) / 1000); // tiempo real: si el navegador frena la animación, el juego de páginas no pierde producción
    const dt = Math.min(0.1, real);
    last = now;
    st = host.state() || st;
    acc += dt;
    t += dt;
    const i = renderCaption();
    if (mode === 'fondo') {
      if (sceneChoice === 'aleatorio' && !cv.classList.contains('fade') && Date.now() - sceneAt > RANDOM_EVERY) showScene(randomScene(scene));
      if (acc >= 1 / 30 || !st.playing) { S[scene].draw(acc, st.playing); acc = 0; }
    } else if (mode === 'saltar') {
      if (st.playing) GAME.update(dt);
      GAME.draw();
      hud(st.playing ? '' : '⏸ En pausa');
    } else if (mode === 'palabras') {
      HUNT.tick(i);
    } else if (mode === 'slicer') {
      SLICE.update(dt); SLICE.draw();
    } else if (mode === 'paginas') {
      PAGES.tick(real);
    } else if (mode === 'timer') {
      TIMER.tick();
    }
    schedule();
  }

  // Mientras suena, cuadros seguidos (el fondo dibuja 30 por segundo); en pausa, casi nada.
  function schedule() {
    if (!host || raf || timer) return;
    if (document.hidden) return;
    if (st.playing || mode === 'slicer' || (mode === 'paginas' && PAGES.golden)) raf = requestAnimationFrame(frame);
    else timer = setTimeout(() => { timer = 0; frame(performance.now()); }, 400);
  }

  function hud(paused) {
    const lv = root.querySelector('.tdah-level');
    const text = `Nivel ${GAME.level} · ${GAME.levelName()}`;
    if (lv.dataset.t !== text) { lv.dataset.t = text; lv.querySelector('span').textContent = text; }
    const prog = Math.max(0, Math.min(1, (GAME.passed - GAME.base) / Math.max(1, GAME.need - GAME.base)));
    const pct = `${Math.round(prog * 100)}%`;
    const bar = lv.querySelector('b');
    if (bar.style.width !== pct) bar.style.width = pct;
    const n = String(session.notes);
    const pts = root.querySelector('.tdah-points b');
    if (pts.textContent !== n) pts.textContent = n;
    const fl = root.querySelector('.tdah-flash');
    const msg = paused || GAME.flash;
    if (fl.dataset.t !== msg) {
      fl.dataset.t = msg; fl.textContent = msg; fl.hidden = !msg;
      fl.classList.remove('pop'); void fl.offsetWidth; fl.classList.add('pop');
      if (GAME.flash && !paused) setTimeout(() => { if (GAME.flash === msg) GAME.flash = ''; }, 1800);
    }
  }

  /* ---------- Interfaz ---------- */
  function build() {
    root = document.createElement('div');
    root.className = 'tdah';
    root.hidden = true;
    root.setAttribute('role', 'dialog');
    root.setAttribute('aria-label', 'Modo TDAH');
    root.innerHTML = `
      <canvas class="tdah-cv" aria-hidden="true"></canvas>
      <div class="tdah-top">
        <div class="tdah-modes" role="tablist"></div>
        <button class="tdah-eye" type="button"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.8"/><path class="off" d="M4 20 20 4"/></svg></button>
        <button class="tdah-x" type="button" aria-label="Salir del modo TDAH">✕</button>
      </div>
      <div class="tdah-scenes">
        <div class="tdah-row tdah-scene-row" role="group" aria-label="Escenario"></div>
        <div class="tdah-sound">
          <button class="tdah-sound-btn" type="button" aria-expanded="false" aria-controls="tdah-sound-opts"><span aria-hidden="true">🔊</span><span>Sonido de fondo</span><b></b><i aria-hidden="true">›</i></button>
          <div class="tdah-sound-opts" id="tdah-sound-opts" role="group" aria-label="Sonido de fondo" hidden></div>
          <input class="tdah-vol" type="range" min="0" max="1" step="0.01" aria-label="Volumen del sonido">
        </div>
      </div>
      <div class="tdah-subs" role="group" aria-label="Juego"></div>
      <div class="tdah-pages"></div>
      <div class="tdah-timer"></div>
      <div class="tdah-slice-score" aria-live="off"><b>0</b><small></small></div>
      <p class="tdah-slice-hint">Deslizá el dedo (o arrastrá el mouse) para cortar cada palabra cuando aparezca.</p>
      <div class="tdah-level"><span></span><i><b></b></i></div>
      <div class="tdah-points" title="Notas que juntaste en esta sesión de lectura"><span>♪</span><b>0</b></div>
      <div class="tdah-flash" hidden></div>
      <div class="tdah-caption" aria-live="off"></div>
      <div class="tdah-hunt"></div>
      <div class="tdah-bottom">
        <button type="button" data-a="prev" aria-label="Frase anterior">⏮</button>
        <button type="button" data-a="toggle" class="tdah-play" aria-label="Reproducir o pausar">▶</button>
        <button type="button" data-a="next" aria-label="Frase siguiente">⏭</button>
      </div>`;
    document.body.append(root);
    cv = root.querySelector('.tdah-cv');
    ctx = cv.getContext('2d', { alpha: false });
    const modes = root.querySelector('.tdah-modes');
    for (const [id, label] of TABS) {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.tab = id; b.textContent = label; b.setAttribute('role', 'tab');
      b.onclick = (e) => { e.stopPropagation(); setMode(SUBS[id] ? (LS(`sub-${id}`) || SUBS[id][0][0]) : id); };
      modes.append(b);
    }
    const pill = (row, id, icon, label, onclick, before) => {
      const b = document.createElement('button');
      b.type = 'button'; b.dataset.id = id;
      b.innerHTML = `<span aria-hidden="true"></span><span></span>`;
      b.firstChild.textContent = icon; b.lastChild.textContent = label;
      b.onclick = (e) => { e.stopPropagation(); onclick(); };
      row.insertBefore(b, before || null);
    };
    // Orden alfabético según el idioma de la página (Aleatorio siempre primero).
    const tr = (x) => window.VOZ_I18N?.t?.(x) || x;
    const abc = (list, label) => [...list].sort((a, b) => tr(label(a)).localeCompare(tr(label(b)), window.VOZ_I18N?.locale || 'es'));
    const sceneRow = root.querySelector('.tdah-scene-row');
    pill(sceneRow, 'aleatorio', '🎲', 'Aleatorio', () => { sceneChoice = 'aleatorio'; LS('escena', 'aleatorio'); showScene(randomScene(scene)); });
    for (const [id, label] of abc(SCENES, (x) => x[1])) pill(sceneRow, id, SCENE_ICON[id], label, () => { sceneChoice = id; LS('escena', id); showScene(id); });
    // Sonido de fondo: un botón que despliega las opciones (hacia la derecha; en el celular, hacia abajo).
    const soundBox = root.querySelector('.tdah-sound');
    const opts = soundBox.querySelector('.tdah-sound-opts');
    const soundBtn = soundBox.querySelector('.tdah-sound-btn');
    const openSound = (on) => { opts.hidden = !on; soundBtn.setAttribute('aria-expanded', String(on)); soundBox.classList.toggle('open', on); };
    soundBtn.onclick = (e) => { e.stopPropagation(); openSound(opts.hidden); };
    for (const [id, icon, label] of abc(SOUNDS, (x) => x[2])) {
      pill(opts, id, icon, label, () => { SOUND.kind = id; LS('sonido', id); SOUND.sync(scene); openSound(false); syncUi(); });
    }
    // Tocar fuera del menú lo cierra.
    root.addEventListener('pointerdown', (e) => { if (!opts.hidden && !e.target.closest('.tdah-sound')) openSound(false); }, true);
    const vol = root.querySelector('.tdah-vol');
    vol.value = SOUND.vol;
    vol.oninput = () => SOUND.setVol(+vol.value);
    root.querySelector('.tdah-scenes').addEventListener('pointerdown', (e) => e.stopPropagation());
    // Word Slicer: cortar arrastrando el dedo o el mouse.
    const pt = (e) => { const r = root.getBoundingClientRect(); return [(e.clientX - r.left) * SLICE.dpr, (e.clientY - r.top) * SLICE.dpr]; };
    root.addEventListener('pointerdown', (e) => {
      if (mode !== 'slicer' || e.target.closest('button, select, input, label')) return;
      e.preventDefault();
      SLICE.down = true; SLICE.trail = [];
      SLICE.move(...pt(e));
      if (!raf) kick();
    });
    root.addEventListener('pointermove', (e) => { if (mode === 'slicer' && SLICE.down) SLICE.move(...pt(e)); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) root.addEventListener(ev, () => { SLICE.down = false; });
    // El ojito: esconde escenarios y sonido para dejar la pantalla limpia (el sonido sigue sonando). Se recuerda.
    root.querySelector('.tdah-eye').onclick = (e) => { e.stopPropagation(); clean = !clean; LS('limpio', clean ? '1' : '0'); openSound(false); syncUi(); };
    root.querySelector('.tdah-x').onclick = (e) => { e.stopPropagation(); close(); };
    root.querySelector('.tdah-bottom').onclick = (e) => {
      const a = e.target.closest('button')?.dataset.a;
      if (!a || !host) return;
      e.stopPropagation();
      host[a]?.();
      setTimeout(() => { st = host.state() || st; syncUi(); kick(); }, 150);
    };
    // Saltar: tocar cualquier parte de la pantalla (o Espacio / ↑) salta.
    root.addEventListener('pointerdown', (e) => {
      if (mode !== 'saltar' || e.target.closest('button')) return;
      e.preventDefault();
      GAME.jump();
    });
    window.addEventListener('keydown', (e) => {
      if (!host) return;
      if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); return; }
      if (mode === 'saltar' && (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w')) { e.preventDefault(); e.stopPropagation(); GAME.jump(); }
      if (mode === 'slicer' && e.key === ' ' && !e.target.closest?.('button, select, input')) { e.preventDefault(); e.stopPropagation(); SLICE.key(); }
    }, true);
    window.addEventListener('resize', () => { if (host) { resize(); kick(); } });
    document.addEventListener('visibilitychange', () => { if (host && !document.hidden) { last = 0; kick(); } });
  }

  function kick() { cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); timer = 0; last = 0; schedule(); if (!raf && !timer) frame(performance.now()); }

  // Cambia el escenario con un fundido corto (y el sonido de ambiente lo acompaña).
  function showScene(id) {
    sceneAt = Date.now();
    if (id === scene) { syncUi(); return; }
    const swap = () => { scene = id; resize(); syncUi(); kick(); SOUND.sync(scene); cv.classList.remove('fade'); };
    if (window.VOZ_A11Y?.reduceMotion?.() || mode !== 'fondo') { swap(); return; }
    cv.classList.add('fade');
    setTimeout(swap, 450);
  }

  function syncUi() {
    root.dataset.mode = mode;
    const tab = tabOf(mode);
    root.querySelectorAll('.tdah-modes button').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === tab)));
    const subs = root.querySelector('.tdah-subs');
    subs.hidden = !SUBS[tab];
    if (SUBS[tab] && subs.dataset.tab !== tab) {
      subs.dataset.tab = tab;
      subs.replaceChildren();
      for (const [id, label] of SUBS[tab]) {
        const b = document.createElement('button');
        b.type = 'button'; b.dataset.mode = id; b.textContent = label;
        b.onclick = (e) => { e.stopPropagation(); setMode(id); };
        subs.append(b);
      }
    }
    subs.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.mode === mode)));
    root.querySelectorAll('.tdah-scene-row button').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.dataset.id === sceneChoice));
      b.classList.toggle('now', sceneChoice === 'aleatorio' && b.dataset.id === scene); // en aleatorio, marca cuál se está viendo
    });
    root.querySelectorAll('.tdah-sound-opts button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.id === SOUND.kind)));
    const cur = SOUNDS.find(([id]) => id === SOUND.kind) || SOUNDS[0];
    const sb = root.querySelector('.tdah-sound-btn');
    sb.firstChild.textContent = SOUND.kind === 'off' ? '🔇' : '🔊';
    sb.querySelector('b').textContent = cur[2];
    const hasOpts = mode === 'fondo' || mode === 'timer';
    const eye = root.querySelector('.tdah-eye');
    const eyeLabel = mode === 'fondo' ? (clean ? 'Mostrar opciones de fondo y sonido' : 'Ocultar opciones de fondo y sonido') : (clean ? 'Mostrar opciones de sonido' : 'Ocultar opciones de sonido');
    eye.hidden = !hasOpts;
    eye.classList.toggle('closed', clean);
    eye.setAttribute('aria-label', eyeLabel);
    eye.title = eyeLabel;
    root.querySelector('.tdah-scenes').hidden = !hasOpts || clean;
    root.querySelector('.tdah-scene-row').hidden = mode !== 'fondo';
    root.querySelector('.tdah-vol').hidden = SOUND.kind === 'off';
    root.querySelector('.tdah-pages').hidden = mode !== 'paginas';
    root.querySelector('.tdah-timer').hidden = mode !== 'timer';
    root.querySelector('.tdah-slice-score').hidden = mode !== 'slicer';
    root.querySelector('.tdah-slice-hint').hidden = mode !== 'slicer' || SLICE.hintGone;
    root.querySelector('.tdah-hunt').hidden = mode !== 'palabras';
    root.querySelector('.tdah-level').hidden = mode !== 'saltar';
    root.querySelector('.tdah-points').hidden = mode !== 'saltar';
    const fl = root.querySelector('.tdah-flash');
    fl.hidden = true; fl.dataset.t = '';
    root.querySelector('.tdah-level').dataset.t = '';
    root.querySelector('.tdah-play').textContent = st.playing ? '❚❚' : '▶';
    caption.key = '';
  }

  function setMode(m) {
    if (mode === 'paginas') PAGES.teardown(); // devuelve el texto a su lugar y guarda
    mode = m;
    LS('modo', m);
    if (SUBS[tabOf(m)]) LS(`sub-${tabOf(m)}`, m);
    if (m === 'saltar' && !GAME.ready) GAME.reset();
    if (m === 'palabras') { HUNT.reset(); HUNT.render(); }
    if (m === 'slicer') { SLICE.reset(); SLICE.hintGone = false; }
    resize();
    syncUi();
    if (m === 'paginas') PAGES.build();
    if (m === 'timer') TIMER.build();
    kick();
  }

  function open(h) {
    if (!root) build();
    host = h;
    root.hidden = false;
    document.documentElement.classList.add('tdah-on');
    st = host.state() || st;
    sceneAt = Date.now();
    setMode(mode);
    SOUND.sync(scene);
    // Botón de play al día aunque se pause desde los auriculares.
    clearInterval(open.poll);
    open.poll = setInterval(() => {
      if (!host) return;
      const was = st.playing;
      st = host.state() || st;
      root.querySelector('.tdah-play').textContent = st.playing ? '❚❚' : '▶';
      if (was !== st.playing) kick();
    }, 700);
  }

  function close() {
    if (!root || !host) return;
    const h = host;
    host = null;
    cancelAnimationFrame(raf); raf = 0; clearTimeout(timer); timer = 0;
    clearInterval(open.poll);
    SOUND.sync(scene);
    if (mode === 'paginas') PAGES.teardown();
    if (TIMER.phase === 'focus' || TIMER.phase === 'break') { // al salir, el timer queda en pausa (la lectura sigue como estaba)
      TIMER.left = Math.max(0, (TIMER.end - Date.now()) / 1000); TIMER.paused = TIMER.phase; TIMER.phase = 'paused';
    }
    root.hidden = true;
    document.documentElement.classList.remove('tdah-on');
    h.onClose?.();
  }

  // Al volver a la biblioteca termina la sesión de lectura: puntos y nivel vuelven a empezar.
  function newSession() {
    session.notes = 0;
    session.hunt = 0;
    GAME.ready = false;
  }

  window.TDAH = { open, close, newSession, get isOpen() { return !!host; }, _prueba: { GAME, HUNT, S, SOUND, PAGES, SLICE, TIMER, session, currentWord, words } };
})();
