// ---------- More that is done here (desktop app only): a revision sheet, a new course, reading a film ----------
// What the «revise», «start» and «xray» skills do in the chat (.claude/skills/), done from this window, with the same
// files, formats and rules (docs/formats.md, CLAUDE.md). A revision sheet is a run like the notes (runMake). A new course
// and a film are screens: each request there is one that a press of his starts, with a line that says so and a «Σταμάτα».

// One request made from a screen. holder: where the line with «Σταμάτα» stands while it waits. Leaving the screen stops
// it (render). The page never asks again by itself: after a failure the screen says why, and he presses again if he wants.
let screenCall = null;
function stopScreenCall() { if (screenCall) { const c = screenCall; screenCall = null; c.abort(); } }
async function screenAsk(holder, step, input, images) {
  stopScreenCall();
  const ctl = screenCall = new AbortController();
  const said = node('span', { text: step + '…' });
  holder.textContent = '';
  holder.append(node('div', { class: 'waitline', role: 'status' }, [said, node('button', { class: 'quiet small', type: 'button', text: 'Σταμάτα', on: { click: () => ctl.abort() } })]));
  const opts = { cache: false, signal: ctl.signal, onText: () => { said.textContent = step + '… Το Claude γράφει.'; } };
  if (images && images.length) opts.images = images;
  try {
    const res = await state.sample(input, opts);
    if (res.truncated) throw { code: 'truncated' };
    return res.text;
  } finally {
    if (screenCall === ctl) screenCall = null;
    if (holder.isConnected) holder.textContent = '';
  }
}
// The line he reads when such a request fails. again: the name of the button that asks once more.
function askSaid(e, again) {
  const code = e && e.code, press = ' Πάτησε «' + again + '» για να ζητηθεί ξανά.';
  if (code === 'cancelled') return 'Το σταμάτησες. Τίποτα δεν άλλαξε.';
  if (code === 'halt') return e.malformed ? e.said.replace('Πάτησε «Συνέχισε»', 'Πάτησε «' + again + '»') : e.said;       // the check's own line, with this screen's button
  if (code === 'truncated') return 'Η απάντηση του Claude κόπηκε στη μέση, γι’ αυτό δεν κρατήθηκε.' + press;
  if (code === 'rate_limited') return e.reason === 'usage_limit' ? 'Έφτασες το όριο χρήσης του πλάνου σου στο Claude. Δοκίμασε ξανά όταν ανανεωθεί το όριό σου.' : 'Το Claude δέχτηκε πολλά αιτήματα μαζί και δεν απάντησε. Περίμενε λίγο.' + press;
  if (['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code)) return 'Η εφαρμογή δεν έχει την άδειά σου να ρωτά το Claude, γι’ αυτό αυτό το βήμα δεν γίνεται εδώ.';
  if (code === 'images_unavailable' || code === 'image_rejected') return 'Η εικόνα δεν μπόρεσε να σταλεί στο Claude από εδώ.';
  if (code === 'prompt_too_large') return 'Το υλικό είναι πολύ μεγάλο για ένα αίτημα από την εφαρμογή.';
  if (code === 'session_expired') return 'Χρειάζεται να συνδεθείς ξανά στο Claude.' + press;
  if (code === 'refused' || code === 'empty_completion') return 'Το Claude δεν απάντησε σε αυτό.' + press;
  if (typeof code === 'string') return 'Το αίτημα στο Claude δεν ολοκληρώθηκε.' + press;
  return 'Κάτι δεν πήγε καλά (' + errText(e) + ').';
}
const oneLine = v => String(v || '').replace(/\s+/g, ' ').trim();

// ----- «Φύλλο επανάληψης» (the «revise» skill; docs/formats.md, revision.md and revision-course.md) -----
// What a sheet is made from: the notes without what the AI added to them (the «↳ Επεξήγηση» lines, a table whose grouping
// the notes mark as the AI's own) and without the parts that are not content of the slides (the questions, the terms).
// A table of the notes stands on his slides when a reference inside it, or the «Πηγή πίνακα:» line under it, names one.
// Every row of it, as docs/formats.md asks («κάθε συμπληρωμένο κελί καλύπτεται από παραπομπή»): a reference in one row says
// nothing about the rows beside it.
const tableSourced = (rows, below) => {
  const data = rows.filter((r, i) => i > 0 && !/^\s*\|[\s|:-]+$/.test(r));
  return (data.length > 0 && data.every(r => /\]\(slides\//.test(r))) || (/^Πηγή πίνακα:/.test(below || '') && /\]\(slides\//.test(below));
};
const TABLE_OWN = 'Ο παραπάνω πίνακας δεν έχει παραπομπή σε διαφάνεια: είναι προσθήκη του AI.';      // the line readSection writes under such a table
const TABLE_PART = 'Στον παραπάνω πίνακα, οι γραμμές χωρίς παραπομπή σε διαφάνεια είναι προσθήκη του AI.';      // and under one that names a slide in some rows only
function sheetSource(md) {
  const out = []; let skip = false;
  for (const l of String(md).replace(/\r/g, '').replace(/<details>[\s\S]*?<\/details>/g, '').split('\n')) {
    if (/^## /.test(l)) skip = /^## (Ερωτήσεις αυτοελέγχου|Όροι)\s*$/.test(l);
    if (skip || /^Μορφή:/.test(l)) continue;
    if (/^\s*(?:[-*+]\s+)?(?:★\s*)?↳/.test(l)) {
      if (/ομαδοποίηση είναι δική μου/.test(l) || l.includes(TABLE_OWN) || l.includes(TABLE_PART)) {           // the table above this line was the AI's own
        let k = out.length - 1;
        while (k >= 0 && !out[k].trim()) k -= 1;
        if (k >= 0 && /^Πηγή πίνακα:/.test(out[k])) { k -= 1; while (k >= 0 && !out[k].trim()) k -= 1; }
        while (k >= 0 && /^\s*\|/.test(out[k])) k -= 1;
        out.length = k + 1;
      }
      continue;
    }
    out.push(l);
  }
  // A table that names no slide at all is not passed on as the slides' own, also in notes that were written before the app marked such tables.
  for (let i = 0; i < out.length; i += 1) {
    if (!/^\s*\|/.test(out[i])) continue;
    let end = i, k;
    while (end < out.length && /^\s*\|/.test(out[end])) end += 1;
    for (k = end; k < out.length && !out[k].trim(); k += 1);
    if (end - i >= 2 && !tableSourced(out.slice(i, end), out[k])) { out.splice(i, end - i); i -= 1; } else i = end - 1;
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
// The tables of a notes text, each with the heading it stands under and its «Πηγή πίνακα:» line, if it has one.
function tablesIn(md) {
  const out = [], lines = String(md).split('\n'); let heading = '';
  for (let i = 0; i < lines.length; i += 1) {
    if (/^#{2,4}\s+/.test(lines[i])) { heading = bare(lines[i]); continue; }
    if (!/^\s*\|/.test(lines[i]) || !/^\s*\|[\s|:-]+$/.test(lines[i + 1] || '')) continue;
    const t = [];
    while (i < lines.length && /^\s*\|/.test(lines[i])) { t.push(lines[i].trim()); i += 1; }
    let k = i;
    while (k < lines.length && !lines[k].trim()) k += 1;
    // Only a table that names its slides (docs/formats.md) is one of the slides: the course's sheet copies tables as they stand.
    if (t.length >= 3 && tableSourced(t, lines[k])) out.push({ heading: heading, lines: t, source: /^Πηγή πίνακα:/.test(lines[k] || '') ? lines[k].trim() : '' });
    i -= 1;
  }
  return out;
}
const SHEET_PARTS = [
  ['ΣΚΕΛΕΤΟΣ', 'Σκελετός', 'Ο σκελετός της διάλεξης: τα θέματά της με τη σειρά τους και, κάτω από το καθένα, οι λίγες γραμμές χωρίς τις οποίες δεν στέκει (ορισμός, μηχανισμός σε μία γραμμή με «→», τι ακολουθεί τι). Γραμμές με «- »· επιτρέπονται υποεπικεφαλίδες «### ».'],
  ['ΠΙΝΑΚΕΣ', 'Πίνακες', ''],
  ['ΑΡΙΘΜΟΙ ΚΑΙ ΚΡΙΤΗΡΙΑ', 'Αριθμοί και κριτήρια', 'Οι αριθμοί, τα κριτήρια, οι ταξινομήσεις, οι δόσεις και τα όρια που πρέπει να ξέρει απέξω και δεν μπήκαν ήδη στο προηγούμενο μέρος. Μία γραμμή με «- » για το καθένα. Αν δεν μένει κανένα, γράψε μόνο «—».'],
];
// One request for the whole sheet, or (parts: some of SHEET_PARTS) for the parts an earlier answer was too long to hold.
function sheetPrompt(x, notes, parts) {
  const tables = x.style.tables === 'ναι';
  const says = p => p[0] !== 'ΠΙΝΑΚΕΣ' ? p[2] : tables
    ? 'Οι πίνακες που κουβαλούν ό,τι πρέπει να ξέρει απέξω (ταξινομήσεις, κριτήρια, συγκρίσεις, κατηγορίες φαρμάκων), ως πίνακες Markdown, όπως τους έχουν οι σημειώσεις, πιο λιτοί όπου γίνεται. Αν οι σημειώσεις έχουν περισσότερους απ’ όσους χωράνε, κράτα όσους είναι πιθανότερο να ζητηθούν σε γραπτή ή προφορική εξέταση και γράψε στο τέλος μία γραμμή «Δεν χώρεσαν εδώ: …» με όσους έμειναν έξω. Αν οι σημειώσεις δεν έχουν κανέναν πίνακα, γράψε μόνο «—».'
    : 'Ο φοιτητής δεν θέλει πίνακες: οι συγκρίσεις και οι ταξινομήσεις των σημειώσεων γράφονται ως γραμμές με «- », μία για κάθε πράγμα που συγκρίνεται, η καθεμία με την παραπομπή της. Κανένας πίνακας Markdown. Αν οι σημειώσεις δεν συγκρίνουν τίποτα, γράψε μόνο «—».';
  return [
    'Είσαι ο συμμελετητής ενός φοιτητή Ιατρικής. Φτιάχνεις, στα ελληνικά, το φύλλο επανάληψης μιας διάλεξής του («' + x.title + '», μάθημα «' + x.courseTitle + '», διάλεξη ' + x.number + ', ' + count(x.pages, 'διαφάνεια', 'διαφάνειες') + '): η σελίδα που διαβάζει την παραμονή της εξέτασης.',
    'Γράφεις ΜΟΝΟ από τις σημειώσεις του και από την καταγραφή των διαφανειών που ακολουθούν στο τέλος. Από τις σημειώσεις έχουν ήδη αφαιρεθεί όσα είχε προσθέσει το AI: στο φύλλο μπαίνει μόνο ό,τι γράφουν οι διαφάνειες.',
    '',
    'ΚΑΝΟΝΕΣ',
    '- Στόχος μία τυπωμένη σελίδα, το πολύ δύο για μεγάλη διάλεξη: συνολικά περίπου 400 έως 800 λέξεις. Κόψε παραδείγματα, ιστορικά και επαναλήψεις· κράτα ό,τι πρέπει να ανακαλείται.',
    '- Τίποτα δικό σου: καμία γραμμή «↳ Επεξήγηση:», καμία ομαδοποίηση που δεν κάνουν οι ίδιες οι διαφάνειες, καμία ερώτηση, καμία εικόνα. Μη συμπληρώνεις από γενικές γνώσεις.',
    '- Παραπομπές: γράφονται ακριβώς έτσι: [σ. 14](slides/p014.png). Εδώ αρκεί μία για κάθε θέμα του σκελετού, μία για κάθε πίνακα (γραμμή «Πηγή πίνακα: …» από κάτω του, ή μέσα στα κελιά όπως στις σημειώσεις) και μία για κάθε γραμμή με αριθμό ή κριτήριο.',
    '- Ένα γνωστό πρόβλημα μιας διαφάνειας που σημειώνουν οι σημειώσεις (λάθος πάνω στην ίδια τη διαφάνεια) μένει ως μία σύντομη γραμμή που αρχίζει με «Προσοχή:».',
    '- Ποτέ τι «τόνισε» ο διδάσκων ή τι θα ζητηθεί στις εξετάσεις. Για ακτινογραφίες και άλλες διαγνωστικές εικόνες μόνο ό,τι λέει η λεζάντα της διαφάνειας.',
    '- Σημεία που έχει ο ίδιος με αστέρι (πιο κάτω), όπου μπουν, αρχίζουν με «★ » αμέσως μετά το «- ». Οι διορθώσεις του ισχύουν και εδώ.',
    x.style.diagrams === 'ναι'
      ? '- Διάγραμμα: ο φοιτητής θέλει διαγράμματα. Το μέρος ΣΚΕΛΕΤΟΣ μπορεί να έχει ΕΝΑ, του κύριου μηχανισμού ή αλγορίθμου της διάλεξης, μόνο αν οι διαφάνειες τον γράφουν με τουλάχιστον τρία βήματα.\n' + DIAGRAM_RULES
      : '- Κανένα διάγραμμα και κανένα μπλοκ κώδικα.',
    '',
    'ΓΛΩΣΣΑ',
    NOTE_LANGUAGE,
    '',
    'ΑΣΤΕΡΙΑ ΚΑΙ ΔΙΟΡΘΩΣΕΙΣ ΤΟΥ',
    bulletsOr(x.stars.concat(x.fixes), '(Τίποτα.)'),
    '',
    'ΜΟΡΦΗ ΤΗΣ ΑΠΑΝΤΗΣΗΣ',
    (parts.length === SHEET_PARTS.length ? 'Τα τρία μέρη του φύλλου' : parts.length === 1 ? 'Σε αυτό το αίτημα γράφεις ΜΟΝΟ ένα μέρος του φύλλου (τα άλλα γράφονται χωριστά)' : 'Αυτά τα μέρη του φύλλου') + ', το καθένα κάτω από τη γραμμή του, ακριβώς όπως είναι γραμμένη εδώ (με τα «===»). Τίποτα πριν από το πρώτο, τίποτα μετά το τελευταίο, καμία επικεφαλίδα «# » ή «## », χωρίς μπλοκ κώδικα γύρω από την απάντηση.',
    '',
    parts.map(p => '=== ' + p[0] + ' ===\n' + says(p)).join('\n\n'),
    '',
    'ΟΙ ΣΗΜΕΙΩΣΕΙΣ ΤΟΥ (χωρίς όσα είχε προσθέσει το AI)',
    fit(sheetSource(notes), ROOM.sheetNotes),
    '',
    'ΚΑΤΑΓΡΑΦΗ ΤΩΝ ΔΙΑΦΑΝΕΙΩΝ (τι γράφει και τι δείχνει καθεμία, συντομευμένα· για να ελέγχεις αριθμούς και όρους)',
    digestBrief(x.entries, 90000),
  ].join('\n');
}
// The parts of a sheet out of Claude's answer, each as it goes into the file. A part that breaks a rule of the sheet
// stops the run; what can be put right safely (a line the AI marked as its own, a picture) is taken out here.
function readSheet(reply, x, parts, warn) {
  const what = 'το φύλλο επανάληψης', split = unfenced(reply).replace(/\r/g, '').split(/^===\s*(.+?)\s*===[ \t]*$/m), got = {}, out = {};
  for (let i = 1; i < split.length; i += 2) got[fold(split[i])] = split[i + 1].trim();
  let drawn = 0;
  for (const p of parts) {
    let md = got[fold(p[0])];
    if (md === undefined) throw malformed(what, 'έλειπε το μέρος «' + p[1] + '»');
    md = md.replace(/^```mermaid[ \t]*\n([\s\S]*?)\n```[ \t]*\n*(Πηγή διαγράμματος:[^\n]*)?/gm, (m, code, src) => {
      const ok = x.style.diagrams === 'ναι' && p[0] === 'ΣΚΕΛΕΤΟΣ' && readDiagram(code) && src && /\]\(/.test(src) && drawn === 0;
      if (!ok) { if (x.style.diagrams === 'ναι') warn.push('Ένα διάγραμμα του φύλλου δεν είχε τη μορφή που πρέπει και έμεινε έξω.'); return ''; }
      drawn += 1;
      return '```mermaid\n' + code.replace(/\s+$/, '') + '\n```\n\n' + src.trim() + '\n';
    });
    if (/^```/m.test(md.replace(/^```mermaid[ \t]*\n[\s\S]*?\n```[ \t]*$/gm, ''))) throw malformed(what, 'είχε κείμενο γραμμένο ως κώδικα');
    md = withBlocks(md, body => {
      if (/^#{1,2}\s/m.test(body)) throw malformed(what, 'είχε και άλλες επικεφαλίδες');
      body = body.split('\n').filter(l => !/^\s*(?:[-*+]\s+)?(?:★\s*)?↳/.test(l)).join('\n').replace(/!\[[^\]]*\]\([^)]*\)/g, '');
      if (x.style.tables !== 'ναι' && /^\s*\|.*\|\s*$/m.test(body)) throw malformed(what, 'είχε πίνακα, ενώ έχεις ζητήσει σημειώσεις χωρίς πίνακες');
      return tidyLinks(body, x, what);
    }).replace(/\n{3,}/g, '\n\n').trim();
    const empty = none(md);
    // Only the skeleton must be there: a lecture may have no table, and no number that its tables do not already hold.
    if (empty && p[0] === 'ΣΚΕΛΕΤΟΣ') throw malformed(what, 'το μέρος «' + p[1] + '» ήταν κενό');
    if (!empty && !/\]\(slides\//.test(md)) throw malformed(what, 'το μέρος «' + p[1] + '» δεν είχε παραπομπή σε διαφάνεια');
    out[p[0]] = empty ? '' : md;
  }
  return out;
}
// revision.md as docs/formats.md writes it. The headings, the line under the title and the closing line are written here.
function sheetText(x, got) {
  const unread = unreadOf(x), body = [];
  for (const p of SHEET_PARTS) if (got[p[0]]) body.push('## ' + (p[0] === 'ΠΙΝΑΚΕΣ' && x.style.tables !== 'ναι' ? 'Συγκρίσεις' : p[1]) + '\n' + got[p[0]]);
  return ['# Επανάληψη: ' + x.title, x.courseTitle + ' · Διάλεξη ' + x.number + ' · από τις [σημειώσεις](notes.md) · ' + today(), ''].join('\n') + '\n'
    + body.join('\n\n') + '\n' + (unread.length ? '\nΔεν διαβάστηκαν καλά: σ. ' + unread.join(', ') + '.\n' : '');
}
async function writeRevision(job) {
  const x = await noteContext(job), notes = await desktop.fs.readFile(job.dir + '/notes.md', 'utf8');
  const mark = [job.style.tables, job.style.diagrams, x.mark, notes.length].join('|');
  let d = draftOf(job.dir, 'revision');
  if (!d || d.mark !== mark) d = { dir: job.dir, target: 'revision', mark: mark, got: {}, warn: [] };
  // Whole in one request. An answer that was cut short is asked for again part by part, each kept as it comes.
  const groups = job.split ? SHEET_PARTS.filter(p => d.got[p[0]] === undefined).map(p => [p]) : SHEET_PARTS.some(p => d.got[p[0]] === undefined) ? [SHEET_PARTS] : [];
  for (const g of groups) {
    let reply;
    try { reply = await askClaude(job, 'το φύλλο επανάληψης', g.length === 1 ? 'Γράφω το φύλλο επανάληψης: ' + g[0][1].toLowerCase() : 'Γράφω το φύλλο επανάληψης', sheetPrompt(x, notes, g)); }
    catch (e) { if (e && e.code === 'truncated') job.split = true; throw e; }
    Object.assign(d.got, readSheet(reply, x, g, d.warn));
    keepDraft(job, d);
  }
  job.step = 'Αποθηκεύω το φύλλο επανάληψης'; drawMaking();
  await putFile(job, job.dir + '/revision.md', sheetText(x, d.got), true);
  job.warn = job.warn.concat(d.warn);
  if (bytes(sheetSource(notes)) > ROOM.sheetNotes) job.warn.push('Οι σημειώσεις αυτής της διάλεξης δεν χώρεσαν ολόκληρες σε ένα αίτημα: το φύλλο γράφτηκε χωρίς το τελευταίο μέρος τους. Δες αν του λείπει κάτι από το τέλος της διάλεξης.');
  job.unread = unreadOf(x);
  dropDraft(job, d);
}

// The sheet of a whole course: one request for each lecture that has notes (its five to eight lines), one more that
// picks the tables, and no request for the rest: the tables are copied from the notes as they stand, and «Με δυσκόλεψε»
// is copied from his own page.
const SHEET_TABLES = 6;       // the most tables a course sheet carries
const sheetLinks = (text, l) => text.replace(/\[σ\.\s*(\d+)\]\(slides\/([^)\s]+)\)/g, (m, n, f) => '[Δ' + l.number + ' σ. ' + n + '](lectures/' + l.slug + '/slides/' + f + ')');
function courseLinesPrompt(job, l, notes, stars) {
  return [
    'Είσαι ο συμμελετητής ενός φοιτητή Ιατρικής. Φτιάχνεται το φύλλο επανάληψης ολόκληρου του μαθήματος «' + job.courseTitle + '»: μία σύντομη ενότητα για κάθε διάλεξη. Σε αυτό το αίτημα γράφεις, στα ελληνικά, την ενότητα ΜΙΑΣ διάλεξης: «' + l.title + '» (διάλεξη ' + l.number + '), από τις σημειώσεις του που ακολουθούν.',
    'Από τις σημειώσεις έχουν ήδη αφαιρεθεί όσα είχε προσθέσει το AI: γράφεις μόνο ό,τι γράφουν οι διαφάνειές του.',
    '',
    'ΚΑΝΟΝΕΣ',
    '- Πέντε έως οκτώ γραμμές με «- » (λιγότερες μόνο αν η διάλεξη είναι πολύ μικρή): οι γραμμές που μετράνε περισσότερο (ορισμοί, ταξινομήσεις, κριτήρια, αριθμοί, θεραπεία), μία πρόταση η καθεμία.',
    '- Μόνο ό,τι γράφουν οι σημειώσεις με παραπομπή σε διαφάνεια. Τίποτα δικό σου: καμία επεξήγηση, καμία ερώτηση, κανένας πίνακας, καμία επικεφαλίδα.',
    '- Χωρίς παραπομπές: η ενότητα θα έχει έναν σύνδεσμο προς τις σημειώσεις της διάλεξης.',
    '- Ποτέ τι «τόνισε» ο διδάσκων ή τι θα ζητηθεί στις εξετάσεις. Για ακτινογραφίες και άλλες διαγνωστικές εικόνες μόνο ό,τι λέει η λεζάντα της διαφάνειας.',
    '- Σημεία που έχει ο ίδιος με αστέρι (πιο κάτω), όπου μπουν, αρχίζουν με «★ » αμέσως μετά το «- ».',
    '',
    'ΓΛΩΣΣΑ',
    NOTE_LANGUAGE,
    '',
    'ΣΗΜΕΙΑ ΜΕ ΑΣΤΕΡΙ',
    bulletsOr(stars, '(Κανένα.)'),
    '',
    'ΜΟΡΦΗ ΤΗΣ ΑΠΑΝΤΗΣΗΣ',
    'Μόνο οι γραμμές, η καθεμία με «- » μπροστά. Τίποτα πριν ή μετά.',
    '',
    'ΟΙ ΣΗΜΕΙΩΣΕΙΣ ΤΗΣ ΔΙΑΛΕΞΗΣ',
    fit(sheetSource(notes), ROOM.courseNotes),
  ].join('\n');
}
function readCourseLines(reply, l) {
  const lines = unfenced(reply).split('\n').map(t => t.trim()).filter(t => /^[-*•]\s+/.test(t) && !/↳/.test(t))
    .map(t => t.replace(/^[-*•]\s+/, '').replace(/\s*\(?\[[^\]]*\]\([^)]*\)\)?/g, '').replace(/\s*\(σ\.[^)]*\)/g, '').replace(/\|/g, '/').trim()).filter(Boolean).slice(0, 8);
  if (lines.length < 2) throw malformed('τη διάλεξη ' + l.number, 'δεν είχε τις γραμμές της');
  return lines;
}
function tablePickPrompt(job, tables) {
  return [
    'Είσαι ο συμμελετητής ενός φοιτητή Ιατρικής. Φτιάχνεται το φύλλο επανάληψης ολόκληρου του μαθήματος «' + job.courseTitle + '». Πιο κάτω είναι, αριθμημένοι, οι πίνακες που έχουν οι σημειώσεις του σε όλες τις διαλέξεις.',
    'Διάλεξε τους πιο σημαντικούς συγκριτικούς πίνακες του μαθήματος για επανάληψη πριν από την εξέταση: ταξινομήσεις, κριτήρια, συγκρίσεις που πρέπει να ξέρει απέξω. Το πολύ ' + SHEET_TABLES + '. Οι πίνακες θα αντιγραφούν στο φύλλο όπως είναι· εσύ μόνο διαλέγεις.',
    '',
    'ΜΟΡΦΗ ΤΗΣ ΑΠΑΝΤΗΣΗΣ',
    'Μόνο μία γραμμή με τους αριθμούς τους, π.χ.:',
    'ΠΙΝΑΚΕΣ: 2, 5, 9',
    '',
    'ΟΙ ΠΙΝΑΚΕΣ',
    fit(tables.map((t, i) => (i + 1) + '. Διάλεξη ' + t.l.number + (t.heading ? ' · ' + t.heading : '') + '\n' + plain(t.lines.join('\n'))).join('\n\n'), 200000),
  ].join('\n');
}
function readTablePick(reply, n) {
  const m = /ΠΙΝΑΚΕΣ\s*:\s*([\d\s,]+)/.exec(unfenced(reply)), got = m ? [...new Set((m[1].match(/\d+/g) || []).map(Number))].filter(k => k >= 1 && k <= n).slice(0, SHEET_TABLES) : [];
  if (!got.length) throw malformed('τους πίνακες του φύλλου', 'δεν είχε τους αριθμούς τους');
  return got.sort((a, b) => a - b);
}
// A table of the notes as lines, for a student who wants no tables: «- **first cell**: column: cell · column: cell».
function tableLines(t) {
  const cells = l => l.replace(/^\|/, '').replace(/\|$/, '').split('|').map(k => k.trim()), head = cells(t.lines[0]);
  return t.lines.slice(2).map(l => { const c = cells(l); return '- ' + (c[0] ? '**' + c[0] + '**: ' : '') + c.slice(1).map((v, i) => v ? (head[i + 1] ? head[i + 1] + ': ' : '') + v : '').filter(Boolean).join(' · '); }).join('\n');
}
// What the course's sheet will be made from: the lectures that have notes (with their notes), the ones that have none
// yet, and the tables there are to choose from.
async function courseSheetFacts(c) {
  const f = { ready: [], left: [], tables: [], there: await desktop.fs.exists(c.path + '/revision-course.md'), courseMd: (await folder.maybe(c.path + '/course.md')) || '', prefs: (await folder.maybe(state.ws + '/my/preferences.md')) || '' };
  for (const l of c.lectures || []) {
    const notes = l.ready ? await folder.maybe(l.path + '/notes.md') : null;
    if (notes === null) { f.left.push(l); continue; }
    f.ready.push({ l: l, notes: notes });
    for (const t of tablesIn(sheetSource(notes))) f.tables.push(Object.assign(t, { l: l }));
  }
  return f;
}
function courseSheetText(job, f, d, picked, hard) {
  const tables = job.style.tables === 'ναι';
  const out = ['# Επανάληψη: ' + job.courseTitle, job.courseTitle + ' · όλο το μάθημα · ' + count(f.ready.length, 'διάλεξη', 'διαλέξεις') + ' · ' + today(), ''];
  if (f.left.length) out.push('Δεν περιλαμβάνονται, γιατί δεν έχουν ακόμη σημειώσεις: ' + f.left.map(l => 'Διάλεξη ' + l.number + (l.title ? ' (' + l.title + ')' : '')).join(', ') + '.', '');
  for (const r of f.ready) out.push('## [Διάλεξη ' + r.l.number + ': ' + r.l.title.replace(/[\[\]]/g, '') + '](lectures/' + r.l.slug + '/notes.md)', d.lect[r.l.slug].map(t => '- ' + t).join('\n'), '');
  if (picked.length) {
    out.push('## ' + (tables ? 'Πίνακες' : 'Συγκρίσεις'));
    for (const t of picked) out.push('### Διάλεξη ' + t.l.number + (t.heading ? ' · ' + t.heading : ''), sheetLinks(tables ? t.lines.join('\n') : tableLines(t), t.l), '', ...(t.source ? [sheetLinks(t.source, t.l), ''] : []));
  }
  if (hard) out.push('## Με δυσκόλεψε', hard, '');
  return out.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\s+$/, '') + '\n';
}
async function writeCourseSheet(job) {
  const c = state.lib.courses.find(k => k.slug === job.course);
  if (!c) throw halt('Το μάθημα δεν βρίσκεται πια στον φάκελο μελέτης.', { final: true });
  const f = await courseSheetFacts(c);
  if (!f.ready.length) throw halt('Καμία διάλεξη αυτού του μαθήματος δεν έχει ακόμη σημειώσεις, άρα δεν υπάρχει από πού να γραφτεί το φύλλο.', { final: true });
  const learn = await readOrStop(c.path + '/learnings.md');
  const starred = heading => sectionBody(learn, heading).split('\n').filter(l => /^- /.test(l)).map(l => plain(l.slice(2).trim()));
  const mark = job.style.tables + '|' + f.ready.map(r => r.l.slug + ':' + r.notes.length).join(',');
  let d = draftOf(c.path, 'revision-course');
  if (!d || d.mark !== mark) d = { dir: c.path, target: 'revision-course', mark: mark, lect: {}, pick: null };
  for (let i = 0; i < f.ready.length; i += 1) {
    const r = f.ready[i];
    if (d.lect[r.l.slug]) continue;
    const stars = starred('Με αστέρι').filter(t => new RegExp('Δ\\s?0*' + Number(r.l.number) + '(?!\\d)').test(t));
    d.lect[r.l.slug] = readCourseLines(await askClaude(job, 'η διάλεξη ' + r.l.number, 'Γράφω τις γραμμές της διάλεξης ' + r.l.number + ' (' + (i + 1) + ' από ' + f.ready.length + ')', courseLinesPrompt(job, r.l, r.notes, stars)), r.l);
    keepDraft(job, d);
  }
  // Few tables all go in; of many, Claude says which ones, by their numbers, and they are copied here as the notes have them.
  if (!d.pick) {
    d.pick = f.tables.length <= 3 ? f.tables.map((t, i) => i + 1) : readTablePick(await askClaude(job, 'οι πίνακες του φύλλου', 'Διαλέγω τους πίνακες του φύλλου', tablePickPrompt(job, f.tables)), f.tables.length);
    keepDraft(job, d);
  }
  const text = courseSheetText(job, f, d, d.pick.map(k => f.tables[k - 1]).filter(Boolean), sectionBody(learn, 'Με δυσκόλεψε'));
  job.step = 'Αποθηκεύω το φύλλο επανάληψης'; drawMaking();
  await putFile(job, c.path + '/revision-course.md', text, true);
  if (f.left.length) job.warn.push('Δεν μπήκαν, γιατί δεν έχουν ακόμη σημειώσεις: ' + f.left.map(l => 'Διάλεξη ' + l.number).join(', ') + '.');
  const cut = f.ready.filter(r => bytes(sheetSource(r.notes)) > ROOM.courseNotes).map(r => r.l.number);
  if (cut.length) job.warn.push('Οι σημειώσεις ' + (cut.length === 1 ? 'της διάλεξης ' : 'των διαλέξεων ') + cut.join(', ') + ' δεν χώρεσαν ολόκληρες σε ένα αίτημα: οι γραμμές ' + (cut.length === 1 ? 'της' : 'τους') + ' στο φύλλο γράφτηκαν χωρίς το τελευταίο μέρος των σημειώσεων.');
  dropDraft(job, d);
}
// The screen the course's sheet is started from (state.make: { kind: 'sheet', course }).
async function renderSheet(view) {
  const m = state.make, c = state.lib.courses.find(k => k.slug === m.course);
  if (!c) { state.make = null; return render(); }
  const back = () => show(m.from[0], m.from[1], m.from[2], m.from[3]);
  el('crumb').textContent = c.title + ' › Φύλλο επανάληψης';
  el('bar-slot').append(node('button', { class: 'tab', type: 'button', text: '‹ Πίσω', on: { click: back } }));
  view.append(node('h1', { text: 'Φύλλο επανάληψης όλου του μαθήματος' }), node('p', { class: 'sub', text: c.title }));
  const page = node('div'); view.append(page);
  const line = t => node('p', { text: t });
  page.append(node('p', { class: 'empty', text: 'Κοιτάζω τις σημειώσεις του μαθήματος…' }));
  let f = null;
  try { f = await courseSheetFacts(c); } catch (e) { f = null; }
  if (!page.isConnected) return;                     // he has moved on: this drawing lands nowhere
  page.textContent = '';
  if (!f || !f.ready.length) {
    page.append(node('div', { class: 'box' }, [line(f ? 'Καμία διάλεξη αυτού του μαθήματος δεν έχει ακόμη σημειώσεις. Το φύλλο επανάληψης γράφεται από τις σημειώσεις: φτιάξε πρώτα τις σημειώσεις μιας διάλεξης.' : 'Οι σημειώσεις του μαθήματος δεν διαβάστηκαν. Πάτησε «Ανανέωση» και δοκίμασε ξανά.')]));
    return;
  }
  const requests = f.ready.length + (f.tables.length > 3 ? 1 : 0), busy = making && making.state === 'running';
  const sum = node('div', { class: 'box' }, [node('h2', { text: 'Τι θα γίνει' }),
    line('Μία σελίδα για όλο το μάθημα: μια σύντομη ενότητα για κάθε διάλεξη που έχει σημειώσεις (' + f.ready.map(r => r.l.number).join(', ') + '), με σύνδεσμο στις σημειώσεις της· μετά οι πιο σημαντικοί πίνακες του μαθήματος, αντιγραμμένοι από τις σημειώσεις σου όπως είναι· και στο τέλος όσα έχεις σημειώσει στο «Με δυσκόλεψε». Μόνο όσα γράφουν οι διαφάνειες: χωρίς επεξηγήσεις του AI και χωρίς ερωτήσεις.')]);
  if (f.left.length) sum.append(line('Δεν θα μπουν, γιατί δεν έχουν ακόμη σημειώσεις: ' + f.left.map(l => 'Διάλεξη ' + l.number).join(', ') + '.'));
  sum.append(line(f.there ? 'Αυτό το μάθημα έχει ήδη φύλλο επανάληψης. Όταν το νέο κείμενο είναι έτοιμο, το παλιό αρχείο πάει στον Κάδο του υπολογιστή (και ό,τι είχες αλλάξει μέσα του με το χέρι) και στη θέση του γράφεται το νέο.'
    : 'Θα γραφτεί ένα νέο αρχείο στο μάθημα: το φύλλο επανάληψής του. Οι σημειώσεις σου μένουν όπως είναι.'),
    line('Αιτήματα στο Claude, από το πλάνο σου: το πολύ ' + requests + '. Ένα για κάθε διάλεξη' + (f.tables.length > 3 ? ' και ένα για να διαλεχτούν οι πίνακες' : '') + '.'),
    line('Χρόνος: περίπου ' + (requests < 3 ? 'ένα με τρία λεπτά' : Math.ceil(requests * 0.7) + ' έως ' + Math.ceil(requests * 1.5) + ' λεπτά') + ', ανάλογα με το πόσο γρήγορα απαντά το Claude. Το παράθυρο της εφαρμογής πρέπει να μείνει ανοιχτό ως το τέλος· στο μεταξύ διαβάζεις εδώ μέσα ό,τι άλλο θέλεις.'),
    line('Σταματάς όποτε θέλεις με το «Σταμάτα» και συνεχίζεις αργότερα: ό,τι έχει γραφτεί δεν ζητείται ξανά.' + AGAIN_COSTS));
  if (busy) sum.append(line('Αυτή τη στιγμή φτιάχνεται κάτι άλλο (' + jobName(making) + '). Περίμενε να τελειώσει, ή σταμάτησέ το από τη γραμμή στο επάνω μέρος.'));
  const go = node('button', { class: 'primary', type: 'button', id: 'make-start', text: f.there ? 'Αντικατάσταση του φύλλου επανάληψης του μαθήματος' : 'Φτιάξε το φύλλο επανάληψης' });
  go.disabled = !!busy;
  go.addEventListener('click', () => {
    if (making && making.state === 'running') return;
    runMake({ id: m.id, kind: 'sheet', course: c.slug, courseTitle: c.title, coursePath: c.path, dir: c.path, target: 'revision-course', label: c.title, style: styleHeld(f.courseMd, f.prefs), warn: [], asked: 0, most: requests,
      replace: f.there, filed: true, inChat: 'Ζήτησέ το στο Claude: «φύλλο επανάληψης για όλο το μάθημα».' });
    back();
  });
  page.append(sum, node('div', { class: 'row' }, [go]));
}

// ----- «Νέο μάθημα» (the «start» skill, "Adding a course") -----
// state.make: { kind: 'course', then: what to open afterwards with the new course picked (the start of a run), or nothing }.
function teachingPrompt(name, exam, guide) {
  return [
    'Είσαι ο συμμελετητής ενός φοιτητή Ιατρικής. Προσθέτει στον χώρο μελέτης του ένα νέο μάθημα: «' + name + '».' + (exam ? ' Πώς εξετάζεται, όπως το έγραψε ο ίδιος: «' + exam + '».' : ''),
    'Γράψε, στα ελληνικά, την ενότητα «Πώς διδάσκεται αυτό το μάθημα» για αυτό το μάθημα, όπως ορίζει ο οδηγός που ακολουθεί στο τέλος (ο οδηγός είναι γραμμένος στα αγγλικά για ακρίβεια).',
    '',
    'ΚΑΝΟΝΕΣ',
    '- Τρεις έως πέντε γραμμές, από την καταχώριση του οδηγού που ταιριάζει στο μάθημα, προσαρμοσμένη σε ό,τι καλύπτει αυτό το μάθημα. Στις ελληνικές ιατρικές σχολές «Παθολογία» σκέτο σημαίνει εσωτερική παθολογία: χρησιμοποίησε την καταχώριση των κλινικών μαθημάτων.',
    '- Η πρώτη γραμμή λέει με ποια σειρά εξηγείται κάθε θέμα, με «→» ανάμεσα στα βήματα. Μία γραμμή λέει ποιες συγκρίσεις αξίζουν πίνακα.' + (exam ? ' Μία γραμμή λέει πώς γράφεται κάθε ενότητα ώστε να ταιριάζει στον τρόπο που εξετάζεται.' : ''),
    '- Η τελευταία γραμμή είναι ακριβώς: «Αν οι διαφάνειες ακολουθούν άλλη σειρά, ισχύει η σειρά των διαφανειών.»',
    '- Είναι για δομή και έμφαση, όχι ρόλος: μη γράψεις «ως ειδικός» ή κάτι παρόμοιο. Απλές προτάσεις, χωρίς επαίνους, χωρίς emoji, χωρίς Markdown (ούτε κουκκίδες, ούτε έντονα, ούτε επικεφαλίδες).',
    '- Αν το μάθημα δεν υπάρχει στον οδηγό, χρησιμοποίησε την πλησιέστερη καταχώριση.',
    '',
    'ΜΟΡΦΗ ΤΗΣ ΑΠΑΝΤΗΣΗΣ',
    'Μόνο αυτά, χωρίς τίποτα πριν ή μετά:',
    '',
    'ΚΑΤΑΧΩΡΙΣΗ: το όνομα της καταχώρισης του οδηγού που χρησιμοποίησες, όπως είναι γραμμένο εκεί',
    'ΚΕΙΜΕΝΟ:',
    'οι γραμμές της ενότητας, μία σε κάθε γραμμή',
    '',
    'Ο ΟΔΗΓΟΣ (docs/teaching.md)',
    fit(guide, 60000),
  ].join('\n');
}
// A text for the section as it goes into course.md: plain lines, none of which can pass for a heading of the file.
const sectionLines = t => String(t || '').replace(/\r/g, '').split('\n').map(l => l.replace(/^\s*(?:#+|[-*•])\s*/, '').replace(/\*\*/g, '').trim()).filter(Boolean);
function readTeaching(reply) {
  const text = unfenced(reply).replace(/\r/g, ''), at = text.search(/^ΚΕΙΜΕΝΟ\s*:/m), entry = /^ΚΑΤΑΧΩΡΙΣΗ\s*:[ \t]*(.*)$/m.exec(text);
  const lines = at < 0 ? [] : sectionLines(text.slice(at).replace(/^ΚΕΙΜΕΝΟ\s*:[ \t]*/, '')).slice(0, 6);
  if (lines.length < 2 || lines.join(' ').length > 1600) throw malformed('την ενότητα «Πώς διδάσκεται αυτό το μάθημα»', lines.length < 2 ? 'δεν είχε τις γραμμές της' : 'ήταν πολύ μεγάλη');
  return { entry: entry ? oneLine(entry[1].replace(/[*_`#]/g, '')).slice(0, 80) : '', text: lines.join('\n') };
}
// The course in my/profile.md, on its line of courses (the «start» skill, step 5), and the day the file changed.
function profileAdd(md, name, slug) {
  const lines = md.split('\n'), key = '- Μαθήματα αυτό το εξάμηνο:', at = lines.findIndex(l => l.startsWith(key)), item = name + ' (' + slug + ')', cr = /\r$/.test(lines[0]) ? '\r' : '';
  if (at >= 0) {
    const v = lines[at].replace(/\r$/, '').slice(key.length).trim();
    if (v.includes('(' + slug + ')')) return md;
    lines[at] = key + ' ' + (none(v) || v === '…' ? item : v + ', ' + item) + cr;
  } else {
    let last = -1;
    lines.forEach((l, i) => { if (/^- /.test(l)) last = i; });
    lines.splice(last < 0 ? lines.length : last + 1, 0, key + ' ' + item + cr);
  }
  const up = lines.findIndex(l => /^updated:/.test(l));
  if (up >= 0) lines[up] = 'updated: ' + today() + cr;
  return lines.join('\n');
}
// The folder of a new course, from templates/course/ (the workspace's own files, which an update may change): made
// beside the courses under a name the app does not show, and given its own name only when its four files are written.
async function makeCourse(o) {
  const fs = desktop.fs, root = state.ws + '/my/courses', dir = root + '/' + o.slug, stage = root + '/.new-' + o.slug, files = {};
  if (await fs.exists(dir)) throw halt('Υπάρχει ήδη μάθημα με αυτό το όνομα φακέλου (' + o.slug + '). Δώσε στο νέο ένα όνομα που να ξεχωρίζει.');
  for (const name of ['course.md', 'glossary.md', 'learnings.md', 'outline.md']) {
    let t;
    try { t = await fs.readFile(state.ws + '/templates/course/' + name, 'utf8'); } catch (e) { throw halt('Το πρότυπο του αρχείου ' + name + ' δεν βρέθηκε στον φάκελο μελέτης, γι’ αυτό το μάθημα δεν φτιάχτηκε. Πρόσθεσέ το από το Claude: «νέο μάθημα: ' + o.name + '».'); }
    files[name] = t.split('{{ΟΝΟΜΑ ΜΑΘΗΜΑΤΟΣ}}').join(o.name).split('{{slug}}').join(o.slug).split('{{YYYY-MM-DD}}').join(today());
  }
  let c = files['course.md'].replace(/\{\{Τρεις[^}]*\}\}/, () => sectionLines(o.teaching).join('\n'));
  if (o.lecturer) c = c.replace(/^(- Διδάσκων\/ουσα:)[ \t]*—[ \t]*(\r?)$/m, (m, k, cr) => k + ' ' + o.lecturer + cr);
  if (o.exam) c = c.replace(/^(- Εξέταση:)[ \t]*—[ \t]*(\r?)$/m, (m, k, cr) => k + ' ' + o.exam + cr);
  files['course.md'] = c;
  if (Object.keys(files).some(k => /\{\{/.test(files[k]))) throw halt('Τα πρότυπα του φακέλου μελέτης δεν είναι όπως τα περιμένει η εφαρμογή, γι’ αυτό το μάθημα δεν φτιάχτηκε. Πρόσθεσέ το από το Claude: «νέο μάθημα: ' + o.name + '».');
  try {
    await fs.mkdir(stage, { recursive: true });
    for (const name of Object.keys(files)) await fs.writeFile(stage + '/' + name, files[name], 'utf8');
    await fs.rename(stage, dir);
  } catch (e) {
    await desktop.shell.trashItem(stage).catch(() => {});         // the app's own half-made folder: of no use to him
    throw halt('Ο φάκελος του μαθήματος δεν γράφτηκε (' + errText(e) + ').');
  }
  // His profile gets the course on its line. If that cannot be done safely the course is there all the same, and he is told.
  const file = state.ws + '/my/profile.md';
  try {
    const before = await fs.readFile(file, 'utf8'), after = profileAdd(before, o.name, o.slug);
    if (after !== before) {
      if (!sameBut(before, after, l => /^- Μαθήματα αυτό το εξάμηνο:/.test(l) || /^updated:/.test(l))) throw new Error('η αλλαγή θα άγγιζε και άλλες γραμμές');
      await fs.writeFile(file, after, 'utf8');
    }
    return '';
  } catch (e) { return 'Το προφίλ σου (my/profile.md) δεν ενημερώθηκε με το νέο μάθημα (' + errText(e) + ')· πες το στο Claude.'; }
}
const COURSE_NAME_MOST = 80;         // a course's name is its title in every list and a part of one line of my/profile.md
async function renderNewCourse(view) {
  const m = state.make, lib = state.lib;
  const back = () => m.then ? openMake(Object.assign({}, m.then, { from: m.from })) : show(m.from[0], m.from[1], m.from[2], m.from[3]);
  el('crumb').textContent = 'Νέο μάθημα';
  el('bar-slot').append(node('button', { class: 'tab', type: 'button', text: '‹ Πίσω', on: { click: back } }));
  view.append(node('h1', { text: 'Νέο μάθημα' }), node('p', { class: 'sub', text: 'Ένας φάκελος για το μάθημα, με τις σελίδες του, και το πώς θα σου εξηγείται κάθε θέμα του.' }));
  const page = node('div'); view.append(page);
  const line = t => node('p', { text: t });
  if (!(await desktop.fs.exists(state.ws + '/my/profile.md').catch(() => false))) {
    if (!page.isConnected) return;
    page.append(node('div', { class: 'box' }, [line(NOT_SET)]));
    return;
  }
  if (!page.isConnected) return;
  const say = () => 'Νέο μάθημα: ' + (oneLine(m.name) || '…') + '.';
  const input = (label, id, key, hint) => {
    const box = node('input', { class: 'field', id: id, type: 'text', autocomplete: 'off', placeholder: hint || '' });
    box.value = m[key] || '';
    if (key === 'name') box.setAttribute('maxlength', String(COURSE_NAME_MOST));
    // The section he may have reworded stays when the name or the exam changes («Γράψε το ξανά» asks for another one). What
    // is drawn under it names the folder, so it is drawn again from the name as it is now.
    box.addEventListener('input', () => { m[key] = box.value; if (key === 'name' && m.teaching !== undefined) drawSection(); err.textContent = ''; });
    return node('label', { class: 'formrow' }, [node('span', { text: label }), box]);
  };
  const wait = node('div'), err = node('div', { class: 'error', id: 'course-error', 'aria-live': 'polite' }), section = node('div');
  const ask = node('button', { class: 'primary', type: 'button', id: 'course-ask', text: 'Γράψε πώς θα διδάσκεται' });
  const nameOf = () => oneLine(m.name).slice(0, COURSE_NAME_MOST).trim();
  // The course he already has under this name: the same title whatever its folder is called (the chat may have spelled
  // the folder another way: «Φυσιολογία» in fisiologia), or the folder name the app would give this name. Two long names
  // that differ only after the part a folder name keeps are two courses.
  const sameCourse = () => {
    const name = nameOf(), full = latin(name), base = full.slice(0, 40).replace(/-+$/, '');
    return lib.courses.find(k => fold(oneLine(k.title)) === fold(name) || (k.slug === base && (full === base || latin(oneLine(k.title)) === full))) || null;
  };
  // The folder name: the name in Latin letters, cut to 40; when a course with another name has that folder name already, a number after it.
  const slugOf = () => {
    const base = latin(nameOf()).slice(0, 40).replace(/-+$/, '');
    let slug = base;
    for (let n = 2; slug && lib.courses.some(k => k.slug === slug); n += 1) slug = base + '-' + n;
    return slug;
  };
  // What stands in the way of this name, as the line he reads; '' when nothing does.
  const refused = async () => {
    const name = nameOf(), slug = slugOf(), same = sameCourse();
    if (!name) return 'Γράψε πρώτα το όνομα του μαθήματος.';
    if (!slug) return 'Το όνομα χρειάζεται τουλάχιστον ένα γράμμα.';
    if (same) return 'Υπάρχει ήδη μάθημα με αυτό το όνομα («' + same.title + '»).';
    // A folder of that name that is not among his courses (it has no course.md): found now, not after the request is spent.
    if (await desktop.fs.exists(state.ws + '/my/courses/' + slug).catch(() => false)) return 'Υπάρχει ήδη μάθημα με αυτό το όνομα φακέλου (' + slug + '). Δώσε στο νέο ένα όνομα που να ξεχωρίζει.';
    return '';
  };
  const asked = async () => {
    const name = nameOf();
    err.textContent = '';
    const no = await refused();
    if (!page.isConnected) return;
    if (no) { err.textContent = no; return; }
    ask.disabled = true;
    try {
      let guide;
      try { guide = await desktop.fs.readFile(state.ws + '/docs/teaching.md', 'utf8'); } catch (e) { throw halt('Ο οδηγός του χώρου μελέτης για το πώς διδάσκεται κάθε μάθημα (docs/teaching.md) δεν διαβάστηκε. Πρόσθεσε το μάθημα από το Claude:'); }
      const got = readTeaching(await screenAsk(wait, 'Το Claude γράφει πώς θα διδάσκεται το μάθημα', teachingPrompt(name, oneLine(m.exam), guide)));
      if (!page.isConnected) return;
      m.teaching = got.text; m.entry = got.entry;
      drawSection();
    } catch (e) {
      if (!page.isConnected) return;
      err.textContent = askSaid(e, 'Γράψε πώς θα διδάσκεται') + (e && e.code === 'cancelled' ? '' : ' Αλλιώς πρόσθεσέ το από το Claude, με τη φράση: «' + say() + '»');
    }
    ask.disabled = false;
  };
  ask.addEventListener('click', asked);
  // The section as Claude wrote it, for him to read and to reword: what stands in the box when he saves is what is saved.
  const drawSection = () => {
    section.textContent = '';
    ask.textContent = m.teaching === undefined ? 'Γράψε πώς θα διδάσκεται' : 'Γράψε το ξανά';
    ask.className = m.teaching === undefined ? 'primary' : 'quiet';
    if (m.teaching === undefined) return;
    const area = node('textarea', { class: 'field', id: 'course-teaching', rows: '7', 'aria-label': 'Πώς διδάσκεται αυτό το μάθημα' });
    area.value = m.teaching;
    area.addEventListener('input', () => { m.teaching = area.value; });
    const saved = node('div', { class: 'error', id: 'course-saved', 'aria-live': 'polite' });
    const save = node('button', { class: 'primary', type: 'button', id: 'make-start', text: 'Αποθήκευση του μαθήματος' });
    save.addEventListener('click', async () => {
      if (!sectionLines(m.teaching).length) { saved.textContent = 'Η ενότητα είναι κενή. Γράψε έστω μία γραμμή, ή πάτησε «Γράψε το ξανά».'; return; }
      // The name may have changed since the section was asked for: it is checked again, and the folder is named from it as it is now.
      const no = await refused();
      if (!page.isConnected) return;
      if (no) { saved.textContent = no; return; }
      const slug = slugOf();
      save.disabled = true; saved.textContent = '';
      let note = '';
      try { note = await makeCourse({ name: nameOf(), slug: slug, lecturer: oneLine(m.lecturer), exam: oneLine(m.exam), teaching: m.teaching }); }
      catch (e) { if (page.isConnected) { saved.textContent = e && e.said ? e.said : 'Το μάθημα δεν φτιάχτηκε (' + errText(e) + ').'; save.disabled = false; } return; }
      await libraryMoved();
      if (state.make !== m) return;                // he has moved on meanwhile
      if (m.then) { await openMake(Object.assign({}, m.then, { course: slug, from: m.from })); }
      else await show(slug, 'lectures');
      el('bar-note').textContent = 'Το μάθημα «' + nameOf() + '» είναι έτοιμο.' + (note ? ' ' + note : '');
    });
    section.append(node('div', { class: 'choice' }, [node('h2', { text: 'Πώς διδάσκεται αυτό το μάθημα' }),
      node('p', { class: 'note', text: 'Το έγραψε το Claude από τον οδηγό του χώρου μελέτης' + (m.entry ? ' (από όσα γράφει για: ' + m.entry + ')' : '') + '. Έτσι θα γράφονται οι σημειώσεις και οι απαντήσεις σε αυτό το μάθημα. Διάβασέ το και άλλαξε ό,τι θέλεις: αποθηκεύεται όπως το αφήσεις εδώ, και αργότερα το αλλάζεις λέγοντάς το στο Claude.' }), area]),
      node('div', { class: 'box' }, [node('h2', { text: 'Τι θα γίνει' }),
        line('Θα φτιαχτεί ο φάκελος του μαθήματος (my/courses/' + (slugOf() || '…') + ') με τέσσερα αρχεία: τα στοιχεία του μαθήματος, το γλωσσάρι, το «Τι κρατάω» και το περίγραμμα. Το μάθημα θα προστεθεί και στο προφίλ σου (my/profile.md). Τίποτα άλλο δικό σου δεν αλλάζει.')]),
      node('div', { class: 'row' }, [save]), saved);
  };
  page.append(node('div', { class: 'choice' }, [input('Όνομα μαθήματος', 'course-name', 'name', 'π.χ. Φαρμακολογία Ι'), input('Διδάσκων/ουσα (αν θέλεις)', 'course-lecturer', 'lecturer'), input('Πώς εξετάζεται (αν θέλεις)', 'course-exam', 'exam', 'π.χ. γραπτά, ερωτήσεις ανάπτυξης'),
    node('p', { class: 'note', text: 'Με το όνομα, το Claude γράφει σε τρεις έως πέντε γραμμές με ποια σειρά θα σου εξηγείται κάθε θέμα του μαθήματος (ένα αίτημα, από το πλάνο σου). Το βλέπεις και το αλλάζεις πριν αποθηκευτεί οτιδήποτε.' })]),
    wait, node('div', { class: 'row' }, [ask]), err, section);
  drawSection();
}


// ----- «Διαγραφή»: one page of a lecture, or the whole lecture, to the computer's Trash -----
// The only thing the app takes away of his, and only on two presses: the first turns the control into one line that says
// what will go and where, with «Ναι, στον Κάδο» and «Άκυρο» (the window has no confirm box of its own). Nothing is ever
// deleted: the one file, or the lecture's folder, is moved with shell.trashItem, where he can get it back. When it
// cannot go there, nothing has changed and one line says so. Not offered while anything is being made or a request
// waits (Study.isBusy). A lecture's row in course.md is taken out only after its folder is in the Trash; the course's
// glossary, outline, «Τι κρατάω», practice files and films are left as they are (docs/formats.md, "What the study app writes").
const BIN_NOT = 'η θέση που ζητήθηκε δεν είναι μέσα στον φάκελο αυτής της διάλεξης';
// The path that goes: the lecture's folder (file: null) or one of the six files a lecture's switch shows, directly in
// it. Built from the library's two names and checked before every call, as written (plain names: no separator, no «..»,
// nothing hidden) and as the computer resolves it (links followed): exactly that name under the course's lectures/.
async function binPath(c, l, file) {
  const plain = s => typeof s === 'string' && !!s && !/[\/\\]/.test(s) && !s.includes('..') && !s.startsWith('.');
  const whole = p => String(p).replace(/\\/g, '/').replace(/\/+$/, '');
  if (!state.ws || !c || !l || !plain(c.slug) || !plain(l.slug) || (file !== null && !Object.values(PART_FILE).includes(file))) throw new Error(BIN_NOT);
  const lectures = state.ws + '/my/courses/' + c.slug + '/lectures', at = lectures + '/' + l.slug + (file === null ? '' : '/' + file);
  if (l.path !== lectures + '/' + l.slug) throw new Error(BIN_NOT);
  const [base, real] = await Promise.all([desktop.fs.realpath(lectures), desktop.fs.realpath(at)]);
  if (whole(real) !== whole(base) + '/' + l.slug + (file === null ? '' : '/' + file)) throw new Error(BIN_NOT);
  return at;
}
// course.md without the row of this lecture in «Διαλέξεις», every other line as it was. The row is the one that links the
// lecture's folder; where none does, the one row with its number that links nothing, unless another lecture has that number.
function lectureRowOut(md, l, others) {
  const lines = md.split('\n'), r = sectionRange(lines.map(k => k.replace(/\r$/, '')), 'Διαλέξεις');
  if (!r) return md;
  const rows = [];
  for (let i = r.start + 1; i < r.end; i += 1) if (/^\s*\|/.test(lines[i])) rows.push(i);
  let at = rows.find(i => lectureLink(lines[i]) === l.slug);
  if (at === undefined && /^\d+$/.test(String(l.number))) { const bare = rows.filter(i => isLectureRow(l.number)(lines[i]) && !lectureLink(lines[i])); if (bare.length === 1 && !others.some(k => Number(k.number) === Number(l.number))) at = bare[0]; }
  if (at === undefined) return md;
  lines.splice(at, 1);
  return lines.join('\n');
}
// What the question says will go, in his words (never a file name).
const BIN_PART = (key, parts) => {
  const back = ' Από εκεί μπορείς να ';
  if (key === 'board') return 'Ο πίνακας της διάλεξης θα πάει στον Κάδο του υπολογιστή.' + back + 'τον φέρεις πίσω.';
  if (key === 'revision') return 'Το φύλλο επανάληψης της διάλεξης θα πάει στον Κάδο του υπολογιστή.' + back + 'το φέρεις πίσω.';
  // The notes are called what their page of the switch is called: «οι σύντομες σημειώσεις», or plainly «οι σημειώσεις».
  const named = 'Οι ' + ((parts.find(p => p[0] === key) || [])[1] || 'Σημειώσεις').toLowerCase() + ' της διάλεξης θα πάνε στον Κάδο του υπολογιστή.' + back + 'τις φέρεις πίσω.';
  if (key !== 'notes') return named;
  // notes.md: the lecture stays; what the switch shows beside the notes is shown only while there are notes (core-3.js, lectureParts)
  const more = parts.some(p => VERSIONS.some(v => v[0] === p[0])), board = parts.some(p => p[0] === 'board'), rest = more && board ? 'Οι άλλες εκδοχές τους και ο πίνακας της διάλεξης μένουν στον φάκελό της' : more ? 'Οι άλλες εκδοχές τους μένουν στον φάκελο της διάλεξης'
    : board ? 'Ο πίνακας της διάλεξης μένει στον φάκελό της' : '';
  return named + ' Η διάλεξη μένει, με τις διαφάνειές της.'
    + (rest ? ' ' + rest + ', αλλά εδώ ' + (more ? 'θα φανούν' : 'θα φανεί') + ' ξανά μόνο όταν η διάλεξη έχει πάλι σημειώσεις.' : '');
};
// The whole lecture: what its folder holds is named (his PDF, when it came as one; notes, when it has some). The films he read
// from its slides are filed in the course's xrays/, not in the lecture, and stay.
const BIN_LECTURE = l => {
  const has = [l.pdf ? 'το PDF της' : '', l.ready ? 'οι διαφάνειες' : 'οι διαφάνειές της', l.ready ? 'οι σημειώσεις της' : ''].filter(Boolean);
  return 'Όλη η διάλεξη (' + (has.length > 1 ? has.slice(0, -1).join(', ') + ' και ' : '') + has[has.length - 1] + ') θα πάει στον Κάδο του υπολογιστή. Το γλωσσάρι, το περίγραμμα, όσα κράτησες, η εξάσκησή σου και οι ακτινογραφίες που έχεις διαβάσει μένουν.';
};
const BIN_FAILED = e => 'Δεν μπήκε στον Κάδο: ' + errText(e).replace(/[.\s]+$/, '') + '. Δεν άλλαξε τίποτα.';
let binUp = null, binKeys = false;          // the controls of the lecture on screen; whether Escape is listened for
// A run started or ended (drawMaking): the controls leave or come back.
function binRedraw() { if (binUp && binUp.busy !== !!Study.isBusy()) binUp.draw(); }
// After something went: the library is read again and the lecture (or, when it is gone, its course) is shown.
async function binShow(course, lecture) {
  let lib = null;
  try { lib = await folder.library(); } catch (e) { /* the folder cannot be read now: the screen that is drawn says so */ }
  if (lib) { state.lib = lib; findIndex = null; Study.emit('library'); }
  await show(course, 'lectures', lecture, lecture ? null : undefined);
}
// { row, foot, show }: «Διαγραφή» under the lecture's switch, for the page that is shown (show(key, there) says which,
// and whether its file is there); «Διαγραφή της διάλεξης» at the foot of the lecture.
function binControls(c, l, parts) {
  const row = node('div', { class: 'row binrow' }), foot = node('div', { class: 'row binrow binfoot' });
  const st = { part: 'notes', there: false, asking: null, working: false, line: { part: '', lecture: '' }, busy: false };
  const focus = id => { const b = row.querySelector('#' + id) || foot.querySelector('#' + id); if (b) b.focus({ preventScroll: true }); };       // for the keyboard: the question opens on «Άκυρο»
  const cancel = () => { if (st.working || !st.asking) return; const key = st.asking; st.asking = null; draw(); focus('bin-' + key); };
  const failed = (key, e) => { st.working = false; st.asking = null; st.line[key] = BIN_FAILED(e); draw(); };
  const go = { part: async () => {
    const key = st.part;
    try { await desktop.shell.trashItem(await binPath(c, l, PART_FILE[key])); } catch (e) { return failed('part', e); }
    if (chosenPart(c.slug, l.slug) === key) choosePart(c.slug, l.slug, null);       // the lecture opens on its notes again
    await binShow(c.slug, l.slug);
  }, lecture: async () => {
    try { await desktop.shell.trashItem(await binPath(c, l, null)); } catch (e) { return failed('lecture', e); }
    // The folder is in the Trash. Now, and only now, its row leaves course.md: read at this moment, that one line taken
    // out, written back; never written after a read that failed.
    let left = '';
    try {
      const file = c.path + '/course.md', before = await desktop.fs.readFile(file, 'utf8'), after = lectureRowOut(before, l, (c.lectures || []).filter(k => k !== l));
      if (after !== before) await desktop.fs.writeFile(file, after, 'utf8');
    } catch (e) { left = 'Η διάλεξη ' + l.number + ' είναι στον Κάδο του υπολογιστή, αλλά η γραμμή της στον κατάλογο διαλέξεων του μαθήματος δεν μπόρεσε να σβηστεί (' + errText(e) + '). Πες το στο Claude, μέσα στον φάκελο μελέτης, για να την τακτοποιήσει.'; }
    // What the app kept for itself about this lecture: the page it opened on, notes half written, a run that had stopped in it.
    choosePart(c.slug, l.slug, null);
    const drafts = storedDrafts(); if (drafts) storeDrafts(drafts.filter(d => d.dir !== l.path));
    if (making && making.state !== 'running' && making.dir === l.path) { making = null; drawMaking(); }
    await binShow(c.slug, null);
    if (left) el('bar-note').textContent = left;
  } };
  const press = (text, fn, kind, id) => node('button', Object.assign({ class: (kind || 'quiet') + ' small', type: 'button', text: text, on: { click: fn } }, id ? { id: id } : {}, st.working ? { disabled: '' } : {}));
  function draw() {
    st.busy = !!Study.isBusy();
    if (st.busy && !st.working) st.asking = null;
    row.textContent = ''; foot.textContent = '';
    if (st.busy && !st.working) return;
    for (const [box, key, label, on] of [[row, 'part', 'Διαγραφή', st.there], [foot, 'lecture', 'Διαγραφή της διάλεξης', true]]) {
      if (!on) continue;
      if (st.asking === key) box.append(node('div', { class: 'binask', role: 'group', id: 'bin-ask' }, [node('span', { text: key === 'part' ? BIN_PART(st.part, parts) : BIN_LECTURE(l) }),
        press('Ναι, στον Κάδο', () => { if (st.working || Study.isBusy()) return draw(); st.working = true; draw(); go[key](); }, 'quiet', 'bin-yes'), press('Άκυρο', cancel, 'quiet', 'bin-no')]));
      else box.append(press(label, () => { if (st.working) return; st.line = { part: '', lecture: '' }; st.asking = key; draw(); focus('bin-no'); }, 'quiet', 'bin-' + key));
      if (st.line[key]) box.append(node('p', { class: 'note', role: 'status', text: st.line[key] }));
    }
  }
  if (!binKeys) { binKeys = true; document.addEventListener('keydown', e => { if (e.key === 'Escape' && binUp) binUp.cancel(); }); }
  binUp = { draw: draw, cancel: cancel, get busy() { return st.busy; } };
  draw();
  return { row: row, foot: foot, show(key, there) { st.part = key; st.there = !!there; if (!st.working) { st.asking = null; st.line.part = ''; } draw(); } };
}
