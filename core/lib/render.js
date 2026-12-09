/**
 * KBS.render – reine HTML-Transformation ohne Dateizugriff (SPEC 7).
 * Arbeitet das Direktiven-Register Phase für Phase ab (SPEC 2a).
 *
 * KBS.render.page({…}) → { html, warnings }
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.paths) {
    throw new Error('KBS.render: Bitte kbs.js und paths.js zuerst laden');
  }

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
   * Wert auflösen. In Repeatern (scopes.length > 1) kein Rückgriff auf Seitenfelder.
   * Prefixe global./site./page.: nur eigene Schlüssel (kein Prototype).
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
      var pk = key.slice(5);
      return Object.prototype.hasOwnProperty.call(ctx.page, pk) ? ctx.page[pk] : undefined;
    }
    if (key.indexOf('site.') === 0) {
      var sk = key.slice(5);
      return Object.prototype.hasOwnProperty.call(ctx.site, sk) ? ctx.site[sk] : undefined;
    }
    if (key.indexOf('global.') === 0) {
      var gk = key.slice(7);
      return Object.prototype.hasOwnProperty.call(ctx.global, gk) ? ctx.global[gk] : undefined;
    }

    // Repeater: nur oberster Scope
    if (ctx.scopes.length > 1) {
      var top = ctx.scopes[ctx.scopes.length - 1];
      if (top && Object.prototype.hasOwnProperty.call(top, key)) {
        return top[key];
      }
      return undefined;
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

  function applyDirective(el, name, ctx) {
    var impl = KBS.directives.get(name);
    if (!impl) {
      return;
    }
    impl.apply(el, ctx);
    if (el.isConnected && el.removeAttribute) {
      el.removeAttribute('data-' + name);
    }
  }

  /** Phase partial: Top-Level-Schleife; Verschachtelung erledigt die Direktive. */
  function applyPartialPhase(doc, ctx) {
    ctx.partialChain = [];
    var guard = 0;
    while (guard++ < 1000) {
      var el = doc.querySelector('[data-partial]');
      if (!el) {
        break;
      }
      applyDirective(el, 'partial', ctx);
    }
  }

  /**
   * Eine Phase auf root anwenden.
   * Value-Phase: Snapshot aller Markierungen zuerst (S11: kein Nachziehen aus data-html).
   */
  function applyPhase(root, phase, ctx) {
    var names = KBS.directives.listByPhase(phase);
    if (!names.length) {
      return;
    }

    if (phase === 'partial') {
      applyPartialPhase(root.nodeType === 9 ? root : root.ownerDocument || root, ctx);
      return;
    }

    if (phase === 'value') {
      var jobs = [];
      for (var n = 0; n < names.length; n++) {
        var marked = findMarked(root, names[n]);
        for (var i = 0; i < marked.length; i++) {
          jobs.push({ el: marked[i], name: names[n] });
        }
      }
      for (var j = 0; j < jobs.length; j++) {
        var job = jobs[j];
        if (!job.el.isConnected) {
          continue;
        }
        if (!job.el.hasAttribute('data-' + job.name)) {
          continue;
        }
        applyDirective(job.el, job.name, ctx);
      }
      return;
    }

    // structure / condition: tiefere zuerst
    // structure: Markierungen innerhalb eines noch nicht expandierten data-repeat
    // überspringen – die werden in applyInside mit repeatDepth behandelt
    for (var ni = 0; ni < names.length; ni++) {
      var name = names[ni];
      var nodes = findMarked(root, name);
      nodes.sort(function (a, b) {
        return depth(b) - depth(a);
      });
      for (var k = 0; k < nodes.length; k++) {
        var el = nodes[k];
        if (!el.isConnected) {
          continue;
        }
        if (!el.hasAttribute('data-' + name)) {
          continue;
        }
        if (phase === 'structure' && name === 'repeat' && ctx.repeatDepth === 0) {
          var parent = el.parentElement;
          var nestedInRepeat = false;
          while (parent) {
            if (parent.hasAttribute && parent.hasAttribute('data-repeat')) {
              nestedInRepeat = true;
              break;
            }
            parent = parent.parentElement;
          }
          if (nestedInRepeat) {
            continue;
          }
        }
        applyDirective(el, name, ctx);
      }
    }
  }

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

  function stripDirectiveAttrs(doc, ctx) {
    var names = KBS.directives.list();
    for (var i = 0; i < names.length; i++) {
      var name = names[i];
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
    // partialPaths nicht mutieren – Kopie für Defaults
    var partialPaths = {};
    var incomingPaths = input.partialPaths || {};
    Object.keys(incomingPaths).forEach(function (k) {
      partialPaths[k] = incomingPaths[k];
    });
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
      pages: pages,
      scopes: [pageData.fields || {}],
      warnings: warnings,
      repeatDepth: 0,
      partialChain: [],
      lookup: function (key) {
        return lookup(key, ctx);
      },
      applyInside: null
    };

    ctx.nav = buildNav(pageData, pages);
    ctx.home = KBS.paths.homeUrl(pageData, pages);

    ctx.applyInside = function (subtree) {
      // structure mit: verschachtelte Repeater warnen (S13), Markierungen nicht liegen lassen
      applyPhase(subtree, 'structure', ctx);
      applyPhase(subtree, 'condition', ctx);
      applyPhase(subtree, 'value', ctx);
    };

    var doc = new DOMParser().parseFromString(input.templateHtml, 'text/html');
    KBS.paths.rebaseToSitePaths(doc.documentElement, templatePath);

    var phases = KBS.phases;
    for (var p = 0; p < phases.length; p++) {
      applyPhase(doc, phases[p], ctx);
    }

    stripDirectiveAttrs(doc, ctx);
    applyHead(doc, pageData, site);
    KBS.paths.rewriteDocument(doc, { outputPath: outputPath });

    return {
      html: serialize(doc),
      warnings: warnings
    };
  }

  /**
   * data-partial-Namen aus HTML sammeln (DOMParser, SPEC 2 Punkt 4).
   * Kommentare und Textknoten werden ignoriert.
   * @returns {string[]}
   */
  function collectPartialNames(html) {
    var names = [];
    var seen = Object.create(null);
    var doc = new DOMParser().parseFromString(
      '<body><template id="kbs-partial-scan">' +
        String(html || '') +
        '</template></body>',
      'text/html'
    );
    var tpl = doc.getElementById('kbs-partial-scan');
    var root = tpl && tpl.content ? tpl.content : doc.body;
    if (!root || !root.querySelectorAll) {
      return names;
    }
    var nodes = root.querySelectorAll('[data-partial]');
    for (var i = 0; i < nodes.length; i++) {
      var name = nodes[i].getAttribute('data-partial');
      if (name && !seen[name]) {
        seen[name] = true;
        names.push(name);
      }
    }
    return names;
  }

  /**
   * Alle Partials aus templates/partials/ laden (gemeinsam für Export, Vorschau, Tests).
   * @returns {Promise<{ partials: Object, partialPaths: Object, unreadable: string[] }>}
   */
  async function loadPartials() {
    var partials = {};
    var partialPaths = {};
    var unreadable = [];
    var entries = [];
    try {
      entries = await KBS.fs.list('templates/partials');
    } catch (err) {
      return { partials: partials, partialPaths: partialPaths, unreadable: unreadable };
    }
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.kind !== 'file' || e.name.slice(-5) !== '.html') {
        continue;
      }
      var name = e.name.slice(0, -5);
      var path = 'templates/partials/' + e.name;
      try {
        partials[name] = await KBS.fs.readText(path);
        partialPaths[name] = path;
      } catch (err2) {
        unreadable.push(path);
      }
    }
    return { partials: partials, partialPaths: partialPaths, unreadable: unreadable };
  }

  /**
   * Referenzen in Templates/Partials auflösen; fehlende Namen melden.
   * Nur von seedHtmls aus erreichbare Partials – ungenutzte Dateien ignorieren.
   * @param {string[]} seedHtmls
   * @param {{ partials: Object, partialPaths: Object }} packed
   * @returns {string[]} fehlende Partial-Namen
   */
  function missingPartialRefs(seedHtmls, packed) {
    var partials = (packed && packed.partials) || {};
    var queue = [];
    var seen = Object.create(null);
    var missing = [];
    (seedHtmls || []).forEach(function (html) {
      collectPartialNames(html).forEach(function (n) {
        if (!seen[n]) {
          seen[n] = true;
          queue.push(n);
        }
      });
    });
    while (queue.length) {
      var name = queue.shift();
      if (!Object.prototype.hasOwnProperty.call(partials, name)) {
        if (missing.indexOf(name) === -1) {
          missing.push(name);
        }
        continue;
      }
      collectPartialNames(partials[name]).forEach(function (n) {
        if (!seen[n]) {
          seen[n] = true;
          queue.push(n);
        }
      });
    }
    return missing;
  }

  KBS.render = {
    page: page,
    lookup: lookup,
    buildNav: buildNav,
    loadPartials: loadPartials,
    collectPartialNames: collectPartialNames,
    missingPartialRefs: missingPartialRefs
  };
})(window.KBS);
