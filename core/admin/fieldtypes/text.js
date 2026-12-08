/**
 * Feldtyp text – Validierung über KBS.validators; reveal über Register (SPEC 2a).
 */
(function (KBS) {
  'use strict';

  /** @type {WeakMap<HTMLElement, { reveal: Function, original: * }>} */
  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'text' }),
      value
    );
  }

  KBS.fieldtypes.register('text', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, { counter: field.maxLength != null });
      ui.onChange = ctx && ctx.onChange;

      var input = document.createElement('input');
      input.type = 'text';
      input.id = ui.controlId;
      // Zeilenumbrüche nicht still entfernen: bei Original mit \n Platzhalter (SPEC 6.1b)
      var hasBreaks = typeof value === 'string' && /[\r\n]/.test(value);
      if (hasBreaks) {
        input.value = String(value).replace(/[\r\n]+/g, ' ');
        input.dataset.kbsOriginalBreaks = '1';
      } else {
        input.value = value == null ? '' : String(value);
      }
      if (field.placeholder) {
        input.placeholder = field.placeholder;
      }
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
          },
          original: value
        });
      }

      return ui.root;
    },

    read: function (element) {
      var ctrl = controllers && controllers.get(element);
      var input = element.querySelector('input');
      if (!input) {
        return '';
      }
      // Unveränderte Zeilenumbrüche aus dem Original erhalten
      if (
        ctrl &&
        typeof ctrl.original === 'string' &&
        /[\r\n]/.test(ctrl.original) &&
        input.dataset.kbsOriginalBreaks === '1'
      ) {
        var normalizedOrig = String(ctrl.original).replace(/[\r\n]+/g, ' ');
        if (input.value === normalizedOrig) {
          return ctrl.original;
        }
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
