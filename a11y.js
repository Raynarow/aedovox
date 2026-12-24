/* Accesibilidad: contraste alto, menos movimiento, color del resaltado, espaciado del texto, tamaño de la página
   y enlaces subrayados. Se guarda en este navegador (va-a11y) y se aplica antes de mostrar nada. */
(() => {
  const KEY = 'va-a11y';
  const DEF = { hc: false, rm: null, hl: 'auto', ls: 0, ws: 0, zoom: 1, ul: false };
  const HL = {
    auto: null,
    amarillo: 'rgba(255, 200, 40, .45)', celeste: 'rgba(70, 165, 255, .38)', verde: 'rgba(70, 200, 110, .38)',
    rosa: 'rgba(255, 100, 165, .34)', naranja: 'rgba(255, 140, 50, .40)',
  };
  const HL_NAMES = { auto: 'Según el tema', amarillo: 'Amarillo', celeste: 'Celeste', verde: 'Verde', rosa: 'Rosa', naranja: 'Naranja' };
  let A;
  try { A = { ...DEF, ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { A = { ...DEF }; }
  const sysReduce = matchMedia('(prefers-reduced-motion: reduce)');
  const reduce = () => (A.rm === null ? sysReduce.matches : A.rm);

  function apply() {
    const h = document.documentElement;
    h.classList.toggle('a11y-hc', A.hc);
    h.classList.toggle('a11y-rm', reduce());
    h.classList.toggle('a11y-ul', A.ul);
    if (HL[A.hl]) h.style.setProperty('--hl-user', HL[A.hl]); else h.style.removeProperty('--hl-user');
    h.style.setProperty('--a11y-ls', A.ls ? `${A.ls}em` : 'normal');
    h.style.setProperty('--a11y-ws', A.ws ? `${A.ws}em` : 'normal');
    h.style.setProperty('--a11y-zoom', String(A.zoom || 1));
  }
  const save = () => { localStorage.setItem(KEY, JSON.stringify(A)); apply(); };
  apply();
  sysReduce.addEventListener?.('change', apply);
  window.VOZ_A11Y = { reduceMotion: reduce };

  document.addEventListener('DOMContentLoaded', () => {
    const dlg = document.getElementById('a11y-dlg');
    const open = document.getElementById('a11y-btn');
    if (!dlg || !open) return;
    const $ = (id) => document.getElementById(id);

    // Colores del resaltado
    const sw = $('a11y-hl');
    for (const [k, name] of Object.entries(HL_NAMES)) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'hl-swatch';
      b.dataset.hl = k;
      b.title = name;
      b.setAttribute('aria-label', name);
      if (HL[k]) b.style.setProperty('--sw', HL[k]);
      b.onclick = () => { A.hl = k; save(); paint(); };
      sw.append(b);
    }
    const ranges = [['a11y-ls', 'ls', (v) => (v ? `+${Math.round(v * 100)}%` : 'Normal')],
      ['a11y-ws', 'ws', (v) => (v ? `+${Math.round(v * 100)}%` : 'Normal')],
      ['a11y-zoom', 'zoom', (v) => `${Math.round(v * 100)}%`]];
    function paint() {
      $('a11y-hc').checked = A.hc;
      $('a11y-rm').checked = reduce();
      $('a11y-ul').checked = A.ul;
      sw.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.hl === A.hl)));
      for (const [id, k, fmt] of ranges) {
        $(id).value = A[k];
        $(id).setAttribute('aria-valuetext', fmt(A[k]));
        $(`${id}-out`).textContent = fmt(A[k]);
      }
    }
    $('a11y-hc').onchange = (e) => { A.hc = e.target.checked; save(); };
    $('a11y-rm').onchange = (e) => { A.rm = e.target.checked; save(); };
    $('a11y-ul').onchange = (e) => { A.ul = e.target.checked; save(); };
    for (const [id, k] of ranges) $(id).oninput = (e) => { A[k] = Number(e.target.value); save(); paint(); };
    $('a11y-reset').onclick = () => { A = { ...DEF }; save(); paint(); };
    open.onclick = () => { paint(); dlg.showModal(); };
  });
})();
