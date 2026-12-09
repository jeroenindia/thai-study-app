/*
 * Thai text helpers: word segmentation, sentence splitting, normalisation for comparing answers.
 */
(function () {
  'use strict';

  const THAI_RE = /[฀-๿]/;
  const thaiDigits = '๐๑๒๓๔๕๖๗๘๙';

  const wordSegmenter = (typeof Intl !== 'undefined' && Intl.Segmenter)
    ? new Intl.Segmenter('th', { granularity: 'word' }) : null;
  const graphemeSegmenter = (typeof Intl !== 'undefined' && Intl.Segmenter)
    ? new Intl.Segmenter('th', { granularity: 'grapheme' }) : null;

  const Thai = {
    hasThai(text) { return THAI_RE.test(text || ''); },

    /** Split text into word tokens: [{ text, isWord }]. Falls back to whitespace splitting. */
    segmentWords(text) {
      if (!text) return [];
      if (wordSegmenter) {
        return Array.from(wordSegmenter.segment(text), s => ({ text: s.segment, isWord: !!s.isWordLike }));
      }
      return text.split(/(\s+)/).filter(Boolean).map(t => ({ text: t, isWord: !/^\s+$/.test(t) }));
    },

    /** Split into user-perceived characters (a consonant with its vowel/tone marks is one unit). */
    graphemes(text) {
      if (!text) return [];
      if (graphemeSegmenter) return Array.from(graphemeSegmenter.segment(text), s => s.segment);
      return Array.from(text);
    },

    /**
     * Thai has no full stops; sentences/phrases are separated by spaces.
     * Split a paragraph into speakable chunks (keeps chunks reasonably long).
     */
    splitSentences(text, minLength = 25) {
      const parts = (text || '').split(/(?<=[.!?…])\s+|\s{1,}(?=\S)/).filter(p => p.trim());
      const chunks = [];
      let current = '';
      for (const p of parts) {
        current = current ? current + ' ' + p : p;
        if (current.length >= minLength) { chunks.push(current.trim()); current = ''; }
      }
      if (current.trim()) {
        if (chunks.length && current.length < minLength / 2) chunks[chunks.length - 1] += ' ' + current.trim();
        else chunks.push(current.trim());
      }
      return chunks;
    },

    /** Convert Thai digits to Arabic digits. */
    arabicDigits(text) {
      return (text || '').replace(/[๐-๙]/g, d => String(thaiDigits.indexOf(d)));
    },

    /**
     * Normalise an answer for comparison: ignore spaces, quotes, final punctuation,
     * Thai vs Arabic digits, and the spacing around ๆ.
     */
    normalise(text) {
      return Thai.arabicDigits(text || '')
        .normalize('NFC')
        .replace(/[“”"‘’'.,!?;:()\-–—]/g, '')
        .replace(/\s+/g, '')
        .replace(/ํา/g, 'ำ') // nikhahit + sara aa typed separately → sara am
        .toLowerCase();
    },

    /** Lenient compare for English meanings: any of the comma-separated meanings counts. */
    englishMatches(answer, expected) {
      const a = (answer || '').toLowerCase().replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!a) return false;
      const options = (expected || '').toLowerCase().split(/[,;/]|\bor\b/).map(s =>
        s.replace(/\(.*?\)/g, '').replace(/^\s*(to|be|a|an|the)\s+/, '').replace(/[^a-z\s]/g, ' ').replace(/\s+/g, ' ').trim()
      ).filter(Boolean);
      const core = a.replace(/^(to|be|a|an|the)\s+/, '');
      return options.some(o => o === core || (core.length > 3 && (o.includes(core) || core.includes(o))));
    },

    escape(text) {
      return String(text == null ? '' : text)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
    }
  };

  window.Thai = Thai;
})();
