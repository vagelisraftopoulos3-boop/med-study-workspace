---
name: ipad
description: Send the student's notes, slides and X-rays to his private reading page so he can open them on his iPad or phone in the Claude app (iPad, κινητό, σελίδα ανάγνωσης). Use when he says "στείλε τις σημειώσεις μου στο iPad", "θέλω να τα βλέπω στο iPad", "ενημέρωσε το iPad", or asks how to read his notes away from the computer.
argument-hint: "[μάθημα ή διάλεξη]"
---

# The iPad reading page

The workspace itself only runs on his computer. This skill publishes a copy of his notes, slides and X-rays to a **private page** on his own Claude account, «Η μελέτη μου (iPad)», laid out per course. It looks and works like the study app on his computer (`app` skill), but it is a separate page: every send gives a page a new version, and a new version of the app's own page would make the installed app ask for file access again. He opens it in the Claude app on the iPad (or in a browser), reads, taps a page reference to see the slide, and can ask from the question bar at the bottom of every screen (it answers from the open lecture or X-ray, the open course, or, on the home screen, the course outlines). Material goes in on the computer; the iPad is for reading and asking.

Speak Greek. Arguments, if any: $ARGUMENTS

## 1. Can this session publish pages?

Publishing needs the artifact tools of the Claude app (a tool that publishes an artifact **from files on disk**, plus the tools that read an artifact's state, list its files and declare its capabilities). Look for them among your tools, loading them if they are deferred.

If they are not available, do not improvise another route. Tell him plainly that this computer's Claude cannot publish the reading page right now, record it with the `suggest` skill, and offer what works without it: keeping the workspace folder in iCloud Drive or OneDrive so the files in `my/` appear on the iPad, where a notes app that shows Markdown can open them.

If they are available, read their own guidance for publishing pages before the first publish of this session, as they require.

## 2. What gets sent

By default everything that is ready: every course, every lecture that has `notes.md`, every X-ray that has `read.md`, and each course's `learnings.md`, `glossary.md` and `outline.md`. If he named a course or lecture, only that.

Never send `source.pdf` files, `my/inbox/`, `my/profile.md`, `my/preferences.md` or `my/feedback.md`.

The page is his alone: a published page starts visible only to its owner, and this skill never changes that. Tell him once, the first time, that it is private and that sharing it would show his lecturers' slides to whoever he shares it with.

**Slides cost time.** The publishing tool requires that you have looked at every file you publish. Slides you read in this session (for example right after making the notes) can go straight away. For a lecture whose slides you have not opened in this session, you must open each image first, which takes a few minutes per lecture. So:

- right after `notes`, offer in one line to send that lecture to the iPad;
- for older lectures, ask him whether he wants the slides too (slower) or only the notes for now (immediate). Without its slides a lecture still reads fine; tapping a page reference then says the slide has not been sent.

## 3. Build the index

Write `my/.ipad/library.json` in the format from `docs/formats.md` (section "iPad page"). It lists every course, lecture and X-ray that is on the page **after** this send, not only what changed, with today's date and time in `synced`.

## 4. Publish

Where each file is served:

| File on the computer | Served as |
|----------------------|-----------|
| `tools/app/index.html` | `index.html` |
| `my/.ipad/library.json` | `library.json` |
| `my/courses/<course>/learnings.md`, `glossary.md`, `outline.md` | `c/<course>/…` |
| `my/courses/<course>/lectures/<lecture>/notes.md`, `digest.md` | `c/<course>/lectures/<lecture>/…` |
| `my/courses/<course>/lectures/<lecture>/slides/pNNN.png` | `c/<course>/lectures/<lecture>/slides/pNNN.png` |
| `my/courses/<course>/xrays/<xray>/read.md` and its image | `c/<course>/xrays/<xray>/…` |

Do not send the `.txt` files from `slides/`.

If `my/ipad.json` exists (a workspace that sent notes under version 1.0.0), that page is the iPad page: move its contents under `"ipad"` in `my/page.json`, without `page-version`, and continue under "Later times".

**First time** (no `"ipad"` entry in `my/page.json`): publish a new page titled «Η μελέτη μου (iPad)» with `index.html`, `library.json` and the course pages. Never add these files to the app's page. Then add each lecture and X-ray with further publishes to the same page, one lecture per publish, so that no single publish is too large; each publish changes only the files it names and keeps the rest. After the first publish, declare the page's capabilities so that questions work on the iPad: asking Claude, with images (`sample` with images, and nothing else). Then record the page under `"ipad"` in `my/page.json`:

```json
{ "ipad": { "slug": "…", "url": "…", "created": "2026-12-27", "page-version": "1.1.0", "sent": { "kardiologia/lectures/07-kardiaki-aneparkeia": { "notes": "2026-12-27", "slides": true } } } }
```

**Later times:** read the page's current state to get the version to build on, then publish only what is new or changed since `my/page.json` says it was sent, always together with the new `library.json`. Send `index.html` again only if `page-version` is missing or is not the current `VERSION` (after a workspace update), and then set it. Update `my/page.json`.

If a publish is refused for size or number of files, do not retry the same thing. Send that lecture without its slides, tell him, and record it with `suggest` (the page may have a limit on how much it can hold).

## 5. Tell him

In Greek, short:

- the link to the page, and that on the iPad he finds it in the Claude app among his artifacts, under the name «Η μελέτη μου (iPad)»;
- what was sent this time;
- the first time only: that the page is private to his account, that he can ask from the bar at the bottom of every screen, about whatever he has open (the first question asks his permission, and questions count against his Claude plan), and that new notes reach the iPad when he says «στείλε τις σημειώσεις μου στο iPad», and that notes from books, revision sheets and practice files are not on the page yet and stay on the computer.
