/* Marks the script and style addresses in index.html with a code made from their
   contents. Without it, a browser can pair a new page with an older saved script.
   Run "npm run stamp" after changing anything in js/ or css/ (the tests check it). */
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const root = path.join(__dirname, '..');
const LINK = /((?:src|href)="((?:js|css|lib)\/[\w.-]+))(?:\?v=\w*)?"/g;

function stamp(html) {
  return html.replace(LINK, (all, start, file) => {
    const code = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, file))).digest('hex').slice(0, 10);
    return `${start}?v=${code}"`;
  });
}
module.exports = { stamp };

if (require.main === module) {
  const page = path.join(root, 'index.html');
  fs.writeFileSync(page, stamp(fs.readFileSync(page, 'utf8')));
}
