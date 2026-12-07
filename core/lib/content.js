/**
 * KBS.content – Inhalte lesen, schreiben, gegen Schema prüfen (SPEC 6, 8a).
 * Speichern trotz Validierungsfehlern ist erlaubt; Fehler werden nur gemeldet.
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.fs) {
    throw new Error('KBS.content: Bitte kbs.js und fs.js (oder fake-fs.js) zuerst laden');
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

    known.forEach(function (id) {
      var field = map[id];
      var value = Object.prototype.hasOwnProperty.call(fields, id)
        ? fields[id]
        : undefined;
      var path = 'fields.' + id;
      var label = field.label || id;
      var impl = KBS.fieldtypes.get(field.type);

      // Schema-Regeln für die in Schritt 3 bekannten Typen (auch ohne UI-Feldtyp)
      var knownStep3 = field.type === 'text' || field.type === 'textarea' || field.type === 'image';

      if (knownStep3) {
        if (field.required && KBS.isEmpty(value)) {
          pushError(errors, path, '„' + label + '“ ist ein Pflichtfeld und fehlt noch.');
        }

        if (field.type === 'text' || field.type === 'textarea') {
          if (value != null && typeof value !== 'string') {
            pushError(errors, path, '„' + label + '“ muss Text sein.');
          } else if (
            typeof value === 'string' &&
            field.maxLength != null &&
            value.length > field.maxLength
          ) {
            pushError(
              errors,
              path,
              '„' + label + '“ ist zu lang (höchstens ' + field.maxLength + ' Zeichen).'
            );
          }
        }

        if (field.type === 'image' && value != null) {
          if (typeof value !== 'object' || Array.isArray(value)) {
            pushError(errors, path, '„' + label + '“ muss ein Bildobjekt mit src und alt sein.');
          } else if (
            Object.prototype.hasOwnProperty.call(value, 'src') &&
            KBS.isEmpty(value.src)
          ) {
            pushError(errors, path, '„' + label + '“ braucht eine Bilddatei (src).');
          }
        }
      }
      // repeater / unbekannte Typen: keine Tiefenprüfung – Wert bleibt beim Speichern

      if (impl) {
        var more = impl.validate(field, value);
        if (Array.isArray(more)) {
          more.forEach(function (msg) {
            if (msg) {
              pushError(errors, path, String(msg));
            }
          });
        }
      }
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
      return KBS.fs.readJSON('content/pages/' + id + '.json');
    },

    /**
     * Speichert eine Seite. Prüft vorher, speichert immer (auch mit Fehlern).
     * Verwaiste Felder in page.fields bleiben erhalten.
     * @returns {Promise<{ errors, orphans }>}
     */
    savePage: async function (page, schema) {
      if (!page || !page.id) {
        throw new Error('KBS.content.savePage: page.id fehlt');
      }
      var result = contentApi.validatePage(page, schema);
      await KBS.fs.writeJSON('content/pages/' + page.id + '.json', page);
      return result;
    },

    /**
     * Alle Seiten aus content/pages/*.json
     * @returns {Promise<object[]>}
     */
    listPages: async function () {
      var entries = await KBS.fs.list('content/pages');
      var pages = [];
      for (var i = 0; i < entries.length; i++) {
        var e = entries[i];
        if (e.kind !== 'file' || e.name.slice(-5) !== '.json') {
          continue;
        }
        pages.push(await KBS.fs.readJSON('content/pages/' + e.name));
      }
      pages.sort(function (a, b) {
        return (a.order || 0) - (b.order || 0);
      });
      return pages;
    }
  };

  KBS.content = contentApi;
})(typeof window !== 'undefined' ? window.KBS : null);
