---
name: update
description: Update the study workspace to its newest version without touching the student's courses, notes or preferences (ενημέρωση). Use when he says "ενημέρωσε τον χώρο μου", "υπάρχει νέα έκδοση;", or types /update.
---

# Update the workspace

An update replaces the workspace's own files (the instructions, skills, tools, guide) with the newest version. It never touches `my/`, where everything of his lives. Speak Greek; tell him in one sentence what you are about to do before you download anything.

## 1. Where the workspace comes from

Read the file `SOURCE`. It holds one line, the repository address (`https://github.com/OWNER/REPO`). If it is missing or does not hold a real address, ask him for the link he was given when the workspace was set up, and write it into `SOURCE`.

The archive address is that address followed by `/archive/refs/heads/main.tar.gz`.

## 2. Download into a staging folder, change nothing yet

Read the current `VERSION`.

Bash (macOS, or Windows with Git Bash):

```
rm -rf .update && mkdir .update && curl -fsSL "<archive address>" -o .update/ws.tgz && tar -xzf .update/ws.tgz -C .update --strip-components=1 && rm .update/ws.tgz
```

Windows PowerShell (use exactly these forms: `curl.exe`, `tar.exe`, no `&&`, no pipe):

```
if (Test-Path .update) { Remove-Item -Recurse -Force .update }; New-Item -ItemType Directory .update | Out-Null; curl.exe -fsSL -o .update/ws.tgz "<archive address>"; if ($LASTEXITCODE -eq 0) { tar.exe -xzf .update/ws.tgz -C .update --strip-components=1; Remove-Item .update/ws.tgz }
```

If the download or unpacking fails, delete `.update`, tell him it could not be downloaded right now and that nothing was changed, and stop.

Check that `.update/VERSION`, `.update/MANIFEST` and `.update/CLAUDE.md` exist. If not, delete `.update`, say the download was incomplete, and stop.

Then save the old list of workspace paths, because step 4 replaces `MANIFEST` itself: copy the current `MANIFEST` to `.update/OLD-MANIFEST` (Bash: `cp MANIFEST .update/OLD-MANIFEST`; PowerShell: `Copy-Item MANIFEST .update/OLD-MANIFEST`). Do this once, here, and not again if step 4 is repeated.

## 3. Is there anything new?

Compare `.update/VERSION` with `VERSION`. If they are the same, delete `.update`, tell him he already has the newest version (give the number), and stop.

## 4. Replace only the workspace's own files

`MANIFEST` lists, one per line, the paths that belong to the workspace. Lines starting with `#` are comments.

1. For every path in the **new** manifest (`.update/MANIFEST`): remove the current file or folder at that path, then copy the one from `.update/` into place.
2. For every path that is in the **old** manifest (`.update/OLD-MANIFEST`, not `MANIFEST`, which step 1 has just replaced) but not in the new one: remove it. It was dropped from the workspace.
3. Never touch `my/` or `SOURCE`, and never touch any path that is in neither manifest.
4. Delete `.update`.

If a step fails halfway, do not stop there: repeat step 4 from the start (it is safe to repeat), and if it still fails tell him exactly which file could not be replaced.

## 5. Tell him what changed

Read `CHANGELOG.md` and tell him, in Greek and in a few lines, what is new in every version newer than the one he had. Then say that his courses, notes and preferences were not touched.

If the instructions you are working under changed in this update (`CLAUDE.md` or a skill), tell him the changes take full effect when he starts a new conversation.

If `my/page.json` has an `"app"` entry whose `page-version` is not the new `VERSION`, the study app on his computer is still the old one; the same holds for his iPad page, under `"ipad"`. Tell him so in one line and offer to refresh what he has. Both pages are the same file, `tools/app/index.html`, which you must read to its end before publishing: it is large (about 630 KB), so the read takes several minutes and a real share of his usage limit, and it is done once for both. Say that when you offer.

- He has the app (with or without the iPad page) and agrees: read the new `.claude/skills/app/SKILL.md` and follow its step 3, which publishes the file to the app's page and, in the same go, to the iPad page (only `index.html` there; the notes on it stay), and sets each `page-version`. Tell him the app will ask for file access once more, which is expected.
- He has only the iPad page and agrees: read the new `.claude/skills/ipad/SKILL.md` and follow "Later times" in its step 4.
- He would rather wait, or this conversation is already long: tell him to write «φτιάξε την εφαρμογή μελέτης» (or «ενημέρωσε το iPad») at the start of a new conversation. Until then both pages work as before.

If `my/feedback.md` has lines marked «κατάσταση: ανοιχτό» that the changelog shows were addressed, mark them «κατάσταση: έγινε στην έκδοση X» and mention it.
