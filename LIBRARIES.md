# DocuTools — Libraries

> All versions verified live on 28 Nov 2026 (npm registry + jsDelivr/cdnjs/unpkg HTTP checks).
> Full research, SRI hashes, snippets and the OCR verdict:
> `hidden_files/libraries-research.md` in the goal workspace.
> Homepage loads **zero** libraries — every library below is lazy-loaded
> on its tool page only, on first use.

## Pinned versions (use exactly these)

| Library | Version | Licence | Primary CDN (jsDelivr) | Global | Size |
|---|---|---|---|---|---|
| **@cantoo/pdf-lib** (maintained pdf-lib fork) | 2.11.1 | MIT | `https://cdn.jsdelivr.net/npm/@cantoo/pdf-lib@2.11.1/dist/pdf-lib.min.js` | `PDFLib` | ~602 KB |
| **pdfjs-dist** (PDF.js) | 6.5.438 | Apache-2.0 | `https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438/build/pdf.min.mjs` (+ `build/pdf.worker.min.mjs`) | ESM import | ~463 KB + 1.21 MB worker |
| **docx** | 9.16.1 | MIT | `https://cdn.jsdelivr.net/npm/docx@9.16.1/dist/index.iife.js` | `docx` | ~1.01 MB |
| **ExcelJS** (XLSX read/write) | 4.4.0 | MIT | `https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js` | `ExcelJS` | ~926 KB |
| **JSZip** | 3.10.2 | MIT (dual MIT/GPL) | `https://cdn.jsdelivr.net/npm/jszip@3.10.2/dist/jszip.min.js` | `JSZip` | ~95 KB |
| **mammoth** (.docx → text/HTML) | 1.13.0 | BSD-2-Clause | `https://cdn.jsdelivr.net/npm/mammoth@1.13.0/mammoth.browser.min.js` | `mammoth` | ~396 KB |
| **tesseract.js** (OCR) | 7.0.0 | Apache-2.0 | `https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js` | `Tesseract` | ~61 KB + ~7 MB core+English data |

## Decisions

- **pdf-lib:** original `1.17.1` is abandoned (no release since Nov 2021). Use the
  maintained MIT fork `@cantoo/pdf-lib@2.11.1` — same API, same global.
  It can merge, split, rotate, watermark, add page numbers, copy pages and set
  metadata. It **cannot** downsample/recompress embedded images, linearize, open
  password-protected PDFs, or extract/render text — the Compress tool must say so.
- **PDF.js v6 is ESM-only:** `build/pdf.min.js` 404s. Load `build/pdf.min.mjs` via
  dynamic `import()` and set `GlobalWorkerOptions.workerSrc` to the matching
  `build/pdf.worker.min.mjs`. cdnjs fallback: `cdnjs.cloudflare.com/ajax/libs/pdf.js/6.5.438/pdf.min.mjs`.
- **XLSX — do NOT use npm SheetJS `xlsx@0.18.5`** (2022, two HIGH CVEs:
  GHSA-4r6h-8v6p-xvw6, GHSA-5pgg-2g8v-p4x9). SheetJS CE `0.20.3` (Apache-2.0,
  free for commercial use) exists only on `cdn.sheetjs.com` with no CDN fallback.
  **Primary: ExcelJS 4.4.0 (MIT)** — reads/writes styled XLSX, full 3-CDN fallback.
- **PPTX text extraction needs no library:** `.pptx` is a ZIP — JSZip + the
  browser's `DOMParser` reading `<a:t>` runs in `ppt/slides/slideN.xml`.
- **JPG/PNG → PDF needs no extra library:** pdf-lib `embedJpg`/`embedPng` is enough
  (other formats go through `<canvas>` first).
- **OCR: REJECTED for v1.** tesseract.js 7.0.0 works but costs ~7 MB first-use
  download, runs ~2–8 s/page, scores 52–87% accuracy depending on source, and
  needs PDF.js rendering first. Defer to a Phase-2 opt-in beta (English-only,
  max 10 pages, size warning, confidence shown).

## Fallback order & loader

`jsDelivr → cdnjs → unpkg` (see `hidden_files/libraries-research.md` §11 for the
full `loadScript`/`loadWithFallback`/`loadModule` pattern and SHA-384 SRI hashes).
Exceptions: `@cantoo/pdf-lib` has no cdnjs build (fallback: unpkg, then original
pdf-lib 1.17.1); `docx` has no cdnjs build (fallback: unpkg); SheetJS CE has no
fallback at all (another reason ExcelJS is primary).

## CSP (`_headers`)

```http
Content-Security-Policy:
  default-src 'self';
  script-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://cdn.sheetjs.com 'wasm-unsafe-eval';
  worker-src 'self' blob: https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com;
  connect-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com https://unpkg.com https://cdn.sheetjs.com;
  img-src 'self' data: blob:;
  style-src 'self' 'unsafe-inline';
  font-src 'self';
  object-src 'none';
  base-uri 'self';
  frame-ancestors 'none';
```

`'wasm-unsafe-eval'` is required for WebAssembly (tesseract core, PDF.js WASM
decoders). `worker-src blob:` is required for tesseract's default blob worker.
No `'unsafe-inline'` in `script-src` — all site JS lives in external files.

## Known 404s (do not use)

- `pdfjs-dist@6.5.438/build/pdf.min.js` — v6 is ESM-only, use `.mjs`.
- `docx@9.16.1/build/index.umd.js` — v9 browser build is `dist/index.iife.js`.
- `xlsx@0.20.x` on jsDelivr/npm — SheetJS CE 0.20.3 is only on `cdn.sheetjs.com`.
