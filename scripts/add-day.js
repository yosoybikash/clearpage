/* Saves one day's list of readings: node scripts/add-day.js day.json
   The file holds { "updated": "2026-12-30", "articles": [...] }. Nothing is written
   unless every article passes the checks. Saving the same day again replaces it. */
const fs = require('node:fs'), path = require('node:path');
const { recommended, readingDays, THEMES } = require('../js/meta.js');

function check(data) {
  const problems = [];
  if (!data || !readingDays({ dates: [data.updated] }).length) problems.push('"updated" must be a date such as 2026-12-30');
  const articles = data && Array.isArray(data.articles) ? data.articles : [];
  if (!articles.length || articles.length > 30) problems.push('"articles" must hold 1 to 30 articles');
  const seen = new Set();
  articles.forEach((a, i) => {
    const bad = why => problems.push(`article ${i + 1} (${a && a.title}): ${why}`);
    if (!recommended({ articles: [a] }).length) { bad('needs a title and an https address'); return; }
    if (seen.has(a.url)) bad('its address is in the list twice');
    seen.add(a.url);
    if (!a.source || !a.date) bad('needs a source and a date');
    if (typeof a.login !== 'boolean') bad('"login" must be true or false');
    if (a.list !== undefined && !['ai', 'region'].includes(a.list)) bad('"list" must be "ai" or "region"');
    if (a.list === 'region' && !THEMES.includes(a.theme)) bad(`"theme" must be one of: ${THEMES.join(', ')}`);
  });
  return problems;
}

function addDay(data, root) {
  const problems = check(data);
  if (problems.length) throw new Error(problems.join('\n'));
  const index = path.join(root, 'readings/index.json');
  const known = fs.existsSync(index) ? JSON.parse(fs.readFileSync(index, 'utf8')).dates : [];
  const dates = readingDays({ dates: [...known, data.updated] });
  const save = (file, value) => fs.writeFileSync(path.join(root, file), JSON.stringify(value, null, 2) + '\n');
  fs.mkdirSync(path.join(root, 'readings'), { recursive: true });
  save(`readings/${data.updated}.json`, data);
  save('readings/index.json', { dates });
  if (dates[dates.length - 1] === data.updated) save('recommended.json', data);
}
module.exports = { check, addDay };

if (require.main === module) {
  try {
    const data = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
    addDay(data, path.join(__dirname, '..'));
    console.log(`Saved ${data.articles.length} articles for ${data.updated}.`);
  } catch (e) { console.error(e.message); process.exitCode = 1; }
}
