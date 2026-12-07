/**
 * Gemeinsame Helfer für Feldtypen (kein eigener Register-Eintrag).
 */
(function (KBS) {
  'use strict';

  if (!KBS) {
    throw new Error('fieldtypes/_shared: kbs.js zuerst laden');
  }

  function el(tag, className) {
    var node = document.createElement(tag);
    if (className) {
      node.className = className;
    }
    return node;
  }

  /**
   * Baut die Feldhülle: Label, Help, Control-Slot, Counter, Errors.
   * @returns {{ root: HTMLElement, control: HTMLElement, setErrors: Function, setCount: Function }}
   */
  function wrapField(field, opts) {
    opts = opts || {};
    var root = el('div', 'kbs-field');
    root.dataset.fieldId = field.id || '';

    var label = el('label');
    var labelText = field.label || field.id || '';
    if (field.required) {
      labelText += ' *';
    }
    label.textContent = labelText;
    var controlId = 'kbs-f-' + (field.id || Math.random().toString(36).slice(2));
    label.setAttribute('for', controlId);
    root.appendChild(label);

    if (field.help) {
      var help = el('p', 'help');
      help.textContent = field.help;
      root.appendChild(help);
    }

    var controlHost = el('div', 'kbs-field-control');
    root.appendChild(controlHost);

    var counter = null;
    if (opts.counter) {
      counter = el('div', 'counter');
      counter.setAttribute('aria-live', 'polite');
      root.appendChild(counter);
    }

    var errors = el('ul', 'errors');
    errors.hidden = true;
    root.appendChild(errors);

    function setErrors(list) {
      errors.innerHTML = '';
      var msgs = (list || []).filter(Boolean);
      if (!msgs.length) {
        errors.hidden = true;
        root.classList.remove('is-invalid');
        return;
      }
      msgs.forEach(function (msg) {
        var li = document.createElement('li');
        li.textContent = msg;
        errors.appendChild(li);
      });
      errors.hidden = false;
      root.classList.add('is-invalid');
    }

    function setCount(len, max) {
      if (!counter) {
        return;
      }
      if (max == null) {
        counter.textContent = len + ' Zeichen';
        counter.classList.remove('is-over');
        return;
      }
      counter.textContent = len + ' / ' + max;
      if (len > max) {
        counter.classList.add('is-over');
      } else {
        counter.classList.remove('is-over');
      }
    }

    return {
      root: root,
      control: controlHost,
      controlId: controlId,
      setErrors: setErrors,
      setCount: setCount
    };
  }

  /**
   * Fehleranzeige: erst blur/save; danach live zurücknehmen (SPEC 8a).
   */
  function bindDeferredErrors(input, field, validateFn, ui) {
    var revealed = false;

    function run() {
      var value = input.value;
      var msgs = validateFn(field, value) || [];
      if (field.maxLength != null && String(value).length > field.maxLength) {
        msgs = msgs.concat([
          'Höchstens ' + field.maxLength + ' Zeichen (aktuell ' + String(value).length + ').'
        ]);
      }
      if (field.required && KBS.isEmpty(value)) {
        msgs = msgs.concat(['Dieses Feld ist ein Pflichtfeld.']);
      }
      // Duplikate vermeiden
      var seen = Object.create(null);
      msgs = msgs.filter(function (m) {
        if (seen[m]) {
          return false;
        }
        seen[m] = true;
        return true;
      });
      if (revealed) {
        ui.setErrors(msgs);
      }
      return msgs;
    }

    input.addEventListener('input', function () {
      if (ui.setCount) {
        ui.setCount(input.value.length, field.maxLength);
      }
      if (revealed) {
        run();
      }
      if (typeof ui.onChange === 'function') {
        ui.onChange();
      }
    });

    input.addEventListener('blur', function () {
      revealed = true;
      run();
    });

    ui.revealErrors = function () {
      revealed = true;
      return run();
    };

    ui.clearReveal = function () {
      revealed = false;
      ui.setErrors([]);
    };
  }

  KBS.fieldtypeUi = {
    el: el,
    wrapField: wrapField,
    bindDeferredErrors: bindDeferredErrors
  };
})(typeof window !== 'undefined' ? window.KBS : null);
