/**
 * Feldtyp image – Validierung über KBS.validators; Zusatzschlüssel bleiben (S3).
 */
(function (KBS) {
  'use strict';

  function baseFrom(value) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      return { src: '', alt: '' };
    }
    var out = Object.assign({}, value);
    out.src = value.src != null ? String(value.src) : '';
    out.alt = value.alt != null ? String(value.alt) : '';
    return out;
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
        clearBtn.hidden = !src || !!(ctx && ctx.readOnly);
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

      function updateA11y() {
        a11y.hidden = !(current.src && !String(altInput.value).trim());
      }

      function validateNow() {
        var msgs = KBS.validators.validate(
          Object.assign({}, field, { type: 'image' }),
          {
            src: current.src,
            alt: altInput.value
          }
        );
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
        current.src = '';
        current.alt = altInput.value;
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
        var uploadPromise = ctx.uploadImage(chosen, field);
        uploadPromise.then(function (result) {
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

      ui.root._kbsGetValue = function () {
        var out = Object.assign({}, current);
        out.src = current.src;
        out.alt = altInput.value;
        return out;
      };
      ui.root._kbsReveal = function () {
        revealed = true;
        return validateNow();
      };
      ui.root._kbsSetSrc = function (src) {
        current.src = src || '';
        refreshPreview(current.src);
      };

      return ui.root;
    },

    read: function (element) {
      if (element._kbsGetValue) {
        return element._kbsGetValue();
      }
      return { src: '', alt: '' };
    },

    validate: function (field, value) {
      return KBS.validators.validate(
        Object.assign({}, field, { type: 'image' }),
        value
      );
    }
  });
})(window.KBS);
