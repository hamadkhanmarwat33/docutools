/* DocuTools — add-text-watermark tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-pdf.js. */
(function () {
  'use strict';
  var SLUG = 'add-text-watermark';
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
      var text = document.getElementById('wmText').value.trim();
      if (!text) throw new Error('Enter the watermark text.');
      var opacity = parseFloat(document.getElementById('opacityInput').value);
      if (isNaN(opacity) || opacity < 0.05 || opacity > 1) throw new Error('Opacity must be between 0.05 and 1.');
      var fontSize = parseInt(document.getElementById('sizeInput').value, 10);
      if (isNaN(fontSize) || fontSize < 12 || fontSize > 120) throw new Error('Font size must be between 12 and 120 pt.');
      var rotation = parseInt(document.getElementById('rotInput').value, 10);
      if (isNaN(rotation) || rotation < -90 || rotation > 90) throw new Error('Rotation must be between -90 and 90 degrees.');
      var mode = (document.querySelector('input[name="pages"]:checked') || {}).value || 'all';
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfLib'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var pageList = null;
      if (mode === 'range') {
        var doc = await window.PDFLib.PDFDocument.load(bytes.slice());
        var spec = DT.parseRangeSpec(document.getElementById('rangeInput').value, doc.getPageCount());
        pageList = spec.pages;
      }
      var result = await DocuToolsPdf.addTextWatermark(bytes, {
        text: text, opacity: opacity, fontSize: fontSize, rotation: rotation,
        color: document.getElementById('colorInput').value,
        pages: mode === 'range' ? 'range' : 'all', pageList: pageList
      }, function (p) { DT.setProgress(p, 'Watermarking…'); });
      DT.setProgress(100, 'Done');
      DT.showResult('<p><span class="badge badge-green">Done</span> Watermark “' + text.replace(/&/g, '&amp;').replace(/</g, '&lt;') + '” stamped on ' + result.stampedPages + ' of ' + result.pageCount + ' page(s) at ' + Math.round(opacity * 100) + '% opacity.</p><p>Note: a watermark is a visible deterrent, not copy protection — the underlying text can still be selected and copied.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBytes(result.bytes, 'watermarked.pdf'); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
