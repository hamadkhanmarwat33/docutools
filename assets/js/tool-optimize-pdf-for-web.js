/* DocuTools — optimize-pdf-for-web tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-compress.js. */
(function () {
  'use strict';
  var SLUG = 'optimize-pdf-for-web';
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
      var result = await DocuToolsCompress.compressPdf(bytes, 'web', function (p) { DT.setProgress(p, 'Optimizing…'); });
      DT.setProgress(100, 'Done');
      var pct = result.reductionPct;
      var pctText = pct >= 1 ? pct.toFixed(1) + '%' : 'less than 1%';
      var html = '<table class="stat-table">' +
        '<tr><th>Original size</th><td>' + DT.formatBytes(result.originalBytes) + '</td></tr>' +
        '<tr><th>Optimized size</th><td>' + DT.formatBytes(result.outputBytes) + '</td></tr>' +
        '<tr><th>Reduction</th><td>' + pctText + '</td></tr>' +
        '<tr><th>Pages</th><td>' + result.pageCount + '</td></tr></table>' +
        '<p>What was done: re-saved with compressed object streams, metadata removed, smaller of two serialisations kept. What was NOT done: linearization (“fast web view”) and image recompression — neither is possible with this engine, and the images were preserved unchanged.</p>';
      DT.showResult(html);
      if (pct < 1) DT.showAlert('warning', 'This file could not be compressed further — the output is essentially the same size as the original.');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBytes(result.bytes, 'optimized-for-web.pdf'); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
