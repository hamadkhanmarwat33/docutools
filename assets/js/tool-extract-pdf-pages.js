/* DocuTools — extract-pdf-pages tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-organize.js, tool-pdf.js. */
(function () {
  'use strict';
  var SLUG = 'extract-pdf-pages';
  var opts = {
    slug: SLUG,
    accept: '.pdf,application/pdf',
    multiple: false,
    maxFiles: 1,
    sortable: false,
    acceptFn: function (f) { return /\.pdf$/i.test(f.name) ? null : '"' + f.name + '" is not a PDF file (only .pdf is accepted here).'; },
    onFilesChanged: function (files) { loadOrganizeFile(files); }
  };
  DT.initDropzone(opts);
  DT.wireStartAgain(opts, SLUG);

  var engine = new DocuToolsOrganize.OrganizeEngine({ containerId: 'pageGrid', mode: 'extract', onChange: function (s) {
    var el = document.getElementById('orgSummary');
    if (el) el.textContent = 'Pages: ' + s.totalPages + ' · Selected: ' + s.selectedCount + ' · Rotated: ' + s.rotatedCount + ' · Output pages: ' + s.outputPages;
  } });
  window._orgEngine = engine;
  var selAll = document.getElementById('selectAllBtn');
  if (selAll) selAll.addEventListener('click', function () { engine.selectAll(); });
  var selNone = document.getElementById('selectNoneBtn');
  if (selNone) selNone.addEventListener('click', function () { engine.selectNone(); });
  async function loadOrganizeFile(files) {
    if (!files || files.length === 0) { engine.reset(); return; }
    try {
      DT.setProgress(10, 'Loading PDF…');
      var total = await engine.loadFile(files[0], function (p) { DT.setProgress(p, 'Rendering page previews…'); });
      DT.setProgress(0, '');
      DT.clearAlert();
      var el = document.getElementById('orgSummary');
      if (el) el.textContent = 'Loaded ' + total + ' page(s). Use the controls on each page below.';
    } catch (e) {
      DT.setProgress(0, '');
      DT.showAlert('error', e && e.message ? e.message : String(e));
    }
  }

  document.getElementById('processBtn').addEventListener('click', async function () {
    var btn = document.getElementById('processBtn');
    DT.clearAlert();
    DT.hideResult();
    DT.setProgress(0, '');
    try {

      if (DT.files.length === 0 || !window._orgEngine) { DT.showAlert('error', 'Choose a PDF file first.'); return; }
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfLib', 'pdfJs'], btn);
      btn.disabled = true;
      DT.setProgress(20, 'Building your PDF…');
      var result = await window._orgEngine.buildOutput();
      DT.setProgress(100, 'Done');
      DT.showResult('<p><span class="badge badge-green">Done</span> Your new PDF has ' + result.pageCount + ' page(s). The original file is unchanged.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBytes(result.bytes, 'extracted-pages.pdf'); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
