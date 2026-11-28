/* DocuTools — split-pdf tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-pdf.js. */
(function () {
  'use strict';
  var SLUG = 'split-pdf';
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
      var mode = (document.querySelector('input[name="mode"]:checked') || {}).value || 'ranges';
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfLib'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var spec = null;
      if (mode !== 'each') {
        var doc = await window.PDFLib.PDFDocument.load(bytes.slice());
        var total = doc.getPageCount();
        spec = DT.parseRangeSpec(document.getElementById('rangeInput').value, total);
      }
      var result = await DocuToolsPdf.splitPdf(bytes, mode, spec, function (p) { DT.setProgress(p, 'Splitting…'); });
      DT.setProgress(100, 'Done');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      if (result.outputs.length === 1) {
        var o = result.outputs[0];
        DT.showResult('<p><span class="badge badge-green">Split complete</span> Created 1 file with ' + o.pageCount + ' page(s) from a ' + result.totalPages + '-page PDF.</p>');
        dl.onclick = function () { DT.downloadBytes(o.bytes, o.name); };
      } else {
        var list = result.outputs.map(function (o) { return '<li>' + o.name + ' — ' + o.pageCount + ' page(s)</li>'; }).join('');
        DT.showResult('<p><span class="badge badge-green">Split complete</span> Created ' + result.outputs.length + ' files from a ' + result.totalPages + '-page PDF. They download together as a ZIP:</p><ul>' + list + '</ul>');
        await DocuToolsLibs.ensureLibs(['jszip'], btn);
        var zipBlob = await DocuToolsPdf.zipOutputs(result.outputs);
        dl.onclick = function () { DT.downloadBlob(zipBlob, 'split-pdf.zip'); };
      }

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
