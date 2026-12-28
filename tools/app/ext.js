// ---------- Extension points (window.Study) ----------
// What the app's own screens are built from stays where it was. This file is for what is added to them: «Εξάσκηση»
// (practice.js), the updater (update.js), his own additions (addons.js and what it loads). Each registers pieces under
// a name of its own (its «owner»), and the core calls them at the few places listed in «core only» below.
//
//   slots      a piece of an existing screen: 'home', 'lecture.bar', 'slide.panel', 'foot', 'app.sections'
//   tabs       one more tab of a course
//   screens    a whole view in #view, opened with Study.open(id, args) and left with Study.close()
//   notices    calm lines above the page (#notices); they stay across redraws
//   events     'started' (once, after the first screen), 'loaded' (once, after the late files), 'library', 'render'
//   busy       what must not be interrupted (an update asks Study.isBusy())
//
// Every function a piece hands over (draw, when, leave, run, back, an event's) is called through guard(): one that
// throws costs its own piece and one line in Study.failed, and the screen around it is drawn. An addition (an owner
// «x-…») that fails three times in one opening loses everything it registered until the next one.
// Nothing here runs anything by itself: no timer, no request, no file read before StudyApp.start (begin).
var Study = (() => {
  const SLOTS = ['home', 'lecture.bar', 'slide.panel', 'foot', 'app.sections'];
  const OWN_TABS = ['lectures', 'xrays', 'learnings', 'glossary', 'outline', 'revision', 'books'];
  const EVENTS = ['started', 'loaded', 'library', 'render'];
  const SETTINGS = '~/.med-study/app.json', JOURNAL = '/.update/app/journal.json';
  const NOT_OPEN = 'Αυτό το κομμάτι δεν άνοιξε.', NOT_OPEN_AGAIN = NOT_OPEN + ' Δοκίμασε ξανά.';
  const UPDATE = 'ενημέρωσε τον χώρο μου';
  const pieces = [], tabs = [], listeners = [], busies = [], modules = [], failed = [];
  const screens = new Map(), notices = new Map(), sheets = new Map(), provided = {}, faults = {};
  const filled = new Map();       // slot name → what is on screen there: { box, ctx, mark, section, parts, left }
  let panelPath = null;           // the slide whose pieces are in #slide-extra
  let drawing = 0, memo = new Map(), told = null, locked = false, writing = Promise.resolve(), saidUndone = false;

  // ----- guard -----
  const isAddition = owner => /^x-/.test(owner);
  const thenable = v => !!v && typeof v.then === 'function';
  function record(owner, where, e) {
    failed.push({ owner: owner, where: where, said: errText(e).slice(0, 300), at: new Date().toISOString() });
    if (failed.length > 200) failed.shift();
    try { console.warn('Study: ' + owner + ' · ' + where, e); } catch (e2) { /* no console */ }
    if (!isAddition(owner)) return;
    faults[owner] = (faults[owner] || 0) + 1;
    if (faults[owner] === 3) drop(owner);
  }
  // { ok, value }: the call as it went. A promise that rejects is caught by landed().
  function attempt(owner, where, fn, args) {
    try { return { ok: true, value: fn(...args) }; } catch (e) { record(owner, where, e); return { ok: false, value: null }; }
  }
  const landed = (owner, where, p) => Promise.resolve(p).then(v => ({ ok: true, value: v }), e => { record(owner, where, e); return { ok: false, value: null }; });
  function guard(owner, where, fn, ...args) {
    if (typeof fn !== 'function') { record(owner, where, 'not a function'); return null; }
    const r = attempt(owner, where, fn, args);
    return thenable(r.value) ? landed(owner, where, r.value).then(x => x.value) : r.value;
  }
  // Everything an owner registered, taken away (an addition's third failure).
  function drop(owner) {
    for (const list of [pieces, tabs, listeners, busies]) for (let i = list.length - 1; i >= 0; i -= 1) if (list[i].owner === owner) list.splice(i, 1);
    for (let i = modules.length - 1; i >= 0; i -= 1) {
      if (modules[i].owner !== owner) continue;
      const all = window.StudyModules, at = Array.isArray(all) ? all.indexOf(modules[i].mod) : -1;
      if (at >= 0) all.splice(at, 1);
      modules.splice(i, 1);
    }
    for (const [id, s] of screens) if (s.owner === owner) screens.delete(id);
    for (const [id, n] of notices) if (n.owner === owner) notices.delete(id);
    if (sheets.has(owner)) { sheets.get(owner).remove(); sheets.delete(owner); }
    drawNotices();
    Promise.resolve().then(refresh);            // its pieces leave the screen that is up
  }
  // What a drawing asks to be told when it is left. After that moment a late arrival is told at once.
  function leaver() {
    const fns = [];
    let gone = false;
    return { gone: () => gone,
      add(owner, where, fn) { if (gone) guard(owner, where, fn); else fns.push([owner, where, fn]); },
      run() { gone = true; for (const [owner, where, fn] of fns.splice(0)) guard(owner, where, fn); } };
  }
  let up = leaver();              // the screen or the tab that is drawn now; sweep() leaves it

  // own(): the quiet ctx of the module that the same owner registered (5.5), made at the first call and ended when
  // the piece is left. null when the owner has no module or the practice part is not there.
  function ownOf(owner, left) {
    let made = null;
    return () => {
      if (made) return made.ctx;
      const m = modules.find(x => x.owner === owner);
      if (left.gone() || !m || typeof provided.ownCtx !== 'function') return null;
      const r = attempt(owner, 'own', provided.ownCtx, [m.mod]);
      if (!r.ok || !r.value || !r.value.ctx) return null;
      made = r.value;
      left.add(owner, 'own leave', () => { if (typeof made.leave === 'function') made.leave(); });
      return made.ctx;
    };
  }

  // ----- slots -----
  function leaveSlot(name) {
    const f = filled.get(name);
    if (!f) return;
    filled.delete(name);
    f.left.run();
    if (f.section) f.section.remove();
    f.mark.remove();
  }
  // Puts what the pieces of a slot draw into one <section class="slot" data-slot="…"> (it lays nothing out itself:
  // «display: contents»), which is in the document only while a piece drew something. A piece that draws later (a
  // promise) lands at its own place among the others. Resolves when every piece has drawn: [{ owner, id, ok, drew }].
  function fill(name, box, ctx, at) {
    leaveSlot(name);
    const f = { box: box, ctx: ctx || {}, mark: document.createComment(' ' + name + ' '), section: null, parts: [], left: leaver() };
    filled.set(name, f);
    if (at) at.replaceWith(f.mark); else box.append(f.mark);
    const mine = pieces.filter(p => p.name === name).sort((a, b) => a.order - b.order);
    const put = (i, value, ok) => {
      if (filled.get(name) !== f) return false;
      const nodes = ok ? (Array.isArray(value) ? value : [value]).filter(n => n instanceof Node) : [node('span', { class: 'note', text: NOT_OPEN })];
      if (!nodes.length) return false;
      f.parts[i] = nodes;
      if (!f.section) { f.section = node('section', { class: 'slot', 'data-slot': name }); f.mark.before(f.section); }
      let next = null;
      for (let k = i + 1; k < mine.length && !next; k += 1) if (f.parts[k] && f.parts[k][0].parentNode === f.section) next = f.parts[k][0];
      for (const n of nodes) f.section.insertBefore(n, next);
      return ok;
    };
    return Promise.all(mine.map((p, i) => {
      const where = name + ' ' + p.piece.id, out = { owner: p.owner, id: p.piece.id, ok: true, drew: false };
      const c = Object.assign({}, f.ctx, { own: ownOf(p.owner, f.left) });
      if (typeof p.piece.when === 'function') { const w = attempt(p.owner, where + ' when', p.piece.when, [c]); if (!w.ok || !w.value) return Object.assign(out, { ok: w.ok }); }
      const r = attempt(p.owner, where + ' draw', p.piece.draw, [c]);
      if (typeof p.piece.leave === 'function') f.left.add(p.owner, where + ' leave', p.piece.leave);
      // (what a piece hands back may be something that cannot be put there: that is the piece's failure too)
      const done = x => { try { return Object.assign(out, { ok: x.ok, drew: put(i, x.value, x.ok) }); } catch (e) { record(p.owner, where + ' draw', e); return Object.assign(out, { ok: false, drew: false }); } };
      return thenable(r.value) ? landed(p.owner, where + ' draw', r.value).then(done) : done(r);
    }));
  }
  // The pieces beside an open slide (#slide-extra): only in the installed app, and only for a numbered slide of a
  // lecture the library knows. The same slide again changes nothing.
  function panel(path, again) {
    path = path || null;
    if (path === panelPath && !again) return;
    panelPath = path;
    leaveSlot('slide.panel');
    const box = el('slide-extra');
    if (!box) return;
    box.textContent = '';
    if (!path || state.mode !== 'folder' || !state.lib) return;
    const l = slideLecture(path), m = l && path.startsWith(l.path + '/slides/') ? /^p(\d+)\.[a-z]+$/i.exec(path.slice(l.path.length + 8)) : null;
    if (!m) return;
    fill('slide.panel', box, { path: path, course: state.lib.courses.find(k => (k.lectures || []).includes(l)), lecture: l, n: Number(m[1]) });
  }
  // Every slot that is still on screen is filled again, each at its own place, and so is the open slide's.
  function refresh() {
    for (const [name, f] of [...filled]) {
      if (name === 'slide.panel' || !f.box.isConnected) continue;
      const at = document.createComment('');
      f.mark.before(at);
      fill(name, f.box, f.ctx, at);
    }
    if (state.slide) panel(state.slide, true);
  }
  // The start of every draw: what was on screen is left (the pieces beside a slide stay: the slide does).
  function sweep() {
    for (const name of [...filled.keys()]) if (name !== 'slide.panel') leaveSlot(name);
    const old = up;
    up = leaver(); memo = new Map();
    old.run();
  }

  // ----- tabs -----
  // The course's own tabs with the registered ones put in, each after the tab it names (registered first, first).
  function tabsOf(c, list) {
    const out = list.slice(), last = {};
    for (const t of tabs) {
      const k = t.tab.key + '|' + (c && c.slug);
      if (!memo.has(k)) memo.set(k, typeof t.tab.when !== 'function' || !!guard(t.owner, 'tab ' + t.tab.key + ' when', t.tab.when, c));
      if (!memo.get(k)) continue;
      const after = t.tab.after || 'lectures', i = out.findIndex(x => x[0] === (last[after] || after));
      out.splice(i < 0 ? out.length : i + 1, 0, [t.tab.key, String(t.tab.label)]);
      last[after] = t.tab.key;
    }
    return out;
  }
  async function drawTab(key, body, c) {
    const t = tabs.find(x => x.tab.key === key), where = 'tab ' + key + ' draw';
    const r = attempt(t.owner, where, t.tab.draw, [body, c, { own: ownOf(t.owner, up) }]);
    const x = thenable(r.value) ? await landed(t.owner, where, r.value) : r;
    if (!x.ok && body.isConnected) { body.textContent = ''; body.append(node('p', { class: 'empty', text: NOT_OPEN })); }
  }

  // ----- screens -----
  const screenUp = () => (state.screen ? screens.get(state.screen.id) || null : null);
  const BACK = { label: '‹ Πίσω', go: () => close() };
  // render() hands the view over while state.screen is set: the crumb, the way back in the bar, the screen itself.
  async function draw(view) {
    const s = state.screen, entry = screens.get(s.id), my = (drawing += 1), left = up, owner = entry ? entry.owner : 'core', where = 'screen ' + s.id;
    const way = b => { if (b && b.label && typeof b.go === 'function') el('bar-slot').append(node('button', { class: 'tab', type: 'button', text: String(b.label), on: { click: () => guard(owner, where + ' back', b.go) } })); };
    const broken = () => { if (state.screen !== s || my !== drawing) return; view.textContent = ''; view.append(node('p', { class: 'empty', text: NOT_OPEN_AGAIN })); };
    el('crumb').textContent = '';
    if (!entry) { record('core', where, 'no such screen'); way(BACK); return broken(); }
    const sc = entry.screen;
    if (typeof sc.crumb === 'function') el('crumb').textContent = String(guard(owner, where + ' crumb', sc.crumb, s.args) || '');
    way(sc.back === undefined ? BACK : typeof sc.back === 'function' ? guard(owner, where + ' back', sc.back, s.args) : null);
    const r = attempt(owner, where + ' draw', sc.draw, [view, s.args, { own: ownOf(owner, left) }]);
    const x = thenable(r.value) ? await landed(owner, where + ' draw', r.value) : r;
    if (typeof x.value === 'function') left.add(owner, where + ' leave', x.value);
    if (!x.ok) broken();
  }
  async function open(id, args) {
    savePlace(); closeSlide();
    state.search = null; state.style = null; state.make = null;
    state.screen = { id: String(id), args: args || {} };
    el('app').classList.remove('open'); el('menu').setAttribute('aria-expanded', 'false');
    const drawn = render();
    el('read').scrollTop = 0;
    await drawn;
  }
  // Back to the place under the screen, where he was in it.
  async function close() {
    if (state.screen === null) return;
    state.screen = null;
    if (!state.lib) { await reload(); return; }
    await render();
    resume(stored());
    await refreshOnReturn();
  }

  // ----- notices -----
  const said = key => key !== undefined && key !== null;
  function drawNotices() {
    const box = el('notices');
    if (!box) return;
    box.textContent = '';
    for (const [id, n] of [...notices].sort((a, b) => a[1].order - b[1].order)) {
      const key = n.notice.key;
      // A notice with a key waits until the settings say whether he has pressed «Εντάξει» on it before.
      if (said(key) && (told === null || told[id] === String(key))) continue;
      const row = node('div', { class: 'notice', 'data-notice': id }, [node('span', { role: 'status', text: String(n.notice.text) })]);
      for (const a of (Array.isArray(n.notice.actions) ? n.notice.actions : [])) {
        row.append(node('button', { class: (a.primary ? 'primary' : 'quiet') + ' small', type: 'button', text: String(a.label), on: { click: () => guard(n.owner, 'notice ' + id + ' ' + a.label, a.run) } }));
      }
      if (said(key)) row.append(node('button', { class: 'quiet small', type: 'button', text: 'Εντάξει', on: { click: () => {
        told[id] = String(key); drawNotices();
        settings.change(s => { s.told = Object.assign({}, s.told, { [id]: String(key) }); });
      } } }));
      box.append(row);
    }
  }

  // ----- settings: ~/.med-study/app.json, shared by the built-in files. Never written after a read that failed. -----
  const DEFAULTS = () => ({ format: 'study-app-settings/1', update: { check: true, seen: null, failed: false, bad: null }, addons: { on: true, loading: false, ok: {} }, told: {} });
  const plain = v => !!v && typeof v === 'object' && !Array.isArray(v);
  const files = () => (root.mode === 'folder' && root.shell && root.shell.desktop && root.shell.desktop.fs) || null;
  async function readSettings() {
    const fs = files(), d = DEFAULTS();
    if (!fs) return d;
    try {
      if (!(await fs.exists(SETTINGS))) return d;
      const v = JSON.parse(await fs.readFile(SETTINGS, 'utf8'));
      if (!plain(v) || v.format !== d.format) throw new Error('not the settings');
      const s = Object.assign(d, v);
      for (const k of ['update', 'addons', 'told']) s[k] = Object.assign(DEFAULTS()[k], plain(v[k]) ? v[k] : {});
      if (!plain(s.addons.ok)) s.addons.ok = {};
      return s;
    } catch (e) { locked = true; return DEFAULTS(); }
  }
  const settings = {
    read: readSettings,
    // One at a time: read, change, write. false: nothing was written.
    change(fn) {
      const go = async () => {
        const fs = files();
        if (!fs || locked) return false;
        const s = await readSettings();
        if (locked) return false;
        try { fn(s); } catch (e) { record('core', 'settings', e); return false; }
        try { await fs.mkdir('~/.med-study', { recursive: true }); await fs.writeFile(SETTINGS, JSON.stringify(s, null, 2) + '\n', 'utf8'); return true; }
        catch (e) { return false; }
      };
      return (writing = writing.then(go, go));
    },
  };

  // ----- styles -----
  // An addition styles only what carries its own name: every selector starts with .x-<id> or .m-x-<id>. The browser's
  // own reading of the text is what is checked. The first thing that is not allowed, or ''.
  function stray(owner, css) {
    if (/@import/i.test(css)) return '@import';              // a stylesheet from elsewhere: never, and never asked for either
    const doc = document.implementation.createHTMLDocument(''), st = doc.createElement('style');
    st.textContent = css; doc.head.append(st);
    if (!st.sheet) return 'style';
    const mine = sel => ['.' + owner, '.m-' + owner].some(p => sel.startsWith(p) && !/[A-Za-z0-9]/.test(sel.charAt(p.length)));
    const walk = rules => {
      for (const r of rules) {
        if (typeof r.selectorText === 'string') {
          let flat = r.selectorText, was = '';
          while (was !== flat) { was = flat; flat = flat.replace(/\([^()]*\)/g, ''); }
          const bad = flat.split(',').map(s => s.trim()).find(s => !mine(s));
          if (bad) return bad;
        } else if (typeof r.conditionText === 'string' && r.cssRules) { const bad = walk(r.cssRules); if (bad) return bad; }
        else if (typeof r.name === 'string' && r.cssRules) { if (!r.name.startsWith(owner)) return '@keyframes ' + r.name; }
        else return String(r.cssText).split('{')[0].trim().slice(0, 60) || 'style';
      }
      return '';
    };
    return walk(st.sheet.cssRules);
  }
  function styles(owner, css) {
    css = String(css);
    if (isAddition(owner)) { const bad = stray(owner, css); if (bad) throw new Error(bad); }
    if (!sheets.has(owner)) { const st = node('style', { 'data-owner': owner }); document.head.append(st); sheets.set(owner, st); }
    sheets.get(owner).textContent = css;
  }

  // ----- the screen «Η εφαρμογή» and what the page noted at this start -----
  // Grey and selectable, at the bottom: what he would read to Claude when something does not work.
  function tech() {
    const sh = root.shell || {}, lines = ['Φόρτωση του κώδικα: ' + (sh.way || '—')];
    for (const n of (sh.notes || [])) {
      lines.push(n.kind === 'part-failed' ? 'tools/app/' + n.file + ': ' + n.said : n.kind === 'lib-failed' ? 'Βιβλιοθήκη που δεν φορτώθηκε: ' + n.name
        : n.kind + (n.from ? ' ' + n.from + ' → ' + n.to : '') + (n.by ? ' (' + n.by + ')' : '') + (n.said ? ': ' + n.said : ''));
    }
    for (const f of failed) lines.push(f.owner + ' · ' + f.where + ': ' + f.said);
    return node('div', { class: 'apptech', id: 'app-tech' }, lines.map(t => node('p', { text: t })));
  }
  const APP = { id: 'app', dock: false, crumb: () => 'Η εφαρμογή',
    async draw(view, args) {
      const first = node('div', { id: 'app-update' });
      // The updater's section is the first one. When its file did not load, or its section did not draw, the way to a
      // new version is still said here: the sentence for the chat.
      const without = () => { if (!first.isConnected || first.childElementCount) return; first.append(node('div', { class: 'box', id: 'app-no-update' }, [
        node('p', { text: 'Η εφαρμογή δεν μπορεί να ελέγξει μόνη της για νέα έκδοση αυτή τη φορά.' }),
        node('p', { text: 'Γράψε στο Claude, μέσα στον φάκελο μελέτης: «' + UPDATE + '».' }), phrase(UPDATE).actions])); };
      view.append(node('h1', { text: 'Η εφαρμογή' }), node('p', { class: 'sub', text: 'Έκδοση ' + root.version }), first);
      if (!pieces.some(p => p.owner === 'update' && p.name === 'app.sections')) without();
      const drawn = fill('app.sections', view, { args: args });
      view.append(tech());
      if (!(await drawn).some(d => d.owner === 'update' && d.drew)) without();
    } };
  // The page's notes of this start, said once each as a calm line.
  function tell() {
    const sh = root.shell || {}, notes = sh.notes || [];
    const parts = notes.filter(n => n.kind === 'part-failed').map(n => n.file).concat(notes.filter(n => n.kind === 'lib-failed').map(n => n.name));
    if (parts.length) {
      root.notices.set('part-failed', { text: 'Ένα κομμάτι της εφαρμογής δεν φορτώθηκε αυτή τη φορά. Τα υπόλοιπα δουλεύουν κανονικά.', order: 20, key: root.version + ' ' + parts.join(' '),
        actions: root.mode === 'folder' ? [{ label: 'Λεπτομέρειες', run: () => open('app', {}) }] : [] });
    }
    const u = notes.find(n => n.kind === 'update-undone');
    if (!u || saidUndone) return;
    saidUndone = true;
    const from = u.from || root.version;
    root.notices.set('update-undone', { order: 10, text: u.by === 'press' ? 'Η έκδοση ' + u.to + ' δεν άνοιξε και γύρισες στην ' + from + '. Όλα είναι όπως πριν.'
      : 'Μια ενημέρωση είχε μείνει στη μέση και αναιρέθηκε. Όλα είναι όπως πριν, στην έκδοση ' + from + '.',
      actions: [{ label: 'Εντάξει', run: () => root.notices.set('update-undone', null) }] });
    // Said: the journal of that update is marked, so that the next opening does not say it again. It is written only
    // over a journal that was read just now and still says «rolled-back», and beside it, then renamed in: a write that
    // is cut never leaves half a journal (as update.js and the page write it).
    const fs = files(), file = sh.ws + JOURNAL;
    if (fs) fs.readFile(file, 'utf8').then(text => { const j = JSON.parse(text); if (plain(j) && j.state === 'rolled-back') return fs.writeFile(file + '.tmp', JSON.stringify(Object.assign(j, { state: 'told' })) + '\n', 'utf8').then(() => fs.rename(file + '.tmp', file)); }).catch(() => {});
  }

  // ----- Study, as one owner sees it -----
  const remover = (list, entry) => () => { const i = list.indexOf(entry); if (i >= 0) list.splice(i, 1); };
  const nothing = () => {};
  function bind(owner, o) {
    const refuse = (where, why) => { record(owner, where, why); return nothing; };
    return Object.assign(o, {
      id: owner, owner: owner,
      slots: { add(name, piece) {
        if (!SLOTS.includes(name)) return refuse('slots.add', 'no slot named ' + name);
        if (!piece || typeof piece.draw !== 'function') return refuse('slots.add ' + name, 'a piece needs draw()');
        const entry = { owner: owner, name: name, piece: piece, order: typeof piece.order === 'number' ? piece.order : 100 };
        pieces.push(entry);
        return remover(pieces, entry);
      } },
      tabs: { add(tab) {
        if (!tab || typeof tab.key !== 'string' || !tab.key || typeof tab.draw !== 'function') return refuse('tabs.add', 'a tab needs a key and draw()');
        if (OWN_TABS.includes(tab.key) || tabs.some(t => t.tab.key === tab.key && t.owner !== owner)) return refuse('tabs.add', 'the tab «' + tab.key + '» is there already');
        const entry = { owner: owner, tab: tab }, old = tabs.findIndex(t => t.tab.key === tab.key);
        if (old >= 0) tabs.splice(old, 1, entry); else tabs.push(entry);
        return remover(tabs, entry);
      } },
      screens: { add(screen) {
        if (!screen || typeof screen.id !== 'string' || !screen.id || typeof screen.draw !== 'function') return refuse('screens.add', 'a screen needs an id and draw()');
        if (screens.has(screen.id) && screens.get(screen.id).owner !== owner) return refuse('screens.add', 'the screen «' + screen.id + '» is there already');
        const entry = { owner: owner, screen: screen };
        screens.set(screen.id, entry);
        return () => { if (screens.get(screen.id) === entry) screens.delete(screen.id); };
      } },
      notices: { set(id, notice) {
        id = String(id);
        if (notices.has(id) && notices.get(id).owner !== owner) { record(owner, 'notices.set', 'the notice «' + id + '» is another part\'s'); return; }
        if (notice) notices.set(id, { owner: owner, notice: notice, order: typeof notice.order === 'number' ? notice.order : 100 }); else notices.delete(id);
        drawNotices();
      } },
      on(event, fn) {
        if (!EVENTS.includes(event) || typeof fn !== 'function') return refuse('on', 'no event named ' + event);
        const entry = { owner: owner, event: event, fn: fn };
        listeners.push(entry);
        return remover(listeners, entry);
      },
      busy: { add(fn) {
        if (typeof fn !== 'function') return refuse('busy.add', 'not a function');
        const entry = { owner: owner, fn: fn };
        busies.push(entry);
        return remover(busies, entry);
      } },
      styles(css) { styles(owner, css); },
      // = window.StudyModules.push, with the owner remembered (own() finds the module by it).
      module(mod) { (window.StudyModules = window.StudyModules || []).push(mod); modules.push({ owner: owner, mod: mod }); },
    });
  }
  // An addition's main.js calls Study.addon(id, setup): the call is only recorded here; addons.js reads the record
  // (Study.addon.calls) after it ran the file, and calls setup itself.
  function addon(id, setup) { addon.calls.push({ id: id, setup: setup }); }
  addon.calls = [];

  const root = bind('core', {
    api: 1, apiOldest: 1,           // an addition made for api n loads while apiOldest <= n <= api
    version: '', mode: null, shell: null,
    as: owner => bind(String(owner), Object.create(root)),
    open: open, close: close,
    current: () => (state.screen ? { id: state.screen.id, args: state.screen.args } : null),
    emit(event, detail) { for (const l of listeners.filter(x => x.event === event)) guard(l.owner, 'on ' + event, l.fn, detail); },
    isBusy() { for (const b of busies.slice()) { const what = guard(b.owner, 'busy', b.fn); if (typeof what === 'string' && what) return what; } return null; },
    ui: { node: node,
      button: (label, kind) => node('button', { class: kind || 'quiet', type: 'button', text: label }),
      line: (text, kind) => node('p', { class: kind || 'note', text: text }),
      copyPhrase: text => phrase(text).box },
    go: (course, tab, item) => show(course || null, tab, item),
    library: () => (state.lib ? JSON.parse(JSON.stringify(state.lib.courses)) : []),
    canAsk: () => !!state.sample,
    settings: settings,
    addon: addon,
    // built-in files only: practice.js gives the maker of a module's quiet ctx
    provide(name, fn) { provided[name] = fn; },
    // ----- core only -----
    // StudyApp.start: the hand-over is known (mode, version, the page's notes).
    begin(handover) {
      root.shell = handover; root.mode = handover.mode; root.version = String((handover.manifest && handover.manifest.version) || '');
      if (root.mode !== 'folder') screens.delete('app');       // the screen «Η εφαρμογή» is the installed app's
      readSettings().then(s => { told = Object.assign({}, s.told, told || {}); drawNotices(); });
    },
    fill: (name, box, ctx) => fill(name, box, ctx),
    refresh: refresh, draw: draw, sweep: sweep,
    panel: path => panel(path, false),
    holds() { const e = screenUp(); return !e || typeof e.screen.hold !== 'function' ? true : !!guard(e.owner, 'screen ' + state.screen.id + ' hold', e.screen.hold); },
    // false only while a screen that said «dock: false» (or «drops: false») is up.
    allows(what) { const e = screenUp(); return !(e && e.screen[what] === false); },
    tabsOf: tabsOf, hasTab: key => tabs.some(t => t.tab.key === key), drawTab: drawTab,
    guard: guard, failed: failed,
  });
  root.screens.add(APP);          // the core's own, from the first moment: no other part can take its name
  root.on('started', tell);
  root.on('loaded', () => { tell(); refresh(); });
  return root;
})();
