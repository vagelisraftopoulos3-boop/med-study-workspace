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
