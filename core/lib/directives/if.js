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
      if (value === undefined) {
        context.warnings.push('Kein Wert für data-if="' + key + '"');
      }
      if (KBS.isEmpty(value)) {
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
      }
    }
  });
})(window.KBS);
