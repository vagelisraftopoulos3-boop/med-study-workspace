# plan: «Πλάνο και συνδέσεις»

Module file: `tools/app/modules/plan.js`. Places: `home` (every course) and `course` (that course). Hooks: `render`, `summary`. A deep link may carry `args: { tab: 'plan' | 'links' }`.

Two tools on two tabs:

- **«Πλάνο»** makes no request to Claude. He writes the date of an exam; the page spreads the lectures of that exam over the days that are left and shows what is on today and in every week up to the exam.
- **«Συνδέσεις»** finds, in the page, the terms that two or more courses share. One press may ask Claude to explain one connection (1 request), or the connections that have no explanation yet (one request each, at most 8 in a run, each kept as it arrives, with «Διακοπή»).

## Files it writes

All under `my/courses/<course>/practice/plan/`. Nothing else is written. Every write reads the file first; a file that cannot be read, is not JSON, or is not in its format is shown with one line and left as it is.

Adding, changing or removing an exam touches two files (`exams.json`, then `plan.json`). Both are read before either is written, so a file that cannot be read stops the step with nothing changed. If the first write goes through and the second fails, the screen is drawn again from disk and the line says what did happen («Η εξέταση αποθηκεύτηκε, αλλά το πλάνο του μαθήματος δεν ενημερώθηκε. …»), never «δεν άλλαξε τίποτα».

### `exams.json`: shared format `study-exams/1`

Written only through `ctx.shared.saveExams` (INTERFACE.md, section 7.4). The module adds an exam, changes one («Άλλαξε την εξέταση»: date, kind, name, lectures; the `id` and `note` stay) and removes one after he confirms. `id` is `e1`, `e2`, …: **a number is never given twice in a course**, also after an exam is removed (the last number given is kept in `plan.json`), so a new exam can never pick up the ticks of an old one. `title` is what he typed, or the name of the kind («Γραπτή εξέταση», «Προφορική εξέταση», «Εξέταση πολλαπλής επιλογής», «Πρακτική εξέταση», «Εξέταση»). `lectures` is `"all"` or the slugs he picked. `note` is written as `""`; a note put there by hand is shown and kept. An exam with the same date, name and kind as one that is there is not added a second time. If the file holds an entry the shared format does not accept, or a top-level line the format does not have, the module saves nothing (a save would drop it) and says so.

```json
{
  "format": "study-exams/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "exams": [
    { "id": "e1", "date": "2027-01-28", "title": "Γραπτή εξέταση", "kind": "written", "lectures": "all", "note": "" },
    { "id": "e2", "date": "2027-01-10", "title": "Πρόοδος", "kind": "written", "lectures": ["01-kardiaki-aneparkeia"], "note": "" }
  ]
}
```

`course.md` is never written. Its «Ημερομηνία εξέτασης» is only offered in the date field when the course has no exam yet.

### `plan.json`: format `study-plan/1`

His choices about the plan of the course. The layout itself is never stored: it is computed from today each time the view opens.

```json
{
  "format": "study-plan/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "on": true,
  "done": [
    { "exam": "e1", "lecture": "01-kardiaki-aneparkeia", "when": "2026-12-27" }
  ],
  "moved": [
    { "exam": "e1", "lecture": "02-therapeia-kardiakis-aneparkeias", "to": "2027-01-14", "when": "2026-12-27" }
  ],
  "began": [
    { "exam": "e1", "when": "2026-12-27" }
  ],
  "examSeq": 1
}
```

| field | meaning |
|---|---|
| `on` | `false` after «Κλείσε το πλάνο». The file is created with `on: true` when he saves the first exam of the course (that is the opt-in). While it is `false` or the file is missing, nothing is laid out and `summary` returns no line |
| `done` | lectures he ticked «Έγινε», one entry for an exam and a lecture; `when` is the day of the tick. A tick belongs to one exam (`exam` is the exam's `id`), so the next exam starts with every lecture again |
| `moved` | lectures he moved: `to` is the day the lecture starts, `when` the day he moved it. «Αυτόματη θέση» removes the entry |
| `began` | for each exam, the day its spread began: the day the exam was added, its date or lectures were changed, or the plan was opened again. Used only for the line that says the first spread was not kept (below). Missing in files of an earlier version: then that line is not shown |
| `examSeq` | the highest exam number given so far in this course |

Changing an exam keeps its entries; removing it removes them (the question before the removal says so). Other top-level keys in the file are kept as they are, and so are entries of `done`, `moved` and `began` that the module does not understand (they are not used, and a save writes them back). Each list keeps at most its last 500 entries.

How the layout is computed (so that another reader of the file can reproduce it): the plan is for the nearest exam whose date is today or later. Study days are today up to the day before the exam. About 15% of them at the end are kept for revision (none under 3 days, one from 3 to 5). The lectures of the exam that are not done are ordered by need and then by lecture number, and each takes a share of the remaining days in proportion to its slides (a lecture with no page count counts as 20, one with fewer than 8 slides as 8). Need is: answers whose **latest** outcome is `wrong` (1) or `partly` (0.5) in any module's `results.json`, plus the number of past-paper questions that refer to the lecture (`practice/papers/questions.json`), plus his `sos` marks on it (`practice/marks/marks.json`), each part capped at 10. All three inputs are optional; one that cannot be read is named in a line and left out.

- **Several courses.** Every course's `exams.json` and `plan.json` are read, also when the view is of one course. A day that the open plans of k courses need counts as 1/k of a day for each of them, so a course whose exam is far gives way while a nearer one runs (its lectures take more days there and have fewer slides a day) and catches up afterwards; the course says so in one line. «Σήμερα» lists the course with the nearest exam first and, with more than one lecture, adds up the slides of the day.
- **A moved lecture** stands on the day he chose (today up to the day before the exam). The other lectures keep the start they would have had anyway; each lecture runs until the next one starts.
- **A day on which he already ticked a lecture** is not given a new one.
- **Portions.** A lecture of several days says which slides are today's and which fall in each week, in proportion to the days.
- **Weeks.** Every week from this one to the exam's is listed. A lecture (or the revision) that goes on from the week before is shown as «συνεχίζεται», with the slides of that week.
- **More lectures than days** is said in one line; then some day has more than one.
- **Days that go by without a tick.** The layout is always computed from today, so it spreads again over what is left. When, by the spread that began on the day in `began`, more lectures would have been finished by yesterday than he has ticked, one plain line says so. Nothing else is counted or shown.

### `links.json`: format `study-links/1`

What he did with a connection: an explanation he asked for, or «Δεν είναι ο ίδιος όρος». The connections themselves are not stored; they are matched again each time from every course's `glossary.md` and `outline.md`. A connection joins several courses, so its entry lives in the `links.json` of the **first of those courses by folder name**, and the module reads the file of every course to find it.

```json
{
  "format": "study-links/1",
  "course": "aktinologia",
  "updated": "2026-12-27",
  "links": [
    {
      "id": "pleural effusion",
      "term": "υπεζωκοτική συλλογή",
      "latin": "pleural effusion",
      "forms": ["pleural effusion", "υπεζωκοτικη συλλογη"],
      "courses": ["aktinologia", "kardiologia"],
      "hidden": false,
      "explanation": {
        "made": "2026-12-27",
        "points": [
          { "course": "kardiologia", "lecture": "01-kardiaki-aneparkeia", "slide": 29, "text": "Η διαφάνεια τη δείχνει ανάμεσα στα σημεία της χρονίας καρδιακής ανεπάρκειας." },
          { "course": "aktinologia", "lecture": "01-aktinografia-thorakos", "slide": 3, "text": "Στην ακτινογραφία φαίνεται ως άμβλυνση της πλευροδιαφραγματικής γωνίας." }
        ],
        "moved": [],
        "connection": "Το ίδιο εύρημα: η καρδιολογία λέει γιατί γίνεται, η ακτινολογία πώς φαίνεται.",
        "dropped": 0
      },
      "updated": "2026-12-27"
    }
  ]
}
```

| field | meaning |
|---|---|
| `id` | the first of `forms`; for a match by abbreviation alone, `abbr:` and the abbreviation in lower case (`abbr:pa`); for a term that only the outlines give, `outline:` and its compared form (`outline:φαυλ κυκλ`) |
| `term`, `latin`, `courses` | the name and the courses of the connection when it was last saved (for a reader; the module recomputes them) |
| `forms` | the compared forms of the term: lower case, no accents, final sigma as sigma. A saved entry belongs to a connection found now when they share one of these |
| `hidden` | `true` after «Δεν είναι ο ίδιος όρος»; the connection is then listed under «Κρυμμένες» with «Επανάφερε» |
| `explanation` | `null`, or Claude's answer after checking. `points`: sentences that named a slide which was sent in that request (lecture by slug, slide by number); shown with the slide reference. `moved`: sentences that named no such slide, or carried the outside label themselves; shown under «Εκτός του υλικού σου:». `connection`: Claude's synthesis; always shown under «Εκτός του υλικού σου:». `dropped`: how many sentences were left out because they spoke of the lecturer, the class or the exam. A new request replaces the whole object |

A save writes only the entry of the connection that changed. Every other top-level line of the file, every other entry (also one the module does not understand) and every field of an entry that the module does not know stay as they were. At most the last 500 entries are kept.

How terms are matched:

- A glossary row gives the forms of its Greek cell and of its Latin/English cell. Text in parentheses gives abbreviations only (`heart failure (HF)` is `heart failure` and `HF`); cells like `CABG, PCI` or `a / b` are split when every part has the same number of words.
- Forms are compared without accents and case, and with the common endings off words of five letters or more (`ή/ής/ές`, `α/ας`, `ος/ου/οι/ων`, `μα/ματος/ματα`, `ση/σης/σεις`, English plural `s`), so «καρδιακή ανεπάρκεια» is «καρδιακής ανεπάρκειας» and «οίδημα» is «οιδήματος». There is no dictionary: irregular forms and another word order are not matched.
- Rows of different courses that share a full form are one term. A whole word in capitals is the word (ΑΣΚΙΤΗΣ is «ασκίτης»).
- An abbreviation never merges terms: a form given in parentheses, or capitals of up to five characters (PA, ΗΚΓ, HFPEF), or anything shorter than three letters. Shared by two courses it makes a connection of its own, marked «Ταιριάζει μόνο η σύντομη γραφή «…»». The one exception: capitals outside parentheses that another course writes out as a word (ΣΟΚ and «σοκ») join that word.
- Each term is also looked for, as whole words, in the lecture sections of every outline: the heading («## Διάλεξη nn: …») and the lines under it.
- Terms that no glossary has: the title of a lecture, and two to four words in a row, that the outlines of two courses share. Little words at the edges are not allowed, and a phrase made only of the headings every course has («Κλινική εικόνα», «Διάγνωση», «Θεραπεία»…) is not a term. Such a connection says «Βρέθηκε στα περιγράμματα των μαθημάτων· κανένα γλωσσάρι δεν τον έχει». At most 40 are shown; a false one is hidden with «Δεν είναι ο ίδιος όρος».

The request for an explanation carries the app's common rules, the text of the slides the glossary rows point to (for an outline match, up to two slides of that lecture whose text has the term; never a slide that is `unreadable`, INTERFACE.md 4.2; a remark of whoever read a slide goes along as «Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): …»), the outline lines, and asks for `{"points":[{"course","lecture","slide","text"}],"connection":"…"}`. No picture is sent.

- An outline line is the line in which the term was found. When that line is the lecture's title and no slide of that lecture goes (none of its readable slides writes the term, or the lecture has no digest), the title alone would be all Claude sees of that course: then up to six other lines of that lecture's outline section go along, each cut at 240 characters, under «Ο όρος είναι στον τίτλο αυτής της διάλεξης και δεν δόθηκε διαφάνειά της. Οι άλλες γραμμές του περιγράμματος για τη διάλεξη:». Whenever outline lines go, the request says that they are not slides: they support no sentence of `points`, and what is taken from them is written in `connection` and said to be the outline's.
- Language: the request asks for natural Greek, with what a slide writes in English or Latin rendered in Greek and the slide's own term in parentheses the first time («εφιππεύουσα αορτή (overriding aorta)»), abbreviations as the slides write them, no invented Greek term, and, for a glossary term, the glossary's own wording. (Until 2026-12-27 it said that English and Latin terms stay as the slides write them; a real model then wrote Greek sentences with English words in the middle.)
- Slides are added to the request one by one while they fit in `maxPromptBytes` less 24 000 bytes; only the slides that went count as sent. With room for none, no request is made («Το υλικό είναι πολύ μεγάλο για ένα αίτημα…»).
- A connection for which no course gives a lecture with a digest has its button off, with the reason, and is not counted in the run. One whose lecture turns out to have no slide with the term makes no request either, and the run says so.
- What comes back is not trusted. A sentence is listed as «Από τις διαφάνειές σου, όπως τις συνόψισε το Claude» only when it names a slide that was sent. Whatever it names, a sentence that speaks of the lecturer, of what was said or stressed in class, or of what is asked in the exam (διδάσκων, καθηγητής, είπε, τόνισε, θα πέσει, SOS, στις εξετάσεις…) is left out of the points, of `moved` and of the synthesis alike, and one line says how many were left out. Two wordings are not such a claim: whose slides they are («οι διαφάνειες / το υλικό / οι σημειώσεις του διδάσκοντα, της διδάσκουσας, του καθηγητή»: the app's common rules themselves ask Claude to say that general knowledge «εξετάζεται σε όσα γράφουν οι διαφάνειες του διδάσκοντα»; any other mention of the lecturer in the same sentence still counts), and «στις εξετάσεις» when the next words make it a patient's tests (αίματος, ούρων, για τη διάγνωση, της διάγνωσης, ρουτίνας, απεικόνισης, ελέγχου). The same check runs again on whatever a file holds, so an explanation kept by an earlier version is shown clean.
- «Εξαγωγή» is made again after every explanation that is kept. In the document Claude's sentences about his slides stand under the same line as on screen, each with its course and slide, and the split between them and «Εκτός του υλικού σου:» is made by the same function as on screen. The document spans courses, so its references are written in the form that names the course («(kardiologia Δ01 σ. 29)», INTERFACE.md 4.2) and the export is asked for with `where: { courses: 'all' }`: every slide it names is a link.
- How many slides that hold the term were left out as unreadable is kept with the explanation (`unread`, only when not zero) and said in one line under it and in the document («1 διαφάνεια δεν διαβάστηκε καλά και έμεινε έξω.»).

### Checked against a real model (2026-12-27)

Three requests of «Εξήγησε τη σύνδεση» were answered by a real model that saw only the request's text, and the answers were fed back through the module; they are the fixtures of `plan-10-real-answers`. All three were valid JSON in the asked shape, named only slides that were sent, kept the film's caption as the caption and wrote no sentence about the lecturer or the exam. What changed because of them: the check for claims about the lecturer (above: it had left out, and counted, a sentence that only said «ισχύει ό,τι γράφουν οι διαφάνειες του διδάσκοντα»), the language line of the request, and the outline lines for a term found in a lecture's title. The request as it is now has **not** been answered by a real model yet: the fixtures are answers to the request as it was before these changes.

## Wording of the buttons

What the module itself does is an imperative («Πρόσθεσε εξέταση», «Αποθήκευσε την εξέταση», «Άλλαξε την εξέταση», «Μετακίνησε», «Κλείσε το πλάνο», «Εξήγησε τη σύνδεση», «Επανάφερε»). The app's shared words stay as INTERFACE.md gives them («Αφαίρεση αυτής της εξέτασης», «Αναίρεση», «Άκυρο», «Εξαγωγή», «Διακοπή»). «Έγινε», «Αυτόματη θέση», «Άλλη ημέρα», «Μία ημέρα νωρίτερα / αργότερα» name a state or a place, not an action. Days are «ημέρα» everywhere; inside a sentence a date is «στις 14/1/2027» («την 1/1/2027» for the first of a month).

## What it cannot do

- The exported document of the connections names each slide («Καρδιολογία, Δ01 σ. 29») but cannot link it: `ctx.ui.exporter` turns plain references into links for one course at a time (`where: { course }`), and this document spans several.
- `ctx.shared.saveExams` rewrites the top of `exams.json`; that is why a file with a top-level line of his own is not saved over.

## Για τον οδηγό του φοιτητή

**Πλάνο και συνδέσεις.** Στο «Πλάνο» γράφεις πότε δίνεις ένα μάθημα και η εφαρμογή μοιράζει τις διαλέξεις του στις ημέρες που μένουν: βλέπεις τι έχεις για σήμερα και τι για κάθε εβδομάδα ως την εξέταση (για μια μεγάλη διάλεξη, και ποιες διαφάνειες πέφτουν κάθε φορά), και οι τελευταίες ημέρες μένουν για επανάληψη. Όλο αυτό υπολογίζεται στον υπολογιστή σου, χωρίς αίτημα στο Claude. Αν έχεις κάνει εξάσκηση, έχεις περάσει παλιά θέματα ή έχεις βάλει SOS σε διαφάνειες, οι διαλέξεις που σε δυσκόλεψαν ή έχουν πολλά τέτοια μπαίνουν πιο μπροστά, και γράφει δίπλα γιατί. Αν διαβάζεις για δύο μαθήματα μαζί, οι κοινές ημέρες μοιράζονται και το μάθημα με την πιο κοντινή εξέταση έχει προτεραιότητα. Πατάς «Έγινε» όταν τελειώσεις μια διάλεξη· τη μετακινείς μία ημέρα νωρίτερα ή αργότερα, ή με το «Άλλη ημέρα» γράφεις εσύ πότε τη θέλεις, και οι υπόλοιπες μένουν στη θέση τους. Αν αλλάξει η ημερομηνία μιας εξέτασης, πάτα «Άλλαξε την εξέταση»: ό,τι είχες σημειώσει μένει (αν την αφαιρέσεις, χάνεται, και σου το λέει πριν). Το πλάνο ξαναμοιράζεται κάθε φορά από σήμερα· αν πέρασαν ημέρες χωρίς «Έγινε», σου το γράφει σε μία γραμμή και τίποτα παραπάνω: δεν στέλνει υπενθυμίσεις και δεν μετράει σερί. Όποτε θέλεις κλείνεις το πλάνο· οι ημερομηνίες σου μένουν. Στις «Συνδέσεις» βλέπεις τους όρους που υπάρχουν σε δύο ή περισσότερα μαθήματά σου, από τα γλωσσάρια και τα περιγράμματα, μαζί με τη διάλεξη και τη διαφάνεια του καθενός, για να μην τους μαθαίνεις ξεχωριστά κάθε φορά. Δεν μετρούν οι τόνοι, τα κεφαλαία και οι συνηθισμένες καταλήξεις («καρδιακή ανεπάρκεια», «καρδιακής ανεπάρκειας»). Αν θέλεις, με ένα πάτημα (ένα αίτημα από τη συνδρομή σου) το Claude γράφει πώς δένουν· η σύνθεσή του φαίνεται πάντα κάτω από το «Εκτός του υλικού σου:», και ό,τι λέει για τις διαφάνειές σου έχει δίπλα τη διαφάνεια για να το ελέγξεις. Το Claude βλέπει μόνο τις διαφάνειες: αν γράψει κάτι για το τι ειπώθηκε στο μάθημα ή τι ζητείται στις εξετάσεις, η εφαρμογή δεν το κρατάει και σου λέει ότι το έβγαλε. Αν δύο μαθήματα γράφουν τον όρο με άλλη λέξη ή με άλλη σειρά, η εφαρμογή δεν θα τον πιάσει· αν πιάσει κάτι που δεν είναι το ίδιο, πάτα «Δεν είναι ο ίδιος όρος».
