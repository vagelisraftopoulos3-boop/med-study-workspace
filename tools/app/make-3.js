// ----- The run -----
// A run is one object (making): what it makes, how far it is, and why it stopped. Its progress is on disk (the digest
// grows after every request) and, for the notes being written, in the page's own storage, so that «Συνέχισε» goes on
// from there, also after the app was closed. Nothing here depends on the screen he is on.
// A draft belongs to one thing being made (dir and target), and more than one is kept: the notes of a lecture that
// stopped half-way keep their parts while a sheet, or another lecture, is made and finished. What is stored is the draft
// kept last, with the others (DRAFTS in all, the oldest leaves first) in its «more»: an earlier version of the page
// kept one draft under this key, in this form without «more», and that draft is still found.
const DRAFTS = 4;
const sameDraft = (d, dir, target) => !!d && d.dir === dir && d.target === target;
function storedDrafts() {            // null: the page has no storage here
  try {
    const d = JSON.parse(localStorage.getItem(DRAFT));
    if (!d || typeof d !== 'object' || !d.dir) return [];
    const more = Array.isArray(d.more) ? d.more.filter(k => k && typeof k === 'object' && k.dir) : [];
    delete d.more;
    return [d].concat(more);
  } catch (e) { return null; }
}
function storeDrafts(list) {
  let all = list.slice(0, DRAFTS);
  for (;;) {
    try {
      if (!all.length) localStorage.removeItem(DRAFT);
      else localStorage.setItem(DRAFT, JSON.stringify(all.length > 1 ? Object.assign({}, all[0], { more: all.slice(1) }) : all[0]));
      return;
    } catch (e) { if (all.length <= 1) return; all = all.slice(0, -1); }       // no room: the oldest goes; the last one stays with the run, for this session
  }
}
function draftOf(dir, target) {
  const d = making && making.draft;
  if (sameDraft(d, dir, target)) return d;
  return (storedDrafts() || []).find(k => sameDraft(k, dir, target)) || null;
}
function keepDraft(job, d) { job.draft = d; const all = storedDrafts(); if (all) storeDrafts([d].concat(all.filter(k => !sameDraft(k, d.dir, d.target)))); }
// Only this run's own draft is dropped: the others stay for the runs they belong to.
function dropDraft(job, d) { job.draft = null; const all = storedDrafts(); if (all && d) storeDrafts(all.filter(k => !sameDraft(k, d.dir, d.target))); }

// One request of the run. at: what the step is called in a message («η ενότητα 3»). step: the line he sees meanwhile.
// An answer that was cut short at the length limit is never used: the run stops and says so.
async function askClaude(job, at, step, input, images) {
  if (job.ctl.signal.aborted) throw { code: 'cancelled' };
  job.at = at; job.step = step; job.asked += 1; job.writing = false;
  drawMaking();
  // cache: false, because asking again after an answer that was not in the right form must really ask again.
  const opts = { cache: false, signal: job.ctl.signal, onText: () => { if (!job.writing) { job.writing = true; drawMaking(); } } };
  if (images && images.length) opts.images = images;
  const res = await state.sample(input, opts);
  job.writing = false;
  if (res.truncated) throw { code: 'truncated' };
  return res.text;
}

// The line he reads when the run stops. Greek, one line, and what to do next.
const SAVED_SO_FAR = 'Ό,τι έγινε έως τώρα έμεινε αποθηκευμένο·';
function makeSaid(e, job) {
  const code = e && e.code, at = job.at ? ' (' + job.at + ')' : '';
  const chat = job.inChat || 'Συνέχισε αυτή τη διάλεξη στο Claude, με τη φράση της.';       // where it can still be done, when it cannot be done here
  job.again = true; job.noChat = false;        // noChat: it cannot be done in the chat either (a locked PDF), so no sentence for the chat is offered
  if (job.stopping || code === 'cancelled') return job.filed ? 'Σταμάτησε εδώ. ' + SAVED_SO_FAR + ' πάτησε «Συνέχισε» όποτε θέλεις.' : 'Σταμάτησε πριν καταχωριστεί η διάλεξη· το αρχείο σου έμεινε όπου ήταν. Πάτησε «Συνέχισε» όποτε θέλεις.';
  if (code === 'halt') { job.again = !e.final; job.noChat = !!e.noChat; return e.said; }
  if (code === 'truncated') return 'Η απάντηση του Claude κόπηκε στη μέση' + at + ', γι’ αυτό δεν κρατήθηκε. Πάτησε «Συνέχισε» για να ζητηθεί ξανά αυτό το βήμα.';
  if (code === 'rate_limited') return e.reason === 'usage_limit'
    ? 'Έφτασες το όριο χρήσης του πλάνου σου στο Claude. ' + SAVED_SO_FAR + ' πάτησε «Συνέχισε» όταν ανανεωθεί το όριό σου.'
    : 'Το Claude δέχτηκε πολλά αιτήματα μαζί και δεν απάντησε. Περίμενε λίγο και πάτησε «Συνέχισε».';
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) {
    job.again = false;
    return job.inChat ? 'Η εφαρμογή δεν έχει την άδειά σου να ρωτά το Claude, γι’ αυτό δεν γίνεται εδώ. ' + job.inChat
      : 'Η εφαρμογή δεν έχει την άδειά σου να ρωτά το Claude, γι’ αυτό οι σημειώσεις δεν φτιάχνονται εδώ. Φτιάξε τες στο Claude, με τη φράση της διάλεξης.';
  }
  if (code === 'prompt_too_large') { job.again = false; return 'Το υλικό αυτού του βήματος' + at + ' είναι πολύ μεγάλο για ένα αίτημα από την εφαρμογή. ' + chat; }
  if (code === 'session_expired') return 'Χρειάζεται να συνδεθείς ξανά στο Claude. Μετά πάτησε «Συνέχισε».';
  if (code === 'refused' || code === 'empty_completion') return 'Το Claude δεν απάντησε σε αυτό το βήμα' + at + '. Πάτησε «Συνέχισε» για να ζητηθεί ξανά· αν γίνει πάλι, ' + (job.inChat ? job.inChat.charAt(0).toLowerCase() + job.inChat.slice(1) : 'συνέχισε τη διάλεξη στο Claude, με τη φράση της.');
  if (code === 'images_unavailable' || code === 'image_rejected') { job.again = false; return 'Οι εικόνες των διαφανειών δεν μπόρεσαν να σταλούν στο Claude από εδώ. Συνέχισε αυτή τη διάλεξη στο Claude, με τη φράση της.'; }
  if (typeof code === 'string') return 'Το αίτημα στο Claude δεν ολοκληρώθηκε' + at + '. ' + SAVED_SO_FAR + ' πάτησε «Συνέχισε» για να συνεχίσει από εκεί που έμεινε.';
  return 'Κάτι δεν πήγε καλά (' + errText(e) + '). ' + SAVED_SO_FAR + ' πάτησε «Συνέχισε» για να δοκιμάσει ξανά.';
}

// The row of this lecture in course.md, and (more) what else changes in that file with it.
async function courseRow(job, set, more) {
  const mine = isLectureRow(job.number), strict = await numberShared(job);
  return amend(job.coursePath + '/course.md', md => (more || (t => t))(lectureRow(md, job.number, set, job.slug, strict)),
    l => mine(l) || /^notes-style-asked:/.test(l) || /^- Διδάσκων\/ουσα:/.test(l) || /^## Διαλέξεις\s*$/.test(l) || /^\|\s*#\s*\|/.test(l) || /^\|[\s|-]+$/.test(l.trim()) || !l.trim());
}
// Whether another lecture's folder has this lecture's number, looked up in lectures/ itself each time a course file is
// about to change (the other lecture may be filed in the chat while this run goes on): the folder's name, or ''. The
// lines of the course files cannot tell: neither the row a lecture gets when it is filed, here or in the chat, nor a
// heading of an older outline links its folder. A list that cannot be read counts as no clash, and the lines then
// decide as before.
async function numberShared(job) {
  let names = [];
  try { names = await folder.dirs(job.coursePath + '/lectures'); } catch (e) { names = []; }
  return names.find(n => n !== job.slug && /^\d+-/.test(n) && parseInt(n, 10) === Number(job.number)) || '';
}
// A course file that was left as it was adds a line to what the run says at its end. what: the file, in his words.
// That two lectures share a number is said once, however many lines it kept from changing.
function courseWarn(job, e, what) {
  if (e && e.taken) { if (!job.takenSaid) { job.takenSaid = true; job.warn.push(e.said); } return; }
  job.warn.push(what ? what + ' δεν ενημερώθηκε' + (e && e.said ? ': ' + e.said : ' (' + errText(e) + ').') : (e && e.said) || errText(e));
}
const digestHead = job => ['# Digest: ' + job.title, 'course: ' + job.course, 'lecture: ' + job.number, 'source: source.pdf', 'original-name: ' + job.name, 'pages: ' + job.pages,
  'read-through: 0', 'status: partial', 'text-layer: ' + job.layer, 'made: ' + today(), 'read-in: app'].join('\n');

// File a new lecture as the skill does: the folder with the next free number, the PDF moved in from my/inbox as
// source.pdf, the row in course.md. The pages are turned into images first, in a folder the app does not show, and only
// when every page is there does that folder become the lecture: a tool that fails leaves no half-filed lecture behind.
async function fileLecture(job) {
  const fs = desktop.fs, pdf = state.ws + '/my/inbox/' + job.file, lectures = job.coursePath + '/lectures';
  if (!(await fs.exists(pdf))) throw halt('Το αρχείο «' + job.file + '» δεν βρίσκεται πια στα αρχεία που περιμένουν.', { final: true });
  const next = async () => {            // the next free number, and the folder's name with it
    let most = 0;
    for (const name of await folder.dirs(lectures)) { const m = /^(\d+)/.exec(name); if (m) most = Math.max(most, Number(m[1])); }
    const number = String(most + 1).padStart(2, '0');
    return { number: number, slug: number + '-' + (latin(job.file.replace(/\.pdf$/i, '')).slice(0, 60).replace(/-+$/, '') || 'dialexi') };
  };
  let { number, slug } = await next();
  const stage = lectures + '/.new-' + slug;
  // A folder of that name left by an earlier attempt (the app was closed while the pages were being made) is not built
  // upon: the page tool keeps the images it finds, and they may be another file's. It goes to the Trash first.
  if (await fs.exists(stage)) {
    try { await desktop.shell.trashItem(stage); }
    catch (e) { throw halt('Ένας μισοτελειωμένος φάκελος από προηγούμενη προσπάθεια (lectures/.new-' + slug + ') δεν μπόρεσε να πάει στον Κάδο (' + errText(e) + '), γι’ αυτό η διάλεξη δεν καταχωρίστηκε και το αρχείο σου έμεινε όπου ήταν. Πάτησε «Συνέχισε» για να δοκιμάσει ξανά, ή φτιάξε τη στο Claude, με τη φράση της.'); }
  }
  job.at = 'οι εικόνες των σελίδων'; job.step = 'Κάνω τις σελίδες του PDF εικόνες'; drawMaking();
  try {
    await fs.mkdir(stage + '/slides', { recursive: true });
    const r = await pageTool(job, 'render', { pdf: pdf, out: stage + '/slides' });
    if ((r.failed || []).length) throw new Error(r.firstError || 'pages ' + r.failed.join(', '));
    if (!(await pagesThere(stage + '/slides', job.pages))) throw new Error('not every page became an image');
    if (job.ctl.signal.aborted) throw { code: 'cancelled' };
  } catch (e) {
    await desktop.shell.trashItem(stage).catch(() => {});       // of no use to him: to the Trash, and the lecture is not filed
    if (job.stopping || (e && e.code === 'cancelled')) throw { code: 'cancelled' };
    throw halt(TOOL_FAILED(errText(e)) + ' Η διάλεξη δεν καταχωρίστηκε και το αρχείο σου έμεινε όπου ήταν.' + (PDF_SHUT(errText(e)) ? '' : ' Φτιάξε τη στο Claude, με τη φράση της.'), { final: true, noChat: !!PDF_SHUT(errText(e)) });
  }
  // The pages took their time, and a lecture may have been filed meanwhile (in the chat, or in a second window): the
  // number is chosen again now, just before the folder gets its name.
  ({ number, slug } = await next());
  const dir = lectures + '/' + slug;
  await fs.rename(stage, dir);
  try { await fs.rename(pdf, dir + '/source.pdf'); }
  catch (e) {
    await fs.rename(dir, stage).then(() => desktop.shell.trashItem(stage)).catch(() => {});
    throw halt('Το αρχείο δεν μπόρεσε να μετακινηθεί στον φάκελο της διάλεξης (' + errText(e) + '), γι’ αυτό η διάλεξη δεν καταχωρίστηκε.');
  }
  Object.assign(job, { dir: dir, slug: slug, number: number, filed: true });
  await fs.writeFile(dir + '/digest.md', digestHead(job) + '\n', 'utf8');
  await courseRow(job, { title: job.title.replace(/[|\[\]]/g, ' '), pages: String(job.pages), status: 'νέα' }).catch(e => { courseWarn(job, e); });
}

// A lecture that is filed has its page images, or gets them now (the tool keeps the ones that are there).
async function slidesReady(job) {
  const fs = desktop.fs;
  if (!(await pagesThere(job.dir + '/slides', job.pages))) {
    job.at = 'οι εικόνες των σελίδων'; job.step = 'Κάνω τις σελίδες του PDF εικόνες'; drawMaking();
    try {
      const r = await pageTool(job, 'render', { pdf: job.dir + '/source.pdf', out: job.dir + '/slides' });
      if ((r.failed || []).length) throw new Error(r.firstError || 'pages ' + r.failed.join(', '));
      if (!(await pagesThere(job.dir + '/slides', job.pages))) throw new Error('not every page became an image');
    } catch (e) {
      if (job.stopping) throw { code: 'cancelled' };
      throw halt(TOOL_FAILED(errText(e)) + (PDF_SHUT(errText(e)) ? '' : ' Συνέχισε αυτή τη διάλεξη στο Claude, με τη φράση της.'), { noChat: !!PDF_SHUT(errText(e)) });
    }
  }
  if (!(await fs.exists(job.dir + '/digest.md'))) await fs.writeFile(job.dir + '/digest.md', digestHead(job) + '\n', 'utf8');
}

// Read the slides that have no entry yet, a few at a time. After every request the digest and the lecture's row are
// written, so that whatever was read is never asked for again.
async function readSlides(job) {
  const fs = desktop.fs, file = job.dir + '/digest.md', x = { name: job.name, courseTitle: job.courseTitle, pages: job.pages };
  // from: the first slide of this request. A digest the chat began (it has entries and no «read-in: app») gets, with
  // «read-in: app», the line that says from which slide on the entries are the app's.
  const head = (h, through, from) => {
    let out = setHeadField(setHeadField(h, 'read-through', String(through)), 'status', through >= job.pages ? 'complete' : 'partial');
    if (headField(out, 'read-in') === 'app') return out;
    out = setHeadField(out, 'read-in', 'app', 'made');
    return from > 1 ? setHeadField(out, 'app-from', String(from), 'read-in') : out;
  };
  for (;;) {
    if (job.ctl.signal.aborted) throw { code: 'cancelled' };
    const before = await fs.readFile(file, 'utf8'), parts = digestParts(before), through = readThrough(parts.entries);
    if (through >= job.pages) {
      if (headField(parts.head, 'status') !== 'complete') await fs.writeFile(file, digestText(setHeadField(setHeadField(parts.head, 'read-through', String(job.pages)), 'status', 'complete'), parts.entries), 'utf8');
      return;
    }
    if (!job.size) { throw halt('Από αυτό το παράθυρο δεν στέλνονται εικόνες στο Claude, γι’ αυτό οι διαφάνειες δεν διαβάζονται εδώ. Συνέχισε αυτή τη διάλεξη στο Claude, με τη φράση της.', { final: true }); }
    const from = through + 1, to = Math.min(job.pages, from + Math.min(job.size, job.batch) - 1), blobs = [], texts = [];
    for (let n = from; n <= to; n += 1) {
      const png = job.dir + '/slides/' + pageFile(job.pages, n);
      blobs.push(await folder.blob(png));
      texts.push({ n: n, text: await folder.maybe(png.replace(/\.png$/, '.txt')) });
    }
    let reply;
    try { reply = await askClaude(job, from === to ? 'η διαφάνεια ' + from : 'οι διαφάνειες ' + from + '–' + to, 'Διαβάζω ' + (from === to ? 'τη διαφάνεια ' + from : 'τις διαφάνειες ' + from + '–' + to) + ' από ' + job.pages, digestPrompt(x, from, to, texts), blobs); }
    catch (e) { if (e && e.code === 'truncated') job.batch = Math.max(1, Math.floor((to - from + 1) / 2)); throw e; }       // asked for again, it is asked for fewer slides
    const got = readEntries(reply, from, to);
    if ((await fs.readFile(file, 'utf8')) !== before) throw halt('Η καταγραφή αυτής της διάλεξης άλλαξε όσο διαβάζονταν οι διαφάνειες (ίσως τη συνεχίζει και το Claude). Πάτησε «Συνέχισε» για να συνεχίσει από εκεί που είναι τώρα.');
    const all = parts.entries.filter(e => e.n < from || e.n > to).concat(got.map(e => ({ n: e.n, raw: e.raw }))).sort((a, b) => a.n - b.n), now = readThrough(all);
    await fs.writeFile(file, digestText(head(parts.head, now, from), all), 'utf8');
    await courseRow(job, { pages: String(job.pages), status: now >= job.pages ? 'διαβάστηκε' : 'διαβάστηκε έως σ. ' + now }).catch(e => { if (!job.rowSaid) { job.rowSaid = true; courseWarn(job, e); } });
    await libraryMoved();
  }
}

// A second look, once, at the slides whose entry says that something was not read: the page tool cuts the page into
// enlarged, overlapping parts, and Claude writes the entry again from them. Only for the entries the app itself wrote
// (the chat enlarges what it needs while it reads, and its entries stay as they are), at most LOOK_MOST slides in a
// lecture, one request for each. A page tool that cannot enlarge is said at the end; the run goes on without it.
async function lookAgain(job) {
  const fs = desktop.fs, file = job.dir + '/digest.md';
  let parts = digestParts(await fs.readFile(file, 'utf8'));
  const first = appFrom(parts.head);
  if (first === Infinity) return;       // read in the chat, which enlarges what it needs while it reads
  const fields = parts.entries.map(e => ({ e: e, f: entryFields(e.raw) })), seen = k => String(k.f.remarks || '').includes(LOOKED);
  // The looks are few: they go first to the slides where a misreading costs most (a film's caption, a table, a figure),
  // and only then to the rest, each group in slide order.
  const late = k => ['xray', 'imaging', 'table', 'figure', 'mixed'].includes(k.f.kind) ? 0 : 1;
  const todo = fields.filter(k => k.e.n >= first && !none(k.f.problems) && !seen(k)).sort((a, b) => late(a) - late(b) || a.e.n - b.e.n).slice(0, Math.max(0, LOOK_MOST - fields.filter(seen).length));
  if (!todo.length) return;
  const skip = () => { job.warn.push('Η δεύτερη, μεγεθυσμένη ματιά στις διαφάνειες που δεν διαβάστηκαν καλά δεν έγινε σε αυτόν τον υπολογιστή.'); };
  if (job.size < 2 || !(await fs.exists(job.dir + '/source.pdf'))) return skip();
  await fs.mkdir(job.dir + '/slides/zoom', { recursive: true });
  for (let k = 0; k < todo.length; k += 1) {
    if (job.ctl.signal.aborted) throw { code: 'cancelled' };
    const n = todo[k].e.n, stem = pageFile(job.pages, n).replace(/\.png$/, ''), page = job.dir + '/slides/' + stem + '.png';
    // The page is cut into four quarters that overlap a little (each 0.55 of its width and of its height). Claude gets
    // every picture at about 1.2 megapixels, whatever its size here: a quarter shows its part about 1.8 times as large
    // as the first reading did, a half only about 1.35 times, which leaves small print small. Where fewer than four
    // pictures go into one request, two halves are sent: left and right of a wide page, upper and lower of a tall one.
    const four = job.size >= 4;
    let across = true;
    if (!four) { try { const bmp = await createImageBitmap(await folder.blob(page)); across = bmp.width >= bmp.height; if (bmp.close) bmp.close(); } catch (e) { across = true; } }
    const cuts = four ? [[0, 0, 0.55, 0.55], [0.45, 0, 1, 0.55], [0, 0.45, 0.55, 1], [0.45, 0.45, 1, 1]] : across ? [[0, 0, 0.55, 1], [0.45, 0, 1, 1]] : [[0, 0, 1, 0.55], [0, 0.45, 1, 1]];
    const taken = await folder.files(job.dir + '/slides/zoom').catch(() => []), free = 'abcdefghijklmnopqrstuvwxyz'.split('').filter(ch => !taken.includes(stem + '-' + ch + '.png'));
    if (free.length < cuts.length) continue;
    const blobs = [];
    job.at = 'η δεύτερη ματιά στη διαφάνεια ' + n; job.step = 'Μεγεθύνω τη διαφάνεια ' + n; drawMaking();
    try {
      for (let h = 0; h < cuts.length; h += 1) {
        const out = job.dir + '/slides/zoom/' + stem + '-' + free[h] + '.png';
        await pageTool(job, 'zoom', { pdf: job.dir + '/source.pdf', out: out, page: n, part: cuts[h] });
        blobs.push(await folder.blob(out));
      }
    } catch (e) { if (job.stopping) throw { code: 'cancelled' }; return skip(); }
    const reply = await askClaude(job, 'η δεύτερη ματιά στη διαφάνεια ' + n, 'Ξανακοιτάζω μεγεθυσμένη τη διαφάνεια ' + n + ' (' + (k + 1) + ' από ' + todo.length + ')',
      lookPrompt({ courseTitle: job.courseTitle }, { n: n, raw: todo[k].e.raw }, await folder.maybe(page.replace(/\.png$/, '.txt')), four ? 4 : across), blobs);
    const got = readEntries(reply, n, n)[0];
    got.f.remarks = (none(got.f.remarks) ? '' : got.f.remarks.replace(/[.·\s]+$/, '') + '· ') + LOOKED + ' (' + today() + ')';
    parts = digestParts(await fs.readFile(file, 'utf8'));
    const at = parts.entries.findIndex(e => e.n === n);
    if (at < 0) continue;
    parts.entries[at] = { n: n, raw: entryRaw(n, got.f) };
    await fs.writeFile(file, digestText(parts.head, parts.entries), 'utf8');
  }
}

// What the requests that write are told: the digest as it stands now, and what the course and his own pages say.
// One of his files, read before something is written from it. A file that is not there is empty. One that is there and
// cannot be read stops the run before anything is asked, written or moved to the Trash: folder.maybe would pass it off
// as empty, and the new text would be written without his stars, his corrections, his wishes or his terms.
async function readOrStop(file) {
  try { return (await desktop.fs.exists(file)) ? await desktop.fs.readFile(file, 'utf8') : ''; }
  catch (e) { throw halt('Το αρχείο ' + file.slice(file.lastIndexOf('/') + 1) + ' δεν διαβάστηκε (' + errText(e) + '). Χωρίς αυτό το νέο κείμενο θα γραφόταν χωρίς όσα έχεις ορίσει ή κρατήσει, γι’ αυτό δεν γράφτηκε, και κανένα αρχείο σου δεν αντικαταστάθηκε. Πάτησε «Συνέχισε» για να δοκιμάσει ξανά.'); }
}
async function noteContext(job) {
  const digest = await desktop.fs.readFile(job.dir + '/digest.md', 'utf8'), parts = digestParts(digest);
  const courseMd = await readOrStop(job.coursePath + '/course.md'), prefs = await readOrStop(state.ws + '/my/preferences.md');
  const learn = await readOrStop(job.coursePath + '/learnings.md'), glossary = await readOrStop(job.coursePath + '/glossary.md');
  // Of «Τι κρατάω»: the stars and corrections that name this lecture, and those that name no lecture at all (a term).
  const about = t => t.includes('lectures/' + job.slug + '/') || new RegExp('Δ\\s?0*' + Number(job.number) + '(?!\\d)').test(t) || !/Δ\s?\d+|lectures\//.test(t);
  const kept = heading => {
    const out = [];
    for (const l of sectionBody(learn, heading).split('\n')) { if (/^- /.test(l)) out.push(l.slice(2).trim()); else if (out.length && l.trim()) out[out.length - 1] += ' ' + l.trim(); }
    return out.filter(about);
  };
  const stars = kept('Με αστέρι');
  // For unreadOf: how far the chat read, and, where its entries are of the older form (no «remarks» line), the slides
  // that the lecture's notes name as not read well. The notes are read only then, and a failed read stops the run.
  const entries = parts.entries.map(e => ({ n: e.n, raw: e.raw, f: entryFields(e.raw) })), chatTo = appFrom(parts.head) - 1;
  let named = null;
  if (entries.some(e => e.n <= chatTo) && !entries.some(e => e.n <= chatTo && e.f.has.remarks) && await desktop.fs.exists(job.dir + '/notes.md').catch(() => false)) named = namedOn(await readOrStop(job.dir + '/notes.md'), 'Δεν διαβάστηκαν καλά');
  return {
    courseTitle: job.courseTitle, number: job.number, title: (firstHeading(parts.head) || '').replace(/^Digest:\s*/, '') || job.title, name: headField(parts.head, 'original-name') || 'source.pdf',
    pages: job.pages, entries: entries, chatTo: chatTo, named: named, style: job.style,
    teaching: sectionBody(courseMd, 'Πώς διδάσκεται αυτό το μάθημα'), wishes: freeWishes(prefs, 'Γενικά').concat(freeWishes(prefs, STYLE_GENERAL), freeWishes(courseMd, STYLE_COURSE)),
    glossary: glossary, stars: stars.map(plain), fixes: kept('Διορθώσεις').map(plain),
    starred: [...new Set(stars.flatMap(t => [...t.matchAll(/lectures\/[^/)]+\/slides\/p0*(\d+)\.png/g)].map(m => Number(m[1]))))],
    slides: new Set(await folder.files(job.dir + '/slides').catch(() => [])), mark: digest.length,
  };
}

// The file a run makes. One that is already there is replaced only when he pressed the button that named it
// (job.replace), and then the old one goes to the Trash first; if it cannot be moved there, nothing is written.
// kept: the new text is also held in the run's draft, so that «Συνέχισε» writes it without asking Claude again (the
// notes and the sheets; the board is asked for anew). What he reads when a step fails says where the old file is now.
async function putFile(job, file, text, kept) {
  const name = file.slice(file.lastIndexOf('/') + 1), anew = 'Πάτησε «Συνέχισε» για να φτιαχτεί ξανά, με ένα ακόμη αίτημα στο Claude.';
  let trashed = false;
  if (await desktop.fs.exists(file)) {
    if (!job.replace) throw halt('Στο μεταξύ υπάρχει ήδη το αρχείο ' + name + ' σε αυτή τη διάλεξη, γι’ αυτό δεν γράφτηκε τίποτα πάνω του. Άνοιξε τη διάλεξη για να το δεις.');
    try { await desktop.shell.trashItem(file); trashed = true; }
    catch (e) { throw halt('Το παλιό αρχείο ' + name + ' δεν μπόρεσε να πάει στον Κάδο (' + errText(e) + '), γι’ αυτό δεν αντικαταστάθηκε. ' + (kept ? 'Το νέο κείμενο δεν χάθηκε: πάτησε «Συνέχισε» για να δοκιμάσει ξανά.' : anew)); }
  }
  try { await desktop.fs.writeFile(file, text, 'utf8'); }
  catch (e) {
    if (!trashed) throw e;
    throw halt('Το παλιό αρχείο ' + name + ' είναι στον Κάδο και το νέο δεν γράφτηκε (' + errText(e) + '). ' + (kept ? 'Το νέο κείμενο δεν χάθηκε: πάτησε «Συνέχισε» για να γραφτεί.' : anew));
  }
}

// Write the notes from the digest, in parts, so that no answer has to hold a whole lecture: the plan of the sections,
// then one request for each section, then what frames them. Each part is kept as soon as it has passed its check.
async function writeNotes(job) {
  const x = await noteContext(job), first = job.kind !== 'remake', most = SECTIONS(job.pages);
  const mark = morfiLine(job.style, job.pinned) + '|' + x.mark;
  let d = draftOf(job.dir, job.target);
  if (!d || d.mark !== mark) d = { dir: job.dir, target: job.target, mark: mark, plan: null, sections: [], closing: null, warn: [] };       // another style, or a digest that changed: from the start
  if (!d.plan) {
    d.plan = readPlan(await askClaude(job, 'το σχέδιο των σημειώσεων', 'Φτιάχνω το σχέδιο των σημειώσεων', planPrompt(x, most)), x, most);
    // The title the slides give replaces only a title the app itself made from the file's name. A further version, and a
    // lecture that was filed in the chat (where the title was chosen, perhaps by him), keep the title they have.
    const byName = t => String(t).replace(/\.pdf$/i, '').replace(/[_\s]+/g, ' ').trim();
    if (!first || (x.title !== byName(x.name) && x.title !== job.slug.replace(/^\d+-/, ''))) d.plan.title = '';
    keepDraft(job, d);
  }
  const n = d.plan.sections.length;
  for (let i = 0; i < n; i += 1) {
    if (d.sections[i]) continue;
    const warn = [];
    let reply;
    try { reply = await askClaude(job, 'η ενότητα ' + (i + 1), 'Γράφω την ενότητα ' + (i + 1) + ' από ' + n + ': ' + d.plan.sections[i].title, sectionPrompt(x, d.plan, i)); }
    catch (e) {
      if (!e || e.code !== 'truncated') throw e;
      // Asked for again as it is, it would be cut again. The section is put into the plan as two halves (the sections are
      // written in order, so nothing after it exists yet) and «Συνέχισε» asks for each half; one slide cannot be halved.
      const s = d.plan.sections[i];
      if (s.slides.length < 2) throw halt('Η απάντηση του Claude για την ενότητα ' + (i + 1) + ' κόπηκε στη μέση, αν και η ενότητα έχει μόνο μία διαφάνεια (σ. ' + s.slides[0] + '): δεν χωρά σε ένα αίτημα από την εφαρμογή. '
        + (job.inChat || 'Συνέχισε αυτή τη διάλεξη στο Claude, με τη φράση της.'), { final: true });
      d.plan.sections.splice(i, 1, ...inParts(s, 2));
      d.sections.length = i;
      keepDraft(job, d);
      job.most = Math.max(job.most, job.asked) + 1;       // the half that is one request more; «Συνέχισε» adds the one that asks again
      throw halt('Η απάντηση του Claude για την ενότητα ' + (i + 1) + ' κόπηκε στη μέση, γιατί η ενότητα είναι μεγάλη, και δεν κρατήθηκε. Πάτησε «Συνέχισε»: θα ζητηθεί σε δύο μικρότερα μέρη, με ένα αίτημα περισσότερο.');
    }
    d.sections[i] = readSection(reply, x, d.plan, i, warn);
    d.warn = d.warn.concat(warn);
    keepDraft(job, d);
  }
  if (!d.closing) {
    let reply;
    try { reply = await askClaude(job, 'το κλείσιμο των σημειώσεων', 'Γράφω το «Με μια ματιά»' + (job.style.questions === 'ναι' ? ' και τις ερωτήσεις αυτοελέγχου' : ''), closingPrompt(x, d.plan, d.sections, first, d.brief)); }
    catch (e) {
      if (!e || e.code !== 'truncated') throw e;
      // Asked for again as it is, it would be cut again, one more request each time. «Συνέχισε» asks for it once in its
      // short form (the limits of short notes); if that is cut too, it cannot be written from here.
      if (d.brief) throw halt('Η απάντηση του Claude για το κλείσιμο των σημειώσεων κόπηκε στη μέση και στη σύντομη μορφή του: δεν χωρά σε ένα αίτημα από την εφαρμογή, γι’ αυτό οι σημειώσεις δεν γράφτηκαν εδώ. '
        + (job.inChat || 'Συνέχισε αυτή τη διάλεξη στο Claude, με τη φράση της.'), { final: true });
      d.brief = true;
      keepDraft(job, d);
      throw halt('Η απάντηση του Claude για το κλείσιμο των σημειώσεων κόπηκε στη μέση και δεν κρατήθηκε. Πάτησε «Συνέχισε»: θα ζητηθεί ξανά σε πιο σύντομη μορφή, με ένα ακόμη αίτημα.');
    }
    d.closing = readClosing(reply, x, first, d.brief);
    if (d.brief && job.style.length !== 'σύντομες' && !d.warn.some(w => /γράφτηκ(?:αν|ε) στη σύντομη μορφή/.test(w))) d.warn = d.warn.concat(['Το «Με μια ματιά»' + (job.style.questions === 'ναι' ? ' και οι ερωτήσεις αυτοελέγχου γράφτηκαν στη σύντομη μορφή τους' : ' γράφτηκε στη σύντομη μορφή του') + ', γιατί στην πλήρη η απάντηση του Claude κόπηκε στη μέση.']);
    keepDraft(job, d);
  }
  const text = notesText(x, d.plan, d.sections, d.closing, job.pinned), broken = checkNotes(text, x, job.pinned);
  if (broken.length) {
    // Each section passed its own check when it was kept. Where the sections also pass this check with nothing of the
    // closing around them, it is the closing that broke the rule: only that is asked for again, with one request, and
    // the plan and the sections stay. Otherwise nothing of the draft can be trusted and all of it is written again.
    const why = 'Οι σημειώσεις γράφτηκαν, αλλά δεν πέρασαν τον έλεγχο (' + broken.slice(0, 2).join('· ') + '), γι’ αυτό δεν αποθηκεύτηκαν. ';
    const alone = { glance: ['—'], stand: [], questions: [], answers: [], terms: [], outline: [] };
    if (!checkNotes(notesText(x, d.plan, d.sections, alone, job.pinned), x, job.pinned).length) { d.closing = null; keepDraft(job, d); throw halt(why + 'Οι ενότητες κρατήθηκαν: πάτησε «Συνέχισε» για να ζητηθεί ξανά μόνο το κλείσιμό τους.'); }
    dropDraft(job, d);
    throw halt(why + 'Πάτησε «Συνέχισε» για να γραφτούν ξανά από την καταγραφή των διαφανειών.');
  }
  job.step = 'Αποθηκεύω τις σημειώσεις'; drawMaking();
  await putFile(job, job.dir + '/' + PART_FILE[job.target], text, true);
  job.warn = job.warn.concat(d.warn);
  // His stars: a starred point of this lecture should stand in the new text with its ★. Whether it does is said, not assumed.
  const lost = x.starred.filter(p => !text.split('\n').some(l => l.includes('★') && l.includes('(slides/' + pageFile(x.pages, p) + ')')));
  if (lost.length) job.warn.push('Ένα σημείο που έχεις με αστέρι (' + slidesSay(lost) + ') δεν βρέθηκε με το αστέρι του στο νέο κείμενο· δες το.');
  job.unread = unreadOf(x);
  if (bytes(d.sections.join('\n\n')) > ROOM.closing) job.warn.push('Οι ενότητες δεν χώρεσαν ολόκληρες στο αίτημα που γράφει το κλείσιμο: όσα γράφτηκαν εκεί (' + ['το «Με μια ματιά»'].concat(job.style.questions === 'ναι' ? ['οι ερωτήσεις αυτοελέγχου'] : [], first ? ['οι όροι του γλωσσαρίου', 'το περίγραμμα'] : []).join(', ') + ') βγήκαν από τις πρώτες γραμμές κάθε ενότητας. Οι ίδιες οι ενότητες είναι ολόκληρες.');
  if (first) await updateCourse(job, x, d);
  dropDraft(job, d);
}

// After the first notes of a lecture, as the skill does: its new terms into the glossary, its section into the outline,
// its row in course.md, and the title the slides give it. A course file that cannot be changed safely is left as it is
// and he is told; the notes are there either way.
async function updateCourse(job, x, d) {
  const fs = desktop.fs, title = (d.plan.title || x.title).replace(/[|\[\]]/g, ' ').replace(/\s+/g, ' ').trim();
  const said = (what, e) => courseWarn(job, e, what);
  try {
    const file = job.coursePath + '/glossary.md';
    if (!(await fs.exists(file))) await fs.writeFile(file, '# Γλωσσάρι: ' + job.courseTitle + '\n\n| Ελληνικά | Λατινικά / Αγγλικά | Σημείωση | Πηγή |\n|----------|--------------------|----------|------|\n', 'utf8');
    let added = [];
    await amend(file, md => { const r = glossaryAdd(md, d.closing.terms); added = r.added; return r.md; }, l => added.includes(l) || !l.trim() || /^\|\s*Ελληνικά\s*\|/.test(l) || /^\|[\s|-]+$/.test(l.trim()));
    job.guessed = added.filter(l => l.includes('απόδοση του AI')).length;
  } catch (e) { said('Το γλωσσάρι', e); }
  try {
    const file = job.coursePath + '/outline.md';
    if (!(await fs.exists(file))) await fs.writeFile(file, '# Περίγραμμα: ' + job.courseTitle + '\n\nΌλο το μάθημα σε μία σελίδα. Κάθε διάλεξη προστίθεται εδώ μόλις γίνουν οι σημειώσεις της.\n', 'utf8');
    const strict = await numberShared(job);
    const before = await fs.readFile(file, 'utf8'), after = outlineSet(before, job.number, job.slug, title, d.closing.outline, strict);
    if (outlineRest(before, job.number, job.slug, strict) !== outlineRest(after, job.number, job.slug, strict)) throw halt('η αλλαγή θα άγγιζε και άλλες διαλέξεις.');
    await fs.writeFile(file, after, 'utf8');
  } catch (e) { said('Το περίγραμμα του μαθήματος', e); }
  try {
    const file = job.dir + '/digest.md', md = await fs.readFile(file, 'utf8');
    if (title && /^# /.test(md) && md.split('\n')[0].replace(/\r$/, '') !== '# Digest: ' + title) await fs.writeFile(file, md.replace(/^# .*$/m, () => '# Digest: ' + title), 'utf8');
  } catch (e) { /* the lecture keeps the title it was filed under */ }
  try {
    await courseRow(job, { title: '[' + title + '](lectures/' + job.slug + '/notes.md)', pages: String(job.pages), status: 'σημειώσεις έτοιμες' }, md => {
      // He chose the kind of notes on the screen this run started from: the course counts as asked (docs/formats.md, "Asked
      // once per course"). Not when what he chose holds for this lecture only (job.pinned): then no line of his was saved
      // for the course, and marking it as asked would spend the one question of the chat with his answer dropped.
      let out = job.pinned || /^notes-style-asked:/m.test(md) ? md : md.replace(/^(created:[^\r\n]*)(\r?)$/m, '$1$2\nnotes-style-asked: ' + today() + '$2');
      if (d.plan.lecturer) out = out.replace(/^(- Διδάσκων\/ουσα:)[ \t]*(?:—|…|\.\.\.)?[ \t]*(\r?)$/m, '$1 ' + d.plan.lecturer.replace(/\$/g, '') + '$2');
      return out;
    });
  } catch (e) { said('Η γραμμή της διάλεξης στο αρχείο του μαθήματος', e); }
}

async function writeBoard(job) {
  const x = await noteContext(job);
  const text = boardText(await askClaude(job, 'ο πίνακας της διάλεξης', 'Φτιάχνω τον πίνακα της διάλεξης', boardPrompt(x)), x);
  job.step = 'Αποθηκεύω τον πίνακα'; drawMaking();
  await putFile(job, job.dir + '/board.md', text);
}

async function runMake(job) {
  if (making && making !== job && making.state === 'running') return;       // one at a time
  making = job;
  Object.assign(job, { state: 'running', said: '', stopping: false, again: true, ctl: new AbortController(), step: job.step || 'Ξεκινά' });
  drawMaking();
  try {
    try { const lim = await state.sample.limits(); job.size = lim && lim.images ? Math.min(BATCH, lim.images.maxCount) : 0; } catch (e) { job.size = 0; }
    if (job.kind === 'new' && !job.filed) {
      await fileLecture(job);
      await libraryMoved();
      if (state.make && state.make.id === job.id) await show(job.course, 'lectures', job.slug, null);        // from the screen it was started on to the lecture's own page
    }
    if (job.kind === 'sheet') await writeCourseSheet(job);
    else {
      if (job.kind !== 'remake') { await slidesReady(job); await readSlides(job); await lookAgain(job); }
      if (job.target === 'board') await writeBoard(job); else if (job.target === 'revision') await writeRevision(job); else await writeNotes(job);
    }
    job.state = 'done'; job.step = '';
  } catch (e) {
    job.state = 'stopped'; job.said = makeSaid(e, job);
  }
  job.ctl = null; job.child = null; job.writing = false;
  drawMaking();
  await libraryMoved();
  if (state.make && state.make.id === job.id) await render();        // it stopped before the file was filed: the screen it started from is offered again
}
// «Σταμάτα»: the request in flight is cancelled and a running page tool is ended. What is on disk stays.
function stopMaking() {
  const job = making;
  if (!job || job.state !== 'running' || job.stopping) return;
  job.stopping = true; job.step = 'Σταματά';
  if (job.ctl) job.ctl.abort();
  if (job.child) { try { Promise.resolve(job.child.kill()).catch(() => {}); } catch (e) { /* already over */ } }
  drawMaking();
}

// The run changed what is on disk: the library is read again. A page he is reading is never rebuilt for this; it only
// gets the new library under it, so that the lists he goes to next are right.
async function libraryMoved() {
  if (state.mode !== 'folder' || !state.lib || el('ws-path') || reloading) return;
  let lib;
  try { lib = await folder.library(); } catch (e) { return; }
  if (reloading || JSON.stringify(lib) === JSON.stringify(state.lib)) return;
  const still = settled(), top = el('read').scrollTop;
  state.lib = lib; findIndex = null;
  if (still) { renderNav(); return; }
  dropImages();
  if (state.course && !course()) { state.course = null; state.item = null; }
  await render();
  el('read').scrollTop = top;
}

// The sentence for Claude that does what the run was doing, for when it cannot be done here.
const VERSION_SAYS = { 'σύντομες': 'σύντομη', 'κανονικές': 'κανονική', 'αναλυτικές': 'αναλυτική' };
// «τη» or «την» before a word: the article keeps its ν before a vowel and before κ, π, τ, ξ, ψ, μπ, ντ, γκ, τσ, τζ
// («την κανονική», «την αναλυτική», «τη σύντομη»). For every label that puts the article before a word it does not fix.
const THN = word => (/^(?:[αεηιουωάέήίόύώϊϋΐΰκπτξψ]|μπ|ντ|γκ)/i.test(String(word).trim()) ? 'την ' : 'τη ') + word;
function jobPhrase(job) {
  const c = { title: job.courseTitle };
  if (job.kind === 'sheet') return 'Φτιάξε φύλλο επανάληψης για όλο το μάθημα' + inCourse(c).replace(' στο μάθημα', '') + '.';
  if (job.target === 'revision') return 'Φτιάξε φύλλο επανάληψης για τη διάλεξη ' + job.number + inCourse(c) + '.';
  if (!job.filed) return SAY.notes(job.file, c);
  if (job.kind !== 'remake') return SAY.resume(job, c);
  if (job.target === 'board') return 'Φτιάξε τον πίνακα της διάλεξης ' + job.number + inCourse(c) + '.';
  return job.target === 'notes' ? 'Ξαναφτιάξε τις σημειώσεις της διάλεξης ' + job.number + inCourse(c) + ': ' + job.style.length + '.'
    : 'Θέλω και μια ' + VERSION_SAYS[job.style.length] + ' εκδοχή των σημειώσεων της διάλεξης ' + job.number + inCourse(c) + '.';
}
const jobName = job => job.label || (job.filed ? 'Διάλεξη ' + job.number : '«' + job.file + '»');
const jobMakes = job => job.target === 'board' ? 'ο πίνακας της διάλεξης' : job.target === 'revision' ? 'το φύλλο επανάληψης' : job.target === 'revision-course' ? 'το φύλλο επανάληψης του μαθήματος' : job.target === 'notes' ? 'οι σημειώσεις' : 'οι ' + job.style.length + ' σημειώσεις';
// How a finished run says so and what its button is called, by the gender of what it made.
const JOB_DONE = { board: [' είναι έτοιμος.', 'Άνοιξέ τον'], revision: [' είναι έτοιμο.', 'Άνοιξέ το'], 'revision-course': [' είναι έτοιμο.', 'Άνοιξέ το'] };

// «Συνέχισε» asks once more for the step that stopped, so each one may add a request to the «το πολύ» that the start
// screen gave (the line then counts «από το πολύ» one more). The start screen says so, beside its count.
const AGAIN_COSTS = ' Όταν συνεχίζεις, το βήμα που έμεινε στη μέση ζητείται ξανά: ένα αίτημα πέρα από τα παραπάνω, κάθε φορά.';
// The line on top of every screen that says what the run is doing, with «Σταμάτα»; why it stopped, with «Συνέχισε»; or
// that it is done. It stays until he closes it. Nothing else on the page is redrawn for it.
function drawMaking() {
  const bar = el('make-bar'), job = making;
  bar.textContent = ''; bar.hidden = !job;
  bar.classList.toggle('halt', !!job && job.state === 'stopped');
  binRedraw();                  // «Διαγραφή» is offered only while no run is going (more.js)
  if (!job) return;
  const button = (text, fn, kind) => node('button', { class: (kind || 'quiet') + ' small', type: 'button', text: text, on: { click: fn } });
  const close = () => button('Κλείσιμο', () => { making = null; drawMaking(); });
  if (job.state === 'running') {
    bar.append(node('span', { text: jobName(job) + ': ' + job.step + '…' + (job.asked && !job.stopping ? ' Αίτημα ' + job.asked + ' από το πολύ ' + Math.max(job.most, job.asked) + (job.writing ? ' · το Claude γράφει' : '') + '.' : '') }));
    if (!job.stopping) bar.append(button('Σταμάτα', stopMaking));
    return;
  }
  if (job.state === 'stopped') {
    const said = node('span', { class: 'note' });
    bar.append(node('span', { text: jobName(job) + ': ' + job.said }));
    if (job.again) bar.append(button('Συνέχισε', () => { job.most = Math.max(job.most, job.asked) + 1; runMake(job); }, 'primary'));       // the step that stopped is asked for once more
    if (!job.noChat) bar.append(button('Αντιγραφή της φράσης για το Claude', () => {
      // Started inside the press itself: copying is allowed only from one.
      let going; try { going = navigator.clipboard.writeText(jobPhrase(job)); } catch (e) { going = Promise.reject(e); }
      going.then(() => { said.textContent = 'Αντιγράφηκε. Επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης.'; }, () => { said.textContent = 'Δεν αντιγράφηκε: ' + jobPhrase(job); });
    }));
    bar.append(close(), said);
    return;
  }
  const done = JOB_DONE[job.target] || [' είναι έτοιμες.', 'Άνοιξέ τες'];
  const lines = [capital(jobMakes(job)) + done[0]];
  if (job.kind === 'new') lines.push('Το αρχείο μπήκε ως διάλεξη ' + job.number + '.');
  if (job.unread && job.unread.length) lines.push('Δεν διαβάστηκαν καλά: ' + slidesSay(job.unread) + (job.target === 'revision' ? '· είναι γραμμένες στο τέλος του.' : '· είναι γραμμένες στην κορυφή.'));
  if (job.guessed) lines.push(count(job.guessed, 'όρος του γλωσσαρίου είναι', 'όροι του γλωσσαρίου είναι') + ' απόδοση του AI· έλεγξέ ' + (job.guessed === 1 ? 'τον' : 'τους') + '.');
  bar.append(node('span', { text: jobName(job) + ': ' + lines.concat(job.warn).join(' ') }),
    button(done[1], () => { making = null; drawMaking(); if (job.kind === 'sheet') show(job.course, 'revision'); else show(job.course, 'lectures', job.slug, job.target === 'notes' ? null : job.target); }, 'primary'), close());
}

// ----- The screen a run is started from: what will be made, in what kind of notes, and what it will take -----
// state.make: { id, kind: 'new' (a PDF that waits in my/inbox) | 'resume' (a lecture without notes) | 'remake' (one more
// version, or the board, from the digest), file, course, lecture, from: the screen he came from }.
function openMake(o) {
  savePlace(); closeSlide();
  state.make = Object.assign({ id: (makeSeq += 1), from: [state.course, state.tab, state.item, state.part] }, o);
  state.style = null; state.screen = null;
  el('app').classList.remove('open'); el('menu').setAttribute('aria-expanded', 'false');
  const drawn = render();
  el('read').scrollTop = 0;
  return drawn;
}
// A button that opens that screen. Shown only where Claude can be asked from (body.can-make).
const makeButton = (label, o, kind) => node('button', { class: (kind || 'quiet') + ' makehere', type: 'button', text: label, on: { click: () => openMake(o) } });
// «Ξαναφτιάξε τις σημειώσεις», beside «Φτιάξε άλλη εκδοχή»: the same screen, opened with the notes he is reading already
// chosen (notes.md, or the version whose page of the lecture is shown; from the board or the sheet, notes.md). Nothing is
// asked or written by this press: the screen says how many requests it takes, and its own button starts the run.
const remakeButton = (c, l) => node('button', { class: 'quiet small makehere', type: 'button', id: 'remake-notes', text: 'Ξαναφτιάξε τις σημειώσεις',
  on: { click: () => openMake({ kind: 'remake', course: c.slug, lecture: l.slug, again: state.part && VERSIONS.some(v => v[0] === state.part) ? state.part : 'notes' }) } });

// What the screen needs to know before anything is asked: how many pages, how far the reading got, what is there already.
async function makeFacts(m, l) {
  const f = { pages: 0, read: 0, complete: false, inApp: false, looks: 0, looked: 0, layer: 'unknown', size: 0, name: m.file || 'source.pdf', notes: null, names: [], courseMd: {}, prefs: '' };
  try { const lim = await state.sample.limits(); f.size = lim && lim.images ? Math.min(BATCH, lim.images.maxCount) : 0; } catch (e) { f.size = 0; }
  f.prefs = (await folder.maybe(state.ws + '/my/preferences.md')) || '';
  for (const c of state.lib.courses) f.courseMd[c.slug] = (await folder.maybe(c.path + '/course.md')) || '';
  const info = async pdf => { const r = await pageTool(null, 'info', { pdf: pdf }); f.pages = Number(r.pages) || 0; f.layer = ['good', 'broken', 'none'].includes(r.textLayer) ? r.textLayer : 'unknown'; };
  if (m.kind === 'new') { await info(state.ws + '/my/inbox/' + m.file); if (!f.pages) throw new Error('the PDF has no pages'); return f; }
  f.names = await folder.files(l.path).catch(() => []);
  f.notes = await folder.maybe(l.path + '/notes.md');
  const digest = await folder.maybe(l.path + '/digest.md');
  if (digest !== null) {
    const parts = digestParts(digest), fields = parts.entries.map(e => entryFields(e.raw));
    f.pages = Number(headField(parts.head, 'pages')) || 0;
    f.complete = headField(parts.head, 'status') === 'complete';
    f.read = f.complete ? f.pages : readThrough(parts.entries);
    f.inApp = headField(parts.head, 'read-in') === 'app';
    f.layer = headField(parts.head, 'text-layer') || 'unknown';
    f.name = headField(parts.head, 'original-name') || f.name;
    f.looked = fields.filter(k => String(k.remarks || '').includes(LOOKED)).length;
    f.looks = fields.filter((k, i) => parts.entries[i].n >= appFrom(parts.head) && !none(k.problems) && !String(k.remarks || '').includes(LOOKED)).length;
  }
  if (!f.pages && f.names.includes('source.pdf')) await info(l.path + '/source.pdf');
  if (!f.pages) f.pages = (await folder.files(l.path + '/slides').catch(() => [])).filter(n => /^p\d+\.png$/.test(n)).length;
  if (!f.pages) throw new Error('the lecture has no PDF and no slide images');
  return f;
}

// What a page of a lecture is called on the screen that replaces it: in his words, never by its file name. PART_HAS: what
// the lecture «έχει ήδη»; PART_OF: what the button's «Αντικατάσταση» is of (the button still names what it replaces).
const PART_HAS = t => t === 'notes' ? 'σημειώσεις' : t === 'board' ? 'πίνακα διάλεξης' : t === 'revision' ? 'φύλλο επανάληψης' : VERSIONS.find(v => v[0] === t)[1] + ' σημειώσεις';
const PART_OF = t => t === 'notes' ? 'των σημειώσεων' : t === 'board' ? 'του πίνακα της διάλεξης' : t === 'revision' ? 'του φύλλου επανάληψης' : 'των ' + { syntomes: 'σύντομων', kanonikes: 'κανονικών', analytikes: 'αναλυτικών' }[t] + ' σημειώσεων';
async function renderMake(view) {
  const m = state.make, lib = state.lib;
  if (state.mode !== 'folder' || !state.sample) { state.make = null; return render(); }
  // The other things that are done here have a screen of their own: the sheet of a whole course, a new course, a film.
  if (m.kind === 'sheet') return renderSheet(view);
  if (m.kind === 'course') return renderNewCourse(view);
  if (m.kind === 'film') return renderFilm(view);
  const c0 = m.course ? lib.courses.find(k => k.slug === m.course) : null, l = c0 && m.lecture ? (c0.lectures || []).find(k => k.slug === m.lecture) : null;
  if (m.kind !== 'new' && !l) { state.make = null; return render(); }
  const sheet = m.kind === 'remake' && m.what === 'revision';        // «Φύλλο επανάληψης» of this lecture: the same screen, with nothing to choose
  const back = () => show(m.from[0], m.from[1], m.from[2], m.from[3]);
  el('crumb').textContent = (c0 ? c0.title + ' › ' : '') + 'Σημειώσεις εδώ';
  el('bar-slot').append(node('button', { class: 'tab', type: 'button', text: '‹ Πίσω', on: { click: back } }));
  view.append(node('h1', { text: m.kind === 'new' ? 'Νέα διάλεξη: σημειώσεις εδώ' : m.kind === 'resume' ? 'Σημειώσεις αυτής της διάλεξης, εδώ' : sheet ? 'Φύλλο επανάληψης αυτής της διάλεξης' : 'Άλλη εκδοχή αυτής της διάλεξης' }),
    node('p', { class: 'sub', text: m.kind === 'new' ? 'Αρχείο «' + m.file + '»' : c0.title + ' · Διάλεξη ' + l.number + ' · ' + l.title }));
  const page = node('div'); view.append(page);
  const line = t => node('p', { text: t });
  // A folder with no course where «ξεκίνα» has not been run: there is no course to file the lecture in and none can be
  // made here yet. That is said at once, instead of a form with nothing to choose and a button that cannot be pressed.
  if (m.kind === 'new' && !lib.courses.length && !(await isSetUp())) {
    if (!page.isConnected) return;
    page.append(node('div', { class: 'box', id: 'start-first' }, [line(NOT_SET), line('Το αρχείο «' + m.file + '» περιμένει εδώ στο μεταξύ: μόλις υπάρχει το μάθημά του, φτιάχνεις τις σημειώσεις του.')]));
    return;
  }
  if (making && making.state === 'running' && making.id === m.id) {       // it has started from here and the lecture is not filed yet
    page.append(node('div', { class: 'box' }, [line('Ξεκίνησε. Τι γίνεται κάθε στιγμή το γράφει η γραμμή στο επάνω μέρος, όπου είναι και το «Σταμάτα». Μόλις το αρχείο μπει στο μάθημά του, θα βρεθείς στη σελίδα της διάλεξης.')]));
    return;
  }
  page.append(node('p', { class: 'empty', text: 'Κοιτάζω το αρχείο…' }));
  const say = c => m.kind === 'new' ? SAY.notes(m.file, c) : SAY.resume(l, c0);
  let f = null, why = null;
  try { f = await makeFacts(m, l); } catch (e) { why = e; }
  if (!page.isConnected) return;                     // he has moved on: this drawing lands nowhere
  page.textContent = '';
  if (!f) {         // the page tool does not work here: one line, and the way through the chat
    if (PDF_SHUT(errText(why))) { page.append(node('div', { class: 'box' }, [line(PDF_SHUT(errText(why)) + ' Τίποτα δεν άλλαξε στα αρχεία σου.')])); return; }
    page.append(node('div', { class: 'box' }, [line(TOOL_FAILED(errText(why)) + ' Γι’ αυτό οι σημειώσεις αυτής της διάλεξης δεν φτιάχνονται εδώ· τίποτα δεν άλλαξε στα αρχεία σου. Φτιάξε τες στο Claude: αντίγραψε τη φράση και επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης.'), phrase(say(c0)).box]));
    return;
  }
  const own = m.kind === 'remake' ? noteLength(f.notes) : null;       // the length notes.md is written in
  // m.again («Ξαναφτιάξε τις σημειώσεις»): the choice of «Τι να φτιάξω» that writes the notes he was reading again. A version
  // that is no longer there, or that has the length of notes.md (a leftover, never offered), is his notes.
  const again = () => { const v = VERSIONS.find(k => k[0] === m.again); return v && v[1] !== own && f.names.includes(PART_FILE[v[0]]) ? v[1] : 'notes'; };
  const pick = { course: c0 || (lib.courses.length === 1 ? lib.courses[0] : null), what: sheet ? 'revision' : m.kind === 'remake' && m.again ? again() : null, style: null };
  let held = null;
  const settle = () => {            // the style that holds for the course picked, and for this lecture when its notes say «μόνο σε αυτή τη διάλεξη»
    held = styleHeld(pick.course ? f.courseMd[pick.course.slug] : '', f.prefs);
    const pin = readMorfi(f.notes || '');
    pick.style = Object.assign({}, held, pin.pinned ? pin.style : {});
    // Notes whose writing stopped half-way were being written in the kind he chose then. A kind chosen for one lecture
    // is recorded nowhere but in that draft: the screen starts from it, so that the button goes on with the parts that
    // are written instead of asking for all of them again, in the course's kind.
    const was = draftKind(target());
    if (was) Object.assign(pick.style, readMorfi(was).style);
  };
  const target = () => m.kind !== 'remake' || pick.what === 'notes' ? 'notes' : pick.what === 'board' || pick.what === 'revision' ? pick.what : !pick.what ? null : VERSIONS.find(v => v[1] === pick.what)[0];
  // The «Μορφή:» line of the draft that waits for this lecture and target, if there is one (a sheet's draft has none).
  const draftKind = t => { const d = l && t ? draftOf(l.path, t) : null, kind = d ? String(d.mark || '').split('|')[0] : ''; return /^Μορφή:/.test(kind) ? kind : ''; };
  settle();
  if (STYLE[0].values.includes(pick.what)) pick.style.length = pick.what;       // as when that choice is pressed
  const yes = v => v === 'ναι' ? 'Ναι' : v === 'όχι' ? 'Όχι' : capital(v);
  const form = node('div'), sum = node('div', { class: 'box' });
  const start = node('button', { class: 'primary', type: 'button', id: 'make-start' });
  const group = (label, options, on, press) => {
    const row = node('div', { class: 'chips', role: 'group', 'aria-label': label }, [node('span', { class: 'note', text: label + ':' })]);
    for (const [value, text] of options) row.append(node('button', { class: 'tab small', type: 'button', 'aria-pressed': String(on === value), text: text, on: { click: () => { press(value); paint(); } } }));
    return row;
  };
  // How many requests, at most, and of what kind.
  const budget = t => {
    const reads = m.kind === 'remake' || f.complete ? 0 : f.size ? Math.ceil((f.pages - f.read) / f.size) : 0;
    const looks = m.kind === 'remake' || f.size < 2 ? 0 : f.complete ? (f.inApp ? Math.min(f.looks, LOOK_MOST - f.looked) : 0) : Math.max(0, Math.min(LOOK_MOST - f.looked, f.pages));
    const writes = t === 'board' || t === 'revision' ? 1 : SECTIONS(f.pages) + 2;
    return { reads: reads, looks: looks, writes: writes, all: reads + looks + writes };
  };
  const paint = () => {
    form.textContent = ''; sum.textContent = '';
    const t = target(), b = budget(t), busy = making && making.state === 'running', there = t && m.kind === 'remake' && f.names.includes(PART_FILE[t]);
    const reading = m.kind !== 'remake' && !f.complete;
    // A lecture of a course he has not made yet: the course is made first, and this screen comes back with it picked.
    if (m.kind === 'new') form.append(node('div', { class: 'choice' }, [group('Μάθημα', lib.courses.map(c => [c.slug, c.title]), pick.course ? pick.course.slug : null, v => { pick.course = lib.courses.find(c => c.slug === v); settle(); }),
      node('div', { class: 'row' }, [node('button', { class: 'quiet small', type: 'button', id: 'make-course', text: 'Νέο μάθημα', on: { click: () => openMake({ kind: 'course', then: { kind: 'new', file: m.file }, from: m.from }) } })])]));
    if (sheet) form.append(node('div', { class: 'choice' }, [node('p', { text: 'Μία σελίδα για την παραμονή της εξέτασης: ο σκελετός της διάλεξης, οι πίνακες, και οι αριθμοί, τα κριτήρια και οι ταξινομήσεις που πρέπει να ξέρεις απέξω. Μόνο όσα γράφουν οι διαφάνειες: χωρίς επεξηγήσεις του AI και χωρίς ερωτήσεις.' }),
      node('p', { class: 'note', text: 'Γράφεται από τις σημειώσεις σου και από την καταγραφή των διαφανειών που υπάρχει ήδη· οι διαφάνειες δεν διαβάζονται ξανά.' + (pick.style.tables === 'ναι' ? '' : ' Επειδή έχεις ζητήσει σημειώσεις χωρίς πίνακες, οι συγκρίσεις γράφονται ως γραμμές.') })]));
    if (m.kind === 'remake' && !sheet) form.append(node('div', { class: 'choice' }, [group('Τι να φτιάξω', STYLE[0].values.filter(v => v !== own).map(v => [v, 'Και μια ' + VERSION_SAYS[v] + ' εκδοχή']).concat([['board', 'Πίνακας διάλεξης'], ['notes', 'Ξανά οι σημειώσεις μου']]), pick.what, v => { pick.what = v; settle(); if (STYLE[0].values.includes(v)) pick.style.length = v; }),
      node('p', { class: 'note', text: 'Γράφεται από την καταγραφή των διαφανειών που υπάρχει ήδη· οι διαφάνειες δεν διαβάζονται ξανά. Οι σημειώσεις σου είναι τώρα ' + own + '.' }),
      // What the board is, said where it is chosen: the word is also the word for a table, which is one of the choices of the notes.
      node('p', { class: 'note', id: 'make-board-says', text: 'Ο «Πίνακας διάλεξης» είναι μία σελίδα που δείχνει πώς συνδέονται τα θέματα της διάλεξης: ένα διάγραμμα και, κάτω του, έως δώδεκα βασικά σημεία, μόνο με όσα γράφουν οι διαφάνειες. Δεν είναι οι πίνακες με στήλες που μπαίνουν μέσα στις σημειώσεις.' })]));
    if (t !== 'board' && t !== 'revision' && (m.kind !== 'remake' || t)) {
      const rows = STYLE.filter(ch => t === 'notes' || ch.name !== 'length').map(ch => group(ch.title, ch.values.map(v => [v, yes(v)]), pick.style[ch.name], v => { pick.style[ch.name] = v; }));
      const apart = t === 'notes' && STYLE.some(ch => pick.style[ch.name] !== held[ch.name]);
      form.append(node('div', { class: 'choice' }, [node('h2', { text: 'Τι είδους σημειώσεις' })].concat(rows, [node('p', { class: 'note', text: apart
        ? 'Διαφέρει από ό,τι έχεις αποθηκεύσει για το μάθημα, άρα θα ισχύσει μόνο σε αυτή τη διάλεξη. Για να αλλάξει παντού, πήγαινε στο «Πώς θέλω τις σημειώσεις μου».'
        : 'Όπως τις έχεις ζητήσει για αυτό το μάθημα. Ό,τι αλλάξεις εδώ ισχύει μόνο σε αυτή ' + (t === 'notes' ? 'τη διάλεξη.' : 'την εκδοχή.') })])));
    }
    // What will happen, before anything is asked.
    sum.append(node('h2', { text: 'Τι θα γίνει' }));
    if (m.kind === 'new') sum.append(line(pick.course ? 'Το αρχείο θα μπει στο μάθημα «' + pick.course.title + '» ως νέα διάλεξη, με τον επόμενο ελεύθερο αριθμό, και θα φύγει από τα αρχεία που περιμένουν. ' + count(f.pages, 'διαφάνεια', 'διαφάνειες') + '.' : 'Διάλεξε πρώτα το μάθημα.'));
    if (m.kind === 'resume') sum.append(line(f.complete ? 'Οι ' + f.pages + ' διαφάνειες έχουν διαβαστεί· μένει να γραφτούν οι σημειώσεις.' : f.read ? 'Η ανάγνωση συνεχίζει από τη διαφάνεια ' + (f.read + 1) + ' (από ' + f.pages + ').' : 'Θα διαβαστούν οι ' + f.pages + ' διαφάνειες και θα γραφτούν οι σημειώσεις.'));
    if (m.kind === 'remake' && t) sum.append(line(there ? 'Αυτή η διάλεξη έχει ήδη ' + PART_HAS(t) + '. Όταν το νέο κείμενο είναι έτοιμο, το παλιό αρχείο πάει στον Κάδο του υπολογιστή (και ό,τι είχες αλλάξει μέσα του με το χέρι) και στη θέση του γράφεται το νέο.'
      : t === 'board' ? 'Θα γραφτεί ένα νέο αρχείο: ο πίνακας της διάλεξης. Οι σημειώσεις σου μένουν όπως είναι.' : t === 'revision' ? 'Θα γραφτεί ένα νέο αρχείο: το φύλλο επανάληψης της διάλεξης. Οι σημειώσεις σου μένουν όπως είναι.' : 'Θα γραφτεί ένα νέο αρχείο δίπλα στις σημειώσεις σου: η ' + VERSION_SAYS[pick.what] + ' εκδοχή τους. Οι σημειώσεις σου μένουν όπως είναι.'));
    if (t) {
      const kinds = [];
      if (b.reads) kinds.push(b.reads + ' για να διαβαστούν οι διαφάνειες (' + f.size + ' σε κάθε αίτημα)');
      if (b.looks) kinds.push((f.complete ? b.looks : 'έως ' + b.looks) + ' για μια δεύτερη, μεγεθυσμένη ματιά σε όσες δεν διαβάστηκαν καλά');
      kinds.push(t === 'board' ? '1 για τον πίνακα' : t === 'revision' ? '1 για το φύλλο επανάληψης (αν η απάντηση κοπεί στη μέση, το «Συνέχισε» το ζητά σε τρία μικρότερα μέρη)' : 'έως ' + b.writes + ' για να γραφτούν οι σημειώσεις (ένα για το σχέδιο, ένα για κάθε ενότητα, ένα για το κλείσιμο)');
      sum.append(line('Αιτήματα στο Claude, από το πλάνο σου: το πολύ ' + b.all + '. ' + capital(kinds.join(', ')) + '.'));
      sum.append(line('Χρόνος: περίπου ' + (b.all < 3 ? 'ένα με τρία λεπτά' : Math.ceil(b.all * 0.7) + ' έως ' + Math.ceil(b.all * 1.5) + ' λεπτά') + ', ανάλογα με το πόσο γρήγορα απαντά το Claude. Το παράθυρο της εφαρμογής πρέπει να μείνει ανοιχτό ως το τέλος· στο μεταξύ διαβάζεις εδώ μέσα ό,τι άλλο θέλεις.'));
      sum.append(line('Σταματάς όποτε θέλεις με το «Σταμάτα» και συνεχίζεις αργότερα: ' + (reading ? 'ό,τι έχει διαβαστεί μένει αποθηκευμένο.' : 'ό,τι έχει γραφτεί δεν ζητείται ξανά.') + AGAIN_COSTS));
      if (m.kind !== 'remake') sum.append(line('Γράφονται ο φάκελος της διάλεξης και, στο μάθημα, η γραμμή της στον κατάλογο των διαλέξεων, οι νέοι όροι της στο γλωσσάρι και η ενότητά της στο περίγραμμα. Τίποτα άλλο δικό σου δεν αλλάζει.'));
      if (reading) sum.append(line('Η εφαρμογή διαβάζει τις διαφάνειες με λιγότερη μεγέθυνση από όση έχει το Claude στη συνομιλία. Όσες δεν διαβαστούν καλά θα τις βρεις γραμμένες στην κορυφή των σημειώσεων.'));
      // Said only while it is true: with another kind of notes chosen than the one the draft was written in, every part is asked for again.
      const was = draftKind(t);
      if (draftOf(l ? l.path : '', t) && (!was || was === morfiLine(pick.style, t === 'notes' && STYLE.some(ch => pick.style[ch.name] !== held[ch.name])))) sum.append(line('Το γράψιμο είχε μείνει στη μέση: όσα μέρη γράφτηκαν δεν ζητούνται ξανά, αν δεν αλλάξεις το είδος των σημειώσεων.'));
    }
    // Where the slides cannot be sent as pictures, or only a few at a time, the chat is the better way: say so, with its sentence.
    let blocked = false;
    if (m.kind !== 'remake' && f.pages > MAKE_PAGES) { blocked = true; sum.append(line((m.kind === 'new' ? 'Το αρχείο έχει ' + f.pages + ' σελίδες: είναι πολύ μεγάλο για να φτιαχτούν οι σημειώσεις του εδώ' : 'Η διάλεξη έχει ' + f.pages + ' διαφάνειες: είναι πολύ μεγάλη για να φτιαχτούν οι σημειώσεις της εδώ') + ' (η εφαρμογή φτάνει έως τις ' + MAKE_PAGES + ' διαφάνειες). Τίποτα δεν ζητήθηκε από το Claude και τίποτα δεν άλλαξε στα αρχεία σου. ' + (m.kind === 'new' ? 'Φτιάξε το' : 'Φτιάξε τη') + ' στο Claude:'), phrase(say(pick.course)).box); }
    else if (reading && !f.size) { blocked = true; sum.append(line('Από αυτό το παράθυρο δεν στέλνονται εικόνες στο Claude, άρα οι διαφάνειες δεν διαβάζονται εδώ. Φτιάξε αυτή τη διάλεξη στο Claude:'), phrase(say(pick.course)).box); }
    else if (reading && f.size < 4) sum.append(line('Από αυτό το παράθυρο στέλνονται μόνο ' + f.size + ' εικόνες σε κάθε αίτημα, γι’ αυτό το διάβασμα θέλει ' + b.reads + ' αιτήματα αντί για ' + Math.ceil((f.pages - f.read) / BATCH) + '. Για αυτή τη διάλεξη συμφέρει το Claude:'), phrase(say(pick.course)).box);
    if (busy) sum.append(line('Αυτή τη στιγμή φτιάχνεται κάτι άλλο (' + jobName(making) + '). Περίμενε να τελειώσει, ή σταμάτησέ το από τη γραμμή στο επάνω μέρος.'));
    start.textContent = there ? 'Αντικατάσταση ' + PART_OF(t) : m.kind === 'remake' ? (t === 'board' ? 'Φτιάξε τον πίνακα της διάλεξης' : t === 'revision' ? 'Φτιάξε το φύλλο επανάληψης' : t ? 'Φτιάξε ' + THN(VERSION_SAYS[pick.what]) + ' εκδοχή' : 'Διάλεξε τι να φτιάξω') : f.read && !f.complete ? 'Συνέχισε' : 'Ξεκίνα';
    start.disabled = !t || !pick.course || blocked || !!busy;
  };
  start.addEventListener('click', () => {
    const t = target(), c = pick.course;
    if (!t || !c || (making && making.state === 'running')) return;
    const job = { id: m.id, kind: m.kind, course: c.slug, courseTitle: c.title, coursePath: c.path, target: t, style: Object.assign({}, pick.style), warn: [], asked: 0, most: budget(t).all,
      pinned: t === 'notes' && STYLE.some(ch => pick.style[ch.name] !== held[ch.name]), replace: m.kind === 'remake' && f.names.includes(PART_FILE[t]), pages: f.pages, layer: f.layer, name: f.name, batch: BATCH };
    m.course = c.slug;          // if the run stops before the file is filed, this screen comes back with the course he picked
    if (m.kind === 'new') Object.assign(job, { file: m.file, title: m.file.replace(/\.pdf$/i, '').replace(/[_\s]+/g, ' ').trim() || m.file, filed: false });
    else Object.assign(job, { dir: l.path, slug: l.slug, number: l.number, title: l.title, filed: true });
    runMake(job);
    if (m.kind === 'new') render(); else back();       // a filed lecture has its own page to go back to; a new one gets it in a moment
  });
  paint();
  page.append(form, sum, node('div', { class: 'row' }, [start]));
}

