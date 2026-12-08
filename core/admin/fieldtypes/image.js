/**
 * Feldtyp image – validators.js; leeres Bild → null; reveal über Register.
 */
(function (KBS) {
  'use strict';

  /** @type {WeakMap<HTMLElement, object>} */
  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function baseFrom(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { src: '', alt: '' };
    }
    var out = Object.assign({}, value);
    out.src = value.src != null ? String(value.src) : '';
    out.alt = value.alt != null ? String(value.alt) : '';
    return out;
  }

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'image' }),
      value
    );
  }

  KBS.fieldtypes.register('image', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;
      var current = baseFrom(value);
      var revealed = false;

      var box = KBS.fieldtypeUi.el('div', 'kbs-image-box');
      ui.control.appendChild(box);

      var preview = document.createElement('img');
      preview.className = 'kbs-image-preview';
      preview.alt = '';
      preview.hidden = !current.src;
      box.appendChild(preview);

      var pathEl = KBS.fieldtypeUi.el('div', 'kbs-image-path');
      pathEl.textContent = current.src || 'Kein Bild gewählt';
      pathEl.dataset.kbsSrc = current.src || '';
      box.appendChild(pathEl);

      var file = document.createElement('input');
      file.type = 'file';
      file.accept = 'image/*';
      file.id = ui.controlId;
      if (ctx && ctx.readOnly) {
        file.disabled = true;
      } else if (!(ctx && typeof ctx.uploadImage === 'function')) {
        file.disabled = true;
        var soon = KBS.fieldtypeUi.el('p', 'help');
        soon.textContent = 'Bild-Upload ist derzeit nicht verfügbar.';
        box.appendChild(soon);
      }
      box.appendChild(file);

      var clearBtn = document.createElement('button');
      clearBtn.type = 'button';
      clearBtn.className = 'kbs-btn kbs-image-clear';
      clearBtn.textContent = 'Bild entfernen';
      clearBtn.hidden = !current.src || !!(ctx && ctx.readOnly);
      clearBtn.disabled = !!(ctx && ctx.readOnly);
      box.appendChild(clearBtn);

      var altWrap = KBS.fieldtypeUi.el('div');
      var altLabel = document.createElement('label');
      var altId = ui.controlId + '-alt';
      altLabel.setAttribute('for', altId);
      altLabel.textContent = 'Alternativtext';
      altWrap.appendChild(altLabel);
      var altHelp = KBS.fieldtypeUi.el('p', 'help');
      altHelp.textContent = 'Kurz beschreiben, was auf dem Bild zu sehen ist.';
      altWrap.appendChild(altHelp);
      var altInput = document.createElement('input');
      altInput.type = 'text';
      altInput.id = altId;
      altInput.className = 'kbs-image-alt';
      altInput.value = current.alt;
      if (ctx && ctx.readOnly) {
        altInput.disabled = true;
      }
      altWrap.appendChild(altInput);
      var a11y = KBS.fieldtypeUi.el('p', 'hint-a11y');
      a11y.hidden = true;
      a11y.textContent = 'Ohne Alternativtext ist das Bild für Screenreader schwer nutzbar.';
      altWrap.appendChild(a11y);
      box.appendChild(altWrap);

      function refreshPreview(src) {
        pathEl.textContent = src || 'Kein Bild gewählt';
        pathEl.dataset.kbsSrc = src || '';
        clearBtn.hidden = !src || !!(ctx && ctx.readOnly);
        clearBtn.disabled = !!(ctx && ctx.readOnly);
        if (!src) {
          preview.hidden = true;
          preview.removeAttribute('src');
          return;
        }
        preview.hidden = false;
        if (ctx && typeof ctx.resolveMediaUrl === 'function') {
          ctx.resolveMediaUrl(src).then(function (url) {
            if (url) {
              preview.src = url;
            } else {
              preview.hidden = true;
            }
          }).catch(function () {
            preview.hidden = true;
          });
        } else {
          preview.hidden = true;
        }
      }

      function currentValue() {
        var src = pathEl.dataset.kbsSrc || '';
        if (!src) {
          // Zusatzschlüssel (credit, notiz, …) erhalten (SPEC 6.1b)
          var extras = {};
          Object.keys(current).forEach(function (k) {
            if (k === 'src' || k === 'alt') {
              return;
            }
            extras[k] = current[k];
          });
          return Object.keys(extras).length ? extras : null;
        }
        var out = Object.assign({}, current);
        out.src = src;
        out.alt = altInput.value;
        return out;
      }

      function updateA11y() {
        var src = pathEl.dataset.kbsSrc || '';
        a11y.hidden = !(src && !String(altInput.value).trim());
      }

      function validateNow() {
        var msgs = validateField(field, currentValue());
        if (revealed) {
          ui.setErrors(msgs);
        }
        updateA11y();
        return msgs;
      }

      altInput.addEventListener('input', function () {
        current.alt = altInput.value;
        if (revealed) {
          validateNow();
        } else {
          updateA11y();
        }
        if (ui.onChange) {
          ui.onChange();
        }
      });
      altInput.addEventListener('blur', function () {
        revealed = true;
        validateNow();
      });

      clearBtn.addEventListener('click', function () {
        if (ctx && ctx.readOnly) {
          return;
        }
        current = { src: '', alt: altInput.value || '' };
        if (controllers) {
          var c = controllers.get(ui.root);
          if (c) {
            c.extras = null;
          }
        }
        refreshPreview('');
        revealed = true;
        validateNow();
        if (ui.onChange) {
          ui.onChange({ immediatePreview: true });
        }
      });

      file.addEventListener('change', function () {
        var chosen = file.files && file.files[0];
        file.value = '';
        if (!chosen || !(ctx && typeof ctx.uploadImage === 'function')) {
          return;
        }
        if (ctx.onUploadStart) {
          ctx.onUploadStart();
        }
        ctx.uploadImage(chosen, field).then(function (result) {
          if (!result || !result.src) {
            return;
          }
          current.src = result.src;
          refreshPreview(current.src);
          revealed = true;
          validateNow();
          if (ui.onChange) {
            ui.onChange({ immediatePreview: true });
          }
        }).catch(function (err) {
          revealed = true;
          ui.setErrors([err && err.message ? err.message : String(err)]);
        }).then(function () {
          if (ctx.onUploadEnd) {
            ctx.onUploadEnd();
          }
        });
      });

      refreshPreview(current.src);
      updateA11y();

      if (controllers) {
        controllers.set(ui.root, {
          reveal: function () {
            revealed = true;
            return validateNow();
          },
          extras: value && typeof value === 'object' ? Object.assign({}, value) : null
        });
      }

      return ui.root;
    },

    read: function (element) {
      var pathEl = element.querySelector('.kbs-image-path');
      var altInput = element.querySelector('.kbs-image-alt');
      var src = pathEl && pathEl.dataset ? pathEl.dataset.kbsSrc || '' : '';
      var ctrl = controllers && controllers.get(element);
      var out = ctrl && ctrl.extras ? Object.assign({}, ctrl.extras) : {};
      if (!src) {
        delete out.src;
        delete out.alt;
        return Object.keys(out).length ? out : null;
      }
      out.src = src;
      out.alt = altInput ? altInput.value : '';
      return out;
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
