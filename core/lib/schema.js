/**
 * KBS.schema – Schemas lesen und Feldlisten daraus ableiten (SPEC 5).
 * Kein Dateizugriff außer über KBS.fs.
 */
(function (KBS) {
  'use strict';

  if (!KBS || !KBS.fs) {
    throw new Error('KBS.schema: Bitte kbs.js und fs.js zuerst laden');
  }

  var ID_RE = /^[a-z0-9_]+$/;

  /**
   * Alle Felder eines Schemas flach auflisten (inkl. Repeater-Felder als Meta).
   * @param {object} schema
   * @returns {Array<object>}
   */
  function listFields(schema) {
    var out = [];
    if (!schema || !Array.isArray(schema.groups)) {
      return out;
    }
    schema.groups.forEach(function (group) {
      if (!group || !Array.isArray(group.fields)) {
        return;
      }
      group.fields.forEach(function (field) {
        if (field) {
          out.push(field);
        }
      });
    });
    return out;
  }

  /**
   * Feld-IDs dieses Schemas (nur Top-Level, keine Repeater-Kinder).
   * @param {object} schema
   * @returns {Object.<string, object>}
   */
  function fieldMap(schema) {
    var map = Object.create(null);
    listFields(schema).forEach(function (field) {
      if (field.id) {
        map[field.id] = field;
      }
    });
    return map;
  }

  /**
   * Leichte Strukturprüfung eines Schema-Objekts.
   * @returns {string[]} Meldungen
   */
  function checkStructure(schema, opts) {
    opts = opts || {};
    var messages = [];
    if (!schema || typeof schema !== 'object') {
      return ['Schema fehlt oder ist kein Objekt'];
    }
    if (!opts.global) {
      if (!schema.type || typeof schema.type !== 'string') {
        messages.push('Schema: type fehlt');
      }
      if (!schema.template || typeof schema.template !== 'string') {
        messages.push('Schema: template fehlt');
      }
    }
    if (!Array.isArray(schema.groups)) {
      messages.push('Schema: groups fehlt oder ist keine Liste');
      return messages;
    }
    var seen = Object.create(null);
    schema.groups.forEach(function (group, gi) {
      if (!group || typeof group !== 'object') {
        messages.push('Gruppe ' + gi + ': ungültig');
        return;
      }
      if (!Array.isArray(group.fields)) {
        messages.push('Gruppe „' + (group.label || gi) + '“: fields fehlt');
        return;
      }
      group.fields.forEach(function (field, fi) {
        if (!field || typeof field !== 'object') {
          messages.push('Feld ' + gi + '/' + fi + ': ungültig');
          return;
        }
        if (!field.id || !ID_RE.test(field.id)) {
          messages.push('Feld-ID ungültig: „' + (field.id || '') + '“');
        } else if (seen[field.id]) {
          messages.push('Doppelte Feld-ID: „' + field.id + '“');
        } else {
          seen[field.id] = true;
        }
        if (!field.type || typeof field.type !== 'string') {
          messages.push('Feld „' + (field.id || fi) + '“: type fehlt');
        }
        if (field.type === 'repeater') {
          var subFields = Array.isArray(field.fields) ? field.fields : [];
          if (field.itemLabel != null && field.itemLabel !== '') {
            var labelId = String(field.itemLabel);
            var labelOk = subFields.some(function (sub) {
              return sub && sub.id === labelId;
            });
            if (!labelOk) {
              messages.push(
                'Warnung: Repeater „' +
                  (field.id || fi) +
                  '“: itemLabel „' +
                  labelId +
                  '“ ist keine gültige Unterfeld-ID.'
              );
            }
          }
        }
      });
    });
    return messages;
  }

  async function readSchemaFile(path) {
    return KBS.fs.readJSON(path);
  }

  var schemaApi = {
    listFields: listFields,
    fieldMap: fieldMap,
    checkStructure: checkStructure,

    /**
     * Seitentyp-Schema laden: schemas/<type>.json
     * @param {string} type
     */
    load: async function (type) {
      if (!type) {
        throw new Error('KBS.schema.load: type fehlt');
      }
      var path = 'schemas/' + type + '.json';
      var data = await readSchemaFile(path);
      var issues = checkStructure(data, { global: false }).filter(function (m) {
        return String(m).indexOf('Warnung:') !== 0;
      });
      if (issues.length) {
        throw new Error('Schema „' + type + '“ ungültig: ' + issues[0]);
      }
      return data;
    },

    /** Globales Schema schemas/_global.json */
    loadGlobal: async function () {
      var data = await readSchemaFile('schemas/_global.json');
      var issues = checkStructure(data, { global: true }).filter(function (m) {
        return String(m).indexOf('Warnung:') !== 0;
      });
      if (issues.length) {
        throw new Error('Globales Schema ungültig: ' + issues[0]);
      }
      return data;
    },

    /**
     * Verfügbare Seitentyp-Schemas (ohne _global).
     * @returns {Promise<string[]>} Typnamen
     */
    listTypes: async function () {
      var entries = await KBS.fs.list('schemas');
      return entries
        .filter(function (e) {
          return e.kind === 'file' &&
            e.name.slice(-5) === '.json' &&
            e.name.charAt(0) !== '_';
        })
        .map(function (e) {
          return e.name.slice(0, -5);
        })
        .sort();
    }
  };

  KBS.schema = schemaApi;
})(typeof window !== 'undefined' ? window.KBS : null);
