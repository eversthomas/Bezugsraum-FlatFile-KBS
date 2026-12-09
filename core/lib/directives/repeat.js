/**
 * data-repeat – erstes Kind als Vorlage; Dummys entfernen.
 * Leerzeilen zwischen Dummys entfernen; Klone mit Einrückung der Vorlage.
 * Quelle „pages“: Abfrage über KBS.render.queryPages (SPEC 7.2).
 * Mehrfach-reference (ID-Liste) wird zu Seiteneinträgen aufgelöst.
 * Verschachtelung (C6): nur Mehrfach-reference innerhalb von pages-Einträgen.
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

  function isPageIdList(value) {
    return (
      Array.isArray(value) &&
      value.every(function (v) {
        return typeof v === 'string';
      })
    );
  }

  function nestWarning(context, key) {
    var path = context.templatePath ? context.templatePath + ': ' : '';
    return (
      path +
      'data-repeat="' +
      key +
      '": Liste in Liste nicht erlaubt (nur Mehrfach-Verweis innerhalb von data-repeat="pages")'
    );
  }

  function removeElement(element) {
    if (element.parentNode) {
      element.parentNode.removeChild(element);
    }
  }

  KBS.directives.register('repeat', {
    phase: 'structure',
    apply: function (element, context) {
      var key = element.getAttribute('data-repeat');
      var value;
      var kind = 'field';

      // K2: data-if="pages" am selben Element vor dem Expandieren auswerten
      if (
        key === 'pages' &&
        element.getAttribute('data-if') === 'pages'
      ) {
        var typeIf = element.getAttribute('data-type') || '';
        if (!typeIf) {
          context.warnings.push(
            (context.templatePath ? context.templatePath + ': ' : '') +
              'data-if="pages" ohne data-type (Seitentyp fehlt)'
          );
          removeElement(element);
          return;
        }
        if (!KBS.render.pagesHasHits(element, context)) {
          removeElement(element);
          return;
        }
        element.removeAttribute('data-if');
      }

      if (key === 'pages') {
        kind = 'pages';
        var attrs = KBS.render.pagesAttrsFromElement(element);
        if (!attrs.type) {
          context.warnings.push(
            'data-repeat="pages": data-type (Seitentyp) fehlt'
          );
        }
        var q = KBS.render.queryPagesFromElement(element, context);
        value = q.items;
      } else {
        value = context.lookup(key);
        // Mehrfach-reference: Liste von Seiten-IDs → Seiteneinträge
        if (isPageIdList(value)) {
          kind = 'ref';
          value = KBS.render.resolvePageIdList(
            value,
            context.pages,
            context.fromPage,
            context.warnings
          );
        } else {
          kind = 'repeater';
        }
      }

      var stack = context.repeatStack || [];
      if (context.repeatDepth > 0) {
        var parent = stack.length ? stack[stack.length - 1] : null;
        var allowed =
          parent &&
          parent.kind === 'pages' &&
          kind === 'ref' &&
          key !== 'pages';
        if (!allowed) {
          context.warnings.push(nestWarning(context, key));
          removeElement(element);
          return;
        }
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
      stack.push({ kind: kind, key: key });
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
      stack.pop();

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
