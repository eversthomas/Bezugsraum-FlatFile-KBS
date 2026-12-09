/**
 * data-attr – Attribute aus Kontextwerten (SPEC 7.2).
 * Verboten: on*, srcdoc. URL-Attribute werden bereinigt.
 */
(function (KBS) {
  'use strict';

  function isForbiddenAttr(name) {
    var n = String(name).toLowerCase();
    return n.indexOf('on') === 0 || n === 'srcdoc';
  }

  KBS.directives.register('attr', {
    phase: 'value',
    apply: function (element, context) {
      var spec = element.getAttribute('data-attr');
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
          warnings.push('data-attr: ungültiges Paar „' + part + '“');
          continue;
        }
        var attrName = part.slice(0, colon).trim();
        var key = part.slice(colon + 1).trim();

        if (!attrName) {
          warnings.push('data-attr: leerer Attributname');
          continue;
        }

        if (isForbiddenAttr(attrName)) {
          warnings.push('data-attr: verbotenes Attribut „' + attrName + '“ übersprungen');
          continue;
        }

        var resolved = context.lookup(key);
        if (resolved === undefined) {
          warnings.push('Kein Wert für data-attr-Schlüssel „' + key + '“');
          element.removeAttribute(attrName);
          continue;
        }
        if (KBS.isEmpty(resolved)) {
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
          warnings.push(
            'data-attr: ungültiger Attributname „' + attrName + '“ (' +
            (err && err.message ? err.message : err) + ')'
          );
          continue;
        }

        // K1: target="_blank" aus link-Feld → rel="noopener" ergänzen
        if (
          String(attrName).toLowerCase() === 'target' &&
          str === '_blank' &&
          /\.target$/.test(key)
        ) {
          var rel = element.getAttribute('rel') || '';
          var relParts = rel.split(/\s+/).filter(Boolean);
          if (relParts.indexOf('noopener') === -1) {
            relParts.push('noopener');
            element.setAttribute('rel', relParts.join(' '));
          }
        }
      }
    }
  });
})(window.KBS);
