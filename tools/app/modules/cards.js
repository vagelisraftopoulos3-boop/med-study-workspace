// cards.js: the module «Κάρτες» of the study app (flashcards). It reaches the app only through ctx (INTERFACE.md).
//
// What it does:
//   - makes cards for one lecture or a whole course with requests to Claude that he starts (the number of requests is
//     on screen before the press; no answer is asked to hold more than PER cards, so each one is short and is saved
//     as it arrives), only from the words of the slides of his digest, each card with the slides it comes from. What
//     comes back is checked in code before anything is saved;
//   - review: front, flip, «Δεν το ήξερα» / «Δύσκολα» / «Το ήξερα»; five spaced boxes decide when a card is due again;
//   - edit, delete, «Αυτή η κάρτα είναι λάθος» with a reason;
//   - a tab-separated file for Anki through ctx.download.
//
// Data files (docs/cards.md has the full description), both in my/courses/<course>/practice/cards/:
//   deck.json     format "study-cards/1": { format, course, updated, cards: [{ id, lecture, slides: [n], front, back,
//                 outside?, origin: 'ai', made, edited?, box: 1..5, due: 'YYYY-MM-DD', seen, last, lastOutcome?,
//                 wrong?: { reason, when } }], removed?: [{ lecture, front, when }] }
//   results.json  the shared results format (study-results/1): one session for each review, kind 'review'.
(function () {
  'use strict';
  const ID = 'cards';
  const FORMAT = 'study-cards/1';
  const DECK = 'deck.json';
  const DATE = /^\d{4}-\d{2}-\d{2}$/;
  const STEPS = [1, 3, 7, 14, 30];        // days until a card that he knew comes back, by the box it moves into (1..5)
  const MOST = 40, USUAL = 10;            // cards he may ask for in one step
  const PER = 12;                         // cards asked for in one request: a short answer comes sooner and is not cut
  const FRONT_MOST = 400, BACK_MOST = 900, WHY_MOST = 300;
  const REMOVED_MOST = 300;               // questions of deleted cards the file remembers, so that they are not made again
  const KEEP_FREE = 24000;                // bytes of a request left free for the app's rules and the answer (INTERFACE.md, section 5)
  const TASK_ROOM = 13000;                // bytes kept for the task text (about 6000 with every rule), the glossary rows and the lists of cards he has or deleted
  const HAVE_ROOM = 2500, GONE_ROOM = 1000, TERMS_ROOM = 2000;
  // The questions of the cards he has are named in a request so that they are not made again. Written by Claude a
  // question is about 100 characters (170 bytes), so HAVE_ROOM holds about fourteen: where a request has room to
  // spare (a lecture that fits whole in one request has plenty) the list may grow up to HAVE_MOST.
  const HAVE_MOST = 12000;
  const SAME_BACK = 20;                   // characters an answer needs before "the same answer from the same slides" means "the same card"

  const CSS = [
    '.m-cards .box { margin: 0; }',
    '.m-cards-main { display: flex; flex-direction: column; gap: 14px; }',
    '.m-cards-session { display: flex; flex-direction: column; gap: 12px; }',
    '.m-cards-counts { margin: 0; }',
    '.m-cards .card .m-cards-bad { color: var(--warn); }',
    '.m-cards-count { width: 6.5em; }',
    '.m-cards-pick { margin: 0; }',
    '.m-cards-face { min-height: 170px; justify-content: center; gap: 14px; }',
    '.m-cards-front { font-family: var(--font-display); font-size: 21px; line-height: 1.35; margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.m-cards-back { border-top: 1px solid var(--line); padding-top: 12px; display: flex; flex-direction: column; gap: 8px; }',
    '.m-cards-back:focus-visible { outline: 2px solid var(--accent); outline-offset: 6px; border-radius: 4px; }',
    '.m-cards-session .error:empty { display: none; }',
    '.m-cards-text { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.m-cards-after { display: flex; flex-direction: column; gap: 8px; }',
    '.m-cards-after p { margin: 0; }',
    '.m-cards-rate button { flex: 1 1 150px; min-height: 46px; }',
    '.m-cards-list { display: flex; flex-direction: column; gap: 10px; }',
    '.m-cards-list .sec { margin: 12px 0 0; }',
    '.m-cards-item { display: flex; flex-direction: column; gap: 6px; }',
    '.m-cards-head { display: flex; flex-direction: column; gap: 6px; }',
    '.m-cards-item p { margin: 0; }',
    '.m-cards-q { font-weight: 600; white-space: pre-wrap; overflow-wrap: anywhere; }',
    '.m-cards-form { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--line); padding-top: 8px; }',
    '.m-cards-form:empty { display: none; }',
    '.m-cards-form p { margin: 0; }',
    '.m-cards-form .error:empty { display: none; }',
    '.m-cards-form label { font-size: 14px; color: var(--ink-soft); }',
    '.m-cards-area { min-height: 64px; resize: vertical; }',
    '.m-cards-said:empty { display: none; }',
    '@media (max-width: 820px) { .m-cards-front { font-size: 19px; } }',
  ].join('\n');

  // ----- words -----
  const nCards = n => n === 1 ? '1 κάρτα' : n + ' κάρτες';
  const nSlides = n => n === 1 ? '1 διαφάνεια' : n + ' διαφάνειες';
  const inDays = n => n === 1 ? 'αύριο' : 'σε ' + n + ' ημέρες';
  const IMPORT = 'Στο Anki: Αρχείο → Εισαγωγή (File → Import) και διάλεξε το αρχείο. Οι στήλες είναι ερώτηση, απάντηση και ετικέτες (μάθημα, διάλεξη), με διαχωριστικό Tab. Αν δεις «<br>» μέσα σε απάντηση, ενεργοποίησε στην εισαγωγή το «Allow HTML in fields».';
  const SPACING = 'Όσες δεν ήξερες ξανάρχονται την επόμενη μέρα· όσες ήξερες, όλο και πιο αραιά (σε 3, 7, 14 και 30 ημέρες). Τίποτα δεν σου το θυμίζει: το βλέπεις όταν ανοίγεις εδώ.';
  const LABELS = { right: 'Το ήξερα', partly: 'Δύσκολα', wrong: 'Δεν το ήξερα' };

  // ----- days (the current time comes only from ctx.now) -----
  const iso = d => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const dayFrom = (ctx, days) => { const d = ctx.now(); d.setDate(d.getDate() + days); return iso(d); };
  // A day as he reads it, or '' for anything that is not a day (a file edited by hand, or written by a later version).
  const sayDate = day => typeof day === 'string' && DATE.test(day) ? Number(day.slice(8)) + '/' + Number(day.slice(5, 7)) + '/' + day.slice(0, 4) : '';
  const dated = day => sayDate(day) ? ' (' + sayDate(day) + ')' : '';
  const sayDay = (ctx, day) => day <= ctx.today() ? 'σήμερα' : day === dayFrom(ctx, 1) ? 'αύριο' : 'στις ' + sayDate(day);

  // ----- text -----
  const oneLine = s => String(s).replace(/\s+/g, ' ').trim();
  const tidy = s => String(s).replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  const fold = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  // Two fronts are "the same card" when they differ only in case, accents, spaces and punctuation.
  const same = s => fold(s).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  // Two cards of one lecture with the same answer from the same slides are one card, however the question is worded.
  // Very short answers are left alone: two different questions of a slide may share a word or a number.
  // (Found with the first real answers: asked again without being told, Claude made «Ποιοι τύποι μυοκαρδιοπαθειών…»
  // beside «Ποιες μορφές μυοκαρδιοπάθειας…», with the same five lines as the answer.)
  const sameAnswer = (lecture, slides, back) => { const k = same(back); return k.length >= SAME_BACK ? lecture + '|' + slides.slice().sort((a, b) => a - b).join(',') + '|' + k : ''; };
  const answersOf = cards => new Set(cards.filter(isCard).map(c => sameAnswer(c.lecture, c.slides, c.back)).filter(Boolean));
  // The three labels under which the app shows what is not from his slides. Whatever follows one of them inside an
  // answer is Claude's addition, never "what the slide says".
  const LABEL = '(?:\\*\\*)?(?:Εκτός του υλικού σου|↳\\s*Επεξήγηση|Μόνο (?:AI|ΑΙ),? μη επιβεβαιωμένο)(?:\\*\\*)?\\s*:?(?:\\*\\*)?\\s*';
  const ANY_LABEL = new RegExp(LABEL), ALL_LABELS = new RegExp(LABEL, 'g'), LEAD_LABEL = new RegExp('^\\s*' + LABEL);
  const LOOSE = /εκτός\s+(?:του\s+)?υλικού/i;           // "(εκτός υλικού)" and the like, written in other words
  // An answer as two parts: what stands as the slide's, and what it says itself that it added.
  function apartOf(text) {
    let own = String(text), added = '';
    const at = own.search(ANY_LABEL);
    if (at >= 0) { added = own.slice(at).replace(ALL_LABELS, ' ').trim(); own = own.slice(0, at).trim(); }
    const loose = own.search(LOOSE);
    if (loose >= 0) {                                    // the whole sentence that says so goes with the additions
      const before = /^[\s\S]*(?:\n|[.;·!?]\s)/.exec(own.slice(0, loose)), start = before ? before[0].length : 0;
      added = [own.slice(start).trim(), added].filter(Boolean).join('\n');
      own = own.slice(0, start).trim();
    }
    return { own: own, added: added };
  }
  // Markdown and slide references that Claude wrote into a plain-text field.
  const unmark = s => String(s).replace(/\*\*([^*\n]+)\*\*/g, '$1').replace(/__([^_\n]+)__/g, '$1').replace(/`([^`\n]+)`/g, '$1')
    .replace(/^[ \t]*#{1,6}[ \t]*/gm, '').replace(/^[ \t]*[-*•][ \t]+/gm, '• ');
  const noRefs = s => String(s).replace(/[ \t]*\((?:Δ\s*\d+[\s,]*)?σ\.\s*\d[\d\s,–-]*\)/g, '');
  // What a card shows: its answer, and apart from it everything that is not from the slide (the field «outside», and
  // anything inside the answer that stands under one of the labels, whoever wrote it there).
  function shown(card) {
    const p = apartOf(card.back);
    return { back: p.own, outside: [p.added, typeof card.outside === 'string' ? card.outside.replace(LEAD_LABEL, '').trim() : ''].filter(Boolean).join('\n\n') };
  }

  // ----- the deck -----
  const isDeck = v => !!v && typeof v === 'object' && !Array.isArray(v) && v.format === FORMAT && Array.isArray(v.cards);
  const isCard = c => !!c && typeof c === 'object' && typeof c.id === 'string' && /^[a-z0-9][a-z0-9-]*$/.test(c.id) && typeof c.lecture === 'string'
    && Array.isArray(c.slides) && c.slides.length > 0 && c.slides.every(n => Number.isInteger(n) && n >= 1)
    && typeof c.front === 'string' && !!c.front.trim() && typeof c.back === 'string' && !!c.back.trim()
    && Number.isInteger(c.box) && c.box >= 1 && c.box <= STEPS.length && typeof c.due === 'string' && DATE.test(c.due);
  const isGone = r => !!r && typeof r === 'object' && typeof r.front === 'string' && !!r.front.trim();
  // Anything under «wrong» keeps a card out of reviews; only a mark of the known shape has a reason to show.
  const live = c => !c.wrong;
  const whyWrong = c => c.wrong && typeof c.wrong === 'object' && typeof c.wrong.reason === 'string' ? c.wrong.reason : '';
  const malformed = ctx => Object.assign(new Error('malformed: ' + DECK), { code: 'malformed', file: DECK,
    said: ctx.SAID.error && ctx.SAID.error.malformed ? ctx.SAID.error.malformed(DECK) : 'Το αρχείο «' + DECK + '» δεν έχει τη μορφή που περιμένει η εφαρμογή, γι’ αυτό δεν άλλαξε τίποτα.' });
  // Missing: an empty deck. There but unreadable, not JSON, or not a deck: it throws, and nothing is written.
  async function readDeck(ctx, course) {
    const v = await ctx.data.readJson(course, DECK);
    if (v === null) return { cards: [], removed: [] };
    if (!isDeck(v)) throw malformed(ctx);
    return { cards: v.cards.filter(isCard), removed: Array.isArray(v.removed) ? v.removed.filter(isGone) : [] };
  }
  // Changes to one file never overlap: each read-change-write starts when the one before it has ended. Without this,
  // two changes that start close together (his edit and a job saving its cards) both read the old file and the second
  // write undoes the first. Only promises in flight are held here; nothing of his is kept between views.
  const turns = new Map();
  function serial(key, work) {
    const run = (turns.get(key) || Promise.resolve()).then(work);
    const tail = run.catch(() => {});
    turns.set(key, tail);
    tail.then(() => { if (turns.get(key) === tail) turns.delete(key); });
    return run;
  }
  // The one way the deck is written: in its turn, the file is read again at that moment, and entries this code does
  // not understand are left exactly as they are. change(cards, removed) returns the new list of cards, or null for
  // "write nothing"; it may add to `removed` (the questions of cards he deleted).
  function changeDeck(ctx, course, change) {
    return serial(course + '/' + DECK, () => ctx.data.updateJson(course, DECK, old => {
      if (old !== null && !isDeck(old)) throw malformed(ctx);
      const deck = old || { format: FORMAT, course: course, updated: ctx.today(), cards: [] };
      const removed = Array.isArray(deck.removed) ? deck.removed.slice() : [], had = removed.length;
      const cards = change(deck.cards.slice(), removed);
      if (!cards) return undefined;
      const next = Object.assign({}, deck, { updated: ctx.today(), cards: cards });
      if (removed.length !== had) next.removed = removed.slice(-REMOVED_MOST);
      return next;
    }));
  }
  // What a rating does to a card. Box k comes back after STEPS[k - 1] days. A card looked at before its day («Δες τες
  // όλες τώρα») is not moved further away by «Το ήξερα», and «Δύσκολα» can only bring it nearer: going through the
  // whole deck before an exam must not push every card a box up.
  function after(ctx, card, outcome) {
    const box = Math.min(STEPS.length, Math.max(1, card.box || 1)), early = typeof card.due === 'string' && card.due > ctx.today();
    if (outcome === 'wrong') return { box: 1, days: 1, due: dayFrom(ctx, 1), kept: false };
    if (outcome === 'partly') {
      const days = Math.max(1, Math.floor(STEPS[box - 1] / 2)), due = dayFrom(ctx, days);
      return early && card.due <= due ? { box: box, days: null, due: card.due, kept: true } : { box: box, days: days, due: due, kept: false };
    }
    if (early) return { box: box, days: null, due: card.due, kept: true };
    const to = Math.min(STEPS.length, box + 1);
    return { box: to, days: STEPS[to - 1], due: dayFrom(ctx, STEPS[to - 1]), kept: false };
  }

  // ----- what the cards may be made from -----
  // Only the words of a slide. Slides that are titles, diagnostic images, unreadable (slide.unreadable: the digest records
  // that they could not be read; a remark of whoever read the slide does not count, and goes along as a remark), marked
  // by him as outside the exam, or that have a picture and no words of their own are left out (the description of a picture in the digest
  // was written by the reader, not by the slide, so no card is built on it and it is not sent).
  // The slide's own words. Where a slide has none, the reader of the digest leaves a dash or one remark in parentheses
  // («(καμία λέξη εκτός από το υποσέλιδο)»): that is not text of the slide.
  const wordsOf = s => { const t = String(s.text || '').trim(); return /^[—–\-\s]*$/.test(t) || /^\([^()\n]*\)$/.test(t) ? '' : t; };
  function sift(lec, slides, marks) {
    const mine = marks.filter(m => m.lecture === lec.slug);
    const skip = new Set(mine.filter(m => m.kind === 'skip').map(m => m.slide)), sos = new Set(mine.filter(m => m.kind === 'sos').map(m => m.slide));
    const use = [], out = { unclear: 0, film: 0, skip: 0, picture: 0 };
    for (const s of slides) {
      if (!Number.isInteger(s.n) || s.n < 1 || (lec.pages && s.n > lec.pages) || s.kind === 'title') continue;
      if (skip.has(s.n)) out.skip += 1;
      else if (s.film) out.film += 1;
      else if (s.unreadable) out.unclear += 1;
      else if (wordsOf(s)) use.push(s);
      else if (s.figure) out.picture += 1;
    }
    return { lec: lec, use: use, out: out, sos: use.filter(s => sos.has(s.n)).map(s => s.n) };
  }
  function leftOut(out) {
    const left = [];
    if (out.unclear) left.push(out.unclear === 1 ? '1 που δεν διαβάστηκε καλά' : out.unclear + ' που δεν διαβάστηκαν καλά');
    if (out.film) left.push(out.film === 1 ? '1 διαγνωστική εικόνα' : out.film + ' διαγνωστικές εικόνες');
    if (out.picture) left.push(out.picture === 1 ? '1 που έχει μόνο εικόνα, χωρίς δικό της κείμενο' : out.picture + ' που έχουν μόνο εικόνα, χωρίς δικό τους κείμενο');
    if (out.skip) left.push(out.skip === 1 ? '1 που σημείωσες εσύ «Εκτός ύλης»' : out.skip + ' που σημείωσες εσύ «Εκτός ύλης»');
    return left;
  }
  // Share a whole number among weights (all above zero), largest remainders first.
  function share(total, weights) {
    const sum = weights.reduce((a, b) => a + b, 0), raw = weights.map(w => total * w / sum), out = raw.map(Math.floor);
    let left = total - out.reduce((a, b) => a + b, 0);
    const order = raw.map((r, i) => [r - Math.floor(r), i]).sort((a, b) => b[0] - a[0] || a[1] - b[1]);
    for (let k = 0; left > 0; k += 1, left -= 1) out[order[k % order.length][1]] += 1;
    return out;
  }
  const READ_NOTE = 'Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): ';
  const block = s => '### σ. ' + s.n + '\n' + wordsOf(s) + (s.remark ? '\n' + READ_NOTE + oneLine(s.remark).slice(0, 400) : '');
  // The requests one press will make. A lecture is cut where its slides do not fit in one request, and again so that
  // no request is asked for more than PER cards: the slides are shared among the requests, never sent twice.
  function plan(ctx, sifted, count, room) {
    const from = sifted.filter(x => x.use.length), parts = [];
    if (!from.length || !(count >= 1)) return parts;
    // The slides he marked SOS weigh more when the cards are shared out: a lecture (or a run of slides) that has them gets more of the cards.
    const SOS_WEIGHT = 2;
    const perLecture = share(count, from.map(x => x.use.length + SOS_WEIGHT * x.sos.length));
    from.forEach((x, i) => {
      if (!perLecture[i]) return;
      const groups = [[]];
      let size = 0;
      for (const s of x.use) {
        const text = ctx.text.fit(block(s), room), bytes = ctx.text.bytes(text) + 2;
        if (size + bytes > room && groups[groups.length - 1].length) { groups.push([]); size = 0; }
        groups[groups.length - 1].push({ n: s.n, text: text, noted: !!s.remark });
        size += bytes;
      }
      const perGroup = share(perLecture[i], groups.map(g => g.length + SOS_WEIGHT * g.filter(s => x.sos.includes(s.n)).length));
      groups.forEach((g, k) => {
        if (!perGroup[k]) return;
        const pieces = Math.min(g.length, Math.ceil(perGroup[k] / PER)), each = share(perGroup[k], new Array(pieces).fill(1));
        let at = 0;
        each.forEach((n, j) => {
          const slides = g.slice(at, at + Math.ceil((g.length - at) / (pieces - j)));
          at += slides.length;
          parts.push({ lec: x.lec, slides: slides, count: n, big: groups.length > 1, sos: x.sos.filter(m => slides.some(s => s.n === m)) });
        });
      });
    });
    return parts;
  }
  // The rows of his glossary whose term stands in the slides that are sent: his own Greek for a term (and his
  // corrections) is the authority, so Claude is told it.
  function termsFor(glossary, text) {
    const low = fold(text), rows = [];
    let size = 0;
    for (const g of glossary) {
      const latin = oneLine(g.latin || ''), greek = oneLine(g.greek || '');
      if (!latin) continue;
      const hit = latin.split(/[\/()·;]+/).map(s => s.trim()).filter(Boolean).some(p => /^[A-Z][A-Z0-9-]{1,7}$/.test(p)
        ? new RegExp('(?:^|[^A-Za-z0-9])' + p + '(?:$|[^A-Za-z0-9])').test(text) : p.length >= 4 && low.includes(fold(p)))
        || (greek.length >= 5 && low.includes(fold(greek)));
      if (!hit) continue;
      const row = '- ' + latin + ' → ' + (greek || 'δεν έχει ελληνική απόδοση· κράτησέ το όπως είναι');
      size += row.length * 2 + 1;
      if (size > TERMS_ROOM) break;
      rows.push(row);
    }
    return rows;
  }
  // The request for one piece. The app's common rules go in front of it (job.ask adds them). most: the bytes the
  // request itself may be (what a request may hold, less KEEP_FREE).
  function request(ctx, course, part, deck, glossary, most) {
    const L = part.lec, numbers = part.slides.map(s => s.n).join(', '), material = part.slides.map(s => s.text).join('\n\n');
    const old = deck.cards.filter(c => c.lecture === L.slug).map(c => '- ' + oneLine(c.front));
    const gone = deck.removed.filter(r => !r.lecture || r.lecture === L.slug).map(r => '- ' + oneLine(r.front));
    const terms = termsFor(glossary, material);
    const out = ['## Υλικό: διαφάνειες της διάλεξης ' + L.number + ' «' + L.title + '» του μαθήματος «' + course.title + '»', '', material, ''];
    if (terms.length) out.push('## Όροι από το γλωσσάρι του μαθήματος (όρος της διαφάνειας → ελληνική απόδοση)', terms.join('\n'), '');
    out.push(
      '## Τι ζητάω',
      'Φτιάξε ' + (part.count === 1 ? '1 κάρτα μελέτης (flashcard)' : part.count + ' κάρτες μελέτης (flashcards)') + ' για επανάληψη, ΜΟΝΟ από τις διαφάνειες που δόθηκαν παραπάνω (σ. ' + numbers + ').',
      '',
      'Κανόνες για κάθε κάρτα:',
      // 1: «(έως πέντε στοιχεία)» stood here, and the first real answer took it for a limit: it made no card from the lists of
      // seven to twelve items (εκλυτικά αίτια, κλινική εικόνα, διάγνωση) and cut a list of six into «ποια άλλα τρία…».
      '1. Ελέγχει ένα πράγμα που αξίζει να το θυμάται για καιρό: ορισμό, κριτήριο, ταξινόμηση, αριθμό, αίτια, κλινική εικόνα, εξετάσεις, θεραπεία. Μια λίστα της διαφάνειας μετρά ως ένα πράγμα και μπαίνει ολόκληρη σε μία κάρτα, ακόμη κι αν είναι μακριά (έως δώδεκα περίπου στοιχεία): μην την αφήνεις έξω επειδή είναι μακριά και μην τη μοιράζεις σε κάρτες του τύπου «ποια άλλα…». Σε πίνακα ή σχήμα με πολλά μέρη, ένα πράγμα είναι ένα μέρος που στέκεται μόνο του (μία γραμμή, μία κατηγορία), όχι ολόκληρος ο πίνακας.',
      // 2: the first real answer asked about the slide («τι γράφει ο πίνακας…», «ποια γράφονται ως…»), which says nothing in Anki.
      '2. Το «front» είναι ερώτηση στα ελληνικά με μία σαφή απάντηση. Στέκεται μόνη της, γιατί ο φοιτητής θα τη διαβάζει χωρίς τη διαφάνεια μπροστά του: ονομάζει το θέμα για το οποίο ρωτά και δεν μιλά για τη διαφάνεια ή για τον πίνακά της (όχι «τι γράφει η διαφάνεια», «τι έχει ο πίνακας», «ποια γράφονται»). Όχι ερωτήσεις ναι/όχι, όχι «τι γνωρίζεις για…».',
      // 3: the rule said only what to do with a term, so the first real answers left whole English lines as they were
      // («Diuretics — Reduce fluid volume», «Hypertension») and mixed the two languages inside a phrase («Καρδιακή ανεπάρκεια με
      // Preserved or/ normal κλάσμα εξώθησης»). The workspace writes Greek and gives the term of the slide in parentheses
      // (the example is not from cardiology on purpose: it must not be taken for material).
      '3. Το «back» είναι η απάντηση, σύντομη (ποτέ πάνω από ' + (BACK_MOST - 100) + ' χαρακτήρες), και περιέχει μόνο ό,τι γράφει η διαφάνεια. Γράφεται κι αυτό στα ελληνικά: ό,τι η διαφάνεια γράφει στα αγγλικά το αποδίδεις πιστά στα ελληνικά, χωρίς να προσθέσεις ή να αλλάξεις τίποτα. Για ιατρικό όρο που η διαφάνεια γράφει στα αγγλικά ή στα λατινικά γράψε τον ελληνικό όρο και δίπλα του, σε παρένθεση, τον όρο όπως τον γράφει η διαφάνεια, π.χ. «οξεία παγκρεατίτιδα (acute pancreatitis)»: '
        + (terms.length ? 'αν ο όρος είναι στο γλωσσάρι παραπάνω, την απόδοση του γλωσσαριού· αλλιώς τον ελληνικό όρο που γράφουν οι ίδιες οι διαφάνειες ή τον καθιερωμένο ελληνικό όρο. '
          : 'τον ελληνικό όρο που γράφουν οι ίδιες οι διαφάνειες ή τον καθιερωμένο ελληνικό όρο. ')
        + 'Όρο για τον οποίο δεν ξέρεις καθιερωμένο ελληνικό όρο κράτησέ τον όπως τον γράφει η διαφάνεια· μην επινοείς μετάφραση. Συντομογραφίες (ΗΚΓ, EF, NYHA) μένουν όπως τις γράφει η διαφάνεια. Στα αγγλικά μένουν μόνο τέτοιοι όροι και συντομογραφίες, όχι οι υπόλοιπες λέξεις μιας φράσης. Τα ίδια ισχύουν για τους όρους στο «front».',
      '4. Το «slides» έχει τους αριθμούς των διαφανειών από τις οποίες βγαίνει η απάντηση: τουλάχιστον έναν, και μόνο από τους αριθμούς που δόθηκαν παραπάνω. Κάρτα χωρίς τέτοια παραπομπή απορρίπτεται. Μη γράφεις τον αριθμό της διαφάνειας μέσα στο «front» ή στο «back».',
      '5. Ό,τι δεν το γράφει η διαφάνεια δεν μπαίνει ούτε στο «front» ούτε στο «back», ούτε ως «↳ Επεξήγηση». Αν κρίνεις ότι χρειάζεται μια τέτοια διευκρίνιση, γράψ’ τη μόνο στο προαιρετικό πεδίο «outside» της κάρτας· θα φανεί χωριστά, ως «Εκτός του υλικού σου:». Κάρτα που η ίδια η ερώτησή της είναι εκτός των διαφανειών απορρίπτεται.',
      '6. Όχι δύο κάρτες για το ίδιο πράγμα.',
      '7. Αν οι διαφάνειες δεν φτάνουν για τόσες καλές κάρτες, δώσε λιγότερες· μη γεμίζεις με αδύναμες.',
      '8. Απλό κείμενο, χωρίς Markdown (όχι **, όχι #). Σε απάντηση με πολλά στοιχεία, ένα στοιχείο σε κάθε γραμμή.');
    let rule = 9;
    if (part.sos.length) { out.push(rule + '. Ο φοιτητής έχει σημειώσει ο ίδιος αυτές τις διαφάνειες: σ. ' + part.sos.join(', ') + '. Φτιάξε πρώτα κάρτες από αυτές, όσο δίνουν καλή κάρτα, και μετά από τις υπόλοιπες.'); rule += 1; }
    if (part.slides.some(s => s.noted)) out.push(rule + '. Η «Σημείωση ανάγνωσης» κάτω από μια διαφάνεια είναι παρατήρηση για το πώς διαβάστηκε και όχι κείμενό της: μη φτιάχνεις κάρτα από αυτήν και μη στηρίζεις κάρτα σε κάτι που η σημείωση λέει ότι δεν φαίνεται καθαρά.');
    const end = ['', 'Απάντησε ΜΟΝΟ με JSON, χωρίς κανένα άλλο κείμενο πριν ή μετά, ακριβώς σε αυτή τη μορφή (το "outside" μόνο σε κάρτα που το χρειάζεται):',
      '{"cards": [{"front": "ερώτηση", "back": "απάντηση", "slides": [' + part.slides[0].n + ']}]}'];
    // The cards he has: HAVE_ROOM is always kept for them (the plan counts on it); what the request has to spare beyond
    // that is theirs too, up to HAVE_MOST, so that a second and a third press are told every card, not the first fourteen.
    const spare = (most || 0) - ctx.text.bytes(out.concat(end).join('\n')) - GONE_ROOM - 400;
    if (old.length) out.push('', 'Υπάρχουν ήδη κάρτες με αυτές τις ερωτήσεις· μην τις ξαναφτιάξεις:', ctx.text.fit(old.join('\n'), Math.max(HAVE_ROOM, Math.min(HAVE_MOST, spare))));
    if (gone.length) out.push('', 'Κάρτες με αυτές τις ερωτήσεις τις έσβησε ο φοιτητής· μην τις ξαναφτιάξεις:', ctx.text.fit(gone.join('\n'), GONE_ROOM));
    return out.concat(end).join('\n');
  }
  // The answer is never trusted: every card is checked, and what does not pass is counted by reason.
  const noBad = () => ({ empty: 0, slide: 0, same: 0, gone: 0, long: 0, outside: 0, extra: 0 });
  const badTotal = bad => Object.keys(bad).reduce((a, k) => a + bad[k], 0);
  function vet(raw, part, taken, gone, want, answers) {
    const allowed = new Set(part.slides.map(s => s.n)), good = [], bad = noBad();
    // When more cards came than were asked for, the ones on slides he marked SOS are the ones kept first.
    const onSos = c => !!c && Array.isArray(c.slides) && c.slides.some(n => part.sos.includes(Number(n)));
    for (const c of raw.filter(onSos).concat(raw.filter(c => !onSos(c)))) {
      if (good.length >= want) { bad.extra += 1; continue; }
      if (!c || typeof c !== 'object' || typeof c.front !== 'string' || typeof c.back !== 'string') { bad.empty += 1; continue; }
      // A question that carries one of the labels is itself not from his slides: it cannot be a card "from your slides".
      if (ANY_LABEL.test(c.front) || LOOSE.test(c.front)) { bad.outside += 1; continue; }
      const front = oneLine(noRefs(unmark(oneLine(c.front)))).replace(/^[#\s]+/, '');
      const parts = apartOf(tidy(c.back));                 // what Claude added inside the answer goes where it belongs
      const back = tidy(noRefs(unmark(parts.own)));
      const outside = tidy(unmark([parts.added, typeof c.outside === 'string' ? tidy(c.outside).replace(ALL_LABELS, ' ') : ''].filter(Boolean).join('\n')));
      if (!front || !back) { if (front && parts.added) bad.outside += 1; else bad.empty += 1; continue; }
      if (front.length > FRONT_MOST || back.length > BACK_MOST || outside.length > BACK_MOST) { bad.long += 1; continue; }
      const slides = Array.isArray(c.slides) ? c.slides.map(n => typeof n === 'string' && /^\d+$/.test(n) ? Number(n) : n) : [];
      if (!slides.length || !slides.every(n => Number.isInteger(n) && allowed.has(n))) { bad.slide += 1; continue; }
      const key = same(front), from = [...new Set(slides)].sort((a, b) => a - b), answer = sameAnswer(part.lec.slug, from, back);
      if (key && gone.has(key)) { bad.gone += 1; continue; }
      // The same question, or the same answer from the same slides under another question (a card he has, or one of this answer).
      if (!key || taken.has(key) || (answer && answers.has(answer))) { bad.same += 1; continue; }
      taken.add(key);
      if (answer) answers.add(answer);
      good.push({ front: front, back: back, outside: outside, slides: from });
    }
    return { good: good, bad: bad };
  }
  function dropped(bad) {
    const total = badTotal(bad), why = [];
    if (!total) return '';
    if (bad.slide) why.push(bad.slide + ' χωρίς παραπομπή σε διαφάνεια από όσες δόθηκαν');
    if (bad.same) why.push(bad.same === 1 ? '1 ίδια με άλλη κάρτα' : bad.same + ' ίδιες με άλλη κάρτα');
    if (bad.gone) why.push(bad.gone === 1 ? '1 ίδια με κάρτα που έσβησες' : bad.gone + ' ίδιες με κάρτες που έσβησες');
    if (bad.outside) why.push(bad.outside === 1 ? '1 που δεν βγαίνει από τις διαφάνειές σου' : bad.outside + ' που δεν βγαίνουν από τις διαφάνειές σου');
    if (bad.empty) why.push(bad.empty + ' με κενή ερώτηση ή απάντηση');
    if (bad.long) why.push(bad.long === 1 ? '1 πολύ μεγάλη' : bad.long + ' πολύ μεγάλες');
    if (bad.extra) why.push(bad.extra + ' παραπάνω από όσες ζήτησες');
    return (total === 1 ? '1 κάρτα της απάντησης δεν κρατήθηκε: ' : total + ' κάρτες της απάντησης δεν κρατήθηκαν: ') + why.join(', ') + '.';
  }
  function stamp(ctx, good, lec, ids) {
    const day = ctx.today(), number = String(lec.number || '').replace(/[^0-9a-z]/g, '') || '00';
    return good.map(g => {
      let k = 1, id;
      do { id = 'c-' + day.replace(/-/g, '') + '-' + number + '-' + String(g.slides[0]).padStart(3, '0') + '-' + k; k += 1; } while (ids.has(id));
      ids.add(id);
      const card = { id: id, lecture: lec.slug, slides: g.slides, front: g.front, back: g.back };
      if (g.outside) card.outside = g.outside;
      return Object.assign(card, { origin: 'ai', made: day, box: 1, due: day, seen: 0, last: null });
    });
  }

  // ----- Anki: front, back (with its source), tags; one card a line, tabs between -----
  // The fields are HTML (#html:true), with every character of the card escaped: a line break of an answer stays a
  // line break (<br>), nothing a card holds is read by Anki as markup, a quote cannot open a quoted field, and a
  // question that starts with # is not taken for a comment line and dropped.
  function ankiText(cards, course) {
    const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/#/g, '&#35;');
    const cell = s => esc(String(s).replace(/\r/g, '').replace(/[\t ]+/g, ' ').replace(/ ?\n ?/g, '\n').trim()).replace(/\n+/g, '<br>');
    const tag = s => String(s).trim().replace(/[\s"#]+/g, '_');
    const rows = ['#separator:tab', '#html:true', '#tags column:3'];
    for (const c of cards) {
      const lec = course.lectures.find(l => l.slug === c.lecture), where = 'Δ' + (lec ? lec.number : ''), s = shown(c);
      // The source follows a one-line answer on its line; under an answer of several lines it has a line of its own, so
      // that it is not read as part of the last item («unclassified (Καρδιολογία Δ01 σ. 14)»).
      const back = cell((s.back ? s.back + (s.back.includes('\n') ? '\n' : ' ') : '') + '(' + course.title + (lec ? ' ' + where : '') + ' σ. ' + c.slides.join(', ') + ')')
        + (s.outside ? '<br>' + cell('Εκτός του υλικού σου: ' + s.outside) : '');
      rows.push([cell(c.front), back, tag(course.title) + (lec ? ' ' + tag(course.title) + '::' + tag(where + ' ' + lec.title) : '')].join('\t'));
    }
    return rows.join('\n') + '\n';
  }

  // The day can change while a view stays open. When the window is looked at again (an event, never a timer), what
  // is "for today" is worked out anew.
  function onNewDay(ctx, again) {
    let day = ctx.today();
    const wake = () => { if (ctx.signal.aborted || document.hidden || ctx.today() === day) return; day = ctx.today(); again(); };
    window.addEventListener('focus', wake);
    document.addEventListener('visibilitychange', wake);
    ctx.onLeave(() => { window.removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); });
  }

  // ----- home: every course, with what is due today -----
  async function home(el, ctx) {
    const n = ctx.ui.node;
    el.append(n('h1', { text: 'Κάρτες' }), n('p', { class: 'sub', text: 'Οι κάρτες σου ανά μάθημα, και πόσες είναι για σήμερα.' }));
    let courses;
    try { courses = await ctx.courses(); } catch (e) { el.append(ctx.ui.errorLine(e)); return; }
    if (ctx.signal.aborted) return;
    if (!courses.length) { el.append(n('p', { class: 'empty', text: 'Δεν υπάρχουν ακόμη μαθήματα στον φάκελό σου. Οι κάρτες φτιάχνονται από διαλέξεις που έχουν διαβαστεί.' })); return; }
    const grid = n('div', { class: 'cards' });
    let turn = 0;
    const fill = async () => {
      const mine = turn += 1, today = ctx.today(), made = [];
      for (const c of courses) {
        let line, bad = false;
        try {
          const cards = (await readDeck(ctx, c.slug)).cards.filter(live), due = cards.filter(k => k.due <= today).length;
          line = cards.length ? (due ? nCards(due) + ' για σήμερα' : 'Καμία για σήμερα') + ' · ' + cards.length + ' συνολικά'
            : c.lectures.some(l => l.hasDigest) ? 'Δεν έχει κάρτες ακόμη' : 'Καμία διάλεξη διαβασμένη ακόμη';
        } catch (e) { line = ctx.say(e); bad = true; }
        if (ctx.signal.aborted || mine !== turn) return;
        made.push(n('button', { class: 'card', type: 'button', on: { click: () => ctx.go({ module: ID, kind: 'course', course: c.slug }) } },
          [n('b', { text: c.title }), n('span', { class: bad ? 'm-cards-bad' : null, text: line })]));
      }
      const held = grid.contains(document.activeElement) ? [...grid.children].indexOf(document.activeElement) : -1;
      grid.replaceChildren(...made);
      if (held >= 0 && made[held]) made[held].focus();
    };
    el.append(grid, n('p', { class: 'note', text: SPACING }));
    onNewDay(ctx, fill);
    await fill();
  }

  // ----- a course or a lecture: review, new cards, the list, the file for Anki -----
  async function study(el, ctx, place) {
    const n = ctx.ui.node, slug = place.course, only = place.kind === 'lecture' ? place.lecture : null;
    let course;
    try { course = (await ctx.courses()).find(c => c.slug === slug); } catch (e) { el.append(n('h1', { text: 'Κάρτες' }), ctx.ui.errorLine(e)); return; }
    if (ctx.signal.aborted) return;
    if (!course) { el.append(n('h1', { text: 'Κάρτες' }), n('p', { class: 'empty', text: 'Αυτό το μάθημα δεν υπάρχει πια στον φάκελό σου.' })); return; }
    const lecture = only ? course.lectures.find(l => l.slug === only) : null;
    if (only && !lecture) { el.append(n('h1', { text: 'Κάρτες' }), n('p', { class: 'empty', text: 'Αυτή η διάλεξη δεν υπάρχει πια στον φάκελό σου.' })); return; }
    el.append(n('h1', { text: 'Κάρτες: ' + (lecture ? lecture.title : course.title) }),
      n('p', { class: 'sub', text: lecture ? 'Διάλεξη ' + lecture.number + ' · ' + course.title : 'Όλες οι διαλέξεις του μαθήματος' }));
    const where = c => ({ course: slug, lecture: c.lecture });
    // A card on a slide he marked SOS carries the label of his own mark, in the list and in the review.
    const SOS_LABEL = 'SOS · το σημείωσες εσύ';
    const isSos = c => marks.some(m => m.kind === 'sos' && m.lecture === c.lecture && c.slides.includes(m.slide));
    const lectureOf = c => course.lectures.find(l => l.slug === c.lecture) || null;
    const inScope = c => !only || c.lecture === only;

    // The deck first. When it cannot be read nothing here may write it, so nothing else is offered.
    let deck;
    try { deck = await readDeck(ctx, slug); }
    catch (e) { if (!ctx.signal.aborted) el.append(ctx.ui.errorLine(e), n('p', { class: 'note', text: 'Οι κάρτες σου δεν πειράχτηκαν. Όσο το αρχείο δεν διαβάζεται, εδώ δεν γίνεται τίποτα που θα το άλλαζε.' })); return; }

    // His material: the slides of every lecture that has been read, his own marks from the lecture hall, his glossary.
    let marks = [], marksSaid = '', glossary = [], termsSaid = '';
    try { marks = await ctx.shared.marks(slug); } catch (e) { marksSaid = 'Τα σημάδια σου από το αμφιθέατρο δεν διαβάστηκαν, γι’ αυτό δεν λαμβάνονται υπόψη εδώ.'; }
    try { glossary = await ctx.glossary(slug); } catch (e) { termsSaid = 'Το γλωσσάρι του μαθήματος δεν διαβάστηκε, γι’ αυτό οι όροι του δεν θα σταλούν μαζί με τις διαφάνειες.'; }
    const sifted = [], unread = [], failed = [];
    for (const l of (lecture ? [lecture] : course.lectures)) {
      if (!l.hasDigest) { unread.push(l); continue; }
      try { sifted.push(sift(l, await ctx.slides(slug, l.slug), marks)); } catch (e) { failed.push(ctx.say(e)); }
    }
    const limits = await ctx.limits();
    if (ctx.signal.aborted) return;
    const room = Math.max(4000, limits.maxPromptBytes - KEEP_FREE - TASK_ROOM);

    const state = { cards: deck.cards, making: false, fresh: new Set() };
    const mine = () => state.cards.filter(inScope);
    const dueNow = () => { const t = ctx.today(); return mine().filter(c => live(c) && c.due <= t); };
    const main = n('div', { class: 'm-cards-main' }), session = n('div', { class: 'm-cards-session', hidden: true });
    el.append(main, session);

    // ----- review -----
    const counts = n('p', { class: 'm-cards-counts', role: 'status' });
    const reviewNote = n('p', { class: 'note' });
    const reviewBtn = n('button', { class: 'quiet', type: 'button', on: { click: () => begin(dueNow()) } });
    const allBtn = n('button', { class: 'quiet', type: 'button', on: { click: () => begin(mine().filter(live)) } });
    const noAsk = ctx.ui.budgetLine(0);
    main.append(n('div', { class: 'box' }, [n('h2', { text: 'Επανάληψη' }), counts, n('div', { class: 'row' }, [reviewBtn, allBtn]), reviewNote, noAsk]));

    // ----- new cards -----
    const makeBox = n('div', { class: 'box' }, [n('h2', { text: 'Νέες κάρτες' })]);
    main.append(makeBox);
    const usable = sifted.filter(x => x.use.length);
    let parts = [], scope = only || 'all';
    if (!only) { const kept = ctx.local.get('scope-' + slug); if (kept && usable.some(x => x.lec.slug === kept)) scope = kept; }
    const madeSaid = n('p', { class: 'note m-cards-said', role: 'status' });
    let run = null, makeBtn = null;
    if (lecture && !lecture.hasDigest) makeBox.append(n('p', { class: 'empty', text: 'Αυτή η διάλεξη δεν έχει διαβαστεί ακόμη, γι’ αυτό δεν υπάρχει υλικό για εξάσκηση.' }));
    else if (!usable.length) {
      // Why nothing can be made, by its real reason: slides that were left out are not slides "without text".
      const out = { unclear: 0, film: 0, skip: 0, picture: 0 };
      for (const x of sifted) for (const k in out) out[k] += x.out[k];
      const left = leftOut(out);
      makeBox.append(n('p', { class: 'empty', text: failed.length ? failed[0]
        : left.length ? 'Καμία διαφάνεια δεν μπαίνει σε κάρτες: ' + left.join(', ') + '.'
          : sifted.length ? 'Οι διαφάνειες που έχουν διαβαστεί δεν έχουν κείμενο από το οποίο να βγαίνουν κάρτες.'
            : !course.lectures.length ? 'Αυτό το μάθημα δεν έχει ακόμη διαλέξεις, γι’ αυτό δεν υπάρχει υλικό για κάρτες.'
              : 'Καμία διάλεξη αυτού του μαθήματος δεν έχει διαβαστεί ακόμη, γι’ αυτό δεν υπάρχει υλικό για κάρτες.' }));
      if (!failed.length && left.length && marksSaid) makeBox.append(n('p', { class: 'note', text: marksSaid }));
    } else {
      const planLine = n('p', { class: 'note', role: 'status' }), outLine = n('p', { class: 'note' });
      const countIn = n('input', { class: 'field m-cards-count', id: 'm-cards-count', type: 'number', min: '1', max: String(MOST), step: '1', value: String(USUAL), inputmode: 'numeric' });
      const tabs = n('div', { class: 'tabs m-cards-pick', role: 'group', 'aria-label': 'Από πού να γίνουν οι κάρτες' });
      const choose = to => { scope = to; ctx.local.set('scope-' + slug, to === 'all' ? null : to); for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.scope === scope)); replan(); };
      if (!only) {
        tabs.append(n('button', { class: 'tab', type: 'button', 'data-scope': 'all', 'aria-pressed': String(scope === 'all'), text: 'Όλο το μάθημα', on: { click: () => choose('all') } }));
        for (const l of course.lectures) {
          const can = usable.some(x => x.lec.slug === l.slug);
          tabs.append(n('button', { class: 'tab', type: 'button', 'data-scope': l.slug, 'aria-pressed': String(scope === l.slug), disabled: !can, title: l.title,
            'aria-label': 'Διάλεξη ' + l.number + ': ' + l.title + (can ? '' : ' (δεν μπαίνει)'), text: 'Δ' + l.number, on: { click: () => choose(l.slug) } }));
        }
        makeBox.append(tabs);
      }
      makeBox.append(n('div', { class: 'row' }, [n('label', { for: 'm-cards-count', text: 'Πόσες κάρτες' }), countIn]), planLine, outLine);
      if (unread.length && !only) makeBox.append(n('p', { class: 'note', text: (unread.length === 1 ? 'Η Δ' + unread[0].number + ' δεν έχει διαβαστεί ακόμη' : 'Οι ' + unread.map(l => 'Δ' + l.number).join(', ') + ' δεν έχουν διαβαστεί ακόμη') + ', γι’ αυτό δεν ' + (unread.length === 1 ? 'μπαίνει.' : 'μπαίνουν.') }));
      for (const line of failed) makeBox.append(n('p', { class: 'error', role: 'alert', text: line }));
      if (marksSaid) makeBox.append(n('p', { class: 'note', text: marksSaid }));
      if (termsSaid) makeBox.append(n('p', { class: 'note', text: termsSaid }));
      makeBox.append(n('p', { class: 'note', text: 'Οι κάρτες γράφονται μόνο από τις διαφάνειές σου και καθεμία δείχνει τη διαφάνειά της. Ό,τι γυρίσει το Claude ελέγχεται πριν κρατηθεί.' }));

      run = ctx.ui.runner({ label: 'Φτιάξε κάρτες', requests: 0, quiet: mine().length > 0, start: async job => {
        const todo = parts.slice(), bad = noBad(), asked = todo.reduce((a, p) => a + p.count, 0);
        let made = 0;
        state.making = true; madeSaid.textContent = '';
        try {
          for (let i = 0; i < todo.length; i += 1) {
            const p = todo[i];
            const step = todo.length > 1 ? 'Αίτημα ' + (i + 1) + ' από ' + todo.length + ': κάρτες από τη Δ' + p.lec.number + '…' : 'Το Claude γράφει τις κάρτες της Δ' + p.lec.number + '…';
            job.say(step);
            const now = await readDeck(ctx, slug);                 // unreadable: it stops here, before anything is asked
            if (ctx.signal.aborted) { state.making = false; return ''; }       // he left while the file was being read: nothing is asked
            state.cards = now.cards; draw();                       // what the requests before this one made is in the list already
            let writing = 0;
            const answer = await job.askJson(request(ctx, course, p, now, glossary, limits.maxPromptBytes - KEEP_FREE), {
              check: v => !!v && typeof v === 'object' && Array.isArray(v.cards),
              // As the answer is written he sees how far it is, instead of one still line.
              onText: text => { const k = Math.min(p.count, (String(text).match(/"front"\s*:/g) || []).length); if (k > writing) { writing = k; job.say(step + ' Γράφεται η κάρτα ' + k + ' από ' + p.count + '.'); } },
            });
            const checked = vet(answer.cards, p, new Set(now.cards.map(c => same(c.front))), new Set(now.removed.map(r => same(r.front))), p.count, answersOf(now.cards));
            for (const k in bad) bad[k] += checked.bad[k];
            if (!checked.good.length) continue;
            // Saved as each answer arrives, so that a stop or a failure later keeps what was already made. The check
            // against the cards he has is made again on the file as it is at that moment.
            let fresh = [];
            await changeDeck(ctx, slug, cards => {
              const taken = new Set(cards.filter(isCard).map(c => same(c.front))), answers = answersOf(cards), ids = new Set(cards.map(c => c && c.id).filter(Boolean));
              const good = checked.good.filter(g => {
                const key = same(g.front), answer = sameAnswer(p.lec.slug, g.slides, g.back);
                if (taken.has(key) || (answer && answers.has(answer))) { bad.same += 1; return false; }
                taken.add(key);
                if (answer) answers.add(answer);
                return true;
              });
              if (!good.length) return null;
              fresh = stamp(ctx, good, p.lec, ids);
              return cards.concat(fresh);
            });
            made += fresh.length;
            for (const f of fresh) state.fresh.add(f.id);
          }
        } catch (e) {
          state.making = false;
          if (!ctx.signal.aborted) {
            await refresh();
            madeSaid.textContent = [made ? (made === 1 ? 'Η 1 κάρτα που είχε γίνει έμεινε.' : 'Οι ' + made + ' κάρτες που είχαν γίνει έμειναν.') : '', dropped(bad)].filter(Boolean).join(' ');
          }
          throw e;                                                  // the runner says it in Greek; nothing is asked again by itself
        }
        state.making = false;
        if (ctx.signal.aborted) return '';
        if (!(await refresh())) return '';
        const lost = badTotal(bad);
        // Claude was told to give fewer cards when the slides do not support more: an answer without cards is not a failure.
        if (!made && !lost) return 'Το Claude δεν έβγαλε καμία νέα κάρτα από αυτές τις διαφάνειες.';
        if (!made) throw Object.assign(new Error('no card of the answer passed the checks'), { code: 'none_passed', said: ['Καμία κάρτα της απάντησης δεν πέρασε τον έλεγχο, γι’ αυτό δεν κρατήθηκε τίποτα.', dropped(bad), 'Δοκίμασε ξανά.'].filter(Boolean).join(' ') });
        madeSaid.textContent = dropped(bad);
        listFold.open = true;
        return (made === asked ? (made === 1 ? 'Έγινε 1 κάρτα.' : 'Έγιναν ' + made + ' κάρτες.')
          : (made === 1 ? 'Έγινε 1 κάρτα' : 'Έγιναν ' + made + ' κάρτες') + ' από τις ' + asked + ' που ζήτησες' + (lost ? '.' : '· οι διαφάνειες δεν έδωσαν περισσότερες.'))
          + ' Είναι στη λίστα πιο κάτω· δες τες πριν τις εμπιστευτείς.';
      } });
      makeBtn = run.el.querySelector('.row > button');
      makeBox.append(run.el, madeSaid);

      const replan = () => {
        const count = Number(countIn.value), ok = /^\d+$/.test(countIn.value.trim()) && count >= 1 && count <= MOST;
        const chosen = usable.filter(x => scope === 'all' || x.lec.slug === scope);
        parts = ok ? plan(ctx, chosen, count, room) : [];
        run.setRequests(parts.length);
        const out = { unclear: 0, film: 0, skip: 0, picture: 0 };
        for (const x of sifted) if (scope === 'all' || x.lec.slug === scope) for (const k in out) out[k] += x.out[k];
        const left = leftOut(out);
        const sos = chosen.reduce((a, x) => a + x.sos.length, 0);
        outLine.textContent = (left.length ? 'Έμειναν έξω διαφάνειες: ' + left.join(', ') + '. ' : '') + (sos ? (sos === 1 ? 'Η 1 διαφάνεια που σημείωσες εσύ «SOS» προτιμάται.' : 'Οι ' + sos + ' διαφάνειες που σημείωσες εσύ «SOS» προτιμώνται.') : '');
        if (!ok) { planLine.textContent = ''; run.setEnabled(false, 'Γράψε πόσες κάρτες θέλεις, από 1 έως ' + MOST + '.'); return; }
        run.setEnabled(true);
        const lecs = [...new Set(parts.map(p => p.lec))], total = chosen.reduce((a, x) => a + x.use.length, 0);
        const per = l => parts.filter(p => p.lec === l).reduce((a, p) => a + p.count, 0);
        planLine.textContent = (lecs.length === 1 ? nCards(count) + ' από τη Δ' + lecs[0].number + ' «' + lecs[0].title + '», από ' + nSlides(chosen.find(x => x.lec === lecs[0]).use.length) + '.'
          : nCards(count) + ' από ' + lecs.length + ' διαλέξεις (' + nSlides(total) + '): ' + lecs.map(l => 'Δ' + l.number + ' ' + per(l)).join(' · ') + '.')
          + (parts.length <= lecs.length ? '' : parts.some(p => p.big) ? ' Το υλικό είναι μεγάλο, γι’ αυτό στέλνεται σε ' + parts.length + ' κομμάτια.'
            : ' Γίνονται σε ' + parts.length + ' αιτήματα, για να είναι σύντομη κάθε απάντηση και να σώζονται οι κάρτες όσο προχωράει.');
      };
      countIn.addEventListener('input', replan);
      replan();
    }

    // ----- the list -----
    const listSum = n('summary', {}), listBody = n('div', { class: 'm-cards-list' });
    const listFold = n('details', { class: 'fold' }, [listSum, listBody]);
    if (ctx.local.get('list')) listFold.open = true;
    listFold.addEventListener('toggle', () => { ctx.local.set('list', listFold.open ? true : null); });
    main.append(listFold);

    // ----- Anki -----
    const ankiSaid = n('span', { class: 'note', role: 'status' }), ankiNote = n('p', { class: 'note' });
    const ankiBtn = n('button', { class: 'quiet', type: 'button', text: 'Αρχείο για το Anki', on: { click: async () => {
      ankiSaid.textContent = '';
      try {
        const cards = (await readDeck(ctx, slug)).cards.filter(c => inScope(c) && live(c));
        if (!cards.length) { ankiSaid.textContent = 'Δεν υπάρχουν κάρτες για το αρχείο.'; return; }
        const name = await ctx.download({ name: 'kartes-' + slug + (lecture ? '-' + lecture.number : ''), ext: 'tsv', text: ankiText(cards, course) });
        if (!ctx.signal.aborted) ankiSaid.textContent = ctx.SAID.saved(name) + ' (' + nCards(cards.length) + ')';
      } catch (e) { if (!ctx.signal.aborted) ankiSaid.textContent = ctx.say(e); }
    } } });
    const ankiBox = n('div', { class: 'box' }, [n('h2', { text: 'Για το Anki' }), n('div', { class: 'row' }, [ankiBtn, ankiSaid]), ankiNote, n('p', { class: 'note', text: IMPORT })]);
    main.append(ankiBox);

    // One change to one card of the file. change(card, cards) returns the new card, null to take it out (its
    // question is then remembered as deleted), or { refuse: 'why' } to change nothing and say why.
    async function alter(id, change, err) {
      try {
        let found = false, refused = '';
        await changeDeck(ctx, slug, (cards, removed) => {
          const i = cards.findIndex(c => c && c.id === id);
          if (i < 0) return null;
          found = true;
          const next = change(Object.assign({}, cards[i]), cards);
          if (next && next.refuse) { refused = next.refuse; return null; }
          if (next === null) { removed.push({ lecture: cards[i].lecture, front: cards[i].front, when: ctx.today() }); cards.splice(i, 1); } else cards[i] = next;
          return cards;
        });
        if (ctx.signal.aborted) return false;
        if (!found) { err.textContent = 'Αυτή η κάρτα δεν υπάρχει πια στο αρχείο.'; return false; }
        if (refused) { err.textContent = refused; return false; }
        return true;
      } catch (e) { if (!ctx.signal.aborted) err.textContent = ctx.say(e); return false; }
    }
    // The form «Αυτή η κάρτα είναι λάθος»: the reason is his own note about the card.
    function wrongForm(card, form, done) {
      const why = n('input', { class: 'field', type: 'text', id: 'm-cards-why-' + card.id, maxlength: String(WHY_MOST) }), err = n('p', { class: 'error', role: 'alert' });
      const save = async () => {
        const reason = oneLine(why.value);
        if (!reason) { err.textContent = 'Γράψε με δυο λόγια τι είναι λάθος.'; why.focus(); return; }
        if (await alter(card.id, c => Object.assign(c, { wrong: { reason: reason.slice(0, WHY_MOST), when: ctx.today() } }), err)) done(true);
      };
      why.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); save(); } });
      form.replaceChildren(n('label', { for: why.id, text: 'Τι είναι λάθος σε αυτή την κάρτα;' }), why,
        n('p', { class: 'note', text: 'Η κάρτα μένει στη λίστα με το σημάδι σου, αλλά δεν μπαίνει στην επανάληψη ούτε στο αρχείο για το Anki.' }),
        n('div', { class: 'row' }, [n('button', { class: 'quiet', type: 'button', text: 'Σημείωσέ την ως λάθος', on: { click: save } }),
          n('button', { class: 'quiet', type: 'button', text: 'Άκυρο', on: { click: () => { form.textContent = ''; done(false); } } })]), err);
      why.focus();
    }

    // One card of the list. Its element lives as long as the card is listed: a redraw paints the card's lines anew and
    // never touches its form, so what he is typing there (and the keyboard) stays when the list changes around it.
    const items = new Map();
    function item(first) {
      let card = first;
      const head = n('div', { class: 'm-cards-head' }), form = n('div', { class: 'm-cards-form' });
      const it = { el: n('div', { class: 'turn m-cards-item', 'data-card': first.id }, [head, form]), edit: null, flag: null, remove: null, paint: null };
      const shut = () => { form.textContent = ''; };
      const again = focus => { shut(); refresh({ id: card.id, focus: focus }); };
      it.paint = c => {
        card = c;
        const lec = lectureOf(card), s = shown(card), why = whyWrong(card);
        const edit = n('button', { class: 'quiet small', type: 'button', text: 'Διόρθωση', on: { click: () => {
          const f = n('textarea', { class: 'field m-cards-area', id: 'm-cards-front-' + card.id, rows: '2', maxlength: String(FRONT_MOST) });
          const b = n('textarea', { class: 'field m-cards-area', id: 'm-cards-back-' + card.id, rows: '3', maxlength: String(BACK_MOST) });
          const err = n('p', { class: 'error', role: 'alert' });
          f.value = card.front; b.value = card.back;
          form.replaceChildren(n('label', { for: f.id, text: 'Ερώτηση (μπροστά)' }), f, n('label', { for: b.id, text: 'Απάντηση (πίσω)' }), b,
            n('p', { class: 'note', text: 'Η παραπομπή στη διαφάνεια μένει. Η κάρτα θα γράφει ότι τη διόρθωσες εσύ' + (card.wrong ? ', και το σημάδι «λάθος» φεύγει.' : '.') }),
            n('div', { class: 'row' }, [n('button', { class: 'quiet', type: 'button', text: 'Αποθήκευση', on: { click: async () => {
              const front = oneLine(f.value), back = tidy(b.value);
              if (!front || !back) { err.textContent = 'Η κάρτα θέλει και ερώτηση και απάντηση.'; return; }
              // Checked on the file as it is at the moment of saving, not on what the screen last read.
              if (await alter(card.id, (c, cards) => {
                if (cards.some(o => isCard(o) && o.id !== c.id && same(o.front) === same(front))) return { refuse: 'Υπάρχει ήδη κάρτα με την ίδια ερώτηση.' };
                delete c.wrong;
                return Object.assign(c, { front: front, back: back, edited: ctx.today() });
              }, err)) again('edit');
            } } }), n('button', { class: 'quiet', type: 'button', text: 'Άκυρο', on: { click: () => { shut(); it.edit.focus(); } } })]), err);
          f.focus();
        } } });
        const flag = card.wrong
          ? n('button', { class: 'quiet small', type: 'button', text: 'Δεν είναι λάθος τελικά', on: { click: async () => { const err = n('p', { class: 'error', role: 'alert' }); form.replaceChildren(err); if (await alter(card.id, c => { delete c.wrong; return c; }, err)) again('flag'); } } })
          : n('button', { class: 'quiet small', type: 'button', text: 'Αυτή η κάρτα είναι λάθος', on: { click: () => wrongForm(card, form, ok => { if (ok) again('flag'); else it.flag.focus(); }) } });
        // Deleting cannot be taken back, so the keyboard lands on «Άκυρο»: a second Enter must not be the one that deletes.
        const remove = n('button', { class: 'quiet small', type: 'button', text: 'Διαγραφή', on: { click: () => {
          const err = n('p', { class: 'error', role: 'alert' });
          const yes = n('button', { class: 'quiet', type: 'button', text: 'Ναι, σβήσ’ την', on: { click: async () => { if (await alter(card.id, () => null, err)) { shut(); refresh({ focus: 'list' }); } } } });
          const no = n('button', { class: 'quiet', type: 'button', text: 'Άκυρο', on: { click: () => { shut(); it.remove.focus(); } } });
          form.replaceChildren(n('p', { text: 'Να σβηστεί αυτή η κάρτα; Δεν αναιρείται.' }), n('div', { class: 'row' }, [no, yes]), err);
          no.focus();
        } } });
        const chips = n('div', { class: 'chips' }, [n('span', { class: 'note', text: lec ? 'Δ' + lec.number : 'Διάλεξη που δεν υπάρχει πια' })]
          .concat(card.slides.map(k => lec ? ctx.ui.slideRef({ course: slug, lecture: card.lecture, n: k }) : n('span', { class: 'note', text: 'σ. ' + k }))));
        if (isSos(card)) chips.append(n('span', { class: 'pill ok', text: SOS_LABEL }));
        if (state.fresh.has(card.id)) chips.append(n('span', { class: 'pill ok', text: 'νέα' }));
        if (card.wrong) chips.append(n('span', { class: 'pill', text: 'σημειωμένη ως λάθος' }));
        const lines = [n('p', { class: 'm-cards-q', text: card.front })];
        if (s.back) lines.push(n('p', { class: 'm-cards-text', text: s.back }));
        lines.push(chips);                                   // the slide reference stands with the answer; what is not from the slide comes after it
        if (s.outside) lines.push(ctx.ui.outside(s.outside, where(card)));
        if (card.wrong) lines.push(n('p', { class: 'note', text: 'Το σημείωσες εσύ' + dated(card.wrong.when) + (why ? ': ' + why : '.') }));
        lines.push(n('p', { class: 'note', text: (card.edited ? 'Τη διόρθωσες εσύ' + dated(card.edited) + '. ' : '')
          + (card.wrong ? 'Δεν μπαίνει στην επανάληψη όσο έχει το σημάδι.' : !card.seen ? 'Δεν την έχεις δει ακόμη.' : 'Επόμενη φορά: ' + sayDay(ctx, card.due) + '.') }));
        lines.push(n('div', { class: 'row' }, [edit, flag, remove]));
        // The buttons of a card are painted anew, so the keyboard is put back where it was.
        const on = document.activeElement, held = on === it.edit ? 'edit' : on === it.flag ? 'flag' : on === it.remove ? 'remove' : null;
        head.replaceChildren(...lines);
        it.edit = edit; it.flag = flag; it.remove = remove;
        if (held) it[held].focus();
      };
      it.paint(first);
      return it;
    }

    function draw(hint) {
      const cards = mine(), alive = cards.filter(live), due = dueNow(), flagged = cards.length - alive.length;
      counts.textContent = !cards.length ? 'Δεν υπάρχουν ακόμη κάρτες εδώ.' : (due.length ? nCards(due.length) + ' για σήμερα' : 'Καμία κάρτα για σήμερα') + ' · ' + cards.length + ' συνολικά';
      reviewBtn.textContent = 'Ξεκίνα επανάληψη (' + due.length + ')'; reviewBtn.hidden = !due.length; reviewBtn.disabled = state.making;
      allBtn.textContent = 'Δες τες όλες τώρα (' + alive.length + ')'; allBtn.hidden = !alive.length || alive.length === due.length; allBtn.disabled = state.making;
      // One main button, from the cards as they are now: the review when something is due, making cards when not.
      reviewBtn.className = due.length ? 'primary' : 'quiet';
      if (makeBtn) makeBtn.className = due.length ? 'quiet' : 'primary';
      const next = alive.filter(c => c.due > ctx.today()).map(c => c.due).sort()[0];
      reviewNote.textContent = [!cards.length ? (run ? 'Φτιάξε τις πρώτες πιο κάτω.' : '') : !due.length && next ? 'Η επόμενη είναι για ' + sayDay(ctx, next).replace(/^στις /, 'τις ') + '.' : '',
        flagged ? (flagged === 1 ? '1 κάρτα που σημείωσες ως λάθος δεν μπαίνει στην επανάληψη.' : flagged + ' κάρτες που σημείωσες ως λάθος δεν μπαίνουν στην επανάληψη.') : '',
        cards.length ? SPACING : ''].filter(Boolean).join(' ');
      noAsk.hidden = !alive.length;
      listFold.hidden = !cards.length;
      listSum.textContent = 'Όλες οι κάρτες (' + cards.length + ')';
      // The list is brought up to date in place: the element of a card that stays is never taken out of the page.
      const want = [], listed = new Set();
      let last = null, target = null;
      const order = l => { const i = course.lectures.findIndex(x => x.slug === l); return i < 0 ? 1e9 : i; };
      for (const c of cards.slice().sort((a, b) => order(a.lecture) - order(b.lecture) || a.slides[0] - b.slides[0] || (a.id < b.id ? -1 : 1))) {
        if (!only && c.lecture !== last) { const l = lectureOf(c); want.push(n('h2', { class: 'sec', text: l ? 'Διάλεξη ' + l.number + ' · ' + l.title : 'Διάλεξη που δεν υπάρχει πια' })); last = c.lecture; }
        let it = items.get(c.id);
        if (it) it.paint(c); else { it = item(c); items.set(c.id, it); }
        want.push(it.el); listed.add(c.id);
        if (hint && hint.id === c.id) target = hint.focus === 'flag' ? it.flag : it.edit;
      }
      for (const id of [...items.keys()]) if (!listed.has(id)) items.delete(id);
      const stay = new Set(want);
      for (const child of [...listBody.children]) if (!stay.has(child)) child.remove();
      let at = listBody.firstChild;
      for (const node of want) { if (node === at) at = at.nextSibling; else listBody.insertBefore(node, at); }
      ankiBox.hidden = !alive.length;
      ankiNote.textContent = flagged ? (flagged === 1 ? 'Η 1 κάρτα που σημείωσες ως λάθος δεν μπαίνει στο αρχείο.' : 'Οι ' + flagged + ' κάρτες που σημείωσες ως λάθος δεν μπαίνουν στο αρχείο.') : '';
      ankiBtn.textContent = 'Αρχείο για το Anki (' + alive.length + ')';
      ankiSaid.textContent = '';                              // what it said was about the cards as they were
      if (target) target.focus(); else if (hint && hint.focus === 'list' && !listFold.hidden) listSum.focus();
    }
    let reads = 0;
    async function refresh(hint) {
      const mineRead = reads += 1;
      let d;
      try { d = await readDeck(ctx, slug); }
      catch (e) { if (!ctx.signal.aborted) { main.textContent = ''; main.append(ctx.ui.errorLine(e)); } return false; }      // the view stops offering what would write the file
      if (ctx.signal.aborted) return false;
      if (mineRead !== reads) return true;                    // a later read is on its way: that one draws
      state.cards = d.cards;
      draw(hint);
      return true;
    }
    // Left open past midnight, the view says what is for the new day when he looks at it again.
    onNewDay(ctx, () => { if (session.hidden && main.contains(listFold)) refresh(); });

    // ----- a review: front, flip, how well he knew it -----
    function begin(list) {
      if (!list.length || state.making) return;
      const queue = list.slice().sort((a, b) => (a.due < b.due ? -1 : a.due > b.due ? 1 : 0) || a.box - b.box || (a.id < b.id ? -1 : 1));
      const total = queue.length, tally = { right: 0, partly: 0, wrong: 0 };
      const lectureSlug = queue.every(c => c.lecture === queue[0].lecture) ? queue[0].lecture : null;
      let at = 0, first = 0, sessionId = null;
      // saving: a rating is on its way to the file. ended: the review is over, nothing of it may be drawn any more.
      // wantEnd: he pressed «Τέλος» while a rating was being saved; the review ends as soon as that rating is in.
      let saving = false, ended = false, wantEnd = false, endBtn = null;
      main.hidden = true; session.hidden = false;

      // The result goes into results.json (shared format) as it happens, as one session of this review.
      const record = item => serial(slug + '/results.json', async () => {
        if (sessionId) {
          let found = false;
          await ctx.data.updateJson(slug, 'results.json', old => {
            if (!old || old.format !== 'study-results/1' || !Array.isArray(old.sessions)) return undefined;
            const i = old.sessions.findIndex(s => s && s.id === sessionId);
            if (i < 0 || !Array.isArray(old.sessions[i].items)) return undefined;
            const s = Object.assign({}, old.sessions[i], { items: old.sessions[i].items.concat([item]) });
            if (ctx.shared.validate('session', s).length) return undefined;
            found = true;
            const sessions = old.sessions.slice(); sessions[i] = s;
            return Object.assign({}, old, { sessions: sessions });
          });
          if (found) return;
        }
        sessionId = (await ctx.shared.addSession(slug, { lecture: lectureSlug, kind: 'review', items: [item] })).id;
      });
      const close = () => { ended = true; session.hidden = true; session.textContent = ''; main.hidden = false; refresh().then(ok => { if (ok) (reviewBtn.hidden ? (allBtn.hidden ? listSum : allBtn) : reviewBtn).focus(); }); };
      const finish = () => {
        if (ended) return;
        if (saving) { wantEnd = true; if (endBtn) endBtn.disabled = true; return; }      // the rating in flight is counted before the end is shown
        const seen = tally.right + tally.partly + tally.wrong;
        if (!seen) { close(); return; }
        ended = true;
        const how = ['right', 'partly', 'wrong'].filter(k => tally[k]).map(k => tally[k] + ' «' + LABELS[k] + '»');
        const back = n('button', { class: 'primary', type: 'button', text: 'Πίσω στις κάρτες', on: { click: close } });
        session.replaceChildren(n('h2', { class: 'sec', text: 'Τέλος για τώρα' }),
          n('p', { class: 'm-cards-counts', role: 'status', text: 'Πέρασες ' + nCards(seen) + ': ' + how.join(', ') + '.' + (tally.wrong ? (tally.wrong === 1 ? ' Αυτή που δεν ήξερες ξανάρχεται αύριο.' : ' Όσες δεν ήξερες ξανάρχονται αύριο.') : '') }),
          n('div', { class: 'row' }, [back]));
        back.focus();
      };
      const show = () => {
        if (ended) return;
        if (at >= queue.length) { finish(); return; }
        const card = queue[at], lec = lectureOf(card), s = shown(card);
        if (!card.again) first += 1;
        const said = n('p', { class: 'error', role: 'alert' }), form = n('div', { class: 'm-cards-form' });
        const back = n('div', { class: 'm-cards-back', tabindex: '-1', hidden: true, 'aria-label': 'Η απάντηση' }), afterBox = n('div', { class: 'm-cards-after', hidden: true });
        const flip = n('button', { class: 'primary', type: 'button', text: 'Δες την απάντηση', on: { click: () => { back.hidden = false; afterBox.hidden = false; flip.hidden = true; back.focus(); } } });
        const refs = n('div', { class: 'chips' }, [n('span', { class: 'note', text: 'Από τις διαφάνειές σου' + (lec && !only ? ' (Δ' + lec.number + ')' : '') + ':' })]
          .concat(card.slides.map(k => lec ? ctx.ui.slideRef({ course: slug, lecture: card.lecture, n: k }) : n('span', { class: 'note', text: 'σ. ' + k }))));
        if (isSos(card)) refs.append(n('span', { class: 'pill ok', text: SOS_LABEL }));
        if (s.back) back.append(n('p', { class: 'm-cards-text', text: s.back }));
        back.append(refs);
        if (card.edited) back.append(n('p', { class: 'note', text: 'Το κείμενο το διόρθωσες εσύ' + dated(card.edited) + '.' }));
        if (s.outside) back.append(ctx.ui.outside(s.outside, where(card)));
        const buttons = [];
        const hold = on => { for (const b of buttons) b.disabled = on; flag.disabled = on; };
        const rate = async outcome => {
          if (saving || ended) return;
          said.textContent = '';
          if (card.again) { at += 1; show(); return; }
          saving = true; hold(true);
          const ok = await alter(card.id, c => { const to = after(ctx, c, outcome); return Object.assign(c, { box: to.box, due: to.due, seen: (Number.isInteger(c.seen) ? c.seen : 0) + 1, last: ctx.today(), lastOutcome: outcome }); }, said);
          let lost = '';
          if (ok && !ctx.signal.aborted) {
            tally[outcome] += 1;
            try { await record({ ref: card.id, lecture: card.lecture, slides: card.slides, outcome: outcome, judged: 'self' }); } catch (e) { lost = ctx.say(e); }
          }
          saving = false;
          if (ctx.signal.aborted || ended) return;
          if (!ok) { wantEnd = false; hold(false); if (endBtn) endBtn.disabled = false; return; }       // the file was not changed: the card stays, with the reason
          if (outcome === 'wrong') queue.push(Object.assign({}, card, { again: true }));       // once more at the end of this review
          at += 1;
          if (wantEnd) { wantEnd = false; finish(); } else show();
          if (lost) session.append(n('p', { class: 'error', role: 'alert', text: 'Η κάρτα αποθηκεύτηκε, αλλά η καταγραφή της επανάληψης όχι. ' + lost }));
        };
        for (const outcome of ['wrong', 'partly', 'right']) buttons.push(n('button', { class: 'quiet', type: 'button', text: LABELS[outcome], on: { click: () => rate(outcome) } }));
        const flag = n('button', { class: 'quiet small', type: 'button', text: 'Αυτή η κάρτα είναι λάθος', on: { click: () => wrongForm(card, form, ok => {
          if (ended) { if (ok) refresh(); return; }          // he ended the review while the mark was being saved: only the view behind it is brought up to date
          if (!ok) { flag.focus(); return; }
          for (let i = queue.length - 1; i > at; i -= 1) if (queue[i].id === card.id) queue.splice(i, 1);
          at += 1; show();
        }) } });
        const to = { wrong: after(ctx, card, 'wrong'), partly: after(ctx, card, 'partly'), right: after(ctx, card, 'right') };
        const once = ' (και μία φορά ακόμη στο τέλος αυτής της επανάληψης)';
        afterBox.append(n('p', { class: 'note', text: 'Πώς πήγε;' }), n('div', { class: 'row m-cards-rate' }, buttons),
          n('p', { class: 'note', text: card.again ? 'Τη βλέπεις ξανά επειδή πριν δεν την ήξερες. Αυτή η δεύτερη ματιά δεν αλλάζει το πότε θα ξανάρθει.'
            : to.right.kept ? 'Τη βλέπεις πριν από τη μέρα της (είναι για ' + sayDay(ctx, card.due).replace(/^στις /, 'τις ') + '). «Το ήξερα» δεν αλλάζει το πότε θα ξανάρθει· «Δύσκολα» '
              + (to.partly.kept ? 'επίσης όχι' : 'τη φέρνει ' + inDays(to.partly.days)) + '· «Δεν το ήξερα» τη φέρνει αύριο' + once + '.'
              : 'Θα ξανάρθει: «Δεν το ήξερα» ' + inDays(to.wrong.days) + once + ' · «Δύσκολα» ' + inDays(to.partly.days) + ' · «Το ήξερα» ' + inDays(to.right.days) + '.' }),
          n('div', { class: 'row' }, [flag]));
        endBtn = n('button', { class: 'quiet', type: 'button', text: 'Τέλος', on: { click: finish } });
        session.replaceChildren(
          n('p', { class: 'note', role: 'status', text: (card.again ? 'Ξανά μία που δεν ήξερες πριν' : 'Κάρτα ' + first + ' από ' + total) + (lec && !only ? ' · Δ' + lec.number : '') }),
          n('div', { class: 'box m-cards-face' }, [n('p', { class: 'm-cards-front', text: card.front }), back]),
          n('div', { class: 'row' }, [flip]), afterBox, form, said,
          n('div', { class: 'row' }, [endBtn]));
        flip.focus();
      };
      show();
    }

    draw();
  }

  window.StudyModules = window.StudyModules || [];
  window.StudyModules.push({
    id: ID,
    title: 'Κάρτες',
    places: ['home', 'course', 'lecture'],
    render(el, ctx, place) {
      ctx.ui.styles(CSS);
      return place.kind === 'home' ? home(el, ctx) : study(el, ctx, place);
    },
    // The quiet line on the module's card: how many cards are due today. Read from the deck files, nothing is asked or written.
    async summary(ctx, place) {
      try {
        const slugs = place.kind === 'course' ? [place.course] : (await ctx.courses()).map(c => c.slug), today = ctx.today();
        const titles = new Map(place.kind === 'course' ? [] : (await ctx.courses()).map(c => [c.slug, c.title])), deckIn = [], dueIn = [];
        let all = 0, due = 0;
        for (const slug of slugs) {
          let cards;
          try { cards = (await readDeck(ctx, slug)).cards.filter(live); } catch (e) { continue; }
          const k = cards.filter(c => c.due <= today).length;
          all += cards.length; due += k;
          if (cards.length) deckIn.push(titles.get(slug));
          if (k) dueIn.push(titles.get(slug));
        }
        // What waits today; at home the course is named when the line is about one course (ctx.text.cardLine).
        return all ? { text: ctx.text.cardLine(due ? nCards(due) + ' για σήμερα' : 'Καμία κάρτα για σήμερα', due ? dueIn : deckIn) } : null;
      } catch (e) { return null; }
    },
  });
})();
