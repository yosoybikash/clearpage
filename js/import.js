/* Turns a file or pasted text into {title, html, raw?}. `raw` is kept for plain
   text, so the reader can switch the clean-up off again. */
(function () {
  'use strict';
  const { textToHtml, escapeHtml } = window.Clean;

  /* Everything shown in the reader passes through here: no scripts, no styles,
     and no images that would be fetched from another site. */
  function sanitise(html) {
    const body = DOMPurify.sanitize(html, {
      ALLOWED_TAGS: ['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'p', 'br', 'hr', 'ul', 'ol', 'li', 'blockquote', 'pre', 'code', 'em', 'i', 'strong', 'b', 'u', 's', 'sub', 'sup', 'a', 'img', 'figure', 'figcaption', 'table', 'thead', 'tbody', 'tr', 'th', 'td', 'dl', 'dt', 'dd', 'div', 'section', 'article'],
      ALLOWED_ATTR: ['href', 'src', 'alt', 'colspan', 'rowspan', 'start', 'class'],
      ALLOW_DATA_ATTR: false, RETURN_DOM: true,
    });
    body.querySelectorAll('[class]').forEach(e => {
      const keep = ['own-number', 'as-typed'].filter(c => e.classList.contains(c));
      if (keep.length) e.className = keep.join(' '); else e.removeAttribute('class');
    });
    body.querySelectorAll('img').forEach(i => { if (!/^data:image\//.test(i.getAttribute('src') || '')) i.remove(); });
    body.querySelectorAll('a').forEach(a => {
      if (/^https?:/.test(a.getAttribute('href') || '')) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      else a.replaceWith(...a.childNodes);
    });
    body.querySelectorAll('table').forEach(t => {
      const box = document.createElement('div');
      box.className = 'table-scroll';
      t.replaceWith(box); box.append(t);
    });
    /* Unwrap containers, and give loose text a paragraph of its own. */
    const out = document.createElement('div');
    const isBlock = n => n.nodeType === 1 && /^(H[1-6]|P|HR|UL|OL|BLOCKQUOTE|PRE|FIGURE|DL|DIV|SECTION|ARTICLE|TABLE)$/.test(n.tagName);
    (function walk(node) {
      let loose = null;
      for (const n of [...node.childNodes]) {
        if (isBlock(n)) {
          loose = null;
          if (/^(DIV|SECTION|ARTICLE)$/.test(n.tagName) && !n.classList.contains('table-scroll')) walk(n);
          else if (n.tagName === 'HR' || n.textContent.trim() || n.querySelector('img')) out.append(n);
        } else if (n.nodeType === 1 || (n.nodeType === 3 && (loose || n.data.trim()))) {
          if (!loose) out.append(loose = document.createElement('p'));
          loose.append(n);
        }
      }
    })(body);
    out.querySelectorAll('p').forEach(p => { if (!p.textContent.trim() && !p.querySelector('img')) p.remove(); });
    return out.innerHTML;
  }

  const plain = html => new DOMParser().parseFromString(html.replace(/<(?=\/?(?:h\d|p|li|br|td|th|pre|blockquote)\b)/g, ' <'), 'text/html').body.textContent;
  const nameOf = file => file.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim() || 'Untitled';

  function titleFrom(html, fallback) {
    const el = new DOMParser().parseFromString(html, 'text/html').querySelector('h1,h2,p,li');
    const t = (el ? el.textContent : '').trim().replace(/\s+/g, ' ');
    if (!t) return fallback;
    return t.length > 70 ? t.slice(0, 70).replace(/\s+\S*$/, '') + '…' : t;
  }

  /* Separates author, date, source and similar lines from the article.
     `full` keeps the untouched version, so they can be put back. */
  function fromText(raw, title) {
    const lines = raw.replace(/\r\n?/g, '\n').split('\n'), { drop, info } = Meta.extract(lines);
    const full = sanitise(textToHtml(raw));
    const html = drop.size ? sanitise(textToHtml(lines.map((l, i) => (drop.has(i) ? '' : l)).join('\n'))) : full;
    return { title: title || info.headline || titleFrom(html, 'Untitled'), html, raw, ...(drop.size && { full, info }) };
  }
  function tuck(part) {
    const box = document.createElement('div');
    box.innerHTML = part.html;
    const blocks = [...box.children], { drop, info } = Meta.extract(blocks.map(b => b.textContent));
    if (!drop.size) return part;
    blocks.forEach((b, i) => { if (drop.has(i)) b.remove(); });
    return { ...part, title: part.title || info.headline, html: box.innerHTML, full: part.html, info };
  }

  /* Pasted rich text is used only when it has real structure. PDF viewers and old
     sites put one <div> or <br> per line on the clipboard; plain clean-up does better. */
  function fromPaste(text, rich) {
    if (rich) {
      const d = new DOMParser().parseFromString(rich, 'text/html');
      const paras = [...d.querySelectorAll('p,li')].filter(p => p.textContent.trim() && !Meta.classify(p.textContent.trim()));
      const broken = paras.filter(p => !/[.!?…:;"”’)\]]\s*$/.test(p.textContent)).length;
      if (paras.length > 1 && broken < paras.length * 0.5) {
        const html = sanitise(rich);
        const part = tuck({ title: '', html });
        return { ...part, title: part.title || titleFrom(part.html, 'Untitled') };
      }
    }
    return fromText(text);
  }

  function fromHtml(source, fallback) {
    const doc = new DOMParser().parseFromString(source, 'text/html');
    /* Old library pages often hold the whole text in <pre>. */
    const pre = [...doc.querySelectorAll('pre')].map(p => p.textContent).join('\n\n');
    const all = doc.body.textContent.replace(/\s+/g, ' ').length;
    const title = (doc.title || '').trim() || fallback;
    if (pre.length > 400 && pre.length > all * 0.5) return fromText(pre, title);
    const body = doc.body.innerHTML;
    let article = null;
    try { article = new Readability(doc).parse(); } catch { /* fall back to the whole page */ }
    if (article && article.textContent.trim().length > 200) {
      const site = (article.siteName || '').trim();
      let name = (article.title || title).trim();
      /* "Headline | Site name" becomes "Headline". */
      if (site && name.toLowerCase().endsWith(site.toLowerCase())) name = name.slice(0, -site.length).replace(/\s*[|–—-]\s*$/, '').trim() || name;
      const part = tuck({ title: name, html: sanitise(article.content) });
      const known = { author: (article.byline || '').trim().split(/\s*\n\s*/)[0].replace(/^by\s+/i, ''), source: article.siteName || '', date: '' };
      const when = new Date(article.publishedTime || NaN);
      if (!isNaN(when)) known.date = when.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
      if (known.author || known.source || known.date) {
        part.info = part.info || { headline: '', author: '', date: '', source: '', url: '', items: [] };
        for (const k in known) part.info[k] = part.info[k] || known[k];
      }
      return part;
    }
    return { title, html: sanitise(body) };
  }

  function fromMarkdown(source, fallback) {
    const html = sanitise(marked.parse(source, { gfm: true }));
    return { title: /^#\s/m.test(source) ? titleFrom(html, fallback) : fallback, html };
  }

  /* --- Zip reader (EPUB and Word files are zip archives) --- */
  async function unzip(buffer) {
    const view = new DataView(buffer), bytes = new Uint8Array(buffer);
    let end = buffer.byteLength - 22;
    while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
    if (end < 0) throw new Error('This file is damaged or is not the type its name says.');
    const files = new Map();
    let at = view.getUint32(end + 16, true);
    for (let n = view.getUint16(end + 10, true); n > 0; n--) {
      const nameLength = view.getUint16(at + 28, true);
      const name = new TextDecoder().decode(bytes.subarray(at + 46, at + 46 + nameLength));
      files.set(name, { method: view.getUint16(at + 10, true), size: view.getUint32(at + 20, true), offset: view.getUint32(at + 42, true) });
      at += 46 + nameLength + view.getUint16(at + 30, true) + view.getUint16(at + 32, true);
    }
    const read = async name => {
      const f = files.get(name);
      if (!f) return null;
      const start = f.offset + 30 + view.getUint16(f.offset + 26, true) + view.getUint16(f.offset + 28, true);
      const data = bytes.subarray(start, start + f.size);
      if (f.method === 0) return data;
      const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
      return new Uint8Array(await new Response(stream).arrayBuffer());
    };
    return { has: n => files.has(n), read, text: async n => { const d = await read(n); return d && new TextDecoder().decode(d); } };
  }
  const xml = s => new DOMParser().parseFromString(s, 'application/xml');
  const tags = (node, name) => [...node.getElementsByTagNameNS('*', name)];

  async function fromDocx(buffer, fallback) {
    const zip = await unzip(buffer), source = await zip.text('word/document.xml');
    if (!source) throw new Error('This is not a Word document.');
    const W = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
    const val = n => n && n.getAttributeNS(W, 'val');
    let html = '';
    for (const p of tags(xml(source), 'p')) {
      const style = val(tags(p, 'pStyle')[0]) || '';
      let inner = '';
      for (const r of tags(p, 'r')) {
        let t = '';
        for (const n of r.childNodes) {
          if (n.localName === 't') t += escapeHtml(n.textContent);
          else if (n.localName === 'tab') t += ' ';
          else if (n.localName === 'br') t += '<br>';
        }
        const on = name => { const e = tags(r, name)[0]; return e && !/^(0|false)$/.test(val(e) || ''); };
        if (t.trim() && on('b')) t = `<strong>${t}</strong>`;
        if (t.trim() && on('i')) t = `<em>${t}</em>`;
        inner += t;
      }
      if (!inner.trim()) continue;
      const h = style.match(/^(?:heading)\s*([1-6])/i);
      if (/^title$/i.test(style)) html += `<h1>${inner}</h1>`;
      else if (h) html += `<h${Math.min(6, +h[1] + 1)}>${inner}</h${Math.min(6, +h[1] + 1)}>`;
      else if (tags(p, 'numPr').length) html += `<ul><li>${inner}</li></ul>`;
      else html += `<p>${inner}</p>`;
    }
    html = html.replace(/<\/ul><ul>/g, '');
    return { title: /<h1>/.test(html) ? titleFrom(html, fallback) : fallback, html: sanitise(html) };
  }

  const toDataUrl = (bytes, type) => new Promise(resolve => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.readAsDataURL(new Blob([bytes], { type }));
  });

  async function fromEpub(buffer, fallback) {
    const zip = await unzip(buffer), container = await zip.text('META-INF/container.xml');
    if (!container) throw new Error('This is not an EPUB book.');
    if (zip.has('META-INF/rights.xml')) throw new Error('This book is copy-protected (DRM), so it can only be opened in the app it was borrowed or bought through.');
    const opfPath = tags(xml(container), 'rootfile')[0].getAttribute('full-path');
    const resolve = (from, to) => decodeURIComponent(new URL(to, 'http://x/' + from).pathname.slice(1));
    const opf = xml(await zip.text(opfPath)), items = new Map();
    for (const i of tags(opf, 'item')) items.set(i.getAttribute('id'), i);
    let html = '';
    for (const ref of tags(opf, 'itemref')) {
      const item = items.get(ref.getAttribute('idref'));
      if (!item || /\bnav\b/.test(item.getAttribute('properties') || '')) continue;
      const path = resolve(opfPath, item.getAttribute('href')), source = await zip.text(path);
      if (!source) continue;
      const doc = new DOMParser().parseFromString(source, 'text/html');
      for (const img of doc.querySelectorAll('img[src]')) {
        const src = resolve(path, img.getAttribute('src')), data = await zip.read(src);
        const ext = src.split('.').pop().toLowerCase();
        if (data) img.src = await toDataUrl(data, 'image/' + ({ jpg: 'jpeg', svg: 'svg+xml' }[ext] || ext));
      }
      html += doc.body.innerHTML;
    }
    const title = tags(opf, 'title')[0];
    return { title: (title && title.textContent.trim()) || fallback, html: sanitise(html) };
  }

  /* --- PDF --- */
  let pdfReady = null;
  const loadPdf = () => pdfReady || (pdfReady = new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'lib/pdf.js';
    s.onload = resolve;
    s.onerror = () => { pdfReady = null; reject(new Error('The PDF reader could not load. Check your connection and try again.')); };
    document.head.append(s);
  }));

  /* Rebuilds text lines from positioned fragments, in the order the PDF stores
     them, which keeps the columns of a two-column article apart. */
  function pageLines(items) {
    const lines = [];
    let cur = null;
    for (const it of items) {
      if (!it.str) continue;
      const x = it.transform[4], y = it.transform[5], size = Math.hypot(it.transform[2], it.transform[3]) || it.height;
      const same = cur && Math.abs(y - cur.y) < Math.max(size, cur.size) * 0.5 && x >= cur.right - size && x < cur.right + size * 6;
      if (!same) {
        if (!it.str.trim()) continue;
        lines.push(cur = { x, y, size, text: '', right: x });
      } else if (x - cur.right > size * 0.15 && !/\s$/.test(cur.text) && !/^\s/.test(it.str)) cur.text += ' ';
      cur.text += it.str;
      cur.right = x + it.width;
      if (it.str.trim()) cur.size = Math.max(cur.size, size);
    }
    return lines.filter(l => l.text.trim());
  }

  /* Drops page numbers and repeated titles from the top and bottom margins. */
  function removeRunningLines(pages) {
    const key = l => l.text.replace(/\d+/g, '#').replace(/\s+/g, ' ').trim().toLowerCase(), count = new Map();
    for (const lines of pages) for (const k of new Set(lines.filter(l => l.edge).map(key))) count.set(k, (count.get(k) || 0) + 1);
    pages.forEach((lines, i) => {
      pages[i] = lines.filter(l => !(l.edge && l.text.trim().length < 120 && (count.get(key(l)) > 1 || /^\W*\d{1,4}\W*$/.test(l.text))));
    });
  }

  async function fromPdf(buffer, fallback, progress) {
    await loadPdf();
    let pdf;
    try {
      pdf = await pdfjsLib.getDocument({ data: buffer, isEvalSupported: false, disableFontFace: true, useSystemFonts: true, verbosity: 0 }).promise;
    } catch (e) {
      throw new Error(e.name === 'PasswordException' ? 'This PDF is locked with a password. Save an unlocked copy and open that.' : 'This PDF could not be read. It may be damaged.');
    }
    const pages = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      progress(`Reading page ${n} of ${pdf.numPages}`);
      const page = await pdf.getPage(n);
      const [, bottom, , top] = page.view, edge = (top - bottom) * 0.09;
      const lines = pageLines((await page.getTextContent()).items);
      /* A margin line stands apart: nothing on the page sits close to it on the inner side. */
      for (const l of lines) {
        const inner = l.y > top - edge ? 1 : l.y < bottom + edge ? -1 : 0;
        l.edge = inner !== 0 && !lines.some(o => (l.y - o.y) * inner > l.size * 0.5 && (l.y - o.y) * inner < l.size * 1.6);
      }
      pages.push(lines);
      page.cleanup();
    }
    removeRunningLines(pages);
    const info = await pdf.getMetadata().catch(() => null);
    const letters = pages.flat().reduce((n, l) => n + l.text.length, 0);
    if (letters < pdf.numPages * 20) throw new Error('This PDF is a scan: it holds pictures of pages, not text. Run it through text recognition (OCR) first, then open the result.');

    /* The most common size, weighted by length, is the body text. */
    const sizes = new Map();
    for (const l of pages.flat()) { const k = Math.round(l.size * 2) / 2; sizes.set(k, (sizes.get(k) || 0) + l.text.length); }
    const body = [...sizes].sort((a, b) => b[1] - a[1])[0][0];
    const out = [];
    pages.forEach((lines, p) => {
      if (p) out.push('\f');
      const gaps = lines.slice(1).map((l, i) => lines[i].y - l.y).filter(g => g > 0 && g < body * 4).sort((a, b) => a - b);
      const usual = gaps[Math.floor(gaps.length / 2)] || body * 1.2;
      lines.forEach((l, i) => {
        const prev = lines[i - 1], next = lines[i + 1];
        const big = l.size > body * 1.15 && l.text.trim().length < 160;
        const prevBig = prev && prev.size > body * 1.15;
        if (prev && ((prev.y - l.y > usual * 1.35) || big !== prevBig)) out.push('');
        /* First-line indent: further right than both neighbours. */
        const indent = !big && prev && next && l.x - next.x > body * 0.7 && l.x - next.x < body * 5 && Math.abs(prev.x - next.x) < body * 0.5;
        out.push(big ? '\u0001' + l.text.trim() : (indent ? '    ' : '') + l.text.trim());
      });
    });
    /* Big lines are marked, so they become headings whatever their wording. */
    const lines = Clean.dropPageFurniture(out);
    let html = '', chunk = [], head = '';
    const flush = () => { if (chunk.some(l => l.trim() && l !== '\f')) html += textToHtml(chunk.join('\n')); chunk = []; };
    const endHead = () => { if (head) html += `<h2>${escapeHtml(head.replace(/\s+/g, ' '))}</h2>`; head = ''; };
    for (const l of lines) {
      if (l[0] === '\u0001') { flush(); head += (head ? ' ' : '') + l.slice(1); }
      else { if (l.trim() || !head) endHead(); chunk.push(l); }
    }
    endHead(); flush();
    const meta = info && info.info && (info.info.Title || '').trim();
    const good = meta && meta.length > 4 && !/\.(docx?|pdf|indd|tex|qxd|html?)$|^(untitled|microsoft word)/i.test(meta);
    return tuck({ title: good ? meta : html.startsWith('<h2>') ? titleFrom(html, fallback) : fallback, html: sanitise(html) });
  }

  function decode(buffer) {
    const b = new Uint8Array(buffer);
    if (b[0] === 0xFF && b[1] === 0xFE) return new TextDecoder('utf-16le').decode(buffer);
    if (b[0] === 0xFE && b[1] === 0xFF) return new TextDecoder('utf-16be').decode(buffer);
    try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
    catch { return new TextDecoder('windows-1252').decode(buffer); }
  }

  async function fromFile(file, progress = () => {}) {
    const ext = (file.name.match(/\.([^.]+)$/) || [])[1]?.toLowerCase() || '';
    const buffer = await file.arrayBuffer(), name = nameOf(file);
    let doc;
    if (ext === 'pdf' || file.type === 'application/pdf') doc = await fromPdf(buffer, name, progress);
    else if (ext === 'epub') doc = await fromEpub(buffer, name);
    else if (ext === 'docx') doc = await fromDocx(buffer, name);
    else if (/^(html?|xhtml)$/.test(ext) || file.type === 'text/html') doc = fromHtml(decode(buffer), name);
    else if (/^(md|markdown)$/.test(ext)) doc = fromMarkdown(decode(buffer), name);
    else if (/^(txt|text|log|csv|)$/.test(ext) || file.type.startsWith('text/')) doc = fromText(decode(buffer), name);
    else throw new Error(`.${ext} files are not supported. Use PDF, EPUB, Word (.docx), web page, Markdown or plain text.`);
    if (!plain(doc.html).trim() && !/<img/.test(doc.html)) throw new Error('No text was found in this file.');
    return doc;
  }

  window.Import = { fromFile, fromHtml, fromPaste, fromText, tuck, titleFrom, sanitise, plain };
})();
