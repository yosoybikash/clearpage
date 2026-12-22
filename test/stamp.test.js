const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { stamp } = require('../scripts/stamp.js');

test('index.html names the current scripts and styles (run "npm run stamp")', () => {
  const html = fs.readFileSync(path.join(__dirname, '../index.html'), 'utf8');
  assert.equal(html, stamp(html));
  assert.ok((html.match(/\?v=\w{10}"/g) || []).length >= 9);
});
