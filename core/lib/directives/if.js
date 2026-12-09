/**
 * data-if – Element entfernen, wenn der Wert leer ist (KBS.isEmpty).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('if', {
    phase: 'condition',
    apply: function (element, context) {
      var key = element.getAttribute('data-if');
      var value = context.lookup(key);
      // Fehlender Schlüssel (undefined) ist der Normalfall für optionale Felder
      // (SPEC 6.1b) – keine Warnung. Unbekannte Markierungen prüft check.js.
      if (KBS.isEmpty(value)) {
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
      }
    }
  });
})(window.KBS);
