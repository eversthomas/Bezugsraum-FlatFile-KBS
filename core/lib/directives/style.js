/**
 * data-style – erlaubte CSS-Eigenschaften aus Werten (SPEC 7.2).
 * Props: color, background, background-color, border-color, --custom.
 * Werte nur Farben: Hex, transparent, currentColor, rgb()/rgba()/hsl().
 */
(function (KBS) {
  'use strict';

  var ALLOWED_PROPS = {
    color: true,
    background: true,
    'background-color': true,
    'border-color': true
  };

  var HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  var RGB_RE = /^rgba?\(\s*[\d.]+\s*,\s*[\d.]+\s*,\s*[\d.]+(\s*,\s*[\d.]+\s*)?\)$/i;
  var HSL_RE = /^hsla?\(\s*[\d.]+\s*,\s*[\d.]+%\s*,\s*[\d.]+%(\s*,\s*[\d.]+\s*)?\)$/i;

  function isCustomProp(name) {
    return /^--[A-Za-z0-9_-]+$/.test(name);
  }

  function isAllowedProp(name) {
    return ALLOWED_PROPS[name] === true || isCustomProp(name);
  }

  function isColorValue(value) {
    var v = String(value).trim();
    if (!v) {
      return false;
    }
    if (/url\s*\(/i.test(v) || /expression\s*\(/i.test(v) || /;/i.test(v)) {
      return false;
    }
    if (v === 'transparent' || v === 'currentColor') {
      return true;
    }
    if (HEX_RE.test(v)) {
      return true;
    }
    if (RGB_RE.test(v) || HSL_RE.test(v)) {
      return true;
    }
    return false;
  }

  KBS.directives.register('style', {
    phase: 'value',
    apply: function (element, context) {
      var spec = element.getAttribute('data-style');
      if (spec == null || spec === '') {
        return;
      }
      var warnings = context.warnings;
      var parts = String(spec).split(';');
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i].trim();
        if (!part) {
          continue;
        }
        var colon = part.indexOf(':');
        if (colon === -1) {
          warnings.push('data-style: ungültiges Paar „' + part + '“');
          continue;
        }
        var prop = part.slice(0, colon).trim();
        var key = part.slice(colon + 1).trim();
        if (!prop || !key) {
          warnings.push('data-style: ungültiges Paar „' + part + '“');
          continue;
        }
        if (!isAllowedProp(prop)) {
          warnings.push(
            'data-style: Eigenschaft „' + prop + '“ ist nicht erlaubt'
          );
          continue;
        }
        var resolved = context.lookup(key);
        if (resolved === undefined) {
          warnings.push('Kein Wert für data-style-Schlüssel „' + key + '“');
          continue;
        }
        if (KBS.isEmpty(resolved)) {
          continue;
        }
        var str = String(resolved).trim();
        if (!isColorValue(str)) {
          warnings.push(
            'data-style: ungültiger Farbwert für „' + prop + '“ – übersprungen'
          );
          continue;
        }
        try {
          element.style.setProperty(prop, str);
        } catch (err) {
          warnings.push(
            'data-style: konnte „' + prop + '“ nicht setzen'
          );
        }
      }
    }
  });
})(window.KBS);
