/**
 * KBS.admin.preview – Vorschau über srcdoc + data:-URLs (SPEC 8a).
 * Keine Blob-URLs: sandboxed iframe ohne allow-same-origin darf sie nicht laden.
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  /**
   * Cache: projectPath → { dataUrl, size, lastModified }
   * Bleibt über Vorschau-Updates erhalten; neu nur bei geänderter Datei.
   */
  var dataCache = Object.create(null);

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
  async function dataUrlForProjectPath(projectPath) {
    if (!projectPath) {
      return null;
    }
    if (!(await KBS.fs.exists(projectPath))) {
      delete dataCache[projectPath];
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
      return cached.dataUrl;
    }
    var blob = await KBS.fs.readBlob(projectPath);
    var mime = mimeFromPath(projectPath, meta.type || blob.type || '');
    var dataUrl = await blobToDataUrl(blob, mime);
    dataCache[projectPath] = {
      dataUrl: dataUrl,
      size: meta.size,
      lastModified: meta.lastModified
    };
    return dataUrl;
  }

  function projectPathFromCssUrl(ref, cssProjectPath) {
    var trimmed = String(ref || '').trim();
    if (!trimmed || KBS.paths.isExemptUrl(trimmed) || trimmed.indexOf('data:') === 0) {
      return null;
    }
    var siteFromCss;
    if (trimmed.charAt(0) === '/') {
      siteFromCss = KBS.paths.normalize(trimmed.slice(1));
    } else {
      siteFromCss = KBS.paths.resolveFrom(cssProjectPath, trimmed);
    }
    siteFromCss = String(siteFromCss).replace(/\/+$/, '');
    if (!siteFromCss) {
      return null;
    }
    if (siteFromCss.indexOf('media/') === 0) {
      return 'content/' + siteFromCss;
    }
    return siteFromCss;
  }

  async function rewriteCssUrlsToData(cssText, cssProjectPath) {
    var re = /url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi;
    var matches = [];
    var match;
    while ((match = re.exec(cssText)) !== null) {
      matches.push({ raw: match[0], ref: match[2], quote: match[1] });
    }
    var out = cssText;
    var seen = Object.create(null);
    for (var i = 0; i < matches.length; i++) {
      var item = matches[i];
      var projectPath = projectPathFromCssUrl(item.ref, cssProjectPath);
      if (!projectPath || seen[item.raw]) {
        continue;
      }
      seen[item.raw] = true;
      var dataUrl = await dataUrlForProjectPath(projectPath);
      var repl = dataUrl ? 'url("' + dataUrl + '")' : 'url("")';
      // alle gleichen Rohvorkommen ersetzen
      out = out.split(item.raw).join(repl);
    }
    return out;
  }

  async function loadPartials() {
    var partials = {};
    var partialPaths = {};
    var entries = [];
    try {
      entries = await KBS.fs.list('templates/partials');
    } catch (err) {
      return { partials: partials, partialPaths: partialPaths };
    }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.kind !== 'file' || e.name.slice(-5) !== '.html') {
        continue;
      }
      var name = e.name.slice(0, -5);
      var path = 'templates/partials/' + e.name;
      partials[name] = await KBS.fs.readText(path);
      partialPaths[name] = path;
    }
    return { partials: partials, partialPaths: partialPaths };
  }

  /**
   * Gerendertes HTML für sandboxed srcdoc aufbereiten (nur data: / inline).
   */
  async function rewriteHtmlForPreview(html, outputPath) {
    var doc = new DOMParser().parseFromString(html, 'text/html');

    // Stylesheets → <style> mit data:-urls innen
    var links = Array.prototype.slice.call(
      doc.querySelectorAll('link[rel="stylesheet"][href]')
    );
    for (var li = 0; li < links.length; li++) {
      var link = links[li];
      var href = link.getAttribute('href');
      var cssPath = KBS.paths.outputToProject(outputPath, href);
      if (!cssPath) {
        link.parentNode.removeChild(link);
        continue;
      }
      var cssText = await KBS.fs.readText(cssPath);
      cssText = await rewriteCssUrlsToData(cssText, cssPath);
      var style = doc.createElement('style');
      style.setAttribute('data-kbs-from', cssPath);
      style.textContent = cssText;
      link.parentNode.replaceChild(style, link);
    }

    // Externe Skripte → Inline
    var scripts = Array.prototype.slice.call(doc.querySelectorAll('script[src]'));
    for (var si = 0; si < scripts.length; si++) {
      var script = scripts[si];
      var src = script.getAttribute('src');
      var jsPath = KBS.paths.outputToProject(outputPath, src);
      if (!jsPath) {
        script.parentNode.removeChild(script);
        continue;
      }
      var jsText = await KBS.fs.readText(jsPath);
      var inline = doc.createElement('script');
      inline.setAttribute('data-kbs-from', jsPath);
      inline.textContent = jsText;
      script.parentNode.replaceChild(inline, script);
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
      var dataUrl = await dataUrlForProjectPath(projectPath);
      if (dataUrl) {
        el.setAttribute(attr, dataUrl);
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
          var u = pp ? await dataUrlForProjectPath(pp) : null;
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

  async function update(opts) {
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
    var previewHtml = await rewriteHtmlForPreview(result.html, outputPath);

    ui.previewEmpty.hidden = true;
    ui.previewFrame.hidden = false;
    ui.previewFrame.setAttribute('sandbox', 'allow-scripts');
    // srcdoc statt Blob-URL (SPEC 8a / Sandbox)
    ui.previewFrame.removeAttribute('src');
    ui.previewFrame.srcdoc = previewHtml;

    var warnEl = ui.previewWarnings;
    if (result.warnings && result.warnings.length) {
      warnEl.innerHTML = '<strong>Hinweise der Vorschau</strong><ul>' +
        result.warnings.map(function (w) {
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
    },
    _cacheSize: function () {
      return Object.keys(dataCache).length;
    }
  };
})(window.KBS);
