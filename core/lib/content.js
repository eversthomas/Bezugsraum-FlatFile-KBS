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

  function validatePageMeta(page) {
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
    if (!page.slug || String(page.slug).trim() === '') {
      pushError(errors, 'slug', 'Die Adresse (Slug) fehlt noch.');
    }
    if (page.status !== 'published' && page.status !== 'draft') {
      pushError(errors, 'status', 'Status muss „published“ oder „draft“ sein.');
    }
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

  var contentApi = {
    /**
     * @param {object} page
     * @param {object} schema
     * @returns {{ errors: Array<{path,message}>, orphans: string[] }}
     */
    validatePage: function (page, schema) {
      var meta = validatePageMeta(page);
      var fieldResult = validateFields(page && page.fields, schema);
      return {
        errors: meta.concat(fieldResult.errors),
        orphans: fieldResult.orphans
      };
    },

    /**
     * @param {object} globalObj  { fields: {…} } oder flach
     * @param {object} schema
     */
    validateGlobal: function (globalObj, schema) {
      var fields = globalObj && globalObj.fields && typeof globalObj.fields === 'object'
        ? globalObj.fields
        : (globalObj || {});
      return validateFields(fields, schema);
    },

    /** config/site.json */
    loadSite: async function () {
      return KBS.fs.readJSON('config/site.json');
    },

    loadGlobal: async function () {
      return KBS.fs.readJSON('content/global.json');
    },

    /**
     * Speichert global.json. Prüft vorher, speichert immer.
     * @returns {Promise<{ errors, orphans }>}
     */
    saveGlobal: async function (globalObj, schema) {
      var result = contentApi.validateGlobal(globalObj, schema);
      var payload = globalObj && globalObj.fields
        ? globalObj
        : { fields: globalObj || {} };
      await KBS.fs.writeJSON('content/global.json', payload);
      return result;
    },

    loadPage: async function (id) {
      if (!id) {
        throw new Error('KBS.content.loadPage: id fehlt');
      }
      var page = await KBS.fs.readJSON('content/pages/' + id + '.json');
      page._sourceId = id;
      if (page.id && page.id !== id) {
        page._idMismatch = true;
      }
      return page;
    },

    /**
     * Speichert eine Seite. Prüft vorher, speichert immer (auch mit Fehlern).
     * Schreibt in die Quelldatei (_sourceId), nicht in eine zweite Datei bei id≠Dateiname.
     * @returns {Promise<{ errors, orphans }>}
     */
    savePage: async function (page, schema) {
      if (!page || (!page.id && !page._sourceId)) {
        throw new Error('KBS.content.savePage: page.id fehlt');
      }
      var result = contentApi.validatePage(page, schema);
      var fileId = page._sourceId || page.id;
      await KBS.fs.writeJSON(
        'content/pages/' + fileId + '.json',
        stripInternal(page)
      );
      return result;
    },

    /**
     * Alle Seiten aus content/pages/*.json
     * Seiten mit id ≠ Dateiname tragen _idMismatch / _sourceId.
     * @returns {Promise<object[]>}
     */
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
        var page = await KBS.fs.readJSON('content/pages/' + e.name);
        page._sourceId = fileId;
        if (page.id && page.id !== fileId) {
          page._idMismatch = true;
          mismatches.push({
            file: e.name,
            id: page.id,
            message: 'Seiten-ID „' + page.id + '“ weicht vom Dateinamen „' + fileId + '“ ab.'
          });
        }
        pages.push(page);
      }
      pages.sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
      pages._idMismatches = mismatches;
      return pages;
    },

    /** Abweichungen id ↔ Dateiname aus dem letzten listPages-Aufruf-Hilfsstatus */
    idMismatchesFrom: function (pages) {
      return (pages && pages._idMismatches) || [];
    }
  };

  KBS.content = contentApi;
})(typeof window !== 'undefined' ? window.KBS : null);
