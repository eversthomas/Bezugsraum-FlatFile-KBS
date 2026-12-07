/**
 * data-image – src/alt aus Bildobjekt setzen, width/height entfernen.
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
          context.warnings.push('data-image: erwartet <img>, gefunden <' + element.tagName.toLowerCase() + '>');
        }
        return;
      }
      element.setAttribute('src', value.src != null ? String(value.src) : '');
      element.setAttribute('alt', value.alt != null ? String(value.alt) : '');
      element.removeAttribute('width');
      element.removeAttribute('height');
    }
  });
})(window.KBS);
