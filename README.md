# Clearpage

Clearpage turns hard-to-read text into a clean page, in the font you like. Paste text or open a file, and it repairs the formatting and remembers your place.

![Reading view with the appearance panel open](docs/reader.png)

## What it does

- **Opens** pasted text, PDF, EPUB, Word (`.docx`), saved web pages, Markdown and plain text. You can drop in several files at once.
- **Repairs** text copied from PDFs and library databases: joins broken lines, mends words split by hyphens, and removes page numbers and running headers. One switch shows a pasted or plain text file as it was.
- **Looks how you want:** seven built-in fonts, including Atkinson Hyperlegible and OpenDyslexic, or your own font file. You can change the size, line length, spacing, boldness and colours.
- **Keeps your place** in every text and shows the time left.
- **Reads aloud** with your device's own voice.
- **Saves a copy** as a web page or a PDF.
- **Stays private.** There is no account, server or tracking. Texts are stored only in your browser.

## Use it

Download this repository and double-click `index.html`. Nothing needs installing.

To put it online with GitHub Pages, open the repository's **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The site appears at `https://yosoybikash.github.io/clearpage/` after a minute or two. From there it can be added to a phone's home screen, and it works offline after the first visit.

## Limits

- It can't read scanned PDFs, which are pictures of pages. Run them through text recognition (OCR) first.
- It can't open copy-protected (DRM) books, or fetch a page from a link. For a page behind a library sign-in, copy the text or save the page, then open that.
- Built-in fonts cover Latin alphabets. Other scripts use your device's fonts, or a font you add.
- Clearing your browser's site data deletes your saved texts, so keep the original files.

| Key | Action |
| --- | --- |
| `+` / `-` | Larger or smaller text |
| `a` | Appearance panel |
| `Esc` | Close the panel, or go back to your texts |

## Change the code

The app is plain HTML, CSS and JavaScript with no build step.

| File | Purpose |
| --- | --- |
| `js/clean.js` | Repairs plain text |
| `js/import.js` | Reads each file type and removes unsafe HTML |
| `js/store.js` | Saves texts, fonts and settings in the browser |
| `js/app.js` | Home screen, reading view and appearance panel |

Run the clean-up tests with `npm test` (needs Node.js 20 or later).

## Licence

[MIT](LICENSE). The bundled libraries and fonts have their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).
