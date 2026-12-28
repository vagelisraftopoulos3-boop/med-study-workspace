// main.js of an addition to the study app «Η μελέτη μου»: the starting point for a new one.
// Copy addon.json, main.js, style.css and NOTES.md to my/addons/x-<name>/ and change them there. Never change this
// folder, and never anything under tools/: an update replaces them.
//
// The shape is fixed. ONE function called on the spot, and inside it ONE call of Study.addon(id, setup), with the id
// that is also the folder's name and the "id" of addon.json. Nothing else happens when the file loads: setup(app)
// only says which pieces the addition adds, and the app calls each piece's draw() when its screen is drawn.
//
// Everything goes through «app» (docs/addons.md describes it whole). The app refuses to load a main.js that uses one
// of its forbidden words outside a comment, for example innerHTML or localStorage (the list is in docs/addons.md).
// Inside a comment, as in this one, the words do no harm. Text is always put on screen with «text», never as HTML.
(function () {
  'use strict';
  var ID = 'x-paradeigma';

  Study.addon(ID, function (app) {
    var n = app.ui.node;

    // A piece at the end of the home screen, after his courses. draw() gives an element, a list of elements, or null
    // for nothing. It is called again every time the screen is drawn, so it keeps nothing between two calls.
    app.slots.add('home', {
      id: ID + '-home',
      order: 100,
      draw: function () {
        var courses = app.library();
        if (!courses.length) return null;
        var lectures = courses.reduce(function (sum, c) { return sum + (c.lectures || []).length; }, 0);
        return n('section', { class: 'x-paradeigma' }, [
          n('h2', { class: 'sec', text: 'Το υλικό μου' }),
          n('p', { class: 'x-paradeigma-line', text: count(courses.length, 'μάθημα', 'μαθήματα') + ' · ' + count(lectures, 'διάλεξη', 'διαλέξεις') }),
        ]);
      },
    });
  });

  // «1 μάθημα», «3 μαθήματα»: both forms are written out.
  function count(k, one, many) { return k + ' ' + (k === 1 ? one : many); }
})();
