/* DocuTools — reduce-pdf-image-size tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-compress.js. */
(function () {
  'use strict';
  var SLUG = 'reduce-pdf-image-size';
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
      var result = await DocuToolsCompress.compressPdf(bytes, 'imageSize', function (p) { DT.setProgress(p, 'Processing…'); });
      DT.setProgress(100, 'Done');
      var pct = result.reductionPct;
      // Signed size change — never hide growth behind "less than 1%".
      var changeText = result.grew
        ? '+' + result.changePct.toFixed(1) + '% larger (' + DT.formatBytes(result.outputBytes - result.originalBytes) + ' larger)'
        : (pct >= 1
          ? '-' + pct.toFixed(1) + '% (' + DT.formatBytes(result.originalBytes - result.outputBytes) + ' saved)'
          : 'less than 1% smaller');
      var html = '<table class="stat-table">' +
        '<tr><th>Original size</th><td>' + DT.formatBytes(result.originalBytes) + '</td></tr>' +
        '<tr><th>New size</th><td>' + DT.formatBytes(result.outputBytes) + '</td></tr>' +
        '<tr><th>Size change</th><td>' + changeText + '</td></tr>' +
        '<tr><th>Pages</th><td>' + result.pageCount + '</td></tr></table>' +
        '<p>Embedded images were preserved unchanged — this engine cannot downsample or recompress images. Only the file structure was compacted and metadata removed.</p>';
      DT.showResult(html);
      if (result.grew) DT.showAlert('warning', 'The new file is actually ' + result.changePct.toFixed(1) + '% LARGER than the original (' + DT.formatBytes(result.originalBytes) + ' → ' + DT.formatBytes(result.outputBytes) + '). Re-saving a tiny, already-compact PDF can add overhead. The download below gives you the original file instead — it is the smaller file.');
      else if (pct < 1) DT.showAlert('warning', 'This file could not be compressed further — the output is essentially the same size as the original. Its size is dominated by embedded images, which this tool preserves unchanged.');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      if (result.grew) {
        dl.textContent = 'Download original PDF';
        dl.onclick = function () { DT.downloadBytes(bytes, DT.files[0].name); };
      } else {
        dl.textContent = 'Download';
        dl.onclick = function () { DT.downloadBytes(result.bytes, 'reduced-image-size.pdf'); };
      }

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
