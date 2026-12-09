/*
 * Diff — character-level comparison between the learner's answer and the expected text.
 *
 * Works on Thai graphemes (consonant + vowel/tone marks as one unit) so a wrong tone
 * mark highlights the whole syllable cluster rather than an invisible combining mark.
 * Uses a classic longest-common-subsequence table (texts here are short).
 */
(function () {
  'use strict';

  /**
   * @returns {{ops: Array<{type:'same'|'missing'|'extra', text:string}>, score:number, exact:boolean}}
   *   missing = in the expected text but not in the answer
   *   extra   = typed by the learner but not expected
   */
  function compare(answer, expected, options = {}) {
    const ignoreSpaces = options.ignoreSpaces !== false;
    const prep = s => {
      let t = Thai.arabicDigits((s || '').normalize('NFC')).replace(/ํา/g, 'ำ');
      if (ignoreSpaces) t = t.replace(/\s+/g, '');
      return t;
    };
    const a = Thai.graphemes(prep(answer));
    const b = Thai.graphemes(prep(expected));

    // LCS table
    const rows = a.length + 1, cols = b.length + 1;
    const table = Array.from({ length: rows }, () => new Uint16Array(cols));
    for (let i = a.length - 1; i >= 0; i--) {
      for (let j = b.length - 1; j >= 0; j--) {
        table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
      }
    }

    // Walk the table to produce operations
    const ops = [];
    const push = (type, ch) => {
      const last = ops[ops.length - 1];
      if (last && last.type === type) last.text += ch; else ops.push({ type, text: ch });
    };
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
      if (a[i] === b[j]) { push('same', a[i]); i++; j++; }
      else if (table[i + 1][j] >= table[i][j + 1]) { push('extra', a[i]); i++; }
      else { push('missing', b[j]); j++; }
    }
    while (i < a.length) push('extra', a[i++]);
    while (j < b.length) push('missing', b[j++]);

    const common = table[0][0];
    const score = b.length === 0 ? (a.length === 0 ? 1 : 0) : (2 * common) / (a.length + b.length);
    return { ops, score, exact: a.join('') === b.join('') };
  }

  /** Render a comparison as HTML: two lines, "your answer" and "correct". */
  function render(result) {
    const esc = Thai.escape;
    const yours = result.ops.filter(o => o.type !== 'missing')
      .map(o => o.type === 'same' ? esc(o.text) : `<mark class="d-extra" title="not expected">${esc(o.text)}</mark>`).join('');
    const correct = result.ops.filter(o => o.type !== 'extra')
      .map(o => o.type === 'same' ? esc(o.text) : `<mark class="d-missing" title="missing in your answer">${esc(o.text)}</mark>`).join('');
    const pct = Math.round(result.score * 100);
    return `<div class="diff">
      <div class="diff-row"><span class="diff-label">You</span><span class="diff-text th">${yours || '<em class="muted">(empty)</em>'}</span></div>
      <div class="diff-row"><span class="diff-label">Book</span><span class="diff-text th">${correct}</span></div>
      <div class="diff-score ${result.exact ? 'ok' : pct >= 80 ? 'close' : 'bad'}">${result.exact ? 'Exact match' : pct + '% similar'}</div>
    </div>`;
  }

  window.Diff = { compare, render };
})();
