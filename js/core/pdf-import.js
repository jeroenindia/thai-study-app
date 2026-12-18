/*
 * PdfImport — turn a PDF (book, article, worksheet) into Thai text the app can study.
 *
 *   • PDFs with a text layer are read directly with pdf.js.
 *   • Scanned pages (photos of paper, like most textbooks) have no text layer; those pages are
 *     rendered to an image and read with Tesseract OCR using its Thai + English models.
 *
 * Both libraries are loaded from a CDN the first time a PDF is opened, so this needs internet
 * once; the OCR language data (~15 MB) is cached by the browser afterwards.
 */
(function () {
  'use strict';

  const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const PDFJS_WORKER_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const TESSERACT_URL = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

  const MIN_TEXT_CHARS = 25;   // fewer letters than this on a page → treat the page as scanned
  const OCR_SCALE = 2.2;       // render scale for OCR (higher = sharper but slower)

  const loaded = {};
  function loadScript(url) {
    if (!loaded[url]) {
      loaded[url] = new Promise((resolve, reject) => {
        const s = document.createElement('script');
        s.src = url;
        s.onload = resolve;
        s.onerror = () => { delete loaded[url]; reject(new Error('Could not load ' + url.split('/')[2] + ' — are you online?')); };
        document.head.appendChild(s);
      });
    }
    return loaded[url];
  }

  async function getPdfJs() {
    await loadScript(PDFJS_URL);
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
    return window.pdfjsLib;
  }

  let ocrWorker = null;
  async function getOcrWorker(onStatus) {
    if (ocrWorker) return ocrWorker;
    await loadScript(TESSERACT_URL);
    onStatus && onStatus('Loading Thai text recognition (first time only, ~15 MB)…');
    ocrWorker = await window.Tesseract.createWorker(['tha', 'eng']);
    return ocrWorker;
  }

  /**
   * Many Thai PDFs store shifted tone marks and vowels (positioned glyph variants) in the
   * Private Use Area U+F700–U+F71A. Map them back to the normal Thai characters.
   */
  const THAI_PUA = {
    '\uF700': 'ฐ', '\uF701': 'ิ', '\uF702': 'ี', '\uF703': 'ึ', '\uF704': 'ื',
    '\uF705': '่', '\uF706': '้', '\uF707': '๊', '\uF708': '๋', '\uF709': '์',
    '\uF70A': '่', '\uF70B': '้', '\uF70C': '๊', '\uF70D': '๋', '\uF70E': '์',
    '\uF70F': 'ญ', '\uF710': 'ั', '\uF711': 'ํ', '\uF712': '็',
    '\uF713': '่', '\uF714': '้', '\uF715': '๊', '\uF716': '๋', '\uF717': '์',
    '\uF718': 'ุ', '\uF719': 'ู', '\uF71A': 'ฺ'
  };
  const fixPua = text => text.replace(/[\uF700-\uF71A]/g, ch => THAI_PUA[ch] || '');

  /** Count letters (Thai or Latin) — used to decide whether a page has a real text layer. */
  function letterCount(text) {
    return (text.match(/[\u0E01-\u0E2EA-Za-z]/g) || []).length;
  }

  /**
   * Rebuild readable lines from pdf.js text items.
   * pdf.js often splits Thai words into fragments; we only insert a space where there is
   * a real horizontal gap between fragments, and start a new line where the y-position changes.
   */
  function itemsToText(items) {
    const lines = [];
    let missing = 0;   // glyphs with no character mapping (often lost tone marks)
    let line = '', lastX = null, lastY = null, lastH = 10;
    for (const it of items) {
      if (!('str' in it)) continue;
      if (it.str === '' && !it.hasEOL) missing++;
      const x = it.transform[4], y = it.transform[5];
      const h = Math.abs(it.transform[3]) || lastH;
      if (lastY !== null && Math.abs(y - lastY) > h * 0.6) {
        lines.push(line); line = ''; lastX = null;
      }
      if (lastX !== null && x - lastX > h * 0.25 && !/\s$/.test(line) && !/^\s/.test(it.str)) line += ' ';
      line += it.str;
      lastX = x + (it.width || 0);
      lastY = y; lastH = h;
      if (it.hasEOL) { lines.push(line); line = ''; lastX = null; }
    }
    if (line) lines.push(line);
    return { text: tidy(fixPua(lines.join('\n'))), missing };
  }

  /** Drop OCR noise lines (stray marks from pictures, handwriting, page decoration). */
  function dropNoise(text) {
    return text.split('\n').filter(line => {
      const compact = line.replace(/\s/g, '');
      if (letterCount(line) < 3) return false;
      const solid = line.split(/\s+/).filter(t => t.length >= 3).join('').length;
      return letterCount(line) / compact.length >= 0.6 && solid / compact.length >= 0.6;
    }).join('\n');
  }

  /** Clean up OCR / extraction output: fix Thai sara-am, stray spaces, page furniture. */
  function tidy(text) {
    return text
      .normalize('NFC')
      .replace(/\u0E4D\u0E32/g, 'ำ')                       // nikhahit + sara aa → sara am
      .replace(/[ \t]+/g, ' ')
      .replace(/ ?([ๆ]) ?/g, ' $1 ')                       // keep ๆ spaced the Thai way
      .replace(/([\u0E00-\u0E7F]) (?=[\u0E31\u0E34-\u0E3A\u0E47-\u0E4E])/g, '$1') // space before a vowel/tone mark
      .split('\n').map(l => l.trim())
      .filter(l => l && !/^[-–—\d\s๐-๙|]{1,6}$/.test(l))   // drop lone page numbers / rules
      .join('\n');
  }

  /**
   * Turn line-based text into paragraphs: a line that ends well before the right margin,
   * or a blank line, ends a paragraph. Thai has no full stops, so this is a heuristic.
   */
  function linesToParagraphs(text) {
    const lines = text.split('\n');
    const maxLen = Math.max(...lines.map(l => l.length), 1);
    const paras = [];
    let cur = '';
    for (const l of lines) {
      cur = cur ? cur + (Thai.hasThai(cur.slice(-1)) && Thai.hasThai(l[0]) ? '' : ' ') + l : l;
      if (l.length < maxLen * 0.6) { paras.push(cur.trim()); cur = ''; }
    }
    if (cur.trim()) paras.push(cur.trim());
    return paras.filter(Boolean);
  }

  const PdfImport = {
    /** Open a PDF File and return { doc, pageCount, title }. */
    async open(file) {
      const pdfjs = await getPdfJs();
      const data = new Uint8Array(await file.arrayBuffer());
      const doc = await pdfjs.getDocument({ data }).promise;
      // Use the PDF's own title only when it looks real (many PDFs carry "about:blank",
      // "Microsoft Word - x.docx" and the like); otherwise use the file name.
      let title = '';
      try { title = (((await doc.getMetadata()).info || {}).Title || '').trim(); } catch (e) { /* no metadata */ }
      if (!title || /^(about:|untitled|microsoft|https?:)|\.(docx?|pdf|indd)$/i.test(title)) title = '';
      return { doc, pageCount: doc.numPages, title: title || file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' ') };
    },

    /**
     * Extract text from a page range.
     * @param doc       pdf.js document from open()
     * @param opts      { from, to, ocr: 'auto'|'always'|'never', onProgress(msg, done, total), isCancelled() }
     * @returns         [{ number, text, ocr }]
     */
    async extract(doc, opts) {
      const from = Math.max(1, opts.from || 1);
      const to = Math.min(doc.numPages, opts.to || doc.numPages);
      const total = to - from + 1;
      const pages = [];
      for (let n = from; n <= to; n++) {
        if (opts.isCancelled && opts.isCancelled()) break;
        const page = await doc.getPage(n);
        let text = '', usedOcr = false, damaged = false;
        if (opts.ocr !== 'always') {
          const extracted = itemsToText((await page.getTextContent()).items);
          text = extracted.text;
          // Unmapped glyphs inside Thai text usually mean lost tone marks: the text layer can't be trusted.
          damaged = extracted.missing >= 2 && extracted.missing / Math.max(1, letterCount(text)) > 0.005;
        }
        const scanned = letterCount(text) < MIN_TEXT_CHARS;
        if (opts.ocr === 'always' || (opts.ocr !== 'never' && (scanned || damaged))) {
          opts.onProgress && opts.onProgress(`Page ${n}: ${damaged && !scanned ? 'text layer is missing tone marks — ' : ''}recognising text…`, n - from, total);
          const worker = await getOcrWorker(msg => opts.onProgress && opts.onProgress(msg, n - from, total));
          const canvas = document.createElement('canvas');
          const viewport = page.getViewport({ scale: OCR_SCALE });
          canvas.width = viewport.width; canvas.height = viewport.height;
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          const result = await worker.recognize(canvas);
          text = dropNoise(tidy(result.data.text || ''));
          usedOcr = true;
        } else {
          opts.onProgress && opts.onProgress(`Page ${n}: reading text…`, n - from, total);
        }
        pages.push({ number: n, text, ocr: usedOcr });
        opts.onProgress && opts.onProgress(`Page ${n} done`, n - from + 1, total);
      }
      return pages;
    },

    /**
     * Group pages into texts.
     * @param mode 'one' | 'page' | 'chapter'  (chapter = split where a line starts with บทที่ / Lesson / Chapter)
     * @returns [{ title, paragraphs, pages: [from, to] }]
     */
    split(pages, mode, baseTitle) {
      const parts = [];
      if (mode === 'page') {
        for (const p of pages) parts.push({ title: `${baseTitle} — หน้า ${p.number}`, text: p.text, pages: [p.number, p.number] });
      } else if (mode === 'chapter') {
        // (\b doesn't work after Thai letters, so look ahead for a space or number instead)
        const heading = /^(บทที่|บท(?=\s*[๐-๙\d])|lesson|chapter|unit)(?=\s|[๐-๙\d]|$)/i;
        let cur = null;
        for (const p of pages) {
          for (const line of p.text.split('\n')) {
            if (heading.test(line) || !cur) {
              cur = { title: heading.test(line) ? line.slice(0, 80) : baseTitle, text: '', pages: [p.number, p.number] };
              parts.push(cur);
            }
            cur.text += line + '\n';
            cur.pages[1] = p.number;
          }
        }
      } else {
        parts.push({ title: baseTitle, text: pages.map(p => p.text).join('\n'), pages: [pages[0].number, pages[pages.length - 1].number] });
      }
      return parts
        .map(p => ({ title: p.title, pages: p.pages, paragraphs: linesToParagraphs(p.text) }))
        .filter(p => p.paragraphs.length);
    },

    async close(doc) {
      try { await doc.destroy(); } catch (e) { /* ignore */ }
    }
  };

  window.PdfImport = PdfImport;
})();
