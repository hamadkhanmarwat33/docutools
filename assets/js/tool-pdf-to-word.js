/* DocuTools — pdf-to-word tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-convert.js. */
(function () {
  'use strict';
  var SLUG = 'pdf-to-word';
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
      await DocuToolsLibs.ensureLibs(['pdfJs', 'docx'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var result = await DocuToolsConvert.pdfToDocx(bytes, function (p) { DT.setProgress(p, 'Extracting text…'); });
      DT.setProgress(100, 'Done');
      var outName = DT.files[0].name.replace(/\.pdf$/i, '') + '.docx';
      if (result.isScanned) {
        DT.showAlert('warning', 'This looks like a scanned/image-only PDF — it contains no extractable text (' + result.totalChars + ' characters found across ' + result.numPages + ' page(s)), so OCR would be required. This DOCX contains a notice page instead of invented text.');
        DT.showResult('<p><span class="badge badge-amber">Scanned PDF</span> No extractable text was found, so the DOCX contains a notice page explaining that OCR is required. No text was invented or guessed.</p>');
      } else {
        DT.showResult('<p><span class="badge badge-green">Converted</span> ' + result.numPages + ' page(s), ' + result.totalChars + ' characters of text extracted into an editable .docx file.</p><p>Complex layouts, tables, columns, and scanned documents may require manual formatting.</p>');
      }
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
