/**
 * KBS.pages – Seitenverwaltung (SPEC 8a Schritt 3c).
 * Anlegen, Duplizieren; spätere Schritte ergänzen Löschen/Sortieren.
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.fs || !KBS.content) {
    throw new Error('pages.js: kbs.js, fs.js und content.js zuerst laden');
  }

  function pageKey(p) {
    return p && (p._sourceId || p.id);
  }

  function sameParent(a, parent) {
    var ap = a && a.parent != null && a.parent !== '' ? String(a.parent) : '';
    var bp = parent != null && parent !== '' ? String(parent) : '';
    return ap === bp;
  }

  /**
   * order hinter den Geschwistern (Schrittweite 10).
   */
  function nextOrder(pages, parent) {
    var max = 0;
    (pages || []).forEach(function (p) {
      if (!sameParent(p, parent)) {
        return;
      }
      var o = Number(p.order) || 0;
      if (o > max) {
        max = o;
      }
    });
    return max + 10;
  }

  function slugTaken(slug, pages, exceptId) {
    var s = String(slug || '').trim();
    return (pages || []).some(function (p) {
      if (!p) {
        return false;
      }
      var id = pageKey(p);
      if (exceptId && id === exceptId) {
        return false;
      }
      return String(p.slug || '').trim() === s;
    });
  }

  /**
   * Freien Slug bilden. base schon gewünschter Wert.
   */
  function allocateSlug(base, pages, exceptId) {
    var root = String(base || '').trim() || 'seite';
    if (!slugTaken(root, pages, exceptId)) {
      return root;
    }
    var n = 2;
    while (slugTaken(root + '-' + n, pages, exceptId)) {
      n += 1;
    }
    return root + '-' + n;
  }

  /**
   * Dateiname/id aus Slug; bei Kollision -2, -3 …
   */
  function isReservedPageId(id) {
    var s = String(id || '');
    return s === 'global' || s.charAt(0) === '_';
  }

  async function allocateFileId(base) {
    var root = KBS.slugs
      ? KBS.slugs.slugifyTitle(base) || 'seite'
      : String(base || 'seite')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'seite';
    async function freeId(candidate) {
      if (isReservedPageId(candidate)) {
        return false;
      }
      return !(await KBS.fs.exists('content/pages/' + candidate + '.json'));
    }
    if (await freeId(root)) {
      return root;
    }
    var n = 2;
    while (!(await freeId(root + '-' + n))) {
      n += 1;
    }
    return root + '-' + n;
  }

  /**
   * Seitentypen, die angelegt werden dürfen (ohne _global, ohne creatable:false).
   * @returns {Promise<Array<{ type: string, label: string, schema: object }>>}
   */
  async function listCreatableTypes() {
    var types = await KBS.schema.listTypes();
    var out = [];
    for (var i = 0; i < types.length; i++) {
      var t = types[i];
      var schema;
      try {
        schema = await KBS.schema.load(t);
      } catch (err) {
        continue;
      }
      if (schema && schema.creatable === false) {
        continue;
      }
      out.push({
        type: t,
        label: (schema && schema.label) || t,
        schema: schema
      });
    }
    return out;
  }

  /**
   * Neue Seite anlegen.
   * @param {{ title: string, type: string, parent?: string|null, slug?: string, pages?: object[], schema?: object }} opts
   * @returns {Promise<object>} angelegte Seite (inkl. _sourceId)
   */
  async function create(opts) {
    opts = opts || {};
    var title = String(opts.title || '').trim();
    if (!title) {
      throw new Error('Titel fehlt.');
    }
    var type = String(opts.type || '').trim();
    if (!type) {
      throw new Error('Seitentyp fehlt.');
    }
    var schema = opts.schema;
    if (!schema) {
      schema = await KBS.schema.load(type);
    }
    if (schema && schema.creatable === false) {
      throw new Error(
        'Seiten vom Typ „' + (schema.label || type) + '“ können nicht angelegt werden.'
      );
    }

    var pages = opts.pages || (await KBS.content.listPages());
    var parent =
      opts.parent != null && opts.parent !== '' ? String(opts.parent) : null;
    if (parent) {
      var parentExists = pages.some(function (p) {
        return pageKey(p) === parent;
      });
      if (!parentExists) {
        throw new Error('Übergeordnete Seite fehlt.');
      }
    }

    var slugWish =
      opts.slug != null && String(opts.slug).trim() !== ''
        ? String(opts.slug).trim()
        : KBS.slugs
          ? KBS.slugs.slugifyTitle(title)
          : title;
    if (KBS.slugs) {
      var formatMsgs = KBS.slugs.checkFormat(slugWish);
      if (formatMsgs.length) {
        throw new Error(formatMsgs[0]);
      }
    }
    var slug = allocateSlug(slugWish, pages, null);
    if (KBS.slugs) {
      var reserved = KBS.slugs.validate(slug, {
        pages: pages,
        reservedExtra: opts.reservedExtra || []
      });
      // allocateSlug behebt Kollisionen; andere Meldungen (reserviert) bleiben
      var blocking = reserved.filter(function (m) {
        return !/bereits vergeben/.test(m);
      });
      if (blocking.length) {
        throw new Error(blocking[0]);
      }
    }

    var id = await allocateFileId(slug);
    var page = {
      id: id,
      type: type,
      title: title,
      slug: slug,
      description: '',
      parent: parent,
      order: nextOrder(pages, parent),
      inMenu: true,
      status: 'draft',
      fields: {},
      _sourceId: id
    };

    await KBS.content.savePage(page, schema, {
      pages: pages.concat([page]),
      reservedExtra: opts.reservedExtra || []
    });
    return page;
  }

  /**
   * Seite duplizieren (Inhalte inkl. Medien-Verweise, Dateien unberührt).
   * @param {object} source
   * @param {{ pages?: object[], reservedExtra?: string[] }} [opts]
   * @returns {Promise<object>}
   */
  async function duplicate(source, opts) {
    opts = opts || {};
    if (!source || typeof source !== 'object') {
      throw new Error('Seite fehlt.');
    }
    var srcId = pageKey(source);
    if (!srcId) {
      throw new Error('Seiten-ID fehlt.');
    }
    var fresh = await KBS.content.loadPage(srcId);
    if (fresh._damaged) {
      throw new Error('Beschädigte Seiten können nicht dupliziert werden.');
    }

    var schema;
    try {
      schema = await KBS.schema.load(fresh.type);
    } catch (err) {
      throw new Error('Schema „' + fresh.type + '“ fehlt.');
    }
    if (schema && schema.creatable === false) {
      throw new Error(
        'Seiten vom Typ „' +
          (schema.label || fresh.type) +
          '“ können nicht dupliziert werden.'
      );
    }

    var pages = opts.pages || (await KBS.content.listPages());
    var baseTitle = fresh.title || srcId;
    var title = 'Kopie von ' + baseTitle;
    var slugBase = String(fresh.slug || srcId).trim() || 'seite';
    if (/-kopie(-\d+)?$/.test(slugBase)) {
      slugBase = slugBase.replace(/-kopie(-\d+)?$/, '');
    }
    var slug = allocateSlug(slugBase + '-kopie', pages, null);
    var id = await allocateFileId(slug);

    // Alle Schlüssel der Vorlage, nur id/title/slug/status/order ändern
    var page = {};
    Object.keys(fresh).forEach(function (k) {
      if (k.charAt(0) === '_') {
        return;
      }
      page[k] = fresh[k];
    });
    if (page.fields && typeof page.fields === 'object') {
      page.fields = JSON.parse(JSON.stringify(page.fields));
    }
    page.id = id;
    page.title = title;
    page.slug = slug;
    page.status = 'draft';
    page.order = nextOrder(pages, page.parent);
    page._sourceId = id;

    await KBS.content.savePage(page, schema, {
      pages: pages.concat([page]),
      reservedExtra: opts.reservedExtra || []
    });
    return page;
  }

  function trashStamp() {
    var d = new Date();
    function z(n) {
      return n < 10 ? '0' + n : String(n);
    }
    return (
      d.getFullYear() +
      z(d.getMonth() + 1) +
      z(d.getDate()) +
      '-' +
      z(d.getHours()) +
      z(d.getMinutes()) +
      z(d.getSeconds())
    );
  }

  function childPages(pages, parentId) {
    var pid = String(parentId);
    return (pages || []).filter(function (p) {
      return p && p.parent != null && p.parent !== '' && String(p.parent) === pid;
    });
  }

  /**
   * Seiten, die per reference oder link.page auf targetId zeigen.
   * @returns {object[]}
   */
  function findReferrers(targetId, pages, schemas) {
    var tid = String(targetId || '');
    if (!tid) {
      return [];
    }
    var out = [];
    (pages || []).forEach(function (p) {
      if (!p || pageKey(p) === tid || p._damaged) {
        return;
      }
      var schema = schemas && p.type ? schemas[p.type] : null;
      if (pageReferencesTarget(p, tid, schema)) {
        out.push(p);
      }
    });
    return out;
  }

  function pageReferencesTarget(page, targetId, schema) {
    var fields = (page && page.fields) || {};
    if (schema && KBS.schema) {
      var map = KBS.schema.fieldMap(schema);
      return Object.keys(map).some(function (id) {
        return fieldValueRefs(map[id], fields[id], targetId);
      });
    }
    return Object.keys(fields).some(function (id) {
      return valueMightRef(fields[id], targetId);
    });
  }

  function fieldValueRefs(field, value, targetId) {
    if (!field) {
      return false;
    }
    if (field.type === 'reference') {
      if (field.multiple) {
        return Array.isArray(value) && value.indexOf(targetId) !== -1;
      }
      return value === targetId;
    }
    if (field.type === 'link') {
      return !!(value && typeof value === 'object' && value.page === targetId);
    }
    if (field.type === 'repeater' && Array.isArray(value)) {
      return value.some(function (item) {
        if (!item || typeof item !== 'object') {
          return false;
        }
        return (field.fields || []).some(function (sub) {
          return fieldValueRefs(sub, item[sub.id], targetId);
        });
      });
    }
    return false;
  }

  function valueMightRef(value, targetId) {
    if (value === targetId) {
      return true;
    }
    if (Array.isArray(value)) {
      return value.some(function (v) {
        return v === targetId || valueMightRef(v, targetId);
      });
    }
    if (value && typeof value === 'object') {
      if (value.page === targetId) {
        return true;
      }
      return Object.keys(value).some(function (k) {
        return valueMightRef(value[k], targetId);
      });
    }
    return false;
  }

  /**
   * @returns {{ ok: boolean, reason?: string }}
   */
  function canDelete(page, pages) {
    if (!page) {
      return { ok: false, reason: 'Seite fehlt.' };
    }
    if (String(page.slug || '').trim() === 'index') {
      return { ok: false, reason: 'Die Startseite kann nicht gelöscht werden.' };
    }
    var id = pageKey(page);
    var kids = childPages(pages, id);
    if (kids.length) {
      return {
        ok: false,
        reason:
          'Diese Seite hat Unterseiten. Bitte verschieben oder löschen Sie die Unterseiten zuerst.'
      };
    }
    return { ok: true };
  }

  /**
   * Seite in den Papierkorb verschieben (content/_trash/).
   * @param {object} page
   * @param {{ pages?: object[] }} [opts]
   * @returns {Promise<{ trashPath: string }>}
   */
  async function moveToTrash(page, opts) {
    opts = opts || {};
    var pages = opts.pages || (await KBS.content.listPages());
    var check = canDelete(page, pages);
    if (!check.ok) {
      throw new Error(check.reason);
    }
    var srcId = pageKey(page);
    if (!srcId) {
      throw new Error('Seiten-ID fehlt.');
    }
    var fromPath = 'content/pages/' + srcId + '.json';
    if (!(await KBS.fs.exists(fromPath))) {
      throw new Error('Seitendatei fehlt.');
    }
    await KBS.fs.ensureDir('content/_trash');
    var stamp = trashStamp();
    var trashName = srcId + '-' + stamp + '.json';
    var toPath = 'content/_trash/' + trashName;
    var n = 2;
    while (await KBS.fs.exists(toPath)) {
      trashName = srcId + '-' + stamp + '-' + n + '.json';
      toPath = 'content/_trash/' + trashName;
      n += 1;
    }
    await KBS.fs.moveFile(fromPath, toPath);
    return { trashPath: toPath, fileName: trashName };
  }

  /**
   * @returns {Promise<Array<{ fileName: string, path: string, page: object }>>}
   */
  async function listTrash() {
    if (!(await KBS.fs.exists('content/_trash'))) {
      return [];
    }
    var entries = await KBS.fs.list('content/_trash');
    var out = [];
    for (var i = 0; i < entries.length; i++) {
      var e = entries[i];
      if (e.kind !== 'file' || e.name.slice(-5) !== '.json') {
        continue;
      }
      var path = 'content/_trash/' + e.name;
      var data;
      try {
        data = await KBS.fs.readJSON(path);
      } catch (err) {
        data = { title: e.name, _damaged: true };
      }
      out.push({ fileName: e.name, path: path, page: data || {} });
    }
    out.sort(function (a, b) {
      return String(a.fileName).localeCompare(String(b.fileName));
    });
    return out;
  }

  /**
   * Seite aus dem Papierkorb wiederherstellen (als Entwurf).
   * @param {string} fileName Dateiname in content/_trash/
   * @param {{ pages?: object[], reservedExtra?: string[] }} [opts]
   */
  async function restoreFromTrash(fileName, opts) {
    opts = opts || {};
    if (!fileName) {
      throw new Error('Papierkorb-Datei fehlt.');
    }
    var path = 'content/_trash/' + fileName;
    if (!(await KBS.fs.exists(path))) {
      throw new Error('Eintrag nicht im Papierkorb.');
    }
    var data = await KBS.fs.readJSON(path);
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      throw new Error('Papierkorb-Datei ist ungültig.');
    }
    if (
      !data.fields ||
      typeof data.fields !== 'object' ||
      Array.isArray(data.fields)
    ) {
      throw new Error(
        'Papierkorb-Eintrag ist beschädigt (fields). Die Datei bleibt im Papierkorb.'
      );
    }
    var pages = opts.pages || (await KBS.content.listPages());
    var baseId =
      data.id && typeof data.id === 'string'
        ? data.id
        : String(fileName).replace(/\.json$/i, '').replace(/-\d{8}-\d{6}(-\d+)?$/, '');
    var id = await allocateFileId(baseId);
    var slugWish = String(data.slug || baseId).trim() || 'seite';
    var slug = allocateSlug(slugWish, pages, null);
    if (KBS.slugs) {
      var blocking = KBS.slugs
        .validate(slug, {
          pages: pages,
          reservedExtra: opts.reservedExtra || []
        })
        .filter(function (m) {
          return !/bereits vergeben/.test(m);
        });
      if (blocking.length) {
        slug = allocateSlug(slugWish + '-w', pages, null);
      }
    }

    var parentMissing = false;
    var parent =
      data.parent == null || data.parent === '' ? null : String(data.parent);
    if (
      parent &&
      !pages.some(function (p) {
        return pageKey(p) === parent;
      })
    ) {
      parent = null;
      parentMissing = true;
    }

    var page = {};
    Object.keys(data).forEach(function (k) {
      if (k.charAt(0) === '_') {
        return;
      }
      page[k] = data[k];
    });
    page.id = id;
    page.slug = slug;
    page.status = 'draft';
    page.parent = parent;
    page.order = nextOrder(pages, parent);
    page._sourceId = id;

    var schema = { groups: [] };
    if (page.type) {
      try {
        schema = await KBS.schema.load(page.type);
      } catch (err) {
        /* Speichern trotzdem */
      }
    }
    await KBS.content.savePage(page, schema, {
      pages: pages.concat([page]),
      reservedExtra: opts.reservedExtra || []
    });
    await KBS.fs.removeFile(path);
    if (parentMissing) {
      page._parentMissing = true;
    }
    return page;
  }

  /**
   * Nachfahren einer Seite (für Zyklus-Prüfung).
   */
  function descendantIds(pages, rootId) {
    var out = Object.create(null);
    var root = String(rootId);
    function walk(pid) {
      (pages || []).forEach(function (p) {
        if (!p || p.parent == null || p.parent === '') {
          return;
        }
        if (String(p.parent) !== String(pid)) {
          return;
        }
        var id = pageKey(p);
        if (!id || out[id]) {
          return;
        }
        out[id] = true;
        walk(id);
      });
    }
    walk(root);
    return out;
  }

  /**
   * Erlaubte Eltern für die Auswahl (kein Selbst, keine Nachfahren).
   * @returns {Array<{ id: string, title: string }>}
   */
  function allowedParents(pageId, pages) {
    var id = String(pageId);
    var banned = descendantIds(pages, id);
    banned[id] = true;
    var out = [];
    (pages || []).forEach(function (p) {
      var pid = pageKey(p);
      if (!pid || banned[pid] || p._damaged) {
        return;
      }
      out.push({ id: pid, title: p.title || pid });
    });
    out.sort(function (a, b) {
      return String(a.title).localeCompare(String(b.title), 'de');
    });
    return out;
  }

  /**
   * Nur order schreiben – ohne normalizeFieldsForSave (S4).
   * Fehlt das Schema, darf order trotzdem geschrieben werden (SPEC v0.13).
   */
  async function writeOrderOnly(fileId, newOrder) {
    var fresh = await KBS.content.loadPage(fileId);
    if (fresh._damaged) {
      return null;
    }
    if (!fresh.fields || typeof fresh.fields !== 'object' || Array.isArray(fresh.fields)) {
      return null;
    }
    fresh.order = newOrder;
    var payload = {};
    Object.keys(fresh).forEach(function (k) {
      if (k.charAt(0) === '_') {
        return;
      }
      payload[k] = fresh[k];
    });
    await KBS.fs.writeJSON('content/pages/' + fileId + '.json', payload);
    return fresh;
  }

  /**
   * Geschwister neu nummerieren (10, 20, 30 …) und schreiben.
   * @returns {Promise<Array<{ id: string, order: number }>>}
   */
  async function renumberSiblings(parent, pages) {
    var siblings = (pages || [])
      .filter(function (p) {
        return sameParent(p, parent) && !p._damaged;
      })
      .slice()
      .sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
    var updates = [];
    for (var i = 0; i < siblings.length; i++) {
      var id = pageKey(siblings[i]);
      var order = (i + 1) * 10;
      siblings[i].order = order;
      var written = await writeOrderOnly(id, order);
      if (!written) {
        throw new Error(
          'Sortieren abgebrochen: „' + id + '“ konnte nicht geschrieben werden.'
        );
      }
      updates.push({ id: id, order: order });
    }
    return updates;
  }

  /**
   * Seite unter Geschwistern nach oben/unten (schreibt sofort).
   * @param {string} pageId
   * @param {'up'|'down'} direction
   * @param {{ pages?: object[] }} [opts]
   */
  async function moveSibling(pageId, direction, opts) {
    opts = opts || {};
    var pages = opts.pages || (await KBS.content.listPages());
    var page = pages.filter(function (p) {
      return pageKey(p) === pageId;
    })[0];
    if (!page) {
      throw new Error('Seite nicht gefunden.');
    }
    var levelAll = pages.filter(function (p) {
      return sameParent(p, page.parent);
    });
    if (
      levelAll.some(function (p) {
        return p && p._damaged;
      })
    ) {
      throw new Error(
        'In dieser Ebene liegt eine beschädigte Datei. Sortieren ist gesperrt.'
      );
    }
    var siblings = levelAll
      .slice()
      .sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
    var idx = -1;
    for (var i = 0; i < siblings.length; i++) {
      if (pageKey(siblings[i]) === pageId) {
        idx = i;
        break;
      }
    }
    if (idx < 0) {
      throw new Error('Seite nicht unter den Geschwistern.');
    }
    var target = direction === 'up' ? idx - 1 : idx + 1;
    if (target < 0 || target >= siblings.length) {
      return { updates: [], moved: false };
    }
    var tmp = siblings[idx];
    siblings[idx] = siblings[target];
    siblings[target] = tmp;
    siblings.forEach(function (s, i) {
      s.order = (i + 1) * 10;
    });
    var updates = [];
    for (var j = 0; j < siblings.length; j++) {
      var sid = pageKey(siblings[j]);
      var order = siblings[j].order;
      var written = await writeOrderOnly(sid, order);
      if (!written) {
        throw new Error(
          'Sortieren abgebrochen: „' + sid + '“ konnte nicht geschrieben werden.'
        );
      }
      updates.push({ id: sid, order: order });
    }
    return { updates: updates, moved: true, parent: page.parent };
  }

  KBS.pages = {
    listCreatableTypes: listCreatableTypes,
    create: create,
    duplicate: duplicate,
    canDelete: canDelete,
    findReferrers: findReferrers,
    moveToTrash: moveToTrash,
    listTrash: listTrash,
    restoreFromTrash: restoreFromTrash,
    allowedParents: allowedParents,
    moveSibling: moveSibling,
    renumberSiblings: renumberSiblings,
    descendantIds: descendantIds,
    /** Dieselbe Abfrage wie Renderer/Export (SPEC 7.2). */
    query: function (opts) {
      if (!KBS.render || typeof KBS.render.queryPages !== 'function') {
        throw new Error('KBS.pages.query: render.js zuerst laden');
      }
      return KBS.render.queryPages(opts);
    },
    _nextOrder: nextOrder,
    _allocateSlug: allocateSlug,
    _allocateFileId: allocateFileId
  };
})(typeof window !== 'undefined' ? window.KBS : null);
