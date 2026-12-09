/**
 * Feldtyp date – ISO YYYY-MM-DD (SPEC 5.4).
 */
(function (KBS) {
  'use strict';

  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'date' }),
      value
    );
  }

  KBS.fieldtypes.register('date', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;

      var input = document.createElement('input');
      input.type = 'date';
      input.id = ui.controlId;
      input.value =
        typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '';
      if (ctx && ctx.readOnly) {
        input.disabled = true;
      }
      ui.control.appendChild(input);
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
      var input = element.querySelector('input[type="date"]');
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
