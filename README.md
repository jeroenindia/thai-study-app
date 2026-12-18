# Thai Study

A companion app for **Study Thai Level 4** (Language Institute, Chiang Mai University), built so more books and articles can be added later.

Everything runs in the browser — no installation, no account. Progress is saved in the browser (with a backup/restore option in Settings).

## Start

- **Mac:** double-click `start.command` (opens `http://localhost:8642`). Using localhost lets the browser use the microphone for the pronunciation check.
- **Any computer:** open `index.html` in Chrome, Safari or Edge. Everything works except, in some browsers, the microphone.

For Thai read-aloud you need a Thai system voice. On a Mac it is usually installed ("Kanya"); if not: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → Thai.

## What it does

| Feature | Where |
| --- | --- |
| **Instant translation** Thai ⇄ English as you type, with romanisation and matching words from your books | *Translate* page, the gold button on every page, tap any word, or select any phrase |
| **Vocabulary tests by dictation** — the app reads a word aloud and you write it; or English → Thai; or Thai → English | Lesson → *Dictation* |
| **Read aloud** — whole dialogues (different voice per speaker if available) and readings, sentence by sentence with highlighting; adjustable speed; "hide Thai" listening mode | Lesson → *Read & listen* |
| **Checking the differences** — every written answer is compared with the book syllable by syllable: red = written but not in the book, green = in the book but missing | Dictation, Exercises, *Compare* page |
| **The book's exercises** — fill-in-the-blank with the word bank, word order (tap words or type), matching | Lesson → *Exercises* |
| **Sentence patterns** — examples to listen to; write your own sentences, the app checks the pattern and translates them back | Lesson → *Patterns* |
| **Comprehension questions** — answer in Thai, saved; check the meaning by back-translation | Lesson → *Questions* |
| **Spaced repetition** — words you study come back just before you would forget them | *Review* |
| **Pronunciation check** — say a line; speech recognition shows what was understood, with differences highlighted | 🎤 buttons in *Read & listen* (Chrome/Safari) |
| **Role play** — pick a character; the app speaks the other parts and leaves pauses for yours | *Read & listen* → "Practise as" |
| **Colour quiz** for the colour terms of lesson 4; **compound-word list** for lesson 9 | Lesson 4 → *Colours*, Lesson 9 → *Vocabulary* |
| **My words** — save any word you tap; it joins your review deck | Popup → "My words", *Review* page |
| **Add your own texts** — paste an article; it becomes a lesson with read-aloud, tap-to-translate, sentence dictation and optional vocabulary (with automatic suggestions) | Library → *Add a text, article or PDF* |
| **Import PDFs** — books, articles, worksheets. Text PDFs are read directly; scanned pages (and PDFs whose text layer lost the tone marks) are read with Thai OCR. Choose the pages, and keep it as one text or split it into chapters (at บทที่ / Lesson / Chapter) or pages; a multi-part PDF becomes a book of its own in the library | Library → *Add a text, article or PDF* |

PDF import loads pdf.js and Tesseract.js from a CDN the first time it is used (OCR also downloads the Thai language model, about 15 MB, which the browser then keeps). OCR of a scanned page takes several seconds per page, and its output should be proofread — handwriting and pictures on a page produce noise.

Translation uses Google Translate's free web endpoint, falling back to MyMemory. Results are cached, so earlier look-ups work offline. Read-aloud and speech recognition use the browser's built-in Web Speech API.

## Project structure

```
index.html              page shell; loads the scripts below
css/styles.css          all styling (light and dark)
js/core/
  library.js            ThaiLibrary: registry of books, lessons and vocabulary
  storage.js            Store: localStorage wrapper, backup/restore
  thai.js               Thai text helpers: word segmentation, sentence split, answer normalisation
  diff.js               Diff: syllable-level comparison of answer vs. book
  speech.js             Speech: text-to-speech and speech recognition
  translate.js          Translator: Google → MyMemory, with cache
  srs.js                SRS: spaced-repetition scheduling (SM-2 style)
  ui.js                 shared UI helpers (buttons, toasts, dialogs)
  pdf-import.js         PdfImport: PDF text extraction (pdf.js) with Thai OCR fallback (Tesseract.js)
js/views/
  home.js               library and book pages
  lesson.js             lesson tabs: read & listen, vocabulary, patterns, questions
  practice.js           dictation, exercises, colour quiz
  review.js             spaced-repetition review and "My words"
  tools.js              translate, compare, add text, settings
js/app.js               start-up, routing, popups, quick-translate drawer
content/
  manifest.js           list of books and their files
  cmu-thai-4/           Study Thai Level 4: book.js + lesson01.js … lesson10.js
docs/BUGS.md            bug list
```

## Adding a book

1. Create a folder `content/<book-id>/`.
2. Add `book.js`:
   ```js
   ThaiLibrary.addBook({ id: 'my-book', title: 'My Book', titleTh: 'หนังสือของฉัน', author: '…', color: '#1f6fa5' });
   ```
3. Add one file per lesson:
   ```js
   ThaiLibrary.addLesson('my-book', {
     id: 'l01', number: 1, title: 'ชื่อบท', titleEn: 'Lesson title',
     vocab: [{ th: 'คำ', pos: 'n.', en: 'word' }],
     dialogue: { title: 'บทสนทนา', lines: [{ speaker: 'ก', text: '…' }] },
     reading: { title: 'บทอ่าน', source: '…', paragraphs: ['…', { heading: 'sub-story' }, '…'] },
     questions: ['…'],
     exercises: [
       { type: 'fill', title: '…', instructions: '…', bank: ['คำ'], items: [{ text: 'ประโยค ___ ต่อ', answers: ['คำ'] }] },
       { type: 'order', title: '…', items: [{ words: ['ก', 'ข'], answer: 'กข' }] },
       { type: 'match', title: '…', pairs: [{ left: '…', right: '…' }] }
     ],
     patterns: [{ pattern: '… ถือเป็น …', meaning: '…', keywords: ['ถือเป็น'], examples: ['…'] }]
   });
   ```
   Every part is optional; tabs only appear when there is content for them.
4. List the folder and files in `content/manifest.js`.

Short articles and PDFs don't need any of this: use **Library → Add a text, article or PDF** in the app, or import a JSON file of the form `{ "format": "thai-study-texts", "texts": [ { "title": "…", "text": "paragraph\n\nparagraph", "vocab": [{ "th": "…", "en": "…" }] } ] }`.

## Notes on the Level 4 content

The lesson texts were transcribed from a scan of the book (with handwritten notes), so a few words may differ from the printed page — please add anything you spot to `docs/BUGS.md`. The book has no answer key; exercise answers are suggested answers. Word-order exercises can have more than one correct order, so you can mark your own answer as correct.

The textbook content is for personal study; keep the repository private.
