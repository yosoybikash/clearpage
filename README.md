# Clearpage

Clearpage turns hard-to-read text into a clean page, in the font you like. Paste text or open a file, and it repairs the formatting and remembers your place.

![Reading view with the appearance panel open](docs/reader.png)

## What it does

- **Takes a paste anywhere.** Copy an article, press paste, and you are reading it. An export with several articles is split into separate ones.
- **Opens** pasted text, PDF, EPUB, Word (`.docx`), saved web pages, Markdown and plain text. You can drop in several files at once.
- **Repairs** text copied from PDFs and library databases: joins broken lines, mends words split by hyphens, and removes page numbers and running headers. One switch shows a pasted or plain text file as it was.
- **Tucks away the clutter.** Author, date, source, word count, copyright and database codes fold into *Article details*. Nothing is deleted, and one click puts them back in the text.
- **Looks how you want:** nine built-in fonts, including Atkinson Hyperlegible and OpenDyslexic, or your own font file. You can change the size, line length, spacing, boldness and colours.
- **Newspaper styles** set headlines and text in free fonts close to those of The Atlantic and The New York Times. The papers' own fonts are licensed and are not included; if you have a licence, add the font file.
- **Collects from websites.** A *Copy to Clearpage* bookmark opens the article you are viewing as a clean read, with its headline, author and date. Paste a list of links to keep as a reading list.
- **Recommended readings.** A sidebar lists articles, each with a choice to open it in Clearpage or visit its site. A calendar brings back the list from any earlier day. To add a day, write its list in the format of `recommended.json` and run `node scripts/add-day.js your-file.json`, which checks it and saves it in `readings/`. Articles can have a `list` (`ai`, `region` or `philosophy`), a `theme`, and `scores` from 1 to 5 for `source`, `reach`, `length`, `value` and `learning`, which the sidebar averages into a score out of 10. Set `login` to `true` for an article that requires a login. To remove the list, delete `recommended.json` and `readings/`.
- **Opens by address.** On GitHub Pages, put your Clearpage address in front of an open article's address: `https://yosoybikash.github.io/clearpage/https://example.com/story`.
- **Marks what you have read.** Reaching the end of an article, or choosing **Mark as read**, moves it to the **Read** list, where you can open it again or mark it as unread.
- **Keeps your place** in every text and shows the time left.
- **Reads aloud** with your device's own voice.
- **Saves a copy** as a web page or a PDF.
- **Stays private.** There is no account, server or tracking. Texts are stored only in your browser. If you choose to fetch open articles by address, that address (and nothing else) goes to [Jina Reader](https://jina.ai/reader), an outside service. Clearpage asks first.

## Use it

Download this repository and double-click `index.html`. Nothing needs installing.

To put it online with GitHub Pages, open the repository's **Settings → Pages**, choose **Deploy from a branch**, pick `main` and `/ (root)`, and save. The site appears at `https://yosoybikash.github.io/clearpage/` after a minute or two. From there it can be added to a phone's home screen, and it works offline after the first visit.

## Limits

- The *Copy to Clearpage* bookmark copies only what you can already see on the page. It does not sign in or get past a paywall.
- It can't read scanned PDFs, which are pictures of pages. Run them through text recognition (OCR) first.
- It can't open copy-protected (DRM) books. Pages behind a sign-in can't be opened by address: use the bookmark, or copy the text and paste it.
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
| `js/meta.js` | Finds article details, link lists and multi-article exports |
| `js/import.js` | Reads each file type and removes unsafe HTML |
| `js/store.js` | Saves texts, fonts and settings in the browser |
| `js/app.js` | Home screen, reading view and appearance panel |

After changing anything in `js/` or `css/`, run `npm run stamp`, so that browsers fetch the new files. Run the tests with `npm test` (needs Node.js 20 or later).

## Licence

[MIT](LICENSE). The bundled libraries and fonts have their own licences, listed in [THIRD_PARTY.md](THIRD_PARTY.md).
