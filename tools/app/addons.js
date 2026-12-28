// addons.js: his own additions to the app (my/addons/x-…/). Installed app only.
//
// An addition is a small file his own Claude wrote because he asked for something («πρόσθεσε στην εφαρμογή μου…»).
// This file finds them after everything else has loaded and after the first screen (the event «loaded»), checks each
// one, asks him once for every new or changed one, and only then runs it. What an addition may do is the short list
// in surface() below; docs/addons.md describes it for the Claude that writes one.
//
// Three things hold whatever an addition does:
//   - the first screen never waits for an addition and never depends on one;
//   - a broken addition costs its own piece and one calm line, never the app;
//   - there is always a way to start without them: the flag «loading» in ~/.med-study/app.json (a start that did not
//     finish), the checkbox on «Η εφαρμογή», and "off": true in my/addons/addons.json (written from the chat).
//
// It reads my/addons/ and ~/.med-study/app.json (through Study.settings). It writes two things: the settings, and
// my/addons/addons.json when he moves a switch (read first; never written when it could not be read). It asks Claude
// nothing, runs no program and starts nothing on a timer.
(() => {
  'use strict';

  // ===== What can be decided from text alone (the tests run this part under Node too) =====

  const ID = /^x-[a-z0-9-]{2,30}$/;                 // an addition's id, which is also its folder's name
  const MAX_BYTES = 200 * 1024;                     // main.js
  const EVENTS = ['started', 'loaded', 'library', 'render'];

  // The words an addition's main.js must not use (comments do not count). They catch the honest mistakes of the
  // Claude that wrote it; they are not a security boundary. docs/addons.md lists them in this order.
  const WORDS = [
    ['window.claude', /window\s*\.\s*claude\b/], ['claude.use', /claude\s*\.\s*use\b/], ['desktop.', /\bdesktop\s*\./],
    ['childProcess', /childProcess/], ['localStorage', /localStorage/], ['fetch(', /\bfetch\s*\(/],
    ['XMLHttpRequest', /XMLHttpRequest/], ['WebSocket', /WebSocket/], ['innerHTML', /innerHTML/], ['outerHTML', /outerHTML/],
    ['insertAdjacentHTML', /insertAdjacentHTML/], ['document.write', /document\s*\.\s*write/], ['eval(', /\beval\s*\(/],
    ['new Function', /new\s+Function\b/], ['setInterval', /setInterval/], ['tools/app', /tools\/app/], ['StudyShell', /StudyShell/],
  ];
  // Comments are taken out by a simple pass. A «//» inside a string may hide the rest of that line from the check;
  // that is accepted, for the reason given above.
  const bare = text => String(text).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/\/\/[^\n]*/g, ' ');
  const forbidden = text => { const code = bare(text); const hit = WORDS.find(w => w[1].test(code)); return hit ? hit[0] : null; };

  // A stylesheet of an addition: every selector starts with .x-<name> or .m-x-<name> (inside @media too), and it
  // fetches nothing. Gives the first selector (or rule) that is out of place, or null.
  function badStyle(css, id) {
    const text = String(css).replace(/\/\*[\s\S]*?\*\//g, ' ').replace(/"[^"\n]*"|'[^'\n]*'/g, '""');
    if (/url\s*\(/i.test(text)) return 'url(';
    const mine = sel => ['.' + id, '.m-' + id].some(p => sel.startsWith(p) && !/[a-z0-9]/i.test(sel.charAt(p.length)));
    const short = s => s.replace(/\s+/g, ' ').trim().slice(0, 80);
    const list = prelude => { const out = []; let depth = 0, from = 0;
      for (let i = 0; i < prelude.length; i += 1) { const ch = prelude[i]; if (ch === '(' || ch === '[') depth += 1; else if (ch === ')' || ch === ']') depth -= 1; else if (ch === ',' && depth === 0) { out.push(prelude.slice(from, i)); from = i + 1; } }
      out.push(prelude.slice(from)); return out.map(s => s.trim()); };
    const rules = s => {
      let pos = 0;
      for (;;) {
        const open = s.indexOf('{', pos);
        if (open < 0) { const rest = s.slice(pos).trim(); return rest ? short(rest) : null; }
        let depth = 1, close = open + 1;
        while (close < s.length && depth > 0) { if (s[close] === '{') depth += 1; else if (s[close] === '}') depth -= 1; close += 1; }
        if (depth > 0) return '{';
        const prelude = s.slice(pos, open).trim(), body = s.slice(open + 1, close - 1);
        if (prelude.includes(';') || prelude.includes('}')) return short(prelude.split(/[;}]/)[0]) || short(prelude);
        if (prelude.startsWith('@')) {
          if (!/^@(media|supports|container)\b/i.test(prelude)) return short(prelude);
          const inner = rules(body); if (inner) return inner;
        } else {
          if (!prelude) return '{';
          for (const sel of list(prelude)) if (!mine(sel)) return short(sel) || ',';
        }
        pos = close;
      }
    };
    return rules(text);
  }

  // The order additions are looked at: «order» of addons.json first, then the rest by name. Disabled ones keep their
  // place in the list (he sees them, with their switch off) and are never loaded.
  function sequence(names, order) {
    const all = names.slice().sort(), first = (Array.isArray(order) ? order : []).filter((n, i, a) => all.includes(n) && a.indexOf(n) === i);
    return first.concat(all.filter(n => !first.includes(n)));
  }

  // A stylesheet as it is handed to the core: without its comments (the core refuses the text «@import» wherever it
  // stands, and a comment may well say «no @import»).
  const quietCss = css => String(css).replace(/\/\*[\s\S]*?\*\//g, ' ');

  const jsonOf = text => { try { return JSON.parse(String(text).replace(/^\uFEFF/, '')); } catch (e) { return undefined; } };
  const oneLine = (s, n) => String(s).replace(/\s+/g, ' ').trim().slice(0, n);

  // addon.json: gives { title, what, made, api } or null when it does not describe this folder's addition.
  function described(text, folder) {
    const d = text === null ? undefined : jsonOf(text);
    if (!d || typeof d !== 'object' || Array.isArray(d)) return null;
    if (d.format !== 'study-addon/1' || d.id !== folder || !ID.test(folder)) return null;
    if (typeof d.title !== 'string' || !oneLine(d.title, 60) || !Number.isInteger(d.api)) return null;
    return { title: oneLine(d.title, 60), what: typeof d.what === 'string' ? oneLine(d.what, 240) : '', made: /^\d{4}-\d{2}-\d{2}$/.test(d.made) ? d.made : '', api: d.api };
  }

  // addons.json: gives { off, disabled, order }, or null when the file is there and is not what it should be.
  function listed(text) {
    if (text === null) return { off: false, disabled: [], order: [], raw: null };
    const d = jsonOf(text);
    if (!d || typeof d !== 'object' || Array.isArray(d) || (d.format !== undefined && d.format !== 'study-addons/1')) return null;
    const names = v => (Array.isArray(v) ? v.filter(n => typeof n === 'string') : []);
    return { off: d.off === true, disabled: names(d.disabled), order: names(d.order), raw: d };
  }

  // SHA-256 in plain code, for a window without crypto.subtle. bytes: Uint8Array. Gives hex.
  function sha256(bytes) {
    const K = [], H = [], frac = x => ((x - Math.floor(x)) * 4294967296) >>> 0;
    for (let n = 2, found = 0; found < 64; n += 1) {
      let prime = true; for (let d = 2; d * d <= n; d += 1) if (n % d === 0) { prime = false; break; }
      if (prime) { if (found < 8) H.push(frac(Math.sqrt(n))); K.push(frac(Math.cbrt(n))); found += 1; }
    }
    const len = bytes.length, total = ((len + 9 + 63) >> 6) << 6, m = new Uint8Array(total), view = new DataView(m.buffer);
    m.set(bytes); m[len] = 0x80; view.setUint32(total - 8, Math.floor(len / 536870912)); view.setUint32(total - 4, (len << 3) >>> 0);
    const w = new Uint32Array(64), rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let off = 0; off < total; off += 64) {
      for (let i = 0; i < 16; i += 1) w[i] = view.getUint32(off + i * 4);
      for (let i = 16; i < 64; i += 1) { const a = w[i - 15], b = w[i - 2]; w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) >>> 0; }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i += 1) {
        const t1 = (h + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0; H[1] = (H[1] + b) >>> 0; H[2] = (H[2] + c) >>> 0; H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0; H[5] = (H[5] + f) >>> 0; H[6] = (H[6] + g) >>> 0; H[7] = (H[7] + h) >>> 0;
    }
    return H.map(x => x.toString(16).padStart(8, '0')).join('');
  }
  // What his yes is given to: the bytes of main.js, one zero byte, the bytes of style.css (none when there is no file).
  function together(main, style) {
    const a = main || new Uint8Array(0), b = style || new Uint8Array(0), all = new Uint8Array(a.length + 1 + b.length);
    all.set(a, 0); all.set(b, a.length + 1); return all;
  }
  async function digest(bytes) {
    try {
      if (typeof crypto === 'object' && crypto.subtle) return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(x => x.toString(16).padStart(2, '0')).join('');
    } catch (e) { /* the plain code below */ }
    return sha256(bytes);
  }

  // The reason he reads under an addition that did not load (SPEC 5.3). detail: the word, the selector or the error.
  const REASON = {
    desc: () => 'Λείπει ή δεν διαβάζεται η περιγραφή της.',
    api: () => 'Είναι φτιαγμένη για παλιότερη έκδοση της εφαρμογής. Γράψε στο Claude: «προσάρμοσε τις προσθήκες μου».',
    word: d => 'Κάνει κάτι που δεν επιτρέπεται σε προσθήκες (' + d + ').',
    run: d => 'Δεν φορτώθηκε: ' + String(d).replace(/[.\s]+$/, '') + '.',
    broke: () => 'Δεν δούλεψε και έμεινε κλειστή ως την επόμενη φορά.',
    settings: () => 'Οι ρυθμίσεις της εφαρμογής δεν διαβάζονται, γι’ αυτό οι προσθήκες έμειναν κλειστές αυτή τη φορά.',
    list: () => 'Το αρχείο my/addons/addons.json δεν διαβάζεται, γι’ αυτό οι προσθήκες έμειναν κλειστές αυτή τη φορά.',
  };
  const STATE = { loaded: 'φορτώθηκε', waiting: 'περιμένει το ναι σου', failed: 'δεν φορτώθηκε', broke: 'έκλεισε', off: 'κλειστή', skipped: 'δεν φορτώθηκε αυτή τη φορά', reading: 'φορτώνει…' };
  const SAID = {
    ask: titles => (titles.length === 1
      ? 'Το Claude έφτιαξε ή άλλαξε μια προσθήκη της εφαρμογής: «' + titles[0] + '». Να φορτωθεί;'
      : 'Το Claude έφτιαξε ή άλλαξε ' + titles.length + ' προσθήκες της εφαρμογής. Να φορτωθούν;'),
    failed: n => (n === 1 ? 'Μία προσθήκη δεν φορτώθηκε.' : n + ' προσθήκες δεν φορτώθηκαν.') + ' Η υπόλοιπη εφαρμογή δουλεύει κανονικά.',
    safe: 'Την προηγούμενη φορά η εφαρμογή δεν άνοιξε ως το τέλος, γι’ αυτό τώρα ξεκίνησε χωρίς τις προσθήκες σου.',
    next: 'Ισχύει από την επόμενη φορά που θα ανοίξεις την εφαρμογή.',
    restart: 'Για να ξεκινήσει από την αρχή, η εφαρμογή πρέπει να κλείσει και να ανοίξει ξανά.',
    copy: (id, reason) => 'η προσθήκη ' + id + ' στην εφαρμογή μου βγάζει σφάλμα: ' + reason,
  };
  const day = made => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(made || ''); return m ? Number(m[3]) + '/' + Number(m[2]) + '/' + m[1] : ''; };

  const PURE = { ID, MAX_BYTES, EVENTS, WORDS: WORDS.map(w => w[0]), bare, forbidden, badStyle, quietCss, sequence, described, listed, sha256, together, digest, REASON, STATE, SAID, day };
  if (typeof module === 'object' && module && module.exports) { module.exports = PURE; return; }      // the tests, under Node
  if (typeof window !== 'object' || typeof window.Study !== 'object' || !window.Study) return;         // no registries: nothing to add to

  // ===== In the app =====

  const Study = window.Study, S = Study.as('addons');
  // An element, by the core's own maker. '' among the kids stands for "nothing here".
  const n = (tag, props, kids) => Study.ui.node(tag, props || {}, (kids || []).filter(k => k !== ''));
  const STORE = 'med-study-addons-ok';              // the second copy of his yes, where the page can keep one
  const NOTICE = 'addons';                          // one notice at a time for all additions
  // phase: 'wait' (nothing looked at yet), 'none' (not the installed app), 'off' (the checkbox), 'chat' ("off": true),
  // 'safe' (the last start did not finish), 'list' (addons.json unreadable), 'locked' (settings unreadable), 'done'.
  const st = { phase: 'wait', items: [], on: true, declined: false, working: false };
  let live = null;                                  // the section on «Η εφαρμογή», while it is on screen
  // Where the look at his additions stands, for whoever watches the page from outside (the tests): data-addons on <html>
  // is «working» while files are read or run, and the phase once that is over.
  const mark = () => { try { document.documentElement.setAttribute('data-addons', st.working ? 'working' : st.phase); } catch (e) { /* no page to mark */ } };

  S.styles([
    '.addons-sec { margin: 22px 0 0; }',
    '.addons-item { border: 1px solid var(--line); border-radius: 8px; background: var(--panel); padding: 10px 14px; margin: 10px 0; }',
    '.addons-item > .row { align-items: center; gap: 10px; }',
    '.addons-item p { margin: 4px 0; }',
    '.addons-reason { overflow-wrap: anywhere; }',
    '.addons-check { display: inline-flex; align-items: center; gap: 8px; min-height: 38px; }',
    '.addons-said:empty { display: none; }',
  ].join('\n'));

  // ----- his files -----
  const fs = () => Study.shell.desktop.fs;
  const root = () => String(Study.shell.ws).replace(/\\/g, '/').replace(/\/+$/, '') + '/my/addons';
  const text = bytes => new TextDecoder('utf-8').decode(bytes);
  // Missing is null. There but unreadable throws.
  async function bytesOf(path) { if (!(await fs().exists(path))) return null; return new Uint8Array(await fs().readFile(path)); }
  async function textOf(path) { const b = await bytesOf(path); return b === null ? null : text(b); }
  async function folders() {
    if (!(await fs().exists(root()))) return [];
    return (await fs().readdir(root())).filter(e => e.isDirectory && !e.name.startsWith('.')).map(e => e.name);
  }

  // ----- his yes, kept twice -----
  // A hash that only one of the two places knows counts as unknown: a file written into ~/.med-study/ is not a yes.
  function stored() {
    let raw; try { raw = localStorage.getItem(STORE); } catch (e) { return null; }       // null: this page keeps nothing
    const v = raw ? jsonOf(raw) : {}; return v && typeof v === 'object' && !Array.isArray(v) ? v : {};
  }
  const said = (settings, item) => {
    const ok = (settings && settings.addons && settings.addons.ok) || {}, second = stored();
    return !!item.sig && ok[item.id] === item.sig && (second === null || second[item.id] === item.sig);
  };
  async function remember(item) {
    const done = await Study.settings.change(s => { s.addons = s.addons || {}; s.addons.ok = Object.assign({}, s.addons.ok, { [item.id]: item.sig }); });
    if (!done) return false;
    const second = stored();
    if (second !== null) { try { localStorage.setItem(STORE, JSON.stringify(Object.assign(second, { [item.id]: item.sig }))); } catch (e) { /* he is asked again next time */ } }
    return true;
  }
  const flag = value => Study.settings.change(s => { s.addons = s.addons || {}; s.addons.loading = value; });

  // ----- the record of Study.addon -----
  // An addition's main.js calls Study.addon(id, setup). The call is kept here, and passed on to the core's own record.
  const calls = [], coreAddon = Study.addon;
  const record = function (id, setup) { calls.push({ id: id, setup: setup }); if (typeof coreAddon === 'function') { try { coreAddon.call(Study, id, setup); } catch (e) { /* the record here is the one that is read */ } } };
  let recording = false;
  try { Study.addon = record; recording = Study.addon === record; } catch (e) { recording = false; }
  const taken = () => { if (recording) return calls.splice(0); const kept = coreAddon && coreAddon.calls; return Array.isArray(kept) ? kept.splice(0) : []; };

  const failures = id => (Array.isArray(Study.failed) ? Study.failed.filter(f => f && f.owner === id) : []);
  // A function of an addition, called so that what it throws costs only itself. Gives { ok, said }.
  function guarded(id, where, fn) {
    let ok = false; const before = failures(id).length;
    const inner = () => { const r = fn(); ok = true; return r; };
    if (typeof Study.guard === 'function') Study.guard(id, where, inner);
    else { try { inner(); } catch (e) { if (Array.isArray(Study.failed)) Study.failed.push({ owner: id, where: where, said: String((e && e.message) || e), at: Date.now() }); } }
    const now = failures(id);
    return { ok: ok, said: ok ? '' : (now.length > before ? String(now[now.length - 1].said || '') : '') };
  }

  // ----- what an addition is given: the whole surface (SPEC 5.5) -----
  function surface(item) {
    const id = item.id, full = Study.as(id);
    const keep = remove => { if (typeof remove === 'function') item.removes.push(remove); return remove; };
    const own = (value, what) => { if (typeof value !== 'string' || !(value === id || value.startsWith(id + '-'))) throw new Error(what + ' must be «' + id + '» or start with «' + id + '-»: ' + value); };
    return Object.freeze({
      id: id, api: Study.api,
      slots: Object.freeze({ add: (name, piece) => keep(full.slots.add(name, piece)) }),
      tabs: Object.freeze({ add: tab => { own(tab && tab.key, 'the key of a tab'); return keep(full.tabs.add(tab)); } }),
      screens: Object.freeze({ add: screen => { own(screen && screen.id, 'the id of a screen'); return keep(full.screens.add(screen)); } }),
      open: (screen, args) => full.open(screen, args),
      close: () => full.close(),
      notices: Object.freeze({ set: (nid, notice) => { own(nid, 'the id of a notice'); return full.notices.set(nid, notice); } }),
      // «started» and «loaded» have both happened by the time an addition runs: such a function is called once, right after setup.
      on: (event, fn) => {
        if (!EVENTS.includes(event) || typeof fn !== 'function') throw new Error('on(): the events are ' + EVENTS.join(', '));
        if (event === 'library' || event === 'render') return keep(full.on(event, fn));
        if (item.state === 'loaded') Promise.resolve().then(() => guarded(id, 'on:' + event, fn)); else item.late.push([event, fn]);
        return () => {};
      },
      styles: css => { const bad = badStyle(css, id); if (bad) throw new Error('a style outside .' + id + ': ' + bad); return full.styles(quietCss(css)); },
      ui: Object.freeze(Object.assign({}, full.ui)),
      go: (course, tab, part) => full.go(course, tab, part),
      library: () => full.library(),
      canAsk: () => full.canAsk(),
      module: mod => { if (!mod || mod.id !== id) throw new Error('the module of this addition must have the id «' + id + '»'); item.modules.push(mod); return full.module(mod); },
    });
  }
  // Take back everything an addition registered (its setup threw half way).
  function undo(item) {
    for (const remove of item.removes.splice(0)) { try { remove(); } catch (e) { /* gone already */ } }
    for (const mod of item.modules.splice(0)) { const list = window.StudyModules, i = Array.isArray(list) ? list.indexOf(mod) : -1; if (i >= 0) list.splice(i, 1); }
    for (const s of document.querySelectorAll('style[data-owner]')) if (s.getAttribute('data-owner') === item.id) s.remove();
  }

  // ----- looking at one addition: its description, its files, the checks (nothing is run here) -----
  const fail = (item, code, detail) => { item.state = 'failed'; item.code = code; item.detail = detail === undefined ? '' : String(detail); item.reason = REASON[code](item.detail); return item; };
  async function describe(name) {
    const item = { id: name, title: name, what: '', made: '', api: null, on: true, state: 'reading', code: '', detail: '', reason: '', sig: '', main: '', style: '', removes: [], modules: [], late: [] };
    let d = null;
    try { d = described(await textOf(root() + '/' + name + '/addon.json'), name); } catch (e) { d = null; }
    if (!d) return fail(item, 'desc');
    return Object.assign(item, d);
  }
  async function prepare(item) {
    if (item.state === 'failed') return item;
    if (!(item.api >= Study.apiOldest && item.api <= Study.api)) return fail(item, 'api');
    const dir = root() + '/' + item.id;
    let main = null, style = null;
    try {
      const size = typeof fs().stat === 'function' ? await fs().stat(dir + '/main.js').then(s => s.size, () => null) : null;
      if (size !== null && size > MAX_BYTES) return fail(item, 'run', 'το main.js είναι μεγαλύτερο από 200 KB');
      main = await bytesOf(dir + '/main.js'); style = await bytesOf(dir + '/style.css');
    } catch (e) { return fail(item, 'run', 'το main.js ή το style.css δεν διαβάζεται'); }
    if (main === null) return fail(item, 'run', 'λείπει το main.js');
    if (main.length > MAX_BYTES) return fail(item, 'run', 'το main.js είναι μεγαλύτερο από 200 KB');
    item.sig = await digest(together(main, style));
    item.main = text(main); item.style = style === null ? '' : text(style);
    const word = forbidden(item.main); if (word) return fail(item, 'word', word);
    const sel = item.style ? badStyle(item.style, item.id) : null; if (sel) return fail(item, 'word', sel);
    item.state = 'ready';
    return item;
  }

  // ----- running one (only after his yes) -----
  async function load(item) {
    item.removes = []; item.modules = []; item.late = [];
    const out = (code, detail) => { undo(item); return fail(item, code, detail); };
    if (item.style) { try { Study.as(item.id).styles(quietCss(item.style)); } catch (e) { return out('word', oneLine((e && e.message) || e, 120)); } }
    const errors = [], seen = e => { errors.push(String((e && e.message) || 'σφάλμα').replace(/^Uncaught\s+/, '')); };
    taken();
    let ran = false;
    window.addEventListener('error', seen);
    try { ran = await Study.shell.run('my/addons/' + item.id + '/main.js', item.main); } catch (e) { errors.push(String((e && e.message) || e)); }
    finally { window.removeEventListener('error', seen); }
    const made = taken();
    if (!ran) return out('run', oneLine(errors[0] || 'το main.js δεν εκτελέστηκε ως το τέλος', 200));
    if (made.length !== 1 || made[0].id !== item.id || typeof made[0].setup !== 'function') return out('run', 'το main.js δεν κάλεσε μία φορά το Study.addon(\'' + item.id + '\', …)');
    const app = surface(item), setup = made[0].setup;
    const went = guarded(item.id, 'setup', () => setup(app));
    if (!went.ok) return out('run', oneLine(went.said || 'σφάλμα στο setup', 200));
    item.state = 'loaded'; item.code = ''; item.reason = '';
    for (const [event, fn] of item.late.splice(0)) guarded(item.id, 'on:' + event, fn);
    return item;
  }

  // Draw again what is on screen, so that new pieces show. Never while a registered screen is up (a module in the
  // middle of an answer, «Η εφαρμογή» in the middle of an update): there the pieces show at the next draw. The wait
  // is bounded: a piece whose first draw never ends must not keep the flag «loading» set.
  const within = (p, ms) => Promise.race([Promise.resolve(p).catch(() => {}), new Promise(r => setTimeout(r, ms))]);
  function redraw() {
    try {
      if (typeof Study.current === 'function' && Study.current()) return Promise.resolve();
      if (typeof render === 'function') return within(render(), 3000);
    } catch (e) { /* the next draw shows them */ }
    return Promise.resolve();
  }

  // ----- the pass: every addition that may load, in order -----
  async function pass() {
    const due = st.items.filter(i => i.state !== 'off' && i.code !== 'desc');
    for (const i of due) { i.state = 'reading'; i.code = ''; i.reason = ''; }
    if (!due.length) { st.phase = 'done'; return; }
    if (!(await flag(true))) { st.phase = 'locked'; for (const i of due) fail(i, 'settings'); return; }
    st.phase = 'done';
    const settings = await Study.settings.read();
    let any = false;
    for (const item of due) {
      await prepare(item);
      if (item.state !== 'ready') continue;
      if (!said(settings, item)) { item.state = 'waiting'; continue; }
      await load(item);
      any = any || item.state === 'loaded';
    }
    if (any) await redraw();
    await flag(false);
  }
  // His yes: for all that wait, or for one.
  async function approve(only) {
    if (st.working) return;
    st.working = true; mark();
    try {
      const due = st.items.filter(i => i.state === 'waiting' && (!only || i === only));
      if (!due.length) return;
      if (!(await flag(true))) { for (const i of due) fail(i, 'settings'); return; }
      for (const item of due) {
        await prepare(Object.assign(item, { state: 'reading' }));            // the files as they are at this moment
        if (item.state !== 'ready') continue;
        if (!(await remember(item))) { fail(item, 'settings'); continue; }
        await load(item);
      }
      if (due.some(i => i.state === 'loaded')) await redraw();
      await flag(false);
    } finally { st.working = false; notify(); paint(); mark(); }
  }

  // ----- the one notice (the first that applies) -----
  const see = () => S.open('app', { at: 'addons' });
  function notify() {
    const waiting = st.items.filter(i => i.state === 'waiting'), failed = st.items.filter(i => i.state === 'failed');
    if (st.phase === 'safe') {
      return S.notices.set(NOTICE, { text: SAID.safe, actions: [
        { label: 'Δες τις προσθήκες', run: see },
        { label: 'Δοκίμασε με τις προσθήκες', primary: true, run: tryNow }] });
    }
    if (waiting.length && !st.declined) {
      return S.notices.set(NOTICE, { text: SAID.ask(waiting.map(i => i.title)), actions: [
        { label: waiting.length === 1 ? 'Ναι, φόρτωσέ την' : 'Ναι, φόρτωσέ τες', primary: true, run: () => approve(null) },
        { label: waiting.length === 1 ? 'Δες την πρώτα' : 'Δες τες πρώτα', run: see },
        { label: 'Όχι τώρα', run: () => { st.declined = true; notify(); } }] });
    }
    if (failed.length) {
      // «Εντάξει» keeps it away until one of the failed additions, or the app, changes.
      const key = Study.version + ' ' + failed.map(i => i.id + ':' + (i.sig || '-').slice(0, 16) + ':' + i.code).sort().join(' ');
      return S.notices.set(NOTICE, { text: SAID.failed(failed.length), key: key, actions: [{ label: 'Δες τις προσθήκες', run: see }] });
    }
    return S.notices.set(NOTICE, null);
  }
  async function tryNow() {
    if (st.working || st.phase !== 'safe') return;
    st.working = true; mark();
    try { st.phase = 'wait'; S.notices.set(NOTICE, null); paint(); await pass(); }
    catch (e) { trouble(e); if (st.phase === 'wait') st.phase = 'done'; }
    finally { st.working = false; notify(); paint(); mark(); }
  }
  const trouble = e => { if (Array.isArray(Study.failed)) Study.failed.push({ owner: 'addons', where: 'load', said: String((e && e.message) || e), at: Date.now() }); };

  // ----- the start: on «loaded», after everything else -----
  async function begin() {
    if (Study.mode !== 'folder' || !Study.shell || !Study.shell.desktop || !Study.shell.desktop.fs) { st.phase = 'none'; return; }
    st.working = true; mark();
    try {
      const settings = await Study.settings.read(), mine = (settings && settings.addons) || {};
      st.on = mine.on !== false;
      let list = null, names = [];
      try { list = listed(await textOf(root() + '/addons.json')); } catch (e) { list = null; }
      try { names = await folders(); } catch (e) { names = []; }
      st.items = [];
      for (const name of sequence(names, list ? list.order : [])) {
        const item = await describe(name);
        if (list && list.disabled.includes(name)) Object.assign(item, { on: false, state: 'off', code: '', reason: '' });
        st.items.push(item);
      }
      const due = st.items.filter(i => i.state !== 'off');
      const skip = () => { for (const i of due) if (i.code !== 'desc') i.state = 'skipped'; };
      if (!st.on) { st.phase = 'off'; skip(); }
      else if (list === null) { st.phase = 'list'; for (const i of due) fail(i, 'list'); }
      else if (list.off) { st.phase = 'chat'; skip(); }
      else if (mine.loading === true) { await flag(false); if (due.length) { st.phase = 'safe'; skip(); } else st.phase = 'done'; }
      else await pass();
    } catch (e) { trouble(e); if (st.phase === 'wait') st.phase = 'done'; }
    notify(); paint();
    if (st.items.length && !document.getElementById('addons-foot')) await redraw();      // the foot's «Οι προσθήκες μου»
    st.working = false; mark();
  }

  // ----- «Η εφαρμογή», the section «Οι προσθήκες σου» -----
  function again(line) {
    const busy = typeof Study.isBusy === 'function' ? Study.isBusy() : null;
    if (busy) { line.textContent = 'Τελείωσε ή σταμάτησε πρώτα ' + busy + ' και πάτησε ξανά «Άνοιξε ξανά τώρα».'; return; }
    Study.shell.restart(SAID.restart);
  }
  // The line under a switch that was moved: it holds from the next opening. The button stands after the line, not in
  // it, so that it is still there to press when the line says why the app cannot be opened again just now.
  function holds(line) {
    line.textContent = SAID.next;
    const next = line.nextElementSibling;
    if (next && next.classList.contains('addons-again')) return;
    line.after(n('button', { class: 'quiet small addons-again', type: 'button', text: 'Άνοιξε ξανά τώρα', on: { click: () => again(line) } }));
  }
  // One switch of my/addons/addons.json. The file is read first; when it is there and cannot be read, nothing is written.
  // Gives '' when it is written, or the line that says why nothing changed.
  async function change(edit) {
    const path = root() + '/addons.json';
    let list;
    try { list = listed(await textOf(path)); } catch (e) { list = null; }
    if (list === null) return 'Το αρχείο my/addons/addons.json δεν διαβάστηκε, γι’ αυτό δεν άλλαξε τίποτα.';
    const next = Object.assign({ format: 'study-addons/1' }, list.raw || {});
    edit(next);
    try { await fs().mkdir(root(), { recursive: true }); await fs().writeFile(path, JSON.stringify(next, null, 2) + '\n', 'utf8'); }
    catch (e) { return 'Το αρχείο my/addons/addons.json δεν γράφτηκε, γι’ αυτό δεν άλλαξε τίποτα.'; }
    return '';
  }

  function row(item) {
    const broke = item.state === 'loaded' && failures(item.id).length >= 3;
    const state = broke ? 'broke' : item.state, reason = broke ? REASON.broke() : item.reason;
    const line = n('p', { class: 'note addons-said', role: 'status' });
    const tick = n('input', { type: 'checkbox', 'aria-label': 'Να φορτώνεται η προσθήκη «' + item.title + '»' });
    tick.checked = item.on;                         // the switch as it is written now; the state beside it is this opening's
    tick.addEventListener('change', async () => {
      const on = tick.checked;
      const why = await change(d => { const off = (Array.isArray(d.disabled) ? d.disabled : []).filter(x => x !== item.id); d.disabled = on ? off : off.concat([item.id]); });
      if (why) { tick.checked = !on; line.textContent = why; return; }
      item.on = on; holds(line);
    });
    const buttons = [n('label', { class: 'addons-check' }, [tick, 'Να φορτώνεται'])];
    if (state === 'waiting') buttons.push(n('button', { class: 'quiet small', type: 'button', text: 'Ναι, φόρτωσέ την', on: { click: () => approve(item) } }));
    if (state === 'failed' || state === 'broke') {
      buttons.push(n('button', { class: 'quiet small', type: 'button', text: 'Αντιγραφή για το Claude', on: { click: () => {
        let going; try { going = navigator.clipboard.writeText(SAID.copy(item.id, reason)); } catch (e) { going = Promise.reject(e); }
        going.then(() => { line.textContent = 'Αντιγράφηκε. Επικόλλησέ το στο Claude, μέσα στον φάκελο μελέτης.'; }, () => { line.textContent = 'Δεν αντιγράφηκε.'; });
      } } }));
    }
    const made = day(item.made);
    return n('div', { class: 'addons-item', 'data-id': item.id, 'data-state': state }, [
      n('div', { class: 'row' }, [n('b', { text: item.title }), n('span', { class: state === 'loaded' ? 'pill ok addons-state' : 'pill addons-state', text: STATE[state] })]),
      item.what ? n('p', { class: 'addons-what', text: item.what }) : '',
      n('p', { class: 'note', text: 'my/addons/' + item.id + (made ? ' · φτιάχτηκε ' + made : '') }),
      reason ? n('p', { class: 'note addons-reason', text: reason }) : '',
      n('div', { class: 'row' }, buttons), line]);
  }
  function paint() {
    const box = live;
    if (!box) return;
    box.textContent = '';
    box.append(n('h2', { class: 'sec', id: 'addons-title', tabindex: '-1', text: 'Οι προσθήκες σου' }));
    if (st.phase === 'wait' || st.phase === 'none') { box.append(n('p', { class: 'note', text: 'Φόρτωση…' })); return; }
    const line = n('p', { class: 'note addons-said', role: 'status' });
    const all = n('input', { type: 'checkbox', id: 'addons-on' });
    all.checked = st.on;
    all.addEventListener('change', async () => {
      const on = all.checked;
      if (!(await Study.settings.change(s => { s.addons = s.addons || {}; s.addons.on = on; }))) { all.checked = !on; line.textContent = 'Οι ρυθμίσεις της εφαρμογής δεν διαβάζονται, γι’ αυτό δεν άλλαξε τίποτα.'; return; }
      st.on = on; holds(line);
    });
    box.append(n('label', { class: 'addons-check', for: 'addons-on' }, [all, 'Να φορτώνονται οι προσθήκες μου']), line);
    if (st.phase === 'chat') {
      const said = n('p', { class: 'note addons-said', role: 'status' });
      box.append(n('p', { class: 'note', id: 'addons-chat', text: 'Οι προσθήκες σου είναι κλειστές, επειδή το ζήτησες από το Claude.' }),
        n('div', { class: 'row' }, [n('button', { class: 'quiet small', type: 'button', text: 'Άνοιξέ τις ξανά', on: { click: async () => {
          const why = await change(d => { d.off = false; });
          if (why) { said.textContent = why; return; }
          holds(said);
        } } })]), said);
    }
    if (st.phase === 'safe') box.append(n('p', { class: 'note', id: 'addons-safe', text: SAID.safe }),
      n('div', { class: 'row' }, [n('button', { class: 'quiet small', type: 'button', text: 'Δοκίμασε με τις προσθήκες', on: { click: tryNow } })]));
    if (st.phase === 'list') box.append(n('p', { class: 'note', id: 'addons-list', text: REASON.list() }));
    if (st.phase === 'locked') box.append(n('p', { class: 'note', id: 'addons-locked', text: REASON.settings() }));
    if (!st.items.length) { box.append(n('p', { class: 'empty', id: 'addons-none', text: 'Δεν έχεις προσθήκες. Αν θέλεις κάτι να δουλεύει αλλιώς στην εφαρμογή, γράψε το στο Claude, μέσα στον φάκελο μελέτης: «πρόσθεσε στην εφαρμογή μου…».' })); return; }
    for (const item of st.items) box.append(row(item));
  }

  const shown = new WeakSet();                      // the args of an opening that has been brought into view already
  S.slots.add('app.sections', { id: 'addons', order: 20, when: () => Study.mode === 'folder',
    draw(ctx) {
      const box = n('section', { class: 'addons-sec', id: 'addons-sec', 'aria-labelledby': 'addons-title' });
      live = box;
      paint();
      // «Δες τις προσθήκες» opens the screen at this section: once it is in the page it is brought into view, one time
      // for each opening (a redraw of the same screen passes the same args).
      const args = ctx && ctx.args;
      if (args && typeof args === 'object' && args.at === 'addons' && !shown.has(args)) {
        let tries = 0;
        const settle = () => {
          if (live !== box) return;
          if (!box.isConnected) { tries += 1; if (tries < 40) requestAnimationFrame(settle); return; }
          shown.add(args);
          try { box.scrollIntoView({ block: 'start' }); const h = box.querySelector('h2'); if (h) h.focus({ preventScroll: true }); } catch (e) { /* it stays where it is */ }
        };
        requestAnimationFrame(settle);
      }
      return box;
    },
    leave() { live = null; } });

  S.slots.add('foot', { id: 'addons', order: 100, when: () => st.items.length > 0,
    draw: () => n('button', { class: 'quiet', type: 'button', id: 'addons-foot', text: 'Οι προσθήκες μου', on: { click: see } }) });

  S.on('loaded', () => { begin(); });
})();
