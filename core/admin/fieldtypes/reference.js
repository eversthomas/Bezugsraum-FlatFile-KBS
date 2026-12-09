/**
 * Feldtyp reference – Seiten-ID(s) mit targetType (SPEC 5.4 / 8a).
 */
(function (KBS) {
  'use strict';

  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'reference' }),
      value
    );
  }

  function isPublished(page) {
    return page && page.status === 'published';
  }

  function optionLabel(page) {
    var title = (page && page.title) || (page && page.id) || '';
    if (!isPublished(page)) {
      return title + ' (Entwurf)';
    }
    return title;
  }

  function pagesForField(field, ctx) {
    var all = (ctx && ctx.pages) || [];
    var type = field.targetType;
    if (!type) {
      return all.slice();
    }
    return all.filter(function (p) {
      return p && p.type === type && p.id;
    });
  }

  function draftHint(field, ids, ctx) {
    var pages = pagesForField(field, ctx);
    var byId = Object.create(null);
    pages.forEach(function (p) {
      byId[p.id] = p;
    });
    var drafts = [];
    (ids || []).forEach(function (id) {
      var p = byId[id];
      if (p && !isPublished(p)) {
        drafts.push(optionLabel(p));
      }
    });
    return drafts;
  }

  KBS.fieldtypes.register('reference', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;
      var readOnly = !!(ctx && ctx.readOnly);
      var multiple = !!field.multiple;
      var candidates = pagesForField(field, ctx);
      var revealed = false;
      var hint = KBS.fieldtypeUi.el('p', 'kbs-field-hint');
      hint.hidden = true;

      function setHint(ids) {
        var drafts = draftHint(field, ids, ctx);
        if (!drafts.length) {
          hint.hidden = true;
          hint.textContent = '';
          return;
        }
        hint.hidden = false;
        hint.textContent =
          drafts.length === 1
            ? 'Ziel ist Entwurf – erscheint nicht in der Website: ' + drafts[0]
            : 'Ziele sind Entwürfe – erscheinen nicht in der Website: ' + drafts.join(', ');
      }

      function runValidate(val) {
        var msgs = validateField(field, val) || [];
        if (revealed) {
          ui.setErrors(msgs);
        }
        return msgs;
      }

      if (!multiple) {
        var select = document.createElement('select');
        select.id = ui.controlId;
        if (readOnly) {
          select.disabled = true;
        }
        var empty = document.createElement('option');
        empty.value = '';
        empty.textContent = '— keine —';
        select.appendChild(empty);
        candidates.forEach(function (p) {
          var o = document.createElement('option');
          o.value = p.id;
          o.textContent = optionLabel(p);
          select.appendChild(o);
        });
        var current = typeof value === 'string' ? value : '';
        if (current && !candidates.some(function (p) { return p.id === current; })) {
          var orphan = document.createElement('option');
          orphan.value = current;
          orphan.textContent = current + ' (fehlt)';
          select.appendChild(orphan);
        }
        select.value = current;
        ui.control.appendChild(select);
        ui.control.appendChild(hint);
        setHint(current ? [current] : []);

        select.addEventListener('change', function () {
          setHint(select.value ? [select.value] : []);
          if (revealed) {
            runValidate(select.value);
          }
          if (typeof ui.onChange === 'function') {
            ui.onChange();
          }
        });
        select.addEventListener('blur', function () {
          revealed = true;
          runValidate(select.value);
        });

        ui.revealErrors = function () {
          revealed = true;
          return runValidate(select.value);
        };
        if (controllers) {
          controllers.set(ui.root, {
            reveal: function () {
              return ui.revealErrors();
            },
            read: function () {
              return select.value;
            }
          });
        }
        return ui.root;
      }

      // Mehrfach: Chips + Hinzufügen
      var selected = Array.isArray(value)
        ? value.filter(function (id) {
            return typeof id === 'string' && id;
          }).slice()
        : [];
      var list = KBS.fieldtypeUi.el('div', 'kbs-ref-chips');
      var addRow = KBS.fieldtypeUi.el('div', 'kbs-ref-add');
      var addSelect = document.createElement('select');
      addSelect.setAttribute('aria-label', (field.label || field.id) + ' hinzufügen');
      if (readOnly) {
        addSelect.disabled = true;
      }
      var addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'kbs-btn';
      addBtn.textContent = '+ hinzufügen';
      if (readOnly) {
        addBtn.disabled = true;
      }
      addRow.appendChild(addSelect);
      addRow.appendChild(addBtn);
      ui.control.appendChild(list);
      ui.control.appendChild(addRow);
      ui.control.appendChild(hint);

      function refreshAddOptions() {
        addSelect.innerHTML = '';
        var ph = document.createElement('option');
        ph.value = '';
        ph.textContent = 'Seite wählen …';
        addSelect.appendChild(ph);
        candidates.forEach(function (p) {
          if (selected.indexOf(p.id) !== -1) {
            return;
          }
          var o = document.createElement('option');
          o.value = p.id;
          o.textContent = optionLabel(p);
          addSelect.appendChild(o);
        });
        var atMax = field.max != null && selected.length >= field.max;
        addSelect.disabled = readOnly || atMax;
        addBtn.disabled = readOnly || atMax || !addSelect.value;
        addBtn.title = atMax
          ? 'Höchstens ' + field.max + ' Einträge'
          : '';
      }

      function renderChips() {
        list.innerHTML = '';
        selected.forEach(function (id, index) {
          var page = candidates.filter(function (p) {
            return p.id === id;
          })[0];
          var chip = KBS.fieldtypeUi.el('span', 'kbs-ref-chip');
          chip.textContent = page ? optionLabel(page) : id + ' (fehlt)';
          if (!readOnly) {
            var rm = document.createElement('button');
            rm.type = 'button';
            rm.className = 'kbs-ref-chip-remove';
            rm.setAttribute('aria-label', 'Entfernen');
            rm.textContent = '×';
            rm.addEventListener('click', function () {
              selected.splice(index, 1);
              renderChips();
              refreshAddOptions();
              setHint(selected);
              if (revealed) {
                runValidate(selected.slice());
              }
              if (typeof ui.onChange === 'function') {
                ui.onChange();
              }
            });
            chip.appendChild(rm);
          }
          list.appendChild(chip);
        });
        setHint(selected);
      }

      addSelect.addEventListener('change', function () {
        addBtn.disabled = readOnly || !addSelect.value;
      });
      addBtn.addEventListener('click', function () {
        var id = addSelect.value;
        if (!id || selected.indexOf(id) !== -1) {
          return;
        }
        if (field.max != null && selected.length >= field.max) {
          return;
        }
        selected.push(id);
        renderChips();
        refreshAddOptions();
        if (revealed) {
          runValidate(selected.slice());
        }
        if (typeof ui.onChange === 'function') {
          ui.onChange();
        }
      });

      renderChips();
      refreshAddOptions();

      ui.revealErrors = function () {
        revealed = true;
        return runValidate(selected.slice());
      };
      if (controllers) {
        controllers.set(ui.root, {
          reveal: function () {
            return ui.revealErrors();
          },
          read: function () {
            return selected.slice();
          }
        });
      }
      return ui.root;
    },

    read: function (element) {
      var ctrl = controllers && controllers.get(element);
      if (ctrl && typeof ctrl.read === 'function') {
        return ctrl.read();
      }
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
