/*
 * Content manifest — lists every book folder and the files to load, in order.
 * To add a book: create content/<book-id>/ with book.js + lesson files, then add an entry here.
 * (Articles and short texts can also be added inside the app: Library → Add text.)
 */
window.CONTENT_MANIFEST = [
  {
    id: 'cmu-thai-4',
    folder: 'content/cmu-thai-4/',
    files: [
      'book.js',
      'lesson01.js', 'lesson02.js', 'lesson03.js', 'lesson04.js', 'lesson05.js',
      'lesson06.js', 'lesson07.js', 'lesson08.js', 'lesson09.js', 'lesson10.js'
    ]
  }
];
