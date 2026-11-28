/* DocuTools — PDF compression engine (tool-compress.js).
 * CORRECTED per researcher verification (28 Nov 2026): pdf-lib (and its
 * maintained fork @cantoo/pdf-lib) CANNOT downsample or recompress embedded
 * images — there is no API to re-encode an image XObject. Any earlier
 * image-downsampling code has been REMOVED; do not re-add it.
 *
 * What this engine honestly does:
 *  1. Optionally strips document metadata (title/author/subject/keywords/
 *     creator/producer).
 *  2. Re-serialises the file with @cantoo/pdf-lib (useObjectStreams), which
 *     compacts the PDF's own structure.
 *  3. On the Maximum / Web / Image-size presets it also tries a plain
 *     re-save without object streams and keeps whichever output is smaller.
 *
 * Realistic expectations (researcher-verified): text-heavy PDFs typically
 * shrink ~10–30%; scanned / image-heavy PDFs typically shrink ~0–8%,
 * because the embedded images are preserved byte-for-byte. Re-saving can
 * also make a file LARGER — tiny, already-compact PDFs can grow (e.g. an
 * 883 B PDF re-saved at 1,174 B, +33%), because object-stream overhead
 * exceeds the saving. The engine therefore reports the REAL signed size
 * change (changePct, negative = smaller, positive = larger) and a `grew`
 * flag; calling pages must display it honestly and offer the original
 * file for download when the output grew. The calling page ALWAYS shows
 * the real original bytes, output bytes and signed % change, and when the
 * reduction is under 1% (and the file did not grow) it says plainly:
 * "This file could not be compressed further — …". No result is ever
 * labelled "lossless" or given a fake saving.
 *
 * Presets (each page states exactly what its preset does):
 *  balanced   — re-save with object streams, metadata kept.
 *  strong     — re-save with object streams + strip metadata.
 *  maximum    — re-save + strip metadata + keep the smaller of the
 *               object-stream / plain serialisations.
 *  web        — same as maximum; note: pdf-lib does NOT linearize, so
 *               "fast web view" (linearization) is NOT provided.
 *  imageSize  — same as maximum; note: embedded images are preserved
 *               unchanged, so an image-heavy file may barely shrink.
 */
(function () {
  'use strict';

  var PRESETS = {
    balanced: {
      label: 'Balanced', stripMetadata: false, tryBoth: false,
      description: 'Re-saves the PDF with compressed object streams. Document metadata is kept.'
    },
    strong: {
      label: 'Strong', stripMetadata: true, tryBoth: false,
      description: 'Re-saves the PDF with compressed object streams and removes document metadata (title, author, creator, producer).'
    },
    maximum: {
      label: 'Maximum', stripMetadata: true, tryBoth: true,
      description: 'Re-saves the PDF, removes document metadata, and keeps the smaller of two serialisations (with and without object streams).'
    },
    web: {
      label: 'Web', stripMetadata: true, tryBoth: true,
      description: 'Re-saves the PDF for the web (compressed object streams, metadata removed). Note: this does not linearize the file — "fast web view" is not provided by this tool.'
    },
    imageSize: {
      label: 'Image size', stripMetadata: true, tryBoth: true,
      description: 'Re-saves the PDF with metadata removed. Embedded images are preserved unchanged — this tool cannot recompress images — so an image-heavy file may shrink very little.'
    }
  };

  function stripMetadata(doc) {
    try { doc.setTitle(''); } catch (e) {}
    try { doc.setAuthor(''); } catch (e) {}
    try { doc.setSubject(''); } catch (e) {}
    try { doc.setKeywords([]); } catch (e) {}
    try { doc.setProducer(''); } catch (e) {}
    try { doc.setCreator(''); } catch (e) {}
  }

  /* Core: compress a PDF's bytes with a preset. Returns a report object. */
  async function compressPdf(bytes, presetKey, progressCb) {
    var preset = PRESETS[presetKey] || PRESETS.balanced;
    await DocuToolsLibs.loadPdfLib();
    var PDFLib = window.PDFLib;
    var doc = await PDFLib.PDFDocument.load(bytes.slice());
    var pageCount = doc.getPageCount();
    var originalBytes = bytes.length;

    if (preset.stripMetadata) stripMetadata(doc);
    if (progressCb) progressCb(40);

    var outBytes = await doc.save({ useObjectStreams: true });
    var usedObjectStreams = true;
    if (preset.tryBoth) {
      // A plain re-save is occasionally smaller (tiny files, odd structures).
      // Keep whichever serialisation is actually smaller — measured, not assumed.
      var plainBytes = await doc.save({ useObjectStreams: false });
      if (plainBytes.length < outBytes.length) {
        outBytes = plainBytes;
        usedObjectStreams = false;
      }
    }
    if (progressCb) progressCb(100);

    var outputBytes = outBytes.length;
    var reductionPct = originalBytes > 0
      ? ((originalBytes - outputBytes) / originalBytes) * 100
      : 0;
    // Signed size change: negative = smaller (good), positive = LARGER.
    // reductionPct alone hides growth — a +33% file previously displayed
    // as "less than 1%" reduction. Callers must use changePct / grew.
    var changePct = originalBytes > 0
      ? ((outputBytes - originalBytes) / originalBytes) * 100
      : 0;
    var grew = outputBytes > originalBytes;

    var notes = [];
    notes.push('Embedded images were preserved unchanged — this tool cannot recompress images, so image-heavy PDFs shrink very little.');
    if (!usedObjectStreams) {
      notes.push('The plain re-save was smaller than the object-stream version, so it was used.');
    }
    if (grew) {
      notes.push('The re-saved file is ' + (outputBytes - originalBytes) + ' bytes (' + changePct.toFixed(1) + '%) LARGER than the original — re-saving a tiny, already-compact PDF can add overhead. Keep the original file; it is the smaller one.');
    } else if (reductionPct < 1) {
      notes.push('This file could not be compressed further — the output is essentially the same size as the original. Text-heavy PDFs usually shrink 10–30%; scanned or image-heavy PDFs usually shrink only 0–8% because their images are stored unchanged.');
    } else if (reductionPct < 10) {
      notes.push('A small saving is normal for this file — most of its size is likely embedded images, which this tool preserves unchanged.');
    }

    return {
      bytes: outBytes,
      pageCount: pageCount,
      preset: preset,
      originalBytes: originalBytes,
      outputBytes: outputBytes,
      reductionPct: reductionPct,
      changePct: changePct,
      grew: grew,
      imagesProcessed: 0, // kept for API compatibility; images are never recompressed
      imagesSkipped: 0,
      imagesKept: 0,
      usedObjectStreams: usedObjectStreams,
      notes: notes
    };
  }

  window.DocuToolsCompress = { PRESETS: PRESETS, compressPdf: compressPdf };
})();
