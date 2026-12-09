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

  function getFromScopes(key, ctx) {
    // Repeater: nur oberster Scope (kein Rückgriff auf Seitenfelder)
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

  function findPageById(pages, id) {
    for (var i = 0; i < (pages || []).length; i++) {
      if (pages[i] && pages[i].id === id) {
        return pages[i];
      }
    }
    return null;
  }

  function warnRefOnce(ctx, id, message) {
    if (!ctx.refWarn) {
      ctx.refWarn = Object.create(null);
    }
    if (ctx.refWarn[id]) {
      return;
    }
    ctx.refWarn[id] = true;
    ctx.warnings.push(message);
  }

  /**
   * Eine Ebene: reference-ID → Meta/Feld der Zielseite (SPEC 7.3).
   * Entwurf → leer + Warnung; fehlend → leer + Warnung (Export blockiert später).
   */
  function resolveReferenceProp(baseVal, prop, ctx) {
    if (Array.isArray(baseVal)) {
      return undefined;
    }
    if (typeof baseVal !== 'string' || !baseVal.trim()) {
      return undefined;
    }
    var id = baseVal.trim();
    var page = findPageById(ctx.pages, id);
    if (!page) {
      warnRefOnce(
        ctx,
        id,
        'Verweisziel „' + id + '“ fehlt (keine Seite mit dieser ID).'
      );
      return undefined;
    }
    if (page.status !== 'published') {
      warnRefOnce(
        ctx,
        id,
        'Verweisziel „' +
          (page.title || id) +
          '“ ist Entwurf und fehlt in der Ausgabe.'
      );
      return undefined;
    }
    if (
      prop === 'title' ||
      prop === 'slug' ||
      prop === 'description' ||
      prop === 'id' ||
      prop === 'type'
    ) {
      return page[prop];
    }
    if (prop === 'url') {
      return ctx.fromPage
        ? KBS.paths.pageUrl(ctx.fromPage, page)
        : KBS.paths.pageUrl(page, page);
    }
    var fields = page.fields || {};
    if (Object.prototype.hasOwnProperty.call(fields, prop)) {
      return fields[prop];
    }
    return undefined;
  }

  /**
   * link-Objekt → .url / .label / .target (SPEC 7.3, K1).
   * {page}: Seiten-URL wie data-link; Entwurf/fehlend → leer + Warnung.
   * {url}: Adresse unverändert nach sicherer-URL-Prüfung.
   */
  function isLinkObject(val) {
    return (
      val &&
      typeof val === 'object' &&
      !Array.isArray(val) &&
      (Object.prototype.hasOwnProperty.call(val, 'page') ||
        Object.prototype.hasOwnProperty.call(val, 'url'))
    );
  }

  function resolveLinkProp(baseVal, prop, ctx) {
    if (!isLinkObject(baseVal)) {
      return undefined;
    }
    if (prop === 'label') {
      return baseVal.label != null ? String(baseVal.label) : '';
    }
    if (prop === 'target') {
      return baseVal.newTab ? '_blank' : '';
    }
    if (prop !== 'url') {
      return undefined;
    }
    var pageId =
      typeof baseVal.page === 'string' ? baseVal.page.trim() : '';
    var rawUrl =
      typeof baseVal.url === 'string' ? baseVal.url.trim() : '';
    if (pageId) {
      var page = findPageById(ctx.pages, pageId);
      if (!page) {
        warnRefOnce(
          ctx,
          pageId,
          'Verweisziel „' + pageId + '“ fehlt (keine Seite mit dieser ID).'
        );
        return undefined;
      }
      if (page.status !== 'published') {
        warnRefOnce(
          ctx,
          pageId,
          'Verweisziel „' +
            (page.title || pageId) +
            '“ ist Entwurf und fehlt in der Ausgabe.'
        );
        return undefined;
      }
      return ctx.fromPage
        ? KBS.paths.pageUrl(ctx.fromPage, page)
        : KBS.paths.pageUrl(page, page);
    }
    if (rawUrl) {
      var safe = KBS.paths.sanitizeSafeUrl(rawUrl, ctx.warnings);
      return safe == null ? undefined : safe;
    }
    return undefined;
  }

  /**
   * Wert auflösen. In Repeatern (scopes.length > 1) kein Rückgriff auf Seitenfelder.
   * Prefixe global./site./page.: nur eigene Schlüssel (kein Prototype).
   * Punktnotation über reference: eine Ebene (auch in Listen-Einträgen).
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
      if (Object.prototype.hasOwnProperty.call(ctx.page, pk)) {
        return ctx.page[pk];
      }
      if (
        ctx.pageFields &&
        Object.prototype.hasOwnProperty.call(ctx.pageFields, pk)
      ) {
        return ctx.pageFields[pk];
      }
      return undefined;
    }
    if (key.indexOf('site.') === 0) {
      var sk = key.slice(5);
      return Object.prototype.hasOwnProperty.call(ctx.site, sk) ? ctx.site[sk] : undefined;
    }
    if (key.indexOf('global.') === 0) {
      var gk = key.slice(7);
      return Object.prototype.hasOwnProperty.call(ctx.global, gk) ? ctx.global[gk] : undefined;
    }

    // Punktnotation über Verweis oder link (eine Ebene), auch innerhalb von Listen
    var dot = key.indexOf('.');
    if (dot > 0) {
      var base = key.slice(0, dot);
      var prop = key.slice(dot + 1);
      if (prop.indexOf('.') !== -1) {
        return undefined;
      }
      var baseVal = getFromScopes(base, ctx);
      if (isLinkObject(baseVal)) {
        return resolveLinkProp(baseVal, prop, ctx);
      }
      return resolveReferenceProp(baseVal, prop, ctx);
    }

    return getFromScopes(key, ctx);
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

  var SOFT_MAX = 500;

  /** Listen-Eintrag aus Seite (SPEC 7.2 pages). */
  function pageEntry(page, fromPage) {
    var entry = {};
    var fields = (page && page.fields) || {};
    Object.keys(fields).forEach(function (k) {
      entry[k] = fields[k];
    });
    entry.id = page.id;
    entry.title = page.title;
    entry.slug = page.slug;
    entry.description = page.description;
    entry.url = fromPage ? KBS.paths.pageUrl(fromPage, page) : KBS.paths.pageUrl(page, page);
    entry.current = fromPage && page.id === fromPage.id ? 'page' : '';
    return entry;
  }

  function fieldValueOnPage(page, name) {
    if (!page || !name) {
      return undefined;
    }
    if (
      name === 'id' ||
      name === 'title' ||
      name === 'slug' ||
      name === 'description' ||
      name === 'type' ||
      name === 'status' ||
      name === 'order'
    ) {
      return page[name];
    }
    var fields = page.fields || {};
    if (Object.prototype.hasOwnProperty.call(fields, name)) {
      return fields[name];
    }
    return undefined;
  }

  function whereContains(left, right) {
    if (Array.isArray(left)) {
      return left.some(function (v) {
        return String(v) === String(right);
      });
    }
    if (left == null || left === '') {
      return false;
    }
    return String(left) === String(right);
  }

  /**
   * Rechte Seite von data-where: 'literal' oder Lookup-Schlüssel (C3).
   * @returns {{ ok: boolean, value: *, literal: boolean }}
   */
  function resolveWhereRight(rightExpr, lookupFn, warnOpts) {
    var raw = String(rightExpr == null ? '' : rightExpr).trim();
    if (
      raw.length >= 2 &&
      raw.charAt(0) === "'" &&
      raw.charAt(raw.length - 1) === "'"
    ) {
      return { ok: true, value: raw.slice(1, -1), literal: true };
    }
    var right =
      typeof lookupFn === 'function' ? lookupFn(raw) : undefined;
    if (right === undefined || right === null || right === '') {
      if (warnOpts && warnOpts.warnings && !warnOpts._warned) {
        warnOpts._warned = true;
        var path = warnOpts.templatePath ? String(warnOpts.templatePath) + ': ' : '';
        var attr = warnOpts.whereAttr || 'data-where';
        var full = warnOpts.whereStr ? attr + '="' + warnOpts.whereStr + '"' : attr;
        warnOpts.warnings.push(
          path +
            full +
            ': Schlüssel „' +
            raw +
            '“ konnte nicht aufgelöst werden (unbekannt oder leer).'
        );
      }
      return { ok: false, value: undefined, literal: false };
    }
    return { ok: true, value: right, literal: false };
  }

  function matchWhere(page, whereStr, lookupFn, warnOpts) {
    var m = String(whereStr || '').match(
      /^\s*([A-Za-z0-9_.-]+)\s*(~=|!=|=)\s*(.+?)\s*$/
    );
    if (!m) {
      return false;
    }
    var leftName = m[1];
    var op = m[2];
    var rightExpr = m[3];
    var left = fieldValueOnPage(page, leftName);
    var rightRes = resolveWhereRight(rightExpr, lookupFn, warnOpts);
    if (!rightRes.ok) {
      return false;
    }
    var right = rightRes.value;
    if (op === '=') {
      if (left == null || left === '') {
        return false;
      }
      return String(left) === String(right);
    }
    if (op === '!=') {
      if (left == null || left === '') {
        return true;
      }
      return String(left) !== String(right);
    }
    // ~=
    if (left == null || left === '') {
      return false;
    }
    return whereContains(left, right);
  }

  /** Filterattribute von data-repeat/count/if="pages" (eine Stelle). */
  function pagesAttrsFromElement(element) {
    if (!element || !element.getAttribute) {
      return {};
    }
    return {
      type: element.getAttribute('data-type') || '',
      where: element.getAttribute('data-where') || '',
      sort: element.getAttribute('data-sort') || '',
      limit: element.getAttribute('data-limit'),
      offset: element.getAttribute('data-offset'),
      exclude: element.getAttribute('data-exclude') || ''
    };
  }

  function queryPagesFromElement(element, context) {
    var attrs = pagesAttrsFromElement(element);
    return queryPages({
      pages: context.pages,
      fromPage: context.fromPage,
      type: attrs.type || undefined,
      where: attrs.where || undefined,
      sort: attrs.sort || undefined,
      limit: attrs.limit,
      offset: attrs.offset,
      exclude: attrs.exclude || undefined,
      lookup: context.lookup,
      warnings: context.warnings,
      templatePath: context.templatePath,
      whereAttr: 'data-where'
    });
  }

  /**
   * data-if="pages": wahr, wenn die Liste wie ausgegeben ≥1 Eintrag hätte (K2).
   * Offset zählt; Limit ignorieren, außer data-limit="0" → falsch.
   * (data-count bleibt: Anzahl ohne Offset/Limit.)
   */
  function pagesHasHits(element, context) {
    var attrs = pagesAttrsFromElement(element);
    if (attrs.limit != null && attrs.limit !== '') {
      var lim = Number(attrs.limit);
      if (isFinite(lim) && lim === 0) {
        return false;
      }
    }
    var q = queryPages({
      pages: context.pages,
      fromPage: context.fromPage,
      type: attrs.type || undefined,
      where: attrs.where || undefined,
      exclude: attrs.exclude || undefined,
      offset: attrs.offset,
      lookup: context.lookup,
      warnings: context.warnings,
      templatePath: context.templatePath,
      whereAttr: 'data-where'
    });
    return q.items.length > 0;
  }

  function compareSortValues(a, b, descending) {
    var aMissing = a == null || a === '' || (typeof a === 'number' && isNaN(a));
    var bMissing = b == null || b === '' || (typeof b === 'number' && isNaN(b));
    if (aMissing && bMissing) {
      return 0;
    }
    if (aMissing) {
      return 1;
    }
    if (bMissing) {
      return -1;
    }
    var av = a;
    var bv = b;
    if (typeof a === 'string' && typeof b === 'string') {
      var cmp = a < b ? -1 : a > b ? 1 : 0;
      return descending ? -cmp : cmp;
    }
    if (typeof a === 'number' && typeof b === 'number') {
      return descending ? bv - av : av - bv;
    }
    av = String(a);
    bv = String(b);
    var c = av < bv ? -1 : av > bv ? 1 : 0;
    return descending ? -c : c;
  }

  /**
   * Einheitliche Seitenabfrage für data-repeat="pages" / data-count (SPEC 7.2).
   * @returns {{ items: object[], count: number }}
   */
  function queryPages(opts) {
    opts = opts || {};
    var pages = opts.pages || [];
    var fromPage = opts.fromPage || null;
    var warnings = opts.warnings || [];
    var lookupFn = opts.lookup;

    var list = pages.filter(function (p) {
      return p && p.status === 'published';
    });

    if (opts.type) {
      list = list.filter(function (p) {
        return p.type === opts.type;
      });
    }

    if (opts.exclude === 'self' && fromPage && fromPage.id) {
      list = list.filter(function (p) {
        return p.id !== fromPage.id;
      });
    }

    if (opts.where) {
      var whereWarn = {
        warnings: warnings,
        templatePath: opts.templatePath || '',
        whereAttr: opts.whereAttr || 'data-where',
        whereStr: opts.where,
        _warned: false
      };
      var rightProbe = String(opts.where).match(
        /^\s*([A-Za-z0-9_.-]+)\s*(~=|!=|=)\s*(.+?)\s*$/
      );
      if (rightProbe) {
        var rightCheck = resolveWhereRight(rightProbe[3], lookupFn, whereWarn);
        if (!rightCheck.ok) {
          list = [];
        } else {
          list = list.filter(function (p) {
            return matchWhere(p, opts.where, lookupFn, whereWarn);
          });
        }
      } else {
        list = [];
      }
    }

    if (opts.sort) {
      var keys = String(opts.sort)
        .split(',')
        .map(function (s) {
          return s.trim();
        })
        .filter(Boolean);
      list.sort(function (pa, pb) {
        for (var i = 0; i < keys.length; i++) {
          var raw = keys[i];
          var desc = raw.charAt(0) === '-';
          var name = desc ? raw.slice(1) : raw;
          var cmp = compareSortValues(
            fieldValueOnPage(pa, name),
            fieldValueOnPage(pb, name),
            desc
          );
          if (cmp !== 0) {
            return cmp;
          }
        }
        return 0;
      });
    }

    if (list.length > SOFT_MAX) {
      warnings.push(
        'Seitenliste: mehr als ' + SOFT_MAX + ' Treffer – Liste gekürzt.'
      );
      list = list.slice(0, SOFT_MAX);
    }

    var count = list.length;
    var offset = opts.offset != null ? Number(opts.offset) : 0;
    if (!isFinite(offset) || offset < 0) {
      offset = 0;
    }
    var sliced = list.slice(offset);
    if (opts.limit != null && opts.limit !== '') {
      var lim = Number(opts.limit);
      if (isFinite(lim) && lim >= 0) {
        sliced = sliced.slice(0, lim);
      }
    }

    return {
      items: sliced.map(function (p) {
        return pageEntry(p, fromPage);
      }),
      count: count
    };
  }

  /**
   * Mehrfach-reference / ID-Liste → Einträge veröffentlichter Seiten.
   * Entwürfe entfallen mit gebündelter Warnung je Ziel.
   */
  function resolvePageIdList(ids, pages, fromPage, warnings) {
    var byId = Object.create(null);
    (pages || []).forEach(function (p) {
      if (p && p.id) {
        byId[p.id] = p;
      }
    });
    var items = [];
    var warned = Object.create(null);
    (ids || []).forEach(function (id) {
      if (typeof id !== 'string' || !id) {
        return;
      }
      var p = byId[id];
      if (!p) {
        if (!warned[id]) {
          warned[id] = true;
          warnings.push(
            'Verweisziel „' + id + '“ fehlt (keine Seite mit dieser ID).'
          );
        }
        return;
      }
      if (p.status !== 'published') {
        if (!warned[id]) {
          warned[id] = true;
          warnings.push(
            'Verweisziel „' +
              (p.title || id) +
              '“ ist Entwurf und fehlt in der Ausgabe.'
          );
        }
        return;
      }
      items.push(pageEntry(p, fromPage));
    });
    return items;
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
      pageFields: pageData.fields || {},
      site: site,
      global: gFields,
      partials: partials,
      partialPaths: partialPaths,
      templatePath: templatePath,
      outputPath: outputPath,
      pages: pages,
      fromPage: pageData,
      scopes: [pageData.fields || {}],
      warnings: warnings,
      repeatDepth: 0,
      /** @type {Array<{ kind: string, key: string }>} */
      repeatStack: [],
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
    pageEntry: pageEntry,
    queryPages: queryPages,
    resolvePageIdList: resolvePageIdList,
    pagesAttrsFromElement: pagesAttrsFromElement,
    queryPagesFromElement: queryPagesFromElement,
    pagesHasHits: pagesHasHits,
    loadPartials: loadPartials,
    collectPartialNames: collectPartialNames,
    missingPartialRefs: missingPartialRefs
  };
})(window.KBS);
