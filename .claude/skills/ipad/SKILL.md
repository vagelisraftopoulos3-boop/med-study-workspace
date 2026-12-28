---
name: ipad
description: Send the student's notes (with their versions, boards and revision sheets), book chapter notes, slides and X-rays to his private reading page so he can open them on his iPad or phone in the Claude app (iPad, κινητό, σελίδα ανάγνωσης). Use when he says "στείλε τις σημειώσεις μου στο iPad", "θέλω να τα βλέπω στο iPad", "ενημέρωσε το iPad", or asks how to read his notes away from the computer.
argument-hint: "[μάθημα ή διάλεξη]"
---

# The iPad reading page

The workspace itself only runs on his computer. This skill publishes a copy of what he reads (notes, revision sheets, slides, X-rays) to a **private page** on his own Claude account, «Η μελέτη μου (iPad)», laid out per course. It looks and works like the study app on his computer (`app` skill), but it is a separate page: every send gives a page a new version, and a new version of the app's own page would make the installed app ask for file access again. He opens it in the Claude app on the iPad (or in a browser), reads, taps a page reference to see the slide, and can ask from the bar at the bottom of every screen, which opens into a chat as on the computer (it answers from the open lecture, X-ray, book chapter, glossary, outline, «Τι κρατάω» or revision sheet, the open course, or, on the home screen, the course outlines; conversations stay on the iPad, and answers can be copied but not kept in `learnings.md`). «Βρες» works there too, and «Εξαγωγή» copies the text of a page. Material goes in on the computer; the iPad is for reading and asking: nothing is made, filed or changed from there, and the page shows no button for it.

Speak Greek. Arguments, if any: $ARGUMENTS

## 1. Can this session publish pages?

Publishing needs the artifact tools of the Claude app (a tool that publishes an artifact **from files on disk**, plus the tools that read an artifact's state, list its files and declare its capabilities). Look for them among your tools, loading them if they are deferred.

If they are not available, do not improvise another route. Tell him plainly that this computer's Claude cannot publish the reading page right now, record it with the `suggest` skill, and offer what works without it: keeping the workspace folder in iCloud Drive or OneDrive so the files in `my/` appear on the iPad, where a notes app that shows Markdown can open them.

If they are available, read their own guidance for publishing pages before the first publish of this session, as they require.

## 2. What gets sent

By default everything that is ready. If he named a course or lecture, only that.

- For every course: `learnings.md`, `glossary.md`, `outline.md`, and `revision-course.md` when it exists.
- For every lecture that has `notes.md`: `notes.md` and `digest.md`; `revision.md` and `board.md` when they exist; each further version (`notes-syntomes.md`, `notes-kanonikes.md`, `notes-analytikes.md`) whose length differs from that of `notes.md` (a version file with the same length is a leftover and is not sent: `docs/formats.md`, "Versions of one lecture's notes"); its slides; and every cut-out in `slides/zoom/` that one of those notes files shows as a picture.
- For every book chapter that has `notes.md`: that `notes.md`, the page images in its `pages/` folder, and the cut-outs in `pages/zoom/` that the notes show. Not its `digest.md`.
- For every X-ray that has `read.md`: `read.md` and its image. This includes films he read inside the study app.

It makes no difference whether a file was made here or by the study app: what is in the folder is what is sent.

Never send `source.pdf` files, `course.md`, `my/inbox/`, `my/profile.md`, `my/preferences.md`, `my/xray-calibration.md`, `my/feedback.md`, anything under `practice/`, or a folder whose name starts with `.new-` (the app is still making it).

The page is his alone: a published page starts visible only to its owner, and this skill never changes that. Tell him once, the first time, that it is private and that sharing it would show his lecturers' slides to whoever he shares it with.

**Slides cost time.** The publishing tool requires that you have looked at every file you publish. Slides you read in this session (for example right after making the notes) can go straight away. For a lecture whose slides you have not opened in this session (always the case for one the study app read), you must open each image first, which takes a few minutes per lecture. The same holds for the page images of a book chapter. So:

- right after `notes`, offer in one line to send that lecture to the iPad;
- for older lectures, and for lectures the app made, ask him whether he wants the slides too (slower) or only the notes for now (immediate). Without its slides a lecture still reads fine; tapping a page reference then says the slide has not been sent, and a figure inside the notes is left out.

## 3. Build the index

Write `my/.ipad/library.json` in the format from `docs/formats.md` (section "The study app and the iPad page"). It lists every course, lecture, book chapter and X-ray that is on the page **after** this send, not only what changed, with today's date and time in `synced`.

The page shows only what the index lists, so the optional members matter: `"revision": true` on a lecture or a course whose sheet is on the page, `"versions"` and `"board"` on a lecture, `"books"` with their chapters on a course, and `"from"` on a film (the `from:` line of its `read.md`). List a member only when its file is really on the page after this send; leave it out otherwise.

## 4. Publish

Where each file is served:

| File on the computer | Served as |
|----------------------|-----------|
| `tools/app/index.html` | `index.html` |
| `my/.ipad/library.json` | `library.json` |
| `my/courses/<course>/learnings.md`, `glossary.md`, `outline.md`, `revision-course.md` | `c/<course>/…` |
| `my/courses/<course>/lectures/<lecture>/notes.md`, `digest.md`, `revision.md`, `board.md`, `notes-syntomes.md`, `notes-kanonikes.md`, `notes-analytikes.md` | `c/<course>/lectures/<lecture>/…` |
| `my/courses/<course>/lectures/<lecture>/slides/pNNN.png` | `c/<course>/lectures/<lecture>/slides/pNNN.png` |
| `my/courses/<course>/lectures/<lecture>/slides/zoom/<name>.png` that the notes show | `c/<course>/lectures/<lecture>/slides/zoom/<name>.png` |
| `my/courses/<course>/books/<book>/chapters/<nn>/notes.md` | `c/<course>/books/<book>/chapters/<nn>/notes.md` |
| `my/courses/<course>/books/<book>/chapters/<nn>/pages/pNNN.png`, and `pages/zoom/<name>.png` that the notes show | `c/<course>/books/<book>/chapters/<nn>/pages/…` |
| `my/courses/<course>/xrays/<xray>/read.md` and its image | `c/<course>/xrays/<xray>/…` |

Every file is served at the same path it has under `my/courses/`, with `c/` in front; the links inside the notes rely on that. Do not send the `.txt` files from `slides/`, and send from `slides/zoom/` only the cut-outs that a notes file shows: the others are enlarged parts the app made for its own second look, or cut-outs of films.

If `my/ipad.json` exists (a workspace that sent notes under version 1.0.0), that page is the iPad page: move its contents under `"ipad"` in `my/page.json`, without `page-version`, and continue under "Later times".

**First time** (no `"ipad"` entry in `my/page.json`): `tools/app/index.html` has to be read to its end before it is published, and that read is large ("Later times" says what it costs). If this conversation already holds a lecture's work, do not start it here: tell him in one line that the first send is best done at the start of a new conversation, with «στείλε τις σημειώσεις μου στο iPad». Otherwise tell him what it costs, read the file, and publish a new page titled «Η μελέτη μου (iPad)» with `index.html`, `library.json` and the course pages. Never add these files to the app's page. Then add each lecture, book chapter and X-ray with further publishes to the same page, one lecture or chapter per publish, so that no single publish is too large; each publish changes only the files it names and keeps the rest. After the first publish, declare the page's capabilities so that questions work on the iPad: asking Claude, with images (`sample` with images, and nothing else). Then record the page under `"ipad"` in `my/page.json`:

```json
{ "ipad": { "slug": "…", "url": "…", "created": "2026-12-27", "page-version": "1.3.0", "sent": { "kardiologia": { "pages": "2026-12-27" }, "kardiologia/lectures/07-kardiaki-aneparkeia": { "notes": "2026-12-27", "slides": true } } } }
```

`docs/formats.md` says what the dates in `sent` stand for: one day for the text files of each folder. A file whose last change is on or after that day, or that the page does not hold, is sent with the next send: the day says nothing about the hour, and a file can change after a send on the same day (the study app adds to `learnings.md`, `glossary.md` and `outline.md` at any time, and makes versions, boards and sheets), so what changed on the day of the last send goes once more. These are small text files; sending one twice costs nothing.

**Later times:** read the page's current state to get the version to build on, then publish only what is new or changed on or after the day `my/page.json` says it was sent (the rule above), always together with the new `library.json`. Update `my/page.json`.

Send `index.html` again only if `page-version` is missing or is not the current `VERSION` (after a workspace update), and then set it. You must have read the file before you publish it, and it is large (about 630 KB in some 6,750 lines): reading it to its end can fill much of what one conversation holds, takes several minutes and costs him a real share of his usage limit. So:

- If this conversation already holds a lecture's work (you have just made notes, or opened slides), send the notes now and leave `index.html` and `page-version` as they are. The older page still opens and shows the new notes; it only lacks what the new version added. Tell him in one line that the iPad page itself is refreshed best at the start of a new conversation («ενημέρωσε το iPad»).
- Otherwise tell him in one line what the refresh costs, then read the file in parts to its end and publish it with the rest. If `my/page.json` has an `"app"` entry whose `page-version` is also old, offer to refresh the app's page in the same go, as the `app` skill describes (step 3), so that the file is read once; the app will then ask him for file access once more.

A page that was last sent by a version of the workspace before 1.3.0 carries no revision sheets, boards, further versions or book notes, and its index has no member for them. The first send after the update adds what exists, as part of "what is new": tell him in one line that these are now on the iPad too.

If a publish is refused for size or number of files, do not retry the same thing. Send that lecture without its slides, tell him, and record it with `suggest` (the page may have a limit on how much it can hold).

## 5. Tell him

In Greek, short:

- the link to the page, and that on the iPad he finds it in the Claude app among his artifacts, under the name «Η μελέτη μου (iPad)»;
- what was sent this time;
- the first time only: that the page is private to his account, that he can ask from the bar at the bottom of every screen, about whatever he has open (the first question asks his permission, and questions count against his Claude plan), and that new notes reach the iPad when he says «στείλε τις σημειώσεις μου στο iPad» (also what he made inside the study app: the app itself sends nothing), and that quizzes and flashcards are not on the page and stay on the computer.
