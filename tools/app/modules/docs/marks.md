# marks: «Από το αμφιθέατρο»

His own marks from class on the slides of a lecture. Module file: `tools/app/modules/marks.js`. Entirely local: the module never asks Claude.

## The data file

One file per course, and no other:

```
my/courses/<course>/practice/marks/marks.json
```

It is the shared format `study-marks/1` of `INTERFACE.md` section 7.3, written as two-space JSON. The file does not exist until he marks something. (`photos/` of the interface's table is not written by this version: pictures from the lecture hall are not part of this module's specification.)

```json
{
  "format": "study-marks/1",
  "course": "kardiologia",
  "updated": "2026-12-28",
  "marks": [
    { "lecture": "02-therapeia-kardiakis-aneparkeias", "slide": 2, "kind": "sos", "note": "", "when": "2026-12-27" },
    { "lecture": "02-therapeia-kardiakis-aneparkeias", "slide": 2, "kind": "unclear", "note": "", "when": "2026-12-27" },
    { "lecture": "02-therapeia-kardiakis-aneparkeias", "slide": 2, "kind": "said", "note": "τα οπιοειδή με προσοχή, το είπε δύο φορές", "when": "2026-12-27" },
    { "lecture": "01-kardiaki-aneparkeia", "slide": 31, "kind": "skip", "note": "", "when": "2026-12-28" }
  ]
}
```

| field | meaning |
|---|---|
| `format` | always `"study-marks/1"` |
| `course` | the course's slug (its folder name) |
| `updated` | `YYYY-MM-DD`, his local date of the last change |
| `marks` | the entries, in the order they were first made; a slide's entries stay together |
| `marks[].lecture` | the lecture's slug (`nn-slug`) |
| `marks[].slide` | the slide's number, from 1 |
| `marks[].kind` | `sos`, `skip`, `unclear` or `said` (below) |
| `marks[].note` | a text on one line; `""` for `sos`, `skip`, `unclear`; his own words for `said` (the field stops typing at 300 characters) |
| `marks[].when` | `YYYY-MM-DD`, the day this entry was made or its note last changed |

What each kind is and how it is shown:

| `kind` | control in the app | when the entry exists |
|---|---|---|
| `sos` | the button «SOS» | while the button is on |
| `skip` | the button «Εκτός ύλης» | while the button is on |
| `unclear` | the button «Δεν το κατάλαβα» | while the button is on |
| `said` | the line «Δική μου σημείωση» | while the line is not empty; one entry for a slide |

At most one entry for each lecture, slide and kind.

These labels are the ones the student sees, and since interface version 2 they are the labels of `INTERFACE.md` section 7.3 as well: «SOS», «Εκτός ύλης», «Δεν το κατάλαβα», «Δική μου σημείωση». A module that shows a mark uses these words, so that the same mark has one name everywhere.

### How it is written

- Every change is one step: read the file at that moment, change the entries of one slide, write the file (`ctx.data.updateJson`). Writes from the module's views are queued, in the order of his presses.
- A press on a mark turns it to the opposite of what he last asked for, not of what the file said when the screen was drawn, so two presses that come before the first save has answered are on and then off. His line is compared with the last text sent, so a line he changes again at once is saved as he left it. The button shows what he asked for at once and goes back, with the error line, if the save fails.
- His line is saved when he presses Enter, when he leaves the field, 1.5 seconds after his last keystroke, and when the view closes with the line still unsaved. The pause is there so that a line is on disk before he moves on or closes the app; it follows his typing and is never repeated by itself.
- Everything else in the file is written back as it was read: the entries of other slides, entries that are not in the format (an unknown `kind`, a bad date), and top-level fields this version does not know.
- A file that cannot be read, is not JSON, or does not have `format: "study-marks/1"` with a `marks` list is never written. He sees one line («Το αρχείο «marks.json» δεν διαβάστηκε, γι’ αυτό δεν άλλαξε τίποτα.») and the controls do not change state. Nothing is tried again by itself.
- A note found on an entry of another kind (as in the interface's example, a `sos` with a note) is read as part of the slide's note. When he turns that mark off, or changes the slide's line, the text moves into the slide's `said` entry; his words are never dropped.
- A mark whose lecture folder is gone, or whose slide number the lecture does not have, stays in the file. In the course view, in the lecture view and in the export it is shown as plain words with a line that says so («Δεν υπάρχει τέτοια διαφάνεια σε αυτή τη διάλεξη.», «Αυτή η διάλεξη δεν υπάρχει πια στον φάκελό σου.»), never as a reference that opens nothing.

### A line that could not be saved after its view closed

When he types a line and moves on (opens the next slide, closes the slide, leaves the list), the save may come back after the view that could have shown its error is gone. Such a line is not dropped:

- it is kept in the module's memory and in `ctx.local` under `unsaved` (`[{ course, lecture, n, text }]`, at most 20), so that it also outlives the app being closed;
- every screen of the module for that course (the slide panel of any slide, the course view, the lecture view) shows it at the top in a caution box: «Μια σημείωσή σου δεν αποθηκεύτηκε στο αρχείο. Δεν χάθηκε, είναι εδώ:», the slide it belongs to, the line under «Δική μου σημείωση:», and the buttons «Αποθήκευση τώρα» and «Δεν τη θέλω πια»;
- the card line (`summary`) and the module's home view add «1 σημείωση που δεν αποθηκεύτηκε»;
- nothing is tried again by itself. «Αποθήκευση τώρα» writes it as the slide's note; if the slide has got another note meanwhile, the kept line is added after it («… · …») and replaces nothing.

A line whose save fails while its field is still on screen stays in the field with the error line under it, as before. An emptied line whose save fails after leaving is not kept: the note is then still in the file. A press on a mark whose save fails after leaving is not kept either: the button shows the true state when he comes back.

For the integrator: the save that starts when the view closes uses the `ctx` of the view that is closing. `study-ctx.js` lets `ctx.data` write then; if the app ever refuses writes after leaving, that save fails and the line follows the path above instead of being lost. After he closes a slide with no screen of the module open, the module has nowhere to say that a save failed until one of its screens or its card is next drawn; the interface has no way to say a line outside the module's own element.

### Reading it from another module

Use the interface's function:

```js
const marks = (await ctx.shared.marks(course)).filter(m => m.lecture === lecture);   // [] when he has marked nothing
const sos = new Set(marks.filter(m => m.kind === 'sos').map(m => m.slide));
```

The same, folded to one object for each marked slide in the order of the slides, is a small function on this module's object. It takes the caller's own `ctx`, only reads, and gives the note exactly as this module shows it (a note standing on an entry of another kind included). A module must work without it, so fall back to the lines above when `marks` is not installed:

```js
const marksModule = window.StudyModules.find(m => m.id === 'marks');
const list = marksModule ? await marksModule.marksOf(ctx, course, lecture) : [];
// [{ slide: 2, sos: true, skip: false, unclear: true, note: 'τα οπιοειδή με προσοχή' }, …]
```

`ctx.shared.marks` resolves `[]` when the file is missing, drops entries that are not in the format, and rejects (`unreadable`, `malformed`) when the file is there but cannot be used: show `e.said` and go on without marks.

A mark is his own record. Show it as his («το σημείωσες εσύ», «Δική μου σημείωση»), never as something the app knows about the lecturer or the exam. If marks go into a request to Claude, only as «ο φοιτητής έχει σημειώσει αυτές τις διαφάνειες», and the text of a `said` note only as his note, never as what the lecturer said.

### Small state outside the file

`ctx.local` key `show`: `"all"` or `"marked"`, which rows the lecture view shows. Not data.

`ctx.local` key `unsaved`: the lines that could not be saved after their view closed (above). A safety copy, removed as soon as he saves the line or lets it go; the truth is always `marks.json`.

## Where it appears

- **Slide panel** (`slidePanel`): under the bar of an open slide of a lecture, the three buttons and the line for that slide, labelled «Δική μου σημείωση». The field grows with the text up to five lines and then scrolls, so that the picture keeps its room. `slide.n` may be a number or a number as text; anything that is not a whole number from 1 gets no controls.
- **Course** (`render` at `course`): the lists «SOS», «Δεν το κατάλαβα», «Οι σημειώσεις μου», «Εκτός ύλης», each item with a slide reference that opens the slide, the slide's own first words as its name (a remark of whoever read the slide, in brackets or parentheses in the digest, is never shown as the name) and his note whole under «Δική μου σημείωση:»; «Εξαγωγή» of the lists; a card for each lecture. A digest that is there but cannot be read is said in one line above the lists, with the lectures whose slides are shown without names.
- **Lecture** (`render` at `lecture`): one row for each slide with the same three buttons and the line, with its visible label «Δική μου σημείωση» and a field that grows so that the whole note can be read; «Όλες οι διαφάνειες» / «Όσες σημείωσα».
- **Home** (`render` at `home`): a card for each course.
- **Card line** (`summary`): «2 SOS · 1 που δεν κατάλαβες · 3 σημειώσεις · 1 εκτός ύλης», the number of slides that carry each, and «1 σημείωση που δεν αποθηκεύτηκε» when a line waits; no line when there is nothing. At home the line goes through `ctx.text.cardLine`: it names the course when the marks are of one course («Καρδιολογία: 2 SOS · …») and counts the courses when they are of several.

## For the student's guide

**Από το αμφιθέατρο.** Εδώ κρατάς ό,τι σημειώνεις εσύ την ώρα του μαθήματος, πάνω στις διαφάνειες. Άνοιξε μια διαφάνεια και πάτα «SOS», «Εκτός ύλης» ή «Δεν το κατάλαβα»· ξαναπάτα για να το βγάλεις. Στη γραμμή «Δική μου σημείωση» γράφεις με δικά σου λόγια τι ειπώθηκε και πατάς Enter· αποθηκεύεται και μόνη της λίγο αφού σταματήσεις να γράφεις. Όλα αποθηκεύονται αμέσως στον φάκελό σου. Αν κάποια φορά μια σημείωση δεν μπορέσει να αποθηκευτεί, δεν χάνεται: θα τη δεις σε ένα πλαίσιο με τα κουμπιά «Αποθήκευση τώρα» και «Δεν τη θέλω πια». Στη σελίδα του μαθήματος βλέπεις μαζεμένα όλα τα SOS, όσα δεν κατάλαβες και όλες τις σημειώσεις σου, και με ένα πάτημα ανοίγει η διαφάνεια. Από τη σελίδα μιας διάλεξης σημειώνεις πολλές διαφάνειες στη σειρά, χωρίς να τις ανοίγεις μία μία. Αυτά είναι δικά σου σημάδια: η εφαρμογή δεν ξέρει τι είπε ο διδάσκων και δεν τα συμπληρώνει ούτε τα αλλάζει, και εδώ δεν γίνεται κανένα αίτημα στο Claude.
