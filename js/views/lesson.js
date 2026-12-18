/*
 * Lesson view — the tabbed page for one lesson:
 *   Read & listen · Vocabulary · Dictation · Exercises · Patterns · Questions (· Colours)
 * Dictation, exercises and the colour quiz live in practice.js.
 */
(function () {
  'use strict';

  const Views = window.Views = window.Views || {};
  const { esc, $, $$ } = UI;

  const TABS = [
    { id: 'read', label: 'Read & listen', show: l => l.dialogue || l.reading },
    { id: 'vocab', label: 'Vocabulary', show: l => l.vocab.length || (l.compounds || []).length },
    { id: 'dictation', label: 'Dictation', show: () => true },
    { id: 'exercises', label: 'Exercises', show: l => l.exercises.length },
    { id: 'patterns', label: 'Patterns', show: l => l.patterns.length },
    { id: 'questions', label: 'Questions', show: l => l.questions.length },
    { id: 'colours', label: 'Colours', show: l => (l.colorTerms || []).length }
  ];

  Views.lesson = {
    render(bookId, lessonId, tab) {
      const book = ThaiLibrary.getBook(bookId);
      const lesson = ThaiLibrary.getLesson(bookId, lessonId);
      if (!book || !lesson) { location.hash = '#/'; return; }
      UI.track(bookId, lessonId, 'lastTab', tab);

      const tabs = TABS.filter(t => t.show(lesson));
      if (!tabs.some(t => t.id === tab)) tab = tabs[0].id;
      const i = book.lessons.indexOf(lesson);
      const prev = book.lessons[i - 1], next = book.lessons[i + 1];
      const base = `#/lesson/${esc(bookId)}/${esc(lessonId)}`;

      $('#main').innerHTML = `
        <nav class="crumbs"><a href="#/">Library</a> › <a href="#/book/${esc(bookId)}">${esc(book.title)}</a> › ${book.userBook ? esc(lesson.title) : 'Lesson ' + lesson.number}</nav>
        <header class="lesson-head" style="--book:${esc(book.color || '#5b2a86')}">
          <div>
            <p class="eyebrow">${book.id === ThaiLibrary.USER_BOOK_ID ? 'My text' : book.userBook ? 'Part ' + lesson.number : 'Lesson ' + lesson.number}${lesson.pages ? ` · PDF p. ${lesson.pages[0]}${lesson.pages[1] !== lesson.pages[0] ? '–' + lesson.pages[1] : ''}` : ''}</p>
            <h1 class="th">${esc(lesson.title)} ${UI.speakBtn(lesson.title)}</h1>
            <p class="muted">${esc(lesson.titleEn || '')}</p>
          </div>
          <div class="lesson-nav">
            ${prev ? `<a class="btn small ghost" href="#/lesson/${esc(bookId)}/${esc(prev.id)}/${tab}">‹ Previous</a>` : ''}
            ${next ? `<a class="btn small ghost" href="#/lesson/${esc(bookId)}/${esc(next.id)}/${tab}">Next ›</a>` : ''}
            ${book.userBook ? `<a class="btn small ghost" href="#/add/${esc(lesson.id)}">Edit</a>` : ''}
          </div>
        </header>
        <div class="tabs" role="tablist">
          ${tabs.map(t => `<a role="tab" class="tab ${t.id === tab ? 'active' : ''}" href="${base}/${t.id}">${t.label}</a>`).join('')}
        </div>
        <section id="tab-body" class="tab-body"></section>`;

      const body = $('#tab-body');
      const ctx = { book, lesson, bookId, lessonId, body };
      const renderers = {
        read: renderRead, vocab: renderVocab, patterns: renderPatterns, questions: renderQuestions,
        dictation: Views.practice.renderDictation, exercises: Views.practice.renderExercises,
        colours: Views.practice.renderColours
      };
      renderers[tab](ctx);
    }
  };

  // ------------------------------------------------------------------ Read & listen

  // Buttons of the currently shown reader, reset whenever speech stops.
  let readControls = null;
  document.addEventListener('speech:stop', () => {
    if (!readControls) return;
    const { playD, playR, body } = readControls;
    if (playD) playD.innerHTML = UI.icon('play') + ' Play dialogue';
    if (playR) playR.innerHTML = UI.icon('play') + ' Read aloud';
    $$('.current', body).forEach(el => el.classList.remove('current'));
  });

  function renderRead({ lesson, body, bookId, lessonId }) {
    const speakers = lesson.dialogue ? [...new Set(lesson.dialogue.lines.map(l => l.speaker))] : [];
    body.innerHTML = `
      <div class="toolbar sticky">
        <label>Speed <input type="range" id="rate" min="0.5" max="1.3" step="0.05" value="${Store.get('settings', {}).rate || 0.9}"> <span id="rate-val"></span></label>
        <label class="check"><input type="checkbox" id="hide-thai"> Hide Thai (listening practice)</label>
        <label class="check"><input type="checkbox" id="show-en"> Show translation</label>
        <span class="muted tiny">Tip: tap any word, or select a phrase, to translate it.</span>
      </div>

      ${lesson.dialogue ? `
      <article class="card">
        <div class="card-head"><h2>${esc(lesson.dialogue.title || 'บทสนทนา')} <span class="muted">Dialogue</span></h2>
          <div class="row">
            ${speakers.length > 1 ? `<label class="tiny">Practise as <select id="role"><option value="">— listen only —</option>${speakers.map(s => `<option>${esc(s)}</option>`).join('')}</select></label>` : ''}
            <button class="btn small primary" id="play-dialogue">${UI.icon('play')} Play dialogue</button>
          </div>
        </div>
        <ol class="dialogue">
          ${lesson.dialogue.lines.map((line, i) => `
            <li class="line" data-i="${i}" data-speaker="${esc(line.speaker)}">
              <span class="speaker th">${esc(line.speaker)}</span>
              <span class="line-text th">${UI.tappable(line.text)}</span>
              <span class="line-tools">${UI.speakBtn(line.text)}${shadowBtn(line.text)}</span>
              <span class="line-en muted" hidden></span>
            </li>`).join('')}
        </ol>
      </article>` : ''}

      ${lesson.reading ? `
      <article class="card">
        <div class="card-head"><h2>${esc(lesson.reading.title || 'บทอ่าน')} <span class="muted">Reading</span></h2>
          <button class="btn small primary" id="play-reading">${UI.icon('play')} Read aloud</button></div>
        ${lesson.reading.source ? `<p class="source muted">${esc(lesson.reading.source)}</p>` : ''}
        <div class="reading">
          ${lesson.reading.paragraphs.map((p, i) => typeof p === 'object'
            ? `<h3 class="th story-head">${esc(p.heading)} ${UI.speakBtn(p.heading)}</h3>`
            : `<div class="para" data-p="${i}">
                <p class="th">${Thai.splitSentences(p, 60).map(s => `<span class="sent">${UI.tappable(s)}</span>`).join(' ')}</p>
                <div class="para-tools">${UI.speakBtn(p, 'Read paragraph')}${UI.translateBtn(p)}</div>
                <p class="para-en muted" hidden></p>
              </div>`).join('')}
        </div>
      </article>` : ''}
      <div id="shadow-result"></div>`;

    // speed
    const rate = $('#rate', body);
    const showRate = () => { $('#rate-val', body).textContent = Number(rate.value).toFixed(2) + '×'; };
    showRate();
    rate.addEventListener('input', () => { Store.update('settings', s => { s.rate = Number(rate.value); return s; }, {}); showRate(); });

    $('#hide-thai', body).addEventListener('change', e => body.classList.toggle('hide-thai', e.target.checked));
    $('#show-en', body).addEventListener('change', e => toggleTranslations(body, e.target.checked));

    // dialogue playback (optionally leaving gaps for the learner's role)
    const playD = $('#play-dialogue', body);
    if (playD) playD.addEventListener('click', () => {
      if (Speech.isSpeaking) { Speech.stop(); return; }
      const role = $('#role', body) ? $('#role', body).value : '';
      const lines = $$('.line', body);
      const voices = Speech.voicesFor('th');
      const speakerList = speakers;
      const chunks = lesson.dialogue.lines.map(l => {
        const idx = speakerList.indexOf(l.speaker);
        const opts = { pitch: voices.length > 1 ? 1 : (idx % 2 ? 0.85 : 1.1) };
        if (voices.length > 1) opts.voice = voices[idx % voices.length];
        // Learner's role: leave a silence long enough to say the line.
        if (l.speaker === role) return { text: l.text, waitMs: Math.max(1800, l.text.length * 120) };
        return { text: l.text, opts };
      });
      const playing = Speech.speakQueue(chunks, {
        pauseMs: 250,
        onChunk: async (i) => {
          lines.forEach(el => el.classList.toggle('current', Number(el.dataset.i) === i));
          lines[i].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        },
        onDone: () => { lines.forEach(el => el.classList.remove('current')); }
      });
      playD.innerHTML = UI.icon('stop') + ' Stop'; // after speakQueue(), which first resets the buttons
      playing.then(() => { playD.innerHTML = UI.icon('play') + ' Play dialogue'; });
      // In role mode: when it is the learner's turn, wait long enough to say the line.
      if (role) UI.toast('Your lines are skipped — say them aloud in the pause (tap 🎤 on a line to check pronunciation).');
    });

    // reading playback with sentence highlighting
    const playR = $('#play-reading', body);
    if (playR) playR.addEventListener('click', () => {
      if (Speech.isSpeaking) { Speech.stop(); return; }
      const sents = $$('.reading .sent', body);
      const playing = Speech.speakQueue(sents.map(s => s.textContent), {
        onChunk: i => {
          sents.forEach((s, j) => s.classList.toggle('current', i === j));
          sents[i].scrollIntoView({ block: 'center', behavior: 'smooth' });
        },
        onDone: () => sents.forEach(s => s.classList.remove('current'))
      });
      playR.innerHTML = UI.icon('stop') + ' Stop';
      playing.then(() => { playR.innerHTML = UI.icon('play') + ' Read aloud'; });
    });
    readControls = { playD, playR, body };
    bindShadowing(body);
  }

  async function toggleTranslations(body, show) {
    const targets = $$('.line-en, .para-en', body);
    targets.forEach(t => { t.hidden = !show; });
    if (!show) return;
    for (const t of targets) {
      if (t.dataset.done) continue;
      const src = t.classList.contains('line-en')
        ? t.parentElement.querySelector('.line-text').textContent
        : t.parentElement.querySelector('p.th').textContent;
      t.textContent = '…';
      try { t.textContent = (await Translator.translate(src)).text; t.dataset.done = '1'; }
      catch (e) { t.textContent = e.message; break; }
    }
  }

  // ------------------------------------------------------------------ Shadowing / pronunciation check

  function shadowBtn(text) {
    if (!Speech.recognitionSupported) return '';
    return `<button class="icon-btn" data-shadow="${esc(text)}" title="Say it — check your pronunciation" aria-label="Check pronunciation">${UI.icon('mic')}</button>`;
  }

  function bindShadowing(root) {
    root.addEventListener('click', async e => {
      const btn = e.target.closest('[data-shadow]');
      if (!btn) return;
      const expected = btn.dataset.shadow;
      const out = btn.closest('li, .para') || root;
      let box = out.querySelector('.shadow-box');
      if (!box) { box = document.createElement('div'); box.className = 'shadow-box'; out.appendChild(box); }
      box.innerHTML = '<p class="muted">Listening… say the line in Thai.</p>';
      btn.classList.add('recording');
      try {
        const heard = await Speech.listen('th-TH');
        const best = heard.alternatives.map(a => Diff.compare(a, expected)).sort((x, y) => y.score - x.score)[0]
          || Diff.compare('', expected);
        box.innerHTML = `<p class="tiny muted">What the computer understood:</p>${Diff.render(best)}`;
      } catch (err) {
        box.innerHTML = `<p class="error">${esc(err.message)}</p>`;
      }
      btn.classList.remove('recording');
    });
  }

  // ------------------------------------------------------------------ Vocabulary

  function renderVocab({ lesson, body, bookId, lessonId }) {
    const items = lesson.vocab.map(v => Object.assign({ bookId, lessonId }, v));
    const groups = [...new Set(items.map(v => v.group || ''))];
    const stageLabel = ['new', 'learning', 'known'];

    body.innerHTML = `
      <div class="toolbar">
        <button class="btn small primary" id="flash">Flashcards</button>
        <button class="btn small" id="play-all">${UI.icon('play')} Play all words</button>
        <label class="check"><input type="checkbox" id="hide-en"> Hide meanings</label>
        <label class="check"><input type="checkbox" id="hide-th"> Hide Thai</label>
        <a class="btn small ghost" href="#/lesson/${esc(bookId)}/${esc(lessonId)}/dictation">Test me ›</a>
      </div>
      ${groups.map(g => `
        ${g ? `<h3 class="th group-head">${esc(g)}</h3>` : ''}
        <table class="vocab-table">
          <tbody>
          ${items.filter(v => (v.group || '') === g).map(v => `
            <tr>
              <td class="v-th th">${esc(v.th)}</td>
              <td class="v-tools">${UI.speakBtn(v.th)}</td>
              <td class="v-pos muted">${esc(v.pos || '')}</td>
              <td class="v-en">${esc(v.en)}</td>
              <td class="v-stage"><span class="stage s${SRS.stage(v)}">${stageLabel[SRS.stage(v)]}</span></td>
            </tr>`).join('')}
          </tbody>
        </table>`).join('')}
      ${(lesson.compounds || []).length ? `
        <h3 class="group-head">Compounds from the reading</h3>
        <table class="vocab-table"><tbody>
          ${lesson.compounds.map(c => `<tr><td class="v-th th">${esc(c.th)}</td><td class="v-tools">${UI.speakBtn(c.th)}</td><td></td><td class="v-en">${esc(c.en)}</td><td><button class="btn small ghost" data-add-word="${esc(c.th)}" data-meaning="${esc(c.en)}">${UI.icon('plus')}</button></td></tr>`).join('')}
        </tbody></table>` : ''}
      <div id="flash-area"></div>`;

    $('#hide-en', body).addEventListener('change', e => body.classList.toggle('hide-en', e.target.checked));
    $('#hide-th', body).addEventListener('change', e => body.classList.toggle('hide-th', e.target.checked));
    $('#play-all', body).addEventListener('click', () => {
      const rows = $$('.vocab-table tr', body);
      Speech.speakQueue(items.map(v => v.th), {
        pauseMs: 700,
        onChunk: i => rows.forEach((r, j) => r.classList.toggle('current', i === j))
      });
    });
    $('#flash', body).addEventListener('click', () => flashcards(items, $('#flash-area', body)));
  }

  /** Flip-card study session; grading feeds the spaced-repetition schedule. */
  function flashcards(items, area) {
    const deck = UI.shuffle(items.concat());
    let i = 0;
    const show = () => {
      if (i >= deck.length) { area.innerHTML = `<div class="card center"><p>Done — ${deck.length} cards. They are now in your review deck.</p></div>`; return; }
      const v = deck[i];
      area.innerHTML = `
        <div class="flashcard" tabindex="0">
          <p class="muted tiny">${i + 1} / ${deck.length}</p>
          <p class="fc-front th">${esc(v.th)} ${UI.speakBtn(v.th)}</p>
          <div class="fc-back" hidden><p class="muted">${esc(v.pos || '')}</p><p class="big">${esc(v.en)}</p></div>
          <div class="fc-actions">
            <button class="btn primary" data-flip>Show meaning</button>
          </div>
        </div>`;
      area.scrollIntoView({ behavior: 'smooth', block: 'center' });
      Speech.speak(v.th);
      $('[data-flip]', area).addEventListener('click', () => {
        $('.fc-back', area).hidden = false;
        $('.fc-actions', area).innerHTML = gradeButtons();
      });
    };
    area.onclick = e => {
      const g = e.target.closest('[data-grade]');
      if (!g) return;
      SRS.grade(deck[i], Number(g.dataset.grade));
      if (Number(g.dataset.grade) < 3) deck.push(deck[i]);
      i++; show();
    };
    show();
  }

  function gradeButtons() {
    return `<button class="btn bad" data-grade="0">Again</button>
      <button class="btn" data-grade="3">Hard</button>
      <button class="btn ok" data-grade="4">Good</button>
      <button class="btn" data-grade="5">Easy</button>`;
  }
  Views.gradeButtons = gradeButtons;

  // ------------------------------------------------------------------ Sentence patterns

  function renderPatterns({ lesson, body, bookId, lessonId }) {
    const saved = Store.get('answers', {});
    body.innerHTML = `
      <p class="intro muted">Listen to the examples, then write three sentences of your own with each pattern. The checker looks for the pattern’s key words in the right order; use <em>Translate</em> to see whether your sentence says what you meant.</p>
      ${lesson.patterns.map((p, pi) => `
        <article class="card pattern">
          <h2 class="th">${esc(p.pattern)}</h2>
          <p class="muted">${esc(p.meaning || '')}</p>
          <ul class="examples">
            ${p.examples.map(ex => `<li><span class="th">${UI.tappable(ex)}</span> ${UI.speakBtn(ex)}</li>`).join('')}
          </ul>
          <div class="own">
            ${[0, 1, 2].map(k => {
              const key = `${bookId}/${lessonId}/pattern${pi}/${k}`;
              return `<div class="own-row">
                <input class="th" type="text" data-key="${esc(key)}" data-p="${pi}" placeholder="Your sentence ${k + 1}" value="${esc(saved[key] || '')}">
                <button class="btn small" data-check-pattern="${pi}">Check</button>
                <div class="own-result"></div>
              </div>`;
            }).join('')}
          </div>
        </article>`).join('')}`;

    body.addEventListener('input', e => {
      const inp = e.target.closest('input[data-key]');
      if (inp) Store.update('answers', a => { a[inp.dataset.key] = inp.value; return a; }, {});
    });
    body.addEventListener('click', async e => {
      const btn = e.target.closest('[data-check-pattern]');
      if (!btn) return;
      const row = btn.closest('.own-row');
      const text = $('input', row).value.trim();
      const out = $('.own-result', row);
      if (!text) { out.innerHTML = '<span class="muted">Write a sentence first.</span>'; return; }
      const p = lesson.patterns[Number(btn.dataset.checkPattern)];
      const check = keywordsInOrder(text, p.keywords || []);
      out.innerHTML = `<span class="${check.ok ? 'ok' : 'bad'}">${check.ok ? '✓ Uses the pattern' : '✗ Missing: ' + esc(check.missing.join(', '))}</span>
        ${UI.speakBtn(text)} <span class="muted tiny">Meaning:</span> <span class="tr muted">…</span>`;
      try { $('.tr', out).textContent = (await Translator.translate(text)).text; }
      catch (err) { $('.tr', out).textContent = err.message; }
    });
  }

  /** Are the pattern's key words present, in order? */
  function keywordsInOrder(text, keywords) {
    let pos = 0;
    const missing = [];
    for (const k of keywords) {
      const at = text.indexOf(k, pos);
      if (at < 0) missing.push(k); else pos = at + k.length;
    }
    return { ok: missing.length === 0, missing };
  }

  // ------------------------------------------------------------------ Comprehension questions

  function renderQuestions({ lesson, body, bookId, lessonId }) {
    const saved = Store.get('answers', {});
    body.innerHTML = `
      <p class="intro muted">Answer in Thai. Your answers are saved in this browser. Use <em>Check meaning</em> to translate your answer back into English, and <em>Listen</em> to hear it.</p>
      ${lesson.questions.map((q, i) => {
        const key = `${bookId}/${lessonId}/q${i}`;
        return `<article class="card question">
          <p class="th q">${i + 1}. ${UI.tappable(q)} ${UI.speakBtn(q)}</p>
          <textarea class="th" rows="4" data-key="${esc(key)}" placeholder="เขียนคำตอบที่นี่…">${esc(saved[key] || '')}</textarea>
          <div class="row">
            <button class="btn small" data-q-listen="${i}">${UI.icon('play')} Listen</button>
            <button class="btn small" data-q-check="${i}">Check meaning</button>
            <span class="q-out muted"></span>
          </div>
        </article>`;
      }).join('')}`;

    body.addEventListener('input', e => {
      const t = e.target.closest('textarea[data-key]');
      if (t) Store.update('answers', a => { a[t.dataset.key] = t.value; return a; }, {});
    });
    body.addEventListener('click', async e => {
      const card = e.target.closest('.question');
      if (!card) return;
      const text = $('textarea', card).value.trim();
      if (e.target.closest('[data-q-listen]')) { if (text) Speech.speak(text); return; }
      if (e.target.closest('[data-q-check]')) {
        const out = $('.q-out', card);
        if (!text) { out.textContent = 'Write an answer first.'; return; }
        out.textContent = '…';
        try { out.textContent = (await Translator.translate(text, { from: 'th', to: 'en' })).text; }
        catch (err) { out.textContent = err.message; }
      }
    });
  }
})();
