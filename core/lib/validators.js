/**
 * KBS.validators – Prüfregeln je Feldtyp in lib (SPEC 2a / Review S17).
 * Admin-Feldtypen rufen dieselben Regeln auf; content.js hängt nicht an fieldtypes.
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('validators.js: kbs.js zuerst laden');
  }

  var map = Object.create(null);

  function labelOf(field) {
    return field.label || field.id;
  }

  map.text = function (field, value) {
    var msgs = [];
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + labelOf(field) + '“ ist ein Pflichtfeld und fehlt noch.');
    }
    if (value != null && typeof value !== 'string') {
      msgs.push('„' + labelOf(field) + '“ muss Text sein.');
    } else if (
      typeof value === 'string' &&
      field.maxLength != null &&
      value.length > field.maxLength
    ) {
      msgs.push(
        '„' + labelOf(field) + '“ ist zu lang (höchstens ' + field.maxLength + ' Zeichen).'
      );
    }
    return msgs;
  };

  map.textarea = function (field, value) {
    return map.text(field, value);
  };

  map.image = function (field, value) {
    var msgs = [];
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + labelOf(field) + '“ braucht ein Bild.');
    }
    if (value != null && !KBS.isEmpty(value)) {
      if (typeof value !== 'object' || Array.isArray(value)) {
        msgs.push('„' + labelOf(field) + '“ muss ein Bildobjekt mit src und alt sein.');
      }
    }
    return msgs;
  };

  KBS.validators = {
    register: function (type, fn) {
      if (!type || typeof fn !== 'function') {
        throw new Error('KBS.validators.register: Typ und Funktion nötig');
      }
      map[type] = fn;
    },

    unregister: function (type) {
      delete map[type];
    },

    get: function (type) {
      return map[type] || null;
    },

    list: function () {
      return Object.keys(map);
    },

    validate: function (field, value) {
      var fn = field && field.type ? map[field.type] : null;
      if (!fn) {
        return [];
      }
      var out = fn(field, value);
      return Array.isArray(out) ? out : [];
    }
  };
})(typeof window !== 'undefined' ? window.KBS : null);
