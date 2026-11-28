/* DocuTools — image-to-pdf tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-convert.js
 * (DocuToolsConvert.imagesToPdf) — the same engine behind JPG to PDF and
 * PNG to PDF, so no conversion logic is duplicated here. Accepts both
 * JPEG and PNG images (unlike the single-format pages). */
(function () {
  'use strict';
  var SLUG = 'image-to-pdf';
  var opts = {
    slug: SLUG,
    accept: '.jpg,.jpeg,.png,image/jpeg,image/png',
    multiple: true,
    maxFiles: 20,
    sortable: true,
    acceptFn: function (f) { return /\.(jpe?g|png)$/i.test(f.name) ? null : '"' + f.name + '" is not a JPG or PNG image (only .jpg / .jpeg / .png is accepted here).'; },
    onFilesChanged: function (files) { updateThumbs(files); }
  };
  DT.initDropzone(opts);
  DT.wireStartAgain(opts, SLUG);

  var thumbRow = document.createElement('div');
  thumbRow.id = 'thumbRow';
  thumbRow.className = 'thumb-row';
  document.getElementById('fileList').after(thumbRow);
  function updateThumbs(files) {
    var row = document.getElementById('thumbRow');
    if (!row) return;
    row.innerHTML = '';
    (files || []).forEach(function (f) {
      var img = document.createElement('img');
      img.alt = f.name;
      img.title = f.name;
      img.src = URL.createObjectURL(f);
      row.appendChild(img);
    });
  }

  document.getElementById('processBtn').addEventListener('click', async function () {
    var btn = document.getElementById('processBtn');
    DT.clearAlert();
    DT.hideResult();
    DT.setProgress(0, '');
    try {

      if (DT.files.length === 0) { DT.showAlert('error', 'Choose at least one image first.'); return; }
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['pdfLib'], btn);
      btn.disabled = true;
      for (var i = 0; i < DT.files.length; i++) {
        var probe = new Uint8Array(await DT.files[i].arrayBuffer());
        if (!DT.validateImageSignature(probe)) throw new Error('"' + DT.files[i].name + '" is not a JPEG or PNG image.');
      }
      var result = await DocuToolsConvert.imagesToPdf(DT.files, {
        orientation: document.getElementById('orientationSel').value,
        pageSize: document.getElementById('pageSizeSel').value,
        margins: document.getElementById('marginsSel').value
      }, function (p) { DT.setProgress(p, 'Building PDF…'); });
      DT.setProgress(100, 'Done');
      DT.showResult('<p><span class="badge badge-green">Created</span> ' + result.pageCount + ' page(s) from ' + DT.files.length + ' image(s). Images were embedded at original quality.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      dl.onclick = function () { DT.downloadBytes(result.bytes, 'images.pdf'); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
