// study-ctx.js: the seam between the study app and its modules (tools/app/modules/INTERFACE.md, interface version 2).
//
// Plain browser JavaScript with no dependencies. It builds the `ctx` object a module gets, on top of a small `backend`
// that the host provides. The module test host gives it a backend over an in-memory file tree; the app gives it a
// backend over its own functions (INTERFACE.md, "What the integrator implements"). The integrator pastes this file
// into the app unchanged, so that modules behave in the app exactly as they did under test.
//
//   const made = StudyCtx.create(backend, module, { quiet: false });
//   module.render(el, made.ctx, place);   ...   made.leave();      // when he leaves the view, or before render is called again
//
// backend = {
//   now()                                   -> Date
//   library()                               -> Promise<[{ slug, title, path, lectures: [{ slug, number, title, pages, ready, digested, path }],
//                                                         xrays: [{ slug, title, image, path }] }]>
//   fs: { exists(path) -> Promise<boolean>,  read(path) -> Promise<string>,  readBlob(path, type) -> Promise<Blob>,
//         write(path, text) -> Promise<void> (makes the folders),  writeBlob(path, blob) -> Promise<void>,
//         list(path) -> Promise<[{ name, dir }]> (a missing folder is []),  trash(path) -> Promise<void> }
//   canAsk                                  -> boolean
//   sample(input, opts)                     -> Promise<{ text, truncated }>   (the platform's function; opts: cache, signal, onText, images)
//   limits()                                -> Promise<{ maxPromptBytes, images: { maxCount, maxInputBytes, mediaTypes } | null }>
//   rules                                   -> string: the common rules put in front of every request
//   markdown(text, basePath)                -> Element: sanitised Markdown; links to slide images open the slide
//   openSlide(path, label)                  -> void
//   exporter(doc)                           -> Element (optional; doc: { title, name, md, base })
//   print(doc)                              -> Promise<void>
//   download(name, ext, text)               -> Promise<string>: the name of the new file in Downloads (never replaces one)
//   copy(text)                              -> Promise<void>
//   pdfPages(pdfPath, outDir)               -> Promise<{ pages }>: writes outDir/p001.png ...
//   go(target)                              -> void
//   storage                                 -> { getItem, setItem } (localStorage, or a stand-in)
//   report(kind, detail)                    -> void (optional): a module broke a rule of the interface (the test host fails the scenario)
// }
(function () {
  'use strict';

  const FORMAT = { questions: 'study-questions/1', results: 'study-results/1', marks: 'study-marks/1', exams: 'study-exams/1' };
  const SHARED_FILE = { questions: 'questions.json', results: 'results.json', marks: 'marks.json', exams: 'exams.json' };
  const OWNER = { marks: 'marks', exams: 'plan' };          // the one module that writes each of these
  const COURSE_FILES = { course: 'course.md', outline: 'outline.md', glossary: 'glossary.md', learnings: 'learnings.md', revision: 'revision-course.md' };
  const LECTURE_FILES = { digest: 'digest.md', notes: 'notes.md', revision: 'revision.md', board: 'board.md',
    'notes-syntomes': 'notes-syntomes.md', 'notes-kanonikes': 'notes-kanonikes.md', 'notes-analytikes': 'notes-analytikes.md' };
  const KINDS = ['title', 'text', 'figure', 'table', 'xray', 'imaging', 'mixed', 'other'];
  const NAME = /^[a-z0-9][a-z0-9._-]*(\/[a-z0-9][a-z0-9._-]*)*$/;
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif', pdf: 'application/pdf' };
  const RESULTS_MOST = 300;
  const VERSION = 2;

  // ----- The words every module shares (INTERFACE.md, "Look and wording") -----
  const SAID = {
    stop: 'Διακοπή',
    waiting: 'Περιμένω το Claude…',
    stopped: 'Σταμάτησε εδώ.',
    noAsk: 'Το Claude δεν είναι διαθέσιμο από εδώ, γι’ αυτό αυτό το βήμα δεν γίνεται.',
    budget: (n, atMost) => n <= 0 ? 'Δεν γίνεται κανένα αίτημα στο Claude.'
      : (n === 1 ? 'Θα γίνει ' + (atMost ? 'το πολύ ' : '') + '1 αίτημα' : 'Θα γίνουν ' + (atMost ? 'το πολύ ' : '') + n + ' αιτήματα') + ' στο Claude, από τη συνδρομή σου.',
    progress: (k, n) => 'Αίτημα ' + k + ' από ' + n + '…',
    outside: 'Εκτός του υλικού σου:',
    aiOnly: 'Μόνο AI, μη επιβεβαιωμένο',
    explain: '↳ Επεξήγηση:',
    kept: 'Μπήκε στο «Τι κρατάω» του μαθήματος.',
    saved: name => 'Αποθηκεύτηκε στις Λήψεις: ' + name,
    copied: 'Αντιγράφηκε.',
    unreadable: n => n > 0 ? (n === 1 ? '1 διαφάνεια δεν διαβάστηκε καλά και έμεινε έξω.' : n + ' διαφάνειες δεν διαβάστηκαν καλά και έμειναν έξω.') : '',
    error: {
      cancelled: 'Σταμάτησε εδώ.',
      usage_limit: 'Έφτασες το όριο χρήσης. Δοκίμασε ξανά αργότερα.',
      rate_limited: 'Πολλά αιτήματα μαζί. Περίμενε λίγο και δοκίμασε ξανά.',
      unavailable: 'Το Claude δεν είναι διαθέσιμο από εδώ. Κάν’ το στη συνομιλία σου με το Claude.',
      prompt_too_large: 'Το υλικό είναι πολύ μεγάλο για ένα αίτημα. Διάλεξε μικρότερο κομμάτι και δοκίμασε ξανά.',
      session_expired: 'Χρειάζεται να συνδεθείς ξανά στο Claude και μετά να δοκιμάσεις ξανά.',
      image: 'Η εικόνα δεν μπόρεσε να σταλεί. Δοκίμασε ξανά χωρίς αυτήν ή με άλλο αρχείο.',
      refused: 'Το Claude δεν απάντησε σε αυτό το αίτημα. Δοκίμασε ξανά με άλλη διατύπωση.',
      truncated: 'Η απάντηση του Claude κόπηκε στη μέση, γι’ αυτό δεν κρατήθηκε. Δοκίμασε ξανά.',
      invalid_json: 'Η απάντηση του Claude δεν ήταν στη μορφή που ζητήθηκε, γι’ αυτό δεν κρατήθηκε. Δοκίμασε ξανά.',
      over_budget: 'Αυτό το βήμα θα έκανε περισσότερα αιτήματα από όσα είπε, γι’ αυτό σταμάτησε.',
      failed: 'Το αίτημα στο Claude δεν ολοκληρώθηκε. Δοκίμασε ξανά.',
      unreadable: name => 'Το αρχείο «' + name + '» δεν διαβάστηκε, γι’ αυτό δεν άλλαξε τίποτα.',
      malformed: name => 'Το αρχείο «' + name + '» δεν έχει τη μορφή που περιμένει η εφαρμογή, γι’ αυτό δεν άλλαξε τίποτα.',
      write_failed: name => 'Το αρχείο «' + name + '» δεν αποθηκεύτηκε.',
      pages_failed: 'Οι σελίδες του αρχείου δεν έγιναν εικόνες σε αυτόν τον υπολογιστή.',
      unsupported: 'Αυτό το είδος αρχείου δεν ανοίγει εδώ. Δέχεται PDF και εικόνες (PNG, JPEG, WebP).',
      other: 'Κάτι δεν πήγε καλά. Δοκίμασε ξανά.',
    },
  };

  const fail = (code, said, extra) => Object.assign(new Error(code + (extra && extra.file ? ': ' + extra.file : '')), { code: code, said: said }, extra || {});
  const pad = (n, w) => String(n).padStart(w, '0');
  const isInt = v => Number.isInteger(v);
  const str = v => typeof v === 'string';
  const utf8 = s => new TextEncoder().encode(String(s)).length;
  const ext = name => (/\.([a-z0-9]+)$/i.exec(name) || [, ''])[1].toLowerCase();

  // ----- Text helpers (pure) -----
  function node(tag, props, kids) {
    const n = document.createElement(tag);
    for (const k in (props || {})) {
      if (k === 'text') n.textContent = props[k];
      else if (k === 'on') for (const e in props.on) n.addEventListener(e, props.on[e]);
      else if (props[k] !== undefined && props[k] !== null && props[k] !== false) n.setAttribute(k, props[k] === true ? '' : props[k]);
    }
    for (const c of [].concat(kids || [])) if (c !== null && c !== undefined && c !== false) n.append(c);
    return n;
  }
  const plain = md => String(md).replace(/!?\[([^\]]*)\]\([^)]*\)/g, (m, label) => /^(Δ\d+ )?σ\. \d+$/.test(label) ? '(' + label + ')' : label);
  function fit(text, room) {
    text = String(text);
    if (room <= 0) return '';
    if (utf8(text) <= room) return text;
    let t = text;
    while (t && utf8(t) > room) t = t.slice(0, Math.floor(t.length * 0.9));
    return t + '\n\n[Το υπόλοιπο δεν χώρεσε.]';
  }
  const GREEK = { α: 'a', β: 'v', γ: 'g', δ: 'd', ε: 'e', ζ: 'z', η: 'i', θ: 'th', ι: 'i', κ: 'k', λ: 'l', μ: 'm', ν: 'n', ξ: 'x', ο: 'o', π: 'p', ρ: 'r', σ: 's', ς: 's', τ: 't', υ: 'y', φ: 'f', χ: 'ch', ψ: 'ps', ω: 'o' };
  const latin = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ου/g, 'ou').replace(/[α-ω]/g, ch => GREEK[ch] || '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80).replace(/-+$/, '');
  // «Εκτός του υλικού σου:» and «Μόνο AI, μη επιβεβαιωμένο:» always open a paragraph of their own.
  const APART = /([^\n])[ \t]*\n?[ \t]*((?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):)/g;
  const apart = text => String(text).replace(APART, (m, before, label) => /[«"“(\-*>|]/.test(before) ? m : before + '\n\n' + label);
  // The slide numbers a text refers to in plain form: «(σ. 14)», «(σ. 14, 15)», «(Δ07 σ. 14)».
  // «(kardiologia Δ07 σ. 14)» names the course by its folder as well: the form for a text that spans courses.
  const NAMED_REF = /\(([a-z0-9][a-z0-9-]*)[\s·:,]+Δ\s*(\d+)[\s,]*σ\.\s*(\d[\d\s,–-]*)\)/g;
  function refsIn(text) {
    const out = [];
    String(text).replace(/\((?:([a-z0-9][a-z0-9-]*)[\s·:,]+(?=Δ))?(?:Δ\s*(\d+)[\s,]*)?σ\.\s*(\d[\d\s,–-]*)\)/g, (m, course, num, list) => {
      for (const n of list.match(/\d+/g) || []) out.push(course ? { course: course, number: pad(Number(num), 2), n: Number(n) } : { number: num ? pad(Number(num), 2) : null, n: Number(n) });
      return m;
    });
    return out;
  }
  // The line of a module's card (INTERFACE.md, section 3). titles: the courses the line is about, given at home only.
  // One course: «Καρδιολογία: 3 κάρτες για σήμερα». Several: «5 κάρτες για σήμερα · σε 2 μαθήματα».
  function cardLine(text, titles) {
    text = String(text || '').replace(/\s+/g, ' ').trim();
    const t = [...new Set((titles || []).map(x => String(x || '').trim()).filter(Boolean))];
    if (!text || !t.length) return text;
    if (t.length > 1) return text + ' · σε ' + t.length + ' μαθήματα';
    return t[0] + ': ' + (/^[Α-ΩΆΈΉΊΌΎΏ][α-ωάέήίόύώϊϋΐΰ]/.test(text) ? text[0].toLocaleLowerCase('el') + text.slice(1) : text);
  }
  // A Markdown text as its «## » sections: [{ level, title, body }]; what stands before the first heading has title ''.
  function sections(md) {
    const out = [{ level: 0, title: '', body: [] }];
    let fence = false;
    for (const line of String(md).split('\n')) {
      if (/^\s*```/.test(line)) fence = !fence;
      const h = !fence && /^(#{1,3})\s+(.+?)\s*$/.exec(line);
      if (h) out.push({ level: h[1].length, title: h[2], body: [] }); else out[out.length - 1].body.push(line);
    }
    return out.map(s => ({ level: s.level, title: s.title, body: s.body.join('\n').trim() })).filter(s => s.level || s.body);
  }
  // Which slides could not be read (INTERFACE.md 4.2). A digest records it in its own entry of the slide, in one of three ways:
  //   1. the format's marker «[δυσανάγνωστο]» stands in the slide's text or figure;
  //   2. the entry has both lines «problems:» and «remarks:» (the form of docs/formats.md, where «problems» holds only what
  //      could not be read) and «problems» is not empty;
  //   3. the entry has only «problems:» (older digests wrote their remarks there too) and that text says in words that a
  //      reading failed: «δεν διαβάζεται», «δεν διαβάστηκαν», «δυσανάγνωστο», «διαβάζονται οριακά», «δεν διακρίνονται με
  //      βεβαιότητα», «με μέτρια βεβαιότητα», «να ελεγχθεί στο πρωτότυπο».
  // Everything else under «problems» or «remarks» is a remark, and a remark alone never makes a slide unusable.
  const UNREAD_MARK = /\[\s*δυσαν[άα]γνωστ[^\]]*\]/i;
  const UNREAD_SAID = new RegExp(['δυσαν[άα]γνωστ', 'δεν\\s+διαβ[άα]ζ(?:εται|ονται)', 'δεν\\s+διαβ[άα]στηκ(?:ε|αν)', 'δεν\\s+(?:μπ[όο]ρεσ(?:ε|αν)|[ήη]ταν\\s+δυνατ[όο]ν?)\\s+να\\s+διαβαστ',
    'διαβ[άα]ζ(?:εται|ονται)\\s+οριακ[άα]', 'δεν\\s+διακρ[ίι]ν(?:εται|ονται)\\s+με\\s+βεβαι[όο]τητα', 'με\\s+(?:μ[έε]τρια|μικρ[ήη]|χαμηλ[ήη])\\s+βεβαι[όο]τητα', 'χωρ[ίι]ς\\s+βεβαι[όο]τητα',
    'να\\s+ελεγχθε[ίι]\\s+στο\\s+πρωτ[όο]τυπο'].join('|'), 'i');
  const ALL_READ = /^(?:καν[έε]να(?:\s+πρ[όο]βλημα)?|τ[ίι]ποτα|[όο]χι|δεν\s+υπ[άα]ρχ(?:ει|ουν)|none|διαβ[άα]ζ(?:εται|ονται)\s+καθαρ[άα]|διαβ[άα]στηκαν\s+[όο]λα)[\s.·]*$/i;
  // digest.md (docs/formats.md) as { head: { pages, status, ... }, slides: [{ n, kind, text, figure, emphasis, problems, remarks, remark, unreadable, film }] }.
  function parseDigest(md) {
    const parts = String(md || '').split(/^## σ\.\s*(?=\d)/m), head = {};
    for (const line of parts[0].split('\n')) { const k = /^([a-z-]+):\s*(.*)$/.exec(line); if (k) head[k[1]] = k[2].trim(); }
    const title = /^#\s+(?:Digest:\s*)?(.+)$/m.exec(parts[0]);
    head.title = title ? title[1].trim() : '';
    const none = v => !v || /^[—–\-\s]*$/.test(v);
    const slides = [];
    for (const part of parts.slice(1)) {
      const n = parseInt(part, 10), f = { n: n, kind: 'other', text: '', figure: '', emphasis: '', problems: '', remarks: '' };
      let key = null, twoFields = false;
      for (const line of part.split('\n').slice(1)) {
        const k = /^(kind|text|figure|emphasis|problems|remarks):\s?(.*)$/.exec(line);
        if (k) { key = k[1]; f[key] = k[2] === '|' ? '' : k[2]; if (key === 'remarks') twoFields = true; }
        else if (key && (/^\s{2}/.test(line) || !line.trim())) f[key] += (f[key] ? '\n' : '') + line.replace(/^\s{2}/, '');
      }
      for (const k of ['text', 'figure', 'emphasis', 'problems', 'remarks']) { f[k] = f[k].trim(); if (k !== 'text' && none(f[k])) f[k] = ''; }
      f.kind = KINDS.includes(f.kind.trim()) ? f.kind.trim() : 'other';
      f.film = f.kind === 'xray' || f.kind === 'imaging';
      f.unreadable = UNREAD_MARK.test(f.text + '\n' + f.figure) || (!!f.problems && (twoFields ? !ALL_READ.test(f.problems) : UNREAD_SAID.test(f.problems)));
      f.remark = [f.problems, f.remarks].filter(Boolean).join(' ');
      if (n > 0) slides.push(f);
    }
    return { head: head, slides: slides };
  }
  function parseGlossary(md) {
    const rows = [];
    for (const line of String(md || '').split('\n')) {
      if (!/^\s*\|/.test(line) || /^\s*\|[\s|:-]+$/.test(line)) continue;
      const c = line.trim().replace(/^\||\|$/g, '').split('|').map(s => s.trim());
      if (c.length < 2 || /^Ελληνικά$/i.test(c[0])) continue;
      rows.push({ greek: c[0] === '—' ? '' : c[0], latin: c[1] || '', note: c[2] || '', source: c[3] || '' });
    }
    return rows;
  }
  function parseCourse(md) {
    md = String(md || '');
    const line = key => { const m = new RegExp('^- ' + key + ':\\s*(.*)$', 'm').exec(md); const v = m ? m[1].trim() : ''; return /^[—–…\-\s]*$/.test(v) ? '' : v; };
    const teach = sections(md).find(s => s.title === 'Πώς διδάσκεται αυτό το μάθημα');
    const date = /(\d{4}-\d{2}-\d{2})/.exec(line('Ημερομηνία εξέτασης'));
    return { title: (/^#\s+(.+)$/m.exec(md) || [, ''])[1].trim(), lecturer: line('Διδάσκων/ουσα'), exam: line('Εξέταση'), examDate: date ? date[1] : '', examDateText: line('Ημερομηνία εξέτασης'), teaching: teach ? teach.body : '' };
  }

  // ----- The shared formats (INTERFACE.md, "Shared formats") -----
  const isRef = r => r && str(r.lecture) && Array.isArray(r.slides) && r.slides.every(n => isInt(n) && n >= 1);
  function validate(kind, v) {
    const bad = [], need = (ok, what) => { if (!ok) bad.push(what); };
    if (kind === 'question') {
      need(v && str(v.id) && /^[a-z0-9][a-z0-9-]*$/.test(v.id), 'id: lowercase Latin letters, digits and hyphens');
      if (!v) return bad;
      need(['open', 'short', 'mcq', 'truefalse'].includes(v.type), 'type: open, short, mcq or truefalse');
      need(str(v.text) && v.text.trim(), 'text: the question');
      if (v.type === 'mcq') { need(Array.isArray(v.choices) && v.choices.length >= 2 && v.choices.every(str), 'choices: at least two texts'); need(isInt(v.answer) && v.choices && v.answer >= 0 && v.answer < v.choices.length, 'answer: the index of the right choice'); }
      else if (v.type === 'truefalse') need(typeof v.answer === 'boolean', 'answer: true or false');
      else need(v.answer === null || str(v.answer), 'answer: a text, or null when there is none');
      need(Array.isArray(v.refs) && v.refs.every(isRef), 'refs: [{ lecture, slides: [numbers] }]');
      need([null, 'slides', 'paper', 'ai', 'own'].includes(v.answerFrom === undefined ? null : v.answerFrom), 'answerFrom: slides, paper, ai, own or null');
      need(v.answerFrom !== 'slides' || (Array.isArray(v.refs) && v.refs.length > 0), 'an answer from the slides needs at least one ref');
      need(v.origin && ['ai', 'paper', 'own'].includes(v.origin.kind) && str(v.origin.by), 'origin: { kind: ai | paper | own, by: module id }');
      need(v.explanation === undefined || str(v.explanation), 'explanation: a text');
      need(v.outside === undefined || str(v.outside), 'outside: a text');
      need(str(v.made) && DATE.test(v.made), 'made: YYYY-MM-DD');
    } else if (kind === 'session') {
      need(v && str(v.id), 'id');
      if (!v) return bad;
      need(str(v.module), 'module');
      need(str(v.when) && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v.when), 'when: YYYY-MM-DDTHH:MM');
      need(v.lecture === null || str(v.lecture), 'lecture: a lecture slug or null');
      need(Array.isArray(v.items) && v.items.every(i => i && str(i.ref) && (i.lecture === null || str(i.lecture)) && Array.isArray(i.slides) && i.slides.every(isInt)
        && ['right', 'partly', 'wrong', 'skipped'].includes(i.outcome) && ['self', 'key', 'ai'].includes(i.judged)), 'items: [{ ref, lecture, slides, outcome: right | partly | wrong | skipped, judged: self | key | ai }]');
    } else if (kind === 'mark') {
      need(v && str(v.lecture), 'lecture');
      if (!v) return bad;
      need(isInt(v.slide) && v.slide >= 1, 'slide: a number from 1');
      need(['sos', 'said', 'skip', 'unclear'].includes(v.kind), 'kind: sos, said, skip or unclear');
      need(str(v.note), 'note: a text (may be empty)');
      need(str(v.when) && DATE.test(v.when), 'when: YYYY-MM-DD');
    } else if (kind === 'exam') {
      need(v && str(v.id), 'id');
      if (!v) return bad;
      need(str(v.date) && DATE.test(v.date), 'date: YYYY-MM-DD');
      need(str(v.title), 'title');
      need(['written', 'oral', 'mcq', 'practical', 'other'].includes(v.kind), 'kind: written, oral, mcq, practical or other');
      need(v.lectures === 'all' || (Array.isArray(v.lectures) && v.lectures.every(str)), 'lectures: "all" or a list of lecture slugs');
      need(v.note === undefined || str(v.note), 'note: a text');
    } else bad.push('unknown kind ' + kind);
    return bad;
  }

  let styled = false;
  const SHARED_CSS = [
    '.m-view { display: flex; flex-direction: column; gap: 14px; }',
    '.m-view > h1 { margin: 0; }',
    '.m-run { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }',
    '.m-run .note:empty, .m-run .error:empty { display: none; }',
    '.m-run .error { min-height: 0; }',
    '.m-budget { margin: 0; color: var(--ink-soft); font-size: 14px; }',
    '.m-ref { display: inline-block; background: var(--accent-wash); color: var(--accent); border-radius: 6px; padding: 0 7px; font-size: 14px; font-weight: 600; white-space: nowrap; min-height: 24px; align-self: flex-start; }',
    '.m-ref:hover { outline: 1px solid var(--accent); }',
    '.m-outside { border-left: 3px solid var(--warn); background: var(--warn-wash); color: var(--ink); border-radius: 0 8px 8px 0; padding: 8px 12px; }',
    '.m-outside > b, .m-ai > b { display: block; color: var(--warn); font-weight: 600; font-size: 14px; }',
    '.m-ai { border: 1px solid var(--warn); border-radius: 8px; padding: 8px 12px; background: var(--panel); }',
    '.m-outside .md > :first-child, .m-ai .md > :first-child { margin-top: 2px; }',
    '.m-outside .md > :last-child, .m-ai .md > :last-child { margin-bottom: 0; }',
    '.m-pop { position: relative; display: inline-flex; }',
    '.m-pop > .pop { position: absolute; top: calc(100% + 6px); left: 0; }',
  ].join('\n');

  function create(backend, mod, options) {
    const o = options || {}, id = mod.id;
    if (!/^(?:[a-z][a-z0-9]*|x-[a-z0-9-]{2,30})$/.test(id)) throw new Error('a module id is lowercase Latin letters and digits, or «x-» and a name for a module of an addition: ' + id);
    const leaving = new AbortController(), cleanups = [], urls = new Map(), known = new Map(), jobs = new Set();
    const report = (kind, detail) => { if (backend.report) backend.report(kind, Object.assign({ module: id }, detail || {})); };
    const breach = (code, what) => { report(code, { what: what }); return fail(code, SAID.error.other, { message: 'module ' + id + ': ' + what }); };
    if (!styled && typeof document !== 'undefined') { styled = true; document.head.append(node('style', { id: 'm-shared-style', text: SHARED_CSS })); }

    // ----- The library -----
    let lib = null;
    const library = async () => lib || (lib = await backend.library());
    async function findCourse(slug) { const c = (await library()).find(x => x.slug === slug); if (!c) throw fail('no_course', SAID.error.other, { message: 'no course ' + slug }); return c; }
    async function findLecture(slug, lecture) {
      const c = await findCourse(slug), l = (c.lectures || []).find(x => x.slug === lecture);
      if (!l) throw fail('no_lecture', SAID.error.other, { message: 'no lecture ' + lecture + ' in ' + slug });
      return { c: c, l: l };
    }
    const slideName = (l, n) => 'p' + pad(Number(n), l.pages > 999 ? 4 : 3) + '.png';
    const publicCourse = c => ({ slug: c.slug, title: c.title,
      lectures: (c.lectures || []).map(l => ({ slug: l.slug, number: l.number, title: l.title, pages: l.pages || 0, hasNotes: !!l.ready, hasDigest: !!l.digested })),
      xrays: (c.xrays || []).map(x => ({ slug: x.slug, title: x.title, hasImage: !!x.image })) });

    // ----- Reading: missing is null, unreadable throws -----
    async function readAt(path, name) {
      let there;
      try { there = await backend.fs.exists(path); } catch (e) { throw fail('unreadable', SAID.error.unreadable(name), { file: name, cause: e }); }
      if (!there) { known.set(path, 'missing'); return null; }
      try { const text = await backend.fs.read(path); known.set(path, 'read'); return text; }
      catch (e) { known.delete(path); throw fail('unreadable', SAID.error.unreadable(name), { file: name, cause: e }); }
    }
    function dataName(name) {
      if (!str(name) || !NAME.test(name) || name.split('/').some(s => s === '.' || s === '..')) throw breach('bad_name', 'data file names are lowercase Latin letters, digits, hyphens and dots: ' + name);
      return name;
    }
    async function dataPath(course, name, from) { return (await findCourse(course)).path + '/practice/' + (from || id) + '/' + dataName(name); }
    // A file is written only when this view has read it, or has seen that it is not there.
    async function guard(path, name) {
      const seen = known.get(path);
      if (seen === 'read' || seen === 'written') return;
      let there;
      try { there = await backend.fs.exists(path); } catch (e) { throw fail('unreadable', SAID.error.unreadable(name), { file: name, cause: e }); }
      if (there) throw breach('not_read', 'write of ' + name + ' without reading it first');
    }
    const data = {
      async read(course, name, opts) { return readAt(await dataPath(course, name, opts && opts.from), name); },
      async readJson(course, name, opts) {
        const text = await data.read(course, name, opts);
        if (text === null) return null;
        try { return JSON.parse(text); } catch (e) { known.delete(await dataPath(course, name, opts && opts.from)); throw fail('malformed', SAID.error.malformed(name), { file: name }); }
      },
      async write(course, name, text) {
        const path = await dataPath(course, name);
        if (!str(text)) throw breach('bad_value', 'write needs a text');
        await guard(path, name);
        try { await backend.fs.write(path, text); } catch (e) { throw fail('write_failed', SAID.error.write_failed(name), { file: name, cause: e }); }
        known.set(path, 'written');
      },
      writeJson(course, name, value) { return data.write(course, name, JSON.stringify(value, null, 2) + '\n'); },
      async updateJson(course, name, change) {
        const before = await data.readJson(course, name);
        const after = await change(before === null ? null : before);
        if (after === undefined) return before;
        await data.writeJson(course, name, after);
        return after;
      },
      async writeBlob(course, name, blob) {
        const path = await dataPath(course, name);
        if (!(blob instanceof Blob)) throw breach('bad_value', 'writeBlob needs a Blob');
        await guard(path, name);
        try { await backend.fs.writeBlob(path, blob); } catch (e) { throw fail('write_failed', SAID.error.write_failed(name), { file: name, cause: e }); }
        known.set(path, 'written');
      },
      async list(course, opts) {
        const base = (await findCourse(course)).path + '/practice/' + ((opts && opts.from) || id), out = [];
        const walk = async (dir, prefix) => { for (const e of await backend.fs.list(dir)) { if (e.name.startsWith('.')) continue; if (e.dir) await walk(dir + '/' + e.name, prefix + e.name + '/'); else out.push(prefix + e.name); } };
        try { await walk(base + (opts && opts.under ? '/' + dataName(opts.under) : ''), opts && opts.under ? opts.under + '/' : ''); }
        catch (e) { throw fail('unreadable', SAID.error.unreadable((opts && opts.under) || id), { file: (opts && opts.under) || id, cause: e }); }
        return out.sort();
      },
      async remove(course, name) {
        const path = await dataPath(course, name);
        try { if (!(await backend.fs.exists(path))) { known.set(path, 'missing'); return false; } await backend.fs.trash(path); }
        catch (e) { throw fail('write_failed', SAID.error.write_failed(name), { file: name, cause: e }); }
        known.set(path, 'missing');
        return true;
      },
    };

    // ----- Pictures -----
    async function imagePath(ref) {
      if (!ref || !str(ref.course)) throw breach('bad_value', 'an image reference needs a course');
      if (ref.lecture !== undefined) {
        const f = await findLecture(ref.course, ref.lecture), n = Number(ref.n);
        if (!isInt(n) || n < 1 || (f.l.pages && n > f.l.pages)) return null;
        return { path: f.l.path + '/slides/' + slideName(f.l, n), label: 'σ. ' + n, name: slideName(f.l, n) };
      }
      if (ref.xray !== undefined) {
        const x = ((await findCourse(ref.course)).xrays || []).find(k => k.slug === ref.xray);
        return x && x.image ? { path: x.path + '/' + x.image, label: 'Εικόνα', name: x.image } : null;
      }
      if (ref.file !== undefined) return { path: await dataPath(ref.course, ref.file, ref.from), label: 'Εικόνα', name: ref.file };
      throw breach('bad_value', 'an image reference is { course, lecture, n }, { course, xray } or { course, file }');
    }
    async function imageBlob(ref) {
      const at = await imagePath(ref);
      if (!at) return null;
      let there;
      try { there = await backend.fs.exists(at.path); } catch (e) { throw fail('unreadable', SAID.error.unreadable(at.name), { file: at.name, cause: e }); }
      if (!there) return null;
      try { return await backend.fs.readBlob(at.path, MIME[ext(at.path)] || 'application/octet-stream'); }
      catch (e) { throw fail('unreadable', SAID.error.unreadable(at.name), { file: at.name, cause: e }); }
    }
    async function imageUrl(ref) {
      const at = await imagePath(ref);
      if (!at) return null;
      if (urls.has(at.path)) return urls.get(at.path);
      const blob = await imageBlob(ref);
      if (!blob || leaving.signal.aborted) return null;
      if (!urls.has(at.path)) urls.set(at.path, URL.createObjectURL(blob));
      return urls.get(at.path);
    }
    async function openSlide(ref) { const at = await imagePath(ref); if (!at || leaving.signal.aborted) return false; backend.openSlide(at.path, ref.label || at.label); return true; }

    // ----- Plain references «(σ. 14)» / «(Δ07 σ. 14)» into links, relative to the lecture's or the course's folder -----
    const relTo = (baseFile, target) => {
      const from = String(baseFile).split('/'), to = String(target).split('/');
      from.pop();
      let i = 0;
      while (i < from.length && i < to.length - 1 && from[i] === to[i]) i += 1;
      return Array(from.length - i).fill('..').concat(to.slice(i)).join('/');
    };
    // «(kardiologia Δ07 σ. 14)»: a link whatever course the text belongs to. A course or lecture that is not there leaves «(Δ07 σ. 14)».
    function linkNamed(text, courses, base) {
      const known = (lec, n) => Number(n) >= 1 && (!lec.pages || Number(n) <= lec.pages);
      return String(text).replace(NAMED_REF, (m, slug, num, list) => {
        const c = courses.find(x => x.slug === slug), lec = c && (c.lectures || []).find(x => Number(x.number) === Number(num));
        if (!lec) return '(Δ' + pad(Number(num), 2) + ' σ. ' + list.trim() + ')';
        return '(' + list.replace(/\d+/g, n => known(lec, n) ? '[Δ' + lec.number + ' σ. ' + Number(n) + '](' + relTo(base, lec.path + '/slides/' + slideName(lec, n)) + ')' : 'σ. ' + Number(n)) + ')';
      });
    }
    function linkRefs(text, c, l, forCourse) {
      const known = (lec, n) => Number(n) >= 1 && (!lec.pages || Number(n) <= lec.pages);
      const other = (num, list) => {
        const lec = (c.lectures || []).find(x => Number(x.number) === Number(num));
        if (!lec) return null;
        const prefix = l && !forCourse ? '../' + lec.slug + '/' : 'lectures/' + lec.slug + '/';
        return list.replace(/\d+/g, n => known(lec, n) ? '[Δ' + lec.number + ' σ. ' + Number(n) + '](' + prefix + 'slides/' + slideName(lec, n) + ')' : 'σ. ' + Number(n));
      };
      let out = String(text).replace(/\(Δ\s*(\d+)[\s,]*σ\.\s*(\d[\d\s,–-]*)\)/g, (m, num, list) => { const r = other(num, list); return r === null ? m : '(' + r + ')'; });
      if (l) out = out.replace(/\(σ\.\s*(\d[\d\s,–-]*)\)/g, (m, list) => '(' + list.replace(/\d+/g, n => known(l, n)
        ? '[' + (forCourse ? 'Δ' + l.number + ' ' : '') + 'σ. ' + Number(n) + '](' + (forCourse ? 'lectures/' + l.slug + '/' : '') + 'slides/' + slideName(l, n) + ')' : 'σ. ' + Number(n)) + ')');
      return out;
    }
    // where: { course, lecture? } for a text of one course, { courses: 'all' } for one that spans courses (only references
    // that name their course become links there), nothing for a text whose references lead nowhere.
    async function whereOf(where) {
      const all = await library();
      if (where && where.courses === 'all' && !where.course) return { c: null, l: null, all: all, base: all.length ? all[0].path.replace(/\/[^/]*$/, '') + '/outline.md' : 'library.json' };
      if (!where || !where.course) return { c: null, l: null, all: null, base: 'library.json' };
      if (where.lecture) { const f = await findLecture(where.course, where.lecture); return { c: f.c, l: f.l, all: all, base: f.l.path + '/notes.md' }; }
      const c = await findCourse(where.course);
      return { c: c, l: null, all: all, base: c.path + '/outline.md' };
    }
    // A reference that names its course is a link wherever links are made, and never shows the folder name: with no place given it becomes plain «(Δ07 σ. 14)».
    const unNamed = text => String(text).replace(NAMED_REF, (m, slug, num, list) => '(Δ' + pad(Number(num), 2) + ' σ. ' + list.trim() + ')');
    const linked = (text, w) => { const t = w.c ? linkRefs(apart(text), w.c, w.l, false) : apart(text); return w.all ? linkNamed(t, w.all, w.base) : unNamed(t); };

    // ----- Asking Claude: only inside a job, which states its bound and can be stopped -----
    const GONE = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'];
    function askError(e, j) {
      const code = e && e.code;
      if (code === 'cancelled' || (j.signal.aborted && !(e && e.said))) return fail('cancelled', j.stopped ? SAID.error.cancelled : '', { text: e && e.text, stopped: !!j.stopped, left: leaving.signal.aborted });
      const E = SAID.error;
      const said = code === 'rate_limited' ? (e.reason === 'usage_limit' ? E.usage_limit : E.rate_limited)
        : GONE.includes(code) ? E.unavailable : code === 'prompt_too_large' ? E.prompt_too_large : code === 'session_expired' ? E.session_expired
        : code === 'images_unavailable' || code === 'image_rejected' ? E.image : code === 'refused' || code === 'empty_completion' ? E.refused : E.failed;
      return fail(GONE.includes(code) ? 'unavailable' : code || 'failed', said, { text: code === 'refused' ? undefined : e && e.text, reason: e && e.reason, cause: e });
    }
    function job(opts) {
      if (o.quiet) throw breach('quiet_ask', 'a summary hook may not ask Claude');
      const max = opts && isInt(opts.requests) && opts.requests >= 0 ? opts.requests : null;
      if (max === null) throw breach('bad_value', 'ctx.job needs { requests: a whole number }');
      const ctl = new AbortController(), watchers = [];
      const j = { max: max, asked: 0, stopped: false, ended: false, signal: ctl.signal, atMost: !!opts.atMost, step: '' };
      const changed = () => { for (const fn of watchers) { try { fn(j); } catch (e) { console.error(e); } } };
      const onLeave = () => ctl.abort();
      leaving.signal.addEventListener('abort', onLeave);
      if (leaving.signal.aborted) ctl.abort();
      j.onChange = fn => { watchers.push(fn); };
      j.say = text => { j.step = String(text || ''); changed(); };
      j.stop = () => { if (j.ended) return; j.stopped = true; ctl.abort(); changed(); };
      j.end = () => { if (j.ended) return; j.ended = true; jobs.delete(j); leaving.signal.removeEventListener('abort', onLeave); changed(); };
      j.ask = async (input, ao) => {
        ao = ao || {};
        if (j.ended) throw breach('job_ended', 'a request after the job ended');
        if (ctl.signal.aborted) throw askError({ code: 'cancelled' }, j);
        if (j.asked >= j.max) throw Object.assign(breach('over_budget', 'request ' + (j.asked + 1) + ' of a job that said ' + j.max), { said: SAID.error.over_budget });
        if (!backend.canAsk) throw fail('unavailable', SAID.error.unavailable);
        const rules = ao.rules === false ? '' : backend.rules + '\n\n';
        let turns;
        if (str(input)) turns = [{ role: 'user', content: rules + input }];
        else if (Array.isArray(input) && input.length && input.every(t => t && (t.role === 'user' || t.role === 'assistant') && str(t.content))) turns = input.map((t, i) => ({ role: t.role, content: i === 0 ? rules + t.content : t.content }));
        else throw breach('bad_value', 'ask needs a text or a list of { role, content } turns');
        const so = { cache: false, signal: ctl.signal };
        if (ao.onText) so.onText = p => { if (!ctl.signal.aborted) { try { ao.onText(p.text); } catch (e) { console.error(e); } } };
        if (ao.images && ao.images.length) { if (!ao.images.every(b => b instanceof Blob)) throw breach('bad_value', 'images are Blobs (ctx.imageBlob)'); so.images = ao.images.slice(); }
        j.asked += 1; changed();
        try {
          const res = await backend.sample(turns.length === 1 ? turns[0].content : turns, so);
          if (ctl.signal.aborted) throw { code: 'cancelled', text: res && res.text };
          return { text: String(res.text), truncated: !!res.truncated };
        } catch (e) { throw askError(e, j); }
      };
      j.askJson = async (input, ao) => {
        const res = await j.ask(input, ao);
        if (res.truncated) throw fail('truncated', SAID.error.truncated, { text: res.text });
        let value;
        try {
          const m = /```(?:json)?\s*([\s\S]*?)```/.exec(res.text), t = m ? m[1] : res.text, a = t.search(/[[{]/), z = Math.max(t.lastIndexOf('}'), t.lastIndexOf(']'));
          if (a < 0 || z < a) throw new Error('no JSON');
          value = JSON.parse(t.slice(a, z + 1));
          if (ao && ao.check && !ao.check(value)) throw new Error('not the form asked for');
        } catch (e) { throw fail('invalid_json', SAID.error.invalid_json, { text: res.text }); }
        return value;
      };
      jobs.add(j);
      return j;
    }

    // ----- What every module draws the same way -----
    const ui = {
      node: node,
      styles(css) {
        const sid = 'm-style-' + id;
        if (document.getElementById(sid)) return;
        for (const sel of String(css).replace(/\/\*[\s\S]*?\*\//g, '').replace(/@media[^{]*\{/g, '').split('}').map(r => r.split('{')[0].trim()).filter(Boolean)) {
          for (const one of sel.split(',')) if (!one.trim().startsWith('.m-' + id)) throw breach('bad_style', 'every selector starts with .m-' + id + ': ' + one.trim());
        }
        document.head.append(node('style', { id: sid, text: css }));
      },
      // Markdown from his files or from Claude, as a safe block. where: { course, lecture } so that references open the slide.
      md(text, where) {
        const box = node('div', { class: 'm-md' });
        whereOf(where).then(w => {
          if (leaving.signal.aborted) return;
          box.append(backend.markdown(linked(text, w), w.base));
        }).catch(() => { box.append(node('pre', { text: String(text), style: 'white-space:pre-wrap;font:inherit' })); });
        return box;
      },
      slideRef(ref, label) {
        const text = label || (ref.lecture !== undefined ? 'σ. ' + Number(ref.n) : 'Εικόνα');
        return node('button', { class: 'm-ref', type: 'button', text: text, 'aria-label': (ref.lecture !== undefined ? 'Διαφάνεια ' + Number(ref.n) : 'Εικόνα') + ': άνοιγμα δίπλα', on: { click: () => { openSlide(Object.assign({ label: text }, ref)).catch(() => {}); } } });
      },
      outside(text, where) { return node('div', { class: 'm-outside' }, [node('b', { text: SAID.outside }), ui.md(String(text).replace(/^\s*(?:\*\*)?Εκτός του υλικού σου:(?:\*\*)?\s*/, ''), where)]); },
      aiOnly(text, where) { return node('div', { class: 'm-ai' }, [node('b', { text: SAID.aiOnly }), ui.md(String(text).replace(/^\s*(?:\*\*)?Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο:?(?:\*\*)?\s*/, ''), where)]); },
      budgetLine(n, atMost) { return node('p', { class: 'm-budget', text: SAID.budget(n, atMost) }); },
      stopButton(j) {
        const b = node('button', { class: 'quiet m-stop', type: 'button', text: SAID.stop, on: { click: () => j.stop() } });
        j.onChange(() => { if (j.ended || j.stopped) b.disabled = true; });
        return b;
      },
      errorLine(e) { return node('p', { class: 'error', role: 'alert', text: say(e) }); },
      // The whole of a step that asks Claude: the line that says how many requests, the button, «Διακοπή», what it is doing, what went wrong.
      runner(r) {
        let requests = r.requests, atMost = !!r.atMost, running = null, off = '';
        const line = ui.budgetLine(requests, atMost), status = node('p', { class: 'note m-step', role: 'status' }), err = node('p', { class: 'error', role: 'alert' });
        const go = node('button', { class: r.quiet ? 'quiet' : 'primary', type: 'button', text: r.label }), slot = node('span', { class: 'm-stop-slot' });
        const sync = () => { go.disabled = !!running || !!off || (requests > 0 && !backend.canAsk); line.textContent = requests > 0 && !backend.canAsk ? SAID.noAsk : SAID.budget(requests, atMost); if (off && !running) status.textContent = off; };
        go.addEventListener('click', async () => {
          if (running || go.disabled) return;
          const j = running = job({ requests: requests, atMost: atMost });
          err.textContent = ''; status.textContent = requests > 0 ? SAID.waiting : '';
          j.onChange(() => { if (!j.ended && !j.stopped) status.textContent = j.step || (j.max > 1 && j.asked ? SAID.progress(j.asked, j.max) : SAID.waiting); });
          slot.append(ui.stopButton(j)); sync();
          try {
            const done = await r.start(j);
            status.textContent = str(done) ? done : '';
          } catch (e) {
            status.textContent = '';
            if (!leaving.signal.aborted) err.textContent = e && e.code === 'cancelled' && !j.stopped ? '' : say(e);
            if (!(e && e.code)) console.error(e);
          } finally { j.end(); running = null; slot.textContent = ''; sync(); }
        });
        sync();
        return {
          el: node('div', { class: 'm-run' }, [line, node('div', { class: 'row' }, [go, slot]), status, err]),
          setRequests(n, most) { requests = n; atMost = !!most; sync(); },
          setEnabled(on, why) { off = on ? '' : (why || ' '); if (on && !running) status.textContent = ''; sync(); },
          setLabel(text) { if (str(text) && text.trim()) go.textContent = text; },
          get running() { return !!running; },
        };
      },
      exporter(doc) {
        const holder = node('span', { class: 'm-exp' });
        exportDoc(doc).then(d => {
          if (leaving.signal.aborted) return;
          if (backend.exporter) { holder.append(backend.exporter(d)); return; }
          const said = node('span', { class: 'note', role: 'status' }), pop = node('div', { class: 'pop', hidden: true });
          const open = node('button', { class: 'tab', type: 'button', text: 'Εξαγωγή', 'aria-haspopup': 'true', 'aria-expanded': 'false', on: { click: () => { pop.hidden = !pop.hidden; open.setAttribute('aria-expanded', String(!pop.hidden)); said.textContent = ''; } } });
          const choice = (label, act) => pop.append(node('button', { type: 'button', text: label, on: { click: () => { said.textContent = ''; Promise.resolve().then(act).then(t => { said.textContent = t || ''; }, e => { said.textContent = 'Δεν έγινε: ' + String((e && e.message) || e); }); } } }));
          choice('Εκτύπωση ή PDF', () => backend.print(d).then(() => ''));
          choice('Αποθήκευση ως αρχείο', () => backend.download(d.name, 'html', d.md).then(SAID.saved));
          choice('Αρχείο Markdown', () => backend.download(d.name, 'md', d.md).then(SAID.saved));
          choice('Αντιγραφή κειμένου', () => backend.copy(plain(d.md)).then(() => SAID.copied));
          pop.append(said);
          holder.append(node('span', { class: 'm-pop' }, [open, pop]));
        }).catch(() => {});
        return holder;
      },
    };
    async function exportDoc(doc) {
      if (!doc || !str(doc.title) || !str(doc.md)) throw breach('bad_value', 'an export needs { title, md }');
      const w = await whereOf(doc.where);
      return { title: doc.title, name: latin(doc.name || doc.title) || 'meleti', md: linked(doc.md, w), base: w.base };
    }
    function say(e) { return (e && str(e.said) && e.said) || (e && e.code === 'cancelled' ? '' : SAID.error.other); }

    // ----- «Τι κρατάω»: one more entry in learnings.md (docs/formats.md). The page is read first and never rebuilt. -----
    const KEEP_HEAD = { answers: '## Απαντήσεις που κράτησα', hard: '## Με δυσκόλεψε', star: '## Με αστέρι' };
    async function keep(k) {
      const head = KEEP_HEAD[(k && k.section) || 'answers'];
      if (!k || !str(k.course) || !head || !str(k.text) || !k.text.trim()) throw breach('bad_value', 'keep needs { course, text } and a section of answers, hard or star');
      const w = await whereOf({ course: k.course, lecture: k.lecture }), file = w.c.path + '/learnings.md', day = today();
      const one = s => String(s).replace(/\s+/g, ' ').trim();
      const linked = linkNamed(linkRefs(k.text.trim(), w.c, w.l, true), w.all, file);
      let entry;
      if (head === KEEP_HEAD.answers) {
        const lines = linked.replace(/[ \t]*((?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):)/g, '\n$1').split(/\n+/).map(s => s.replace(/^#+\s*/, '').trim()).filter(Boolean);
        entry = '- (' + day + ') **' + one(k.title || 'Από την εξάσκηση') + '** — ' + lines.join('\n  ').replace(/\n  ((?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):)/g, '\n\n  $1') + '\n';
      } else if (head === KEEP_HEAD.hard) {
        // «Με δυσκόλεψε» keeps the lines and the lists of the text: every line after the first is indented under the entry, a list
        // item stays a list item, and an «Εκτός του υλικού σου:» part is a paragraph of its own, as under «Απαντήσεις που κράτησα».
        const lines = [];
        for (const raw of linked.replace(/\r/g, '').replace(/[ \t]*((?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):)/g, '\n$1').split('\n')) {
          const dent = (/^[ \t]*/.exec(raw)[0].replace(/\t/g, '  ').length >> 1) << 1, body = raw.trim().replace(/^#+\s*/, '').replace(/[ \t]+/g, ' ');
          if (body) lines.push({ dent: Math.min(dent, 6), text: body, list: /^(?:[-*•]|\d+[.)])\s+/.test(body) });
        }
        const first = lines.length && !lines[0].list ? lines.shift().text : '';
        entry = '- (' + day + ') ' + (k.title ? one(k.title) + (first || !lines.length ? ' — ' : '') : '') + first + '\n'
          + lines.map((x, i) => {
            // an empty line stands before a labelled paragraph, and before plain text that follows a list (it is not part of the last item)
            const apartLine = /^(?:\*\*)?(?:Εκτός του υλικού σου|Μόνο (?:AI|ΑΙ), μη επιβεβαιωμένο):/.test(x.text) || (!x.list && i > 0 && lines[i - 1].list);
            return (apartLine ? '\n' : '') + '  ' + ' '.repeat(x.list ? x.dent : 0) + x.text.replace(/^[*•]\s+/, '- ') + '\n';
          }).join('');
      } else entry = '- ★ (' + day + ') ' + (k.title ? one(k.title) + ' — ' : '') + one(linked) + '\n';
      let md = await readAt(file, 'learnings.md');
      if (md === null) md = '# Τι κρατάω: ' + w.c.title + '\n\n';
      const at = md.search(new RegExp('^' + head.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*$', 'm'));
      if (at < 0) md = md.replace(/\s*$/, '\n\n') + head + '\n' + entry;
      else { const end = md.indexOf('\n', at), cut = end < 0 ? md.length : end + 1; md = md.slice(0, cut) + (end < 0 ? '\n' : '') + entry + md.slice(cut); }
      try { await backend.fs.write(file, md); } catch (e) { throw fail('write_failed', SAID.error.write_failed('learnings.md'), { file: 'learnings.md', cause: e }); }
      known.set(file, 'written');
    }

    // ----- An added PDF or photo as page images among the module's own files -----
    async function pagesFrom(file, into) {
      if (!(file instanceof Blob) || !into || !str(into.course) || !str(into.folder)) throw breach('bad_value', 'pagesFrom needs a File and { course, folder }');
      const folder = dataName(into.folder), base = await dataPath(into.course, folder), kind = ext(file.name || '') || (/pdf$/.test(file.type) ? 'pdf' : (file.type.split('/')[1] || ''));
      const there = (await data.list(into.course, { under: folder })).filter(n => /\/p\d+\.(png|jpg|webp)$/.test(n));
      if (kind === 'pdf' || file.type === 'application/pdf') {
        if (there.length || known.get(base + '/source.pdf') === 'written') throw fail('exists', SAID.error.other, { message: 'the folder ' + folder + ' already has pages' });
        await data.writeBlob(into.course, folder + '/source.pdf', file);
        let made;
        // A tool that fails leaves no half-made folder behind: what was just written goes to the Trash.
        const undo = async () => { try { await backend.fs.trash(base); } catch (e2) { /* it stays; the next try uses another folder */ } known.delete(base + '/source.pdf'); };
        try { made = await backend.pdfPages(base + '/source.pdf', base); } catch (e) { await undo(); throw fail('pages_failed', SAID.error.pages_failed, { cause: e }); }
        const pages = (await data.list(into.course, { under: folder })).filter(n => /\/p\d+\.png$/.test(n));
        if (!pages.length || (made && made.pages && made.pages !== pages.length)) { await undo(); throw fail('pages_failed', SAID.error.pages_failed); }
        for (const p of pages) known.set(await dataPath(into.course, p), 'written');
        return { pages: pages, source: folder + '/source.pdf' };
      }
      const e = kind === 'jpeg' ? 'jpg' : kind;
      if (!['png', 'jpg', 'webp'].includes(e)) throw fail('unsupported', SAID.error.unsupported);
      const next = there.reduce((m, n) => Math.max(m, Number(/\/p(\d+)\./.exec(n)[1])), 0) + 1, name = folder + '/p' + pad(next, 3) + '.' + e;
      await data.writeBlob(into.course, name, file);
      return { pages: there.concat([name]).sort(), source: null, added: name };
    }

    // ----- The shared formats -----
    const sharedRead = async (course, kind, from) => {
      const v = await data.readJson(course, SHARED_FILE[kind], { from: from });
      if (v === null) return null;
      if (!v || v.format !== FORMAT[kind] || !Array.isArray(v[kind === 'results' ? 'sessions' : kind])) throw fail('malformed', SAID.error.malformed(SHARED_FILE[kind]), { file: SHARED_FILE[kind] });
      return v;
    };
    const checked = (kind, list) => { for (const item of list) { const bad = validate(kind, item); if (bad.length) throw breach('bad_value', kind + ' ' + ((item && item.id) || '') + ': ' + bad.join('; ')); } return list; };
    const shared = {
      async questions(course, from) { const v = await sharedRead(course, 'questions', from || id); return v ? v.questions.filter(q => !validate('question', q).length) : []; },
      async saveQuestions(course, list, opts) {
        checked('question', list);
        await sharedRead(course, 'questions', id);
        const out = await data.updateJson(course, SHARED_FILE.questions, old => {
          const have = old && !(opts && opts.replace) ? old.questions.filter(q => !list.some(n => n.id === q.id)) : [];
          return { format: FORMAT.questions, course: course, updated: today(), questions: have.concat(list) };
        });
        return out.questions.length;
      },
      async results(course, from) {
        const c = await findCourse(course);
        let mods = [from];
        if (!from) { try { mods = (await backend.fs.list(c.path + '/practice')).filter(e => e.dir).map(e => e.name).sort(); } catch (e) { throw fail('unreadable', SAID.error.unreadable('practice'), { file: 'practice', cause: e }); } }
        const out = [];
        for (const m of mods) { const v = await sharedRead(course, 'results', m); if (v) for (const s of v.sessions) if (!validate('session', s).length) out.push(s); }
        return out.sort((a, b) => a.when < b.when ? -1 : a.when > b.when ? 1 : 0);
      },
      async addSession(course, session) {
        await sharedRead(course, 'results', id);
        let made = null;
        await data.updateJson(course, SHARED_FILE.results, old => {
          const sessions = old ? old.sessions.slice() : [];
          made = Object.assign({ id: 's-' + stamp().replace(/[:T]/g, '-') + '-' + (sessions.length + 1), module: id, when: stamp(), lecture: null }, session, { module: id });
          checked('session', [made]);
          return { format: FORMAT.results, module: id, course: course, sessions: sessions.concat([made]).slice(-RESULTS_MOST) };
        });
        return made;
      },
      async marks(course) { const v = await sharedRead(course, 'marks', OWNER.marks); return v ? v.marks.filter(m => !validate('mark', m).length) : []; },
      async saveMarks(course, marks) {
        if (id !== OWNER.marks) throw breach('not_owner', 'only the marks module writes marks.json');
        checked('mark', marks);
        await sharedRead(course, 'marks', id);
        await data.updateJson(course, SHARED_FILE.marks, () => ({ format: FORMAT.marks, course: course, updated: today(), marks: marks }));
      },
      async exams(course) { const v = await sharedRead(course, 'exams', OWNER.exams); return v ? v.exams.filter(x => !validate('exam', x).length).sort((a, b) => a.date < b.date ? -1 : 1) : []; },
      async saveExams(course, exams) {
        if (id !== OWNER.exams) throw breach('not_owner', 'only the plan module writes exams.json');
        checked('exam', exams);
        await sharedRead(course, 'exams', id);
        await data.updateJson(course, SHARED_FILE.exams, () => ({ format: FORMAT.exams, course: course, updated: today(), exams: exams }));
      },
      validate: validate,
    };

    function today() { const d = backend.now(); return d.getFullYear() + '-' + pad(d.getMonth() + 1, 2) + '-' + pad(d.getDate(), 2); }
    function stamp() { const d = backend.now(); return today() + 'T' + pad(d.getHours(), 2) + ':' + pad(d.getMinutes(), 2); }
    const LOCAL = 'med-study-m-' + id;
    const localAll = () => { try { return JSON.parse(backend.storage.getItem(LOCAL)) || {}; } catch (e) { return {}; } };

    const ctx = {
      version: VERSION,
      moduleId: id,
      signal: leaving.signal,
      get canAsk() { return !!backend.canAsk && !o.quiet; },
      onLeave(fn) { if (leaving.signal.aborted) { try { fn(); } catch (e) { console.error(e); } } else cleanups.push(fn); },
      now: () => new Date(backend.now().getTime()),
      today: today,
      // the library
      async courses() { return (await library()).map(publicCourse); },
      async courseFile(course, name) { if (!COURSE_FILES[name]) throw breach('bad_name', 'courseFile: ' + name); return readAt((await findCourse(course)).path + '/' + COURSE_FILES[name], COURSE_FILES[name]); },
      async lectureFile(course, lecture, name) { if (!LECTURE_FILES[name]) throw breach('bad_name', 'lectureFile: ' + name); return readAt((await findLecture(course, lecture)).l.path + '/' + LECTURE_FILES[name], LECTURE_FILES[name]); },
      async xrayFile(course, xray) { const x = ((await findCourse(course)).xrays || []).find(k => k.slug === xray); return x ? readAt(x.path + '/read.md', 'read.md') : null; },
      async slides(course, lecture) { const md = await ctx.lectureFile(course, lecture, 'digest'); return md === null ? [] : parseDigest(md).slides; },
      async glossary(course) { const md = await ctx.courseFile(course, 'glossary'); return md === null ? [] : parseGlossary(md); },
      async courseFacts(course) { const md = await ctx.courseFile(course, 'course'); return parseCourse(md === null ? '' : md); },
      // pictures
      imageUrl: imageUrl, imageBlob: imageBlob, openSlide: openSlide,
      // asking
      job: job,
      limits: async () => { try { const l = await backend.limits(); return { maxPromptBytes: (l && l.maxPromptBytes) || 262144, images: (l && l.images) || null }; } catch (e) { return { maxPromptBytes: 262144, images: null }; } },
      // his own page, files out, navigation
      keep: keep,
      async download(d) {
        if (!d || !str(d.text) || !['md', 'txt', 'tsv', 'csv', 'json', 'html'].includes(d.ext)) throw breach('bad_value', 'download needs { name, ext: md | txt | tsv | csv | json | html, text }');
        try { return await backend.download(latin(d.name) || 'meleti', d.ext, d.text); } catch (e) { throw fail('write_failed', SAID.error.write_failed((latin(d.name) || 'meleti') + '.' + d.ext), { cause: e }); }
      },
      async print(doc) { return backend.print(await exportDoc(doc)); },
      copy: text => backend.copy(String(text)),
      go(target) { if (!target || !['home', 'course', 'lecture'].includes(target.kind)) throw breach('bad_value', 'go needs { kind: home | course | lecture }'); backend.go(JSON.parse(JSON.stringify(target))); },
      pagesFrom: pagesFrom,
      data: data, shared: shared, ui: ui, say: say, SAID: SAID,
      text: { plain: plain, fit: fit, bytes: utf8, latin: latin, refs: refsIn, sections: sections, apart: apart, cardLine: cardLine },
      local: {
        get(key) { const v = localAll()[key]; return v === undefined ? null : v; },
        set(key, value) { try { const all = localAll(); if (value === null || value === undefined) delete all[key]; else all[key] = value; backend.storage.setItem(LOCAL, JSON.stringify(all)); } catch (e) { /* storage unavailable: it lasts for this view only */ } },
      },
    };
    Object.freeze(ctx.text); Object.freeze(ctx.local); Object.freeze(data); Object.freeze(shared); Object.freeze(ui); Object.freeze(ctx);

    return {
      ctx: ctx,
      jobs: jobs,
      leave() {
        if (leaving.signal.aborted) return;
        leaving.abort();
        for (const j of [...jobs]) j.end();
        for (const fn of cleanups.splice(0)) { try { fn(); } catch (e) { console.error(e); } }
        for (const u of urls.values()) URL.revokeObjectURL(u);
        urls.clear();
      },
    };
  }

  window.StudyCtx = { version: VERSION, create: create, validate: validate, SAID: SAID, FORMAT: FORMAT, parse: { digest: parseDigest, glossary: parseGlossary, course: parseCourse, sections: sections } };
})();
