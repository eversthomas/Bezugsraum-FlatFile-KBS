/**
 * data-partial – Platzhalter durch Partial ersetzen.
 * Parsing über <template>, Rekursionsschutz über Namenskette, max. Tiefe 10.
 * Verschachtelte Partials werden rekursiv mitgeführter Kette aufgelöst.
 */
(function (KBS) {
  'use strict';

  var MAX_DEPTH = 10;

  function expandNested(root, context) {
    if (!root || root.nodeType !== 1) {
      return;
    }
    while (root.isConnected) {
      var el = null;
      // querySelector findet die Wurzel selbst nicht
      if (root.hasAttribute && root.hasAttribute('data-partial')) {
        el = root;
      } else if (root.querySelector) {
        el = root.querySelector('[data-partial]');
      }
      if (!el) {
        break;
      }
      var replacingRoot = el === root;
      KBS.directives.get('partial').apply(el, context);
      if (replacingRoot) {
        break;
      }
    }
  }

  KBS.directives.register('partial', {
    phase: 'partial',
    apply: function (element, context) {
      var name = element.getAttribute('data-partial');
      var parentChain = context.partialChain || [];

      if (parentChain.indexOf(name) !== -1) {
        context.warnings.push('data-partial: Rekursion bei „' + name + '“ abgebrochen');
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }
      if (parentChain.length >= MAX_DEPTH) {
        context.warnings.push('data-partial: maximale Tiefe ' + MAX_DEPTH + ' erreicht');
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      var html = context.partials && context.partials[name];
      if (html == null) {
        context.warnings.push('data-partial: „' + name + '“ nicht gefunden');
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      var partialPath = (context.partialPaths && context.partialPaths[name]) ||
        ('templates/partials/' + name + '.html');

      var parsed = new DOMParser().parseFromString(
        '<body><template id="kbs-partial-root">' + html + '</template></body>',
        'text/html'
      );
      var tpl = parsed.getElementById('kbs-partial-root');
      if (!tpl || !tpl.content) {
        context.warnings.push('data-partial: „' + name + '“ konnte nicht geparst werden');
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      var wrap = parsed.createElement('div');
      wrap.appendChild(tpl.content.cloneNode(true));
      KBS.paths.rebaseToSitePaths(wrap, partialPath);

      var doc = element.ownerDocument;
      var parent = element.parentNode;
      var inserted = [];
      while (wrap.firstChild) {
        var child = wrap.firstChild;
        wrap.removeChild(child);
        var imported = doc.importNode(child, true);
        parent.insertBefore(imported, element);
        inserted.push(imported);
      }
      parent.removeChild(element);

      context.partialChain = parentChain.concat([name]);
      try {
        for (var i = 0; i < inserted.length; i++) {
          expandNested(inserted[i], context);
        }
      } finally {
        context.partialChain = parentChain;
      }
    }
  });
})(window.KBS);
