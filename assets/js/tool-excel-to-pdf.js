/* DocuTools — excel-to-pdf tool page logic.
 * External file only (no inline scripts, CSP-friendly). Wires the dropzone,
 * options and Process button to the shared engine in tool-convert.js. */
(function () {
  'use strict';
  var SLUG = 'excel-to-pdf';
  var opts = {
    slug: SLUG,
    accept: '.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    multiple: false,
    maxFiles: 1,
    sortable: false,
    acceptFn: function (f) { return /\.xlsx$/i.test(f.name) ? null : '"' + f.name + '" is not an Excel workbook (only .xlsx is accepted here; the old .xls format is not supported).'; },
    onFilesChanged: function (files) { updateSheetPicker(files); }
  };
  DT.initDropzone(opts);
  DT.wireStartAgain(opts, SLUG);

  var sheetWrap = document.createElement('div');
  sheetWrap.innerHTML = '<div class="field"><label for="sheetSelect">Worksheet</label><select id="sheetSelect"></select></div><div id="sheetPreview" class="preview-table-wrap"></div>';
  document.getElementById('fileList').after(sheetWrap);
  async function updateSheetPicker(files) {
    var sel = document.getElementById('sheetSelect');
    var prev = document.getElementById('sheetPreview');
    if (!sel || !prev) return;
    sel.innerHTML = '';
    prev.innerHTML = '';
    if (!files || files.length === 0) return;
    try {
      var buf = await files[0].arrayBuffer();
      var preview = await DocuToolsConvert.previewExcelRows(buf, null, 20);
      preview.sheetNames.forEach(function (name) {
        var opt = document.createElement('option');
        opt.value = name;
        opt.textContent = name;
        sel.appendChild(opt);
      });
      sel.value = preview.sheetName;
      renderPreview(preview);
      sel.onchange = async function () {
        var b2 = await DT.files[0].arrayBuffer();
        var p2 = await DocuToolsConvert.previewExcelRows(b2, sel.value, 20);
        renderPreview(p2);
      };
      function renderPreview(p) {
        if (!p.rows.length) { prev.innerHTML = '<p>This worksheet looks empty.</p>'; return; }
        var html = '<p>Preview — first ' + p.rows.length + ' row(s) of ' + p.totalRows + ' in worksheet “' + p.sheetName + '”:</p><table><tbody>';
        p.rows.forEach(function (row, ri) {
          html += '<tr>' + row.map(function (c) {
            var cell = String(c == null ? '' : c).replace(/&/g, '&amp;').replace(/</g, '&lt;');
            return ri === 0 ? '<th>' + cell + '</th>' : '<td>' + cell + '</td>';
          }).join('') + '</tr>';
        });
        html += '</tbody></table>';
        prev.innerHTML = html;
      }
    } catch (e) {
      prev.innerHTML = '<p>Could not preview this workbook: ' + (e && e.message ? e.message : e) + '</p>';
    }
  }

  document.getElementById('processBtn').addEventListener('click', async function () {
    var btn = document.getElementById('processBtn');
    DT.clearAlert();
    DT.hideResult();
    DT.setProgress(0, '');
    try {

      if (DT.files.length === 0) { DT.showAlert('error', 'Choose an Excel (.xlsx) file first.'); return; }
      btn.disabled = true;
      await DocuToolsLibs.ensureLibs(['exceljs', 'pdfLib'], btn);
      btn.disabled = true;
      var buf = await DT.files[0].arrayBuffer();
      if (!DT.validateZipSignature(new Uint8Array(buf))) throw new Error('"' + DT.files[0].name + '" does not look like a .xlsx file (an .xlsx is a ZIP archive). The old .xls format is not supported.');
      var sheetSel = document.getElementById('sheetSelect');
      var scaleVal = document.getElementById('scaleSel').value;
      var result = await DocuToolsConvert.excelToPdf(buf, {
        sheet: sheetSel ? sheetSel.value : null,
        orientation: document.getElementById('orientationSel').value,
        pageSize: document.getElementById('pageSizeSel').value,
        margins: document.getElementById('marginsSel').value,
        scale: scaleVal === 'small' ? 'small' : scaleVal === 'large' ? 'large' : 'fit'
      }, function (p) { DT.setProgress(p, 'Converting…'); });
      DT.setProgress(100, 'Done');
      DT.showResult('<p><span class="badge badge-green">Converted</span> Worksheet “' + result.sheetName + '” — ' + result.rows + ' row(s), ' + result.cols + ' column(s) — laid out on ' + result.pageCount + ' PDF page(s).</p><p>Values only: macros, formulas (shown as calculated values), charts and conditional formatting are not preserved.</p>');
      var dl = document.getElementById('downloadBtn');
      dl.hidden = false;
      var outName = DT.files[0].name.replace(/\.xlsx$/i, '') + '.pdf';
      dl.onclick = function () { DT.downloadBytes(result.bytes, outName); };

    } catch (err) {
      DT.setProgress(0, '');
      DT.showAlert('error', err && err.message ? err.message : String(err));
    } finally {
      btn.disabled = false;
    }
  });
})();
