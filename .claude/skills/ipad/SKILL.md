---
name: ipad
description: Send the student's notes, slides and X-rays to his private reading page so he can open them on his iPad or phone in the Claude app (iPad, κινητό, σελίδα ανάγνωσης). Use when he says "στείλε τις σημειώσεις μου στο iPad", "θέλω να τα βλέπω στο iPad", "ενημέρωσε το iPad", or asks how to read his notes away from the computer.
argument-hint: "[μάθημα ή διάλεξη]"
---

# The iPad reading page

The workspace itself only runs on his computer. This skill publishes a **private page** on his own Claude account that holds his notes, slides and X-rays, laid out per course. He opens it in the Claude app on the iPad (or in a browser), reads, taps a page reference to see the slide, and can ask questions about the open lecture. Material goes in on the computer; the iPad is for reading and asking.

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
| `tools/ipad/index.html` | `index.html` |
| `my/.ipad/library.json` | `library.json` |
| `my/courses/<course>/learnings.md`, `glossary.md`, `outline.md` | `c/<course>/…` |
| `my/courses/<course>/lectures/<lecture>/notes.md`, `digest.md` | `c/<course>/lectures/<lecture>/…` |
| `my/courses/<course>/lectures/<lecture>/slides/pNNN.png` | `c/<course>/lectures/<lecture>/slides/pNNN.png` |
| `my/courses/<course>/xrays/<xray>/read.md` and its image | `c/<course>/xrays/<xray>/…` |

Do not send the `.txt` files from `slides/`.

**First time** (no `my/ipad.json`): publish a new page titled «Η μελέτη μου» with `index.html`, `library.json` and the course pages. Then add each lecture and X-ray with further publishes to the same page, one lecture per publish, so that no single publish is too large; each publish changes only the files it names and keeps the rest. After the first publish, declare the page's capabilities so that questions work on the iPad: asking Claude, with images. Then write `my/ipad.json`:

```json
{ "slug": "…", "url": "…", "created": "2026-12-27", "sent": { "kardiologia/lectures/07-kardiaki-aneparkeia": { "notes": "2026-12-27", "slides": true } } }
```

**Later times:** read the page's current state to get the version to build on, then publish only what is new or changed since `my/ipad.json` says it was sent, always together with the new `library.json`. Send `index.html` again only if `tools/ipad/index.html` changed (after a workspace update). Update `my/ipad.json`.

If a publish is refused for size or number of files, do not retry the same thing. Send that lecture without its slides, tell him, and record it with `suggest` (the page may have a limit on how much it can hold).

## 5. Tell him

In Greek, short:

- the link to the page, and that on the iPad he finds it in the Claude app among his artifacts, under the name «Η μελέτη μου»;
- what was sent this time;
- the first time only: that the page is private to his account, that he can ask about a lecture at the bottom of its notes (the first question asks his permission, and questions count against his Claude plan), and that new notes reach the iPad when he says «στείλε τις σημειώσεις μου στο iPad», and that notes from books, revision sheets and practice files are not on the page yet and stay on the computer.
