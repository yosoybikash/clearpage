const test = require('node:test');
const assert = require('node:assert/strict');
const { toBlocks, textToHtml, splitLong } = require('../js/clean.js');
const texts = s => toBlocks(s).map(b => b.text);

const WRAPPED = `The library was built in 1911 and for most of its life
it held only printed books. Readers came in through the
north door and waited at a long oak counter while a clerk
fetched what they had asked for.
The second floor opened later. It had tall windows and a
row of desks that were always full by nine in the morn-
ing, even in winter.`;

test('joins wrapped lines and starts a paragraph after a short last line', () => {
  const t = texts(WRAPPED);
  assert.equal(t.length, 2);
  assert.match(t[0], /life it held only/);
  assert.match(t[1], /nine in the morning, even/);
});

test('keeps a real hyphen when the text uses the word with one', () => {
  const [t] = texts('A well-known reading room stood at the corner of the old\nmarket square, and everybody in the town said it was well-\nknown for the green lamps that burned there every evening.');
  assert.match(t, /was well-known for/);
});

test('removes page numbers and running headers, and joins across the page', () => {
  const who = { 11: 'readers', 12: 'students', 13: 'visitors', 14: 'scholars' }, what = { 11: 'desk', 12: 'table', 13: 'bench', 14: 'chair' };
  const page = n => `Every one of the ${who[n]} in the long room had a lamp and\na ${what[n]} number, and the clerk on duty in the hall would carry the\n\nJournal of Reading\n${n}\n\nbooks to the ${what[n]} that matched the number on the request.\nNone of the ${who[n]} spoke above a whisper while the clerk was at work.\n`;
  const t = texts([11, 12, 13, 14].map(page).join('\n'));
  assert.ok(!t.some(x => /Journal of Reading|^\d+$/.test(x)));
  assert.match(t[0], /carry the books to the desk/);
});

test('leaves verse and lone numbers alone', () => {
  const b = toBlocks('Tyger Tyger, burning bright,\nIn the forests of the night;\nWhat immortal hand or eye,\nCould frame thy fearful symmetry?\n\n1911');
  assert.match(textToHtml('Roses are red\nViolets are very blue indeed\nSugar\nSo'), /<br>/);
  assert.ok(b.some(x => x.text === '1911'));
});

test('undoes double spacing', () => {
  const t = texts(WRAPPED.split('\n').join('\n\n'));
  assert.equal(t.length, 2);
});

test('finds headings and lists', () => {
  const b = toBlocks('CHAPTER ONE\n\nIt began in a small room.\n\n• first thing\n• second thing\n\nThe Long Winter\n\nIt went on.');
  assert.deepEqual(b.map(x => x.type), ['h', 'p', 'li', 'li', 'h', 'p']);
});

test('keeps one-line-per-paragraph text as paragraphs', () => {
  const p = 'This paragraph is a single long line, as most modern programs save it. '.repeat(4).trim();
  assert.equal(texts([p, p, p].join('\n')).length, 3);
});

test('escapes HTML', () => assert.ok(!textToHtml('a <script>x</script> b').includes('<script>')));

test('splits a wall of text only between sentences, losing nothing', () => {
  const wall = 'Dr. Rao opened the door. The room was empty and cold. '.repeat(40).trim();
  const parts = splitLong(wall);
  assert.ok(parts.length > 2);
  assert.equal(parts.join(' '), wall);
  assert.ok(parts.every(p => !/Dr\.$/.test(p)));
});
