# explain: «Εξήγησέ το»

Module file: `tools/app/modules/explain.js`. Places: `home`, `course`, `lecture`. Hooks: `render`, `summary`.

Two ways to recall a lecture in his own words, both judged by Claude against his slides only (the lecture's `digest.md`), never graded:

- **«Εξήγησέ το»**: he picks the whole lecture or one section and explains it. One request. The answer lists what he covered, what he left out, what disagrees with a slide, and what he said that those slides do not contain.
- **«Λευκή σελίδα»**: he writes everything he remembers before opening the notes. The text is mapped against the lecture's sections. One request when the lecture fits in one; otherwise a bounded sequence whose length is shown before he presses.

Sections are the numbered `## N. …` headings of `notes.md`, each with the slides its lines link. A line that Claude added to the notes («↳ Επεξήγηση: …») is not counted: a slide it mentions in passing («γι’ αυτό η θεραπεία (σ. 44) στοχεύει…») belongs to another section. A slide that a line of the section itself links stays, also when that line is a cross-reference to another section (a table row «Ενότητα 7 [σ. 28] [σ. 29]»). A lecture without such notes gets its sections from the title slides of the digest (the view says so).

What the view takes care of:

- **Nothing of the lecture's structure is on screen before he writes.** The topics of «Εξήγησέ το» are folded away under «Διάλεξε άλλο θέμα (δείχνει τους τίτλους των ενοτήτων)»; «Την τελευταία φορά» and the list of past attempts are folded too. The one exception: the summary line of «Την τελευταία φορά» names the topic of his own last explanation when it was a section.
- **A section whose slides are only a title** (every slide of it is `kind: title`, or has neither words nor a figure) is not offered as a topic (it is named under the topics with the reason) and is not sent in «Λευκή σελίδα»: its box says «Μόνο τίτλος στις διαφάνειες», it has no «Κράτα» and no item in `results.json`.
- **«Την τελευταία φορά»** shows as soon as the lecture opens: the last attempt on the chosen topic, or, when that topic has none, the last attempt of the lecture in the open mode with its topic named. The lecture opens on the tab that holds his unfinished text, else on the tab of his last attempt in it.
- **«Οι προσπάθειές σου σε αυτή τη διάλεξη (N)»**, at the bottom: every attempt the file holds for the lecture, newest first, each with day, time, topic, his own text, «Δες τη σύγκριση» (the whole comparison again, with «Κράτα») and «Εξαγωγή».
- **Which slides «Λευκή σελίδα» compares** is said before the press («Θα συγκριθούν 38 από τις 59 διαφάνειες…») and in the result («Δεν συγκρίθηκαν οι σ. 1–7, 10, …»). Slides with content that no section of his notes links can be added with a tick («Σύγκρινε και τις 8 διαφάνειες με περιεχόμενο που δεν αναφέρουν οι σημειώσεις σου (σ. …)»); they go as one more section and the request line follows.
- **No grade, no tally.** The result has no «k από N» line; each section says its own word.

## Files this module writes

Both are under `my/courses/<course>/practice/explain/`. Nothing else is written, except one line in `learnings.md` through `ctx.keep` when he presses «Κράτα».

### `attempts.json`, format `study-explain/1`

Written with `ctx.data.updateJson` (the file is read at that moment; if it cannot be read or is not in this format, nothing is written and the view says so). Two-space JSON, oldest first.

**What it keeps:** of every lecture, mode and topic the **3 newest attempts** (for `blank` the topic is always the whole lecture), and at most **300 entries** in all. When the 300 are passed the oldest go first, but **never the newest attempt of a lecture, mode and topic**: what he missed last time in one lecture does not depend on what he does in others. The list of past attempts in the view says the rule. An entry of the list that is not an attempt of this format is left where it is.

All of the view's writes (an attempt, a tick of «Κράτα», the line on his page, a session of the results) go through one queue, in the order of his presses, so two presses never read the same file before either has written it.

A file that is there but is not JSON or not in this format stops the view with its line. For that case only (not for a file that cannot be read) the view offers one way out, on a button that says what goes: «Βάλε το «attempts.json» στον Κάδο» moves the file to the system Trash through `ctx.data.remove`; nothing else is touched and the lecture opens again with an empty history.

```json
{
  "format": "study-explain/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "attempts": [
    {
      "id": "a-2026-12-27-10-00-1",
      "when": "2026-12-27T10:00",
      "mode": "explain",
      "lecture": "02-therapeia-kardiakis-aneparkeias",
      "topic": { "key": "s1-1-oxeia-kardiaki-aneparkeia", "title": "1. Οξεία καρδιακή ανεπάρκεια", "slides": [1, 2] },
      "text": "Στην οξεία καρδιακή ανεπάρκεια δίνουμε διουρητικά …",
      "complete": true,
      "compared": [1, 2],
      "left": [],
      "covered": [{ "point": "Τα διουρητικά μειώνουν τον όγκο υγρών", "slides": [1], "kept": false }],
      "missing": [{ "point": "Τα ινότροπα αυξάνουν τη συσταλτικότητα", "slides": [1, 2], "kept": true }],
      "wrong": [{ "said": "Τα αγγειοδιασταλτικά αυξάνουν το προφορτίο", "slidesSay": "Vasodilators: Decrease preload and/or afterload", "slides": [1], "kept": false }],
      "outside": [{ "said": "Η φουροσεμίδη δίνεται ενδοφλέβια", "note": "Γενική γνώση φαρμακολογίας: είναι διουρητικό της αγκύλης." }],
      "unreferenced": [],
      "sections": []
    },
    {
      "id": "a-2026-12-28-13-00-1",
      "when": "2026-12-28T13:00",
      "mode": "blank",
      "lecture": "02-therapeia-kardiakis-aneparkeias",
      "topic": { "key": "all", "title": "Όλη η διάλεξη", "slides": [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] },
      "text": "Οξεία: διουρητικά, αγγειοδιασταλτικά, ινότροπα. …",
      "complete": true,
      "compared": [1, 2, 3, 5, 6, 7, 8, 9, 10, 11, 12],
      "left": [],
      "covered": [],
      "missing": [],
      "wrong": [],
      "outside": [],
      "unreferenced": ["Τηλεϊατρική παρακολούθηση"],
      "sections": [
        { "title": "1. Οξεία καρδιακή ανεπάρκεια", "slides": [1, 2], "status": "recalled",
          "recalled": [{ "point": "Διουρητικά, αγγειοδιασταλτικά και ινότροπα", "slides": [1], "kept": false }], "missing": [], "kept": false },
        { "title": "3. Συσκευές (CRT/ICD)", "slides": [4], "status": "title", "recalled": [], "missing": [], "kept": false },
        { "title": "5. Χειρουργική προσέγγιση", "slides": [7, 8], "status": "missed", "recalled": [], "missing": [], "kept": true }
      ]
    }
  ]
}
```

| field | meaning |
|---|---|
| `id` | `a-` + the time of the attempt + a counter; unique in the file. A run of several requests saves the same id again as each part arrives |
| `when` | `YYYY-MM-DDTHH:MM`, his local time (the app's clock) |
| `mode` | `explain` («Εξήγησέ το») or `blank` («Λευκή σελίδα») |
| `lecture` | the lecture's slug |
| `topic` | what he explained: `key` is `all` for the whole lecture or `s<N>-<latin title>` for a section; `title` as shown; `slides` the topic's slide numbers. For `blank` it is always the whole lecture (the slides of the sections that were to be judged) |
| `text` | his own words, exactly as he wrote them |
| `complete` | `false` when a run of several requests was stopped or failed part-way: only some sections were judged |
| `compared` | the slide numbers that were actually sent to Claude. The view derives «Δεν συγκρίθηκαν οι σ. …» from it: every slide of the lecture that is neither here nor in `left` |
| `left` | slide numbers of the topic that did not fit in the request and so were not compared |
| `covered` | `explain` only: points of the slides his explanation states. `[{ point, slides, kept }]` |
| `missing` | `explain` only: points of the slides he did not mention. An `explain` attempt with `covered`, `missing` and `wrong` all empty means «το Claude δεν βρήκε σημεία σε αυτές τις διαφάνειες» (slides that are only a title or a picture); it is shown and remembered in those words, not as «nothing was missing» |
| `wrong` | what he wrote that disagrees with a slide: `said` (his claim, as Claude gave it), `slidesSay` (what Claude gave as the slide's words), `slides`, `kept`. `said` is Claude's text: the view writes «Έγραψες: …» only when those words stand in his own text in his order (letters and digits compared, case and accents ignored; words in between may be left out, so a shortened quotation is still his), otherwise «Κατά το Claude, έγραψες: …». `slidesSay` is Claude's text too: the view writes «Η διαφάνεια γράφει: «…»» only when those words stand on one of the cited slides in the digest (letters and digits compared, case and accents ignored), otherwise «Κατά το Claude, η διαφάνεια γράφει: …». The same wording goes to «Κράτα» and to the export |
| `outside` | `[{ said, note }]`: what he wrote that the compared slides do not contain (not an error). `note` is Claude's optional general-knowledge sentence, always shown under «Εκτός του υλικού σου:». `said` is worded as in `wrong` («Έγραψες: …» or «Κατά το Claude, έγραψες: …»). When the comparison did not see every slide of the lecture (a section, or a lecture with unreadable or unlinked slides: fewer slides in `compared` than the digest has), the line over this list ends with «Δεν συγκρίθηκαν όλες οι διαφάνειες της διάλεξης, άρα κάτι από αυτά μπορεί να το γράφει μια διαφάνεια που δεν συγκρίθηκε.»: "not found" is not "not in his material", whatever a note of Claude says |
| `unreferenced` | texts Claude returned with no reference to a slide that was sent. They are never shown as his material, only under «Εκτός του υλικού σου:» |
| `sections` | `blank` only, in the order of the lecture (then, if he ticked it, the section «Διαφάνειες που δεν αναφέρουν οι σημειώσεις σου»): `title`, `slides`, `status`, `recalled` and `missing` (points as above), `kept` (the whole missed section was sent to «Τι κρατάω»). `status`: `recalled`, `partly`, `missed`; `none` (Claude found no points on these slides: not counted for or against him); `title` (the slides are only a title: never sent); `null` (not judged: the run stopped before it) |
| `kept` | on a point, a disagreement or a section: he pressed «Κράτα» on it, so it is not offered again |

Rules the code applies before anything is saved. An answer whose **shape** is wrong is refused whole with the shared line «Η απάντηση του Claude δεν ήταν στη μορφή που ζητήθηκε…»; nothing is retried. One unusable **item** inside a list does not refuse the answer he paid for: it is dropped and the rest is kept.

- the answer must be the JSON object asked for, with `covered` and `missing` as lists (`explain`) or `sections` as a list (`blank`); `wrong` and `outside` may be absent (taken as empty), but when present must be lists;
- an item that is not an object, a point whose text is empty once cleaned (for example only «(σ. 1)»), a disagreement without `said` or without `slides_say`: dropped;
- every slide number must be one of the slides sent in that request; other numbers are dropped, and a point left with none moves to `unreferenced`;
- an `explain` answer in which items came but none can be shown on a slide (all dropped or unreferenced) is refused; an answer with no items at all is kept as «no points on these slides»;
- a `blank` answer must answer every section it was asked about, with a status of `recalled`, `partly`, `missed` or `none`. The saved `status` follows the lists (`recalled` and `missing` both present: `partly`; only `recalled`: `recalled`; only `missing`: `missed`). With no referenced point at all: `none` when Claude said so or when no slide of the section has words of its own (a title and a picture); `missed` when Claude said so and the slides have words (the whole section, «Δεν έγραψες κάτι από αυτή την ενότητα»); a section with words called recalled or partly with nothing to show for it refuses the answer;
- a reference written inside a point's text («(σ. 3)») is removed; references live only in `slides`;
- a slide that is `unreadable` (INTERFACE.md 4.2: the digest records that it could not be read) is not compared with and is never sent: in this view it is as if it were not there, and one line under the lecture's name says how many were left out («1 διαφάνεια δεν διαβάστηκε καλά και έμεινε έξω.»). A slide whose digest entry carries only a remark is a slide like any other: a disagreement that rests on it is shown and recorded like every disagreement, and the remark itself stands under «Δες τι γράφει η διαφάνεια» («Σημείωση από την ανάγνωση της διαφάνειας: …»). (Before interface version 2 such a disagreement carried a caution and was not recorded.)

Stored slide numbers are checked again against the lecture when they are drawn.

### `results.json`, the shared format `study-results/1`

Appended with `ctx.shared.addSession`. `kind` is `explain` or `blank`; `note` is the topic's title or «Λευκή σελίδα»; `lecture` the lecture's slug. Every item has `judged: "ai"`.

- `explain`: one session per attempt, one item per point. `ref` is `<attempt id>-c<k>` (covered, `outcome: "right"`), `-m<k>` (missing, `"wrong"`) or `-w<k>` (disagreement, `"wrong"`), with the point's `slides`. An attempt without points makes no session.
- `blank`: **one session per request of the run**, written right after that part of the attempt is saved, with one item per section judged in it. So a run that is stopped, fails, or is left in the middle has exactly the sessions of the parts that are in `attempts.json`; a whole run of N requests makes N sessions with the same `when` minute. `ref` is `section-<N>`, `slides` the section's slides, `outcome` `right` / `partly` / `wrong` for `recalled` / `partly` / `missed`. Sections with status `none` or `title` make no item.

`outside` and `unreferenced` entries make no item. If the results file cannot be read or written, the attempt (or its part) stays saved, the line says so, and a run of several requests stops there.

For the `plan` module: count items by `lecture` and `slides`; do not count sessions as attempts.

### Not files

`ctx.local` holds:

- `mode`: the tab he last used anywhere;
- `draft:<course>/<lecture>`: the unfinished text of that lecture, `{ mode, topic, explain, blank }`, **saved on every keystroke** (no timer) and read back: if the computer does not keep it, a line under the box says so. One entry per lecture, removed when both texts are empty; opening another lecture never touches it. A text that was judged and saved is no longer a draft;
- `unlinked`: `true` when he ticked «Σύγκρινε και τις … διαφάνειες … που δεν αναφέρουν οι σημειώσεις σου».

«Κράτα» adds one line under «Με δυσκόλεψε» of the course's `learnings.md` through `ctx.keep({ section: 'hard' })`: `- (date) Μου έλειψε (topic or section) — point (σ. N)`, `Μου έλειψε — Η ενότητα «…» (σ. N)` for a whole section, or `Το είχα αλλιώς (topic) — Έγραψα: …. Η διαφάνεια γράφει: «…» (σ. N)` (with «Κατά το Claude, η διαφάνεια γράφει: …» when the words are not on the slide, and «Κατά το Claude, έγραψα: …» when the words are not in his text).

## Requests

| step | requests |
|---|---|
| «Σύγκρινε με τις διαφάνειές μου» | 1 |
| «Δες τι θυμήθηκα» | 1 when the sections' slides fit in one request, otherwise one per group of sections (at most 12 sections a request). The number is computed when the view opens, with room reserved for his text, and shown on the request line; ticking the slides outside his notes recomputes it before the press |

Everything else (opening the view, «Την τελευταία φορά», the past attempts, «Δες τη σύγκριση», «Κράτα», «Εξαγωγή», the Trash) makes no request.

Each request carries the app's common rules, the digest entries of the slides (text, figure description or caption, and, where the digest has a remark of whoever read the slide, the line «Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): …», which the task says is not text of the slide; an `unreadable` slide is not sent), his text between `<<<` and `>>>`, and the task with the exact JSON shape. No pictures are sent. A part of a multi-request run is told that it sees only a part of the lecture and is not asked for `outside`. The task asks for `slides_say` word for word in the slide's own language, and allows the answer «no points» for slides that are only a title or a picture. Since 2026-12-28 it also asks for:

- **points in Greek**: where the slide is in English, a Greek sentence with the slide's own term in brackets («… (overriding aorta)»), abbreviations as the slide writes them, no invented term. (Before, a point was to be worded «όπως το γράφει η διαφάνεια», which on English slides gave points half in English.) `slides_say` and the bracketed term are the two exceptions to «όλα στα ελληνικά»;
- **what a figure says, not how it is drawn**: the digest's description of a figure goes along as «Σχήμα: …»; colours, shapes, kinds of arrow and positions are not points, nor are bibliographic sources and logos; a branch of a diagram is one point;
- **`said` as his own phrase**, copied from his text, not a description of what he did; saying an English term in Greek or spelling out an abbreviation is neither wrong nor outside the slides;
- **a note that does not speak for slides it never saw**: when the request holds fewer slides than the lecture has, it says so («Εδώ έχεις 34 από τις 59 διαφάνειες της διάλεξης…») and the note may not say that his slides or his material lack something or say something else.

## The first real answers (2026-12-28)

Two real answers were read against the slides: «Εξήγησέ το» on «4. Παθοφυσιολογία» and «Λευκή σελίδα» on the whole trial lecture (Καρδιολογία, Διάλεξη 01). Both were accepted as they came (plain JSON, no fence), every point cited slides that were sent and that support it, the planted mistake and the planted slip were found with the slide's phrase word for word, the planted gap was found, nothing he had right was called wrong, and what was read of the radiographs of σ. 37 was their caption only. What they showed, and what was done:

| what the answer showed | where the fault was | what changed |
|---|---|---|
| the blood tests (σ. 35) and the drugs of chronic failure (σ. 44) listed as «Σου έλειψαν» in an explanation of the pathophysiology; «8. Διάγνωση» carrying σ. 14, 18, 19, 21 | the module: a section took every slide its notes mention, also in «↳ Επεξήγηση» lines | such lines are not counted (above) |
| «Έγραψες: Ανέλυσε συντομογραφίες που οι διαφάνειες δεν αναλύουν…», «Έγραψες: μορφίνη (στην οξεία).»: words he never wrote, shown as his | the prompt («τι είπε») and the view, which trusted `said` | the prompt asks for his own phrase; the view says «Κατά το Claude, έγραψες: …» for words that are not in his text |
| notes «οι διαφάνειές σου δεν γράφουν τίποτα για πρόγνωση», «δίνουν άλλα νούμερα», about figures he had recalled from σ. 11, a slide that is unreadable and so was not sent | the prompt never said that the request holds a part of the lecture | the prompt says how many slides it holds and what a note may not say; the view adds the line about slides that were not compared |
| points half in English («ο ασθενής μένει asymptomatic», «φέρνει secondary damage στην κοιλία») | the prompt: «διατυπωμένη όπως το γράφει η διαφάνεια» against «όλα στα ελληνικά» | points are asked for in Greek, the slide's term in brackets |
| fifteen «Σου έλειψαν» for five slides, among them «Μπλε κύκλοι…», «Διπλά βέλη συνδέουν…», «Διακεκομμένα βέλη συνδέουν…» | the prompt gave no rule for the description of a figure | how a figure is drawn is not a point |

The two answers are kept as fixtures of the scenarios `explain-10-real-explain` and `explain-11-real-blank` (module test host). They answered the prompts as they stood before these changes.

## Not verified here

**The changed prompts have not been answered by a real model.** Whether points now come in natural Greek with the right terms, whether the list of what he missed is shorter and free of drawing details, whether `said` now is his own phrase, and whether a note still speaks for slides it did not see are all unknown until a new real answer is read. The module's own checks (section slides, «Κατά το Claude, έγραψες», the line about slides not compared) do not depend on it.

Otherwise Claude is a script in the test host: how often `slides_say` really is word for word over many answers, how a run of several requests reads with real answers, and how the module behaves inside the installed app (including whether macOS dictation types into the box) are untested.

## Για τον οδηγό του φοιτητή

**Εξήγησέ το.** Ο καλύτερος τρόπος να δεις αν ξέρεις κάτι είναι να το πεις με δικά σου λόγια. Άνοιξε μια διάλεξη, διάλεξε «Εξήγησέ το», πάτα ένα θέμα (όλη τη διάλεξη ή μία ενότητα) και γράψε την εξήγησή σου χωρίς να κοιτάς τις σημειώσεις· αν προτιμάς, πες την με την υπαγόρευση του υπολογιστή σου. Με ένα πάτημα το Claude τη συγκρίνει μόνο με τις διαφάνειές σου και σου δείχνει τι είπες, τι σου έλειψε και τι δεν συμφωνεί με αυτές, κάθε σημείο με τη διαφάνειά του («σ. 14») για να την ανοίξεις δίπλα. Ό,τι έγραψες και δεν υπάρχει στις διαφάνειες δεν μετρά ως λάθος· εμφανίζεται χωριστά, και ό,τι προσθέτει το Claude μπαίνει κάτω από «Εκτός του υλικού σου:». Στη «Λευκή σελίδα» γράφεις, πριν ανοίξεις τις σημειώσεις, ό,τι θυμάσαι από όλη τη διάλεξη και βλέπεις ποιες ενότητες θυμήθηκες και ποιες όχι. Βαθμός δεν μπαίνει πουθενά. Οι προσπάθειές σου αποθηκεύονται: την επόμενη φορά που θα ανοίξεις τη διάλεξη θα βρεις, διπλωμένο, τι σου είχε λείψει την τελευταία φορά, και με το «Κράτα» στέλνεις ένα σημείο στο «Τι κρατάω» του μαθήματος. Στο κάτω μέρος, «Οι προσπάθειές σου σε αυτή τη διάλεξη» έχει τις τρεις πιο πρόσφατες κάθε θέματος, με ό,τι είχες γράψει και τη σύγκριση ξανά. Ό,τι γράφεις στο πλαίσιο φυλάγεται καθώς πληκτρολογείς, χωριστά για κάθε διάλεξη, ώστε να το βρεις αν κλείσεις πριν το συγκρίνεις. Οι τίτλοι των ενοτήτων μένουν διπλωμένοι μέχρι να τους ζητήσεις, για να μη σε βοηθούν στη «Λευκή σελίδα». Αν κάποια διαφάνεια δεν διαβάστηκε καλά όταν μπήκε η διάλεξη, δεν συγκρίνεται και σου λέει πόσες έμειναν έξω. Η «Λευκή σελίδα» σου λέει ποιες διαφάνειες συγκρίνει· αν οι σημειώσεις σου αφήνουν έξω διαφάνειες με περιεχόμενο, με ένα τικ συγκρίνονται κι αυτές. Πριν από κάθε πάτημα γράφει πόσα αιτήματα θα γίνουν στο Claude από τη συνδρομή σου, και με τη «Διακοπή» σταματάς όποτε θέλεις.
