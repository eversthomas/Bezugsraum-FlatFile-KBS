/**
 * Feldtyp textarea
 */
(function (KBS) {
  'use strict';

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

      KBS.fieldtypeUi.bindDeferredErrors(input, field, function () {
        return [];
      }, ui);

      ui.root._kbsInput = input;
      ui.root._kbsReveal = function () {
        return ui.revealErrors();
      };
      return ui.root;
    },

    read: function (element) {
      var input = element.querySelector('textarea');
      return input ? input.value : '';
    },

    validate: function (field, value) {
      var msgs = [];
      if (field.required && KBS.isEmpty(value)) {
        msgs.push('„' + (field.label || field.id) + '“ ist ein Pflichtfeld.');
      }
      if (
        typeof value === 'string' &&
        field.maxLength != null &&
        value.length > field.maxLength
      ) {
        msgs.push(
          '„' + (field.label || field.id) + '“ ist zu lang (höchstens ' +
          field.maxLength + ' Zeichen).'
        );
      }
      return msgs;
    }
  });
})(window.KBS);
