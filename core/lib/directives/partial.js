/**
 * data-partial – Platzhalter-Element vollständig durch Partial-Inhalt ersetzen.
 * Pfade im Partial werden zuerst relativ zur Partial-Datei aufgelöst (SPEC 7.5).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('partial', {
    apply: function (element, name, context) {
      var html = context.partials && context.partials[name];
      if (html == null) {
        if (context.warnings) {
          context.warnings.push('data-partial: „' + name + '“ nicht gefunden');
        }
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      var partialPath = (context.partialPaths && context.partialPaths[name]) ||
        ('templates/partials/' + name + '.html');

      // Fragment parsen (Partial ohne html/body)
      var parsed = new DOMParser().parseFromString(
        '<div id="kbs-partial-root">' + html + '</div>',
        'text/html'
      );
      var wrap = parsed.getElementById('kbs-partial-root');
      if (!wrap) {
        if (context.warnings) {
          context.warnings.push('data-partial: „' + name + '“ konnte nicht geparst werden');
        }
        return;
      }

      // Pfade relativ zur Partial-Datei → projekt-relativ
      KBS.paths.rebaseToSitePaths(wrap, partialPath);

      var doc = element.ownerDocument;
      var parent = element.parentNode;
      var frag = doc.createDocumentFragment();
      // Knoten aus dem Parser-Dokument verschieben/klonen – firstChild sonst nie leer
      while (wrap.firstChild) {
        var child = wrap.firstChild;
        wrap.removeChild(child);
        frag.appendChild(doc.importNode(child, true));
      }
      parent.insertBefore(frag, element);
      parent.removeChild(element);
    }
  });
})(window.KBS);
