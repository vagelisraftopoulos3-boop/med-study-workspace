# quiz: «Κουίζ»

Practice quizzes made only from his own lectures (what each lecture's `digest.md` says its slides write, and the lines of `notes.md` that link a slide), taken inside the app and kept with his answers. Module file: `tools/app/modules/quiz.js`. Places: `home`, `course`, `lecture`.

Requests to Claude happen in two places only, each after a press and with the count shown first:

- **«Φτιάξε το κουίζ»**: one request per 10 questions of a lecture (10 questions on one lecture are 1 request, 20 are 2, 40 are 4; questions over several lectures are shared by slide count, at least one request for each lecture that gets a question). Text only, no pictures.
- **«Έλεγξε την απάντησή μου»**: 1 request for one open answer, with the slides of that question only.

Everything else (a quiz from ready questions, «Ξαναρώτα με όσα έκανα λάθος», looking a quiz over, overruling a verdict, removing a question, «Κράτα», «Εξαγωγή») makes no request.

### How long «Φτιάξε το κουίζ» takes, and what was done about it

The time is almost all waiting for Claude to write, so the step is built to wait as little as it can:

- **The requests of one press wait together**, up to 3 at a time (`TOGETHER`), inside the one job whose bound the line showed. The fourth is sent when one comes back. «Διακοπή» ends all that wait. Before the press the screen says «Τα αιτήματα στέλνονται έως 3 μαζί…».
- **No request repeats the material of another.** A lecture that needs k requests is cut into k runs of its usable slides; each request carries only its own run (and only the note lines that link those slides), and may name only those slides. So twenty questions on one lecture are two half-size requests at once, where they were three full-size requests one after the other.
- **The line shows the questions as they arrive** («Το Claude γράφει τις ερωτήσεις: 7 από 20 ως τώρα…»), counted in the text while it streams.
- What each request gave is checked and saved when it arrives, one save at a time. When a request fails, the ones already sent are waited for and kept, no new one is sent, nothing is asked again, and the screen says how many questions stayed among the ready ones.
- «Ξεκίνα με έτοιμες ερωτήσεις» needs no request and no waiting; the form says so.

Not measured here: how long a real request of 10 questions takes, and whether three at once ever meet the plan's «Πολλά αιτήματα μαζί» limit (then that request fails with its line and the others are kept). `BATCH` (10) and `TOGETHER` (3) are the two constants to tune after a real run.

## The data files

All in `my/courses/<course>/practice/quiz/`, two-space JSON, none existing until it is needed:

| file | what it holds | format |
|---|---|---|
| `questions.json` | the questions this module generated and still offers | shared `study-questions/1` (INTERFACE.md 7.1) |
| `results.json` | one session per finished quiz | shared `study-results/1` (INTERFACE.md 7.2) |
| `quizzes.json` | the quizzes he has not finished, and the 40 he finished last, with his answers | `quiz-quizzes/1` (below) |
| `quizzes-older.json` | every finished quiz before those 40. No quiz is ever dropped | `quiz-quizzes/1`, the same entries |
| `removed.json` | the questions he removed as wrong, and why, the last 300 | `quiz-removed/1` (below) |

Every write is `read the file now -> change -> write` (`ctx.data.updateJson`, `ctx.shared.saveQuestions`, `ctx.shared.addSession`). A file that cannot be read, is not JSON, or does not carry its `format` with its list is never written: he sees the one line of the error and the file stays as it was. Entries this version does not understand are written back as they were read.

### `questions.json`

Only questions that passed the checks in code are written, always with `origin: { kind: "ai", by: "quiz" }`, `answerFrom: "slides"` and one entry in `refs` (a question belongs to one lecture).

```json
{
  "format": "study-questions/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "questions": [
    {
      "id": "q-20261227-02-002-1",
      "type": "mcq",
      "text": "Ποιο από τα παρακάτω ανήκει στην αντιμετώπιση της οξείας καρδιακής ανεπάρκειας;",
      "answer": 2,
      "answerFrom": "slides",
      "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2] }],
      "origin": { "kind": "ai", "by": "quiz" },
      "made": "2026-12-27",
      "choices": ["Ιβαμπραδίνη", "Δακτυλίτιδα", "Καθιστή θέση", "Αντιπηκτικά"],
      "explanation": "Η καθιστή θέση είναι το πρώτο μέτρο στην οξεία καρδιακή ανεπάρκεια (σ. 2)."
    },
    {
      "id": "q-20261227-02-010-1",
      "type": "open",
      "text": "Τι περιλαμβάνει η φροντίδα στο σπίτι (self management);",
      "answer": "Έλεγχο της φαρμακευτικής αγωγής, έλεγχο συμπτωμάτων και σημείων, δίαιτα πτωχή σε αλάτι, άσκηση, διακοπή καπνίσματος και έλεγχο αλκοόλ (σ. 10).",
      "answerFrom": "slides",
      "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [10] }],
      "origin": { "kind": "ai", "by": "quiz" },
      "made": "2026-12-27",
      "outside": "Το ημερολόγιο βάρους βοηθά στην παρακολούθηση."
    }
  ]
}
```

- `id`: `q-<YYYYMMDD>-<lecture number>-<first slide, three digits>-<k>`; never reused, also not after a removal.
- `type`: `mcq` or `open` (this module makes no `short` or `truefalse`; it can take them from the past papers module).
- `choices` (mcq): 3 to 6 texts (4 are asked for), stored in an order fixed by the question's text, not in the order Claude gave them. `answer` is the index in the stored order.
- `explanation` (mcq): Claude's reason, kept here only when it names slides of this lecture that can be used. A reason that names no slide, or a slide that is not there, goes to `outside`.
- `answer` (open): the model answer, with a plain reference `(σ. n)` after its claims. Without at least one valid reference the question is not saved at all. A real model numbers its points inside one line («1) … (σ. 8). 2) … (σ. 9).»); they are saved one point a line (`1. …\n2. …`), so that the answer is drawn as a list (below, «The first real answers»).
- `outside`: whatever Claude wrote after «Εκτός του υλικού σου:». Shown only under that label.

What is dropped, and counted for him («2 ερωτήσεις του Claude δεν πέρασαν τον έλεγχο»):

- an entry that is not an object; a type other than `mcq`/`open`; an empty question or one over 800 characters;
- no `slides`, or a slide that was not in that request. The slides of a request are never: outside the lecture's page range, a slide that is `unreadable` (INTERFACE.md 4.2), a slide he marked «Εκτός ύλης», a slide with nothing to ask about (kind `title`, or one line of text and no figure), a slide that did not fit;
- an mcq with fewer than 3 or more than 6 choices, an empty choice, two choices that are the same text, an `answer` that is not one index inside the list (so: exactly one key), a choice such as «Όλα τα παραπάνω», «Κανένα από τα παραπάνω», «Α και Β» (the choices are stored in another order, and such a choice makes two of them right);
- an open question whose answer has no valid slide reference;
- **an answer that is not written with the words of the slides it names** (below);
- a question whose text (ignoring case, accents and punctuation) already exists in `questions.json`, in this run, or in `removed.json`, or that is a reworded repeat of one of the same kind in the same lecture (four in five of its words are shared).

**The words check.** A slide number alone does not make an answer "from his slides". For an open question the model answer, for a multiple choice the right choice with its reason, is compared with what the named slides write (`text` and `figure` of the digest): the words that carry meaning are cut to their start, and at least half of the answer's words must be there (`BACKED`). Where a slide's own text is mostly not Greek, the note lines that link that slide count as its Greek wording; for a slide written in Greek they do not. Greek words are not judged when there is no Greek wording to compare with; a Latin or English term is always judged, because such terms stay as the slides write them. Fewer than three words to judge count as backed. What this catches: general knowledge with a slide number put after it (the expansion of CRT, a mechanism of action no slide writes), and the content of one slide asked under the number of another. What it cannot catch: a wrong claim made of the slide's own words, and two choices that are both true. The slide stays one press away for that reason, and «Αυτή η ερώτηση είναι λάθος» removes what he finds. How the threshold was chosen: the six model answers of the questionnaire the chat skill wrote for lecture 01 of the trial folder (real answers of Claude, with slide references, two of them on slides in English) have between 0.90 and 1.00 of their words on the slides they name; an expansion of CRT and a mechanism of ivabradine, each with a slide number after it, have next to none. Half leaves room on both sides. On 2026-12-28 it was run against the first answers a real model wrote for this module's own prompt (below, «The first real answers»): all 20 questions passed. Measured with a copy of the check outside the module, at least 18 of them have 0.86 or more of their words on their slides and the lowest has 0.69. `BACKED` stays at one half.

### What is sent to Claude as his material

- **The digest**, one entry per slide of the request: the slide's `text`, and its `figure` (for a film only the slide's own caption).
- **Of the notes, only the lines that link a slide of that request** (`[σ. 14](slides/p014.png)`, sent as `(σ. 14)`), with the headings above them and the head of their table. The workspace's rule is that what comes from the slides carries a link; so a line without one is not sent: the «↳ Επεξήγηση:» lines (the AI's additions) with any line that continues them, «Εκτός του υλικού σου:» paragraphs, «Με μια ματιά» summaries without links, diagrams and their «Πηγή διαγράμματος:» line, his own «Δική μου σημείωση», and the whole «Ερωτήσεις αυτοελέγχου» section. A line that links a slide which cannot be used (read badly, marked «Εκτός ύλης») is left out even when it also links a good one. A heading with no line left under it is not sent.
- The request says that the note lines only help with the Greek wording and add no material, and forbids the expansion of an abbreviation, a mechanism or a grouping the slide does not write.
- The request asks for questions that stand on their own, as in an exam: he does not see the slide while he answers, so a question does not say «σύμφωνα με τη διαφάνεια…», «στον πίνακα…», nor a slide's title or number; the slide is named only in `slides` and in the parentheses of the answer. The one exception is a film, where the question says that it asks for what the caption writes («Σύμφωνα με τη λεζάντα…»). Added on 2026-12-28 after the first real answers, and **not yet seen with a real model**.
- The questions that exist already for the lecture (so that they are not written again), never one on a slide he marked «Εκτός ύλης».
- When a lecture's run of slides does not fit the size of one request, the slides that fit are sent, only those may be named, and he is told how many were left out («Διάλεξη 01: 9 διαφάνειες δεν χώρεσαν στα αιτήματα και έμειναν έξω.»); the same for notes that did not fit whole.

### `results.json`

Appended with `ctx.shared.addSession` when a quiz ends («Τέλος» or «Τέλος εδώ»). Only questions with an outcome are in it. One quiz has one session: the session's `note` is the quiz id, and an ending looks for a session with that note before it adds one (an ending that was cut after the session was written and before the quiz was closed does not write a second). A quiz ended with nothing of his in it writes no session and is not kept. A quiz ended with answers he has not judged yet is kept and has no session until he judges one of them while looking it over; then the session is made, or the item is added to it.

```json
{
  "format": "study-results/1",
  "module": "quiz",
  "course": "kardiologia",
  "sessions": [
    {
      "id": "s-2026-12-27-10-00-1",
      "module": "quiz",
      "when": "2026-12-27T10:00",
      "lecture": "02-therapeia-kardiakis-aneparkeias",
      "kind": "new",
      "note": "z-2026-12-27-10-00-1",
      "items": [
        { "ref": "q-20261227-02-002-1", "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2], "outcome": "right", "judged": "key" },
        { "ref": "q-20261227-02-010-1", "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [10], "outcome": "partly", "judged": "ai" },
        { "ref": "p-2025-06-3", "lecture": null, "slides": [], "outcome": "wrong", "judged": "self" }
      ]
    }
  ]
}
```

- session `lecture`: the lecture when the whole quiz is on one, otherwise `null`. `kind`: `new` (questions just generated), `ready` (from saved questions), `mistakes` («Ξαναρώτα με όσα έκανα λάθος»).
- item `ref`: the question id (a past-paper question keeps the id of the papers module). `judged`: `key` for multiple choice and true/false, `ai` while Claude's verdict on an open answer stands, `self` once he judged or overruled; «Πέρασέ το» is `skipped` / `self`.
- Later corrections are made in place, in the session that is already there: when he judges or overrules while looking a finished quiz over (the item becomes his outcome with `judged: "self"`; an item he had not judged at the ending is added), and when he removes a question as wrong (its item leaves the session; a session left with no item is removed).

### `quizzes.json` and `quizzes-older.json` (`quiz-quizzes/1`)

The module's own record: each quiz with a copy of its questions as they were asked, and what he answered. This is what the results screen, «Συνέχισε», the look-over and «Ξαναρώτα με όσα έκανα λάθος» read.

**Every quiz is kept.** `quizzes.json` is rewritten at every answer, so it holds only what is live: the quizzes he has not finished (never moved, however old) and the 40 he finished last. When a quiz ends and there are more than 40 finished, the ones finished longest ago move to `quizzes-older.json`: written there first, taken out of `quizzes.json` second, so a quiz may be in both for a moment and is never in neither (a quiz found in both is read from `quizzes.json`). Nothing is ever cut off either list. Both files are read when the course's screen opens; «Πώς πήγες», the mistakes and «Τα κουίζ σου» use both (the list shows the ten finished last and «Δείξε και τα παλαιότερα (n)» the rest); a quiz of the older file opens like any other and what he does in it is saved in that file. If `quizzes-older.json` cannot be read, the screen says so, shows the rest, and moves nothing into it until it reads again. The home screen and the card's line read `quizzes.json` only.

The order of the entries in the files is the order quizzes were **started** in. Everything on screen goes by `finished`: «Την τελευταία φορά», his last answer to each question (so the mistakes), which ready questions were asked longest ago, and the list.

An entry this version cannot draw (an item with no `refs` list, a reference with no `slides`, a multiple choice whose `answer` is not a number) is not shown; the screen says how many were left out, and they are written back as they were read.

```json
{
  "format": "quiz-quizzes/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "quizzes": [
    {
      "id": "z-2026-12-27-10-00-1",
      "made": "2026-12-27T10:00",
      "kind": "new",
      "lectures": ["02-therapeia-kardiakis-aneparkeias"],
      "state": "done",
      "finished": "2026-12-27T10:25",
      "session": "s-2026-12-27-10-25-1",
      "items": [
        {
          "q": "q-20261227-02-002-1", "from": "quiz", "type": "mcq",
          "text": "Ποιο από τα παρακάτω ανήκει στην αντιμετώπιση της οξείας καρδιακής ανεπάρκειας;",
          "choices": ["Ιβαμπραδίνη", "Δακτυλίτιδα", "Καθιστή θέση", "Αντιπηκτικά"], "answer": 2, "answerFrom": "slides",
          "explanation": "Η καθιστή θέση είναι το πρώτο μέτρο στην οξεία καρδιακή ανεπάρκεια (σ. 2).",
          "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2] }],
          "given": 0, "outcome": "wrong", "judged": "key", "ai": null, "kept": "2026-12-27"
        },
        {
          "q": "q-20261227-02-002-2", "from": "quiz", "type": "open",
          "text": "Ποια μέτρα περιλαμβάνει η αντιμετώπιση της οξείας καρδιακής ανεπάρκειας;",
          "answer": "Καθιστή θέση, οξυγόνο, διουρητικά, οπιοειδή, νιτρώδη (αγγειοδιασταλτικά) και ινότροπα (σ. 2).", "answerFrom": "slides",
          "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2] }],
          "given": "Καθιστή θέση, οξυγόνο και διουρητικά.", "outcome": "right", "judged": "self",
          "ai": { "verdict": "partly", "missing": "Έλειπαν τα οπιοειδή, τα νιτρώδη και τα ινότροπα (σ. 2).", "outside": "" }
        }
      ]
    }
  ]
}
```

| field | meaning |
|---|---|
| `id` | `z-<made, with hyphens>-<k>` |
| `made`, `finished` | `YYYY-MM-DDTHH:MM`, his local time; `finished` is `null` while `state` is `open` |
| `kind` | `new`, `ready` or `mistakes` (as the session's `kind`) |
| `lectures` | the lecture slugs its questions come from (empty when none is known) |
| `state` | `open` (he can continue it) or `done` |
| `session` | the id of its session in `results.json`, or `null` |
| item `q`, `from` | the question's id and whose `questions.json` it is in: `quiz` or `papers` |
| item `type` | `mcq` or `open`. A `truefalse` question is copied as an mcq with the choices «Σωστό», «Λάθος»; a `short` one as `open` |
| item `text`, `choices`, `answer`, `answerFrom`, `explanation`, `outside`, `refs`, `image` | a copy of the question as it was asked, so that a quiz can be looked over after the question changed or was removed. `paper` (text) names the paper and number of a past-paper question |
| item `given` | what he answered: the index he chose (mcq), his text (open), or `null`. His text is saved when he checks it, when he looks at the answer, and also when he passes the question or ends the quiz with text in the box that he had not sent |
| item `outcome` | `right`, `partly`, `wrong`, `skipped`, or `null`. `null` with a `given` text or `revealed` is an answer he has not judged yet («χωρίς δική σου κρίση ακόμη»): the quiz is kept, and he can judge it when he looks the quiz over. `null` with neither was not answered |
| item `judged` | `key`, `ai`, `self`, or `null` |
| item `ai` | Claude's verdict on an open answer, kept also after he overrules it: `{ verdict: right|partly|wrong, missing, outside, model?, loose? }`. `missing` holds what was missing and what was wrong, and is shown under «Τι έλειπε ή ήταν λάθος, κατά το Claude:»; in it and in `model`, a reference written as «(σ. 43, σ. 44)» is saved as `(σ. 43, 44)` and numbered points are saved one a line. `model` is the answer Claude built from the slides, asked for whenever the question has no stored answer of the slides (none at all, the paper's key, his own, Claude's). `loose: true`: that text did not pass the words check, and is shown under «Εκτός του υλικού σου:» |
| item `revealed` | `true` when he looked at the answer without a check |
| item `removed`, `why` | he removed this question as wrong, with his reason; it no longer counts |
| item `kept` | the day he sent it to «Τι κρατάω» |

### `removed.json` (`quiz-removed/1`)

```json
{
  "format": "quiz-removed/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "removed": [
    { "id": "q-20261220-02-010-1", "from": "quiz", "type": "open", "text": "Τι περιλαμβάνει η φροντίδα στο σπίτι;",
      "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [10], "why": "Η διαφάνεια δεν γράφει «έλεγχο αγωγής».", "when": "2026-12-27" }
  ]
}
```

«Αυτή η ερώτηση είναι λάθος» asks for a reason (it will not remove without one), then: adds the entry here; takes the question out of `questions.json` when it is this module's own (`from: "quiz"`); takes its item out of every session of `results.json` that holds it; marks it `removed` in every quiz of `quizzes.json`. A question of the past papers module (`from: "papers"`) is never changed in that module's file: the entry here is what keeps it out of his quizzes. A removed question is not asked again, and a newly generated question with the same text is dropped.

## The first real answers (2026-12-28)

Four requests of this module were answered by a real model that saw only the request (the whole trial lecture, 59 slides, with its notes): 10 multiple choice, 10 open, and two verdicts on open answers (one answer that said everything in other words, one with a mistake and gaps). The answers are kept byte for byte as fixtures of the test host: `quiz-16-real-questions.js` and `quiz-17-real-verdicts.js`; `quiz-18-real-forms.js` holds the edges of what was changed.

What came, and what the module made of it:

- **All 20 questions passed the checks** (also when the lecture has no notes), every one on slides that exist and with an answer those slides write; nothing landed under «Εκτός του υλικού σου:». The question on the X-ray slide asked only what the caption writes. Both verdicts were the expected ones («Σωστό», «Μερικώς σωστό»), and what the second one listed as wrong and as missing was right, point for point.
- **Numbered points in one line.** Nine of the ten model answers came as «1) … (σ. 8). 2) … (σ. 9).». Drawn as Markdown, that was a list of one item with «2) …» running on inside it. Now the points of a text of Claude (a model answer, `ai.model`, `ai.missing`) are saved one a line and drawn as a list. A number is the next point only when it is the next number, in the same style («1)» or «1.») and outside a parenthesis.
- **«(σ. 43, σ. 44)».** The verdict cited two slides at once in this form. The app reads «(σ. 43, 44)», so the reference stayed plain text; and a text that cited only so did not count as citing a slide (an open question would have been dropped, the reason of a multiple choice or a verdict shown under «Εκτός του υλικού σου:»). Now «(σ. 43, σ. 44)», «(σ. 43 και σ. 44)», «(σσ. 43–44)» are brought to the form the app reads before anything is checked. Only the form is forgiven: a slide the request did not carry is refused as before, and a parenthesis that holds anything but slide numbers is not a reference.
- **The label of the verdict's line** said «Τι έλειπε», and the real line began with what was wrong («Στην οξεία έγραψες β-αποκλειστές…»), as the request asks. The label is now «Τι έλειπε ή ήταν λάθος, κατά το Claude:».
- **How the questions read.** Nine of the ten multiple-choice questions and five of the ten open ones name their slide inside the question («Σύμφωνα με τη διαφάνεια «ΕΠΙΔΗΜΙΟΛΟΓΙΑ», πόσοι άνδρες…», «Στον «Table 7», σε ποια κατηγορία…»). No exam asks so, he does not know his tables by number, and it gives away the slide that the screen keeps folded until he answers. The request did not say otherwise; it does now (above, «What is sent to Claude as his material»). No check in code was added for it: it would have dropped most of a batch that is otherwise good.

Not changed, and worth knowing:

- **English terms inside Greek sentences.** On slides written in English the model keeps the slide's words, as the request tells it to: «τι δείχνει η chest radiograph;», «Από pulmonary congestion», choices such as «Hypertension και Aortic Stenosis», although his notes give the Greek terms. Keeping the slide's words is what lets the words check compare an answer with its slide. Asking for the Greek term of his notes with the slide's term in parentheses would read better; it needs a real answer to show that the check still passes good questions.
- **The margin of the words check without notes.** For a lecture that has no notes yet, the Greek model answer on an English figure caption (σ. 17) has 0.52 of its words on the slide: it passes, by little. With the notes it has 0.92.
- **Slides with nothing to learn** (the licence and attribution slides at the end of the trial lecture) are among the slides Claude may name. The real model asked nothing from them.
- Not seen with a real model: the request for questions as it is now; a request with slides he marked; a lecture cut into several requests; a quiz of both kinds in one request; a verdict on a question that has no answer of the slides (`ai.model`); an answer cut at the length limit.

## What it reads from other modules

- `practice/marks/marks.json` (`ctx.shared.marks`).
  - A slide marked `skip` («Εκτός ύλης») is never asked from. It is left out of the material sent to Claude (its digest entry; every line of the notes that links it, also when the line links other slides too; a heading left with no line; the existing questions on it), it is not a slide a new question may name, and an answer that carries its content under the number of another slide fails the words check. Its saved questions are not offered in any quiz, and in a quiz that was already in progress when he marked it, its question is not asked («Σημείωσες τη διαφάνεια αυτής της ερώτησης «Εκτός ύλης»…») and does not count.
  - Slides marked `sos` are preferred, in a quiz that is made now as among the ready questions. When the questions are chosen: in the prompt they are named only as «Ο φοιτητής έχει σημειώσει αυτές τις διαφάνειες: … Γράψε πρώτα ερωτήσεις από αυτές…» (never the word SOS); when Claude writes more questions than were asked for, the ones on a marked slide are the ones kept; when a lecture does not fit into one request, the marked slides are the ones that go; when there are fewer questions than lectures, a lecture with a marked slide is chosen first. In the quiz: the questions on an SOS slide come first (multiple choice, then open), then the rest; among the ready questions, never asked first, then asked longest ago. The form says so before the press («Οι διαφάνειες που σημείωσες SOS προτιμώνται στις νέες ερωτήσεις, και οι ερωτήσεις τους μπαίνουν πρώτες στο κουίζ.»). Their questions carry the label «SOS · το σημείωσες εσύ».
  - Notes of `said` marks are never sent. Nothing is said to Claude about what is examined.
  - If the file is there but cannot be read, nothing that asks a question opens: «Φτιάξε το κουίζ», «Ξεκίνα με έτοιμες ερωτήσεις», both «Ξαναρώτα…» buttons (also inside a finished quiz), «Συνέχισε», and a link straight to a quiz in progress. Each says why. Finished quizzes can still be looked over, and his answers stay as they were.
- `practice/papers/questions.json` (`ctx.shared.questions(course, 'papers')`), read-only, offered with the tick «Και ερωτήσεις από τα παλιά θέματα». Opening the module with `args: { from: 'papers' }` ticks it; with `args: { from: 'papers', only: [ids…] }` the quiz is exactly those questions (next point).
  - **A link that names its questions**: `args: { only: [question ids], from?: 'papers', at?: text }`. The quiz starts when the view opens, with exactly those questions in the order given (not sorted again), kind `ready`, with no request, and says so («Κουίζ με ακριβώς τις N ερωτήσεις από τα παλιά θέματα που διάλεξες. Δεν έγινε κανένα αίτημα.»). Without `from` the ids are of this module's own `questions.json`. Left out, and said in the same line: an id that is not in its file any more, a question he removed as wrong, a question on a slide he marked «Εκτός ύλης»; at most 40. The link was one press of his: the quiz records it (`link` in `quizzes.json`: `at` and a hash of the ids), so drawing the view again with the same link continues that quiz while it waits and starts nothing once it is finished, also after the app was closed; a later press (another `at`) starts the same questions again. With unread marks nothing starts.
  - A multiple choice with `answerFrom: "ai"`: the key is said to be Claude's under «Εκτός του υλικού σου:»; with `"paper"`: «Το κλειδί είναι του ίδιου του θέματος.». Its `explanation` is shown as his material only when it names slides the lecture has, otherwise under «Εκτός του υλικού σου:».
  - An open answer is shown by whose it is: `"slides"` with valid references «Απάντηση από τις διαφάνειές σου:», `"paper"` «Απάντηση από το κλειδί του θέματος:», `"own"` «Η απάντηση που είχες γράψει εσύ:», `"ai"` (or a `"slides"` answer with no valid reference) under «Εκτός του υλικού σου:».
  - **The check of an open answer measures him against his slides only.** An answer that is not the slides' goes to Claude under its own name («Απάντηση από το κλειδί του θέματος (ΔΕΝ είναι από τις διαφάνειες)» and so on) with the line that it only shows what the question asks; then Claude is also asked for the answer the slides give (`ai.model`), which is shown beside it as «Απάντηση από τις διαφάνειές σου, όπως τη συνέθεσε το Claude:» when it names slides of the lecture and passes the words check, and under «Εκτός του υλικού σου:» otherwise. References inside a stored answer add slides to the request only when the answer is the slides' own and they are slides of this lecture.
  - The sentence after Claude's verdict names what is below it: the slides' answer and the slide; an answer that is not from his slides, and the slide; or no model answer, and the slide.
  - «Κράτα» writes the same distinction on his page: «Σωστή απάντηση κατά το κλειδί του θέματος: …», «Διαφάνεια της ερώτησης (σ. n)» when the text itself names no slide, and whatever is not from his slides after «Εκτός του υλικού σου:».
  - An open question with no `refs` cannot be checked by Claude and says so.
- `practice/papers/papers.json` (`ctx.data.readJson(course, 'papers.json', { from: 'papers' })`), read-only and only when there are past-paper questions: the name he gave each paper (`papers[].id`, `papers[].title`). A past-paper question is labelled «από παλιό θέμα (Ιούνιος 2025, θέμα 3)» with that name; when the file is missing, unreadable or has no title for the paper, the label falls back to the paper's folder name (`origin.paper`). The label is stored in the quiz item (`paper`) when the quiz is made.
- `course.md` through `ctx.courseFacts`: the line «Εξέταση» sets the starting mix of ten questions: only multiple choice words (πολλαπλής, multiple, mcq, τεστ) give 10 + 0; only essay or oral words (ανάπτυξης, σύντομης, προφορικά, δοκίμιο) give 3 + 7; both or neither give 5 + 5.

Deep links: `ctx.go({ module: 'quiz', kind: 'course', course, args: { quiz: '<quiz id>' } })` opens that quiz (to continue it, or to look it over). `kind: 'lecture'` opens the course's screen with that lecture chosen.

## Small state on the computer (`ctx.local`)

`scope-<course>` (the lectures last ticked) and `draft` (`{ quiz, idx, text }`: the open answer being typed, cleared when it is checked or shown).

## Limits and choices worth knowing

- A quiz has at most 40 questions; an open answer at most 6000 characters.
- A slide that is `unreadable` (INTERFACE.md 4.2: the digest records that it could not be read) is not used for new questions, and he is told in one line how many were left out of each lecture («Διάλεξη 02: 1 διαφάνεια δεν διαβάστηκε καλά και έμεινε έξω.»). A slide whose digest entry carries only a remark is used: the remark goes under the slide as «Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): …», with a rule that nothing is asked about it, and it is not part of the words an answer is checked against. In the trial lecture this is 4 slides left out of 59; under version 1 of the interface it was 27.
- Every control that saves goes through one guard (`press`): one save at a time, a second press in the same instant is ignored. Saves of questions that arrive from requests running together are chained.
- Before he answers, the slide of a question is folded away («Από ποια διαφάνεια είναι;»); after the answer it is shown: as a reference for multiple choice, as the picture itself for an open answer (or, when the picture is missing, what the digest says the slide writes).
- A text of Claude that names no slide of the lecture, or a slide the lecture does not have, is never shown as his material: it goes under «Εκτός του υλικού σου:».

## Για τον οδηγό του φοιτητή

**Κουίζ.** Από την αρχική οθόνη ή μέσα από ένα μάθημα ανοίγεις το «Κουίζ», διαλέγεις από ποιες διαλέξεις θέλεις ερωτήσεις (μία, μερικές ή όλο το μάθημα) και πόσες πολλαπλής επιλογής και πόσες ανάπτυξης. Η αναλογία ξεκινά από το πώς εξετάζεται το μάθημα και την αλλάζεις όπως θέλεις. Πριν πατήσεις «Φτιάξε το κουίζ» βλέπεις πόσα αιτήματα θα γίνουν στο Claude από τη συνδρομή σου (ένα για κάθε δέκα ερωτήσεις μιας διάλεξης). Όταν είναι περισσότερα από ένα στέλνονται έως τρία μαζί, για να μην περιμένεις το ένα μετά το άλλο· όσο γράφονται οι ερωτήσεις βλέπεις πόσες έχουν γραφτεί ως τώρα και υπάρχει «Διακοπή», που τα σταματά όλα. Αν θέλεις να ξεκινήσεις αμέσως, το «Ξεκίνα με έτοιμες ερωτήσεις» δεν κάνει κανένα αίτημα. Οι ερωτήσεις βγαίνουν μόνο από όσα γράφουν οι διαφάνειές σου (από τις σημειώσεις σου στέλνονται μόνο οι γραμμές που παραπέμπουν σε διαφάνεια, όχι οι «↳ Επεξήγηση») και καθεμία έχει τη διαφάνειά της· όσες δεν περνούν τον έλεγχο της εφαρμογής πετιούνται και σου λέει πόσες ήταν. Ο έλεγχος δεν πιάνει τα πάντα: αν μια ερώτηση σού φαίνεται λάθος, άνοιξε τη διαφάνεια και κρίνε εσύ. Στις πολλαπλής επιλογής μαθαίνεις αμέσως αν απάντησες σωστά, ποια είναι η σωστή και γιατί, με τη διαφάνεια ένα πάτημα μακριά. Στις ανάπτυξης γράφεις την απάντησή σου και, αν θέλεις, το Claude τη συγκρίνει με τις διαφάνειές σου (1 αίτημα) και σου λέει «σωστό», «μερικώς» ή «λάθος» και τι έλειπε· από κάτω βλέπεις την απάντηση των διαφανειών και την ίδια τη διαφάνεια, και η δική σου κρίση είναι αυτή που μετράει. Αν μια ερώτηση είναι λάθος, πατάς «Αυτή η ερώτηση είναι λάθος», γράφεις γιατί, και δεν θα ξαναρωτηθεί. Κάθε κουίζ κρατιέται με τις απαντήσεις σου, όσα κι αν κάνεις, μαζί με ό,τι έγραψες και δεν πρόλαβες να κρίνεις (το κρίνεις όποτε θέλεις, ανοίγοντας το κουίζ από «Τα κουίζ σου»): βλέπεις πώς πήγες την τελευταία φορά σε κάθε διάλεξη και τι έχασες, το «Ξαναρώτα με όσα έκανα λάθος» φτιάχνει νέο κουίζ μόνο από τα λάθη σου χωρίς κανένα αίτημα, και ένα λάθος το στέλνεις στο «Τι κρατάω», στο «Με δυσκόλεψε». Αν έχεις σημειώσει διαφάνειες «Εκτός ύλης», δεν ρωτιέσαι από αυτές, ούτε σε κουίζ που είχες ήδη αρχίσει· όσες έχεις σημειώσει SOS προτιμώνται όταν γράφονται νέες ερωτήσεις και έρχονται πρώτες στο κουίζ. Από διαφάνεια που δεν διαβάστηκε καλά όταν μπήκε η διάλεξη δεν βγαίνουν ερωτήσεις, και σου λέει πόσες έμειναν έξω. Από τα «Παλιά θέματα» ξεκινάς κουίζ με ακριβώς τις ερωτήσεις που γράφει το κουμπί εκεί, χωρίς αίτημα. Αν τα σημάδια σου δεν μπορούν να διαβαστούν, κανένα κουίζ δεν ξεκινά μέχρι να διαβαστούν.
