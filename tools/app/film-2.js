// ----- my/xray-calibration.md (docs/formats.md): how the AI's committed line did on films whose answer he knew -----
const CAL_RESULTS = ['σωστά φυσιολογική', 'σωστό κύριο εύρημα', 'το έχασε', 'επινόησε εύρημα', 'λάθος πλευρά'];
const CAL_HEAD = ['| # | Ημερομηνία | Εικόνα | Γνωστή απάντηση | Αποτέλεσμα AI | Επιπλέον επινοημένα |', '|---|-----------|--------|------------------|----------------|---------------------|'];
const CAL_READER = 'Claude μέσα στην εφαρμογή μελέτης';      // the page is not told which model answers a request
const CAL_KNOWN = 160;                                        // the most the «Γνωστή απάντηση» cell holds
// A text that is too long for a cell ends at a word, with «…».
const cutAtWord = (t, most) => { if (t.length <= most) return t; const cut = t.slice(0, most - 1), at = cut.lastIndexOf(' '); return (at > most / 2 ? cut.slice(0, at) : cut).replace(/[\s,.;:·(«"'-]+$/, '') + '…'; };
const calCells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(k => k.trim());
const calRows = md => String(md || '').split('\n').filter(l => /^\s*\|\s*\d+\s*\|/.test(l)).map(calCells);
function calTotals(rows) {
  const n = k => rows.filter(r => fold(r[4] || '') === fold(k)).length;
  const t = { ok: n(CAL_RESULTS[0]), found: n(CAL_RESULTS[1]), missed: n(CAL_RESULTS[2]), made: n(CAL_RESULTS[3]), side: n(CAL_RESULTS[4]), extra: rows.filter(r => fold(r[5] || '') === 'ναι').length };
  t.normal = t.ok + t.made; t.finding = t.found + t.missed + t.side;
  return t;
}
// The one line that reminds him of the totals under a reading (the skill's step 4); nothing while no film has been judged.
function calRemind(md) {
  const rows = calRows(md), date = /^Σύνολο\s*\((\d{4}-\d{2}-\d{2})/m.exec(String(md || ''));
  if (!rows.length) return '';
  const t = calTotals(rows);
  return 'Στη βαθμονόμησή σου' + (date ? ' (' + date[1] + ')' : '') + ': φυσιολογικές ' + t.ok + ' σωστά στις ' + t.normal + '· με εύρημα ' + t.found + ' σωστά στις ' + t.finding + '.';
}
// One more row and the totals line. o: { image, known, result, extra }. A table from before the last column existed gets it.
function calAdd(md, o) {
  const lines = String(md).replace(/\r/g, '').replace(/\s+$/, '').split('\n');
  let head = lines.findIndex(l => /^\s*\|\s*#\s*\|/.test(l));
  if (head < 0) { lines.push('', CAL_HEAD[0], CAL_HEAD[1]); head = lines.length - 2; }
  else if (calCells(lines[head]).length < 6) { lines[head] = CAL_HEAD[0]; if (/^\s*\|[\s|:-]+$/.test(lines[head + 1] || '')) lines[head + 1] = CAL_HEAD[1]; else lines.splice(head + 1, 0, CAL_HEAD[1]); }
  let last = head;
  for (let i = head + 1; i < lines.length; i += 1) if (/^\s*\|/.test(lines[i])) last = i;
  const rows = calRows(lines.join('\n')), number = rows.reduce((k, r) => Math.max(k, Number(r[0]) || 0), 0) + 1;
  const row = '| ' + [number, today(), o.image, cutAtWord(oneLine(o.known).replace(/\|/g, '/'), CAL_KNOWN) || '—', o.result, o.extra].join(' | ') + ' |';
  lines.splice(last + 1, 0, row);
  const t = calTotals(rows.concat([calCells(row)])), older = /^Σύνολο\s*\([^,)]*,\s*([^)]*)\)/m.exec(lines.join('\n'));
  const total = 'Σύνολο (' + today() + ', ' + (older && older[1].trim() && older[1].trim() !== CAL_READER ? 'περισσότεροι από έναν αναγνώστες AI' : CAL_READER) + '): φυσιολογικές ' + t.normal + ': σωστά ' + t.ok + ', επινόησε εύρημα ' + t.made
    + ' · με εύρημα ' + t.finding + ': σωστό ' + t.found + ', το έχασε ' + t.missed + ', λάθος πλευρά ' + t.side + ' · επιπλέον επινοημένα σε ' + t.extra;
  const out = lines.filter(l => !/^Σύνολο/.test(l));
  while (out.length && !out[out.length - 1].trim()) out.pop();
  return { md: out.concat(['', total]).join('\n') + '\n', row: row };
}

// The row of a film in the «Ακτινογραφίες» table of course.md. A course file from before that table existed gets it.
function xrayRow(md, number, title, slug, from) {
  const lines = md.split('\n'), cr = /\r$/.test(lines[0]) ? '\r' : '', flat = lines.map(l => l.replace(/\r$/, ''));
  const row = '| ' + number + ' | [' + title + '](xrays/' + slug + '/read.md) | ' + from + ' |' + cr, head = ['| # | Τι είναι | Από |' + cr, '|---|----------|-----|' + cr];
  const r = sectionRange(flat, 'Ακτινογραφίες');
  if (!r) {
    const at = flat.findIndex(l => l.trim() === '## ' + STYLE_COURSE);
    if (at < 0) return md.replace(/\s*$/, '') + (cr + '\n').repeat(2) + ['## Ακτινογραφίες' + cr].concat(head, [row]).join('\n') + '\n';
    lines.splice(at, 0, '## Ακτινογραφίες' + cr, head[0], head[1], row, cr);
    return lines.join('\n');
  }
  let last = -1;
  for (let i = r.start + 1; i < r.end; i += 1) if (/^\s*\|/.test(lines[i])) last = i;
  if (last < 0) lines.splice(r.start + 1, 0, head[0], head[1], row);
  else lines.splice(last + 1, 0, row);
  return lines.join('\n');
}

// His own words as they go into read.md: his line breaks kept, and no line of his can pass for a heading of the file.
const hisText = t => String(t || '').replace(/\r/g, '').trim().split(/\n{2,}/).map(par => par.split('\n').map(l => l.replace(/\s+$/, '').replace(/^(\s*)(#+\s|[-=]{3,}\s*$)/, '$1\\$2')).join('  \n')).join('\n\n');
// read.md of a film (docs/formats.md, "X-ray folder"). o: { title, course, from, source (the slide image, relative to
// the film's folder, or ''), visible, projection, marker, image, own, seen (he read with the caption in sight), caption
// (the source's own words, lines), figure (what the digest notes about the picture), rendering, link, answer (there is a
// caption or a known answer), ai, blind, compare, keep }.
function filmRead(o) {
  const said = v => none(v) ? 'δεν απάντησε' : '«' + oneLine(v).replace(/[«»]/g, '"') + '» (το είπε ο ίδιος)';
  const head = ['# ' + o.title, 'course: ' + o.course, 'added: ' + today(), 'from: ' + o.from].concat(o.source ? ['source-image: ' + o.source] : [],
    ['caption-visible: ' + (o.visible ? 'ναι (η λεζάντα φαίνεται πάνω στην εικόνα)' : 'όχι'), 'projection: ' + said(o.projection), 'side-marker: ' + said(o.marker), '', '![Ακτινογραφία](' + o.image + ')', '']);
  const own = none(o.own) ? '—' : hisText(o.own) + (o.seen ? '\n\n(με ορατή τη λεζάντα)' : '');
  const cap = [];
  if (o.caption.length) cap.push(o.caption.map(l => '> ' + l.replace(/\s+$/, '')).join('  \n'));
  if (!o.caption.length || !o.answer) cap.push(o.caption.length ? 'Η εικόνα δεν έχει δική της λεζάντα: η πηγή γράφει μόνο τα παραπάνω.' : 'Δεν υπάρχει λεζάντα.');
  if (o.figure) cap.push('Από την καταγραφή της διαφάνειας: ' + oneLine(o.figure));
  if (o.rendering) cap.push('Απόδοση στα ελληνικά (του AI, όχι της πηγής): ' + o.rendering);
  if (o.link) cap.push(o.link);
  const ai = !o.ai ? ['Δεν ζητήθηκε ανάγνωση από το AI.'] : [o.blind ? FILM_BLIND : o.answer ? FILM_KNOWN : '', filmTable(o.ai), o.ai.limits ? 'Όρια της εικόνας: ' + o.ai.limits : '', 'Κύριο εύρημα: ' + o.ai.main, FILM_UNSEEN, FILM_HYPO].filter(Boolean);
  const cmp = [o.compare || '', o.answer ? '' : FILM_NO_ANSWER].filter(Boolean);
  return head.concat(['## Η δική μου ανάγνωση', own, '', '## Από τη λεζάντα', cap.join('\n\n'), '', '## ' + AI_LABEL, ai.join('\n\n'), '', '## Σύγκριση', cmp.length ? cmp.join('\n\n') : '—', '',
    '## Τι κρατάω από αυτή την εικόνα', none(o.keep) ? '—' : hisText(o.keep)]).join('\n') + '\n';
}

// File the film, as the skill does: its folder with the next free number (named after the kind of film and where it
// came from, never after what it shows), the image, read.md, the row in course.md; the line he keeps into «Τι κρατάω»;
// his judgement of the AI's reading into my/xray-calibration.md. The folder is made under a name the app does not show
// and gets its own name only when read.md and an image the app made (a cut-out, a copy) are in it. An image of his own
// from my/inbox is moved in last, into the folder that already has its name, as a lecture's PDF is: his file is never
// inside a folder that the app does not show, and never goes to the Trash with one. Returns { slug, number, warn: [lines for him] }.
async function fileFilm(o) {
  const fs = desktop.fs, c = o.c, root = c.path + '/xrays', warn = [];
  if (!(await isWorkspace(state.ws))) throw halt('Ο φάκελος μελέτης δεν είναι διαθέσιμος αυτή τη στιγμή, γι’ αυτό δεν καταχωρίστηκε τίποτα.');
  let most = 0;
  for (const name of await folder.dirs(root)) { const k = /^(\d+)/.exec(name); if (k) most = Math.max(most, Number(k[1])); }
  const number = String(most + 1).padStart(3, '0'), slug = (number + '-' + o.stem).slice(0, 64).replace(/-+$/, ''), dir = root + '/' + slug, stage = root + '/.new-' + slug;
  const image = 'image.' + (o.ext || 'png');
  try {
    await fs.mkdir(stage, { recursive: true });
    await fs.writeFile(stage + '/read.md', filmRead(Object.assign({}, o.read, { image: image })), 'utf8');
    if (o.bytes) await fs.writeFile(stage + '/' + image, o.bytes);
    else if (o.copy) await fs.copyFile(o.copy, stage + '/' + image);
    await fs.rename(stage, dir);
  } catch (e) {
    await desktop.shell.trashItem(stage).catch(() => {});         // the app's own half-made folder: of no use to him, and his image is not in it
    throw halt('Η εικόνα δεν καταχωρίστηκε (' + errText(e) + '). Ό,τι έγραψες είναι ακόμη εδώ: δοκίμασε ξανά.');
  }
  if (o.move) {
    try { await fs.rename(o.move, dir + '/' + image); }            // an image he gave is moved in as it is
    catch (e) {
      // The folder holds only what the app wrote, unless his image is in it after all: only when it is seen not to be
      // there does the folder go to the Trash. Otherwise it stays, and the line says where his picture is.
      const inside = await fs.exists(dir + '/' + image).catch(() => null);
      if (inside !== false) throw halt('Η καταχώριση έμεινε στη μέση (' + errText(e) + '). Η εικόνα σου ' + (inside ? 'είναι' : 'ίσως είναι') + ' στον φάκελο «xrays/' + slug + '» του μαθήματος, μαζί με την ανάγνωσή της· τίποτα δεν πήγε στον Κάδο. Πες το στο Claude, μέσα στον φάκελο μελέτης.');
      const gone = await desktop.shell.trashItem(dir).then(() => true, () => false);
      throw halt('Η εικόνα δεν καταχωρίστηκε (' + errText(e) + '). ' + (gone ? '' : 'Ο φάκελος «xrays/' + slug + '» που φτιάχτηκε για αυτήν έμεινε στο μάθημα χωρίς την εικόνα· πες το στο Claude. ') + 'Το αρχείο σου έμεινε όπου ήταν και ό,τι έγραψες είναι ακόμη εδώ: δοκίμασε ξανά.');
    }
  }
  try {
    const mine = l => new RegExp('^\\|\\s*' + number + '\\s*\\|').test(l);
    await amend(c.path + '/course.md', md => xrayRow(md, number, o.read.title.replace(/[|\[\]]/g, ' ').replace(/\s+/g, ' ').trim(), slug, o.read.from),
      l => mine(l) || /^## Ακτινογραφίες\s*$/.test(l) || /^\|\s*#\s*\|/.test(l) || /^\|[\s|-]+$/.test(l.trim()) || !l.trim());
  } catch (e) { warn.push('Η γραμμή της στον κατάλογο του μαθήματος δεν γράφτηκε' + (e && e.said ? ': ' + e.said : ' (' + errText(e) + ').')); }
  if (!none(o.read.keep)) {
    try { await keepAnswer(c, 'Τι κρατάω από την ακτινογραφία ' + number + ' (' + o.read.from + ')', oneLine(o.read.keep) + ' [Η εικόνα](xrays/' + slug + '/' + image + ')'); }
    catch (e) { warn.push('Η γραμμή που κρατάς δεν μπήκε στο «Τι κρατάω» (' + errText(e) + ')· είναι γραμμένη στην ανάγνωση της εικόνας.'); }
  }
  if (o.score) {
    const file = state.ws + '/my/xray-calibration.md';
    try {
      const there = await fs.exists(file), before = there ? await fs.readFile(file, 'utf8') : '# Βαθμονόμηση ακτινογραφιών\n\n' + CAL_HEAD.join('\n') + '\n';
      const got = calAdd(before, { image: c.slug + '/xrays/' + slug, known: o.known, result: o.score.result, extra: o.score.extra });
      if (there && !sameBut(before, got.md, l => l === got.row || /^\s*\|\s*#\s*\|/.test(l) || /^\s*\|[\s|:-]+$/.test(l) || /^Σύνολο/.test(l) || !l.trim())) throw new Error('η αλλαγή θα άγγιζε και άλλες γραμμές');
      await fs.writeFile(file, got.md, 'utf8');
    } catch (e) { warn.push('Η βαθμονόμηση (my/xray-calibration.md) δεν ενημερώθηκε (' + errText(e) + ').'); }
  }
  return { slug: slug, number: number, warn: warn };
}

// A digest says that a slide's picture has no caption of its own. docs/formats.md asks for «χωρίς λεζάντα», and a digest
// written in the chat is free text: «Δύο εικόνες χωρίς λεζάντες», «Δεν υπάρχει λεζάντα», «δεν συνοδεύεται από λεζάντα»,
// «Λεζάντα: καμία» say the same. Accents and capitals do not matter.
const saysNoCaption = text => /(χωρισ|καμια|δεν\s+(εχει|εχουν|υπαρχει|υπαρχουν|φερει|φερουν|συνοδευ(εται|ονται)\s+απο))(\s+δικ(η|εσ)\s+τ(ησ|ουσ))?\s+λεζαντ|λεζαντα\s*:\s*καμια/.test(fold(text));
async function renderFilm(view) {
  const m = state.make, lib = state.lib;
  const c0 = m.course ? lib.courses.find(k => k.slug === m.course) : null, l = c0 && m.lecture ? (c0.lectures || []).find(k => k.slug === m.lecture) : null;
  if (m.lecture && !l) { state.make = null; return render(); }
  const back = () => show(m.from[0], m.from[1], m.from[2], m.from[3]);
  const say = () => l ? SAY.slide(l, c0, { n: m.page, kind: m.fkind }) : SAY.film(m.file, c0);
  el('crumb').textContent = (c0 ? c0.title + ' › ' : '') + 'Ανάγνωση εικόνας';
  el('bar-slot').append(node('button', { class: 'tab', type: 'button', text: '‹ Πίσω', on: { click: back } }));
  view.append(node('h1', { text: 'Διαβάζουμε μια εικόνα' }), node('p', { class: 'sub', text: l ? c0.title + ' · Διάλεξη ' + l.number + ' · σ. ' + m.page : 'Αρχείο «' + m.file + '»' }));
  const stepsRow = node('div', { class: 'tabs', 'aria-label': 'Τα βήματα της ανάγνωσης' }), page = node('div');
  view.append(stepsRow, page);
  const line = t => node('p', { text: t }), small = t => node('p', { class: 'note', text: t });
  const key = filmKey(m), slidePath = l ? l.path + '/' + slideFile(l, m.page) : '', inboxPath = l ? '' : state.ws + '/my/inbox/' + m.file;
  m.step = (filmDraft(m) || {}).step || 'look';          // read by filmQuiet: the bar at the bottom follows the step
  updateDock();
  page.append(node('p', { class: 'empty', text: 'Ανοίγω την εικόνα…' }));
  // An image of his own in a folder with no course where «ξεκίνα» has not been run: the reading would end on a filing that
  // cannot be done, after requests that were paid for. That is said before the first step, as for a lecture that waits.
  if (!l && !lib.courses.length && !(await isSetUp())) {
    if (!page.isConnected) return;
    page.textContent = '';
    page.append(node('div', { class: 'box', id: 'start-first' }, [line(NOT_SET), line('Η εικόνα «' + m.file + '» περιμένει εδώ στο μεταξύ: μόλις υπάρχει το μάθημά της, τη διαβάζεις.')]));
    return;
  }
  // What is on disk about it: the entry of its slide in the digest (the caption), the calibration so far. A check that
  // fails is not an answer: the image is not taken as gone, the caption is not taken as absent, and no draft is dropped.
  let entry = null, cal = '', there = true, sig = '', failed = '', unread = '';
  try {
    if (l) there = await desktop.fs.exists(slidePath);
    else {
      there = await desktop.fs.exists(inboxPath);
      if (there) sig = await inboxSig(m.file);
      // A reading was begun on a file of this name, and whether this is still that file cannot be told now: the draft is neither used nor replaced.
      if (there && !sig && (filmDrafts()[key] || {}).sig) failed = 'τα στοιχεία του αρχείου δεν διαβάστηκαν';
    }
  } catch (e) { failed = errText(e); }
  if (l && there && !failed) {
    // The caption is the answer he holds on to, and it goes into read.md: a digest that cannot be read must not pass for a slide without one.
    try {
      const file = l.path + '/digest.md';
      if (!(await desktop.fs.exists(file))) throw new Error('δεν βρέθηκε');
      const hit = digestParts(await desktop.fs.readFile(file, 'utf8')).entries.find(e => e.n === m.page);
      entry = hit ? entryFields(hit.raw) : null;
    } catch (e) { unread = errText(e); }
  }
  if (!failed && !unread) cal = (await folder.maybe(state.ws + '/my/xray-calibration.md')) || '';
  if (!page.isConnected) return;                     // he has moved on: this drawing lands nowhere
  page.textContent = '';
  if (failed || unread) {
    page.append(node('div', { class: 'box' }, [line((unread ? 'Η καταγραφή των διαφανειών αυτής της διάλεξης δεν διαβάστηκε (' + unread + '), άρα δεν ξέρω τι γράφει η λεζάντα της εικόνας· γι’ αυτό η ανάγνωση δεν ξεκινά τώρα.'
      : 'Δεν μπόρεσα να δω αν η εικόνα είναι στη θέση της (' + failed + ').') + ' Τίποτα δεν άλλαξε, και ό,τι είχες γράψει έμεινε όπως ήταν. Πάτησε «Ανανέωση» και δοκίμασε ξανά.')]));
    return;
  }
  if (!there || !state.images) {
    if (!there) dropFilm(key);
    page.append(node('div', { class: 'box' }, [line(!there ? (l ? 'Η εικόνα αυτής της διαφάνειας δεν βρίσκεται στον φάκελο της διάλεξης.' : 'Το αρχείο «' + m.file + '» δεν βρίσκεται πια στα αρχεία που περιμένουν.')
      : 'Από αυτό το παράθυρο δεν στέλνονται εικόνες στο Claude, άρα η εικόνα δεν διαβάζεται εδώ. Διαβάστε τη μαζί στο Claude: αντίγραψε τη φράση και επικόλλησέ τη εκεί, μέσα στον φάκελο μελέτης.')].concat(there ? [phrase(say()).box] : [])));
    return;
  }
  // The draft is taken up again only for the file it was begun on (filmDraft): for another image under the same name
  // the reading starts from the top, and the first thing saved takes the old draft's place.
  const d = filmDraft(m, l ? undefined : sig) || { key: key, sig: sig, step: 'look', n: 1, boxes: null, pick: 0, done: [], box: null, by: '', whole: false, cut: null, words: false, seen: false, shown: '', late: false, what: '', projection: '', marker: '', own: '', known: '', ai: null, score: null, cmp: null, keep: '', course: m.course || null };
  if (!l && !d.sig && sig) d.sig = sig;
  const save = () => keepFilm(d);
  // The trusted answer. For a slide: what the slide itself writes, as the digest copied it (word for word), and what the
  // digest notes about the picture. Where the digest says that the picture has no caption, there is no confirmed answer,
  // whatever else the slide writes (its title). For an image he gave: what he types as the known answer, if anything.
  const capLines = ((entry && entry.text) || []).filter((t, i, a) => t.trim() || (i > 0 && i < a.length - 1));
  const caption = () => l ? capLines : String(d.known || '').replace(/\r/g, '').split('\n').map(t => t.trim()).filter(Boolean);
  const figure = l && entry && !none(entry.figure) ? entry.figure : '';
  const uncaptioned = !!l && (!capLines.length || saysNoCaption([figure, (entry && entry.problems) || '', (entry && entry.remarks) || ''].join(' ')));
  const answer = () => l ? !uncaptioned : caption().length > 0;
  // The caption can be read off the picture itself: the whole slide, or a picture (his own file, or the cut-out of a
  // slide) on which he says that words are written. Nobody else checks a cut-out for the caption.
  const visible = () => !!(l && d.whole) || !!d.words;
  // Which of the slide's films this is (the slide's caption is for all of them): from the rectangle that was cut.
  const where = () => l && !d.whole ? filmWhere(d.box, d.boxes, d.pick) : '';
  const which = () => l ? filmWhich(d.whole ? null : d.box, d.boxes, d.pick, d.n) : '';
  const kindWord = m.fkind === 'imaging' ? 'Απεικόνιση' : 'Ακτινογραφία';
  let pic = null, turn = 0;
  const picture = async () => {
    if (pic) return pic;
    let blob, path = null;
    if (!l) { path = inboxPath; blob = await folder.blob(path); }
    else if (d.whole) { path = slidePath; blob = await folder.blob(path); }
    else if (d.cut && await desktop.fs.exists(d.cut).catch(() => false)) { path = d.cut; blob = await folder.blob(path); }
    else blob = await cropBlob(await folder.blob(slidePath), d.box);
    const old = urlCache.get('film:' + key);
    if (old) URL.revokeObjectURL(old);
    const url = URL.createObjectURL(blob);
    urlCache.set('film:' + key, url);            // let go with the other pictures when he leaves (dropImages)
    pic = { blob: blob, url: url, path: path };
    return pic;
  };
  const filmNode = p => {
    const img = node('img', { alt: 'Η εικόνα που διαβάζεις', src: p.url });
    return p.path ? node('button', { class: 'film', type: 'button', 'aria-label': 'Άνοιγμα της εικόνας σε μεγάλο μέγεθος, δίπλα', on: { click: () => openSlide(p.path, 'Εικόνα') } }, [img]) : node('div', { class: 'film still' }, [img]);
  };
  const field = (label, id, name, o) => {
    const box = node(o && o.rows ? 'textarea' : 'input', Object.assign({ class: 'field', id: id, placeholder: (o && o.hint) || '' }, o && o.rows ? { rows: String(o.rows) } : { type: 'text', autocomplete: 'off' }));
    box.value = d[name] || '';
    // A reading of his that is written or changed after the caption or the AI's reading was on screen (shown: 'caption',
    // 'ai'), or after he typed the known answer of his own image, is not a reading made without them (late).
    box.addEventListener('input', () => { d[name] = box.value; if (name === 'own' && (d.shown || (!l && !none(d.known)))) d.late = true; if (name === 'own' || name === 'known') d.cmp = null; save(); });       // a comparison made from other words is not kept
    return node('label', { class: 'formrow' }, [node('span', { text: label }), box]);
  };
  const STEPS = [['look', 'Η εικόνα'], ['caption', 'Η λεζάντα'], ['ai', 'Το AI'], ['close', 'Σύγκριση και καταχώριση']];
  // What is open beside (the film, or the whole slide once its caption has been read) stays there from one step to the
  // next: the caption, the AI's reading and the comparison are all read against the film. Only the way back to the film
  // alone closes it: what is open may be the whole slide, caption and all.
  const go = step => { d.step = step; save(); if (step === 'look') closeSlide(); return paint(); };
  // The film once more on top of the last two steps, smaller: the AI's reading is all places on it («άνω πεδίο στα
  // αριστερά της εικόνας»), and he judges that reading, and reads the comparison, with the picture in sight; a press
  // opens it large beside the page. If it does not open the step stands without it. False when he has moved on meanwhile.
  const filmAgain = async alive => {
    let p = null;
    try { p = await picture(); } catch (e) { p = null; }
    if (!alive()) return false;
    if (!p) return true;
    const f = filmNode(p);
    f.classList.add('again');
    page.append(f);
    if (p.path) page.append(small('Πάτησε την εικόνα για να ανοίξει μεγάλη δίπλα. Μένει εκεί όσο διαβάζεις.'));
    return true;
  };
  const paint = async () => {
    const mine = turn += 1;
    stopScreenCall();
    m.step = d.step; updateDock();
    stepsRow.textContent = '';
    STEPS.forEach((s, i) => stepsRow.append(node('span', Object.assign({ class: 'tab small', text: (i + 1) + '. ' + s[1] }, s[0] === d.step ? { 'aria-current': 'step' } : {}))));
    page.textContent = '';
    el('read').scrollTop = 0;
    const draw = { look: look, caption: captionStep, ai: aiStep, close: closeStep }[d.step] || look;
    await draw(() => mine === turn && page.isConnected);
  };

  // ----- 1. The film alone -----
  // A slide's film is cut out of the slide first, so that its caption is not in sight. The slide itself is shown only
  // blurred, to drag a rectangle on when the cut-out is wrong.
  const cut = async (box, by, wait) => {
    const old = d.cut;
    wait.textContent = ''; wait.append(node('div', { class: 'waitline', role: 'status' }, [node('span', { text: 'Κόβω την εικόνα από τη διαφάνεια…' })]));
    const file = await cutFilm(l, m.page, box);
    // The whole slide was in sight until now, caption and all: a reading of his that is there was written beside it, and
    // whatever he writes from here on comes after it.
    if (d.whole) { if (!none(d.own)) d.late = true; if (!d.shown) d.shown = 'caption'; }
    // A rectangle of his own, on a slide where Claude found several films: which of them it is comes from the rectangle,
    // not from the film that was being read before it. It is the one film of Claude's that it lies over: more than half
    // of the smaller of the two rectangles is common to both (Claude's box may have been too wide, with the title and
    // the caption in it, or too tight). When it lies over none, or over more than one, the films Claude found say
    // nothing about this cut-out: it is a film cut alone, placed by where it lies on the slide, and no «εικόνα 1 από 2»
    // is said of it.
    if (by === 'hand' && d.boxes && d.boxes.length > 1) {
      const area = b => Math.max(0, b[2] - b[0]) * Math.max(0, b[3] - b[1]);
      const over = b => area([Math.max(box[0], b[0]), Math.max(box[1], b[1]), Math.min(box[2], b[2]), Math.min(box[3], b[3])]) / Math.max(1e-9, Math.min(area(box), area(b)));
      const hit = d.boxes.map((b, i) => i).filter(i => over(d.boxes[i]) > 0.5);
      if (hit.length === 1) d.pick = hit[0]; else Object.assign(d, { boxes: null, n: 1, pick: 0, done: [] });
    }
    Object.assign(d, { cut: file, box: box, by: by, whole: false, words: false }); pic = null; save();       // the tick was about the cut-out before this one
    closeSlide();               // what was open beside the page (the cut-out this one replaces, or the whole slide) is not this picture
    if (old && old !== file) desktop.shell.trashItem(old).catch(() => {});       // the cut-out this one replaces was the app's own
    return paint();
  };
  const cropper = async alive => {
    stopScreenCall();           // he cuts it himself: a request that was still looking for the film is not waited for
    turn += 1;                  // and whatever it answers now lands nowhere
    const mine = turn;
    alive = () => mine === turn && page.isConnected;
    page.textContent = '';
    const img = node('img', { alt: 'Η διαφάνεια, θολή' }), sel = node('div', { class: 'sel', hidden: '' }), frame = node('div', { class: 'cropper', id: 'cropper' }, [img, sel]);
    const wait = node('div'), ok = node('button', { class: 'primary', type: 'button', id: 'crop-use', text: 'Κόψε εδώ' });
    ok.disabled = true;
    let from = null, rect = null;
    const at = e => { const r = frame.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; };
    const mark = () => {
      sel.hidden = !rect;
      if (rect) Object.assign(sel.style, { left: rect[0] * 100 + '%', top: rect[1] * 100 + '%', width: (rect[2] - rect[0]) * 100 + '%', height: (rect[3] - rect[1]) * 100 + '%' });
      ok.disabled = !(rect && rect[2] - rect[0] >= 0.05 && rect[3] - rect[1] >= 0.05);
    };
    frame.addEventListener('pointerdown', e => { e.preventDefault(); from = at(e); rect = null; try { frame.setPointerCapture(e.pointerId); } catch (x) { /* the drag still works inside the frame */ } mark(); });
    frame.addEventListener('pointermove', e => { if (!from) return; const p = at(e); rect = [Math.min(from[0], p[0]), Math.min(from[1], p[1]), Math.max(from[0], p[0]), Math.max(from[1], p[1])]; mark(); });
    for (const type of ['pointerup', 'pointercancel']) frame.addEventListener(type, () => { from = null; });
    ok.addEventListener('click', () => { if (rect) cut(rect.map(v => Math.round(v * 1000) / 1000), 'hand', wait); });
    const buttons = [ok];
    if (d.box || d.whole) buttons.push(node('button', { class: 'quiet', type: 'button', text: 'Άκυρο', on: { click: () => paint() } }));
    buttons.push(node('button', { class: 'quiet', type: 'button', id: 'crop-whole', text: 'Δεν κόβεται καθαρά: δείξε μου ολόκληρη τη διαφάνεια', on: { click: () => { Object.assign(d, { whole: true, box: null, by: '', shown: d.shown || 'caption' }); pic = null; save(); paint(); } } }));       // the whole slide shows its caption: what he writes from now on is written with it in sight
    page.append(node('div', { class: 'box' }, [line('Η διαφάνεια φαίνεται θολή, για να μη διαβάσεις τη λεζάντα της πριν κοιτάξεις την εικόνα. Σύρε ένα ορθογώνιο γύρω από την εικόνα, χωρίς τον τίτλο και τη λεζάντα, και πάτησε «Κόψε εδώ».'), frame, wait, node('div', { class: 'row' }, buttons),
      small('Αν οι ετικέτες είναι τυπωμένες πάνω στην ίδια την εικόνα, δεν κόβεται καθαρά. Τότε διαβάζεις ολόκληρη τη διαφάνεια, με τη λεζάντα σε κοινή θέα: αυτό σημειώνεται στην ανάγνωσή σου, και το AI θα τη βλέπει κι αυτό.')]));
    try { const u = await source.url(slidePath); if (alive()) img.setAttribute('src', u); } catch (e) { /* said by the empty frame */ }
  };
  const look = async alive => {
    const wait = node('div'), err = node('div', { class: 'error', id: 'film-error', 'aria-live': 'polite' });
    if (l && !d.whole && !d.box) {
      const seek = node('button', { class: 'primary', type: 'button', id: 'film-find', text: 'Βρες και κόψε την εικόνα' });
      const found = async () => {
        seek.disabled = true; err.textContent = '';
        try {
          const boxes = readBoxes(await screenAsk(wait, 'Το Claude ψάχνει πού είναι η εικόνα πάνω στη διαφάνεια', BOX_PROMPT, [await folder.blob(slidePath)]));
          if (!alive()) return;
          Object.assign(d, { boxes: boxes, n: boxes.length, pick: 0 });
          await cut(boxes[0], 'ai', wait);
        } catch (e) { if (alive()) { err.textContent = askSaid(e, 'Βρες και κόψε την εικόνα'); seek.disabled = false; } }
      };
      seek.addEventListener('click', found);
      page.append(node('div', { class: 'box' }, [line('Η εικόνα βρίσκεται μέσα σε μια διαφάνεια, μαζί με τον τίτλο και τη λεζάντα της. Για να τη δεις μόνη της, η εφαρμογή ζητά από το Claude να βρει πού είναι πάνω στη διαφάνεια (ένα αίτημα, από το πλάνο σου) και την κόβει. Το Claude δεν σου λέει τίποτα για το τι δείχνει.'),
        wait, node('div', { class: 'row' }, [seek, node('button', { class: 'quiet', type: 'button', id: 'film-hand', text: 'Θα την κόψω εγώ', on: { click: () => cropper(alive) } })]), err]));
      return;           // the request that finds the film waits for a press of its own, under the line that says what it costs
    }
    let p;
    try { p = await picture(); } catch (e) { if (alive()) page.append(node('div', { class: 'box' }, [line('Η εικόνα δεν άνοιξε (' + errText(e) + '). Πάτησε «Ανανέωση» και δοκίμασε ξανά.')])); return; }
    if (!alive()) return;
    page.append(filmNode(p));
    if (p.path) page.append(small('Πάτησε την εικόνα για να ανοίξει μεγάλη δίπλα.'));
    if (l && d.whole) page.append(small('Βλέπεις ολόκληρη τη διαφάνεια: η λεζάντα φαίνεται πάνω της. Αν θέλεις να δοκιμάσεις πρώτα μόνος σου, σκέπασέ την.'));
    if (l) page.append(node('div', { class: 'row makerow' }, [node('button', { class: 'quiet small', type: 'button', id: 'film-recut', text: d.whole ? 'Κόψε την εικόνα από τη διαφάνεια' : 'Η περικοπή δεν είναι καλή', on: { click: () => cropper(alive) } })]));
    if (l && d.n > 1) page.append(small('Η διαφάνεια έχει ' + d.n + ' εικόνες· διαβάζεις την εικόνα ' + (d.pick + 1) + ' από ' + d.n + '. Η επόμενη ακολουθεί μόλις καταχωριστεί αυτή.'));
    if (d.seen) page.append(small('Τη λεζάντα αυτής της διαφάνειας την έχεις ήδη δει, όταν διάβασες την προηγούμενη εικόνα της· αυτό σημειώνεται στην ανάγνωσή σου.'));
    else if ((d.shown || (!l && !none(d.known))) && !(l && d.whole && d.shown === 'caption')) page.append(small((d.shown === 'ai' ? 'Την ανάγνωση του AI την έχεις ήδη δει' : d.shown ? 'Τη λεζάντα την έχεις ήδη δει' : 'Τη γνωστή απάντηση την έχεις ήδη γράψει') + ': αν γράψεις ή αλλάξεις τώρα τη δική σου ανάγνωση, θα σημειωθεί «(με ορατή τη λεζάντα)».'));
    const form = node('div', { class: 'choice' }, [node('h2', { text: 'Πρώτα κοιτάς εσύ' }),
      field('Τι εξέταση είναι (αν θέλεις)', 'film-what', 'what', { hint: 'π.χ. Α/α θώρακος' }),
      field('Ποια προβολή είναι;', 'film-projection', 'projection', { hint: 'με δικά σου λόγια, π.χ. «οπισθοπρόσθια νομίζω»' }),
      field('Υπάρχει δείκτης πλευράς; Ποιο γράμμα, και σε ποια άκρη της εικόνας όπως την κοιτάς;', 'film-marker', 'marker', { hint: 'π.χ. «R στην αριστερή άκρη», ή «δεν βλέπω»' }),
      node('details', { class: 'fold' }, [node('summary', { text: 'Με ποια σειρά διαβάζεται' })].concat(FILM_ORDER.map(k => node('p', {}, [node('b', { text: k[0] + ': ' }), txt(k[1])])), [small('Για άλλη εξέταση, πάρε την πλησιέστερη από αυτές.')])),
      field('Η δική μου ανάγνωση', 'film-own', 'own', { rows: 7, hint: 'λίγες λέξεις σε κάθε γραμμή, με τη σειρά που διαβάζεται η εξέταση' })]);
    if (!l || !d.whole) {
      // His own image, and the cut-out of a slide too: whether the cut-out still carries the title or the caption, only he can see.
      const tick = node('input', { type: 'checkbox', id: 'film-words' });
      tick.checked = !!d.words;
      tick.addEventListener('change', () => { d.words = tick.checked; save(); });
      form.append(node('label', { class: 'row' }, [tick, txt('Πάνω στην εικόνα είναι γραμμένες λέξεις (λεζάντα ή διάγνωση)')]));
      if (l) form.append(small('Η εικόνα κόπηκε από τη διαφάνεια για να μη φαίνεται η λεζάντα της. Αν πάνω της έμεινε ο τίτλος ή η λεζάντα, σημείωσέ το εδώ ή κόψε την ξανά με το «Η περικοπή δεν είναι καλή»: αλλιώς η ανάγνωση θα γραφτεί σαν να έγινε χωρίς τη λεζάντα.'));
    }
    page.append(form, node('div', { class: 'row' }, [node('button', { class: 'primary', type: 'button', id: 'film-next', text: 'Δες τη λεζάντα', on: { click: () => go('caption') } })]),
      small('Δεν βαθμολογείται τίποτα. Αν δεν θέλεις να γράψεις δική σου ανάγνωση, προχώρα στη λεζάντα. Φεύγεις όποτε θέλεις: ό,τι έγραψες μένει εδώ και συνεχίζεις από το ίδιο σημείο.'));
  };

  // ----- 2. The caption: the answer he holds on to -----
  const captionStep = async alive => {
    const wait = node('div'), err = node('div', { class: 'error', id: 'film-error', 'aria-live': 'polite' }), box = node('div', { class: 'choice' }, [node('h2', { text: 'Από τη λεζάντα' })]);
    if (l && (capLines.length || figure) && !d.shown) { d.shown = 'caption'; save(); }        // from here on he has read what the slide writes
    if (l) {
      if (capLines.length) box.append(small('Ό,τι γράφει η διαφάνεια, αυτούσιο.' + (answer() ? ' Αυτή είναι η απάντηση που κρατάς:' : '')), node('p', { class: 'caption', id: 'film-caption', text: capLines.join('\n') }));
      else box.append(node('p', { id: 'film-caption', text: 'Δεν υπάρχει λεζάντα.' }));
      // What the digest notes about the picture was written by the AI that read the slide (here or in the chat), not by
      // the lecturer: it is named as that and set as a note, smaller than the slide's own words above it.
      if (figure) box.append(small('Πώς περιέγραψε το AI τη διαφάνεια όταν τη διάβασε (δεν είναι λόγια της διαφάνειας· μόνο AI, μη επιβεβαιωμένο):'), node('p', { class: 'note', id: 'film-figure', text: figure }));
      if (!answer()) box.append(line((capLines.length ? 'Η εικόνα δεν έχει δική της λεζάντα. ' : '') + 'Ό,τι ακολουθεί δεν έχει με τι να ελεγχθεί.'));
      if (d.n > 1) box.append(small('Η διαφάνεια έχει ' + d.n + ' εικόνες και η λεζάντα είναι για όλες· εσύ διαβάζεις την εικόνα ' + (d.pick + 1) + '.' + (where() ? ' Είναι ' + where() + '.' : '') + ' Από τη λεζάντα, δική σου είναι μόνο ό,τι γράφει για αυτή την εικόνα.'));
      else if (where()) box.append(small('Διάβασες την εικόνα ' + where() + '. Αν η λεζάντα έχει μέρη και για άλλες εικόνες της διαφάνειας, δικό σου είναι μόνο ό,τι γράφει για αυτήν.'));
      box.append(node('div', { class: 'row' }, [node('button', { class: 'quiet', type: 'button', text: 'Δες ολόκληρη τη διαφάνεια', on: { click: () => openSlide(slidePath, 'σ. ' + m.page) } })]));
    } else {
      box.append(field('Η γνωστή απάντηση, αν υπάρχει: η διάγνωση ή η λεζάντα της πηγής σου, όπως είναι γραμμένη', 'film-known', 'known', { rows: 3 }),
        small('Αν δεν υπάρχει, άφησέ το κενό: τότε ό,τι ακολουθεί δεν έχει με τι να ελεγχθεί.'));
    }
    const blind = !visible();
    // A reading he already has (he went back to look at the film again) is opened as he left it, with his judgement of
    // it: nothing is asked. That holds while it still answers what the AI would be given now: the same cut-out of the
    // slide, with or without its caption, and what he wrote about the examination, the projection and the marker (told).
    // Asking again is then a button of its own, which says that it is a new request and what it replaces.
    const told = [d.what, d.projection, d.marker].map(oneLine).concat([(d.box || []).join(' ')]).join(' | ');
    const have = !!d.ai && d.ai.blind === blind && (d.ai.told === undefined || d.ai.told === told);
    const askLabel = have ? 'Ζήτα νέα ανάγνωση από το AI' : 'Δες την ανάγνωση του AI';
    const readAi = node('button', { class: have ? 'quiet' : 'primary', type: 'button', id: 'film-ai', text: askLabel });
    readAi.addEventListener('click', async () => {
      readAi.disabled = true; err.textContent = '';
      try {
        const p = await picture();
        const got = readFilmReply(await screenAsk(wait, 'Το Claude διαβάζει την εικόνα', filmPrompt({ what: d.what, projection: d.projection, marker: d.marker, blind: blind }), [p.blob]), d.marker, [d.what, d.projection, d.marker].join('\n'));
        if (!alive()) return;
        Object.assign(d, { ai: Object.assign(got, { blind: blind, told: told }), score: null, cmp: null });
        await go('ai');
      } catch (e) { if (alive()) { err.textContent = askSaid(e, askLabel); readAi.disabled = false; } }
    });
    // Without the AI's reading there are two ways on, and only one of them asks Claude: the comparison of his own reading
    // with the caption is a request too, so it has a button of its own with a line that says so. «Συνέχισε χωρίς το AI»
    // asks for nothing. A comparison that was already written without the AI's reading is kept by both.
    const own = () => !d.ai && d.cmp && d.cmp.text ? d.cmp : null;
    const skip = node('button', { class: 'quiet', type: 'button', id: 'film-skip', text: 'Συνέχισε χωρίς το AI', on: { click: () => { Object.assign(d, { cmp: own() || { text: '', rendering: '' }, ai: null, score: null }); go('close'); } } });
    const offer = !none(d.own) && (!l || answer());
    const cmp = node('button', { class: 'quiet', type: 'button', id: 'film-cmp', text: 'Σύγκριση με τη λεζάντα', on: { click: () => {
      if (!answer()) { err.textContent = 'Γράψε πρώτα τη γνωστή απάντηση: χωρίς αυτήν η ανάγνωσή σου δεν έχει με τι να συγκριθεί.'; return; }
      Object.assign(d, { cmp: own(), ai: null, score: null }); toClose(alive, wait, err);
    } } });
    const costs = ' αίτημα στο Claude, από το πλάνο σου, με την εικόνα' + (blind ? ' χωρίς τη λεζάντα της: το AI δεν θα ξέρει την απάντηση.' : '. Η λεζάντα φαίνεται πάνω στην εικόνα, άρα το AI θα τη βλέπει.');
    const again = node('button', { class: 'primary', type: 'button', id: 'film-ai-again', text: 'Δες ξανά την ανάγνωση του AI', on: { click: () => go('ai') } });
    page.append(box, node('div', { class: 'box' }, (have
      ? [line('Την ανάγνωση του AI για αυτή την εικόνα την έχεις ήδη: το «Δες ξανά την ανάγνωση του AI» την ανοίγει όπως την άφησες, χωρίς νέο αίτημα.'),
        small('«Ζήτα νέα ανάγνωση από το AI»: ένα ακόμη' + costs + ' Η νέα ανάγνωση παίρνει τη θέση αυτής που έχεις, και μαζί της φεύγουν η κρίση σου για το AI και η σύγκριση. Και με ' + (offer ? 'τα δύο τελευταία κουμπιά' : 'το «Συνέχισε χωρίς το AI»') + ' η ανάγνωση που έχεις σβήνεται: η εικόνα καταχωρίζεται χωρίς ανάγνωση του AI.')]
      : [line('Θέλεις να δεις και την ανάγνωση του AI; Είναι μόνο υποθέσεις. Ένα' + costs)]).concat(
      d.ai && !have ? [small('Η ανάγνωση του AI που είχες έγινε με άλλα δεδομένα (άλλαξε η περικοπή της εικόνας, το αν φαίνεται η λεζάντα, ή κάτι από όσα έγραψες για την εξέταση, την προβολή ή τον δείκτη), γι’ αυτό δεν ανοίγει ξανά: μια νέα θα πάρει τη θέση της.')] : [], [
      wait, node('div', { class: 'row' }, [node('button', { class: 'quiet', type: 'button', text: '‹ Πίσω στην εικόνα', on: { click: () => go('look') } })].concat(have ? [again] : [], [readAi], offer ? [cmp] : [], [skip]))])
      .concat(offer ? [small('«Σύγκριση με τη λεζάντα»: τη σύγκριση της δικής σου ανάγνωσης με τη λεζάντα τη γράφει το Claude (ένα αίτημα, από το πλάνο σου), χωρίς ανάγνωση της εικόνας από το AI. Το «Συνέχισε χωρίς το AI» δεν κάνει κανένα αίτημα.')] : [], [err])));
  };

  // ----- 3. The AI's own reading, labelled for what it is -----
  const aiStep = async alive => {
    if (!d.ai) return go('caption');
    if (!(await filmAgain(alive))) return;
    if (d.shown !== 'ai') { d.shown = 'ai'; save(); }
    const wait = node('div'), err = node('div', { class: 'error', id: 'film-error', 'aria-live': 'polite' }), table = node('div');
    const box = node('div', { class: 'box ai', id: 'film-reading' }, [node('h2', { text: AI_LABEL })].concat(d.ai.blind ? [line(FILM_BLIND)] : answer() ? [line(FILM_KNOWN)] : [], [table]));
    renderMarkdown(table, filmTable(d.ai), 'library.json');
    if (d.ai.limits) box.append(line('Όρια της εικόνας: ' + d.ai.limits));
    box.append(node('p', {}, [node('b', { text: 'Κύριο εύρημα: ' }), txt(d.ai.main)]), line(FILM_UNSEEN), line(FILM_HYPO));
    const remind = calRemind(cal);
    if (remind) box.append(small(remind));
    box.append(small(XRAY_NOTICE[1]));
    page.append(box);
    // His judgement of the committed line counts only when the AI read without the answer, and there is an answer.
    if (d.ai.blind && answer()) {
      const judge = node('div', { class: 'choice', id: 'film-judge' });
      const draw = () => {
        judge.textContent = '';
        judge.append(node('h2', { text: 'Πώς τα πήγε το AI; (αν θέλεις)' }),
          line('Το AI διάβασε την εικόνα χωρίς να ξέρει την απάντηση. Αν θέλεις, κρίνε τη γραμμή «Κύριο εύρημα» με βάση τη λεζάντα: γράφεται στη βαθμονόμησή σου, για να ξέρεις πόσο να εμπιστεύεσαι τις αναγνώσεις του. Αν δεν διαλέξεις κάτι, δεν γράφεται τίποτα.'));
        // Which film the AI read is said above the caption: a slide's caption is for all its films.
        if (l && d.n > 1) judge.append(small('Το AI διάβασε την εικόνα ' + (d.pick + 1) + ' από ' + d.n + (where() ? ' (' + where() + ')' : '') + ': από τη λεζάντα μετράει μόνο ό,τι γράφει για αυτήν.'));
        else if (where()) judge.append(small('Το AI διάβασε την εικόνα ' + where() + ': αν η λεζάντα έχει μέρη και για άλλες εικόνες της διαφάνειας, μετράει μόνο ό,τι γράφει για αυτήν.'));
        judge.append(node('p', { class: 'caption', text: caption().join('\n') || figure }),
          small('Πριν κρίνεις την πλευρά: σε πρόσθια ακτινογραφία, το δεξί του ασθενούς είναι συνήθως στα αριστερά της εικόνας.'));
        const first = node('div', { class: 'chips', role: 'group', 'aria-label': 'Το κύριο εύρημα του AI' });
        for (const r of CAL_RESULTS) first.append(node('button', { class: 'tab small', type: 'button', 'aria-pressed': String(!!d.score && d.score.result === r), text: capital(r), on: { click: () => { d.score = d.score && d.score.result === r ? null : { result: r, extra: (d.score && d.score.extra) || 'όχι' }; save(); draw(); } } }));
        judge.append(first);
        if (d.score) {
          const more = node('div', { class: 'chips', role: 'group', 'aria-label': 'Είχε ο πίνακας και ευρήματα που δεν υπάρχουν;' }, [node('span', { class: 'note', text: 'Είχε ο πίνακας και ευρήματα που δεν υπάρχουν;' })]);
          for (const v of ['ναι', 'όχι']) more.append(node('button', { class: 'tab small', type: 'button', 'aria-pressed': String(d.score.extra === v), text: capital(v), on: { click: () => { d.score.extra = v; save(); draw(); } } }));
          judge.append(more);
        }
      };
      draw();
      page.append(judge);
    }
    if (!d.cmp && (answer() || !none(d.own))) page.append(small('Η σύγκριση γράφεται από το Claude (ένα αίτημα, από το πλάνο σου).'));       // said before the press that asks for it
    page.append(wait, node('div', { class: 'row' }, [node('button', { class: 'quiet', type: 'button', text: '‹ Πίσω στη λεζάντα', on: { click: () => go('caption') } }),
      node('button', { class: 'primary', type: 'button', id: 'film-close', text: 'Σύγκριση και καταχώριση', on: { click: () => toClose(alive, wait, err) } })]), err);
  };
  // The comparison is asked for when there is something to compare: a caption or a reading of his beside the AI's, or
  // his reading beside the caption. Otherwise the last screen says only what there is.
  const toClose = async (alive, wait, err) => {
    const needs = d.ai ? (answer() || !none(d.own)) : (answer() && !none(d.own));
    err.textContent = '';
    if (needs && !d.cmp) {
      try {
        // The digest's note about the picture goes under a heading of its own: it is Greek already and not the source's
        // words, and given as part of the caption it came back a second time inside the caption's rendering. The request
        // says which film of the slide was read (the caption is for all of them), from the rectangle that was cut.
        const cap = answer() ? caption().join('\n') : '', note = answer() ? figure : '';
        const got = readCompare(await screenAsk(wait, 'Το Claude γράφει τη σύγκριση', comparePrompt({ own: d.own, caption: cap, figure: note, ai: d.ai, blind: d.ai && d.ai.blind, which: cap ? which() : '', seen: visible() || d.seen || d.late })), cap, d.own, note);
        if (!alive()) return;
        d.cmp = got;
      } catch (e) {
        if (!alive()) return;
        err.textContent = askSaid(e, d.ai ? 'Σύγκριση και καταχώριση' : 'Σύγκριση με τη λεζάντα') + ' ';
        err.append(node('button', { class: 'quiet small', type: 'button', id: 'film-nocmp', text: 'Συνέχισε χωρίς σύγκριση', on: { click: () => { d.cmp = { text: '', rendering: '' }; go('close'); } } }));
        return;
      }
    } else if (!needs) d.cmp = { text: '', rendering: '' };
    return go('close');
  };

  // ----- 4. The comparison, what he keeps, and filing -----
  const closeStep = async alive => {
    if (!d.cmp) return go(d.ai ? 'ai' : 'caption');
    if (!(await filmAgain(alive))) return;
    const err = node('div', { class: 'error', id: 'film-error', 'aria-live': 'polite' }), cmp = node('div', { class: 'choice', id: 'film-compare' }, [node('h2', { text: 'Σύγκριση' })]);
    if (d.cmp.text) { const md = node('div'); renderMarkdown(md, d.cmp.text, 'library.json'); cmp.append(md); }
    else if (answer()) cmp.append(line(none(d.own) ? 'Δεν έγραψες δική σου ανάγνωση, άρα δεν υπάρχει κάτι να συγκριθεί με τη λεζάντα.' : 'Η σύγκριση δεν γράφτηκε.'));
    if (!answer()) cmp.append(line(FILM_NO_ANSWER));
    if (d.cmp.rendering) cmp.append(small('Απόδοση της λεζάντας στα ελληνικά (του AI, όχι της πηγής): ' + d.cmp.rendering));
    const pick = { c: c0 || lib.courses.find(k => k.slug === d.course) || (lib.courses.length === 1 ? lib.courses[0] : null) };
    const fileIt = node('button', { class: 'primary', type: 'button', id: 'make-start', text: 'Καταχώριση στις ακτινογραφίες' });
    const sum = node('div', { class: 'box' });
    const tell = () => {
      sum.textContent = '';
      sum.append(node('h2', { text: 'Τι θα γίνει' }), line(pick.c ? 'Η εικόνα θα μπει στις «Ακτινογραφίες» του μαθήματος «' + pick.c.title + '»: ένας νέος φάκελος με την εικόνα και την ανάγνωσή της, και μια γραμμή στον κατάλογο του μαθήματος.'
        + (l ? '' : ' Το αρχείο φεύγει από όσα περιμένουν.') + ' Αν γράψεις τι κρατάς, μπαίνει και στο «Τι κρατάω» του μαθήματος.' + (d.score ? ' Η κρίση σου για το AI γράφεται στη βαθμονόμησή σου.' : '') : 'Διάλεξε πρώτα το μάθημα.'));
      fileIt.disabled = !pick.c;
    };
    const parts = [cmp, node('div', { class: 'choice' }, [field('Τι κρατάω από αυτή την εικόνα (μία ή δύο γραμμές, αν θέλεις)', 'film-keep', 'keep', { rows: 2 })])];
    if (!l) {
      const row = node('div', { class: 'chips', role: 'group', 'aria-label': 'Μάθημα' }, [node('span', { class: 'note', text: 'Μάθημα:' })]);
      for (const c of lib.courses) row.append(node('button', { class: 'tab small', type: 'button', 'aria-pressed': String(pick.c === c), text: c.title, on: { click: () => { pick.c = c; d.course = c.slug; save(); row.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', String(b.textContent === c.title))); tell(); } } }));
      // No course of his fits this image, or there is none yet: a new one is made first and this step comes back with it
      // picked; what he wrote stays in the draft. (Not where «ξεκίνα» has not been run: «Νέο μάθημα» can do nothing there.)
      const newCourse = node('div', { class: 'row' }, [node('button', { class: 'quiet small', type: 'button', id: 'film-course', text: 'Νέο μάθημα', on: { click: () => { save(); openMake({ kind: 'course', then: { kind: 'film', file: m.file }, from: m.from }); } } })]);
      parts.push(node('div', { class: 'choice' }, [row].concat(lib.setup !== false ? [newCourse] : [])));
    }
    fileIt.addEventListener('click', async () => {
      const c = pick.c;
      if (!c) return;
      fileIt.disabled = true; err.textContent = '';
      try {
        const p = await picture(), what = oneLine(d.what).replace(/[|\[\]#]/g, ' ').replace(/\s+/g, ' ').trim();
        const from = l ? 'Δ' + l.number + ' σ. ' + m.page : 'δικό μου αρχείο';
        // Another file may have taken this one's name since the reading began: what he wrote is about the first one.
        const now = l ? '' : await inboxSig(m.file);
        if (now && d.sig && now !== d.sig) throw halt('Το αρχείο «' + m.file + '» δεν είναι πια αυτό που διάβασες: άλλαξε όσο ήσουν εδώ, γι’ αυτό δεν καταχωρίστηκε τίποτα. Γύρνα πίσω και άνοιξέ το ξανά, για να διαβάσεις την εικόνα που είναι τώρα εκεί.');
        // The cell of the calibration row. A slide with more than one film has one caption for all of them, and a long
        // caption does not fit: then the cell says where the caption is, and read.md has it whole.
        // Which film of the slide it was comes first in either form, so that the cell's length cannot cut it off.
        const told = oneLine(caption().join(' ') || figure), mine = which(), whole = (mine ? mine + ': ' : '') + told;
        const known = l && (d.n > 1 || whole.length > CAL_KNOWN) ? 'λεζάντα της ' + from + (mine ? ', ' + mine : '') : whole;
        const o = { c: c, known: known, score: d.ai && d.ai.blind && answer() ? d.score : null,
          stem: (latin(what) || (m.fkind === 'imaging' ? 'apeikonisi' : 'aktinografia')).slice(0, 28).replace(/-+$/, '') + (l ? '-d' + l.number + '-s' + m.page + (d.n > 1 ? '-' + 'abcd'[d.pick] : '') : '-' + (latin(m.file.replace(/\.[^.]+$/, '')).slice(0, 24).replace(/-+$/, '') || 'arxeio')),
          read: { title: (what || kindWord) + ' (' + from + (l && d.n > 1 ? ', εικόνα ' + (d.pick + 1) + ' από ' + d.n : '') + ')', course: c.slug, from: from, source: l ? '../../lectures/' + l.slug + '/' + slideFile(l, m.page) : '',
            visible: visible(), projection: d.projection, marker: d.marker, own: d.own, seen: visible() || d.seen || !!d.late, caption: caption(), figure: figure, rendering: d.cmp.rendering,
            link: l ? '[' + from + '](../../lectures/' + l.slug + '/' + slideFile(l, m.page) + ')' : '', answer: answer(), ai: d.ai, blind: !!(d.ai && d.ai.blind), compare: d.cmp.text, keep: d.keep } };
        // The image: his own file is moved in; a film cut out by the page tool is copied; one cut in the page is written from what he looked at.
        if (!l) { o.move = inboxPath; o.ext = (/\.(png|jpe?g)$/i.exec(m.file) || ['', 'png'])[1].toLowerCase(); }
        else if (p.path) o.copy = p.path;
        else o.bytes = new Uint8Array(await p.blob.arrayBuffer());
        const done = await fileFilm(o);
        // A slide with one more film keeps its draft, set for the next one; any other draft has served.
        const rest = l ? (d.boxes || []).map((b, i) => i).filter(i => i !== d.pick && !d.done.includes(i)) : [];
        if (rest.length) { Object.assign(d, { done: d.done.concat([d.pick]), pick: rest[0], box: d.boxes[rest[0]], by: 'ai', cut: null, whole: false, words: false, shown: '', late: false, seen: true, step: 'look', what: '', projection: '', marker: '', own: '', ai: null, score: null, cmp: null, keep: '' }); pic = null; save(); closeSlide(); }       // nothing of the film just filed, or of its slide, stays open beside the next one
        else dropFilm(key);
        await libraryMoved();
        if (state.make !== m) return;                // he has moved on meanwhile
        const said = 'Καταχωρίστηκε ως ακτινογραφία ' + done.number + ' στο μάθημα «' + c.title + '».' + (done.warn.length ? ' ' + done.warn.join(' ') : '');
        if (!rest.length) { await show(c.slug, 'xrays', done.slug); el('bar-note').textContent = said; return; }
        turn += 1; stepsRow.textContent = ''; page.textContent = ''; m.step = 'close'; updateDock();
        page.append(node('div', { class: 'box', id: 'film-done' }, [line(said), line('Η διαφάνεια έχει και άλλη εικόνα που δεν διάβασες: την εικόνα ' + (rest[0] + 1) + ' από ' + d.n + '.'),
          node('div', { class: 'row' }, [node('button', { class: 'primary', type: 'button', text: 'Διάβασε και την επόμενη εικόνα', on: { click: async () => { const k = d.pick; wait2.textContent = ''; await cut(d.boxes[k], 'ai', wait2); } } }),
            node('button', { class: 'quiet', type: 'button', text: 'Άνοιξε αυτήν που καταχωρίστηκε', on: { click: () => show(c.slug, 'xrays', done.slug) } })]), wait2]));
      } catch (e) { if (alive()) { err.textContent = e && e.said ? e.said : 'Η εικόνα δεν καταχωρίστηκε (' + errText(e) + ').'; fileIt.disabled = false; } }
    });
    const wait2 = node('div');
    tell();
    page.append(...parts, sum, node('div', { class: 'row' }, [node('button', { class: 'quiet', type: 'button', text: d.ai ? '‹ Πίσω στην ανάγνωση του AI' : '‹ Πίσω στη λεζάντα', on: { click: () => go(d.ai ? 'ai' : 'caption') } }), fileIt]), err);
  };
  await paint();
}

