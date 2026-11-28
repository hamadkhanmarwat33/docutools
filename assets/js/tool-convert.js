/* DocuTools — conversion engines (tool-convert.js).
 * pdf-to-word / pdf-to-excel / pdf-to-jpg / pdf-to-png / word-to-pdf /
 * excel-to-pdf / powerpoint-to-pdf / jpg-to-pdf / png-to-pdf.
 *
 * Honest limits (each calling page repeats them in its limitations box):
 *  - PDF -> Word/Excel is TEXT extraction: layout, tables, columns and
 *    scanned (image-only) pages cannot be reconstructed faithfully.
 *    A PDF is treated as scanned ONLY when it has zero extractable
 *    characters (totalChars === 0, i.e. every page has no text). Short-text
 *    PDFs convert normally — a previous <50-char threshold wrongly
 *    discarded real text (e.g. a 48-char, 2-page PDF got only the OCR
 *    notice). Scanned PDFs get a notice page in the DOCX instead of
 *    invented text, and a clear warning in the UI.
 *  - Word/PowerPoint -> PDF is TEXT-BASED: formatting, images, tables,
 *    charts, animations and slide layouts are simplified, not preserved.
 *  - Excel -> PDF renders values only: macros, formulas (values shown as
 *    calculated), charts and conditional formatting are not preserved.
 *  - Images -> PDF embeds the original image bytes (JPEG/PNG) unchanged.
 */
(function () {
  'use strict';

  /* ---------- pdf.js text extraction (shared) ---------- */
  async function extractPdfPages(bytes, progressCb) {
    var pdfjsLib = await DocuToolsLibs.loadPdfJs();
    var loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
    var pdf = await loadingTask.promise;
    var pages = [];
    for (var p = 1; p <= pdf.numPages; p++) {
      var page = await pdf.getPage(p);
      var content = await page.getTextContent();
      // Group items into lines by their y position (transform[5]).
      var lines = {};
      content.items.forEach(function (item) {
        if (!item.str) return;
        var y = Math.round(item.transform[5]);
        var size = Math.abs(item.transform[3]) || 0;
        // Font size estimate: vertical scale of the text matrix.
        var fontSize = Math.sqrt(
          item.transform[2] * item.transform[2] +
          item.transform[3] * item.transform[3]
        ) || size || 11;
        if (!lines[y]) lines[y] = [];
        lines[y].push({ str: item.str, x: item.transform[4], size: fontSize });
      });
      var sortedYs = Object.keys(lines).map(Number).sort(function (a, b) { return b - a; });
      var pageLines = sortedYs.map(function (y) {
        var items = lines[y].sort(function (a, b) { return a.x - b.x; });
        var text = items.map(function (it) { return it.str; }).join(' ');
        var avgSize = items.reduce(function (s, it) { return s + it.size; }, 0) / items.length;
        return { text: text, size: avgSize };
      }).filter(function (l) { return l.text.trim().length > 0; });
      pages.push(pageLines);
      if (progressCb) progressCb(Math.round((p / pdf.numPages) * 50));
    }
    return { numPages: pdf.numPages, pages: pages };
  }

  function totalExtractedChars(extracted) {
    var n = 0;
    extracted.pages.forEach(function (page) {
      page.forEach(function (l) { n += l.text.length; });
    });
    return n;
  }

  /* ---------- PDF -> Word (.docx) ---------- */
  async function pdfToDocx(bytes, progressCb) {
    await DocuToolsLibs.loadDocx();
    var extracted = await extractPdfPages(bytes, progressCb);
    var totalChars = totalExtractedChars(extracted);
    var docxLib = window.docx;
    var children = [];
    if (totalChars === 0) {
      children.push(new docxLib.Paragraph({
        children: [new docxLib.TextRun({ text: 'Scanned / image-only PDF — no extractable text', bold: true, size: 28 })],
        heading: docxLib.HeadingLevel.HEADING_1
      }));
      children.push(new docxLib.Paragraph({
        children: [new docxLib.TextRun({ text: 'This PDF contains no extractable text (it looks like a scanned or image-only document). Optical character recognition (OCR) would be required to recover its text, and this tool does not perform OCR. No text has been invented or guessed — the pages below are intentionally left without converted content.' })]
      }));
      children.push(new docxLib.Paragraph({
        children: [new docxLib.TextRun({ text: 'Extractable characters found: ' + totalChars + ' across ' + extracted.numPages + ' page(s).' })]
      }));
    } else {
      extracted.pages.forEach(function (pageLines, pageIdx) {
        if (pageIdx > 0) {
          children.push(new docxLib.Paragraph({
            children: [new docxLib.TextRun({ text: '', break: 1 })]
          }));
        }
        pageLines.forEach(function (line) {
          var heading = null;
          if (line.size >= 17 && line.text.length <= 120) heading = docxLib.HeadingLevel.HEADING_1;
          else if (line.size >= 13.5 && line.text.length <= 140) heading = docxLib.HeadingLevel.HEADING_2;
          children.push(new docxLib.Paragraph({
            heading: heading || undefined,
            children: [new docxLib.TextRun({ text: line.text, bold: !!heading, size: heading ? undefined : 22 })]
          }));
        });
      });
    }
    if (progressCb) progressCb(80);
    var doc = new docxLib.Document({
      creator: 'DocuTools',
      title: 'Converted PDF',
      sections: [{ children: children }]
    });
    var blob = await docxLib.Packer.toBlob(doc);
    if (progressCb) progressCb(100);
    return {
      blob: blob,
      numPages: extracted.numPages,
      totalChars: totalChars,
      isScanned: totalChars === 0
    };
  }

  /* Excel cell values as plain strings (ExcelJS represents formula cells
   * as { formula, result } and dates as Date objects). */
  function excelCellToString(value) {
    if (value === null || value === undefined) return '';
    if (value instanceof Date) return value.toISOString().slice(0, 10);
    if (typeof value === 'object') {
      if (value.result !== undefined) return excelCellToString(value.result);
      if (Array.isArray(value.richText)) {
        return value.richText.map(function (r) { return r.text || ''; }).join('');
      }
      if (value.text !== undefined) return String(value.text);
      return '';
    }
    return String(value);
  }

  /* Read a worksheet's rows as arrays of plain strings (values only).
   * maxRows caps the read; pass 0 for all rows. */
  function rowsFromWorksheet(ws, maxRows) {
    var rows = [];
    var limit = maxRows > 0 ? Math.min(ws.rowCount, maxRows) : ws.rowCount;
    for (var i = 1; i <= limit; i++) {
      var row = ws.getRow(i);
      var vals = [];
      var width = Math.max(ws.columnCount || 0, row.cellCount || 0);
      for (var c = 1; c <= width; c++) {
        vals.push(excelCellToString(row.getCell(c).value));
      }
      rows.push(vals);
    }
    return rows;
  }

  /* ---------- PDF -> Excel (.xlsx) — via ExcelJS 4.4.0 (MIT) ---------- */
  async function pdfToExcel(bytes, progressCb) {
    await DocuToolsLibs.loadExcelJs();
    var extracted = await extractPdfPages(bytes, progressCb);
    var rows = [];
    var totalChars = totalExtractedChars(extracted);
    extracted.pages.forEach(function (pageLines, pageIdx) {
      if (pageIdx > 0) rows.push([]);
      pageLines.forEach(function (line) {
        // Heuristic table reconstruction: split on 2+ spaces or tabs.
        var cells = line.text.split(/\s{2,}|\t/).map(function (c) { return c.trim(); }).filter(function (c) { return c.length > 0; });
        if (cells.length === 0) cells = [line.text];
        rows.push(cells);
      });
    });
    var workbook = new window.ExcelJS.Workbook();
    var ws = workbook.addWorksheet('PDF data');
    if (rows.length === 0) rows = [['No extractable text found in this PDF.']];
    rows.forEach(function (r) { ws.addRow(r); });
    var buf = await workbook.xlsx.writeBuffer();
    var blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    if (progressCb) progressCb(100);
    return { blob: blob, numPages: extracted.numPages, totalChars: totalChars, rows: rows.length, isScanned: totalChars === 0 };
  }

  /* ---------- PDF -> JPG/PNG images ---------- */
  async function pdfToImages(bytes, opts, progressCb) {
    var pdfjsLib = await DocuToolsLibs.loadPdfJs();
    var loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
    var pdf = await loadingTask.promise;
    var wanted = [];
    if (opts.pages === 'all') {
      for (var p = 1; p <= pdf.numPages; p++) wanted.push(p);
    } else {
      wanted = opts.pageList.slice();
    }
    var scale = opts.scale || 2;
    var format = opts.format || 'jpeg'; // 'jpeg' | 'png'
    var mime = format === 'png' ? 'image/png' : 'image/jpeg';
    var images = [];
    for (var i = 0; i < wanted.length; i++) {
      var pageNum = wanted[i];
      var page = await pdf.getPage(pageNum);
      var viewport = page.getViewport({ scale: scale });
      var canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      var ctx = canvas.getContext('2d');
      if (format === 'jpeg') {
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }
      await page.render({ canvasContext: ctx, viewport: viewport }).promise;
      var blob = await new Promise(function (resolve) {
        canvas.toBlob(resolve, mime, 0.92);
      });
      images.push({ blob: blob, page: pageNum });
      if (progressCb) progressCb(Math.round(((i + 1) / wanted.length) * 90));
    }
    if (progressCb) progressCb(100);
    return { images: images, numPages: pdf.numPages, format: format };
  }

  async function zipImages(images, baseName, ext) {
    await DocuToolsLibs.loadJsZip();
    var zip = new window.JSZip();
    images.forEach(function (img) {
      zip.file(baseName + '-page-' + img.page + '.' + ext, img.blob);
    });
    return zip.generateAsync({ type: 'blob' });
  }

  /* ---------- Word (.docx) -> PDF (text-based) ---------- */
  async function wordToPdf(arrayBuffer, progressCb) {
    await DocuToolsLibs.loadMammoth();
    await DocuToolsLibs.loadPdfLib();
    var result = await window.mammoth.convertToHtml({ arrayBuffer: arrayBuffer });
    var html = result.value || '';
    if (progressCb) progressCb(40);
    var warnings = [];
    if (result.messages && result.messages.length) {
      result.messages.forEach(function (m) {
        if (m.type === 'warning') warnings.push(m.message);
      });
    }
    // Parse the mammoth HTML into a simple block list (h1-h3, p, li).
    var parser = new DOMParser();
    var docEl = parser.parseFromString('<div>' + html + '</div>', 'text/html');
    var blocks = [];
    docEl.body.querySelectorAll('h1,h2,h3,p,li').forEach(function (node) {
      var text = node.textContent.replace(/\s+/g, ' ').trim();
      if (!text) return;
      var level = 0;
      if (node.tagName === 'H1') level = 1;
      else if (node.tagName === 'H2') level = 2;
      else if (node.tagName === 'H3') level = 3;
      blocks.push({ text: text, level: level, list: node.tagName === 'LI' });
    });
    if (blocks.length === 0) {
      throw new Error('No readable text was found in this Word document. It may be empty, image-only, or use content this converter cannot read.');
    }
    var PDFLib = window.PDFLib;
    var pdf = await PDFLib.PDFDocument.create();
    var font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    var fontBold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    var A4 = [595.28, 841.89];
    var margin = 56;
    var page = pdf.addPage(A4);
    var y = A4[1] - margin;
    var maxWidth = A4[0] - margin * 2;
    blocks.forEach(function (b) {
      var size = b.level === 1 ? 20 : b.level === 2 ? 16 : b.level === 3 ? 13 : 11;
      var useFont = b.level > 0 ? fontBold : font;
      var text = (b.list ? '•  ' : '') + b.text;
      var lines = DT.wrapText(text, useFont, size, maxWidth);
      var lineHeight = size * 1.5;
      var needed = lines.length * lineHeight + (b.level > 0 ? 10 : 4);
      if (y - needed < margin) {
        page = pdf.addPage(A4);
        y = A4[1] - margin;
      }
      if (b.level > 0) y -= 8;
      lines.forEach(function (ln) {
        page.drawText(ln, { x: margin, y: y, size: size, font: useFont, color: PDFLib.rgb(0.1, 0.1, 0.1) });
        y -= lineHeight;
      });
      y -= 4;
    });
    var bytes = await pdf.save({ useObjectStreams: true });
    if (progressCb) progressCb(100);
    return { bytes: bytes, blocks: blocks.length, pageCount: pdf.getPageCount(), warnings: warnings };
  }

  /* ---------- Excel (.xlsx) -> PDF (values only, via ExcelJS 4.4.0) ---------- */
  async function excelToPdf(arrayBuffer, opts, progressCb) {
    await DocuToolsLibs.loadExcelJs();
    await DocuToolsLibs.loadPdfLib();
    var workbook = new window.ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);
    if (!workbook.worksheets || workbook.worksheets.length === 0) {
      throw new Error('No worksheets were found in this workbook.');
    }
    var sheetNames = workbook.worksheets.map(function (w) { return w.name; });
    var sheetName = opts.sheet && sheetNames.indexOf(opts.sheet) !== -1
      ? opts.sheet : sheetNames[0];
    var ws = workbook.getWorksheet(sheetName);
    var rows = rowsFromWorksheet(ws, 0);
    // Drop fully-empty trailing rows.
    while (rows.length && rows[rows.length - 1].every(function (c) { return String(c).trim() === ''; })) rows.pop();
    if (rows.length === 0) {
      throw new Error('Worksheet "' + sheetName + '" appears to be empty.');
    }
    if (progressCb) progressCb(50);
    var colCount = Math.max.apply(null, rows.map(function (r) { return r.length; }));
    var orientation = opts.orientation || 'portrait';
    var pageSizeName = opts.pageSize || 'A4';
    var base = pageSizeName === 'Letter' ? [612, 792] : [595.28, 841.89];
    var dims = orientation === 'landscape' ? [base[1], base[0]] : base;
    var margin = opts.margins === 'none' ? 20 : opts.margins === 'large' ? 56 : 36;
    var scale = opts.scale === 'fit' ? 1 : opts.scale === 'small' ? 0.85 : 1.15;
    var PDFLib = window.PDFLib;
    var pdf = await PDFLib.PDFDocument.create();
    var font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    var fontBold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    var usableW = dims[0] - margin * 2;
    var fontSize = Math.max(7, Math.round(9 * scale));
    // Column widths proportional to the longest cell in each column.
    var colLens = [];
    for (var c = 0; c < colCount; c++) {
      var mx = 8;
      rows.forEach(function (r) {
        var len = String(r[c] == null ? '' : r[c]).length;
        if (len > mx) mx = len;
      });
      colLens.push(mx);
    }
    var totalLen = colLens.reduce(function (a, b) { return a + b; }, 0) || 1;
    var colWidths = colLens.map(function (l) { return Math.max(28, (l / totalLen) * usableW); });
    var rowH = fontSize * 1.9;
    var page = pdf.addPage(dims);
    var y = dims[1] - margin;
    // Title line: sheet name.
    page.drawText('Worksheet: ' + sheetName, { x: margin, y: y, size: fontSize + 3, font: fontBold, color: PDFLib.rgb(0.1, 0.1, 0.1) });
    y -= (fontSize + 3) * 1.8;
    rows.forEach(function (row, ri) {
      if (y - rowH < margin) {
        page = pdf.addPage(dims);
        y = dims[1] - margin;
      }
      var x = margin;
      for (var ci = 0; ci < colCount; ci++) {
        var cell = String(row[ci] == null ? '' : row[ci]);
        var cellFont = ri === 0 ? fontBold : font;
        var maxChars = Math.max(1, Math.floor(colWidths[ci] / (fontSize * 0.55)));
        if (cell.length > maxChars) cell = cell.slice(0, Math.max(0, maxChars - 1)) + '…';
        page.drawText(cell, { x: x + 3, y: y, size: fontSize, font: cellFont, color: PDFLib.rgb(0.12, 0.12, 0.12) });
        x += colWidths[ci];
      }
      // Row divider.
      page.drawLine({
        start: { x: margin, y: y - 6 },
        end: { x: dims[0] - margin, y: y - 6 },
        thickness: 0.5,
        color: PDFLib.rgb(0.85, 0.85, 0.85)
      });
      y -= rowH;
    });
    var bytes = await pdf.save({ useObjectStreams: true });
    if (progressCb) progressCb(100);
    return {
      bytes: bytes, sheetNames: sheetNames, sheetName: sheetName,
      rows: rows.length, cols: colCount, pageCount: pdf.getPageCount()
    };
  }

  function listExcelSheets(arrayBuffer) {
    return DocuToolsLibs.loadExcelJs().then(async function () {
      var workbook = new window.ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);
      return workbook.worksheets.map(function (w) { return w.name; });
    });
  }

  function previewExcelRows(arrayBuffer, sheetName, maxRows) {
    return DocuToolsLibs.loadExcelJs().then(async function () {
      var workbook = new window.ExcelJS.Workbook();
      await workbook.xlsx.load(arrayBuffer);
      var names = workbook.worksheets.map(function (w) { return w.name; });
      var name = sheetName && names.indexOf(sheetName) !== -1 ? sheetName : names[0];
      var ws = workbook.getWorksheet(name);
      var rows = rowsFromWorksheet(ws, maxRows || 20);
      return { sheetNames: names, sheetName: name, rows: rows, totalRows: ws.rowCount };
    });
  }

  /* ---------- PowerPoint (.pptx) -> PDF (text-based) ---------- */
  async function pptxToPdf(arrayBuffer, progressCb) {
    await DocuToolsLibs.loadJsZip();
    var zip = await window.JSZip.loadAsync(arrayBuffer);
    var slideNames = Object.keys(zip.files)
      .filter(function (n) { return /^ppt\/slides\/slide\d+\.xml$/.test(n); })
      .sort(function (a, b) {
        var na = parseInt(a.match(/slide(\d+)\.xml/)[1], 10);
        var nb = parseInt(b.match(/slide(\d+)\.xml/)[1], 10);
        return na - nb;
      });
    if (slideNames.length === 0) {
      throw new Error('No slides were found in this PowerPoint file. It may be corrupted or in the old .ppt format, which this tool does not support.');
    }
    var slides = [];
    var xmlParser = new DOMParser();
    for (var i = 0; i < slideNames.length; i++) {
      var xml = await zip.file(slideNames[i]).async('string');
      var paras = [];
      // Parse the slide XML with DOMParser and read <a:t> text nodes in
      // document order, grouped by their <a:p> paragraph.
      var xmlDoc = xmlParser.parseFromString(xml, 'application/xml');
      var paraNodes = xmlDoc.getElementsByTagName('a:p');
      for (var pi = 0; pi < paraNodes.length; pi++) {
        var textNodes = paraNodes[pi].getElementsByTagName('a:t');
        var text = '';
        for (var ti = 0; ti < textNodes.length; ti++) {
          text += textNodes[ti].textContent || '';
        }
        if (text.trim()) paras.push(text.trim());
      }
      slides.push(paras);
      if (progressCb) progressCb(Math.round(((i + 1) / slideNames.length) * 50));
    }
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var pdf = await PDFLib.PDFDocument.create();
    var font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
    var fontBold = await pdf.embedFont(PDFLib.StandardFonts.HelveticaBold);
    var A4 = [595.28, 841.89];
    var margin = 56;
    var maxWidth = A4[0] - margin * 2;
    slides.forEach(function (paras, si) {
      var page = pdf.addPage(A4);
      var y = A4[1] - margin;
      page.drawText('Slide ' + (si + 1), { x: margin, y: y, size: 11, font: fontBold, color: PDFLib.rgb(0.45, 0.45, 0.45) });
      y -= 28;
      if (paras.length === 0) {
        page.drawText('(This slide contains no extractable text — it may be image-only.)', { x: margin, y: y, size: 11, font: font, color: PDFLib.rgb(0.5, 0.5, 0.5) });
        return;
      }
      paras.forEach(function (text, pi) {
        var isTitle = pi === 0;
        var size = isTitle ? 18 : 12;
        var useFont = isTitle ? fontBold : font;
        var prefix = isTitle ? '' : '•  ';
        var lines = DT.wrapText(prefix + text, useFont, size, maxWidth);
        var lineHeight = size * 1.5;
        lines.forEach(function (ln) {
          if (y - lineHeight < margin) { page = pdf.addPage(A4); y = A4[1] - margin; }
          page.drawText(ln, { x: margin, y: y, size: size, font: useFont, color: PDFLib.rgb(0.1, 0.1, 0.1) });
          y -= lineHeight;
        });
        y -= isTitle ? 10 : 6;
      });
    });
    var bytes = await pdf.save({ useObjectStreams: true });
    if (progressCb) progressCb(100);
    return { bytes: bytes, slideCount: slides.length, pageCount: pdf.getPageCount() };
  }

  /* ---------- Images -> PDF ---------- */
  async function imagesToPdf(files, opts, progressCb) {
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var pdf = await PDFLib.PDFDocument.create();
    var margin = opts.margins === 'none' ? 0 : opts.margins === 'large' ? 56 : 28;
    for (var i = 0; i < files.length; i++) {
      var bytes = new Uint8Array(await files[i].arrayBuffer());
      var kind = DT.imageKind(bytes);
      if (!kind) throw new Error('"' + files[i].name + '" is not a JPEG or PNG image.');
      var img = kind === 'jpg'
        ? await pdf.embedJpg(bytes)
        : await pdf.embedPng(bytes);
      var iw = img.width, ih = img.height;
      var pageDims;
      if (opts.pageSize === 'fit') {
        pageDims = [iw + margin * 2, ih + margin * 2];
      } else if (opts.pageSize === 'Letter') {
        pageDims = [612, 792];
      } else {
        pageDims = [595.28, 841.89];
      }
      if (opts.orientation === 'landscape' && opts.pageSize !== 'fit' && pageDims[0] < pageDims[1]) {
        pageDims = [pageDims[1], pageDims[0]];
      }
      if (opts.orientation === 'portrait' && opts.pageSize !== 'fit' && pageDims[0] > pageDims[1]) {
        pageDims = [pageDims[1], pageDims[0]];
      }
      var page = pdf.addPage(pageDims);
      var availW = pageDims[0] - margin * 2;
      var availH = pageDims[1] - margin * 2;
      var scale = Math.min(availW / iw, availH / ih, 1);
      // "Fit to image" pages: draw at natural size (scale 1) centred.
      if (opts.pageSize === 'fit') scale = 1;
      var dw = iw * scale, dh = ih * scale;
      page.drawImage(img, {
        x: (pageDims[0] - dw) / 2,
        y: (pageDims[1] - dh) / 2,
        width: dw,
        height: dh
      });
      if (progressCb) progressCb(Math.round(((i + 1) / files.length) * 90));
    }
    var out = await pdf.save({ useObjectStreams: true });
    if (progressCb) progressCb(100);
    return { bytes: out, pageCount: pdf.getPageCount() };
  }

  window.DocuToolsConvert = {
    extractPdfPages: extractPdfPages,
    totalExtractedChars: totalExtractedChars,
    pdfToDocx: pdfToDocx,
    pdfToExcel: pdfToExcel,
    pdfToImages: pdfToImages,
    zipImages: zipImages,
    wordToPdf: wordToPdf,
    excelToPdf: excelToPdf,
    listExcelSheets: listExcelSheets,
    previewExcelRows: previewExcelRows,
    pptxToPdf: pptxToPdf,
    imagesToPdf: imagesToPdf
  };
})();
