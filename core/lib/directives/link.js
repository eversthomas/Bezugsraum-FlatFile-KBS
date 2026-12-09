/**
 * data-link – href auf Seite mit diesem Slug (Stamm-Form, danach Pfadumrechnung).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('link', {
    phase: 'value',
    apply: function (element, context) {
      var slug = String(element.getAttribute('data-link') || '').trim();
      var warnings = context.warnings;
      if (!slug) {
        warnings.push('data-link: leerer Slug');
        return;
      }

      var pages = context.pages || [];
      var target = null;
      for (var i = 0; i < pages.length; i++) {
        if (pages[i] && pages[i].slug === slug) {
          target = pages[i];
          break;
        }
      }

      if (!target) {
        warnings.push(
          'data-link="' + slug + '": keine Seite mit dieser Adresse'
        );
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }
      if (target.status !== 'published') {
        warnings.push(
          'data-link="' +
            slug +
            '": Zielseite „' +
            (target.title || target.id) +
            '“ ist Entwurf und fehlt im Export'
        );
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      var fromPage = {
        id: context.page && context.page.id,
        slug: context.page && context.page.slug
      };
      var href = KBS.paths.pageUrl(fromPage, target);
      element.setAttribute('href', href);
    }
  });
})(window.KBS);
