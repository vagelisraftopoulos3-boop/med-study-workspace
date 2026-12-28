// ----- Questions, from any screen, as a conversation (uses the viewer's own Claude plan; hidden where that is not available) -----
function today() { const d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
const bytes = s => new TextEncoder().encode(s).length;
// The whole request has a size limit, and Greek takes two bytes a letter: cut what does not fit and say so.
function fit(text, room) {
  if (room <= 0) return '';
  if (bytes(text) <= room) return text;
  let t = text;
  while (t && bytes(t) > room) t = t.slice(0, Math.floor(t.length * 0.9));
  return t + '\n\n[Το υπόλοιπο δεν χώρεσε.]';
}
// How much of his own text three of the requests take. What is over is cut for the request (fit), and he is told when
// the run ends: a page written from a text without its end must not pass for one written from all of it.
const ROOM = { sheetNotes: 110000, closing: 150000, courseNotes: 200000 };
const slideFile = (l, n) => 'slides/p' + String(Number(n)).padStart(l.pages > 999 ? 4 : 3, '0') + '.png';
const knownSlide = (l, n) => Number(n) >= 1 && (!l.pages || Number(n) <= l.pages);

// Turn the plain «(σ. 14)» references of an answer about one lecture into slide links.
// prefix is '' beside the notes and 'lectures/<slug>/' in learnings.md; tag names the lecture there («Δ07 »).
function linkSlides(text, l, prefix, tag) {
  return text.replace(/\(σ\.\s*(\d[\d\s,–-]*)\)/g, (m, list) => '(' + list.replace(/\d+/g, n => knownSlide(l, n) ? '[' + tag + 'σ. ' + Number(n) + '](' + prefix + slideFile(l, n) + ')' : 'σ. ' + Number(n)) + ')');
}
// The same for an answer about a whole course, whose references name the lecture: «(Δ07 σ. 14)».
function linkCourse(text, c) {
  return text.replace(/\(Δ\s*(\d+)[\s,]*σ\.\s*(\d[\d\s,–-]*)\)/g, (m, num, list) => {
    const l = (c.lectures || []).find(x => Number(x.number) === Number(num));
    if (!l) return m;
    return '(' + list.replace(/\d+/g, n => knownSlide(l, n) ? '[Δ' + l.number + ' σ. ' + Number(n) + '](lectures/' + l.slug + '/' + slideFile(l, n) + ')' : 'σ. ' + Number(n)) + ')';
  });
}

// What a question is about depends on the screen he is on. Each such place has its own conversation, and the label over
// the box says what an answer there is made from.
const PAGE_SAYS = { glossary: 'γλωσσάρι', learnings: '«Τι κρατάω»', outline: 'περίγραμμα', revision: 'φύλλο επανάληψης του μαθήματος' };
const PAGE_HEAD = { glossary: 'Γλωσσάρι του μαθήματος', learnings: 'Τι κρατάω (η δική του σελίδα)', outline: 'Περίγραμμα του μαθήματος', revision: 'Φύλλο επανάληψης όλου του μαθήματος' };
// The page of a lecture that is on screen, as the label and the answer name it (nothing for notes.md).
const partSays = key => key === 'revision' ? ' · φύλλο επανάληψης' : key === 'board' ? ' · πίνακας διάλεξης' : VERSIONS.some(v => v[0] === key) ? ' · ' + VERSIONS.find(v => v[0] === key)[1] + ' σημειώσεις' : '';
function scope() {
  const c = course();
  if (!c) return { kind: 'all', label: 'όλα τα μαθήματά σου · μόνο από τα περιγράμματα' };
  if (state.item && state.tab === 'xrays') {
    const x = (c.xrays || []).find(k => k.slug === state.item);
    if (x) return { kind: 'xray', c: c, x: x, label: c.title + ' · ακτινογραφία' };
  }
  if (state.item && state.tab === 'lectures') {
    const l = (c.lectures || []).find(k => k.slug === state.item);
    if (l && l.ready !== false) return { kind: 'lecture', c: c, l: l, label: c.title + ' · Διάλεξη ' + l.number + partSays(state.part) };
  }
  if (state.item && state.tab === 'books') {
    const at = String(state.item).split('/'), b = (c.books || []).find(k => k.slug === at[0]), ch = b && b.chapters.find(k => k.slug === at[1]);
    if (ch) return { kind: 'chapter', c: c, b: b, ch: ch, label: c.title + ' · ' + b.title + ' · κεφάλαιο ' + ch.slug };
  }
  // The course pages that are one file: the glossary, «Τι κρατάω», the outline, the revision sheet of the course.
  if (!state.item && state.style === null && PAGE_SAYS[state.tab] && tabsOf(c).some(t => t[0] === state.tab)) return { kind: 'page', c: c, tab: state.tab, label: c.title + ' · ' + PAGE_SAYS[state.tab] };
  return { kind: 'course', c: c, label: c.title };
}
const scopeKey = sc => [sc.kind, sc.c ? sc.c.slug : '', sc.l ? sc.l.slug : sc.x ? sc.x.slug : sc.ch ? sc.b.slug + '/' + sc.ch.slug : sc.tab || ''].join('|');
// The Latin words a place gets in the name of an exported file.
const placeName = sc => sc.kind === 'all' ? 'ola-ta-mathimata' : sc.c.slug + (sc.l ? '-' + sc.l.slug : sc.x ? '-aktinografia-' + (filmNumber(sc.x) || sc.x.slug)
  : sc.ch ? '-' + sc.b.slug + '-kefalaio-' + sc.ch.slug : sc.tab ? '-' + (TAB_NAME[sc.tab] || sc.tab) : '');
const plain = md => md.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1');   // links become their text, so the model does not copy them
const optional = async path => { try { return await source.text(path); } catch (e) { return ''; } };

// The same for an answer about a book chapter: «(σ. 214)» is the page printed in the book. pages maps each printed page
// that the chapter's notes cite to its file (pagesOf); a page the notes never cite stays plain text.
function linkPages(text, pages, prefix, tag) {
  return text.replace(/\(σ\.\s*(\d[\d\s,–-]*)\)/g, (m, list) => '(' + list.replace(/\d+/g, n => pages && pages[Number(n)] ? '[' + tag + 'σ. ' + Number(n) + '](' + prefix + pages[Number(n)] + ')' : 'σ. ' + Number(n)) + ')');
}
function pagesOf(md) {
  const out = {};
  for (const m of String(md || '').matchAll(/\[σ\.\s*(\d+)\]\((pages\/[^)\s]+\.(?:png|jpe?g|webp|gif))\)/gi)) out[Number(m[1])] = m[2];
  return out;
}
// A lecture named alone, «(Δ07)», opens that lecture's notes.
const linkLectures = (text, c) => text.replace(/\(Δ\s*(\d+)\)/g, (m, num) => {
  const l = (c.lectures || []).find(x => Number(x.number) === Number(num));
  return l && l.ready !== false ? '([Δ' + l.number + '](lectures/' + l.slug + '/notes.md))' : m;
});
// How the plain references of an answer become links, by place: show() for the screen (links relative to «base»), keep()
// for the course's «Τι κρατάω» page (links relative to the course folder).
function refsFor(sc) {
  if (sc.kind === 'lecture') return { base: sc.l.path + '/notes.md', show: t => linkSlides(t, sc.l, '', ''), keep: t => linkSlides(t, sc.l, 'lectures/' + sc.l.slug + '/', 'Δ' + sc.l.number + ' ') };
  if (sc.kind === 'chapter') return { base: sc.ch.path + '/notes.md', show: t => linkPages(t, sc.ch.pageOf, '', ''), keep: t => linkPages(t, sc.ch.pageOf, 'books/' + sc.b.slug + '/chapters/' + sc.ch.slug + '/', 'Βιβλίο ') };
  if (sc.kind === 'xray') return { base: sc.c.path + '/outline.md', show: t => t, keep: t => t + '\n(Ακτινογραφία: [' + sc.x.title.replace(/[\[\]]/g, '') + '](xrays/' + sc.x.slug + '/read.md))' };
  if (sc.c) { const both = t => linkLectures(linkCourse(t, sc.c), sc.c); return { base: sc.c.path + '/outline.md', show: both, keep: both }; }
  return { base: 'library.json', show: t => t, keep: t => t };
}
// «Εκτός του υλικού σου:» and «Μόνο AI, μη επιβεβαιωμένο:» open a paragraph of their own, also where an answer ran them
// into the sentence before: what does not come from his slides is never blended into what does. (A mention inside
// quotes, a list mark or a table cell is left as it is. A table row is never cut: the line the label stands on is
// looked at, not only the one character before it, or the rest of the table, which is his material, would follow the
// label as a paragraph of pipes. A label on the line under a table's last row does get its empty line, or it would be
// drawn as one more row.)
const APART = /([^\n])[ \t]*\n?[ \t]*((?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):)/g;
const apart = text => String(text).replace(APART, (m, before, label, off, s) => {
  const at = off + m.length - label.length, line = s.lastIndexOf('\n', at - 1) + 1;
  if (/^[ \t]*\|/.test(s.slice(line, at))) return m;
  if (/[«"“(\-*>|]/.test(before) && !(before === '|' && line > off)) return m;
  return before + '\n\n' + label;
});

const COMMON_RULES = [
  'Είσαι ο συμμελετητής ενός φοιτητή Ιατρικής. Απάντησε στα ελληνικά, σύντομα και καθαρά.',
  'Απάντησε ΜΟΝΟ από το υλικό του που ακολουθεί.',
  'Ό,τι δεν προέρχεται από το υλικό γράψ’ το σε ξεχωριστή παράγραφο που αρχίζει με «Εκτός του υλικού σου:».',
  'Αν το υλικό δεν απαντά στην ερώτηση, πες το καθαρά. Μην επινοείς.',
  'Για ό,τι δεν γράφει το υλικό του μη μιλάς με βεβαιότητα: πες ότι είναι γενική γνώση και ότι εξετάζεται σε όσα γράφουν οι διαφάνειες του διδάσκοντα. Αν το υλικό του και η γενική γνώση διαφωνούν, δείξε και τα δύο· μη «διορθώνεις» το υλικό του.',
  'Βλέπεις μόνο τις διαφάνειες και τις σημειώσεις του. Δεν ξέρεις τι είπε ή τι τόνισε ο διδάσκων στο μάθημα, ούτε τι θα ζητηθεί στις εξετάσεις· αν σε ρωτήσει κάτι τέτοιο, πες το, και πες μόνο τι κάνουν εμφανές οι ίδιες οι διαφάνειες (έντονα γράμματα, χρώμα, πλαίσιο).',
  'Αν η ερώτηση δεν έχει σχέση με το υλικό του, με την Ιατρική ή με τις σπουδές του, απάντησε με δυο λόγια, ολόκληρη μέσα σε παράγραφο που αρχίζει με «Εκτός του υλικού σου:» και χωρίς παραπομπή σε διαφάνεια.',
  'Αν ζητήσει πίνακα, γράψε πίνακα Markdown μόνο με όσα γράφει το υλικό του· ένα κελί που το υλικό δεν συμπληρώνει μένει «—». Διαγράμματα και εικόνες δεν φτιάχνεις.',
  'Αν η ερώτηση αρχίζει με απόσπασμα μέσα σε « », είναι κομμάτι που διάλεξε από τη σελίδα που βλέπει: η ερώτηση είναι γι’ αυτό.',
  'Αν σου δοθεί εικόνα ακτινογραφίας ή άλλης απεικόνισης (ΗΚΓ, CT, MRI, υπέρηχος, ιστολογία), η λεζάντα της πηγής είναι η σωστή απάντηση· ό,τι διαβάζεις εσύ από την εικόνα γράφεται σε ξεχωριστή παράγραφο που αρχίζει με «Μόνο AI, μη επιβεβαιωμένο:», ποτέ ως διάγνωση και χωρίς ποσοστά βεβαιότητας. Για κάθε τέτοιο εύρημα πες τι θα το επιβεβαίωνε ή θα το απέκλειε, και ότι όσα δεν αναφέρεις δεν αποκλείονται. Τη θέση τη λες «αριστερά/δεξιά της εικόνας»· την πλευρά του ασθενούς τη λες μόνο αν το υλικό γράφει (γραμμή «side-marker») σε ποια άκρη βρίσκεται ο δείκτης πλευράς, ποτέ από δική σου ανάγνωση του δείκτη. Το ίδιο ισχύει για κάθε εικόνα που πρόσθεσε ο ίδιος στην ερώτηση.',
];
const PAGE_RULES = {
  glossary: 'Έχεις το γλωσσάρι του μαθήματος και το περίγραμμά του. Για έναν όρο δώσε την απόδοση, τη σημείωση και την πηγή του όπως τα γράφει το γλωσσάρι· την πηγή γράψ’ τη σε παρένθεση ακριβώς έτσι: (Δ07 σ. 9), ως απλό κείμενο. Αν ένας όρος σημειώνεται ως «απόδοση του AI», πες το. Για ό,τι λέει μόνο το περίγραμμα γράψε σκέτη τη διάλεξη, π.χ. (Δ07).',
  learnings: 'Έχεις τη σελίδα «Τι κρατάω» του μαθήματος: όσα σημείωσε ο ίδιος με αστέρι, οι απαντήσεις που κράτησε, οι διορθώσεις και όσα τον δυσκόλεψαν. Απάντησε από αυτά και γράψε την παραπομπή που έχει κάθε σημείο σε παρένθεση ακριβώς έτσι: (Δ07 σ. 21), ως απλό κείμενο. Μην παρουσιάζεις ως δικό του κάτι που δεν έχει κρατήσει ο ίδιος.',
  outline: 'Έχεις το περίγραμμα του μαθήματος. Πες σε ποια διάλεξη καλύπτεται αυτό που ρωτά, γράφοντας τη διάλεξη σε παρένθεση, π.χ. (Δ07), και ό,τι λέει το περίγραμμα γι’ αυτό. Για λεπτομέρειες πες του να ανοίξει εκείνη τη διάλεξη και να ρωτήσει εκεί.',
  revision: 'Έχεις το φύλλο επανάληψης όλου του μαθήματος και το περίγραμμά του. Απάντησε από αυτά και γράψε σε παρένθεση τη διάλεξη από την οποία είναι κάθε σημείο, π.χ. (Δ07). Για λεπτομέρειες πες του να ανοίξει εκείνη τη διάλεξη και να ρωτήσει εκεί.',
};
function rulesFor(sc) {
  const cite = sc.kind === 'lecture' ? 'Μετά από κάθε ισχυρισμό γράψε τη διαφάνεια σε παρένθεση, π.χ. (σ. 14), ως απλό κείμενο και όχι ως σύνδεσμο.'
    : sc.kind === 'course' ? 'Μετά από κάθε ισχυρισμό γράψε τη διάλεξη και τη διαφάνεια σε παρένθεση, ακριβώς έτσι: (Δ07 σ. 14), ως απλό κείμενο και όχι ως σύνδεσμο. Αριθμό διαφάνειας γράφεις μόνο αν τον βλέπεις στις σημειώσεις που ακολουθούν· για ό,τι προέρχεται μόνο από το περίγραμμα γράψε σκέτη τη διάλεξη, π.χ. (Δ07), και πες του ότι για λεπτομέρειες χρειάζεται να ανοίξει εκείνη τη διάλεξη.'
    : sc.kind === 'all' ? 'Έχεις μόνο τα περιγράμματα των μαθημάτων του. Πες σε ποιο μάθημα και ποια διάλεξη καλύπτεται αυτό που ρωτά, και ό,τι λένε τα περιγράμματα γι’ αυτό. Για λεπτομέρειες πες του να ανοίξει εκείνη τη διάλεξη και να ρωτήσει εκεί.'
    : sc.kind === 'chapter' ? 'Έχεις τις σημειώσεις του από ένα κεφάλαιο βιβλίου. Μετά από κάθε ισχυρισμό γράψε τη σελίδα του βιβλίου σε παρένθεση, όπως τη γράφουν οι σημειώσεις, π.χ. (σ. 214), ως απλό κείμενο και όχι ως σύνδεσμο.'
    : sc.kind === 'page' ? PAGE_RULES[sc.tab]
    : 'Απάντησε με βάση την ανάγνωση αυτής της εικόνας που ακολουθεί. Η ενότητα «Από τη λεζάντα» είναι η σωστή απάντηση· αν γράφει «Δεν υπάρχει λεζάντα.», επιβεβαιωμένη απάντηση δεν υπάρχει και πες το.';
  return COMMON_RULES.concat([cite]).join('\n');
}

// Gather his material for the question, within the room there is. Returns the text and what it covers.
async function material(sc, q, room, signal) {
  if (sc.kind === 'lecture') {
    // The question is about the page of the lecture that is on screen: its notes in the length he is reading, or the
    // board. On the revision sheet it is the sheet first, then the notes the sheet was made from.
    const key = state.item === sc.l.slug && state.part ? state.part : 'notes';
    const shown = key !== 'notes' ? plain(await optional(sc.l.path + '/' + PART_FILE[key])) : '';
    const sheet = key === 'revision' ? shown : '';
    const notes = shown && !sheet ? shown : plain(await source.text(sc.l.path + '/notes.md'));
    const head = '# Μάθημα: ' + sc.c.title + '\n# Διάλεξη ' + sc.l.number + ': ' + sc.l.title + '\n\n'
      + (sheet ? '## Φύλλο επανάληψης\n' + fit(sheet, Math.floor(room / 3)) + '\n\n' : '') + '## ' + (shown && key === 'board' ? 'Πίνακας της διάλεξης' : 'Σημειώσεις') + '\n';
    const full = await optional(sc.l.path + '/digest.md');
    if (!sc.l.films) sc.l.films = filmPages(full);        // the published copy: which slides hold a film is read here, with the digest
    const digest = fit(full, room - bytes(head) - bytes(notes) - 200);
    return { text: head + fit(notes, room - bytes(head)) + (digest ? '\n\n## Τι γράφει κάθε διαφάνεια\n' + digest : ''), from: sc.c.title + ' · Διάλεξη ' + sc.l.number + (shown ? partSays(key) : '') };
  }
  if (sc.kind === 'xray') {
    const read = await source.text(sc.x.path + '/read.md');
    return { text: '# Μάθημα: ' + sc.c.title + '\n\n' + fit(read, room - 200), from: sc.label };
  }
  if (sc.kind === 'chapter') {
    const raw = await source.text(sc.ch.path + '/notes.md'), notes = plain(raw);
    sc.ch.pageOf = pagesOf(raw);
    const head = '# Μάθημα: ' + sc.c.title + '\n# Βιβλίο: ' + sc.b.title + '\n# Κεφάλαιο ' + sc.ch.slug + ': ' + sc.ch.title + '\n\n## Σημειώσεις του κεφαλαίου\n';
    // What each page of the chapter says is on the computer only: the published copy lists no digest of a chapter.
    const digest = state.mode === 'folder' ? fit(await optional(sc.ch.path + '/digest.md'), room - bytes(head) - bytes(notes) - 200) : '';
    return { text: head + fit(notes, room - bytes(head)) + (digest ? '\n\n## Τι γράφει κάθε σελίδα\n' + digest : ''), from: sc.label };
  }
  if (sc.kind === 'page') {
    const page = plain(await optional(sc.c.path + '/' + TAB_FILE[sc.tab]));
    const head = '# Μάθημα: ' + sc.c.title + '\n\n## ' + PAGE_HEAD[sc.tab] + '\n';
    const body = page.trim() ? fit(page, room - bytes(head) - 200) : '(Αυτή η σελίδα δεν έχει ακόμη περιεχόμενο.)';
    const outline = sc.tab === 'outline' ? '' : fit(plain(await optional(sc.c.path + '/outline.md')), room - bytes(head) - bytes(body) - 400);
    return { text: head + body + (outline ? '\n\n## Περίγραμμα του μαθήματος\n' + outline : ''), from: sc.label };
  }
  if (sc.kind === 'all') {
    let text = '', left = room;
    for (const c of state.lib.courses) {
      const part = '# Μάθημα: ' + c.title + '\n' + fit(await optional(c.path + '/outline.md'), Math.floor(room / Math.max(1, state.lib.courses.length)) - 200) + '\n\n';
      if (bytes(part) > left) break;
      text += part; left -= bytes(part);
    }
    return { text: text, from: 'τα περιγράμματα των μαθημάτων σου' };
  }
  // A whole course: all its notes if they fit; otherwise first find the lectures that matter for this question.
  const c = sc.c, ready = (c.lectures || []).filter(l => l.ready !== false);
  const outline = await optional(c.path + '/outline.md');
  const head = '# Μάθημα: ' + c.title + '\n\n## Περίγραμμα\n' + fit(outline, Math.floor(room / 4)) + '\n\n';
  const notes = [];
  for (const l of ready) notes.push({ l: l, text: '## Διάλεξη ' + l.number + ': ' + l.title + '\n' + plain(await optional(l.path + '/notes.md')) + '\n\n' });
  let chosen = notes;
  if (bytes(head) + notes.reduce((n, x) => n + bytes(x.text), 0) > room) {
    chosen = [];
    try {
      const pick = await state.sample('Ένας φοιτητής ρωτά για το μάθημα «' + c.title + '». Οι ερωτήσεις του με τη σειρά (η τελευταία είναι η τωρινή):\n' + state.turns.slice(-2).map(t => t.q).concat([q]).join('\n')
        + '\n\nΟι διαλέξεις του μαθήματος:\n' + ready.map(l => l.number + ': ' + l.title).join('\n')
        + '\n\nΤο περίγραμμα του μαθήματος:\n' + fit(outline, 60000)
        + '\n\nΓράψε ΜΟΝΟ τους αριθμούς των διαλέξεων (το πολύ τρεις) που χρειάζονται για να απαντηθεί η τωρινή ερώτηση, χωρισμένους με κόμμα, π.χ. 03, 07. Αν καμία δεν ταιριάζει, γράψε 0.', { cache: false, signal: signal });
      const wanted = (pick.text.match(/\d+/g) || []).map(Number);
      chosen = notes.filter(x => wanted.includes(Number(x.l.number))).slice(0, 3);
    } catch (e) {
      // Only when Claude gave no answer to this step does the question go on with the outline alone. Any other failure
      // (the usage limit, too many requests, signed out, permission withdrawn) is his to see: no second request follows it.
      if ((signal && signal.aborted) || !e || !['refused', 'empty_completion'].includes(e.code)) throw e;
      chosen = [];
    }
  }
  let text = head, left = room - bytes(head);
  const used = [];
  for (const x of chosen) {
    const part = fit(x.text, left);
    if (!part) break;
    text += part; left -= bytes(part); used.push(x.l.number);
  }
  const from = used.length === ready.length && ready.length ? c.title + ' (όλες οι διαλέξεις)'
    : used.length ? c.title + ' · ' + (used.length === 1 ? 'διάλεξη ' : 'διαλέξεις ') + used.join(', ')
    : c.title + ' (μόνο το περίγραμμα)';
  return { text: text, from: from };
}

// The pictures of the screen that go with a question: the film of an X-ray's page, and the slide, book page or picture
// that is open beside the page. says: how the label and the answer name it. seen: how the question names it to the
// model. film: a radiograph or another diagnostic image, whose reading by the AI is never confirmed.
function pagePictures(sc) {
  const out = [], own = sc.kind === 'xray' && sc.x.image ? sc.x.path + '/' + sc.x.image : '';
  if (own) out.push({ path: own, says: '', seen: 'την εικόνα αυτής της ακτινογραφίας', film: true });
  const p = state.slide;
  if (!p || p === own) return out;
  const m = /\/p(\d+)\.[a-z]+$/i.exec(p), l = m && slideLecture(p), b = m && !l ? slideBook(p) : null, n = m ? Number(m[1]) : 0;
  if (l) {
    const here = sc.kind === 'lecture' && sc.l === l;
    out.push({ path: p, says: 'τη διαφάνεια ' + n + (here ? '' : ' της διάλεξης ' + l.number), seen: 'την εικόνα της διαφάνειας ' + n + (here ? ' αυτής της διάλεξης' : ' της διάλεξης ' + l.number) + ', που έχω ανοιχτή',
      film: sc.kind === 'xray' || (l.films || []).some(f => f.n === n) });
  } else if (b) {
    const printed = n - b.offset, page = printed > 0 ? String(printed) : n + ' του PDF';
    out.push({ path: p, says: 'τη σελίδα ' + page, seen: 'την εικόνα της σελίδας ' + page + ' του βιβλίου, που έχω ανοιχτή', film: false });
  } else out.push({ path: p, says: 'την ανοιχτή εικόνα', seen: 'την εικόνα που έχω ανοιχτή', film: sc.kind === 'xray' || /\/zoom\//.test(p) || (!!state.make && state.make.kind === 'film') });       // a cut-out may be a film shown without its caption; on the screen that reads a film, the picture beside it is that film
  return out;
}

// Keep an answer on the course's "what I keep" page, under its own heading (desktop app only). Format: docs/formats.md.
// linked is the answer with its references already written as links relative to the course folder.
async function keepAnswer(c, q, linked) {
  const file = c.path + '/learnings.md';
  // Each paragraph stays on its own indented line, so «Εκτός του υλικού σου:» is never run into what comes from his slides
  // (and the same for what the AI read off a picture, «Μόνο AI, μη επιβεβαιωμένο:»). The label is set apart by the same
  // rule as on screen (apart), so a table row or a quoted mention is not cut here either.
  const lines = apart(linked.trim()).split(/\n+/).map(s => s.replace(/^#+\s*/, '').trim()).filter(Boolean);
  // A blank line before that paragraph, because a single line break is not a new paragraph when the page is shown. And
  // one above and below a table, which is a table only as a block of its own: when the answer starts with one, the
  // entry's first line ends at the dash and the table starts under it.
  const row = s => s.startsWith('|'), label = /^(?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):/;
  const entry = '- (' + today() + ') **' + q.replace(/\s+/g, ' ').trim() + '** —'
    + lines.map((s, i) => (!i ? (row(s) ? '\n\n  ' : ' ') : row(s) !== row(lines[i - 1]) || label.test(s) ? '\n\n  ' : '\n  ') + s).join('') + (lines.length ? '' : ' ') + '\n';
  const head = '## Απαντήσεις που κράτησα';
  // Start a new page only when there is none. A read that fails throws and is shown: his page is never rebuilt from nothing.
  let md;
  if (await desktop.fs.exists(file)) md = await desktop.fs.readFile(file, 'utf8');
  else md = '# Τι κρατάω: ' + c.title + '\n\n';
  const at = md.indexOf(head);
  if (at < 0) md = md.replace(/\s*$/, '\n\n') + head + '\n' + entry;
  else { const end = md.indexOf('\n', at); const cut = end < 0 ? md.length : end + 1; md = md.slice(0, cut) + (end < 0 ? '\n' : '') + entry + md.slice(cut); }
  await desktop.fs.writeFile(file, md, 'utf8');
}

// ----- The conversation of each place, kept in the page's own storage (no file): coming back to a lecture shows what he
// asked there before. Bounded: the last CHAT_TURNS turns of a place, the CHAT_PLACES places he asked in most recently. -----
// A turn: { q, a, from, when } and, if needed, with (what went along: «μαζί με τη διαφάνεια 17»), film (a diagnostic
// image or a picture of his own was sent), cut ('short': hit the length limit; 'broken': failed part-way; 'stopped': he
// stopped it), kept (the day he kept it). Pictures themselves are never stored.
const CHATS = 'med-study-chats', CHAT_TURNS = 30, CHAT_PLACES = 60, CHAT_SENT = 3;      // CHAT_SENT: the turns that go along with a new question
// All conversations together stay under this many characters: the page's storage is one space (about five million), and
// what else is kept there is small and his own: the notes being written, a film's draft with the reading he typed, his place.
const CHAT_CHARS = 2000000;
let chatMem = null;         // the conversations, held here for this session when the page's storage cannot be written
let chatClock = 0;
// Whether the page's own storage keeps anything at all, tried once when the page starts: in some frames it is missing or
// refuses every call. The page works without it, and what it says about what is kept has to be true there too.
const storageWorks = (() => { try { const k = 'med-study-probe'; localStorage.setItem(k, '1'); localStorage.removeItem(k); return true; } catch (e) { return false; } })();
// The second sentence of an empty conversation: where what he asks is kept.
const keptSays = () => !storageWorks ? 'Εδώ οι συζητήσεις δεν μπορούν να αποθηκευτούν: ό,τι ρωτάς μένει μόνο μέχρι να κλείσεις, και την επόμενη φορά ξεκινάς από την αρχή.'
  : chatMem ? 'Ο χώρος αποθήκευσης σε αυτή τη συσκευή γέμισε: ό,τι ρωτάς από εδώ και πέρα μένει μόνο μέχρι να κλείσεις.'
  : 'Ό,τι ρωτάς σε μια σελίδα μένει σε αυτή τη συσκευή και το βρίσκεις ξανά όταν γυρίσεις σε αυτήν.';
function chatsAll() {
  if (chatMem) return chatMem;
  try { const all = JSON.parse(localStorage.getItem(CHATS)); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch (e) { return {}; }
}
function loadChat(key) {
  const rec = chatsAll()[key];
  const turns = rec && Array.isArray(rec.turns) ? rec.turns.filter(t => t && typeof t.q === 'string' && typeof t.a === 'string' && t.q && t.a).slice(-CHAT_TURNS) : [];
  return { turns: turns, open: !!(rec && rec.open) && turns.length > 0 };
}
// Store the conversation of the place on screen as it stands now, and drop what is over the bounds: the oldest turns of
// this place, the places he has not asked in for longest. If the storage is full, older places go first.
function storeChat() {
  const key = dockScope, all = chatsAll();
  if (!key) return;
  if (state.turns.length > CHAT_TURNS) state.turns.splice(0, state.turns.length - CHAT_TURNS);
  if (state.turns.length) all[key] = { at: (chatClock = Math.max(Date.now(), chatClock + 1)), open: chatOpen, turns: state.turns };
  else delete all[key];
  const keys = Object.keys(all).sort((a, b) => ((all[b] && all[b].at) || 0) - ((all[a] && all[a].at) || 0));
  for (const k of keys.splice(CHAT_PLACES)) delete all[k];
  // Over the size: the places he has not asked in for longest go first, never the one on screen.
  let size = JSON.stringify(all).length;
  while (size > CHAT_CHARS && keys.length && keys[keys.length - 1] !== key) {
    const k = keys.pop();
    size -= JSON.stringify(k).length + JSON.stringify(all[k]).length + 1;
    delete all[k];
  }
  if (chatMem) return;
  for (;;) {
    try { localStorage.setItem(CHATS, JSON.stringify(all)); return; }
    catch (e) {
      const oldest = keys.pop();
      if (!oldest || oldest === key) { chatMem = all; return; }      // no room, or no storage at all: it stays in memory until the window closes
      delete all[oldest];
    }
  }
}

// The bar at the bottom of every screen, and the panel it opens into.
let dockScope = '', asking = null;   // asking: the question in flight, so that a change of screen can stop it
let chatOpen = false, chatUndo = null;      // chatUndo: the conversation «Νέα συζήτηση» has just cleared, until he asks again or leaves
const PIC_NOTE = 'Ό,τι διάβασε το AI από εικόνα είναι «' + AI_LABEL + '»: υποθέσεις προς έλεγχο, όχι διάγνωση.';
const CUT_SAYS = { short: '(Η απάντηση κόπηκε· ρώτα πιο συγκεκριμένα.)', broken: 'Η απάντηση διακόπηκε εδώ.', stopped: 'Τη σταμάτησες εδώ.' };
const whole = t => !t.cut || t.cut === 'short';       // an answer Claude finished (possibly at its length limit)

function showLog(open) {
  chatOpen = !!open;
  const log = el('dock-log'), t = el('dock-toggle');
  log.hidden = !chatOpen; el('chat-head').hidden = !chatOpen;
  el('dock').classList.toggle('open', chatOpen); el('main').classList.toggle('chat', chatOpen);
  t.hidden = !(state.turns.length || chatOpen);
  t.textContent = chatOpen ? 'Σύμπτυξη' : 'Άνοιγμα συζήτησης';
  t.setAttribute('aria-expanded', String(chatOpen));
}
// One turn as Markdown, for an export: the question (as a heading in a whole conversation), where the answer came from,
// the answer with its references, and the notes that belong to it.
function turnMd(t, refs, heading) {
  const one = t.q.replace(/\s+/g, ' ').trim(), head = one.length > 140 ? one.slice(0, 140) + '…' : one;
  const out = [];
  if (heading) out.push(heading + head);
  if (!heading || head !== one || /\n/.test(t.q.trim())) out.push('**Ερώτηση:** ' + t.q.trim().replace(/\n+/g, '  \n'));
  out.push('*Απάντηση από: ' + t.from + (t.with ? ' · ' + t.with : '') + (t.when ? ' · ' + t.when : '') + '*');
  out.push(refs.show(apart(t.a)) + (t.cut === 'short' ? '\n\n' + CUT_SAYS.short : ''));
  if (t.cut && t.cut !== 'short') out.push('*' + CUT_SAYS[t.cut] + '*');
  return out.join('\n\n');
}
const filmLines = (sc, turns) => sc.kind === 'xray' || turns.some(t => t.film) ? XRAY_NOTICE : null;       // what travels with anything about a film
function answerDoc(t, sc, refs) {
  const one = t.q.replace(/\s+/g, ' ').trim();
  return { title: 'Απάντηση: ' + (one.length > 90 ? one.slice(0, 90) + '…' : one), md: turnMd(t, refs, ''), base: refs.base, name: 'apantisi-' + placeName(sc), lines: filmLines(sc, [t]) };
}
function chatDoc(sc) {
  const refs = refsFor(sc);
  return { title: 'Συζήτηση: ' + sc.label, md: ['Από την εφαρμογή μελέτης · ' + today()].concat(state.turns.map(t => turnMd(t, refs, '## '))).join('\n\n'), base: refs.base,
    name: 'syzitisi-' + placeName(sc), lines: filmLines(sc, state.turns) };
}
// The answer alone, as text: what «Αντιγραφή» copies. Made at once, so that copying starts inside the press.
const answerText = (t, sc) => apart(t.a).trim() + (t.cut === 'short' ? '\n\n' + CUT_SAYS.short : '') + (filmLines(sc, [t]) ? '\n\n' + XRAY_NOTICE.join(' ') : '') + '\n';

// A turn of the conversation as it stands on screen: the question, where the answer came from, the answer with
// references he can press, and what he can do with it.
function turnNode(t, sc) {
  const refs = refsFor(sc), out = node('div', { class: 'answer' });
  const kids = [node('p', { class: 'q', text: t.q }), node('p', { class: 'who', text: 'Απάντηση από: ' + t.from + (t.with ? ' · ' + t.with : '') }), out];
  renderMarkdown(out, refs.show(apart(t.a)) + (t.cut === 'short' ? '\n\n' + CUT_SAYS.short : ''), refs.base);
  if (t.cut && t.cut !== 'short') kids.push(node('p', { class: 'note', text: CUT_SAYS[t.cut] }));
  if (t.film || sc.kind === 'xray') kids.push(node('p', { class: 'note', text: PIC_NOTE }));
  if (whole(t)) {
    const said = node('span', { class: 'note said', role: 'status', text: t.kept ? 'Το κράτησες στις ' + t.kept + '.' : '' });
    const acts = node('div', { class: 'row acts' });
    if (state.mode === 'folder' && sc.c) {
      const keep = node('button', { class: 'quiet', type: 'button', text: 'Κράτα', title: 'Μπαίνει στο «Τι κρατάω» του μαθήματος', on: { click: async () => {
        keep.disabled = true; said.textContent = '';
        try {
          // An answer that stopped at the length limit is kept with the same mark it has on screen, on a line of its own.
          await keepAnswer(sc.c, t.q, refs.keep(t.a) + (t.cut === 'short' ? '\n' + CUT_SAYS.short : '') + (t.film && sc.kind !== 'xray' ? '\n(' + PIC_NOTE + ')' : ''));
          t.kept = today(); storeChat();
          said.textContent = 'Μπήκε στο «Τι κρατάω» του μαθήματος.';
        } catch (e) { keep.disabled = false; said.textContent = 'Δεν αποθηκεύτηκε: ' + errText(e); }
      } } });
      acts.append(keep);
    }
    acts.append(node('button', { class: 'quiet', type: 'button', text: 'Αντιγραφή', on: { click: () => {
      // Started inside the press itself: copying is allowed only from one.
      let going; try { going = navigator.clipboard.writeText(answerText(t, sc)); } catch (e) { going = Promise.reject(e); }
      going.then(() => { said.textContent = 'Αντιγράφηκε.'; }, () => { said.textContent = 'Δεν αντιγράφηκε.'; });
    } } }));
    if (state.mode === 'folder') acts.append(exporter(answerDoc(t, sc, refs)));      // elsewhere «Εξαγωγή» could only copy, which the button beside it does
    acts.append(said);
    kids.push(acts);
  }
  return node('div', { class: 'turn' }, kids);
}
// What stands over the conversation: «Εξαγωγή» of all of it and «Νέα συζήτηση».
function chatHead(sc) {
  const out = el('chat-out'); out.textContent = '';
  if (state.turns.length) out.append(exporter(chatDoc(sc)));
  el('chat-new').hidden = !state.turns.length;
  el('chat-said').textContent = chatUndo ? 'Η συζήτηση αυτής της σελίδας σβήστηκε.' : '';
  el('chat-undo').hidden = !chatUndo;
}
function drawChat(sc) {
  const log = el('dock-log'); log.textContent = '';
  for (const t of state.turns) log.append(turnNode(t, sc));
  if (state.slide) markSlide();         // references to the slide that is open are lit in the answers too
  if (!state.turns.length) log.append(node('p', { class: 'empty', text: 'Δεν έχεις ρωτήσει ακόμη κάτι εδώ. ' + keptSays() }));
  chatHead(sc);
}
function newChat() {
  if (!state.turns.length) return;
  if (asking) { asking.abort(); asking = null; busy(false); }
  chatUndo = { key: dockScope, turns: state.turns };
  state.turns = []; storeChat(); drawChat(scope()); showLog(true);
}
function undoNewChat() {
  if (!chatUndo || chatUndo.key !== dockScope || state.turns.length) return;
  state.turns = chatUndo.turns; chatUndo = null;
  storeChat(); drawChat(scope()); showLog(true);
  el('dock-log').scrollTop = el('dock-log').scrollHeight;
}

// Up to three quiet suggestions over the box, by place. Pressing one writes it into the box and sends nothing; a «…»
// in it is selected, for him to type over. None of them asks what the lecturer stressed or what the exam will ask:
// nobody here can know that.
const HINTS = {
  all: ['Σε ποιο μάθημα και ποια διάλεξη μιλάμε για …;', 'Τι λένε τα περιγράμματά μου για …;'],
  course: ['Σε ποια διάλεξη μιλάμε για …;', 'Σύγκρινε … με … σε πίνακα', 'Τι λένε οι σημειώσεις μου για …;'],
  lecture: ['Εξήγησέ το πιο απλά', 'Βάλ’ το σε πίνακα', 'Τι ξεχωρίζει στις διαφάνειες;'],
  slide: ['Τι γράφει αυτή η διαφάνεια;', 'Εξήγησέ το πιο απλά', 'Πού το λένε αυτό οι σημειώσεις μου;'],
  board: ['Πώς συνδέονται αυτά τα θέματα;', 'Εξήγησέ μου το βήμα …', 'Βάλ’ το σε πίνακα με στήλες'],       // on the page of the board, «πίνακας» alone would read as the board
  sheet: ['Εξήγησέ το πιο απλά', 'Σε ποια διαφάνεια είναι αυτό;', 'Πες το με δυο λόγια'],
  xray: ['Τι ελέγχω συστηματικά σε αυτή την προβολή;', 'Τι λέει η λεζάντα που δεν είδα εγώ;', 'Τι θα επιβεβαίωνε αυτό που βλέπω;'],
  glossary: ['Τι σημαίνει ο όρος …;', 'Ποια είναι η διαφορά ανάμεσα σε … και …;', 'Ποιοι όροι είναι απόδοση του AI;'],
  learnings: ['Τι έχω κρατήσει για …;', 'Μάζεψε όσα με δυσκόλεψαν', 'Ποιες διορθώσεις έχω σημειώσει;'],
  outline: ['Σε ποια διάλεξη μιλάμε για …;', 'Πώς δένουν οι διαλέξεις μεταξύ τους;'],
  revision: ['Εξήγησέ το πιο απλά', 'Από ποια διάλεξη είναι αυτό;', 'Πες το με δυο λόγια'],
  chapter: ['Εξήγησέ το πιο απλά', 'Βάλ’ το σε πίνακα', 'Σε ποια σελίδα του βιβλίου είναι αυτό;'],
};
const hintSet = sc => sc.kind === 'lecture' ? (state.slide ? 'slide' : state.part === 'board' ? 'board' : state.part === 'revision' ? 'sheet' : 'lecture') : sc.kind === 'page' ? sc.tab : sc.kind;
// The box grows with what is in it, up to a few lines.
function grow() { const box = el('ask-text'); box.style.height = 'auto'; if (box.value) box.style.height = Math.min(box.scrollHeight + 2, 140) + 'px'; }
function useHint(text) {
  const box = el('ask-text'), had = box.value.replace(/\s+$/, '');
  box.value = had ? had + '\n' + text : text;
  const gap = box.value.indexOf('…', had ? had.length + 1 : 0), end = box.value.length;
  box.focus(); box.setSelectionRange(gap >= 0 ? gap : end, gap >= 0 ? gap + 1 : end);
  grow(); el('ask-error').textContent = '';
}
function drawHints(sc, quiet) {
  const box = el('ask-hints'), set = quiet ? 'none' : hintSet(sc);
  if (box.dataset.set === set) return;
  box.dataset.set = set; box.textContent = '';
  for (const t of (HINTS[set] || []).slice(0, 3)) box.append(node('button', { class: 'tab small', type: 'button', text: t, on: { click: () => useHint(t) } }));
}

