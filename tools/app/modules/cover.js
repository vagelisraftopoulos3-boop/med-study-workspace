// cover.js: the module «Κρύψε και θυμήσου» (INTERFACE.md). Recall with no AI in the answer.
//
//   «Κρύψε τις ετικέτες»  he puts boxes over the labels of a figure of his slides once, then names what each hides.
//   «Γέμισε τον πίνακα»   a table of the lecture's notes with cells blanked; he fills them, then compares cell by cell.
//   «Από μνήμης»          he looks at a figure, hides it, lists what it showed, and sees it again beside his list.
//
// The answer is always his own material: the slide itself, or the cell of his notes with its slide reference.
// Claude is asked only for one optional thing, on his press: where boxes might go on a figure. It returns positions
// only (no names, no reading of the picture), and every such box is a suggestion until he accepts or adjusts it.
//
// Data files (formats in docs/cover.md), both under my/courses/<course>/practice/cover/:
//   state.json    format "study-cover/1": the boxes of each figure and the last result of each figure and table
//   results.json  the shared results format, through ctx.shared.addSession
//
// state.json, for a module that wants to read it (ctx.data.readJson(course, 'state.json', { from: 'cover' })):
//   { format, course, updated: 'YYYY-MM-DD',
//     figures: [{ lecture, slide, seq, boxes: [{ id, x, y, w, h, name, by: 'own' | 'ai', checked }],     x, y, w, h in percent of the picture
//                 labels: null | { when, knew, of, missed: [box ids] }, memory: null | { when, text } }],
//     tables:  [{ lecture, key, title, last: { when, hidden, right, partly, wrong, skipped } }] }
// A box with by 'ai' and checked false is a suggestion of Claude he has not accepted: it is never used in practice.
// seq is the highest box number the figure ever used: a new box is numbered above it, so an id is never given twice.
(function () {
  'use strict';
  const ID = 'cover', TITLE = 'Κρύψε και θυμήσου', FORMAT = 'study-cover/1';
  const FIG_KINDS = ['figure', 'mixed', 'xray', 'imaging'];
  const MAX_BOXES = 40, MAX_NAME = 80, MAX_TEXT = 4000, MAX_CELL = 600;
  const OUTCOME = { right: 'Το ήξερα', partly: 'Περίπου', wrong: 'Δεν το ήξερα' };
  const UNREAD = 'Αυτή η διάλεξη δεν έχει διαβαστεί ακόμη, γι’ αυτό δεν υπάρχει υλικό για εξάσκηση.';
  // The notes of a lecture: notes.md, and the other versions he may have asked for. Their tables are offered too.
  const VERSIONS = [['notes', '', ''], ['notes-syntomes', 'syntomes', 'σύντομες σημειώσεις'], ['notes-kanonikes', 'kanonikes', 'κανονικές σημειώσεις'], ['notes-analytikes', 'analytikes', 'αναλυτικές σημειώσεις']];

  const CSS = [
    '.m-cover-head { display: flex; flex-wrap: wrap; gap: 10px; align-items: center; margin: 0 0 12px; }',
    '.m-cover-head h2 { margin: 0; font-size: 19px; display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }',
    '.m-cover-screen > * + * { margin-top: 12px; }',
    '.m-cover-screen p { margin-bottom: 0; }',
    '.m-cover-stage { position: relative; display: inline-block; max-width: 100%; line-height: 0; border: 1px solid var(--line); border-radius: 8px; background: #fff; overflow: hidden; vertical-align: top; }',
    '.m-cover-edit { cursor: crosshair; touch-action: none; user-select: none; -webkit-user-select: none; }',
    '.m-cover-img { display: block; max-width: 100%; max-height: 72vh; height: auto; }',
    '.m-cover-box { position: absolute; box-sizing: border-box; margin: 0; padding: 0; min-width: 0; min-height: 0; overflow: hidden; display: flex; align-items: center; justify-content: center;',
    '  border: 2px solid var(--accent); border-radius: 4px; background: var(--accent-wash); background: color-mix(in srgb, var(--accent) 24%, transparent); color: var(--ink); font: 600 13px/1 var(--font-body); cursor: move; box-shadow: 0 0 0 1px var(--panel); }',
    '.m-cover-box > span:first-child { background: var(--panel); border-radius: 3px; padding: 2px 5px; }',
    // A box on a one-line label is only a few pixels high on screen (a real label of 2.6 percent of a picture 480 px
    // high is 12 px): its number is drawn as small as the box needs, so that it is never cut. Where the units of a
    // container are not known these three lines are skipped and the number is drawn at 13 px as before.
    '.m-cover-box { container-type: size; }',
    '.m-cover-box > span:first-child { font-size: clamp(9px, 85cqh, 13px); padding: min(2px, 8cqh) 5px; }',
    '.m-cover-hide > span:first-child { background: none; padding: 0; }',
    '.m-cover-box[aria-pressed="true"] { border-width: 3px; box-shadow: 0 0 0 3px var(--panel); }',
    '.m-cover-sugg { border-style: dashed; border-color: var(--warn); background: var(--warn-wash); background: color-mix(in srgb, var(--warn) 20%, transparent); }',
    '.m-cover-new { border-style: dashed; pointer-events: none; }',
    '.m-cover-grip { position: absolute; right: 0; bottom: 0; width: 16px; height: 16px; max-width: 60%; max-height: 60%; background: var(--accent); border-radius: 4px 0 0 0; cursor: nwse-resize; }',
    '.m-cover-sugg .m-cover-grip { background: var(--warn); }',
    '.m-cover-hide { background: var(--panel); color: var(--accent); cursor: pointer; }',
    '.m-cover-open { background: none; border-style: dashed; color: transparent; }',
    '.m-cover-list { list-style: none; margin: 12px 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }',
    '.m-cover-item { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }',
    '.m-cover-item .field { flex: 1 1 180px; width: auto; min-width: 0; }',
    '.m-cover-badge { min-width: 1.9em; text-align: center; font-weight: 600; color: var(--accent); }',
    '.m-cover-pair { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; align-items: start; }',
    '.m-cover-mine { white-space: pre-wrap; overflow-wrap: anywhere; margin: 0; font: inherit; }',
    '.m-cover-cell { display: block; min-width: 220px; min-height: 40px; resize: none; overflow: hidden; line-height: 1.4; }',
    '.m-cover-typed { white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.m-cover-head .m-ref { flex: none; }',
    '.m-cover-count { max-width: 8em; }',
    '.m-cover-how { margin-top: 8px; }',
    '.m-cover-said { margin: 0; }',
    '.m-cover-said:empty { display: none; }',
    '@media (max-width: 820px) { .m-cover-img { max-height: 60vh; } }',
  ].join('\n');

  // ---------- small helpers ----------
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const round = v => Math.round(v * 10) / 10;
  const num = v => typeof v === 'number' && isFinite(v);
  const plural = (k, one, many) => k + ' ' + (k === 1 ? one : many);
  const dateGr = iso => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(iso || '')); return m ? Number(m[3]) + '/' + Number(m[2]) + '/' + m[1] : ''; };
  const stamp = ctx => { const d = ctx.now(), p = v => String(v).padStart(2, '0'); return ctx.today() + 'T' + p(d.getHours()) + ':' + p(d.getMinutes()); };
  const firstLine = (text, max) => { const l = String(text || '').split('\n').map(s => s.trim()).find(Boolean) || ''; return l.length > max ? l.slice(0, max - 1) + '…' : l; };
  const problem = (code, said) => Object.assign(new Error(code), { code: code, said: said });
  // What he typed against the cell of his notes. Only what cannot change the meaning is let go: capitals, accents, the
  // kind of dash, spaces, a full stop at the end, «>=» for «≥». Every sign, arrow, operator and decimal mark counts.
  const strict = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ')
    .replace(/[\u2010-\u2015\u2212]/g, '-').replace(/>=/g, '≥').replace(/<=/g, '≤').replace(/->/g, '→')
    .replace(/\s+/g, ' ').trim().replace(/[.;·]+$/, '').trim().replace(/\s*([^\p{L}\p{N}\s])\s*/gu, '$1');
  const blankCell = text => !text || /^[—–-]+$/.test(text);

  // A box is a rectangle in percent of the picture's width and height. Anything else is not a box.
  function cleanBox(b) {
    if (!b || !num(b.x) || !num(b.y) || !num(b.w) || !num(b.h)) return null;
    if (b.w < 1 || b.h < 1 || b.x < 0 || b.y < 0 || b.x + b.w > 100.5 || b.y + b.h > 100.5) return null;
    const w = round(Math.min(b.w, 100)), h = round(Math.min(b.h, 100)), ai = b.by === 'ai';
    return { id: typeof b.id === 'string' && /^[a-z0-9-]{1,24}$/.test(b.id) ? b.id : '', x: round(clamp(b.x, 0, 100 - w)), y: round(clamp(b.y, 0, 100 - h)), w: w, h: h,
      name: typeof b.name === 'string' ? b.name.slice(0, MAX_NAME) : '', by: ai ? 'ai' : 'own', checked: ai ? b.checked === true : true };
  }
  // The number in a box id («b7» gives 7). A new box is always numbered above every number the figure has used, so an
  // id that a saved result or labels.missed names can never come to mean another label.
  const idNum = id => { const m = /^b(\d{1,7})$/.exec(String(id)); return m ? Number(m[1]) : 0; };
  function seqOf(entry) {
    let top = entry && num(entry.seq) && entry.seq > 0 ? Math.floor(entry.seq) : 0;
    for (const raw of (entry && Array.isArray(entry.boxes) ? entry.boxes : [])) { const b = cleanBox(raw); if (b) top = Math.max(top, idNum(b.id)); }
    for (const id of (entry && entry.labels && Array.isArray(entry.labels.missed) ? entry.labels.missed : [])) top = Math.max(top, idNum(id));
    return top;
  }
  function boxesOf(entry) {
    const out = [], seen = new Set();
    let top = seqOf(entry);
    for (const raw of (entry && Array.isArray(entry.boxes) ? entry.boxes : [])) {
      const b = cleanBox(raw);
      if (!b || out.length >= MAX_BOXES) continue;
      if (!b.id || seen.has(b.id)) { top += 1; b.id = 'b' + top; }
      seen.add(b.id); out.push(b);
    }
    return out;
  }
  const overlap = (a, b) => {
    const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
    if (w <= 0 || h <= 0) return 0;
    return (w * h) / (a.w * a.h + b.w * b.h - w * h);
  };
  // Is a suggested box on a label that already has a box? Yes when the two mostly overlap, and also when each holds
  // the other's middle and they are of like size. The second test is for one-line labels: a real answer puts boxes
  // 2.6 to 3.4 percent high on them, and the same label measured a second time ten pixels lower overlaps the first
  // box by less than 0.6, while the label printed directly under it does not hold its middle. The sizes are compared
  // so that a box drawn round a whole part of the figure never stands for the small label in the middle of it.
  const holds = (a, b) => { const x = b.x + b.w / 2, y = b.y + b.h / 2; return x > a.x && x < a.x + a.w && y > a.y && y < a.y + a.h; };
  const sameSpot = (a, b) => overlap(a, b) > 0.6
    || (holds(a, b) && holds(b, a) && Math.max(a.w * a.h, b.w * b.h) <= 3 * Math.min(a.w * a.h, b.w * b.h));

  // ---------- state.json: read whole, changed one entry at a time, never written when it could not be read ----------
  const okState = v => !!v && typeof v === 'object' && !Array.isArray(v) && v.format === FORMAT && Array.isArray(v.figures) && Array.isArray(v.tables);
  function notOurs(ctx) {
    const said = ctx.SAID && ctx.SAID.error && typeof ctx.SAID.error.malformed === 'function' ? ctx.SAID.error.malformed('state.json')
      : 'Το αρχείο «state.json» δεν έχει τη μορφή που περιμένει η εφαρμογή, γι’ αυτό δεν άλλαξε τίποτα.';
    return Object.assign(problem('malformed', said), { file: 'state.json' });
  }
  async function readState(ctx, course) {
    const v = await ctx.data.readJson(course, 'state.json');
    if (v === null) return { format: FORMAT, course: course, updated: ctx.today(), figures: [], tables: [] };
    if (!okState(v)) throw notOurs(ctx);
    return v;
  }
  function saveState(ctx, course, change) {
    return ctx.data.updateJson(course, 'state.json', old => {
      if (old !== null && !okState(old)) throw notOurs(ctx);
      const st = old || { format: FORMAT, course: course, updated: ctx.today(), figures: [], tables: [] };
      change(st);
      st.updated = ctx.today();
      return st;
    });
  }
  const figEntry = (st, lec, slide) => st.figures.find(f => f && f.lecture === lec && f.slide === slide) || null;
  function figSlot(st, lec, slide) {
    let f = figEntry(st, lec, slide);
    if (!f) { f = { lecture: lec, slide: slide, boxes: [], labels: null, memory: null }; st.figures.push(f); }
    return f;
  }
  const tabEntry = (st, lec, key) => st.tables.find(t => t && t.lecture === lec && t.key === key) || null;
  const lastLabels = f => f && f.labels && num(f.labels.knew) && num(f.labels.of) ? f.labels : null;
  const lastTable = t => t && t.last && num(t.last.right) && num(t.last.hidden) ? t.last : null;

  // ---------- the tables of his notes ----------
  // One cell: its words, the slides it names itself (refs), and slide numbers it names that the lecture does not have (bad).
  function cellOf(ctx, src, pages) {
    const plain = ctx.text.plain(src);
    const refs = [], bad = [];
    for (const r of ctx.text.refs(plain)) {
      if (r.number !== null) continue;
      const list = !pages || (r.n >= 1 && r.n <= pages) ? refs : bad;
      if (!list.includes(r.n)) list.push(r.n);
    }
    const text = plain.replace(/\((?:Δ\s*\d+[\s,]*)?σ\.\s*\d[\d\s,–-]*\)/g, '').replace(/\*\*|__|`/g, '').replace(/\s+/g, ' ').trim();
    return { text: text, refs: refs, bad: bad, blank: blankCell(text), from: [] };
  }
  // The tables of one notes file, as docs/formats.md writes them. Where a cell's slide comes from, in this order:
  //   a link in the cell itself; else the one link at the end of its row (the only link of the row, in its last
  //   filled cell); else the line «Πηγή πίνακα: [σ. 15](…)» under the table. A link inside another cell is that
  //   cell's own and is never lent to its neighbours. A cell that is «—» is one the slides do not fill.
  // The lines «Πηγή πίνακα:» and «↳ Επεξήγηση:» that stand directly under a table belong to it and stay with it.
  function parseTables(ctx, md, pages) {
    const lines = String(md).split('\n'), out = [];
    const isRow = l => /^\s*\|/.test(l), isSep = l => /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(l);
    const cells = line => { let t = line.trim(); if (t.startsWith('|')) t = t.slice(1); if (/(^|[^\\])\|$/.test(t)) t = t.slice(0, -1); return t.split(/(?<!\\)\|/).map(c => cellOf(ctx, c.trim(), pages)); };
    let heading = '', fence = false;
    for (let i = 0; i < lines.length; i += 1) {
      if (/^\s*```/.test(lines[i])) { fence = !fence; continue; }
      if (fence) continue;
      const h = /^#{1,4}\s+(.+?)\s*$/.exec(lines[i]);
      if (h) { heading = h[1]; continue; }
      if (!isRow(lines[i]) || i + 1 >= lines.length || !isSep(lines[i + 1])) continue;
      const head = cells(lines[i]), rows = [];
      let j = i + 2;
      for (; j < lines.length && isRow(lines[j]); j += 1) {
        const r = cells(lines[j]);
        while (r.length < head.length) r.push(cellOf(ctx, '', pages));
        const row = r.slice(0, head.length), linked = row.filter(c => c.refs.length), filled = row.filter(c => !c.blank);
        const whole = linked.length === 1 && linked[0] === filled[filled.length - 1] ? linked[0].refs : [];
        for (const c of row) c.from = c.refs.length ? c.refs : c.blank ? [] : whole;
        rows.push(row);
      }
      // What stands directly under the table and belongs to it.
      const source = [], bad = [];
      let end = j, explained = false;
      for (let k = j; k < lines.length; k += 1) {
        const line = lines[k].trim().replace(/^(?:[-*]|>)\s+/, '');
        if (!line) continue;
        if (/^(?:\*\*)?Πηγή πίνακα:/.test(line)) { const c = cellOf(ctx, line, pages); for (const p of c.refs) if (!source.includes(p)) source.push(p); for (const p of c.bad) if (!bad.includes(p)) bad.push(p); }
        else if (/^↳\s*Επεξήγηση:/.test(line)) explained = true;
        else break;
        end = k + 1;
      }
      for (const row of rows) for (const c of row) if (!c.blank && !c.from.length) { c.from = source; if (!c.bad.length) c.bad = bad; }
      if (rows.length && head.length >= 2) {
        const nth = out.length + 1;
        out.push({ nth: nth, index: nth, title: heading, head: head, rows: rows, source: source, explained: explained, src: lines.slice(i, end).join('\n'),
          key: 't' + nth + '-' + (ctx.text.latin(head.map(c => c.text).join(' ')).slice(0, 40) || 'pinakas') });
      }
      i = j - 1;
    }
    return out;
  }
  // The same cells for the same moment and round, so that nothing depends on chance he cannot see again.
  function sample(list, k, seed) {
    let a = seed >>> 0;
    const rnd = () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const pool = list.slice();
    for (let i = pool.length - 1; i > 0; i -= 1) { const j = Math.floor(rnd() * (i + 1)); const x = pool[i]; pool[i] = pool[j]; pool[j] = x; }
    return pool.slice(0, k).sort((p, q) => p[0] - q[0] || p[1] - q[1]);
  }

  // ---------- what Claude is asked, when he asks for suggestions of boxes ----------
  function suggestPrompt(ctx, title, s, room) {
    const material = ctx.text.fit(
      '## Τι γράφει η διαφάνεια ' + s.n + '\n' + (s.text || '—')
      + '\n\n## Τι δείχνει η εικόνα της διαφάνειας ' + s.n + ' (περιγραφή από το υλικό του φοιτητή)\n' + (s.figure || '—')
      + (s.remark ? '\n\n## Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας)\n' + s.remark : ''), room);
    return 'Σου δίνω ως εικόνα τη διαφάνεια ' + s.n + ' της διάλεξης «' + title + '» και, από κάτω, ό,τι έχει καταγραφεί για αυτήν στο υλικό του φοιτητή.\n\n'
      + material + '\n\n'
      + '## Τι ζητάω\n'
      + 'Ο φοιτητής θέλει να καλύψει τις τυπωμένες ετικέτες της εικόνας, για να τις θυμηθεί μόνος του. Βρες πού βρίσκονται πάνω στην εικόνα οι τυπωμένες ετικέτες '
      + '(λέξεις ή σύντομες φράσεις που ονομάζουν μέρη του σχήματος) και δώσε για καθεμία ένα ορθογώνιο που την καλύπτει ολόκληρη.\n\n'
      + 'Κανόνες:\n'
      + '- Χρησιμοποίησε μόνο το υλικό που σου δίνω: την εικόνα αυτής της διαφάνειας και το κείμενο από πάνω. Μην προσθέτεις ετικέτες που δεν είναι τυπωμένες πάνω της.\n'
      + '- Δίνεις μόνο θέσεις. Μην γράψεις τι λέει κάθε ετικέτα, μην περιγράψεις την εικόνα και μην αναφέρεις ευρήματα.\n'
      + '- Μην καλύπτεις τον τίτλο της διαφάνειας, αριθμούς σελίδας ή λογότυπα.\n'
      + '- Κάθε ορθογώνιο ανήκει στη διαφάνεια ' + s.n + ': γράψε τον αριθμό της διαφάνειας στο πεδίο "slide" κάθε ορθογωνίου, καθώς και στο πεδίο "slide" της απάντησης.\n'
      + '- Οι συντεταγμένες είναι ποσοστά, από 0 έως 100, του πλάτους και του ύψους της εικόνας: x και y είναι η πάνω αριστερή γωνία του ορθογωνίου '
      + '(το x μετριέται από την αριστερή πλευρά της εικόνας, το y από την πάνω), w το πλάτος του και h το ύψος του. Πρέπει x + w ≤ 100 και y + h ≤ 100, και w, h τουλάχιστον 1.\n'
      + '- Το πολύ ' + MAX_BOXES + ' ορθογώνια. Αν δεν βλέπεις καμία τυπωμένη ετικέτα, δώσε κενή λίστα.\n\n'
      + 'Απάντησε ΜΟΝΟ με JSON, ακριβώς σε αυτή τη μορφή, χωρίς κανένα άλλο κείμενο:\n'
      + '{"slide": ' + s.n + ', "boxes": [{"slide": ' + s.n + ', "x": 12.5, "y": 40, "w": 18, "h": 6}]}';
  }

  // ---------- home: the courses ----------
  async function home(el, ctx) {
    const n = ctx.ui.node;
    el.append(n('h1', { text: TITLE }), n('p', { class: 'sub', text: 'Κρύβεις ετικέτες, κελιά πίνακα ή ολόκληρη την εικόνα και τα θυμάσαι από μνήμης. Η απάντηση είναι πάντα το δικό σου υλικό.' }));
    let courses;
    try { courses = await ctx.courses(); } catch (e) { if (!ctx.signal.aborted) el.append(ctx.ui.errorLine(e)); return; }
    if (ctx.signal.aborted) return;
    if (!courses.length) { el.append(n('p', { class: 'empty', text: 'Δεν υπάρχουν ακόμη μαθήματα στον φάκελό σου.' })); return; }
    const grid = n('div', { class: 'cards' });
    for (const c of courses) {
      grid.append(n('button', { class: 'card', type: 'button', on: { click: () => ctx.go({ module: ID, kind: 'course', course: c.slug }) } }, [
        n('b', { text: c.title }), n('span', { text: c.lectures.length ? plural(c.lectures.length, 'διάλεξη', 'διαλέξεις') : 'χωρίς διαλέξεις ακόμη' })]));
    }
    el.append(grid);
  }

  // ---------- a course: its lectures, and what he has already prepared in each ----------
  async function courseView(el, ctx, place) {
    const n = ctx.ui.node, course = place.course;
    el.append(n('h1', { text: TITLE }));
    let c, state = null, failed = null;
    try { c = (await ctx.courses()).find(x => x.slug === course); } catch (e) { if (!ctx.signal.aborted) el.append(ctx.ui.errorLine(e)); return; }
    if (ctx.signal.aborted) return;
    if (!c) { el.append(n('p', { class: 'empty', text: 'Αυτό το μάθημα δεν υπάρχει πια στον φάκελό σου.' })); return; }
    el.append(n('p', { class: 'sub', text: c.title }));
    if (!c.lectures.length) { el.append(n('p', { class: 'empty', text: 'Αυτό το μάθημα δεν έχει ακόμη διαλέξεις.' })); return; }
    try { state = await readState(ctx, course); } catch (e) { failed = e; }
    if (ctx.signal.aborted) return;
    if (failed) el.append(ctx.ui.errorLine(failed));
    el.append(n('p', { class: 'note', text: 'Διάλεξε διάλεξη.' }));
    const grid = n('div', { class: 'cards' });
    for (const l of c.lectures) {
      const figs = state ? state.figures.filter(f => f && f.lecture === l.slug && boxesOf(f).some(b => b.checked)).length : 0;
      const tabs = state ? state.tables.filter(t => t && t.lecture === l.slug && lastTable(t)).length : 0;
      const had = [figs ? 'κουτιά σε ' + plural(figs, 'εικόνα', 'εικόνες') : '', tabs ? plural(tabs, 'πίνακας που έχεις γεμίσει', 'πίνακες που έχεις γεμίσει') : ''].filter(Boolean).join(' · ');
      grid.append(n('button', { class: 'card', type: 'button', on: { click: () => ctx.go({ module: ID, kind: 'lecture', course: course, lecture: l.slug }) } }, [
        n('b', { text: 'Διάλεξη ' + l.number + ' · ' + l.title }),
        n('span', { text: l.hasDigest ? plural(l.pages, 'διαφάνεια', 'διαφάνειες') + (l.hasNotes ? '' : ' · χωρίς σημειώσεις ακόμη') : 'δεν έχει διαβαστεί ακόμη' }),
        had ? n('span', { text: had }) : null]));
    }
    el.append(grid);
  }

  // ---------- a lecture: the three ways ----------
  async function lecture(el, ctx, place) {
    const n = ctx.ui.node, course = place.course, lec = place.lecture, where = { course: course, lecture: lec };
    el.append(n('h1', { text: TITLE }));
    let L, slides, state, notesFailed = null;
    const texts = [];
    try {
      const c = (await ctx.courses()).find(x => x.slug === course);
      L = c && c.lectures.find(x => x.slug === lec);
      if (ctx.signal.aborted) return;
      if (!L) { el.append(n('p', { class: 'empty', text: 'Αυτή η διάλεξη δεν υπάρχει πια στον φάκελό σου.' })); return; }
      slides = L.hasDigest ? await ctx.slides(course, lec) : [];
      state = await readState(ctx, course);
    } catch (e) {
      // A file that is there but did not read: say so and stop, so that nothing is written over it.
      if (!ctx.signal.aborted) el.append(ctx.ui.errorLine(e));
      return;
    }
    // The notes are only ever read here. One of them that is there but does not read closes «Γέμισε τον πίνακα» alone.
    try { for (const v of VERSIONS) texts.push([v, await ctx.lectureFile(course, lec, v[0])]); } catch (e) { notesFailed = e; }
    if (ctx.signal.aborted) return;
    el.append(n('p', { class: 'sub', text: 'Διάλεξη ' + L.number + ' · ' + L.title }));
    const hasNotes = texts.some(x => x[1] !== null);
    if (!slides.length && !hasNotes && !notesFailed) { el.append(n('p', { class: 'empty', text: UNREAD })); return; }

    // A figure whose slide the digest records as unreadable is not offered, and he is told how many were left out. One he has
    // already worked on (boxes, or a list from memory) stays: his work is never hidden. A remark alone takes nothing away.
    const worked = s => { const f = figEntry(state, lec, s.n); return !!f && (boxesOf(f).length > 0 || !!f.memory); };
    const figKind = slides.filter(s => FIG_KINDS.includes(s.kind)), figs = figKind.filter(s => !s.unreadable || worked(s)), unreadFigs = figKind.length - figs.length;
    // Every table of notes.md, then the tables of the other versions of the notes that notes.md does not have.
    const tables = [], known = new Set();
    for (const x of (notesFailed ? [] : texts)) {
      if (x[1] === null) continue;
      for (const t of parseTables(ctx, x[1], L.pages)) {
        const sig = strict(t.head.concat(...t.rows).map(c => c.text).join('|'));
        if (known.has(sig)) continue;
        known.add(sig);
        t.index = tables.length + 1;
        t.version = x[0][2];
        if (x[0][1]) t.key = x[0][1] + '-' + t.key;
        tables.push(t);
      }
    }
    const MODES = [['labels', 'Κρύψε τις ετικέτες'], ['table', 'Γέμισε τον πίνακα'], ['memory', 'Από μνήμης']];
    const body = n('div', { class: 'm-cover-body' });
    const tabButtons = MODES.map(m => n('button', { class: 'tab', type: 'button', text: m[1], 'aria-pressed': 'false', on: { click: () => open(m[0]) } }));
    el.append(n('div', { class: 'tabs', role: 'group', 'aria-label': 'Τρόπος εξάσκησης' }, tabButtons), body);

    // One screen at a time inside the view. What a screen started (a request, a change not yet saved) is ended or
    // saved when another screen replaces it, and when he leaves the view.
    let closing = [];
    const close = () => { for (const fn of closing.splice(0)) { try { fn(); } catch (e) { /* the screen is gone */ } } };
    ctx.onLeave(close);
    function screen() {
      close();
      const scr = n('div', { class: 'm-cover-screen' });
      body.textContent = '';
      body.append(scr);
      return scr;
    }
    const button = (label, act, cls) => n('button', { class: cls || 'quiet', type: 'button', text: label, on: { click: act } });
    const note = text => n('p', { class: 'note', text: text });
    const empty = text => n('p', { class: 'empty', text: text });
    const lines = () => { const ok = n('p', { class: 'note m-cover-said', role: 'status' }), bad = n('p', { class: 'error m-cover-said', role: 'alert' }); return { ok: ok, bad: bad, say(t) { ok.textContent = t || ''; bad.textContent = ''; }, fail(e) { ok.textContent = ''; bad.textContent = typeof e === 'string' ? e : ctx.say(e); } }; };
    const header = (back, backAct, kids) => {
      const h = n('h2', { tabindex: '-1' }, kids);
      return { el: n('div', { class: 'm-cover-head' }, [button('‹ ' + back, backAct, 'quiet small'), h]), h: h };
    };
    const refButton = k => ctx.ui.slideRef({ course: course, lecture: lec, n: k });
    const refList = ks => ks.map(k => refButton(k)).reduce((a, b) => a.concat([' ', b]), []);
    // A row of choices of which one is pressed. With opts.clear a second press on the pressed one takes it back.
    const pressGroup = (label, choices, picked, onPick, opts) => {
      const row = n('div', { class: 'chips' + (opts && opts.cls ? ' ' + opts.cls : ''), role: 'group', 'aria-label': label });
      let now = picked;
      const all = choices.map(c => n('button', { class: 'tab small', type: 'button', text: c[1], 'aria-pressed': String(c[0] === picked), on: { click: () => {
        now = opts && opts.clear && now === c[0] ? null : c[0];
        all.forEach((b, i) => b.setAttribute('aria-pressed', String(choices[i][0] === now)));
        onPick(now);
      } } }));
      row.append(...all);
      return row;
    };
    const lastLine = (when, knew, of) => 'τελευταία φορά (' + dateGr(when) + '): ' + knew + ' από ' + of + ' τα ήξερες';

    // Changes of state.json go one after the other; each reads the file again at that moment.
    let chain = Promise.resolve();
    function persist(change, said, okText) {
      chain = chain.then(() => saveState(ctx, course, change)).then(st => {
        state = st;
        if (!ctx.signal.aborted && said) said.say(okText || '');
        return true;
      }, e => {
        if (!ctx.signal.aborted && said) said.fail(e);
        return false;
      });
      return chain;
    }
    // «Τέλος» of a practice: the session goes into results.json once, then the «last time» into state.json. When the
    // second write fails the same button repeats that write alone, so the two files end up telling the same thing and
    // no session is ever added twice. make() gives { session, change, told } or null when there is nothing to keep.
    function finisher(scr, said, make, again) {
      let job = null, sent = false;
      const done = button('Τέλος', async () => {
        if (!job) { job = make(); if (!job) return; }
        done.disabled = true;
        if (!sent) {
          try { await ctx.shared.addSession(course, job.session); sent = true; }
          catch (e) { if (!ctx.signal.aborted) { said.fail(e); done.disabled = false; } job = null; return; }
          // What was judged is now on record: the marks stand as they are.
          for (const b of scr.querySelectorAll('.m-cover-mark button')) b.disabled = true;
        }
        const kept = await persist(job.change, said);
        if (ctx.signal.aborted || !done.isConnected) return;
        if (!kept) {
          said.bad.textContent += ' Το αποτέλεσμα γράφτηκε στο ιστορικό σου, όχι όμως στην «τελευταία φορά». Πάτα «Δοκίμασε ξανά την αποθήκευση».';
          done.textContent = 'Δοκίμασε ξανά την αποθήκευση';
          done.disabled = false;
          done.focus();
          return;
        }
        if (job.after) job.after();
        said.say(job.told);
        const next = button(again[0], again[1]);
        done.replaceWith(next);
        next.focus();
      }, 'primary');
      return done;
    }

    function open(mode) {
      ctx.local.set('mode', mode);
      tabButtons.forEach((b, i) => b.setAttribute('aria-pressed', String(MODES[i][0] === mode)));
      if (mode === 'table') tableList(); else picker(mode);
    }

    // ----- the figures of the lecture, for «Κρύψε τις ετικέτες» and «Από μνήμης» -----
    // back: the slide he comes back from; its card takes the keyboard, so that he goes on from where he was.
    function picker(mode, back) {
      const scr = screen();
      if (!slides.length) { scr.append(empty(UNREAD)); return; }
      if (!figs.length) { scr.append(empty(unreadFigs ? ctx.SAID.unreadable(unreadFigs) + ' Δεν έμεινε εικόνα ή σχήμα για εξάσκηση σε αυτή τη διάλεξη.' : 'Σε αυτή τη διάλεξη δεν βρέθηκαν διαφάνειες με εικόνα ή σχήμα.')); return; }
      scr.append(note(mode === 'labels'
        ? 'Διάλεξε εικόνα. Βάζεις μία φορά κουτιά πάνω στις ετικέτες της και μετά τις θυμάσαι μόνος σου. Η απάντηση είναι η ίδια η διαφάνεια.'
        : 'Διάλεξε εικόνα. Τη βλέπεις όσο θέλεις, την κρύβεις, γράφεις ό,τι έδειχνε και τη βλέπεις ξανά δίπλα στη λίστα σου. Δεν βαθμολογείται.'));
      if (unreadFigs) scr.append(n('p', { class: 'note m-cover-unread', text: ctx.SAID.unreadable(unreadFigs) }));
      const grid = n('div', { class: 'cards' });
      let from = null;
      for (const s of figs) {
        const f = figEntry(state, lec, s.n), facts = [];
        if (mode === 'labels') {
          const ready = boxesOf(f).filter(b => b.checked).length, last = lastLabels(f);
          facts.push(ready ? plural(ready, 'κουτί', 'κουτιά') : 'χωρίς κουτιά ακόμη');
          if (last) facts.push(lastLine(last.when, last.knew, last.of));
        } else if (f && f.memory && typeof f.memory.text === 'string') facts.push('τελευταία φορά (' + dateGr(f.memory.when) + ')');
        const title = s.film ? 'Διαγνωστική εικόνα' : firstLine(s.text, 64);
        const card = n('button', { class: 'card', type: 'button', 'aria-label': 'Διαφάνεια ' + s.n + (title ? ': ' + title : ''), on: { click: () => (mode === 'labels' ? figure(s) : memory(s)) } }, [
          n('b', { text: 'σ. ' + s.n }), title ? n('span', { text: title }) : null, facts.length ? n('span', { text: facts.join(' · ') }) : null]);
        ctx.imageUrl({ course: course, lecture: lec, n: s.n }).then(u => {
          if (!card.isConnected) return;
          if (u) card.prepend(n('img', { src: u, alt: '' })); else card.append(n('span', { class: 'pill', text: 'η εικόνα δεν βρέθηκε' }));
        }, () => {});
        if (s.n === back) from = card;
        grid.append(card);
      }
      scr.append(grid);
      if (from) from.focus();
    }

    // A figure on its stage: the picture, with the boxes laid over it in percent of its size.
    const place$ = (node, b) => { node.style.left = b.x + '%'; node.style.top = b.y + '%'; node.style.width = b.w + '%'; node.style.height = b.h + '%'; };
    function withPicture(scr, pane, s, draw) {
      ctx.imageUrl({ course: course, lecture: lec, n: s.n }).then(url => {
        if (!scr.isConnected) return;
        if (!url) { pane.append(empty('Η εικόνα αυτής της διαφάνειας δεν βρέθηκε.'), note('Χωρίς την εικόνα αυτή η εξάσκηση δεν γίνεται. Διάλεξε άλλη διαφάνεια.')); return; }
        draw(url);
      }, e => { if (scr.isConnected) pane.append(ctx.ui.errorLine(e)); });
    }

    // ----- «Κρύψε τις ετικέτες»: the boxes of one figure, and the practice with them -----
    function figure(s, wanted) {
      const scr = screen(), pane = n('div', { class: 'm-cover-screen' });
      const entry = figEntry(state, lec, s.n), boxes = boxesOf(entry);
      // What this screen knows of the file: the ids it held when it was read or last saved from here, and the highest
      // box number ever used. A box the file holds that is not among them was put there from somewhere else.
      let synced = new Set(boxes.map(b => b.id)), seq = seqOf(entry);
      const head = header('Όλες οι εικόνες', () => picker('labels', s.n), ['Κρύψε τις ετικέτες · διαφάνεια ' + s.n]);
      head.el.append(refButton(s.n));
      scr.append(head.el, pane);
      head.h.focus();
      withPicture(scr, pane, s, url => {
        const SUB = [['edit', 'Κουτιά'], ['practice', 'Εξάσκηση']];
        const first = wanted || (boxes.some(b => b.checked) ? 'practice' : 'edit');
        const inner = n('div', { class: 'm-cover-screen' });
        let stopEdit = null;
        const show = (k, focus) => { if (stopEdit) { stopEdit(); stopEdit = null; } inner.textContent = ''; if (k === 'edit') stopEdit = editor(url); else practice(url, focus); };
        closing.push(() => { if (stopEdit) { stopEdit(); stopEdit = null; } });
        pane.append(pressGroup('Τι θέλεις να κάνεις με αυτή την εικόνα', SUB, first, k => show(k)), inner);
        show(first);

        // The boxes: drawn with the mouse, or added and moved with the keyboard; saved after every change.
        function editor(pic) {
          let sel = null, drag = null, dirty = false, job = null, run = null, noImages = false;
          const undo = [];                                   // what was removed here, latest last: [[{ box, at }]]
          const said = lines(), panel = n('div', { class: 'stack' });
          const img = n('img', { class: 'm-cover-img', src: pic, alt: 'Διαφάνεια ' + s.n, draggable: 'false' });
          const stage = n('div', { class: 'm-cover-stage m-cover-edit' }, [img]);
          const label = (b, i) => 'Κουτί ' + (i + 1) + (b.name ? ': ' + b.name : '') + (b.checked ? '' : ' (πρόταση του Claude, δεν την έχεις ελέγξει· Enter για να τη δεχτείς)');
          const nodeOf = b => [...stage.querySelectorAll('.m-cover-box')].find(x => x.getAttribute('data-id') === b.id) || null;
          const at = e => { const r = img.getBoundingClientRect(); return { x: clamp((e.clientX - r.left) / (r.width || 1) * 100, 0, 100), y: clamp((e.clientY - r.top) / (r.height || 1) * 100, 0, 100) }; };
          const newId = () => { seq = Math.max(seq, ...boxes.map(b => idNum(b.id))) + 1; return 'b' + seq; };

          // Saving: the file is read again at that moment (saveState). Our boxes are written as they are now; a box
          // that was put on this figure from elsewhere since we last looked is kept beside them, never dropped.
          function store(text) {
            dirty = false;
            syncRunner(true);
            let merged = null;
            return persist(st => {
              const f = figSlot(st, lec, s.n), mine = boxes.map(b => Object.assign({}, b)), renamed = [], added = [];
              let top = Math.max(seq, seqOf(f), ...mine.map(b => idNum(b.id)));
              for (const o of boxesOf(f)) {
                if (synced.has(o.id)) continue;              // we have seen it: ours is its newer form, or we removed it
                const clash = mine.find(b => b.id === o.id); // two places gave the same number to two different boxes
                if (clash) { top += 1; renamed.push([clash.id, 'b' + top]); clash.id = 'b' + top; }
                if (mine.length < MAX_BOXES) { mine.push(o); added.push(o); }
              }
              f.boxes = mine;
              f.seq = top;
              const held = new Set(mine.map(b => b.id));
              for (const group of undo) for (const u of group) held.add(u.box.id);
              if (f.labels && Array.isArray(f.labels.missed)) f.labels.missed = f.labels.missed.filter(id => held.has(id));
              merged = { ids: mine.map(b => b.id), top: top, renamed: renamed, added: added };
            }, said, text || 'Τα κουτιά αποθηκεύτηκαν.').then(ok => {
              if (!ok || !merged) return ok;
              synced = new Set(merged.ids);
              seq = Math.max(seq, merged.top);
              for (const r of merged.renamed) { const b = boxes.find(x => x.id === r[0]); if (b) { b.id = r[1]; if (sel === r[0]) sel = r[1]; } }
              for (const o of merged.added) if (!boxes.some(b => b.id === o.id) && boxes.length < MAX_BOXES) boxes.push(o);
              if ((merged.renamed.length || merged.added.length) && stage.isConnected) { drawBoxes(false); drawPanel(); }
              return ok;
            });
          }

          function drawBoxes(focus) {
            for (const old of [...stage.querySelectorAll('.m-cover-box')]) old.remove();
            boxes.forEach((b, i) => {
              const node = n('button', { class: 'm-cover-box' + (b.checked ? '' : ' m-cover-sugg'), type: 'button', 'data-id': b.id, 'aria-pressed': String(b.id === sel), 'aria-label': label(b, i) },
                [n('span', { text: String(i + 1) }), n('span', { class: 'm-cover-grip', 'aria-hidden': 'true' })]);
              place$(node, b);
              node.addEventListener('focus', () => select(b.id));
              node.addEventListener('keydown', e => onKey(e, b, node));
              node.addEventListener('keyup', () => { if (dirty) { store(); drawPanel(); } });
              // Enter or Space on a suggestion that has the keyboard accepts it (a press of the mouse only selects it).
              node.addEventListener('click', e => { if (e.detail === 0 && !b.checked) accept(b); });
              stage.append(node);
              if (focus && b.id === sel) node.focus();
            });
          }
          function select(id) {
            if (sel === id) return;
            sel = id;
            for (const x of stage.querySelectorAll('.m-cover-box')) x.setAttribute('aria-pressed', String(x.getAttribute('data-id') === sel));
            drawPanel();
          }
          function touched(b, node) { b.checked = true; if (node) { node.classList.remove('m-cover-sugg'); node.setAttribute('aria-label', label(b, boxes.indexOf(b))); } }
          function accept(b) { touched(b, nodeOf(b)); drawPanel(); store('Η πρόταση έγινε κουτί σου.'); }
          // Where a box added without the mouse goes: the middle of the picture, or the next free place below and
          // beside it, so that two boxes never lie exactly on each other.
          function freeSpot() {
            const w = 20, h = 8;
            for (const x of [40, 64, 16]) for (const y of [46, 56, 66, 76, 86, 6, 16, 26, 36]) { const r = { x: x, y: y, w: w, h: h }; if (!boxes.some(o => overlap(o, r) > 0)) return r; }
            for (let k = 0; k < 500; k += 1) { const r = { x: 2 + (k * 7) % 77, y: 2 + (k * 11) % 89, w: w, h: h }; if (!boxes.some(o => o.x === r.x && o.y === r.y)) return r; }
            return { x: 40, y: 46, w: w, h: h };
          }
          function add(r) {
            if (boxes.length >= MAX_BOXES) { said.fail('Μια εικόνα παίρνει το πολύ ' + MAX_BOXES + ' κουτιά.'); return; }
            const b = { id: newId(), x: round(r.x), y: round(r.y), w: round(r.w), h: round(r.h), name: '', by: 'own', checked: true };
            boxes.push(b); sel = b.id;
            drawBoxes(true); drawPanel(); store();
          }
          // Removing is never final at once: what was removed waits for «Αναίρεση» as long as this screen is open.
          function remove(list, told) {
            const group = [];
            for (const b of list) { const i = boxes.indexOf(b); if (i >= 0) group.push({ box: b, at: i }); }
            if (!group.length) return;
            const i = group[0].at;
            for (const u of group) boxes.splice(boxes.indexOf(u.box), 1);
            undo.push(group);
            if (!boxes.some(x => x.id === sel)) sel = boxes.length ? boxes[Math.min(i, boxes.length - 1)].id : null;
            drawBoxes(true);
            drawPanel(sel && nodeOf({ id: sel }) === document.activeElement ? null : 'undo');
            store(told + ' Με το «Αναίρεση» γυρίζει πίσω.');
          }
          function restore() {
            const group = undo.pop();
            if (!group) return;
            let back = 0;
            for (const u of group) {
              if (boxes.length >= MAX_BOXES) break;
              boxes.splice(Math.min(u.at, boxes.length), 0, u.box); sel = u.box.id; back += 1;
            }
            drawBoxes(true); drawPanel();
            if (back < group.length) { store(' ').then(() => { if (stage.isConnected) said.fail('Δεν χώρεσαν όλα: μια εικόνα παίρνει το πολύ ' + MAX_BOXES + ' κουτιά.'); }); return; }
            store(back === 1 ? 'Το κουτί γύρισε πίσω.' : 'Τα κουτιά γύρισαν πίσω.');
          }
          function resize(b, dw, dh) {
            b.w = round(clamp(b.w + dw, 1.5, 100 - b.x)); b.h = round(clamp(b.h + dh, 1.5, 100 - b.y));
            const node = nodeOf(b); touched(b, node); if (node) place$(node, b);
          }
          function onKey(e, b, node) {
            const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
            if (d) {
              e.preventDefault();
              if (e.shiftKey) resize(b, d[0], d[1]);
              else { b.x = round(clamp(b.x + d[0], 0, 100 - b.w)); b.y = round(clamp(b.y + d[1], 0, 100 - b.h)); touched(b, node); place$(node, b); }
              dirty = true;
            } else if (e.key === 'Delete') { e.preventDefault(); remove([b], 'Το κουτί αφαιρέθηκε.'); }
          }

          stage.addEventListener('pointerdown', e => {
            if (e.button || drag) return;
            const hit = e.target instanceof Element ? e.target.closest('.m-cover-box') : null, p = at(e);
            if (hit) {
              const b = boxes.find(x => x.id === hit.getAttribute('data-id'));
              if (!b) return;
              hit.focus(); select(b.id);
              drag = { kind: e.target.classList.contains('m-cover-grip') ? 'size' : 'move', b: b, node: hit, p: p, from: { x: b.x, y: b.y, w: b.w, h: b.h }, moved: false };
            } else {
              if (boxes.length >= MAX_BOXES) { said.fail('Μια εικόνα παίρνει το πολύ ' + MAX_BOXES + ' κουτιά.'); return; }
              drag = { kind: 'new', p: p, node: n('div', { class: 'm-cover-box m-cover-new' }), r: null };
              stage.append(drag.node);
            }
            try { stage.setPointerCapture(e.pointerId); } catch (x) { /* no such pointer: the moves still reach the stage */ }
            e.preventDefault();
          });
          stage.addEventListener('pointermove', e => {
            if (!drag) return;
            const p = at(e), dx = p.x - drag.p.x, dy = p.y - drag.p.y, b = drag.b;
            if (drag.kind === 'new') {
              drag.r = { x: Math.min(drag.p.x, p.x), y: Math.min(drag.p.y, p.y), w: Math.abs(dx), h: Math.abs(dy) };
              place$(drag.node, drag.r);
              return;
            }
            if (Math.abs(dx) + Math.abs(dy) < 0.4 && !drag.moved) return;
            drag.moved = true;
            if (drag.kind === 'move') { b.x = round(clamp(drag.from.x + dx, 0, 100 - b.w)); b.y = round(clamp(drag.from.y + dy, 0, 100 - b.h)); }
            else { b.w = round(clamp(drag.from.w + dx, 1.5, 100 - b.x)); b.h = round(clamp(drag.from.h + dy, 1.5, 100 - b.y)); }
            place$(drag.node, b);
          });
          const drop = e => {
            if (!drag) return;
            const d = drag; drag = null;
            try { stage.releasePointerCapture(e.pointerId); } catch (x) { /* it was never held */ }
            if (d.kind === 'new') { d.node.remove(); if (d.r && d.r.w >= 1.5 && d.r.h >= 1.5) add(d.r); }
            else if (d.moved) { touched(d.b, d.node); drawPanel(); store(); }
          };
          stage.addEventListener('pointerup', drop);
          stage.addEventListener('pointercancel', drop);

          // The panel under the picture. It is drawn anew after a change; the keyboard stays on the control he pressed
          // (wanted names one to go to), or goes to the nearest thing that is still there.
          function drawPanel(wanted) {
            const had = wanted || (panel.contains(document.activeElement) ? document.activeElement.getAttribute('data-k') : null);
            panel.textContent = '';
            const b = boxes.find(x => x.id === sel) || null, i = boxes.indexOf(b), waiting = boxes.filter(x => !x.checked);
            const pb = (k, text, act, aria) => n('button', { class: 'quiet' + (aria ? ' small' : ''), type: 'button', text: text, 'data-k': k, 'aria-label': aria || null, on: { click: act } });
            const top = n('div', { class: 'row' }, [pb('add', 'Πρόσθεσε κουτί', () => add(freeSpot()))]);
            if (undo.length) top.append(pb('undo', 'Αναίρεση', restore));
            if (waiting.length) top.append(pb('nosugg', 'Αφαίρεσε όλες τις προτάσεις (' + waiting.length + ')', () => remove(waiting, waiting.length === 1 ? 'Η πρόταση αφαιρέθηκε.' : 'Οι προτάσεις αφαιρέθηκαν.')));
            panel.append(top);
            if (waiting.length) panel.append(n('p', { class: 'error', text: 'Τα κουτιά με διακεκομμένο περίγραμμα είναι προτάσεις του Claude και δεν έχουν ελεγχθεί. Κοίτα αν το καθένα κάθεται πάνω σε ετικέτα και δέξου το ή αφαίρεσέ το· όσα δεν δεχτείς δεν μπαίνουν στην εξάσκηση.' }));
            if (!b) { if (boxes.length) panel.append(note('Διάλεξε ένα κουτί για να του δώσεις όνομα, να αλλάξεις το μέγεθός του ή να το αφαιρέσεις.')); }
            else {
              const name = n('input', { class: 'field', type: 'text', id: 'm-cover-name', maxlength: String(MAX_NAME), autocomplete: 'off', 'data-k': 'name' });
              name.value = b.name;
              name.addEventListener('input', () => { b.name = name.value.slice(0, MAX_NAME); dirty = true; const node = nodeOf(b); if (node) node.setAttribute('aria-label', label(b, i)); });
              name.addEventListener('change', () => { if (dirty) store(); });
              name.addEventListener('keydown', e => { if (e.key === 'Enter' && dirty) store(); });
              const size = (k, text, aria, dw, dh) => pb(k, text, () => { resize(b, dw, dh); drawPanel(); store(); }, aria);
              panel.append(n('div', { class: 'box' }, [
                n('h3', { class: 'sec m-cover-said', text: 'Κουτί ' + (i + 1) + (!b.checked ? ' · πρόταση του Claude' : b.by === 'ai' ? ' · από πρόταση του Claude, που έλεγξες εσύ' : '') }),
                n('label', { for: 'm-cover-name', class: 'note', text: 'Όνομα του κουτιού (προαιρετικό, το βλέπεις αφού το ανοίξεις)' }), name,
                n('div', { class: 'row' }, [size('w-', 'Πλάτος −', 'Πιο στενό κουτί', -2, 0), size('w+', 'Πλάτος +', 'Πιο πλατύ κουτί', 2, 0), size('h-', 'Ύψος −', 'Πιο κοντό κουτί', 0, -2), size('h+', 'Ύψος +', 'Πιο ψηλό κουτί', 0, 2)]),
                n('div', { class: 'row' }, [
                  b.checked ? null : pb('accept', 'Δέξου αυτό το κουτί', () => accept(b)),
                  pb('remove', 'Αφαίρεσε αυτό το κουτί', () => remove([b], 'Το κουτί αφαιρέθηκε.'))]),
              ]));
            }
            if (had) {
              const again = [...panel.querySelectorAll('[data-k]')].find(x => x.getAttribute('data-k') === had)
                || (had === 'accept' && b ? nodeOf(b) : null) || panel.querySelector('[data-k="add"]');
              if (again) again.focus();
            }
            syncRunner();
          }

          // The one optional request: where boxes might go. Positions only; every one stays a suggestion until he checks it.
          const FULL = 'Η εικόνα έχει ήδη ' + MAX_BOXES + ' κουτιά, όσα παίρνει το πολύ. Για νέες προτάσεις αφαίρεσε πρώτα κάποια.';
          // The request is offered only while it can add something. Any later change of the boxes also clears the
          // line of the last request, which no longer describes what is on the picture.
          let off = false, told = '';
          function syncRunner(changed) {
            if (!run) return;
            if (changed && !job) told = '';
            if (noImages) { off = true; run.setEnabled(false, 'Από εδώ δεν στέλνονται εικόνες στο Claude, γι’ αυτό δεν μπορεί να προτείνει κουτιά. Τα φτιάχνεις με το χέρι.'); }
            else if (boxes.length >= MAX_BOXES) { off = true; run.setEnabled(false, (told ? told + ' ' : '') + FULL); }
            else if (!job && (off || changed)) { off = false; run.setEnabled(true); }
          }
          async function suggest(j) {
            job = j;
            try {
              const lim = await ctx.limits();
              if (!lim.images) throw problem('images_unavailable', 'Από εδώ δεν στέλνονται εικόνες στο Claude. Φτιάξε τα κουτιά με το χέρι.');
              const blob = await ctx.imageBlob({ course: course, lecture: lec, n: s.n });
              if (!blob) throw problem('image_rejected', 'Η εικόνα αυτής της διαφάνειας δεν βρέθηκε.');
              const types = Array.isArray(lim.images.mediaTypes) ? lim.images.mediaTypes : [];
              if ((lim.images.maxInputBytes && blob.size > lim.images.maxInputBytes) || (types.length && !types.includes(blob.type))) throw problem('image_rejected', 'Η εικόνα αυτής της διαφάνειας δεν μπορεί να σταλεί στο Claude από εδώ. Φτιάξε τα κουτιά με το χέρι.');
              j.say('Το Claude κοιτάζει τη διαφάνεια…');
              const v = await j.askJson(suggestPrompt(ctx, L.title, s, Math.max(2000, lim.maxPromptBytes - 24000)),
                { images: [blob], check: x => !!x && typeof x === 'object' && !Array.isArray(x) && Array.isArray(x.boxes) });
              if (ctx.signal.aborted || !stage.isConnected) return '';
              if (v.slide !== s.n) throw problem('invalid_json', 'Η απάντηση του Claude δεν αφορούσε αυτή τη διαφάνεια, γι’ αυτό δεν κρατήθηκε. Δοκίμασε ξανά.');
              if (!v.boxes.length) return 'Το Claude δεν βρήκε τυπωμένες ετικέτες σε αυτή τη διαφάνεια. Τα κουτιά γίνονται και με το χέρι.';
              const fresh = [];
              let dropped = 0, twice = 0, nofit = 0;
              for (const raw of v.boxes) {
                const b = raw && raw.slide === s.n ? cleanBox({ x: raw.x, y: raw.y, w: raw.w, h: raw.h }) : null;
                if (!b || b.w * b.h > 5000) { dropped += 1; continue; }                       // not a rectangle on this slide, or one that hides half the picture
                if (boxes.concat(fresh).some(o => sameSpot(o, b))) { twice += 1; continue; }        // there is a box there already
                if (boxes.length + fresh.length >= MAX_BOXES) { nofit += 1; continue; }             // a good box for which there is no room
                b.by = 'ai'; b.checked = false; b.name = '';
                fresh.push(b);
              }
              // A good box for which there is no room is not a badly made one: it is counted and told apart. Then the
              // picture is full, and the line that says so (FULL) follows what is told here.
              const room = nofit ? (nofit === 1 ? ' 1 ακόμη δεν χώρεσε.' : ' ' + nofit + ' ακόμη δεν χώρεσαν.') : '';
              if (!fresh.length && nofit) { told = 'Οι προτάσεις του Claude δεν χώρεσαν.'; syncRunner(); return told; }
              if (!fresh.length && dropped) throw problem('invalid_json', 'Καμία από τις προτάσεις του Claude δεν ήταν σωστά ορισμένη, γι’ αυτό δεν κρατήθηκε τίποτα. Φτιάξε τα κουτιά με το χέρι ή δοκίμασε ξανά.');
              if (!fresh.length) return 'Το Claude πρότεινε μόνο θέσεις που έχουν ήδη κουτί.';
              for (const b of fresh) { b.id = newId(); boxes.push(b); }
              drawBoxes(false); drawPanel();
              if (!(await store(' '))) return '';
              said.say('');
              told = 'Το Claude πρότεινε ' + plural(fresh.length, 'κουτί', 'κουτιά') + '. Έλεγξε κάθε πρόταση πάνω στην εικόνα πριν τη δεχτείς.'
                + (dropped ? (dropped === 1 ? ' 1 ακόμη δεν κρατήθηκε, επειδή δεν ήταν σωστά ορισμένη.' : ' ' + dropped + ' ακόμη δεν κρατήθηκαν, επειδή δεν ήταν σωστά ορισμένες.') : '') + room;
              syncRunner();
              return told;
            } finally { job = null; }
          }
          run = ctx.ui.runner({ label: 'Πρότεινε κουτιά', requests: 1, quiet: true, start: suggest });
          if (ctx.canAsk) ctx.limits().then(lim => { if (stage.isConnected && !lim.images) { noImages = true; syncRunner(); } }, () => {});

          inner.append(...[
            note('Σύρε πάνω στην εικόνα για να φτιάξεις κουτί πάνω από μια ετικέτα. Σύρε ένα κουτί για να το μετακινήσεις και τη γωνία του για να αλλάξεις το μέγεθός του. Με το πληκτρολόγιο: «Πρόσθεσε κουτί», μετά βελάκια για μετακίνηση, Shift και βελάκια για μέγεθος, Delete για αφαίρεση. Ό,τι αφαιρέσεις γυρίζει πίσω με το «Αναίρεση».'),
            stage, said.ok, said.bad, panel,
            n('h3', { class: 'sec', text: 'Προτάσεις από το Claude (προαιρετικό)' }),
            note('Το Claude κοιτάζει την εικόνα της διαφάνειας και προτείνει μόνο πού να μπουν κουτιά. Είναι προτάσεις που ελέγχεις εσύ, μία μία: τις δέχεσαι με το «Δέξου αυτό το κουτί» ή με Enter πάνω στο κουτί. Αν δεν πετύχει, τα κουτιά γίνονται όπως πάντα με το χέρι.'),
            s.film ? note('Σε διαγνωστική εικόνα το Claude προτείνει μόνο θέσεις τυπωμένων ετικετών· δεν διαβάζει ευρήματα. Είναι για μάθηση, όχι για πραγματικό ασθενή.') : null,
            run.el].filter(Boolean));
          drawBoxes(false); drawPanel();
          // Leaving the editor: a request that runs is stopped, and a move or a name not yet saved is saved now.
          return () => { if (job) job.stop(); if (dirty) store(); };
        }

        // The practice: every accepted box covers its label; he says what it hides, opens it, and marks how it went.
        function practice(pic, focus) {
          const active = boxes.filter(b => b.checked), waiting = boxes.length - active.length, said = lines();
          if (waiting) inner.append(note(waiting === 1 ? 'Υπάρχει 1 πρόταση του Claude που δεν έχεις ελέγξει· δεν μπαίνει στην εξάσκηση.' : 'Υπάρχουν ' + waiting + ' προτάσεις του Claude που δεν έχεις ελέγξει· δεν μπαίνουν στην εξάσκηση.'));
          if (!active.length) { inner.append(empty('Δεν έχεις ακόμη κουτιά σε αυτή την εικόνα. Φτιάξ’ τα στην καρτέλα «Κουτιά».')); return; }
          const last = lastLabels(figEntry(state, lec, s.n));
          // The boxes he marked «Δεν το ήξερα» last time, as far as they are still on the picture.
          const missed = new Set(last && Array.isArray(last.missed) ? last.missed.filter(id => active.some(b => b.id === id)) : []);
          if (last) {
            const line = lastLine(last.when, last.knew, last.of);
            inner.append(note(line.charAt(0).toUpperCase() + line.slice(1) + '.' + (missed.size ? ' Όσα δεν ήξερες τότε είναι σημειωμένα στη λίστα.' : '')));
          }
          inner.append(note('Γράψε τι κρύβει κάθε κουτί, άνοιξέ το και σημείωσε αν το ήξερες. Αν πατήσεις λάθος, πάτα το ίδιο ξανά για να το πάρεις πίσω. Η απάντηση είναι η ίδια η διαφάνεια.'));
          const stage = n('div', { class: 'm-cover-stage' }, [n('img', { class: 'm-cover-img', src: pic, alt: 'Διαφάνεια ' + s.n + ' με καλυμμένες ετικέτες' })]);
          const list = n('ol', { class: 'm-cover-list' }), marks = {}, rows = {};
          const toggle = (b, open) => {
            const r = rows[b.id];
            r.open = open === undefined ? !r.open : open;
            r.cover.classList.toggle('m-cover-open', r.open);
            r.cover.setAttribute('aria-label', 'Κουτί ' + r.k + (r.open ? ': ανοιχτό, πάτα για να το κρύψεις' : ': πάτα για να δεις τι κρύβει'));
            r.see.textContent = r.open ? 'Κρύψε' : 'Δες';
            if (r.open) r.after.hidden = false;
          };
          let firstGuess = null;
          active.forEach((b, i) => {
            const k = i + 1, cover = n('button', { class: 'm-cover-box m-cover-hide', type: 'button', on: { click: () => toggle(b) } }, [n('span', { text: String(k) })]);
            place$(cover, b);
            stage.append(cover);
            const guess = n('input', { class: 'field', type: 'text', autocomplete: 'off', 'aria-label': 'Κουτί ' + k + ': τι κρύβει;', placeholder: 'Τι κρύβει;' });
            if (!firstGuess) firstGuess = guess;
            const see = n('button', { class: 'quiet small', type: 'button', 'aria-label': 'Κουτί ' + k + ': δες ή κρύψε', on: { click: () => toggle(b) } });
            const after = n('div', { class: 'row', hidden: true }, [
              pressGroup('Κουτί ' + k + ': πώς πήγε', [['right', OUTCOME.right], ['wrong', OUTCOME.wrong]], null, o => { if (o) marks[b.id] = o; else delete marks[b.id]; }, { clear: true, cls: 'm-cover-mark' }),
              b.name ? n('span', { class: 'note', text: 'Το όνομα που του έδωσες: ' + b.name }) : null]);
            rows[b.id] = { k: k, cover: cover, see: see, after: after, open: true };
            list.append(n('li', { class: 'm-cover-item' }, [n('span', { class: 'm-cover-badge', text: String(k) }), guess, see,
              missed.has(b.id) ? n('span', { class: 'pill', text: 'την τελευταία φορά δεν το ήξερες' }) : null, after]));
            toggle(b, false);
          });
          const done = finisher(inner, said, () => {
            const items = active.map(b => ({ ref: 'fig-' + s.n + '-' + b.id, lecture: lec, slides: [s.n], outcome: marks[b.id] || 'skipped', judged: 'self' }));
            const knew = items.filter(x => x.outcome === 'right').length, of = items.filter(x => x.outcome !== 'skipped').length;
            if (!of) { said.say('Άνοιξε πρώτα ένα κουτί και σημείωσε αν το ήξερες.'); return null; }
            const labels = { when: stamp(ctx), knew: knew, of: of, missed: active.filter(b => marks[b.id] === 'wrong').map(b => b.id) };
            return {
              session: { lecture: lec, kind: 'labels', items: items },
              change: st => { figSlot(st, lec, s.n).labels = labels; },
              after: () => { if (stage.isConnected) active.forEach(b => toggle(b, true)); },
              told: knew + ' από ' + of + ' τα ήξερες.' + (of < items.length ? ' ' + (items.length - of === 1 ? '1 δεν το σημείωσες.' : (items.length - of) + ' δεν τα σημείωσες.') : '') + ' Κρατήθηκε.',
            };
          }, ['Ξανά', () => show('practice', true)]);
          inner.append(stage, list, n('div', { class: 'row' }, [done]), said.ok, said.bad);
          if (focus && firstGuess) firstGuess.focus();
        }
      });
    }

    // ----- «Από μνήμης»: look, hide, list, look again. Nothing is graded. -----
    function memory(s) {
      const scr = screen(), pane = n('div', { class: 'm-cover-screen' });
      const head = header('Όλες οι εικόνες', () => picker('memory', s.n), ['Από μνήμης · διαφάνεια ' + s.n]);
      scr.append(head.el, pane);
      head.h.focus();
      withPicture(scr, pane, s, url => {
        const picture = alt => n('div', { class: 'm-cover-stage' }, [n('img', { class: 'm-cover-img', src: url, alt: alt })]);
        look();
        function look(again) {
          pane.textContent = '';
          const f = figEntry(state, lec, s.n), hide = button('Κρύψε την εικόνα', write, 'primary');
          pane.append(note('Κοίτα την όσο θέλεις. Όταν είσαι έτοιμος, κρύψ’ την και γράψε ό,τι έδειχνε.'), picture('Διαφάνεια ' + s.n), n('div', { class: 'row' }, [hide, refButton(s.n)]));
          if (f && f.memory && typeof f.memory.text === 'string' && f.memory.text) {
            pane.append(n('details', { class: 'fold' }, [n('summary', { text: 'Τι είχες γράψει την τελευταία φορά (' + dateGr(f.memory.when) + ')' }), n('pre', { class: 'm-cover-mine', text: f.memory.text })]));
          }
          if (again) hide.focus();
        }
        function write() {
          pane.textContent = '';
          const area = n('textarea', { class: 'field', id: 'm-cover-list', rows: '8', maxlength: String(MAX_TEXT) });
          const show = button('Δείξε την ξανά', () => compare(area.value), 'primary');
          pane.append(note('Η εικόνα είναι κρυμμένη. Δεν υπάρχει χρόνος και δεν βαθμολογείται.'),
            n('label', { for: 'm-cover-list', text: 'Γράψε ό,τι έδειχνε η εικόνα, ένα πράγμα σε κάθε γραμμή' }), area, n('div', { class: 'row' }, [show]));
          area.focus();
        }
        function compare(text) {
          pane.textContent = '';
          const mine = String(text || '').slice(0, MAX_TEXT).trim(), said = lines();
          const right = n('div', { class: 'stack' }, [n('h3', { class: 'sec m-cover-said', text: 'Η λίστα σου' }), mine ? n('pre', { class: 'm-cover-mine', text: mine }) : note('Δεν έγραψες κάτι.')]);
          const left = n('div', { class: 'stack' }, [n('h3', { class: 'sec m-cover-said' }, ['Η διαφάνεια ', refButton(s.n)]), picture('Διαφάνεια ' + s.n)]);
          const again = button('Ξανά από την αρχή', () => look(true));
          pane.append(note('Σύγκρινε μόνος σου τη λίστα σου με τη διαφάνεια. Δεν βαθμολογείται.'), n('div', { class: 'm-cover-pair' }, [left, right]));
          // A film: its caption on his slide is the answer, and it follows the picture folded away.
          if (s.film && s.figure) pane.append(n('details', { class: 'fold' }, [n('summary', { text: 'Από τη λεζάντα της διαφάνειας' }), ctx.ui.md(s.figure, where)]));
          pane.append(n('div', { class: 'row' }, [again]), said.ok, said.bad);
          head.h.focus();
          if (mine) persist(st => { figSlot(st, lec, s.n).memory = { when: stamp(ctx), text: mine }; }, said, 'Η λίστα σου κρατήθηκε.');
        }
      });
    }

    // ----- «Γέμισε τον πίνακα» -----
    const colName = (t, c) => t.head[c].text || 'Στήλη ' + (c + 1);
    const tableName = t => 'Πίνακας ' + t.index + (t.title ? ' · ' + t.title : '');
    // back: the key of the table he comes back from; its card takes the keyboard.
    function tableList(back) {
      const scr = screen();
      if (notesFailed) { scr.append(ctx.ui.errorLine(notesFailed), note('Οι σημειώσεις αυτής της διάλεξης δεν διαβάστηκαν ολόκληρες, γι’ αυτό δεν προσφέρεται κανένας πίνακας. Οι άλλοι δύο τρόποι δουλεύουν κανονικά.')); return; }
      if (!hasNotes) { scr.append(empty('Αυτή η διάλεξη δεν έχει σημειώσεις ακόμη, γι’ αυτό δεν υπάρχουν πίνακες για συμπλήρωση.')); return; }
      if (!tables.length) { scr.append(empty('Οι σημειώσεις αυτής της διάλεξης δεν έχουν πίνακες. Αν θέλεις, ζήτα σημειώσεις «με πίνακες» στη συνομιλία σου.')); return; }
      scr.append(note('Διάλεξε πίνακα από τις σημειώσεις σου. Κρύβονται κελιά, τα γεμίζεις από μνήμης και μετά τα συγκρίνεις ένα ένα με τις σημειώσεις και τις διαφάνειές τους.'));
      const grid = n('div', { class: 'cards' });
      let from = null;
      for (const t of tables) {
        const last = lastTable(tabEntry(state, lec, t.key)), marked = last ? last.hidden - (num(last.skipped) ? last.skipped : 0) : 0;
        const card = n('button', { class: 'card', type: 'button', on: { click: () => tableSetup(t) } }, [
          n('b', { text: tableName(t) }),
          n('span', { text: plural(t.rows.length, 'γραμμή', 'γραμμές') + ' · ' + plural(t.head.length, 'στήλη', 'στήλες') + (t.version ? ' · από τις ' + t.version : '') }),
          last ? n('span', { text: lastLine(last.when, last.right, Math.max(marked, last.right)) }) : null]);
        if (t.key === back) from = card;
        grid.append(card);
      }
      scr.append(grid);
      if (from) from.focus();
    }
    const tableHead = (t, back, backAct) => header(back, backAct, [tableName(t)]);

    function tableSetup(t) {
      const scr = screen(), all = [];
      // A cell that is empty or «—» in his notes is one the slides do not fill: there is nothing to remember in it.
      t.rows.forEach((r, ri) => r.forEach((c, ci) => { if (!c.blank) all.push([ri, ci]); }));
      let how = ctx.local.get('how') === 'count' ? 'count' : 'cols', count = Math.max(1, Math.round(all.length / 2));
      const cols = new Set(t.head.map((h, c) => c).filter(c => c > 0));
      const head = tableHead(t, 'Όλοι οι πίνακες', () => tableList(t.key)), told = n('p', { class: 'note', role: 'status' }), choice = n('div', { class: 'stack' });
      const chosen = () => (how === 'cols' ? all.filter(p => cols.has(p[1])) : all.slice(0, clamp(count, 0, all.length)));
      const start = button('Ξεκίνα', () => {
        const round$ = (Number(ctx.local.get('round')) || 0) + 1;
        ctx.local.set('round', round$);
        const hidden = how === 'cols' ? chosen() : sample(all, clamp(count, 1, all.length), Math.floor(ctx.now().getTime() / 1000) + round$ * 7919 + t.index);
        if (hidden.length) tableFill(t, hidden);
      }, 'primary');
      const sync = () => {
        const k = chosen().length;
        told.textContent = k ? (k === 1 ? 'Θα κρυφτεί 1 κελί.' : 'Θα κρυφτούν ' + k + ' κελιά.') : (how === 'cols' ? 'Διάλεξε τουλάχιστον μία στήλη.' : 'Γράψε πόσα κελιά να κρυφτούν.');
        start.disabled = !k;
      };
      const drawChoice = () => {
        choice.textContent = '';
        if (how === 'cols') {
          const row = n('div', { class: 'chips', role: 'group', 'aria-label': 'Στήλες που θα κρυφτούν' });
          t.head.forEach((h, c) => {
            const b = n('button', { class: 'tab small', type: 'button', text: colName(t, c), 'aria-pressed': String(cols.has(c)), on: { click: () => { if (cols.has(c)) cols.delete(c); else cols.add(c); b.setAttribute('aria-pressed', String(cols.has(c))); sync(); } } });
            row.append(b);
          });
          choice.append(note('Ποιες στήλες να κρυφτούν;'), row);
        } else {
          const box = n('input', { class: 'field m-cover-count', type: 'number', id: 'm-cover-count', min: '1', max: String(all.length), step: '1' });
          box.value = String(count);
          box.addEventListener('input', () => { const v = Math.floor(Number(box.value)); count = v >= 1 ? Math.min(v, all.length) : 0; sync(); });
          choice.append(n('label', { for: 'm-cover-count', class: 'note', text: 'Πόσα κελιά να κρυφτούν, διαλεγμένα στην τύχη (1 έως ' + all.length + ');' }), box);
        }
        sync();
      };
      scr.append(head.el);
      head.h.focus();
      if (!all.length) { scr.append(empty('Αυτός ο πίνακας δεν έχει κελιά με κείμενο.')); return; }
      scr.append(pressGroup('Πώς να κρυφτούν τα κελιά', [['cols', 'Ολόκληρες στήλες'], ['count', 'Κελιά στην τύχη']], how, k => { how = k; ctx.local.set('how', k); drawChoice(); }),
        choice, told, ctx.ui.budgetLine(0), n('div', { class: 'row' }, [start]));
      drawChoice();
    }

    // Under a table, on every screen that shows it: the slide its «Πηγή πίνακα» line names.
    const sourceLine = t => (t.source.length ? n('p', { class: 'note' }, ['Πηγή πίνακα: '].concat(refList(t.source))) : null);
    function tableFill(t, hidden) {
      const scr = screen(), head = tableHead(t, 'Άλλη επιλογή κελιών', () => tableSetup(t)), inputs = [];
      const isHidden = (r, c) => hidden.some(p => p[0] === r && p[1] === c);
      const tbody = n('tbody');
      t.rows.forEach((row, r) => {
        tbody.append(n('tr', {}, row.map((c, ci) => {
          if (!isHidden(r, ci)) return n('td', {}, [c.text].concat(refList(c.refs)));
          // A field that grows with what he writes, so that a long cell can be read over before the reveal.
          const box = n('textarea', { class: 'field m-cover-cell', rows: '1', maxlength: String(MAX_CELL), autocomplete: 'off', 'aria-label': 'Γραμμή ' + (r + 1) + ', στήλη ' + colName(t, ci) });
          box.addEventListener('input', () => { box.style.height = 'auto'; box.style.height = (box.scrollHeight + 2) + 'px'; });
          inputs.push({ r: r, c: ci, box: box });
          return n('td', {}, [box]);
        })));
      });
      const table = n('table', {}, [n('thead', {}, [n('tr', {}, t.head.map(h => n('th', { scope: 'col', text: h.text })))]), tbody]);
      scr.append(...[head.el, note('Γέμισε τα κενά κελιά από μνήμης. Όσα δεν θυμάσαι άφησέ τα κενά. Κάθε πεδίο μεγαλώνει όσο γράφεις (έως ' + MAX_CELL + ' χαρακτήρες).'),
        n('div', { class: 'md' }, [n('div', { class: 'tablewrap' }, [table])]),
        sourceLine(t),
        t.explained ? note('Κάτω από αυτόν τον πίνακα οι σημειώσεις σου έχουν και γραμμή «↳ Επεξήγηση:», δηλαδή κάτι που πρόσθεσε το Claude και δεν είναι από τις διαφάνειες. Θα τη δεις μαζί με ολόκληρο τον πίνακα μετά τη σύγκριση.') : null,
        n('div', { class: 'row' }, [button('Δες και σύγκρινε', () => tableCompare(t, inputs.map(x => ({ r: x.r, c: x.c, mine: x.box.value.replace(/[ \t]+/g, ' ').trim().slice(0, MAX_CELL) }))), 'primary')])].filter(Boolean));
      head.h.focus();
    }

    function tableCompare(t, answers) {
      const scr = screen(), head = tableHead(t, 'Όλοι οι πίνακες', () => tableList(t.key)), said = lines(), tbody = n('tbody');
      for (const a of answers) {
        const cell = t.rows[a.r][a.c], rowName = a.c === 0 ? 'Γραμμή ' + (a.r + 1) : (t.rows[a.r][0].text || 'Γραμμή ' + (a.r + 1));
        // The page judges one thing only: an answer that is the notes' cell, sign for sign. Even then the mark is his:
        // «Το ήξερα» is pressed for him and he can change it or take it back.
        a.same = !!strict(a.mine) && strict(a.mine) === strict(cell.text);
        a.outcome = a.same ? 'right' : null;
        a.own = false;
        const how = pressGroup(rowName + ', ' + colName(t, a.c) + ': πώς πήγε', [['right', OUTCOME.right], ['partly', OUTCOME.partly], ['wrong', OUTCOME.wrong]], a.outcome, o => { a.outcome = o; a.own = true; }, { clear: true, cls: 'm-cover-mark' });
        const none = cell.from.length ? null : n('span', { class: 'note', text: cell.bad.length
          ? '(οι σημειώσεις γράφουν ' + cell.bad.map(k => 'σ. ' + k).join(', ') + ', που δεν υπάρχει σε αυτή τη διάλεξη)' : '(χωρίς παραπομπή σε διαφάνεια)' });
        tbody.append(n('tr', {}, [
          n('th', { scope: 'row', text: rowName + ' · ' + colName(t, a.c) }),
          n('td', {}, [a.mine ? n('span', { class: 'm-cover-typed', text: a.mine }) : n('span', { class: 'note', text: '(κενό)' })]),
          n('td', {}, [n('div', {}, [cell.text].concat(refList(cell.from), none ? [' ', none] : [])),
            n('div', { class: 'm-cover-how' }, [a.same ? n('span', { class: 'pill ok', text: 'Ίδιο με τις σημειώσεις' }) : null, how])])]));
      }
      const count = (items, o) => items.filter(x => x.outcome === o).length;
      const done = finisher(scr, said, () => {
        const items = answers.map(a => ({ ref: 'tab-' + t.key + '-r' + (a.r + 1) + 'c' + (a.c + 1), lecture: lec, slides: t.rows[a.r][a.c].from.slice(), outcome: a.outcome || 'skipped', judged: a.same && !a.own && a.outcome === 'right' ? 'key' : 'self' }));
        if (count(items, 'skipped') === items.length) { said.say('Σημείωσε πρώτα πώς πήγε τουλάχιστον ένα κελί.'); return null; }
        const last = { when: stamp(ctx), hidden: items.length, right: count(items, 'right'), partly: count(items, 'partly'), wrong: count(items, 'wrong'), skipped: count(items, 'skipped') };
        return {
          session: { lecture: lec, kind: 'table', items: items },
          change: st => { const e = tabEntry(st, lec, t.key); if (e) { e.title = t.title; e.last = last; } else st.tables.push({ lecture: lec, key: t.key, title: t.title, last: last }); },
          told: OUTCOME.right + ': ' + last.right + ' · ' + OUTCOME.partly + ': ' + last.partly + ' · ' + OUTCOME.wrong + ': ' + last.wrong + (last.skipped ? ' · χωρίς σημείωση: ' + last.skipped : '') + '. Κρατήθηκε.',
        };
      }, ['Ξανά με άλλα κελιά', () => tableSetup(t)]);
      scr.append(...[head.el, note('Κελί προς κελί: αριστερά ό,τι έγραψες, δεξιά ό,τι λένε οι σημειώσεις σου, με τη διαφάνεια από όπου βγαίνει. Κάτω από το καθένα σημειώνεις εσύ πώς πήγε· αν πατήσεις λάθος, πάτα το ίδιο ξανά για να το πάρεις πίσω.'),
        n('div', { class: 'md' }, [n('div', { class: 'tablewrap' }, [n('table', {}, [
          n('thead', {}, [n('tr', {}, ['Κελί', 'Έγραψες', 'Στις σημειώσεις σου'].map(x => n('th', { scope: 'col', text: x })))]), tbody])])]),
        sourceLine(t),
        n('div', { class: 'row' }, [done]), said.ok, said.bad,
        n('h3', { class: 'sec', text: 'Ολόκληρος ο πίνακας, όπως είναι στις σημειώσεις σου' + (t.version ? ' (' + t.version + ')' : '') }), ctx.ui.md(t.src, where)].filter(Boolean));
      head.h.focus();
    }

    // ----- where to start: a deep link, or where he was last -----
    const args = place.args || {}, kept = ctx.local.get('mode');
    const mode = MODES.some(m => m[0] === args.mode) ? args.mode : MODES.some(m => m[0] === kept) ? kept : (figs.length || !tables.length ? 'labels' : 'table');
    open(mode);
    const wanted = Number(args.slide) ? figs.find(s => s.n === Number(args.slide)) : null;
    if (wanted && mode === 'labels') figure(wanted); else if (wanted && mode === 'memory') memory(wanted);
  }

  window.StudyModules = window.StudyModules || [];
  window.StudyModules.push({
    id: ID,
    title: TITLE,
    places: ['home', 'course', 'lecture'],
    render(el, ctx, place) {
      ctx.ui.styles(CSS);
      return place.kind === 'lecture' ? lecture(el, ctx, place) : place.kind === 'course' ? courseView(el, ctx, place) : home(el, ctx);
    },
    // The quiet line on the card: what he has prepared, as plain facts. Reads its own file only. At home it adds up his
    // courses and names the course when the line is about one (ctx.text.cardLine).
    async summary(ctx, place) {
      try {
        const home = place.kind !== 'course' || !place.course, courses = home ? await ctx.courses() : [{ slug: place.course, title: '' }], within = [];
        let figs = 0, tabs = 0;
        for (const c of courses) {
          let st;
          try { st = await readState(ctx, c.slug); } catch (e) { continue; }
          const f = st.figures.filter(x => x && boxesOf(x).some(b => b.checked)).length, t = st.tables.filter(x => lastTable(x)).length;
          figs += f; tabs += t;
          if (f || t) within.push(c.title);
        }
        const parts = [figs ? 'Κουτιά σε ' + plural(figs, 'εικόνα', 'εικόνες') : '', tabs ? plural(tabs, 'πίνακας που έχεις γεμίσει', 'πίνακες που έχεις γεμίσει') : ''].filter(Boolean);
        return parts.length ? { text: ctx.text.cardLine(parts.join(' · '), home ? within : []) } : null;
      } catch (e) { return null; }
    },
  });
})();
