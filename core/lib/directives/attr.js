/**
 * data-attr – Attribute aus Kontextwerten setzen.
 * Syntax: "href:url; aria-current:current"
 * Leere Werte entfernen das Attribut.
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('attr', {
    apply: function (element, value, context) {
      // value ist hier der Roh-String aus dem Attribut; Lookup macht die Direktive selbst,
      // weil mehrere Schlüssel vorkommen. Der Renderer übergibt den Attributwert unverändert
      // und setzt lookup am Kontext.
      var spec = value;
      if (spec == null || spec === '') {
        return;
      }
      var parts = String(spec).split(';');
      for (var i = 0; i < parts.length; i++) {
        var part = parts[i].trim();
        if (!part) {
          continue;
        }
        var colon = part.indexOf(':');
        if (colon === -1) {
          if (context && context.warnings) {
            context.warnings.push('data-attr: ungültiges Paar „' + part + '“');
          }
          continue;
        }
        var attrName = part.slice(0, colon).trim();
        var key = part.slice(colon + 1).trim();
        var resolved = context.lookup(key);
        if (resolved == null || resolved === '') {
          element.removeAttribute(attrName);
        } else {
          element.setAttribute(attrName, String(resolved));
        }
      }
    }
  });
})(window.KBS);
