/* «Η μελέτη μου»: probe-more.js, the long list behind «Έλεγχος εφαρμογής» (1.3). The page reads this file from the
 * study folder, runs its text and calls window.StudyProbeMore: run(env), act(id, env), afterRestart(env, marker).
 * SAFETY. It writes, renames and removes only inside env.tmp, plus the marker ~/.med-study/probe-restart.json, its
 * own localStorage keys and (1.4.3) ONE folder of its own inside the study folder, .update/probe-unpack/, which the
 * unpacking check makes and removes; of the study folder it otherwise reads the app's own files only; its only network
 * use is three GitHub requests by curl and one download of the published archive (the same the updater fetches); it
 * never asks Claude. All file calls go through C.fs, commands through C.run: the guards are there. */
(function (root) {
'use strict';
const REPO = 'vagelisraftopoulos3-boop/med-study-workspace', RAW = 'https://raw.githubusercontent.com/' + REPO + '/main/', TGZ = 'https://codeload.github.com/' + REPO + '/tar.gz/refs/heads/main';
const LS = 'med-study-probe-', LS_LEFT = LS + 'left', LS_RESTART = LS + 'restart';
const ABC = 'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad';   // SHA-256 of "abc"
const GREEK = 'Καλημέρα, ιατρική: ά έ ή ί ό ύ ώ ϊ ΐ «» · ;\n', GDIR = 'Δοκιμή φάκελος', TRASHED = 'Δοκιμή της εφαρμογής μελέτης.txt';
// What the platform's typings (contract 0.2.112) promise for the parts 1.4 needs.
const KNOWN = { fs: 'readFile writeFile appendFile readdir stat lstat exists mkdir rm rmdir rename copyFile realpath', childProcess: 'exec spawn', shell: 'openPath trashItem', os: 'platform arch info homedir',
	window: 'setOptions getOptions place getBounds', permissions: 'state request manage', install: '', app: '', pty: '' };
const WRITES = { writeFile: [0], appendFile: [0], mkdir: [0], rm: [0], rmdir: [0], rename: [0, 1], copyFile: [1] };
let runs = 0;

const clock = () => (root.performance && root.performance.now) ? root.performance.now() : Date.now();
const since = t => Math.round(clock() - t);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const short = (s, n) => String(s === null || s === undefined ? '' : s).slice(0, n || 300);
const errText = e => String((e && e.message) || e);
const sec = ms => ms < 100 ? 'λιγότερο από 0,1 δευτ.' : ms > 90000 ? Math.round(ms / 60000) + ' λεπτά' : (Math.round(ms / 100) / 10).toFixed(1).replace('.', ',') + ' δευτ.';
const within = (p, ms) => new Promise((ok, bad) => {
	const t = setTimeout(() => bad(new Error('timeout after ' + ms + ' ms')), ms);
	Promise.resolve(p).then(v => { clearTimeout(t); ok(v); }, e => { clearTimeout(t); bad(e); });
});
// The typings: an error's code is at the start of its message, not a property.
function errOf(e) {
	const msg = errText(e), m = /^([A-Z][A-Z0-9_]{2,})\b/.exec(msg), o = { name: e && e.name, code: e && e.code, message: short(msg) };
	if (o.code === undefined && m) { o.code = m[1]; o.codeFrom = 'message'; }
	return o;
}
function describe(o) {
	if (!o || (typeof o !== 'object' && typeof o !== 'function')) return o === null ? 'null' : typeof o;
	const out = {};
	try { for (const k of Object.getOwnPropertyNames(o).slice(0, 80)) { try { out[k] = o[k] === null ? 'null' : typeof o[k]; } catch (e) { out[k] = 'throws'; } } } catch (e) { out['?'] = 'throws'; }
	return out;
}
const u8 = v => { try { return ArrayBuffer.isView(v) ? v : new Uint8Array(v); } catch (e) { return []; } };
const same = (a, b) => { if (!a || !b || a.length !== b.length) return false; for (let i = 0; i < a.length; i += 1) if (a[i] !== b[i]) return false; return true; };
const att = async p => { try { await p; return true; } catch (e) { return errOf(e); } };   // true, or what the refusal looked like
const each = async list => { const o = {}; for (const k of Object.keys(list)) o[k] = await att(Promise.resolve().then(list[k])); return o; };
const navType = () => { try { return root.performance.getEntriesByType('navigation')[0].type; } catch (e) { return null; } };
const lsGet = k => { try { return JSON.parse(root.localStorage.getItem(k)); } catch (e) { return null; } };
const lsSet = (k, v) => { try { root.localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { return false; } };
const lsDel = k => { try { root.localStorage.removeItem(k); } catch (e) { /* no storage */ } };

function context(env) {
	const T = Object.assign({ cmd: 10000, other: 5000, read: 20000, nap: 1100, wait: 3000 }, env.testLimits || {});   // testLimits: the self-test's only
	const D = env.desktop || {}, tmp = String(env.tmp || ''), home = String(env.home || ''), ws = String(env.ws || ''), join = env.join;
	const probe = String(join(tmp, 'x')), sep = probe.charAt(tmp.length), J = s => s ? join(tmp, ...s.split('/')) : tmp;   // J('a/b'): a path inside env.tmp
	const C = { env, T, D, tmp, home, ws, join, J, checks: [], hung: {}, pending: new Set(), slow: 0, id: Date.now().toString(36) + (runs += 1), gdir: J(GDIR), marker: join(home, '.med-study', 'probe-restart.json') };
	const under = (p, base) => base.length > 1 && p.indexOf(base + sep) === 0, bad = p => typeof p !== 'string' || p.indexOf('..') >= 0;
	// The unpacking check's own folder inside the study folder (1.4.3): the place where the updater unpacks, one name apart.
	C.wsUpd = ws ? String(join(ws, '.update')) : ''; C.wsProbe = ws ? String(join(ws, '.update', 'probe-unpack')) : '';
	C.wsOk = ws.length > 1 && !bad(ws) && C.wsProbe === ws + sep + '.update' + sep + 'probe-unpack';
	const mine = p => C.wsOk && (p === C.wsProbe || under(p, C.wsProbe));
	// env.tmp must be what the contract promises (in home, named probe-tmp, apart from the study folder), or nothing is written.
	C.tmpOk = (sep === '/' || sep === '\\') && probe === tmp + sep + 'x' && under(tmp, home) && tmp.indexOf('probe-tmp') > 0 && !bad(tmp) && tmp !== ws && !under(tmp, ws) && !under(ws, tmp);
	const refuse = (why, p) => { throw new Error('REFUSED by the probe (' + why + '): ' + short(p, 120)); };
	// THE write guard: every write, rename, remove, Trash and command folder.
	C.guardW = p => (bad(p) || !(p === C.marker || (C.tmpOk && under(p, tmp)) || (C.tmpOk && mine(p)))) ? refuse('outside its own folder', p) : p;
	// The read guard: its own folder, the app's files, a few named files. Never <ws>/my.
	const app = join(ws, 'tools', 'app'), looks = ['VERSION', 'MANIFEST', '.claude', '.git', 'SOURCE', '.update'].map(n => join(ws, n));
	C.guardR = p => (bad(p) || !(p === tmp || p === C.marker || under(p, tmp) || p === app || under(p, app) || looks.includes(p) || mine(p))) ? refuse('not its to read', p) : p;
	// A call unanswered for most of a check that timed out is skipped from then on: a hang costs a limit or two.
	C.call = (part, name, ...args) => {
		const key = part + '.' + name, o = D[part], f = o && o[name];
		if (typeof f !== 'function') return Promise.reject(new Error('not present: ' + key));
		if (C.hung[key]) return Promise.reject(new Error('skipped: ' + key + ' did not answer earlier'));
		const mark = { key, t: clock() }, done = () => { C.pending.delete(mark); };
		let p;
		C.pending.add(mark);
		try { p = Promise.resolve(f.apply(o, args)); } catch (e) { p = Promise.reject(e); }
		p.then(done, done);
		return p;
	};
	C.fs = async (name, ...args) => {
		const w = WRITES[name] || [];
		w.forEach(i => C.guardW(args[i]));
		if (!w.includes(0)) C.guardR(args[0]);
		return C.call('fs', name, ...args);
	};
	C.trash = async p => C.call('shell', 'trashItem', C.guardW(p));
	// One check: its own try/catch and time limit (5 s unless given). undefined when it failed; never throws.
	C.check = async (id, fn, ms) => {
		const t0 = clock(), rec = { id, ok: false, ms: 0 };
		C.checks.push(rec);
		ms = ms || T.other;
		try { const v = await within(Promise.resolve().then(fn), ms); rec.ok = true; rec.ms = since(t0); return v; }
		catch (e) {
			rec.ms = since(t0); rec.error = short(errText(e));
			if (/^timeout after/.test(rec.error)) C.pending.forEach(m => { if (clock() - m.t > ms / 2) C.hung[m.key] = true; });
		}
	};
	// One command: an argument list, a folder inside env.tmp, a time limit with a kill. Resolves [record, stdout].
	C.run = (id, prog, args, o) => new Promise(done => {
		const ms = (o && o.ms) || T.cmd, cwd = (o && o.cwd) || C.gdir, t0 = clock(), r = { program: prog, args, code: null, signal: null, ms: 0, stdout: '', stderr: '', chunks: 0, firstMs: null, lastMs: null, events: [] };
		let out = '', err = '', over = false, child = null, timer = null;
		const end = why => {
			if (over) return;
			over = true; clearTimeout(timer);
			Object.assign(r, { ms: since(t0), stdout: short(out), stderr: short(err) });
			if (why) r.error = short(why);
			C.checks.push({ id, ok: r.code === 0 && !why, ms: r.ms, error: why ? r.error : (r.code === 0 ? undefined : 'exit ' + r.code) });
			done([r, out, err]);
		};
		try {
			C.guardW(cwd);
			if (args.some(bad)) refuse('an argument with ".."', prog);
			if (!D.childProcess || typeof D.childProcess.spawn !== 'function') throw new Error('not present: childProcess.spawn');
			if (C.slow > 1) throw new Error('skipped: two commands did not end in time');
			child = D.childProcess.spawn(prog, args, { cwd });
			if (!C.spawned) C.spawned = { keys: describe(child), pid: Object.prototype.toString.call(child.pid) };
			child.stdout.on('data', d => { out += d; r.chunks += 1; r.lastMs = since(t0); if (r.firstMs === null) r.firstMs = r.lastMs; });
			child.stderr.on('data', d => { err += d; });
			child.on('error', e => end(errText(e)));
			child.on('exit', () => { r.events.push('exit'); });
			child.on('close', (code, signal) => { r.events.push('close'); r.code = code; r.signal = signal; end(); });
			Promise.resolve(child.pid).then(p => { if (p === null) end('the program did not start'); }, () => end('the program did not start'));
		} catch (e) { end(errText(e)); return; }
		timer = setTimeout(() => {
			C.slow += 1;
			try { Promise.resolve(child.kill()).catch(() => {}); } catch (e) { /* nothing to stop */ }
			end('timeout after ' + ms + ' ms');
		}, ms);
	});
	return C;
}

// 1. What the platform offers
async function gSurface(C, R) {
	const D = C.D, out = R.surface = { desktop: describe(C.env.desktop), parts: {}, claude: describe(C.env.claude), calls: {} }, gaps = out.gaps = [];
	for (const part of new Set(Object.keys(KNOWN).concat(typeof out.desktop === 'object' ? Object.keys(out.desktop) : []))) {
		let o; try { o = D[part]; } catch (e) { o = undefined; }
		const want = (KNOWN[part] || '').split(' ').filter(Boolean);
		out.parts[part] = o === undefined ? 'not present' : describe(o);
		if (!o) { if (want.length) gaps.push(part); continue; }
		want.forEach(n => { let t; try { t = typeof o[n]; } catch (e) { t = 'throws'; } if (t !== 'function') gaps.push(part + '.' + n + ' (' + t + ')'); });
		if (typeof o.limits === 'function') out.calls[part + '.limits'] = (await C.check('surface.' + part + '.limits', () => C.call(part, 'limits'))) || null;
	}
	// hostname and username are left out: other people read the file.
	for (const k of ['os.platform', 'os.arch', 'os.release', 'os.homedir', 'os.tmpdir', 'permissions.state', 'install.state']) {
		const v = await C.check('surface.' + k, () => C.call(...k.split('.')));
		out.calls[k] = v === undefined ? null : v;
	}
	R.say('surface', !gaps.length, 'Εργαλεία του υπολογιστή (αρχεία, εντολές, παράθυρο): ' + (gaps.length ? 'λείπουν ' + gaps.length + '.' : 'όλα εδώ.'));
}

// 2. Running code that came as text
async function gCode(C, R) {
	const d = root.document, out = R.code = { ways: {}, shared: {} }, tag = C.id, head = d.head || d.documentElement, ran = C.env.ran || {}, ways = out.ways;
	const first = d.querySelector('script[nonce]'), nonce = first ? (first.nonce || first.getAttribute('nonce') || '') : '';
	out.nonce = { aScriptHasOne: !!first, readable: !!nonce };
	const el = (name, text, withNonce) => { const s = d.createElement(name); if (withNonce) s.nonce = nonce; if (text !== null) s.textContent = text; return s; };
	const inline = withNonce => async text => { const s = el('script', text, withNonce); head.appendChild(s); s.remove(); };
	const blob = withNonce => text => new Promise((ok, no) => {
		const url = URL.createObjectURL(new Blob([text], { type: 'text/javascript' })), s = el('script', null, withNonce), fin = () => { URL.revokeObjectURL(url); s.remove(); };
		s.onload = () => { fin(); ok(); }; s.onerror = () => { fin(); no(new Error('the script element fired «error»')); };
		s.src = url; head.appendChild(s);
	});
	const how = { inline: inline(false), blob: blob(!!nonce), eval: async text => { (0, eval)(text); }, function: async text => { new Function(text)(); } };
	if (nonce) how.inlineNonce = inline(true); else ways.inlineNonce = null;
	for (const w of Object.keys(how)) {
		const flag = '__spm_' + w + '_' + tag;
		ways[w] = (await C.check('code.' + w, async () => { await how[w]('window.' + flag + ' = 1;'); return root[flag] === 1; })) === true;
	}
	ways.module = (await C.check('code.module', async () => {
		const url = URL.createObjectURL(new Blob(['export const v = 42;'], { type: 'text/javascript' }));
		try { return (await import(url)).v === 42; } finally { URL.revokeObjectURL(url); }
	})) === true;
	// Does the next script see the last one's top-level names? (Tagged per run: a const cannot be declared twice.)
	for (const w of ['inline', 'blob', 'eval']) {
		const go = ways[w] ? how[w] : (ways[w + 'Nonce'] ? how[w + 'Nonce'] : null), n = w + '_' + tag;
		out.shared[w] = !go ? null : (await C.check('code.shared.' + w, async () => {
			await go('const __spmC_' + n + ' = 41; function __spmF_' + n + '() { return 1; } var __spmV_' + n + ' = 1;');
			await go('window.__spmS_' + n + ' = [typeof __spmC_' + n + ', typeof __spmF_' + n + ', typeof __spmV_' + n + '];');
			const s = root['__spmS_' + n];
			if (!s) throw new Error('the second script did not run');
			return { const: s[0] === 'number', function: s[1] === 'function', var: s[2] === 'number' };
		})) || null;
	}
	ways.style = (await C.check('code.style', async () => {
		const cls = 'spm-' + tag, s = el('style', '.' + cls + ' { width: 37px !important; }', false), box = d.createElement('div');
		box.className = cls; box.style.position = 'absolute'; box.style.visibility = 'hidden';
		head.appendChild(s); (d.body || d.documentElement).appendChild(box);
		try { return root.getComputedStyle(box).width === '37px'; } finally { s.remove(); box.remove(); }
	})) === true;
	const ok = out.works = { inline: ways.inline || ways.inlineNonce || ran.inline === true, blob: ways.blob || ran.blob === true, eval: ways.eval, function: ways.function || ran.function === true, module: ways.module || ran.module === true };
	const n = Object.keys(ok).filter(k => ok[k]).length;
	R.say('code', n > 0, 'Φόρτωση κώδικα από τον φάκελο: ' + (n ? 'ναι, με ' + ['', 'έναν τρόπο', 'δύο τρόπους', 'τρεις τρόπους', 'τέσσερις τρόπους', 'πέντε τρόπους'][n] + '.' : 'όχι, με κανέναν τρόπο.'));
}

// 3. Hashing, and 4. localStorage
async function gCrypto(C, R) {
	const out = R.crypto = { match: false };
	await C.check('crypto.sha256', async () => {
		out.hex = Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256', new TextEncoder().encode('abc')))).map(b => b.toString(16).padStart(2, '0')).join('');
		out.match = out.hex === ABC;
	});
	R.say('crypto', out.match, 'Έλεγχος ότι ένα αρχείο κατέβηκε σωστά (αποτύπωμα SHA-256): ' + (out.match ? 'ναι.' : 'όχι.'));
}
async function gStorage(C, R) {
	const out = R.storage = { works: false, earlier: null }, now = Date.now();
	await C.check('storage', async () => {
		const ls = root.localStorage, e = out.earlier = lsGet(LS_LEFT);
		if (e && e.ms) out.earlierAgeMs = now - e.ms;
		ls.setItem(LS + 'test', 'α1'); const back = ls.getItem(LS + 'test'); ls.removeItem(LS + 'test');
		out.works = back === 'α1' && ls.getItem(LS + 'test') === null;
		// Left on purpose: the next run tells from it whether storage outlived a restart.
		out.left = { at: new Date(now).toISOString(), ms: now };
		ls.setItem(LS_LEFT, JSON.stringify(out.left));
	});
	R.say('storage', out.works, 'Μνήμη της εφαρμογής: ' + (!out.works ? 'δεν δουλεύει.' : out.earlierAgeMs !== undefined ? 'δουλεύει· βρέθηκε το σημάδι του προηγούμενου ελέγχου (πριν από ' + sec(out.earlierAgeMs) + ').'
		: 'δουλεύει· το αν κρατιέται ανάμεσα στα ανοίγματα θα φανεί στον επόμενο έλεγχο.'));
}

// 5. Files, all inside env.tmp
async function gFiles(C, R) {
	const out = R.files = {}, fs = C.fs, J = C.J;
	const wr = (p, t) => fs('writeFile', J(p), t === undefined ? 'x' : t, 'utf8'), rd = p => fs('readFile', J(p), 'utf8'), ex = p => fs('exists', J(p)), mk = p => fs('mkdir', J(p), { recursive: true });
	const ck = (id, fn, ms) => C.check('files.' + id, async () => { out[id] = await fn(); }, ms);
	const is = (p, want) => async () => { if ((await rd(p)) !== want) throw new Error('not the expected content'); };
	const gone = p => async () => { if (await ex(p)) throw new Error('still there'); };
	const st = async (p, how) => { const s = await fs(how || 'stat', J(p)), o = {}; for (const k of new Set(Object.keys(s || {}).concat('size mtimeMs ctimeMs birthtimeMs isFile isDirectory isSymbolicLink'.split(' ')))) o[k] = s[k] === undefined ? 'not present' : typeof s[k] === 'function' ? 'function' : s[k]; return o; };
	const mv = (a, b, look, want) => () => fs('rename', J(a), J(b)).then(gone(a)).then(is(look || b, want));
	const SIZE = 45455, ALL = 33 * SIZE, big = [], bytes = new Uint8Array(512).map((x, i) => i % 256);   // 33 × 45,455 bytes = 1.5 MB
	const body = n => { let s = '// file ' + n + '\n'; while (s.length < SIZE) s += 'const v' + s.length + ' = "' + n + '";\n'; return s.slice(0, SIZE); };

	await ck('write33', async () => {
		await mk('big'); const t0 = clock();
		for (let n = 0; n < 33; n += 1) { await wr('big/f' + n + '.js', body(n)); big.push('big/f' + n + '.js'); }
		return { ok: true, bytes: ALL, ms: since(t0) };
	}, C.T.read);
	await ck('read33seq', async () => { const t0 = clock(); let chars = 0; for (const p of big) chars += (await rd(p)).length; return { ok: chars === ALL, chars, ms: since(t0) }; }, C.T.read);
	await ck('read33par', async () => { const t0 = clock(), chars = (await Promise.all(big.map(rd))).join('').length; return { ok: chars === ALL, chars, ms: since(t0) }; }, C.T.read);
	await ck('text', async () => { const p = 'rt/κείμενο με κενό.txt'; await mk('rt'); await wr(p, GREEK); return { same: (await rd(p)) === GREEK }; });
	await ck('bytes', async () => {
		const p = J('rt/b.bin'); await mk('rt'); await fs('writeFile', p, bytes);
		const raw = await fs('readFile', p);
		return { returns: Object.prototype.toString.call(raw), same: same(u8(raw), bytes) };
	});
	await ck('stat', async () => { const file = await st('rt/b.bin'); return { sizeOk: file.size === 512, file, folder: await st('rt'), lstatPresent: typeof (C.D.fs || {}).lstat === 'function', lstatOfFile: await st('rt/b.bin', 'lstat').catch(errOf) }; });
	// Does a folder's time move when something inside changes? (Spec 4.5 reads the time of <ws>/.update.)
	await ck('dirTime', async () => {
		await mk('st/sub'); await wr('st/a.txt');
		const t0 = await st('st'); await sleep(C.T.nap); await wr('st/b.txt');
		const t1 = await st('st'); await sleep(C.T.nap); await wr('st/b.txt', 'again'); await wr('st/sub/c.txt');
		const t2 = await st('st');
		return { newFileInside: t1.mtimeMs !== t0.mtimeMs, rewriteOrDeeper: t2.mtimeMs !== t1.mtimeMs };
	}, C.T.other + 2 * C.T.nap);   // the two waits are not work
	if (C.env.platform === 'win32') out.links = 'skipped on Windows';
	else await ck('links', async () => {
		const made = []; await mk('ln/dir'); await wr('ln/file.txt');
		for (const [to, name] of [['file.txt', 'link-file'], ['dir', 'link-dir'], ['nothing', 'link-broken']]) made.push((await C.run('files.ln.' + name, 'ln', ['-s', to, name], { cwd: J('ln') }))[0].code);
		const list = await fs('readdir', J('ln')), pick = n => list.find(e => e && e.name === n) || null;
		return { ln: made, entries: { file: pick('link-file'), dir: pick('link-dir'), broken: pick('link-broken') }, lstat: await st('ln/link-file', 'lstat').catch(errOf), stat: await st('ln/link-file').catch(errOf) };
	}, C.T.cmd + C.T.other);
	await ck('readdir', async () => { const list = await fs('readdir', J('rt')); return { isArray: Array.isArray(list), count: list && list.length, entry: list && list[0] }; });
	await ck('rename', async () => {
		await mk('ren/dir/sub'); await mk('ren/x1'); await mk('ren/x2'); await wr('ren/a.txt', 'A'); await wr('ren/b.txt', 'B'); await wr('ren/dir/sub/two.txt', '2'); await wr('ren/x1/m.txt', 'M');
		return each({ file: mv('ren/a.txt', 'ren/a2.txt', 0, 'A'), folderWithFiles: mv('ren/dir', 'ren/dir2', 'ren/dir2/sub/two.txt', '2'), overExistingFile: mv('ren/a2.txt', 'ren/b.txt', 0, 'A'), acrossFolders: mv('ren/x1/m.txt', 'ren/x2/m.txt', 0, 'M') });
	});
	// The updater moves .claude/settings.json and .claude/skills aside and back, and works in a dot folder.
	await ck('renameDot', () => each({
		setUp: async () => { for (const p of ['dot/.claude/skills/one', 'dot/.upd', 'dot/aside', 'dot/fresh']) await mk(p); await wr('dot/.claude/settings.json', 'S'); await wr('dot/.claude/skills/one/SKILL.md', 'K'); await wr('dot/new.json', 'N'); await wr('dot/fresh/f.md', 'F'); },
		fileOutOfClaude: mv('dot/.claude/settings.json', 'dot/aside/settings.json', 0, 'S'), fileIntoClaude: mv('dot/new.json', 'dot/.claude/settings.json', 0, 'N'),
		folderOutOfClaude: mv('dot/.claude/skills', 'dot/aside/skills', 'dot/aside/skills/one/SKILL.md', 'K'), folderIntoClaude: mv('dot/fresh', 'dot/.claude/skills', 'dot/.claude/skills/f.md', 'F'),
		fileIntoDotFolder: mv('dot/aside/settings.json', 'dot/.upd/settings.json', 0, 'S'), folderIntoDotFolder: mv('dot/aside/skills', 'dot/.upd/skills', 'dot/.upd/skills/one/SKILL.md', 'K')
	}));
	await ck('copy', async () => { await mk('cp'); await wr('cp/a.txt', 'A'); return att(fs('copyFile', J('cp/a.txt'), J('cp/c.txt')).then(is('cp/c.txt', 'A'))); });
	await ck('mkdir', () => each({ nestedInOneCall: () => mk('mk/a/b/c').then(async () => { if (!(await ex('mk/a/b/c'))) throw new Error('not made'); }) }));
	await ck('rm', async () => {
		await mk('rmt/d/e'); await wr('rmt/f.txt'); await wr('rmt/d/e/g.txt');
		return each({ file: () => fs('rm', J('rmt/f.txt')).then(gone('rmt/f.txt')), folderNoOptions: () => fs('rm', J('rmt/d')).then(gone('rmt/d')), folderRecursive: () => fs('rm', J('rmt/d'), { recursive: true }).then(gone('rmt/d')) });
	});
	await ck('exists', async () => { const o = { missing: await ex('nothing-here'), file: await ex('rt/b.bin'), folder: await ex('rt') }; o.ok = o.missing === false && o.file === true && o.folder === true; return o; });
	await ck('errors', async () => ({ missingFile: await rd('nothing.txt').then(() => 'no error', errOf), folderWhereFile: await rd('rt').then(() => 'no error', errOf) }));

	const must = 'write33.ok read33seq.ok read33par.ok text.same bytes.same stat.sizeOk mkdir.nestedInOneCall exists.ok'.split(' ').concat(...['rename', 'renameDot'].map(g => Object.keys(out[g] || { all: 0 }).map(k => g + '.' + k)));
	out.failed = must.filter(k => k.split('.').reduce((a, n) => a && a[n], out) !== true);
	R.say('files', !out.failed.length, 'Αρχεία (γράψιμο, διάβασμα, μετακίνηση): ' + (out.failed.length ? out.failed.length + ' από τις ' + must.length + ' βασικές δοκιμές δεν πέτυχαν.' : 'ναι. Τα 33 αρχεία του κώδικα διαβάστηκαν σε ' + sec(out.read33seq.ms)));
}

// 6. The Trash, and where the study folder's disk is
async function gTrash(C, R) {
	const out = R.trash = { file: false, volume: null }, f = C.J(TRASHED);
	out.file = (await C.check('trash.file', async () => { await C.fs('writeFile', f, 'Δοκιμαστικό αρχείο από τον «Έλεγχο εφαρμογής». Μπορεί να σβηστεί.\n', 'utf8'); await C.trash(f); return !(await C.fs('exists', f)); })) === true;
	if (C.env.platform !== 'win32') {
		const v = out.volume = {};
		for (const k of ['ws', 'home']) { const cells = (await C.run('trash.df.' + k, 'df', ['-P', C[k]]))[1].trim().split('\n').pop().split(/\s+/); v[k] = cells.length > 5 ? cells[0] : null; }
		v.same = v.ws && v.home ? v.ws === v.home : null;
	}
	const same = out.volume ? out.volume.same : null;
	R.say('trash', out.file, 'Κάδος απορριμμάτων: ' + (out.file ? 'ναι, το δοκιμαστικό αρχείο πήγε στον κάδο.' : 'όχι.') + (same === null ? '' : ' Ο φάκελος μελέτης είναι ' + (same ? 'στον ίδιο δίσκο με' : 'σε άλλον δίσκο από') + ' τα άλλα αρχεία σου.'));
}

// 7. Commands, from a folder whose name has Greek letters and a space
async function gCommands(C, R) {
	const out = R.commands = { folder: GDIR }, win = C.env.platform === 'win32', G = s => C.join(C.gdir, ...s.split('/')), net = { ms: C.T.cmd + 1500 };   // curl stops itself at 10 s; wait for its exit code
	const cmd = async (id, prog, args, o) => { const got = await C.run('cmd.' + id, prog, args, o); out[id] = got[0]; return got; };
	const [pw, where] = win ? await cmd('pwd', 'cmd.exe', ['/c', 'cd']) : await cmd('pwd', '/bin/pwd', []);
	pw.greekFolderTaken = where.trim().normalize('NFC').endsWith(GDIR.normalize('NFC'));
	const curl = win ? 'curl.exe' : 'curl', tar = win ? 'tar.exe' : 'tar', have = out.have = {};
	for (const n of ['curl', 'tar']) { await cmd('where_' + n, win ? 'where' : 'which', [n]); have[n] = (await cmd(n + 'Version', win ? n + '.exe' : n, ['--version']))[0].code === 0; }
	// Does output arrive while the program runs? Two lines, a second apart.
	const [s] = win ? await cmd('stream', 'powershell.exe', ['-NoProfile', '-Command', 'Write-Output one; Start-Sleep -Seconds 1; Write-Output two']) : await cmd('stream', '/bin/sh', ['-c', 'echo one; sleep 1; echo two']);
	out.spawnStreams = s.code === 0 && s.chunks > 0 ? s.lastMs - s.firstMs > 500 : null;
	out.spawnReturns = C.spawned || null;
	out.exec = (await C.check('cmd.exec', async () => {
		const r = await C.call('childProcess', 'exec', 'echo probe', { cwd: C.guardW(C.gdir), timeout: 5000 });
		return { present: true, returns: describe(r), stdout: short(r && r.stdout, 60), code: r && r.code };
	}, C.T.cmd)) || { present: false };
	// The three requests to GitHub: the only use of the network.
	const [, v] = await cmd('remoteVersion', curl, ['-fsSL', '--max-time', '10', RAW + 'VERSION'], net);
	out.version = /^\d+\.\d+\.\d+$/.test(v.trim()) ? v.trim() : null;
	const [c, log] = await cmd('changelog', curl, ['-fsSL', '--max-time', '10', '-r', '0-1999', RAW + 'CHANGELOG.md'], net);
	c.bytes = new TextEncoder().encode(log).length;
	const [h, heads] = await cmd('archiveHead', curl, ['-sI', '--max-time', '10', TGZ], net), len = /^content-length:\s*(\d+)/im.exec(heads);
	h.status = (/^HTTP\/[^\r\n]*/m.exec(heads) || [''])[0]; h.contentLength = len ? Number(len[1]) : null; delete h.stdout;   // the archive is not downloaded
	const t = out.tarTrip = { ok: false }, bytes = new Uint8Array(1024).map((x, i) => (i * 7) % 256);
	if (await C.check('cmd.tarFiles', async () => {
		for (const n of ['pkg', 'out1']) await C.fs('mkdir', G(n), { recursive: true });
		await C.fs('writeFile', G('pkg/a.txt'), GREEK, 'utf8'); await C.fs('writeFile', G('pkg/b.bin'), bytes);
		return true;
	})) {
		const [m] = await cmd('tarMake', tar, ['-czf', 't.tgz', 'pkg']), [ls] = await cmd('tarList', tar, ['-tvzf', 't.tgz']), [x] = await cmd('tarUnpack', tar, ['-xzf', 't.tgz', '-C', 'out1']);
		await C.check('cmd.tarCompare', async () => {
			t.text = (await C.fs('readFile', G('out1/pkg/a.txt'), 'utf8')) === GREEK;
			t.bytes = same(u8(await C.fs('readFile', G('out1/pkg/b.bin'))), bytes);
		});
		t.ok = m.code === 0 && ls.code === 0 && x.code === 0 && t.text === true && t.bytes === true;
	}
	const lack = ['curl', 'tar'].filter(n => !have[n]);
	R.say('commands', !lack.length && t.ok, 'Εντολές curl και tar: ' + (lack.length ? 'όχι (λείπει: ' + lack.join(', ') + ').' : t.ok ? 'ναι.' : 'υπάρχουν, αλλά η δοκιμή συμπίεσης δεν πέτυχε.'));
	R.say('github', !!out.version, out.version ? 'Το GitHub απαντά: ναι, έκδοση ' + out.version + '.' : 'Το GitHub δεν απάντησε (ίσως δεν έχεις σύνδεση στο διαδίκτυο τώρα).');
}

// 8. The study folder: looked at, never written
async function gWorkspace(C, R) {
	const out = R.workspace = { page: { exists: false } }, fs = C.fs, W = (...a) => C.join(C.ws, ...a);
	await C.check('ws.page', async () => {
		const p = W('tools', 'app', 'index.html'), pg = out.page;
		pg.exists = await fs('exists', p);
		if (pg.exists) { pg.size = (await fs('stat', p)).size; const t0 = clock(); pg.chars = (await fs('readFile', p, 'utf8')).length; pg.readMs = since(t0); }
	});
	await C.check('ws.marks', async () => {
		for (const n of ['.claude', 'MANIFEST', 'VERSION', '.git', 'SOURCE', '.update']) out[n] = await fs('exists', W(n));
		if (out.VERSION) out.versionSays = short((await fs('readFile', W('VERSION'), 'utf8')).trim(), 40);
	});
	await C.check('ws.count', async () => {
		const n = out.appFiles = { files: 0, folders: 0 }, todo = [W('tools', 'app')];
		while (todo.length && n.files + n.folders < 3000) {
			const d = todo.pop();
			for (const e of await fs('readdir', d)) {
				if (e.isDirectory && !e.isSymbolicLink) { n.folders += 1; todo.push(C.join(d, e.name)); }
				else n.files += 1;
			}
		}
	});
	const ok = out.page.exists === true, n = out.appFiles ? out.appFiles.files : null;
	R.say('workspace', ok, ok ? 'Φάκελος μελέτης: βρέθηκε' + (out.versionSays ? ', έκδοση ' + out.versionSays : '') + (n !== null ? ', ' + n + ' αρχεία της εφαρμογής.' : '.') : 'Φάκελος μελέτης: η σελίδα της εφαρμογής δεν βρέθηκε μέσα του.');
}

// 8b. Unpacking an update as the updater does (1.4.3). The one group that writes inside the study folder: only in
// .update/probe-unpack/, made here and removed here. It downloads the published archive once (two tries) and unpacks
// it in several ways, so that a refusal shows WHERE it comes from: the place, the archive, or the way tar is called.
async function gUnpack(C, R) {
	const out = R.unpack = { runs: {}, looks: {} }, win = C.env.platform === 'win32', mac = C.env.platform === 'darwin';
	if (!C.wsOk || !C.tmpOk) { R.say('unpack', null, 'Αποσυμπίεση ενημέρωσης: δεν δοκιμάστηκε (δεν βρέθηκε ο φάκελος μελέτης).'); return; }
	const P = s => s ? C.join(C.wsProbe, ...s.split('/')) : C.wsProbe, G = s => C.join(C.gdir, ...s.split('/'));
	const tar = mac ? '/usr/bin/tar' : win ? 'tar.exe' : 'tar', curl = mac ? '/usr/bin/curl' : win ? 'curl.exe' : 'curl';
	const run = async (id, prog, args, o) => {
		const got = await C.run('unpack.' + id, prog, args, o), r = got[0], err = String(got[2] || '');
		r.errHead = short(err, 600); r.errTail = err.length > 600 ? err.slice(-800) : ''; r.errChars = err.length;
		out.runs[id] = r;
		return r;
	};
	const look = async (id, d) => {
		out.looks[id] = await C.check('unpack.look.' + id, async () => {
			const names = (await C.fs('readdir', d)).map(e => e.name);
			return { entries: names.length, first: names.slice(0, 14), settings: await C.fs('exists', C.join(d, '.claude', 'settings.json')), appJson: await C.fs('exists', C.join(d, 'tools', 'app', 'app.json')) };
		}) || { entries: null };
		return out.looks[id];
	};
	out.updateFolderWasThere = await C.check('unpack.had', () => C.fs('exists', C.wsUpd));
	const DIRS = ['new', 'v', 'nostrip', 'nodots', 'abs', 'copy', 'pipe', 'syn', 'nq', 'w'];
	const ready = await C.check('unpack.setup', async () => {
		await C.fs('rm', P(), { recursive: true, force: true }).catch(() => {});
		for (const n of DIRS) await C.fs('mkdir', P(n), { recursive: true });      // as the updater makes «new»: by the app's file functions
		for (const n of ['h1', 'h2', 'top/.claude/skills/a', 'top/tools/app']) await C.fs('mkdir', G(n), { recursive: true });
		for (const n of ['top/.claude/settings.json', 'top/.claude/skills/a/SKILL.md', 'top/.gitignore', 'top/README.md', 'top/tools/app/app.json']) await C.fs('writeFile', G(n), '{}\n', 'utf8');
		return true;
	}, C.T.read);
	if (!ready) { R.say('unpack', false, 'Αποσυμπίεση ενημέρωσης: ο φάκελος δοκιμής μέσα στον φάκελο μελέτης δεν φτιάχτηκε.'); return; }
	try {
		// A small archive of its own, shaped like the published one (a top folder, dot names inside), made in the home folder.
		await run('synMake', tar, ['-czf', 'syn.tgz', 'top']);
		out.synCopied = (await C.check('unpack.synCopy', async () => { await C.fs('copyFile', G('syn.tgz'), P('syn.tgz')); return true; })) === true;
		// The published archive, by curl into the folder, as the updater downloads it.
		const src = 'https://github.com/' + REPO + '/archive/refs/heads/main.tar.gz';
		let down = null;
		for (let i = 1; i <= 2 && !(down && down.code === 0); i += 1) down = await run('download' + i, curl, ['-fsSL', '--connect-timeout', '10', '--max-time', '45', '-o', 'ws.tgz', src], { cwd: P(), ms: 50000 });
		const size = await C.check('unpack.size', async () => (await C.fs('stat', P('ws.tgz'))).size);
		const real = !!(down && down.code === 0 && size > 0), A = real ? 'ws.tgz' : 'syn.tgz';
		out.archive = { real, name: A, bytes: size === undefined ? null : size };
		const X = '--strip-components=1';
		// 1. Exactly the updater's call. 2. The same, saying each name. 3. Only reading the archive.
		await run('exact', tar, ['-xzf', A, '-C', 'new', X], { cwd: P() }); await look('exact', P('new'));
		await run('verbose', tar, ['-xvzf', A, '-C', 'v', X], { cwd: P() }); await look('verbose', P('v'));
		await run('list', tar, ['-tzf', A], { cwd: P() });
		// 4. Without taking the top folder off. 5. Without the names that start with a dot.
		await run('noStrip', tar, ['-xzf', A, '-C', 'nostrip'], { cwd: P() }); await look('noStrip', P('nostrip'));
		await run('noDots', tar, ['-xzf', A, '-C', 'nodots', X, '--exclude', '.claude', '--exclude', '.gitignore'], { cwd: P() }); await look('noDots', P('nodots'));
		// 6. Whole paths, started from the home folder. 7. Read here, written in the home folder. 8. All in the home folder.
		await run('absolute', tar, ['-xzf', P(A), '-C', P('abs'), X]); await look('absolute', P('abs'));
		await run('toHome', tar, ['-xzf', P(A), '-C', 'h1', X]); await look('toHome', G('h1'));
		if (await C.check('unpack.homeCopy', async () => { await C.fs('copyFile', P(A), G('home.tgz')); return true; })) { await run('inHome', tar, ['-xzf', 'home.tgz', '-C', 'h2', X]); await look('inHome', G('h2')); }
		// 9. A copy of the archive made by the app's file functions, not by curl. 10. The small archive of its own.
		if (await C.check('unpack.fsCopy', async () => { await C.fs('copyFile', P(A), P('copy.tgz')); return true; })) { await run('fsCopy', tar, ['-xzf', 'copy.tgz', '-C', 'copy', X], { cwd: P() }); await look('fsCopy', P('copy')); }
		if (out.synCopied) { await run('syn', tar, ['-xzf', 'syn.tgz', '-C', 'syn', X], { cwd: P() }); await look('syn', P('syn')); }
		if (!win) {
			// 11. Through a pipe. 12. Plain programs writing the same kinds of names.
			await run('pipe', '/bin/sh', ['-c', (mac ? '/usr/bin/gzip' : 'gzip') + ' -dc "$1" | ' + tar + ' -xf - -C pipe --strip-components=1', 'sh', A], { cwd: P() }); await look('pipe', P('pipe'));
			await run('mkdirDot', '/bin/mkdir', ['-p', 'w/.claude/skills'], { cwd: P() });
			for (const [id, f] of [['touchPlain', 'w/a.txt'], ['touchSettings', 'w/.claude/settings.json'], ['touchIgnore', 'w/.gitignore']]) await run(id, '/usr/bin/touch', [f], { cwd: P() });
			await look('writes', P('w'));
			await run('ls', '/bin/ls', ['-la', '.'], { cwd: P() });
		}
		if (mac) {
			// 13. What marks macOS put on the downloaded archive, and unpacking a copy with the marks taken off.
			await run('marks', '/usr/bin/xattr', ['-l', A], { cwd: P() });
			await run('marksNew', '/usr/bin/xattr', ['-l', 'new'], { cwd: P() });
			await run('nqCopy', '/bin/cp', [A, 'nq.tgz'], { cwd: P() });
			await run('nqClear', '/usr/bin/xattr', ['-c', 'nq.tgz'], { cwd: P() });
			await run('noMarks', tar, ['-xzf', 'nq.tgz', '-C', 'nq', X], { cwd: P() }); await look('noMarks', P('nq'));
		}
	} finally {
		out.cleaned = (await C.check('unpack.cleanUp', async () => {
			await C.fs('rm', P(), { recursive: true, force: true });
			// The folder .update itself goes only if this check made it, and only if it is empty (rmdir takes nothing with it).
			if (out.updateFolderWasThere === false) await C.call('fs', 'rmdir', C.wsUpd).catch(() => {});
			return !(await C.fs('exists', P()));
		}, C.T.read)) === true;
	}
	const fine = id => !!(out.runs[id] && out.runs[id].code === 0 && out.looks[id] && out.looks[id].entries > 0);
	const ways = ['exact', 'noStrip', 'noDots', 'absolute', 'toHome', 'inHome', 'fsCopy', 'syn', 'pipe', 'noMarks'].filter(fine), ex = out.runs.exact || {};
	out.worked = ways;
	R.say('unpack', fine('exact'), 'Αποσυμπίεση ενημέρωσης μέσα στον φάκελο μελέτης: ' + (fine('exact') ? 'ναι.' : 'όχι (tar ' + (ex.error ? short(ex.error, 60) : ex.code) + '). Τρόποι που δούλεψαν: ' + (ways.length ? ways.join(', ') : 'κανένας') + '.')
		+ (out.archive && !out.archive.real ? ' Το αρχείο της έκδοσης δεν κατέβηκε· δοκιμάστηκε ένα μικρό δικό της.' : ''));
}

// 9. The window (read only), and 10. Claude (never asked) and the page's own facts
async function gWindow(C, R) {
	const out = R.window = { keys: describe(C.D.window) };
	for (const n of ['getOptions', 'getBounds']) { const v = await C.check('window.' + n, () => C.call('window', n)); out[n] = v === undefined ? null : v; }
	R.say('window', !!out.getOptions, 'Παράθυρο της εφαρμογής: οι ρυθμίσεις του ' + (out.getOptions ? 'διαβάζονται.' : 'δεν διαβάζονται.'));
}
async function gPage(C, R) {
	const out = R.page = { ask: { present: false } }, d = root.document || {}, loc = root.location || {};
	await C.check('page.ask', async () => {
		const cl = C.env.claude, s = cl && typeof cl.use === 'function' ? await cl.use('sample') : null;
		out.ask = { present: typeof s === 'function', keys: describe(s) };
		if (s && typeof s.limits === 'function') out.ask.limits = await s.limits();   // local and free: nobody is asked
	});
	await C.check('page.facts', async () => {
		Object.assign(out, { protocol: loc.protocol, origin: loc.origin, currentScript: 'currentScript' in d, userAgent: (root.navigator || {}).userAgent, inner: [root.innerWidth, root.innerHeight],
			devicePixelRatio: root.devicePixelRatio, containerUnits: !!(root.CSS && root.CSS.supports && root.CSS.supports('width', '1cqw')), navigation: navType() });
	});
	R.say('page', out.ask.present ? true : null, 'Το Claude μέσα στην εφαρμογή: ' + (out.ask.present ? 'διαθέσιμο (δεν του ζητήθηκε τίποτα).' : 'δεν είναι διαθέσιμο σε αυτό το παράθυρο.'));
}

// Leave env.tmp empty. Links go first, one by one, so that nothing is ever followed.
async function cleanUp(C, R) {
	R.cleanUp = await C.check('cleanUp', async () => {
		const rm = (p, o) => C.fs('rm', p, o).catch(() => {});
		for (const n of ['file', 'dir', 'broken']) await rm(C.J('ln/link-' + n), { force: true });
		for (const n of [GDIR, TRASHED, 'big', 'rt', 'st', 'ln', 'ren', 'dot', 'cp', 'mk', 'rmt']) await rm(C.J(n), { recursive: true, force: true });
		return { left: (await C.fs('readdir', C.tmp)).map(e => e.name) };
	}, C.T.read) || { left: 'not known' };
}

async function run(env) {
	const lines = [], t0 = clock(), R = { version: 1, at: new Date().toISOString(), groups: [], crashed: {} };
	const say = R.say = (g, ok, text) => { R.groups.push(g); lines.push({ ok, text }); };
	let actions = [];
	try {
		env = env || {};
		const C = context(env), note = t => { try { if (t && typeof env.note === 'function') env.note(t); } catch (e) { /* the page's own business */ } };
		Object.assign(R, { env: { platform: env.platform, how: env.how || null, ran: env.ran || null, home: C.home, ws: C.ws, tmp: C.tmp, tmpAccepted: C.tmpOk }, limits: C.T });
		await C.check('setup', () => C.fs('mkdir', C.gdir, { recursive: true }));
		const steps = [['surface', gSurface], ['code', gCode], ['crypto', gCrypto], ['storage', gStorage], ['files', gFiles, 'Δοκιμάζω τα αρχεία…'],
			['trash', gTrash], ['commands', gCommands, 'Δοκιμάζω τις εντολές και ρωτάω το GitHub…'], ['workspace', gWorkspace], ['unpack', gUnpack, 'Δοκιμάζω την αποσυμπίεση μιας ενημέρωσης…'], ['window', gWindow], ['page', gPage]];
		for (const [g, fn, saying] of steps) {
			note(saying);
			try { await fn(C, R); } catch (e) { R.crashed[g] = short(errText(e)); }
			if (!R.groups.includes(g)) say(g, false, 'Ένα μέρος του ελέγχου δεν ολοκληρώθηκε (' + g + ').');
		}
		await cleanUp(C, R);
		Object.assign(R, { checks: C.checks, neverAnswered: Object.keys(C.hung), ms: since(t0) });
		const note1 = 'Η εφαρμογή θα κλείσει και θα ανοίξει ξανά μόνη της. Αν μείνει κενή για πάνω από λίγα δευτερόλεπτα, κλείσε την και άνοιξέ την ξανά.';
		actions = [{ id: 'restart-reload', label: 'Δοκιμή επανεκκίνησης', note: note1 }];
		if (C.D.window && typeof C.D.window.setOptions === 'function' && typeof C.D.window.getOptions === 'function') actions.push({ id: 'restart-options', label: 'Δοκιμή επανεκκίνησης με δεύτερο τρόπο', note: note1 });
	} catch (e) { R.crashed.run = short(errText(e)); say('run', false, 'Ο έλεγχος δεν ολοκληρώθηκε.'); }
	delete R.say;
	return { lines, results: R, actions };
}

// The restart test
const said = (ok, text, results) => ({ lines: [{ ok, text }], results });
async function act(id, env) {
	const res = { id, kind: id === 'restart-reload' ? 'reload' : id === 'restart-options' ? 'options' : null };
	try {
		if (!res.kind) return said(false, 'Άγνωστη δοκιμή.', res);
		const C = context(env || {}), calm = p => within(p, C.T.other).then(v => v, e => ({ error: errText(e) })), opts = await calm(C.call('window', 'getOptions'));
		if (res.kind === 'options' && (!opts || opts.error || !opts.options)) return said(null, 'Ο δεύτερος τρόπος επανεκκίνησης δεν υπάρχει σε αυτή την εφαρμογή.', Object.assign(res, { options: opts }));
		const before = { permission: await calm(C.call('permissions', 'state')), navigation: navType(), options: opts }, at = Date.now();
		before.storage = lsSet(LS_RESTART, { id, at });
		try { await within(C.fs('writeFile', C.marker, JSON.stringify({ id, at, kind: res.kind, before }, null, 1), 'utf8'), C.T.other); }
		catch (e) { lsDel(LS_RESTART); return said(false, 'Η δοκιμή δεν ξεκίνησε: το σημάδι της δεν γράφτηκε.', Object.assign(res, { error: errText(e) })); }
		if (res.kind === 'reload') { try { root.location.reload(); } catch (e) { res.error = errText(e); } }
		else {
			// The typings: options that differ reload the page, and setOptions REPLACES all. So: the present ones, minHeight 520 ↔ 521 (spec 2.6).
			const next = res.asked = Object.assign({}, opts.options), base = next.minHeight || (opts.applied || {}).minHeight || 520;
			next.minHeight = base % 2 ? base - 1 : base + 1;
			C.call('window', 'setOptions', next).then(r => { res.call = r; }, e => { res.call = { error: errText(e) }; });
		}
		await sleep(C.T.wait);
		// Still here after 3 s: no restart. The marker goes, so that the next start is an ordinary one.
		await within(C.fs('rm', C.marker, { force: true }), C.T.other).catch(e => { res.markerLeft = errText(e); });
		lsDel(LS_RESTART);
		return said(false, res.kind === 'reload' ? 'Η επανεκκίνηση δεν έγινε: η εφαρμογή έμεινε ανοιχτή.' : 'Η επανεκκίνηση με τον δεύτερο τρόπο δεν έγινε.', res);
	} catch (e) { return said(false, 'Η δοκιμή επανεκκίνησης δεν έγινε.', Object.assign(res, { error: errText(e) })); }
}

async function afterRestart(env, marker) {
	const res = {}, lines = [];
	try {
		env = env || {};
		let m = marker;
		if (typeof m === 'string') { try { m = JSON.parse(m); } catch (e) { m = null; } }
		m = m || {};
		const C = context(env), b = m.before || {}, at = typeof m.at === 'number' ? m.at : Date.parse(m.at), origin = root.performance && root.performance.timeOrigin;
		Object.assign(res, { id: m.id || null, kind: m.kind || null, at: m.at || null, navigation: navType(), sinceLoadMs: Math.round(clock()) });
		res.gapMs = at && origin ? Math.round(origin - at) : null;   // from the call to the start of this page
		const gap = res.gapMs !== null ? res.gapMs : at ? Date.now() - at : null;
		// A new page within a few seconds is the platform's doing (a rebuilt window); anything slower was his hand.
		res.cameBack = res.navigation === 'reload' ? 'by itself (reload)' : gap !== null && gap < 8000 ? 'probably by itself (a new page, not a reload)' : 'by hand';
		const perm = await within(C.call('permissions', 'state'), C.T.other).catch(e => ({ error: errText(e) }));
		// The typings give a state, not a history. Only the page can tell whether he was ASKED again: env.permissionAtStart, if it passes one.
		const first = env.permissionAtStart === undefined ? null : env.permissionAtStart, now = perm && perm['full-access'], s = lsGet(LS_RESTART);
		res.permission = { before: b.permission || null, now: perm, atStart: first, askedAgain: first === null ? 'not known' : first !== 'granted' };
		res.storage = { kept: !!(s && s.id === m.id && s.at === m.at), found: s, wasWritten: b.storage };
		lsDel(LS_RESTART);
		const t = gap === null ? '' : sec(Math.max(0, gap));
		lines.push(res.cameBack === 'by hand' ? { ok: false, text: 'Η εφαρμογή δεν άνοιξε ξανά μόνη της: την άνοιξες εσύ' + (t ? ', ' + t + ' μετά.' : '.') }
			: { ok: true, text: 'Η εφαρμογή έκλεισε και άνοιξε ξανά μόνη της' + (t ? ', σε ' + t : '.') + (res.navigation === 'reload' ? '' : ' (με νέο παράθυρο, όχι με απλή επαναφόρτωση).') });
		lines.push(now !== 'granted' ? { ok: false, text: 'Η άδεια για τα αρχεία δεν ισχύει τώρα· πρέπει να δοθεί ξανά.' }
			: res.permission.askedAgain === true ? { ok: false, text: 'Η άδεια για τα αρχεία ζητήθηκε ξανά μετά την επανεκκίνηση.' }
				: { ok: true, text: 'Η άδεια για τα αρχεία ισχύει ακόμη.' + (first === null ? ' Αν σου ζητήθηκε ξανά μόλις τώρα, πες το.' : '') });
		lines.push({ ok: res.storage.kept, text: 'Η μνήμη της εφαρμογής κράτησε την τιμή της: ' + (res.storage.kept ? 'ναι.' : 'όχι.') });
	} catch (e) {
		res.error = short(errText(e));
		lines.push({ ok: false, text: 'Ο έλεγχος μετά την επανεκκίνηση δεν ολοκληρώθηκε.' });
	}
	return { lines, results: res };
}

root.StudyProbeMore = { version: 1, run, act, afterRestart };
})(typeof window !== 'undefined' ? window : self);
