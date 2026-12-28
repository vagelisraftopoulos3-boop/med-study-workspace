# Wiring the nine modules into the study app

**State in version 1.4 of the workspace (2026-12-28): the nine modules are wired into the app.** This file was written on 2026-12-27 as instructions for the agent who would then edit the one-file app, `tools/app/index.html`, and paste the modules into it. Version 1.4 wired them in another way: the app's page became a small shell that loads the app's code from the study folder, so nothing was pasted or inlined, and the app's own screens were not edited but extended through registries. Section 0 below says where each thing now is. Sections 1 to 13 are kept as they were written, because they record what was tested, what each module reads and writes, and what is still open; where a sentence of theirs is no longer true, a note that starts with **1.4:** says so.

History of this file: written 2026-12-27, after the nine modules were checked as one set in the module test host, and revised the same day after the owner of the app decided the open points the module team had left: **the interface is now version 2** (section 12 says what that changed; section 9 lists only what is still open). On 2026-12-28 eight modules were changed after a first trial with a real model: **section 13** says what changed, what is still untested, and which numbers of the sections before it are no longer right.

Read with it: `INTERFACE.md` (the contract; section 10 is the short form of this file), `docs/<id>.md` (one per module: its data formats, its requests, and a Greek paragraph for the student's guide), `module-harness/README.md` (how to run the tests).

Contents: 0 Where it all is in 1.4 · 1 What is ready · 2 The steps, in order · 3 Where each module appears · 4 Every ctx function and what implements it · 5 Data files · 6 Who reads whose file · 7 Things in the app that will collide unless changed · 8 Capabilities to declare · 9 What the module authors asked for: decided, and still open · 10 What no test here could cover · 11 What was changed in the check of the set · 12 What the owner's decisions changed (interface version 2) · 13 After the real-model trial

---

## 0. Where it all is in 1.4

| what this file asked for | how 1.4 did it | where |
|---|---|---|
| step 1: the code in the page | not in the page. `study-ctx.js` and the nine module files are in the study folder and are listed in `tools/app/app.json` as scripts of their own with `"after": "start"`: the shell runs them after the first screen, `study-ctx.js` first, then the modules in the order of their cards. No copy to compare, no size added to anything that is published; a changed module reaches him with an ordinary update | `tools/app/study-ctx.js` (moved from `module-harness/host/`, which no longer has a copy), `tools/app/modules/*.js`, `tools/app/app.json` |
| step 2: the backend object | written, all members; the three that were "to write" are `download` → `saveDownload` (cut out of `saveExport`), `go` → `Study.open('module', target)` or `show(…)`, `report` → `console.error` and a record in `Study.failed` | `tools/app/practice.js` |
| step 3: the module screen | a registered screen, `Study.screens.add({ id: 'module', dock: false, drops: false, … })`, opened with `Study.open('module', { id, kind, course, lecture, args })`. There is no `state.module` and no `openModule`: the core has `state.screen = { id, args }` for any registered screen and leaves it on every change of screen. A module view is **not** reopened after a restart (open point 1 of section 9, decided) | `tools/app/practice.js`; the registry is `window.Study` in `tools/app/ext.js` |
| step 4: the ways in | Home: **one** card «Εξάσκηση» after the courses (slot `home`), drawn only when some course has a lecture; it opens the hub, a screen `practice` with one card for each module. A course: the tab «Εξάσκηση» after «Διαλέξεις» (`Study.tabs.add`). A lecture: the button «Εξάσκηση» with its list, in the top bar (slot `lecture.bar`), in classes of its own (`.pmenu`, `.pmenu-list`), not `.pop`. Card lines from a quiet ctx, filled in after the cards are drawn | `tools/app/practice.js` |
| step 5: the slide panel | `#slide-extra` is in `app.html`; the slot `slide.panel` is filled from `openSlide` for a slide of a lecture, in the installed app | `tools/app/app.html`, `ext.js`, `practice.js` |
| step 6 and section 7: what must give way | 7.1 arrow keys: the document's `keydown` handler returns when `e.defaultPrevented` or when the target is inside `[data-own-keys]` (not for everything inside `.m-view`: after a press on a mark, ← → and Escape must still work on the slide). 7.2 dropped files: `drops: false` on the module screen. 7.3 the refresh on return: the module screen holds it, always, and it runs once when he leaves. 7.4 the chat bar: `dock: false` on the module screen and on the hub. 7.6 the stylesheet: the test host now serves the app's real `tools/app/app.css`, not a snapshot | `tools/app/core-*.js`, `ext.js`, `practice.js`; `module-harness/lib/server.js` |
| step 7: files of the workspace | done: `docs/formats.md` ("my/courses/<course>/practice/", with the digest's two lines and the labels of the marks), `CLAUDE.md` ("Practice in the app"), `docs/guide-el.md` («Εξάσκηση»), the `app` skill. `MANIFEST` needed no new line | the workspace's documents |
| step 8: tests of the app | `app-harness/scenarios/4*-practice-*`, through the real loader; the copy check of step 1 has nothing left to check | `app-harness/` |
| section 8: capabilities | unchanged: `sample` with images, and `desktop`. Nothing declared for the microphone | the `app` skill, step 3 |
| an addition of his that is a module | new in 1.4: `StudyCtx.create` also accepts an id of the form `x-<name>` (`INTERFACE.md`, section 1), the one edit made to `study-ctx.js` when it moved | `tools/app/study-ctx.js`, `docs/addons.md` |

Two rules follow from the way the files are loaded, for whoever changes a module: a module can name nothing of the app's own script (it runs as a script of its own, after the app; only `window.StudyModules` and its `ctx` exist for it), and it runs nothing at load but its one `push`.

## 1. What is ready

| file | what |
|---|---|
| `tools/app/study-ctx.js` | builds `ctx` on a `backend` object; defines `window.StudyCtx` (`StudyCtx.version` is `2`). **1.4:** this is its one home (it was `module-harness/host/study-ctx.js`, 765 lines, 59 267 bytes, to be pasted into the app); it moved with one edit, the form of id that `create` accepts |
| `modules/quiz.js`, `cards.js`, `explain.js`, `papers.js`, `cover.js`, `plan.js`, `cases.js`, `oral.js`, `marks.js` | the nine modules; each registers one object in `window.StudyModules` and adds no other global name |
| `modules/example.js` | the test module of the interface. **Not for the app** |
| `modules/docs/<id>.md` | per module: files, formats with examples, requests, and «Για τον οδηγό του φοιτητή» |
| `module-harness/scenarios/` | 95 scenarios: 87 of the modules, 4 of the host, 4 of the set (`set-01` … `set-04`) |
| `module-harness/fixtures/` | the study folder every scenario starts from. Its two digests now hold both forms a digest can have, and in each a slide that could not be read beside slides that carry only a remark (section 12) |

Test result, 2026-12-27. Before the edits of section 11, everything that existed then in one process: 84 scenarios, 4 356 assertions, 0 failed. After the edits, everything twice, in four processes side by side: 88 scenarios, 4 487 assertions, 0 failed, both times. After the owner's decisions (section 12), everything in four processes side by side: **95 scenarios, 4 702 assertions, 0 failed** (and the same in one process).

```sh
cd ".../scratch-2026-12-26-76bc93/module-harness"
/opt/homebrew/bin/node run.js set          # the four scenarios of the set
/opt/homebrew/bin/node run.js              # everything in one process: 7 min 49 s measured here (84 scenarios)
# everything in 2 min 23 s measured here (95 scenarios): one process for each prefix, four at a time (each run has its own server and Chrome)
printf '%s\n' quiz cases papers plan cover explain oral cards marks set example | xargs -P 4 -n 1 /opt/homebrew/bin/node run.js
```

What the four scenarios of the set show, with every file written by pressing the buttons of the module that owns it:

- `set-01-together`: nine ids, the fixed titles, places, hooks; no global name added to the page; one stylesheet each, every rule under `.m-<id>`; every element id in a view starts with `m-<id>-`; all 26 views (9 home, 9 course, 8 lecture) open with a heading; the slide panel holds one area (marks); nothing asked, nothing written by looking.
- `set-02-narrow-empty-noclaude`: all 26 views at 820 wide without sideways overflow; an unread lecture, a course with no lectures and a course that is gone give the same sentence in every module; without Claude no button that would ask can be pressed.
- `set-03-marks-results-exams`: marks (slide panel) → quiz, cards, oral (the «Εκτός ύλης» slide is never sent or asked; the SOS slide is named only as his own mark, and its question comes first in the new quiz); quiz and cards results → plan; marks → plan; plan's oral exam → the card of «Προφορικά»; each module wrote only its own folder; card lines are plain facts, and at home each names its course.
- `set-04-papers-to-quiz-and-plan`: papers (pasted text, split locally, matched with 1 request) → quiz (the button of papers says «με τις 3 ερωτήσεις», and the quiz that starts is exactly those three, with no request and no invented key) → plan (count of past-paper questions per lecture).

## 2. The steps, in order

**1.4:** all eight steps are done, in the way section 0 says. They are kept as written: step 1 in particular (pasting ten script blocks into `index.html`, the sizes that followed, the copy check) describes a way that was **not** taken, and the "alternative, not tried" under it is close to what was built.

Do them in this order; each can be checked before the next.

**Step 1. Put the code in the page.** (**1.4:** not done this way, and nothing below in this step describes the app as it is: the published page is a small shell, and the ten files are loaded from the study folder. Section 0, first row.) The installed app is one published file (`index.html`, manifest `{"permissions": ["full-access"]}`, capabilities `sample` with images and `desktop`; `.claude/skills/app/SKILL.md` section 3). So:

1. After the two vendor `<script src>` tags (marked, DOMPurify) and **before** the app's own `<script>` (it ends by calling `start()`, which draws the first screen), add ten script blocks in this order: `study-ctx.js`, then `quiz`, `cards`, `explain`, `papers`, `cover`, `plan`, `cases`, `oral`, `marks`. The order of the modules is the order of their cards. Mark each block so that a copy can be compared with its source: `<script data-module="quiz">…</script>`, `<script data-module="study-ctx">…</script>`.
2. Paste each file whole and unchanged. None of the ten contains `</script`, `<script` or `<!--` (checked), so they can be inlined as they are. Each is an IIFE in strict mode.
3. The ten files are 866 182 bytes together (846 KB); `index.html` goes from about 483 KB to about 1.33 MB. Consequences: the `app` skill tells Claude to read the whole file before publishing (it says «about 480 KB in some 5,300 lines»: change that sentence and the time it warns about), and every publish makes the installed app ask for file access again, so publish once with all nine.
4. The files in `tools/app/modules/` stay the source: a later change is made there, tested in `module-harness`, and pasted again. Add a check to `app-harness` (or a small script) that the text of every `data-module` block equals its file.

*Alternative, not tried:* if the publishing tool accepts several files for one page, `study-ctx.js` and `modules/<id>.js` could be served beside `index.html` and loaded with `<script src>`. That would keep `index.html` at its size. It needs the `app` skill («with nothing else beside it»), `MANIFEST` and the app harness changed, and it must be seen working in the installed desktop app before anyone relies on it. `INTERFACE.md` assumes inlining.

**Step 2. The backend object.** One object `moduleBackend`, section 4 below. Three members are new code: `download`, `go`, `report`. Everything else is an existing function.

**Step 3. The module screen.** `state.module = { id, kind, course, lecture, args } | null`.

- In `render()`, first thing when `state.module` is set and `state.mode === 'folder'`: clear `#view` and `#bar-slot`; set the crumb (course title · «Διάλεξη nn» · module title) and a way back that names where he goes (the course, the lecture, or «Όλα τα μαθήματα»), as the app's other screens do; append `<div class="m-view m-<id>">`; `made = StudyCtx.create(moduleBackend, mod, {})`; call `mod.render(box, made.ctx, { kind, course: course || null, lecture: lecture || null, args: args || {} })` inside `try`/`catch` and with a `.catch`, both of which show «Αυτό το κομμάτι δεν άνοιξε. Δοκίμασε ξανά.» in the box.
- `openModule(target)`: `leaveModule()`, `savePlace()`, set `state.module`, `render()`. `leaveModule()`: `made.leave()`, `made = null`. **Every** change of screen calls `leaveModule()` and sets `state.module = null` first: `show()`, `reload()` / `reloadNow()`, the search (`find`), «Πώς θέλω τις σημειώσεις μου», the film screen, `refreshOnReturn()` when it redraws.
- An unknown module id, or a place the module does not list: show the place itself instead (the host records an error; the app should just not offer it).
- `savePlace()` / «Συνέχισε»: do not store a module view as a lecture place. If it is to reopen after a restart, add `module` to what `hot.snapshot` and `restore` keep; modules cope with either (they redraw from their files, and quiz, explain, cases and oral reopen what was in the middle).

**Step 4. The ways in** (folder mode only; the iPad reader shows none of this).

- **Home:** `<h2 class="sec">Εξάσκηση</h2>` and a `div.cards` with one `button.card` (`<b>` title, `<span>` line) for each module whose `places` has `home`: all nine. Nine cards are four and a half rows: at 1280 x 800 they push «Μαθήματα» under the fold (`set-01-together-home-*.png`). Put «Εξάσκηση» **after** the courses, or as one compact row; this is a design decision for the app's owner.
- **A course:** one more tab «Εξάσκηση» in `TABS` (after «Διαλέξεις»), drawn only in folder mode, with the nine cards.
- **A lecture:** in `#bar-slot`, one button «Εξάσκηση» that opens a menu of the eight modules whose `places` has `lecture` (all but `plan`). The lecture must be in the library (`l` found); offer the menu also for a lecture without a digest: every module says «Αυτή η διάλεξη δεν έχει διαβαστεί ακόμη, γι’ αυτό δεν υπάρχει υλικό για εξάσκηση.» there.
- **The line on a card:** `const s = StudyCtx.create(moduleBackend, mod, { quiet: true })`, `mod.summary(s.ctx, place).then(r => { if (r && typeof r.text === 'string' && line.isConnected) line.textContent = r.text; }).catch(() => {})`, and `s.leave()` when the screen changes. Lines are read from files on every draw of home and of the «Εξάσκηση» tab: nine modules times the courses. If home becomes slow with many courses, draw the cards first and fill the lines after.

**Step 5. The slide panel.** Add `<div id="slide-extra"></div>` between `.slidebar` (and `#slide-where`) and `.slidebody`. In `openSlide(path, label)`, after the title is set: leave the contexts of the previous slide and empty the area; when `slideLecture(path)` finds a lecture and the file is `pNNN.<ext>` of its `slides/` folder, and `state.mode === 'folder'`, then for each module with a `slidePanel` hook (today only `marks`) append `<div class="m-panel m-<id>">`, make a ctx, call `mod.slidePanel(box, ctx, { course, lecture, n })` with `n` a number. `closeSlide()` leaves them and empties the area. `stepSlide()` already goes through `openSlide`, so ‹ and › redraw the area. A page of a book, a film and a picture of a module get no area. The area must not take the picture's room: marks draws three buttons and a one-line field that grows to five lines.

**Step 6. What must give way while a module is on screen** (section 7 has the reasons): hide the chat bar; make the window's `drop` and the document's arrow-key handler ignore the module's view; keep `refreshOnReturn()` from redrawing under a running job.

**Step 7. Files of the workspace.**

- `docs/formats.md`: `my/courses/<course>/practice/<id>/` with the table of section 5 below, the four shared formats of `INTERFACE.md` section 7 (the labels of the marks are «SOS», «Εκτός ύλης», «Δεν το κατάλαβα», «Δική μου σημείωση»), and each module's own formats from `docs/<id>.md`. In its digest entry, say what the modules do with the two lines (`INTERFACE.md` 4.2): a slide with anything under `problems` is left out of practice as unreadable, a remark under `remarks` never is; so a remark written under `problems` costs him that slide. Its line «What the app never writes: … anything under `books/` or `practice/`» becomes false: the app now writes `practice/<id>/` (and only there, plus `learnings.md` through «Κράτα» and Downloads).
- `CLAUDE.md`: «Practice files are not in the app, so for those give only the link» is no longer true; the chat skills `quiz`, `cards`, `oral` keep writing `practice/quiz-….md` and `practice/cards-….tsv` beside the module folders and belong to no module. Say that the chat may read `practice/marks/marks.json` and `practice/plan/exams.json` and never writes any `practice/<id>/` file.
- `docs/guide-el.md`: the nine Greek paragraphs at the end of `docs/<id>.md` («Για τον οδηγό του φοιτητή»; in `marks.md` the heading is «For the student's guide»).
- `.claude/skills/app/SKILL.md`: the size of the file to read before publishing; any new capability (section 8).
- `MANIFEST`, `CHANGELOG.md`, `VERSION`: as for any change of the app.

**Step 8. Tests of the app.** `app-harness/` gets one scenario for each module that opens it from each place in the real page, one for the slide panel, one for the way back and `leave()`, and the copy check of step 1. The detailed tests stay in `module-harness/`.

## 3. Where each module appears

| id | title | home | course | lecture | card line (`summary`) | slide panel | asks Claude |
|---|---|---|---|---|---|---|---|
| `quiz` | Κουίζ | list of courses | make, take, results | the same, lecture chosen | waits: «1 κουίζ που δεν έχεις τελειώσει»; else last: «Τελευταίο κουίζ 27/12/2026: 2 λάθος» | — | yes |
| `cards` | Κάρτες | list of courses | deck of the course | deck of the lecture | waits: «3 κάρτες για σήμερα» / «Καμία κάρτα για σήμερα» | — | yes |
| `explain` | Εξήγησέ το | list of courses | list of lectures | explain / blank page | last: «2 προσπάθειες · τελευταία στις …» | — | yes |
| `papers` | Παλιά θέματα | list of courses | papers, questions, matching | questions of that lecture | what there is: «2 σετ θεμάτων · 12 ερωτήσεις» | — | yes |
| `cover` | Κρύψε και θυμήσου | list of courses | list of lectures | figures, tables, from memory | what he prepared: «Κουτιά σε 2 εικόνες · 1 πίνακας που έχεις γεμίσει» | — | optional (box positions) |
| `plan` | Πλάνο και συνδέσεις | all courses | that course | not offered | waits: «Εξέταση σε 32 ημέρες · σήμερα: Διάλεξη 02» (the nearest exam) | — | optional (explain a connection) |
| `cases` | Περιστατικά | list of courses | cases of the course | cases of the lecture | what there is and what waits: «2 περιστατικά · 1 σε εξέλιξη» | — | yes |
| `oral` | Προφορικά | list of courses | exam on chosen lectures | exam on that lecture | waits: «1 εξέταση στη μέση», then «Προφορική εξέταση σε 32 ημέρες»; else last: «Τελευταία εξέταση: …» | — | yes |
| `marks` | Από το αμφιθέατρο | list of courses | his marks, by kind | every slide with its marks | what he marked: «1 SOS · 1 εκτός ύλης» | **yes** | never |

All nine lines follow one pattern (`INTERFACE.md`, section 3): what waits, or else what he did last or what there is; on a course's card the line as above; at home the same line over all his courses, built with `ctx.text.cardLine`, which names the course when the line is about one («Καρδιολογία: 3 κάρτες για σήμερα», «Καρδιολογία: τελευταίο κουίζ 27/12/2026: 2 λάθος») and counts the courses when it adds up several («5 κάρτες για σήμερα · σε 2 μαθήματα»). `cover` and `oral` have a line at home too. No line counts what he "owes".

Deep links the modules accept (`ctx.go` / `place.args`): `quiz` `{ quiz: '<quiz id>' }`, `{ from: 'papers' }` (the tick for past papers), **`{ only: [question ids], from?: 'papers', at?: text }`** (a quiz of exactly those questions, started when the view opens: `docs/quiz.md`, "A link that names its questions"); `papers` `{ tab: 'papers' | 'questions' | … }`; `plan` `{ tab: 'plan' | 'links' }`; `explain` `{ mode }`; `cover` `{ mode, slide }`. `papers` links into `quiz` with `only`; no module needs another to be installed. **For `openModule`:** `args` must reach `place.args` as they were given, the list of ids included, and a redraw of the same screen (the refresh on focus, «Συνέχισε» after a restart) must pass the same `args` again: the quiz then continues the quiz that link started and never starts a second one.

## 4. Every ctx function and what implements it

`ctx` is made by `StudyCtx.create(backend, module, options)`; the app writes only `backend`. **1.4:** the object is `moduleBackend` in `tools/app/practice.js`; the names on the right are functions of the app's own script, which 1.4 cut into `tools/app/core-*.js`, `make-*.js` and `start.js` without changing them. The three members marked "to write" are written (section 0), and `storage` is `localStorage` behind `try`/`catch` with a stand-in in memory.

| backend member | used by these ctx functions | in the app |
|---|---|---|
| `now()` | `ctx.now`, `ctx.today`, dates in every saved file | `() => new Date()` |
| `library()` | `ctx.courses`, every function that takes a course or a lecture, `ctx.imageUrl/imageBlob/openSlide`, `ctx.ui.md` links | `async () => state.lib.courses`. Needs per course `slug, title, path, lectures[{ slug, number, title, pages, ready, digested, path }], xrays[{ slug, title, image, path }]`: `folder.library()` gives all of these. A ctx reads the library once and keeps it for its life |
| `fs.exists(path)` | every read («missing» is told apart from «unreadable» here), the write guard | `desktop.fs.exists(path)` |
| `fs.read(path)` | `ctx.courseFile`, `lectureFile`, `xrayFile`, `slides`, `glossary`, `courseFacts`, `ctx.data.read/readJson/updateJson`, `ctx.shared.*`, `ctx.keep` | `desktop.fs.readFile(path, 'utf8')`. **Must reject when the file cannot be read**; do not use `folder.maybe` |
| `fs.readBlob(path, type)` | `ctx.imageUrl`, `ctx.imageBlob` | `new Blob([await desktop.fs.readFile(path)], { type })` |
| `fs.write(path, text)` | `ctx.data.write/writeJson/updateJson`, `ctx.shared.save*`, `addSession`, `ctx.keep` | `await desktop.fs.mkdir(dir, { recursive: true })`, then `desktop.fs.writeFile(path, text, 'utf8')` |
| `fs.writeBlob(path, blob)` | `ctx.data.writeBlob`, `ctx.pagesFrom` | the same with `new Uint8Array(await blob.arrayBuffer())` |
| `fs.list(path)` | `ctx.data.list`, `ctx.shared.results` (every folder under `practice/`), `ctx.pagesFrom` | `(await folder.list(path)).map(e => ({ name: e.name, dir: e.isDirectory }))`: a missing folder is `[]`, one that cannot be read throws |
| `fs.trash(path)` | `ctx.data.remove`, the undo of a failed `pagesFrom` | `desktop.shell.trashItem(path)` (a folder too: `papers` removes a whole paper folder) |
| `canAsk` (getter) | `ctx.canAsk`, `ctx.ui.runner` (button off, line «Το Claude δεν είναι διαθέσιμο από εδώ…») | `get canAsk() { return !!state.sample; }` |
| `sample(input, opts)` | `job.ask`, `job.askJson` | `state.sample(input, opts)`; `opts` is `{ cache: false, signal, onText?, images? }`, `onText` gets `{ text }` |
| `limits()` | `ctx.limits` | `state.sample.limits()` |
| `rules` | put in front of every request unless the module passes `rules: false` | `COMMON_RULES.join('\n')` |
| `markdown(text, basePath)` | `ctx.ui.md`, `ctx.ui.outside`, `ctx.ui.aiOnly` | `mdBox(text, basePath)`, then `drawDiagrams(box, true)`. `basePath` is `<lecture>/notes.md` or `<course>/outline.md`: links are resolved against it |
| `openSlide(path, label)` | `ctx.openSlide`, `ctx.ui.slideRef`, links inside `ctx.ui.md` | `openSlide(path, label)` |
| `exporter(doc)` | `ctx.ui.exporter` | `exporter({ title, md, base, name })` |
| `print(doc)` | `ctx.print`, the fallback exporter | `printDoc({ title, md, base, name })` |
| `download(name, ext, text)` | `ctx.download` (cards: the `.tsv` for Anki) | **to write**, from `saveExport`: same Downloads folder, same numbering «name (2).ext», `showItemInFolder`, the text as given; resolves the file name |
| `copy(text)` | `ctx.copy` | `navigator.clipboard.writeText(text)` |
| `pdfPages(pdfPath, outDir)` | `ctx.pagesFrom` (papers: a PDF of past papers) | `pageTool(null, 'render', { pdf: pdfPath, out: outDir })`; must resolve `{ pages }` and reject when the tool fails |
| `go(target)` | `ctx.go` | **to write**: with `target.module`, `openModule(target)`; otherwise `show(null)`, `show(course)`, `show(course, 'lectures', lecture)` |
| `storage` | `ctx.local` (one key per module: `med-study-m-<id>`) | `localStorage` |
| `report(kind, detail)` | a module broke a rule of the interface | **to write**: `console.error('module', kind, detail)`. It never fired in the tests |

What `study-ctx.js` does by itself, with no backend member: `ctx.signal`, `ctx.onLeave`, `ctx.job` (the bound, «Διακοπή», no retry), `ctx.ui.node/styles/runner/budgetLine/stopButton/errorLine/slideRef`, `ctx.text.*`, `ctx.shared.validate`, `ctx.say`, `ctx.SAID`, the parsing of `digest.md`, `glossary.md` and `course.md`, and the write guard.

## 5. Data files

All under `my/courses/<course>/practice/<id>/`. A module can write nowhere else: `ctx.data` builds every path from the module's own id, and `set-03`/`set-04` check after each module that only its folder changed.

| module | files it writes | formats |
|---|---|---|
| `quiz` | `questions.json`, `results.json`, `quizzes.json`, `quizzes-older.json`, `removed.json` | `study-questions/1`, `study-results/1`, `quiz-quizzes/1` (both; a quiz started by a link that names its questions has `link`), `quiz-removed/1` |
| `cards` | `deck.json`, `results.json` | `study-cards/1`, `study-results/1` |
| `explain` | `attempts.json`, `results.json` | `study-explain/1`, `study-results/1` |
| `papers` | `papers.json`, `waiting.json`, `questions.json`, `<paper>/source.pdf`, `<paper>/pNNN.png` (from a PDF), `<paper>/pNNN.png|jpg|webp` (photos), `<paper>/source.txt` | `study-papers/1`, `study-papers-waiting/1`, `study-questions/1` with two fields of its own (`match`, `asked`) |
| `cover` | `state.json`, `results.json` | `study-cover/1`, `study-results/1` |
| `plan` | `exams.json`, `plan.json`, `links.json` | `study-exams/1`, `study-plan/1`, `study-links/1` (an explanation has `unread` when a slide that holds the term was left out as unreadable) |
| `cases` | `cases.json`, `results.json`; `removed/<case>.json` and `removed/<case>-attempt-<n>.json` are written and moved to the Trash at once, so that a removed case or attempt can be found there | `study-cases/1` (a case has `unread` when slides were left out as unreadable; an item may have `flag: "unread"`), `study-results/1` |
| `oral` | `sessions.json`, `results.json` | `study-oral/1`, `study-results/1` |
| `marks` | `marks.json` | `study-marks/1` |

Outside those folders: `learnings.md` through `ctx.keep`, only on a button that says so (quiz, explain and oral write under «Με δυσκόλεψε», cases under «Απαντήσεις που κράτησα»); Downloads through `ctx.download` (cards) and «Εξαγωγή».

Differences from the table in `INTERFACE.md` section 6: quiz has three more files; papers has `waiting.json` (a list he has not confirmed yet) and `source.txt`; marks has no `photos/` (pictures from the lecture hall were not built, and 1.4 took the line out of that table); marks writes `marks.json` with `ctx.data.updateJson`, not `ctx.shared.saveMarks`, so that entries it does not understand are written back as they were; quiz and cards also amend their own `results.json` with `updateJson` (a judgement he changes later, a question he removes).

## 6. Who reads whose file

| reader | reads | through | when the file is missing / unreadable | proved by |
|---|---|---|---|---|
| quiz | papers `questions.json` | `ctx.shared.questions(course, 'papers')` | not offered / one line, quiz still works | `set-04`, `papers-06`, `quiz-05` |
| quiz | papers `papers.json` (the name of each paper) | `ctx.data.readJson(…, { from: 'papers' })` | the paper's folder name is shown instead | `set-04` |
| quiz | marks `marks.json` | `ctx.shared.marks` | no marks / **nothing that asks a question opens** (a slide may be «Εκτός ύλης») | `set-03`, `quiz-05`, `quiz-09` |
| cards | marks | `ctx.shared.marks` | no marks / one line, marks not used | `set-03`, `cards-05`, `cards-07` |
| oral | marks | `ctx.shared.marks` | no marks / one line, marks not used | `set-03`, `oral-05` |
| oral | plan `exams.json` | `ctx.shared.exams` | no line on the card | `set-03`, `oral-03` |
| plan | every module's `results.json` | `ctx.shared.results(course)` | none / «Τα αποτελέσματα της εξάσκησης δεν διαβάστηκαν, γι’ αυτό το πλάνο έγινε χωρίς αυτά.» | `set-03` (quiz, cards), `set-04` (quiz), `plan-02`, `plan-03` |
| plan | papers `questions.json` | `ctx.shared.questions(course, 'papers')` | none / one line | `set-04`, `plan-02` |
| plan | marks | `ctx.shared.marks` | none / one line | `set-03`, `plan-02` |
| papers | marks, and quiz `removed.json` | `ctx.shared.marks`, `ctx.data.readJson(…, { from: 'quiz' })` | only for the number on its button to the quiz: without them it counts every question, and the quiz says what it left out | `papers-06`, `quiz-15` |

`ctx.shared.results(course)` reads the `results.json` of **every** folder under `practice/`: one that is not in the format makes the whole read fail, and plan then plans without practice results and says so. The results of explain, cover, cases and oral reach plan the same way (`addSession` validates what it writes); only quiz and cards were followed end to end here.

Whose mark it is: in every reader an SOS is «SOS · το σημείωσες εσύ» on screen (on the question in quiz and oral, on the card in cards) and «Ο φοιτητής έχει σημειώσει αυτές τις διαφάνειες» in a prompt; the word SOS and the notes of `said` marks never go to Claude (`set-03`, `quiz-14`, `cards-09`, `oral-08` check the prompts).

## 7. Things in the app that will collide unless changed

Found by reading `index.html`; none of them exists in the test host, so none is covered by a scenario there.

**1.4:** points 1 to 4 are solved in the app (section 0, the row "step 6 and section 7") and each has a scenario in `app-harness`. Point 1 was solved more narrowly than proposed below. Point 6: the snapshot is gone, the test host uses the app's stylesheet; the question about a disabled `.quiet` button is the app keeper's. Points 5 and 7 stand as written.

1. **Arrow keys.** `document.addEventListener('keydown', …)` near the end of the app's script calls `stepSlide(±1)` on ArrowLeft / ArrowRight for every target that is not a `TEXTAREA` or `INPUT`, and `closeSlide()` on Escape. `cover` moves and resizes a box with the arrow keys on a focused box and calls `preventDefault()` only. With a slide open beside the page (cover, like every module, has «σ. N» references that open one) a press would move the box **and** change the slide. Change the app's handler to return when `e.defaultPrevented` or when `e.target.closest('.m-view, .m-panel')`.
2. **Files dropped on the window.** `addEventListener('drop', … takeFiles(…))` files whatever is dropped anywhere into `my/inbox/`. `papers` has its own drop zone for a PDF or photographs of past papers and stops the event there, but a file that misses the zone by a few pixels would be filed as a new lecture. While `state.module` is set, the window's `drop` should do nothing.
3. **The refresh when the window comes back.** `refreshOnReturn()` reads the library on `focus` and calls `render()` when it changed (the chat made notes meanwhile). With a module on screen that ends its ctx: a running request is cancelled and what he was typing in a box is lost (quiz, explain and cases keep a draft of the text in `ctx.local`; the others do not). While `state.module` is set, either skip the redraw and keep the new library for when he leaves, or skip it only while `made.jobs.size > 0`. The module's ctx keeps the library it read when it opened, so a lecture read meanwhile appears when he opens the module again.
4. **The chat bar.** Hide `#dock` while a module is on screen (`dock.dataset.off`, which `updateDock()` already honours): the module's own requests are the only ones there. With the dock hidden `offerQuote()` offers no «Ρώτα για αυτό» on a selection, which is right: a selection inside a module is not a page of his material.
5. **The page's own keys and clicks.** The app closes every `.pop` that is not inside `.exp` on any click. The modules use the app's `exporter` (through `backend.exporter`), so their «Εξαγωγή» is the app's own and behaves as elsewhere. Do not leave `backend.exporter` out: the fallback menu in `study-ctx.js` uses `.pop` without `.exp` and would close on its own click.
6. **Styles.** Modules use the app's classes (`primary`, `quiet`, `small`, `tab`, `tabs`, `cards`, `card`, `pill`, `box`, `turn`, `sec`, `sub`, `row`, `stack`, `chips`, `note`, `error`, `empty`, `field`, `fold`, `md`, `tablewrap`, `pop`) and the variables of `INTERFACE.md` section 8. The test host has a **snapshot** of the app's stylesheet from 2026-12-27 (`module-harness/host/app.css`): a class renamed or restyled in the app since then is not noticed by any test. `study-ctx.js` adds a small sheet of its own (`#m-shared-style`: `.m-view`, `.m-run`, `.m-budget`, `.m-ref`, `.m-outside`, `.m-ai`, `.m-pop`). The quiz author found that the app's stylesheet dims only a disabled `.primary` and dimmed quiz's own disabled secondary buttons; look at a disabled `.quiet` button of another module in the real app and decide once, in the app's stylesheet.
7. **Printing.** `printDoc` puts the document in `#print` and prints the window. A module's view is inside `#view` like any page, so the app's print rules apply; no module view was ever printed.

## 8. Capabilities to declare

Today the page declares asking Claude with images (`sample`) and the desktop app (`desktop`). The modules need exactly these and nothing more:

| what | who | needed |
|---|---|---|
| ask Claude with text | quiz, cards, explain, papers, plan, cases, oral | `sample` (declared) |
| ask Claude with a picture | papers (pages of a past paper), cover (one slide, for box positions) | `sample` **with images** (declared). Where `limits().images` is `null` both say so and offer the way by hand |
| files of the study folder, Trash, Downloads, the page tool | all | `desktop` with full access (declared) |
| clipboard | «Εξαγωγή» → «Αντιγραφή κειμένου» | as the app already does |
| **microphone / speech recognition** | oral, the optional «Μικρόφωνο» button | **not declared, and not needed for anything to work.** The button exists only where the page has `SpeechRecognition` / `webkitSpeechRecognition`, and goes away at the first error. To make it work the integrator would have to: declare an audio-capture capability for the page (its name is not in any file of this workspace: look it up with the tool that describes the page's capabilities); have the desktop app carry the system's microphone permission (macOS `NSMicrophoneUsageDescription`, and `NSSpeechRecognitionUsageDescription` in a WebKit shell); and allow the connection to the speech service that a Chromium shell uses, which sends his voice off the computer. `docs/oral.md`, "Microphone", has the details. **Recommendation: declare nothing.** The stated way to answer aloud is the computer's own dictation (Fn twice on a Mac), which types into the answer box and needs nothing from the app. If the button must never appear, that is one line in `oral.js` (`microphone()` returning `null`) |

No module uses the network, a timer that asks, notifications, or storage other than `ctx.local` (one `localStorage` key per module).

## 9. What the module authors asked for: decided, and still open

### Decided or done here

| from | what | outcome |
|---|---|---|
| quiz | paste `quiz.js` unchanged; classes it uses | step 1; the classes are in section 7.6 |
| quiz, papers | deep links `{ quiz }`, `{ from: 'papers' }` | work with the real modules (`set-04`, `papers-06`) |
| quiz (found here) | a past-paper question was labelled with the paper's folder name («από παλιό θέμα (2024-iounios, θέμα 1)») | fixed: quiz reads the names from `practice/papers/papers.json`; falls back to the folder name |
| all | the same sentence for the same state | done for the lines of section 11; `set-02` holds three of them in place |
| plan | a quiz session can change after it was written (a judgement changed, an item removed, a session removed) | plan counts the **latest** answer to each `module|ref`, so a changed outcome is followed. A removed item simply is no longer counted. Nothing to do |
| marks | a save that starts while its view closes needs `fs.write` to work after `leave()` | `study-ctx.js` allows it. Do not add a check in the backend that refuses writes after leaving |
| cards, quiz | marks unreadable | quiz stops asking (it could ask from an «Εκτός ύλης» slide); cards and oral go on without marks and say so. Both are deliberate |
| cases | requests that build or play a case are sent with `rules: false` | deliberate: the common rules say «μην επινοείς», and the patient must be invented. The prompts carry their own rules (Greek, invented patient, no advice for a real patient, diagnosis and management only from the slides with references, nothing about the lecturer). The comment at the end goes with the common rules |
| oral | microphone | section 8: declare nothing |
| owner (was open point 1) | which slides are unusable | `ctx.slides()` gives every slide `unreadable`; a remark alone never makes a slide unusable; all eight modules that use slides follow it and say how many were left out (section 12) |
| owner (2) | `ctx.keep` with `'hard'` wrote one line | it keeps line breaks and lists; oral writes its missed points as a list, and quiz's «Εκτός του υλικού σου:» part is a paragraph of its own |
| owner (3) | a runner could not rename its button | `run.setLabel(text)` |
| owner (4) | a quiz of exactly the past-paper questions | quiz reads `args.only`; the button of papers says how many it starts (section 3) |
| owner (5) | SOS in a new quiz | the slides he marked SOS are preferred in new quizzes, cards and oral questions, and in a quiz their questions come first; they keep «SOS · το σημείωσες εσύ» |
| owner (6) | the names of two marks | the marks module's words: «Δεν το κατάλαβα», «Δική μου σημείωση» (`INTERFACE.md` 7.3) |
| owner (7) | «AI» and «Claude» | every module says «Claude»; the fixed label «Μόνο AI, μη επιβεβαιωμένο» is as it was |
| owner | the lines of the cards | one pattern, the course named at home, `cover` and `oral` with a line at home too (section 3) |

### Still open: each needs a decision by the owner of the interface or of the app

1. **Where «Εξάσκηση» stands at home** (step 4), and whether a module view is reopened after a restart (step 3). **1.4: decided.** One card after the courses, which opens a hub; a module view is not reopened (the place under it is).
2. **The clock of an oral answer.** oral offers «Χρόνος ανά απάντηση» (off unless he picks a time). It counts up, says once «Πέρασε ο χρόνος που όρισες…», and does nothing else. It is his choice and nothing blinks, but it is the one place in the set where time is on screen; the owner of the «no pressure» rule should see it once.
3. **Speed** (his request). What was done: quiz sends its requests together, at most 3 at a time, 10 questions to a request; cases streams (the first picture of the patient is readable while the rest is written) and sends a smaller request; cards asks for at most 12 cards a request and saves each answer as it comes, **one after the other**; oral, explain and papers also ask one after the other. Running cards, oral (one request for each lecture) and plan's «Εξήγησε όσες δεν έχουν εξήγηση» together the way quiz does would shorten the wait further; it was not done because nobody knows where the real «Πολλά αιτήματα μαζί» limit is. Measure with a real Claude first: no waiting time has been measured anywhere.
4. **`pNNN.txt` beside page images.** The Mac page tool writes a text file for each page into the folder it fills. `ctx.pagesFrom` ignores them, and papers lists only pictures as pages, but those files stay in `practice/papers/<paper>/` and go to the Trash with the paper. Harmless as far as the code reads; never seen.
5. **The digests themselves (follows from the decision on unusable slides).** The modules no longer lose a slide for a remark, but two things in the data still matter. (a) For a digest in the older form (only `problems:`), `unreadable` is read off the words (the list in `INTERFACE.md` 4.2). A reading that failed and is described in other words («τα γράμματα του υπομνήματος είναι πολύ μικρά») is taken for a remark there: the slide is used, with that remark sent as a remark. (b) For a digest in the form of `docs/formats.md` (both lines), anything under `problems` leaves the slide out, so a remark written there by mistake costs him the slide. Both go away when the reading of a lecture (the app's and the chat's) writes remarks under `remarks` only, and the digests he already has get their remarks moved once. Until then the count is right for the trial lecture (4 of 59 left out, checked slide by slide) and unknown for any other.
6. **The line «Δεν διαβάστηκαν καλά» at the top of his notes and the modules may disagree.** The modules decide by the digest. In the trial lecture the notes (written in the chat) name σ. 11, 19, 31, 40, 52 and the modules leave out σ. 11, 31, 40, 52: σ. 19 says in its entry that it was read after enlargement and corrected. Notes written by the app name every slide with anything under `problems`, so for an older digest they would name the 23 remarked slides too. If the two should agree, the place to change is the app's notes writer (`index.html`), not the modules.
7. **`docs/formats.md` and `CLAUDE.md` still have the old words.** The two labels of marks, the sentence that `problems` alone decides which slides are named, and the practice folders (step 7). They are outside the modules folder and were not touched. **1.4: done** (section 0, the row "step 7").
8. **How short a remark goes with a case.** cases sends each remark cut at 160 characters (100 when the lecture is sent tight), so that the request for a whole lecture stays small (46 856 bytes for the 59-slide lecture; `cases-08` holds it under 48 348). The other modules send remarks whole, or cut at 400 characters (quiz, cards). Say if cases should send more.
9. **explain no longer softens a disagreement on a remarked slide.** Under version 1 a disagreement that rested only on slides with something under `problems` carried a caution and was not recorded as a wrong answer. Those slides are ordinary slides now, so such a disagreement is shown and recorded like any other; an unreadable slide is never compared with at all.
10. **Tables in «Γέμισε τον πίνακα» that cite an unreadable slide are still offered.** They are tables of his notes, and the answer shown is his notes' cell. In lecture 02 of the fixtures the table of σ. 11 (the one unreadable slide) is one of the two tables. Leaving such a table out, or saying that its slide was not read well, is a small change in `cover.js`.
11. **The fixtures and their builder were changed.** `module-harness/fixtures/…/02-therapeia-kardiakis-aneparkeias/digest.md` is now in the two-line form (its remarks under `remarks`, the one reading that failed under `problems`); `module-harness/tools/build-fixtures.js` makes it so, and a trial build gave exactly the fixture files; `module-harness/README.md` says it. These three are outside the list of files this step was given, and were changed because the decision asked for fixtures with both kinds.

## 10. What no test here could cover

- **A real Claude.** Whether the prompts give good questions, cards, cases, checklists, matches and verdicts; whether the JSON comes back in the form asked for and within the length limit (quiz asks for 10 questions a request, cards for 12 cards, a whole case is one answer); how long any of it takes; how often answers are cut, refused or rate-limited when quiz sends three requests together.
- **The real app** (**1.4:** the modules now run in the app's own harness, through the real loader and against its stand-ins; everything in this bullet is still untried on a real computer until the owner's checklist of 1.4 is filled). `study-ctx.js` on the real `desktop.fs`, the real Trash, Downloads and `showItemInFolder`; `mdBox` and `drawDiagrams` on text from a module; the real `openSlide` panel with the marks area in it, at both widths; the real «Εξαγωγή» and print layout; the page tool on a real PDF of past papers (the host writes one-pixel images) and on a long one; real slide pictures at full size (cover's box editor, the pictures of quiz and papers); `localStorage` of the installed app.
- **Everything in section 7**: arrow keys with a slide open, a file dropped beside the drop zone, the refresh on focus, the chat bar, the app's present stylesheet.
- **Size.** A course with many lectures or a lecture of several hundred slides (the largest fixture has 59), a deck of hundreds of cards, files near their bounds (40 quizzes, 300 sessions, 300 attempts), and the time it takes to draw nine card lines over many courses.
- **Two things at once.** The chat (or another window of the app) writing a file while a module has it open: every save reads the file again first, so nothing is overwritten blindly, but the screen is not told. Two presses racing on files of two modules.
- **A write that fails half way** through a step that writes several files (quiz removing a question writes up to four; plan writes `exams.json` then `plan.json`; cover writes `results.json` then `state.json`). Each module reports what did happen; only single failures were scripted.
- **People.** Screen readers; the dark theme and print beyond a look at some screens; Windows (dictation has no Greek there, the page tool is another program, paths have other separators); macOS dictation typing into the answer boxes; the microphone button.
- **The rules the host cannot enforce** (`module-harness/README.md`): "a job starts only from his press" is checked as "no request before the first real input"; untrusted text is checked only where a scenario plants the probe; `new Date()` only where a scenario moves the clock. Read as code: every request is inside `ctx.ui.runner`'s `start`; no module contains `innerHTML`, `insertAdjacentHTML`, `outerHTML`, `document.write`, `Date.now`, `localStorage`, `fetch` or `window.claude`/`window.desktop`; `new Date(` appears once, in plan's day arithmetic on a number.
- **The Greek** was read by an AI, not by a Greek medical student.

## 11. What was changed in the check of the set (2026-12-27)

Modules (each change is also in its scenarios and docs):

- `quiz.js`: a past-paper question is named by the name he gave the paper («από παλιό θέμα (Ιούνιος 2024, θέμα 1)»), read from `practice/papers/papers.json`; before, the folder name was shown.
- `cards.js`: a course with no lectures and a course with none read now get the two sentences the other modules use («Αυτό το μάθημα δεν έχει ακόμη διαλέξεις, γι’ αυτό δεν υπάρχει υλικό για κάρτες.» / «Καμία διάλεξη αυτού του μαθήματος δεν έχει διαβαστεί ακόμη, …»); the home line is «Καμία διάλεξη διαβασμένη ακόμη»; «… δεν λαμβάνονται υπόψη εδώ» for unread marks, as oral says it.
- `cards.js`, `cases.js`, `oral.js`: «δεν διαβάστηκε καθαρά» → «δεν διαβάστηκε καλά», the app's own words («Δεν διαβάστηκαν καλά»), as quiz and papers already had.
- `cases.js`: the way back is «Πίσω στα περιστατικά» (was «‹ Όλα τα περιστατικά»), like «Πίσω στα κουίζ», «Πίσω στις κάρτες», «Πίσω στα Προφορικά»; the home line is «Καμία διάλεξη διαβασμένη ακόμη».
- `oral.js`: «Δεν υπάρχουν ακόμη μαθήματα στον φάκελό σου.» (was «Δεν υπάρχει ακόμη μάθημα…»), as in the other eight.
- `plan.js`: the confirmation «Ναι, αφαίρεσέ την» (was «Ναι, αφαίρεση»).
- `marks.js`: «Αυτή η διάλεξη δεν υπάρχει πια στον φάκελό σου.» (was «… δεν βρέθηκε στον φάκελό σου.»), as in the other eight.

Already the same everywhere, checked and left: the request line, «Διακοπή», the status and error lines of a request (all from `ctx.ui.runner` / `ctx.SAID`; no module writes its own), «Δες την απάντηση», «Επόμενη» / «Προηγούμενη» / «Τέλος», «Το ήξερα» / «Περίπου» / «Δεν το ήξερα» (cards has «Δύσκολα» in the middle, by design), «Κράτα», «Άκυρο», «Αυτό το μάθημα δεν υπάρχει πια στον φάκελό σου.», «Αυτή η διάλεξη δεν έχει διαβαστεί ακόμη, γι’ αυτό δεν υπάρχει υλικό για εξάσκηση.», «Η εικόνα αυτής της διαφάνειας δεν βρέθηκε.», the «Το αρχείο «…» δεν …, γι’ αυτό δεν άλλαξε τίποτα.» lines, «… που είχαν γίνει έμειναν» after a stop.

New scenarios: `module-harness/scenarios/set-01-together.js`, `set-02-narrow-empty-noclaude.js`, `set-03-marks-results-exams.js`, `set-04-papers-to-quiz-and-plan.js`.

## 12. What the owner's decisions changed (2026-12-27, interface version 2)

The owner of the app decided the open points of section 9. `INTERFACE.md` is version 2 (its first paragraph lists what changed); `study-ctx.js` says `version: 2`.

**1. Which slides are unusable.** `ctx.slides()` gives every slide a boolean `unreadable` and a text `remark`. `unreadable` is true only when the slide's own digest entry records that it could not be read: the marker «[δυσανάγνωστο]» in its text or figure; or, in an entry with both lines `problems:` and `remarks:`, anything under `problems` (unless it only says that all was read); or, in an older entry with `problems:` alone, words under it that say a reading failed («δεν διαβάζονται», «διαβάζονται οριακά», «δεν διακρίνονται με βεβαιότητα», «με μέτρια βεβαιότητα», «να ελεγχθεί στο πρωτότυπο», «δυσανάγνωστο»; the full list is in `INTERFACE.md` 4.2 and in `study-ctx.js` above `parseDigest`). The notes' line «Δεν διαβάστηκαν καλά» and the digest's header are not used (open points 5 and 6). In the trial lecture this is 4 slides of 59 (σ. 11, 31, 40, 52) where version 1 dropped 27; in the 12-slide lecture 1 (σ. 11) where it dropped 6.

| module | an unreadable slide | a slide with only a remark | where he is told how many were left out |
|---|---|---|---|
| quiz | no question from it; not sent | used; remark under the slide as «Σημείωση ανάγνωσης (δεν είναι κείμενο της διαφάνειας): …», not counted among the words an answer is checked against | on the quiz that was made: «Διάλεξη 02: 1 διαφάνεια δεν διαβάστηκε καλά και έμεινε έξω.» |
| cards | no card from it; not sent | used, remark sent the same way | before the press: «Έμειναν έξω διαφάνειες: 1 που δεν διαβάστηκε καλά, …» |
| oral | not examined; not sent; a point that cites it is kept apart | examined, remark sent; the fold «Η σ. N έχει σημείωση ανάγνωσης» as before | on the exam that was made: «Δ02: 1 διαφάνεια …» |
| cases | not sent; an item that cites it is `flag: "unread"` and stands under «Εκτός του υλικού σου:»; a diagnosis on it rejects the case | full support (before: «[με επιφύλαξη]», never enough alone); remark sent short. «[με επιφύλαξη]» is now only a slide with no words of its own | on the case, kept with it (`unread`) |
| explain | not compared, not sent, as if not there | compared like any slide; the caution of version 1 is gone | under the lecture's name |
| papers | not sent to the search (he can still set it by hand) | sent with «[Σημείωση ανάγνωσης: …]» | where «Δεν βρέθηκε» is shown or a search is offered, with the count for each lecture |
| plan (connections) | never one of the slides sent for a term | sent with the remark | under the explanation, kept with it (`unread`), and in the export |
| cover | its figure is not offered (one he has already put boxes on stays) | offered | in the list of figures |

**2. The labels of his marks** are the marks module's: «SOS», «Εκτός ύλης», «Δεν το κατάλαβα», «Δική μου σημείωση» (`INTERFACE.md` 7.3). No module showed the other words.

**3. SOS first.** quiz: Claude is told to write from his marked slides first; when more questions come than were asked for, the ones on a marked slide are kept; when a lecture does not fit, the marked slides go; with fewer questions than lectures, a lecture with a marked slide is chosen first; and in every quiz that is made (new, ready questions, his mistakes) the questions on SOS slides come first, multiple choice then open, then the rest. cards: a marked slide weighs three times when the cards are shared out; the prompt asks for cards from them first; when more cards come than were asked for, theirs are kept; a card on a marked slide shows «SOS · το σημείωσες εσύ» in the list and, with the answer, in the review. oral: the prompt asks for topics from them first; they go when the lecture does not fit; a question that rests on one shows the label. The word SOS and his notes never go to Claude.

**4. The exact past-paper set.** quiz reads `args: { only: [ids], from?: 'papers', at? }` and starts a quiz of exactly those questions, in the order given, with no request (section 3, and the note for `openModule` there). papers has «Ξεκίνα κουίζ με τις N ερωτήσεις των παλιών θεμάτων», at a lecture «… αυτής της διάλεξης», and for each paper when there are several «… αυτού του σετ»; N leaves out what the quiz would leave out (a slide he marked «Εκτός ύλης», a question he removed), and the line under the button says so. The earlier button that only ticked the past papers in the quiz is gone; the tick itself is still in the quiz, and `{ from: 'papers' }` alone still sets it.

**5. One name.** papers and cover said «AI» in 18 lines of text; they say «Claude» now, as do the scenarios and the Greek paragraphs of the docs. «Μόνο AI, μη επιβεβαιωμένο» is unchanged everywhere.

**6. Small interface gaps.** `ctx.keep` with `'hard'` keeps line breaks and lists (a text of one line is written as before); `run.setLabel(text)`; `ctx.SAID.error.malformed(name)` and the rest of `ctx.SAID.error` are documented (`INTERFACE.md`, section 8); a reference that names its course, «(kardiologia Δ07 σ. 14)», is a link wherever it stands, and `where: { courses: 'all' }` is the place of a text that spans courses. plan's «Συνδέσεις» export uses both: every slide it names is a link to the right course. **For the backend:** nothing new is needed; `markdown(text, basePath)` and `exporter(doc)` get, for such a text, a `basePath` / `base` that is the folder of his courses + `/outline.md` (the parent of the first course's `path`), and links like `kardiologia/lectures/…/slides/p017.png` relative to it. Check once in the real app that `mdBox` and the export resolve a link against that base.

**7. Card lines.** Section 3. New in `ctx`: `ctx.text.cardLine(text, titles)`.

**New scenarios:** `example-04-interface-2` (the interface itself: both forms of digest, the marker, `keep`, `setLabel`, the reference with a course, `cardLine`), `quiz-14-sos-first`, `quiz-15-exact-set`, `cards-09-sos-first`, `oral-08-unreadable-and-sos`, `cases-10-remarks-and-unreadable`, `cover-11-card-line-and-his-work`. **Changed scenarios:** 41 of the 88, where they held a number, a word or an order that the decisions changed (how many slides a lecture gives, «AI», the line of a card at home, the order of a quiz with an SOS slide, the button of papers, the form of a kept entry). Where a scenario had used a remarked slide as its example of a slide that must be refused (σ. 1 of lecture 02), it now uses the unreadable one (σ. 11) or the one with no words of its own (σ. 6), so that the refusal is still tested; where the slides of the fixtures now fill fewer requests (`papers-03`, `papers-09`), the limit the scenario sets was lowered so that it still tests five. No assertion was removed without one that tests the new behaviour in its place.

## 13. After the real-model trial (2026-12-28)

Eight modules were each tried once against answers of a real model, and their authors changed them for what the answers showed. The model was given only the text of each request, outside the app (for `cover` also the picture of one slide); nothing went through the app's `sample`. The answers are kept byte for byte as fixtures of 13 new scenarios. `marks` asks nothing and was not in the trial. Not changed: `study-ctx.js` (765 lines, 59 267 bytes, version 2), `INTERFACE.md`, `papers.js`, `marks.js`, every file name and format of section 5, the backend of section 4, the capabilities of section 8. The details of each module are in the section of `docs/<id>.md` that names the real model.

**Test result.** Everything the fast way of section 1, twice, and a third time through a copy of the runner that records what each page holds at its end: **108 scenarios, 5 339 assertions, 0 failed**, each time (2 min 36 s), and the same once in one process (about 9 min 30 s). 100 scenarios of the modules (quiz 18, cases 12, cover 12, explain 11, cards 10, oral 10, papers 10, plan 10, marks 7), 4 of the host, 4 of the set. Nothing failed, so this check changed no module and no scenario. No scenario of 27/12 has fewer assertions now, and every label that is gone has one in its place.

**Numbers above that are no longer right.** Sections 1 and 2: the ten files are 894 809 bytes together (874 KB), so `index.html` would have grown to about 1.36 MB (**1.4:** it did not; the ten files are read from the study folder, and the published page is about 36 KB); there are 108 scenarios. Section 9, open point 8: the request for a case on the 59-slide lecture is 47 482 bytes, and `cases-08` fails above 48 348. Section 10, first bullet: read it with the table below.

| module | what changed | still untested |
|---|---|---|
| `quiz` | «(σ. 43, σ. 44)», «(σ. 43 και σ. 44)», «(σσ. 43–44)» are brought to the form the app reads before anything is checked; numbered points that came in one line are saved one a line and drawn as a list; the label is «Τι έλειπε ή ήταν λάθος, κατά το Claude:»; the request for questions says that a question stands alone and does not name its slide or table. New: `quiz-16`, `-17`, `-18` | the request for questions as it is now; slides he marked; a lecture in several requests; both kinds in one request; a verdict where the slides have no answer; a cut answer. The request for a verdict did not change |
| `cards` | rules 1 to 3 of the request rewritten (Greek with the slide's term in parentheses, a long list may be one card, a question is read without the slide); the same answer from the same slides is a repeat and is not kept twice; the list of the cards he has takes the room the request has (was 2 500 bytes); in the file for Anki the source of a list answer has its own line. New: `cards-10` | rules 1 to 3 as they are now; a second request that names the cards of a real first answer |
| `explain` | a section no longer takes the slides that only an «↳ Επεξήγηση» line mentions (in `explain-05`, at its limit of 60 000 bytes, «Λευκή σελίδα» on the trial lecture takes 3 requests where it took 4); words that are not in his text are shown as «Κατά το Claude, έγραψες: …»; both requests say how many of the lecture's slides they hold, ask for his own phrase, for Greek points with the slide's term in parentheses, and for no point about how a figure is drawn; the view says when slides were not compared. New: `explain-10`, `-11` | both requests as they are now |
| `papers` | nothing in `papers.js`. New: `papers-10` (reading a pasted text, matching it to the slides: both answers accepted whole) | pages and photographs (`pagesPrompt`) with a real model; the search from «Ερωτήσεις»; slides in several requests; a question longer than 500 characters |
| `cover` | the request did not change (its fixture still answers what is sent). The number on a one-line box is drawn to fit, with CSS container units (`container-type: size`, `cqh`); a suggested box is a double also when it and an existing box of like size hold each other's middle. New: `cover-12` | one slide and one answer only: a photograph or a diagnostic image with labels, more than 40 labels, no labels, a second request on a figure that has boxes. **In the app:** container units in the desktop app's web view (without them the number is drawn at 13 px as before) |
| `plan` | the check for claims about the lecturer no longer counts «οι διαφάνειες του διδάσκοντα» (the wording of the app's own common rules) nor «εξετάσεις» of a patient; the language line of the request; for a term that stands in a lecture's title, the outline lines under that title go along, said to be outline lines that support no point. New: `plan-10` | the request as it is now |
| `cases` | rule 5 of the request for the case (natural Greek, the slide's term in parentheses, no invented term); a step's lab values come with their reference range; the « · » between values is no longer glued to the word before it; the fold «Τι γράφουν οι ίδιες οι διαφάνειες» shows 1 400 characters (was 900). New: `cases-11`, `-12` | the requests for the case and for a step as they are now; one conversation (the four answers were given to stand-in turns); what the comment says to a student who names only the syndrome. The request for the comment did not change |
| `oral` | the task text of both requests rewritten (Greek as he would say it, the slide's term in parentheses, a point holds one thing, no question about «το σχήμα», one follow-up question a sentence); the rows of his glossary for the terms of the slides go with the request for questions (`ctx.glossary`, up to 6 000 bytes, only when every slide went). No check of the module changed. New: `oral-09`, `-10` | both requests as they are now |
| `marks` | nothing | nothing to try: it never asks |

**The nine in one page, once more.** Beyond `set-01` to `set-04`, a scenario that is not in the suite opened all 34 views (home, the course, both read lectures) and the slide panel with the nine files loaded together: no global name besides `StudyModules` before or after, and no built-in prototype changed; one stylesheet a module, every selector under `.m-<id>` as a whole class or the start of the module's own class, no stylesheet naming a class of another module, no `@keyframes` anywhere; no element id, field name, label target or `m-` class used by two modules. The same held at the end of each of the 108 scenarios. Over all of them the files written under `practice/<id>/` are exactly those of section 5, none new, each in the folder of the module that wrote it; the names in Downloads differ by module; `learnings.md` is reached only through `ctx.keep`.

**For whoever changes a module or the fixtures next.**

- `oral-09`, `oral-10` and `papers-10` hold the SHA-256 of the request their real answers were given to (oral also of the task text as it is now), and `cards-10` of its two answers. They fail on purpose, with a line that says why, when that request changes: then get a real answer to the new text, or say again that it is untested.
- The requests grew: oral's task by about 2.3 KB plus the glossary rows, quiz's rules by about 1 KB, cards' request for a small lecture to 13.6 KB, the case by 0.6 KB. Their authors raised the limit that three scenarios set, with the reason beside it (`quiz-07` 32 000 to 33 000, `oral-08` 31 000 to 33 500, `cards-07` «the request stays small» 12 000 to 15 000). In `quiz-14`, whose limit is low on purpose, five slides go where six went.

**Still open, for the owner.**

1. **Two language rules in one app.** cards, cases, explain, oral and plan now ask for Greek with the slide's term in parentheses and never an invented term, as the workspace's `CLAUDE.md` does. quiz still sends «Οι αγγλικοί και λατινικοί όροι και οι συντομογραφίες μένουν όπως τα γράφουν οι διαφάνειες», the line that gave half-English text in the other modules, and its real questions show it («τι δείχνει η chest radiograph;»). Its author left it on purpose: quiz checks an answer's words against the slide, and only a real answer can show that the check still passes good questions under the other rule.
2. **Every request that was rewritten is untested in its new wording** (the table). Still answered by a kept real answer: cover's request, both of papers, quiz's verdict, the comment of cases.
3. **What no trial touched.** The app's `sample`: how long a request takes, the limit on requests sent together (quiz sends three), an answer that is cut or refused. Pictures, except one slide of cover. Section 10 stands as it is from its second bullet on.
