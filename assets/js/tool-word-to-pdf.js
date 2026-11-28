/* DocuTools — word-to-pdf tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-convert.js. */
(function () {
  'use strict';
  var SLUG = 'word-to-pdf';
  var opts = {
    slug: SLUG,
    accept: '.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    multiple: false,
    maxFiles: 1,
    sortable: false,
    acceptFn: function (f) { return /\.docx$/i.test(f.name) ? null : '"' + f.name + '" is not a Word document (only .docx is accepted here; the old .doc format is not supported).'; },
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

      if (DT.files.length === 0) { DT.showAlert('error', 'Choose a Word (.docx) file first.'); return; }
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['mammoth', 'pdfLib'], btn);
      btn.disabled = true;
      var buf = await DT.files[0].arrayBuffer();
      if (!DT.validateZipSignature(new Uint8Array(buf))) throw new Error('"' + DT.files[0].name + '" does not look like a .docx file (a .docx is a ZIP archive). The old .doc format is not supported.');
      var result = await DocuToolsConvert.wordToPdf(buf, function (p) { DT.setProgress(p, 'Converting…'); });
      DT.setProgress(100, 'Done');
      var warn = result.warnings.length ? '<p>Converter notes: ' + result.warnings.slice(0, 3).join('; ') + '</p>' : '';
      DT.showResult('<p><span class="badge badge-green">Converted</span> ' + result.blocks + ' text block(s) laid out on ' + result.pageCount + ' A4 page(s).</p><p><strong>Text-based PDF</strong> — formatting, images, tables and charts are simplified; this is not a pixel-perfect Word conversion.</p>' + warn);
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      var outName = DT.files[0].name.replace(/\.docx$/i, '') + '.pdf';
      dl.onclick = function () { DT.downloadBytes(result.bytes, outName); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
