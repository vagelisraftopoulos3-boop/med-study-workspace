---
name: update
description: Update the study workspace to its newest version, or put its own files back in place when some are missing or damaged, without touching the student's courses, notes or preferences (ενημέρωση, επισκευή). Use when he says "ενημέρωσε τον χώρο μου" (also when a screen of the study app told him to write it, even if he already has the newest version), "υπάρχει νέα έκδοση;", or types /update.
---

# Update the workspace

An update replaces the workspace's own files (the instructions, skills, tools, guide, and the study app's code under `tools/app/`) with the newest version. It never touches `my/`, where everything of his lives. Speak Greek; tell him in one sentence what you are about to do before you download anything.

**The study app can update itself.** From 1.4 the installed app looks for a new version when it opens and has «Έλεγχος για ενημερώσεις» at its foot; there «Ενημέρωση» does what this skill does, with one press and no new permission. If he has the app (`my/page.json` has an `"app"` entry with `"shell"`), say so once, in one line, for next time. Do the whole job here all the same: this skill needs nothing from the app, and it is also the **repair**. The app's screens send him here with «ενημέρωσε τον χώρο μου» when the folder is older than the app's window, when a file of the app is missing or unreadable, and when an update of its own was left half way. In those cases he may already have the newest version, and the job is to put the files back (step 3).

Never edit a file under `tools/app/` or any other workspace file by hand to mend it. The way to mend is this skill.

## 1. Where the workspace comes from

Read the file `SOURCE`. It holds one line, the repository address (`https://github.com/OWNER/REPO`). If it is missing or does not hold a real address, ask him for the link he was given when the workspace was set up, and write it into `SOURCE`.

The archive address is that address followed by `/archive/refs/heads/main.tar.gz`.

## 2. Download into a staging folder, change nothing yet

Read the current `VERSION`.

**First, before the command below** (its first act is to remove `.update`): look whether `.update/app/journal.json` exists, and if it does, read it and remember its `"state"`. That file is the app's own record of an update it made. `confirmed`, `rolled-back` and `told` mean it finished; anything else (`swapping`, `swapped`, `restoring`, `stuck`, or a file that is not JSON) means an update of the app was left half way, and step 3 must then repair. If the state is `swapping` or `restoring`, ask him to close the study app before you go on: it may be moving files at this moment.

Bash (macOS, or Windows with Git Bash):

```
rm -rf .update && mkdir .update && curl -fsSL "<archive address>" -o .update/ws.tgz && tar -xzf .update/ws.tgz -C .update --strip-components=1 && rm .update/ws.tgz
```

Windows PowerShell (use exactly these forms: `curl.exe`, `tar.exe`, no `&&`, no pipe):

```
if (Test-Path .update) { Remove-Item -Recurse -Force .update }; New-Item -ItemType Directory .update | Out-Null; curl.exe -fsSL -o .update/ws.tgz "<archive address>"; if ($LASTEXITCODE -eq 0) { tar.exe -xzf .update/ws.tgz -C .update --strip-components=1; Remove-Item .update/ws.tgz }
```

If the download or unpacking fails, delete `.update`, tell him it could not be downloaded right now and that nothing was changed, and stop.

Check that `.update/VERSION`, `.update/MANIFEST`, `.update/CLAUDE.md` and `.update/tools/app/app.json` exist. If not, delete `.update`, say the download was incomplete, and stop.

Then save the old list of workspace paths, because step 4 replaces `MANIFEST` itself: copy the current `MANIFEST` to `.update/OLD-MANIFEST` (Bash: `cp MANIFEST .update/OLD-MANIFEST`; PowerShell: `Copy-Item MANIFEST .update/OLD-MANIFEST`). Do this once, here, and not again if step 4 is repeated. If the folder has no `MANIFEST` (it is one of the files that went missing), use the new one as the old list.

## 3. Is there anything new, and is the folder whole?

Compare `.update/VERSION` with `VERSION`.

**They differ** (or `VERSION` is missing): there is a new version. Go on to "Before step 4".

**They are the same.** Stop here only when the folder is whole, which means all three of these:

1. every path listed in `MANIFEST` exists;
2. `tools/app/app.json` is there and is JSON, and every file it names exists with exactly the size it gives in `bytes`: each `path` of `files` (under `tools/app/`), each `local` of `libs`, and `tools/app/index.html` against `page`. When he came with a sentence from a screen of the app («ενημέρωσε τον χώρο μου» after «Η εφαρμογή δεν άνοιξε», «Ο χώρος μελέτης θέλει ενημέρωση» or «Η προηγούμενη έκδοση δεν επανήλθε», or sent on by the `app` skill), check each file's `sha256` too;
3. the journal you noted in step 2 was absent, or its state was `confirmed`, `rolled-back` or `told`.

Sizes and hashes in one command each, to compare with `app.json` (run from the workspace folder; tell him in a few words what the command does): Bash `wc -c tools/app/*.* tools/app/modules/*.js tools/app/vendor/*.js` and `shasum -a 256 tools/app/*.* tools/app/modules/*.js tools/app/vendor/*.js`; PowerShell `Get-ChildItem tools/app -Recurse -File | ForEach-Object { "$($_.Length) $($_.FullName)" }` and `Get-ChildItem tools/app -Recurse -File | Get-FileHash -Algorithm SHA256`. If a check cannot be made, count the folder as not whole: repairing a whole folder harms nothing.

- **Whole:** delete `.update`, tell him he already has the newest version (give the number), do the two small things at the end of step 5 (the page, and `my/feedback.md`), and stop.
- **Not whole:** carry out step 4 anyway, from the fresh download. It puts every file of the workspace back in its place. Then tell him: «Είχες ήδη την πιο νέα έκδοση. Τα αρχεία της εφαρμογής ξαναμπήκαν στη θέση τους.», ask him to press «Δοκίμασε ξανά» in the app (or to close it and open it again), and go to step 5 without the list of changes.

## Before step 4: a version that also changes the app's window

Read `"shell"` in `.update/tools/app/app.json` (a whole number) and `"shell"` under `"app"` in `my/page.json`.

- **No `"app"` entry**, or **the two are equal**, or **the `"app"` entry has no `"shell"`** (his app is still the page from before 1.4, which carries its own code and works over any folder): go on to step 4.
- **The new number is higher than his page's:** this version's code does not open in the window he has; the app's page has to be published again in the same go, or the folder would be ahead of the window and the app would stop on «Το παράθυρο της εφαρμογής θέλει νέα έκδοση». So, before anything is replaced:
  1. check that this session can publish pages (the `app` skill's step 2);
  2. tell him in one sentence that this version also changes the app's own window, and that the app will therefore ask him once more for file access.

  If the publishing tools are not there, or he says no: delete `.update`, change nothing, tell him that nothing was changed and why (without the tools: that this version has to be installed from a Claude that can publish pages, and record it with `suggest`). If the tools are there and he agrees: go on, and after step 4 the republish (the new `app` skill's step 3) is **part of the update**, not an offer.

## 4. Replace only the workspace's own files

`MANIFEST` lists, one per line, the paths that belong to the workspace. Lines starting with `#` are comments.

1. For every path in the **new** manifest (`.update/MANIFEST`) **except `VERSION`**: remove the current file or folder at that path, then copy the one from `.update/` into place.
2. For every path that is in the **old** manifest (`.update/OLD-MANIFEST`, not `MANIFEST`, which step 1 has just replaced) but not in the new one: remove it. It was dropped from the workspace.
3. **Last of all, replace `VERSION`.** The number says "this folder is whole at this version" to the app and to this skill, so it moves only when everything else is in place. If the work stops before this, the next «ενημέρωσε τον χώρο μου» still sees the old number and does everything again.
4. Never touch `my/` or `SOURCE`, and never touch any path that is in neither manifest.
5. Delete `.update` (with it goes `.update/app/`, the app's own staging and journal: right, because every workspace file now comes from the fresh download).

If a step fails halfway, do not stop there: repeat step 4 from the start (it is safe to repeat), and if it still fails tell him exactly which file could not be replaced.

## 5. Tell him what changed

Read `CHANGELOG.md` and tell him, in Greek and in a few lines, what is new in every version newer than the one he had. Then say that his courses, notes, preferences and additions were not touched.

- **The app, if it is open.** Tell him to close the study app and open it again, so that it runs the new version. (An open app also notices by itself and shows «Ο χώρος μελέτης άλλαξε έκδοση…» with «Άνοιξε ξανά τώρα».) The app does **not** ask for file access again because of an update.
- **This conversation.** If the instructions you are working under changed (`CLAUDE.md` or a skill), tell him the changes take full effect when he starts a new conversation.
- **The app's page.** Compare `"shell"` under `"app"` in `my/page.json` with `"shell"` in the new `tools/app/app.json`. Equal: nothing is published, whatever `page-version` says. Lower (the case of "Before step 4"): read the new `.claude/skills/app/SKILL.md` and carry out its step 3 now. No `"shell"` at all: his installed app is still the page from before 1.4. It keeps working as it did, but it shows none of what the folder now has («Εξάσκηση», the app's own updates, additions). Tell him so in one line and offer to bring the app up to date: with his yes, follow the new `app` skill's step 3 (one small file; the app will ask for file access once, for the last time in a long while). If he would rather wait, tell him to write «φτιάξε την εφαρμογή μελέτης» when he wants it.
- **The iPad.** If `my/page.json` has an `"ipad"` entry: the iPad gets the new version the next time he sends notes («στείλε τις σημειώσεις μου στο iPad»); the `ipad` skill then sends the reader's new files once. Nothing is sent now unless he asks.
- **`my/feedback.md`.** If it has lines marked «κατάσταση: ανοιχτό» that the changelog shows were addressed, mark them «κατάσταση: έγινε στην έκδοση X» and mention it. Do this **also when nothing was new**: the app may have updated itself since the line was written, and then nobody did it.
