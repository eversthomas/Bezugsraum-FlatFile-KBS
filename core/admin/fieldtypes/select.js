/**
 * Feldtyp select – options als Strings oder {value,label} (SPEC 5.4).
 */
(function (KBS) {
  'use strict';

  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'select' }),
      value
    );
  }

  function optionsOf(field) {
    if (KBS.validators.selectOptions) {
      return KBS.validators.selectOptions(field);
    }
    var raw = field.options || [];
    return (Array.isArray(raw) ? raw : []).map(function (opt) {
      if (typeof opt === 'string') {
        return { value: opt, label: opt };
      }
      if (opt && typeof opt === 'object') {
        var v = opt.value != null ? String(opt.value) : '';
        return { value: v, label: opt.label != null ? String(opt.label) : v };
      }
      return { value: '', label: '' };
    });
  }

  KBS.fieldtypes.register('select', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;

      var select = document.createElement('select');
      select.id = ui.controlId;
      if (ctx && ctx.readOnly) {
        select.disabled = true;
      }

      var empty = document.createElement('option');
      empty.value = '';
      empty.textContent = field.placeholder || 'Bitte wählen …';
      select.appendChild(empty);

      optionsOf(field).forEach(function (opt) {
        var o = document.createElement('option');
        o.value = opt.value;
        o.textContent = opt.label;
        select.appendChild(o);
      });

      select.value = typeof value === 'string' ? value : '';
      ui.control.appendChild(select);
      KBS.fieldtypeUi.bindDeferredErrors(select, field, validateField, ui);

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
      var select = element.querySelector('select');
      return select ? select.value : '';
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
