/**
 * data-image – src/alt setzen; width/height/srcset/sizes entfernen.
 * Leerer Wert → ganzes <img> entfernen (kein Dummy bleibt stehen).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('image', {
    phase: 'value',
    apply: function (element, context) {
      var key = element.getAttribute('data-image');
      var value = context.lookup(key);

      if (value === undefined) {
        context.warnings.push('Kein Wert für data-image="' + key + '"');
      }

      if (element.tagName !== 'IMG') {
        context.warnings.push(
          'data-image: erwartet <img>, gefunden <' + element.tagName.toLowerCase() + '>'
        );
        return;
      }

      if (KBS.isEmpty(value)) {
        context.warnings.push('data-image="' + key + '": leerer Wert, Element entfernt');
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      if (typeof value !== 'object') {
        context.warnings.push('data-image="' + key + '": Wert ist kein Objekt');
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      var src = value.src != null ? String(value.src) : '';
      var safe = KBS.paths.sanitizeSafeUrl(src, context.warnings);
      if (safe == null) {
        context.warnings.push('data-image="' + key + '": unsichere oder leere URL, Element entfernt');
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
        return;
      }

      element.setAttribute('src', safe);
      element.setAttribute('alt', value.alt != null ? String(value.alt) : '');
      element.removeAttribute('width');
      element.removeAttribute('height');
      element.removeAttribute('srcset');
      element.removeAttribute('sizes');
    }
  });
})(window.KBS);
