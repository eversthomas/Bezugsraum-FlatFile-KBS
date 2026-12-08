/**
 * Feldtyp text – bei Zeilenumbrüchen als textarea (SPEC 6.1b).
 */
(function (KBS) {
  'use strict';

  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'text' }),
      value
    );
  }

  function normalizeNl(s) {
    return String(s).replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  }

  KBS.fieldtypes.register('text', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, { counter: field.maxLength != null });
      ui.onChange = ctx && ctx.onChange;

      var hasBreaks = typeof value === 'string' && /[\r\n]/.test(value);
      var input = document.createElement(hasBreaks ? 'textarea' : 'input');
      if (!hasBreaks) {
        input.type = 'text';
      } else {
        input.rows = field.rows || 3;
      }
      input.id = ui.controlId;
      input.value = value == null ? '' : String(value);
      if (field.placeholder) {
        input.placeholder = field.placeholder;
      }
      if (ctx && ctx.readOnly) {
        input.disabled = true;
      }
      ui.control.appendChild(input);
      ui.setCount(String(input.value).length, field.maxLength);

      var dirty = false;
      KBS.fieldtypeUi.bindDeferredErrors(input, field, validateField, ui);

      var origOnChange = ui.onChange;
      input.addEventListener('input', function () {
        dirty = true;
      });
      // bindDeferredErrors ruft onChange bereits – dirty setzen zusätzlich
      ui.onChange = function (detail) {
        dirty = true;
        if (origOnChange) {
          origOnChange(detail);
        }
      };

      if (controllers) {
        controllers.set(ui.root, {
          reveal: function () {
            return ui.revealErrors();
          },
          original: value,
          isDirty: function () {
            return dirty;
          }
        });
      }

      return ui.root;
    },

    read: function (element) {
      var ctrl = controllers && controllers.get(element);
      var input = element.querySelector('input, textarea');
      if (!input) {
        return '';
      }
      if (
        ctrl &&
        typeof ctrl.original === 'string' &&
        !ctrl.isDirty() &&
        normalizeNl(input.value) === normalizeNl(ctrl.original)
      ) {
        return ctrl.original;
      }
      return input.value;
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
