(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;

  const FONTS = [
    ['Literata', 'Georgia, serif'], ['Source Serif 4', 'Georgia, serif'], ['EB Garamond', 'Georgia, serif'],
    ['Atkinson Hyperlegible Next', 'system-ui, sans-serif'], ['Inter', 'system-ui, sans-serif'], ['Lexend', 'system-ui, sans-serif'],
    ['OpenDyslexic', 'system-ui, sans-serif'],
  ];
  const THEMES = {
    white: ['White', '#ffffff', '#1c1c1c'], warm: ['Warm', '#fbf3e4', '#33291c'], sepia: ['Sepia', '#ecdcbc', '#40301a'], green: ['Green', '#dbe8d6', '#1d2c1c'],
    grey: ['Grey', '#3a3d40', '#e9eaeb'], night: ['Night', '#17181a', '#cfd0d2'], black: ['Black', '#000000', '#c4c4c4'], own: ['Your own'],
  };
  const SLIDERS = [
    ['size', 'Text size', 14, 40, 1, v => v + ' px'],
    ['width', 'Line length', 35, 100, 1, v => 'about ' + v + ' letters'],
    ['leading', 'Line spacing', 1.2, 2.4, 0.05, v => v.toFixed(2)],
    ['gap', 'Paragraph spacing', 0, 2, 0.1, v => v.toFixed(1)],
    ['tracking', 'Letter spacing', -0.02, 0.12, 0.01, v => v.toFixed(2)],
    ['weight', 'Boldness', 300, 700, 10, v => String(v)],
  ];
  const DEFAULTS = {
    font: 'Literata', theme: 'warm', ownBg: '#fdf6f0', ownInk: '#2a1f26', size: 20, width: 66, leading: 1.6, gap: 0.9, tracking: 0, weight: 400,
    justify: false, indent: false, split: true, rate: 1,
  };
  const SAMPLE = {
    id: 'sample', title: 'A sample: messy text, repaired',
    raw: `This page began as the kind of text a library database hands
you: every line cut short, words split by hy-
phens, and page numbers dropped into the middle of a sen-
tence. Press Aa above and switch off "Repair broken lines
in this text" to see how it looked.

                                                        41

WHAT WAS REPAIRED

Lines that were cut to fit a narrow page are joined, so the
text can fill whatever width you choose. Words broken at the
end of a line are made whole again. Page numbers and running
titles are removed, and a sentence that was interrupted by

                                                        42

the bottom of a page carries on as if nothing had happened.

MAKE IT YOURS

Try a different font, a larger size or a darker page. Changes
appear here straight away and apply to every text you open.
Your place in each text is saved, so you can close it and
come back later.

When you are ready, go back to your texts and paste in
something of your own. You can remove this sample there.`,
  };

  let settings = { ...DEFAULTS, ...Store.settings() };
  let docs = [], current = null, richPaste = null, toastTimer = 0, saveTimer = 0;

  /* --- Small helpers --- */
  function el(tag, props = {}, ...children) {
    const e = Object.assign(document.createElement(tag), props);
    e.append(...children);
    return e;
  }
  function toast(message, undo, ms = 6000) {
    const [text, button] = $('toast').children;
    text.textContent = message;
    button.hidden = !undo;
    button.onclick = () => { $('toast').hidden = true; undo(); };
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    if (ms) toastTimer = setTimeout(() => { $('toast').hidden = true; }, ms);
  }
  const words = text => (text.match(/\S+/g) || []).length;
  const minutes = n => { const m = Math.max(1, Math.round(n / 230)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
  const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  async function persist(doc) {
    try { await Store.put('docs', doc); return true; }
    catch { toast('This text could not be saved, because the browser is out of space. You can still read it now.'); return false; }
  }

  /* --- Home --- */
  function renderHome() {
    const q = $('filter').value.trim().toLowerCase();
    const shown = docs.filter(d => !q || (d.title + ' ' + d.plain).toLowerCase().includes(q)).sort((a, b) => b.opened - a.opened);
    $('cards').replaceChildren(...shown.map(d => {
      const bar = el('i');
      bar.style.width = Math.round((d.pos || 0) * 100) + '%';
      const open = el('button', { className: 'thumb', type: 'button', onclick: () => openDoc(d.id) }, el('b', { textContent: d.title }), d.plain.slice(0, 420), bar);
      open.setAttribute('aria-label', `Read ${d.title}`);
      const remove = el('button', { type: 'button', textContent: 'Remove', onclick: () => removeDoc(d) });
      remove.setAttribute('aria-label', `Remove ${d.title}`);
      const status = d.pos > 0.98 ? 'Finished' : d.pos > 0.01 ? `${minutes(d.words * (1 - d.pos))} left` : minutes(d.words);
      return el('li', {}, open, el('div', { className: 'under' }, el('span', { textContent: status }), remove));
    }));
    $('empty').hidden = shown.length > 0;
    $('empty').textContent = q ? 'No text contains those words.' : 'Nothing here yet. Paste some text or open a file, and it will be kept here for next time.';
  }

  async function addDoc(part) {
    const plain = Import.plain(part.html).replace(/\s+/g, ' ').trim();
    const doc = { id: newId(), added: Date.now(), opened: Date.now(), pos: 0, clean: true, words: words(plain), ...part, plain };
    docs.push(doc);
    await persist(doc);
    return doc;
  }

  async function removeDoc(doc) {
    docs = docs.filter(d => d !== doc);
    renderHome();
    await Store.remove('docs', doc.id);
    toast(`Removed “${doc.title}”.`, async () => { docs.push(doc); await persist(doc); renderHome(); });
  }

  async function addFiles(files) {
    let last = null, done = 0;
    const failed = [];
    for (const file of files) {
      const label = files.length > 1 ? `${file.name}: ` : '';
      toast(`${label}Opening`, null, 0);
      try { last = await addDoc(await Import.fromFile(file, m => toast(label + m, null, 0))); done++; }
      catch (e) { console.error(e); failed.push(`${file.name}: ${e.message}`); }
    }
    $('toast').hidden = true;
    renderHome();
    if (failed.length) toast(failed.join(' '), null, 14000);
    if (done === 1 && files.length === 1) openDoc(last.id);
    else if (done) { closeDoc(); if (!failed.length) toast(`Added ${done} texts.`); }
  }

  $('paste').addEventListener('paste', e => {
    const d = e.clipboardData;
    richPaste = null;
    if (!d) return;
    if (d.files.length && !d.getData('text/plain')) { e.preventDefault(); addFiles([...d.files]); return; }
    const html = d.getData('text/html');
    if (html && !$('paste').value.trim()) setTimeout(() => { richPaste = { html, text: $('paste').value }; });
  });
  $('read').onclick = async () => {
    const text = $('paste').value;
    if (!text.trim()) { $('paste').focus(); toast('Paste some text first.'); return; }
    const doc = await addDoc(Import.fromPaste(text, richPaste && richPaste.text === text ? richPaste.html : null));
    $('paste').value = '';
    richPaste = null;
    openDoc(doc.id);
  };
  $('open').onclick = () => $('files').click();
  $('files').onchange = e => { const f = [...e.target.files]; e.target.value = ''; if (f.length) addFiles(f); };
  $('filter').oninput = renderHome;

  let dragDepth = 0;
  const hasFiles = e => e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  addEventListener('dragenter', e => { if (hasFiles(e)) { dragDepth++; $('drop').hidden = false; } });
  addEventListener('dragleave', e => { if (hasFiles(e) && --dragDepth <= 0) { dragDepth = 0; $('drop').hidden = true; } });
  addEventListener('dragover', e => { if (hasFiles(e)) e.preventDefault(); });
  addEventListener('drop', e => {
    if (!hasFiles(e)) return;
    e.preventDefault(); dragDepth = 0; $('drop').hidden = true;
    addFiles([...e.dataTransfer.files]);
  });

  /* --- Reader --- */
  const scrollRange = () => Math.max(1, $('text').getBoundingClientRect().bottom + scrollY - innerHeight * 0.75);
  const position = () => Math.min(1, Math.max(0, scrollY / scrollRange()));

  function renderText() {
    const html = current.raw && !current.clean ? Clean.rawToHtml(current.raw) : current.html;
    /* Sanitised when it was added, and again here in case stored data changed. */
    $('text').innerHTML = Import.sanitise(html);
    const blocks = [...$('text').children];
    if (blocks[0] && /^H[1-6]$/.test(blocks[0].tagName) && blocks[0].textContent.trim() === current.title) blocks[0].remove();
    if (settings.split) {
      for (const p of $('text').querySelectorAll(':scope > p:not(.as-typed)')) {
        if (p.children.length) continue;
        const parts = Clean.splitLong(p.textContent);
        if (parts.length > 1) p.replaceWith(...parts.map(t => el('p', { textContent: t })));
      }
    }
    const heads = [...$('text').querySelectorAll('h1,h2,h3')];
    $('toc-btn').hidden = heads.length < 2;
    $('toc').replaceChildren(...heads.map(h => {
      const a = el('a', { href: '#', textContent: h.textContent, className: h.tagName === 'H3' ? 'sub' : '' });
      a.onclick = e => { e.preventDefault(); panel('toc', false); h.scrollIntoView(); };
      return a;
    }));
  }

  function openDoc(id) {
    const doc = docs.find(d => d.id === id);
    if (!doc) return;
    current = doc;
    doc.opened = Date.now();
    $('title').textContent = $('bar-title').textContent = doc.title;
    $('meta').textContent = `${doc.words.toLocaleString()} words, about ${minutes(doc.words)}`;
    $('clean-row').hidden = !doc.raw;
    $('clean').checked = doc.clean;
    renderText();
    $('home').hidden = true;
    $('reader').hidden = false;
    $('toast').hidden = true;
    applyLook();
    $('page').focus({ preventScroll: true });
    if (!history.state || !history.state.reading) { try { history.pushState({ reading: true }, ''); } catch { /* sandboxed */ } }
    const go = () => { scrollTo(0, doc.pos * scrollRange()); onScroll(); };
    go();
    if (document.fonts) document.fonts.ready.then(() => { if (current === doc && Math.abs(position() - doc.pos) < 0.2) go(); });
    persist(doc);
  }

  function closeDoc() {
    if (!current) return;
    stopSpeaking();
    savePosition();
    current = null;
    panel('look', false); panel('toc', false);
    $('reader').hidden = true;
    $('home').hidden = false;
    applyLook();
    renderHome();
    scrollTo(0, 0);
  }
  $('back').onclick = () => { closeDoc(); if (history.state && history.state.reading) history.back(); };
  addEventListener('popstate', closeDoc);

  function savePosition() {
    clearTimeout(saveTimer); saveTimer = 0;
    if (!current) return;
    current.pos = position();
    persist(current);
  }
  let lastY = 0;
  function onScroll() {
    if (!current) return;
    const p = position();
    $('progress').firstElementChild.style.width = p * 100 + '%';
    $('left').textContent = p > 0.98 ? 'Finished' : `${Math.round(p * 100)}%, ${minutes(current.words * (1 - p))} left`;
    if (Math.abs(scrollY - lastY) > 12) {
      $('bar').classList.toggle('away', scrollY > lastY && scrollY > 120 && $('look').hidden && $('toc').hidden);
      lastY = scrollY;
    }
    if (!saveTimer) saveTimer = setTimeout(savePosition, 1200);
  }
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pagehide', savePosition);
  document.addEventListener('visibilitychange', () => { if (document.hidden) savePosition(); });

  $('title').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === 'Escape') { e.preventDefault(); $('title').blur(); } });
  $('title').addEventListener('blur', () => {
    if (!current) return;
    current.title = $('title').textContent.replace(/\s+/g, ' ').trim() || current.title;
    $('title').textContent = $('bar-title').textContent = current.title;
    persist(current);
  });

  function panel(id, show) {
    for (const p of ['look', 'toc']) {
      const on = p === id && show;
      $(p).hidden = !on;
      $(p + '-btn').setAttribute('aria-expanded', on);
    }
    keepPlace(() => document.body.classList.toggle('looking', id === 'look' && show));
  }
  $('look-btn').onclick = () => panel('look', $('look').hidden);
  $('toc-btn').onclick = () => panel('toc', $('toc').hidden);
  $('look-close').onclick = () => { panel('look', false); $('look-btn').focus(); };

  /* Runs a layout change while holding the line being read still on screen. */
  function keepPlace(change) {
    const anchor = current && scrollY > 80 && [...$('text').children].find(b => b.getBoundingClientRect().bottom > 90);
    if (!anchor) { change(); return; }
    const r = anchor.getBoundingClientRect(), into = (90 - r.top) / r.height;
    change();
    if (!anchor.isConnected) return;
    const n = anchor.getBoundingClientRect();
    scrollBy(0, n.top + n.height * into - 90);
  }

  /* --- Appearance --- */
  const fontStack = name => {
    const known = FONTS.find(f => f[0] === name);
    return `"${name.replace(/["\\]/g, '')}", ${known ? known[1] : 'Georgia, serif'}`;
  };
  const colours = () => (settings.theme === 'own' ? [settings.ownBg, settings.ownInk] : THEMES[settings.theme].slice(1));
  function luminance(hex) {
    const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }
  function contrast(a, b) {
    const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
  }

  function applyLook() {
    if (!THEMES[settings.theme]) settings.theme = DEFAULTS.theme;
    const [bg, ink] = colours(), s = root.style;
    s.setProperty('--page-bg', bg);
    s.setProperty('--page-ink', ink);
    s.setProperty('--page-font', fontStack(settings.font));
    s.setProperty('--size', settings.size + 'px');
    for (const k of ['width', 'leading', 'gap', 'tracking', 'weight']) s.setProperty('--' + k, settings[k]);
    s.setProperty('--align', settings.justify ? 'justify' : 'left');
    s.setProperty('--hyphens', settings.justify ? 'auto' : 'manual');
    $('page').classList.toggle('indented', settings.indent);
    document.body.style.background = current ? bg : '';
    document.querySelector('meta[name=theme-color]').content = current ? bg : '#43203b';

    document.querySelectorAll('.font-list button').forEach(b => b.setAttribute('aria-pressed', b.dataset.font === settings.font));
    document.querySelectorAll('.theme-list button').forEach(b => b.setAttribute('aria-pressed', b.dataset.theme === settings.theme));
    document.querySelector('.own-colours').hidden = settings.theme !== 'own';
    $('own-bg').value = settings.ownBg;
    $('own-ink').value = settings.ownInk;
    $('contrast').textContent = contrast(settings.ownBg, settings.ownInk) < 4.5 ? 'These colours are close together, so the text may be hard to read.' : '';
    for (const [key, , , , , show] of SLIDERS) {
      $('s-' + key).value = settings[key];
      $('s-' + key).nextElementSibling.value = show(+settings[key]);
    }
    for (const k of ['justify', 'indent', 'split']) $(k).checked = settings[k];
  }
  function set(change) {
    Object.assign(settings, change);
    Store.settings(settings);
    keepPlace(applyLook);
  }

  function renderFonts() {
    const own = [...userFonts.keys()];
    document.querySelector('.font-list').replaceChildren(...[...FONTS.map(f => f[0]), ...own].map(name => {
      const b = el('button', { type: 'button', textContent: name.replace(' Hyperlegible Next', ' Hyperlegible'), onclick: () => { $('font-name').value = ''; set({ font: name }); } });
      b.dataset.font = name;
      b.style.fontFamily = fontStack(name);
      if (name === 'OpenDyslexic') b.style.fontSize = '13px';
      return b;
    }));
  }
  const userFonts = new Map();
  async function loadFont(record) {
    const face = new FontFace(record.id, record.data);
    await face.load();
    document.fonts.add(face);
    userFonts.set(record.id, record);
  }
  $('font-upload').onclick = () => $('font-file').click();
  $('font-file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    const record = { id: file.name.replace(/\.[^.]+$/, '').replace(/["\\]/g, ''), data: await file.arrayBuffer() };
    try { await loadFont(record); } catch { toast('That file is not a font this browser can use. Try a .ttf, .otf or .woff2 file.'); return; }
    try { await Store.put('fonts', record); } catch { toast('The font works now but could not be saved for next time.'); }
    renderFonts();
    set({ font: record.id });
  };
  $('font-name').onchange = e => { const v = e.target.value.trim(); if (v) set({ font: v }); };

  document.querySelector('.theme-list').append(...Object.entries(THEMES).map(([key, [name, bg, ink]]) => {
    const b = el('button', { type: 'button', textContent: name, onclick: () => set({ theme: key }) });
    b.dataset.theme = key;
    if (bg) Object.assign(b.style, { background: bg, color: ink });
    return b;
  }));
  $('own-bg').oninput = e => set({ ownBg: e.target.value });
  $('own-ink').oninput = e => set({ ownInk: e.target.value });
  $('sliders').append(...SLIDERS.map(([key, name, min, max, step]) => {
    const input = el('input', { id: 's-' + key, type: 'range', min, max, step, oninput: e => set({ [key]: +e.target.value }) });
    const label = el('label', { textContent: name, htmlFor: 's-' + key });
    const box = el('div', { className: 'slide' }, label, input, el('output'));
    box.lastChild.style.cssText = 'grid-row:1;grid-column:2';
    return box;
  }));
  $('justify').onchange = e => set({ justify: e.target.checked });
  $('indent').onchange = e => set({ indent: e.target.checked });
  const rerender = () => { const p = position(); stopSpeaking(); renderText(); scrollTo(0, p * scrollRange()); };
  $('split').onchange = e => { set({ split: e.target.checked }); rerender(); };
  $('clean').onchange = e => { current.clean = e.target.checked; persist(current); rerender(); };
  $('reset').onclick = () => {
    const before = { ...settings };
    $('font-name').value = '';
    set(DEFAULTS); rerender();
    toast('Appearance reset.', () => { set(before); rerender(); });
  };

  /* --- Keep a copy --- */
  $('print').onclick = () => { panel('look', false); setTimeout(() => print(), 50); };
  $('save').onclick = () => {
    const [bg, ink] = colours(), esc = Clean.escapeHtml, lead = settings.leading;
    const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(current.title)}</title><style>body{margin:0;background:${bg};color:${ink};font:${settings.weight} ${settings.size}px/${lead} ${fontStack(settings.font).replace(/</g, '')}}main{max-width:${settings.width}ch;margin:auto;padding:8vh 20px}h1,h2,h3{line-height:1.2}p{margin:0 0 ${settings.gap}em}.as-typed,pre{white-space:pre-wrap}.own-number{list-style:none}img{max-width:100%}a{color:inherit}.table-scroll{overflow-x:auto}</style></head><body><main><h1>${esc(current.title)}</h1>${$('text').innerHTML}</main></body></html>`;
    const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    const a = el('a', { href: url, download: (current.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim().slice(0, 60) || 'text') + '.html' });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  };

  /* --- Listen: reads one block at a time with the device's own voice --- */
  let speech = null;
  function stopSpeaking() {
    if (!speech) return;
    speech.active = false;
    speech = null;
    speechSynthesis.cancel();
    document.querySelectorAll('.speaking').forEach(e => e.classList.remove('speaking'));
    $('listen').textContent = 'Listen';
    $('listen').classList.remove('on');
  }
  function startSpeaking() {
    const blocks = [...$('text').querySelectorAll('h1,h2,h3,h4,h5,h6,p,li,pre')].filter(b => b.textContent.trim() && !b.querySelector('p,li'));
    let i = blocks.findIndex(b => b.getBoundingClientRect().bottom > 100);
    if (i < 0) return;
    const run = speech = { active: true };
    $('listen').textContent = 'Stop';
    $('listen').classList.add('on');
    const next = () => {
      if (!run.active) return;
      document.querySelectorAll('.speaking').forEach(e => e.classList.remove('speaking'));
      const b = blocks[i++];
      if (!b) { stopSpeaking(); return; }
      b.classList.add('speaking');
      const r = b.getBoundingClientRect();
      if (r.top < 80 || r.bottom > innerHeight - 60) scrollBy({ top: r.top - innerHeight * 0.25, behavior: 'smooth' });
      /* Browsers cut off very long utterances, so feed them in short pieces. */
      const parts = Clean.splitLong(b.textContent.replace(/\s+/g, ' '), 110);
      parts.forEach((t, k) => {
        const u = new SpeechSynthesisUtterance(t);
        run.last = u;
        u.onerror = e => { if (run.active && !/interrupted|canceled/.test(e.error)) { stopSpeaking(); toast('This device could not read the text aloud.'); } };
        if (k === parts.length - 1) u.onend = next;
        speechSynthesis.speak(u);
      });
    };
    speechSynthesis.cancel();
    next();
  }
  $('listen').hidden = !('speechSynthesis' in window);
  $('listen').onclick = () => (speech ? stopSpeaking() : startSpeaking());

  /* --- Keyboard --- */
  addEventListener('keydown', e => {
    if (!current || e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA)$/.test(e.target.tagName) || e.target.isContentEditable) {
      if (e.key === 'Escape' && current && !$('look').hidden) panel('look', false);
      return;
    }
    if (e.key === 'Escape') { if (!$('look').hidden || !$('toc').hidden) panel('look', false); else $('back').click(); }
    else if (e.key === '+' || e.key === '=') set({ size: Math.min(40, settings.size + 1) });
    else if (e.key === '-') set({ size: Math.max(14, settings.size - 1) });
    else if (e.key === 'a') $('look-btn').click();
  });

  /* --- Start --- */
  (async function start() {
    renderFonts();
    applyLook();
    try {
      docs = await Store.all('docs');
      for (const f of await Store.all('fonts')) await loadFont(f).catch(() => {});
    } catch (e) { console.error(e); }
    let first = false;
    try { first = !localStorage.getItem('clearpage-seen'); localStorage.setItem('clearpage-seen', '1'); } catch { first = !docs.length; }
    if (first && !docs.length) {
      const { raw, title, id } = SAMPLE;
      await addDoc({ ...Import.fromText(raw, title), id });
    }
    if (userFonts.size) { renderFonts(); applyLook(); }
    renderHome();
    /* Ask the browser not to clear saved texts when it is short of space. */
    if (docs.length > 1 && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  })();
})();
