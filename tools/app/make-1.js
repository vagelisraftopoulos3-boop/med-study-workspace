// ---------- Notes made here, inside the app (desktop app only) ----------
// What the «notes» skill does in the chat (.claude/skills/notes/SKILL.md), done from this window with requests to Claude
// on his own plan: file the PDF, turn its pages into images with the workspace's own page tool, read the slides into
// digest.md a few at a time, look again at the ones that were not read well, write the notes from the digest in parts,
// and update the course. The files, their formats and the rules are those of docs/formats.md, so that the chat and the
// app can continue each other's work. One lecture at a time. Every request belongs to a run that one press of his
// started; after a failure the run stops and never asks again by itself; «Συνέχισε» picks it up from what is on disk.
const KINDS = ['title', 'text', 'figure', 'table', 'xray', 'imaging', 'mixed', 'other'];
const BATCH = 8, LOOK_MOST = 8;         // slides in one reading request; second looks in one lecture
// The longest file whose notes are made here. The plan of the notes needs every slide's entry in one request, and past
// about 300 slides the entries no longer fit, however short they are cut: a longer file (a book, a term's lectures in one
// PDF) would have every slide read, request after request, and then stop for good. It is said before anything is asked.
const MAKE_PAGES = 250;
const LOOKED = 'δεύτερη ματιά στην εφαρμογή';      // the remark of an entry whose slide the app looked at again, enlarged
const DRAFT = 'med-study-making';       // the notes being written, between requests (the page's own storage, no file)
const SECTIONS = pages => Math.max(2, Math.ceil(pages / 6));       // the most numbered sections a plan may have: it grows with the lecture
// A section with more slides than this is written in parts: its answer would be too long for one request. Short notes
// take about a third of the words for a slide, so a section of theirs holds three times the slides.
const SECTION_SLIDES = length => length === 'σύντομες' ? 36 : 12;
// A section of the plan in n parts of about the same size, in the order of its slides: «Τίτλος (α)», «Τίτλος (β)»…
const PART_LETTERS = 'αβγδεζηθικλμνξοπρστυφχψω';
const inParts = (s, n) => Array.from({ length: n }, (_, k) => ({ title: s.title + ' (' + PART_LETTERS[k] + ')', slides: s.slides.slice(Math.round(k * s.slides.length / n), Math.round((k + 1) * s.slides.length / n)) }));
let making = null, makeSeq = 0;         // the one run there is: what it makes, how far it is, why it stopped
const pageFile = (pages, n) => 'p' + String(Number(n)).padStart(pages > 999 ? 4 : 3, '0') + '.png';
const none = v => !v || /^[—–\-\s]*$/.test(v);          // «—»: nothing to say
// The run stops here, with the line he reads. malformed: an answer of Claude that was not in the form asked for.
const halt = (said, extra) => Object.assign({ code: 'halt', said: said }, extra || {});
const sameBut = (before, after, may) => { const rest = md => md.split('\n').filter(l => !may(l)).map(l => l.replace(/\r$/, '')).join('\n').replace(/\s+$/, ''); return rest(before) === rest(after); };
// [7, 8, 9, 12] as «σ. 7–9, 12».
function slidesSay(list) {
  const out = []; let a = null, b = null;
  const put = () => { if (a !== null) out.push(a === b ? String(a) : a + '–' + b); };
  for (const n of [...new Set(list)].sort((x, y) => x - y)) { if (b !== null && n === b + 1) { b = n; continue; } put(); a = b = n; }
  put();
  return 'σ. ' + out.join(', ');
}
// «7-9, 12» as [7, 8, 9, 12].
function slidesOf(text) {
  const out = [];
  String(text).replace(/(\d+)(?:\s*[–-]\s*(\d+))?/g, (m, a, b) => { for (let n = Number(a); n <= Number(b || a) && out.length < 2000; n += 1) out.push(n); return m; });
  return out;
}
// The body of one «## heading» section of a file.
function sectionBody(md, heading) {
  const lines = (md || '').split('\n'), r = sectionRange(lines, heading);
  return r ? lines.slice(r.start + 1, r.end).join('\n').trim() : '';
}

// ----- digest.md (docs/formats.md): a few «key: value» lines, then one entry for each slide under «## σ. N» -----
// The file is handled as text: its head and the entries as they stand, so that entries written in the chat stay as they are.
function digestParts(md) {
  const text = String(md || '').replace(/\r\n/g, '\n'), at = text.search(/^## σ\.\s*\d+/m), entries = [];
  if (at >= 0) for (const raw of text.slice(at).split(/^(?=## σ\.\s*\d+)/m)) { const n = parseInt(raw.replace(/^## σ\.\s*/, ''), 10); if (n > 0) entries.push({ n: n, raw: raw.replace(/\s+$/, '') }); }
  return { head: (at < 0 ? text : text.slice(0, at)).replace(/\s+$/, ''), entries: entries };
}
const digestText = (head, entries) => head + '\n' + entries.map(e => '\n' + e.raw + '\n').join('');
const headField = (head, key) => { const m = new RegExp('^' + key + ':[ \\t]*(.*)$', 'm').exec(head); return m ? m[1].trim() : ''; };
// The first slide of a digest that the app read: 1 where the app began the lecture, N where it went on with a lecture the
// chat had read up to N - 1 (the header line «app-from: N», written once, when the app first adds to such a digest), and
// none (Infinity) for a digest the chat read whole. The entries before it are the chat's: they are not looked at again.
const appFrom = head => headField(head, 'read-in') !== 'app' ? Infinity : Math.max(1, Number(headField(head, 'app-from')) || 1);
function setHeadField(head, key, value, after) {
  const lines = head.split('\n'), at = lines.findIndex(l => l.startsWith(key + ':')), line = key + ': ' + value;
  if (at >= 0) lines[at] = line;
  else { const a = after ? lines.findIndex(l => l.startsWith(after + ':')) : -1; if (a >= 0) lines.splice(a + 1, 0, line); else lines.push(line); }
  return lines.join('\n');
}
// How many slides have their entry, counting from the first without a gap.
const readThrough = entries => { let k = 0; for (const e of entries) { if (e.n === k + 1) k += 1; else if (e.n > k + 1) break; } return k; };
// The fields of one entry. «text» keeps its lines; every other field is one line.
function entryFields(raw) {
  const out = { text: [], has: {} }; let key = '';
  for (const line of String(raw).split('\n').slice(1)) {
    const m = /^\*{0,2}(kind|text|figure|emphasis|problems|remarks):\*{0,2}[ \t]?(.*)$/.exec(line);       // «**kind:** text» is read too
    if (m) {
      key = m[1]; out.has[key] = true;
      if (key === 'text') { if (m[2].trim() && m[2].trim() !== '|') out.text.push(m[2].trim()); }
      else out[key] = m[2].trim();
    } else if (key === 'text') out.text.push(line.replace(/^ {1,2}/, ''));
    else if (key && line.trim()) out[key] = (out[key] ? out[key] + ' ' : '') + line.trim();
  }
  while (out.text.length && !out.text[out.text.length - 1].trim()) out.text.pop();
  while (out.text.length && !out.text[0].trim()) out.text.shift();
  out.kind = String(out.kind || '').toLowerCase().split(/[\s(,]/)[0];
  return out;
}
// An entry written the one way the app writes it.
function entryRaw(n, f) {
  const text = f.text.join('\n'), one = v => none(v) ? '—' : String(v).replace(/\s*\n\s*/g, ' ').trim();
  return ['## σ. ' + n, 'kind: ' + f.kind,
    none(text) ? 'text: —' : f.text.length > 1 ? 'text: |\n' + f.text.map(l => ('  ' + l).replace(/\s+$/, '')).join('\n') : 'text: ' + text.trim(),
    'figure: ' + one(f.figure), 'emphasis: ' + one(f.emphasis), 'problems: ' + one(f.problems), 'remarks: ' + one(f.remarks)].join('\n');
}
// Claude's answer to a reading request: exactly one well-formed entry for each slide asked for, in order, and nothing
// for any other slide. Anything else stops the run.
function readEntries(reply, from, to) {
  const body = String(reply).trim().replace(/^```[a-z]*[ \t]*\n/i, '').replace(/\n```[ \t]*$/, '');
  const parts = digestParts(body), want = [];
  for (let n = from; n <= to; n += 1) want.push(n);
  const got = parts.entries.map(e => e.n);
  const bad = why => halt('Η απάντηση του Claude για ' + (from === to ? 'τη διαφάνεια ' + from : 'τις διαφάνειες ' + from + '–' + to) + ' δεν είχε τη μορφή που χρειάζεται (' + why + '), γι’ αυτό δεν γράφτηκε τίποτα από αυτήν. Πάτησε «Συνέχισε» για να ζητηθεί ξανά.', { malformed: true });
  if (JSON.stringify(got) !== JSON.stringify(want)) throw bad(got.length ? 'ήρθαν εγγραφές για ' + slidesSay(got) + ' αντί για ' + slidesSay(want) : 'δεν είχε εγγραφές διαφανειών');
  return parts.entries.map(e => {
    const f = entryFields(e.raw);
    if (!KINDS.includes(f.kind)) throw bad('η σ. ' + e.n + ' δεν έχει έγκυρο είδος διαφάνειας');
    if (!f.has.text || !f.has.problems) throw bad('στη σ. ' + e.n + ' λείπει ' + (f.has.text ? 'η γραμμή για ό,τι δεν διαβάστηκε' : 'το κείμενο της διαφάνειας'));
    return { n: e.n, f: f, raw: entryRaw(e.n, f) };
  });
}

// ----- course.md, glossary.md, outline.md: the few lines of his course files that a new lecture changes -----
// The row of a lecture in the «Διαλέξεις» table: | 07 | title, or a link to its notes | 59 | status |. set: { title, pages, status },
// each only when it changes. A row that is not there is added under the last one.
// Two lecture folders can end up with one number (one filed here and one in the chat at the same time). A row or a
// heading that links a lecture's folder belongs to that folder, whatever its number says: when the line with this
// number is another lecture's, nothing is changed and the run says so, once (numberTaken).
// A line with no link (the row a lecture gets when it is filed, a heading of an older outline) says nothing about whose it
// is. strict: the folder of the other lecture that has this number now, as the run found it in lectures/ (numberShared).
// Then only a line that links this lecture's own folder is changed, and where there is none nothing is.
const lectureLink = l => (/(?:^|[^\w-])lectures\/([^/()\s\]]+)\//.exec(l) || [])[1] || '';
const numberTaken = (number, other) => halt('Δύο διαλέξεις έχουν τώρα τον αριθμό ' + number + ' (αυτή και η «' + other + '»). Οι γραμμές της άλλης στα αρχεία του μαθήματος έμειναν όπως ήταν, γι’ αυτό αυτή λείπει από τον κατάλογο ή το περίγραμμά του. Πες το στο Claude, μέσα στον φάκελο μελέτης, για να πάρει η μία άλλον αριθμό.', { taken: true });
function lectureRow(md, number, set, slug, strict) {
  const lines = md.split('\n'), cr = /\r$/.test(lines[0]) ? '\r' : '', r = sectionRange(lines.map(l => l.replace(/\r$/, '')), 'Διαλέξεις');
  const cells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(x => x.trim());
  const row = old => '| ' + number + ' | ' + (set.title !== undefined ? set.title : old[1] || '') + ' | ' + (set.pages || old[2] || '') + ' | ' + (set.status || old[3] || '') + ' |' + cr;
  if (!r) return md.replace(/\s*$/, '') + '\n\n## Διαλέξεις\n| # | Τίτλος | Διαφάνειες | Κατάσταση |\n|---|--------|-----------|-----------|\n' + row([]) + '\n';
  let last = -1, other = '';
  for (let i = r.start + 1; i < r.end; i += 1) {
    if (!/^\s*\|/.test(lines[i])) continue;
    last = i;
    const c = cells(lines[i]);
    if (!/^\d+$/.test(c[0]) || Number(c[0]) !== Number(number)) continue;
    const to = lectureLink(lines[i]);
    if (slug && to && to !== slug) { other = other || to; continue; }
    if (strict && to !== slug) continue;
    lines[i] = row(c); return lines.join('\n');
  }
  if (other || strict) throw numberTaken(number, other || strict);
  if (last < 0) lines.splice(r.start + 1, 0, '| # | Τίτλος | Διαφάνειες | Κατάσταση |' + cr, '|---|--------|-----------|-----------|' + cr, row([]));
  else lines.splice(last + 1, 0, row([]));
  return lines.join('\n');
}
const isLectureRow = number => l => { const c = l.trim().replace(/^\|/, '').split('|')[0].trim(); return /^\s*\|/.test(l) && /^\d+$/.test(c) && Number(c) === Number(number); };
// A change to one of his course files: the file is read at that moment, changed, checked (only the lines that «may»
// change differ from what was read) and written. When the read or the check fails nothing is written.
async function amend(file, change, may) {
  const name = file.slice(file.lastIndexOf('/') + 1);
  let before;
  try { before = await desktop.fs.readFile(file, 'utf8'); } catch (e) { throw halt('Το αρχείο ' + name + ' του μαθήματος δεν διαβάστηκε, γι’ αυτό δεν άλλαξε (' + errText(e) + ').'); }
  const after = change(before);
  if (after === before) return false;
  if (!sameBut(before, after, may)) throw halt('Η αλλαγή στο αρχείο ' + name + ' θα άγγιζε και άλλες γραμμές του, γι’ αυτό δεν γράφτηκε.');
  await desktop.fs.writeFile(file, after, 'utf8');
  return true;
}
// New rows for the glossary (docs/formats.md): only terms it does not have yet, under its last row. Rows that are there
// are never touched (he may have corrected or confirmed them).
function glossaryAdd(md, rows) {
  const lines = md.split('\n'), cr = /\r$/.test(lines[0]) ? '\r' : '', have = new Set();
  let last = -1;
  lines.forEach((l, i) => {
    if (!/^\s*\|/.test(l)) return;
    last = i;
    const c = l.trim().replace(/^\|/, '').split('|').map(x => fold(x.replace(/\(.*?\)/g, '')).trim());
    for (const t of c.slice(0, 2)) if (t && t !== '—') have.add(t);
  });
  const added = [];
  for (const r of rows) {
    const keys = [r.el, r.en].map(x => fold(String(x || '').replace(/\(.*?\)/g, '')).trim()).filter(t => t && t !== '—');
    if (!keys.length || keys.some(k => have.has(k))) continue;
    keys.forEach(k => have.add(k));
    added.push('| ' + [r.el || '—', r.en || '', r.note || '', r.source].join(' | ') + ' |' + cr);
  }
  if (!added.length) return { md: md, added: [] };
  if (last < 0) { const at = lines.length - (lines[lines.length - 1] === '' ? 1 : 0); lines.splice(at, 0, '', '| Ελληνικά | Λατινικά / Αγγλικά | Σημείωση | Πηγή |', '|----------|--------------------|----------|------|', ...added); }
  else lines.splice(last + 1, 0, ...added);
  return { md: lines.join('\n'), added: added };
}
// The section of one lecture in outline.md: its heading is the link to the lecture's notes, then five to eight plain lines.
// A section of the same lecture that is already there (whichever way its heading is written) is replaced; any other is left.
// The section is this lecture's when its heading links this lecture's folder, or carries its number and links no folder.
const outlineMine = (number, slug, strict) => l => /^## /.test(l) && (lectureLink(l) ? lectureLink(l) === slug : !strict && new RegExp('^## \\[?Διάλεξη 0*' + Number(number) + '(?!\\d)').test(l));
function outlineSet(md, number, slug, title, points, strict) {
  const lines = md.replace(/\s+$/, '').split('\n'), mine = outlineMine(number, slug, strict);
  const block = ['## [Διάλεξη ' + number + ': ' + title + '](lectures/' + slug + '/notes.md)'].concat(points.map(p => '- ' + p));
  const start = lines.findIndex(mine);
  if (start < 0) {
    const other = lines.find(l => new RegExp('^## \\[?Διάλεξη 0*' + Number(number) + '(?!\\d)').test(l) && (strict || lectureLink(l)));       // this number, another lecture's folder (or, when two share it, nobody knows whose)
    if (other) throw numberTaken(number, lectureLink(other) || strict);
    return lines.concat([''], block).join('\n') + '\n';
  }
  let end = lines.length;
  for (let i = start + 1; i < lines.length; i += 1) if (/^## /.test(lines[i])) { end = i; break; }
  lines.splice(start, end - start, ...block.concat(end < lines.length ? [''] : []));
  return lines.join('\n') + '\n';
}
const outlineRest = (md, number, slug, strict) => {       // the file without that lecture's section, for the check before it is written
  const lines = md.replace(/\s+$/, '').split('\n'), out = [], mine = outlineMine(number, slug, strict); let skip = false;
  for (const l of lines) {
    if (/^## /.test(l)) skip = mine(l);
    if (!skip) out.push(l.replace(/\r$/, ''));
  }
  return out.join('\n').replace(/\s+$/, '');
};

// ----- The style of one notes file: its «Μορφή:» line (docs/formats.md) -----
function readMorfi(md) {
  for (const raw of (md || '').split('\n')) {
    if (/^## /.test(raw)) break;
    if (!raw.startsWith('Μορφή:')) continue;
    const style = {}; let pinned = false;
    for (const p of raw.slice(6).split(/[\u00B7\u0387]/).map(x => x.trim())) {
      const m = /^(με|χωρίς) (πίνακες|διαγράμματα|εικόνες|ερωτήσεις)$/.exec(p);
      if (STYLE[0].values.includes(p)) style.length = p;
      else if (/^μόνο σε αυτ[ήό] τ[ηο] (διάλεξη|κεφάλαιο)$/.test(p)) pinned = true;
      else if (m) style[{ 'πίνακες': 'tables', 'διαγράμματα': 'diagrams', 'εικόνες': 'figures', 'ερωτήσεις': 'questions' }[m[2]]] = m[1] === 'με' ? 'ναι' : 'όχι';
    }
    return { style: style, pinned: pinned };
  }
  return { style: {}, pinned: false };
}
function morfiLine(st, pinned) {
  const w = (name, word) => (st[name] === 'ναι' ? 'με ' : 'χωρίς ') + word;
  return 'Μορφή: ' + [st.length, w('tables', 'πίνακες'), w('diagrams', 'διαγράμματα'), w('figures', 'εικόνες'), w('questions', 'ερωτήσεις')].concat(pinned ? ['μόνο σε αυτή τη διάλεξη'] : []).join(' · ');
}
// The style that holds for a course: its own fixed lines, else the general ones, else the defaults (docs/formats.md, "Note styles").
function styleHeld(courseMd, prefsMd) {
  const own = readStyleLines(courseMd, STYLE_COURSE), general = readStyleLines(prefsMd, STYLE_GENERAL), out = {};
  for (const ch of STYLE) out[ch.name] = own[ch.name] || general[ch.name] || ch.dflt;
  // A file from before the fixed lines may say the length in his own words («Αναλυτικές σημειώσεις με πίνακες»). Where no
  // fixed line gives the length, a wish that plainly names one is followed, as docs/formats.md asks ("Free-text wishes stay").
  if (!own.length && !general.length) {
    for (const wish of freeWishes(courseMd, STYLE_COURSE).concat(freeWishes(prefsMd, STYLE_GENERAL))) {
      const named = STYLE[0].values.filter(v => fold(wish).includes(fold(v) + ' σημειωσεισ'));
      if (named.length === 1) { out.length = named[0]; break; }
    }
  }
  return out;
}

// ----- The workspace's own page tool (tools/README.md), run with an argument array, never a shell string -----
// mode: info { pdf } | render { pdf, out: folder } | zoom { pdf, out: file, page, part: [left, top, right, bottom] }.
// Resolves what the tool prints (one JSON object); rejects when it cannot run, prints no JSON, or reports an error.
async function pageTool(job, mode, a) {
  let os = 'darwin';
  try { os = await desktop.os.platform(); } catch (e) { /* asked again by the next call */ }
  const ws = state.ws, mac = os === 'darwin';
  if (!mac && os !== 'win32') throw new Error('no page tool for this computer');
  const tool = ws + '/tools/' + (mac ? 'pdf-pages-mac.js' : 'pdf-pages-win.ps1');
  if (!(await desktop.fs.exists(tool).catch(() => false))) throw new Error('the page tool is not in the study folder');
  const part = (a.part || []).map(String);
  const args = mac
    ? ['-l', 'JavaScript', tool, mode, a.pdf].concat(mode === 'render' ? [a.out] : mode === 'zoom' ? [a.out, String(a.page)].concat(part) : [])
    : ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', tool, '-Mode', mode, '-Pdf', a.pdf].concat(mode === 'render' ? ['-OutDir', a.out]
      : mode === 'zoom' ? ['-OutFile', a.out, '-Page', String(a.page), '-Left', part[0], '-Top', part[1], '-Right', part[2], '-Bottom', part[3]] : []);
  return new Promise((ok, bad) => {
    let out = '', err = '', over = false, child;
    const end = (fn, v) => { if (over) return; over = true; if (job && job.child === child) job.child = null; fn(v); };
    try { child = desktop.childProcess.spawn(mac ? 'osascript' : 'powershell.exe', args, { cwd: ws }); } catch (e) { bad(e); return; }
    if (job) job.child = child;
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => end(bad, e));
    child.on('close', code => {
      const line = out.split('\n').map(s => s.trim()).filter(s => s.startsWith('{')).pop();
      let r = null;
      try { r = JSON.parse(line); } catch (e) { r = null; }
      if (!r || typeof r !== 'object') end(bad, new Error((err || out || 'exit ' + code).trim()));
      else if (r.error) end(bad, new Error(String(r.error)));
      else end(ok, r);
    });
    // A program that never started has no process id; this is said also where no «error» event reaches the page.
    Promise.resolve(child.pid).then(p => { if (p === null) end(bad, new Error('the program did not start')); }, () => end(bad, new Error('the program did not start')));
  });
}
// Every page of a lecture is there as an image.
async function pagesThere(dir, pages) {
  const names = await folder.files(dir).catch(() => []);
  for (let n = 1; n <= pages; n += 1) if (!names.includes(pageFile(pages, n))) return false;
  return pages > 0;
}
// The one line he reads when the tool fails. What the tool said goes along, short, with paths written from the study folder on: it is what Claude needs to hear if he asks about it in the chat.
// A PDF that does not open is not this computer's fault, and Claude in the chat cannot open it either: it is said as what
// it is, in Greek, with what he can do about it and no sentence for the chat. The Mac tool tells a locked file from one
// that is not a PDF; the Windows tool has one message for locked, damaged and too large. '' for any other failure.
const PDF_SHUT = why => /^The PDF is password protected/.test(String(why || '').trim()) ? 'Το PDF είναι κλειδωμένο με κωδικό, γι’ αυτό δεν διαβάζεται, ούτε εδώ ούτε στο Claude. Άνοιξέ το με τον κωδικό του, αποθήκευσε ένα αντίγραφο χωρίς κωδικό και βάλε εκείνο στη θέση του.'
  : /^Cannot open (?:the )?PDF/.test(String(why || '').trim()) ? 'Το αρχείο δεν ανοίγει ως PDF· ίσως είναι κλειδωμένο με κωδικό ή χαλασμένο. Δες αν ανοίγει στον υπολογιστή σου· αν όχι, κατέβασέ το ξανά.' : '';
const TOOL_FAILED = why => { if (PDF_SHUT(why)) return PDF_SHUT(why); const said = String(why || '').split(state.ws + '/').join('').replace(/\s+/g, ' ').trim(); return 'Οι σελίδες του PDF δεν έγιναν εικόνες σε αυτόν τον υπολογιστή' + (said ? ' (' + (said.length > 160 ? said.slice(0, 160) + '…' : said) + ')' : '') + '.'; };

