// plan.js: «Πλάνο και συνδέσεις». Two calm, mostly local tools (INTERFACE.md, interface version 2).
//
//   «Πλάνο»      He writes the date of an exam; the page spreads the lectures over the days that are left, week by week,
//                and says what is on for today. Computed here, with no request to Claude. Lectures where his latest
//                practice answers were weak, lectures with many past-paper questions and lectures with his own SOS marks
//                come first. He can tick a lecture done, move it (a day, or to a day he writes), change an exam's date
//                without losing his ticks, or switch the plan off.
//   «Συνδέσεις»  The same term in two or more courses (glossaries and outlines, matched here, without accents, case and
//                the common endings, Greek and Latin/English forms), with links to each lecture. One press may ask
//                Claude to explain a connection; the synthesis is always shown under «Εκτός του υλικού σου:».
//
// Data files, all under my/courses/<course>/practice/plan/ (formats with examples: modules/docs/plan.md):
//   exams.json   shared format "study-exams/1", written with ctx.shared.saveExams
//   plan.json    "study-plan/1": { format, course, updated, on, done: [{ exam, lecture, when }], moved: [{ exam, lecture, to, when }],
//                began: [{ exam, when }], examSeq }
//   links.json   "study-links/1": { format, course, updated, links: [{ id, term, latin, forms, courses, hidden, explanation, updated }] }
//                kept in the first (by folder name) of the courses a connection joins; read from every course.
(function () {
  'use strict';
  const ID = 'plan', PLAN = 'study-plan/1', LINKS = 'study-links/1', TITLE = 'Πλάνο και συνδέσεις';
  const STYLE = [
    '.m-plan-list { display: flex; flex-direction: column; }',
    '.m-plan-item { display: flex; flex-wrap: wrap; gap: 6px 14px; align-items: flex-start; padding: 10px 0; border-top: 1px solid var(--line); }',
    '.m-plan-when { flex: 0 0 150px; color: var(--ink-soft); font-size: 14px; padding-top: 2px; }',
    '.m-plan-what { flex: 1 1 280px; min-width: 0; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; overflow-wrap: anywhere; }',
    '.m-plan-lec { text-align: left; font-weight: 600; color: var(--accent); overflow-wrap: anywhere; padding: 0; min-height: 24px; }',
    '.m-plan-lec:hover { text-decoration: underline; }',
    '.m-plan-acts { display: flex; flex-wrap: wrap; gap: 6px; }',
    '.m-plan-acts button[disabled], .m-plan-body button[disabled], .m-plan-lines button[disabled] { opacity: 0.5; cursor: default; }',
    '.m-plan-week { margin: 14px 0 4px; font-size: 14px; font-weight: 600; color: var(--ink-soft); }',
    '.m-plan-cont { padding: 6px 0; }',
    '.m-plan-form { display: flex; flex-direction: column; gap: 10px; padding-top: 4px; align-items: flex-start; }',
    '.m-plan-form label { font-size: 14px; color: var(--ink-soft); }',
    '.m-plan-form .field { max-width: 320px; }',
    '.m-plan-form .tabs { margin: 0; }',
    '.m-plan-mini { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }',
    '.m-plan-mini label { font-size: 14px; color: var(--ink-soft); }',
    '.m-plan-mini .field { max-width: 150px; }',
    '.m-plan-edit { flex: 1 1 100%; min-width: 0; }',
    '.m-plan-course { overflow-wrap: anywhere; }',
    '.m-plan-lines { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }',
    '.m-plan-lines li { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; overflow-wrap: anywhere; }',
    '.m-plan-lines li > span { min-width: 0; }',
    '.m-plan-term { margin: 0; overflow-wrap: anywhere; }',
    '.m-plan-term > summary { flex-wrap: wrap; padding: 6px 0; }',
    '.m-plan-term > summary span { min-width: 0; }',
    '.m-plan-term > summary .note { font-weight: 400; }',
    '.m-plan-body { display: flex; flex-direction: column; gap: 10px; }',
    '.m-plan-body p { margin: 0; }',
    '.m-plan-points { margin: 0; padding-left: 1.2em; display: flex; flex-direction: column; gap: 6px; }',
    '.m-plan-said:empty { display: none; }',
    '.m-plan-terms { display: flex; flex-direction: column; gap: 8px; }',
    '@media (max-width: 820px) { .m-plan-when { flex-basis: 100%; } }',
  ].join('\n');

  // ----- days: plain day numbers, so that nothing here depends on the computer's clock or time zone -----
  const DAY = 864e5, pad = n => String(n).padStart(2, '0');
  const dayNum = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s)); return m ? Math.round(Date.UTC(+m[1], +m[2] - 1, +m[3]) / DAY) : NaN; };
  const parts = n => { const d = new Date(n * DAY); return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), w: d.getUTCDay() }; };   // a day number as a date; never "now" (that is ctx.today())
  const dayStr = n => { const p = parts(n); return p.y + '-' + pad(p.m) + '-' + pad(p.d); };
  const WD = ['Κυριακή', 'Δευτέρα', 'Τρίτη', 'Τετάρτη', 'Πέμπτη', 'Παρασκευή', 'Σάββατο'], WD3 = ['Κυρ', 'Δευ', 'Τρί', 'Τετ', 'Πέμ', 'Παρ', 'Σάβ'];
  const shortDay = n => { const p = parts(n); return WD3[p.w] + ' ' + p.d + '/' + p.m; };
  const longDay = n => { const p = parts(n); return WD[p.w] + ' ' + p.d + '/' + p.m + '/' + p.y; };
  const plainDay = n => { const p = parts(n); return p.d + '/' + p.m + '/' + p.y; };
  const onDay = n => (parts(n).d === 1 ? 'την ' : 'στις ') + plainDay(n);       // inside a sentence: «στις 14/1/2027», «την 1/1/2027»
  const inDays = k => k === 0 ? 'σήμερα' : k === 1 ? 'αύριο' : k > 1 ? 'σε ' + k + ' ημέρες' : 'πέρασε';
  const many = (k, one, more) => k === 1 ? '1 ' + one : k + ' ' + more;
  const monday = d => d - ((parts(d).w + 6) % 7);
  // What he typed as a date: 28/1/2027, 28-1-27, 28.1.2027, 2027-01-28, or 28/1 (the next 28th of January).
  function parseDate(text, today) {
    const t = String(text).trim();
    let y, m, d, k;
    if ((k = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { y = +k[1]; m = +k[2]; d = +k[3]; }
    else if ((k = /^(\d{1,2})\s*[\/.\-]\s*(\d{1,2})(?:\s*[\/.\-]\s*(\d{2}|\d{4}))?$/.exec(t))) {
      d = +k[1]; m = +k[2];
      if (k[3]) y = k[3].length === 2 ? 2000 + +k[3] : +k[3];
      else { y = +today.slice(0, 4); if (dayNum(y + '-' + pad(m) + '-' + pad(d)) < dayNum(today)) y += 1; }
    } else return '';
    const s = y + '-' + pad(m) + '-' + pad(d), num = dayNum(s);
    return Number.isFinite(num) && dayStr(num) === s ? s : '';
  }

  const KINDS = [['written', 'Γραπτά', 'Γραπτή εξέταση'], ['oral', 'Προφορικά', 'Προφορική εξέταση'], ['mcq', 'Πολλαπλής επιλογής', 'Εξέταση πολλαπλής επιλογής'], ['practical', 'Πρακτικά', 'Πρακτική εξέταση'], ['other', 'Άλλο', 'Εξέταση']];
  const wrong = (file, text) => Object.assign(new Error('malformed: ' + file), { code: 'malformed', file: file, said: text || 'Το αρχείο «' + file + '» δεν έχει τη μορφή που περιμένει η εφαρμογή, γι’ αυτό δεν άλλαξε τίποτα.' });
  const halt = (text, code) => Object.assign(new Error(code || 'halt'), { code: code || 'halt', said: text, local: true });      // a step that stops here, with its line
  const lecName = l => 'Διάλεξη ' + l.number + ': ' + l.title;
  const lecMeta = l => [l.pages ? many(l.pages, 'διαφάνεια', 'διαφάνειες') : '', !l.hasDigest ? 'δεν έχει διαβαστεί ακόμη' : !l.hasNotes ? 'χωρίς σημειώσεις ακόμη' : ''].filter(Boolean).join(' · ');
  const slidesText = p => p.from === p.to ? 'σ. ' + p.from : 'σ. ' + p.from + '–' + p.to;
  const str = x => typeof x === 'string';

  // ----- plan.json -----
  const isDay = x => str(x) && Number.isFinite(dayNum(x));
  const okDone = d => !!d && str(d.exam) && !!d.exam && str(d.lecture) && !!d.lecture && isDay(d.when);
  const okMoved = d => okDone(d) && isDay(d.to);
  const okBegan = d => !!d && str(d.exam) && !!d.exam && isDay(d.when);
  function readPlan(v) {
    const empty = { raw: null, on: false, done: [], moved: [], began: [], seq: 0, odd: { done: [], moved: [], began: [] } };
    if (v === null || v === undefined) return Object.assign(empty, { missing: true });
    if (typeof v !== 'object' || Array.isArray(v) || v.format !== PLAN) throw wrong('plan.json');
    // entries this module does not understand are never shown and never dropped: a save writes them back as they were
    const split = (list, ok) => { const a = Array.isArray(list) ? list : []; return [a.filter(ok), a.filter(x => !ok(x))]; };
    const [done, oddDone] = split(v.done, okDone), [moved, oddMoved] = split(v.moved, okMoved), [began, oddBegan] = split(v.began, okBegan);
    return { raw: v, on: v.on !== false, done: done, moved: moved, began: began, seq: Number.isInteger(v.examSeq) && v.examSeq > 0 ? v.examSeq : 0, odd: { done: oddDone, moved: oddMoved, began: oddBegan } };
  }
  // The one way plan.json is written: read now, change, write. A file that cannot be read or is not ours is left alone.
  // Every other line of the file, and every entry that is not understood, is kept.
  function savePlan(ctx, course, change) {
    return ctx.data.updateJson(course, 'plan.json', old => {
      const p = readPlan(old);
      if (change(p) === false) return undefined;
      const out = Object.assign({}, p.raw || {}, { format: PLAN, course: course, updated: ctx.today(), on: p.on, done: p.odd.done.concat(p.done).slice(-500), moved: p.odd.moved.concat(p.moved).slice(-500) });
      if (p.began.length || p.odd.began.length || (p.raw && 'began' in p.raw)) out.began = p.odd.began.concat(p.began).slice(-500);
      if (p.seq) out.examSeq = p.seq;
      return out;
    });
  }
  // The exams as they are on disk now. Entries or lines the shared format does not know would be lost by a save, so then nothing is saved.
  async function freshExams(ctx, course) {
    const list = await ctx.shared.exams(course), raw = await ctx.data.readJson(course, 'exams.json');
    const odd = raw && (Array.isArray(raw.exams) && raw.exams.length !== list.length || Object.keys(raw).some(k => !['format', 'course', 'updated', 'exams'].includes(k)));
    if (odd) throw wrong('exams.json', 'Το αρχείο «exams.json» έχει εγγραφές που η εφαρμογή δεν αναγνωρίζει, γι’ αυτό δεν άλλαξε τίποτα.');
    return list;
  }
  // An exam's id is e1, e2, …; a number is never given twice in a course, so a new exam cannot pick up the ticks of one he removed.
  const examNum = id => Number((/^e(\d+)$/.exec(String(id)) || [0, 0])[1]);
  const nextNum = (list, plan) => Math.max(0, plan.seq, ...list.map(x => examNum(x.id)),
    ...plan.done.concat(plan.moved, plan.began, plan.odd.done, plan.odd.moved, plan.odd.began).map(d => examNum(d && d.exam))) + 1;

  // ----- what brings a lecture forward: all optional, the plan works with none of them -----
  const NOSIG = { weak: new Map(), papers: new Map(), sos: new Map(), notes: [] };
  async function signals(ctx, course) {
    const sig = { weak: new Map(), papers: new Map(), sos: new Map(), notes: [] };
    try {
      const last = new Map();                       // the latest answer to each thing he practised
      for (const s of await ctx.shared.results(course)) for (const it of s.items) { const lec = it.lecture || s.lecture; if (lec && it.outcome !== 'skipped') last.set(s.module + '|' + it.ref, { lec: lec, outcome: it.outcome }); }
      for (const v of last.values()) if (v.outcome === 'wrong' || v.outcome === 'partly') { const w = sig.weak.get(v.lec) || { wrong: 0, partly: 0 }; w[v.outcome] += 1; sig.weak.set(v.lec, w); }
    } catch (e) { sig.notes.push('Τα αποτελέσματα της εξάσκησης δεν διαβάστηκαν, γι’ αυτό το πλάνο έγινε χωρίς αυτά.'); }
    try {
      for (const q of await ctx.shared.questions(course, 'papers')) for (const lec of new Set(q.refs.map(r => r.lecture))) sig.papers.set(lec, (sig.papers.get(lec) || 0) + 1);
    } catch (e) { sig.notes.push('Οι ερωτήσεις από παλιά θέματα δεν διαβάστηκαν, γι’ αυτό το πλάνο έγινε χωρίς αυτές.'); }
    try {
      for (const m of await ctx.shared.marks(course)) if (m.kind === 'sos') sig.sos.set(m.lecture, (sig.sos.get(m.lecture) || 0) + 1);
    } catch (e) { sig.notes.push('Τα σημάδια σου από το αμφιθέατρο δεν διαβάστηκαν, γι’ αυτό το πλάνο έγινε χωρίς αυτά.'); }
    return sig;
  }
  function reasons(sig, lecture) {
    const out = [], w = sig.weak.get(lecture), p = sig.papers.get(lecture) || 0, s = sig.sos.get(lecture) || 0;
    if (w) out.push('στην εξάσκηση ' + [w.wrong ? (w.wrong === 1 ? '1 δεν το ήξερες' : w.wrong + ' δεν τα ήξερες') : '', w.partly ? w.partly + ' περίπου' : ''].filter(Boolean).join(', '));
    if (p) out.push(many(p, 'ερώτηση σε παλιά θέματα', 'ερωτήσεις σε παλιά θέματα'));
    if (s) out.push(many(s, 'διαφάνεια με SOS', 'διαφάνειες με SOS') + ' (το σημείωσες εσύ)');
    return { list: out, score: Math.min(10, w ? w.wrong + w.partly * 0.5 : 0) + Math.min(10, p) + Math.min(10, s) };
  }

  // ----- the plan of one course for one exam, from today -----
  // Days T .. E-1 are study days. The last ones (about 15%) are kept for revision; the rest are shared among the lectures
  // that are not done, by size (slides), in order of what needs attention and then of lecture number. `cap(day)` is how
  // much of a day this course has (1, or less on days that the plan of another course also needs): lectures are spread
  // over that, so a course whose exam is far gives way while a nearer one runs. A lecture he moved stands on the day he
  // chose; the others keep the place they would have had anyway. A day on which he already finished a lecture is not
  // given a new one.
  function layout(c, exam, plan, sig, today, cap) {
    cap = cap || (() => 1);
    const T = dayNum(today), E = dayNum(exam.date), D = E - T;
    const scope = c.lectures.filter(l => exam.lectures === 'all' || exam.lectures.includes(l.slug));
    const doneAt = new Map(), pin = new Map();
    for (const d of plan.done) if (d.exam === exam.id) doneAt.set(d.lecture, d.when);
    for (const m of plan.moved) if (m.exam === exam.id) pin.set(m.lecture, m.to);
    const all = scope.map((l, i) => { const r = reasons(sig, l.slug); return { l: l, i: i, why: r.list, score: r.score, done: doneAt.get(l.slug) || '', pinned: false, start: T, end: T }; });
    const out = { exam: exam, T: T, E: E, D: D, scope: scope, items: [], done: all.filter(x => x.done), revision: null, crowded: null, last: T, portion: () => null };
    if (D < 1) return out;
    const rest = all.filter(x => !x.done).sort((a, b) => b.score - a.score || a.i - b.i);
    rest.forEach((x, k) => { x.rank = k; });
    const rev = D >= 6 ? Math.max(1, Math.round(D * 0.15)) : D >= 3 ? 1 : 0, P = D - rev;
    const off = out.done.some(x => x.done === today) && P > 1 ? 1 : 0, span = P - off, first = T + off, last = T + P - 1;
    out.last = last;
    const weight = x => x.l.pages > 0 ? Math.max(x.l.pages, 8) : 20, total = rest.reduce((s, x) => s + weight(x), 0);
    const pre = [0];                                 // how much of the study days is used up before each of them
    for (let i = 0; i < span; i++) pre.push(pre[i] + cap(first + i));
    let cum = 0;
    for (const x of rest) {
      const target = cum / total * pre[span];
      let i = 0;
      while (i < span - 1 && pre[i + 1] <= target + 1e-9) i++;
      x.start = first + i; cum += weight(x);
      if (pin.has(x.l.slug)) { x.pinned = true; x.start = Math.min(E - 1, Math.max(T, dayNum(pin.get(x.l.slug)))); }
    }
    rest.sort((a, b) => a.start - b.start || a.rank - b.rank);
    rest.forEach((x, k) => { const next = rest.slice(k + 1).find(y => y.start > x.start); x.end = Math.max(x.start, next ? Math.min(next.start - 1, Math.max(x.start, last)) : last); });
    out.items = rest;
    if (rest.length > span) out.crowded = { lectures: rest.length, days: span };
    if (rev > 0) out.revision = { from: T + P, to: E - 1, first: all.filter(x => x.score > 0).sort((a, b) => b.score - a.score || a.i - b.i).slice(0, 3) };
    // The slides of a lecture that fall on days a..b of its own days, so that a lecture of many days says what each part is.
    out.portion = (x, a, b) => {
      if (!(x.l.pages > 0)) return null;
      let sum = 0, before = 0, upto = 0;
      for (let d = x.start; d <= x.end; d++) { const w = cap(d); sum += w; if (d < a) before += w; if (d <= b) upto += w; }
      const edge = part => Math.min(x.l.pages, Math.ceil(x.l.pages * part / sum - 1e-9)), from = edge(before) + 1, to = edge(upto);
      return to >= from ? { from: from, to: to } : null;
    };
    return out;
  }
  // The plan as weeks, from this one to the exam's: what starts in each and what goes on from the week before.
  function weeksOf(lay) {
    const segs = lay.items.map(x => ({ from: x.start, to: x.end, x: x }));
    if (lay.revision) segs.push({ from: lay.revision.from, to: lay.revision.to, rev: lay.revision });
    segs.push({ from: lay.E, to: lay.E, exam: lay.exam });
    const out = [], now = monday(lay.T);
    for (let w = now; w <= monday(lay.E); w += 7) {
      const we = w + 6, rows = segs.filter(s => s.from <= we && s.to >= w).sort((a, b) => a.from - b.from).map(s => {
        const cont = s.from < w, more = s.to > we, part = s.x && (cont || more) ? lay.portion(s.x, Math.max(s.from, w), Math.min(s.to, we)) : null;
        return { seg: s, cont: cont, more: more, part: part, upto: Math.min(s.to, we) };
      });
      if (rows.length) out.push({ name: w === now ? 'Αυτή την εβδομάδα' : w === now + 7 ? 'Την επόμενη εβδομάδα' : 'Εβδομάδα ' + plainDay(w).replace(/\/\d+$/, '') + ' – ' + plainDay(we).replace(/\/\d+$/, ''), rows: rows });
    }
    return out;
  }
  const whenOf = (lay, from, to) => from === lay.T ? (to > from ? 'Σήμερα – ' + shortDay(to) : 'Σήμερα') : from === to ? shortDay(from) : shortDay(from) + ' – ' + shortDay(to);
  const contWhen = row => row.more ? 'όλη την εβδομάδα' : 'ως ' + shortDay(row.seg.to);

  // What the plan of each course is drawn from. Every course is read, because a day that two open plans need is shared
  // between them; only the courses of this view (`wanted`) are laid out in full. `error` set: the course's own files
  // could not be read, nothing is offered that writes.
  async function readCourse(ctx, c) {
    const L = { c: c, exams: [], plan: null, error: null, next: null, lay: null, sig: null, facts: null, window: null, sharing: [], behind: null };
    try {
      L.exams = await ctx.shared.exams(c.slug);
      L.plan = readPlan(await ctx.data.readJson(c.slug, 'plan.json'));
    } catch (e) { L.error = e; return L; }
    const today = ctx.today();
    L.next = L.exams.find(x => x.date >= today) || null;
    return L;
  }
  async function loadPlans(ctx, courses, wanted) {
    const today = ctx.today(), T = dayNum(today), all = [];
    for (const c of courses) { all.push(await readCourse(ctx, c)); if (ctx.signal.aborted) return []; }
    for (const L of all) if (!L.error && L.plan.on && L.next) { const dry = layout(L.c, L.next, L.plan, NOSIG, today); if (dry.items.length) L.window = { from: T, to: dry.last }; }
    const out = all.filter(L => wanted(L.c));
    for (const L of out) {
      if (L.error) continue;
      if (!L.exams.length) { try { L.facts = await ctx.courseFacts(L.c.slug); } catch (e) { L.facts = null; } }
      if (!(L.plan.on && L.next)) continue;
      const others = all.filter(o => o !== L && o.window);
      L.sig = await signals(ctx, L.c.slug);
      L.lay = layout(L.c, L.next, L.plan, L.sig, today, d => 1 / (1 + others.filter(o => d >= o.window.from && d <= o.window.to).length));
      if (L.lay.items.length) L.sharing = others.map(o => ({ title: o.c.title, to: Math.min(o.window.to, L.lay.E - 1) }));
      // Days went by and the first spread was not kept: said once, as a plain fact, because today's spread is a new one.
      const b = L.plan.began.find(x => x.exam === L.next.id);
      if (b && b.when < today && L.lay.D >= 1 && L.lay.items.length) {
        const due = layout(L.c, L.next, { done: [], moved: [] }, L.sig, b.when).items.filter(x => x.end < T).length;
        if (due > L.lay.done.length) L.behind = { since: dayNum(b.when), due: due, done: L.lay.done.length };
      }
    }
    return out;
  }

  // ===================================================================================================================
  // «Πλάνο»
  // ===================================================================================================================
  function focusKey(root, key, fallback) {
    const e = key && [...root.querySelectorAll('[data-k]')].find(x => x.getAttribute('data-k') === key && !x.disabled);
    if (e) e.focus(); else if (key && fallback) fallback.focus();
  }
  // One change of his: write, then draw the tab again from what is on disk. Changes go one after the other, so a second
  // press while the first is being saved is not lost. `fn(step)` sets step.wrote once a file has been written: a failure
  // after that leaves the two files out of step, so the screen is drawn again from disk and the line says what did
  // happen (step.partial). A failure before any write leaves the screen as it is (what he typed stays).
  function change(view, key, fn, message) {
    const run = async () => {
      const ctx = view.ctx, step = { wrote: false, partial: '' };
      if (ctx.signal.aborted) return;
      view.err.textContent = '';
      try { await fn(step); }
      catch (e) {
        if (ctx.signal.aborted) return;
        if (step.wrote && view.tab === 'plan') await drawPlan(view, null, '');
        if (ctx.signal.aborted) return;
        view.said.textContent = '';
        view.err.textContent = (step.wrote && step.partial ? step.partial + ' ' : '') + ctx.say(e);
        if (step.wrote) view.err.focus();
        return;
      }
      if (!ctx.signal.aborted && view.tab === 'plan') await drawPlan(view, key, typeof message === 'function' ? message(step) : message);
    };
    const op = view.planChain.then(run);
    view.planChain = op.catch(() => {});
    return op;
  }

  function planRow(view, L, x, where) {
    const { n, ctx } = view, slug = L.c.slug, lay = L.lay, exam = lay.exam.id, lec = x.l.slug, k = a => where + a + ':' + slug + ':' + lec;
    const what = n('div', { class: 'm-plan-what' }, [
      n('button', { class: 'm-plan-lec', type: 'button', text: (where === 'today' && view.here.length > 1 ? L.c.title + ' · ' : '') + lecName(x.l), on: { click: () => ctx.go({ kind: 'lecture', course: slug, lecture: lec }) } })]);
    const meta = [lecMeta(x.l), x.pinned ? 'τη μετακίνησες εσύ' : ''].filter(Boolean).join(' · ');
    if (meta) what.append(n('span', { class: 'note', text: meta }));
    if (x.end > x.start) {                         // a lecture of several days: which slides are today's, or this week's
      const sunday = monday(x.start) + 6, p = where === 'today' ? lay.portion(x, lay.T, lay.T) : x.end > sunday ? lay.portion(x, x.start, sunday) : null;
      if (p) what.append(n('span', { class: 'note m-plan-part', text: (where === 'today' ? 'Για σήμερα: ' : sunday === lay.T ? 'Σήμερα: ' : 'Ως ' + shortDay(sunday) + ': ') + slidesText(p) + ' από ' + x.l.pages + '.' }));
    }
    if (x.why.length) what.append(n('span', { class: 'note', text: 'Ενδείξεις: ' + x.why.join(' · ') }));
    const acts = n('div', { class: 'm-plan-acts' });
    const done = () => change(view, k('undo'), () => savePlan(ctx, slug, p => { p.done = p.done.filter(d => !(d.exam === exam && d.lecture === lec)).concat([{ exam: exam, lecture: lec, when: ctx.today() }]); }), 'Σημειώθηκε ότι έγινε.');
    acts.append(n('button', { class: 'quiet small', type: 'button', text: 'Έγινε', 'data-k': k('done'), 'aria-label': 'Έγινε: ' + lecName(x.l), on: { click: done } }));
    what.append(acts);
    if (where === 'plan') {
      // `target` is a day, or a step from where the lecture stands in the file now (so two quick presses are two days)
      const move = (target, key) => change(view, key, step => savePlan(ctx, slug, p => {
        const T = dayNum(ctx.today()), clamp = d => Math.min(lay.E - 1, Math.max(T, d)), cur = p.moved.find(d => d.exam === exam && d.lecture === lec);
        step.to = clamp(typeof target === 'function' ? target(cur ? clamp(dayNum(cur.to)) : x.start) : target);
        p.moved = p.moved.filter(d => !(d.exam === exam && d.lecture === lec)).concat([{ exam: exam, lecture: lec, to: dayStr(step.to), when: ctx.today() }]);
      }), step => 'Η διάλεξη πήγε ' + onDay(step.to) + '.');
      const id = 'm-plan-to-' + slug + '-' + lec, sample = parts(Math.min(lay.E - 1, x.start + 7));
      const field = n('input', { class: 'field', id: id, type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'π.χ. ' + sample.d + '/' + sample.m });
      const bad = n('span', { class: 'error', role: 'alert' });
      const send = () => {
        const d = parseDate(field.value, ctx.today()), num = dayNum(d);
        if (!d || num < dayNum(ctx.today()) || num > lay.E - 1) { bad.textContent = 'Γράψε μια ημέρα από σήμερα ως ' + plainDay(lay.E - 1) + ' (την παραμονή της εξέτασης), π.χ. ' + sample.d + '/' + sample.m + '.'; field.focus(); return; }
        move(num, k('pick'));
      };
      field.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); send(); } });
      const close = () => { mini.remove(); pick.setAttribute('aria-expanded', 'false'); bad.textContent = ''; };
      const mini = n('div', { class: 'm-plan-mini' }, [n('label', { for: id, text: 'Σε ποια ημέρα (ημέρα/μήνας)' }), field,
        n('button', { class: 'quiet small', type: 'button', text: 'Μετακίνησε', on: { click: send } }),
        n('button', { class: 'quiet small', type: 'button', text: 'Άκυρο', on: { click: () => { close(); pick.focus(); } } }), bad]);
      const pick = n('button', { class: 'quiet small', type: 'button', text: 'Άλλη ημέρα', 'data-k': k('pick'), 'aria-expanded': 'false', 'aria-label': 'Άλλη ημέρα: ' + lecName(x.l), on: { click: () => {
        if (mini.isConnected) { close(); return; }
        what.append(mini); pick.setAttribute('aria-expanded', 'true'); field.focus();
      } } });
      acts.append(
        n('button', { class: 'quiet small', type: 'button', text: 'Μία ημέρα νωρίτερα', 'data-k': k('early'), 'aria-label': 'Μία ημέρα νωρίτερα: ' + lecName(x.l), disabled: x.start <= lay.T, on: { click: () => move(d => d - 1, k('early')) } }),
        n('button', { class: 'quiet small', type: 'button', text: 'Μία ημέρα αργότερα', 'data-k': k('late'), 'aria-label': 'Μία ημέρα αργότερα: ' + lecName(x.l), disabled: x.start >= lay.E - 1, on: { click: () => move(d => d + 1, k('late')) } }),
        pick);
      if (x.pinned) acts.append(n('button', { class: 'quiet small', type: 'button', text: 'Αυτόματη θέση', 'data-k': k('auto'), 'aria-label': 'Αυτόματη θέση: ' + lecName(x.l), on: { click: () => change(view, k('late'), () => savePlan(ctx, slug, p => { p.moved = p.moved.filter(d => !(d.exam === exam && d.lecture === lec)); }), 'Η διάλεξη γύρισε στην αυτόματη θέση της.') } }));
    }
    return n('div', { class: 'm-plan-item', 'data-lecture': lec }, [n('span', { class: 'm-plan-when', text: whenOf(lay, x.start, x.end) }), what]);
  }

  // The fields of an exam: for a new one (`exam` null, folded under «Πρόσθεσε εξέταση») or to change one that is there.
  // Changing keeps the exam's id, so what he ticked and moved for it stays.
  function examForm(view, L, exam, onClose) {
    const { n, ctx } = view, slug = L.c.slug, id = s => 'm-plan-' + s + '-' + slug + (exam ? '-' + exam.id : '');
    let kind = exam ? exam.kind : 'written';
    const chosen = new Set(exam && Array.isArray(exam.lectures) ? exam.lectures : []);
    const date = n('input', { class: 'field', id: id('date'), type: 'text', inputmode: 'numeric', autocomplete: 'off', placeholder: 'π.χ. 28/1/2027' });
    const title = n('input', { class: 'field', id: id('title'), type: 'text', autocomplete: 'off', maxlength: '80', placeholder: 'π.χ. Πρόοδος' });
    const err = n('p', { class: 'error', role: 'alert' });
    const kinds = n('div', { class: 'tabs', role: 'group', 'aria-label': 'Είδος εξέτασης' });
    for (const [key, label] of KINDS) kinds.append(n('button', { class: 'tab small', type: 'button', text: label, 'aria-pressed': String(key === kind), on: { click: e => { kind = key; for (const b of kinds.children) b.setAttribute('aria-pressed', String(b === e.currentTarget)); } } }));
    const form = n('div', { class: 'm-plan-form' }, [
      n('label', { for: id('date'), text: 'Ημερομηνία (ημέρα/μήνας/έτος)' }), date,
      n('span', { class: 'note', text: 'Είδος εξέτασης' }), kinds,
      n('label', { for: id('title'), text: 'Όνομα, αν θέλεις' }), title]);
    if (exam) { date.value = plainDay(dayNum(exam.date)); title.value = exam.title; }
    else if (!L.exams.length && L.facts && L.facts.examDate && Number.isFinite(dayNum(L.facts.examDate))) {
      date.value = plainDay(dayNum(L.facts.examDate));
      form.append(n('p', { class: 'note', text: 'Η ημερομηνία είναι αυτή που γράφει η σελίδα του μαθήματος. Άλλαξέ την αν δεν ισχύει.' }));
    }
    if (L.c.lectures.length > 1) {
      const pick = n('div', { class: 'tabs', role: 'group', 'aria-label': 'Διαλέξεις της εξέτασης' });
      for (const l of L.c.lectures) pick.append(n('button', { class: 'tab small', type: 'button', text: lecName(l), 'aria-pressed': String(chosen.has(l.slug)), on: { click: e => { if (chosen.has(l.slug)) chosen.delete(l.slug); else chosen.add(l.slug); e.currentTarget.setAttribute('aria-pressed', String(chosen.has(l.slug))); } } }));
      form.append(n('details', { class: 'fold', open: chosen.size > 0 }, [n('summary', { text: 'Μόνο κάποιες διαλέξεις' }), n('p', { class: 'note', text: 'Αν δεν διαλέξεις καμία, η εξέταση έχει όλες τις διαλέξεις του μαθήματος.' }), pick]));
    }
    const save = () => {
      err.textContent = '';
      const today = ctx.today(), d = parseDate(date.value, today);
      if (!d) { err.textContent = 'Γράψε την ημερομηνία ως ημέρα/μήνας/έτος, π.χ. 28/1/2027.'; date.focus(); return; }
      if (d < today && !(exam && d === exam.date)) { err.textContent = 'Αυτή η ημέρα έχει περάσει. Γράψε την ημέρα της επόμενης εξέτασης.'; date.focus(); return; }
      const name = title.value.replace(/\s+/g, ' ').trim().slice(0, 80) || KINDS.find(x => x[0] === kind)[2];
      const lectures = chosen.size ? L.c.lectures.filter(l => chosen.has(l.slug)).map(l => l.slug) : 'all';
      // Both files are read before either is written, so a plan.json that cannot be read stops the step with nothing changed.
      if (exam) change(view, 'edit:' + slug + ':' + exam.id, async step => {
        const list = await freshExams(ctx, slug), at = list.findIndex(x => x.id === exam.id);
        readPlan(await ctx.data.readJson(slug, 'plan.json'));
        if (at < 0) throw halt('Αυτή η εξέταση δεν υπάρχει πια στο αρχείο «exams.json», γι’ αυτό δεν άλλαξε τίποτα.');
        const old = list[at], respread = old.date !== d || JSON.stringify(old.lectures) !== JSON.stringify(lectures);
        await ctx.shared.saveExams(slug, list.map((x, i) => i === at ? Object.assign({}, x, { date: d, title: name, kind: kind, lectures: lectures }) : x));
        step.wrote = true; step.partial = 'Η εξέταση άλλαξε.';
        if (respread) await savePlan(ctx, slug, p => { if (p.missing) return false; p.began = p.began.filter(b => b.exam !== exam.id).concat([{ exam: exam.id, when: today }]); });
      }, 'Η εξέταση άλλαξε. Ό,τι είχες σημειώσει για αυτή έμεινε.');
      else change(view, 'said', async step => {
        const list = await freshExams(ctx, slug), plan = readPlan(await ctx.data.readJson(slug, 'plan.json'));
        if (list.some(x => x.date === d && x.title === name && x.kind === kind)) throw halt('Αυτή η εξέταση υπάρχει ήδη, με την ίδια ημερομηνία και το ίδιο όνομα.');
        const num = nextNum(list, plan), eid = 'e' + num;
        await ctx.shared.saveExams(slug, list.concat([{ id: eid, date: d, title: name, kind: kind, lectures: lectures, note: '' }]));
        step.wrote = true; step.partial = 'Η εξέταση αποθηκεύτηκε, αλλά το πλάνο του μαθήματος δεν ενημερώθηκε.';
        await savePlan(ctx, slug, p => {
          if (p.missing) { p.on = true; step.opened = true; }             // the first exam of a course opens its plan
          p.seq = Math.max(p.seq, num);
          p.began = p.began.filter(b => b.exam !== eid).concat([{ exam: eid, when: today }]);
        });
      }, step => step.opened ? 'Η εξέταση αποθηκεύτηκε και το πλάνο του μαθήματος άνοιξε.' : 'Η εξέταση αποθηκεύτηκε.');
    };
    for (const f of [date, title]) f.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
    const row = n('div', { class: 'row' }, [n('button', { class: !exam && !L.exams.length ? 'primary' : 'quiet', type: 'button', text: exam ? 'Αποθήκευσε την αλλαγή' : 'Αποθήκευσε την εξέταση', 'data-k': (exam ? 'save:' : 'add:') + slug + (exam ? ':' + exam.id : ''), on: { click: save } })]);
    if (exam) { row.append(n('button', { class: 'quiet', type: 'button', text: 'Άκυρο', on: { click: onClose } })); form.append(n('p', { class: 'note', text: 'Ό,τι έχεις σημειώσει ως έγινε ή έχεις μετακινήσει για αυτή την εξέταση μένει.' })); }
    form.append(row, err);
    return exam ? form : n('details', { class: 'fold', open: !L.exams.length }, [n('summary', { text: 'Πρόσθεσε εξέταση' }), form]);
  }

  function examLine(view, L, x) {
    const { n, ctx } = view, slug = L.c.slug, days = dayNum(x.date) - dayNum(ctx.today());
    const scope = x.lectures === 'all' ? 'όλες οι διαλέξεις' : many(x.lectures.length, 'διάλεξη', 'διαλέξεις');
    const li = n('li', { 'data-exam': x.id }, [n('span', { text: x.title + ' · ' + longDay(dayNum(x.date)) + ' · ' + inDays(days) + ' · ' + scope + (x.note ? ' · ' + x.note : '') })]);
    let open = null;
    const close = () => { if (open) open.remove(); open = null; edit.setAttribute('aria-expanded', 'false'); edit.focus(); };
    const edit = n('button', { class: 'quiet small', type: 'button', text: 'Άλλαξε την εξέταση', 'data-k': 'edit:' + slug + ':' + x.id, 'aria-expanded': 'false', on: { click: () => {
      if (open) { close(); return; }
      open = n('div', { class: 'm-plan-edit' }, [examForm(view, L, x, close)]);
      li.append(open); edit.setAttribute('aria-expanded', 'true'); open.querySelector('input').focus();
    } } });
    const own = L.plan.done.some(d => d.exam === x.id) || L.plan.moved.some(d => d.exam === x.id);
    const ask = n('button', { class: 'quiet small', type: 'button', text: 'Αφαίρεση αυτής της εξέτασης', 'data-k': 'rm:' + slug + ':' + x.id, on: { click: () => {
      const sure = n('span', { class: 'row' }, [
        n('span', { class: 'note', text: 'Να αφαιρεθεί αυτή η εξέταση; Φεύγει και από τα άλλα κομμάτια της εξάσκησης που διαβάζουν την ημερομηνία της.'
          + (own ? ' Θα χαθούν και όσα είχες σημειώσει ως έγιναν ή είχες μετακινήσει για αυτή.' : '') + ' Αν άλλαξε μόνο η ημερομηνία, πάτα «Άκυρο» και μετά «Άλλαξε την εξέταση».' }),
        n('button', { class: 'quiet small', type: 'button', text: 'Ναι, αφαίρεσέ την', on: { click: () => change(view, 'said', async step => {
          const now = await freshExams(ctx, slug);
          readPlan(await ctx.data.readJson(slug, 'plan.json'));
          if (!now.some(e => e.id === x.id)) return;
          await ctx.shared.saveExams(slug, now.filter(e => e.id !== x.id));
          step.wrote = true; step.partial = 'Η εξέταση αφαιρέθηκε, αλλά όσα είχες σημειώσει για αυτή έμειναν γραμμένα.';
          const keep = d => d.exam !== x.id;
          await savePlan(ctx, slug, p => { if (p.missing) return false; p.seq = Math.max(p.seq, examNum(x.id)); p.done = p.done.filter(keep); p.moved = p.moved.filter(keep); p.began = p.began.filter(keep); });
        }, 'Η εξέταση αφαιρέθηκε.') } }),
        n('button', { class: 'quiet small', type: 'button', text: 'Άκυρο', on: { click: () => { sure.replaceWith(ask); ask.focus(); } } })]);
      ask.replaceWith(sure); sure.querySelector('button').focus();
    } } });
    li.append(edit, ask);
    return li;
  }

  function courseBox(view, L) {
    const { n, ctx } = view, c = L.c, slug = c.slug;
    const box = n('section', { class: 'box m-plan-course', 'data-course': slug }, [n('h2', { text: c.title })]);
    if (L.error) {
      box.append(ctx.ui.errorLine(L.error), n('p', { class: 'note', text: 'Όσο το αρχείο δεν διαβάζεται, το πλάνο αυτού του μαθήματος δεν φαίνεται και δεν αλλάζει.' }));
      return box;
    }
    // the exams
    if (L.exams.length) {
      const list = n('ul', { class: 'm-plan-lines m-plan-exams' });
      for (const x of L.exams) list.append(examLine(view, L, x));
      box.append(list);
    } else box.append(n('p', { class: 'note', text: 'Δεν έχεις γράψει ακόμη ημερομηνία εξέτασης για αυτό το μάθημα. Το πλάνο του φτιάχνεται μόλις τη γράψεις.' }));

    // the plan
    const lay = L.lay;
    if (L.exams.length && !L.plan.on) {
      box.append(n('p', { class: 'note', text: 'Το πλάνο αυτού του μαθήματος είναι κλειστό.' }),
        n('div', { class: 'row' }, [n('button', { class: 'quiet', type: 'button', text: 'Άνοιξε το πλάνο', 'data-k': 'on:' + slug, on: { click: () => change(view, 'off:' + slug, () => savePlan(ctx, slug, p => {
          p.on = true;                              // opened again: the spread starts from today
          p.began = p.began.filter(b => !L.exams.some(x => x.id === b.exam)).concat(L.exams.map(x => ({ exam: x.id, when: ctx.today() })));
        }), 'Το πλάνο άνοιξε.') } })]));
    } else if (L.exams.length && !L.next) {
      box.append(n('p', { class: 'note', text: 'Όλες οι εξετάσεις που έχεις γράψει έχουν περάσει. Γράψε την επόμενη για να φτιαχτεί πλάνο.' }));
    } else if (lay) {
      box.append(n('h2', { class: 'sec', text: 'Ως την εξέταση: ' + lay.exam.title + ', ' + shortDay(lay.E) }));
      if (L.exams.filter(x => x.date >= ctx.today()).length > 1) box.append(n('p', { class: 'note', text: 'Το πλάνο είναι για την πιο κοντινή εξέταση.' }));
      for (const text of L.sig.notes) box.append(n('p', { class: 'note', text: text }));
      if (!lay.scope.length) box.append(n('p', { class: 'empty', text: c.lectures.length ? 'Οι διαλέξεις που είχες διαλέξει για αυτή την εξέταση δεν υπάρχουν πια στον φάκελο του μαθήματος. Με το «Άλλαξε την εξέταση» διαλέγεις ξανά.'
        : 'Αυτό το μάθημα δεν έχει ακόμη διαλέξεις για να μοιραστούν στις ημέρες.' }));
      else if (lay.D < 1) box.append(n('p', { class: 'note', text: 'Η εξέταση είναι σήμερα.' }));
      else {
        if (!lay.items.length) box.append(n('p', { class: 'note', text: 'Πέρασες όλες τις διαλέξεις αυτής της εξέτασης. ' + (lay.D === 1 ? 'Μένει μία ημέρα' : 'Μένουν ' + lay.D + ' ημέρες') + ' για επανάληψη.' }));
        if (L.behind) box.append(n('p', { class: 'note m-plan-respread', text: 'Το πλάνο μοιράστηκε ξανά από σήμερα στις ημέρες που μένουν. Με το μοίρασμα της ' + plainDay(L.behind.since) + ' '
          + (L.behind.due === 1 ? 'θα είχε τελειώσει ως χθες 1 διάλεξη' : 'θα είχαν τελειώσει ως χθες ' + L.behind.due + ' διαλέξεις') + '· με «Έγινε» ' + (L.behind.done ? 'έχεις σημειώσει ' + L.behind.done : 'δεν έχεις σημειώσει καμία') + '.' }));
        if (lay.crowded) box.append(n('p', { class: 'note m-plan-crowded', text: 'Οι διαλέξεις που μένουν είναι περισσότερες από τις ημέρες για νέα ύλη (' + many(lay.crowded.lectures, 'διάλεξη', 'διαλέξεις') + ' σε ' + many(lay.crowded.days, 'ημέρα', 'ημέρες')
          + '), γι’ αυτό κάποια ημέρα έχει πάνω από μία.' }));
        if (L.sharing.length) box.append(n('p', { class: 'note m-plan-shared', text: 'Τις ίδιες ημέρες τρέχει και το πλάνο ' + (L.sharing.length === 1 ? 'του μαθήματος ' : 'των μαθημάτων ') + L.sharing.map(s => '«' + s.title + '» (ως ' + shortDay(s.to) + ')').join(', ')
          + '. Αυτές οι ημέρες μοιράζονται ανάμεσα στα μαθήματα, γι’ αυτό εδώ έχουν λιγότερες διαφάνειες.' }));
        const list = n('div', { class: 'm-plan-list' });
        for (const week of weeksOf(lay)) {
          list.append(n('h3', { class: 'm-plan-week', text: week.name }));
          for (const r of week.rows) {
            const s = r.seg;
            if (r.cont) list.append(n('div', { class: 'm-plan-item m-plan-cont', 'data-cont': s.x ? s.x.l.slug : 'revision' }, [n('span', { class: 'm-plan-when', text: contWhen(r) }),
              n('div', { class: 'm-plan-what' }, [n('span', { text: s.x ? lecName(s.x.l) : 'Επανάληψη' }), n('span', { class: 'note', text: 'συνεχίζεται' + (r.part ? ' · ' + slidesText(r.part) : '') })])]));
            else if (s.x) list.append(planRow(view, L, s.x, 'plan'));
            else if (s.rev) list.append(n('div', { class: 'm-plan-item' }, [n('span', { class: 'm-plan-when', text: whenOf(lay, s.from, s.to) }),
              n('div', { class: 'm-plan-what' }, [n('b', { text: 'Επανάληψη' }), n('span', { class: 'note', text: s.rev.first.length ? 'Ξεκίνα από: ' + s.rev.first.map(x => lecName(x.l)).join(' · ') : 'Όλες οι διαλέξεις, με τη σειρά τους.' })])]));
            else list.append(n('div', { class: 'm-plan-item' }, [n('span', { class: 'm-plan-when', text: shortDay(lay.E) }), n('div', { class: 'm-plan-what' }, [n('b', { text: lay.exam.title })])]));
          }
        }
        box.append(list);
      }
      if (lay.done.length) {
        const done = n('ul', { class: 'm-plan-lines m-plan-done' });
        for (const x of lay.done) done.append(n('li', { 'data-lecture': x.l.slug }, [
          n('button', { class: 'm-plan-lec', type: 'button', text: lecName(x.l), on: { click: () => ctx.go({ kind: 'lecture', course: slug, lecture: x.l.slug }) } }),
          n('span', { class: 'note', text: 'έγινε ' + onDay(dayNum(x.done)) }),
          n('button', { class: 'quiet small', type: 'button', text: 'Αναίρεση', 'data-k': 'planundo:' + slug + ':' + x.l.slug, 'aria-label': 'Αναίρεση: ' + lecName(x.l), on: { click: () => change(view, 'plandone:' + slug + ':' + x.l.slug, () => savePlan(ctx, slug, p => { p.done = p.done.filter(d => !(d.exam === lay.exam.id && d.lecture === x.l.slug)); }), 'Η διάλεξη γύρισε στο πλάνο.') } })]));
        box.append(n('h2', { class: 'sec', text: 'Έγιναν' }), done);
      }
      box.append(n('div', { class: 'row' }, [n('button', { class: 'quiet', type: 'button', text: 'Κλείσε το πλάνο', 'data-k': 'off:' + slug, on: { click: () => change(view, 'on:' + slug, () => savePlan(ctx, slug, p => { p.on = false; }), 'Το πλάνο έκλεισε. Οι ημερομηνίες και ό,τι είχες σημειώσει έμειναν.') } })]));
    }
    box.append(examForm(view, L, null));
    return box;
  }

  function planDoc(view, loaded) {
    const today = view.ctx.today(), out = ['# Πλάνο μελέτης', '', 'Όπως ήταν ' + onDay(dayNum(today)) + '.', ''];
    for (const L of loaded) {
      if (!L.lay) continue;
      const lay = L.lay;
      out.push('## ' + L.c.title, '', lay.exam.title + ': ' + longDay(lay.E) + ' (' + inDays(lay.D) + ')', '');
      for (const week of weeksOf(lay)) {
        out.push('### ' + week.name, '');
        for (const r of week.rows) {
          const s = r.seg, x = s.x;
          if (r.cont) out.push('- συνεχίζεται ' + contWhen(r) + ': ' + (x ? lecName(x.l) + (r.part ? ', ' + slidesText(r.part) : '') : 'Επανάληψη'));
          else if (x) out.push('- ' + whenOf(lay, x.start, x.end) + ': ' + lecName(x.l) + (x.l.pages ? ' (' + many(x.l.pages, 'διαφάνεια', 'διαφάνειες') + (r.part ? ', αυτή την εβδομάδα ' + slidesText(r.part) : '') + ')' : '') + (x.why.length ? '. Ενδείξεις: ' + x.why.join(' · ') : ''));
          else if (s.rev) out.push('- ' + whenOf(lay, s.from, s.to) + ': Επανάληψη');
          else out.push('- ' + shortDay(lay.E) + ': ' + lay.exam.title);
        }
        out.push('');
      }
      for (const x of lay.done) out.push('- Έγινε ' + onDay(dayNum(x.done)) + ': ' + lecName(x.l));
      out.push('');
    }
    return out.join('\n');
  }

  async function drawPlan(view, key, message) {
    const { n, ctx } = view, my = ++view.seq;
    const loaded = await loadPlans(ctx, view.courses, c => view.here.includes(c));
    if (ctx.signal.aborted || my !== view.seq || view.tab !== 'plan') return;
    const T = dayNum(ctx.today()), body = view.body;
    body.textContent = '';
    view.said.textContent = message || '';
    body.append(ctx.ui.budgetLine(0));

    // today: the course whose exam is nearest first
    const live = loaded.filter(L => L.lay), today = n('div', { class: 'm-plan-list', id: 'm-plan-today' });
    let slides = 0, counted = 0, rows = 0;
    for (const L of live.slice().sort((a, b) => a.lay.D - b.lay.D)) {
      for (const x of L.lay.items) if (x.start === T) {
        today.append(planRow(view, L, x, 'today')); rows += 1;
        const p = L.lay.portion(x, T, T);
        if (p) { slides += p.to - p.from + 1; counted += 1; }
      }
      for (const x of L.lay.done) if (x.done === ctx.today()) today.append(n('div', { class: 'm-plan-item', 'data-lecture': x.l.slug }, [n('span', { class: 'm-plan-when', text: 'Έγινε σήμερα' }), n('div', { class: 'm-plan-what' }, [
        n('span', { text: (view.here.length > 1 ? L.c.title + ' · ' : '') + lecName(x.l) }),
        n('div', { class: 'm-plan-acts' }, [n('button', { class: 'quiet small', type: 'button', text: 'Αναίρεση', 'data-k': 'todayundo:' + L.c.slug + ':' + x.l.slug, 'aria-label': 'Αναίρεση: ' + lecName(x.l), on: { click: () => change(view, 'todaydone:' + L.c.slug + ':' + x.l.slug, () => savePlan(ctx, L.c.slug, p => { p.done = p.done.filter(d => !(d.exam === L.lay.exam.id && d.lecture === x.l.slug)); }), 'Η διάλεξη γύρισε στο πλάνο.') } })])])]));
      if (L.lay.D === 0) today.append(n('div', { class: 'm-plan-item' }, [n('span', { class: 'm-plan-when', text: 'Σήμερα' }), n('div', { class: 'm-plan-what' }, [n('b', { text: (view.here.length > 1 ? L.c.title + ' · ' : '') + L.lay.exam.title })])]));
    }
    body.append(n('h2', { class: 'sec', text: 'Σήμερα, ' + longDay(T) }));
    if (today.childElementCount) body.append(today);
    else body.append(n('p', { class: 'empty', text: live.length ? 'Δεν έχει μπει κάτι για σήμερα.' : 'Δεν έχεις ανοιχτό πλάνο. Γράψε πιο κάτω την ημερομηνία μιας εξέτασης και το πλάνο της φτιάχνεται εδώ, χωρίς αίτημα στο Claude.' }));
    if (rows > 1 && counted === rows) body.append(n('p', { class: 'note', id: 'm-plan-load', text: 'Για σήμερα μαζί: περίπου ' + many(slides, 'διαφάνεια', 'διαφάνειες') + ' από ' + rows + ' διαλέξεις.' }));
    if (live.some(L => L.lay.items.some(x => x.why.length))) body.append(n('p', { class: 'note', text: 'Οι διαλέξεις με ενδείξεις (απαντήσεις που δεν ήξερες, ερωτήσεις σε παλιά θέματα, δικά σου SOS) μπαίνουν πιο μπροστά.' }));

    // each course
    body.append(n('h2', { class: 'sec', text: view.here.length > 1 ? 'Τα μαθήματά σου' : 'Το μάθημα' }));
    for (const L of loaded) body.append(courseBox(view, L));
    if (live.length) body.append(n('div', { class: 'row' }, [ctx.ui.exporter({ title: 'Πλάνο μελέτης', name: 'plano-meletis', md: planDoc(view, loaded) })]));
    focusKey(body, key, view.said);
  }

  // ===================================================================================================================
  // «Συνδέσεις»
  // ===================================================================================================================
  // A term as it is compared: no accents, no case, final sigma as sigma, Latin capitals that look Greek read as Greek
  // inside a Greek word (Β-αποκλειστές typed with a Latin B), punctuation as spaces.
  const LOOK = { A: 'Α', B: 'Β', E: 'Ε', H: 'Η', I: 'Ι', K: 'Κ', M: 'Μ', N: 'Ν', O: 'Ο', P: 'Ρ', T: 'Τ', X: 'Χ', Y: 'Υ', Z: 'Ζ' };
  const fold = s => String(s).split(/(\s+)/).map(tok => /[\u0370-\u03ff\u1f00-\u1fff]/.test(tok) ? tok.replace(/[ABEHIKMNOPTXYZ]/g, ch => LOOK[ch]) : tok).join('')
    .toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ς/g, 'σ').replace(/[\u2010-\u2015]/g, '-')
    .replace(/[«»"“”'’`.·;:!?()\[\]{}<>]/g, ' ').replace(/\s+/g, ' ').trim();
  // The common endings fall off words of five letters or more, so that «καρδιακή ανεπάρκεια» is found as «καρδιακής
  // ανεπάρκειας» and «οίδημα» as «οιδήματος». Light on purpose: it knows no irregular forms.
  const ENDS = ['ματοσ', 'ματων', 'ματα', 'εωσ', 'εων', 'εισ', 'ουσ', 'μα', 'ων', 'ου', 'οσ', 'εσ', 'ασ', 'ησ', 'ισ', 'υσ', 'οι', 'αι', 'α', 'η', 'ο', 'ι', 'ε', 'υ', 'ω'];
  function stemWord(w) {
    if (w.length < 5) return w;
    if (/^[a-z]+$/.test(w)) return /[^s]s$/.test(w) ? w.slice(0, -1) : w;
    if (!/^[α-ω]+$/.test(w)) return w;
    for (const e of ENDS) if (w.endsWith(e) && w.length - e.length >= 3) return w.slice(0, -e.length);
    return w;
  }
  const stem = folded => folded.replace(/[\p{L}\p{N}]+/gu, stemWord);
  const ABBR = /^[A-ZΑ-Ω][A-ZΑ-Ω0-9-]{1,7}$/;
  // The forms one glossary cell gives: «heart failure (HF)» is "heart failure" and the abbreviation "HF";
  // «CABG, PCI» and «coronary heart disease / coronary artery disease» are two terms each; «systolic / diastolic HF» is one.
  // A form is "weak" (it never joins two terms by itself) when it is an abbreviation: one given in parentheses, or
  // capitals of up to five characters. A whole word in capitals (ΑΣΚΙΤΗΣ) is the word.
  function cellForms(cell) {
    const out = [], inner = [];
    const add = (raw, paren) => { raw = raw.trim(); const f = fold(raw); if (f.length >= 2 && !out.some(x => x.fold === f)) out.push({ fold: f, stem: stem(f), raw: raw, paren: paren, weak: paren || (ABBR.test(raw) && raw.length <= 5) || f.length < 3 }); };
    const main = String(cell || '').replace(/\(([^)]*)\)/g, (m, x) => { inner.push(x); return ' '; }).replace(/\s+/g, ' ').trim();
    if (main) {
      const bits = main.split(/\s+\/\s+|\s*,\s*/).map(x => x.trim()).filter(Boolean), words = bits.map(b => b.split(/\s+/).length);
      for (const b of bits.length > 1 && words.every(w => w === words[0]) ? bits : [main]) add(b, false);
    }
    for (const x of inner) for (const b of x.split(/\s*[,\/]\s*/)) if (ABBR.test(b.trim())) add(b, true);
    return out;
  }
  const esc = s => s.replace(/[.*+?^${}()|[\]\\\/]/g, '\\$&');
  const wordRe = (s, flags) => new RegExp('(?<![\\p{L}\\p{N}])' + esc(s) + '(?![\\p{L}\\p{N}])', flags);
  // Does a text hold one of a connection's forms: abbreviations as they are written, everything else by its folded stems.
  const holds = (res, raw) => { let s = null; return res.some(r => r.re.test(r.on === 'raw' ? raw : (s === null ? (s = stem(fold(raw))) : s))); };

  // Terms that only the outlines give: a lecture's title, or two to four words in a row that the outlines of two courses
  // share. Little words at the edges and the headings every course has («Κλινική εικόνα», «Θεραπεία») are not terms.
  const STOP = new Set(('ο η το οι τα του τησ των τον την τουσ τισ στο στη στην στον στα στουσ στισ σε με και για απο κατα προσ ωσ εναντι που να δεν ενα μια ενασ ειναι εχει ανα μεσω μετα πριν χωρισ υπο επι περι αν οπωσ οταν τι πωσ κα κλπ '
    + 'the of and in to a an for with or vs by on at').split(' '));
  const GENERIC = new Set(['κλινικη', 'εικονα', 'γενικα', 'μετρα', 'ορισμοσ', 'αιτια', 'αιτιολογια', 'διαγνωση', 'θεραπεια', 'ταξινομηση', 'επιδημιολογια', 'παθοφυσιολογια', 'προγνωση', 'εισαγωγη', 'συμπτωματα', 'σημεια', 'ευρηματα', 'εξεταση',
    'εργαστηριακα', 'διαφορικη', 'παραγοντεσ', 'κινδυνου', 'βασικα', 'κυρια', 'συνηθη', 'αντιμετωπιση', 'επιπλοκεσ', 'αγωγη', 'προληψη', 'μηχανισμοι', 'ελεγχοσ', 'απεικονιση', 'εκτιμηση', 'φυσιολογικα', 'παθολογικα', 'συχνα', 'σπανια',
    'ανασκοπηση', 'επαναληψη', 'περιληψη', 'στοιχεια', 'αρχεσ', 'ενδειξεισ', 'αντενδειξεισ', 'φαρμακα', 'λαθη', 'αναγνωση', 'συστηματικη', 'προτυπα', 'ειδη', 'τυποι', 'μορφεσ', 'σταδια', 'οξεια', 'χρονια'].map(stemWord));
  const SEGMENT = /[,;:·.()\[\]{}→←↔\/|–—!?«»"“”]+|\s-\s/;
  // A term found in a lecture's title says nothing by itself: the occurrence also carries the lines the outline writes
  // under that title (a few, clipped), for a request in which no slide of that lecture goes.
  const under = (o, line) => line.head ? o.lines.filter(x => !x.head).slice(0, 6).map(x => x.raw.slice(0, 240)) : [];
  function outlineTerms(outlines, covered) {
    const found = new Map();
    const put = (key, show, o, line, head) => {
      let p = found.get(key);
      if (!p) found.set(key, p = { key: key, show: show, size: key.split(' ').length, occ: [] });
      if (head) p.show = show;
      if (!p.occ.some(x => x.course === o.course && x.lecture === o.lecture)) p.occ.push({ course: o.course, lecture: o.lecture, n: null, from: 'outline', line: line.raw.slice(0, 240), head: !!line.head, rest: under(o, line) });
    };
    const term = t => !STOP.has(t[0].f) && !STOP.has(t[t.length - 1].f) && t.some(x => x.f.length >= 4) && !t.every(x => STOP.has(x.f) || GENERIC.has(x.s) || /^\d+$/.test(x.f));
    const titles = [];
    for (const o of outlines) for (const line of o.lines) {
      if (line.head) {                               // a lecture's title is a term as it stands
        const t = line.fold.split(' ').map(f => ({ f: f, s: stem(f) }));
        if (line.fold && term(t)) { put(line.stem, line.raw, o, line, true); titles.push(line.stem); }
      }
      for (const seg of line.raw.replace(/[*_`~#]/g, '').split(SEGMENT)) {
        const run = seg.trim().split(/\s+/).filter(Boolean).map(w => { const f = fold(w); return { raw: w, f: f, s: stem(f) }; });
        if (run.some(x => !x.f || x.f.includes(' '))) continue;
        for (let size = 2; size <= 4; size++) for (let i = 0; i + size <= run.length; i++) {
          const t = run.slice(i, i + size);
          if (term(t)) put(t.map(x => x.s).join(' '), t.map(x => x.raw).join(' '), o, line, false);
        }
      }
    }
    for (const key of new Set(titles)) {            // where else a lecture's title is written
      const re = wordRe(key, 'u');
      for (const o of outlines) for (const line of o.lines) if (re.test(line.stem)) put(key, line.raw, o, line, false);
    }
    const inside = (a, b) => (' ' + b + ' ').includes(' ' + a + ' ');
    const courses = p => [...new Set(p.occ.map(o => o.course))].sort().join('|');
    const out = [];
    for (const p of [...found.values()].filter(p => new Set(p.occ.map(o => o.course)).size >= 2 && !covered(p.key)).sort((a, b) => b.size - a.size || a.key.localeCompare(b.key, 'el'))) {
      if (out.some(q => inside(p.key, q.key) && courses(q) === courses(p))) continue;       // the longer wording of the same term is enough
      out.push(p);
      if (out.length >= 40) break;
    }
    return out;
  }

  // What Claude may not say here: what was said or stressed in class, and what is asked in the exam. It sees slides only.
  const CLAIMS = [
    /(?<!\p{L})(διδασκ(ων|οντ|ουσ)\p{L}*|καθηγητ\p{L}*)/u,
    /(?<!\p{L})(ειπε|ειπαν|ειπωθηκε|ειπωθηκαν|τονισε|τονισαν|τονιστηκε|επεσημανε|επισημανε|υπογραμμισε|ακουστηκε)(?!\p{L})/u,
    /στην παραδοση|στο αμφιθεατρο|την ωρα του μαθηματοσ|μεσα στο μαθημα/u,
    // «στις εξετάσεις» is the exam, unless the words that follow make it the tests of a patient (αίματος, ούρων, για τη διάγνωση, ρουτίνας…)
    /θα πεσ(ει|ουν)(?!\p{L})|πεφτ(ει|ουν) (παντα |συχνα |σιγουρα )?(στισ|στην|σε|ωσ) (εξετ|θεμα)|(?<![\p{L}\p{N}])sos(?![\p{L}\p{N}])|εξεταστεα|εκτοσ υλησ|θα εξεταστ|θα ζητηθ|θα ρωτηθ|στισ εξετασεισ(?! (του )?(αιματοσ|ουρων)| (για τη |για την |τησ )διαγνωσ| (ρουτινασ|απεικονισ|ελεγχου))|στην εξεταστικη|θεμα(τα)? (των )?εξετασ/u,
  ];
  // Whose slides they are is not what he said: «οι διαφάνειες του διδάσκοντα» (the app's common rules ask Claude to say
  // that general knowledge «εξετάζεται σε όσα γράφουν οι διαφάνειες του διδάσκοντα») is read as «οι διαφάνειες». Any
  // other mention of the lecturer in the same sentence, and every other pattern, still counts.
  const OWNED = /(?<!\p{L})(διαφανει\p{L}*|υλικο\p{L}*|σημειωσ\p{L}*|παρουσιασ\p{L}*) (του|τησ|των) (διδασκ(ων|οντ|ουσ)\p{L}*|καθηγητ\p{L}*)/gu;
  const claims = text => { const f = fold(text).replace(OWNED, '$1'); return CLAIMS.some(re => re.test(f)); };
  const LABEL = /(?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):?(?:\*\*)?\s*/g;
  const labelled = s => /Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο/.test(s);
  const unlabel = s => String(s).replace(LABEL, '').trim();
  // An explanation as it may be shown and kept. A sentence that speaks of the lecturer, the class or the exam is left
  // out wherever it stands and whatever slide it names; a "from the slides" sentence that carries the outside label is
  // moved under that label. Applied to a new answer and again to whatever a file holds.
  function screened(x) {
    let dropped = Number.isInteger(x.dropped) && x.dropped > 0 ? x.dropped : 0;
    const points = [], moved = [];
    for (const p of x.points) { if (claims(p.text)) dropped += 1; else if (labelled(p.text)) moved.push(unlabel(p.text)); else points.push(p); }
    for (const m of x.moved) { if (claims(m)) dropped += 1; else if (unlabel(m)) moved.push(unlabel(m)); }
    const kept = [];
    for (const s of unlabel(x.connection).split(/(?<=[.;!?…])\s+/)) { if (!s.trim()) continue; if (claims(s)) dropped += 1; else kept.push(s.trim()); }
    // unread: how many slides that hold the term were left out as unreadable when the explanation was asked for (kept only when not zero)
    return Object.assign({ made: x.made, points: points, moved: moved.slice(0, 12), connection: kept.join(' '), dropped: dropped }, Number.isInteger(x.unread) && x.unread > 0 ? { unread: x.unread } : {});
  }

  function readLinks(v) {
    if (v === null || v === undefined) return { links: [], missing: true };
    if (typeof v !== 'object' || Array.isArray(v) || v.format !== LINKS || !Array.isArray(v.links)) throw wrong('links.json');
    const links = [];
    v.links.forEach((e, at) => {                     // an entry that is not understood is not shown; `at` lets a save leave it where it is
      if (!(e && typeof e === 'object' && str(e.id) && Array.isArray(e.forms) && e.forms.every(str))) return;
      const x = e.explanation && typeof e.explanation === 'object' ? e.explanation : null;
      links.push({ at: at, id: e.id, term: str(e.term) ? e.term : '', latin: str(e.latin) ? e.latin : '', forms: e.forms.slice(0, 40), courses: Array.isArray(e.courses) ? e.courses.filter(str) : [], hidden: e.hidden === true, updated: str(e.updated) ? e.updated : '',
        explanation: x && str(x.connection) ? screened({ made: str(x.made) ? x.made : '', connection: x.connection, dropped: x.dropped, unread: x.unread,
          points: (Array.isArray(x.points) ? x.points : []).filter(p => p && str(p.course) && str(p.lecture) && Number.isInteger(p.slide) && str(p.text)).map(p => ({ course: p.course, lecture: p.lecture, slide: p.slide, text: p.text })),
          moved: (Array.isArray(x.moved) ? x.moved : []).filter(str) }) : null });
    });
    return { links: links };
  }
  const sameLink = (entry, conn) => entry.id.startsWith('abbr:') === conn.id.startsWith('abbr:') && entry.forms.some(f => conn.keys.includes(f));

  async function loadLinks(view) {
    const { ctx, courses, place } = view, errors = [], rows = [], outlines = [], files = new Map();
    for (const c of courses) {
      let gl, ol;
      // glossary.md and outline.md are only read here, so the line does not speak of a change
      try { gl = await ctx.glossary(c.slug); ol = await ctx.courseFile(c.slug, 'outline'); }
      catch (e) { errors.push((e && e.code === 'unreadable' && e.file ? 'Το αρχείο «' + e.file + '» δεν διαβάστηκε.' : ctx.say(e)) + ' Το μάθημα «' + c.title + '» έμεινε έξω από τις συνδέσεις.'); continue; }
      const byNum = num => c.lectures.find(l => Number(l.number) === Number(num)) || null;
      for (const g of gl) {
        const forms = cellForms(g.greek);
        for (const f of cellForms(g.latin)) if (!forms.some(x => x.fold === f.fold)) forms.push(f);
        if (!forms.length) continue;
        const src = [];
        String(g.source).replace(/Δ\s*(\d+)\s*σ\.\s*(\d+)/g, (m, a, b) => { const l = byNum(a); if (l && !src.some(s => s.lecture === l.slug && s.n === Number(b))) src.push({ lecture: l.slug, n: Number(b) }); return m; });
        rows.push({ course: c.slug, greek: g.greek, latin: g.latin, note: g.note, src: src, forms: forms });
      }
      if (ol !== null) for (const s of ctx.text.sections(ol)) {
        const m = s.level === 2 && /^Διάλεξη\s+(\d+)\s*[:.–-]?\s*(.*)$/.exec(s.title), l = m && byNum(m[1]);
        if (!l) continue;
        const line = (raw, head) => { const f = fold(raw); return { raw: raw, head: head, fold: f, stem: stem(f) }; };
        const title = ctx.text.plain(m[2]).trim(), lines = title ? [line(title, true)] : [];        // the heading is searched too
        for (const x of s.body.split('\n')) { const raw = ctx.text.plain(x).replace(/^\s*[-*]\s*/, '').replace(/\s*Σημειώσεις\s*$/, '').trim(); if (raw) lines.push(line(raw, false)); }
        outlines.push({ course: c.slug, lecture: l.slug, lines: lines });
      }
      try { files.set(c.slug, { v: readLinks(await ctx.data.readJson(c.slug, 'links.json')), error: null }); }
      catch (e) { files.set(c.slug, { v: null, error: e }); errors.push(ctx.say(e) + ' Οι εξηγήσεις που κρατιούνται στο μάθημα «' + c.title + '» δεν φαίνονται και δεν αλλάζουν.'); }
    }
    // rows that share a full form (by its stems) are one term
    const parent = rows.map((r, i) => i), find = i => parent[i] === i ? i : (parent[i] = find(parent[i]));
    const strong = new Map(), weak = new Map();
    rows.forEach((r, i) => { for (const f of r.forms) { if (f.weak) { if (!weak.has(f.fold)) weak.set(f.fold, { raw: f.raw, paren: true, rows: [] }); const w = weak.get(f.fold); w.rows.push(i); if (!f.paren) w.paren = false; } else if (strong.has(f.stem)) parent[find(i)] = find(strong.get(f.stem)); else strong.set(f.stem, i); } });
    // a short word in capitals in one course (ΣΟΚ) and the same word written out in another (σοκ) are the same word
    for (const [key, w] of weak) if (!w.paren && strong.has(stem(key))) for (const i of w.rows) parent[find(i)] = find(strong.get(stem(key)));
    const groups = new Map();
    rows.forEach((r, i) => { const g = find(i); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(r); });
    const conns = [];
    const make = (kind, list, key) => {
      const occ = [], forms = [];
      for (const r of list) {
        for (const f of r.forms) if (!forms.some(x => x.fold === f.fold)) forms.push(f);
        if (r.src.length) for (const s of r.src) occ.push({ course: r.course, lecture: s.lecture, n: s.n, from: 'glossary', row: r });
        else occ.push({ course: r.course, lecture: null, n: null, from: 'glossary', row: r });
      }
      const first = list.find(r => r.greek && r.latin) || list.find(r => r.greek) || list[0], keys = kind === 'abbr' ? ['abbr:' + key] : forms.filter(f => !f.weak).map(f => f.fold).sort();
      return { kind: kind, id: keys[0] || 'abbr:' + forms[0].fold, keys: keys.length ? keys : ['abbr:' + forms[0].fold], greek: kind === 'abbr' ? '' : first.greek, latin: kind === 'abbr' ? weak.get(key).raw : first.latin || (list.find(r => r.latin) || first).latin, forms: forms, occ: occ };
    };
    for (const list of groups.values()) {
      const conn = make('term', list);
      if (conn.id.startsWith('abbr:')) continue;                        // a row with nothing but an abbreviation: joined below, by the abbreviation
      conn.res = conn.forms.map(f => f.weak ? (ABBR.test(f.raw) ? { re: wordRe(f.raw, 'u'), on: 'raw' } : null) : { re: wordRe(f.stem, 'u'), on: 'stem' }).filter(Boolean);
      for (const o of outlines) {
        if (conn.occ.some(x => x.course === o.course && x.lecture === o.lecture)) continue;
        const line = o.lines.find(x => conn.res.some(r => r.re.test(r.on === 'raw' ? x.raw : x.stem)));
        if (line) conn.occ.push({ course: o.course, lecture: o.lecture, n: null, from: 'outline', line: line.raw.slice(0, 240), head: line.head, rest: under(o, line) });
      }
      conns.push(conn);
    }
    for (const [key, w] of weak) {
      const roots = new Set(w.rows.map(find)), list = w.rows.map(i => rows[i]);
      if (roots.size < 2 || new Set(list.map(r => r.course)).size < 2) continue;
      const conn = make('abbr', list, key);
      conn.res = [{ re: wordRe(w.raw, 'u'), on: 'raw' }];
      conns.push(conn);
    }
    // terms that no glossary has but the outlines of two courses share
    const stems = [...strong.keys()], within = (a, b) => (' ' + b + ' ').includes(' ' + a + ' ');
    for (const p of outlineTerms(outlines, key => stems.some(g => within(g, key) || within(key, g))))
      conns.push({ kind: 'outline', id: 'outline:' + p.key, keys: ['outline:' + p.key], greek: p.show, latin: '', forms: [{ fold: p.key, stem: p.key, raw: p.show, weak: false }], occ: p.occ, res: [{ re: wordRe(p.key, 'u'), on: 'stem' }] });
    const out = [];
    for (const conn of conns) {
      conn.courses = [...new Set(conn.occ.map(o => o.course))].sort();
      if (conn.courses.length < 2 || (place.course && !conn.courses.includes(place.course))) continue;
      conn.title = conn.greek ? conn.greek + (conn.latin ? ' · ' + conn.latin : '') : conn.latin;
      conn.file = conn.courses[0]; conn.saved = null;
      for (const [slug, f] of files) { const e = f.v && f.v.links.find(x => sameLink(x, conn)); if (e) { conn.file = slug; conn.saved = e; break; } }
      const f = files.get(conn.file);
      conn.writable = !!f && !f.error;
      // is there any slide of his that could go with a request? Without one the answer could only be general knowledge.
      conn.material = conn.occ.some(o => { const c = courses.find(k => k.slug === o.course), l = c && o.lecture && c.lectures.find(k => k.slug === o.lecture); return !!l && l.hasDigest; });
      out.push(conn);
    }
    out.sort((a, b) => a.title.localeCompare(b.title, 'el'));
    return { conns: out, errors: errors, withGlossary: new Set(rows.map(r => r.course)).size };
  }

  // One change to links.json of the course that holds a connection; changes of one view go one after the other.
  // Only this connection's entry is written anew: every other line of the file and every other entry stays as it was,
  // also what this module does not understand.
  function saveLink(view, conn, alter) {
    const { ctx } = view;
    const op = (view.chain || Promise.resolve()).then(() => ctx.data.updateJson(conn.file, 'links.json', old => {
      const f = readLinks(old), raw = old && Array.isArray(old.links) ? old.links.slice() : [];
      const cur = f.links.find(x => sameLink(x, conn)), e = cur ? Object.assign({}, cur) : { id: conn.id, hidden: false, explanation: null };
      alter(e);
      const entry = Object.assign({}, cur ? raw[cur.at] : {}, { id: e.id, term: conn.greek, latin: conn.latin, forms: conn.keys.slice(0, 40), courses: conn.courses, hidden: e.hidden === true, explanation: e.explanation || null, updated: ctx.today() });
      if (cur) raw[cur.at] = entry; else raw.push(entry);
      return Object.assign({}, old || {}, { format: LINKS, course: conn.file, updated: ctx.today(), links: raw.slice(-500) });
    })).then(v => { conn.saved = readLinks(v).links.find(x => sameLink(x, conn)) || null; });
    view.chain = op.catch(() => {});
    return op;
  }

  const clip = (s, max) => { s = String(s).replace(/\s+/g, ' ').trim(); return s.length > max ? s.slice(0, max).trimEnd() + '…' : s; };
  // The slides of his that hold the term (read here, no request): the ones the glossary rows name, and for a match in an
  // outline up to two slides of that lecture whose text has the term.
  async function gather(view, conn) {
    const { ctx } = view, slides = [], extra = [], unread = new Set();
    for (const o of conn.occ.slice(0, 12)) {
      const c = view.courses.find(k => k.slug === o.course), l = c && o.lecture && c.lectures.find(k => k.slug === o.lecture);
      if (!l) continue;
      if (o.from === 'outline') extra.push({ course: o.course, lecture: o.lecture, text: '### Από το περίγραμμα: ' + c.title + ', ' + lecName(l) + '\n- ' + o.line, rest: o.head && Array.isArray(o.rest) ? o.rest : [] });
      if (!l.hasDigest) continue;
      const key = o.course + '/' + o.lecture;
      if (!view.digests.has(key)) view.digests.set(key, await ctx.slides(o.course, o.lecture));
      // A slide the digest records as unreadable is not sent (how many is said beside the explanation); a remark of whoever
      // read a slide goes along as a remark.
      const every = view.digests.get(key), named = s => (o.n ? s.n === o.n : holds(conn.res, s.text + '\n' + s.figure)), all = every.filter(s => !s.unreadable);
      for (const s of every) if (s.unreadable && named(s)) unread.add(key + '#' + s.n);
      const pick = all.filter(named).slice(0, o.n ? 1 : 2);
      for (const s of pick) if (!slides.some(x => x.course === o.course && x.lecture === o.lecture && x.n === s.n)) slides.push({ course: o.course, lecture: o.lecture, number: l.number, n: s.n, title: c.title + ', ' + lecName(l),
        text: ctx.text.fit(s.text + (s.figure ? '\n\nΣχήμα: ' + s.figure : '') + (s.remark ? '\n\nΣημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): ' + s.remark : ''), 3000) });
    }
    // Of a lecture that has the term in its title and gives no slide, the title alone would be all Claude sees of that
    // course: the other lines of its outline section go along, said to be outline lines.
    const lines = extra.map(x => x.text + (x.rest.length && !slides.some(s => s.course === x.course && s.lecture === x.lecture)
      ? '\nΟ όρος είναι στον τίτλο αυτής της διάλεξης και δεν δόθηκε διαφάνειά της. Οι άλλες γραμμές του περιγράμματος για τη διάλεξη:\n' + x.rest.map(r => '- ' + r).join('\n') : ''));
    return { slides: slides, extra: lines, unread: unread.size };
  }
  const NO_SLIDE = 'Δεν βρέθηκε διαφάνειά σου που να γράφει αυτόν τον όρο, γι’ αυτό δεν έγινε αίτημα στο Claude.';
  // One request: what each course's slides say about the term (each sentence tied to a slide that was sent), and how they connect.
  async function explain(view, job, conn) {
    const { ctx } = view, lim = await ctx.limits(), found = await gather(view, conn);
    const course = slug => view.courses.find(c => c.slug === slug);
    if (!found.slides.length) { conn.material = false; throw halt(NO_SLIDE + (found.unread ? ' ' + ctx.SAID.unreadable(found.unread) : ''), 'no_material'); }
    const written = conn.courses.map(slug => '- ' + course(slug).title + ' [' + slug + ']: ' + ([...new Set(conn.occ.filter(o => o.course === slug && o.row).map(o => [o.row.greek, o.row.latin].filter(Boolean).join(' / ')))].join(' · ') || 'μόνο στο περίγραμμα'));
    const head = ['## Ο όρος', '«' + conn.title + '»', '', 'Όπως τον γράφει κάθε μάθημα:'].concat(written, ['', '## Το υλικό του φοιτητή όπου εμφανίζεται ο όρος']).join('\n');
    const task = (ex, outline) => ['## Τι ζητάω',
      'Ο ίδιος όρος υπάρχει σε περισσότερα από ένα μαθήματα του φοιτητή. Δούλεψε μόνο με το υλικό που δόθηκε παραπάνω.',
      '1. "points": μία έως τρεις σύντομες προτάσεις για κάθε μάθημα, που λένε τι γράφει η διαφάνεια για τον όρο. Κάθε πρόταση στηρίζεται σε ΜΙΑ διαφάνεια από όσες δόθηκαν και τη δηλώνει στα πεδία "course", "lecture" και "slide", ακριβώς όπως γράφονται στην επικεφαλίδα της. Πρόταση χωρίς διαφάνεια που δόθηκε δεν γράφεται· αν για ένα μάθημα δεν δόθηκε διαφάνεια, μη γράψεις πρόταση γι’ αυτό.',
      '2. "connection": δύο έως τέσσερις προτάσεις για το πώς δένουν μεταξύ τους όσα γράφει κάθε μάθημα για τον όρο, ώστε να τον μάθει μία φορά. Αυτό είναι δική σου σύνθεση και όχι λόγια των διαφανειών: ο φοιτητής θα το δει κάτω από την ένδειξη «Εκτός του υλικού σου:». Αν το υλικό δεν φτάνει για να φανεί σύνδεση, πες το καθαρά.',
      outline ? 'Οι γραμμές «Από το περίγραμμα» δεν είναι διαφάνειες: δεν στηρίζουν πρόταση των "points". Ό,τι παίρνεις από αυτές γράψ’ το μόνο στο "connection" και πες ότι το γράφει το περίγραμμα.' : '',
      'Πουθενά μη γράψεις τι είπε ή τι τόνισε ο διδάσκων, ούτε τι ζητείται στις εξετάσεις: βλέπεις μόνο τις διαφάνειες. Τέτοια πρόταση δεν θα κρατηθεί.',
      conn.kind === 'abbr' ? 'Προσοχή: στα μαθήματα ταιριάζει μόνο η συντομογραφία. Αν δεν σημαίνει το ίδιο σε όλα αυτά τα μαθήματα, γράψε το στο "connection".'
        : conn.kind === 'outline' ? 'Προσοχή: ο όρος βρέθηκε μόνο στα περιγράμματα των μαθημάτων. Αν δεν είναι το ίδιο πράγμα σε όλα αυτά τα μαθήματα, γράψε το στο "connection".' : '',
      'Όλα στα ελληνικά, σε φυσικό λόγο. Ό,τι γράφει μια διαφάνεια στα αγγλικά ή στα λατινικά απόδωσέ το στα ελληνικά και βάλε τον όρο της διαφάνειας σε παρένθεση την πρώτη φορά, όπως «εφιππεύουσα αορτή (overriding aorta)»· μη γράφεις ελληνική πρόταση με αγγλικές λέξεις στη μέση.' + (conn.kind === 'term' ? ' Για τον ίδιο τον όρο κράτα τη γραφή του γλωσσαρίου του, όπως δίνεται πιο πάνω.' : '')
        + ' Αν δεν ξέρεις καθιερωμένο ελληνικό όρο, άφησε τον αγγλικό όπως είναι και μην επινοήσεις άλλον. Οι συντομογραφίες (ΗΚΓ, Α/α θώρακος, NYHA) μένουν όπως τις γράφουν οι διαφάνειες.',
      'Απάντησε ΜΟΝΟ με JSON, χωρίς άλλο κείμενο, σε αυτή ακριβώς τη μορφή:',
      '{"points":[{"course":"' + ex.course + '","lecture":"' + ex.number + '","slide":' + ex.n + ',"text":"…"}],"connection":"…"}'].filter(Boolean).join('\n');
    // Slides go in one by one while they fit; only those that went count as "sent" when the answer is checked.
    const block = s => '### [course: ' + s.course + ' · lecture: ' + s.number + ' · slide: ' + s.n + '] ' + s.title + ', διαφάνεια ' + s.n + '\n' + s.text;
    let room = lim.maxPromptBytes - 24000 - ctx.text.bytes(head) - ctx.text.bytes(task(found.slides[0], true)) - 64;
    const sent = [], body = [];
    for (const s of found.slides) { const b = ctx.text.bytes(block(s)) + 1; if (b <= room) { sent.push(s); body.push(block(s)); room -= b; } }
    if (!sent.length) throw halt((ctx.SAID.error && ctx.SAID.error.prompt_too_large) || 'Το υλικό είναι πολύ μεγάλο για ένα αίτημα.', 'prompt_too_large');
    let outline = false;
    for (const x of found.extra) { const b = ctx.text.bytes(x) + 1; if (b <= room) { body.push(x); room -= b; outline = true; } }
    const v = await job.askJson(head + '\n' + body.join('\n') + '\n\n' + task(sent[0], outline), {
      check: x => !!x && typeof x === 'object' && !Array.isArray(x) && Array.isArray(x.points) && x.points.every(p => p && typeof p === 'object' && typeof p.text === 'string')
        && typeof x.connection === 'string' && x.connection.trim().length > 0 });
    // Never trusted: a sentence counts as "from his slides" only when it names a slide that was sent and says nothing of
    // the lecturer or the exam. The rest goes under «Εκτός του υλικού σου:» or is left out (screened).
    const points = [], moved = [];
    for (const p of v.points.slice(0, 12)) {
      const text = clip(p.text, 600);
      if (!text) continue;
      const hit = sent.find(s => s.course === p.course && Number(s.number) === Number(p.lecture) && s.n === Number(p.slide));
      if (hit) points.push({ course: hit.course, lecture: hit.lecture, slide: hit.n, text: text }); else moved.push(text);
    }
    const x = screened({ made: ctx.today(), points: points, moved: moved, connection: clip(v.connection, 2400), dropped: 0, unread: found.unread });
    if (!x.points.length && !x.moved.length && !x.connection) throw Object.assign(halt('Η απάντηση του Claude μιλούσε μόνο για το τι ειπώθηκε στο μάθημα ή τι ζητείται στις εξετάσεις, γι’ αυτό δεν κρατήθηκε. Δοκίμασε ξανά.', 'invalid_json'), { local: false });
    return x;
  }

  // One rule, for the screen and for the exported document, of which sentences stand beside a slide and which go under «Εκτός του υλικού σου:».
  function sorted(view, x) {
    const good = [], outside = [];
    for (const p of x.points) {
      const c = view.courses.find(k => k.slug === p.course), l = c && c.lectures.find(k => k.slug === p.lecture);
      if (l && p.slide >= 1 && (!l.pages || p.slide <= l.pages)) good.push({ p: p, c: c, l: l }); else outside.push(p.text);
    }
    return { good: good, outside: [x.connection].concat(outside, x.moved).filter(Boolean),
      dropped: x.dropped ? 'Το Claude έγραψε και ' + (x.dropped === 1 ? '1 πρόταση' : x.dropped + ' προτάσεις') + ' για το τι ειπώθηκε στο μάθημα ή τι ζητείται στις εξετάσεις· ' + (x.dropped === 1 ? 'δεν κρατήθηκε' : 'δεν κρατήθηκαν') + ', γιατί το Claude βλέπει μόνο τις διαφάνειές σου.' : '' };
  }
  const FROM_SLIDES = 'Από τις διαφάνειές σου, όπως τις συνόψισε το Claude. Άνοιξε τη διαφάνεια για να δεις τι γράφει η ίδια.';

  function drawExplanation(view, conn, box, x, unsaved) {
    const { n, ctx } = view;
    box.textContent = '';
    if (!x) return;
    const s = sorted(view, x);
    if (s.good.length) {
      const ul = n('ul', { class: 'm-plan-points' });
      for (const g of s.good) ul.append(n('li', {}, [g.p.text + ' ', ctx.ui.slideRef({ course: g.c.slug, lecture: g.l.slug, n: g.p.slide }, 'Δ' + g.l.number + ' σ. ' + g.p.slide), n('span', { class: 'note', text: ' ' + g.c.title })]));
      box.append(n('p', { class: 'note', text: FROM_SLIDES }), ul);
    }
    if (s.outside.length) box.append(ctx.ui.outside(s.outside.join('\n\n')));
    if (s.dropped) box.append(n('p', { class: 'note m-plan-dropped', text: s.dropped }));
    if (x.unread) box.append(n('p', { class: 'note m-plan-unread', text: ctx.SAID.unreadable(x.unread) }));
    box.append(n('p', { class: 'note', text: unsaved ? 'Η εξήγηση δεν αποθηκεύτηκε· θα χαθεί όταν φύγεις από εδώ.' : 'Εξήγηση του Claude' + (x.made && Number.isFinite(dayNum(x.made)) ? ', ' + plainDay(dayNum(x.made)) : '') + '. Ένα νέο αίτημα την αντικαθιστά.' }));
  }

  const WAIT = 'Περίμενε να τελειώσει το αίτημα που τρέχει.';
  const whyNot = conn => !conn.writable ? 'Το αρχείο «links.json» δεν διαβάστηκε, γι’ αυτό μια εξήγηση δεν θα μπορούσε να κρατηθεί.'
    : !conn.material ? 'Κανένα μάθημα δεν δίνει διαφάνεια για αυτόν τον όρο, γι’ αυτό δεν υπάρχει υλικό σου να σταλεί στο Claude.' : undefined;
  function lock(view, active, on) {
    view.busy = on;
    for (const h of view.runners) if (h.run !== active) h.set(on);
    for (const b of view.body.querySelectorAll('[data-lock]')) b.disabled = on || b.getAttribute('data-lock') === 'off';
  }

  function connFold(view, conn) {
    const { n, ctx } = view, name = slug => { const c = view.courses.find(x => x.slug === slug); return c ? c.title : slug; };
    const mark = n('span', { class: 'note', text: '' });
    const setMark = () => { mark.textContent = conn.courses.map(name).join(', ') + (conn.saved && conn.saved.explanation ? ' · με εξήγηση' : ''); };
    setMark();
    const body = n('div', { class: 'm-plan-body' }), fold = n('details', { class: 'fold m-plan-term', 'data-term': conn.id }, [n('summary', {}, [n('span', { text: conn.title }), mark]), body]);
    let built = false;
    const expl = n('div', { class: 'm-plan-body' });
    conn.refresh = unsaved => { setMark(); if (built) drawExplanation(view, conn, expl, unsaved || (conn.saved && conn.saved.explanation), !!unsaved); };
    const build = () => {
      if (built) return;
      built = true;
      if (conn.kind === 'abbr') body.append(n('p', { class: 'note', text: 'Ταιριάζει μόνο η σύντομη γραφή «' + conn.latin + '» (συντομογραφία ή μικρή λέξη με κεφαλαία). Δες αν είναι πράγματι ο ίδιος όρος σε αυτά τα μαθήματα.' }));
      if (conn.kind === 'outline') body.append(n('p', { class: 'note', text: 'Βρέθηκε στα περιγράμματα των μαθημάτων· κανένα γλωσσάρι δεν τον έχει. Δες αν είναι πράγματι το ίδιο σε αυτά τα μαθήματα.' }));
      for (const slug of conn.courses) {
        const c = view.courses.find(x => x.slug === slug), ul = n('ul', { class: 'm-plan-lines' });
        for (const o of conn.occ.filter(x => x.course === slug)) {
          const l = o.lecture && c.lectures.find(x => x.slug === o.lecture), li = n('li');
          if (l) li.append(n('button', { class: 'm-plan-lec', type: 'button', text: lecName(l), on: { click: () => ctx.go({ kind: 'lecture', course: slug, lecture: l.slug }) } }));
          if (l && o.n) li.append(ctx.ui.slideRef({ course: slug, lecture: l.slug, n: o.n }));
          if (o.from === 'glossary') li.append(n('span', { class: 'note', text: 'γλωσσάρι: ' + [o.row.greek, o.row.latin].filter(Boolean).join(' · ') + (o.row.note ? ' (' + o.row.note + ')' : '') }));
          else li.append(n('span', { class: 'note', text: (o.head ? 'περίγραμμα, τίτλος της διάλεξης: ' : 'περίγραμμα: ') + o.line }));
          ul.append(li);
        }
        body.append(n('p', {}, [n('b', { text: c.title })]), ul);
      }
      body.append(expl);
      drawExplanation(view, conn, expl, conn.saved && conn.saved.explanation, false);
      const run = ctx.ui.runner({ label: 'Εξήγησε τη σύνδεση', requests: 1, quiet: true, start: async job => {
        lock(view, run, true);
        try {
          const x = await explain(view, job, conn);
          if (ctx.signal.aborted) return '';
          try { await saveLink(view, conn, e => { e.explanation = x; }); } catch (e) { conn.refresh(x); throw e; }
          conn.refresh();
          return 'Η εξήγηση κρατήθηκε.';
        } finally { lock(view, run, false); h.set(view.busy); if (view.syncAll) view.syncAll(); }
      } });
      // off, with the reason, before the press: the file cannot be written, or there is no slide of his to send
      const h = { run: run, set: busy => { const why = whyNot(conn); run.setRequests(conn.material ? 1 : 0); run.setEnabled(!busy && !why, busy ? WAIT : why); } };
      view.runners.push(h);
      h.set(view.busy);
      const hide = n('button', { class: 'quiet small', type: 'button', text: 'Δεν είναι ο ίδιος όρος', 'data-lock': conn.writable ? 'on' : 'off', 'data-k': 'hide:' + conn.id, disabled: !conn.writable || view.busy, on: { click: async () => {
        view.err.textContent = '';
        try { await saveLink(view, conn, e => { e.hidden = true; }); } catch (e) { view.err.textContent = ctx.say(e); return; }
        if (!ctx.signal.aborted && view.tab === 'links') await drawLinks(view, 'hidden', 'Η σύνδεση κρύφτηκε. Τη βρίσκεις στις «Κρυμμένες».');
      } } });
      body.append(run.el, n('div', { class: 'row' }, [hide]));
    };
    // an answer that came but could not be saved is shown, open, marked as not saved
    conn.show = x => { build(); fold.open = true; drawExplanation(view, conn, expl, x, true); };
    fold.addEventListener('toggle', () => { if (fold.open) build(); });
    return fold;
  }

  function linksDoc(view, conns) {
    const out = ['# Συνδέσεις ανάμεσα στα μαθήματα', ''];
    const course = slug => view.courses.find(c => c.slug === slug);
    for (const conn of conns) {
      out.push('## ' + conn.title, '');
      for (const o of conn.occ) {
        const c = course(o.course), l = o.lecture && c.lectures.find(x => x.slug === o.lecture);
        out.push('- ' + c.title + (l ? ', ' + lecName(l) : '') + (o.n ? (l ? ' (' + c.slug + ' Δ' + l.number + ' σ. ' + o.n + ')' : ', σ. ' + o.n) : '') + (o.from === 'outline' ? ' (περίγραμμα)' : ' (γλωσσάρι)'));
      }
      const x = conn.saved && conn.saved.explanation;
      if (x) {
        const s = sorted(view, x);                  // the same split as on screen
        if (s.good.length) {
          out.push('', FROM_SLIDES, '');
          for (const g of s.good) out.push('- ' + g.c.title + ' (' + g.c.slug + ' Δ' + g.l.number + ' σ. ' + g.p.slide + '): ' + g.p.text);
        }
        if (s.outside.length) out.push('', 'Εκτός του υλικού σου: ' + s.outside.join(' '));
        if (s.dropped) out.push('', s.dropped);
        if (x.unread) out.push('', view.ctx.SAID.unreadable(x.unread));
        out.push('', 'Εξήγηση του Claude' + (x.made && Number.isFinite(dayNum(x.made)) ? ', ' + plainDay(dayNum(x.made)) : '') + '.');
      }
      out.push('');
    }
    return out.join('\n');
  }

  async function drawLinks(view, key, message) {
    const { n, ctx } = view, my = ++view.seq;
    let data;
    try { data = await loadLinks(view); } catch (e) { if (!ctx.signal.aborted && my === view.seq && view.tab === 'links') { view.body.textContent = ''; view.body.append(ctx.ui.errorLine(e)); } return; }
    if (ctx.signal.aborted || my !== view.seq || view.tab !== 'links') return;
    const body = view.body;
    body.textContent = '';
    view.said.textContent = message || '';
    view.runners = []; view.busy = false; view.syncAll = null;
    body.append(n('p', { class: 'note', text: 'Ο ίδιος όρος σε δύο ή περισσότερα μαθήματα, από τα γλωσσάρια και τα περιγράμματά σου. Το ταίριασμα γίνεται εδώ: δεν μετρούν τόνοι, κεφαλαία και οι συνηθισμένες καταλήξεις, και πιάνει τον ελληνικό, τον λατινικό και τον αγγλικό όρο.' }), ctx.ui.budgetLine(0));
    for (const text of data.errors) body.append(n('p', { class: 'error', role: 'alert', text: text }));
    const shown = data.conns.filter(c => !(c.saved && c.saved.hidden)), hidden = data.conns.filter(c => c.saved && c.saved.hidden);
    if (!data.conns.length) {
      body.append(n('p', { class: 'empty', text: view.courses.length < 2 ? 'Οι συνδέσεις θέλουν τουλάχιστον δύο μαθήματα. Προς το παρόν έχεις ένα.'
        : data.errors.length ? 'Με όσα διαβάστηκαν δεν βρέθηκε όρος που να υπάρχει σε δύο μαθήματα.'
        : data.withGlossary < 2 ? 'Οι συνδέσεις βγαίνουν από τα γλωσσάρια και τα περιγράμματα. Προς το παρόν μόνο ένα μάθημά σου έχει όρους στο γλωσσάρι του και τα περιγράμματα δεν έχουν κοινό όρο· θα φανούν εδώ μόλις γίνουν σημειώσεις και σε δεύτερο.'
          : 'Δεν βρέθηκε όρος που να υπάρχει σε δύο μαθήματα' + (view.place.course ? ' και να αφορά αυτό το μάθημα.' : '.') }));
      return;
    }
    body.append(n('h2', { class: 'sec', text: many(shown.length, 'όρος σε περισσότερα από ένα μαθήματα', 'όροι σε περισσότερα από ένα μαθήματα') }));
    const list = n('div', { class: 'm-plan-terms', id: 'm-plan-terms' });
    for (const conn of shown) list.append(connFold(view, conn));
    body.append(list);

    // «Εξαγωγή» is made again after every explanation that is kept, so the document always holds what the screen shows
    const exp = n('div', { class: 'row', id: 'm-plan-export' });
    const syncExport = () => { exp.textContent = ''; if (shown.length) exp.append(ctx.ui.exporter({ title: 'Συνδέσεις ανάμεσα στα μαθήματα', name: 'syndeseis', md: linksDoc(view, shown), where: { courses: 'all' } })); };

    // all of them, one after the other: a bounded run that keeps each explanation as it arrives
    const todo = () => shown.filter(c => c.writable && c.material && !(c.saved && c.saved.explanation)).slice(0, 8);
    if (shown.length) {
      const kept = n('p', { class: 'note', role: 'status', id: 'm-plan-kept', tabindex: '-1' }), slot = n('div'), none = n('p', { class: 'note', id: 'm-plan-none' });
      const all = ctx.ui.runner({ label: 'Εξήγησε όσες δεν έχουν εξήγηση', requests: todo().length, atMost: true, quiet: true, start: async job => {
        const queue = todo().slice(0, job.max);
        let made = 0, skipped = 0;
        kept.textContent = '';
        if (!queue.length) return '';
        lock(view, all, true);
        try {
          for (const conn of queue) {
            job.say('Σύνδεση ' + (made + skipped + 1) + ' από ' + queue.length + ': ' + clip(conn.title, 60) + '…');
            let x;
            try { x = await explain(view, job, conn); }
            catch (e) { if (e && e.local && (e.code === 'no_material' || e.code === 'prompt_too_large')) { skipped += 1; continue; } throw e; }   // nothing of his to send: no request, on to the next
            try { await saveLink(view, conn, e => { e.explanation = x; }); }
            catch (e) { if (!ctx.signal.aborted) { conn.show(x); e.unsaved = true; } throw e; }
            made += 1;
            if (!ctx.signal.aborted) conn.refresh();
          }
          kept.textContent = (made === 0 ? 'Δεν κρατήθηκε καμία εξήγηση.' : made === 1 ? 'Κρατήθηκε 1 εξήγηση.' : 'Κρατήθηκαν ' + made + ' εξηγήσεις.')
            + (skipped ? ' ' + (skipped === 1 ? 'Για 1 σύνδεση δεν έγινε αίτημα' : 'Για ' + skipped + ' συνδέσεις δεν έγινε αίτημα') + ', γιατί δεν βρέθηκε διαφάνειά σου που να γράφει τον όρο και να χωράει.' : '');
          return '';
        } catch (e) {
          if (!ctx.signal.aborted) kept.textContent = [made === 1 ? 'Η 1 εξήγηση που είχε γίνει έμεινε.' : made ? 'Οι ' + made + ' εξηγήσεις που είχαν γίνει έμειναν.' : '',
            e && e.unsaved ? 'Η εξήγηση που μόλις ήρθε δεν αποθηκεύτηκε· τη βλέπεις ανοιχτή πιο πάνω, ως μη αποθηκευμένη.' : ''].filter(Boolean).join(' ');
          throw e;
        } finally { lock(view, all, false); view.syncAll(); }
      } });
      // when nothing is left to ask, the button goes and one line says why
      view.syncAll = () => {
        const k = todo().length, had = slot.contains(document.activeElement);
        all.setRequests(k, true);
        if (k && !all.el.isConnected) slot.append(all.el);
        if (!k && all.el.isConnected) { all.el.remove(); if (had) kept.focus(); }
        none.textContent = k ? '' : shown.some(c => !(c.saved && c.saved.explanation)) ? 'Για τις συνδέσεις που μένουν χωρίς εξήγηση δεν γίνεται αίτημα: δεν έχουν διαφάνειά σου να σταλεί, ή το αρχείο τους δεν διαβάζεται.' : 'Όσες συνδέσεις φαίνονται έχουν ήδη εξήγηση.';
        none.hidden = !!k;
        syncExport();
      };
      view.runners.push({ run: all, set: busy => all.setEnabled(!busy, busy ? WAIT : undefined) });
      body.append(n('h2', { class: 'sec', text: 'Εξήγηση από το Claude' }),
        n('p', { class: 'note', text: 'Ένα αίτημα για κάθε σύνδεση που δεν έχει ακόμη εξήγηση, το πολύ 8 τη φορά. Κάθε εξήγηση κρατιέται μόλις έρθει.' }), slot, none, kept);
      view.syncAll();
    }
    if (hidden.length) {
      const ul = n('ul', { class: 'm-plan-lines' });
      for (const conn of hidden) ul.append(n('li', {}, [n('span', { text: conn.title }), n('button', { class: 'quiet small', type: 'button', text: 'Επανάφερε', 'aria-label': 'Επανάφερε: ' + conn.title, 'data-lock': conn.writable ? 'on' : 'off', disabled: !conn.writable, on: { click: async () => {
        view.err.textContent = '';
        try { await saveLink(view, conn, e => { e.hidden = false; }); } catch (e) { view.err.textContent = ctx.say(e); return; }
        if (!ctx.signal.aborted && view.tab === 'links') await drawLinks(view, 'hide:' + conn.id, 'Η σύνδεση φαίνεται ξανά.');
      } } })]));
      body.append(n('details', { class: 'fold' }, [n('summary', { text: 'Κρυμμένες (' + hidden.length + ')', 'data-k': 'hidden' }), n('p', { class: 'note', text: 'Όροι που είπες ότι δεν είναι οι ίδιοι στα μαθήματα.' }), ul]));
    }
    body.append(exp);
    focusKey(body, key, view.said);
  }

  // ===================================================================================================================
  async function render(el, ctx, place) {
    ctx.ui.styles(STYLE);
    const n = ctx.ui.node;
    el.append(n('h1', { text: TITLE }));
    let courses;
    try { courses = await ctx.courses(); } catch (e) { el.append(ctx.ui.errorLine(e)); return; }
    if (ctx.signal.aborted) return;
    const here = place.course ? courses.filter(c => c.slug === place.course) : courses;
    if (place.course && !here.length) { el.append(n('p', { class: 'empty', text: 'Αυτό το μάθημα δεν υπάρχει πια στον φάκελό σου.' })); return; }
    if (!courses.length) { el.append(n('p', { class: 'empty', text: 'Δεν υπάρχουν ακόμη μαθήματα στον φάκελό σου. Μόλις μπει το πρώτο, εδώ γράφεις την εξέτασή του και φτιάχνεται το πλάνο του.' })); return; }
    el.append(n('p', { class: 'sub', text: place.course ? here[0].title : 'Όλα τα μαθήματά σου' }));
    const wanted = place.args && (place.args.tab === 'links' || place.args.tab === 'plan') ? place.args.tab : ctx.local.get('tab');
    // view.tab is the tab that is chosen now: whatever finishes later (a save, a reading of files) draws only if it is still its tab
    const view = { el: el, ctx: ctx, place: place, n: n, courses: courses, here: here, seq: 0, tab: wanted === 'links' ? 'links' : 'plan', busy: false, runners: [], digests: new Map(), chain: null, planChain: Promise.resolve(), syncAll: null,
      body: n('div', { class: 'stack' }), said: n('p', { class: 'note m-plan-said', role: 'status', tabindex: '-1', id: 'm-plan-said' }), err: n('p', { class: 'error m-plan-said', role: 'alert', tabindex: '-1', id: 'm-plan-err' }) };
    const tabs = n('div', { class: 'tabs', role: 'group', 'aria-label': 'Τι θέλεις να δεις' });
    const show = async () => {
      const tab = view.tab;
      for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.getAttribute('data-tab') === tab));
      view.err.textContent = ''; view.said.textContent = '';
      ctx.local.set('tab', tab);
      try { await (tab === 'links' ? drawLinks(view) : drawPlan(view)); }
      catch (e) { if (!ctx.signal.aborted && view.tab === tab) { view.body.textContent = ''; view.body.append(ctx.ui.errorLine(e)); } }
    };
    for (const [key, label] of [['plan', 'Πλάνο'], ['links', 'Συνδέσεις']]) tabs.append(n('button', { class: 'tab', type: 'button', text: label, 'data-tab': key, 'aria-pressed': 'false', on: { click: () => {
      if (view.busy) { view.said.textContent = WAIT; return; }
      view.tab = key; show();
    } } }));
    el.append(tabs, view.said, view.err, view.body);
    await show();
  }

  // The quiet line on the card: the nearest exam of an open plan and what is on for today. Reads only.
  async function summary(ctx, place) {
    try {
      let best = null;
      for (const L of await loadPlans(ctx, await ctx.courses(), c => !place.course || c.slug === place.course)) if (L.lay && (!best || L.lay.D < best.lay.D)) best = L;
      if (!best) return null;
      const first = best.lay.items.find(x => x.start === best.lay.T);
      // What waits: the nearest exam and what is on for today; at home the course is named (ctx.text.cardLine).
      return { text: ctx.text.cardLine('Εξέταση ' + inDays(best.lay.D) + (first ? ' · σήμερα: Διάλεξη ' + first.l.number : ''), place.course ? [] : [best.c.title]) };
    } catch (e) { return null; }
  }

  window.StudyModules = window.StudyModules || [];
  window.StudyModules.push({ id: ID, title: TITLE, places: ['home', 'course'], render: render, summary: summary });
})();
