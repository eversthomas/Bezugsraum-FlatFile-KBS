/**
 * Feldtyp link – zwei Formen: page oder url (SPEC 5.4 / 8a).
 */
(function (KBS) {
  'use strict';

  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'link' }),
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

  KBS.fieldtypes.register('link', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;
      var readOnly = !!(ctx && ctx.readOnly);
      var pages = (ctx && ctx.pages) || [];
      var revealed = false;

      var obj =
        value && typeof value === 'object' && !Array.isArray(value)
          ? value
          : { label: '', newTab: false };
      var mode =
        typeof obj.page === 'string' && obj.page.trim()
          ? 'page'
          : typeof obj.url === 'string' && obj.url.trim()
            ? 'url'
            : 'page';

      var labelInput = document.createElement('input');
      labelInput.type = 'text';
      labelInput.id = ui.controlId;
      labelInput.placeholder = 'Beschriftung';
      labelInput.value = typeof obj.label === 'string' ? obj.label : '';
      if (readOnly) {
        labelInput.disabled = true;
      }

      var modeRow = KBS.fieldtypeUi.el('div', 'kbs-link-mode');
      var modePage = document.createElement('label');
      var radioPage = document.createElement('input');
      radioPage.type = 'radio';
      radioPage.name = ui.controlId + '-mode';
      radioPage.value = 'page';
      radioPage.checked = mode === 'page';
      modePage.appendChild(radioPage);
      modePage.appendChild(document.createTextNode(' Seite'));
      var modeUrl = document.createElement('label');
      var radioUrl = document.createElement('input');
      radioUrl.type = 'radio';
      radioUrl.name = ui.controlId + '-mode';
      radioUrl.value = 'url';
      radioUrl.checked = mode === 'url';
      modeUrl.appendChild(radioUrl);
      modeUrl.appendChild(document.createTextNode(' Adresse'));
      if (readOnly) {
        radioPage.disabled = true;
        radioUrl.disabled = true;
      }
      modeRow.appendChild(modePage);
      modeRow.appendChild(modeUrl);

      var pageSelect = document.createElement('select');
      pageSelect.setAttribute('aria-label', 'Zielseite');
      var empty = document.createElement('option');
      empty.value = '';
      empty.textContent = '— Seite wählen —';
      pageSelect.appendChild(empty);
      pages.forEach(function (p) {
        if (!p || !p.id) {
          return;
        }
        var o = document.createElement('option');
        o.value = p.id;
        o.textContent = optionLabel(p);
        pageSelect.appendChild(o);
      });
      if (typeof obj.page === 'string' && obj.page) {
        pageSelect.value = obj.page;
        if (pageSelect.value !== obj.page) {
          var orphan = document.createElement('option');
          orphan.value = obj.page;
          orphan.textContent = obj.page + ' (fehlt)';
          pageSelect.appendChild(orphan);
          pageSelect.value = obj.page;
        }
      }
      if (readOnly) {
        pageSelect.disabled = true;
      }

      var urlInput = document.createElement('input');
      urlInput.type = 'text';
      urlInput.placeholder = 'https://… | mailto:… | tel:… | #…';
      urlInput.value = typeof obj.url === 'string' ? obj.url : '';
      if (readOnly) {
        urlInput.disabled = true;
      }

      var newTabLabel = document.createElement('label');
      newTabLabel.className = 'kbs-link-newtab';
      var newTab = document.createElement('input');
      newTab.type = 'checkbox';
      newTab.checked = !!obj.newTab;
      if (readOnly) {
        newTab.disabled = true;
      }
      newTabLabel.appendChild(newTab);
      newTabLabel.appendChild(document.createTextNode(' In neuem Tab öffnen'));

      var pageWrap = KBS.fieldtypeUi.el('div', 'kbs-link-page');
      pageWrap.appendChild(pageSelect);
      var urlWrap = KBS.fieldtypeUi.el('div', 'kbs-link-url');
      urlWrap.appendChild(urlInput);

      ui.control.appendChild(labelInput);
      ui.control.appendChild(modeRow);
      ui.control.appendChild(pageWrap);
      ui.control.appendChild(urlWrap);
      ui.control.appendChild(newTabLabel);

      function applyMode() {
        var isPage = radioPage.checked;
        pageWrap.hidden = !isPage;
        urlWrap.hidden = isPage;
      }
      applyMode();

      function currentValue() {
        var out = {
          label: labelInput.value,
          newTab: !!newTab.checked
        };
        if (radioPage.checked) {
          out.page = pageSelect.value;
        } else {
          out.url = urlInput.value.trim();
        }
        return out;
      }

      function runValidate() {
        var msgs = validateField(field, currentValue()) || [];
        if (revealed) {
          ui.setErrors(msgs);
        }
        return msgs;
      }

      function notify() {
        if (revealed) {
          runValidate();
        }
        if (typeof ui.onChange === 'function') {
          ui.onChange();
        }
      }

      radioPage.addEventListener('change', function () {
        applyMode();
        notify();
      });
      radioUrl.addEventListener('change', function () {
        applyMode();
        notify();
      });
      [labelInput, pageSelect, urlInput, newTab].forEach(function (el) {
        el.addEventListener('input', notify);
        el.addEventListener('change', notify);
      });
      labelInput.addEventListener('blur', function () {
        revealed = true;
        runValidate();
      });
      urlInput.addEventListener('blur', function () {
        revealed = true;
        runValidate();
      });

      ui.revealErrors = function () {
        revealed = true;
        return runValidate();
      };

      if (controllers) {
        controllers.set(ui.root, {
          reveal: function () {
            return ui.revealErrors();
          },
          read: currentValue
        });
      }
      return ui.root;
    },

    read: function (element) {
      var ctrl = controllers && controllers.get(element);
      if (ctrl && typeof ctrl.read === 'function') {
        return ctrl.read();
      }
      return { label: '', newTab: false, page: '' };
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
