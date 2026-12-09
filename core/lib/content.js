/**
 * KBS.content – Inhalte lesen, schreiben, gegen Schema prüfen (SPEC 6, 8a).
 * Speichern trotz Validierungsfehlern ist erlaubt; Fehler werden nur gemeldet.
 * Prüfregeln kommen aus KBS.validators (lib), nicht aus Admin-Feldtypen.
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.fs) {
    throw new Error('KBS.content: Bitte kbs.js und fs.js zuerst laden');
  }
  if (!KBS.validators) {
    throw new Error('KBS.content: Bitte validators.js zuerst laden');
  }

  function pushError(errors, path, message) {
    errors.push({ path: path, message: message });
  }

  function isPublished(page) {
    return page && page.status === 'published';
  }

  /**
   * Schema-Felder gegen Inhaltswerte prüfen.
   * @returns {{ errors: Array<{path,message}>, orphans: string[] }}
   */
  function validateFields(fields, schema) {
    fields = fields && typeof fields === 'object' ? fields : {};
    var errors = [];
    var map = KBS.schema.fieldMap(schema);
    var known = Object.keys(map);
    var seenMsg = Object.create(null);

    known.forEach(function (id) {
      var field = map[id];
      var value = Object.prototype.hasOwnProperty.call(fields, id)
        ? fields[id]
        : undefined;
      var path = 'fields.' + id;
      var msgs = KBS.validators.validate(field, value);
      msgs.forEach(function (msg) {
        if (!msg) {
          return;
        }
        var key = path + '\0' + msg;
        if (seenMsg[key]) {
          return;
        }
        seenMsg[key] = true;
        pushError(errors, path, String(msg));
      });
    });

    var orphans = Object.keys(fields).filter(function (id) {
      return known.indexOf(id) === -1;
    });

    return { errors: errors, orphans: orphans };
  }

  /**
   * reference / link.page: fehlendes Ziel oder falscher Typ blockieren
   * bei veröffentlichter Quellseite (SPEC 8). Entwurf-Ziele nicht.
   */
  function validateReferences(page, schema, pages) {
    var errors = [];
    if (!isPublished(page) || !schema) {
      return errors;
    }
    var byId = Object.create(null);
    (pages || []).forEach(function (p) {
      if (p && p.id && !p._damaged) {
        byId[p.id] = p;
      }
    });
    var map = KBS.schema.fieldMap(schema);

    function checkIds(field, ids, pathPrefix) {
      (ids || []).forEach(function (rid, idx) {
        if (typeof rid !== 'string' || !rid.trim()) {
          return;
        }
        var path =
          pathPrefix +
          (field.multiple ? '[' + idx + ']' : '');
        var target = byId[rid];
        var label = field.label || field.id;
        if (!target) {
          pushError(
            errors,
            path,
            '„' + label + '“: Zielseite „' + rid + '“ fehlt.'
          );
          return;
        }
        if (
          field.targetType &&
          target.type &&
          target.type !== field.targetType
        ) {
          pushError(
            errors,
            path,
            '„' +
              label +
              '“: Ziel „' +
              (target.title || rid) +
              '“ hat den Typ „' +
              target.type +
              '“, erwartet wird „' +
              field.targetType +
              '“.'
          );
        }
      });
    }

    function walkField(field, value, path) {
      if (!field) {
        return;
      }
      if (field.type === 'reference') {
        var ids = field.multiple
          ? Array.isArray(value)
            ? value
            : []
          : typeof value === 'string' && value
            ? [value]
            : [];
        checkIds(field, ids, path);
        return;
      }
      if (field.type === 'link' && value && typeof value === 'object') {
        if (typeof value.page === 'string' && value.page.trim()) {
          checkIds(
            {
              id: field.id,
              label: field.label || field.id,
              targetType: null,
              multiple: false
            },
            [value.page],
            path + '.page'
          );
        }
        return;
      }
      if (field.type === 'repeater' && Array.isArray(value)) {
        value.forEach(function (item, i) {
          if (!item || typeof item !== 'object') {
            return;
          }
          (field.fields || []).forEach(function (sub) {
            walkField(sub, item[sub.id], path + '[' + i + '].' + sub.id);
          });
        });
      }
    }

    Object.keys(map).forEach(function (id) {
      var field = map[id];
      var value = page.fields && Object.prototype.hasOwnProperty.call(page.fields, id)
        ? page.fields[id]
        : undefined;
      walkField(field, value, 'fields.' + id);
    });
    return errors;
  }

  function validatePageMeta(page, opts) {
    opts = opts || {};
    var errors = [];
    if (!page || typeof page !== 'object') {
      return [{ path: '', message: 'Seite fehlt' }];
    }
    if (!page.id) {
      pushError(errors, 'id', 'Seiten-ID fehlt.');
    }
    if (!page.type) {
      pushError(errors, 'type', 'Seitentyp fehlt.');
    }
    if (page.title == null || String(page.title).trim() === '') {
      pushError(errors, 'title', 'Der Titel fehlt noch.');
    }

    var slugOpts = {
      pages: opts.pages || [],
      pageId: page._sourceId || page.id,
      reservedExtra: opts.reservedExtra || []
    };
    if (KBS.slugs) {
      KBS.slugs.validate(page.slug, slugOpts).forEach(function (msg) {
        pushError(errors, 'slug', msg);
      });
    } else if (!page.slug || String(page.slug).trim() === '') {
      pushError(errors, 'slug', 'Die Adresse (Slug) fehlt noch.');
    }

    // Unbekannter/fehlender Status = Entwurf, kein Fehler (SPEC 6.1)
    return errors;
  }

  function stripInternal(page) {
    var out = {};
    Object.keys(page || {}).forEach(function (k) {
      if (k.charAt(0) === '_') {
        return;
      }
      out[k] = page[k];
    });
    return out;
  }

  function isPlainFieldsObject(fields) {
    return fields != null && typeof fields === 'object' && !Array.isArray(fields);
  }

  function markDamaged(obj, reason) {
    if (!obj || typeof obj !== 'object') {
      obj = { _damaged: true, _damageReason: reason || '' };
      return obj;
    }
    obj._damaged = true;
    obj._damageReason = reason || 'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.';
    return obj;
  }

  /**
   * Leere optionale Bilder nicht als {src:'',alt:''} speichern;
   * Zusatzschlüssel (credit, focus, …) bleiben erhalten.
   */
  function normalizeFieldsForSave(fields, schema) {
    fields = fields && typeof fields === 'object' ? fields : {};
    var map = schema ? KBS.schema.fieldMap(schema) : Object.create(null);
    var out = {};
    Object.keys(fields).forEach(function (id) {
      var value = fields[id];
      var field = map[id];
      if (field && field.type === 'image') {
        if (value == null) {
          return;
        }
        if (typeof value === 'object' && !Array.isArray(value) && KBS.isEmpty(value)) {
          var extras = {};
          Object.keys(value).forEach(function (k) {
            if (k === 'src' || k === 'alt') {
              return;
            }
            extras[k] = value[k];
          });
          if (Object.keys(extras).length) {
            out[id] = extras;
          }
          return;
        }
      }
      out[id] = value;
    });
    return out;
  }

  var contentApi = {
    isPublished: isPublished,

    /**
     * @param {object} page
     * @param {object} schema
     * @param {{ pages?: object[], reservedExtra?: string[] }} [opts]
     */
    validatePage: function (page, schema, opts) {
      opts = opts || {};
      var meta = validatePageMeta(page, opts);
      var fieldResult = validateFields(page && page.fields, schema);
      var refErrors = validateReferences(page, schema, opts.pages || []);
      return {
        errors: meta.concat(fieldResult.errors, refErrors),
        orphans: fieldResult.orphans
      };
    },

    /**
     * @param {object} globalObj  muss { fields: {…} } sein (SPEC 6.1b)
     * @param {object} schema
     */
    validateGlobal: function (globalObj, schema) {
      var errors = [];
      if (
        !globalObj ||
        typeof globalObj !== 'object' ||
        !globalObj.fields ||
        typeof globalObj.fields !== 'object' ||
        Array.isArray(globalObj.fields)
      ) {
        errors.push({
          path: 'fields',
          message: 'global.json braucht ein Objekt „fields“.'
        });
        return { errors: errors, orphans: [] };
      }
      var fieldResult = validateFields(globalObj.fields, schema);
      return {
        errors: errors.concat(fieldResult.errors),
        orphans: fieldResult.orphans
      };
    },

    loadSite: async function () {
      return KBS.fs.readJSON('config/site.json');
    },

    loadGlobal: async function () {
      var data;
      try {
        data = await KBS.fs.readJSON('content/global.json');
      } catch (err) {
        return markDamaged(
          {},
          'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
        );
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) {
        return markDamaged(
          {},
          'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
        );
      }
      if (!isPlainFieldsObject(data.fields)) {
        return markDamaged(
          data,
          'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
        );
      }
      return data;
    },

    saveGlobal: async function (globalObj, schema) {
      var result = contentApi.validateGlobal(globalObj, schema);
      // SPEC 6.1b: beschädigte Datei nie umbauen / fields-Hülle nie ergänzen
      if (
        !globalObj ||
        globalObj._damaged ||
        !isPlainFieldsObject(globalObj.fields)
      ) {
        return result;
      }
      var payload = {
        fields: normalizeFieldsForSave(globalObj.fields, schema)
      };
      Object.keys(globalObj).forEach(function (k) {
        if (k === 'fields' || k.charAt(0) === '_') {
          return;
        }
        payload[k] = globalObj[k];
      });
      await KBS.fs.writeJSON('content/global.json', payload);
      return result;
    },

    loadPage: async function (id) {
      if (!id) {
        throw new Error('KBS.content.loadPage: id fehlt');
      }
      var page;
      try {
        page = await KBS.fs.readJSON('content/pages/' + id + '.json');
      } catch (err) {
        page = markDamaged(
          { id: id },
          'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
        );
        page._sourceId = id;
        return page;
      }
      if (!page || typeof page !== 'object' || Array.isArray(page)) {
        page = markDamaged(
          { id: id },
          'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
        );
        page._sourceId = id;
        return page;
      }
      page._sourceId = id;
      if (page.id && page.id !== id) {
        page._idMismatch = true;
      }
      if (!isPlainFieldsObject(page.fields)) {
        markDamaged(
          page,
          'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
        );
      }
      try {
        var st = await KBS.fs.stat('content/pages/' + id + '.json');
        page._loadedMtime = st.lastModified;
      } catch (err2) {
        page._loadedMtime = null;
      }
      return page;
    },

    savePage: async function (page, schema, opts) {
      if (!page || (!page.id && !page._sourceId)) {
        throw new Error('KBS.content.savePage: page.id fehlt');
      }
      var result = contentApi.validatePage(page, schema, opts);
      if (page._damaged || !isPlainFieldsObject(page.fields)) {
        return result;
      }
      var fileId = page._sourceId || page.id;
      var payload = stripInternal(page);
      payload.fields = normalizeFieldsForSave(page.fields, schema);
      await KBS.fs.writeJSON('content/pages/' + fileId + '.json', payload);
      return result;
    },

    listPages: async function () {
      var entries = await KBS.fs.list('content/pages');
      var pages = [];
      var mismatches = [];
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        if (e.kind !== 'file' || e.name.slice(-5) !== '.json') {
          continue;
        }
        var fileId = e.name.slice(0, -5);
        var page;
        try {
          page = await KBS.fs.readJSON('content/pages/' + e.name);
        } catch (readErr) {
          page = markDamaged(
            { id: fileId },
            'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
          );
        }
        if (!page || typeof page !== 'object' || Array.isArray(page)) {
          page = markDamaged(
            { id: fileId },
            'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
          );
        }
        page._sourceId = fileId;
        if (page.id && page.id !== fileId) {
          page._idMismatch = true;
          mismatches.push({
            file: e.name,
            id: page.id,
            message:
              'Seiten-ID „' +
              page.id +
              '“ weicht vom Dateinamen „' +
              fileId +
              '“ ab.'
          });
        }
        if (!page._damaged && !isPlainFieldsObject(page.fields)) {
          markDamaged(
            page,
            'Diese Datei ist beschädigt und wird nicht verändert. Bitte von Hand oder mit der KI reparieren.'
          );
        }
        try {
          var st = await KBS.fs.stat('content/pages/' + e.name);
          page._loadedMtime = st.lastModified;
        } catch (err) {
          page._loadedMtime = null;
        }
        pages.push(page);
      }
      pages.sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
      pages._idMismatches = mismatches;
      return pages;
    },

    idMismatchesFrom: function (pages) {
      return (pages && pages._idMismatches) || [];
    },

    /**
     * Noch nicht eingerichtet: weder Seiten-Vorlagen noch Baupläne noch Seiten.
     * @returns {Promise<{
     *   notSetup: boolean,
     *   hasPrototype: boolean,
     *   hasTemplates: boolean,
     *   typeCount: number,
     *   pageCount: number,
     *   templateCount: number,
     *   message: string
     * }>}
     */
    assessSetup: async function () {
      var types = [];
      try {
        types = await KBS.schema.listTypes();
      } catch (errTypes) {
        types = [];
      }
      var pages = [];
      try {
        pages = await contentApi.listPages();
      } catch (errPages) {
        pages = [];
      }
      var templateCount = 0;
      try {
        if (await KBS.fs.exists('templates')) {
          var top = await KBS.fs.list('templates');
          top.forEach(function (e) {
            if (e.kind === 'file' && /\.html$/i.test(e.name)) {
              templateCount += 1;
            }
          });
        }
      } catch (errTpl) {
        templateCount = 0;
      }
      var notSetup =
        types.length === 0 && templateCount === 0 && pages.length === 0;
      var hasPrototype = false;
      try {
        if (await KBS.fs.exists('_prototype')) {
          var entries = await KBS.fs.list('_prototype');
          hasPrototype = entries.some(function (e) {
            var n = e.name || '';
            return n !== 'LIESMICH.txt' && n !== '.DS_Store' && n.charAt(0) !== '.';
          });
        }
      } catch (errProto) {
        hasPrototype = false;
      }
      var folderLabel = '';
      try {
        var h = KBS.fs.getHandle && KBS.fs.getHandle();
        if (h && h.name) {
          folderLabel = String(h.name);
        } else if (KBS.fs.pageFolderName) {
          folderLabel = KBS.fs.pageFolderName() || '';
        }
      } catch (errFolder) {
        folderLabel = '';
      }
      var message = '';
      if (notSetup) {
        var where = folderLabel ? 'Ordner „' + folderLabel + '“' : 'Dieses Projekt';
        message = hasPrototype
          ? where +
            ' ist noch nicht eingerichtet. In _prototype/ liegt schon ein Prototyp. Starte die Einrichtung mit deiner KI – siehe start.html.'
          : where +
            ' ist noch nicht eingerichtet. Lege deinen Prototyp in _prototype/ und starte die Einrichtung mit deiner KI – siehe start.html.';
      }
      return {
        notSetup: notSetup,
        hasPrototype: hasPrototype,
        hasTemplates: templateCount > 0,
        typeCount: types.length,
        pageCount: pages.length,
        templateCount: templateCount,
        message: message
      };
    }
  };

  KBS.content = contentApi;
})(typeof window !== 'undefined' ? window.KBS : null);
