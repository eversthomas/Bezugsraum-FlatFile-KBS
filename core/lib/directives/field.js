/**
 * data-field – Textinhalt setzen (textContent + <br>-Knoten).
 */
(function (KBS) {
  'use strict';

  KBS.directives.register('field', {
    phase: 'value',
    apply: function (element, context) {
      var key = element.getAttribute('data-field');
      var value = context.lookup(key);

      if (value === undefined) {
        context.warnings.push('Kein Wert für data-field="' + key + '"');
        element.textContent = '';
        return;
      }
      if (value !== null && typeof value === 'object') {
        context.warnings.push('data-field="' + key + '": Objekt nicht erlaubt');
        element.textContent = '';
        return;
      }
      if (value == null) {
        element.textContent = '';
        return;
      }

      var text = String(value);
      // Formularfelder: echte Zeilenumbrüche, kein <br>
      if (element.tagName === 'TEXTAREA' || element.tagName === 'INPUT') {
        element.value = text;
        element.textContent = text;
        return;
      }
      // Sonst: textContent + echte <br>-Knoten (kein innerHTML)
      element.textContent = '';
      var parts = text.split(/\r\n|\r|\n/);
      var doc = element.ownerDocument;
      for (var i = 0; i < parts.length; i++) {
        if (i > 0) {
          element.appendChild(doc.createElement('br'));
        }
        if (parts[i]) {
          element.appendChild(doc.createTextNode(parts[i]));
        }
      }
    }
  });
})(window.KBS);
