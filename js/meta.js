/* Finds the information around an article (author, date, source, word count,
   copyright, database codes) and separates it from the article itself.
   Works on a list of lines or paragraphs. Pure functions, tested in Node. */
(function (root) {
  'use strict';

  const SOURCES = {
    'theatlantic.com': 'The Atlantic', 'nytimes.com': 'The New York Times', 'washingtonpost.com': 'The Washington Post', 'wsj.com': 'The Wall Street Journal',
    'newyorker.com': 'The New Yorker', 'ft.com': 'Financial Times', 'economist.com': 'The Economist', 'bloomberg.com': 'Bloomberg', 'bostonglobe.com': 'The Boston Globe',
    'foreignaffairs.com': 'Foreign Affairs', 'foreignpolicy.com': 'Foreign Policy', 'hbr.org': 'Harvard Business Review', 'technologyreview.com': 'MIT Technology Review',
    'project-syndicate.org': 'Project Syndicate', 'politico.com': 'Politico', 'statnews.com': 'STAT', 'wired.com': 'Wired', 'theguardian.com': 'The Guardian',
  };
  /* Papers that usually ask readers to sign in or subscribe. */
  const SIGN_IN = ['theatlantic.com', 'nytimes.com', 'washingtonpost.com', 'wsj.com', 'newyorker.com', 'ft.com', 'economist.com', 'bloomberg.com', 'bostonglobe.com',
    'foreignaffairs.com', 'foreignpolicy.com', 'hbr.org', 'project-syndicate.org', 'wired.com'];
  const NAMES = new Map(Object.values(SOURCES).flatMap(n => [[n.toLowerCase(), n], [n.replace(/^The /, '').toLowerCase(), n]]));
  const MONTH = '(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
  const DATE = `(?:\\d{1,2} ${MONTH},? \\d{4}|${MONTH} \\d{1,2},? \\d{4}|\\d{4}-\\d{2}-\\d{2})`;
  const DATE_LINE = new RegExp(`^(?:(?:published|updated|posted|last updated)(?: on)?:? )?(?:(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\\.?,? )?(${DATE})(?:,? (?:at )?\\d{1,2}[:.]\\d{2}.{0,16})?$`, 'i');
  const LANGUAGE = /^(?:english|spanish|french|german|italian|portuguese|dutch|chinese|japanese|arabic|hindi|nepali)$/i;
  const SECTION = /^(?:ideas|technology|opinion|culture|politics|science|business|books|magazine|health|global|world|u\.s\.|style|arts|education|economy|family|the big story|the weekend essay|guest essay|news analysis|essay|a critic at large|annals of .{3,30})$/i;
  const LABEL = /^(?:authors?|publication(?: title| info| date| year| subject)?|source(?: type)?|section|language(?: of publication)?|database|proquest document id|document (?:url|type|feature)|issn|e-?issn|credit|volume|issue|pages?|first page|publisher(?: information)?|(?:place|country) of publication|copyright|last updated|subjects?|location|people|company ?\/ ?organization|identifier ?\/ ?keyword|accession number|word count|doi|links)\s*:\s*(.*)$/i;
  const JUNK = /^(?:share|save|gift|print|e-?mail|comments?|advertisement|skip advertisement|share (?:full )?article|share this article|listen(?: to (?:this )?article)?(?: ?[·-])? ?[\d:]*(?: min)?|give this article|more from .{3,40}|sign up for .{3,90}|produced by .{3,60}|full text|headline|subscribe(?: now)?|log ?in|sign in|image|open image in new tab|enlarge this image|this link opens in a new window|\d{1,3}[- ]min(?:ute)?s?(?: read)?)$/i;
  const AD = /^(?:skip )?advertisement$/i;
  const NAME = /^\p{Lu}[\p{L}.'’-]+(?: (?:de|van|von|der|la|bin|al)\b)*(?: \p{Lu}[\p{L}.'’-]*){1,3}$/u;
  const NAMES_LIST = /^(?:\p{Lu}[\p{L}.'’-]*(?:,? (?:and|&) |, | |$)|(?:de|van|von|der|la|bin|al) ){2,14}$/u;

  function classify(t) {
    let m;
    if (/^[\d,]+ words?(?:, about .{1,20})?$/i.test(t)) return { kind: 'words' };
    if ((m = t.match(DATE_LINE))) return { kind: 'date', value: m[1] };
    const domain = t.toLowerCase().replace(/^https?:\/\//, '').replace(/^www\./, '').replace(/ \(online\)$|\/$/, '');
    if (/^(?:[a-z\d-]+\.)+(?:com|org|net|edu|gov|io|co|news|co\.uk)$/.test(domain)) return { kind: 'source', value: SOURCES[domain] || domain };
    if (NAMES.has(domain)) return { kind: 'source', value: NAMES.get(domain) };
    if (LANGUAGE.test(t)) return { kind: 'language' };
    if (/^(?:©|\(c\)|copyright\b)/i.test(t) && t.length < 260 || /all rights reserved\.?$/i.test(t) && t.length < 200) return { kind: 'copyright' };
    if (/^document [a-z\d]{10,}$/i.test(t)) return { kind: 'document' };
    if ((m = t.match(LABEL)) && t.length < 400) return { kind: 'label', name: t.split(':')[0].toLowerCase(), value: m[1].trim() };
    if ((m = t.match(/^(?:by|story by|written by|words by|essay by)\s+(.+)$/i)) && t.length < 120 && NAMES_LIST.test(m[1])) return { kind: 'byline', value: m[1] };
    if (/^(?:illustrations?|photographs?|photos?|video|graphics?) by \p{Lu}/iu.test(t) && t.length < 120 && !/\.$/.test(t)) return { kind: 'credit' };
    if (JUNK.test(t)) return { kind: 'junk' };
    return null;
  }

  /* lines: text of each line or block. Returns the indexes to take out of the
     article, and what they say. Changes nothing unless it finds clear signs. */
  function extract(lines) {
    const entries = lines.map((l, i) => ({ i, t: l.replace(/\s+/g, ' ').trim() })).filter(e => e.t);
    entries.forEach(e => { e.c = classify(e.t); });
    const drop = new Set(), info = { headline: '', author: '', date: '', source: '', url: '', items: [] };

    let end = 0;
    while (end < entries.length && end < 30) {
      const { t, c } = entries[end];
      if (!c && (t.length > 170 || (t.length > 70 && /[.!?]["”’]?$/.test(t) && end > 2))) break;
      end++;
    }
    const strongAt = [];
    for (let k = 0; k < end; k++) if (entries[k].c && !['junk', 'credit'].includes(entries[k].c.kind)) strongAt.push(k);
    /* A gap of plain lines means the article has begun (short paragraphs, dialogue). */
    for (let k = 1; k < strongAt.length; k++) {
      if (entries.slice(strongAt[k - 1] + 1, strongAt[k]).filter(e => !e.c && !NAME.test(e.t) && !/^[A-Z\d; ]{1,12}$/.test(e.t)).length > 2) { strongAt.length = k; break; }
    }
    const kinds = new Set(strongAt.map(k => entries[k].c.name || entries[k].c.kind));
    if (strongAt.length && (kinds.size > 1 || kinds.has('byline') || kinds.has('words'))) {
      const first = strongAt[0], last = strongAt[strongAt.length - 1], names = [];
      /* Names directly above the first sign are the author, unless one is the opening line. */
      let top = first;
      while (top > 0 && NAME.test(entries[top - 1].t) && !entries[top - 1].c) {
        const above = entries[top - 1].t, repeated = entries[top].t === above || entries.some((e, j) => j < last && e.c && e.c.value === above);
        if (top - 1 === 0 && !repeated) break;
        names.push(entries[top - 1].t);
        top--;
      }
      for (let k = top; k <= last; k++) {
        const e = entries[k], known = e.c || k < first || NAME.test(e.t) || /^[A-Z\d; ]{1,12}$/.test(e.t);
        if (known) drop.add(e.i);
        if (k > first && !e.c && NAME.test(e.t)) names.push(e.t);
      }
      for (let k = last + 1; k < end && entries[k].c; k++) drop.add(entries[k].i);
      for (let k = 0; k < top; k++) {
        const e = entries[k];
        if (e.c || SECTION.test(e.t)) drop.add(e.i);
        else if (!info.headline && e.t.length < 220) { info.headline = e.t; drop.add(e.i); }
      }
      if (names.length) info.author = names[0];
    }

    /* The end of the text: copyright, document codes, database fields. */
    let tail = entries.length;
    while (tail > end && entries[tail - 1].c) tail--;
    const foot = entries.slice(tail);
    if (foot.some(e => ['copyright', 'document', 'label'].includes(e.c.kind))) foot.forEach(e => drop.add(e.i));
    else foot.filter(e => e.c.kind === 'junk').forEach(e => drop.add(e.i));
    entries.forEach(e => { if (AD.test(e.t)) drop.add(e.i); });

    for (const e of entries) {
      if (!drop.has(e.i)) continue;
      const c = e.c || {};
      if (c.kind === 'byline') info.author = c.value;
      else if (c.kind === 'date') info.date = info.date || c.value;
      else if (c.kind === 'source') info.source = info.source || c.value;
      else if (c.kind === 'label') {
        const url = c.value.match(/^https?:\/\/\S+$/);
        if (/^authors?$/.test(c.name)) info.author = info.author || c.value.replace(/\.$/, '');
        else if (c.name === 'publication date') info.date = info.date || c.value;
        else if (c.name === 'publication title') info.source = info.source || NAMES.get(c.value.toLowerCase()) || c.value;
        else if (c.name === 'source' && url) info.url = url[0];
      }
      if (e.t !== info.headline && !info.items.includes(e.t)) info.items.push(e.t);
    }
    return { drop, info };
  }

  /* Database exports often hold several articles, each closed by a document code. */
  function splitArticles(text) {
    const parts = text.split(/(?<=^[ \t]*Document [A-Za-z\d]{10,}[ \t]*$)/m).filter(p => p.trim());
    return parts.length > 1 ? parts : [text];
  }

  /* Reads a pasted list of links. Returns [{url, title}] or null for ordinary text. */
  function links(text) {
    const lines = text.split(/\n/).map(l => l.trim()).filter(Boolean), found = [];
    const withUrl = lines.filter(l => /https?:\/\//.test(l)).length;
    if (!withUrl || withUrl < lines.length * 0.4 || text.length / withUrl > 600) return null;
    lines.forEach((l, k) => {
      const md = [...l.matchAll(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g)];
      if (md.length) { md.forEach(m => found.push({ title: m[1].replace(/[*_]/g, ''), url: m[2] })); return; }
      for (const m of l.matchAll(/https?:\/\/[^\s<>"]+/g)) {
        const url = m[0].replace(/[).,;]+$/, '');
        const beside = l.replace(m[0], '').replace(/^[\s\d.)*•–—-]+|[\s:|,–—(-]+$/g, '');
        const above = lines[k - 1] && !/https?:/.test(lines[k - 1]) ? lines[k - 1].replace(/^[\s\d.)*•–—-]+/, '') : '';
        found.push({ title: beside || above || titleFromUrl(url), url });
      }
    });
    const seen = new Set();
    return found.filter(f => !seen.has(f.url) && seen.add(f.url)).map(f => ({ url: f.url, title: f.title.slice(0, 200) }));
  }

  function titleFromUrl(url) {
    const u = new URL(url), part = u.pathname.split('/').filter(p => /[a-z]{3}.*-.*[a-z]{3}/i.test(p)).pop();
    const words = part && part.replace(/\.\w+$/, '').replace(/-+/g, ' ').trim();
    return words ? words[0].toUpperCase() + words.slice(1) : sourceOf(url);
  }
  function sourceOf(url) {
    const host = new URL(url).hostname.replace(/^www\./, '');
    const key = Object.keys(SOURCES).find(d => host === d || host.endsWith('.' + d));
    return key ? SOURCES[key] : host;
  }

  function needsSignIn(url) {
    const host = new URL(url).hostname;
    return SIGN_IN.some(d => host === d || host.endsWith('.' + d));
  }

  /* Do two headlines name the same article? */
  function sameTitle(a, b) {
    const set = s => new Set(s.toLowerCase().match(/[\p{L}\d]{3,}/gu) || []);
    const x = set(a), y = set(b), small = Math.min(x.size, y.size);
    return small > 0 && [...x].filter(w => y.has(w)).length >= small * 0.6;
  }

  /* The lists that a day can hold, and the themes of those that have them. */
  const THEMES = {
    ai: [],
    region: ['Workforce', 'Manufacturing', 'Critical minerals', 'Brownfield redevelopment', 'Data applications'],
    philosophy: ['Learning and meta-learning', 'Philosophy in general'],
  };
  const MOST = 60;
  const listOf = a => (Object.hasOwn(THEMES, a.list) ? a.list : 'ai');
  /* What a score is made of. Each part is rated 1 to 5, or left out when it isn't known. */
  const SCORES = { source: 'Reputation of the source', reach: 'Signs of readership', length: 'Readable length', value: 'Importance', learning: 'Adds to what you know' };
  function scoresOf(a) {
    const scores = {};
    for (const k of Object.keys(SCORES)) {
      const n = a && a.scores && typeof a.scores === 'object' ? a.scores[k] : null;
      if (Number.isInteger(n) && n >= 1 && n <= 5) scores[k] = n;
    }
    return scores;
  }
  /* The average of the known parts, out of 10. Fewer than three parts is no score. */
  function scoreOf(a) {
    const parts = Object.values(scoresOf(a));
    return parts.length < 3 ? 0 : Math.round(parts.reduce((x, y) => x + y, 0) / parts.length * 20) / 10;
  }
  /* Checks a list of recommended articles before any of it is shown. */
  function recommended(data) {
    const text = v => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, 300) : '');
    const list = data && Array.isArray(data.articles) ? data.articles : [];
    return list.slice(0, MOST).map(a => a && typeof a === 'object' && ({
      title: text(a.title), url: text(a.url), source: text(a.source), author: text(a.author), date: text(a.date), why: text(a.why),
      minutes: Number.isFinite(a.minutes) && a.minutes > 0 ? Math.round(a.minutes) : 0, login: a.login === true,
      list: listOf(a), recent: a.recent === true, score: scoreOf(a), scores: scoresOf(a), theme: !THEMES[listOf(a)].length ? '' : THEMES[listOf(a)].includes(a.theme) ? a.theme : 'Other',
    })).filter(a => a && a.title && /^https:\/\/[^\s"<>]+$/.test(a.url));
  }

  /* The days that have a list, oldest first. */
  function readingDays(data) {
    const dates = data && Array.isArray(data.dates) ? data.dates : [];
    return [...new Set(dates.filter(d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d) && !isNaN(new Date(d + 'T00:00:00Z')) && new Date(d + 'T00:00:00Z').toISOString().startsWith(d)))].sort();
  }

  const api = { classify, recommended, readingDays, THEMES, MOST, SCORES, scoreOf, extract, splitArticles, links, sourceOf, needsSignIn, titleFromUrl, sameTitle };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Meta = api;
})(typeof window === 'undefined' ? globalThis : window);
