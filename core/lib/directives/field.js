/**
 * data-field – Textinhalt setzen (HTML-escaped, Zeilenumbrüche → <br>).
 */
(function (KBS) {
  'use strict';

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  KBS.directives.register('field', {
    apply: function (element, value) {
      if (value == null) {
        element.textContent = '';
        return;
      }
      // Escaped + \n → <br> (auch \n\n → <br><br>), keine zusätzlichen <p>
      var html = escapeHtml(value).replace(/\r\n|\r|\n/g, '<br>');
      element.innerHTML = html;
    }
  });
})(window.KBS);
