/* DocuTools — pdf-to-jpg tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-convert.js. */
(function () {
  'use strict';
  var SLUG = 'pdf-to-jpg';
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
      var mode = (document.querySelector('input[name="pages"]:checked') || {}).value || 'all';
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfJs', 'jszip'], btn);
      btn.disabled = true;
      var bytes = new Uint8Array(await DT.files[0].arrayBuffer());
      if (!DT.validatePdfSignature(bytes)) throw new Error('"' + DT.files[0].name + '" does not look like a PDF file (it does not start with %PDF).');
      var pageList = null;
      var pdfjsLib = await DocuToolsLibs.loadPdfJs();
      var pdf = await pdfjsLib.getDocument({ data: bytes.slice() }).promise;
      var total = pdf.numPages;
      if (mode === 'range') {
        var spec = DT.parseRangeSpec(document.getElementById('rangeInput').value, total);
        pageList = spec.pages;
      }
      var result = await DocuToolsConvert.pdfToImages(bytes, { format: 'jpeg', pages: mode === 'range' ? 'range' : 'all', pageList: pageList, scale: 2 }, function (p) { DT.setProgress(p, 'Rendering pages…'); });
      DT.setProgress(100, 'Done');
      var base = DT.files[0].name.replace(/\.pdf$/i, '');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      if (result.images.length === 1) {
        DT.showResult('<p><span class="badge badge-green">Converted</span> 1 page rendered at 2x scale as jpg.</p>');
        var single = result.images[0];
        dl.onclick = function () { DT.downloadBlob(single.blob, base + '-page-' + single.page + '.jpg'); };
      } else {
        DT.showResult('<p><span class="badge badge-green">Converted</span> ' + result.images.length + ' pages rendered at 2x scale. They download together as a ZIP, one jpg image per page.</p>');
        var zipBlob = await DocuToolsConvert.zipImages(result.images, base, 'jpg');
        dl.onclick = function () { DT.downloadBlob(zipBlob, base + '-jpg.zip'); };
      }

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
