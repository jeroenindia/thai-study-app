/*
 * App — start-up, routing and the features available on every page:
 *   • read-aloud buttons (data-speak)
 *   • translation pop-ups (data-translate, tap a word, or select any text)
 *   • the quick-translate drawer
 *   • settings (voice, speed, translation provider, backup)
 */
(function () {
  'use strict';

  const Views = window.Views = window.Views || {};
  const { esc, $, $$ } = UI;

  // ---------------------------------------------------------------- content loading

  /** Load every content file listed in content/manifest.js (works from file:// too). */
  function loadContent() {
    const files = [];
    for (const book of window.CONTENT_MANIFEST || []) {
      for (const f of book.files) files.push(book.folder + f);
    }
    return files.reduce((p, src) => p.then(() => new Promise(resolve => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = () => { console.warn('Could not load', src); resolve(); };
      document.head.appendChild(s);
    })), Promise.resolve());
  }

  /**
   * Add the user's own texts. Texts without a book title go into "My texts";
   * texts imported with a book title (e.g. from a PDF) form a book of their own.
   */
  function loadUserTexts() {
    ThaiLibrary.removeUserBooks();
    ThaiLibrary.addBook({
      id: ThaiLibrary.USER_BOOK_ID,
      title: 'My texts',
      titleTh: 'บทอ่านของฉัน',
      author: 'Articles and texts you added',
      description: 'Paste a Thai article or import a PDF to read, listen to and study it.',
      color: '#b8860b',
      userBook: true
    });
    const palette = ['#1f6fa5', '#2b7a4b', '#a0471d', '#7a3b8f', '#14524f', '#8a0f1c'];
    const counters = {};
    for (const t of Store.get('userTexts', [])) {
      const bookId = ThaiLibrary.userBookId(t.bookTitle);
      if (!ThaiLibrary.getBook(bookId)) {
        ThaiLibrary.addBook({
          id: bookId,
          title: t.bookTitle,
          author: 'Imported by you',
          description: t.bookDescription || 'Your own book: read, listen and practise with every part.',
          color: palette[Object.keys(counters).length % palette.length],
          userBook: true
        });
      }
      counters[bookId] = (counters[bookId] || 0) + 1;
      ThaiLibrary.addLesson(bookId, Object.assign({ number: counters[bookId] }, t));
    }
  }

  // ---------------------------------------------------------------- routing

  const routes = [
    [/^#?\/?$/, () => Views.home.render()],
    [/^#\/book\/([^/]+)$/, m => Views.home.renderBook(m[1])],
    [/^#\/lesson\/([^/]+)\/([^/]+)(?:\/([a-z]+))?$/, m => Views.lesson.render(m[1], m[2], m[3] || 'read')],
    [/^#\/review$/, () => Views.review.render()],
    [/^#\/translate$/, () => Views.tools.renderTranslate()],
    [/^#\/compare$/, () => Views.tools.renderCompare()],
    [/^#\/add(?:\/([^/?]+))?(?:\?book=(.*))?$/, m => Views.tools.renderAddText(m[1], m[2] ? decodeURIComponent(m[2]) : '')],
    [/^#\/settings$/, () => Views.tools.renderSettings()]
  ];

  function route() {
    Speech.stop();
    closePopup();
    const hash = location.hash || '#/';
    for (const [re, handler] of routes) {
      const m = hash.match(re);
      if (m) {
        // Replace <main> with a fresh element so listeners from the previous page are dropped.
        const old = $('#main');
        const main = old.cloneNode(false);
        old.replaceWith(main);
        handler(m);
        highlightNav(hash);
        main.focus({ preventScroll: true });
        window.scrollTo(0, 0);
        return;
      }
    }
    location.hash = '#/';
  }

  function highlightNav(hash) {
    $$('.nav a').forEach(a => {
      const target = a.getAttribute('href');
      a.classList.toggle('active', target === '#/' ? (hash === '#/' || hash.startsWith('#/book') || hash.startsWith('#/lesson')) : hash.startsWith(target));
    });
  }

  // ---------------------------------------------------------------- word / selection popup

  let popup = null;

  function closePopup() { if (popup) { popup.remove(); popup = null; } }

  /** Show a small floating card with translation, romanisation, glossary entry and actions. */
  async function showPopup(text, anchorRect) {
    closePopup();
    text = text.trim();
    if (!text) return;
    popup = document.createElement('div');
    popup.className = 'popup';
    const gloss = ThaiLibrary.lookup(text);
    popup.innerHTML = `
      <div class="popup-head">
        <span class="popup-src ${Thai.hasThai(text) ? 'th' : ''}">${esc(text.length > 120 ? text.slice(0, 120) + '…' : text)}</span>
        ${UI.speakBtn(text)}
        <button class="icon-btn" data-close-popup aria-label="Close">${UI.icon('close')}</button>
      </div>
      ${gloss ? `<div class="popup-gloss"><span class="pos">${esc(gloss.pos || '')}</span> ${esc(gloss.en)} <span class="muted">· book vocabulary</span></div>` : ''}
      <div class="popup-trans muted">Translating…</div>
      <div class="popup-actions">
        ${Thai.hasThai(text) && text.length < 40 ? `<button class="btn small" data-add-word="${esc(text)}">${UI.icon('plus')} My words</button>` : ''}
        <a class="btn small ghost" href="#/translate" data-open-translator="${esc(text)}">Open translator</a>
      </div>`;
    document.body.appendChild(popup);
    positionPopup(anchorRect);
    const target = popup;
    try {
      const r = await Translator.translate(text);
      if (popup !== target) return;
      $('.popup-trans', target).classList.remove('muted');
      $('.popup-trans', target).innerHTML = `${r.romanization ? `<div class="rom">${esc(r.romanization)}</div>` : ''}<div>${esc(r.text)}</div>`;
      const add = $('[data-add-word]', target);
      if (add) add.dataset.meaning = gloss ? gloss.en : r.text;
    } catch (e) {
      if (popup === target) $('.popup-trans', target).textContent = e.message;
    }
    positionPopup(anchorRect);
  }

  function positionPopup(rect) {
    if (!popup || !rect) return;
    const w = popup.offsetWidth, h = popup.offsetHeight;
    let left = Math.min(Math.max(8, rect.left + rect.width / 2 - w / 2), window.innerWidth - w - 8);
    let top = rect.bottom + 8;
    if (top + h > window.innerHeight - 8) top = Math.max(8, rect.top - h - 8);
    popup.style.left = left + window.scrollX + 'px';
    popup.style.top = top + window.scrollY + 'px';
  }

  /** Save a word to the personal word list (and so into spaced repetition). */
  function addMyWord(th, en) {
    Store.update('myVocab', list => {
      if (!list.some(v => v.th === th)) list.push({ th, en: en || '', added: Date.now() });
      return list;
    }, []);
    UI.toast('Added “' + th + '” to My words', 'ok');
  }

  // ---------------------------------------------------------------- quick-translate drawer

  function setupDrawer() {
    const drawer = $('#drawer');
    const input = $('#drawer-input');
    const out = $('#drawer-output');
    let timer = null;
    let lastText = '';

    $('#drawer-toggle').addEventListener('click', () => {
      drawer.classList.toggle('open');
      if (drawer.classList.contains('open')) input.focus();
    });
    $('#drawer-close').addEventListener('click', () => drawer.classList.remove('open'));

    input.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => run(input.value), 450);
    });

    async function run(text) {
      text = text.trim();
      if (text === lastText) return;
      lastText = text;
      if (!text) { out.innerHTML = ''; return; }
      out.innerHTML = '<p class="muted">Translating…</p>';
      try {
        const r = await Translator.translate(text);
        if (text !== lastText) return;
        const hits = ThaiLibrary.glossaryMatches(Thai.hasThai(text) ? text : r.text);
        out.innerHTML = `
          ${r.romanization ? `<p class="rom">${esc(r.romanization)}</p>` : ''}
          <p class="big ${r.to === 'th' ? 'th' : ''}">${esc(r.text)} ${UI.speakBtn(r.text)}</p>
          <p class="muted tiny">${esc(r.provider)}${r.cached ? ' · saved' : ''}</p>
          ${hits.length ? `<h4>From your books</h4><ul class="gloss">${hits.map(v => `<li><span class="th">${esc(v.th)}</span> <span class="muted">${esc(v.pos || '')}</span> ${esc(v.en)}</li>`).join('')}</ul>` : ''}`;
      } catch (e) {
        out.innerHTML = `<p class="error">${esc(e.message)}</p>`;
      }
    }
    Views._drawerRun = text => { drawer.classList.add('open'); input.value = text; run(text); };
  }

  // ---------------------------------------------------------------- global click handling

  function setupGlobalHandlers() {
    document.addEventListener('click', e => {
      const speak = e.target.closest('[data-speak]');
      if (speak) {
        e.preventDefault();
        if (speak.classList.contains('playing')) { Speech.stop(); return; }
        const playing = Speech.speak(speak.dataset.speak); // stops anything already playing
        speak.classList.add('playing');
        playing.then(() => speak.classList.remove('playing'));
        return;
      }
      const tr = e.target.closest('[data-translate]');
      if (tr) { e.preventDefault(); showPopup(tr.dataset.translate, tr.getBoundingClientRect()); return; }

      const word = e.target.closest('[data-word]');
      if (word && !window.getSelection().toString().trim()) {
        showPopup(word.dataset.word, word.getBoundingClientRect());
        return;
      }
      if (e.target.closest('[data-close-popup]')) { closePopup(); return; }
      const add = e.target.closest('[data-add-word]');
      if (add) { addMyWord(add.dataset.addWord, add.dataset.meaning); return; }
      const open = e.target.closest('[data-open-translator]');
      if (open) { e.preventDefault(); closePopup(); Views._drawerRun(open.dataset.openTranslator); return; }

      if (popup && !e.target.closest('.popup')) closePopup();
    });

    // Select any text (in lessons) to translate it.
    document.addEventListener('mouseup', e => {
      if (e.target.closest('input, textarea, .popup, #drawer')) return;
      setTimeout(() => {
        const sel = window.getSelection();
        const text = sel ? sel.toString().trim() : '';
        if (text.length >= 2 && text.length <= 600 && sel.rangeCount) {
          showPopup(text, sel.getRangeAt(0).getBoundingClientRect());
        }
      }, 10);
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') { closePopup(); Speech.stop(); }
    });

    document.addEventListener('speech:stop', () => $$('.speak.playing').forEach(b => b.classList.remove('playing')));
  }

  // ---------------------------------------------------------------- start

  async function start() {
    setupGlobalHandlers();
    setupDrawer();
    await loadContent();
    loadUserTexts();
    window.addEventListener('hashchange', route);
    route();
    if (!Speech.supported) UI.toast('This browser cannot read aloud. Try Chrome, Safari or Edge.', 'warn');
  }

  window.App = { start, loadUserTexts, addMyWord, showPopup, route };
  document.addEventListener('DOMContentLoaded', start);
})();
