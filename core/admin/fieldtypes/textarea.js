/**
 * Feldtyp textarea – Validierung über KBS.validators; reveal über Register.
 */
(function (KBS) {
  'use strict';

  /** @type {WeakMap<HTMLElement, { reveal: Function }>} */
  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'textarea' }),
      value
    );
  }

  KBS.fieldtypes.register('textarea', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, { counter: field.maxLength != null });
      ui.onChange = ctx && ctx.onChange;

      var input = document.createElement('textarea');
      input.id = ui.controlId;
      input.value = value == null ? '' : String(value);
      input.rows = field.rows || 4;
      if (ctx && ctx.readOnly) {
        input.disabled = true;
      }
      ui.control.appendChild(input);
      ui.setCount(input.value.length, field.maxLength);

      KBS.fieldtypeUi.bindDeferredErrors(input, field, validateField, ui);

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
      var input = element.querySelector('textarea');
      return input ? input.value : '';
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
