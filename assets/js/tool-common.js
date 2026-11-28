/* DocuTools — shared tool helpers (tool-common.js).
 * Loaded on every tool page after lib-loader.js. Provides: file signatures,
 * byte formatting, downloads, alerts, progress, range parsing, dropzone
 * wiring (50 MB per-file cap), recent-tools tracking, and pdf-lib text
 * helpers. No processing happens here — engines live in tool-*.js files.
 */
(function () {
  'use strict';

  var MAX_FILE_BYTES = 50 * 1024 * 1024; // 50 MB per file
  var RECENT_KEY = 'docutools-recent';

  function $(id) { return document.getElementById(id); }

  function formatBytes(n) {
    if (n === 0) return '0 B';
    if (n < 0) n = 0;
    var units = ['B', 'KB', 'MB', 'GB'];
    var i = Math.min(units.length - 1, Math.floor(Math.log(n) / Math.log(1024)));
    var v = n / Math.pow(1024, i);
    return (v >= 100 ? Math.round(v) : v.toFixed(1)) + ' ' + units[i];
  }

  function downloadBlob(blob, filename) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  }

  function downloadBytes(bytes, filename, mime) {
    var blob = new Blob([bytes], { type: mime || 'application/pdf' });
    downloadBlob(blob, filename);
  }

  /* --- File signature validation (magic bytes, not extensions) --- */
  function startsWith(bytes, seq) {
    if (!bytes || bytes.length < seq.length) return false;
    for (var i = 0; i < seq.length; i++) {
      if (bytes[i] !== seq[i]) return false;
    }
    return true;
  }
  function validatePdfSignature(bytes) {
    // %PDF
    return startsWith(bytes, [0x25, 0x50, 0x44, 0x46]);
  }
  function validateImageSignature(bytes) {
    // JPEG FF D8 FF  |  PNG 89 50 4E 47 0D 0A 1A 0A
    return startsWith(bytes, [0xFF, 0xD8, 0xFF]) ||
      startsWith(bytes, [0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  }
  function imageKind(bytes) {
    if (startsWith(bytes, [0xFF, 0xD8, 0xFF])) return 'jpg';
    if (startsWith(bytes, [0x89, 0x50, 0x4E, 0x47])) return 'png';
    return null;
  }
  function validateZipSignature(bytes) {
    // PK\x03\x04 (also PK\x05\x06 empty archive, PK\x07\x08 spanned)
    return startsWith(bytes, [0x50, 0x4B, 0x03, 0x04]) ||
      startsWith(bytes, [0x50, 0x4B, 0x05, 0x06]) ||
      startsWith(bytes, [0x50, 0x4B, 0x07, 0x08]);
  }

  /* --- Alerts / progress --- */
  function showAlert(type, message, targetId) {
    var box = $(targetId || 'alertBox');
    if (!box) return;
    box.innerHTML = '';
    var div = document.createElement('div');
    div.className = 'alert alert-' + type;
    div.setAttribute('role', 'alert');
    div.textContent = message;
    box.appendChild(div);
  }
  function clearAlert(targetId) {
    var box = $(targetId || 'alertBox');
    if (box) box.innerHTML = '';
  }
  function setProgress(pct, text) {
    var bar = document.querySelector('.progress-bar');
    var wrap = document.querySelector('.progress');
    var label = $('progressText');
    pct = Math.max(0, Math.min(100, Math.round(pct || 0)));
    if (wrap) wrap.hidden = pct <= 0 && !text;
    if (bar) {
      bar.style.width = pct + '%';
      bar.setAttribute('aria-valuenow', String(pct));
    }
    if (label) label.textContent = text || (pct > 0 ? pct + '%' : '');
  }
  function showResult(html) {
    var panel = $('resultPanel');
    if (!panel) return;
    panel.hidden = false;
    var info = $('resultInfo');
    if (info) info.innerHTML = html;
    panel.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }
  function hideResult() {
    var panel = $('resultPanel');
    if (panel) panel.hidden = true;
  }

  /* --- Range parsing: "1-3,5,8-10" -> { pages:[1,2,3,5,8,9,10], ranges:[[1,3],[5,5],[8,10]] }
   * Throws an Error with a human-readable message on any invalid input. */
  function parseRangeSpec(spec, totalPages) {
    if (typeof spec !== 'string' || !spec.trim()) {
      throw new Error('Enter a page range, e.g. "1-3, 5, 8-10".');
    }
    var pages = [];
    var ranges = [];
    var seen = {};
    var parts = spec.split(',');
    for (var i = 0; i < parts.length; i++) {
      var part = parts[i].trim();
      if (!part) throw new Error('Empty entry in range "' + spec + '" — check for a trailing comma.');
      var m = part.match(/^(\d+)\s*-\s*(\d+)$/);
      var start, end;
      if (m) {
        start = parseInt(m[1], 10);
        end = parseInt(m[2], 10);
        if (start > end) throw new Error('Invalid range "' + part + '": the start page must be before the end page.');
      } else if (/^\d+$/.test(part)) {
        start = end = parseInt(part, 10);
      } else {
        throw new Error('Could not understand "' + part + '". Use numbers and dashes, e.g. "1-3, 5, 8-10".');
      }
      if (start < 1 || end > totalPages) {
        throw new Error('Page ' + (start < 1 ? start : end) + ' is outside this PDF (1–' + totalPages + ').');
      }
      ranges.push([start, end]);
      for (var p = start; p <= end; p++) {
        if (!seen[p]) { seen[p] = true; pages.push(p); }
      }
    }
    pages.sort(function (a, b) { return a - b; });
    return { pages: pages, ranges: ranges };
  }

  /* --- Recent tools (localStorage) --- */
  function recordRecent(slug) {
    try {
      var list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]');
      list = list.filter(function (s) { return s !== slug; });
      list.unshift(slug);
      localStorage.setItem(RECENT_KEY, JSON.stringify(list.slice(0, 8)));
    } catch (e) { /* private mode / storage blocked — non-fatal */ }
  }

  function readAsArrayBuffer(file) {
    return file.arrayBuffer();
  }

  /* --- Dropzone + file list ---
   * opts: { slug, acceptLabel, acceptFn(file)->error string|null,
   *         multiple (bool), maxFiles (number), sortable (bool),
   *         onFilesChanged(files), onFileAdded(file) }
   * Manages DT.files. Renders .file-list with remove / up / down buttons.
   */
  var DT = {
    files: [],
    maxBytes: MAX_FILE_BYTES
  };

  function fileExt(name) {
    var m = /\.([A-Za-z0-9]+)$/.exec(name || '');
    return m ? m[1].toLowerCase() : '';
  }

  function renderFileList(opts) {
    var list = $('fileList');
    if (!list) return;
    list.innerHTML = '';
    DT.files.forEach(function (f, idx) {
      var item = document.createElement('div');
      item.className = 'file-item';
      var name = document.createElement('span');
      name.className = 'file-item-name';
      name.textContent = f.name;
      var meta = document.createElement('span');
      meta.className = 'badge';
      meta.textContent = formatBytes(f.size);
      item.appendChild(name);
      item.appendChild(meta);
      if (opts && opts.sortable) {
        var up = document.createElement('button');
        up.type = 'button'; up.className = 'btn btn-secondary btn-small';
        up.textContent = '↑'; up.setAttribute('aria-label', 'Move up');
        up.disabled = idx === 0;
        up.addEventListener('click', function () { moveFile(idx, -1, opts); });
        var down = document.createElement('button');
        down.type = 'button'; down.className = 'btn btn-secondary btn-small';
        down.textContent = '↓'; down.setAttribute('aria-label', 'Move down');
        down.disabled = idx === DT.files.length - 1;
        down.addEventListener('click', function () { moveFile(idx, 1, opts); });
        item.appendChild(up);
        item.appendChild(down);
      }
      var rm = document.createElement('button');
      rm.type = 'button'; rm.className = 'btn btn-secondary btn-small';
      rm.textContent = 'Remove';
      rm.addEventListener('click', function () {
        DT.files.splice(idx, 1);
        renderFileList(opts);
        if (opts && opts.onFilesChanged) opts.onFilesChanged(DT.files);
      });
      item.appendChild(rm);
      list.appendChild(item);
    });
    var count = $('fileCount');
    if (count) count.textContent = DT.files.length ? DT.files.length + ' file(s) selected' : '';
  }

  function moveFile(idx, delta, opts) {
    var j = idx + delta;
    if (j < 0 || j >= DT.files.length) return;
    var tmp = DT.files[idx];
    DT.files[idx] = DT.files[j];
    DT.files[j] = tmp;
    renderFileList(opts);
    if (opts && opts.onFilesChanged) opts.onFilesChanged(DT.files);
  }

  function addFiles(fileList, opts) {
    var incoming = Array.prototype.slice.call(fileList || []);
    var maxFiles = (opts && opts.maxFiles) || 1;
    var errors = [];
    incoming.forEach(function (f) {
      if (DT.files.length >= maxFiles) {
        errors.push('Only ' + maxFiles + ' file(s) allowed — "' + f.name + '" was skipped.');
        return;
      }
      if (f.size > MAX_FILE_BYTES) {
        errors.push('"' + f.name + '" is ' + formatBytes(f.size) + ' — the limit is 50 MB per file.');
        return;
      }
      if (f.size === 0) {
        errors.push('"' + f.name + '" is empty.');
        return;
      }
      if (opts && opts.acceptFn) {
        var err = opts.acceptFn(f);
        if (err) { errors.push(err); return; }
      }
      DT.files.push(f);
    });
    if (errors.length) showAlert('error', errors.join(' '));
    else clearAlert();
    renderFileList(opts);
    if (opts && opts.onFilesChanged) opts.onFilesChanged(DT.files);
  }

  function initDropzone(opts) {
    var dz = $('dropzone');
    var input = $('fileInput');
    var browse = $('browseBtn');
    if (!dz || !input) return;
    if (opts && opts.multiple) input.multiple = true;
    if (opts && opts.accept) input.accept = opts.accept;
    if (browse) browse.addEventListener('click', function () { input.click(); });
    dz.addEventListener('click', function (e) {
      if (e.target === dz || e.target.closest('.dropzone-hint')) input.click();
    });
    dz.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); input.click(); }
    });
    ['dragenter', 'dragover'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.add('drag-over'); });
    });
    ['dragleave', 'drop'].forEach(function (ev) {
      dz.addEventListener(ev, function (e) { e.preventDefault(); dz.classList.remove('drag-over'); });
    });
    dz.addEventListener('drop', function (e) {
      addFiles(e.dataTransfer.files, opts);
    });
    input.addEventListener('change', function () {
      addFiles(input.files, opts);
      input.value = '';
    });
    renderFileList(opts);
  }

  function clearFiles(opts) {
    DT.files = [];
    renderFileList(opts);
    hideResult();
    clearAlert();
    setProgress(0, '');
    var dl = $('downloadBtn');
    if (dl) dl.hidden = true;
  }

  function wireStartAgain(opts, slug) {
    var btn = $('startAgainBtn');
    if (btn) btn.addEventListener('click', function () { clearFiles(opts); });
    if (slug) recordRecent(slug);
  }

  /* --- pdf-lib text helpers --- */
  function hexToRgb(hex, PDFLib) {
    var h = (hex || '#000000').replace('#', '');
    if (h.length === 3) h = h.split('').map(function (c) { return c + c; }).join('');
    var r = parseInt(h.substr(0, 2), 16) / 255;
    var g = parseInt(h.substr(2, 2), 16) / 255;
    var b = parseInt(h.substr(4, 2), 16) / 255;
    return PDFLib.rgb(r, g, b);
  }

  /* Wrap text to maxWidth using a pdf-lib font. Returns array of lines. */
  function wrapText(text, font, size, maxWidth) {
    var words = String(text == null ? '' : text).split(/\s+/).filter(Boolean);
    var lines = [];
    var line = '';
    words.forEach(function (word) {
      var test = line ? line + ' ' + word : word;
      if (font.widthOfTextAtSize(test, size) <= maxWidth || !line) {
        line = test;
      } else {
        lines.push(line);
        line = word;
      }
    });
    if (line) lines.push(line);
    return lines.length ? lines : [''];
  }

  /* Draw wrapped text on a page starting at (x, yTop). Returns y of the
   * next free line (below the last drawn line). */
  function drawWrappedText(page, text, opts) {
    var font = opts.font, size = opts.size || 11;
    var x = opts.x, y = opts.y, maxWidth = opts.maxWidth;
    var lineHeight = opts.lineHeight || size * 1.45;
    var color = opts.color;
    var lines = wrapText(text, font, size, maxWidth);
    lines.forEach(function (ln) {
      page.drawText(ln, { x: x, y: y, size: size, font: font, color: color });
      y -= lineHeight;
    });
    return y;
  }

  var PAGE_SIZES = [
    { name: 'A4', w: 595.28, h: 841.89 },
    { name: 'A5', w: 419.53, h: 595.28 },
    { name: 'A3', w: 841.89, h: 1190.55 },
    { name: 'Letter', w: 612, h: 792 },
    { name: 'Legal', w: 612, h: 1008 },
    { name: 'Tabloid', w: 792, h: 1224 },
    { name: 'Executive', w: 522, h: 756 }
  ];

  function namedPageSize(w, h) {
    var tol = 2;
    for (var i = 0; i < PAGE_SIZES.length; i++) {
      var s = PAGE_SIZES[i];
      if ((Math.abs(w - s.w) <= tol && Math.abs(h - s.h) <= tol) ||
        (Math.abs(w - s.h) <= tol && Math.abs(h - s.w) <= tol)) {
        return s.name + (w > h ? ' (landscape)' : '');
      }
    }
    return null;
  }

  function ptToMm(pt) { return pt * 25.4 / 72; }
  function ptToIn(pt) { return pt / 72; }

  window.DT = Object.assign(DT, {
    $: $, formatBytes: formatBytes,
    downloadBlob: downloadBlob, downloadBytes: downloadBytes,
    validatePdfSignature: validatePdfSignature,
    validateImageSignature: validateImageSignature, imageKind: imageKind,
    validateZipSignature: validateZipSignature,
    showAlert: showAlert, clearAlert: clearAlert,
    setProgress: setProgress, showResult: showResult, hideResult: hideResult,
    parseRangeSpec: parseRangeSpec,
    recordRecent: recordRecent,
    readAsArrayBuffer: readAsArrayBuffer,
    initDropzone: initDropzone, renderFileList: renderFileList,
    clearFiles: clearFiles, wireStartAgain: wireStartAgain,
    hexToRgb: hexToRgb, wrapText: wrapText, drawWrappedText: drawWrappedText,
    namedPageSize: namedPageSize, ptToMm: ptToMm, ptToIn: ptToIn,
    MAX_FILE_BYTES: MAX_FILE_BYTES, fileExt: fileExt
  });
})();
