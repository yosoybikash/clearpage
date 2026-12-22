const test = require('node:test');
const assert = require('node:assert/strict');
const { extract, splitArticles, links, sameTitle } = require('../js/meta.js');

const BODY = 'The machine had been running for most of the night when somebody finally asked what it was for, and nobody in the room was able to give a good answer. '.repeat(2).trim();
const HEAD = `Gal Beckerman

Gal Beckerman

1887 words

21 December 2026

theatlantic.com

ATLCOM

English

Copyright 2026. The Atlantic Monthly Group, LLC. All Rights Reserved.`;
const kept = (text, r) => text.split('\n').filter((l, i) => l.trim() && !r.drop.has(i));

test('tucks away a database header with no headline', () => {
  const text = `${HEAD}\n\n${BODY}\n\nIt was late.\n\nDocument ATLCOM0020261221emcl00001`;
  const r = extract(text.split('\n'));
  assert.deepEqual(kept(text, r), [BODY, 'It was late.']);
  assert.equal(r.info.author, 'Gal Beckerman');
  assert.equal(r.info.source, 'The Atlantic');
  assert.equal(r.info.date, '21 December 2026');
  assert.equal(r.info.headline, '');
  assert.ok(r.info.items.includes('1887 words') && r.info.items.includes('ATLCOM'));
});

test('finds the headline above the header, and skips the section name', () => {
  const text = `Ideas\n\nWhat the Machines Want From Us\n\n${HEAD}\n\n${BODY}`;
  const r = extract(text.split('\n'));
  assert.equal(r.info.headline, 'What the Machines Want From Us');
  assert.equal(r.info.author, 'Gal Beckerman');
  assert.deepEqual(kept(text, r), [BODY]);
});

test('handles a newspaper web page, keeping the summary line', () => {
  const dek = 'A new generation of readers is asking the old questions again';
  const text = ['The Quiet Machines', dek, 'Listen to this article · 12:41 min', 'By Ana de la Cruz and Tom Reed', 'Dec. 21, 2026', 'Share full article', BODY, 'Advertisement', BODY];
  const r = extract(text);
  assert.equal(r.info.headline, 'The Quiet Machines');
  assert.equal(r.info.author, 'Ana de la Cruz and Tom Reed');
  assert.deepEqual(text.filter((l, i) => !r.drop.has(i)), [dek, BODY, BODY]);
});

test('reads labelled database fields at the end', () => {
  const text = [BODY, 'It was late.', 'Author: Reed, Tom', 'Publication title: New York Times', 'ProQuest document ID: 123456', 'Database: ProQuest Central'];
  const r = extract(text);
  assert.deepEqual(text.filter((l, i) => !r.drop.has(i)), [BODY, 'It was late.']);
  assert.equal(r.info.source, 'The New York Times');
});

test('leaves ordinary writing alone', () => {
  for (const text of [
    ['Chapter One', 'By Monday the rain had stopped.', BODY],
    ['21 December 2026', 'Dear Tom,', 'Thank you for your letter.', BODY, 'Yours,', 'Ana Reed'],
    ['Hello.', 'Who is it?', 'Nobody.', BODY],
    ['English', BODY],
  ]) assert.equal(extract(text).drop.size, 0, text[0]);
});

test('splits an export that holds several articles', () => {
  const one = n => `Headline ${n}\n\n${HEAD}\n\n${BODY}\n\nDocument ATLCOM002026122100000${n}\n`;
  assert.equal(splitArticles(one(1) + one(2) + one(3)).length, 3);
  assert.equal(splitArticles(BODY).length, 1);
});

test('reads lists of links, and only those', () => {
  assert.deepEqual(links('- [The **Mind** Machine](https://www.theatlantic.com/a/b/), The Atlantic\n- Second one: https://nytimes.com/x.'), [
    { title: 'The Mind Machine', url: 'https://www.theatlantic.com/a/b/' }, { title: 'Second one', url: 'https://nytimes.com/x' }]);
  assert.equal(links('https://www.theatlantic.com/ideas/2026/12/what-machines-want/123/')[0].title, 'What machines want');
  assert.equal(links(BODY + ' See https://example.com for more.\n' + BODY), null);
});

test('matches a headline to a saved link', () => {
  assert.ok(sameTitle('What the Machines Want From Us', 'What the Machines Want from Us - The Atlantic'));
  assert.ok(!sameTitle('What the Machines Want', 'A History of Bread'));
});

test('knows which papers usually need a sign-in', () => {
  const { needsSignIn } = require('../js/meta.js');
  assert.ok(needsSignIn('https://www.nytimes.com/2026/x.html'));
  assert.ok(!needsSignIn('https://www.technologyreview.com/x') && !needsSignIn('https://notnytimes.com/x'));
});

test('keeps a short headline that looks like a name', () => {
  const r = extract(['Signed In Story', 'Author: Ana Reed', 'Publication date: 20 December 2026', 'Signed In Story', 'By Ana Reed', BODY]);
  assert.equal(r.info.headline, 'Signed In Story');
  assert.equal(r.info.author, 'Ana Reed');
});

test('the published list of recommended readings is valid', () => {
  const { recommended } = require('../js/meta.js');
  const data = JSON.parse(require('node:fs').readFileSync(require('node:path').join(__dirname, '../recommended.json'), 'utf8'));
  assert.match(data.updated, /^\d{4}-\d{2}-\d{2}$/);
  assert.ok(data.articles.length > 0);
  assert.equal(recommended(data).length, data.articles.length);
  assert.deepEqual(recommended({ articles: [null, 'x', { title: 'a', url: 'javascript:alert(1)' }, { title: '', url: 'https://a.b' }] }), []);
  assert.deepEqual(recommended(null), []);
});

test('reads the labelled lines that the bookmark puts first', () => {
  const lines = ['Signed In Story', 'Author: Ana Reed', 'Publication date: 20 December 2026', 'Publication title: The New York Times', 'Source: https://www.nytimes.com/x.html', BODY, BODY];
  const r = extract(lines);
  assert.deepEqual([r.info.headline, r.info.author, r.info.source, r.info.date, r.info.url], ['Signed In Story', 'Ana Reed', 'The New York Times', '20 December 2026', 'https://www.nytimes.com/x.html']);
  assert.deepEqual(lines.filter((l, i) => !r.drop.has(i)), [BODY, BODY]);
});
