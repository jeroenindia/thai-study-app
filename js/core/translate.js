/*
 * Translator — instant Thai ⇄ English translation.
 *
 * Providers (tried in order, first success wins):
 *   1. Google Translate web endpoint (free, no key; also returns romanisation)
 *   2. MyMemory (free, no key; ~5,000 characters/day)
 * Results are cached in localStorage so repeated lookups are instant and work offline.
 * The book glossary (vocabulary lists) is always checked locally as well.
 */
(function () {
  'use strict';

  const CACHE_KEY = 'translationCache';
  const CACHE_LIMIT = 1500;

  async function viaGoogle(text, from, to) {
    const url = 'https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&dt=rm'
      + '&sl=' + from + '&tl=' + to + '&q=' + encodeURIComponent(text);
    const res = await fetch(url);
    if (!res.ok) throw new Error('Google HTTP ' + res.status);
    const data = await res.json();
    const parts = data[0] || [];
    const translation = parts.filter(p => p[0]).map(p => p[0]).join('');
    // Romanisation of the source text sits in the last element: [null, null, null, "sà-wàt-dii"]
    const rom = parts.map(p => p[3]).filter(Boolean).join(' ');
    const romTarget = parts.map(p => p[2]).filter(Boolean).join(' ');
    return { text: translation, romanization: from === 'th' ? rom : romTarget, provider: 'Google' };
  }

  async function viaMyMemory(text, from, to) {
    const url = 'https://api.mymemory.translated.net/get?langpair=' + from + '|' + to + '&q=' + encodeURIComponent(text.slice(0, 480));
    const res = await fetch(url);
    if (!res.ok) throw new Error('MyMemory HTTP ' + res.status);
    const data = await res.json();
    if (!data.responseData || data.responseStatus !== 200) throw new Error(data.responseDetails || 'MyMemory error');
    return { text: data.responseData.translatedText, romanization: '', provider: 'MyMemory' };
  }

  const PROVIDERS = { google: viaGoogle, mymemory: viaMyMemory };

  const Translator = {
    /**
     * Translate text. Direction is detected automatically unless given.
     * @returns {Promise<{text, romanization, provider, from, to, cached?}>}
     */
    async translate(text, opts = {}) {
      const source = (text || '').trim();
      if (!source) return { text: '', romanization: '', provider: '', from: '', to: '' };
      const from = opts.from || (Thai.hasThai(source) ? 'th' : 'en');
      const to = opts.to || (from === 'th' ? 'en' : 'th');
      const key = from + '>' + to + ':' + source;

      const cache = Store.get(CACHE_KEY, {});
      if (cache[key]) return Object.assign({ cached: true, from, to }, cache[key]);

      const settings = Store.get('settings', {});
      const order = settings.provider === 'mymemory' ? ['mymemory', 'google'] : ['google', 'mymemory'];
      let lastError = null;
      for (const name of order) {
        try {
          const result = await PROVIDERS[name](source, from, to);
          if (result.text) {
            Store.update(CACHE_KEY, c => {
              c[key] = result;
              const keys = Object.keys(c);
              if (keys.length > CACHE_LIMIT) keys.slice(0, keys.length - CACHE_LIMIT).forEach(k => delete c[k]);
              return c;
            }, {});
            return Object.assign({ from, to }, result);
          }
        } catch (e) { lastError = e; }
      }
      throw new Error('Translation is unavailable (are you online?)' + (lastError ? ' — ' + lastError.message : ''));
    }
  };

  window.Translator = Translator;
})();
