/* DocuTools — merge-pdf tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-pdf.js. */
(function () {
  'use strict';
  var SLUG = 'merge-pdf';
  var opts = {
    slug: SLUG,
    accept: '.pdf,application/pdf',
    multiple: true,
    maxFiles: 20,
    sortable: true,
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

      if (DT.files.length < 2) { DT.showAlert('error', 'Choose at least two PDF files to merge.'); return; }
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfLib'], btn);
      btn.disabled = true;
      var allBytes = [];
      for (var i = 0; i < DT.files.length; i++) {
        var b = new Uint8Array(await DT.files[i].arrayBuffer());
        if (!DT.validatePdfSignature(b)) throw new Error('"' + DT.files[i].name + '" does not look like a PDF file (it does not start with %PDF).');
        allBytes.push(b);
        DT.setProgress(Math.round(((i + 1) / DT.files.length) * 20), 'Reading files…');
      }
      var result = await DocuToolsPdf.mergePdfs(allBytes, function (p) { DT.setProgress(20 + Math.round(p * 0.7), 'Merging…'); });
      DT.setProgress(100, 'Done');
      DT.showResult('<p><span class="badge badge-green">Merged</span> ' + result.pageCount +
        ' pages from ' + DT.files.length + ' files. Page count verified: ' +
        result.perFile.join(' + ') + ' = ' + result.pageCount + '.</p>' +
        '<p>Download the file below. The original files are unchanged.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBytes(result.bytes, 'merged.pdf'); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
