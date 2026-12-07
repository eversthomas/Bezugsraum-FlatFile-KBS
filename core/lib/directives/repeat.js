/**
 * data-repeat – erstes Kind-Element als Vorlage für jeden Eintrag;
 * weitere Kinder (Dummys) werden entfernt.
 * Innerhalb gilt ein neuer Scope (Repeater-Felder bzw. nav-Eintrag).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('repeat', {
    apply: function (element, value, context) {
      var items = Array.isArray(value) ? value : [];
      var children = [];
      for (var c = 0; c < element.children.length; c++) {
        children.push(element.children[c]);
      }

      if (!children.length) {
        if (context && context.warnings) {
          context.warnings.push('data-repeat: kein Kind-Element als Vorlage');
        }
        return;
      }

      var template = children[0];
      // Dummy-Kopien entfernen
      for (var i = 1; i < children.length; i++) {
        element.removeChild(children[i]);
      }
      element.removeChild(template);

      var doc = element.ownerDocument;
      for (var n = 0; n < items.length; n++) {
        var clone = template.cloneNode(true);
        element.appendChild(clone);

        // Scope für diesen Eintrag
        context.scopes.push(items[n] && typeof items[n] === 'object' ? items[n] : {});
        try {
          // Markierungen innerhalb des Klons anwenden (ohne partial/repeat-Verschachtelung v1)
          context.applyInside(clone);
        } finally {
          context.scopes.pop();
        }
      }
    }
  });
})(window.KBS);
