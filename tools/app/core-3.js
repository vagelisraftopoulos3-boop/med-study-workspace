// ----- New files (desktop app only): they go to the inbox of the study folder; Claude turns them into notes. -----
// The sentences he pastes into Claude. They name the course and the file or lecture, so that Claude does not have to ask.
// The course goes in as «…» in the nominative: the page cannot decline a Greek course name.
const inCourse = c => c ? ' στο μάθημα «' + c.title + '»' : '';
const SAY = {
  notes: (file, c) => 'Νέα διάλεξη' + inCourse(c) + ': αρχείο «' + file + '». Φτιάξε σημειώσεις.',
  film: (file, c) => 'Δες μαζί μου αυτή την ακτινογραφία' + inCourse(c) + ': αρχείο «' + file + '».',
  resume: (l, c) => 'Συνέχισε τη διάλεξη ' + l.number + inCourse(c) + '.',
  slide: (l, c, f) => 'Δες μαζί μου την ' + (f.kind === 'xray' ? 'ακτινογραφία' : 'εικόνα') + ' από τη διάλεξη ' + l.number + ', διαφάνεια ' + f.n + ',' + inCourse(c) + '.',
};

// A sentence to paste into Claude and the button that copies it. «actions» is the row of buttons under the sentence:
// another way of doing the same thing (making the notes or reading the film here, inside the app) belongs in that row.
function phrase(text) {
  const said = node('p', { class: 'phrase', text: text });
  const done = node('span', { class: 'note', 'aria-live': 'polite' });
  const copy = () => navigator.clipboard.writeText(said.textContent).then(() => { done.textContent = 'Αντιγράφηκε. Επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης.'; }, () => { done.textContent = 'Δεν αντιγράφηκε· γράψε τη με το χέρι.'; });
  const actions = node('div', { class: 'row' }, [node('button', { class: 'quiet', type: 'button', text: 'Αντιγραφή της φράσης', on: { click: copy } }), done]);
  return { box: node('div', { class: 'stack' }, [said, actions]), actions: actions, copy: copy, set: t => { said.textContent = t; done.textContent = ''; } };
}

// Save files into my/inbox. Nothing there is ever replaced: a name that is taken gets a number.
async function addFiles(files) {
  const out = { saved: 0, notes: [], gone: false };
  if (!(await isWorkspace(state.ws))) { out.gone = true; return out; }     // never rebuild my/inbox where the folder used to be
  for (const f of files) {
    if (!/\.(pdf|png|jpe?g)$/i.test(f.name)) { out.notes.push('Δέχομαι PDF και εικόνες (PNG, JPEG). Το «' + f.name + '» δεν προστέθηκε.'); continue; }
    try {
      const dir = state.ws + '/my/inbox';
      await desktop.fs.mkdir(dir, { recursive: true });
      const safe = f.name.replace(/[\/\\:]/g, '-');
      let name = safe, n = 1;
      while (await desktop.fs.exists(dir + '/' + name)) { n += 1; name = safe.replace(/(\.[^.]+)$/, ' (' + n + ')$1'); }
      await desktop.fs.writeFile(dir + '/' + name, new Uint8Array(await f.arrayBuffer()));
      out.saved += 1;
    } catch (e) { out.notes.push('Το «' + f.name + '» δεν αποθηκεύτηκε: ' + errText(e)); }
  }
  return out;
}
// Files dropped anywhere in the window, or chosen in the picker: save them and take him to the list of what waits.
async function takeFiles(files) {
  if (state.mode !== 'folder' || !state.lib || el('ws-path') || !files.length) return;
  el('bar-note').textContent = 'Αποθήκευση…';
  const r = await addFiles(files);
  if (r.gone) { el('bar-note').textContent = ''; reload(); return; }          // the folder went away: reload() says so
  if (r.saved) {
    try { state.lib.inbox = await folder.files(state.ws + '/my/inbox'); } catch (e) { /* the next refresh lists them */ }
    await show(null);
    const box = el('view').querySelector('.waiting'); if (box) box.scrollIntoView({ block: 'nearest' });
  }
  const line = el('drop-msg');          // Home has its own line under the drop zone; on another screen the bar says it
  if (line) el('bar-note').textContent = '';
  (line || el('bar-note')).textContent = r.notes.join(' ');
}

function dropZone() {
  const wrap = node('div');
  const zone = node('div', { class: 'drop', tabindex: '0', role: 'button', 'aria-label': 'Πρόσθεσε αρχεία: σύρε τα εδώ ή πάτησε για να διαλέξεις' });
  const pick = node('input', { type: 'file', id: 'pick-files', multiple: '', accept: '.pdf,image/png,image/jpeg', hidden: '' });
  zone.append(txt('Σύρε εδώ, ή οπουδήποτε στο παράθυρο, ένα PDF διάλεξης ή μια ακτινογραφία. Ή πάτησε για να διαλέξεις αρχείο.'));
  const msg = node('div', { class: 'error', id: 'drop-msg', 'aria-live': 'polite' });
  zone.addEventListener('click', () => pick.click());
  zone.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick.click(); } });
  pick.addEventListener('change', () => { takeFiles([...pick.files]); pick.value = ''; });
  zone.addEventListener('dragover', e => { e.preventDefault(); zone.classList.add('over'); });
  zone.addEventListener('dragleave', () => zone.classList.remove('over'));
  zone.addEventListener('drop', () => zone.classList.remove('over'));          // the window's own listener saves the files
  wrap.append(zone, pick, msg);

  // What waits in the inbox. Each file gets the exact sentence for Claude: he picks the course and copies it.
  const waiting = (title, files, say, lines, make, film) => {
    const box = node('div', { class: 'box waiting' });
    box.append(node('h2', { text: title }));
    for (const t of lines) box.append(node('p', { text: t }));
    if (film) box.append(node('p', { class: 'makehere seehere', text: 'Ή πάτησε «Διάβασέ τη εδώ» σε μια ακτινογραφία: τη διαβάζετε μέσα στην εφαρμογή, με την ίδια σειρά. Πρώτα κοιτάς εσύ, μετά η γνωστή απάντηση, τελευταία η ανάγνωση του AI.' }));
    if (make) box.append(node('p', { class: 'makehere', text: 'Ή πάτησε «Φτιάξε σημειώσεις εδώ» σε ένα PDF: τις φτιάχνει η ίδια η εφαρμογή, με αιτήματα στο Claude από το πλάνο σου. Πριν ξεκινήσει σου λέει πόσα.' }));
    for (const f of files) {
      const courses = state.lib.courses;
      let chosen = courses.length === 1 ? courses[0] : null;
      const ph = phrase(say(f, chosen));
      const group = node('div', { class: 'chips', role: 'group', 'aria-label': 'Μάθημα για το αρχείο ' + f }, [node('span', { class: 'note', text: 'Μάθημα:' })]);
      for (const c of courses) {
        const b = node('button', { class: 'tab small', type: 'button', 'aria-pressed': String(c === chosen), text: c.title });
        b.addEventListener('click', () => {
          chosen = chosen === c ? null : c;
          group.querySelectorAll('button').forEach(x => x.setAttribute('aria-pressed', String(x === b && !!chosen)));
          ph.set(say(f, chosen));
        });
        group.append(b);
      }
      // The same thing done here, inside the app: beside «Αντιγραφή της φράσης» (a PDF only; photographs of slides go through the chat).
      if (make && /\.pdf$/i.test(f)) ph.actions.insertBefore(makeButton('Φτιάξε σημειώσεις εδώ', { kind: 'new', file: f, get course() { return chosen ? chosen.slug : null; } }), ph.actions.lastChild);
      // A film that waits is read here the same way, step by step: he looks, then the known answer, then the AI.
      if (film && /\.(png|jpe?g)$/i.test(f)) ph.actions.insertBefore(filmButton({ file: f, get course() { return chosen ? chosen.slug : null; } }), ph.actions.lastChild);
      box.append(node('div', { class: 'stack waitfile' }, [node('b', { text: f })].concat(courses.length ? [group] : [], [ph.box])));
    }
    return box;
  };
  const inbox = (state.lib && state.lib.inbox) || [];
  const isImage = f => /\.(png|jpe?g)$/i.test(f);
  const images = inbox.filter(isImage), others = inbox.filter(f => !isImage(f));
  if (others.length) wrap.append(waiting('Περιμένουν να γίνουν σημειώσεις', others, SAY.notes,
    ['Οι σημειώσεις φτιάχνονται στο Claude. Διάλεξε το μάθημα, αντίγραψε τη φράση και επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης. Μόλις τελειώσει, οι σημειώσεις εμφανίζονται στο μάθημά τους.'], true));
  if (images.length) wrap.append(waiting('Εικόνες που περιμένουν', images, SAY.film, [
    'Αν είναι ακτινογραφία, αντίγραψε τη φράση της και επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης. Θα τη διαβάσετε μαζί και μετά εμφανίζεται στις «Ακτινογραφίες» του μαθήματος.',
    'Αν είναι φωτογραφίες διαφανειών, γράψε στο Claude: «Νέα διάλεξη από τις φωτογραφίες που έβαλα, φτιάξε σημειώσεις.»',
  ], false, true));
  return wrap;
}

// «Στις διαφάνειές σου»: the slides of this course that hold a radiograph or another diagnostic image, by lecture, so that
// he can see what there is to practise on. Only lecture and page are shown: opening the slide here would show him the
// caption before he has looked. A film he has already read with Claude opens its filed read instead.
async function filmList(box, c) {
  const groups = [];
  for (const l of c.lectures || []) {
    if (!l.films) l.films = filmPages(await optional(l.path + '/digest.md'));       // the published copy: read when the tab opens
    if (l.films.length) groups.push(l);
  }
  for (const x of c.xrays || []) if (!x.src) x.src = filmSource(await optional(x.path + '/read.md'), x.path);
  if (!groups.length || !box.isConnected) return;
  const filed = (l, f) => (c.xrays || []).find(x => x.src.image === l.path + '/' + slideFile(l, f.n) || (x.src.lecture === Number(l.number) && x.src.page === f.n));
  box.append(node('h2', { class: 'sec', text: 'Στις διαφάνειές σου' }), node('p', { class: 'note', style: 'margin:0 0 14px', text: state.mode === 'folder'
    ? 'Διαφάνειες με ακτινογραφία ή άλλη απεικόνιση. Πάτησε μία για να αντιγραφεί η φράση της· επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης, και τη διαβάζετε μαζί: πρώτα κοιτάς εσύ, μετά η λεζάντα.'
    : 'Διαφάνειες με ακτινογραφία ή άλλη απεικόνιση. Τις διαβάζετε μαζί στο Claude του υπολογιστή σου.' }));
  for (const l of groups) {
    const chips = node('div', { class: 'chips' }), group = node('div', { class: 'films' }, [node('h3', { text: 'Διάλεξη ' + l.number + ' · ' + l.title }), chips]);
    // The sentence of the film he pressed appears under the films of its lecture (desktop app only: on the iPad there is nowhere to paste it).
    const ph = phrase(''), panel = node('div', { hidden: '' }, [ph.box]);
    if (state.mode === 'folder') group.append(panel);
    for (const f of l.films) {
      const label = 'Δ' + l.number + ' σ. ' + f.n + (f.kind === 'xray' ? '' : ' · άλλη απεικόνιση'), x = filed(l, f);
      // A reading he left half-way here (its draft) comes before the filed read: a slide with two films has both.
      const o = { course: c.slug, lecture: l.slug, page: f.n, fkind: f.kind }, mid = state.mode === 'folder' && !!filmDrafts()[filmKey(o)];
      if (x && !mid) chips.append(node('button', { class: 'tab small done', type: 'button', text: label + ' · τη διαβάσατε', on: { click: () => show(c.slug, 'xrays', x.slug) } }));
      else if (state.mode !== 'folder') chips.append(node('span', { class: 'tab small', text: label }));
      else {
        const b = node('button', { class: 'tab small', type: 'button', 'aria-pressed': 'false', text: label + (mid ? ' · στη μέση' : '') });
        b.addEventListener('click', () => {
          chips.querySelectorAll('[aria-pressed]').forEach(k => k.setAttribute('aria-pressed', String(k === b)));
          ph.set(SAY.slide(l, c, f)); panel.hidden = false; ph.copy();
          // The same thing done here, inside the app, beside «Αντιγραφή της φράσης».
          ph.actions.querySelectorAll('.seehere').forEach(k => k.remove());
          ph.actions.insertBefore(filmButton(o), ph.actions.lastChild);
        });
        chips.append(b);
      }
    }
    box.append(group);
  }
}

async function renderLecture(view, c) {
  const l = (c.lectures || []).find(x => x.slug === state.item);
  if (!l) return show(c.slug, 'lectures');
  el('crumb').textContent = c.title + ' › Διάλεξη ' + l.number;
  // The lecture's buttons live in the bar that stays on top, so that they are in reach wherever he is in the notes.
  const bar = el('bar-slot');
  bar.append(node('button', { class: 'tab', type: 'button', on: { click: () => show(c.slug, 'lectures') } }, [txt('‹ ' + c.title)]));
  if (state.mode === 'folder') {
    if (l.pdf) bar.append(node('button', { class: 'tab', type: 'button', text: 'Άνοιγμα του PDF', on: { click: () => desktop.shell.openPath(l.path + '/source.pdf').catch(() => {}) } }));
    if (l.pages) bar.append(node('button', { class: 'tab', type: 'button', text: 'Διαφάνειες', on: { click: () => openSlide(l.path + '/' + slideFile(l, 1), 'σ. 1') } }));
  }
  const out = node('span', { class: 'row' }); bar.append(out);      // «Εξαγωγή» of the page that is shown
  Study.fill('lecture.bar', bar, { course: c, lecture: l });         // after it: what is registered for a lecture (ext.js)
  // Everything goes into one block of this drawing: if he has moved on before the file is read, it lands nowhere.
  const page = node('div'), body = node('div'); view.append(page);
  // notes.md is read first: its «Μορφή:» line says in which length it is written, and so which further versions are shown.
  let fresh = null;
  try { fresh = await source.text(l.path + '/notes.md'); } catch (e) { /* no notes yet: said below */ }
  if (!page.isConnected) return;
  // A lecture with more than its notes shows a switch: its notes in each further length that exists, «Πίνακας διάλεξης»
  // and the revision sheet. The switch redraws only this block: the lecture stays the same screen (same question bar,
  // same open slide). The version of the notes, or the board, that he chose is what this lecture opens on next time.
  const parts = lectureParts(l, fresh);
  const tabs = node('div', { class: 'tabs', role: 'tablist', 'aria-label': 'Σελίδες αυτής της διάλεξης' });
  for (const [key, label] of parts) {
    tabs.append(node('button', { class: 'tab', type: 'button', role: 'tab', text: label, 'data-part': key, on: { click: async () => {
      if ((state.part || 'notes') === key) return;
      state.part = key === 'notes' ? null : key;
      if (key !== 'revision') choosePart(c.slug, l.slug, state.part);       // the sheet is a visit, not a choice of how to read the lecture
      await draw(); el('read').scrollTop = 0; savePlace();
    } } }));
  }
  if (parts.length > 1) page.append(tabs);
  // One more version of the notes, or the board, written here from the digest (a lecture whose slides have all been read).
  // Under the switch and not in the bar on top: the bar stays as low as it was.
  if (state.mode === 'folder' && l.ready && l.digested) page.append(node('div', { class: 'row makehere makerow' }, [makeButton('Φτιάξε άλλη εκδοχή', { kind: 'remake', course: c.slug, lecture: l.slug }, 'quiet small'), remakeButton(c, l),
    makeButton(l.revision ? 'Φτιάξε ξανά το φύλλο επανάληψης' : 'Φύλλο επανάληψης', { kind: 'remake', course: c.slug, lecture: l.slug, what: 'revision' }, 'quiet small')]));
  // «Διαγραφή» of the page of the lecture that is shown, and of the lecture itself: the installed app only (more.js).
  const bin = state.mode === 'folder' ? binControls(c, l, parts) : null;
  if (bin) page.append(bin.row);
  page.append(body);
  let drawing = 0;
  const draw = async () => {
    const turn = drawing += 1;
    const part = parts.find(p => p[0] === state.part) || parts[0];
    if (part[0] === 'notes') state.part = null;       // a stored page that is no longer there falls back to the notes
    tabs.querySelectorAll('button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.part === part[0])));
    updateDock();                                     // the bar says which page of the lecture a question is answered from
    const file = l.path + '/' + part[2], read = fresh;
    fresh = undefined;                                // what was read a moment ago serves the first drawing only
    let text = null;
    if (part[0] === 'notes' && read !== undefined) text = read;
    else try { text = await source.text(file); } catch (e) { /* no such file: said below */ }
    if (turn !== drawing || !page.isConnected) return;
    out.textContent = ''; body.textContent = '';
    if (bin) bin.show(part[0], text !== null);
    if (text !== null) {
      renderMarkdown(body, noteVersion(part[0]) ? linkWarnings(text, l) : text, file);
      out.append(exporter({ title: firstHeading(text) || (part[0] === 'notes' ? '' : part[1] + ': ') + l.title, md: text, base: file, name: c.slug + '-' + l.slug + '-' + PART_NAME[part[0]] }));
    } else if (part[0] !== 'notes') {
      body.append(node('h1', { text: l.title }), node('p', { class: 'empty', text: part[0] === 'revision' ? 'Το φύλλο επανάληψης αυτής της διάλεξης δεν είναι διαθέσιμο εδώ.'
        : part[0] === 'board' ? 'Ο πίνακας αυτής της διάλεξης δεν είναι διαθέσιμος εδώ.' : 'Αυτή η εκδοχή των σημειώσεων δεν είναι διαθέσιμη εδώ.' }));
    } else {
      body.append(node('h1', { text: l.title }));
      if (state.mode === 'folder') {
        const ph = phrase(SAY.resume(l, c));
        // The same thing done here, inside the app, beside «Αντιγραφή της φράσης»: it goes on from wherever the lecture stands.
        const mine = making && making.state === 'running' && making.dir === l.path;
        const here = l.pdf && !mine ? (l.read >= l.pages && l.read > 0 ? 'Γράψε τις σημειώσεις εδώ' : l.read > 0 ? 'Συνέχισε εδώ' : 'Φτιάξε σημειώσεις εδώ') : '';       // the button, and the line under the sentence that says what it does
        if (here) ph.actions.insertBefore(makeButton(here, { kind: 'resume', course: c.slug, lecture: l.slug }), ph.actions.lastChild);
        if (mine) body.append(node('div', { class: 'box' }, [node('p', { text: 'Οι σημειώσεις αυτής της διάλεξης φτιάχνονται τώρα, εδώ. Τι γίνεται κάθε στιγμή το γράφει η γραμμή στο επάνω μέρος, όπου είναι και το «Σταμάτα». Στο μεταξύ διαβάζεις ό,τι άλλο θέλεις.' })]));
        else body.append(node('div', { class: 'box' }, [
          node('p', { text: 'Αυτή η διάλεξη δεν έχει ακόμη σημειώσεις. ' + (l.read >= l.pages && l.read > 0 ? 'Οι διαφάνειες έχουν διαβαστεί· μένει να γραφτούν οι σημειώσεις.'
            : l.read > 0 ? 'Η ανάγνωση των διαφανειών έμεινε στη σ. ' + l.read + (l.pages ? ' από ' + l.pages : '') + '.' : 'Το αρχείο της δεν έχει διαβαστεί ακόμη.') }),
          node('p', { text: 'Οι σημειώσεις φτιάχνονται στο Claude. Αντίγραψε τη φράση και επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης:' }),
          ph.box].concat(here ? [node('p', { class: 'makehere', id: 'make-here-says', text: 'Ή πάτησε «' + here + '»: ' + (l.read >= l.pages && l.read > 0 ? 'τις γράφει η ίδια η εφαρμογή' : l.read > 0 ? 'η ίδια η εφαρμογή συνεχίζει από εκεί που έμεινε η ανάγνωση και γράφει τις σημειώσεις' : 'τις φτιάχνει η ίδια η εφαρμογή') + ', με αιτήματα στο Claude από το πλάνο σου. Πριν ξεκινήσει σου λέει πόσα.' })] : [],
          [node('p', { class: 'note', text: 'Μόλις τελειώσει, οι σημειώσεις εμφανίζονται εδώ (πάτησε «Ανανέωση» αν δεν φανούν).' })])));
      } else body.append(node('p', { class: 'empty', text: 'Οι σημειώσεις αυτής της διάλεξης δεν έχουν σταλεί ακόμη.' }));
    }
  };
  await draw();
  // At the end of the notes: the lecture before and the one after.
  const at = c.lectures.indexOf(l), pager = node('div', { class: 'pager' });
  const step = (k, lead) => node('button', { class: 'quiet', type: 'button', on: { click: () => show(c.slug, 'lectures', k.slug) } }, [node('small', { text: lead }), txt('Διάλεξη ' + k.number + ' · ' + k.title)]);
  if (at > 0) pager.append(step(c.lectures[at - 1], '‹ Προηγούμενη'));
  if (at >= 0 && at < c.lectures.length - 1) pager.append(step(c.lectures[at + 1], 'Επόμενη ›'));
  if (pager.childElementCount) page.append(pager);
  if (bin) page.append(bin.foot);
}

// The pages of a lecture, in the order of its switch: [key, label, file]. notes.md is always first. A further version is
// shown only when its length differs from that of notes.md: one of the same length is a leftover of an older style, which
// is neither shown nor removed (docs/formats.md, "Versions of one lecture's notes"). While such versions are shown, the
// first page is named after its own length. («Πίνακας διάλεξης» is the board; «πίνακες» inside notes are tables.)
function lectureParts(l, notes) {
  const parts = [['notes', 'Σημειώσεις', PART_FILE.notes]];
  if (notes !== null) {
    const own = noteLength(notes), more = VERSIONS.filter(v => (l.versions || []).includes(v[0]) && v[1] !== own);
    if (more.length) parts[0][1] = capital(own) + ' σημειώσεις';
    for (const v of more) parts.push([v[0], capital(v[1]) + ' σημειώσεις', PART_FILE[v[0]]]);
    if (l.board) parts.push(['board', 'Πίνακας διάλεξης', PART_FILE.board]);
  }
  if (l.revision) parts.push(['revision', 'Επανάληψη', PART_FILE.revision]);
  return parts;
}

// The two lines on top of the notes that name slides («Δεν διαβάστηκαν καλά», «Δεν μπήκαν στις σημειώσεις») write them
// as plain «σ. N» (docs/formats.md). Here they become references he can press. Only for showing: the file is not changed.
function linkWarnings(md, l) {
  const lines = md.split('\n');
  let inside = false;
  for (let i = 0; i < lines.length && !/^##\s/.test(lines[i]); i += 1) {
    inside = /^>\s*\*\*(Δεν διαβάστηκαν καλά|Δεν μπήκαν στις σημειώσεις):\*\*/.test(lines[i]) || (inside && /^>/.test(lines[i]));
    if (!inside) continue;
    // A reference that is already a link is left as it is; in «σ. 12, 14» and «σ. 2–3» every number becomes one.
    lines[i] = lines[i].replace(/\[[^\]]*\]\([^)]*\)|σ\.\s*(\d+(?:\s*[,–-]\s*\d+)*)/g, (m, list) => list === undefined ? m
      : list.replace(/\d+/g, (n, pos) => (knownSlide(l, n) ? '[' + (pos ? '' : 'σ. ') + Number(n) + '](' + slideFile(l, n) + ')' : (pos ? '' : 'σ. ') + n)));
  }
  return lines.join('\n');
}

async function renderXray(view, c) {
  const x = (c.xrays || []).find(k => k.slug === state.item);
  if (!x) return show(c.slug, 'xrays');
  el('crumb').textContent = c.title + ' › Ακτινογραφία';
  el('bar-slot').append(node('button', { class: 'tab', type: 'button', on: { click: () => show(c.slug, 'xrays') } }, [txt('‹ ' + c.title)]));
  const body = node('div'); view.append(body);
  const file = x.path + '/read.md';
  let text = null;
  try { text = await source.text(file); } catch (e) { /* said below */ }
  if (!body.isConnected) return;                     // he has moved on: this drawing lands nowhere
  if (text === null) { body.append(node('p', { class: 'empty', text: 'Η ανάγνωση αυτής της εικόνας δεν είναι διαθέσιμη εδώ.' })); return; }
  // read.md starts with a few technical key: value lines under its title; they are read here and not shown as they are.
  const tidy = t => t.replace(/^(# .*\n)((?:[a-z-]+: .*\n)+)/, '$1');
  const facts = readFacts(text), name = filmName(x), title = firstHeading(text);
  const said = [['Από', facts.from], ['Προβολή', facts.projection], ['Δείκτης πλευράς', facts['side-marker']]].filter(f => f[1]);
  // What leaves the app keeps the AI's label and the line about learning, whatever the file's own headings say.
  el('bar-slot').append(exporter({ title: title || name, lines: XRAY_NOTICE, base: file, name: c.slug + '-aktinografia-' + (filmNumber(x) || x.slug),
    md: tidy(text).replace(/^(# .*\n)/, (m, head) => head + (said.length ? said.map(f => f[0] + ': ' + f[1]).join(' · ') + '\n' : '')).replace(AI_HEADING, '## ' + AI_LABEL) }));
  // The order of a film is fixed: he looks, then the caption, then the AI. So the picture stands alone and the three
  // parts of the read are closed folds under it, in that order, each opened only when he presses it. A read whose
  // headings are not the three of docs/formats.md (Claude writes this file in the chat too, and a heading can differ by
  // a word) is still closed: every «## » section is a fold, in the file's order, and the one that names the AI keeps
  // its label and its look. Only a read with no section at all has nothing to fold, and is shown as it was written.
  const parts = tidy(text).split(/^## +(.+?)[ \t]*$/m), secs = [];
  for (let i = 1; i < parts.length; i += 2) secs.push({ title: parts[i], body: parts[i + 1].trim() });
  const fixed = [[/^Η δική μου ανάγνωση$/, 'Η δική μου ανάγνωση'], [/^Από τη λεζάντα$/, 'Από τη λεζάντα'], [/^Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο$/, AI_LABEL]]
    .map(f => ({ label: f[1], sec: secs.find(s => f[0].test(s.title)) }));
  const known = !fixed.some(f => !f.sec);
  if (!secs.length) { renderMarkdown(body, tidy(text), file); body.append(node('p', { class: 'note', text: XRAY_NOTICE[1] })); return; }
  body.append(node('h1', { text: name }));
  if (said.length) body.append(node('ul', { class: 'facts' }, said.map(f => node('li', {}, [node('b', { text: f[0] + ': ' }), txt(f[1])]))));
  const picture = x.image ? x.path + '/' + x.image : '';
  if (picture) {
    const img = node('img', { alt: 'Η εικόνα της ακτινογραφίας' });
    const big = node('button', { class: 'film', type: 'button', 'aria-label': 'Άνοιγμα της εικόνας σε μεγάλο μέγεθος, δίπλα', on: { click: () => openSlide(picture, name) } }, [img]);
    // A picture that is not there (the file is gone, or it was listed but not sent to the published copy) takes its button and its line with it.
    const hint = node('p', { class: 'note', style: 'margin:0 0 12px', text: 'Πάτησε την εικόνα για να ανοίξει μεγάλη δίπλα.' });
    const gone = () => { big.remove(); hint.remove(); };
    img.addEventListener('error', gone);
    source.url(picture).then(u => img.setAttribute('src', u), gone);
    body.append(big, hint);
  }
  // What the read says above its first heading (how to speak of the picture), without the title and the picture already shown.
  const above = parts[0].replace(/^# .*\n?/, '').replace(/^!\[[^\]]*\]\(([^)]*)\)[ \t]*$/gm, (m, href) => picture && resolve(file, href) === picture ? '' : m).trim();
  if (above) { const intro = node('div'); renderMarkdown(intro, above, file); body.append(intro); }
  body.append(node('p', { class: 'note', text: 'Κοίταξε πρώτα την εικόνα. Μετά άνοιξε με τη σειρά τη δική σου ανάγνωση, τη λεζάντα και, τελευταία, την ανάγνωση του AI.' }));
  const shut = (label, md, kind, first) => {
    const inner = node('div'); renderMarkdown(inner, md || '—', file);
    return node('details', { class: 'fold' + (kind ? ' ' + kind : '') }, [node('summary', { text: label })].concat(first || [], [inner]));
  };
  // The slide the film was cut from, for whoever wants to see it whole: inside the caption's fold, because the slide shows the caption.
  const src = filmSource(text, x.path), from = src.lecture ? (c.lectures || []).find(l => Number(l.number) === src.lecture) : null;
  const slide = src.image && inMy(src.image) ? src.image : from && knownSlide(from, src.page) ? from.path + '/' + slideFile(from, src.page) : '';
  const extra = [];
  if (title) extra.push(node('p', { class: 'note', text: 'Τίτλος της ανάγνωσης: ' + title }));
  if (slide && slide !== picture) extra.push(node('p', {}, [node('button', { class: 'quiet', type: 'button', text: 'Δες την αρχική διαφάνεια', on: { click: () => openSlide(slide, src.page ? 'σ. ' + src.page : '') } })]));
  if (known) body.append(shut(fixed[0].label, fixed[0].sec.body), shut(fixed[1].label, fixed[1].sec.body, '', extra), shut(fixed[2].label, fixed[2].sec.body, 'ai'));
  // Headings that are not the three: the read's title and the way to the whole slide show the caption, so they go into
  // the fold that names the caption, or nowhere.
  const caption = known ? null : secs.find(s => /λεζάντα/i.test(s.title));
  for (const s of secs) {
    if (known) { if (!fixed.some(f => f.sec === s)) body.append(shut(s.title, s.body)); continue; }      // «Σύγκριση», «Τι κρατάω από αυτή την εικόνα»: they name the findings too
    const ai = /(?:^|[^\p{L}])(?:AI|ΑΙ)(?![\p{L}])/u.test(s.title);          // the word «AI», in Latin letters or in Greek capitals
    body.append(shut(ai ? AI_LABEL : s.title, s.body, ai ? 'ai' : '', s === caption ? extra : null));
  }
  body.append(node('p', { class: 'note', text: XRAY_NOTICE[1] }));
}

// How a film is called on its card and its page: by its number, never by what it shows.
const filmNumber = x => (/^(\d+)/.exec(x.slug) || [, ''])[1];
const filmName = x => 'Ακτινογραφία' + (filmNumber(x) ? ' ' + filmNumber(x) : '');
const AI_LABEL = 'Μόνο AI, μη επιβεβαιωμένο';
const AI_HEADING = /^## +Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο[ \t]*$/m;        // files written so far spell «AI» in Latin or in Greek capitals
// The two sentences that travel with anything about a film that leaves the app (exporter's «lines»).
const XRAY_NOTICE = [
  'Ό,τι διάβασε το AI από την εικόνα είναι «' + AI_LABEL + '»: υποθέσεις προς έλεγχο. Σωστή απάντηση είναι μόνο η λεζάντα της πηγής, όπου υπάρχει.',
  'Για μάθηση· δεν είναι διάγνωση για πραγματικό ασθενή.',
];

// Notes of one book chapter. They read like lecture notes; a page reference opens the book's page beside them.
async function renderChapter(view, c) {
  const at = String(state.item).split('/');
  const b = (c.books || []).find(k => k.slug === at[0]), ch = b && b.chapters.find(k => k.slug === at[1]);
  if (!ch) return show(c.slug, 'books');
  el('crumb').textContent = c.title + ' › ' + b.title;
  const bar = el('bar-slot');
  bar.append(node('button', { class: 'tab', type: 'button', text: '‹ Βιβλία', on: { click: () => show(c.slug, 'books') } }));
  if (state.mode === 'folder' && b.pdf) bar.append(node('button', { class: 'tab', type: 'button', text: 'Άνοιγμα του PDF', on: { click: () => desktop.shell.openPath(b.path + '/source.pdf').catch(() => {}) } }));
  const body = node('div'); view.append(body);
  const file = ch.path + '/notes.md';
  let text = null;
  try { text = await source.text(file); } catch (e) { /* said below */ }
  if (!body.isConnected) return;
  if (text === null) { body.append(node('h1', { text: ch.title }), node('p', { class: 'empty', text: 'Οι σημειώσεις αυτού του κεφαλαίου δεν είναι διαθέσιμες εδώ.' })); return; }
  renderMarkdown(body, text, file);
  bar.append(exporter({ title: firstHeading(text) || ch.title, md: text, base: file, name: c.slug + '-' + b.slug + '-kefalaio-' + ch.slug }));
  // The pages these notes cite, so that «(σ. 214)» in an answer about the chapter opens the book's page; a conversation
  // he had here earlier was drawn before they were known, and is drawn again with them.
  ch.pageOf = pagesOf(text);
  const sc = scope();
  if (sc.ch === ch && scopeKey(sc) === dockScope && state.turns.length && !asking) drawChat(sc);
}

// Letters as he would type them without care: no accents, no capitals, a final sigma like any other.
const fold = s => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/ς/g, 'σ');

