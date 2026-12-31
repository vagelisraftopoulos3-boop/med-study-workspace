// The installed app only (the reading page never loads this file; reader.js holds the stand-ins for the names of it
// that the shared files mention). It was a part of core-2.js until 1.4: moved out so that the iPad does not carry it.
// ----- «Έλεγχος εφαρμογής» (installed app only): what this computer lets the app do -----
// One quiet link under everything on the first screen. On his press it tries, one after the other, the things the next
// version's way of loading and updating would need: running code that the page makes at run time, the page's storage,
// the file functions (inside a folder of its own, ~/.med-study/probe-tmp/), the programs «curl» and «tar», and one
// request to GitHub for the published version number. Each check stands alone: it has its own try/catch and its own
// time limit (PROBE_WAIT; PROBE_WAIT_RUN for a program), so none can throw or hang the rest. The result is shown as a
// short list and written whole to ~/.med-study/probe.json, the app's own file, over an earlier one.
// It never asks Claude, sends nothing of his, and is never offered on the iPad page, in a browser, or before installing.
// The folder of the file checks is the one place where the app removes something: only the folder this check itself
// made seconds ago. One that was already there (an earlier check could not remove it) is left exactly as it is, and
// this run works in a folder of its own inside it.
const PROBE_FILE = '~/.med-study/probe.json', PROBE_TMP = '~/.med-study/probe-tmp';
const PROBE_URL = 'https://raw.githubusercontent.com/vagelisraftopoulos3-boop/med-study-workspace/main/VERSION';
const PROBE_WAIT = 3000, PROBE_WAIT_RUN = 10000;
const PROBE_SAYS = 'Ελέγχει τι μπορεί να κάνει η εφαρμογή σε αυτόν τον υπολογιστή και αν φτάνει το GitHub για ενημερώσεις. Δεν στέλνει τίποτα δικό σου.';
const PROBE_DONE = 'Το αποτέλεσμα γράφτηκε στο ~/.med-study/probe.json.';
const probe = { running: false, lines: null, end: '' };       // the last check of this session, for when the first screen is drawn again
const probeSecs = ms => 'δεν απάντησε σε ' + ms / 1000 + ' δευτερόλεπτα';

// One check. fn resolves to the fields it found; what it throws, or no answer within ms, is { ok: false, error }.
async function probeStep(ms, fn) {
  const t0 = performance.now();
  let timer = null;
  try {
    const out = await Promise.race([Promise.resolve().then(fn), new Promise((ok, bad) => { timer = setTimeout(() => bad(new Error(probeSecs(ms))), ms); })]);
    return Object.assign({ ok: true, ms: Math.round(performance.now() - t0), error: '' }, out || {});
  } catch (e) { return { ok: false, ms: Math.round(performance.now() - t0), error: errText(e).replace(/\s+/g, ' ').trim().slice(0, 300) }; }
  finally { clearTimeout(timer); }
}

// A script element made at run time runs: with its text (blob false), or from a blob: address (blob true).
function probeScript(blob) {
  return new Promise((ok, bad) => {
    const key = '__probe' + Math.random().toString(36).slice(2), code = 'window[' + JSON.stringify(key) + '] = 1;', s = document.createElement('script');
    let url = null, blocked = '', over = false;
    const refused = e => { blocked = String(e.violatedDirective || e.effectiveDirective || ''); };
    const end = () => {
      if (over) return; over = true;
      const ran = window[key] === 1;
      try { delete window[key]; } catch (e) { /* a flag that stays harms nothing */ }
      s.remove(); if (url) URL.revokeObjectURL(url);
      document.removeEventListener('securitypolicyviolation', refused);
      if (ran) ok({}); else bad(new Error('δεν εκτελέστηκε' + (blocked ? ': το απαγορεύει η σελίδα (' + blocked + ')' : '')));
    };
    document.addEventListener('securitypolicyviolation', refused);
    try {
      if (blob) { url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' })); s.onload = end; s.onerror = end; s.src = url; }
      else s.textContent = code;
      document.head.append(s);
    } catch (e) { end(); return; }
    if (!blob) { if (window[key] === 1) end(); else setTimeout(end, 150); }       // a refusal is told a moment later
  });
}

// A program run with an argument list, as the page tool is (pageTool). Resolves { code, out, err }; a program that does
// not start, or does not end within PROBE_WAIT_RUN (it is then stopped), rejects.
function probeRun(command, args) {
  return new Promise((ok, bad) => {
    let out = '', err = '', over = false, child = null, timer = null;
    const end = (fn, v) => { if (over) return; over = true; clearTimeout(timer); fn(v); };
    try { child = desktop.childProcess.spawn(command, args, { cwd: state.ws }); } catch (e) { bad(e); return; }
    timer = setTimeout(() => { try { Promise.resolve(child.kill()).catch(() => {}); } catch (e) { /* it is given up either way */ } end(bad, new Error(probeSecs(PROBE_WAIT_RUN))); }, PROBE_WAIT_RUN);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => end(bad, e));
    child.on('close', code => end(ok, { code: code, out: out, err: err }));
    // A program that never started has no process id; its «error» event, which says why, is given a moment to come first.
    const none = () => setTimeout(() => end(bad, new Error('the program did not start')), 300);
    Promise.resolve(child.pid).then(p => { if (p === null) none(); }, none);
  });
}
const firstLine = s => String(s || '').split('\n').map(l => l.trim()).filter(Boolean)[0] || '';

async function probeAll() {
  const fs = desktop.fs, r = { app: { version: Study.version, platform: '', userAgent: '', window: { width: 0, height: 0 }, time: '' } };
  try { r.app.userAgent = String(navigator.userAgent); r.app.window = { width: innerWidth, height: innerHeight }; r.app.time = new Date().toISOString(); } catch (e) { /* said as it is */ }
  const os = await probeStep(PROBE_WAIT, async () => ({ platform: String(await desktop.os.platform()) }));
  r.app.platform = os.platform || ''; if (!os.ok) r.app.error = os.error;

  // ----- code made at run time -----
  r.scriptInline = await probeStep(PROBE_WAIT, () => probeScript(false));
  r.scriptBlob = await probeStep(PROBE_WAIT, () => probeScript(true));
  r.newFunction = await probeStep(PROBE_WAIT, () => { if (new Function('return 6 * 7')() !== 42) throw new Error('λάθος αποτέλεσμα'); });
  r.moduleBlob = await probeStep(PROBE_WAIT, async () => {
    const url = URL.createObjectURL(new Blob(['export const answer = 42;'], { type: 'text/javascript' }));
    try { const m = await import(url); if (!m || m.answer !== 42) throw new Error('λάθος αποτέλεσμα'); } finally { URL.revokeObjectURL(url); }
  });
  try { r.reload = typeof location.reload; } catch (e) { r.reload = 'error: ' + errText(e); }       // only whether it is there: it is not called
  r.storage = await probeStep(PROBE_WAIT, () => {
    const key = 'med-study-probe', value = String(Date.now());
    localStorage.setItem(key, value);
    const back = localStorage.getItem(key);
    localStorage.removeItem(key);
    if (back !== value) throw new Error('δεν διαβάστηκε ό,τι γράφτηκε');
  });

  // ----- files, inside a folder this check makes and removes -----
  const f = r.fs = {}, stamp = 'run-' + Date.now(), small = 'δοκιμή ' + stamp + '\n', big = '0123456789abcdef'.repeat(98304);       // 1.5 MB
  let had = true;                // when it cannot be told, the folder counts as one that was there: nothing of it is removed
  try { had = !!(await Promise.race([fs.exists(PROBE_TMP), new Promise(ok => setTimeout(() => ok(true), PROBE_WAIT))])); } catch (e) { had = true; }
  const work = had ? PROBE_TMP + '/' + stamp : PROBE_TMP;
  f.folder = work; f.wasThere = had;
  f.mkdir = await probeStep(PROBE_WAIT, async () => { await fs.mkdir(work, { recursive: true }); if (!(await fs.exists(work))) throw new Error('ο φάκελος δεν φτιάχτηκε'); });
  f.small = await probeStep(PROBE_WAIT, async () => { await fs.writeFile(work + '/small.txt', small, 'utf8'); if ((await fs.readFile(work + '/small.txt', 'utf8')) !== small) throw new Error('δεν διαβάστηκε ό,τι γράφτηκε'); });
  f.bigWrite = await probeStep(PROBE_WAIT, async () => { await fs.writeFile(work + '/big.txt', big, 'utf8'); return { bytes: big.length }; });
  f.bigRead = await probeStep(PROBE_WAIT, async () => { const back = await fs.readFile(work + '/big.txt', 'utf8'); if (back !== big) throw new Error('δεν διαβάστηκε ό,τι γράφτηκε (' + String(back).length + ' από ' + big.length + ')'); return { bytes: back.length }; });
  f.renameFile = await probeStep(PROBE_WAIT, async () => { await fs.rename(work + '/small.txt', work + '/renamed.txt'); if (!(await fs.exists(work + '/renamed.txt')) || (await fs.exists(work + '/small.txt'))) throw new Error('το αρχείο δεν άλλαξε όνομα'); });
  f.renameFolder = await probeStep(PROBE_WAIT, async () => {
    await fs.mkdir(work + '/folder-a', { recursive: true });
    await fs.writeFile(work + '/folder-a/inside.txt', small, 'utf8');
    await fs.rename(work + '/folder-a', work + '/folder-b');
    if ((await fs.readFile(work + '/folder-b/inside.txt', 'utf8')) !== small || (await fs.exists(work + '/folder-a'))) throw new Error('ο φάκελος δεν άλλαξε όνομα μαζί με το αρχείο του');
  });
  f.copyFile = await probeStep(PROBE_WAIT, async () => { await fs.copyFile(work + '/renamed.txt', work + '/copy.txt'); if ((await fs.readFile(work + '/copy.txt', 'utf8')) !== small) throw new Error('το αντίγραφο διαφέρει'); });
  f.readdir = await probeStep(PROBE_WAIT, async () => { const names = (await fs.readdir(work)).map(e => String(e && e.name !== undefined ? e.name : e)).sort(); if (!names.includes('big.txt')) throw new Error('λείπει το αρχείο που γράφτηκε'); return { names: names }; });
  f.stat = await probeStep(PROBE_WAIT, async () => { const s = await fs.stat(work + '/big.txt'); if (!s || Number(s.size) !== big.length) throw new Error('άλλο μέγεθος: ' + (s && s.size)); return { size: Number(s.size) }; });
  // The folder is removed last of all (below): the longer list of the study folder (probeMore) works inside it first.
  // Its line keeps its place among the others.
  f.remove = null;
  const remove = async () => {
    f.remove = await probeStep(PROBE_WAIT, async () => {
      if (work !== PROBE_TMP && !work.startsWith(PROBE_TMP + '/run-')) throw new Error('άλλος φάκελος');       // never anything but the folder of this check
      if (!(await fs.exists(work))) return { ok: false, made: false, error: 'ο φάκελος δοκιμής δεν φτιάχτηκε' };       // nothing to remove, and nothing left behind
      await fs.rm(work, { recursive: true });
      if (await fs.exists(work)) throw new Error('ο φάκελος υπάρχει ακόμη');
    });
    if (!f.remove.ok && f.remove.made !== false) f.remove.left = work;       // it could not be removed: it is said, and left
  };
  // The app's own page, as the study folder has it: how long it takes to read, and how large it is.
  const page = state.ws + '/tools/app/index.html';
  f.pageFile = await probeStep(PROBE_WAIT, async () => {
    if (!(await fs.exists(page))) return { ok: false, exists: false, error: 'δεν υπάρχει στον φάκελο μελέτης' };
    const t0 = performance.now(), text = await fs.readFile(page, 'utf8');
    return { exists: true, readMs: Math.round(performance.now() - t0), bytes: new Blob([text]).size };
  });

  // ----- programs: with an argument list, never a shell string -----
  const win = r.app.platform === 'win32', curl = win ? 'curl.exe' : 'curl', tar = win ? 'tar.exe' : 'tar', c = r.commands = {};
  const version = async program => { const x = await probeRun(program, ['--version']); return x.code === 0 ? { code: x.code, line: firstLine(x.out) } : { ok: false, code: x.code, line: firstLine(x.out), error: firstLine(x.err) || 'κωδικός εξόδου ' + x.code }; };
  c.curl = await probeStep(PROBE_WAIT_RUN + 1000, () => version(curl));
  c.tar = await probeStep(PROBE_WAIT_RUN + 1000, () => version(tar));
  c.version = await probeStep(PROBE_WAIT_RUN + 1000, async () => {
    const x = await probeRun(curl, ['-fsSL', '--max-time', '10', PROBE_URL]), text = String(x.out || '').trim().slice(0, 100), said = firstLine(x.err).slice(0, 300);
    if (x.code !== 0) return { ok: false, text: text, code: x.code, stderr: said, error: said || 'κωδικός εξόδου ' + x.code };
    if (!text) return { ok: false, text: text, code: x.code, stderr: said, error: 'κενή απάντηση' };
    return { text: text, code: x.code, stderr: said };
  });
  c.version.url = PROBE_URL;

  // ----- Claude: only whether it can be asked from here; nothing is asked -----
  r.sample = await probeStep(PROBE_WAIT, async () => {
    if (typeof state.sample !== 'function') return { ok: false, there: false, limits: null, error: 'δεν υπάρχει σε αυτό το παράθυρο' };
    return { there: true, limits: typeof state.sample.limits === 'function' ? await state.sample.limits() : null };
  });

  // ----- the longer list, read from the study folder; then the folder of the file checks goes -----
  await probeMore(r, work);
  await remove();
  return r;
}

// The list he reads: one line for each check, «ναι» or «όχι» and, for a no, the reason.
function probeLines(r) {
  const f = r.fs, c = r.commands, osName = { darwin: 'macOS', win32: 'Windows', linux: 'Linux' }[r.app.platform] || r.app.platform || 'άγνωστο σύστημα';
  const say = (label, x, extra) => label + ': ' + (x.ok ? 'ναι' + (extra ? ' (' + extra + ')' : '') : 'όχι' + (x.error ? ' (' + x.error + ')' : ''));
  const both = (a, b) => a.ok ? b : a;
  return [
    'Εφαρμογή: έκδοση ' + r.app.version + ', ' + osName + ', παράθυρο ' + r.app.window.width + ' × ' + r.app.window.height,
    say('Εκτέλεση κώδικα που γράφεται μέσα στη σελίδα', r.scriptInline),
    say('Εκτέλεση κώδικα από προσωρινό αρχείο (blob)', r.scriptBlob),
    say('Εκτέλεση κώδικα από κείμενο (new Function)', r.newFunction),
    say('Φόρτωση ενότητας κώδικα από προσωρινό αρχείο (import)', r.moduleBlob),
    say('Επαναφόρτωση της σελίδας', r.reload === 'function' ? { ok: true } : { ok: false, error: 'δεν υπάρχει' }),
    say('Μνήμη της εφαρμογής (localStorage)', r.storage),
    say('Φάκελος δοκιμής στο ~/.med-study', f.mkdir),
    say('Γράψιμο και διάβασμα μικρού αρχείου', f.small),
    say('Γράψιμο και διάβασμα αρχείου 1,5 MB', both(f.bigWrite, f.bigRead)),
    say('Μετονομασία αρχείου', f.renameFile),
    say('Μετονομασία φακέλου που έχει αρχείο μέσα', f.renameFolder),
    say('Αντιγραφή αρχείου', f.copyFile),
    say('Λίστα των αρχείων ενός φακέλου', f.readdir),
    say('Μέγεθος αρχείου', f.stat),
    f.remove.ok || !f.remove.left ? say('Σβήσιμο του φακέλου δοκιμής', f.remove) : 'Σβήσιμο του φακέλου δοκιμής: όχι (' + f.remove.error + '· ο φάκελος ' + f.remove.left + ' έμεινε όπως είναι)',
    say('Διάβασμα της σελίδας της εφαρμογής από τον φάκελο μελέτης', f.pageFile),
    say('Πρόγραμμα curl', c.curl),
    say('Πρόγραμμα tar', c.tar),
    say('GitHub για ενημερώσεις', c.version, 'έκδοση ' + c.version.text),
    say('Αιτήματα στο Claude από αυτό το παράθυρο', r.sample),
  ];
}

async function runProbe() {
  if (probe.running || further.busy || state.mode !== 'folder' || !desktop || !desktop.fs) return;
  probe.running = true; probe.lines = null; probe.end = '';
  Object.assign(further, furtherNone());
  drawProbe();
  try {
    const r = await probeAll();
    const wrote = await probeStep(PROBE_WAIT, async () => { await desktop.fs.mkdir('~/.med-study', { recursive: true }); await desktop.fs.writeFile(PROBE_FILE, JSON.stringify(r, null, 2) + '\n', 'utf8'); });
    probe.lines = probeLines(r);
    probe.end = wrote.ok ? PROBE_DONE : 'Το αποτέλεσμα δεν γράφτηκε στο ~/.med-study/probe.json (' + wrote.error + ').';
  } catch (e) { probe.lines = []; probe.end = 'Ο έλεγχος δεν ολοκληρώθηκε (' + errText(e) + ').'; }
  probe.running = false;
  drawProbe();
  const box = el('probe');                  // still on the first screen: the list starts where he can read it
  if (box) box.scrollIntoView({ block: 'start' });
}
// The link, its line, and under them the check that runs or the last result.
function probeBox() {
  const go = node('button', { type: 'button', id: 'probe-run', text: 'Έλεγχος εφαρμογής', on: { click: runProbe } });
  go.disabled = probe.running || further.busy;
  const box = node('div', { class: 'probe', id: 'probe' }, [node('p', {}, [go]), node('p', { text: PROBE_SAYS })]);
  if (probe.running) box.append(node('p', { id: 'probe-wait', role: 'status', text: 'Ελέγχω… Κρατά λίγα δευτερόλεπτα.' }));
  else if (probe.lines) box.append(node('ul', { id: 'probe-list' }, probe.lines.map(l => node('li', { text: l }))), node('p', { id: 'probe-end', role: 'status', text: probe.end }));
  if (probe.running && further.note) box.append(node('p', { id: 'probe-note', role: 'status', text: further.note }));
  if (!probe.running && probe.lines) furtherBox(box);
  return box;
}
function drawProbe() { const old = el('probe'); if (old) old.replaceWith(probeBox()); }

// ----- «Περισσότεροι έλεγχοι»: the longer list behind «Έλεγχος εφαρμογής», kept in the study folder -----
// The checks above are the page's own. A much longer list lives in the study folder, in tools/app/probe-more.js, so that
// it can be made better without publishing the page again. On the same press, after the page's own checks, that file is
// read as text and run by the first of three ways that those checks just found working: a script element with the text,
// a script element with a blob: address, new Function. That its code runs at all is the first thing learned, so the way
// that was used and the error of each way that failed are written down. The file sets
//   window.StudyProbeMore = { run(env), act(id, env), afterRestart(env, marker) }
// and is given env (probeEnv). run answers { lines: [{ ok: true | false | null, text }], results, actions: [{ id, label,
// note }] }: the lines are shown under the page's own, what it returned is written into probe.json under "more", and each
// action is a button (probeAct). One action restarts the app: the next start finds the marker it left and hands it to
// afterRestart (probeAfterRestart). The whole of it has one time limit (further.wait). A file that is not there, does
// not run, throws, never answers, or answers something that cannot be written is one calm line, and the page's own result
// is written as it always was. Installed app only, like the link itself. Claude is never asked. The page itself writes
// only ~/.med-study/probe.json, and removes only the folder of its checks and that marker.
const PROBE_MORE = '/tools/app/probe-more.js', PROBE_MARK = '~/.med-study/probe-restart.json';
const PROBE_MORE_LATE = 'Οι περισσότεροι έλεγχοι δεν τελείωσαν εγκαίρως.', PROBE_NOTHING = 'δεν όρισε το StudyProbeMore';
const RESTART_DONE = 'Η δοκιμή επανεκκίνησης ολοκληρώθηκε. Το αποτέλεσμα γράφτηκε στο ~/.med-study/probe.json.';
const RESTART_LOST = 'Το αποτέλεσμα της δοκιμής επανεκκίνησης δεν γράφτηκε.';
// note: the one line of progress while the list runs. lines, said: what the last run gave (its lines, or the one line that
// says why there are none). actions, acted: what it offers to try, and the lines of the one tried last. env, api: what an
// action is called with.
const furtherNone = () => ({ note: '', lines: null, said: '', actions: [], acted: [], busy: false, env: null, api: null });
const further = Object.assign({ wait: 300000 }, furtherNone());
let permAtStart = null;       // the first answer about the permission for files at this start of the app (start), for env.permissionAtStart
const homeFoot = { restart: '' };       // the calm line at the foot of the first screen (startFolder: a restart test that has just ended)
const probeShort = e => errText(e).replace(/\s+/g, ' ').trim().slice(0, 300);
// A reason: «said» is how it is told to him; the message, with the detail, is what is written down.
const probeWhy = (said, detail) => Object.assign(new Error(detail ? said + ' (' + detail + ')' : said), { said: said });
// What p gives, unless it takes longer than further.wait: then it rejects, with late set.
function probeLimit(p) {
  let timer = null;
  const late = new Promise((ok, bad) => { timer = setTimeout(() => bad(Object.assign(new Error('δεν τελείωσαν σε ' + further.wait / 1000 + ' δευτερόλεπτα'), { late: true })), further.wait); });
  return Promise.race([p, late]).finally(() => clearTimeout(timer));
}

// The file's text, run in one way. Rejects when the way did not run it (the page forbids it, the address did not load),
// and with «file» set when the code did run and it was the code that threw: no other way would do better.
function probeLoadBy(way, text) {
  return new Promise((ok, bad) => {
    const fault = e => Object.assign(new Error(errText(e)), { file: true });
    if (way === 'function') {
      let f = null;
      try { f = new Function(text); } catch (e) { bad(e instanceof SyntaxError ? fault(e) : e); return; }
      try { f(); ok(); } catch (e) { bad(fault(e)); }
      return;
    }
    const s = document.createElement('script');
    let url = null, said = null, over = false;
    // What the file's code throws as it starts would otherwise be an error of the page: it is taken here and told as the reason.
    const threw = e => { if (url && e.filename !== url) return; said = fault(e.error || e.message); e.preventDefault(); };
    const refused = e => { said = said || new Error('το απαγορεύει η σελίδα (' + String(e.violatedDirective || e.effectiveDirective || '') + ')'); };
    const end = () => {
      if (over) return; over = true;
      removeEventListener('error', threw); document.removeEventListener('securitypolicyviolation', refused);
      s.remove(); if (url) URL.revokeObjectURL(url);
      if (said) bad(said); else ok();
    };
    addEventListener('error', threw); document.addEventListener('securitypolicyviolation', refused);
    try {
      if (way === 'blob') {
        url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
        s.onload = end; s.onerror = () => { said = said || new Error('δεν φορτώθηκε'); end(); };
        s.src = url; document.head.append(s);
        return;
      }
      s.textContent = text;
      document.head.append(s);          // the text runs here, before the next line
    } catch (e) { said = said || e; end(); return; }
    removeEventListener('error', threw);          // what is thrown from now on is not this file starting
    if (said || window.StudyProbeMore) end(); else setTimeout(end, 150);       // a refusal is told a moment later
  });
}
// The ways in order, until one has run the file and the file has set window.StudyProbeMore.
// Resolves { how: the way, or null, tried: [{ way, ok, error }], threw: the file's own code threw }.
async function probeLoad(text, ways) {
  const out = { how: null, tried: [], threw: false };
  for (const way of ways) {
    const t = { way: way, ok: false, error: '' };
    out.tried.push(t);
    try {
      window.StudyProbeMore = undefined;          // never one that an earlier run left
      await probeLoadBy(way, text);
      if (!window.StudyProbeMore) throw new Error(PROBE_NOTHING);
      t.ok = true; out.how = way;
      return out;
    } catch (e) {
      t.error = probeShort(e);
      if (e && e.file) { out.threw = true; return out; }
    }
  }
  return out;
}
// What the file set, when it has the function asked for; otherwise the reason, in his words.
function probeApi(load, name) {
  const api = load.how ? window.StudyProbeMore : null, last = load.tried[load.tried.length - 1];
  if (api && typeof api[name] === 'function') return api;
  if (load.threw) throw probeWhy('το αρχείο probe-more.js έχει σφάλμα', last.error);
  if (api || load.tried.some(t => t.error === PROBE_NOTHING)) throw probeWhy('το αρχείο probe-more.js δεν έχει τη μορφή που περιμένει η εφαρμογή', api ? 'λείπει το ' + name : PROBE_NOTHING);
  throw probeWhy('ο κώδικας του αρχείου probe-more.js δεν εκτελέστηκε με κανέναν τρόπο');
}
// env, as probe-more.js expects it. Paths are whole (the file compares them as text): tmp is given as it is written
// here, with «~». join puts «/» between its parts, as every path of this page has it.
async function probeEnv(how, ran, tmp, note) {
  let home = '', platform = '';
  try { home = clean(await desktop.os.homedir()); } catch (e) { home = ''; }
  if (!isFullPath(home)) throw probeWhy('ο υπολογιστής δεν είπε ποιος είναι ο προσωπικός σου φάκελος');
  try { platform = String(await desktop.os.platform()); } catch (e) { platform = ''; }
  const env = { desktop: desktop, claude: window.claude, home: home, ws: state.ws, tmp: home + (tmp || PROBE_TMP).slice(1), join: (...parts) => parts.join('/'),
    platform: platform, how: how, ran: ran, note: note || (() => {}) };
  if (permAtStart !== null) env.permissionAtStart = permAtStart;
  return env;
}
// What a call of the file answered, as it can be shown and written: { lines: [{ ok, text }], results }.
function probeOut(out) {
  if (!out || typeof out !== 'object' || !Array.isArray(out.lines)) throw probeWhy('το αποτέλεσμά τους δεν διαβάζεται');
  let safe = null;
  try { safe = JSON.parse(JSON.stringify({ lines: out.lines, results: out.results === undefined ? null : out.results })); }
  catch (e) { throw probeWhy('το αποτέλεσμά τους δεν μπορεί να γραφτεί σε αρχείο', probeShort(e)); }
  safe.lines = safe.lines.filter(l => l && typeof l === 'object').map(l => ({ ok: l.ok === true ? true : l.ok === false ? false : null, text: String(l.text === undefined || l.text === null ? '' : l.text) }));
  return safe;
}
// One more entry in a list of probe.json; everything else in the file stays as it is. A file that is not there, or cannot
// be read as what it was, becomes a new one that holds only this.
async function probeAppend(key, entry) {
  const fs = desktop.fs;
  let all = null;
  try { all = JSON.parse(await fs.readFile(PROBE_FILE, 'utf8')); } catch (e) { all = null; }
  if (!all || typeof all !== 'object' || Array.isArray(all)) all = {};
  if (!Array.isArray(all[key])) all[key] = [];
  all[key].push(entry);
  await fs.mkdir('~/.med-study', { recursive: true });
  await fs.writeFile(PROBE_FILE, JSON.stringify(all, null, 2) + '\n', 'utf8');
}

// The longer list, as a part of the check (probeAll): r gets "more", or "moreError" with the reason and "moreLoad" with
// the ways that were tried. Never throws. work: the folder of the file checks, still there.
async function probeMore(r, work) {
  const fs = desktop.fs, file = state.ws + PROBE_MORE, order = ['inline', 'blob', 'function'];
  let load = null, over = false;
  const note = text => { if (over) return; further.note = String(text || ''); drawProbe(); };
  try {
    const got = await probeLimit((async () => {
      if (!(await fs.exists(file))) throw Object.assign(probeWhy('το αρχείο tools/app/probe-more.js δεν υπάρχει στον φάκελο μελέτης'), { absent: true });
      let text = '', out = null;
      try { text = await fs.readFile(file, 'utf8'); } catch (e) { throw probeWhy('το αρχείο probe-more.js δεν διαβάστηκε', probeShort(e)); }
      const found = { inline: r.scriptInline.ok, blob: r.scriptBlob.ok, function: r.newFunction.ok }, ways = order.filter(w => found[w]);
      load = await probeLoad(text, ways.length ? ways : order);
      const api = probeApi(load, 'run');
      // A folder of its own, new and empty, inside the folder of the file checks: it is removed with that one.
      const tmp = work + '/more';
      try { await fs.mkdir(tmp, { recursive: true }); } catch (e) { throw probeWhy('ο φάκελος δοκιμής τους δεν φτιάχτηκε', probeShort(e)); }
      const env = await probeEnv(load.how, Object.assign(found, { module: r.moduleBlob.ok }), tmp, note);
      note('Συνεχίζω με περισσότερους ελέγχους· μπορεί να κρατήσουν δύο με τρία λεπτά.');
      try { out = await api.run(env); } catch (e) { throw probeWhy('σταμάτησαν με σφάλμα', probeShort(e)); }
      const actions = (out && Array.isArray(out.actions) ? out.actions : []).filter(a => a && typeof a.id === 'string' && a.label).map(a => ({ id: a.id, label: String(a.label), note: String(a.note || '') }));
      return Object.assign(probeOut(out), { actions: actions, env: env, api: api });
    })());
    r.more = { how: load.how, tried: load.tried, lines: got.lines, results: got.results };
    Object.assign(further, { lines: got.lines, actions: got.actions, env: got.env, api: got.api });
  } catch (e) {
    further.said = e && e.late ? PROBE_MORE_LATE : 'Οι περισσότεροι έλεγχοι δεν έγιναν: ' + ((e && e.said) || 'σταμάτησαν με σφάλμα') + '.';
    // A study folder that does not have the file is no failure of anything: the result is written exactly as before.
    if (!(e && e.absent)) { r.moreError = probeShort(e); if (load) r.moreLoad = { how: load.how, tried: load.tried }; }
  }
  over = true; further.note = '';
}
// Under the page's own list: the lines of the longer one (or the one line that says why there are none), and under the
// line that says where the result is, what it offers to try: a button for each, its note under it, and the lines of the
// one tried last.
function furtherBox(box) {
  const end = box.querySelector('#probe-end');
  const line = l => node('li', {}, (l.ok === null ? [] : [node('b', { text: l.ok ? 'ναι' : 'όχι' }), txt(' ')]).concat([txt(l.text)]));
  if (further.lines) end.before(node('p', { id: 'probe-more-head' }, [node('b', { text: 'Περισσότεροι έλεγχοι' })]), node('ul', { id: 'probe-more-list' }, further.lines.map(line)));
  if (further.said) end.before(node('p', { id: 'probe-more-said', text: further.said }));
  for (const a of further.actions) {
    const b = node('button', { class: 'quiet', type: 'button', text: a.label, on: { click: () => probeAct(a.id) } });
    b.disabled = further.busy;
    box.append(node('p', { class: 'probe-act' }, [b]), node('p', { text: a.note }));
  }
  if (further.acted.length) box.append(node('ul', { id: 'probe-acted', role: 'status' }, further.acted.map(line)));
}
// One of the things the longer list offers to try. It may restart the app and never answer: then the next start goes on
// (probeAfterRestart). What it answers is shown and added to probe.json under "actions".
async function probeAct(id) {
  if (further.busy || probe.running || !further.api || !further.env || state.mode !== 'folder') return;
  further.busy = true; further.acted = [];
  drawProbe();
  const entry = { id: id, at: new Date().toISOString(), lines: [], results: null };
  let lines = [];
  try {
    const out = probeOut(await probeLimit(Promise.resolve().then(() => further.api.act(id, further.env))));
    entry.lines = out.lines; entry.results = out.results; lines = out.lines.slice();
  } catch (e) {
    entry.error = probeShort(e);
    lines = [{ ok: false, text: e && e.late ? 'Η δοκιμή δεν τελείωσε εγκαίρως.' : 'Η δοκιμή δεν έγινε (' + ((e && e.said) || probeShort(e)) + ').' }];
  }
  try { await probeAppend('actions', entry); } catch (e) { lines.push({ ok: false, text: 'Το αποτέλεσμα δεν γράφτηκε στο ~/.med-study/probe.json (' + probeShort(e) + ').' }); }
  further.acted = lines; further.busy = false;
  drawProbe();
}

// After a restart that the longer list asked for: its marker is there. The file is run again (no check has said which
// way works, so each is tried in turn), afterRestart is given the marker, and what it answers is added to probe.json
// under "afterRestart". Whatever happens the marker is removed: the app's own file, written by the test a moment ago.
// One older than a day is of no test that still matters: removed, and nothing else. Resolves the line to show, or ''.
async function probeAfterRestart() {
  const fs = desktop.fs, at = new Date().toISOString();
  try { if (!(await fs.exists(PROBE_MARK))) return ''; } catch (e) { return ''; }
  let said = '', text = '';
  try {
    said = await probeLimit((async () => {
      text = await fs.readFile(PROBE_MARK, 'utf8');
      const marker = JSON.parse(text);
      let made = marker && typeof marker.at === 'number' ? marker.at : Date.parse(marker && marker.at);
      if (!isFinite(made)) made = Number((await fs.stat(PROBE_MARK)).mtimeMs);
      if (!(Date.now() - made < 86400000)) return '';
      const load = await probeLoad(await fs.readFile(state.ws + PROBE_MORE, 'utf8'), ['inline', 'blob', 'function']), api = probeApi(load, 'afterRestart');
      const ran = { inline: null, blob: null, function: null, module: null };
      for (const t of load.tried) ran[t.way] = t.ok;
      const out = probeOut(await api.afterRestart(await probeEnv(load.how, ran), marker));
      await probeAppend('afterRestart', { at: at, how: load.how, lines: out.lines, results: out.results });
      return RESTART_DONE;
    })());
  } catch (e) {
    said = RESTART_LOST;
    // Why, for whoever reads the file, with the marker itself (it is about to go). If this cannot be written either, the line has said it.
    try { await probeAppend('afterRestart', { at: at, lines: [], results: null, error: probeShort(e), marker: text.slice(0, 4000) }); } catch (e2) { /* said */ }
  }
  try { await fs.rm(PROBE_MARK, { force: true }); } catch (e) { /* it stays; the next start tries again */ }
  return said;
}
// The foot of the first screen of the installed app: at most the one calm line of a restart test that has just ended
// (startFolder says it; nothing waits for it, and nothing it finds or fails at changes how the app opens).
function homeFootBox() { return node('div', { class: 'homefoot', id: 'home-foot' }, [homeFoot.restart].filter(Boolean).map(t => node('p', { role: 'status', text: t }))); }
