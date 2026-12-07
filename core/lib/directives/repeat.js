/**
 * data-repeat – erstes Kind als Vorlage; Dummys entfernen.
 * Leerzeilen zwischen Dummys entfernen; Klone mit Einrückung der Vorlage.
 * Verschachtelung in v1 verboten. Scope ohne Rückgriff auf Seitenfelder.
 */
(function (KBS) {
  'use strict';

  function isWhitespaceText(node) {
    return node &&
      node.nodeType === Node.TEXT_NODE &&
      /^[\s\u00a0]*$/.test(node.nodeValue || '');
  }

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
      var childElements = [];
      for (var c = 0; c < element.children.length; c++) {
        childElements.push(element.children[c]);
      }

      if (!childElements.length) {
        context.warnings.push('data-repeat: kein Kind-Element als Vorlage');
        return;
      }

      var template = childElements[0];
      var indent = '\n';
      var prev = template.previousSibling;
      if (isWhitespaceText(prev)) {
        indent = prev.nodeValue;
      }

      var trailing = '';
      var lastEl = childElements[childElements.length - 1];
      var after = lastEl.nextSibling;
      if (isWhitespaceText(after)) {
        trailing = after.nodeValue;
      }

      // Alle Kindknoten entfernen (Elemente und Leerzeilen/Whitespace)
      while (element.firstChild) {
        element.removeChild(element.firstChild);
      }

      var doc = element.ownerDocument;
      for (var n = 0; n < items.length; n++) {
        if (indent) {
          element.appendChild(doc.createTextNode(indent));
        }
        var clone = template.cloneNode(true);
        element.appendChild(clone);

        var item = items[n] && typeof items[n] === 'object' ? items[n] : {};
        context.scopes.push(item);
        context.repeatDepth = (context.repeatDepth || 0) + 1;
        try {
          if (context.applyInside) {
            context.applyInside(clone);
          }
        } finally {
          context.repeatDepth -= 1;
          context.scopes.pop();
        }
      }

      if (trailing) {
        element.appendChild(doc.createTextNode(trailing));
      }
    }
  });
})(window.KBS);
