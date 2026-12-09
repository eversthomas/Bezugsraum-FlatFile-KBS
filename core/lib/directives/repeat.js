/**
 * data-repeat – erstes Kind als Vorlage; Dummys entfernen.
 * Leerzeilen zwischen Dummys entfernen; Klone mit Einrückung der Vorlage.
 * Verschachtelung in v1 verboten. Scope ohne Rückgriff auf Seitenfelder.
 * Quelle „pages“: Abfrage über KBS.render.queryPages (SPEC 7.2).
 * Mehrfach-reference (ID-Liste) wird zu Seiteneinträgen aufgelöst.
 */
(function (KBS) {
  'use strict';

  function isWhitespaceText(node) {
    return (
      node &&
      node.nodeType === Node.TEXT_NODE &&
      /^[\s\u00a0]*$/.test(node.nodeValue || '')
    );
  }

  function parsePagesAttrs(element) {
    return {
      type: element.getAttribute('data-type') || '',
      where: element.getAttribute('data-where') || '',
      sort: element.getAttribute('data-sort') || '',
      limit: element.getAttribute('data-limit'),
      offset: element.getAttribute('data-offset'),
      exclude: element.getAttribute('data-exclude') || ''
    };
  }

  function isIdList(value) {
    return (
      Array.isArray(value) &&
      value.length > 0 &&
      value.every(function (v) {
        return typeof v === 'string';
      })
    );
  }

  KBS.directives.register('repeat', {
    phase: 'structure',
    apply: function (element, context) {
      var key = element.getAttribute('data-repeat');
      var value;

      if (key === 'pages') {
        var attrs = parsePagesAttrs(element);
        if (!attrs.type) {
          context.warnings.push(
            'data-repeat="pages": data-type (Seitentyp) fehlt'
          );
        }
        var q = KBS.render.queryPages({
          pages: context.pages,
          fromPage: context.fromPage,
          type: attrs.type || undefined,
          where: attrs.where || undefined,
          sort: attrs.sort || undefined,
          limit: attrs.limit,
          offset: attrs.offset,
          exclude: attrs.exclude || undefined,
          lookup: context.lookup,
          warnings: context.warnings
        });
        value = q.items;
      } else {
        value = context.lookup(key);
        // Mehrfach-reference: Liste von Seiten-IDs → Seiteneinträge
        if (isIdList(value)) {
          value = KBS.render.resolvePageIdList(
            value,
            context.pages,
            context.fromPage,
            context.warnings
          );
        }
      }

      if (context.repeatDepth > 0) {
        context.warnings.push(
          'data-repeat="' + key + '": verschachtelte Repeater sind in v1 nicht erlaubt'
        );
      }

      if (key !== 'pages' && value === undefined) {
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

      // Begleit-Attribute der pages-Abfrage entfernen
      [
        'data-type',
        'data-where',
        'data-sort',
        'data-limit',
        'data-offset',
        'data-exclude'
      ].forEach(function (attr) {
        if (element.hasAttribute(attr)) {
          element.removeAttribute(attr);
        }
      });
    }
  });
})(window.KBS);
