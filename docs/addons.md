# Additions to the study app

An addition is a small piece of code that changes the study app «Η μελέτη μου» the way the student asked for: one more line on the home screen, a button on a lecture, a tab in a course, a screen, a practice part of his own. He never writes or reads it. He tells Claude what he wants («πρόσθεσε στην εφαρμογή μου…»), Claude writes the addition into `my/addons/`, and the app loads it after everything else.

This file is for the Claude that writes one. The `customize` skill says when to write an addition and how to talk to him about it; this file says what an addition is, what it may touch, and what the app does with it. Read it whole before writing code.

Contents: 1 What holds for every addition · 2 The files · 3 How the app loads one, and his yes · 4 `main.js` · 5 What `app` gives · 6 The places · 7 His files: a module, and `own()` · 8 Styles · 9 What an addition may not do · 10 The product rules · 11 When it does not load · 12 Starting without additions · 13 Versions · 14 Two worked examples

## 1. What holds for every addition

- **It lives under `my/addons/` and nowhere else.** Never edit anything under `tools/app/`, or any other file of the workspace itself (`tools`, `docs`, `templates`, `.claude`, `CLAUDE.md`): the next update replaces those files, and the change would be lost without a word. `my/` is never touched by an update, so an addition stays.
- **It can never stop the app from opening.** The app shows its first screen before it looks at any addition. An addition that is broken costs its own piece and one calm line that names it. If the app ever fails to finish starting with additions, the next start skips them by itself.
- **It runs only after he said yes in the app.** A new addition, and one whose code changed, is not run until he answers «Να φορτωθεί;». So he is asked twice: once in the chat, when you write the file, and once by the app. Tell him so before you write anything.
- **It is not sent to the iPad.** Additions exist only in the installed app on his computer.
- **It keeps the rules of the app** (section 10). An addition is part of his study space, not a place where the rules are off.

## 2. The files

```
my/addons/
  addons.json            optional: { "format": "study-addons/1", "off": false, "disabled": ["x-…"], "order": ["x-…"] }
  README.md              in Greek, for him: one paragraph for each addition (start it from templates/addon/README.md)
  x-<name>/              one folder for each addition; the folder's name is the addition's id
    addon.json           what it is (below)
    main.js              the code: one function called on the spot, with one call of Study.addon (section 4); at most 200 KB
    style.css            optional (section 8)
    NOTES.md             what he asked for, in his words, with dates
```

**The id** is `x-` and then 2 to 30 lowercase Latin letters, digits or hyphens: `x-meres`, `x-simera`, `x-pinakas-2`. The folder's name, `"id"` in `addon.json` and the id given to `Study.addon` are the same text. Choose a short Greek word in Latin letters that says what it is.

**`addon.json`**, every field needed except `made`:

```json
{
  "format": "study-addon/1",
  "id": "x-meres",
  "title": "Μέρες ως την εξέταση",
  "what": "Δείχνει στην αρχική σε πόσες ημέρες είναι η επόμενη εξέταση κάθε μαθήματος.",
  "api": 1,
  "made": "2027-01-10"
}
```

`title` (Greek, at most 60 characters) is what the app shows him when it asks «Να φορτωθεί;» and in the list of his additions. `what` is one Greek sentence that says what the addition does and where it shows, in words he would use; he reads it before he says yes, so it must be true. `api` is the number of the app's interface the addition was written for: `1` today (section 13). `made` is the date you wrote it.

**`NOTES.md`** is how an addition is rebuilt later, by a Claude that remembers nothing. It holds his request in his own words with the date, what the addition does, how it is built (its form, what it reads, its `api`), and a dated line for every change. Start from `templates/addon/NOTES.md`.

**`addons.json`** belongs to the list as a whole. `"disabled"` names additions that are not loaded (the app's own switch writes it too); `"order"` puts some first, the rest follow by name; `"off": true` loads none (section 12). Read the file before you change it and keep what you do not change.

## 3. How the app loads one, and his yes

After its first screen, and after its own parts have loaded, the app:

1. loads nothing if he switched additions off, if `addons.json` says `"off": true`, or if the last start did not finish (section 12);
2. takes each folder of `my/addons/` in order, never one named in `disabled`;
3. reads `addon.json`, `main.js` and `style.css` and checks them: the format, the id (it must be the folder's name), `api`, the size, the forbidden words of section 9 in `main.js` (comments do not count), and that every selector of `style.css` is the addition's own. One that fails a check is not run and he is not asked about it; the app lists it with the reason (section 11);
4. compares the content of `main.js` and `style.css` with what he last said yes to. New or changed: the addition is **not run**, and one line asks him: «Το Claude έφτιαξε ή άλλαξε μια προσθήκη της εφαρμογής: «Μέρες ως την εξέταση». Να φορτωθεί;» with «Ναι, φόρτωσέ την», «Δες την πρώτα» and «Όχι τώρα». «Δες την πρώτα» shows him the title and the sentence `what`. «Όχι τώρα» asks again the next time he opens the app;
5. on his yes, adds the style, runs `main.js`, and calls the `setup` function it registered.

His yes is kept by the app itself. Do not try to record it for him: a hash written into `~/.med-study/app.json` by anything but the app does not count, and writing there is not your job. Every change to `main.js` or `style.css` asks him again, so make your changes in one go and tell him the app will ask once more.

He sees the result where the addition draws, and in the app under «Οι προσθήκες μου» (at the bottom of the column with his courses), which opens «Η εφαρμογή» at «Οι προσθήκες σου»: each addition with its title, its sentence, its date, its state («φορτώθηκε», «περιμένει το ναι σου», «δεν φορτώθηκε», «κλειστή») and a switch.

## 4. `main.js`

One function called on the spot, in strict mode, and inside it exactly one call of `Study.addon(id, setup)`:

```js
(function () {
  'use strict';
  var ID = 'x-simera';

  Study.addon(ID, function (app) {
    // say here which pieces the addition adds; nothing is drawn yet
    app.slots.add('home', { id: ID + '-home', draw: function () { return app.ui.node('p', { class: 'x-simera', text: 'Καλή μελέτη.' }); } });
  });
})();
```

- **Nothing happens when the file loads** except that one call: no file is read, nothing is drawn, nothing is asked, no timer starts. `setup(app)` only registers pieces. The app calls a piece's `draw` when the screen it belongs to is drawn, and again at every later draw of that screen, so a piece keeps nothing in variables between two draws.
- `Study.addon` is the only name of the app the file uses. Everything else comes through `app`, the argument of `setup` (section 5), and, for his files, through a module's `ctx` (section 7).
- If `setup` throws, the addition is not loaded and everything it had registered is taken back.
- If a piece throws later, the app draws «Αυτό το κομμάτι δεν άνοιξε.» in its place and goes on. At the third failure in one opening of the app, everything the addition registered is removed until the app is opened again.
- Helper functions go inside the outer function, beside the call. No other global name.

## 5. What `app` gives

This is the whole surface. There is nothing else, and no way to change or remove a piece of the app itself.

| member | what it does |
|---|---|
| `app.id`, `app.api` | the addition's id; the number of the app's interface (`1`) |
| `app.slots.add(name, piece)` | a piece of an existing screen, in one of the places of section 6. `piece`: `{ id, order?, when?(ctx), draw(ctx), leave?() }`. `draw` returns an element, a list of elements, `null` for nothing, or a promise of one of these. `order` is 100 by default; give 100 or more, so that the app's own pieces come first. `when` returning `false` skips the piece. `leave` is called when the piece goes off screen |
| `app.tabs.add(tab)` | one more tab in a course: `{ key, label, after?, when?(course), draw(body, course, extra) }`. `key` must be the addition's id or start with it and a hyphen (`'x-simera-tab'`). `label` is the Greek word on the tab. `after` is the key of the tab it follows (`'lectures'` by default; the app's own: `lectures`, `practice`, `xrays`, `learnings`, `glossary`, `outline`). `draw` fills the element `body`; `course` is the course as the app holds it (`course.slug`, `course.title`, `course.lectures`) |
| `app.screens.add(screen)` | a whole screen: `{ id, crumb?(args), back?(args), draw(view, args, extra), dock?, drops?, hold?() }`. `id` must be the addition's id or start with it and a hyphen. `draw` fills the element `view` and may return a function that is called when he leaves. `back` returns `{ label, go() }` for the «‹ …» way back, or `null`. `dock: false` hides the chat bar while the screen is up |
| `app.open(id, args)`, `app.close()` | open a screen (your own, or the view of your own module: section 7); go back to the place under it |
| `app.notices.set(id, notice)` | a calm line above the page: `{ text, key?, actions?: [{ label, run() }] }`, or `null` to take it away. `id` must be the addition's id or start with it and a hyphen. With a `key` the line gets «Εντάξει» and stays away until the key changes. A notice says something that happened; it is never a reminder (section 10) |
| `app.on(event, fn)` | `'library'`: the app has read his folder again. `'render'`: a screen is about to be drawn. `'started'` and `'loaded'` have already happened when an addition runs: a function given for one of them is called once, right after `setup` |
| `app.styles(css)` | adds a stylesheet from the code; the same rule as `style.css` (section 8). Prefer the file |
| `app.ui.node(tag, props, kids)` | an element. `props`: `text` (put in as plain text), `on: { click: fn }`, anything else as an attribute. `kids`: elements or strings (strings become text). `app.ui.button(label, kind)`, `app.ui.line(text, kind)` and `app.ui.copyPhrase(text)` make a button, a line and a «copy this sentence» button in the app's look |
| `app.go(course, tab, item)` | go to one of the app's own screens: `app.go()` home, `app.go('kardiologia')` a course, `app.go('kardiologia', 'lectures', '07-kardiaki-aneparkeia')` a lecture |
| `app.library()` | a copy of what the app knows of his folder: `[{ slug, title, lectures: [{ slug, number, title, … }], xrays: […] }]`. Names and counts only; the content of his files is reached through a module (section 7) |
| `app.canAsk()` | whether Claude can be asked from the app right now |
| `app.module(moduleObject)` | registers a module (section 7). Its `id` must be the addition's id. One module for each addition |

## 6. The places

| `name` | where the piece is drawn | `ctx` given to `when` and `draw` |
|---|---|---|
| `home` | at the end of the home screen, after his courses and after «Εξάσκηση» | `{ own() }` |
| `lecture.bar` | the bar on top of a lecture, after «Εξαγωγή» and the «Εξάσκηση» menu; for every lecture, with or without notes | `{ course, lecture, own() }`: the course and the lecture as the app holds them (`course.slug`, `lecture.slug`, `lecture.title`) |
| `slide.panel` | a small area above the picture of a slide that is open beside the notes. Keep it one row high: the picture needs the room | `{ path, course, lecture, n, own() }`: `n` is the slide's number |
| `foot` | the foot of the column with his courses, after the app's own buttons | `{}` |
| `app.sections` | the screen «Η εφαρμογή», after «Ενημερώσεις» and «Οι προσθήκες σου» | `{ args, own() }` |

A name that is not in this table is an error of the piece that names it; the app goes on. A tab's and a screen's `draw` get the same `own()` in their last argument: `extra.own()`.

Choose the smallest form that does what he asked: a button or a few lines on a screen that exists → a piece in a place; a page of a course → a tab; a page of its own → a screen; anything that reads the content of his files, keeps a file or asks Claude → a module.

## 7. His files: a module, and `own()`

An addition never reads or writes a file by its path. The one way to his lectures, his notes, his exam dates, his marks, and to a file of the addition's own, is a **module**: the same thing the nine parts of «Εξάσκηση» are. `tools/app/modules/INTERFACE.md` describes it whole (read it before writing one): a module gets a `ctx` object that reads his material (`ctx.courses()`, `ctx.slides(course, lecture)`, `ctx.lectureFile(…)`, `ctx.glossary(course)`), the files the other parts share (`ctx.shared.exams(course)`, `ctx.shared.marks(course)`, `ctx.shared.results(course)`), and its own files (`ctx.data`), and that asks Claude only inside a job he started with a press, with the line that says how many requests it makes and with «Διακοπή».

For an addition:

- the module's `id` is the addition's id (`x-meres`), and it is registered with `app.module({ id, title, places, render, summary? })`, not by pushing onto `window.StudyModules`;
- its card stands in «Εξάσκηση» under «Δικά σου», for each place it lists (`'home'`, `'course'`, `'lecture'`);
- its own files are in `my/courses/<course>/practice/x-<name>/`, written only through `ctx.data`;
- every rule of INTERFACE.md section 9 holds for it;
- its view is opened from a piece of the addition with `app.open('module', { id: 'x-meres', kind: 'home', course: null, lecture: null, args: {} })` (`kind: 'course'` with `course: slug`; `kind: 'lecture'` with `course` and `lecture`).

**`own()`: his files on any screen.** A module has no place on the home screen, on a lecture's bar or beside a slide; a piece has no way to a file. `own()` joins the two: in a piece (`ctx.own()`), a tab or a screen (`extra.own()`) of an addition that also registered a module, it gives that module's **quiet** `ctx`, the one INTERFACE.md gives to `summary`. It reads the module's own files and the shared ones; it cannot ask Claude (`ctx.job` throws) and must write nothing. It is made at the first call and ended when the piece is left.

`own()` gives `null` when the addition registered no module, or when the practice part of the app did not load this time. **The piece must then draw nothing** (return `null`), not an error and not an empty frame.

```js
draw: async function (ctx) {
  var own = ctx.own();
  if (!own) return null;
  var exams = await own.shared.exams('kardiologia');     // [] when he has entered none
  …
}
```

A read that fails because the file is there and cannot be read makes `ctx` throw an error with a Greek line: show `own.say(e)` in a quiet line, or draw nothing; never treat it as "no file".

## 8. Styles

Use the app's own classes first (INTERFACE.md section 8 lists them: `sec`, `note`, `row`, `quiet`, `small`, `card`, `box`, `fold`, `pill`, `empty`, `field`), and add as little CSS as you can.

`style.css`, and anything given to `app.styles`:

- **every selector starts with the addition's own class**: `.x-<name>` for its pieces, tabs and screens, `.m-x-<name>` inside the view of its module. Inside `@media` too. `.x-meres`, `.x-meres-list li`, `.x-meres:hover` are right; `body`, `.card`, `h2`, `.x-meresplus` are refused. Put the class on the outermost element you draw;
- only `@media`, `@supports` and `@container` blocks; no `@import`, `@font-face` or `@keyframes`, and no `url(`;
- colours and type only through the app's variables (`--page`, `--panel`, `--ink`, `--ink-soft`, `--line`, `--accent`, `--accent-wash`, `--warn`, `--warn-wash`, `--font-body`, `--font-display`, `--radius`), so that light, dark and print keep working. There is no red and no green "correct" colour: say it in words;
- no fixed width over 320 px; nothing smaller than 13 px; everything he can press is a real `<button type="button">`.

A style that breaks the first two rules stops the addition from loading (section 11).

## 9. What an addition may not do

- change or remove a piece of the app itself (there is no call for it);
- read or write a file by its path (a module's `ctx`, or `own()`, is the way);
- reach the platform, the network or the page's storage directly;
- start anything when it loads or on a timer;
- ask Claude outside a job of its module;
- show text from his files or from Claude except as plain text (`text` in `app.ui.node`, `textContent`) or through `ctx.ui.md`;
- remind him, count streaks, give points or badges;
- touch `tools/app/`.

The app refuses a `main.js` whose text, **with its comments taken out**, contains any of these words:

`window.claude` · `claude.use` · `desktop.` · `childProcess` · `localStorage` · `fetch(` · `XMLHttpRequest` · `WebSocket` · `innerHTML` · `outerHTML` · `insertAdjacentHTML` · `document.write` · `eval(` · `new Function` · `setInterval` · `tools/app` · `StudyShell`

The check is there to catch a mistake before it runs, and the reason it shows him names the word. It reads the text, not the meaning: a variable of your own called `desktop` (written `desktop.x`), or the words `tools/app` inside a string, are refused too, so name things otherwise. Inside a comment the words do no harm (the template's first comment names two of them). The list does not make everything else allowed: the eight lines above are the rule.

## 10. The product rules

They bind an addition exactly as they bind the app. Check each one before you tell him it is ready.

1. **Natural modern Greek** in everything he reads: second person singular, short sentences, no exclamation marks, no emoji, no praise and no scolding. Counts are written in both forms («1 διάλεξη», «3 διαλέξεις»). English and Latin terms stay as his slides write them.
2. **Everything from his material carries a slide reference** he can open: «(σ. 14)», «(Δ07 σ. 14)», through `ctx.ui.md` or `ctx.ui.slideRef`. What comes from a file he filled in himself (an exam date, a mark) says where he entered it.
3. **What Claude adds is visibly apart**: under «Εκτός του υλικού σου:» (`ctx.ui.outside`), never mixed into text from his slides. Never state what the lecturer said, stressed or will examine.
4. **A diagnostic image**: he looks first, the caption from his slides is second and is the answer, and anything Claude reads off the picture comes last, labelled «Μόνο AI, μη επιβεβαιωμένο» (`ctx.ui.aiOnly`), with positions as left or right of the image and no percentages.
5. **Claude is asked only after he pressed something** that said how many requests it makes; nothing is retried by itself, and nothing is asked from a timer, at load or when a screen opens.
6. **Never write after a read that failed; never delete.** `ctx.data.updateJson` does the first for you; what he removes goes to the Trash (`ctx.data.remove`), on his press of a button that names it.
7. **No streaks, badges, points, levels, countdowns that press, or reminders.** A number is a plain fact shown when he looks («Εξέταση σε 18 ημέρες»), never something he owes («σου μένουν 18»), and nothing appears by itself to call him back.
8. **It works at 1280 × 800 and at 820 wide**, by keyboard too.

## 11. When it does not load

The app says one line however many failed («Μία προσθήκη δεν φορτώθηκε. Η υπόλοιπη εφαρμογή δουλεύει κανονικά.») and lists each one under «Οι προσθήκες σου» with its reason. Beside it «Αντιγραφή για το Claude» copies the sentence «η προσθήκη x-… στην εφαρμογή μου βγάζει σφάλμα: …» with the reason; ask him for that when he says an addition does not show.

| the reason he reads | what is wrong | what to do |
|---|---|---|
| «Λείπει ή δεν διαβάζεται η περιγραφή της.» | `addon.json` is missing or is not JSON; its `format` is not `study-addon/1`; its `id` is not the folder's name or not of the form `x-…`; `title` or `api` is missing | fix `addon.json`, or the folder's name |
| «Είναι φτιαγμένη για παλιότερη έκδοση της εφαρμογής. Γράψε στο Claude: «προσάρμοσε τις προσθήκες μου».» | its `api` is outside what this version of the app loads | section 13 |
| «Κάνει κάτι που δεν επιτρέπεται σε προσθήκες (…).» | the bracket holds a forbidden word found in `main.js` (section 9), or the selector or rule of `style.css` that is not the addition's own (section 8) | do it the allowed way; do not hide the word |
| «Δεν φορτώθηκε: ….» | the error: `main.js` does not parse, throws while it loads or in `setup`, did not call `Study.addon` exactly once with its own id, is missing or over 200 KB; or `setup` used a key, an id or a style that is not its own | fix the code |
| «Δεν δούλεψε και έμεινε κλειστή ως την επόμενη φορά.» | a piece threw three times in one opening | find what throws in `draw`; guard what can be missing |

After a fix he closes and opens the app, and it asks «Να φορτωθεί;» again, because the code changed.

## 12. Starting without additions

- **By itself.** If a start with additions did not finish, the next start skips them once and says «Την προηγούμενη φορά η εφαρμογή δεν άνοιξε ως το τέλος, γι’ αυτό τώρα ξεκίνησε χωρίς τις προσθήκες σου.» with «Δες τις προσθήκες» and «Δοκίμασε με τις προσθήκες».
- **In the app.** Under «Οι προσθήκες σου» each addition has a switch («Να φορτώνεται»), and on top stands «Να φορτώνονται οι προσθήκες μου» for all of them. Both hold from the next opening.
- **From the chat**, when the app cannot draw its own screen («άνοιξε την εφαρμογή χωρίς τις προσθήκες μου», «η εφαρμογή δεν ανοίγει μετά την αλλαγή»): write `my/addons/addons.json` with `"off": true` (read it first and keep its other fields; if there is none, write `{ "format": "study-addons/1", "off": true }`), and tell him to open the app again. Then find what is wrong, fix it, and set `"off": false`.

To take one addition away, put its id in `"disabled"`. Its folder goes to the Trash only when he asks for that, and then through the Trash, never deleted for good.

## 13. Versions

`"api"` in `addon.json` is the number of the app's interface the addition was written for. The app loads an addition while that number is one it still supports; a newer app usually still loads an older addition. When the app stops supporting a number, the addition stays where it is, the app says «Είναι φτιαγμένη για παλιότερη έκδοση της εφαρμογής…», and he writes «προσάρμοσε τις προσθήκες μου»: read this file as it is then, read the addition's `NOTES.md` (what he asked for is the truth, not the old code), write the addition again for the present number, and add a dated line to `NOTES.md`. If the reason is shown for an addition whose `api` is higher than the app knows, the workspace is older than the addition: he needs «ενημέρωσε τον χώρο μου», not a rewrite.

## 14. Two worked examples

**A line on the home screen** (`templates/addon/`: the starting point for every addition). He said: «Θέλω να βλέπω στην αρχική πόσα μαθήματα και πόσες διαλέξεις έχω.» It needs only names and counts, so it is one piece in the place `home` that reads `app.library()`: no module, no file, no request. Its files are the template's four: `addon.json`, `main.js` (the piece, with its heading as `<h2 class="sec">` and one line in both number forms), `style.css` (two rules under `.x-paradeigma`) and `NOTES.md`. To start a new addition, copy those four files into `my/addons/x-<name>/` and change the id in all three places (the folder, `addon.json`, `var ID` in `main.js`) and in the class names.

**Days to the exam** (`templates/addon/examples/x-meres/`). He said: «Πρόσθεσε στην αρχική μου πόσες μέρες μένουν ως την εξέταση.» The dates are in a file of his (the ones he entered in «Πλάνο και συνδέσεις»), so the addition is a module plus a piece that reads through `own()`:

- the module `x-meres` (title «Μέρες ως την εξέταση», place `home`) reads `ctx.shared.exams(course)` for every course of `ctx.courses()`, keeps the next exam that has not passed, and counts the days from `ctx.today()`. Its view lists them; its `summary` gives the card's line through `ctx.text.cardLine`;
- the piece in `home` calls `ctx.own()`. `null` → it returns `null`. Otherwise it reads the same list through the quiet ctx and draws «Εξετάσεις» with one line for each course: «Καρδιολογία: Γραπτή εξέταση σε 18 ημέρες (28/1/2027)». No date entered → it draws nothing; it does not ask him to enter one;
- the wording is a fact, not a countdown: «σε 18 ημέρες», «αύριο», «σήμερα»; an exam that has passed is not shown; the view says where the dates come from («όπως τις έβαλες εσύ στο «Πλάνο και συνδέσεις»»);
- it writes nothing and asks Claude nothing, so there is no request line and no job.

Read both `main.js` files before writing your own: they are loaded by the app's tests as they stand.
