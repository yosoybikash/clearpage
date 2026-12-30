const test = require('node:test'), assert = require('node:assert/strict');
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const { check, addDay } = require('../scripts/add-day.js');
const root = path.join(__dirname, '..'), read = (dir, f) => JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));

test('every saved day is valid and in the index', () => {
  const { dates } = read(root, 'readings/index.json');
  assert.deepEqual(fs.readdirSync(path.join(root, 'readings')).filter(f => f !== 'index.json').sort(), dates.map(d => d + '.json'));
  for (const d of dates) {
    const day = read(root, `readings/${d}.json`);
    assert.equal(day.updated, d);
    assert.deepEqual(check(day), [], d);
  }
  assert.deepEqual(read(root, 'recommended.json'), read(root, `readings/${dates.at(-1)}.json`));
});

test('adding a day keeps the earlier ones, and a bad list changes nothing', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'days-'));
  const a = (url, more) => ({ title: 'T', url, source: 'S', date: '1 December 2026', login: false, ...more });
  addDay({ updated: '2026-12-31', articles: [a('https://a.b/1', { list: 'ai', recent: true })] }, dir);
  addDay({ updated: '2026-12-30', articles: [a('https://a.b/2', { list: 'region', theme: 'Workforce' })] }, dir);
  assert.deepEqual(read(dir, 'readings/index.json').dates, ['2026-12-30', '2026-12-31']);
  assert.equal(read(dir, 'recommended.json').updated, '2026-12-31');
  assert.throws(() => addDay({ updated: '2027-01-01', articles: [a('https://a.b/3', { list: 'region', theme: 'Jobs' })] }, dir), /theme/);
  assert.throws(() => addDay({ updated: '2027-02-30', articles: [a('https://a.b/3')] }, dir), /updated/);
  assert.equal(read(dir, 'readings/index.json').dates.length, 2);
  fs.rmSync(dir, { recursive: true });
});

test('a score is the average of its known parts, out of 10', () => {
  const a = more => ({ updated: '2026-12-30', articles: [{ title: 'T', url: 'https://a.b/1', source: 'S', date: '1 December 2026', login: false, ...more }] });
  const scores = { source: 5, length: 4, value: 5, learning: 4 };
  assert.deepEqual(check(a({ scores, score: 9 })), []);
  assert.deepEqual(check(a({ scores: { ...scores, reach: null } })), []);
  assert.match(check(a({ scores, score: 7 }))[0], /average to 9/);
  assert.match(check(a({ scores: { ...scores, reach: 6 } }))[0], /reach/);
  assert.match(check(a({ scores: { source: 5 } }))[0], /three/);
  assert.match(check(a({ score: 9 }))[0], /beside/);
});

test('no two parts of the page share an id', () => {
  const ids = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);
  assert.deepEqual(ids.filter((id, i) => ids.indexOf(id) !== i), []);
});

test('each list accepts only its own themes', () => {
  const a = more => ({ updated: '2026-12-30', articles: [{ title: 'T', url: 'https://a.b/1', source: 'S', date: '1 December 2026', login: false, ...more }] });
  assert.deepEqual(check(a({ list: 'philosophy', theme: 'Learning and meta-learning' })), []);
  assert.match(check(a({ list: 'philosophy', theme: 'Workforce' }))[0], /theme/);
  assert.match(check(a({ list: 'constructor' }))[0], /list/);
});
