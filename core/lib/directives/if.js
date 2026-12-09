/**
 * data-if – Element entfernen, wenn der Wert leer ist (KBS.isEmpty).
 * data-if="pages": wahr bei Treffern der pages-Abfrage (SPEC 7.2, K2).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('if', {
    phase: 'condition',
    apply: function (element, context) {
      var key = element.getAttribute('data-if');
      if (key === 'pages') {
        var hasRepeatPages =
          element.getAttribute('data-repeat') === 'pages';
        var type = element.getAttribute('data-type') || '';
        if (!type && !hasRepeatPages) {
          context.warnings.push(
            (context.templatePath ? context.templatePath + ': ' : '') +
              'data-if="pages" ohne data-type (Seitentyp fehlt)'
          );
          if (element.parentNode) {
            element.parentNode.removeChild(element);
          }
          return;
        }
        if (!type && hasRepeatPages) {
          // Typ kommt vom Repeat-Attribut am selben Element; fehlend → Repeat warnt
          context.warnings.push(
            (context.templatePath ? context.templatePath + ': ' : '') +
              'data-if="pages" ohne data-type (Seitentyp fehlt)'
          );
          if (element.parentNode) {
            element.parentNode.removeChild(element);
          }
          return;
        }
        if (!KBS.render.pagesHasHits(element, context)) {
          if (element.parentNode) {
            element.parentNode.removeChild(element);
          }
        }
        return;
      }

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
