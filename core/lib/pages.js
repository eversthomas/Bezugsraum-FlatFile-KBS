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
  async function allocateFileId(base) {
    var root = KBS.slugs
      ? KBS.slugs.slugifyTitle(base) || 'seite'
      : String(base || 'seite')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '') || 'seite';
    if (!(await KBS.fs.exists('content/pages/' + root + '.json'))) {
      return root;
    }
    var n = 2;
    while (await KBS.fs.exists('content/pages/' + root + '-' + n + '.json')) {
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
    // Frisch von Disk, damit das Formular nicht Voraussetzung ist
    var fresh = await KBS.content.loadPage(srcId);
    if (fresh._damaged) {
      throw new Error('Beschädigte Seiten können nicht dupliziert werden.');
    }

    var pages = opts.pages || (await KBS.content.listPages());
    var baseTitle = fresh.title || srcId;
    var title = 'Kopie von ' + baseTitle;
    var slugBase = String(fresh.slug || srcId).trim() || 'seite';
    if (/-kopie(-\d+)?$/.test(slugBase)) {
      slugBase = slugBase.replace(/-kopie(-\d+)?$/, '');
    }
    var slugWish = slugBase + '-kopie';
    var slug = allocateSlug(slugWish, pages, null);

    var schema;
    try {
      schema = await KBS.schema.load(fresh.type);
    } catch (err) {
      throw new Error('Schema „' + fresh.type + '“ fehlt.');
    }

    var id = await allocateFileId(slug);
    var fields = {};
    if (fresh.fields && typeof fresh.fields === 'object' && !Array.isArray(fresh.fields)) {
      fields = JSON.parse(JSON.stringify(fresh.fields));
    }

    var page = {
      id: id,
      type: fresh.type,
      title: title,
      slug: slug,
      description: fresh.description == null ? '' : fresh.description,
      parent: fresh.parent == null || fresh.parent === '' ? null : fresh.parent,
      order: nextOrder(pages, fresh.parent),
      inMenu: fresh.inMenu !== false,
      status: 'draft',
      fields: fields,
      _sourceId: id
    };

    await KBS.content.savePage(page, schema, {
      pages: pages.concat([page]),
      reservedExtra: opts.reservedExtra || []
    });
    return page;
  }

  KBS.pages = {
    listCreatableTypes: listCreatableTypes,
    create: create,
    duplicate: duplicate,
    // für Tests / Sortierung später
    _nextOrder: nextOrder,
    _allocateSlug: allocateSlug,
    _allocateFileId: allocateFileId
  };
})(typeof window !== 'undefined' ? window.KBS : null);
