# Module `oral` («Προφορικά»)

Oral exam practice on his own lectures. The module file is `tools/app/modules/oral.js`; its scenarios are `module-harness/scenarios/oral-*.js`. It is offered at `home` (one card per course), `course` (he picks lectures) and `lecture` (that lecture).

## Data files

Both are in `my/courses/<course>/practice/oral/`. Nothing else is written, except one entry in `learnings.md` through `ctx.keep` when he presses «Κράτα όσα έλειψαν στο «Με δυσκόλεψε»» (the entry is `- (date) Προφορικά: <question> — Έλειψαν:` with the missed points as a list under it, one `- point (σ. N)` each: since interface version 2 `ctx.keep` keeps lists under «Με δυσκόλεψε»), and files in Downloads through the app's «Εξαγωγή».

### `sessions.json`, format `study-oral/1`

Every exam he started: its questions, the checklist of each, what was asked and answered, and what he ticked. Written with `ctx.data.updateJson` (read first; never written when the read fails or when the file is not in this format). The file keeps 40 sessions, oldest first: with each new one the oldest **finished** session goes. A session in the middle (`finished: null`, it may hold answers he typed) is never dropped, and neither is an entry this version does not recognise (it is left exactly as it is, not shown, and counted in one line on the first screen); with only such entries over the bound the file stays longer, and the first screen tells him to close the exams he will not continue. Other modules may read it with `ctx.data.readJson(course, 'sessions.json', { from: 'oral' })`.

```json
{
  "format": "study-oral/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "sessions": [
    {
      "id": "o-20261227-1000-1",
      "started": "2026-12-27T10:00",
      "finished": "2026-12-27T10:25",
      "lectures": ["02-therapeia-kardiakis-aneparkeias"],
      "mode": "adaptive",
      "timer": 120,
      "results": "s-2026-12-27-10-25-1",
      "questions": [
        {
          "id": "o-20261227-1000-1-q1",
          "lecture": "02-therapeia-kardiakis-aneparkeias",
          "text": "Πείτε μου πώς αντιμετωπίζεται η οξεία καρδιακή ανεπάρκεια.",
          "slides": [1, 2],
          "checklist": [
            { "text": "Καθιστή θέση και οξυγόνο", "slides": [2], "said": true },
            { "text": "Διουρητικά: μειώνουν τον όγκο υγρών", "slides": [1, 2], "said": false, "unsure": [1] }
          ],
          "followups": [
            { "text": "Τι κάνουν τα αγγειοδιασταλτικά στο προφορτίο και στο μεταφορτίο;", "slides": [1] }
          ],
          "outside": "Στην πράξη η σειρά εξαρτάται από την αρτηριακή πίεση.",
          "exchanges": [
            { "kind": "main", "question": "Πείτε μου πώς αντιμετωπίζεται η οξεία καρδιακή ανεπάρκεια.", "slides": [1, 2], "answer": "Βάζουμε τον ασθενή καθιστό και δίνουμε οξυγόνο.", "seconds": 75 },
            { "kind": "followup", "question": "Ορίστε μου το προφορτίο.", "slides": [1], "answer": "", "seconds": 40 }
          ],
          "state": "done",
          "skipped": false,
          "outcome": "partly"
        }
      ]
    }
  ]
}
```

Session fields:

| field | meaning |
|---|---|
| `id` | `o-YYYYMMDD-HHMM-k`, unique in the file |
| `started`, `finished` | local times `YYYY-MM-DDTHH:MM`; `finished` is `null` while the exam is in the middle («Εξέταση στη μέση») |
| `lectures` | the lecture slugs he chose |
| `mode` | `adaptive`: each follow-up is one request on his answer; `prepared`: the follow-ups made together with the question are used, no further request |
| `timer` | seconds he set for an answer, `0` for none |
| `results` | the id of the entry this session added to `results.json`, or `null` (not added yet, or no question was checked) |
| `again` | optional: the id of the session whose questions were asked again |
| `questions` | in the order asked |

Question fields:

| field | meaning |
|---|---|
| `id` | the session id and `-qN`; it is the `ref` of the item in `results.json` |
| `lecture` | lecture slug |
| `text` | the examiner's question (text from Claude: untrusted, shown as text) |
| `slides` | all slides the checklist cites, sorted |
| `checklist` | the points of a full answer. Each has `text` (no slide number inside it), `slides` (one to four slide numbers that were sent in the request and exist in the digest) and `said` (his tick). `unsure`: those of its slides whose digest entry has a remark of whoever read the slide (`remark`); the name is kept from the first version, it does not mean "unreadable" (an unreadable slide is never sent, so no point can cite one) |
| `followups` | up to two follow-up questions prepared with the question, each `{ text, slides }` |
| `outside` | what Claude added that is not on his slides, and any point that came back without a valid slide reference; shown only under «Εκτός του υλικού σου:». `""` when there is none |
| `exchanges` | what was asked and answered, in order: `kind` (`main` or `followup`), `question`, `slides` (where its answer stands), `answer` (his text; `""` when he answered only aloud; `null` while it waits, and when he skipped it or only looked), `seconds` (his own time, without the wait for a follow-up request; only when a time was set, otherwise `null`), `passed: true` when he skipped it («Προσπέρασε την ερώτηση»), `peeked: true` when he pressed «Δες τι περιλαμβάνει η πλήρης απάντηση» with an empty box. While the exchange waits: `draft` (what stood in the answer box when he left the box, the question or the view; put back when he returns) and `spent` (seconds of the clock used so far); both are removed when the exchange is over |
| `state` | `ask` (being examined), `review` (the checklist is on screen), `done` |
| `skipped` | he skipped the main question («Προσπέρασε την ερώτηση») |
| `outcome` | `null` until checked, then `right` (every point ticked), `partly`, `wrong` (none), `skipped`. It is set when he presses «Επόμενη ερώτηση» / «Τέλος εξέτασης» (from that press the ticks are fixed). When an exam is closed early, a question in `review` gets an outcome only if he ticked at least one point or skipped it; a checklist that was only on screen stays `review` with `outcome: null` and is not a result |

### `results.json`, shared format `study-results/1`

One entry for each closed session, appended with `ctx.shared.addSession` when he presses «Τέλος εξέτασης» or «Κλείσε την εξέταση εδώ» (which asks «Να κλείσει;» first): `kind: "oral"`, `lecture` the one lecture of the session or `null` for several, and one item for each question that has an outcome: `ref` the question id, `lecture`, `slides`, `outcome` as above, `judged: "self"`. A session with no such question adds nothing.

The entry is added once. Before adding, the module reads its own results and looks for an entry, not older than the session, whose items carry this session's question ids; if there is one (the result was added but the save of `sessions.json` failed, or the app was closed between the two writes), that entry's id and outcomes are taken and nothing is added. The closing runs behind the saves of the ticks, never beside them.

```json
{
  "format": "study-results/1",
  "module": "oral",
  "course": "kardiologia",
  "sessions": [
    {
      "id": "s-2026-12-27-10-25-1",
      "module": "oral",
      "when": "2026-12-27T10:25",
      "lecture": "02-therapeia-kardiakis-aneparkeias",
      "kind": "oral",
      "items": [
        { "ref": "o-20261227-1000-1-q1", "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [1, 2], "outcome": "partly", "judged": "self" }
      ]
    }
  ]
}
```

### What it reads of other modules

`practice/marks/marks.json` through `ctx.shared.marks`: a slide he marked `skip` is not sent and cannot be cited; a lecture whose slides are all marked `skip` gets no request (the button is off and the line names his own marks); slides marked `sos` are preferred: Claude is told «Ο φοιτητής έχει σημειώσει αυτές τις διαφάνειες: σ. … Διάλεξε πρώτα θέματα που τις περιλαμβάνουν, όσο έχουν υλικό για ερώτηση, και μετά από τις υπόλοιπες.» (never the word SOS), they are the slides that go when a lecture does not fit into one request (the line then says «…χώρεσαν N από τις M διαφάνειες, πρώτα όσες σημείωσες SOS.»), and a question whose points rest on one carries the label «SOS · το σημείωσες εσύ». `practice/plan/exams.json` through `ctx.shared.exams`, for the line on the card («Προφορική εξέταση σε 9 ημέρες»). His `glossary.md` through `ctx.glossary` (read-only, on «Ξεκίνα την εξέταση»): the rows whose term stands in the slides that go are sent along, so that the points come in his own Greek for each term (see "Language" below); if the glossary cannot be read the exam goes on without the rows and says «Το γλωσσάρι του μαθήματος δεν διαβάστηκε· οι ερωτήσεις έγιναν χωρίς τους όρους του.» The card has a line at home as well: what waits over all his courses (an exam in the middle, then the nearest oral exam of his plan) or else his last exam, with the name of the course when it is about one (`ctx.text.cardLine`). The module works when either is missing or unreadable.

### Small state of the screen (`ctx.local`)

`count` (1, 3 or 5), `mode`, `timer`, and `lectures:<course>` (the lectures last picked on that course).

## Requests to Claude

| press | requests |
|---|---|
| «Ξεκίνα την εξέταση» | one for each lecture that gets questions (at most as many as the questions). Each carries that lecture's slides from the digest, the section titles of its notes and the rows of his glossary for the terms of those slides, and asks for JSON: `{"questions":[{"text","checklist":[{"text","slides"}],"followups":[{"text","slides"}],"outside"}]}`. Questions are saved as each request returns, so «Διακοπή» or a failure keeps the earlier ones |
| «Απάντησα», mode `adaptive`, with text in the box, fewer than two follow-ups so far | one: the slides of the topic, the exchange so far and the checklist; the answer is `{"followup": "…" or null, "slides": [n]}` |
| «Απάντησα» otherwise, and every other button | none |

«Ξανά οι ίδιες ερωτήσεις» makes no request for the questions; follow-ups then follow the choice in «Νέα εξέταση» (`adaptive`: one request each, announced beside «Απάντησα»; `prepared`: none), and the line under the button says exactly that. The first screen gives a forecast, not a bound («έως N αιτήματα ακόμη»): a follow-up request that fails or is stopped can be pressed again, and each press is one request with its own line.

What comes back is checked in code:

- Slide numbers must be among the slides sent. A point is "from his material" when its `slides` name one to four such slides. A slide number written inside the text of a point counts too: one of this lecture that was sent joins the point's `slides`; any other (never sent, marked «Εκτός ύλης», another lecture) makes the point unchecked. Unchecked points go to `outside`, as do points that cite more than four slides.
- No text from Claude keeps a reference of its own. Markdown links become their words and plain references lose their form (taken out of questions and points; left as plain words, without parentheses, in `outside`, with the sentence «Οι αριθμοί διαφανειών σε αυτό το κείμενο είναι του Claude και δεν ελέγχθηκαν.»). The same is done again where text leaves the module (`ctx.keep`, the examiner sheet, `ctx.ui.outside`), so an older or hand-edited file gets no links either. The only links are the checked `slides`.
- A question with no text or fewer than two valid points is dropped. A follow-up without a valid slide is refused; one that repeats the question or an earlier follow-up is not asked (prepared: dropped; on his answer: taken as "nothing more to ask").
- When Claude returns fewer questions than asked, or some are dropped, each is said in its own sentence, only when it happened.

### Language

The request asks for every text in Greek, as he would say it in the exam: what a slide writes in English is rendered faithfully in Greek, and a medical term the slide gives in English or Latin is written as the Greek term with the slide's own term in parentheses («αναδιαμόρφωση (remodeling)»). The Greek comes from his glossary when the term is there (the rows go under «## Όροι από το γλωσσάρι του μαθήματος (όρος της διαφάνειας → ελληνική απόδοση)»; a term the glossary keeps in English goes as «δεν έχει ελληνική απόδοση· κράτησέ το όπως είναι»; the notes of the glossary do not go), otherwise it is the Greek term of the slides or the established one; a term with no established Greek stays as the slide writes it, and abbreviations stay as they are. The rows are a help and the slides are the material: at most 6 kB of rows go, and none when the lecture itself does not fit into the request. The module does not check the language of what comes back and does not translate: an English point is kept as it came.

A point is asked to be one thing he either said or did not (about 15 words; a few items of one list may share a point), because he ticks the points himself; a question whose full answer does not fit into 7 such points is asked to be narrowed. No question may lean on «το σχήμα», «τον πίνακα» or «τη διαφάνεια»: he answers without the slides. «outside» is asked in the singular, as the app speaks to him, not in the examiner's plural. A follow-up on his answer is asked to be ONE question that does not carry the words of the point it asks about.

### Slides that could not be read, and remarks

`ctx.slides()` says which slides are `unreadable` (INTERFACE.md 4.2: the digest records that they could not be read) and gives every remark of whoever read a slide as `remark`. This module leaves an unreadable slide out of the exam: it is not sent, so no point or follow-up can cite it (one that does is kept apart as not checked), and the exam says in one line how many were left out («Δ02: 1 διαφάνεια δεν διαβάστηκε καλά και έμεινε έξω.»). A remark goes to Claude as «Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): …» and forbids nothing; on the checklist a fold «Η σ. N έχει σημείωση ανάγνωσης» opens to the remark itself. Under interface version 1 the module already treated the digest's `problems` line this way, because in his real digests it is mostly a caveat («Δεν αναγράφεται πηγή.»); version 2 made that the rule for every module and added the flag for the slides that truly were not read.

## The first check with a real model (2026-12-28)

Until then every scenario answered with replies written by hand. Four real replies (a model that saw only the text of each request) were fed through the module; they are kept raw in `oral-09-real-questions.js` and `oral-10-real-followups.js`.

| request | what the module did | how it reads against the slides |
|---|---|---|
| the questions on Δ01 (55 slides, 3 questions) | kept all of it: 3 questions, 21 points, 6 follow-ups, one «outside» | every reference is a slide that was sent and holds the point; nothing rests on an unreadable slide or a film; what is not on the slides is only in «outside». But half of the points are the slide's English copied as it is, each question has the full 7 points and some hold five things, one follow-up asks about «το σχήμα», and «outside» says «εξετάζεστε» |
| first follow-up on a spoken answer | kept, asked | a good examiner's question on a word he used; σ. 20 holds the answer |
| second follow-up, after an answer with a mistake | kept, asked | does not correct or teach; σ. 21 holds the answer; but two questions in one sentence, and it names the answer of the point it asks about («φαύλου κύκλου») |
| follow-up after an answer that said everything | `null`: straight to the checklist | right |

No reply was refused and no check of the module had to change: the references were right and the module shows them as they are. What was wrong was wording, which the module cannot judge, and it came from the requests: «οι αγγλικοί … όροι … μένουν όπως τα γράφουν οι διαφάνειες» and «με τους όρους των διαφανειών» were read as "copy the slide". So the task text of both requests was rewritten ("Language" above) and the glossary rows were added.

**The rewritten requests have not been answered by a real model.** The two scenarios keep the SHA-256 of what the replies answered and of the task text as it is now; when a task text changes again, that check fails on purpose: get real replies to the new text or say once more that it is untested. Two things were seen and left as they are: the model did not come back to the student's mistake (the request does not ask it to, and the checklist he sees next has the point), and the fold «Οι σ. … έχουν σημείωση ανάγνωσης» appears under almost every checklist of Δ01, because 23 of its slides carry a remark.

## Microphone

The base way to answer aloud is the computer's own dictation typing into the answer box; it needs nothing from the app. The «Μικρόφωνο» button is an extra and appears only when the page has `window.SpeechRecognition` or `window.webkitSpeechRecognition`. If it is missing, throws on `start()`, or reports any error other than `no-speech` / `aborted`, the button goes away without a word for this run of the app. No scenario or feature depends on it. Before any press, a standing line beside the button says that the sound may be sent to the maker's service.

The module does not call `getUserMedia` and declares nothing itself. For the button to work in the installed app, all of these would have to hold; none is declared today as far as the files of this workspace show (`INTERFACE.md` section 10 lists no microphone or speech member, and `tools/app/index.html` only handles the capability for asking Claude):

1. **A microphone capability for the page.** The installed app would have to declare audio capture for its page, in the same place where it declares that the page may ask Claude, and he would have to grant it. The name of that capability is not written in any file of this workspace; the integrator has to look it up in the platform's list of capabilities. If the page is shown inside a frame, the frame also needs `allow="microphone"` (Permissions Policy).
2. **The operating system's permission.** On macOS the app that shows the page needs the microphone entitlement and usage text (`NSMicrophoneUsageDescription`) and his consent in Ρυθμίσεις συστήματος > Απόρρητο και ασφάλεια > Μικρόφωνο; on Windows, microphone access for desktop apps in Ρυθμίσεις > Απόρρητο και ασφάλεια > Μικρόφωνο.
3. **A speech engine behind the API, and the network to reach it.** In Chromium-based shells `webkitSpeechRecognition` exists as a name but sends the audio to the browser maker's speech service; inside an embedded shell that has no key for that service, `start()` ends with a `network` or `service-not-allowed` error (the module then hides the button). So the app would have to allow that outgoing connection, and he must be told his voice leaves the computer (the standing line does this). In a WebKit shell on macOS the engine is the system's, which also needs the system's speech-recognition permission (`NSSpeechRecognitionUsageDescription`) and Greek among its languages.
4. **Greek.** The module asks for `el-GR`. Whether the engine has Greek is not something the page can ask in advance; an engine without it reports `language-not-supported` and the button goes away.

If the integrator does not declare the capability, nothing changes for him: the button either does not appear or disappears at the first press, and dictation or typing remain.

Dictation itself: on a Mac, Fn twice (Ρυθμίσεις συστήματος > Πληκτρολόγιο > Υπαγόρευση, with Greek added). On Windows, voice typing (Win + H) had no Greek when this was written (checked against Microsoft's support pages and Q&A, 2025); the line on the question screen says so instead of sending him to a key that does not write Greek. If Microsoft adds Greek, change that one sentence in `oral.js` (`#m-oral-how`).

## Για τον οδηγό του φοιτητή

**Προφορικά.** Εδώ κάνεις πρόβα για προφορική εξέταση πάνω στις δικές σου διαλέξεις. Διαλέγεις διαλέξεις και πόσες ερωτήσεις θέλεις, και ο «εξεταστής» σε ρωτά μία ερώτηση τη φορά, όπως στα προφορικά της σχολής («Πείτε μου για…»). Απαντάς δυνατά, με δικά σου λόγια: αν θέλεις να γράφεται ό,τι λες, κάνε κλικ στο πλαίσιο της απάντησης και άνοιξε την υπαγόρευση του υπολογιστή: σε Mac πάτα δύο φορές το Fn (αν δεν ανοίγει, ενεργοποίησέ την στις Ρυθμίσεις συστήματος > Πληκτρολόγιο > Υπαγόρευση, με γλώσσα τα Ελληνικά)· σε Windows η υπαγόρευση (Win + H) δεν έχει προς το παρόν ελληνικά, οπότε εκεί πληκτρολογείς την απάντηση ή τη λες μόνο προφορικά. Αν απαντήσεις μόνο προφορικά, άφησε το πλαίσιο κενό. Ό,τι έχεις γράψει δεν χάνεται αν αφήσεις την ερώτηση για μετά: το βρίσκεις στο πλαίσιο όταν συνεχίσεις. Μετά την απάντησή σου ο εξεταστής κάνει το πολύ δύο συμπληρωματικές ερωτήσεις, και ύστερα βλέπεις τι περιλαμβάνει μια πλήρης απάντηση, σημείο προς σημείο, με τη διαφάνεια όπου γράφεται το καθένα· τσεκάρεις όσα είπες. Δεν μπαίνει βαθμός: μένει μόνο τι είπες και τι έλειψε, και όσα έλειψαν μπορείς να τα κρατήσεις στο «Με δυσκόλεψε». Αν έχεις σημειώσει διαφάνειες SOS, οι ερωτήσεις βγαίνουν πρώτα από αυτές και το γράφουν («SOS · το σημείωσες εσύ»)· από διαφάνεια που δεν διαβάστηκε καλά δεν ρωτιέσαι, και σου λέει πόσες έμειναν έξω. Αν θέλεις, βάζεις χρόνο ανά απάντηση· το ρολόι μόνο μετράει, δεν σε διακόπτει, και σταματά όσο περιμένεις τον εξεταστή. Πριν από κάθε βήμα που ρωτά το Claude βλέπεις πόσα αιτήματα θα γίνουν, και μπορείς να το σταματήσεις με το «Διακοπή». Οι εξετάσεις σου αποθηκεύονται: συνεχίζεις μία που άφησες στη μέση ή ξανακάνεις τις ίδιες ερωτήσεις χωρίς νέο αίτημα για τις ερωτήσεις (οι συμπληρωματικές πάνω στην απάντησή σου κάνουν 1 αίτημα η καθεμία, εκτός αν διαλέξεις «Έτοιμες από πριν»). Κρατιούνται 40 εξετάσεις· όσες είναι στη μέση δεν σβήνονται ποτέ μόνες τους. Με την «Εξαγωγή» τυπώνεις το «Φύλλο εξεταστή», δηλαδή τις ερωτήσεις με τα σημεία και τις διαφάνειές τους, για να σε εξετάσει ένας φίλος. Ό,τι δεν προέρχεται από τις διαφάνειές σου εμφανίζεται χωριστά, κάτω από το «Εκτός του υλικού σου:».
