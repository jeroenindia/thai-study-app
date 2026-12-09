/*
 * Practice tabs of a lesson:
 *   • Dictation  — hear a word or sentence, write it; the answer is compared with the book
 *   • Exercises  — the book's fill-in, word-order and matching exercises, checked with a diff
 *   • Colours    — swatch quiz for the colour terms of lesson 4
 */
(function () {
  'use strict';

  const Views = window.Views = window.Views || {};
  const { esc, $, $$ } = UI;

  // ================================================================== DICTATION

  const MODES = {
    listen: { label: 'Listen → write Thai', hint: 'Listen to the word and type it in Thai.' },
    meaning: { label: 'English → write Thai', hint: 'Type the Thai word for this meaning.' },
    english: { label: 'Thai → English meaning', hint: 'Type the English meaning (one meaning is enough).' },
    sentences: { label: 'Sentence dictation', hint: 'Listen to the sentence and type it exactly.' }
  };

  function sentencesOf(lesson) {
    const out = [];
    if (lesson.dialogue) lesson.dialogue.lines.forEach(l => { if (l.text.length > 6) out.push(l.text); });
    if (lesson.reading) lesson.reading.paragraphs.forEach(p => {
      if (typeof p === 'string') Thai.splitSentences(p, 30).forEach(s => out.push(s));
    });
    (lesson.patterns || []).forEach(p => p.examples.forEach(e => out.push(e)));
    return out.filter(s => s.length <= 140);
  }

  Views.practice = {};

  Views.practice.renderDictation = function ({ lesson, body, bookId, lessonId }) {
    const vocab = lesson.vocab.map(v => Object.assign({ bookId, lessonId }, v));
    const sentences = sentencesOf(lesson);
    const settings = Store.get('settings', {});
    const defaultMode = vocab.length ? (settings.dictationMode || 'listen') : 'sentences';

    body.innerHTML = `
      <div class="card setup">
        <h2>Dictation test</h2>
        <div class="mode-pick">
          ${Object.entries(MODES).map(([id, m]) => {
            const disabled = id === 'sentences' ? !sentences.length : !vocab.length;
            return `<label class="mode ${disabled ? 'disabled' : ''}"><input type="radio" name="mode" value="${id}" ${id === defaultMode ? 'checked' : ''} ${disabled ? 'disabled' : ''}>
              <span><strong>${m.label}</strong><small>${m.hint}</small></span></label>`;
          }).join('')}
        </div>
        <div class="row">
          <label>Questions <select id="count"><option>10</option><option>20</option><option value="999">All</option></select></label>
          <button class="btn primary" id="start">Start</button>
        </div>
      </div>
      <div id="quiz"></div>`;

    $('#start', body).addEventListener('click', () => {
      const mode = $('input[name=mode]:checked', body).value;
      Store.update('settings', s => { s.dictationMode = mode; return s; }, {});
      const count = Number($('#count', body).value);
      const pool = mode === 'sentences' ? sentences.map(s => ({ th: s, en: '' })) : vocab;
      runQuiz({ mode, items: UI.shuffle(pool).slice(0, count), area: $('#quiz', body), bookId, lessonId, srs: mode !== 'sentences' });
      $('.setup', body).classList.add('collapsed');
    });
  };

  /**
   * Run a dictation quiz. Shared with the Review page.
   * @param {{mode, items, area, bookId?, lessonId?, srs?:boolean, onFinish?:Function}} cfg
   */
  function runQuiz(cfg) {
    const { mode, area } = cfg;
    const items = cfg.items.slice();
    const results = [];
    let i = 0;

    const ask = () => {
      if (i >= items.length) return finish();
      const it = items[i];
      const prompt = mode === 'meaning'
        ? `<p class="prompt">${esc(it.en)}${it.pos ? ` <span class="muted">(${esc(it.pos)})</span>` : ''}</p>`
        : mode === 'english'
          ? `<p class="prompt th">${esc(it.th)} ${UI.speakBtn(it.th)}</p>`
          : `<p class="prompt"><button class="btn primary big-play" id="replay">${UI.icon('play')} Play again</button>
             <button class="btn small ghost" id="slow">Slowly</button></p>`;
      area.innerHTML = `
        <div class="card quiz-card">
          <div class="quiz-top"><span class="muted">${i + 1} / ${items.length}</span>
            <span class="muted">${MODES[mode].hint}</span>
            <button class="btn small ghost" id="quit">End test</button></div>
          ${prompt}
          <form id="answer-form" autocomplete="off">
            <input id="answer" class="${mode === 'english' ? '' : 'th'}" type="text" lang="${mode === 'english' ? 'en' : 'th'}"
              placeholder="${mode === 'english' ? 'English meaning' : 'พิมพ์ภาษาไทย'}" autofocus>
            <button class="btn primary" type="submit">Check</button>
            <button class="btn ghost" type="button" id="skip">I don’t know</button>
          </form>
          <div id="feedback"></div>
        </div>`;
      const input = $('#answer', area);
      input.focus();
      if (mode === 'listen' || mode === 'sentences') {
        const play = rate => Speech.speak(it.th, rate ? { rate } : {});
        setTimeout(() => play(), 250);
        $('#replay', area).addEventListener('click', () => { play(); input.focus(); });
        $('#slow', area).addEventListener('click', () => { play(0.6); input.focus(); });
      }
      $('#quit', area).addEventListener('click', finish);
      $('#skip', area).addEventListener('click', () => check(''));
      $('#answer-form', area).addEventListener('submit', e => { e.preventDefault(); check(input.value); });
    };

    const check = answer => {
      const it = items[i];
      let correct, html;
      if (mode === 'english') {
        correct = Thai.englishMatches(answer, it.en);
        html = `<p class="${correct ? 'ok' : 'bad'}">${correct ? '✓ Correct' : '✗ Not quite'} — <strong>${esc(it.en)}</strong></p>`;
      } else {
        const d = Diff.compare(answer, it.th);
        correct = d.exact || Thai.normalise(answer) === Thai.normalise(it.th);
        html = Diff.render(d) + (mode !== 'sentences' ? `<p class="muted">${esc(it.en)}</p>` : '');
        results.push({ it, answer, score: d.score });
      }
      if (mode === 'english') results.push({ it, answer, score: correct ? 1 : 0 });
      results[results.length - 1].correct = correct;

      const fb = $('#feedback', area);
      $('#answer-form', area).querySelectorAll('input, button').forEach(el => { el.disabled = true; });
      fb.innerHTML = `${html}
        <div class="row">
          ${!correct && mode === 'english' ? '<button class="btn small ghost" id="override">I was right</button>' : ''}
          ${UI.speakBtn(it.th)}
          <button class="btn primary" id="next">Next ›</button>
        </div>`;
      if (cfg.srs) SRS.grade(it, correct ? 4 : 0);
      const ov = $('#override', area);
      if (ov) ov.addEventListener('click', () => {
        results[results.length - 1].correct = true;
        if (cfg.srs) SRS.grade(it, 3);
        ov.replaceWith(Object.assign(document.createElement('span'), { className: 'ok', textContent: 'Counted as correct' }));
      });
      const next = $('#next', area);
      next.focus();
      next.addEventListener('click', () => { i++; ask(); });
      if (!correct && mode !== 'english') Speech.speak(it.th);
    };

    const finish = () => {
      Speech.stop();
      const done = results.length;
      const right = results.filter(r => r.correct).length;
      const pct = done ? Math.round(right / done * 100) : 0;
      if (cfg.bookId && done) UI.track(cfg.bookId, cfg.lessonId, 'dictationBest', pct);
      const wrong = results.filter(r => !r.correct);
      area.innerHTML = `
        <div class="card result">
          <h2>${right} / ${done} correct <span class="muted">(${pct}%)</span></h2>
          ${wrong.length ? `<h3>To practise</h3><ul class="mistakes">
            ${wrong.map(r => `<li><span class="th">${esc(r.it.th)}</span> ${UI.speakBtn(r.it.th)} <span class="muted">${esc(r.it.en || '')}</span>
              ${r.answer ? `<span class="tiny">you wrote: <span class="th">${esc(r.answer)}</span></span>` : ''}</li>`).join('')}
          </ul>` : '<p>Perfect — well done!</p>'}
          <div class="row">
            ${wrong.length ? '<button class="btn primary" id="retry">Retry mistakes</button>' : ''}
            <button class="btn" id="again">New test</button>
          </div>
        </div>`;
      const retry = $('#retry', area);
      if (retry) retry.addEventListener('click', () => runQuiz(Object.assign({}, cfg, { items: wrong.map(r => r.it) })));
      $('#again', area).addEventListener('click', () => {
        if (cfg.onFinish) cfg.onFinish(); else App.route();
      });
    };

    ask();
  }
  Views.practice.runQuiz = runQuiz;

  // ================================================================== EXERCISES

  Views.practice.renderExercises = function ({ lesson, body, bookId, lessonId }) {
    body.innerHTML = `
      <p class="intro muted">Do the book’s exercises here. <strong>Check</strong> compares each answer with the book and highlights the differences:
        <mark class="d-extra">red</mark> = you wrote this but the book doesn’t have it, <mark class="d-missing">green</mark> = the book has this but you missed it.
        Word-order answers can have more than one correct order — use “Mine is also correct” if yours is fine.</p>
      ${lesson.exercises.map((ex, ei) => `
        <article class="card exercise" data-ex="${ei}">
          <div class="card-head"><h2>${esc(ex.title || 'Exercise')}</h2>
            <div class="row"><button class="btn small" data-reset>Clear</button><button class="btn small primary" data-check-all>Check all</button></div></div>
          <p class="th instructions">${esc(ex.instructions || '')}</p>
          ${renderExercise(ex, ei, bookId, lessonId)}
          <p class="ex-score"></p>
        </article>`).join('')}`;

    bindExercises(body, lesson, bookId, lessonId);
  };

  function renderExercise(ex, ei, bookId, lessonId) {
    const saved = Store.get('answers', {});
    const key = (ii, k) => `${bookId}/${lessonId}/ex${ei}/${ii}/${k}`;
    if (ex.type === 'fill') {
      return `<div class="bank">${ex.bank.map(w => `<button class="chip th" data-bank="${esc(w)}">${esc(w)}</button>`).join('')}</div>
        <ol class="items">
          ${ex.items.map((it, ii) => {
            let k = 0;
            const parts = it.text.split('___');
            const html = parts.map((part, pi) => esc(part) + (pi < parts.length - 1
              ? `<input class="blank th" data-key="${esc(key(ii, k))}" data-answer="${esc(it.answers[k++])}" value="${esc(saved[key(ii, k - 1)] || '')}" size="${Math.max(6, it.answers[k - 1].length + 2)}">`
              : '')).join('');
            return `<li class="item" data-item="${ii}"><p class="th">${html} <button class="icon-btn" data-check-item title="Check this sentence">${UI.icon('check')}</button></p><div class="item-result"></div></li>`;
          }).join('')}
        </ol>`;
    }
    if (ex.type === 'order') {
      return `<ol class="items">
        ${ex.items.map((it, ii) => `
          <li class="item order" data-item="${ii}">
            <div class="chips">${it.words.map((w, wi) => `<button class="chip th" data-word-chip="${wi}">${esc(w)}</button>`).join('')}</div>
            <div class="row">
              <input class="th order-answer" data-key="${esc(key(ii, 0))}" data-answer="${esc(it.answer)}" value="${esc(saved[key(ii, 0)] || '')}" placeholder="Tap the words in order, or type">
              <button class="icon-btn" data-undo title="Remove last word">⌫</button>
              <button class="icon-btn" data-check-item title="Check">${UI.icon('check')}</button>
            </div>
            <div class="item-result"></div>
          </li>`).join('')}
      </ol>`;
    }
    if (ex.type === 'match') {
      const options = UI.shuffle(ex.pairs.map(p => p.right));
      return `<ol class="items match">
        ${ex.pairs.map((p, ii) => `
          <li class="item" data-item="${ii}">
            <span class="th">${esc(p.left)}</span>
            <select class="th" data-key="${esc(key(ii, 0))}" data-answer="${esc(p.right)}">
              <option value="">— choose —</option>
              ${options.map(o => `<option ${saved[key(ii, 0)] === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}
            </select>
            <span class="item-result inline"></span>
          </li>`).join('')}
      </ol>`;
    }
    return '<p class="muted">Unknown exercise type.</p>';
  }

  function bindExercises(body, lesson, bookId, lessonId) {
    let lastBlank = null;

    body.addEventListener('focusin', e => { if (e.target.matches('input.blank')) lastBlank = e.target; });

    body.addEventListener('input', e => {
      const f = e.target.closest('[data-key]');
      if (f) Store.update('answers', a => { a[f.dataset.key] = f.value; return a; }, {});
    });
    body.addEventListener('change', e => {
      const f = e.target.closest('select[data-key]');
      if (f) Store.update('answers', a => { a[f.dataset.key] = f.value; return a; }, {});
    });

    body.addEventListener('click', e => {
      const card = e.target.closest('.exercise');
      if (!card) return;
      const ex = lesson.exercises[Number(card.dataset.ex)];

      // word bank → fill the focused (or first empty) blank
      const bank = e.target.closest('[data-bank]');
      if (bank) {
        const target = (lastBlank && card.contains(lastBlank)) ? lastBlank : $$('input.blank', card).find(i => !i.value);
        if (target) {
          target.value = bank.dataset.bank;
          target.dispatchEvent(new Event('input', { bubbles: true }));
          const next = $$('input.blank', card).find(i => !i.value);
          if (next) next.focus();
        }
        return;
      }
      // word-order chips
      const chip = e.target.closest('[data-word-chip]');
      if (chip) {
        const input = $('.order-answer', chip.closest('.item'));
        input.value = (input.value + chip.textContent).trim();
        chip.disabled = true;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      if (e.target.closest('[data-undo]')) {
        const item = e.target.closest('.item');
        const used = $$('[data-word-chip]:disabled', item);
        const input = $('.order-answer', item);
        const last = used.reverse().find(c => input.value.endsWith(c.textContent));
        if (last) { input.value = input.value.slice(0, -last.textContent.length); last.disabled = false; }
        else { input.value = ''; $$('[data-word-chip]', item).forEach(c => { c.disabled = false; }); }
        input.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      const one = e.target.closest('[data-check-item]');
      if (one) { checkItem(one.closest('.item'), ex); return; }
      if (e.target.closest('[data-check-all]')) {
        const items = $$('.item', card);
        const right = items.filter(it => checkItem(it, ex)).length;
        const pct = Math.round(right / items.length * 100);
        $('.ex-score', card).innerHTML = `<strong>${right} / ${items.length}</strong> correct (${pct}%)`;
        recordScore(body, lesson, bookId, lessonId);
        return;
      }
      if (e.target.closest('[data-reset]')) {
        $$('[data-key]', card).forEach(f => { f.value = ''; f.dispatchEvent(new Event('input', { bubbles: true })); });
        $$('.item-result', card).forEach(r => { r.innerHTML = ''; });
        $$('.item', card).forEach(r => r.classList.remove('right', 'wrong'));
        $$('[data-word-chip]', card).forEach(c => { c.disabled = false; });
        $('.ex-score', card).textContent = '';
        return;
      }
      const accept = e.target.closest('[data-accept]');
      if (accept) {
        const item = accept.closest('.item');
        item.classList.remove('wrong'); item.classList.add('right');
        item.dataset.accepted = '1';
        accept.replaceWith(Object.assign(document.createElement('span'), { className: 'ok', textContent: '✓ Accepted' }));
      }
    });
  }

  /** Check one exercise item; returns true when correct. */
  function checkItem(item, ex) {
    const fields = $$('[data-key]', item);
    const out = $('.item-result', item);
    let allRight = true;
    const diffs = [];
    for (const f of fields) {
      const expected = f.dataset.answer;
      const ok = Thai.normalise(f.value) === Thai.normalise(expected);
      f.classList.toggle('right', ok);
      f.classList.toggle('wrong', !ok);
      if (!ok) { allRight = false; if (ex.type !== 'match') diffs.push(Diff.compare(f.value, expected)); }
    }
    if (item.dataset.accepted) allRight = true;
    item.classList.toggle('right', allRight);
    item.classList.toggle('wrong', !allRight);
    if (ex.type === 'match') {
      out.innerHTML = allRight ? '✓' : `✗ <span class="th">${esc(fields[0].dataset.answer)}</span>`;
    } else if (allRight) {
      const full = ex.type === 'order' ? fields[0].dataset.answer : fillSentence(item, ex);
      out.innerHTML = `<span class="ok">✓ Correct</span> ${UI.speakBtn(full)}`;
    } else {
      out.innerHTML = diffs.map(Diff.render).join('') + (ex.type === 'order'
        ? `<div class="row"><button class="btn small ghost" data-accept>Mine is also correct</button>${UI.speakBtn(fields[0].dataset.answer)}</div>` : '');
    }
    return allRight;
  }

  function fillSentence(item, ex) {
    const it = ex.items[Number(item.dataset.item)];
    let k = 0;
    return it.text.replace(/___/g, () => it.answers[k++]);
  }

  function recordScore(body, lesson, bookId, lessonId) {
    const items = $$('.item', body);
    const right = items.filter(i => i.classList.contains('right')).length;
    UI.track(bookId, lessonId, 'exercisesBest', Math.round(right / items.length * 100));
  }

  // ================================================================== COLOURS (lesson 4)

  Views.practice.renderColours = function ({ lesson, body }) {
    const terms = lesson.colorTerms;
    body.innerHTML = `
      <p class="intro muted">Thai colour names compare colours to familiar things. Swatches are approximate. Tap a swatch to hear its name, then try the quiz.</p>
      <div class="swatches">
        ${terms.map(t => `<button class="swatch" data-speak="${esc(t.th)}" style="--c:${esc(t.hex)}">
          <span class="sw"></span><span class="th">${esc(t.th)}</span><span class="muted tiny">${esc(t.en)}</span></button>`).join('')}
      </div>
      <div class="row"><button class="btn primary" id="colour-quiz">Start colour quiz</button></div>
      <div id="cq"></div>`;

    $('#colour-quiz', body).addEventListener('click', () => {
      const deck = UI.shuffle(terms);
      let i = 0, score = 0;
      const area = $('#cq', body);
      const ask = () => {
        if (i >= deck.length) { area.innerHTML = `<div class="card result"><h2>${score} / ${deck.length}</h2></div>`; return; }
        const t = deck[i];
        const options = UI.shuffle([t].concat(UI.shuffle(terms.filter(x => x !== t)).slice(0, 3)));
        area.innerHTML = `<div class="card quiz-card center">
          <p class="muted">${i + 1} / ${deck.length} — what is this colour called?</p>
          <div class="big-swatch" style="--c:${esc(t.hex)}"></div>
          <div class="options">${options.map(o => `<button class="btn th" data-opt="${esc(o.th)}">${esc(o.th)}</button>`).join('')}</div>
          <p id="cq-fb"></p></div>`;
        area.onclick = e => {
          const b = e.target.closest('[data-opt]');
          if (!b || area.dataset.locked) return;
          area.dataset.locked = '1';
          const ok = b.dataset.opt === t.th;
          if (ok) score++;
          b.classList.add(ok ? 'ok' : 'bad');
          $('#cq-fb', area).innerHTML = `${ok ? '✓' : '✗'} <span class="th">${esc(t.th)}</span> — ${esc(t.en)}`;
          Speech.speak(t.th);
          setTimeout(() => { delete area.dataset.locked; i++; ask(); }, 1600);
        };
      };
      ask();
    });
  };
})();
