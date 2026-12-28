# The workspace's tools

Two things live in this folder: the tools that turn PDF pages into images (this page, from here to "On a Mac"), and the study app, `tools/app/` (the last section, for whoever maintains the workspace). The installed study app runs the same two page tools itself, by these names and with these arguments, when it makes notes; a page published by an older version does too. So their names, their modes and their arguments must not change.

# Turning PDF pages into images

Claude reads his lectures and books as page images, because figures, tables and X-rays are not in a PDF's text. These tools make one PNG per page, and can enlarge a part of a page for a closer look. They need nothing installed: each uses what the operating system already has.

Always pass paths in quotes. Run the commands from the workspace folder. On Windows write paths with forward slashes (`tools/selftest.pdf`, `my/inbox/x.pdf`), as below: in Git Bash an unquoted backslash is silently removed, PowerShell accepts forward slashes, and the pre-approved commands in `.claude/settings.json` are written with forward slashes.

## Which tool

| Computer | Tool | State |
|----------|------|-------|
| Mac | `tools/pdf-pages-mac.js` | Tested. Also writes each page's text to `pNNN.txt`. |
| Windows 10 / 11 | `tools/pdf-pages-win.ps1` | Written from Microsoft's documented API but **not yet tested on a real Windows computer**. Images only, no text files. |

## Check

Do this once during setup, and again whenever page images fail.

1. Make the test page into an image:

   Mac:
   ```
   osascript -l JavaScript tools/pdf-pages-mac.js render "tools/selftest.pdf" "my/.selftest"
   ```
   Windows (always through `powershell.exe`, even if your shell is PowerShell 7 or Git Bash):
   ```
   powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/pdf-pages-win.ps1 -Mode render -Pdf "tools/selftest.pdf" -OutDir "my/.selftest"
   ```
2. The tool prints one line of JSON. `"written":1` (or `"alreadyThere":1`) means it worked; `"error"` or a non-empty `"failed"` means it did not. On Windows, when `"failed"` is not empty, `"firstError"` holds the reason for the first failed page, and Greek letters inside an error message arrive as `\uXXXX` escapes: decode them before quoting the message.
3. Open `my/.selftest/p001.png` and read it. It must show the title «Δοκιμαστική σελίδα», two bullet lines, a chart with three bars Α, Β, Γ, and a line of small print at the bottom. If you can read the small print, the size is enough.
4. Delete the test folder with exactly this command, which is pre-approved so that he is not asked to approve a delete: with the Bash tool `rm -rf my/.selftest`; with the PowerShell tool `Remove-Item -Recurse -Force my/.selftest`.

If the check fails on Windows, go to **If the Windows tool fails** below.

## Everyday use

Page count, and on a Mac how good the text layer is:

```
osascript -l JavaScript tools/pdf-pages-mac.js info "<pdf>"
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/pdf-pages-win.ps1 -Mode info -Pdf "<pdf>"
```

On a Mac, `textLayer` is `good`, `none` (scanned) or `broken` for the PDF as a whole, `greekLetterShare` is the share of letters that are Greek, and `suspiciousCharacters` counts characters that usually mean a damaged font. Use `textLayer` to fill `text-layer` in the digest. On Windows it is always `unknown`: judge from the images.

Images for all pages, or for a range:

```
osascript -l JavaScript tools/pdf-pages-mac.js render "<pdf>" "<outdir>" [first] [last] [longEdgePx]
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/pdf-pages-win.ps1 -Mode render -Pdf "<pdf>" -OutDir "<outdir>" [-First n] [-Last n] [-LongEdge px]
```

- Files are named `p001.png`, `p002.png`, … (`p0001.png` for PDFs with more than 999 pages). The number is the **PDF** page, counting from 1.
- Images that already exist are kept, so running the same command again is safe and fast.
- The default long edge is 1568 pixels, which is right for slides and for most book pages.
- A whole 60-slide lecture takes a few seconds. For a book, only ever render the pages of the chapter being worked.

### The text files (Mac)

`pNNN.txt` is the page's text as the PDF stores it. Use it for **spelling** only. Its order is unreliable (the slide title often comes last, footers are glued together) and it may carry stray symbols. A slide whose content sits inside a picture has a text file with only the title and footer: that is normal and does not mean the page could not be read.

## Looking closer

When part of a page is too small to read (a chart, a caption, an arrow in a flow diagram, a film inside a slide), enlarge **that part** from the PDF. Do not delete or re-render the page image: the page images stay as they are.

```
osascript -l JavaScript tools/pdf-pages-mac.js zoom "<pdf>" "<outfile.png>" <page> <left> <top> <right> <bottom> [longEdgePx]
powershell.exe -NoProfile -ExecutionPolicy Bypass -File tools/pdf-pages-win.ps1 -Mode zoom -Pdf "<pdf>" -OutFile "<outfile.png>" -Page <n> -Left <l> -Top <t> -Right <r> -Bottom <b> [-LongEdge px]
```

`left top right bottom` are fractions of the page measured from its top-left corner: `0 0 1 1` is the whole page, `0 0.5 0.5 1` is the bottom-left quarter, `0.5 0.2 1 0.9` is most of the right half. Estimate them from the page image; a generous box is better than a tight one that cuts something off.

- Write these enlargements into the lecture's `slides/zoom/` folder (for a book chapter, `pages/zoom/`), named `p019-a.png`, `p019-b.png`, …
- If it is still not legible after enlarging, do not guess: list the page under `problems:` in the digest and tell him.

## If the Windows tool fails

Try these in order, and stop at the first that works. Tell him in one plain Greek sentence what you are about to do before each step that installs something.

1. **Run it through Windows PowerShell 5.1.** The error "Run this with powershell.exe" means the script was started with PowerShell 7 (`pwsh`). Use the `powershell.exe` command exactly as written above.
2. **Shorten the path.** Windows limits path length. If the workspace sits deep inside folders, copy the PDF to a short path with Latin letters (for example `C:/Temp/lecture.pdf`), render to a short output folder, then move the images into place.
3. **Use poppler if it is already there.** If `pdftoppm -v` works:
   ```
   pdftoppm -png -r 150 -f <first> -l <last> "<pdf>" "<outdir>/p"
   ```
   Create `<outdir>` first: pdftoppm does not create it. It names files `p-<number>.png`, with the number zero-padded to the length of the PDF's page count (`p-1.png` for fewer than 10 pages, `p-01.png` for 10 to 99, `p-001.png` for 100 to 999). List the folder and rename whatever is there to `p001.png`, `p002.png`, …
4. **Install poppler** (ask him first): `winget install --id oschwartz10612.Poppler -e --source winget --accept-source-agreements --accept-package-agreements`. It may show a Windows permission window that he has to accept. Afterwards the Claude app has to be closed and opened again before `pdftoppm` is found. Poppler on Windows can fail on paths with Greek letters, so copy the PDF to a short Latin-letter path first.
5. **If nothing works**, tell him plainly that this computer cannot turn PDF pages into images yet, record it with the `suggest` skill including the exact error text, and suggest the workaround: in PowerPoint or his PDF reader, export the slides as images (PNG or JPEG) into a folder and give you that folder. The `notes` skill accepts a folder of images.

## On a Mac

Nothing to install. Homebrew and poppler are **not** needed and should not be installed for this: the built-in tool gives the same images.

If macOS asks whether Claude may access the Documents, Desktop or Downloads folder, he has to allow it for the workspace to read his files.

# The study app: tools/app/

For the maintainer. **Claude never edits anything in this folder while working with the student** (`CLAUDE.md`): the next update replaces it, and the app checks its files by size and hash. What he wants changed in the app is an addition under `my/addons/` (`customize` skill, `docs/addons.md`).

The app is one small published page and a folder of code that the page loads from the study folder each time the app opens:

| file | what it is | loaded by |
|---|---|---|
| `index.html` | the **shell**, the only published file (about 36 KB; `page.bytes` in `app.json` is its exact size). Its own screens (first connection, permissions, "the app did not open" in every form), the loader, and the rule that puts back an update that was left half way | it is the page |
| `app.json` | the generated list of every file below, in load order, with `bytes` and `sha256` (format: `docs/formats.md`). ASCII only. Made by `app-harness/tools/manifest.js`, never by hand | the shell, the updater, the `update` and `ipad` skills |
| `app.css`, `app.html` | the stylesheet and the markup of the app | installed app and reading page |
| `core-1.js` … `core-6.js`, `ext.js`, `start.js` | the app that reads, asks, finds and exports; `ext.js` holds `window.Study`, the registries that practice, the updater and additions hook into, and the screen «Η εφαρμογή» | installed app and reading page |
| `reader.js` | inert stand-ins for the names of the installed-only files that the reading files mention | reading page only |
| `make-1.js` … `make-3.js`, `more.js`, `film-1.js`, `film-2.js` | what the app makes: notes, versions, boards, revision sheets, a new course, the reading of a film | installed app only |
| `practice.js` | «Εξάσκηση»: the entry at home, the hub, the tab, the lecture menu, the module screen, the marks area beside a slide, and the backend object that the modules' `ctx` is built on | installed app only; the app starts without it |
| `update.js` | the app's own updater: the check on opening, «Τι αλλάζει», «Ενημέρωση», the journal | installed app only; the app starts without it |
| `addons.js` | loads his additions from `my/addons/`, each after his yes | installed app only; the app starts without it |
| `study-ctx.js` | builds the `ctx` object of `modules/INTERFACE.md` on that backend; defines `window.StudyCtx` | installed app, after the first screen |
| `modules/<id>.js` | the nine modules, in the order of their cards: `quiz`, `cards`, `explain`, `papers`, `cover`, `plan`, `cases`, `oral`, `marks` | installed app, after the first screen |
| `modules/INTERFACE.md`, `INTEGRATION.md`, `docs/`, `example.js` | the modules' contract, how they were wired in, one document per module, and the example module | nobody |
| `vendor/marked.min.js`, `vendor/purify.min.js`, `vendor/LICENSES.md` | local copies of the two libraries that draw notes, so that the installed app needs no network for them (the reading page takes the same versions from the CDN named in `app.json`) | installed app |
| `probe-more.js` | the checks behind «Έλεγχος εφαρμογής» | that check alone |

The files `core-1.js` … `start.js` are **one script cut into pieces**: in the installed app the shell joins them and runs them as one, and on the reading page it loads them one after the other as classic scripts, which share their top-level names. So they are not modules, a name declared in one is used in another, and their order in `app.json` is their order of evaluation. `practice.js`, `update.js`, `addons.js`, `study-ctx.js` and the modules are each one self-contained script (an IIFE in strict mode); the last two groups are loaded after the first screen and may use only `window` names.

Rules for changing anything here:

- Change the app's files on a branch, regenerate `app.json`, run both harnesses and `release.js` (`README.md`, "Making a release"). The harnesses and the generator are in `app-harness/` and `module-harness/`, beside the repository.
- The shell changes as rarely as possible: a newly published shell is the one thing that makes the installed app ask him for file access again. It must stay small (the release check refuses it above 36,000 bytes), add nothing to the page but `StudyShell` and `__ran`, and keep every sentence its screens tell him to type answered by a skill.
- No code here calls `fs.rm` or `fs.rmdir`: what the app removes goes to the Trash, and the updater moves aside.
- `app.json` on `main` is what every installed app reads when it looks for a new version, and the archive of `main` is what it installs.
