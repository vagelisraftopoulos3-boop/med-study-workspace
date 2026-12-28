---
name: customize
description: Change the study app «Η μελέτη μου» to the student's liking by writing an addition into my/addons/, never by editing the app (προσθήκες στην εφαρμογή). Use when he says "πρόσθεσε στην εφαρμογή μου…", "άλλαξε στην εφαρμογή…", "βγάλε αυτό που πρόσθεσες", "άνοιξε την εφαρμογή χωρίς τις προσθήκες μου", "προσάρμοσε τις προσθήκες μου", or "η εφαρμογή δεν ανοίγει μετά την αλλαγή".
argument-hint: "[τι θέλω να αλλάξει στην εφαρμογή]"
---

# Additions to the study app

What he asked for: $ARGUMENTS

He is not a programmer and never sees code. He says what he wants the app to do; you write an **addition**: a small folder under `my/addons/` that the app loads after everything else. An update never touches it, and a broken one cannot stop the app from opening.

**Never edit anything under `tools/app/`, and no other file of the workspace itself (`tools`, `docs`, `templates`, `.claude`, `CLAUDE.md`, anything `MANIFEST` lists).** The next update replaces those files, so the change would vanish without a word, and until then the app would be running code nobody tested. Everything you write for this skill goes under `my/addons/`.

If he only wants the app to start («άνοιξε την εφαρμογή χωρίς τις προσθήκες μου», «η εφαρμογή δεν ανοίγει μετά την αλλαγή»), go straight to step 9.

## 1. Say what will happen, in Greek

Speak Greek, briefly. Before you write anything, tell him in one sentence what will be added and where he will see it, and that he will be asked twice to allow it: once here, when the file is written, and once by the app, the first time it loads it («Να φορτωθεί;»). Nothing of the addition runs before his yes in the app.

## 2. Is it an addition at all?

Sort the wish first:

- **Something the app or a skill already does**: show him where it is and stop. `CLAUDE.md` lists what the app shows and makes; «Εξάσκηση» already has quizzes, cards, old exam papers, a plan with his exam dates, and his own marks on slides.
- **A preference that exists** (shorter notes, more tables, how answers read): that is `my/preferences.md` or the note style, not code. Do that instead.
- **A fault of the app, or a wish about how the app itself works**: record it with the `suggest` skill. An addition is not a patch; do not write one that tries to cover a bug.
- **Something new on a screen of the app**: an addition. Go on.

## 3. Read the reference

Read `docs/addons.md` whole: the files, the places, everything `app` gives, the rules, the words that stop an addition from loading, and two worked examples. When the addition needs the content of his lectures, a file of its own, or Claude, also read `tools/app/modules/INTERFACE.md`: such an addition is a module and works through that module's `ctx`.

## 4. Choose the smallest form

One addition, one purpose. Choose an id: `x-` and then a short Greek word in Latin letters (`x-meres`, `x-simera`; lowercase letters, digits and hyphens, 2 to 30 of them).

| he wants | the form |
|---|---|
| a button or a few lines on a screen that exists (home, a lecture, beside a slide) | a piece in a place |
| one more page in a course | a tab |
| anything that reads the content of his lectures or notes, keeps a file, or asks Claude | a module |
| something from his files shown on the home screen, on a lecture or beside a slide (exam dates, his marks) | a module, plus a piece that reads through `own()` |

## 5. Write it, from the template

Start from `templates/addon/` (for the last row of the table, from `templates/addon/examples/x-meres/`). Create `my/addons/<id>/` with:

- `addon.json`: `format`, `id` (the folder's name), `title` (Greek, what the app shows when it asks), `what` (one true Greek sentence: what it does and where it shows), `api` (the number `docs/addons.md` gives), `made` (today);
- `main.js`: one function called on the spot, with one call of `Study.addon('<id>', function (app) { … })`. Nothing else runs when the file loads;
- `style.css` only if it is needed: every selector starts with `.<id>`;
- `NOTES.md`: his request in his own words with today's date, what the addition does, how it is built. This is what a later Claude rebuilds it from.

Then add its paragraph to `my/addons/README.md` (create it from `templates/addon/README.md` the first time): what it does and where he sees it, in Greek, for him.

Writing under `my/addons/` asks for his approval. Tell him in one plain sentence what the file is before the prompt appears.

## 6. What an addition may and may not do

It may add: a section to the home screen, a tab to a course, a button or a block to a lecture, a small area beside a slide, a section to «Η εφαρμογή», a screen, a module.

It may not, ever:

- change or remove a piece of the app itself;
- read or write a file by its path: his files are reached only through a module's `ctx`, or through `own()` from a piece;
- reach the platform, the network or the page's storage directly;
- start anything when it loads or on a timer;
- ask Claude outside a job of its module (a job he started with a press, with the line that says how many requests it makes, and «Διακοπή»);
- show text from his files or from Claude except as plain text or through `ctx.ui.md`;
- remind him, count streaks or award anything;
- touch `tools/app/`.

The app refuses to load a `main.js` that uses, outside a comment, any of: `window.claude`, `claude.use`, `desktop.`, `childProcess`, `localStorage`, `fetch(`, `XMLHttpRequest`, `WebSocket`, `innerHTML`, `outerHTML`, `insertAdjacentHTML`, `document.write`, `eval(`, `new Function`, `setInterval`, `tools/app`, `StudyShell`. If you find yourself needing one, the wish is outside what an addition can do: step 11.

## 7. The rules of his study space, as a checklist

Before you say it is ready, check each one against what the addition puts on screen:

- [ ] natural modern Greek, second person singular, no exclamation marks, no praise, no scolding; counts in both forms («1 διάλεξη», «3 διαλέξεις»);
- [ ] everything from his material carries a slide reference he can open («(σ. 14)», «(Δ07 σ. 14)»);
- [ ] what Claude adds stands apart, under «Εκτός του υλικού σου:»; nothing claims what the lecturer said or stressed;
- [ ] a diagnostic image: he looks first, the caption second, the AI's reading last and labelled «Μόνο AI, μη επιβεβαιωμένο»;
- [ ] Claude is asked only after his press, never again by itself, never from a timer;
- [ ] nothing is written after a read that failed; nothing is deleted (the Trash, on his press);
- [ ] no streaks, badges, points, countdowns that press, or reminders: a number is a plain fact shown when he looks;
- [ ] no forbidden word outside a comment; every selector of `style.css` starts with `.<id>`; `"id"`, the folder's name and the id in `Study.addon` are the same.

## 8. Tell him what to do next

In Greek, two or three lines: close the app and open it again; it will ask once «Να φορτωθεί;» with the addition's name; after «Ναι, φόρτωσέ την» the new thing is at (say exactly where). Say that the app will ask again whenever you change the addition, and that he sees all of them under «Οι προσθήκες μου», at the bottom of the column with his courses, where each has a switch.

## 9. When it does not load, or the app does not open

- **The addition does not show.** Ask him to open «Οι προσθήκες μου» in the app, press «Αντιγραφή για το Claude» beside it and paste what he gets. It is a sentence that ends with the reason (`docs/addons.md`, "When it does not load", says what each reason means). Fix the file, tell him to close and open the app and to say yes once more. Repeat until it loads; do not guess without the reason.
- **The app does not open, or opens and breaks.** First write `my/addons/addons.json` with `"off": true` (read the file first and keep its other fields; if there is none, write `{ "format": "study-addons/1", "off": true }`) and tell him to open the app again: it starts without any addition. Then find the fault, fix it, set `"off": false`, and tell him to open it once more. If the app still does not open with additions off, the fault is not an addition: that is the `app` skill («η εφαρμογή μελέτης δεν ανοίγει»).

## 10. Removing, and old additions

- «βγάλε αυτό που πρόσθεσες»: put the addition's id in `"disabled"` in `my/addons/addons.json` and take its paragraph out of the README's list of what is on. Its folder stays; move it to the Trash only when he asks for that in so many words. Never delete it for good.
- «προσάρμοσε τις προσθήκες μου» (the app says an addition «είναι φτιαγμένη για παλιότερη έκδοση της εφαρμογής»): read `docs/addons.md` as it is now and the addition's `NOTES.md`, write the addition again for the present `api` from what he asked for (not by patching the old code), and add a dated line to `NOTES.md`.

## 11. A wish the app cannot carry

When what he wants needs something an addition may not do, or a change inside one of the app's own screens, say so plainly in one or two lines, offer the nearest thing that can be done, and record the wish with the `suggest` skill. Do not patch the app.
