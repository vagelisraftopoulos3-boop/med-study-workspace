// ----- Where he was. Kept in the page's own storage (no file), so that the app reopens on the lecture and place he left. -----
const PLACE = 'med-study-place';
function stored() { try { return JSON.parse(localStorage.getItem(PLACE)) || {}; } catch (e) { return {}; } }
// Where the readable part of the column starts: under the bar when the bar stays on top, at the column's own top when the bar scrolls away.
const readTop = () => getComputedStyle(el('topbar')).position === 'sticky' ? el('topbar').getBoundingClientRect().bottom : el('read').getBoundingClientRect().top;
// The reading position: the block of the page that is at the top of the window and how far into it he is (this survives
// a change of the column's width, as when a slide opens), and plain pixels for pages that are not Markdown.
function spot() {
  const read = el('read'), md = el('view').querySelector('.md'), out = { scroll: Math.round(read.scrollTop) };
  if (md && out.scroll > 0) {
    const top = readTop();
    for (let i = 0; i < md.children.length; i += 1) {
      const r = md.children[i].getBoundingClientRect();
      if (r.bottom > top) { out.at = [i, Math.round(top - r.top)]; break; }
    }
  }
  return out;
}
function goTo(p) {
  const read = el('read'), md = el('view').querySelector('.md');
  const block = p && p.at && md ? md.children[p.at[0]] : null;
  if (block) read.scrollTop += block.getBoundingClientRect().top - readTop() + p.at[1];
  else read.scrollTop = (p && p.scroll) || 0;
}
function savePlace() {
  if (!state.lib || state.search !== null || state.style !== null || state.make !== null || state.screen !== null) return;       // nothing is shown yet, or search results, the style choices, the start of a run or a registered screen (not a place): keep what was stored last
  const p = Object.assign({ course: state.course, tab: state.tab, item: state.item, part: state.part, slide: state.slide }, spot());
  const old = stored().recent;
  p.recent = Array.isArray(old) ? old : [];
  const c = course();
  if (c && p.item && p.tab === 'lectures' && (c.lectures || []).some(l => l.slug === p.item)) {     // the last three lectures he had open, each with its place
    p.recent = [{ course: p.course, item: p.item, scroll: p.scroll, at: p.at }].concat(p.recent.filter(r => !(r.course === p.course && r.item === p.item))).slice(0, 3);
  }
  try { localStorage.setItem(PLACE, JSON.stringify(p)); } catch (e) { /* storage unavailable: the app simply opens on the first screen */ }
}
// Put back the slide and the place of a screen that restore() put back.
function resume(saved) {
  if (!saved || !saved.course || saved.course !== state.course || (saved.tab || 'lectures') !== state.tab || (saved.item || null) !== state.item) return;
  // A stored slide is opened only if it is plainly a file of a lecture, book or film the library knows (never a path that climbs out of it).
  if (typeof saved.slide === 'string' && !/(^|\/)\.\.(\/|$)/.test(saved.slide) && (slideLecture(saved.slide) || slideBook(saved.slide) || slideFilm(saved.slide))) openSlide(saved.slide, '');
  goTo(saved);
  savePlace();
}

function renderNav() {
  el('nav-home').hidden = !state.lib;
  el('find').hidden = !state.lib || !state.lib.courses.length;
  const box = el('nav-courses'); box.textContent = '';
  for (const c of (state.lib ? state.lib.courses : [])) {
    const b = node('button', { class: 'nav', type: 'button', on: { click: () => show(c.slug, 'lectures') } }, [
      txt(c.title), node('small', { text: count((c.lectures || []).length, 'διάλεξη', 'διαλέξεις') })]);
    if (c.slug === state.course) b.setAttribute('aria-current', 'true');
    box.append(b);
  }
  if (state.course || state.search !== null) el('nav-home').removeAttribute('aria-current'); else el('nav-home').setAttribute('aria-current', 'true');
  offerNewCourse();
  renderFoot();
  updateDock();
}

// «Νέο μάθημα», under the list of courses: only in the desktop app, and only where Claude can be asked (the new course's
// section on how it is taught is written by one request).
function offerNewCourse() { el('nav-new').hidden = !(state.mode === 'folder' && !!state.lib && !!state.sample && !el('ws-path')); }

function renderFoot() {
  const foot = el('foot'); foot.textContent = '';
  el('refresh').hidden = state.mode !== 'folder';   // shown beside «Μαθήματα» only while the course list is folded away
  if (state.mode === 'folder') {
    foot.append(node('span', { text: 'Δείχνει τον φάκελο μελέτης σου στον υπολογιστή.' }));
    foot.append(node('button', { class: 'quiet', type: 'button', text: 'Ανανέωση', on: { click: () => reload() } }));
    foot.append(node('button', { class: 'quiet', type: 'button', text: 'Άνοιγμα φακέλου', on: { click: () => desktop.shell.openPath(state.ws + '/my').catch(() => {}) } }));
    // The way to the screen «Η εφαρμογή» is the core's own, so that it is there when the updater's file did not load.
    foot.append(node('button', { class: 'quiet', type: 'button', text: 'Έλεγχος για ενημερώσεις', on: { click: () => Study.open('app', {}) } }));
    Study.fill('foot', foot, {});
  } else {
    if (state.lib && state.lib.synced) foot.append(node('span', { text: 'Τελευταία ενημέρωση από τον υπολογιστή: ' + state.lib.synced }));
    if (state.installOffer) foot.append(state.installOffer());
  }
}

const TABS = [['lectures', 'Διαλέξεις'], ['xrays', 'Ακτινογραφίες'], ['learnings', 'Τι κρατάω'], ['glossary', 'Γλωσσάρι'], ['outline', 'Περίγραμμα']];
// Two more tabs, each only while its files exist: the revision sheet of the whole course, and the book chapters that have notes.
// Registered tabs (ext.js) are put in after the tab each names.
const tabsOf = c => Study.tabsOf(c, TABS.concat(c.revision ? [['revision', 'Επανάληψη']] : [], (c.books || []).length ? [['books', 'Βιβλία']] : []));
// The tabs that are one Markdown file of the course folder, and the Latin word each gets in the name of an exported file.
const TAB_FILE = { learnings: 'learnings.md', glossary: 'glossary.md', outline: 'outline.md', revision: 'revision-course.md' };
const TAB_NAME = { learnings: 'ti-kratao', glossary: 'glossari', outline: 'perigramma', revision: 'epanalipsi' };

async function render() {
  stopScreenCall();             // a request that the screen being left was waiting for
  Study.sweep();                // what the pieces on the screen being left asked to be told (ext.js)
  Study.emit('render');
  renderNav();
  const view = el('view'); view.textContent = '';
  el('bar-slot').textContent = ''; el('bar-note').textContent = '';
  if (state.search !== null) return renderFind(view);
  if (state.style !== null) return renderStyle(view);
  if (state.make !== null) return renderMake(view);
  if (state.screen !== null) return Study.draw(view);       // a registered screen: its crumb, its way back, itself
  const c = course();
  if (!c) return renderHome(view);
  if (!tabsOf(c).some(t => t[0] === state.tab)) { state.tab = 'lectures'; state.item = null; }     // a tab whose files are gone
  if (state.item) return state.tab === 'xrays' ? renderXray(view, c) : state.tab === 'books' ? renderChapter(view, c) : renderLecture(view, c);
  el('crumb').textContent = c.title;
  if (state.mode === 'folder') el('bar-slot').append(styleButton(c));
  view.append(node('h1', { text: c.title }));
  const tabs = node('div', { class: 'tabs', role: 'tablist' });
  for (const [key, label] of tabsOf(c)) {
    tabs.append(node('button', { class: 'tab', type: 'button', role: 'tab', 'aria-selected': String(state.tab === key), on: { click: () => show(c.slug, key) } }, [txt(label)]));
  }
  view.append(tabs);
  // The sheet of the whole course is written here from the notes of its lectures (a course that has some).
  if (state.mode === 'folder' && ['lectures', 'revision'].includes(state.tab) && (c.lectures || []).some(l => l.ready)) {
    view.append(node('div', { class: 'row makehere makerow' }, [makeButton(c.revision ? 'Φτιάξε ξανά το φύλλο επανάληψης του μαθήματος' : 'Φύλλο επανάληψης του μαθήματος', { kind: 'sheet', course: c.slug }, 'quiet small')]));
  }
  const body = node('div'); view.append(body);
  if (state.tab === 'lectures') {
    const grid = node('div', { class: 'cards' });
    for (const l of c.lectures || []) {
      const ready = l.ready !== false;
      const kids = [node('b', { text: l.title }), node('span', { text: 'Διάλεξη ' + l.number + (l.pages ? ' · ' + count(l.pages, 'διαφάνεια', 'διαφάνειες') : '') })];
      if (l.status) kids.push(node('span', { class: 'pill' + (ready ? ' ok' : ''), text: l.status }));
      grid.append(node('button', { class: 'card', type: 'button', on: { click: () => show(c.slug, 'lectures', l.slug) } }, kids));
    }
    if (!(c.lectures || []).length) grid.append(node('p', { class: 'empty', text: 'Δεν υπάρχουν ακόμη διαλέξεις σε αυτό το μάθημα.' }));
    body.append(grid);
  } else if (state.tab === 'xrays') {
    const grid = node('div', { class: 'cards' });
    for (const x of c.xrays || []) {
      const img = node('img', { alt: '' });
      img.addEventListener('error', () => img.remove());        // listed but not on the page (the published copy): the card stands without a picture
      if (x.image) source.url(x.path + '/' + x.image).then(u => img.setAttribute('src', u), () => img.remove());
      // The card says which film it is and where it came from, not the title of its read: that title may name the finding.
      grid.append(node('button', { class: 'card', type: 'button', on: { click: () => show(c.slug, 'xrays', x.slug) } }, (x.image ? [img] : []).concat([node('b', { text: filmName(x) })], x.from ? [node('span', { text: x.from })] : [])));
    }
    if (!(c.xrays || []).length) grid.append(node('p', { class: 'empty', text: 'Δεν υπάρχουν ακόμη ακτινογραφίες σε αυτό το μάθημα.' }));
    body.append(grid);
    await filmList(body, c);
  } else if (state.tab === 'books') {
    for (const b of c.books || []) {
      const grid = node('div', { class: 'cards' });
      for (const ch of b.chapters) {
        grid.append(node('button', { class: 'card', type: 'button', on: { click: () => show(c.slug, 'books', b.slug + '/' + ch.slug) } }, [node('b', { text: ch.title }), node('span', { text: 'Κεφάλαιο ' + ch.slug })]));
      }
      body.append(node('h2', { class: 'sec', text: b.title }), grid);
    }
  } else if (Study.hasTab(state.tab)) {
    await Study.drawTab(state.tab, body, c);         // a registered tab draws itself
  } else {
    const key = state.tab, file = c.path + '/' + (TAB_FILE[key] || key + '.md');
    let text = null;
    try { text = await source.text(file); } catch (e) { /* not there yet */ }
    if (!body.isConnected) return;                   // he has moved on: this drawing lands nowhere
    if (text === null) { body.append(node('p', { class: 'empty', text: 'Δεν υπάρχει ακόμη περιεχόμενο εδώ.' })); return; }
    renderMarkdown(body, text, file);
    el('bar-slot').append(exporter({ title: firstHeading(text) || tabsOf(c).find(t => t[0] === key)[1] + ': ' + c.title, md: text, base: file, name: c.slug + '-' + (TAB_NAME[key] || key) }));
  }
}

function renderHome(view) {
  el('crumb').textContent = '';
  if (state.mode === 'folder') el('bar-slot').append(styleButton(null));
  view.append(node('h1', { text: 'Η μελέτη μου' }), node('p', { class: 'sub', text: 'Διάλεξε μάθημα για να δεις τις σημειώσεις, τις ακτινογραφίες και όσα έχεις κρατήσει.' }));
  // A folder where «ξεκίνα» has not been run, or one that has no course yet: what to do first is said on top, over the
  // place where files are dropped and over what waits, not under them.
  const first = state.mode !== 'folder' ? '' : state.lib.setup === false ? NOT_SET : !state.lib.courses.length ? 'Δεν υπάρχουν ακόμη μαθήματα. Άνοιξε τον φάκελο μελέτης στο Claude και γράψε «ξεκίνα».' : '';
  if (first) view.append(node('div', { class: 'box', id: 'start-first' }, [node('p', { text: first })]));
  // «Διάβαζες τελευταία»: the lectures he had open last, each reopening at the place he left it. (Not «Συνέχισε»: that is
  // the button of a run that stopped, which may stand in the line right above this list.)
  const again = node('div', { class: 'cards' });
  for (const r of (stored().recent || [])) {
    const k = state.lib.courses.find(x => x.slug === r.course), l = k && (k.lectures || []).find(x => x.slug === r.item);
    if (!l) continue;
    again.append(node('button', { class: 'card', type: 'button', on: { click: async () => { await show(k.slug, 'lectures', l.slug); resume(Object.assign({ tab: 'lectures' }, r)); } } }, [
      node('b', { text: l.title }), node('span', { text: k.title + ' · Διάλεξη ' + l.number })]));
  }
  if (again.childElementCount) view.append(node('h2', { class: 'sec', text: 'Διάβαζες τελευταία' }), again);
  if (state.mode === 'folder') view.append(dropZone());
  if (again.childElementCount && state.lib.courses.length) view.append(node('h2', { class: 'sec', text: 'Μαθήματα' }));
  const grid = node('div', { class: 'cards' });
  for (const k of state.lib.courses) {
    grid.append(node('button', { class: 'card', type: 'button', on: { click: () => show(k.slug, 'lectures') } }, [
      node('b', { text: k.title }),
      node('span', { text: count((k.lectures || []).length, 'διάλεξη', 'διαλέξεις') + ' · ' + count((k.xrays || []).length, 'ακτινογραφία', 'ακτινογραφίες') })]));
  }
  if (!state.lib.courses.length && state.mode !== 'folder') {          // in the desktop app the line on top has said it
    grid.append(node('p', { class: 'empty', text: state.bare
        ? 'Αυτή είναι η σελίδα της εφαρμογής μελέτης. Άνοιξέ τη μέσα στην εφαρμογή Claude του υπολογιστή σου και εγκατάστησέ τη ως εφαρμογή (κουμπί «Εγκατάσταση ως εφαρμογή», ή «Install as app» στο μενού της σελίδας): τότε δείχνει τον φάκελο μελέτης σου.'
        : 'Εδώ θα βλέπεις ό,τι στέλνεις από τον υπολογιστή. Ακόμη δεν έχει σταλεί τίποτα: στο Claude του υπολογιστή, μέσα στον φάκελο μελέτης, γράψε «στείλε τις σημειώσεις μου στο iPad».' }));
  }
  view.append(grid);
  Study.fill('home', view, {});       // after his courses: «Εξάσκηση», and what his additions put on this screen
  // Under everything, in the installed app only (the app has his study folder open: state.mode is 'folder' nowhere else).
  if (state.mode === 'folder' && desktop && desktop.fs) view.append(homeFootBox());
  if (state.mode === 'folder' && desktop && desktop.fs && desktop.childProcess) view.append(probeBox());
}

// ----- «Πώς θέλω τις σημειώσεις μου» (desktop app only): the five choices of his note style, for all courses or for one -----
// The choices are the fixed lines of my/preferences.md and of a course's course.md (docs/formats.md, "Note styles"),
// which Claude follows when it writes notes. The screen shows what the file says now. Nothing is written until he presses
// «Αποθήκευση των επιλογών», and then only those lines of that file change.
const styleButton = c => node('button', { class: 'tab', type: 'button', text: 'Πώς θέλω τις σημειώσεις μου', on: { click: () => openStyle(c ? c.slug : null) } });
function openStyle(courseSlug) {
  savePlace(); closeSlide();
  state.style = { course: courseSlug || null }; state.make = null; state.screen = null;
  el('app').classList.remove('open'); el('menu').setAttribute('aria-expanded', 'false');
  const drawn = render();
  el('read').scrollTop = 0;
  return drawn;
}
async function renderStyle(view) {
  const c = state.style.course ? state.lib.courses.find(k => k.slug === state.style.course) : null;
  if (state.mode !== 'folder' || (state.style.course && !c)) { state.style = null; return render(); }
  el('crumb').textContent = (c ? c.title + ' › ' : '') + 'Μορφή σημειώσεων';
  el('bar-slot').append(node('button', { class: 'tab', type: 'button', text: '‹ ' + (c ? c.title : 'Όλα τα μαθήματα'), on: { click: () => show(c ? c.slug : null, c ? state.tab : null) } }));
  view.append(node('h1', { text: 'Πώς θέλω τις σημειώσεις μου' }), node('p', { class: 'sub', text: c
    ? 'Για το μάθημα «' + c.title + '». Ό,τι αφήσεις στο «Όπως γενικά» ακολουθεί αυτό που έχεις διαλέξει για όλα τα μαθήματα.'
    : 'Για όλα τα μαθήματα. Ένα μάθημα μπορεί να έχει τη δική του επιλογή· την αλλάζεις από τη σελίδα του μαθήματος.' }));
  const page = node('div'); view.append(page);
  const file = c ? c.path + '/course.md' : state.ws + '/my/preferences.md', heading = c ? STYLE_COURSE : STYLE_GENERAL;
  const named = c ? 'στο αρχείο του μαθήματος (my/courses/' + c.slug + '/course.md)' : 'στις προτιμήσεις σου (αρχείο my/preferences.md)';
  let own = null;
  try { own = await desktop.fs.readFile(file, 'utf8'); } catch (e) { own = null; }
  // What holds in general, as the screen that makes notes works it out (styleHeld): his fixed lines, else a wish in his own
  // words that plainly names a length, else the default.
  const prefsMd = c ? (await folder.maybe(state.ws + '/my/preferences.md')) || '' : '';
  const general = c ? styleHeld('', prefsMd) : null;
  // For all courses: which courses have a choice of their own, so that none of them keeps an older choice unseen.
  const apart = [];
  if (!c) for (const k of state.lib.courses) apart.push({ c: k, lines: readStyleLines(await folder.maybe(k.path + '/course.md'), STYLE_COURSE) });
  if (!page.isConnected) return;                     // he has moved on: this drawing lands nowhere
  if (own === null) {       // what cannot be read is not shown as if it were empty, and is never written
    page.append(node('div', { class: 'box' }, [node('p', { text: 'Οι επιλογές σου δεν διαβάστηκαν ' + (c ? 'από το αρχείο του μαθήματος' : 'από το αρχείο my/preferences.md') + ', γι’ αυτό δεν αλλάζουν από εδώ. Πάτησε «Ανανέωση» και δοκίμασε ξανά, ή πες στο Claude πώς θέλεις τις σημειώσεις σου.' })]));
    return;
  }
  let onFile = readStyleLines(own, heading);
  const wishes = freeWishes(own, heading);
  const picked = {};              // what he has pressed and not saved yet: the value, or null for «Όπως γενικά»
  const yes = v => v === 'ναι' ? 'Ναι' : v === 'όχι' ? 'Όχι' : capital(v);
  const groups = node('div'), said = node('p', { class: 'note', role: 'status' });
  const save = node('button', { class: 'primary', type: 'button', text: 'Αποθήκευση των επιλογών' });
  const paint = () => {
    groups.textContent = '';
    // For all courses, a choice he has not set shows pressed what holds for it: the same as on the screen that makes notes.
    // For one course likewise: where he has set no line for it and a wish in his own words in the course's own section
    // names the length (an older course.md), that is what holds for the course, not what holds in general.
    const held = c ? styleHeld(own, prefsMd) : styleHeld('', own);
    for (const ch of STYLE) {
      const mine = ch.name in picked ? picked[ch.name] : onFile[ch.name] || null;       // null: no line of his for this choice
      const wish = !!c && mine === null && !onFile[ch.name] && held[ch.name] !== general[ch.name];       // the course's own wish, in his words, says otherwise
      const on = c ? (wish && !(ch.name in picked) ? held[ch.name] : mine) : mine || held[ch.name];
      const row = node('div', { class: 'chips', role: 'group', 'aria-label': ch.title });
      const option = (v, label) => row.append(node('button', { class: 'tab small', type: 'button', 'aria-pressed': String(on === v), text: label, on: { click: () => { picked[ch.name] = v; said.textContent = ''; paint(); } } }));
      if (c) option(null, 'Όπως γενικά (' + yes(general[ch.name]).toLowerCase() + ')');
      for (const v of ch.values) option(v, yes(v));
      const box = node('div', { class: 'choice' }, [node('h2', { text: ch.title }), row]);
      box.append(ch.says.length > 1 ? node('ul', { class: 'note' }, ch.says.map(t => node('li', { text: t }))) : node('p', { class: 'note', text: ch.says[0] }));
      if (wish) box.append(node('p', { class: 'note', text: 'Δεν το έχεις ορίσει ακόμη· από όσα έχεις ζητήσει με δικά σου λόγια για αυτό το μάθημα (πιο κάτω) ισχύει το «' + yes(held[ch.name]) + '».' }));
      // A choice he has not set follows the default, unless one of his wishes in his own words (listed below) says otherwise: Claude follows that.
      if (!c && mine === null) box.append(node('p', { class: 'note', text: held[ch.name] !== ch.dflt ? 'Δεν το έχεις ορίσει ακόμη· από όσα έχεις ζητήσει με δικά σου λόγια (πιο κάτω) ισχύει το «' + yes(held[ch.name]) + '».'
        : wishes.length ? 'Δεν το έχεις ορίσει ακόμη. Χωρίς επιλογή ισχύει το «' + yes(ch.dflt) + '», εκτός αν κάτι από όσα έχεις ζητήσει με δικά σου λόγια (πιο κάτω) λέει αλλιώς.'
        : 'Δεν το έχεις ορίσει ακόμη· ισχύει το «' + yes(ch.dflt) + '».' }));
      const others = apart.filter(a => a.lines[ch.name]).map(a => a.c.title + ' (' + a.lines[ch.name] + ')');
      if (others.length) box.append(node('p', { class: 'note', text: 'Με δική του επιλογή: ' + others.join(', ') + '.' }));
      groups.append(box);
    }
    save.disabled = !STYLE.some(ch => ch.name in picked && picked[ch.name] !== (onFile[ch.name] || null));
  };
  save.addEventListener('click', async () => {
    save.disabled = true; said.textContent = '';
    try {
      // Read, change those lines, write. The file is read again now (Claude may have written to it meanwhile); if it
      // cannot be read, or the change would touch anything but the fixed lines, nothing is written.
      let before;
      try { before = await desktop.fs.readFile(file, 'utf8'); } catch (e) { throw new Error('το αρχείο δεν διαβάστηκε (' + errText(e) + ')'); }
      const there = readStyleLines(before, heading);
      let after = before;
      for (const ch of STYLE) if (ch.name in picked && picked[ch.name] !== (there[ch.name] || null)) after = writeStyleLine(after, heading, ch, picked[ch.name]);
      if (after !== before) {
        if (!onlyStyleLines(before, after, heading)) throw new Error('η αλλαγή θα άγγιζε και άλλες γραμμές του αρχείου');
        await desktop.fs.writeFile(file, after, 'utf8');
      }
      own = after; onFile = readStyleLines(after, heading);
      for (const k of Object.keys(picked)) delete picked[k];
      paint();
      said.textContent = 'Αποθηκεύτηκε. Οι νέες σημειώσεις θα γράφονται έτσι· όσες διαλέξεις έχεις ήδη τις ξαναφτιάχνεις στη νέα μορφή από τη σελίδα καθεμιάς, με το «Φτιάξε άλλη εκδοχή», ή ζητώντας το στο Claude.';
    } catch (e) { said.textContent = 'Δεν αποθηκεύτηκε: ' + errText(e); paint(); }
  });
  paint();
  page.append(groups);
  if (wishes.length) page.append(node('div', { class: 'choice' }, [node('h2', { text: 'Άλλα που έχεις ζητήσει για τις σημειώσεις' }), node('ul', {}, wishes.map(t => node('li', { text: t }))),
    node('p', { class: 'note', text: 'Αυτά τα αλλάζεις λέγοντάς το στο Claude. Όπου κάποιο λέει κάτι διαφορετικό από μια επιλογή που έχεις αποθηκεύσει παραπάνω, ισχύει η επιλογή.' })]));
  page.append(node('p', { class: 'note', text: 'Όποια μορφή κι αν διαλέξεις, κάθε σημείο που βγαίνει από διαφάνεια κρατά την παραπομπή του και ό,τι προσθέτει το AI ξεκινά με «↳ Επεξήγηση:».' }),
    node('p', { class: 'note', text: 'Αποθηκεύεται ' + named + '. Αλλάζουν μόνο οι γραμμές αυτών των επιλογών· ό,τι άλλο γράφει το αρχείο μένει όπως είναι.' }),
    node('div', { class: 'row' }, [save]), said,
    // Notes he already has are remade from each lecture's own page («Φτιάξε άλλη εκδοχή»): a remake replaces a file of his, which he does one lecture at a time. This row stays empty.
    node('div', { class: 'row', id: 'style-remake' }));
}

