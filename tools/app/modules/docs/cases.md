# cases («Περιστατικά»)

Module file: `tools/app/modules/cases.js`. Places: `home`, `course`, `lecture`. Hooks: `render`, `summary`.

Practice patient cases built on the slides of his lectures. He chooses one or more lectures (at a lecture's screen: that lecture); one request builds a complete constructed patient and saves it; he then works the case step by step, one request for each step he sends, at most 8 steps; the end is a debrief. Every case carries the label «Κατασκευασμένο περιστατικό εξάσκησης».

## Requests

| his press | requests | what is sent | common rules |
|---|---|---|---|
| «Φτιάξε περιστατικό» | 1 | the slides of the chosen lectures (each slide's own text, cut at 1 400 characters; the figure description, cut at 240 to 700; a film's caption; the mark «[με επιφύλαξη]» on a slide with no words of its own; the remark of whoever read a slide as «Σημείωση ανάγνωσης: …», cut at 160 characters; a slide that is `unreadable` is not sent at all), the titles of cases he already has, the JSON shape | no (`rules: false`): the patient must be invented, and the common rules say «Μην επινοείς». The prompt itself states: natural Greek (a term the slide writes in English or Latin is given by its established Greek term with the slide's own term in brackets; with no established Greek term it stays as the slide writes it; abbreviations stay); the patient is invented and is never advice for a real patient; diagnosis and management only from the slides, with a reference each; anything else with no reference; nothing about what the lecturer said |
| «Κάνε αυτό το βήμα» | 1 for each press | the hidden file of the case, the steps so far, what he asks / examines / orders and what he suspects. No slides | no (`rules: false`), for the same reason; the prompt states Greek, invented patient, no advice for a real patient, no lecturer claims, no slide references, findings and not the name of the diagnosis; every lab value with its reference range (a table «Εξέταση \| Τιμή \| Μονάδα \| Φυσιολογικές τιμές» for more than two) and no word on whether a value is abnormal |
| «Τελείωσα: σχολίασε τα βήματά μου» | 1 | the saved slide facts with their references, the careful approach, the hidden file, his steps, his diagnosis and plan, the JSON shape | yes |
| «Δες τη λύση χωρίς σχολιασμό» (asks «Ναι, δείξε τη λύση» / «Όχι ακόμη» first), opening, replaying, removing, «Κράτα», «Εξαγωγή», how it went, «Τι γράφουν οι ίδιες οι διαφάνειες» | 0 | — | — |

**The bound.** One attempt has at most 8 steps that count and never makes more than 12 requests in all: its steps, the requests that failed, were cut, were stopped or were answered with «Αυτό δεν είναι βήμα του περιστατικού», and the comment at the end (the twelfth is kept for the comment, so steps stop at 11). The count is the attempt's `asked`, written to `cases.json` **before** each request is sent; if that write fails, no request is made. The screen says before the first press: «…κάθε βήμα σου είναι 1 αίτημα (το πολύ 8 βήματα που μετρούν) και ο σχολιασμός στο τέλος 1 ακόμη. Ένα αίτημα που αποτυγχάνει ή κόβεται δεν μετρά ως βήμα και δεν ξαναγίνεται μόνο του· όλα μαζί, μια προσπάθεια δεν ξεπερνά ποτέ τα 12 αιτήματα.» Nothing is retried. No picture is ever sent or shown: imaging findings of the invented patient are text.

**While something runs.** While a case is being made the buttons of the saved cases and the lecture choices are off, and a line says why; while a case is on its way to the Trash a new one cannot be started. Inside a case, while a step or the comment runs, the other step, the attempt tabs and the solution are off. «Πίσω στα περιστατικά» during a request stops it, and the list says so.

## Speed (what was changed, and what is not known)

- The request that builds the case is streamed. The JSON asks for `title` and `opening` first; as soon as they have arrived they are shown (labelled, as text) under the button, so he reads the first picture of the patient while the hidden file and the slide part are still being written. The status line names the part being written. The raw answer and the hidden file are never shown.
- A smaller request: the notes about how each slide was read are replaced by one mark, long slide texts and figure descriptions are cut, the common rules are not sent. Measured in the test host (bytes of the whole request): lecture 02, 12 slides: 13 723 (was 19 611); lecture 01, 59 slides: 44 936 (was 69 069).
- A shorter answer is asked for: 3 to 5 sentences for the opening, 1 to 5 for each part of the file, at most 5 + 5 + 3 one-sentence items.
- An answer is no longer thrown away for one bad item (see below), so a second full wait is rarer.
- The comment at the end is streamed too (the status line counts the points written so far) and asks for at most 4 + 4 sentences.
- **Not measured:** how many seconds a real request takes before and after. The test host scripts Claude's answers, and nothing here has run in the installed app. Real answers of a model to the four requests were read and replayed once (see «Checked against a real model» below); how long they took to arrive was not recorded.

A lecture too long for one request (`ctx.limits().maxPromptBytes` minus 24 000): first every slide is sent shorter (text cut at 500, figure descriptions of non-film slides left out); if it still does not fit and one lecture is chosen, the slides from the first one on that fit are sent, the status line says which slides stay out, and the case keeps `cut` and shows «Χτίστηκε στις σ. 1–34 της Δ01: οι σ. 35–59 δεν χώρεσαν σε ένα αίτημα.» With several lectures he is told to choose fewer. If fewer than 3 slides would fit he is told to ask in the chat instead.

## What is checked in an answer before it is kept

**The case (JSON).** The shape. Then every reference is checked against the slides that were sent: the fields `lecture`/`slides`, references written inside a text («(σ. 3)», a Markdown link to a slide), and a slide named in plain words («όπως γράφει η διαφάνεια 3», «σ. 3»). A slide counts as full support when its digest entry has **words of its own**. A remark of whoever read the slide takes nothing away (INTERFACE.md 4.2). A slide that is `unreadable` (the digest records that it could not be read) is left out before the material is built: it is never sent, the case keeps how many were left out (`unread`) and says so in one line («1 διαφάνεια δεν διαβάστηκε καλά και έμεινε έξω.»).

- An item is "from his slides" (`refs` not empty) when at least one slide with words of its own carries it. Slides without words (a picture and its description) cited beside one are kept in `unsure` and shown after it, marked «(χωρίς δικό της κείμενο)».
- An item whose only slides have no words of their own gets `flag: "unsure"`; an item that names a lecture or a slide that is not there gets `flag: "missing"`; an item that names a slide that was left out as unreadable gets `flag: "unread"` («το Claude παρέπεμψε εδώ σε διαφάνεια που δεν διαβάστηκε καλά και δεν του είχε δοθεί»). A diagnosis, or a whole management, that rests on such a slide rejects the case with that reason. All three have `refs: []` and are shown under «Εκτός του υλικού σου:» with the reason, as plain text with no slide button.
- The part of an item after «Εκτός του υλικού σου:» (or «Μόνο AI, μη επιβεβαιωμένο:») is cut off and kept as an item of its own with no reference.
- **The case is not kept** when: the diagnosis has no cleanly read slide (none at all, only doubtful ones, or a slide that is not there); no management item has one; the patient is not complete (age, sex, history, examination, vitals, labs, imaging, course: the line says which were missing); there is no approach step or no opening.
- A title that names the diagnosis is replaced by the patient's sex and age («Άνδρας, 68 ετών»). An opening that seems to name it is kept and the case gets `spoiler: true` (a line on the case and in the list says so). "Names" is a comparison of word stems, so inflected forms count; it is a guess and therefore only ever marks.
- Labels of his material inside the invented patient («Εκτός του υλικού σου:») are removed; Markdown links become their words. Nothing else of a text is changed: a slide reference written inside it is dropped together with the space it leaves before the next mark, and the « · » a model puts between vital signs or lab values stays as written.

**A step (text, streamed).** Not empty, not cut at the length limit, not the line «Αυτό δεν είναι βήμα του περιστατικού…» (which costs the request but is not a step). Slide references and links in it are dropped; it is shown as Markdown with no link to any slide. A result that seems to name the diagnosis (stems again; unless he wrote it himself or the invented history carries it) is **kept**, counts as a step, and is saved with `named: true` and shown with a line that says so. It is not thrown away: he paid for it and has read it.

**The comment (JSON).** `well` and `missed` are lists of texts, at least one of them not empty, at most 6 each; `diagnosis` is exactly `right`, `partly` or `wrong`. Slide references in them are dropped. It is shown as «Γνώμη του Claude για τα βήματά σου (εκτός του υλικού σου)», with the headings «Τι έκανες καλά» and «Τι σου ξέφυγε».

**What the checks cannot do.** They cannot tell whether an item says what its slide says. So the box «Τι διδάσκουν οι διαφάνειές σου» states that the wording is Claude's, every reference opens the slide, and the fold «Τι γράφουν οι ίδιες οι διαφάνειες» shows, from his folder and with no request, the own words of every slide the case cites (up to 1 400 characters of each, as much as Claude was given; with its figure description and any reading problem).

## Checked against a real model (2026-12-28)

The four requests were captured in the test host on the whole trial lecture (`kardiologia/01-kardiaki-aneparkeia`, 55 of its 59 slides sent, 46 856 bytes for the case) and each was answered once by a model that saw only the text of the request. The request for the case is a true first request. The two steps and the comment embed the answers before them, and those were stand-ins written by hand, so the four real answers are not one conversation. The answers are kept, as they were written (without the newline at their end), in `cases-11-real-build.js` and `cases-12-real-steps-and-comment.js` of the test host.

| request | the module | read against the slides |
|---|---|---|
| the case | kept | the 12 items that cite slides (20 citations of 12 slides: σ. 15, 25, 27, 28, 33, 34, 35, 42, 43, 44, 51, 53) all cite real slides whose own words carry the item (σ. 15 and 27 were also checked on the slide pictures); the two approach steps that are general knowledge came with no slide and stand under «Εκτός του υλικού σου:»; title and opening do not name the diagnosis; the patient is consistent. Its slide items mixed English into Greek sentences |
| step 1 | kept | answers only what was asked, findings with no diagnosis, 90 words |
| step 2 | kept | ΗΚΓ and Α/α θώρακος as report text, ten lab values in a table, no diagnosis; a troponin value with no limit of its method |
| the comment | kept | four points and four about his own steps, the step that is general knowledge named as such, verdict `right`, no grade |

What was changed because of them:

- **Prompt of the case, rule 5.** It said «Οι αγγλικοί και λατινικοί όροι μένουν όπως τους γράφουν οι διαφάνειες», and the answer obeyed: «σε έδαφος Ischemic Cardiomyopathy μετά από Myocardial Infarction», «μειώνουν το preload and/or afterload», «αναζήτησε crackles, S3 gallop με ταχυκαρδία, jugular vein distention, pitting edema». It now asks for natural Greek with the slide's term in brackets, and never an invented Greek term (the rule of the workspace's `CLAUDE.md`). The course glossary is not sent.
- **Prompt of a step.** It asked for a table «Εξέταση | Τιμή | Μονάδα», and the answer gave «Τροπονίνη υψηλής ευαισθησίας 21 ng/L» twice: without the limit of the method he cannot tell whether that is raised, which was the very thing he had ordered it for. Each lab value now comes with its reference range, as a lab prints it, and with no word on whether it is abnormal. The range is general knowledge inside the invented patient: it is under the case's label like every other finding, and has no slide.
- **The module changed a text it should have kept.** The case wrote its vital signs and lab values with « · » between them; tidying after a removed slide reference glued every one of them to the word before it («mmHg· σφύξεις»), which reads as a Greek semicolon. Now only the space a removed reference leaves is tidied.
- **The fold «Τι γράφουν οι ίδιες οι διαφάνειες»** cut a slide's own words at 900 characters. The case rests «S3 gallop» and «ψυχρό, υγρό δέρμα» on σ. 34, whose own text is 1 076 characters with those words after the 900th. It now shows as much as Claude was given (1 400).

**Not tested against a real model:** the request for the case and the request for a step as they are now. The answers above were written for the older wording of both. The request for the comment did not change.

Not changed, and worth knowing: the diagnosis came as one long sentence (the syndrome, the underlying disease from σ. 15, the trigger from σ. 25). Each part has its slide. Whether a student who writes only the syndrome is then told `partly` is not known: the real comment was written against a short stand-in diagnosis. The guess «ίσως ονομάζει τη διάγνωση» marked none of the real texts; it would mark one sentence of plain findings that happens to hold three words of the diagnosis («…στα πνευμονικά πεδία, οίδημα κνημών, καρδιακοί τόνοι ρυθμικοί»), with a long or a short diagnosis alike.

## Data files

Both in `my/courses/<course>/practice/cases/`.

### `cases.json`, format `study-cases/1`

Written with `ctx.data.updateJson` only (the file is read at that moment; if the read fails nothing is written), and the changes of one view go one after the other, never two at once. A change is made to the attempt that was on screen when he pressed (found by its `no`; in older files by its place and `started`): if that attempt is gone or is no longer the current one, nothing is written and the line says so. A file that cannot be read, is not JSON, or has another `format` is reported and never written over; while it is in that state the module offers nothing that writes. Entries of `cases` that the module does not understand are left in the file untouched and are not listed. At most 40 cases (a new one waits until he removes one) and 5 attempts of each case. Fields marked "new" below are missing in files written before 2026-12-27; such files are read as they are.

```json
{
  "format": "study-cases/1",
  "course": "kardiologia",
  "updated": "2026-12-27",
  "cases": [
    {
      "id": "c-20261227-1000-1",
      "made": "2026-12-27",
      "lectures": ["02-therapeia-kardiakis-aneparkeias"],
      "title": "Άνδρας 68 ετών με δύσπνοια τη νύχτα",
      "opening": "Άνδρας 68 ετών προσέρχεται στα επείγοντα στις 03:00 με έντονη δύσπνοια που τον ξύπνησε. … ΑΠ 165/95 mmHg, σφύξεις 112/min, SpO2 88% στον αέρα.",
      "patient": { "age": "68 ετών", "sex": "άνδρας" },
      "file": {
        "history": "Υπέρταση από 15ετίας, έμφραγμα μυοκαρδίου πριν από 4 χρόνια. …",
        "exam": "Υγροί ρόγχοι αμφοτερόπλευρα έως το μέσο των πνευμονικών πεδίων. Τρίτος τόνος (S3). …",
        "vitals": "ΑΠ 165/95 mmHg, σφύξεις 112/min, αναπνοές 28/min, SpO2 88% στον αέρα, θερμοκρασία 36,6 °C.",
        "labs": "BNP 1.480 pg/mL, τροπονίνη υψηλής ευαισθησίας 18 ng/L, κρεατινίνη 1,3 mg/dL, …",
        "imaging": "ΗΚΓ: φλεβοκομβική ταχυκαρδία. Α/α θώρακος: καρδιομεγαλία, συμφόρηση των πυλών, γραμμές Kerley B.",
        "course": "Με καθιστή θέση, οξυγόνο, διουρητικό και νιτρώδη η δύσπνοια υποχωρεί μέσα σε 2 ώρες."
      },
      "spoiler": false,
      "diagnosis": { "text": "Οξεία καρδιακή ανεπάρκεια", "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2] }], "unsure": [], "flag": null },
      "approach": [
        { "text": "Ρωτάς για ορθόπνοια, νυχτερινή δύσπνοια και αν παίρνει την αγωγή του.", "refs": [], "unsure": [], "flag": null },
        { "text": "Βάζεις τον ασθενή σε καθιστή θέση και δίνεις οξυγόνο.", "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2] }], "unsure": [], "flag": null }
      ],
      "management": [
        { "text": "Διουρητικά, για να μειωθεί ο όγκος υγρών.", "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2] }], "unsure": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [1] }], "flag": null },
        { "text": "Παρακολούθηση της διούρησης με ουροκαθετήρα.", "refs": [], "unsure": [], "flag": null },
        { "text": "Μηχανική υποστήριξη της κυκλοφορίας.", "refs": [], "unsure": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [6] }], "flag": "unsure" }
      ],
      "points": [
        { "text": "Στη χρονία φάση η αγωγή αλλάζει: Β-αποκλειστές, α-ΜΕΑ, ανταγωνιστές αλδοστερόνης.", "refs": [{ "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [3] }], "unsure": [], "flag": null }
      ],
      "attempts": [
        {
          "no": 1,
          "started": "2026-12-27T10:00",
          "ended": "2026-12-27T10:25",
          "asked": 3,
          "steps": [
            { "ask": "Ρωτάω πώς κοιμάται και αν παίρνει τα φάρμακά του.", "suspect": "Καρδιακή αιτία;", "result": "Ο ασθενής λέει ότι κοιμάται με 3 μαξιλάρια …", "when": "2026-12-27T10:04" }
          ],
          "final": { "diagnosis": "Οξεία καρδιακή ανεπάρκεια", "plan": "Καθιστή θέση, οξυγόνο, διουρητικό." },
          "debrief": { "well": ["Ρώτησες νωρίς για ορθόπνοια."], "missed": ["Δεν εξέτασες τον ασθενή πριν ζητήσεις εξετάσεις."], "diagnosis": "right" },
          "self": "partly"
        }
      ]
    }
  ]
}
```

| field | meaning |
|---|---|
| `id` | `c-YYYYMMDD-HHMM-n`, unique in the file; the `ref` of the case in `results.json` |
| `made` | the day it was made (`ctx.today()`) |
| `lectures` | slugs of the lectures it was built on |
| `title`, `opening` | what he sees first. Invented. A title that named the diagnosis was replaced when the case was made |
| `patient` | new: `{ age, sex }` as texts, invented |
| `spoiler` | new: `true` when the opening seems to name the diagnosis; the case and the list say so |
| `cut` | new, only when the lecture did not fit in one request: `{ lecture, upTo, of }`: built on slides 1 to `upTo` of `of` |
| `file` | the invented patient, hidden until the attempt ends: `history`, `exam`, `vitals`, `labs`, `imaging`, `course` (texts, none empty in a case made from 2026-12-27 on). Sent to Claude at each step |
| `diagnosis` | `{ text, refs, unsure, flag }`; `refs` is never empty |
| `approach` | the steps of a careful approach, in order: `[{ text, refs, unsure, flag }]` |
| `management` | the management as his slides have it: `[{ text, refs, unsure, flag }]`; at least one item has `refs` |
| `points` | further points of his slides that the case shows: `[{ text, refs, unsure, flag }]` (may be empty) |
| `refs` | `[{ lecture: <slug>, slides: [n, …] }]`: slides that were sent and have words of their own, checked against the digest when the case was made. `[]` means the item is not from his material as far as the app can check: it is shown only under «Εκτός του υλικού σου:» |
| `unsure` | the same shape, for slides the item cited that have no words of their own. Never enough alone |
| `unread` (of the case) | optional: how many slides of the chosen lectures were left out as unreadable when the case was made (a whole number above zero) |
| `flag` | new: `null`, `"unsure"` (only doubtful slides were cited) or `"missing"` (a slide or lecture that is not there was cited). With a flag, `refs` is `[]` |
| `attempts` | oldest first; the last one is the current one. «Ξαναπαίξε από την αρχή» appends a new one, unless the current one is still empty (then it opens that one) |
| attempt `no` | new: its number in the case, never reused; what a change addresses. Attempts of older files get numbers the first time the case is replayed |
| attempt `asked` | new: how many requests the attempt has made, failed ones included; at most 12. Missing: the number of steps |
| attempt `started`, `ended` | `'YYYY-MM-DDTHH:MM'`; `ended` is `null` while it is open |
| attempt `steps` | `[{ ask, suspect, result, when, named? }]`: what he wrote, and the result as Markdown text (invented, no references). `named: true` when the result seems to name the diagnosis. At most 8 |
| attempt `final` | `{ diagnosis, plan }` in his words, or `null` |
| attempt `debrief` | `{ well: [text], missed: [text], diagnosis: 'right' \| 'partly' \| 'wrong' }`, Claude's opinion; `null` when he opened the solution without it |
| attempt `self` | `right`, `partly`, `wrong` or `null`: how he said it went (asked once) |

A case counts as "in progress" when its last attempt has steps and no `ended`; as finished when it has `ended`.

Removing a case («Αφαίρεση αυτού του περιστατικού»): the case is first written alone to `removed/<id>.json` (same format, one case, plus `"removed": "YYYY-MM-DD"`), that file is moved to the system Trash with `ctx.data.remove`, and only then the entry leaves `cases.json`. Normally nothing stays in `removed/`. If the copy cannot be written or moved to the Trash, the case stays in the list and the line says «Το περιστατικό δεν μπόρεσε να πάει στον Κάδο, γι’ αυτό έμεινε στη λίστα.»; the copy may then be left in `removed/` until the next removal of that case, which writes over it and moves it.

A sixth attempt: when a case has 5 attempts and he replays it, one attempt leaves: an empty one if there is one (no steps, nothing written at the end), otherwise the oldest. An attempt that is not empty is first written to `removed/<id>-attempt-<no>.json` (`{ format, course, removed, case, title, attempt }`) and moved to the Trash; if that fails no new attempt starts. The list and the debrief say which attempt will go **before** the press, and the case says which one went after it.

`ctx.local` also holds `draft` (`{ id, mark, ask, suspect, dx, plan }`): what he has typed in the open attempt and not sent, so that a step, or leaving and coming back, does not wipe it. It is cleared when the attempt ends.

### `results.json`, the shared results format (`study-results/1`, INTERFACE.md 7.2)

One session each time he says how a finished case went («Το ήξερα», «Περίπου», «Δεν το ήξερα»), through `ctx.shared.addSession`:

```json
{ "id": "s-2026-12-27-10-25-1", "module": "cases", "when": "2026-12-27T10:25", "kind": "case", "lecture": "02-therapeia-kardiakis-aneparkeias", "note": "c-20261227-1000-1#1",
  "items": [{ "ref": "c-20261227-1000-1", "lecture": "02-therapeia-kardiakis-aneparkeias", "slides": [2, 3], "outcome": "partly", "judged": "self" }] }
```

`lecture` is the case's lecture, or `null` for a case on several. There is one item for each lecture the case's diagnosis, management and points refer to, with those slides (`refs` only, not `unsure`); `ref` is the case id; `judged` is always `self` (Claude's verdict on the diagnosis is shown as its opinion and is not recorded here). `note` is `<case id>#<attempt no>` (for an attempt of an older file: its `started`): before a session is added the module looks for one with that note, so one attempt is one session even when the save of `self` in `cases.json` failed after the session was written; then the word already in the results stands and the screen says so.

### Other things it touches

- `learnings.md`, only on «Κράτα», through `ctx.keep` (section `answers`, title «Περιστατικό (κατασκευασμένο): …»): the diagnosis and the management items that a slide with words of its own carries, with those references. Items Claude added, items with a bad reference (a slide that is not there, or one left out as unreadable) and items that rest only on a slide without words are not kept.
- Downloads, only through the app's «Εξαγωγή» (`ctx.ui.exporter`): the finished case as one Markdown document.
- `ctx.local`: `open` (`{ course, id }`, the case he is working on, so that coming back opens it), `picked-<course>` (the lectures he had chosen) and `draft` (above).

## Keyboard

After every press that draws the view again, the keyboard stands on something of the new view: the title of the case (opening, making, replaying), the new result (a step), «Απολογισμός» (the comment, the solution), the line «Το σημείωσες εσύ…» (how it went), the tab he pressed, the case he came from or the line that says what happened (back in the list, after a removal). On the first drawing of the view nothing is focused: that is the app's to decide.

## Για τον οδηγό του φοιτητή

**Περιστατικά.** Διαλέγεις μία ή περισσότερες διαλέξεις και η εφαρμογή φτιάχνει έναν ασθενή πάνω σε όσα διδάσκουν οι διαφάνειές τους: ηλικία, φύλο, ιστορικό, συμπτώματα, ζωτικά σημεία, εργαστηριακά και ευρήματα απεικόνισης. Στην αρχή βλέπεις μόνο την πρώτη εικόνα. Σε κάθε βήμα γράφεις τι ρωτάς, τι εξετάζεις ή τι ζητάς, και αν θέλεις τι υποψιάζεσαι, και μαθαίνεις μόνο το αποτέλεσμα αυτού που διάλεξες. Όσο φτιάχνεται ο ασθενής, η πρώτη εικόνα του φαίνεται μόλις γραφτεί, για να τη διαβάζεις όσο ετοιμάζονται τα υπόλοιπα. Κάθε βήμα είναι ένα αίτημα στο Claude και γίνεται μόνο όταν το πατήσεις· ένα περιστατικό έχει το πολύ 8 βήματα που μετρούν, μια προσπάθεια δεν ξεπερνά ποτέ τα 12 αιτήματα (μαζί με όσα αποτύχουν) και το «Διακοπή» σταματά ό,τι τρέχει. Ό,τι έχεις γράψει και δεν έχεις στείλει μένει στη θέση του. Στο τέλος γράφεις τη διάγνωσή σου και τι θα έκανες, και βλέπεις τον απολογισμό: τη διάγνωση και την αντιμετώπιση όπως τις γράφουν οι διαφάνειές σου, με τη διαφάνεια δίπλα σε κάθε σημείο για να την ανοίξεις, μια προσεκτική προσέγγιση βήμα βήμα, και, αν το ζητήσεις, τη γνώμη του Claude για το τι έκανες καλά και τι σου ξέφυγε. Ό,τι δεν είναι από τις διαφάνειές σου φαίνεται χωριστά, κάτω από «Εκτός του υλικού σου:»· εκεί πηγαίνει και ό,τι το Claude στήριξε σε διαφάνεια που δεν υπάρχει ή που δεν διαβάστηκε καλά. Η διατύπωση στον απολογισμό είναι του Claude: με το «Τι γράφουν οι ίδιες οι διαφάνειες» βλέπεις δίπλα τα λόγια της κάθε διαφάνειας. Ο ασθενής είναι επινοημένος, γι’ αυτό κάθε περιστατικό γράφει «Κατασκευασμένο περιστατικό εξάσκησης» και τα στοιχεία του δεν έχουν παραπομπή· δεν είναι ποτέ συμβουλή για πραγματικό ασθενή. Τα περιστατικά αποθηκεύονται: τα ανοίγεις ξανά χωρίς κανένα αίτημα, συνεχίζεις όποιο άφησες στη μέση, ή το ξαναπαίζεις από την αρχή. Κρατιούνται 5 προσπάθειες για κάθε περιστατικό· πριν φύγει η παλαιότερη (στον Κάδο) η εφαρμογή σού το λέει. Το «Δες τη λύση χωρίς σχολιασμό» σε ρωτά πρώτα, γιατί κλείνει την προσπάθεια.
