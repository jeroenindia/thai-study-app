/*
 * SRS — spaced-repetition scheduling (a simplified SM-2, like Anki).
 *
 * Each card is keyed by "bookId/lessonId/thaiWord" (or "my/<word>" for personal words).
 * Grades: 0 = again (forgot), 3 = hard, 4 = good, 5 = easy.
 */
(function () {
  'use strict';

  const DAY = 24 * 60 * 60 * 1000;

  function cardKey(item) {
    return item.bookId ? `${item.bookId}/${item.lessonId}/${item.th}` : `my/${item.th}`;
  }

  const SRS = {
    cardKey,

    all() { return Store.get('srs', {}); },

    get(item) { return this.all()[cardKey(item)] || null; },

    /** Record an answer and schedule the next review. */
    grade(item, quality) {
      return Store.update('srs', cards => {
        const key = cardKey(item);
        const c = cards[key] || { ease: 2.5, interval: 0, reps: 0, lapses: 0 };
        if (quality < 3) {
          c.reps = 0;
          c.lapses++;
          c.interval = 0;          // see again in this session / later today
          c.due = Date.now() + 10 * 60 * 1000;
        } else {
          c.reps++;
          if (c.reps === 1) c.interval = quality === 5 ? 3 : 1;
          else if (c.reps === 2) c.interval = quality === 3 ? 3 : 6;
          else c.interval = Math.round(c.interval * c.ease * (quality === 3 ? 0.8 : quality === 5 ? 1.3 : 1));
          c.ease = Math.max(1.3, c.ease + (0.1 - (5 - quality) * (0.08 + (5 - quality) * 0.02)));
          c.due = Date.now() + c.interval * DAY;
        }
        c.last = Date.now();
        cards[key] = c;
        return cards;
      }, {})[cardKey(item)];
    },

    /** Items due for review now (from a list of vocab items), oldest first. */
    due(items) {
      const cards = this.all();
      const now = Date.now();
      return items
        .filter(it => cards[cardKey(it)] && cards[cardKey(it)].due <= now)
        .sort((a, b) => cards[cardKey(a)].due - cards[cardKey(b)].due);
    },

    /** Items never studied. */
    fresh(items) {
      const cards = this.all();
      return items.filter(it => !cards[cardKey(it)]);
    },

    /** 0 = new, 1 = learning, 2 = known (interval ≥ 21 days). */
    stage(item) {
      const c = this.get(item);
      if (!c) return 0;
      return c.interval >= 21 ? 2 : 1;
    }
  };

  window.SRS = SRS;
})();
