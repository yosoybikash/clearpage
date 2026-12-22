/* Clean-up of messy plain text: text copied from PDFs, library databases and old
   web pages. Pure functions with no browser APIs, so Node can test them. */
(function (root) {
  'use strict';

  const ENDS = /[.!?…:]["'”’)\]]*\d{0,3}$/;          // a line that ends a sentence (a footnote number may follow)
  const BULLET = /^(?:[•●▪◦‣·*–-]\s+|\(?(?:\d{1,2}|[a-z])[.)]\s+)/;
  const NUMBERED_HEAD = /^(?:(?:chapter|part|section|book|appendix)\s+[\divxlc]+\b|\d+(?:\.\d+)*\.?\s+[A-Z])/i;
  const NAMED_HEAD = /^(?:abstract|introduction|background|methods?|methodology|results|discussion|conclusions?|references|bibliography|acknowledge?ments|preface|foreword|contents|epilogue|prologue|notes)$/i;

  const escapeHtml = s => s.replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  function normalise(text) {
    const lig = { 'ﬀ': 'ff', 'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬃ': 'ffi', 'ﬄ': 'ffl', 'ﬅ': 'st', 'ﬆ': 'st' };
    return text
      .replace(/\r\n?/g, '\n')
      .replace(/[ﬀ-ﬆ]/g, c => lig[c])
      .replace(/\u00AD\n[ \t]*/g, '')                    // soft hyphen at a line end
      .replace(/[\u00AD\u200B\u2060\uFEFF]/g, '')
      .replace(/[\u00A0\u2000-\u200A\u202F\u3000]/g, ' ')
      .replace(/\t/g, '    ')
      .replace(/[ ]+$/gm, '');
  }

  /* Page numbers are lines holding only a number, counting up by one through the
     text. A lone number that is not part of such a run is kept. */
  function dropPageFurniture(lines) {
    const drop = new Set();
    const nums = [];
    lines.forEach((l, i) => {
      const m = l.trim().match(/^(?:page\s+|p\.\s*|[-–—[]\s*)?(\d{1,4})(?:\s*[-–—\]]|\s+of\s+\d+)?$/i);
      if (m) nums.push({ i, n: +m[1] });
    });
    nums.forEach((a, k) => {
      const next = nums[k + 1], prev = nums[k - 1];
      const run = b => b && Math.abs(b.n - a.n) === 1 && (b.n - a.n) * (b.i - a.i) > 0 && Math.abs(b.i - a.i) > 4;
      if (run(next) || run(prev)) drop.add(a.i);
    });

    /* Running headers and footers: the same short line three or more times, next
       to a page number or a page break, or differing only in its number. */
    const seen = new Map();
    lines.forEach((l, i) => {
      const t = l.replace(/\f/g, '').trim();
      if (!t || t.length > 90 || drop.has(i) || !/[a-z]/i.test(t)) return;
      const key = t.replace(/\d+/g, '#').toLowerCase();
      if (!seen.has(key)) seen.set(key, []);
      seen.get(key).push({ i, t });
    });
    const nearBreak = i => {
      for (let d = -3; d <= 3; d++) {
        const j = i + d;
        if (drop.has(j) || (lines[j] || '').includes('\f')) return true;
      }
      return false;
    };
    for (const hits of seen.values()) {
      if (hits.length < 3) continue;
      const numbered = /^\d+\s|\s\d+$/.test(hits[0].t) && new Set(hits.map(h => h.t)).size === hits.length
        && !NUMBERED_HEAD.test(hits[0].t) && hits.every((h, k) => !k || h.i - hits[k - 1].i > 4);
      if (numbered || hits.filter(h => nearBreak(h.i)).length >= hits.length * 0.6) hits.forEach(h => drop.add(h.i));
    }
    /* A removed line becomes a page marker, so a sentence can be joined across it. */
    return lines.map((l, i) => (drop.has(i) ? '\f' : l));
  }

  function percentile(nums, p) {
    const s = [...nums].sort((a, b) => a - b);
    return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : 0;
  }

  const isHeading = t => t.length < 80 && !BULLET.test(t) && (
    NAMED_HEAD.test(t) || (NUMBERED_HEAD.test(t) && !/[.,;:]$/.test(t)) ||
    (/[A-Z]{3}/.test(t) && t === t.toUpperCase() && !/[,;]$/.test(t)));

  const isTitleCase = t => {
    const w = t.split(/\s+/).filter(x => /[a-z]{4,}/i.test(x));
    return t.length < 70 && w.length > 0 && !/[.,;:!?]$/.test(t) && w.every(x => /^[^a-z]*[A-Z]/.test(x));
  };

  /* Joins two halves of a wrapped line, mending a word that was split by a hyphen. */
  function join(a, b, vocabulary) {
    const l = a.match(/([\p{L}]+)[-‐]$/u), r = b.match(/^[\p{L}]+/u);
    if (l && r) {
      const hyphenated = (l[1] + '-' + r[0]).toLowerCase(), whole = (l[1] + r[0]).toLowerCase();
      const keep = !/^\p{Ll}/u.test(r[0]) || (vocabulary.has(hyphenated) && !vocabulary.has(whole));
      return keep ? a + b : a.slice(0, -1) + b;
    }
    return /[—–/]$/.test(a) ? a + b : a + ' ' + b;
  }

  /* Returns [{type: 'p' | 'h' | 'li' | 'verse', text}] */
  function toBlocks(input) {
    let lines = dropPageFurniture(normalise(input).split('\n').flatMap(l => {
      const parts = l.split('\f');
      return parts.flatMap((p, i) => (i ? ['\f', p] : [p]));
    }));
    const vocabulary = new Set(lines.join(' ').toLowerCase().match(/\p{L}+(?:-\p{L}+)*/gu) || []);
    const len = l => l.trim().length;
    const filled = lines.filter(l => len(l));
    const width = percentile(filled.map(len), 0.9);

    /* Double spacing: a blank line after nearly every line, mid-sentence. */
    let singles = 0, open = 0, groups = 0;
    for (let i = 0; i < lines.length; i++) {
      if (!len(lines[i]) || len(lines[i - 1] || '')) continue;
      groups++;
      if (!len(lines[i + 1] || '')) { singles++; if (len(lines[i]) > width * 0.7 && !ENDS.test(lines[i])) open++; }
    }
    if (groups > 5 && width < 130 && singles > groups * 0.7 && open > groups * 0.45) {
      lines = lines.filter((l, i) => len(l) || l === '\f' || !len(lines[i - 1] || 'x'));
    }

    let followed = 0, full = 0;
    lines.forEach((l, i) => {
      if (len(l) && len(lines[i + 1] || '')) { followed++; if (len(l) > width * 0.7) full++; }
    });
    const wrapped = followed > 0 && width >= 28 && width <= 150 && full >= followed * 0.5;
    const oneLinePerParagraph = width > 150;
    const indents = filled.filter(l => /^ {2,8}\S/.test(l)).length;
    const indentMeansNew = indents > 1 && indents < filled.length * 0.4;

    const blocks = [];
    let cur = null, pageBreak = false, blank = true;
    const flush = () => { if (cur) blocks.push(cur); cur = null; };
    lines.forEach((raw, i) => {
      if (raw === '\f') { pageBreak = true; return; }
      const t = raw.trim().replace(/ {2,}/g, ' ');
      if (!t) { blank = true; return; }
      const last = cur || blocks[blocks.length - 1];
      const continues = pageBreak && last && last.type !== 'h' && !ENDS.test(last.text) && /^[\p{Ll}(]/u.test(t);
      const alone = blank && !len(lines[i + 1] || '');
      if (continues) {
        if (!cur) cur = blocks.pop();
        cur.text = join(cur.text, t, vocabulary);
      } else if (isHeading(t) && (blank || pageBreak || !cur || ENDS.test(cur.text)) || (alone && isTitleCase(t) && i < lines.length - 1)) {
        flush();
        blocks.push({ type: 'h', text: t });
      } else if (BULLET.test(t) && (blank || !cur || cur.type === 'li' || ENDS.test(cur.text))) {
        flush();
        cur = { type: 'li', text: /^[•●▪◦‣·*–-]/.test(t) ? t.replace(BULLET, '') : t, ordered: !/^[•●▪◦‣·*–-]/.test(t) };
      } else {
        const shortEnd = cur && ENDS.test(cur.text) && cur.lastLen < width * 0.8;
        const fresh = !cur || blank || oneLinePerParagraph || (indentMeansNew && /^ {2,8}\S/.test(raw)) || (wrapped && shortEnd);
        if (fresh) { flush(); cur = { type: 'p', text: t }; }
        else if (wrapped || cur.type === 'li') cur.text = join(cur.text, t, vocabulary);
        else { cur.type = 'verse'; cur.text += '\n' + t; }
      }
      if (cur) cur.lastLen = t.length;
      blank = false; pageBreak = false;
    });
    flush();
    return blocks.map(({ type, text, ordered }) => (type === 'li' ? { type, text, ordered } : { type, text }));
  }

  function blocksToHtml(blocks) {
    let html = '', inList = false;
    for (const b of blocks) {
      if (inList && b.type !== 'li') { html += '</ul>'; inList = false; }
      const t = escapeHtml(b.text);
      if (b.type === 'li') {
        if (!inList) { html += '<ul>'; inList = true; }
        html += b.ordered ? `<li class="own-number">${t}</li>` : `<li>${t}</li>`;
      } else if (b.type === 'h') html += `<h2>${t}</h2>`;
      else html += `<p>${t.replace(/\n/g, '<br>')}</p>`;
    }
    return inList ? html + '</ul>' : html;
  }

  const textToHtml = text => blocksToHtml(toBlocks(text));
  const rawToHtml = text => normalise(text).replace(/\f/g, '\n\n').split(/\n{2,}/).filter(p => p.trim())
    .map(p => `<p class="as-typed">${escapeHtml(p)}</p>`).join('');

  /* Splits one very long paragraph into readable pieces, only between sentences. */
  function splitLong(text, target = 650) {
    if (text.length < target * 1.8) return [text];
    const sentences = text.split(/(?<=[.!?]["'”’)]*)\s+(?=["'“‘(]?[A-Z])/);
    const out = [];
    let cur = '';
    for (const s of sentences) {
      const abbreviation = /(?:\b(?:Mr|Mrs|Ms|Dr|Prof|St|vs|etc|al|No|pp?|Fig|e\.g|i\.e)|\b[A-Z])\.$/.test(cur);
      if (cur.length > target && !abbreviation) { out.push(cur); cur = s; } else cur = cur ? cur + ' ' + s : s;
    }
    if (out.length && cur.length < target * 0.3) out[out.length - 1] += ' ' + cur; else if (cur) out.push(cur);
    return out;
  }

  const api = { textToHtml, rawToHtml, toBlocks, splitLong, escapeHtml, dropPageFurniture };
  if (typeof module === 'object' && module.exports) module.exports = api; else root.Clean = api;
})(typeof window === 'undefined' ? globalThis : window);
