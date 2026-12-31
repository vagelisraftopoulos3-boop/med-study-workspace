// update.js: the app's own updater (SPEC section 4). Installed app only.
//
// What it does, and when:
//   - once after each start (the event «loaded»), unless he switched it off: asks GitHub which version is published
//     (one program, a second one only when there is something newer) and writes nothing;
//   - shows one calm notice when there is a newer version: «Τι αλλάζει», «Ενημέρωση», «Αργότερα»;
//   - «Ενημέρωση», and nothing else, changes files: it downloads the new version into <ws>/.update/app/, checks it
//     whole, moves the workspace's own paths aside and the new ones in (renames only), and starts the page afresh;
//   - the section «Ενημερώσεις» of the screen «Η εφαρμογή»: his version, a check on his press, the setting, the history.
//
// Its first law: the folder is never left half-updated, and nothing under my/ (nor SOURCE) is ever named in a change.
//   - Every path that is moved goes through one function, place(), which applies the path rule of SPEC 4.6.
//   - Nothing is copied and nothing is deleted. What a swap replaces lies in .update/app/old until the new version has
//     started; then it goes to the Trash.
//   - Before the first rename the journal (.update/app/journal.json) says what will be moved; the page (the shell)
//     puts everything back from it when a swap stopped in the middle. The journal is replaced by a rename, so a
//     reader never finds half a file.
//   - Greek never comes through a program's output: only a version number, ASCII JSON and the first letter of a
//     listing line are read from there.
//   - A request that failed because of the connection is tried again by itself, a stated number of times: the
//     download of «Ενημέρωση» three times in all (2 s and 5 s apart, «Διακοπή» ends it at any moment), the check and
//     the change log twice (3 s apart). Nothing else is ever tried again without his press.
//
// One IIFE. From the page it uses window.Study (ext.js) and, through Study.shell, the hand-over of the shell:
// desktop, ws, protocol, notes, restore(), restart().
(() => {
  'use strict';
  const base = window.Study;
  if (!base || !base.slots || !base.screens || !base.notices || typeof base.on !== 'function') return;
  const app = typeof base.as === 'function' ? base.as('update') : base;

  // ---------- words ----------
  const PHRASE = 'ενημέρωσε τον χώρο μου';
  const SENTENCE = 'Γράψε στο Claude, μέσα στον φάκελο μελέτης: «' + PHRASE + '».';
  const T = {
    newer: v => 'Υπάρχει νέα έκδοση του χώρου μελέτης: ' + v + '.',
    newerShell: v => 'Υπάρχει νέα έκδοση (' + v + ') που αλλάζει και το ίδιο το παράθυρο της εφαρμογής. Αυτό το κάνει το Claude: άνοιξε εκεί τον φάκελο μελέτης και γράψε «' + PHRASE + '». Μετά η εφαρμογή θα σου ζητήσει μία φορά ξανά την άδεια για τα αρχεία.',
    bad: v => 'Η έκδοση ' + v + ' δεν άνοιξε εδώ την προηγούμενη φορά.',
    have: v => 'Έχεις την έκδοση ' + v + '.',
    newest: 'Έχεις την πιο νέα έκδοση.',
    checking: 'Ελέγχω αν υπάρχει νέα έκδοση…',
    fromTo: (a, b) => 'Από την ' + a + ' στην ' + b,
    keepsMine: 'Τα μαθήματα, οι σημειώσεις και οι προσθήκες σου (ο φάκελος my) δεν αλλάζουν.',
    listLoading: 'Φορτώνω τη λίστα με τις αλλαγές…',
    listFailed: 'Η λίστα με τις αλλαγές δεν φορτώθηκε τώρα.',
    listEmpty: 'Δεν βρήκα περιγραφή για αυτή την έκδοση.',
    updated: v => 'Ο χώρος μελέτης ενημερώθηκε στην έκδοση ' + v,
    newChat: 'Αν έχεις ανοιχτή συνομιλία με το Claude στον φάκελο μελέτης, ξεκίνα καινούργια για να δει τις αλλαγές.',
    ipad: 'Το iPad παίρνει τη νέα έκδοση την επόμενη φορά που θα του στείλεις σημειώσεις.',
    setting: 'Να ελέγχει για νέα έκδοση όταν ανοίγει η εφαρμογή',
    history: 'Ιστορικό αλλαγών',
    source: 'Πηγή: ',
    changed: v => 'Ο χώρος μελέτης άλλαξε έκδοση (' + v + ') όσο η εφαρμογή ήταν ανοιχτή. Κλείσε και άνοιξέ την ξανά.',
    busy: (what, button) => 'Τελείωσε ή σταμάτησε πρώτα ' + what + ' και πάτησε ξανά «' + button + '».',
    chat: 'Το Claude ενημερώνει τώρα τον χώρο σου. Δοκίμασε ξανά σε λίγο.',
    otherWindow: 'Μια ενημέρωση γίνεται τώρα σε άλλο παράθυρο.',
    title: 'Ενημέρωση του χώρου μελέτης',
    before: 'Ελέγχω ότι μπορεί να γίνει τώρα…',
    steps: v => ['Κατεβάζω την έκδοση ' + v + '…', 'Ελέγχω ότι κατέβηκε ολόκληρη…', 'Αλλάζω τα αρχεία του χώρου…', 'Έτοιμο. Ανοίγω τη νέα έκδοση…'],
    asksAgain: 'Μετά την ενημέρωση η εφαρμογή θα σου ζητήσει μία φορά ξανά την άδεια για τα αρχεία.',
    restartWhy: 'Η νέα έκδοση είναι έτοιμη και θα ανοίξει την επόμενη φορά.',
    reopenWhy: 'Για να ξεκινήσει από την αρχή, η εφαρμογή πρέπει να κλείσει και να ανοίξει ξανά.',
    // «full»: the swap stopped because the disk has no room left (ENOSPC), which no other program is to blame for.
    putBack: (v, full) => 'Η ενημέρωση δεν ολοκληρώθηκε και ο χώρος έμεινε όπως ήταν, στην έκδοση ' + v + '. ' + (full ? 'Ο δίσκος δεν έχει άλλο χώρο: ελευθέρωσε λίγο και πάτησε ξανά «Ενημέρωση».' : 'Συνήθως φταίει ένα πρόγραμμα ή παράθυρο που κρατά ανοιχτό κάποιο αρχείο του φακέλου.'),
    half: 'Μια προηγούμενη ενημέρωση έμεινε στη μέση και η εφαρμογή δεν μπορεί να την αναιρέσει μόνη της. Τα μαθήματα και οι σημειώσεις σου (ο φάκελος my) δεν πειράχτηκαν.',
    stuck: 'Η ενημέρωση έμεινε στη μέση. Τα μαθήματα και οι σημειώσεις σου (ο φάκελος my) δεν πειράχτηκαν. Κλείσε ό,τι άλλο δείχνει τον φάκελο μελέτης και πάτησε «Δοκίμασε ξανά», ή γράψε στο Claude: «' + PHRASE + '».',
    impossible: 'Από αυτόν τον υπολογιστή η εφαρμογή δεν μπορεί να ελέγξει μόνη της για νέα έκδοση.',
    network: 'Ο έλεγχος για νέα έκδοση δεν έγινε τώρα.',
    untrusted: 'Η σύνδεση με το GitHub δεν ήταν ασφαλής σε αυτό το δίκτυο, γι’ αυτό δεν κατέβασα τίποτα.',
    notWhole: 'Η νέα έκδοση δεν κατέβηκε ολόκληρη. Δεν άλλαξε τίποτα.',
    notDown: 'Η νέα έκδοση δεν κατέβηκε τώρα, αν και δοκίμασα τρεις φορές. Δεν άλλαξε τίποτα.',
    tryAgain: (n, of) => 'Η λήψη δεν ολοκληρώθηκε. Δοκιμάζω ξανά (προσπάθεια ' + n + ' από ' + of + ')…',
    notPassed: what => 'Αυτό που κατέβηκε δεν πέρασε τον έλεγχο (' + what + '), γι’ αυτό δεν άλλαξε τίποτα.',
    refuses: 'Ο φάκελος μελέτης δεν δέχεται αλλαγές αυτή τη στιγμή (ίσως είναι μόνο για ανάγνωση ή γέμισε ο δίσκος). Δεν άλλαξε τίποτα.',
    stopped: 'Σταμάτησε εδώ. Δεν άλλαξε τίποτα.',
    settings: 'Οι ρυθμίσεις της εφαρμογής δεν διαβάστηκαν, γι’ αυτό δεν αλλάζουν τώρα.',
    copied: 'Αντιγράφηκε. Επικόλλησέ τη στο Claude, μέσα στον φάκελο μελέτης.',
    notCopied: 'Δεν αντιγράφηκε· γράψε τη με το χέρι.',
    mine: 'την ενημέρωση που γίνεται τώρα',
  };
  const B = { what: 'Τι αλλάζει', update: 'Ενημέρωση', later: 'Αργότερα', ok: 'Εντάξει', stop: 'Διακοπή', reopen: 'Άνοιξε ξανά τώρα', again: 'Δοκίμασε ξανά', retry: 'Δοκίμασε ξανά την ενημέρωση', copy: 'Αντιγραφή της φράσης' };
  // What a failed check of the download is called, in plain words (SPEC 4.8: «Αυτό που κατέβηκε δεν πέρασε τον έλεγχο (…)»).
  const WHY = {
    version: 'δεν λέει ποια έκδοση είναι',
    older: 'δεν είναι νεότερη από την έκδοση που έχεις',
    moved: v => 'στο μεταξύ βγήκε άλλη έκδοση, η ' + v,
    list: 'η λίστα των αρχείων της δεν διαβάζεται',
    listLine: 'η λίστα των αρχείων της έχει μια γραμμή που δεν επιτρέπεται',
    listGone: 'λείπει κάτι που αναφέρει η λίστα των αρχείων της',
    basics: 'λείπουν βασικά αρχεία του χώρου μελέτης',
    appList: 'η λίστα με τα αρχεία της εφαρμογής δεν ταιριάζει με την έκδοση',
    appGone: 'λείπει ένα αρχείο της εφαρμογής',
    appOther: 'ένα αρχείο της εφαρμογής δεν είναι αυτό που δηλώνεται',
    code: 'ένα αρχείο της εφαρμογής έχει λάθος και δεν θα έτρεχε',
    link: 'περιέχει σύνδεσμο προς άλλο σημείο του δίσκου',
    own: 'η λίστα των αρχείων του δικού σου χώρου (το αρχείο MANIFEST) έχει κάτι που δεν επιτρέπεται',
    ownGone: 'λείπει η λίστα των αρχείων του χώρου σου (το αρχείο MANIFEST)',
    regroup: 'η νέα έκδοση αλλάζει τη διάταξη των αρχείων του χώρου· αυτή την ενημέρωση την κάνει το Claude',
    ownKind: 'ένα από τα αρχεία του χώρου σου είναι σύνδεσμος προς άλλο σημείο του δίσκου',
  };

  // ---------- reading text; versions; the path rule; the lists ----------
  const VERSION_RE = /^\d+\.\d+\.\d+$/;
  const SOURCE_RE = /^https:\/\/github\.com\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)$/;
  const PATH_RE = /^[A-Za-z0-9._-]+(\/[A-Za-z0-9._-]+)*$/;
  const KEEP = '.update/app/old', FAILED = '.update/app/failed';
  const LAST = ['tools', 'MANIFEST', 'VERSION'];                    // moved last, in this order: VERSION is the very last (SPEC 4.5)
  const MUST = ['VERSION', 'MANIFEST', 'CLAUDE.md', 'docs', 'tools'];
  // What makes a study folder (what the page asks of one), and the way to repair one through the chat.
  const BASICS = ['CLAUDE.md', 'docs/formats.md', '.claude/skills/update/SKILL.md'];
  // Every text is UTF-8, loses a leading BOM, is split at \r?\n and trimmed, and only then is any pattern applied (SPEC 4.3).
  const linesOf = text => String(text === null || text === undefined ? '' : text).replace(/^\uFEFF/, '').split(/\r?\n/).map(s => s.trim());
  const firstLine = text => linesOf(text).find(Boolean) || '';
  const isVersion = v => typeof v === 'string' && VERSION_RE.test(v);
  const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1; return 0; };
  // SOURCE: one line; it also loses one trailing «/» or «.git».
  function readSource(text) {
    const m = SOURCE_RE.exec(firstLine(text).replace(/(\.git|\/)$/, ''));
    return m ? { owner: m[1], repo: m[2], src: 'https://github.com/' + m[1] + '/' + m[2], raw: 'https://raw.githubusercontent.com/' + m[1] + '/' + m[2] + '/main' } : null;
  }
  // The path rule of SPEC 4.6. The same text is in the page (the shell); both are tested against one list of cases.
  function okPath(p) {
    if (typeof p !== 'string' || !PATH_RE.test(p)) return false;
    const seg = p.split('/');
    if (seg.some(s => s === '.' || s === '..' || s.endsWith('.'))) return false;
    return !['my', 'source', '.update', '.git'].includes(seg[0].toLowerCase());
  }
  // A path inside tools/app, as app.json names it: the same letters, no dot segments (it is only ever read).
  const okInside = p => typeof p === 'string' && PATH_RE.test(p) && !p.split('/').some(s => s === '.' || s === '..' || s.endsWith('.'));
  // MANIFEST: one path a line; «#» starts a comment.
  const readManifest = text => linesOf(text).filter(s => s && !s.startsWith('#'));
  // Two paths of a list that are the same or lie one under the other (letters compared without case: macOS and Windows fold it).
  function clash(paths) {
    const low = paths.map(p => p.toLowerCase());
    for (let i = 0; i < low.length; i += 1) for (let k = 0; k < low.length; k += 1) {
      if (i !== k && (low[i] === low[k] || low[k].startsWith(low[i] + '/'))) return [paths[i], paths[k]];
    }
    return null;
  }
  // The order of a swap: the new list without three, what only the old list has, then tools, MANIFEST and VERSION last.
  const swapOrder = (fresh, old) => fresh.filter(p => !LAST.includes(p)).concat(old.filter(p => !fresh.includes(p) && !LAST.includes(p)), LAST);

  // CHANGELOG.md (SPEC 4.3): «## 1.4.1 (2027-01-08)» starts a version; «- » starts an item, which goes on over the
  // indented lines after it; any other line with text is a paragraph. No heading at all: the first 40 lines as they are.
  function parseChangelog(text) {
    const src = String(text === null || text === undefined ? '' : text).replace(/^\uFEFF/, '');
    const re = /^## (\d+\.\d+\.\d+)(?: \((\d{4}-\d{2}-\d{2})\))?[ \t]*$/gm, heads = [];
    for (let m = re.exec(src); m; m = re.exec(src)) heads.push({ version: m[1], date: m[2] || '', at: m.index, end: m.index + m[0].length });
    if (!heads.length) return { versions: [], plain: src.split(/\r?\n/).slice(0, 40).join('\n').trim() };
    const versions = heads.map((h, i) => {
      const parts = [];
      let item = null;
      for (const line of src.slice(h.end, i + 1 < heads.length ? heads[i + 1].at : src.length).split(/\r?\n/)) {
        if (!line.trim()) { item = null; continue; }
        if (/^- /.test(line)) { item = { kind: 'item', text: line.slice(2).trim() }; parts.push(item); }
        else if (item && /^\s/.test(line)) item.text += ' ' + line.trim();
        else { item = null; parts.push({ kind: 'para', text: line.trim() }); }
      }
      return { version: h.version, date: h.date, parts: parts };
    });
    return { versions: versions.sort((a, b) => cmp(b.version, a.version)), plain: '' };
  }

  // SHA-256 in plain code, for a window without crypto.subtle (SPEC 2.1). Checked against the system's own in the tests.
  function sha256Plain(bytes) {
    const K = [], H = [], frac = x => ((x - Math.floor(x)) * 4294967296) | 0;
    for (let n = 2, found = 0; found < 64; n += 1) {
      let prime = true;
      for (let d = 2; d * d <= n; d += 1) if (n % d === 0) { prime = false; break; }
      if (!prime) continue;
      if (found < 8) H.push(frac(Math.sqrt(n)));
      K.push(frac(Math.cbrt(n)));
      found += 1;
    }
    const len = bytes.length, total = ((len + 9 + 63) >> 6) << 6, data = new Uint8Array(total), w = new Int32Array(64);
    data.set(bytes); data[len] = 0x80;
    const view = new DataView(data.buffer);
    view.setUint32(total - 8, Math.floor(len / 536870912)); view.setUint32(total - 4, (len << 3) >>> 0);
    const rot = (x, n) => (x >>> n) | (x << (32 - n));
    for (let at = 0; at < total; at += 64) {
      for (let i = 0; i < 16; i += 1) w[i] = view.getInt32(at + i * 4);
      for (let i = 16; i < 64; i += 1) {
        const a = w[i - 15], b = w[i - 2];
        w[i] = (w[i - 16] + (rot(a, 7) ^ rot(a, 18) ^ (a >>> 3)) + w[i - 7] + (rot(b, 17) ^ rot(b, 19) ^ (b >>> 10))) | 0;
      }
      let [a, b, c, d, e, f, g, k] = H;
      for (let i = 0; i < 64; i += 1) {
        const t1 = (k + (rot(e, 6) ^ rot(e, 11) ^ rot(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
        const t2 = ((rot(a, 2) ^ rot(a, 13) ^ rot(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
        k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H[0] = (H[0] + a) | 0; H[1] = (H[1] + b) | 0; H[2] = (H[2] + c) | 0; H[3] = (H[3] + d) | 0; H[4] = (H[4] + e) | 0; H[5] = (H[5] + f) | 0; H[6] = (H[6] + g) | 0; H[7] = (H[7] + k) | 0;
    }
    return H.map(x => (x >>> 0).toString(16).padStart(8, '0')).join('');
  }
  async function sha256(bytes) {
    try {
      if (window.crypto && window.crypto.subtle) return [...new Uint8Array(await window.crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
    } catch (e) { /* the plain one below */ }
    return sha256Plain(bytes);
  }

  // ---------- the platform ----------
  const shell = () => base.shell || {};
  const desktop = () => shell().desktop || null;
  const fs = () => desktop().fs;
  const WS = () => shell().ws;
  const mine = () => String(base.version || '');
  const inFolder = () => base.mode === 'folder' && !!desktop() && !!WS();
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const said = e => String((e && e.message) || e);
  // An error of the platform carries no code: it is the first word of the message.
  const codeOf = e => (/^([A-Z][A-Z0-9_]{2,})\b/.exec(said(e)) || ['', ''])[1];
  const exists = p => fs().exists(p).then(v => !!v, () => false);
  const readText = p => fs().readFile(p, 'utf8');
  const parent = p => p.replace(/\/[^/]*$/, '');
  // What lies at a path: 'file', 'dir', 'link', 'other', or null when nothing does. lstat where the platform has it,
  // and lstat itself is asked first: exists() follows a link, so a link that leads nowhere would count as nothing
  // there, and a rename onto it would replace it. (An error carries no code: its first word is the code.)
  async function kindOf(p) {
    const f = fs();
    let s = null;
    try { s = await (typeof f.lstat === 'function' ? f.lstat(p) : f.stat(p)); }
    catch (e) { if (/^(ENOENT|ENOTDIR)\b/.test(said(e)) || !(await exists(p))) return null; throw e; }
    return s.isSymbolicLink ? 'link' : s.isDirectory ? 'dir' : s.isFile ? 'file' : 'other';
  }
  // A rename is tried three times (0.3 s and 1 s apart): an antivirus or a sync client may hold a file for a moment.
  async function move(from, to) {
    for (let i = 0; ; i += 1) {
      try { return await fs().rename(from, to); } catch (e) { if (i >= 2) throw e; await sleep(i ? 1000 : 300); }
    }
  }

  // THE one function through which every path of a swap goes: the path rule, then the place.
  //   place('ws', 'docs')  -> <ws>/docs          place('old', 'docs') -> <ws>/.update/app/old/docs
  //   place('new', 'docs') -> <ws>/.update/app/new/docs
  function place(where, p) {
    if (!okPath(p)) throw new Error('EPATH: not a path of the workspace: ' + String(p).slice(0, 80));
    const ws = WS();
    if (typeof ws !== 'string' || !ws) throw new Error('EPATH: no study folder');
    if (where === 'ws') return ws + '/' + p;
    if (where === 'old') return ws + '/' + KEEP + '/' + p;
    if (where === 'new') return ws + '/.update/app/new/' + p;
    throw new Error('EPATH: ' + where);
  }
  const DIR = () => WS() + '/.update/app';

  // ----- programs: an argument list, never a shell string; the folder's path is only ever «cwd» -----
  async function programs() {
    let os = '';
    try { os = await desktop().os.platform(); } catch (e) { os = ''; }
    if (os === 'darwin') return { curl: '/usr/bin/curl', tar: '/usr/bin/tar' };
    if (os === 'win32') {
      const sys = 'C:/Windows/System32/';
      return { curl: (await exists(sys + 'curl.exe')) ? sys + 'curl.exe' : 'curl.exe', tar: (await exists(sys + 'tar.exe')) ? sys + 'tar.exe' : 'tar.exe' };
    }
    return null;
  }
  // Runs one program to its end. Never rejects: { started, code, out, err, late }.
  // «limit» is the command's own time limit in seconds; five seconds after it the program is ended from here.
  // «holder.child» is the program while it runs (for «Διακοπή»).
  // The first line of what a program wrote about its failure, short, for the small line under a refusal (1.4.3).
  const said1 = err => { const l = String(err || '').split('\n').map(x => x.trim()).filter(Boolean)[0]; return l ? ': ' + l.slice(0, 160) : ''; };
  function run(program, args, cwd, limit, holder) {
    return new Promise(done => {
      let out = '', err = '', over = false, child = null, timer = null;
      const end = r => { if (over) return; over = true; clearTimeout(timer); if (holder && holder.child === child) holder.child = null; done(Object.assign({ started: true, code: null, out: out, err: err, late: false }, r)); };
      try { child = desktop().childProcess.spawn(program, args, { cwd: cwd }); } catch (e) { end({ started: false, err: said(e) }); return; }
      if (holder) holder.child = child;
      child.stdout.on('data', d => { if (out.length < 2000000) out += d; });
      child.stderr.on('data', d => { if (err.length < 4000) err += d; });
      child.on('error', e => end({ started: false, err: said(e) }));
      child.on('close', code => end({ code: typeof code === 'number' ? code : null }));
      // A program that never started has no process id (as pageTool has it).
      Promise.resolve(child.pid).then(p => { if (p === null) end({ started: false, err: 'the program did not start' }); }, () => end({ started: false, err: 'the program did not start' }));
      timer = setTimeout(() => { try { Promise.resolve(child.kill()).catch(() => {}); } catch (e) { /* gone already */ } end({ late: true }); }, (limit + 5) * 1000);
    });
  }
  // No -k, no proxy options, no --retry of curl's own (the tries are counted here: see «flaky»).
  const curlArgs = (connect, max, more) => ['-fsSL', '--proto', '=https', '--proto-redir', '=https', '--connect-timeout', String(connect), '--max-time', String(max)].concat(more);
  const UNTRUSTED = [35, 51, 60, 77, 83];
  const curlKind = r => (!r.started ? 'impossible' : UNTRUSTED.includes(r.code) ? 'untrusted' : 'network');
  // Of the «network» kind, what another try may cure: the connection. curl could not resolve or connect (5, 6, 7), ran
  // into its time limit (28, or was ended from here: «late»), or the connection broke on the way (16, 18, 52, 55, 56,
  // 92). Not an address that answers 404 (22), not a disk that takes no more (23), not a program that is not there,
  // and not a connection that was not safe.
  const FLAKY = [5, 6, 7, 16, 18, 28, 52, 55, 56, 92];
  const flaky = r => r.started && (r.late || FLAKY.includes(r.code));
  // How long is waited before the next try, in ms: after the first and the second try of the download, and before the
  // one more try of the check and of the change log. (The tests make these short through StudyUpdate.waits.)
  const TRIES = 3, WAITS = { download: [2000, 5000], check: 3000 };
  const waitOf = (v, usual) => (typeof v === 'number' && isFinite(v) && v >= 0 ? v : usual);
  // One request of the check or of the change log, and once more when the connection failed.
  async function ask(program, args, cwd, limit) {
    const r = await run(program, args, cwd, limit);
    if (!flaky(r)) return r;
    await sleep(waitOf(WAITS.check, 3000));
    return run(program, args, cwd, limit);
  }
  async function source() { try { return readSource(await readText(WS() + '/SOURCE')); } catch (e) { return null; } }

  // ---------- settings (~/.med-study/app.json, through the core) ----------
  const DEFAULTS = { check: true, seen: null, failed: false, bad: null };
  async function settings() {
    let s = null;
    try { s = await app.settings.read(); } catch (e) { s = null; }
    return Object.assign({}, DEFAULTS, s && s.update);
  }
  // Resolves false when nothing was written (the file could not be read: never write after a failed read).
  async function change(fn) {
    try { return (await app.settings.change(s => { s.update = Object.assign({}, DEFAULTS, s.update); fn(s.update); })) === true; } catch (e) { return false; }
  }

  // ---------- state ----------
  const st = {
    loaded: false,          // the event «loaded» was handled
    opening: 'pending',     // the check on opening: 'pending' until «loaded» decided, then 'off' (the setting, or not the installed app) or 'ran'
    check: 'idle',          // 'idle' | 'running' | 'done'
    checking: null,         // the check in flight
    result: null,           // { kind: 'same' | 'newer' | 'newer-shell' | 'impossible' | 'network' | 'untrusted', version, said }
    later: false,           // «Αργότερα»: until the app is opened again
    failLine: null,         // the one line of a check that failed on opening, while it is shown
    changed: null,          // the folder's VERSION, when it is no longer the version this code started as
    changedBusy: null,
    held: null,             // «Ενημέρωση» pressed while something of his was running: { version, line }, said in the notice
    bad: null,              // the version that did not open here
    job: null,              // the update that was begun: { version, running, step, cancel, child, end, attempt, wake }
    swapping: false,
    touched: 0,             // the time <ws>/.update got from this app's own doing
    remote: { state: 'idle', log: null },        // the remote CHANGELOG.md: 'idle' | 'loading' | 'ok' | 'failed'
    local: { state: 'idle', log: null },         // the folder's CHANGELOG.md
    ipad: false,
    src: undefined,
    sec: null,              // the section on screen: { root, args }
    runView: null,
    opened: new WeakSet(),  // the openings of «Η εφαρμογή» that already ran their check
    histOpen: false,
    settingsNote: false,
    checkOn: true,
    skipped: [],            // checks this window could not make (new Function refused)
  };
  // If the desktop probe had shown that a reload sends the file permission back to «prompt», the screen would say so
  // before anything starts (SPEC 4.5). The installed app keeps the permission over a reload (PROBE-RESULTS.md).
  const RELOAD_ASKS_AGAIN = false;

  // ---------- small DOM ----------
  function h(tag, cls, text, kids, id) {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (id) n.id = id;
    if (text !== undefined && text !== null && text !== '') n.textContent = text;
    for (const k of (kids || [])) if (k) n.append(k);
    return n;
  }
  function button(label, fn, primary) {
    const b = h('button', primary ? 'primary' : 'quiet', label);
    b.type = 'button';
    b.addEventListener('click', () => { Promise.resolve().then(fn).catch(e => console.error('update', e)); });
    return b;
  }
  const copyPhrase = () => navigator.clipboard.writeText(PHRASE);
  // The sentence for the chat, with the button that copies its phrase.
  function sentence() {
    const done = h('span', 'note'); done.setAttribute('aria-live', 'polite');
    const copy = button(B.copy, () => copyPhrase().then(() => { done.textContent = T.copied; }, () => { done.textContent = T.notCopied; }));
    return h('div', 'upd-say', null, [h('p', '', SENTENCE), h('div', 'row', null, [copy, done])]);
  }
  function versionsBox(log, above, upTo) {
    const box = h('div', 'upd-list');
    if (!log) return box;
    if (!log.versions.length) { if (log.plain) box.append(h('p', 'upd-plain', log.plain)); return box; }
    const list = log.versions.filter(v => (!above || cmp(v.version, above) > 0) && (!upTo || cmp(v.version, upTo) <= 0));
    for (const v of list) {
      const block = h('div', 'upd-version', null, [h('h4', '', v.version), v.date ? ' ' : null, v.date ? h('span', 'note upd-date', v.date) : null]);
      let ul = null;
      for (const p of v.parts) {
        if (p.kind === 'item') { if (!ul) { ul = h('ul'); block.append(ul); } ul.append(h('li', '', p.text)); }
        else { ul = null; block.append(h('p', '', p.text)); }
      }
      box.append(block);
    }
    if (!list.length) box.append(h('p', 'note', T.listEmpty));
    return box;
  }

  // ---------- the check (SPEC 4.3, 4.4) ----------
  async function remoteCheck() {
    const ws = WS(), v0 = mine();
    const src = await source();
    st.src = src;
    if (!src) return { kind: 'impossible', said: 'SOURCE' };
    if (await exists(ws + '/.git')) return { kind: 'impossible', said: '.git' };
    const prog = await programs();
    if (!prog) return { kind: 'impossible', said: 'platform' };
    const r = await ask(prog.curl, curlArgs(8, 20, [src.raw + '/VERSION']), ws, 20);
    if (!r.started || r.code !== 0) return { kind: curlKind(r), said: 'curl ' + (r.started ? (r.late ? 'late' : r.code) : 'did not start') };
    const v = firstLine(r.out);
    if (!isVersion(v)) return { kind: 'network', said: 'VERSION' };       // an answer that is not a version: a sign-in page of a network, an error page
    if (!isVersion(v0) || cmp(v, v0) <= 0) return { kind: 'same', version: v };
    // Only when there is something newer: can this window open it? A request that fails here does not hide the
    // version from him (each request may fail by itself); the download is checked again before anything is changed.
    const m = await run(prog.curl, curlArgs(8, 30, [src.raw + '/tools/app/app.json']), ws, 30);
    let needs = null;
    if (m.started && m.code === 0) { try { const j = JSON.parse(m.out.replace(/^\uFEFF/, '')); if (j && typeof j.shell === 'number') needs = j.shell; } catch (e) { needs = null; } }
    return { kind: needs !== null && needs > shell().protocol ? 'newer-shell' : 'newer', version: v, shellKnown: needs !== null };
  }
  // One check at a time. opening: the one of the event «loaded» (its failure is said once, SPEC 4.1).
  function check(opening) {
    if (st.checking) return st.checking;
    st.check = 'running'; paintSection();
    st.checking = (async () => {
      let r;
      try { r = await remoteCheck(); } catch (e) { r = { kind: 'impossible', said: said(e) }; }
      const s = await settings();
      st.bad = s.bad;
      const failed = ['impossible', 'network', 'untrusted'].includes(r.kind);
      if (!failed) {
        st.failLine = null;
        if (s.failed) await change(u => { u.failed = false; });
        if (st.bad && r.version && cmp(r.version, st.bad) > 0) { st.bad = null; await change(u => { u.bad = null; }); }      // a newer one is offered as usual
      } else if (opening && !s.failed) {
        // Said once: the line is shown only if it could be recorded that it was said.
        if (await change(u => { u.failed = true; })) st.failLine = T[r.kind];
      }
      st.result = r; st.checking = null; st.check = 'done';
      notice(); paintSection();
      return r;
    })();
    return st.checking;
  }
  const offer = () => (st.result && (st.result.kind === 'newer' || st.result.kind === 'newer-shell') ? st.result : null);

  // ---------- the notice: one at a time ----------
  function notice() {
    if (!inFolder()) return;
    const set = n => { try { app.notices.set('update', n); } catch (e) { console.error('update', e); } };
    if (st.changed) {
      return set({ text: T.changed(st.changed) + (st.changedBusy ? ' ' + T.busy(st.changedBusy, B.reopen) : ''), order: 10, actions: [{ label: B.reopen, primary: true, run: reopen }] });
    }
    if (st.job && st.job.running) return set(null);
    if (st.held) return set({ text: st.held.line, order: 10, actions: [{ label: B.update, primary: true, run: () => begin(st.held ? st.held.version : null) }, { label: B.later, run: later }] });
    const o = offer();
    if (o && !st.later && o.version !== st.bad) {
      if (o.kind === 'newer') return set({ text: T.newer(o.version), order: 10, actions: [{ label: B.what, run: whatChanges }, { label: B.update, primary: true, run: () => begin(o.version) }, { label: B.later, run: later }] });
      return set({ text: T.newerShell(o.version), order: 10, actions: [{ label: B.what, run: whatChanges }, { label: B.copy, run: copyPhrase }, { label: B.later, run: later }] });
    }
    if (st.failLine) return set({ text: st.failLine + ' ' + SENTENCE, order: 10, actions: [{ label: B.copy, run: copyPhrase }, { label: B.ok, run: () => { st.failLine = null; notice(); } }] });
    set(null);
  }
  function later() { st.later = true; st.held = null; notice(); const c = current(); if (c && c.id === 'app' && c.args && c.args.update === 'changes') return app.close(); paintSection(); }
  const current = () => { try { return app.current(); } catch (e) { return null; } };
  const busyNow = () => { try { return app.isBusy() || null; } catch (e) { return null; } };
  async function reopen() {
    const b = busyNow();
    st.changedBusy = b;
    if (b) return notice();
    await shell().restart(T.reopenWhy);
  }

  // ---------- «Τι αλλάζει»: the remote CHANGELOG.md, on his press (SPEC 4.1, 4.3) ----------
  async function fetchRemoteLog() {
    if (st.remote.state === 'loading') return;
    st.remote = { state: 'loading', log: null }; paintSection();
    let log = null;
    try {
      const src = st.src || await source(), prog = await programs(), dir = DIR() + '/check';
      if (src && prog) {
        await fs().mkdir(dir, { recursive: true });
        await touched();
        const r = await ask(prog.curl, curlArgs(8, 30, ['-o', 'CHANGELOG.md', src.raw + '/CHANGELOG.md']), dir, 30);
        if (r.started && r.code === 0) { const text = await readText(dir + '/CHANGELOG.md'); if (text.trim()) log = parseChangelog(text); }
      }
    } catch (e) { log = null; }
    // Said in one line, with a way to try again on his press. By itself it was tried once more, and only when the
    // connection failed (ask); after that, never again without his press.
    st.remote = log ? { state: 'ok', log: log } : { state: 'failed', log: null };
    paintSection();
  }
  async function whatChanges() {
    await app.open('app', { update: 'changes' });
    if (st.remote.state !== 'ok') await fetchRemoteLog();
  }
  async function loadLocal() {
    if (st.local.state !== 'idle') return;
    st.local = { state: 'loading', log: null };
    let log = null;
    try { log = parseChangelog(await readText(WS() + '/CHANGELOG.md')); } catch (e) { log = null; }
    try { const page = JSON.parse(await readText(WS() + '/my/page.json')); st.ipad = !!page && typeof page === 'object' && Object.prototype.hasOwnProperty.call(page, 'ipad'); } catch (e) { st.ipad = false; }
    if (st.src === undefined) st.src = await source();
    st.local = { state: 'ok', log: log };
    paintSection();
  }

  // ---------- the section «Ενημερώσεις» of the screen «Η εφαρμογή» ----------
  function statusBox() {
    const box = h('div', 'upd-panel', null, null, 'upd-status');
    box.setAttribute('role', 'status');
    const r = st.result, kids = [];
    let code = 'none';
    if (st.check === 'running') { code = 'checking'; kids.push(h('p', 'note', T.checking)); }
    else if (!r) code = 'none';
    else if (r.kind === 'same') { code = 'newest'; kids.push(h('p', '', T.newest)); }
    else if (offer() && r.version === st.bad) {
      code = 'bad';
      const row = h('div', 'row', null, [r.kind === 'newer' ? button(B.retry, () => begin(r.version)) : null]);
      kids.push(h('p', '', T.bad(r.version)), row, sentence());
    } else if (r.kind === 'newer') {
      code = 'newer';
      kids.push(h('p', '', T.newer(r.version)), h('div', 'row', null, [button(B.what, whatChanges), button(B.update, () => begin(r.version), true), button(B.later, later)]));
    } else if (r.kind === 'newer-shell') {
      code = 'newer-shell';
      kids.push(h('p', '', T.newerShell(r.version)), h('div', 'row', null, [button(B.what, whatChanges), button(B.copy, copyPhrase), button(B.later, later)]));
    } else { code = r.kind; kids.push(h('p', '', T[r.kind]), sentence()); }
    box.dataset.upd = code;
    for (const k of kids) box.append(k);
    if (!kids.length) box.hidden = true;
    return box;
  }
  function changesPanel(o) {
    const box = h('div', 'upd-panel', null, [h('h3', 'upd-head', T.fromTo(mine(), o.version))], 'upd-changes');
    box.dataset.upd = 'changes';
    if (st.remote.state === 'ok') box.append(versionsBox(st.remote.log, mine(), null));
    else if (st.remote.state === 'failed') box.append(h('div', 'row', null, [h('p', '', T.listFailed), button(B.again, fetchRemoteLog)]));
    else box.append(h('p', 'note', T.listLoading));
    box.append(h('p', '', T.keepsMine));
    if (o.kind === 'newer') box.append(h('div', 'row', null, [button(B.update, () => begin(o.version), true), button(B.later, later)]));
    else box.append(h('p', '', T.newerShell(o.version)), h('div', 'row', null, [button(B.copy, copyPhrase), button(B.later, later)]));
    return box;
  }
  function donePanel(args) {
    const box = h('div', 'upd-panel', null, [h('h3', 'upd-head', T.updated(mine()))], 'upd-changes');
    box.dataset.upd = 'done';
    if (st.local.state !== 'ok') { box.append(h('p', 'note', '…')); return box; }
    box.append(versionsBox(st.local.log, isVersion(args.from) ? args.from : null, mine()));
    box.append(h('p', '', T.newChat));
    if (st.ipad) box.append(h('p', '', T.ipad));
    box.append(h('div', 'row', null, [button(B.ok, () => app.close(), true)]));
    // «seen» is written when the list is drawn: it is shown once.
    if (!args.written) { args.written = true; change(u => { u.seen = mine(); }); }
    return box;
  }
  function paintSection() {
    const s = st.sec;
    if (!s || !s.root) return;
    const root = s.root, a = s.args || {}, o = offer();
    root.textContent = '';
    root.append(h('h2', 'sec', 'Ενημερώσεις'), h('p', '', T.have(mine()), null, 'upd-have'));
    if (a.update === 'done') root.append(donePanel(a));
    else if (a.update === 'changes' && o) root.append(changesPanel(o));
    else root.append(statusBox());
    // The setting.
    const box = h('input', '', null, null, 'upd-check');
    box.type = 'checkbox'; box.checked = st.checkOn;
    box.addEventListener('change', () => {
      const want = box.checked;
      change(u => { u.check = want; }).then(ok => { st.settingsNote = !ok; if (ok) st.checkOn = want; paintSection(); });
    });
    root.append(h('label', 'upd-check', null, [box, h('span', '', T.setting)]));
    if (st.settingsNote) root.append(h('p', 'note', T.settings, null, 'upd-settings-note'));
    // The history, from the folder's own CHANGELOG.md.
    const fold = h('details', 'fold', null, [h('summary', '', T.history)], 'upd-history');
    fold.open = st.histOpen;
    fold.addEventListener('toggle', () => { st.histOpen = fold.open; });
    if (st.local.state === 'ok') fold.append(versionsBox(st.local.log, null, null));
    root.append(fold);
    if (st.src) root.append(h('p', 'note', T.source + st.src.src, null, 'upd-source'));
  }
  app.slots.add('app.sections', {
    id: 'update', order: 10,
    when: () => inFolder(),
    draw(ctx) {
      const root = h('section', 'upd', null, null, 'upd'), args = (ctx && ctx.args) || null;
      st.sec = { root: root, args: args };
      paintSection();
      loadLocal();
      settings().then(s => { if (st.sec && st.sec.root === root && s.check !== st.checkOn) { st.checkOn = s.check !== false; paintSection(); } });
      // Opened by his press on «Έλεγχος για ενημερώσεις» (no «update» in the arguments): the check runs once for this
      // opening, also when the setting is off. A redraw of the same opening comes with the same arguments.
      if (!(args && args.update) && !(args && st.opened.has(args))) {
        if (args) st.opened.add(args);
        check(false);
      }
      if (args && args.update && root.scrollIntoView) setTimeout(() => { if (root.isConnected) root.scrollIntoView({ block: 'start' }); }, 0);
      return root;
    },
    leave() { if (st.sec && !st.sec.root.isConnected) st.sec = null; },
  });

  // ---------- «Ενημέρωση» (SPEC 4.5) ----------
  const STAMP = () => new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  // The journal is written whole into a file beside it and put in its place by a rename: never half a journal.
  async function writeJournal(j) {
    const file = DIR() + '/journal.json';
    await fs().writeFile(file + '.tmp', JSON.stringify(j) + '\n', 'utf8');
    await move(file + '.tmp', file);
  }
  async function readJournal() {
    try {
      const text = await readText(DIR() + '/journal.json'), j = JSON.parse(text.replace(/^\uFEFF/, ''));
      return j && j.format === 'study-update/1' && typeof j.state === 'string' ? Object.defineProperty(j, 'text', { value: text }) : null;
    } catch (e) { return null; }
  }
  const LIVE = ['swapping', 'swapped', 'restoring', 'stuck'];
  // A journal file that is there and cannot be read, over an old/ that holds something: an update stopped in the
  // middle and nothing says how far it went. old/ may be the only copy of what was moved aside, so nothing here
  // clears it away or begins over it; the chat's update repairs the folder (as the page says at a start: N5).
  async function unreadable() {
    if (await readJournal()) return false;
    if (!(await exists(DIR() + '/journal.json'))) return false;
    try { return (await fs().readdir(DIR() + '/old')).length > 0; } catch (e) { return false; }
  }
  // The time <ws>/.update has after something this app did directly inside it (made, renamed or trashed .update/app).
  async function touched() { try { st.touched = (await fs().stat(WS() + '/.update')).mtimeMs; } catch (e) { /* not there */ } }
  // «The chat is updating»: the update skill's staging lies in .update and the folder .update itself changed less
  // than ten minutes ago. (The unpacked files carry the archive's times; only the folder's own time says when the
  // skill worked. A change this app made itself is not the skill's.)
  async function chatUpdating() {
    const u = WS() + '/.update';
    if (!(await exists(u + '/ws.tgz')) && !(await exists(u + '/MANIFEST')) && !(await exists(u + '/OLD-MANIFEST'))) return false;
    let at = 0;
    try { at = (await fs().stat(u)).mtimeMs; } catch (e) { return false; }
    if (st.touched && at <= st.touched) return false;
    return Date.now() - at < 10 * 60 * 1000;
  }
  // Why the update may not begin now: null, or what the screen says. Nothing is touched here, except that a swap
  // which stopped in the middle is put back first (by the page's own rule).
  async function refusal(job, again) {
    const ws = WS(), phrase = busyNow();
    if (phrase && phrase !== T.mine) return { code: 'busy', line: T.busy(phrase, B.update) };
    if (await exists(ws + '/.git')) return { code: 'impossible', line: T.impossible, sentence: true, tech: '.git' };
    // A journal that is not finished comes before the look at VERSION: a swap that stopped in the middle is put back first.
    let j = await readJournal();
    if (!j && await unreadable()) return { code: 'half', line: T.half, sentence: true, tech: '.update/app/journal.json' };
    if (j && j.state === 'swapped' && j.to !== mine()) { if (isVersion(j.to)) st.changed = j.to; return { code: 'changed', line: T.changed(isVersion(j.to) ? j.to : '?') }; }
    if (j && (j.state === 'swapping' || j.state === 'restoring')) {
      if (again) return { code: 'other-window', line: T.otherWindow };
      for (let i = 0; i < 5; i += 1) {
        await sleep(1000);
        const n = await readJournal();
        if (!n || n.text !== j.text) return { code: 'other-window', line: T.otherWindow };
      }
      j = Object.assign(j, { state: 'stuck' });          // nobody is writing it: it stopped in the middle
    }
    if (j && j.state === 'stuck') {
      if (!(await shell().restore())) return { code: 'stuck', line: T.stuck, again: true };
      await markTold();
    }
    let v = '';
    try { v = firstLine(await readText(ws + '/VERSION')); } catch (e) { v = ''; }
    if (v !== mine()) { if (isVersion(v)) st.changed = v; return { code: 'changed', line: T.changed(isVersion(v) ? v : '?') }; }
    if (await chatUpdating()) return { code: 'chat', line: T.chat };
    return null;
  }
  async function markTold() {
    try { const j = await readJournal(); if (j && j.state === 'rolled-back') await writeJournal(Object.assign({}, j, { state: 'told' })); } catch (e) { /* the next opening says it once */ }
  }
  // .update/app as an earlier update or check left it goes to the Trash under a name that says what it is; on a disk
  // without a Trash it is set aside as .update/app-old-<n>. Nothing is deleted. Throws when neither can be done.
  async function setAside(name) {
    const u = WS() + '/.update', a = u + '/app';
    if (!(await exists(a))) return;
    const j = await readJournal();
    if (j && LIVE.includes(j.state) && !(j.state === 'swapped' && j.to === mine())) throw new Error('EBUSY: an update is not finished (' + j.state + ')');
    if (!j && await unreadable()) throw new Error('EBUSY: an update is not finished (its journal cannot be read)');
    let named = u + '/' + name, at = a;
    for (let n = 2; await exists(named); n += 1) named = u + '/' + name + ' ' + n;
    try { await fs().rename(a, named); at = named; } catch (e) { at = a; }
    try { await desktop().shell.trashItem(at); await touched(); return; } catch (e) { /* no Trash on this disk */ }
    for (let n = 1; ; n += 1) {
      const to = u + '/app-old-' + n;
      if (await exists(to)) continue;
      await fs().rename(at, to);
      await touched();
      return;
    }
  }
  const OLD_FILES = 'Παλιά αρχεία ενημέρωσης';
  const stopIf = job => { if (job.cancel) throw { stop: true }; };
  // The wait between two tries of the download. «Διακοπή» ends it at once (stop() calls job.wake).
  const pause = (job, ms) => new Promise(done => {
    const end = () => { clearTimeout(timer); if (job.wake === end) job.wake = null; done(); };
    const timer = setTimeout(end, ms);
    job.wake = end;
  });
  const fail = (code, what, tech) => { throw { end: { code: 'check', why: code, line: T.notPassed(what), sentence: true, tech: tech || code } }; };

  // Step 1: download and unpack. Changes nothing outside .update/app.
  async function download(job, src, prog) {
    const dir = DIR();
    try {
      await setAside(OLD_FILES);
      await fs().mkdir(dir + '/new', { recursive: true });
      await fs().mkdir(dir + '/old', { recursive: true });
      await touched();
    } catch (e) { throw { end: { code: 'refuses', line: T.refuses, sentence: true, tech: said(e) } }; }
    stopIf(job);
    // Up to three tries, each from a clean ws.tgz. Only a try that failed because of the connection (flaky), or that
    // brought an empty file, is followed by another; «Διακοπή» ends the program or the wait at once.
    let got = null, size = 0, n = 1, again = false;
    for (;; n += 1) {
      got = await run(prog.curl, curlArgs(10, 300, ['-o', 'ws.tgz', src.src + '/archive/refs/heads/main.tar.gz']), dir, 300, job);
      stopIf(job);
      if (!got.started) throw { end: { code: 'impossible', line: T.impossible, sentence: true, tech: got.err } };
      try { size = (await fs().stat(dir + '/ws.tgz')).size; } catch (e) { size = 0; }
      if (got.code === 0 && size) break;
      again = flaky(got) || got.code === 0;
      if (!again || n >= TRIES) break;
      // What the try left is moved aside (nothing is deleted): the next one starts from nothing.
      try { if ((await kindOf(dir + '/ws.tgz')) !== null) await move(dir + '/ws.tgz', dir + '/ws-' + n + '.part'); }
      catch (e) { throw { end: { code: 'refuses', line: T.refuses, sentence: true, tech: said(e) } }; }
      job.attempt = n + 1; paintRun();
      await pause(job, waitOf(WAITS.download[n - 1], n === 1 ? 2000 : 5000));
      stopIf(job);
    }
    if (job.attempt) { job.attempt = 0; paintRun(); }
    if (got.code !== 0 || !size) {
      if (curlKind(got) === 'untrusted') throw { end: { code: 'untrusted', line: T.untrusted, sentence: true, tech: 'curl ' + got.code } };
      // Two ways on: «Δοκίμασε ξανά» (retry), and under it the sentence for the chat.
      throw { end: { code: 'download', line: again ? T.notDown : T.notWhole, retry: true, sentence: true, tech: 'curl ' + (got.late ? 'late' : got.code) + (n > 1 ? ', ' + n + ' tries' : '') } };
    }
    const un = await run(prog.tar, ['-xzf', 'ws.tgz', '-C', 'new', '--strip-components=1'], dir, 120, job);
    stopIf(job);
    if (!un.started || un.code !== 0) throw { end: { code: 'download', line: T.notWhole, retry: true, sentence: true, tech: 'tar ' + (un.started ? (un.late ? 'late' : un.code) : 'did not start') + said1(un.err) } };
  }

  // Step 2: is what came whole, and may it be put in? Reads only .update/app/new (and the listing of the archive, and
  // the folder's own MANIFEST and what lies at its paths). Gives the plan of the swap, or throws what the screen says.
  async function verify(job, prog) {
    const ws = WS(), dir = DIR(), N = dir + '/new', A = N + '/tools/app';
    const text = async p => { try { return await readText(p); } catch (e) { return null; } };
    // 1. The version: a version, newer than the folder's, and the one the notice named.
    const nv = firstLine(await text(N + '/VERSION'));
    if (!isVersion(nv)) fail('version', WHY.version, 'VERSION');
    const cur = firstLine(await text(ws + '/VERSION'));
    if (cur !== mine()) { if (isVersion(cur)) st.changed = cur; throw { end: { code: 'changed', line: T.changed(isVersion(cur) ? cur : '?') } }; }
    if (cmp(nv, cur) <= 0) fail('older', WHY.older, 'VERSION ' + nv);
    let needs = null, manifest = null;
    try { manifest = JSON.parse(String(await readText(A + '/app.json')).replace(/^\uFEFF/, '')); needs = manifest && typeof manifest.shell === 'number' ? manifest.shell : null; } catch (e) { manifest = null; }
    if (nv !== job.version) {
      // «main» moved on since the check: nothing changes, and the notice is shown again for the version found.
      st.result = { kind: needs !== null && needs > shell().protocol ? 'newer-shell' : 'newer', version: nv, shellKnown: needs !== null };
      st.later = false; st.remote = { state: 'idle', log: null };
      throw { end: { code: 'moved', why: 'moved', line: T.notPassed(WHY.moved(nv)), tech: 'VERSION ' + nv } };
    }
    // 2. MANIFEST.
    const mtext = await text(N + '/MANIFEST');
    if (mtext === null) fail('manifest', WHY.list, 'MANIFEST');
    const fresh = readManifest(mtext);
    const badLine = fresh.find(p => !okPath(p));
    if (badLine !== undefined) fail('manifest-path', WHY.listLine, 'MANIFEST: ' + badLine.slice(0, 60).replace(/[^\x20-\x7e]/g, '?'));
    const twice = clash(fresh);
    if (twice) fail('manifest-clash', WHY.listLine, 'MANIFEST: ' + twice.join(' + '));
    const lacks = MUST.find(p => !fresh.includes(p));
    if (lacks) fail('manifest-must', WHY.list, 'MANIFEST: no ' + lacks);
    for (const p of fresh) { const k = await kindOf(place('new', p)); if (k !== 'file' && k !== 'dir') fail(k === null ? 'manifest-gone' : 'link', k === null ? WHY.listGone : WHY.link, p); }
    stopIf(job);
    // 3. What makes a study folder, and the way to repair one through the chat: each is in the download, and the
    // list brings it. (A path the old list had and the new one lacks is moved aside: a list without .claude/skills
    // would take every skill away, the one that repairs included.)
    for (const p of BASICS) {
      if (!fresh.some(m => p === m || p.startsWith(m + '/'))) fail('manifest-must', WHY.list, 'MANIFEST: no ' + p);
      if ((await kindOf(N + '/' + p)) !== 'file') fail('basics', WHY.basics, p);
    }
    // 4. app.json.
    if (!manifest || manifest.format !== 'study-app/1' || manifest.version !== nv || !Array.isArray(manifest.files) || (manifest.libs !== undefined && !Array.isArray(manifest.libs))) fail('app-json', WHY.appList, 'tools/app/app.json');
    // 5. A version that needs a newer page is the chat's to bring.
    if (typeof manifest.shell !== 'number' || manifest.shell > shell().protocol) {
      st.result = { kind: 'newer-shell', version: nv, shellKnown: true };
      throw { end: { code: 'shell', line: T.newerShell(nv), copy: true, tech: 'shell ' + manifest.shell } };
    }
    // 6. Every file of the app, with exactly its size and its hash; the page itself, under 60 KB.
    const texts = new Map();
    const same = async (rel, want, keep) => {
      if (!okInside(rel) || !want || typeof want.bytes !== 'number' || typeof want.sha256 !== 'string') fail('app-json', WHY.appList, 'tools/app/app.json: ' + String(rel).slice(0, 60).replace(/[^\x20-\x7e]/g, '?'));
      if ((await kindOf(A + '/' + rel)) !== 'file') fail('app-gone', WHY.appGone, 'tools/app/' + rel);
      let bytes = null;
      try { bytes = await fs().readFile(A + '/' + rel); } catch (e) { fail('app-gone', WHY.appGone, 'tools/app/' + rel + ': ' + codeOf(e)); }
      if (!(bytes instanceof Uint8Array)) bytes = new Uint8Array(bytes);
      if (bytes.length !== want.bytes) fail('size', WHY.appOther, 'tools/app/' + rel + ': ' + bytes.length + ' bytes, not ' + want.bytes);
      if ((await sha256(bytes)) !== want.sha256.toLowerCase()) fail('hash', WHY.appOther, 'tools/app/' + rel + ': sha256');
      if (keep) texts.set(rel, new TextDecoder('utf-8').decode(bytes));
    };
    for (const f of manifest.files) { if (!f || typeof f !== 'object') fail('app-json', WHY.appList, 'tools/app/app.json'); await same(f.path, f, f.as === 'app' || f.as === 'script'); stopIf(job); }
    for (const l of (manifest.libs || [])) {
      // A library says where it is; its size and hash are checked when app.json carries them.
      if (!l || !okInside(l.local)) fail('app-json', WHY.appList, 'tools/app/app.json: libs');
      if (typeof l.bytes === 'number' || typeof l.sha256 === 'string') await same(l.local, l, false);
      else if ((await kindOf(A + '/' + l.local)) !== 'file') fail('app-gone', WHY.appGone, 'tools/app/' + l.local);
    }
    await same('index.html', manifest.page, false);
    if (manifest.page.bytes >= 60000) fail('page-size', WHY.appOther, 'tools/app/index.html: ' + manifest.page.bytes + ' bytes');
    stopIf(job);
    // 7. Every script parses (built, never called). Where this window refuses new Function the check is skipped and recorded.
    const parses = (name, source) => {
      try { new Function(source); return true; }
      catch (e) { if (e instanceof EvalError) { if (!st.skipped.includes('parse')) st.skipped.push('parse'); return null; } return false; }
    };
    const unitOf = reader => manifest.files.filter(f => f.as === 'app' && (reader ? !!f.reader : f.reader !== 'only'));
    const joined = list => list.map(f => texts.get(f.path).replace(/\n?$/, '\n')).join('');
    let can = true;
    for (const reader of [false, true]) {
      if (!can) break;
      const list = unitOf(reader), ok = parses('unit', joined(list));
      if (ok === null) { can = false; break; }
      if (ok === false) { const one = list.find(f => parses(f.path, texts.get(f.path)) === false); fail('parse', WHY.code, 'tools/app/' + (one ? one.path : 'the files of the app together')); }
    }
    for (const f of manifest.files.filter(x => x.as === 'script')) {
      if (!can) break;
      const ok = parses(f.path, texts.get(f.path));
      if (ok === null) { can = false; break; }
      if (ok === false) fail('parse', WHY.code, 'tools/app/' + f.path);
    }
    stopIf(job);
    // 8. No link in the archive: of each line of the listing only the first letter is read.
    const ls = await run(prog.tar, ['-tvzf', 'ws.tgz'], dir, 60, job);
    stopIf(job);
    if (!ls.started || ls.code !== 0) throw { end: { code: 'download', line: T.notWhole, sentence: true, tech: 'tar -t ' + (ls.started ? ls.code : 'did not start') } };
    const entries = ls.out.split(/\r?\n/).filter(s => s.trim());
    if (!entries.length) throw { end: { code: 'download', line: T.notWhole, sentence: true, tech: 'tar -t: nothing' } };
    if (entries.some(s => 'lhbcps'.includes(s.charAt(0)))) fail('link', WHY.link, 'archive');
    // And the unpacked paths themselves are walked: a link, or anything that is neither file nor folder, stops it.
    const walk = async (abs, rel, depth) => {
      if (depth > 12) fail('link', WHY.link, rel);
      for (const e of await fs().readdir(abs)) {
        if (e.isSymbolicLink || (!e.isFile && !e.isDirectory)) fail('link', WHY.link, rel + '/' + String(e.name).replace(/[^\x20-\x7e]/g, '?'));
        if (e.isDirectory) await walk(abs + '/' + e.name, rel + '/' + e.name, depth + 1);
      }
    };
    for (const p of fresh) if ((await kindOf(place('new', p))) === 'dir') await walk(place('new', p), p, 0);
    stopIf(job);
    // 9. The folder's own MANIFEST, by the same rule; and what lies at every path that will be moved.
    const otext = await text(ws + '/MANIFEST');
    if (otext === null) fail('own-manifest-gone', WHY.ownGone, 'MANIFEST');
    const old = readManifest(otext);
    const ownBad = old.find(p => !okPath(p));
    if (ownBad !== undefined) fail('own-manifest', WHY.own, 'MANIFEST: ' + ownBad.slice(0, 60).replace(/[^\x20-\x7e]/g, '?'));
    const ownTwice = clash(old);
    if (ownTwice) fail('own-manifest', WHY.own, 'MANIFEST: ' + ownTwice.join(' + '));
    // Two clean lists that overlap each other: the new version groups the workspace's paths another way. Nothing is
    // wrong with his folder; a swap path by path cannot do it, the chat's update can.
    const all = fresh.concat(old.filter(p => !fresh.includes(p)));
    const both = clash(all);
    if (both) fail('manifest-regroup', WHY.regroup, 'MANIFEST: ' + both.join(' + '));
    const had = [];
    for (const p of all) {
      // Every folder above a path must be a real folder of his: a rename goes through a link in the middle of a path,
      // into a folder that is not the workspace's (.claude linked to a shared folder, or to one under my/).
      const seg = p.split('/');
      for (let i = 1; i < seg.length; i += 1) {
        const above = seg.slice(0, i).join('/'), ka = await kindOf(place('ws', above));
        if (ka !== null && ka !== 'dir') fail('own-kind', WHY.ownKind, above);
      }
      const k = await kindOf(place('ws', p));
      if (k === null) continue;
      if (k !== 'file' && k !== 'dir') fail('own-kind', WHY.ownKind, p);
      had.push(p);
    }
    const paths = swapOrder(fresh, old);
    if (paths[paths.length - 1] !== 'VERSION' || paths.some(p => !okPath(p)) || new Set(paths).size !== paths.length) fail('manifest', WHY.list, 'order');
    return { from: cur, to: nv, paths: paths, had: paths.filter(p => had.includes(p)), fresh: new Set(fresh) };
  }

  // Step 3: the swap. Renames only; the journal first, and again before each path. A failure is put back at once.
  async function swap(job, plan) {
    const j = { format: 'study-update/1', state: 'swapping', from: plan.from, to: plan.to, at: STAMP(), beat: 0, by: null, keep: KEEP, failed: FAILED, paths: plan.paths, had: plan.had };
    try { await writeJournal(j); } catch (e) { throw { end: { code: 'refuses', line: T.refuses, sentence: true, tech: said(e) } }; }
    st.swapping = true;
    try {
      for (const p of plan.paths) {
        j.beat += 1; j.at = STAMP();
        await writeJournal(j);
        const here = place('ws', p), aside = place('old', p);
        await fs().mkdir(parent(aside), { recursive: true });
        await fs().mkdir(parent(here), { recursive: true });
        if (plan.had.includes(p)) await move(here, aside);
        else if ((await kindOf(here)) !== null) throw new Error('EEXIST: ' + p + ' appeared while the update was working');
        if (plan.fresh.has(p)) await move(place('new', p), here);
      }
      j.state = 'swapped'; j.at = STAMP();
      await writeJournal(j);
    } catch (e) {
      // Everything back as it was, by the page's own rule (the journal says what was moved).
      let ok = false;
      try { ok = (await shell().restore()) === true; } catch (e2) { ok = false; }
      st.swapping = false;
      if (!ok) throw { end: { code: 'stuck', line: T.stuck, again: true, tech: said(e) } };
      await markTold();
      throw { end: { code: 'put-back', line: T.putBack(plan.from, /^(ENOSPC|EDQUOT)$/.test(codeOf(e))), sentence: true, tech: said(e) } };
    }
  }

  function finish(job, end) {
    job.running = false; job.end = end; job.child = null;
    paintRun(); notice(); paintSection();
  }
  async function work(job) {
    try {
      const no = await refusal(job, false);
      if (no) return finish(job, no);
      stopIf(job);
      const src = await source(), prog = await programs();
      st.src = src;
      if (!src || !prog) return finish(job, { code: 'impossible', line: T.impossible, sentence: true, tech: src ? 'platform' : 'SOURCE' });
      job.step = 1; paintRun();
      await download(job, src, prog);
      job.step = 2; paintRun();
      const plan = await verify(job, prog);
      // A last look before anything is changed: what held when he pressed must still hold.
      const now = await refusal(job, true);
      if (now) return finish(job, now);
      stopIf(job);
      job.step = 3; paintRun();
      await swap(job, plan);
      job.step = 4; paintRun();
      try { if (typeof savePlace === 'function') savePlace(); } catch (e) { /* the place he was at is a comfort, not a need */ }
      const how = await shell().restart(T.restartWhy);
      job.running = false; job.manual = how;         // the page could not load itself afresh: its own screen says so
    } catch (e) {
      if (e && e.stop) return finish(job, { code: 'stopped', line: T.stopped });
      if (e && e.end) return finish(job, e.end);
      if (job.step >= 3) return finish(job, { code: 'stuck', line: T.stuck, again: true, tech: said(e) });
      finish(job, { code: 'refuses', line: T.refuses, sentence: true, tech: said(e) });
    }
  }
  async function begin(version) {
    if (!inFolder() || !isVersion(version)) return;
    if (st.job && st.job.running) return app.open('update', st.job.args);
    // What is running may live on the screen that is up (a module that waits for Claude, a film being read): this
    // update's own screen would take its place and end it. So it is asked before the screen opens, and said where he
    // is, in the notice: nothing is touched, not even his place (SPEC 4.5).
    const phrase = busyNow();
    if (phrase && phrase !== T.mine) { st.held = { version: version, line: T.busy(phrase, B.update) }; return notice(); }
    st.held = null;
    const job = st.job = { version: version, running: true, step: 0, cancel: false, child: null, end: null, args: {} };
    notice();
    try { await app.open('update', job.args); } catch (e) { st.job = null; notice(); throw e; }      // without its screen nothing is begun
    paintRun();
    await work(job);
  }
  function stop() {
    const job = st.job;
    if (!job || !job.running || job.step > 2) return;
    job.cancel = true;
    try { if (job.child) Promise.resolve(job.child.kill()).catch(() => {}); } catch (e) { /* ended already */ }
    if (job.wake) job.wake();
    paintRun();
  }
  // «Δοκίμασε ξανά» after a download that did not come: the same update from its beginning, on the screen that is up.
  async function downloadAgain() {
    const old = st.job;
    if (!old || old.running || !old.end || !old.end.retry || !isVersion(old.version)) return;
    const job = st.job = { version: old.version, running: true, step: 0, cancel: false, child: null, end: null, args: old.args };
    notice(); paintRun();
    await work(job);
  }
  // «Δοκίμασε ξανά» after a put-back that failed: the page's rule once more.
  async function putBackAgain() {
    const job = st.job;
    if (!job || job.running) return;
    job.running = true; job.end = null; job.step = 3; paintRun();
    let ok = false;
    try { ok = (await shell().restore()) === true; } catch (e) { ok = false; }
    st.swapping = false;
    if (ok) await markTold();
    finish(job, ok ? { code: 'put-back', line: T.putBack(mine()), sentence: true } : { code: 'stuck', line: T.stuck, again: true });
  }

  function paintRun() {
    const view = st.runView, job = st.job;
    if (!view) return;
    view.textContent = '';
    view.append(h('h1', '', T.title));
    if (!job) { view.append(h('p', 'empty', T.newest)); return; }
    if (RELOAD_ASKS_AGAIN && job.running && job.step < 3) view.append(h('p', 'note', T.asksAgain));
    if (job.step === 0 && job.running) view.append(h('p', 'note', T.before, null, 'upd-before'));
    if (job.step > 0) {
      const list = h('ol', 'upd-steps', null, null, 'upd-steps');
      list.setAttribute('role', 'status');
      T.steps(job.version).forEach((label, i) => {
        const li = h('li', i + 1 < job.step ? 'upd-done' : i + 1 === job.step ? 'upd-now' : '', label);
        if (i + 1 === job.step && job.running) li.setAttribute('aria-current', 'step');
        list.append(li);
      });
      view.append(list);
    }
    if (job.running && job.step === 1 && job.attempt > 1) {
      const again = h('p', 'note', T.tryAgain(job.attempt, TRIES), null, 'upd-try');
      again.setAttribute('role', 'status');
      view.append(again);
    }
    if (job.running && job.step <= 2) {
      const b = button(B.stop, stop);
      b.disabled = job.cancel;
      view.append(h('div', 'row', null, [b]));
    }
    if (job.end) {
      const e = job.end, box = h('div', 'upd-panel', null, [h('p', '', e.line)], 'upd-end');
      box.dataset.upd = e.code;
      if (e.why) box.dataset.why = e.why;
      if (e.retry) box.append(h('div', 'row', null, [button(B.again, downloadAgain, true)]));
      if (e.sentence) box.append(sentence());
      const row = h('div', 'row');
      if (e.again) { row.append(button(B.again, putBackAgain, true)); row.append(button(B.copy, copyPhrase)); }
      if (e.copy) row.append(button(B.copy, copyPhrase));
      row.append(button(B.ok, () => app.close(), !e.again && !e.retry));
      box.append(row);
      if (e.tech) box.append(h('p', 'note upd-tech', String(e.tech).slice(0, 300), null, 'upd-tech'));
      view.append(box);
    }
  }
  app.screens.add({
    id: 'update', dock: false, drops: false,
    crumb: () => 'Ενημέρωση',
    // While it works there is no way back in the bar: «Διακοπή» is the way out of steps 1 and 2, and step 3 has none.
    back: () => (st.job && st.job.running ? null : { label: '‹ Πίσω', go: () => app.close() }),
    draw(view) {
      const root = h('div', 'upd-run', null, null, 'upd-run');
      view.append(root);
      st.runView = root;
      paintRun();
      // Left for another place (the menu, a course) while it still downloads or checks: that is a «Διακοπή». The page
      // must not start afresh under a screen he went to read. (A redraw of this same screen is not a leaving.)
      return () => {
        if (st.runView === root) st.runView = null;
        setTimeout(() => { const c = current(); if (!(c && c.id === 'update')) stop(); }, 0);
      };
    },
  });
  app.busy.add(() => (st.swapping || (st.job && st.job.running && st.job.step >= 3) ? T.mine : null));

  // ---------- after a start ----------
  // «started»: a version that did not open here is remembered; and once after an update (also one made in the chat)
  // the list of what changed is shown.
  async function onStarted() {
    if (!inFolder()) return;
    const v = mine(), s = await settings();
    st.bad = s.bad; st.checkOn = s.check !== false;
    const undone = (shell().notes || []).find(n => n && n.kind === 'update-undone' && n.by === 'press' && isVersion(n.to));
    if (undone) { st.bad = undone.to; await change(u => { u.bad = undone.to; }); }
    else if (isVersion(st.bad) && isVersion(v) && cmp(v, st.bad) >= 0) { st.bad = null; await change(u => { u.bad = null; }); }     // it runs now: it opened
    if (!isVersion(v)) return;
    if (!isVersion(s.seen)) { await change(u => { u.seen = v; }); return; }                  // a first start: nothing to tell
    if (cmp(v, s.seen) > 0) await app.open('app', { update: 'done', from: s.seen });
    else if (s.seen !== v) await change(u => { u.seen = v; });
  }
  // «loaded» always comes after the page confirmed a pending update. Only then, and only when the journal says
  // «confirmed» (or «told», after a put-back), what the update left goes to the Trash. If the Trash refuses, it stays:
  // the next update deals with it.
  async function clearUp() {
    const j = await readJournal();
    if (!j || (j.state !== 'confirmed' && j.state !== 'told')) return;
    const dir = DIR();
    if (j.state === 'confirmed' && await exists(dir + '/old')) {
      const name = dir + '/Προηγούμενη έκδοση ' + (isVersion(j.from) ? j.from + ' ' : '') + 'του χώρου μελέτης';
      if (await exists(name)) return;
      await fs().rename(dir + '/old', name);
      await desktop().shell.trashItem(name);
    }
    const u = WS() + '/.update';
    let named = u + '/' + OLD_FILES;
    for (let n = 2; await exists(named); n += 1) named = u + '/' + OLD_FILES + ' ' + n;
    await fs().rename(dir, named);
    try { await desktop().shell.trashItem(named); } catch (e) { await fs().rename(named, dir).catch(() => {}); }
    await touched();
  }
  async function onLoaded() {
    if (st.loaded) return;
    st.loaded = true;
    if (!inFolder()) { st.opening = 'off'; return; }
    clearUp().catch(() => {});
    const s = await settings();
    st.bad = s.bad; st.checkOn = s.check !== false;
    if (s.check === false) { st.opening = 'off'; return; }
    st.opening = 'ran';
    check(true);                        // not awaited: it delays nothing
  }
  // The folder was read again («library»): is it still the version this code started as? No network, no timer.
  async function onLibrary() {
    if (!inFolder() || st.swapping || (st.job && st.job.running && st.job.step >= 3)) return;
    let v = '';
    try { v = firstLine(await readText(WS() + '/VERSION')); } catch (e) { return; }
    if (!isVersion(v) || !isVersion(mine())) return;
    const was = st.changed;
    st.changed = v === mine() ? null : v;
    if (st.changed !== was) notice();
  }
  const quietly = fn => () => { fn().catch(e => console.error('update', e)); };
  app.on('started', quietly(onStarted));
  app.on('loaded', quietly(onLoaded));
  app.on('library', quietly(onLibrary));

  // ---------- its own styles ----------
  app.styles([
    '.upd { display: flex; flex-direction: column; gap: 10px; margin: 0 0 26px; }',
    '.upd p, .upd-run p { margin: 0; }',
    '.upd > .sec { margin: 0; }',
    '.upd-panel { background: var(--panel); border: 1px solid var(--line); border-radius: var(--radius); padding: 14px 16px; display: flex; flex-direction: column; gap: 10px; }',
    '.upd-head { font-size: 17px; margin: 0; }',
    '.upd-say { display: flex; flex-direction: column; gap: 8px; }',
    '.upd-list { display: flex; flex-direction: column; gap: 10px; }',
    '.upd-version h4 { display: inline; font-size: 15px; margin: 0 4px 0 0; }',
    '.upd-version ul { margin: 4px 0 0; padding-left: 1.2em; }',
    '.upd-version li { margin: 3px 0; }',
    '.upd-plain { white-space: pre-wrap; }',
    '.upd-check { display: flex; gap: 8px; align-items: center; min-height: 38px; }',
    '.upd-run { display: flex; flex-direction: column; gap: 14px; }',
    '.upd-steps { margin: 0; padding-left: 1.4em; display: flex; flex-direction: column; gap: 6px; color: var(--ink-soft); }',
    '.upd-steps .upd-now { color: var(--ink); font-weight: 600; }',
    '.upd-steps .upd-done { color: var(--accent); }',
    '.upd-tech { overflow-wrap: anywhere; user-select: all; }',
  ].join('\n'));

  // For the tests, and for a person reading the console: the rules as functions, and what the updater holds now.
  // Nothing here changes anything, but for «waits»: how long is waited between two tries (ms), which a test makes short.
  window.StudyUpdate = Object.freeze({
    waits: WAITS,
    okPath: okPath, readSource: readSource, readManifest: readManifest, parseChangelog: parseChangelog, cmp: cmp, clash: clash, swapOrder: swapOrder, sha256Plain: sha256Plain, firstLine: firstLine,
    state: () => ({ loaded: st.loaded, opening: st.opening, check: st.check, result: st.result ? { kind: st.result.kind, version: st.result.version || null, said: st.result.said || null } : null, later: st.later, changed: st.changed, bad: st.bad,
      job: st.job ? { version: st.job.version, running: st.job.running, step: st.job.step, code: st.job.end ? st.job.end.code : null, why: st.job.end ? st.job.end.why || null : null } : null, skipped: st.skipped.slice() }),
  });
})();
