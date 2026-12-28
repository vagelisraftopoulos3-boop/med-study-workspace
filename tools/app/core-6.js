// ----- «Ρώτα για αυτό»: a passage he has selected in the page (or in an answer) goes into the box, in quotes -----
const QUOTE_MOST = 1200;
let held = false, passage = '';         // held: a press is still down (the selection is still being made)
function offerQuote() {
  const b = el('ask-about'), sel = document.getSelection ? document.getSelection() : null;
  let text = '', range = null, page = false;
  if (!held && !el('dock').hidden && !el('dock-controls').hidden && sel && !sel.isCollapsed && sel.rangeCount) {
    range = sel.getRangeAt(0);
    const at = range.commonAncestorContainer, box = at.nodeType === 1 ? at : at.parentElement;
    page = !!box && !!box.closest('#view');
    if (page || (box && box.closest('#dock-log .answer'))) text = sel.toString().replace(/[ \t]*\n\s*/g, '\n').replace(/[ \t]+/g, ' ').trim();
  }
  passage = text;
  if (!text) { b.hidden = true; return; }
  const rects = range.getClientRects(), last = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect(), first = rects.length ? rects[0] : last;
  // The part of the window the passage can be seen in: the reading column down to the bar, or the whole window for an answer.
  const floor = (page ? Math.min(innerHeight, el('dock').getBoundingClientRect().top) : innerHeight) - 8;
  if (last.bottom < 0 || first.top > floor) { b.hidden = true; return; }       // the passage is out of sight
  b.hidden = false;
  // Under the end of the selection; above its start when there is no room below; at the foot of that part of the
  // window when the passage is taller than it.
  const w = b.offsetWidth, h = b.offsetHeight;
  let top = last.bottom + 6;
  if (top + h > floor) top = first.top - h - 6;
  if (top < 4) top = floor - h;
  b.style.left = Math.max(8, Math.min(last.right - w, innerWidth - w - 8)) + 'px';
  b.style.top = top + 'px';
}
function quotePassage() {
  if (!passage) return;
  const box = el('ask-text'), cut = passage.length > QUOTE_MOST ? passage.slice(0, QUOTE_MOST).replace(/\s+$/, '') + '…' : passage;
  box.value = '«' + cut + '»\n' + box.value.replace(/^\s+/, '');
  const sel = document.getSelection(); if (sel) sel.removeAllRanges();
  el('ask-about').hidden = true; passage = '';
  box.focus(); box.setSelectionRange(box.value.length, box.value.length);
  grow(); el('ask-error').textContent = '';
}

// ----- Pictures he adds to a question: dropped on the bar, pasted into the box, or chosen with «Εικόνα». They go with
// the next question, once, and are kept nowhere. The rules for films hold for every one of them. -----
let added = [];             // { blob, name, url }
const ownPics = n => n === 1 ? 'μία δική σου εικόνα' : n + ' δικές σου εικόνες';
async function addPics(files) {
  const err = el('ask-error');
  let lim = null;
  try { lim = (await state.sample.limits()).images || null; } catch (e) { lim = null; }
  state.images = lim;
  if (!lim) { err.textContent = 'Από εδώ δεν στέλνονται εικόνες στο Claude.'; drawPics(); return; }
  const most = Math.max(1, lim.maxCount - 2), notes = [];        // room is left for the film of the screen and the slide open beside it
  for (const f of files) {
    const name = f.name || 'εικόνα', type = f.type || (/\.(png|jpe?g|webp|gif)$/i.test(name) ? mime(name) : '');
    if (!lim.mediaTypes.includes(type)) { notes.push('Το «' + name + '» δεν προστέθηκε: στέλνονται μόνο εικόνες (PNG, JPEG, WebP, GIF).'); continue; }
    if (f.size > lim.maxInputBytes) { notes.push('Το «' + name + '» δεν προστέθηκε: είναι πολύ μεγάλο αρχείο.'); continue; }
    if (added.length >= most) { notes.push('Σε μία ερώτηση χωράνε έως ' + ownPics(most) + '.'); break; }
    const blob = f.type === type ? f : new Blob([f], { type: type });
    added.push({ blob: blob, name: name, url: URL.createObjectURL(blob) });
  }
  err.textContent = notes.join(' ');
  drawPics(); updateDock();
}
function dropPics(list) {
  for (const p of list) URL.revokeObjectURL(p.url);
  added = added.filter(p => !list.includes(p));
  drawPics(); updateDock();
}
function drawPics() {
  const box = el('ask-pics'); box.textContent = '';
  el('ask-pic').hidden = !state.images;
  if (state.images) el('ask-file').setAttribute('accept', state.images.mediaTypes.join(','));
  for (const p of added) {
    box.append(node('span', { class: 'pic' }, [node('img', { src: p.url, alt: '' }), node('span', { text: p.name }),
      node('button', { class: 'quiet small', type: 'button', text: 'Αφαίρεση', 'aria-label': 'Αφαίρεση της εικόνας ' + p.name, on: { click: () => dropPics([p]) } })]));
  }
  // He looks first here too: the line stands beside every picture before it is sent.
  if (added.length) box.append(node('span', { class: 'note', text: 'Αν είναι ακτινογραφία ή άλλη απεικόνιση, κοίταξέ την πρώτα εσύ· ό,τι διαβάσει το AI από αυτήν είναι «' + AI_LABEL + '».' }));
  box.hidden = !added.length;
}
const isPicture = f => /^image\//.test(f.type || '') || /\.(png|jpe?g|webp|gif)$/i.test(f.name || '');

function busy(on) { const send = el('ask-send'); send.disabled = on; send.hidden = on; el('ask-stop').hidden = !on; }
function updateDock() {
  const dock = el('dock');
  const usable = !!state.sample && !!state.lib && state.lib.courses.length > 0 && !el('ws-path') && !dock.dataset.off && !filmQuiet() && Study.allows('dock');
  dock.hidden = !usable;
  if (!usable) { el('ask-about').hidden = true; return; }
  const sc = scope(), key = scopeKey(sc);
  if (key !== dockScope) {            // another place: its own conversation, as he left it
    if (asking) { asking.abort(); asking = null; busy(false); }
    dockScope = key; chatUndo = null;
    const kept = loadChat(key);
    state.turns = kept.turns; el('ask-error').textContent = '';
    drawChat(sc);
    // A film's conversation stays folded until he opens it: its answers name what is on the film, and he looks first.
    showLog(kept.open && sc.kind !== 'xray');
    if (chatOpen) el('dock-log').scrollTop = el('dock-log').scrollHeight;
  }
  // On the screen that reads a film the bar is the bar of the course (or of all courses): a question there goes without
  // his reading and without the AI's table, and without the picture unless he has it open beside the page. The label
  // says so, and the course's suggestions are not offered there.
  const film = !!state.make && state.make.kind === 'film', beside = pagePictures(sc);
  drawHints(sc, film);
  const along = beside.map(p => p.says).filter(Boolean).concat(added.length ? [ownPics(added.length)] : []);
  el('dock-scope').textContent = 'Ρωτάς για: ' + sc.label + (film && !beside.length ? ' · όχι για αυτή την εικόνα' : '') + (along.length ? ' · μαζί με ' + along.join(' και ') : '');
}

const WAIT = 'Περίμενε να τελειώσει η προηγούμενη απάντηση.';
async function ask() {
  const text = el('ask-text'), err = el('ask-error'), send = el('ask-send'), log = el('dock-log');
  const q = text.value.trim();
  if (!q) { err.textContent = 'Γράψε πρώτα την ερώτησή σου.'; return; }
  if (send.disabled) { err.textContent = WAIT; return; }
  const sc = scope(), key = scopeKey(sc);
  const ctl = asking = new AbortController();
  busy(true); err.textContent = '';
  chatUndo = null; chatHead(sc);
  const who = node('p', { class: 'who', text: 'Ψάχνω στο υλικό σου…' });
  const out = node('div', { class: 'answer live', text: 'Σκέφτομαι…' });
  const turn = node('div', { class: 'turn' }, [node('p', { class: 'q', text: q }), who, out]);
  if (!state.turns.length) log.textContent = '';        // the line that says nothing was asked here yet
  log.append(turn);
  showLog(true); log.scrollTop = log.scrollHeight;
  const rec = { q: q, a: '', from: '', when: today() };
  // While the answer is written the log follows it, until the question would leave the top: from there he reads at his own pace.
  const toTop = part => { log.scrollTop += part.getBoundingClientRect().top - log.getBoundingClientRect().top; };
  const nearEnd = () => log.scrollHeight - log.scrollTop - log.clientHeight < 48;
  // The finished turn takes the place of the one being written; if the oldest turn has left the bound, the log is drawn again.
  const settle = () => {
    const near = nearEnd();
    if (state.turns.length < log.querySelectorAll('.turn').length) { drawChat(sc); toTop(log.lastElementChild); return; }
    const done = turnNode(rec, sc);
    turn.replaceWith(done); chatHead(sc);
    if (state.slide) markSlide();
    if (near) toTop(done);
  };
  const mine = added.slice();
  try {
    let lim = null, cap = 262144;
    try { lim = await state.sample.limits(); cap = (lim && lim.maxPromptBytes) || cap; } catch (e) { lim = null; }
    state.images = (lim && lim.images) || null;
    const rules = rulesFor(sc);
    // Only the last few turns go along, and only answers that were finished.
    const past = state.turns.filter(whole).slice(-CHAT_SENT);
    const m = await material(sc, q, cap - 24000 - bytes(rules) - bytes(q) - past.reduce((n, t) => n + bytes(t.q) + bytes(t.a), 0), ctl.signal);
    if (asking !== ctl) return;
    rec.from = m.from;
    const messages = [{ role: 'user', content: rules + '\n\n' + m.text }];
    for (const t of past) messages.push({ role: 'user', content: t.q }, { role: 'assistant', content: t.a });
    // The pictures. His own are counted first (he chose them); the room that is left goes to the film of the screen and
    // the slide open beside it. They are sent in the order the question names them: the screen's, then his own.
    const pictures = [], seen = [], along = [];
    let lost = false;
    // Whether the slide open beside the page holds a film is in its lecture's digest. The published copy lists no films,
    // so the digest is read here unless a screen has read it already: the answer is marked whatever page the slide is beside.
    for (let l; (l = state.slide && slideLecture(state.slide)) && !l.films;) l.films = filmPages(await optional(l.path + '/digest.md'));
    if (asking !== ctl) return;
    const page = pagePictures(sc);
    if (state.images) {
      const own = mine.slice(0, state.images.maxCount);
      for (const p of page) {
        if (pictures.length >= state.images.maxCount - own.length) { lost = true; continue; }
        try { pictures.push(await source.blob(p.path)); seen.push(p.seen); if (p.says) along.push(p.says); if (p.film) rec.film = true; } catch (e) { lost = true; }     // the question goes without that picture
      }
      for (const p of own) pictures.push(p.blob);
      if (own.length) {
        seen.push((own.length === 1 ? 'μία εικόνα' : own.length + ' εικόνες') + ' που πρόσθεσα ο ίδιος (δεν είναι από τις διαφάνειές μου)');
        along.push(ownPics(own.length)); rec.film = true;
      }
    } else if (page.length || mine.length) lost = true;
    if (asking !== ctl) return;
    const withIt = (along.length ? ['μαζί με ' + along.join(' και ')] : []).concat(lost ? ['χωρίς την εικόνα'] : []).join(' · ');
    if (withIt) rec.with = withIt;
    who.textContent = 'Απάντηση από: ' + m.from + (withIt ? ' · ' + withIt : '');
    let first = true;
    const opts = { cache: false, signal: ctl.signal, onText: p => {
      if (asking !== ctl) return;
      const near = nearEnd();
      out.textContent = p.text;
      if (first) { first = false; if (log.hidden) { showLog(true); toTop(turn); } }      // the panel opens by itself when the answer starts to arrive
      if (near) toTop(turn);
    } };
    if (pictures.length) opts.images = pictures;
    messages.push({ role: 'user', content: q + (seen.length ? '\n\n[Μαζί με την ερώτηση στέλνω ' + (seen.length > 1 ? 'με αυτή τη σειρά: ' + seen.join('· ') : seen[0]) + '.]' : '') });
    const res = await state.sample(messages, opts);
    if (asking !== ctl || scopeKey(scope()) !== key) return;            // he moved to another screen meanwhile: that request was stopped
    rec.a = res.text;
    if (res.truncated) rec.cut = 'short';
    state.turns.push(rec);
    showLog(true);                    // an answer that has arrived is on screen, also if he folded the panel while waiting
    storeChat(); settle();
    if (text.value.trim() === q) { text.value = ''; grow(); }      // keep what he started typing for the next question
    dropPics(mine);
  } catch (e) {
    if (asking !== ctl) return;                       // stopped because he changed screen: nothing to report
    const code = e && e.code, part = e && e.text && code !== 'refused' ? String(e.text) : '';
    // An answer that broke off part-way, or that he stopped, stays in the conversation, marked as cut. His question stays in the box.
    if (part.trim()) {
      rec.a = part; rec.cut = ctl.stopped ? 'stopped' : 'broken'; if (!rec.from) rec.from = sc.label;
      state.turns.push(rec);
      showLog(true); storeChat(); settle();
    } else { turn.remove(); if (!state.turns.length) drawChat(sc); showLog(state.turns.length > 0); }
    const gone = ['not_granted', 'sampling_disabled', 'not_declared', 'capability_disabled', 'capability_removed'].includes(code);
    err.textContent = ctl.stopped ? ''
      : code === 'rate_limited' ? (e.reason === 'usage_limit' ? 'Έφτασες το όριο χρήσης. Δοκίμασε ξανά αργότερα.' : 'Πολλές ερωτήσεις μαζί. Περίμενε λίγο και ρώτα ξανά.')
      : gone ? 'Οι ερωτήσεις δεν είναι διαθέσιμες εδώ. Ρώτα στη συνομιλία σου με το Claude.'
      : code === 'prompt_too_large' ? 'Το υλικό είναι πολύ μεγάλο για ερώτηση από εδώ. Άνοιξε μία διάλεξη και ρώτα εκεί.'
      : code === 'session_expired' ? 'Χρειάζεται να συνδεθείς ξανά στο Claude και μετά να ξαναρωτήσεις.'
      : code === 'images_unavailable' || code === 'image_rejected' ? 'Η εικόνα δεν μπόρεσε να σταλεί. Αφαίρεσέ τη ή δοκίμασε άλλο αρχείο, και ρώτα ξανά.'
      : code === 'refused' || code === 'empty_completion' ? 'Το Claude δεν απάντησε σε αυτή την ερώτηση. Διατύπωσέ τη διαφορετικά.'
      : 'Η ερώτηση δεν απαντήθηκε. Δοκίμασε ξανά.';
    if (gone) { el('dock-controls').hidden = true; el('ask-hints').hidden = true; el('dock').dataset.off = '1'; }   // the message stays on screen until he leaves it
  } finally {
    if (asking === ctl) { asking = null; busy(false); if (err.textContent === WAIT) err.textContent = ''; }
  }
}
// «Σταμάτα»: the request ends now. What was written so far stays, marked, and his question stays in the box.
function stopAsking() { if (asking) { asking.stopped = true; asking.abort(); } }

