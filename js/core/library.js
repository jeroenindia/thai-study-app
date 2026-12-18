/*
 * ThaiLibrary — registry of books, lessons and user-added texts.
 *
 * Content files call ThaiLibrary.addBook() / ThaiLibrary.addLesson().
 * User texts (pasted articles) are stored in localStorage and merged in at start-up
 * as the special book "my-texts".
 */
(function () {
  'use strict';

  const USER_BOOK_ID = 'my-texts';

  const ThaiLibrary = {
    books: {},          // id -> book object (with .lessons array)
    USER_BOOK_ID,

    /** Register a book. Lessons can be added before or after. */
    addBook(meta) {
      const existing = this.books[meta.id];
      this.books[meta.id] = Object.assign({ lessons: [] }, existing || {}, meta);
      if (existing) this.books[meta.id].lessons = existing.lessons;
      return this.books[meta.id];
    },

    /** Register (or replace) a lesson inside a book. */
    addLesson(bookId, lesson) {
      if (!this.books[bookId]) this.addBook({ id: bookId, title: bookId });
      const lessons = this.books[bookId].lessons;
      const i = lessons.findIndex(l => l.id === lesson.id);
      const normalised = normaliseLesson(lesson);
      if (i >= 0) lessons[i] = normalised; else lessons.push(normalised);
      lessons.sort((a, b) => (a.number || 0) - (b.number || 0));
      return normalised;
    },

    removeLesson(bookId, lessonId) {
      const book = this.books[bookId];
      if (!book) return;
      book.lessons = book.lessons.filter(l => l.id !== lessonId);
    },

    getBook(id) { return this.books[id] || null; },

    /** Book id for a user-made book title ("My texts" when empty). */
    userBookId(title) {
      const t = (title || '').trim();
      if (!t || t === 'My texts') return USER_BOOK_ID;
      let h = 0;
      for (const ch of t) h = (h * 31 + ch.codePointAt(0)) >>> 0;
      return 'user-' + h.toString(36);
    },

    /** Forget all user-made books (they are rebuilt from storage by App.loadUserTexts). */
    removeUserBooks() {
      for (const id of Object.keys(this.books)) if (this.books[id].userBook) delete this.books[id];
    },

    getLesson(bookId, lessonId) {
      const book = this.getBook(bookId);
      return book ? book.lessons.find(l => l.id === lessonId) || null : null;
    },

    allBooks() {
      return Object.values(this.books).sort((a, b) => {
        // Printed books first, then the user's own books, "My texts" last.
        if (a.id === USER_BOOK_ID) return 1;
        if (b.id === USER_BOOK_ID) return -1;
        if (!!a.userBook !== !!b.userBook) return a.userBook ? 1 : -1;
        return a.title.localeCompare(b.title);
      });
    },

    /** Every vocabulary item across all books, tagged with its source. */
    allVocab() {
      const out = [];
      for (const book of Object.values(this.books)) {
        for (const lesson of book.lessons) {
          for (const v of lesson.vocab) out.push(Object.assign({ bookId: book.id, lessonId: lesson.id }, v));
        }
      }
      return out;
    },

    /** Look up Thai words from the books' vocabulary that occur in a piece of text. */
    glossaryMatches(text) {
      if (!text) return [];
      const seen = new Set();
      const hits = [];
      for (const v of this.allVocab()) {
        const key = v.th.replace(/\s*\(.*?\)\s*/g, '').trim();
        if (key.length < 2 || seen.has(key)) continue;
        if (text.includes(key)) { seen.add(key); hits.push(v); }
      }
      return hits.sort((a, b) => b.th.length - a.th.length).slice(0, 12);
    },

    /** Find a vocabulary entry for an exact word. */
    lookup(word) {
      const w = (word || '').trim();
      if (!w) return null;
      return this.allVocab().find(v => v.th === w || v.th.replace(/\s*\(.*?\)\s*/g, '') === w) || null;
    }
  };

  /** Fill in defaults so views never need to null-check. */
  function normaliseLesson(l) {
    return Object.assign({
      title: '',
      titleEn: '',
      vocab: [],
      dialogue: null,
      reading: null,
      questions: [],
      exercises: [],
      patterns: []
    }, l);
  }

  window.ThaiLibrary = ThaiLibrary;
})();
