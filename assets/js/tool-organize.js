/* DocuTools — shared organize engine (tool-organize.js).
 * Powers extract-pdf-pages, delete-pdf-pages, rotate-pdf-pages,
 * reorder-pdf-pages and organize-pdf. One UI: pdf.js page thumbnails,
 * per-page select (extract/delete), per-page 90° rotation, drag-and-drop
 * + up/down reorder. Output is built with @cantoo/pdf-lib (copyPages) so the
 * original file is never modified. Rotation is additive on top of any
 * rotation the source page already has.
 */
(function () {
  'use strict';

  function OrganizeEngine(opts) {
    this.containerId = opts.containerId || 'pageGrid';
    this.mode = opts.mode || 'organize'; // extract | delete | rotate | reorder | organize
    this.onChange = opts.onChange || null;
    this.pdfBytes = null;
    this.pdfJsDoc = null;
    this.totalPages = 0;
    this.order = [];      // array of 0-based source page indices, in output order
    this.rotations = {};  // source page index -> extra degrees (0/90/180/270)
    this.selected = {};   // source page index -> true (extract/delete selection)
  }

  OrganizeEngine.prototype.reset = function () {
    this.pdfBytes = null;
    this.pdfJsDoc = null;
    this.totalPages = 0;
    this.order = [];
    this.rotations = {};
    this.selected = {};
    var c = document.getElementById(this.containerId);
    if (c) c.innerHTML = '';
  };

  OrganizeEngine.prototype.loadFile = async function (file, progressCb) {
    this.reset();
    var bytes = new Uint8Array(await file.arrayBuffer());
    if (!DT.validatePdfSignature(bytes)) {
      throw new Error('"' + file.name + '" does not look like a PDF file (it does not start with %PDF).');
    }
    this.pdfBytes = bytes;
    var pdfjsLib = await DocuToolsLibs.loadPdfJs();
    var loadingTask = pdfjsLib.getDocument({ data: bytes.slice() });
    this.pdfJsDoc = await loadingTask.promise;
    this.totalPages = this.pdfJsDoc.numPages;
    this.order = [];
    for (var i = 0; i < this.totalPages; i++) this.order.push(i);
    await this.renderThumbnails(progressCb);
    return this.totalPages;
  };

  OrganizeEngine.prototype.renderThumbnails = async function (progressCb) {
    var container = document.getElementById(this.containerId);
    if (!container) return;
    container.innerHTML = '';
    var mode = this.mode;
    var self = this;
    for (var idx = 0; idx < this.order.length; idx++) {
      var pageIndex = this.order[idx];
      var card = document.createElement('div');
      card.className = 'page-card';
      card.dataset.pageIndex = String(pageIndex);
      card.draggable = (mode === 'reorder' || mode === 'organize');
      var canvas = document.createElement('canvas');
      canvas.className = 'page-thumb';
      card.appendChild(canvas);
      var label = document.createElement('div');
      label.className = 'page-card-label';
      label.textContent = 'Page ' + (pageIndex + 1);
      card.appendChild(label);
      // Selection checkbox (extract / delete / organize)
      if (mode === 'extract' || mode === 'delete' || mode === 'organize') {
        var selLabel = document.createElement('label');
        selLabel.className = 'page-card-select';
        var cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.checked = !!this.selected[pageIndex];
        cb.setAttribute('aria-label', 'Select page ' + (pageIndex + 1));
        cb.addEventListener('change', (function (pi, box) {
          return function () {
            if (box.checked) self.selected[pi] = true;
            else delete self.selected[pi];
            self._refreshCardStates();
            if (self.onChange) self.onChange(self.summary());
          };
        })(pageIndex, cb));
        selLabel.appendChild(cb);
        selLabel.appendChild(document.createTextNode(mode === 'delete' ? ' Delete' : ' Select'));
        card.appendChild(selLabel);
      }
      // Rotate button (rotate / organize)
      if (mode === 'rotate' || mode === 'organize') {
        var rotBtn = document.createElement('button');
        rotBtn.type = 'button';
        rotBtn.className = 'btn btn-secondary btn-small';
        rotBtn.textContent = 'Rotate 90°';
        rotBtn.addEventListener('click', (function (pi) {
          return function () {
            self.rotations[pi] = ((self.rotations[pi] || 0) + 90) % 360;
            self._refreshCardStates();
            if (self.onChange) self.onChange(self.summary());
          };
        })(pageIndex));
        card.appendChild(rotBtn);
        var rotBadge = document.createElement('span');
        rotBadge.className = 'badge rot-badge';
        rotBadge.hidden = !(this.rotations[pageIndex] > 0);
        rotBadge.textContent = 'Rotated ' + (this.rotations[pageIndex] || 0) + '°';
        card.appendChild(rotBadge);
      }
      // Up/down reorder buttons (reorder / organize)
      if (mode === 'reorder' || mode === 'organize') {
        var upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'btn btn-secondary btn-small';
        upBtn.textContent = '↑';
        upBtn.setAttribute('aria-label', 'Move page earlier');
        upBtn.addEventListener('click', (function (pos) {
          return function () { self.movePage(pos, -1); };
        })(idx));
        var downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'btn btn-secondary btn-small';
        downBtn.textContent = '↓';
        downBtn.setAttribute('aria-label', 'Move page later');
        downBtn.addEventListener('click', (function (pos) {
          return function () { self.movePage(pos, 1); };
        })(idx));
        card.appendChild(upBtn);
        card.appendChild(downBtn);
      }
      container.appendChild(card);
      try {
        var page = await this.pdfJsDoc.getPage(pageIndex + 1);
        var viewport = page.getViewport({ scale: 0.32 });
        canvas.width = Math.max(1, Math.floor(viewport.width));
        canvas.height = Math.max(1, Math.floor(viewport.height));
        var ctx = canvas.getContext('2d');
        await page.render({ canvasContext: ctx, viewport: viewport }).promise;
      } catch (e) {
        var err = document.createElement('div');
        err.className = 'page-thumb-error';
        err.textContent = 'Preview unavailable';
        card.appendChild(err);
      }
      if (progressCb) progressCb(Math.round(((idx + 1) / this.order.length) * 100));
    }
    this._refreshCardStates();
    this._wireDragDrop(container);
  };

  OrganizeEngine.prototype._refreshCardStates = function () {
    var container = document.getElementById(this.containerId);
    if (!container) return;
    var cards = container.querySelectorAll('.page-card');
    cards.forEach(function (card) {
      var pi = parseInt(card.dataset.pageIndex, 10);
      var badge = card.querySelector('.rot-badge');
      if (badge) {
        var rot = (this.rotations[pi] || 0);
        badge.hidden = rot === 0;
        badge.textContent = 'Rotated ' + rot + '°';
      }
      var cb = card.querySelector('input[type="checkbox"]');
      if (cb) cb.checked = !!this.selected[pi];
      card.classList.toggle('is-selected', !!this.selected[pi]);
      card.classList.toggle('is-rotated', (this.rotations[pi] || 0) > 0);
    }.bind(this));
  };

  OrganizeEngine.prototype._wireDragDrop = function (container) {
    var self = this;
    var dragPos = null;
    container.querySelectorAll('.page-card').forEach(function (card, pos) {
      card.addEventListener('dragstart', function (e) {
        dragPos = pos;
        e.dataTransfer.effectAllowed = 'move';
        try { e.dataTransfer.setData('text/plain', String(pos)); } catch (err) {}
        card.classList.add('dragging');
      });
      card.addEventListener('dragend', function () {
        card.classList.remove('dragging');
        dragPos = null;
      });
      card.addEventListener('dragover', function (e) {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
      });
      card.addEventListener('drop', function (e) {
        e.preventDefault();
        var from = dragPos;
        if (from === null || from === undefined) {
          try { from = parseInt(e.dataTransfer.getData('text/plain'), 10); } catch (err) { from = NaN; }
        }
        if (isNaN(from) || from === pos) return;
        var item = self.order.splice(from, 1)[0];
        self.order.splice(pos, 0, item);
        self.renderThumbnails();
        if (self.onChange) self.onChange(self.summary());
      });
    });
  };

  OrganizeEngine.prototype.movePage = function (pos, delta) {
    var j = pos + delta;
    if (j < 0 || j >= this.order.length) return;
    var tmp = this.order[pos];
    this.order[pos] = this.order[j];
    this.order[j] = tmp;
    this.renderThumbnails();
    if (this.onChange) this.onChange(this.summary());
  };

  OrganizeEngine.prototype.selectAll = function () {
    for (var i = 0; i < this.totalPages; i++) this.selected[i] = true;
    this._refreshCardStates();
    if (this.onChange) this.onChange(this.summary());
  };

  OrganizeEngine.prototype.selectNone = function () {
    this.selected = {};
    this._refreshCardStates();
    if (this.onChange) this.onChange(this.summary());
  };

  OrganizeEngine.prototype.summary = function () {
    var selectedCount = Object.keys(this.selected).length;
    var rotatedCount = Object.keys(this.rotations).filter(function (k) {
      return this.rotations[k] > 0;
    }.bind(this)).length;
    var reordered = this.order.some(function (pi, i) { return pi !== i; });
    return {
      totalPages: this.totalPages,
      selectedCount: selectedCount,
      rotatedCount: rotatedCount,
      reordered: reordered,
      outputPages: this.outputPageIndices().length
    };
  };

  /* Resolve the final output page list (0-based source indices, in order),
   * applying delete/extract selection first, then reorder. */
  OrganizeEngine.prototype.outputPageIndices = function () {
    var list = this.order.slice();
    if (this.mode === 'extract') {
      list = list.filter(function (pi) { return !!this.selected[pi]; }.bind(this));
    } else if (this.mode === 'delete') {
      list = list.filter(function (pi) { return !this.selected[pi]; }.bind(this));
    } else if (this.mode === 'organize') {
      list = list.filter(function (pi) { return !this.selected[pi]; }.bind(this));
    }
    return list;
  };

  OrganizeEngine.prototype.validate = function () {
    if (!this.pdfBytes) throw new Error('Choose a PDF file first.');
    if (this.mode === 'extract') {
      if (Object.keys(this.selected).length === 0) {
        throw new Error('Select at least one page to extract.');
      }
    }
    if (this.mode === 'delete' || this.mode === 'organize') {
      var remaining = this.outputPageIndices().length;
      if (remaining === 0) {
        throw new Error('That would delete every page. Keep at least one page in the output.');
      }
    }
    if (this.mode === 'rotate') {
      if (Object.keys(this.rotations).filter(function (k) { return this.rotations[k] > 0; }.bind(this)).length === 0) {
        throw new Error('Rotate at least one page (click "Rotate 90°" on a page) before applying.');
      }
    }
    if (this.mode === 'reorder') {
      if (!this.summary().reordered) {
        throw new Error('Reorder at least one page (drag a page or use ↑ / ↓) before applying.');
      }
    }
  };

  /* Build the output PDF with pdf-lib. Returns { bytes, pageCount }. */
  OrganizeEngine.prototype.buildOutput = async function () {
    this.validate();
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var src = await PDFLib.PDFDocument.load(this.pdfBytes.slice());
    var out = await PDFLib.PDFDocument.create();
    var indices = this.outputPageIndices();
    var copied = await out.copyPages(src, indices);
    copied.forEach(function (page, i) {
      var srcIndex = indices[i];
      var extra = this.rotations[srcIndex] || 0;
      if (extra > 0) {
        var base = page.getRotation().angle;
        page.setRotation(PDFLib.degrees((base + extra) % 360));
      }
      out.addPage(page);
    }.bind(this));
    var bytes = await out.save({ useObjectStreams: true });
    return { bytes: bytes, pageCount: indices.length };
  };

  window.DocuToolsOrganize = { OrganizeEngine: OrganizeEngine };
})();
