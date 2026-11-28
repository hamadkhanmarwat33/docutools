/* DocuTools — lazy library loader.
 * CORRECTED versions (researcher-verified live 28 Nov 2026; see
 * hidden_files/libraries-research.md). Libraries are loaded per tool page
 * only, never on the homepage. Primary CDN: jsDelivr. Fallbacks: unpkg,
 * then cdnjs where available. All URLs below returned HTTP 200 when
 * verified on 28 Nov 2026.
 *
 * Pinned versions:
 *  @cantoo/pdf-lib 2.11.1  dist/pdf-lib.min.js  (global PDFLib; maintained
 *                          MIT fork of pdf-lib — pdf-lib 1.17.1 is
 *                          abandoned since 2021 and is only a fallback)
 *  pdfjs-dist      6.5.438 build/pdf.min.mjs + pdf.worker.min.mjs (ESM-only;
 *                          loaded via dynamic import(); workerSrc set to
 *                          the matching worker URL of the same CDN/version)
 *  pdfjs-dist      3.11.174 build/pdf.min.js (last-resort legacy UMD)
 *  docx            9.16.1  dist/index.iife.js   (global docx)
 *  exceljs         4.4.0   dist/exceljs.min.js  (global ExcelJS; replaces
 *                          SheetJS xlsx 0.18.5, which has 2 HIGH CVEs)
 *  jszip           3.10.2  dist/jszip.min.js    (global JSZip)
 *  mammoth         1.13.0  mammoth.browser.min.js (global mammoth)
 *
 * CSP note: tool pages use external .js files only — no inline scripts —
 * so they work with a script-src that has NO 'unsafe-inline'.
 */
(function () {
  'use strict';

  var VERSIONS = {
    pdfLib: '2.11.1',        // @cantoo/pdf-lib (maintained fork)
    pdfLibFallback: '1.17.1', // original pdf-lib (abandoned, fallback only)
    pdfJs: '6.5.438',
    pdfJsLegacy: '3.11.174',
    docx: '9.16.1',
    docxFallback: '8.5.0',
    exceljs: '4.4.0',
    jszip: '3.10.2',
    mammoth: '1.13.0'
  };

  var URLS = {
    pdfLib: {
      sources: [
        'https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js',
        'https://unpkg.com/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js',
        'https://cdn.jsdelivr.net/npm/pdf-lib@1.17.1/dist/pdf-lib.min.js',
        'https://unpkg.com/pdf-lib@1.17.1/dist/pdf-lib.min.js'
      ],
      global: 'PDFLib'
    },
    pdfJs: {
      // ESM sources, tried in order; each pairs with its matching worker.
      esm: [
        { lib: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs',
          worker: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs' },
        { lib: 'https://unpkg.com/pdfjs-dist@6.5.438/build/pdf.min.mjs',
          worker: 'https://unpkg.com/pdfjs-dist@6.5.438/build/pdf.worker.min.mjs' },
        { lib: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/6.5.438/pdf.min.mjs',
          worker: 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/6.5.438/pdf.worker.min.mjs' }
      ],
      legacyPrimary: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.min.js',
      legacyFallback: 'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.min.js',
      legacyWorkerPrimary: 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
      legacyWorkerFallback: 'https://unpkg.com/pdfjs-dist@3.11.174/build/pdf.worker.min.js'
    },
    docx: {
      sources: [
        'https://cdn.jsdelivr.net/npm/docx@9.16.1/dist/index.iife.js',
        'https://unpkg.com/docx@9.16.1/dist/index.iife.js',
        'https://cdn.jsdelivr.net/npm/docx@8.5.0/build/index.umd.js'
      ],
      global: 'docx'
    },
    exceljs: {
      sources: [
        'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js',
        'https://unpkg.com/exceljs@4.4.0/dist/exceljs.min.js',
        'https://cdnjs.cloudflare.com/ajax/libs/exceljs/4.4.0/exceljs.min.js'
      ],
      global: 'ExcelJS'
    },
    jszip: {
      sources: [
        'https://cdn.jsdelivr.net/npm/jszip@3.10.2/dist/jszip.min.js',
        'https://unpkg.com/jszip@3.10.2/dist/jszip.min.js'
      ],
      global: 'JSZip'
    },
    mammoth: {
      sources: [
        'https://cdn.jsdelivr.net/npm/mammoth@1.13.0/mammoth.browser.min.js',
        'https://unpkg.com/mammoth@1.13.0/mammoth.browser.min.js'
      ],
      global: 'mammoth'
    }
  };

  var cache = {};

  function loadScript(src) {
    return new Promise(function (resolve, reject) {
      var s = document.createElement('script');
      s.src = src;
      s.async = true;
      s.onload = function () { resolve(src); };
      s.onerror = function () { reject(new Error('Failed to load script: ' + src)); };
      document.head.appendChild(s);
    });
  }

  /* Try each source URL in order until one loads AND (when a global name
   * is given) the expected global exists. */
  function loadScriptWithFallbacks(sources, globalName) {
    function hasGlobal() {
      return globalName && typeof window[globalName] !== 'undefined';
    }
    if (hasGlobal()) return Promise.resolve();
    var chain = Promise.reject(new Error('No CDN source loaded yet.'));
    sources.forEach(function (src) {
      chain = chain.catch(function () {
        return loadScript(src).then(function () {
          if (globalName && !hasGlobal()) {
            throw new Error('Loaded but global ' + globalName + ' missing: ' + src);
          }
        });
      });
    });
    return chain;
  }

  function loadPdfLib() {
    if (!cache.pdfLib) {
      cache.pdfLib = loadScriptWithFallbacks(URLS.pdfLib.sources, URLS.pdfLib.global);
    }
    return cache.pdfLib;
  }

  /* pdf.js (6.5.438, ESM-only): dynamic import() of build/pdf.min.mjs,
   * workerSrc set to the matching pdf.worker.min.mjs of the same CDN.
   * Falls back through jsDelivr -> unpkg -> cdnjs (library name 'pdf.js'),
   * then to the last UMD build (3.11.174) as a final resort. */
  function loadPdfJs() {
    if (cache.pdfJs) return cache.pdfJs;
    cache.pdfJs = (async function () {
      if (typeof window.pdfjsLib !== 'undefined') return window.pdfjsLib;
      for (var i = 0; i < URLS.pdfJs.esm.length; i++) {
        try {
          var mod = await import(URLS.pdfJs.esm[i].lib);
          var lib = mod.default || mod;
          window.pdfjsLib = lib;
          if (lib.GlobalWorkerOptions) {
            lib.GlobalWorkerOptions.workerSrc = URLS.pdfJs.esm[i].worker;
          }
          return lib;
        } catch (e) { /* try next CDN */ }
      }
      // Legacy UMD fallback (3.11.174) via classic <script>.
      var workerSrc;
      try {
        await loadScript(URLS.pdfJs.legacyPrimary);
        workerSrc = URLS.pdfJs.legacyWorkerPrimary;
      } catch (e3) {
        await loadScript(URLS.pdfJs.legacyFallback);
        workerSrc = URLS.pdfJs.legacyWorkerFallback;
      }
      if (typeof window.pdfjsLib === 'undefined') {
        throw new Error('pdf.js failed to load from all CDNs.');
      }
      if (window.pdfjsLib.GlobalWorkerOptions) {
        window.pdfjsLib.GlobalWorkerOptions.workerSrc = workerSrc;
      }
      return window.pdfjsLib;
    })();
    return cache.pdfJs;
  }

  function loadDocx() {
    if (!cache.docx) {
      cache.docx = loadScriptWithFallbacks(URLS.docx.sources, URLS.docx.global);
    }
    return cache.docx;
  }

  /* ExcelJS 4.4.0 (MIT) — the XLSX library. Replaces SheetJS xlsx 0.18.5
   * (2 HIGH CVEs, unmaintained since 2022). loadXlsx is kept as an alias
   * so older page code keeps working. */
  function loadExcelJs() {
    if (!cache.exceljs) {
      cache.exceljs = loadScriptWithFallbacks(URLS.exceljs.sources, URLS.exceljs.global);
    }
    return cache.exceljs;
  }

  function loadJsZip() {
    if (!cache.jszip) {
      cache.jszip = loadScriptWithFallbacks(URLS.jszip.sources, URLS.jszip.global);
    }
    return cache.jszip;
  }

  function loadMammoth() {
    if (!cache.mammoth) {
      cache.mammoth = loadScriptWithFallbacks(URLS.mammoth.sources, URLS.mammoth.global);
    }
    return cache.mammoth;
  }

  /* Convenience: load several libs, showing a "Loading processing engine…"
   * state on the process button while they fetch. `names` is an array of
   * 'pdfLib' | 'pdfJs' | 'docx' | 'exceljs' | 'xlsx' | 'jszip' | 'mammoth'. */
  var LOADERS = {
    pdfLib: loadPdfLib, pdfJs: loadPdfJs, docx: loadDocx,
    exceljs: loadExcelJs, xlsx: loadExcelJs, jszip: loadJsZip, mammoth: loadMammoth
  };

  function ensureLibs(names, processBtn) {
    var originalText = processBtn ? processBtn.textContent : '';
    if (processBtn) {
      processBtn.disabled = true;
      processBtn.textContent = 'Loading processing engine…';
    }
    var jobs = (names || []).map(function (n) {
      var fn = LOADERS[n];
      if (!fn) return Promise.reject(new Error('Unknown library: ' + n));
      return fn();
    });
    return Promise.all(jobs).then(function () {
      if (processBtn) {
        processBtn.disabled = false;
        processBtn.textContent = originalText;
      }
    }).catch(function (err) {
      if (processBtn) {
        processBtn.disabled = false;
        processBtn.textContent = originalText;
      }
      throw err;
    });
  }

  window.DocuToolsLibs = {
    VERSIONS: VERSIONS,
    URLS: URLS,
    loadScript: loadScript,
    loadPdfLib: loadPdfLib,
    loadPdfJs: loadPdfJs,
    loadDocx: loadDocx,
    loadExcelJs: loadExcelJs,
    loadXlsx: loadExcelJs, // alias (was SheetJS; now ExcelJS)
    loadJsZip: loadJsZip,
    loadMammoth: loadMammoth,
    ensureLibs: ensureLibs
  };
})();
