/**
 * Compressione foto lato client (smartphone iPhone e Android).
 * - Originale: JPEG, lato lungo massimo 2000 px, qualità 0.82
 * - Miniatura: JPEG, lato lungo massimo 400 px, qualità 0.72
 * - Rispetta l'orientamento EXIF della fotocamera.
 */
(function () {
  'use strict';

  const ORIGINAL_MAX_SIDE = 2000;
  const ORIGINAL_QUALITY = 0.82;
  const THUMB_MAX_SIDE = 400;
  const THUMB_QUALITY = 0.72;

  async function loadDrawableImage(file) {
    // Preferisce createImageBitmap con imageOrientation: 'from-image' per gestire EXIF in modo affidabile
    if (typeof window.createImageBitmap === 'function') {
      try {
        const bitmap = await window.createImageBitmap(file, {
          imageOrientation: 'from-image',
        });
        return {
          source: bitmap,
          width: bitmap.width,
          height: bitmap.height,
          cleanup: function () {
            if (typeof bitmap.close === 'function') {
              bitmap.close();
            }
          },
        };
      } catch (e) {
        // Fallback sotto (es. browser più vecchi o formato particolare)
      }
    }

    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise(function (resolve, reject) {
        const el = new Image();
        el.onload = function () { resolve(el); };
        el.onerror = function () {
          reject(new Error('Impossibile leggere questa immagine.'));
        };
        el.src = objectUrl;
      });

      return {
        source: img,
        width: img.naturalWidth || img.width,
        height: img.naturalHeight || img.height,
        cleanup: function () {
          URL.revokeObjectURL(objectUrl);
        },
      };
    } catch (err) {
      URL.revokeObjectURL(objectUrl);
      throw err;
    }
  }

  function renderResizedJpeg(source, srcWidth, srcHeight, maxSide, quality) {
    const longest = Math.max(srcWidth, srcHeight);
    const scale = longest > maxSide ? maxSide / longest : 1;
    const width = Math.max(1, Math.round(srcWidth * scale));
    const height = Math.max(1, Math.round(srcHeight * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d', { alpha: false });
    // Sfondo crema chiaro nel caso di immagini con trasparenza (es. PNG)
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(source, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', quality);
    const commaIdx = dataUrl.indexOf(',');
    const base64 = commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : dataUrl;

    // Libera memoria canvas (importante su iPhone)
    canvas.width = 0;
    canvas.height = 0;

    return {
      base64: base64,
      width: width,
      height: height,
    };
  }

  async function compressPhoto(file) {
    if (!file) {
      throw new Error('Nessun file selezionato.');
    }

    if (file.type && !file.type.startsWith('image/')) {
      throw new Error('Seleziona un file immagine valido.');
    }

    const loaded = await loadDrawableImage(file);
    try {
      const orig = renderResizedJpeg(
        loaded.source,
        loaded.width,
        loaded.height,
        ORIGINAL_MAX_SIDE,
        ORIGINAL_QUALITY
      );
      const thumb = renderResizedJpeg(
        loaded.source,
        loaded.width,
        loaded.height,
        THUMB_MAX_SIDE,
        THUMB_QUALITY
      );

      return {
        originalBase64: orig.base64,
        thumbBase64: thumb.base64,
        width: orig.width,
        height: orig.height,
      };
    } finally {
      loaded.cleanup();
    }
  }

  window.TITTI60_PHOTO = {
    compressPhoto: compressPhoto,
  };
})();
