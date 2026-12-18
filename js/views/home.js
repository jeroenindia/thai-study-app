/*
 * Home view (library of books + today's review) and Book view (list of lessons with progress).
 */
(function () {
  'use strict';

  const Views = window.Views = window.Views || {};
  const { esc, $ } = UI;

  function lessonProgress(bookId, lesson) {
    const p = (Store.get('progress', {})[bookId + '/' + lesson.id]) || {};
    const vocab = lesson.vocab.map(v => Object.assign({ bookId, lessonId: lesson.id }, v));
    const known = vocab.filter(v => SRS.stage(v) > 0).length;
    return {
      vocabPct: vocab.length ? Math.round(known / vocab.length * 100) : 0,
      exercisesBest: p.exercisesBest || 0,
      dictationBest: p.dictationBest || 0,
      visited: !!p.lastVisit
    };
  }

  Views.home = {
    render() {
      const books = ThaiLibrary.allBooks();
      const allVocab = ThaiLibrary.allVocab().concat(Store.get('myVocab', []));
      const due = SRS.due(allVocab).length;
      const studied = Object.keys(SRS.all()).length;
      const last = lastVisited();

      $('#main').innerHTML = `
        <section class="hero">
          <div class="hero-text">
            <h1>Study Thai with your books</h1>
            <p>Read and listen to every lesson, test vocabulary by dictation, check your exercises against the book, and translate anything instantly.</p>
            <div class="hero-actions">
              ${last ? `<a class="btn primary" href="#/lesson/${esc(last.bookId)}/${esc(last.lessonId)}">Continue: ${esc(last.title)}</a>` : ''}
              <a class="btn ${last ? '' : 'primary'}" href="#/review">Review words${due ? ` <span class="badge">${due}</span>` : ''}</a>
              <a class="btn ghost" href="#/translate">Translate</a>
            </div>
          </div>
          <div class="hero-card">
            <div class="stat"><span class="num">${due}</span><span>words due today</span></div>
            <div class="stat"><span class="num">${studied}</span><span>words in your review deck</span></div>
            <div class="stat"><span class="num">${Store.get('myVocab', []).length}</span><span>words you saved</span></div>
          </div>
        </section>

        <section>
          <div class="section-head"><h2>Library</h2>
            <a class="btn small" href="#/add">${UI.icon('plus')} Add a text, article or PDF</a></div>
          <div class="book-grid">
            ${books.map(b => bookCard(b)).join('')}
          </div>
        </section>`;
    },

    renderBook(bookId) {
      const book = ThaiLibrary.getBook(bookId);
      if (!book) { location.hash = '#/'; return; }
      $('#main').innerHTML = `
        <nav class="crumbs"><a href="#/">Library</a> › ${esc(book.title)}</nav>
        <header class="book-head" style="--book:${esc(book.color || '#5b2a86')}">
          <div>
            <h1>${esc(book.title)} ${book.titleTh ? `<span class="th sub">${esc(book.titleTh)}</span>` : ''}</h1>
            <p class="muted">${esc(book.author || '')}</p>
            <p>${esc(book.description || '')}</p>
          </div>
          ${book.userBook ? `<a class="btn primary" href="#/add?book=${encodeURIComponent(book.id === ThaiLibrary.USER_BOOK_ID ? '' : book.title)}">${UI.icon('plus')} Add text or PDF</a>` : ''}
        </header>
        ${book.lessons.length ? `<ol class="lesson-list">
          ${book.lessons.map(l => lessonRow(book, l)).join('')}
        </ol>` : `<p class="empty">No texts yet. <a href="#/add">Paste your first article</a> to read, listen to and study it here.</p>`}`;
    }
  };

  function bookCard(b) {
    const count = b.lessons.length;
    const words = b.lessons.reduce((n, l) => n + l.vocab.length, 0);
    return `<a class="book-card" href="#/book/${esc(b.id)}" style="--book:${esc(b.color || '#5b2a86')}">
      <div class="spine"><span class="th">${esc(b.titleTh || b.title)}</span></div>
      <div class="book-info">
        <h3>${esc(b.title)}</h3>
        <p class="muted">${esc(b.author || '')}</p>
        <p class="meta">${count} ${b.userBook ? 'text' : 'lesson'}${count === 1 ? '' : 's'} · ${words} words</p>
      </div>
    </a>`;
  }

  function lessonRow(book, l) {
    const p = lessonProgress(book.id, l);
    return `<li class="lesson-row">
      <a href="#/lesson/${esc(book.id)}/${esc(l.id)}">
        <span class="lesson-num">${book.id === ThaiLibrary.USER_BOOK_ID ? '•' : l.number}</span>
        <span class="lesson-titles"><span class="th">${esc(l.title)}</span><span class="muted">${esc(l.titleEn || '')}</span></span>
        <span class="lesson-meters">
          ${l.vocab.length ? meter('Words', p.vocabPct) : ''}
          ${l.exercises.length ? meter('Exercises', p.exercisesBest) : ''}
          ${meter('Dictation', p.dictationBest)}
        </span>
      </a>
    </li>`;
  }

  function meter(label, pct) {
    return `<span class="meter" title="${label}: ${pct}%"><span class="meter-label">${label}</span><span class="meter-bar"><span style="width:${pct}%"></span></span></span>`;
  }

  function lastVisited() {
    const p = Store.get('progress', {});
    let best = null;
    for (const [k, v] of Object.entries(p)) {
      if (!best || (v.lastVisit || 0) > best.t) {
        const [bookId, lessonId] = k.split('/');
        const lesson = ThaiLibrary.getLesson(bookId, lessonId);
        if (lesson) best = { t: v.lastVisit || 0, bookId, lessonId, title: lesson.title };
      }
    }
    return best;
  }
})();
