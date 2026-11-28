/* DocuTools — compress-pdf tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-compress.js. */
(function () {
  'use strict';
  var SLUG = 'compress-pdf';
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
      var level = (document.querySelector('input[name="level"]:checked') || {}).value || 'balanced';
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfLib'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var result = await DocuToolsCompress.compressPdf(bytes, level, function (p) { DT.setProgress(p, 'Compressing…'); });
      DT.setProgress(100, 'Done');
      var pct = result.reductionPct;
      var pctText = pct >= 1 ? pct.toFixed(1) + '%' : 'less than 1%';
      var html = '<table class="stat-table">' +
        '<tr><th>Original size</th><td>' + DT.formatBytes(result.originalBytes) + '</td></tr>' +
        '<tr><th>Compressed size</th><td>' + DT.formatBytes(result.outputBytes) + '</td></tr>' +
        '<tr><th>Reduction</th><td>' + pctText + (pct >= 1 ? ' (' + DT.formatBytes(result.originalBytes - result.outputBytes) + ' saved)' : '') + '</td></tr>' +
        '<tr><th>Pages</th><td>' + result.pageCount + '</td></tr></table>' +
        '<p>' + result.notes.join(' ') + '</p>';
      DT.showResult(html);
      if (pct < 1) DT.showAlert('warning', 'This file could not be compressed further — the output is essentially the same size as the original. Text-heavy PDFs usually shrink 10–30%; scanned or image-heavy PDFs usually shrink only 0–8% because their images are stored unchanged.');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBytes(result.bytes, 'compressed.pdf'); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
