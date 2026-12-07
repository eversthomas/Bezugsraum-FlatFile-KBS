/**
 * KBS.admin.media – Bild-Upload (Canvas, Dateiname, content/media/).
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  /** @type {Object.<string, string>} */
  var urlCache = Object.create(null);

  function sanitizeBaseName(name) {
    var base = String(name || 'bild');
    var dot = base.lastIndexOf('.');
    if (dot > 0) {
      base = base.slice(0, dot);
    }
    base = base
      .toLowerCase()
      .replace(/[äÄ]/g, 'ae')
      .replace(/[öÖ]/g, 'oe')
      .replace(/[üÜ]/g, 'ue')
      .replace(/ß/g, 'ss')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return base || 'bild';
  }

  async function uniqueMediaPath(base, ext) {
    var candidate = 'content/media/' + base + '.' + ext;
    var n = 2;
    while (await KBS.fs.exists(candidate)) {
      candidate = 'content/media/' + base + '-' + n + '.' + ext;
      n += 1;
    }
    return candidate;
  }

  /** true, wenn mindestens ein Pixel nicht deckend ist. */
  function canvasHasAlpha(ctx, w, h) {
    try {
      var data = ctx.getImageData(0, 0, w, h).data;
      for (var i = 3; i < data.length; i += 4) {
        if (data[i] < 255) {
          return true;
        }
      }
    } catch (err) {
      return true; // im Zweifel verlustfrei/transparenzsicher
    }
    return false;
  }

  /**
   * Bild laden, ggf. verkleinern, Blob erzeugen.
   * PNG mit Transparenz bleibt PNG; sonst JPG.
   */
  function processImage(file, maxWidth) {
    maxWidth = maxWidth || 1600;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
          if ((!w || !h) && /svg/i.test(file.type + (file.name || ''))) {
            w = 800; // SVG ohne intrinsische Maße
            h = 800;
          }
          if (!w || !h) {
            URL.revokeObjectURL(url);
            reject(new Error('Bildmaße konnten nicht gelesen werden.'));
            return;
          }
          var scale = w > maxWidth ? maxWidth / w : 1;
          var cw = Math.max(1, Math.round(w * scale));
          var ch = Math.max(1, Math.round(h * scale));
          var canvas = document.createElement('canvas');
          canvas.width = cw;
          canvas.height = ch;
          var ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, cw, ch);

          var isPng = /image\/png/i.test(file.type) || /\.png$/i.test(file.name || '');
          var mayHaveAlpha = isPng ||
            /image\/(webp|gif|svg\+xml)/i.test(file.type) ||
            /\.(webp|gif|svg)$/i.test(file.name || '');
          // Transparenz erhalten: PNG sowie WebP/GIF/SVG mit Alphakanal → PNG
          if (isPng || (mayHaveAlpha && canvasHasAlpha(ctx, cw, ch))) {
            canvas.toBlob(function (blob) {
              URL.revokeObjectURL(url);
              if (!blob) {
                reject(new Error('PNG konnte nicht erzeugt werden.'));
                return;
              }
              resolve({ blob: blob, ext: 'png' });
            }, 'image/png');
            return;
          }

          canvas.toBlob(function (blob) {
            URL.revokeObjectURL(url);
            if (!blob) {
              reject(new Error('JPG konnte nicht erzeugt werden.'));
              return;
            }
            resolve({ blob: blob, ext: 'jpg' });
          }, 'image/jpeg', 0.88);
        } catch (err) {
          URL.revokeObjectURL(url);
          reject(err);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        reject(new Error('Bild konnte nicht geladen werden.'));
      };
      img.src = url;
    });
  }

  /**
   * @param {File} file
   * @param {object} field Schema-Feld (maxWidth)
   * @returns {Promise<{ src: string }>} stamm-relativ media/…
   */
  async function upload(file, field) {
    if (!file) {
      throw new Error('Keine Datei gewählt.');
    }
    if (!/^image\//i.test(file.type) && !/\.(png|jpe?g|gif|webp|svg)$/i.test(file.name || '')) {
      throw new Error('Bitte eine Bilddatei wählen.');
    }
    await KBS.fs.ensureDir('content/media');
    var maxWidth = (field && field.maxWidth) || 1600;
    var processed = await processImage(file, maxWidth);
    var base = sanitizeBaseName(file.name);
    var projectPath = await uniqueMediaPath(base, processed.ext);
    await KBS.fs.writeBlob(projectPath, processed.blob);

    // content-Pfad in Inhaltswerten: media/… (ohne content/)
    var src = projectPath.replace(/^content\//, '');
    // Cache für Formularvorschau
    if (urlCache[src]) {
      URL.revokeObjectURL(urlCache[src]);
    }
    urlCache[src] = URL.createObjectURL(processed.blob);
    return { src: src };
  }

  /**
   * Blob-URL für media/… oder content/media/… (Formularvorschaubild).
   * @param {string} src
   * @returns {Promise<string|null>}
   */
  async function resolveUrl(src) {
    if (!src) {
      return null;
    }
    if (urlCache[src]) {
      return urlCache[src];
    }
    var projectPath = src.indexOf('content/') === 0 ? src : 'content/' + src;
    // media/x → content/media/x
    if (src.indexOf('media/') === 0) {
      projectPath = 'content/' + src;
    }
    try {
      if (!(await KBS.fs.exists(projectPath))) {
        return null;
      }
      var blob = await KBS.fs.readBlob(projectPath);
      var url = URL.createObjectURL(blob);
      urlCache[src] = url;
      return url;
    } catch (err) {
      console.warn('media.resolveUrl', err);
      return null;
    }
  }

  KBS.admin.media = {
    upload: upload,
    resolveUrl: resolveUrl,
    sanitizeBaseName: sanitizeBaseName,
    _urlCache: urlCache
  };
})(window.KBS);
