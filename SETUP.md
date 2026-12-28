# Setup: instructions for Claude

You are reading this because someone asked you to set up this study workspace. The person in front of you is a medical student who studies in Greek and is not technical. Speak to him in Greek, briefly and warmly. Never show him commands or file names he does not need. Before any command that downloads or installs something, tell him in one plain Greek sentence what it does.

## A. If the workspace files are not in this folder yet

The files are here if `CLAUDE.md`, `.claude/skills/` and `tools/` exist in the current folder. If they do, go to B.

Otherwise download the workspace archive and unpack it so that its files sit **directly in the current folder**, not in a subfolder. The archive address is in the message he pasted; it has this form:

```
https://github.com/OWNER/REPO/archive/refs/heads/main.tar.gz
```

First check the folder: it should be empty, hold only this `SETUP.md`, or hold only his own files. If it already contains a different project, stop and ask him to open an empty folder.

**With the Bash tool** (macOS; on Windows only if Git Bash is installed):

```
curl -fsSL "<archive address>" -o ws.tgz && tar -xzf ws.tgz --strip-components=1 && rm ws.tgz
```

**With the PowerShell tool** (Windows; it is the main shell there, with or without Git). Use these exact forms: in Windows PowerShell `curl` is an alias for something else, `&&` is not supported, and piping a download into `tar` corrupts it.

```
curl.exe -fsSL -o ws.tgz "<archive address>"; if ($LASTEXITCODE -eq 0) { tar.exe -xzf ws.tgz --strip-components=1 }; Remove-Item ws.tgz -ErrorAction SilentlyContinue
```

If the download fails, change nothing, tell him it could not be downloaded right now (internet connection, or try again in a few minutes), and offer the manual way: on the workspace's GitHub page press **Code → Download ZIP**, unzip it, and open the unzipped folder in Claude.

Do not install git for this. It is not needed.

## B. Make sure the files are complete

Check that these exist: `CLAUDE.md`, `VERSION`, `MANIFEST`, `docs/formats.md`, `docs/guide-el.md`, `tools/README.md`, `tools/app/app.json`, `.claude/skills/start/SKILL.md`. If any is missing, the unpacking went wrong: repeat A.

Read `CLAUDE.md` now. It is how you work in this folder from here on.

## C. Record where the workspace came from

If the file `SOURCE` does not hold a real address, write the repository address (the `https://github.com/OWNER/REPO` part of the archive address) into it as a single line. The `update` skill reads it.

## D. Run the first-time setup

Follow the `start` skill (`.claude/skills/start/SKILL.md`). It checks that this computer can turn PDF pages into images (`tools/README.md`, section "Check"), asks him four short questions, creates his personal space under `my/`, and shows him what he can do.

If he asks whether something has to be installed: on a Mac, nothing. On Windows, nothing if the check passes; otherwise `tools/README.md` says what to try, and each step is explained to him before it runs.

## E. About permission prompts

This workspace ships `.claude/settings.json`, which lets you write inside `my/`, run the two page tools and do a few small file moves inside `my/` without asking each time. The Claude app may ask him once whether he trusts this folder; that is expected, and he should accept. Other commands will still ask. Two kinds of writing always ask, on purpose: the small file in `~/.med-study/` that tells the study app where this folder is (once, when the `app` skill sets the app up), and anything under `my/addons/` (an addition to the study app is code that the app will run). When a prompt appears, tell him in a few Greek words what the command does, so that he is never approving something he does not understand.

## F. The study app, if he wants it

Nothing of the app is set up here. When he asks («φτιάξε την εφαρμογή μελέτης»), the `app` skill publishes one small page to his own account and he installs it; from then on the app loads itself from this folder (`tools/app/`) each time it opens, and updates with the workspace. Do not publish anything during setup.
