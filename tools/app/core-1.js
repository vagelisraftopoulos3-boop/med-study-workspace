// One page, two ways to get the student's material. A bar at the bottom of every screen asks Claude about what is on
// that screen, and opens into the conversation he has had there.
//
//   Installed as a desktop app (tools the Claude desktop app provides): it reads his study folder
//   directly, so what he sees is always what is on disk. Layout of that folder: docs/formats.md.
//       <workspace>/my/courses/<course>/{course.md, learnings.md, glossary.md, outline.md}
//       <workspace>/my/courses/<course>/lectures/<lecture>/{notes.md, digest.md, slides/pNNN.png}
//       <workspace>/my/courses/<course>/xrays/<xray>/{read.md, image.png}
//       <workspace>/my/courses/<course>/revision-course.md, lectures/<lecture>/revision.md
//       <workspace>/my/courses/<course>/books/<book>/{toc.md, chapters/<nn>/{notes.md, pages/pNNN.png}}
//
//   Anywhere else (iPad, browser): it reads the copy published beside it by the "ipad" skill:
//       library.json, c/<course>/...
//
// Everything read from his files is shown as text or as sanitised Markdown, never as raw HTML.

const el = id => document.getElementById(id);
const count = (n, one, many) => n + ' ' + (n === 1 ? one : many);
// part: which page of an open lecture is shown (null for notes.md; a key of PART_FILE for another version of the notes, the
// board or the revision sheet). search: the word being looked for, while the results are on screen. style: set while
// «Πώς θέλω τις σημειώσεις μου» is on screen ({ course: slug, or null for all courses }).
// make: set while the screen that starts a run of «notes made here» is shown (openMake).
// screen: { id, args } while a registered screen is up (Study.open, ext.js).
// turns: the conversation of the place on screen. images: what this view may send to Claude as pictures (sample.limits().images), or null.
const state = { mode: null, lib: null, course: null, tab: 'lectures', item: null, part: null, search: null, style: null, make: null, screen: null, slide: null, sample: null, images: null, turns: [], ws: null, installOffer: null, bare: false };
const CONFIG = '~/.med-study/workspace.json';   // where the workspace folder is recorded for the app
let desktop = null;

function node(tag, props, kids) {
  const n = document.createElement(tag);
  for (const k in (props || {})) {
    if (k === 'text') n.textContent = props[k];
    else if (k === 'on') for (const e in props.on) n.addEventListener(e, props.on[e]);
    else n.setAttribute(k, props[k]);
  }
  for (const c of (kids || [])) n.append(c);
  return n;
}
const txt = s => document.createTextNode(s);
const clean = p => String(p).replace(/\\/g, '/').replace(/\/+$/, '');
const errText = e => String((e && e.message) || e);
// His own material: in the app, only what lies under my/ in the study folder. Links, pictures and stored places may lead nowhere else.
const inMy = p => !!p && (state.mode !== 'folder' || p.startsWith(state.ws + '/my/'));

// ---------- Where the material comes from ----------
const textCache = new Map();
const urlCache = new Map();
// Pictures are kept only while the view that shows them is open: memory does not grow, and a refresh shows what is on disk now.
function dropImages() { for (const u of urlCache.values()) URL.revokeObjectURL(u); urlCache.clear(); }

const reader = {            // published copy
  async text(path) {
    if (textCache.has(path)) return textCache.get(path);
    const r = await fetch(path);
    if (!r.ok) throw new Error('missing ' + path);
    const t = await r.text(); textCache.set(path, t); return t;
  },
  async url(path) { return path; },
  async blob(path) { const r = await fetch(path); if (!r.ok) throw new Error('missing ' + path); return r.blob(); },
  async library() {
    const lib = JSON.parse(await this.text('library.json'));
    if (!lib || !Array.isArray(lib.courses)) throw new Error('library');
    return lib;
  },
};

const mime = p => /\.jpe?g$/i.test(p) ? 'image/jpeg' : /\.webp$/i.test(p) ? 'image/webp' : /\.gif$/i.test(p) ? 'image/gif' : 'image/png';

const folder = {            // his study folder, through the desktop app
  async text(path) { return desktop.fs.readFile(path, 'utf8'); },
  async blob(path) { return new Blob([await desktop.fs.readFile(path)], { type: mime(path) }); },
  async url(path) {
    if (urlCache.has(path)) return urlCache.get(path);
    const u = URL.createObjectURL(await this.blob(path));
    if (urlCache.has(path)) { URL.revokeObjectURL(u); return urlCache.get(path); }   // asked twice at once
    urlCache.set(path, u); return u;
  },
  // A folder that is not there is an empty list. One that is there but cannot be read is an error to show.
  async list(path) {
    try { return await desktop.fs.readdir(path); }
    catch (e) { if (await desktop.fs.exists(path).catch(() => false)) throw e; return []; }
  },
  async dirs(path) { return (await this.list(path)).filter(e => e.isDirectory && !e.name.startsWith('.')).map(e => e.name).sort(); },
  async files(path) { return (await this.list(path)).filter(e => e.isFile && !e.name.startsWith('.')).map(e => e.name).sort(); },
  async maybe(path) { try { return await desktop.fs.readFile(path, 'utf8'); } catch (e) { return null; } },   // for showing only, never before a write
  async library() {
    if (!(await isWorkspace(state.ws))) throw new Error('study folder not reachable');
    const root = state.ws + '/my/courses';
    const courses = [];
    for (const slug of await this.dirs(root)) {
      const base = root + '/' + slug;
      const head = await this.maybe(base + '/course.md');
      const c = { slug: slug, title: firstHeading(head) || slug, path: base, lectures: [], xrays: [], books: [], revision: await desktop.fs.exists(base + '/revision-course.md') };
      for (const l of await this.dirs(base + '/lectures')) {
        const lp = base + '/lectures/' + l;
        const digest = await this.maybe(lp + '/digest.md');
        const hasNotes = await desktop.fs.exists(lp + '/notes.md');
        const names = await this.files(lp).catch(() => []);       // for the further versions of the notes and the board (docs/formats.md)
        const field = k => { const m = digest && new RegExp('^' + k + ':\\s*(.+)$', 'm').exec(digest); return m ? m[1].trim() : ''; };
        const title = (firstHeading(digest) || '').replace(/^Digest:\s*/, '') || l.replace(/^\d+-/, '');
        // What the card says. These are the app's own words: «διαβάστηκε» in course.md (docs/formats.md) means that the AI
        // finished reading the slides, which on a card reads as if he had studied the lecture.
        const read = digest ? (field('status') === 'complete' ? Number(field('pages')) || Number(field('read-through')) || 1 : Number(field('read-through')) || 0) : 0;
        let status = 'νέα';
        if (hasNotes) status = 'σημειώσεις έτοιμες';
        else if (digest && field('status') === 'complete') status = 'λείπουν οι σημειώσεις';
        else if (read > 0) status = 'η ανάγνωση έμεινε στη σ. ' + read;
        c.lectures.push({ slug: l, number: (/^(\d+)/.exec(l) || [, ''])[1], title: title, pages: Number(field('pages')) || 0, path: lp,
          ready: hasNotes, pdf: await desktop.fs.exists(lp + '/source.pdf'), status: status, read: read, digested: !!digest && field('status') === 'complete', films: filmPages(digest),
          revision: await desktop.fs.exists(lp + '/revision.md'),
          versions: VERSIONS.map(v => v[0]).filter(k => names.includes(PART_FILE[k])), board: names.includes('board.md') });
      }
      for (const x of await this.dirs(base + '/xrays')) {
        const xp = base + '/xrays/' + x;
        const read = await this.maybe(xp + '/read.md');
        if (read === null) continue;
        const image = (await this.files(xp)).find(f => /^image\.(png|jpe?g|webp|gif)$/i.test(f)) || '';
        c.xrays.push({ slug: x, title: firstHeading(read) || x, image: image, path: xp, src: filmSource(read, xp), from: readFacts(read).from || '' });
      }
      // Books: only the chapters that have notes are listed (a book is worked one chapter at a time). «offset» is how far
      // the PDF's page numbers run ahead of the ones printed in the book (docs/formats.md).
      for (const b of await this.dirs(base + '/books')) {
        const bp = base + '/books/' + b, toc = await this.maybe(bp + '/toc.md'), off = toc && /^offset:\s*(-?\d+)/m.exec(toc);
        const book = { slug: b, title: firstHeading(toc) || b, offset: off ? Number(off[1]) : 0, path: bp, chapters: [] };
        for (const ch of await this.dirs(bp + '/chapters')) {
          const notes = await this.maybe(bp + '/chapters/' + ch + '/notes.md');
          if (notes !== null) book.chapters.push({ slug: ch, title: firstHeading(notes) || 'Κεφάλαιο ' + ch, path: bp + '/chapters/' + ch });
        }
        if (book.chapters.length) { book.pdf = await desktop.fs.exists(bp + '/source.pdf'); c.books.push(book); }
      }
      courses.push(c);
    }
    // What waits in my/inbox. An image is known by its name there, and another file can come under the same name; so
    // each image also has its size and date (inboxSig), which is what a half-way reading of it is checked against.
    const inbox = state.ws + '/my/inbox';
    let listed = null;
    try { listed = (await desktop.fs.readdir(inbox)).filter(e => e.isFile && !e.name.startsWith('.')).map(e => e.name).sort(); } catch (e) { listed = null; }
    const waits = listed || await this.files(inbox), sigs = {};
    for (const f of waits) if (/\.(png|jpe?g)$/i.test(f)) sigs[f] = await inboxSig(f);
    if (listed) pruneFilms(listed, sigs);        // only after a listing that succeeded: a failed one says nothing about what has left
    return { synced: '', courses: courses, inbox: waits, sigs: sigs, setup: await isSetUp() };
  },
};
// Whether «ξεκίνα» has been run in this study folder: my/profile.md is there (CLAUDE.md). A check that fails says nothing,
// and nothing is held back for it. The line that says what to do first is the same wherever something would be made.
const isSetUp = () => desktop.fs.exists(state.ws + '/my/profile.md').catch(() => true);
const NOT_SET = 'Ο χώρος μελέτης σου δεν έχει στηθεί ακόμη. Άνοιξε τον φάκελο μελέτης στο Claude και γράψε «ξεκίνα»: εκεί λες τα μαθήματά σου και φτιάχνονται όλα μαζί.';
let source = reader;

function firstHeading(md) { const m = md && /^#\s+(.+)$/m.exec(md); return m ? m[1].trim() : ''; }

// The slides of a lecture that hold a radiograph or another diagnostic image: the digest marks them «kind: xray» / «kind: imaging»
// under their «## σ. N» heading (docs/formats.md). Lines of slide text are indented there, so only the field itself matches.
function filmPages(digest) {
  const out = [];
  for (const part of (digest || '').split(/^## σ\.\s*/m).slice(1)) {
    const n = parseInt(part, 10), k = /^kind:\s*(xray|imaging)\s*$/m.exec(part);
    if (n > 0 && k) out.push({ n: n, kind: k[1] });
  }
  return out;
}
// Which slide a filed film was taken from: its read.md names the slide image in «source-image», and older reads only say «from: Δ07 σ. 37».
function filmSource(read, dir) {
  const head = (read || '').split(/\n\s*\n/)[0];
  const image = /^source-image:\s*(\S.*)$/m.exec(head), from = /^from:\s*Δ\s*(\d+)\s*σ\.\s*(\d+)/m.exec(head);
  return { image: image ? resolve(dir + '/read.md', image[1].trim()) || '' : '', lecture: from ? Number(from[1]) : 0, page: from ? Number(from[2]) : 0 };
}

// The small «key: value» lines under the title of a read.md (docs/formats.md), by key.
function readFacts(read) {
  const out = {}, m = /^# .*\n((?:[a-z-]+:.*(?:\n|$))+)/.exec(read || '');
  for (const line of (m ? m[1] : '').split('\n')) { const k = /^([a-z-]+):\s*(.*)$/.exec(line); if (k) out[k[1]] = k[2].trim(); }
  return out;
}

// Resolve a relative link found in a Markdown file against the folder that file is in.
function resolve(base, href) {
  if (/^[a-z]+:/i.test(href) || href.startsWith('#')) return null;
  if (href.includes('\\')) return null;          // on Windows «..\..» walks up too, and the check for my/ reads only «/»
  const parts = base.split('/'); parts.pop();
  for (const seg of href.split('/')) {
    if (seg === '.' || seg === '') continue;
    if (seg === '..') parts.pop(); else parts.push(seg);
  }
  return parts.join('/');
}

// ----- Note styles (docs/formats.md, "Note styles"): the five choices, the fixed lines that save them, the line that states them -----
// «key» is the exact text of the line in his files; Claude reads and writes the same lines. «title» and «says» are what
// «Πώς θέλω τις σημειώσεις μου» shows for the choice (tables are named in full there: «πίνακας» is also the board of a lecture).
const STYLE = [
  { name: 'length', key: 'Μήκος σημειώσεων', values: ['σύντομες', 'κανονικές', 'αναλυτικές'], dflt: 'κανονικές', title: 'Μήκος σημειώσεων', says: [
    'Σύντομες: μόνο ό,τι πρέπει να θυμάσαι (ορισμοί, ταξινομήσεις, κριτήρια, αριθμοί), περίπου το ένα τρίτο των κανονικών.',
    'Κανονικές: ό,τι λέει κάθε διαφάνεια, γραμμένο για να διαβάζεται: μικρές παράγραφοι, λίστες και πίνακες όπου ταιριάζουν.',
    'Αναλυτικές: κάθε μηχανισμός βήμα βήμα, με επεξηγήσεις εκεί όπου οι διαφάνειες λένε λίγα.'] },
  { name: 'tables', key: 'Πίνακες', values: ['ναι', 'όχι'], dflt: 'ναι', title: 'Πίνακες μέσα στις σημειώσεις', says: [
    'Πίνακας όπου οι διαφάνειες συγκρίνουν ή ταξινομούν πράγματα. Με «Όχι», οι ίδιες συγκρίσεις γράφονται ως γραμμές.'] },
  { name: 'diagrams', key: 'Διαγράμματα', values: ['ναι', 'όχι'], dflt: 'όχι', title: 'Διαγράμματα', says: [
    'Σχήματα με κουτιά και βέλη για μηχανισμούς και βήματα αποφάσεων, μόνο με όσα γράφουν οι διαφάνειες. Ανατομία δεν σχεδιάζεται.'] },
  { name: 'figures', key: 'Εικόνες από τις διαφάνειες', values: ['ναι', 'όχι'], dflt: 'όχι', title: 'Εικόνες από τις διαφάνειες', says: [
    'Τα σχήματα και οι εικόνες του καθηγητή μέσα στις σημειώσεις, κάτω από το σημείο που τα εξηγεί. Οι ακτινογραφίες μπαίνουν χωρίς τη λεζάντα τους· η λεζάντα είναι κλειστή από κάτω.'] },
  { name: 'questions', key: 'Ερωτήσεις αυτοελέγχου στο τέλος', values: ['ναι', 'όχι'], dflt: 'ναι', title: 'Ερωτήσεις αυτοελέγχου στο τέλος', says: [
    'Λίγες προαιρετικές ερωτήσεις στο τέλος κάθε διάλεξης, με τις απαντήσεις κλειστές.'] },
];
const STYLE_GENERAL = 'Σημειώσεις';                        // the section of my/preferences.md that holds them for every course
const STYLE_COURSE = 'Προτιμήσεις για αυτό το μάθημα';      // the section of a course.md that holds them for that course
// The pages a lecture can have beside notes.md: one more version of its notes in each other length (the key is also in
// the file's name), «Πίνακας της διάλεξης» and the revision sheet. PART_NAME is the Latin word in the name of an exported file.
const VERSIONS = [['syntomes', 'σύντομες'], ['kanonikes', 'κανονικές'], ['analytikes', 'αναλυτικές']];
const PART_FILE = { notes: 'notes.md', syntomes: 'notes-syntomes.md', kanonikes: 'notes-kanonikes.md', analytikes: 'notes-analytikes.md', board: 'board.md', revision: 'revision.md' };
const PART_NAME = { notes: 'simeioseis', syntomes: 'syntomes', kanonikes: 'kanonikes', analytikes: 'analytikes', board: 'pinakas', revision: 'epanalipsi' };
const noteVersion = key => !key || key === 'notes' || VERSIONS.some(v => v[0] === key);      // a page that is notes (not the board, not the sheet)
const capital = t => t.charAt(0).toUpperCase() + t.slice(1);

// The lines of one «## heading» section: from the heading to the next «## » or the end of the file.
function sectionRange(lines, heading) {
  const start = lines.findIndex(l => l.trim() === '## ' + heading);
  if (start < 0) return null;
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) if (/^## /.test(lines[i])) { end = i; break; }
  return { start: start, end: end };
}
// A line counts when, trimmed, it starts with «- », the key and a colon; its value is the first word after the colon.
// undefined: not a line of this choice. null: the line is there, with a value that is not one of the choice's own.
function lineValue(line, choice) {
  const t = line.trim(), head = '- ' + choice.key + ':';
  if (!t.startsWith(head)) return undefined;
  const word = t.slice(head.length).trim().split(/\s+/)[0] || '';
  return choice.values.includes(word) ? word : null;
}
// The fixed lines of a section, as { length: 'σύντομες', … } with only the ones that are there and valid. The last one holds.
function readStyleLines(md, heading) {
  const out = {}, lines = (md || '').split('\n'), r = sectionRange(lines, heading);
  if (!r) return out;
  for (let i = r.start + 1; i < r.end; i += 1) for (const ch of STYLE) {
    const v = lineValue(lines[i], ch);
    if (v) out[ch.name] = v; else if (v === null) delete out[ch.name];
  }
  return out;
}
// The other bullets of the section: wishes in his own words, which the app shows and never changes.
function freeWishes(md, heading) {
  const lines = (md || '').split('\n'), r = sectionRange(lines, heading), out = [];
  if (!r) return out;
  for (let i = r.start + 1; i < r.end; i += 1) {
    const t = lines[i].trim();
    if (t.startsWith('- ') && !/^- (—|…)$/.test(t) && !STYLE.some(ch => lineValue(t, ch) !== undefined)) out.push(t.slice(2).trim());
  }
  return out;
}
// Set one fixed line in a section and leave every other line of the file as it is (value null takes the line away, so that
// a course follows the general choice again). Where the line goes when it is new: docs/formats.md, "Writing a line".
function writeStyleLine(md, heading, choice, value) {
  const lines = md.split('\n'), r = sectionRange(lines, heading), cr = /\r$/.test(lines[0]);        // a file from Windows keeps its line ends
  const bare = '- ' + choice.key + ': ' + value;
  const insert = (i, text) => {
    if (i < lines.length) lines.splice(i, 0, text + (cr ? '\r' : ''));
    else { if (cr && lines.length && !/\r$/.test(lines[lines.length - 1])) lines[lines.length - 1] += '\r'; lines.push(text); }
  };
  if (!r) {                 // a file without the section gets it at its end
    if (value === null) return md;
    const eol = cr ? '\r\n' : '\n';
    return md.replace(/\s*$/, '') + eol + eol + '## ' + heading + eol + bare + eol;
  }
  const mine = [], fixed = [], holders = [];
  let bullets = 0;
  for (let i = r.start + 1; i < r.end; i += 1) {
    const t = lines[i].trim();
    if (lineValue(t, choice) !== undefined) mine.push(i);
    if (STYLE.some(ch => lineValue(t, ch) !== undefined)) fixed.push(i);
    if (/^- (—|…)$/.test(t)) holders.push(i);
    if (t.startsWith('- ')) bullets += 1;
  }
  if (value === null) {
    for (const i of mine.reverse()) lines.splice(i, 1);
    const left = sectionRange(lines, heading);
    if (mine.length && !lines.slice(left.start + 1, left.end).some(l => l.trim())) insert(left.start + 1, '- —');     // the section is never left empty
    return lines.join('\n');
  }
  if (mine.length) {
    const at = mine[mine.length - 1];
    lines[at] = bare + (/\r$/.test(lines[at]) ? '\r' : '');
    for (const i of mine.slice(0, -1).reverse()) lines.splice(i, 1);
    return lines.join('\n');
  }
  if (holders.length === 1 && bullets === 1) lines[holders[0]] = bare + (/\r$/.test(lines[holders[0]]) ? '\r' : '');
  else insert(fixed.length ? fixed[fixed.length - 1] + 1 : r.start + 1, bare);
  return lines.join('\n');
}
// The check before a file of his is written: apart from the fixed lines (and the placeholder) of that one section, and
// the section's heading when it had to be added, the two texts are the same, line for line.
function onlyStyleLines(before, after, heading) {
  const rest = md => {
    const lines = md.split('\n'), r = sectionRange(lines, heading);
    return lines.filter((l, i) => !(r && i > r.start && i < r.end && (STYLE.some(ch => lineValue(l, ch) !== undefined) || /^- (—|…)$/.test(l.trim())))).map(l => l.replace(/\r$/, '')).join('\n');
  };
  const a = rest(before), b = rest(after);
  if (a === b) return true;
  const base = a.replace(/\s*$/, '');
  return !sectionRange(before.split('\n'), heading) && b.startsWith(base) && b.slice(base.length).trim() === '## ' + heading;
}
// The length a notes file is written in: the first part of its «Μορφή:» line, which stands above the first «## » heading.
// A file without the line was made before styles existed and reads as «κανονικές» (docs/formats.md).
function noteLength(md) {
  for (const raw of (md || '').split('\n')) {
    if (/^## /.test(raw)) break;
    if (raw.startsWith('Μορφή:')) return raw.slice(6).split(/[\u00B7\u0387]/).map(x => x.trim()).find(x => STYLE[0].values.includes(x)) || STYLE[0].dflt;
  }
  return STYLE[0].dflt;
}

// ----- Diagrams (docs/formats.md, "Diagrams"): a small, fixed part of the Mermaid language, checked here before anything is drawn -----
const DG_BOX = '([A-Z][0-9]?)(?:\\["([^"]*)"\\]|\\{"([^"]*)"\\})?';
const DG_LINE = new RegExp('^\\s*' + DG_BOX + '(?:\\s*-->(?:\\|"([^"]*)"\\|)?\\s*' + DG_BOX + ')?\\s*$');
// Reads a block. null: it is not of the allowed form, and is shown as text. Otherwise its arrows in words («Α → Β»), one
// for each line of the block: what a screen reader says for the drawing, and what «Βρες» matches.
function readDiagram(code) {
  const lines = String(code).replace(/\r/g, '').split('\n').filter(l => l.trim() !== '');
  if (!lines.length || !/^flowchart (TD|LR)$/.test(lines[0].trim())) return null;
  const boxes = new Map(), onArrow = new Set(), rows = [];
  let arrows = 0, ok = true;
  const text = t => { if (t !== undefined && (!t.trim() || t.length > 60 || /[<>&#|`\\]/.test(t))) ok = false; };
  const box = (id, t) => { if (t !== undefined) { if (boxes.get(id)) ok = false; boxes.set(id, t); text(t); } else if (!boxes.has(id)) boxes.set(id, null); };
  for (const l of lines.slice(1)) {
    const m = DG_LINE.exec(l);
    if (!m) return null;
    box(m[1], m[2] !== undefined ? m[2] : m[3]);
    if (m[5]) { arrows += 1; text(m[4]); box(m[5], m[6] !== undefined ? m[6] : m[7]); onArrow.add(m[1]); onArrow.add(m[5]); }
    rows.push([m[1], m[5] || '', m[4] || '']);
  }
  for (const [id, t] of boxes) if (t === null || !onArrow.has(id)) ok = false;
  if (!ok || !boxes.size || boxes.size > 12 || arrows > 16) return null;
  return rows.map(r => boxes.get(r[0]) + (r[1] ? ' → ' + boxes.get(r[1]) + (r[2] ? ' (' + r[2] + ')' : '') : ''));
}
// The drawing library comes from the CDN, at one fixed version, the first time a page has a diagram to draw. If it does
// not come, the diagrams stay as text and a later page tries again.
// «wait»: how long it may take to come. A request that neither arrives nor fails (a stalled connection) counts as a
// library that did not come: without the bound every diagram would say «σχεδιάζεται…» for ever and an export would wait
// with it. One timer for one load; nothing is asked again by it.
const DIAGRAM = { src: 'https://cdn.jsdelivr.net/npm/mermaid@11.17.2/dist/mermaid.min.js', lib: null, n: 0, wait: 12000 };
const DIAGRAM_SAID = {
  wait: 'Το διάγραμμα σχεδιάζεται…',
  failed: 'Το διάγραμμα δεν μπόρεσε να σχεδιαστεί· το βλέπεις ως κείμενο.',
  source: 'Το διάγραμμα δεν σχεδιάστηκε, γιατί η γραμμή «Πηγή διαγράμματος» λείπει από κάτω του· το βλέπεις ως κείμενο.',
};
function diagramLibrary() {
  if (DIAGRAM.lib) return DIAGRAM.lib;
  const got = new Promise((ok, bad) => {
    if (window.mermaid) { ok(); return; }
    const tag = node('script', { src: DIAGRAM.src });
    const late = setTimeout(() => { tag.remove(); bad(new Error('the library took too long')); }, DIAGRAM.wait);
    tag.addEventListener('load', () => { clearTimeout(late); if (window.mermaid) ok(); else bad(new Error('the library did not start')); });
    tag.addEventListener('error', () => { clearTimeout(late); tag.remove(); bad(new Error('the library did not load')); });
    document.head.append(tag);
  }).then(() => {
    // Laid out in the page's own font (the drawing is measured with it); the colours come from the page's stylesheet.
    const font = getComputedStyle(document.documentElement).getPropertyValue('--font-body').trim() || 'sans-serif';
    window.mermaid.initialize({ startOnLoad: false, securityLevel: 'strict', theme: 'base', htmlLabels: false, suppressErrorRendering: true,
      fontFamily: font, flowchart: { htmlLabels: false, useMaxWidth: true } });
    return window.mermaid;
  });
  DIAGRAM.lib = got;
  got.catch(() => { if (DIAGRAM.lib === got) DIAGRAM.lib = null; });
  return got;
}
// Draw the diagrams of a block that mdBox left waiting, one by one: a block that fails stays as its text and the rest
// are still drawn. live: the block is on screen, and the place he is reading at is held while a box changes its height.
async function drawDiagrams(root, live) {
  const waiting = [...root.querySelectorAll('figure.diagram[data-pending]')];
  if (!waiting.length) return;
  let lib = null;
  try { lib = await diagramLibrary(); } catch (e) { lib = null; }
  for (const fig of waiting) {
    if (!fig.hasAttribute('data-pending')) continue;
    const code = fig.querySelector('pre').textContent, words = fig.dataset.words || '';
    let svg = null;
    if (lib) {
      const id = 'dg' + (DIAGRAM.n += 1);
      try {
        const made = await lib.render(id, code);
        // The library's answer is markup: it goes through the sanitiser like everything else, and its own colours (a
        // style block) are left out, so that the page's stylesheet colours the drawing.
        const safe = DOMPurify.sanitize(made.svg, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['style'], RETURN_DOM_FRAGMENT: true });
        svg = safe.querySelector('svg');
      } catch (e) { svg = null; }
      const left = document.getElementById('d' + id); if (left) left.remove();       // what a failed drawing may leave behind
    }
    const keep = live && fig.isConnected && el('view').contains(fig) ? spot() : null;
    fig.removeAttribute('data-pending');
    if (svg) {
      svg.removeAttribute('aria-roledescription');
      svg.setAttribute('role', 'img'); svg.setAttribute('aria-label', 'Διάγραμμα. ' + words);
      const desc = document.createElementNS('http://www.w3.org/2000/svg', 'desc');
      desc.textContent = words;                       // the arrows in words: part of the page's text, never drawn
      svg.prepend(desc);
      // A wide drawing is not squeezed into the column until its words cannot be read: below three quarters of its own
      // size its box scrolls sideways instead, as a wide table does.
      const wide = svg.viewBox && svg.viewBox.baseVal ? svg.viewBox.baseVal.width : 0;
      if (wide) svg.style.minWidth = Math.round(wide * 0.75) + 'px';
      fig.textContent = ''; fig.append(svg);
    } else fig.querySelector('.note').textContent = DIAGRAM_SAID.failed;
    if (keep && keep.at) goTo(keep);
  }
}

// One «~» is not a strike-through: «(~50%) … (~10%)» and «20~40 mg» are numbers of his slides, and the library would
// strike out what stands between two of them and drop both signs. Only «~~…~~» strikes (a rule that returns nothing
// makes no token, and the sign stays as text).
if (window.marked) marked.use({ tokenizer: { del(src) {
  const m = /^~~(?=[^\s~])([\s\S]*?[^\s~])~~(?=[^~]|$)/.exec(src);
  if (m) return { type: 'del', raw: m[0], text: m[1], tokens: this.lexer.inlineTokens(m[1]) };
} } });
// Markdown as a block for the page: sanitised, each table in a wrapper that can scroll sideways, links and pictures tied to his own files.
// Text from his files, from a PDF or from Claude is never trusted as markup. Only plain HTML comes through (no SVG, no
// MathML, nothing that plays or loads from an address), with no names of its own: an id or a name gets a prefix, so it
// cannot stand in for a part of the app (el('dock-log')), and class and data-* are the app's alone (the looks of its own
// buttons, a diagram «waiting to be drawn»).
function mdBox(text, basePath) {
  let html = null;
  if (window.marked && window.DOMPurify) {
    html = DOMPurify.sanitize(marked.parse(text, { mangle: false, headerIds: false }), {
      USE_PROFILES: { html: true }, SANITIZE_NAMED_PROPS: true, ALLOW_DATA_ATTR: false,
      FORBID_TAGS: ['style', 'form', 'input', 'button', 'textarea', 'select', 'iframe', 'script', 'video', 'audio', 'source', 'track', 'image', 'map', 'area'],       // an image map is a link the app does not tie down
      FORBID_ATTR: ['style', 'color', 'bgcolor', 'onerror', 'onclick', 'srcset', 'poster', 'background', 'usemap', 'ismap'],
    });
  }
  if (html === null) return node('pre', { text: text, style: 'white-space:pre-wrap;font:inherit' });
  const box = node('div', { class: 'md' });
  box.innerHTML = html;
  box.querySelectorAll('[class]').forEach(e => {
    const lang = e.tagName === 'CODE' ? [...e.classList].find(c => /^language-[\w-]+$/.test(c)) : null;      // the one class the Markdown library writes itself
    if (lang) e.className = lang; else e.removeAttribute('class');
  });
  // A link inside his files or in an answer may only lead to his own material.
  const allowed = inMy;
  box.querySelectorAll('table').forEach(t => { const w = node('div', { class: 'tablewrap' }); t.replaceWith(w); w.append(t); });
  // The line that states the style of a notes file («Μορφή: …») reads as a quiet line under the subtitle.
  for (const k of box.children) { if (k.tagName === 'H2') break; if (k.tagName === 'P' && /^Μορφή:/.test(k.textContent)) { k.classList.add('morfi'); break; } }
  // A diagram: only a block of the allowed form whose next line names its slides is drawn; any other is shown as text.
  // The box holds the block's own text first, and drawDiagrams puts the drawing in its place.
  box.querySelectorAll('pre > code.language-mermaid').forEach(code => {
    const pre = code.parentElement, block = code.textContent.replace(/\s+$/, ''), next = pre.nextElementSibling;
    const sourced = !!next && next.tagName === 'P' && /^Πηγή διαγράμματος:/.test(next.textContent.trim()) && !!next.querySelector('a');
    const said = node('p', { class: 'note' }), fig = node('figure', { class: 'diagram' }, [node('pre', { text: block }), said]);
    const words = readDiagram(block);
    if (!words) said.textContent = DIAGRAM_SAID.failed;
    else if (!sourced) said.textContent = DIAGRAM_SAID.source;
    else { fig.setAttribute('data-pending', ''); said.textContent = DIAGRAM_SAID.wait; }
    if (words) fig.dataset.words = words.join('. ');       // its arrows in words, for «Βρες» (openHit) and for the drawing's description
    pre.replaceWith(fig);
  });
  box.querySelectorAll('img').forEach(img => {
    const p = resolve(basePath, img.getAttribute('src') || '');
    img.removeAttribute('src');
    if (!allowed(p)) { img.remove(); return; }
    img.dataset.path = p;             // so that an export can put the picture itself into the file (exportNode)
    // A picture that stands alone in its paragraph is a figure of the notes: its words (the alt text) are shown under it.
    const alt = img.getAttribute('alt') || '', holder = img.parentElement;
    let frame = img;
    if (holder && holder.tagName === 'P' && holder.children.length === 1 && !holder.textContent.trim()) {
      frame = node('figure', { class: 'fig' });
      holder.replaceWith(frame); frame.append(img);
      if (alt) frame.append(node('figcaption', { text: alt }));
    }
    // Pressing it opens that picture beside the notes: the slide itself, or the cut-out as it is (never the whole slide
    // of a cut-out, which would show a film's caption before he has looked).
    const n = /\/p(\d+)\.[a-z]+$/i.exec(p), open = () => openSlide(p, n ? 'σ. ' + Number(n[1]) : alt);
    img.setAttribute('role', 'button'); img.setAttribute('tabindex', '0');
    img.setAttribute('aria-label', (alt ? alt + '. ' : '') + 'Άνοιγμα δίπλα σε μεγάλο μέγεθος');
    img.addEventListener('click', open);
    img.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
    // A picture that is not there (not sent to the iPad, or gone from the folder) leaves no broken frame behind.
    const gone = () => frame.remove();
    img.addEventListener('error', gone);
    source.url(p).then(u => img.setAttribute('src', u), gone);
  });
  box.querySelectorAll('a').forEach(a => {
    const href = a.getAttribute('href') || '';
    const p = resolve(basePath, href);
    if (!p) { if (!/^https:\/\//i.test(href)) a.removeAttribute('href'); else { a.setAttribute('rel', 'noopener'); webLink(a, href); } return; }
    if (!allowed(p)) { a.removeAttribute('href'); return; }
    a.setAttribute('href', '#');
    if (/\.(png|jpe?g|webp|gif)$/i.test(p)) {
      a.classList.add('slide');
      a.dataset.slide = p;            // so that the chips of the open slide can be lit (markSlide)
      a.addEventListener('click', e => { e.preventDefault(); openSlide(p, a.textContent); });
    } else {
      a.addEventListener('click', e => { e.preventDefault(); followFile(p); });
    }
  });
  return box;
}
// A web address in his notes or in an answer (a guideline, a licence that a slide prints). The app's window shows only
// the app: a press never leaves it. It copies the address and says so beside the link, for him to open in his browser.
// The link keeps its address, so an exported file (made from a copy, which carries no listeners) has a working link.
function webLink(a, href) {
  const stay = e => {
    e.preventDefault();
    const said = node('span', { class: 'note', role: 'status' });
    if (a.nextElementSibling && a.nextElementSibling.matches('span.note[role="status"]')) a.nextElementSibling.remove();
    a.after(said);
    const tell = t => { said.textContent = ' ' + t; setTimeout(() => said.remove(), 6000); };
    let going; try { going = navigator.clipboard.writeText(href); } catch (err) { going = Promise.reject(err); }
    going.then(() => tell(WEB_SAID.copied), () => tell(WEB_SAID.shown + href + ')'));
  };
  a.addEventListener('click', stay);
  a.addEventListener('auxclick', stay);        // the middle button would open it in a window of its own
}
const WEB_SAID = { copied: '(Η διεύθυνση αντιγράφηκε· επικόλλησέ τη στο πρόγραμμα περιήγησής σου.)', shown: '(Ο σύνδεσμος δεν ανοίγει μέσα στην εφαρμογή· η διεύθυνσή του είναι ' };
function renderMarkdown(target, text, basePath) {
  target.textContent = '';
  const box = mdBox(text, basePath);
  target.append(box);
  if (state.slide) markSlide();
  drawDiagrams(box, true).catch(() => {});        // not waited for: the text is on screen at once, each drawing follows when it is ready
}

// A link to another Markdown file: open the lecture, X-ray, book chapter or course page it belongs to, if the library knows it.
function followFile(path) {
  for (const c of state.lib.courses) {
    for (const l of c.lectures || []) if (path.startsWith(l.path + '/')) return show(c.slug, 'lectures', l.slug, partOf(l, path));
    for (const x of c.xrays || []) if (path.startsWith(x.path + '/')) return show(c.slug, 'xrays', x.slug);
    for (const b of c.books || []) for (const ch of b.chapters || []) if (path.startsWith(ch.path + '/')) return show(c.slug, 'books', b.slug + '/' + ch.slug);
    for (const [key] of tabsOf(c)) if (TAB_FILE[key] && path === c.path + '/' + TAB_FILE[key]) return show(c.slug, key);
  }
}

// Which page of a lecture a file is: a link to a further version, the board or the sheet opens that page, anything else the notes.
function partOf(l, path) {
  const key = Object.keys(PART_FILE).find(k => path === l.path + '/' + PART_FILE[k]) || 'notes';
  const there = key === 'revision' ? l.revision : key === 'board' ? l.board : key === 'notes' || (l.versions || []).includes(key);
  return there && key !== 'notes' ? key : null;
}

function course() { return (state.lib && state.lib.courses.find(c => c.slug === state.course)) || null; }

// How he chose to read each lecture last (its notes in another length, or its board), kept in the page's own storage: a
// lecture opens on that page again. Nothing is kept for a lecture he reads as notes.md, and the revision sheet does not
// count: it is opened for a look, and the lecture still opens on the notes he reads.
const PARTS = 'med-study-parts';
function chosenPart(courseSlug, lecture) {
  try { const all = JSON.parse(localStorage.getItem(PARTS)) || {}, key = all[courseSlug + '/' + lecture]; return typeof key === 'string' && key !== 'revision' && PART_FILE[key] ? key : null; } catch (e) { return null; }
}
function choosePart(courseSlug, lecture, key) {
  try {
    const all = JSON.parse(localStorage.getItem(PARTS)) || {};
    if (key) all[courseSlug + '/' + lecture] = key; else delete all[courseSlug + '/' + lecture];
    localStorage.setItem(PARTS, JSON.stringify(all));
  } catch (e) { /* storage unavailable: the lecture simply opens on its notes */ }
  findIndex = null;             // «Βρες» reads the version he reads
}

// part: left out, a lecture opens on the page he chose last; null is its notes.md, whatever he chose.
function show(courseSlug, tab, item, part) {
  savePlace();                  // where he was in the screen he is leaving, for «Συνέχισε»
  closeSlide();
  state.course = courseSlug || null; state.tab = tab || 'lectures'; state.item = item || null;
  state.part = part !== undefined ? part || null : state.item && state.tab === 'lectures' ? chosenPart(state.course, state.item) : null;
  state.search = null;          // any other screen ends the search; the word stays in its field
  state.style = null; state.make = null;
  const left = state.screen !== null;       // a registered screen is left: what changed on disk under it is picked up once, after the draw
  state.screen = null;
  dropImages();
  el('app').classList.remove('open'); el('menu').setAttribute('aria-expanded', 'false');
  const drawn = render();
  el('read').scrollTop = 0;
  savePlace();
  if (left) drawn.then(refreshOnReturn, () => {});
  return drawn;
}

