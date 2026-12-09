/**
 * data-count="pages" – Text = Anzahl nach Filter (SPEC 7.2).
 * Dieselben Attribute wie data-repeat="pages" (ohne limit/offset-Wirkung auf die Zahl).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('count', {
    phase: 'value',
    apply: function (element, context) {
      var key = element.getAttribute('data-count');
      if (key !== 'pages') {
        context.warnings.push(
          'data-count="' + key + '": nur „pages“ wird unterstützt'
        );
        element.textContent = '';
        return;
      }

      var type = element.getAttribute('data-type') || '';
      if (!type) {
        context.warnings.push('data-count="pages": data-type (Seitentyp) fehlt');
      }

      var q = KBS.render.queryPages({
        pages: context.pages,
        fromPage: context.fromPage,
        type: type || undefined,
        where: element.getAttribute('data-where') || undefined,
        exclude: element.getAttribute('data-exclude') || undefined,
        lookup: context.lookup,
        warnings: context.warnings
      });

      element.textContent = String(q.count);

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
