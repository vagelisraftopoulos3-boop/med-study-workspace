// practice.js: «Εξάσκηση» (the hub, the tab, the lecture menu, the module screen, the marks beside a slide, and the
// backend the nine modules in modules/ are given). Installed app only.
//
// A «script» of the manifest without «after»: it runs after the unit and before StudyApp.start, so it names the unit's
// own functions (state, node, show, mdBox, …) and registers everything through window.Study (ext.js). It draws nothing
// and reads nothing while it loads. study-ctx.js and the modules arrive later («after: start»): until the event
// «loaded» the hub and the tab say «Φόρτωση…», and the lecture menu and the marks area draw nothing.
//
// What it never does: ask Claude (only a module's own job does, on his press), write outside my/ (the modules' files
// are under my/courses/<course>/practice/<id>/; a download he asked for goes through saveDownload), delete anything
// (the Trash), count against him (no number on the home entry, no streak, badge or reminder anywhere).
(() => {
  'use strict';
  if (!window.Study) return;
  const S = Study.as('practice');

  // The nine modules, in the order of their cards (INTERFACE.md, section 1). A file that did not load is known by its title here.
  const BUILT = [['quiz', 'Κουίζ'], ['cards', 'Κάρτες'], ['explain', 'Εξήγησέ το'], ['papers', 'Παλιά θέματα'], ['cover', 'Κρύψε και θυμήσου'],
    ['plan', 'Πλάνο και συνδέσεις'], ['cases', 'Περιστατικά'], ['oral', 'Προφορικά'], ['marks', 'Από το αμφιθέατρο']];
  const SAID = {
    name: 'Εξάσκηση',
    entry: 'Κουίζ, κάρτες, παλιά θέματα, περιστατικά και άλλα, από το δικό σου υλικό.',
    hub: 'Διάλεξε με τι θέλεις να εξασκηθείς. Όλα βγαίνουν από το δικό σου υλικό.',
    loading: 'Φόρτωση…',
    own: 'Δικά σου',
    home: '‹ Όλα τα μαθήματα',
    missing: title => 'Το «' + title + '» δεν φορτώθηκε αυτή τη φορά.',
    none: 'Η «Εξάσκηση» δεν φορτώθηκε αυτή τη φορά. Τα υπόλοιπα δουλεύουν κανονικά.',
    broken: 'Αυτό το κομμάτι δεν άνοιξε. Δοκίμασε ξανά.',
    busy: 'μια εξάσκηση που περιμένει απάντηση',
  };

  // ----- The modules that are in the page -----
  const usable = m => !!m && typeof m.id === 'string' && typeof m.title === 'string' && typeof m.render === 'function' && Array.isArray(m.places);
  const all = () => (Array.isArray(window.StudyModules) ? window.StudyModules : []).filter(usable);
  const find = id => all().find(m => m.id === id) || null;
  const built = () => BUILT.map(b => find(b[0])).filter(Boolean);
  // What his additions registered (Study.module): an id of the form x-…, each once.
  const added = () => all().filter((m, i, list) => /^x-[a-z0-9-]{2,30}$/.test(m.id) && list.findIndex(k => k.id === m.id) === i);
  const offered = kind => built().concat(added()).filter(m => m.places.includes(kind));
  const slugOf = x => x && typeof x === 'object' ? x.slug : x || null;
  const courseOf = slug => (state.lib ? state.lib.courses : []).find(c => c.slug === slug) || null;
  const lectureOf = (c, slug) => (c && (c.lectures || []).find(l => l.slug === slug)) || null;

  let loaded = false;           // the event «loaded» has fired: study-ctx.js and the modules that could load are in
  let drew = false;             // a piece of the lecture bar or of the slide panel was asked to draw since then
  const live = new Set();       // every ctx that may hold a job: the module on screen, the areas beside the open slide
  const quiet = new Set();      // the ctxs of card lines that are still being read
  const waiting = [];           // hub or tab bodies that say «Φόρτωση…»

  // A record for the grey lines of «Η εφαρμογή» (Study.failed). What failed is also on the console.
  function record(where, e) {
    try { Study.failed.push({ owner: 'practice', where: where, said: errText(e).slice(0, 300), at: new Date().toISOString() }); } catch (e2) { /* the list is not there: the console has it */ }
  }
  function failed(where, e) { console.error('practice', where, e); record(where, e); }

  // ----- The backend study-ctx.js builds a module's ctx on (INTEGRATION.md, section 4) -----
  // Reads may reach what the library names; a write or a move to the Trash only inside my/ of his study folder.
  const mine = p => typeof p === 'string' && !!state.ws && p.startsWith(state.ws + '/my/') && !/(^|\/)\.\.(\/|$)/.test(p);
  const outside = p => Promise.reject(new Error('EPERM: not inside my/: ' + p));
  const dirOf = p => p.slice(0, p.lastIndexOf('/'));
  const memory = new Map();     // stands in for the page's storage where that throws
  const storage = {
    getItem(key) { if (memory.has(key)) return memory.get(key); try { return localStorage.getItem(key); } catch (e) { return null; } },
    setItem(key, value) { try { localStorage.setItem(key, value); memory.delete(key); } catch (e) { memory.set(key, String(value)); } },
  };
  const backend = {
    now: () => new Date(),
    library: async () => state.lib.courses,
    fs: {
      exists: p => desktop.fs.exists(p),
      read: p => desktop.fs.readFile(p, 'utf8'),           // rejects when the file cannot be read: never folder.maybe
      readBlob: async (p, type) => new Blob([await desktop.fs.readFile(p)], { type: type }),
      // No check here that refuses a write after leave(): a save that starts while the view closes must land (marks).
      async write(p, text) { if (!mine(p)) return outside(p); await desktop.fs.mkdir(dirOf(p), { recursive: true }); await desktop.fs.writeFile(p, text, 'utf8'); },
      async writeBlob(p, blob) { if (!mine(p)) return outside(p); const bytes = new Uint8Array(await blob.arrayBuffer()); await desktop.fs.mkdir(dirOf(p), { recursive: true }); await desktop.fs.writeFile(p, bytes); },
      list: async p => (await folder.list(p)).map(e => ({ name: e.name, dir: !!e.isDirectory })),
      trash: p => mine(p) ? desktop.shell.trashItem(p) : outside(p),
    },
    get canAsk() { return !!state.sample; },
    sample: (input, opts) => state.sample(input, opts),
    limits: async () => state.sample.limits(),
    get rules() { return COMMON_RULES.join('\n'); },
    markdown(text, basePath) { const box = mdBox(text, basePath); drawDiagrams(box, true).catch(() => {}); return box; },
    openSlide: (path, label) => { openSlide(path, label); },
    exporter: doc => exporter(doc),
    print: doc => printDoc(doc),
    download: (name, ext, text) => saveDownload(name, ext, text),
    copy: text => navigator.clipboard.writeText(text),
    pdfPages: (pdf, out) => pageTool(null, 'render', { pdf: pdf, out: out }),
    go(target) { if (target && target.module) openModule({ id: target.module, kind: target.kind, course: target.course, lecture: target.lecture, args: target.args }); else toPlace(target || {}); },
    storage: storage,
    // A module broke a rule of the interface. In the app this should never fire.
    report(kind, detail) { console.error('module', kind, detail); record('module ' + ((detail && detail.module) || '') + ': ' + kind, (detail && detail.what) || kind); },
  };

  // ----- Going somewhere -----
  function toPlace(t) {
    if (t.kind === 'lecture' && t.course && t.lecture) return show(t.course, 'lectures', t.lecture);
    if (t.kind !== 'home' && t.course) return show(t.course);
    return show(null);
  }
  // A module's own view. An id that is not in the page, or a place the module does not list, shows the place itself.
  function openModule(t) {
    const mod = find(t.id), kind = ['home', 'course', 'lecture'].includes(t.kind) ? t.kind : 'home';
    if (!mod || !window.StudyCtx || !mod.places.includes(kind)) return toPlace(t);
    return S.open('module', { id: mod.id, kind: kind, course: kind === 'home' ? null : t.course || null, lecture: kind === 'lecture' ? t.lecture || null : null, args: t.args || {} });
  }

  // ----- Cards: one for each module of a place, each with the module's own quiet line -----
  function cardGrid(mods, kind, course, lines) {
    const grid = node('div', { class: 'cards' });
    for (const mod of mods) {
      const line = node('span');
      grid.append(node('button', { class: 'card', type: 'button', 'data-module': mod.id, on: { click: () => openModule({ id: mod.id, kind: kind, course: course, lecture: null, args: {} }) } }, [node('b', { text: mod.title }), line]));
      if (typeof mod.summary === 'function') lines.push([mod, line]);
    }
    return grid;
  }
  // The lines are read after the cards are on screen, one after the other; a line that fails or has nothing to say stays empty.
  async function fillLines(lines, kind, course) {
    for (const [mod, line] of lines) {
      if (!line.isConnected) return;
      let made = null;
      try {
        made = StudyCtx.create(backend, mod, { quiet: true }); quiet.add(made);
        const r = await mod.summary(made.ctx, { kind: kind, course: course, lecture: null, args: {} });
        if (r && typeof r.text === 'string' && line.isConnected && !made.ctx.signal.aborted) line.textContent = r.text;
      } catch (e) { /* no line */ }
      if (made) { quiet.delete(made); made.leave(); }
    }
  }
  function drawCards(body, kind, course) {
    body.textContent = '';
    if (!window.StudyCtx) { body.append(node('p', { class: 'note', text: SAID.none })); return; }
    const lines = [], ours = built().filter(m => m.places.includes(kind)), his = added().filter(m => m.places.includes(kind));
    if (ours.length) body.append(cardGrid(ours, kind, course, lines));
    for (const b of BUILT) if (!find(b[0])) body.append(node('p', { class: 'note pmissing', text: SAID.missing(b[1]) }));
    if (his.length) body.append(node('h2', { class: 'sec', text: SAID.own }), cardGrid(his, kind, course, lines));
    Promise.resolve().then(() => fillLines(lines, kind, course));
  }
  function section(body, kind, course) {
    if (loaded) return drawCards(body, kind, course);
    body.append(node('p', { class: 'empty', text: SAID.loading }));
    waiting.push({ body: body, kind: kind, course: course });
  }

  // ----- Home: one entry, after the courses. No heading, no number, and it reads no file. -----
  S.slots.add('home', { id: 'practice-entry', order: 40,
    when: () => state.mode === 'folder' && !!state.lib && state.lib.courses.some(c => (c.lectures || []).length),
    draw: () => node('div', { id: 'home-practice' }, [node('button', { class: 'card', type: 'button', on: { click: () => S.open('practice', {}) } }, [
      node('b', { text: SAID.name }), node('span', { text: SAID.entry })])]) });

  // ----- The hub -----
  S.screens.add({ id: 'practice', dock: false,
    crumb: () => SAID.name,
    back: () => ({ label: SAID.home, go: () => show(null) }),
    draw(view) {
      const body = node('div', { id: 'practice-hub' });
      view.append(node('h1', { text: SAID.name }), node('p', { class: 'sub', text: SAID.hub }), body);
      section(body, 'home', null);
    } });

  // ----- A course: the tab «Εξάσκηση», after «Διαλέξεις» -----
  S.tabs.add({ key: 'practice', label: SAID.name, after: 'lectures', when: () => state.mode === 'folder',
    draw(body, c) { section(body, 'course', slugOf(c)); } });

  // ----- A module's view -----
  // Not a place to reopen after a restart (savePlace keeps the place under it): the modules reopen what was in the
  // middle from their own files. hold: nothing is redrawn under it when the window comes back, so a typed answer and
  // a running request stay. drops: a file let go beside a module's own drop zone is not filed as a lecture.
  const placeOf = a => ({ kind: a.kind, course: a.course || null, lecture: a.lecture || null, args: JSON.parse(JSON.stringify(a.args || {})) });
  S.screens.add({ id: 'module', dock: false, drops: false, hold: () => true,
    crumb(a) {
      const mod = find(a.id), c = courseOf(a.course), l = lectureOf(c, a.lecture);
      return [c && c.title, l && 'Διάλεξη ' + l.number, mod ? mod.title : SAID.name].filter(Boolean).join(' · ');
    },
    back(a) {
      const c = courseOf(a.course), l = lectureOf(c, a.lecture);
      if (a.kind === 'lecture' && l) return { label: '‹ Διάλεξη ' + l.number, go: () => show(c.slug, 'lectures', l.slug) };
      if (a.kind !== 'home' && c) return { label: '‹ ' + c.title + ' · ' + SAID.name, go: () => show(c.slug, 'practice') };
      return { label: '‹ ' + SAID.name, go: () => S.open('practice', {}) };
    },
    draw(view, a) {
      const mod = find(a.id);
      const broken = box => { box.textContent = ''; box.append(node('p', { class: 'error', text: SAID.broken })); };
      if (!mod || !window.StudyCtx) { broken(view); return; }
      const box = node('div', { class: 'm-view m-' + mod.id });
      view.append(box);
      let made;
      try { made = StudyCtx.create(backend, mod, {}); } catch (e) { failed('modules/' + mod.id + '.js ctx', e); broken(box); return; }
      live.add(made);
      const bad = e => { if (made.ctx.signal.aborted) return; failed('modules/' + mod.id + '.js render', e); if (box.isConnected) broken(box); };
      try { const r = mod.render(box, made.ctx, placeOf(a)); if (r && typeof r.then === 'function') r.catch(bad); } catch (e) { bad(e); }
      return () => { live.delete(made); made.leave(); };
    } });

  // ----- A lecture: the menu «Εξάσκηση» in the bar on top -----
  // Classes of its own: closePops() and the export menu take every .pop and .exp of the bar to be theirs.
  let closeMenu = () => {};
  S.slots.add('lecture.bar', { id: 'practice-menu',
    when: () => state.mode === 'folder',
    draw(ctx) {
      closeMenu();
      if (loaded) drew = true;
      const course = slugOf(ctx.course), lecture = slugOf(ctx.lecture), mods = loaded && window.StudyCtx && course && lecture ? offered('lecture') : [];
      if (!mods.length) return null;
      const list = node('div', { class: 'pmenu-list', hidden: '' });
      const open = node('button', { class: 'tab', type: 'button', text: SAID.name, 'aria-haspopup': 'true', 'aria-expanded': 'false' });
      const wrap = node('span', { class: 'pmenu' }, [open, list]);
      const away = e => { if (!wrap.isConnected || !wrap.contains(e.target)) close(); };
      // Escape closes the menu and nothing else: the key is taken here, before the page's own handler sees it.
      const keys = e => { if (e.key !== 'Escape') return; e.preventDefault(); e.stopPropagation(); const had = wrap.contains(document.activeElement); close(); if (had) open.focus(); };
      function close() {
        if (list.hidden) return;
        list.hidden = true; open.setAttribute('aria-expanded', 'false');
        document.removeEventListener('pointerdown', away, true); document.removeEventListener('keydown', keys, true);
        if (closeMenu === close) closeMenu = () => {};
      }
      for (const mod of mods) list.append(node('button', { type: 'button', text: mod.title, 'data-module': mod.id, on: { click: () => { close(); openModule({ id: mod.id, kind: 'lecture', course: course, lecture: lecture, args: {} }); } } }));
      open.addEventListener('click', () => {
        if (!list.hidden) return close();
        closePops();                                      // the export menu, if it is open
        list.hidden = false; open.setAttribute('aria-expanded', 'true'); closeMenu = close;
        document.addEventListener('pointerdown', away, true); document.addEventListener('keydown', keys, true);
        // Under the button, inside the window; above it when there is no room below (as the export menu does).
        const r = open.getBoundingClientRect(), w = list.offsetWidth, h = list.offsetHeight;
        list.style.left = Math.max(8, Math.min(r.left, innerWidth - w - 8)) + 'px';
        list.style.top = (r.bottom + 6 + h > innerHeight - 8 && r.top - 6 - h >= 8 ? r.top - 6 - h : r.bottom + 6) + 'px';
      });
      return wrap;
    },
    leave() { closeMenu(); } });

  // ----- Beside an open slide: one area for each module that has something to put there (today: marks) -----
  let beside = [];
  const endPanel = () => { for (const made of beside.splice(0)) { live.delete(made); made.leave(); } };
  function slideOf(ctx) {
    const m = /\/courses\/([^/]+)\/lectures\/([^/]+)\/slides\/p(\d+)\.[a-z]+$/i.exec(String(ctx.path || ''));
    const course = slugOf(ctx.course) || (m && m[1]), lecture = slugOf(ctx.lecture) || (m && m[2]), n = Number(ctx.n) || (m ? Number(m[3]) : 0);
    return course && lecture && n > 0 && lectureOf(courseOf(course), lecture) ? { course: course, lecture: lecture, n: n } : null;
  }
  S.slots.add('slide.panel', { id: 'practice-panel',
    when: () => state.mode === 'folder',
    draw(ctx) {
      endPanel();
      if (loaded) drew = true;
      const slide = loaded && window.StudyCtx ? slideOf(ctx) : null, out = [];
      if (!slide) return null;
      for (const mod of built().concat(added())) {
        if (typeof mod.slidePanel !== 'function') continue;
        const box = node('div', { class: 'm-panel m-' + mod.id });
        let made;
        try { made = StudyCtx.create(backend, mod, {}); } catch (e) { failed('modules/' + mod.id + '.js ctx', e); continue; }
        beside.push(made); live.add(made);
        const bad = e => { if (made.ctx.signal.aborted) return; failed('modules/' + mod.id + '.js slidePanel', e); box.remove(); };
        try { const r = mod.slidePanel(box, made.ctx, { course: slide.course, lecture: slide.lecture, n: slide.n }); if (r && typeof r.then === 'function') r.catch(bad); out.push(box); } catch (e) { bad(e); }
      }
      return out.length ? out : null;
    },
    leave: endPanel });

  // ----- What the rest of the app is told -----
  // A request of a module that waits must not be cut by a restart or an update.
  S.busy.add(() => [...live].some(made => made.jobs.size > 0) ? SAID.busy : null);
  // A piece of one of his additions reads its module's files through a quiet ctx (own(), ext.js).
  S.provide('ownCtx', mod => window.StudyCtx ? StudyCtx.create(backend, mod, { quiet: true }) : null);
  // A new drawing of the screen: the card lines of the one before it are no longer wanted.
  S.on('render', () => { for (const made of quiet) made.leave(); quiet.clear(); });
  // The late files are in. A hub or a tab that waits is filled where it stands. The lecture menu and the marks area are
  // filled by Study.refresh(), which ext.js runs on this event; if it ran before this listener they drew nothing, so
  // it is run once more here, only then, and only when a lecture or a slide is on screen.
  S.on('loaded', () => {
    loaded = true; drew = false;
    for (const w of waiting.splice(0)) if (w.body.isConnected) drawCards(w.body, w.kind, w.course);
    Promise.resolve().then(() => { if (!drew && (state.slide || (state.item && state.tab === 'lectures' && !Study.current()))) Study.refresh(); });
  });

  S.styles([
    '#home-practice { margin: 22px 0 0; }',
    '#home-practice > .card { width: 100%; min-height: 0; }',
    '.pmissing { margin: 10px 0 0; }',
    '.pmenu { display: inline-flex; }',
    '.pmenu-list { position: fixed; z-index: 4; width: max-content; max-width: min(320px, calc(100vw - 16px)); background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 6px; display: flex; flex-direction: column; gap: 2px; box-shadow: 0 6px 24px rgba(0, 0, 0, 0.16); }',
    '.pmenu-list > button { text-align: left; border-radius: 8px; padding: 8px 10px; min-height: 40px; }',
    '.pmenu-list > button:hover { background: var(--accent-wash); }',
    '@media print { .pmenu-list { display: none !important; } }',
  ].join('\n'));
})();
