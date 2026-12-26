// Turn PDF pages into PNG images (and text files) on macOS, with nothing installed.
// Uses PDFKit through JavaScript for Automation.
//
//   osascript -l JavaScript tools/pdf-pages-mac.js info   <pdf>
//   osascript -l JavaScript tools/pdf-pages-mac.js render <pdf> <outdir> [first] [last] [longEdgePx]
//   osascript -l JavaScript tools/pdf-pages-mac.js zoom   <pdf> <outfile.png> <page> <left> <top> <right> <bottom> [longEdgePx]
//
// info   prints the page count and how much real text the PDF carries.
// render writes <outdir>/p001.png (and p001.txt when the page has text) for pages first..last.
//        Pages are numbered from 1. longEdgePx defaults to 1568. Existing images are kept.
// zoom   writes one enlarged part of a page. left/top/right/bottom are fractions of the page
//        from its top-left corner (0 0 1 1 is the whole page; 0 0.5 0.5 1 is the bottom-left quarter).
//        The part is drawn from the PDF itself, so it is sharper than enlarging a page image.
// Each prints one JSON object.

ObjC.import('PDFKit');
ObjC.import('AppKit');

function pad(n, width) {
  let s = String(n);
  while (s.length < width) s = '0' + s;
  return s;
}

function pageText(page) {
  const s = ObjC.unwrap(page.string);
  return s ? String(s) : '';
}

function greekShare(text) {
  let letters = 0, greek = 0, bad = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0);
    if (c === 0xfffd || (c >= 0xe000 && c <= 0xf8ff)) bad++;
    if (/\p{L}/u.test(ch)) {
      letters++;
      if ((c >= 0x370 && c <= 0x3ff) || (c >= 0x1f00 && c <= 0x1fff)) greek++;
    }
  }
  return { letters: letters, greek: greek, bad: bad };
}

function openDocument(path) {
  const doc = $.PDFDocument.alloc.initWithURL($.NSURL.fileURLWithPath(path));
  if (!doc || doc.isNil()) throw new Error('Cannot open PDF: ' + path);
  if (doc.isLocked) throw new Error('The PDF is password protected: ' + path);
  return doc;
}

function info(path) {
  const doc = openDocument(path);
  const n = Number(doc.pageCount);
  let letters = 0, greek = 0, bad = 0, empty = 0;
  for (let i = 0; i < n; i++) {
    const t = pageText(doc.pageAtIndex(i)).trim();
    if (t.length < 20) empty++;
    const g = greekShare(t);
    letters += g.letters; greek += g.greek; bad += g.bad;
  }
  let layer = 'good';
  if (letters < n * 15) layer = 'none';
  else if (bad > letters * 0.02) layer = 'broken';
  return {
    pages: n,
    pagesWithLittleOrNoText: empty,
    letters: letters,
    greekLetterShare: letters ? Math.round((greek / letters) * 100) / 100 : 0,
    suspiciousCharacters: bad,
    textLayer: layer,
  };
}

function render(path, outDir, first, last, longEdge) {
  const doc = openDocument(path);
  const n = Number(doc.pageCount);
  const from = Math.max(1, first || 1);
  const to = Math.min(n, last || n);
  const width = n > 999 ? 4 : 3;
  const fm = $.NSFileManager.defaultManager;
  fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(outDir, true, $(), null);

  const written = [], skipped = [], failed = [];
  for (let p = from; p <= to; p++) {
    const base = outDir + '/p' + pad(p, width);
    const page = doc.pageAtIndex(p - 1);

    const text = pageText(page).trim();
    if (text.length > 0) {
      $(text).writeToFileAtomicallyEncodingError(base + '.txt', true, $.NSUTF8StringEncoding, null);
    }

    if (fm.fileExistsAtPath(base + '.png')) { skipped.push(p); continue; }

    const box = page.boundsForBox($.kPDFDisplayBoxCropBox);
    const rot = Number(page.rotation) % 180 !== 0;
    const w = rot ? box.size.height : box.size.width;
    const h = rot ? box.size.width : box.size.height;
    const scale = longEdge / Math.max(w, h);
    const pw = Math.max(1, Math.round(w * scale));
    const ph = Math.max(1, Math.round(h * scale));

    // Draw into a bitmap of exact pixel size, on white, so the result does not depend on the screen.
    const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
      null, pw, ph, 8, 4, true, false, $.NSCalibratedRGBColorSpace, 0, 0);
    const ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
    $.NSGraphicsContext.saveGraphicsState;
    $.NSGraphicsContext.setCurrentContext(ctx);
    $.NSColor.whiteColor.setFill;
    $.NSRectFill($.NSMakeRect(0, 0, pw, ph));
    const thumb = page.thumbnailOfSizeForBox($.NSMakeSize(pw, ph), $.kPDFDisplayBoxCropBox);
    thumb.drawInRectFromRectOperationFraction($.NSMakeRect(0, 0, pw, ph), $.NSZeroRect, $.NSCompositingOperationSourceOver, 1.0);
    $.NSGraphicsContext.restoreGraphicsState;

    const png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));
    if (png && !png.isNil() && png.writeToFileAtomically(base + '.png', true)) written.push(p);
    else failed.push(p);
  }
  return { pages: n, from: from, to: to, longEdgePx: longEdge, written: written.length, alreadyThere: skipped.length, failed: failed, outDir: outDir };
}

function zoom(path, outFile, pageNumber, left, top, right, bottom, longEdge) {
  const doc = openDocument(path);
  const n = Number(doc.pageCount);
  if (!(pageNumber >= 1 && pageNumber <= n)) throw new Error('Page ' + pageNumber + ' is outside 1..' + n);
  const ok = v => typeof v === 'number' && v >= 0 && v <= 1;
  if (![left, top, right, bottom].every(ok) || right - left < 0.02 || bottom - top < 0.02) {
    throw new Error('left top right bottom must be fractions between 0 and 1, with right > left and bottom > top');
  }
  const page = doc.pageAtIndex(pageNumber - 1);
  const box = page.boundsForBox($.kPDFDisplayBoxCropBox);
  const rot = Number(page.rotation) % 180 !== 0;
  const w = rot ? box.size.height : box.size.width;
  const h = rot ? box.size.width : box.size.height;
  const partW = (right - left) * w, partH = (bottom - top) * h;
  let scale = longEdge / Math.max(partW, partH);
  const maxFull = 9000;                       // keep the full-page drawing within what PDFKit handles comfortably
  if (Math.max(w, h) * scale > maxFull) scale = maxFull / Math.max(w, h);
  const fullW = Math.round(w * scale), fullH = Math.round(h * scale);
  const pw = Math.max(1, Math.round(partW * scale)), ph = Math.max(1, Math.round(partH * scale));
  const rep = $.NSBitmapImageRep.alloc.initWithBitmapDataPlanesPixelsWidePixelsHighBitsPerSampleSamplesPerPixelHasAlphaIsPlanarColorSpaceNameBytesPerRowBitsPerPixel(
    null, pw, ph, 8, 4, true, false, $.NSCalibratedRGBColorSpace, 0, 0);
  const ctx = $.NSGraphicsContext.graphicsContextWithBitmapImageRep(rep);
  $.NSGraphicsContext.saveGraphicsState;
  $.NSGraphicsContext.setCurrentContext(ctx);
  $.NSColor.whiteColor.setFill;
  $.NSRectFill($.NSMakeRect(0, 0, pw, ph));
  const thumb = page.thumbnailOfSizeForBox($.NSMakeSize(fullW, fullH), $.kPDFDisplayBoxCropBox);
  // The drawing origin is bottom-left, the fractions count from the top-left.
  thumb.drawInRectFromRectOperationFraction(
    $.NSMakeRect(-left * fullW, -(1 - bottom) * fullH, fullW, fullH), $.NSZeroRect, $.NSCompositingOperationSourceOver, 1.0);
  $.NSGraphicsContext.restoreGraphicsState;
  const fm = $.NSFileManager.defaultManager;
  const dir = $(outFile).stringByDeletingLastPathComponent;
  if (ObjC.unwrap(dir)) fm.createDirectoryAtPathWithIntermediateDirectoriesAttributesError(dir, true, $(), null);
  const png = rep.representationUsingTypeProperties($.NSBitmapImageFileTypePNG, $({}));
  if (!png || png.isNil() || !png.writeToFileAtomically(outFile, true)) throw new Error('Could not write ' + outFile);
  return { page: pageNumber, part: [left, top, right, bottom], px: [pw, ph], file: outFile };
}

function run(argv) {
  try {
    const mode = argv[0];
    if (mode === 'info' && argv[1]) return JSON.stringify(info(argv[1]));
    if (mode === 'render' && argv[1] && argv[2]) {
      return JSON.stringify(render(argv[1], argv[2], Number(argv[3]) || 0, Number(argv[4]) || 0, Number(argv[5]) || 1568));
    }
    if (mode === 'zoom' && argv.length >= 8) {
      return JSON.stringify(zoom(argv[1], argv[2], Number(argv[3]), Number(argv[4]), Number(argv[5]), Number(argv[6]), Number(argv[7]), Number(argv[8]) || 1568));
    }
    return JSON.stringify({ error: 'usage: info <pdf> | render <pdf> <outdir> [first] [last] [longEdgePx] | zoom <pdf> <outfile.png> <page> <left> <top> <right> <bottom> [longEdgePx]' });
  } catch (e) {
    return JSON.stringify({ error: String(e.message || e) });
  }
}
