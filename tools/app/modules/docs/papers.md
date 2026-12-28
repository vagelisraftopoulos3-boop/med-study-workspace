# papers: «Παλιά θέματα»

Past exam papers of a course. He adds a PDF, photographs of the pages, or pasted text; the questions are read off it; he corrects and confirms the list; each question is matched to slides of his lectures. Module file: `tools/app/modules/papers.js`. Places: `home`, `course`, `lecture`.

## Words on screen

One exam paper is «σετ θεμάτων» (the tab «Σετ θεμάτων», «Πρόσθεσε θέματα», «Αφαίρεση αυτού του σετ»); «θέμα» alone is never used for a whole paper, because for a student one «θέμα» is one question. The cards count «2 σετ θεμάτων · 12 ερωτήσεις».

## What asks Claude, and how much

| step | requests | what is sent |
|---|---|---|
| «Πρόσθεσε τα θέματα» | none | nothing |
| «Διάβασε τις ερωτήσεις» (PDF, photos) | one for every 3 pages **that can be sent** (fewer per request when `ctx.limits().images.maxCount` is smaller) | the page images, without the app's common rules (`rules: false`: it is a transcription) |
| «Διάβασε τις ερωτήσεις του κειμένου» / «Διάβασε το υπόλοιπο κείμενο» | one for each part of the text not read yet (1 unless the text is larger than `maxPromptBytes − 24 000`) | the pasted text between «ΑΡΧΗ ΘΕΜΑΤΟΣ» and «ΤΕΛΟΣ ΘΕΜΑΤΟΣ», `rules: false` |
| the tick «Ψάξε αμέσως και τις διαφάνειες…» under either | at most one more for each part of the slides, for the first 30 questions found; the closing line says how many were left unsearched | as the next row |
| «Βρες τις διαφάνειες για N ερωτήσεις», «Ψάξε ξανά…» | parts of the slides × ⌈N / 30⌉ | every read lecture's slides, one line each and **whole** (`σ. n [kind] text · Εικόνα ή σχήμα: figure · [Σημείωση ανάγνωσης: remark]`; a slide that is `unreadable` is not sent), the questions, with the common rules |
| «Χώρισέ το εδώ, χωρίς αίτημα», «Γράψε ερώτηση με το χέρι», «Σημείωσέ το ως διαβασμένο», every correction, keeping or throwing a proposal, removal, export | none | nothing |

**The slides.** They go in one request when they fit in `maxPromptBytes − 64 000` bytes. Otherwise they are packed slide by slide into as many requests as needed; a lecture too large for one request goes on in the next (its heading then says «εδώ ένα μέρος τους»), and the line before the press counts the requests. No slide is shortened to make room. Only a single slide larger than a whole request is cut, and then the screen names it («…στέλνεται κομμένη· η αναζήτηση εκεί είναι ελλιπής»). A slide the digest records as unreadable (`unreadable`, INTERFACE.md 4.2) is not sent, so the search never proposes it (he can still set it himself with «Διόρθωση»); a slide with only a remark is sent, with the remark as a remark. Where «Δεν βρέθηκε» is shown or a search is offered, the screen says in one line how many slides were left out as unreadable and in which lectures («5 διαφάνειες δεν διαβάστηκαν καλά και έμειναν έξω. Η αναζήτηση δεν τις βλέπει (4 στη διάλεξη 01, 1 στη διάλεξη 02): ερώτηση που απαντιέται μόνο εκεί δεν θα βρει τη διαφάνειά της.»).

**«Not found» needs every part.** A question is proposed as «δεν βρέθηκε διαφάνεια» only when every part of the slides returned an entry for it with `refs: []`. If a part left it out, or answered with slides that do not exist, it gets no proposal, stays «Χωρίς αντιστοίχιση ακόμη» and is counted in «N ερωτήσεις έμειναν χωρίς απάντηση του Claude».

**Pages that cannot be sent.** When the «Σετ θεμάτων» tab is drawn every unread page is looked at (a file read, no request). A page over `images.maxInputBytes` or of a type not in `images.mediaTypes` is redrawn in the page as a JPEG (or PNG), smaller in steps of 75 % down to about 900 px on its long side, until it fits; it is then sent as that copy, and the screen says so before the press («θα σταλεί ένα αντίγραφό της») and after. His file is never changed. A page that still cannot go is not counted in the request line, is named with the reason and with what he can do, and can be set aside with «Σημείωσε τη σελίδα N ως διαβασμένη» (no request). HEIC photos cannot be opened by the page at all: adding one is refused with the way to export it as JPEG.

**A pasted text in parts.** A text larger than one request is divided at its paragraphs; a paragraph that does not fit is divided at its lines, a line at a length that fits. Nothing is cut away. After a failure or «Διακοπή» the next press goes on from the first part that was not read (the list remembers how many were).

**Nothing a request produced reaches `questions.json` or `papers.json` before he presses the button that saves it.** Questions read off a paper wait in «Λίστα που περιμένει τον έλεγχό σου» (saved by «Αποθήκευσε τις N ερωτήσεις»). Matches for saved questions wait in «Προτάσεις αντιστοίχισης του Claude» (kept one by one on each question, or all by «Κράτα τις N προτάσεις»). Both are written to `waiting.json` as they arrive and after each change he makes, so closing the app does not lose what was paid for; they count nowhere until he confirms them. After «Διακοπή» or a failure, what earlier requests of the sequence produced stays in the waiting list, and the line says so. If `waiting.json` cannot be written the lists stay on screen and the line says that they will not outlive the app.

What comes back is checked in code:

- a question needs a non-empty `text`; an unknown `type` becomes `open`; `mcq` with fewer than two choices becomes `short`; a `page` that was not sent becomes the first page sent; other entries are left out and counted in the line he reads;
- **a `key` that comes back is the AI's reading of the paper, not the paper's key.** In the waiting list it is shown with «Αυτή τη σωστή απάντηση τη διάβασε το Claude από τις σελίδες και δεν είναι ελεγμένη» and a tick «Την έλεγξα στις σελίδες…». The list is not saved while such a key is unticked (the message names the question); ticked it is saved as `answerFrom: "paper"`, chosen by him as `"own"`, set to «Δεν τη δίνουν τα θέματα» as no key. Changing the choices of a multiple-choice question always clears its key;
- a match is kept only for a question that was asked, a lecture and slide numbers that were in that request; at most 2 lectures and 6 slides a lecture; a question whose every reference is invalid gets no match at all (not «δεν βρέθηκε»), and the number of refused references is said.

In the waiting list each question's proposed slides can be corrected («Διόρθωση διαφανειών») or removed before saving. Slide numbers are typed as «14, 15» or as a range «14–17» (hyphen or dash).

## When a step stops half way

- **Saving a list.** `questions.json` is written first; the questions then leave the waiting list at once. If `papers.json` (the mark of what was read) fails after that, the line says that the questions were saved and which file was not, and the paper shows «Σημείωσέ το ως διαβασμένο» (no request) instead of a second «Αποθήκευσε»: nothing is written twice and the reading is not offered again.
- **A reading that finds no question** leaves the same «Σημείωσέ το ως διαβασμένο» / «Να διαβαστεί ξανά» choice, not a disabled button.
- **Removing a paper.** Its folder goes to the Trash first; if that fails nothing else has changed and the line says so. If a later write fails, the paper stays listed with the line «πάτα ξανά «Αφαίρεση αυτού του σετ»», and the same button finishes.
- **Adding a paper.** Its entry is written first with `"making": true` and the mark comes off when its pages exist (also when he left the view meanwhile). A view opened while the pages are being made shows «Οι σελίδες αυτού του σετ φτιάχνονται ακόμη» and no button for it; an entry still marked after the app was closed says that the adding was cut short and offers only its removal.
- **The keyboard.** After every press the focus is on a control or on the line that says what happened: the pressed tab, the first choice of an opened menu or editor, «Άκυρο» of a question to remove, the «Διόρθωση» of the same question after «Άκυρο», the next item after one is taken out of a list.

## Data files

All under `my/courses/<course>/practice/papers/`. Nothing exists until he adds a paper.

```
papers.json                      the list of papers (this module's own format)
waiting.json                     what waits for his check: lists of questions read, proposals of matches
questions.json                   the questions, in the shared format study-questions/1
<paper id>/source.pdf            the PDF he added             (written by ctx.pagesFrom)
<paper id>/p001.png, p002.png …  its pages, or his photographs (p001.jpg, .webp) in the order he added them
<paper id>/source.txt            the text he pasted
```

`<paper id>` is made from the year and the exam period in Latin letters (`2025-iounios`), `thema` when he gave neither, with `-2`, `-3` … when taken. The pages of a paper are not listed in any file: they are the `pNNN.*` files of its folder, in name order; "page 2" is the second of them.

### `papers.json`, format `study-papers/1`

```json
{
  "format": "study-papers/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "papers": [
    { "id": "2025-iounios", "title": "Ιούνιος 2025", "period": "Ιούνιος", "year": 2025, "source": "pdf", "added": "2026-12-27", "read": ["p001.png", "p002.png", "p003.png", "p004.png"] },
    { "id": "2023-septemvrios", "title": "Σεπτέμβριος 2023", "period": "Σεπτέμβριος", "year": 2023, "source": "text", "added": "2026-12-20", "read": ["source.txt"] },
    { "id": "thema", "title": "Θέματα χωρίς χρονιά", "period": "", "year": null, "source": "photos", "added": "2026-12-28", "read": [] }
  ]
}
```

| field | meaning |
|---|---|
| `format` | always `"study-papers/1"`. A file that is JSON but not this is reported as malformed and never written |
| `course` | the course's slug |
| `updated` | `YYYY-MM-DD`, his local date of the last change |
| `papers[].id` | the paper's folder name: lowercase Latin letters, digits, hyphens. Questions refer to it in `origin.paper` |
| `papers[].title` | what he reads: period and year, or «Θέματα χωρίς χρονιά» |
| `papers[].period` | the exam period as he typed it (`""` when not given) |
| `papers[].year` | a number (1900–2099) or `null`. The per-lecture view lists it («Ρωτήθηκε 3 φορές … · 2023, 2025 (2)») |
| `papers[].source` | `pdf`, `photos` or `text` |
| `papers[].added` | `YYYY-MM-DD` |
| `papers[].making` | `true` only while the paper's pages are being made; absent afterwards. A paper that still has it when the app opens was cut short |
| `papers[].read` | the files of the paper whose questions he has confirmed, or that he marked as read himself (`p001.png` …, or `source.txt`). Pages not listed are offered for reading; pages listed are not read twice |

Entries the module does not recognise are kept as they are when the file is rewritten.

### `waiting.json`, format `study-papers-waiting/1`

What requests produced and he has not confirmed. It exists only once something waits; the other modules never read it.

```json
{
  "format": "study-papers-waiting/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "lists": [
    { "paper": "2025-iounios", "done": ["p001.png", "p002.png"], "parts": 0, "questions": [
      { "number": "3", "page": 2, "type": "mcq", "text": "Τα διουρητικά στην οξεία καρδιακή ανεπάρκεια:", "choices": ["Μειώνουν τον όγκο υγρών", "Αυξάνουν τη συσταλτικότητα"],
        "key": 0, "keyFrom": "read", "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [1] }], "match": { "by": "ai", "when": "2026-12-27" } } ] }
  ],
  "proposals": [ { "q": "p-2023-septemvrios-1", "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2] }] }, { "q": "p-2023-septemvrios-3", "refs": [] } ]
}
```

| field | meaning |
|---|---|
| `lists[].paper` | the paper's id. A list of a paper that no longer exists is dropped when the file is read |
| `lists[].done` | the files whose reading produced this list (`p001.png` …, `source.txt`): not offered for reading while the list waits, marked as `read` in `papers.json` when he saves |
| `lists[].parts` | for a pasted text read in several requests: how many parts have been read |
| `lists[].questions[]` | a question as he edits it: `number`, `page`, `type`, `text`, `choices`, `key` (choice index or boolean, or `null`), `keyFrom` (`"read"`: the AI read it, unchecked; `"paper"`: he ticked it; `"own"`: he chose it), `refs`, `match` |
| `proposals[]` | for a saved question `q`: the slides the AI proposed (`[]`: it found none). Kept or thrown on his press |

The file is read like any other file: entries that are not in this form are left out, references to lectures or slides that do not exist are dropped. A file that is JSON of another format stops the view (it is never written over).

### `questions.json`, format `study-questions/1` (INTERFACE.md 7.1)

Written with `ctx.shared.saveQuestions` (merged by id) and, for removals, `ctx.data.updateJson` (the entries with the removed ids leave, everything else stays). Each question has `origin.kind: "paper"` and keeps the paper's own wording. Two fields are this module's own additions to the shared format; other modules can ignore them:

| field | meaning |
|---|---|
| `match` | `{ "by": "ai" \| "own", "when": "YYYY-MM-DD" }`: who matched the question to slides. Absent: not looked for yet. Present with `refs: []`: looked for and not found («Δεν βρέθηκε στις διαφάνειές σου»; `by: "own"` when he removed the match himself). `by: "own"` with refs: he set or checked the slides («το όρισες εσύ») |
| `asked` | only on a question that the paper asks as multiple choice or true/false **without giving the key**: `{ "type": "mcq", "text": "<the stem>", "choices": ["…"] }` or `{ "type": "truefalse", "text": "<the statement>" }`. The shared format needs a key for `mcq` and `truefalse`, so such a question is saved as `type: "short"` with the choices written into `text` (`α) … β) …`) and `answer: null`; the module shows and edits it from `asked` |

```json
{
  "format": "study-questions/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "questions": [
    {
      "id": "p-2025-iounios-1",
      "type": "open",
      "text": "Περιγράψτε την αντιμετώπιση της οξείας καρδιακής ανεπάρκειας.",
      "answer": null,
      "answerFrom": null,
      "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [1, 2] }],
      "origin": { "kind": "paper", "by": "papers", "paper": "2025-iounios", "number": "1", "page": 1 },
      "made": "2026-12-27",
      "match": { "by": "ai", "when": "2026-12-27" },
      "image": { "course": "kardiologia", "file": "2025-iounios/p001.png", "from": "papers" }
    },
    {
      "id": "p-2025-iounios-2",
      "type": "short",
      "text": "Ποιο από τα παρακάτω ΔΕΝ ανήκει στην αντιμετώπιση της χρονίας καρδιακής ανεπάρκειας;\nα) Β-αποκλειστές\nβ) α-ΜΕΑ\nγ) Ινσουλίνη\nδ) Ιβαμπραδίνη",
      "answer": null,
      "answerFrom": null,
      "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [3] }],
      "origin": { "kind": "paper", "by": "papers", "paper": "2025-iounios", "number": "2", "page": 1 },
      "made": "2026-12-27",
      "asked": { "type": "mcq", "text": "Ποιο από τα παρακάτω ΔΕΝ ανήκει στην αντιμετώπιση της χρονίας καρδιακής ανεπάρκειας;", "choices": ["Β-αποκλειστές", "α-ΜΕΑ", "Ινσουλίνη", "Ιβαμπραδίνη"] },
      "match": { "by": "own", "when": "2026-12-28" },
      "image": { "course": "kardiologia", "file": "2025-iounios/p001.png", "from": "papers" }
    },
    {
      "id": "p-2025-iounios-3",
      "type": "mcq",
      "text": "Τα διουρητικά στην οξεία καρδιακή ανεπάρκεια:",
      "choices": ["Μειώνουν τον όγκο υγρών", "Αυξάνουν τη συσταλτικότητα"],
      "answer": 0,
      "answerFrom": "paper",
      "refs": [],
      "origin": { "kind": "paper", "by": "papers", "paper": "2025-iounios", "number": "3", "page": 2 },
      "made": "2026-12-27",
      "match": { "by": "ai", "when": "2026-12-27" }
    },
    {
      "id": "p-2023-septemvrios-1",
      "type": "open",
      "text": "Τι είναι η προφόρτιση;",
      "answer": null,
      "answerFrom": null,
      "refs": [],
      "origin": { "kind": "paper", "by": "papers", "paper": "2023-septemvrios", "number": "1" },
      "made": "2026-12-20"
    }
  ]
}
```

| field | as this module writes it |
|---|---|
| `id` | `p-<paper id>-<k>`, k counting up within the paper and never reused while the question exists |
| `type` | `open`, `short`, `mcq` (only with a key), `truefalse` (only with a key) |
| `answer`, `answerFrom` | `null`, `null` for a question without a key. For `mcq` / `truefalse`: the key and `"paper"` (the paper prints it **and he ticked that he checked it against the page**) or `"own"` (he chose it himself). A key that only the AI read is never saved. The module never asks Claude for an answer and never writes `"ai"` or `"slides"` |
| `refs` | the matched slides, `[]` when none. Always lectures that exist and slide numbers that exist in their digest at the time of matching |
| `origin` | `{ kind: "paper", by: "papers", paper, number }` and `page` (1-based, in the paper's page order) when it came from a page image. `number` is the number printed on the paper, `""` when it has none |
| `image` | the page the question is on, when known (`from: "papers"`) |
| `made` | the day he confirmed it |

The third question above is in «Δεν βρέθηκε στις διαφάνειές σου» (looked for by the AI, nothing found); the fourth has not been looked for yet.

### How the quiz module can use them

`ctx.shared.questions(course, 'papers')` returns all of them. The module's button to the quiz names its questions to it: «Ξεκίνα κουίζ με τις N ερωτήσεις των παλιών θεμάτων» calls `ctx.go({ module: 'quiz', kind: 'course', course, args: { from: 'papers', only: [ids…], at: <the moment of the press> } })`; at a lecture «Ξεκίνα κουίζ με τις N ερωτήσεις αυτής της διάλεξης» (`kind: 'lecture'`, the questions matched to that lecture); with more than one paper, each paper in «Ερωτήσεις» has «Ξεκίνα κουίζ με τις N ερωτήσεις αυτού του σετ». The quiz starts at once with exactly those questions, in the order of the paper, with no request (`quiz.md`, "A link that names its questions"). **N is what will start:** a question on a slide he marked «Εκτός ύλης» (`practice/marks/marks.json`) or one he removed as wrong in the quiz (`practice/quiz/removed.json`, read with `{ from: 'quiz' }`) is not counted, and the line under the button says how many are left out and why; a quiz holds at most 40, and then the button says «τις πρώτες 40 από τις N». When either file cannot be read the button counts every question and the quiz says what it left out. Most questions have `answer: null`: a past paper has no key.

## Checked against a real model (2026-12-27)

The test host answers with replies written by hand, so it cannot show whether a prompt gets a useful answer. On 2026-12-27 the two requests of one press were answered once by a real model that saw only the text of each request, and the replies are kept, raw, as the fixtures of `module-harness/scenarios/papers-10-real-answers.js`.

| request | prompt | outcome |
|---|---|---|
| reading a pasted text of six questions («Διάβασε τις ερωτήσεις του κειμένου») | `textPrompt`, without the common rules | accepted whole. Six questions word for word, heading, instructions, name line and points left out, sub-questions α/β/γ kept inside their question, the five choices without their letters, kinds right (`open`, `open`, `mcq`, `short`, `short`, `truefalse`), `key: null` everywhere (the paper prints none) |
| matching those six to the slides (the chained search) | `matchPrompt`, with the common rules in front (59 + 12 slides, the 5 unreadable ones left out) | accepted whole, no reference refused. Every cited slide holds what the question asks; the two questions that are not in his slides (STEMI, Duke criteria) came back with `refs: []` although four slides touch the subject; the true/false question about the chest film went to the film slide whose caption states it |

Nothing in `papers.js` was changed after this check. What it does not show:

- **One paper, one answer.** A typed, clean text of six questions. Scanned pages or photographs (`pagesPrompt`, with handwriting, a printed key, two columns) were not answered by a real model: the host makes one-pixel pages.
- **The search from «Ερωτήσεις»** (`matchRunner`) sends the same `matchPrompt`; it was not captured separately. Slides in several requests (a course larger than one request) were not either.
- **The cap of 6 slides a lecture was reached** by the three-part question 1: the model returned σ. 8, 9, 14, 15, 17, 20 and left out σ. 18 and 19, which are also about remodeling. What it gave is right; whether 6 is enough for a question with sub-questions is a choice, not a fault of the answer.
- **The example in the answer format** of `matchPrompt` (`"e1"` with slides `[14,15]` of lecture `"01"`, `"e2"` with `[]`) happens to agree with this paper: its question 1 is on σ. 14-15 among others and its question 2 is not in the slides. The other four answers show that the model judged and did not copy, but this capture cannot rule out that the example pulls an answer towards itself.
- **A question longer than 500 characters** is cut at 500 for the search (`matchText`), so the end of a long clinical vignette and its choices would not be seen. The longest question here has 303.

The scenario holds the SHA-256 of both requests. When `papers.js` or the fixture lectures change the requests, it fails with a line that says so: the kept replies then answer another request, and the changed prompt is untested against a real model until new replies are captured.

## Για τον οδηγό του φοιτητή

**Παλιά θέματα.** Σε κάθε μάθημα μπορείς να προσθέσεις τα θέματα παλιών εξεταστικών: ένα PDF, φωτογραφίες των σελίδων (όχι HEIC· αν είναι πολύ μεγάλες στέλνεται μικρότερο αντίγραφό τους) ή το κείμενο με επικόλληση. Η εφαρμογή διαβάζει τις ερωτήσεις μία μία και σου τις δείχνει σε λίστα που περιμένει τον έλεγχό σου· τις συγκρίνεις με τις σελίδες, διορθώνεις ό,τι διαβάστηκε λάθος και μόνο όταν πατήσεις «Αποθήκευσε» μπαίνουν στις ερωτήσεις σου. Η λίστα περιμένει και αν κλείσεις την εφαρμογή. Αν τα θέματα τυπώνουν σωστές απαντήσεις, το Claude τις διαβάζει αλλά δεν τις κρατά μόνο του: τσεκάρεις εσύ ότι τις έλεγξες. Μετά το Claude ψάχνει σε ποιες διαφάνειες των διαλέξεών σου απαντιέται κάθε ερώτηση: η αντιστοίχιση γράφει «αντιστοίχιση του Claude», ανοίγεις τη διαφάνεια με ένα πάτημα για να την ελέγξεις, και την κρατάς, τη διορθώνεις (π.χ. «14, 15» ή «14–17») ή την αφαιρείς σε κάθε ερώτηση χωριστά. Στο «Ανά διάλεξη» βλέπεις πόσες φορές ρωτήθηκε κάθε διάλεξη στα θέματα που πρόσθεσες και ποιες χρονιές· στο «Δεν βρέθηκε στις διαφάνειές σου» όσες ερωτήσεις δεν ταιριάζουν σε καμία διαφάνειά σου. Οι αριθμοί αυτοί μετράνε μόνο τα θέματα που έβαλες εσύ· δεν λένε τι θα πέσει. Το κουμπί «Ξεκίνα κουίζ με τις … ερωτήσεις» γράφει πόσες ερωτήσεις θα ξεκινήσει και ανοίγει αμέσως στο Κουίζ ένα κουίζ με αυτές ακριβώς, χωρίς αίτημα· όσες είναι από διαφάνεια που σημείωσες «Εκτός ύλης» δεν μπαίνουν, και σου το λέει. Τα παλιά θέματα συνήθως δεν έχουν απαντήσεις, οπότε τις ελέγχεις εσύ από τις διαφάνειες. Πριν από κάθε βήμα που ρωτάει το Claude γράφει πόσα αιτήματα θα γίνουν, και το «Διακοπή» το σταματά όποτε θέλεις· το να προσθέσεις θέματα, να γράψεις ερώτηση με το χέρι ή να διορθώσεις κάτι δεν κάνει κανένα αίτημα.
