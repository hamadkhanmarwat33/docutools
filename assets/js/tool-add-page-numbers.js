/* DocuTools — add-page-numbers tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-pdf.js. */
(function () {
  'use strict';
  var SLUG = 'add-page-numbers';
  var opts = {
    slug: SLUG,
    accept: '.pdf,application/pdf',
    multiple: false,
    maxFiles: 1,
    sortable: false,
    acceptFn: function (f) { return /\.pdf$/i.test(f.name) ? null : '"' + f.name + '" is not a PDF file (only .pdf is accepted here).'; },
    onFilesChanged: function (files) { updatePageInfo(files); }
  };
  DT.initDropzone(opts);
  DT.wireStartAgain(opts, SLUG);

  var pageInfo = document.createElement('p');
  pageInfo.id = 'pageInfo';
  pageInfo.className = 'file-count';
  document.getElementById('fileList').after(pageInfo);
  async function updatePageInfo(files) {
    var info = document.getElementById('pageInfo');
    if (!info) return;
    if (!files || files.length === 0) { info.textContent = ''; return; }
    try {
      await DocuToolsLibs.loadPdfLib();
      var bytes = new Uint8Array(await files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) { info.textContent = 'This file does not look like a PDF.'; return; }
      var doc = await window.PDFLib.PDFDocument.load(bytes.slice());
      info.textContent = 'This PDF has ' + doc.getPageCount() + ' page(s).';
    } catch (e) { info.textContent = ''; }
  }

  document.getElementById('processBtn').addEventListener('click', async function () {
    var btn = document.getElementById('processBtn');
    DT.clearAlert();
    DT.hideResult();
    DT.setProgress(0, '');
    try {

      if (DT.files.length === 0) { DT.showAlert('error', 'Choose a PDF file first.'); return; }
      var start = parseInt(document.getElementById('startInput').value, 10);
      if (isNaN(start) || start < 1) throw new Error('Start number must be 1 or more.');
      var fontSize = parseInt(document.getElementById('sizeInput').value, 10);
      if (isNaN(fontSize) || fontSize < 8 || fontSize > 24) throw new Error('Font size must be between 8 and 24 pt.');
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfLib'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var result = await DocuToolsPdf.addPageNumbers(bytes, {
        position: document.getElementById('posSel').value,
        format: document.getElementById('fmtSel').value,
        start: start, fontSize: fontSize
      }, function (p) { DT.setProgress(p, 'Numbering pages…'); });
      DT.setProgress(100, 'Done');
      DT.showResult('<p><span class="badge badge-green">Done</span> Page numbers added to all ' + result.pageCount + ' page(s), starting at ' + start + '.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBytes(result.bytes, 'numbered.pdf'); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
