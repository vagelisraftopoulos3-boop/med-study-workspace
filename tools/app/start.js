// ---------- Starting up ----------
// From 1.4 the page (tools/app/index.html, «the shell») is no longer this code: it asks for the desktop tools and for the
// permission for files, finds the study folder (or finds that this is a reading page), reads these files and runs them.
// So the screens that came before the study folder was known (the permission, «Πού είναι ο φάκελος μελέτης σου;», the
// offer to install) are the shell's, and what is left here begins at StudyApp.start (below, before «Wiring»).
const use = name => (window.claude && window.claude.use) ? window.claude.use(name).catch(() => null) : Promise.resolve(null);
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(undefined), ms))]);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const claudeReady = use('sample').then(s => {
  state.sample = s || null; updateDock(); offerNewCourse();
  document.body.classList.toggle('can-make', !!s);       // «Φτιάξε σημειώσεις εδώ» needs Claude too
  // Whether this view may send pictures decides if «Εικόνα» is offered. Asking for the limits spends nothing and asks him nothing.
  if (s) return s.limits().then(lim => { state.images = (lim && lim.images) || null; drawPics(); document.body.classList.toggle('can-see', !!state.images); }, () => {});
});

function message(title, lines, actions) {
  const view = el('view'); view.textContent = '';
  el('crumb').textContent = ''; el('bar-slot').textContent = ''; el('bar-note').textContent = '';
  view.append(node('h1', { text: title }));
  const box = node('div', { class: 'box' });
  for (const t of lines) box.append(node('p', { text: t }));
  if (actions && actions.length) box.append(node('div', { class: 'row' }, actions));
  view.append(box);
  updateDock();
  return box;
}
const loading = () => { const view = el('view'); view.textContent = ''; view.append(node('p', { class: 'empty', text: 'Φόρτωση…' })); };

// One scan at a time; a request made meanwhile runs one more pass.
let reloading = null, reloadAgain = false;
function reload() {
  if (reloading) { reloadAgain = true; return reloading; }
  reloading = (async () => {
    try { do { reloadAgain = false; await reloadNow(); } while (reloadAgain); }
    finally { reloading = null; }
  })();
  return reloading;
}
async function reloadNow() {
  const where = [state.course, state.tab, state.item].join('|'), top = el('read').scrollTop;
  let lib;
  try { lib = await source.library(); }
  catch (e) {
    if (state.mode !== 'folder') { state.lib = { synced: '', courses: [] }; await render(); return; }
    renderNav();
    message('Δεν βρίσκω τον φάκελο μελέτης', [
      'Ο φάκελος μελέτης δεν είναι διαθέσιμος αυτή τη στιγμή: ίσως μετακινήθηκε, ο δίσκος του δεν είναι συνδεδεμένος ή η εφαρμογή έχασε την άδεια για αρχεία. Η εφαρμογή δεν άλλαξε τίποτα στα αρχεία σου.',
      'Αν τον μετακίνησες, γράψε στο Claude, μέσα στον φάκελο: «σύνδεσε την εφαρμογή μελέτης» και μετά πάτησε «Δοκίμασε ξανά».',
    ], [node('button', { class: 'primary', type: 'button', text: 'Δοκίμασε ξανά', on: { click: async () => {
      const ws = await findWorkspace(); if (ws) state.ws = ws; reload();
    } } })]);
    return;
  }
  dropImages();
  state.lib = lib; findIndex = null;
  Study.emit('library');
  if (state.course && !course()) { state.course = null; state.item = null; }
  await render();
  if ([state.course, state.tab, state.item].join('|') === where) el('read').scrollTop = top;
  if (state.slide) openSlide(state.slide, '');
}

// Coming back to the window: pick up new lectures, notes and inbox files, but never rebuild a page he is reading
// (that would drop the answers on screen, close the open folds and lose his place). «Ανανέωση» stays available.
function reading() {
  const c = course();
  if (!c) return false;
  // Lists follow the disk, and so does a tab that a part registered («Εξάσκηση»: it holds no text of his, and a lecture
  // the chat made while he was in a module must be there when he comes back to it); a page of text is being read.
  if (!state.item) return !['lectures', 'xrays', 'books'].includes(state.tab) && !Study.hasTab(state.tab);
  if (state.tab === 'xrays' || state.tab === 'books') return true;
  const l = (c.lectures || []).find(x => x.slug === state.item);
  return !!(l && l.ready);
}
const settled = () => state.mode !== 'folder' || !state.lib || !!state.slide || reading() || state.style !== null || state.make !== null || !!el('ws-path') || (state.screen !== null && Study.holds());
async function refreshOnReturn() {
  if (settled() || reloading) return;
  const before = JSON.stringify(state.lib);
  let lib; try { lib = await folder.library(); } catch (e) { return; }
  if (settled() || reloading || JSON.stringify(lib) === before) return;   // nothing new on disk: leave the page as it is
  const top = el('read').scrollTop;
  dropImages(); state.lib = lib; findIndex = null;
  Study.emit('library');
  if (state.course && !course()) { state.course = null; state.item = null; }
  await render();
  el('read').scrollTop = top;
}

// Desktop app: find the study folder, then show it.
// The study folder is kept and used as a full path only. The file functions understand «~», but the page tool is a
// program, and no program is handed a «~» that it would expand: with such a path every run of the tool fails. A path
// that starts with «~» gets the home folder in its place when the computer tells it; one that cannot be made whole
// (no home folder told, or a path that starts nowhere) is null, and is neither used nor recorded.
const isFullPath = p => /^([A-Za-z]:)?\//.test(p);
async function fullPath(p) {
  p = clean(p);
  if (isFullPath(p)) return p;
  if (p !== '~' && !p.startsWith('~/')) return null;
  let home = '';
  try { home = clean(await desktop.os.homedir()); } catch (e) { home = ''; }
  return isFullPath(home) ? home + p.slice(1) : null;
}
// A folder that is there but may not be read is not «no study folder there»: the computer's own privacy setting can keep
// one folder (Documents) from an app that has the permission for files. isWorkspace answers false for both, so the
// folder is asked for once more by its list: an answer, or «no such folder», is the ordinary case; any other refusal is
// said as what it is, with where to allow it.
async function folderRefused(p) {
  try { await desktop.fs.readdir(p); return false; }
  catch (e) { return !/ENOENT|ENOTDIR|no such file/i.test(errText(e)); }
}
let wsRefused = null;       // the recorded folder that findWorkspace could not read, when that is why it found none
async function findWorkspace() {
  wsRefused = null;
  const candidates = [];
  try { const cfg = JSON.parse(await desktop.fs.readFile(CONFIG, 'utf8')); if (cfg && cfg.path) candidates.push(cfg.path); } catch (e) { /* not recorded yet */ }
  try { const saved = localStorage.getItem('med-study-workspace'); if (saved) candidates.push(saved); } catch (e) { /* storage unavailable */ }
  // A path recorded with «~» by an earlier version is made whole here; the callers record what this returns.
  const missed = [];
  for (const p of candidates) { const c = await fullPath(p); if (c && await isWorkspace(c)) return c; if (c && !missed.includes(c)) missed.push(c); }
  for (const c of missed) if (await folderRefused(c)) { wsRefused = c; break; }
  return null;
}
async function isWorkspace(p) {
  try { return (await desktop.fs.exists(p + '/CLAUDE.md')) && (await desktop.fs.exists(p + '/docs/formats.md')); } catch (e) { return false; }
}
async function rememberWorkspace(p) {
  try { localStorage.setItem('med-study-workspace', p); } catch (e) { /* storage unavailable */ }
  try { await desktop.fs.mkdir('~/.med-study', { recursive: true }); await desktop.fs.writeFile(CONFIG, JSON.stringify({ path: p }) + '\n', 'utf8'); } catch (e) { /* the app still works this session */ }
}

let focusWired = false;
async function startFolder(ws, saved) {
  state.mode = 'folder'; state.ws = ws; source = folder;
  restore(saved);
  await reload();
  resume(saved);
  if (saved && saved.draft && el('ask-text')) { el('ask-text').value = saved.draft; grow(); }
  if (focusWired) return;
  focusWired = true;
  addEventListener('focus', refreshOnReturn);
  // The 1.3 page also looked here whether the folder had tools/app/app.json, to say that the folder held a newer app than
  // the page (afterStart). From 1.4 the app is those files, so only the line of a restart test that has just ended is said.
  probeAfterRestart().then(said => { if (!said) return; homeFoot.restart = said; const old = el('home-foot'); if (old) old.replaceWith(homeFootBox()); }, () => {});
}

function restore(saved) {
  if (!saved || !saved.course) return;
  state.course = saved.course; state.tab = saved.tab || 'lectures'; state.item = saved.item || null; state.part = saved.part || null;
}

async function startReader(saved) {
  state.mode = 'reader'; source = reader;
  try { state.lib = await reader.library(); state.bare = false; }
  catch (e) { state.lib = { synced: '', courses: [] }; state.bare = true; }   // no published notes at all: this is the app's own page
  restore(saved);
  if (state.course && !course()) { state.course = null; state.item = null; }
  await render();
  resume(saved);
  if (saved && saved.draft && el('ask-text')) { el('ask-text').value = saved.draft; grow(); }
}

function drawIcon() {
  const c = document.createElement('canvas'); c.width = c.height = 256;
  const g = c.getContext('2d');
  g.fillStyle = '#0f6e63'; g.beginPath(); g.roundRect(8, 8, 240, 240, 52); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.moveTo(128, 84); g.lineTo(56, 64); g.lineTo(56, 180); g.lineTo(128, 200); g.closePath(); g.fill();
  g.globalAlpha = 0.82;
  g.beginPath(); g.moveTo(128, 84); g.lineTo(200, 64); g.lineTo(200, 180); g.lineTo(128, 200); g.closePath(); g.fill();
  g.globalAlpha = 1;
  return c.toDataURL('image/png');
}

// ----- The hand-over (shell protocol 1). The page that loaded this code calls StudyApp.start with what it knows:
//   { protocol, mode: 'folder' | 'reader', desktop, ws, base, saved, manifest, way, notes, permission,
//     read(path), run(name, text), restore(), restart(why) }
let SHELL = null;
async function start(saved) {
  saved = saved || {};
  // An ordinary launch has nothing handed over from a reload: go back to the screen and place stored when he was last here.
  if (!saved.course) saved = Object.assign({}, stored(), { draft: saved.draft });
  desktop = SHELL.desktop || null;
  if (permAtStart === null && SHELL.permission) permAtStart = SHELL.permission;       // the first answer about the permission for files at this start (probeEnv)
  Study.begin(SHELL);                   // mode, version, the page's notes (ext.js)
  if (SHELL.mode !== 'folder') return startReader(saved);
  loading();
  desktop.app.dock.setIcon(drawIcon()).catch(() => {});
  // Set the window's size once. Calling this with options that differ from the window's own reloads the page.
  desktop.window.getOptions().then(o => {
    if (!o || !o.options || !Object.keys(o.options).length) return desktop.window.setOptions({ width: 1280, height: 800, minWidth: 720, minHeight: 520 });
  }).catch(() => {});
  // What an update must not interrupt: a run that is making notes, and a request of a screen that waits for its answer.
  Study.busy.add(() => making && making.state === 'running' ? 'τις σημειώσεις που φτιάχνονται' : null);
  Study.busy.add(() => screenCall ? 'την ανάγνωση που περιμένει απάντηση' : null);
  await startFolder(SHELL.ws, saved);
}

// ----- Wiring -----
el('nav-home').addEventListener('click', () => { if (state.lib) show(null); });
el('nav-new').addEventListener('click', () => { if (state.lib && state.mode === 'folder') openMake({ kind: 'course' }); });
el('refresh').addEventListener('click', () => { if (state.mode === 'folder') reload(); });
el('menu').addEventListener('click', () => { const open = el('app').classList.toggle('open'); el('menu').setAttribute('aria-expanded', String(open)); });
el('scrim').addEventListener('click', () => { el('app').classList.remove('open'); el('menu').setAttribute('aria-expanded', 'false'); });
el('ask-send').addEventListener('click', ask);
el('ask-stop').addEventListener('click', stopAsking);
el('ask-text').addEventListener('input', () => { el('ask-error').textContent = ''; grow(); });
el('ask-text').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(); } });
el('dock-toggle').addEventListener('click', () => { showLog(!chatOpen); if (chatOpen) el('dock-log').scrollTop = el('dock-log').scrollHeight; storeChat(); });
el('chat-new').addEventListener('click', newChat);
el('chat-undo').addEventListener('click', undoNewChat);
// A picture for the question: chosen with «Εικόνα», pasted into the box, or let go over the bar. Anything else that is
// dropped there is a new file for the study folder, which the window's own listener takes (below).
el('ask-pic').addEventListener('click', () => el('ask-file').click());
el('ask-file').addEventListener('change', () => { addPics([...el('ask-file').files]); el('ask-file').value = ''; });
el('ask-text').addEventListener('paste', e => {
  const files = [...((e.clipboardData && e.clipboardData.files) || [])].filter(isPicture);
  if (!files.length) return;
  if (!e.clipboardData.getData('text')) e.preventDefault();
  addPics(files);
});
el('dock').addEventListener('dragover', e => {
  e.preventDefault();
  if ([...((e.dataTransfer && e.dataTransfer.items) || [])].some(i => i.kind === 'file' && /^image\//.test(i.type))) el('dock').classList.add('over');
});
el('dock').addEventListener('dragleave', e => { if (!el('dock').contains(e.relatedTarget)) el('dock').classList.remove('over'); });
el('dock').addEventListener('drop', e => {
  el('dock').classList.remove('over');
  const files = [...(e.dataTransfer ? e.dataTransfer.files : [])].filter(isPicture);
  if (!files.length) return;
  e.preventDefault(); e.stopPropagation();
  addPics(files);
});
// «Ρώτα για αυτό» follows the selection: it is offered once the press that made the selection is over, moves with the
// page, and goes away with the selection. Pressing it must not take the selection away before the press lands.
document.addEventListener('selectionchange', offerQuote);
document.addEventListener('pointerdown', e => { if (e.target !== el('ask-about')) held = true; }, true);
for (const type of ['pointerup', 'pointercancel']) document.addEventListener(type, () => { held = false; offerQuote(); }, true);
addEventListener('scroll', () => { if (passage) offerQuote(); }, true);
addEventListener('resize', () => { if (passage) offerQuote(); });
el('ask-about').addEventListener('mousedown', e => e.preventDefault());
el('ask-about').addEventListener('click', quotePassage);
el('find-text').addEventListener('input', () => find(el('find-text').value, false));
el('find-text').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); find(el('find-text').value, true); } });
// The choices of «Εξαγωγή» close when he presses anywhere else, and when the page under them moves.
document.addEventListener('click', e => { const mine = e.target instanceof Element ? e.target.closest('.exp') : null; closePops(mine ? mine.querySelector('.pop') : null); });
addEventListener('scroll', () => closePops(), true);
addEventListener('resize', () => closePops());
el('slide-close').addEventListener('click', closeSlide);
el('slide-prev').addEventListener('click', () => stepSlide(-1));
el('slide-next').addEventListener('click', () => stepSlide(1));
el('slide-where').addEventListener('click', nextCited);
el('slide-zoom').addEventListener('click', () => { const z = el('slide-img').classList.toggle('zoom'); el('slide-zoom').setAttribute('aria-pressed', String(z)); });
el('slide-img').addEventListener('error', () => { el('slide-img').hidden = true; el('slide-missing').hidden = false; });
document.addEventListener('keydown', e => {
  // A key that a piece has taken for itself (it called preventDefault), or any key inside a piece that wants them all.
  if (e.defaultPrevented || (e.target.closest && e.target.closest('[data-own-keys]'))) return;
  if (e.target && /^(TEXTAREA|INPUT)$/.test(e.target.tagName)) return;
  if (e.key === 'Escape') { if (document.querySelector('.pop:not([hidden])')) { closePops(); return; } closeSlide(); }
  if (e.key === 'ArrowLeft') stepSlide(-1);
  if (e.key === 'ArrowRight') stepSlide(1);
});
// A file let go anywhere in the window is taken (desktop app); elsewhere the drop is only kept from replacing the page.
addEventListener('dragover', e => e.preventDefault());
addEventListener('drop', e => { e.preventDefault(); if (Study.allows('drops')) takeFiles([...(e.dataTransfer ? e.dataTransfer.files : [])]); });
// His place is stored a moment after he stops scrolling, and when the window goes away. The one-shot timer only spares
// the storage a write per scrolled pixel; it reads nothing and asks nothing.
let placeTimer = 0;
el('read').addEventListener('scroll', () => {
  el('topbar').classList.toggle('stuck', el('read').scrollTop > 2);
  clearTimeout(placeTimer); placeTimer = setTimeout(savePlace, 300);
}, { passive: true });
addEventListener('pagehide', savePlace);

// What the page calls. start: once, with the hand-over. late: when the files marked "after": "start" are in.
// snapshot: a new version of the page reloads it; where he was and what he had typed are handed to the next start.
var StudyApp = {                        // «var»: it must be window.StudyApp
  async start(shell) { SHELL = shell; await start(shell.saved); Study.emit('started'); },
  late(info) { Study.emit('loaded', info); },
  snapshot() { return Object.assign({ course: state.course, tab: state.tab, item: state.item, part: state.part, slide: state.slide, draft: (el('ask-text') || {}).value || '' }, spot()); },
};
