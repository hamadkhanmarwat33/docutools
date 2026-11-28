/* DocuTools — pdf-metadata-viewer tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-pdf.js. */
(function () {
  'use strict';
  var SLUG = 'pdf-metadata-viewer';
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
      var m = await DocuToolsPdf.readPdfMetadata(bytes);
      DT.setProgress(100, 'Done');
      function fmt(v) { return (v === null || v === undefined || v === '') ? '<em>Not set</em>' : String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;'); }
      function fmtDate(d) { if (!d) return '<em>Not set</em>'; try { return new Date(d).toLocaleString(); } catch (e) { return fmt(d); } }
      var html = '<table class="stat-table">' +
        '<tr><th>Title</th><td>' + fmt(m.title) + '</td></tr>' +
        '<tr><th>Author</th><td>' + fmt(m.author) + '</td></tr>' +
        '<tr><th>Subject</th><td>' + fmt(m.subject) + '</td></tr>' +
        '<tr><th>Keywords</th><td>' + fmt(m.keywords) + '</td></tr>' +
        '<tr><th>Creator</th><td>' + fmt(m.creator) + '</td></tr>' +
        '<tr><th>Producer</th><td>' + fmt(m.producer) + '</td></tr>' +
        '<tr><th>Creation date</th><td>' + fmtDate(m.creationDate) + '</td></tr>' +
        '<tr><th>Modification date</th><td>' + fmtDate(m.modificationDate) + '</td></tr>' +
        '<tr><th>Pages</th><td>' + m.pageCount + '</td></tr>' +
        '<tr><th>File size</th><td>' + DT.formatBytes(m.fileSize) + '</td></tr></table>';
      DT.showResult(html);

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
