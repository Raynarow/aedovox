// Exploring the book never writes to the reader. Only a confirmed jump can be undone.
export function pagePreview({R, isPdf, chapterAt, jumpTo, loadPdf}) {
  const get = id => document.getElementById(id);
  const sliders = [get('page-slider'), get('mobile-slider')];
  const panel = get('page-preview');
  const undoButtons = [get('page-undo'), get('mobile-undo')];
  const [page, part, go, cancel, undo, empty, preview] = ({
    es: ['Página','Parte','Moverme aquí','Cancelar','Deshacer','Sin texto en esta página','Vista previa'],
    en: ['Page','Part','Move here','Cancel','Undo','No text on this page','Preview'],
    pt: ['Página','Parte','Ir para cá','Cancelar','Desfazer','Página sem texto','Prévia']
  })[document.documentElement.lang] || [];
  const label = p => (isPdf(R.book) ? page : part) + ' ' + (p+1) + ' / ' + R.pages.length;
  let target = null, origin = null, active, timer, task, revision = 0;
  get('page-go').textContent = go;
  get('page-cancel').textContent = cancel;
  get('page-caption').textContent = preview;

  function sync() {
    for (const slider of sliders) {
      slider.max = R.pages.length;
      slider.disabled = R.pages.length < 2;
      slider.value = (target ?? R.page) + 1;
      slider.setAttribute('aria-label', isPdf(R.book) ? page : part);
      slider.setAttribute('aria-valuetext', label(target ?? R.page));
    }
    for (const button of undoButtons) {
      button.hidden = !origin;
      button.textContent = '↶ ' + undo;
      if (origin) button.title = undo + ' · ' + label(origin.page) + ' (⌘Z / Ctrl+Z)';
    }
  }
  function clearImage() {
    revision++;
    clearTimeout(timer);
    task?.cancel();
    task = null;
    get('page-image').replaceChildren();
  }
  async function thumbnail(p, rev) {
    try {
      const pdf = await loadPdf();
      if (rev !== revision) return;
      const sheet = await pdf.getPage(p+1);
      if (rev !== revision) return;
      const {width,height} = sheet.getViewport({scale:1});
      const viewport = sheet.getViewport({scale:Math.min(220/width,300/height)});
      const canvas = document.createElement('canvas');
      canvas.width = viewport.width;
      canvas.height = viewport.height;
      task = sheet.render({canvasContext:canvas.getContext('2d'),viewport});
      await task.promise;
      if (rev === revision) get('page-image').append(canvas);
    } catch { /* Text and page number still work without the PDF or after cancellation. */ }
  }
  function place() {
    if (target === null) return;
    active = sliders.find(s => s.getClientRects().length);
    if (!active) return dismiss();
    const rect = active.getBoundingClientRect();
    const above = rect.top > Math.min(280,innerHeight/2);
    panel.style.bottom = above ? (innerHeight-rect.top+6)+'px' : 'auto';
    panel.style.top = above ? 'auto' : (rect.bottom+6)+'px';
    panel.style.maxHeight = Math.max(90,(above ? rect.top : innerHeight-rect.bottom)-18)+'px';
    panel.style.left = Math.max(10, Math.min(innerWidth-panel.offsetWidth-10,
      rect.left+(rect.width-panel.offsetWidth)/2))+'px';
  }
  function show(slider) {
    if (!R.book || slider.disabled) return;
    const p = Number(slider.value)-1;
    if (target === p) return;
    target = p;
    clearImage();
    const chapter = chapterAt(p,0);
    get('page-number').textContent = label(p);
    get('page-excerpt').textContent = R.pages[p]?.slice(0,10).join(' ').trim().slice(0,700) || empty;
    get('page-excerpt').lang = R.lang;
    get('page-chapter').textContent = chapter && !chapter.generated ? chapter.title : R.book.title;
    get('page-go').disabled = p === R.page;
    panel.hidden = false;
    slider.setAttribute('aria-valuetext', label(p));
    place();
    if (isPdf(R.book)) timer = setTimeout(thumbnail,140,p,revision);
  }
  function dismiss(focus=false) {
    if (target === null) return;
    target = null;
    clearImage();
    panel.hidden = true;
    sync();
    if (focus) active?.focus({preventScroll:true});
  }
  function restore() {
    if (!origin || origin.book !== R.book) return;
    const pos = origin;
    origin = null;
    dismiss();
    jumpTo(pos.page,pos.s);
    sync();
    sliders.find(s=>s.getClientRects().length)?.focus({preventScroll:true});
  }
  get('page-go').onclick = () => {
    if (target === null || target === R.page) return;
    const p = target;
    origin = {book:R.book,page:R.page,s:R.s};
    dismiss(true);
    jumpTo(p,0);
  };
  get('page-cancel').onclick = () => dismiss(true);
  for (const button of undoButtons) button.onclick = restore;
  for (const slider of sliders) {
    slider.onpointerdown = e => { if (e.button === 0) show(slider); };
    slider.oninput = slider.onchange = () => show(slider);
    slider.onpointercancel = () => dismiss();
    slider.onkeydown = e => {
      if (e.key === 'Enter' && target !== null) { e.preventDefault(); get('page-go').focus(); }
    };
  }
  document.addEventListener('pointerdown', e => {
    if (!sliders.includes(e.target) && !panel.contains(e.target)) dismiss();
  },true);
  window.addEventListener('resize',place);
  function key(e) {
    if (!R.book || get('reader').hidden || document.querySelector('dialog[open]') ||
        e.target.isContentEditable || e.target.closest('textarea,select,input:not([type=range]),[role=textbox]')) return false;
    if (e.key === 'Escape' && target !== null) dismiss(true);
    else if ((e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey && e.key.toLowerCase()==='z' && (origin || target !== null)) {
      if (!e.repeat) target !== null ? dismiss(true) : restore();
    } else return false;
    e.preventDefault();
    return true;
  }
  return {key, dismiss, reset(){origin=null; dismiss(); undoButtons.forEach(b=>b.hidden=true);},
    sync(){sync(); if (target !== null) {get('page-go').disabled = target === R.page; place();}}};
}
