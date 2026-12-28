// A whole addition, as an example: «πρόσθεσε στην αρχική μου πόσες μέρες μένουν ως την εξέταση».
//
// It needs a file of his (the exam dates he entered in «Πλάνο και συνδέσεις», practice/plan/exams.json). An
// addition never reads a file by its path: it registers a MODULE, and reads through that module's ctx
// (tools/app/modules/INTERFACE.md). The piece on the home screen gets the module's quiet ctx from ctx.own():
// it reads, it cannot ask Claude, it writes nothing. When own() gives null (the practice part of the app is not
// there) the piece draws nothing.
(function () {
  'use strict';
  var ID = 'x-meres';

  // Calendar days from one date to another, both 'YYYY-MM-DD'.
  function daysBetween(from, to) {
    var a = from.split('-').map(Number), b = to.split('-').map(Number);
    return Math.round((Date.UTC(b[0], b[1] - 1, b[2]) - Date.UTC(a[0], a[1] - 1, a[2])) / 86400000);
  }
  // A plain fact, never a countdown that presses: «σήμερα», «αύριο», «σε 31 ημέρες».
  function when(days) { return days === 0 ? 'σήμερα' : days === 1 ? 'αύριο' : 'σε ' + days + ' ημέρες'; }
  function greekDate(date) { var p = date.split('-').map(Number); return p[2] + '/' + p[1] + '/' + p[0]; }
  function line(e) { return e.course + ': ' + e.exam + ' ' + when(e.days) + ' (' + greekDate(e.date) + ')'; }

  // The next exam of each course, soonest first: [{ course, exam, date, days }]. An exam that has passed is left out.
  // A file that is there and cannot be read makes ctx throw; the caller shows ctx.say(e) and stops.
  async function upcoming(ctx) {
    var today = ctx.today(), out = [];
    var courses = await ctx.courses();
    for (var i = 0; i < courses.length; i += 1) {
      var exams = await ctx.shared.exams(courses[i].slug);           // sorted by date; [] when he has entered none
      var next = exams.filter(function (e) { return e.date >= today; })[0];
      if (next) out.push({ course: courses[i].title, exam: next.title, date: next.date, days: daysBetween(today, next.date) });
    }
    return out.sort(function (a, b) { return a.days - b.days; });
  }

  // The module: a card in «Εξάσκηση» under «Δικά σου», and its own view with every course's next exam.
  var mod = {
    id: ID,
    title: 'Μέρες ως την εξέταση',
    places: ['home'],
    render: async function (el, ctx) {
      var n = ctx.ui.node;
      el.append(n('h1', { text: 'Μέρες ως την εξέταση' }));
      var list;
      try { list = await upcoming(ctx); } catch (e) { el.append(ctx.ui.errorLine(e)); return; }
      if (ctx.signal.aborted) return;                                 // he left while the files were being read
      if (!list.length) {
        el.append(n('p', { class: 'empty', text: 'Δεν έχεις βάλει ακόμη ημερομηνία εξέτασης. Τη βάζεις στην «Εξάσκηση», στο «Πλάνο και συνδέσεις».' }));
        return;
      }
      el.append(n('ul', {}, list.map(function (e) { return n('li', { text: line(e) }); })));
      el.append(n('p', { class: 'note', text: 'Οι ημερομηνίες είναι όπως τις έβαλες εσύ στο «Πλάνο και συνδέσεις».' }));
    },
    // The quiet line on the module's card.
    summary: async function (ctx) {
      var list = await upcoming(ctx);
      if (!list.length) return null;
      return { text: ctx.text.cardLine(list[0].exam + ' ' + when(list[0].days), [list[0].course]) };
    },
  };

  Study.addon(ID, function (app) {
    var n = app.ui.node;
    app.module(mod);

    app.slots.add('home', {
      id: ID + '-home',
      order: 100,
      draw: async function (ctx) {
        var own = ctx.own();                    // the module's quiet ctx, or null
        if (!own) return null;
        var list;
        try { list = await upcoming(own); } catch (e) { return n('p', { class: 'note x-meres-note', role: 'status', text: own.say(e) }); }
        if (!list.length) return null;          // no date entered: nothing is shown, nothing is asked of him
        return n('section', { class: 'x-meres' }, [
          n('h2', { class: 'sec', text: 'Εξετάσεις' }),
          n('ul', { class: 'x-meres-list' }, list.map(function (e) { return n('li', { text: line(e) }); })),
        ]);
      },
    });
  });
})();
