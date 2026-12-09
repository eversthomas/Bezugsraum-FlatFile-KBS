/**
 * Feldtyp color – Hex #RGB / #RRGGBB (SPEC 5.4).
 */
(function (KBS) {
  'use strict';

  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var HEX_RE = /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'color' }),
      value
    );
  }

  function expandHex(hex) {
    if (!hex || typeof hex !== 'string') {
      return '#000000';
    }
    var t = hex.trim();
    if (/^#[0-9a-fA-F]{6}$/.test(t)) {
      return t;
    }
    if (/^#[0-9a-fA-F]{3}$/.test(t)) {
      return (
        '#' +
        t.charAt(1) +
        t.charAt(1) +
        t.charAt(2) +
        t.charAt(2) +
        t.charAt(3) +
        t.charAt(3)
      );
    }
    return '#000000';
  }

  KBS.fieldtypes.register('color', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;
      var readOnly = !!(ctx && ctx.readOnly);

      var row = KBS.fieldtypeUi.el('div', 'kbs-color-row');
      var text = document.createElement('input');
      text.type = 'text';
      text.id = ui.controlId;
      text.placeholder = field.placeholder || '#2F5FFF';
      text.value = typeof value === 'string' ? value : '';
      text.spellcheck = false;
      if (readOnly) {
        text.disabled = true;
      }

      var picker = document.createElement('input');
      picker.type = 'color';
      picker.setAttribute('aria-label', (field.label || field.id) + ' Farbwähler');
      picker.value = expandHex(text.value);
      if (readOnly) {
        picker.disabled = true;
      }

      row.appendChild(text);
      row.appendChild(picker);
      ui.control.appendChild(row);

      var revealed = false;
      function runValidate() {
        var msgs = validateField(field, text.value) || [];
        if (revealed) {
          ui.setErrors(msgs);
        }
        return msgs;
      }

      text.addEventListener('input', function () {
        if (HEX_RE.test(text.value.trim())) {
          picker.value = expandHex(text.value.trim());
        }
        if (revealed) {
          runValidate();
        }
        if (typeof ui.onChange === 'function') {
          ui.onChange();
        }
      });
      text.addEventListener('blur', function () {
        revealed = true;
        runValidate();
      });
      picker.addEventListener('input', function () {
        text.value = picker.value.toUpperCase();
        if (revealed) {
          runValidate();
        }
        if (typeof ui.onChange === 'function') {
          ui.onChange();
        }
      });

      ui.revealErrors = function () {
        revealed = true;
        return runValidate();
      };

      if (controllers) {
        controllers.set(ui.root, {
          reveal: function () {
            return ui.revealErrors();
          }
        });
      }
      return ui.root;
    },

    read: function (element) {
      var input = element.querySelector('input[type="text"]');
      return input ? input.value.trim() : '';
    },

    validate: function (field, value) {
      return validateField(field, value);
    },

    reveal: function (element) {
      var ctrl = controllers && controllers.get(element);
      return ctrl && ctrl.reveal ? ctrl.reveal() : [];
    }
  });
})(window.KBS);
