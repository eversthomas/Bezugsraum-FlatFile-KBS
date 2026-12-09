/**
 * data-class – Klasse setzen oder entfernen je nach Wert (Phase value).
 * Syntax: data-class="klasse:schlüssel; andere:anderer"
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('class', {
    phase: 'value',
    apply: function (element, context) {
      var spec = element.getAttribute('data-class');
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
          warnings.push('data-class: ungültiges Paar „' + part + '“');
          continue;
        }
        var className = part.slice(0, colon).trim();
        var key = part.slice(colon + 1).trim();
        if (!className || !key) {
          warnings.push('data-class: ungültiges Paar „' + part + '“');
          continue;
        }
        var resolved = context.lookup(key);
        var on = resolved !== undefined && !KBS.isEmpty(resolved);
        if (on) {
          element.classList.add(className);
        } else {
          element.classList.remove(className);
        }
      }
    }
  });
})(window.KBS);
