// ----- «Εξαγωγή»: anything he reads here can leave the app, as paper or PDF, as a file, or as text -----
// A document is described once, and every way out is made from that description:
//   { title, md, base }    Markdown as it stands in his file, or as Claude answered, and the file its links are relative to
//   { title, node }        something already drawn on the page (it is copied, never moved)
// and, if needed: name (Latin letters, for the file's name; otherwise made from the title) and lines (sentences that must
// travel with it, put under the title: XRAY_NOTICE for anything about a film).
// exporter(doc) gives the «Εξαγωγή» button with its choices. printDoc, saveExport and exportText are the single steps.
const GREEK = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o' };
// A file name in Latin letters from a Greek title, the way the folders of the study folder are named in the chat too:
// «αυ», «ευ» become «av», «ev» («af», «ef» before a voiceless consonant), so «Νευρολογία» is nevrologia.
const latin = s => fold(s).replace(/ου/g, 'ou').replace(/([αεη])υ([θκξπστφχψ])?/g, (m, v, hard) => GREEK[v] + (hard ? 'f' + hard : 'v')).replace(/[α-ω]/g, ch => GREEK[ch] || '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
const esc = s => String(s).replace(/[&<>"']/g, ch => '&#' + ch.charCodeAt(0) + ';');
// The look of an exported file: the reading column of the app, in light colours, with nothing taken from outside the file.
const EXPORT_CSS = [
  'body{margin:0;background:#fff;color:#17201f;font:17px/1.6 "Noto Sans","Segoe UI","Helvetica Neue",Arial,sans-serif}',
  'article{max-width:68ch;margin:0 auto;padding:32px 20px 64px;overflow-wrap:anywhere}',
  'h1{font:600 30px/1.2 "Noto Serif",Georgia,"Times New Roman",serif;margin:0 0 6px}',
  'h2{font:600 21px/1.3 "Noto Serif",Georgia,"Times New Roman",serif;margin:30px 0 8px;padding-top:12px;border-top:1px solid #dde2df}',
  'h3{font-size:17px;margin:20px 0 6px}p,ul,ol{margin:8px 0}li{margin:5px 0}',
  'blockquote{margin:12px 0;padding:10px 14px;background:#f7ecd2;color:#8a5a00;border-radius:8px}blockquote p{margin:0}blockquote p+p{margin-top:6px}',
  '.tablewrap{overflow-x:auto;margin:12px 0}table{border-collapse:collapse;min-width:100%;font-size:15.5px}',
  'th,td{border:1px solid #dde2df;padding:7px 10px;text-align:left;vertical-align:top;overflow-wrap:normal}th{background:#dcefeb;font-weight:600}',
  'img{max-width:100%;border-radius:8px;border:1px solid #dde2df}details{border:1px solid #dde2df;border-radius:8px;padding:8px 14px;margin:12px 0}summary{font-weight:600}',
  'code{background:#dcefeb;border-radius:4px;padding:1px 5px;font-size:.92em}pre{white-space:pre-wrap}pre code{background:none;padding:0}',
  '.ref{white-space:nowrap;color:#55615f;font-size:.9em}.note,.morfi{color:#55615f;font-size:14px}a{color:#0f6e63}',
  'figure{margin:14px 0}figure img{display:block;margin:0 auto}figcaption{color:#55615f;font-size:14px;margin-top:6px;text-align:center}',
  // A diagram, in the colours of the file (the same rules as the page's «.md .diagram», which follow its tokens).
  '.diagram{padding:12px;border:1px solid #dde2df;border-radius:8px;overflow-x:auto}.diagram svg{display:block;margin:0 auto;max-width:100%;height:auto;font:16px "Noto Sans","Segoe UI","Helvetica Neue",Arial,sans-serif}',
  '.diagram .node rect,.diagram .node polygon{fill:#dcefeb;stroke:#0f6e63;stroke-width:1px}.diagram rect.background{fill:none;stroke:none}.diagram .edgeLabel rect.background{fill:#fff}',
  '.diagram .flowchart-link{fill:none;stroke:#55615f;stroke-width:1.5px}.diagram .arrowMarkerPath{fill:#55615f;stroke:#55615f}.diagram text{fill:#17201f;stroke:none}.diagram .node .label text{text-anchor:middle}',
  '.diagram pre{margin:0;font:14px/1.5 ui-monospace,Menlo,Consolas,monospace;color:#55615f}.diagram .note{margin:8px 0 0}.diagram .note:empty{display:none}',
  '@media print{body{font-size:11.5pt}article{max-width:none;padding:0}h1,h2,h3{break-after:avoid}table,tr,img,blockquote,pre,figure{break-inside:avoid;margin-left:1px;margin-right:1px}.diagram{overflow:visible}.diagram svg{min-width:0!important}.tablewrap{overflow:visible;padding:0 1px}table{font-size:10pt}details{border:0;padding:0}}',
].join('\n');

// The document as one Markdown text: its title on top when the text has none, then the lines that must travel with it.
function wholeMd(doc) {
  let md = String(doc.md).replace(/^\s+/, '');
  if (!/^# /.test(md)) md = '# ' + doc.title + '\n\n' + md;
  if (doc.lines && doc.lines.length) md = md.replace(/^# .*$/m, head => head + '\n\n' + doc.lines.map(t => '> ' + t).join('\n>\n') + '\n');
  return md;
}
// As text (what «Αντιγραφή κειμένου» copies and «Αποθήκευση ως κείμενο» writes): references and links to his files become
// their words («σ. 14»), a picture becomes a line that names it, a fold becomes its heading. Made at once, with no
// reading of files, so that copying can start inside the press that asked for it.
function exportText(doc) {
  if (!doc.md) return doc.title + '\n\n' + (doc.lines || []).map(t => t + '\n\n').join('') + doc.node.innerText.trim() + '\n';
  return wholeMd(doc)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, (m, alt) => '(Εικόνα' + (alt ? ': ' + alt : '') + ')')
    .replace(/\[([^\]]*)\]\(([^)]*)\)/g, (m, label, href) => /^https:\/\//i.test(href) ? m : label)
    .replace(/[ \t]*<details[^>]*>\s*<summary>([\s\S]*?)<\/summary>/gi, '**$1**').replace(/[ \t]*<\/details>[ \t]*\n?/gi, '')
    .replace(/\n{3,}/g, '\n\n').trim() + '\n';
}
const dataUrl = async path => {
  const blob = await source.blob(path);
  return new Promise((ok, bad) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => bad(r.error); r.readAsDataURL(blob); });
};
// As a block of its own, for paper or for a file: every fold open, slide references as plain text, no buttons, and each
// picture read again from his material (as a data: address when it goes into a file, so that the file needs nothing else).
async function exportNode(doc, embed) {
  const art = node('article', { class: 'md' });
  // mdBox fills in its pictures later, by itself; the copy is ours alone, so nothing changes under the export.
  const box = doc.md ? mdBox(wholeMd(doc), doc.base || 'library.json').cloneNode(true) : doc.node.cloneNode(true);
  if (!doc.md) {
    art.append(node('h1', { text: doc.title }));
    if (doc.lines && doc.lines.length) art.append(node('blockquote', {}, doc.lines.map(t => node('p', { text: t }))));
  }
  if (box.matches('.md')) art.append(...box.childNodes); else art.append(box);
  await drawDiagrams(art, false);        // the copy's own drawings (the ones on screen belong to the screen)
  art.querySelectorAll('[data-words]').forEach(e => e.removeAttribute('data-words'));
  art.querySelectorAll('button, input, textarea, select').forEach(e => e.remove());
  art.querySelectorAll('details').forEach(d => d.setAttribute('open', ''));
  art.querySelectorAll('.found, .on, [aria-current]').forEach(e => { e.classList.remove('found', 'on'); e.removeAttribute('aria-current'); });
  art.querySelectorAll('a').forEach(a => {
    if (/^https:\/\//i.test(a.getAttribute('href') || '')) return;
    a.replaceWith(node('span', a.classList.contains('slide') ? { class: 'ref', text: a.textContent } : { text: a.textContent }));
  });
  for (const img of [...art.querySelectorAll('img')]) {
    const path = img.dataset.path, alt = img.getAttribute('alt') || '';
    for (const a of ['data-path', 'role', 'tabindex', 'aria-label']) img.removeAttribute(a);      // on paper and in a file it is a picture, not a button
    try {
      if (!path) throw new Error('not a picture of his files');
      img.setAttribute('src', embed ? await dataUrl(path) : await source.url(path));
    } catch (e) { (img.closest('figure.fig') || img).replaceWith(node('p', { class: 'note', text: '(Η εικόνα δεν μπήκε στην εξαγωγή' + (alt ? ': ' + alt : '') + ')' })); }
  }
  return art;
}
// As a file that stands alone: its own styles, its pictures inside it, and no script (the policy line forbids any).
async function exportHtml(doc) {
  const art = await exportNode(doc, true);
  art.removeAttribute('class');
  return '<!DOCTYPE html>\n<html lang="el">\n<head>\n<meta charset="utf-8">\n<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\'">\n'
    + '<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>' + esc(doc.title) + '</title>\n<style>\n' + EXPORT_CSS + '\n</style>\n</head>\n<body>\n' + art.outerHTML + '\n</body>\n</html>\n';
}
// «Εκτύπωση ή PDF» (desktop app). The document is drawn into #print, and while body.printing is set the print
// stylesheet lets through nothing else. The system's own dialog offers the printer or «Save as PDF».
async function printDoc(doc) {
  const sheet = el('print');
  sheet.textContent = ''; sheet.append(await exportNode(doc, false));
  await Promise.all([...sheet.querySelectorAll('img')].map(i => i.decode().catch(() => {})));
  document.body.classList.add('printing');
  try { return await desktop.window.print(); }
  finally { document.body.classList.remove('printing'); sheet.textContent = ''; }
}
// «Αποθήκευση ως σελίδα» (an .html file) and «Αποθήκευση ως κείμενο» (a Markdown file) (desktop app): a new file in his Downloads folder, shown to him there.
// This is the one place the app writes outside the study folder, and only because he pressed the button that says so.
// A file that is already there is never replaced: the new one gets a number.
async function saveExport(doc, ext) {
  return saveDownload(latin(doc.name || doc.title) || 'meleti', ext, ext === 'html' ? await exportHtml(doc) : exportText(doc));
}
// A new file in his Downloads folder, shown to him there; resolves its name. «Εξάσκηση» saves with the same function.
async function saveDownload(base, ext, data) {
  base = String(base).replace(/[\\/:*?"<>|\u0000-\u001f]/g, '-') || 'meleti'; ext = String(ext).replace(/[^A-Za-z0-9]/g, '') || 'txt';
  let dir = '~/Downloads';
  try { dir = clean(await desktop.os.homedir()) + '/Downloads'; } catch (e) { /* «~» is the home folder too */ }
  await desktop.fs.mkdir(dir, { recursive: true });
  let name = base + '.' + ext, n = 1;
  while (await desktop.fs.exists(dir + '/' + name)) { n += 1; name = base + ' (' + n + ').' + ext; }
  const file = dir + '/' + name;
  await desktop.fs.writeFile(file, data, 'utf8');
  // Shown to him in its folder; Windows wants its own separators for that. If it cannot be shown, the line under the button still names it.
  desktop.os.platform().then(os => desktop.shell.showItemInFolder(os === 'win32' ? file.replace(/\//g, '\\') : file)).catch(() => {});
  return name;
}
function closePops(keep) {
  document.querySelectorAll('.pop:not([hidden])').forEach(p => { if (p !== keep) { p.hidden = true; p.previousElementSibling.setAttribute('aria-expanded', 'false'); } });
}
function exporter(doc) {
  const said = node('span', { class: 'note', role: 'status' });
  const pop = node('div', { class: 'pop', hidden: '' });
  const open = node('button', { class: 'tab', type: 'button', text: 'Εξαγωγή', 'aria-haspopup': 'true', 'aria-expanded': 'false' });
  const installed = state.mode === 'folder' && !!desktop && !!desktop.fs;       // paper and files need the computer; text can be copied anywhere
  const saved = name => 'Αποθηκεύτηκε στις Λήψεις: ' + name;
  const unsaved = e => 'Δεν αποθηκεύτηκε: ' + errText(e);
  const choices = [];
  if (installed && desktop.window && desktop.window.print) choices.push(['Εκτύπωση ή PDF', () => printDoc(doc).then(() => { closePops(); return ''; }), () => 'Η εκτύπωση δεν άνοιξε. Δοκίμασε ξανά.']);
  if (installed) choices.push(['Αποθήκευση ως σελίδα', () => saveExport(doc, 'html').then(saved), unsaved], ['Αποθήκευση ως κείμενο', () => saveExport(doc, 'md').then(saved), unsaved]);
  choices.push(['Αντιγραφή κειμένου', () => navigator.clipboard.writeText(exportText(doc)).then(() => 'Αντιγράφηκε.'), () => 'Δεν αντιγράφηκε.']);
  for (const [label, act, failed] of choices) {
    const b = node('button', { type: 'button', text: label });
    b.addEventListener('click', () => {
      if (pop.dataset.busy) return;
      pop.dataset.busy = '1'; said.textContent = '';
      // act() starts inside the press itself: copying and printing are allowed only from one.
      let going; try { going = Promise.resolve(act()); } catch (e) { going = Promise.reject(e); }
      going.then(t => { said.textContent = t; }, e => { said.textContent = failed(e); }).then(() => { delete pop.dataset.busy; });
    });
    pop.append(b);
  }
  pop.append(said);
  open.addEventListener('click', () => {
    const opening = pop.hidden;
    closePops();
    pop.hidden = !opening; open.setAttribute('aria-expanded', String(opening));
    if (!opening) return;
    said.textContent = '';
    // Under the button, inside the window; above it when there is no room below.
    const r = open.getBoundingClientRect(), w = pop.offsetWidth, h = pop.offsetHeight;
    pop.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
    pop.style.top = (r.bottom + 6 + h > innerHeight - 8 && r.top - 6 - h >= 8 ? r.top - 6 - h : r.bottom + 6) + 'px';
  });
  return node('span', { class: 'exp' }, [open, pop]);
}

// ----- «Βρες»: a word across his notes (of lectures and of book chapters), a lecture's revision sheet and board, the text
// of his slides, the glossary, «Τι κρατάω», the outline and the course's revision sheet. Not the films: their reads name
// findings. Nothing is written and Claude is not asked. -----
const FIND_MOST = 50;
let findIndex = null;       // a promise of the index: built at the first search, dropped whenever the library is read again
let findFrom = null;        // the screen he was on when he started to search, for the way back
// A line of Markdown as plain words, for matching and for showing.
const bare = s => plain(s).replace(/<[^>]*>/g, '').replace(/[*`]+/g, '').replace(/^\s*(?:[-+>]|\d+\.|#{1,6})\s+/, '').replace(/\|/g, ' ').replace(/\s+/g, ' ').trim();

async function buildIndex() {
  const index = [];
  // The lines of a Markdown page, each with the «##» heading it stands under. What is folded away in the file (the
  // answers of the self-check questions, a film's caption) is left out: a search must not open what he has not tried.
  const lines = (md, page) => {
    const out = []; let heading = '', folded = false, fence = null;       // fence: the lines of the code block being read
    for (const raw of md.split('\n')) {
      if (/^\s*```/.test(raw)) {
        if (fence === null) { fence = { diagram: /^\s*```mermaid\s*$/.test(raw), lines: [] }; continue; }
        // A diagram is matched by its arrows in words («Α → Β»), as its drawing says them; any other block by its lines.
        const words = (fence.diagram && readDiagram(fence.lines.join('\n'))) || fence.lines.map(bare).filter(Boolean);
        if (!folded) for (const t of words) out.push({ text: t, show: t, f: fold(t), heading: heading });
        fence = null; continue;
      }
      if (fence !== null) { fence.lines.push(raw); continue; }
      if (/^\s*<details/i.test(raw)) folded = true;
      const hidden = folded, h = /^##\s+(.+)$/.exec(raw);
      if (/<\/details>/i.test(raw)) folded = false;
      if (h) heading = bare(raw);
      if (hidden || /^[\s|:-]*$/.test(raw) || (page && /^#+\s/.test(raw))) continue;       // also empty lines and the rule under a table's head
      // A row of a table is matched as its cells in a line, and shown with a dot between them.
      const cells = /^\s*\|/.test(raw) ? raw.split('|').map(bare).filter(Boolean) : null, text = cells ? cells.join(' ') : bare(raw);
      if (text) out.push({ text: text, show: cells ? cells.join(' · ') : text, f: fold(text), heading: h ? '' : heading });
    }
    return out;
  };
  for (const c of state.lib.courses) {
    const entry = { c: c, lectures: [], chapters: [], pages: [] };
    for (const l of c.lectures || []) {
      const slides = [];
      for (const part of (await optional(l.path + '/digest.md')).split(/^## σ\.\s*/m).slice(1)) {
        const n = parseInt(part, 10);
        if (!(n > 0)) continue;
        // Of a slide's entry only what the slide says («text») and what its picture shows («figure») is searched. A slide
        // that holds a radiograph or another diagnostic image is left out whole: both fields carry its caption, and he
        // should not meet the caption of a film in a list of results before he has looked at the film.
        if (/^kind:\s*(xray|imaging)\s*$/m.test(part)) continue;
        const keep = [];
        let key = '';
        for (const raw of part.split('\n').slice(1)) {
          const k = /^([a-z-]+):\s?(.*)$/.exec(raw);
          if (k) key = k[1];
          if (key !== 'text' && key !== 'figure') continue;
          const text = bare(k ? k[2].replace(/^\|$/, '') : raw);
          if (text) keep.push({ text: text, f: fold(text) });
        }
        if (keep.length) slides.push({ n: n, lines: keep });
      }
      // Of a lecture's notes, the version he reads is the one searched: the further length he chose last, else notes.md.
      let part = null;
      const chosen = VERSIONS.find(v => v[0] === chosenPart(c.slug, l.slug));
      if (chosen && l.ready !== false && (l.versions || []).includes(chosen[0]) && chosen[1] !== noteLength(await optional(l.path + '/notes.md'))) part = chosen;
      // Its revision sheet and its board are pages of their own in the lecture's switch (lectureParts), each only when it is there.
      const more = [];
      if (l.revision) more.push({ key: 'revision', label: 'Επανάληψη', lines: lines(await optional(l.path + '/' + PART_FILE.revision), false) });
      if (l.board && l.ready !== false) more.push({ key: 'board', label: 'Πίνακας διάλεξης', lines: lines(await optional(l.path + '/' + PART_FILE.board), false) });
      entry.lectures.push({ l: l, part: part, lines: l.ready !== false ? lines(await optional(l.path + '/' + PART_FILE[part ? part[0] : 'notes']), false) : [], slides: slides, more: more });
    }
    // The notes of book chapters (only the chapters that have notes are in the library).
    for (const b of c.books || []) for (const ch of b.chapters || []) entry.chapters.push({ b: b, ch: ch, lines: lines(await optional(ch.path + '/notes.md'), false) });
    for (const key of ['glossary', 'learnings']) entry.pages.push({ tab: key, lines: lines(await optional(c.path + '/' + TAB_FILE[key]), true) });
    // The outline and the course's revision sheet are read like notes: their headings (a lecture's title) are searched too.
    for (const key of ['outline'].concat(c.revision ? ['revision'] : [])) entry.pages.push({ tab: key, head: true, lines: lines(await optional(c.path + '/' + TAB_FILE[key]), false) });
    index.push(entry);
  }
  return index;
}

// Typing in «Βρες» puts the results on screen; Enter does the same and folds the course list away where it is a drawer.
function find(q, go) {
  if (!state.lib || el('ws-path')) return;
  if (state.search === null) {
    if (!q.trim() && !go) return;             // an emptied field on another screen changes nothing
    savePlace();
    findFrom = Object.assign({ course: state.course, tab: state.tab, item: state.item, part: state.part, slide: state.slide }, spot());
    state.search = q;                         // from here on his stored place stays the screen he left (savePlace)
    state.style = null; state.make = null; state.screen = null;
    const drawer = el('app').classList.contains('open');
    closeSlide();
    if (drawer) { el('app').classList.add('open'); el('menu').setAttribute('aria-expanded', 'true'); }      // he is typing in it: it closes on Enter
    state.course = null; state.tab = 'lectures'; state.item = null; state.part = null;
    dropImages();
  }
  state.search = q;
  if (go) { el('app').classList.remove('open'); el('menu').setAttribute('aria-expanded', 'false'); }
  const drawn = render();
  el('read').scrollTop = 0;
  return drawn;
}

// Where the word sits in a line, as positions in the line itself (a letter and its folded form need not be equally long).
function foundAt(text, f) {
  let folded = ''; const map = [];
  for (let i = 0; i < text.length; i += 1) { const one = fold(text[i]); for (let k = 0; k < one.length; k += 1) { folded += one[k]; map.push(i); } }
  const at = folded.indexOf(f);
  if (at < 0) return null;
  let end = map[at + f.length - 1] + 1;
  while (end < text.length && !fold(text[end])) end += 1;       // accents that belong to the last letter
  return [map[at], end];
}

async function renderFind(view) {
  const q = state.search.trim(), f = fold(q), from = findFrom;
  el('crumb').textContent = 'Βρες';
  el('bar-slot').append(node('button', { class: 'tab', type: 'button', text: '‹ Πίσω', on: { click: async () => {
    await show(from && from.course, from && from.tab, from && from.item, from && from.part);
    resume(from);
  } } }));
  view.append(node('h1', { text: q ? 'Βρες: «' + q + '»' : 'Βρες' }),
    node('p', { class: 'sub', text: 'Ψάχνει στις σημειώσεις σου από διαλέξεις και βιβλία, στα φύλλα επανάληψης, στους πίνακες διάλεξης, στο κείμενο των διαφανειών, στο γλωσσάρι, στο περίγραμμα και στο «Τι κρατάω». Τις ακτινογραφίες δεν τις ψάχνει. Τόνοι και κεφαλαία δεν μετράνε. Δεν ρωτά το Claude.' }));
  const out = node('div'); view.append(out);
  if (f.length < 2) { out.append(node('p', { class: 'empty', text: 'Γράψε τουλάχιστον δύο γράμματα στο πεδίο «Βρες».' })); return; }
  out.append(node('p', { class: 'empty', text: 'Ψάχνω στο υλικό σου…' }));
  if (!findIndex) findIndex = buildIndex();
  const asked = findIndex;
  let index = null;
  try { index = await asked; } catch (e) { if (findIndex === asked) findIndex = null; }
  if (!out.isConnected) return;               // he typed on, or left: a newer drawing has the screen
  out.textContent = '';
  if (!index) { out.append(node('p', { class: 'empty', text: 'Η αναζήτηση δεν έγινε. Δοκίμασε ξανά.' })); return; }
  let shown = 0, more = false;
  const words = text => {
    const at = foundAt(text, f);
    if (!at) return [txt(text.length > 220 ? text.slice(0, 220) + '…' : text)];
    const a = Math.max(0, at[0] - 70), b = Math.min(text.length, at[1] + 120);
    return [txt((a ? '…' : '') + text.slice(a, at[0])), node('mark', { text: text.slice(at[0], at[1]) }), txt(text.slice(at[1], b) + (b < text.length ? '…' : ''))];
  };
  const hit = (list, label, text, open) => {
    if (shown >= FIND_MOST) { more = true; return; }
    shown += 1;
    list.push(node('button', { class: 'hit', type: 'button', on: { click: open } }, (label ? [node('small', { text: label })] : []).concat(words(text))));
  };
  for (const e of index) {
    const box = node('div', { class: 'hits' });
    for (const L of e.lectures) {
      const list = [];
      for (const ln of L.lines) if (ln.f.includes(f)) hit(list, (L.part ? capital(L.part[1]) + ' σημειώσεις' : 'Σημειώσεις') + (ln.heading ? ' · ' + ln.heading : ''), ln.show, () => openHit(e.c, 'lectures', L.l.slug, ln.text, f, L.part ? L.part[0] : null));
      for (const s of L.slides) {
        const ln = s.lines.find(x => x.f.includes(f));
        if (ln) hit(list, 'Διαφάνεια ' + s.n, ln.text, async () => { await show(e.c.slug, 'lectures', L.l.slug); openSlide(L.l.path + '/' + slideFile(L.l, s.n), 'σ. ' + s.n); });
      }
      for (const M of L.more) for (const ln of M.lines) if (ln.f.includes(f)) hit(list, M.label + (ln.heading ? ' · ' + ln.heading : ''), ln.show, () => openHit(e.c, 'lectures', L.l.slug, ln.text, f, M.key));
      if (list.length) box.append(node('h3', { text: 'Διάλεξη ' + L.l.number + ' · ' + L.l.title }), ...list);
    }
    for (const B of e.chapters) {
      const list = [];
      for (const ln of B.lines) if (ln.f.includes(f)) hit(list, 'Σημειώσεις' + (ln.heading ? ' · ' + ln.heading : ''), ln.show, () => openHit(e.c, 'books', B.b.slug + '/' + B.ch.slug, ln.text, f));
      if (list.length) box.append(node('h3', { text: B.b.title + ' · ' + B.ch.title }), ...list);
    }
    for (const P of e.pages) {
      const list = [];
      for (const ln of P.lines) if (ln.f.includes(f)) hit(list, P.head ? ln.heading : '', ln.show, () => openHit(e.c, P.tab, null, ln.text, f));
      if (list.length) box.append(node('h3', { text: (tabsOf(e.c).find(k => k[0] === P.tab) || [, P.tab])[1] }), ...list);
    }
    if (box.childElementCount) out.append(node('h2', { class: 'sec', text: e.c.title }), box);
  }
  if (!shown) out.append(node('p', { class: 'empty', text: 'Δεν το βρήκα πουθενά στο υλικό σου. Δοκίμασε άλλη λέξη ή λιγότερα γράμματα.' }));
  if (more) out.append(node('p', { class: 'note', text: 'Βλέπεις τα πρώτα ' + FIND_MOST + '. Γράψε κάτι πιο συγκεκριμένο για να δεις τα υπόλοιπα.' }));
}

// A result opens its page and goes to the line that was found, which is marked. The line is looked for as the page
// shows it; a line inside a closed fold is never opened.
// part: for a lecture, the page the line was found in (null for its notes.md).
async function openHit(c, tab, item, text, f, part) {
  await show(c.slug, tab, item, part);
  const said = b => b.tagName === 'TR' ? [...b.cells].map(k => k.textContent).join(' ') : (b.dataset.words ? b.dataset.words + ' ' : '') + b.textContent;
  const blocks = [...el('view').querySelectorAll('.md h1, .md h2, .md h3, .md h4, .md li, .md p, .md tr, .md pre, .md figcaption, .md figure.diagram')].filter(b => !b.closest('details:not([open])') && !b.closest('figure.diagram pre, figure.diagram .note'))
    .map(b => ({ b: b, f: fold(said(b).replace(/\s+/g, ' ').trim()) })).filter(x => x.f.includes(f));
  const key = fold(text);
  const line = blocks.find(x => x.f === key) || blocks.find(x => x.f.includes(key) || key.includes(x.f)) || blocks[0];
  if (!line) return;
  line.b.classList.add('found');
  line.b.scrollIntoView({ block: 'center' });
  savePlace();
}

// ----- Slide panel -----
async function openSlide(path, label) {
  state.slide = path;
  const img = el('slide-img');
  img.hidden = false; el('slide-missing').hidden = true; img.removeAttribute('src');
  img.classList.remove('zoom'); el('slide-zoom').setAttribute('aria-pressed', 'false');
  const m = /p(\d+)\.[a-z]+$/i.exec(path), l = m && slideLecture(path), b = m && !l ? slideBook(path) : null;
  // A page of a book is called by the number printed on it: the file is named after the PDF's page, which runs «offset» ahead.
  const printed = b ? Number(m[1]) - b.offset : 0;
  el('slide-title').textContent = b ? (printed > 0 ? 'Σελίδα ' + printed : 'Σελίδα ' + Number(m[1]) + ' του PDF')
    : m ? 'Διαφάνεια ' + Number(m[1]) + (l && l.pages ? ' / ' + l.pages : '') : 'Εικόνα';
  Study.panel(path);            // what is registered beside a slide (#slide-extra)
  img.setAttribute('alt', b ? el('slide-title').textContent : m ? 'Διαφάνεια ' + (label || '') : label || 'Εικόνα');
  // ‹ and › go through numbered slides and pages only (stepSlide): a cut-out or a film's own picture has no next one, so
  // it has no arrows. And what is missing is called what it is: a page of a book, a picture, a slide.
  el('slide-prev').hidden = el('slide-next').hidden = !/\/p\d+\.[a-z]+$/i.test(path);
  el('slide-prev').setAttribute('aria-label', b ? 'Προηγούμενη σελίδα' : 'Προηγούμενη διαφάνεια');
  el('slide-next').setAttribute('aria-label', b ? 'Επόμενη σελίδα' : 'Επόμενη διαφάνεια');
  el('slide-missing').textContent = b ? 'Αυτή η σελίδα δεν είναι διαθέσιμη εδώ.' : m ? 'Αυτή η διαφάνεια δεν είναι διαθέσιμη εδώ.' : 'Αυτή η εικόνα δεν είναι διαθέσιμη εδώ.';
  // While a slide is open the course list folds away (.folded), so that the notes beside it keep a readable width.
  el('slide').hidden = false; el('main').classList.add('with-slide'); el('app').classList.add('folded');
  markSlide();
  updateDock();
  savePlace();
  try { const u = await source.url(path); if (state.slide === path) img.setAttribute('src', u); }
  catch (e) { if (state.slide === path) { img.hidden = true; el('slide-missing').hidden = false; } }
}
function closeSlide() {
  Study.panel(null);
  state.slide = null; el('slide').hidden = true; el('main').classList.remove('with-slide');
  el('app').classList.remove('folded', 'open'); el('menu').setAttribute('aria-expanded', 'false');
  markSlide(); updateDock(); savePlace();
}
// The lecture a slide image belongs to, if the library knows it.
function slideLecture(path) {
  for (const c of (state.lib ? state.lib.courses : [])) for (const l of c.lectures || []) if (path.startsWith(l.path + '/')) return l;
  return null;
}
// The book a page image belongs to, and the film an image is the picture of, if the library knows them.
function slideBook(path) {
  for (const c of (state.lib ? state.lib.courses : [])) for (const b of c.books || []) if (path.startsWith(b.path + '/')) return b;
  return null;
}
function slideFilm(path) {
  for (const c of (state.lib ? state.lib.courses : [])) for (const x of c.xrays || []) if (x.image && path === x.path + '/' + x.image) return x;
  return null;
}
// Light up the references to the open slide, and offer the way to the places of this page that cite it. The notes never
// move by themselves: he goes there when he presses the button. References inside a closed fold (the answers of the
// self-check questions) are left out, so that going to one never opens an answer he has not tried.
let cited = -1;
const whereLabel = () => state.item && (state.tab === 'books' || (state.tab === 'lectures' && noteVersion(state.part))) ? 'Στις σημειώσεις: ' : 'Σε αυτή τη σελίδα: ';
const citing = () => state.slide ? [...el('view').querySelectorAll('a.slide.on')].filter(a => !a.closest('details:not([open])')) : [];
function markSlide() {
  document.querySelectorAll('a.slide').forEach(a => {
    const on = !!state.slide && a.dataset.slide === state.slide;
    a.classList.toggle('on', on);
    if (on) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
  });
  cited = -1;
  const n = citing().length, b = el('slide-where');
  b.hidden = !n;
  b.textContent = whereLabel() + count(n, 'σημείο', 'σημεία');
}
function nextCited() {
  const hits = citing(); if (!hits.length) return;
  cited = (cited + 1) % hits.length;
  hits[cited].scrollIntoView({ block: 'center' });
  el('slide-where').textContent = whereLabel() + (hits.length > 1 ? (cited + 1) + ' από ' + hits.length : count(1, 'σημείο', 'σημεία'));
}
function stepSlide(d) {
  if (!state.slide) return;
  const m = /^(.*\/p)(\d+)(\.[a-z]+)$/i.exec(state.slide); if (!m) return;
  const l = slideLecture(state.slide);
  const max = l && l.pages ? l.pages : Infinity; const n = Number(m[2]) + d;
  if (n < 1 || n > max) return;
  openSlide(m[1] + String(n).padStart(m[2].length, '0') + m[3], 'σ. ' + n);
}

