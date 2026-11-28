/* DocuTools — pdf-to-excel tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-convert.js. */
(function () {
  'use strict';
  var SLUG = 'pdf-to-excel';
  var opts = {
    slug: SLUG,
    accept: '.pdf,application/pdf',
    multiple: false,
    maxFiles: 1,
    sortable: false,
    acceptFn: function (f) { return /\.pdf$/i.test(f.name) ? null : '"' + f.name + '" is not a PDF file (only .pdf is accepted here).'; },
    onFilesChanged: null
  };
  DT.initDropzone(opts);
  DT.wireStartAgain(opts, SLUG);

  document.getElementById('processBtn').addEventListener('click', async function () {
    var btn = document.getElementById('processBtn');
    DT.clearAlert();
    DT.hideResult();
    DT.setProgress(0, '');
    try {

      if (DT.files.length === 0) { DT.showAlert('error', 'Choose a PDF file first.'); return; }
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfJs', 'exceljs'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var result = await DocuToolsConvert.pdfToExcel(bytes, function (p) { DT.setProgress(p, 'Extracting text…'); });
      DT.setProgress(100, 'Done');
      var outName = DT.files[0].name.replace(/\.pdf$/i, '') + '.xlsx';
      if (result.isScanned) {
        DT.showAlert('warning', 'This looks like a scanned/image-only PDF — it contains no extractable text (' + result.totalChars + ' characters found), so OCR would be required. The spreadsheet notes this instead of containing invented rows.');
      }
      DT.showResult('<p><span class="badge badge-green">Converted</span> ' + result.numPages + ' page(s) became ' + result.rows + ' spreadsheet row(s).</p><p>Columns were reconstructed heuristically (split on 2+ spaces or tabs). Check merged cells and multi-line cells by hand — complex tables may need manual cleanup.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBlob(result.blob, outName); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
