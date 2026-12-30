(function () {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;

  const FONTS = [
    ['Literata', 'Georgia, serif'], ['Source Serif 4', 'Georgia, serif'], ['EB Garamond', 'Georgia, serif'],
    ['Atkinson Hyperlegible Next', 'system-ui, sans-serif'], ['Inter', 'system-ui, sans-serif'], ['Lexend', 'system-ui, sans-serif'],
    ['Newsreader', 'Georgia, serif'], ['Gelasio', 'Georgia, serif'], ['OpenDyslexic', 'system-ui, sans-serif'],
  ];
  /* Free fonts close to each paper's own, which are licensed and can't be bundled. */
  const STYLES = {
    atlantic: { name: 'Like The Atlantic', source: 'The Atlantic', head: 'Libre Caslon Condensed', weight: 600, font: 'EB Garamond' },
    nyt: { name: 'Like The New York Times', source: 'The New York Times', head: 'Newsreader', weight: 600, font: 'Gelasio' },
  };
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
    font: 'Literata', style: '', auto: true, fetchOk: false, picksOpen: true, tab: 'picks', mine: 'back', calShown: null, kind: 'ai', readLog: [], theme: 'warm', ownBg: '#fdf6f0', ownInk: '#2a1f26', size: 20, width: 66, leading: 1.6, gap: 0.9, tracking: 0, weight: 400,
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
  let docs = [], links = [], current = null, toastTimer = 0, saveTimer = 0;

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
  const FILTER_FROM = 6;
  const CAN_FETCH = true;
  function removeButton(name, action) {
    const b = el('button', { className: 'remove', type: 'button', textContent: 'Remove', onclick: action });
    b.setAttribute('aria-label', `Remove ${name}`);
    return b;
  }
  /* Every article is in one of three states. "Not done" is where it starts. */
  const STATES = { todo: 'Not done', back: 'Come back', done: 'Done' };
  function stateButtons(name, state, action) {
    const box = el('div', { className: 'states' }, ...Object.entries(STATES).map(([key, text]) => {
      const b = el('button', { type: 'button', textContent: text, onclick: () => { if (key !== state) action(key); } });
      b.setAttribute('aria-pressed', key === state);
      return b;
    }));
    box.setAttribute('role', 'group');
    box.setAttribute('aria-label', `Status of ${name}`);
    return box;
  }

  /* The states are remembered by address in readLog, so an article read on its own
     site counts too. Entries from before version 1.10 have no state: they were read. */
  if (Array.isArray(settings.doneUrls)) {      // before version 1.8 only the addresses were kept
    settings.readLog = [...settings.readLog, ...settings.doneUrls.map(url => ({ url, at: Date.now() }))];
    delete settings.doneUrls;
    Store.settings(settings);
  }
  const stateOf = url => { const r = settings.readLog.find(x => samePage(x.url, url)); return r ? r.state || 'done' : 'todo'; };
  const docState = doc => (doc.done ? 'done' : doc.back ? 'back' : 'todo');
  function setUrl(url, state, about) {
    const { title = '', source = '', date = '', theme = '', login = false } = about;
    settings.readLog = settings.readLog.filter(r => !samePage(r.url, url));
    if (state !== 'todo') settings.readLog = [...settings.readLog, { url, state, title, source, date, theme, login, at: Date.now() }].slice(-2000);
    Store.settings(settings);
    if (state !== 'todo' && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  const pickFor = url => [...dayLists.values()].flat().find(p => samePage(p.url, url));
  /* thing is a saved text, or an article from one of the lists. */
  function setState(thing, state) {
    const doc = thing.html ? thing : savedFrom(thing.url), url = doc ? (doc.info || {}).url : thing.url;
    const before = doc ? docState(doc) : stateOf(url);
    const apply = to => {
      if (doc) {
        doc.done = to === 'done';
        doc.back = to === 'back';
        doc.readAt = to === 'todo' ? 0 : Date.now();
        doc.kept = to !== 'done';              // chosen by hand: don't mark it done on its own
        persist(doc);
      }
      if (url) setUrl(url, to, pickFor(url) || (doc ? { title: doc.title, source: doc.info.source, date: doc.info.date } : thing));
      renderHome();
      if (current && current === doc) showFinish();
    };
    apply(state);
    toast({ done: 'Moved to Done.', back: 'Moved to Come back.', todo: 'Marked as not done.' }[state], () => apply(before));
  }
  const showFinish = () => { $('finish').replaceChildren(stateButtons(current.title, docState(current), state => setState(current, state))); };

  /* What has been marked, newest first: articles from the lists and saved texts together. */
  const ownItem = d => ({ title: d.title, source: (d.info || {}).source, date: (d.info || {}).date, at: d.readAt || d.opened, url: (d.info || {}).url || '', doc: d });
  function markedItems(state) {
    const items = settings.readLog.filter(r => (r.state || 'done') === state).map(r => {
      const doc = savedFrom(r.url);
      return { ...r, title: r.title || (doc && doc.title) || Meta.titleFromUrl(r.url), source: r.source || Meta.sourceOf(r.url), doc };
    });
    const seen = new Set(items.map(r => r.doc));
    return [...items, ...docs.filter(d => docState(d) === state && !seen.has(d)).map(ownItem)].sort((a, b) => b.at - a.at);
  }
  /* Articles from the last 30 lists that have no mark yet, by day, then unfinished texts of the reader's own. */
  const RECENT = 30;
  function todoGroups() {
    const seen = new Set();
    const listed = [...days].reverse().slice(0, RECENT).map(d => [dateOf(d, { day: 'numeric', month: 'long' }), byScore(dayLists.get(d) || []).filter(p => {
      if (seen.has(p.url) || stateOf(p.url) !== 'todo') return false;
      seen.add(p.url);
      return true;
    }).map(p => ({ ...p, doc: savedFrom(p.url) }))]);
    const own = docs.filter(d => docState(d) === 'todo' && !(d.info && d.info.url && pickFor(d.info.url))).sort((a, b) => b.opened - a.opened).map(ownItem);
    return [...listed, ['Your own texts', own]].filter(g => g[1].length);
  }
  async function loadRecent() {
    const missing = days.slice(-RECENT).filter(d => !dayLists.has(d));
    if (!missing.length) return;
    await Promise.allSettled(missing.map(async d => dayLists.set(d, Meta.recommended(await getJson(`readings/${d}.json`)))));
    renderMine();
  }
  function renderMine() {
    const lists = { back: markedItems('back'), done: markedItems('done') }, mine = STATES[settings.mine] ? settings.mine : 'back';
    $('mine-box').hidden = !lists.back.length && !lists.done.length;
    $('mine-home').textContent = `My list: ${lists.back.length} to come back to, ${lists.done.length} done`;
    const focused = $('mine-kinds').contains(document.activeElement);
    $('mine-kinds').replaceChildren(...Object.entries(STATES).map(([k, name]) => chip(lists[k] ? `${name} (${lists[k].length})` : name, k === mine, () => {
      settings.mine = k;
      Store.settings(settings);
      renderMine();
      if (k === 'todo') loadRecent();
    })));
    if (focused) $('mine-kinds').querySelector('[aria-pressed=true]').focus({ preventScroll: true });
    $('mine-about').textContent = {
      todo: `What you have not marked from the last ${RECENT} days of lists, best score first. Use the calendar for older ones.`,
      back: 'Articles you want to come back to, kept in this browser.',
      done: 'Articles you have finished, kept in this browser.',
    }[mine];
    if ($('picks').hidden || $('pane-mine').hidden) return;
    const item = r => {
      const site = { href: r.url, target: '_blank', rel: 'noopener' }, here = r.url && !r.doc && CAN_FETCH && !r.login;
      const open = e => { if (r.doc) { e.preventDefault(); openDoc(r.doc.id); } else if (here) readHere(e, r); else visitSite(r); };
      return el('li', {},
        ...(r.score ? [scoreBadge(r.score)] : []),
        r.url ? el('a', { ...site, className: 'title', textContent: r.title, onclick: open }) : el('button', { className: 'title', type: 'button', textContent: r.title, onclick: open }),
        el('small', { textContent: [r.source, r.date, r.theme].filter(Boolean).join(', ') }),
        el('div', { className: 'row' },
          ...(r.doc || here ? [el('button', { className: 'mark', type: 'button', textContent: 'Open in Clearpage', onclick: open })] : []),
          ...(r.url ? [el('a', { ...site, textContent: 'Visit site', onclick: () => visitSite(r) })] : []),
          ...(r.doc && mine !== 'todo' ? [el('button', { className: 'mark', type: 'button', textContent: 'Delete saved text', onclick: () => removeDoc(r.doc) })] : [])),
        stateButtons(r.title, mine, state => setState(r.doc || r, state)));
    };
    if (mine === 'todo') {
      const was = new Map([...$('mine-list').querySelectorAll('details')].map(d => [d.dataset.name, d.open]));
      $('mine-list').replaceChildren(...todoGroups().map(([name, list], i) => fold(name, name, list.map(item), was.has(name) ? was.get(name) : !i)));
      return;
    }
    const byDay = new Map();
    for (const r of lists[mine]) {
      const name = new Date(r.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      byDay.set(name, [...(byDay.get(name) || []), r]);
    }
    $('mine-list').replaceChildren(...(byDay.size ? [] : [el('p', { textContent: `Nothing here yet. Choose ${STATES[mine]} under an article and it moves here.` })]),
      ...[...byDay].flatMap(([name, list]) => [el('h3', { textContent: `Marked on ${name}` }), el('ol', {}, ...list.map(item))]));
  }
  function fold(key, name, items, open) {
    const box = el('details', { className: 'fold', open }, el('summary', { textContent: `${name} (${items.length})` }), el('ol', {}, ...items));
    box.dataset.name = key;
    return box;
  }
  /* Finds titles for articles marked before version 1.8. */
  async function nameOldReads() {
    if (settings.readLog.every(r => r.title)) return;
    await Promise.allSettled(days.filter(d => !dayLists.has(d)).map(async d => dayLists.set(d, Meta.recommended(await getJson(`readings/${d}.json`)))));
    settings.readLog = settings.readLog.map(r => {
      const p = r.title ? null : pickFor(r.url), doc = r.title || p ? null : savedFrom(r.url);
      return p ? { ...r, title: p.title, source: p.source, date: p.date, theme: p.theme, login: p.login }
        : { ...r, title: r.title || (doc ? doc.title : Meta.titleFromUrl(r.url)) };
    });
    Store.settings(settings);
    renderHome();
  }

  function renderHome() {
    document.querySelector('.search').hidden = docs.length < FILTER_FROM;
    const q = docs.length < FILTER_FROM ? '' : $('filter').value.trim().toLowerCase();
    const shown = docs.filter(d => docState(d) === 'todo').filter(d => !q || [d.title, d.plain, ...Object.values(d.info || {})].join(' ').toLowerCase().includes(q)).sort((a, b) => b.opened - a.opened);
    /* Each line is as long as the text takes to read, and fills as it is read. */
    const longest = Math.max(1, ...docs.map(d => d.words));
    const row = d => {
      const pos = d.pos || 0, info = d.info || {}, length = el('div', { className: 'span' }, el('i'));
      length.style.width = Math.max(4, d.words / longest * 100) + '%';
      length.firstChild.style.width = pos * 100 + '%';
      const status = pos > 0.01 ? `${minutes(d.words * (1 - pos))} left` : minutes(d.words);
      return el('li', {},
        el('button', { className: 'to-read', type: 'button', onclick: () => openDoc(d.id) }, el('b', { textContent: d.title }),
          el('small', { textContent: [info.source, info.author, status].filter(Boolean).join(', ') })),
        length, el('div', { className: 'foot' }, stateButtons(d.title, 'todo', state => setState(d, state)), removeButton(d.title, () => removeDoc(d))));
    };
    $('cards').replaceChildren(...shown.map(row));
    $('empty').hidden = shown.length > 0;
    $('empty').textContent = q ? 'No text contains those words.' : 'Nothing here yet. Whatever you open or paste is kept here for next time.';

    renderPicks();
    renderMine();
    links.sort((a, b) => a.added - b.added);
    $('links-box').hidden = !links.length;
    const next = waitingFor(), first = links.find(l => l.id === asked);
    if (first) links = [first, ...links.filter(l => l !== first)];
    $('waiting').textContent = first ? (Meta.needsSignIn(first.url) ? 'This one usually needs a sign-in. Open it, sign in, then click Copy to Clearpage in your bookmarks bar.' : 'Open it, or let Clearpage fetch it with Read here.') : next ? `Opened “${next.title}”. Copy the article there, then come back and paste.` : 'Open one, sign in if it asks, copy the article, then paste it here.';
    $('links').replaceChildren(...links.map(l => el('li', { className: l === first ? 'next' : '' },
      el('a', { href: l.url, target: '_blank', rel: 'noopener', onclick: () => { l.openedAt = Date.now(); Store.put('docs', l).catch(() => {}); setTimeout(renderHome); } },
        l.title, el('small', { textContent: Meta.sourceOf(l.url) + (Meta.needsSignIn(l.url) ? ', requires additional login' : '') })),
      ...(CAN_FETCH && !Meta.needsSignIn(l.url) ? [el('button', { className: 'here', type: 'button', textContent: 'Read here', onclick: () => fetchLink(l) })] : []),
      removeButton(l.title, () => removeLink(l)))));
  }

  /* The saved link opened most recently, within the last two hours. */
  const waitingFor = () => links.filter(l => l.openedAt > Date.now() - 72e5).sort((a, b) => b.openedAt - a.openedAt)[0];

  async function removeLink(link) {
    links = links.filter(l => l !== link);
    renderHome();
    await Store.remove('docs', link.id);
    toast(`Removed “${link.title}”.`, async () => { links.push(link); await persist(link); renderHome(); });
  }

  async function addLinks(found) {
    const fresh = found.filter(f => !links.some(l => l.url === f.url));
    for (const [k, f] of fresh.entries()) {
      const link = { id: newId(), kind: 'link', added: Date.now() + k, ...f };
      links.push(link);
      await persist(link);
    }
    closeDoc();
    renderHome();
    toast(fresh.length ? `Saved ${fresh.length} ${fresh.length === 1 ? 'link' : 'links'} to collect.` : 'Those links are already saved.');
  }

  /* Opens one article by its address: .../clearpage/https://example.com/story, or a pasted link. */
  let asked = '';
  const savedFrom = url => docs.find(d => d.info && d.info.url && samePage(d.info.url, url));
  async function openAddress(url, title) {
    try { url = new URL(url).href; } catch { return; }
    if (!/^https?:/.test(url)) return;
    const have = savedFrom(url);
    if (have) { openDoc(have.id); return; }
    let link = links.find(l => l.url === url);
    if (!link) {
      link = { id: newId(), kind: 'link', added: Date.now(), url, title: title || Meta.titleFromUrl(url) };
      links.push(link);
      await persist(link);
    }
    asked = link.id;
    closeDoc();
    renderHome();
    $('links-box').scrollIntoView({ block: 'center' });
    if (CAN_FETCH && !Meta.needsSignIn(url)) fetchLink(link);
  }

  /* Browsers don't let one site read another, so open articles are fetched through
     Jina Reader. It is asked only after the reader has agreed, and gets only the address. */
  let pending = null;
  const byHand = () => (matchMedia('(pointer: coarse)').matches
    ? 'Choose Visit site, select all the text, copy it and paste it here.'
    : 'Open it, then click Copy to Clearpage in your bookmarks bar.');
  async function fetchLink(link) {
    if (!settings.fetchOk) { pending = link; $('consent').hidden = false; $('agree').focus(); return; }
    toast('Fetching the article', null, 0);
    try {
      const r = await fetch('https://r.jina.ai/' + link.url, { headers: { 'X-Respond-With': 'html' }, credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(45000) });
      if (r.status === 429) throw new Error('Too many articles were fetched in the last minute. Wait a little and try again.');
      if (r.status === 401 || r.status === 402 || r.status === 403) throw new Error('The service that fetches articles refused this request. ' + byHand());
      if (!r.ok) throw new Error('');
      const part = Import.fromHtml(await r.text(), link.title), size = measure(part.html);
      if (size.words < 150 || (size.words < 500 && /captcha|enable javascript|verify you are|access denied|subscribe to (?:continue|read|keep)|(?:sign|log) in to (?:continue|read)|already a subscriber/i.test(size.plain))) throw new Error('');
      part.info = { headline: '', author: '', date: '', source: '', items: [], ...part.info, url: link.url };
      const doc = await addDoc(part);
      links = links.filter(l => l !== link);
      await Store.remove('docs', link.id);
      openDoc(doc.id);
    } catch (e) {
      const known = /^(Too many|The service)/.test(e.message) ? e.message : 'The article could not be fetched in full. ' + byHand();
      if (!links.includes(link)) { links.push(link); await persist(link); renderHome(); }
      toast(known, null, 12000);
    }
  }
  $('agree').onclick = () => { $('consent').hidden = true; set({ fetchOk: true }); if (pending) fetchLink(pending); };
  $('decline').onclick = () => { $('consent').hidden = true; pending = null; };

  const wide = matchMedia('(min-width: 1000px)');
  /* Recommended readings: recommended.json holds the newest list, and the readings
     folder holds one file for each day, with an index of the days. */
  let picks = [], days = [], day = '', month = '';
  const dayLists = new Map();
  async function getJson(file) {
    const r = await fetch(file, { cache: 'no-cache' });
    if (!r.ok) throw new Error(`${file}: ${r.status}`);
    return r.json();
  }
  async function loadPicks() {
    const [latest, index] = await Promise.allSettled([getJson('recommended.json'), getJson('readings/index.json')]);
    if (index.status === 'fulfilled') days = Meta.readingDays(index.value);
    if (latest.status === 'fulfilled') {
      picks = Meta.recommended(latest.value);
      [day = ''] = Meta.readingDays({ dates: [latest.value.updated] });
      if (day && picks.length) { dayLists.set(day, picks); if (!days.includes(day)) days = [...days, day].sort(); }
    }
    month = day.slice(0, 7);
    renderPicks();
    restorePicks();
    if (!picks.length && days.length) await showDay(days[days.length - 1]);
    restorePicks();
    nameOldReads();
  }
  async function showDay(date) {
    const before = day;
    day = date;
    month = date.slice(0, 7);
    let note = '';
    if (!dayLists.has(date)) {
      picks = [];
      dayNote('Loading');
      renderPicks();
      try { dayLists.set(date, Meta.recommended(await getJson(`readings/${date}.json`))); }
      catch { note = 'This day could not be loaded. Check your connection and choose it again.'; }
      if (day !== date) return;
    }
    picks = dayLists.get(date) || [];
    dayNote(note);
    renderPicks();
    if (before !== date) $('picks').scrollTop = 0;
  }
  function dayNote(text) { $('day-note').textContent = text; $('day-note').hidden = !text; }
  const dateOf = (date, options) => new Date(date + 'T12:00:00Z').toLocaleDateString('en-GB', { timeZone: 'UTC', ...options });
  const monthStep = (m, by) => new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + by, 1)).toISOString().slice(0, 7);
  /* Until the reader chooses, the calendar is open only where there is room beside the page. */
  const calOpen = () => settings.calShown ?? wide.matches;
  function renderDays() {
    $('days').hidden = !days.length;
    if (!days.length) return;
    const at = days.indexOf(day), open = calOpen();
    $('day-name').textContent = dateOf(day, { weekday: 'short', day: 'numeric', month: 'short' });
    $('day-prev').disabled = at < 1;
    $('day-next').disabled = at === days.length - 1;
    $('cal').hidden = !open;
    $('cal-toggle').textContent = open ? 'Hide calendar' : 'Calendar';
    $('cal-toggle').setAttribute('aria-expanded', open);
    if (!open) return;
    $('month-name').textContent = dateOf(month + '-01', { month: 'long', year: 'numeric' });
    $('month-prev').disabled = month <= days[0].slice(0, 7);
    $('month-next').disabled = month >= days[days.length - 1].slice(0, 7);
    const first = new Date(month + '-01T12:00:00Z').getUTCDay();
    const count = new Date(Date.UTC(+month.slice(0, 4), +month.slice(5), 0)).getUTCDate();
    $('cal-grid').replaceChildren(
      ...['S', 'M', 'T', 'W', 'T', 'F', 'S'].map(d => { const s = el('small', { textContent: d }); s.setAttribute('aria-hidden', true); return s; }),
      ...Array.from({ length: count }, (_, i) => {
        const date = `${month}-${String(i + 1).padStart(2, '0')}`, b = el('button', { type: 'button', textContent: i + 1, disabled: !days.includes(date) });
        b.dataset.date = date;
        b.setAttribute('aria-label', dateOf(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }));
        if (date === day) b.setAttribute('aria-current', 'date');
        if (!i) b.style.gridColumnStart = first + 1;
        return b;
      }));
  }
  $('day-prev').onclick = () => showDay(days[days.indexOf(day) - 1]);
  $('day-next').onclick = () => showDay(days[days.indexOf(day) + 1]);
  $('month-prev').onclick = () => { month = monthStep(month, -1); renderDays(); };
  $('month-next').onclick = () => { month = monthStep(month, 1); renderDays(); };
  $('cal-toggle').onclick = () => { settings.calShown = !calOpen(); Store.settings(settings); month = day.slice(0, 7); renderDays(); };
  $('cal-grid').onclick = async e => {
    const date = e.target.dataset.date;
    if (!date) return;
    await showDay(date);
    const chosen = $('cal-grid').querySelector(`[data-date="${date}"]`);
    if (chosen) chosen.focus({ preventScroll: true });
  };

  const KINDS = { ai: 'AI', region: 'Appalachia', philosophy: 'Philosophy' };
  let theme = '';
  const byScore = list => [...list].sort((a, b) => b.score - a.score);
  function chip(text, pressed, onclick) {
    const b = el('button', { type: 'button', textContent: text, onclick });
    if (pressed !== null) b.setAttribute('aria-pressed', pressed);
    return b;
  }
  function themeChips(list, make) {
    return Object.values(Meta.THEMES).flat().map(t => [t, list.filter(p => p.theme === t).length]).filter(x => x[1]).map(([t, n]) => make(t, `${t} (${n})`));
  }
  function choose(kind, t = '') {
    const box = document.activeElement && document.activeElement.parentElement;
    settings.kind = kind;
    theme = t;
    Store.settings(settings);
    renderPicks();
    const pressed = box && ['kinds', 'pick-themes'].includes(box.id) && box.querySelector('[aria-pressed=true]');
    if (pressed) pressed.focus({ preventScroll: true });
  }
  /* The chosen list, best score first. AI is split by how recent the articles are;
     the others can be narrowed to one theme. */
  function groups() {
    const kind = KINDS[settings.kind] ? settings.kind : 'ai', shown = byScore(picks.filter(p => p.list === kind && stateOf(p.url) === 'todo'));
    const kinds = Object.keys(KINDS).filter(k => k === kind || [...dayLists.values()].some(l => l.some(p => p.list === k)));
    $('kinds').hidden = kinds.length < 2;
    $('kinds').replaceChildren(...kinds.map(k => {
      const n = picks.filter(p => p.list === k && stateOf(p.url) === 'todo').length;
      return chip(KINDS[k] + (n ? ` (${n})` : ''), k === kind, () => choose(k));
    }));
    if (!shown.some(p => p.theme === theme)) theme = '';
    $('pick-themes').hidden = !Meta.THEMES[kind].length || !shown.length;
    $('pick-themes').replaceChildren(chip('All', !theme, () => choose(kind)), ...themeChips(shown, (t, label) => chip(label, t === theme, () => choose(kind, t))));
    const on = $('pick-themes').querySelector('[aria-pressed=true]');
    requestAnimationFrame(() => { $('pick-themes').scrollLeft = on.offsetLeft - $('pick-themes').offsetLeft - 60; });
    if (Meta.THEMES[kind].length) return [['', theme ? shown.filter(p => p.theme === theme) : shown]];
    const recent = shown.filter(p => p.recent);
    return recent.length ? [['From the last month', recent], ['Worth going back to', shown.filter(p => !p.recent)]].filter(g => g[1].length) : [['', shown]];
  }
  /* The newest list, one tap from the home page. */
  function renderToday() {
    const last = days[days.length - 1], list = (dayLists.get(last) || []).filter(p => stateOf(p.url) === 'todo');
    $('today').hidden = !list.length;
    if (!list.length) return;
    const go = async (kind, t) => { settings.kind = kind; theme = t || ''; togglePicks(true, 'picks'); await showDay(last); $('picks').scrollTop = 0; };
    $('today-name').textContent = `Readings for ${dateOf(last, { day: 'numeric', month: 'long' })}`;
    $('today-kinds').replaceChildren(...Object.keys(KINDS).filter(k => list.some(p => p.list === k)).map(k => chip(`${KINDS[k]} (${list.filter(p => p.list === k).length})`, null, () => go(k))));
    $('today-themes').replaceChildren(...themeChips(list, (t, label) => chip(label, null, () => go(list.find(p => p.theme === t).list, t))));
  }
  function scoreBadge(score) {
    const b = el('b', { className: 'score', textContent: score.toFixed(1), title: 'Score out of 10' });
    b.setAttribute('aria-label', `Score ${score.toFixed(1)} out of 10`);
    b.setAttribute('role', 'img');
    return b;
  }
  const hasPicks = () => picks.length > 0 || days.length > 0;
  function renderPicks() {
    $('picks-home').hidden = $('tab-picks').hidden = !hasPicks();
    renderDays();
    renderToday();
    const item = p => {
      const saved = savedFrom(p.url), site = { href: p.url, target: '_blank', rel: 'noopener' };
      const here = saved || (CAN_FETCH && !p.login);
      const more = [p.author && `By ${p.author}.`, p.minutes && `About ${p.minutes} min.`].filter(Boolean).join(' ');
      const parts = p.score ? Object.entries(Meta.SCORES).map(([k, name]) => `${name}: ${p.scores[k] ? p.scores[k] + ' of 5' : 'not known'}`).join('. ') + '.' : '';
      return el('li', {},
        ...(p.score ? [scoreBadge(p.score)] : []),
        el('a', { ...site, className: 'title', textContent: p.title, onclick: e => (here ? readHere(e, p) : visitSite(p)) }),
        el('small', { textContent: [p.source, p.date].filter(Boolean).join(', ') }),
        ...(p.theme && !theme ? [el('small', { className: 'theme', textContent: p.theme })] : []),
        ...(saved ? [el('small', { textContent: 'In your texts' })] : p.login ? [el('small', { textContent: 'Requires additional login' })] : []),
        el('div', { className: 'row' },
          ...(here ? [el('a', { ...site, textContent: 'Open in Clearpage', onclick: e => readHere(e, p) })] : []),
          el('a', { ...site, textContent: 'Visit site', onclick: () => visitSite(p) })),
        stateButtons(p.title, stateOf(p.url), state => setState(p, state)),
        ...(p.why || more ? [el('details', {}, el('summary', { textContent: 'About this' }), el('p', { textContent: [p.why, more].filter(Boolean).join(' ') }), ...(parts ? [el('p', { textContent: parts })] : []))] : []));
    };
    const shown = groups(), none = picks.length && !shown[0][1].length;
    const kind = KINDS[settings.kind] ? settings.kind : 'ai', opened = new Set([...$('pick-list').querySelectorAll('.fold[open]')].map(d => d.dataset.name));
    const folds = ['back', 'done'].map(k => [k, byScore(picks.filter(p => p.list === kind && stateOf(p.url) === k))]).filter(f => f[1].length)
      .map(([k, list]) => fold(k, STATES[k], list.map(item), opened.has(k)));
    const allMarked = folds.length ? [el('p', { textContent: `You have marked all the ${KINDS[kind]} articles for this day.` })] : null;
    $('pick-list').replaceChildren(...(none ? allMarked || [el('p', { textContent: `There are no ${KINDS[kind]} articles for this day.` }), el('button', { type: 'button', textContent: 'Go to the newest list', onclick: () => showDay(days[days.length - 1]) })] : []), ...shown.flatMap(([name, list]) => [...(name ? [el('h3', { textContent: name })] : []), el('ol', {}, ...list.map(item))]),
      ...folds);
  }

  /* The sidebar sits beside the home page on a wide screen, where it stays open or
     closed as the reader left it. Elsewhere it opens over the page. */
  function showPicks(on, tab = settings.tab) {
    if (tab === 'read') tab = settings.tab = 'mine';
    if (!hasPicks() && tab === 'picks') tab = 'texts';
    for (const t of ['picks', 'texts', 'mine']) {
      $('tab-' + t).setAttribute('aria-selected', t === tab);
      $('pane-' + t).hidden = t !== tab;
    }
    $('picks').hidden = !on;
    if (on) { renderHome(); if (tab === 'mine' && settings.mine === 'todo') loadRecent(); }
    keepPlace(() => document.body.classList.toggle('picks-beside', on));
    document.querySelectorAll('.picks-btn').forEach(b => b.setAttribute('aria-expanded', on));
  }
  const restorePicks = () => showPicks(!current && wide.matches && settings.picksOpen);
  function togglePicks(on, tab) {
    const from = settings.tab;
    if (!current && wide.matches) settings.picksOpen = on;
    if (tab) settings.tab = tab;
    Store.settings(settings);
    if (on && current) panel('look', false);
    showPicks(on);
    if (on) $('tab-' + (hasPicks() || settings.tab !== 'picks' ? settings.tab : 'texts')).focus();
    else $(current ? 'picks-reader' : from === 'picks' && hasPicks() ? 'picks-home' : from === 'mine' && !$('mine-box').hidden ? 'mine-home' : 'texts-home').focus();
  }
  $('picks-home').onclick = () => togglePicks(true, 'picks');
  $('texts-home').onclick = () => togglePicks(true, 'texts');
  $('tab-picks').onclick = () => togglePicks(true, 'picks');
  $('tab-mine').onclick = $('mine-home').onclick = () => togglePicks(true, 'mine');
  $('tab-texts').onclick = () => togglePicks(true, 'texts');
  $('picks-reader').onclick = () => togglePicks($('picks').hidden);
  $('picks-close').onclick = () => togglePicks(false);
  wide.addEventListener('change', restorePicks);

  const linkFor = pick => links.find(l => l.url === pick.url) || { id: newId(), kind: 'link', added: Date.now(), url: pick.url, title: pick.title };
  function readHere(e, pick) {
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    const saved = savedFrom(pick.url);
    if (saved) openDoc(saved.id); else fetchLink(linkFor(pick));
  }
  /* The article opens in a new tab. If it needs a login, remember it, so that the
     text copied there is matched to it. */
  function visitSite(pick) {
    if (!pick.login || savedFrom(pick.url)) return;
    const link = linkFor(pick);
    link.openedAt = Date.now();
    if (!links.includes(link)) links.push(link);
    persist(link);
    setTimeout(renderHome);
  }

  const measure = html => { const plain = Import.plain(html).replace(/\s+/g, ' ').trim(); return { plain, words: words(plain) }; };
  async function addDoc(part) {
    const doc = { id: newId(), v: 2, added: Date.now(), opened: Date.now(), pos: 0, clean: true, tucked: true, ...part, ...measure(part.html) };
    docs.push(doc);
    await persist(doc);
    return doc;
  }

  const samePage = (a, b) => { const path = u => { const x = new URL(u); return x.hostname + x.pathname.replace(/\/$/, ''); }; try { return path(a) === path(b); } catch { return false; } };
  /* If the pasted article is one from the reading list, tick it off there. */
  async function matchLink(doc) {
    const info = doc.info || {}, waiting = waitingFor();
    const link = links.find(l => info.url && samePage(l.url, info.url)) || links.find(l => info.headline && Meta.sameTitle(l.title, info.headline))
      || (waiting && doc.words > 150 && !info.headline && (!info.source || info.source === Meta.sourceOf(waiting.url) || !Object.values(STYLES).some(s => s.source === info.source)) ? waiting : null);
    if (!link) return null;
    const before = { title: doc.title, info: doc.info };
    doc.info = { headline: '', author: '', date: '', items: [], ...info, url: link.url, source: info.source || Meta.sourceOf(link.url) };
    if (!info.headline) doc.title = link.title;
    links = links.filter(l => l !== link);
    await Store.remove('docs', link.id);
    await persist(doc);
    return () => { Object.assign(doc, before); links.push(link); persist(doc); persist(link); if (current === doc) openDoc(doc.id); };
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

  /* Takes in pasted text: a list of links, one article, or several at once. */
  async function take(text, rich) {
    $('paste').value = '';
    typing();
    const found = Meta.links(text) || richLinks(rich);
    if (found && found.length === 1) { openAddress(found[0].url, found[0].title); return; }
    if (found) { addLinks(found); return; }
    const parts = Meta.splitArticles(text), added = [];
    if (parts.length > 1) {
      for (const p of parts) if (p.trim().length > 40) added.push(await addDoc(Import.fromText(p)));
      for (const d of added) await matchLink(d);
      closeDoc();
      renderHome();
      toast(`Added ${added.length} articles.`);
      return;
    }
    const part = Import.fromPaste(text, rich), had = part.info && part.info.url && savedFrom(part.info.url);
    if (had) {
      /* Collected before: keep the reader's place, unless this copy is clearly fuller. */
      const size = measure(part.html);
      if (size.words > had.words * 1.2) Object.assign(had, part, size, { pos: 0, title: had.title });
      openDoc(had.id);
      return;
    }
    const doc = await addDoc(part), undo = await matchLink(doc);
    openDoc(doc.id);
    if (undo) toast(`Collected “${doc.title}” from your list.`, undo);
  }
  function richLinks(rich) {
    if (!rich) return null;
    const blocks = [...new DOMParser().parseFromString(rich, 'text/html').querySelectorAll('li,p')].filter(b => b.textContent.trim() && !b.querySelector('li,p'));
    const withLink = blocks.filter(b => b.querySelector('a[href^="http"]') && b.textContent.length < 400);
    if (withLink.length < 2 || withLink.length < blocks.length * 0.8) return null;
    return withLink.map(b => b.querySelector('a[href^="http"]')).map(a => ({ url: a.href, title: a.textContent.trim().replace(/\s+/g, ' ') || a.href }));
  }

  /* Paste works anywhere in the app, not only in the box. */
  document.addEventListener('paste', e => {
    const d = e.clipboardData, t = e.target;
    if (!d || (t !== $('paste') && (/^(INPUT|TEXTAREA)$/.test(t.tagName) || t.isContentEditable))) return;
    const text = d.getData('text/plain'), rich = d.getData('text/html');
    if (d.files.length && !text) { e.preventDefault(); addFiles([...d.files]); return; }
    if (t === $('paste') && t.value.trim()) return;            // adding to something being typed
    const all = text || Import.plain(rich);
    if (!all.trim()) return;
    e.preventDefault();
    take(all, rich);
  });
  function typing() {
    const on = !!$('paste').value;
    document.querySelector('.add').classList.toggle('typing', on);
    $('read').hidden = !on;
  }
  $('paste').oninput = typing;
  $('read').onclick = () => { if ($('paste').value.trim()) take($('paste').value); };
  $('collect').onclick = () => {
    $('how').hidden = !$('how').hidden;
    $('collect').setAttribute('aria-expanded', !$('how').hidden);
  };

  /* The bookmark button. It runs on the page the reader is looking at, when they
     click it, and only copies: the article, its headline, author, date and address. */
  function grabber(app) {
    const d = document, meta = (...names) => { for (const n of names) { const m = d.querySelector(`meta[property="${n}"],meta[name="${n}"]`); if (m && m.content) return m.content; } return ''; };
    const esc = s => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), sel = String(getSelection());
    let html, text;
    if (sel.length > 400) {
      const box = d.createElement('div');
      box.append(getSelection().getRangeAt(0).cloneContents());
      html = box.innerHTML; text = sel;
    } else {
      /* The article's own text where the page marks it, otherwise the fullest part of the page. */
      const size = list => list.reduce((n, e) => n + e.innerText.length, 0);
      const body = [...d.querySelectorAll('[itemprop=articleBody],[name=articleBody]')].filter(e => !e.parentElement.closest('[itemprop=articleBody],[name=articleBody]'));
      const found = size(body) > 1500 ? body : [[...d.querySelectorAll('article,.article,main')].sort((a, b) => b.innerText.length - a.innerText.length)[0] || d.body];
      html = found.map(e => {
        const copy = e.cloneNode(true);
        copy.querySelectorAll('script,style,nav,aside,button,svg,form,footer,iframe,noscript,h1,img,picture,video,[aria-hidden=true],[hidden]').forEach(x => x.remove());
        copy.querySelectorAll('*').forEach(x => { for (const at of [...x.attributes]) if (at.name !== 'href') x.removeAttribute(at.name); });
        return copy.innerHTML;
      }).join('');
      text = found.map(e => e.innerText).join('\n\n');
    }
    const when = new Date(meta('article:published_time', 'date')), h1 = d.querySelector('h1'), by = meta('byl', 'author').replace(/^by /i, '');
    const title = (h1 && h1.innerText.trim()) || meta('og:title') || d.title;
    const head = [by && !/^http/.test(by) && 'Author: ' + by, !isNaN(when) && 'Publication date: ' + when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' }),
      'Publication title: ' + (meta('og:site_name') || location.hostname.replace(/^www\./, '')), 'Source: ' + location.href.split(/[?#]/)[0]].filter(Boolean);
    const article = { html: `<h1>${esc(title)}</h1>` + head.map(h => `<p>${esc(h)}</p>`).join('') + html, text: [title, ...head, text].join('\n\n') };
    const put = e => {
      e.preventDefault(); e.stopImmediatePropagation();
      e.clipboardData.setData('text/html', article.html);
      e.clipboardData.setData('text/plain', article.text);
    };
    addEventListener('copy', put, true);
    const ok = d.execCommand('copy');
    removeEventListener('copy', put, true);
    /* The article travels in the part of the address after #, which browsers never send
       to a server. That works even where a site cuts the link between its tabs. */
    let to = app && app + '#article=' + encodeURIComponent(JSON.stringify(article.html.length > 400 ? { html: article.html } : { text: article.text }));
    if (to.length > 1500000) to = app + '#receive';
    const note = d.createElement('div');
    note.textContent = ok ? 'Copied. ' : 'Ready. ';
    if (to) {
      const link = d.createElement('a');
      link.href = to; link.target = '_blank'; link.rel = 'noopener'; link.textContent = 'Open in Clearpage';
      link.style.cssText = 'color:#ff9a76;text-decoration:underline';
      note.append(link);
    } else note.append(ok ? 'Go to Clearpage and paste.' : 'Copying was blocked. Select the text and copy it yourself.');
    note.style.cssText = 'position:fixed;z-index:2147483647;top:20px;left:50%;transform:translateX(-50%);padding:14px 22px;border-radius:12px;background:#34122b;color:#fff;font:600 17px system-ui';
    d.body.append(note);
    setTimeout(() => note.remove(), 15000);
    if (to) open(to, '_blank');
  }
  /* Shows what went wrong instead of doing nothing. */
  const GRAB = app => `(()=>{try{(${grabber})(${JSON.stringify(app)})}catch(e){const n=document.createElement('div');n.textContent='Clearpage could not copy this page ('+e.message+'). Select the text, copy it and paste it in Clearpage.';n.style.cssText='position:fixed;z-index:2147483647;top:20px;left:20px;right:20px;padding:14px 22px;border-radius:12px;background:#34122b;color:#fff;font:600 17px system-ui';document.body.append(n);setTimeout(()=>n.remove(),15000)}})()`;

  /* Bookmarks made before version 1.5 hand the article over between tabs instead. */
  function receive() {
    if (!opener) { toast('Press paste to read the article you copied.', null, 12000); return; }
    const late = setTimeout(() => { removeEventListener('message', got); toast('Press paste to read the article you copied.', null, 12000); }, 3000);
    function got(e) {
      if (e.source !== opener || !e.data || !e.data.clearpage) return;
      const { html, text } = e.data.clearpage;
      clearTimeout(late);
      removeEventListener('message', got);
      if (typeof html === 'string' && typeof text === 'string') { closeDoc(); take(text, html); }
    }
    addEventListener('message', got);
    opener.postMessage('clearpage-ready', '*');
  }
  function route() {
    const hash = location.hash;
    if (!hash && location.href.endsWith('#')) {
      history.replaceState(null, '', location.pathname);
      $('how').hidden = false;
      toast('That bookmark was saved without its code. Delete it, then drag Copy to Clearpage to your bookmarks bar again.', null, 20000);
      return;
    }
    if (!/^#(?:read=|receive|article=)/.test(hash)) return;
    history.replaceState(null, '', location.pathname + location.search);
    if (hash.startsWith('#receive')) receive();
    else if (hash.startsWith('#article=')) {
      let sent;
      try { sent = JSON.parse(decodeURIComponent(hash.slice(9))); } catch { toast('The article did not arrive whole. Press paste to read it.', null, 12000); return; }
      const html = typeof sent.html === 'string' ? sent.html : '', text = typeof sent.text === 'string' ? sent.text : Import.plain(html.replace(/<(?=\/?(?:h\d|p|li|div|br)\b)/g, '\n\n<'));
      if (text.trim()) { closeDoc(); take(text, html); }
    }
    else { let url = ''; try { url = decodeURIComponent(hash.slice(6)); } catch { return; } openAddress(url); }
  }
  addEventListener('hashchange', route);
  const APP = /^https?:$/.test(location.protocol) ? location.href.split(/[?#]/)[0] : '';
  $('address-tip').hidden = !APP;
  $('address').textContent = APP;
  $('grab').href = 'javascript:' + encodeURIComponent(GRAB(APP));
  $('bar-keys').textContent = /Mac|iPhone|iPad/.test(navigator.platform) ? '⇧ ⌘ B' : 'Ctrl + Shift + B';
  $('grab-code').onclick = async () => {
    try { await navigator.clipboard.writeText($('grab').href); toast('Code copied. Now add a bookmark and paste it as the address.'); }
    catch { toast('Your browser blocked copying. Drag the button instead.'); }
  };
  $('grab').onclick = e => { e.preventDefault(); toast('Drag this button to your bookmarks bar. Then click it there while an article is open.'); };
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
    const html = current.raw && !current.clean ? Clean.rawToHtml(current.raw) : (!current.tucked && current.full) || current.html;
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

  function renderInfo() {
    const doc = current, info = doc.info || { items: [] };
    $('byline').textContent = [info.author, info.source, info.date].filter(Boolean).join(', ');
    $('byline').hidden = !$('byline').textContent;
    $('length').textContent = `${doc.words.toLocaleString()} words, about ${minutes(doc.words)}`;
    const items = info.items || [], safe = /^https?:/.test(info.url || '');
    $('details').hidden = !doc.tucked || (!items.length && !safe);
    $('details').querySelector('ul').replaceChildren(...items.map(t => el('li', { textContent: t })));
    $('origin').hidden = !safe;
    if (safe) $('origin').href = info.url;
    $('untuck').hidden = !doc.full;
    $('retuck').hidden = doc.tucked || !doc.full;
  }
  function setTucked(on) {
    current.tucked = on;
    persist(current);
    stopSpeaking();
    renderInfo();
    renderText();
    onScroll();
  }
  $('untuck').onclick = () => setTucked(false);
  $('retuck').onclick = () => { setTucked(true); $('details').open = false; };

  function openDoc(id) {
    const doc = docs.find(d => d.id === id);
    if (!doc) return;
    current = doc;
    doc.opened = Date.now();
    $('title').textContent = $('bar-title').textContent = doc.title;
    renderInfo();
    showFinish();
    if (doc.done) doc.pos = 0;
    $('clean-row').hidden = !doc.raw;
    $('clean').checked = doc.clean;
    $('details').open = false;
    renderText();
    $('home').hidden = true;
    $('reader').hidden = false;
    $('toast').hidden = true;
    applyLook();
    showPicks(false);
    $('page').focus({ preventScroll: true });
    if (!history.state || !history.state.reading) { try { history.pushState({ reading: true }, ''); } catch { /* sandboxed */ } }
    const go = () => { scrollTo(0, doc.pos * scrollRange()); lastY = scrollY; onScroll(); };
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
    restorePicks();
    scrollTo(0, 0);
  }
  $('back').onclick = () => { closeDoc(); if (history.state && history.state.reading) history.back(); };
  addEventListener('popstate', () => { if (!/^#(?:read=|receive|article=)/.test(location.hash)) closeDoc(); });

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
    if (p > 0.98 && scrollY > 200 && !current.done && !current.kept) {
      const doc = current;
      setState(doc, 'done');
    }
    if (Math.abs(scrollY - lastY) > 12) {
      $('bar').classList.toggle('away', scrollY > lastY && scrollY > 120 && p < 0.98 && $('look').hidden && $('toc').hidden);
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
    if (show) showPicks(false);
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

  /* The newspaper style in force: the one matching this article, or the chosen one. */
  function autoStyle() {
    const source = current && current.info && current.info.source;
    return settings.auto && source ? Object.keys(STYLES).find(k => STYLES[k].source === source) : undefined;
  }
  const activeStyle = () => autoStyle() || settings.style;

  function applyLook() {
    const chosen = activeStyle(), style = STYLES[chosen], font = style ? style.font : settings.font;
    if (!THEMES[settings.theme]) settings.theme = DEFAULTS.theme;
    const [bg, ink] = colours(), s = root.style;
    s.setProperty('--page-bg', bg);
    s.setProperty('--page-ink', ink);
    s.setProperty('--page-font', fontStack(font));
    s.setProperty('--head-font', fontStack(style ? style.head : font));
    s.setProperty('--head-weight', style ? style.weight : 700);
    s.setProperty('--size', settings.size + 'px');
    for (const k of ['width', 'leading', 'gap', 'tracking', 'weight']) s.setProperty('--' + k, settings[k]);
    s.setProperty('--align', settings.justify ? 'justify' : 'left');
    s.setProperty('--hyphens', settings.justify ? 'auto' : 'manual');
    $('page').classList.toggle('indented', settings.indent);
    document.body.style.background = current ? bg : '';
    document.querySelector('meta[name=theme-color]').content = current ? bg : getComputedStyle(document.body).backgroundColor;

    document.querySelectorAll('#fonts .font-list button').forEach(b => b.setAttribute('aria-pressed', !style && b.dataset.font === font));
    document.querySelectorAll('#styles button').forEach(b => b.setAttribute('aria-pressed', b.dataset.style === chosen));
    $('auto').checked = settings.auto;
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

  /* A font or style picked by hand wins over the automatic newspaper style. */
  const pickFont = font => set({ font, style: '', auto: settings.auto && !autoStyle() });
  document.querySelector('#styles .font-list').append(...Object.entries(STYLES).map(([key, style]) => {
    const b = el('button', { type: 'button', textContent: style.name, onclick: () => set({ style: activeStyle() === key ? '' : key, auto: settings.auto && !autoStyle() }) });
    b.dataset.style = key;
    b.style.fontFamily = `"${style.head}", Georgia, serif`;
    b.style.fontWeight = style.weight;
    return b;
  }));
  $('auto').onchange = e => set({ auto: e.target.checked });

  function renderFonts() {
    const own = [...userFonts.keys()];
    document.querySelector('#fonts .font-list').replaceChildren(...[...FONTS.map(f => f[0]), ...own].map(name => {
      const b = el('button', { type: 'button', textContent: name.replace(' Hyperlegible Next', ' Hyperlegible'), onclick: () => { $('font-name').value = ''; pickFont(name); } });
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
    pickFont(record.id);
  };
  $('font-name').onchange = e => { const v = e.target.value.trim(); if (v) pickFont(v); };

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
    set({ ...DEFAULTS, ...Object.fromEntries(['fetchOk', 'picksOpen', 'tab', 'mine', 'readLog'].map(k => [k, settings[k]])) }); rerender();
    toast('Appearance reset.', () => { set(before); rerender(); });
  };

  /* --- Keep a copy --- */
  $('print').onclick = () => { panel('look', false); setTimeout(() => print(), 50); };
  $('save').onclick = () => {
    const [bg, ink] = colours(), esc = Clean.escapeHtml, lead = settings.leading;
    const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(current.title)}</title><style>body{margin:0;background:${bg};color:${ink};font:${settings.weight} ${settings.size}px/${lead} ${getComputedStyle($('page')).fontFamily.replace(/</g, '')}}main{max-width:${settings.width}ch;margin:auto;padding:8vh 20px}h1,h2,h3{line-height:1.2}p{margin:0 0 ${settings.gap}em}h1,h2,h3{font-family:${getComputedStyle($('title')).fontFamily}}.as-typed,pre{white-space:pre-wrap}.own-number{list-style:none}img{max-width:100%}a{color:inherit}.table-scroll{overflow-x:auto}</style></head><body><main><h1>${esc(current.title)}</h1><p>${esc($('byline').textContent)}</p>${$('text').innerHTML}</main></body></html>`;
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
    if (e.key === 'Escape' && !$('picks').hidden) togglePicks(false);
    else if (e.key === 'Escape') { if (!$('look').hidden || !$('toc').hidden) panel('look', false); else $('back').click(); }
    else if (e.key === '+' || e.key === '=') set({ size: Math.min(40, settings.size + 1) });
    else if (e.key === '-') set({ size: Math.max(14, settings.size - 1) });
    else if (e.key === 'a') $('look-btn').click();
  });

  /* Texts saved by the first version get their article details tucked away too. */
  async function upgrade(doc) {
    const part = doc.raw ? Import.fromText(doc.raw, '') : Import.tuck({ title: doc.title, html: doc.html });
    if (part.info) {
      const said = [...part.info.items, part.info.headline].map(t => t.toLowerCase());
      const title = said.includes(doc.title.toLowerCase()) ? part.info.headline || Import.titleFrom(part.html, doc.title) : doc.title;
      Object.assign(doc, part, { title }, measure(part.html));
    }
    Object.assign(doc, { v: 2, tucked: true });
    await persist(doc);
  }

  /* --- Start --- */
  (async function start() {
    renderFonts();
    applyLook();
    try {
      const all = await Store.all('docs');
      links = all.filter(d => d.kind === 'link');
      docs = all.filter(d => d.kind !== 'link');
      for (const d of docs) if (d.v !== 2) await upgrade(d);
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
    if (matchMedia('(hover: hover)').matches) $('paste').focus({ preventScroll: true });
    loadPicks();
    route();
    /* Ask the browser not to clear saved texts when it is short of space. */
    if (docs.length > 1 && navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
    if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) navigator.serviceWorker.register('sw.js').catch(() => {});
  })();
})();
