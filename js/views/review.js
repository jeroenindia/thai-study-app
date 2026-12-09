/*
 * Review view — spaced-repetition review across all books plus "My words"
 * (words saved from the translator or by tapping words while reading).
 */
(function () {
  'use strict';

  const Views = window.Views = window.Views || {};
  const { esc, $ } = UI;

  Views.review = {
    render() {
      const bookVocab = ThaiLibrary.allVocab();
      const mine = Store.get('myVocab', []);
      const all = bookVocab.concat(mine);
      const due = SRS.due(all);
      const fresh = SRS.fresh(bookVocab);

      $('#main').innerHTML = `
        <h1>Review</h1>
        <p class="muted">Words come back just before you would forget them. Answer honestly — “Again” brings a word back sooner.</p>
        <div class="review-grid">
          <div class="card">
            <h2>${due.length} due now</h2>
            <p class="muted">From lessons you have studied and your saved words.</p>
            <div class="row">
              <button class="btn primary" id="rev-cards" ${due.length ? '' : 'disabled'}>Flashcards</button>
              <button class="btn" id="rev-listen" ${due.length ? '' : 'disabled'}>Listening dictation</button>
            </div>
          </div>
          <div class="card">
            <h2>Learn new words</h2>
            <p class="muted">${fresh.length} words from your books you have not studied yet.</p>
            <label>Book <select id="new-book">${ThaiLibrary.allBooks().filter(b => b.lessons.some(l => l.vocab.length)).map(b => `<option value="${esc(b.id)}">${esc(b.title)}</option>`).join('')}</select></label>
            <button class="btn" id="learn-new" ${fresh.length ? '' : 'disabled'}>Learn 10 new words</button>
          </div>
        </div>
        <div id="review-area"></div>

        <section>
          <div class="section-head"><h2>My words <span class="muted">(${mine.length})</span></h2></div>
          ${mine.length ? `<table class="vocab-table"><tbody>
            ${mine.map((v, i) => `<tr>
              <td class="v-th th">${esc(v.th)}</td><td class="v-tools">${UI.speakBtn(v.th)}</td>
              <td class="v-en"><input class="inline-edit" data-mine="${i}" value="${esc(v.en)}" placeholder="meaning"></td>
              <td><button class="icon-btn" data-del-mine="${i}" aria-label="Remove">${UI.icon('close')}</button></td>
            </tr>`).join('')}
          </tbody></table>` : '<p class="empty">Tap any Thai word while reading and choose “My words” to collect it here.</p>'}
        </section>`;

      const area = $('#review-area');
      const run = (mode, items) => Views.practice.runQuiz({ mode, items, area, srs: true, onFinish: () => Views.review.render() });

      const cards = $('#rev-cards');
      if (cards) cards.addEventListener('click', () => reviewCards(due.slice(0, 50), area));
      $('#rev-listen').addEventListener('click', () => run('listen', due.slice(0, 20)));
      $('#learn-new').addEventListener('click', () => {
        const bookId = $('#new-book').value;
        const pick = fresh.filter(v => v.bookId === bookId).slice(0, 10);
        if (!pick.length) { UI.toast('No new words left in this book.'); return; }
        reviewCards(pick, area);
      });

      $('#main').addEventListener('change', e => {
        const inp = e.target.closest('[data-mine]');
        if (inp) Store.update('myVocab', list => { list[Number(inp.dataset.mine)].en = inp.value; return list; }, []);
      });
      $('#main').addEventListener('click', e => {
        const del = e.target.closest('[data-del-mine]');
        if (del) {
          Store.update('myVocab', list => { list.splice(Number(del.dataset.delMine), 1); return list; }, []);
          Views.review.render();
        }
      });
    }
  };

  function reviewCards(items, area) {
    const deck = items.slice();
    let i = 0;
    const show = () => {
      if (i >= deck.length) { area.innerHTML = '<div class="card center"><p>Review finished — nice work.</p></div>'; return; }
      const v = deck[i];
      const lesson = v.bookId ? ThaiLibrary.getLesson(v.bookId, v.lessonId) : null;
      area.innerHTML = `
        <div class="flashcard">
          <p class="muted tiny">${i + 1} / ${deck.length}${lesson ? ' · ' + esc(lesson.title) : ' · My words'}</p>
          <p class="fc-front th">${esc(v.th)} ${UI.speakBtn(v.th)}</p>
          <div class="fc-back" hidden><p class="muted">${esc(v.pos || '')}</p><p class="big">${esc(v.en || '(no meaning saved)')}</p></div>
          <div class="fc-actions"><button class="btn primary" data-flip>Show meaning</button></div>
        </div>`;
      area.scrollIntoView({ behavior: 'smooth', block: 'center' });
      $('[data-flip]', area).addEventListener('click', () => {
        $('.fc-back', area).hidden = false;
        $('.fc-actions', area).innerHTML = Views.gradeButtons();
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
})();
