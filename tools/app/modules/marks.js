// marks.js: «Από το αμφιθέατρο». His own marks from class on the slides of a lecture: SOS, outside the exam
// material, not understood, and one line of what was said. The one thing the app can never know by itself.
//
// Entirely local: this module never asks Claude and has no job, no runner and no request line to wait for.
//
// What it writes: one file per course, my/courses/<course>/practice/marks/marks.json, the shared format
// "study-marks/1" of INTERFACE.md section 7.3 (full description and an example: modules/docs/marks.md):
//   { format, course, updated, marks: [{ lecture, slide, kind: sos | said | skip | unclear, note, when }] }
// - sos, skip, unclear: one entry while the mark is on, removed when it is turned off. Written with note ''.
// - said: his one-line note. One entry for a slide, removed when the line is emptied.
// A note found on an entry of another kind (written by hand, or by a later version) is read as part of the slide's
// note and is moved into the said entry the next time he changes that slide; nothing he wrote is dropped.
//
// How other modules read it: ctx.shared.marks(course), then filter by lecture:
//   const marks = (await ctx.shared.marks(course)).filter(m => m.lecture === lecture);
// The same, folded to one line for each slide, is the function marksOf on this module's object (at the end of the
// file): marksOf(ctx, course, lecture) -> [{ slide, sos, skip, unclear, note }].
// A mark is his own record («το σημείωσες εσύ»). It is never a fact about the lecturer and never sent to Claude as one.
//
// Saving: every change reads the file at that moment, changes the entries of one slide and writes it back
// (ctx.data.updateJson). Entries of other slides are written back exactly as they were read, also ones this version
// does not understand. A file that cannot be read, is not JSON, or is not in the format is never written.
// His line is saved on Enter, when he leaves the field, after a short pause in typing, and when the view closes.
// A line whose save fails after the view has closed is not dropped: it is kept (in memory, and in ctx.local under
// 'unsaved' so that it outlives the app being closed) and shown as his, with what went wrong, on every screen of
// this module until he saves it or says he does not want it.
(function () {
  'use strict';
  const ID = 'marks', FILE = 'marks.json', FORMAT = 'study-marks/1', NOTE_MAX = 300;
  const PAUSE = 1500;       // ms without a keystroke after which a typed line is saved
  const UNSAVED_MOST = 20;  // lines kept that could not be saved
  // The three marks that are on or off, in the order of the buttons.
  const KINDS = [
    { kind: 'sos', label: 'SOS' },
    { kind: 'skip', label: 'Εκτός ύλης' },
    { kind: 'unclear', label: 'Δεν το κατάλαβα' },
  ];
  const MINE = 'Δική μου σημείωση';
  const SAVED = 'Αποθηκεύτηκε.';
  const UNSAVED = 'Δεν έχει αποθηκευτεί ακόμη. Πάτα Enter.';
  const NO_SLIDE = 'Δεν υπάρχει τέτοια διαφάνεια σε αυτή τη διάλεξη.';
  const NO_LECTURE = 'Αυτή η διάλεξη δεν υπάρχει πια στον φάκελό σου.';
  const CSS = [
    '.m-marks-list { list-style: none; margin: 0; padding: 0; }',
    '.m-marks-item { display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: baseline; padding: 10px 0; border-top: 1px solid var(--line); }',
    '.m-marks-item[hidden] { display: none; }',
    '.m-marks-title { flex: 1 1 220px; min-width: 0; overflow-wrap: anywhere; }',
    '.m-marks-gone { font-weight: 600; overflow-wrap: anywhere; }',
    '.m-marks-mine { flex: 1 1 100%; margin: 0; padding: 2px 0 2px 10px; border-left: 3px solid var(--accent); overflow-wrap: anywhere; }',
    '.m-marks-mine b { font-weight: 600; font-size: 14px; color: var(--ink-soft); margin-right: 6px; }',
    '.m-marks-edit { flex: 1 1 100%; min-width: 0; display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; }',
    // His line: a visible label and a field that grows with the text, so that a whole note can be read where it is written.
    '.m-marks-noterow { flex: 1 1 100%; min-width: 0; display: flex; flex-wrap: wrap; gap: 2px 8px; align-items: flex-start; }',
    '.m-marks-noterow label { flex: none; font-size: 14px; color: var(--ink-soft); padding-top: 6px; }',
    '.m-marks-grow { flex: 1 1 220px; min-width: 0; display: grid; }',
    '.m-marks-grow::after, .m-marks-grow > .field { grid-area: 1 / 1 / 2 / 2; min-width: 0; margin: 0; font: inherit; line-height: 1.4; padding: 5px 10px; border: 1px solid transparent; white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.m-marks-grow::after { content: attr(data-text) " "; visibility: hidden; }',
    '.m-marks-grow > .field { width: 100%; min-height: 32px; resize: none; overflow: hidden; border-color: var(--line); }',
    // Beside an open slide the field stops growing after five lines and scrolls, so that the picture keeps its room.
    '.m-marks-inpanel .m-marks-grow::after, .m-marks-inpanel .m-marks-grow > .field { max-height: calc(7em + 12px); }',
    '.m-marks-inpanel .m-marks-grow::after { overflow: hidden; }',
    '.m-marks-inpanel .m-marks-grow > .field { overflow-y: auto; }',
    '.m-marks-status:empty, .m-marks-error:empty { display: none; }',
    '.m-marks-error { min-height: 0; }',
    '.m-marks-why { margin: 0; }',
    '.m-marks-unsaved { border: 1px solid var(--warn); border-radius: 8px; background: var(--warn-wash); padding: 8px 12px; margin: 0 0 10px; }',
    '.m-marks-unsaved[hidden] { display: none; }',
    '.m-marks-unsaved .m-marks-item:first-child { border-top: 0; }',
  ].join('\n');

  // Kept between calls, all of it safe to lose except `unsaved`, which is also in ctx.local: the order of the writes
  // of this file's views (one at a time), the views that are on screen now (so that a change made in the slide panel
  // shows in the list beside it), and the lines of his that could not be saved after their view had closed.
  let queue = Promise.resolve();
  const views = new Set();
  const unsaved = new Map();
  let unsavedRead = false;

  const oneLine = s => String(s === null || s === undefined ? '' : s).replace(/\s+/g, ' ').trim();
  const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const noteOf = list => list.filter(m => m.kind === 'said').concat(list.filter(m => m.kind !== 'said')).map(m => oneLine(m.note)).filter(Boolean).join(' · ');
  // What he marked on one slide, from that slide's entries.
  function stateOf(list) {
    const s = { sos: false, skip: false, unclear: false, note: noteOf(list) };
    for (const m of list) if (m.kind !== 'said') s[m.kind] = true;
    return s;
  }
  const slideState = (marks, at) => stateOf(marks.filter(m => m.lecture === at.lecture && m.slide === at.n));
  const marked = s => s.sos || s.skip || s.unclear || !!s.note;
  // Every slide that has something, as [{ lecture, n, state }].
  function bySlide(marks) {
    const map = new Map();
    for (const m of marks) {
      const key = m.lecture + '\n' + m.slide;
      if (!map.has(key)) map.set(key, { lecture: m.lecture, n: m.slide, list: [] });
      map.get(key).list.push(m);
    }
    return [...map.values()].map(e => ({ lecture: e.lecture, n: e.n, state: stateOf(e.list) })).filter(e => marked(e.state));
  }
  // «2 SOS · 1 που δεν κατάλαβες · 3 σημειώσεις»: plain counts, '' when there is nothing.
  function countsText(entries, waiting) {
    const k = { sos: 0, unclear: 0, note: 0, skip: 0 };
    for (const e of entries) { if (e.state.sos) k.sos += 1; if (e.state.unclear) k.unclear += 1; if (e.state.note) k.note += 1; if (e.state.skip) k.skip += 1; }
    return [k.sos && k.sos + ' SOS', k.unclear && k.unclear + ' που δεν κατάλαβες', k.note && count(k.note, 'σημείωση', 'σημειώσεις'), k.skip && k.skip + ' εκτός ύλης',
      waiting && count(waiting, 'σημείωση που δεν αποθηκεύτηκε', 'σημειώσεις που δεν αποθηκεύτηκαν')].filter(Boolean).join(' · ');
  }
  // A short name for a slide beside its reference: the first line of the slide's own words. In the digest a remark
  // of whoever read the slide stands in brackets or parentheses («[ετικέτες πάνω στην εικόνα]», «(καμία λέξη εκτός
  // από το υποσέλιδο)»); that is not the slide's text, so it is never shown as its name. '' when nothing is left.
  function titleOf(slide) {
    for (const raw of String((slide && slide.text) || '').split('\n')) {
      const line = raw.replace(/^[\s#>*•\-–|]+/, '').replace(/^(?:\[[^\]]*\]\s*)+/, '').replace(/[*_`|]+/g, ' ').replace(/\s+/g, ' ').trim();
      if (!line || /^\([^()]*\)$/.test(line) || /^\[[^\]]*\]$/.test(line)) continue;
      return line.length > 90 ? line.slice(0, 88).trimEnd() + '…' : line;
    }
    return '';
  }
  const mdSafe = s => String(s).replace(/([\\`*_\[\]<>#|])/g, '\\$1');

  // ----- Lines of his that could not be saved after their view had closed -----
  const keyOf = at => at.course + '\n' + at.lecture + '\n' + at.n;
  function waiting(ctx, course) {
    if (!unsavedRead) {                         // once: what an earlier run of the app left behind
      unsavedRead = true;
      const kept = ctx.local.get('unsaved');
      for (const d of Array.isArray(kept) ? kept : []) {
        const ok = d && typeof d.course === 'string' && typeof d.lecture === 'string' && Number.isInteger(d.n) && d.n >= 1 && typeof d.text === 'string' && oneLine(d.text);
        if (ok && !unsaved.has(keyOf(d))) unsaved.set(keyOf(d), { course: d.course, lecture: d.lecture, n: d.n, text: oneLine(d.text) });
      }
    }
    return [...unsaved.values()].filter(d => d.course === course);
  }
  function remember(ctx) {
    ctx.local.set('unsaved', unsaved.size ? [...unsaved.values()] : null);
  }
  function redraw(course) {
    for (const v of [...views]) { try { v.notice(course); } catch (e) { /* that view is going away */ } }
  }
  function hold(ctx, at, text) {
    if (!text) return;                          // an emptied line that was not saved: the note is still in the file
    waiting(ctx, at.course);
    unsaved.delete(keyOf(at));
    unsaved.set(keyOf(at), { course: at.course, lecture: at.lecture, n: at.n, text: text });
    while (unsaved.size > UNSAVED_MOST) unsaved.delete(unsaved.keys().next().value);
    remember(ctx); redraw(at.course);
  }
  function letGo(ctx, at, onlyText) {
    waiting(ctx, at.course);
    const d = unsaved.get(keyOf(at));
    if (!d || (onlyText !== undefined && d.text !== onlyText)) return;
    unsaved.delete(keyOf(at));
    remember(ctx); redraw(at.course);
  }

  // ----- Saving: read now, change one slide's entries, write. Nothing else in the file is touched. -----
  function notInFormat(ctx) {
    const said = ctx.SAID && ctx.SAID.error && typeof ctx.SAID.error.malformed === 'function' ? ctx.SAID.error.malformed(FILE)
      : 'Το αρχείο «' + FILE + '» δεν έχει τη μορφή που περιμένει η εφαρμογή, γι’ αυτό δεν άλλαξε τίποτα.';
    return Object.assign(new Error('malformed: ' + FILE), { code: 'malformed', file: FILE, said: said });
  }
  // edit(entries of this slide) returns its new entries, or null when there is nothing to change. Resolves the
  // marks as they now are on disk (the valid ones, as ctx.shared.marks gives them). The other views on screen are
  // told; with `all`, the view that asked too.
  function change(ctx, at, edit, all) {
    const run = async () => {
      let now = [];
      await ctx.data.updateJson(at.course, FILE, old => {
        if (old !== null && (typeof old !== 'object' || Array.isArray(old) || old.format !== FORMAT || !Array.isArray(old.marks))) throw notInFormat(ctx);
        const every = old ? old.marks : [];
        const valid = m => ctx.shared.validate('mark', m).length === 0;
        const here = m => valid(m) && m.lecture === at.lecture && m.slide === at.n;
        const next = edit(every.filter(here));
        if (!next) { now = every.filter(valid); return undefined; }
        if (!next.every(valid)) throw new Error('marks: an entry that is not in the format was about to be written');
        const first = every.findIndex(here), rest = every.filter(m => !here(m));
        rest.splice(first < 0 ? rest.length : first, 0, ...next);
        now = rest.filter(valid);
        return Object.assign({}, old || {}, { format: FORMAT, course: at.course, updated: ctx.today(), marks: rest });
      });
      return now;
    };
    const done = queue.then(run, run);
    queue = done.then(() => {}, () => {});
    return done.then(list => {
      for (const v of [...views]) if (all || v.ctx !== ctx) { try { v.refresh(at.course); } catch (e) { /* that view is going away */ } }
      return list;
    });
  }
  const entry = (ctx, at, kind, note) => ({ lecture: at.lecture, slide: at.n, kind: kind, note: note, when: ctx.today() });
  // Turn one mark on or off. A note that stood on the entry being removed moves to his note for the slide.
  function kindEdit(ctx, at, kind, on) {
    return mine => {
      const has = mine.filter(m => m.kind === kind);
      if (on) return has.length ? null : mine.concat([entry(ctx, at, kind, '')]);
      if (!has.length) return null;
      const rest = mine.filter(m => m.kind !== kind), carried = has.map(m => oneLine(m.note)).filter(Boolean);
      if (!carried.length) return rest;
      const said = rest.filter(m => m.kind === 'said').map(m => oneLine(m.note)).filter(Boolean);
      return rest.filter(m => m.kind !== 'said').concat([entry(ctx, at, 'said', said.concat(carried).join(' · '))]);
    };
  }
  // His one line for the slide: one said entry, or none when the line is empty.
  function noteEdit(ctx, at, text) {
    return mine => {
      if (noteOf(mine) === text) return null;
      const rest = mine.filter(m => m.kind !== 'said').map(m => oneLine(m.note) ? Object.assign({}, m, { note: '' }) : m);
      return text ? rest.concat([entry(ctx, at, 'said', text)]) : rest;
    };
  }
  // A line that had not been saved, saved later: it never replaces what the slide's note has become meanwhile.
  function lateEdit(ctx, at, text) {
    return mine => {
      const has = noteOf(mine);
      if (has === text || has.endsWith(' · ' + text)) return null;
      return noteEdit(ctx, at, has ? has + ' · ' + text : text)(mine);
    };
  }

  // The reference of a slide as something he can press, or as plain words with the reason when it leads nowhere.
  // lecture: the entry of ctx.courses(), or null when the folder is gone; pages: how many slides it is known to have.
  function refOf(ctx, course, lecture, slug, n, pages, short) {
    const node = ctx.ui.node, label = lecture ? (short ? '' : 'Δ' + lecture.number + ' ') + 'σ. ' + n : slug + ' σ. ' + n;
    if (!lecture) return { ok: false, el: node('span', { class: 'm-marks-gone', text: label }), why: NO_LECTURE };
    if (pages && n > pages) return { ok: false, el: node('span', { class: 'm-marks-gone', text: label }), why: NO_SLIDE };
    return { ok: true, el: short ? ctx.ui.slideRef({ course: course, lecture: slug, n: n }) : ctx.ui.slideRef({ course: course, lecture: slug, n: n }, label), why: '' };
  }

  // ----- The controls of one slide: three marks that are on or off, and his one line. Used in the slide panel and in the lecture's list. -----
  function editor(ctx, at, marks, opts) {
    const n = ctx.ui.node, o = opts || {};
    let cur = slideState(marks, at);                   // what the file says
    const want = { sos: cur.sos, skip: cur.skip, unclear: cur.unclear };      // what he last asked for: the buttons show this
    let busy = 0, lines = 0;                           // saves of this slide that are on their way: all of them, and those of his line
    let sent = cur.note;                               // his line as it was last sent to be saved
    let shown = cur.note;                              // what the field was last given; null while it holds a line whose save failed
    let timer = null;
    const status = n('span', { class: 'note m-marks-status', role: 'status' });
    const err = n('span', { class: 'error m-marks-error', role: 'alert' });
    const id = 'm-marks-note-' + (o.scope || 'list') + '-' + at.n;
    const input = n('textarea', { class: 'field', id: id, rows: '1', maxlength: NOTE_MAX, autocomplete: 'off',
      placeholder: 'Τι ειπώθηκε στο μάθημα, με δικά σου λόγια',
      'aria-label': o.scope === 'panel' ? null : MINE + ' για τη διαφάνεια ' + at.n });
    const grow = n('div', { class: 'm-marks-grow' }, [input]);
    const put = text => { input.value = text; grow.dataset.text = text; };
    put(cur.note);
    const follow = () => { for (const k of KINDS) want[k.kind] = cur[k.kind]; };
    // A press turns the mark to the opposite of what he last asked for, not of what the file said when the screen was
    // drawn: two quick presses are on and then off, in that order, whatever the speed of the disk.
    const buttons = KINDS.map(k => n('button', { class: 'tab small', type: 'button', 'aria-pressed': String(cur[k.kind]), text: k.label,
      on: { click: () => { want[k.kind] = !want[k.kind]; paint(); save(kindEdit(ctx, at, k.kind, want[k.kind])); } } }));
    // The field follows the file only while it still holds what it was given, and never while a save of his line is on its way.
    const paint = () => {
      buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(want[KINDS[i].kind])));
      if (lines) return;
      if (oneLine(input.value) === shown && shown !== cur.note) put(cur.note);
      if (oneLine(input.value) === cur.note) shown = cur.note;
    };
    const set = list => { cur = slideState(list, at); if (!busy) follow(); paint(); };
    function save(edit, line) {
      busy += 1;
      if (line !== undefined) lines += 1;
      return change(ctx, at, edit).then(list => {
        busy -= 1;
        if (line !== undefined) { lines -= 1; letGo(ctx, at, line); }
        if (ctx.signal.aborted) return;
        err.textContent = ''; set(list);
        status.textContent = oneLine(input.value) === cur.note ? SAVED : UNSAVED;
        if (o.onSaved) o.onSaved(list);
      }, e => {
        busy -= 1;
        if (line !== undefined) {
          lines -= 1;
          if (shown === line) shown = null;                  // the field keeps what he typed
          if (ctx.signal.aborted) hold(ctx, at, line);       // nobody is looking at this field any more: keep the line and say so on the next screen
        }
        if (ctx.signal.aborted) return;
        if (!busy) follow();
        paint(); status.textContent = ''; err.textContent = ctx.say(e);
      });
    }
    // The line is saved when he presses Enter, when he leaves the field, after a pause in typing, and when the view
    // closes with the line still unsaved. It is compared with the last text sent, so that a line he changes again
    // before the first save has come back is saved as he left it.
    const commit = () => {
      if (timer) { clearTimeout(timer); timer = null; }
      const text = oneLine(input.value);
      if (text === (lines ? sent : cur.note)) return;
      sent = text; shown = text;
      save(noteEdit(ctx, at, text), text);
    };
    input.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); commit(); } });
    input.addEventListener('change', commit);
    input.addEventListener('input', () => {
      if (/[\r\n]/.test(input.value)) input.value = input.value.replace(/\s*[\r\n]+\s*/g, ' ');       // pasted lines: it is one line
      grow.dataset.text = input.value;
      err.textContent = ''; status.textContent = oneLine(input.value) === cur.note ? '' : UNSAVED;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => { timer = null; if (!ctx.signal.aborted) commit(); }, PAUSE);
    });
    const el = n('div', { class: 'm-marks-edit' + (o.scope === 'panel' ? ' m-marks-inpanel' : '') }, [
      n('div', { class: 'chips', role: 'group', 'aria-label': 'Τι σημείωσες εσύ για τη διαφάνεια ' + at.n }, buttons),
      n('div', { class: 'm-marks-noterow' }, [n('label', { for: id, text: MINE }), grow]),
      status, err]);
    return { el: el, set: set, flush: commit, state: () => cur };
  }

  // What could not be saved, on every screen of the module: the line as his, the slide it belongs to, and two
  // buttons. Nothing is tried again by itself.
  function unsavedBox(ctx, course) {
    const n = ctx.ui.node, box = n('div', { class: 'm-marks-unsaved', hidden: true });      // it becomes an alert when it has something to say
    let turn = 0;
    const draw = async () => {
      const my = ++turn, list = waiting(ctx, course);
      if (!list.length) { box.replaceChildren(); box.hidden = true; box.removeAttribute('role'); return; }
      let lectures = [];
      try { const c = (await ctx.courses()).find(x => x.slug === course); lectures = c ? c.lectures : []; } catch (e) { /* the references are then plain words */ }
      if (my !== turn || ctx.signal.aborted) return;
      const items = list.map(d => {
        const at = { course: course, lecture: d.lecture, n: d.n }, l = lectures.find(x => x.slug === d.lecture) || null;
        const ref = refOf(ctx, course, l, d.lecture, d.n, l ? l.pages : 0, false);
        const err = n('span', { class: 'error m-marks-error', role: 'alert' });
        const keep = n('button', { class: 'quiet small', type: 'button', text: 'Αποθήκευση τώρα', on: { click: () => {
          keep.disabled = true; err.textContent = '';
          change(ctx, at, lateEdit(ctx, at, d.text), true).then(() => letGo(ctx, at, d.text),
            e => { keep.disabled = false; if (!ctx.signal.aborted) err.textContent = ctx.say(e); });
        } } });
        const drop = n('button', { class: 'quiet small', type: 'button', text: 'Δεν τη θέλω πια', on: { click: () => letGo(ctx, at, d.text) } });
        return n('li', { class: 'm-marks-item' }, [ref.el, ref.why ? n('span', { class: 'note m-marks-title', text: ref.why }) : null,
          n('p', { class: 'm-marks-mine' }, [n('b', { text: MINE + ':' }), d.text]), n('div', { class: 'row' }, [keep, drop]), err]);
      });
      box.replaceChildren(
        n('p', { class: 'error m-marks-why', text: list.length === 1 ? 'Μια σημείωσή σου δεν αποθηκεύτηκε στο αρχείο. Δεν χάθηκε, είναι εδώ:' : list.length + ' σημειώσεις σου δεν αποθηκεύτηκαν στο αρχείο. Δεν χάθηκαν, είναι εδώ:' }),
        n('ul', { class: 'm-marks-list' }, items));
      box.setAttribute('role', 'alert'); box.hidden = false;
    };
    return { el: box, draw: draw };
  }
  // A view that is on screen hears of changes made by another one (the slide panel beside a list) and of lines that
  // could not be saved, and saves a line still being typed when it closes.
  function live(ctx, course, o) {
    const mine = c => c === course && !ctx.signal.aborted;
    const me = { ctx: ctx, refresh: c => { if (mine(c) && o.reload) o.reload(); }, notice: c => { if (mine(c) && o.notice) o.notice(); } };
    views.add(me);
    ctx.onLeave(() => { views.delete(me); if (o.flush) o.flush(); });
  }

  const head = (ctx, sub) => [ctx.ui.node('h1', { text: 'Από το αμφιθέατρο' }), sub ? ctx.ui.node('p', { class: 'sub', text: sub }) : null];
  const why = ctx => [
    ctx.ui.node('p', { class: 'note m-marks-why', text: 'Ό,τι βλέπεις εδώ το σημείωσες εσύ στο μάθημα. Η εφαρμογή δεν ξέρει τι ειπώθηκε στην αίθουσα και δεν το συμπληρώνει.' }),
    ctx.ui.budgetLine(0)];

  // ----- home: one card for each course -----
  async function homeView(el, ctx) {
    const n = ctx.ui.node;
    let courses;
    try { courses = await ctx.courses(); } catch (e) { el.append(...head(ctx).filter(Boolean), ctx.ui.errorLine(e)); return; }
    await queue;                                // a line saved while the last view closed has settled by now
    const lines = [];
    for (const c of courses) {
      const left = waiting(ctx, c.slug).length;
      try { lines.push(countsText(bySlide(await ctx.shared.marks(c.slug)), left) || 'Τίποτα ακόμη'); }
      catch (e) { lines.push(ctx.say(e) + (left ? ' ' + countsText([], left) + '.' : '')); }
    }
    if (ctx.signal.aborted) return;
    el.append(...head(ctx, 'Τα SOS, οι απορίες και οι σημειώσεις σου από το μάθημα, πάνω στις διαφάνειες.').filter(Boolean), ...why(ctx));
    if (!courses.length) { el.append(n('p', { class: 'empty', text: 'Δεν υπάρχουν ακόμη μαθήματα στον φάκελό σου.' })); return; }
    el.append(n('div', { class: 'cards' }, courses.map((c, i) => n('button', { class: 'card', type: 'button', on: { click: () => ctx.go({ module: ID, kind: 'course', course: c.slug }) } },
      [n('b', { text: c.title }), n('span', { text: lines[i] })]))));
  }

  // ----- a course: every SOS, every «δεν το κατάλαβα», every note, each opening its slide; then the lectures -----
  async function courseView(el, ctx, place) {
    const n = ctx.ui.node, slug = place.course;
    let course;
    try { course = (await ctx.courses()).find(c => c.slug === slug); } catch (e) { el.append(...head(ctx).filter(Boolean), ctx.ui.errorLine(e)); return; }
    if (ctx.signal.aborted) return;
    if (!course) { el.append(...head(ctx).filter(Boolean), n('p', { class: 'empty', text: 'Αυτό το μάθημα δεν υπάρχει πια στον φάκελό σου.' })); return; }
    const body = n('div', { class: 'stack', id: 'm-marks-body' }), left = unsavedBox(ctx, slug);
    el.append(...head(ctx, course.title).filter(Boolean), ...why(ctx), left.el, body);
    let turn = 0;
    const draw = async () => {
      const my = ++turn, out = [];
      let marks;
      try { marks = await ctx.shared.marks(slug); }
      catch (e) { if (my === turn && !ctx.signal.aborted) body.replaceChildren(ctx.ui.errorLine(e)); return; }
      const order = new Map(course.lectures.map((l, i) => [l.slug, i]));
      const entries = bySlide(marks).sort((a, b) => {
        const x = order.has(a.lecture) ? order.get(a.lecture) : 9999, y = order.has(b.lecture) ? order.get(b.lecture) : 9999;
        return x - y || (a.lecture < b.lecture ? -1 : a.lecture > b.lecture ? 1 : 0) || a.n - b.n;
      });
      // The name of each marked slide and how many slides the lecture has, from the lecture's digest. A digest that
      // is not there gives no names; one that is there and cannot be read is said, with the lectures it leaves unnamed.
      const titles = new Map(), pages = new Map(), unread = [];
      for (const l of course.lectures) {
        pages.set(l.slug, l.pages || 0);
        if (!entries.some(e => e.lecture === l.slug)) continue;
        try { for (const s of await ctx.slides(slug, l.slug)) { titles.set(l.slug + '\n' + s.n, titleOf(s)); if (s.n > pages.get(l.slug)) pages.set(l.slug, s.n); } }
        catch (e) { unread.push({ lecture: l, error: e }); }
      }
      if (my !== turn || ctx.signal.aborted) return;
      const lectureOf = e => course.lectures.find(x => x.slug === e.lecture) || null;
      const item = e => {
        const ref = refOf(ctx, slug, lectureOf(e), e.lecture, e.n, pages.get(e.lecture) || 0, false);
        return n('li', { class: 'm-marks-item' }, [ref.el,
          ref.ok ? n('span', { class: 'm-marks-title', text: titles.get(e.lecture + '\n' + e.n) || '' }) : n('span', { class: 'note m-marks-title', text: ref.why }),
          e.state.note ? n('p', { class: 'm-marks-mine' }, [n('b', { text: MINE + ':' }), e.state.note]) : null]);
      };
      const section = (key, title, pick) => {
        const list = entries.filter(pick);
        if (list.length) out.push(n('h2', { class: 'sec', id: 'm-marks-h-' + key, text: title + ' (' + list.length + ')' }), n('ul', { class: 'm-marks-list', id: 'm-marks-' + key, 'aria-labelledby': 'm-marks-h-' + key }, list.map(item)));
        return list;
      };
      if (unread.length) out.push(n('p', { class: 'error', id: 'm-marks-unread', role: 'status', text: ctx.say(unread[0].error) + ' '
        + (unread.length === 1 ? 'Οι διαφάνειες της Διάλεξης ' + unread[0].lecture.number + ' φαίνονται εδώ χωρίς το όνομά τους.'
          : 'Οι διαφάνειες των Διαλέξεων ' + unread.map(u => u.lecture.number).join(', ') + ' φαίνονται εδώ χωρίς το όνομά τους.') }));
      const groups = [
        ['SOS', section('sos', 'SOS', e => e.state.sos)],
        ['Δεν το κατάλαβα', section('unclear', 'Δεν το κατάλαβα', e => e.state.unclear)],
        ['Οι σημειώσεις μου', section('notes', 'Οι σημειώσεις μου', e => !!e.state.note)],
        ['Εκτός ύλης', section('skip', 'Εκτός ύλης', e => e.state.skip)]];
      if (!entries.length) out.push(n('p', { class: 'empty', id: 'm-marks-none', text: course.lectures.length
        ? 'Δεν έχεις σημειώσει ακόμη τίποτα σε αυτό το μάθημα. Άνοιξε μια διαφάνεια από τις σημειώσεις σου, ή διάλεξε διάλεξη παρακάτω.'
        : 'Δεν έχεις σημειώσει ακόμη τίποτα σε αυτό το μάθημα.' }));
      else {
        // The same lists as a document of his own («Εξαγωγή»): his marks, with the slide each one is on. A slide
        // that leads nowhere is written in words, with its lecture, so that it does not become a reference.
        const md = ['# Από το αμφιθέατρο: ' + mdSafe(course.title), '', 'Όσα σημείωσα εγώ στο μάθημα. Δεν προέρχονται από τις διαφάνειες.'];
        for (const [title, list] of groups) {
          if (!list.length) continue;
          md.push('', '## ' + title, '');
          for (const e of list) {
            const l = lectureOf(e), name = titles.get(e.lecture + '\n' + e.n) || '', known = pages.get(e.lecture) || 0;
            if (!l) md.push('- ' + mdSafe(e.lecture) + ', διαφάνεια ' + e.n + ': αυτή η διάλεξη δεν βρέθηκε στον φάκελό μου.');
            else if (known && e.n > known) md.push('- Διάλεξη ' + l.number + ', διαφάνεια ' + e.n + ': δεν υπάρχει τέτοια διαφάνεια σε αυτή τη διάλεξη.');
            else md.push('- (Δ' + l.number + ' σ. ' + e.n + ')' + (name ? ' ' + mdSafe(name) : ''));
            if (e.state.note) md.push('  - ' + MINE + ': ' + mdSafe(e.state.note));
          }
        }
        out.push(n('div', { class: 'row' }, [ctx.ui.exporter({ title: 'Από το αμφιθέατρο: ' + course.title, name: slug + '-apo-to-amfitheatro', md: md.join('\n') + '\n', where: { course: slug } })]));
      }
      out.push(n('h2', { class: 'sec', id: 'm-marks-h-lectures', text: 'Σημείωσε ανά διάλεξη' }));
      if (!course.lectures.length) out.push(n('p', { class: 'empty', text: 'Αυτό το μάθημα δεν έχει ακόμη διαλέξεις.' }));
      else out.push(n('div', { class: 'cards', id: 'm-marks-lectures' }, course.lectures.map(l => n('button', { class: 'card', type: 'button', on: { click: () => ctx.go({ module: ID, kind: 'lecture', course: slug, lecture: l.slug }) } }, [
        n('b', { text: l.title }),
        n('span', { text: 'Διάλεξη ' + l.number + ' · ' + (countsText(entries.filter(e => e.lecture === l.slug)) || (l.pages || l.hasDigest ? 'τίποτα ακόμη' : 'δεν έχει διαβαστεί ακόμη')) })]))));
      body.replaceChildren(...out);
    };
    live(ctx, slug, { reload: draw, notice: left.draw });
    left.draw();
    await draw();
  }

  // ----- a lecture: every slide with its controls -----
  async function lectureView(el, ctx, place) {
    const n = ctx.ui.node, slug = place.course, lec = place.lecture;
    let lecture, marks, slides = [], unread = null;
    const left = unsavedBox(ctx, slug);
    try {
      const course = (await ctx.courses()).find(c => c.slug === slug);
      lecture = course && course.lectures.find(l => l.slug === lec);
      if (lecture) marks = await ctx.shared.marks(slug);
    } catch (e) {
      if (ctx.signal.aborted) return;
      el.append(...head(ctx).filter(Boolean), left.el, ctx.ui.errorLine(e));       // unreadable: no rows, so nothing can be written; what waits to be saved is still said
      live(ctx, slug, { notice: left.draw }); left.draw();
      return;
    }
    if (ctx.signal.aborted) return;
    if (!lecture) { el.append(...head(ctx).filter(Boolean), n('p', { class: 'empty', text: 'Αυτή η διάλεξη δεν υπάρχει πια στον φάκελό σου.' })); return; }
    try { slides = await ctx.slides(slug, lec); } catch (e) { unread = e; }     // only the names of the slides come from the digest
    if (ctx.signal.aborted) return;
    el.append(...head(ctx, 'Διάλεξη ' + lecture.number + ' · ' + lecture.title).filter(Boolean), ...why(ctx), left.el);
    const all = n('button', { class: 'quiet small', type: 'button', text: 'Όλα όσα σημείωσα στο μάθημα', on: { click: () => ctx.go({ module: ID, kind: 'course', course: slug }) } });
    const pages = Math.max(lecture.pages || 0, slides.reduce((m, s) => Math.max(m, s.n), 0));
    const numbers = new Set();
    for (let k = 1; k <= pages; k += 1) numbers.add(k);
    for (const m of marks) if (m.lecture === lec) numbers.add(m.slide);
    if (!numbers.size) {
      el.append(n('p', { class: 'empty', text: 'Αυτή η διάλεξη δεν έχει διαβαστεί ακόμη, γι’ αυτό δεν υπάρχουν διαφάνειες για να σημειώσεις.' }), n('div', { class: 'row' }, [all]));
      live(ctx, slug, { notice: left.draw }); left.draw();
      return;
    }
    if (unread) el.append(n('p', { class: 'error', role: 'status', text: ctx.say(unread) }));
    const names = new Map(slides.map(s => [s.n, titleOf(s)]));
    const sum = n('p', { class: 'note', id: 'm-marks-count', role: 'status' });
    const none = n('p', { class: 'empty', id: 'm-marks-none', hidden: true, text: 'Δεν έχεις σημειώσει ακόμη τίποτα σε αυτή τη διάλεξη.' });
    const failed = n('p', { class: 'error', role: 'alert', hidden: true });
    let mode = ctx.local.get('show') === 'marked' ? 'marked' : 'all';
    const rows = [];
    const counts = list => { sum.textContent = 'Σε αυτή τη διάλεξη: ' + (countsText(bySlide(list.filter(m => m.lecture === lec))) || 'τίποτα ακόμη') + '.'; };
    const setAll = list => { for (const r of rows) r.ed.set(list); counts(list); };
    for (const k of [...numbers].sort((a, b) => a - b)) {
      const at = { course: slug, lecture: lec, n: k };
      const ed = editor(ctx, at, marks, { scope: 'list', onSaved: setAll });
      const ref = refOf(ctx, slug, lecture, lec, k, pages, true);
      const li = n('li', { class: 'm-marks-item', id: 'm-marks-row-' + k }, [ref.el,
        ref.ok ? n('span', { class: 'm-marks-title', text: names.get(k) || '' }) : n('span', { class: 'note m-marks-title', text: ref.why }),
        ed.el]);
      rows.push({ ed: ed, li: li });
    }
    const tabs = [['all', 'Όλες οι διαφάνειες'], ['marked', 'Όσες σημείωσα']].map(([key, label]) => n('button', { class: 'tab', type: 'button', 'aria-pressed': String(mode === key), text: label,
      on: { click: () => { mode = key; ctx.local.set('show', key); filter(); } } }));
    // Which rows show changes only when he presses a choice, so a row never leaves from under his hand.
    function filter() {
      tabs[0].setAttribute('aria-pressed', String(mode === 'all')); tabs[1].setAttribute('aria-pressed', String(mode === 'marked'));
      let seen = 0;
      for (const r of rows) { r.li.hidden = mode === 'marked' && !marked(r.ed.state()); if (!r.li.hidden) seen += 1; }
      none.hidden = seen > 0;
    }
    counts(marks); filter();
    el.append(n('div', { class: 'row' }, [n('div', { class: 'chips', role: 'group', 'aria-label': 'Ποιες διαφάνειες φαίνονται' }, tabs), all]),
      sum, failed, none, n('ul', { class: 'm-marks-list', id: 'm-marks-rows', 'aria-label': 'Οι διαφάνειες της διάλεξης' }, rows.map(r => r.li)));
    live(ctx, slug, {
      reload: () => ctx.shared.marks(slug).then(list => { if (ctx.signal.aborted) return; failed.hidden = true; setAll(list); },
        e => { if (ctx.signal.aborted) return; failed.textContent = ctx.say(e); failed.hidden = false; }),
      flush: () => { for (const r of rows) r.ed.flush(); },
      notice: left.draw });
    left.draw();
  }

  window.StudyModules = window.StudyModules || [];
  window.StudyModules.push({
    id: ID,
    title: 'Από το αμφιθέατρο',
    places: ['home', 'course', 'lecture'],
    async render(el, ctx, place) {
      ctx.ui.styles(CSS);
      try {
        if (place.kind === 'lecture') await lectureView(el, ctx, place);
        else if (place.kind === 'course') await courseView(el, ctx, place);
        else await homeView(el, ctx);
      } catch (e) { if (!ctx.signal.aborted) el.append(ctx.ui.errorLine(e)); }
    },
    // The quiet line on the card: how many slides carry each mark, and whether a line of his is waiting to be
    // saved. Reads only, never a request.
    async summary(ctx, place) {
      let slugs = [];
      const titles = new Map(), within = [];
      try {
        if (place.kind === 'course') slugs = [place.course];
        else if (place.kind === 'home') for (const c of await ctx.courses()) { slugs.push(c.slug); titles.set(c.slug, c.title); }
      } catch (e) { return null; }
      await queue;                              // a line saved while the last view closed has settled by now
      let entries = [], left = 0;
      for (const slug of slugs) {
        const before = entries.length, k = waiting(ctx, slug).length;
        left += k;
        try { entries = entries.concat(bySlide(await ctx.shared.marks(slug))); } catch (e) { /* a file that does not read adds nothing to the line */ }
        if (k || entries.length > before) within.push(titles.get(slug));
      }
      // What he has marked; at home the course is named when the line is about one course (ctx.text.cardLine).
      const text = ctx.text.cardLine(countsText(entries, left), within);
      return text ? { text: text } : null;
    },
    // Under the bar of an open slide: the three marks and his line for that slide.
    async slidePanel(el, ctx, slide) {
      ctx.ui.styles(CSS);
      // The number of the slide may reach here as text (read off a file name): the rest of the interface takes both.
      const at = { course: slide.course, lecture: slide.lecture, n: Number(slide.n) };
      if (!Number.isInteger(at.n) || at.n < 1) return;      // not a slide of a lecture: nothing to mark, so no controls
      const left = unsavedBox(ctx, at.course);
      el.append(left.el);
      let marks;
      try { marks = await ctx.shared.marks(at.course); }
      catch (e) {                               // unreadable: no controls, so nothing can be written; what waits to be saved is still said
        if (ctx.signal.aborted) return;
        el.append(ctx.ui.errorLine(e));
        live(ctx, at.course, { notice: left.draw }); left.draw();
        return;
      }
      if (ctx.signal.aborted) return;
      const ed = editor(ctx, at, marks, { scope: 'panel' });
      el.append(ed.el);
      live(ctx, at.course, { reload: () => ctx.shared.marks(at.course).then(list => { if (!ctx.signal.aborted) ed.set(list); }, () => {}), flush: ed.flush, notice: left.draw });
      left.draw();
    },
    // For other modules: what he marked on each slide of one lecture, one object for a slide, in the order of the
    // slides. Give it your own ctx; it only reads (ctx.shared.marks), and rejects as that does when the file cannot
    // be used. `note` is his own line, never something the lecturer is known to have said.
    //   const marks = window.StudyModules.find(m => m.id === 'marks');
    //   const list = marks ? await marks.marksOf(ctx, course, lecture) : [];      // [{ slide, sos, skip, unclear, note }]
    async marksOf(ctx, course, lecture) {
      const marks = await ctx.shared.marks(course);
      return bySlide(marks.filter(m => m.lecture === lecture)).sort((a, b) => a.n - b.n)
        .map(e => ({ slide: e.n, sos: e.state.sos, skip: e.state.skip, unclear: e.state.unclear, note: e.state.note }));
    },
  });
})();
