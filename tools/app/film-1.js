// ----- Reading a film (the «xray» skill): he looks first, the caption comes second, the AI's reading last -----
// state.make: { kind: 'film', file: an image that waits in my/inbox | course + lecture + page + fkind: a slide the
// digest marks as xray or imaging, go: the press that opened the screen may start the first request }. The four steps
// are four screens. Until the last one files the film (its folder, image, read.md, the row in course.md, and
// my/xray-calibration.md when he judged the AI's reading), only a draft is kept, in the page's own storage, so that he
// can leave at any step and come back. The cut-out of a slide's film is the one thing made earlier: a file in the
// lecture's slides/zoom/, which is where enlarged parts of slides live (docs/formats.md).
const FILMS = 'med-study-films', FILMS_MOST = 12;
let filmMem = null;         // the drafts, held here for this session when the page's storage cannot be written
function filmDrafts() {
  if (filmMem) return filmMem;
  try { const all = JSON.parse(localStorage.getItem(FILMS)); return all && typeof all === 'object' && !Array.isArray(all) ? all : {}; } catch (e) { return {}; }
}
function putFilms(all) { try { localStorage.setItem(FILMS, JSON.stringify(all)); filmMem = null; } catch (e) { filmMem = all; } }
function keepFilm(d) {
  const all = filmDrafts();
  d.at = Math.max(Date.now(), (d.at || 0) + 1); all[d.key] = d;
  for (const k of Object.keys(all).sort((a, b) => (all[b].at || 0) - (all[a].at || 0)).slice(FILMS_MOST)) delete all[k];
  putFilms(all);
}
function dropFilm(key) { const all = filmDrafts(); delete all[key]; putFilms(all); }
const filmKey = m => m.file ? 'inbox|' + m.file : 'slide|' + m.course + '|' + m.lecture + '|' + m.page;
// An image that waits in my/inbox has only its name, and a second file can arrive under the name of one that has left
// (filed in the chat, or moved by him). The draft of such an image therefore carries the file's size and date as they
// were when its reading began (sig), and counts only for that file: for another one the reading starts from the top.
// '' when the computer does not tell them: a draft begun then has only the name to go by, and takes the file's size and
// date the next time they are told.
async function inboxSig(name) {
  try { const s = await desktop.fs.stat(state.ws + '/my/inbox/' + name); return s && s.size != null ? s.size + ':' + (s.mtimeMs != null ? Math.floor(s.mtimeMs) : s.mtime != null ? String(s.mtime) : '') : ''; }
  catch (e) { return ''; }
}
// The draft that counts for what a button or the screen is about. sig: the file as it is now; left out, as the library last saw it.
function filmDraft(m, sig) {
  const d = filmDrafts()[filmKey(m)];
  if (!d || !m.file) return d || null;
  if (sig === undefined) sig = ((state.lib && state.lib.sigs) || {})[m.file] || '';
  return !d.sig || d.sig === sig ? d : null;
}
// The drafts of images that are no longer the ones in my/inbox are dropped: the file has left, or another file has its
// name now. names, sigs: what a listing of the folder that succeeded found (a size and date that could not be told, on
// either side, drops nothing).
function pruneFilms(names, sigs) {
  const all = filmDrafts(); let changed = false;
  for (const k of Object.keys(all)) {
    if (!k.startsWith('inbox|')) continue;
    const name = k.slice(6);
    if (!names.includes(name) || (sigs[name] && all[k].sig && all[k].sig !== sigs[name])) { delete all[k]; changed = true; }
  }
  if (changed) putFilms(all);
}
// The chat is not offered while he looks at the film and while he reads its caption: nothing may name a finding before he has looked.
const filmQuiet = () => !!state.make && state.make.kind === 'film' && state.make.step !== 'ai' && state.make.step !== 'close';
// A button that opens the screen: only where Claude can be asked and pictures can be sent (body.can-make, body.can-see).
const filmButton = o => node('button', { class: 'quiet makehere seehere', type: 'button', text: filmDraft(o) ? 'Συνέχισε την ανάγνωση εδώ' : 'Διάβασέ τη εδώ', on: { click: () => openMake(Object.assign({ kind: 'film' }, o)) } });

const FILM_ORDER = [
  ['Θώρακας', 'ποιότητα (προβολή, στροφή, εισπνοή, διείσδυση) → αεραγωγοί → πνευμονικά πεδία, συγκρίνοντας τις δύο πλευρές → υπεζωκότας και πλευροδιαφραγματικές γωνίες → καρδιά, μεσοθωράκιο και πύλες των πνευμόνων → διάφραγμα και υποδιαφραγματικός χώρος → οστά → μαλακά μόρια → σωλήνες, καθετήρες και ξένα σώματα → δεύτερη ματιά στις «κρυφές» περιοχές: κορυφές, πίσω από την καρδιά, πύλες, κάτω από το διάφραγμα.'],
  ['Οστό ή άρθρωση', 'ποιότητα και προβολές → ευθυγράμμιση → φλοιός (συνέχεια σε όλο το περίγραμμα κάθε οστού) → οστική πυκνότητα και υφή → μεσάρθρια διαστήματα → μαλακά μόρια.'],
  ['Κοιλία', 'ποιότητα και προβολή (ύπτια ή όρθια) → κατανομή αερίων → διάμετρος εντερικών ελίκων → ελεύθερος αέρας → περιγράμματα σπλάχνων (ήπαρ, σπλήνας, νεφροί, ψοΐτες, ουροδόχος κύστη) → αποτιτανώσεις → οστά → ξένα σώματα και σωλήνες.'],
];
const FILM_KNOWN = 'Η ανάγνωση αυτή έγινε γνωρίζοντας τη λεζάντα· το ότι συμφωνεί μαζί της δεν δείχνει ότι το AI θα το έβρισκε μόνο του.';
const FILM_BLIND = 'Η ανάγνωση αυτή έγινε χωρίς το AI να δει τη λεζάντα ή να ξέρει την απάντηση.';
const FILM_UNSEEN = 'Ό,τι δεν αναφέρω δεν αποκλείεται: το AI χάνει λεπτά ευρήματα (ρωγμώδες κάταγμα, μικρό πνευμοθώρακα, μικρό οζίδιο).';
const FILM_HYPO = 'Υποθέσεις προς έλεγχο, όχι διάγνωση.';
const FILM_NO_ANSWER = 'Για αυτή την εικόνα δεν υπάρχει επιβεβαιωμένη απάντηση: ό,τι διαβάστηκε από αυτήν δεν έχει με τι να ελεγχθεί.';
const FILM_TABLE = ['| Περιοχή | Τι φαίνεται | Τι θα το επιβεβαίωνε / απέκλειε |', '|---------|-------------|----------------------------------|'];

// Where the film is on its slide. Claude is shown the slide and answers with boxes only (fractions of the slide).
const BOX_PROMPT = [
  'Η εικόνα που σου δίνεται είναι μία διαφάνεια από διάλεξη Ιατρικής. Πάνω της υπάρχει τουλάχιστον μία ακτινογραφία ή άλλη διαγνωστική εικόνα (CT, MRI, υπέρηχος, αγγειογραφία, ΗΚΓ, ιστολογική ή κλινική φωτογραφία), μαζί με τίτλο, λεζάντα ή ετικέτες.',
  'Ένας φοιτητής θέλει να κοιτάξει τη διαγνωστική εικόνα μόνη της, πριν διαβάσει τη λεζάντα της. Δώσε μόνο το ορθογώνιο κάθε τέτοιας εικόνας πάνω στη διαφάνεια, ώστε να κοπεί από αυτήν.',
  '',
  'ΚΑΝΟΝΕΣ',
  '- Κάθε ορθογώνιο περιέχει ολόκληρη τη διαγνωστική εικόνα και τίποτα από τον τίτλο, τη λεζάντα, τις πηγές ή τα λογότυπα της διαφάνειας. Αν πρέπει να διαλέξεις, καλύτερα να μείνει έξω μια λεπτή λωρίδα της εικόνας παρά να μπει μέσα μια γραμμή κειμένου.',
  '- Αν η διαφάνεια έχει περισσότερες από μία διαγνωστικές εικόνες, δώσε ένα ορθογώνιο για την καθεμία, από αριστερά προς τα δεξιά και από πάνω προς τα κάτω, το πολύ τέσσερα.',
  '- Μη γράψεις τι δείχνει η εικόνα, ούτε τι λέει η λεζάντα. Μόνο τα ορθογώνια.',
  '',
  'ΜΟΡΦΗ ΤΗΣ ΑΠΑΝΤΗΣΗΣ',
  'Μόνο ένα αντικείμενο JSON, χωρίς τίποτα πριν ή μετά. Οι αριθμοί είναι κλάσματα από 0 έως 1: left και right του πλάτους της διαφάνειας, top και bottom του ύψους της, μετρημένα από την πάνω αριστερή γωνία της. Παράδειγμα για διαφάνεια με δύο εικόνες:',
  '{"films":[{"left":0.06,"top":0.24,"right":0.47,"bottom":0.82},{"left":0.53,"top":0.24,"right":0.94,"bottom":0.82}]}',
  'Αν δεν βλέπεις καμία διαγνωστική εικόνα: {"films":[]}',
].join('\n');
const BOX_MOST = 0.85;         // the largest part of a slide that a film cut out of it may be
function readBoxes(reply) {
  const text = String(reply), hand = ' Σημάδεψέ τη εσύ, με το «Θα την κόψω εγώ».';
  let got = null;
  try { got = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)); } catch (e) { got = null; }
  if (!got || !Array.isArray(got.films)) throw halt('Η απάντηση του Claude για τη θέση της εικόνας δεν είχε τη μορφή που χρειάζεται.' + hand);
  const boxes = [];
  let whole = false;
  for (const f of got.films.slice(0, 4)) {
    const v = f && typeof f === 'object' ? [f.left, f.top, f.right, f.bottom].map(Number) : null;
    if (!v || v.some(n => !(n >= 0 && n <= 1)) || v[2] - v[0] < 0.08 || v[3] - v[1] < 0.08) continue;
    // A box that is nearly the whole slide has its title and caption in it: cut like that, he would read the caption before he looks.
    if ((v[2] - v[0]) * (v[3] - v[1]) > BOX_MOST) { whole = true; continue; }
    boxes.push(v.map(n => Math.round(n * 1000) / 1000));
  }
  if (!boxes.length && whole) throw halt('Το ορθογώνιο που έδωσε το Claude έπιανε σχεδόν όλη τη διαφάνεια, μαζί με τον τίτλο και τη λεζάντα της, γι’ αυτό η εικόνα δεν κόπηκε.' + hand);
  if (!boxes.length) throw halt('Το Claude δεν βρήκε την εικόνα πάνω στη διαφάνεια.' + hand);
  return boxes;
}
// Which film of a slide he is reading, said by where it lies on the slide. A slide's caption is the text of the whole
// slide: with two films on it, it holds both captions, and neither he nor Claude can tell which one is the answer for
// the film he read unless this is said. box: the rectangle that was cut (Claude's, or his own); boxes, pick: the films
// Claude found on the slide, and which of them this one stands for. Among other films it is placed against them («η
// αριστερή της διαφάνειας»); a film cut alone is placed when it lies in one half of the slide («στο αριστερό μισό της
// διαφάνειας»: there may be another film in the other half): wholly, or, when it is narrower than about 60 % of the
// slide, with its middle well inside that half (a cut by hand often runs a little past the middle). '' when there is
// nothing to say.
function filmWhere(box, boxes, pick) {
  if (!box) return '';
  const mid = b => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2], me = mid(box), others = (boxes || []).filter((b, i) => i !== pick).map(mid);
  if (!others.length) {
    const half = (a, b, m, first, last) => b <= 0.55 || (b - a < 0.6 && m <= 0.4) ? first : a >= 0.45 || (b - a < 0.6 && m >= 0.6) ? last : '';
    const h = half(box[0], box[2], me[0], 'αριστερό', 'δεξί'), v = half(box[1], box[3], me[1], 'πάνω', 'κάτω');
    return h && v ? 'στο ' + v + ' ' + h + ' μέρος της διαφάνειας' : h || v ? 'στο ' + (h || v) + ' μισό της διαφάνειας' : '';
  }
  // Along one direction: first, last or in between (the second, the third), when the films are spread along it at all.
  const rank = (i, first, last, from) => {
    const all = others.map(p => p[i]), lo = Math.min(me[i], ...all), hi = Math.max(me[i], ...all);
    if (hi - lo < 0.12) return '';
    if (me[i] - lo < 0.06) return first;
    if (hi - me[i] < 0.06) return last;
    return ['δεύτερη', 'τρίτη'][all.filter(p => p < me[i] - 0.06).length - 1] + ' από ' + from;
  };
  const h = rank(0, 'αριστερή', 'δεξιά', 'αριστερά'), v = rank(1, 'πάνω', 'κάτω', 'πάνω');
  const place = h && v ? (/ /.test(h + v) ? '' : v + ' ' + h) : h || v;
  return place ? 'η ' + place + ' της διαφάνειας' : '';
}
// The one phrase for it: «εικόνα 1 από 2, η αριστερή της διαφάνειας», «η εικόνα στο αριστερό μισό της διαφάνειας».
function filmWhich(box, boxes, pick, n) {
  const where = filmWhere(box, boxes, pick);
  return n > 1 ? 'εικόνα ' + (pick + 1) + ' από ' + n + (where ? ', ' + where : '') : where ? 'η εικόνα ' + where : '';
}
// A part of a picture, cut out in the page (no file).
async function cropBlob(blob, box) {
  const bmp = await createImageBitmap(blob);
  const x = Math.round(box[0] * bmp.width), y = Math.round(box[1] * bmp.height), w = Math.max(1, Math.round((box[2] - box[0]) * bmp.width)), h = Math.max(1, Math.round((box[3] - box[1]) * bmp.height));
  const cv = node('canvas', { width: String(w), height: String(h) });
  cv.getContext('2d').drawImage(bmp, x, y, w, h, 0, 0, w, h);
  if (bmp.close) bmp.close();
  return new Promise((ok, bad) => cv.toBlob(b => b ? ok(b) : bad(new Error('the picture could not be cut')), 'image/png'));
}
// The film cut out of its slide by the page tool, from the PDF itself (sharper than cutting the page image), into the
// lecture's slides/zoom/ under the next free letter. Resolves the file, or null when the tool cannot do it here: the
// screen then cuts the page image itself (cropBlob).
async function cutFilm(l, n, box) {
  try {
    if (!l.pdf) return null;
    const dir = l.path + '/slides/zoom', stem = pageFile(l.pages, n).replace(/\.png$/, '');
    await desktop.fs.mkdir(dir, { recursive: true });
    const taken = await folder.files(dir).catch(() => []), free = 'abcdefghijklmnopqrstuvwxyz'.split('').find(ch => !taken.includes(stem + '-' + ch + '.png'));
    if (!free) return null;
    const out = dir + '/' + stem + '-' + free + '.png';
    await pageTool(null, 'zoom', { pdf: l.path + '/source.pdf', out: out, page: n, part: box });
    return (await desktop.fs.exists(out)) ? out : null;
  } catch (e) { return null; }
}

// The AI's own reading: one request, with the film. o: { what, projection, marker (his own words), blind: the film
// reaches Claude without its caption }. Every safeguard of the skill is in the request, and the answer is checked.
function filmPrompt(o) {
  const his = v => none(v) ? '(δεν το είπε)' : '«' + oneLine(v) + '»';
  return [
    'Είσαι ο συμμελετητής ενός φοιτητή Ιατρικής που μαθαίνει να διαβάζει ακτινογραφίες και άλλες διαγνωστικές εικόνες. Η εικόνα που σου δίνεται είναι από το υλικό του. Την κοίταξε ήδη μόνος του. Γράψε τώρα, στα ελληνικά, τη δική σου συστηματική ανάγνωση: θα του δειχτεί τελευταία, κάτω από την επικεφαλίδα «Μόνο AI, μη επιβεβαιωμένο». Είναι για μάθηση· δεν είναι διάγνωση για πραγματικό ασθενή.',
    o.blind
      ? 'Τη λεζάντα και τη διάγνωση της πηγής ΔΕΝ τις ξέρεις, και δεν πρέπει να τις μαντέψεις από το πλαίσιο: διαβάζεις μόνο ό,τι φαίνεται στην εικόνα.'
      : 'Πάνω στην εικόνα φαίνεται η λεζάντα ή ο τίτλος της πηγής. Η λεζάντα είναι η σωστή απάντηση και η ανάγνωσή σου δεν την αναιρεί ποτέ. Όπου η ανάγνωσή σου λέει το ίδιο, γράψε «το ίδιο με τη λεζάντα», όχι ότι την επιβεβαιώνει· μια λεζάντα που περιγράφει όλη την εικόνα δεν επιβεβαιώνει ό,τι λες για μία περιοχή (εκεί γράψε «η λεζάντα δεν λέει κάτι ειδικά εδώ»)· αν η ανάγνωσή σου διαφωνεί με τη λεζάντα, πες το σε μία απλή γραμμή και ότι ισχύει η λεζάντα.',
    '',
    'ΓΙΑΤΙ ΟΙ ΚΑΝΟΝΕΣ ΕΙΝΑΙ ΑΥΣΤΗΡΟΙ',
    'Τα μοντέλα AI κάνουν πραγματικά λάθη στις ακτινογραφίες: επινοούν ευρήματα, μπερδεύουν το αριστερά με το δεξιά, χάνουν λεπτά κατάγματα, και ακούγονται το ίδιο σίγουρα όταν κάνουν λάθος. Ό,τι γράφεις είναι υπόθεση προς έλεγχο.',
    '',
    'ΤΙ ΕΙΠΕ Ο ΙΔΙΟΣ ΓΙΑ ΤΗΝ ΕΙΚΟΝΑ (με δικά του λόγια· δεν είναι επιβεβαιωμένα)',
    '- Τι εξέταση είναι: ' + his(o.what),
    '- Προβολή: ' + his(o.projection),
    '- Δείκτης πλευράς (ποιο γράμμα, σε ποια άκρη της εικόνας): ' + his(o.marker),
    '',
    'ΚΑΝΟΝΕΣ',
    '1. Περιέγραψε πριν ερμηνεύσεις: πυκνότητα, σχήμα, θέση, όρια. Μετά, αν χρειάζεται, η υπόθεση, που εισάγεται ως υπόθεση («Υπόθεση:», «φαίνεται», «ίσως»).',
    '2. Καμία λέξη βεβαιότητας ή έμφασης («σίγουρα», «ξεκάθαρα», «σαφώς», «πιθανότατα», «προφανώς», «αναμφίβολα», «κατά πάσα πιθανότητα», «χαρακτηριστικό», «τυπικό»), σε κανέναν τύπο της («πιθανότατη αιτία», «χαρακτηριστικά ευρήματα», «τυπικές γραμμές»), και κανένα ποσοστό, με καμία μορφή: γράψε «περίπου το μισό», όχι «50 %».',
    '3. Μια περιοχή όπου δεν βλέπεις κάτι γράφεται «δεν βλέπω εύρημα»· ποτέ «φυσιολογικό», «χωρίς κάταγμα» ή «δεν υπάρχει …». Σε οστική ακτινογραφία με μία μόνο προβολή, πες ότι κάταγμα δεν αποκλείεται από μία λήψη.',
    '4. Τη θέση τη λες «δεξιά / αριστερά της εικόνας». Σε πρόσθια ακτινογραφία θώρακος ή κοιλίας, την πρώτη φορά πρόσθεσε: «(σε συνήθη προβολή η αριστερή πλευρά της εικόνας είναι η δεξιά του ασθενούς· ισχύει μόνο αν το δείχνει ο δείκτης)». Την πλευρά του ασθενούς τη λες ΜΟΝΟ αν ο φοιτητής έγραψε πιο πάνω ποιο γράμμα βρίσκεται σε ποια άκρη της εικόνας: τη βγάζεις από αυτό που είπε, ποτέ από τη συνήθη σύμβαση ή από δική σου ανάγνωση ενός δείκτη, και λες ότι στηρίζεται σε αυτό που είπε. Αν ο δείκτης που αναφέρει είναι ανάποδος από τη συνήθη σύμβαση, πες το σε μία γραμμή (κατοπτρική εικόνα και δεξιοκαρδία είναι και οι δύο πιθανές) και μην αποφασίσεις. Αν βλέπεις κάτι που ίσως είναι δείκτης και δεν το ανέφερε, δείξε πού είναι και ζήτα του να κοιτάξει· μην το διαβάσεις εσύ για λογαριασμό του.',
    '5. Μπορείς να πεις με ποια προβολή μοιάζει το φιλμ και από ποια σημεία (ωμοπλάτες μέσα ή έξω από τα πνευμονικά πεδία, ένδειξη «AP / φορητό / ύπτια» πάνω στο φιλμ, υδραερικό επίπεδο στον στόμαχο), ως υπόθεση όπως οι υπόλοιπες. Αν ο ίδιος δεν έγραψε ότι είναι όρθια PA, μη χαρακτηρίσεις την καρδιά ή το μεσοθωράκιο διογκωμένα: περιέγραψε τι βλέπεις και πρόσθεσε «το μέγεθος της καρδιάς δεν κρίνεται χωρίς επιβεβαιωμένη PA προβολή σε όρθια θέση».',
    '6. Για κάθε περιοχή γράψε και τι θα επιβεβαίωνε ή θα απέκλειε αυτό που βλέπεις: άλλη προβολή, συγκριτικό φιλμ, κλινικό σημείο, μέτρηση.',
    '7. Αν η εικόνα είναι μικρή, κομμένη, φωτογραφία οθόνης ή με χαμηλή αντίθεση, πες τι σε εμποδίζει να κρίνεις.',
    '8. Μη σχεδιάζεις πάνω στην εικόνα και μη δίνεις συντεταγμένες. Αν πάνω στην εικόνα φαίνεται όνομα ή αριθμός ασθενούς, μην το γράψεις.',
    '',
    'ΣΕΙΡΑ ΑΝΑΓΝΩΣΗΣ (μία γραμμή του πίνακα για κάθε βήμα της)',
  ].concat(FILM_ORDER.map(k => '- ' + k[0] + ': ' + k[1]), [
    'Για κάθε άλλη εξέταση χρησιμοποίησε την πλησιέστερη από αυτές και πες ποια, στη γραμμή «Όρια της εικόνας».',
    '',
    'ΜΟΡΦΗ ΤΗΣ ΑΠΑΝΤΗΣΗΣ',
    'Μόνο αυτά, με αυτή τη σειρά, χωρίς τίποτα πριν ή μετά: ο πίνακας, η γραμμή «Όρια της εικόνας» και η γραμμή «Κύριο εύρημα». Το «Κύριο εύρημα» είναι η μία γραμμή στην οποία δεσμεύεσαι: «Κύριο εύρημα: … στην … πλευρά της εικόνας», ή «Κύριο εύρημα: δεν βλέπω κανένα».',
    '',
    FILM_TABLE[0],
    FILM_TABLE[1],
    '| Ποιότητα | … | … |',
    '| Αεραγωγοί | … | … |',
    '',
    'Όρια της εικόνας: … (ή «—»)',
    'Κύριο εύρημα: …',
  ]).join('\n');
}
// Words the AI's reading of a film may not use (CLAUDE.md, the skill's step 4): a percentage or odds, in any way of
// writing them («50 %», «50 τα εκατό», «9 στις 10», «80 percent»), and a word of certainty, in any of its forms, in Greek
// or in English («χαρακτηριστικά ευρήματα», «τυπικές γραμμές», «πιθανότατη αιτία», «σαφής πύκνωση», «με βεβαιότητα»,
// «προφανώς», «οπωσδήποτε», «κατά πάσα πιθανότητα», «definitely», «πιθανότητα 9/10»).
// A refusal throws a whole answer away and a new one is a new request, so what is not a claim is let through. A word
// that states doubt: «δεν διακρίνονται σαφώς», «δεν είναι σίγουρο» (a negation before the word, in its own part of the
// clause: after the last «και», «ενώ», «αλλά», «ότι»…, because «δεν υπάρχει πνευμοθώρακας και η καρδιά είναι σαφώς
// διογκωμένη» asserts), «μη τυπικό», «δεν είναι χαρακτηριστικό», «χωρίς βεβαιότητα» (a negation right before the word). A
// word that describes and asserts nothing: «τα χαρακτηριστικά της σκίασης», «τα ακτινολογικά χαρακτηριστικά της», «με τα
// εξής χαρακτηριστικά:», «δύο χαρακτηριστικά της», «με χαρακτηριστικά πύκνωσης» (the noun: after an article, a number or
// «με», before a genitive, «που» or the end of the clause), «σαφές όριο», «σαφές περίγραμμα» (a margin), «βέβαια, …», «η
// λήψη γίνεται τυπικά σε όρθια θέση», «έγινε τυπικά σε όρθια θέση» (the adverb, of how a film is taken); and «το
// πιθανότερο αίτιο δεν κρίνεται» (πιθανότερ- is not in the list). His own words, the caption's and the digest's note,
// given as they stand (quoted): a word or a percentage that they have too, and the word that says the same in the other
// language (FILM_SAME: the caption's «typical» is «τυπική» in a Greek line about it). In the comparison that is all three;
// in the AI's reading, what he wrote about the examination, the projection and the marker, which the request hands to
// the model; in the rendering of the caption into Greek, the caption alone. What the model says in its own words is
// checked as before.
const FILM_SURE = /(^|[^α-ω])(σιγουρ|ξεκαθαρ|σαφωσ|σαφ(?:ησ|εσ)(?![α-ω])(?!\s+(?:ορι|περιγραμμ))|πιθανοτατ|κατα\s+πασα\s+πιθανοτητα|βεβαιοτητ|βεβαι(?:ο|η|οσ|ου|ησ|ων|εσ|οι|ουσ)(?![α-ω])|αναμφιβολ|αναμφισβητητ|αδιαμφισβητητ|(?:χωρισ|διχωσ|καμια|δεν\s+υπαρχει)\s+αμφιβολια|προφαν(?:ωσ|εσ|ησ)(?![α-ω])|οπωσδηποτε|ασφαλωσ(?![α-ω])|εμφανωσ(?![α-ω])|παθογνωμονικ|χαρακτηριστικ(?=[α-ω])|τυπικ(?=[α-ω]))/g;
const FILM_SURE_EN = /(^|[^a-z])(definite(?:ly)?|certain(?:ly|ty)?|clearly|obvious(?:ly)?|undoubtedly|unquestionabl[ey]|unmistakabl[ey]|pathognomonic|typical(?:ly)?|characteristic(?:ally)?|evident(?:ly)?|unequivocal(?:ly)?|(?:most|highly|very)\s+likely|(?:high|full)\s+confidence|confident(?:ly)?|sure(?:ly)?|no\s+doubt|without\s+(?:a\s+)?doubt)(?![a-z])/g;
const FILM_DOUBT = /(^|[^α-ω])(δεν|δε|οχι|χωρισ|μην?|ουτε)(?![α-ω])/;
const FILM_NOT = /(^|[^α-ωa-z])(δεν|δε|οχι|χωρισ|μην?|ουτε|not|no|without)(?:\s+[α-ωa-z]+){0,2}\s*$/;       // the negation stands right before the word
const FILM_PERCENT = /\d+(?:[.,]\d+)?\s*(?:[%％‰]|(?:επι\s+)?τοισ\s+εκατο|τα\s+εκατο|per\s*cent)|τοισ\s+εκατο|\d+\s+(?:στισ|στα|στουσ)\s+\d+|\d+\s+out\s+of\s+\d+|πιθανοτητ[α-ω]*\s+\d+\s*\/\s*\d+/g;
// The words that say the same in the two languages, by their stems: a line about an English caption says its word in Greek.
const FILM_SAME = [['τυπικ', 'typical'], ['χαρακτηριστικ', 'characteristic'], ['σαφ|ξεκαθαρ|εμφανωσ|προφαν', 'clear|obvious|evident'], ['σιγουρ|βεβαι|ασφαλωσ|οπωσδηποτε', 'definite|certain|sure|confiden'],
  ['αναμφι|αδιαμφισβητητ|(?:χωρισ|διχωσ|καμια|δεν\\s+υπαρχει)\\s+αμφιβολια', 'undoubtedly|unquestionabl|unmistakabl|unequivocal|no\\s+doubt|without\\s+(?:a\\s+)?doubt'], ['παθογνωμονικ', 'pathognomonic'], ['πιθανοτατ|κατα\\s+πασα\\s+πιθανοτητα', '(?:most|highly|very)\\s+likely']]
  .map(p => [new RegExp('^(?:' + p[0] + ')'), new RegExp('(^|[^α-ω])(?:' + p[0] + ')'), new RegExp('^(?:' + p[1] + ')'), new RegExp('(^|[^a-z])(?:' + p[1] + ')')]);
function filmUnsafe(t, quoted) {
  const text = fold(t), cap = fold(quoted || '');
  // «50%», «50 %» and «50 τοις εκατό» are one percentage; «5 %» is not the «25 %» of the caption.
  const flat = s => s.replace(/\s*(?:[%％]|(?:επι\s+)?τοισ\s+εκατο|τα\s+εκατο|per\s*cent)/g, '%').replace(/\s+/g, ''), capFlat = flat(cap);
  const quotes = said => { for (let at = capFlat.indexOf(said); at >= 0; at = capFlat.indexOf(said, at + 1)) if (!/^\d/.test(said) || !/\d[.,]?$/.test(capFlat.slice(Math.max(0, at - 2), at))) return true; return false; };
  for (const m of text.matchAll(FILM_PERCENT)) if (!quotes(flat(m[0]))) return 'είχε ποσοστό';
  const hits = [...text.matchAll(FILM_SURE)].map(m => [m, '[^α-ω]']).concat([...text.matchAll(FILM_SURE_EN)].map(m => [m, '[^a-z]']));
  for (const [m, edge] of hits) {
    const at = m.index + m[1].length, before = text.slice(0, at), clause = before.split(/[.,;·:!?\n|()«»"]/).pop();
    // The negation that makes «σαφώς» a doubt stands in the word's own part of the clause: Greek puts no comma before «και» or «ενώ».
    const near = clause.split(/(?:^|\s)(?:και|κι|αλλα|ενω|ομωσ|ωστοσο|γιατι|επειδη|οτι|πωσ|που)\s/).pop();
    if (['σιγουρ', 'ξεκαθαρ', 'σαφωσ'].includes(m[2]) ? FILM_DOUBT.test(near) : FILM_NOT.test(clause)) continue;
    // The noun: «τα χαρακτηριστικά της σκίασης», «τα ακτινολογικά χαρακτηριστικά της», «με τα εξής χαρακτηριστικά:», «δύο
    // χαρακτηριστικά της:», «με χαρακτηριστικά πύκνωσης». Not «(τα) χαρακτηριστικά ευρήματα», «είναι χαρακτηριστικά», «τα
    // ευρήματα χαρακτηριστικά της συμφόρησης» (between the article and the noun only an adjective stands).
    if (m[2] === 'χαρακτηριστικ' && /(^|[^α-ω])(?:(?:τα|των)(?:\s+(?:[α-ω]*ικ(?:α|ων)|εξησ|κυρι(?:α|ων)|παρακατω|παραπανω|ιδια|υπολοιπα|αλλα|δυο|τρια))?|με|δυο|τρια|τεσσερα|πεντε|μερικα|καποια)\s+$/.test(before)
      && /^χαρακτηριστικ(?:α|ων)(?![α-ω])(?:\s+(?:τησ|του|των|τουσ|που|αυτησ|αυτου|αυτων)(?![α-ω])|\s+[α-ω]+(?:ησ|ασ|ου|ων|οσ|εωσ)(?![α-ω])|\s*(?:[.,;·:!?\n|()«»"]|$))/.test(text.slice(at))) continue;
    // «η λήψη γίνεται τυπικά σε όρθια θέση», «έγινε τυπικά σε όρθια θέση» is the adverb, of how a film is taken; «τυπικά ευρήματα», «είναι τυπικά», «ευρήματα τυπικά σε πνευμονία» is not
    if (m[2] === 'τυπικ' && /^τυπικα\s+(?:σε|στ(?:ον|ην|η|ο|ουσ|ισ|α))(?![α-ω])/.test(text.slice(at))
      && (/[α-ω](?:ται|νται)\s+$/.test(before) || /^τυπικα\s+[α-ω]+\s+(?:[α-ω]+\s+)?(?:ορθια|υπτια|πρηνη|καθιστη|πλαγια|θεση|εισπνοη|εκπνοη|προβολη|κατακλιση)(?![α-ω])/.test(text.slice(at)))) continue;
    if (new RegExp('(^|' + edge + ')' + m[2].replace(/\s+/g, '\\s+')).test(cap)) continue;
    // The same word in the other language: the caption's «typical» said as «τυπική», or the Greek caption's word in
    // English. Not inside « »: what is given there is given word for word, so it has to be there in those words.
    if (before.split('«').length <= before.split('»').length && FILM_SAME.some(p => (p[0].test(m[2]) && p[3].test(cap)) || (p[2].test(m[2]) && p[1].test(cap)))) continue;
    return 'είχε λέξη βεβαιότητας';
  }
  return '';
}
// He has named the marker when his words give a letter and the edge it stands at: «R στην αριστερή άκρη», «L πάνω
// δεξιά», «το Δ αριστερά». The field asks a question, so «ναι», «R», «τίποτα», «άγνωστο», «?», «δεν βλέπω», «κανένας»
// name none: a letter with no edge says nothing about the patient's sides, and neither does any answer with a negation.
function filmMarked(marker) {
  if (none(marker)) return false;
  const t = fold(marker), words = t.split(/[^a-zα-ω]+/).filter(Boolean);
  if (/(^|[^α-ω])(?:(?:δεν|δε|οχι|χωρισ|μην?|ουτε)(?![α-ω])|κανεν|τιποτα|αγνωστ)|(^|[^a-z])(?:no|not|none|without|unknown)(?![a-z])/.test(t)) return false;
  const side = w => /^(?:δεξι|αριστερ)/.test(w) || w === 'right' || w === 'left', letter = w => ['r', 'l', 'δ', 'α', 'a'].includes(w) || side(w);
  return words.some((w, i) => letter(w) && words.some((v, j) => j !== i && side(v)));
}
const FILM_PATIENT = /(^|[^α-ω])(?:του|τησ|στον|στην|τον|την)\s+ασθεν(?:ουσ|η)(?![α-ω])/;
// The line the reading commits to. The request fixes its form: a finding with its place as a side «της εικόνας», or «δεν
// βλέπω κανένα». It never says «φυσιολογικό» (what the AI does not see is not thereby excluded), a side is a side of the
// image, and the patient's side is named only from the marker he wrote himself (marker: his words, or nothing).
// Each «δεξιά / αριστερά» of the line is checked by itself, in its own part of the line (between commas): what follows it
// says «της εικόνας» (or «του ασθενούς», from the marker he named) before the next one does, as in «στη δεξιά πλευρά της
// εικόνας», «δεξιά και αριστερά της εικόνας», «της εικόνας δεξιά». A chamber of the heart is not a side («της αριστερής
// κοιλίας», «του δεξιού κόλπου»); a lobe or a hemidiaphragm named with a side is one («στον δεξιό κάτω λοβό»).
function filmMainUnsafe(main, marker) {
  const t = fold(main), named = filmMarked(marker);
  const patient = FILM_PATIENT;
  if (/φυσιολογικ/.test(t)) return 'το «Κύριο εύρημα» έλεγε «φυσιολογικό»';
  // Normality in other words («χωρίς παθολογικά ευρήματα», «δεν υπάρχει εύρημα», «κανένα παθολογικό εύρημα»): the line is a finding or «δεν βλέπω …».
  if (/^\s*(?:(?:χωρισ|διχωσ)\s+(?:[α-ω]+\s+){0,3}?(?:ευρημα|παθολογ)|δεν?\s+υπαρχ|(?:κανενα?|καμια|ουδεν)\s+(?:[α-ω]+\s+)?(?:παθολογ|ευρημα))/.test(t)) return 'το «Κύριο εύρημα» έλεγε ότι δεν υπάρχει εύρημα, αντί για «δεν βλέπω κανένα»';
  if (patient.test(t) && !named) return 'το «Κύριο εύρημα» έλεγε πλευρά του ασθενούς, ενώ δεν έχεις γράψει πού είναι ο δείκτης πλευράς';
  const of = /(^|[^α-ω])(?:τησ\s+εικονασ|στην\s+εικονα)(?![α-ω])/;
  for (const part of t.replace(/[()«»"]/g, ' ').split(/[.,;·:]/)) {
    const sides = [...part.matchAll(/(^|[^α-ω])(?:δεξι|αριστερ)[α-ω]*/g)].map(m => [m.index + m[1].length, m.index + m[0].length]);
    let next = false;
    for (let i = sides.length - 1; i >= 0; i -= 1) {
      const after = part.slice(sides[i][1], i + 1 < sides.length ? sides[i + 1][0] : part.length), before = part.slice(0, sides[i][0]);
      next = /^\s+(?:κοιλι|κολπ)/.test(after) || of.test(after) || patient.test(after) || (next && /^\s+(?:και|κι|η)(?:\s+(?:στον|στην|στο|στη|στα|στουσ|στισ|τον|την|το|τη|του|τησ))?\s+$/.test(after)) || /(?:τησ\s+εικονασ|στην\s+εικονα)\s+$/.test(before);
      if (!next) return 'το «Κύριο εύρημα» δεν έλεγε τη θέση ως πλευρά «της εικόνας»';
    }
  }
  return '';
}
// Anywhere in the reading, not only in the line it commits to: while he has named no marker, no finding is placed on a
// side «του ασθενούς». The one sentence the request itself asks for, in its parenthesis («(σε συνήθη προβολή η αριστερή
// πλευρά της εικόνας είναι η δεξιά του ασθενούς· ισχύει μόνο αν το δείχνει ο δείκτης)»), is not a finding, and neither is
// a line that says the side cannot be told («δεν κρίνεται ποια είναι η δεξιά του ασθενούς»). The side may stand before
// the patient or after («δεξιά στον ασθενή», «στον ασθενή η πύκνωση είναι δεξιά», «στον πνεύμονα του ασθενούς δεξιά»).
function filmSideUnsafe(text, marker) {
  if (filmMarked(marker)) return '';
  const t = fold(text).replace(/\([^()]*(?:συνηθη\s+προβολη|ισχυει\s+μονο\s+αν)[^()]*\)/g, ' ');
  for (const m of t.matchAll(/(^|[^α-ω])(?:(?:δεξι|αριστερ)[α-ω]*(?:[ \t]+[α-ω]+){0,4}[ \t]+(?:του|τησ|στον|στην|τον|την)[ \t]+ασθεν(?:ουσ|η)(?![α-ω])|(?:του|τησ|στον|στην|τον|την)[ \t]+ασθεν(?:ουσ|η)(?:[ \t]+[α-ω]+){0,4}[ \t]+(?:δεξι|αριστερ)[α-ω]*(?![α-ω])(?![ \t]+(?:τησ[ \t]+εικονασ|κοιλι|κολπ)))/g)) {
    const clause = t.slice(0, m.index + m[1].length).split(/[.,;·:!?\n|()«»"]/).pop();
    if (/(^|[^α-ω])(?:ποι[αοε][α-ω]*|αν)(?![α-ω])/.test(clause)) continue;
    if (/(^|[^α-ω])(?:ονομα|στοιχει|αριθμο)/.test(clause)) continue;       // where the patient's name is printed on the film is not a finding
    return 'έλεγε πλευρά του ασθενούς, ενώ δεν έχεις γράψει πού είναι ο δείκτης πλευράς';
  }
  return '';
}
// his: what he wrote himself about the examination, the projection and the marker. The request hands these words to the
// model, and a reading that repeats them («για την προβολή έγραψες «σίγουρα PA»») is not refused for them.
function readFilmReply(reply, marker, his) {
  const what = 'την ανάγνωση της εικόνας', text = unfenced(reply).replace(/\r/g, ''), bad = filmUnsafe(text, his);
  if (bad) throw malformed(what, bad);
  const cells = l => l.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map(k => k.trim());
  const rows = text.split('\n').filter(l => /^\s*\|/.test(l)).map(cells).filter(c => c.length >= 3 && !/^[\s:-]*$/.test(c.join('')) && fold(c[0]) !== 'περιοχη').map(c => [c[0], c[1], c.slice(2).join(' / ')]);
  const one = key => { const m = new RegExp('^\\**' + key + '\\**\\s*:\\**[ \\t]*(.*)$', 'm').exec(text); return m ? oneLine(m[1].replace(/\*\*/g, '')) : ''; };
  const main = one('Κύριο εύρημα'), limits = one('Όρια της εικόνας');
  if (rows.length < 2 || rows.some(c => !c[0] || !c[1])) throw malformed(what, 'δεν είχε τον πίνακα με τις περιοχές');
  if (!main) throw malformed(what, 'έλειπε η γραμμή «Κύριο εύρημα»');
  const side = filmMainUnsafe(main, marker) || filmSideUnsafe(text, marker);
  if (side) throw malformed(what, side);
  return { rows: rows.map(c => c.map(v => v.replace(/\|/g, '/'))), limits: none(limits) ? '' : limits, main: main };
}
const filmTable = ai => FILM_TABLE.concat(ai.rows.map(c => '| ' + c.join(' | ') + ' |')).join('\n');

// What his reading, the caption and the AI's reading say beside each other: two or three lines, and the caption in
// Greek when its source wrote it in another language. o: { own, caption, ai (or null), blind, figure: what the digest
// notes about the picture (Greek already, and not the source's words), which: the film of the slide he read, in the
// words of filmWhich (a slide's caption is for all its films), seen: his reading was written with the caption known }.
function comparePrompt(o) {
  const which = o.which ? [
    '- Η λεζάντα που ακολουθεί είναι το κείμενο ολόκληρης της διαφάνειας. Αν έχει μέρη για περισσότερες από μία εικόνες (όπως «[αριστερή εικόνα] …» και «[δεξιά εικόνα] …»), σωστή απάντηση για τη δική του εικόνα είναι μόνο το μέρος που η διαφάνεια αποδίδει σε αυτήν, και μόνο με αυτό συγκρίνεις· ό,τι γράφει για άλλη εικόνα δεν το αποδίδεις στη δική του. Ποια εικόνα διάβασε το λέει η ενότητα «ΠΟΙΑ ΕΙΚΟΝΑ ΤΗΣ ΔΙΑΦΑΝΕΙΑΣ ΔΙΑΒΑΣΕ»: ΜΗΝ το συμπεράνεις από όσα έγραψε ο ίδιος ή το AI. Αν από τη λεζάντα δεν φαίνεται ποιο μέρος της είναι για ποια εικόνα, πες το σε μία γραμμή και μην αποφασίσεις εσύ.',
  ] : [];
  return [
    'Είσαι ο συμμελετητής ενός φοιτητή Ιατρικής που μαθαίνει να διαβάζει ακτινογραφίες. Διάβασε μια εικόνα μόνος του, μετά είδε τη λεζάντα της πηγής του και, τελευταία, μια ανάγνωση από AI. Γράψε, στα ελληνικά, τη σύγκριση: δύο ή τρεις γραμμές. Την εικόνα δεν τη βλέπεις τώρα· γράφεις μόνο από τα κείμενα που ακολουθούν.',
    '',
    'ΚΑΝΟΝΕΣ',
    '- Η λεζάντα της πηγής είναι η σωστή απάντηση. Η ανάγνωση του AI είναι υποθέσεις και δεν την αναιρεί ποτέ.',
    '- Πες: τι είδε ο ίδιος που το λέει και η λεζάντα· τι αναφέρει η λεζάντα που ο ίδιος δεν ανέφερε· και τι ανέφερε μόνο το AI (αυτό μένει μη επιβεβαιωμένο).',
    '- Αν ο ίδιος ανέφερε κάτι που η λεζάντα δεν αναφέρει, ΜΗΝ του πεις ότι δεν υπάρχει: πες ότι αυτή η εικόνα δεν έχει με τι να το ελέγξει, και ότι το ότι δεν το είδε το AI δεν αποδεικνύει τίποτα.',
    '- Όπου η ανάγνωση του AI λέει το ίδιο με τη λεζάντα, γράψε «το ίδιο με τη λεζάντα», όχι ότι την επιβεβαιώνει. Αν το AI διαφωνεί με τη λεζάντα, πες το σε μία απλή γραμμή και ότι ισχύει η λεζάντα.',
    '- Αν δεν υπάρχει λεζάντα, πες ότι επιβεβαιωμένη απάντηση δεν υπάρχει και σύγκρινε μόνο όσα είπαν οι δύο, χωρίς να δώσεις δίκιο σε κανέναν.',
    '- Μιλάς σαν συνάδελφος, όχι σαν εξεταστής: χωρίς βαθμό, χωρίς έπαινο, χωρίς επίπληξη. Καμία λέξη βεβαιότητας («σίγουρα», «ξεκάθαρα», «σαφώς», «πιθανότατα», «προφανώς», «αναμφίβολα», «κατά πάσα πιθανότητα», «χαρακτηριστικό», «τυπικό»), σε κανέναν τύπο της, κανένα ποσοστό, κανένα νέο εύρημα δικό σου. Θέση μόνο ως «δεξιά / αριστερά της εικόνας».',
    '- Ο προηγούμενος κανόνας αφορά τα δικά σου λόγια. Ό,τι γράφει η λεζάντα μπορείς να το παραθέσεις όπως είναι, μέσα σε « », με τις λέξεις και τα ποσοστά της, και η «ΑΠΟΔΟΣΗ» την αποδίδει πιστά, χωρίς να της αλλάξεις τίποτα. Το ίδιο ισχύει για ό,τι έγραψε ο ίδιος: τα λόγια του και τα λόγια της λεζάντας τα επαναλαμβάνεις μόνο μέσα σε « », ποτέ σαν δικά σου.',
  ].concat(which, [
    '',
    'ΜΟΡΦΗ ΤΗΣ ΑΠΑΝΤΗΣΗΣ',
    'Τα δύο μέρη, το καθένα κάτω από τη γραμμή του, ακριβώς όπως είναι γραμμένη εδώ. Τίποτα πριν ή μετά.',
    '',
    '=== ΣΥΓΚΡΙΣΗ ===',
    'Δύο ή τρεις γραμμές, η καθεμία με «- » μπροστά.',
    '',
    '=== ΑΠΟΔΟΣΗ ===',
    'Αν η λεζάντα είναι γραμμένη σε άλλη γλώσσα, η πιστή απόδοσή της στα ελληνικά, σε μία παράγραφο, χωρίς να προσθέσεις τίποτα. Αν είναι ήδη στα ελληνικά, ή δεν υπάρχει, γράψε μόνο «—».' + (none(o.figure) ? '' : ' Αποδίδεις μόνο τη λεζάντα της πηγής: η σημείωση της καταγραφής είναι ήδη στα ελληνικά και δεν επαναλαμβάνεται εδώ.'),
    '',
    'Η ΔΙΚΗ ΤΟΥ ΑΝΑΓΝΩΣΗ (αυτούσια' + (o.seen && !none(o.own) ? '· την έγραψε ή την άλλαξε έχοντας ήδη δει τη λεζάντα, άρα δεν είναι ανάγνωση χωρίς βοήθεια' : '') + ')',
    none(o.own) ? '(Δεν έγραψε δική του ανάγνωση.)' : fit(o.own, 12000),
    '',
  ], o.which ? ['ΠΟΙΑ ΕΙΚΟΝΑ ΤΗΣ ΔΙΑΦΑΝΕΙΑΣ ΔΙΑΒΑΣΕ', o.which, ''] : [], [
    'Η ΛΕΖΑΝΤΑ ΤΗΣ ΠΗΓΗΣ (αυτούσια)',
    none(o.caption) ? '(Δεν υπάρχει λεζάντα.)' : fit(o.caption, 12000),
    '',
  ], none(o.figure) ? [] : [
    'ΣΗΜΕΙΩΣΗ ΤΗΣ ΚΑΤΑΓΡΑΦΗΣ ΤΗΣ ΔΙΑΦΑΝΕΙΑΣ (τι είδους εικόνα είναι και τι γράφουν οι ετικέτες της· τη γράφει η καταγραφή των διαφανειών, ήδη στα ελληνικά. Δεν είναι λόγια της πηγής και δεν μπαίνει στην «ΑΠΟΔΟΣΗ»)',
    fit(o.figure, 6000),
    '',
  ], [
    'Η ΑΝΑΓΝΩΣΗ ΤΟΥ AI («Μόνο AI, μη επιβεβαιωμένο»' + (o.ai && o.blind ? '· έγινε χωρίς το AI να ξέρει τη λεζάντα' : '') + ')',
    o.ai ? filmTable(o.ai) + (o.ai.limits ? '\nΌρια της εικόνας: ' + o.ai.limits : '') + '\nΚύριο εύρημα: ' + o.ai.main : '(Δεν ζητήθηκε ανάγνωση από το AI.)',
  ]).join('\n');
}
// caption: the source's caption; own: his own reading; note: what the digest notes about the picture. The comparison
// may repeat all three as they stand. The rendering is of the caption alone.
function readCompare(reply, caption, own, note) {
  const what = 'τη σύγκριση', text = unfenced(reply).replace(/\r/g, ''), split = text.split(/^===\s*(.+?)\s*===[ \t]*$/m), got = {};
  for (let i = 1; i < split.length; i += 2) got[fold(split[i])] = split[i + 1].trim();
  const lines = String(got[fold('ΣΥΓΚΡΙΣΗ')] || '').split('\n').map(l => l.replace(/^\s*(?:[-*•]|\d+\.)\s+/, '').replace(/^#+\s*/, '').trim()).filter(Boolean).slice(0, 4);
  if (!lines.length) throw malformed(what, 'δεν είχε τις γραμμές της');
  const bad = filmUnsafe(lines.join(' '), [caption || '', note || '', own || ''].join('\n'));
  if (bad) throw malformed(what, bad);
  const said = oneLine(got[fold('ΑΠΟΔΟΣΗ')] || '');
  // The rendering is shown and filed beside the caption as the caption's own words in Greek: nothing of the kind may be added to it.
  const added = none(said) ? '' : filmUnsafe(said, caption);
  if (added) throw malformed(what, 'η απόδοση της λεζάντας ' + added + ' που η λεζάντα δεν έχει');
  return { text: lines.map(l => '- ' + l).join('\n'), rendering: none(said) ? '' : said.replace(/^#+\s*/, '') };
}

