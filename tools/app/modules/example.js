// example.js: a tiny module that uses every part of the module interface (INTERFACE.md), as a pattern to copy.
// It is not a feature of the app: the integrator does not wire it in. Its scenarios (module-harness/scenarios/example-*.js)
// prove that the test host works.
//
// The shape of every module:
//   - one file, one push onto window.StudyModules, no other global;
//   - everything it needs comes through ctx; it never touches window.desktop, window.claude or the app's own names;
//   - what it shows from files or from Claude goes through ctx.ui.md or textContent, never innerHTML;
//   - a request to Claude happens only inside a job that he started with a press and that said how many it makes.
(function () {
  'use strict';
  const ID = 'example';
  const CSS = [
    '.m-example-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 12px; }',
    '.m-example-pic { max-width: 100%; max-height: 320px; border: 1px solid var(--line); border-radius: 8px; background: #fff; }',
    '.m-example-live { white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.m-example-facts { margin: 0; padding-left: 1.2em; }',
    '@media (max-width: 820px) { .m-example-pic { max-height: 220px; } }',
  ].join('\n');

  // ----- home: the courses, and the day -----
  async function home(el, ctx) {
    const n = ctx.ui.node;
    el.append(n('h1', { text: 'Παράδειγμα' }), n('p', { class: 'sub', text: 'Σήμερα: ' + ctx.today() }));
    const grid = n('div', { class: 'm-example-grid' });
    for (const c of await ctx.courses()) {
      grid.append(n('button', { class: 'card', type: 'button', on: { click: () => ctx.go({ module: ID, kind: 'course', course: c.slug }) } }, [
        n('b', { text: c.title }), n('span', { text: c.lectures.length + ' διαλέξεις · ' + c.xrays.length + ' ακτινογραφίες' })]));
    }
    el.append(grid);
  }

  // ----- a course: its files, the shared data of the other modules, this module's own file, files in and out -----
  async function course(el, ctx, place) {
    const n = ctx.ui.node, slug = place.course;
    const c = (await ctx.courses()).find(x => x.slug === slug);
    if (!c) { el.append(n('p', { class: 'empty', text: 'Αυτό το μάθημα δεν υπάρχει πια στον φάκελό σου.' })); return; }
    el.append(n('h1', { text: 'Παράδειγμα: ' + c.title }));

    // Reading: a file that is not there is null; one that cannot be read throws, and we say so and stop.
    let facts, glossary, outline, visits;
    try {
      facts = await ctx.courseFacts(slug);
      glossary = await ctx.glossary(slug);
      outline = await ctx.courseFile(slug, 'outline');
      visits = await ctx.data.readJson(slug, 'visits.json');
    } catch (e) { el.append(ctx.ui.errorLine(e)); return; }
    if (el.isConnected === false || ctx.signal.aborted) return;        // he left while the files were being read

    el.append(n('ul', { class: 'm-example-facts' }, [
      n('li', { text: 'Διδάσκων/ουσα: ' + (facts.lecturer || '—') }),
      n('li', { text: 'Εξέταση: ' + (facts.exam || '—') }),
      n('li', { text: 'Όροι στο γλωσσάρι: ' + glossary.length }),
    ]));
    if (outline !== null) {
      const first = ctx.text.sections(outline).find(s => s.level === 2);
      if (first) el.append(n('h2', { class: 'sec', text: first.title }), ctx.ui.md(first.body, { course: slug }));
    }

    // What the other modules have written, through the shared formats (read-only for this module).
    const shared = n('p', { class: 'note', id: 'm-example-shared' });
    el.append(shared);
    Promise.all([ctx.shared.exams(slug), ctx.shared.marks(slug), ctx.shared.results(slug), ctx.shared.questions(slug, 'papers')]).then(([exams, marks, sessions, paper]) => {
      shared.textContent = 'Εξετάσεις: ' + exams.length + ' · σημάδια από το αμφιθέατρο: ' + marks.length + ' · συνεδρίες εξάσκησης: ' + sessions.length + ' · ερωτήσεις από παλιά θέματα: ' + paper.length;
    }, e => { shared.textContent = ctx.say(e); });

    // This module's own file: read, change, write back (updateJson reads again at that moment and writes nothing if the read fails).
    const count = n('span', { class: 'note', id: 'm-example-visits', text: 'Επισκέψεις: ' + ((visits && visits.count) || 0) });
    const said = n('span', { class: 'note', role: 'status' });
    el.append(n('div', { class: 'row' }, [
      n('button', { class: 'quiet', type: 'button', text: 'Μέτρησε μια επίσκεψη', on: { click: async () => {
        try {
          const v = await ctx.data.updateJson(slug, 'visits.json', old => ({ count: ((old && old.count) || 0) + 1, last: ctx.today() }));
          count.textContent = 'Επισκέψεις: ' + v.count; said.textContent = '';
        } catch (e) { said.textContent = ctx.say(e); }
      } } }),
      n('button', { class: 'quiet', type: 'button', text: 'Σβήσε τη μέτρηση', on: { click: async () => {
        try { await ctx.data.remove(slug, 'visits.json'); count.textContent = 'Επισκέψεις: 0'; said.textContent = 'Το αρχείο πήγε στον Κάδο.'; } catch (e) { said.textContent = ctx.say(e); }
      } } }),
      count, said]));

    // A film of the course: the picture first, the caption of his slide folded away (the caption is the answer).
    if (c.xrays.length) {
      const x = c.xrays[0], img = n('img', { class: 'm-example-pic', alt: 'Ακτινογραφία του μαθήματος' });
      const fold = n('details', { class: 'fold' }, [n('summary', { text: 'Από τη λεζάντα' })]);
      el.append(n('h2', { class: 'sec', text: 'Ακτινογραφία' }), img, ctx.ui.slideRef({ course: slug, xray: x.slug }, 'Άνοιγμα δίπλα'), fold);
      ctx.imageUrl({ course: slug, xray: x.slug }).then(u => { if (u) img.src = u; else img.replaceWith(n('p', { class: 'empty', text: 'Η εικόνα δεν βρέθηκε.' })); }, e => img.replaceWith(ctx.ui.errorLine(e)));
      ctx.xrayFile(slug, x.slug).then(read => {
        const caption = read && ctx.text.sections(read).find(s => s.title === 'Από τη λεζάντα');
        fold.append(caption ? ctx.ui.md(caption.body, { course: slug }) : n('p', { class: 'empty', text: 'Δεν υπάρχει λεζάντα.' }));
      }, e => fold.append(ctx.ui.errorLine(e)));
    }

    // A file he adds (PDF or photo) becomes page images among this module's own files.
    const pick = n('input', { type: 'file', id: 'm-example-file', accept: '.pdf,image/png,image/jpeg,image/webp', 'aria-label': 'Πρόσθεσε PDF ή φωτογραφία' });
    const added = n('p', { class: 'note', role: 'status', id: 'm-example-added' });
    pick.addEventListener('change', async () => {
      if (!pick.files.length) return;
      try {
        const r = await ctx.pagesFrom(pick.files[0], { course: slug, folder: 'added/' + ctx.today() + '-' + (await ctx.data.list(slug, { under: 'added' })).length });
        added.textContent = 'Έγιναν ' + r.pages.length + ' σελίδες. Όλα τα αρχεία της ενότητας: ' + (await ctx.data.list(slug)).length;
      } catch (e) { added.textContent = ctx.say(e); }
    });
    el.append(n('h2', { class: 'sec', text: 'Πρόσθεσε αρχείο' }), pick, added);

    // Files out: the app's «Εξαγωγή», a file of another kind in Downloads, the clipboard, the printer.
    const doc = { title: 'Παράδειγμα: ' + c.title, name: slug + '-paradeigma', md: '# Παράδειγμα: ' + c.title + '\n\n- Όροι στο γλωσσάρι: ' + glossary.length + ' (Δ01 σ. 8)\n', where: { course: slug } };
    const out = n('span', { class: 'note', role: 'status', id: 'm-example-out' });
    el.append(n('h2', { class: 'sec', text: 'Εξαγωγή' }), n('div', { class: 'row' }, [
      ctx.ui.exporter(doc),
      n('button', { class: 'quiet', type: 'button', text: 'Γλωσσάρι ως TSV', on: { click: async () => {
        try { out.textContent = ctx.SAID.saved(await ctx.download({ name: slug + '-glossari', ext: 'tsv', text: glossary.map(g => [g.greek, g.latin, g.source].join('\t')).join('\n') + '\n' })); } catch (e) { out.textContent = ctx.say(e); }
      } } }),
      n('button', { class: 'quiet', type: 'button', text: 'Αντιγραφή', on: { click: () => ctx.copy(ctx.text.plain(doc.md)).then(() => { out.textContent = ctx.SAID.copied; }, () => { out.textContent = 'Δεν αντιγράφηκε.'; }) } }),
      n('button', { class: 'quiet', type: 'button', text: 'Εκτύπωση', on: { click: () => ctx.print(doc).catch(e => { out.textContent = ctx.say(e); }) } }),
      out]));

    // The lectures, as deep links into this module.
    const grid = n('div', { class: 'm-example-grid' });
    for (const l of c.lectures) {
      grid.append(n('button', { class: 'card', type: 'button', on: { click: () => ctx.go({ module: ID, kind: 'lecture', course: slug, lecture: l.slug }) } }, [
        n('b', { text: l.title }), n('span', { text: 'Διάλεξη ' + l.number + (l.hasNotes ? '' : ' · χωρίς σημειώσεις ακόμη') })]));
    }
    el.append(n('h2', { class: 'sec', text: 'Διαλέξεις' }), grid);

    // Small state of the screen itself (not data): where he was last in this module.
    ctx.local.set('last', { course: slug, at: ctx.today() });
  }

  // ----- a lecture: slides as pictures, a question with a picture (streamed, can be stopped), a bounded run with JSON answers -----
  async function lecture(el, ctx, place) {
    const n = ctx.ui.node, slug = place.course, lec = place.lecture, where = { course: slug, lecture: lec };
    let slides, notes;
    try { slides = await ctx.slides(slug, lec); notes = await ctx.lectureFile(slug, lec, 'notes'); }
    catch (e) { el.append(ctx.ui.errorLine(e)); return; }
    if (ctx.signal.aborted) return;
    el.append(n('h1', { text: 'Παράδειγμα: διάλεξη' }));
    if (!slides.length) { el.append(n('p', { class: 'empty', text: 'Αυτή η διάλεξη δεν έχει διαβαστεί ακόμη, γι’ αυτό δεν υπάρχει υλικό για εξάσκηση.' })); return; }

    // One slide: the picture, the reference that opens it beside the page, and what the digest says it shows.
    const start = Number(place.args && place.args.slide) || (slides.find(s => s.kind === 'figure' || s.kind === 'mixed') || slides[0]).n;
    const s = slides.find(x => x.n === start) || slides[0], ref = { course: slug, lecture: lec, n: s.n };
    const img = n('img', { class: 'm-example-pic', alt: 'Διαφάνεια ' + s.n });
    ctx.imageUrl(ref).then(u => { if (u) img.src = u; else img.replaceWith(n('p', { class: 'empty', text: 'Η εικόνα αυτής της διαφάνειας δεν βρέθηκε.' })); }, e => img.replaceWith(ctx.ui.errorLine(e)));
    el.append(n('p', {}, ['Διαφάνεια ', ctx.ui.slideRef(ref), s.film ? ' · διαγνωστική εικόνα' : '']), img);
    if (s.figure) el.append(n('p', { class: 'note', text: s.figure }));

    // His notes for the lecture: the first numbered section, with its references as they are in his file.
    const part = notes === null ? null : ctx.text.sections(notes).find(x => /^\d+\./.test(x.title));
    if (part) el.append(n('h2', { class: 'sec', text: part.title }), ctx.ui.md(part.body, where));

    // One request, with the slide as a picture. The answer is written as it arrives, then shown as Markdown
    // with what Claude added kept apart under its own label.
    const live = n('div', { class: 'm-example-live', 'aria-live': 'polite' }), answer = n('div', { id: 'm-example-answer' });
    let last = '';
    const one = ctx.ui.runner({ label: 'Εξήγησε αυτή τη διαφάνεια', requests: 1, start: async job => {
      answer.textContent = ''; live.textContent = '';
      const lim = await ctx.limits(), blob = lim.images ? await ctx.imageBlob(ref) : null;
      const material = ctx.text.fit('## Τι γράφει η διαφάνεια ' + s.n + '\n' + s.text + (s.figure ? '\n\nΣχήμα: ' + s.figure : ''), lim.maxPromptBytes - 20000);
      let res;
      try {
        res = await job.ask(material + '\n\nΕξήγησε σε τρεις γραμμές τι δείχνει η διαφάνεια ' + s.n + '. Μετά από κάθε ισχυρισμό γράψε τη διαφάνεια σε παρένθεση, π.χ. (σ. ' + s.n + ').',
          { images: blob ? [blob] : [], onText: t => { live.textContent = t; } });
      } catch (e) {
        // What had arrived before he stopped it, or before it failed, stays on screen, marked as unfinished.
        if (e.text) { live.textContent = e.text; answer.append(n('p', { class: 'note', text: 'Η απάντηση δεν ολοκληρώθηκε.' })); }
        throw e;                         // the runner writes the Greek line of the error; nothing is asked again by itself
      }
      live.textContent = ''; last = res.text;
      const [mine, outside] = res.text.split(/\n*(?:\*\*)?Εκτός του υλικού σου:(?:\*\*)?\s*/);
      answer.append(ctx.ui.md(mine, where));
      if (outside) answer.append(ctx.ui.outside(outside, where));
      if (s.film) answer.append(ctx.ui.aiOnly('Ό,τι διάβασε το Claude από την εικόνα δεν είναι επιβεβαιωμένο. Η λεζάντα της διαφάνειας είναι η απάντηση.', where));
      if (res.truncated) answer.append(n('p', { class: 'note', text: 'Η απάντηση κόπηκε στο όριο μήκους.' }));
      keep.hidden = false;
    } });
    const kept = n('span', { class: 'note', role: 'status' });
    const keep = n('button', { class: 'quiet', type: 'button', text: 'Κράτα', hidden: true, on: { click: async () => {
      try { await ctx.keep({ course: slug, lecture: lec, title: 'Τι δείχνει η διαφάνεια ' + s.n + ';', text: last }); kept.textContent = ctx.SAID.kept; keep.disabled = true; }
      catch (e) { kept.textContent = ctx.say(e); }
    } } });
    el.append(n('h2', { class: 'sec', text: 'Ρώτα το Claude' }), one.el, live, answer, n('div', { class: 'row' }, [keep, kept]));

    // A bounded run: two requests, each answered as JSON. Its questions and its result are saved in the shared formats.
    const made = n('ol', { id: 'm-example-questions' });
    const two = ctx.ui.runner({ label: 'Φτιάξε 2 ερωτήσεις', requests: 2, quiet: true, start: async job => {
      made.textContent = '';
      const questions = [];
      for (let i = 0; i < 2; i += 1) {
        const pick = slides[(s.n - 1 + i) % slides.length];
        job.say('Ερώτηση ' + (i + 1) + ' από 2…');
        const q = await job.askJson('## Τι γράφει η διαφάνεια ' + pick.n + '\n' + pick.text + '\n\nΓράψε ΜΙΑ ερώτηση σύντομης απάντησης μόνο από αυτή τη διαφάνεια. Απάντησε ΜΟΝΟ με JSON: {"text": "…", "answer": "…"}',
          { check: v => v && typeof v.text === 'string' && typeof v.answer === 'string' });
        questions.push({ id: 'ex-' + ctx.today() + '-' + pick.n, type: 'short', text: q.text, answer: q.answer, answerFrom: 'slides', refs: [{ lecture: lec, slides: [pick.n] }], origin: { kind: 'ai', by: ID }, made: ctx.today() });
        made.append(n('li', {}, [q.text + ' ', ctx.ui.slideRef({ course: slug, lecture: lec, n: pick.n })]));     // text from Claude goes in as text
      }
      await ctx.shared.saveQuestions(slug, questions);
      await ctx.shared.addSession(slug, { lecture: lec, kind: 'example', items: questions.map(q => ({ ref: q.id, lecture: lec, slides: q.refs[0].slides, outcome: 'skipped', judged: 'self' })) });
      return 'Έγιναν ' + questions.length + ' ερωτήσεις.';
    } });
    el.append(n('h2', { class: 'sec', text: 'Ερωτήσεις' }), two.el, made);

    // Something that must end when he leaves, besides the requests (those stop by themselves).
    ctx.onLeave(() => { ctx.local.set('left', ctx.today()); });
  }

  window.StudyModules = window.StudyModules || [];
  window.StudyModules.push({
    id: ID,
    title: 'Παράδειγμα',
    places: ['home', 'course', 'lecture'],
    render(el, ctx, place) {
      ctx.ui.styles(CSS);
      return place.kind === 'lecture' ? lecture(el, ctx, place) : place.kind === 'course' ? course(el, ctx, place) : home(el, ctx);
    },
    // The quiet line on this module's card: read from its own file, never a request, no numbers that nag.
    async summary(ctx, place) {
      if (place.kind !== 'course') return null;
      const v = await ctx.data.readJson(place.course, 'visits.json').catch(() => null);
      return v && v.count ? { text: v.count === 1 ? '1 επίσκεψη' : v.count + ' επισκέψεις' } : null;
    },
    // Under the bar of an open slide: one small control of this module.
    slidePanel(el, ctx, slide) {
      const n = ctx.ui.node, said = n('span', { class: 'note', role: 'status' });
      el.append(n('div', { class: 'row' }, [n('button', { class: 'quiet small', type: 'button', text: 'Σημείωσε (παράδειγμα)', on: { click: async () => {
        try {
          const v = await ctx.data.updateJson(slide.course, 'seen.json', old => { const list = (old && old.slides) || []; return { slides: list.concat([{ lecture: slide.lecture, n: slide.n, when: ctx.today() }]) }; });
          said.textContent = 'Σημειώθηκε η σ. ' + slide.n + ' (' + v.slides.length + ').';
        } catch (e) { said.textContent = ctx.say(e); }
      } } }), said]));
    },
  });
})();
