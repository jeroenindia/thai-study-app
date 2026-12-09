/*
 * UI helpers shared by all views: escaping, toasts, dialogs, small reusable widgets.
 */
(function () {
  'use strict';

  const esc = s => Thai.escape(s);

  const UI = {
    esc,

    /** Shorthand for document.querySelector inside an optional root. */
    $(sel, root = document) { return root.querySelector(sel); },
    $$(sel, root = document) { return Array.from(root.querySelectorAll(sel)); },

    /** A small round "play" button that reads `text` aloud when clicked. */
    speakBtn(text, label = 'Listen') {
      return `<button class="icon-btn speak" data-speak="${esc(text)}" title="${esc(label)}" aria-label="${esc(label)}">${UI.icon('play')}</button>`;
    },

    /** A small button that opens the translation popup for `text`. */
    translateBtn(text) {
      return `<button class="icon-btn" data-translate="${esc(text)}" title="Translate" aria-label="Translate">${UI.icon('translate')}</button>`;
    },

    /**
     * Wrap Thai text so each word can be tapped for a quick lookup.
     * Words found in the book glossary get a subtle underline.
     */
    tappable(text) {
      return Thai.segmentWords(text).map(t => {
        if (!t.isWord || !Thai.hasThai(t.text)) return esc(t.text);
        const known = ThaiLibrary.lookup(t.text) ? ' known' : '';
        return `<span class="w${known}" data-word="${esc(t.text)}">${esc(t.text)}</span>`;
      }).join('');
    },

    icon(name) {
      const paths = {
        play: '<path d="M8 5v14l11-7z"/>',
        stop: '<rect x="6" y="6" width="12" height="12" rx="1"/>',
        translate: '<path d="M12.9 15.1 10.3 12.6l.1-.1A17.5 17.5 0 0 0 14 6.3h3V4.3h-7V2.3H8v2H1v2h11.2A15.7 15.7 0 0 1 9 11.6 15.6 15.6 0 0 1 6.7 8.3h-2a17.6 17.6 0 0 0 3 4.4L2.6 17.7 4 19.1l5-5 3.1 3.1.8-2.1zM18.5 10h-2L12 22h2l1.1-3h4.8l1.1 3h2l-4.5-12zm-2.6 7 1.6-4.3 1.6 4.3h-3.2z"/>',
        mic: '<path d="M12 14a3 3 0 0 0 3-3V5a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.9V21h2v-3.1A7 7 0 0 0 19 11h-2z"/>',
        check: '<path d="M9 16.2 4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z"/>',
        close: '<path d="M19 6.4 17.6 5 12 10.6 6.4 5 5 6.4 10.6 12 5 17.6 6.4 19 12 13.4 17.6 19 19 17.6 13.4 12z"/>',
        plus: '<path d="M19 13h-6v6h-2v-6H5v-2h6V5h2v6h6z"/>',
        eye: '<path d="M12 5C7 5 2.7 8.1 1 12.5 2.7 16.9 7 20 12 20s9.3-3.1 11-7.5C21.3 8.1 17 5 12 5zm0 12.5a5 5 0 1 1 0-10 5 5 0 0 1 0 10zm0-8a3 3 0 1 0 0 6 3 3 0 0 0 0-6z"/>'
      };
      return `<svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">${paths[name] || ''}</svg>`;
    },

    toast(message, kind = 'info') {
      const box = document.getElementById('toasts');
      const el = document.createElement('div');
      el.className = 'toast ' + kind;
      el.textContent = message;
      box.appendChild(el);
      setTimeout(() => el.classList.add('show'), 10);
      setTimeout(() => { el.classList.remove('show'); setTimeout(() => el.remove(), 300); }, 3200);
    },

    /** Simple modal dialog. Returns the dialog element; call .close() to dismiss. */
    modal(title, bodyHtml, { wide = false } = {}) {
      const dlg = document.createElement('dialog');
      dlg.className = 'modal' + (wide ? ' wide' : '');
      dlg.innerHTML = `<div class="modal-head"><h2>${esc(title)}</h2>
        <button class="icon-btn" data-close aria-label="Close">${UI.icon('close')}</button></div>
        <div class="modal-body">${bodyHtml}</div>`;
      document.body.appendChild(dlg);
      dlg.addEventListener('click', e => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
      dlg.addEventListener('close', () => dlg.remove());
      if (dlg.showModal) dlg.showModal(); else dlg.setAttribute('open', '');
      return dlg;
    },

    shuffle(list) {
      const a = list.slice();
      for (let i = a.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [a[i], a[j]] = [a[j], a[i]];
      }
      return a;
    },

    /** Record lesson activity for the progress overview. */
    track(bookId, lessonId, field, value) {
      Store.update('progress', p => {
        const k = bookId + '/' + lessonId;
        p[k] = p[k] || {};
        if (typeof value === 'number' && field.endsWith('Best')) p[k][field] = Math.max(p[k][field] || 0, value);
        else p[k][field] = value;
        p[k].lastVisit = Date.now();
        return p;
      }, {});
    }
  };

  window.UI = UI;
})();
