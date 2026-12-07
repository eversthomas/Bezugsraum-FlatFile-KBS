/**
 * data-html – Inhalt als HTML setzen (richtext).
 * Markierungen im eingefügten HTML werden nicht ausgewertet (Snapshot in render.js).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('html', {
    phase: 'value',
    apply: function (element, context) {
      var key = element.getAttribute('data-html');
      var value = context.lookup(key);
      if (value === undefined) {
        context.warnings.push('Kein Wert für data-html="' + key + '"');
        element.innerHTML = '';
        return;
      }
      element.innerHTML = value == null ? '' : String(value);
    }
  });
})(window.KBS);
