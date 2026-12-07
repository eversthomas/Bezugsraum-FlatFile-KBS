/**
 * data-if – Element entfernen, wenn der Wert leer ist.
 */
(function (KBS) {
  'use strict';

  function isEmpty(value) {
    if (value == null) {
      return true;
    }
    if (value === false) {
      return true;
    }
    if (typeof value === 'string' && value.trim() === '') {
      return true;
    }
    if (Array.isArray(value) && value.length === 0) {
      return true;
    }
    // Bildobjekt ohne src
    if (typeof value === 'object' && !Array.isArray(value) && Object.prototype.hasOwnProperty.call(value, 'src')) {
      return !value.src;
    }
    return false;
  }

  KBS.directives.register('if', {
    apply: function (element, value) {
      if (isEmpty(value)) {
        if (element.parentNode) {
          element.parentNode.removeChild(element);
        }
      }
    }
  });
})(window.KBS);
