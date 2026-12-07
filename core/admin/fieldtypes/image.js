/**
 * Feldtyp image (Upload wird in Teil c über ctx.uploadImage angebunden)
 */
(function (KBS) {
  'use strict';

  function normalize(value) {
    if (!value || typeof value !== 'object') {
      return { src: '', alt: '' };
    }
    return {
      src: value.src != null ? String(value.src) : '',
      alt: value.alt != null ? String(value.alt) : ''
    };
  }

  KBS.fieldtypes.register('image', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;
      var current = normalize(value);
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
        if (!src) {
          preview.hidden = true;
          preview.removeAttribute('src');
          return;
        }
        preview.hidden = false;
        // Blob-URL aus Kontext oder später; Pfad allein reicht im Formular nicht unter file://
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
        var msgs = KBS.fieldtypes.get('image').validate(field, {
          src: current.src,
          alt: altInput.value
        });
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

      file.addEventListener('change', function () {
        var chosen = file.files && file.files[0];
        file.value = '';
        if (!chosen || !(ctx && typeof ctx.uploadImage === 'function')) {
          return;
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
        });
      });

      refreshPreview(current.src);
      updateA11y();

      ui.root._kbsGetValue = function () {
        return { src: current.src, alt: altInput.value };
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
      var msgs = [];
      var v = normalize(value);
      if (field.required && KBS.isEmpty(v)) {
        msgs.push('„' + (field.label || field.id) + '“ braucht ein Bild.');
      }
      if (v.src && KBS.isEmpty(v.src)) {
        msgs.push('„' + (field.label || field.id) + '“ braucht eine Bilddatei.');
      }
      return msgs;
    }
  });
})(window.KBS);
