/**
 * KBS.admin.form – Formular aus Schema (SPEC 2a / 8a).
 * Kommunikation mit Feldtypen nur über render/read/validate/reveal und ctx.
 */
(function (KBS) {
  'use strict';

  KBS.admin = KBS.admin || {};

  var PLACEHOLDER_TEXT =
    'Dieses Feld kann ab einer späteren Version hier bearbeitet werden.';

  var MISMATCH_TEXT =
    'Dieser Inhalt passt nicht zum Feldtyp und bleibt unverändert.';

  /** @type {WeakMap<HTMLElement, *>} */
  var passthroughMap = typeof WeakMap !== 'undefined' ? new WeakMap() : null;

  function layoutStorageBase() {
    try {
      if (KBS.fs && typeof KBS.fs.idbKeyForPage === 'function') {
        return String(KBS.fs.idbKeyForPage()).replace(/^projectDir/, 'kbs-form-groups');
      }
      return 'kbs-form-groups:' + String(location.href).replace(/[^/]*$/, '');
    } catch (err) {
      return 'kbs-form-groups';
    }
  }

  function groupStateKey(typeId) {
    return layoutStorageBase() + ':' + String(typeId || 'unknown');
  }

  function loadGroupState(typeId) {
    try {
      var raw = localStorage.getItem(groupStateKey(typeId));
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      return null;
    }
  }

  function saveGroupState(typeId, stateObj) {
    try {
      localStorage.setItem(groupStateKey(typeId), JSON.stringify(stateObj || {}));
    } catch (err) {
      /* ignore */
    }
  }

  function defaultOpenMap(groupCount) {
    var map = { meta: true };
    for (var i = 0; i < groupCount; i++) {
      map[String(i)] = groupCount <= 3 ? true : i === 0;
    }
    return map;
  }

  /**
   * @returns {{ root: HTMLElement, body: HTMLElement, head: HTMLElement, setOpen: function(boolean), isOpen: function():boolean, setCounts: function(number,number), key: string }}
   */
  function makeCollapsibleCard(opts) {
    opts = opts || {};
    var key = opts.key || 'g';
    var card = document.createElement('section');
    card.className = 'kbs-form-card' + (opts.compact ? ' is-compact' : '');
    card.id = opts.id || '';
    card.dataset.groupKey = key;

    var head = document.createElement('button');
    head.type = 'button';
    head.className = 'kbs-form-card-head';
    head.setAttribute('aria-expanded', opts.open ? 'true' : 'false');

    var titleWrap = document.createElement('span');
    titleWrap.className = 'kbs-form-card-titlewrap';
    var title = document.createElement('span');
    title.className = 'kbs-form-card-title';
    title.textContent = opts.title || 'Gruppe';
    titleWrap.appendChild(title);
    if (opts.help) {
      var help = document.createElement('span');
      help.className = 'kbs-form-card-help';
      help.textContent = opts.help;
      titleWrap.appendChild(help);
    }
    head.appendChild(titleWrap);

    var counts = document.createElement('span');
    counts.className = 'kbs-form-card-counts';
    counts.hidden = true;
    head.appendChild(counts);

    var chevron = document.createElement('span');
    chevron.className = 'kbs-form-card-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    chevron.textContent = opts.open ? '▼' : '▶';
    head.appendChild(chevron);

    var body = document.createElement('div');
    body.className = 'kbs-form-card-body';
    body.hidden = !opts.open;

    card.appendChild(head);
    card.appendChild(body);
    card.classList.toggle('is-collapsed', !opts.open);

    function setOpen(open) {
      open = !!open;
      body.hidden = !open;
      head.setAttribute('aria-expanded', open ? 'true' : 'false');
      chevron.textContent = open ? '▼' : '▶';
      card.classList.toggle('is-collapsed', !open);
      if (typeof opts.onToggle === 'function') {
        opts.onToggle(open);
      }
    }

    head.addEventListener('click', function () {
      setOpen(body.hidden);
    });

    return {
      root: card,
      body: body,
      head: head,
      key: key,
      setOpen: setOpen,
      isOpen: function () {
        return !body.hidden;
      },
      setCounts: function (requiredOpen, errors) {
        var parts = [];
        if (requiredOpen > 0) {
          parts.push(requiredOpen + ' Pflicht offen');
        }
        if (errors > 0) {
          parts.push(errors + (errors === 1 ? ' Fehler' : ' Fehler'));
        }
        if (!parts.length) {
          counts.hidden = true;
          counts.textContent = '';
          card.classList.remove('has-error');
          return;
        }
        counts.hidden = false;
        counts.textContent = parts.join(' · ');
        card.classList.toggle('has-error', errors > 0);
      }
    };
  }

  function metaField(id, label, help, control) {
    var wrap = KBS.fieldtypeUi.wrapField(
      { id: id, label: label, help: help },
      {}
    );
    wrap.control.appendChild(control);
    control.id = wrap.controlId;
    return wrap;
  }

  function valueMatchesType(field, value) {
    if (KBS.validators && typeof KBS.validators.matches === 'function') {
      return KBS.validators.matches(field, value);
    }
    return true;
  }

  function metaStringOk(value) {
    return value == null || typeof value === 'string';
  }

  function render(root, opts) {
    opts = opts || {};
    root.innerHTML = '';
    var readOnly = !!opts.readOnly;
    var mode = opts.mode;
    var schema = opts.schema;
    var data = opts.data;
    var allPages = opts.pages || [];
    var reservedExtra = opts.reservedExtra || [];
    var fieldNodes = [];
    var meta = {};
    var metaReveal = [];

    function onChange(detail) {
      if (opts.onChange) {
        opts.onChange(detail || {});
      }
    }

    var ctxBase = {
      readOnly: readOnly,
      onChange: onChange,
      pages: allPages,
      uploadImage: opts.uploadImage,
      resolveMediaUrl: opts.resolveMediaUrl,
      onUploadStart: opts.onUploadStart,
      onUploadEnd: opts.onUploadEnd,
      announce: opts.announce
    };

    var jumpNav = document.createElement('nav');
    jumpNav.className = 'kbs-form-jump';
    jumpNav.setAttribute('aria-label', 'Sprung zu Formularabschnitten');
    root.appendChild(jumpNav);

    var typeId =
      mode === 'global' ? '_global' : (schema && schema.type) || (data && data.type) || 'page';
    var schemaGroups = schema.groups || [];
    var openMap = Object.assign(
      {},
      defaultOpenMap(schemaGroups.length),
      loadGroupState(typeId) || {}
    );
    var cardsByKey = Object.create(null);

    function persistOpen() {
      var next = {};
      Object.keys(cardsByKey).forEach(function (k) {
        next[k] = cardsByKey[k].isOpen();
      });
      saveGroupState(typeId, next);
    }

    function addJump(id, label) {
      var a = document.createElement('a');
      a.href = '#' + id;
      a.className = 'kbs-form-jump-link';
      a.textContent = label;
      a.addEventListener('click', function (ev) {
        ev.preventDefault();
        var target = document.getElementById(id);
        if (!target) {
          return;
        }
        var key = target.dataset.groupKey;
        if (key && cardsByKey[key]) {
          cardsByKey[key].setOpen(true);
          persistOpen();
        }
        target.scrollIntoView({ block: 'start', behavior: 'smooth' });
      });
      jumpNav.appendChild(a);
    }

    if (mode === 'page') {
      var metaCard = makeCollapsibleCard({
        key: 'meta',
        id: 'kbs-group-meta',
        title: 'Seiteneigenschaften',
        help: 'Titel, Adresse, Beschreibung, Status, Menü',
        compact: true,
        open: openMap.meta !== false,
        onToggle: persistOpen
      });
      cardsByKey.meta = metaCard;
      addJump('kbs-group-meta', 'Seiteneigenschaften');
      var secMeta = metaCard.body;

      var titlePassthrough = !metaStringOk(data.title);
      var titleInput = document.createElement('input');
      titleInput.type = 'text';
      if (titlePassthrough) {
        titleInput.value = '';
        titleInput.disabled = true;
        titleInput.placeholder = 'Wert passt nicht zum Feld und bleibt unverändert';
      } else {
        titleInput.value = data.title || '';
        titleInput.disabled = readOnly;
      }
      titleInput.addEventListener('input', onChange);
      var titleWrap = metaField(
        'title',
        'Titel *',
        'Erscheint in Navigation und Browser-Tab.',
        titleInput
      );
      if (titlePassthrough) {
        var titleNote = document.createElement('p');
        titleNote.className = 'help';
        titleNote.textContent = MISMATCH_TEXT;
        titleWrap.root.appendChild(titleNote);
      }
      metaReveal.push({
        id: 'title',
        wrap: titleWrap,
        reveal: function () {
          var msgs = [];
          if (titlePassthrough) {
            return msgs;
          }
          if (!String(titleInput.value || '').trim()) {
            msgs.push('Der Titel fehlt noch.');
          }
          titleWrap.setErrors(msgs);
          return msgs;
        }
      });
      secMeta.appendChild(titleWrap.root);
      meta.title = titleInput;
      meta.titlePassthrough = titlePassthrough ? data.title : null;

      var slugPassthrough = !metaStringOk(data.slug);
      var slugInput = document.createElement('input');
      slugInput.type = 'text';
      // N13: index nur sperren, wenn eindeutig genau eine index-Seite
      var indexCount = allPages.filter(function (p) {
        return String(p.slug || '').trim() === 'index';
      }).length;
      var isIndexLocked =
        !slugPassthrough &&
        String(data.slug || '').trim() === 'index' &&
        indexCount === 1;
      if (slugPassthrough) {
        slugInput.value = '';
        slugInput.disabled = true;
        slugInput.placeholder = 'Wert passt nicht zum Feld und bleibt unverändert';
      } else {
        slugInput.value = data.slug || '';
        slugInput.disabled = readOnly || isIndexLocked;
      }
      var slugWrap = metaField(
        'slug',
        'Adresse (Slug) *',
        isIndexLocked
          ? 'Die Startseite hat fest die Adresse „index“.'
          : 'Teil der URL. Die Startseite verwendet „index“.',
        slugInput
      );
      if (slugPassthrough) {
        var slugMismatch = document.createElement('p');
        slugMismatch.className = 'help';
        slugMismatch.textContent = MISMATCH_TEXT;
        slugWrap.root.appendChild(slugMismatch);
      }
      var slugNote = document.createElement('p');
      slugNote.className = 'kbs-slug-note';
      slugNote.hidden = true;
      slugNote.textContent =
        'Wenn Sie die Adresse ändern, ändert sich die öffentliche URL dieser Seite.';
      slugWrap.root.appendChild(slugNote);
      var initialSlug = slugPassthrough ? data.slug : data.slug || '';
      if (
        !slugPassthrough &&
        !isIndexLocked &&
        !readOnly &&
        KBS.slugs &&
        typeof KBS.slugs.slugifyTitle === 'function'
      ) {
        var suggestBtn = document.createElement('button');
        suggestBtn.type = 'button';
        suggestBtn.className = 'kbs-slug-suggest';
        suggestBtn.textContent = 'Aus Titel übernehmen';
        suggestBtn.addEventListener('click', function () {
          var next = KBS.slugs.slugifyTitle(titleInput.value || '');
          if (next) {
            slugInput.value = next;
            slugNote.hidden = slugInput.value === initialSlug;
            onChange();
          }
        });
        slugWrap.control.appendChild(suggestBtn);
      }
      slugInput.addEventListener('input', function () {
        slugNote.hidden = slugInput.value === initialSlug;
        onChange();
      });
      metaReveal.push({
        id: 'slug',
        wrap: slugWrap,
        reveal: function () {
          var msgs = [];
          if (slugPassthrough) {
            return msgs;
          }
          if (KBS.slugs) {
            msgs = KBS.slugs.validate(slugInput.value, {
              pages: allPages,
              pageId: data._sourceId || data.id,
              reservedExtra: reservedExtra
            });
          } else if (!String(slugInput.value || '').trim()) {
            msgs = ['Die Adresse (Slug) fehlt noch.'];
          }
          slugWrap.setErrors(msgs);
          return msgs;
        }
      });
      secMeta.appendChild(slugWrap.root);
      meta.slug = slugInput;
      meta.slugPassthrough = slugPassthrough ? data.slug : null;

      var descPassthrough = !metaStringOk(data.description);
      var descInput = document.createElement('textarea');
      descInput.rows = 3;
      if (descPassthrough) {
        descInput.value = '';
        descInput.disabled = true;
        descInput.placeholder = 'Wert passt nicht zum Feld und bleibt unverändert';
      } else {
        descInput.value = data.description || '';
        descInput.disabled = readOnly;
      }
      descInput.addEventListener('input', onChange);
      var descWrap = metaField(
        'description',
        'Kurztext für Suchmaschinen',
        'Wird als Meta-Description ausgegeben. Kurz und verständlich halten.',
        descInput
      );
      if (descPassthrough) {
        var descNote = document.createElement('p');
        descNote.className = 'help';
        descNote.textContent = MISMATCH_TEXT;
        descWrap.root.appendChild(descNote);
      }
      secMeta.appendChild(descWrap.root);
      meta.description = descInput;
      meta.descriptionPassthrough = descPassthrough ? data.description : null;

      var statusSelect = document.createElement('select');
      ;[
        { v: 'published', t: 'Veröffentlicht' },
        { v: 'draft', t: 'Entwurf' }
      ].forEach(function (o) {
        var opt = document.createElement('option');
        opt.value = o.v;
        opt.textContent = o.t;
        statusSelect.appendChild(opt);
      });
      if (data.status === 'published') {
        statusSelect.value = 'published';
      } else if (data.status === 'draft' || data.status == null || data.status === '') {
        statusSelect.value = 'draft';
      } else {
        var custom = document.createElement('option');
        custom.value = data.status;
        custom.textContent = data.status + ' (Entwurf, unverändert)';
        statusSelect.appendChild(custom);
        statusSelect.value = data.status;
      }
      statusSelect.disabled = readOnly;
      statusSelect.addEventListener('change', onChange);
      secMeta.appendChild(
        metaField('status', 'Status', 'Entwürfe erscheinen nicht im Export.', statusSelect).root
      );
      meta.status = statusSelect;

      var inMenuPassthrough = !(
        data.inMenu === true ||
        data.inMenu === false ||
        data.inMenu == null
      );
      var inMenu = document.createElement('input');
      inMenu.type = 'checkbox';
      if (inMenuPassthrough) {
        inMenu.checked = false;
        inMenu.disabled = true;
      } else {
        inMenu.checked = !!data.inMenu;
        inMenu.disabled = readOnly;
      }
      inMenu.addEventListener('change', onChange);
      var checkLabel = document.createElement('label');
      checkLabel.className = 'kbs-check';
      checkLabel.appendChild(inMenu);
      checkLabel.appendChild(
        document.createTextNode(
          inMenuPassthrough
            ? ' Im Menü anzeigen (Wert bleibt unverändert)'
            : ' Im Menü anzeigen'
        )
      );
      var inMenuWrap = metaField(
        'inMenu',
        'Navigation',
        'Wenn gesetzt, erscheint die Seite in der Hauptnavigation.',
        checkLabel
      );
      if (inMenuPassthrough) {
        var inMenuNote = document.createElement('p');
        inMenuNote.className = 'help';
        inMenuNote.textContent = MISMATCH_TEXT;
        inMenuWrap.root.appendChild(inMenuNote);
      }
      secMeta.appendChild(inMenuWrap.root);
      meta.inMenu = inMenu;
      meta.inMenuPassthrough = inMenuPassthrough ? data.inMenu : null;

      // Übergeordnete Seite (Schritt 3c)
      var parentSelect = document.createElement('select');
      var noneOpt = document.createElement('option');
      noneOpt.value = '';
      noneOpt.textContent = '— keine —';
      parentSelect.appendChild(noneOpt);
      var parentChoices =
        typeof opts.allowedParents === 'function'
          ? opts.allowedParents()
          : opts.allowedParents || [];
      (parentChoices || []).forEach(function (p) {
        var opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.title || p.id;
        parentSelect.appendChild(opt);
      });
      var curParent =
        data.parent != null && data.parent !== '' ? String(data.parent) : '';
      parentSelect.value = curParent;
      // Falls aktuelle Elternseite nicht in der Liste (fehlend), Option belassen
      if (curParent && parentSelect.value !== curParent) {
        var missing = document.createElement('option');
        missing.value = curParent;
        missing.textContent = curParent + ' (fehlt)';
        parentSelect.appendChild(missing);
        parentSelect.value = curParent;
      }
      parentSelect.disabled = readOnly;
      parentSelect.addEventListener('change', onChange);
      secMeta.appendChild(
        metaField(
          'parent',
          'Übergeordnete Seite',
          'Ordnet die Seite im Baum ein. Zyklen sind nicht erlaubt.',
          parentSelect
        ).root
      );
      meta.parent = parentSelect;

      if (
        !readOnly &&
        (typeof opts.onDuplicate === 'function' ||
          typeof opts.onDelete === 'function')
      ) {
        var actWrap = document.createElement('div');
        actWrap.className = 'kbs-page-actions';
        if (typeof opts.onDuplicate === 'function') {
          var dupBtn = document.createElement('button');
          dupBtn.type = 'button';
          dupBtn.className = 'kbs-btn kbs-page-duplicate';
          dupBtn.textContent = 'Seite duplizieren';
          if (opts.duplicateDisabled) {
            dupBtn.disabled = true;
            dupBtn.title = opts.duplicateDisabledReason || '';
          }
          dupBtn.addEventListener('click', function () {
            if (!dupBtn.disabled) {
              opts.onDuplicate();
            }
          });
          actWrap.appendChild(dupBtn);
          if (opts.duplicateDisabled && opts.duplicateDisabledReason) {
            var dupHint = document.createElement('p');
            dupHint.className = 'help';
            dupHint.textContent = opts.duplicateDisabledReason;
            actWrap.appendChild(dupHint);
          }
        }
        if (typeof opts.onDelete === 'function') {
          var delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'kbs-btn kbs-page-delete';
          delBtn.textContent = 'Seite löschen';
          if (opts.deleteDisabled) {
            delBtn.disabled = true;
            delBtn.title = opts.deleteDisabledReason || '';
          }
          delBtn.addEventListener('click', function () {
            if (!delBtn.disabled) {
              opts.onDelete();
            }
          });
          actWrap.appendChild(delBtn);
          if (opts.deleteDisabled && opts.deleteDisabledReason) {
            var delHint = document.createElement('p');
            delHint.className = 'help';
            delHint.textContent = opts.deleteDisabledReason;
            actWrap.appendChild(delHint);
          }
        }
        secMeta.appendChild(actWrap);
      }

      root.appendChild(metaCard.root);
    }

    var fields;
    if (mode === 'global') {
      fields =
        data && data.fields && typeof data.fields === 'object'
          ? data.fields
          : {};
      if (!(data && data.fields && typeof data.fields === 'object')) {
        var warn = document.createElement('div');
        warn.className = 'kbs-error-summary';
        warn.innerHTML =
          '<h3>Hinweis</h3><ul><li>global.json braucht ein Objekt „fields“. Der Inhalt wird nicht stillschweigend umgebaut.</li></ul>';
        root.appendChild(warn);
      }
    } else {
      fields = (data && data.fields) || {};
    }
    var map = KBS.schema.fieldMap(schema);
    var groupFieldIds = [];

    schemaGroups.forEach(function (group, gi) {
      var gKey = String(gi);
      var gId = 'kbs-group-' + gi;
      var card = makeCollapsibleCard({
        key: gKey,
        id: gId,
        title: group.label || 'Gruppe',
        help: group.help || '',
        open: !!openMap[gKey],
        onToggle: persistOpen
      });
      cardsByKey[gKey] = card;
      addJump(gId, group.label || 'Gruppe ' + (gi + 1));
      var sec = card.body;
      var idsInGroup = [];
      groupFieldIds.push(idsInGroup);

      (group.fields || []).forEach(function (field) {
        idsInGroup.push(field.id);
        var impl = KBS.fieldtypes.get(field.type);
        var value = Object.prototype.hasOwnProperty.call(fields, field.id)
          ? fields[field.id]
          : undefined;

        var usePassthrough =
          !impl || (value !== undefined && value !== null && !valueMatchesType(field, value));

        if (usePassthrough) {
          var ph = document.createElement('div');
          ph.className = 'kbs-field';
          ph.dataset.fieldId = field.id;
          var lab = document.createElement('label');
          lab.textContent = field.label || field.id;
          ph.appendChild(lab);
          if (field.help) {
            var hp = document.createElement('p');
            hp.className = 'help';
            hp.textContent = field.help;
            ph.appendChild(hp);
          }
          var box = document.createElement('div');
          box.className = 'kbs-placeholder-type';
          var msg = PLACEHOLDER_TEXT;
          if (!impl) {
            msg += ' Unbekannter Feldtyp „' + field.type + '“.';
          } else {
            msg = MISMATCH_TEXT;
          }
          box.textContent = msg;
          ph.appendChild(box);
          var pre = document.createElement('pre');
          pre.className = 'kbs-passthrough-value';
          try {
            pre.textContent = JSON.stringify(value, null, 2);
          } catch (e) {
            pre.textContent = String(value);
          }
          ph.appendChild(pre);
          // SPEC 6.1b: „Wert ersetzen“ nur bei unpassendem Wert und bekanntem Feldtyp
          if (impl && !readOnly && value !== undefined && value !== null) {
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
                if (passthroughMap) {
                  passthroughMap.delete(ph);
                }
                var emptyVal =
                  field.type === 'image'
                    ? null
                    : field.type === 'repeater' ||
                        (field.type === 'reference' && field.multiple)
                      ? []
                      : field.type === 'link'
                        ? { label: '', newTab: false, page: '' }
                        : '';
                var fresh = impl.render(field, emptyVal, ctxBase);
                ph.parentNode.replaceChild(fresh, ph);
                for (var fi = 0; fi < fieldNodes.length; fi++) {
                  if (fieldNodes[fi].el === ph) {
                    fieldNodes[fi] = {
                      field: field,
                      el: fresh,
                      passthrough: false
                    };
                    break;
                  }
                }
                onChange();
              });
            });
            ph.appendChild(replaceBtn);
          }
          if (passthroughMap) {
            passthroughMap.set(ph, value);
          }
          sec.appendChild(ph);
          fieldNodes.push({ field: field, el: ph, passthrough: true, groupKey: gKey });
          return;
        }

        var node = impl.render(field, value, ctxBase);
        sec.appendChild(node);
        fieldNodes.push({ field: field, el: node, passthrough: false, groupKey: gKey });
      });

      root.appendChild(card.root);
    });

    var known = Object.keys(map);
    var orphans = Object.keys(fields).filter(function (id) {
      return known.indexOf(id) === -1;
    });
    if (orphans.length) {
      var osec = document.createElement('div');
      osec.className = 'kbs-form-section';
      var oh = document.createElement('h2');
      oh.textContent = 'Verwaiste Inhalte';
      osec.appendChild(oh);
      var ohelp = document.createElement('p');
      ohelp.className = 'kbs-section-help';
      ohelp.textContent =
        'Diese Werte stehen in der Datei, gehören aber zu keinem Feld mehr im Schema. Sie bleiben beim Speichern erhalten.';
      osec.appendChild(ohelp);
      orphans.forEach(function (id) {
        var box = document.createElement('div');
        box.className = 'kbs-orphan';
        box.dataset.orphanId = id;
        var t = document.createElement('strong');
        t.textContent = id;
        box.appendChild(t);
        var pre = document.createElement('pre');
        pre.textContent = JSON.stringify(fields[id], null, 2);
        box.appendChild(pre);
        osec.appendChild(box);
      });
      root.appendChild(osec);
    }

    var summary = document.createElement('div');
    summary.className = 'kbs-error-summary';
    summary.hidden = true;
    summary.innerHTML = '<h3>Hinweise vor dem Speichern</h3><ul></ul>';
    root.appendChild(summary);

    function read() {
      if (mode === 'global') {
        if (!(data && data.fields && typeof data.fields === 'object')) {
          return Object.assign({}, data);
        }
        var gOut = Object.assign({}, data);
        gOut.fields = Object.assign({}, data.fields);
        fieldNodes.forEach(function (item) {
          if (item.passthrough) {
            if (passthroughMap && passthroughMap.has(item.el)) {
              gOut.fields[item.field.id] = passthroughMap.get(item.el);
            }
            return;
          }
          var ft = KBS.fieldtypes.get(item.field.type);
          var val = ft.read(item.el);
          // Leere optionale Bilder normalisiert content.save* – Formular kennt keine Typnamen (S17)
          gOut.fields[item.field.id] = val;
        });
        orphans.forEach(function (id) {
          gOut.fields[id] = fields[id];
        });
        return gOut;
      }

      var page = Object.assign({}, data);
      page.title =
        meta.titlePassthrough !== null && meta.titlePassthrough !== undefined
          ? meta.titlePassthrough
          : meta.title.value;
      page.slug =
        meta.slugPassthrough !== null && meta.slugPassthrough !== undefined
          ? meta.slugPassthrough
          : meta.slug.value;
      page.description =
        meta.descriptionPassthrough !== null &&
        meta.descriptionPassthrough !== undefined
          ? meta.descriptionPassthrough
          : meta.description.value;
      if (meta.parent) {
        var pv = meta.parent.value;
        page.parent = pv ? pv : null;
      } else {
        page.parent = data.parent == null ? null : data.parent;
      }
      page.order = data.order || 0;
      page.inMenu =
        meta.inMenuPassthrough !== null && meta.inMenuPassthrough !== undefined
          ? meta.inMenuPassthrough
          : !!meta.inMenu.checked;
      page.status = meta.status.value;
      page.fields = Object.assign({}, data.fields || {});
      fieldNodes.forEach(function (item) {
        if (item.passthrough) {
          if (passthroughMap && passthroughMap.has(item.el)) {
            page.fields[item.field.id] = passthroughMap.get(item.el);
          }
          return;
        }
        var ft = KBS.fieldtypes.get(item.field.type);
        var val = ft.read(item.el);
        if (
          !Object.prototype.hasOwnProperty.call(data.fields || {}, item.field.id) &&
          (val === '' || val == null)
        ) {
          // fehlende optionale Felder nicht mit Leerstring füllen
          delete page.fields[item.field.id];
        } else {
          page.fields[item.field.id] = val;
        }
      });
      orphans.forEach(function (id) {
        page.fields[id] = fields[id];
      });
      return page;
    }

    function isEmptyValue(field, val) {
      if (KBS.isEmpty) {
        return KBS.isEmpty(val);
      }
      return val == null || val === '';
    }

    function refreshGroupCounts(errorPaths) {
      errorPaths = errorPaths || [];
      var errByGroup = Object.create(null);
      errorPaths.forEach(function (p) {
        var path = p && p.path ? String(p.path) : '';
        if (path.indexOf('fields.') === 0) {
          var fid = path.slice(7).split('.')[0];
          for (var gi = 0; gi < groupFieldIds.length; gi++) {
            if (groupFieldIds[gi].indexOf(fid) !== -1) {
              errByGroup[String(gi)] = (errByGroup[String(gi)] || 0) + 1;
              break;
            }
          }
        } else if (path && cardsByKey.meta) {
          errByGroup.meta = (errByGroup.meta || 0) + 1;
        }
      });

      Object.keys(cardsByKey).forEach(function (k) {
        var requiredOpen = 0;
        if (k !== 'meta') {
          var ids = groupFieldIds[Number(k)] || [];
          ids.forEach(function (fid) {
            var field = map[fid];
            if (!field || !field.required) {
              return;
            }
            var node = null;
            for (var ni = 0; ni < fieldNodes.length; ni++) {
              if (fieldNodes[ni].field && fieldNodes[ni].field.id === fid) {
                node = fieldNodes[ni];
                break;
              }
            }
            if (!node || node.passthrough) {
              return;
            }
            var ft = KBS.fieldtypes.get(field.type);
            if (!ft) {
              return;
            }
            var val = ft.read(node.el);
            if (isEmptyValue(field, val)) {
              requiredOpen += 1;
            }
          });
        } else if (mode === 'page' && meta.title && !String(meta.title.value || '').trim()) {
          requiredOpen = 1;
        }
        var errors = errByGroup[k] || 0;
        cardsByKey[k].setCounts(requiredOpen, errors);
        if (errors > 0) {
          cardsByKey[k].setOpen(true);
        }
      });
      persistOpen();
    }

    function revealAll() {
      var all = [];
      metaReveal.forEach(function (m) {
        var msgs = m.reveal() || [];
        msgs.forEach(function (msg) {
          all.push({ path: m.id, message: msg });
        });
      });
      fieldNodes.forEach(function (item) {
        if (item.passthrough) {
          return;
        }
        var ft = KBS.fieldtypes.get(item.field.type);
        if (ft && typeof ft.reveal === 'function') {
          var fmsgs = ft.reveal(item.el) || [];
          fmsgs.forEach(function (msg) {
            all.push({ path: 'fields.' + item.field.id, message: msg });
          });
        }
      });
      refreshGroupCounts(all);
      return all;
    }

    function showSummary(errors) {
      var ul = summary.querySelector('ul');
      ul.innerHTML = '';
      if (!errors || !errors.length) {
        summary.hidden = true;
        return;
      }
      errors.forEach(function (e) {
        var li = document.createElement('li');
        li.textContent = e.message || String(e);
        ul.appendChild(li);
      });
      summary.hidden = false;
    }

    return {
      read: read,
      revealAll: revealAll,
      showSummary: showSummary,
      fieldNodes: fieldNodes
    };
  }

  KBS.admin.form = {
    render: render,
    PLACEHOLDER_TEXT: PLACEHOLDER_TEXT
  };
})(window.KBS);
