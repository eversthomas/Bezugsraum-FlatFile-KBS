/**
 * KBS.validators – Prüfregeln je Feldtyp (SPEC 2a / v0.10).
 * register(type, { matches(field, value), validate(field, value) })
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

  /** SPEC 2a / K10: nur undefined, null, "" gelten als „nicht gesetzt“. */
  function isUnset(value) {
    return value === undefined || value === null || value === '';
  }

  function matchesText(field, value) {
    if (isUnset(value)) {
      return true;
    }
    return typeof value === 'string';
  }

  function validateText(field, value) {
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
  }

  function matchesImage(field, value) {
    if (isUnset(value)) {
      return true;
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
      return false;
    }
    // src muss String sein, wenn vorhanden und nicht leer
    if (
      Object.prototype.hasOwnProperty.call(value, 'src') &&
      value.src != null &&
      value.src !== ''
    ) {
      return typeof value.src === 'string';
    }
    return true;
  }

  function validateImage(field, value) {
    var msgs = [];
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + labelOf(field) + '“ braucht ein Bild.');
    }
    if (value != null && !KBS.isEmpty(value)) {
      if (typeof value !== 'object' || Array.isArray(value)) {
        msgs.push('„' + labelOf(field) + '“ muss ein Bildobjekt mit src und alt sein.');
      } else if (
        Object.prototype.hasOwnProperty.call(value, 'src') &&
        value.src != null &&
        value.src !== '' &&
        typeof value.src !== 'string'
      ) {
        msgs.push('„' + labelOf(field) + '“: Bildpfad (src) muss Text sein.');
      }
    }
    return msgs;
  }

  function matchesRepeater(field, value) {
    if (isUnset(value)) {
      return true;
    }
    // Liste; Einträge, die keine Objekte sind, behandelt das Formular einzeln (6.1b)
    return Array.isArray(value);
  }

  function validateRepeater(field, value) {
    var msgs = [];
    var label = labelOf(field);
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + label + '“ ist ein Pflichtfeld und fehlt noch.');
    }
    if (value != null && !isUnset(value) && !Array.isArray(value)) {
      msgs.push('„' + label + '“ muss eine Liste sein.');
      return msgs;
    }
    var list = Array.isArray(value) ? value : [];
    if (field.min != null && list.length < field.min) {
      msgs.push(
        '„' + label + '“ braucht mindestens ' + field.min + ' Einträge (aktuell ' + list.length + ').'
      );
    }
    if (field.max != null && list.length > field.max) {
      msgs.push(
        '„' + label + '“ darf höchstens ' + field.max + ' Einträge haben (aktuell ' + list.length + ').'
      );
    }
    if (!Array.isArray(value)) {
      return msgs;
    }
    var subFields = field.fields || [];
    value.forEach(function (item, index) {
      var n = index + 1;
      var prefix = label + ' – Eintrag ' + n;
      if (item == null || typeof item !== 'object' || Array.isArray(item)) {
        msgs.push(prefix + ': Eintrag muss ein Objekt sein.');
        return;
      }
      subFields.forEach(function (sub) {
        var subVal = item[sub.id];
        var more = KBS.validators.validate(sub, subVal);
        more.forEach(function (m) {
          var subLabel = labelOf(sub);
          var body = String(m || '')
            .replace(/^„[^“]+“\s*/, '')
            .replace(/^ist ein Pflichtfeld und fehlt noch\.$/, 'Pflichtfeld ist leer.')
            .replace(/^braucht ein Bild\.$/, 'Bild fehlt.');
          msgs.push(prefix + ' – ' + subLabel + ': ' + body);
        });
      });
    });
    return msgs;
  }

  function wrap(matchesFn, validateFn) {
    return { matches: matchesFn, validate: validateFn };
  }

  map.text = wrap(matchesText, validateText);
  map.textarea = wrap(matchesText, validateText);
  map.image = wrap(matchesImage, validateImage);
  map.repeater = wrap(matchesRepeater, validateRepeater);

  function entryOf(type) {
    var e = type ? map[type] : null;
    if (!e) {
      return null;
    }
    // Rückwärtskompatibilität: reine Funktion → nur validate
    if (typeof e === 'function') {
      return {
        matches: function () {
          return true;
        },
        validate: e
      };
    }
    return e;
  }

  KBS.validators = {
    register: function (type, impl) {
      if (!type) {
        throw new Error('KBS.validators.register: Typ fehlt');
      }
      if (typeof impl === 'function') {
        map[type] = wrap(function () {
          return true;
        }, impl);
        return;
      }
      if (!impl || typeof impl.validate !== 'function') {
        throw new Error('KBS.validators.register: validate() nötig');
      }
      map[type] = {
        matches:
          typeof impl.matches === 'function'
            ? impl.matches
            : function () {
                return true;
              },
        validate: impl.validate
      };
    },

    unregister: function (type) {
      delete map[type];
    },

    get: function (type) {
      return entryOf(type);
    },

    list: function () {
      return Object.keys(map);
    },

    matches: function (field, value) {
      var e = field && field.type ? entryOf(field.type) : null;
      if (!e) {
        return true;
      }
      return !!e.matches(field, value);
    },

    validate: function (field, value) {
      var e = field && field.type ? entryOf(field.type) : null;
      if (!e) {
        return [];
      }
      var out = e.validate(field, value);
      return Array.isArray(out) ? out : [];
    }
  };
})(typeof window !== 'undefined' ? window.KBS : null);
