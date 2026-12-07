/**
 * data-repeat – erstes Kind als Vorlage; Dummys entfernen.
 * Verschachtelung in v1 verboten. Scope ohne Rückgriff auf Seitenfelder.
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('repeat', {
    phase: 'structure',
    apply: function (element, context) {
      var key = element.getAttribute('data-repeat');
      var value = context.lookup(key);

      if (context.repeatDepth > 0) {
        context.warnings.push(
          'data-repeat="' + key + '": verschachtelte Repeater sind in v1 nicht erlaubt'
        );
      }

      if (value === undefined) {
        context.warnings.push('Kein Wert für data-repeat="' + key + '"');
      }
      if (value != null && !Array.isArray(value)) {
        context.warnings.push('data-repeat="' + key + '": Wert ist keine Liste');
        value = [];
      }

      var items = Array.isArray(value) ? value : [];
      var children = [];
      for (var c = 0; c < element.children.length; c++) {
        children.push(element.children[c]);
      }

      if (!children.length) {
        context.warnings.push('data-repeat: kein Kind-Element als Vorlage');
        return;
      }

      var template = children[0];
      for (var i = 1; i < children.length; i++) {
        element.removeChild(children[i]);
      }
      element.removeChild(template);

      for (var n = 0; n < items.length; n++) {
        var clone = template.cloneNode(true);
        element.appendChild(clone);

        var item = items[n] && typeof items[n] === 'object' ? items[n] : {};
        context.scopes.push(item);
        context.repeatDepth = (context.repeatDepth || 0) + 1;
        try {
          // condition + value im Klon (keine weiteren Partials/Structures hier nötig)
          if (context.applyInside) {
            context.applyInside(clone);
          }
        } finally {
          context.repeatDepth -= 1;
          context.scopes.pop();
        }
      }
    }
  });
})(window.KBS);
