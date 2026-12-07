/**
 * data-html – Inhalt als HTML setzen (für richtext).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('html', {
    apply: function (element, value) {
      element.innerHTML = value == null ? '' : String(value);
    }
  });
})(window.KBS);
