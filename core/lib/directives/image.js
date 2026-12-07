/**
 * data-image – src/alt setzen; width, height, srcset, sizes entfernen (SPEC 7.2).
 * Wert: { src: "media/…", alt: "…" } (src relativ zum Website-Stamm).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('image', {
    apply: function (element, value, context) {
      if (!value || typeof value !== 'object') {
        if (context && context.warnings) {
          context.warnings.push('data-image: Wert fehlt oder ist kein Objekt');
        }
        return;
      }
      if (element.tagName !== 'IMG') {
        if (context && context.warnings) {
          context.warnings.push(
            'data-image: erwartet <img>, gefunden <' + element.tagName.toLowerCase() + '>'
          );
        }
        return;
      }

      var src = value.src != null ? String(value.src) : '';
      if (src) {
        var safe = KBS.paths.sanitizeSafeUrl(src, context && context.warnings);
        if (safe == null) {
          element.removeAttribute('src');
        } else {
          element.setAttribute('src', safe);
        }
      } else {
        element.setAttribute('src', '');
      }

      element.setAttribute('alt', value.alt != null ? String(value.alt) : '');
      element.removeAttribute('width');
      element.removeAttribute('height');
      element.removeAttribute('srcset');
      element.removeAttribute('sizes');
    }
  });
})(window.KBS);
