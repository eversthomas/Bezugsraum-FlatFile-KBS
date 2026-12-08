/**
 * KBS.paths – relative Pfade (SPEC 7.5) und interne URLs (SPEC 7.3).
 *
 * Interne Konvention (keine Heuristik):
 * 1. Template-/Partial-Pfade sofort auf den Website-Stamm umrechnen.
 * 2. Inhaltswerte, nav[].url und home sind ebenfalls stamm-relativ.
 * 3. Am Ende genau einmal relativ zur Ausgabeseite umrechnen.
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('KBS.paths: Bitte kbs.js zuerst laden');
  }

  /** Attribute, deren Werte Pfade/URLs sind. */
  var PATH_ATTRS = ['src', 'href', 'poster', 'action'];

  /** URL-Attribute aus Inhaltswerten (sichere URLs, SPEC 7.2). */
  var SAFE_URL_ATTRS = {
    href: true,
    src: true,
    action: true,
    formaction: true,
    poster: true,
    cite: true
  };

  /** Steuerzeichen und Rand-Leerraum entfernen. */
  function stripControlsAndTrim(value) {
    return String(value).replace(/[\u0000-\u001F\u007F]/g, '').trim();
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
   * Erhält einen abschließenden '/' am Ergebnis, wenn der Input ihn hatte.
   */
  function resolveFrom(baseFile, relative) {
    var wantSlash = /\/$/.test(relative) && relative !== '/';
    var site = normalize(dirname(baseFile) + '/' + relative);
    if (wantSlash && site) {
      return site + '/';
    }
    if (wantSlash && !site) {
      return '/';
    }
    return site;
  }

  /**
   * Query und Anker abtrennen (vor der Pfad-Umrechnung).
   */
  function splitQueryHash(url) {
    var hash = '';
    var query = '';
    var s = String(url);
    var hi = s.indexOf('#');
    if (hi >= 0) {
      hash = s.slice(hi);
      s = s.slice(0, hi);
    }
    var qi = s.indexOf('?');
    if (qi >= 0) {
      query = s.slice(qi);
      s = s.slice(0, qi);
    }
    return { path: s, query: query, hash: hash };
  }

  /**
   * Relativen Link von einer Ausgabedatei zu einem Stamm-Pfad.
   * Erhält abschließenden '/'. '/' oder '' = Website-Stamm.
   */
  function relativeBetween(fromFile, toPath) {
    if (toPath === './' || toPath === '.') {
      return './';
    }

    var wantSlash = false;
    var raw = String(toPath);

    if (raw === '/' || raw === '') {
      wantSlash = true;
      raw = '';
    } else {
      if (raw.charAt(0) === '/') {
        raw = raw.slice(1);
      }
      wantSlash = /\/$/.test(raw);
      if (wantSlash) {
        raw = raw.replace(/\/+$/, '');
      }
    }

    var fromDir = dirname(fromFile);
    var fromParts = fromDir ? fromDir.split('/') : [];
    var toNorm = normalize(raw);
    var toParts = toNorm ? toNorm.split('/') : [];

    var i = 0;
    while (i < fromParts.length && i < toParts.length && fromParts[i] === toParts[i]) {
      i++;
    }
    var ups = fromParts.length - i;
    var rest = toParts.slice(i).join('/');
    var result;
    if (ups === 0) {
      result = rest || './';
    } else {
      result = '../'.repeat(ups) + rest;
    }

    if (wantSlash) {
      if (result === './') {
        return './';
      }
      if (!/\/$/.test(result)) {
        result += '/';
      }
    }
    return result;
  }

  /** Ausgabepfad einer Seite (ohne dist/-Präfix). */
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
   * Seiten-URL relativ zum Website-Stamm (SPEC 7.5).
   * Startseite = '/', Unterseiten = '<slug>/'.
   * Selbst-Link: ebenfalls Stamm-Form; die finale Umrechnung ergibt './'.
   */
  function pageUrl(fromPage, toPage) {
    if (!toPage) {
      throw new Error('paths.pageUrl: toPage fehlt');
    }
    if (toPage.slug === 'index') {
      return '/';
    }
    return toPage.slug + '/';
  }

  /** home = Startseiten-URL in Stamm-Form ('/'). */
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

  /**
   * Nie umrechnen: http(s), //…, #…, mailto:, tel:, data:, leere Sonderfälle.
   */
  function isExemptUrl(url) {
    if (url == null) {
      return true;
    }
    var u = String(url);
    if (u === '') {
      return true;
    }
    if (u.charAt(0) === '#') {
      return true;
    }
    if (u.indexOf('//') === 0) {
      return true;
    }
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(u)) {
      return true;
    }
    return false;
  }

  /**
   * Sichere URL aus Inhaltswert (SPEC 7.2).
   * @returns {string|null} bereinigte URL oder null (= Attribut entfernen)
   */
  function sanitizeSafeUrl(raw, warnings) {
    var cleaned = stripControlsAndTrim(raw);
    if (cleaned === '') {
      return null;
    }
    if (cleaned.charAt(0) === '#') {
      return cleaned;
    }
    if (/^(https?|mailto|tel):/i.test(cleaned)) {
      return cleaned;
    }
    // Protokollrelativ erlauben (wird bei Pfad-Umrechnung ausgenommen)
    if (cleaned.indexOf('//') === 0) {
      return cleaned;
    }
    // Jedes andere Schema (javascript:, data:, …) ablehnen
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) {
      if (warnings) {
        warnings.push('Unsichere URL entfernt: „' + cleaned.slice(0, 40) + '“');
      }
      return null;
    }
    // relativer Pfad
    return cleaned;
  }

  function isSafeUrlAttr(name) {
    return !!SAFE_URL_ATTRS[String(name).toLowerCase()];
  }

  /**
   * Einzelnen URL-Wert von Datei-relativ → Website-Stamm.
   */
  function toSitePath(baseFile, url) {
    var trimmed = stripControlsAndTrim(url);
    if (isExemptUrl(trimmed)) {
      return trimmed;
    }
    if (trimmed === './' || trimmed === '.') {
      return './';
    }

    var parts = splitQueryHash(trimmed);
    if (!parts.path) {
      // nur ?query oder leer + hash
      return trimmed;
    }

    var path = parts.path;
    // ./#top schon auf Stamm-Ebene zu #top (SPEC 7.5)
    if (path === '.' || path === './') {
      if (parts.query || parts.hash) {
        return parts.query + parts.hash;
      }
      return './';
    }
    var site;
    if (path.charAt(0) === '/') {
      var wantSlash = /\/$/.test(path);
      site = normalize(path.slice(1));
      if (wantSlash) {
        site = site ? site + '/' : '/';
      }
    } else {
      site = resolveFrom(baseFile, path);
      // z. B. href=".." aus templates/ → Website-Stamm
      if (site === '') {
        site = '/';
      }
    }
    return site + parts.query + parts.hash;
  }

  /**
   * Einzelnen stamm-relativen URL-Wert → relativ zur Ausgabeseite.
   */
  function fromSitePath(outputFile, url) {
    if (url == null) {
      return url;
    }
    var trimmed = String(url);
    if (isExemptUrl(trimmed)) {
      return trimmed;
    }

    var parts = splitQueryHash(trimmed);
    // ./#top → #top (SPEC 7.5)
    if (parts.path === '.' || parts.path === './') {
      if (parts.query || parts.hash) {
        return parts.query + parts.hash;
      }
      return './';
    }
    if (!parts.path) {
      return trimmed;
    }
    return relativeBetween(outputFile, parts.path) + parts.query + parts.hash;
  }

  /**
   * srcset umschreiben. data:-Einträge nicht zerlegen (SPEC 7.5 / N2).
   */
  function rewriteSrcset(value, convertFn) {
    var s = String(value);
    if (/^\s*data:/i.test(s)) {
      return s;
    }
    var parts = [];
    var buf = '';
    var i;
    for (i = 0; i < s.length; i++) {
      var ch = s.charAt(i);
      if (ch === ',' && !/^\s*data:/i.test(buf.trim())) {
        parts.push(buf);
        buf = '';
      } else {
        buf += ch;
      }
    }
    if (buf) {
      parts.push(buf);
    }
    // Falls data: mit Komma im Payload: oben bricht ggf. falsch –
    // Absicherung: beginnt der Gesamtwert nach trim mit data:, unverändert.
    return parts
      .map(function (chunk) {
        var trimmed = chunk.trim();
        if (!trimmed) {
          return chunk;
        }
        if (/^data:/i.test(trimmed)) {
          return chunk;
        }
        var match = trimmed.match(/^(\S+)(\s+.*)?$/);
        if (!match) {
          return chunk;
        }
        return convertFn(match[1]) + (match[2] || '');
      })
      .join(',');
  }

  function forEachPathNode(root, fn) {
    var scope = (root.nodeType === 9) ? root : root;
    var selector = '[src], [href], [poster], [action], [srcset]';
    var nodes = scope.querySelectorAll ? scope.querySelectorAll(selector) : [];
    for (var i = 0; i < nodes.length; i++) {
      fn(nodes[i]);
    }
  }

  /**
   * Alle relativen Pfade in einem Teilbaum auf den Website-Stamm umrechnen.
   * (Templates nach dem Einlesen, Partials vor dem Einsetzen.)
   */
  function rebaseToSitePaths(rootEl, baseFile) {
    forEachPathNode(rootEl, function (el) {
      PATH_ATTRS.forEach(function (attr) {
        if (!el.hasAttribute(attr)) {
          return;
        }
        el.setAttribute(attr, toSitePath(baseFile, el.getAttribute(attr)));
      });
      if (el.hasAttribute('srcset')) {
        el.setAttribute('srcset', rewriteSrcset(el.getAttribute('srcset'), function (u) {
          return toSitePath(baseFile, u);
        }));
      }
    });
  }

  /**
   * Finale Umrechnung: stamm-relative Pfade → relativ zur Ausgabeseite.
   * Genau einmal, ohne Heuristik.
   */
  function rewriteDocument(root, opts) {
    var outputPath = opts.outputPath;
    forEachPathNode(root, function (el) {
      PATH_ATTRS.forEach(function (attr) {
        if (!el.hasAttribute(attr)) {
          return;
        }
        el.setAttribute(attr, fromSitePath(outputPath, el.getAttribute(attr)));
      });
      if (el.hasAttribute('srcset')) {
        el.setAttribute('srcset', rewriteSrcset(el.getAttribute('srcset'), function (u) {
          return fromSitePath(outputPath, u);
        }));
      }
    });
  }

  /**
   * Pfad in der fertigen Seite → Projektdatei (SPEC 8a).
   * z. B. von ueber-uns/index.html + ../media/a.jpg → content/media/a.jpg
   * assets/… → assets/…, media/… → content/media/…
   * @returns {string|null} Projektpfad oder null (externe/leere URL)
   */
  function outputToProject(outputPath, url) {
    var trimmed = stripControlsAndTrim(url);
    if (!trimmed || isExemptUrl(trimmed)) {
      return null;
    }
    var parts = splitQueryHash(trimmed);
    if (!parts.path || parts.path.charAt(0) === '#') {
      return null;
    }

    var rawPath = parts.path;
    try {
      rawPath = decodeURIComponent(rawPath);
    } catch (err) {
      /* ungültige Kodierung: Rohpfad behalten */
    }

    var site;
    if (rawPath.charAt(0) === '/') {
      site = normalize(rawPath.slice(1));
    } else {
      site = resolveFrom(outputPath || 'index.html', rawPath);
    }
    // resolveFrom kann trailing slash liefern – Dateipfade ohne
    site = String(site).replace(/\/+$/, '');
    if (!site) {
      return null;
    }
    if (site.indexOf('media/') === 0) {
      return 'content/' + site;
    }
    return site;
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
    stripControlsAndTrim: stripControlsAndTrim,
    sanitizeSafeUrl: sanitizeSafeUrl,
    isSafeUrlAttr: isSafeUrlAttr,
    toSitePath: toSitePath,
    fromSitePath: fromSitePath,
    rebaseToSitePaths: rebaseToSitePaths,
    rewriteDocument: rewriteDocument,
    outputToProject: outputToProject
  };
})(typeof window !== 'undefined' ? window.KBS : null);
