/**
 * data-attr – Attribute aus Kontextwerten setzen (SPEC 7.2).
 * Syntax: "href:url; title:titel"
 * Leere Werte entfernen das Attribut.
 * Verboten: on*-Handler und srcdoc. URL-Attribute werden bereinigt.
 */
(function (KBS) {
  'use strict';

  function isForbiddenAttr(name) {
    var n = String(name).toLowerCase();
    if (n.indexOf('on') === 0) {
      return true;
    }
    if (n === 'srcdoc') {
      return true;
    }
    return false;
  }

  function isEmptyValue(value) {
    if (value == null) {
      return true;
    }
    if (value === false) {
      return true;
    }
    if (typeof value === 'string' && value.trim() === '') {
      return true;
    }
    return false;
  }

  KBS.directives.register('attr', {
    apply: function (element, value, context) {
      var spec = value;
      if (spec == null || spec === '') {
        return;
      }
      var warnings = context && context.warnings;
      var parts = String(spec).split(';');
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i].trim();
        if (!part) {
          continue;
        }
        var colon = part.indexOf(':');
        if (colon === -1) {
          if (warnings) {
            warnings.push('data-attr: ungültiges Paar „' + part + '“');
          }
          continue;
        }
        var attrName = part.slice(0, colon).trim();
        var key = part.slice(colon + 1).trim();

        if (!attrName) {
          if (warnings) {
            warnings.push('data-attr: leerer Attributname');
          }
          continue;
        }

        if (isForbiddenAttr(attrName)) {
          if (warnings) {
            warnings.push('data-attr: verbotenes Attribut „' + attrName + '“ übersprungen');
          }
          continue;
        }

        var resolved = context.lookup(key);
        if (isEmptyValue(resolved)) {
          element.removeAttribute(attrName);
          continue;
        }

        var str = String(resolved);
        if (KBS.paths.isSafeUrlAttr(attrName)) {
          str = KBS.paths.sanitizeSafeUrl(str, warnings);
          if (str == null) {
            element.removeAttribute(attrName);
            continue;
          }
        }

        try {
          element.setAttribute(attrName, str);
        } catch (err) {
          if (warnings) {
            warnings.push(
              'data-attr: ungültiger Attributname „' + attrName + '“ (' +
              (err && err.message ? err.message : err) + ')'
            );
          }
        }
      }
    }
  });
})(window.KBS);
