/* DocuTools — powerpoint-to-pdf tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-convert.js. */
(function () {
  'use strict';
  var SLUG = 'powerpoint-to-pdf';
  var opts = {
    slug: SLUG,
    accept: '.pptx,application/vnd.openxmlformats-officedocument.presentationml.presentation',
    multiple: false,
    maxFiles: 1,
    sortable: false,
    acceptFn: function (f) { return /\.pptx$/i.test(f.name) ? null : '"' + f.name + '" is not a PowerPoint file (only .pptx is accepted here; the old .ppt format is not supported).'; },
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

      if (DT.files.length === 0) { DT.showAlert('error', 'Choose a PowerPoint (.pptx) file first.'); return; }
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['jszip', 'pdfLib'], btn);
      btn.disabled = true;
      var buf = await DT.files[0].arrayBuffer();
      if (!DT.validateZipSignature(new Uint8Array(buf))) throw new Error('"' + DT.files[0].name + '" does not look like a .pptx file (a .pptx is a ZIP archive). The old .ppt format is not supported.');
      var result = await DocuToolsConvert.pptxToPdf(buf, function (p) { DT.setProgress(p, 'Reading slides…'); });
      DT.setProgress(100, 'Done');
      DT.showResult('<p><span class="badge badge-green">Converted</span> ' + result.slideCount + ' slide(s) became ' + result.pageCount + ' PDF page(s).</p><p><strong>Text-based PDF</strong> — slide layouts, images, animations and charts are not preserved.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      var outName = DT.files[0].name.replace(/\.pptx$/i, '') + '.pdf';
      dl.onclick = function () { DT.downloadBytes(result.bytes, outName); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
