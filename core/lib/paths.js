/**
 * KBS.paths – relative Pfade (SPEC 7.5) und interne URLs (SPEC 7.3).
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('KBS.paths: Bitte kbs.js zuerst laden');
  }

  /** Pfad normalisieren (POSIX, ohne führendes '/'). */
  function normalize(path) {
    if (!path) {
      return '';
    }
    var parts = String(path).replace(/\\/g, '/').split('/');
    var out = [];
    for (var i = 0; i < parts.length; i++) {
      var p = parts[i];
      if (!p || p === '.') {
        continue;
      }
      if (p === '..') {
        if (out.length) {
          out.pop();
        }
        continue;
      }
      out.push(p);
    }
    return out.join('/');
  }

  /** Verzeichnisanteil einer Datei. */
  function dirname(path) {
    var n = normalize(path);
    var i = n.lastIndexOf('/');
    return i === -1 ? '' : n.slice(0, i);
  }

  /**
   * Relativen Pfad gegen eine Basis-Datei auflösen → Standort im Projekt.
   * @param {string} baseFile z. B. templates/start.html
   * @param {string} relative z. B. ../assets/style.css
   */
  function resolveFrom(baseFile, relative) {
    return normalize(dirname(baseFile) + '/' + relative);
  }

  /**
   * Relativen Link von einer Ausgabedatei zu einem Projektpfad.
   * @param {string} fromFile z. B. ueber-uns/index.html
   * @param {string} toPath z. B. assets/style.css
   */
  function relativeBetween(fromFile, toPath) {
    var fromDir = dirname(fromFile);
    var fromParts = fromDir ? fromDir.split('/') : [];
    var toParts = normalize(toPath).split('/').filter(Boolean);
    var i = 0;
    while (i < fromParts.length && i < toParts.length && fromParts[i] === toParts[i]) {
      i++;
    }
    var ups = fromParts.length - i;
    var rest = toParts.slice(i).join('/');
    if (ups === 0) {
      return rest || './';
    }
    return '../'.repeat(ups) + rest;
  }

  /**
   * Ausgabepfad einer Seite im Export (ohne dist/-Präfix).
   * Startseite → index.html, sonst <slug>/index.html
   */
  function outputPathForPage(page) {
    if (!page || !page.slug) {
      throw new Error('paths.outputPathForPage: page.slug fehlt');
    }
    if (page.slug === 'index') {
      return 'index.html';
    }
    return page.slug + '/index.html';
  }

  /**
   * Interne URL von fromPage nach toPage (SPEC 7.3).
   * Immer mit trailing slash; Selbst-Link = ./
   */
  function pageUrl(fromPage, toPage) {
    if (!fromPage || !toPage) {
      throw new Error('paths.pageUrl: fromPage/toPage fehlen');
    }
    // Link auf die gerade gerenderte Seite selbst
    if (fromPage.id === toPage.id || fromPage.slug === toPage.slug) {
      return './';
    }

    var fromOut = outputPathForPage(fromPage);
    var fromDir = dirname(fromOut);
    var depth = fromDir ? fromDir.split('/').length : 0;
    var prefix = depth ? '../'.repeat(depth) : '';

    if (toPage.slug === 'index') {
      // Startseite = Website-Stamm
      return depth ? prefix : './';
    }
    return prefix + toPage.slug + '/';
  }

  /**
   * URL der Startseite relativ zur aktuellen Seite (= home).
   */
  function homeUrl(fromPage, pages) {
    var start = null;
    if (pages && pages.length) {
      for (var i = 0; i < pages.length; i++) {
        if (pages[i].slug === 'index') {
          start = pages[i];
          break;
        }
      }
    }
    if (!start) {
      start = { id: '__start__', slug: 'index' };
    }
    return pageUrl(fromPage, start);
  }

  /** Absolute / besondere URLs nicht umrechnen. */
  function isExemptUrl(url) {
    if (!url || typeof url !== 'string') {
      return true;
    }
    if (url.charAt(0) === '#') {
      return true;
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(url)) {
      // https:, mailto:, tel:, data:, …
      return true;
    }
    return false;
  }

  /**
   * Erkennung von nav/home-URLs, die schon output-relativ sind
   * und nicht nochmals gegen das Template aufgelöst werden dürfen.
   */
  function isInternalNavUrl(url) {
    if (url === './' || url === '.') {
      return true;
    }
    // nur Aufstiege: ../ oder ../../
    if (/^(?:\.\.\/)+$/.test(url)) {
      return true;
    }
    // optional ../… dann slug/
    if (/^(?:\.\.\/)*[a-z0-9-]+\/$/.test(url)) {
      return true;
    }
    return false;
  }

  /**
   * Alle relativen src/href in einem Teilbaum von baseFile
   * auf Standort-Pfade (Projektwurzel-relativ) umschreiben.
   * Wird beim Einsetzen von Partials genutzt.
   */
  function rebaseToSitePaths(rootEl, baseFile) {
    var nodes = rootEl.querySelectorAll('[src], [href]');
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      ['src', 'href'].forEach(function (attr) {
        if (!el.hasAttribute(attr)) {
          return;
        }
        var url = el.getAttribute(attr);
        if (isExemptUrl(url) || isInternalNavUrl(url)) {
          return;
        }
        el.setAttribute(attr, resolveFrom(baseFile, url));
      });
    }
  }

  /**
   * Finale Umrechnung: Template-/Standort-Pfade → relativ zur Ausgabeseite.
   * @param {Document|Element} root
   * @param {{ templatePath: string, outputPath: string }} opts
   */
  function rewriteDocument(root, opts) {
    var templatePath = opts.templatePath;
    var outputPath = opts.outputPath;
    var scope = root.querySelectorAll ? root : root.documentElement;
    var nodes = scope.querySelectorAll('[src], [href]');

    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      ['src', 'href'].forEach(function (attr) {
        if (!el.hasAttribute(attr)) {
          return;
        }
        var url = el.getAttribute(attr);
        if (isExemptUrl(url) || isInternalNavUrl(url)) {
          return;
        }

        var sitePath;
        // Schon projekt-relativ (z. B. aus Partial-Rebase oder media/… aus Content)?
        if (url.indexOf('../') === 0 || url.indexOf('./') === 0) {
          sitePath = resolveFrom(templatePath, url);
        } else {
          sitePath = normalize(url);
        }
        el.setAttribute(attr, relativeBetween(outputPath, sitePath));
      });
    }
  }

  KBS.paths = {
    normalize: normalize,
    dirname: dirname,
    resolveFrom: resolveFrom,
    relativeBetween: relativeBetween,
    outputPathForPage: outputPathForPage,
    pageUrl: pageUrl,
    homeUrl: homeUrl,
    isExemptUrl: isExemptUrl,
    isInternalNavUrl: isInternalNavUrl,
    rebaseToSitePaths: rebaseToSitePaths,
    rewriteDocument: rewriteDocument
  };
})(typeof window !== 'undefined' ? window.KBS : null);
