/**
 * KBS.admin.preview – Vorschau über srcdoc + data:-URLs (SPEC 8a).
 * Keine Blob-URLs: sandboxed iframe ohne allow-same-origin darf sie nicht laden.
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  /**
   * Cache: projectPath → { dataUrl, size, lastModified, bytes }
   * LRU, Richtwert 50 MB (SPEC 8a / S15).
   */
  var dataCache = Object.create(null);
  var dataCacheOrder = [];
  var dataCacheBytes = 0;
  var DATA_CACHE_MAX_BYTES = 50 * 1024 * 1024;

  function mimeFromPath(path, fallback) {
    var lower = String(path || '').toLowerCase();
    if (/\.png$/i.test(lower)) {
      return 'image/png';
    }
    if (/\.jpe?g$/i.test(lower)) {
      return 'image/jpeg';
    }
    if (/\.gif$/i.test(lower)) {
      return 'image/gif';
    }
    if (/\.webp$/i.test(lower)) {
      return 'image/webp';
    }
    if (/\.svg$/i.test(lower)) {
      return 'image/svg+xml';
    }
    if (/\.woff2$/i.test(lower)) {
      return 'font/woff2';
    }
    if (/\.woff$/i.test(lower)) {
      return 'font/woff';
    }
    if (/\.ttf$/i.test(lower)) {
      return 'font/ttf';
    }
    if (/\.otf$/i.test(lower)) {
      return 'font/otf';
    }
    if (/\.css$/i.test(lower)) {
      return 'text/css';
    }
    if (/\.js$/i.test(lower)) {
      return 'text/javascript';
    }
    return fallback || 'application/octet-stream';
  }

  function blobToDataUrl(blob, mime) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var result = String(reader.result || '');
        // FileReader setzt ggf. falschen/leeren Typ – MIME normalisieren
        if (mime && result.indexOf('data:') === 0) {
          var comma = result.indexOf(',');
          if (comma > 0) {
            var meta = result.slice(0, comma);
            if (meta.indexOf(';base64') !== -1) {
              resolve('data:' + mime + ';base64' + result.slice(comma));
              return;
            }
          }
        }
        resolve(result);
      };
      reader.onerror = function () {
        reject(reader.error || new Error('FileReader fehlgeschlagen'));
      };
      var typed = blob;
      if (mime && blob && typeof Blob !== 'undefined' && !(blob.type)) {
        typed = new Blob([blob], { type: mime });
      } else if (mime && blob && blob.type && blob.type !== mime) {
        typed = new Blob([blob], { type: mime });
      }
      reader.readAsDataURL(typed);
    });
  }

  /**
   * data:-URL für Projektdatei, mit Cache nach size + lastModified.
   * @returns {Promise<string|null>}
   */
  function touchDataCache(path) {
    var idx = dataCacheOrder.indexOf(path);
    if (idx !== -1) {
      dataCacheOrder.splice(idx, 1);
    }
    dataCacheOrder.push(path);
  }

  function rememberDataCache(path, entry) {
    var prev = dataCache[path];
    if (prev && prev.bytes) {
      dataCacheBytes -= prev.bytes;
    }
    dataCache[path] = entry;
    touchDataCache(path);
    dataCacheBytes += entry.bytes || 0;
    while (dataCacheBytes > DATA_CACHE_MAX_BYTES && dataCacheOrder.length > 1) {
      var old = dataCacheOrder.shift();
      if (old === path) {
        dataCacheOrder.push(old);
        break;
      }
      if (dataCache[old]) {
        dataCacheBytes -= dataCache[old].bytes || 0;
        delete dataCache[old];
      }
    }
  }

  async function dataUrlForProjectPath(projectPath) {
    if (!projectPath) {
      return null;
    }
    if (!(await KBS.fs.exists(projectPath))) {
      if (dataCache[projectPath]) {
        dataCacheBytes -= dataCache[projectPath].bytes || 0;
        delete dataCache[projectPath];
      }
      return null;
    }
    var meta = await KBS.fs.stat(projectPath);
    var cached = dataCache[projectPath];
    if (
      cached &&
      cached.size === meta.size &&
      cached.lastModified === meta.lastModified &&
      cached.dataUrl
    ) {
      touchDataCache(projectPath);
      return cached.dataUrl;
    }
    var blob = await KBS.fs.readBlob(projectPath);
    var mime = mimeFromPath(projectPath, meta.type || blob.type || '');
    var dataUrl = await blobToDataUrl(blob, mime);
    rememberDataCache(projectPath, {
      dataUrl: dataUrl,
      size: meta.size,
      lastModified: meta.lastModified,
      bytes: dataUrl ? dataUrl.length : 0
    });
    return dataUrl;
  }

  /** SPEC 8a: max. 1200 px Breite (nicht längste Kante). */
  var PREVIEW_MAX_WIDTH = 1200;
  var PREVIEW_CACHE_MAX = 60;
  var previewImgCache = Object.create(null);
  var previewImgOrder = [];

  function touchPreviewImage(path) {
    var idx = previewImgOrder.indexOf(path);
    if (idx !== -1) {
      previewImgOrder.splice(idx, 1);
    }
    previewImgOrder.push(path);
  }

  function rememberPreviewImage(path, entry) {
    previewImgCache[path] = entry;
    touchPreviewImage(path);
    while (previewImgOrder.length > PREVIEW_CACHE_MAX) {
      delete previewImgCache[previewImgOrder.shift()];
    }
  }

  function downscaleBlob(blob, mime) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(blob);
      var img = new Image();
      img.onload = function () {
        URL.revokeObjectURL(url);
        var w = img.naturalWidth || img.width;
        var h = img.naturalHeight || img.height;
        if (!w || !h || w <= PREVIEW_MAX_WIDTH) {
          resolve(null);
          return;
        }
        var scale = PREVIEW_MAX_WIDTH / w;
        var canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(w * scale));
        canvas.height = Math.max(1, Math.round(h * scale));
        try {
          canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(
            mime === 'image/jpeg'
              ? canvas.toDataURL('image/jpeg', 0.8)
              : canvas.toDataURL('image/png')
          );
        } catch (err) {
          resolve(null);
        }
      };
      img.onerror = function () {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  }

  /**
   * Verkleinerte data:-URL für Rasterbilder (nur Vorschau); begrenzter Cache.
   * Andere Dateien/SVG/GIF/kleine Bilder → normale data:-URL.
   */
  async function previewImageUrl(projectPath) {
    var mime = mimeFromPath(projectPath, '');
    if (!/^image\/(png|jpeg|webp)$/.test(mime)) {
      return dataUrlForProjectPath(projectPath);
    }
    if (!(await KBS.fs.exists(projectPath))) {
      delete previewImgCache[projectPath];
      return null;
    }
    var meta = await KBS.fs.stat(projectPath);
    var cached = previewImgCache[projectPath];
    if (cached && cached.size === meta.size && cached.lastModified === meta.lastModified) {
      touchPreviewImage(projectPath);
      return cached.dataUrl;
    }
    var blob = await KBS.fs.readBlob(projectPath);
    var small = await downscaleBlob(new Blob([blob], { type: mime }), mime);
    var dataUrl = small || await dataUrlForProjectPath(projectPath);
    rememberPreviewImage(projectPath, {
      dataUrl: dataUrl,
      size: meta.size,
      lastModified: meta.lastModified
    });
    return dataUrl;
  }

  function projectPathFromCssUrl(ref, cssProjectPath) {
    // Eine Zuordnung mit Export: Query/Anker und media/ über outputToProject (N6 / SPEC 8a)
    return KBS.paths.outputToProject(cssProjectPath, ref);
  }

  /**
   * @import auflösen und einbetten (SPEC 8a), dann url() → data:.
   */
  async function rewriteCssUrlsToData(cssText, cssProjectPath, warnings, depth) {
    depth = depth || 0;
    if (depth > 8) {
      if (warnings) {
        warnings.push('@import-Tiefe überschritten bei ' + cssProjectPath);
      }
      return String(cssText || '');
    }
    var out = String(cssText || '');
    // Kommentare für url()-Suche später strippen; @import zuerst aus dem Rohtext
    var importRe = /@import\s+(?:url\(\s*(['"]?)([^)'"]+)\1\s*\)|(['"])([^'"]+)\3)\s*;?/gi;
    var imports = [];
    var im;
    while ((im = importRe.exec(out)) !== null) {
      imports.push({
        raw: im[0],
        ref: (im[2] || im[4] || '').trim()
      });
    }
    for (var ii = 0; ii < imports.length; ii++) {
      var imp = imports[ii];
      if (!imp.ref || KBS.paths.isExemptUrl(imp.ref)) {
        continue;
      }
      var importPath = projectPathFromCssUrl(imp.ref, cssProjectPath);
      if (!importPath) {
        continue;
      }
      var imported = '';
      try {
        if (await KBS.fs.exists(importPath)) {
          imported = await KBS.fs.readText(importPath);
          imported = await rewriteCssUrlsToData(
            imported,
            importPath,
            warnings,
            depth + 1
          );
        } else if (warnings) {
          warnings.push('@import nicht ladbar: ' + importPath);
        }
      } catch (errImp) {
        if (warnings) {
          warnings.push('@import nicht ladbar: ' + importPath);
        }
      }
      out = out.split(imp.raw).join('\n' + imported + '\n');
    }

    var withoutComments = out.replace(/\/\*[\s\S]*?\*\//g, ' ');
    var re = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
    var matches = [];
    var match;
    while ((match = re.exec(withoutComments)) !== null) {
      matches.push({ raw: match[0], ref: match[2], quote: match[1] });
    }
    var seen = Object.create(null);
    for (var i = 0; i < matches.length; i++) {
      var item = matches[i];
      var projectPath = projectPathFromCssUrl(item.ref, cssProjectPath);
      if (!projectPath || seen[item.raw]) {
        continue;
      }
      seen[item.raw] = true;
      var dataUrl = /^image\//.test(mimeFromPath(projectPath, ''))
        ? await previewImageUrl(projectPath)
        : await dataUrlForProjectPath(projectPath);
      if (!dataUrl && warnings) {
        warnings.push('Datei in CSS nicht ladbar: ' + projectPath);
      }
      var repl = dataUrl ? 'url("' + dataUrl + '")' : 'url("")';
      out = out.split(item.raw).join(repl);
    }
    return out;
  }

  async function loadPartials() {
    return KBS.render.loadPartials();
  }

  /**
   * Gerendertes HTML für sandboxed srcdoc aufbereiten (nur data: / inline).
   */
  async function rewriteHtmlForPreview(html, outputPath, warnings) {
    var doc = new DOMParser().parseFromString(html, 'text/html');

    warnings = warnings || [];

    // Stylesheets → <style> mit data:-urls innen (externe http(s)-Links bleiben)
    var links = Array.prototype.slice.call(
      doc.querySelectorAll('link[rel="stylesheet"][href]')
    );
    for (var li = 0; li < links.length; li++) {
      var link = links[li];
      var href = link.getAttribute('href');
      var cssPath = KBS.paths.outputToProject(outputPath, href);
      if (!cssPath) {
        continue; // extern / exempt: unverändert als <link> belassen
      }
      var cssText;
      try {
        cssText = await KBS.fs.readText(cssPath);
        cssText = await rewriteCssUrlsToData(cssText, cssPath, warnings);
      } catch (err) {
        warnings.push('Stylesheet nicht ladbar: ' + cssPath);
        link.parentNode.removeChild(link);
        continue;
      }
      var style = doc.createElement('style');
      style.setAttribute('data-kbs-from', cssPath);
      if (link.hasAttribute('media')) {
        style.setAttribute('media', link.getAttribute('media'));
      }
      style.textContent = cssText;
      link.parentNode.replaceChild(style, link);
    }

    // Lokale Skripte → Inline (extern bleibt); defer → ans Ende von body
    var scripts = Array.prototype.slice.call(doc.querySelectorAll('script[src]'));
    var deferred = [];
    for (var si = 0; si < scripts.length; si++) {
      var script = scripts[si];
      var src = script.getAttribute('src');
      var jsPath = KBS.paths.outputToProject(outputPath, src);
      if (!jsPath) {
        if (script.hasAttribute('defer')) {
          deferred.push(script); // externes defer-Skript ebenfalls ans Ende
        }
        continue;
      }
      var jsText;
      try {
        jsText = await KBS.fs.readText(jsPath);
      } catch (err) {
        warnings.push('Skript nicht ladbar: ' + jsPath);
        script.parentNode.removeChild(script);
        continue;
      }
      // S28: </script im Quelltext maskieren, sonst zerbricht srcdoc
      jsText = String(jsText).replace(/<\/script/gi, '<\\/script');
      var inline = doc.createElement('script');
      inline.setAttribute('data-kbs-from', jsPath);
      if (script.hasAttribute('type')) {
        inline.setAttribute('type', script.getAttribute('type'));
      }
      if (script.hasAttribute('defer')) {
        inline.setAttribute('defer', '');
        script.parentNode.removeChild(script);
        inline.textContent = jsText;
        deferred.push(inline);
        continue;
      }
      inline.textContent = jsText;
      script.parentNode.replaceChild(inline, script);
    }
    var bodyEl = doc.body || doc.documentElement;
    for (var di = 0; di < deferred.length; di++) {
      bodyEl.appendChild(deferred[di]); // appendChild verschiebt bestehende Knoten
    }

    async function rewriteMediaAttr(el, attr) {
      if (!el.hasAttribute(attr)) {
        return;
      }
      var raw = el.getAttribute(attr);
      var projectPath = KBS.paths.outputToProject(outputPath, raw);
      if (!projectPath) {
        return;
      }
      var dataUrl = await previewImageUrl(projectPath);
      if (dataUrl) {
        el.setAttribute(attr, dataUrl);
      } else {
        // S13: fehlende Bilder nennen
        warnings.push('Bild nicht ladbar: ' + projectPath);
      }
    }

    var mediaNodes = doc.querySelectorAll('[src], [poster], [srcset]');
    for (var mi = 0; mi < mediaNodes.length; mi++) {
      var el = mediaNodes[mi];
      if (el.tagName === 'SCRIPT') {
        continue;
      }
      if (el.hasAttribute('src')) {
        await rewriteMediaAttr(el, 'src');
      }
      if (el.hasAttribute('poster')) {
        await rewriteMediaAttr(el, 'poster');
      }
      if (el.hasAttribute('srcset')) {
        var parts = String(el.getAttribute('srcset')).split(',');
        var rebuilt = [];
        for (var s = 0; s < parts.length; s++) {
          var chunk = parts[s].trim();
          if (!chunk) {
            continue;
          }
          var m = chunk.match(/^(\S+)(\s+.*)?$/);
          if (!m) {
            rebuilt.push(chunk);
            continue;
          }
          var pp = KBS.paths.outputToProject(outputPath, m[1]);
          var u = pp ? await previewImageUrl(pp) : null;
          rebuilt.push((u || m[1]) + (m[2] || ''));
        }
        el.setAttribute('srcset', rebuilt.join(', '));
      }
    }

    // Link-Blocker
    var blocker = doc.createElement('script');
    blocker.textContent =
      'document.addEventListener("click",function(e){' +
      'var a=e.target&&e.target.closest?e.target.closest("a"):null;' +
      'if(a){e.preventDefault();e.stopPropagation();}},true);';
    (doc.body || doc.documentElement).appendChild(blocker);

    return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  }

  var runCounter = 0;

  async function update(opts) {
    var myRun = ++runCounter;
    opts = opts || {};
    var ui = opts.ui;
    if (!ui || !ui.previewFrame) {
      return;
    }

    var pageData;
    var schema;
    if (opts.mode === 'global') {
      pageData = (opts.pages && opts.pages[0]) ? opts.pages[0] : null;
      if (!pageData) {
        ui.previewEmpty.hidden = false;
        ui.previewEmpty.textContent = 'Keine Seite für die Vorschau vorhanden.';
        ui.previewFrame.hidden = true;
        return;
      }
      schema = opts.schemas[pageData.type];
    } else {
      pageData = opts.data;
      schema = opts.schemas[pageData.type];
    }
    if (!schema) {
      throw new Error('Schema für Vorschau fehlt');
    }

    var templatePath = 'templates/' + schema.template;
    var templateHtml = await KBS.fs.readText(templatePath);
    var packed = await loadPartials();
    var globalData = opts.mode === 'global' ? opts.data : opts.global;

    var pagesForNav = opts.pages || [];
    if (opts.mode !== 'global') {
      pagesForNav = pagesForNav.map(function (p) {
        return p.id === pageData.id ? pageData : p;
      });
    }

    var result = KBS.render.page({
      templateHtml: templateHtml,
      templatePath: templatePath,
      page: pageData,
      pages: pagesForNav,
      global: globalData,
      site: opts.site,
      partials: packed.partials,
      partialPaths: packed.partialPaths
    });

    var outputPath = KBS.paths.outputPathForPage(pageData);
    var extraWarnings = [];
    var previewHtml = await rewriteHtmlForPreview(result.html, outputPath, extraWarnings);

    // Veralteten Lauf verwerfen (schnelle aufeinanderfolgende update()-Aufrufe)
    if (myRun !== runCounter) {
      return;
    }

    ui.previewEmpty.hidden = true;
    ui.previewFrame.hidden = false;
    ui.previewFrame.setAttribute('sandbox', 'allow-scripts');
    // srcdoc statt Blob-URL (SPEC 8a / Sandbox)
    ui.previewFrame.removeAttribute('src');
    ui.previewFrame.srcdoc = previewHtml;

    var warnEl = ui.previewWarnings;
    var allWarnings = (result.warnings || []).concat(extraWarnings);
    if (allWarnings.length) {
      warnEl.innerHTML = '<strong>Hinweise der Vorschau</strong><ul>' +
        allWarnings.map(function (w) {
          return '<li>' + String(w).replace(/</g, '&lt;') + '</li>';
        }).join('') + '</ul>';
    } else {
      warnEl.innerHTML = '';
    }
  }

  KBS.admin.preview = {
    update: update,
    /** Test-/Debug-Helfer */
    _clearCache: function () {
      dataCache = Object.create(null);
      dataCacheOrder = [];
      dataCacheBytes = 0;
      previewImgCache = Object.create(null);
      previewImgOrder = [];
    },
    _cacheSize: function () {
      return Object.keys(dataCache).length;
    }
  };
})(window.KBS);
