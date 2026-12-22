# Third-party code and fonts

Everything below is stored in this repository, so the app loads nothing from other sites. Full licence texts are in `lib/licences/` and `fonts/licences/`.

| File | Project | Version | Licence |
| --- | --- | --- | --- |
| `lib/pdf.js` | [PDF.js](https://github.com/mozilla/pdf.js) (`pdfjs-dist`) | 6.5.438 | Apache-2.0 |
| `lib/purify.js` | [DOMPurify](https://github.com/cure53/DOMPurify) | 3.5.2 | Apache-2.0 or MPL-2.0 |
| `lib/readability.js` | [Readability](https://github.com/mozilla/readability) | 0.6.0 | Apache-2.0 |
| `lib/marked.js` | [marked](https://github.com/markedjs/marked) | 18.4.4 | MIT |
| `fonts/*` | Literata, Newsreader, Gelasio, Libre Caslon Condensed, Source Serif 4, EB Garamond, Inter, Lexend, Atkinson Hyperlegible Next, OpenDyslexic (from [Fontsource](https://fontsource.org)) | 5.3 | SIL OFL 1.1 |

`lib/pdf.js` joins the PDF.js library and its worker into one plain script, so PDFs open even when `index.html` is double-clicked. To rebuild it, install `pdfjs-dist` and `esbuild`, then bundle this file with `npx esbuild entry.mjs --bundle --minify --format=iife --outfile=lib/pdf.js`:

```js
import * as p from "pdfjs-dist/legacy/build/pdf.mjs";
import * as w from "pdfjs-dist/legacy/build/pdf.worker.mjs";
globalThis.pdfjsWorker = w;
globalThis.pdfjsLib = p;
```
