/**
 * KBS.admin.media – Bild-Upload (SPEC 6.3).
 * SVG bereinigt; GIF/WebP/AVIF unverändert; Transparenz → PNG, sonst JPG.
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
      .replace(/[æÆ]/g, 'ae')
      .replace(/[œŒ]/g, 'oe')
      .replace(/[øØ]/g, 'o')
      .replace(/[łŁ]/g, 'l')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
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

  function isSvg(file) {
    return (
      /image\/svg\+xml/i.test(file.type) || /\.svg$/i.test(file.name || '')
    );
  }

  function isGif(file) {
    return /image\/gif/i.test(file.type) || /\.gif$/i.test(file.name || '');
  }

  function isPassThroughRaster(file) {
    // SPEC 6.3: WebP/AVIF unverändert (Animation / Effizienz)
    return (
      /image\/(webp|avif)/i.test(file.type) ||
      /\.(webp|avif)$/i.test(file.name || '')
    );
  }

  function canvasHasAlpha(ctx, w, h) {
    try {
      var data = ctx.getImageData(0, 0, w, h).data;
      for (var i = 3; i < data.length; i += 4) {
        if (data[i] < 255) {
          return true;
        }
      }
    } catch (err) {
      return true;
    }
    return false;
  }

  /**
   * SVG bereinigen: script, on*-Attribute, javascript:-URLs entfernen.
   * Fehlerhaftes SVG wird abgelehnt (keine Parser-Fehlerseite speichern).
   */
  async function sanitizeSvgBlob(file) {
    var text = await new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        resolve(String(reader.result || ''));
      };
      reader.onerror = function () {
        reject(reader.error || new Error('SVG konnte nicht gelesen werden.'));
      };
      reader.readAsText(file);
    });
    var doc = new DOMParser().parseFromString(text, 'image/svg+xml');
    var parseErr = doc.querySelector('parsererror');
    if (parseErr) {
      throw new Error(
        'Die SVG-Datei ist fehlerhaft und wurde nicht übernommen.'
      );
    }
    var root = doc.documentElement;
    if (!root || String(root.nodeName || '').toLowerCase() !== 'svg') {
      throw new Error(
        'Die Datei ist kein gültiges SVG und wurde nicht übernommen.'
      );
    }
    var scripts = doc.querySelectorAll('script');
    for (var i = 0; i < scripts.length; i++) {
      scripts[i].parentNode.removeChild(scripts[i]);
    }
    var all = doc.querySelectorAll('*');
    for (var j = 0; j < all.length; j++) {
      var el = all[j];
      var attrs = Array.prototype.slice.call(el.attributes || []);
      attrs.forEach(function (attr) {
        var name = attr.name;
        var val = attr.value || '';
        if (/^on/i.test(name)) {
          el.removeAttribute(name);
        } else if (/javascript:/i.test(val)) {
          el.removeAttribute(name);
        }
      });
    }
    var out = new XMLSerializer().serializeToString(doc);
    return new Blob([out], { type: 'image/svg+xml' });
  }

  /**
   * Rasterbild laden, ggf. verkleinern.
   * Mit Transparenz → PNG, ohne → JPG.
   */
  function processRaster(file, maxWidth) {
    maxWidth = maxWidth || 1600;
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () {
        try {
          var w = img.naturalWidth || img.width;
          var h = img.naturalHeight || img.height;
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

          if (canvasHasAlpha(ctx, cw, ch)) {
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

          canvas.toBlob(
            function (blob) {
              URL.revokeObjectURL(url);
              if (!blob) {
                reject(new Error('JPG konnte nicht erzeugt werden.'));
                return;
              }
              resolve({ blob: blob, ext: 'jpg' });
            },
            'image/jpeg',
            0.88
          );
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

  async function upload(file, field) {
    if (!file) {
      throw new Error('Keine Datei gewählt.');
    }
    if (
      !/^image\//i.test(file.type) &&
      !/\.(png|jpe?g|gif|webp|avif|svg)$/i.test(file.name || '')
    ) {
      throw new Error('Bitte eine Bilddatei wählen.');
    }
    await KBS.fs.ensureDir('content/media');
    var base = sanitizeBaseName(file.name);
    var processed;

    if (isSvg(file)) {
      processed = { blob: await sanitizeSvgBlob(file), ext: 'svg' };
    } else if (isGif(file) || isPassThroughRaster(file)) {
      var ext = 'gif';
      if (/\.webp$/i.test(file.name) || /image\/webp/i.test(file.type)) {
        ext = 'webp';
      } else if (/\.avif$/i.test(file.name) || /image\/avif/i.test(file.type)) {
        ext = 'avif';
      } else if (isGif(file)) {
        ext = 'gif';
      }
      processed = { blob: file, ext: ext };
    } else {
      var maxWidth = (field && field.maxWidth) || 1600;
      processed = await processRaster(file, maxWidth);
    }

    var projectPath = await uniqueMediaPath(base, processed.ext);
    await KBS.fs.writeBlob(projectPath, processed.blob);

    var src = projectPath.replace(/^content\//, '');
    if (urlCache[src]) {
      URL.revokeObjectURL(urlCache[src]);
    }
    urlCache[src] = URL.createObjectURL(processed.blob);
    return { src: src };
  }

  async function resolveUrl(src) {
    if (!src) {
      return null;
    }
    if (urlCache[src]) {
      return urlCache[src];
    }
    var projectPath = src.indexOf('content/') === 0 ? src : 'content/' + src;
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

  function clearCache() {
    Object.keys(urlCache).forEach(function (k) {
      try {
        URL.revokeObjectURL(urlCache[k]);
      } catch (err) {
        /* ignore */
      }
      delete urlCache[k];
    });
  }

  KBS.admin.media = {
    upload: upload,
    resolveUrl: resolveUrl,
    sanitizeBaseName: sanitizeBaseName,
    _urlCache: urlCache,
    _clearCache: clearCache
  };
})(window.KBS);
