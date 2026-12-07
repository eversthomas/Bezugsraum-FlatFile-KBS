/**
 * KBS.admin.preview – Blob-URL-Vorschau (SPEC 8a), austauschbar.
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  var objectUrls = [];
  var cache = Object.create(null); // projectPath → blob URL

  function revokeAll() {
    objectUrls.forEach(function (u) {
      try {
        URL.revokeObjectURL(u);
      } catch (e) { /* ignore */ }
    });
    objectUrls = [];
    cache = Object.create(null);
  }

  function remember(url) {
    if (url) {
      objectUrls.push(url);
    }
    return url;
  }

  async function blobUrlForProjectPath(projectPath) {
    if (!projectPath) {
      return null;
    }
    if (cache[projectPath]) {
      return cache[projectPath];
    }
    if (!(await KBS.fs.exists(projectPath))) {
      return null;
    }
    var blob = await KBS.fs.readBlob(projectPath);
    var url = remember(URL.createObjectURL(blob));
    cache[projectPath] = url;
    return url;
  }

  function rewriteCssUrls(cssText, cssProjectPath, outputPath) {
    return String(cssText).replace(/url\(\s*(['"]?)([^)'"]+)\1\s*\)/gi, function (match, q, raw) {
      var ref = String(raw).trim();
      if (!ref || KBS.paths.isExemptUrl(ref) || ref.indexOf('data:') === 0) {
        return match;
      }
      // url in CSS ist relativ zur CSS-Datei → erst zu Site, dann wie Output-Ressource
      // Einfacher Weg: CSS liegt unter assets/…; relative urls gegen cssProjectPath auflösen
      var siteFromCss;
      if (ref.charAt(0) === '/') {
        siteFromCss = KBS.paths.normalize(ref.slice(1));
      } else {
        siteFromCss = KBS.paths.resolveFrom(cssProjectPath, ref);
      }
      // Von Site-Pfad eine „Output“-URL erzeugen, dann outputToProject –
      // direkt: media/ und assets/ mappen
      var projectPath;
      if (String(siteFromCss).indexOf('media/') === 0) {
        projectPath = 'content/' + siteFromCss.replace(/\/+$/, '');
      } else {
        projectPath = String(siteFromCss).replace(/\/+$/, '');
      }
      // Synchroner Replace geht nicht mit async – Marker setzen, später ersetzen
      return 'url("__KBS_CSS__' + projectPath + '")';
    });
  }

  async function materializeCssMarkers(cssText) {
    var re = /url\("__KBS_CSS__([^"]+)"\)/g;
    var out = cssText;
    var match;
    var seen = Object.create(null);
    var matches = [];
    while ((match = re.exec(cssText)) !== null) {
      matches.push(match[1]);
    }
    for (var i = 0; i < matches.length; i++) {
      var p = matches[i];
      if (seen[p]) {
        continue;
      }
      seen[p] = true;
      var url = await blobUrlForProjectPath(p);
      var repl = url ? 'url("' + url + '")' : 'url("")';
      out = out.split('url("__KBS_CSS__' + p + '")').join(repl);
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
   * Ressourcen in gerendertem HTML durch Blob-URLs ersetzen.
   */
  async function rewriteHtmlForPreview(html, outputPath) {
    var doc = new DOMParser().parseFromString(html, 'text/html');

    async function rewriteAttr(el, attr) {
      if (!el.hasAttribute(attr)) {
        return;
      }
      var raw = el.getAttribute(attr);
      var projectPath = KBS.paths.outputToProject(outputPath, raw);
      if (!projectPath) {
        return;
      }
      if (attr === 'href' && el.tagName === 'LINK' && /\.css$/i.test(projectPath)) {
        var cssText = await KBS.fs.readText(projectPath);
        var marked = rewriteCssUrls(cssText, projectPath, outputPath);
        var finalCss = await materializeCssMarkers(marked);
        var cssBlob = new Blob([finalCss], { type: 'text/css' });
        var cssUrl = remember(URL.createObjectURL(cssBlob));
        el.setAttribute('href', cssUrl);
        return;
      }
      var url = await blobUrlForProjectPath(projectPath);
      if (url) {
        el.setAttribute(attr, url);
      }
    }

    var nodes = doc.querySelectorAll('[src], [href], [poster], [srcset]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.hasAttribute('src')) {
        await rewriteAttr(el, 'src');
      }
      if (el.hasAttribute('href')) {
        // Links auf Seiten: nicht in Blob auflösen – Block-Skript verhindert Navigation
        if (el.tagName === 'A') {
          continue;
        }
        await rewriteAttr(el, 'href');
      }
      if (el.hasAttribute('poster')) {
        await rewriteAttr(el, 'poster');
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
          var u = pp ? await blobUrlForProjectPath(pp) : null;
          rebuilt.push((u || m[1]) + (m[2] || ''));
        }
        el.setAttribute('srcset', rebuilt.join(', '));
      }
    }

    // Link-Blocker (SPEC: kleines Skript in der Vorschau)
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
      // Kopie mit aktuellem Global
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
    revokeAll();
    var previewHtml = await rewriteHtmlForPreview(result.html, outputPath);
    var pageBlob = new Blob([previewHtml], { type: 'text/html' });
    var pageUrl = remember(URL.createObjectURL(pageBlob));

    ui.previewEmpty.hidden = true;
    ui.previewFrame.hidden = false;
    ui.previewFrame.setAttribute('sandbox', 'allow-scripts');
    ui.previewFrame.src = pageUrl;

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
    outputToProject: function (outputPath, url) {
      return KBS.paths.outputToProject(outputPath, url);
    }
  };
})(window.KBS);
