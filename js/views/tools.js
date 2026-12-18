/*
 * Tool pages:
 *   • Translate — instant translation with romanisation, glossary hits and read-aloud
 *   • Compare   — paste your answer and the book's answer to see every difference
 *   • Add text  — paste an article or import a PDF (text or scanned); texts become readable "lessons"
 *                 in My texts or in a book of their own
 *   • Settings  — voices, speed, translation service, backup / restore
 */
(function () {
  'use strict';

  const Views = window.Views = window.Views || {};
  const { esc, $, $$ } = UI;

  Views.tools = {};

  // ------------------------------------------------------------------ Translate

  Views.tools.renderTranslate = function () {
    $('#main').innerHTML = `
      <h1>Translate</h1>
      <p class="muted">Type or paste Thai or English — the translation appears as you type. Thai words from your books are listed below.</p>
      <div class="translate-grid">
        <div class="card">
          <div class="card-head"><h2 id="from-label">Thai / English</h2>
            <div class="row">
              <button class="btn small" id="t-speak">${UI.icon('play')} Listen</button>
              ${Speech.recognitionSupported ? `<button class="btn small" id="t-mic">${UI.icon('mic')} Speak</button>` : ''}
              <button class="btn small ghost" id="t-clear">Clear</button>
            </div></div>
          <textarea id="t-input" rows="8" placeholder="พิมพ์ข้อความภาษาไทย หรือ type English…"></textarea>
        </div>
        <div class="card">
          <div class="card-head"><h2 id="to-label">Translation</h2>
            <div class="row"><button class="btn small" id="t-speak-out">${UI.icon('play')} Listen</button>
              <button class="btn small ghost" id="t-save" title="Save to My words">${UI.icon('plus')} My words</button></div></div>
          <div id="t-rom" class="rom"></div>
          <div id="t-output" class="t-output"></div>
          <p id="t-meta" class="muted tiny"></p>
        </div>
      </div>
      <div class="card" id="t-words-card" hidden>
        <h2>Word by word</h2>
        <div id="t-words" class="th word-strip"></div>
        <h3>From your books</h3>
        <ul id="t-gloss" class="gloss"></ul>
      </div>`;

    const input = $('#t-input');
    let timer = null, current = '', lastResult = null;
    input.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(run, 400); });

    async function run() {
      const text = input.value.trim();
      current = text;
      if (!text) { $('#t-output').textContent = ''; $('#t-rom').textContent = ''; $('#t-meta').textContent = ''; $('#t-words-card').hidden = true; return; }
      const thai = Thai.hasThai(text);
      $('#from-label').textContent = thai ? 'Thai' : 'English';
      $('#to-label').textContent = thai ? 'English' : 'Thai';
      $('#t-output').innerHTML = '<span class="muted">Translating…</span>';
      try {
        const r = await Translator.translate(text);
        if (text !== current) return;
        lastResult = r;
        $('#t-output').innerHTML = `<p class="${r.to === 'th' ? 'th' : ''}">${esc(r.text)}</p>`;
        $('#t-rom').textContent = r.romanization || '';
        $('#t-meta').textContent = r.provider + (r.cached ? ' · from your saved translations' : '');
      } catch (e) {
        $('#t-output').innerHTML = `<p class="error">${esc(e.message)}</p>`;
      }
      const thaiText = thai ? text : (lastResult ? lastResult.text : '');
      $('#t-words-card').hidden = !thaiText;
      $('#t-words').innerHTML = UI.tappable(thaiText);
      const hits = ThaiLibrary.glossaryMatches(thaiText);
      $('#t-gloss').innerHTML = hits.length
        ? hits.map(v => `<li><span class="th">${esc(v.th)}</span> ${UI.speakBtn(v.th)} <span class="muted">${esc(v.pos || '')}</span> ${esc(v.en)}</li>`).join('')
        : '<li class="muted">No words from your books in this text.</li>';
    }

    $('#t-speak').addEventListener('click', () => input.value.trim() && Speech.speak(input.value));
    $('#t-speak-out').addEventListener('click', () => lastResult && Speech.speak(lastResult.text));
    $('#t-clear').addEventListener('click', () => { input.value = ''; run(); input.focus(); });
    $('#t-save').addEventListener('click', () => {
      if (!lastResult) return;
      const th = lastResult.from === 'th' ? input.value.trim() : lastResult.text;
      const en = lastResult.from === 'th' ? lastResult.text : input.value.trim();
      if (th.length > 60) { UI.toast('That is a bit long for a word card — select a shorter phrase.', 'warn'); return; }
      App.addMyWord(th, en);
    });
    const mic = $('#t-mic');
    if (mic) mic.addEventListener('click', async () => {
      mic.classList.add('recording');
      try { const r = await Speech.listen('th-TH'); input.value = r.text; run(); }
      catch (e) { UI.toast(e.message, 'warn'); }
      mic.classList.remove('recording');
    });
    input.focus();
  };

  // ------------------------------------------------------------------ Compare

  Views.tools.renderCompare = function () {
    $('#main').innerHTML = `
      <h1>Compare texts</h1>
      <p class="muted">Check any written work against a model text — for example the answers you wrote in your exercise book against the correct answer, or your dictation against the original. Differences are highlighted syllable by syllable.</p>
      <div class="translate-grid">
        <div class="card"><h2>Your text</h2><textarea id="c-mine" class="th" rows="6" placeholder="สิ่งที่คุณเขียน"></textarea></div>
        <div class="card"><h2>Correct text</h2><textarea id="c-model" class="th" rows="6" placeholder="ข้อความที่ถูกต้อง"></textarea></div>
      </div>
      <div class="row"><button class="btn primary" id="c-run">Compare</button>
        <label class="check"><input type="checkbox" id="c-lines" checked> Compare line by line</label>
        <label class="check"><input type="checkbox" id="c-spaces" checked> Ignore spaces</label></div>
      <div id="c-out"></div>`;

    $('#c-run').addEventListener('click', () => {
      const mine = $('#c-mine').value, model = $('#c-model').value;
      const ignoreSpaces = $('#c-spaces').checked;
      const pairs = $('#c-lines').checked
        ? zipLines(mine.split('\n'), model.split('\n'))
        : [[mine, model]];
      const results = pairs.map(([a, b]) => Diff.compare(a, b, { ignoreSpaces }));
      const avg = results.length ? Math.round(results.reduce((s, r) => s + r.score, 0) / results.length * 100) : 0;
      $('#c-out').innerHTML = `<p><strong>${results.filter(r => r.exact).length} / ${results.length}</strong> lines identical · ${avg}% similar overall</p>`
        + results.map((r, i) => `<div class="card compare-line"><span class="muted tiny">Line ${i + 1}</span>${Diff.render(r)}</div>`).join('');
    });
  };

  function zipLines(a, b) {
    const clean = l => l.map(s => s.trim()).filter(Boolean);
    a = clean(a); b = clean(b);
    const n = Math.max(a.length, b.length);
    return Array.from({ length: n }, (_, i) => [a[i] || '', b[i] || '']);
  }

  // ------------------------------------------------------------------ Add text (user library)

  Views.tools.renderAddText = function (editId, presetBook) {
    const texts = Store.get('userTexts', []);
    const editing = editId ? texts.find(t => t.id === editId) : null;
    const body = editing ? (editing.reading.paragraphs || []).filter(p => typeof p === 'string').join('\n\n') : '';
    const vocab = editing ? (editing.vocab || []).map(v => `${v.th} = ${v.en}`).join('\n') : '';
    const bookTitle = editing ? (editing.bookTitle || '') : (presetBook || '');
    const bookTitles = [...new Set(texts.map(t => t.bookTitle).filter(Boolean))];
    const bookId = ThaiLibrary.userBookId(bookTitle);

    $('#main').innerHTML = `
      <nav class="crumbs"><a href="#/">Library</a> › <a href="#/book/${esc(bookId)}">${esc(bookTitle || 'My texts')}</a> › ${editing ? 'Edit' : 'Add'}</nav>
      <h1>${editing ? 'Edit text' : 'Add a text, article or PDF'}</h1>
      <p class="muted">Paste Thai text, or import a PDF. Each text becomes a lesson with read-aloud, tap-to-translate, sentence dictation and (if you add words) vocabulary tests.</p>

      ${editing ? '' : `
      <div class="card" id="pdf-card">
        <div class="card-head"><h2>Import a PDF</h2></div>
        <label class="dropzone" id="pdf-drop">
          <input type="file" id="pdf-file" accept=".pdf,application/pdf" hidden>
          <strong>Choose a PDF</strong> or drop it here
          <span class="muted tiny">Text PDFs are read directly. Scanned pages are read with Thai text recognition (OCR) — slower, and worth proofreading.</span>
        </label>
        <div id="pdf-options" hidden>
          <p id="pdf-info" class="muted"></p>
          <div class="pdf-grid">
            <label>Pages from <input type="number" id="pdf-from" min="1" value="1"></label>
            <label>to <input type="number" id="pdf-to" min="1"></label>
            <label>Split into
              <select id="pdf-split">
                <option value="one">One text</option>
                <option value="chapter">Chapters (at บทที่ / Lesson / Chapter)</option>
                <option value="page">One text per page</option>
              </select></label>
            <label>Text recognition
              <select id="pdf-ocr">
                <option value="auto">Automatic (only scanned pages)</option>
                <option value="always">Always (PDF text looks garbled)</option>
                <option value="never">Never</option>
              </select></label>
          </div>
          <div class="row"><button class="btn primary" id="pdf-read">Read PDF</button>
            <button class="btn ghost" id="pdf-cancel" hidden>Cancel</button></div>
          <div id="pdf-progress" class="progress" hidden><div class="progress-bar"><span></span></div><p class="tiny muted"></p></div>
        </div>
        <div id="pdf-parts"></div>
      </div>`}

      <form id="add-form" class="card form">
        <h2>${editing ? 'Text' : 'Or paste a text'}</h2>
        <label>Title <input id="a-title" class="th" required value="${esc(editing ? editing.title : '')}" placeholder="ชื่อเรื่อง"></label>
        <label>English title (optional) <input id="a-title-en" value="${esc(editing ? editing.titleEn : '')}"></label>
        <label>Book (optional) — leave empty for “My texts”
          <input id="a-book" class="th" list="a-books" value="${esc(bookTitle)}" placeholder="e.g. Thai folk tales">
          <datalist id="a-books">${bookTitles.map(t => `<option value="${esc(t)}">`).join('')}</datalist></label>
        <label>Source (optional) <input id="a-source" value="${esc(editing && editing.reading.source || '')}" placeholder="e.g. BBC Thai, 3 Dec 2026"></label>
        <label>Text <textarea id="a-text" class="th" rows="12" required placeholder="วางบทความที่นี่ — leave an empty line between paragraphs">${esc(body)}</textarea></label>
        <label>Vocabulary (optional) — one per line as <code>คำ = meaning</code>
          <textarea id="a-vocab" class="th" rows="5" placeholder="ปรากฏการณ์ = phenomenon">${esc(vocab)}</textarea></label>
        <div class="row">
          <button class="btn primary" type="submit">${editing ? 'Save changes' : 'Add text'}</button>
          <button class="btn" type="button" id="a-suggest">Suggest vocabulary</button>
          ${editing ? '<button class="btn bad" type="button" id="a-delete">Delete</button>' : ''}
        </div>
      </form>
      <div class="card">
        <h2>Import / export a book file</h2>
        <p class="muted">Share texts between browsers, or load a book that someone prepared as a JSON file (format described in the README).</p>
        <div class="row">
          <label class="btn">Import JSON <input type="file" id="a-import" accept=".json,application/json" hidden></label>
          <button class="btn" id="a-export">Copy my texts as JSON</button>
        </div>
      </div>`;

    $('#add-form').addEventListener('submit', e => {
      e.preventDefault();
      const title = $('#a-title').value.trim();
      const text = $('#a-text').value.trim();
      if (!title || !text) return;
      const lesson = Object.assign({}, editing || {}, {
        id: editing ? editing.id : newId(),
        title,
        titleEn: $('#a-title-en').value.trim(),
        bookTitle: $('#a-book').value.trim(),
        reading: {
          title: 'บทอ่าน',
          source: $('#a-source').value.trim(),
          paragraphs: text.split(/\n\s*\n|\r\n\s*\r\n/).map(p => p.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
        },
        vocab: parseVocab($('#a-vocab').value),
        added: editing ? editing.added : Date.now()
      });
      saveTexts([lesson]);
      UI.toast('Saved', 'ok');
      location.hash = `#/lesson/${ThaiLibrary.userBookId(lesson.bookTitle)}/${lesson.id}/read`;
    });

    // Suggest vocabulary: the longest distinct words, translated automatically.
    $('#a-suggest').addEventListener('click', async () => {
      const text = $('#a-text').value;
      const words = [...new Set(Thai.segmentWords(text).filter(t => t.isWord && Thai.hasThai(t.text) && t.text.length >= 4).map(t => t.text))]
        .sort((a, b) => b.length - a.length).slice(0, 15);
      if (!words.length) { UI.toast('Paste some Thai text first.'); return; }
      const box = $('#a-vocab');
      box.value = words.map(w => w + ' = …').join('\n');
      for (let i = 0; i < words.length; i++) {
        try {
          const r = await Translator.translate(words[i], { from: 'th', to: 'en' });
          box.value = box.value.replace(words[i] + ' = …', words[i] + ' = ' + r.text);
        } catch (e) { UI.toast(e.message, 'warn'); break; }
      }
    });

    const del = $('#a-delete');
    if (del) del.addEventListener('click', () => {
      const dlg = UI.modal('Delete this text?', `<p>“${esc(editing.title)}” will be removed. This cannot be undone.</p>
        <div class="row"><button class="btn bad" id="really">Delete</button><button class="btn" data-close>Cancel</button></div>`);
      $('#really', dlg).addEventListener('click', () => {
        Store.update('userTexts', list => list.filter(t => t.id !== editing.id), []);
        App.loadUserTexts();
        dlg.close();
        const id = ThaiLibrary.userBookId(editing.bookTitle);
        location.hash = '#/book/' + (ThaiLibrary.getBook(id) ? id : ThaiLibrary.USER_BOOK_ID);
      });
    });

    $('#a-import').addEventListener('change', async e => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const data = JSON.parse(await file.text());
        const n = importBookJson(data);
        UI.toast(`Imported ${n} text${n === 1 ? '' : 's'}`, 'ok');
        location.hash = '#/';
      } catch (err) { UI.toast('Could not import: ' + err.message, 'warn'); }
    });
    $('#a-export').addEventListener('click', () => copyJson({ format: 'thai-study-texts', texts: Store.get('userTexts', []) }));

    if (!editing) bindPdfImport();
  };

  function newId() { return 'u' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /** Add or replace texts in storage and rebuild the user books. */
  function saveTexts(lessons) {
    Store.update('userTexts', list => {
      for (const lesson of lessons) {
        const i = list.findIndex(t => t.id === lesson.id);
        if (i >= 0) list[i] = lesson; else list.push(lesson);
      }
      return list;
    }, []);
    App.loadUserTexts();
  }

  // ------------------------------------------------------------------ PDF import

  function bindPdfImport() {
    const drop = $('#pdf-drop');
    let pdf = null;          // { doc, pageCount, title }
    let cancelled = false;

    const openFile = async file => {
      if (!file || !/pdf$/i.test(file.type || file.name)) { UI.toast('Please choose a PDF file.', 'warn'); return; }
      $('#pdf-parts').innerHTML = '';
      drop.classList.add('busy');
      try {
        if (pdf) await PdfImport.close(pdf.doc);
        pdf = await PdfImport.open(file);
        $('#pdf-options').hidden = false;
        $('#pdf-info').textContent = `“${pdf.title}” — ${pdf.pageCount} page${pdf.pageCount === 1 ? '' : 's'}`;
        $('#pdf-from').max = $('#pdf-to').max = pdf.pageCount;
        $('#pdf-to').value = Math.min(pdf.pageCount, 30);
        $('#pdf-split').value = pdf.pageCount > 4 ? 'chapter' : 'one';
        if (pdf.pageCount > 30) UI.toast('Large PDF: pages 1–30 selected. Change the range to read more.');
      } catch (e) {
        UI.toast('Could not open the PDF: ' + e.message, 'warn');
      }
      drop.classList.remove('busy');
    };

    $('#pdf-file').addEventListener('change', e => openFile(e.target.files[0]));
    ['dragover', 'dragenter'].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add('over'); }));
    ['dragleave', 'drop'].forEach(t => drop.addEventListener(t, () => drop.classList.remove('over')));
    drop.addEventListener('drop', e => { e.preventDefault(); openFile(e.dataTransfer.files[0]); });

    $('#pdf-cancel').addEventListener('click', () => { cancelled = true; });

    $('#pdf-read').addEventListener('click', async () => {
      if (!pdf) return;
      const from = Number($('#pdf-from').value) || 1;
      const to = Math.max(from, Number($('#pdf-to').value) || pdf.pageCount);
      const progress = $('#pdf-progress');
      const bar = $('.progress-bar span', progress);
      const label = $('p', progress);
      cancelled = false;
      progress.hidden = false;
      $('#pdf-read').disabled = true;
      $('#pdf-cancel').hidden = false;
      try {
        const pages = await PdfImport.extract(pdf.doc, {
          from, to, ocr: $('#pdf-ocr').value,
          isCancelled: () => cancelled,
          onProgress: (msg, done, total) => { label.textContent = msg; bar.style.width = Math.round(done / total * 100) + '%'; }
        });
        const ocrPages = pages.filter(p => p.ocr).length;
        label.textContent = `${pages.length} page${pages.length === 1 ? '' : 's'} read` + (ocrPages ? ` (${ocrPages} by text recognition — please proofread)` : '') + (cancelled ? ' — stopped early' : '');
        showParts(PdfImport.split(pages, $('#pdf-split').value, pdf.title), pdf.title);
      } catch (e) {
        label.textContent = 'Could not read the PDF: ' + e.message;
      }
      $('#pdf-read').disabled = false;
      $('#pdf-cancel').hidden = true;
    });
  }

  /** Preview the texts found in the PDF; the learner can rename, untick and edit before saving. */
  function showParts(parts, pdfTitle) {
    const box = $('#pdf-parts');
    if (!parts.length) { box.innerHTML = '<p class="error">No text was found on these pages.</p>'; return; }
    if (parts.length === 1) {
      // One text: fill the normal form so it can be checked and edited.
      $('#a-title').value = parts[0].title;
      $('#a-text').value = parts[0].paragraphs.join('\n\n');
      $('#a-source').value = `PDF: ${pdfTitle}, p. ${parts[0].pages[0]}–${parts[0].pages[1]}`;
      box.innerHTML = '<p class="ok">The text is in the form below — check it, then press “Add text”.</p>';
      $('#add-form').scrollIntoView({ behavior: 'smooth' });
      return;
    }
    box.innerHTML = `
      <h3>${parts.length} texts found</h3>
      <label>Save them as the book <input id="pdf-book" class="th" value="${esc(pdfTitle)}"></label>
      <ol class="pdf-parts">
        ${parts.map((p, i) => `<li>
          <label class="check"><input type="checkbox" data-part="${i}" checked>
            <input class="th part-title" data-title="${i}" value="${esc(p.title)}"></label>
          <span class="muted tiny">p. ${p.pages[0]}${p.pages[1] !== p.pages[0] ? '–' + p.pages[1] : ''} · ${p.paragraphs.join(' ').length} characters</span>
          <details><summary class="tiny">Preview / edit</summary>
            <textarea class="th" rows="6" data-body="${i}">${esc(p.paragraphs.join('\n\n'))}</textarea></details>
        </li>`).join('')}
      </ol>
      <div class="row"><button class="btn primary" id="pdf-save">Add selected texts</button></div>`;

    $('#pdf-save').addEventListener('click', () => {
      const bookTitle = $('#pdf-book').value.trim();
      const lessons = parts.map((p, i) => {
        if (!$(`[data-part="${i}"]`, box).checked) return null;
        return {
          id: newId() + i,
          title: $(`[data-title="${i}"]`, box).value.trim() || p.title,
          titleEn: '',
          bookTitle,
          pages: p.pages,
          reading: {
            title: 'บทอ่าน',
            source: `PDF: ${pdfTitle}, p. ${p.pages[0]}–${p.pages[1]}`,
            paragraphs: $(`[data-body="${i}"]`, box).value.split(/\n\s*\n/).map(s => s.replace(/\s*\n\s*/g, ' ').trim()).filter(Boolean)
          },
          vocab: [],
          added: Date.now()
        };
      }).filter(Boolean);
      if (!lessons.length) { UI.toast('Select at least one text.'); return; }
      saveTexts(lessons);
      UI.toast(`Added ${lessons.length} texts`, 'ok');
      location.hash = '#/book/' + ThaiLibrary.userBookId(bookTitle);
    });
  }

  function parseVocab(raw) {
    return raw.split('\n').map(l => l.split(/\s*[=\t]\s*/)).filter(p => p[0] && p[0].trim())
      .map(([th, en]) => ({ th: th.trim(), en: (en || '').trim(), pos: '' }));
  }

  /** Accepts {format:'thai-study-texts', texts:[...]} or a single lesson-like object. */
  function importBookJson(data) {
    const texts = Array.isArray(data.texts) ? data.texts : Array.isArray(data.lessons) ? data.lessons : [data];
    let n = 0;
    Store.update('userTexts', list => {
      for (const t of texts) {
        if (!t || !t.title) continue;
        const lesson = Object.assign({}, t, { id: t.id || 'u' + Date.now().toString(36) + n });
        if (!lesson.reading && typeof t.text === 'string') {
          lesson.reading = { title: 'บทอ่าน', paragraphs: t.text.split(/\n\s*\n/).map(s => s.trim()).filter(Boolean) };
        }
        const i = list.findIndex(x => x.id === lesson.id);
        if (i >= 0) list[i] = lesson; else list.push(lesson);
        n++;
      }
      return list;
    }, []);
    App.loadUserTexts();
    return n;
  }

  /** Downloads are blocked in some embedded viewers, so offer copy-to-clipboard as well. */
  function copyJson(obj) {
    const json = JSON.stringify(obj, null, 2);
    const dlg = UI.modal('Copy JSON', `<p class="muted">Copy this and save it as a <code>.json</code> file.</p>
      <textarea rows="12" readonly class="mono">${esc(json)}</textarea>
      <div class="row"><button class="btn primary" id="copy-json">Copy</button>
      <a class="btn" download="thai-study-${Date.now()}.json" href="data:application/json;charset=utf-8,${encodeURIComponent(json)}">Download</a></div>`, { wide: true });
    $('#copy-json', dlg).addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(json); UI.toast('Copied', 'ok'); }
      catch (e) { $('textarea', dlg).select(); UI.toast('Press ⌘C / Ctrl+C to copy'); }
    });
  }

  // ------------------------------------------------------------------ Settings

  Views.tools.renderSettings = function () {
    const s = Store.get('settings', {});
    const thVoices = Speech.voicesFor('th');
    const enVoices = Speech.voicesFor('en');
    $('#main').innerHTML = `
      <h1>Settings</h1>
      <form class="card form" id="settings-form">
        <h2>Read aloud</h2>
        <label>Thai voice
          <select id="s-thvoice">${thVoices.length ? thVoices.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === s.thaiVoice ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('') : '<option value="">No Thai voice found</option>'}</select></label>
        ${thVoices.length ? '' : '<p class="warn-box">No Thai voice is installed. On a Mac: System Settings → Accessibility → Spoken Content → System voice → Manage Voices → Thai (Kanya). On Windows: Settings → Time & language → Speech → Add voices → Thai.</p>'}
        <label>English voice
          <select id="s-envoice">${enVoices.map(v => `<option value="${esc(v.voiceURI)}" ${v.voiceURI === s.englishVoice ? 'selected' : ''}>${esc(v.name)} (${esc(v.lang)})</option>`).join('')}</select></label>
        <label>Speed <input type="range" id="s-rate" min="0.5" max="1.3" step="0.05" value="${s.rate || 0.9}"></label>
        <button class="btn" type="button" id="s-test">${UI.icon('play')} Test: สวัสดีครับ ยินดีที่ได้รู้จัก</button>

        <h2>Translation</h2>
        <label>Service
          <select id="s-provider">
            <option value="google" ${s.provider !== 'mymemory' ? 'selected' : ''}>Google Translate (default, includes romanisation)</option>
            <option value="mymemory" ${s.provider === 'mymemory' ? 'selected' : ''}>MyMemory</option>
          </select></label>
        <p class="muted tiny">If one service fails, the other is tried automatically. Translations are saved so you can see them again offline.</p>
        <div class="row"><button class="btn primary" type="submit">Save</button></div>
      </form>

      <div class="card">
        <h2>Backup</h2>
        <p class="muted">Your progress, review schedule, saved words, answers and texts are stored in this browser only. Make a backup to move them to another computer.</p>
        <div class="row">
          <button class="btn" id="s-export">Back up (copy JSON)</button>
          <label class="btn">Restore from file <input type="file" id="s-import" accept=".json" hidden></label>
          <button class="btn ghost" id="s-clear-cache">Clear saved translations</button>
        </div>
      </div>`;

    $('#settings-form').addEventListener('submit', e => {
      e.preventDefault();
      Store.update('settings', st => Object.assign(st, {
        thaiVoice: $('#s-thvoice').value, englishVoice: $('#s-envoice').value,
        rate: Number($('#s-rate').value), provider: $('#s-provider').value
      }), {});
      UI.toast('Settings saved', 'ok');
    });
    $('#s-test').addEventListener('click', () => {
      const voice = thVoices.find(v => v.voiceURI === $('#s-thvoice').value);
      Speech.speakQueue([{ text: 'สวัสดีครับ ยินดีที่ได้รู้จัก', opts: { voice, rate: Number($('#s-rate').value) } }]);
    });
    $('#s-export').addEventListener('click', () => copyJson(Store.exportAll()));
    $('#s-import').addEventListener('change', async e => {
      try {
        Store.importAll(JSON.parse(await e.target.files[0].text()));
        App.loadUserTexts();
        UI.toast('Backup restored', 'ok');
        Views.tools.renderSettings();
      } catch (err) { UI.toast(err.message, 'warn'); }
    });
    $('#s-clear-cache').addEventListener('click', () => { Store.set('translationCache', {}); UI.toast('Cleared'); });
  };
})();
