/* DocuTools — core PDF engines (tool-pdf.js).
 * merge-pdf / split-pdf / add-page-numbers / add-text-watermark /
 * pdf-page-counter / pdf-metadata-viewer / pdf-page-size-checker.
 * All processing is @cantoo/pdf-lib 2.11.1 (and pdf.js for the counter's independent
 * page-count check). Outputs are real PDFs built in the browser.
 */
(function () {
  'use strict';

  async function loadPdfLibDoc(bytes) {
    await DocuToolsLibs.loadPdfLib();
    return window.PDFLib.PDFDocument.load(bytes.slice());
  }

  /* ---------- Merge ---------- */
  async function mergePdfs(filesBytes, progressCb) {
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var out = await PDFLib.PDFDocument.create();
    var totalPages = 0;
    var perFile = [];
    for (var i = 0; i < filesBytes.length; i++) {
      var src = await PDFLib.PDFDocument.load(filesBytes[i].slice());
      var count = src.getPageCount();
      var indices = [];
      for (var p = 0; p < count; p++) indices.push(p);
      var copied = await out.copyPages(src, indices);
      copied.forEach(function (pg) { out.addPage(pg); });
      totalPages += count;
      perFile.push(count);
      if (progressCb) progressCb(Math.round(((i + 1) / filesBytes.length) * 80));
    }
    var bytes = await out.save({ useObjectStreams: true });
    if (progressCb) progressCb(100);
    // Verify: re-open the result and confirm the page count is the sum.
    var check = await PDFLib.PDFDocument.load(bytes);
    var verifiedCount = check.getPageCount();
    if (verifiedCount !== totalPages) {
      throw new Error('Merge verification failed: expected ' + totalPages + ' pages but the merged file has ' + verifiedCount + '.');
    }
    return { bytes: bytes, pageCount: totalPages, perFile: perFile };
  }

  /* ---------- Split ----------
   * mode: 'ranges'  -> one PDF per range in `ranges` ([[s,e],...], 1-based)
   *       'each'    -> one PDF per page
   *       'one'     -> a single PDF containing all `pages` (1-based list)
   * Returns [{ bytes, name, pageCount }, ...]. */
  async function splitPdf(bytes, mode, spec, progressCb) {
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var src = await PDFLib.PDFDocument.load(bytes.slice());
    var total = src.getPageCount();
    var groups = []; // { indices:[0-based], name }
    if (mode === 'each') {
      for (var p = 0; p < total; p++) {
        groups.push({ indices: [p], name: 'page-' + (p + 1) + '.pdf' });
      }
    } else if (mode === 'ranges') {
      spec.ranges.forEach(function (r) {
        var indices = [];
        for (var p = r[0]; p <= r[1]; p++) indices.push(p - 1);
        groups.push({ indices: indices, name: 'pages-' + r[0] + '-' + r[1] + '.pdf' });
      });
    } else { // 'one'
      groups.push({
        indices: spec.pages.map(function (p) { return p - 1; }),
        name: 'pages-' + spec.pages[0] + '-' + spec.pages[spec.pages.length - 1] + '.pdf'
      });
    }
    var outputs = [];
    for (var i = 0; i < groups.length; i++) {
      var out = await PDFLib.PDFDocument.create();
      var copied = await out.copyPages(src, groups[i].indices);
      copied.forEach(function (pg) { out.addPage(pg); });
      var outBytes = await out.save({ useObjectStreams: true });
      outputs.push({ bytes: outBytes, name: groups[i].name, pageCount: groups[i].indices.length });
      if (progressCb) progressCb(Math.round(((i + 1) / groups.length) * 90));
    }
    if (progressCb) progressCb(100);
    return { outputs: outputs, totalPages: total };
  }

  async function zipOutputs(outputs, zipName) {
    await DocuToolsLibs.loadJsZip();
    var zip = new window.JSZip();
    outputs.forEach(function (o) { zip.file(o.name, o.bytes); });
    return zip.generateAsync({ type: 'blob' });
  }

  /* ---------- Page numbers ---------- */
  async function addPageNumbers(bytes, opts, progressCb) {
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var doc = await PDFLib.PDFDocument.load(bytes.slice());
    var total = doc.getPageCount();
    var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    var size = opts.fontSize || 11;
    var start = opts.start || 1;
    for (var i = 0; i < total; i++) {
      var page = doc.getPage(i);
      var n = start + i;
      var text = opts.format === 'n' ? String(n)
        : opts.format === 'n-of-m' ? 'Page ' + n + ' of ' + (start + total - 1)
        : 'Page ' + n;
      var textWidth = font.widthOfTextAtSize(text, size);
      var w = page.getWidth(), h = page.getHeight();
      var x, y;
      var margin = 30;
      if (opts.position === 'bottom-right') { x = w - margin - textWidth; y = margin; }
      else if (opts.position === 'top-right') { x = w - margin - textWidth; y = h - margin - size; }
      else { x = (w - textWidth) / 2; y = margin; } // bottom-centre
      page.drawText(text, { x: x, y: y, size: size, font: font, color: PDFLib.rgb(0.25, 0.25, 0.25) });
      if (progressCb) progressCb(Math.round(((i + 1) / total) * 90));
    }
    var out = await doc.save({ useObjectStreams: true });
    if (progressCb) progressCb(100);
    return { bytes: out, pageCount: total };
  }

  /* ---------- Text watermark ---------- */
  async function addTextWatermark(bytes, opts, progressCb) {
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var doc = await PDFLib.PDFDocument.load(bytes.slice());
    var total = doc.getPageCount();
    var font = await doc.embedFont(PDFLib.StandardFonts.HelveticaBold);
    var color = DT.hexToRgb(opts.color || '#808080', PDFLib);
    var opacity = Math.max(0.05, Math.min(1, (opts.opacity == null ? 0.3 : opts.opacity)));
    var size = opts.fontSize || 48;
    var rotation = PDFLib.degrees(opts.rotation == null ? -45 : opts.rotation);
    var targetPages;
    if (opts.pages === 'all') {
      targetPages = [];
      for (var p = 0; p < total; p++) targetPages.push(p);
    } else {
      targetPages = opts.pageList.map(function (p) { return p - 1; });
    }
    targetPages.forEach(function (pi, idx) {
      var page = doc.getPage(pi);
      var w = page.getWidth(), h = page.getHeight();
      var textWidth = font.widthOfTextAtSize(opts.text, size);
      // Centre the watermark; pdf-lib rotates around the text origin, so
      // offset by half the text width along the rotated axis.
      var angle = rotation.angle * Math.PI / 180;
      var x = (w - textWidth * Math.cos(angle)) / 2;
      var y = (h - textWidth * Math.sin(angle)) / 2 - size / 2;
      page.drawText(opts.text, {
        x: x, y: y, size: size, font: font,
        color: color, opacity: opacity, rotate: rotation
      });
      if (progressCb) progressCb(Math.round(((idx + 1) / targetPages.length) * 90));
    });
    var out = await doc.save({ useObjectStreams: true });
    if (progressCb) progressCb(100);
    return { bytes: out, pageCount: total, stampedPages: targetPages.length };
  }

  /* ---------- Page counter (pdf-lib + independent pdf.js check) ---------- */
  async function countPdfPages(bytes) {
    var doc = await loadPdfLibDoc(bytes);
    var total = doc.getPageCount();
    var perPage = [];
    for (var i = 0; i < total; i++) {
      var page = doc.getPage(i);
      perPage.push({
        page: i + 1,
        widthPt: Math.round(page.getWidth() * 100) / 100,
        heightPt: Math.round(page.getHeight() * 100) / 100
      });
    }
    // Independent cross-check with pdf.js when available.
    var pdfJsCount = null;
    try {
      var pdfjsLib = await DocuToolsLibs.loadPdfJs();
      var pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      pdfJsCount = pdf.numPages;
    } catch (e) { /* pdf.js unavailable — pdf-lib count stands */ }
    return {
      pageCount: total,
      pdfJsCount: pdfJsCount,
      agree: pdfJsCount === null ? null : pdfJsCount === total,
      perPage: perPage,
      fileSize: bytes.length
    };
  }

  /* ---------- Metadata ---------- */
  async function readPdfMetadata(bytes) {
    var doc = await loadPdfLibDoc(bytes);
    function val(v) {
      if (v === undefined || v === null || v === '') return null;
      if (v instanceof Date) return v;
      return String(v);
    }
    var creation = null, modification = null;
    try { creation = doc.getCreationDate(); } catch (e) {}
    try { modification = doc.getModificationDate(); } catch (e) {}
    var keywords = null;
    try {
      var kw = doc.getKeywords();
      if (kw) keywords = kw;
    } catch (e) {}
    return {
      title: val(doc.getTitle()),
      author: val(doc.getAuthor()),
      subject: val(doc.getSubject()),
      keywords: keywords,
      creator: val(doc.getCreator()),
      producer: val(doc.getProducer()),
      creationDate: creation,
      modificationDate: modification,
      pageCount: doc.getPageCount(),
      fileSize: bytes.length
    };
  }

  /* ---------- Page sizes ---------- */
  async function readPdfPageSizes(bytes) {
    var doc = await loadPdfLibDoc(bytes);
    var total = doc.getPageCount();
    var pages = [];
    for (var i = 0; i < total; i++) {
      var page = doc.getPage(i);
      var w = page.getWidth(), h = page.getHeight();
      pages.push({
        page: i + 1,
        widthPt: Math.round(w * 100) / 100,
        heightPt: Math.round(h * 100) / 100,
        widthMm: Math.round(DT.ptToMm(w) * 10) / 10,
        heightMm: Math.round(DT.ptToMm(h) * 10) / 10,
        widthIn: Math.round(DT.ptToIn(w) * 100) / 100,
        heightIn: Math.round(DT.ptToIn(h) * 100) / 100,
        orientation: w > h ? 'Landscape' : w < h ? 'Portrait' : 'Square',
        named: DT.namedPageSize(w, h)
      });
    }
    var allSame = pages.every(function (p) {
      return p.widthPt === pages[0].widthPt && p.heightPt === pages[0].heightPt;
    });
    return { pageCount: total, pages: pages, allSame: allSame, fileSize: bytes.length };
  }

  window.DocuToolsPdf = {
    mergePdfs: mergePdfs,
    splitPdf: splitPdf,
    zipOutputs: zipOutputs,
    addPageNumbers: addPageNumbers,
    addTextWatermark: addTextWatermark,
    countPdfPages: countPdfPages,
    readPdfMetadata: readPdfMetadata,
    readPdfPageSizes: readPdfPageSizes
  };
})();
