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

  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var COLOR_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  var SAFE_URL_RE = /^(https?:|mailto:|tel:|#)/i;

  function isValidIsoDate(s) {
    if (!DATE_RE.test(s)) {
      return false;
    }
    var y = Number(s.slice(0, 4));
    var m = Number(s.slice(5, 7));
    var d = Number(s.slice(8, 10));
    if (m < 1 || m > 12 || d < 1 || d > 31) {
      return false;
    }
    var dt = new Date(Date.UTC(y, m - 1, d));
    return (
      dt.getUTCFullYear() === y &&
      dt.getUTCMonth() === m - 1 &&
      dt.getUTCDate() === d
    );
  }

  function matchesDate(field, value) {
    if (isUnset(value)) {
      return true;
    }
    return typeof value === 'string';
  }

  function validateDate(field, value) {
    var msgs = [];
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + labelOf(field) + '“ ist ein Pflichtfeld und fehlt noch.');
    }
    if (value != null && value !== '' && typeof value === 'string') {
      if (!isValidIsoDate(value)) {
        msgs.push('„' + labelOf(field) + '“ braucht ein Datum im Format JJJJ-MM-TT.');
      }
    } else if (value != null && value !== '' && typeof value !== 'string') {
      msgs.push('„' + labelOf(field) + '“ muss ein Datumstext sein.');
    }
    return msgs;
  }

  function matchesReference(field, value) {
    if (isUnset(value)) {
      return true;
    }
    if (field.multiple) {
      return Array.isArray(value);
    }
    return typeof value === 'string';
  }

  function validateReference(field, value) {
    var msgs = [];
    var label = labelOf(field);
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + label + '“ ist ein Pflichtfeld und fehlt noch.');
    }
    if (field.multiple) {
      if (value != null && !isUnset(value) && !Array.isArray(value)) {
        msgs.push('„' + label + '“ muss eine Liste von Seiten-IDs sein.');
        return msgs;
      }
      var list = Array.isArray(value) ? value : [];
      if (field.max != null && list.length > field.max) {
        msgs.push(
          '„' + label + '“ darf höchstens ' + field.max + ' Einträge haben (aktuell ' + list.length + ').'
        );
      }
      list.forEach(function (id, i) {
        if (typeof id !== 'string' || !id.trim()) {
          msgs.push('„' + label + '“ – Eintrag ' + (i + 1) + ': Seiten-ID fehlt oder ist ungültig.');
        }
      });
    } else if (value != null && value !== '' && typeof value !== 'string') {
      msgs.push('„' + label + '“ muss eine Seiten-ID (Text) sein.');
    }
    return msgs;
  }

  function matchesColor(field, value) {
    if (isUnset(value)) {
      return true;
    }
    return typeof value === 'string';
  }

  function validateColor(field, value) {
    var msgs = [];
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + labelOf(field) + '“ ist ein Pflichtfeld und fehlt noch.');
    }
    if (value != null && value !== '' && typeof value === 'string') {
      if (!COLOR_RE.test(value.trim())) {
        msgs.push('„' + labelOf(field) + '“: bitte eine Farbe als #RGB oder #RRGGBB angeben.');
      }
    } else if (value != null && value !== '' && typeof value !== 'string') {
      msgs.push('„' + labelOf(field) + '“ muss ein Farbtext sein.');
    }
    return msgs;
  }

  function selectOptions(field) {
    var raw = field.options || [];
    if (!Array.isArray(raw)) {
      return [];
    }
    return raw.map(function (opt) {
      if (typeof opt === 'string') {
        return { value: opt, label: opt };
      }
      if (opt && typeof opt === 'object') {
        var v = opt.value != null ? String(opt.value) : '';
        var lab = opt.label != null ? String(opt.label) : v;
        return { value: v, label: lab };
      }
      return { value: '', label: '' };
    });
  }

  function matchesSelect(field, value) {
    if (isUnset(value)) {
      return true;
    }
    return typeof value === 'string';
  }

  function validateSelect(field, value) {
    var msgs = [];
    var label = labelOf(field);
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + label + '“ ist ein Pflichtfeld und fehlt noch.');
    }
    if (value != null && value !== '' && typeof value === 'string') {
      var opts = selectOptions(field);
      var ok = opts.some(function (o) {
        return o.value === value;
      });
      if (!ok) {
        msgs.push('„' + label + '“: Wert steht nicht in der Auswahlliste.');
      }
    } else if (value != null && value !== '' && typeof value !== 'string') {
      msgs.push('„' + label + '“ muss Text sein.');
    }
    return msgs;
  }

  function matchesLink(field, value) {
    if (isUnset(value)) {
      return true;
    }
    return typeof value === 'object' && !Array.isArray(value);
  }

  function validateLink(field, value) {
    var msgs = [];
    var label = labelOf(field);
    if (field.required && KBS.isEmpty(value)) {
      msgs.push('„' + label + '“ ist ein Pflichtfeld und fehlt noch.');
    }
    if (value == null || isUnset(value) || KBS.isEmpty(value)) {
      return msgs;
    }
    if (typeof value !== 'object' || Array.isArray(value)) {
      msgs.push('„' + label + '“ muss ein Link-Objekt sein.');
      return msgs;
    }
    var hasPage = Object.prototype.hasOwnProperty.call(value, 'page');
    var hasUrl = Object.prototype.hasOwnProperty.call(value, 'url');
    var pageOk = typeof value.page === 'string' && value.page.trim() !== '';
    var urlOk = typeof value.url === 'string' && value.url.trim() !== '';
    if (pageOk && urlOk) {
      msgs.push('„' + label + '“: bitte entweder Seite oder Adresse, nicht beides.');
    } else if (!pageOk && !urlOk) {
      msgs.push('„' + label + '“ braucht eine Seite oder eine Adresse.');
    } else if (pageOk && hasUrl && value.url != null && String(value.url).trim() !== '') {
      msgs.push('„' + label + '“: bitte entweder Seite oder Adresse, nicht beides.');
    } else if (urlOk && hasPage && value.page != null && String(value.page).trim() !== '') {
      msgs.push('„' + label + '“: bitte entweder Seite oder Adresse, nicht beides.');
    }
    if (urlOk && !SAFE_URL_RE.test(value.url.trim())) {
      msgs.push(
        '„' + label + '“: Adresse muss mit https://, http://, mailto:, tel: oder # beginnen.'
      );
    }
    if (
      Object.prototype.hasOwnProperty.call(value, 'label') &&
      value.label != null &&
      typeof value.label !== 'string'
    ) {
      msgs.push('„' + label + '“: Beschriftung muss Text sein.');
    }
    if (
      Object.prototype.hasOwnProperty.call(value, 'newTab') &&
      value.newTab != null &&
      typeof value.newTab !== 'boolean'
    ) {
      msgs.push('„' + label + '“: „In neuem Tab“ muss ja/nein sein.');
    }
    return msgs;
  }

  function wrap(matchesFn, validateFn) {
    return { matches: matchesFn, validate: validateFn };
  }

  map.text = wrap(matchesText, validateText);
  map.textarea = wrap(matchesText, validateText);
  map.image = wrap(matchesImage, validateImage);
  map.repeater = wrap(matchesRepeater, validateRepeater);
  map.date = wrap(matchesDate, validateDate);
  map.reference = wrap(matchesReference, validateReference);
  map.color = wrap(matchesColor, validateColor);
  map.select = wrap(matchesSelect, validateSelect);
  map.link = wrap(matchesLink, validateLink);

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
    },

    /** Normalisiert select.options (Strings oder {value,label}). */
    selectOptions: selectOptions
  };
})(typeof window !== 'undefined' ? window.KBS : null);
