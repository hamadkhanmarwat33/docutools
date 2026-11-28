/* DocuTools — pdf-page-size-checker tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-pdf.js. */
(function () {
  'use strict';
  var SLUG = 'pdf-page-size-checker';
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
      await DocuToolsLibs.ensureLibs(['pdfLib'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var result = await DocuToolsPdf.readPdfPageSizes(bytes);
      DT.setProgress(100, 'Done');
      var rows = result.pages.map(function (p) {
        return '<tr><td>' + p.page + '</td><td>' + p.widthPt + ' × ' + p.heightPt + '</td><td>' + p.widthMm + ' × ' + p.heightMm + '</td><td>' + p.widthIn + ' × ' + p.heightIn + '</td><td>' + p.orientation + '</td><td>' + (p.named || '—') + '</td></tr>';
      }).join('');
      DT.showResult('<p><span class="badge badge-green">' + result.pageCount + ' page(s)</span> ' + (result.allSame ? 'All pages are the same size.' : 'Pages have mixed sizes — see the table.') + '</p><table class="stat-table"><tr><th>Page</th><th>Points</th><th>mm</th><th>inches</th><th>Orientation</th><th>Named size</th></tr>' + rows + '</table>');

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
