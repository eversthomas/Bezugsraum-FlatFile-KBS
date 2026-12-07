/**
 * KBS.render – reine HTML-Transformation ohne Dateizugriff (SPEC 7).
 *
 * KBS.render.page({
 *   templateHtml, templatePath, partials, page, pages, global, site
 * }) → HTML-String inkl. <!DOCTYPE html>
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.paths) {
    throw new Error('KBS.render: Bitte kbs.js und paths.js zuerst laden');
  }

  var DIRECTIVE_ATTRS = ['partial', 'repeat', 'if', 'field', 'html', 'image', 'attr'];

  /** global-Argument: entweder { fields: {…} } oder flaches Felder-Objekt. */
  function globalFields(globalObj) {
    if (!globalObj) {
      return {};
    }
    if (globalObj.fields && typeof globalObj.fields === 'object') {
      return globalObj.fields;
    }
    return globalObj;
  }

  /**
   * Wert zu einem Schlüssel im aktuellen Kontext auflösen.
   * Scopes (Repeater) liegen oben auf dem Stack.
   */
  function lookup(key, ctx) {
    if (!key) {
      return undefined;
    }
    if (key === 'home') {
      return ctx.home;
    }
    if (key === 'nav') {
      return ctx.nav;
    }
    if (key.indexOf('page.') === 0) {
      return ctx.page[key.slice(5)];
    }
    if (key.indexOf('site.') === 0) {
      return ctx.site[key.slice(5)];
    }
    if (key.indexOf('global.') === 0) {
      return ctx.global[key.slice(7)];
    }
    for (var i = ctx.scopes.length - 1; i >= 0; i--) {
      var scope = ctx.scopes[i];
      if (scope && Object.prototype.hasOwnProperty.call(scope, key)) {
        return scope[key];
      }
    }
    return undefined;
  }

  function buildNav(page, pages) {
    var list = (pages || []).slice().filter(function (p) {
      return p && p.inMenu && p.status === 'published';
    });
    list.sort(function (a, b) {
      return (a.order || 0) - (b.order || 0);
    });
    return list.map(function (p) {
      return {
        title: p.title,
        url: KBS.paths.pageUrl(page, p),
        current: p.id === page.id ? 'page' : ''
      };
    });
  }

  function depth(el) {
    var d = 0;
    var n = el;
    while (n && n.parentNode) {
      d++;
      n = n.parentNode;
    }
    return d;
  }

  /**
   * Alle Elemente mit data-<name> unter root (inkl. root selbst).
   * Statische Liste.
   */
  function findMarked(root, name) {
    var attr = 'data-' + name;
    var list = [];
    if (root.nodeType === 1 && root.hasAttribute && root.hasAttribute(attr)) {
      list.push(root);
    }
    if (root.querySelectorAll) {
      var found = root.querySelectorAll('[' + attr + ']');
      for (var i = 0; i < found.length; i++) {
        list.push(found[i]);
      }
    }
    return list;
  }

  function applyOne(el, name, ctx) {
    var impl = KBS.directives.get(name);
    var raw = el.getAttribute('data-' + name);
    if (!impl) {
      ctx.warnings.push('Unbekannte Direktive „' + name + '“');
      return;
    }
    var value;
    if (name === 'attr' || name === 'partial') {
      value = raw;
    } else {
      value = ctx.lookup(raw);
      if (value === undefined) {
        ctx.warnings.push('Kein Wert für data-' + name + '="' + raw + '"');
      }
    }
    impl.apply(el, value, ctx);
    if (el.isConnected && el.removeAttribute) {
      el.removeAttribute('data-' + name);
    }
  }

  /** Partials zuerst, rekursiv (neue Partials in eingesetzten Fragmenten). */
  function applyPartials(doc, ctx) {
    var guard = 0;
    while (guard++ < 100) {
      var el = doc.querySelector('[data-partial]');
      if (!el) {
        break;
      }
      applyOne(el, 'partial', ctx);
    }
    if (guard >= 100) {
      ctx.warnings.push('data-partial: Abbruch nach zu vielen Verschachtelungen');
    }
  }

  /**
   * Repeats: tiefere zuerst. Pro Eintrag Scope + applyInside
   * (if + übrige Markierungen im Klon).
   */
  function applyRepeats(root, ctx) {
    var nodes = findMarked(root, 'repeat');
    nodes.sort(function (a, b) {
      return depth(b) - depth(a);
    });
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el.isConnected) {
        continue;
      }
      applyOne(el, 'repeat', ctx);
    }
  }

  function applyIfList(root, ctx) {
    var nodes = findMarked(root, 'if');
    // von innen nach außen, damit Eltern nach Kindern geprüft werden
    nodes.sort(function (a, b) {
      return depth(b) - depth(a);
    });
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (!el.isConnected) {
        continue;
      }
      applyOne(el, 'if', ctx);
    }
  }

  function applyOthers(root, ctx) {
    var names = ['field', 'html', 'image', 'attr'];
    for (var n = 0; n < names.length; n++) {
      var name = names[n];
      var nodes = findMarked(root, name);
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el.isConnected) {
          continue;
        }
        if (!el.hasAttribute('data-' + name)) {
          continue;
        }
        applyOne(el, name, ctx);
      }
    }
  }

  /** Kopfbereich nach SPEC 7.4. */
  function applyHead(doc, page, site) {
    var htmlEl = doc.documentElement;
    if (site.language) {
      htmlEl.setAttribute('lang', site.language);
    }

    var head = doc.head || doc.querySelector('head');
    if (!head) {
      head = doc.createElement('head');
      htmlEl.insertBefore(head, htmlEl.firstChild);
    }

    var titleEl = head.querySelector('title');
    if (!titleEl) {
      titleEl = doc.createElement('title');
      head.appendChild(titleEl);
    }
    var isStart = page.slug === 'index';
    titleEl.textContent = isStart
      ? String(site.name || '')
      : String(page.title || '') + ' – ' + String(site.name || '');

    var meta = head.querySelector('meta[name="description"]');
    if (!meta) {
      meta = doc.createElement('meta');
      meta.setAttribute('name', 'description');
      head.appendChild(meta);
    }
    meta.setAttribute('content', page.description != null ? String(page.description) : '');

    // canonical nur bei gesetzter baseUrl
    var existingCanon = head.querySelector('link[rel="canonical"]');
    if (site.baseUrl) {
      var href = String(site.baseUrl).replace(/\/$/, '');
      if (page.slug === 'index') {
        href += '/';
      } else {
        href += '/' + page.slug + '/';
      }
      if (!existingCanon) {
        existingCanon = doc.createElement('link');
        existingCanon.setAttribute('rel', 'canonical');
        head.appendChild(existingCanon);
      }
      existingCanon.setAttribute('href', href);
    } else if (existingCanon) {
      existingCanon.parentNode.removeChild(existingCanon);
    }
  }

  /** Verbliebene bekannte data-*-Markierungen entfernen und warnen. */
  function stripDirectives(doc, ctx) {
    for (var i = 0; i < DIRECTIVE_ATTRS.length; i++) {
      var name = DIRECTIVE_ATTRS[i];
      var nodes = doc.querySelectorAll('[data-' + name + ']');
      for (var j = 0; j < nodes.length; j++) {
        ctx.warnings.push('Markierung data-' + name + ' wurde nicht verarbeitet');
        nodes[j].removeAttribute('data-' + name);
      }
    }
  }

  function serialize(doc) {
    return '<!DOCTYPE html>\n' + doc.documentElement.outerHTML;
  }

  /**
   * Rendert eine Seite.
   * @returns {{ html: string, warnings: string[] }}
   */
  function page(input) {
    if (!input || !input.templateHtml) {
      throw new Error('KBS.render.page: templateHtml fehlt');
    }
    if (!input.page) {
      throw new Error('KBS.render.page: page fehlt');
    }
    if (!input.site) {
      throw new Error('KBS.render.page: site fehlt');
    }

    var templatePath = input.templatePath || 'templates/page.html';
    var pageData = input.page;
    var site = input.site;
    var pages = input.pages || [];
    var gFields = globalFields(input.global);
    var partials = input.partials || {};
    var partialPaths = input.partialPaths || {};

    // Default-Partial-Pfade
    Object.keys(partials).forEach(function (name) {
      if (!partialPaths[name]) {
        partialPaths[name] = 'templates/partials/' + name + '.html';
      }
    });

    var outputPath = KBS.paths.outputPathForPage(pageData);
    var warnings = [];

    var ctx = {
      page: {
        id: pageData.id,
        title: pageData.title,
        description: pageData.description,
        slug: pageData.slug
      },
      site: site,
      global: gFields,
      partials: partials,
      partialPaths: partialPaths,
      templatePath: templatePath,
      outputPath: outputPath,
      scopes: [pageData.fields || {}],
      warnings: warnings,
      lookup: function (key) {
        return lookup(key, ctx);
      },
      applyInside: null
    };

    ctx.nav = buildNav(pageData, pages);
    ctx.home = KBS.paths.homeUrl(pageData, pages);

    // Innerhalb von Repeater-Klone: if + übrige Markierungen mit aktuellem Scope
    ctx.applyInside = function (subtree) {
      applyIfList(subtree, ctx);
      applyOthers(subtree, ctx);
    };

    var doc = new DOMParser().parseFromString(input.templateHtml, 'text/html');

    // 7.5: Template-Pfade sofort auf den Website-Stamm umrechnen
    KBS.paths.rebaseToSitePaths(doc.documentElement, templatePath);

    // Reihenfolge SPEC 7.2
    applyPartials(doc, ctx);
    applyRepeats(doc.documentElement, ctx);
    applyIfList(doc.documentElement, ctx);
    applyOthers(doc.documentElement, ctx);

    stripDirectives(doc, ctx);
    applyHead(doc, pageData, site);
    // 7.5: genau einmal stamm-relativ → ausgabe-relativ (ohne Heuristik)
    KBS.paths.rewriteDocument(doc, {
      outputPath: outputPath
    });

    return {
      html: serialize(doc),
      warnings: warnings
    };
  }

  KBS.render = {
    page: page,
    lookup: lookup,
    buildNav: buildNav
  };
})(window.KBS);
