/**
 * Feldtyp repeater – einklappbare Karten (SPEC 8a Schritt 3b).
 */
(function (KBS) {
  'use strict';

  var controllers = typeof WeakMap !== 'undefined' ? new WeakMap() : null;
  var UNDO_MS = 8000;

  function validateField(field, value) {
    return KBS.validators.validate(
      Object.assign({}, field, { type: 'repeater' }),
      value
    );
  }

  function isPlainObject(v) {
    return v != null && typeof v === 'object' && !Array.isArray(v);
  }

  function emptyItem(subFields) {
    var item = {};
    (subFields || []).forEach(function (sub) {
      if (sub.type === 'image') {
        return;
      }
      if (sub.type === 'repeater') {
        return;
      }
      item[sub.id] = '';
    });
    return item;
  }

  function itemNameOf(field) {
    var name = field && field.itemName;
    if (typeof name === 'string' && name.trim()) {
      return name.trim();
    }
    return 'Eintrag';
  }

  function itemHeading(field, item, index) {
    var fallback = itemNameOf(field) + ' ' + (index + 1);
    var key = field.itemLabel;
    if (!key || !isPlainObject(item)) {
      return fallback;
    }
    var subFields = field.fields || [];
    var known = subFields.some(function (s) {
      return s.id === key;
    });
    if (!known) {
      return fallback;
    }
    var val = item[key];
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
    return fallback;
  }

  KBS.fieldtypes.register('repeater', {
    render: function (field, value, ctx) {
      var ui = KBS.fieldtypeUi.wrapField(field, {});
      ui.onChange = ctx && ctx.onChange;
      var readOnly = !!(ctx && ctx.readOnly);
      var subFields = field.fields || [];
      var items = Array.isArray(value) ? value.slice() : [];
      var cards = [];
      var revealed = false;
      var undoTimer = null;
      var undoPayload = null;
      var uploadsInFlight = 0;

      var list = KBS.fieldtypeUi.el('div', 'kbs-repeater-list');
      ui.control.appendChild(list);

      // Fallback, wenn keine Meldezeile (Isoliertests)
      var undoBar = KBS.fieldtypeUi.el('div', 'kbs-repeater-undo');
      undoBar.hidden = true;
      ui.control.appendChild(undoBar);

      var itemName = itemNameOf(field);
      var addBtn = document.createElement('button');
      addBtn.type = 'button';
      addBtn.className = 'kbs-btn kbs-repeater-add';
      addBtn.textContent = '+ ' + itemName + ' hinzufügen';
      if (readOnly) {
        addBtn.disabled = true;
      }
      ui.control.appendChild(addBtn);

      var addHint = KBS.fieldtypeUi.el('p', 'help kbs-repeater-add-hint');
      addHint.hidden = true;
      ui.control.appendChild(addHint);

      function revalidateIfRevealed() {
        if (!revealed) {
          return;
        }
        var msgs = validateField(field, readAllItems());
        ui.setErrors(msgs);
        cards.forEach(function (card, index) {
          var itemMsgs = msgs.filter(function (m) {
            return new RegExp('Eintrag ' + (index + 1) + '\\b').test(m);
          });
          markCardErrors(card, itemMsgs.length > 0);
        });
      }

      function notify(detail) {
        revalidateIfRevealed();
        if (typeof ui.onChange === 'function') {
          ui.onChange(detail || {});
        }
      }

      function clearUndo() {
        if (undoTimer) {
          clearTimeout(undoTimer);
          undoTimer = null;
        }
        undoPayload = null;
        undoBar.hidden = true;
        undoBar.innerHTML = '';
        // S10: Meldezeile nicht leeren – nur Rückgängig-Knopf entfernen
        if (ctx && typeof ctx.clearStatusAction === 'function') {
          ctx.clearStatusAction();
        }
      }

      function applyUndo() {
        if (!undoPayload) {
          return;
        }
        if (!ui.root.isConnected) {
          clearUndo();
          return;
        }
        if (field.max != null && items.length >= field.max) {
          clearUndo();
          if (ctx && typeof ctx.announce === 'function') {
            ctx.announce(
              'Rückgängig nicht möglich: höchstens ' + field.max + ' Einträge.',
              'warn'
            );
          }
          return;
        }
        var p = undoPayload;
        clearUndo();
        items.splice(p.index, 0, p.item);
        rebuild({ focusIndex: p.index, expandIndex: p.index });
        notify();
      }

      function showUndo(removedItem, removedIndex) {
        clearUndo();
        undoPayload = { item: removedItem, index: removedIndex };
        var action = {
          label: 'Rückgängig',
          onClick: applyUndo
        };
        if (ctx && typeof ctx.announce === 'function') {
          ctx.announce('Eintrag entfernt.', 'warn', action);
        } else {
          // Isoliertests ohne Meldezeile
          undoBar.hidden = false;
          undoBar.innerHTML = '';
          var span = document.createElement('span');
          span.textContent = 'Eintrag entfernt. ';
          undoBar.appendChild(span);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'kbs-btn kbs-repeater-undo-btn';
          btn.textContent = 'Rückgängig';
          btn.addEventListener('click', applyUndo);
          undoBar.appendChild(btn);
        }
        undoTimer = setTimeout(clearUndo, UNDO_MS);
      }

      function syncAddState() {
        var atMax = field.max != null && items.length >= field.max;
        addBtn.disabled = readOnly || atMax;
        if (atMax) {
          addHint.hidden = false;
          addHint.textContent =
            'Höchstens ' + field.max + ' Einträge. Entfernen Sie einen, um einen neuen hinzuzufügen.';
        } else {
          addHint.hidden = true;
          addHint.textContent = '';
        }
      }

      function canRemove() {
        if (readOnly) {
          return false;
        }
        if (field.min == null) {
          return true;
        }
        return items.length > field.min;
      }

      function readCardItem(card) {
        if (card.passthrough) {
          return card.passthroughValue;
        }
        var out = {};
        // unbekannte Schlüssel aus dem Original erhalten
        if (isPlainObject(card.original)) {
          Object.keys(card.original).forEach(function (k) {
            out[k] = card.original[k];
          });
        }
        (card.fieldNodes || []).forEach(function (fn) {
          var ft = KBS.fieldtypes.get(fn.field.type);
          if (!ft) {
            return;
          }
          var val = ft.read(fn.el);
          var id = fn.field.id;
          if (val == null || val === '') {
            if (
              isPlainObject(card.original) &&
              Object.prototype.hasOwnProperty.call(card.original, id)
            ) {
              var orig = card.original[id];
              if (orig === null) {
                out[id] = null;
              } else if (typeof orig === 'string' && val === '') {
                out[id] = '';
              } else {
                delete out[id];
              }
            } else {
              delete out[id];
            }
          } else {
            out[id] = val;
          }
        });
        return out;
      }

      function readAllItems() {
        return cards.map(function (c) {
          return readCardItem(c);
        });
      }

      function markCardErrors(card, hasError) {
        if (hasError) {
          card.root.classList.add('has-error');
        } else {
          card.root.classList.remove('has-error');
        }
      }

      function firstImageField() {
        var subs = field.fields || [];
        for (var i = 0; i < subs.length; i++) {
          if (subs[i] && subs[i].type === 'image') {
            return subs[i];
          }
        }
        return null;
      }

      function imageSrcOf(item) {
        var imgField = firstImageField();
        if (!imgField || !isPlainObject(item)) {
          return '';
        }
        var val = item[imgField.id];
        if (val && typeof val === 'object' && val.src) {
          return String(val.src);
        }
        return '';
      }

      function updateThumb(card, item) {
        if (!card.thumb) {
          return;
        }
        var src = imageSrcOf(item);
        card.thumb.innerHTML = '';
        if (!src) {
          card.thumb.hidden = true;
          return;
        }
        card.thumb.hidden = false;
        var img = document.createElement('img');
        img.alt = '';
        img.className = 'kbs-repeater-thumb-img';
        if (ctx && typeof ctx.resolveMediaUrl === 'function') {
          Promise.resolve(ctx.resolveMediaUrl(src)).then(function (url) {
            if (url) {
              img.src = url;
            }
          }).catch(function () {
            img.src = src;
          });
        } else {
          img.src = src;
        }
        card.thumb.appendChild(img);
      }

      function updateSummary(card, index) {
        var item = readCardItem(card);
        card.summary.textContent = itemHeading(field, item, index);
        updateThumb(card, item);
      }

      function setExpanded(card, open) {
        card.expanded = !!open;
        card.body.hidden = !open;
        card.toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
        card.toggle.textContent = open ? '▼' : '▶';
        card.root.classList.toggle('is-collapsed', !open);
      }

      function buildCard(item, index, opts) {
        opts = opts || {};
        var card = {
          root: null,
          body: null,
          summary: null,
          toggle: null,
          fieldNodes: [],
          original: isPlainObject(item) ? Object.assign({}, item) : item,
          passthrough: !isPlainObject(item),
          passthroughValue: item,
          expanded: !!opts.expanded
        };

        var root = KBS.fieldtypeUi.el('div', 'kbs-repeater-card');
        root.dataset.index = String(index);
        card.root = root;

        var head = KBS.fieldtypeUi.el('div', 'kbs-repeater-card-head');
        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'kbs-repeater-toggle';
        toggle.setAttribute('aria-label', 'Eintrag ein- oder ausklappen');
        card.toggle = toggle;

        var thumb = KBS.fieldtypeUi.el('span', 'kbs-repeater-thumb');
        thumb.hidden = true;
        card.thumb = thumb;

        var summary = KBS.fieldtypeUi.el('span', 'kbs-repeater-summary');
        card.summary = summary;
        summary.textContent = itemHeading(
          field,
          isPlainObject(item) ? item : null,
          index
        );

        head.appendChild(toggle);
        head.appendChild(thumb);
        head.appendChild(summary);
        updateThumb(card, isPlainObject(item) ? item : null);

        var actions = KBS.fieldtypeUi.el('div', 'kbs-repeater-actions');
        var upBtn = document.createElement('button');
        upBtn.type = 'button';
        upBtn.className = 'kbs-btn kbs-repeater-up';
        upBtn.textContent = 'Nach oben';
        upBtn.setAttribute('aria-label', 'Eintrag nach oben');
        var downBtn = document.createElement('button');
        downBtn.type = 'button';
        downBtn.className = 'kbs-btn kbs-repeater-down';
        downBtn.textContent = 'Nach unten';
        downBtn.setAttribute('aria-label', 'Eintrag nach unten');
        var removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'kbs-btn kbs-repeater-remove';
        removeBtn.textContent = 'Entfernen';
        removeBtn.setAttribute('aria-label', 'Eintrag entfernen');
        actions.appendChild(upBtn);
        actions.appendChild(downBtn);
        actions.appendChild(removeBtn);
        head.appendChild(actions);
        root.appendChild(head);

        var body = KBS.fieldtypeUi.el('div', 'kbs-repeater-card-body');
        card.body = body;
        root.appendChild(body);

        if (card.passthrough) {
          var ph = KBS.fieldtypeUi.el('div', 'kbs-placeholder-type');
          ph.textContent =
            'Dieser Eintrag passt nicht zum Feldtyp und bleibt unverändert.';
          body.appendChild(ph);
          var pre = KBS.fieldtypeUi.el('pre', 'kbs-passthrough-value');
          try {
            pre.textContent = JSON.stringify(item, null, 2);
          } catch (e) {
            pre.textContent = String(item);
          }
          body.appendChild(pre);
          upBtn.disabled = readOnly;
          downBtn.disabled = readOnly;
          removeBtn.disabled = readOnly || !canRemove();
        } else {
          var childCtx = {
            readOnly: readOnly,
            pages: ctx && ctx.pages,
            onChange: function (detail) {
              updateSummary(card, cards.indexOf(card));
              notify(detail);
            },
            uploadImage: ctx && ctx.uploadImage,
            resolveMediaUrl: ctx && ctx.resolveMediaUrl,
            onUploadStart: function () {
              uploadsInFlight += 1;
              syncMoveState();
              if (ctx && typeof ctx.onUploadStart === 'function') {
                ctx.onUploadStart();
              }
            },
            onUploadEnd: function () {
              uploadsInFlight = Math.max(0, uploadsInFlight - 1);
              syncMoveState();
              if (ctx && typeof ctx.onUploadEnd === 'function') {
                ctx.onUploadEnd();
              }
            }
          };
          subFields.forEach(function (sub) {
            if (sub.type === 'repeater') {
              var nest = KBS.fieldtypeUi.el('p', 'help');
              nest.textContent =
                'Verschachtelte Repeater sind in v1 nicht erlaubt.';
              body.appendChild(nest);
              return;
            }
            var impl = KBS.fieldtypes.get(sub.type);
            var subVal = Object.prototype.hasOwnProperty.call(item, sub.id)
              ? item[sub.id]
              : undefined;
            if (
              !impl ||
              (subVal !== undefined &&
                subVal !== null &&
                KBS.validators &&
                !KBS.validators.matches(sub, subVal))
            ) {
              var wrap = KBS.fieldtypeUi.el('div', 'kbs-field');
              var lab = document.createElement('label');
              lab.textContent = sub.label || sub.id;
              wrap.appendChild(lab);
              var box = KBS.fieldtypeUi.el('div', 'kbs-placeholder-type');
              box.textContent = impl
                ? 'Dieser Inhalt passt nicht zum Feldtyp und bleibt unverändert.'
                : 'Dieses Feld kann ab einer späteren Version hier bearbeitet werden.';
              wrap.appendChild(box);
              var pre = KBS.fieldtypeUi.el('pre', 'kbs-passthrough-value');
              try {
                pre.textContent = JSON.stringify(subVal, null, 2);
              } catch (ePre) {
                pre.textContent = String(subVal);
              }
              wrap.appendChild(pre);
              // SPEC 6.1b / 8a: „Wert ersetzen“ nur bei Pflicht-Unterfeld + bekanntem Typ
              if (
                impl &&
                sub.required &&
                !readOnly &&
                subVal !== undefined &&
                subVal !== null
              ) {
                (function (subField, wrapEl, cardRef) {
                  var replaceBtn = document.createElement('button');
                  replaceBtn.type = 'button';
                  replaceBtn.className = 'kbs-btn kbs-replace-value';
                  replaceBtn.textContent = 'Wert ersetzen';
                  replaceBtn.addEventListener('click', function () {
                    var ask =
                      typeof KBS.admin !== 'undefined' &&
                      KBS.admin.shell &&
                      typeof KBS.admin.shell.confirmChoices === 'function'
                        ? KBS.admin.shell.confirmChoices(
                            'Der bisherige Inhalt geht verloren. Wert wirklich ersetzen?',
                            [
                              { id: 'replace', label: 'Ersetzen', primary: true },
                              { id: 'cancel', label: 'Abbrechen' }
                            ]
                          )
                        : Promise.resolve(
                            window.confirm('Der bisherige Inhalt geht verloren.')
                              ? 'replace'
                              : 'cancel'
                          );
                    Promise.resolve(ask).then(function (choice) {
                      if (choice !== 'replace' && choice !== true) {
                        return;
                      }
                      var emptyVal =
                        subField.type === 'image'
                          ? null
                          : subField.type === 'repeater'
                            ? []
                            : '';
                      if (isPlainObject(cardRef.original)) {
                        cardRef.original[subField.id] = emptyVal;
                      }
                      var fresh = impl.render(subField, emptyVal, childCtx);
                      wrapEl.parentNode.replaceChild(fresh, wrapEl);
                      cardRef.fieldNodes.push({
                        field: subField,
                        el: fresh
                      });
                      updateSummary(cardRef, cards.indexOf(cardRef));
                      notify();
                    });
                  });
                  wrapEl.appendChild(replaceBtn);
                })(sub, wrap, card);
              }
              body.appendChild(wrap);
              // Wert über Original erhalten – nicht in fieldNodes
              return;
            }
            var node = impl.render(sub, subVal, childCtx);
            body.appendChild(node);
            card.fieldNodes.push({ field: sub, el: node });
          });
        }

        toggle.addEventListener('click', function () {
          setExpanded(card, !card.expanded);
        });

        upBtn.addEventListener('click', function () {
          var i = cards.indexOf(card);
          if (i <= 0 || readOnly || uploadsInFlight > 0) {
            return;
          }
          items = readAllItems();
          var tmp = items[i - 1];
          items[i - 1] = items[i];
          items[i] = tmp;
          rebuild({ expandIndex: i - 1 });
          notify();
        });

        downBtn.addEventListener('click', function () {
          var i = cards.indexOf(card);
          if (i < 0 || i >= items.length - 1 || readOnly || uploadsInFlight > 0) {
            return;
          }
          items = readAllItems();
          var tmp = items[i + 1];
          items[i + 1] = items[i];
          items[i] = tmp;
          rebuild({ expandIndex: i + 1 });
          notify();
        });

        removeBtn.addEventListener('click', function () {
          if (!canRemove() || uploadsInFlight > 0) {
            return;
          }
          var i = cards.indexOf(card);
          items = readAllItems();
          var removed = items.splice(i, 1)[0];
          rebuild({});
          showUndo(removed, i);
          notify();
        });

        setExpanded(card, !!opts.expanded);
        upBtn.disabled = readOnly || index === 0 || uploadsInFlight > 0;
        downBtn.disabled =
          readOnly || index >= items.length - 1 || uploadsInFlight > 0;
        removeBtn.disabled = !canRemove() || uploadsInFlight > 0;

        return card;
      }

      function syncMoveState() {
        cards.forEach(function (c, i) {
          var rm = c.root.querySelector('.kbs-repeater-remove');
          var up = c.root.querySelector('.kbs-repeater-up');
          var down = c.root.querySelector('.kbs-repeater-down');
          if (rm) {
            rm.disabled = !canRemove() || uploadsInFlight > 0;
          }
          if (up) {
            up.disabled = readOnly || i === 0 || uploadsInFlight > 0;
          }
          if (down) {
            down.disabled =
              readOnly || i >= items.length - 1 || uploadsInFlight > 0;
          }
        });
      }

      function rebuild(opts) {
        opts = opts || {};
        list.innerHTML = '';
        cards = [];
        items.forEach(function (item, index) {
          var expanded;
          if (opts.expandIndex != null) {
            expanded = index === opts.expandIndex;
          } else if (opts.expandAll) {
            expanded = true;
          } else {
            // Beim Öffnen: mehr als drei → alle eingeklappt
            expanded = items.length <= 3;
          }
          var card = buildCard(item, index, { expanded: expanded });
          cards.push(card);
          list.appendChild(card.root);
        });
        syncAddState();
        syncMoveState();
        if (opts.focusIndex != null && cards[opts.focusIndex]) {
          setExpanded(cards[opts.focusIndex], true);
          var firstInput = cards[opts.focusIndex].body.querySelector(
            'input:not([type="file"]):not([type="hidden"]), textarea, select'
          );
          if (firstInput && typeof firstInput.focus === 'function') {
            setTimeout(function () {
              firstInput.focus();
            }, 0);
          }
        }
      }

      addBtn.addEventListener('click', function () {
        if (readOnly || (field.max != null && items.length >= field.max)) {
          return;
        }
        items = readAllItems();
        items.push(emptyItem(subFields));
        rebuild({ expandIndex: items.length - 1, focusIndex: items.length - 1 });
        notify();
      });

      // Initial: >3 eingeklappt, sonst aufgeklappt
      rebuild({});

      function revealAll() {
        revealed = true;
        var current = readAllItems();
        var msgs = validateField(field, current);
        ui.setErrors(msgs);
        // Karten mit Fehlern markieren
        cards.forEach(function (card, index) {
          var itemMsgs = msgs.filter(function (m) {
            return new RegExp('Eintrag ' + (index + 1) + '\\b').test(m);
          });
          markCardErrors(card, itemMsgs.length > 0);
          (card.fieldNodes || []).forEach(function (fn) {
            var ft = KBS.fieldtypes.get(fn.field.type);
            if (ft && typeof ft.reveal === 'function') {
              ft.reveal(fn.el);
            }
          });
        });
        return msgs;
      }

      if (controllers) {
        controllers.set(ui.root, {
          reveal: revealAll,
          read: function () {
            return readAllItems();
          },
          field: field
        });
      }

      ui.revealErrors = revealAll;

      return ui.root;
    },

    read: function (element) {
      var ctrl = controllers && controllers.get(element);
      if (ctrl && typeof ctrl.read === 'function') {
        return ctrl.read();
      }
      return [];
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
