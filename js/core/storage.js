/*
 * Store — small wrapper around localStorage.
 * Everything the app remembers (settings, progress, spaced-repetition cards,
 * user texts, translation cache) goes through here, so it can be exported/imported.
 */
(function () {
  'use strict';

  const PREFIX = 'thaiStudy.';
  const KEYS = ['settings', 'progress', 'srs', 'userTexts', 'myVocab', 'translationCache', 'answers'];
  const memory = {}; // fallback when localStorage is unavailable

  function read(key, fallback) {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      return raw == null ? clone(fallback) : JSON.parse(raw);
    } catch (e) {
      return key in memory ? memory[key] : clone(fallback);
    }
  }

  function write(key, value) {
    memory[key] = value;
    try { localStorage.setItem(PREFIX + key, JSON.stringify(value)); } catch (e) { /* storage full or blocked */ }
  }

  function clone(v) { return v === undefined ? v : JSON.parse(JSON.stringify(v)); }

  const Store = {
    get: read,
    set: write,

    /** Read-modify-write helper: Store.update('progress', p => { p.x = 1; return p; }, {}) */
    update(key, fn, fallback) {
      const next = fn(read(key, fallback));
      write(key, next);
      return next;
    },

    /** Everything as one JSON object (for backup / moving to another browser). */
    exportAll() {
      const data = { app: 'thai-study-app', version: 1, exportedAt: new Date().toISOString() };
      for (const k of KEYS) if (k !== 'translationCache') data[k] = read(k, null);
      return data;
    },

    importAll(data) {
      if (!data || data.app !== 'thai-study-app') throw new Error('This file is not a Thai Study backup.');
      for (const k of KEYS) if (k in data && data[k] != null) write(k, data[k]);
    }
  };

  window.Store = Store;
})();
